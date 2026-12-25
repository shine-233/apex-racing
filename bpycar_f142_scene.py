"""Combined F142 body, driving controls, underbody and Cycles presentation."""
import bpy
from mathutils import Matrix,Vector
from bpycar import (Assembly, Materials, drive, property_control,
                    configure_studio)
from bpycar_finish import Graph, microfibre
from bpycar_f142_parts import palette,point,embed,save,camera
import bpycar_f142_body as body
import bpycar_f142_cockpit as cockpit
import bpycar_f142_gear as gear
import bpycar_f142_cabin as cabin


class Finishes(Materials):
    def surface(self,item):
        material=super().surface(item)
        if material.get('F142'):
            return material
        material['F142']=True
        original=self.chassis.spec['resources'][item['material']]
        name=original['name']
        graph=Graph(material)
        if name=='wheel-brake':
            material.name='F142 / carbon ceramic friction ring'
            # A heterogeneous, non-directional ceramic grain with a separate
            # fine relief preserves the machined holes and internal vanes.
            coarse=graph.grain('Carbon inclusions',-1170,-109,1193,3.97)
            fine=graph.grain('Sintered grain',-1170,-494,4391,2.72)
            contrast=graph.remap('Compound',-892,33,coarse,.299,.686,.01,.955)
            tint=graph.mix('Carbon ceramic matrix',-614,267,contrast,(.034,.031,.03,1),(.168,.156,.139,1))
            graph.connect(graph.inputs['Base Color'],tint)
            sheen=graph.remap('Friction surface',-674,-56,fine,.18,.795,.31,.613)
            graph.connect(graph.inputs['Roughness'],sheen)
            graph.inputs['Metallic'].default_value=.223
            graph.bump('Ground finish',-403,-334,fine,.246,.000083)
        elif name=='wheel-caliper':
            material.name='F142 / graphite caliper casting'
            graph.inputs['Coat Weight'].default_value=.33
            graph.inputs['Coat Roughness'].default_value=.273
            grain=graph.grain('Heat resistant enamel',-773,-213,1324)
            graph.bump('Paint grain',-419,-268,grain,.18,.000071)
        elif original['hex'].lower() in ('9d201a','232329') and 'image' not in original:
            leather=original['hex'].lower()=='9d201a'
            material.name='F142 / red hide' if leather else 'F142 / upper dash microsuede'
            microfibre(material,leather)
        elif item.get('lamp') is not None:
            material.name='F142 / shift LED '+str(1+item['lamp'])
        if item['name']=='pod-pane':
            graph.inputs['Metallic'].default_value=1
            graph.inputs['Roughness'].default_value=.042
        return material


class Ferrari(Assembly):
    def __init__(self,ch):
        super().__init__(ch)
        self.scene.name='Ferrari 458 Italia / F142'
        self.materials=Finishes(ch)
        for key in ('Lap seconds','Tachometer','PDK paddle','PDK selector'):
            if key in self.rig:
                del self.rig[key]
        control=lambda *args:property_control(self.rig,*args)
        for key in self.service.values():
            self.rig.id_properties_ui(key).update(description='Release five M14 bolts, then slide the wheel out along its axle.')
        self.tach=ch.spec['tach']
        self.rev=control('Engine rpm',0.,float(self.tach['range']),'Turn the tachometer and illuminate the five shift lamps.',900.)
        self.manettino=control('Manettino',-2.,2.,'Wheel-mounted driving mode selector. One unit per detent.')
        self.paddles=control('Column paddles',-1.,1.,'Negative pulls the left paddle. Positive pulls the right.')
        self.brake=control('Brake pedal',0.,1.,'Move the brake pedal and brighten the tail lamps.')
        self.gas=control('Accelerator',0.,1.,'Accelerator stroke.')

    def insert(self,obj,record):
        super().insert(obj,record)
        name=record['name']
        if name=='tach-needle':
            # Road instrument sweep is measured clockwise from the screen's +X axis.
            start,span=self.tach['start'],self.tach['range']
            curve=obj.animation_data.drivers.find('rotation_euler',index=1)
            curve.driver.expression=f'3.14159265359*({start}+{3-2*start}*value/{span})'
        if ' / Wheel bolt ' in name:
            # Preserve the factory mounting circle while each fastener backs out.
            key=self.service[name[:2]]
            side=-1 if name[1]=='L' else 1
            turns='min(1,value/.18)'
            pull='min(1,max(0,(value-.18)/.13))'
            wheel='max(0,(value-.31)/.69)'
            drive(obj,'rotation_euler',0,self.rig,key,f'{side}*80.42477193*{turns}')
            drive(obj,'location',0,self.rig,key,f'{obj.location.x:.9g}+{side}*(.0192*{turns}+.136*{pull}+.57*{wheel})')
        if name in ('column-downshift','column-upshift'):
            sign=-1 if name.endswith('downshift') else 1
            drive(obj,'rotation_euler',0,self.rig,self.paddles,f'.114*max(0,value*{sign})')
        if name=='Manettino':
            drive(obj,'rotation_euler',1,self.rig,self.manettino,'.63*value')

    def original(self):
        self.restore_parts(.019)
        for slider in self.materials.weaves:
            drive(slider,'default_value',-1,self.rig,self.weave)
        for light in self.materials.running:
            drive(light,'default_value',-1,self.rig,self.running,'2.8*value')
        for light in self.materials.stop:
            drive(light,'default_value',-1,self.rig,self.brake,'1.12+5.27*min(1,value*6.5)')
        for index,inputs in self.materials.indicators.items():
            threshold=self.tach['steps'][index]*self.tach['limit']
            inputs['Emission Color'].default_value=(1,.024,.009,1)
            drive(inputs['Emission Strength'],'default_value',-1,self.rig,self.rev,
                  f'5.6 if value>={threshold:.1f} else .022')
        bpy.context.view_layer.update()
        # Original surface modules use vehicle coordinates. Align their edit
        # pivots with each unit and preserve the child surfaces in world space.
        sprung=bpy.data.objects['Sprung mass']
        for group in self.groups:
            if group.parent!=sprung:
                continue
            children=list(group.children)
            corners=[child.matrix_basis@Vector(p) for child in children if child.type=='MESH' for p in child.bound_box]
            if not corners:
                continue
            center=Vector([.5*(min(v[i] for v in corners)+max(v[i] for v in corners)) for i in range(3)])
            group.location=center
            for child in children:
                child.location-=center
        # The outer skin, window, mirror and pull remain separate work pieces.
        for side,suffix in ((-1,'L'),(1,'R')):
            group=bpy.data.objects.new('Door assembly '+suffix,None)
            self.collection('01 Coachwork').objects.link(group)
            group.parent=sprung
            group.location=point((side*633,787,-860))
            group.empty_display_size=.036
            for label in ('Door skin','Door glass','Mirror','Door latch','Interior door'):
                child=bpy.data.objects.get(label+' '+suffix)
                if child is not None:
                    child.parent=group
                    child.location-=group.location

    def move(self,obj,name):
        for c in list(obj.users_collection):
            c.objects.unlink(obj)
        self.collection(name).objects.link(obj)

    def detailed(self):
        paint=palette(False)
        parent=bpy.data.objects['Sprung mass']
        body.build(self.chassis,False,lambda obj:self.move(obj,'14 Coachwork / detail'),parent,paint)
        cockpit.build(self.chassis,False,lambda obj,rotating:self.move(obj,'16 Steering / detail' if rotating else '15 Dashboard / detail'),
                     bpy.data.objects['Driver / eye point'],bpy.data.objects['steering-wheel'],paint)
        cabin.build(self,paint)
        gear.service(self)
        # Keep body dressings with the corresponding moving door collection.
        for suffix in ('L','R'):
            door=bpy.data.objects['Door assembly '+suffix]
            for prefix in ('Door / recessed latch and seals ','Door / mirror support ','Door / speaker and pull mounts '):
                detail=bpy.data.objects.get(prefix+suffix)
                if detail:
                    detail.parent=door
                    detail.location-=door.location

    def studio(self):
        studio=self.collection('90 Studio / cameras and lights')
        configure_studio(self,studio,self.chassis)
        def sight(cam,origin,look,lens):
            cam.location=point(origin)
            cam.rotation_euler=(Vector(point(look))-cam.location).to_track_quat('-Z','Y').to_euler()
            cam.data.lens=lens
        x,y,z=(v*1000 for v in self.chassis.spec['eye'])
        instrument=bpy.data.objects['L / Chronograph']
        instrument.name='L / F1 bridge'
        instrument.data.name=instrument.name
        sight(instrument,(x+176,y-127,z-147),(x+309,y-247,z-471),47)
        sight(bpy.data.objects['F / Front optic'],(-1158,1123,-2524),(-732,628,-1965),46)
        sight(bpy.data.objects['G / Rear aero'],(-1110,1540,3380),(0,854,2037),42)
        sight(bpy.data.objects['H / Left front wheel'],(-2146,562,-1731),(-892,366,-1348),38)
        for label,origin,look,lens in [
          ('M / V8',(-112,1860,1680),(0,807,1153),42),
          ('N / Diffuser',(1048,383,3377),(370,321,2118),39),
          ('O / Door and intake',(-2187,735,581),(-797,507,154),43),
          ('P / Rear optics',(-1268,793,2854),(-805,675,2228),65)]:
            obj=camera(label,self.platform,origin,look,lens)
            self.move(obj,studio.name)
            obj.hide_set(True)
        for cam in studio.objects:
            if cam.type=='CAMERA' and cam.name[0] in 'DEKL':
                drive(cam,'location',2,self.rig,self.compression,f'{cam.location.z:.9g}+value')
        self.scene.view_settings.exposure=-.46
        bpy.context.view_layer.update()
        bpy.ops.object.select_all(action='DESELECT')
        bpy.context.view_layer.objects.active=self.rig
        self.rig.select_set(True)
        for screen in bpy.data.screens:
            for area in screen.areas:
                if area.type=='PROPERTIES':
                    area.spaces.active.context='OBJECT'
                if area.type!='VIEW_3D':
                    continue
                view=area.spaces.active
                view.shading.color_type='MATERIAL'
                view.shading.show_cavity=True
                view.shading.cavity_type='BOTH'
                view.shading.curvature_ridge_factor=.92
                view.shading.curvature_valley_factor=.61
                view.overlay.show_floor=False
                view.overlay.show_axis_x=False
                view.overlay.show_axis_y=False
                view.overlay.show_relationship_lines=False
                view.overlay.show_extras=False
                view.clip_start=.002
                view.clip_end=250
                view.region_3d.view_location=(0,0,.567)
                view.region_3d.view_distance=5.53
                view.region_3d.view_rotation=self.scene.camera.rotation_euler.to_quaternion()


GUIDE='''Ferrari 458 Italia  /  F142   车号 34

在大纲里选中 00 / Vehicle controls，进入对象属性的自定义属性面板。
单位为米。车头朝 +Y，竖直轴是 Z。所有控制项都可直接插关键帧，无需启用 Python 自动执行。

驾驶和车身

Steering angle 用角度调整前轮，正值向右。方向盘和轮上开关随之转动。
Wheel travel 用行驶距离带动四根轮轴，前后轮胎各自按有效半径计算角度。
Ride height 移动簧上总成和座舱。悬架连杆采用 Stretch To 约束，随轮架和车架移动。
Exposed carbon 调节裙边和后部局部碳纤维外露比例，权重保存在 Carbon reinforcement 顶点属性。
Running lights 调整前灯。Brake pedal 控制制动踏板并增加后灯亮度。

座舱

驾驶员视点安装于左座前方。F142Cockpit 使用固定仪表坐标，F142WheelTrim 挂接在转向盘上。
Manettino 每单位转动一格，Column paddles 负值拉左拨片，正值拉右拨片。两片拨片均装于转向柱。
Accelerator 调节油门。Engine rpm 驱动转速表指针和五颗换挡灯，转速阈值取自行驶模型。数字仪表保留静态画面。
对应的运行时 GLB 使用游戏驾驶相机原有坐标。整车文件把视点移到固定座椅前方，以安装实体仪表台。

维修展示

Wheel removal FL、FR、RL、RR 分别控制左前、右前、左后、右后轮。
0 至 0.18 同时旋松五颗 M14 轮毂螺栓，0.18 至 0.31 移出螺栓，0.31 至 1 移出轮组。
轮圈跟随轮组，碳陶制动盘和轴端留在车上，固定卡钳随转向节运动。
拆下左前轮后切换相机 I 查看轮端。将 Workshop lift 调到 1.85 米，切换相机 J 查看底盘。

车身、玻璃、灯具、座椅和轮胎来自本项目的模型构造程序，规则网格尽可能恢复为可编辑四边面。
门板、侧窗、后视镜和把手按左右车门分别编组。基础侧围是连续曲面，未制作完整的开门机构。
部件尺寸以游戏曲面和轮组参数为依据。轮轴内部、连接点、底盘、V8 发动机和七速双离合变速箱是展示用近似结构。

相机与源文件

90 Studio 提供 16 台相机和摄影棚。A 至 C 查看外观，D 和 E 查看驾驶舱，F 至 H 查看车身特写，
I 和 J 用于维修角度，K 至 P 查看开关、换挡桥、V8、扩散器、车门及尾灯。
相机和灯具在普通视口中隐藏，渲染时启用。材质预览或 Cycles 可显示贴图及涂层。
源场景已将轮胎、仪表和按键贴图打包。文本编辑器中保存了建模脚本及关键车辆定义。
在装有项目本地依赖、Edge 和 Python bpy 4.5 的工作目录内运行 python bpycar_f142.py -- all 即可重新生成。
'''


def build(ch,sources):
    rig=Ferrari(ch)
    rig.original()
    rig.detailed()
    rig.studio()
    embed(sources+['bpycar.py','bpycar_running_gear.py','bpycar_f142_cabin.py','bpycar_f142_gear.py',
         'bpycar_f142_body.py','bpycar_f142_cockpit.py','bpycar_f142_scene.py',
         'italia.js','coachkit.js','rims.js','wheelBrake.js','slick.js','roadTyre.js','cockpit.js'])
    save('ferrari458-complete',GUIDE)



