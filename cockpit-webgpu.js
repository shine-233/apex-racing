import {
  Color, DataTexture, Matrix3, MeshBasicNodeMaterial, NodeMaterial
} from 'three/webgpu'
import {
  attribute, cameraProjectionMatrix, modelViewMatrix, normalGeometry, normalView, output,
  positionGeometry, positionLocal, positionViewDirection, screenCoordinate, screenSize,
  texture, uniform, uv, varying, vec2, vec3, vec4, wgslFn
} from 'three/tsl'

const tunnel=wgslFn(`fn cabinTunnel(base:vec4f,point:vec3f,view:vec3f,normal:vec3f,model:mat4x4f,pose:vec4f)->vec4f{
  if(pose.w<=0.){return base;}
  let bounced=reflect(-view,normal);
  let across=normalize(model[0].xyz);
  let up=normalize(model[1].xyz);
  let direction=bounced*mat3x3f(across,up,cross(across,up));
  let travel=(7.07-point.y)/max(.12,direction.y);
  let hit=point+direction*travel;
  let station=pose.x-hit.x*pose.z-hit.z*pose.w;
  let span=abs(pose.y+hit.x*pose.w-hit.z*pose.z);
  let blur=clamp(.031*travel+.063,.12,.98);
  let gap=abs(fract((station-1575.)/6.)*6.-3.);
  var strip=1.-smoothstep(.185-blur,.185+blur,abs(span-4.71));
  strip*=1.-smoothstep(2.35-blur,2.35+blur,gap);
  strip*=smoothstep(1574.5,1575.5,station)*(1.-smoothstep(1814.5,1815.5,station));
  strip*=1.-smoothstep(16.,28.,travel);
  let sheen=pow(clamp(1.-abs(dot(normal,view)),0.,1.),5.);
  return vec4f(base.rgb+vec3f(1.,.907,.68)*strip*(.39+2.35*sheen)*min(1.,.25/blur),base.a);
}`)
export function tunnelLights(base,pose){
  return tunnel(base,positionLocal,positionViewDirection,normalView,modelViewMatrix,uniform(pose))
}

// The projection and clearance math uses the existing lower-left pixel
// coordinates. Convert only at the sample boundary of the linear HDR copy.
const frameInputs=`pixel:vec2f,screen:vec2f,frameOrigin:vec2f,frame:texture_2d<f32>,frameSampler:sampler,
  refracting:f32,bounds:vec4f`
const frameParams='pixel,screen,frameOrigin,frame,frameSampler,refracting,bounds'
const paneInputs=`${frameInputs},edge0:vec3f,edge1:vec3f,edge2:vec3f,edge3:vec3f,
  panel0:vec4f,panel1:vec4f,panel2:vec4f,blade0:vec4f,blade1:vec4f,width0:vec2f,width1:vec2f`
const paneParams=`${frameParams},edge0,edge1,edge2,edge3,
  panel0,panel1,panel2,blade0,blade1,width0,width1`
const paneLimits=`let edges=array(edge0,edge1,edge2,edge3);
  for(var i=0;i<4;i++){margin=min(margin,dot(edges[i],vec3f(origin,1.)));}
  let panels=array(panel0,panel1,panel2);
  for(var i=0;i<3;i++){
    let panel=panels[i];
    if(panel.z<0.){continue;}
    let outside=abs(origin-panel.xy)-panel.zw;
    margin=min(margin,max(outside.x,outside.y));
  }
  let blades=array(blade0,blade1);
  let widths=array(width0,width1);
  for(var i=0;i<2;i++){
    let width=widths[i];
    if(width.x<=0.){continue;}
    let delta=origin-blades[i].xy;
    let span=blades[i].zw;
    let outside=abs(delta-.5*span)-.5*abs(span);
    if(max(outside.x,outside.y)>max(width.x,width.y)+reach){continue;}
    let along=clamp(dot(delta,span)/max(.01,dot(span,span)),0.,1.);
    margin=min(margin,length(delta-along*span)-mix(width.x,width.y,along));
  }`
function sampleGlass(inputs,limits){
  return wgslFn(`fn cabinSample(shift:vec2f,${inputs})->vec3f{
  let origin=vec2f(pixel.x,screen.y-pixel.y);
  let clearance=min(origin-bounds.xy,bounds.zw-origin);
  var margin=min(clearance.x,clearance.y)-.5;
  let reach=length(shift)+1.;
  ${limits}
  let coord=(pixel-frameOrigin+shift*vec2f(1.,-1.)*clamp(margin/reach,0.,1.))/screen;
  return textureSampleLevel(frame,frameSampler,coord,0.).rgb;
}`)
}
const windshield={inputs:paneInputs,params:paneParams,sample:sampleGlass(paneInputs,paneLimits)}
// The visor is attached to the eye and has no blades, dash or mirror cutouts.
const visor={inputs:frameInputs,params:frameParams,sample:sampleGlass(frameInputs,'')}

function live(field){
  return uniform(field.value).onObjectUpdate(()=>field.value)
}
function liveImage(field,material){
  // No screen capture exists while dry or during a resize. A one-pixel
  // binding lets the same pipeline survive quality changes and dry spells.
  const empty=new DataTexture(new Uint8Array(4),1,1)
  empty.needsUpdate=true
  material.addEventListener('dispose',()=>empty.dispose())
  return texture(field.value??empty,vec2(0)).onObjectUpdate(()=>field.value??empty)
}
function paneArguments(fields,material,glass=windshield){
  const image=liveImage(fields.backgroundFrame,material)
  const enabled=uniform(0).onObjectUpdate(()=>fields.refraction.value?1:0)
  const args=[screenCoordinate,screenSize,uniform(fields.frameOrigin.value),image,image,enabled,uniform(fields.glassBounds.value)]
  if(glass===visor)return args
  for(const field of [fields.paneEdges,fields.cabinScreens,fields.bladeSegments,fields.bladeWidths]){
    for(const vector of field.value)args.push(uniform(vector))
  }
  return args
}

const visorSurface=wgslFn(`fn cabinVisor(local:vec3f)->vec4f{
  let ray=local/abs(local.z);
  let radius=.187*inverseSqrt(1.+.88*ray.x*ray.x+.34*ray.y*ray.y);
  return vec4f(ray*radius,1.);
}`)
const projectedAxes=wgslFn(`fn cabinAxes(eye:vec4f,model:mat4x4f)->vec4f{
  let depth=max(.01,-eye.z);
  let ray=eye.xy/depth;
  return vec4f(model[0].xy+ray*model[0].z,model[1].xy+ray*model[1].z)*(.973/depth);
}`)
function viewPoint(source){
  return source.defines.VISOR_WATER?visorSurface(positionGeometry):modelViewMatrix.mul(vec4(positionGeometry,1))
}
function sprayMaterial(material,source){
  const fields=source.uniforms,eye=viewPoint(source)
  const glass=source.defines.VISOR_WATER?visor:windshield
  material.vertexNode=cameraProjectionMatrix.mul(eye)
  const axes=source.defines.WINDSCREEN_WATER?varying(projectedAxes(eye,modelViewMatrix)):vec4(1,0,0,1)
  const film=wgslFn(`fn cabinFilm(depth:f32,local:vec2f,flow:vec2f,tint:vec3f,scale:f32,axes:vec4f,${glass.inputs})->vec4f{
    if(depth<.012){discard;}
    let surface=local-flow;
    let filament=sin(surface.x*128.+sin(surface.y*22.+surface.x*17.)*1.4);
    let ripple=sin(surface.y*68.+sin(surface.x*53.)*1.7+filament);
    let strength=depth*(.78+filament*.08+ripple*.14);
    let color=tint*vec3f(.53,.62,.71);
    if(refracting<.5){return vec4f(color,.18*strength);}
    var shift=mat2x2f(axes.xy,axes.zw)*vec2f(filament,ripple)*strength*3.1*scale;
    shift/=max(1.,length(shift)/(6.35*scale));
    let through=cabinSample(shift,${glass.params});
    return vec4f(mix(through,color,.29),.53*strength);
  }`,[glass.sample])
  material.fragmentNode=film(varying(attribute('layer','float')),varying(positionGeometry.xy),uniform(fields.flow.value),
    uniform(fields.reflectionTint.value),live(fields.pixelScale),axes,...paneArguments(fields,material,glass))
}

const dropProjection=wgslFn(`fn cabinDropProjection(eye:vec4f,model:mat4x4f,bead:vec3f,scale:f32,lift:f32,mode:f32,radius:f32,local:vec3f)->vec4f{
  let depth=max(.01,-eye.z);
  let size=bead.x*scale;
  if(mode<1.5){
    let perspective=select(clamp(.971/depth,.48,1.45),clamp(.195/depth,1.,1.55),mode>.5);
    return vec4f(normalize(vec2f(1.,bead.z)),bead.y,size*perspective);
  }
  let flow=select(vec2f(bead.z,lift),bead.yz,mode>2.5);
  let speed=length(flow);
  let axis=flow/max(.001,speed);
  let zoom=max(.001,length(model[0].xyz));
  var incline=vec2f(0.);
  if(radius>0.){incline=-local.xy/max(.001,radius+local.z-.0005);}
  let tangent=model[0].xyz*axis.x+model[1].xyz*axis.y+model[2].xyz*dot(axis,incline);
  let projected=tangent.xy+eye.xy*(tangent.z/depth);
  let span=length(projected);
  let orientation=select(vec2f(1.,0.),projected.yx/max(.0001,span),span>.0001);
  var stretch=mix(1.,max(1.,bead.y*clamp(span/zoom,.45,1.45)),smoothstep(0.,.16,speed));
  if(mode>2.5){stretch=1.+min(.56,speed*span*.62/zoom);}
  return vec4f(orientation,stretch,size*clamp(.973*zoom/depth,.48,1.45));
}`)
const lensAxes=wgslFn(`fn cabinLensAxes(eye:vec4f,model:mat4x4f,local:vec3f,radius:f32,lens:vec4f)->vec4f{
  let depth=max(.01,-eye.z);
  let zoom=length(model[0].xyz);
  var incline=vec2f(0.);
  if(radius>0.){incline=-local.xy/max(.001,radius+local.z-.0005);}
  let across=model[0].xyz+incline.x*model[2].xyz;
  let rise=model[1].xyz+incline.y*model[2].xyz;
  let horizontal=across.xy+eye.xy*(across.z/depth);
  let vertical=rise.xy+eye.xy*(rise.z/depth);
  let area=horizontal.x*vertical.y-horizontal.y*vertical.x;
  let gain=zoom*area/max(area*area,.30*zoom*zoom*zoom*zoom);
  return vec4f(vertical.y,-horizontal.y,-vertical.x,horizontal.x)*gain*lens.zwzw;
}`)
const dropCorner=wgslFn(`fn cabinDropVertex(clip:vec4f,corner:vec2f,profile:vec4f,viewport:vec2f)->vec4f{
  let diameter=max(1.,profile.w*profile.z*1.05);
  return clip+vec4f(corner*diameter*clip.w/viewport,0.,0.);
}`)
const lensInputs=`rear:texture_2d<f32>,rearSampler:sampler,mirrorTint:vec3f,projection:mat3x3f,lens:vec4f,reflected:vec3f`
const lensSample=`let shift=mat2x2f(lens.xy,lens.zw)*ray.xy*size;
    let shifted=reflected+projection*vec3f(shift,0.);
    let sampleUv=.5+shifted.xy/max(.12,shifted.z);
    let through=textureSampleLevel(rear,rearSampler,clamp(vec2f(sampleUv.x,1.-sampleUv.y),vec2f(.001),vec2f(.999)),0.).rgb*mirrorTint;`
function dropletFragment(mirror,glass){
  return wgslFn(`fn cabinDrop(corner:vec2f,profile:vec4f,size:f32,halfRay:vec3f,light:vec3f,sky:vec3f,
    glint:f32,ambient:f32,tint:vec3f,shaped:bool,${mirror?lensInputs:glass.inputs})->vec4f{
    let rotation=mat2x2f(profile.xy,vec2f(-profile.y,profile.x));
    var coord=(corner*vec2f(1.,-1.)*rotation)*1.05;
    let taper=select(1.,smoothstep(1.,1.26,profile.z),shaped);
    coord.x*=profile.z*(1.+.14*coord.y*taper);
    let dist=dot(coord,coord);
    let softness=clamp(fwidth(dist)*.38,.09,.48);
    if(dist>1.){discard;}
    let rim=smoothstep(1.-softness,1.,dist);
    let slope=rotation*coord*vec2f(1.,-1.);
    let normal=vec3f(slope,sqrt(max(0.,1.-dist)));
    let grazing=1.-normal.z;
    let edge=grazing*grazing;
    let ceiling=max(0.,dot(normal,sky));
    let sunlight=max(0.,dot(normal,halfRay));
    let sparkle=.56*ambient*pow(ceiling,23.)+glint*pow(sunlight,44.);
    let caustic=smoothstep(.04,.83,-slope.y-.42*slope.x*light.x)*(1.-rim)*ambient;
    let skyRim=edge*ambient*(.5+.5*slope.y);
    let color=mix(vec3f(.05,.10,.15),vec3f(.78,.90,1.),min(1.,caustic+sparkle+skyRim))*tint;
    let alpha=min(1.,.047+.57*edge+.51*sparkle+.35*caustic)*(1.-rim)*min(1.,size*.35);
    if(size<=2.${mirror?'':'||refracting<.5'}){return vec4f(color,alpha);}
    let ray=refract(vec3f(0.,0.,-1.),normal,.75019);
    ${mirror?lensSample:'let through=cabinSample(ray.xy*profile.w*3.25,'+glass.params+');'}
    let strength=.61*smoothstep(2.,6.,size)*(1.-rim);
    let opacity=alpha+strength*(1.-alpha);
    return vec4f(mix(through,color,alpha/max(opacity,.001)),opacity);
  }`,mirror?[]:[glass.sample])
}

function dropMaterial(material,source){
  const fields=source.uniforms,flags=source.defines
  const mirror=!!flags.MIRROR_WATER
  const glass=flags.VISOR_WATER?visor:windshield
  const mode=mirror?3:flags.WINDSCREEN_WATER?2:flags.VISOR_WATER?1:0
  const eye=viewPoint(source),corner=attribute('corner','vec2'),bead=attribute('bead','vec3')
  const radius=mirror?live(fields.lensRadius):0
  const lift=mode===2?live(fields.runoffLift):0
  const shape=dropProjection(eye,modelViewMatrix,bead,live(fields.pixelScale),lift,mode,radius,positionGeometry)
  material.vertexNode=dropCorner(cameraProjectionMatrix.mul(eye),corner,shape,screenSize)
  const light=uniform(fields.lightDirection.value)
  const halfRay=light.sub(eye.xyz.normalize().mul(1.001)).normalize()
  let inputs
  if(mirror){
    const lens=attribute('lensUv','vec4')
    const rear=liveImage(fields.rearImage,material)
    const projection=uniform(new Matrix3()).onObjectUpdate(()=>fields.lensProjection.value)
    const tint=uniform(new Color()).onObjectUpdate(()=>fields.mirrorTint.value)
    const axes=lensAxes(eye,modelViewMatrix,positionGeometry,radius,lens)
    const reflected=projection.mul(vec3(lens.xy.sub(.5),1))
    inputs=[rear,rear,tint,projection,varying(axes),varying(reflected)]
  }else inputs=paneArguments(fields,material,glass)
  material.fragmentNode=dropletFragment(mirror,glass)(varying(corner),varying(shape),varying(bead.x),varying(halfRay),
    light,uniform(fields.skyDirection.value),live(fields.glintStrength),live(fields.skyStrength),uniform(fields.reflectionTint.value),mode>=2,...inputs)
}

const ventProjection=wgslFn(`fn cabinVentProjection(point:vec3f,normal:vec3f,model:mat4x4f,bounds:vec2f)->vec3f{
  let toGlass=(model*vec4f(point,1.)).xyz;
  let localRay=normalize(toGlass*mat3x3f(model[0].xyz,model[1].xyz,model[2].xyz));
  let surface=normalize(normal);
  let incidence=-dot(localRay,surface);
  let reflected=reflect(localRay,surface);
  let rise=point.y+.227;
  let visibility=smoothstep(0.,.012,rise)*smoothstep(0.,.05,-reflected.y)*smoothstep(0.,.04,incidence);
  let hit=point+reflected*(max(0.,rise)/max(.01,-reflected.y));
  return vec3f(.5+.5*(hit.x-bounds.x)/bounds.y,.3671875+4.*(hit.z+.855),visibility);
}`)
const ventEdge=wgslFn(`fn cabinVentEdge(base:vec4f,projection:vec3f,up:f32,opacity:f32)->vec4f{
  let edge=min(projection.xy,1.-projection.xy);
  let fade=smoothstep(0.,.02,min(edge.x,edge.y))*smoothstep(0.,.16,min(up,1.-up));
  return vec4f(base.rgb,base.a*opacity*projection.z*fade);
}`)
const glassCrack=wgslFn(`fn cabinGlassCrack(base:vec4f,opacity:f32,tint:vec3f,glint:f32,scale:f32,${paneInputs})->vec4f{
  let alpha=base.a*opacity;
  let slope=vec2f(dpdx(alpha),-dpdy(alpha));
  if(alpha<.004){discard;}
  let color=base.rgb*tint*(.58+.44*glint);
  if(refracting<.5){return vec4f(color,alpha);}
  let normal=normalize(vec3f(slope*2.6,1.));
  let ray=refract(vec3f(0.,0.,-1.),normal,.66);
  let through=cabinSample(ray.xy*scale*8.,${paneParams});
  return vec4f(mix(color,through,.48*smoothstep(.01,.32,length(slope))),alpha);
}`,[windshield.sample])
const mirrorShard=wgslFn(`fn cabinMirrorShard(fissure:vec4f,shard:vec4f,point:vec2f,reflection:vec2f,
  rear:texture_2d<f32>,rearSampler:sampler,tint:vec3f,opacity:f32)->vec4f{
  let along=dpdx(point);
  let rise=dpdy(point);
  let area=along.x*rise.y-rise.x*along.y;
  let tilt=(shard.rg-.502)*opacity*shard.a*vec2f(.024,.06);
  let pixels=mat2x2f(vec2f(rise.y,-along.y),vec2f(-rise.x,along.x))*tilt*sign(area)/max(abs(area),1.e-10);
  let shift=mat2x2f(dpdx(reflection),dpdy(reflection))*pixels;
  let sampleUv=clamp(reflection+shift,vec2f(.001),vec2f(.999));
  let reflected=textureSampleLevel(rear,rearSampler,vec2f(sampleUv.x,1.-sampleUv.y),0.).rgb*tint;
  let fill=shard.a*(1.-fissure.a);
  let cover=fissure.a+fill;
  return vec4f((reflected*fill+fissure.rgb*fissure.a)/max(.0001,cover),opacity*cover);
}`)
const rearTraffic=wgslFn(`fn cabinRearTraffic(base:vec4f,marker:vec3f)->vec4f{
  let border=clamp(fwidth(marker)*1.65,vec3f(.1),vec3f(.24));
  let edge=smoothstep(vec3f(0.),border,marker);
  return vec4f(mix(vec3f(.005,.009,.014),base.rgb,min(min(edge.x,edge.y),edge.z)),base.a);
}`)
const monitorHighlight=wgslFn(`fn cabinMonitor(base:vec4f)->vec4f{
  let peak=max(max(base.r,base.g),base.b);
  if(peak<=.62){return base;}
  let highlight=peak-.62;
  return vec4f(base.rgb*((.62+.38*highlight/(.38+highlight))/peak),base.a);
}`)

export function createNativeCockpit({source}){
  const info=source.webgpuCockpit
  if(!info)return null
  const {kind}=info
  if(kind==='traffic'){
    const material=new MeshBasicNodeMaterial({vertexColors:true,side:source.side,toneMapped:false})
    material.color=source.color
    material.outputNode=rearTraffic(output,varying(attribute('markerEdge','vec3')))
    return material
  }
  const material=new NodeMaterial()
  material.depthWrite=source.depthWrite
  material.depthTest=source.depthTest
  material.depthFunc=source.depthFunc
  material.transparent=source.transparent
  material.toneMapped=source.toneMapped
  material.side=source.side
  material.fog=false
  const opacity=uniform(source.opacity).onObjectUpdate(()=>source.opacity)
  switch(kind){
    case 'bonnetDepth':
      material.colorWrite=false
      material.vertexNode=vec4(positionGeometry.xy,.99999,1)
      material.fragmentNode=vec4(0)
      break
    case 'drops':dropMaterial(material,source);break
    case 'film':sprayMaterial(material,source);break
    case 'vents':{
      const projected=varying(ventProjection(positionGeometry,normalGeometry,modelViewMatrix,uniform(info.bounds)))
      material.fragmentNode=ventEdge(texture(source.map,projected.xy),projected,uv().y,opacity)
      break
    }
    case 'crack':{
      const fields=info.uniforms
      const fissure=texture(source.map,uv()).onObjectUpdate(()=>source.map)
      material.fragmentNode=glassCrack(fissure,opacity,uniform(fields.reflectionTint.value),live(fields.glintStrength),
        live(fields.pixelScale),...paneArguments(fields,material))
      break
    }
    case 'shard':{
      material.polygonOffset=true
      material.polygonOffsetFactor=source.polygonOffsetFactor
      material.polygonOffsetUnits=source.polygonOffsetUnits
      const rear=liveImage(info.rear,material)
      material.fragmentNode=mirrorShard(texture(source.map),texture(info.offsets),uv(),varying(attribute('reflectionUv','vec2')),
        rear,rear,live(info.tint),opacity)
      break
    }
    case 'monitor':
    case 'mirror':{
      // Wet asphalt stores the SSR classification in alpha. It must not
      // make the opaque mirror translucent during canvas composition.
      const color=vec4(texture(source.map,uv().flipY()).rgb.mul(uniform(source.color)),1)
      material.fragmentNode=kind==='monitor'?monitorHighlight(color):color
      break
    }
    default:throw new Error('Unknown WebGPU cockpit surface '+kind)
  }
  return material
}

