"""Blender 4.5 authoring pass for APEX. Run after landscape-data.py.
blender -b --factory-startup -P landscape-blender.py -- IT AT JP BE MC
"""
from pathlib import Path
import sys
import json
import numpy as np
import bpy

ROOT=Path(__file__).resolve().parent
SOURCE=ROOT/'blender-sources'
GLB=ROOT/'hd'
GLB.mkdir(exist_ok=True)
SOURCE.mkdir(exist_ok=True)

CREDIT=('produced using Copernicus WorldDEM-90 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.')
FINE_CREDIT=CREDIT.replace('WorldDEM-90','WorldDEM-30')


def make_mesh(key,xyz,rgb,ratio,samples,meta,layer=0):
    name=f'Horizon_{key}_{layer}'
    rows,cols,_=xyz.shape
    # Ordered from the rim towards the viewer for the no-depth sky pass.
    v=np.arange((rows-1)*cols,dtype=np.int32).reshape(rows-1,cols)[::-1].flatten()
    u=v+1-(v%cols==cols-1)*cols
    faces=np.stack([v,u,u+cols,v+cols],-1)
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(xyz.reshape(-1,3).tolist(),[],faces.tolist(),shade_flat=False)
    mesh.update()
    tex=mesh.uv_layers.new(name='DepthScale')
    indices=np.empty(len(mesh.loops),dtype='i4')
    mesh.loops.foreach_get('vertex_index',indices)
    coords=np.stack([ratio.flatten()[indices],1-(indices//cols)/(rows-1)],-1)
    tex.data.foreach_set('uv',coords.astype('f4').flatten())
    col=mesh.color_attributes.new(name='Relief',type='FLOAT_COLOR',domain='POINT')
    rgba=np.ones((len(mesh.vertices),4),dtype='f4')
    rgba[:,:3]=rgb.reshape(-1,3)
    col.data.foreach_set('color',rgba.flatten())
    mesh.color_attributes.active_color=col
    mesh.color_attributes.render_color_index=0
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    # A source artist can inspect each actual DEM observation in Blender's
    # Spreadsheet, independent of the camera projection and depth smoothing.
    for field,values in zip(('Elevation_EGM2008_m','Distance_m','Bearing_true_deg','GLO_30_weight'),samples):
        attr=mesh.attributes.new(name=field,type='FLOAT',domain='POINT')
        attr.data.foreach_set('value',np.vstack([values[0],values]).flatten())
    skirt=obj.vertex_groups.new(name='Skirt | decorative')
    skirt.add(list(range(cols)),1,'REPLACE')
    material=bpy.data.materials.new(name='Hillside + skylight')
    material.use_nodes=True
    nodes=material.node_tree.nodes
    nodes.clear()
    output=nodes.new('ShaderNodeOutputMaterial')
    emission=nodes.new('ShaderNodeEmission')
    tint=nodes.new('ShaderNodeVertexColor')
    tint.layer_name='Relief'
    output.location=(420,0)
    emission.location=(190,0)
    tint.location=(-40,0)
    links=material.node_tree.links
    links.new(tint.outputs['Color'],emission.inputs['Color'])
    links.new(emission.outputs[0],output.inputs[0])
    obj.data.materials.append(material)
    obj['attribution']=CREDIT+('\n'+FINE_CREDIT if meta.get('fineTiles') else '')
    obj['site']=key
    obj['projection']='Blender x right, y forward, z up. Divide position by DepthScale.u to recover metres relative to the survey origin. The bottom skirt is decorative.'
    obj['source']='https://registry.opendata.aws/copernicus-dem/'
    obj['horizontalCRS']='WGS84'
    obj['verticalCRS']='EGM2008'
    obj['latitude']=meta['lat']
    obj['longitude']=meta['lon']
    obj['headingDegrees']=meta['headingDegrees']
    obj['datumMetres']=meta['datum']
    obj['nearMetres']=meta['near']
    obj['farMetres']=meta['far']
    obj['terrainPalette']=meta['palette']
    obj['sourceTiles']=', '.join(meta['tiles'])
    obj['columns']=cols
    obj['rows']=rows
    if meta.get('rasterSources'):
        obj['peakRefinements']=meta['peakRefinements']
        obj['rasterDigests']=json.dumps({item['file']:item.get('sha256',item.get('fill'))
            for item in meta['rasterSources']},sort_keys=True,separators=(',',':'))
    if meta.get('fineTiles'):
        obj['fineSourceTiles']=', '.join(meta['fineTiles'])
    local=meta.get('local_scale',0)
    obj['baseScale']=local or (1890 if meta['dynamic'] else 1770)/meta['range']
    if local:
        obj['routeCenterY']=meta['center_y']
    return obj


def build(key,sources_only=False):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version=0
    scene=bpy.context.scene
    scene.name='APEX | '+key+' | Copernicus DEM'
    scene.unit_settings.system='METRIC'
    scene.view_settings.view_transform='Standard'
    with np.load(ROOT/'landscape-data'/(key+'.npz')) as heights:
        meta=json.loads(heights['meta'].item())
        points=heights['xyz']
        obj=make_mesh(key,points,heights['rgb'],heights['ratio'],heights['samples'],meta)
    # Aim the source camera at a broad elevated part of the landscape.
    # Camera, material and source texts stay in the editable .blend only.
    radial=np.hypot(points[:,:,0],points[:,:,1])
    horizon=(points[:,:,2]/radial).max(axis=0)
    span=len(horizon)//12
    weight=np.hanning(span*2+1)
    sight=np.convolve(np.pad(horizon,(span,span),mode='wrap'),weight/weight.sum(),mode='valid')
    heading=sight.argmax()*2*np.pi/len(horizon)
    elevation=np.arctan(max(.002,sight.max()*.45))
    extent=max(5000,1.25*float(radial.max()))
    camera=bpy.data.cameras.new('Horizon study')
    camera.lens=52
    camera.clip_end=extent
    cam=bpy.data.objects.new('Horizon study',camera)
    scene.collection.objects.link(cam)
    cam.rotation_euler=(np.pi*.5+elevation,0,-heading)
    scene.camera=cam
    for label,yaw in [('Course forward',0),('True north',-meta['heading'])]:
        guide=bpy.data.objects.new(label,camera)
        scene.collection.objects.link(guide)
        guide.rotation_euler=(np.pi*.5,0,-yaw)
    world=bpy.data.worlds.new('Blue daylight')
    world.color=(.42,.61,.82)
    scene.world=world
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                space=area.spaces.active
                space.clip_end=extent
                space.region_3d.view_perspective='CAMERA'
                space.overlay.show_overlays=False
                space.shading.color_type='VERTEX'
                space.shading.light='FLAT'
                space.shading.background_type='WORLD'
    for filename in ['landscape-data.py','landscape-blender.py','landscape-register.py','landscape-preview.py','landscape-notes.md']:
        text=bpy.data.texts.new(filename)
        source=ROOT/'docs'/'notes'/filename if filename.endswith('.md') else ROOT/filename
        text.write(source.read_text(encoding='utf8'))
        text.use_fake_user=True
    summary=bpy.data.texts.new('Terrain reference.txt')
    summary.write(obj['attribution']+'\nhttps://registry.opendata.aws/copernicus-dem/\n\n'+
        'APEX projected relief for distant scenery. NOT survey-grade geometry.\n'+
        'Positions are scaled by UV.x, after curvature compensation.\n'+
        'Point fields retain source height, distance, true bearing and GLO-30 contribution.\n'+
        'The decorative skirt duplicates the adjacent inner ring observation.\n'+
        'Colours, snow cover and illumination are authored approximations.\n\n'+
        json.dumps(meta,indent=2))
    summary.use_fake_user=True
    obj.select_set(True)
    bpy.context.view_layer.objects.active=obj
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE/f'landscape-{key}.blend'),compress=True,copy=True)
    if sources_only:return
    result=bpy.ops.export_scene.gltf(filepath=str(GLB/f'landscape-{key}.glb'),export_format='GLB',
            export_yup=True,export_normals=False,export_texcoords=True,export_tangents=False,
            export_vertex_color='ACTIVE',export_all_vertex_colors=False,export_materials='NONE',
            export_attributes=False,export_extras=True,export_animations=False,export_cameras=False,export_lights=False,
            export_copyright=obj['attribution'])
    if 'FINISHED' not in result: raise RuntimeError('Cannot produce '+key)


if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else sys.argv[1:]
    sources_only='--sources-only' in args
    if sources_only:args.remove('--sources-only')
    for key in args or sorted(f.stem for f in (ROOT/'landscape-data').glob('*.npz')):
        build(key,sources_only)
