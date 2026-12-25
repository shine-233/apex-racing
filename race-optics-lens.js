import * as T from 'three'
import {opticsWetness} from './race-optics-weather.js'

const limit=T.MathUtils.clamp
const finite=(value,backup=0)=>Number.isFinite(value)?value:backup
// The engine and cabin already own the wet-glass simulation. This module
// projects small heat volumes and models water on external camera lenses.
export function sceneLens(){
  const outlets=new WeakMap(),plume=[new T.Vector4(),new T.Vector4(),new T.Vector4(),new T.Vector4()]
  const heat=new T.Vector4(),water=new T.Vector4(),focus=new T.Vector4()
  const from=new T.Vector3(),to=new T.Vector3(),view=new T.Vector3()
  const closest=[{distance:Infinity},{distance:Infinity}]
  let wetSession,wetReset,wetClock,wetCamera,wetCameraSerial,slide=0,drift=0
  function outlet(model,car){
    let tail=outlets.get(model.root)
    if(tail)return tail
    const exhaust=model.body?.userData?.exhaustOutlet
    if(exhaust){
      tail={node:model.body,point:exhaust.point,second:exhaust.second,axis:exhaust.axis}
      outlets.set(model.root,tail)
      return tail
    }
    const node=model.root.getObjectByName('formula-exhaust-rim')||model.root.getObjectByName('ferrari458-exhaust-mesh')
    if(node?.geometry){
      if(!node.geometry.boundingSphere)node.geometry.computeBoundingSphere()
      tail={node,point:node.geometry.boundingSphere.center}
    }else tail={node:model.root,point:new T.Vector3(0,car.height*.27,car.length*.495)}
    outlets.set(model.root,tail)
    return tail
  }
  function project(point,camera,target,extra,y){
    const z=-point.z
    view.copy(point).applyMatrix4(camera.projectionMatrix)
    target.set(view.x*.5+.5,view.y*y+.5,z,extra)
  }
  function updateHeat(camera,sim,rig,opponents,cam,native){
    const pos=camera.matrixWorld.elements
    const height=pos[13]-finite(sim.y)
    const roadTemp=finite(sim.setup?.roadTemperature,31)
    heat.set(limit((roadTemp-18)*.062,0,1.25),height,T.MathUtils.degToRad(camera.fov),0)
    closest[0].distance=closest[1].distance=Infinity
    const near=Math.max(.3,finite(camera.near))
    function inView(tail,point){
      view.copy(point).applyMatrix4(tail.node.matrixWorld).applyMatrix4(camera.matrixWorldInverse)
      if(view.z>=-near)return false
      view.applyMatrix4(camera.projectionMatrix)
      return Math.abs(view.x)<=1.3&&Math.abs(view.y)<=1.3
    }
    function consider(model,driver,car){
      if(!model?.root.visible||!driver||!car||car.cyl===0||driver.fuel?.stalled)return
      const m=model.root.matrixWorld.elements
      const distance=Math.hypot(m[12]-pos[12],m[13]-pos[13],m[14]-pos[14])
      if(distance>45||distance>=closest[1].distance)return
      view.set(m[12],m[13],m[14]).applyMatrix4(camera.matrixWorldInverse)
      if(view.z>=-.4||Math.abs(view.x)>-view.z*1.6)return
      // A bonnet or onboard camera can see the car centre while the
      // exhaust is behind it. Keep both plume slots for visible cars.
      const tail=outlet(model,car)
      const first=inView(tail,tail.point),second=tail.second&&inView(tail,tail.second)
      if(!first&&!second)return
      if(distance<closest[0].distance){const swapped=closest[0];closest[0]=closest[1];closest[1]=swapped}
      const item=distance<closest[0].distance?closest[0]:closest[1]
      item.model=model;item.driver=driver;item.tail=tail;item.distance=distance
      item.point=first?tail.point:tail.second
      item.extra=first&&second?tail.second:null
    }
    if(cam<3)consider(rig,sim,sim.car)
    for(let i=0;i<opponents.length;i++)consider(opponents[i],sim.rivals?.[i],sim.rivals?.[i]?.car??sim.car)
    for(let i=0;i<2;i++){
      const a=plume[2*i],b=plume[2*i+1]
      // Reserve one slot per visible car before using a spare for twins.
      const spare=i===1&&!Number.isFinite(closest[1].distance)
      const entry=spare?closest[0]:closest[i]
      a.set(0,0,0,0);b.set(0,0,0,0)
      if(!Number.isFinite(entry.distance)||(spare&&!entry.extra))continue
      const {model,driver,tail}=entry
      const rev=limit(finite(driver.rev,.5),0,1.2),throttle=limit(finite(driver.throttle,.45),0,1)
      const air=sim.wind?driver.windLoad:null
      const flow=Math.abs(finite(air?.flow,finite(driver.speed)))
      const cross=finite(air?.across)
      const energy=(.21+.36*rev+.43*throttle)*(1-.66*limit(Math.hypot(flow,cross)/85,0,1))
      const length=.6+energy*1.4
      from.copy(spare?entry.extra:entry.point).applyMatrix4(tail.node.matrixWorld)
      const m=model.root.matrixWorld.elements
      if(tail.axis)view.copy(tail.axis).transformDirection(tail.node.matrixWorld)
      else view.set(m[8],m[9],m[10])
      to.copy(from).addScaledVector(view,length);to.y+=.25+energy*.36
      // The pipe heats a short jet before it mixes into the slipstream.
      // Estimate the advection time from the jet speed and local airflow.
      if(cross){
        const drift=limit(.68*cross/(14+flow),-.5,.5)*length
        to.addScaledVector(view.set(m[0],m[1],m[2]),drift)
      }
      const y=native?-.5:.5
      // Clip the segment in view space so the jet cannot jump through
      // the camera as the driver closes in under braking.
      from.applyMatrix4(camera.matrixWorldInverse)
      to.applyMatrix4(camera.matrixWorldInverse)
      let visible=1
      if(to.z>-near){
        visible=(-near-from.z)/(to.z-from.z)
        to.lerpVectors(from,to,visible)
        to.z=-near
      }
      project(from,camera,a,.20,y)
      project(to,camera,b,energy*visible,y)
    }
    return {heat,vent0:plume[0],wake0:plume[1],vent1:plume[2],wake1:plume[3]}
  }
  function updateWater(sim,cam){
    const wet=opticsWetness(sim)
    const speed=limit(Math.abs(finite(sim.speed))/75,0,1)
    const dt=sim.clock-wetClock
    // Integrate speed rather than multiplying it by race duration. Steering
    // after a long straight should move a droplet by one frame's distance.
    const nextSlide=.14+.52*speed,nextDrift=limit(finite(sim.lat),-30,30)*.013
    if(sim!==wetSession||wetReset!==sim.resetSerial||cam!==wetCamera||wetCameraSerial!==sim.cameraSerial||!(dt>=0&&dt<.8)){
      water.y=water.z=0
    }else if(dt===0){
      return water
    }else{
      water.y+=(slide+nextSlide)*.5*dt
      water.z+=(drift+nextDrift)*.5*dt
    }
    wetSession=sim;wetReset=sim.resetSerial;wetClock=sim.clock;wetCamera=cam
    wetCameraSerial=sim.cameraSerial
    slide=nextSlide;drift=nextDrift;water.x=wet;water.w=speed
    return water
  }
  function updateFocus(o,sim){
    const distance=Number(o.focus)||35
    focus.set(distance,o.defocus*.01,limit(Math.abs(finite(sim.speed))/75,0,1),0)
    return focus
  }
  return {updateHeat,updateWater,updateFocus}
}
