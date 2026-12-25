"""Editable running gear in millimetres, referenced to the original wheel carriers.

The ring hardware, splines, and pickup locations are authoring additions. Arm and
undertray layouts are visual approximations rather than service dimensions.
"""
import math
import bpy
from mathutils import Matrix, Vector


COAT = {
    'Casting': (0x55595F, .68, .416),
    'Machined': (0x9CA6B0, .83, .264),
    'Anodised': (0x30343C, .68, .265),
    'Titanium': (0x8C7E71, .71, .398),
    'Fastener': (0x696974, .79, .232),
    'Rubber': (0x111318, .013, .79),
    'Undertray': (0x1F2329, .2, .43),
    'Inner liner': (0x13161B, .16, .64),
    'Kevlar': (0xBA9454, .115, .54),
    'Damping': (0x9D2225, .36, .31),
    'Lock stripe': (0xFFB914, .07, .31),
}


def coatings(channel):
    library = {}
    for label, (colour, metal, rough) in COAT.items():
        m = bpy.data.materials.new('992 / ' + label)
        m.use_nodes = True
        graph = m.node_tree
        inputs = graph.nodes.get('Principled BSDF').inputs
        tint = tuple(channel(colour >> shift & 255) for shift in (16,8,0))+(1,)
        m.diffuse_color = tint
        m.metallic, m.roughness = metal, rough
        inputs['Base Color'].default_value = tint
        inputs['Metallic'].default_value = metal
        inputs['Roughness'].default_value = rough
        if label in ('Casting', 'Undertray', 'Inner liner', 'Kevlar'):
            tex = graph.nodes.new('ShaderNodeTexCoord')
            tex.location = -915,-168
            grain = graph.nodes.new('ShaderNodeTexNoise')
            grain.location = -683,-168
            grain.inputs['Scale'].default_value = 654 if label == 'Casting' else 362
            grain.inputs['Detail'].default_value = 2.5
            bump = graph.nodes.new('ShaderNodeBump')
            bump.location = -345,-192
            bump.inputs['Distance'].default_value = .00034
            bump.inputs['Strength'].default_value = .313 if label == 'Casting' else .19
            graph.links.new(tex.outputs['Object'], grain.inputs['Vector'])
            graph.links.new(grain.outputs['Fac'], bump.inputs['Height'])
            graph.links.new(bump.outputs[0], inputs['Normal'])
        library[label] = m
    return library


def matrix_at(start, end):
    delta = Vector(end)-Vector(start)
    rot = Vector((0,0,1)).rotation_difference(delta.normalized())
    return Matrix.Translation(start) @ rot.to_matrix().to_4x4()


def beam(frame, start, end):
    return type(frame)(frame.batches, frame.frame @ matrix_at(start, end)), (Vector(end)-Vector(start)).length


def rod(frame, start, end, radius, finish='Casting', segments=20, collars=True):
    local, length = beam(frame, start, end)
    r = radius
    local.turned(finish, [(r*.91,0),(r,1.1),(r,length-1.1),(r*.91,length)], segments, solid=True)
    if collars:
        for z in (1.55,length-4.61):
            local.turned('Fastener', [(r-.3,z-.26),(r+.8,z),(r+1.3,z+.59),(r+1.3,z+2.3),
                           (r+.78,z+2.86),(r-.3,z+3.16)], segments)


def joint(frame, location, axis=(0,1,0), radius=12):
    anchor = Vector(location)
    d = Vector(axis).normalized()
    local, extent = beam(frame,anchor-13*d,anchor+13*d)
    r = radius
    local.turned('Anodised', [(r*.76,0),(r,2),(r,21),(r*.83,23),(r*.51,23),(r*.51,0)], 28)
    local.turned('Rubber', [(r*.78,1),(r*.76,23.6),(r*.69,24.8),(r*.38,24.8),(r*.38,1)], 28)
    local.turned('Machined', [(r*.54,-1),(r*.54,26),(r*.43,26.8),(r*.38,26),(r*.38,-1)], 22)
    local.turned('Fastener', [(r*.47,25),(r*.43,30),(r*.39,31),(r*.26,31),(r*.24,29)], 6, smooth=False)


def fastener(frame, radius=5.5):
    r=radius
    frame.turned('Anodised', [(r*1.56,-2.2),(r*1.6,.11),(r*1.43,.82),(r*1.16,.82),(r*.74,.33),(r*.74,-2)],20)
    frame.turned('Fastener', [(r,0),(r*1.06,1.56),(r*.92,2.04),(r*.49,2.04),(r*.41,1.53),(r*.41,-1)],16)
    frame.turned('Rubber', [(r*.47,1.85),(r*.39,1.3),(r*.21,.8)],6,solid=True,smooth=False)


def centre_hardware(frame, hoop, spindle, info, side, rs):
    face = 1000*info['plane']+85
    rim = 1000*info['rim']
    spokes = info['spokes']
    lock = frame.at((side*face,0,0),yaw=side*math.pi/2)
    lock.turned('Fastener',[(17.25,1.7),(17.49,2.27),(17.41,2.56),(16.73,2.57),
                            (16.25,2.3),(16.1,1.6)],72)
    lock.turned('Anodised',[(29.86,4.61),(29.66,5.07),(29.39,5.23),(29.09,5.22),
                            (28.71,4.91),(28.62,4.53)],96)
    lock.turned('Machined',[(23.52,3.67),(23.47,4.77),(23.02,4.89),(22.46,4.62),
                            (22.3,3.98),(22.3,3.41)],72)
    # Witness marks on alternating broached teeth and the recessed cap seat.
    for index in range(12):
        key = lock.at((0,0,0),roll=index*math.pi/6)
        key.at((0,26.16,4.91)).panel('Lock stripe' if index == 0 else 'Casting',
            1.37 if index == 0 else .78, 3.33 if index == 0 else 2.14,-.25,.32,.36,.15,2)
        for shift in (-1,1):
            local = key.at((shift*2.15,32.05,4.87),roll=-shift*.35)
            local.panel('Anodised',2.7,.54,-.4,.29,.22,.13,2)
    if not rs:
        cap = lock.at((0,0,3.13))
        # Enamel badge made from nested closed outlines. Its facets remain editable.
        def escutcheon(color, size, height):
            shape = [(0,-13),(4,-10.5),(7,-7),(8,-3),(8.7,8),(4,9),(0,9.4),(-4,9),
                     (-8.7,8),(-8,-3),(-7,-7),(-4,-10.5)]
            cap.skin(color,[[(x*size*m,y*size*m+1.3,h) for x,y in shape]
                         for m,h in ((1,height-.47),(1,height-.11),(.966,height))],caps=True)
        escutcheon('Kevlar',1,.57)
        escutcheon('Anodised',.91,.78)
        emblem = cap.at((0,1.4,.72))
        for s in (-1,1):
            for i in range(3):
                emblem.at((s*4.32, s*(4.21-1.65*i),0)).panel('Damping' if i!=1 else 'Kevlar',4.6,1.14,0,.29,.42,.13,2)
            emblem.at((s*4,-s*3.67,0)).panel('Kevlar',4,4.15,0,.27,.63,.13,2)
        emblem.panel('Titanium',4.57,7.04,.18,.61,1.36,.19,4)
        emblem.trace('Rubber',[(-.93,-1.87,.73),(.63,-.92,.73),(-.4,.34,.73),(.84,1.43,.73)],.39,5)
    # The hub pilot and male spindle stay on the brake bell. The removable
    # carrier fits over a 49 mm register, shoulder to shoulder at face -49.
    stem = spindle.at((side*face,0,0),yaw=side*math.pi/2)
    stem.turned('Machined',[(24.53,-96),(24.53,-49.2),(24.57,-33.4),(24.02,-31.9),
                (22.21,-31.2),(21.77,-30.1),(21.77,-12.4),(21.26,-11.6),(20.49,-11.4),
                (19.82,-12.3),(19.82,-18),(16.4,-21),(12.87,-31),(12.87,-91),(23.63,-96)],72)
    stem.turned('Anodised',[(16.72,-38),(16.72,-22.4),(16.3,-21.36),(13.48,-21.34),
                (12.31,-21.97),(12.31,-28.4),(8.89,-33.7)],36,solid=True)
    stem.turned('Fastener',[(12.16,-33.2),(12.16,-22.6),(11.04,-19.5),(8.72,-19.5),
                (8.3,-21.14),(8.3,-27.4)],12,smooth=False)
    for i in range(5):
        phase = math.tau*i/5
        dowel = stem.at((0,0,0),roll=phase).at((0,39.3,-53))
        dowel.turned('Fastener',[(5.73,0),(5.73,4),(5.3,5),(5.3,10.9),(4.74,11.64),
                      (2.61,11.64),(2.5,11.1),(2.5,9.44)],24,solid=True)
    # Continuous helical ridges with tapered lead-in at both ends.
    def ridge(step):
        t = step/432
        angle = side*t*math.tau*9
        r = 21.91-.63*max(0,1-22*min(t,1-t))
        return (r*math.cos(angle), r*math.sin(angle), -30.1+17.8*t)
    stem.trace('Titanium',[ridge(i) for i in range(433)],.572,6,normal=(0,0,1))
    # Hollow wheel boss replaces the otherwise solid driving-model centre.
    lock = hoop.at((side*face,0,0),yaw=side*math.pi/2)
    reach = 51 if rs else 66
    # The back of each sector has a blind, chamfered drive-pin socket. The
    # outer ring is shared with the turning profile at 16 intervals per sector.
    section=[(reach-1.62,-49),(reach,-47.61),(reach,-25.1),(reach-1.54,-23.91),
             (37,-23.91),(26.6,-22.84),(24.92,-24.31),(24.92,-48.35),(25.41,-49)]
    lock.skin('Casting',[[(radius*math.cos(math.tau*i/80),radius*math.sin(math.tau*i/80),depth)
                          for i in range(80)] for radius,depth in section])
    for k in range(5):
        sector=lock.at((0,0,0),roll=math.tau*k/5)
        def arc(r,d):
            return [(r*math.sin(math.tau*i/80),r*math.cos(math.tau*i/80),-49) for i in range(8*d,-9*d,-d)]
        def edge(s):
            row=[]
            for j in range(1,11):
                t=(j if s<0 else 11-j)/11
                radius=(1-t)*(reach-1.62)+t*25.41
                row.append((s*radius*math.sin(math.pi/5),radius*math.cos(math.pi/5),-49))
            return row
        outer=arc(reach-1.62,1)+edge(-1)+arc(25.41,-1)+edge(1)
        angles=[math.atan2(y-39.3,x) for x,y,z in outer]
        def socket(radius,z):
            return [(radius*math.cos(a),39.3+radius*math.sin(a),z) for a in angles]
        sector.skin('Casting',[outer,socket(6.38,-49)],smooth=False,flip=True)
        sector.skin('Machined',[socket(6.38,-49),socket(5.67,-48.19),socket(5.67,-39),
                                 socket(5.2,-38.57)],flip=True)
        sector.at((0,39.3,-40)).turned('Anodised',[(5.81,1.31),(5.81,1.96)],32,solid=True)
    lock.turned('Anodised',[(25.2,-27.1),(42.4,-27.1),(43,-25),(43,-16.3),
                 (41.57,-15.32),(26.81,-15.32),(24.77,-17.47),(24.77,-26.6)],80)
    lock.turned('Machined',[(24.82,-44),(24.69,-42.7),(24.7,-19.1),(24.91,-17.2),
                 (26.2,-15.18),(26.24,-16.68)],72)
    # Captive valve cap and lock washer. The existing valve body stays in place.
    angle = math.pi/spokes
    cap = lock.at((-side*math.sin(angle)*(rim-22),math.cos(angle)*(rim-22),-1.52))
    cap.turned('Anodised', [(3.46,-.23),(3.28,.24),(2.92,.44),(2.54,.44),(2.39,.04)], 32)
    cap.turned('Fastener', [(2.65,-.35),(2.46,.34),(2.2,.47)], 32, solid=True)
    # Two formed witness grooves on each rolled outer rim.
    for radial,offset in ((rim-3.25,-3.15),(rim-2.46,-2.98)):
        lock.turned('Anodised' if rs else 'Machined', [(radial+.32,offset-.39),(radial+.28,offset+.09),
                    (radial+.11,offset+.27),(radial-.12,offset+.22),(radial-.21,offset-.21)],128)
    for i in range(3):
        key = lock.at((0,0,0), roll=side*(angle+.058*i-.058))
        key.at((0, rim-7.1,-4.25)).panel('Titanium',5,1.15,-.78,.35,.52,.2,3)


def upright(frame, info, side):
    plane = info['plane']*1000
    back = plane - info['thickness']*1000
    rotor = info['rotor']*1000
    front = info['corner'].startswith('F')
    aft = 1 if front else -1
    axis = frame.at((0,0,0),yaw=side*math.pi/2)
    # Inboard bearing face seats against the turned 43 mm collar in wheelBrake.js.
    axis.turned('Casting',[(48,back-76),(50,back-68),(55,back-47),(55,back-28),(49,back-23),
              (42,back-21),(37,back-16),(29,back-13),(22,back-11),(22,back-76)],56)
    axis.turned('Anodised',[(53,back-25),(54.7,back-22),(54.1,back-20),(48,back-19),
              (44,back-16),(42,back-14),(40,back-24)],56)
    axis.turned('Machined',[(39,back-78),(41,back-75),(41,back-66),(38,back-62),(25,back-61),
              (24,back-77),(25,back-79)],48)
    # Shield sweeps around the open side, leaving the fixed caliper unobstructed.
    arc_center = side*aft*math.pi/2
    axis.turned('Anodised',[(83,back-12),(93,back-15),(rotor-12,back-15),
             (rotor-2,back-8),(rotor+2,back-7.8),(rotor+2,back-10),(rotor-11,back-18),
             (92,back-18),(83,back-15)],68,span=(arc_center-2.31,arc_center+2.31))
    for angle in (-2,-1.25,-.51,.51,1.25,2):
        lug = axis.at((0,0,0), roll=arc_center+angle)
        lug.at((119,0,back-18)).panel('Casting', 57,8,-3,.28,3.7,1.09,3)
        fastener(lug.at((95,0,back-18),pitch=math.pi),4.25)
    for shift in (-1,1):
        # Cast fork ties the hub to the upper and lower spherical joints.
        lower = shift < 0
        anchor = -104 if lower else -112
        anchor_y = -124 if lower else 134
        rod(frame,(side*(back-37),shift*24,0),(side*anchor,anchor_y,0),23,'Casting',24)
        rod(frame,(side*(back-45),shift*19,4),(side*(back-32),shift*70,aft*(rotor-67)),14.4,'Casting',20)
        rod(frame,(side*(back-32),shift*70,aft*(rotor-67)),(side*(back-10),shift*77,aft*(rotor-42)),12,'Machined',16)
        joint(frame,(side*anchor,anchor_y,0),(0,1,0),19)
    # Braided brake hose, guide ferrules and bleeder cap on the fixed assembly.
    line=[(side*(back-13),67,aft*(rotor-17)),(side*(back-48),67,aft*(rotor-22)),
          (side*(back-70),81,aft*(rotor-42)),(side*(-104),99,aft*92),
          (side*(-110),136,aft*58),(side*(-128),151,aft*55),(side*(-153),163,aft*42)]
    frame.trace('Rubber',line,5.3,9,normal=(0,1,0))
    rod(frame,line[0],line[1],7.1,'Titanium',12)
    rod(frame,line[-2],line[-1],6.84,'Machined',12)
    rod(frame,(side*(back+5),89,aft*(rotor-26)),(side*(back+3),112,aft*(rotor-29)),4.8,'Fastener',12)
    rod(frame,(side*(back+3),108,aft*(rotor-29)),(side*(back+2),118,aft*(rotor-30)),6.13,'Rubber',12,False)



def connecting_arm(make, start_object, start, end_object, end, name, size, style='wishbone'):
    # The endpoints live in different frames. Stretch To drives length and the
    # local Y axis from their relationship, without Python update callbacks.
    collection, Part, materials, coordinates = make
    first, last = Vector(coordinates(start)), Vector(coordinates(end))
    span = (end_object.matrix_world @ last - start_object.matrix_world @ first).length
    def pivot(label, owner, location):
        anchor = bpy.data.objects.new(name + label, None)
        anchor.empty_display_type = 'PLAIN_AXES'
        anchor.empty_display_size = .012
        anchor.parent = owner
        anchor.location = location
        collection.objects.link(anchor)
        return anchor
    base = pivot(' / outer', start_object, first)
    target = pivot(' / inner', end_object, last)
    length = span * 1000
    tube = Part().at((0,0,0))
    rod_axis = tube.at((0,0,0))
    # Three local -Z becomes Blender +Y.
    rod_axis = rod_axis.at((0,0,0), pitch=math.pi)
    if style == 'damper':
        rod_axis.turned('Machined',[(size*.38,0),(size*.43,2),(size*.43,length*.766),(size*.41,length*.77)],24,solid=True)
        rod_axis.turned('Anodised',[(size,.34*length),(size*1.09,.352*length),(size*1.09,.916*length),
            (size,.94*length),(size*.7,length)],32,solid=True)
        for fraction in (.084,.817):
            h = fraction*length
            rod_axis.turned('Casting',[(size*1.31,h),(size*1.94,h+2),(size*2.05,h+4),(size*2.02,h+8),
                               (size*1.76,h+9),(size,h+8),(size*.71,h)],36)
        coil = []
        for k in range(177):
            t=k/176
            a=math.tau*(6*t+.125)
            progress=t-.13*math.sin(t*math.tau)
            coil.append((size*1.674*math.cos(a),size*1.674*math.sin(a),length*(.118+.691*progress)))
        rod_axis.trace('Damping',coil,5.75,8,normal=(0,0,1))
        for fraction in (.392,.413,.434,.455,.476,.497):
            z=length*fraction
            rod_axis.turned('Titanium', [(size,z),(1.144*size,z+1),(1.144*size,z+2.22), (size,z+3.5)],28)
    elif style == 'drive':
        rod_axis.turned('Casting',[(size,0),(size,length)],28,solid=True)
        for end in (0,1):
            joint_axis = rod_axis.at((0,0,length*end),pitch=math.pi*end)
            joint_axis.turned('Anodised',[(size*2.39,-3),(size*2.54,0),(size*2.54,32),
                    (size*2.38,39),(size*1.66,41),(size*1.53,20)],36,solid=True)
            profile=[(size*2.38,33)]
            for i in range(6):
                r=size*(2.34-.209*i)
                profile.extend([(r,36+10*i),(r+1.6,38+10*i),(r+1.6,40+10*i),
                                (r-1.85,43+10*i),(r-4,45+10*i)])
            profile.extend([(size*1.13,98),(size*1.13,105),(size*.94,106)])
            joint_axis.turned('Rubber',profile,40,solid=True)
            for z,r in ((33,size*2.43),(98,size*1.19)):
                joint_axis.turned('Machined',[(r-2,z),(r,z+.4),(r+.37,z+1),(r+.37,z+4.2),
                                               (r,z+4.8),(r-2,z+5)],32)
    else:
        rod_axis.turned('Titanium' if style=='track' else 'Casting',[(size*.83,0),(size*1.17,5.9),
                 (size*1.27,14),(size,32),(size*.78,length*.34),(size*.83,length*.735),
                 (size*1.13,length-24),(size*1.26,length-13),(size*1.18,length-3),(size*.88,length)],20,solid=True)
        for z in (12, length-21):
            r=size*1.284
            rod_axis.turned('Anodised',[(r-2,z),(r+1,z+.7),(r+1,z+6),(r-2,z+7)],24)
        if style == 'track':
            for z in (35,44):
                rod_axis.turned('Machined',[(size*.9,z),(size*1.43,z+.6),(size*1.41,z+6),
                                 (size*.96,z+7)],6,smooth=False)
        else:
            rod_axis.trace('Machined',[(size*.99,0,27),(size*.83,0,length*.34),(size*.89,0,length*.735),
                                        (size*1.15,0,length-24)],1.38,6,normal=(1,0,0))
    for obj in tube.emit(base, materials, name + ' / '):
        bpy.context.scene.collection.objects.unlink(obj)
        collection.objects.link(obj)
    track = base.constraints.new('STRETCH_TO')
    track.name = 'Maintain joint contact'
    track.target = target
    track.volume = 'NO_VOLUME'
    track.rest_length = span
    track.keep_axis = 'SWING_Y'


def pickup_points(gear, info, armature, Part, materials, parent, pivot, side, collection):
    corner = info['corner']
    front = corner[0] == 'F'
    center = pivot.location
    corner_x, corner_y, corner_z = center.x*1000, center.z*1000, -center.y*1000
    fixed = Part()
    mount = Part()
    def run(label, source, target, size, kind='wishbone'):
        destination = (side*target[0],corner_y+target[1],corner_z+target[2])
        start = (side*source[0],source[1],source[2])
        connecting_arm(gear, pivot, start, parent, destination, corner + ' / ' + label, size, kind)
        joint(fixed,destination,(0,0,1),size*1.30)
        # Mounting boss extends to the inboard frame, so the end of each arm
        # remains seated through the full range of wheel movement.
        if kind != 'drive':
            boss = fixed.at(destination)
            boss.panel('Anodised',47,43,-22,17,12,4.5,5)
            rod(fixed,destination,(side*(target[0]-59),corner_y+target[1]-37,corner_z+target[2]),size*1.28,'Casting',16)
    run('Lower leading link', (-104,-124,0),(354,-106,-187),14.4)
    run('Lower trailing link',(-104,-124,0),(378,-106,174),14.4)
    if front:
        run('Upper leading link',(-112,134,0),(425,139,-121),12.3)
        run('Upper trailing link',(-112,134,0),(438,149,126),12.3)
        run('Steering link',(-111,-44,-111),(376,-24,-173),9.3,'track')
        rod(mount,(-side*85,-22,0),(-side*111,-44,-111),15,'Casting',18)
        joint(mount,(-side*111,-44,-111),radius=14)
    else:
        run('Camber link',(-112,134,0),(421,141,-126),12.1)
        run('Upper control link',(-112,134,0),(376,162,145),13.84)
        run('Toe link',(-129,19,97),(339,-11,132),9.61,'track')
        rod(mount,(-side*77,4,0),(-side*129,19,97),14,'Casting',18)
        joint(mount,(-side*129,19,97),radius=13)
        run('Half shaft',(info['plane']*1000-info['thickness']*1000-64,0,0),(136,8,27),18.46,'drive')
    damper_x = -174 if front else -203
    damper_z = 49 if front else -52
    run('Spring damper', (damper_x,-103,damper_z),(516,242,damper_z+31),21.56,'damper')
    rod(mount,(-side*104,-124,0),(side*damper_x,-103,damper_z),20,'Casting',18)
    joint(mount,(side*damper_x,-103,damper_z),(0,0,1),21)
    rod(fixed,(side*354,corner_y-106,corner_z-187),(side*378,corner_y-106,corner_z+174),28,'Anodised',16)
    rod(fixed,(side*373,corner_y-97,corner_z-109),(side*425,corner_y+154,corner_z-121),19,'Casting',18)
    rod(fixed,(side*373,corner_y-97,corner_z+128),(side*423,corner_y+151,corner_z+126),19,'Casting',18)
    rod(fixed,(side*425,corner_y+154,corner_z-121),(side*423,corner_y+151,corner_z+126),21,'Anodised',18)
    rod(fixed,(side*425,corner_y+151,corner_z+42),(side*516,corner_y+242,corner_z+damper_z+31),26,'Casting',18)
    for obj in fixed.emit(parent,materials,corner+' / Chassis joints / ')+mount.emit(pivot,materials,corner+' / Steering joint / '):
        bpy.context.scene.collection.objects.unlink(obj)
        collection.objects.link(obj)



def floor_parts(Part, install, chassis, parent):
    # Frame faces down, local Y points aft. Preserve ground clearance and keep
    # the moving wheel envelopes free at full steering lock.
    width = .465*chassis.width*1000
    def at_floor():
        result=Part()
        return result, result.at((0,84.5,0),pitch=math.pi/2)
    def trim(label, component):
        install(component, parent, label, '18 Chassis / floor and powertrain')
    center, deck = at_floor()
    deck.panel('Undertray',width*2+2,1550,-33,3.42,35,5,8)
    for side in (-1,1):
        edge=deck.at((side*(width+126),0,0))
        edge.panel('Inner liner',266,1455,-48,3.25,25,5,8)
        edge.panel('Undertray',251,1425,-11,5.74,22,3.2,7)
        for i in (-1,0,1):
            edge.at((i*61,0,0)).panel('Anodised',22,1224,4.1,10.22,10.8,3.7,5)
        rail=deck.at((side*(width+278),0,0))
        rail.panel('Anodised',57,1410,-68,-10,16,7,6)
        for rise in (-628,596):
            base=rail.at((0,rise,-14))
            base.panel('Casting',69,79,0,13,12,2.5,5)
            base.panel('Rubber',59,68,11,19,11,3,6)
            for i in (-1,0,1):
                base.at((0,i*16,18)).panel('Inner liner',43,4.6,0,2,2,.78,3)
        for x in (width-34,width+229):
            for j in range(7):
                fastener(deck.at((side*x,(j-3)*222,4 if x<width else 6)),6.3)
        for i in range(3):
            deck.at((side*(174+i*75),0,2)).panel('Inner liner',26,1318-i*61,0,6,12,4,5)
    deck.surround('Anodised', 227,1193,42,[(0,2),(1.8,5.2),(4.2,6.6),(7,6),(9,4),(10,1)],7)
    deck.panel('Inner liner',191,1164,-8,4,32,5,7)
    for n in (-1,0,1):
        deck.at((n*44,0,4)).panel('Titanium',16,1062,-1,4.1,7.4,2.1,5)
    for z in (-542,-191,190,541):
        deck.at((0,z,9)).panel('Casting',256,23,-6,3.2,7,2.4,4)
        for s in (-1,1):
            fastener(deck.at((s*116,z,12)))
    trim('Centre floor, channels and jack pads',center)
    front, bumper = at_floor()
    front_mount=bumper.at((0,-1217,0))
    front_mount.panel('Undertray',width*2-9,879,-24,3.64,79,5.2,7)
    for side in (-1,1):
        channel = front_mount.at((side*238,-51,0),roll=side*.09)
        channel.surround('Anodised',179,483,61,[(0,2),(1,6),(4,7.9),(8,8),(11,5),(12,2)],7)
        channel.panel('Inner liner',158,467,-1,4.38,53,3.4,7)
        for i in range(7):
            blade=channel.at((0,-169+i*54,2.4),pitch=.071)
            blade.panel('Undertray',142,31,1.7,7.6,5,2.4,5)
            blade.at((0,-14,7.1)).panel('Casting',137,2.67,-.5,1.2,1,.65,3)
        for z in (-374,-222,13,228,397):
            fastener(front_mount.at((side*(width-61),z,3.64)))
        nose=bumper.at((side*302,-1774,0),roll=side*.024)
        nose.panel('Inner liner',618,216,-29,2.9,59,4,7)
        for x in (-206,-63,78,209):
            fastener(nose.at((x,-66,3.2)),4.9)
    trim('Front floor and brake cooling louvres',front)

    rear, pan = at_floor()
    cradle = pan.at((0,1257,0))
    cradle.panel('Undertray',width*2-42,948,-25,3.2,58,4,7)
    bell = cradle.at((0,159,3))
    bell.surround('Titanium',583,581,81,[(0,-2),(1,2),(4,4.6),(11,4.6),(14,4),(16,1)],8)
    bell.panel('Casting',551,553,-4,3.4,71,4.2,7)
    for i in range(-10,11):
        line=bell.at((i*24,7,3))
        line.panel('Titanium',7.1,486-abs(i)*4.7,-.3,6.6,3.5,2.5,4)
    for side in (-1,1):
        beam = cradle.at((side*346,11,0))
        beam.panel('Anodised',60,817,-77,10.2,21,6,6)
        for j in (-386,-189,0,193,387):
            fastener(beam.at((0,j,10.4)),7.3)
        for j in range(6):
            fastener(bell.at((side*282,-193+77*j,4.4)),4.25)
        arm=cradle.at((side*178,-258,4),roll=-side*.421)
        arm.panel('Anodised',346,42,-2,9.1,13,4,5)
        for s in (-1,1):
            fastener(arm.at((s*146,0,9.2)),6)
        # Cast split crankcase, gearbox ribs and two output flanges.
        drive=rear.at((0,384,1257),yaw=side*math.pi/2)
        drive.turned('Casting',[(108,0),(106,61),(94,80),(81,108),(80,117),(66,124),(58,139),(44,146)],56,solid=True)
        for i in range(12):
            bolt=drive.at((0,0,0),roll=i*math.pi/6)
            bolt.at((0,89,73)).panel('Titanium',11,29,-53,12,4,2,4)
            fastener(bolt.at((0,70,120)),4.8)
    block=rear.at((0,368,1291))
    block.turned('Casting',[(93,-366),(102,-323),(126,-282),(132,-110),(129,42),
          (114,118),(131,210),(121,283),(118,335)],48,solid=True)
    for z in range(-304,52,47):
        block.turned('Anodised',[(113,z-9),(132,z-4),(137,z),(131,z+5),(116,z+8)],48)
    trim('Rear cradle and cooling fins',rear)


def running_gear(assembly, module, move):
    Part = module['Assembly']
    paint = coatings(module['linear_channel'])
    parent = bpy.data.objects['Sprung mass']
    bpy.context.view_layer.update()
    def install(frame, owner, label, target):
        for obj in frame.emit(owner, paint, label+' / '):
            obj['Component'] = label
            move(obj, target)
    floor_parts(Part,install,assembly.chassis,parent)
    for info in assembly.chassis.spec['hardware']:
        corner = info['corner']
        pivot = bpy.data.objects[corner+' / suspension']
        wheel = bpy.data.objects[corner+' / Removable wheel']
        nut = bpy.data.objects[corner+' / Centre nut']
        bell = bpy.data.objects[corner+' / Disc and bell']
        collection = assembly.collection('19 Suspension / '+corner)
        label = f'{corner} / '
        side = -1 if corner[1]=='L' else 1
        carrier = Part()
        upright(carrier, info, side)
        install(carrier,pivot,label+'Upright and brake hose',collection.name)
        lock, trim, shaft = Part(), Part(), Part()
        centre_hardware(lock,trim,shaft,info,side,assembly.chassis.car_id==33)
        install(lock,nut,label+'Centre lock trim',collection.name)
        install(trim,wheel,label+'Wheel boss, valve and rim trim',collection.name)
        install(shaft,bell,label+'Hub pilot and spindle',collection.name)
        pickup_points((collection,Part,paint,module['blender_point']),info,assembly,Part,paint,parent,pivot,side,collection)

