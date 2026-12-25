"""992 GT3 RS, car 33 only. Run ./tools/blender/.py311/python.exe gt3-rs-body.py.

Game coordinates are metres, Y up and -Z forward. Blender positions are (X,-Z,Y).
The editable source keeps the vehicle controls. Only the added surfaces go to the
HD asset. Inside RS992Flap all positions are local to the live upper-plane pivot.
"""
from math import cos, sin, pi, tau, sqrt
from pathlib import Path
import runpy
import sys
import bpy
import numpy as np

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
from bpycar import car_source

body = runpy.run_path(str(ROOT / 'body-blender.py'))
Finish, ease = body['Finish'], body['ease']
chassis = car_source(33)


class Surface:
    """Sample an original quad panel, including rounded corners and seam offsets.
    Assembly records are already fitted. Undo that only at the runtime rear seam.
    """
    def __init__(self, record):
        points = chassis.attribute(record, 'vertices').astype(np.float64)
        matrix = np.asarray(record['matrix']).reshape(4, 4)
        points = points @ matrix[:3, :3] + matrix[3, :3]
        self.grid = points.reshape(-1, record['grid'], 3)
        self.rows, self.cols = self.grid.shape[0] - 1, self.grid.shape[1] - 1
        self.side = -1 if points[:, 0].mean() < 0 else 1

    def __call__(self, u, v):
        x, y = u*self.cols, v*self.rows
        i = max(0, min(int(x), self.cols-1))
        j = max(0, min(int(y), self.rows-1))
        x -= i
        y -= j
        a,b = self.grid[j,i:i+2]
        c,d = self.grid[j+1,i:i+2]
        return ((1-x)*a+x*b)*(1-y) + ((1-x)*c+x*d)*y


def panels(name):
    for item in chassis.spec['parts']:
        if item['name'] == name and item['grid']:
            yield Surface(item)


def finishes(moving):
    prefix = 'RS992 DRS' if moving else 'RS992'
    return [Finish(prefix+' - '+name, rgb, metal, rough) for name,rgb,metal,rough in (
        ('Twill edges', 0x272c33,.39,.30), ('Satin black',0x12161b,.18,.43),
        ('Fasteners',0x666d77,.73,.256), ('Titanium',0xa69d8c,.76,.248),
        ('Seal',0x080b0f,.04,.64))]


def screw(origin, side, steel, black, scale=1):
    def point(u,v,h):
        return origin[0]+side*h*scale,origin[1]+v*scale,origin[2]-side*u*scale
    black.turn(20, [(.0061,-.0018),(.006,.0001),(.0056,.00073),(.0044,.0009)],point)
    steel.turn(16, [(.00486,.00026),(.0045,.00137),(.00394,.00158),(.00214,.00144)],point)
    black.turn(6, [(.00245,.00147),(.00191,.00156),(.00168,.00055),(0,.00052)],point,phase=pi/6)


def cooler(finishes):
    carbon, satin, steel, _, seal = finishes
    # Follow the actual rear wall, just behind the open 64 x 9 protective mesh.
    # The two flat lateral guide cheeks are intentionally left imperforate.
    grid = next(panels('gt3-center-radiator'))
    def at(u,v,depth):
        x,y,z = grid(u,v)
        return x,y,z-depth
    for row in range(11):
        def header(t,s,lift):
            return at(.004+.992*t, (row+.14+s)/10.28, lift)
        satin.band(64,[(-.115,.0002),(-.092,.0026),(-.055,.0034),(.061,.0034),(.095,.0028),(.116,.0001)],header,-1)
        steel.band(64,[(.05,.00343),(.065,.0035),(.079,.00323)],header,-1)
    for row in range(10):
        # A continuous folded aluminium strip is crimped between each pair of
        # headers. The stagger follows the slight taper towards the upper lip.
        for col in range(130):
            def fold(t,s,lift):
                u=.006+.988*(col+.5+.46*cos(pi*t)+s)/130
                return at(u,(row+.20+.88*t)/10.28,lift)
            carbon.band(5,[(-.093,.00005),(-.067,.00131),(.01,.00192),(.07,.00176),(.093,.00007)],fold)
    for sign in (-1,1):
        def return_edge(t,u,h):
            return at(.5+sign*(.5-u),t,h)
        seal.band(27,[(0,-.0002),(.0007,.0032),(.002,.0051),(.005,.0054),(.008,.004),(.009,.0001)],return_edge,-sign)


def blade_edges(finishes):
    carbon, satin, steel, _, seal = finishes
    for name in ('rs-front-sideblade','rs-rear-sideblade'):
        for panel in panels(name):
            side = panel.side
            for end in (0,1):
                sign = 1-2*end
                def welt(t,u,h):
                    x,y,z = panel(end+sign*u,t)
                    return x+side*h,y,z
                carbon.band(40,[(-.006,-.005),(-.008,-.0014),(-.002,.0006),(.009,.00159),
                                (.024,.00182),(.042,.00143),(.054,.0003),(.063,-.0001)],welt,side*sign)
                satin.band(40,[(.028,.00191),(.032,.00195),(.041,.00165)],welt,side*sign)
            for v in (.2035,.7595):
                screw(panel(.68,v),side,steel,seal,.73)
            def top(t,v,h):
                x,y,z = panel(t,1-v)
                return x+side*h,y,z
            carbon.band(36,[(0,-.005),(-.002,-.0015),(-.001,.0003),(.002,.00086),(.008,.001),(.011,-.0002)],top,side)
    # The roof deflectors end in a very narrow rolled lip, following both the
    # fore-aft crown and the lateral roof taper.
    for panel in panels('rs-roof-fin-edge'):
        def cap(t,v,h):
            x,y,z = panel(t,v)
            return x,y+h,z
        carbon.band(54,[(-.09,-.0021),(-.1,-.00011),(-.05,.00069),(.19,.00121),(.7,.00121),
                        (1.02,.00074),(1.1,-.0001),(1.09,-.0021)],cap,panel.side)
    for panel in panels('rs-roof-fin-plinth'):
        for edge in (0,1):
            def gasket(t,v,h):
                x,y,z=panel(.03+.94*t,edge+(1-2*edge)*v)
                return x,y+h,z
            seal.band(36,[(.012,-.0001),(.019,.00084),(.038,.00121),(.052,.00105),(.072,.0001)],gasket,panel.side*(1-2*edge))


def wheel_housings(finishes):
    carbon, satin, steel, _, seal = finishes
    for liner in panels('wheel-liner'):
        side=liner.side

        # The return follows the liner inward. All ribs remain inboard of the
        # original painted rim, outside the tyre shoulder and its swept arc.
        def lining(t,v,drop):
            x,y,z=liner(t,v)
            return x,y-drop*sin(pi*t),z+drop*cos(pi*t)
        satin.band(96,[(.082,-.0001),(.103,.00078),(.126,.00116),(.164,.00118),(.176,.00087),(.195,-.0002)],lining,side)
        for station in (.065,.169,.312,.50,.688,.831,.935):
            def rib(t,u,h):
                return lining(station+u+.008*t,.158+.648*t,h*sin(pi*t)**.5)
            seal.band(14,[(-.011,-.0003),(-.009,.00112),(-.006,.00217),(.006,.00217),(.009,.00112),(.011,-.0003)],rib,-side)
            def plug(a,b,h):
                t=station+a/1.21
                p=lining(t,.142,.00105+h)
                return p[0]+b,p[1],p[2]
            carbon.turn(16,[(.0056,-.00026),(.00543,.0009),(.00451,.00152),(.002,.0017),(0,.0017)],plug,-1)
    for panel in panels('rs-wheel-hem'):
        def reveal(t,v,h):
            x,y,z=panel(t,v)
            return x+panel.side*h,y,z
        satin.band(96,[(.014,-.00016),(.045,.00062),(.17,.00091),(.27,.00072),(.34,-.0001)],reveal,panel.side)


def mirrors(finishes):
    carbon, satin, steel, _, seal = finishes
    for side in (-1,1):
        def gasket(t,r,z):
            x=.104*r*cos(t*tau)
            return side*(.957+x),.895+.05*r*sin(t*tau)+.11*x,-.416-.239*x-.003*r*r+z
        seal.band(80,[(1.024,-.0009),(1.015,.0015),(1.006,.00209),(.993,.00206),(.981,.00132),(.976,-.0002)],gasket,side,True)
        steel.band(80,[(.985,.00185),(.981,.00175),(.976,.00124),(.971,-.00024)],gasket,side,True)
        # Convex mirror boundary, on the curved mirror glass.
        for k in range(13):
            def etch(t,u,h):
                v=-.55+1.1*(k+.75*t)/13
                x=.104*(.747+.044*v*v+u)
                return side*(.957+x),.895+.05*v+.11*x,-.416-.239*x-.003*((x/.104)**2+v*v)+h
            satin.band(2,[(-.003,.00046),(.003,.00046)],etch,-side)


def intakes(finishes):
    carbon, satin, steel, _, seal = finishes
    for panel in panels('rs-quarter-bezel'):
        side=panel.side
        # Turn the folded lip down into each rear-quarter pressure duct. Sample
        # the asymmetric upper cheek and lower neck directly in the flank frame.
        def throat(t,v,lift):
            x,y,z=panel(t,v)
            return x+side*lift,y,z
        carbon.band(96,[(-.07,-.002),(-.038,-.00015),(.015,.00073),(.112,.00114),
                        (.242,.0011),(.331,.00065),(.411,-.00016)],throat,side,True)
        satin.band(96,[(.168,.00114),(.19,.00125),(.253,.00124),(.269,.00106)],throat,side,True)
    for panel in panels('gt3-marker-reflector'):
        # Narrow prismatic returns stop at the edge of the live lamp emitter.
        # No additional emissive surfaces, so failure/damage remains visible.
        side=panel.side
        for k in range(24):
            def facets(t,u,h):
                x,y,z=panel((k+.49+u+.128*t)/24,.79+.184*t)
                return x,y,z-h
            steel.band(3,[(-.37,.00012),(-.29,.00044),(.02,.00085),(.31,.00061),(.39,.00004)],facets,side)
    for panel in panels('gt3-splitter'):
        def shoulder(t,v,lift):
            x,y,z=panel(t,v)
            return x,y+lift,z
        carbon.band(96,[(.41,-.0002),(.458,.00031),(.49,.00086),(.57,.00103),(.616,.00079),(.646,-.00022)],shoulder)
        satin.band(96,[(.52,.00105),(.535,.00113),(.57,.00115)],shoulder)
        for k in (6,13,22,32,48,58,67,74):
            def socket(u,v,h):
                return shoulder((k+u*44)/80,.294-v/.055,h)
            seal.turn(20,[(.0054,-.0003),(.00515,.00074),(.00436,.00138),(.00347,.00123)],socket,-1)
            steel.turn(16,[(.00394,.00082),(.0037,.00151),(.00315,.00171),(.00161,.00155)],socket,-1)
            satin.turn(6,[(.00195,.00153),(.00178,.00166),(.00155,.00043),(0,.00036)],socket,-1)


def wing(finishes):
    carbon, satin, steel, titanium, seal = finishes
    # Match the exact relief around both clevises. The program applies the rear
    # overhang correction before moving the wing into its local pivot frame.
    def skin(x,theta,relief):
        chord=.5-.5*cos(theta)
        u=x/.878
        neck=.053*(1-ease((abs(abs(x)-.358)-.038)/.036))
        h=.073*chord-.017*sin(pi*chord)+.012*u*u+(.017*(1-.74*chord)+relief)*sin(theta)
        z=.165*chord+.035*u*u+neck*(1-chord)-relief*cos(theta)
        return x,h,z*chassis.rear
    stops=(-.877,-.432,-.396,-.32,-.284,.284,.32,.396,.432,.877)
    for a,b in zip(stops,stops[1:]):
        def wrap(t,theta,rise):
            return skin(a+(b-a)*t,theta,rise)
        count=max(10,round((b-a)/.016))
        # Erosion strip wraps underneath the nose and rolls back into the skin.
        carbon.band(count,[(-.62,-.0001),(-.59,.00062),(-.54,.00118)]+
                    [(i*.045,.00132) for i in range(-11,13)]+[(.58,.00104),(.598,.00036),(.627,-.00024)],wrap,-1)
        satin.band(count,[(.474,.00136),(.492,.00186),(.521,.00179),(.54,.00136)],wrap,-1)
        # Bonded inspection strip on the pressure side, stopping short of the
        # original trailing rod. No second copy of the original flap surface.
        satin.band(count,[(-2.55,-.0001),(-2.53,.0016),(-2.49,.0021),(-2.45,.00192),(-2.42,-.0002)],wrap,-1)
    def trailing(t,theta,radius):
        x=(2*t-1)*.876
        _,y,z=skin(x,pi,0)
        return x,y+radius*sin(theta),z+radius*cos(theta)*chassis.rear
    carbon.band(104,[(-1.6+.2*i,.00675) for i in range(17)],trailing,1)
    satin.band(104,[(-1.72,.0057),(-1.64,.0065),(-1.59,.00677),(-1.39,.00683)],trailing,1)
    for side in (-1,1):
        # Machined rod-eye caps on both moving levers. The opposing clevis
        # plates are 36 mm apart. Keep the end caps inside the working gap.
        for direction in (-1,1):
            def boss(u,v,h):
                return side*.358+direction*h,.044+v,.031-direction*u
            steel.turn(32,[(.0119,.002),(.012,.008),(.0114,.011),(.0102,.0122),(.0081,.0123)],boss)
            satin.turn(32,[(.0101,.0117),(.0099,.0133),(.0093,.01366),(.0083,.01355),(.0081,.012)],boss)
            titanium.turn(32,[(.0086,.0139),(.00876,.0151),(.0078,.0156),(.0053,.0158),(.0049,.0156)],boss)
            seal.turn(6,[(.00558,.0155),(.0052,.01594),(.0043,.01599),(0,.01595)],boss)
            # Double lip at lower trunnion, concentric with the X hinge.
            def collet(u,v,h):
                return side*.358+direction*h,v,-direction*u
            satin.turn(32,[(.01031,.005),(.0112,.007),(.0112,.0108),(.0104,.0123),(.0083,.01245)],collet)
            titanium.turn(32,[(.0095,.0124),(.0094,.01281),(.00838,.01287),(.008,.01212)],collet)
        # Two raised ribs on the yoke. Smoothly run out at the flap junction.
        for edge in (-1,1):
            def flange(t,u,h):
                tip=np.asarray(skin(side*.358+edge*.007,tau*(.098+.05*u),0))
                tip[1]-=.002
                root=np.array([side*.358+edge*.007,.004*u,0])
                out=root+(tip-root)*t
                out[0]+=edge*h*sin(pi*t)
                return out
            carbon.band(16,[(.04,-.0002),(.09,.00086),(.19,.00106),(.27,.0009),(.33,-.0001)],flange,-edge)


def fixed_wing_hardware(finishes):
    carbon, satin, steel, titanium, seal = finishes
    for side in (-1,1):
        for direction in (-1,1):
            def joint(u,v,h):
                return .358*side+direction*(.0275+h),1.243+v,chassis.fit((0,0,2.035))[2]-.149-direction*u
            satin.turn(24,[(.011,-.006),(.011,-.0014),(.0103,-.0003),(.00838,.0001)],joint)
            titanium.turn(24,[(.0084,0),(.00807,.00076),(.0075,.00086),(.0047,.00087)],joint)
            screw(joint(0,0,.00081),direction,steel,seal,.885)
        # A close-fitting wrap around the oval foot of each swan-neck bracket.
        def shoe(t,r,rise):
            angle=tau*t
            return chassis.fit((side*(.335+.060*r*cos(angle)),.898+.043*sqrt(max(0,1-r*r))+rise,1.761+.146*r*sin(angle)))
        carbon.band(72,[(.989,-.0011),(.982,.001),(.967,.0024),(.945,.0027),(.929,.0017),(.917,-.0001)],shoe,-side,True)
        seal.band(72,[(.95,.00293),(.945,.00299),(.935,.00244)],shoe,-side,True)
        for sign in (-1,1):
            for end in (-1,1):
                def socket(a,b,h):
                    u=sign*.54+a/.06
                    v=end*.63+b/.146
                    return chassis.fit((side*(.335+.06*u),.898+.043*sqrt(1-u*u-v*v)+h,1.761+.146*v))
                satin.turn(20,[(.007,-.0007),(.0068,.00091),(.0051,.0015),(.0037,.0015)],socket,-side)
                steel.turn(16,[(.0041,.0014),(.0039,.0021),(.0032,.0024),(.0017,.0024)],socket,-side)
                seal.turn(6,[(.0021,.0024),(.00177,.0016),(0,.00148)],socket,-side)


def build(runtime):
    scene=bpy.context.scene
    if runtime:
        body['build_body'](chassis,True)
        anchor=bpy.data.objects.new('RS992Flap',None)
        scene.collection.objects.link(anchor)
        anchor['mount']='GT3 RS upper wing'
        anchor['space']='pivot-local'
    else:
        anchor=bpy.data.objects['GT3 RS upper wing']
        static=bpy.data.objects['Sprung mass']
        bucket=bpy.data.collections.new('20 RS / exterior and active aerodynamics')
        scene.collection.children.link(bucket)
    for moving,operations in [(False,[cooler,intakes,blade_edges,wheel_housings,mirrors,fixed_wing_hardware]),(True,[wing])]:
        materials=finishes(moving)
        for operation in operations:
            operation(materials)
            if runtime and operation is not operations[-1]:
                continue
            for index,finish in enumerate(materials):
                if not finish.faces:
                    continue
                if runtime and not moving:
                    # Surface samples include both overhangs. The loader applies
                    # its own rear scale once after baking the node transforms.
                    finish.vertices=[(x,y,chassis.fixed+(z-chassis.fixed)/chassis.rear if z>chassis.fixed else z)
                                     for x,y,z in finish.vertices]
                part=finish.build()
                if moving:
                    del part.active_material['panelFollower']
                    part.parent=anchor
                if runtime:
                    part.name=('RS992Flap_' if moving else 'RS992Body_')+str(index)
                    part.data.name=part.name
                else:
                    scene.collection.objects.unlink(part)
                    bucket.objects.link(part)
                    part.name=operation.__name__+' / '+finish.name.split(' - ')[1]
                    if not moving:
                        part.parent=static
                finish.vertices.clear()
                finish.faces.clear()


def export():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    build(True)
    bpy.ops.export_scene.gltf(filepath=str(ROOT/'hd'/'gt3-rs-body.glb'),export_format='GLB',
                              export_yup=True,export_normals=True,export_texcoords=False,
                              export_extras=True,export_animations=False,export_cameras=False)
    sources=ROOT/'blender-sources'
    bpy.ops.wm.open_mainfile(filepath=str(sources/'gt3-rs-complete.blend'),load_ui=False)
    build(False)
    text=bpy.data.texts.new('gt3-rs-body.py')
    text.write(Path(__file__).read_text(encoding='utf-8-sig'))
    text.use_fake_user=True
    bpy.ops.object.select_all(action='DESELECT')
    rig=bpy.data.objects['00 / Vehicle controls']
    rig.select_set(True)
    bpy.context.view_layer.objects.active=rig
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(sources/'gt3-rs-body.blend'),compress=True,copy=True)


if __name__=='__main__':
    export()


