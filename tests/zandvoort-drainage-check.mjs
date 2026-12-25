import assert from 'node:assert/strict'
import {route,tracks} from '../catalog.js'
import {circuitDrainage,circuitWaterDepth,circuitDrainageGLSL,circuitDrainageWGSL} from '../monza-drainage.js'
import {roadWater} from '../reflections.js'
import {wetGrip} from '../tyres.js'

const path=route(tracks.find(track=>track.id==='NL'))
const site=circuitDrainage(path)
assert.ok(site,'Zandvoort should have one simulated roadside inlet')
assert.equal(site.trackId,'NL')
assert.equal(site.source,'estimated')
assert.ok(site.shoulder>=1.25&&site.shoulder<=1.4)
assert.ok(circuitDrainage(path)===site)
assert.equal(circuitDrainage(route(tracks.find(track=>track.id==='BE'))),null)

const stationIndex=Math.floor(site.station/path.step)
const row=path.get(stationIndex),next=path.get(stationIndex+1)
assert.ok(site.side*((row.bank??0)+(next.bank??0))>0,'The outlet must sit on the lower shoulder')
assert.equal((row.apronMask??0)&(site.side<0?1:2),0,'Do not place the outlet on the paved runoff apron')
assert.equal((next.apronMask??0)&(site.side<0?1:2),0)
assert.ok(Math.max(site.side<0?(row.railInsetLeft??0):(row.railInsetRight??0),site.side<0?(next.railInsetLeft??0):(next.railInsetRight??0))<5.52-site.shoulder-.45)
const landmarks=path.track.landmarks
const masterbocht=landmarks[7],hansErnst=landmarks[10]
assert.ok((site.station>=masterbocht.distance-38&&site.station<=masterbocht.distance+32)||
  (site.station>=hansErnst.distance-30&&site.station<=hansErnst.distance+30))
assert.ok(site.section==='Masterbocht'||site.section==='Hans Ernst I')

const shoulder=.98*site.side,base=1
const pond=circuitWaterDepth(base,path,site.station+19,shoulder)
const inlet=circuitWaterDepth(base,path,site.station,shoulder)
assert.ok(pond>1.3&&pond<1.73)
assert.ok(inlet>=0&&inlet<.75)
for(const lap of [-2,-1,0,1,7]){
  const wrapped=site.station+19+lap*path.track.length
  assert.ok(Math.abs(circuitWaterDepth(base,path,wrapped,shoulder)-pond)<1e-9)
  assert.equal(circuitWaterDepth(base,path,wrapped,0),base)
  assert.equal(circuitWaterDepth(base,path,wrapped,-shoulder),base)
  assert.equal(circuitWaterDepth(base,path,wrapped+100,shoulder),base)
}

const sim={path,settings:{wet:true,wear:false},speed:0,yawRate:0}
const wheel={load:1700,treadWidth:.27}
const wheelStation=site.station+19,section=path.get(Math.floor(wheelStation/path.step))
const lateral=shoulder*section.width,phase=wheelStation*Math.PI*2/path.track.length
const puddle=Math.max(0,Math.min(1,(Math.sin(phase*Math.round(path.track.length/153)+1.71)*.54+Math.cos(phase*Math.round(path.track.length/42)+.61)*.46-.49)/.51))**2
const slope=Math.max(.37,Math.min(1.29,1-Math.abs(section.grade)*6+section.bank*shoulder*5))
const baseWater=(.41+.24*shoulder**2+1.9*puddle)*slope
wetGrip(sim,wheel,section,0,lateral,wheelStation)
assert.ok(wheel.water>baseWater+.3,'Wet tyres should share the deeper runoff-side water profile')
assert.ok(Math.abs(wheel.water-circuitWaterDepth(baseWater,path,wheelStation,shoulder))<1e-9)
sim.settings.wet=false
assert.equal(wetGrip(sim,wheel,section,0,lateral,wheelStation),1)
assert.equal(wheel.water,0)

const layer=roadWater(path)
const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:[
  '#include <roughnessmap_fragment>','#include <normal_fragment_maps>','#include <opaque_fragment>'
].join('\n')}
layer(shader)
assert.deepEqual(shader.uniforms.roadDrainSite.value.toArray(),[site.station,site.side])
assert.deepEqual(layer.native.drain.toArray(),[site.station,site.side])
assert.ok(shader.fragmentShader.includes(circuitDrainageGLSL))
assert.ok(shader.fragmentShader.includes('monzaWaterDepth(baseFilm,roadPosition.y,shoulder,roadDrainSite)'))
assert.match(circuitDrainageWGSL,/fn monzaWaterDepth\(base:f32,station:f32,shoulder:f32,site:vec2f\)->f32/)
layer.native.wake.dispose()
layer.native.relief.dispose()
console.log('Zandvoort inlet, road water, wet grip, and renderer parameters agree',site)
