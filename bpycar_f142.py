"""Regenerate vehicle 34 from the original local game builders with bpy 4.5."""
from pathlib import Path
import sys
import bpy
from mathutils import Vector

BASE = Path(__file__).resolve().parent
if str(BASE) not in sys.path:
    sys.path.insert(0, str(BASE))
from bpycar_parts import ensure_samples
from bpycar_f142_parts import F142, embed, export, save

SOURCES = ['bpycar_f142.py','bpycar_f142_parts.py','bpycar_parts.py','bpycar_f142_geometry.js','bpycar_f142_source.mjs',
           'bpycar_archive.js','bpycar_collect.mjs',
           'bpycar_details.py','bpycar_finish.py','cockpit-blender.py',
           'ferrari458.js','ferrari458-profile.js','ferrari458-detail.js','cockpit.js','rims.js',
           'wheelBrake.js','coachkit.js','italia.js','dashboard.js','models.js','catalog.js','drive.js',
           'sculpt.js','roadTyre.js','slick.js','bpycar.py','bpycar_running_gear.py']


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    scene.unit_settings.system='METRIC'
    scene.unit_settings.length_unit='METERS'
    return scene


def detail_scene(car,kind):
    if kind=='body':
        from bpycar_f142_body import build
        description='车身附加件位于整车坐标，涵盖气道格栅、舱盖、车门、翼子板、灯具、排气及发动机上方的附件。'
        distance=6.15
    else:
        from bpycar_f142_cockpit import build
        description='座舱附加件位于驾驶员视点坐标。F142WheelTrim 的原点与方向盘中心重合，固定件归入 F142Cockpit。'
        distance=.84
    stem=kind+'-34'
    reset()
    build(car,True)
    export(stem)
    scene=reset()
    scene.name='F142 / '+kind.title()+' details'
    parts=build(car,False)
    guide='''Ferrari 458 Italia     /     APEX 34

'''+description+'''
本文件单独收纳 HD 附件。车辆原始表面、灯光和组合后的全部零件保存在 ferrari458-complete.blend。
长度单位为米，车辆前进方向为 +Y，Z 轴向上。修改时可选中每个子总成的空物体，也可直接进入网格编辑模式。
运行 python bpycar_f142.py -- all 可从项目工作目录重新生成整车和两套附件。
'''
    embed(SOURCES+['bpycar_f142_'+kind+'.py'])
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
    ensure_samples(34, refresh='all' in modes or 'source' in modes)
    car=F142()
    for name in ('body','cockpit'):
        if 'all' in modes or name in modes:
            detail_scene(car,name)
    if 'all' in modes or 'complete' in modes:
        from bpycar_f142_scene import build
        reset()
        build(car,SOURCES)


if __name__=='__main__':
    main()
