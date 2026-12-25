import assert from 'node:assert/strict'
import {GridStart} from '../grid-start.js'

const announcements=[]
const element=()=>({
  attributes:{},classList:{add(){}},
  setAttribute(name,value){this.attributes[name]=value},
  set textContent(text){
    if(this.attributes['aria-live'])announcements.push(text)
  },
  append(){},appendChild(node){return node},remove(){}
})
const hud=element()
globalThis.document={getElementById:()=>hud,createElement:element}
const sim={settings:{sound:false},holdGrid(){},releaseGrid(){},tick(){}}
const start=new GridStart(sim,undefined,()=>1)
const input={throttle:1}
try{
  assert.equal(start.step({},.1),false)
  assert.deepEqual(announcements,[])
  for(let frame=0;frame<26;frame++)start.step(input,.1)
  assert.deepEqual(announcements,['发车红灯亮起，等待灯灭'])
  assert.equal(start.step(input,.1),false)
  assert.deepEqual(announcements,['发车红灯亮起，等待灯灭','五盏发车红灯全亮，等待灯灭'])
  for(let frame=0;frame<17;frame++)assert.equal(start.step(input,.1),false)
  assert.equal(announcements.length,2)
  assert.equal(start.step(input,.1),false)
  assert.equal(start.step(input,.1),true)
  assert.equal(announcements.at(-1),'红灯已灭，起步')
  assert.equal(announcements.length,3)
}finally{
  start.dispose()
  delete globalThis.document
}
