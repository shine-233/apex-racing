"""Physical finishes for editable 992 scenes. All distances here are in metres."""
import bpy
import numpy as np
from pathlib import Path


def twill_atlas():
    """A periodic two-over, two-under weave. R is albedo, G roughness and B height."""
    name = '992 / two by two twill'
    existing = bpy.data.images.get(name)
    if existing is not None:
        return existing
    size = 384
    v, u = (np.indices((size, size), dtype=np.float32) + .5) / 48
    under = (np.floor(u) - np.floor(v)) % 4 < 2
    across = np.where(under, u, v) % 1
    length = np.where(under, v, u)
    # Flattened carbon tows with rounded edges and fine longitudinal strands.
    crown = np.clip(1 - abs(2 * across - 1) ** 4, 0, 1) ** .53
    fibril = .5 + .5 * np.cos(np.pi * 2 * (across * 12 + .059 * np.sin(np.pi * .5 * length)))
    roll = np.where(under, .68, .91) * (.92 + .08 * np.cos(np.pi * length))
    pixels = np.ones((size, size, 4), dtype=np.float32)
    pixels[:, :, 0] = .13 + .82*crown*roll*(.82 + .18*fibril)
    pixels[:, :, 1] = .323 - .106*crown*roll + .041*fibril
    pixels[:, :, 2] = .046 + .847*crown*(.92 + .08*fibril)
    image = bpy.data.images.new(name, width=size, height=size, alpha=False)
    image.colorspace_settings.name = 'Non-Color'
    image.pixels.foreach_set(pixels.ravel())
    image.update()
    cache = Path(__file__).resolve().parent/'bpycar-cache'
    cache.mkdir(parents=True, exist_ok=True)
    image.filepath_raw = str(cache/'woven-992.png')
    image.file_format = 'PNG'
    image.save()
    image.pack()
    image.filepath_raw = '//textures/woven-992.png'
    return image


class Graph:
    def __init__(self, material):
        self.tree = material.node_tree
        self.links = self.tree.links
        self.inputs = self.tree.nodes.get('Principled BSDF').inputs

    def new(self, kind, label, x, y):
        node = self.tree.nodes.new('ShaderNode'+kind)
        node.label = label
        node.location = (x, y)
        return node

    def connect(self, socket, source):
        if isinstance(source, bpy.types.NodeSocket):
            self.links.new(source, socket)
        else:
            socket.default_value = source

    def mix(self, label, x, y, amount, first, second, kind='MIX'):
        mix = self.new('MixRGB', label, x, y)
        mix.blend_type = kind
        for target, source in zip(mix.inputs, (amount, first, second)):
            self.connect(target, source)
        return mix.outputs[0]

    def math(self, label, x, y, operation, left, right):
        node = self.new('Math',label,x,y)
        node.operation = operation
        self.connect(node.inputs[0],left)
        self.connect(node.inputs[1],right)
        return node.outputs[0]

    def remap(self, label, x, y, source, low, high, target_low, target_high):
        node = self.new('MapRange', label,x,y)
        node.clamp = True
        for socket, value in zip(node.inputs, (source,low,high,target_low,target_high)):
            self.connect(socket,value)
        return node.outputs['Result']

    def grain(self, label, x, y, scale, detail=2.23):
        coords = self.new('TexCoord','Local metres',x-233,y)
        node = self.new('TexNoise',label,x,y)
        self.connect(node.inputs['Vector'],coords.outputs['Object'])
        node.inputs['Scale'].default_value = scale
        node.inputs['Detail'].default_value = detail
        node.inputs['Roughness'].default_value = .64
        return node.outputs['Fac']

    def bump(self, label, x, y, height, strength, distance, previous=None, socket='Normal'):
        node = self.new('Bump',label,x,y)
        self.connect(node.inputs['Height'],height)
        self.connect(node.inputs['Strength'],strength)
        node.inputs['Distance'].default_value = distance
        if previous is not None:
            self.connect(node.inputs['Normal'],previous)
        self.connect(self.inputs[socket], node.outputs[0])
        return node.outputs[0]


def microfibre(material, leather=False):
    graph = Graph(material)
    base = graph.inputs['Base Color'].default_value[:]
    fleck = graph.grain('Skin grain' if leather else 'Brushed pile',-1010,-156,1370 if leather else 2390)
    mottling = graph.grain('Surface variation',-1010,219,96,2.5)
    finish = graph.mix('Diffuse shade',-646,224,.18 if leather else .354,base,mottling,'MULTIPLY')
    graph.connect(graph.inputs['Base Color'],finish)
    gloss = graph.remap('Surface roughness',-662,-71,fleck,0,1,.59 if leather else .72,.814 if leather else .954)
    graph.connect(graph.inputs['Roughness'],gloss)
    graph.inputs['Sheen Weight'].default_value = .061 if leather else .211
    graph.inputs['Sheen Roughness'].default_value = .77
    graph.inputs['Specular IOR Level'].default_value = .25 if leather else .15
    graph.bump('Fibre height',-319,-238,fleck,.262,.000128 if leather else .000084)


def sidewall(material, atlas):
    graph = Graph(material)
    # The sidewall type occupies rows 445–490 of the same 512-line mould used
    # for the driving tyre. Its shallow lettering sits above the rubber grain.
    coords = graph.new('TexCoord','Tyre atlas',-1461,-138)
    parts = graph.new('SeparateXYZ','Tread and outer wall',-1224,-141)
    graph.connect(parts.inputs[0],coords.outputs['UV'])
    outer = graph.remap('Outer shoulder',-1019,-151,parts.outputs['Y'],.132,.161,1,0)
    relief = graph.remap('Raised lettering',-782,-104,atlas,.005,.061,0,1)
    tint = graph.remap('Wall sheen',-758,-414,outer,0,1,.771,.611)
    graph.connect(graph.inputs['Roughness'],tint)
    grain = graph.grain('Vulcanised rubber',-1031,-788,2850,2)
    rubber = graph.bump('Rubber grain',-715,-796,grain,.296,.000091)
    weight = graph.remap('Mould depth',-515,-242,outer,0,1,.112,.826)
    graph.bump('Tread and sidewall relief',-286,-353,relief,weight,.000676,rubber)


def composite(material, color, body=False):
    graph = Graph(material)
    coords = graph.new('TexCoord','Part coordinates',-1883,-339)
    scale = graph.new('VectorMath','2.64 mm bundles',-1657,-329)
    scale.operation = 'SCALE'
    graph.connect(scale.inputs[0],coords.outputs['Object'])
    scale.inputs['Scale'].default_value = 1/(8*.00264)
    rot = graph.new('VectorRotate','Bias cut',-1429,-322)
    rot.rotation_type = 'EULER_XYZ'
    graph.connect(rot.inputs['Vector'],scale.outputs['Vector'])
    rot.inputs['Rotation'].default_value = (.395,.31,.785398163)
    image = graph.new('TexImage','2 × 2 carbon twill',-1204,-304)
    image.image = twill_atlas()
    image.projection = 'BOX'
    image.projection_blend = .264
    graph.connect(image.inputs['Vector'],rot.outputs['Vector'])
    split = graph.new('SeparateColor','Albedo, roughness, height',-868,-299)
    graph.connect(split.inputs[0],image.outputs['Color'])
    amount = 1
    if body:
        mask = graph.new('Attribute','Original panel mask',-1461,475)
        mask.attribute_name = 'Carbon reinforcement'
        slider = graph.new('Value','Expose carbon panels',-1461,215)
        slider.outputs[0].default_value = 0
        amount = graph.math('Mask × exposed area',-1206,431,'MULTIPLY',mask.outputs['Fac'],slider.outputs[0])
    resin = graph.mix('Resin and carbon tows',-641,178,1,(.044,.049,.058,1),split.outputs[0],'MULTIPLY')
    if body:
        paint = graph.mix('Paint coverage',-390,370,amount,color,resin)
        rough = graph.mix('Clear enamel and resin',-348,-101,amount,
                          (graph.inputs['Roughness'].default_value,)*3+(1,),split.outputs[1])
        graph.connect(graph.inputs['Roughness'],rough)
        orange = graph.grain('Clearcoat grain',-1145,-794,847,2.5)
        graph.bump('Paint finish',-687,-785,orange,.119,.000059,socket='Coat Normal')
        strength = graph.math('Relief under clearcoat',-622,-428,'MULTIPLY',amount,.208)
    else:
        paint = graph.mix('Dark composite',-311,242,.63,color,resin)
        rough = graph.remap('Matte resin',-535,-158,split.outputs[1],.23,.36,.283,.437)
        graph.connect(graph.inputs['Roughness'],rough)
        graph.inputs['Coat Weight'].default_value = .195
        graph.inputs['Coat Roughness'].default_value = .171
        strength=.275
    graph.connect(graph.inputs['Base Color'],paint)
    graph.bump('Fine tow relief',-303,-508,split.outputs[2],strength,.000113)
    return slider.outputs[0] if body else None

