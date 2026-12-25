"""Shared Blender detail builders. Local dimensions are millimetres in the game's Y-up frame."""
from pathlib import Path
import json
import runpy
import subprocess
import bpy
import numpy as np
from mathutils import Vector
from bpycar_details import Chassis

BASE = Path(__file__).resolve().parent
HELPERS = runpy.run_path(str(BASE / 'cockpit-blender.py'))
Part = HELPERS['Assembly']
point = HELPERS['blender_point']
channel = HELPERS['linear_channel']
FAMILIES = {6: 'f499p', 7: 'p963', 28: 'f150', 34: 'f142'}


def ensure_samples(vehicle, *, refresh=False, cache=BASE / 'bpycar-cache', env=None):
    """Sample once on a clean checkout, including single-part exports."""
    family = FAMILIES[vehicle]
    folder = cache / str(vehicle)
    if not refresh:
        try:
            meta = json.loads((folder / 'assembly.json').read_text(encoding='utf-8'))
            if (meta.get('id') == vehicle and (folder / 'geometry.bin').stat().st_size > 0
                    and all((folder / f'canvas-{i}.png').is_file() for i in range(meta.get('images', 0)))):
                return
        except (FileNotFoundError, json.JSONDecodeError):
            pass
    subprocess.run(['node', f'bpycar_{family}_source.mjs', str(cache)], cwd=BASE, env=env, check=True)


class SampledChassis(Chassis):
    def __init__(self, vehicle, cache=BASE / 'bpycar-cache'):
        super().__init__(cache / str(vehicle))
        self.width = self.height = 1.

    def fitted(self, p):
        x, y, z = p
        edge = self.fixed * 1000.
        if z < -edge:
            z = -edge+(z+edge)*self.front
        if z > edge:
            z = edge+(z-edge)*self.rear
        return Vector((x,y,z))

    def sample(self, name, side=0, axis=(0,1,0)):
        # Convert only this surface to Python doubles. Each sampled point
        # then needs scalar arithmetic, without temporary NumPy vectors.
        spec = self.spec['samples'][name+str(side)]
        nx, ny = spec['nx'], spec['ny']
        source = np.frombuffer(self.data, dtype='<f4', offset=spec['offset'], count=(nx+1)*(ny+1)*3)
        grid = (source.reshape(ny+1, nx+1, 3).astype('float64')*1000.).tolist()
        dx, dy, dz = axis

        def surface(u, v, lift=0):
            x, y = u*nx, v*ny
            c, r = max(0,min(nx-1,int(x))), max(0,min(ny-1,int(y)))
            tx, ty = x-c, y-r
            sx, sy = 1-tx, 1-ty
            a, b = grid[r][c], grid[r][c+1]
            d, e = grid[r+1][c], grid[r+1][c+1]
            return self.fitted((
                sy*(sx*a[0]+tx*b[0]) + ty*(sx*d[0]+tx*e[0]) + lift*dx,
                sy*(sx*a[1]+tx*b[1]) + ty*(sx*d[1]+tx*e[1]) + lift*dy,
                sy*(sx*a[2]+tx*b[2]) + ty*(sx*d[2]+tx*e[2]) + lift*dz))
        return surface


# The GLBs use the same basic PBR values as the editable scenes without maps.
# The Blender editions also use the original game's packed canvas textures.
PALETTE = {
    'Carbon':(0x202329,.29,.255), 'Black':(0x101116,.14,.47), 'Alcantara':(0x2a2b2e,.017,.804),
    'Alloy':(0xb2b4bb,.78,.243), 'Titanium':(0x837971,.744,.31), 'Honeycomb':(0x383b42,.59,.396),
    'Ruby':(0x931426,.34,.198), 'Lens':(0xc0d2dd,.543,.131), 'Rosso':(0xc7201d,.19,.33),
    'Thread':(0xc2bfb9,.035,.658), 'Yellow':(0xeab027,.214,.31), 'Ink':(0x0a0b0e,.13,.35),
    'Cuoio':(0x9c5637,.044,.57), 'Saddle seam':(0xe9ba88,.09,.57),
    'Green':(0x23825a,.11,.45), 'White':(0xedece9,.08,.48), 'Red':(0xb41f27,.15,.35),
}


class FinishPalette(dict):
    """Build Blender nodes only for finishes actually used in this scene."""
    def __init__(self, prefix, runtime=False, body=False):
        super().__init__()
        self.prefix, self.runtime, self.body = prefix, runtime, body

    def __missing__(self, name):
        value, metal, rough = PALETTE[name]
        m = bpy.data.materials.new(self.prefix+'.'+name)
        m.use_nodes = True
        rgba = tuple(channel(value >> bit & 255) for bit in (16,8,0))+(1.,)
        m.diffuse_color, m.metallic, m.roughness = rgba, metal, rough
        surface = m.node_tree.nodes.get('Principled BSDF').inputs
        surface['Base Color'].default_value = rgba
        surface['Metallic'].default_value = metal
        surface['Roughness'].default_value = rough
        if self.body:
            m['panelFollower'] = True
        if not self.runtime:
            if name == 'Carbon':
                from bpycar_finish import composite
                composite(m,rgba,False)
            if name in ('Alcantara','Cuoio'):
                from bpycar_finish import microfibre
                microfibre(m,name=='Cuoio')
            if name in ('Ruby','Lens','Rosso','Yellow'):
                surface['Coat Weight'].default_value=.59
                surface['Coat Roughness'].default_value=.074
        self[name] = m
        return m


def empty(name, owner=None, location=None):
    anchor = bpy.data.objects.new(name,None)
    bpy.context.scene.collection.objects.link(anchor)
    if location is not None:
        anchor.location=point(location)
    anchor.parent=owner
    anchor.empty_display_size=.016
    return anchor


class Details:
    """One shared finish per runtime batch, individual fixture origins for editing."""
    def __init__(self, runtime, owner, paint, move=None):
        self.owner,self.paint,self.move=owner,paint,move
        self.batch=Part() if runtime else None
        self.parts=[]

    def start(self):
        return self.batch or Part()

    def finish(self, part, label, origin=None):
        if self.batch:
            return None
        if origin is None:
            xyz = np.asarray([p for b in part.batches.values() for p in b.vertices])
            loc = Vector((xyz.min(axis=0)+xyz.max(axis=0))/2)
        else:
            loc = Vector(point(origin))
        anchor = empty(label,self.owner)
        anchor.location = loc
        self.parts.append(anchor)
        for mesh in part.emit(anchor,self.paint,label+' / '):
            mesh.location=-loc
            self.parts.append(mesh)
            if self.move:
                self.move(mesh)
        if self.move:
            self.move(anchor)
        return anchor

    def emit(self,prefix):
        if self.batch:
            self.parts.extend(self.batch.emit(self.owner,self.paint,prefix))
        return self.parts


def path(piece,material,fn,width,count=36,sides=6,normal=(0,1,0)):
    piece.trace(material,[fn(i/count) for i in range(count+1)],width,sides,normal=normal)


def strip(piece,material,fn,profile,steps=36,flip=False,loop=True,smooth=True):
    rings=[[fn(i/steps,*station) for i in range(steps+1)] for station in profile]
    piece.skin(material,rings,closed=False,loop=loop,smooth=smooth,flip=flip)


def screw(local,r=2.4, material='Alloy',detail=True):
    local.turned(material,[(r,-.41*r),(r,.071*r),(.89*r,.184*r),(.49*r,.184*r),(.44*r,.09*r),(.43*r,-.16*r)],16 if detail else 10)
    local.turned('Black',[(.54*r,-.3*r),(.47*r,.077*r)],6,solid=True,smooth=False)


def camera(name, parent, pos, look, lens=55):
    obj=bpy.data.objects.new(name,bpy.data.cameras.new(name))
    obj.data.clip_start=.002
    obj.data.lens=lens
    obj.data.display_size=.05
    bpy.context.scene.collection.objects.link(obj)
    obj.parent=parent
    obj.location=point(pos)
    obj.rotation_euler=(Vector(point(look))-obj.location).to_track_quat('-Z','Y').to_euler()
    return obj


def embed(names):
    for name in dict.fromkeys(names):
        text=bpy.data.texts.new(name)
        text.write((BASE / name).read_text(encoding='utf-8-sig'))
        text.use_fake_user=True


def save_asset(prefix, title, stem, guide):
    key = prefix.lower()
    dest=BASE/'blender-sources'/(stem+'.blend')
    dest.parent.mkdir(exist_ok=True)
    bpy.context.preferences.filepaths.save_version=0
    text=bpy.data.texts.new('00 - '+title+' 场景说明')
    text.write(guide)
    text.use_fake_user=True
    for img in bpy.data.images:
        img.name=img.name.replace('992 /',prefix+' /')
        if img.packed_file:
            img.filepath=img.filepath.replace('992-', key+'-').replace('woven-992','woven-'+key)
    bpy.ops.wm.save_as_mainfile(filepath=str(dest),compress=True,copy=True)


def export(stem, directory=BASE / 'hd'):
    target=directory/(stem+'.glb')
    target.parent.mkdir(parents=True,exist_ok=True)
    result=bpy.ops.export_scene.gltf(filepath=str(target),export_format='GLB',export_yup=True,
            export_extras=True,export_normals=True,export_materials='EXPORT',export_texcoords=False,
            export_animations=False,export_cameras=False,export_lights=False)
    if 'FINISHED' not in result:
        raise RuntimeError('Failed to export '+str(target))
    return target
