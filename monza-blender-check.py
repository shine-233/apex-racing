"""Exercise the in-memory generator, optionally exporting twice with --blender."""
import json
import sys
from pathlib import Path
from runpy import run_path
from struct import unpack_from
from tempfile import TemporaryDirectory
from unittest import TestCase, main, skipUnless
from unittest.mock import Mock, patch

SOURCE = Path(__file__).with_name('monza-blender.py')
EXPORT = __name__ == '__main__' and '--blender' in sys.argv


class MonzaBuildTest(TestCase):
    def test_repeated_build(self):
        bpy = Mock()
        with patch.dict('sys.modules', {'bpy': bpy, 'mathutils': Mock()}):
            build = run_path(str(SOURCE))['build']
        source = build.__globals__
        output = Mock()
        export = bpy.ops.export_scene.gltf
        export.return_value = {'FINISHED'}

        # Use the real box and weathering sweeps. Stub Blender's Vector-based
        # cylinders and data-block creation, neither of which owns the batches.
        def collect():
            build(output)
            return {name: (tuple(batch.vertices), tuple(batch.faces))
                    for name, batch in source['parts'].items()}

        with patch.dict(source, {'rod': Mock()}), patch.object(source['Batch'], 'emit'):
            original = collect()
            self.assertTrue(any(vertices for vertices, _ in original.values()))
            for name, batch in source['parts'].items():
                self.assertEqual(len(batch.faces), len(batch.smooth), name)
                for face in batch.faces:
                    self.assertGreaterEqual(len(set(face)), 3, name)
                    self.assertGreaterEqual(min(face), 0, name)
                    self.assertLess(max(face), len(batch.vertices), name)
            self.assertEqual(export.call_args.kwargs['export_format'], 'GLB')
            self.assertTrue(export.call_args.kwargs['export_yup'])
            self.assertTrue(export.call_args.kwargs['export_normals'])
            self.assertEqual(original, collect())
            export.return_value = {'CANCELLED'}
            with self.assertRaisesRegex(RuntimeError, 'Monza'):
                build(output)
            export.return_value = {'FINISHED'}
            self.assertEqual(original, collect())

    @skipUnless(EXPORT, 'use the bundled Python and --blender for real GLB exports')
    def test_standalone_export(self):
        # The generator clears the scene. Always run this test from a fresh,
        # standalone Python interpreter, outside an interactive Blender session.
        self.assertNotIn('bpy', sys.modules)
        build = run_path(str(SOURCE))['build']
        with TemporaryDirectory() as temp:
            output = Path(temp) / 'monza-wing.glb'
            build(output)
            first = output.read_bytes()
            second = output.with_name('repeat.glb')
            build(second)
            self.assertTrue(first == second.read_bytes(), 'exports differ in one interpreter')
        magic, version, size, length, kind = unpack_from('<4sIII4s', first)
        self.assertEqual((magic, version, size, kind), (b'glTF', 2, len(first), b'JSON'))
        scene = json.loads(first[20:20+length])
        parts = [part for mesh in scene['meshes'] for part in mesh['primitives']]
        self.assertEqual(len(parts), len(build.__globals__['MATERIALS']))
        self.assertEqual(len({part['material'] for part in parts}), len(parts))
        triangles = 0
        for part in parts:
            attrs = part['attributes']
            self.assertEqual(scene['accessors'][attrs['NORMAL']]['count'],
                             scene['accessors'][attrs['POSITION']]['count'])
            self.assertEqual(part.get('mode', 4), 4)
            count = scene['accessors'][part['indices']]['count']
            self.assertTrue(count and count % 3 == 0)
            triangles += count // 3
        print(f'Repeated Monza GLB export: {size} bytes, {len(parts)} parts, {triangles} triangles')


if __name__ == '__main__':
    if EXPORT:
        sys.argv.remove('--blender')
    main()
