import assert from 'node:assert/strict'
import {bindPedalLinearity,pedalFraction,pedalSensor} from './pad-linearity.js'
import {pedalReturnMarks,pedalReturnReview} from './pedal-return-review.js'

const range=Object.freeze({rest:.9,full:.1,points:Object.freeze([.76,.49,.31])})
const review=pedalReturnReview(pedalFraction)
let now=0
const reading=t=>{
  const value=pedalSensor(t,range)
  return {value,low:value-.0001,high:value+.0001,mean:value,output:t}
}
function approach(mark,from,out,notify){
  now+=100;notify(reading(mark+from),false)
  for(let i=0;i<6;i++){now+=100;notify(reading(mark+out),false)}
  now+=100;notify(reading(mark+out),true)
}
const record=(sample,save)=>{const entry=review.update(sample,now,save);if(save)assert.equal(entry.saved,true)}
for(const [index,mark] of pedalReturnMarks.entries()){
  assert.equal(review.select('brake',range,index),true)
  approach(mark,-.18,-.009*(index+1),record)
  assert.equal(review.current(),null)
  assert.match(review.summary(),/已记录踩下/)
  approach(mark,.18,.007,record)
  assert.equal(review.current().target,mark)
  assert.equal(review.select('brake',range,index),false)
}
assert.deepEqual(review.comparisons().map(row=>Math.round(row.measurement.difference*1000)),[16,25,34])
assert.deepEqual(review.comparisons().map(row=>row.measurement.overlap),[false,false,false])
review.select('brake',range,0)
assert.equal(review.current().target,.25)
review.clear()
assert.deepEqual(review.comparisons().map(row=>row.measurement?.target??null),[null,.5,.75])
review.select('brake',range,1)
review.update(reading(.3),++now,false)
review.select('brake',range,2)
review.select('brake',range,1)
for(let i=0;i<8;i++)assert.equal(review.update(reading(.5),now+=100,i===7).saved,undefined)
assert.equal(review.current().target,.5)
review.select('brake',{...range},1)
assert.deepEqual(review.comparisons().map(row=>row.measurement),[null,null,null])
review.select('hand',range,1)
assert.equal(review.current(),null)

const children=new Map()
const node=()=>({
  textContent:'',open:true,disabled:false,attributes:new Map(),
  getAttribute(key){return this.attributes.get(key)??null},
  setAttribute(key,value){this.attributes.set(key,value)}
})
// Define the accessor on the panel itself. Object.assign copies only its value.
const panel={
  ...node(),
  set innerHTML(markup){
    for(const [,id] of markup.matchAll(/\bid="([^"]+)"/g))children.set(id,node())
  },
  querySelector(selector){return children.get(selector.slice(1))}
}
const originalDocument=globalThis.document,originalPerformance=globalThis.performance
try{
  globalThis.document={createElement:()=>panel,getElementById:()=>({after(){}})}
  globalThis.performance={now:()=>now}
  let sample,reported
  const profile={brakeRange:range,handRange:range}
  const refresh=bindPedalLinearity({profile,labels:{brake:'刹车',hand:'手刹'},canEdit:()=>true,read:()=>sample,save:()=>assert.fail('measurement must never change calibration'),onReturn:entry=>{reported=entry}})
  const field=children.get('pedalLinearityField'),target=children.get('pedalLinearityTarget'),measure=children.get('pedalApproachRecord')
  field.value='brake';target.value='0';refresh()
  const notify=(entry,save)=>{sample=entry;if(save){assert.equal(measure.disabled,false);measure.onclick()}else refresh()}
  approach(.25,-.18,-.01,notify)
  approach(.25,.18,.01,notify)
  assert.equal(reported.target,.25)
  assert.equal(children.get('pedalApproachDifference0').textContent,'2.0%')
  target.value='2';target.onchange()
  assert.equal(reported,null)
  assert.equal(children.get('pedalPressMark').getAttribute('d'),'')
  approach(.75,-.18,-.02,notify)
  approach(.75,.18,.02,notify)
  assert.equal(reported.target,.75)
  assert.equal(children.get('pedalApproachDifference2').textContent,'4.0%')
  target.value='0';target.onchange()
  assert.equal(reported.target,.25)
  assert.ok(children.get('pedalPressMark').getAttribute('d'))
  children.get('pedalApproachClear').onclick()
  assert.equal(reported,null)
  assert.equal(children.get('pedalApproachDifference0').textContent,'未完成')
  assert.equal(children.get('pedalApproachDifference2').textContent,'4.0%')
  field.value='hand';field.onchange()
  assert.equal(children.get('pedalApproachDifference2').textContent,'未完成')
  target.value='1';target.onchange()
  approach(.5,-.18,-.01,notify)
  approach(.5,.18,.01,notify)
  assert.equal(reported.field,'hand')
  refresh(true)
  assert.equal(reported,null)
  assert.equal(children.get('pedalApproachDifference1').textContent,'未完成')
}finally{
  if(originalDocument===undefined)delete globalThis.document
  else globalThis.document=originalDocument
  globalThis.performance=originalPerformance
}
