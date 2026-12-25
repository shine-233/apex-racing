import math
import sys
from pathlib import Path

import bpy


def mix(start, end, ratio):
    return start + (end - start) * ratio


def clamp(value):
    return min(1.0, max(0.0, value))


def ease(value):
    value = clamp(value)
    return value * value * (3.0 - 2.0 * value)


def bell(value):
    return math.exp(-value * value)


def linear(channel):
    value = channel / 255.0
    return value / 12.92 if value < 0.04045 else ((value + 0.055) / 1.055) ** 2.4


class Finish:
    def __init__(self, name, color, metalness, roughness):
        self.name = name
        self.color = tuple(linear((color >> shift) & 255) for shift in (16, 8, 0)) + (1.0,)
        self.metalness = metalness
        self.roughness = roughness
        self.vertices = []
        self.faces = []

    def band(self, count, profile, sample, orientation=1, loop=False):
        offset = len(self.vertices)
        width = len(profile)
        stations = count if loop else count + 1
        for index in range(stations):
            for point in profile:
                self.vertices.append(sample(index / count, *point))
        for index in range(count):
            start = offset + index * width
            end = offset + ((index + 1) % stations) * width
            for column in range(width - 1):
                quad = (start + column, end + column, end + column + 1, start + column + 1)
                self.faces.append(quad if orientation > 0 else quad[::-1])

    def cap(self, outline, orientation):
        start = len(self.vertices)
        count = len(outline)
        self.vertices.extend(outline)
        self.vertices.append(tuple(sum(axis) / count for axis in zip(*outline)))
        for index in range(count):
            triangle = (start + index, start + (index + 1) % count, start + count)
            self.faces.append(triangle if orientation > 0 else triangle[::-1])

    def turn(self, count, profile, sample, orientation=1, phase=0.0):
        def ring(angle, radius, height):
            angle = math.tau * angle + phase
            return sample(radius * math.cos(angle), radius * math.sin(angle), height)

        if profile[-1][0] != 0:
            self.band(count, profile, ring, orientation, True)
            return
        offset = len(self.vertices)
        width = len(profile) - 1
        self.band(count, profile[:-1], ring, orientation, True)
        center = len(self.vertices)
        self.vertices.append(sample(0, 0, profile[-1][1]))
        for index in range(count):
            first = offset + index * width + width - 1
            second = offset + (index + 1) % count * width + width - 1
            triangle = (first, second, center)
            self.faces.append(triangle if orientation > 0 else triangle[::-1])

    def build(self, chassis=None, runtime=False, label=None):
        prefix = {33: 'GT3 RS', 60: 'GT3 Touring', 61: 'GT3 PDK'}[chassis.car_id if chassis else 33]
        name = self.name.replace('GT3 RS', prefix)
        mesh_name = (label + ' / ' + name.partition(' - ')[2]) if label else name
        mesh = bpy.data.meshes.new(mesh_name)
        points = (chassis.fit(vertex, runtime) for vertex in self.vertices) if chassis else self.vertices
        mesh.from_pydata([(east, -depth, height) for east, height, depth in points], [], self.faces)
        mesh.update()
        mesh.polygons.foreach_set('use_smooth', [True] * len(self.faces))
        material = bpy.data.materials.get(name) or bpy.data.materials.new(name)
        material.diffuse_color = self.color
        material.metallic = self.metalness
        material.roughness = self.roughness
        material.use_nodes = True
        material['panelFollower'] = True
        shader = material.node_tree.nodes.get('Principled BSDF')
        shader.inputs['Base Color'].default_value = self.color
        shader.inputs['Metallic'].default_value = self.metalness
        shader.inputs['Roughness'].default_value = self.roughness
        mesh.materials.append(material)
        part = bpy.data.objects.new(mesh_name, mesh)
        if label:
            part['Component'] = label
        bpy.context.scene.collection.objects.link(part)
        part.select_set(True)
        return part


graphite = Finish('GT3 RS - Graphite fairings', 0x282D34, 0.33, 0.35)
black = Finish('GT3 RS - Satin polymer', 0x14181F, 0.17, 0.43)
void = Finish('GT3 RS - Duct liner', 0x06080B, 0.04, 0.72)
steel = Finish('GT3 RS - Burnished steel', 0x555D67, 0.62, 0.29)
alloy = Finish('GT3 RS - Machined alloy', 0x9DA7AC, 0.74, 0.23)
garnet = Finish('GT3 RS - Ruby prisms', 0x921326, 0.23, 0.20)
optic = Finish('GT3 RS - Smoked optics', 0x182536, 0.43, 0.095)
heat = Finish('GT3 RS - Tempered steel', 0x806657, 0.71, 0.36)


def rear(side, station, level, lift):
    ratio = clamp((0.693 - level) / 0.585)
    swelling = bell((2.268 - 1.2285) / 0.397)
    waist = 0.041 * ease((ratio - 0.337) / 0.61) * bell(2.268 / 0.96)
    rocker = 0.028 * ease((ratio - 0.814) * 5.59) * (1 - swelling)
    width = 0.818 - 0.041 * ratio ** 2 - waist + 0.025 * swelling * ratio + 0.003 * math.sin(5 * ratio) - rocker
    sweep = -0.103 * station ** 2 - 0.046 * station ** 8
    shape = 0.026 * bell((level - 0.568) * 17) - 0.023 * bell((level - 0.338) * 13)
    blend = ease((station - 0.335) / 0.468)
    roll = 1 - math.sqrt(max(0, 1 - clamp((station - 0.765) / 0.235) ** 2))
    upper = 0.823 - 0.020 * blend - 0.097 * roll - 0.013 * station ** 2
    bend = shape * ease((upper - level) / 0.081) * (1 - station ** 4)
    return side * width * station, level, 2.268 + sweep + bend + lift


def apron(side, station, height, lift):
    lateral = station
    for _iteration in range(4):
        shoulder = ease((station - 0.706) / 0.182)
        low = 0.289 - 0.069 * shoulder
        high = 0.515 + 0.011 * station ** 2
        vertical = clamp((height - low) / (high - low))
        station = lateral * (0.974 - 0.037 * vertical ** 3)
    swelling = 0.038 * ease((station - 0.349) / 0.074) * math.sin(vertical * math.pi) ** 0.57
    return rear(side, station, height, 0.014 + swelling + lift)


def plate():
    def plinth(along, rise, depth):
        return 0.484 * (along - 0.5), 0.405 + rise, depth

    mount = [(-0.059, 2.249), (-0.059, 2.283), (0.059, 2.283), (0.059, 2.249)]
    black.band(12, mount, plinth)
    for side in (-1, 1):
        black.band(1, [(2.249,), (2.283,)], lambda along, depth: (0.242 * side, 0.346 + 0.118 * along, depth), side)

    corners = []
    for quadrant, signs in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for step in range(9):
            angle = (quadrant + step / 8) * math.pi / 2
            corners.append((signs[0] * 0.243, signs[1] * 0.059, math.cos(angle), math.sin(angle)))

    def edge(around, radius, depth):
        east, height, tangent, normal = corners[round(around * len(corners))]
        return east + radius * tangent, 0.405 + height + radius * normal, depth

    black.band(len(corners), [(0.011, 2.297), (0.011, 2.3018), (0.0103, 2.3038), (0.0092, 2.3045)], edge, loop=True)
    steel.band(len(corners), [(0.0092, 2.3045), (0.0086, 2.305), (0.0074, 2.305), (0.0065, 2.3045)], edge, loop=True)
    black.band(len(corners), [(0.0065, 2.3045), (0.0055, 2.304), (0.0049, 2.3024)], edge, loop=True)
    for side in (-1, 1):
        def screw(east, up, lift):
            return side * 0.216 + east, 0.405 + up, 2.3025 + lift

        black.turn(28, [(0.0078, -0.0003), (0.0076, 0.001), (0.0061, 0.0012), (0.0053, 0)], screw)
        steel.turn(24, [(0.0059, 0.0006), (0.0058, 0.0018), (0.0052, 0.0024), (0.0031, 0.0024)], screw)
        alloy.turn(24, [(0.0031, 0.0024), (0.0029, 0.0025), (0.0025, 0.0022)], screw)
        void.turn(6, [(0.0029, 0.0023), (0.0026, 0.0013), (0, 0.0013)], screw, phase=math.pi / 6)

        def shoulder(along, width, offset):
            height = 0.317 + 0.184 * along
            flare = 0.011 * (1 - along) ** 4 + 0.004 * along ** 6
            return apron(side, 0.336 + flare + width, height, offset * math.sin(math.pi * along) ** 0.50 - 0.0004)

        graphite.band(21, [(-0.008, -0.001), (-0.005, 0.004), (0.003, 0.009), (0.009, 0.0092), (0.017, 0.0065), (0.031, -0.001)], shoulder, -side)

    def camera(along, height, depth):
        taper = 1 - ease((abs(along - 0.5) - 0.27) / 0.23)
        level = mix(0.508, height, 0.68 + 0.32 * taper)
        return (along - 0.5) * 0.048, level, mix(2.283, depth, 0.45 + 0.55 * taper)

    housing = [(0.479, 2.275), (0.479, 2.296), (0.480, 2.299), (0.483, 2.300), (0.500, 2.304), (0.504, 2.303), (0.509, 2.295), (0.510, 2.283)]
    black.band(22, housing, camera)
    for end in (0, 1):
        black.cap([camera(end, *point) for point in housing], 1 - 2 * end)

    def lens(east, rise, relief):
        return east, 0.491 + rise, 2.302 + 0.233 * rise + relief

    graphite.turn(32, [(0.0108, -0.001), (0.0103, 0.0015), (0.0095, 0.0026), (0.0082, 0.0027)], lens)
    alloy.turn(32, [(0.0082, 0.0027), (0.0078, 0.0029), (0.0072, 0.0026)], lens)
    optic.turn(32, [(0.0072, 0.0026), (0.005, 0.0036), (0.003, 0.0041), (0, 0.0043)], lens)

    def socket(east, rise, relief):
        return apron(1, 0.507 + east / 0.781, 0.383 + rise, relief)

    void.turn(44, [(0.022, -0.001), (0.0214, 0.0011), (0.0197, 0.001), (0.0186, 0.0005)], socket)
    graphite.turn(44, [(0.0197, 0.0007), (0.0194, 0.0018), (0.0186, 0.0022), (0.012, 0.0024), (0, 0.0024)], socket)


def reflector_brows(side):
    def brow(along, up, forward):
        station = 0.668 + 0.306 * along
        taper = 0.01 + 0.99 * ease(along * 6) * ease((1 - along) * 5)
        height = 0.363 + 0.005 * along + 0.009 * along ** 4 + up * taper
        return apron(side, station, height, forward * taper - 0.0003)

    black.band(36, [(-0.0008, -0.0014), (-0.0002, 0.015), (0.0003, 0.022), (0.0016, 0.024)], brow, side)
    graphite.band(36, [(0.0016, 0.024), (0.0034, 0.0243), (0.0051, 0.022), (0.008, 0.016), (0.013, 0.003), (0.018, -0.0009)], brow, side)


def diffuser_slot(side):
    def vent(along, up, out):
        ratio = 0.003 + 0.923 * along
        lateral = 0.176 + 0.506 * ratio
        sweep = 0.043 * ratio ** 6
        floor = 0.244 - sweep
        lip = 2.301 - 0.089 * ratio ** 2
        station = lateral / 0.788
        shoulder = ease((station - 0.706) / 0.182)
        top = 0.298 - 0.059 * shoulder
        crown = rear(side, station, top, 0.025)[2]
        height = mix(floor, top, up)
        depth = mix(lip, crown, up) + out
        return side * lateral, height, depth

    def inset(along, up, out):
        taper = 0.73 + 0.27 * ease(17 * along) * ease(17 * (1 - along))
        return vent(along, 0.47 + (up - 0.47) * taper, out)

    void.band(48, [(0.114, -0.002), (0.24, 0.002), (0.595, -0.002), (0.726, -0.006)], inset, side)
    black.band(48, [(0.09, -0.009), (0.156, 0.006), (0.194, 0.009), (0.242, 0.0095), (0.254, 0.0015)], inset, side)
    black.band(48, [(0.650, -0.005), (0.651, 0.0095), (0.704, 0.0115)], inset, side)
    graphite.band(48, [(0.704, 0.0115), (0.756, 0.012), (0.837, 0.0098), (0.941, 0.004), (1.017, -0.004)], inset, side)

    def louver(along, up, out):
        return inset(along, up, out + 0.0009 * math.cos(7 * math.tau * along))

    graphite.band(78, [(0.408, -0.001), (0.423, 0.005), (0.442, 0.0056), (0.462, 0.005), (0.484, -0.001)], louver, side)
    for index in range(29):
        start = index / 28
        pillar = index % 7 == 0
        reach = 0.0088 if pillar else 0.0035
        radius = 0.0044 if pillar else 0.0021

        def web(along, cross, out):
            skew = 0 if index in (0, 28) else (along - 0.5) * 0.011
            return inset(start + skew + cross * radius, mix(0.241, 0.669, along), reach * out)

        material = graphite if pillar else black
        material.band(4, [(-1, -0.45), (-1, 0.87), (-0.62, 1), (0.63, 1), (1, 0.87), (1, -0.45)], web, -side)

    for station in (0.018, 0.319, 0.638):
        def fillet(along, spread, down):
            span = 0.718 + 0.258 * along
            flare = 0.5 + 0.5 * ease(along)
            radius = spread * (0.48 if station == 0.018 and spread < 0 else 1)
            ratio = station + radius * flare / 0.506
            east = 0.176 + ratio * 0.506
            depth = 1.782 + span * (0.519 - 0.089 * ratio ** 2)
            height = 0.097 + 0.147 * span ** 1.73 - 0.043 * ratio ** 6
            return side * east, height - down * flare, depth

        for edge in (-1, 1):
            profile = [(edge * width, depth) for width, depth in ((0.003, 0.016), (0.0057, 0.012), (0.007, 0.007), (0.0107, 0.004), (0.015, 0.003), (0.017, -0.0004))]
            graphite.band(12, profile, fillet, -edge * side)

    for station in (0.149, 0.481, 0.796):
        def fastener(east, along, out):
            span = 0.865 + along / 0.5
            ratio = station + east / 0.506
            depth = 1.782 + span * (0.519 - 0.089 * ratio ** 2)
            height = 0.097 + 0.147 * span ** 1.73 - 0.043 * ratio ** 6
            return side * (0.176 + 0.506 * ratio), height - out, depth

        black.turn(20, [(0.011, -0.001), (0.0105, 0.002), (0.009, 0.003), (0.005, 0.002)], fastener, side)
        steel.turn(18, [(0.0057, 0.0016), (0.0056, 0.003), (0.0046, 0.0037), (0.002, 0.0037)], fastener, side)
        void.turn(6, [(0.0024, 0.0038), (0.0021, 0.0023), (0, 0.0022)], fastener, side)


def exhaust():
    def shield(along, rise, depth):
        east = (2 * along - 1) * 0.183
        slope = ease((abs(east) - 0.124) / 0.059)
        return east, 0.278 + rise - 0.012 * slope, depth - 0.004 * slope

    lower = [(-0.005, 2.265), (-0.005, 2.293), (-0.004, 2.3005), (-0.0025, 2.302)]
    upper = [(-0.0025, 2.302), (-0.0005, 2.3025), (0.001, 2.3018), (0.0025, 2.297), (0.005, 2.271)]
    black.band(48, lower, shield)
    graphite.band(48, upper, shield)
    for end in (0, 1):
        black.cap([shield(end, *point) for point in lower + upper[1:]], 1 - 2 * end)
    for side in (-1, 1):
        def bore(east, height, depth):
            return side * 0.069 + east, 0.19 + height, depth

        black.turn(56, [(0.0465, 2.2905), (0.0457, 2.2932), (0.0447, 2.294), (0.0401, 2.2942)], bore)
        heat.turn(56, [(0.0401, 2.2942), (0.0394, 2.2944), (0.0388, 2.2941)], bore)
        void.turn(56, [(0.0388, 2.2941), (0.0382, 2.2936), (0.0378, 2.290)], bore)
        for index in range(28):
            def recess(along, radius, depth):
                angle = math.tau * (index + 0.15 + along * 0.70) / 28
                roll = math.sin(math.pi * along)
                radius = 0.0426 + (radius - 0.0426) * (0.67 + roll * 0.33)
                return bore(radius * math.cos(angle), radius * math.sin(angle), depth)

            void.band(3, [(0.0442, 2.2943), (0.0438, 2.2946), (0.0415, 2.2946), (0.0411, 2.2943)], recess)

        def collar(around, radius, depth):
            angle = math.tau * around
            return bore(radius * math.cos(angle), radius * math.sin(angle), depth)

        black.band(64, [(0.064, 2.2885), (0.0635, 2.2915), (0.0623, 2.2928), (0.060, 2.2936), (0.0573, 2.2923)], collar, loop=True)
        steel.band(64, [(0.0595, 2.29345), (0.0592, 2.2941), (0.0588, 2.2943), (0.0583, 2.2939), (0.057, 2.293)], collar, loop=True)


def lamps(side):
    def guide(station, offset, thickness):
        level = 0.733 + 0.019 * station ** 4 + offset
        return rear(side, station, level, 0.011 + thickness)

    def rail(along, offset, thickness):
        return guide(along * 0.992, offset, thickness)

    optic.band(66, [(-0.012, 0.0004), (-0.011, 0.0055), (-0.0094, 0.007), (-0.0045, 0.007), (-0.004, 0.001)], rail, side)
    garnet.band(66, [(-0.0099, 0.0063), (-0.0091, 0.008), (-0.006, 0.0086), (-0.0055, 0.006)], rail, side)
    for index in range(56):
        def prism(along, offset, thickness):
            station = 0.991 * (index + 0.078 + 0.844 * along) / 56
            rib = 0.001 * math.sin(along * math.pi)
            return guide(station, offset, thickness + rib)

        garnet.band(3, [(-0.009, 0.007), (-0.0084, 0.0085), (-0.0068, 0.0089), (-0.006, 0.0076)], prism, side)

    def separator(along, offset, thickness):
        station = 0.62 + 0.361 * along
        fade = 0.20 + 0.80 * ease(along * 9) * ease((1 - along) * 9)
        drop = 0.017 + (0.011 * (1 - along) + 0.009 * (1 - along) ** 7) * fade
        return guide(station, offset * fade - drop, thickness)

    black.band(36, [(-0.0025, 0.001), (-0.0024, 0.0067), (-0.0016, 0.0072), (0.0025, 0.0073), (0.0027, 0.001)], separator, side)
    steel.band(36, [(-0.0011, 0.0071), (-0.0007, 0.0082), (0.0006, 0.0083), (0.0012, 0.0071)], separator, side)

    def inner(along, rise, elevation):
        station = 0.362 + 0.254 * along
        curve = ease((along - 0.76) / 0.24)
        level = 0.6978 + 0.0008 * along - 0.008 * curve + rise
        return rear(side, station, level, 0.011 + elevation)

    optic.band(25, [(-0.0015, 0.002), (-0.001, 0.006), (0.001, 0.007), (0.009, 0.0063), (0.010, 0.001)], inner, side)
    steel.band(25, [(0.0002, 0.006), (0.0006, 0.007), (0.002, 0.0077), (0.0026, 0.0066)], inner, side)


deck_sections = (
    (1.229, 0.946, 0.836, 0.907), (1.506, 0.936, 0.842, 0.897), (1.812, 0.920, 0.833, 0.874),
    (2.040, 0.892, 0.833, 0.843), (2.213, 0.853, 0.828, 0.816),
)
window_sections = (
    (1.182, 1.124, 0.573), (1.459, 1.003, 0.584), (1.732, 0.894, 0.572), (1.956, 0.826, 0.540),
)


def section(curve, depth, column):
    index = 0
    while index < len(curve) - 2 and depth > curve[index + 1][0]:
        index += 1
    before = curve[max(0, index - 1)]
    start, end = curve[index:index + 2]
    after = curve[min(index + 2, len(curve) - 1)]
    span = end[0] - start[0]
    ratio = clamp((depth - start[0]) / span)
    slope_start = (end[column] - before[column]) * span / (end[0] - before[0])
    slope_end = (after[column] - start[column]) * span / (after[0] - start[0])
    return mix(start[column], end[column], ease(ratio)) + ratio * (1 - ratio) * mix(slope_start, -slope_end, ratio)


def window_depth(east, depth):
    station = depth
    for _iteration in range(4):
        ratio = east / section(window_sections, station, 2)
        station = depth + ratio ** 2 * 0.067 * bell((station - 1.572) * 2.63)
    return station


def screen_height(east, depth):
    station = window_depth(east, depth)
    ratio = east / section(window_sections, station, 2)
    crown = section(window_sections, station, 1) - ease((1.957 - station) * 3.8) * (0.041 * ratio ** 2 + 0.022 * ratio ** 7)
    ratio = east / section(deck_sections, depth, 1)
    position = depth + ease((depth - 1.715) / 0.553) * (0.103 * ratio ** 2 + 0.046 * ratio ** 8)
    ratio = east / section(deck_sections, position, 1)
    bonnet = mix(section(deck_sections, position, 2), section(deck_sections, position, 3), ease((ratio - 0.335) / 0.468)) - 0.013 * ratio ** 2
    return 0.5 * (bonnet + crown + math.hypot(bonnet - crown, 0.009)) + 0.005


def exposed_cell(east, depth, wing=True):
    along = (window_depth(east, depth) - 1.686) / 0.270
    if not 0.052 < along < 0.947:
        return False
    width = 0.504 - 0.039 * along - 0.040 * along ** 7
    if east < 0.062 or east > width - 0.014:
        return False
    if wing and 0.265 < east < 0.403 and depth < 1.914:
        return False
    for slat in range(9):
        clipped = wing and 5 <= slat <= 7
        if clipped and along < 0.865:
            continue
        center = 0.073 + 0.048375 * slat - 0.012 * along - 0.049 * along ** 7 * slat / 8
        span = (along - 0.015) / 0.967
        margin = 0.011 * (0.68 + 0.32 * math.sin(math.pi * span)) + 0.0068
        if abs(east - center) < margin:
            return False
    return True


def deck_grille(side, wing=True):
    row_spacing = math.sqrt(3) / 186
    for row in range(174, 211):
        depth = row_spacing * row
        for column in range(5, 47):
            east = (column + 0.5 * (row % 2)) / 93
            if not exposed_cell(east, depth, wing):
                continue

            def bridge(across, along, rise):
                lateral = east + across
                position = depth + along
                return side * lateral, screen_height(lateral, position) + rise, position

            graphite.turn(6, [(0.00617, 0.0001), (0.00595, 0.0017), (0.00549, 0.0019), (0.00537, 0.0001)], bridge, -side, math.pi / 6)


def stop_lamp(side):
    def support(along, offset, elevation):
        span = mix(0.054, 0.950, along)
        position = 1.686 + 0.270 * span
        width = 0.504 - 0.039 * span - 0.040 * span ** 7
        lateral = 0.043 * width + offset
        ratio = lateral / section(window_sections, position, 2)
        depth = position - 0.067 * ratio ** 2 * bell((position - 1.572) * 2.63)
        taper = 0.02 + 0.98 * ease(along * 30) * ease((1 - along) * 30)
        level = screen_height(lateral, depth) + 0.0114 + (elevation - 0.0114) * taper
        return side * lateral, level, depth

    optic.band(32, [(-0.016, 0.0114), (-0.015, 0.014), (-0.012, 0.0175), (-0.0105, 0.018), (0.0105, 0.018), (0.012, 0.0175), (0.015, 0.014), (0.016, 0.0114)], support, side)
    for direction in (-1, 1):
        def rib(along, across, lift):
            return support(along, direction * across, lift)

        graphite.band(32, [(0.009, 0.0175), (0.0094, 0.0213), (0.0102, 0.022), (0.0112, 0.0213), (0.012, 0.0172)], rib, side * direction)
        for index in range(13):
            def lens(along, across, lift):
                span = 0.041 + 0.918 * (index + 0.12 + along * 0.76) / 13
                return rib(span, across, lift + 0.0007 * math.sin(math.pi * along))

            garnet.band(3, [(0.0065, 0.01775), (0.0064, 0.0198), (0.0075, 0.0202), (0.0089, 0.018)], lens, side * direction)


def fixed_wing(side):
    # Precision lower skin for the stationary 1.784 m main plane. The active
    # upper flap, its linkage and all actuator clearances stay in gt3.js.
    def skin(along, fraction, offset):
        x = 0.999 * along
        phase = math.acos(1 - 2 * fraction)
        base = 1.157 + 0.043 * fraction - 0.017 * math.sin(math.pi * fraction) + 0.012 * x*x
        bottom = base - 0.017 * math.sin(phase) * (1 - 0.74 * fraction)
        return side * 0.892 * x, bottom - offset, 1.795 + 0.233 * fraction + 0.035 * x*x

    profile = [(0.012, -0.0006), (0.014, 0.0004), (0.024, 0.0011)]
    for i in range(1, 24):
        chord = 0.024 + 0.926 * (1 - math.cos(math.pi * i / 24)) * 0.5
        profile.append((chord, 0.0012 + 0.0015 * math.sin(math.pi * chord)))
    profile.extend([(0.95, 0.0013), (0.966, 0.0005), (0.974, -0.0002)])
    graphite.band(48, profile, skin, side)
    black.band(48, [(0.712, 0.0021), (0.715, 0.003), (0.724, 0.003), (0.728, 0.002)], skin, side)
    # Bonded lap at the nose. The front wrap bevel is just over 1 mm thick.
    def leading_edge(along, theta, offset):
        x = 0.999 * along
        f = (1 - math.cos(theta)) / 2
        level = 1.157 + 0.043 * f - 0.017 * math.sin(math.pi * f) + 0.012 * x*x
        h = level + (0.017 * (1 - 0.74*f) + offset) * math.sin(theta)
        return side * 0.892 * x, h, 1.795 + 0.233 * f + 0.035 * x*x - offset * math.cos(theta)

    black.band(48, [(-0.28 + i * 0.04, 0.00125) for i in range(16)], leading_edge, side)

    # Rounded carbon edge trim on the fixed endplates around the DRS plane.
    def endplate(along, ratio, relief):
        start = 1.795 + 0.037 * ratio**2 + 0.031 * (1 - ratio)**3
        height = 1.068 + 0.063 * (1 - along)**2 + (0.219 - 0.083 * (1 - along)**2) * ratio + 0.035 * along
        return side * (0.891 + relief), height, mix(start, 2.252 + 0.029 * ratio, along)

    for edge in (0, 1):
        taper = 1 - 2 * edge
        black.band(56, [(edge + taper*f, lift) for f, lift in
                          ((-0.005, 0.006), (-0.003, 0.0083), (0.002, 0.009), (0.014, 0.0091), (0.019, 0.0079))],
                   endplate, -side * taper)
    for longitudinal, elevation in ((0.146, 0.236), (0.442, 0.471)):
        center = endplate(longitudinal, elevation, 0.008)
        def bolt(width, rise, thickness):
            return center[0] + side * thickness, center[1] + rise, center[2] - side * width
        black.turn(20, [(0.0075, -0.0003), (0.0073, 0.0006), (0.006, 0.0012), (0.0045, 0.0012)], bolt)
        steel.turn(20, [(0.0049, 0.001), (0.004, 0.0019), (0.0019, 0.0019)], bolt)
        void.turn(6, [(0.0021, 0.00195), (0.0019, 0.0011), (0, 0.0011)], bolt)


def build_body(chassis=None, runtime=False):
    finishes = (graphite, black, void, steel, alloy, garnet, optic, heat)
    pieces = []
    def flush(label=None):
        # The GLB uses one primitive per finish. The source scene exposes each
        # fixture as a separate group of meshes sharing the same shader library.
        if runtime and label:
            return
        for finish in finishes:
            if finish.faces:
                pieces.append(finish.build(chassis, runtime, label))
                finish.faces.clear()
                finish.vertices.clear()
    for finish in finishes:
        finish.vertices.clear()
        finish.faces.clear()
    car_id = chassis.car_id if chassis else 33
    if chassis is not None:
        from bpycar_details import outlet_cells, lamp_optics, touring_outlet, rs_outlet, pdk_wing
        outlet_cells(chassis, finishes)
        flush('Front radiator screens')
    plate()
    flush('Plate carrier and camera')
    exhaust()
    flush('Twin outlets and heat shield')
    for side in (-1, 1):
        suffix = ' / L' if side < 0 else ' / R'
        diffuser_slot(side)
        flush('Diffuser and vent' + suffix)
        reflector_brows(side)
        flush('Reflector lip' + suffix)
        lamps(side)
        flush('Tail lamp' + suffix)
        deck_grille(side, car_id != 60)
        flush('Engine cover screen' + suffix)
        stop_lamp(side)
        flush('Centre stop lamp' + suffix)
        if car_id == 33:
            fixed_wing(side)
        elif car_id == 61:
            pdk_wing(side, finishes)
        flush('Fixed wing and endplate' + suffix)
        if chassis is not None:
            lamp_optics(chassis, side, finishes, section)
            flush('Headlamp optics' + suffix)
            (rs_outlet if car_id == 33 else touring_outlet)(chassis, side, finishes, section)
            flush('Extractor and fence' + suffix)
    flush()
    return pieces


def export(path, chassis=None, runtime=True):
    path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action='DESELECT')
    if chassis is None:
        base = Path(__file__).resolve().parent
        if str(base) not in sys.path:
            sys.path.insert(0, str(base))
        from bpycar import car_source
        chassis = car_source({'body-60': 60, 'body-61': 61}.get(path.stem, 33))
    build_body(chassis, runtime)
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format='GLB',
        use_selection=True,
        export_yup=True,
        export_normals=True,
        export_texcoords=False,
        export_extras=True,
        export_animations=False,
    )


if __name__ == '__main__':
    arguments = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    if len(arguments) != 1 or Path(arguments[0]).suffix.lower() != '.glb':
        raise SystemExit('blender --background --factory-startup --python body-blender.py -- target.glb')
    export(Path(arguments[0]).resolve())
