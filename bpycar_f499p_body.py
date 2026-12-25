"""499P seat insert, restraint hardware and LMH aerodynamic fixtures."""
from math import sin,cos,pi,tau
from bpycar_f499p_parts import Details,empty,palette,screw,path

FRONT=(0,0,-1)
BACK=(0,0,1)


def restraints(car,parts):
    seat=car.sample('seat',axis=FRONT)
    base=car.sample('cradle')
    for i,(a,b) in enumerate(((.029,.39),(.411,.628),(.747,.982))):
        p=parts.start()
        def pad(u,v,lift=0):return seat(.085+.83*u,a+(b-a)*v,26+13*sin(pi*u)*sin(pi*v)+lift)
        for u in (.075,.925):
            path(p,'Black',lambda t:pad(u,.045+.91*t,.9),1.7,26,6,FRONT)
            p.seam(lambda t:pad(u+(.022 if u<.5 else -.022),.06+.88*t,1.2),29,normal=FRONT,radius=.63,color='Thread')
        for v in (.048,.952):path(p,'Alcantara',lambda t:pad(.074+.852*t,v,1.3),2.05,32,6,FRONT)
        parts.finish(p,('Lumbar','Thoracic','Helmet') [i]+' insert / piped seams')
    p=parts.start()
    for u in (.12,.28,.72,.88):
        path(p,'Alcantara',lambda t:base(u,.03+.94*t,1),3.7)
        p.seam(lambda t:base(u+.018,.05+.9*t,1.3),38,normal=(0,1,0),color='Thread')
    parts.finish(p,'Thigh bolsters / longitudinal stitching')
    for side in (-1,1):
        p=parts.start()
        belt=car.sample('belt',side,FRONT)
        slot=car.sample('slot',side,FRONT)
        for u in (.057,.945):
            path(p,'Ruby',lambda t:belt(u,t,1.2),1.3,38,6,FRONT)
            p.seam(lambda t:belt(u+(.059 if u<.5 else -.059),t,1.95),51,normal=FRONT,color='Thread',radius=.53)
        for v in (.102,.898):path(p,'Titanium',lambda t:slot(t,v,3),1.35,20,6,FRONT)
        for k in (0,1):
            p.seam(lambda t:belt(.15+.7*t,.326+.083*(1-t if k else t),1.6),10,normal=FRONT,color='Thread',radius=.78)
        adjust=p.at(belt(.446,.271,15),yaw=pi)
        adjust.surround('Titanium',55,28,5,[(0,-9),(0,1),(1,2),(4,2),(5,1),(5,-9)])
        adjust.panel('Red',44,15,.1,1.6,1.4)
        adjust.panel('Alloy',48,4,1.6,4,1)
        for x in (-24.5,24.5):screw(adjust.at((x,0,2)),2)
        parts.finish(p,('L' if side<0 else 'R')+' shoulder webbing / alloy adjuster')
    p=parts.start()
    lock=p.at(car.sample('buckle')(0,0),yaw=pi)
    lock.turned('Black',[(31,12),(31,22),(28,26),(19,26),(17,23),(17,12)],44)
    lock.turned('Titanium',[(20,23),(20,27),(18,29),(16,28),(16,23)],40)
    for j in range(6):
        a=j*tau/6
        screw(lock.at((24*cos(a),24*sin(a),26)),2.5)
    lock.at((0,0,0),roll=.44).panel('Rosso',41,11,29,36,4,1.4)
    lock.turned('Yellow',[(13,36),(12,37),(9,37),(9,36)],16,span=(.83,2.6))
    parts.finish(p,'Six-point harness / cam release')


def build(car,runtime):
    root=empty('F499PBody')
    parts=Details(runtime,root,palette(runtime,body=True))
    restraints(car,parts)
    for side in (-1,1):
        tag=('Left' if side<0 else 'Right')+' / '
        p=parts.start()
        fog=car.sample('fog',side,FRONT)
        for u in (.231,.512,.789):
            for v in (.213,.524,.823):
                q=p.at(fog(u,v,6),yaw=pi,pitch=.163)
                q.turned('Titanium',[(16,-5),(16,5),(15.4,6),(14.35,6),(14.1,5),(14.1,-5)],24)
                q.turned('Black',[(16.5,1),(16.5,3),(16,3),(16,1)],24)
        parts.finish(p,tag+'nine optic projector carriers')
        p=parts.start()
        duct=car.sample('air',side,(side,0,0))
        for j in range(12):
            v=.055+j*.081
            path(p,'Honeycomb',lambda t:duct(.015+.97*t,v,2),1.2,32,5,(side,0,0))
        for j in range(19):
            u=.037+j*.051
            path(p,'Black',lambda t:duct(u,.025+.95*t,2.6),1.4,14,5,(side,0,0))
        parts.finish(p,tag+'sidepod debris screen')
        p=parts.start()
        shield=car.sample('shield',side,BACK)
        for j in range(38):
            u=(j+.5)/38
            path(p,'Titanium',lambda t:shield(u,.08+.66*t,1),.71,7,5,BACK)
        for u in (.047,.171,.329,.453,.597,.903):screw(p.at(shield(u,.854,3)),3.05)
        parts.finish(p,tag+'ribbed exhaust heat shield')
        p=parts.start()
        tray=car.sample('diffuser',side,(0,-1,0))
        for u in (.065,.935):
            path(p,'Carbon',lambda t:tray(u,.02+.96*t,2),3.2,28,6,(0,-1,0))
            for j in range(8):screw(p.at(tray(u,.06+.124*j,5),pitch=pi/2),4)
        parts.finish(p,tag+'diffuser sacrificial runners')
        p=parts.start()
        plate=car.sample('plate',side,(side,0,0))
        for u in (.13,.765):
            for v in (.15,.265,.735,.85):
                q=p.at(plate(u,v,5),yaw=side*pi/2)
                q.turned('Black',[(7,-4),(7,0),(6,1),(3,1),(3,-4)],16)
                screw(q.at((0,0,1)),4)
        parts.finish(p,tag+'rear wing endplate bushings')
    return [root]+parts.emit('F499PBody_')
