import {
  Fn,attribute,diffuseColor,faceDirection,float,materialClearcoat,materialClearcoatNormal,materialClearcoatRoughness,materialReference,
  materialColor,materialMetalness,materialNormal,materialOpacity,materialRoughness,
  mix,modelNormalMatrix,normalLocal,output,positionGeometry,positionViewDirection,
  cameraViewMatrix,positionWorld,sampler,specularColor,uniform,uv,varying,vec2,vec3,vec4,wgsl,wgslFn
} from 'three/tsl'
import {damageState} from './crumple.js'
import {applyDamage,VehicleTable} from './native-damage.js'
import {applyNativeWheel} from './native-wheel.js'
import {lampShader} from './body-lamp-optics.js'
import {nativePaintFilm,nativeVarnish,nativeVarnishEntry} from './native-paint-nodes.js'
import {flakeSpread,beadVariance,wetF0} from './paint-optics.js'
import {glassF0,glassIOR,glassWGSL} from './paint-glass.js'
import {tunnelLights} from './cockpit-webgpu.js'

// Wings may share paint with the shell without its baked occlusion channel.
function optional(name,type){
  return Fn(builder=>builder.geometry.hasAttribute(name)?attribute(name,type):type==='float'?float(0):vec2(0),type)()
}

const paintFinishTables=new WeakMap(),glassFinishTables=new WeakMap()
export function finishData(wet,glass){
  // Wings and fallback materials may share a vehicle's wet state. Reuse the
  // packed node while Three maintains the upload revision on each binding.
  const cache=glass?glassFinishTables:paintFinishTables
  let table=cache.get(wet)
  if(table)return table
  // Five rows for the film, six for blade vectors and sixteen packed traces.
  table=new VehicleTable('finishEntry',glass?27:5,data=>{
    data[0]=wet.value
    data[1]=glass?wet.mist.value:wet.studio.value
    data.set(wet.spray.value,2)
    data[4]=wet.crossflow.value[0]
    data[5]=-wet.flow.value[0]
    data[6]=wet.flow.value[1]
    for(let i=0;i<9;i++)data[8+i+Math.floor(i/3)]=wet.slide.value[i]
    if(!glass)return
    data.set(wet.pivots.value,20)
    data.set(wet.arc.value,24)
    data.set(wet.bounds.value,28)
    data.set(wet.tip.value,32)
    data.set(wet.rearHinge.value,34)
    data.set(wet.rearArc.value,36)
    data.set(wet.rearBounds.value,40)
    data.set(wet.trace.value,44)
  })
  cache.set(wet,table)
  return table
}

const finishNoise=wgsl(`fn carGrain(point:vec3f)->vec3f{
  var cell=fract(point*vec3f(.1031,.103,.0973));
  cell+=vec3f(dot(cell,cell.yxz+33.33));
  return fract((cell.xxy+cell.yxx)*cell.zyx)-.5;
}
fn carFootprint(dx:vec3f,dy:vec3f)->f32{
  let xx=dot(dx,dx);
  let yy=dot(dy,dy);
  return sqrt(.5*(xx+yy+length(vec2f(xx-yy,2.*dot(dx,dy)))));
}
fn carWaves(point:vec3f,span:f32,amp:f32)->vec4f{
  let phase=point+point.yzx*.57-point.zxy*.31;
  let broad=.62*(1.-smoothstep(1.,3.1,span));
  let detail=.38*(1.-smoothstep(.84,1.57,span));
  let variance=.5*amp*amp*max(0.,.62*.62+.38*.38-broad*broad-detail*detail);
  var waves=sin(phase+sin(phase.yzx*.47))*broad;
  if(detail>0.){waves+=sin(phase.zxy*1.71+phase*.25)*detail;}
  return vec4f(waves*amp,variance);
}
fn carBead(uv:vec2f,edge:f32,salt:f32,wet:f32)->vec2f{
  let seed=carGrain(vec3f(floor(uv),salt));
  let center=fract(uv)-.5;
  let delta=center-seed.xy*.43;
  let radius=.17+seed.z*.17;
  if(dot(delta,delta)>=(radius+edge)*(radius+edge)){return vec2f(0.);}
  let retention=fract(dot(seed,vec3f(3.1,5.6,2.3)))*.86;
  let coverage=(1.-smoothstep(radius-edge,radius+edge,length(delta)))*smoothstep(retention,retention+.14,wet);
  return delta*(coverage*.21/radius)*smoothstep(0.,edge,.5-max(abs(center.x),abs(center.y)));
}
fn carTrail(uv:vec2f,slide:vec3f,edge:f32,salt:f32)->vec2f{
  if(slide.z==0.){return vec2f(0.);}
  let seed=carGrain(vec3f(floor(uv),salt));
  let center=fract(uv)-.5;
  let delta=center-seed.xy*.36;
  let along=dot(delta,slide.xy);
  if(abs(along)>=.31||seed.x<=-.04){return vec2f(0.);}
  let tail=1.-smoothstep(-.21,.03,along);
  let ellipse=delta-slide.xy*along*slide.z;
  let radius=(.083+seed.z*.045)*(1.-tail*.39);
  let coverage=(1.-smoothstep(radius-edge,radius+edge,length(ellipse)))*(1.-smoothstep(.22,.31,abs(along)));
  return ellipse*(coverage*.14/radius)*smoothstep(-.04,.19,seed.x)*smoothstep(0.,edge,.5-max(abs(center.x),abs(center.y)));
}
fn carWetPlane(p:vec2f,flow:vec2f,slide:vec3f,span:f32,wash:f32,wet:f32,salts:vec3f)->vec2f{
  let edge=clamp(span*60.,.016,.24);
  var slope=carBead(p*93.,edge,salts.x,wet);
  if(wash>.005&&span<.0021){slope+=carBead(p*166.,edge*1.35,salts.y,wet)*wash*(1.-smoothstep(.0007,.0021,span));}
  if(span<.0028){slope+=carTrail(p*51.-flow,slide,edge*.55,salts.z)*wet*(1.-smoothstep(.0012,.0028,span));}
  return slope;
}
fn carWater(p:vec3f,n:vec3f,span:f32,wet:f32,wash:f32,residue:f32)->vec4f{
  let film=residue*smoothstep(-.6,.23,n.y);
  if(film<=0.){return vec4f(0.);}
  let detail=1.-smoothstep(.0008,.004,span);
  var slope=vec3f(0.);
  if(detail>0.){
    var weight=smoothstep(vec3f(.38),vec3f(.92),abs(n));
    weight=weight/max(.001,dot(weight,vec3f(1.)));
    let flow=finishEntry(1).xyz;
    if(weight.x>0.){
      let zy=carWetPlane(p.zy,flow.zy,finishEntry(2).xyz,span,wash,wet,vec3f(19.,53.,71.));
      slope+=vec3f(0.,zy.yx)*weight.x;
    }
    if(weight.y>0.){
      let xz=carWetPlane(p.xz,flow.xz,finishEntry(3).xyz,span,wash,wet,vec3f(37.,59.,94.));
      slope+=vec3f(xz.x,0.,xz.y)*weight.y;
    }
    if(weight.z>0.){slope+=vec3f(carWetPlane(p.xy,flow.xy,finishEntry(4).xyz,span,wash,wet,vec3f(43.,67.,87.)),0.)*weight.z;}
    slope*=film*detail;
  }
  let footprint=min(span*520.,1.);
  let variance=min(.0016,dot(slope,slope)*.077)*footprint*footprint;
  let unresolved=1.-detail*detail+wash*wash*smoothstep(.0007,.0021,span);
  return vec4f(slope,variance+${beadVariance}*wet*film*film*unresolved);
}
fn carWash(p:vec3f,look:vec4f)->f32{
  return mix(look.z,look.w,smoothstep(-.54,.54,p.x))*(1.-smoothstep(-.22,.72,p.z));
}
fn carFiltered(rough:f32,variance:f32)->f32{
  return min(1.,sqrt(sqrt(rough*rough*rough*rough+variance)));
}
`)

const lacquer=`fn carPaint(p:vec3f,n:vec3f,color:vec3f,rough:f32,metal:f32,coat:f32,facing:f32)->mat4x4f{
  let look=finishEntry(0);
  let span=carFootprint(dpdx(p),dpdy(p));
  let coverage=1.-smoothstep(.0012,.0065,span);
  let grazing=1.-saturate(facing);
  let flop=mix(1.,coverage,look.y)*metal*grazing;
  var base=color*(1.-flop*(.4-.16*color));
  var roughness=rough;
  var metalness=metal;
  if(look.y>0.){
    let pearl=smoothstep(.34,.86,min(base.r,min(base.g,base.b)));
    roughness+=.057+.065*pearl;
    base*=1.-.156*pearl;
  }else{roughness=min(1.,roughness+${flakeSpread}*flop*grazing);}
  let grain=1.-smoothstep(.00024,.00105,span);
  var sparkle=vec3f(0.);
  if(grain>0.){
    let lattice=reflect(p*720.,normalize(vec3f(2.,3.,4.)));
    sparkle=(carFlake(lattice,0.)+carFlake(lattice+.5,137.))*grain;
    let flake=sparkle.z*.045;
    let alpha=roughness*roughness;
    roughness=clamp(sqrt(sqrt(max(0.,alpha*alpha-.00018*grain*grain)))-flake,.11,.97);
    metalness=saturate(metalness+flake*1.3);
  }
  var wash=0.;
  var moisture=0.;
  if(look.x>0.){
    wash=carWash(p,look);
    moisture=saturate(mix(look.x,1.,wash))*smoothstep(-.6,.23,n.y);
  }
  var slope=vec4f(0.);
  if(coverage>0.){
    var phase=p*482.;
    var amp=.0047*coverage;
    if(look.y>0.){
      phase+=1.33*sin(phase.yzx*.51+phase.zxy*.29)+.67*sin(phase.zxy*.83-phase*.43);
      amp*=.79-.53*smoothstep(.0009,.0032,span);
    }
    slope=carWaves(phase,span*482.,amp);
  }
  if(moisture>0.){slope+=carWater(p,n,span,look.x,wash,1.);}
  let clearRough=carFiltered(mix(coat,1.,.059*look.y),slope.w);
  return mat4x4f(vec4f(base,roughness),vec4f(sparkle*.068,metalness),vec4f(slope.xyz,clearRough),vec4f(look.xy,span,moisture));
}
fn carFlake(p:vec3f,salt:f32)->vec3f{
  let offset=fract(p)-.5;
  return carGrain(floor(p)+salt)*(1.-smoothstep(.04,.25,dot(offset,offset)));
}`

const paneBody=`fn carPane(p:vec3f,n:vec3f,color:vec3f,rough:f32,metal:f32,opacity:f32,axis:vec3f,view:vec3f,normalMatrix:mat3x3f,camera:mat4x4f,side:f32,blade:vec2f,border:f32)->mat4x4f{
  let look=finishEntry(0);
  let dx=dpdx(p);
  let dy=dpdy(p);
  let span=carFootprint(dx,dy);
  let coverage=1.-smoothstep(.006,.038,span);
  var slope=vec4f(0.);
  var mist=0.;
  var paneWet=0.;
  var base=color;
  var roughness=rough;
  if(coverage>0.){
    slope=carWaves(p*vec3f(29.,63.,36.),span*63.,.0017*coverage);
    roughness+=slope.z*(.006/.0017);
  }
  if(look.x>0.){
    var film=vec2f(1.,0.);
    if(span<.018){
      let swept=carWiped(blade,clamp(span*1.6,.004,.025));
      film=mix(swept,film,smoothstep(.006,.018,span));
    }
    let wash=carWash(p,look);
    slope+=carWater(p,n,span,look.x,wash,film.x);
    mist=film.x*smoothstep(.0006,.0035,span)*(.28*look.y+.72*wash)+.26*film.y;
    paneWet=film.x*look.x*(.11+.23*abs(n.y)+.18*look.y+.31*wash);
    roughness+=.071*mist;
    base+=vec3f(.003,.004,.005)*film.y;
  }
  if(slope.w>0.){roughness=carFiltered(roughness,slope.w);}
  // The outer surface bends both the reflected and the transmitted ray.
  // Keep this normal unsigned here: Three applies the face sign when lighting.
  var paneNormal=axis;
  if(coverage>0.){
    let offset=(camera*vec4f(normalMatrix*slope.xyz,0.)).xyz*side;
    paneNormal=normalize(axis+offset-axis*dot(offset,axis));
  }
  let cosine=saturate(dot(paneNormal,view)*side);
`

// Opaque canopy inserts and transparent road glass use different optical
// paths. Opaque surfaces need neither the slab nor the ceramic border.
const solidPane=`
  let path=inverseSqrt(1.-(1.-cosine*cosine)*${1/(glassIOR*glassIOR)});
  base*=exp((1.-path)*vec3f(.93,.38,.16));
  return mat4x4f(vec4f(base,roughness),vec4f(paneNormal,metal),vec4f(0.),look);
}`
const clearPane=`
  let optics=carLaminate(cosine,opacity,mist,paneWet,n,p);
  base*=exp((1.-optics.w)*vec3f(.93,.38,.16))*(.22+.48*mist)*optics.z;
  var alpha=optics.x;
  let aa=clamp(fwidth(border)*.54,.012,.24);
  if(border>.43){
    let fired=smoothstep(.67-aa,.69+aa,border);
    let fade=smoothstep(.43,.68,border);
    var dots=.39*fade;
    if(fired<1.&&span<.0038){
      let scale=vec2f(152.,182.);
      var cell=p.xz*scale;
      cell.x+=fract(floor(cell.y)*.5);
      let radius=.354*sqrt(fade);
      let pixel=max(.001,.5*carFootprint(vec3f(dx.xz*scale,0.),vec3f(dy.xz*scale,0.)));
      let ink=1.-smoothstep(radius-pixel,radius+pixel,length(fract(cell)-.5));
      dots=mix(ink*smoothstep(0.,.18,fade),dots,smoothstep(.0011,.0038,span));
    }
    let frit=mix(dots,1.,fired);
    let bevel=1.-smoothstep(.012,.035+aa,abs(border-.62));
    base=mix(base,vec3f(.0025,.0038,.0046),frit);
    alpha=mix(alpha,.994,frit);
    roughness+=.038*frit-.009*bevel;
  }
  return mat4x4f(vec4f(base,roughness),vec4f(paneNormal,0.),vec4f(optics.xyz,alpha),look);
}
${glassWGSL}`
const bladeCode=`
fn carBlade(p:vec2f,hinge:vec2f,arc:vec4f,bounds:vec4f,tip:f32,feather:f32)->vec2f{
  let delta=vec2f((hinge.x-p.x)*hinge.y,abs(p.y)-arc.x);
  let radius=length(delta);
  if(radius<arc.w||radius>tip||min(dot(bounds.xy,delta),dot(bounds.zw,delta))<=-.5*feather){return vec2f(0.);}
  let angle=(atan2(delta.y,delta.x)-arc.y)/arc.z;
  let edge=min(angle,1.-angle)*arc.z*radius;
  let sector=saturate(angle)*63.;
  let lower=min(i32(sector),62);
  let upper=lower+1;
  let recent=mix(finishEntry(11+lower/4)[lower%4],finishEntry(11+upper/4)[upper%4],sector-f32(lower));
  let fade=smoothstep(0.,max(.014,feather),min(radius-arc.w,tip-radius));
  return vec2f(recent*fade*smoothstep(-.5*feather,.5*feather,edge),radius);
}
fn carWiped(p:vec2f,feather:f32)->vec2f{
  let tip=finishEntry(8);
  var wiped=vec2f(0.);
  if(p.y<0.&&tip.y>0.){
    wiped=carBlade(p,tip.zw,finishEntry(9),finishEntry(10),tip.y,feather);
  }else if(p.y>finishEntry(6).x&&tip.x>0.){
    let hinge=finishEntry(5);
    wiped=carBlade(p,hinge.xy,finishEntry(6),finishEntry(7),tip.x,feather);
    if(hinge.w!=0.){
      let second=carBlade(p,hinge.zw,finishEntry(6),finishEntry(7),tip.x,feather);
      if(second.x>wiped.x){wiped=second;}
    }
  }
  let phase=wiped.y*242.+1.5*sin(wiped.y*83.);
  let line=smoothstep(.54,.98,sin(phase));
  return vec2f(1.-.96*wiped.x,wiped.x*wiped.x*line*(1.-smoothstep(.004,.014,feather)));
}`

function tilted(axis,slope){
  const offset=cameraViewMatrix.mul(vec4(modelNormalMatrix.mul(slope),0)).xyz.mul(faceDirection)
  return axis.add(offset).sub(axis.mul(axis.dot(offset))).normalize()
}

const laminate=paneBody+clearPane+bladeCode,insert=paneBody+solidPane+bladeCode
const paneOpacity=Fn(builder=>{
  if(!builder.material.vertexColors||!builder.geometry.hasAttribute('color'))return materialOpacity
  const edge=attribute('color','vec3').g.smoothstep(.11,.92)
  return materialOpacity.oneMinus().mul(mix(.17,1,edge)).oneMinus()
},'float')()
// A wing, moving flap, replacement panel and its warm-up clone can all share
// an optical layer. Cache the complete immutable node graph, including the
// droplet function and normals, with the packed table that owns its lifetime.
const finishGraphs=new WeakMap()
function finishGraph(wet,coating,transparent){
  const table=finishData(wet,!coating)
  const code=coating?lacquer:transparent?laminate:insert
  const prior=finishGraphs.get(table)
  if(prior?.code===code)return prior
  const shader=wgslFn(code,[table,finishNoise])
  const facing=materialNormal.dot(positionViewDirection).mul(faceDirection)
  const args=[positionGeometry,normalLocal.normalize().mul(faceDirection),materialColor.rgb,materialRoughness,materialMetalness]
  const result=coating?shader(...args,materialClearcoatRoughness,facing):
    shader(...args,transparent?paneOpacity:materialOpacity,materialNormal,positionViewDirection,modelNormalMatrix,cameraViewMatrix,faceDirection,
      optional('windshieldUV','vec2'),optional('glassBorder','float'))
  const nodes={colorNode:result[0].rgb,roughnessNode:result[0].w,metalnessNode:result[1].w,
    normalNode:coating?tilted(materialNormal,result[1].xyz):result[1].xyz}
  if(coating){
    nodes[nativePaintFilm]=result[3]
    nodes.clearcoatNormalNode=tilted(materialClearcoatNormal,result[2].xyz)
    nodes.clearcoatRoughnessNode=result[2].w
    const peak=output.r.max(output.g).max(output.b).max(1.2)
    const excess=peak.sub(1.2)
    const ratio=excess.div(excess.mul(.26).add(1)).add(1.2).div(peak)
    nodes.outputNode=vec4(output.rgb.mul(mix(1,ratio,result[3].y)),output.a)
  }
  const graph={code,nodes,optics:result[2]}
  finishGraphs.set(table,graph)
  return graph
}

function windowLighting(material,optics){
  material.opacityNode=optics.w
  const setupSpecular=material.setupSpecular
  material.setupSpecular=function(builder){
    setupSpecular.call(this,builder)
    specularColor.assign(vec3(glassF0))
  }
  const setup=material.setupLightingModel
  material.setupLightingModel=function(builder){
    const model=setup.call(this,builder),indirect=model.indirect
    model.indirect=function(context,stack,builder){
      indirect.call(this,context,stack,builder)
      // The actual alpha includes the ceramic band and damage applied after
      // the pane function. Only the unblocked area has two reflective faces.
      const alpha=diffuseColor.a
      const open=alpha.oneMinus().div(optics.x.oneMinus().max(.0001)).saturate()
      const gain=mix(1,optics.y,open).mul(optics.z).div(alpha.max(.08))
      context.reflectedLight.directSpecular.mulAssign(gain)
      context.reflectedLight.indirectSpecular.mulAssign(gain)
    }
    return model
  }
}

function finish(material,{coating,wet,sunGain}){
  if(sunGain){
    // The cabin has one directional source. Adjust it before the base
    // and clearcoat BRDFs so sky reflections and tunnel strips stay intact.
    const gain=uniform(1).onObjectUpdate(()=>sunGain.value)
    const setup=material.setupLightingModel
    material.setupLightingModel=function(builder){
      const model=setup.call(this,builder)
      const direct=model.direct
      model.direct=function(state,stack,builder){
        direct.call(this,{...state,lightColor:state.lightColor.mul(gain)},stack,builder)
      }
      return model
    }
  }
  const {nodes,optics}=finishGraph(wet,coating,material.transparent)
  Object.assign(material,nodes)
  if(!coating&&material.transparent)windowLighting(material,optics)
}

const weave=wgslFn(`fn carbonWeave(p:vec3f)->f32{
  let uv=mat2x2f(.866,-.5,.5,.866)*(p.xz+p.y*vec2f(.67,.72))*330.;
  let span=fwidth(uv);
  let fade=1.-smoothstep(.23,.85,max(span.x,span.y));
  let wrap=step(.5,fract((floor(uv.x)-floor(uv.y))*.25));
  return (sin(3.14159*fract(mix(uv.x,uv.y,wrap)))*(.56+.33*wrap)-.44)*fade;
}`)

const hexScreen=wgslFn(`fn carHex(plane:vec2f)->f32{
  let period=vec2f(1.,1.7320508);
  let first=(fract(plane/period)-.5)*period;
  let second=(fract(plane/period+.5)-.5)*period;
  let cell=abs(select(second,first,dot(first,first)<dot(second,second)));
  let radius=max(cell.x,dot(cell,vec2f(.5,.8660254)));
  let width=max(.00001,max(fwidth(plane.x),fwidth(plane.y)));
  return mix(smoothstep(.443-.49*width,.443+.49*width,radius),.213,smoothstep(.3,.81,width));
}`)

const expandedScreen=wgslFn(`fn carExpanded(p:vec3f)->f32{
  let weave=vec2f(p.x+1.26*p.y,p.x-1.26*p.y)*105.;
  let pitch=max(fwidth(weave),vec2f(.00001));
  let gaps=smoothstep(.095-.44*pitch,.095+.44*pitch,abs(fract(weave)-.5));
  return 1.-mix(gaps.x*gaps.y,.656,smoothstep(.28,1.2,max(pitch.x,pitch.y)));
}`)

// r170 keys a material by the identities of its top-level nodes. Keep
// geometry-dependent variants separate but bind car-specific dimensions
// through the current draw, including after a warm-up material is disposed.
const grilleNodes=new Map()
function shadeGrille(material,{expanded,projection}){
  const key=expanded?'expanded':projection
  let nodes=grilleNodes.get(key)
  if(!nodes){
    const wire=expanded?expandedScreen(positionGeometry):hexScreen(positionGeometry[projection].mul(materialReference('grille.scale','float')))
    nodes={colorNode:materialColor.rgb.mul(expanded?wire.mul(.962).add(.038):wire.add(.03)),
      metalnessNode:materialMetalness.mul(wire),roughnessNode:materialRoughness.add(wire.oneMinus().mul(expanded?.61:.481))}
    grilleNodes.set(key,nodes)
  }
  Object.assign(material,nodes)
}

function wheelShadow(){
  const size=materialReference('wheelWell.arch.value','vec2'),body=materialReference('wheelWell.shell.value','mat4')
  const offset=positionWorld.sub(body[3].xyz)
  const inset=size.x.sub(offset.dot(body[0].xyz).abs())
  const height=offset.dot(body[1].xyz).div(size.y)
  const recess=inset.smoothstep(-.028,.147).mul(.58).add(.18)
  const cover=height.smoothstep(.68,2.03).mul(recess).mul(inset.smoothstep(-.105,.018))
  return varying(cover)
}
const wellCover=wheelShadow()
const bodyCover=optional('bodyShade','float').mul(materialReference('bodyShadeStrength.value','float'))

// Match the lighter occlusion of glossy reflections on the outer varnish.
// Keep the material's own AO map and direct sunlight independent of this bake.
function shadeCar(material,shade,specularWeight){
  const setup=material.setupLightingModel
  material.setupLightingModel=function(builder){
    const model=setup.call(this,builder)
    const indirect=model.indirect
    model.indirect=function(context,stack,builder){
      indirect.call(this,context,stack,builder)
      context.reflectedLight.indirectDiffuse.mulAssign(shade.oneMinus())
      context.reflectedLight.indirectSpecular.mulAssign(shade.mul(specularWeight).oneMinus())
      if(this.clearcoat)this.clearcoatSpecularIndirect.mulAssign(shade.mul(.32).oneMinus())
    }
    return model
  }
}

const roadLampLens=wgslFn(lampShader(true))
const lampAxis=varying(cameraViewMatrix.mul(vec4(modelNormalMatrix.mul(normalLocal),0)).xyz)
const lampExtent=materialReference('userData.lampOptics','float')
function lampColor(base){
  // NodeMaterial reads RGB and alpha separately when a lens carries vertex
  // colours. Materialize the optical result once, including after a fracture.
  return roadLampLens(base,materialColor.r,positionGeometry.z,lampExtent,positionViewDirection,lampAxis,cameraViewMatrix[1].xyz).toVar()
}
const intactLamp=lampColor(materialColor.rgb)
const crewFinish=attribute('crewFinish','vec2')
const crewNodes={roughnessNode:crewFinish.x,metalnessNode:crewFinish.y}
const strand=weave(positionGeometry)
const carbonNodes={colorNode:materialColor.rgb.mul(strand.add(1)),roughnessNode:materialRoughness.sub(strand.mul(.133))}

// Per-car red-channel contact maps vary in content but share one sampling
// layout. Material references keep the map and lift together during batching.
const contactMap=materialReference('map','texture')
const contactSample=wgslFn(`fn contactSample(map:texture_2d<f32>,filtering:sampler,point:vec2f,rise:f32)->f32{
  let blur=clamp((rise-.012)*9.,0.,2.4);
  return textureSampleBias(map,filtering,point,blur).r*clamp(1.-rise*2.8,.14,1.13);
}`)
const contactRise=materialReference('contactLift','vec3').dot(vec3(uv().sub(.5),1)).sub(positionGeometry.z)
const contactNodes={colorNode:materialReference('color','color'),
  opacityNode:materialOpacity.mul(contactSample(contactMap,sampler(contactMap),uv(),contactRise))}

// Material accessors are bound to the current draw by Three. Share this
// immutable graph across the grid without retaining a rival's paint colour.
const rivalGrazing=materialNormal.dot(positionViewDirection).mul(faceDirection).saturate().oneMinus()
const rivalFlop=materialMetalness.mul(rivalGrazing)
const rivalColor=materialColor.rgb.mul(materialColor.rgb.mul(-.16).add(.40).mul(rivalFlop).oneMinus())
const rivalRoughness=materialRoughness.add(rivalFlop.mul(rivalGrazing).mul(flakeSpread)).min(1)
const rivalExposure=materialNormal.dot(cameraViewMatrix[1].xyz).mul(faceDirection).smoothstep(-.6,.23)
const rivalWet=materialReference('rivalVarnish.value','float').mul(rivalExposure)
const rivalG2=rivalGrazing.mul(rivalGrazing),rivalG5=rivalG2.mul(rivalG2).mul(rivalGrazing)
const rivalLoss=rivalWet.mul(.04-wetF0).mul(rivalG5.oneMinus()).div(rivalG5.mul(.96).add(.04))
const rivalRatio=rivalLoss.oneMinus(),rivalCoat=materialClearcoat.mul(rivalRatio)
const rivalFinishRough=materialClearcoatRoughness.max(.0525)
const rivalAlpha=rivalFinishRough.mul(rivalFinishRough)
const rivalGloss=rivalAlpha.mul(rivalAlpha).add(rivalWet.mul(rivalExposure).mul(beadVariance)).sqrt().sqrt()

export function createNativeCar({source,renderer}){
  const damage=damageState(source)
  const {vehicleFinish,bodyShadeStrength,wheelWell,grille,contactLift,nativeWheel,rivalVarnish}=source
  const crew=source.driverFinish,carbon=source.carbonWeave
  const lampSpan=source.userData.lampOptics
  if(!vehicleFinish&&!rivalVarnish&&!bodyShadeStrength&&!damage&&!wheelWell&&!crew&&!carbon&&!grille&&!contactLift&&!nativeWheel&&!lampSpan)return null
  const material=renderer.library.fromMaterial(source)
  // fromMaterial copies enumerable fields including listeners and GLSL hooks.
  // Keep disposal, pipeline identity and the source's onBeforeRender independent.
  delete material._listeners
  delete material.customProgramCacheKey
  delete material.onBeforeRender
  delete material.onBeforeCompile
  material.onBeforeRender=()=>{
    material.opacity=source.opacity
    if(!source.isMeshStandardMaterial)return
    material.envMapIntensity=source.envMapIntensity
    material.roughness=source.roughness
    material.metalness=source.metalness
    material.emissiveIntensity=source.emissiveIntensity
    if(nativeWheel){
      material.map=source.map
      material.bumpMap=source.bumpMap
      material.bumpScale=source.bumpScale
    }
    if(source.isMeshPhysicalMaterial){
      material.clearcoat=source.clearcoat
      material.clearcoatRoughness=source.clearcoatRoughness
    }
  }
  if(crew)Object.assign(material,crewNodes)
  if(carbon)Object.assign(material,carbonNodes)
  if(vehicleFinish)finish(material,vehicleFinish)
  if(rivalVarnish){
    material.colorNode=rivalColor
    material.roughnessNode=rivalRoughness
    material.clearcoatNode=rivalCoat
    material.clearcoatRoughnessNode=rivalGloss
    nativeVarnishEntry(material,rivalWet,rivalRatio)
  }
  if(vehicleFinish?.coating||rivalVarnish)nativeVarnish(material)
  if(bodyShadeStrength)shadeCar(material,bodyCover,.60)
  if(wheelWell)shadeCar(material,wellCover,.82)
  if(nativeWheel)applyNativeWheel(material,nativeWheel,shadeCar)
  if(grille)shadeGrille(material,grille)
  if(contactLift)Object.assign(material,contactNodes)
  if(damage)applyDamage(material,source,damage)
  if(lampSpan)material.colorNode=material.colorNode?lampColor(material.colorNode):intactLamp
  if(source.webgpuTunnelPose)material.outputNode=tunnelLights(material.outputNode??output,source.webgpuTunnelPose)
  return material
}
