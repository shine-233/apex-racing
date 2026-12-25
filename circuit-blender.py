"""Metric static infill for the native animated wheel and Eau Rouge chalet.
Run in an empty process with Blender -b -P circuit-blender.py or bpy Python.
Blender +X right, +Y down track, +Z up. glTF conversion handles Y-up.
"""
import math
from pathlib import Path
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parent
SIDES = (-1, 1)
TAU = math.tau


class Finish:
    """Group solids by PBR finish, with flat caps and optional smooth walls."""
    def __init__(self, name, rgb, metal, rough, emit=0):
        self.name = name
        self.verts, self.faces, self.smooth = [], [], []
        mat = self.material = bpy.data.materials.new(name)
        mat.use_nodes = True
        mat.use_backface_culling = True
        bsdf = mat.node_tree.nodes.get('Principled BSDF')
        def linear(v):
            x = (v & 255)/255
            return x/12.92 if x < .04045 else ((x+.055)/1.055)**2.4
        tint = tuple(linear(rgb >> shift) for shift in (16, 8, 0)) + (1.,)
        mat.diffuse_color = bsdf.inputs['Base Color'].default_value = tint
        mat.metallic = bsdf.inputs['Metallic'].default_value = metal
        mat.roughness = bsdf.inputs['Roughness'].default_value = rough
        if emit:
            bsdf.inputs['Emission Color'].default_value = tint
            bsdf.inputs['Emission Strength'].default_value = emit

    def loft(self, rings, smooth=False, caps=True, loop=False):
        start, n = len(self.verts), len(rings[0])
        for section in rings:
            self.verts.extend(section)
        for j in range(len(rings) if loop else len(rings)-1):
            a = start+j*n
            b = start+((j+1) % len(rings))*n
            for k in range(n):
                nxt = (k+1) % n
                if smooth:
                    self.smooth.append(len(self.faces))
                self.faces.append((a+k, a+nxt, b+nxt, b+k))
        if caps and not loop:
            self.faces.extend([tuple(reversed(range(start, start+n))),
                               tuple(range(len(self.verts)-n, len(self.verts)))])

    def slab(self, x, y, z, width, depth, height, slope=0):
        self.loft([[(x+i*width/2, y+j*depth/2, z+k*height/2+slope*i*width/2)
                    for j,k in ((-1,-1),(1,-1),(1,1),(-1,1))] for i in SIDES])

    def tube(self, a, b, r, sides=8, caps=True, tip=None):
        v, w = Vector(a), Vector(b)
        axis = (w-v).normalized()
        u = axis.orthogonal().normalized()
        t = axis.cross(u)
        rings = [u*math.cos(i*TAU/sides)+t*math.sin(i*TAU/sides) for i in range(sides)]
        self.loft([[tuple(point+d*radius) for d in rings] for point,radius in
                   ((v,r),(w,r if tip is None else tip))], sides>=8, caps)

    def build(self, prefix):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.verts, [], self.faces)
        mesh.materials.append(self.material)
        for index in self.smooth:
            mesh.polygons[index].use_smooth = True
        mesh.update()
        obj = bpy.data.objects.new(prefix+' | '+self.name, mesh)
        bpy.context.scene.collection.objects.link(obj)


def wheel():
    red = Finish('Carmine powder coat',0xc82530,.26,.32)
    wine = Finish('Crimson inner frame',0x852533,.38,.42)
    ivory = Finish('Warm white enamel',0xf4efe2,.19,.31)
    dark = Finish('Bearing steel',0x344553,.61,.37)
    trim = Finish('Galvanized steel',0xadb9bf,.67,.32)
    pearl = Finish('Opal lamp',0xffefd0,.02,.25,.75)
    center = 27.5
    def polar(angle,radius,y):
        return (radius*math.cos(angle),y,center+radius*math.sin(angle))
    def ring(part,y,r,width,depth,segments=80):
        part.loft([[polar(i*TAU/segments,r+dx*width/2,y+dy*depth/2)
                    for dx,dy in ((-1,-1),(1,-1),(1,1),(-1,1))]
                   for i in range(segments)],loop=True)
    for side in SIDES:
        # Hollow fairing protects the original nameplate and clears the moving spokes.
        for part,y,r,w,d in [(wine,4.77,4.44,.23,.59),(red,5.035,3.64,1.83,.116),
                             (ivory,5.112,4.37,.14,.077),(wine,5.069,2.84,.16,.195),
                             (trim,5.17,2.79,.052,.047),(red,4.89,4.6,.116,.245)]:
            ring(part,side*y,r,w,d)
        if side>0:
            red.tube((0,5.02,center),(0,5.15,center),2.77,48)
            ivory.tube((0,5.15,center),(0,5.25,center),1.14,36)
            red.tube((0,5.25,center),(0,5.29,center),.84,36)
        for i in range(48):
            a = TAU*i/48
            pearl.tube(polar(a,4.08,side*5.08),polar(a,4.08,side*5.19),.091,8)
            trim.tube(polar(a,2.97,side*5.08),polar(a,2.97,side*5.148),.048,6)
            if i%2==0:
                wine.tube(polar(a,3.19,side*5.09),polar(a,3.88,side*5.09),.038,6)
        for leg in SIDES:
            def station(z,dx=0,dy=0):
                ratio = (center-z)/29.5
                return (leg*(13*ratio+dx),side*(4.2+3*ratio+dy),z)
            for dx in (-.64,.64):
                red.tube(station(.04,dx,.58),station(24.26,dx,.58),.174,12)
            for i in range(12):
                z = .48+i*1.92
                wine.tube(station(z,-.76,.694),station(z,.76,.694),.094,8)
                d = .61 if i%2 else -.61
                red.tube(station(z,d,.77),station(z+1.92,-d,.77),.094)
                if i%3==0:
                    for dx in SIDES:
                        x,y,h = station(z,.6*dx,.8)
                        red.slab(x,y,h,.51,.082,.52)
                        for offset in (-.14,.14):
                            trim.tube((x+offset,y,h),(x+offset,y+side*.115,h),.052,6)
            x,y,z = station(.14)
            dark.slab(x,y,z,2.12,2.22,.24)
            red.slab(x,y,z+.14,1.94,2.03,.09)
            for dx in SIDES:
                for dy in SIDES:
                    trim.tube((x+.83*dx,y+.88*dy,.28),(x+.83*dx,y+.88*dy,.47),.109,6)
        for z in (13.52,17.82):
            extent = (center-z)/29.5
            half, y = 13*extent, side*(4.2+3*extent)
            dark.slab(0,y+side*.45,z+.17,2*half,1.16,.129)
            for h in (.72,1.31):
                ivory.tube((-half,y+side*.98,z+h),(half,y+side*.98,z+h),.052)
            for n in range(11):
                x = half*(n/5-1)
                trim.tube((x,y+side*.98,z+.2),(x,y+side*.98,z+1.34),.039,6)
            for n in range(10):
                x = half*(n/5-1)
                red.tube((x,y,z-.13),(x+half/10,y,z-1.12),.091)
                red.tube((x,y,z-1.12),(x+half/10,y,z-.13),.091)
            wine.tube((-half-.4,y,z-1.12),(half+.4,y,z-1.12),.145)
        # Station canopy with a rolled leading lip and recessed lamps.
        def eave(x):
            return 6.68-.0125*x*x
        for n in range(20):
            x = (n-9.5)*.69
            ivory.slab(x,side*5.37,eave(x),.692,5.15,.14,-.025*x)
            red.slab(x,side*7.91,eave(x)-.293,.692,.16,.616,-.025*x)
            if n%2:
                trim.slab(x,side*5.37,eave(x)+.09,.051,5.21,.08)
                dark.slab(x,side*7.36,eave(x)-.129,.51,.31,.139)
                pearl.slab(x,side*7.36,eave(x)-.214,.42,.256,.04)
        for x in (-5.85,-2.96,0,2.96,5.85):
            trim.tube((x,side*6.41,4.64),(x,side*7.81,eave(x)-.16),.089)
            trim.tube((x,side*6.41,5.36),(x,side*6.41,eave(x)),.082)
    return red,wine,ivory,dark,trim,pearl


def chalet():
    iron = Finish('Wrought iron',0x374043,.63,.39)
    zinc = Finish('Aged zinc',0x859698,.57,.41)
    oak = Finish('Dark oak',0x684530,.03,.72)
    cream = Finish('Window enamel',0xe1deca,.06,.46)
    glass = Finish('Sky reflection',0x557281,.48,.18)
    lamp = Finish('Frosted globe',0xf9daa0,.06,.31,.73)
    slate = [Finish('Ardennes slate '+str(i+1),color,.07,.67)
             for i,color in enumerate((0x40505c,0x495763,0x394958))]
    def roof(x):
        return 8.495-.546*abs(x)
    for side in SIDES:
        # Lapped slate courses with half tiles at the staggered ends.
        for row in range(17):
            dist = .13+row*.26
            x = dist*side
            start = -6.575
            for n in range(33):
                end = min(6.575, -6.575+(n+1-.5*(row%2))*13.15/32)
                if end-start<.01:
                    break
                y = (start+end)/2
                choice = (row*13+n*7+n*row*11)%17
                tile = slate[0 if choice<9 else 1 if choice<14 else 2]
                tile.slab(x,y,roof(x),.291,end-start-.006,.06,-side*.44)
                start = end
        # Half-round rain gutter and bent connection at the downspout.
        for n in range(8):
            def lip(k):
                angle = math.pi*k/8
                return 4.515+.159*math.cos(angle),6.035-.159*math.sin(angle)
            a,b = lip(n),lip(n+1)
            zinc.slab(side*(a[0]+b[0])/2,0,(a[1]+b[1])/2,a[0]-b[0]+.003,13.29,.035,
                      side*(a[1]-b[1])/(a[0]-b[0]))
        for n in range(-5,6):
            y = n*1.218
            iron.tube((side*4.22,y,5.83),(side*4.64,y,5.88),.03)
            oak.tube((side*3.85,y,5.09),(side*4.26,y,5.87),.101,6)
        for end in SIDES:
            y = end*5.56
            for a,b in [((4.52,5.93),(4.52,5.68)),((4.52,5.68),(4.08,5.32)),((4.08,5.32),(4.08,.26))]:
                zinc.tube((side*a[0],y,a[1]),(side*b[0],y,b[1]),.075,12)
            for z in (.5,1.99,3.32,4.67,5.34):
                iron.tube((side*4.08,y,z),(side*4.08,y,z+.07),.099,10)
        # Track-facing dormers use gable boards on the outside of the roof skin.
        for y in (-3.46,0,3.46):
            if side<0 and y>2:
                continue  # chimney
            oak.slab(side*2.26,y,7.11,2.34,1.68,.98)
            x = side*3.44
            glass.slab(x,y,7.16,.06,1.36,.74)
            for dy in (-.721,0,.721):
                cream.slab(x+side*.045,y+dy,7.16,.079,.079,.89)
            for dz in (-.415,.045,.415):
                cream.slab(x+side*.046,y,7.16+dz,.079,1.5,.068)
            zinc.slab(x+side*.063,y,6.69,.266,1.73,.086)
            for end in SIDES:
                a,b = y,y+end*1.03
                zinc.loft([[(u,t,h) for t,h in [(min(a,b),8.19 if end>0 else 7.53),
                           (max(a,b),7.53 if end>0 else 8.19),(max(a,b),7.63 if end>0 else 8.29),
                           (min(a,b),8.29 if end>0 else 7.63)]] for u in sorted((side*.44,side*3.67))])
                oak.tube((side*3.62,y,8.19),(side*3.62,b,7.53),.098,6)
            for i in range(7):
                oak.slab(side*3.408,y,7.62+i*.081,.132,1.63-i*.229,.085)
    for n in range(31):
        y = -6.67+n*.43
        zinc.tube((0,y,8.46),(0,y+.448,8.46),.159,12,tip=.139)
    # Front balcony, curved cast-iron spindles and timber knee braces.
    for n in range(16):
        x = -3.9375+n*.525
        for s in SIDES:
            points = [(x+s*.15*math.sin(i*math.pi/7),-6.868,3.478+.838*i/7) for i in range(8)]
            for a,b in zip(points,points[1:]):
                iron.tube(a,b,.022,6,False)
        zinc.slab(x,-6.879,3.915,.094,.072,.094)
    oak.slab(0,-6.857,4.358,8.59,.137,.107)
    iron.slab(0,-6.886,3.093,8.57,.083,.211)
    zinc.slab(0,-6.94,3.17,8.646,.042,.038)
    for x in (-3.74,-1.2,1.2,3.74):
        oak.tube((x,-5.816,2.252),(x,-6.792,2.871),.107,6)
        oak.slab(x,-6.351,2.797,.163,1.117,.173)
    for x in (-1.14,1.14):
        iron.slab(x,-5.947,1.919,.144,.104,.431)
        iron.tube((x,-5.968,2.074),(x,-6.284,2.074),.031)
        iron.tube((x,-6.284,2.131),(x,-6.284,2.013),.061,8,tip=.207)
        lamp.tube((x,-6.284,2.012),(x,-6.284,1.757),.151,8,tip=.095)
        iron.tube((x,-6.284,1.753),(x,-6.284,1.668),.133,8,tip=.039)
    # Framed fascia keeps the game's lettering on the unobstructed center panel.
    for z in (5.214,6.326):
        cream.slab(0,-5.965,z,7.861,.115,.063)
    for end in SIDES:
        cream.slab(end*3.859,-5.965,5.77,.063,.116,1.12)
        for n in range(5):
            x = (n+.5)*.768*end
            iron.tube((x,-5.893,6.403),(x,-6.313,6.52),.028)
            iron.slab(x,-6.337,6.506,.408,.153,.129)
            lamp.slab(x,-6.337,6.431,.351,.141,.026)
    return iron,zinc,oak,cream,glass,lamp,*slate


def wing():
    """Silverstone's pit-facing eaves, two end trusses and glazing reveals."""
    silver = Finish('Brushed aluminium',0xbac9cf,.55,.31)
    ivory = Finish('Pearl powder coat',0xe5e9e7,.21,.31)
    navy = Finish('Oxford blue',0x183656,.34,.38)
    dark = Finish('Joint seal',0x213443,.21,.48)
    lamp = Finish('Soffit strip',0xeafaff,.08,.33,.59)
    glass = Finish('Low emissivity glass',0x41697b,.38,.155)
    def altitude(y):
        # Same cubic Hermite segments as the two ends of silverstone().
        if y<0:
            t=(y+181)/181
            return -1.4+t*(181*.011+t*(4.2-181*.028+t*(181*.017-2.8)))
        t=y/330
        return t*(330*.006+t*(4.95-330*.015+t*(330*.009-3.3)))
    def frame(index):
        phase = index/30
        fold = max(0,1-phase*2.3)
        y = index*12-180
        lift = altitude(y)
        return [Vector((x,y,h+lift)) for x,h in (
            (-2.62-fold*3.72,16.27+.68*math.cos(phase*5.62)+fold*2.84),
            (4.72+phase*6.8,16.75+fold*9.63+math.sin(phase*3*math.pi)*1.44),
            (22.52,15.48))]
    for index in range(31):
        lip,crest,back = frame(index)
        y = lip.y
        lift = altitude(y)
        for dx in (-.14,.14):
            silver.tube((-.04,y+dx,12.13+lift),lip+Vector((.28,dx,-.48)),.076)
        if index==0 or index==30:
            end = -1 if index==0 else 1
            for first,last in ((lip,crest),(crest,back)):
                def node(t,z):
                    return first.lerp(last,t)+Vector((0,end*.26,z))
                for level in (-.14,-1.19):
                    ivory.tube(node(0,level),node(1,level),.149,12)
                for rib in range(12):
                    a,b = rib/12,(rib+1)/12
                    silver.tube(node(a,-.14),node(a,-1.19),.051)
                    ivory.tube(node(a,-.14),node((a+b)/2,-1.19),.084)
                    ivory.tube(node((a+b)/2,-1.19),node(b,-.14),.084)
            for edge in (lip,crest,back):
                ivory.tube(edge,edge+Vector((0,end*.26,-1.19)),.144)
            for n in range(10):
                x = (n+.5)*2.13
                glass.slab(x,y+end*.122,13.426+lift,2.07,.097,2.796)
                silver.slab(x-1.065,y+end*.19,13.426+lift,.091,.151,3.1)
        if index==30:
            continue
        next_lip,next_crest,_ = frame(index+1)
        # Hollow rolled profiles cap the open edge of the faceted roof.
        for part,profile in ((silver,[(-.41,.05),(-.27,.27),(.16,.27),(.17,.15),(-.19,.15),(-.32,-.02)]),
                             (navy,[(-.407,.05),(-.31,-.03),(-.25,-.72),(-.36,-.77)]),
                             (ivory,[(-.36,-.77),(-.26,-.734),(.27,-.713),(.27,-.833),(-.324,-.871)])):
            # Section travels along +Y, requiring clockwise XZ outlines.
            part.loft([[tuple(p+Vector((dx,0,dz))) for dx,dz in profile] for p in (lip,next_lip)])
        for t in (.2,.5,.8):
            x,along,z = lip.lerp(next_lip,t)
            dark.slab(x+.21,along,z-.868,.418,3.02,.158)
            lamp.slab(x+.21,along,z-.964,.273,2.88,.042)
            for end in SIDES:
                silver.slab(x+.21,along+end*1.339,z-.677,.074,.376,.078)
        for t in (.25,.75):
            start = lip.lerp(next_lip,t)
            ridge = crest.lerp(next_crest,t)
            silver.tube(start+Vector((.16,0,-.431)),ridge+Vector((0,0,-.499)),.086)
            silver.tube((0,start.y,15.04+altitude(start.y)),ridge+Vector((0,0,-.499)),.059)
        sill = altitude(y+6)
        navy.slab(-.317,y+6,sill+11.793,.193,11.98,.196)
        ivory.slab(-.427,y+6,sill+11.892,.061,11.98,.055)
        for k in range(6):
            pos = y+1+2*k
            if abs(pos)<18:
                continue  # retain the existing Silverstone sign
            silver.slab(-.188,pos-1,sill+13.452,.175,.086,2.913)
            glass.slab(-.039,pos,sill+14.27,.058,1.898,.951)
            dark.slab(-.122,pos,sill+13.754,.099,1.903,.071)
            silver.slab(-.272,pos,sill+12.039,.174,1.908,.112)
            for side in SIDES:
                silver.slab(-.275,pos+side*.716,sill+12.446,.102,.047,.78)
            silver.slab(-.275,pos,sill+12.812,.095,1.996,.058)
    return silver,ivory,navy,dark,lamp,glass


def build(name, recipe, scripts=()):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.name = 'APEX | ' + name
    scene.unit_settings.system = 'METRIC'
    bpy.context.preferences.filepaths.save_version = 0
    for finish in recipe():
        finish.build(name)
    for script in scripts:
        text = bpy.data.texts.new(script.name)
        text.write(script.read_text(encoding='utf-8'))
        text.use_fake_user = True
    bpy.context.view_layer.update()
    bounds = list(zip(*(corner for obj in scene.objects for corner in obj.bound_box)))
    for area in bpy.context.screen.areas:
        if area.type != 'VIEW_3D':
            continue
        viewport = area.spaces.active
        viewport.region_3d.view_location = [(min(a)+max(a))*.5 for a in bounds]
        viewport.region_3d.view_distance = max(max(a)-min(a) for a in bounds)*1.2
        viewport.region_3d.view_rotation = Vector((.47,1,-.33)).to_track_quat('-Z','Y')
        viewport.shading.color_type = 'MATERIAL'
        viewport.shading.show_cavity = True
        viewport.overlay.show_floor = False
    sources = ROOT/'blender-sources'
    sources.mkdir(exist_ok=True)
    (ROOT/'hd').mkdir(exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(sources/(name+'.blend')),compress=True)
    bpy.ops.export_scene.gltf(filepath=str(ROOT/'hd'/(name+'.glb')),export_format='GLB',
                              export_yup=True,export_animations=False,export_texcoords=False,
                              export_normals=True,export_tangents=False,export_cameras=False,export_lights=False)


if __name__=='__main__':
    import sys
    names = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    for name,recipe in [('suzuka-wheel',wheel),('spa-chalet',chalet),('silverstone-wing',wing)]:
        if not names or name in names:
            build(name,recipe)
