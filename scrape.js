import {clamp} from './catalog.js'
import {wallClearance} from './drive.js'
import {carbonWeight} from './panel-layers.js'

export const glassThreshold=0.52

export function exposedTyre(car,body,reach,lateral){
  if(car.type!=='F'||!lateral)return null
  const wheel=body.wheels[(reach>=0?0:2)+(lateral>0?1:0)]
  const along=reach-(wheel.front?1:-1)*car.base*.5,across=lateral-wheel.offset
  const sine=Math.sin(wheel.steer),cosine=Math.cos(wheel.steer)
  return Math.abs(along*cosine+across*sine)<=wheel.radius&&Math.abs(across*cosine-along*sine)<=wheel.tyreWidth*.5+.025?wheel:null
}

export function parallelTyre(car,body,reach,lateral,front){
  if(car.type!=='F'||Math.abs(reach)>.025||Math.abs(lateral)<car.width*.49)return null
  const wheel=body.wheels[(front?0:2)+(lateral>0?1:0)]
  const extent=Math.abs(wheel.offset)+Math.abs(Math.cos(wheel.steer))*wheel.tyreWidth*.5+Math.abs(Math.sin(wheel.steer))*wheel.radius
  return extent>=Math.abs(lateral)-.035?wheel:null
}

export function glazingResponse(car){
  return car?.id===15?.42:1
}

export function glassStrain(damage,car){
  const load=clamp((damage-glassThreshold)/(0.98-glassThreshold))
  return load*load*(3-2*load)*glazingResponse(car)
}

export function lampPower(damage,side,front=false){
  const end=front?damage?.front:damage?.rear
  if(!damage?.total)return 1
  const corner=damage.corners?.[(front?0:2)+(side>0?1:0)]
  const flank=side<0?damage.left:damage.right
  if(corner===undefined&&!(end>=.25))return 1
  const impact=corner===undefined?end*.72+(flank||0)*.48:(end||0)*.55+corner*.79
  const load=clamp((impact-.46)/.53)
  return 1-.88*load*load*(3-2*load)
}

export {lampPower as brakeLens}

export function panelPulse(clock,composite,face){
  const phase=clock*(43.3+composite*10.7+face*3.47)+face*2.53
  return 0.69*Math.sin(phase)+0.31*Math.sin(phase*1.37+1.22)
}

export function suspensionStrike(wheel){
  const load=Math.sqrt(clamp(wheel.load/wheel.staticLoad,0,1.6))
  return load*clamp(Math.abs(wheel.bumpVelocity)*0.84+Math.abs(wheel.velocity)*0.51)
}

export function plankContact(sim,rival){
  const body=rival||sim
  if(sim.setup.gearbox!=='modern'||body.speed<48)return 0
  const [frontLeft,frontRight,rearLeft,rearRight]=body.wheels
  if(!rearLeft.load||!rearRight.load)return 0
  const front=(frontLeft.compression+frontRight.compression)*.5
  const rear=(rearLeft.compression+rearRight.compression)*.5
  const stroke=(front*.24+rear*.76)/sim.setup.travel
  const impulse=Math.max(0,rearLeft.velocity+rearRight.velocity)*.16
  const station=rival?rival.distance:sim.progress
  const ripple=.053*Math.sin(station*.69)+.037*Math.cos(station*1.81)
  return clamp((stroke+impulse+ripple-.935)/.16)*clamp((body.speed-48)/28)
}

export function panelComposite(car){
  if(car.id===5)return 0
  if(car.type==='F'||car.type==='P'||car.id===15)return 1
  if(car.type==='G'||car.type==='H')return 0.65
  return car.type==='C'?0.08:0.24
}

export function collisionComposite(car,forward,right,height){
  const backing=panelComposite(car)
  const weight=carbonWeight(car.id,Math.abs(right),height,-forward)
  return backing+(1-backing)*weight
}

export function scrapeContact(sim,rival){
  const body=rival||sim,{road,side}=body
  if(!side||Math.abs(side)+(sim.wallReach??Math.hypot(sim.car.length,sim.car.width)/2)+0.082<=road.width)return null
  const heading=rival?rival.heading:sim.yaw-road.yaw,sign=Math.sign(side)
  const distance=(rival?rival.distance:sim.progress)/sim.path.step
  const index=Math.floor(distance)
  const {margin,taper,station,projection}=wallClearance(sim.path,sim.car,index,distance-index,sign,heading)
  const pressure=clamp((Math.abs(side)-margin+0.082)/0.042)
  if(!pressure)return null
  const sine=Math.sin(heading),cosine=Math.cos(heading)
  const yawRate=body.yawRate??0
  const along=(rival?rival.speed:sim.speed*cosine-sim.lat*sine)-yawRate*projection
  const across=(rival?rival.sideSpeed:sim.speed*sine+sim.lat*cosine)+yawRate*station
  const slope=sign*taper,normal=Math.hypot(1,slope)
  const sliding=(along-slope*across)/normal
  const pan=clamp((projection*cosine-station*sine)/sim.car.width*1.74,-0.92,0.92)
  return {station,projection,sign,pan,sliding,pressure,slope,normal}
}
