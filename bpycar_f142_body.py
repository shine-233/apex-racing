"""F142. Mesh, optical assemblies and V8 service details on the original 458 lofts."""
import math
from mathutils import Vector
from bpycar_f142_parts import Details,empty,palette,path,strip,screw

TAU=math.tau
FWD=(0,0,-1)
AFT=(0,0,1)


def mesh(part,fn,nx,ny,lift,clip=None):
    # Diamond-shaped, expanded-aluminium web folded around each aperture.
    # The lower return lets the profile catch light when viewed off-axis.
    for i in range(1,2*nx):
        for j in range(1+i%2,2*ny,2):
            u,v=i/(2*nx),j/(2*ny)
            if clip and not clip(u,v):
                continue
            cell=[(1,0),(0,1),(-1,0),(0,-1)]
            rings=[[fn(u+r*x/(2*nx),v+r*y/(2*ny),lift+d) for x,y in cell]
                   for r,d in ((1.01,-.31),(.947,.26),(.852,.19),(.81,-1.76))]
            part.skin('Honeycomb',rings,smooth=False)


def intake(ch,parts):
    part=parts.start()
    surface=ch.sample('grille',0,FWD)
    mesh(part,surface,72,13,2.12,lambda u,v:.052<v<.95 and abs(u-.5)>.147)
    for side in (-1,1):
        blade=ch.sample('vane',side,FWD)
        strip(part,'Carbon',blade,[(.765,-.7),(.852,2.83),(.924,2.04),(.967,-2.84)],45)
        for k in (0,1):
            strip(part,'Black',lambda t,u,d:blade(.038+.91*k+u,t,d),[(-.008,-1),(-.006,2.24),(.006,2.24),(.008,-1)],11)
        for k in (.107,.843):
            screw(part.at(blade(k,.672,3.1),pitch=math.pi),3.67,'Titanium')
    parts.finish(part,'Nose / expanded mesh and deformable aero vanes')


def ducts(ch,parts,side,suffix):
    part=parts.start()
    outlet=ch.sample('exit',side,AFT)
    lower=ch.sample('surround',side,AFT)
    reflector=ch.sample('reflector',side,AFT)
    mesh(part,outlet,26,9,2.26,lambda u,v:.06<v<.938 and .034<u<.971)
    mesh(part,lower,25,10,2.44,lambda u,v:.057<v<.938 and .018<u<.984 and (v<.5 or u<.66))
    for v in (.094,.935):
        path(part,'Black',lambda t:outlet(.021+.968*t,v,2.43),1.53,31,6,AFT)
    for n in range(11):
        u=.057+.0886*n
        path(part,'Ruby',lambda t:reflector(u+.015*t,.047+.905*t,2.19),.99,7,5,AFT)
    for p in ((.095,.153),(.92,.135),(.093,.89)):
        screw(part.at(lower(*p,3.1)),2.83,'Titanium')
    parts.finish(part,'Rear / hot-air outlets and reflector '+suffix)
    part=parts.start()
    vent=ch.sample('shoulderVent',side)
    for i in range(1,9):
        strip(part,'Carbon',lambda t,x,h:vent(i/9+x+.01*t,.061+.878*t,h),
              [(-.017,-2),(-.011,3.67),(-.008,5.32),(.002,5.36),(.01,3.28),(.017,-2)],14)
    for v in (0,1):
        path(part,'Black',lambda t:vent(t,v,1.31),2.47,33,6,(side,0,0))
    parts.finish(part,'Rear shoulder / intake blades '+suffix)


def lamps(ch,parts,side,suffix):
    p=parts.start()
    bed=ch.sample('pod',side)
    lens=ch.sample('projector',side,(.075*side,.601,-.782))
    strip(p,'Titanium',lens,[(.912,-1.26),(.934,1.61),(.952,2.1),(.979,2.11),(.991,1.13),(1,-2.08)],84)
    for i in range(24):
        strip(p,'Alloy',lambda t,v,h:lens((i+.113+.76*t)/24,v,h),[(.924,1.47),(.938,2.24),(.951,2.32),(.973,1.36)],4)
    for i in range(7):
        vane=ch.sample('diode'+str(i),side)
        strip(p,'Titanium',vane,[(.728,-1),(.732,1.22),(.767,1.51),(.803,1.34),(.867,-.71)],13)
        # Same two-cell leading row and six three-cell rows as the DRLs.
        # Match each collar to its own reflector's curved local coordinates.
        for position in ((.378,.851) if i==0 else (.203,.477,.853)):
            def cup(t,r,h):
                return vane(position+.122*r*math.cos(TAU*t),.526+.238*r*math.sin(TAU*t),h)
            strip(p,'Black',cup,[(1.122,-.8),(1.125,2.4),(1.074,3.1),(.951,2.91),(.948,-.4)],20)
            strip(p,'Alloy',cup,[(.969,2.57),(.977,3.81),(.928,4.35),(.889,4.32),(.847,3.31),(.846,2.53)],24)
    for v in (.058,.932):
        path(p,'Carbon',lambda t:bed(.073+.859*t,v,2.68),1.14,45,6)
    duct=ch.sample('duct',side)
    slot=ch.sample('slot',side)
    mesh(p,duct,19,4,1.07)
    for k in range(1,11):
        strip(p,'Honeycomb',lambda t,u,h:slot(.051+.081*k+u,.12+.74*t,h),[(-.005,0),(-.003,1.3),(.003,1.4),(.006,0)],5)
    parts.finish(p,'Front / projector and twenty LED cups '+suffix)
    p=parts.start()
    lens=ch.sample('lens',side,AFT)
    strip(p,'Titanium',lens,[(.916,2.17),(.912,7.22),(.903,8.14),(.896,7.25),(.898,4.12)],86)
    strip(p,'Ruby',lens,[(.589,16.2),(.591,19.17),(.58,20.29),(.571,20.11),(.565,18.73),(.571,16.19)],86)
    for i in range(24):
        strip(p,'Ruby',lambda t,v,h:lens((i+.007+.047*t)/24,v,h),[(.595,14.6),(.609,17.2),(.83,17.65),(.852,13.41)],3)
        strip(p,'Lens',lambda t,v,h:lens((i+.22+.52*t)/24,v,h),[(.284,13.8),(.291,18.72),(.306,19.14),(.317,17.91),(.32,14.51)],4)
    parts.finish(p,'Rear / optical separator and reverse facets '+suffix)


def sides(ch,parts,side,suffix):
    p=parts.start()
    s=ch.sample('sill',side,(side,0,0))
    strip(p,'Carbon',lambda t,v,h:s(.011+.977*t,v,h),[(0,-4.3),(.019,1.1),(.11,3.32),(.131,3.1),(.147,.46),(.134,-4.12)],56)
    for which in ('frontLiner','rearLiner'):
        lining=ch.sample(which,side,(side,0,0))
        for v in (.02,.041):
            path(p,'Black',lambda t:lining(.007+t*.986,v,1.36),1.82,58,6,(side,0,0))
        for i in range(7):
            mount=lining(.038+.924*i/6,.023,1.27)
            screw(p.at(mount,yaw=side*math.pi/2),4.2,'Black')
    parts.finish(p,'Wheel wells / liner rivets and rocker trim '+suffix)
    p=parts.start()
    handle=ch.sample('handle',side,(side,0,0))
    glass=ch.sample('pane',side,(side,0,0))
    def outline(t,h):
        def softened(x):
            return math.copysign(abs(x)**.551,x)
        return handle(.5+.497*softened(math.cos(TAU*t)),.5+.494*softened(math.sin(TAU*t)),h)
    path(p,'Black',lambda t:outline(t,2.94),1.29,54,6,(side,0,0))
    for v in (.019,.975):
        path(p,'Black',lambda t:glass(.027+t*.947,v,2.62),1.63,38,6,(side,0,0))
    for k in (.103,.897):
        screw(p.at(handle(k,.214,4.07),yaw=side*math.pi/2),2.36,'Titanium')
    parts.finish(p,'Door / recessed latch and seals '+suffix)
    p=parts.start()
    frame=p.at((956*side,890,-428),yaw=side*.221)
    # Apply the aspect ratio in local mirror coordinates, before batching.
    # The black batch also owns liners, lamp buckets and the other mirror.
    rings=[[(r*math.cos(TAU*k/54),.448*r*math.sin(TAU*k/54),d) for k in range(54)]
           for r,d in ((100,-11),(102,-4),(101,1),(98,3),(96,2),(94,-3))]
    frame.skin('Black',rings,loop=True)
    p.at((925*side,862,-507),yaw=side*math.pi/2).turned('Carbon',[(27,-29),(29,-25),(28,-17),(25,-11),(22,-14),(22,-31)],36)
    parts.finish(p,'Door / mirror support '+suffix)


def diffuser(ch,parts,side,suffix):
    piece=parts.start()
    underside=ch.sample('ramp',0,(0,-1,0))
    for distance in (252,392,531):
        def fin(t,offset,depth):
            pt=underside(.5+side*(distance-38*(1-t)+offset)/1392,.218+.773*t,depth)
            pt.z+=23*t*t*ch.rear
            return pt
        # Carbon flange and countersunk retainers on the underside of each strake.
        strip(piece,'Carbon',fin,[(-11,-2),(-10,1.4),(-6,2.1),(-3,5.4),(3,5.4),(6,2.1),(10,1.4),(11,-2)],34)
        for t in (.13,.45,.78):
            screw(piece.at(fin(t,7.2,2.19),pitch=math.pi/2),2.22,'Titanium')
        def shoe(t):
            pt=fin(t,0,0)
            pt.y=67+18*t**6
            pt.z-=23*t*t*ch.rear
            return pt
        path(piece,'Titanium',lambda t:shoe(.72+.272*t),3.25,18,8,(1,0,0))
    parts.finish(piece,'Diffuser / three wear strips and fasteners '+suffix)


def engine(ch,parts):
    p=parts.start()
    shield=ch.sample('shield')
    glass=ch.sample('hatch')
    for v in (.019,.981):
        path(p,'Black',lambda t:glass(.007+.986*t,v,1.95),3.43,51,7)
        for k in (.136,.395,.65,.88):
            screw(p.at(shield(k,v,1.82),pitch=-math.pi/2),3.8,'Alloy')
    for i in range(5):
        v=.256+.113*i
        strip(p,'Titanium',lambda t,d,h:shield(.124+.752*t,v+d,h),[(.007,2.19),(.012,5.73),(.021,6.04),(.025,4.79),(.023,1.89)],35)
    parts.finish(p,'Engine glass / seals and heat shield')
    for side,suffix in ((-1,'L'),(1,'R')):
        p=parts.start()
        bank=ch.sample('casting',side)
        for v in (.062,.937):
            path(p,'Rosso',lambda t:bank(.057+t*.886,v,1.57),2.04,27)
            for k in (.105,.329,.684,.895):
                screw(p.at(bank(k,v,1.71),pitch=-1.324),5.63,'Alloy')
        for n in range(4):
            z=967+n*141
            y=937-n*31
            connector=p.at((side*319,y-57,z),pitch=-math.pi/2,roll=.17*side)
            connector.turned('Titanium',[(24,-22),(25,-17),(25,-11),(24,-9),(21,-9),(20,-23)],30)
            connector.at((19*side,0,9)).panel('Black',26,29,-18,4,5,2,5)
            p.trace('Black',[(side*337,y-42,z),(side*365,y-27,z-13),(side*383,y-10,z-9),(side*385,y-10,z+1)],2.31,7,(0,1,0))
        fill=p.at(bank(.741,.898,7),pitch=-1.288)
        fill.turned('Titanium',[(18,-8),(19,1),(18,3),(14,5),(13,-12)],37)
        fill.turned('Black',[(15,2),(16,4),(16,11),(15,13),(12.6,13.34)],30,solid=True)
        fill.at((0,0,13)).panel('Yellow',17,3,-1,1,1.3,.39,4)
        parts.finish(p,'F136 / inlet runner fittings '+suffix)
    for index,xyz in enumerate(ch.spec['tips']):
        p=parts.start()
        center=ch.fitted(Vector(xyz)*1000)
        exit=p.at(center)
        r=44 if index==1 else 48
        exit.turned('Titanium',[(r+1.8,-23),(r+1.91,-3),(r+1.42,1.72),(r+.61,2.44),(r-.42,2.12),(r-.91,-18)],70)
        exit.turned('Alloy',[(r-3.36,.17),(r-3.17,2.44),(r-3.68,3.72),(r-4.84,3.72),(r-5.34,2.42),(r-4.88,-3.43)],68)
        for n in range(28):
            notch=exit.at((0,0,0),roll=TAU*n/28).at((r-7.81,0,-6.32))
            notch.turned('Black',[(1.89,-2.11),(1.71,.43),(1.31,.54),(1.06,-1.17)],8)
        parts.finish(p,'Exhaust / double wall finisher '+str(index+1),center)


def build(ch,runtime,move=None,owner=None,paint=None):
    root=empty('F142Body',owner)
    if move:
        move(root)
    parts=Details(runtime,root,paint if paint is not None else palette(runtime,body=True),move)
    intake(ch,parts)
    for side,suffix in ((-1,'L'),(1,'R')):
        ducts(ch,parts,side,suffix)
        diffuser(ch,parts,side,suffix)
        lamps(ch,parts,side,suffix)
        sides(ch,parts,side,suffix)
    engine(ch,parts)
    return [root]+parts.emit('F142Body_')
