import assert from 'node:assert/strict'
import {advanceWaterLift} from '../dynamics-contact.js'

const speed=45,dt=1/120
const tyre={load:3800,contactLength:.128,treadWidth:.285,pressureLoss:0,hydro:.38}
const step=(wheel,target=0,wear=.15,parts=1)=>{
  const state={...tyre,...wheel}
  for(let i=0;i<parts;i++)state.hydro=advanceWaterLift(state,target,speed,wear,dt/parts)
  assert.equal(state.hydroTarget,target)
  return state.hydro
}
const near=(a,b)=>assert(Math.abs(a-b)<1e-12,a+' != '+b)
const brakes=[{}, {brakeSlipSpeed:speed*.5}, {brakeLocked:true}, {handLocked:true}]
const [free,partial,locked,hand]=brakes.map(wheel=>step(wheel))
assert(0<free&&free<partial&&partial<locked&&locked<tyre.hydro)
near(locked,hand)
near(step({brakeSlipSpeed:speed*2}),locked)
near(step({rimSpeed:80,overspeed:35,slipRatio:.8}),free)
near(step({brakeSlipSpeed:speed*.5,signedSpeed:-speed}),partial)
near(step({hydro:locked}),locked*free/tyre.hydro)
assert(step({pressureLoss:.5})>free)
assert(step({},0,.8)>free)
for(const state of brakes){
  near(step(state),step(state,0,.15,16))
  const entering={...state,hydro:0}
  near(step(entering,.38),step({hydro:0},.38))
  near(step(entering,.38),step(entering,.38,.15,16))
  near(step(state,tyre.hydro),tyre.hydro)
  near(step({...state,load:0}),0)
  near(advanceWaterLift({...tyre,...state},0,1,.15,dt),0)
  near(advanceWaterLift({...tyre,...state},0,speed,.15,0),tyre.hydro)
  near(advanceWaterLift({...tyre,...state},.22,speed,.15),.22)
}
console.log('Water lift responds to brake skid and recovers after release')
