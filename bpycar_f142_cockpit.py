"""F142 fixed dash and steering-wheel details in the project's eye space."""
import math
from bpycar_f142_parts import Details, Part, point, empty, palette, screw, path, strip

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
    cluster=frame.at((0,-151,-591))
    cluster.turned('Carbon',[(71,-18),(71,3.14),(69.2,8.46),(67.4,9.03),(66.8,8.72),(66.88,4)],98)
    cluster.turned('Titanium',[(67.8,4),(67.76,8.8),(67.18,9.47),(66.91,9.5),(66.5,9.16),(66.48,4.31)],98)
    cluster.turned('Black',[(8.55,7.67),(8.7,8.4),(8.21,9.08),(7.04,9.11),(6.96,8.13),(7.21,7.31)],46)
    for side in (-1,1):
        pod=cluster.at((121*side,0,0))
        pod.surround('Carbon',121.4,89,7,[(0,-14),(.16,-1.8),(1.35,2.72),(2.7,4.72),(4.24,4.94),(4.83,4.36),(4.8,1.43)],7)
        pod.surround('Titanium',115.1,83.8,4.19,[(0,2.17),(.11,4.12),(.41,4.72),(.92,4.68),(1.14,4.21),(1.2,2.17)],7)
        for direction in (-1,1):
            screw(pod.at((side*58.31,35.3*direction,3.89)),1.42,'Black')
    def brow(t,h,d):
        u=t*2-1
        return (192*u,52.17+23.3*math.exp(-(u/.478)**4)-6.31*u**8+h,-14.2+31.3*u*u+d)
    strip(cluster,'Alcantara',brow,[(0,-42),(1,11),(3,19),(6,22.4),(9.17,21.5),(14,13),(16.7,-43)],81)
    for h in (6.23,9.12):
        cluster.seam(lambda t:brow(.014+.972*t,h,22.72 if h<8 else 21.97),103,color='Saddle seam',radius=.49)
    parts.finish(frame,'Instruments / tachometer hood and twin screens',(0,-151,-591))
    controls=parts.start()
    for side in (-1,1):
        dial=controls.at((side*231,-215,-510))
        knurl(dial,23,-4,9,44,'Titanium')
        dial.turned('Alloy',[(19,10.12),(19.38,16.84),(18.75,18.72),(17.25,19.41),(16.73,19.33),(16.47,18.39),(16.5,11.12)],58)
        for i in range(-7,8):
            mark=dial.at((0,0,0),roll=.274*i).at((0,26.24,9.7))
            mark.panel('Alloy' if i%3==0 else 'Honeycomb',.83,4.2 if i%3==0 else 2.29,-4,.52,.41,.17,2)
    key=controls.at((168,-221,-507))
    knurl(key,18,-3,3.41,38,'Black')
    parts.finish(controls,'Dashboard / rotary controls')


def nozzle(parts,side):
    shell=parts.start()
    pod=shell.at((238*side,-136,-525),yaw=-side*.27)
    for row in range(8):
        v=(row+.5)/8-.5
        blade=pod.at((-9*side*v,100*v,7.18),pitch=-.22)
        blade.panel('Titanium',51*(1-v*.13)-7,.89,-.34,.37,.41,.12,3)
    for k in range(-3,4):
        pod.at((2+k*2.19,0,11.67)).panel('Black',.61,3.97,-.39,.59,.31,.11,2)
    parts.finish(shell,'Dashboard / vertical duct '+('L' if side<0 else 'R'))


def f1_bridge(parts):
    frame=parts.start()
    stack=frame.at((302,-263,-478),pitch=-.18).at((0,0,0),yaw=-.242)
    stack.surround('Titanium',182.7,57,6.3,[(0,4.3),(.24,11.8),(1.23,13.58),(1.92,13.57),(2.74,12.77),(2.82,10.13)],6)
    for k in range(-2,3):
        control=stack.at((k*36,0,0))
        r=17 if k%2==0 else 10
        knurl(control,r-1.91,20.22,25,40 if r==17 else 22,'Titanium')
        control.turned('Alloy',[(r-1.8,24.61),(r-1.84,25.61),(r-2.34,26.28),(r-3.31,26.22),(r-3.69,25.73),(r-3.47,24.1)],37)
    parts.finish(frame,'Climate / five rotary switches',(302,-263,-478))
    part=parts.start()
    rail=part.at((321,-351,-393),pitch=-.947)
    center=rail.at((0,14,0))
    center.surround('Titanium',131,185,9,[(0,1),(.28,8.6),(1.07,10.13),(1.83,10.28),(2.52,9.51),(2.71,5.34)],7)
    for i in range(-1,2):
        unit=rail.at((i*39,48-9*i*i,0))
        unit.turned('Black',[(19,9.04),(19.14,12.72),(18.52,14.71),(17.21,14.91),(16.93,14.51),(16.91,10.12)],48)
        unit.turned('Alloy',[(17.3,14),(17.22,17.7),(16.51,18.74),(15.39,19.1),(14.64,18.97),(14.5,18.34),(14.8,14.66)],48)
        for j in (-1,1):
            for k in range(-2,3):
                unit.at((2.61*k,j*10.26,20.7)).panel('Honeycomb',.74,2.91,-.6,.52,.33,.24,3)
    for side in (-1,1):
        rail.seam(lambda t:(side*68.21,-97+194*t,4.88),37,color='Saddle seam',radius=.58)
        for y in (-66,93):
            screw(rail.at((side*55,y,10.72)),2.09)
    rail.at((0,-8,0)).surround('Black',30,22,4,[(0,9),(.2,14),(1.18,16.94),(2,17.13),(2.57,16.48),(2.53,11)],5)
    parts.finish(part,'F1 bridge / reverse, automatic and launch',(321,-351,-393))


def column(parts):
    frame=parts.start()
    center=frame.at((0,-242,-498))
    # The low gear window sits behind the column. Taper both skins together
    # towards the cluster, leaving the circular driver end and pivots intact.
    profile=[(65.11,-64),(66.76,-47),(66.42,-32),(64.28,-21),(63.34,-18),
             (63.21,-27.21),(64,-38.21),(63.64,-64)]
    def cowl(radius,depth,angle):
        up=radius*math.sin(angle)
        drop=13*(max(0,up)/65)**2*(-18-depth)/46
        return radius*math.cos(angle),up-drop,depth
    center.skin('Black',[[cowl(r,z,TAU*i/59) for i in range(59)] for r,z in profile],loop=True)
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
    lift=(22 if level<0 else 0)*(max(0,abs(level)-.784)/.216)**2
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
            frame.seam(line,41,radius=.47,color='Saddle seam')
    # Metal cups on the arc, behind the five original rev lights.
    for i in range(-2,3):
        a=i*.066
        x=190*math.sin(a)
        y=190*math.cos(a)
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
    part.at((0,-151,10.82)).panel('Titanium',37.8,2.2,-1,.77,.96,.24,4)
    parts.finish(part,'Steering / horn and lower spoke',(0,2,39))


def build(ch,runtime,move=None,owner=None,rotor=None,paint=None):
    finishes=paint if paint is not None else palette(runtime)
    root=empty('F142Cockpit',owner)
    turn=empty('F142WheelTrim',rotor if rotor is not None else root)
    if rotor is None:
        turn.location=point((0,-211,-447))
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
    return [root,turn]+fixed.emit('F142Dash_')+rotating.emit('F142Wheel_')
