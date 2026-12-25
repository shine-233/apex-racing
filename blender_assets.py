"""Author the detail layers in fresh scenes and keep editable source alongside the HD folder.

Run from a fresh Blender background process or a Python with bpy 4.5.
The argument list after -- optionally restricts which scenes to regenerate.
"""
import runpy
import sys
from pathlib import Path

import bpy
from mathutils import Quaternion, Vector

BASE = Path(__file__).resolve().parent
if str(BASE) not in sys.path:
    sys.path.insert(0, str(BASE))
ASSETS = {
    'body': ('gt3-rs-rear', (0.20, -0.12, -0.04, 0.97)),
    'cockpit': ('gt3rs-cockpit', (0.7071, 0.7071, 0, 0)),
    'landmark': ('shanghai-wing', (0.75, 0.63, 0.14, 0.17)),
    'monza': ('monza-wing', (0.74, 0.66, 0.11, 0.12)),
}
for car_id in (60, 61):
    for category in ('body', 'cockpit'):
        key = f'{category}-{car_id}'
        ASSETS[key] = (key, ASSETS[category][1])

COMPLETE = {'complete': 33, 'complete-60': 60, 'complete-61': 61}


def author(group):
    if group in COMPLETE:
        from bpycar import assemble
        assemble(COMPLETE[group])
        return
    key, rotation = ASSETS[group]
    target = BASE / 'hd' / (key + '.glb')
    source = BASE / 'blender-sources' / (key + '.blend')
    target.parent.mkdir(exist_ok=True)
    source.parent.mkdir(exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    script = BASE / (group.split('-')[0] + '-blender.py')
    args = sys.argv
    try:
        sys.argv = [str(script), '--', str(target)]
        runpy.run_path(str(script), run_name='__main__')
    finally:
        sys.argv = args
    scene = bpy.context.scene
    scene.name = 'APEX | ' + key
    scene.unit_settings.system = 'METRIC'
    bpy.context.view_layer.update()
    corners = [obj.matrix_world @ Vector(corner) for obj in scene.objects
               if obj.type == 'MESH' for corner in obj.bound_box]
    bounds = list(zip(*corners))
    center = Vector([(min(axis) + max(axis)) * 0.5 for axis in bounds])
    width = max(max(axis) - min(axis) for axis in bounds)
    for space in bpy.context.screen.areas:
        if space.type == 'VIEW_3D':
            view = space.spaces.active
            view.region_3d.view_location = center
            view.region_3d.view_distance = width * 1.14
            view.region_3d.view_rotation = Quaternion(rotation).normalized()
            view.clip_start = 0.0005 if width < 5 else 0.035
            view.overlay.show_floor = False
            view.shading.color_type = 'MATERIAL'
            view.shading.show_cavity = True
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.preferences.filepaths.save_version = 0
    # Keep the model generator with the mesh for users editing the authored file.
    text = bpy.data.texts.new(script.name)
    text.write(script.read_text(encoding='utf-8'))
    text.use_fake_user = True
    if group.startswith('body'):
        for filename in ('bpycar_details.py', 'bpycar.py', 'bpycar_finish.py', 'bpycar_source.mjs', 'bpycar_geometry.js'):
            extra = bpy.data.texts.new(filename)
            extra.write((BASE / filename).read_text(encoding='utf-8'))
            extra.use_fake_user = True
    bpy.ops.wm.save_as_mainfile(filepath=str(source), compress=True, copy=True)


if __name__ == '__main__':
    keys = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    if not keys:
        keys = [*ASSETS, *COMPLETE]
    if 'refresh-992' in keys:
        from bpycar import collect
        collect(COMPLETE.values())
        keys.remove('refresh-992')
    for group in keys:
        author(group)
