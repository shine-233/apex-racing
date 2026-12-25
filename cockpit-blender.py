import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector


FINISHES = {
    'Shadow': (0x101116, 0.14, 0.47, 0.0),
    'Suede': (0x303138, 0.01, 0.88, 0.0),
    'Gunmetal': (0x52555D, 0.48, 0.39, 0.0),
    'Silver': (0xBCC0C4, 0.64, 0.28, 0.0),
    'Carmine': (0xD52D35, 0.04, 0.64, 0.06),
    'Porcelain': (0xECECEA, 0.04, 0.44, 0.22),
}


def linear_channel(byte):
    fraction = byte / 255
    return fraction / 12.92 if fraction <= 0.04045 else ((fraction + 0.055) / 1.055) ** 2.4


def finish(name):
    color, metal, rough, glow = FINISHES[name]
    tint = tuple(linear_channel((color >> shift) & 255) for shift in (16, 8, 0)) + (1.0,)
    surface = bpy.data.materials.new('RS992.' + name)
    surface.diffuse_color = tint
    surface.metallic = metal
    surface.roughness = rough
    surface.use_backface_culling = True
    surface.use_nodes = True
    inputs = surface.node_tree.nodes.get('Principled BSDF').inputs
    inputs['Base Color'].default_value = tint
    inputs['Metallic'].default_value = metal
    inputs['Roughness'].default_value = rough
    if glow:
        emission = 'Emission Color' if inputs.get('Emission Color') else 'Emission'
        inputs[emission].default_value = tint
        inputs['Emission Strength'].default_value = glow
    return surface


def blender_point(point):
    east, up, depth = point
    return (east * 0.001, -depth * 0.001, up * 0.001)


def rounded_outline(width, height, radius, steps=4):
    radius = min(radius, 0.49 * width, 0.49 * height)
    corners = []
    for quadrant, (east, up) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for step in range(steps + 1):
            angle = math.pi * 0.5 * (quadrant + step / steps)
            corners.append((east * (width * 0.5 - radius) + radius * math.cos(angle),
                            up * (height * 0.5 - radius) + radius * math.sin(angle)))
    return corners


class MeshBatch:
    def __init__(self):
        self.vertices = []
        self.faces = []
        self.smooth = []

    def face(self, indices, smooth):
        self.faces.append(indices)
        self.smooth.append(smooth)

    def emit(self, name, surface, parent):
        geometry = bpy.data.meshes.new(name)
        geometry.from_pydata(self.vertices, [], self.faces)
        geometry.polygons.foreach_set('use_smooth', self.smooth)
        geometry.materials.append(surface)
        geometry.update()
        part = bpy.data.objects.new(name, geometry)
        bpy.context.scene.collection.objects.link(part)
        part.parent = parent
        return part


class Assembly:
    def __init__(self, batches=None, frame=None):
        self.batches = {} if batches is None else batches
        self.frame = Matrix.Identity(4) if frame is None else frame

    def at(self, origin, yaw=0, pitch=0, roll=0):
        local = Matrix.Translation(Vector(origin))
        for angle, axis in ((yaw, 'Y'), (pitch, 'X'), (roll, 'Z')):
            if angle:
                local = local @ Matrix.Rotation(angle, 4, axis)
        return Assembly(self.batches, self.frame @ local)

    def skin(self, material, rings, *, closed=True, loop=False, caps=False, smooth=True, flip=False):
        batch = self.batches.setdefault(material, MeshBatch())
        first = len(batch.vertices)
        count = len(rings[0])
        for ring in rings:
            batch.vertices.extend(blender_point(self.frame @ Vector(point)) for point in ring)
        for row in range(len(rings) if loop else len(rings) - 1):
            base = first + row * count
            next_base = first + ((row + 1) % len(rings)) * count
            for column in range(count if closed else count - 1):
                following = (column + 1) % count
                quad = (base + column, base + following, next_base + following, next_base + column)
                batch.face(quad[::-1] if flip else quad, smooth)
        if caps:
            final = first + (len(rings) - 1) * count
            first_face = tuple(reversed(range(first, first + count)))
            final_face = tuple(range(final, final + count))
            batch.face(first_face[::-1] if flip else first_face, False)
            batch.face(final_face[::-1] if flip else final_face, False)

    def turned(self, material, profile, steps=48, *, span=None, solid=False, smooth=True):
        start, stop = span if span is not None else (0, math.tau)
        angles = [start + (stop - start) * index / steps for index in range(steps + int(span is not None))]
        rings = [[(radius * math.cos(angle), radius * math.sin(angle), depth) for angle in angles]
                 for radius, depth in profile]
        if span is None:
            self.skin(material, rings, caps=solid, loop=not solid, smooth=smooth)
        else:
            self.skin(material, list(zip(*rings)), caps=True, smooth=smooth, flip=True)

    def surround(self, material, width, height, radius, profile, steps=4):
        rings = [[(east, up, depth) for east, up in rounded_outline(
            width - 2 * inset, height - 2 * inset, max(radius - inset, 0.15), steps)]
            for inset, depth in profile]
        self.skin(material, rings, loop=True)

    def panel(self, material, width, height, bottom, top, radius=1.5, bevel=0.45, steps=3):
        bevel = min(bevel, 0.46 * (top - bottom), 0.35 * width, 0.35 * height)
        outline = [(0.0, bottom), (0.0, top - bevel), (0.29 * bevel, top - 0.29 * bevel), (bevel, top)]
        rings = [[(east, up, depth) for east, up in rounded_outline(
            width - 2 * inset, height - 2 * inset, max(radius - inset, 0.1), steps)]
            for inset, depth in outline]
        self.skin(material, rings, caps=True)

    def trace(self, material, points, radius, sides=6, normal=(0, 0, 1)):
        centers = [Vector(point) for point in points]
        rings = []
        for index, center in enumerate(centers):
            tangent = (centers[min(index + 1, len(centers) - 1)] - centers[max(0, index - 1)]).normalized()
            across = Vector(normal).cross(tangent).normalized()
            raised = tangent.cross(across)
            rings.append([center + radius * (math.cos(math.tau * step / sides) * across +
                                             math.sin(math.tau * step / sides) * raised)
                          for step in range(sides)])
        self.skin(material, rings, caps=True)

    def seam(self, curve, stitches, *, normal=(0, 0, 1), radius=0.58, color='Carmine'):
        for index in range(stitches):
            arc = [Vector(curve((index + phase) / stitches)) + (radius * height) * Vector(normal)
                   for phase, height in ((0.12, -0.45), (0.48, 0.14), (0.88, -0.45))]
            self.trace(color, arc, radius, 4, normal)

    def emit(self, parent, materials, prefix):
        return [batch.emit(prefix + name, materials[name], parent) for name, batch in self.batches.items()]


def stopwatch(dashboard):
    dial = dashboard.at((399, -43, -647), yaw=-0.19)
    dial.turned('Gunmetal', [(45.2, 39), (45.2, 41.8), (44.7, 43.1), (43.2, 44.1),
                             (41, 44.2), (40.6, 43.5), (40.6, 40)], 88)
    dial.turned('Silver', [(41.8, 43.2), (41.6, 44.5), (40.7, 45.2), (39.8, 45.1),
                           (39.3, 44.4), (39.3, 43.4)], 88)
    dial.turned('Shadow', [(39.9, 44.6), (39.8, 45.45), (38.9, 46.2), (37.2, 46.28),
                           (37, 45.9), (37, 44.4)], 88)
    visor = (-0.17, math.pi + 0.17)
    dial.turned('Suede', [(47.7, -40), (49.15, -24), (49.6, 29), (49.6, 48),
                          (49.15, 51), (47.2, 52.6), (45.8, 52.3), (45.1, 50),
                          (45.35, 40), (45.3, -35)], 52, span=visor)
    dial.turned('Shadow', [(45.85, 41), (45.85, 51.2), (45.2, 52), (44.75, 51),
                           (44.65, 42)], 52, span=visor)
    for side in (-1, 1):
        support = [(47.7, -5), (50.2, -10), (54.1, -25), (61.5, -35.8),
                   (65.3, -39.7), (52.2, -40), (45.7, -21), (44.1, -8)]
        if side > 0:
            support.reverse()
        dial.skin('Suede', [[(side * (east + flare), up, depth) for east, up in support]
                            for flare, depth in ((-2, -38), (1.3, 26), (0, 41), (-1.6, 44))], caps=True)
    dial.turned('Gunmetal', [(2.0, 48), (2.25, 48.48), (2.04, 49), (1.6, 49), (1.52, 48.4)], 24)


def dashboard_top(console):
    deck = console.at((-7, 78.7, -86), pitch=-math.pi * 0.5)
    deck.panel('Suede', 279, 164, -20, 0, 22, 4, 6)
    for side in (-1, 1):
        duct = deck.at((side * 97, 11, 0), roll=side * 0.071)
        duct.panel('Shadow', 53, 99, -1, 0.65, 7, 0.7, 5)
        duct.surround('Gunmetal', 55, 101, 7.5, [(0, -0.6), (0.4, 0.78), (1.2, 1.28), (2, 0.53), (2, -1)])
        for slat in range(-6, 7):
            length = 47.6 - 0.18 * slat - 1.6 * (abs(slat) / 6) ** 6
            duct.at((0, slat * 7, 0), pitch=-0.27).panel('Suede', length, 3.3, 0, 2.3, 1.1, 0.53, 2)
        for support in (-10, 10):
            duct.at((support, 0, 0)).panel('Gunmetal', 0.95, 89, 0.4, 1.15, 0.3, 0.2, 1)
    deck.seam(lambda ratio: (-124 + 248 * ratio, -73 + 2 * (2 * ratio - 1) ** 8, 0.34), 43, radius=0.56)
    deck.at((0, -78, -1.5)).panel('Shadow', 249, 1.3, -1, 1, 0.4, 0.3)


def control_dial(mount):
    mount.turned('Gunmetal', [(12.2, 5.4), (12.1, 9.25), (11.4, 10.1), (10.9, 9.4), (10.9, 5.4)])
    mount.turned('Shadow', [(11.1, 9), (11.35, 17.5), (10.8, 18.5), (9.45, 18.7),
                            (9.45, 16.9), (10.7, 9)])
    mount.turned('Silver', [(10.48, 17.8), (10.49, 18.68), (10.15, 19), (9.42, 19),
                            (9.13, 18.45), (9.2, 17)])
    mount.turned('Shadow', [(9.2, 17.1), (9.43, 18.8), (8.72, 19.2)], 40, solid=True)
    fluting(mount, 11.42, 10.4, 17.3, 30)
    mount.at((0, 5.35, 0)).panel('Porcelain', 1.12, 4, 19.06, 19.52, 0.45, 0.17, 2)


def fluting(mount, radius, start, end, teeth):
    rings = []
    for offset, depth in ((-0.48, start), (0, start + 0.67), (0, end - 0.67), (-0.48, end)):
        ring = []
        for index in range(teeth * 2):
            angle = math.pi * index / teeth
            reach = radius + offset + 0.51 * (index % 2)
            ring.append((reach * math.cos(angle), reach * math.sin(angle), depth))
        rings.append(ring)
    mount.skin('Gunmetal', rings, smooth=False)


def piano_keys(console):
    bank = console.at((0, -82, 0))
    bank.surround('Shadow', 173, 19.5, 4.1, [(0, -4), (0.4, 12), (1.4, 13.1), (3, 13), (3.2, 2)])
    for index in range(-2, 3):
        key = bank.at((32 * index, 0, 0))
        key.at((0, 5.05, 15.8), pitch=0.28).panel('Silver', 27, 3.1, -1.1, 2.8, 1.27, 0.83)
        if index == 0:
            continue
        key.at((0, -1.14, 16), pitch=0.26).panel('Gunmetal', 27.1, 8.6, -1.3, 2, 1.08, 0.66)
        for step in (-1, 0, 1):
            key.at((step * 2.45, -1.12, 18.1), pitch=0.26).panel('Silver', 0.96, 3.7, -0.3, 0.51, 0.25, 0.19, 1)
    for side in (-1, 1):
        control_dial(bank.at((side * 111, 0, 0)))


def console_air(console):
    lower = console.at((0, -113, 0))
    lower.surround('Gunmetal', 245, 43.4, 7, [(0, -4), (0.65, 15), (1.6, 20),
                                              (3, 20.75), (4.4, 18), (4.6, 5)])
    lower.at((0, 0, 0)).panel('Shadow', 9.6, 42, 0, 20.7, 2.1, 1.12)
    for side in (-1, 1):
        duct = lower.at((61 * side, 0, 0))
        for rise in (-14, 14):
            duct.at((0, rise, 0)).panel('Silver', 105, 1.03, 16.7, 18.33, 0.48, 0.28, 2)
        duct.at((0, 0, 0)).panel('Gunmetal', 27, 6.5, 20.1, 23.45, 1.6, 0.85)
        for index in range(-5, 6):
            duct.at((index * 1.94, 0, 0), roll=-0.22).panel('Silver', 0.83, 4.1, 23.2, 23.87, 0.3, 0.17, 1)


def media_console(dashboard):
    console = dashboard.at((386, -159, -545), yaw=-0.196)
    dashboard_top(console)
    console.surround('Shadow', 269, 148.2, 6.4, [(0, -11), (0, 3.3), (1.55, 5.4),
                                               (4.4, 5.8), (5.9, 5.1), (6.2, 1)], 6)
    console.surround('Gunmetal', 268, 147.4, 5.7, [(0, 3), (0.13, 5.1), (0.83, 5.65), (1.65, 5.05), (1.55, 3)], 6)
    piano_keys(console)
    console_air(console)


def shift_crown(selector):
    crown = selector.at((0, 0, 0), pitch=-math.pi / 2)
    crown.turned('Suede', [(17.4, 96.8), (18.2, 99.2), (18.1, 102.6), (17.3, 104.3),
                           (15.2, 105.5), (13.5, 105.4), (12.8, 101), (13.5, 97.5)], 48)
    crown.turned('Silver', [(16.1, 104.1), (15.7, 105.9), (14.3, 107.5), (13.4, 107.7),
                            (12.7, 107.3), (12.7, 103.5)], 48)
    crown.turned('Shadow', [(13.3, 105.2), (13.5, 107.3), (12.7, 109), (10.7, 109.9),
                            (8.4, 110.3), (5.3, 110.5)], 48, solid=True)
    for side in (-1, 1):
        crown.trace('Porcelain', [(side * 3.25 - 1.65, 0, 110.72), (side * 3.25 + 1.65, 0, 110.72)], 0.39, 5)
    crown.trace('Porcelain', [(3.25, -1.65, 110.72), (3.25, 1.65, 110.72)], 0.39, 5)
    crown.trace('Gunmetal', [(0, -3.4, 110.63), (0, 3.4, 110.63)], 0.33, 5)


def bridge_trim(dashboard, crown=None):
    selector = dashboard.at((332, -329, -404), pitch=0.35)
    shift_crown(selector if crown is None else crown.at((0, -49, 3)))
    plinth = selector.at((0, 0, 0), pitch=-math.pi / 2)
    plinth.surround('Gunmetal', 135, 174, 17, [(0, 1.4), (0.4, 5.4), (2.3, 7.6),
                                               (4.9, 8.1), (6.7, 6.9), (7, 1.2)], 5)
    plinth.surround('Suede', 125, 165, 13.3, [(0, 2.9), (0.4, 7.92), (2.4, 9.57),
                                              (6.2, 9.9), (9.5, 8.6), (10.8, 6.55), (10.8, 2.9)], 5)
    for side in (-1, 1):
        for along in (55.6, 59.2):
            plinth.seam(lambda ratio: (side * along, 134 * ratio - 67, 10.13), 23, radius=0.51)
        plinth.trace('Gunmetal', [(74.7 * side, -93, 0.9), (75.1 * side, -47, 1.6),
                                  (75.1 * side, 62, 1.6), (74.7 * side, 98, 0.9)], 0.91)
    climate = plinth.at((0, 99.5, 3.31))
    climate.panel('Shadow', 113, 23, -3, 2.6, 6, 1.08)
    for index in (-1, 0, 1):
        switch = climate.at((index * 30, 0, 0))
        switch.panel('Gunmetal', 25, 14.8, 1.5, 3.6, 3.5, 0.8)
        toggle = switch.at((0, -1, 2.8), pitch=0.19)
        toggle.panel('Shadow', 21, 8, 0, 9.2, 2, 1.18)
        toggle.panel('Silver', 20, 7.9, 8.22, 10, 1.78, 0.75)
        for flute in range(-4, 5):
            toggle.trace('Gunmetal', [(flute * 1.97 - 0.71, -2.66, 10), (flute * 1.97 + 0.71, 2.66, 10)], 0.39, 4)


def driver_air(dashboard, passenger=False):
    outlet = dashboard.at((638 if passenger else -411, -241, -541))
    w = 36 if passenger else 79
    for material, radius, travel in (('Shadow', 3.8, 31), ('Gunmetal', 1.25, 34.1)):
        outline = [(-w+3, -24), (-w*.54, -27), (w-21, -27), (w-9, -26.8), (w-2, -24),
                   (w+2, -20), (w+6, -9), (w+8, 7), (w+9, 23)]
        outlet.trace(material, [(-x if passenger else x, y, travel) for x, y in outline], radius, 7)
    for row in range(2, 6):
        vane = outlet.at((0, 35 - row * 10, 0))
        vane.at((-2 if passenger else 8, 0, 0)).panel('Gunmetal', 66 if passenger else 143, 1.52, 33.05, 34.34, 0.6, 0.38, 2)
    grip = outlet.at((14, 8, 0))
    grip.surround('Gunmetal', 37.3, 8.6, 2, [(0, 35), (0, 38.5), (0.96, 39.48), (1.6, 39.3), (1.8, 36)])
    for index in range(-7, 8):
        grip.at((index * 2, 0, 0), roll=-0.29).panel('Shadow', 0.98, 5.4, 37.5, 39.03, 0.42, 0.31, 1)


def ignition(dashboard):
    # Left of the steering column, flush with the padded instrument rail.
    switch = dashboard.at((-252, -277, -565), yaw=.118, pitch=-.041)
    switch.turned('Shadow', [(33, -47), (32.7, -5), (31.4, 2), (30.5, 4), (28, 4.6),
                             (24.3, 3.8), (23.9, -5), (23.9, -47)], 64)
    switch.turned('Gunmetal', [(29.3, 3.2), (29.1, 5.1), (28.2, 5.9), (27.7, 6.1),
                               (22.3, 6.1), (21.5, 5.5), (21.4, 2)], 64)
    switch.turned('Silver', [(27.9, 5.8), (27.65, 6.25), (27.2, 6.4), (26.96, 6.3), (26.8, 5.86)], 64)
    switch.turned('Shadow', [(22, 1), (21.7, 6.2), (21.2, 7.5), (19.2, 7.7), (18.2, 6.6)], 52, solid=True)
    key = switch.at((0, 0, 0), roll=-.17)
    key.turned('Gunmetal', [(17.8, 5), (18.1, 10), (17.4, 12), (15.4, 12.6)], 48, solid=True)
    key.panel('Shadow', 17, 32.5, 11, 35.4, 7.5, 3.5, 6)
    for side in (-1, 1):
        flank = key.at((side*8, 0, 22), yaw=side*math.pi/2)
        flank.panel('Gunmetal', 22.9, 21.6, -.8, .66, 4, .7, 6)
        for i in range(-4, 5):
            flank.at((0, i*2.12, .4)).panel('Shadow', 17.9, 1.29, 0, 1.1, .59, .3)
    key.at((0, 9, 35)).panel('Porcelain', 2.05, 6.9, -.2, 1.1, .92, .27)
    for notch in (-.55, -.18, .88, 1.52):
        switch.at((0, 0, 0), roll=-notch).at((0, 24.38, 0)).panel(
            'Carmine' if notch > 1.4 else 'Porcelain', 1.36, 3.46, 5.8, 6.54, .6, .21)


def drs_guard(wheel):
    key = wheel.at((-140, -56, 0))
    key.surround('Gunmetal', 33.6, 17.8, 5.3, [(0, 20.7), (.14, 23.4), (.85, 24.4),
                                             (1.84, 24.2), (2.13, 23.3), (2.13, 20.7)], 6)
    lamp = key.at((0, 11.5, 0))
    lamp.turned('Shadow', [(8, 21.9), (7.9, 24.1), (7.1, 25.2), (6.8, 25.2),
                           (6.57, 24.7), (6.57, 21.9)], 28, span=(-.34, math.pi+.34))
    for side in (-1, 1):
        key.at((side*15.6, 0, 0)).panel('Silver', 1.16, 7.4, 23.91, 25.11, .48, .31)


def instrument_recess(dashboard):
    cluster = dashboard.at((0, -150, -591))
    cluster.turned('Silver', [(4.52, 8.54), (4.4, 9.34), (3.8, 9.87), (3.44, 9.91), (3.28, 9.4)], 30)
    for side in (-1, 1):
        lip = [(70, 54.7, 1), (121, 54.7, 1), (178, 54.7, 1), (204, 54.5, 1),
               (210, 54, 1), (214, 51, 1), (215, 44, 1), (215, -46, 1),
               (213, -52.5, 1), (208, -54.2, 1), (167, -54.9, 1), (104, -55.8, 1),
               (72, -57, 1), (62, -59, 1), (54, -63.5, 1), (43, -67.3, 1), (0, -68, 1)]
        cluster.trace('Shadow', [(side * east, up, depth) for east, up, depth in lip], 3.28, 8)
        cluster.trace('Gunmetal', [(side * east, up - 0.92, depth + 2.97)
                                   for east, up, depth in lip[8:]], 0.93)
        gap = [(61, 47), (68, 53.5), (137, 55), (198, 55), (210, 53), (217, 45),
               (217, -44), (210, -54), (130, -55.6), (72, -57.5), (52, -65)]
        cluster.skin('Suede', [[(side * (east + flare), up, depth) for east, up in gap]
                                for flare, depth in ((0, 0), (0.8, -7), (5.4, -23), (9, -49))],
                     closed=False, flip=side > 0)


def perforated_panel(frame):
    frame.panel('Shadow', 144, 26.6, -8, -0.93, 4.7, 1.17, 4)
    frame.surround('Gunmetal', 141.8, 25, 4, [(0, -1.4), (0, 0), (0.82, 0.66), (1.82, 0.3), (2.5, -1.23)])
    frame.at((0, 0, -0.8)).panel('Carmine', 136, 20.6, -1, 0, 1, 0.33)
    for row in range(4):
        for column in range(23):
            center = frame.at(((column - 11) * 5.9, (row - 1.5) * 5.02, 0))
            outer = [(2.95, 0), (2.95, 2.51), (0, 2.51), (-2.95, 2.51),
                     (-2.95, 0), (-2.95, -2.51), (0, -2.51), (2.95, -2.51)]
            lattice = [[(east, up, 0.51) for east, up in outer]]
            for radius, depth in ((1.68, 0.55), (1.36, 0.27), (1.21, -0.94)):
                lattice.append([(radius * math.cos(math.tau * step / 8), radius * math.sin(math.tau * step / 8), depth)
                                for step in range(8)])
            center.skin('Suede', lattice)


def door_trim(dashboard, positioned=False):
    pull = dashboard.at((-360 if positioned else -440, -219, -455), yaw=0.57)
    pull.surround('Gunmetal', 146, 54, 7.6, [(0, 4), (0.57, 7.55), (1.88, 8.65), (3.27, 8.27), (3.4, 4)], 5)
    bolster = pull.at((0, 36.5, 0))
    bolster.panel('Suede', 169, 16, -6, 7.7, 5.6, 2.2, 4)
    bolster.trace('Shadow', [(-81, 0, 7.58), (81, 0, 7.58)], 1.03)
    for side in (-1, 1):
        bolster.seam(lambda ratio: (152 * ratio - 76, 3.9 * side, 7.97), 26, radius=0.56)
    keys = pull.at((80.8, 0, 4.25), yaw=-0.14)
    keys.panel('Shadow', 19.4, 49, -4.8, 2, 4.5, 1.12)
    for side in (-1, 1):
        key = keys.at((0, 11.13 * side, 0))
        key.panel('Suede', 16.3, 20.84, 1.4, 3.7, 2.2, 0.75)
        key.at((0, -1.85, 0)).panel('Gunmetal', 6.95, 5, 3.42, 4.19, 1.15, 0.22)
        key.trace('Porcelain', [(-2.45, 0, 4.2), (-2.45, 2.45, 4.2), (-1.63, 3.87, 4.2),
                                (0, 4.35, 4.2), (1.63, 3.87, 4.2), (2.45, 2.45, 4.2),
                                (2.45, 2 if side < 0 else 0, 4.2)], 0.55, 5)
        key.at((0, -1.85, 0)).surround('Porcelain', 7, 5.13, 1.1, [(0, 4), (0, 4.39), (0.89, 4.4), (0.89, 4)], 2)
    perforated_panel(pull.at((-3, -50.7, 5.1), pitch=-0.1))


def rotary_switch(base, red, rotor=None):
    moving = base if rotor is None else rotor
    base.turned('Gunmetal', [(24.09, 19), (24.53, 25.8), (24.29, 27.5), (23.68, 28.78),
                             (21.57, 29.32), (20.53, 28.98), (20.19, 26.2), (20.8, 20)], 56)
    moving.turned('Shadow', [(21.2, 28), (21.13, 33.61), (20.25, 34.05), (19.91, 33.9), (19.91, 28)], 56)
    fluting(moving, 21.1, 29, 33.58, 34)
    moving.turned('Silver', [(20.91, 33.1), (20.94, 33.61), (20.56, 34.3), (20.02, 34.39), (19.83, 33.49)], 56)
    moving.at((0,20.4,34.04)).panel('Carmine' if not red else 'Porcelain',1.62,2.71,-.48,.7,.5,.21,3)
    moving.at((0,21.16,31.5)).panel('Carmine' if not red else 'Porcelain',1.49,.87,-2.11,2.86,.34,.21,3)
    base.turned('Carmine' if red else 'Gunmetal', [(16.79, 34), (16.98, 36.6), (16.68, 37.51),
                                                (15.91, 37.87), (15.72, 37.48), (15.9, 34.25)], 48)
    # Intermittent scale lives on the fixed bezel. Leave the switch centre
    # open for the runtime's live labels and the programmable button face.
    for step in range(-5, 6):
        tick = base.at((0, 0, 0), roll=step * math.pi / 7)
        long = step in (-5, 0, 5)
        tick.at((0, 22.55, 0)).panel('Porcelain' if step else 'Carmine',
            0.96 if long else 0.61, 1.95 if long else 1.15, 28.67, 29.55, 0.24, 0.1, 2)
    for side in (-1, 1):
        index = base.at((0, 0, 0), roll=side * 2.66).at((0, 22.43, 29.4))
        index.trace('Porcelain', [(-1.62, 0, 0), (1.62, 0, 0)], 0.34, 5)
        if side < 0:
            index.trace('Porcelain', [(0, -1.24, 0), (0, 1.24, 0)], 0.34, 5)


def spoke_controls(wheel, side):
    border = [(54.3, 18, 2.3), (63.63, 24.8, 5.9), (69.8, 26.7, 7.4), (81, 27.4, 8),
              (133.7, 24.81, 8.4), (141, 23.11, 8.7), (145.43, 19.36, 8.9),
              (149, 13.5, 9.1), (154, -10.08, 9.1), (153.1, -17.12, 9.1),
              (148, -21.8, 8.65), (141.1, -24.7, 8.22), (79.4, -30, 6.8), (67, -28.43, 5.8), (54, -21, 2.6)]
    wheel.trace('Shadow', [(side * east, up, depth) for east, up, depth in border], 3.45, 8)
    wheel.trace('Gunmetal', [(side * east, up, depth + 3.16) for east, up, depth in border], 1.06)
    switches = wheel.at((102.4 * side, -2, 0))
    switches.surround('Gunmetal', 84.1, 54.1, 10.4, [(0, 8.41), (0.18, 12), (0.97, 13.68), (2.34, 14.5),
                                                   (3.69, 14.33), (4.65, 12.48), (4.85, 8.52)])
    roller = wheel.at((side * 129, 0, 0))
    # Barrel, circumferential knurl and alternating brushed/matte end collars.
    drum = roller.at((0, 0, 13.6), yaw=math.pi / 2)
    drum.turned('Shadow', [(8.65, -4.86), (9.26, -4.4), (9.26, 4.4), (8.65, 4.86)], 36, solid=True)
    for index in range(-5, 6):
        grip = drum.at((0, 0, 0), roll=math.pi + index * math.pi / 14)
        grip.trace('Gunmetal', [(9.23, 0, -4.39), (9.43, 0, -3.8), (9.43, 0, 3.8),
                               (9.23, 0, 4.39)], 0.43, 5, normal=(1, 0, 0))
    roller.surround('Gunmetal', 17.03, 29.6, 4.9, [(0, 13), (0.34, 15.86), (1.49, 17.14),
                                                  (2.6, 17.68), (2.96, 16), (2.99, 13)])
    for flank in (-1, 1):
        roller.at((flank * 5.41, 0, 0)).panel('Silver', 1.16, 19, 20.52, 21.75, 0.47, 0.28, 2)
    for north in (-1, 1):
        key = wheel.at((101 * side, 14 * north, 0))
        key.surround('Gunmetal', 28.34, 17.7, 4.2, [(0, 13.9), (0, 16.32), (0.75, 18.79),
                                                  (1.56, 19.68), (2.57, 19.46), (2.61, 15.5)], 3)
    icon = wheel.at((74.8 * side, -0.5, 14.4))
    icon.panel('Suede', 16.94, 27.54, -1.07, 1.12, 4.03, 0.78, 3)
    if side > 0:
        for rise in (-3.15, 0, 3.15):
            icon.trace('Porcelain', [(-4, rise, 1.3), (4, rise, 1.3)], 0.56, 5)
    else:
        icon.trace('Porcelain', [(-4.65, 1.67, 1.3), (-4.28, -1.32, 1.3), (-2.54, -3.75, 1.3),
                                 (0, -4.57, 1.3), (2.54, -3.75, 1.3), (4.28, -1.32, 1.3), (4.65, 1.67, 1.3)], 0.55, 5)
        icon.at((0, 1.95, 0)).panel('Porcelain', 4.55, 8.79, 1.04, 1.64, 2.18, 0.18)
        icon.trace('Porcelain', [(0, -4.57, 1.3), (0, -7.63, 1.3)], 0.55, 5)
        icon.trace('Porcelain', [(-2.81, -7.63, 1.3), (2.81, -7.63, 1.3)], 0.55, 5)


def wheel_trim(wheel, car_id=33, split=None):
    def trim(name):
        if split is None:
            return wheel
        detail = Assembly()
        split.append((name, detail))
        return detail
    def dial(name, centre, red=False):
        fixed = trim(name+' bezel').at(centre)
        rotor = trim(name+' dial').at(centre)
        if split is not None:
            split[-1][1].dial_axis = blender_point(centre)
        rotary_switch(fixed, red, rotor)
    wheel.turned('Suede', [(50.05, 7), (51.28, 13.3), (50.87, 18.5), (49.18, 24.55),
                           (47.62, 28.99), (46.17, 31.49), (44.12, 32.37), (42.61, 31.68),
                           (42.55, 30.6), (47.54, 20.6), (48.36, 8.3)], 80)
    wheel.turned('Gunmetal', [(47.78, 28), (47.31, 30.14), (46.12, 32), (45.57, 32.14), (45.35, 31.39)], 80)
    wheel.turned('Shadow', [(43.68, 31.58), (43.17, 32.38), (42.76, 32.42), (42.38, 31.78)], 80)
    if car_id == 33:
        drs_guard(trim('DRS switch guard'))
    else:
        dial('MODE', (99, -55, -2.8))
    for side in (-1, 1):
        spoke_controls(trim('Left switches' if side < 0 else 'Right switches'), side)
        if car_id == 33:
            dial('PASM' if side < 0 else 'MODE', (102 * side, -56, 0))
            dial('PTV+' if side < 0 else 'ESC TC', (69 * side, -95, 0), side > 0)
        spar = wheel.at((27 * side, -104, 0), roll=side * 0.15)
        spar.trace('Gunmetal', [(side * 12.5, 49, 0.25), (side * 14.9, 38, 0.35),
                               (side * 15.5, 6, 0.2), (side * 14.64, -44.8, 0.16), (side * 8, -57.14, 0.18)], 1.39)
        spar.trace('Shadow', [(-side * 13, 49.33, 0.1), (-side * 12.62, 36.29, 0.4),
                             (-side * 12.1, -33.51, 0.4), (-side * 7, -56.17, 0.3)], 2)
        horn = wheel.at((28.8 * side, -9.6, 31.86))
        horn.trace('Gunmetal', [(-2.61, -1.24, 0), (-1.2, -1.24, 0), (2.96, -2.79, 0),
                                (2.96, 2.79, 0), (-1.2, 1.24, 0), (-2.61, 1.24, 0), (-2.61, -1.24, 0)], 0.41, 5)
    wheel.seam(lambda ratio: (37 * math.cos(0.51 + 2.12 * ratio), 37 * math.sin(0.51 + 2.12 * ratio), 31.94),
               15, radius=0.48, color='Gunmetal')


def group(name, parent=None):
    node = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(node)
    node.parent = parent
    node.empty_display_size = 0.023
    return node


def build_cockpit(car_id=33, positioned=False):
    surfaces = {name: finish(name) for name in FINISHES}
    if car_id == 60:
        tint = (0.266, 0.284, 0.313, 1)
        surfaces['Carmine'].diffuse_color = tint
        shader = surfaces['Carmine'].node_tree.nodes.get('Principled BSDF')
        for color in ('Base Color', 'Emission Color'):
            shader.inputs[color].default_value = tint
        surfaces['Carmine'].name = 'Touring / Silver thread'
    cabin = Assembly()
    elements = []
    controls = [] if positioned else None
    def detail(label):
        if not positioned:
            return cabin
        piece = Assembly()
        elements.append((label, piece))
        return piece
    stopwatch(detail('Chronograph bezel'))
    media_console(detail('Media console'))
    bridge_trim(detail('PDK shift console'), detail('PDK selector crown') if positioned else None)
    instrument_recess(detail('Gauge binnacle'))
    driver_air(detail('Left vent'))
    driver_air(detail('Right vent'), passenger=True)
    ignition(detail('Ignition switch'))
    if car_id == 33:
        door_trim(detail('Driver door release'), positioned)
    steering = Assembly()
    wheel_trim(steering, car_id, controls)
    root = group('RS992Cockpit')
    rotating = group('RS992WheelTrim', root)
    rotating.location = blender_point((0, -207, -447))
    rotating.scale = (0.918, 0.918, 0.918)
    if positioned:
        pieces = [root, rotating]
        controls.insert(0, ('Steering wheel hub', steering))
        for parent, assemblies in ((root, elements), (rotating, controls)):
            for label, obj in assemblies:
                parts = obj.emit(parent, surfaces, label + ' / ')
                for part in parts:
                    part['Component'] = label
                    if hasattr(obj, 'dial_axis'):
                        part['Dial axis'] = obj.dial_axis
                pieces.extend(parts)
        return pieces
    return [root, rotating] + cabin.emit(root, surfaces, 'Dash_') + steering.emit(rotating, surfaces, 'Wheel_')


def export_cockpit(target, car_id=33):
    pieces = build_cockpit(car_id)
    selected = list(bpy.context.selected_objects)
    for node in selected:
        node.select_set(False)
    try:
        for part in pieces:
            part.select_set(True)
        bpy.context.view_layer.update()
        target.parent.mkdir(parents=True, exist_ok=True)
        status = bpy.ops.export_scene.gltf(filepath=str(target), export_format='GLB', use_selection=True,
                                           export_yup=True, export_normals=True, export_texcoords=False,
                                           export_materials='EXPORT', export_animations=False,
                                           export_cameras=False, export_lights=False)
        if 'FINISHED' not in status:
            raise RuntimeError('Unable to export ' + str(target))
    finally:
        for part in pieces:
            part.select_set(False)
        for node in selected:
            node.select_set(True)
    return pieces[0]


if __name__ == '__main__':
    arguments = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    destination = Path(arguments[0] if arguments else 'gt3rs-cockpit.glb')
    export_cockpit(destination.expanduser().resolve(), {'cockpit-60': 60, 'cockpit-61': 61}.get(destination.stem, 33))
