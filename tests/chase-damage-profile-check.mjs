import assert from 'node:assert/strict'
import {BoxGeometry,Group,Mesh,PerspectiveCamera,Vector3} from 'three'
import {photoClearance} from '../chase-camera.js'

const path={step:1,track:{id:'US8',width:6,length:800},get(index){
  return {x:0,y:0,z:-index,rx:1,rz:0,grade:0,bank:0,yaw:0,curve:0,width:6}
}}
const car={width:2,length:4,height:1.5,base:2.7}
const sim={path,road:path.get(0),progress:0,index:0,x:0,y:0,z:0,side:0,yaw:0,car,settings:{cam:0},
  rivals:[{road:path.get(-5),distance:-5,car}]}
const center=new Vector3(0,.7,0)
function model(){
  const body=new Group(),root=new Group()
  root.position.set(0,.008,5)
  root.add(body)
  body.userData.endCompression=0
  return {body,root}
}
function shot(opponent){
  const camera=new PerspectiveCamera(42,16/9,.06,2600)
  camera.position.set(0,.9,9)
  photoClearance(sim,camera,center,undefined,[opponent])
  return [...camera.position.toArray(),camera.fov]
}
function countReads(position){
  const original=position.getX
  let count=0
  position.getX=function(index){count++;return original.call(this,index)}
  return ()=>count
}
const rival=model()
const floor=new BoxGeometry(1.9,.55,4).translate(0,.4,0)
const roof=new BoxGeometry(1.5,.55,2.4).toNonIndexed().translate(0,1.15,0)
const countFloor=countReads(floor.attributes.position),countRoof=countReads(roof.attributes.position)
rival.body.add(new Mesh(floor),new Mesh(roof))
const reference=()=>{
  const fresh=model()
  fresh.body.add(new Mesh(floor.clone()),new Mesh(roof.clone()))
  return shot(fresh)
}
const initial=shot(rival),floorReads=countFloor(),roofReads=countRoof()
assert(floorReads>0&&roofReads>0)
assert.deepEqual(initial,reference())
assert.deepEqual(shot(rival),initial)
assert.equal(countFloor(),floorReads)
assert.equal(countRoof(),roofReads)

roof.translate(0,-.22,0)
const dented=shot(rival)
assert.deepEqual(dented,reference())
assert(dented[1]<initial[1])
assert.equal(countFloor(),floorReads)
assert(countRoof()>roofReads)

// A new attribute may begin at the same revision as the old one.
const old=roof.attributes.position,replacement=old.clone()
for(let i=0;i<replacement.count;i++)replacement.setY(i,replacement.getY(i)+.32)
replacement.version=old.version
roof.setAttribute('position',replacement)
const raised=shot(rival)
assert.deepEqual(raised,reference())
assert(raised[1]>dented[1])
assert.equal(countFloor(),floorReads)

const countReplacement=countReads(replacement)
floor.scale(1,1,.9)
assert.deepEqual(shot(rival),reference())
assert(countFloor()>floorReads&&countReplacement()>0)
console.log('Camera reuses unchanged panels and re-cuts shifted body sections')
