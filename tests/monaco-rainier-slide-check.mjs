import assert from 'node:assert/strict'
import {Mesh,MeshBasicMaterial,Raycaster,Vector3} from 'three'
import {rainierFlumeAcross,rainierFlumeEnd,rainierFlumeGeometry,rainierFlumeLength,rainierFlumePoint,rainierFlumeStart,rainierFlumeSupports} from '../monaco-rainier-slide.js'

const near=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<=e, a+' ≠ '+b)
const inlet=rainierFlumePoint(0),outlet=rainierFlumePoint(1)
near(inlet.floor,rainierFlumeStart)
near(outlet.floor,rainierFlumeEnd)
near(inlet.ahead,-outlet.ahead)
let length=0,previous=inlet
for(let i=1;i<=4096;i++){
  const point=rainierFlumePoint(i/4096)
  assert.ok(point.floor<previous.floor&&point.ahead>previous.ahead)
  length+=Math.hypot(point.floor-previous.floor,point.ahead-previous.ahead)
  previous=point
}
near(length,rainierFlumeLength,1e-5)

const ray = new Raycaster(new Vector3(),new Vector3(0,-1,0))
const material=new MeshBasicMaterial()
let lowerBudget=0
for(const detail of [false,true]){
  const geometry=rainierFlumeGeometry(detail)
  const {position,color,normal}=geometry.attributes
  assert.equal(color.count,position.count)
  assert.equal(normal.count,position.count)
  assert.ok(color.array.every(c=>c>=0&&c<=1))
  assert.ok(normal.array.every(Number.isFinite))
  assert.ok(geometry.index.array.every(i=>i<position.count))
  geometry.computeBoundingBox()
  const {min,max}=geometry.boundingBox
  near(min.z,-outlet.ahead,1e-5)
  near(max.z,-inlet.ahead,1e-5)
  assert.ok(rainierFlumeAcross+min.x>-13.11+.082)
  assert.ok(rainierFlumeAcross+max.x<-10.56-.095)
  assert.ok(max.y>inlet.floor+.55)
  assert.ok(min.y>0)
  const mesh=new Mesh(geometry,material)
  for(const {t,ahead,floor} of rainierFlumeSupports(detail)){
    assert.ok(t>0&&t<1&&floor-.201>.195)
    ray.set(new Vector3(0,10,-ahead),new Vector3(0,-1,0))
    const upper=ray.intersectObject(mesh)[0]
    assert.ok(upper,'inner flume floor must face up')
    near(upper.point.y,floor,.009)
    ray.set(new Vector3(0,0,-ahead),new Vector3(0,1,0))
    const lower=ray.intersectObject(mesh)[0]
    assert.ok(lower,'outer flume floor must face down')
    // The bottom overlaps the top of its steel saddle by about one mm.
    near(lower.point.y,floor-.079,.009)
    ray.set(new Vector3(.49,10,-ahead),new Vector3(0,-1,0))
    assert.ok(ray.intersectObject(mesh)[0]?.point.y>floor+.24,'raised wall on the water side')
  }
  if(detail)assert.ok(geometry.index.count>lowerBudget*3&&geometry.index.count<15000)
  else lowerBudget=geometry.index.count
  geometry.dispose()
}
material.dispose()
console.log('Rainier III flume length, footprint, open channel and support alignment covered')
