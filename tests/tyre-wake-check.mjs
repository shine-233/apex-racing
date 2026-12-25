import assert from 'node:assert/strict'
import {tyreWake} from '../reflections.js'

const path={track:{length:1600,width:5}},road={width:5,curve:0,yaw:0}
const wheel={offset:0,arm:0,load:3200,staticLoad:3200,water:.95,hydro:0,treadWidth:.32,contactLength:.18}
const sim={started:true,resetSerial:1,speed:25,progress:0,side:0,yaw:0,road,wheels:[wheel],rivals:[]}
const wake=tyreWake(path),texture=wake.rawTexture
const pixels=texture.image.data
function frame(clock,progress){sim.progress=progress;wake.update(clock,sim)}
const row=(position)=>Math.floor(position*4)&255
function strength(position){
  const base=row(position)*192
  let sum=0
  for(let i=base;i<base+192;i++)sum+=pixels[i]*wake.rawScale
  return sum
}
frame(0,0);frame(.04,1)
assert.ok(strength(.55)>0)
const wet=strength(.55)
wheel.airborne=true;frame(.08,2);frame(.12,3)
assert.equal(strength(2.3),0)
wheel.airborne=false;frame(.16,4);frame(.20,5)
assert.equal(strength(3.3),0)
assert.ok(strength(4.4)>0)
wheel.water=0;frame(.42,5)
assert.ok(strength(.55)<wet)
let disposed=false
texture.addEventListener('dispose',()=>{disposed=true})
wake.dispose()
assert.equal(disposed,true)
