import assert from 'node:assert/strict'
import * as T from 'three'
import {formulaEngineCover} from '../formula-engine-cover.js'

const tau=2*Math.PI,columns=40,rows=36
const materials=Object.fromEntries(['shell','black','carbon','titanium'].map(key=>[key,new T.MeshStandardMaterial({side:T.DoubleSide})]))
// A swept oval with changing longitudinal section. Recovery of the exact
// station from the vertex's Z coordinate keeps the baseline independent.
const profile=(arc,travel)=>{
  const angle=arc*tau,r=.232-.112*travel
  return [r*Math.cos(angle),.39+1.34*r*Math.sin(angle)-.064*travel,.18+2.03*travel]
}
const position=(part,index)=>new T.Vector3().fromBufferAttribute(part.geometry.attributes.position,index)
const near=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<e, `	sample: ${a} should be within ${e} of ${b}`)
const stationByCar=[]
for(const [car,expectedLocks,nominalGap] of [[1,4,.0036],[2,6,.0042],[4,4,.0032]]){
  const body=new T.Group()
  formulaEngineCover(body,car,profile,materials,columns,rows)
  assert.equal(body.children.length,4)
  const shell=body.getObjectByName('engine-cowl'),lip=body.getObjectByName('formula-cowl-lips')
  const flange=body.getObjectByName('formula-cowl-flange'),locks=body.getObjectByName('formula-cowl-locks')
  assert.equal(locks.geometry.attributes.position.count,expectedLocks*18*5)
  const initialRows=Math.round(rows*.62),frontRow=initialRows+1+Math.round(rows*.18),rearRow=frontRow+1
  for(let row=0;row<=initialRows;row++)for(let i=0;i<columns;i++){
    const vertex=position(shell,row*columns+i)
    assert.ok(vertex.distanceTo(new T.Vector3(...profile(i/columns,row/rows)))<1e-6)
  }
  const seam=[]
  body.updateMatrixWorld(true)
  for(let i=0;i<columns;i++){
    const front=position(shell,frontRow*columns+i),rear=position(shell,rearRow*columns+i)
    near(front.distanceTo(rear),nominalGap,2e-6)
    assert.ok(front.distanceTo(position(lip,i))<1e-6)
    assert.ok(rear.distanceTo(position(lip,3*columns+i))<1e-6)
    seam.push(front.z)
    const origin=front.clone().lerp(rear,.5)
    const outward=new T.Vector3().fromBufferAttribute(shell.geometry.attributes.normal,frontRow*columns+i)
    near(outward.length(),1)
    assert.ok(outward.x*front.x+outward.y*(front.y-.39)>0)
    const ray=new T.Raycaster(origin.clone().addScaledVector(outward,.016),outward.clone().negate(),0,.027)
    assert.equal(ray.intersectObject(shell).length,0,'exterior seam must remain open')
    const hit=ray.intersectObject(flange)[0]
    assert.ok(hit,'seam must look into the flange')
    assert.ok(hit.distance>.0191&&hit.distance<.0204)
  }
  stationByCar.push(seam[10])
  for(const part of body.children){
    const {index,attributes:{position,normal}}=part.geometry
    assert.ok(index.array.every(key=>key<position.count))
    assert.ok(position.array.every(Number.isFinite))
    assert.ok(normal.array.every(Number.isFinite))
  }
  for(let lock=0;lock<expectedLocks;lock+=2){
    const mirror=lock+1
    for(let row=0;row<5;row++)for(let col=0;col<18;col++){
      const p=position(locks,lock*90+row*18+col)
      const q=position(locks,mirror*90+row*18+(18-col)%18)
      near(p.x,-q.x);near(p.y,q.y);near(p.z,q.z)
    }
  }
}
assert.ok(stationByCar[2]<stationByCar[0]&&stationByCar[0]<stationByCar[1])
