import {
  cameraViewMatrix, diffuseColor, faceDirection, float, materialClearcoat, materialClearcoatNormal, materialClearcoatRoughness,
  materialColor, materialMetalness, materialRoughness, mix, normalLocal, positionGeometry,
  modelNormalMatrix, positionViewDirection, specularColor, uniform, vec3, vec4, wgsl, wgslFn,
  clearcoat,roughness,transformedNormalView,transformedClearcoatNormalView
} from 'three/tsl'
import {
  binderIOR,interfaceF0,wetF0,runoffSmoothing,peelWetFill,
  filmReturnWGSL,micaReturnWGSL,wetGrainShare,wetGrainRoughness,grainF0Loss,hemisphereTail
} from './paint-optics.js'
import {paintWGSL,depositWGSL} from './paint-surface.js'

// carPaint returns [film, studio, projected footprint, local moisture]. The
// droplet and film paths share the same derivatives and spray interpolation.
export const nativePaintFilm=Symbol('nativePaintFilm')
const incidentFilm=Symbol('incidentFilm')
export function nativeVarnishEntry(material,moisture,ratio){
  material[incidentFilm]={head:mix(.04,wetF0,moisture),ratio}
}

// This tier belongs to painted panels only. Glass, wheels, carbon and simple
// opponent materials keep their existing shaders across all quality settings.
export function nativePaintTier(source,quality){
  if(!source.vehicleFinish?.coating||!source.isMeshPhysicalMaterial||!(source.clearcoat>0))return 0
  return quality>=2?2:quality>.8?1:0
}

// Reuse the local-space grain and projected footprint from native-car. The
// derivatives are evaluated once, before any non-uniform material branches.
function surfacePass(fine){
  // At reduced quality keep the larger streaks and use mean coverage for
  // grit and rubber. A 6.8 mm footprint clears both fine noise bands.
  return wgslFn(`fn paintTrace(p:vec3f,axis:vec3f,surface:vec2f,studio:f32,size:vec4f,earth:vec4f,dust:vec4f,rubber:vec4f)->mat4x4f{
    let span=${fine?'surface.x':'max(.0068,surface.x)'};
    let moisture=surface.y;
    let runoff=${fine?'paintRunoff(p,axis,span,moisture,studio)':'vec4f(0.)'};
    let film=paintSediment(p,span,size,earth,dust,rubber,studio,runoff.w);
    let scratch=${fine?'paintHairlines(p,span)':'vec4f(0.)'};
    let peel=${fine?'paintPeel(p,span)':'vec4f(0.)'};
    return mat4x4f(film,scratch,runoff,peel);
  }`,[wgsl(fine?paintWGSL:depositWGSL)])
}
const depositPass=surfacePass(false),detailedPass=surfacePass(true)
const deposits=new WeakMap()

function applyPaintSurface(material,tier,look,axis,moisture,normal,coat,coatRough,rough,covered,polished){
  const data=material.vehicleFinish?.wet?.deposits
  if(!look||!data)return
  const pass=tier===2?detailedPass:depositPass
  let inputs=deposits.get(data)
  if(!inputs){
    inputs=[uniform(data.size),uniform(data.earth),uniform(data.dust),uniform(data.rubber)]
    deposits.set(data,inputs)
  }
  const result=pass(positionGeometry,axis,look.zw,look.y,...inputs)
  const sediment=result[0],amount=sediment.a
  material.roughnessNode=mix(rough,moisture.mul(-.37).add(.74),amount)
  material.clearcoatNode=coat.mul(amount.mul(moisture.mul(wetGrainShare).oneMinus()).oneMinus())
  const granular=mix(coatRough.max(.0525),coatRough.max(wetGrainRoughness),amount.mul(moisture))
  material.clearcoatRoughnessNode=granular
  // Blend dielectric reflectance after the standard metalness split, so a
  // dark rubber particle does not inherit a metallic base or the mica return.
  const setup=material.setupVariants
  material.setupVariants=function(builder){
    setup.call(this,builder)
    const pigment=sediment.rgb.mul(moisture.mul(.33).oneMinus())
    diffuseColor.assign(vec4(mix(diffuseColor.rgb,pigment,amount),diffuseColor.a))
    const dielectric=moisture.mul(-grainF0Loss).add(.04)
    specularColor.assign(mix(specularColor,vec3(dielectric),amount))
  }
  if(tier!==2)return
  const marks=result[1].mul(covered.mul(moisture.mul(.86).oneMinus()).mul(amount.oneMinus()))
  const runoff=result[2].mul(covered)
  // Feed the unresolvable part of the peel into GGX. Wetting and grit
  // reduce the visible slopes, so their variance falls quadratically.
  const relief=covered.mul(polished).mul(moisture.mul(peelWetFill).oneMinus()).mul(amount.oneMinus())
  const peel=result[3]
  const slope=marks.xyz.add(runoff.xyz).add(peel.xyz.mul(relief))
  const delta=cameraViewMatrix.mul(vec4(modelNormalMatrix.mul(slope),0)).xyz.mul(faceDirection)
  material.clearcoatNormalNode=normal.add(delta).sub(normal.mul(normal.dot(delta))).normalize()
  const alpha=granular.mul(granular)
  const filtered=alpha.mul(alpha).add(peel.w.mul(relief).mul(relief)).sqrt().sqrt().min(1)
  const smoothed=filtered.sub(filtered.sub(.0525).max(0).mul(runoff.w).mul(runoffSmoothing))
  material.clearcoatRoughnessNode=mix(smoothed,smoothed.max(.34),marks.w)
}

function schlick(cosine,f0){
  const g=cosine.oneMinus(),g2=g.mul(g)
  return g2.mul(g2).mul(g).mul(1-f0).add(f0)
}

// Shared by all quality tiers, including the simple grid-car material.
// The property nodes hold the final clearcoat and slope after abrasion,
// moisture and deposits. Leave the top interface entirely to Three.
export function nativeVarnish(material){
  if(!material.isMeshPhysicalNodeMaterial||!material.useClearcoat)return
  const setup=material.setupLightingModel
  material.setupLightingModel=function(builder){
    const model=setup.call(this,builder),direct=model.direct,indirect=model.indirect
    const film=material[incidentFilm]
    const head=film?.head??float(.04),tail=head.oneMinus()
    const strength=film?clearcoat.div(film.ratio):clearcoat
    function admitted(direction){
      const cosine=transformedClearcoatNormalView.dot(direction).saturate()
      const g=cosine.oneMinus(),g2=g.mul(g)
      return strength.mul(head.add(tail.mul(g2).mul(g2).mul(g))).oneMinus().saturate()
    }
    model.direct=function(state,stack,builder){
      const base={directDiffuse:vec3(0).toVar(),directSpecular:vec3(0).toVar()}
      direct.call(this,{...state,reflectedLight:base},stack,builder)
      const through=admitted(state.lightDirection)
      state.reflectedLight.directDiffuse.addAssign(base.directDiffuse.mul(through))
      state.reflectedLight.directSpecular.addAssign(base.directSpecular.mul(through))
    }
    model.indirect=function(context,stack,builder){
      indirect.call(this,context,stack,builder)
      const ray=positionViewDirection.negate().reflect(transformedNormalView)
      const mean=strength.mul(head.add(tail.mul(hemisphereTail))).oneMinus()
      context.reflectedLight.indirectDiffuse.mulAssign(mean)
      context.reflectedLight.indirectSpecular.mulAssign(mix(admitted(ray),mean,roughness.mul(roughness)))
    }
    return model
  }
}

function refractedCosine(cosine,index){
  // Snell's law for a ray entering a denser material from air. Both media
  // use indices above 1, so even a grazing ray has a finite optical path.
  return cosine.mul(cosine).oneMinus().mul(-1/(index*index)).add(1).sqrt()
}

// The reduced tier uses Schlick with the same two-interface normal return.
// Full quality shares its optical kernels with WebGL and can skip the
// trigonometric work on stripped or non-metallic surfaces.
const wetReturn=wgslFn(filmReturnWGSL),pearlReflectance=wgslFn(micaReturnWGSL)

// Called after the native car, damage and reflection providers have finished
// composing their nodes. Three still lights the air/varnish interface itself.
// This adds the return from the embedded mica layer and the longer path through
// the coloured binder. Do not replace the probe, water normals or HDR output.
export function applyNativePaintNodes(material,tier){
  if(!tier||!material?.isMeshPhysicalNodeMaterial)return material
  const coat=material.clearcoatNode??materialClearcoat
  const normal=material.clearcoatNormalNode??materialClearcoatNormal
  const coatRough=material.clearcoatRoughnessNode??materialClearcoatRoughness
  const metal=(material.metalnessNode??materialMetalness).saturate()
  const rough=(material.roughnessNode??materialRoughness).saturate()
  const swatch=materialColor.rgb.saturate()
  const pigment=(material.colorNode??materialColor.rgb).rgb

  // Use the factory strength for thinner solid lacquer. Panel damage caps
  // the water-only coat at .62, which must not restore the pigment or pearl.
  const look=material[nativePaintFilm]
  let intact=coat.smoothstep(.63,.97)
  if(material.clearcoat<.97){
    const limit=materialClearcoat.mul(.63).max(look?look.x.mul(.62):0)
    intact=coat.smoothstep(limit,materialClearcoat.mul(.97).max(limit.add(.015)))
  }
  const covered=intact.mul(rough.smoothstep(.34,.66).oneMinus())
  const polished=coatRough.smoothstep(.17,.43).oneMinus()
  const cosine=normal.dot(positionViewDirection).abs().saturate()
  const inside=refractedCosine(cosine,binderIOR)
  const dry=schlick(cosine,.04)
  const axis=normalLocal.normalize().mul(faceDirection)
  const moisture=look?.w
  const wet=look?moisture.mul(covered):null
  const reflection=!wet?dry:tier===2?wetReturn(cosine,inside,dry,wet):mix(dry,schlick(cosine,wetF0),wet)
  const through=reflection.oneMinus()
  if(wet){
    // The base BRDF assumes an air/varnish boundary. Scale its existing lobe
    // by the effective Fresnel ratio instead of adding another specular light.
    const ratio=reflection.div(dry)
    material.clearcoatNode=coat.mul(ratio)
    nativeVarnishEntry(material,wet,ratio)
  }
  const path=float(1).div(inside).sub(1)
  const density=covered.mul(path)
  const absorption=swatch.mul(.44).add(.56).pow(vec3(density))
  // A dark binder absorbs the mica return on both passes. Saturated paints
  // keep some colour travel, with a stronger response from light silver.
  const bright=swatch.r.max(swatch.g).max(swatch.b)
  const neutral=swatch.r.min(swatch.g).min(swatch.b)
  const retention=bright.smoothstep(.006,.46).mul(.46).add(neutral.smoothstep(.33,.82).mul(.23)).add(.31)
  const fraction=covered.mul(polished).mul(metal.smoothstep(.08,.53)).mul(through).mul(retention)
  const reflected=schlick(inside,interfaceF0).mul(fraction)
  const filmReturn=wet?reflected.mul(wet.mul(.21).oneMinus()):reflected
  const pearl=tier===2&&!material.useIridescence
    ?pearlReflectance(cosine,swatch,materialMetalness,rough,filmReturn):vec3(filmReturn)

  // Pigment absorption precedes the metalness split. The dielectric part
  // of F0 stays neutral. Mica then intercepts both underlying components.
  material.colorNode=pigment.mul(absorption)

  // r170 computes F0 in setupSpecular(), without reading specularColorNode.
  // Extend that stage so direct sunlight and both IBL paths use the same F0.
  const setup=material.setupSpecular
  material.setupSpecular=function(builder){
    setup.call(this,builder)
    specularColor.assign(specularColor.mul(pearl.oneMinus()).add(pearl).saturate())
    diffuseColor.assign(vec4(diffuseColor.rgb.mul(pearl.oneMinus()),diffuseColor.a))
  }
  applyPaintSurface(material,tier,look,axis,moisture,normal,material.clearcoatNode??coat,coatRough,rough,covered,polished)
  return material
}
