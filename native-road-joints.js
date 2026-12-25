import {attribute,float,fwidth,mix,mx_contrast,mx_ramplr,mx_ramptb,mx_transform_uv,sampler,step,texture,uniform,uv,vec2,wgslFn} from 'three/tsl'
import {pavementMicroShader} from './pavement-microtexture.js'

const pavementChips=[false,true].map(wet=>wgslFn(pavementMicroShader(wet,true)))

// Exact projected coverage across a compacted strip. Filtering the two
// edges independently lets the bright stone lip vanish into a single pixel.
function coverage(distance,radius,pixel){
  return radius.sub(distance).div(pixel).add(.5).clamp(0,radius.mul(2).div(pixel).min(1))
}

// Reuse the road's existing material inputs so rubber, repairs, grid paint
// and standing water all composite over the same seal in their usual order.
export function applyNativeRoadJoints(joints,{color,grainTone,deposit,wheelPath,wet,surfaceUV,historyRow,edgeDust,age}){
  const {span,detail,gain,micro,oval}=joints
  const quality=uniform(gain.value).onRenderUpdate(()=>gain.value)
  let response
  if(micro){
    const field=texture(micro.tile)
    const exposure=wet?attribute('pavementGradient','vec4').z:float(0)
    const asphalt=oval?attribute('pavingSeals','float').smoothstep(-.06,.06)
      .mul(uv().x.mul(span).smoothstep(10.35,10.43).oneMinus()).oneMinus():float(1)
    response=pavementChips[Number(wet)](vec2(uv().x,historyRow),surfaceUV.x.sub(uv().x),
      wheelPath,edgeDust,age,deposit,exposure,asphalt,quality,uniform(micro.transform),uniform(micro.origin),field,sampler(field)).toVar()
    if(oval)return {color:color.mul(response.x.add(1)),adjustment:response.y,height:response.z}
  }
  const seals=attribute('pavingSeals','vec4')
  const metre=mx_transform_uv(span,seals.xz.mul(-span),uv().xx)
  const first=step(metre.x.abs(),metre.y.abs())
  const delta=mix(metre.y,metre.x,first)
  const pixel=fwidth(delta).max(.0005)
  const distance=delta.abs()
  const life=mix(seals.w,seals.y,first)

  // MaterialX ramps grade polished bitumen against the exposed aggregate.
  // The second ramp removes gloss where passing tyres have abraded the seal.
  // Both channels come from the road shader, with no procedural noise loop.
  const grain=mx_contrast(grainTone.add(.5),6.25,.5).saturate()
  const grading=vec2(grain,deposit)
  const polished=mx_ramplr(1,.58,grading)
  const wear=mx_ramptb(1,.29,grading).sub(wheelPath.y.mul(.13)).saturate()
  const weight=life.smoothstep(.14,.61).mul(quality).mul(wear).mul(pixel.smoothstep(.09,.37).oneMinus())
  let radius=life.mul(.025).add(.014)
  if(detail===2)radius=radius.add(grain.sub(.5).mul(.014))
  const fill=coverage(distance,radius,pixel)
  const gloss=fill.mul(weight).mul(polished)
  let shade=gloss.mul(.37).oneMinus()
  let adjustment=gloss.mul(wet?-.061:-.192)
  if(detail===2){
    const lip=coverage(distance,radius.add(.013),pixel).sub(fill).max(0).mul(weight).mul(grain)
    shade=shade.add(lip.mul(.21))
    adjustment=adjustment.add(lip.mul(.046))
  }
  if(response){
    shade=shade.mul(response.x.add(1))
    adjustment=adjustment.add(response.y)
  }
  return {color:color.mul(shade),adjustment,height:response?.z}
}
