import assert from 'node:assert/strict'
import {pedalCurvePath,pedalHistory,bindPedalLinearity} from '../pad-linearity.js'

assert.equal(pedalCurvePath(null),'')
assert.equal(pedalCurvePath({rest:.9,full:.9}),'')
for(const [rest,full] of [[0,1],[.9,.1],[.3,.4],[.4,.3]]){
  const range={rest,full}
  assert.equal(pedalCurvePath(range),'M0 100L100 0')
  const points=[.1,null,.68].map(value=>value==null?null:rest+value*(full-rest))
  assert.equal(pedalCurvePath({...range,points}),'M0 100L10.00 75L68.00 25L100 0')
}
const previous={rest:.99,full:.01},next={...previous,points:[null,.55,null]}
let conflict='',calls=[]
const history=pedalHistory((field,range)=>{calls.push([field,range]);return conflict})
history.apply('brake',previous,next)
assert(history.available('brake',next))
assert(!history.available('hand',next))
assert(!history.available('brake',{...next}))
assert(history.undo('throttle',next))
assert.equal(calls.length,1)
conflict='重叠'
assert.equal(history.undo('brake',next),conflict)
assert(history.available('brake',next))
assert.equal(history.apply('brake',next,previous),conflict)
assert(history.available('brake',next))
conflict=''
history.undo('brake',next)
assert.equal(calls.at(-1)[1],previous)
assert(!history.available('brake',previous))
history.apply('brake',previous,next);history.reset()
assert(!history.available('brake',next))

const elements={}
const node=id=>elements[id]??={setAttribute(key,value){this[key]=value},getAttribute(key){return this[key]}}
const panel={open:true,querySelector:selector=>node(selector.slice(1))}
const original=Object.getOwnPropertyDescriptor(globalThis,'document')
try{
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>panel,getElementById:()=>({after(){}})}})
  node('pedalLinearityField').value='brake';node('pedalLinearityTarget').value='1'
  const profile={brakeRange:{rest:.9,full:.1}}
  let sample={value:.7,mean:.7,output:.25},allowed=true
  const update=bindPedalLinearity({profile,labels:{brake:'刹车'},canEdit:()=>allowed,read:()=>sample,
    save(field,range){if(conflict)return conflict;profile[field+'Range']=range}})
  update()
  assert.equal(node('pedalNextCurve').d,'M0 100L25.00 50L100 0')
  assert.match(node('pedalLinearityPreview').textContent,/25.0%.*50.0%/)
  assert.equal(node('pedalCurveMarker').cx,'86.25')
  assert.equal(profile.brakeRange.points,undefined)
  node('recordPedalLinearity').onclick()
  assert.equal(node('pedalCurrentCurve').d,'M0 100L25.00 50L100 0')
  node('recordPedalLinearity').onclick()
  assert.equal(node('recordPedalLinearity').disabled,true)
  assert.equal(node('undoPedalLinearity').disabled,false)
  assert.match(node('pedalLinearityLive').textContent,/与已记录读数相同/)
  allowed=false;update();node('undoPedalLinearity').onclick()
  assert.equal(node('pedalCurveMarker').visibility,'hidden')
  assert.deepEqual(profile.brakeRange.points,[null,.7,null])
  allowed=true;sample={value:.9,mean:.9,output:0};update()
  assert.equal(node('pedalNextCurve').d,'')
  assert.equal(node('recordPedalLinearity').disabled,true)
  node('clearPedalLinearity').onclick();assert.equal(profile.brakeRange.points,undefined)
  conflict='共轴冲突';node('undoPedalLinearity').onclick()
  assert.equal(profile.brakeRange.points,undefined)
  assert.equal(node('pedalLinearityNote').textContent,conflict)
  conflict='';node('undoPedalLinearity').onclick()
  assert.deepEqual(profile.brakeRange.points,[null,.7,null])
  assert.equal(node('undoPedalLinearity').disabled,true)
  node('removePedalLinearity').onclick();update(true);update()
  assert.equal(node('undoPedalLinearity').disabled,true)
  sample={value:NaN,output:0,mean:.6};update()
  assert.equal(node('recordPedalLinearity').disabled,true)
}finally{
  if(original)Object.defineProperty(globalThis,'document',original)
  else delete globalThis.document
}
console.log('踏板标定预览、反向短行程、冲突保护和撤销用例通过。')
