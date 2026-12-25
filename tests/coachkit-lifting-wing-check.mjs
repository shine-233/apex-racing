import assert from 'node:assert/strict'
import {Group,MeshStandardMaterial} from 'three'
import {liftingWing} from '../coachkit.js'

const parent=new Group(),material=new MeshStandardMaterial()
const grid=()=>({name:''}),noop=()=>{}
const kit={grid,trim:noop,border:noop,grate:material,carbon:material,line:grid}
const surface=(along,across)=>[along,1+0.07*across,2+0.11*along]
const config={parent,paint:material,silver:material,edge:material,low:true,red:material}
const moving=liftingWing(config,kit,surface,{rise:.12,angle:.24,start:50,spacing:.09,edge:material,light:null,
  incidence:(brake,steer)=>1-0.2*Number(brake)-0.1*steer})
moving(()=>{})
parent.userData.mountWing(-10,1)
const linkages=[]
parent.traverse(node=>{if(node.name==='lift-shaft')linkages.push(node)})
assert.equal(linkages.length,2)
let writes=0
for(const shaft of linkages){
  const copy=shaft.position.copy.bind(shaft.position)
  shaft.position.copy=position=>{writes++;return copy(position)}
}
const update=parent.userData.activeWing.update
update(0,0,false,0)
assert.equal(writes,2)
update(0,0,false,0)
assert.equal(writes,2)
update(.25,20,false,0)
assert.equal(writes,4)
update(.25,100,false,0)
assert.equal(writes,6)
update(.25,200,false,0)
assert.equal(writes,6)
update(.25,200,true,0)
assert.equal(writes,8)
console.log('Lifting-wing links update only when deployment or incidence changes.')
