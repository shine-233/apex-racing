import assert from 'node:assert/strict'
import {test} from 'node:test'
import {runInNewContext} from 'node:vm'
import {driveHierarchy} from '../ray-drive-bvh.js'
import {driveLightWorker} from '../ray-drive-light-worker.js'

function panels(shift,permutation=1,count=96){
  const vertices=new Float32Array(count*9)
  for(let i=0;i<count;i++){
    const x=2*((i*permutation)%count)-95+shift
    vertices.set([x-.75,-1,shift,x+.75,-1,shift,x,1,shift],i*9)
  }
  return [{vertices}]
}

test('Road refits follow every vertex and repartition when an old leaf spans the course',()=>{
  const work={road:true}
  assert.equal(driveHierarchy(panels(0),work).refitted,false)
  for(const [shift,permutation,count,refitted] of [[1,1,96,true],[2,1,96,true],[3,37,96,false],[4,1,88,false]]){
    const parts=panels(shift,permutation,count)
    const tree=driveHierarchy(parts,work),fresh=driveHierarchy(parts)
    assert.equal(tree.refitted,refitted)
    assert.deepEqual(tree.box,fresh.box)
    for(let x=-100;x<=105;x++){
      const a={},b={}
      assert.equal(tree.trace(x,0,8,0,-0,-1,Infinity,a),fresh.trace(x,0,8,0,-0,-1,Infinity,b))
      assert.deepEqual(a,b)
    }
  }
  const edge=driveHierarchy([{vertices:[510,-1,0,512,-1,0,512,1,0]}])
  assert.equal(edge.trace(512,0,2,0,-0,-1,Infinity,null),true)
  assert.equal(edge.trace(512.01,0,2,0,-0,-1,Infinity,null),false)
})

function plane(h,tint){
  return {vertices:new Float32Array([-80,h,-80,80,h,-80,80,h,80,-80,h,-80,80,h,80,-80,h,80]),tint}
}
const identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]
const up=4*8,down=4*9
function worker(){
  let result
  const self={postMessage(data){result=data}}
  runInNewContext('('+driveLightWorker.toString()+')('+driveHierarchy.toString()+',self)',{self})
  return options=>{
    const data={cars:[],span:[.95,1.4,2.3],samples:96,reset:true,light:[0,1,0,0,0,0,.4],...options}
    self.onmessage({data:structuredClone(data)})
    return result
  }
}

test('High track roofs occlude the upward sky and secondary light returning from pavement',()=>{
  const run=worker(),floor=plane(0,[1,1,1]),roof=plane(14,[.2,.2,.2])
  const open=run({road:[floor],indirect:true})
  const covered=run({road:[floor,roof],indirect:true})
  assert.equal(open.output[up+3],0)
  assert.ok(covered.output[up+3]>.1)
  assert.ok(covered.secondaryHits>0&&covered.secondaryRays<=18*96)
  assert.ok(covered.output[down]<.92*open.output[down])
  const replay=run({road:[floor,roof],indirect:true})
  assert.equal(replay.roadRefit,true)
  assert.deepEqual(replay.output,covered.output)
})

test('A distant blocker cuts sunlight immediately on dark asphalt but leaves local lamps visible',()=>{
  const run=worker(),road=[plane(0,[.04,.04,.04])],light=[0,1,0,1,1,1,0]
  const open=run({road,light})
  const shade=run({road,light,reset:false,structures:[plane(72)],structureBasis:identity})
  assert.ok(open.output[down]>.039)
  assert.ok(shade.structureBlocked>0)
  assert.equal(shade.output[down],0)
  assert.equal(shade.output[down+3],open.output[down+3])
  const lamp=run({road,light:[0,1,0,0,0,0,0],structureBasis:identity,
    emitters:[{key:'pit',position:[0,3,0],rgb:[1,1,1],range:12}]})
  assert.ok(lamp.emitterRays>0&&lamp.output[down]>0)
  assert.equal(lamp.structureBlocked,0)
})

test('Each lobe spends half its solar samples on either side of a central shadow edge',()=>{
  let result
  const host={postMessage(data){result=data}}
  driveLightWorker(()=>({count:1,trace(x,y,z,dx,dy,dz,limit,out){
    if(!out)return dx<0
    Object.assign(out,{x:0,y:1,z:0,t:1,material:0})
    return true
  }}),host)
  for(const samples of [20,32,48]){
    host.onmessage({data:{cars:[],road:[{tint:[1,1,1]}],span:[.95,1.4,2.3],samples,light:[0,1,0,1,1,1,0,.00465]}})
    assert.equal(result.rays,36*samples)
    assert.equal(result.shadows,9*samples)
    for(let i=0;i<18;i++)assert.ok(Math.abs(result.output[4*i]-.5)<.00001)
  }
})
