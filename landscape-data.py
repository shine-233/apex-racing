"""Rebuild APEX's projected terrain from Copernicus DEM GLO-90 and GLO-30.

CPython + NumPy, SciPy and Pillow. Source rasters stay in the authoring cache.
The car never contacts this horizon mesh. For registration see landscape-register.py.
"""
from pathlib import Path
from math import atan2, cos, sin, radians, degrees, floor
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
from hashlib import file_digest, sha256
from shutil import copyfileobj
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from typing import NamedTuple
import sys
import json
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates, gaussian_filter, gaussian_filter1d

BASE = Path(__file__).resolve().parent
DATA = BASE/'landscape-data'
DATA.mkdir(exist_ok=True)
EARTH = 6371000
FINE_LIMIT = 9500
CITY = ('CN','SG','US2','US3','AZ','ES2')
# N40_00_E049 is missing from the public GLO-30 product. Use the real
# GLO-90 raster throughout Baku, including the shore below mean sea level.
FINE = {'AT','BE','MC','JP','IT','DE','DE2','IT3','US9','US5','BR2','IT2','PT','ES','FR2','PT2',
        'CN','SG','US2','US3','ES2'}


class Site(NamedTuple):
    lat: float
    lon: float
    datum: float        # track elevation reference, metres above EGM2008
    heading: float      # clockwise from geographic north to game forward, radians
    near: int           # nearest sampled distance, metres
    far: int
    palette: str
    range: int          # source radius of the game's first ridge
    dynamic: bool = False
    snow: int = 8000
    local_scale: float = 0.0   # non-surveyed tracks use the route's bounding box
    center_y: float = 0.0


# The first five use terrain.js/mountainSurvey bearings. The other coordinate frames
# come from landscape-register.py, using the game's own ridge or route centre.
# The final 19 tracks use a constant scale computed by terrain.js from the box.
SITES = {
    'AT': Site(47.2245,14.7644,705,atan2(-594,-164),2400,35500,'alps',16600,True,2480),
    'IT': Site(45.62056,9.28944,175,atan2(88,917),3000,141000,'alps',33800,True,3100),
    'JP': Site(34.8417,136.5389,45,atan2(390,-473),2400,43600,'sugi',20200,True,2090),
    'MX': Site(19.40611,-99.09250,2238,atan2(411,-57),3100,79800,'basalt',59400,True,4900),
    'RU': Site(43.41028,39.9682722,6,atan2(-108,-168),2700,71700,'caucasus',43700,True,2770),
    'BE': Site(50.4370783,5.9702712,422,radians(335.00000),2170,17200,'spruce',6900),
    'MC': Site(43.7378081,7.4247932,7,radians(356.00000),1250,23200,'riviera',3600),
    'DE': Site(50.3336136,6.9446679,619,radians(224.53000),1800,17100,'spruce',6600),
    'DE2': Site(50.3609680,6.9602080,623,radians(325.05900),5090,22700,'spruce',12000),
    'IT2': Site(44.3408020,11.7137465,39,radians(270.78158),1840,28800,'orchard',12000),
    'IT3': Site(43.9975890,11.3714650,265,radians(24.50000),2380,28500,'orchard',13300),
    'FR2': Site(43.2536107,5.7917613,426,radians(127.32573),2250,29800,'riviera',14100),
    'FR3': Site(46.8634702,3.1659561,219,radians(50.88560),2200,18800,'pasture',11800),
    'DE3': Site(49.3302260,8.5735444,100,radians(333.83999),2370,34100,'pasture',17900),
    'HU': Site(47.5835330,19.2502807,237,radians(308.64938),1770,22800,'pasture',12100),
    'US9': Site(36.5843858,-121.7535997,234.5,radians(216.32600),1950,28500,'chaparral',12400),
    'US5': Site(42.3395694,-76.9204209,480,radians(3.63665),2350,23500,'spruce',11800),
    'US8': Site(36.6346000,-79.8514000,220,radians(201.00000),1150,17500,'spruce',10800),
    'US': Site(30.1358693,-97.6342677,155,radians(128.55849),2410,18800,'savanna',13800),
    'PT': Site(37.2328566,-8.6275526,100,radians(344.00000),1750,24700,'chaparral',13100),
    'PT2': Site(38.7509177,-9.3948164,132,radians(204.40532),1850,19700,'riviera',10800),
    'GB': Site(52.0710342,-1.0168941,152,radians(85.02490),2250,19700,'pasture',13400),
    'ES': Site(41.5694943,2.2559371,120,radians(212.19889),1850,36100,'orchard',15200),
    'ZA': Site(-25.9973687,28.0674295,1466,radians(41.98345),1880,23800,'savanna',12700),
    'BR': Site(-23.7017375,-46.6969208,780,radians(165.51137),1880,26500,'humid',11900),
    'TR': Site(40.9576027,29.4074734,129,radians(77.50187),1980,21400,'orchard',11100),
    'MY': Site(2.7607135,101.7378843,38,radians(265.29241),2160,27200,'humid',11900),
    'FR': Site(47.9290000,0.2280000,53.2,radians(14.00000),3950,24000,'pasture',0,local_scale=0.0227636815,center_y=1.1000),
    'AU': Site(-37.8464152,144.9729443,3.4,radians(314.63937),2400,42500,'pasture',0,local_scale=0.0430000000,center_y=1.3000),
    'BH': Site(26.0307914,50.5147528,11.1,radians(1.59623),2030,19900,'desert',0,local_scale=0.0430000000,center_y=6.5500),
    'NL': Site(52.3871591,4.5482024,5,radians(22.47279),1680,13900,'dunes',0,local_scale=0.0430000000,center_y=3.7000),
    'CA': Site(45.5073459,-73.5260811,7.5,radians(167.87208),2500,26400,'spruce',0,local_scale=0.0430000000,center_y=0.6999),
    'AE': Site(24.4755857,54.6048797,6,radians(82.28133),2050,18300,'desert',0,local_scale=0.0430000000,center_y=4.2500),
    'BR2': Site(-22.9801627,-43.3946403,3.2,radians(90.40288),1820,33300,'humid',0,local_scale=0.0430000000,center_y=0.0550),
    'SA': Site(21.6381645,39.0967132,2.5,radians(341.11324),2670,49000,'desert',0,local_scale=0.0430000000,center_y=0.1000),
    'QA': Site(25.4932007,51.4531630,11.9,radians(331.35325),2020,16400,'desert',0,local_scale=0.0430000000,center_y=0.3500),
    'US4': Site(39.7925180,-86.2326429,224.5,radians(359.40173),1910,15900,'pasture',0,local_scale=0.0430000000,center_y=-0.2500),
    'AR': Site(-34.6954898,-58.4582601,11.1,radians(33.84445),1940,14600,'pasture',0,local_scale=0.0430000000,center_y=0.2500),
    'US6': Site(39.7950000,-86.2346000,224.5,radians(179.40000),1910,15900,'pasture',0,local_scale=0.0430000000,center_y=0.0000),
    'US7': Site(29.1850000,-81.0700000,7.7,radians(240.00000),1930,17800,'humid',0,local_scale=0.0430000000,center_y=0.0105),
    # For these six courses the datum is the approximate venue altitude from
    # the pinned f1-circuits GeoJSON. The radial sampling starts beyond the
    # road and the closest skyline. Existing city buildings remain separate.
    'CN': Site(31.3403927,121.2184296,14,radians(165.92077),3150,38000,'humid',0,local_scale=.043,center_y=-.2001),
    'SG': Site(1.2913552,103.8576778,18,radians(352.54165),3350,27800,'humid',0,local_scale=.043,center_y=1.0499),
    'US2': Site(25.9567329,-80.2386708,1,radians(121.98071),2650,21500,'humid',0,local_scale=.043,center_y=1.2998),
    'US3': Site(36.1156476,-115.1682358,610,radians(41.64068),4650,65000,'desert',0,snow=3090,local_scale=.043,center_y=1.3500),
    'AZ': Site(40.3704477,49.8403972,-25,radians(66.79692),2950,34800,'chaparral',0,local_scale=.043,center_y=13.4000),
    'ES2': Site(40.4706695,-3.6229518,646,radians(260.01556),3400,74500,'orchard',0,snow=2220,local_scale=.043,center_y=-.4000),
}

# Linear-light pigments before the diffuse and ambient passes. Snow level and
# vegetation vary by region. Colours are art direction, not satellite imagery.
#                    woodland             open ground          rock                  treeline
PAL = {
    'desert':   ((.247,.178,.103), (.501,.378,.229), (.336,.257,.191), 1170),
    'dunes':    ((.105,.123,.071), (.362,.309,.170), (.420,.370,.287), 1130),
    'alps':     ((.052,.100,.064), (.214,.241,.104), (.310,.297,.275), 1760),
    'spruce':   ((.042,.084,.058), (.219,.256,.114), (.189,.188,.182), 1640),
    'sugi':     ((.041,.086,.067), (.177,.222,.107), (.210,.217,.197), 1540),
    'basalt':   ((.063,.089,.067), (.245,.211,.108), (.184,.169,.158), 3650),
    'caucasus': ((.052,.112,.074), (.215,.235,.137), (.328,.314,.306), 2010),
    'riviera':  ((.079,.118,.079), (.263,.234,.137), (.403,.362,.305), 1340),
    'orchard':  ((.074,.116,.062), (.271,.241,.112), (.290,.255,.203), 1550),
    'pasture':  ((.082,.134,.081), (.233,.252,.121), (.249,.229,.194), 1480),
    'savanna':  ((.112,.126,.062), (.311,.237,.124), (.271,.214,.167), 2490),
    'chaparral':((.084,.125,.072), (.377,.274,.136), (.292,.224,.161), 1780),
    'humid':    ((.042,.098,.064), (.185,.226,.105), (.223,.194,.154), 2380),
}


def source(y, x, resolution=90):
    stem = f'{"N" if y>=0 else "S"}{abs(y):02}_00_{"E" if x>=0 else "W"}{abs(x):03}'
    code = '10' if resolution==30 else '30'
    name = f'Copernicus_DSM_COG_{code}_{stem}_00_DEM'
    file = DATA/(('30_' if resolution==30 else '')+stem+'.tif')
    return file, f'https://copernicus-dem-{resolution}m.s3.amazonaws.com/{name}/{name}.tif'


def download(file,url,resolution):
    # Fine DSMs can exceed 40 MB. Keep completed 1 MiB blocks across a slow
    # or interrupted transfer. If-Match prevents mixing object revisions.
    partial = file.with_suffix('.part')
    chunk = 1024*1024
    headers = {'Range':f'bytes=0-{chunk-1}'} if resolution==30 else {}
    with urlopen(Request(url,headers=headers),timeout=80) as response:
        if response.status==200:
            with partial.open('wb') as output:
                copyfileobj(response,output)
            partial.replace(file)
            return
        stamp = response.headers.get('ETag')
        span = response.headers.get('Content-Range','')
        if response.status!=206 or not stamp or not span.startswith('bytes 0-'):
            raise OSError('Cannot resume '+url)
        total = int(span.split('/')[-1])
        first = response.read()
        if len(first)!=min(total,chunk):raise OSError('Short first block for '+url)
    version = sha256(stamp.encode()).hexdigest()[:20]
    def block(start):
        end = min(total,start+chunk)-1
        length = end-start+1
        target = file.with_suffix(f'.{version}.{start}.block')
        if target.is_file() and target.stat().st_size==length:return target
        request = Request(url,headers={'Range':f'bytes={start}-{end}','If-Match':stamp})
        with urlopen(request,timeout=80) as response:
            if response.status!=206 or response.headers.get('Content-Range')!=f'bytes {start}-{end}/{total}':
                raise OSError('Unexpected download range for '+url)
            content = response.read()
            if len(content)!=length:raise OSError('Short block for '+url)
        target.write_bytes(content)
        return target
    with ThreadPoolExecutor(max_workers=4) as pool:
        blocks = list(pool.map(block,range(chunk,total,chunk)))
    with partial.open('wb') as output:
        output.write(first)
        for part in blocks:
            with part.open('rb') as block_file:
                copyfileobj(block_file,output)
    partial.replace(file)
    for part in blocks:part.unlink(missing_ok=True)


@lru_cache(maxsize=4)
def tile(y, x, resolution=90):
    file, url = source(y,x,resolution)
    for attempt in range(4):
        try:
            if not file.exists() or attempt:
                download(file,url,resolution)
            with Image.open(file) as img:
                return np.asarray(img,dtype='f4').copy()
        except HTTPError as err:
            # Whole ocean cells are absent from the public grid. Only permit
            # known open water cells to use sea level for the entire tile.
            if err.code in (403,404) and (y,x) in {(42,39),(42,38),(42,5),(42,6),(36,-10),(38,-11)}:
                return np.zeros((108000//resolution,)*2,dtype='f4')
            if attempt == 3: raise
        except (OSError,ValueError):
            if attempt == 3: raise


def coverage(site):
    # Include the farthest ray used by the baked cast shadows. Only load
    # occupied cells so a diagonal corner of the box need not be on land.
    pad = site.far+3100
    dy = degrees(pad/EARTH)
    dx = dy/cos(radians(abs(site.lat)+dy))
    for row in range(floor(site.lat-dy), floor(site.lat+dy)+1):
        for col in range(floor(site.lon-dx), floor(site.lon+dx)+1):
            sy = max(0,abs(site.lat-row-.5)-.5)
            sx = max(0,abs(site.lon-col-.5)-.5)
            if (sy/dy)**2+(sx/dx)**2 <= 1:
                yield row, col


def smooth(a,b,v):
    t = np.clip((v-a)/(b-a),0,1)
    return t*t*(3-2*t)


def mosaic(site, resolution):
    # AWS removes the redundant east and south posts. Restore those samples
    # from the next tile for continuous bilinear interpolation. North/south
    # neighbours can have a different number of columns at a latitude break.
    raw = {pair:tile(*pair,resolution) for pair in coverage(site)}
    merged = []
    for (y,x),a in raw.items():
        height,width = a.shape
        right = raw.get((y,x+1))
        below = raw.get((y-1,x))
        diagonal = raw.get((y-1,x+1))
        if right is None and below is None:
            merged.append((y,x,a,height,width))
            continue
        grid = np.empty((height+1,width+1),dtype='f4')
        grid[:-1,:-1] = a
        grid[:-1,-1] = right[:,0] if right is not None else a[:,-1]
        if below is not None:
            last = diagonal[0,0] if diagonal is not None else below[0,-1]
            coords = np.linspace(0,below.shape[1],width+1)
            grid[-1,:] = np.interp(coords,np.arange(below.shape[1]+1),np.r_[below[0],last])
        else:
            grid[-1,:] = grid[-2,:]
        merged.append((y,x,grid,height,width))
    return merged


def interpolate(tiles,x,y):
    result = np.full(y.shape,np.nan,dtype='f4')
    for row,col,a,height,width in tiles:
        sel = (x>=col)&(x<col+1)&(y>=row)&(y<row+1)
        if np.any(sel):
            result[sel] = map_coordinates(a,[(row+1-y[sel])*height,
                (x[sel]-col)*width],order=1,mode='nearest')
    return result


def survey(key):
    site = SITES[key]
    lat,lon,datum,bearing,near,far,region,scale,dynamic,snow,local_scale,center_y = site
    tiles = mosaic(site,90)
    close = mosaic(site._replace(far=FINE_LIMIT),30) if key in FINE else []
    phi = radians(lat)

    def heights(right,forward):
        arc = np.hypot(right,forward)/EARTH
        az = np.arctan2(right,forward)+bearing
        sine = np.sin(arc)
        cosine = np.cos(arc)
        y = np.arcsin(sin(phi)*cosine+cos(phi)*sine*np.cos(az))
        x = lon+np.degrees(np.arctan2(np.sin(az)*sine*cos(phi),cosine-sin(phi)*np.sin(y)))
        y = np.degrees(y)
        result = interpolate(tiles,x,y)
        if close:
            near = arc < FINE_LIMIT/EARTH
            if np.any(near):
                sample = interpolate(close,x[near],y[near])
                weight = 1-smooth(FINE_LIMIT-1550,FINE_LIMIT,arc[near]*EARTH)
                result[near] += weight*(sample-result[near])
        return result

    # Keep each mesh inside 16-bit index limits. Very close bands have many
    # samples per DEM cell. Outer peaks use denser angular sampling.
    prominent = dynamic or key in {'BE','MC','DE2','US9','IT3','ES','BR2','SA','US3','ES2','AZ'}
    cols,rows = (1920,30) if dynamic else ((1536,27) if prominent else (1152,23))
    if local_scale and not prominent and key not in CITY:
        cols,rows = 960,20
    theta = np.arange(cols)*2*np.pi/cols
    right,forward = np.sin(theta),np.cos(theta)
    # Retain the maximum apparent elevation in each distance bin, accounting
    # for Earth curvature. Smooth depth discontinuities at the ridgeline,
    # keeping the angular elevation unchanged as a summit moves radially.
    radii = np.geomspace(near,far,rows)
    layers = []
    indices = np.arange(cols)
    for a,b in zip(radii,radii[1:]):
        spacing = 21 if close and a<FINE_LIMIT else 63
        d = np.linspace(a,b,max(5,int(np.ceil((b-a)/spacing))+1))[:,None]
        # A distant column can span several DEM cells. Sample up to five
        # bearings within that column so narrow peaks do not fall in a gap.
        width = np.pi*(a+b)/cols
        samples = 5 if width>spacing*3.4 else 3 if width>spacing*1.4 else 1
        angle = np.full(cols,-np.inf)
        peak = np.full(cols,a)
        azimuth = theta.copy()
        for ray in range(samples):
            direction = theta+(ray-samples//2)*(2*np.pi/(cols*samples))
            h = heights(d*np.sin(direction),d*np.cos(direction))
            v = (h-datum-d*d/(2*EARTH))/d
            ids = np.nanargmax(v,0)
            high = v[ids,indices]
            replace = high>angle
            peak[replace] = d[ids[replace],0]
            azimuth[replace] = direction[replace]
            angle[replace] = high[replace]
        if key in CITY:
            # A narrow peak may be between the coarse radial samples. Search
            # a shrinking 3x3 neighbourhood around each candidate, clipped to
            # its own polar cell. This only queries the bilinear DEM surface.
            for fraction in (.5,.25):
                step_r = (d[1,0]-d[0,0])*fraction
                step_a = 2*np.pi/(cols*samples)*fraction
                seed_r,seed_a = peak.copy(),azimuth.copy()
                for dr in (-1,0,1):
                    r = np.clip(seed_r+dr*step_r,a,b)
                    for da in (-1,0,1):
                        if not (dr or da): continue
                        az = np.clip(seed_a+da*step_a,theta-np.pi/cols,theta+np.pi/cols)
                        z = heights(r*np.sin(az),r*np.cos(az))
                        slope = (z-datum-r*r/(2*EARTH))/r
                        replace = slope>angle
                        peak[replace] = r[replace]
                        azimuth[replace] = az[replace]
                        angle[replace] = slope[replace]
        # Two adjacent bins can choose the same boundary post. A small
        # separation along the ray keeps both faces while preserving angles.
        gap = min(9,.025*(b-a))
        r = np.clip(gaussian_filter1d(peak,1.15,mode='wrap'),a+gap,b-gap)
        layers.append((r,angle,peak,azimuth))
    dist,angle,peak,azimuth = np.array(layers).transpose(1,0,2)
    # Shade the actual sampled summit, before the radial stabilisation.
    h = datum + peak*angle + peak*peak/(2*EARTH)
    x,y = peak*np.sin(azimuth),peak*np.cos(azimuth)
    # Sample local normals and screen the sunlight against the actual DEM.
    edge = 35+48*smooth(5900,FINE_LIMIT,peak) if close else 83
    dx = (heights(x+edge,y)-heights(x-edge,y))/(2*edge)
    dy = (heights(x,y+edge)-heights(x,y-edge))/(2*edge)
    incline = np.hypot(dx,dy)
    sun = np.maximum(0,(51-75*dx-31*dy)/(np.sqrt(75**2+31**2+51**2)*np.sqrt(1+incline*incline)))
    cast = np.zeros_like(h)
    for offset in (125,265,480,860,1600,2900):
        relief = (heights(x+offset*.924,y+offset*.382)-h)/offset
        cast = np.maximum(cast,smooth(.53,.75,relief))
    # Integrate sky occlusion in eight compass directions at three ranges.
    # Measure each horizon above its own local tangent so exposed inclined
    # rock does not darken merely because part of the ground lies uphill.
    blocked = np.zeros_like(h)
    for az in np.arange(8)*np.pi/4:
        east,north = cos(az),sin(az)
        tangent = dx*east+dy*north
        rise = tangent
        for offset in (135,490,1810):
            rim = (heights(x+offset*east,y+offset*north)-h)/offset
            rise = np.maximum(rise,rim)
        obscured = np.sin(np.minimum(np.pi/2,np.arctan(rise)-np.arctan(tangent)))
        blocked += obscured*(.35+.65*obscured)/8
    bowl = smooth(-10,90,gaussian_filter(h,(.75,6),mode=('nearest','wrap'))-h)
    # Multi-scale patches in real horizontal metres, continuous across north.
    rng = np.random.default_rng(315)
    field = rng.random((256,256))
    def patch(size):
        return map_coordinates(field,[x/size,y/size],order=3,mode='grid-wrap')
    moss = .49*patch(810)+.32*patch(245)+.19*patch(99)
    tree,pasture,stone,treeline = PAL[region]
    def mix(a,b,f): return np.asarray(a)+(np.asarray(b)-np.asarray(a))*f[:,:,None]
    bias = {'chaparral':.12,'savanna':.09,'spruce':-.04,'sugi':-.06,'humid':-.08}.get(region,0)
    grass = smooth(.37,.79,moss+bias)*(1-smooth(.20,.61,incline))
    pigment = mix(tree,pasture,grass)
    outcrop = np.maximum(smooth(.35,.90,incline),smooth(treeline-120,treeline+390,h))
    pigment = mix(pigment,stone,outcrop)
    ice = smooth(snow-175,snow+160,h+205*(.41-sun)+130*(moss-.45))*(1-smooth(.62,1.32,incline))
    pigment = mix(pigment,np.array([.86,.89,.925]),ice)
    sky = (1-np.minimum(.57,.19*bowl+1.23*blocked+.13*cast))[:,:,None]*np.array([.385,.435,.57])
    direct = (sun*(1-.93*cast))[:,:,None]*np.array([1.16,1.01,.83])
    pigment = np.clip(pigment*(sky+direct),0,1)
    if key=='AZ':
        # The Caspian lies below global sea level. Do not tint the whole
        # low-lying urban plain blue just because its elevation is negative.
        pigment = mix(pigment,[.138,.235,.286],1-smooth(-28.0,-26.6,h))
    elif key in {'MC','RU','JP','FR2','US9','PT','PT2','ES','MY','BR','TR','CA','AU','NL','AE','BH','BR2','SA','QA','US7','CN','SG','US2'}:
        pigment = mix(pigment,[.149,.254,.310],1-smooth(.1,1.8,h))
    # For variable-depth mountain shaders UV.x supplies the real compression.
    # On a contour site the game already moves the outer ring by 1770/range.
    # Using that SAME scalar on xyz preserves exact parallax and fog distance
    # without any shader change. The existing soft clip handles far vertices.
    ratio = ((1150+980*np.log(dist/near)/np.log(far/near))/dist if dynamic
             else np.full_like(dist,local_scale or 1770/scale))
    radius = dist*ratio
    xyz = np.stack([radius*right,radius*forward,radius*angle],-1)
    skirt = xyz[0].copy()
    skirt[:,2] = np.minimum(skirt[:,2]-55,-290)
    xyz = np.concatenate((skirt[None],xyz))
    ratio = np.vstack([ratio[0],ratio])
    pigment = np.concatenate((pigment[:1]*.76,pigment))
    # Keep the original observation separate from the display projection.
    # These point fields stay in the editable source, outside the game GLB.
    fine_weight = 1-smooth(FINE_LIMIT-1550,FINE_LIMIT,peak) if close else np.zeros_like(peak)
    samples = np.stack([h,peak,np.degrees(azimuth+bearing)%360,fine_weight])
    return xyz,pigment,ratio,samples


def sources(site,fine):
    # Record the actual file versions for an offline rebuild. Public S3 objects
    # can change without a change in their key. Do not infer file identity from
    # the multipart ETag, which is not a digest of the whole object.
    records = []
    for resolution in ([90,30] if fine else [90]):
        area = site if resolution==90 else site._replace(far=FINE_LIMIT)
        for pair in coverage(area):
            file,url = source(*pair,resolution)
            entry = dict(resolution=resolution,file=file.name,url=url)
            if file.is_file():
                with file.open('rb') as stream:
                    entry['sha256'] = file_digest(stream,'sha256').hexdigest()
            else:
                entry['fill'] = 'offshore sea level'
            records.append(entry)
    return records


if __name__=='__main__':
    for key in sys.argv[1:] or SITES:
        print('Sampling',key,flush=True)
        xyz,rgb,ratio,samples = survey(key)
        site = SITES[key]
        meta = dict(site._asdict(),headingDegrees=degrees(site.heading)%360,
                    rasterSources=sources(site,key in FINE),
                    peakRefinements=2 if key in CITY else 0,
                    tiles=[source(*pair)[0].stem for pair in coverage(site)],
                    fineTiles=[source(*pair)[0].stem for pair in coverage(site._replace(far=FINE_LIMIT))]
                              if key in FINE else [])
        np.savez_compressed(DATA/(key+'.npz'),xyz=xyz.astype('f4'),rgb=rgb.astype('f4'),
                            ratio=ratio.astype('f4'),samples=samples.astype('f4'),meta=json.dumps(meta))
