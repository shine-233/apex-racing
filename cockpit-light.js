import {Color,MathUtils,Vector3} from 'three'
import {driveLightSources} from './ray-light-pool.js'

// Resolve the eye's upper and lower hemispheres from the front glass and
// centre station, in chassis space. Only replace the obscured sky fraction.
// A headlamp's direct beam is already accounted for by the fixture pool.
function addReturn(color,sample,weight,scale){
  const keep=1-weight*sample.w
  const gain=weight*scale/(1+.45*scale*Math.max(sample.x,sample.y,sample.z))
  color.r=color.r*keep+gain*sample.x
  color.g=color.g*keep+gain*sample.y
  color.b=color.b*keep+gain*sample.z
}
function windowLight(sample){
  return 1-sample.w+Math.min(1,2.4*(.2126*sample.x+.7152*sample.y+.0722*sample.z))
}
export function applyCabinIrradiance(sky,ambient,field,open,shade,diffuse){
  const amount=field?.extent.w??0
  if(!amount)return
  const strength=amount*(1-.84*shade),scale=Math.PI/Math.max(.56,diffuse)
  const {samples}=field,top=samples[8],lower=samples[9],front=samples[5],right=samples[6],left=samples[7]
  const side=strength*(open?.12:.09),floor=strength*(open?.4:.27)
  addReturn(sky.color,top,strength*(open?.51:.24),scale)
  addReturn(sky.color,front,strength*(open?.16:.28),scale)
  addReturn(sky.color,left,side,scale);addReturn(sky.color,right,side,scale)
  addReturn(sky.groundColor,lower,floor,scale)
  addReturn(sky.groundColor,samples[3],.47*floor,scale)
  // Light from an open window pulls the diffuse axis towards it, without
  // modifying the direction of the world sun or any calibrated gauges.
  sky.position.x+=.37*strength*(windowLight(right)-windowLight(left))
  sky.position.z+=.21*strength*(windowLight(samples[10])-windowLight(front))
  ambient.lerp(sky.color,.52*(1-shade))
}

// The cabin is rendered in its own scene. Sample the track at the steering
// column, then carry the incident colour and direction back to cabin space.
// Use the actual fixture slots, including their fades, damage and beam aim.
export function cockpitLightField(eye,open){
  const point=new Vector3(),toward=new Vector3(),axis=new Vector3()
  const spill=new Color(),direction=new Vector3(),fixtureAxis=new Vector3()
  const skyAxis=new Vector3(),fixtureTint=new Color()
  const state={spill,direction,fixtureAxis,fixtureTint,skyAxis,flux:0,fixtures:0,sky:null,sun:null,transmission:1,irradiance:null}
  let trackScene
  return function sample(scene,vehicle,inverse){
    if(scene!==trackScene){
      trackScene=scene
      state.sky=scene.children?.find(node=>node.isHemisphereLight)
      // This point is the steering column in the car's local coordinates.
      // Its light path is independent of the current camera look direction.
      if(scene.isScene)scene.driveCockpitStation=eye
    }
    state.sun=scene.userData.sun
    state.irradiance=scene.driveIrradiance
    state.transmission=scene.userData.cloudTransmission??1
    if(state.sky)skyAxis.copy(state.sky.position).applyQuaternion(inverse).normalize()
    else skyAxis.set(0,1,0)
    state.flux=state.fixtures=0
    spill.setScalar(0);fixtureTint.setScalar(0)
    direction.set(0,0,0);fixtureAxis.set(0,0,0)
    if(!scene.children||!vehicle.position||!vehicle.quaternion)return state
    point.copy(eye).applyQuaternion(vehicle.quaternion).add(vehicle.position)
    for(const lamp of driveLightSources(scene)){
      if(!lamp.visible||!(lamp.intensity>0)||!(lamp.distance>0))continue
      const fixture=lamp.name?.startsWith('race-fixed-practical-')
      if(!fixture&&!lamp.name?.startsWith('race-rival-'))continue
      // These lamps and targets are direct children of the track scene.
      // Read their live poses before the road pass updates world matrices.
      toward.subVectors(lamp.position,point)
      const d2=toward.lengthSq(),range2=lamp.distance**2
      if(d2>=range2||d2<.01)continue
      toward.multiplyScalar(1/Math.sqrt(d2))
      let beam=1
      if(lamp.isSpotLight){
        axis.subVectors(lamp.position,lamp.target.position).normalize()
        beam=MathUtils.smoothstep(axis.dot(toward),Math.cos(lamp.angle),Math.cos(lamp.angle*(1-lamp.penumbra)))
        if(!beam)continue
      }
      toward.applyQuaternion(inverse)
      const glass=open?1:1-.56*MathUtils.smoothstep(toward.y,.38,.91)-.28*Math.max(0,toward.z)
      const cutoff=1-(d2/range2)**2
      const irradiance=lamp.intensity*cutoff*cutoff*beam*glass/Math.max(1,d2)
      // Compress a close headlight without turning the whole dash white.
      const energy=irradiance/(1+.66*irradiance)
      const {r,g,b}=lamp.color
      spill.r+=energy*r;spill.g+=energy*g;spill.b+=energy*b
      direction.addScaledVector(toward,energy)
      state.flux+=energy
      if(fixture){
        fixtureAxis.addScaledVector(toward,energy)
        fixtureTint.r+=energy*r;fixtureTint.g+=energy*g;fixtureTint.b+=energy*b
        state.fixtures+=energy
      }
    }
    if(state.fixtures>0){
      fixtureAxis.normalize()
      fixtureTint.multiplyScalar(1/state.fixtures)
    }
    if(state.flux>0){
      // Smoothly bound the sum when adjacent emitters overlap. Leave the
      // vector unnormalised so opposite windows cancel direction, not light.
      const scale=1/(1+state.flux)
      state.flux*=scale;spill.multiplyScalar(scale);direction.multiplyScalar(scale)
    }
    return state
  }
}
