import assert from 'node:assert/strict'
import test from 'node:test'
import {createRaceWind,windVector} from '../race-wind.js'
import {updatePlantWind,plantWind} from '../visual-race-wind.js'
import {canopyFlex,canopyFlexGLSL,plantPhaseAxis} from '../terrain-plants.js'

const fallback={east:2.215,south:.7}
test('both shader dialects use a fixed field with unit scale for the gust phase',()=>{
  const [east,south]=plantPhaseAxis.split(',').map(Number)
  assert.ok(Math.abs(Math.hypot(east,south)-1)<1e-4)
  assert.ok(Math.abs(east*fallback.south-south*fallback.east)<1e-4)
  const native=canopyFlex({wgslFn:source=>source})
  for(const shader of [canopyFlexGLSL,native]){
    assert.ok(shader.includes(plantPhaseAxis))
    assert.ok(!shader.includes('normalize(wind)'))
    assert.ok(shader.includes('motion=wind*'))
  }
})
test('background and roadside vegetation share direction through gusts and mode switches',()=>{
  const near={},far={},state={}
  const sim={clock:0,wind:createRaceWind({get:()=>({yaw:.3})},{race:true,raceWind:'gust'}),settings:{race:true}}
  for(const clock of [0,2.3,4.6,1.4,7.6]){
    sim.clock=clock
    updatePlantWind(state,near,sim,false,fallback)
    const {east,south}=plantWind(far,sim,fallback,.019,.019*1.18)
    assert.ok(Math.abs(east*state.w-south*state.z)<1e-9)
    assert.ok(east*state.z+south*state.w>0)
    assert.ok(Math.hypot(east,south)<.019*1.18)
  }
  sim.settings.race=false
  const {east,south}=plantWind(far,sim,fallback,.019,.019*1.18)
  assert.ok(Math.abs(Math.hypot(east,south)-.019)<1e-9)
  sim.settings.race=true;sim.wind=null
  plantWind(far,sim,fallback,.019,.019*1.18)
  assert.equal(far.east,0);assert.equal(far.south,0)
})
const wind=id=>createRaceWind({get:()=>({yaw:.7})},{race:true,raceWind:id})
test('display wind leaves the simulation cache, scale and animation clock alone',()=>{
  const state={x:.82,y:10},sample={}
  for(const wet of [true,false])for(const id of ['gust','left','head','tail','right']){
    const sim={settings:{race:true},wind:wind(id),clock:10}
    windVector(sim.wind,11)
    const snapshot={...sim.wind}
    const vector=windVector({...sim.wind},sim.clock)
    updatePlantWind(state,sample,sim,wet,fallback)
    assert.deepEqual(sim.wind,snapshot)
    assert.equal(state.x,.82);assert.equal(state.y,10)
    assert.ok(Math.abs(state.z*vector.z-state.w*vector.x)<1e-8)
    assert.ok(state.z*vector.x+state.w*vector.z>0)
    assert.ok(Math.hypot(state.z,state.w)<(wet?.17:.15))
    const previous={...state}
    sim.wind.yaw+=Math.PI
    updatePlantWind(state,sample,sim,wet,fallback)
    assert.ok(Math.abs(state.z+previous.z)<1e-8&&Math.abs(state.w+previous.w)<1e-8)
  }
})

test('practice uses the original rain direction and calm races have no wind',()=>{
  const state={},sample={}
  for(const wet of [true,false]){
    updatePlantWind(state,sample,{settings:{race:false},wind:wind('gust')},wet,fallback)
    assert.ok(Math.abs(Math.hypot(state.z,state.w)-(wet?.14:.085))<1e-9)
    assert.ok(Math.abs(state.z*fallback.south-state.w*fallback.east)<1e-9)
    updatePlantWind(state,sample,{settings:{race:true},wind:null},wet,fallback)
    assert.equal(state.z,0);assert.equal(state.w,0)
  }
})
