"""F150 fixed dash and steering-wheel details in the project's eye space."""
import math
from bpycar_f150_parts import Details, Part, point, empty, palette, screw, path, strip

TAU=math.tau


def knurl(local,r,start,end,n=44,material='Titanium',depth=.34):
    rings=[]
    for h,shrink,twist in ((start,-.35,0),(start+.58,0,0),(end-.56,0,.013),(end,-.36,.013)):
        row=[]
        for i in range(n*2):
            a=math.pi*i/n+twist
            width=r+shrink+depth*(i%2)
            row.append((width*math.cos(a),width*math.sin(a),h))
        rings.append(row)
    local.skin(material,rings,smooth=False)


def display(parts):
    frame=parts.start()
    cluster=frame.at((0,-133,-602))
    # Only the outside of the digital instrument remains covered at full lock.
    cluster.surround('Carbon',331,116,13,[(0,-17),(.54,-5),(1.54,1.36),(3.86,3.8),
            (6.69,3.88),(7.74,2.12),(7.82,-6.52)],7)
    cluster.surround('Titanium',318.3,106.6,6.6,[(0,-.4),(.09,3.76),(.52,4.13),
            (1.19,4.09),(1.53,3.69),(1.58,-1)],6)
    def brow(t,h,d):
        x=166*(2*t-1)
        u=abs(2*t-1)
        return x,59.4-12.3*u**6+h,-11.6-13*u*u+d
    strip(cluster,'Alcantara',brow,[(0,-41),(1.51,10),(4,21.1),(6.18,22.5),(9.7,21.3),(13.6,11.7),(13.4,-43)],54)
    cluster.seam(lambda t:brow(.027+.946*t,8.87,21.97),71,color='Rosso',radius=.52)
    for side in (-1,1):
        bracket=cluster.at((side*161,-28,-3),roll=-side*.225)
        bracket.panel('Carbon',16.5,58,-17,1.12,7.3,2.2,5)
        for y in (-15,16):
            screw(bracket.at((0,y,1.14)),1.86)
    parts.finish(frame,'Instruments / 12.3 inch display surround',(0,-133,-602))
    dial=parts.start()
    left=dial.at((-271,-221,-503))
    left.turned('Titanium',[(22.1,-4),(22.62,6.51),(22.26,9.1),(20.9,10.61),(20,10.6),(19.8,7)],65)
    knurl(left,19.29,10.14,15.41,52,'Black',.41)
    left.turned('Alloy',[(19.7,14.84),(19.51,16.2),(18.93,16.71),(18.55,16.72),(18.38,15.93),(18.41,14.79)],64)
    for i in range(-9,10):
        if i%4==0:
            continue
        tick=left.at((0,0,0),roll=.117*i).at((0,17,16.47))
        tick.panel('Titanium',.65,1.58,-.16,.36,.28,.16,2)
    parts.finish(dial,'Dash / light switch',(-271,-221,-503))


def nozzle(parts,side):
    shell=parts.start()
    pod=shell.at((241*side,-157,-539),yaw=-side*.21)
    pod.turned('Carbon',[(46.14,-31),(47.6,-25),(48.6,15.5),(48.48,23.2),(47.51,29.7),
                (45.48,32.41),(43.91,32.48),(43.15,31),(43.1,28.68),(45.7,21.05)],78)
    pod.turned('Titanium',[(44.15,31),(44.05,32.3),(43.01,33.31),(42.65,33.31),(42.31,32.49),(42.3,31.04)],76)
    pod.turned('Black',[(39.43,32),(39.19,34.24),(38.72,35.61),(38.17,35.93),(37.54,35.07),(37.35,32)],76)
    knurl(pod,48.42,14,23,74,'Black',.38)
    for i in range(-3,4):
        width=2*math.sqrt(37**2-(10*i)**2)
        lip=pod.at((0,10*i-.22,37.11),pitch=.148)
        lip.panel('Carbon',width-.88,2.81,-2.22,.76,1.23,.67,3)
        lip.panel('Titanium',width-1.75,.64,.57,.99,.254,.144,2)
    grip=pod.at((0,0,40.28))
    grip.panel('Titanium',22.18,7.5,-2.04,2.33,2.7,.81,6)
    grip.panel('Alloy',20.46,6.51,1.79,2.87,2.34,.55,5)
    for j in range(-3,4):
        grip.at((j*1.69,0,2.77),roll=.166).panel('Black',.61,4.06,-.13,.23,.241,.135,2)
    parts.finish(shell,'Dash / turbine vent '+('L' if side<0 else 'R'),(241*side,-157,-539))


def f1_bridge(parts):
    part=parts.start()
    # Three's XYZ composition applies the yaw in the reclined reference frame.
    rail=part.at((310,-211,-492),pitch=-.56).at((0,0,0),yaw=-.17)
    face=rail.at((0,-55,0))
    face.surround('Carbon',92.8,228.6,16.3,[(0,-9),(.05,.18),(.47,2.71),(2.18,6.33),(5.48,8.69),(10.26,9.28),
                     (10.77,9.31),(11.3,8.88),(11.31,-.11)],8)
    face.surround('Titanium',71.8,210.1,6.41,[(0,7),(.08,10.85),(.65,11.89),(1.18,12.07),(1.38,11.32),(1.47,8.13)],6)
    for side in (-1,1):
        path(face,'Alloy',lambda t:(side*(42.2-1.34*(2*t-1)**6),-93+186*t,6.48),.65,27,6,(0,0,1))
        for i in (-1,1):
            screw(face.at((side*38.49,i*99.61,8.54)),2.17)
    for k in range(3):
        unit=rail.at((0,6-k*62,0))
        unit.turned('Black',[(27,8.91),(27.34,12.3),(26.72,14.71),(25.61,15.68),(24,15.89),(23.18,12)],60)
        unit.turned('Alloy',[(24.87,13.3),(24.39,17.9),(23.91,19.07),(22.11,19.68),
                  (21.39,19.78),(21,19.07),(21.18,16.43)],64)
        unit.turned('Titanium',[(21.13,18.5),(21.46,20.3),(21.04,22.13),(20.57,22.57),
                  (19.88,22.8),(19.72,22.12),(19.92,18.54)],60)
        for z in (-1,1):
            for j in range(-2,3):
                key=unit.at((j*2.84,z*14.53,22.4))
                key.panel('Carbon',1.05,3.54,-.45,.26,.51,.21,3)
    for y in (-25,-87):
        rail.at((0,y,13.5)).panel('Titanium',37.35,1.02,-1.8,.36,.49,.41,4)
    parts.finish(part,'F1 bridge / reverse, automatic and launch',(310,-211,-492))


def column(parts):
    frame=parts.start()
    center=frame.at((0,-229.3,-493.56))
    center.turned('Black',[(65.11,-64),(66.76,-47),(66.42,-32),(64.28,-21),(63.34,-18),
               (63.21,-27.21),(64,-38.21),(63.64,-64)],59)
    center.turned('Carbon',[(61.15,21.71),(62.17,23.6),(61.95,26.2),(60.72,27.21),(58.84,27.96),(58.6,21.31)],60)
    for side in (-1,1):
        boss=center.at((side*71.1,-6.3,6.2))
        boss.turned('Titanium',[(9.9,-13),(10.7,-3.9),(10.44,3.4),(9.1,5.14),(7.18,5.2),(6.68,3.1),(6.4,-12)],32)
        screw(boss.at((0,0,4.91)),5.8,'Alloy')
    parts.finish(frame,'Steering column / paddle pivots')


def rim_point(a,b,offset=0):
    level=math.sin(a)
    f=min(1,max(0,(abs(level)-.29)/.28))
    thick=18+3.2*(1-f*f*(3-2*f))+6*math.exp(-(level-.265)**2/.006)*max(0,-math.cos(b))**2+offset
    radius=190+thick*math.cos(b)
    lift=(25 if level<0 else -13)*(max(0,abs(level)-.784)/.216)**2
    return (radius*math.cos(a),radius*level+lift,thick*math.sin(b))


def wheel_grips(parts):
    frame=parts.start()
    for side in (-1,1):
        for y in (.895,.501,-.501,-.734):
            angle=math.asin(y)
            if side<0:
                angle=math.pi-angle
            rings=[]
            for da,h in ((-.007,-.28),(-.006,.17),(-.003,.48),(.003,.49),(.006,.17),(.007,-.29)):
                rings.append([rim_point(angle+da,TAU*j/32,h) for j in range(32)])
            frame.skin('Carbon' if abs(y)>.6 else 'Black',rings,loop=True)
        for sign in (-1,1):
            def line(t):
                a=-.491+.954*t
                if side<0:
                    a=math.pi-a
                return rim_point(a,1.67+sign*.064,.34)
            frame.seam(line,41,radius=.47,color='Rosso')
    # Metal cups on the arc, behind the five original rev lights.
    for i in range(-2,3):
        a=i*.066
        x=190*math.sin(a)
        y=190*math.cos(a)-13*((math.cos(a)-.784)/.216)**2
        cup=frame.at((x,y,20.7))
        cup.turned('Titanium',[(4.61,-3.84),(4.58,-1.29),(4.23,-.18),(3.71,.27),(3.05,.16),
                  (2.82,-.42),(2.79,-1.8),(3.26,-3.62)],32)
    parts.finish(frame,'Steering / grip stitching and five lamp cups',(0,0,0))


def switches(parts,side):
    frame=parts.start()
    center=(side*88,-56,0)
    switch=frame.at(center)
    switch.turned('Titanium',[(28.36,8.1),(28.36,18.55),(28.07,20.46),(27.42,21.83),
               (26.54,22.41),(25.79,22.27),(25.54,21.56),(25.4,17.59)],64)
    switch.turned('Alloy',[(25.94,20.46),(25.97,22.74),(25.5,23.6),(25.11,23.93),
               (24.72,23.65),(24.61,23.14),(24.68,21.4)],66)
    if side<0:
        switch.turned('Black',[(22.64,21.46),(22.71,24.53),(22.29,25.86),(21.27,26.78),
                   (20.8,26.71),(20.57,26.14),(20.52,23.2)],64)
        switch.turned('Rosso',[(20.54,26.8),(20.59,30.3),(20.24,31.5),(19.64,31.88),
                   (18.99,31.91),(18.62,31.34),(18.71,30.29)],64)
        aux=frame.at((-100,-15,0))
        knurl(aux,11.02,21.13,25.2,32,'Titanium')
        aux.turned('Alloy',[(11.41,24.3),(11.28,25.64),(10.84,26.33),(10.18,26.35),
                   (9.87,26.18),(9.76,25.43),(9.76,24.93)],48)
    else:
        switch.turned('Carbon',[(17.9,21.9),(18.01,24.51),(16.37,25.39),(14.57,25.6),
                   (14.26,25.23),(14.13,23.41),(14.94,21.86)],56)
        for index in range(4):
            for j in range(1,4):
                face=switch.at((0,0,0),roll=index*.63+.31+j*.1575)
                face.at((21.98,0,24.5)).panel('Titanium',1.57,.68,-.59,.6,.26,.17,2)
        for k in range(3):
            frame.at((92.1+k*7.97,-22.86,20.47)).panel('Titanium',3.97,.66,-.26,.51,.27,.18,2)
    rocker=frame.at((side*123,4,0))
    rocker.surround('Carbon',30.84,27.18,6.2,[(0,9.26),(.27,17.64),(.82,19.4),(1.74,20.21),(2.17,19.32),(2.31,13.22)],5)
    for y in (-1,1):
        for k in range(-2,3):
            rocker.at((2.68*k,8.7*y,21.24)).panel('Titanium',.67,2.97,-.3,.54,.29,.18,2)
    parts.finish(frame,'Steering / engine start' if side<0 else 'Steering / manettino scale',center)


def hub(parts):
    part=parts.start()
    emblem=part.at((0,2,0))
    emblem.turned('Titanium',[(29.46,35.7),(29.57,40.79),(29.05,42.56),(28.41,43.39),
                (27.39,43.57),(26.8,43.12),(26.54,42.55),(26.5,37.99)],68)
    emblem.turned('Alloy',[(22.33,42.67),(22.53,44.71),(22.17,45.48),(21.81,45.73),(21.32,45.68),
                (21.08,45.44),(21,44.81)],72)
    def cushion(a,reach):
        def soften(x):
            return math.copysign(abs(x)**.68,x)
        x=math.cos(a)*math.cos(reach)
        y=soften(math.sin(a)*math.cos(reach))
        return (soften(x)*(71+14*y),77*y-12,16+26*soften(math.sin(reach)))
    for height in (.647,.733):
        part.seam(lambda t:cushion(-math.pi*.79+t*math.pi*.583,height),39,color='Black',radius=.52)
    for side in (-1,1):
        path(part,'Titanium',lambda t:(side*(26.1-.36*t),-91.6-55*t,11.16),.83,10,6,(0,0,1))
        for base in (104,143):
            screw(part.at((side*21.17,-base,10.84)),1.79,'Black')
    part.at((0,-160,0)).surround('Titanium',65.33,14.33,2.41,[(0,13),(.15,17.27),(.65,18.48),
              (1.06,18.75),(1.37,18.56),(1.42,15.13)],5)
    parts.finish(part,'Steering / horn and lower spoke',(0,2,39))


def build(ch,runtime,move=None,owner=None,rotor=None,paint=None):
    finishes=paint if paint is not None else palette(runtime)
    root=empty('F150Cockpit',owner)
    turn=empty('F150WheelTrim',rotor if rotor is not None else root)
    if rotor is None:
        turn.location=point((0,-201,-447))
        turn.scale=(.913,)*3
    if move:
        move(root,False)
        move(turn,True)
    fixed=Details(runtime,root,finishes,(lambda o:move(o,False)) if move else None)
    rotating=Details(runtime,turn,finishes,(lambda o:move(o,True)) if move else None)
    display(fixed)
    column(fixed)
    f1_bridge(fixed)
    for side in (-1,1):
        nozzle(fixed,side)
        switches(rotating,side)
    hub(rotating)
    wheel_grips(rotating)
    return [root,turn]+fixed.emit('F150Dash_')+rotating.emit('F150Wheel_')

