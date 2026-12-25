import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Color,Matrix4} from 'three'
import {driveHierarchy} from '../ray-drive-bvh.js'
import {driveRoadPatch} from '../ray-drive-road.js'
import {protectionIndex,traceProtection} from '../ray-drive-protection.js'

function fixture(){
  const path={count:1000,step:3,track:{id:'US9',width:5,length:3000},
    get:i=>({x:0,y:0,z:-3*i,rx:1,rz:0,curve:0,yaw:0,bank:0,width:5,wallInsetRight:.85})}
  const index=protectionIndex(path)
  function add(station,kind,pose){
    const array=new Float32Array(pose.elements)
    index.stations.set(pose,station)
    index.link({instanceMatrix:{array}},[[pose,new Color(0xc63222)]],kind)
    return array
  }
  function sample(base=200,detailed=true){
    const parts=[],transfer=[]
    const present=traceProtection(path,base,6,detailed,new Matrix4().makeTranslation(0,0,600),parts,transfer)
    assert.equal(transfer.length,parts.length*2)
    const tree=driveHierarchy(structuredClone(parts,{transfer}))
    return {present,tree}
  }
  return {path,index,add,sample}
}
function hit(tree,x,y,z,dx,dy,dz){
  const result={}
  return tree.trace(x,y,z,dx,dy,dz,20,result)?result.t:Infinity
}
function close(actual,expected){assert.ok(Math.abs(actual-expected)<1e-4,actual+' differs from '+expected)}

test('Live pad matrix follows compression across laps without detaching the scene buffer',()=>{
  const {index,add,sample}=fixture(),pose=new Matrix4().makeTranslation(4,0,-600)
  const array=add(200,'pad',pose)
  add(400,'pad',new Matrix4().makeTranslation(4,0,-599))
  index.publish()
  for(const base of [-800,200,1200])close(hit(sample(base).tree,4,.6,2,0,0,-1),1.6885)
  pose.scale({x:1,y:1,z:.5}).toArray(array)
  close(hit(sample().tree,4,.6,2,0,0,-1),1.84425)
  assert.equal(array.byteLength,64)
})
test('Tyre stack keeps an open central well, shoulder and painted edge in both quality tiers',()=>{
  const {index,add,sample}=fixture()
  add(200,'tyres',new Matrix4().makeTranslation(4,0,-600))
  index.publish()
  for(const quality of [true,false]){
    const {tree}=sample(200,quality)
    assert.equal(hit(tree,4,2,0,0,-1,0),Infinity)
    close(hit(tree,4,.5,2,0,0,-1),1.663)
    assert.ok(hit(tree,4,2,.24,0,-1,0)<1)
  }
})
test('A disposed old scene cannot unregister a replacement layout',()=>{
  const {path,index,sample}=fixture()
  const old=index.publish(),next=protectionIndex(path).publish()
  old();assert.ok(sample().present)
  next();assert.equal(sample().present,false)
})
test('Visible pad leaves the real rail behind its shoulder, including clear gaps',()=>{
  const {path,index,add}=fixture()
  add(200,'pad',new Matrix4().makeRotationY(-Math.PI/2).setPosition(9.948,0,-600))
  index.publish()
  const tree=driveHierarchy(driveRoadPatch({path,progress:600,settings:{quality:2}},new Matrix4().makeTranslation(0,0,600)))
  close(hit(tree,0,.5,0,1,0,0),9.6365)
  close(hit(tree,0,.5,-1,1,0,0),10.52)
  close(hit(tree,10,2,0,0,-1,0),.8925)
})

test('Glen crushed steel rays read edited vertices and recover after reset',()=>{
  const {path,index}=fixture()
  path.track.id='US5'
  const positions=new Float32Array(path.count*12)
  const start=200*12
  const panel=[10.52,.044,-600,10.405,.148,-600,10.52,.044,-603,10.405,.148,-603]
  positions.set(panel,start)
  index.publish({1:[{attributes:{position:{array:positions}}}]})
  function distance(){
    const tree=driveHierarchy(driveRoadPatch({path,progress:600,settings:{quality:2}},new Matrix4().makeTranslation(0,0,600)))
    return hit(tree,0,.096,-1.5,1,0,0)
  }
  close(distance(),10.4625)
  positions[start+3]+=.08;positions[start+9]+=.08
  close(distance(),10.5025)
  positions.set(panel,start)
  close(distance(),10.4625)
})

test('Only open Glen stretches have a folded top and back lip',()=>{
  const {path,index}=fixture()
  path.track.id='US5'
  index.publish()
  const tree=driveHierarchy(driveRoadPatch({path,progress:300,settings:{quality:2}},new Matrix4().makeTranslation(0,0,300)))
  close(hit(tree,10.5915,2,-1,0,-1,0),.9785)
  close(hit(tree,11,.95,-1,-1,0,0),.337)
  assert.equal(hit(tree,-10.5915,2,-1,0,-1,0),Infinity)
})
