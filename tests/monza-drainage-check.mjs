import assert from 'node:assert/strict'
import {route,tracks} from '../catalog.js'
import {monzaDrainage,monzaDrainageGLSL,monzaDrainageWGSL,monzaWaterDepth} from '../monza-drainage.js'
import {roadWater} from '../reflections.js'
import {wetGrip} from '../tyres.js'

const path=route(tracks.find(track=>track.id==='IT'))
const site=monzaDrainage(path)
assert.ok(site, 'The simulated Serraglio low point should present a downhill shoulder')
assert.ok(site.station>2990&&site.station<3060)
assert.equal(site.source,'estimated')
assert.equal(monzaDrainage(path),site)
const row=path.get(site.index),other=path.get(site.index+1)
assert.ok(site.side*(row.bank+other.bank)>0)
const pond=monzaWaterDepth(1,path,site.station+19,.98*site.side)
const inlet=monzaWaterDepth(1,path,site.station,.98*site.side)
assert.ok(pond>1.3&&pond<1.73)
assert.ok(inlet>=0&&inlet<.75)
for(const lap of [-2,-1,0,1,7]){
  const station=site.station+19+lap*path.track.length
  assert.ok(Math.abs(monzaWaterDepth(1,path,station,.98*site.side)-pond)<1e-9)
  assert.equal(monzaWaterDepth(1,path,station,0),1)
  assert.equal(monzaWaterDepth(1,path,station,-.98*site.side),1)
  assert.equal(monzaWaterDepth(1,path,station+100,.98*site.side),1)
}
assert.equal(monzaWaterDepth(1,{track:{id:'BE'}},site.station,.98*site.side),1)
assert.equal(monzaDrainage({...path,get:()=>({y:0,bank:.01,width:5})}),null)

const sim={path,settings:{wet:true,wear:false},speed:0,yawRate:0}
const wheel={load:1700,treadWidth:.27}
const station=site.station+19,section=path.get(Math.floor(station/path.step))
const shoulder=.98*site.side,lateral=shoulder*section.width,phase=station*Math.PI*2/path.track.length
const puddle=Math.max(0,Math.min(1,(Math.sin(phase*Math.round(path.track.length/153)+1.71)*.54+Math.cos(phase*Math.round(path.track.length/42)+.61)*.46-.49)/.51))**2
const slope=Math.max(.37,Math.min(1.29,1-Math.abs(section.grade)*6+section.bank*shoulder*5))
const baseWater=(.41+.24*shoulder**2+1.9*puddle)*slope
wetGrip(sim,wheel,section,0,lateral,station)
assert.ok(wheel.water>baseWater+.3)
assert.ok(Math.abs(wheel.water-monzaWaterDepth(baseWater,path,station,shoulder))<1e-9)
sim.settings.wet=false
assert.equal(wetGrip(sim,wheel,section,0,lateral,station),1)
assert.equal(wheel.water,0)

const layer=roadWater(path)
const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:[
  '#include <roughnessmap_fragment>','#include <normal_fragment_maps>','#include <opaque_fragment>'
].join('\n')}
layer(shader)
assert.deepEqual(shader.uniforms.roadDrainSite.value.toArray(),[site.station,site.side])
assert.deepEqual(layer.native.drain.toArray(),[site.station,site.side])
assert.ok(shader.fragmentShader.includes(monzaDrainageGLSL))
assert.ok(shader.fragmentShader.includes('monzaWaterDepth(baseFilm,roadPosition.y,shoulder,roadDrainSite)'))
assert.match(monzaDrainageWGSL,/fn monzaWaterDepth\(base:f32,station:f32,shoulder:f32,site:vec2f\)->f32/)
layer.native.wake.dispose()
layer.native.relief.dispose()
console.log('Monza drainage data, wet grip, and renderer parameters agree',site)
