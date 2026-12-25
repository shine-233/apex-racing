import assert from 'node:assert/strict'
import {Matrix4,Raycaster,Scene,Triangle,Vector3} from 'three'
import {route,tracks} from '../catalog.js'
import {serraglio,bankingPoint,reserveMonzaBanking} from '../monza-banking.js'

const noop=()=>{},gradient=()=>({addColorStop:noop})
const blank=(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)})
const context=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,createImageData:blank,measureText:()=>({width:21}),
  getImageData:(east,south,width,height)=>blank(width,height)}, {get:(target,key)=>target[key]??noop})
globalThis.document={createElement:()=>({getContext:()=>context})}
const {landmarks}=await import('../landmarks.js')
const {woodlandClearance}=await import('../woodland.js')
const full=process.argv.includes('--full')
const {racetrack}=full?await import('../world.js'):{}
const {Drive}=full?await import('../drive.js'):{}
const {cars}=await import('../catalog.js')
const course=route(tracks.find(track=>track.id==='IT'))
const {station,turn,radius,joint,end}=serraglio,origin=course.get(Math.round(station/course.step))
const span=origin.width+5.52+2.65
const frame=new Matrix4().makeRotationY(turn-origin.yaw).setPosition(origin.x,origin.y,origin.z)
const local=(side,distance,across,lift=0)=>{
  const [east,up,along]=bankingPoint(span,side,distance,across,lift)
  return new Vector3(east,up,-along)
}
const world=(...args)=>local(...args).applyMatrix4(frame)
const clearance=woodlandClearance(course)
reserveMonzaBanking(course,clearance)
const sides=[-1,1],jointSamples=[0,34.8,104.4,139.2]
let continuity=0,crownGap=Infinity,maximumGrade=0
for(const side of sides){
  for(const distance of jointSamples){
    for(const across of [-7.25,-6.99,0,6.99,7.25]){
      const at=local(side,distance,across),h=1e-4
      const before=distance?at.clone().sub(local(side,distance-h,across)):new Vector3(side*h,0,0)
      const after=local(side,distance+h,across).sub(at)
      continuity=Math.max(continuity,before.normalize().distanceTo(after.normalize()))
    }
  }
  for(let step=0;step<=480;step++){
    const distance=step/480*end,point=local(side,distance,0)
    assert.ok(Math.abs(Math.hypot(point.x-side*(span+.17),point.z-radius)-320)<1e-9)
    for(const edge of sides){
      const rim=world(side,distance,edge*7.25)
      crownGap=Math.min(crownGap,-clearance.meadow(rim.x,rim.z))
    }
    let last=0
    for(let lane=0;lane<=16;lane++){
      const across=6.99*(lane/8-1),h=.0001
      const slope=local(side,distance,across+h).sub(local(side,distance,across-h))
      const grade=slope.y/Math.hypot(slope.x,slope.z)
      assert.ok(grade>=last-1e-7&&grade<=.800001)
      last=grade;maximumGrade=Math.max(maximumGrade,grade)
    }
  }
}
assert.ok(crownGap>.15&&continuity<.0001&&Math.abs(maximumGrade-.8)<1e-6)
console.log({continuity,crownGap,maximumGrade})
const cast=new Raycaster(),triangle=new Triangle(),matrix=new Matrix4(),size=new Vector3(),up=new Vector3(0,1,0)
for(const quality of [.8,2])for(const wet of [false,true]){
  const settings={quality,wet,race:false},detail=quality>.8
  const scene=full?racetrack(course,settings):new Scene()
  if(!full){
    landmarks(scene,course,settings)
    scene.userData.fitMonzaStairs((east,south)=>origin.y+.21*Math.sin(east/17)+.32*Math.sin(south/19))
  }
  scene.updateMatrixWorld(true)
  const arc=scene.getObjectByName('serraglio-oval'),wing=scene.getObjectByName('serraglio-wings')
  const structure=scene.getObjectByName('serraglio-oval-piers'),trim=scene.getObjectByName('serraglio-oval-joints')
  assert.ok(arc&&wing&&structure&&!!trim===detail)
  assert.equal(arc.material,wing.material)
  const {position,normal,uv}=arc.geometry.attributes,index=arc.geometry.index
  assert.equal(!!uv,detail)
  assert.ok(index.count/3<(detail?8500:2100))
  for(const attribute of [position,normal,uv].filter(Boolean))assert.ok(attribute.array.every(Number.isFinite))
  for(let row=0;row<index.count;row+=3){
    triangle.a.fromBufferAttribute(position,index.getX(row))
    triangle.b.fromBufferAttribute(position,index.getX(row+1))
    triangle.c.fromBufferAttribute(position,index.getX(row+2))
    assert.ok(triangle.getArea()>.00001)
  }
  const joints=new Set(),keys=new Set()
  for(let row=0;row<position.count;row++){
    const point=new Vector3().fromBufferAttribute(position,row)
    keys.add(point.toArray().join(','))
  }
  const near=wing.geometry.attributes.position
  for(let row=0;row<near.count;row++){
    const key=new Vector3().fromBufferAttribute(near,row).toArray().join(',')
    if(keys.has(key))joints.add(key)
  }
  assert.equal(joints.size,16)
  let samples=0,error=0
  for(const side of sides)for(let row=1;row<=17;row++)for(const across of [-6.7,-3.2,.04,4.16,6.67]){
    const expected=world(side,joint+row*5.8,across,.465)
    cast.set(expected.clone().addScaledVector(up,2),up.clone().negate())
    const hits=cast.intersectObject(arc,false)
    assert.ok(hits.length>=1&&hits[0].face.normal.y>.75)
    error=Math.max(error,Math.abs(hits[0].distance-2))
    samples++
  }
  assert.ok(error<(detail?.013:.041))
  let foundations=0
  for(let slot=0;slot<structure.count;slot++){
    structure.getMatrixAt(slot,matrix)
    assert.ok(matrix.elements.every(Number.isFinite)&&Math.abs(matrix.determinant())>1e-8)
    size.setFromMatrixScale(matrix)
    if(Math.abs(size.x-1.42)>.0001||Math.abs(size.z-1.5)>.0001)continue
    foundations++
    assert.ok(size.y>.7)
    if(!full)for(const offset of [-.5,0,.5])for(const end of [-.5,0,.5]){
      const sample=new Vector3(offset,.5,end).applyMatrix4(matrix)
      const ground=origin.y+.21*Math.sin(sample.x/17)+.32*Math.sin(sample.z/19)
      assert.ok(sample.y-ground>.285&&ground-sample.y+size.y>.415)
    }
  }
  assert.equal(foundations,72)
  if(detail){
    let bearings=0
    for(let slot=0;slot<trim.count;slot++){
      trim.getMatrixAt(slot,matrix)
      size.setFromMatrixScale(matrix)
      if(Math.abs(size.x-.364)>.0001||Math.abs(size.z-.571)>.0001)continue
      bearings++
      const height=new Vector3().setFromMatrixPosition(matrix).y-origin.y
      assert.ok(height-size.y/2<5.937+.057/2&&height+size.y/2>6.114-.057/2)
    }
    assert.equal(bearings,18)
  }
  if(full&&detail){
    const sim=new Drive(course,cars[0],settings)
    for(const [distance,visible] of [[2600,false],[3027,true],[3410,false]]){
      sim.index=sim.totalIndex=Math.round(distance/course.step)
      sim.progress=distance;sim.reset(true);sim.started=true
      scene.userData.update(sim)
      assert.equal(trim.visible,visible)
    }
  }
  scene.userData.dispose?.()
  console.log({quality,wet,samples,error,foundations,triangles:index.count/3,parts:structure.count+(trim?.count??0)})
}
