"""Generate supplementary SF-24 geometry. All dimensions are millimetres, +Y up, +Z aft."""
from pathlib import Path
import runpy
from math import pi, tau, cos, sin, exp, copysign, sqrt
import bpy
from mathutils import Vector
ROOT=Path(__file__).resolve().parent
helpers=runpy.run_path(str(ROOT/'cockpit-blender.py'))
Assembly=helpers['Assembly']
helpers['FINISHES'].update(Carbon=(0x24252a,.28,.39,0),Gold=(0xffc11e,.23,.36,0),Bronze=(0xa98860,.61,.31,0),Rubber=(0x15161a,.03,.75,0))

def start():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version=0
    bpy.context.scene.unit_settings.system='METRIC'
    surfaces={}
    for name in helpers['FINISHES']:
        m=helpers['finish'](name)
        m.name='SF24.'+name
        surfaces[name]=m
    return surfaces

def group(name):
    obj=bpy.data.objects.new(name,None)
    bpy.context.scene.collection.objects.link(obj)
    obj.empty_display_size=.03
    return obj

def emit(batch,parent,materials,exterior=False):
    for part in batch.emit(parent,materials,parent.name+'.'):
        mesh=part.data
        if exterior: mesh.materials[0]['panelFollower']=True
        layer=mesh.uv_layers.new(name='Grain')
        uv=[]
        for poly in mesh.polygons:
            axis=max(range(3),key=lambda i:abs(poly.normal[i]))
            for idx in poly.vertices:
                p=mesh.vertices[idx].co
                uv.extend((p[(axis+1)%3]*9,p[(axis+2)%3]*9))
        layer.data.foreach_set('uv',uv)

def save(key,wheel=None):
    bpy.ops.export_scene.gltf(filepath=str(ROOT/'hd'/(key+'-2.glb')),export_format='GLB',export_yup=True,export_extras=True,export_animations=False,export_cameras=False,export_lights=False)
    if wheel:
        wheel.location=(0,.447,-.165)
        wheel.scale=(.963,)*3
    for filename in ['sf24-blender.py','cockpit-blender.py']:
        bpy.data.texts.new(filename).write((ROOT/filename).read_text(encoding='utf-8-sig'))
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                space=area.spaces.active
                space.shading.color_type='MATERIAL'
                space.clip_start=.001
                space.region_3d.view_location=(0,.5,-.17) if wheel else (0,2.5,.15)
                space.region_3d.view_distance=.57 if wheel else 2.1
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'blender-sources'/(key+'-2.blend')),compress=True,copy=True)

def ring(a,m,r,z,w,h,steps=36):
    a.turned(m,[(r,z),(r,z+h*.68),(r-w*.24,z+h),(r-w*.75,z+h),(r-w,z+h*.75),(r-w,z)],steps)

def bolt(a,r=2.3):
    ring(a,'Gunmetal',r*1.34,-.14*r,.4*r,.36*r,20)
    a.turned('Silver',[(r,0),(r,r*.29),(.83*r,.47*r),(.48*r,.47*r),(.4*r,.34*r),(.4*r,0)],24)
    a.turned('Shadow',[(r*.47,.29*r),(r*.47,.41*r)],6,solid=True,smooth=False)

def controls(a):
    display=a.at((0,20,0))
    display.surround('Carbon',127,79,7,[(0,4),(0,13),(.55,15),(1.3,15.5),(2.1,15.5),(2.1,4)],8)
    display.surround('Gunmetal',102,63,2.1,[(0,15.45),(0,16.6),(.42,17.3),(1.15,17.3),(1.45,16.45),(1.45,15.45)],6)
    a.at((0,66,0)).surround('Gunmetal',123,14.6,4.6,[(0,5),(0,14),(.6,15.4),(1.6,15.4),(1.6,5)],6)
    for s in [-1,1]:
        for y in [-10,50]:ring(a.at((55*s,y,0)),'Gunmetal',3.25,15.6,.75,.86,24)
        for y in [23,32,41]:ring(a.at((55*s,y,0)),'Gunmetal',3.86,15.6,.72,1.1,24)
        for i in range(4):
            seat=a.at((s*(93+sin(i*pi/3)*11),65-42*i,0))
            ring(seat,'Gunmetal',14.2,4.6,1.34,3.2)
            ring(seat,'Silver',12.26,10,1.13,1.4)
            for j in range(20):
                seat.at((0,0,0),roll=j*tau/20).at((0,13.58,0)).panel('Shadow',.76,1,7.3,8,.17,.14,1)
            if i==0:
                seat.turned('Carbon',[(16.2,4),(16,14),(15,15),(14.25,14),(14,4)],30,span=(.08,pi-.08))
        for x,y in [(69,69),(70,2),(87,-81),(74,-34)]: bolt(a.at((s*x,y,5)))
        # Scalloped thumb drums in recessed, chamfered pockets.
        pocket=a.at((s*41,-31.7,0),roll=s*.07)
        pocket.panel('Rubber',35,17,4,7,5)
        pocket.surround('Gunmetal',35,17,5,[(0,5),(0,7),(.5,7.75),(1.4,7.75),(2,6),(2,5)])
        roller=pocket.at((0,0,7),yaw=pi/2)
        roller.turned('Carbon',[(5,-14),(6,-12),(6,12),(5,14)],36,solid=True)
        for j in range(15):
            ring(roller,'Gold' if j==7 else 'Gunmetal',6.65,j*1.55-11.35,.8,1,24)
        for j in [-1,1]:
            pocket.at((j*13.1,0,0)).panel('Bronze',2.8,11,6,11,1)
        # Grip tread around the near-vertical, hand-contact section.
        for i in range(11):
            t=i/10
            x=153+5*sin(pi*t)-6*t
            y=30-65*t
            path=[(s*(x+17.8*sin(k*.115)),y+1.7*cos(k*.3),4+t+18.6*cos(k*.115)) for k in range(-7,8)]
            a.trace('Rubber',path,1.1,6)
    for i in range(4):
        dial=a.at(((i-1.5)*39,-71,0))
        ring(dial,'Shadow',18.55,4.5,1.29,4.1)
        ring(dial,'Silver',17.6,9.65,.64,1.48)
        for j in range(12):
            dial.at((0,0,0),roll=(j+.5)*pi/6).at((0,15.65,0)).panel('Porcelain',.45,1.04,10.93,11.23,.15,.08,1)
        pointer=dial.at((0,0,0),roll=(i-1)*pi/6)
        bolt(pointer.at((0,-5.75,22.76)),1.46)
        for side in [-1,1]:
            for j in range(4):pointer.at((side*5.7,j*2.1-3.15,0)).panel('Gunmetal',3.9,.7,20.3,20.93,.3,.12,2)
    hub=a.at((0,-31,0))
    ring(hub,'Gunmetal',10.5,4.5,2.8,3)
    hub.turned('Shadow',[(8,5),(8,9),(6,11)],32,solid=True)
    ring(hub,'Carmine',7,9.5,1.4,1.75)
    bolt(hub.at((0,0,11)),3.8)

COAMING=[(-477,57,591,66,12),(-416,121,593,176,26),(-342,155,562,228,38),(-230,164,543,246,50),(-151,152,558,253,54),(-62,152,578,263,53),(31,155,596,265,51)]
def rail(s,t,v,h=0):
    i=int(t*9)
    w=t*9-i
    def cubic(a,b,c,d):
        m=(c-a)/2
        n=(d-b)/2
        point=b+w*(m+w*(3*(c-b)-2*m-n+w*(m+n-2*(c-b))))
        return max(min(b,c),min(max(b,c),point))
    z,inner,y,outer,r=[cubic(*key) for key in zip(*(COAMING[max(0,j)] for j in range(i-1,i+3)))]
    u=(1-cos(v*pi))*.5
    j=min(t/.112,1)
    j=j*j*(3-2*j)
    return (s*1.72*j*(inner+(outer-inner)*u),y-745+35*(1-j)+r*sin(v*pi)-13*u+h,z*1.86-87)

def coaming(a):
    for s in [-1,1]:
        for v,name,r in [(.126,'Suede',2.1),(.441,'Carbon',1.4),(.723,'Gunmetal',1.1),(.955,'Carbon',2.25)]:
            a.trace(name,[rail(s,.094+.408*i/96,v,.95) for i in range(97)],r,8,(0,1,0))
        a.seam(lambda t:rail(s,.119+.376*t,.518,.46),38,normal=(0,1,0),radius=.77,color='Suede')
        for t in [.134,.217,.313]:
            base=a.at(rail(s,t,.323,2.3),pitch=-pi/2)
            ring(base,'Gunmetal',9.2,-2.8,2.5,3.9)
            ring(base,'Bronze',7.95,.53,1.2,.85)
        pad=a.at((s*407,-405,-649),roll=-s*.214)
        pad.surround('Carbon',450,250,33,[(0,87),(0,91.5),(1,93),(5,93),(6,90),(6,87)],7)
        for j in [-1,1]:
            pad.seam(lambda t:(360*t-180,j*109,92),30,color='Suede',radius=.8)
            for k in [-1,1]:bolt(pad.at((k*194,j*103,91.3)),5.5)
        pull=pad.at((-128*s,42,90))
        pull.panel('Rubber',72,49,0,8,8)
        pull.surround('Gunmetal',57,33,9,[(0,6),(0,9),(2,10),(5,10),(7,6)])
        for k in [-1,1]:bolt(pull.at((k*30,-18,8)),2.7)
        pull.panel('Carmine',29,23,6,11,2)
        pull.trace('Carmine',[(-11,3,10),(-17,15,18),(-16,32,22),(-12,37,23),(12,37,23),(16,32,22),(17,15,18),(11,3,10)],4.5,10)
        for y in [-5,0]:pull.seam(lambda t:(-12+24*t,y,11.3),7,color='Porcelain',radius=.41)

def wing(s,index,t,theta):
    level=index/3
    crest=sin(t*pi)
    shoulder=exp(-((t-.62)/.13)**2)
    twist=1-.46*t**3+.04*shoulder
    tip=t**6
    chord=(149,117,117,105)[index]+level*(7*shoulder-4*tip)
    lead=-2760+(0,117,213,309)[index]+118*t**1.8+54*crest-level*tip*32
    y=75+41*crest+19*t+163*level*twist
    f=(1-cos(theta))*.5
    y+=(36 if index else 29)*twist*f-(5 if index else 9)*sin(pi*f)
    y+=sin(theta)*(5.8 if index else 11)*(1-.24*tip)*(1.35-f)
    return Vector((s*982*t,y,lead+chord*f))

def foil_point(s,i,t,f,face):
    from math import acos
    p=wing(s,i,t,acos(1-2*f)*face)
    if not face:
        p=(wing(s,i,t,acos(1-2*f))+wing(s,i,t,-acos(1-2*f)))*.5
    return p

def front(a):
    for s in [-1,1]:
        for i in range(4):
            # Continuous rounded carbon nose tape wraps the stagnation edge.
            for finish,theta0,theta1,steps in [('Carbon',-.47,.39,12),('Gunmetal',.39,.435,2)]:
                strips=[]
                for station in range(97):
                    t=.113+.879*station/96
                    section=[]
                    for k in range(steps+1):
                        angle=theta0+(theta1-theta0)*k/steps
                        p=wing(s,i,t,angle)
                        tangent=(wing(s,i,t,angle+.001)-wing(s,i,t,angle-.001)).normalized()
                        section.append(p+Vector((0,tangent.z,-tangent.y))*.83)
                    strips.append(section)
                a.skin(finish,strips,closed=False,flip=s<0)
            seam=[foil_point(s,i,.112+.88*k/96,.89,1)+Vector((0,.56,0)) for k in range(97)]
            a.trace('Carbon',seam,.96,7,(0,1,0))
            end=foil_point(s,i,1,.62,0)
            cap=a.at((s*992,end.y,end.z),yaw=s*pi/2)
            ring(cap,'Gunmetal',8.6,-5.3,1.54,4.5)
            ring(cap,'Bronze',5.27,-2.42,1.67,2.15,24)
            cap.turned('Shadow',[(1.95,-.1),(1.95,.36)],6,solid=True,smooth=False)
            if i==0:continue
            for t in [.25,.5,.75]:
                foot=foil_point(s,i-1,t,.885,1)
                head=foil_point(s,i,t,.154,-1)
                for k in [.178,.80]:
                    ctr=foot.lerp(head,k)
                    for face in [-1,1]:bolt(a.at(ctr+Vector((2*face,0,0)),yaw=face*pi/2),2.73)
                if t==.25:
                    mount=a.at(foil_point(s,i,t,.154,1),pitch=-pi/2)
                    ring(mount,'Gunmetal',8.38,-2,2.15,3)
                    mount.turned('Bronze',[(5.5,2.7),(5.5,5.8),(4.69,6.35),(3.81,6.35),(3.81,2.7)],6,smooth=False)
                    mount.turned('Shadow',[(2,5.8),(2,6.22)],6,solid=True,smooth=False)
        top=[(s*984,h,-2760+z) for z,h in [(110,132),(131,153),(247,195),(429,242),(529,246),(529,86)]]
        a.trace('Carbon',top,2.85,8,(1,0,0))
        # Tapered vertical tyre-wake fin edge and endplate toe skid.
        def vane(t):
            flare=sin(pi*t)**.55
            return (s*(985+14*flare),123+48*t+17*flare,165+329*t-2760)
        a.trace('Carbon',[vane(k/48) for k in range(49)],1.65,7,(0,1,0))
        a.trace('Gunmetal',[(s*993,78,-2636),(s*992,68,-2471),(s*989,70,-2243)],2.8,9,(1,0,0))
        for z,y in [(148,114),(511,106),(508,190)]:bolt(a.at((s*987,y,z-2760),yaw=s*pi/2),3.4)

def inlet(s,x,y,r):
    return Vector((s*(488+(201+9*y-23*r)*x),477+54*y*(1-.124*r)-9*x-7*x*x-3*r,-590+(24*x*x+6*y)*(1-r)+66*r))

def cooling(a):
    for s in [-1,1]:
        for reach,scale,material,radius in [(.08,.994,'Carbon',1.58),(.78,.985,'Gunmetal',1.49),(.938,.984,'Carbon',2.1)]:
            outline=[]
            for k in range(129):
                phase=tau*k/128
                x=copysign(abs(cos(phase))**.47,cos(phase))*scale
                y=copysign(abs(sin(phase))**.58,sin(phase))*scale
                outline.append(inlet(s,x,y,reach))
            a.trace(material,outline,radius,8)
        for k in range(-9,10):
            y=k/10
            reach=.954
            lim=(1-abs(y)**(2/.58))**(.47/2)*.974
            path=[inlet(s,lim*(i/12-1),y,reach) for i in range(25)]
            a.trace('Gunmetal' if k%3==0 else 'Carbon',path,.71,5)
        for k in range(-25,26,2):
            x=k/26
            lim=(1-abs(x)**(2/.47))**(.58/2)*.974
            a.trace('Shadow',[inlet(s,x,lim*(i/4-1),.971) for i in range(9)],.83,6)
        for t in [.236,.396,.599,.762]:
            x=copysign(abs(cos(t*tau))**.47,cos(t*tau))*1.041
            y=copysign(abs(sin(t*tau))**.58,sin(t*tau))*1.041
            seat=a.at(inlet(s,x,y,0)+Vector((0,0,-4)),yaw=pi)
            ring(seat,'Gunmetal',3.52,-2,1.41,2.47,20)
            seat.turned('Shadow',[(1.03,1.25),(1.03,1.75)],6,solid=True,smooth=False)

def main():
    materials=start()
    wheel=group('SF24WheelTrim')
    for name,source in [(wheel,controls),(group('SF24Coaming'),coaming)]:
        batch=Assembly()
        source(batch)
        emit(batch,name,materials)
    save('cockpit',wheel)
    materials=start()
    for name,source in [('SF24FrontWing',front),('SF24CoolingDucts',cooling)]:
        batch=Assembly()
        source(batch)
        emit(batch,group(name),materials,True)
    save('body')

if __name__=='__main__':main()
