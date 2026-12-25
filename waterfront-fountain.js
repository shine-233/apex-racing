import {Vector2} from 'three'
import {flightSteps,landingRadii} from './waterfront-wind.js'

// The renderer supplies TSL lazily. Keep the WebGL bundle free of imports
// from the native renderer. Copy the short history only on actual draws.
function driftTable(tsl,data){
  const vectors=Array.from({length:data.length/2},()=>new Vector2())
  const node=tsl.uniformArray(vectors,'vec2')
  const sync=()=>{
    for(let i=0;i<vectors.length;i++)vectors[i].fromArray(data,2*i)
  }
  sync()
  return {node,sync}
}

export function nativeFountainSpray({source,renderer,tsl},clock,history){
  const {attribute,positionGeometry,uniform,vec3,float,int,mix}=tsl
  const material=renderer.library.fromMaterial(source)
  const time=uniform(0).onObjectUpdate(()=>clock.value)
  const flow=attribute('fountainFlow','vec3'),spread=attribute('fountainSpread','vec2')
  const age=flow.z.add(time.mul(4.905).div(flow.x)).fract().mul(flow.x).div(4.905)
  const pulse=time.sub(age).mul(1.31).sub(flow.y).sin().mul(.27).add(.72)
  const height=age.mul(flow.x.sub(age.mul(4.905))).mul(pulse)
  const {node,sync}=driftTable(tsl,history)
  const phase=age.mul(2).min(flightSteps),index=int(phase.min(flightSteps-1))
  const velocity=mix(node.element(index),node.element(index.add(int(1))),phase.sub(float(index)))
  const offset=spread.add(velocity.mul(age).mul(.11)).mul(age)
  material.positionNode=positionGeometry.add(vec3(offset.x,height,offset.y))
  material.onBeforeRender=sync
  return material
}

export function nativeFountainPool({source,renderer,tsl},clock,landings){
  const {positionGeometry,uniform,vec2,mix,vec3}=tsl
  const material=renderer.library.fromMaterial(source)
  const time=uniform(0).onObjectUpdate(()=>clock.value)
  const site=vec2(positionGeometry.x,positionGeometry.y.negate())
  const {node,sync}=driftTable(tsl,landings)
  let gap
  for(let i=0;i<landingRadii.length;i++){
    const local=site.sub(node.element(tsl.int(i))),range=local.length()
    const coverage=local.x.div(range.max(.1)).smoothstep(i<2?-1:-.74,i<2?-.973:-.52)
    const ring=range.sub(landingRadii[i]).abs().add(coverage.oneMinus().mul(7))
    gap=gap?gap.min(ring):ring
  }
  const ripple=site.dot(vec2(5.7,3.9)).add(time.mul(3.1)).sin()
    .mul(site.dot(vec2(-7.2,2.1)).sub(time.mul(4.6)).cos())
  const wave=gap.mul(5.7).sub(time.mul(4.36)).add(ripple.mul(.47)).sin()
  const detail=tsl.fwidth(gap).smoothstep(.18,1.4).oneMinus()
  const foam=gap.add(ripple.mul(.21)).smoothstep(.24,2.14).oneMinus().mul(wave.mul(detail).mul(.13).add(.44))
  const base=uniform(source.color).mul(wave.mul(.13).add(ripple.mul(.12)).mul(detail).add(1))
  material.colorNode=mix(base,vec3(.67,.78,.79),foam).mul(site.length().smoothstep(34,37.5).mul(-.53).add(1))
  material.onBeforeRender=sync
  return material
}
