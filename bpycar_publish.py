"""Export the selected HD parts only, without writing .blend scenes or persistent caches."""
import argparse
from importlib import import_module
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

import bpy

BASE = Path(__file__).resolve().parent
if str(BASE) not in sys.path:
    sys.path.insert(0, str(BASE))
from bpycar_parts import FAMILIES, SampledChassis, ensure_samples, export

KINDS = ('body', 'cockpit')


def publish(directory, selected):
    directory.mkdir(parents=True, exist_ok=True)
    # One Blender process per batch and one source sample per vehicle. Stage
    # on the destination filesystem so an interrupted export never truncates
    # a previously published GLB. Source assets outlive both builders.
    with TemporaryDirectory(prefix='.apex-author-', dir=directory) as staging:
        folder = Path(staging)
        pending = []
        for vehicle, family in FAMILIES.items():
            kinds = [k for k in KINDS if f'{k}:{vehicle}' in selected]
            if not kinds:
                continue
            # A restricted Blender installation may only allow child
            # processes to create browser profiles inside the project.
            env = dict(os.environ, TMP=str(folder), TEMP=str(folder), TMPDIR=str(folder))
            ensure_samples(vehicle, cache=folder, env=env)
            chassis = SampledChassis(vehicle, folder)
            for kind in kinds:
                bpy.ops.wm.read_factory_settings(use_empty=True)
                module = import_module(f'bpycar_{family}_{kind}')
                module.build(chassis, True)
                pending.append(export(f'{kind}-{vehicle}', folder))
            del chassis
        for source in pending:
            target = directory / source.name
            source.replace(target)
            print('Published', target.name, target.stat().st_size, 'bytes')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('assets', nargs='+', choices=[f'{kind}:{v}' for v in FAMILIES for kind in KINDS])
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else sys.argv[1:])
    publish(args.output.resolve(), set(args.assets))
