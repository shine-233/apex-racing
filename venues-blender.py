"""Additive architectural scenes, in metres, for APEX HD.

Run with Blender 4.5 in background mode or bpy Python:
    python venues-blender.py [-- monaco-sainte-devote sakhir-tower ...]
    python venues-blender.py -- venue-A04 venue-ES venue-US7

The venue-* recipes also use node and the local catalog.js route data, via
venue-frames.mjs. The finished meshes have no scripting or texture dependency.

The main volumes, moving parts and signs remain in landmarks.js. Each origin is
site()'s local frame at the station specified by hd-circuit-anchor.ts. A vertex
here is (across, forward, height). Blender converts to Y-up at glTF export.
"""
from contextlib import contextmanager
from math import cos, sin, tan, pi, tau, floor
from pathlib import Path
import json
import runpy
import subprocess
import sys

HERE = Path(__file__).resolve()
HELPER = HERE.with_name('circuit-blender.py')
shared = runpy.run_path(str(HELPER))
Finish, build, sides = shared['Finish'], shared['build'], shared['SIDES']


def track_half_width(length, station, start, stop, w0, w1):
    # The route samples the width profile every ~3 m, even on the bridges.
    count = round(length/3)
    fraction = round(station*count/length)/count
    return w0 + (w1-w0)*(1-cos(pi*(fraction-start)/(stop-start)))*.5


def radial(a, radius, z, along=0):
    return (sin(a)*radius+cos(a)*along, -cos(a)*radius+sin(a)*along, z)


def band(mat, sections, profile, smooth=False):
    """Closed horizontal band, clockwise (radius,height) section."""
    mat.loft([[radial(i*tau/sections, r, z) for r,z in profile]
              for i in range(sections)], smooth=smooth, loop=True)


def panel(mat, angle, r, z, width, depth, height, shift=0):
    mat.loft([[radial(angle, r+j*depth/2, z+k*height/2, shift+i*width/2)
               for j,k in ((1,-1),(-1,-1),(-1,1),(1,1))] for i in sides])


def arc(mat, start, end, profile, segments, center=0, lift=0):
    """Arch with a counter-clockwise (forward,radius) section."""
    mat.loft([[(center+sin(a)*r, y, lift+cos(a)*r) for y,r in profile]
              for a in (start+(end-start)*i/segments for i in range(segments+1))])


def monaco():
    chalk = Finish('Limestone carving',0xf0dfbf,.02,.76)
    sand = Finish('Weathered reveal',0xc9af87,.02,.83)
    iron = Finish('Blackened iron',0x383838,.49,.41)
    brass = Finish('Patinated bronze',0xaf874a,.58,.34)
    glass = Finish('Cobalt glass',0x316588,.32,.23,.11)
    lamp = Finish('Amber glass',0xfcc77a,.06,.33,.56)
    tiles = [Finish('Barrel tile '+str(i),c,.02,.67) for i,c in enumerate((0xbd6b49,0xa6573a,0xd17b50))]
    # Interlocking roof courses. Leave the north-west corner free for the campanile.
    def roof(x):
        return 10.78+tan(.493)*(3.23-x)+.165/cos(.493)
    for s in sides:
        for n in range(19):
            x = (n+.5)*.342
            for row in range(36):
                y = (row-17.5)*.611
                if s<0 and x>5.34 and abs(y)<2.48:
                    continue
                part = tiles[(n*23+row*13+n*row)%11%3]
                part.slab(s*x,y,roof(x)+.038,.36,.605,.066,-s*.438)
        for row in range(37):
            y = (row-18)*.611
            reach = 5.45 if s<0 and abs(y)<2.48 else 6.54
            tiles[row%3].tube((0,y,roof(0)+.06),(s*reach,y,roof(reach)+.06),.088,8,tip=.117)
        for a,b in ([(-10.96,-2.32),(2.32,10.96)] if s<0 else [(-10.96,10.96)]):
            brass.tube((s*6.61,a,9.14),(s*6.61,b,9.14),.115,12)
        for bay in range(5):
            y = 4.01*bay-8.12
            if s<0 and abs(y)<2.5:
                continue
            for z in (3.51,7.77):
                chalk.slab(s*6.33,y,z,.43,1.86,.145)
            for j in sides:
                sand.slab(s*6.35,y+j*.766,5.63,.24,.133,4.17)
                for k in sides:
                    glass.slab(s*6.368,y+j*.354,5.63+k*1.02,.049,.55,1.91)
            for k in range(-3,4):
                iron.slab(s*6.413,y,5.63+k*.49,.034,1.32,.023)
        chalk.tube((0,-11.453,12.50),(s*6.58,-11.453,8.96),.088,10)
        for z in (2.49,3.43,4.36):
            for j in sides:
                iron.slab(s*.64+j*.417,-10.82,z,.047,.076,.69)
                brass.slab(s*.64,-10.821,z+j*.308,.865,.08,.04)
        brass.tube((s*.236,-10.76,3.29),(s*.236,-10.909,3.29),.094,12)
        for x in (1.54,5.74):
            for z,w in ((1.99,.88),(2.22,.74),(5.21,.72),(5.36,.94)):
                chalk.slab(s*x,-10.75,z,w,.39,.127)
        x = s*2.63
        iron.tube((x,-10.55,4.42),(x,-11.08,4.73),.053)
        iron.tube((x,-11.08,4.59),(x,-11.08,4.76),.079,8,tip=.206)
        lamp.tube((x,-11.08,4.76),(x,-11.08,5.31),.168,8,tip=.24)
        iron.tube((x,-11.08,5.31),(x,-11.08,5.52),.31,8,tip=.043)
        for n in range(4):
            a = pi*n/2
            iron.tube((x+.17*sin(a),-11.08+.17*cos(a),4.74),
                      (x+.24*sin(a),-11.08+.24*cos(a),5.32),.018,6)
    for k in range(35):
        y = -11.06+k*.637
        tiles[k%3].tube((0,y,12.77),(0,y+.652,12.77),.183,12,tip=.157)
    # Recessed rose window, bronze tracery and individual portal voussoirs.
    for k in range(19):
        a = pi*(k/19-.5)
        top = 1.865 if k==9 else 1.719
        arc(chalk if k%3 else sand,a+.006,a+pi/19-.006,
            [(-10.99,1.301),(-10.82,1.301),(-10.82,top),(-10.963,top),(-10.99,top-.038)],3,lift=5.43)
    for k in range(12):
        a = k*pi/6
        arc(glass if k%2 else lamp,a+.039,a+.485,
            [(-10.812,.189),(-10.724,.189),(-10.724,.638),(-10.812,.638)],5,lift=7.96)
        brass.tube((0,-10.864,7.96),(.67*sin(a),-10.864,7.96+.67*cos(a)),.023,6)
    brass.tube((0,-10.816,7.96),(0,-10.959,7.96),.183,18)
    for r in (.669,.85):
        arc(chalk,-pi,pi,[(-11.015,r),(-10.851,r),(-10.851,r+.066),(-11.015,r+.066)],64,lift=7.96)
    # Bell openings, canted louvres and the four hip flashings.
    bell = -7.76
    for k in range(4):
        a = k*pi/2
        def wall(t,r,z):
            x,y,h = radial(a,r,z,t)
            return (bell+x,y,h)
        for s in sides:
            for row in range(8):
                z = 11.98+row*.295
                iron.loft([[wall(.77*s+i*.505,r,z+h) for r,h in
                            ((2.581,-.123),(2.45,0),(2.45,.078),(2.581,-.055))] for i in sides])
            for j in sides:
                chalk.tube(wall(.77*s+j*.555,2.478,11.78),wall(.77*s+j*.555,2.478,14.51),.085)
            for i in range(11):
                theta = pi*(i/11-.5)
                chalk.loft([[wall(.77*s+r*sin(t),d,14.51+r*cos(t)) for d,r in
                             ((2.59,.493),(2.41,.493),(2.41,.669),(2.59,.669))]
                            for t in (theta+.01,theta+pi/11-.01)])
        brass.tube(wall(2.586,2.586,16.68),(bell,0,21.057),.069)
        for row in range(1,12):
            r = (1-row/12)*2.588
            tiles[row%3].tube(wall(-r,r,16.67+4.36*row/12),wall(r,r,16.67+4.36*row/12),.048,8)
    return chalk,sand,iron,brass,glass,lamp,*tiles


def austin():
    silver = Finish('Anodised aluminium',0xb9c4c8,.58,.27)
    white = Finish('White epoxy',0xe9eae3,.24,.35)
    red = Finish('Scarlet enamel',0xd82b39,.26,.29)
    black = Finish('Steel gussets',0x344759,.53,.44)
    glow = Finish('White strip light',0xf3f5e9,.12,.25,.65)
    glass = Finish('Tapered wind shield',0x6b92a6,.41,.16)
    deck = 230*.3048
    # Four inclined chords on the original 16-bay shaft. Opposed half-shells
    # on either side of each splice plate let the diagonal struts pass through.
    for s in sides:
        for f in sides:
            def leg(i):
                return s*(3.98-.049*i), f*3.18, deck*i/16
            white.tube(leg(0),leg(16),.228,16)
            x,y,_ = leg(0)
            black.slab(x,y,.292,1.48,1.48,.39)
            silver.slab(x,y,.524,1.13,1.13,.09)
            white.tube((x,y,.565),(x,y,1.33),.48,12,tip=.228)
            for dx in sides:
                for dy in sides:
                    x1,y1 = x+.432*dx,y+.432*dy
                    silver.tube((x1,y1,.558),(x1,y1,.72),.086,6)
            for i in range(1,16):
                x,y,z = leg(i)
                white.slab(x+s*.214,y,z,.127,.86,.93)
                silver.tube((x,y,z-.154),(x,y,z+.154),.281,12)
                for dy in sides:
                    for dz in sides:
                        silver.tube((x+s*.271,y+.296*dy,z+.33*dz),
                                    (x+s*.346,y+.296*dy,z+.33*dz),.062,6)
                if i%2:
                    white.tube((x,y,z),(1.28*s,1.28*f,z-.82),.144)
                black.slab(1.243*s,.588*f,z,.071,1.20,.088)
                silver.slab(.597*s,1.23*f,z,1.21,.071,.102)
            silver.slab(1.235*s,1.235*f,deck/2,.123,.123,deck)
        # Segmented helical stringers underneath the stairs, leaving both
        # original flights, treads and the handrail silhouette exposed.
        def helical(i,r,z):
            return radial(i*pi/19,s*r,deck*i/419+z)
        white.loft([[helical(i,r,z) for r,z in
                     ((2.62,-.28),(2.62,-.079),(2.78,-.079),(2.78,-.28))]
                    for i in range(420)])
        for i in range(0,418,19):
            silver.tube(helical(i,1.25,-.231),helical(i,2.72,-.231),.107)
            silver.tube(helical(i,1.25,-1.38),helical(i,2.61,-.231),.09)
        # Cantilevered observation floor. Glazing occupies the middle bay.
        for x in (s*7.33,s*4.49):
            black.slab(x,-6.77,deck-.94,.093,5.19,.195)
        for i in range(10):
            y = -9.082+i*1.312
            red.slab(s*7.337,y,deck-.335,.127,1.294,.401)
            silver.slab(s*7.339,y,deck-.633,.143,1.296,.154)
            black.slab(s*6.123,y,deck-.887,1.71,.559,.125)
            glow.slab(s*6.123,y,deck-.964,1.57,.342,.047)
            white.tube((s*7.23,y-.656,deck-.444),(s*7.23,y-.656,deck+1.33),.044)
            if i in (0,9):
                continue
            glass.slab(s*7.127,y,deck+.558,.038,1.226,.775)
        for y in (-9.846,3.597):
            red.slab(s*3.692,y,deck-.33,7.39,.162,.425)
            silver.slab(s*3.692,y,deck-.64,7.39,.148,.143)
        for y in (-9.58,-4.164,3.34):
            white.tube((s*3.24,-3.12,deck-4.82),(s*7.04,y,deck-.886),.173,10)
            black.slab(s*7.014,y,deck-.94,.56,.38,.26)
        white.tube((s*7.16,-9.76,deck+1.382),(s*7.16,3.47,deck+1.382),.082)
        for i in range(14):
            z = (i+1)*deck/16
            red.tube((0,4.552,z),(s*(4.85-.051*(i+1)),4.552,z),.083,8)
    # Folded leading spar at the end of the individual red canopy tubes.
    for i in range(18):
        x = (i/17-.5)*16
        red.tube((x,-10.46,75.816),(x,-10.56,75.804),.127,12,tip=.143)
        glow.tube((x,-10.564,75.804),(x,-10.626,75.801),.095,10)
    red.tube((-8.13,-10.42,75.725),(8.13,-10.42,75.725),.104,12)
    return silver,white,red,black,glow,glass


def sakhir():
    cream = Finish('Ivory fascia',0xece3d2,.18,.44)
    oxblood = Finish('Crimson folded steel',0xab2734,.27,.34)
    nickel = Finish('Stainless rails',0xb2bec3,.59,.27)
    blue = Finish('Smoke blue glass',0x395f79,.4,.17)
    amber = Finish('Cove light',0xffd191,.08,.35,.62)
    roof = Finish('Sandstone cap',0xd9c9a9,.14,.58)
    for floor in range(8):
        z = 4.7*floor
        r = 8.88+.29*floor
        # Corner radii of the original 16- and 32-sided balcony fascia
        # differ. An outward return on the rolled edge accommodates both.
        lip = r+1.56
        band(cream,96,[(r+1.21,z+1.25),(r+1.21,z+2.29),(lip,z+2.29),
                       (lip+.052,z+2.21),(lip+.052,z+1.36),(lip,z+1.25)])
        band(oxblood,96,[(r+1.21,z+2.245),(r+1.21,z+2.485),
                         (lip+.12,z+2.485),(lip+.12,z+2.315),(lip+.066,z+2.245)])
        band(nickel,96,[(r+1.22,z+1.076),(r+1.22,z+1.248),
                        (lip+.03,z+1.248),(lip+.03,z+1.174)])
        if floor:
            band(cream,96,[(r+.66,z-2.271),(r+.66,z-2.085),(r+1.97,z-2.085),
                           (r+1.97,z-2.183),(r+1.89,z-2.271)])
            band(nickel,96,[(r+1.831,z-1.166),(r+1.831,z-1.073),
                            (r+2.016,z-1.073),(r+2.016,z-1.166)])
        for i in range(32):
            a = tau*i/32
            panel(nickel,a,lip+.056,z+1.77,.037,.094,.986)
            panel(amber,a,r+1.437,z+.888,2*(r+1.41)*tan(pi/32)*.88,.116,.078)
            panel(nickel,a,r+.763,z-.63,(r+.75)*tau/32,.089,.089)
            if floor:
                panel(nickel,a,r+1.958,z-1.628,.075,.096,1.04)
                panel(blue,a+pi/32,r+1.91,z-1.616,(r+1.93)*tau/32-.11,.041,.765)
                cream.tube(radial(a,r+1.93,z-2.167),radial(a,r+.75,z-2.76),.073,6)
    # Radial lantern roof with a bronze-coloured cap and an open mast collar.
    for i in range(32):
        a = tau*i/32
        def rib(t,h=0):
            return radial(a,11.90*(1-t),35.33+4.32*t+h)
        cream.tube(rib(0),rib(.964),.084,8,tip=.054)
        nickel.tube(rib(.003),radial(a,12.26,36.58),.048)
        amber.tube(rib(.031,.054),rib(.69,.054),.053,6)
    for t in (.167,.385,.61,.835):
        r,z = 11.9*(1-t),35.354+4.32*t
        band(roof,96,[(r-.14,z-.066),(r-.14,z+.132),(r+.14,z+.029),(r+.14,z-.16)])
    roof.tube((0,0,39.059),(0,0,39.49),1.81,36,tip=1.12)
    nickel.tube((0,0,39.49),(0,0,39.6),1.16,36)
    return cream,oxblood,nickel,blue,amber,roof


def baku():
    stones = [Finish('Absheron limestone '+str(i),c,.015,.84)
              for i,c in enumerate((0xcab189,0xb49971,0xd4bc94,0xc0a37c,0xb99e75))]
    sill = Finish('Honed coping stone',0xdcc8a7,.02,.79)
    shadow = Finish('Recessed arrow loop',0x503d2e,.04,.91)
    # Coursed ashlar in interrupted bands. The native veneer is visible on
    # the unbroken centre of the drum and through each mortar gap.
    def block(mat,a,b,lo,hi,inner,outer,chamfer=.025,segments=3):
        mat.loft([[radial(t,r,z) for r,z in ((inner,lo),(inner,hi),
                  (outer-chamfer,hi),(outer,hi-chamfer),(outer,lo+chamfer),(outer-chamfer,lo))]
                  for t in (a+(b-a)*i/segments for i in range(segments+1))])
    for j in range(12):
        a = j*tau/12
        # One cap, two cheeks and an alternating crown on each merlon.
        for k in range(3):
            lo = 18.181+k*.415
            block(stones[(j+2*k)%5],a-.139,a+.139,lo,lo+.407,4.49,5.544+.032*(k%2))
        block(sill,a-.15,a+.15,19.41,19.62,4.41,5.68,.064)
        block(stones[(j+1)%5],a+.142,a+tau/12-.142,18.028,18.244,4.37,5.59)
        # Deep radiating arch around each arrow loop with an offset drip mould.
        t = a+pi/12
        panel(shadow,t,5.444,13.88,.372,.057,1.354)
        for s in sides:
            for n in range(3):
                panel(stones[(j+n)%5],t,5.466,13.396+.394*n,.262,.227,.383,s*.342)
        for n in range(9):
            outer = .555 if n==4 else .473
            start = pi*(n/9-.5)
            mat = sill if n==4 else stones[(j+n)%5]
            mat.loft([[radial(t,d,14.395+cos(q)*r,sin(q)*r) for d,r in
                       ((5.62,.19),(5.35,.19),(5.35,outer),(5.62,outer))]
                      for q in (start+.009,start+pi/9-.009)])
        panel(sill,t,5.459,13.159,1.08,.488,.173)
        for c in (a,t):
            # Tapered corbels with a recessed shadow course between the steps.
            for k in range(4):
                panel(stones[(j+k)%5],c,5.38+.048*k,16.184+k*.201,.408+k*.06,.169+.119*k,.191)
            panel(sill,c,5.608,16.855,.739,.53,.132)
    for row,z in enumerate((.246,.697,1.148,1.599,2.548,2.999,11.65,12.101,12.552,15.674,17.249)):
        count = (36,33,35,32,39)[row%5]
        for i in range(count):
            a = (i+.48*(row%2))*tau/count
            k = (i*7+row*17+row*i)%13
            block(stones[k%5],a+.002,a+tau/count-.002,z,z+.438,5.265,5.476+k*.004)
    for z in (2.25,15.4,17.02,17.96):
        r = 5.858 if z>16 else 5.665
        for i in range(36):
            a = i*tau/36
            block(sill if i%4 else stones[2],a+.002,a+tau/36-.002,z-.19,z+.19,5.273,r,.064)
    return *stones,sill,shadow


def sarthe():
    graphite = Finish('Moulded tread',0x21272c,.04,.79)
    black = Finish('Shoulder rubber',0x333b40,.04,.71)
    steel = Finish('Zinc plated ribs',0x96a4aa,.52,.37)
    dark = Finish('Painted truss',0x35434f,.4,.53)
    yellow = Finish('Yellow enamel',0xeaba30,.18,.33)
    light = Finish('Diffuser glass',0xfff3ca,.07,.23,.68)
    span = track_half_width(13626,759,0,.063,7.2,6.5)+8.42
    angle = pi*12/35
    def point(a,y,r):
        return sin(a)*(span+r),y,cos(a)*(span+r)-3.5
    # Interlocking chevrons across the shoulder, separated by the recessed
    # circumferential drainage channels in the original tyre-shaped bridge.
    for s in sides:
        for row in range(3):
            for i in range(41):
                a = -angle+i*(angle*2/41)
                y = .36+.72*row
                mat = graphite if (i+row)%3 else black
                mat.loft([[point(a+t*.043+shift,s*(y+s*dy),r) for dy,r,shift in
                           ((-.246,1.516,-.009*s),(.246,1.516,.009*s),
                            (.217,1.636,.008*s),(-.217,1.636,-.008*s))] for t in (0,1)])
        for lift,mat,y,z,w in ((1.13,black,3.109,.069,.166),
                              (-1.207,graphite,3.133,.093,.145),
                              (-1.424,yellow,3.072,.052,.061)):
            r = span+lift
            arc(mat,-angle,angle,[(s*y-.081,r-z),(s*y+w,r-z),
                (s*y+w,r+z),(s*y-.081,r+z)],96,lift=-3.5)
        # Raised ribs terminate before the existing LE MANS title plates.
        for n in range(72):
            a = (n-35.5)*angle/36
            if s<0 and abs(a)<.374:
                continue
            black.tube(point(a,s*3.228,-.763),point(a+.021,s*3.228,.726),.055,6)
        # Continuous I-section beams on the inside of the arch.
        y = s*2.489
        for depth,r,h in ((.38,-1.678,.083),(.103,-1.932,.443),(.38,-2.193,.084)):
            arc(steel if depth>.2 else dark,-angle,angle,[(y+d*depth/2,span+r+e*h/2)
                for d,e in ((-1,-1),(1,-1),(1,1),(-1,1))],84,lift=-3.5)
        for n in range(25):
            a = (n-12)*pi/35
            dark.tube(point(a,y,-2.014),point(a,s*1.534,-1.632),.087)
            for d in sides:
                steel.tube(point(a,y+d*.135,-2.219),point(a,y+d*.135,-2.294),.051,6)
        # Jacking plates and bearing block covers at each abutment.
        x = s*span*.9
        for f in sides:
            for z in (2.122,4.225):
                steel.slab(x,f*3.269,z,3.235,.123,.095)
                for dx in range(-3,4):
                    steel.tube((x+dx*.467,f*3.304,z),(x+dx*.467,f*3.391,z),.063,6)
            for dx in sides:
                dark.slab(x+dx*1.51,f*3.206,3.166,.111,.225,2.293)
            yellow.slab(x,f*3.359,1.737,3.651,.107,.091)
        steel.slab(x-s*1.842,2.814,.63,.13,.52,2.12)
    for n in range(-10,11):
        a = n*pi/35
        steel.tube(point(a,-2.494,-1.931),point(a,2.494,-1.931),.074)
        if n%2:
            continue
        for y in (-1.032,1.032):
            x,_,z = point(a,y,-2.076)
            dark.slab(x,y,z,.312,1.679,.177)
            light.slab(x,y,z-.107,.24,1.573,.062)
            for s in sides:
                steel.slab(x,y+s*.789,z-.065,.339,.078,.145)
    return graphite,black,steel,dark,yellow,light


def anderson():
    enamel = Finish('Warm white enamel',0xf4efdc,.19,.4)
    zinc = Finish('Galvanised edge',0xa5b8b0,.57,.34)
    bronze = Finish('Aged bronze',0x896640,.49,.42)
    jade = Finish('Green ironwork',0x395851,.31,.47)
    amber = Finish('Lantern glass',0xffdca5,.08,.29,.74)
    sandstone = Finish('Cut sandstone',0xc9bfae,.021,.73)
    edge = track_half_width(4928,2835,.562,.603,4.62,6.1)+6.16
    def crown(y):
        return 1.35+9.41*(1-(y/31)**2)
    for s in sides:
        x = edge*s
        # Curved flange with a folded seam. The neutral axis and gusset
        # stations follow the 24-panel parabolic truss in the main scene.
        for surface,dx,h,w,d in ((enamel,-.559,.27,.107,.123),(enamel,-.559,-.27,.107,.123),
                                 (jade,-.523,.0,.073,.431),(zinc,.0,.481,1.098,.095)):
            surface.loft([[(x+s*dx+u*w/2,y,crown(y)+h+v*d/2) for u,v in
                           ((-1,-1),(-1,1),(1,1),(1,-1))]
                          for y in ((i-24)*31/24 for i in range(49))])
        for i in range(-11,12):
            y = i*31/12
            z = crown(y)
            enamel.slab(x-s*.592,y,z,.143,.498,.823)
            for dy in sides:
                for dz in (-.27,0,.27):
                    zinc.tube((x-s*.661,y+.147*dy,z+dz),(x-s*.748,y+.147*dy,z+dz),.067,8,tip=.046)
            zinc.slab(x-s*.134,y,(z+1.51)/2,.089,.194,z-1.51)
            enamel.slab(x-s*.205,y,1.819,.205,.414,.636)
            jade.slab(x-s*.306,y,1.624,.229,.574,.123)
            # Inward-facing light reflected by the arch, with valanced bezel.
            if i%2==0:
                bronze.tube((x-s*.176,y,1.781),(x-s*.482,y,2.083),.065)
                bronze.tube((x-s*.483,y,2.018),(x-s*.483,y,2.248),.089,8,tip=.203)
                amber.tube((x-s*.483,y,2.249),(x-s*.483,y,2.297),.171,8)
        for f in sides:
            middle = x+s*1.79
            y = f*33.82
            for n in range(19):
                a = (n/19-.5)*pi
                hi = 1.748 if n!=9 else 1.858
                arc(sandstone if n%3 else enamel,a+.005,a+pi/19-.005,
                    [(y-.944,1.218),(y+.944,1.218),(y+.944,hi),(y-.944,hi)],3,middle,4.39)
            for k in sides:
                c = middle+k*1.514
                for z,w,d in ((1.258,.862,1.724),(4.116,.838,1.749),(5.826,.613,1.635)):
                    enamel.slab(c,y,z,w,d,.113)
                bronze.tube((c,y,6.292),(c,y,6.684),.11,12,tip=.061)
                bronze.tube((c,y,6.68),(c,y,6.938),.129,12,tip=.018)
            lamp_x = middle-2.23*s
            bronze.tube((lamp_x,y,5.332),(lamp_x,y,5.659),.108,8,tip=.021)
            for k in sides:
                bronze.slab(lamp_x,y+k*.179,4.848,.308,.038,.621)
                amber.slab(lamp_x,y+k*.205,4.848,.227,.031,.51)
                bronze.tube((lamp_x-.13,y+k*.209,4.594),(lamp_x+.13,y+k*.209,5.11),.019,6)
                bronze.tube((lamp_x+.13,y+k*.209,4.594),(lamp_x-.13,y+k*.209,5.11),.019,6)
            # Fan-shaped canopy over the middle of the stone portal.
            for k in range(9):
                t = pi*(k-4)/12
                bronze.tube((middle,y+f,6.103),
                            (middle+sin(t)*.716,y+f,6.103+cos(t)*.694),.039,6)
            arc(bronze,-pi/3,pi/3,[(y+f-.049,.665),(y+f+.049,.665),
                                     (y+f+.049,.748),(y+f-.049,.748)],18,middle,6.103)
            bronze.tube((middle,y,6.533),(middle,y+f,6.701),.087,8)
    # Suspended transverse ties and triangular haunches. The sign hangs
    # under the entry tie, so its lower flange deliberately stays above it.
    for i in range(-4,5):
        y = i*31*1.25/8
        z = crown(y)
        for h in (-.269,.269):
            enamel.slab(0,y,z+h,2*edge,.612,.091)
        for f in sides:
            jade.slab(0,y+.227*f,z,2*edge,.043,.437)
            for k in range(-8,9):
                x = k*edge/9
                zinc.slab(x,y+.267*f,z,.143,.073,.493)
                for h in (-.139,.139):
                    enamel.tube((x,y+.293*f,z+h),(x,y+.368*f,z+h),.044,6)
        for s in sides:
            for n in range(7):
                d = n*.4+.31
                z0 = z-2.4+2.4*d/3.3
                enamel.tube((s*(edge-d),y,z0),(s*(edge-d),y,z-.25),.048,6)
            if i%2==0:
                x = s*edge*.504
                jade.slab(x,y,z-.367,1.914,.43,.139)
                amber.slab(x,y,z-.451,1.746,.308,.036)
    for z in (6.558,7.562):
        bronze.slab(0,-19.681,z,6.25,.078,.061)
    return enamel,zinc,bronze,jade,amber,sandstone


def cornice(mat, cx, cy, half_x, half_y, radius, profile, steps=4):
    """Rounded plan with a clockwise (outward offset, elevation) edge moulding."""
    rings = []
    for i in range(4):
        x = cx+(half_x-radius)*(1 if i in (0,3) else -1)
        y = cy+(half_y-radius)*(1 if i<2 else -1)
        for j in range(steps+1):
            a = pi*.5*(i+j/steps)
            rings.append([(x+cos(a)*(radius+d), y+sin(a)*(radius+d), z) for d,z in profile])
    mat.loft(rings,loop=True)


def yas():
    pearl = Finish('Pearl aluminium',0xe8e8e0,.37,.28)
    ink = Finish('Anodised shadow gap',0x1b334d,.35,.35)
    silver = Finish('Satin alloy',0xadbcc6,.56,.27)
    glass = Finish('Sea blue reflective glazing',0x41627d,.49,.14)
    violet = Finish('Indigo glass',0x7289dc,.29,.25,.38)
    ice = Finish('Ice white diffuser',0xcadff8,.14,.32,.54)
    edge = track_half_width(5281,4340,.710,.823,6.54,6.1)+10.72
    # Fan ribs live underneath the animated mesh. Their stations coincide
    # with every fourth diamond row, including the compound waist over the road.
    def smooth(a,b,u):
        t = min(1,max(0,(u-a)/(b-a)))
        return t*t*(3-2*t)
    def shell(x,a,h=0):
        v = x/108.5
        flare = 1-.31*abs(v)**7
        wing = smooth(1,25,abs(x))*(1-smooth(65,114,abs(x)))
        rise = flare*(12.5+26.5*wing+3.1*v)
        depth = flare*(14+21*wing+4*v*v)
        return x,4*v+(depth+h)*cos(a),8+(rise+h)*max(0,sin(a))**.77
    for n in range(-18,19):
        center = 108.5*n/18.5
        # Rib web and rolled flange as one profile. A narrow band of daylight
        # separates each flange from the translucent diamond field.
        profile = ((-.38,-1.16),(.38,-1.16),(.38,-.97),(.115,-.96),
                   (.115,-.24),(-.115,-.24),(-.115,-.96),(-.38,-.97))
        pearl.loft([[shell(center+dx,i*pi/32,h) for dx,h in profile] for i in range(33)])
    for i in (4,10,16,22,28):
        a = i*pi/32
        # Five long purlins trace the saddle from one roof shoulder to the other.
        silver.loft([[(x,y+d,z+b) for d,b in ((-.166,-.21),(.166,-.21),(.166,.21),(-.166,.21))]
                     for x,y,z in (shell(108.5*n/74,a,-.69) for n in range(-74,75))])
    for side in sides:
        center = side*(edge+23)
        # The lower eleven occupied floors step away from the roof crown.
        # Projecting balcony ribbons wrap the old box corners, allowing the
        # native room windows and lights to show through between floors.
        for floor in range(1,12):
            step = max(floor-8,0)
            width = 23-1.55*step
            length = 19.8-1.675*step
            z = 7.5+(floor-1)*3.12
            cornice(pearl,center,0,width+1.69,length+1.83,4.18,
                    [(-1.65,z-.17),(-1.65,z+.159),(-.1,z+.159),(.187,z+.04),(.187,z-.233)])
            cornice(ink,center,0,width+1.69,length+1.83,4.18,
                    [(-1.4,z-.476),(-1.4,z-.18),(.058,z-.18),(.058,z-.42)])
            cornice(violet,center,0,width+1.69,length+1.83,4.18,
                    [(-.052,z-.386),(-.052,z-.26),(.091,z-.26),(.091,z-.386)])
        for f in sides:
            # A full-height fluted corner bay, inset below the open stepped terraces.
            x = center+side*17.35
            glass.loft([[(x+3.65*cos(a),f*19.7+1.82*sin(a),z) for a in
                         (i*tau/20 for i in range(20))] for z in (2.3,29.39)])
            for i in range(11):
                a = i*pi/10
                u,v = x+3.74*cos(a),f*(19.7+1.92*sin(a))
                silver.tube((u,v,2.48),(u,v,29.46),.122,8)
        # Twin arched fairings wrap the overhead hotel link. Keep the sign
        # in front of the glass and the area below the link free for traffic.
        def lift(x):
            return (x/edge)**2
        for f in sides:
            for mat,profile in ((pearl,[(6.13,13.79),(7.48,13.79),(8.34,14.23),(8.14,14.52),(6.13,14.31)]),
                                (ink,[(6.12,13.26),(7.48,13.26),(7.48,13.82),(6.12,13.82)]),
                                (violet,[(7.43,13.51),(7.59,13.51),(7.59,13.69),(7.43,13.69)]),
                                (silver,[(6.18,8.15),(7.56,8.15),(7.94,8.61),(6.18,8.98)])):
                if f<0:
                    profile = profile[::-1]
                mat.loft([[(x,f*(y+1.31*lift(x)),z+(1.61 if z>10 else .63)*lift(x)) for y,z in profile]
                          for x in (side*edge*i/12 for i in (range(13) if side>0 else range(12,-1,-1)))])
            for j in range(4,9):
                x = side*edge*j/8
                silver.tube((x,f*(6.28+.5*lift(x)),8.49+.6*lift(x)),
                            (x,f*(7.3+lift(x)),13.73+1.61*lift(x)),.164,8)
        for n in range(6):
            y = (n+.5)*1.077*side
            ink.slab(0,y,8.238,edge*2,.872,.18)
            ice.slab(0,y,8.111,edge*1.963,.134,.082)
    return pearl,ink,silver,glass,violet,ice


def miami():
    white = Finish('Stadium shell',0xeeeadd,.16,.38)
    steel = Finish('Tension steel',0x94a9b3,.49,.34)
    teal = Finish('Aqua fascia',0x008794,.26,.36)
    navy = Finish('Concourse shadow',0x122f41,.19,.53)
    window = Finish('Blue low-E curtain wall',0x427384,.43,.21)
    light = Finish('Club terrace light',0xffe6bd,.12,.31,.51)
    # A deep open colonnade below the suspended roof. The four faces use
    # a common section but the end stands leave the official signs exposed.
    for side in sides:
        for end in (False,True):
            span = 146 if end else 234
            reach = 143 if end else 119
            bays = 14 if end else 20
            pitch = span/bays
            def at(x,y,z):
                return (y,side*x,z) if end else (side*x,y,z)
            def block(mat,x,y,z,w,d,h):
                mat.slab(*at(x,y,z),d if end else w,w if end else d,h)
            for tier in range(3):
                z = 6.93+tier*10.13
                block(navy,reach-10.11,0,z-.49,6.14,span,1.11)
                block(teal,reach-6.89,0,z-.396,.447,span,.869)
                block(white,reach-6.75,0,z+.168,.653,span,.269)
                block(light,reach-7.113,0,z-1.17,.477,span*.996,.105)
                block(window,reach-10.91,0,z+4.39,.18,span,6.31)
                for j in range(bays):
                    y = (j+.5-bays/2)*pitch
                    block(steel,reach-10.536,y,z+4.39,.91,.409,6.71)
            # Creased continuous visor tapers down over the corner towers.
            for mat,shape in ((white,[(-3.21,48.69),(-.77,49.88),(-.13,49.04),(-.22,47.57),(-2.66,46.16)]),
                              (teal,[(-.34,47.72),(-.169,47.72),(-.169,46.33),(-.34,46.33)]),
                              (navy,[(-.91,46.44),(-.274,46.44),(-.274,45.44),(-.91,45.44)])):
                if (side<0) != end:
                    shape = shape[::-1]
                length = 115 if end else 138
                mat.loft([[at(reach+x,t*length,z+2.32*(1-t*t)) for x,z in shape]
                          for t in (j/24 for j in range(-24,25))])
            for j in range(bays+1):
                y = (j-bays/2)*pitch
                # Splayed concrete piers fork into two leaf-shaped roof supports.
                white.tube(at(reach-7.4,y,-1.07),at(reach-5.72,y,28.81),.787,8,tip=.588)
                for s in sides:
                    q = y+s*pitch*.48
                    white.tube(at(reach-5.72,y,28.52),at(reach-2.48,q,43.19),.598,8,tip=.359)
                    steel.tube(at(reach-7.01,y,14.72),at(reach-10.9,q,26.71),.305,6)
                if j==bays or (end and abs(y+pitch/2)<32):
                    continue
                c = y+pitch/2
                block(window,reach-11.72,c,31.57,.33,pitch-.29,7.01)
                for i in range(5):
                    u = y+(i+.5)*pitch/5
                    steel.tube(at(reach-7.56,u,26.87),at(reach-4.45,u+1.09,39.18),.267,6)
                block(white,reach-6.91,c,38.953,5.42,pitch,.54)
                block(teal,reach-4.33,c,38.431,.41,pitch,.68)
        # Wrap the access ramps and tie the four mast heads back to the rim.
        for f in sides:
            x,y = side*116.33,f*139.86
            for n in range(10):
                z = 7.3+7.33*n
                w = 2.39-1.73*n/10.45
                for j in sides:
                    steel.tube((x-w,y+j*w,z),(x+w-.166,y+j*(w-.166),z+7.33),.192,6)
                    steel.tube((x+j*w,y-w,z),(x+j*(w-.166),y+w-.166,z+7.33),.192,6)
            for h in (7.86,17.96,28.12):
                white.slab(side*109,f*117.5,h,11.72,6.09,.73)
                teal.slab(side*114.86,f*117.5,h+.494,.231,6.15,1.434)
            for d in sides:
                white.tube((side*114.22,f*(117.51+2.47*d),-.36),
                           (side*114.22,f*(117.51+2.47*d),42.8),.5)
                steel.tube((side*114.22,f*(117.51+2.47*d),41.8),(x,y,49.31),.381)
    return white,steel,teal,navy,window,light


def sepang():
    porcelain = Finish('Membrane soffit',0xf4f0dd,.11,.52)
    steel = Finish('Suspension steel',0xaebac0,.48,.33)
    jade = Finish('Malachite enamel',0x00776d,.21,.37)
    navy = Finish('Dark green recess',0x163e46,.19,.52)
    glass = Finish('Tropical glazing',0x5b91a1,.36,.18)
    light = Finish('Opal light strip',0xffefcb,.13,.3,.47)
    # The shared spine sits between the two opposing straights. The higher
    # straight controls the roof. Their road elevations cross near the finish.
    length = 5543
    step = length/round(length/3)
    span = round(12/step)*step
    opposite = -2*248.11536-42*pi
    grades = [(4340,1.9,0),(4870,4.5,.009),(5170,7.2,0),(5340,4.8,-.023),
              (5543,0,-.016),(5908,-4.2,-.01)]
    def top(y):
        def rise(d):
            d += length
            for (a,h,m),(b,k,n) in zip(grades,grades[1:]):
                if d<=b:
                    t,w = (d-a)/(b-a),b-a
                    return h+t*(w*m+t*(3*(k-h)-w*(2*m+n)+t*(w*(m+n)-2*(k-h))))
        return 16.9+max(rise(y),rise(opposite-y))
    # Deep folded fascia, with daylight between upper and lower truss chords.
    for i in range(-14,15):
        y = i*span
        level = top(y)
        for s in sides:
            def roof(u,t):
                along = y+(t-.5)*span
                return top(along)+2.48-4.36*u+.78*sin(pi*u)+3.13*u*sin(t*pi)
            for mat,profile in ((porcelain,[(24.98,.026),(25.42,.026),(25.82,-.161),
                                          (25.74,-.334),(25.21,-.695),(24.98,-.61)]),
                                (jade,[(25.71,-.251),(25.86,-.251),(25.80,-.507),(25.37,-.746),(25.21,-.695)])):
                if s<0:
                    profile = profile[::-1]
                mat.loft([[(s*x,y+(t-.5)*span,roof(1,t)+h) for x,h in profile]
                          for t in (n/12 for n in range(13))])
            # A suspended lower chord and diagonal ties carry the fabric return.
            for phase in (0,.5):
                def point(u,h):
                    return s*(5.72+19.47*u),y+(phase-.5)*span,roof(u,phase)+h
                for j in range(4):
                    a,b = j/4,(j+1)/4
                    ha,hb = -1.51+.93*a,-1.51+.93*b
                    steel.tube(point(a,ha),point(b,hb),.136,6,False)
                    porcelain.tube(point(a,ha),point((a+b)/2,0),.087,6,False)
                    porcelain.tube(point((a+b)/2,0),point(b,hb),.087,6,False)
            # Glazed pavilion and scalloped sunscreen above the VIP suites.
            navy.slab(s*8.735,y,level-1.038,.39,span,.836)
            glass.slab(s*8.823,y,level-2.693,.164,span-.126,2.406)
            for j in range(6):
                porcelain.slab(s*8.953,y+span*(j/6-.5),level-2.802,.306,.095,2.759)
            jade.slab(s*9.044,y,level-4.174,.84,span,.483)
            light.slab(s*9.301,y,level-4.462,.302,span*.92,.125)
            steel.slab(s*10.136,y,level-.84,2.649,span,.24,-s*.105)
            for q in sides:
                steel.tube((s*8.81,y+q*span*.446,level-2.042),
                           (s*11.29,y+q*span*.446,level-.976),.103,6)
            # Long transom follows the grade between the highest bays.
            navy.loft([[(s*4.889+dx,t,top(t)+h) for dx,h in ((-.164,-.434),(-.164,2.438),(.164,2.438),(.164,-.434))]
                       for t in (y-span/2,y+span/2)])
        porcelain.loft([[(x,t,top(t)+h) for x,h in ((-5.72,2.34),(-5.72,2.67),
                         (-3.761,3.53),(3.761,3.53),(5.72,2.67),(5.72,2.34))]
                        for t in (y-span/2,y+span/2)])
        for s in sides:
            glass.loft([[(s*5.18+dx,t,top(t)+h) for dx,h in
                         ((-.105,.192),(-.105,2.392),(.105,2.392),(.105,.192))]
                        for t in (y-span/2,y+span/2)])
    # The radial umbrella is separate from the straight canopy. Taper the
    # underside into a flared trumpet around the original square pier.
    center = -14.5*span-27
    level = top(-14.5*span)
    def hub(a,r,z):
        return r*cos(a),center+r*sin(a),level+z
    def hub_ring(mat,profile):
        mat.loft([[hub(i*tau/48,r,z) for r,z in profile] for i in range(48)],loop=True)
    hub_ring(jade,[(1.81,-11.22),(1.81,4.32),(4.84,4.32),(5.72,3.81),
                   (5.51,2.37),(3.99,.66),(2.95,-2.17),(2.55,-5.6),(2.43,-11.22)])
    hub_ring(porcelain,[(2.45,-7.55),(2.41,-1.15),(3.44,-1.15),(3.19,-2.45),(2.68,-5.31)])
    hub_ring(glass,[(4.612,3.633),(4.612,5.108),(5.563,5.108),(5.929,3.633)])
    hub_ring(porcelain,[(1.74,5.061),(1.74,6.16),(4.29,5.96),(6.541,5.338),(6.541,5.061)])
    for j in range(16):
        a = j*pi/8
        def at(t,r,h):
            return hub(a+t*pi/8,r,-2.16+2.1*sin(t*pi)+h)
        porcelain.loft([[at(t,r,h) for r,h in ((24.62,-.416),(24.62,.11),
                         (25.27,-.17),(25.11,-.548))] for t in (i/10 for i in range(11))])
        steel.tube(hub(a,2.48,-6.19),hub(a,24.74,-2.47),.151,8)
        porcelain.tube(hub(a,2.82,-2.27),hub(a,14.16,1.54),.23,8,tip=.133)
    return porcelain,steel,jade,navy,glass,light


def pagoda(oval):
    ivory = Finish('White roof enamel',0xf3f1e7,.18,.34)
    navy = Finish('Midnight blue fascia',0x193449,.33,.36)
    steel = Finish('Satin stainless steel',0xb0bdc4,.58,.26)
    blue = Finish('Sky glass',0x6b95af,.4,.15)
    dark = Finish('Smoke glass',0x324e66,.4,.19)
    lamp = Finish('Warm fluorescent tube',0xffe7b6,.12,.33,.48)
    accent = Finish('Race ribbon',0xb62a34 if oval else 0x2566ac,.27,.3)
    # The oval and road layouts both have the same stepped tower, with
    # reversed local frames. New cheek walls enclose the vertical service core.
    for n in range(4):
        navy.slab(8.09,-3.63+n*2.42,20.18,3.91,2.407,33.57)
        steel.slab(10.389,-3.63+n*2.42,20.18,.218,.192,33.57)
    for f in sides:
        navy.slab(7.981,f*4.856,20.18,4.89,.193,33.57)
        steel.slab(10.392,f*4.897,20.18,.229,.258,33.57)
    # Octagonal outer lip and raised fascia form a single horizontal sweep
    # on every level. The glass leaves the original balcony crowds visible.
    for n in range(8):
        z = 9.12+3.78*n
        w,d = (21.4-n*1.03)/2,(34-n*2.41)/2
        cornice(navy,0,0,w+3.224,d+2.663,2.14,
                [(-1.28,z-.638),(-1.28,z-.078),(.148,z-.078),(.148,z-.394),(-.144,z-.638)])
        cornice(ivory,0,0,w+3.224,d+2.663,2.14,
                [(-1.34,z-.198),(-1.34,z+.29),(.149,z+.29),(.358,z+.143),(.358,z-.068),(.248,z-.198)])
        cornice(accent,0,0,w+3.224,d+2.663,2.14,
                [(-.044,z-.467),(-.044,z-.291),(.171,z-.291),(.171,z-.467)])
        # Cant the reflective panels toward the crowd and break long reflections
        # with vertical mullions. Each level matches the existing window bays.
        for i in range(15-n):
            pitch = 2*d/(15-n)
            y0 = -d+i*pitch
            mat = dark if (n*5+i*9)%13<4 else blue
            mat.loft([[(x,y,z+dz) for x,dz in ((-w-.117,.267),(-w-.387,3.097),
                      (-w-.238,3.097),(-w-.031,.267))] for y in (y0+.045,y0+pitch-.045)])
            steel.tube((-w-.126,y0,z+.287),(-w-.411,y0,z+3.182),.068,6)
        navy.slab(-w-.415,0,z+2.911,.328,d*2+.141,.464)
        ivory.slab(-w-.541,0,z+2.681,.311,d*2+.292,.102)
        for s in sides:
            for i in range(7):
                x = (i-3)*2*w/7
                mat = blue if (i+n)%4 else dark
                mat.slab(x,s*(d+.129),z+1.812,2*w/7-.095,.081,2.825)
                steel.slab(x-w/7,s*(d+.158),z+1.802,.09,.205,2.911)
                if i%2==0:
                    lamp.slab(x,s*(d+1.62),z-.664,w/5,.212,.096)
            steel.slab(0,s*(d+.27),z+2.714,2*w,.44,.153)
            navy.slab(0,s*(d+.274),z+2.965,2*w,.33,.298)
            lamp.slab(-w-2,s*d*.554,z-.666,.18,d*.713,.077)
            for j in range(5):
                y = s*d*(j+.5)/5
                steel.tube((-w-1.11,y,z-.28),(-w-2.98,y,z-.59),.106,6)
    # Rebuild the stepped crown as a shallow hipped roof with projecting
    # corners. Keep a recess around the flag socket at the centre.
    for i in range(6):
        z = 39.51+.29*i
        w,d = 9.976-1.085*i,12.19-1.295*i
        cornice(navy if i else ivory,0,0,w,d,1.06,
                [(-1.41,z+.209),(-1.41,z+.463),(.148,z+.119),(.301,z-.038),(.2,z-.202)])
        cornice(steel,0,0,w,d,1.06,[(-.097,z-.211),(-.097,z-.113),(.317,z-.113),(.317,z-.211)])
    # End suites overlook the pit lane. The road-course version has a blue
    # sunshade; the oval carries a chequered parapet below its roof deck.
    for f in sides:
        for j in range(6):
            y = f*(24+j*12)
            ivory.slab(-4.47,y,11.686,17.61,12.046,.357)
            navy.slab(-13.543,y,11.387,.662,12.046,.317)
            if oval:
                for k in range(12):
                    for row in range(2):
                        mat = navy if (k+row)%2 else ivory
                        mat.slab(-13.84,y+k-5.5,11.927+row*.793,.283,.994,.791)
            else:
                accent.slab(-13.837,y,11.851,.369,12.052,.636)
                for k in range(4):
                    steel.tube((-12.7,y+3*k-6,11.85),(-14.11,y+3*k-6,13.14),.104,6)
                blue.slab(-13.292,y,12.854,2.816,12.03,.249,-.25)
    return ivory,navy,steel,blue,dark,lamp,accent


class Architecture:
    """Metric parts, with one merged mesh per finish in each exported scene."""
    def __init__(self, route, accent, secondary, glass=0x6094b3, wall=0xedece5):
        self.route = route
        self.wall, self.bay = route['wall'], route['bay']
        self.porcelain = Finish('Porcelain enamel',wall,.18,.38)
        self.steel = Finish('Brushed stainless',0xb0bec5,.63,.32)
        self.ink = Finish('Recess shadow',0x25343e,.28,.42)
        self.glass = Finish('Solar glass',glass,.45,.17)
        self.tint = Finish('Reflected sky',0x375668,.39,.22)
        self.trim = Finish('Fascia',accent,.26,.34)
        self.edge = Finish('Edge inlay',secondary,.27,.32)
        self.light = Finish('Diffused light',0xffedc8,.05,.32,.58)
        self.parts = (self.porcelain,self.steel,self.ink,self.glass,self.tint,self.trim,self.edge,self.light)

    def build(self):
        return [part for part in self.parts if part.verts]

    def height(self, distance):
        sample = distance/self.route['step']+80
        n = floor(sample)
        a,b = self.route['profile'][n:n+2]
        return a+(b-a)*(sample-n)

    @contextmanager
    def local(self, x=0, y=0, z=0, yaw=0, grade=0):
        # Match the road basis in scenery.js. Transform only the new solids
        # so that nested tower, balcony and pillar frames remain independent.
        start = [len(m.verts) for m in self.parts]
        yield
        c,s = cos(yaw),sin(yaw)
        for m,first in zip(self.parts,start):
            for i in range(first,len(m.verts)):
                a,b,h = m.verts[i]
                m.verts[i] = (x+c*a+s*b, y-s*a+c*b, z+h+b*grade)

    def pit(self, x, station, span, side=1):
        near,far = (self.height(station+d*span/2) for d in sides)
        return self.local(side*(self.wall+x),station,(near+far)*.5,
                          pi if side<0 else 0,side*(far-near)/span)

    def windows(self, front, base, rise, span, count, rake=.18, inset=.05):
        """Raked exterior curtain wall facing -X with individual steel caps."""
        pitch = span/count
        for i in range(count):
            y = i*pitch-span*.5
            mat = self.glass if (i*7+count)%13>3 else self.tint
            mat.loft([[(front+dx,t,base+dz) for dx,dz in
                      ((-.05,0),(-.05-rake,rise),(.05-rake,rise),(.05,0))]
                      for t in (y+inset,y+pitch-inset)])
        for i in range(count+1):
            y = i*pitch-span/2
            self.steel.tube((front-.079,y,base-.02),(front-.079-rake,y,base+rise+.02),.069,6)
        for level,dx in ((base,0),(base+rise,-rake)):
            self.ink.slab(front+dx,0,level,.33,span+.16,.148)
        self.porcelain.slab(front-rake-.12,0,base+rise-.17,.14,span+.14,.082)

    def rim(self, x, y, width, length, z, radius=.58, edge=None):
        """Wrap a slab in a return, a shadow gap and a raised painted face."""
        for mat,profile in ((self.ink,[(-.36,-.34),(-.36,-.07),(.08,-.07),(.09,-.21),(-.04,-.34)]),
                            (edge or self.trim,[(-.31,-.14),(-.31,.23),(.12,.23),(.18,.11),(.16,-.14)]),
                            (self.porcelain,[(-.21,.16),(-.21,.28),(.19,.28),(.19,.16)])):
            cornice(mat,x,y,width/2,length/2,radius,[(d,z+h) for d,h in profile])

    def soffit(self, x, z, span, bays, width=1.9):
        for n in range(bays):
            y = span*((n+.5)/bays-.5)
            self.ink.slab(x,y,z,.48,.63*span/bays,.16)
            self.light.slab(x,y,z-.095,.333,.58*span/bays,.063)
            self.steel.slab(x+width*.31,y-span/(2*bays),z+.032,width,.106,.19)

    def mast(self, x, y, z, height):
        self.ink.slab(x,y,z+.19,1.09,.91,.396)
        self.steel.tube((x,y,z+.31),(x,y,z+height),.18,10,tip=.076)
        for n in range(3):
            up = z+height-1.18-n*.48
            self.ink.slab(x,y,up,.107,1.56-.26*n,.099)
        self.edge.tube((x,y,z+height-.22),(x,y,z+height+.13),.136,8)
        self.light.tube((x,y,z+height+.13),(x,y,z+height+.37),.12,8,tip=.093)

    def awning(self, front, back, z, span, rise, bays, crest=0, dip=0, tilt=0, deck=None):
        """An aluminium blade roof, ribbed along the chord and cambered in plan."""
        def section(u,v):
            x = front+(back-front)*u
            return x,span*v,z+tilt*v+rise*(1-u)+crest*(1-4*v*v)*(1-.36*u)+dip*sin(pi*u)

        def sheet(v,low,high):
            # One continuous rolled sheet. A pair of end caps replaces
            # the hidden end faces of every separate rectangular segment.
            chord = [section(k/6,v) for k in range(7)]
            return ([(x,y,h+high) for x,y,h in chord]+
                    [(x,y,h+low) for x,y,h in reversed(chord)])

        self.porcelain.loft([sheet(i/bays-.5,-.16,.091) for i in range(bays+1)])
        for i in range(bays+1):
            v = i/bays-.5
            self.steel.loft([sheet(v+offset/span,-.317,.13) for offset in (-.067,.067)])
            if deck is not None and (i%2==0 or i==bays):
                for u in (.24,.81):
                    x,y,h = section(u,v)
                    self.ink.tube((x,y,deck-.29),(x,y,h-.19),.13,8)
                    self.steel.slab(x,y,deck,.62,.41,.197)
                x,y,h = section(.24,v)
                self.steel.tube((x,y,deck-.06),section(.012,v),.109,6)
            if i==bays:
                continue
            for mat,offset,thick,depth in ((self.trim,-.22,.52,.27),(self.edge,-.413,.094,.33)):
                rings = []
                for t in (v,v+1/bays):
                    x,y,h = section(0,t)
                    rings.append([(x+i*depth/2,y,h+offset+j*thick/2)
                                  for i,j in ((-1,-1),(-1,1),(1,1),(1,-1))])
                mat.loft(rings)
            # Follow the actual planar underside, even on strongly crowned
            # shades. This also keeps light housings in contact near the ends.
            centre = [section(1/6,t) for t in (v,v+1/bays)]
            for mat,offset,w,d in ((self.ink,-.197,.407,.131),(self.light,-.291,.284,.088)):
                rings = []
                for p in (.18,.82):
                    x,y,h = [l+(r-l)*p for l,r in zip(*centre)]
                    rings.append([(x+sx*w/2,y,h+offset+sz*d/2)
                                  for sx,sz in ((-1,-1),(-1,1),(1,1),(1,-1))])
                mat.loft(rings)


def control_tower(data):
    """Distinct skyline silhouettes over the three decks at pit exit."""
    style = data['id']
    scheme = {'A01':(0x117982,0xe7c574),'A02':(0x27445c,0xe5723c),
              'A03':(0x9d4a33,0xeeb95a),'A04':(0x224057,0x16c6bc)}[style]
    a = Architecture(data,*scheme)
    white,steel,dark,glass,tint,trim,edge,light = a.parts
    with a.local(*data['tower']):
        # Recessed stair core and two slender side service shafts.
        dark.slab(0,0,5.73,5.69,7.68,15.48)
        a.windows(-2.91,1.16,11.41,6.91,5,.03)
        for j in range(3):
            white.slab(-3.02,0,1.37+3.69*j,.49,7.84,.39)
        for s in sides:
            trim.slab(.65,s*3.88,6.33,4.01,.33,14.83)
            for i in range(7):
                steel.slab(-.81+i*.52,s*4.08,6.72,.132,.39,12.92)
            edge.slab(-2.73,s*3.76,6.35,.48,.46,14.61)
            steel.tube((-2.84,s*3.88,9.07),(-4.61,s*5.19,13.36),.18,8,tip=.266)
        for level in range(3):
            z = 13.29+level*3.22
            white.slab(0,0,z-.096,9.76,11.84,.36)
            a.rim(0,0,9.98,12.01,z,.81,trim if level!=1 else edge)
            a.windows(-4.433,z+.278,2.534,10.79,7,.245)
            for s in sides:
                with a.local(0,s*5.54,0,s*pi/2):
                    a.windows(0,z+.278,2.534,8.72,6,.178)
            a.soffit(-4.36,z-.327,10.62,4,1.36)
        a.rim(0,0,10.1,12.23,22.845,1.07)
        if style=='A01':
            # Paired spinnakers tensioned from the seaward corners.
            for s in sides:
                with a.local(0,3.11*s):
                    a.awning(-6.12,5.04,23.91,6.21,1.15,8,-1.01,1.82,deck=22.96)
                a.mast(3.89,5.41*s,22.93,5.09)
        elif style=='A02':
            # Opposing folded planes meet at a split clerestory. Separate
            # the two triangular leaves at the centre to preserve the ridge.
            for j in range(-8,8):
                x = (j+.5)*.766
                m = glass if j%3 else tint
                m.slab(x,0,24.65,.756,.196,.451*abs(x)+.128)
                steel.slab(x-.35,0,24.65,.083,.266,.451*abs(x-.35)+.17)
            for s in sides:
                white.slab(0,s*3.42,24.65,12.43,6.84,.34,s*.225)
                trim.slab(-6.16,s*3.42,24.59-1.385*s,.31,6.83,.49)
                for p in (-5,-3,-1,1,3,5):
                    edge.slab(p,s*3.42,24.89+s*.225*p,.138,6.84,.18)
                for end in sides:
                    x = end*4.87
                    steel.tube((x,s*5.46,22.76),(x,s*5.46,24.65+x*s*.225),.153,8)
                trim.tube((-5.97,s*6.74,24.65-1.34*s),(5.97,s*6.74,24.65+1.34*s),.237,8)
        elif style=='A03':
            for n in range(3):
                z = 23.36+n*.78
                a.rim(0,0,11.84-n*1.72,13.36-n*1.44,z,1.52,edge if n==1 else trim)
                for s in sides:
                    for q in sides:
                        steel.tube((s*3.25,q*4.65,22.84),(s*(5.69-n*.86),q*4.65,z),.131,8)
            for n in range(-4,5):
                white.slab(0,n*1.24,24.97,8.33,1.11,.159,-.058)
        else:
            # Cantilevered timing booth overlooking the approach on A04.
            a.awning(-6.95,5.26,23.43,14.11,.94,10,1.32,.47,deck=22.96)
            for s in sides:
                trim.tube((3.95,5.4*s,22.6),(-6.76,5.4*s,24.76),.163,8)
                edge.tube((3.95,5.4*s,22.6),(4.71,5.4*s,23.79),.26,8)
                a.mast(3.43,4.57*s,23.94,4.49)
            # Four luminous bars surround a concentric sporting chronograph.
            with a.local(0,-4.235,8.73):
                dark.tube((0,0,0),(0,-.28,0),2.79,48)
                edge.tube((0,-.28,0),(0,-.345,0),2.57,48)
                white.tube((0,-.35,0),(0,-.39,0),2.21,48)
                for k in range(12):
                    t = k*tau/12
                    dark.tube((1.66*cos(t),-.421,1.66*sin(t)),(2.025*cos(t),-.421,2.025*sin(t)),.089,6)
                trim.tube((0,-.45,0),(1.09,-.45,.88),.135,8)
                dark.tube((0,-.51,0),(-1.24,-.51,1.21),.098,8)
                edge.tube((0,-.41,0),(0,-.61,0),.237,12)
                for s in sides:
                    for h in (3.25,3.58):
                        light.slab(0,-.04,s*h,4.63,.12,.125)
    grid_gallery(a,style)
    return a.build()


def grid_gallery(a,style):
    """Carry the original tower's architectural language across the grid.
    The deck is kept open in front of the plant and the flag line. Each
    bay has an independent rear support and clips to its own foundation.
    """
    white,steel,dark,glass,tint,trim,edge,light = a.parts
    pitch = a.bay-.24
    for bay in a.route['garages']:
        i = bay['section']
        with a.local(*bay['frame']):
            # Align the shadow strip with the upper windows. Recess it
            # behind the front edge to leave the spectator rows visible.
            for level in (8.11,11.63):
                trim.slab(-4.36,0,level-.128,.199,pitch,.386)
                edge.slab(-4.474,0,level+.045,.127,pitch,.092)
                a.soffit(-3.02,level-.234,pitch,4,1.54)
            for s in sides:
                v = (pitch*.5-.16)*s
                steel.tube((-4.26,v,4.72),(-4.26,v,11.61),.127,6)
                white.tube((-4.26,v,8.17),(-1.01,v,11.31),.103,6)
                trim.slab(-4.26,v,9.82,.341,.271,3.34)
            if not -4<=i<=6:
                continue
            # The rear glazed volume stands behind the native roof fans.
            dark.slab(4.57,0,13.35,4.87,pitch-.12,3.33)
            a.windows(2.06,11.91,2.91,pitch-.28,6,.23)
            for s in sides:
                with a.local(4.54,s*pitch*.495,0,s*pi/2):
                    a.windows(-.027,11.98,2.87,4.81,3,.14)
            if style=='A01':
                # Lift the ends of the canopy like the sails at pit exit.
                a.awning(-2.67,7.6,15.55,pitch+.08,.71,6,-.67,.45)
                for s in sides:
                    steel.tube((2.26,s*5.69,13.99),(-2.47,s*5.69,16.12),.116,6)
            elif style=='A02':
                angle = .161*(1 if i%2 else -1)
                white.slab(2.42,0,15.93,10.71,pitch,.31,angle)
                trim.slab(-2.89,0,15.78-5.31*angle,.28,pitch,.57)
                for s in sides:
                    dark.slab(2.42,s*(pitch/2-.14),15.42,10.43,.237,1.19,angle)
                    edge.slab(2.42,s*(pitch/2-.14),16.14,10.87,.19,.139,angle)
            elif style=='A03':
                white.slab(2.49,0,15.16,10.43,pitch,.32,-.019)
                for k in range(8):
                    trim.slab(-2.27+k*.36,0,14.31+.146*k,.556,pitch,.131,-.42)
                for s in sides:
                    edge.tube((-2.41,s*5.61,14.01),(1.98,s*5.61,15.09),.131,6)
            else:
                # A04 has a shallow gull wing at the grid. Use the same
                # cyan stripe across the risers and the timing tower.
                crown = 1.13*max(0,1-abs(i-.5)/5.5)
                a.awning(-2.79,7.81,15.33,pitch+.02,.32+crown,4,.14,.43)
                for s in sides:
                    v = s*(pitch/2-.28)
                    steel.tube((3.41,v,13.61),(-2.71,v,15.55+crown),.168,8,tip=.11)
                    edge.tube((3.41,v,13.61),(7.68,v,15.27),.141,6)
                    dark.slab(6.28,v,15.19,.317,.26,1.29)
                if i==0:
                    a.mast(5.86,4.54,15.93,5.62)


def pits(data):
    """Long rooflines for the pit straight. The first field is the design
    bay, not a fixed repeat length shared across courses. Keep the existing
    hospitality terraces, animated flags and lower-level advertising visible.
    """
    scheme = {
        'AT':(6.4,20,0,15.81,0x1a3656,0xcc353b),
        'AU':(12.8,18,0,12.11,0x17766b,0xe4ba51),
        'HU':(12.8,17,0,12.23,0x394b57,0xaa293d),
        'IT3':(10.8,18,0,12.11,0xa32b24,0xd9954e),
        'RU':(12.8,18,0,12.11,0x326ba4,0x8cd0df),
        'ES2':(data['bay'],17,0,11.88,0x922b39,0xe3a932),
        'QA':(12,9,0,12.11,0x761d45,0xc2986c),
        'PT2':(13.4,13,0,11.88,0x183967,0xd2ad4c),
    }
    key = data['id']
    pitch,count,center,z,primary,secondary = scheme[key]
    a = Architecture(data,primary,secondary)
    white,steel,dark,glass,tint,trim,edge,light = a.parts
    madrid = {bay['section']:bay['frame'] for bay in data.get('garages',[])}
    for i in range(count):
        station = (i-(count-1)*.5)*pitch+center
        # Madrid has freestanding bays on the road tangent, the remaining
        # pit garages all use the unbanked grid frame of pitStation().
        if key=='ES2':
            if i-8 not in madrid:
                continue
            frame = a.local(*madrid[i-8])
        else:
            frame = a.pit(12.02,station,pitch,-1 if key=='IT3' else 1)
        with frame:
            y = -pitch*.5
            phase = 2*i/(count-1)-1
            if key=='AT':
                # Four independent roof wings, each five bays wide.
                k = i%5
                low,high = [z+.62+.74*sin(j*pi/5) for j in (k,k+1)]
                top = (low+high)/2
                a.awning(-4.79,10.84,top,pitch,1.18,2,.031,.36,high-low)
                for s in sides:
                    eave = low if s>0 else high
                    steel.tube((4.21,s*y,z-.17),(-4.52,s*y,eave+1.04),.143,6,tip=.092)
                    dark.tube((4.21,s*y,z-.17),(10.42,s*y,eave-.13),.13,6)
                if k in (0,4):
                    edge.slab(2.94,y*(1 if k==0 else -1),z+.53,15.23,.22,1.6,-.095)
                # Place the central bay's existing flag ahead of the roof.
                if k==2:
                    steel.slab(-3.04,0,top+1.02,.73,.65,.36)
            elif key=='AU':
                # Tension roofs peak at alternate corners. Curved valley
                # lines and diagonal stays define each triangular saddle.
                def sail(t,u,h=0):
                    peak = (1-u)*(.5+.5*cos(pi*(i+t)))+u*(.5-.5*cos(pi*(i+t)))
                    return -6.17+18.9*u,(t-.5)*pitch,z+3.7+3.34*peak-1.62*sin(pi*u)+h
                for row in range(5):
                    white.loft([[sail(j/6,(row+d)/5,lift) for d,lift in
                               ((0,-.113),(0,.11),(1,.11),(1,-.113))] for j in range(7)])
                for u in (0,1):
                    for j in range(6):
                        trim.tube(sail(j/6,u),sail((j+1)/6,u),.161,8)
                    mast = (-3.68+14.39*u,y,z-.31)
                    steel.tube(mast,sail(0,u),.199,8,tip=.106)
                    edge.tube(mast,sail(.49,u),.093,6)
                edge.tube(sail(0,i%2),sail(1,1-i%2),.089,6)
                dark.slab(-4.22,0,z+3.22,.39,pitch*.54,.163)
                for s in sides:
                    steel.tube((-4.22,s*pitch*.252,z+3.21),sail(.5+s*.252,.103),.054,6)
                light.slab(-4.22,0,z+3.11,.31,pitch*.51,.119)
            elif key=='HU':
                # Alternating cutbacks for the Budapest paddock club.
                end = -6.44+.52*(i%2)
                a.awning(end,9.6,z+3.11,pitch,1.24,3,.13,.064)
                a.windows(-.33,z+.05,3.73,pitch-.11,6,.36)
                for j in range(4):
                    t = y+(j+.26)*pitch/4
                    dark.slab(-2.06,t,z+2.09,3.47,.11,3.53)
                    steel.tube((-4.98,t,z),(-5.77,t,z+4.14),.126,6)
                    white.tube((-4.98,t,z),(-3.16,t,z+3.91),.124,6)
                edge.slab(-5.29,0,z+.18,.19,pitch,.412)
                if i%3==2:
                    a.mast(5.68,0,z+3.29,3.21)
            elif key=='IT3':
                # Mugello's serrated roof and clay-coloured return walls.
                ridge = z+2.63+.91*(1-phase**2)
                for s in sides:
                    end = s*5.32
                    white.slab(2.36+end,0,ridge-.726,10.68,pitch+.01,.253,-s*.136)
                    for rib in range(5):
                        edge.slab(2.36+end,y+rib*pitch/5,ridge-.551,10.69,.092,.141,-s*.136)
                trim.slab(-8.25,0,ridge-1.69,.29,pitch,.71)
                edge.slab(-8.34,0,ridge-1.89,.181,pitch,.133)
                for s in sides:
                    steel.tube((-2.33,s*y,z-.29),(-8.22,s*y,ridge-1.46),.147,6)
                    dark.tube((9.02,s*y,z-.23),(2.34,s*y,ridge),.151,6)
                    steel.tube((-2.33,s*y,z-.29),(2.34,s*y,ridge),.14,6)
                a.soffit(-7.17,ridge-1.43,pitch,2,1.94)
            elif key=='RU':
                # A continuous rolling edge in two shades, becoming a full
                # clerestory at midspan. Retain the lower flag sockets.
                def crest(t):
                    u = (i+t)/count
                    return z+3.68+1.13*sin(tau*3*u)+2.85*sin(pi*u)**2
                for part in range(4):
                    def section(t):
                        h,v = crest(t),y+pitch*t
                        return [(-6.01,v,h-.18),(-6.01,v,h+.18),(.45,v,h+.32),
                                (12.29,v,z+3.06),(12.29,v,z+2.68),(.45,v,h-.08)]
                    u,v = part/4,(part+1)/4
                    white.loft([section(u),section(v)])
                    for mat,dx,h,r in ((trim,-6.02,-.31,.258),(edge,-6.18,-.55,.099),(steel,1.06,.23,.089)):
                        mat.tube((dx,y+pitch*u,crest(u)+h),(dx,y+pitch*v,crest(v)+h),r,8)
                for index in range(5):
                    v = y+pitch*index/5
                    top = crest((index+.5)/5)-.12
                    mat = tint if (index+i)%3==0 else glass
                    mat.slab(.51,v+pitch/10,(z+top)/2,.21,pitch/5-.09,top-z)
                    steel.tube((.38,v,z-.26),(.38,v,crest(index/5)),.081,6)
                dark.tube((.54,y,z-.21),(-5.94,y,crest(0)-.2),.211,8,tip=.133)
                white.tube((.54,y,z-.21),(10,y,z+3.09),.173,8)
            elif key=='ES2':
                # Layered blinds plus paired yellow braces on the grid side.
                a.awning(-5.44,10.98,z+3.58,pitch-.04,.6,3,.41,.16)
                a.windows(2.18,z,3.92,pitch-.09,6,.35)
                for s in sides:
                    steel.tube((-3.91,s*3.18,z-.4),(-5.17,s*5.73,z+3.89),.146,6)
                    edge.tube((-3.91,s*3.18,z-.4),(-5.17,s*.52,z+3.89),.187,8,tip=.104)
                for j in range(6):
                    trim.slab(-3.14-j*.26,0,z+2.59+.23*j,.421,pitch-.19,.118,-.32)
                dark.slab(-4.12,0,z+.14,.29,pitch,.48)
            elif key=='QA':
                # Openwork bronze screen, crossed diamonds below a low arch.
                a.awning(-5.94,12.4,z+3.71,pitch,1.06,6,1.09,.23)
                a.windows(-1.09,z+.01,3.98,pitch-.12,6,.04)
                for q in range(5):
                    t = y+q*pitch/5
                    for s in sides:
                        edge.tube((-4.68,t+1.2,z+2.13),(-4.68,t,z+2.13+s*1.966),.077,6)
                        white.tube((-4.68,t+1.2,z+2.13),(-4.68,t+2.4,z+2.13+s*1.966),.084,6)
                    light.slab(-4.75,t+1.2,z+2.13,.141,.242,.38)
                trim.slab(-4.64,y,z+2.26,.39,.37,4.63)
                white.slab(-4.64,0,z+4.12,.27,pitch,.263)
            elif key=='PT2':
                # Open-sided striped canvas canopies, clear of the roof
                # service doors behind the existing spectator terrace.
                for j in range(6):
                    t = y+(j+.5)*pitch/6
                    mat = trim if j%3==1 else white
                    mat.slab(-1.61,t,z+3.45,7.81,pitch/6-.02,.143,-.139)
                    mat.slab(-5.52,t,z+3.8,.105,pitch/6-.022,.47)
                for s in sides:
                    steel.tube((1.89,s*y,z-.27),(1.89,s*y,z+2.96),.157,8)
                    edge.tube((1.89,s*y,z+.68),(-5.3,s*y,z+3.93),.107,8)
                dark.slab(-1.63,y,z+3.34,7.91,.17,.179,-.139)
                a.soffit(-4.21,z+3.64,pitch,3,1.62)
    return a.build()


def lounges(data):
    """Enlarge the visual weight of the existing glazed rooms. All floor
    datums are inherited from the uncompressed procedural buildings."""
    key = data['id']
    scheme = {'FR2':(0x183769,0xd32637),'FR3':(0x15396d,0xba2639),
              'NL':(0x213745,0xf47214),'ZA':(0xb21b31,0x202d36),
              'DE3':(0x1d4364,0xc22f39),'PT':(0x225987,0x25a3ab)}
    a = Architecture(data,*scheme[key])
    white,steel,dark,glass,tint,trim,edge,light = a.parts
    if key=='FR2':
        with a.local(a.wall+15.44):
            a.awning(-9.33,6.66,16.71,27.84,.47,14,.73,.11,deck=16.09)
            a.windows(-5.34,13.28,1.97,24.92,20,.106)
            for s in sides:
                with a.local(0,s*12.66,0,s*pi/2):
                    a.windows(0,12.23,3.43,10.09,7)
                for stripe,m in enumerate((trim,white,edge)):
                    m.slab(-.77,s*13.35,15.48+.23*stripe,14.28,.217,.218,.036)
                for k in range(5):
                    steel.tube((-7.54,s*(1.29+k*2.53),15.86),(-9.26,s*(1.29+k*2.53),17.47),.121,6)
            a.mast(4.29,6.18,17.12,5.78)
    elif key=='FR3':
        for station,span,depth,base in ((-28.8,28.8,285/28.8,11.83),(0,28.8,300/28.8,11.83),
                                       (28.8,28.8,250/28.8,11.83),(0,18,10,15.59)):
            with a.pit(16.63,station,span):
                half = depth/2
                a.windows(-half-.17,base+.98,2.35,span-.2,round(span/1.7),.13)
                a.rim(0,0,depth+2.66,span-.17,base+3.61,.61)
                a.soffit(-half-.77,base+3.32,span,9,1.53)
                for s in sides:
                    for i in range(5):
                        edge.slab(-half-1.37,span*s*.322,base+1.48+i*.331,.39,span*.293,.083,.21)
                if base>15:
                    a.awning(-6.99,6.41,base+4.17,span+.36,.49,10,.56,.16,deck=base+3.61)
    elif key=='NL':
        # Total width of the 34 door bays and the 8.5 m extra passage.
        with a.pit(17.18,(34*6.25+8.5)/2+11.4,22.8):
            a.awning(-10.3,6.61,9.31,22.94,1.17,12,.48,.63,deck=8.81)
            a.windows(-6.21,4.96,3.53,20.85,14,.273)
            a.rim(-1.08,0,15.67,22.62,8.75,.47,edge)
            for s in sides:
                with a.local(0,s*10.71,0,s*pi/2):
                    a.windows(-.04,4.89,3.61,12.14,7,.206)
                for k in range(3):
                    trim.tube((-10.24,s*(6.13+k*2),10.47),(-6.31,s*(6.13+k*2),8.74),.119,6)
                edge.tube((-10.28,s*10.68,4.71),(-8.61,s*10.26,8.77),.166,8)
                edge.tube((-9.87,s*9.66,4.51),(-1.09,s*6.54,.12),.324,8)
            a.mast(4.34,0,10.37,5.22)
    elif key=='ZA':
        with a.pit(21.52,45,98):
            a.awning(-11.83,10.67,19.18,99.45,1.06,28,.85,.38,deck=18.77)
            for j in range(-7,8):
                t = j*7
                for s in sides:
                    dark.tube((s*9.32,t,14.47),(s*10.53,t,18.56),.194,6)
                    white.tube((s*9.32,t,17.12),(s*10.59,t,18.51),.134,6)
                if j<7:
                    edge.slab(-10.53,t+3.5,18.56,.263,6.98,.381)
                    light.slab(-9.66,t+3.5,18.4,.19,5.41,.161)
                    for i in range(3):
                        steel.slab(-9.79-.324*i,t+3.5,17.59+i*.263,.561,6.92,.094,.5)
    elif key=='DE3':
        for z in (12.28,16.14,20):
            a.windows(-.193,z+.219,3.38,46.13,22,.16)
            a.soffit(-2.59,z-.24,46.17,11,2.48)
            for s in sides:
                with a.local(5.42,s*23.23,0,s*pi/2):
                    a.windows(0,z+.19,3.37,10.78,6,.17)
            trim.slab(-3.31,0,z-.134,.17,46.56,.391)
            edge.slab(-3.419,0,z-.226,.073,46.52,.106)
        # Preserve the roof spectators, shade just the cantilever.
        a.awning(-6.87,-.04,24.31,46.97,1.04,18,1.42,.21)
        for i in range(-5,6):
            steel.tube((-.1,i*4.59,23.88),(-6.85,i*4.59,25.33+1.35*(1-(i/5)**2)),.149,8)
    else:
        for j in range(3):
            z = .31+4.06*j
            a.windows(-7.77,z+.26,3.52,35.99,32,.081)
            a.rim(0,0,18.68,38.38,z,1.33)
            a.soffit(-8.58,z-.314,36.29,12,1.32)
            for s in sides:
                with a.local(0,s*18.08,0,s*pi/2):
                    a.windows(-.04,z+.312,3.35,15.04,10,.154)
        a.rim(0,0,19.09,37.69,12.55,1.49,edge)
        a.windows(-7.77,12.81,3.98,15.86,12,.19)
        a.awning(-10.49,9.78,17.59,20.33,.94,16,.52,1.07,deck=17.17)
    return a.build()


def classic(data):
    """Pressed metal reveals for the original timing and press boxes."""
    argentina = data['id']=='AR'
    a = Architecture(data,0x3276a2 if argentina else 0x205d49,0xb7d6e5 if argentina else 0xe6bf3e)
    white,steel,dark,glass,tint,trim,edge,light = a.parts
    pitch = 10.8
    with a.pit(11.73,pitch/2,pitch):
        levels = 3 if argentina else 2
        for i in range(levels):
            z = (8.76 if argentina else 8.31)+3.44*i
            a.rim(2.27,0,12.81,11.91,z,.56)
            a.windows(-2.586,z+.31,2.86,10.32,6,.195)
            for s in sides:
                with a.local(2.91,s*5.36,0,s*pi/2):
                    a.windows(0,z+.29,2.87,10.43,6,.13)
                edge.tube((-3.71,s*5.59,z),(-3.71,s*5.59,z+3.47),.148,6)
                for j in range(4):
                    edge.slab(2.55,s*(5.54+.123*j),z+2.57+.174*j,10.78,.311,.097)
            a.soffit(-3.44,z-.245,11.41,5,1.21)
        z += 3.44
        a.rim(2.27,0,13.92,12.49,z,1.12,edge)
        a.awning(-5.44,9.12,z+.37,12.61,.69,8,.36 if argentina else 1.14,.58,deck=z+.09)
        for k in range(-4,5):
            steel.tube((-4.37,1.46*k,z+.03),(-5.36,1.46*k,z+.97),.109,6)
        for s in sides:
            for j in (1,2):
                with a.local(y=s*pitch*j):
                    if j==1:
                        a.windows(-1.16,5.53,2.28,pitch-.21,6,.143)
                    if argentina or j==1:
                        a.soffit(-3.11,8.75 if argentina else 8.07,pitch,5,1.11)
                for k in range(3):
                    v = s*(pitch*(j-.5)+k*3.6)
                    trim.tube((-3.46,v,4.4),(-.61,v,2.94),.124,6)
            a.mast(7.54,s*4.36,z+.76,3.81)
    return a.build()


def imola_tower(data):
    a = Architecture(data,0xb32228,0xe6b88f,0x59819a)
    white,steel,dark,glass,tint,trim,edge,light = a.parts
    for n in range(4):
        w,d,z = 8.95+n*.82,11.04+n*.61,12.31+n*3.04
        a.rim(0,0,w+.48,d+.59,z,.74,white)
        a.windows(-w*.5+.18,z+.32,2.32,d-.78,7,.24)
        a.soffit(-w/2,z-.33,d-.64,5,1.34)
        for s in sides:
            if s>0 or n!=3:
                with a.local(0,s*(d*.5-.24),0,s*pi/2):
                    a.windows(0,z+.299,2.37,w-.68,6,.25)
            # A deep red blade marks each corner, but leaves the approach
            # opening and the original IMOLA fascia at level 4 clear.
            trim.slab(-w*.5-.13,s*(d*.5-.23),z+1.63,.577,.566,2.88,-.079)
            edge.slab(-w*.5-.42,s*(d*.5-.23),z+1.62,.071,.31,2.56)
            for j in range(3):
                trim.slab(-w*.5-.23,s*d*.234,z+2.07+.196*j,.49,d*.388,.116,.112)
    a.rim(0,0,12.62,14.43,24.99,.75)
    a.awning(-6.94,6.72,25.44,14.68,.39,10,.21,.33,deck=25.11)
    for s in sides:
        for n in range(7):
            trim.slab(-3+n,5.24*s,6.64,.69,.29,11.41)
            dark.slab(-3+n,5.416*s,6.64,.11,.09,11.39)
        steel.tube((s*3.06,-4.95,7.06),(s*4.48,-5.34,12.1),.17,6)
    return a.build()


def ring_lodge(data):
    a = Architecture(data,0xb72b37,0xecc56c)
    white,steel,dark,glass,tint,trim,edge,light = a.parts
    with a.local(4.22,data['depth']):
        a.rim(0,-.79,36.04,14.71,12.28,1.42)
        # Entrance straight looks at the broad -Y face of the club house.
        with a.local(0,-6.13,0,-pi/2):
            a.windows(0,7.95,3.19,32.66,16,.125)
            a.soffit(-2.83,7.344,33.28,12,1.69)
            a.awning(-3.96,11.93,12.79,36.52,.44,20,2.86,.36,deck=12.39)
        for s in sides:
            with a.local(s*16.73,0,0,0 if s<0 else pi):
                a.windows(0,7.89,3.96,11.63,6,.151)
            for i in range(5):
                x = s*(2.1+i*3.74)
                top = 13.2+2.86*(1-(x/18.26)**2)
                steel.tube((x,-6.16,11.76),(x,-9.76,top-.09),.156,8)
                white.tube((x,3.96,12.24),(x,-9.76,top-.09),.116,8)
                dark.slab(x,-5.92,2.92,2.96,.21,5.31)
                trim.slab(x,-6.06,5.39,2.96,.12,.47)
                for j in range(8):
                    steel.slab(x,-6.07,.39+.599*j,2.93,.25,.053)
        a.mast(11.31,3.67,13.78,5.41)
    return a.build()


def crossing(data):
    key = data['id']
    scheme = {'BR':(0x177654,0xffcf31),'CA':(0xb32235,0xf5e8d7),
              'US5':(0x264972,0x84c7e6),'US9':(0x1a454f,0xf4af38),'ES':(0xb92136,0xe8bd48)}
    a = Architecture(data,*scheme[key])
    white,steel,dark,glass,tint,trim,edge,light = a.parts
    if key=='CA':
        # Road bridge over the second chicane. Recess all lower flanges
        # behind the existing red sign and keep the track span unobstructed.
        pier = data['span']
        for s in sides:
            for h in (8.18,8.81,9.22):
                steel.slab(0,s*7.41,h,94.17,.107,.133)
            for i in range(-20,21):
                white.slab(i*2.33,s*7.39,8.6,.109,.173,1.38)
            for sy in sides:
                steel.slab(s*pier,sy*7.33,3.89,2.47,.162,3.01)
                dark.slab(s*pier,sy*7.48,5.41,3.72,.267,.83)
                trim.slab(s*pier,sy*7.66,5.52,3.68,.152,.42)
                for k in range(-3,4):
                    light.tube((s*pier+k*.399,sy*7.75,5.41),(s*pier+k*.399,sy*7.84,5.41),.089,6)
            for i in range(5):
                y = (i-2)*2.61
                steel.tube((s*(pier-1.19),y,3.84),(s*(pier-3.64),y,6.27),.163,6)
                dark.slab(s*(pier-1.33),y,3.23,.181,.369,5.17)
            for start,end in ((-47,-pier-.49),(pier+.49,47)):
                trim.slab((start+end)/2,s*7.55,7.44,end-start,.238,1.14)
                white.slab((start+end)/2,s*7.72,7.08,end-start,.139,.232)
        for j in range(9):
            y = (j-4)*1.71
            dark.slab(0,y,6.283,93.97,.73,.129)
            if j%2==1:
                for k in range(-4,5):
                    steel.slab(k*3,y,6.192,2.36,.41,.149)
                    light.slab(k*3,y,6.075,2.156,.32,.091)
        for k in range(-6,7):
            x = k*pier/7
            steel.slab(x,0,6.418,.167,14.2,.361)
            for s in sides:
                if abs(x)<pier-1.87:
                    trim.slab(x,s*7.389,8.42,pier/7-.079,.268,.24)
    elif key=='ES':
        # Skylight vault above the double-height hospitality bridge. Expose
        # ribs on both faces without covering the original approach sign.
        for s in sides:
            height = 30 if s>0 else 22.6
            x = 34.66*s
            a.rim(x,0,10.07,15.77,height-.16,.76)
            for side in sides:
                for i in range(4):
                    edge.slab(x-s*(3.31-.47*i),side*7.86,height*.5,.191,.3,height-.63)
                for k in range(8):
                    dark.slab(x+s*1.29,side*7.85,1.68+k*(height-1.58)/8,4.36,.165,.154)
            for h in (14.62,20.19):
                steel.slab(0,s*7.65,h,60.38,.37,.22)
                light.slab(0,s*7.879,h+.02,59.96,.107,.094)
            for j in range(12):
                cx = (j-5.5)*5
                a0,a1 = cx-2.5,cx+2.5
                trim.tube((a0,s*7.83,14.69),(a1,s*7.83,20.17),.113,6)
                steel.tube((a0,s*7.83,20.17),(a1,s*7.83,14.69),.086,6)
                steel.slab(cx,s*6.77,12.22,2.42,.51,.19)
                light.slab(cx,s*6.77,12.09,2.26,.379,.119)
        for i in range(13):
            x = i*5-30
            for s in sides:
                white.tube((x,s*7.1,20.49),(x,s*7.1,24.39),.132,6)
                steel.tube((x,s*7.1,23.09),(x,s*5.22,25.21),.111,6)
            for j in range(10):
                def span(v):
                    y = 7.33*v
                    return y,24.33+1.97*(1-v*v)
                y0,z0 = span(j/5-1)
                y1,z1 = span((j+1)/5-1)
                trim.tube((x,y0,z0),(x,y1,z1),.141,8)
                if i<12:
                    mat = glass if (j+i)%5==0 else white
                    mat.loft([[(t,y0,z0-.13),(t,y1,z1-.13),(t,y1,z1+.053),(t,y0,z0+.053)] for t in (x+.036,x+4.964)])
    else:
        if key=='BR':
            half,forward,level,floor_h,center,bays = data['span']+.94,1.79,9.29,6.184,0,16
        elif key=='US5':
            half,forward,level,floor_h,center,bays = 28.05,1.89,10.23,6.52,0,18
        else:
            half,forward,level,floor_h,center,bays = 20.65,1.81,10.04,6.54,.6,14
        pitch = 2*half/bays
        with a.local(center):
            # Bowstring trusses with varying depth over the central bays.
            def rib(t,y,z=0):
                u = t*2/bays-1
                curve = (1-u*u)*(3.67 if key=='US5' else 2.19)
                if key=='BR':
                    curve += .91*sin(pi*t/bays*2)**2
                return u*half,y,level+.11+curve+z
            for s in sides:
                y = s*forward
                trim.slab(0,y,level-.02,2*half+.22,.323,.327)
                edge.slab(0,y*1.074,level-.124,2*half+.23,.157,.12)
                dark.slab(0,y*.8,floor_h,2*half-.34,.32,.147)
                for j in range(bays):
                    x = -half+j*pitch
                    for n in (j,j+.5):
                        white.tube(rib(n,y),rib(n+.5,y),.185,8)
                        trim.tube(rib(n,y,.234),rib(n+.5,y,.234),.075,6)
                    if j:
                        steel.tube(rib(j,y),(x,y,level),.092,6)
                    steel.tube(rib(j+.5,y),(x+(j%2)*pitch,y,level),.091,6)
                    if j%2==0:
                        dark.slab(x+pitch*.5,y*.523,floor_h-.06,pitch*.75,.436,.143)
                        light.slab(x+pitch*.5,y*.523,floor_h-.157,pitch*.67,.313,.079)
                for x in (-half+.59,half-.59):
                    dark.slab(x,y,level-.047,.804,.467,.494)
                    edge.slab(x,y*1.106,level-.041,.49,.19,.263)
            for j in range(bays):
                x = -half+j*pitch
                steel.tube(rib(j,-forward),rib(j,forward),.138,6)
                if j%2==0:
                    steel.tube(rib(j,-forward),rib(j+1,forward),.082,6)
                if key!='US5' or j%3==0:
                    white.slab(x,0,floor_h+.09,.24,forward*1.88,.166)
                if key=='BR':
                    edge.slab(x+pitch/2,0,floor_h+.12,pitch-.05,.22,.213)
                else:
                    mat = glass if j%3==0 else tint
                    # Narrow overhead sun strip, keeping most of the sky open.
                    mat.loft([[(r[0],v,r[2]+h) for v,h in ((-.46,-.106),(.46,-.106),(.46,.017),(-.46,.017))]
                              for r in (rib(j,0),rib(j+1,0))])
    return a.build()


def castle(data):
    """Buttresses on the basalt ledge, broken curtain walls and an
    arcaded gatehouse. Leave the centre of the keep open for its flag."""
    a = Architecture(data,0x776653,0x8b8475,0x514839,0xb7a98d)
    limestone,steel,dark,oak,tint,basalt,stone,light = a.parts
    with a.local(z=76):
        for s in sides:
            for j in range(18):
                x = -25.5+3*j
                h = 4.6+1.26*sin(.42*(x-1.5))
                with a.local(x,s*19.18):
                    if j%3==0:
                        stone.slab(0,0,h/2-1.58,1.21,1.51,h+3.16)
                        limestone.slab(0,0,h-.16,1.41,1.73,.42)
                    for row in range(3):
                        m = stone if (j+row)%3 else basalt
                        m.slab(.32*sin(j),0,row*.81+.22,2.52,.43,.81)
                    if j%2==0:
                        stone.slab(0,-s*.81,h+.44,1.28,1.64,1.74)
                # The lower edge descends along the hill, breaking the
                # silhouette of the original circular terrain mesh.
                if j%2==0:
                    basalt.tube((x,s*29,-3),(x,s*21,1.93),3.36,6,tip=1.59)
            for x in (-27,27):
                radius = 3.62 if x>0 else 4.11
                with a.local(x,18*s):
                    band(stone,19,[(radius-.15,0),(radius-.15,3.21),(radius+.21,3.21),
                                   (radius+.75,1.08),(radius+1.05,-1.2)])
                    for j in range(12):
                        h = 6.73+1.8*cos(j*.74)
                        panel(basalt,tau*j/12,radius+.09,h/2,1.26,.486,h)
                        panel(limestone,tau*j/12,radius+.17,h+.18,1.38,.65,.378)
        # A pair of piers and a true arch frame the gap in the west wall.
        with a.local(-27,0,0,pi/2):
            for s in sides:
                basalt.slab(s*3.18,0,2.84,2.4,3.96,7.83)
                limestone.slab(s*3.18,0,6.86,2.75,4.21,.52)
                for i in range(6):
                    stone.slab(2.31*s,-2.07,i*.651+.34,.79,.48,.633)
            for i in range(11):
                start,stop = (i/11-.5)*pi,((i+1)/11-.5)*pi
                arc(limestone if i%2 else stone,start+.006,stop-.006,
                    [(-2.33,1.96),(1.98,1.96),(1.98,3.31),(-2.33,3.31)],3,lift=3.87)
            oak.slab(0,.91,2.65,4.19,.26,6.2)
            for i in range(-5,6):
                basalt.slab(i*.38,.741,2.62,.053,.114,5.91)
        with a.local(6,-1.4):
            for z in (4.6,12.41,21.67,25.04):
                band(limestone,36,[(5.48,z-.31),(5.48,z+.34),(6.14,z+.34),(6.14,z+.05),(5.86,z-.31)])
            for j in range(18):
                t = j*tau/18
                panel(stone,t,5.73,23.43,1.01,.62,2.84)
                if j%2==0:
                    panel(dark,t,5.84,18.24,.69,.32,1.96)
                    panel(limestone,t,5.93,17.21,1.13,.48,.19)
                    panel(stone,t,5.82,25.73,1.42,.877,1.21)
                    panel(limestone,t,5.84,26.38,1.55,.969,.17)
    return a.build()


def istanbul(data):
    a = Architecture(data,0x963737,0xe3a359,0x678da4,0xf0dbaf)
    alabaster,steel,dark,glass,tint,clay,gilt,light = a.parts
    for frame in data['towers']:
        with a.local(*frame):
            # Fully articulated sixteen-sided drums, matching both ends
            # of the existing pit lane. The central flagpoles stay free.
            for n in range(7):
                z = .57+3.85*n
                band(dark,32,[(11.31,z-.44),(11.31,z+.14),(12.08,z+.14),(12.11,z-.16),(11.93,z-.44)])
                band(alabaster,32,[(11.82,z-.18),(11.82,z+.254),(12.19,z+.254),(12.19,z-.18)])
                band(clay if n==6 else gilt,32,[(12.11,z-.31),(12.11,z-.138),(12.22,z-.138),(12.22,z-.31)])
                for k in range(16):
                    t = tau*(k+.5)/16
                    mat = glass if (k+n*3)%7 else tint
                    panel(mat,t,10.467,z+1.994,3.897,.184,3.36)
                    panel(steel,t,10.63,z+2.09,.104,.132,3.36)
                    panel(alabaster,t,10.699,z+2.997,4.03,.272,.124)
                    if k%2==0:
                        panel(light,t,11.46,z-.253,1.46,.35,.115)
                        panel(dark,t,11.61,z+1.23,3.75,.22,.123)
            # Staggered tile courses and hip caps for the conical roofs.
            for j in range(8):
                r = 12.36-j*1.417
                z = 28+j*.658
                band(clay,32,[(r-1.73,z-.01),(r-1.73,z+.76),(r-1.16,z+.7),(r+.11,z+.12),(r+.11,z-.077)])
            for k in range(16):
                t = tau*k/16
                gilt.tube(radial(t,12.41,28.24),radial(t,.24,33.72),.096,8,tip=.053)
                alabaster.tube(radial(t,11.88,25.57),radial(t,11.88,27.46),.114,8)
            band(alabaster,32,[(11.62,27.36),(11.62,28.07),(12.96,28.07),(12.84,27.78),(12.41,27.36)])
            band(gilt,32,[(12.48,27.58),(12.48,27.82),(13.02,27.82),(12.9,27.58)])
    return a.build()


def corniche_mosque(data):
    a = Architecture(data,0x228e94,0xc99e51,0x427c83,0xf6eed5)
    limestone,steel,dark,glass,tint,jade,gold,light = a.parts
    # Meridian ribs follow the existing lathe exactly. Two skirt courses
    # meet above the recessed clerestory windows of the drum.
    outline = [(13.1,14.84),(13.14,16),(12.76,18.15),(11.93,20.07),
               (10.69,22.1),(8.73,23.98),(6.59,25.43),(4,26.39),(1.28,27.1)]
    for j in range(32):
        t = tau*j/32
        for (r,z),(r1,z1) in zip(outline,outline[1:]):
            mat = gold if j%4==0 else jade
            mat.tube(radial(t,r,z),radial(t,r1,z1),.118,6,tip=.084)
        panel(glass,t,13.657,12.93,1.67,.24,2.02)
        for s in sides:
            panel(limestone,t,13.817,12.74,.155,.219,1.86,s*.847)
            gold.tube(radial(t,13.83,13.64,.84*s),radial(t,13.83,14.11),.086,6)
        panel(gold,t,13.818,12.92,.064,.188,2.19)
    for z,r in ((11.38,14.12),(14.54,14.16),(16.08,13.19),(26.96,1.77)):
        band(gold,64,[(r-.38,z-.19),(r-.38,z+.18),(r+.15,z+.18),(r+.15,z-.118)])
    for s in sides:
        for angle,length,count,offset in ((s*pi/2,64,16,22),(0 if s<0 else pi,44,10,32)):
            with a.local(0,0,0,angle):
                for j in range(count):
                    w = length/count
                    x = -length/2+w*(j+.5)
                    with a.local(x,-offset):
                        # Pointed two-centre arcade with gold reveals and
                        # a downward-facing luminaire recessed in each bay.
                        for k in sides:
                            points = [(k*w*.5,6.58),(k*w*.424,7.31),(k*w*.311,8.06),(k*w*.165,8.51),(0,9.08)]
                            for (u,z),(v,h) in zip(points,points[1:]):
                                limestone.tube((u,-.32,z),(v,-.32,h),.218,8)
                                gold.tube((u,-.543,z),(v,-.543,h),.071,6)
                        gold.tube((0,0,8.45),(0,0,9.41),.052,6)
                        light.tube((0,0,8.28),(0,0,8.64),.09,8,tip=.26)
                        jade.slab(0,-2.21,9.72,w-.07,.197,.21)
                        gold.slab(0,-2.26,9.58,w-.038,.209,.077)
    with a.local(19,27):
        for r,z in ((2.29,17.68),(2.7,26.33),(2.22,34.59),(1.34,40.09)):
            band(gold,24,[(r-.47,z-.19),(r-.47,z+.18),(r+.15,z+.18),(r+.14,z-.1)])
        for i in range(12):
            t = i*tau/12
            for r,z,h in ((2.19,14.04,6.6),(1.86,21.67,4.76),(1.48,30.48,5.31),(1.05,37.31,3.91)):
                panel(jade if i%3 else glass,t,r,z,.387,.162,h)
                panel(gold,t,r+.079,z,.058,.142,h)
    return a.build()


def sphere_entry(data):
    """The animated LED dome remains entirely in the renderer. Only build
    the entrance plinth, canopies and ground-level lighting outside it."""
    a = Architecture(data,0x154773,0x3b9fba,0x526c9c)
    white,steel,dark,glass,tint,blue,cyan,light = a.parts
    pink = Finish('Magenta neon',0xec407d,.14,.25,.69)
    band(dark,128,[(72.91,3.63),(72.91,4.31),(74.79,4.31),(74.97,4.14),(74.82,3.63)])
    for j in range(24):
        t = j*tau/24
        lamp = cyan if j%3==0 else pink
        for k in range(4):
            v = t+k*tau/96
            panel(lamp,v,74.93,3.88,4.81,.179,.16)
            if k:
                panel(glass if k%2 else tint,v,73.36,1.44,4.59,.116,2.76)
                panel(steel,v,73.49,1.48,.098,.149,2.81)
                panel(white,v,73.49,2.75,4.67,.22,.126)
        for s in sides:
            dark.tube(radial(t,76.16,.07,s*2.4),radial(t,76.16,3.71,s*2.4),.186,8)
            steel.tube(radial(t,76.16,1.78,s*2.4),radial(t,79.47,3.81,s*2.4),.128,8)
            light.tube(radial(t,76.34,.367,s*2.4),radial(t,76.34,3.45,s*2.4),.074,6)
        for row in range(4):
            panel(blue,t,76.3+.31*row,.087-.076*row,5.69+.46*row,6.13,.119)
        for n in range(6):
            u = (n-2.5)*1.33
            mat = lamp if n in (0,5) else steel
            panel(mat,t,76.69,3.84-.036*u*u,1.322,6.61,.233,u)
            panel(light,t,79.78,3.69-.036*u*u,1.22,.204,.098,u)
        for i in range(-2,3):
            panel(steel,t,73.96,1.52,.148,.174,2.82,i*1.096)
            panel(lamp,t,74.13,3.16,.817,.18,.154,i*1.096)
    return a.build()+[pink]


def stadium(data):
    """Linked suites following measured turn tangents or oval banking."""
    key = data['id']
    scheme = {'US7':(0x143865,0xd03942),'US8':(0x224e85,0xbc283d),'MX':(0x168464,0xc63a3c)}
    a = Architecture(data,*scheme[key])
    white,steel,dark,glass,tint,trim,edge,light = a.parts
    if key=='MX':
        # Follow the separated sections of Foro Sol. The monumental roof is
        # carried only by the rear of the boxes, clear of the corner apexes.
        for part in data['suites']:
            side,y = part['side'],part['shift']
            top,width,k = part['top'],part['span'],part['index']
            with a.local(*part['frame']),a.local(0,y,0,pi if side<0 else 0):
                for z in (top-5.91,top-3.33):
                    a.windows(-.63,z+.12,1.88,width-.31,4,.18)
                    white.slab(-.77,0,z+2.08,.74,width-.026,.23)
                    edge.slab(-1.09,0,z+2.01,.19,width-.024,.143)
                for s in sides:
                    dark.tube((-.82,s*3.88,top-6.1),(-.82,s*3.88,top+.52),.113,6)
                    steel.tube((-.82,s*3.88,top-2.71),(-5.73,s*3.88,top+.93),.169,8)
                # The rear edge stops in front of the floodlight supports.
                a.awning(-6.73,-.63,top+.46,width,1.11,3,.291,.081)
                if k%4==1:
                    for h in (2.21,4.62,6.99):
                        steel.slab(-.19,0,top+h,.57,.648,.237)
                    dark.slab(-.03,0,top+8.39,.31,4.74,1.68)
                    for j in range(4):
                        y = (j-1.5)*1.08
                        for t in (-.29,.29):
                            light.slab(-.591,y,top+8.4+t,.16,.78,.452)
    elif key=='US7':
        # The press terrace above the three-tier tri-oval follows thirteen
        # individual foundation frames, each with its own slope and tangent.
        for i,frame in enumerate(data['boxes']):
            with a.local(*frame):
                a.windows(-.16,39.87,4.163,14.09,7,.35)
                a.awning(-8.12,10.16,45.03,14.42,1.07,4,.31,.41,deck=44.61)
                a.soffit(-5.38,44.03,14.28,4,2.27)
                for s in sides:
                    steel.tube((-.21,s*6.78,43.36),(-7.8,s*6.78,46.01),.193,8)
                    trim.tube((6.18,s*6.75,44.61),(-7.8,s*6.78,46.01),.171,8)
                    dark.tube((4.16,s*6.69,44.41),(4.16,s*6.69,47.11),.201,8)
                lamp = edge if i%2 else white
                lamp.slab(-7.94,0,45.41,.317,14.27,.296)
                for k in range(5):
                    y = (k-2)*2.77
                    dark.slab(-7.18,y,44.93,.61,2.55,.61)
                    light.slab(-7.54,y,44.89,.141,2.28,.386)
                # Second window ribbon at the mezzanine. Use the same frame
                # because the game only changes the lateral offset here.
                a.windows(-15.09,23.02,4.12,14.06,6,.146)
                trim.slab(-17.42,0,27.63,.48,14.13,.64)
                white.slab(-17.66,0,27.45,.17,14.19,.148)
                if i%4==0:
                    a.mast(2.38,3.34,45.84,4.89)
    else:
        z = 2.12+31*.46
        for i,frame in enumerate(data['boxes']):
            with a.local(*frame):
                a.windows(-.833,z+.28,3.83,a.bay-.074,8,.205)
                a.awning(-4.69,7.81,z+5.53,a.bay,.64,4,.29,.17,deck=z+4.58)
                a.soffit(-2.31,z+4.12,a.bay,5,1.69)
                for s in sides:
                    steel.tube((-.39,s*5.4,z+3.43),(-4.47,s*5.4,z+6.06),.173,6)
                    edge.tube((5.21,s*5.4,z+4.49),(-4.47,s*5.4,z+6.06),.151,6)
                if i not in (3,4):
                    for j in range(10):
                        for k in (0,1):
                            m = trim if (j+k)%2 else white
                            m.slab(-2.971,(j-4.5)*a.bay/10,z+4.19+.425*k,.145,a.bay/10-.027,.417)
                else:
                    edge.slab(-3.18,0,z+3.42,.116,a.bay,.163)
                if i in (0,7):
                    with a.local(2.68,(1 if i==7 else -1)*a.bay*.502,0,pi/2 if i==7 else -pi/2):
                        a.windows(-.07,z+.33,3.88,6.47,5,.167)
    return a.build()


RECIPES = {
    **dict.fromkeys(('A01','A02','A03','A04'),control_tower),
    **dict.fromkeys(('AT','AU','ES2','HU','IT3','PT2','QA','RU'),pits),
    **dict.fromkeys(('DE3','FR2','FR3','NL','PT','ZA'),lounges),
    **dict.fromkeys(('BR','CA','ES','US5','US9'),crossing),
    **dict.fromkeys(('MX','US7','US8'),stadium),
    'AR': classic, 'BR2': classic, 'IT2': imola_tower, 'DE': ring_lodge,
    'DE2': castle, 'TR': istanbul, 'SA': corniche_mosque, 'US3': sphere_entry,
}


SCENES = {
    'monaco-sainte-devote': monaco,
    'austin-observation': austin,
    'sakhir-tower': sakhir,
    'baku-old-town': baku,
    'sarthe-arch': sarthe,
    'anderson-bridge': anderson,
    'yas-marina-hotel': yas,
    'miami-gardens': miami,
    'sepang-grandstand': sepang,
    'indy-road-pagoda': lambda: pagoda(False),
    'indy-oval-pagoda': lambda: pagoda(True),
}

if __name__ == '__main__':
    names = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    selected = names or [*SCENES, *('venue-'+key for key in RECIPES)]
    keys = [name[6:] for name in selected if name.startswith('venue-')]
    if keys:
        frames = HERE.with_name('venue-frames.mjs')
        routes = json.loads(subprocess.check_output(['node',str(frames),*keys],cwd=HERE.parent))
    for name in selected:
        if name in SCENES:
            build(name, SCENES[name], (HERE, HELPER))
        else:
            key = name[6:]
            build(name, lambda: RECIPES[key](routes[key]), (HERE, HELPER, frames))
