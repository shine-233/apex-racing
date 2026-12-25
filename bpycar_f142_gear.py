"""F142 workshop assembly. Dimensions below are visual fits in local mm."""
import math
import bpy
from mathutils import Vector
from bpycar_f142_parts import Part, Details, channel, point, path, strip
from bpycar_running_gear import (coatings, upright, pickup_points,
                                  fastener, rod, joint)


def service(assembly):
    colors=coatings(channel)
    for key,material in colors.items():
        material.name='F142 / '+key
    parent=bpy.data.objects['Sprung mass']
    bpy.context.view_layer.update()
    for info in assembly.chassis.spec['hardware']:
        corner=info['corner']
        label=corner+' / '
        side=-1 if corner[1]=='L' else 1
        pivot=bpy.data.objects[label+'suspension']
        axle=bpy.data.objects[label+'axle']
        wheel=bpy.data.objects[label+'Removable wheel']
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
        # Road car with five independent M14 wheel bolts on a 114.3 mm PCD.
        face=info['plane']*1000+85
        wheel['Bolt circle / mm']=114.3
        hoop,spindle=Part(),Part()
        centre=hoop.at((side*face,0,0),yaw=side*math.pi/2)
        centre.turned('Machined',[(76,-48.7),(78,-46),(77,-41),(71,-39),(43,-39),(38,-45),(38,-48.7)],80)
        centre.turned('Anodised',[(35,-29),(35,-13.4),(34,-12.2),(33,-12),(32,-13),(32,-29)],72)
        mount=spindle.at((side*(face-49),0,0),yaw=side*math.pi/2)
        mount.turned('Casting',[(76,-16),(76.7,-8),(74,-.31),(71,.2),(39,.22),(36,2),(36,11),(35,13),(33,13),(31,11),(31,-13)],86)
        mount.turned('Anodised',[(31,-2),(30,8),(28,9),(14,9),(14,-2)],12,solid=True,smooth=False)
        for k in range(5):
            angle=(k+.5)*math.tau/5
            y,z=57.15*math.cos(angle),57.15*math.sin(angle)
            hole=spindle.at((side*(face-49),y,z),yaw=side*math.pi/2)
            hole.turned('Machined',[(10.9,-4),(10.7,1.1),(9.6,1.61),(7.5,1.62),(6.9,.92),(6.8,-4)],24)
            hole.turned('Rubber',[(7,-5),(6.96,.91)],24,solid=True)
            lug=Part()
            shank=lug.at((0,0,0),yaw=side*math.pi/2)
            shank.turned('Titanium',[(5.2,-75),(6.3,-73),(6.43,-30),(8,-25),(11,-22),(11.4,-19),(10.7,-18)],22,solid=True)
            points=[]
            for n in range(321):
                phase=n*math.tau/16
                points.append((6.47*math.cos(phase),6.47*math.sin(phase),-72+30*n/320))
            shank.trace('Machined',points,.52,5)
            owner=bpy.data.objects[label+'Wheel bolt '+str(k+1)]
            scope(owner).finish(lug,label+'M14 threaded shank '+str(k+1),(0,0,0))
        rim=info['rim']*1000
        valve=centre.at((0,0,0),roll=.622).at((0,rim-21,-14),pitch=.28)
        valve.turned('Rubber',[(6,-23),(6.8,-17),(6.8,-13),(4,-10),(3.8,5)],24,solid=True)
        valve.turned('Titanium',[(4.4,3),(4.8,4),(4.8,13),(4,14)],12,solid=True,smooth=False)
        scope(wheel).finish(hoop,label+'Forged wheel boss and valve',(side*face,0,0))
        scope(bell).finish(spindle,label+'Five-bolt carrier and pilot',(side*face,0,0))
        rotor=Part()
        shield=Part()
        brakes(rotor,shield,info,side)
        scope(bell).finish(rotor,label+'Carbon ceramic wear rings',(0,0,0))
        scope(pivot).finish(shield,label+'Bridge fittings and air guide')
        pickup_points((bucket,Part,colors,point),info,assembly,Part,colors,parent,pivot,side,bucket)
    floor(assembly,parent,colors)
    engine(assembly,parent,colors)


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
    parts=Details(False,parent,colors,lambda o:assembly.move(o,'18 Floor and aluminium frame'))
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
    parts.finish(part,'Floor / aluminium chassis, jacking pads and skid strips')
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
    end=assembly.chassis.sample('ramp')
    for side in (-1,1):
        part=parts.start()
        def duct(t,w):
            nose=Vector((side*(148+342*w),94,1509))
            tail=end(.5+side*(.131+.301*w),.142,5)
            p=nose.lerp(tail,t)
            p.y-=8*math.sin(math.pi*t)
            return p
        part.skin('Undertray',[[duct(i/18,j/13) for j in range(14)] for i in range(19)],closed=False,flip=side<0)
        for split in (.03,.48,.923):
            def fence(t,dx,h):
                p=duct(t,split)
                return (p.x+dx,p.y-h*13,p.z)
            strip(part,'Inner liner',fence,[(-3,.01),(-2,.87),(-1,1),(1,1),(2,.87),(3,.01)],22)
        parts.finish(part,'Floor / diffuser strakes '+('L' if side<0 else 'R'))


def engine(assembly,parent,colors):
    parts=Details(False,parent,colors,lambda o:assembly.move(o,'20 F136 V8 and transmission'))
    block=parts.start()
    spine=block.at((0,358,1020))
    spine.turned('Casting',[(123,-297),(136,-280),(155,-258),(155,151),(143,235),(126,269)],56,solid=True)
    for side in (-1,1):
        bank=spine.at((side*136,149,0),roll=-side*math.pi/4)
        bank.panel('Casting',181,275,-243,241,38,15,7)
        bank.at((0,132,0),pitch=-math.pi/2).panel('Damping',172,469,-18,53,28,10,6)
        for n in range(4):
            head=bank.at((0,132,-164+109*n),pitch=-math.pi/2)
            head.turned('Anodised',[(49,-39),(48,31),(46,49),(41,55),(37,64)],36,solid=True)
            head.turned('Machined',[(33,51),(32,69),(31,76),(29,78),(26,76),(25,53)],32)
            for edge in (-1,1):
                fastener(head.at((edge*66,0,57)),5.7)
            a=Vector((side*261,510,851+109*n))
            b=Vector((side*(413+n*7),412,837+97*n))
            c=Vector((side*(337+12*n),291+9*n,1278+17*n))
            bend=[a.lerp(b,j/16).lerp(b.lerp(c,j/16),j/16) for j in range(17)]
            block.trace('Titanium',bend,21.46,15,(0,1,0))
        rod(block,(side*355,305,1271),(side*335,282,1468),53.1,'Titanium',29)
        rod(block,(side*335,282,1468),(side*276,275,1828),46,'Titanium',31)
        for j in range(4):
            ring=block.at((side*(324-8*j),282,1512+j*52))
            ring.turned('Machined',[(48,-1.89),(49,0),(48,2.71),(43,3.1),(42,-1)],33)
        rod(block,(side*302,178,647),(side*309,196,1568),24,'Casting',20)
        rod(block,(side*302,178,647),(side*377,480,754),25,'Anodised',20)
    parts.finish(block,'F136 / 90 degree V8 and four into one headers')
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
    for j in range(7):
        r=106-j*3
        center.turned('Titanium',[(r,301+7*j),(r+1.1,302+7*j),(r,304+7*j),(r-18,305+7*j),(r-18,301+7*j)],49)
    parts.finish(drive,'Seven-speed dual clutch transaxle')
    outlet=parts.start()
    silencer=outlet.at((0,287,1854))
    silencer.panel('Titanium',633,148,-82,99,64,24,9)
    for i in (-1,1):
        band=silencer.at((i*176,0,9),yaw=math.pi/2)
        band.surround('Machined',187,154,49,[(0,-8),(0,8),(1.71,9.2),(4,8.7),(4,-8.4)],8)
    for index,tip in enumerate(assembly.chassis.spec['tips']):
        mouth=assembly.chassis.fitted(Vector(tip)*1000)
        target=Vector(((index-1)*159,274,1917))
        path=[mouth+Vector((0,0,-42)),mouth+Vector((0,0,-168)),mouth.lerp(target,.69),target]
        r=40.19 if index==1 else 43.7
        outlet.trace('Titanium',path,r,27,(0,1,0))
        rod(outlet,path[2],path[3],r+2.27,'Casting',26)
    parts.finish(outlet,'Exhaust / centre bypass and triple outlets')
