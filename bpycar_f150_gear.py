"""F150 workshop assembly. Dimensions below are visual fits in local mm."""
import math
import bpy
from mathutils import Vector
from bpycar_f150_parts import Part, Details, channel, point, path, strip
from bpycar_running_gear import (coatings, centre_hardware, upright, pickup_points,
                                  fastener, rod, joint)


def service(assembly):
    colors=coatings(channel)
    for key,material in colors.items():
        material.name='F150 / '+key
    parent=bpy.data.objects['Sprung mass']
    bpy.context.view_layer.update()
    for info in assembly.chassis.spec['hardware']:
        corner=info['corner']
        label=corner+' / '
        side=-1 if corner[1]=='L' else 1
        pivot=bpy.data.objects[label+'suspension']
        axle=bpy.data.objects[label+'axle']
        wheel=bpy.data.objects[label+'Removable wheel']
        nut=bpy.data.objects[label+'Centre nut']
        bell=bpy.data.objects[label+'Disc and bell']
        bucket=assembly.collection('19 Suspension / '+corner)
        def scope(owner):
            return Details(False,owner,colors,lambda obj:assembly.move(obj,bucket.name))
        pivot['Rotor diameter / mm']=round(info['rotor']*2000.,1)
        pivot['Rotor thickness / mm']=round(info['thickness']*1000.,1)
        pivot['Pistons']=int(info['pistons'])
        wheel['Bead radius / mm']=round(info['rim']*1000.,1)
        carrier=Part()
        upright(carrier,info,side)
        scope(pivot).finish(carrier,label+'Steering knuckle and hydraulic hose',(0,0,0))
        # The existing 66 mm boss and threaded pilot are interchangeable in
        # the authoring tool. Keep the Ferrari's original nut and centre badge.
        hoop,spindle=Part(),Part()
        centre_hardware(Part(),hoop,spindle,info,side,False)
        lock=Part()
        hub(hoop,lock,info,side)
        face=1000*info['plane']+85
        scope(wheel).finish(hoop,label+'Forged wheel boss and valve',(side*face,0,0))
        scope(nut).finish(lock,label+'Broached centre lock collar',(side*face,0,0))
        scope(bell).finish(spindle,label+'Helical spindle and drive dogs',(side*face,0,0))
        rotor=Part()
        shield=Part()
        brakes(rotor,shield,info,side)
        scope(bell).finish(rotor,label+'Carbon ceramic wear rings',(0,0,0))
        scope(pivot).finish(shield,label+'Bridge fittings and air guide')
        pickup_points((bucket,Part,colors,point),info,assembly,Part,colors,parent,pivot,side,bucket)
    floor(assembly,parent,colors)
    engine(assembly,parent,colors)


def hub(hoop,lock,info,side):
    face=info['plane']*1000+85
    rim=info['rim']*1000
    axis=lock.at((side*face,0,0),yaw=side*math.pi/2)
    axis.turned('Machined',[(23.71,1.44),(23.78,3.72),(23.42,4.14),(22.87,4.19),
                 (22.54,4.05),(22.33,3.34),(22.4,1.88)],84)
    axis.turned('Anodised',[(29.49,3.3),(29.61,3.67),(29.48,4.15),(29.06,4.26),
                 (28.74,4.21),(28.46,3.69),(28.68,3.31)],96)
    for i in range(12):
        tooth=axis.at((0,0,0),roll=i*math.pi/6)
        tooth.at((0,26.64,4.01)).panel('Lock stripe' if not i else 'Titanium',1.37 if not i else .63,
                                    2.43 if not i else 1.92,-.17,.21,.26,.095,2)
    center=hoop.at((side*face,0,0),yaw=side*math.pi/2)
    for j in range(10):
        head=center.at((0,0,0),roll=(j+.5)*math.tau/10).at((0,50,-11.96))
        head.turned('Titanium',[(4.09,-1.36),(4.11,-.15),(3.76,.32),(3.18,.29),(3,.04),(3,-.86)],22)
    for i in range(5):
        outer=center.at((0,0,0),roll=math.tau*i/5)
        for offset in (-1,1):
            witness=outer.at((offset*4.6,rim-12.2,-5.69),roll=-.11*offset)
            witness.panel('Machined',4.9,1.24,-.41,.41,.42,.175,3)
        ring=outer.at((0,0,-32),roll=.26)
        for j in range(2):
            key=ring.at((0,0,0),roll=.067*j).at((0,rim-19.1,0))
            key.panel('Titanium',12.56,4.59,-26.1,1.27,1.6,.59,4)
            key.at((0,-2.58,-14),pitch=math.pi/2).panel('Machined',7.78,11.9,-1,.21,.67,.18,3)


def brakes(rotor,shield,info,side):
    face=info['plane']*1000
    radius=info['rotor']*1000
    thickness=info['thickness']*1000
    ratio=radius/205
    axis=rotor.at((side*face,0,0),yaw=side*math.pi/2)
    for inset in (1.97,3.13):
        r=radius-inset
        axis.turned('Titanium' if inset<3 else 'Anodised',[(r+.22,-.05),(r+.19,.093),(r-.14,.106),(r-.19,-.2)],116)
    direction=1 if info['corner'][0]=='F' else -1
    for end in (-1,1):
        def xyz(x,y,z):
            return (side*(face+x),ratio*y,direction*(radius+ratio*z))
        screw=shield.at(xyz(31.9,end*91,-41.8),yaw=side*math.pi/2)
        screw.turned('Anodised',[(7.11,-5.18),(7.44,-.84),(7.02,1.24),(6.01,2.01),(4.22,1.84),(4.17,-3.36)],28)
        fastener(screw.at((0,0,1.35)),3.93)
        pin=xyz(-thickness-16,end*77,1.71)
        rod(shield,pin,xyz(14,end*77,1.71),4.12,'Titanium',14)
        rod(shield,xyz(15,end*77,1.71),xyz(18,end*77,1.71),5.72,'Fastener',6,False)
    for n in range(2):
        y=(2*n-1)*48
        line=[xyz(-thickness-10,y-14,-7),xyz(-thickness-20,y-10,1),xyz(-thickness-21,y+6,4),xyz(-thickness-11,y+11,0)]
        shield.trace('Machined',line,1.88,7)
    # A moulded cooling guide on the inboard side of the open quadrant.
    air=shield.at((side*(face-thickness-24),0,0),yaw=side*math.pi/2)
    angle=math.pi*.5*side*direction
    air.turned('Inner liner',[(radius-79,-4),(radius-76,-16),(radius-19,-43),(radius-14,-40),
              (radius-18,-33),(radius-72,-11),(radius-72,-6)],38,span=(angle-.42,angle+.42))
    for i in (-1,0,1):
        guide=air.at((0,0,0),roll=i*.326+angle)
        guide.at((radius-51,0,-23),yaw=.49).panel('Anodised',53,3,-9,4,1.26,.77,4)


def floor(assembly,parent,colors):
    parts=Details(False,parent,colors,lambda o:assembly.move(o,'18 Carbon floor and frame'))
    car=assembly.chassis.spec['car']
    wheelbase=car['base']*1000
    half=wheelbase*.5
    # The profile clears the rotating tyre envelopes and widens into dual sills.
    stations=[(-2184,231,104),(-2110,602,97),(-2025,699,94),(-1921,568,92),
         (-1800,458,87),(-1634,404,81),(-half,388,79),(-1150,426,80),(-962,544,78),
         (-843,712,76),(-693,805,75),(-273,828,74),(183,827,74),(561,822,74),(778,736,76),
         (892,562,76),(991,447,77),(1175,408,83),(half,397,87),(1554,401,93),
         (1702,455,98),(1816,518,107),(1891,674,114),(2073,686,129),(2172,611,148)]
    part=parts.start()
    def section(z,width,height):
        return [(width*a,height+h,z) for a,h in [(-1,8),(-.993,3),(-.974,.41),(-.888,0),(-.406,0),(-.31,.1),
           (-.26,2),(-.23,7.4),(-.16,8),(.16,8),(.23,7.4),(.26,2),(.31,.1),(.406,0),(.888,0),(.974,.41),
           (.993,3),(1,8),(1,29),(.976,37),(.9,39),(-.9,39),(-.976,37),(-1,29)]]
    part.skin('Undertray',[section(*s) for s in stations],caps=True)
    deck=part.at((0,77,0),pitch=math.pi/2)
    deck.panel('Inner liner',273,1523,-9,2.79,44,4,7)
    deck.panel('Undertray',261,1502,1.5,5.38,42,1.36,8)
    for side in (-1,1):
        structure=deck.at((side*457,0,0))
        structure.panel('Undertray',562,1417,-23,4.04,41,4.74,6)
        structure.surround('Anodised',553,1402,38,[(0,2.6),(.44,4.76),(1.73,5.76),(4.98,5.76),(5.81,4.4),(5.87,2.29)],6)
        for x in (-249,-14,247):
            for z in (-652,-471,-228,0,228,471,652):
                fastener(structure.at((x,z,4.25)),4.09)
        for k in range(2):
            skid=deck.at((side*(706-k*52),0,3.66))
            skid.panel('Kevlar',27,840,0,4.2,12.8,2,6)
            for station in (-380,-184,0,184,380):
                fastener(skid.at((0,station,4)),2.87)
        for k in (-1,1):
            pad=deck.at((side*630,655*k,4.53))
            pad.turned('Machined',[(42,-.2),(43.9,2.21),(43.4,4.19),(40.41,6.5),(36.94,6.74),(35,5.28),(34.9,-.61)],52)
            pad.turned('Rubber',[(36,-.25),(36,5.56),(34.72,6.34)],46,solid=True)
            for i in range(-1,2):
                pad.at((i*13,0,6.17)).panel('Inner liner',6.45,52,-.88,.96,2.8,.68,4)
    parts.finish(part,'Floor / monocoque, jacking pads and skid strips')
    for end in (-1,1):
        part=parts.start()
        under=part.at((0,89,half*end),pitch=math.pi/2)
        under.panel('Inner liner',711,744,-34,3.64,86,4.3,8)
        flange=under.at((0,-174*end,2.94))
        flange.panel('Casting',464,289,-23,4.1,33,3,6)
        flange.surround('Anodised',462,285,31,[(0,1.54),(.88,4.1),(2.94,5.13),(7.2,4.95),(8.4,3.6),(8.44,1)],7)
        for k in range(-5,6):
            flange.at((k*34,0,3.36)).panel('Titanium',5.7,247-27*(k/5)**4,-2.4,5.24,2.61,1.1,4)
        for side in (-1,1):
            for k in range(5):
                fastener(flange.at((side*208,111-55.5*k,4.11)),4.25)
            for j in range(5):
                young=under.at((side*170,(67+j*44)*end,4),roll=-side*end*.12)
                young.panel('Anodised',257,36,-7,.67,16,1.89,5)
                young.at((0,4*end,.56),pitch=.29*end).panel('Undertray',248,20,-2.1,4.3,8.32,1.79,5)
            for i in range(5):
                fastener(under.at((side*331,-266+133*i,3.49)),4.78)
            rod(part,(side*332,148,half*end-397),(side*322,158,half*end+341),34,'Anodised',24)
            rod(part,(side*322,158,half*end-244),(side*348,311,half*end+117),27,'Casting',20)
        parts.finish(part,('Front' if end<0 else 'Rear')+' / ducted service hatch')
    # A tunnel on each side rises into the original diffuser opening.
    for side in (-1,1):
        part=parts.start()
        end=assembly.chassis.sample('tunnel',side,(0,0,1))
        def duct(t,w,h=0):
            q=end(w,.943,22)
            p=Vector((side*(173+329*w),125,1730)).lerp(q,t)
            p.y-=61*math.sin(math.pi*t)
            p.y+=h
            return p
        part.skin('Undertray',[[duct(i/28,j/17) for j in range(18)] for i in range(29)],closed=False,flip=side<0)
        for split in (0,.41,.76,1):
            def fence(t,dx,h):
                p=duct(t,split)
                return (p.x+dx,p.y+(82.5-p.y)*h,p.z)
            strip(part,'Inner liner',fence,[(-4,.031),(-3,.86),(-1.7,.99),(1.7,.99),(3,.86),(4,.031)],30)
        parts.finish(part,'Ground effect tunnel '+('L' if side<0 else 'R'))


def engine(assembly,parent,colors):
    parts=Details(False,parent,colors,lambda o:assembly.move(o,'20 V12 and hybrid'))
    block=parts.start()
    spine=block.at((0,359,1055))
    spine.turned('Casting',[(127,-371),(142,-347),(155,-336),(162,-85),(159,178),(150,219),(143,306)],58,solid=True)
    for side in (-1,1):
        bank=spine.at((side*137,167,-20),roll=-side*.61)
        bank.panel('Casting',193,294,-306,335,37,14,7)
        bank.at((0,153,0),pitch=-math.pi/2).panel('Damping',188,606,-18,56,30,8,6)
        for n in range(6):
            liner=bank.at((0,138,-245+93*n),pitch=-math.pi/2)
            liner.turned('Anodised',[(48,-41),(47,46),(41,65),(29,71)],36,solid=True)
            liner.turned('Machined',[(31,61),(31,75),(30,84),(27,85),(25,83),(23,62)],32)
            a=Vector((side*(256+14*math.sin(n)),524,812+91*n))
            b=Vector((side*387,446,856+77*n))
            c=Vector((side*(352+7*n),317+6*n,1334+19*n))
            points=[a.lerp(b,j/10).lerp(b.lerp(c,j/10),j/10) for j in range(11)]
            block.trace('Titanium',points,20.2,14,(0,1,0))
        rod(block,(side*362,342,1379),(side*343,307,1621),48,'Titanium',32)
        rod(block,(side*337,290,1609),(side*553,259,1931),59,'Titanium',32)
    parts.finish(block,'F140 / cylinder banks and six into one headers')
    drive=parts.start()
    half=assembly.chassis.spec['car']['base']*500
    center=drive.at((0,365,half))
    center.turned('Casting',[(138,-102),(152,12),(146,94),(118,184),(132,218),(104,316),(89,351)],56,solid=True)
    for k in range(8):
        z=28+34*k
        r=157-4.68*k
        center.turned('Anodised',[(r-11,z),(r,z+1.1),(r+.8,z+3.4),(r,z+5.6),(r-12,z+8.1)],48)
    for side in (-1,1):
        link=center.at((0,0,27),yaw=side*math.pi/2)
        link.turned('Casting',[(127,0),(121,55),(96,83),(91,104),(81,123),(70,132),(63,145),(46,153)],56,solid=True)
        for k in range(10):
            fastener(link.at((0,0,0),roll=k*math.tau/10).at((0,74,125)),5.33)
    motor=center.at((0,36,357))
    motor.turned('Anodised',[(79,-23),(106,-18),(119,-8),(117,114),(115,128),(98,144),(66,161)],64,solid=True)
    for n in range(28):
        motor.at((0,0,0),roll=n*math.tau/28).at((0,115,49)).panel('Casting',6.5,12,-48,71,3,1.9,4)
    for k in (-1,1):
        cable=[(k*36,444,half+466),(k*126,509,half+451),(k*226,544,half+347),(k*273,562,half+88),
                (k*301,546,half-172),(k*301,479,half-396),(k*265,356,half-614)]
        drive.trace('Lock stripe',cable,10.8,12,(0,1,0))
        rod(drive,cable[0],cable[1],14.4,'Anodised',16)
    parts.finish(drive,'HY-KERS / electric motor and transaxle')
    outlet=parts.start()
    for tip in assembly.chassis.spec['tips']:
        mouth=assembly.chassis.fitted(Vector(tip)*1000)
        side=1 if mouth.x>0 else -1
        path=[mouth+Vector((0,0,-25)),mouth+Vector((0,0,-108)),mouth+Vector((-side*46,14,-242)),
              Vector((side*612,277,2007)),Vector((side*526,259,1912))]
        outlet.trace('Titanium',path,45.49,26,(0,1,0))
        rod(outlet,path[1],path[2],47.4,'Casting',30)
    parts.finish(outlet,'Exhaust / quad collector pipes')

