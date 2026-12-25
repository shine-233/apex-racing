"""Generate self-contained Blender assemblies from APEX's original control surfaces.

With Python 3.11 and bpy 4.5 run 'python bpycar.py 33 60 61'. Each .blend is
self-contained. Regeneration uses the local Node modules and Edge/Chromium.
"""
from pathlib import Path
import runpy
import subprocess
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

BASE = Path(__file__).resolve().parent
if str(BASE) not in sys.path:
    sys.path.insert(0, str(BASE))
from bpycar_details import Chassis
from bpycar_finish import composite, microfibre, sidewall

NAMES = {33: 'gt3-rs', 60: 'gt3-touring', 61: 'gt3-pdk'}
CACHE = BASE / 'bpycar-cache'


def collect(ids):
    command = ['node', str(BASE / 'bpycar_source.mjs'), str(CACHE), *map(str, ids)]
    subprocess.run(command, cwd=BASE, check=True)


def car_source(car_id):
    folder = CACHE / str(car_id)
    if not (folder / 'assembly.json').is_file() or not (folder / 'geometry.bin').is_file():
        collect([car_id])
    chassis = Chassis(folder)
    if 'carbon' not in chassis.spec['parts'][0] or 'hardware' not in chassis.spec or 'seats' not in chassis.spec:
        collect([car_id])
        chassis = Chassis(folder)
    return chassis



# Three's +Y points up and -Z is the direction of travel. This is a rotation,
# so handedness and face orientation are preserved throughout the hierarchy.
AXES = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
BASIS = AXES.transposed()


def at(values):
    return AXES @ Matrix(np.asarray(values).reshape(4, 4).T.tolist()) @ BASIS


def y_up_to_z_up(points):
    out = points[:, [0, 2, 1]].copy(order='C')
    out[:, 1] *= -1
    return out


def geometry_faces(chassis, item, vertices):
    data = chassis.attribute(item, 'indices', 1)
    if data is None:
        data = np.arange(item['count'], dtype=np.int32)
    triangles = data.reshape(-1, 3)
    stride = item['grid']
    # Restore the two possible panelGrid diagonals. Use local index patterns
    # rather than rectangular row counts so vents, cutouts and hubs are retained.
    if stride and len(triangles) > 1:
        first, second = triangles[:-1], triangles[1:]
        a, b, c = first.T
        d, e, f = second.T
        forward = (c == a+stride+1) & (e == a+stride) & (f == a)
        reverse = (c == a+stride) & (e == b) & (f == a+stride+1)
        entries = np.flatnonzero((a+1 == b) & (c == d) & (forward | reverse))
        if len(entries):
            start = a[entries]
            quads = start[:, None] + np.array([0, 1, stride+1, stride], dtype=np.int32)
            keep = np.ones(len(triangles), dtype=bool)
            keep[entries] = keep[entries+1] = False
            triangles = triangles[keep]
        else:
            quads = np.empty((0, 4), dtype=np.int32)
    else:
        quads = np.empty((0, 4), dtype=np.int32)
    if len(quads):
        # At a pole only one half of the original cell has area. Keep that
        # triangle, and avoid a folded zero-length edge when editing the pole.
        p, q, r, s = (vertices[k] for k in quads.T)
        ab, bc, cd, da = (np.all(a == b, axis=1) for a, b in ((p, q), (q, r), (r, s), (s, p)))
        collapsed = ab | bc | cd | da
        if np.any(collapsed):
            triangles = np.concatenate([triangles, quads[ab | bc][:, [0, 2, 3]], quads[cd | da][:, [0, 1, 2]]])
            quads = quads[~collapsed]
    if len(triangles):
        a, b, c = (vertices[k] for k in triangles.T)
        area = np.cross(b-a, c-a)
        triangles = triangles[np.any(area != 0, axis=1)]
    sizes = np.concatenate((np.full(len(quads), 4, dtype=np.int32), np.full(len(triangles), 3, dtype=np.int32)))
    loops = np.concatenate((quads.ravel(), triangles.ravel()))
    return loops, sizes


def restore_grid(chassis, item, resource, surface):
    vertices = y_up_to_z_up(chassis.attribute(item, 'vertices'))
    normals = y_up_to_z_up(chassis.attribute(item, 'normals'))
    loops, lengths = geometry_faces(chassis, item, vertices)
    mesh = bpy.data.meshes.new(item['name'])
    mesh.vertices.add(len(vertices))
    mesh.vertices.foreach_set('co', vertices.ravel())
    mesh.loops.add(len(loops))
    mesh.loops.foreach_set('vertex_index', loops)
    mesh.polygons.add(len(lengths))
    mesh.polygons.foreach_set('loop_start', np.cumsum(lengths, dtype=np.int32) - lengths)
    mesh.polygons.foreach_set('use_smooth', np.ones(len(lengths), dtype=bool))
    mesh.update(calc_edges=True)
    mesh.materials.append(surface)
    if len(loops):
        mesh.normals_split_custom_set_from_vertices(normals.tolist())
    uv = chassis.attribute(item, 'uv', 2)
    if uv is not None and len(loops):
        if 'image' in resource:
            transform = np.asarray(resource['matrix'], dtype=np.float32).reshape(3, 3)
            uv = uv @ transform[:2, :2] + transform[2, :2]
            if not resource['flip']:
                uv[:, 1] = 1 - uv[:, 1]
        mesh.uv_layers.new(name='Surface').data.foreach_set('uv', uv[loops].ravel())
    tint = chassis.attribute(item, 'colors')
    if tint is not None:
        colors = np.empty((len(tint), 4), dtype=np.float32)
        colors[:, :3], colors[:, 3] = tint, 1
        layer = mesh.color_attributes.new(name='Pigment', type='FLOAT_COLOR', domain='POINT')
        layer.data.foreach_set('color', colors.ravel())
    reinforcement = chassis.attribute(item, 'carbon', 1)
    if reinforcement is not None:
        mask = mesh.attributes.new('Carbon reinforcement', 'FLOAT', 'POINT')
        mask.data.foreach_set('value', reinforcement.ravel())
    return mesh


class Materials:
    def __init__(self, chassis):
        self.chassis = chassis
        self.images = {}
        self.materials = {}
        self.indicators = {}
        self.weaves, self.stop, self.running = [], [], []

    def image(self, i):
        if i not in self.images:
            texture = bpy.data.images.load(str(self.chassis.folder / f'canvas-{i}.png'))
            texture.name = f'APEX 992 / Screen and trim {i+1:02d}'
            texture.pack()
            texture.filepath = f'//textures/992-{i:03d}.png'
            self.images[i] = texture
        return self.images[i]

    def surface(self, item):
        index = item['material']
        colored = item['colors'] is not None
        key = index, colored, item.get('lamp')
        if key in self.materials:
            return self.materials[key]
        r = self.chassis.spec['resources'][index]
        name = r['name'] if r['name'] != 'Finish' else 'Finish / ' + r['hex'].upper()
        material = bpy.data.materials.new(name)
        self.materials[key] = material
        material.use_nodes = True
        tint = tuple(r['color']) + (1.0,)
        glazed = r['glass'] or r['cover'] or r['name'] == 'dial-crystal'
        material.diffuse_color = tint[:3] + (.28 if glazed else r['opacity'],)
        material.roughness, material.metallic = r['rough'], r['metal']
        ns, link = material.node_tree.nodes, material.node_tree.links.new
        shader = ns.get('Principled BSDF')
        shader.location = (0, 180)
        output = ns.get('Material Output')
        output.location = (670, 180)
        inputs = shader.inputs
        inputs['Base Color'].default_value = tint
        inputs['Metallic'].default_value = r['metal']
        inputs['Roughness'].default_value = r['rough']
        inputs['Coat Weight'].default_value = r['coat']
        inputs['Coat Roughness'].default_value = r['coatRough']
        if name == 'Body enamel':
            inputs['Coat Weight'].default_value = .74
            inputs['Coat Roughness'].default_value = .105
        if name == 'Woven trim':
            inputs['Sheen Weight'].default_value = .105
            inputs['Sheen Roughness'].default_value = .73
        if r['tyre']:
            inputs['Specular IOR Level'].default_value = .22
            material.name = r.get('tyreLabel','Road tyre')+' / compound'
            material['Tyre'] = r.get('tyreCompound','Road tyre')
        if glazed:
            inputs['Metallic'].default_value = 0
            inputs['Roughness'].default_value = .067 if r['glass'] else .079
            inputs['IOR'].default_value = 1.485
        # Editable tint and per-vertex pigments share one linear multiplication path.
        def mul_color(source, value, x, y):
            mix = ns.new('ShaderNodeMixRGB')
            mix.blend_type = 'MULTIPLY'
            mix.location = x, y
            mix.inputs[0].default_value = 1.0
            if value is None:
                mix.inputs[1].default_value = tint
            else:
                link(value, mix.inputs[1])
            link(source, mix.inputs[2])
            return mix.outputs[0]
        color, alpha = None, None
        if 'image' in r:
            img = ns.new('ShaderNodeTexImage')
            img.location = -1060, 240
            img.image = self.image(r['image'])
            img.extension = 'REPEAT'
            color = mul_color(img.outputs['Color'], None, -632, 240)
            if r['alpha']:
                alpha = img.outputs['Alpha']
            if r['tyre']:
                img.image.name = 'Sidewall / '+r.get('tyreLabel','Road tyre')
                sidewall(material,img.outputs['Color'])
            elif r['bump']:
                bump = ns.new('ShaderNodeBump')
                bump.location = -451, -395
                bump.inputs['Strength'].default_value = .18
                bump.inputs['Distance'].default_value = .00044
                link(img.outputs['Color'], bump.inputs['Height'])
                link(bump.outputs[0], inputs['Normal'])
        if colored:
            pigment = ns.new('ShaderNodeVertexColor')
            pigment.location = -650, -137
            pigment.layer_name = 'Pigment'
            color = mul_color(pigment.outputs['Color'], color, -346, 194)
        if color is not None:
            link(color, inputs['Base Color'])
        if name in ('Body enamel', 'Graphite / aerodynamic trim'):
            slider = composite(material, color if color is not None else tint, name=='Body enamel')
            if slider is not None:
                self.weaves.append(slider)
        elif name == 'Stop / light guide':
            self.stop.append(inputs['Emission Strength'])
        elif name == 'Daytime optics':
            self.running.append(inputs['Emission Strength'])
        if r['emit'] and not glazed:
            inputs['Emission Strength'].default_value = r['emit']
            if color is not None:
                link(color, inputs['Emission Color'])
            else:
                inputs['Emission Color'].default_value = tint
        if 'lamp' in item or r['name'] == 'drs-indicator':
            i = item.get('lamp', 'Wing')
            material.name = 'Shift strip / pair ' + str(7-i) if isinstance(i, int) else 'DRS status'
            self.indicators[i] = inputs
        if glazed:
            # Thin glazing has no second refractive volume. Allow grazing reflections
            # without bending the sight line twice at overlapping trim and headlights.
            transparent = ns.new('ShaderNodeBsdfTransparent')
            transparent.location = 20, 483
            transparent.inputs[0].default_value = (.86, .914, .954, 1) if r['glass'] else (.98, .98, .985, 1)
            fresnel = ns.new('ShaderNodeFresnel')
            fresnel.inputs['IOR'].default_value = 1.48
            fresnel.location = -508, 736
            level = ns.new('ShaderNodeMath')
            level.operation = 'MULTIPLY_ADD'
            level.location = -248, 711
            level.inputs[1].default_value = .67
            level.inputs[2].default_value = .085 if r['glass'] else .029
            link(fresnel.outputs[0], level.inputs[0])
            mixture = ns.new('ShaderNodeMixShader')
            mixture.location = 354, 229
            link(level.outputs[0], mixture.inputs[0])
            link(transparent.outputs[0], mixture.inputs[1])
            link(shader.outputs[0], mixture.inputs[2])
            link(mixture.outputs[0], output.inputs['Surface'])
        elif alpha is not None:
            link(alpha, inputs['Alpha'])
        elif r['opacity'] < 1:
            inputs['Alpha'].default_value = r['opacity']
        return material



def property_control(owner, name, minimum, maximum, label, default=0.0):
    owner[name] = default
    owner.id_properties_ui(name).update(min=minimum, max=maximum, soft_min=minimum,
                                        soft_max=maximum, default=default, description=label)
    return name


def drive(obj, attribute, axis, controller, key, expression='value', points=None):
    curve = obj.driver_add(attribute, axis)
    driver = curve.driver
    driver.type = 'SCRIPTED'
    variable = driver.variables.new()
    variable.name = 'value'
    variable.type = 'SINGLE_PROP'
    variable.targets[0].id = controller
    variable.targets[0].data_path = f'["{key}"]'
    driver.expression = expression
    if points is not None:
        for mod in list(curve.modifiers):
            curve.modifiers.remove(mod)
        curve.keyframe_points.add(len(points))
        curve.keyframe_points.foreach_set('co', np.array(points, dtype=np.float32).ravel())
        for pt in curve.keyframe_points:
            pt.interpolation = 'LINEAR'
        curve.extrapolation = 'CONSTANT'
        curve.update()


def aero_constraints(obj, samples, rig, control):
    previous = obj.rotation_euler.copy()
    table = []
    for value, *numbers in samples:
        location, orientation, size = at(numbers).decompose()
        angles = orientation.to_euler('XYZ', previous)
        table.append((value, *location, *angles, *size))
        previous = angles
    table = np.asarray(table)
    for i, field in enumerate(('location', 'rotation_euler', 'scale')):
        for axis in range(3):
            points = table[:, [0, axis+1+3*i]]
            if np.ptp(points[:, 1]) > 1e-7:
                drive(obj, field, axis, rig, control, points=points)


class Assembly:
    def __init__(self, chassis):
        self.chassis = chassis
        self.groups, self.collections, self.shared_meshes = [], {}, {}
        self.materials = Materials(chassis)
        self.scene = bpy.context.scene
        self.scene.name = 'APEX / ' + chassis.spec['name']
        self.scene.unit_settings.system = 'METRIC'
        self.scene.unit_settings.length_unit = 'METERS'
        self.scene.unit_settings.scale_length = 1
        self.rig = bpy.data.objects.new('00 / Vehicle controls', None)
        self.rig.empty_display_type = 'PLAIN_AXES'
        self.rig.empty_display_size = .38
        self.collection('00 Controls').objects.link(self.rig)
        self.rig['Vehicle'] = chassis.spec['name']
        self.rig['Model ID'] = str(chassis.car_id)
        self.lift = property_control(self.rig, 'Workshop lift', 0., 1.85, 'Raise the complete vehicle in metres for the underbody camera.')
        self.platform = bpy.data.objects.new('00 / Workshop height', None)
        self.platform.empty_display_size = .077
        self.collection('00 Controls').objects.link(self.platform)
        self.platform.parent = self.rig
        drive(self.platform,'location',2,self.rig,self.lift)
        self.steer = property_control(self.rig, 'Steering angle', -28., 28., 'Front road wheel angle in degrees. Positive turns right.')
        self.roll = property_control(self.rig, 'Wheel travel', -100., 100., 'Simulated forward wheel travel in metres.')
        self.compression = property_control(self.rig, 'Ride height', -.029, .037, 'Suspension height offset in metres.')
        self.rev = property_control(self.rig, 'Tachometer', 0., 1.11, 'Instrument needle as a fraction of redline.', .095)
        self.weave = property_control(self.rig, 'Exposed carbon', 0., 1., 'Reveal a clear-coated twill weave on the original composite panel mask.')
        self.running = property_control(self.rig, 'Running lights', 0., 1., 'Daytime guides and front optics.', 1.)
        self.seats = {seat['side']:property_control(self.rig,seat['name'],-58.,74.,'Seat runner displacement in millimetres. Positive slides forward.')
                      for seat in self.chassis.spec['seats']}
        self.chrono = property_control(self.rig, 'Lap seconds', 0., 3600., 'Analogue chronograph sweep, in elapsed seconds.')
        self.paddles = property_control(self.rig, 'PDK paddle', -1., 1., 'Negative pulls the left paddle, positive the right.')
        self.shifter = property_control(self.rig, 'PDK selector', -1., 1., 'Manual selector lever travel in either direction.')
        self.service = {i:property_control(self.rig, 'Wheel removal '+i, 0., 1.,
                        'Release the centre lock, then slide the wheel out along its axle.')
                        for i in ('FL','FR','RL','RR')}
        if chassis.car_id == 33:
            self.aero = property_control(self.rig, 'Wing position', -1., 1., 'Air brake at -1, neutral at 0 and DRS at +1.')
            self.button = property_control(self.rig, 'DRS switch', 0., 1., 'Button displacement, independent from rear wing position.')
        elif chassis.car_id == 60:
            self.aero = property_control(self.rig, 'Spoiler lift', 0., 1., 'Fully retracted at 0 and fully raised at 1.')

    def collection(self, name):
        if name not in self.collections:
            destination = bpy.data.collections.new(name)
            self.scene.collection.children.link(destination)
            self.collections[name] = destination
        return self.collections[name]

    def insert(self, obj, record):
        self.collection(record['group']).objects.link(obj)
        index = record['parent']
        obj.parent = self.groups[index] if index is not None else self.platform
        obj.matrix_basis = at(record['matrix'])
        name = record['name']
        if record.get('aero'):
            aero_constraints(obj, record['aero'], self.rig, self.aero)
        if name in ('Sprung mass', 'Driver / eye point'):
            drive(obj, 'location', 2, self.rig, self.compression, f'{obj.location.z:.9g}+value')
        if name in ('FL / suspension', 'FR / suspension'):
            drive(obj, 'rotation_euler', 2, self.rig, self.steer, '-value*0.01745329251994')
        if name.endswith(' / axle'):
            pivot = obj.parent
            drive(obj, 'rotation_euler', 0, self.rig, self.roll, f'-value/{max(.25,pivot.location.z):.9g}')
        if name.endswith((' / Centre nut', ' / Removable wheel')):
            key = self.service[name[:2]]
            side = -1 if name[1] == 'L' else 1
            travel = '0.57*max(0,(value-0.31)/0.69)'
            if name.endswith(' / Centre nut'):
                travel += '+0.018*min(1,value/0.18)+0.136*max(0,min(1,(value-0.18)/0.13))'
                drive(obj, 'rotation_euler', 0, self.rig, key, f'{side}*56.5486677646*min(1,value/0.18)')
            drive(obj, 'location', 0, self.rig, key, f'{side}*({travel})')
        if name == 'steering-wheel':
            drive(obj, 'rotation_euler', 1, self.rig, self.steer, 'value*0.216420827247')
        if name == 'tach-needle':
            drive(obj, 'rotation_euler', 1, self.rig, self.rev, '3.14159265*(0.875+value*1.125)')
        if name == 'lap-seconds':
            drive(obj, 'rotation_euler', 1, self.rig, self.chrono, 'value*0.1047197551197')
        if name in ('pdk-downshift', 'pdk-upshift'):
            sign = -1 if name=='pdk-downshift' else 1
            drive(obj, 'rotation_euler', 0, self.rig, self.paddles, f'0.145*max(0,value*{sign})')
        if name == 'PDK lever':
            drive(obj, 'rotation_euler', 0, self.rig, self.shifter, '0.184*value')
        if name in self.seats.values():
            drive(obj,'location',1,self.rig,name,'0.001*value')
        if record.get('shoulder'):
            # Point weights are evaluated in the original car frame. Each
            # longitudinal run of webbing ends at the stationary rear rail.
            obj.name = self.seats[record['shoulder']]+' / rear webbing'
            basis = obj.shape_key_add(name='Rest')
            shift = obj.shape_key_add(name='Seat travel')
            shift.slider_min = -1
            local = obj.matrix_basis.inverted_safe().to_3x3() @ Vector((0,.074,0))
            for src,dst in zip(basis.data,shift.data):
                weight = min(1,max(0,(.652+(obj.matrix_basis @ src.co).y)/.36))
                dst.co = src.co + local*weight
            drive(shift,'value',-1,self.rig,self.seats[record['shoulder']],'value/74')
        if name == 'drs-switch' and self.chassis.car_id == 33:
            drive(obj, 'location', 1, self.rig, self.button, '0.00197*value')

    def restore_parts(self, display_size):
        spec = self.chassis.spec
        for record in spec['groups']:
            empty = bpy.data.objects.new(record['name'], None)
            empty.empty_display_type = 'PLAIN_AXES'
            empty.empty_display_size = display_size
            self.insert(empty, record)
            self.groups.append(empty)
        for item in spec['parts']:
            # Only instances of the same original mesh should share edits.
            # Older caches assigned a unique position offset to every mesh.
            key = item.get('mesh', item['vertices']), item['material'], item.get('lamp')
            if key not in self.shared_meshes:
                resource = spec['resources'][item['material']]
                material = self.materials.surface(item)
                self.shared_meshes[key] = restore_grid(self.chassis, item, resource, material)
            geometry = self.shared_meshes[key]
            obj = bpy.data.objects.new(item['name'], geometry)
            self.insert(obj, item)

    def original(self):
        self.restore_parts(.022)
        # The two seven-light strips illuminate in pairs, following the thresholds
        # and colours of the original tachometer. Use native material drivers.
        for lamp, inputs in self.materials.indicators.items():
            strength = inputs['Emission Strength']
            colour = inputs['Emission Color']
            if lamp == 'Wing':
                if self.chassis.car_id == 33:
                    drive(strength,'default_value',-1,self.rig,self.aero,'3.8 if abs(value)>0.1 else 0.06')
                    for k, (braking, active) in enumerate(zip((1,.067,.039),(.027,1,.144))):
                        drive(colour,'default_value',k,self.rig,self.aero,f'{braking} if value<0 else {active}')
            else:
                hue = (1,.0595,.0467) if lamp<2 else (1,.585,.0452) if lamp<4 else (.0194,.745,.162)
                colour.default_value = hue + (1,)
                threshold = .69+.042*(6-lamp)
                drive(strength,'default_value',-1,self.rig,self.rev,f'4.1 if value>={threshold:.3f} else 0')
        for slider in self.materials.weaves:
            drive(slider,'default_value',-1,self.rig,self.weave)
        for light in self.materials.running:
            drive(light,'default_value',-1,self.rig,self.running,'2.8*value')

    def detailed(self):
        body = runpy.run_path(str(BASE / 'body-blender.py'))
        cockpit = runpy.run_path(str(BASE / 'cockpit-blender.py'))
        components = {}
        def move(obj, bucket):
            self.scene.collection.objects.unlink(obj)
            self.collection(bucket).objects.link(obj)
            if obj.get('Component'):
                components.setdefault((bucket, obj['Component']), []).append(obj)
        for part in body['build_body'](self.chassis):
            move(part, '14 Coachwork / precision trim')
            part.parent = bpy.data.objects['Sprung mass']
        root, rotating, *parts = cockpit['build_cockpit'](self.chassis.car_id, positioned=True)
        microfibre(bpy.data.materials['RS992.Suede'],self.chassis.car_id==60)
        root.parent = bpy.data.objects['Driver / eye point']
        rotating.parent = bpy.data.objects['steering-wheel']
        rotating.matrix_basis = Matrix.Identity(4)
        for part in (root, rotating, *parts):
            move(part, '16 Steering wheel / precision trim' if part == rotating or part.parent == rotating
                 else '15 Instrument panel / precision trim')
        make_cabin(cockpit, self.chassis, root, move)
        from bpycar_running_gear import running_gear
        running_gear(self, cockpit, move)
        bpy.context.view_layer.update()
        for (bucket, label), parts in components.items():
            # Give every functional detail its own local pivot. To rotate a dial or
            # remove a lamp housing select its empty, keeping all finishes together.
            group = bpy.data.objects.new(label, None)
            self.collection(bucket).objects.link(group)
            group.parent = parts[0].parent
            group.empty_display_size = .014
            if 'Dial axis' in parts[0]:
                center = Vector(parts[0]['Dial axis'])
                knob = property_control(self.rig, label, -5., 5., 'Rotary grip index, positive clockwise. Centre legend stays fixed.')
                drive(group,'rotation_euler',1,self.rig,knob,'value*0.448798950513')
            elif 'Pedal pivot' in parts[0]:
                center = Vector(parts[0]['Pedal pivot'])
                pedal = property_control(self.rig, label, 0., 1., 'Pedal displacement from rest to full stroke.')
                drive(group,'rotation_euler',0,self.rig,pedal,'value*0.245' if label=='Accelerator' else 'value*0.161')
            else:
                bounds = np.array([part.bound_box[:] for part in parts]).reshape(-1, 3)
                center = Vector(((bounds.max(axis=0)+bounds.min(axis=0))*.5).tolist())
            if label=='PDK selector crown':
                group.parent = bpy.data.objects['PDK lever']
            group.location = center
            for obj in parts:
                obj.parent = group
                obj.data.transform(Matrix.Translation(-center))
        for stop in self.materials.stop:
            drive(stop,'default_value',-1,self.rig,'Brake pedal','1.25+4.75*min(value*8,1)')

    def finish(self):
        tools = self.collection('90 Studio / cameras and lights')
        configure_studio(self, tools, self.chassis)
        bpy.context.view_layer.update()
        bpy.ops.object.select_all(action='DESELECT')
        bpy.context.view_layer.objects.active = self.rig
        self.rig.select_set(True)
        for area in bpy.context.screen.areas:
            if area.type == 'PROPERTIES':
                area.spaces.active.context = 'OBJECT'
            if area.type != 'VIEW_3D':
                continue
            view = area.spaces.active
            view.overlay.show_floor = False
            view.overlay.show_axis_x = view.overlay.show_axis_y = False
            view.overlay.show_extras = False
            view.overlay.show_relationship_lines = False
            view.shading.color_type = 'MATERIAL'
            view.shading.show_cavity = True
            view.shading.cavity_type = 'BOTH'
            view.shading.curvature_ridge_factor = .91
            view.shading.curvature_valley_factor = .64
            view.shading.show_specular_highlight = True
            view.clip_start = .003
            view.clip_end = 250
            view.region_3d.view_perspective = 'PERSP'
            view.region_3d.view_location = (0, 0, .625)
            view.region_3d.view_distance = 5.13
            view.region_3d.view_rotation = self.scene.camera.rotation_euler.to_quaternion()
        for filename in ('bpycar.py', 'bpycar_details.py', 'bpycar_running_gear.py', 'bpycar_finish.py', 'bpycar_source.mjs', 'bpycar_geometry.js',
                         'bpycar_archive.js', 'bpycar_collect.mjs',
                         'body-blender.py', 'cockpit-blender.py', 'blender_assets.py', 'gt3.js', 'gt3-profile.js',
                         'gt3-detail.js', 'gt3-stripe.js', 'coachkit.js', 'rims.js', 'wheelBrake.js', 'roadTyre.js', 'panel-layers.js'):
            script = bpy.data.texts.new(filename)
            script.write((BASE / filename).read_text(encoding='utf-8'))
            script.use_fake_user = True
        guide = bpy.data.texts.new('00 - Model guide')
        guide.write(model_guide(self.chassis))
        guide.use_fake_user = True
        destination = BASE / 'blender-sources' / (NAMES[self.chassis.car_id] + '-complete.blend')
        destination.parent.mkdir(parents=True, exist_ok=True)
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(destination), compress=True, copy=True)



def make_cabin(module, chassis, parent, move):
    import math
    Part = module['Assembly']
    paint = {key: bpy.data.materials.get('RS992.' + key) for key in module['FINISHES']}
    if chassis.car_id == 60:
        paint['Carmine'] = bpy.data.materials['Touring / Silver thread']
    def install(pieces, label, hinge=None, owner=None):
        for obj in pieces.emit(owner if owner is not None else parent, paint, label + ' / '):
            obj['Component'] = label
            if hinge is not None:
                obj['Pedal pivot'] = module['blender_point'](hinge)
            move(obj, '17 Cabin / supporting structure')

    # Local eye space in millimetres. The instrument binnacle and air vents
    # sit behind the controls and meet the existing lower dashboard moulding.
    dash = Part()
    dash.at((0, -166, -639)).panel('Shadow', 493, 162, -64, 34, 44, 11, 7)
    dash.at((0, -245, -605)).panel('Suede', 526, 65, -93, 29, 20, 10, 6)
    dash.at((-248, -286, -588)).panel('Shadow', 104, 103, -80, 12, 21, 10, 5)
    dash.at((0, -211, -536), pitch=-.105).turned('Shadow', [(57, -59), (55, 2), (47, 24),
                                (33, 30), (31, 79), (29, 82)], 48, solid=True)
    dash.at((0, -211, -536), pitch=-.105).turned('Gunmetal', [(33, 28), (33, 31), (32.7, 32),
                                                 (30.8, 33), (30.7, 28)], 48)
    dash.at((360, -208, -646)).panel('Suede', 332, 215, -91, 45, 20, 15, 7)
    dash.at((739, -223, -613), yaw=-.088).panel('Suede', 424, 155, -128, 33, 27, 15, 6)
    dash.at((744, -236, -579), yaw=-.078).panel('Gunmetal', 408, 56, -32, 15, 6, 4, 5)
    dash.at((769, -366, -504), yaw=-.036).panel('Shadow', 443, 140, -72, 25, 25, 9, 6)
    dash.at((769, -369, -478), yaw=-.036).panel('Suede', 404, 128, -16, 6, 21, 4, 5)
    dash.at((770, -313, -472), yaw=-.036).panel('Gunmetal', 89, 8, -4, 4.5, 3.1, 1.8, 5)
    for east, half in ((638, 40.5), (-411, 84)):
        vent = dash.at((east, -241, -541))
        vent.surround('Shadow', 2*half + 21, 99, 21, [(0,-34), (.3,22), (2.2,27), (6,28), (9,24), (9,-30)], 6)
        for i in range(-2, 3):
            vent.at((i*half*.327, 11, 22)).panel('Shadow', 1.4, 67, -3, 4, .55, .4)
    # A continuous brow follows the exterior glass instead of an eye-camera plane.
    def brow(t, cross, height=0):
        e = 535 + t * 419
        u = .5*(1-math.cos(math.pi*cross))
        return (e, -108 - 34*t*t - 57*u + height, -727 + 86*t*t + 184*u)
    dash.skin('Suede', [[brow(i/26, j/14) for i in range(27)] for j in range(15)], closed=False)
    dash.seam(lambda v: brow(v, .83, .5), 60, normal=(0, .98, .19), radius=.64)
    for offset in (0, -4):
        dash.trace('Gunmetal', [(545+i*26, -197-16*(i/16)**2+offset, -554+25*(i/16)**2) for i in range(17)], 1.4, 7)
    # Inset right-side dashboard tweeter. Raised rings flank the perforated grille.
    grille = dash.at((839,-145,-606), yaw=-.063, pitch=-1.285)
    grille.turned('Shadow', [(40,-24),(39,3),(37,5),(36,6)], 60, solid=True)
    grille.turned('Gunmetal', [(38,4),(37.9,6.2),(37,7.4),(35.5,7.4),(35,6),(35,4)], 60)
    for row in range(-7, 8):
        for col in range(-7, 8):
            x,y=(col + (row % 2)*.5)*4.5, row*3.89
            if x*x+y*y > 32.4**2:
                continue
            grille.at((x,y,6)).turned('Suede', [(1.96,-.17),(1.96,.47),(1.27,.58),(1.17,-.12)], 8)
    install(dash, 'Fascia and steering column')

    tunnel = Part()
    # The high selector descends to the original seat rails with a rolled edge.
    stations = [(-577, -279, 129, 351), (-512,-300,108,344), (-418,-333,88,334),
                (-318,-367,90,334), (-259,-411,92,338), (-154,-465,101,352),
                (-53,-474,104,361), (111,-471,102,362), (297,-491,100,362), (416,-565,88,362)]
    def ring(depth, top, radius, center):
        outline = [(-1.05,-709),(-1,top-44),(-.992,top-22),(-.95,top-11),(-.88,top-5),
                   (-.76,top-1),(-.56,top),(0,top),(.56,top),(.76,top-1),(.88,top-5),
                   (.95,top-11),(.992,top-22),(1,top-44),(1.05,-709)]
        return [(center+width*radius, rise, depth) for width, rise in reversed(outline)]
    tunnel.skin('Suede', [ring(*station) for station in stations], caps=True)
    for side in (-1, 1):
        tunnel.trace('Shadow', [(center+.879*width*side, top-5, depth) for depth, top, width, center in stations], 3.34, 9, normal=(0,1,0))
        tunnel.trace('Gunmetal', [(center+.89*width*side, top-3.2, depth) for depth, top, width, center in stations[:6]], 1.48, 7, normal=(0,1,0))
    armrest = tunnel.at((362, -465, 137), pitch=-math.pi/2)
    armrest.panel('Shadow', 179, 292, -46, 14, 25, 10, 7)
    armrest.panel('Suede', 178, 288, 12, 38, 23, 10, 8)
    armrest.surround('Gunmetal', 176, 285, 23, [(0,10),(0,15),(1.9,15.9),(4,15),(5,10)], 7)
    for side in (-1, 1):
        for x in (65, 69):
            armrest.seam(lambda t: (side*x, -117+234*t,38.11), 41, radius=.6)
    armrest.at((0,144,15), pitch=-math.pi/2).panel('Gunmetal', 61,14,-8,7,5,3,5)
    holder = tunnel.at((353,-444,-102), pitch=-math.pi/2)
    holder.turned('Shadow', [(52, -20), (52, 3), (47, 6), (42, 6), (39, 3), (39,-9)], 56)
    holder.turned('Gunmetal', [(50, 3), (49, 6), (48, 7), (46, 7), (45, 4), (46,3)], 56)
    holder.turned('Shadow', [(39, -10), (39,-7), (37,-6)], 56, solid=True)
    for grip in range(3):
        holder.at((0,0,0), roll=grip*math.tau/3).at((0,38,-2)).panel('Suede', 19,10,-9,6,3,2,5)
    install(tunnel, 'Tunnel and armrest')

    pedals = Part()
    for position, width, height, angle in [((-203,-603,-690),78,179,-.46),((-31,-585,-686),121,75,-.26),((126,-586,-694),62,168,-.35)]:
        moving = Part()
        p = moving.at(position, pitch=angle)
        p.panel('Shadow', width+5,height+5,-26,1,13,3.2,6)
        p.panel('Gunmetal', width,height,0,6,11,2.1,6)
        rows = 8 if height>100 else 3
        for i in range(rows):
            y = (i-(rows-1)/2)*18
            for side in (-1,1):
                pad = p.at((side*width*.216, y, 0),roll=side*.089)
                pad.panel('Silver', width*.382,9.3,5,6.5,4, .8,5)
                pad.panel('Shadow', width*.354,7.8,6.2,9,3.2,1.15,5)
        if position[0]>-200:
            arm = p.at((0,53,-15),pitch=-.204)
            arm.panel('Shadow',25,165,-30,-7,6,3)
            arm.at((0,62,-18.5), yaw=math.pi/2).turned('Gunmetal',[(13.9,-15),(14.6,-14),(14.6,14),
                (13.9,15),(7.5,15),(7.5,-15)],28)
            hinge = arm.frame @ Vector((0,62,-18.5))
            base = pedals.at(hinge,yaw=math.pi/2)
            base.turned('Silver',[(7.49,-22),(7.49,22)],28,solid=True)
            for side in (-1,1):
                bracket = base.at((0,0,side*18.5))
                bracket.panel('Shadow',31,35,-3,3,11,1.85,5)
                bracket.at((0,32,0),roll=.35).panel('Gunmetal',26,52,-2.9,2.9,8,1.41,5)
                base.at((0,0,side*22),pitch=math.pi if side<0 else 0).turned('Gunmetal',
                            [(10.12,-1),(10.12,2.1),(8.84,3),(4.6,3),(4.27,1.1)],6,solid=True,smooth=False)
            install(moving,'Accelerator' if position[0]>0 else 'Brake pedal',hinge)
        else:
            install(moving,'Footrest')
    # Seat carriages follow the bucket, while the lower rail bolts stay fixed.
    eye_x,eye_h,eye_z = chassis.spec['eye']
    for seat in chassis.spec['seats']:
        shell = Part()
        centre = seat['center']*1000
        side = seat['side']
        for seam in seat['seams']:
            points = [Vector(point)*1000 for point in seam]
            for a,b in zip(points,points[1:]):
                shell.trace('Silver' if seat['touring'] else 'Carmine',
                            [a.lerp(b,.083),a.lerp(b,.45)+Vector((0,0,-.5)),a.lerp(b,.84)],
                            .64,5,normal=(0,0,1))
        for flank in (-1,1):
            frame = shell.at((centre+flank*157,274,-12),pitch=-math.pi/2)
            frame.panel('Gunmetal',34,337,-11,9,9,3.4,5)
            frame.panel('Shadow',22,321,5,21,7,2.6,5)
            for step in (-119,123):
                frame.at((0,step,15)).panel('Gunmetal',37,47,-7,15,7,2.2,5)
                frame.at((0,step,29)).turned('Silver',[(9.4,-1),(9.4,2),(8.22,3.4),(4.1,3.4),(3.9,1.2)],6,solid=True,smooth=False)
            if not seat['touring']:
                tab = shell.at((centre+flank*25,409,-17),pitch=-.22)
                tab.surround('Gunmetal',48,25,6,[(0,-6),(0,3),(1.11,5),(4,5),(5,4),(5,-6)],5)
                tab.at((0,-13,0),roll=flank*.43).panel('Silver',20,26,-3,3,4,1.3,4)
        if seat['touring']:
            release = shell.at((centre-side*218,391,53),pitch=-.54,roll=side*.231)
            release.panel('Shadow',31,72,-16,13,8,4,5)
            release.at((0,37,0),pitch=-math.pi/2).panel('Carmine',25,22,-8,4,4,2,5)
        else:
            release = shell.at((centre,393,-36),pitch=-.46)
            release.turned('Shadow',[(27,-8),(29,-4),(29,5),(26,8)],48,solid=True)
            release.turned('Gunmetal',[(24,6),(24,9),(23,10),(18,10),(17,6)],48)
            release.turned('Carmine',[(17,7),(17,10),(16,12)],36,solid=True)
            release.at((0,0,12),roll=-.2).panel('Gunmetal',34,9,-1,5,4,1.3,4)
        install(shell,seat['name']+' / runners and belts',owner=bpy.data.objects[seat['name']])
        center = centre - eye_x*1000
        for side in (-1, 1):
            rail=pedals.at((center+side*157,240-eye_h*1000,-12-eye_z*1000), pitch=-math.pi/2)
            rail.panel('Shadow', 38,518,-18,14,8,3.5,5)
            rail.panel('Gunmetal', 31,471,12,23,6,2.1,4)
            rail.panel('Shadow', 18,453,21,27,4,3.5,4)
            for pos in (-211,211):
                bolt=rail.at((0,pos,27))
                bolt.turned('Gunmetal', [(11,-2),(10.7,2),(9.9,3),(3.3,3),(3.2,-2)],24)
                bolt.turned('Silver', [(7,2),(7.2,6),(6.6,6.9),(4,6.9),(3.8,3)],6,smooth=False)
    install(pedals, 'Pedal hangers and seat runners')



def configure_studio(assembly, studio, chassis):
    import math
    scene = assembly.scene
    scene.render.engine = 'CYCLES'
    scene.render.resolution_x = 2560
    scene.render.resolution_y = 1440
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.cycles.samples = 96
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 7
    scene.cycles.transparent_max_bounces = 12
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.exposure = -.48
    world = bpy.data.worlds.new('Dusk / ambient')
    world.use_nodes = True
    background = world.node_tree.nodes.get('Background')
    background.inputs['Color'].default_value = (.33, .39, .49, 1)
    background.inputs['Strength'].default_value = .54
    scene.world = world

    # A lathed cyclorama provides a continuous horizon in both exterior views.
    xs = [(0.0, -.004), (4.1,-.004), (8.,-.004), (9.5, -.004)]
    xs += [(9.5 + 2.8*math.sin(i*math.pi/48), -.004 + 2.8*(1-math.cos(i*math.pi/48))) for i in range(1,25)]
    xs += [(12.3, 7), (12.3, 11)]
    stride = len(xs)-1
    vertices = [(0,0,-.004)]
    faces = []
    for i in range(160):
        a = i * math.tau/160
        vertices.extend((x*math.cos(a), x*math.sin(a), y) for x,y in xs[1:])
        start, end = i*stride+1, (i+1)%160*stride+1
        faces.append((0,start,end))
        faces.extend((start+j,start+j+1,end+j+1,end+j) for j in range(stride-1))
    floor = bpy.data.meshes.new('Cyclorama')
    floor.from_pydata(vertices, [], faces)
    floor.polygons.foreach_set('use_smooth', [True]*len(faces))
    floor.update()
    material = bpy.data.materials.new('Studio / graphite plaster')
    material.use_nodes = True
    finish = material.node_tree.nodes.get('Principled BSDF')
    finish.inputs['Base Color'].default_value = (.074,.085,.101,1)
    finish.inputs['Roughness'].default_value = .39
    floor.materials.append(material)
    obj = bpy.data.objects.new('Cyclorama / 24 m',floor)
    studio.objects.link(obj)
    obj.hide_set(True)

    def subject(title, data, location, aim):
        temp = bpy.data.objects.new(title,data)
        studio.objects.link(temp)
        temp.location = location
        temp.rotation_euler = (Vector(aim)-Vector(location)).to_track_quat('-Z','Y').to_euler()
        temp.hide_set(True)
        return temp

    def softbox(title, power, size, position, aim, color=(1,1,1)):
        data = bpy.data.lights.new(title,'AREA')
        data.energy = power
        data.color = color
        data.shape = 'RECTANGLE'
        data.size, data.size_y = size
        return subject(title,data,position,aim)

    softbox('01 Key / silk', 728, (5.4,1.95),(-3.05,2.3,4.53),(0,.68,.48),(1,.93,.85))
    softbox('02 Roof strip', 540, (4.65,.84),(.83,.14,5.66),(0,0,.41),(.87,.925,1))
    softbox('03 Door kicker', 482, (5.7,.42),(3.99,-.33,2.48),(0,0,.69),(.75,.835,1))
    softbox('04 Rear reflection', 730, (4.7,1.31),(-1.24,-4.65,3.07),(0,-1.04,.85),(1,.89,.78))
    softbox('05 Grille lift', 202,(2.48,.58),(.33,4.31,.72),(0,.23,.67),(.87,.91,1))
    softbox('06 Roof light', 4.2, (.38,.16),(.03,.024,1.198),(-.16,.52,.66),(1,.93,.87))
    softbox('07 Pedal fill', 1.6,(.27,.16),(-.33,.33,.58),(-.34,.71,.26),(.74,.861,1))
    for side, label in ((-1,'08 Left inspection strip'),(1,'09 Right inspection strip')):
        lamp=softbox(label,0,(.38,3.8),(side*1.79,.13,.28),(0,.17,1.93),
                     (.816,.914,1) if side==1 else (1,.937,.842))
        drive(lamp.data,'energy',-1,assembly.rig,assembly.lift,'165*max(0,value-0.38)')

    def camera(name, location, aim, lens):
        data = bpy.data.cameras.new(name)
        data.lens = lens
        data.clip_start = .009
        data.clip_end = 70
        data.display_size = .14
        data.passepartout_alpha = .91
        cam=subject(name, data, location, aim)
        cam.parent = assembly.platform
        return cam

    scene.camera = camera('A / Front three-quarter', (-5.24,5.82,2.09), (0,.08,.619), 51)
    camera('B / Rear three-quarter', (4.79,-5.85,1.61), (0,-.19,.69), 51)
    camera('C / Side profile', (-8.22,0,1.04), (0,0,.634), 54)
    x, y, z = chassis.spec['eye']
    camera('D / Driver', (x,-z-.049,y+.011), (x+.062,-z+.599,y-.148), 21)
    camera('E / Wheel and display', (x-.067,-z-.004,y-.052), (x-.006,-z+.45,y-.167), 36)
    camera('F / Front optic', (-1.092,2.7,1.045),(-.677,1.91,.654), 62)
    camera('G / Rear aero', (-1.32,-3.29,1.75), (.0,-1.971,1.047 if chassis.car_id!=60 else .857), 33)
    camera('H / Left front wheel', (-2.189,1.627,.58), (-.905,1.232,.341), 31)
    pivot = bpy.data.objects['FL / suspension']
    center = pivot.location.copy()
    camera('I / Brake and spindle',center+Vector((-.326,.258,.111)),center+Vector((-.038,0,.007)),23)
    camera('J / Undertray and drive unit',(-.32,-1.11,-1.68),(0,-.35,.151),17)
    camera('K / Steering switchgear',(x+.086,-z+.253,y-.227),(x+.092,-z+.414,y-.257),51)
    camera('L / Chronograph',(x+.249,-z+.352,y-.019),(x+.391,-z+.601,y-.045),49)


def model_guide(chassis):
    aero = {33: 'Wing position 从 -1 的空气制动到 0 的中立位，再到 1 的 DRS 开启。',
            60: 'Spoiler lift 从 0 的收回位到 1 的展开位。',
            61: 'PDK 车型使用固定尾翼。'}[chassis.car_id]
    dials = ('MODE、PASM、PTV+、ESC TC 四个旋钮可独立调整。DRS switch 单独控制按钮行程。'
             if chassis.car_id == 33 else 'MODE dial 调整方向盘右侧的驾驶模式旋钮。')
    return f'''APEX     /     {chassis.spec['name']}

整车可编辑场景

单位为米，车头朝 Blender 的 +Y，Z 轴向上。场景内已经打包仪表、按键与饰面贴图。
原车的车身面片尽量恢复为四边面，开孔和小零件保留原始三角面。
前后悬已按车长调整。方向盘及拨片属于同一转向轴。四个车轮各自保留悬架与轮轴。

车辆姿态

选择 00 / Vehicle controls，在对象属性底部的自定义属性中调整参数。
Steering angle 控制前轮转角，正值向右。Wheel travel 按行驶距离带动车轮旋转。
Ride height 控制簧上总成高度。Tachometer 控制转速指针，1 表示红线转速。
{aero}

饰面与灯光

Exposed carbon 设为 0 显示车漆，设为 1 显示车身复合材料区域的双斜纹织物。
范围来自原车网格的 Carbon reinforcement 顶点属性，可逐点编辑。材质请在着色器中调整。
Running lights 控制前灯光带。制动踏板会提高尾部灯带亮度。轮胎纹理名称中带有规格标记。
材质和灯光效果在材质预览或 Cycles 渲染视图中显示。

维修展示

Wheel removal FL、FR、RL、RR 分别对应左前、右前、左后、右后轮。数值 0 表示装好。
从 0 到 0.18 旋松中央锁止螺母，从 0.18 到 0.31 取下螺母，到 1 时轮组完全移出。
制动盘与轮毂轴端随轮轴旋转，卡钳和转向节安装在轮架上。将转向角设为 0，左前轮
移出后可切换到相机 I 查看刹车和轴端。Workshop lift 调到 1.85，切换相机 J 观看底盘。
轮辋与制动盘尺寸来自游戏车型。底板、轮心内部、悬架连接点和拆装行程为展示用近似值。
连杆两端使用原生 Stretch To 约束跟随车身和轮架。这些部件仅用于模型展示与摆姿。

驾驶室

{dials}
旋钮的调节单位是一格，正值顺时针。PDK paddle 负值拉动左拨片，正值拉动右拨片。
PDK selector 控制换挡杆。Accelerator 与 Brake pedal 分别控制油门与制动踏板。
Driver seat 和 Passenger seat 以毫米为单位分别调节左右座椅，正值为前移。
Lap seconds 设置计时秒针，Tachometer 还会依次点亮转速表左右两排换挡灯。
数字屏幕保留生成时的静态画面。可对上述自定义属性插入关键帧。

场景组织

01 至 06 是车身、外饰、进气、玻璃、灯光及空气动力学组件。
07 至 09 包含座椅、座舱、方向盘和拨片。10 至 13 是独立的四组车轮。
14 至 17 收纳附加的车身、座舱和方向盘零件。18 包含底板、举升点和动力传动细节。
19 是分车轮设置的悬架与轮端附件。90 Studio 含摄影棚和十二台相机。
相机 A 至 C 用于外观，D 和 E 用于驾驶视角，F 至 H 用于车灯、尾翼和车轮特写，
I 和 J 用于拆轮和举升后的细节，K 和 L 用于方向盘控件与中控台计时器。
摄影棚在普通视口中隐藏，渲染时启用。可在大纲中打开眼睛图标来调整灯光或相机。

源文件

此文件可直接编辑。文本编辑器中保存了建模脚本。
使用 APEX 工作目录中的本地依赖、Edge 和 Python bpy 4.5 可重新生成车辆。
命令为 python bpycar.py {chassis.car_id}
'''


def assemble(car_id):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    chassis = car_source(car_id)
    source = Assembly(chassis)
    source.original()
    source.detailed()
    source.finish()


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else sys.argv[1:]
    selected = [int(k) for k in args] if args else list(NAMES)
    collect(selected)
    for car_id in selected:
        assemble(car_id)

