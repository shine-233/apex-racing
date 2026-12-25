"""Physical dashboard, fixed bucket seats and pedals for the combined scene."""
import math
import bpy
from mathutils import Vector
from bpycar import drive
from bpycar_f150_parts import Part, Details, point, screw, path, strip


def build(assembly,colors):
    make=lambda obj:assembly.move(obj,'17 Cockpit / cabin and pedals')
    dashboard=Details(False,bpy.data.objects['Driver / eye point'],colors,make)
    tub=Details(False,bpy.data.objects['Sprung mass'],colors,make)
    ch=assembly.chassis
    dash=dashboard.start()
    # The profile drops around the cluster and rises again across the passenger.
    def top(t,v,rise=0):
        x=-367+t*1364
        cap=math.exp(-((x+4)/201)**4)
        y=-173+115*cap+46*(1-cap)*math.sin(math.pi*v)-24*abs(2*t-1)**4
        y-=(1-v)**2*(89*cap+31)
        z=-1054+v*(470-34*cap+88*math.sin(t*math.pi))
        return x,y+rise,z
    dash.skin('Alcantara',[[top(i/82,j/24) for i in range(83)] for j in range(25)],closed=False,flip=True)
    dash.seam(lambda t:top(.49+t*.492,.924,.41),112,color='Rosso',normal=(0,1,0),radius=.57)
    def face(t,v):
        x,y,z=top(t,1)
        reach=math.exp(-(x/203)**4)
        return x,y-v*(192+75*reach),z-(44-18*reach)*v-44*reach
    dash.skin('Carbon',[[face(i/82,j/13) for i in range(83)] for j in range(14)],closed=False,flip=True)
    dash.at((0,-177,-651)).panel('Black',373,202,-67,23,39,15,8)
    dash.at((0,-288,-604)).panel('Carbon',438,85,-71,20,28,11,6)
    dash.at((0,-233,-549),pitch=-.083).turned('Black',[(61,-72),(68,-34),(68,-13),(66,13),(63,21),(61,30)],56,solid=True)
    for side in (-1,1):
        pod=dash.at((side*241,-157,-539),yaw=-side*.21)
        pod.turned('Black',[(42,-151),(44,-130),(49,-105),(49,-40),(47,-27)],44,solid=True)
        anchor=pod.at((0,-51,-49))
        anchor.panel('Alcantara',116,91,-56,22,24,12,6)
    passenger=dash.at((701,-268,-511),yaw=-.145)
    passenger.panel('Alcantara',540,141,-104,12,34,13,7)
    passenger.at((21,-26,9)).panel('Black',469,94,-9,9,16,6,6)
    passenger.at((21,-26,15)).panel('Alcantara',464,91,-8,7,14,5,6)
    passenger.at((12,8,21)).panel('Titanium',73,7,-3,5,3,1.4,6)
    for i in range(2):
        passenger.seam(lambda t:(-186+t*412,-55+i*4,22.6),71,radius=.57,color='Rosso')
    right=passenger.at((207,113,-29),yaw=-.16)
    right.turned('Carbon',[(39,-81),(46,-21),(45,13),(41,22),(37,23),(33,21),(33,13),(36,-62)],52)
    right.turned('Black',[(35,3),(34,11),(33,13)],44,solid=True)
    right.turned('Titanium',[(39,18),(40,22),(38,25),(37,25),(35,23),(35,18)],55)
    for j in range(-3,4):
        right.at((0,j*8,16.7),pitch=.23).panel('Titanium',2*math.sqrt(33**2-(j*8)**2),2.4,-5,4,1.11,.67,4)
    for station in (.18,.765):
        chassis=top(station,.27)
        air=dash.at(chassis,pitch=-math.pi/2)
        air.panel('Black',255,54,-16,4,14,3,6)
        air.surround('Carbon',257,55,15,[(0,0),(.3,4.4),(2.67,6.3),(5,4.57),(5,-6)],6)
        for n in range(-12,13):
            air.at((n*9.54,0,5),yaw=.23).panel('Carbon',2,36,-9,2,.8,.76,3)
    dashboard.finish(dash,'Dashboard / cowl, vents and glovebox')
    tunnel=tub.start()
    stations=[(-685,501,113),(-565,558,112),(-442,595,106),(-321,558,91),(-253,507,83),
              (-153,443,79),(-66,398,74),(17,369,74),(218,384,73),(319,396,81),(499,441,94)]
    def section(z,h,r):
        return [(r*x,y,z) for x,y in [(-1.04,187),(1.04,187),(1,h-41),(.977,h-17),(.912,h-8),(.783,h-2),
                        (.627,h),(0,h),(-.627,h),(-.783,h-2),(-.912,h-8),(-.977,h-17),(-1,h-41)]]
    tunnel.skin('Carbon',[section(*s) for s in stations],caps=True)
    for side in (-1,1):
        for u in (.856,.915):
            tunnel.trace('Titanium' if u<.9 else 'Black',[(side*u*w,h-4,z) for z,h,w in stations],1.71 if u<.9 else 2.87,7,(0,1,0))
    boot=tunnel.at((0,391,131),pitch=-math.pi/2)
    boot.panel('Alcantara',137,288,-27,13,18,8.7,8)
    for s in (-1,1):
        boot.seam(lambda t:(s*54,-123+t*246,13.22),43,color='Rosso',radius=.66)
    for i in (-1,1):
        plate=tunnel.at((i*35,435,-116),pitch=-.992)
        plate.surround('Titanium',53,63,10,[(0,-8),(0,1),(2,4),(4.2,4.2),(5,3),(5.2,-7)],6)
        plate.panel('Black',41,51,-9,4.1,7.8,3.1,5)
        for k in (-1,1):
            plate.at((0,k*12,4.1),pitch=k*.148).panel('Carbon',39,21,-4,5,6,2,5)
        plate.at((0,12,9.32)).panel('Alloy',17,1.12,-.51,1.1,.47,.25,3)
    tub.finish(tunnel,'Monocoque / bridge support and centre tunnel')
    for side,suffix in ((-1,'L'),(1,'R')):
        cover=tub.start()
        seat=ch.sample('seat',side,(0,0,-1))
        base=ch.sample('base',side)
        for hand in (-1,1):
            for offset in (.39,.413):
                def stitch(t):
                    u=(offset-.325)/.147
                    return seat(.5+hand*offset,.096+.57*t,13.46+41*math.sin(math.pi*u)*math.sin(math.pi*t))
                cover.seam(stitch,81,color='Rosso',radius=.69,normal=(0,0,-1))
            cover.seam(lambda t:base(.5+hand*.432,.066+t*.846,.48),62,color='Black',normal=(0,1,0))
            rail=cover.at((side*326+hand*137,213,-68),pitch=-math.pi/2)
            rail.panel('Carbon',38,392,-19,22,13,5,5)
            for z in (-167,158):
                screw(rail.at((0,z,22.2)),6.83,'Titanium')
            tab=cover.at((side*326+hand*88,786,205),pitch=.289,roll=.112*hand)
            tab.surround('Carbon',91,31,14,[(0,-9),(.32,1.39),(2.88,3.71),(6.44,4.21),(8,1.16),(8.4,-14)],6)
        tub.finish(cover,'Fixed bucket / bolsters and shoulder ports '+suffix)
        door=tub.start()
        inner=ch.sample('inner',side,(-side,0,0))
        for v in (.821,.832):
            door.seam(lambda t:inner(.126+.746*t,v,1.09),154,color='Rosso',normal=(-side,0,0))
        for u in (.283,.721):
            block=door.at(inner(u,.594,13),yaw=-side*math.pi/2)
            block.turned('Carbon',[(28,-31),(31,4),(29,11),(26,16),(19,16),(16,7),(16,-17)],42)
            screw(block.at((0,0,16)),3.83)
        speaker=door.at(inner(.147,.366,11),yaw=-side*math.pi/2)
        speaker.turned('Black',[(67,-43),(71,-11),(72,6),(68,13),(64,14)],64,solid=True)
        speaker.turned('Titanium',[(68,12),(67,14),(65,16.1),(62,16.5),(60,15),(61,12)],64)
        for i in range(-8,9):
            for j in range(-9,10):
                a,b=i*6.6+(j%2)*3.3,j*5.78
                if a*a+b*b>58**2:
                    continue
                speaker.at((a,b,14)).turned('Honeycomb',[(3.49,-.24),(3.24,.99),(2.77,1.1),(2.52,-.1)],6,smooth=False)
        tub.finish(door,'Door / speaker and pull mounts '+suffix)
    pedal_box(assembly,tub)


def pedal_box(assembly,parts):
    base=parts.start()
    base.at((-318,206,-538),pitch=-math.pi/2).panel('Black',531,489,-21,2.36,24,5.52,6)
    bar=base.at((-334,447,-735),yaw=math.pi/2)
    bar.turned('Titanium',[(10,-178),(11,-169),(11,201),(9,217)],28,solid=True)
    for x in (-418,-294,-251,-149):
        base.at((x,447,-735)).panel('Carbon',17,82,-127,21,7,4,6)
    for name,x,w,h,pitch in (('Dead pedal',-519,82,169,-.433),('Brake pedal',-357,109,81,-.311),('Accelerator',-201,59,148,-.356)):
        part=parts.start()
        hinge=(x,447,-735)
        center=(x,314,-674)
        p=part.at(center,pitch=pitch)
        p.panel('Black',w+5,h+6,-18,2,14,3.4,6)
        p.panel('Alloy',w,h,0,6.19,12,2.31,6)
        for i in range(-(int(w/32)),int(w/32)+1):
            for j in range(-(int(h/37)),int(h/37)+1):
                pad=p.at((i*13.41,j*15.68,6.18))
                pad.turned('Titanium',[(5.68,-2),(5.74,.34),(5.1,.98),(4.16,1.21),(3.92,-1.01)],16)
                pad.turned('Black',[(4.26,-1),(4.06,2.33),(3.56,2.49)],14,solid=True)
        if name!='Dead pedal':
            arm=part.at(hinge,pitch=-.395)
            arm.at((0,-74,-6)).panel('Titanium',24,167,-14,9,6,3,5)
            arm.at((0,0,0),yaw=math.pi/2).turned('Carbon',[(17,-16),(18,-12),(18,12),(17,16),(11.1,16),(11.1,-16)],32)
        holder=parts.finish(part,name,hinge)
        if name!='Dead pedal':
            drive(holder,'rotation_euler',0,assembly.rig,name,'value*.206' if name=='Accelerator' else 'value*.145')
    parts.finish(base,'Pedals / overhead shaft and footwell')

