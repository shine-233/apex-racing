"""Surface-matched 992 addenda. Inputs use the same metres and Y-up frame as gt3.js."""
import json
import math
from pathlib import Path
import numpy as np


class Chassis:
    def __init__(self, folder):
        self.folder = Path(folder)
        self.spec = json.loads((self.folder / 'assembly.json').read_text(encoding='utf-8'))
        self.data = (self.folder / 'geometry.bin').read_bytes()
        self.car_id = self.spec['id']
        self.stations = self.spec['stations']
        fit = self.spec['fit']
        self.fixed = fit['fixedEnd']
        self.front = fit['frontScale']
        self.rear = fit['rearScale']
        self.width = 1 if self.car_id == 33 else self.spec['car']['width'] / 1.9
        self.height = 1 if self.car_id == 33 else self.spec['car']['height'] / 1.2934

    def fit(self, point, runtime=False):
        # The game does the RS-only rear adjustment when attaching damage followers.
        # The other variants have both overhangs baked into their body-space GLBs.
        x, y, z = point
        if z < -self.fixed:
            z = -self.fixed + (z + self.fixed) * self.front
        elif z > self.fixed and not (runtime and self.car_id == 33):
            z = self.fixed + (z - self.fixed) * self.rear
        return x * self.width, y * self.height, z

    def attribute(self, piece, key, width=3):
        offset = piece[key]
        if offset is None:
            return None
        index = key == 'indices'
        count = piece['corners' if index else 'count']
        return np.frombuffer(self.data, dtype='<i4' if index else '<f4', count=count * width,
                             offset=offset).reshape(count, width)

    def grilles(self):
        # Work on the existing radiator's surface, before the end-fit transform, so
        # cell edges follow its curvature and meet the recessed sidewalls.
        for part in self.spec['parts']:
            if part['name'] != 'gt-radiator':
                continue
            positions = self.attribute(part, 'vertices').astype(np.float64)
            positions = positions @ np.array(part['matrix']).reshape(4, 4)[:3, :3] + part['matrix'][12:15]
            positions[:, 0] /= self.width
            positions[:, 1] /= self.height
            positions[:, 2] = -self.fixed + (positions[:, 2] + self.fixed) / self.front
            yield positions.reshape((-1, part['grid'], 3))


def ease(value):
    value = min(1, max(0, value))
    return value * value * (3 - 2 * value)


def outlet_cells(chassis, finishes):
    if chassis.car_id == 33:
        return
    graphite, black, _, steel, *_ = finishes
    for grid in chassis.grilles():
        rows, cols = grid.shape[0] - 1, grid.shape[1] - 1
        side = 1 if grid[0, 0, 0] > 0 else -1
        grid[:, :, 0] *= side
        # Locate each vertex at its physical XY coordinates by inverse bilinear
        # interpolation. This keeps a regular projected lattice on a tapered duct.
        def locate(x, y):
            u = max(0, min(1, (x - grid[0, 0, 0]) / (grid[0, -1, 0] - grid[0, 0, 0])))
            v = max(0, min(1, (y - grid[0, 0, 1]) / (grid[-1, 0, 1] - grid[0, 0, 1])))
            for _ in range(4):
                i = max(0, min(cols - 1, int(u * cols)))
                j = max(0, min(rows - 1, int(v * rows)))
                t, s = u * cols - i, v * rows - j
                a = grid[j, i]
                dx = grid[j, i + 1] - a
                dy = grid[j + 1, i] - a
                diag = grid[j + 1, i + 1] - a - dx - dy
                p = a + t * dx + s * dy + s * t * diag
                xu, yu, _ = (dx + s * diag) * cols
                xv, yv, _ = (dy + t * diag) * rows
                determinant = xu * yv - xv * yu
                u += ((x - p[0]) * yv - (y - p[1]) * xv) / determinant
                v += ((y - p[1]) * xu - (x - p[0]) * yu) / determinant
            return u, v, float(p[2])

        pitch = 1 / (71 if chassis.car_id == 33 else 56)
        height = pitch * math.sqrt(3) / 2
        radius = pitch / math.sqrt(3)
        cone = [(1, 0.00012), (0.983, 0.00242), (0.934, 0.00290), (0.891, 0.00260), (0.882, 0.00009)]
        for row in range(math.floor(grid[:, :, 1].min() / height), math.ceil(grid[:, :, 1].max() / height)):
            for col in range(math.floor(grid[:, :, 0].min() / pitch), math.ceil(grid[:, :, 0].max() / pitch)):
                x = pitch * (col + (row % 2) * 0.5)
                y = row * height
                u, v, z = locate(x, y)
                if not (0.036 < u < 0.963 and 0.049 < v < 0.951):
                    continue
                # Reuse each outer vertex's depth for its inner facets. The difference
                # across a 0.6 mm chamfer is insignificant at the duct's curvature.
                corners = []
                for step in range(6):
                    angle = math.pi * (step + 0.5) / 3
                    dx, dy = radius * math.cos(angle), radius * math.sin(angle)
                    corners.append((dx, dy, locate(x + dx, y + dy)[2]))

                def cell(around, size, lift):
                    dx, dy, end = corners[round(around * 6)]
                    return side * (x + dx * size), y + dy * size, z + (end - z) * size - lift

                graphite.band(6, cone, cell, -side, True)
        # Perimeter is a distinct folded return with a narrow exposed alloy shoulder.
        for edge in (0, 1):
            def rim(along, across, rise):
                col = min(cols - 1, int(cols * along))
                t = along * cols - col
                j = rows - 1 if edge else 0
                s = 1 - across if edge else across
                start = grid[j, col] * (1 - t) + grid[j, col + 1] * t
                end = grid[j + 1, col] * (1 - t) + grid[j + 1, col + 1] * t
                x, y, z = start * (1 - s) + end * s
                return side * x, y, z - rise
            black.band(cols, [(0, .0002), (.06, .0038), (.25, .0041), (.4, .0001)], rim, side if edge else -side)
            steel.band(cols, [(.092, .004), (.108, .00424), (.146, .00418)], rim, side if edge else -side)


def lamp_optics(chassis, side, finishes, section):
    graphite, black, void, steel, alloy, _, optic, heat = finishes
    # Analytic local headlamp basis in gt3-profile.js, prior to longitudinal fitting.
    # The socket deformation and its compensation in gt3.js cancel for the optics.
    def lens(right, vertical, lift):
        depth = -1.946 + 0.166 * vertical + 0.037 * right
        east = 0.687 + 0.134 * right + 0.021 * vertical
        ratio = east / section(chassis.stations, depth, 1)
        blend = ease((ratio - 0.335) / 0.468)
        roll = 1 - math.sqrt(max(0, 1 - max(0, min(1, (ratio - 0.765) / 0.235)) ** 2))
        height = (1 - blend) * section(chassis.stations, depth, 2) + blend * section(chassis.stations, depth, 3)
        height -= roll * section(chassis.stations, depth, 4) + 0.013 * ratio ** 2
        height += 0.009 * math.exp(-((ratio - 0.465) * 24) ** 2 - ((depth + 1.59) * 2.9) ** 2)
        height -= 0.026 * ease((-depth - 2.114) / 0.108)
        shift = ease((-depth - 1.68) / .542) * (.112 * ratio ** 2 + .066 * ratio ** 8)
        return side * east, height + lift, depth + shift

    def bezel(around, r, relief):
        theta = around * math.tau
        base = .005 - .024 * ease((1 - r) * 4.6)
        return lens(r * math.cos(theta), r * math.sin(theta), base + relief)

    # Rolled, black-chromed seal and fine machined facets under the outer cover.
    black.band(96, [(.967, .0002), (.959, .003), (.946, .0038), (.935, .001)], bezel, -side, True)
    optic.band(96, [(.90, .0001), (.885, .0041), (.813, .003), (.782, .0004)], bezel, -side, True)
    for k in range(60):
        def facet(t, radius, lift):
            return bezel((k + .07 + .83 * t) / 60, radius + .012 * (t - .5), lift + .001 * math.sin(t * math.pi))
        (alloy if k % 5 == 0 else steel).band(3, [(.888, .0042), (.882, .0056), (.824, .0042), (.804, .003)], facet, -side)

    def projector(around, radius, height):
        a = around * math.tau
        right, vertical = radius * math.cos(a), radius * math.sin(a)
        return lens(.352 * right - .054 * vertical, .262 * vertical - .078 * right, height)

    # Four isolated bayonet teeth alternate with recessed screw heads. These surround
    # the moving light source, leaving both the projector and all four emitters clear.
    for k in range(4):
        angle = k / 4 + .088
        def tab(t, r, height):
            return projector(angle + .035 * (2 * t - 1), r, height + .0014 * math.sin(math.pi * t))
        graphite.band(6, [(.765, .0029), (.749, .0041), (.693, .0029), (.682, -.0018)], tab, -side)
        def screw(x, y, relief):
            return projector(angle + x / .209, .73 + y / .046, .00497 + relief)
        alloy.turn(12, [(.00191, -.0006), (.00178, .00047), (.00115, .00069), (.00079, .00037)], screw, side)
        void.turn(6, [(.00087, .00048), (.00078, 0), (0, 0)], screw, side)
    heat.band(64, [(.693, -.0009), (.683, .00057), (.671, .0002), (.663, -.0019)], projector, -side, True)

    for across in (-1, 1):
        for level in (-1, 1):
            def emitter(around, radius, lift):
                a = math.tau * around
                rs = chassis.car_id == 33
                def shape(n):
                    return math.copysign(abs(n)**.719, n) if rs else n
                x, y = radius * shape(math.cos(a)), radius * shape(math.sin(a))
                return lens(across * (.504 + (.191 if rs else .222)*x),
                            level * (.301 + (.085 if rs else .102)*y + .079*x), lift)
            alloy.band(40, [(.824, -.0063), (.806, -.002), (.789, -.0018), (.772, -.0034)], emitter,
                       -side * across * level, True)
            for k in range(12):
                def rib(t, r, h):
                    return emitter((k + .18 + .57 * t) / 12, r, h + .00026 * math.sin(math.pi * t))
                steel.band(2, [(.89, -.0078), (.863, -.00545), (.819, -.0034)], rib, -side * across * level)


def touring_outlet(chassis, side, finishes, section):
    graphite, black, _, steel, alloy, *_ = finishes
    # Touring and PDK use one shallow radiator exit in place of the two RS ducts.
    def sample(along, ratio, lift):
        z = -1.867 + .154 * along + .024 * ratio ** 2
        x = .036 + .351 * ratio - .022 * along
        r = x / section(chassis.stations, z, 1)
        b = ease((r - .335) / .468)
        y = (1 - b) * section(chassis.stations, z, 2) + b * section(chassis.stations, z, 3)
        y += -.013 * r ** 2 + .009 * math.exp(-((r - .465) * 24) ** 2 - ((z + 1.59) * 2.9) ** 2)
        return side * x, y + .005 + lift, z + ease((-z - 1.68) / .542) * (.112 * r ** 2 + .066 * r ** 8)
    for i in range(14):
        def channel(t, ratio, relief):
            return sample(t * .856 + .072, (i + ratio) / 14, relief)
        for slot in range(5):
            def fold(t, p, relief):
                return channel((p + slot) / 5, .12 + t * .76, relief)
            graphite.band(4, [(.08, .0003), (.39, .002), (.53, .0022), (.55, .00025)], fold, -side)
        if i:
            (steel if chassis.car_id == 60 else black).band(15, [(-.054, .0074), (-.034, .00824),
                                           (0, .0086), (.034, .00824), (.054, .0074)], channel, side)
    for k in (1, 12):
        def socket(east, depth, rise):
            return sample(.049 + depth / .154, (k + .5) / 14 + east / .351, .004 + rise)
        black.turn(20, [(.006, -.002), (.0057, .001), (.0042, .0015), (.0032, .0003)], socket, -side)
        alloy.turn(12, [(.0033, .0007), (.0028, .0017), (.0018, .0017), (.00145, .00023)], socket, -side)


def rs_outlet(chassis, side, finishes, section):
    graphite, black, void, steel, alloy, *_ = finishes

    def point(z, r, lift):
        b = ease((r - .335) / .468)
        roll = 1 - math.sqrt(max(0, 1 - max(0, min(1, (r - .765) / .235)) ** 2))
        y = (1 - b) * section(chassis.stations, z, 2) + b * section(chassis.stations, z, 3)
        y += -.013 * r ** 2 + .009 * math.exp(-((r - .465) * 24) ** 2 - ((z + 1.59) * 2.9) ** 2)
        y -= roll * section(chassis.stations, z, 4)
        return (side * r * section(chassis.stations, z, 1), y + lift,
                z + ease((-z - 1.68) / .542) * (.112 * r ** 2 + .066 * r ** 8))

    def mouth(t, u, lift):
        corner = (2*u - 1)**8
        z = -1.874 + .021*corner + (.461 - .045*corner)*t + .029*u
        p = max(0, min(1, t))
        inset = .015*(1-p)**9 + .019*p**9
        x = .086 + .018*t + inset + (.265 + .053*t - 2*inset)*u
        return point(z, x / section(chassis.stations, z, 1), lift + .0037)

    # Fine transverse folded wires sit just below the thirteen original lengthwise ribs.
    # Their ends turn down along the side wall, leaving the edges of the ramp clear.
    for i in range(22):
        def louvre(t, offset, lift):
            at = .275 + i * .0318
            f = .35 + .65 * ease(t * 24) * ease((1 - t) * 24)
            return mouth(at + offset, .147 + .04*at + t * (.78 - .04*at), .00032 + f * lift)

        (graphite if i % 4 == 0 else black).band(22, [(-.0028, 0), (-.0014, .0016), (.0011, .0022),
                                                  (.0022, .0021), (.0028, 0)], louvre, -side)

    def inner_fence(t, wall, relief):
        along = .017 + .981*t + .191*t*t - .014*(1-t)**4
        rise = .006 + .074*ease(t/.192)*ease((1-t)/.316) + .016*(1-t)**3
        return mouth(along, .051+.039*t+.006*wall, rise + relief)

    graphite.band(48, [(-1.06,-.00124), (-1.09,.00029), (-.66,.00086), (0,.00108),
                       (.65,.00086), (1.09,.00029), (1.06,-.00124)], inner_fence, side)
    def ramp(t, edge, relief):
        lift = .012+.029*math.sin(math.pi*edge*.88)*(.42+.58*math.sin(math.pi*t))
        return mouth(.012+.249*edge, .025+.949*t, lift+relief)
    black.band(42, [(.951,-.00026),(.964,.0006),(.992,.00108),(1,.00115),
                    (1.008,.00041),(1.009,-.00226)], ramp, -side)
    for start in (.302, .618, .902):
        def socket(east, depth, rise):
            return mouth(start + depth / .461, .932 + east / (.265 + .053 * start), .00147 + rise)
        black.turn(20, [(.0052, -.0018), (.005, .0007), (.0037, .001), (.0032, .0002)], socket, -side)
        steel.turn(16, [(.00386, .00044), (.00334, .00145), (.00282, .00158), (.00181, .00151)], socket, -side)
        void.turn(6, [(.0021, .00157), (.00184, .00036), (0, .00036)], socket, -side)

    # Woven return and folded trailing edge at the top of each wheel arch louvre.
    for slot in (0, 1):
        def tip(t, chord, relief):
            along = .035 + slot * .481 + .39 * chord
            z = -1.42 + .335 * along + .089 * t*t - .055 * t ** 4 - .056 * t**3 * (1 - along)
            r = .731 + .244 * t + .006 * math.sin(math.pi * along)
            return point(z, r, .007 + .024 * chord + .007 * math.sin(math.pi * chord) + relief)
        graphite.band(32, [(.943, -.0004), (.956, .00044), (.975, .001), (1, .00123),
                           (1.006, .0002), (1.005, -.0028), (.993, -.00345)], tip, -side)
        black.band(32, [(.984, .00094), (.989, .00144), (.997, .00138)], tip, -side)
        for u in (.113, .862):
            def pin(x, z, lift):
                return tip(u + x / .225, .807 + z / .129, lift)
            black.turn(16, [(.00489, -.00025), (.00448, .00091), (.00378, .00125), (.002, .00094)], pin, -side)
            alloy.turn(12, [(.00216, .00084), (.00206, .00134), (.0011, .0013), (0, .00081)], pin, -side)


def pdk_wing(side, finishes):
    graphite, black, void, steel, *_ = finishes
    def endplate(t, v, lift):
        start = 1.922 + .022 * (1 - v) ** 2 + .015 * v ** 3
        return (side * (.795 + lift), 1.047 + .008 * (1 - t) ** 3 + .029 * t + v * (.055 + .048 * t),
                (1 - t) * start + t * (2.22 + .015 * v))
    for v in (0, 1):
        sign = 1 - 2 * v
        black.band(45, [(v + sign * a, lift) for a, lift in
                        ((-.006, .0051), (-.002, .0065), (.012, .0076), (.036, .0073), (.052, .0059))], endplate, -side * sign)
    for station in (.18, .8):
        def cap(east, up, rise):
            x, height, z = endplate(station, .37, .006)
            return x + side * rise, height + up, z - side * east
        steel.turn(28, [(.0071, 0), (.0069, .00092), (.0048, .00112), (.0043, .00017)], cap)
        void.turn(28, [(.00745, -.00023), (.00737, .00044), (.00691, .00069)], cap)
    def foil(t, f, lift):
        a = math.acos(1 - 2 * f)
        y = 1.071 + .041 * f - .017 * math.sin(math.pi * f) + .012 * t*t
        y -= .017 * math.sin(a) * (1 - .74 * f)
        return side * .795 * t, y - lift, 1.919 + .266 * f + .035 * t*t
    graphite.band(57, [(.018 + .961 * i / 34, .0008 + .0019 * math.sin(i * math.pi / 34)) for i in range(35)], foil, side)
    black.band(57, [(.59, .0024), (.60, .00347), (.611, .00341), (.615, .00235)], foil, side)

