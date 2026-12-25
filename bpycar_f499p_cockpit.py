"""499P driver view. Moving controls are local to the quick release."""
from math import sin,cos,pi,tau
from bpycar_f499p_parts import Details,empty,palette,point,screw


def bezel(q,r,z,metal='Titanium'):
    q.turned(metal,[(r+1.3,z-3),(r+1.3,z-.5),(r+.8,z),(r,z),(r-.4,z-.65),(r-.4,z-3)],32)


def build(car,runtime):
    root=empty('F499PCockpit')
    wheel=empty('F499PWheelTrim',root,(0,-236,-447))
    wheel.scale=(.87,)*3
    paint=palette(runtime)
    fixed=Details(runtime,root,paint)
    moving=Details(runtime,wheel,paint)
    p=fixed.start()
    dash=p.at((0,-129,-589))
    dash.surround('Carbon',325,108,10,[(0,-11),(0,6),(1,8),(6,8),(9,5),(11,1),(11,-11)])
    dash.surround('Titanium',306,90,5,[(0,2),(.45,3),(1.25,3),(1.8,2),(1.8,0),(0,0)])
    for sign in (-1,1):
        for y in (-46,46):screw(dash.at((sign*156,y,8)),2.9)
    fixed.finish(p,'Driver display / anti-reflection cowl')
    p=fixed.start()
    box=p.at((367,-176,-487),yaw=-.36,pitch=-.108)
    box.at((0,22,0)).surround('Black',196,103,6,[(0,10),(0,17),(1,18),(3,18),(4,16),(4,10)])
    for i in range(4):
        key=box.at((i*50-75,-54,0))
        bezel(key,16.5,18)
        for a in (0,pi):
            key.turned('Carbon',[(21,10),(21,20),(20,21),(18.5,21),(18,19),(18,10)],12,span=(a-.64,a+.64))
    for x in (-102,102):
        for y in (-68,68):bezel(box.at((x,y,0)),3.9,13)
    fixed.finish(p,'Hybrid control / recessed pushbutton guards')
    p=moving.start()
    p.at((0,16,0)).surround('Titanium',108,62,6,[(0,6),(0,10),(.8,11),(1.8,11),(2,10),(2,6)])
    for side in (-1,1):
        for i in range(4):
            key=p.at((side*((91 if i==3 else 82)+11*sin(pi*i/3)),58-39*i,0))
            bezel(key,13.15,12.2)
            key.turned('Black',[(12.8,11),(12.4,13.7),(11.7,14),(11.4,13),(11.4,11)],28)
        for y in (-9,41):screw(p.at((57*side,y,9)),2.1)
    moving.finish(p,'Membrane switches / retaining collars')
    for i,label in enumerate(('TC','ERS','MAP','BB')):
        p=moving.start()
        dial=p.at(((i-1.5)*39,-69,0))
        bezel(dial,17.4,12.4,'Black')
        bezel(dial,12.4,14.7)
        for j in range(24):
            a=tau*j/24
            dial.at((15.25*cos(a),15.25*sin(a),0),roll=a).panel('Yellow' if j==6 else 'Thread',2.65 if j%2==0 else 1.35,.59,11.3,12.9,.23,.1,1)
            dial.turned('Carbon',[(12,15),(12.28,19.4),(11.92,20),(11.55,20),(11.55,15)],2,span=(a-.057,a+.057),smooth=False)
        moving.finish(p,label+' / detent ring and knurl')
    return [root,wheel]+fixed.emit('F499PCockpit_')+moving.emit('F499PControls_')
