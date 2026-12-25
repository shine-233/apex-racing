"""Race-wheel overmoulds fitted to sampled game controls, in local millimetres."""
import json
import math
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import bpy
from mathutils import Vector

BASE = Path(__file__).resolve().parent
if str(BASE) not in sys.path:
    sys.path.insert(0, str(BASE))
from bpycar_parts import FinishPalette, Part, channel, empty, export


def grip_shape(sample):
    # Each ring has fourteen segments. Sample zero faces the driver. Positive
    # wrap angles run outboard on both grips, away from the existing piping.
    side, data = sample['side'], sample['vertices']
    rows = []
    for i in range(37):
        points = [Vector(data[k:k+3])*1000 for k in range(i*45, i*45+42, 3)]
        center = (points[0]+points[7])*.5
        front = points[0]-center
        outer = (points[1]-points[13]).normalized()*front.length*side
        if not (7.9 < front.length < 19.1 and front.z > 0):
            raise ValueError('Unexpected handle cross section')
        rows.append((center,front,outer))

    def section(station, angle, lift=0):
        i = int(station)
        t = station-i
        center, front, outer = (a.lerp(b,t) for a,b in zip(rows[i],rows[i+1]))
        normal = (front*math.cos(angle) + outer*math.sin(angle)).normalized()
        # Thumb shelf above the middle and a raised heel at the lower stop.
        bulge = 1.65*math.exp(-((station-12)/2.2)**2-((angle+.29)/.56)**2)
        bulge += 1.27*math.exp(-((station-26)/2.1)**2-((angle-.48)/.98)**2)
        taper = min(1,(station-7)*1.5,(29-station)*1.5)
        # Roll the return edge onto the *faceted* 14-sided rubber. A full
        # round tube here would extend beyond the stock silhouette at lock
        # and mask the cluster when viewed from a low or reclined seat.
        extension = .48 + .48*taper + bulge
        face = math.pi/14
        apothem = math.cos(face)/math.cos(angle % (2*face)-face)
        fade = min(1,max(0,(angle-.25)/.66))
        fade = fade*fade*(3-2*fade)
        radius = front.length*(1+(apothem-1)*fade)
        return center + normal*(radius + extension*(1-fade) + .13*fade + lift)
    return section


def overmould(part, sample):
    side = sample['side']
    surface = grip_shape(sample)
    # Preserve the coloured cord, which follows +/-2*pi/7 on the original
    # handle. Rolled edges close against the base without coplanar sheets.
    start, end = -.676, .94
    bands = [(7,-1.3),(7,-.28),(7.17,.025)]
    bands += [(7.5+i*.5,0) for i in range(43)]
    bands += [(28.83,.025),(29,-.28),(29,-1.3)]
    angles = [(start,-2.82),(start,-.25)]
    angles += [(start+.022+(end-start-.044)*i/20,0) for i in range(21)]
    angles += [(end,-.25),(end,-2.82)]
    rings = [[surface(station,angle,offset+lip) for angle,lip in angles] for station,offset in bands]
    part.skin('Alcantara',rings,closed=False,flip=side>0)
    # An alternating hand seam follows the outer return of the grip. The
    # embossed traction ribs run across the fingers, clear of this seam.
    for n in range(32):
        t = 7.87+.65*n
        points = [surface(t+step*.118,-.467+(-1)**n*(step-2)*.049,
                          -.19+.48*math.sin(step*math.pi/4)) for step in range(5)]
        part.trace('Thread',points,.315,5,normal=(0,0,1))
    for n in range(13):
        t = 9.2+n*1.51
        def rib(angle,delta,lift):
            return surface(t+.35*math.sin(2.2*angle)+delta,angle,lift)
        profile = [(-.16,-.26),(-.11,.16),(0,.31),(.11,.16),(.16,-.26)]
        rings = [[rib(.24+.59*i/8,dt,h) for dt,h in profile] for i in range(9)]
        part.skin('Black',rings,closed=True,caps=True,flip=side<0)
    for station in (7.6,28.4):
        profile = [(-.29,-.49),(-.22,.24),(-.13,.41),(.13,.41),(.22,.24),(.29,-.49)]
        rings = [[surface(station+dt,start+.04+(end-start-.08)*i/20,h) for dt,h in profile]
                 for i in range(21)]
        part.skin('Carbon',rings,closed=True,caps=True,flip=side<0)


def controls(part, row):
    for x,y,side in row['buttons']:
        button = part.at((x*1000,y*1000,0))
        # Leave the 11 mm indicator and its live DRS material unobstructed.
        button.turned('Titanium',[(12.76,7.8),(13.24,8.17),(13.24,9.97),(12.95,10.33),
                                  (12.22,10.33),(12.03,10.1),(12.03,7.8)],36)
        center = 0 if side>0 else math.pi
        button.turned('Carbon',[(13.51,9.32),(13.7,10.16),(13.36,13.48),(12.93,14.16),
                                (11.97,14.16),(11.64,13.62),(11.58,9.32)],20,
                      span=(center-1.23,center+1.23))
    for x,y in row['dials']:
        dial = part.at((x*1000,y*1000,0))
        dial.turned('Alloy',[(17.35,7.1),(17.91,7.8),(17.91,9.22),(17.47,9.59),
                            (16.92,9.45),(16.74,8.54),(16.74,7.1)],60)
        # Index pointer and original printed scale remain inside and outside
        # this knurled skirt respectively. Scallops follow the 15-lobe knob.
        profile = [(12.45,14.81),(12.59,15.1),(11.88,19.36),(11.36,19.92),(10.63,19.92),(10.43,18.72)]
        rings = []
        for radius,z in profile:
            ring = []
            for i in range(120):
                a = math.tau*i/120
                r = radius+.34*math.cos(15*a)+.14*math.cos(45*a)
                ring.append((r*math.cos(a),r*math.sin(a),z))
            rings.append(ring)
        dial.skin('Titanium',rings,loop=True)


def build(row, directory):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    prefix = 'Race'+str(row['id'])
    root = empty(prefix+'WheelTrim')
    part = Part()
    paint = FinishPalette(prefix,True)
    rgba = tuple(channel(row['tint'] >> bit & 255) for bit in (16,8,0))+(1.,)
    paint['Thread'].diffuse_color = rgba
    paint['Thread'].node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = rgba
    for sample in row['grips']:
        overmould(part,sample)
    controls(part,row)
    part.emit(root,paint,prefix+'.')
    target = export('cockpit-'+str(row['id']),directory)
    print(target.name,len(row['buttons']),'buttons',len(row['dials']),'selectors',
          sum(len(mesh.loop_triangles) for mesh in bpy.data.meshes),'triangles')
    return target


if __name__=='__main__':
    directory = Path(sys.argv[1]).resolve()
    with TemporaryDirectory(prefix='.apex-grips-',dir=directory) as staging:
        pending = [build(row,Path(staging)) for row in json.load(sys.stdin)]
        for source in pending:
            source.replace(directory/source.name)
