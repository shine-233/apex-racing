import assert from 'node:assert/strict'
import * as T from 'three'
import {underbody} from '../underbody.js'
import {plankContactDepth,plankRoadSide} from '../formula-skid-dimensions.js'
import {plankBandPressure,plankContact,plankEffects,sampleSparkOffset} from '../scrape.js'

const split={pressure:.75,left:1,middle:0,right:.5,leftStart:.5,leftSpan:.5,rightStart:.5,rightSpan:.5}
{
  const patch={...split,leftWeight:.5,rightWeight:.25}
  assert.equal(sampleSparkOffset(0,.4),0)
  assert.equal(sampleSparkOffset({...patch,leftWeight:0,rightWeight:0},.3),0)
  assert.equal(sampleSparkOffset(patch,0),-.135)
  assert.equal(sampleSparkOffset(patch,1),.135)
  for(let i=0;i<100;i++){
    const u=i/100,x=sampleSparkOffset(patch,u)
    assert.ok(u<2/3?x<=-.0675:x>=.0675,'sparks must avoid the suspended section')
  }
  let cleared=false
  assert.equal(plankEffects({setup:{gearbox:'historic'}},null,(_sim,pressure,quench)=>{
    cleared=pressure===0&&quench===0
  }),0)
  assert.ok(cleared)
}
const bands=new Float32Array(24)
plankBandPressure(split,bands)
assert.ok(bands[0]>.6&&Math.abs(bands[0]-2*bands[23])<1e-6)
assert.ok(bands.slice(6,18).every(value=>value===0),'clear kerb centre must remain unpolished')
plankBandPressure({...split,middle:1,right:1,leftStart:0,rightStart:0,leftSpan:1,rightSpan:1},bands)
assert.ok(bands.every(value=>Math.abs(value-.75)<1e-6),'uniform full-width pressure')
plankBandPressure({...split,leftStart:.95,leftSpan:.05,rightSpan:0},bands)
assert.ok(bands[0]>0&&bands[0]<.2&&bands.slice(1).every(value=>value===0),'fractional strip coverage')
plankBandPressure(0,bands);assert.ok(bands.every(value=>value===0))

const model={id:1,type:'F',width:2,length:5.5,base:3.6}
{
  const tail=-plankContactDepth(model.base),sine=Math.sin(.4),cosine=Math.cos(.4)
  const side=5+tail*sine+.135*cosine,reach=tail*cosine-.135*sine
  assert.equal(plankRoadSide(side,0,reach),side)
  assert.equal(plankRoadSide(side,.06,reach),-plankRoadSide(-side,-.06,reach))
  assert.ok(Math.abs(plankRoadSide(side,.06,reach)-side+.03*reach**2)<1e-10)
  const wheels=Array.from({length:4},()=>({load:3500,staticLoad:3500,compression:0,velocity:0,bumpVelocity:0}))
  const sim={car:model,setup:{gearbox:'modern',travel:.05},settings:{wet:false},wheels,
    road:{yaw:0,curve:0},clock:.1,progress:12,side:0,yaw:0,speed:80,lat:0,pitch:0,roll:0,heave:-.06}
  let received
  const sampled=plankEffects(sim,null,(_sim,_pressure,_quench,_bands,sample)=>{received=sample})
  assert.ok(sampled.pressure>0&&sampled.quench===0)
  assert.equal(sampled,received)
  wheels[2].airborne=true
  assert.equal(plankEffects(sim,null),0)
}
function specimen(){
  const root=new T.Group(),body=new T.Group()
  root.add(body);underbody(root,body,model)
  const plank=body.getObjectByName('formula-skid-plank')
  const {position,color}=plank.geometry.attributes
  const original=color.array.slice(),sim={clock:0,resetSerial:0}
  const update=body.userData.updateSkid
  update(sim)
  function drag(dt,low,high,cooling=0){
    sim.clock+=dt
    update(sim,1,cooling,(_sim,target)=>{
      for(let i=0;i<target.length;i++){
        const x=((i+.5)/target.length-.5)*.262
        target[i]=x>=low&&x<=high?1:0
      }
    })
  }
  function polish(sign){
    let total=0
    for(let i=0;i<position.count;i++){
      if(Math.sign(position.getX(i))!==sign)continue
      const delta=color.array[3*i]-original[3*i]
      if(delta)assert.ok(Math.abs(position.getZ(i)-model.base*.41)<.07501)
      total+=delta
    }
    return total
  }
  return {sim,drag,polish,color,original,position,update}
}
const dry=specimen(),wet=specimen()
{
  const airborne=specimen()
  const sim=airborne.sim
  sim.setup={gearbox:'modern'}
  sim.wheels=[{},{},{airborne:true},{airborne:true}]
  sim.clock=.1
  assert.equal(plankContact(sim,null,airborne.update),0)
  assert.deepEqual(airborne.color.array,airborne.original)
  sim.clock=.2
  airborne.update(sim,1,NaN,plankBandPressure,split)
  assert.deepEqual(airborne.color.array,airborne.original)
  sim.clock=.3
  airborne.update(sim,split.pressure,0,plankBandPressure,split)
  assert.ok(airborne.polish(-1)>airborne.polish(1)&&airborne.polish(1)>0)
}
dry.drag(.1,-.135,-.05);wet.drag(.1,-.135,-.05,1)
assert.ok(dry.polish(-1)>wet.polish(-1)&&wet.polish(-1)>0)
assert.equal(dry.polish(1),0)
const previous=dry.color.array.slice(),version=dry.color.version
dry.drag(0,0,.135);dry.drag(.3,0,.135);dry.sim.resetSerial++;dry.drag(.1,0,.135)
assert.deepEqual(dry.color.array,previous);assert.equal(dry.color.version,version)
dry.drag(.1,.05,.135);assert.ok(dry.polish(1)>0)
assert.equal(dry.color.updateRanges.length,1)
dry.sim.clock=0;dry.update(dry.sim)
assert.deepEqual(dry.color.array,dry.original,'rewinding must discard future marks')
dry.drag(.1,-.135,.135);assert.ok(dry.polish(-1)>0&&dry.polish(1)>0)
dry.update(null);assert.deepEqual(dry.color.array,dry.original)
assert.ok(wet.polish(-1)>0,'wear cannot leak between cars')
wet.update({...wet.sim});assert.deepEqual(wet.color.array,wet.original)
for(let i=0;i<dry.position.count;i++)assert.ok(dry.position.getY(i)>.027,'unwritten triangle or floating fitting')
