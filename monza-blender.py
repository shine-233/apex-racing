"""Serraglio banking bridge, fitted to landmarks.js and monza.js (metres).

Blender +Y is down track. No third party textures, fonts or geometry.
The coarse bridge, its road sign, supports and railings stay in the base scene.
"""
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Vector


SIDES = (-1, 1)
HALF_WIDTH = 5.31 + .095 * (1 - math.cos(math.pi * (3027 / 5793 - .5) * 10))
SPAN = HALF_WIDTH + 5.52 + 2.65
BANK = .046
SEED = 1922
RNG = random.Random(SEED)
MATERIALS = {
    'Calcite': ('b9b4a1', .04, .88),
    'Cast concrete': ('827d6e', .02, .91),
    'Soot': ('49463f', .07, .93),
    'Corten': ('754a35', .27, .69),
    'Zinc': ('827e74', .54, .45),
    'Oxide': ('9c633c', .17, .83),
}
LIME, CAST, DARK, RUST, METAL, OXIDE = MATERIALS


def linear(byte):
    c = byte / 255
    return c / 12.92 if c < .04045 else ((c+.055)/1.055)**2.4


class Batch:
    def __init__(self):
        self.vertices = []
        self.faces = []
        self.smooth = []

    def sweep(self, sections, smooth=False, cap=True):
        offset = len(self.vertices)
        n = len(sections[0])
        for i, section in enumerate(sections):
            self.vertices.extend(section)
            if i == 0:
                continue
            row = offset + (i-1) * n
            for j in range(n):
                a, b = row+j, row+(j+1)%n
                self.faces.append((a, b, b+n, a+n))
                self.smooth.append(smooth)
        if cap:
            self.faces.extend((tuple(reversed(range(offset, offset+n))),
                               tuple(range(len(self.vertices)-n, len(self.vertices)))))
            self.smooth.extend((False, False))

    def emit(self, name):
        tint, metallic, roughness = MATERIALS[name]
        color = tuple(linear(c) for c in bytes.fromhex(tint)) + (1.0,)
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        mat.diffuse_color = color
        mat.metallic = metallic
        mat.roughness = roughness
        mat.use_backface_culling = True
        socket = mat.node_tree.nodes.get('Principled BSDF').inputs
        socket['Base Color'].default_value = color
        socket['Metallic'].default_value = metallic
        socket['Roughness'].default_value = roughness
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.vertices, [], self.faces)
        mesh.polygons.foreach_set('use_smooth', self.smooth)
        mesh.update()
        mesh.materials.append(mat)
        ob = bpy.data.objects.new('Serraglio | ' + name, mesh)
        bpy.context.scene.collection.objects.link(ob)


parts = {name: Batch() for name in MATERIALS}


def box(material, x, y, z, width, depth, height, bevel=0):
    w, d, h = width/2, depth/2, height/2
    contour = [(-d, -h), (d, -h), (d, h), (-d, h)]
    if bevel:
        b = min(bevel, d*.85, h*.85)
        contour = [(-d+b, -h), (d-b, -h), (d, -h+b), (d, h-b),
                   (d-b, h), (-d+b, h), (-d, h-b), (-d, -h+b)]
    parts[material].sweep([[(x+side*w, y+v, z+u) for v, u in contour] for side in SIDES])


def rod(material, first, end, radius, count=8, cap=False):
    start, stop = Vector(first), Vector(end)
    axis = (stop-start).normalized()
    a = axis.orthogonal().normalized()
    b = axis.cross(a)
    ring = [radius*(a*math.cos(math.tau*i/count)+b*math.sin(math.tau*i/count)) for i in range(count)]
    parts[material].sweep([[origin+delta for delta in ring] for origin in (start, stop)], count>6, cap)


def rust_run(x, y, z, length, width, face=-1):
    # A tapered, irregular oxide run directly below a water trap.
    offset = 0.0
    sections = []
    for f in (0, .14, .38, .61, .76, .98, 1):
        offset += RNG.uniform(-.26, .26)*width
        half = width*(1-f*.945)*RNG.uniform(.65, 1.2)/2
        contour = [(-half, -.0008), (half, -.0008), (half*.81, .006), (-half*.81, .006)]
        sections.append([(x+offset+u, y+face*v, z-f*length) for u,v in (contour if face<0 else contour[::-1])])
    parts[RUST if RNG.random()<.66 else OXIDE].sweep(sections, cap=False)


def rails():
    # Keep the original stand-off and post pitch so low and high LODs coincide.
    run = SPAN+.17
    count = math.ceil(2*run/1.92)
    for face in SIDES:
        base = 7.18 + 1.34 + face*7.12*math.sin(BANK)
        y = face*7.12*math.cos(BANK)
        # Rolled steel cap with a narrow drip channel and underside arris.
        box(CAST, 0, y+face*.204, base+.078, run*2, .142, .123, .025)
        box(DARK, 0, y+face*.246, base+.009, run*2, .059, .035, .012)
        box(LIME, 0, y+face*.263, base+.123, run*2, .03, .018)
        for i in range(count+1):
            x = run*(2*i/count-1)
            box(DARK, x, y, base+.14, .234, .263, .056, .014)
            box(RUST, x, y, base+.19, .112, .121, .063, .014)
            for edge in SIDES:
                rod(METAL, (x+.082*edge, y, base+.158), (x+.082*edge, y, base+.201), .022, 6, True)
            for level in (.482, .872, 1.322):
                box(RUST, x, y+face*.039, base+level, .139, .033, .096, .011)
                rod(OXIDE, (x, y+face*.051, base+level), (x, y+face*.074, base+level), .023, 6, True)
            if i<count and i%3==0:
                rod(RUST, (x, y, base+1.31), (x+run*2/count, y, base+.176), .022, 6)
            for _ in range(2):
                rust_run(x+RNG.uniform(-.09,.09), face*7.25*math.cos(BANK), base-.01,
                         RNG.uniform(.11,.33), RNG.uniform(.023,.063), face)


def soffit():
    # A chamfered bearing flange for each of the nine longitudinal girders.
    for i in range(-4, 5):
        y = i*1.66
        half = SPAN-1.31
        box(CAST, 0, y, 6.132, half*2, .814, .158, .056)
        for flank in SIDES:
            box(DARK, 0, y+flank*.356, 6.233, half*2, .067, .069, .012)
            box(LIME if i%2 else CAST, 0, y+flank*.368, 6.104, half*2, .057, .063, .018)
        for side in SIDES:
            for j in range(1, 6):
                x = side*(.52+2.09*(j-1))
                box(DARK, x, y, 6.051, .015, .674, .012)
                if j%2:
                    for edge in SIDES:
                        rod(DARK, (x+.12, y+edge*.19, 6.06), (x+.12, y+edge*.19, 6.046), .029, 8, True)
    # Cable tray and drop cleats crossing the road out of the sightline.
    for side in SIDES:
        y = side*5.86
        for i in range(-5, 6):
            x = 2.24*i
            box(METAL, x, y, 6.32, .042, .051, .644)
            box(RUST, x, y, 6.021, .069, .48, .043, .008)
        for edge in SIDES:
            rod(METAL, (-11.6,y+edge*.12,6.116), (11.6,y+edge*.12,6.116), .068, 10, True)
            for x in (-9.7, -5.4, -.47, 5.2, 10.1):
                rod(RUST, (x-.045,y+edge*.12,6.116), (x+.045,y+edge*.12,6.116), .083, 10, True)


def sign_and_water():
    # Folded sign returns sit outside the existing dynamic lettering.
    for side in SIDES:
        box(METAL, 0, -7.36, 7.26+side*.579, 10.699, .106, .034, .009)
        box(DARK, side*5.317, -7.362, 7.26, .038, .12, 1.14, .008)
        for i in range(12):
            x = side*(.2+.445*i)
            for level in (6.684,7.836):
                rod(METAL, (x,-7.403,level), (x,-7.427,level), .019, 6, True)
        drain = side*(SPAN+.39)
        # Rolled bends and an expansion collar on the existing downpipe.
        for z in (1.77, 4.354, 6.824):
            rod(CAST, (drain,-7.42,z-.079), (drain,-7.42,z+.079), .111, 16, True)
            for direction in SIDES:
                low = z+direction*.074
                rod(METAL, (drain,-7.42,low-.019), (drain,-7.42,low+.019), .119, 16, True)
        box(METAL, drain, -7.57, 7.175, .383, .038, .202, .013)
        for i in range(6):
            box(DARK, drain+(i-2.5)*.053, -7.595, 7.177, .026, .019, .15, .007)
        for i in range(7):
            x = side*SPAN
            z = .26+i*.729+.373
            for flank in SIDES:
                edge = x+flank*.674
                rod(DARK, (edge,-7.194,z), (edge,-7.213,z), .026, 9, True)
                rust_run(edge, -7.1845, z-.016, RNG.uniform(.12,.33), RNG.uniform(.018,.036))


def build(output):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = 'METRIC'
    # Blender resets its scene, but a second build in this interpreter still
    # has the previous Python vertex batches and the advanced rust pattern.
    parts.clear()
    parts.update((name, Batch()) for name in MATERIALS)
    RNG.seed(SEED)
    rails()
    soffit()
    sign_and_water()
    for name, batch in parts.items():
        batch.emit(name)
    output.parent.mkdir(exist_ok=True, parents=True)
    result = bpy.ops.export_scene.gltf(filepath=str(output), export_format='GLB', export_yup=True,
                                       export_texcoords=False, export_animations=False, export_normals=True,
                                       export_tangents=False, export_cameras=False, export_lights=False)
    if 'FINISHED' not in result:
        raise RuntimeError('Unable to export the Monza banking bridge')


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else sys.argv[1:]
    build(Path(args[0] if args else 'monza-wing.glb').expanduser().resolve())
