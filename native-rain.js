import {NodeMaterial, MeshBasicNodeMaterial, CodeNode} from 'three/webgpu'
import {
  attribute, buffer, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, instanceIndex,
  positionGeometry, positionWorld, texture, uniform, varying, vec2, vec4, wgslFn
} from 'three/tsl'
import {rainfallWind} from './weather-cover.js'

function live(field){
  return uniform(field.value).onObjectUpdate(()=>field.value)
}

function treadMaterial(source){
  const {clock,lifetime}=source.treadUniforms
  const mark=attribute('treadMark','vec4')
  const age=live(clock).sub(mark.x).div(live(lifetime))
  const remaining=span=>age.div(span.max(.1)).oneMinus().mul(2.6).saturate()
  let residue=mark.y.mul(remaining(mark.w))
  if(source.defines?.WET_TREAD){
    const water=attribute('treadWater','vec2')
    residue=residue.max(water.x.mul(remaining(water.y)))
  }
  const fade=positionWorld.xz.distance(cameraPosition.xz).smoothstep(58,84).oneMinus()
  const tread=varying(vec2(residue.mul(fade),mark.z))
  const appearance=wgslFn(`fn treadColor(tread:vec2f,spot:vec2f,deposit:f32,impression:vec4f,rubber:vec3f)->vec4f{
    let phase=0.5+0.5*cos(spot.x);
    let flatten=spot.y*mix(pow(phase,6.),.22558594,smoothstep(.81,3.14,fwidth(spot.x)));
    let color=mix(rubber,vec3f(.19,.108,.047),deposit);
    let opacity=min(1.,tread.x*impression.a*(1.+.29*flatten))*mix(1.,impression.r,tread.y*(1.-.84*flatten));
    return vec4f(color,opacity);
  }`)
  const material=new MeshBasicNodeMaterial({transparent:true,depthWrite:false,side:source.side,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,forceSinglePass:true})
  material.fragmentNode=appearance(tread,attribute('treadFlat','vec2'),attribute('treadDirt','float'),texture(source.map),uniform(source.color))
  return material
}

export function createNativeRain({source}){
  if(source.treadUniforms)return treadMaterial(source)
  if(!source.rainEffect)return null
  const material=new NodeMaterial()
  material.transparent=true
  material.depthWrite=false
  material.fog=false
  material.blendSrcAlpha=source.blendSrcAlpha
  material.blendDstAlpha=source.blendDstAlpha
  material.onBeforeRender=()=>{material.blending=source.blending}
  buildParticles(material,source)
  return material
}

// A single aligned buffer holds the small dynamically indexed arrays. The
// binding name is assigned by Three separately for vertex and fragment stages.
class WeatherTable extends CodeNode{
  constructor(fields,names){
    super('',[],'wgsl')
    let count=0
    this.columns=names.map(name=>{
      const values=fields[name].value
      const first=values[0]
      const width=first.isVector4?4:first.isVector3?3:first.isVector2?2:1
      const start=count
      count+=values.length
      // All car-indexed arrays are packed by atmosphere() up to carCount.
      // Keep the full buffer layout so a rival can reappear without a rebuild.
      const stride=vehicleColumns.has(name)?values.length/fields.vehicles.value.length:0
      return {name,values,width,start,stride}
    })
    const packed=new Float32Array(count*4)
    this.data=buffer(packed,'vec4',count).onObjectUpdate(()=>{
      const active=Math.max(1,Math.min(fields.vehicles.value.length,fields.carCount.value))
      for(const {values,width,start,stride} of this.columns){
        const length=stride?stride*active:values.length
        for(let i=0;i<length;i++){
          if(width===1)packed[(start+i)*4]=values[i]
          else values[i].toArray(packed,(start+i)*4)
        }
      }
    })
  }
  generate(builder){
    const data=this.data.build(builder)
    this.code=this.columns.map(({name,start,width})=>{
      const type=width===1?'f32':'vec'+width+'f'
      return 'fn '+name+'(i:i32)->'+type+'{return '+data+'['+start+'+i].'+'xyzw'.slice(0,width)+';}'
    }).join('\n')
    return super.generate(builder)
  }
}

const shellFields=['roofline','endCompression']
const bodyFields=[...shellFields,'vehicles','roadPlane','suspension','wheelState']
const lightFields=['rotorLight','rotorGain','brakeGlow','lampShape','lampHeight','headlights','beamShape','beamAxis','headTilt','tailTilt']
const vehicleColumns=new Set(['endCompression','vehicles','roadPlane','suspension','wheelState',...lightFields])

const shellCode=`
fn bodyShell(index:i32,chassis:vec3f,size:vec3f)->f32{
  let crush=endCompression(index);
  let face=select(crush.zw,crush.xy,chassis.z<0.);
  let shift=mix(face.x,face.y,smoothstep(-.5,.5,chassis.x/size.x));
  let correction=shift*smoothstep(.66,1.,abs(chassis.z)/size.y)*(1.-smoothstep(.36,.69,chassis.y/size.z));
  let station=chassis.z+sign(chassis.z)*correction;
  let depth=abs(station)-size.y;
  if(depth>.06){return depth;}
  let phase=clamp(8.+8.*station/size.y,0.,16.);
  let section=min(15,i32(phase));
  let shape=mix(roofline(section),roofline(section+1),phase-f32(section));
  let edge=smoothstep(shape.z,shape.w,abs(chassis.x));
  let roof=mix(shape.x,shape.y,edge);
  return max(max(abs(chassis.x)-shape.w,depth),chassis.y-roof);
}`

const glassCode=`
fn glassHeight(row:i32,acrossSq:f32)->f32{
  return windscreen(row).x+screenCamber(row)*acrossSq;
}
fn glassClearance(chassis:vec3f,size:vec3f)->f32{
  let clearance=bodyShell(0,chassis,size);
  if(clearance<=0.||windscreen(4).x<=0.||chassis.z>.1||abs(chassis.x)>size.x+.1){return clearance;}
  let acrossSq=chassis.x*chassis.x;
  var strip=select(2,0,chassis.y<glassHeight(2,acrossSq));
  if(chassis.y>=glassHeight(strip+1,acrossSq)){strip++;}
  let bottom=glassHeight(strip,acrossSq);
  let rise=max(.001,glassHeight(strip+1,acrossSq)-bottom);
  let section=mix(windscreen(strip),windscreen(strip+1),clamp((chassis.y-bottom)/rise,0.,1.));
  let across=chassis.x/section.z;
  let depth=section.y+section.w*across*across-chassis.z;
  let edge=max(abs(chassis.x)-section.z,chassis.z);
  let height=max(glassHeight(0,acrossSq)-chassis.y,chassis.y-glassHeight(4,acrossSq));
  return min(clearance,max(depth,max(edge,height)));
}`

const portalCode=`
fn portalDistance(point:vec2f,entrance:vec4f,exitPlane:vec4f)->f32{
  if(dot(entrance.zw,entrance.zw)<.5){return 100.;}
  let intoCover=dot(point-entrance.xy,entrance.zw);
  let outOfCover=dot(point-exitPlane.xy,exitPlane.zw);
  return max(-intoCover,outOfCover);
}`

const geometryCode=`
struct RainVertex {
  clip:vec4f,
  shade:vec4f,
  profile:vec4f,
  shape:vec4f,
  tyre:vec4f,
  chassis:vec4f,
}
fn hidden()->RainVertex{
  var result:RainVertex;
  result.clip=vec4f(2.,2.,2.,1.);
  return result;
}
fn rotation(matrix:mat4x4f)->mat3x3f{
  return mat3x3f(matrix[0].xyz,matrix[1].xyz,matrix[2].xyz);
}
fn outsideView(eye:vec3f,extent:f32,projection:mat4x4f)->bool{
  let clip=projection*vec4f(eye,1.);
  let limit=vec2f(clip.w)+extent*abs(vec2f(projection[0][0],projection[1][1]));
  return clip.z<0.||clip.z>clip.w||any(abs(clip.xy)>limit);
}
${portalCode}
fn chassisPoint(index:i32,point:vec3f)->vec3f{
  let pose=suspension(index);
  let profile=mat2x2f(pose.x,-pose.y,pose.y,pose.x)*vec2f(point.y-roadPlane(index).w,point.z);
  let section=mat2x2f(pose.z,-pose.w,pose.w,pose.z)*vec2f(point.x,profile.x);
  return vec3f(section,profile.y);
}
fn singleSeater(index:i32,point:vec3f,chassis:vec3f,size:vec3f,front:vec4f,rear:vec4f)->f32{
  let axle=select(rear,front,point.z<0.);
  let corner=select(2,0,point.z<0.)+select(1,0,point.x<0.);
  let state=wheelState(4*index+corner);
  let hub=abs(point.xz)-axle.yx;
  let relative=hub*sign(point.xz);
  let lateral=dot(relative,state.xy);
  let depth=dot(relative,vec2f(-state.y,state.x));
  let radial=length(vec2f(depth,point.y-state.z))-axle.z;
  let wheel=max(abs(lateral)-axle.w,radial);
  let local=abs(chassis.xz);
  let lengthAxle=select(rear.x,front.x,chassis.z<0.);
  let nose=smoothstep(.16,.94,-chassis.z/size.y);
  let spine=max(local.x-mix(.28,.12,nose),chassis.y-size.z*mix(.71,.23,nose));
  let pods=max(local.x-size.x*.79,max(local.y-lengthAxle*.65,chassis.y-size.z*.49));
  let cockpit=max(local.x-.19,max(local.y-lengthAxle*.35,chassis.y-size.z*.94));
  let width=select(size.x*.58,size.x,chassis.z<0.);
  let altitude=select(size.z*.84,.16,chassis.z<0.);
  let wing=max(max(local.x-width,abs(chassis.y-altitude)-.082),size.y-local.y-.48);
  let body=min(min(spine,pods),min(cockpit,wing));
  return min(wheel,max(local.y-size.y,body));
}`

const lightCode=`
fn beamPoint(index:i32,world:vec3f)->vec3f{
  let body=vehicles(index);
  let delta=world.xz-body.xy;
  let height=world.y-dot(roadPlane(index).xyz,vec3f(delta,1.));
  return chassisPoint(index,vec3f(dot(delta,body.zw),height,dot(delta,vec2f(-body.w,body.z))));
}
fn boxShadow(origin:vec3f,reciprocal:vec3f,extent:vec3f)->f32{
  let start=(-extent-origin)*reciprocal;
  let finish=(extent-origin)*reciprocal;
  let nearSide=min(start,finish);
  let farSide=max(start,finish);
  return min(1.,min(min(farSide.x,farSide.y),farSide.z))-max(0.,max(max(nearSide.x,nearSide.y),nearSide.z));
}
fn beamScatter(emitter:i32,lamp:vec3f,point:vec3f,gap:f32,drop:bool,eye:vec3f,count:i32,size:vec3f,open:bool)->f32{
  let shadow=count>1&&gap>=.46;
  if(!shadow&&!drop){return 1.;}
  let axis=vehicles(emitter);
  let offset=axis.zw*lamp.x+vec2f(-axis.w,axis.z)*lamp.z;
  let start=vec3f(axis.x+offset.x,lamp.y+dot(roadPlane(emitter).xyz,vec3f(offset,1.)),axis.y+offset.y);
  var phase=1.;
  if(drop){
    let incoming=point-start;
    let outgoing=eye-point;
    let facing=dot(incoming,outgoing)*inverseSqrt(max(.000001,dot(incoming,incoming)*dot(outgoing,outgoing)));
    phase=.54+1.32*smoothstep(.26,.98,facing);
  }
  if(!shadow){return phase;}
  let ray=start.xz-point.xz;
  let lengthSq=max(dot(ray,ray),.0001);
  let reachSq=dot(size.xy,size.xy)+1.;
  var shade=0.;
  for(var index=0;index<count;index++){
    if(index==emitter){continue;}
    let relative=vehicles(index).xy-point.xz;
    let separation=relative-ray*clamp(dot(relative,ray)/lengthSq,0.,1.);
    if(dot(separation,separation)>reachSq){continue;}
    let local=beamPoint(index,start);
    let delta=beamPoint(index,point)-local;
    let reciprocal=select(vec3f(-1.),vec3f(1.),delta>=vec3f(0.))/max(abs(delta),vec3f(.00001));
    let extent=size.xzy;
    let floorSize=extent*select(vec3f(.96,.215,.90),vec3f(.72,.19,.58),open);
    let lower=boxShadow(local-vec3f(0.,floorSize.y+.07,0.),reciprocal,floorSize);
    let roofSize=extent*select(vec3f(.72,.215,.405),vec3f(.18,.22,.21),open);
    let upper=boxShadow(local-vec3f(0.,extent.y*.688,0.),reciprocal,roofSize);
    shade=max(shade,max(lower,upper)*gap);
    if(shade>=.28){return 0.;}
  }
  return phase*(1.-smoothstep(0.,.28,shade));
}
fn carGlow(index:i32,local:vec3f,point:vec3f,near:bool,distanceSq:f32,drop:bool,eye:vec3f,count:i32,size:vec3f,open:bool)->vec2f{
  var glow=vec2f(0.);
  if(near&&local.y<1.24){
    let corner=select(2,0,local.z<0.)+select(1,0,local.x<0.);
    let heat=rotorGain(index)[corner];
    if(heat>0.){
      let hub=rotorLight(4*index+corner);
      let gap=local-hub.xyz;
      let axis=wheelState(4*index+corner).xy*sign(hub.x);
      let facing=dot(axis,gap.xz);
      let radial=length(vec2f(gap.y,dot(gap.xz,vec2f(-axis.y,axis.x))))-hub.w;
      let distanceToDisc=length(vec2f(facing,max(0.,radial)));
      glow.x=heat*smoothstep(.01,.15,facing)*(1.-smoothstep(.13,.63,distanceToDisc));
    }
  }
  let axis=beamAxis(index);
  let tilt=mat2x2f(axis.z,-axis.w,axis.w,axis.z);
  let brake=brakeGlow(index);
  let beam=beamShape(index);
  if(local.z>0.&&distanceSq<56.&&max(brake.x,brake.y)>0.){
    var peak=0.;
    var reflected=0.;
    for(var slot=0;slot<3;slot++){
      let lamp=lampShape(3*index+slot);
      let gap=local.z-lamp.z;
      if(lamp.w<=0.||gap<=0.||gap>=4.){continue;}
      let origin=vec2f(lamp.w,lampHeight(index)[slot]);
      var delta=tilt*(local.xy-lamp.xy-axis.xy*gap);
      if(slot!=1){delta-=select(tailTilt(index).zw,tailTilt(index).xy,slot==0)*gap;}
      let offset=max(abs(delta)-origin,vec2f(0.))/(vec2f(.26,.28)+gap*vec2f(.42,.25));
      let cone=1.-smoothstep(.06,1.,dot(offset,offset));
      if(cone<=0.){continue;}
      let localX=clamp(local.x,lamp.x-lamp.w,lamp.x+lamp.w);
      let power=mix(brake.x,brake.y,smoothstep(-.12,.12,localX));
      let contribution=power*cone*(1.-smoothstep(2.,4.,gap))/(1.+gap*gap*.72);
      let energy=contribution*beamScatter(index,lamp.xyz,point,gap,drop,eye,count,size,open);
      reflected+=energy;
      peak=max(peak,energy);
    }
    glow.x+=mix(peak,reflected,.18);
  }else if(local.z<0.&&max(beam.z,beam.w)>0.){
    for(var side=0;side<2;side++){
      let lamp=headlights(2*index+side);
      let gap=lamp.z-local.z;
      if(lamp.w<=0.||gap<=0.||gap>=8.||beam[2+side]<=0.){continue;}
      let origin=vec2f(lamp.w,beam[side]);
      var delta=tilt*(local.xy-lamp.xy+axis.xy*gap);
      delta-=select(headTilt(index).zw,headTilt(index).xy,side==0)*gap;
      delta.y+=.025*gap;
      let spread=origin+vec2f(.21,.17)+gap*vec2f(.32,.15);
      let footprint=delta/spread;
      let radial=dot(footprint,footprint);
      let cone=(1.-smoothstep(.62,1.18,radial))*(.76+.24*exp(-3.2*radial));
      if(cone<=0.){continue;}
      let energy=beam[2+side]*cone*beamScatter(index,lamp.xyz,point,gap,drop,eye,count,size,open);
      glow.y+=energy*(1.-smoothstep(4.5,8.,gap))/(1.+gap*gap*.19);
    }
  }
  return glow;
}`

function vehicleCode(wet,grid=false){
  return `
fn vehicleExposure(point:vec3f,lit:bool,drop:bool,clipPlayer:bool,eye:vec3f,count:i32,size:vec3f,front:vec4f,rear:vec4f)->vec3f{
  var visibility=1.;
  var glow=vec2f(0.);
  ${grid?'var candidates=nearbyCars(point.xz,lit,count);':''}
  ${grid?`while(candidates!=0u){
    let index=i32(firstTrailingBit(candidates));
    candidates&=candidates-1u;`:`
  for(var index=0;index<count;index++){
  `}
    let body=vehicles(index);
    let relative=point.xz-body.xy;
    let distanceSq=dot(relative,relative);
    let near=distanceSq<dot(size.xy,size.xy)+1.;
    if(!near&&(!lit||distanceSq>124.)){continue;}
    let behind=dot(relative,vec2f(-body.w,body.z));
    let across=dot(relative,body.zw);
    let height=point.y-dot(roadPlane(index).xyz,vec3f(relative,1.));
    let local=vec3f(across,height,behind);
    if(near&&!(clipPlayer&&index==0)){
      let chassis=chassisPoint(index,local);
      var clearance:f32;
      if(front.x>0.){clearance=singleSeater(index,local,chassis,size,front,rear);}
      else{clearance=bodyShell(index,chassis,size);}
      if(clearance<=-.09){return vec3f(0.);}
      visibility*=smoothstep(-.09,.06,clearance);
    }
    ${wet?'if(lit){glow+=carGlow(index,local,point,near,distanceSq,drop,eye,count,size,front.x>0.);}':''}
  }
  return vec3f(glow,visibility);
}`
}

function particleTable(wet,kind){
  const table=bodyFields.slice()
  if(wet||kind!=='spray')table.push('rainLight','rainPatch')
  if(kind!=='spray')table.push('rainSun')
  if(wet)table.push(...lightFields)
  if(kind!=='spray')table.push('edges','roadBounds')
  return table
}

const rainLighting=`
fn waterLight(point:vec2f)->vec3f{
  let uv=clamp((point-vehicles(0).xy)/56.+.5,vec2f(0.),vec2f(1.));
  let row=mix(rainPatch(0).xz,rainPatch(0).yw,uv.x);
  return rainLight(0).rgb*mix(row.x,row.y,uv.y);
}`

function buildParticles(material,source){
  const {rainEffect,uniforms:fields,defines}=source
  const wet=!!defines.WET_SPRAY,glass=!!defines.RAIN_GLASS
  const table=particleTable(wet,rainEffect)
  const parameters=[positionGeometry.xy,cameraViewMatrix,cameraProjectionMatrix,cameraPosition]
  const values=(...keys)=>keys.map(key=>live(fields[key]))
  parameters.push(...values('carCount','carSize','openFront','openRear','entrance','exitPlane','cameraSpeed','angularVelocity'))
  const inputs=[new WeatherTable(fields,table)]
  let vertex,fragment
  const outputs=['shade','profile']
  if(rainEffect==='spray'){
    vertex=sprayVertex(wet,glass,!!defines.RIVAL_SPRAY)
    fragment=sprayFragment(glass)
    parameters.push(...values('clock','worldToChassis'),uniform(0).onObjectUpdate(()=>Number(fields.mountedView.value)),
      ...values('sunlight','ambientSpray'),attribute('origin','vec4'),attribute('speed','vec4'),attribute('timing','vec4'),
      attribute('tint','vec4'),attribute('radiant','float'),attribute('surface','vec3'))
    outputs.push('shape','tyre')
  }else{
    parameters.push(...values('deckLimits','roadLimits'))
    if(rainEffect==='rain'){
      vertex=rainVertex(wet,glass)
      fragment=rainFragment(glass)
      parameters.push(attribute('shower','vec4'),...values('drift','variation','cameraCell','nearFade','worldToChassis'))
      outputs.push('shape')
    }else{
      vertex=splashVertex
      fragment=splashFragment
      parameters.push(instanceIndex,...values('clock','splashScale','splashViewport'))
    }
  }
  // The single struct result keeps road, lighting and body tests shared by
  // clip position and all interpolants. Each material only exports what it uses.
  const code=[vertex,geometryCode,shellCode,vehicleCode(wet)]
  if(wet||rainEffect!=='spray')code.push(rainLighting)
  if(wet)code.push(lightCode)
  if(rainEffect!=='spray')code.push(roadCode)
  const result=wgslFn(code.join('\n'),inputs)(...parameters)
  const member=name=>wgslFn(`fn take_${name}(value:RainVertex)->vec4f{return value.${name};}`)(result)
  material.vertexNode=member('clip')
  const varyings=outputs.map(name=>varying(member(name)))
  const fragmentIncludes=[]
  if(glass){
    varyings.push(varying(member('chassis')),live(fields.carSize))
    fragmentIncludes.push(new WeatherTable(fields,[...shellFields,'windscreen','screenCamber']))
    fragment+='\n'+shellCode+'\n'+glassCode
  }
  material.fragmentNode=wgslFn(fragment,fragmentIncludes)(...varyings)
}

// The standalone compute pass evaluates the physics and illumination once at
// the centre of each billboard. Retain the two linear corner transforms for
// its render bundle. The original node material continues to evaluate corners.
export function trackSprayProgram(defines,kind='spray',coverage=''){
  const wet=!!defines.WET_SPRAY,glass=!!defines.RAIN_GLASS
  const tables=particleTable(wet,kind)
  if(glass)tables.push('windscreen','screenCamber')
  const vertex=kind==='rain'?rainVertex(wet,glass,true):kind==='splash'?buildSplashVertex(true):
    sprayVertex(wet,glass,!!defines.RIVAL_SPRAY,true)
  const fragment=kind==='rain'?rainFragment(glass):kind==='splash'?splashFragment:sprayFragment(glass,coverage)
  return {glass,wet,tables,
    compute:[geometryCode,shellCode,vehicleCode(wet,true),wet?lightCode:'',kind!=='spray'?roadCode:'',
      wet||kind!=='spray'?rainLighting:'',vertex].join('\n'),
    render:[glass?shellCode:'',glass?glassCode:'',kind==='rain'?portalCode+deckCode:'',fragment].join('\n')}
}

function sprayVertex(wet,glass,rivals,prepare=false){
  return `fn sprayVertex(${sharedInputs},clock:f32,worldToChassis:mat4x4f,mounted:f32,sunlight:vec3f,ambient:vec3f,
    origin:vec4f,speed:vec4f,timing:vec4f,tint:vec4f,radiant:f32,surface:vec3f)->RainVertex{
  var age=max(0.,clock-timing.x);
  var life=age/timing.y;
  var burst=0.;
  if(life>=1.){
    if(surface.z>=0.||age>=timing.y-surface.z){return hidden();}
    burst=max(.001,(age-timing.y)/-surface.z);
    age=timing.y;
    life=burst;
  }
  let particleSize=abs(timing.z);
  let solid=step(particleSize,.05);
  let travel=mix(age*(1.-.41*life),age,solid);
  var center=origin.xyz+speed.xyz*travel;
  let wind=.16+.84*smoothstep(-4.,4.,portalDistance(center.xz,entrance,exitPlane));
  let breeze=vec3f(${rainfallWind.east},0.,${rainfallWind.south});
  center+=breeze*age*life*(1.-solid)*.67*wind;
  center.y-=4.905*age*age*solid;
  var movement=speed.xyz-vec3f(0.,9.81*age,0.);
  if(burst>0.){
    let elapsed=-burst*surface.z;
    let drift=movement.xz*.08;
    center+=vec3f(drift.x,dot(drift,surface.xy)-4.905*surface.z*(1.-burst),drift.y)*elapsed;
  }
  if(speed.w<0.&&age>-speed.w){
    let contact=-speed.w;
    let elapsed=age-contact;
    var bounce=origin.xyz+speed.xyz*contact;
    bounce.y-=4.905*contact*contact;
    let rebound=4.905*(timing.y-contact);
    movement=vec3f(surface.x,rebound+timing.w,surface.y);
    center=bounce+movement*elapsed;
    center.y-=4.905*elapsed*elapsed;
    movement.y-=9.81*elapsed;
  }
  let eye=view*vec4f(center,1.);
  var radius=particleSize*mix(.26+1.37*sqrt(life),1.,solid);
  if(burst>0.){radius*=1.+2.75*sqrt(burst);}
  let reach=mix(radius*2.43,radius*1.42+.09,solid);
  var fade=vec2f(1.5,4.6);
  let ownTyre=mounted>.5&&origin.w<-.5;
  if(ownTyre){fade+=vec2f(radius,reach);}
  let rivalMist=${rivals}&&origin.w>.5;
  if(rivalMist&&mounted>.5){
    let back=vec2f(-vehicles(0).w,vehicles(0).z);
    let behind=dot(camera.xz-vehicles(0).xy,back);
    let bonnet=clamp((size.y+behind)/2.7,0.,1.);
    fade=mix(vec2f(.52,2.1),fade,bonnet);
  }
  if(eye.z>=-fade.x||eye.z<=-90.||outsideView(eye.xyz,reach,projection)){return hidden();}
  let alpha=mix(smoothstep(0.,.11,life)*(1.-life)*(1.-life),1.-smoothstep(.66,1.,life),solid);
  var visible=smoothstep(fade.x,fade.y,-eye.z)*(1.-smoothstep(58.,90.,-eye.z));
  if(solid<.5&&alpha*tint.a*visible<.0007){return hidden();}
  var offset=corner*radius;
  ${prepare?'preparedOffset=vec4f(radius,0.,0.,radius);':''}
  let streak=select(speed.w,radiant,speed.w<0.);
  let trailing=solid>.5&&burst<=0.&&streak>0.;
  var eddy=vec2f(0.);
  var local:vec2f;
  if(trailing){
    local=corner*vec2f(.47,.77);
    ${prepare?'preparedLocal=vec4f(.47,0.,0.,.77);':''}
  }else{
    let angle=timing.w+age*mix(.34,13.,solid);
    let sine=sin(angle);
    let cosine=cos(angle);
    eddy=vec2f(sine,cosine)*(1.7+life*3.8);
    local=mat2x2f(cosine,-sine,sine,cosine)*corner;
    ${prepare?'preparedLocal=vec4f(cosine,-sine,sine,cosine);':''}
  }
  var dilution=1.;
  var spread=radius;
  if(solid<.5){
    movement=speed.xyz*(1.-.82*life)+breeze*life*1.34*wind;
    let motion=rotation(view)*movement;
    let projected=motion.xy+eye.xy*motion.z/max(-eye.z,.01);
    let rate=length(projected);
    let axis=projected/max(.001,rate);
    let stretch=min(.71,rate*.13)*(1.-life);
    offset+=axis*dot(axis,offset)*stretch;
    ${prepare?`preparedOffset=radius*vec4f(vec2f(1.,0.)+axis*axis.x*stretch,
      vec2f(0.,1.)+axis*axis.y*stretch);`:''}
    dilution=inverseSqrt(1.+stretch);
    spread*=1.+stretch;
  }else if(burst>0.){
    dilution=.82*(1.-burst);
  }else if(trailing){
    let motion=rotation(view)*(movement-velocity-cross(turn,center-camera));
    let projected=motion.xy+eye.xy*motion.z/max(-eye.z,.01);
    let rate=length(projected);
    let axis=select(vec2f(0.,1.),projected/max(.001,rate),rate>.001);
    let exposure=min(.09,rate*streak);
    offset=vec2f(axis.y,-axis.x)*(local.x*radius)+axis*local.y*(radius+exposure);
    ${prepare?`preparedOffset=vec4f(vec2f(axis.y,-axis.x)*(.47*radius),axis*(.77*(radius+exposure)));`:''}
    dilution=inverseSqrt(1.+exposure/max(.02,radius));
  }
  var result:RainVertex;
  var floorFade=1.;
  let worldOffset=vec3f(offset,0.)*rotation(view);
  result.tyre=vec4f(1.);
  if(ownTyre){
    let chassis=(worldToChassis*vec4f(center+worldOffset,1.)).xyz;
    result.tyre=vec4f(chassis.x-size.x,-chassis.x-size.x,-chassis.z-size.y,chassis.y-size.z)/max(.09,radius);
    let coverage=spread*abs(projection[1][1])/-eye.z;
    dilution*=inverseSqrt(1.+coverage*coverage);
  }
  if(surface.z>0.){
    let shift=center-origin.xyz+worldOffset;
    floorFade=(surface.z+shift.y-dot(surface.xy,shift.xz))/max(.036,radius*.26);
  }
  var pigment=tint.rgb;
  let droplet=solid>.5&&speed.w>0.&&radiant==0.;
  var glow=vec2f(0.);
  let relative=center.xz-vehicles(0).xy;
  let vehicleRange=dot(relative,relative);
  var clipPlayer=false;
  if(${glass}){
    if(rivalMist&&mounted>.5){
      let coverage=spread*abs(projection[1][1])/-eye.z;
      if(coverage>=2.){return hidden();}
      dilution*=1.-smoothstep(.55,2.,coverage);
    }
    if(droplet){spread=reach;}
    let reachGlass=length(size)+spread+.2;
    if((droplet||rivalMist)&&front.x<=0.&&vehicleRange<reachGlass*reachGlass){
      let originLocal=(worldToChassis*vec4f(center,1.)).xyz;
      let normal=rotation(worldToChassis)*(vec3f(0.,0.,1.)*rotation(view));
      let bounds=size.xzy+spread*sqrt(max(vec3f(0.),1.-normal*normal))+.1;
      clipPlayer=all(abs(originLocal)<bounds);
      if(clipPlayer){result.chassis=vec4f(originLocal+rotation(worldToChassis)*worldOffset,1.);}
    }
  }
  if(${wet}){
    if(vehicleRange<48.*48.){
      let lighting=vehicleExposure(center,solid<.5||droplet,droplet,clipPlayer,camera,i32(count),size,front,rear);
      visible*=mix(lighting.z,1.,smoothstep(44.*44.,48.*48.,vehicleRange));
      glow=lighting.xy*(1.-smoothstep(40.*40.,48.*48.,vehicleRange));
      if(droplet){glow*=.69+.31*cos(timing.w+age*24.);}
    }
  }else if(solid<.5&&vehicleRange<40.*40.){
    visible*=vehicleExposure(center,false,false,false,camera,i32(count),size,front,rear).z;
  }
  if(visible<=0.){return hidden();}
  if(radiant==0.){
    let daylight=smoothstep(-.85,.85,portalDistance(center.xz,entrance,exitPlane));
    let facing=dot(normalize(center-camera),sunlight);
    let scatter=pow(max(0.,facing),5.);
    let sunlit=vec3f(.87,.89,.91)+vec3f(.57,.52,.44)*scatter;
    ${wet?`pigment*=mix(ambient,sunlit*waterLight(center.xz),daylight);
    visible/=1.+rainLight(0).w*max(0.,-eye.z-3.);`:'pigment*=mix(ambient,sunlit,daylight);'}
    pigment+=vec3f(.87,.027,.008)*glow.x+vec3f(.63,.76,.83)*glow.y;
  }else{
    var thermalAge=life;
    if(${wet}){
      var exposed:f32;
      if(speed.w<0.&&age>-speed.w){
        let impact=origin.xz-speed.xz*speed.w;
        exposed=-speed.w*rainFraction(origin.xz,impact,entrance,exitPlane)+(age+speed.w)*rainFraction(impact,center.xz,entrance,exitPlane);
      }else{exposed=age*rainFraction(origin.xz,center.xz,entrance,exitPlane);}
      thermalAge+=.44*exposed/timing.y;
    }
    let cooling=clamp(thermalAge*mix(1.29,.84,smoothstep(.012,.04,particleSize)),0.,1.);
    pigment*=mix(vec3f(1.35,1.14,.94),vec3f(.74,.27,.08),cooling*cooling);
    visible*=1.-smoothstep(.79,1.,cooling);
  }
  var opacity=tint.a*visible*alpha*dilution;
  if(${wet}&&solid<.5){opacity/=1.+.5*opacity;}
  result.shade=vec4f(pigment,opacity);
  result.clip=projection*vec4f(eye.xy+offset,eye.zw);
  result.profile=vec4f(local,eddy);
  result.shape=vec4f(solid,burst,floorFade,0.);
  ${prepare?`if(surface.z>0.){
    let floorNormal=rotation(view)*vec3f(-surface.x,1.,-surface.y);
    result.profile=vec4f(floorNormal.xy/max(.036,radius*.26),eddy);
  }
  if(ownTyre){result.shape.w=1./max(.09,radius);}`:''}
  return result;
}
fn rainFraction(start:vec2f,finish:vec2f,entrance:vec4f,exitPlane:vec4f)->f32{
  if(dot(entrance.zw,entrance.zw)<.5){return 1.;}
  let initial=vec2f(dot(start-entrance.xy,entrance.zw),dot(exitPlane.xy-start,exitPlane.zw));
  let delta=vec2f(dot(finish-start,entrance.zw),dot(start-finish,exitPlane.zw));
  var first=0.;
  var last=1.;
  for(var plane=0;plane<2;plane++){
    if(abs(delta[plane])<.0001){
      if(initial[plane]<0.){return 1.;}
    }else if(delta[plane]>0.){first=max(first,-initial[plane]/delta[plane]);}
    else{last=min(last,-initial[plane]/delta[plane]);}
  }
  return 1.-max(0.,last-first);
}`
}

function sprayFragment(glass,coverage=''){
  // Only the two fixed droplet profiles can be prefiltered. Evolving smoke
  // and tyre mist keep the procedural eddies from the original material.
  const bindings=coverage?`@group(0) @binding(2) var dropletProfiles:texture_2d_array<f32>;
@group(0) @binding(3) var dropletFilter:sampler;
`:''
  const droplets=coverage?`if(burst>0.||solid>.5){
    let tap=textureSampleGrad(dropletProfiles,dropletFilter,uv,select(0,1,burst>0.),uvX,uvY);
    let coverage=${coverage==='alpha'?'tap':'vec4f(1.,1.,1.,tap.r)'};
    if(coverage.a<=0.){discard;}
    return vec4f(shade.rgb,shade.a*visibility)*coverage;
  }else`:`if(burst>0.){
    let first=abs(local)-vec2f(.48,.31);
    let second=local-vec2f(.08,.61);
    mask=1.-smoothstep(.08,.31,min(length(first),length(second)));
  }else if(solid>.5){
    mask=1.-smoothstep(.42,.78,length(local*vec2f(1.68,1.02)));
  }else`
  return bindings+`fn sprayFragment(shade:vec4f,profile:vec4f,shape:vec4f,tyre:vec4f${glass?',chassis:vec4f,size:vec3f':''})->vec4f{
  let local=profile.xy;
  let eddy=profile.zw;
  let solid=shape.x;
  let burst=shape.y;
  let floorFade=shape.z;
  let distanceSq=dot(local,local);
  ${coverage?`let uv=local*.5+.5;
  let uvX=dpdx(uv);let uvY=dpdy(uv);`:''}
  if(floorFade<=0.||shade.a<=0.||distanceSq>=1.){discard;}
  let sides=max(tyre.xy,tyre.zw);
  var visibility=smoothstep(0.,1.,floorFade)*smoothstep(0.,1.,max(sides.x,sides.y));
  var radial=0.;
  var edge=1.;
  if(solid<.5||burst>0.){
    radial=sqrt(distanceSq);
    edge=1.-smoothstep(.84,1.,radial);
    if(solid<.5&&shade.a*visibility*edge*(1.-smoothstep(0.,.96,radial*.87))<.0007){discard;}
  }
  ${glass?'if(chassis.w>.5){visibility*=smoothstep(0.,mix(.085,.014,solid),glassClearance(chassis.xyz,size));}':''}
  if(visibility<=0.){discard;}
  var mask:f32;
  ${droplets}{
    let grain=sin(7.*local.x+cos(8.*local.y+eddy.x)+eddy.y)*cos(5.*local.y+sin(6.*local.x+eddy.y)+eddy.x);
    let radius=radial*(1.+grain*.13);
    mask=(1.-smoothstep(0.,.96,radius))*(.83+.17*grain);
  }
  if(mask<=0.){discard;}
  return vec4f(shade.rgb,shade.a*mask*visibility*edge);
}`
}

const deckCode=`
fn deckDistance(point:vec2f,entrance:vec4f,exitPlane:vec4f,deck:vec2f)->f32{
  let portal=portalDistance(point,entrance,exitPlane);
  if(deck.x<=0.){return portal;}
  let edge=abs(dot(point-entrance.xy,vec2f(-entrance.w,entrance.z)))-deck.x;
  return max(portal,edge);
}`
const roadCode=deckCode+`
fn onRoad(point:vec2f,first:vec3f,second:vec3f,third:vec3f)->vec4f{
  let along=second.xz-first.xz;
  let across=third.xz-first.xz;
  let offset=point-first.xz;
  let area=along.x*across.y-along.y*across.x;
  if(abs(area)<.0001){return vec4f(0.);}
  let weights=vec2f(offset.x*across.y-offset.y*across.x,along.x*offset.y-along.y*offset.x)/area;
  if(min(weights.x,weights.y)<0.||weights.x+weights.y>1.){return vec4f(0.);}
  let rise=vec2f(second.y,third.y)-first.y;
  return vec4f((across.yx*rise.x-along.yx*rise.y)*vec2f(1.,-1.)/area,first.y+dot(weights,rise),1.);
}
fn surfaceAt(point:vec2f)->vec4f{
  for(var group=0;group<4;group++){
    let bounds=roadBounds(group);
    if(any(point<bounds.xy)||any(point>bounds.zw)){continue;}
    for(var slot=0;slot<8;slot+=2){
      let edge=group*8+slot;
      let one=onRoad(point,edges(edge),edges(edge+1),edges(edge+2));
      if(one.w>0.){return one;}
      let two=onRoad(point,edges(edge+1),edges(edge+3),edges(edge+2));
      if(two.w>0.){return two;}
    }
  }
  return vec4f(0.);
}`

const sharedInputs=`corner:vec2f,view:mat4x4f,projection:mat4x4f,camera:vec3f,count:f32,size:vec3f,
  front:vec4f,rear:vec4f,entrance:vec4f,exitPlane:vec4f,velocity:vec3f,turn:vec3f`

const splashVertex=buildSplashVertex()
function buildSplashVertex(prepare=false){
  return `fn splashVertex(${sharedInputs},deck:vec2f,limits:vec2f,id:u32,clock:f32,scale:f32,viewport:vec2f)->RainVertex{
  // Match the progressive 4x4 world-space impact grid in effects.js.
  let tier=id/144u;
  let tile=vec2f(f32(id%12u),f32((id/12u)%12u))*4.;
  let phase=vec2f(f32((tier%2u)*2u+(tier/4u)%2u),f32(((tier/2u)%2u)*2u+tier/8u));
  let base=floor(camera.xz*2.7)-24.;
  let shift=phase-base;
  let cell=base+tile+(shift-4.*floor(shift*.25));
  let offset=(cell+.5)/2.7-camera.xz;
  if(dot(offset,offset)>8.56*8.56){return hidden();}
  let heightDepth=(camera.y-limits)*view[1].z;
  let depth=-dot(offset,vec2f(view[0].z,view[2].z))+max(heightDepth.x,heightDepth.y);
  if(depth<.39){return hidden();}
  let cycle=clock+rainHash(cell);
  let age=fract(cycle);
  if(age>.28){return hidden();}
  let seed=cell+(floor(cycle)%256.)*vec2f(1.31,3.73);
  let strength=rainHash(seed-6.);
  let launch=.44+.30*strength;
  let seconds=age/1.85;
  let life=seconds*4.905/launch;
  if(life>=1.){return hidden();}
  let center=.30+.40*vec2f(rainHash(seed+9.),rainHash(seed.yx-13.));
  var point=(cell+center)/2.7;
  var visibility=1.-smoothstep(4.,8.5,distance(point,camera.xz));
  if(visibility<=0.){return hidden();}
  let halfHeight=(limits.y-limits.x)*.5;
  let midpoint=vec3f(point.x,limits.x+halfHeight,point.y)-camera;
  let eyeCenter=rotation(view)*midpoint;
  let extent=abs(view[1].xyz)*(halfHeight+.08)+.036;
  let clip=projection*vec4f(eyeCenter,1.);
  let allowance=extent.xy*abs(vec2f(projection[0][0],projection[1][1]))+extent.z*(1.+abs(projection[2].xy));
  if(any(abs(clip.xy)>vec2f(clip.w)+allowance)){return hidden();}
  let plane=surfaceAt(point);
  if(plane.w<=0.){return hidden();}
  var daylight=smoothstep(-.85,.85,deckDistance(point,entrance,exitPlane,deck));
  if(deck.x>0.){daylight=max(daylight,smoothstep(0.,.12,plane.z-deck.y));}
  visibility*=daylight;
  if(visibility<=0.){return hidden();}
  let contact=vec3f(point.x,plane.z,point.y);
  let angle=strength*31.;
  let lateral=vec2f(cos(angle),sin(angle))*.23;
  let drift=lateral*seconds;
  point+=drift;
  let height=plane.z+dot(drift,plane.xy)+.004+seconds*(launch-4.905*seconds);
  let eye=view*vec4f(point.x,height,point.y,1.);
  if(eye.z>-.55){return hidden();}
  let projected=projection*eye;
  if(any(abs(projected.xy)>vec2f(projected.w))){return hidden();}
  let lighting=vehicleExposure(contact,true,true,false,camera,i32(count),size,front,rear);
  visibility*=lighting.z;
  if(visibility<=0.){return hidden();}
  let glow=lighting.xy*(.78+.22*cos(angle+life*4.7));
  let color=vec3f(.80,.89,1.)*waterLight(point)+vec3f(.88,.037,.016)*glow.x+vec3f(.62,.76,.87)*glow.y;
  visibility*=rainSun(0).w;
  visibility*=1.+min(1.12,.81*glow.x+glow.y);
  let relative=vec3f(point.x,height,point.y)-camera;
  let drop=vec3f(lateral.x,launch-9.81*seconds+dot(plane.xy,lateral),lateral.y);
  let motion=rotation(view)*(drop-velocity-cross(turn,relative));
  let projectedSpeed=motion.xy+eye.xy*motion.z/-eye.z;
  let rate=length(projectedSpeed);
  let stretch=1.+min(1.35,rate*.035);
  let axis=projectedSpeed/max(.001,rate)*sqrt(stretch*stretch-1.);
  let diameter=clamp(8./-eye.z,1.4,4.5)*scale*stretch;
  let opacity=visibility*(.12+.25*strength)*(1.-smoothstep(.45,1.,life))/stretch;
  var result:RainVertex;
  result.clip=projected+vec4f(corner*diameter*projected.w/viewport,0.,0.);
  ${prepare?'preparedOffset=vec4f(diameter*projected.w/viewport.x,0.,0.,diameter*projected.w/viewport.y);':''}
  result.shade=vec4f(color,opacity);
  result.profile=vec4f(corner,axis);
  return result;
}
fn rainHash(pos:vec2f)->f32{
  var key=fract(pos.xyx*vec3f(.1031,.1030,.0973));
  key+=vec3f(dot(key,key.yzx+33.33));
  return fract((key.x+key.y)*key.z);
}`
}

const splashFragment=`fn splashFragment(shade:vec4f,profile:vec4f)->vec4f{
  let side=dot(profile.xy,vec2f(-profile.w,profile.z));
  let radiusSq=dot(profile.xy,profile.xy)+side*side;
  return vec4f(shade.rgb,shade.a*(1.-smoothstep(.15,1.,radiusSq)));
}`

function rainVertex(wet,glass,prepare=false){
  return `fn rainVertex(${sharedInputs},deck:vec2f,limits:vec2f,shower:vec4f,drift:vec3f,variation:vec2f,
    cell:vec3f,nearFade:f32,worldToChassis:mat4x4f)->RainVertex{
  let distant=shower.x>=1.;
  let extent=select(vec3f(40.,22.,40.),vec3f(80.,22.,80.),distant);
  let reach=select(19.7,38.4,distant);
  let minimum=select(nearFade,14.,distant);
  let band=floor(shower.w*128.);
  let wind=vec3f(${rainfallWind.east}+.63*(band/127.-.5),-6.5-2.31*band/127.,${rainfallWind.south});
  let travel=drift+vec3f(variation*band-floor(variation*band/extent.xy)*extent.xy,0.);
  let unwrapped=shower.xyz*extent+travel-cell;
  let relative=unwrapped-floor(unwrapped/extent)*extent-extent*.5;
  let eye=rotation(view)*relative;
  let distanceSq=dot(relative,relative);
  if(eye.z>=-.5||abs(relative.y)>=10.9||distanceSq>=reach*reach||distanceSq<=minimum*minimum||outsideView(eye,.32,projection)){
    return hidden();
  }
  let depth=sqrt(distanceSq);
  var visibility=select(smoothstep(nearFade,nearFade+1.8,depth)*(1.-smoothstep(12.5,19.7,depth)),
                        smoothstep(14.,21.,depth)*(1.-smoothstep(27.,38.4,depth)),distant);
  visibility*=1.-smoothstep(8.5,10.9,abs(relative.y));
  visibility*=smoothstep(.5,1.12,-eye.z);
  let center=camera+relative;
  let portal=deckDistance(center.xz,entrance,exitPlane,deck);
  let finiteDeck=deck.x>0.;
  if(portal<-.85-.32&&(!finiteDeck||center.y<deck.y-.32)){return hidden();}
  var plane=vec4f(0.);
  if(center.y<limits.y+.42){plane=surfaceAt(center.xz);}
  if(plane.w>0.&&center.y-plane.z<-.32*length(vec3f(plane.xy,1.))){return hidden();}
  var result:RainVertex;
  var clipPlayer=false;
  if(${glass}){
    let delta=center.xz-vehicles(0).xy;
    let reach=length(size)+.42;
    if(front.x<=0.&&dot(delta,delta)<reach*reach){
      let chassis=(worldToChassis*vec4f(center,1.)).xyz;
      clipPlayer=all(abs(chassis)<size.xzy+.42);
      if(clipPlayer){result.chassis=vec4f(chassis,1.);}
    }
  }
  let lighting=vehicleExposure(center,${wet}&&center.y<limits.y+2.,true,clipPlayer,camera,i32(count),size,front,rear);
  let facing=max(0.,dot(relative,rainSun(0).xyz)/depth);
  let halo=facing*facing;
  let skylight=(vec3f(.74,.84,.95)+vec3f(.52,.47,.39)*halo*halo*facing)*waterLight(center.xz);
  let color=skylight+vec3f(.78,.036,.018)*lighting.x+vec3f(.51,.62,.74)*lighting.y;
  visibility*=rainSun(0).w/(1.+rainLight(0).w*depth);
  visibility*=lighting.z*(1.+min(1.34,.84*lighting.x+lighting.y));
  if(visibility<=0.){return hidden();}
  let motion=rotation(view)*(wind-velocity-cross(turn,relative));
  let projected=motion.xy+eye.xy*motion.z/max(.5,-eye.z);
  let speed=length(projected);
  let axis=select(vec2f(0.,-1.),projected/max(.001,speed),speed>.001);
  let radius=max(.004,-eye.z*.0011);
  let trail=radius+min(min(.27,-eye.z*.15),speed*(.004+.002*shower.w));
  let offset=axis*trail*corner.y+vec2f(axis.y,-axis.x)*radius*corner.x;
  let shift=vec3f(offset,0.)*rotation(view);
  if(clipPlayer){result.chassis+=vec4f(rotation(worldToChassis)*shift,0.);}
  var gap=vec2f(portal,-1.);
  if(portal<=.85+.32){
    gap.x=deckDistance(center.xz+shift.xz,entrance,exitPlane,deck);
    if(finiteDeck){gap.y=center.y+shift.y-deck.y;}
  }
  var clearance=1.;
  if(plane.w>0.){clearance=center.y-plane.z+shift.y-dot(shift.xz,plane.xy);}
  let opacity=visibility*(.10+.13*shower.w)*min(1.,select(.007,.014,distant)/radius)*min(1.,.105/trail);
  result.clip=projection*vec4f(eye.xy+offset,eye.z,1.);
  result.shade=vec4f(color,opacity);
  result.profile=vec4f(corner,gap);
  result.shape=vec4f(clearance,opacity*.34*smoothstep(1.,9.,trail/radius),0.,0.);
  ${prepare?`preparedOffset=vec4f(vec2f(axis.y,-axis.x)*radius,axis*trail);
  result.tyre=vec4f(center,0.);
  if(plane.w>0.){
    let normal=rotation(view)*vec3f(-plane.x,1.,-plane.y);
    result.shape=vec4f(result.shape.xy,normal.xy);
  }`:''}
  return result;
}`
}

function rainFragment(glass){
  return `fn rainFragment(shade:vec4f,profile:vec4f,shape:vec4f${glass?',chassis:vec4f,size:vec3f':''})->vec4f{
  let falloff=max(vec2f(0.),1.-profile.xy*profile.xy);
  let opacity=shade.a+profile.y*shape.y;
  var alpha=opacity*falloff.x*falloff.y*smoothstep(.015,.15,shape.x);
  alpha*=max(smoothstep(-.85,.85,profile.z),smoothstep(0.,.12,profile.w));
  ${glass?'if(chassis.w>.5){alpha*=smoothstep(0.,.014,glassClearance(chassis.xyz,size));}':''}
  return vec4f(shade.rgb,alpha);
}`
}
