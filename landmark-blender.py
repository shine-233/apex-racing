import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector


HALF_SPAN = 7 + 5.52 + 20.4
ROOF = HALF_SPAN + 4.5
TIP = 43.8
SIDES = (-1, 1)
FINISHES = {
    'Porcelain aluminium': ('dadbd5', .31, .34),
    'Satin sill': ('88969c', .54, .36),
    'Shadow joint': ('25333e', .32, .48),
    'Celadon frit': ('6d9d9c', .25, .2),
    'Vermilion': ('b62333', .21, .3),
    'Diffuser': ('eceddd', .03, .55),
}
ENAMEL, SILVER, SEAL, FRIT, RED, LIGHT = FINISHES


def linear_colour(hex_code):
    components = [int(hex_code[index:index + 2], 16) / 255 for index in (0, 2, 4)]
    return tuple(value / 12.92 if value < .04045 else ((value + .055) / 1.055) ** 2.4
                 for value in components) + (1.0,)


def metal(name):
    colour, metallic, roughness = FINISHES[name]
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    material.use_backface_culling = True
    shader = material.node_tree.nodes.get('Principled BSDF')
    tint = linear_colour(colour)
    material.diffuse_color = tint
    material.metallic = metallic
    material.roughness = roughness
    shader.inputs['Base Color'].default_value = tint
    shader.inputs['Metallic'].default_value = metallic
    shader.inputs['Roughness'].default_value = roughness
    if name == LIGHT:
        emission = shader.inputs.get('Emission Color') or shader.inputs['Emission']
        emission.default_value = tint
        shader.inputs['Emission Strength'].default_value = .48
    return material


def road_height(distance):
    phase = distance / 410
    return phase * (.82 + phase * (1.26 * 3 - .82 * 2 - 1.64 + phase * (.82 + 1.64 - 1.26 * 2)))


GRADE = (road_height(138) - road_height(114)) / 24


def deck(across, forward, level):
    return (across, forward, level + forward * GRADE)


class Surface:
    def __init__(self):
        self.points = []
        self.faces = []
        self.smooth = []

    def sweep(self, sections, smooth=False, caps=True):
        first = len(self.points)
        stride = len(sections[0])
        for section in sections:
            self.points.extend(section)
        for corner in range(first, len(self.points) - stride):
            adjacent = corner + 1 if (corner - first + 1) % stride else corner + 1 - stride
            self.faces.append((corner, adjacent, adjacent + stride, corner + stride))
            if smooth:
                self.smooth.append(len(self.faces) - 1)
        if caps:
            self.faces.append(tuple(reversed(range(first, first + stride))))
            self.faces.append(tuple(range(len(self.points) - stride, len(self.points))))

    def build(self, name):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.points, [], self.faces)
        for index in self.smooth:
            mesh.polygons[index].use_smooth = True
        mesh.materials.append(metal(name))
        mesh.update()
        part = bpy.data.objects.new('Shanghai | ' + name, mesh)
        bpy.context.scene.collection.objects.link(part)


def block(parts, finish, across, forward, level, width, depth, height):
    sections = []
    for side in SIDES:
        sections.append([deck(across + side * width / 2, forward + along * depth / 2, level + up * height / 2)
                         for along, up in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    parts[finish].sweep(sections)


def pipe(parts, finish, start, end, radius, sides=8, capped=False):
    origin, target = Vector(start), Vector(end)
    axis = (target - origin).normalized()
    tangent = axis.orthogonal().normalized()
    normal = axis.cross(tangent)
    radial = [radius * (tangent * math.cos(math.tau * index / sides) + normal * math.sin(math.tau * index / sides))
              for index in range(sides)]
    parts[finish].sweep([[tuple(point + offset) for offset in radial] for point in (origin, target)], True, capped)


def fairing(parts, finish, face, samples, bottom, top, depth, thickness, bevel=0):
    sections = []
    for across in samples:
        lower, upper = bottom(across), top(across)
        reach = depth(across) if callable(depth) else depth
        front, back = face * reach, face * (reach - thickness)
        cut = min(bevel, .42 * (upper - lower), .42 * thickness)
        if cut:
            outline = [(back, lower), (front - face * cut, lower), (front, lower + cut),
                       (front, upper - cut), (front - face * cut, upper), (back, upper)]
        else:
            outline = [(back, lower), (front, lower), (front, upper), (back, upper)]
        if face < 0:
            outline.reverse()
        sections.append([deck(across, along, height) for along, height in outline])
    parts[finish].sweep(sections)


def stations(start, end, count):
    return [start + (end - start) * index / count for index in range(count + 1)]


def roof_height(across):
    return 26.18 - .00145 * across ** 2 + .49 * (across / ROOF) ** 6


def roof_depth(across):
    return 12.95 - 1.67 * (min(1, abs(across) / ROOF)) ** 2


def crown(across):
    offset = abs(across)
    if offset <= ROOF:
        return roof_height(across) + .55
    fraction = (offset - ROOF) / (TIP - ROOF)
    return roof_height(ROOF) + .55 - 3.61 * fraction ** 1.48


def keel(across):
    return 15.38 + 5.48 * (abs(across) / TIP) ** 2.55


def nose(across):
    return roof_depth(across) + .32 + 1.06 * (abs(across) / TIP) ** 2


def apron(face, across):
    full = nose(across) + .46
    if face > 0:
        return full
    phase = min(1, max(0, (abs(across) - 15.24) / 2.08))
    return 10.68 + (full - 10.68) * phase ** 2 * (3 - 2 * phase)


def aperture_top(across):
    return 25.46 - .00158 * across ** 2 - 1.55 * (abs(across) / 22.2) ** 18


def aperture_base(across):
    return 18.73 + .00143 * across ** 2 + 1.43 * (abs(across) / 22.2) ** 18


def upper_bead(across):
    return aperture_top(across) - min(1.49, (aperture_top(across) - aperture_base(across)) * .37)


def lower_bead(across):
    return aperture_base(across) + min(1.14, (aperture_top(across) - aperture_base(across)) * .31)


def outer_lights(across):
    phase = (abs(across) - 25.1) / 11.3
    return (1.44 - 1.12 * phase) * (1 - .51 * (1 - phase) ** 11 - .61 * phase ** 10)


def shoulder(parts, face, side):
    opening = [side * offset for offset in stations(25.1, 36.4, 22)]
    lower = lambda across: 21.64 - outer_lights(across)
    upper = lambda across: 21.64 + outer_lights(across)
    shoulder_edge = lambda across: nose(across) + .46
    fairing(parts, ENAMEL, face, sorted(opening), keel, lower, shoulder_edge, 2.9, .065)
    fairing(parts, ENAMEL, face, sorted(opening), upper, crown, shoulder_edge, 2.9, .065)
    fairing(parts, SEAL, face, sorted(opening), lower, upper, lambda across: shoulder_edge(across) - .31, .12)
    for start, end, count in ((22.2, 25.1, 6), (36.4, TIP, 16)):
        samples = sorted(side * offset for offset in stations(start, end, count))
        fairing(parts, ENAMEL, face, samples, keel, crown, shoulder_edge, 2.9, .065)
    for offset in (26.3, 28.5, 30.7, 32.9, 35.1):
        across = side * offset
        block(parts, SILVER, across, face * (shoulder_edge(across) - .265), 21.64, .086, .136, 2 * outer_lights(across) + .04)
    for offset in (23.67, 37.86):
        across = side * offset
        bottom, top = keel(across), crown(across)
        block(parts, SILVER, across, face * (shoulder_edge(across) + .014), (top + bottom) / 2,
              .042, .046, top - bottom - .25)


def facade(parts, face):
    reach = lambda across: nose(across) + .46
    lip = lambda across: apron(face, across)
    samples = stations(-22.2, 22.2, 80)
    fairing(parts, ENAMEL, face, samples, aperture_top, crown, reach, 2.9, .065)
    fairing(parts, SEAL, face, samples, lambda across: aperture_top(across) - .135, aperture_top,
            lambda across: reach(across) - .11, .27, .032)
    fairing(parts, FRIT, face, samples, upper_bead,
            lambda across: aperture_top(across) - .13, lambda across: reach(across) - .39, .15)
    midline = lambda across: .5 * (aperture_top(across) + upper_bead(across)) - .06
    fairing(parts, SILVER, face, samples, midline, lambda across: midline(across) + .054,
            lambda across: reach(across) - .334, .084)
    fairing(parts, SILVER, face, samples, lambda across: upper_bead(across) - .06,
            lambda across: upper_bead(across) + .08, lambda across: reach(across) - .28, 3.86, .042)
    for side in SIDES:
        shoulder(parts, face, side)
        sill = sorted(side * offset for offset in stations(15.24, 22.2, 24))
        fairing(parts, ENAMEL, face, sill, keel, aperture_base, lip, 2.9, .065)
        fairing(parts, SILVER, face, sill, aperture_base, lambda across: aperture_base(across) + .11,
                lambda across: lip(across) - .085, .41, .024)
        fairing(parts, FRIT, face, sill, lambda across: aperture_base(across) + .1,
                lower_bead, lambda across: lip(across) - .39, .15)
        fairing(parts, SILVER, face, sill, lambda across: lower_bead(across) - .03,
                lambda across: lower_bead(across) + .1, lambda across: lip(across) - .28, .39, .032)
    center = stations(-15.24, 15.24, 36)
    if face < 0:
        fairing(parts, ENAMEL, face, center, keel, lambda across: 16.56, lip, 2.9, .065)
        block(parts, SEAL, 0, -10.582, 18.068, 30.25, .49, 3.05)
        block(parts, SILVER, 0, -10.815, 16.656, 30.25, .31, .145)
        block(parts, SILVER, 0, -10.815, 19.686, 30.25, .31, .145)
        for side in SIDES:
            block(parts, SILVER, side * 15.065, -10.684, 18.13, .35, .58, 3.19)
            block(parts, RED, side * 15.07, -10.992, 18.13, .2, .11, 3.1)
    else:
        fairing(parts, ENAMEL, face, center, keel, aperture_base, reach, 2.9, .065)
        fairing(parts, SILVER, face, center, aperture_base, lambda across: aperture_base(across) + .11,
                lambda across: reach(across) - .085, .41, .024)
    for index in range(-9, 10):
        across = index * HALF_SPAN / 14
        sill, top = aperture_base(across), aperture_top(across)
        mount = reach(across) - .31
        block(parts, SILVER, across, face * mount, (top + upper_bead(across)) / 2, .071, .19, top - upper_bead(across))
        pipe(parts, SILVER, deck(across, face * 9.95, 23.7), deck(across, face * (mount - .05), top - .93), .073)
        if abs(across) > 15.24:
            block(parts, SILVER, across, face * (lip(across) - .31), (sill + lower_bead(across)) / 2,
                  .067, .16, lower_bead(across) - sill + .06)
    for side in SIDES:
        for offset, radius in ((21.73, .136), (22.08, .081)):
            across = side * offset
            pipe(parts, SILVER, deck(across, face * (reach(across) - .23), aperture_base(across) - .2),
                 deck(across, face * (reach(across) - .23), aperture_top(across)), radius)


def wing_edge(parts):
    rings = stations(-TIP, TIP, 112)
    lower = sorted(rings + [side * offset for side in SIDES for offset in stations(15.24, 17.32, 9)])
    for face in SIDES:
        fairing(parts, SEAL, face, rings, lambda across: crown(across) - .46,
                lambda across: crown(across) - .32, lambda across: nose(across) + .49, .29, .021)
        fairing(parts, SILVER, face, rings, lambda across: crown(across) - .29,
                lambda across: crown(across) + .06, lambda across: nose(across) + .56, .72, .083)
        fairing(parts, SILVER, face, lower, lambda across: keel(across) - .052,
                lambda across: keel(across) + .19, lambda across: apron(face, across) + .09, .62, .057)
        fairing(parts, SEAL, face, lower, lambda across: keel(across) + .219,
                lambda across: keel(across) + .307, lambda across: apron(face, across) + .026, .23, .018)
        fairing(parts, ENAMEL, face, rings, lambda across: crown(across) - .215,
                lambda across: crown(across) - .017, lambda across: nose(across) - .038, 6.4, .04)
        for index in range(-8, 9):
            across = index * HALF_SPAN / 7
            if 22.2 < abs(across) < 25.1 or abs(across) > 36.4:
                continue
            top, bottom = crown(across) - .47, keel(across) + .36
            end = aperture_top(across) if abs(across) <= 22.2 else 21.64 + outer_lights(across)
            block(parts, SILVER, across, face * (nose(across) + .467), (end + top) * .5,
                  .039, .031, top - end - .11)
            if abs(across) <= 15.24:
                start = 16.56 if face < 0 else aperture_base(across)
            else:
                start = aperture_base(across) if abs(across) <= 22.2 else 21.64 - outer_lights(across)
            block(parts, SILVER, across, face * (apron(face, across) + .006), (start + bottom) * .5,
                  .039, .03, start - bottom - .11)
    for side in SIDES:
        samples = sorted(side * offset for offset in stations(ROOF - .05, TIP, 20))
        sections = []
        for across in samples:
            high, low, depth = crown(across) - .08, keel(across) + .09, nose(across) - .74
            sections.append([deck(across, -depth, low), deck(across, depth, low),
                             deck(across, depth, high), deck(across, -depth, high)])
        parts[ENAMEL].sweep(sections)
        samples = sorted(side * offset for offset in stations(22, ROOF + .03, 24))
        sections = []
        for across in samples:
            depth = nose(across) - .53
            sections.append([deck(across, -depth, keel(across) + .11), deck(across, depth, keel(across) + .11),
                             deck(across, depth, keel(across) + .33), deck(across, -depth, keel(across) + .33)])
        parts[SILVER].sweep(sections)
        for face in SIDES:
            samples = sorted(side * offset for offset in stations(22.3, 38, 31))
            fairing(parts, RED, face, samples, lambda across: keel(across) + .332,
                    lambda across: keel(across) + .48, lambda across: nose(across) + .503, .23, .028)


def column(parts):
    center = -HALF_SPAN
    for face in SIDES:
        sections = []
        for offset in stations(-3.82, 3.82, 16):
            depth = 8.67 + .52 * (1 - (offset / 3.82) ** 2)
            across = center + offset
            lower, upper = -3.52, keel(across) + .27
            ring = [deck(across, face * 8.5, lower), deck(across, face * depth, lower),
                    deck(across, face * depth, upper), deck(across, face * 8.5, upper)]
            sections.append(ring if face > 0 else ring[::-1])
        parts[RED].sweep(sections)
        for stripe in (-2.32, 0, 2.32):
            across = center + stripe
            depth = 8.67 + .52 * (1 - (stripe / 3.82) ** 2)
            block(parts, SEAL, across, face * depth, 8.23, .035, .044, 17.12)
    for side in SIDES:
        block(parts, RED, center + side * 3.83, 0, 7.61, .12, 17.32, 22.31)
    block(parts, SILVER, center, 0, -.16, 7.96, 18.57, 1.04)


def girder(parts, forward):
    upper = 17.78
    nodes = stations(-22, 22, 12)
    low = lambda across: 15.69 + .97 * (across / 22) ** 2
    for index, across in enumerate(nodes):
        bottom = deck(across, forward, low(across))
        top = deck(across, forward, upper)
        pipe(parts, SILVER, bottom, top, .092)
        block(parts, SEAL, across, forward, upper - .045, .42, .46, .136)
        pipe(parts, SILVER, deck(across, forward - .218, low(across)),
             deck(across, forward + .218, low(across)), .198, 10, True)
        if index + 1 < len(nodes):
            following = nodes[index + 1]
            midpoint = (across + following) / 2
            joint = deck(midpoint, forward, upper)
            far_bottom = deck(following, forward, low(following))
            pipe(parts, ENAMEL, bottom, far_bottom, .152, 10)
            pipe(parts, ENAMEL, bottom, joint, .093)
            pipe(parts, ENAMEL, joint, far_bottom, .093)
            block(parts, SILVER, midpoint, forward, upper - .026, .46, .41, .18)


def soffit(parts):
    for face in SIDES:
        girder(parts, face * 8.71)
        for across in stations(-22, 22, 12):
            bottom = 15.69 + .97 * (across / 22) ** 2
            pipe(parts, SILVER, deck(across, face * 8.71, bottom), deck(across, face * 4.36, 17.81), .086)
            pipe(parts, SILVER, deck(across, face * 8.71, bottom),
                 deck(across, face * (apron(face, across) - .79), keel(across) + .11), .113)
        for across in stations(-19.25, 19.25, 7):
            block(parts, SEAL, across, face * 4.36, 17.698, 3.47, .47, .17)
            block(parts, SILVER, across, face * 4.36, 17.576, 3.34, .414, .112)
            block(parts, LIGHT, across, face * 4.36, 17.499, 3.07, .283, .056)
            for offset in (-1.1, 1.1):
                block(parts, SEAL, across + offset, face * 4.36, 17.461, .065, .36, .028)
    for across in stations(-22, 22, 6):
        bottom = 15.69 + .97 * (across / 22) ** 2
        pipe(parts, SILVER, deck(across, -8.71, bottom), deck(across, 8.71, bottom), .126)
        for face in SIDES:
            pipe(parts, SILVER, deck(across, face * 4.36, bottom), deck(across, 0, 17.795), .073)
        block(parts, SEAL, across, 0, 17.565, .12, .48, .43)
    for forward in (-.137, .137):
        pipe(parts, SILVER, deck(-22.25, forward, 17.377), deck(22.25, forward, 17.377), .094)


def build_wing(output):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = 'METRIC'
    parts = {name: Surface() for name in FINISHES}
    for face in SIDES:
        facade(parts, face)
    wing_edge(parts)
    column(parts)
    soffit(parts)
    for name, surface in parts.items():
        surface.build(name)
    output.parent.mkdir(parents=True, exist_ok=True)
    result = bpy.ops.export_scene.gltf(filepath=str(output), export_format='GLB', export_yup=True,
                                       export_animations=False, export_texcoords=False, export_normals=True,
                                       export_tangents=False, export_cameras=False, export_lights=False)
    if 'FINISHED' not in result:
        raise RuntimeError('Unable to export the Shanghai gallery')


if __name__ == '__main__':
    arguments = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    if len(arguments) != 1 or Path(arguments[0]).suffix.lower() != '.glb':
        raise SystemExit('Use blender --background --factory-startup --python landmark-blender.py -- shanghai-wing.glb')
    build_wing(Path(arguments[0]).expanduser().resolve())
