"""Rebuild the seven source assemblies without modifying saved models or the shared cache."""
from pathlib import Path
import os
import sys
from tempfile import TemporaryDirectory
from unittest.mock import patch

BASE = Path(__file__).resolve().parent
if str(BASE) not in sys.path:
    sys.path.insert(0, str(BASE))

import bpycar
from bpycar_parts import FAMILIES, SampledChassis, ensure_samples


def check(car, expected):
    assert car.car_id == expected
    assert car.data and len(car.data) % 4 == 0
    for i in range(car.spec.get('images', 0)):
        with (car.folder / f'canvas-{i}.png').open('rb') as image:
            assert image.read(8) == b'\x89PNG\r\n\x1a\n'
    for field in car.spec.get('samples', {}).values():
        size = (field['nx'] + 1) * (field['ny'] + 1) * 12
        assert 0 <= field['offset'] <= len(car.data) - size
    print('Rebuilt chassis', expected, len(car.data), 'bytes')


def main():
    temp = BASE / 'tools' / 'blender' / '.bpy-temp'
    with TemporaryDirectory(dir=temp if temp.is_dir() else None) as folder, patch.dict(
            os.environ, TMP=folder, TEMP=folder, TMPDIR=folder):
        root = Path(folder)
        for vehicle in FAMILIES:
            ensure_samples(vehicle, cache=root)
            check(SampledChassis(vehicle, root), vehicle)
            # A second export should reuse a complete sample. Explicit source
            # mode or missing channels should re-enter the Node collector.
            with patch('bpycar_parts.subprocess.run') as command:
                ensure_samples(vehicle, cache=root)
                command.assert_not_called()
                ensure_samples(vehicle, cache=root, refresh=True)
                command.assert_called_once()
                command.reset_mock()
                (root / str(vehicle) / 'geometry.bin').unlink()
                ensure_samples(vehicle, cache=root)
                command.assert_called_once()
        with patch.object(bpycar, 'CACHE', root):
            bpycar.collect(list(bpycar.NAMES))
            for vehicle in bpycar.NAMES:
                check(bpycar.car_source(vehicle), vehicle)


if __name__ == '__main__':
    main()
