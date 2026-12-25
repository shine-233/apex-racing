import assert from 'node:assert/strict'
import {FogExp2,Matrix4,PerspectiveCamera,Scene,Vector3} from 'three'
import {cars,route,tracks} from './catalog.js'
import {roadHeight} from './surface.js'

const noop=()=>{},gradient=()=>({addColorStop:noop})
const blank=(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)})
globalThis.document={createElement(){
  const ctx=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,createImageData:blank,
    getImageData:(x,y,w,h)=>blank(w,h),measureText:()=>({width:21})},{get:(target,key)=>target[key]??noop})
  return {getContext:()=>ctx}
}}
const {surroundings}=await import('./scenery.js'),{Drive}=await import('./drive.js')
const path=route(tracks.find(track=>track.id==='BE')),width=path.track.width,wall=width+5.52
const offset=(point,east,rise)=>{
  const span=point.width??width,across=Math.abs(east)<=width?east*span/width:east+Math.sign(east)*(span-width)
  return [point.x+across*point.rx,roadHeight(point,across,wall)+rise,point.z+across*point.rz]
}
const moduleStep=Math.round(12/path.step),bay=moduleStep*path.step
const exit=path.track.landmarks[0].exit,pose=new Matrix4(),center=new Vector3()

function exercise(quality,wet){
  const scene=new Scene(),settings={quality,wet},detail=quality>.8
  scene.fog=new FogExp2(0x9bb0c2,.00217)
  surroundings(scene,path,offset,wall,settings)
  const frames=[],first=[],groups=[],unique=new Set(),resources=new Set()
  let occupied=0,umbrellas=0,triangles=0,bytes=0
  scene.traverse(mesh=>{
    if(!mesh.isInstancedMesh||!mesh.geometry.userData.seats)return
    const geometry=mesh.geometry,{columns,proxy}=geometry.userData
    const upper=geometry.name==='spa-descent-row'
    if(!upper&&geometry.name)return
    if(upper){
      groups.push({mesh,geometry})
      if(!unique.has(geometry)){
        unique.add(geometry)
        const {position,gesture,color,normal}=geometry.attributes
        assert.equal(gesture.count,position.count)
        assert.equal(color.count,position.count)
        assert.ok(color.normalized&&color.array instanceof Uint16Array)
        assert.equal(normal.count,position.count)
        assert.ok(normal.normalized&&normal.array instanceof Int16Array)
        assert.ok(geometry.index.array.every(index=>index<position.count))
        assert.ok(geometry.index.count/3<=columns*85)
        assert.equal(proxy.index.count/3,8)
        assert.equal(Math.round(proxy.attributes.rowSpan.getX(0)*1.75),columns)
        for(const shape of [geometry,proxy]){
          if(resources.has(shape))continue
          resources.add(shape)
          bytes+=shape.index.array.byteLength
          for(const attribute of Object.values(shape.attributes)){
            assert.ok(attribute.array.every(Number.isFinite))
            bytes+=attribute.array.byteLength
          }
        }
        // Each pedestal has one pivot for both floor-contact vertices.
        const anchors=new Set()
        for(let i=0;i<position.count;i++)if(position.getY(i)===0)anchors.add(gesture.getZ(i))
        assert.equal(anchors.size,columns)
        assert.ok(geometry.userData.occupied>0&&geometry.userData.occupied<=columns)
      }
      triangles+=mesh.instanceMatrix.count*geometry.index.count/3
    }
    for(let i=0;i<mesh.instanceMatrix.count;i++){
      mesh.getMatrixAt(i,pose)
      center.setFromMatrixPosition(pose)
      if(upper)frames.push({point:center.clone(),geometry,pose:pose.clone(),mesh})
      else first.push(center.clone())
    }
  })
  assert.equal(frames.length,detail?435:0)
  assert.ok(unique.size<=(wet?10:6))
  assert.equal(resources.size-unique.size,detail?3:0)
  const counts=[0,0]
  for(const [zone,[lead,count,rows]] of [[76,17,16],[293,15,13]].entries()){
    for(let index=0;index<count;index++){
      const point=path.get(Math.round((exit+lead)/path.step)+index*moduleStep)
      const gap=index%4===3?1.65:0
      for(let row=0;row<(detail?rows:1);row++){
        const margin=row&&zone===1&&index===count-1?.72:0
        const [x,,z]=offset(point,-wall-2.91-row*.83,0),along=(gap-margin)*.5
        const match=p=>Math.hypot(p.x-x-point.rz*along,p.z-z+point.rx*along)<.003
        if(!row){
          assert.equal(first.filter(match).length,1)
          counts[zone]+=17
          continue
        }
        const frame=frames.find(frame=>match(frame.point))
        assert.ok(frame,'missing La Source upper row')
        frame.zone=zone
        const {geometry}=frame,{columns,rain}=geometry.userData
        assert.equal(rain,wet&&zone===1)
        assert.equal(geometry.userData.umbrellas>0,rain)
        assert.equal(columns,gap?14:margin?15:16)
        counts[zone]+=columns
        occupied+=geometry.userData.occupied
        umbrellas+=geometry.userData.umbrellas
        // Test actual transformed limits against the nearest aisle and end.
        if(!geometry.boundingBox)geometry.computeBoundingBox()
        const {min,max}=geometry.boundingBox
        assert.ok(min.x+along>gap-bay/2&&max.x+along<bay/2-margin)
        const front=new Vector3(0,0,1).transformDirection(frame.pose)
        assert.ok(front.x*point.rx+front.z*point.rz>.999)
      }
    }
  }
  assert.deepEqual(counts,detail?[4249,3051]:[289,255])
  const seats=counts[0]+counts[1]
  const projected=[]
  if(detail){
    assert.equal(seats,7300)
    assert.equal(umbrellas>0,wet)
    const sim=new Drive(path,cars[0],settings)
    function visit(station){
      sim.index=Math.round(station/path.step)
      const point=path.get(sim.index)
      sim.x=point.x;sim.y=point.y;sim.z=point.z
      scene.userData.update(sim)
    }
    for(const [zone,lead] of [114,340].entries()){
      visit(exit+lead)
      const point=path.get(sim.index),ahead=path.get(sim.index+10)
      const camera=new PerspectiveCamera(48,16/9,.1,500)
      camera.position.set(point.x,point.y+1.1,point.z)
      camera.lookAt(ahead.x,ahead.y+1.1,ahead.z)
      camera.updateMatrixWorld()
      const inFrame=frames.filter(frame=>{
        if(frame.zone!==zone||!frame.mesh.visible||frame.mesh.geometry!==frame.geometry)return false
        const head=frame.point.clone()
        head.y+=1.13
        head.project(camera)
        return Math.abs(head.x)<1&&Math.abs(head.y)<1&&Math.abs(head.z)<1
      })
      assert.ok(inFrame.length>0,'near rows visible within the driver camera frustum')
      projected.push(inFrame.length)
    }
    visit(path.track.length*.5)
    assert.ok(groups.every(({mesh,geometry})=>mesh.geometry===geometry.userData.proxy&&!mesh.visible))
  }
  let disposed=0
  for(const shape of resources)shape.addEventListener('dispose',()=>disposed++)
  scene.userData.dispose()
  assert.equal(disposed,resources.size)
  console.log({quality,wet,seats,occupied,umbrellas,sharedRows:unique.size,batches:groups.length,triangles,bytes,projected})
}
for(const quality of [.8,2])for(const wet of [false,true])exercise(quality,wet)
