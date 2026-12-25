"""Regenerate vehicle 6 from the original local game builders with bpy 4.5."""
from pathlib import Path
import sys
import bpy
from mathutils import Vector

BASE = Path(__file__).resolve().parent
if str(BASE) not in sys.path:
    sys.path.insert(0, str(BASE))
from bpycar_parts import ensure_samples
from bpycar_f499p_parts import F499P, embed, export, save

SOURCES = ['bpycar_f499p.py','bpycar_f499p_parts.py','bpycar_parts.py','bpycar_f499p_source.mjs','bpycar_details.py','bpycar_finish.py','cockpit-blender.py','prototypes.js']


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    scene.unit_settings.system='METRIC'
    scene.unit_settings.length_unit='METERS'
    return scene


def detail_scene(car,kind):
    if kind=='body':
        from bpycar_f499p_body import build
        description='Race trim and seat in vehicle coordinates. The seat and harness follow the chassis.'
        distance=6.15
    else:
        from bpycar_f499p_cockpit import build
        description='座舱附加件位于驾驶员视点坐标。F499PWheelTrim 的原点与方向盘中心重合，固定件归入 F499PCockpit。'
        distance=.84
    stem=kind+'-6'
    reset()
    build(car,True)
    export(stem)
    scene=reset()
    scene.name='F499P / '+kind.title()+' details'
    parts=build(car,False)
    guide='Ferrari 499P  /  APEX 06\n'+description+'\nHD addenda, metres, +Y forward, Z vertical. Regenerate with python bpycar_f499p.py -- all.'
    embed(SOURCES+['bpycar_f499p_'+kind+'.py'])
    focus=Vector((0,0,.54)) if kind=='body' else Vector((0,.522,-.163))
    position=Vector((-1.419,1,.74)) if kind=='body' else Vector((-.31,-1,.17))
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type!='VIEW_3D':
                continue
            space=area.spaces.active
            space.clip_start=.001
            space.shading.color_type='MATERIAL'
            space.overlay.show_floor=False
            space.overlay.show_extras=False
            space.region_3d.view_location=focus
            space.region_3d.view_distance=distance
            space.region_3d.view_rotation=(-position).to_track_quat('-Z','Y')
    bpy.context.view_layer.objects.active=parts[0]
    parts[0].select_set(True)
    save(stem,guide)


def main():
    args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else sys.argv[1:]
    modes=args or ['all']
    ensure_samples(6, refresh='all' in modes or 'source' in modes)
    car=F499P()
    for name in ('body','cockpit'):
        if 'all' in modes or name in modes:
            detail_scene(car,name)


if __name__=='__main__':
    main()
