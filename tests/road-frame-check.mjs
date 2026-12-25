import assert from 'node:assert/strict'
import {cars,route,tracks} from '../catalog.js'
import {roadContact} from '../effects.js'
import {fitWheelbase,roadFrame,wheelDeckOffsets,mountedCamera,driverPitch} from '../road-frame.js'
import {Group,Vector3,PerspectiveCamera,DirectionalLight} from 'three'
import {positionSun} from '../sun-shadow.js'

const car=cars[34]
const sun=new DirectionalLight(),sunOffset=new Vector3()
const scene={userData:{sun,sunOffset}}
sun.shadow.mapSize.set(2048,2048)
Object.assign(sun.shadow.camera,{left:-60,right:60,top:60,bottom:-60,near:.5,far:220})
sun.shadow.camera.updateProjectionMatrix()
let shadowSamples=0,maxSlip=0
for(const grade of [-.16,0,.16]){
  const path={step:3,get:index=>({grade:index<=0?0:grade})}
  const sim={path,progress:0,road:{grade:0,yaw:0},yaw:0,speed:60}
  const tilt=driverPitch(sim)
  assert.equal(Math.sign(tilt),Math.sign(grade))
  assert.ok(Math.abs(tilt)<.045)
  assert.equal(driverPitch({...sim,yaw:Math.PI/2}),0)
  assert.equal(driverPitch({...sim,speed:-20}),0)
  assert.equal(driverPitch({...sim,speed:5}),0)
  assert.equal(driverPitch({...sim,progress:30,road:{grade,yaw:0}}),0)
}
for(const track of tracks){
  const path=route(track)
  const start=path.get(0)
  sunOffset.set(75*start.rx+31*start.rz,51,75*start.rz-31*start.rx)
  for(const photo of [false,true,false]){
    for(let index=0;index<path.count;index+=17){
      const road=path.get(index),focus=new Vector3(road.x,road.y,road.z)
      for(const advance of [0,.013,.26]){
        const aim=focus.clone().addScaledVector(new Vector3(road.rz,road.grade,-road.rx),advance)
        positionSun(scene,aim.x,aim.y,aim.z,photo)
        sun.updateMatrixWorld()
        sun.shadow.updateMatrices(sun)
        assert.equal(sun.shadow.camera.zoom,photo?3:1)
        const pitch=120/(2048*sun.shadow.camera.zoom)
        assert.ok(sun.target.position.distanceTo(aim)<=pitch*Math.SQRT1_2+1e-9)
        assert.ok(sun.position.clone().sub(sun.target.position).distanceTo(sunOffset)<1e-9)
        const fixed=new Vector3().applyMatrix4(sun.shadow.matrix).multiplyScalar(2048)
        maxSlip=Math.max(maxSlip,Math.abs(fixed.x-Math.round(fixed.x)),Math.abs(fixed.y-Math.round(fixed.y)))
        shadowSamples++
      }
    }
  }
  for(let index=0;index<path.count;index++){
    const road=path.get(index),progress=index*path.step
    const sim={path,progress,road,yaw:road.yaw,speed:55}
    const tilt=driverPitch(sim)
    assert.ok(Math.abs(tilt)<=.045,track.id)
    assert.ok(Math.abs(tilt-driverPitch({...sim,progress:progress-track.length}))<1e-9,track.id)
  }
}
assert.ok(maxSlip<1e-6,`Shadow grid drifted ${maxSlip} texels`)
console.log({shadowSamples,maxSlip})
const chassis=new Group(),body=new Group(),camera=new PerspectiveCamera()
chassis.add(body)
chassis.position.set(117,41,-793)
chassis.rotation.set(-.17,1.82,.092,'YXZ')
for(const vehicle of cars){
  for(const [high,back] of [[vehicle.height*.68+.33,-1.18],[.59,-vehicle.length/2-.1]]){
    for(const load of [-1,0,1]){
      body.rotation.set(load*.048,0,load*.063)
      body.position.y=load*.052
      for(const mount of [body,null]){
        mountedCamera(camera,chassis,mount,high,back)
        const parent=mount??chassis
        const local=parent.worldToLocal(camera.position.clone())
        assert.ok(local.distanceTo(new Vector3(0,high,back))<1e-10)
        const aim=parent.localToWorld(new Vector3(0,.22,-32)).sub(camera.position).normalize()
        assert.ok(camera.getWorldDirection(new Vector3()).distanceTo(aim)<1e-10)
      }
    }
  }
}
const root=new Group(),offsets=new Float32Array(4)
const wheels=[0,2,1,3].map(index=>({index,pivot:{position:new Vector3((index%2?1:-1)*car.wheels[index>>1][0]/2,.35,(index<2?-1:1)*car.base/2)}}))
const contact=new Vector3()
root.position.y=.008
wheelDeckOffsets(root,{deckHeight:(index,east,south)=>east*south*.045},0,wheels,offsets)
for(const wheel of wheels){
  const position=wheel.pivot.position
  assert.ok(Math.abs(offsets[wheel.index]-position.x*position.z*.045)<1e-7)
}
wheelDeckOffsets(root,{deckHeight:()=>9},0,wheels,offsets)
assert.ok(offsets.every(value=>value===0))
wheelDeckOffsets(root,{deckHeight:()=>.28},0,wheels,offsets)
assert.ok(offsets.every(value=>Math.abs(value-.085)<1e-7))
const plane={deckHeight(index,east,south){return 3+.09*east+.17*south}}
for(const yaw of [0,.3,1.5,Math.PI,-2.7]){
  const position={x:0,y:3.008,z:0}
  const frame=fitWheelbase({forward:0,right:0},plane,0,position,yaw,car)
  assert.ok(Math.abs(frame.forward-(.09*Math.sin(yaw)-.17*Math.cos(yaw)))<1e-10)
  assert.ok(Math.abs(frame.right-(.09*Math.cos(yaw)+.17*Math.sin(yaw)))<1e-10)
  assert.ok(Math.abs(position.y-3.008)<1e-10)
  const original={...frame}
  fitWheelbase(frame,{deckHeight:()=>17},0,position,yaw,car)
  for(const field of Object.keys(original))assert.ok(Math.abs(frame[field]-original[field])<1e-10)
}

for(const [location,station] of [['US9',2465],['US5',3995],['BE',550],['MC',1333]]){
  const path=route(tracks.find(track=>track.id===location))
  const {roadHeight}=roadContact(path,2)
  const ground={deckHeight(index,east,south,base){return roadHeight(index,east,south,base+.009,null,true)-.009}}
  const turn=Math.round(station/path.step)
  let samples=0,peak=0,before=0,after=0
  for(const center of [0,turn])for(let offset=-12;offset<=12;offset++){
    const index=center+offset,point=path.get(index)
    const edge=(point.kerbMask&1?-1:1)*((point.width??path.track.width)-.21)
    for(const side of [-edge,0,edge])for(const slide of [0,.15,-.2]){
      const position={x:point.x+side*point.rx,y:point.y-side*point.bank+.008,z:point.z+side*point.rz}
      const yaw=point.yaw+slide,initial=position.y,frame=roadFrame(point,yaw,{})
      const grade=frame.forward
      fitWheelbase(frame,ground,index,position,yaw,car)
      root.position.copy(position)
      root.rotation.set(frame.pitch,-yaw,frame.roll,'YXZ')
      wheelDeckOffsets(root,ground,index,wheels,offsets)
      for(const wheel of wheels){
        const {x,z}=wheel.pivot.position
        function error(rise){
          contact.set(x,rise,z).applyMatrix4(root.matrix)
          const height=contact.y-.008
          return Math.abs(height-ground.deckHeight(index,contact.x,contact.z,height))
        }
        before+=error(0)
        after+=error(offsets[wheel.index])
      }
      assert.ok(Math.abs(frame.roll)<.65&&Math.abs(frame.pitch)<.65)
      assert.ok(Math.abs(position.y-initial)<.25)
      peak=Math.max(peak,Math.abs(position.y-initial))
      if(location==='US9'&&index===turn&&side===edge&&slide===0){
        assert.ok(frame.forward<grade-.04)
        console.log({grade,corkscrew:frame.forward})
      }
      samples++
    }
  }
  assert.ok(after<=before*.5+1e-6,`${location} wheel contact error ${before} to ${after}`)
  console.log({location,samples,peak,meanBeforeMm:before*250/samples,meanAfterMm:after*250/samples})
}
