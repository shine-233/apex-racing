"""Porsche 963 LMDh details sampled from the game's Porsche 963 surface frame."""
from math import pi
from bpycar_p963_parts import Details, empty, palette, path

FRONT = (0, 0, -1)
BACK = (0, 0, 1)


def sampled_ring(part, sample, side, across, radius, count=32, lift=1.2):
    """Add a small machined ring at a surface sample."""
    point = sample(across, .5, lift)
    q = part.at(point, yaw=side * pi / 2)
    q.turned('Titanium', [(radius, -radius * .42), (radius, radius * .22),
                          (radius * .82, radius * .42), (radius * .54, radius * .42),
                          (radius * .47, radius * .08), (radius * .47, -radius * .42)], count)
    return q


def front_splitter(car, parts):
    p = parts.start()
    splitter = car.sample('splitter', 0, FRONT)
    path(p, 'Carbon', lambda t: splitter(t, .04, 1.4), 2.6, 42, 6, FRONT)
    path(p, 'Carbon', lambda t: splitter(t, .94, 1.4), 2.6, 42, 6, FRONT)
    for u in (.08, .29, .50, .71, .92):
        path(p, 'Titanium', lambda t, u=u: splitter(u, .08 + .84 * t, 2.1), .72, 18, 5, FRONT)
    parts.finish(p, 'Front splitter / skid rail')


def sidepod(car, parts, side):
    tag = ('Left' if side < 0 else 'Right') + ' / '
    mouth = car.sample('mouth', side, (side, 0, 0))
    rim = car.sample('rim', side, (side, 0, 0))
    p = parts.start()
    path(p, 'Carbon', lambda t: mouth(.03 + .94 * t, .08, 1.2), 2.4, 36, 6, (side, 0, 0))
    path(p, 'Carbon', lambda t: mouth(.03 + .94 * t, .92, 1.2), 2.4, 36, 6, (side, 0, 0))
    path(p, 'Alloy', lambda t: rim(.03 + .94 * t, .08, 1.6), .85, 36, 5, (side, 0, 0))
    path(p, 'Alloy', lambda t: rim(.03 + .94 * t, .92, 1.6), .85, 36, 5, (side, 0, 0))
    for station in (.18, .34, .50, .66, .82):
        path(p, 'Honeycomb', lambda t, station=station: mouth(station, .16 + .68 * t, 2.0), .56, 16, 5, (side, 0, 0))
    parts.finish(p, tag + 'sidepod intake / radiator honeycomb')


def front_lamps(car, parts, side):
    tag = ('Left' if side < 0 else 'Right') + ' / '
    light = car.sample('light', side, (side, 0, 0))
    p = parts.start()
    for row in (.22, .50, .78):
        path(p, 'White', lambda t, row=row: light(.08 + .84 * t, row, 1.0), 1.05, 28, 5, (side, 0, 0))
    for col in (.16, .38, .60, .82):
        sampled_ring(p, light, side, col, 1.9, 24, 2.1)
    parts.finish(p, tag + 'four-projector headlamp lenses')


def rear_lamps_and_exhaust(car, parts, side):
    tag = ('Left' if side < 0 else 'Right') + ' / '
    lamp = car.sample('lamp', side, BACK)
    exhaust = car.sample('exhaust', side, BACK)
    shield = car.sample('shield', side, BACK)
    p = parts.start()
    path(p, 'Ruby', lambda t: lamp(.04 + .92 * t, .50, 1.5), 1.6, 42, 6, BACK)
    path(p, 'Ruby', lambda t: lamp(.06 + .88 * t, .72, 1.5), 1.1, 40, 5, BACK)
    for cell in (.12, .31, .50, .69, .88):
        sampled_ring(p, lamp, side, cell, 1.2, 22, 1.5)
    # The exhaust sampler returns a single port centre per side.
    q = p.at(exhaust(.5, .5, 2.0), yaw=side * pi / 2)
    q.turned('Titanium', [(26, -10), (26, 5), (24, 10), (20, 10), (18, 5), (18, -10)], 36)
    q.turned('Black', [(19, -8), (19, 5), (15, 8), (11, 4), (11, -8)], 28, solid=True)
    for j in range(28):
        u = (j + .5) / 28
        path(p, 'Titanium', lambda t, u=u: shield(u, .12 + .74 * t, 1.0), .66, 7, 5, BACK)
    parts.finish(p, tag + 'continuous tail lamp / exhaust and heat shield')


def rear_wing(car, parts):
    aero = car.sample('aerofoil', 0, BACK)
    p = parts.start()
    for chord in (.14, .86):
        path(p, 'Carbon', lambda t: aero(.04 + .92 * t, chord, 1.1), 2.0, 42, 6, BACK)
    parts.finish(p, 'Rear wing / full-width rails')


def wing_fasteners(car, parts, side):
    tag = ('Left' if side < 0 else 'Right') + ' / '
    fin = car.sample('fin', side, (side, 0, 0))
    p = parts.start()
    for u in (.12, .36, .60, .84):
        path(p, 'Titanium', lambda t, u=u: fin(u, .15 + .70 * t, 1.4), .76, 15, 5, (side, 0, 0))
    parts.finish(p, tag + 'rear wing upright and endplate fasteners')


def build(car, runtime):
    root = empty('P963Body')
    parts = Details(runtime, root, palette(runtime, body=True))
    front_splitter(car, parts)
    rear_wing(car, parts)
    for side in (-1, 1):
        sidepod(car, parts, side)
        front_lamps(car, parts, side)
        rear_lamps_and_exhaust(car, parts, side)
        wing_fasteners(car, parts, side)
    return [root] + parts.emit('P963Body_')
