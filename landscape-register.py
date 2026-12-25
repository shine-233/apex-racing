"""Optional authoring helper for geographic registration of APEX relief.

This prints the coordinate frames frozen in landscape-data.py. It uses Node to
extract the same live course origins and scales as terrain.js, and the pinned
f1-circuits starting lines under its MIT terms (see circuits.LICENSE). It is not
needed when building assets from the frozen locations.
"""
from pathlib import Path
from math import cos, sin, atan2, degrees, radians, hypot, asin
from urllib.request import urlopen
import json
import re
import subprocess

ROOT = Path(__file__).resolve().parent
DATA = ROOT/'landscape-data'
DATA.mkdir(exist_ok=True)
REV = 'd867d33bac040cb10f22f23d64f022e297bead8e'
URL = f'https://raw.githubusercontent.com/bacinger/f1-circuits/{REV}/f1-circuits.geojson'
CIRCUITS = {'BE':'be-1925','DE':'de-1927','IT2':'it-1953','IT3':'it-1914',
    'FR2':'fr-1969','FR3':'fr-1960','DE3':'de-1932','HU':'hu-1986',
    'US':'us-2012','PT':'pt-2008','PT2':'pt-1972','GB':'gb-1948',
    'ES':'es-1991','ZA':'za-1961','BR':'br-1940','TR':'tr-2005','MY':'my-1999',
    'BH':'bh-2002','NL':'nl-1948','CA':'ca-1978','AE':'ae-2009','BR2':'br-1977',
    'SA':'sa-2021','QA':'qa-2004','US4':'us-1909','AR':'ar-1952','AU':'au-1953',
    'CN':'cn-2004','SG':'sg-2008','US2':'us-2022','US3':'us-2023','AZ':'az-2016','ES2':'es-2026'}
# These align with the authored near terrain and supersede the first GeoJSON
# segment, which can be shorter than a single car on some start lines.
# Shanghai's authored start is along +X, 90 degrees clockwise from -Z.
# Singapore's first GeoJSON segment runs backwards relative to the race.
HEADINGS = {'BE':335,'DE':224.53,'PT':344,'IT3':24.5,'SG':352.54165,'CN':165.92077}
START = {'US9':(36.5864582,-121.7566371,216.326),
         'US5':(42.341046,-76.9288277894593,3.636645808596808),
         'MC':(43.73448,7.421372,356)}
# Approximate geographic centres where there is no imported timing line.
CENTRES = {'DE2':(50.360968,6.960208,325.059),'US8':(36.6346,-79.8514,201),
           'US6':(39.795,-86.2346,179.4),'US7':(29.185,-81.070,240),
           'FR':(47.929,0.228,14)}


def center(lat,lon,bearing,right,aft):
    radius = hypot(right,aft)/6371000
    angle = atan2(right,-aft)+radians(bearing)
    phi = radians(lat)
    target = asin(sin(phi)*cos(radius)+cos(phi)*sin(radius)*cos(angle))
    delta = atan2(sin(angle)*sin(radius)*cos(phi),cos(radius)-sin(phi)*sin(target))
    return degrees(target),lon+degrees(delta)


def frames():
    javascript = """
        import {route,tracks} from './catalog.js';
        import {Box3,Vector3} from 'three';
        const frame={};
        for(const t of tracks){
          if(t.original)continue;
          const box=new Box3().setFromPoints(route(t).points),c=box.getCenter(new Vector3());
          const stretch=Math.max(1,Math.hypot(box.max.x-c.x,box.max.z-c.z));
          frame[t.id]=[c.x,c.z,c.y,Math.min(.043,1890*.038/stretch)];
        }
        console.log(JSON.stringify(frame));
    """
    result = subprocess.run(['node','--input-type=module','--eval',javascript],cwd=ROOT,
                            stdout=subprocess.PIPE,text=True,check=True)
    boxes = json.loads(result.stdout)
    terrain = (ROOT/'terrain.js').read_text(encoding='utf8').split('const ridgeSurveys={')[1]
    data = DATA/(REV+'.geojson')
    if not data.is_file():
        data.write_bytes(urlopen(URL,timeout=40).read())
    courses = json.loads(data.read_text(encoding='utf8'))['features']
    courses = {f['properties']['id']:f['geometry']['coordinates'] for f in courses}
    for key,(x,z,cy,scale) in boxes.items():
        if key in {'IT','AT','JP','RU','MX'}: continue
        token = '  '+key+':{origin:'
        if token in terrain:
            origin, ranges, _ = re.split(r',ranges:|,contours:',terrain.split(token)[1],maxsplit=2)
            x,z,_ = json.loads(origin)
            scale = 1770/json.loads(ranges)[0]
            cy = 0
        if key in CENTRES:
            lat,lon,yaw = CENTRES[key]
        else:
            if key in START:
                lat,lon,yaw = START[key]
            else:
                (lon,lat),(x2,y2) = courses[CIRCUITS[key]][:2]
                yaw = HEADINGS.get(key,degrees(atan2((x2-lon)*cos(radians(lat)),y2-lat))%360)
            lat,lon = center(lat,lon,yaw,x,z)
        print(f'{key} {lat:.7f} {lon:.7f} {yaw:.5f} {scale:.10f} {cy:.4f}')


if __name__=='__main__':
    frames()


