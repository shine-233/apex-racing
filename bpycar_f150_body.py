"""LaFerrari aerodynamic fitments and optical units on the source control nets."""
import math
from mathutils import Vector
from bpycar_f150_parts import Details, empty, palette, path, strip, screw

TAU=math.tau
FWD=(0,0,-1)
AFT=(0,0,1)


def lattice(part, sample, width, height, pitch, lift, limits, keep=None):
    """A hexagonal screen conforming to the mouth, including the folded return."""
    x0,x1,y0,y1=limits
    radius=pitch/math.sqrt(3)
    nx,ny=int(width*(x1-x0)/pitch),int(height*(y1-y0)/(radius*1.5))
    for row in range(ny):
        v=y0+(y1-y0)*(row+.5)/ny
        for col in range(nx-(row%2)):
            u=x0+(x1-x0)*(col+.5+.5*(row%2))/nx
            if keep and not keep(u,v):
                continue
            rx=(x1-x0)/(nx*math.sqrt(3))
            ry=(y1-y0)/(ny*1.5)
            corners=[(rx*math.sin(TAU*k/6),ry*math.cos(TAU*k/6)) for k in range(6)]
            rings=[[sample(u+a*r,v+b*r,lift+d) for a,b in corners]
                   for r,d in ((1.001,-.18),(.926,.22),(.863,-.09),(.861,-1.78))]
            part.skin('Honeycomb',rings,smooth=False)


def nose(ch,parts):
    unit=parts.start()
    base=ch.sample('bonnet')
    lip=ch.sample('vane')
    # The throat between the original bonnet and the raised blade rolls inward.
    def intake(t,v,h=0):
        top=lip(t,0)
        lower=base(t,.235)
        return lower.lerp(top,v)+Vector((0,0,-h))
    strip(unit,'Carbon',intake,[(.85,-2),(.885,1.46),(.962,2.12),(1,1.4),(1,-1.32)],61)
    strip(unit,'Titanium',intake,[(.067,-1),(.076,1.6),(.137,1.6),(.163,-.68)],55)
    for k in range(19):
        u=.046+.908*k/18
        strip(unit,'Honeycomb',lambda t,du,d:intake(u+du+.007*(2*u-1)*t,.11+.79*t,d),
              [(-.004,0),(-.002,1.34),(.001,1.6),(.004,.81),(.004,-.49)],5)
    for side in (0,1):
        path(unit,'Carbon',lambda t:lip(side,.026+t*.969,.17),1.19,51)
        path(unit,'Black',lambda t:base(.003+.994*side,.03+t*.084,1.2),1.33,8)
    parts.finish(unit,'Bonnet / pressure outlet')
    unit=parts.start()
    bridge=ch.sample('snorkel')
    path(unit,'Carbon',lambda t:bridge(t,.017,1.44),2.33,43)
    for side in (0,1):
        path(unit,'Black',lambda t:bridge(.016+.968*side,.049+.91*t,.88),1.36,36)
    parts.finish(unit,'Roof / crown seal')


def enamel(ch,parts,side):
    # The raised silhouette follows the same outline as the centre-lock casting.
    patch=ch.sample('shield',side,(side,0,0)) if side else ch.sample('badge')
    part=parts.start()
    horse=[(-9,12),(-7,16),(-7,18),(-5,16),(-3,18),(-3,16),(1,14),(-1,14),(2,11),(0,11),
           (1,8),(1,5),(6,0),(9,0),(12,5),(14,6),(12,2),(13,0),(15,-1),(13,-3),(10,-2),(8,-3),
           (8,-6),(5,-9),(9,-11),(7,-16),(4,-16),(6,-12),(2,-10),(1,-8),(-1,-11),(2,-15),(1,-18),
           (-3,-18),(-1,-16),(-4,-11),(-2,-6),(0,-4),(-4,1),(-6,0),(-10,3),(-13,0),(-15,1),(-11,6),
           (-6,4),(-6,6),(-10,8),(-13,6),(-15,7),(-11,11),(-5,9),(-4,12),(-6,12),(-9,10),(-11,11)]
    if side:
        for n,color in enumerate(('Green','White','Red')):
            strip(part,color,lambda u,v,h:patch(.051+.898*u,v,h),[(.775+n*.06,.91),(.834+n*.06,.91)],23,loop=False)
        for edge in (0,1):
            path(part,'Ink',lambda t:patch(.043+.914*edge,.17+t*.775,.68),.53,19,5,(side,0,0))
        # Condensed S and F under the emblem.
        for sequence in [[(.44,.189),(.355,.189),(.343,.163),(.426,.144),(.42,.119),(.339,.119)],
                         [(.556,.118),(.556,.193),(.639,.193)],[(.556,.158),(.612,.158)]]:
            part.trace('Ink',[patch(x if side>0 else 1-x,y,1.09) for x,y in sequence],.86,5,(side,0,0))
    else:
        for n,color in enumerate(('Green','White','Red')):
            strip(part,color,lambda u,v,h:patch(.065+.87*u,v,h),[(.082+n*.047,.6),(.128+n*.047,.6)],8,loop=False)
    def flat(x,y,h):
        if side:
            return patch(.5+side*x*.018,.496+y*.0147,h)
        return patch(.5+x*.021,.578+y*.017,h)
    part.skin('Ink',[[flat(x*m,y*m,z) for x,y in reversed(horse)] for m,z in ((1,.25),(1,1.51),(.982,1.7))],caps=True)
    parts.finish(part,'Nose / enamel' if not side else 'Scuderia shield '+('L' if side<0 else 'R'))


def ducts(ch,side,parts,suffix):
    outward=(side,0,0)
    front=ch.sample('intake',side,FWD)
    part=parts.start()
    lattice(part,front,745,215,23.6,2.53,(.039,.962,.072,.91),lambda u,v: u<.638 or u>.845-.084*v)
    # Fastener heads lie on the brace beside the blade, beyond the screen.
    for u,v in ((.058,.12),(.059,.869),(.939,.112),(.944,.877)):
        screw(part.at(front(u,v,3.4),pitch=math.pi),3.15)
    for i in (.136,.289,.442,.594,.91):
        strip(part,'Black',lambda t,du,h:front(i+du,.051+.881*t,h),
             [(-.003,1),(-.003,4.14),(-.002,5.16),(.002,5.16),(.003,4.14),(.003,1)],19)
    path(part,'Carbon',lambda u:front(.054+.878*u,.936,4.52),2.02,58,7,FWD)
    parts.finish(part,'Cooling / front honeycomb '+suffix)
    scoop=ch.sample('edge',side,outward)
    air=ch.sample('air',side,outward)
    part=parts.start()
    # Keep the rear pinch clear of the edge of the scoop where the loft tapers.
    lattice(part,air,397,156,16.9,2.51,(.039,.879,.095,.896),lambda u,v: u<.734 or .15<v<.83)
    for station in (.267,.514,.75):
        def blade(t,v,h):
            return air(.047+.889*t,station+.041*(1-t)+v,h)
        strip(part,'Carbon',blade,[(-.017,.3),(-.016,5.1),(-.011,6.4),(.009,6.8),(.017,4.2),(.018,.3)],39)
    path(part,'Carbon',lambda t:air(t,.046,2.55),2.24,54,7,outward)
    path(part,'Carbon',lambda t:air(.009,t,1.88),2.07,32,7,outward)
    strip(part,'Black',lambda t,w,h:scoop(.066+.586*t,w,h),[(0,-5.5),(.003,1.4),(.009,1.2),(.017,-1.3)],66)
    parts.finish(part,'Cooling / side intake '+suffix)
    part=parts.start()
    latch=ch.sample('release',side,outward)
    # The new flush release uses polar coordinates on the door.
    path(part,'Titanium',lambda t:latch(t,.904,1.26),.61,72,6,outward)
    for v in (.27,.53,.79):
        path(part,'Black',lambda t:latch(.48+.04*t,v,1.02),.51,11,6,outward)
    glass=ch.sample('sideglass',side,outward)
    path(part,'Black',lambda t:glass(.048+.902*t,.934,2.24),1.84,56,6,outward)
    sill=ch.sample('sillBlade',side,outward)
    strip(part,'Carbon',sill,[(0,-2),(.016,2.42),(.081,3.19),(.126,1.34),(.136,-1.65)],61)
    for u in (.081,.268,.458,.65,.859):
        screw(part.at(sill(u,.19,1.16),yaw=side*math.pi/2),2.45,'Titanium')
    parts.finish(part,'Door / recessed latch and seals '+suffix)
    part=parts.start()
    arm=ch.sample('arm',side)
    path(part,'Carbon',lambda t:arm(.034+.929*t,.327,-.74),2.78,27,8)
    path(part,'Titanium',lambda t:arm(.108+.713*t,.689,1.44),.81,27,5)
    for x in (.076,.842):
        screw(part.at(arm(x,.5,2.71),pitch=-math.pi/2),3.12)
    parts.finish(part,'Door / mirror support '+suffix)
    part=parts.start()
    screen=ch.sample('shoulder',side)
    lattice(part,screen,711,159,19,2.04,(.034,.968,.055,.949))
    for rib in range(3):
        blade=ch.sample('louvre'+str(rib),side)
        strip(part,'Carbon',blade,[(.025,-1.6),(.075,2.61),(.149,3.13),(.177,1.13),(.19,-1.25)],31)
        for u in (.064,.936):
            screw(part.at(blade(u,.452,1.41),pitch=-math.pi/2),2.18,'Titanium')
    for v in (.051,.947):
        path(part,'Black',lambda t:ch.sample('buttress',side)(t,v,1.17),1.75,45,7)
    parts.finish(part,'Cooling / rear shoulder '+suffix)


def headlights(ch,side,parts,suffix):
    part=parts.start()
    head=ch.sample('head',side)
    optics=ch.sample('projector',side)
    for edge in (0,1):
        path(part,'Black',lambda t:head(.021+.959*t,.058+.88*edge,6.6),1.68,73,7)
    # Bevelled nested baffles sit behind the optical cover. Dark cut-outs allow
    # the original light guides to change intensity at runtime.
    for material,profile in [('Titanium',[(1.017,-.7),(1.025,2.11),(1.011,3.95),(.992,4.1),(.976,1.6)]),
                             ('Black',[(.958,2.41),(.965,6.48),(.93,7.12),(.882,5.9),(.874,2.03)]),
                             ('Lens',[(.878,3.87),(.879,6.44),(.868,6.98),(.84,6.12),(.837,4.34)])]:
        part.skin(material,[[optics(i/84,r,h) for i in range(84)] for r,h in profile],loop=True)
    for i in range(24):
        strip(part,'Titanium',lambda u,r,h:optics((i+.21+.58*u)/24,r,h),
              [(.925,5.87),(.95,7.08),(.976,5.46)],3)
    for diode in range(11):
        u=.276+.062*diode
        def cell(t,r,h):
            a=t*TAU
            return head(u+.0185+.021*r*math.cos(a),.667+.089*r*math.sin(a),h)
        part.skin('Titanium',[[cell(k/20,r,h) for k in range(20)] for r,h in ((1.14,9),(1.116,15.4),
             (1.07,17.4),(.986,17.8),(.932,16.1),(.93,10.2))],loop=True)
        # Refractor above the inward edge of each LED cup.
        for q in (.21,.26,.31):
            strip(part,'Lens',lambda t,d,h:head(u+.004+.024*t,q+d,h),
                  [(-.019,6.2),(-.007,10.6),(.013,9.4),(.023,5.1)],4)
    parts.finish(part,'Optics / projector and eleven LED cups '+suffix)


def rear(ch,side,parts,suffix):
    part=parts.start()
    screen=ch.sample('grille',side,AFT)
    lattice(part,screen,815,205,22.3,2.68,(.117,.971,.054,.941),lambda u,v:u<.833 or v<.487)
    for u in (.155,.387,.63,.817):
        for v in (.078,.893):
            screw(part.at(screen(u,v,2.88)),2.7)
    parts.finish(part,'Cooling / rear screen '+suffix)
    part=parts.start()
    tunnel=ch.sample('tunnel',side,AFT)
    for station in (.365,.727):
        # The fences shorten into the pressure recovery region at the top.
        def fin(t,w,h):
            return tunnel(station+.051*t+w,.179+t*.766,7+h*(1-.48*t*t))
        strip(part,'Carbon',fin,[(-.011,-3),(-.009,35),(-.006,41),(.005,42),(.009,35),(.011,-3)],25)
        path(part,'Titanium',lambda t:fin(t,0,42),1.19,24,6,AFT)
    for u in (.02,.98):
        path(part,'Black',lambda t:tunnel(u,.062+.898*t,56),1.45,24,7,AFT)
    ruby=ch.sample('diffuser',side,AFT)
    for n in range(18):
        u=.428+.224*n/18
        strip(part,'Ruby',lambda t,r,h:ruby(u+.009*t,.753+r,h),[(-.024,73),(-.008,78.6),(.011,78.3),(.024,73)],3)
    parts.finish(part,'Floor / diffuser fences and marker '+suffix)
    part=parts.start()
    light=ch.sample('ring',side,AFT)
    rings=[('Black',[(1.063,-1),(1.077,2.7),(1.068,5.6),(1.05,6.7),(1.022,4.8),(1.02,1)]),
           ('Titanium',[(1.023,8.8),(1.019,13.4),(1.01,14.5),(1.001,13.8),(.997,8.8)]),
           ('Ruby',[(.727,22),(.719,26.9),(.69,27.2),(.679,24.1),(.68,22)]),
           ('Lens',[(.308,33),(.31,37.9),(.3,39.2),(.289,39.1),(.28,35.3)])]
    for finish,profile in rings:
        part.skin(finish,[[light(i/96,r,h) for i in range(96)] for r,h in profile],loop=True)
    for k in range(36):
        def facet(t,r,z):
            return light((k+.137+.712*t)/36,r,z)
        strip(part,'Ruby',facet,[(.617,24.7),(.629,29.4),(.671,29.8),(.698,24.5)],3,smooth=False)
        strip(part,'Lens',facet,[(.329,36),(.337,38.3),(.371,37.5),(.379,34.3)],3,smooth=False)
    # Clear centre Fresnel discs remain a separate insert within the ruby cover.
    for n in range(1,6):
        r=.049*n
        strip(part,'Lens',light,[(r-.012,37.4),(r-.006,39.48),(r+.008,38.7),(r+.01,36.5)],48)
    parts.finish(part,'Optics / stop-lamp Fresnel inserts '+suffix)


def bay(ch,side,parts,suffix):
    part=parts.start()
    bed=ch.sample('bay',side)
    cover=ch.sample('plenum',side)
    for edge in (.022,.972):
        path(part,'Black',lambda t:cover(.021+.962*t,edge,1.53),1.27,48,6)
    for j in range(6):
        pipe=ch.sample('pipe'+str(j),side)
        # Build the clamps in the local normal plane of each curved runner.
        for v in (.209,.384):
            center=pipe(v,0)
            along=(pipe(v+.005,0)-pipe(v-.005,0)).normalized()
            x=Vector((0,1,0)).cross(along).normalized()
            y=along.cross(x)
            def collar(t,r,z):
                return center+along*z+r*(math.cos(t*TAU)*x+math.sin(t*TAU)*y)
            strip(part,'Titanium',collar,[(24.32,-3),(25.4,-2.75),(25.59,2.62),(24.39,3.07)],30)
            screw(part.at(center+25*y,pitch=-math.pi/2),2.47,'Alloy')
        u=.05+.838*(.061+.878*(j+.5)/6)
        path(part,'Black',lambda t:bed(u+.02263*math.sin(math.pi*t),.729+.203*t,18+16*math.sin(math.pi*t)),1.88,16,7)
        for v in (.091,.908):
            screw(part.at(cover((j+.5)/6,v,5.96),pitch=-math.pi/2),2.87,'Titanium')
    path(part,'Black',lambda t:bed(.082+.778*t,.932,15.44),2.11,44,8)
    for j in range(4):
        mount=bed(.15+.202*j,.862,19)
        part.at(mount).turned('Alloy',[(12,-3),(13,-2.6),(13,2.6),(12,2.9),(11.8,2.7),(11.8,-2.78)],24)
    parts.finish(part,'V12 / clamps, ignition leads and fasteners '+suffix)


def tail_hardware(ch,parts):
    part=parts.start()
    rain=ch.sample('rainLamp',0,AFT)
    for j in range(5):
        for i in range(3):
            holder=part.at(rain(.215+.284*i,.127+.187*j,4.82))
            holder.turned('Black',[(13.1,-4),(12.8,.16),(11.8,2.06),(10.7,2.45),(9.36,1.04),(9.4,-3.15)],24)
            holder.turned('Ruby',[(10.16,1.7),(10,4.19),(9.4,4.6),(8.7,4.14),(8.43,.74)],24)
    parts.finish(part,'Optics / fifteen rain-light bezels')
    for n,tip in enumerate(ch.spec['tips']):
        part=parts.start()
        mouth=part.at(ch.fitted(Vector(tip)*1000))
        mouth.turned('Titanium',[(54.46,-11),(54.75,-2.7),(54.3,1.62),(53.48,2.76),(52.99,2.57),(52.33,-9.89)],84)
        mouth.turned('Alloy',[(47.39,2.8),(47.54,4.41),(47.19,5.9),(46.44,5.9),(46.16,5.18),(46.74,2.71)],84)
        for i in range(18):
            notch=mouth.at((0,0,0),roll=TAU*i/18).at((49,0,4.82))
            notch.turned('Titanium',[(2.38,-1.62),(2.23,.94),(1.85,1.39),(1.53,.81),(1.5,.09)],10)
        parts.finish(part,'Exhaust / rolled lip '+str(n+1))


def build(ch,runtime,move=None,owner=None,paint=None):
    root=empty('F150Body',owner)
    if move:
        move(root)
    parts=Details(runtime,root,paint if paint is not None else palette(runtime,body=True),move)
    nose(ch,parts)
    enamel(ch,parts,0)
    for side,suffix in ((-1,'L'),(1,'R')):
        enamel(ch,parts,side)
        ducts(ch,side,parts,suffix)
        headlights(ch,side,parts,suffix)
        rear(ch,side,parts,suffix)
        bay(ch,side,parts,suffix)
    tail_hardware(ch,parts)
    return [root]+parts.emit('F150 / ')

