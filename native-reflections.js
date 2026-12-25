import {wetTyreFlash} from './race-rain-lamp.js'
import {
  HalfFloatType, LinearMipmapLinearFilter, WebGLCubeRenderTarget, RenderTarget, DepthTexture,
  UnsignedIntType, Matrix4, Vector2, Vector3, Vector4, Plane, PerspectiveCamera, REVISION,
  Scene, OrthographicCamera, Mesh, BufferGeometry, Float32BufferAttribute, NodeMaterial, CodeNode, NodeUpdateType,
  NormalBlending, CustomBlending, ZeroFactor, OneFactor, Group, EqualDepth
} from 'three/webgpu'
import {
  Fn, attribute, bool, materialNormal, normalView, output, positionGeometry, positionWorld, texture, uniform, sampler, screenUV,
  cubeTexture, uv, vec2, vec3, vec4, wgslFn, wgsl, pmremTexture, reference, buffer, int, renderOutput
} from 'three/tsl'
import {nativeTrafficRays} from './ray-native-traffic.js'
import {rgbRadiance} from './native-radiance.js'
import {readOptics} from './race-optics-controls.js'
import {driveIrradianceWGSL} from './ray-drive-irradiance.js'
import {paintContactWGSL} from './ray-paint-contact.js'
import {facadeWGSL,facadeVectors} from './ray-buildings.js'
import {roadKeyWGSL,roadResolveWGSL,wetHighlightWGSL,wetMirrorWGSL,wetResponseWGSL} from './ray-wet-filter.js'
import {roadSky,roadSkyWGSL} from './ray-road-sky.js'
import {driveStrideWGSL} from './ray-drive-stride.js'
import {crownWGSL} from './ray-drive-crown.js'
import {mirrorTraceWGSL} from './ray-mirror.js'
import {rainCover,rainCoverWGSL} from './ray-rain-cover.js'
import {photoField} from './ray-photo.js'
import {photoFilterWGSL} from './ray-photo-filter.js'
import {rainfallWind} from './weather-cover.js'
import {consumed} from './gpu-features.ts'
import {circuitDrainageWGSL} from './monza-drainage.js'

const nativeDrainage=wgslFn(circuitDrainageWGSL)

const mirrorMaxLod=4

// The CPU ring buffer is shared with the tyre physics and remains in track coordinates.
export function applyNativeWater(material,layer){
  const {wake,relief,reliefCycles,frequency,roadSpan,writeMask,drain}=layer.native
  const gradient=attribute('pavementGradient','vec4')
  const station=uv().y.mul(roadSpan),shoulder=uv().x.mul(2).sub(1)
  const lateral=shoulder.mul(.5*roadSpan),frame=uniform(wake.frame)
  const drainage=gradient.x.abs().mul(-6).add(1).add(gradient.y.mul(shoulder).mul(5)).clamp(.37,1.29)
  const phase=uniform(frequency).mul(station).add(vec2(1.71,.61))
  const pool=phase.x.sin().mul(.54).add(phase.y.cos().mul(.46)).sub(.49).div(.51).saturate()
  const baseFilm=shoulder.mul(shoulder).mul(.24).add(.41).add(pool.mul(pool).mul(1.9)).mul(drainage)
  const film=(drain?nativeDrainage(baseFilm,station,shoulder,uniform(drain)):baseFilm).mul(gradient.z)
  const cycles=uniform(reliefCycles).mul(station.div(frame.x))
  const basin=texture(relief,vec2(lateral.div(72),cycles.x.add(lateral.mul(.004))).add(.33)).r
  const patch=texture(relief,vec2(cycles.y.sub(lateral.mul(.013)),lateral.div(18)).add(.71)).r
  const grain=texture(relief,vec2(lateral.div(5),cycles.z.add(lateral.mul(.056))).add(.14)).r
  const crests=basin.mul(.46).add(patch.mul(.34)).add(grain.mul(.2)).smoothstep(.32,.72)
  const gap=station.sub(frame.z).div(frame.x).add(.5).fract().sub(.5).mul(frame.x)
  const wakeCoord=vec2(uv().x,frame.w.add(gap).mul(frame.y))
  const trace=Fn(builder=>{
    const device=builder.renderer.backend.device
    if(!device?.features?.has('float32-filterable')||!builder.isAvailable('float32Filterable')){
      return texture(wake.texture,wakeCoord).r
    }
    const field=wake.rawTexture
    const gain=uniform(wake.rawScale).onRenderUpdate(()=>wake.rawScale)
    // Updates also run during asynchronous pipeline preparation. Only mark
    // the feature once the actual road draw sampled the filtered R32F field.
    gain.updateAfterType=NodeUpdateType.RENDER
    gain.updateAfter=({renderer})=>{
      if(renderer._compilationPromises||renderer.backend.device!==device)return
      const resource=renderer.backend.get(field)
      if(resource.format!=='r32float'||!resource.initialized)return
      consumed(device,'float32-filterable','湿路轮迹排水量插值')
      gain.updateAfterType=NodeUpdateType.NONE
    }
    return texture(field,wakeCoord).r.mul(gain).saturate()
  },'float')()
  const fade=gap.abs().mul(frame.y).smoothstep(.39,.49).oneMinus().mul(frame.w.greaterThan(0).select(1,0))
  const water=film.mul(trace.mul(fade).oneMinus())
  const standing=water.smoothstep(.24,1.8)
  const stone=crests.mul(water.smoothstep(1.6,2.7).mul(.55).oneMinus())
  material.colorNode=material.colorNode.mul(standing.mix(vec3(1),vec3(.68,.71,.74))).mul(standing.mul(stone).mul(.12).add(1))
  material.roughnessNode=standing.mix(material.roughnessNode,stone.mul(.128).add(.097))
  material.normalNode=standing.mul(stone.oneMinus()).mul(.82).mix(material.normalNode??materialNormal,normalView).normalize()
  const cover=gradient.w.mul(.76).oneMinus()
  material.aoNode=material.aoNode?material.aoNode.mul(cover):cover
  if(writeMask){
    const shine=material.roughnessNode.negate().add(.26).div(.163).saturate()
    material.outputNode=vec4(output.rgb,shine.mul(-.09).add(.24))
  }
}

function probeTarget(renderer,resolution){
  // Three r170's common CubeRenderTarget extends this same core type. Reserve
  // all mip levels before CubeCamera temporarily disables generation on faces 0-4.
  const target=new WebGLCubeRenderTarget(resolution,{type:HalfFloatType,
    generateMipmaps:true,minFilter:LinearMipmapLinearFilter})
  target.isCubeRenderTarget=true
  // The probes carry linear RGB radiance only. The wet mirror and screen
  // targets need coverage in alpha, so those stay RGBA16F on every adapter.
  rgbRadiance(renderer,target)
  renderer.initRenderTarget(target)
  return target
}

// ShadowNode consults the light itself in r170. The renderer flag alone
// would still redraw the same shadow for each of the six capture faces.
function reuseSunShadow(scene,draw){
  const shadow=scene.userData.sun?.shadow
  if(!shadow)return draw()
  const {autoUpdate,needsUpdate}=shadow
  shadow.autoUpdate=false
  shadow.needsUpdate=!shadow.map
  try{return draw()}finally{
    shadow.autoUpdate=autoUpdate
    shadow.needsUpdate=needsUpdate
  }
}

// The venue has already tested a batch's world sphere, padded extent and
// active instances in layers.test(). Reuse that result for auxiliary views
// before sorting. Leave nested roots, custom layers, shadow casters in a
// live shadow pass and non-identity transforms on Three's normal path.
function captureProjection(){
  const clip=new Matrix4(),center=new Vector4()
  const faces=Array.from({length:6},()=>[])
  let roots=null,eye=null,world=null,original=null,source=null,amount=0
  function project(root,camera,order,list){
    if(root!==world||camera!==eye)return original.call(this,root,camera,order,list)
    // Restore before descending so even nested renders use the real scene.
    this._projectObject=original
    if(!root.visible)return
    const children=roots&&root.children===source&&source.length===amount?roots:root.children
    clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    for(let i=0;i<children.length;i++){
      const item=children[i]
      if(!item.visible)continue
      const {layers,material}=item,probe=layers.probe
      if(!item.children.length&&item.isMesh&&!Array.isArray(material)){
        if(camera.userData.wetMirror&&material?.nativeRoadWater&&material.nativePavement)continue
        if(probe?.camera===camera&&layers.mesh===item&&layers.current&&!probe.shadows){
          if(!layers.test(camera.layers)||!material.visible)continue
          // current() is stamped only after the layer has established the
          // identity transform and checked the active camera's frustum.
          if(layers.current()){
            // Match r170's sort key, including its use of the geometry
            // centre for instanced meshes, independent of the active prefix.
            const geometry=item.geometry
            if(this.sortObjects){
              if(!geometry.boundingSphere)geometry.computeBoundingSphere()
              center.copy(geometry.boundingSphere.center).applyMatrix4(clip)
            }
            list.push(item,geometry,material,order,this.sortObjects?center.z:0,null)
            continue
          }
        }
      }
      original.call(this,item,camera,order,list)
    }
  }
  // For the six world-aligned 90 degree faces, test each rigid venue
  // sphere once against the cube. Inflate edge distances by sqrt(2) so
  // objects straddling face boundaries are offered to both cameras.
  function partition(scene,cube){
    const {position:origin,children}=cube
    if(cube.parent||cube.quaternion.w!==1||children.length!==6||children.some(axis=>Math.abs(axis.fov)!==90||
      axis.aspect!==1||axis.zoom!==1||axis.view?.enabled||axis.filmOffset||axis.far!==children[0].far))return
    source=scene.children;amount=source.length
    for(let i=0;i<amount;i++){
      const item=source[i],layers=item.layers,bounds=item.boundingSphere
      if(item.isInstancedMesh&&item.frustumCulled&&bounds&&!item.children.length&&layers.probe?.identity&&
         layers.mesh===item&&item.matrixWorld.equals(layers.probe.identity)){
        if(!item.visible)continue
        const x=bounds.center.x-origin.x,y=bounds.center.y-origin.y,z=bounds.center.z-origin.z
        const r=bounds.radius+.01,limit=children[0].far+r
        // A large batch can surround the eye. Each pair of side planes
        // tests only the transverse axes, never the signed depth itself.
        const side=Math.SQRT2*r,ax=Math.abs(x),ay=Math.abs(y),az=Math.abs(z)
        if(Math.max(ax,ay,az)>limit+side)continue
        const edgeX=Math.max(-r,Math.max(ay,az)-side)
        const edgeY=Math.max(-r,Math.max(ax,az)-side)
        const edgeZ=Math.max(-r,Math.max(ax,ay)-side)
        // WebGPU swaps the X faces relative to the WebGL camera.
        if(-x>=edgeX&&-x<=limit)faces[0].push(item)
        if( x>=edgeX&& x<=limit)faces[1].push(item)
        if( y>=edgeY&& y<=limit)faces[2].push(item)
        if(-y>=edgeY&&-y<=limit)faces[3].push(item)
        if( z>=edgeZ&& z<=limit)faces[4].push(item)
        if(-z>=edgeZ&&-z<=limit)faces[5].push(item)
      }else for(let face=0;face<6;face++)faces[face].push(item)
    }
  }
  function render(renderer,scene,camera,face){
    if(REVISION!=='170'||!renderer._projectObject||!renderer.backend?.isWebGPUBackend||!scene.isScene||scene.children.length<64)return renderer.render(scene,camera)
    const own=Object.hasOwn(renderer,'_projectObject')
    world=scene;eye=camera;original=renderer._projectObject;roots=faces[face]
    renderer._projectObject=project
    try{return renderer.render(scene,camera)}finally{
      if(own)renderer._projectObject=original
      else delete renderer._projectObject
      world=eye=original=roots=null
    }
  }
  function clear(){source=null;amount=0;for(const face of faces)face.length=0}
  return {partition,render,clear}
}

// r170 keys render lists, light nodes and per-object bindings by camera.
// Each face is submitted before the next one, so all six can share a view.
const probeViews=new WeakMap()
function captureProbe(renderer,scene,camera,start=0,end=6){
  if(camera.coordinateSystem!==renderer.coordinateSystem){
    camera.coordinateSystem=renderer.coordinateSystem
    camera.updateCoordinateSystem()
  }
  camera.updateMatrixWorld()
  let state=probeViews.get(camera)
  if(!state){
    const view=camera.children[0].clone(false)
    view.layers=camera.layers
    probeViews.set(camera,state={view,projection:captureProjection()})
  }
  const {view,projection}=state
  const target=camera.renderTarget
  renderer.xr.enabled=false
  function drawFaces(){
    if(renderer.backend?.isWebGPUBackend&&scene.children.length>=64)projection.partition(scene,camera)
    // Pair one of each axis per batch. A straight with many trackside
    // objects would otherwise put both long views into the second batch.
    for(let index=start;index<end;index++){
      const face=end-start===6?index:(index%3)*2+Number(index>=3)
      const axis=camera.children[face]
      view.up.copy(axis.up)
      view.position.setFromMatrixPosition(axis.matrixWorld)
      view.quaternion.setFromRotationMatrix(axis.matrixWorld)
      target.texture.generateMipmaps=face===5
      renderer.setRenderTarget(target,face,camera.activeMipmapLevel)
      projection.render(renderer,scene,view,face)
    }
  }
  try{reuseSunShadow(scene,drawFaces)}finally{projection.clear()}
  if(end===6&&target.texture.internalFormat==='rg11b10ufloat'){
    consumed(renderer.backend.device,'rg11b10ufloat-renderable','车漆 HDR 六面反射探针')
  }
}

// Entry and interval overlap for a road-relative slab. The gap in split
// bridges is real open sky. Test both spans instead of treating it as a roof.
const deckGeometry=wgsl(`
fn wetDeckSpan(base:vec2f,rate:vec2f,height:f32,rise:f32,tilt:vec3f,halfSize:vec2f)->vec2f{
  let cosine=inverseSqrt(vec2f(1.)+tilt.xy*tilt.xy);
  let scale=cosine.x*cosine.y;
  let local=vec3f((base+height*tilt.xy)*cosine,(height-dot(base,tilt.xy))*scale);
  let speed=vec3f((rate+rise*tilt.xy)*cosine,(rise-dot(rate,tilt.xy))*scale);
  let inv=select(vec3f(-1.),vec3f(1.),speed>=vec3f(0.))/max(abs(speed),vec3f(.00001));
  let center=-local*inv;
  let width=abs(inv)*vec3f(halfSize,tilt.z);
  let first=center-width;
  let last=center+width;
  let t=max(first.x,max(first.y,first.z));
  return vec2f(t,min(last.x,min(last.y,last.z))-t);
}
fn wetDeckIntersection(start:vec3f,direction:vec3f,extent:f32,axis:vec4f,tilt:vec3f)->vec2f{
  let side=vec2f(-axis.y,axis.x);
  let base=vec2f(dot(start.xz,axis.xy),dot(start.xz,side));
  let rate=vec2f(dot(direction.xz,axis.xy),dot(direction.xz,side));
  if(axis.w<0.){
    // The French arch is the upper sector of a cylinder of finite length.
    let origin=vec2f(base.y,start.y);
    let velocity=vec2f(rate.y,direction.y);
    let speed=dot(velocity,velocity);
    let approach=dot(origin,velocity);
    let disc=approach*approach-speed*(dot(origin,origin)-axis.z*axis.z);
    if(disc<=0.){return vec2f(0.,-1.);}
    let t=(sqrt(disc)-approach)/speed;
    return vec2f(t,min(extent-abs(base.x+t*rate.x),start.y+t*direction.y-.474*axis.z));
  }
  if(tilt.z>0.){
    if(axis.w<=0.){
      return wetDeckSpan(base,rate,start.y,direction.y,tilt,vec2f(extent,axis.z));
    }
    let delta=vec2f(.5*(extent+axis.w),0.);
    let halfSize=vec2f(.5*(extent-axis.w),axis.z);
    let a=wetDeckSpan(base-delta,rate,start.y,direction.y,tilt,halfSize);
    let b=wetDeckSpan(base+delta,rate,start.y,direction.y,tilt,halfSize);
    if(a.y>=0. && a.x>0. && (b.y<0. || b.x<=0. || a.x<b.x)){return a;}
    if(b.y>=0. && b.x>0.){return b;}
    return select(b,a,a.y>b.y);
  }
  let t=-start.y/direction.y;
  let hit=abs(base+rate*t);
  var edge=min(extent-hit.x,axis.z-hit.y);
  if(axis.w>0.){edge=min(edge,hit.x-axis.w);}
  return vec2f(t,edge);
}
`)

// The two probe eyes observe the same road, deck and barrier intersections.
// Solve these once per lobe. Store them by surface, before parallax or LOD.
const probeGeometry=wgslFn(`fn wetProbeGeometry(direction:vec3f,offset:vec3f,normal:vec3f,
    barrier:vec4f,limits:vec4f,taper:vec2f,bend:f32,shape:vec3f,deck:vec4f,axis:vec4f,
    tilt:vec3f,fence:vec2f)->mat3x3f{
  let down=-dot(direction,normal);
  let height=dot(offset,normal);
  let forward=vec2f(barrier.y,-barrier.x);
  let start=vec2f(dot(offset.xz,forward),dot(offset.xz,barrier.xy));
  let rate=vec2f(dot(direction.xz,forward),dot(direction.xz,barrier.xy));
  var opaqueDepth=18.;
  var roadDepth=0.;
  var overhead=vec3f(0.);
  var wall=vec3f(0.);
  if(down>.02){
    var reach=clamp(height/max(.02,down),.1,18.);
    if(reach<15. && dot(shape,shape)>1.e-10){
      let grade=dot(start,shape.xy)+shape.z;
      let change=dot(rate,shape.xy);
      let clearance=height-start.x*grade;
      let descent=down+rate.x*grade+start.x*change;
      let disc=descent*descent+4.*rate.x*change*clearance;
      let root=2.*clearance/max(.001,descent+sqrt(max(0.,disc)));
      reach=mix(reach,mix(18.,clamp(root,.1,18.),smoothstep(-.002,.001,disc)),
        smoothstep(.02,.09,down)*(1.-smoothstep(8.,15.,reach)));
    }
    opaqueDepth=reach;
    roadDepth=reach;
  }
  if(limits.w>0. && limits.w>height && down < -.05){
    let ceiling=(limits.w-height)/max(.05,-down);
    opaqueDepth=min(opaqueDepth,ceiling);
    overhead.x=ceiling;
  }
  if(deck.w>0. && direction.y>.1){
    let interval=wetDeckIntersection(offset-deck.xyz,direction,deck.w,axis,tilt);
    let travel=interval.x;
    let contact=smoothstep(-.42,.18,interval.y)*smoothstep(.1,.4,direction.y)*smoothstep(.1,1.,travel)*
      (1.-smoothstep(16.,24.,travel))*smoothstep(-.16,0.,opaqueDepth-travel);
    overhead.y=travel;
    overhead.z=contact;
    opaqueDepth=min(opaqueDepth,max(.1,travel)+(1.-contact)*18.);
  }
  if(barrier.w>0. && abs(rate.y)>.02){
    let side=sign(rate.y);
    let slope=select(taper.x,taper.y,side>0.);
    let gap=barrier.w-side*(barrier.z+start.y);
    let cosine=inverseSqrt(1.+slope*slope);
    let width=(gap+slope*start.x)*cosine;
    let lead=(start.x-slope*gap)*cosine;
    let approach=(abs(rate.y)-slope*rate.x)*cosine;
    let along=(rate.x+slope*abs(rate.y))*cosine;
    var distanceToWall=width/max(.02,approach);
    var contact=smoothstep(.02,.12,approach);
    if(abs(bend)>.0001 && approach>.2 && width>.08){
      // Stable near root of the offset rail circle, including tapered walls.
      let curvature=side*bend/max(.25,1.-bend*side*barrier.w);
      let linear=approach+curvature*(width*approach-lead*along);
      let term=2.*width+curvature*(width*width+lead*lead);
      let disc=linear*linear-curvature*dot(direction.xz,direction.xz)*term;
      let divisor=linear+sqrt(max(0.,disc));
      distanceToWall=term/max(.02,divisor);
      contact=smoothstep(.001,.045,disc)*smoothstep(.02,.12,divisor);
    }
    let post=start+rate*distanceToWall;
    let rise=post.x*(dot(post,shape.xy)+shape.z)*(1.-smoothstep(8.,15.,abs(post.x)));
    let above=(height-down*distanceToWall-rise)/max(.45,normal.y);
    let top=select(limits.x,limits.y,side>0.);
    let meshTop=mix(top,limits.z,select(fence.x,fence.y,side>0.));
    let solid=1.-smoothstep(top-.12,top+.12,above);
    if(distanceToWall>.01 && above>0. && solid*contact>.001){
      opaqueDepth=min(opaqueDepth,distanceToWall+(1.-solid*contact)*18.);
    }
    let weight=smoothstep(.08,.5,width)*smoothstep(.2,.62,approach)*(1.-smoothstep(9.,16.,distanceToWall))*
      smoothstep(0.,.23,above)*max(solid,.29*(1.-smoothstep(meshTop-.25,meshTop+.04,above)))*
      contact*smoothstep(-.16,0.,opaqueDepth-distanceToWall);
    wall=vec3f(max(.1,distanceToWall),weight,0.);
  }
  let surface=select(opaqueDepth,-opaqueDepth,down>.035 && opaqueDepth==roadDepth);
  return mat3x3f(vec3f(down,roadDepth,surface),overhead,wall);
}`,[deckGeometry])

// abs(w) is the nearest opaque distance in metres. A negative value marks
// pavement. Rival and building tests can still replace this hit per eye.
const probeDirection=wgslFn(`fn wetProbeRay(geometry:mat3x3f,direction:vec3f,offset:vec3f,
    correction:vec3f,eye:vec3f)->vec4f{
  let down=geometry[0].x;
  let surface=geometry[0].z;
  let overhead=geometry[1];
  let wall=geometry[2];
  var lookup=direction;
  if(abs(down)<.32){
    lookup=mix(direction,normalize(direction*13.+correction),.65*(1.-smoothstep(.025,.32,abs(down))));
  }
  if(down>.045){
    lookup=mix(lookup,normalize(direction*geometry[0].y+correction),smoothstep(.045,.32,down));
  }
  if(overhead.x>0.){
    let weight=smoothstep(.21,.49,-down)*(1.-smoothstep(12.,23.,overhead.x));
    lookup=mix(lookup,normalize(direction*overhead.x+correction),weight);
  }
  if(overhead.z>0.){
    let weight=overhead.z*(1.-smoothstep(6.,17.,length(eye)));
    let hit=offset+direction*overhead.y-eye;
    if(dot(hit,hit)>.000001){lookup=mix(lookup,normalize(hit),weight);}
  }
  if(wall.y>0.){lookup=mix(lookup,normalize(direction*wall.x+correction),wall.y);}
  if(dot(lookup,lookup)<.000001){return vec4f(direction,surface);}
  return vec4f(normalize(lookup),surface);
}`)

// A cone from the paint and one from the probe subtend different angles
// at the same road patch. The area Jacobian is (travel / range)^2 times
// the ratio of the projected cosines. Use its square root for mip width.
const probeFootprint=wgslFn(`fn wetProbeFootprint(road:f32,direction:vec3f,correction:vec3f,normal:vec3f)->f32{
  if(road<=0. || road>=15.){return 1.;}
  let down=-dot(direction,normal);
  let hit=direction*road+correction;
  let invRange=inverseSqrt(max(.01,dot(hit,hit)));
  let cosine=clamp(-dot(hit,normal)*invRange,0.,1.);
  let scale=road*invRange*sqrt(cosine/max(.045,down));
  let weight=smoothstep(.045,.32,down)*(1.-smoothstep(8.,15.,road));
  return mix(1.,clamp(scale,.18,1.8),weight);
}`)

// Use the two nearest captured rivals. Keep the clip planes in the same
// body frame as reflection-hulls, including the diagonal roof and side cuts.
const poseFields=['center','localFrame','captured','samplePosition','low','high','sumLow','sumHigh','diffLow','diffHigh',
  'clipMin','clipMax','wing']
const poseStride=poseFields.length+12 // four hubs, four steering axes and four packed roof profiles
class ProbeTraffic extends CodeNode{
  constructor(fields,first,second){
    super('',[],'wgsl')
    const count=4*poseStride+facadeVectors
    const data=new Float32Array(count*4)
    const targets=[first,second]
    this.poses=buffer(data,'vec4',count).onRenderUpdate(()=>{
      let index=0
      for(const target of targets){
        const current=fields.probeAfter.value===target.texture
        const both=fields.probeBefore.value===fields.probeAfter.value
        const active=current?(both||fields.probeMix.value>0.):(!both&&fields.probeMix.value<1.)
        if(!active){
          data[index+3]=data[index+4*poseStride+3]=0
          index+=8*poseStride
          continue
        }
        const poses=current?fields.trafficAfter.value:fields.trafficBefore.value
        for(const pose of poses){
          if(pose.center.w<.5){data[index+3]=0;index+=4*poseStride;continue}
          const begin=index
          for(const field of poseFields){
            pose[field].toArray(data,index)
            index+=4
          }
          // The broad-phase maximum has one spare lane for the dynamic
          // ray budget. Never mutate the sampled car pose to set that flag.
          data[begin+11*4+3]=fields.rayPressure.value
          for(const hub of pose.hubs){hub.toArray(data,index);index+=4}
          for(const axis of pose.axes){axis.toArray(data,index);index+=4}
          for(const row of pose.crown){row.toArray(data,index);index+=4}
        }
      }
      // Slot four is shared by both capture times. Geometry is static, but
      // its coordinates are relative to the car's current road position.
      for(const box of fields.facadeBoxes.value){box.toArray(data,index);index+=4}
    })
  }
  generate(builder){
    this.code=`fn wetPose(slot:i32,index:i32)->vec4f{return ${this.poses.build(builder)}[slot*${poseStride}+index];}`
    return super.generate(builder)
  }
}

const trafficGeometry=wgsl(`
fn wetRotate(rotation:vec4f,point:vec3f)->vec3f{
  return point+2.*cross(rotation.xyz,cross(rotation.xyz,point)+rotation.w*point);
}
fn wetSlabs(p:vec3f,v:vec3f,lower:vec3f,upper:vec3f,segment:vec2f)->vec2f{
  let divisor=select(vec3f(-1.),vec3f(1.),v>=vec3f(0.))*max(abs(v),vec3f(.000001));
  let first=(lower-p)/divisor;
  let last=(upper-p)/divisor;
  let near=min(first,last);
  let far=max(first,last);
  return vec2f(max(segment.x,max(near.x,max(near.y,near.z))),min(segment.y,min(far.x,min(far.y,far.z))));
}
${nativeTrafficRays}
${crownWGSL}
`)

function trafficLookup(fields,first,second){
  const shared=[new ProbeTraffic(fields,first,second),trafficGeometry]
  const facade=wgslFn(facadeWGSL,shared)
  const traffic=wgslFn(`fn wetTraffic(lookup:vec4f,direction:vec3f,offset:vec3f,size:vec3f,slot:i32,eye:vec3f,face:vec3f)->vec4f{
    var result=lookup.xyz;
    let opaqueDepth=face.z;
    if(face.y>0.){
      let weight=face.y*(1.-smoothstep(7.,19.,length(eye)));
      let hit=offset+direction*face.x-eye;
      if(dot(hit,hit)>.000001){result=mix(result,normalize(hit),weight);}
    }
    let nearest=min(8.,opaqueDepth+.03);
    var nearDepth=nearest;
    var front=vec4f(0.);
    var back=vec4f(0.);
    for(var i=slot;i<slot+2;i++){
      let center=wetPose(i,0);
      if(center.w<.5){continue;}
      let rotation=wetPose(i,1);
      let local=wetRotate(rotation,offset-center.xyz);
      let velocity=wetRotate(rotation,direction);
      // Never use the occluder as the far chord endpoint. A nearby wall
      // would then eat into the silhouette of a car directly in front of it.
      var span=vec2f(0.,18.);
      if(center.w>1.5){
        let p=local+vec3f(0.,size.y,0.);
        let clipMin=wetPose(i,10);
        let clipMax=wetPose(i,11);
        let bounds=wetSlabs(p,velocity,clipMin.xyz-.002,clipMax.xyz+.002,vec2f(0.,nearest));
        if(bounds.x>=bounds.y){continue;}
        let low=wetPose(i,4);
        let high=wetPose(i,5);
        span=wetShell(p,velocity,low,high,wetPose(i,6),wetPose(i,7),wetPose(i,8),wetPose(i,9));
        // x holds the closest component distance; y is a coverage chord
        // rescaled for the different thickness of the wing, floor and tyres.
        var component=vec2f(nearest,0.);
        let wing=wetPose(i,12);
        if(wing.w>0.){
          let plate=wetPlate(p,velocity,wing);
          if(plate.x>.025 && plate.x<min(plate.y,component.x)){
            component=vec2f(plate.x,18.*(plate.y-plate.x));
          }
          if(span.x<span.y){span.x=wetRearGap(p,velocity,wing,high,span);}
        }
        if(span.x<span.y){span.x=wetCrownEntry(i,p,velocity,span,low.xyz,high.xyz,clipMax.w);}
        let halfWidth=(low.w%4096.)*.0005;
        let halfLength=floor(low.w/4096.)*.001;
        let station=(high.w%4096.-2048.)*.0005;
        let bottom=floor(high.w/4096.)*.0001;
        let trayLow=vec3f(-halfWidth,bottom,station-halfLength);
        let trayHigh=vec3f(halfWidth,bottom+(center.w-2.)*.0001,station+halfLength);
        let tray=wetSlabs(p,velocity,trayLow,trayHigh,vec2f(0.,8.));
        if(tray.x<min(tray.y,component.x)){component=vec2f(tray.x,3.*(tray.y-tray.x));}
        let wheelRange=8.-1.5*clipMax.w;
        let rayLow=p.y+velocity.y*select(bounds.x,bounds.y,velocity.y<0.);
        if(bounds.x<wheelRange && rayLow<=clipMin.w+.002){
          for(var j=0;j<4;j++){
            let hub=wetPose(i,13+j);
            if(hub.w==0.){continue;}
            let packedAxis=wetPose(i,17+j);
            let axisX=select(packedAxis.x,sqrt(max(0.,1.-dot(packedAxis.yz,packedAxis.yz))),packedAxis.x>1.);
            let axis=vec3f(axisX,packedAxis.yz);
            let width=(-packedAxis.w%2048.)/4096.;
            let code=abs(hub.w);
            let radius=select(code,(code%4096.)/4096.,code>1.);
            if(span.x<min(span.y,component.x)){
              span.x=wetWheelOpening(p,velocity,hub.xyz,radius,axis,width,packedAxis.x,span);
            }
            if(hub.w<0.){continue;}
            let relative=p-hub.xyz;
            let nearestPoint=relative+velocity*clamp(-dot(relative,velocity),0.,component.x);
            let drop=floor(code/4096.);
            let tyreWidth=width+floor(drop/64.)*.0005;
            if(dot(nearestPoint,nearestPoint)>radius*radius+tyreWidth*tyreWidth){continue;}
            var tyre=wetCylinder(relative,velocity,axis,tyreWidth,radius,vec2f(0.,8.));
            if(tyre.x>=min(tyre.y,component.x)){continue;}
            if(code>1.){
              let rim=floor(-packedAxis.w/2048.)*.0001;
              tyre=wetFootprint(relative,velocity,wetPose(i,3).w,radius,drop,axis,width,rim,tyre);
            }
            if(tyre.x<min(tyre.y,component.x)){component=vec2f(tyre.x,3.*(tyre.y-tyre.x));}
          }
        }
        if(span.x>=min(span.y,component.x)){span=vec2f(component.x,component.x+component.y);}
      }else{
        // Standalone previews may have a simulated pose without a mesh.
        // Use the same ellipsoid and coverage as the WebGL path.
        let start=local/size;
        let rate=velocity/size;
        let speed=dot(rate,rate);
        let mid=-dot(start,rate)/speed;
        if(mid<=0.){continue;}
        let closest=start+mid*rate;
        let chord=1.-dot(closest,closest);
        if(chord<=0.){continue;}
        let entry=mid-sqrt(chord/speed);
        span=vec2f(entry,entry+chord);
      }
      if(span.x<=.04 || span.x>=min(span.y,nearest)){continue;}
      let weight=smoothstep(0.,.24,span.y-span.x)*smoothstep(.04,.4,span.x)*(1.-smoothstep(4.5,8.,span.x))*
        smoothstep(-.03,.16,opaqueDepth-span.x);
      let hit=local+velocity*span.x;
      let captured=wetRotate(wetPose(i,2),hit)+wetPose(i,3).xyz;
      if(dot(captured,captured)<.000001){continue;}
      let sampleHit=vec4f(normalize(captured),weight);
      // Captured centres are sorted by the car's position, not by this
      // fragment's actual entry distance. Blend both antialiased edges.
      if(span.x<nearDepth){
        back=front;front=sampleHit;nearDepth=span.x;
      }else{back=sampleHit;}
    }
    result=mix(result,back.xyz,back.w);
    result=mix(result,front.xyz,front.w);
    let road=select(0.,opaqueDepth,-lookup.w==opaqueDepth && max(front.w,back.w)<.01);
    if(dot(result,result)<.000001){return vec4f(direction,road);}
    return vec4f(normalize(result),road);
  }`,shared)
  return {facade,traffic}
}

class DriveIrradiance extends CodeNode{
  constructor(samples){
    super('',[],'wgsl')
    const data=new Float32Array(18*4)
    this.field=buffer(data,'vec4',18).onRenderUpdate(()=>{
      for(let i=0;i<18;i++)samples[i].toArray(data,i*4)
    })
  }
  generate(builder){
    this.code='fn driveBounce(i:i32)->vec4f{return '+this.field.build(builder)+'[i];}'
    return super.generate(builder)
  }
}
const photoRadiance=wgslFn(photoFilterWGSL)
const groundVisibility=wgslFn(paintContactWGSL)
function paintProbe(renderer,fields,first,second){
  // Each material builds its own shader, but a single buffer node packs the
  // poses once per render, including cars with many separate clearcoat panels.
  const {facade,traffic}=trafficLookup(fields,first,second)
  const irradiance=fields.bounceSamples?wgslFn(driveIrradianceWGSL,[new DriveIrradiance(fields.bounceSamples.value)]):null
  const liveFields=new Map()
  function live(name){
    let value=liveFields.get(name)
    if(!value){
      value=uniform(fields[name].value).onRenderUpdate(()=>fields[name].value)
      liveFields.set(name,value)
    }
    return value
  }
  const center=live('roadCenter'),resolution=fields.probeResolution.value
  const amount=uniform(0).onRenderUpdate(()=>{
    if(fields.probeBefore.value===fields.probeAfter.value)return +(fields.probeAfter.value===second.texture)
    return fields.probeAfter.value===second.texture?fields.probeMix.value:1-fields.probeMix.value
  })
  const captures=[first,second].map(target=>{
    const pose=(before,after)=>uniform(new Vector3()).onRenderUpdate(()=>
      fields.probeAfter.value===target.texture?fields[after].value:fields[before].value)
    return {target,eye:pose('previousEye','latestEye').sub(center),shift:pose('beforeShift','afterShift')}
  })
  return (material,source)=>{
    if(!material){
      material=renderer.library.fromMaterial(source)
      if(material){
        delete material._listeners
        delete material.onBeforeCompile
        delete material.onBeforeRender
        delete material.customProgramCacheKey
      }
    }
    if(!material)return null
    delete material.nativePaintProbe
    const field=photoField(source)
    // Keep the two texture bindings distinct even during the first capture.
    // Only switch the blend direction and pose uniforms when the targets swap.
    material.envNode=Fn(builder=>{
      const direction=builder.context.getUV(),rough=builder.context.getTextureLevel()
      const sky=builder.scene.environmentNode??(builder.scene.environment?pmremTexture(builder.scene.environment,direction,rough):vec3(0))
      const offset=positionWorld.sub(center)
      if(rough.isConstNode&&rough.value===1){
        if(!irradiance)return sky
        return irradiance(sky,direction,offset,live('bounceRotation'),live('bounceExtent'),
          reference('environmentIntensity','float',builder.scene))
      }
      const normal=live('roadNormal')
      const geometry=probeGeometry(direction,offset,normal,
        live('barrierFrame'),live('barrierLimits'),live('wallTaper'),live('roadBend'),live('pavementShape'),
        vec4(live('deckOrigin').xyz.sub(center),live('deckOrigin').w),live('deckAxis'),
        live('deckShape'),live('fenceCoverage')).toVar()
      const face=facade(direction,offset,geometry).toVar()
      function sample({target,eye,shift}){
        const correction=offset.sub(normal.mul(1.05)).add(shift)
        const rayAtRoad=probeDirection(geometry,direction,offset,correction,eye)
        const hit=traffic(rayAtRoad,direction,offset,live('trafficSize'),int(target===first?0:2),eye,face)
        const ray=hit.xyz
        // Match the angular area of the cube texels, including at seams.
        const axis=ray.abs(),major=axis.x.max(axis.y).max(axis.z)
        const density=major.mul(major).mul(major).inverseSqrt().mul(resolution)
        const dx=ray.dFdx(),dy=ray.dFdy()
        const footprint=dx.dot(dx).max(dy.dot(dy)).sqrt().mul(density).mul(.5)
        const cone=probeFootprint(hit.w,direction,correction,normal)
        const lod=footprint.max(rough.mul(rough).mul(density).mul(cone).add(1)).log2()
        return vec4(cubeTexture(target.texture,ray,lod).rgb,hit.w)
      }
      // TSL select emits control flow. The blend is uniform across a draw,
      // so derivatives remain valid while the inactive cubemap costs no ray.
      const before=amount.lessThan(1).select(sample(captures[0]),vec4(0))
      const after=amount.greaterThan(0).select(sample(captures[1]),vec4(0))
      let local=amount.mix(before.xyz,after.xyz)
      if(fields.groundMap){
        const shade=texture(fields.groundMap.value,screenUV)
        const coverage=amount.mix(before.w.mul(10).min(1),after.w.mul(10).min(1))
        local=local.mul(groundVisibility(offset,direction,rough,before.w.max(after.w),coverage,live('roadNormal'),
          live('groundFrame'),live('groundSize'),live('groundLift'),shade,sampler(shade)))
      }
      if(field){
        const environment=cubeTexture(fields.probeAfter.value,direction)
        local=photoRadiance(local,direction,offset,rough,texture(field.texture,screenUV),uniform(field.clip),uniform(field.frame),
          environment,sampler(environment),live('probeResolution'))
      }
      const intensity=reference('environmentIntensity','float',builder.scene).max(.05)
      return rough.smoothstep(.24,.6).oneMinus().mul(.94).mix(sky,local.mul(1.06).div(intensity))
    },'vec3')()
    return material
  }
}

// The second view supplies the underside of cars, the backs of lamps and
// trackside geometry outside the main frustum. Clip below the local road
// plane in WebGPU's [0,w] clip volume. Reuse the transformed scene graph.
function roadMirror(renderer){
  const camera=new PerspectiveCamera(),plane=new Plane(),point=new Vector3(),normal=new Vector3()
  camera.userData.wetMirror=true
  camera.userData.wetMirrorNormal=normal
  const direction=new Vector3(),clip=new Vector4(),corner=new Vector4(),matrix=new Matrix4()
  const lastView=new Matrix4(),lastProjection=new Matrix4(),lastSun=new Matrix4()
  const previousClip=new Matrix4(),lastLens=new Matrix4(),lastNormal=new Vector3(),lastEye=new Vector3()
  const centers=[],offset=new Vector3(),eye=new Vector3()
  const extent=new Vector2()
  // Start with the usual chase-camera crop during shader warmup. A later
  // resize can use the measured horizon of a taller driver view.
  let saved=null,drawObject=null,sceneToRender=null,horizon=.36,pixelBound=0
  function compatibleLens(current){
    const now=current.elements,then=lastLens.elements
    // A change of driver display or near plane must cut history. Small FOV
    // changes from speed and single-pixel temporal jitter are reprojected.
    return now[10]===then[10]&&now[14]===then[14]&&
      Math.abs(now[0]-then[0])<.015&&Math.abs(now[5]-then[5])<.015&&
      Math.abs(now[8]-then[8])<.005&&Math.abs(now[9]-then[9])<.005
  }
  function mirrorHeight(){
    const alignment=1<<mirrorMaxLod
    // A level onboard camera has more empty space above the mirrored road
    // than a low chase camera. Keep room for oblique rays and filter taps.
    const wide=Math.floor(extent.y*3/(8*alignment))*alignment
    if(horizon>=wide/extent.y+.065)return extent.y-wide
    const skip=Math.floor(extent.y/(4*alignment))*alignment
    if(horizon>=skip/extent.y+.04)return extent.y-skip
    if(horizon>=.20)return extent.y-Math.floor(skip/(2*alignment))*alignment
    return extent.y
  }
  function resize(target,reference){
    if(extent.equals(reference))return
    saved=null
    extent.copy(reference)
    // The highest sampled LOD occurs at water=0, using the uncropped
    // mirror height. Trilinear filtering needs the next integer level.
    const limit=Math.min(mirrorMaxLod,Math.ceil(Math.log2(Math.max(1,.005*extent.y))))
    const height=mirrorHeight()
    // Distinct reference sizes can produce identical cropped dimensions.
    if(target.width===extent.x&&target.height===height&&target.texture.userData.maxMipLevel!==limit)target.dispose()
    target.texture.userData.maxMipLevel=limit
    target.setSize(extent.x,height)
  }
  function crop(target,projection){
    // At infinity the road plane is n dot (x,y,-1) = 0. Use the highest
    // horizon across both image edges, including roll and lens offsets.
    const {x,y,z}=plane.normal
    const slope=x/projection[0]
    horizon=y>=-.001?0:.5*(1+projection[9]-projection[5]*(z-slope*projection[8]-Math.abs(slope))/y)
    if(target.height===extent.y)return
    const skipped=1-target.height/extent.y
    if(horizon<skipped+(skipped>.25?.065:.04)){
      saved=null
      target.setSize(extent.x,mirrorHeight())
      if(target.height===extent.y)return
    }
    const scale=extent.y/target.height
    projection[5]*=scale
    projection[9]=1+(projection[9]-1)*scale
  }
  // Bound the projected diameter of a static mesh with a sphere. The
  // Frobenius norm also covers shear from non-uniform parent transforms.
  // Keep emissive, transparent, animated and instanced draws intact.
  function tinyDetail(object,geometry,material){
    const sphere=geometry.boundingSphere
    if(!sphere||!object.frustumCulled||!object.isMesh||object.isInstancedMesh||object.isBatchedMesh||
       geometry.isInstancedBufferGeometry||object.isSkinnedMesh||object.morphTargetInfluences||object.boundingSphere||
       !material.isMeshStandardMaterial||material.transparent||material.emissiveMap||material.displacementMap||
       material.emissive?.r||material.emissive?.g||material.emissive?.b)return false
    const model=object.matrixWorld,m=model.elements
    offset.copy(sphere.center).applyMatrix4(model).sub(camera.position)
    const view=camera.matrixWorld.elements
    const z=-(offset.x*view[8]+offset.y*view[9]+offset.z*view[10])
    if(z<2)return false
    const scale=m[0]*m[0]+m[1]*m[1]+m[2]*m[2]+m[4]*m[4]+m[5]*m[5]+m[6]*m[6]+m[8]*m[8]+m[9]*m[9]+m[10]*m[10]
    const radius2=sphere.radius*sphere.radius*scale,depth2=z*z
    // For r < .01 z the closest point has depth at least .99 z. Include
    // the full off-axis slope so the corners of a wide lens stay covered.
    return radius2<.0001*depth2&&radius2*offset.lengthSq()*pixelBound<.9801*depth2*depth2
  }
  // The mirror camera must not see the wet road that is being shaded. Its
  // self-intersection can expose a hard bank seam in the reflected backdrop.
  function drawMirror(object,world,view,geometry,material,group,lights,pass){
    if(view===camera){
      if(material.nativeRoadWater&&material.nativePavement)return
      if(pixelBound&&tinyDetail(object,geometry,material))return
    }
    return drawObject.call(renderer,object,world,view,geometry,material,group,lights,pass)
  }
  const mirrorProjection=captureProjection()
  function drawScene(){return mirrorProjection.render(renderer,sceneToRender,camera)}
  function render(scene,target,pressure){
    sceneToRender=scene
    const lens=camera.projectionMatrix.elements
    const focal=Math.max(target.width*Math.abs(lens[0]),target.height*Math.abs(lens[5]))
    pixelBound=pressure>=2?(focal/(.35+.15*pressure))**2:0
    const previous=renderer.getRenderObjectFunction()
    const parent=drawObject
    if(previous!==drawMirror)drawObject=previous??renderer.renderObject
    renderer.setRenderObjectFunction(drawMirror)
    try{
      reuseSunShadow(scene,drawScene)
    }finally{
      renderer.setRenderObjectFunction(previous)
      drawObject=parent
      sceneToRender=null
    }
  }
  function tailLit(sim,index){
    const vehicle=index?sim.rivals?.[index-1]:sim
    if((vehicle?.car??sim.car)?.type==='F')return wetTyreFlash(vehicle?.wheels,sim.clock)
    return index?!!vehicle?.braking:sim.brake>.08
  }
  function stableAxes(current,prior){
    const now=current.elements,then=prior.elements
    // Test the up axis as well as the optical axis. A change of roll leaves
    // the latter unchanged, particularly in banked corners.
    return now[8]*then[8]+now[9]*then[9]+now[10]*then[10]>=.99985&&
      now[4]*then[4]+now[5]*then[5]+now[6]*then[6]>=.99985
  }
  // A fixed world threshold lets a nearby tail lamp slide many reflected
  // pixels. Include changes in orientation at a typical 2.5 m overhang as
  // well as motion of the chassis origin. Stop before a full texel of drift.
  function stableRig(current,prior,limit2){
    const a=current.elements,b=prior.elements
    const translation=(a[12]-b[12])**2+(a[13]-b[13])**2+(a[14]-b[14])**2
    if(translation>limit2)return false
    let rotation=0
    for(let i=0;i<12;i+=4)rotation+=(a[i]-b[i])**2+(a[i+1]-b[i+1])**2+(a[i+2]-b[i+2])**2
    return translation+rotation*6.25<=limit2
  }
  function reusable(scene,view,sim,clock,vehicles,target,pressure,open){
    if(!saved||!sim?.started||saved.scene!==scene||saved.sim!==sim)return false
    if(saved.reset!==sim.resetSerial||saved.visible!==vehicles[0]?.root.visible||saved.layers!==view.layers.mask)return false
    if(saved.cameraSerial!==sim.cameraSerial||saved.sky!==scene.background||saved.brightness!==scene.backgroundIntensity)return false
    if(saved.width!==target.width||saved.height!==target.height||saved.textureVersion!==target.texture.version)return false
    if(saved.pressure!==pressure||saved.sun!==scene.userData.sun||saved.count!==vehicles.length)return false
    const elapsed=clock-saved.clock
    const stationary=elapsed===0
    // Under sustained load an unobstructed onboard view can borrow one
    // static-scene mirror. The live main-view depth still owns SSR. A visible
    // player, nearby moving vehicle or portal requires a fresh virtual view.
    const hold=!stationary&&pressure>=3&&open&&saved.open&&!saved.held&&vehicles[0]?.root.visible===false
    if(stationary){
      if(!lastView.equals(view.matrixWorld)||!lastProjection.equals(camera.projectionMatrix)||
        (saved.sun&&!lastSun.equals(saved.sun.matrixWorld)))return false
    }else{
      if(pressure<2||!(elapsed>0&&elapsed<=pressure*.015))return false
      if(!(hold?compatibleLens(view.projectionMatrix):lastLens.equals(view.projectionMatrix))||
          lastNormal.dot(normal)<.99998||!stableAxes(view.matrixWorld,lastView))return false
    }
    const travel=stationary?0:.035*pressure
    const limit=hold?.68*pressure:travel
    if(!stationary&&eye.setFromMatrixPosition(view.matrixWorld).distanceToSquared(lastEye)>limit*limit)return false
    const lens=camera.projectionMatrix.elements
    const focal=.5*Math.max(target.width*Math.abs(lens[0]),target.height*Math.abs(lens[5]))
    for(let index=0;index<vehicles.length;index++){
      const {root,body}=vehicles[index],center=centers[index]
      if(!center||center.root!==root||center.visible!==root.visible||center.bodyVisible!==body?.visible)return false
      if(!root.visible)continue
      if(center.braking!==tailLit(sim,index))return false
      // Track the rig root as well as the sprung body: callers may hand over a
      // body that is not parented under the root.
      const pose=(body??root).matrixWorld,base=root.matrixWorld
      if(center.pose.equals(pose)&&center.base.equals(base))continue
      if(stationary)return false
      const range2=Math.min(center.origin.distanceToSquared(lastEye),offset.setFromMatrixPosition(base).distanceToSquared(eye))
      if(hold&&range2>42**2)continue
      const tolerance=Math.min(travel,.7*Math.max(.25,Math.sqrt(range2)-2.5)/focal)
      if(!stableRig(pose,center.pose,tolerance*tolerance)||
          (pose!==base&&!stableRig(base,center.base,tolerance*tolerance)))return false
    }
    if(!stationary){
      matrix.multiplyMatrices(previousClip,view.matrixWorld)
      saved.held=hold
    }else saved.held=false
    return true
  }
  function remember(scene,view,sim,clock,vehicles,target,pressure,open){
    if(!sim?.started){saved=null;return}
    lastView.copy(view.matrixWorld)
    lastProjection.copy(camera.projectionMatrix)
    if(scene.userData.sun)lastSun.copy(scene.userData.sun.matrixWorld)
    saved??={}
    saved.scene=scene;saved.sim=sim;saved.clock=clock;saved.reset=sim.resetSerial
    saved.cameraSerial=sim.cameraSerial;saved.sky=scene.background;saved.brightness=scene.backgroundIntensity
    saved.held=false;saved.open=open
    saved.visible=vehicles[0]?.root.visible;saved.layers=view.layers.mask
    saved.width=target.width;saved.height=target.height;saved.textureVersion=target.texture.version
    saved.pressure=pressure;saved.count=vehicles.length
    saved.sun=scene.userData.sun
    previousClip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    lastLens.copy(view.projectionMatrix)
    lastNormal.copy(normal)
    lastEye.setFromMatrixPosition(view.matrixWorld)
    for(let index=0;index<vehicles.length;index++){
      const {root,body}=vehicles[index]
      const center=centers[index]??={pose:new Matrix4(),base:new Matrix4(),origin:new Vector3()}
      center.pose.copy((body??root).matrixWorld)
      center.base.copy(root.matrixWorld)
      center.origin.setFromMatrixPosition(center.base)
      center.root=root;center.visible=root.visible;center.bodyVisible=body?.visible
      center.braking=tailLit(sim,index)
    }
  }
  function update(view,sim,rig,target){
    const road=sim?.road
    if(road&&Number.isFinite(road.grade)&&Number.isFinite(road.bank)){
      const pitch=road.grade/Math.sqrt(Math.max(.001,1-road.grade*road.grade))
      normal.set(road.rx*road.bank-road.rz*pitch,1,road.rz*road.bank+road.rx*pitch).normalize()
      point.set(road.x,road.y,road.z)
    }else{
      normal.set(0,1,0)
      point.set(0,0,0)
      if(rig){normal.applyQuaternion(rig.root.quaternion);point.copy(rig.root.position)}
    }
    plane.setFromNormalAndCoplanarPoint(normal,point)
    camera.position.setFromMatrixPosition(view.matrixWorld)
    const height=plane.distanceToPoint(camera.position)
    if(height<=.01)return false
    camera.userData.wetMirrorHeight=height
    camera.position.addScaledVector(normal,-2*height)
    direction.set(0,0,-1).transformDirection(view.matrixWorld).reflect(normal)
    camera.up.set(0,1,0).transformDirection(view.matrixWorld).reflect(normal)
    camera.lookAt(direction.add(camera.position))
    camera.layers.mask=view.layers.mask
    camera.coordinateSystem=view.coordinateSystem
    camera.near=view.near;camera.far=view.far
    camera.fov=view.fov;camera.aspect=view.aspect
    camera.updateMatrixWorld()
    camera.projectionMatrix.copy(view.projectionMatrix)
    // Reflection reverses the camera's right axis. Keep asymmetric lenses
    // centred on the same target, with 2% guard on each side for ripples.
    const projection=camera.projectionMatrix.elements
    projection[0]*=.96;projection[5]*=.96
    projection[8]*=-.96;projection[9]*=.96
    plane.constant-=.015
    plane.applyMatrix4(camera.matrixWorldInverse)
    // When the road falls away beneath the chase camera the foreground
    // projects past the lower edge. Borrow unused sky without changing LOD.
    projection[9]-=.05*Math.min(1,Math.max(0,(-plane.normal.y-.8)*10))
    crop(target,projection)
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    clip.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant)
    corner.set(Math.sign(clip.x),Math.sign(clip.y),1,1).applyMatrix4(camera.projectionMatrixInverse)
    const divisor=clip.dot(corner)
    if(divisor<1e-6)return false
    clip.multiplyScalar(1/divisor)
    projection[2]=clip.x;projection[6]=clip.y;projection[10]=clip.z;projection[14]=clip.w
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(view.matrixWorld)
    return true
  }
  return {matrix,extent,resize,update,reusable,remember,render,get held(){return saved?.held},clear(){saved=null;centers.length=0}}
}

const receiverKey=wgsl(roadKeyWGSL)
const resolveWetSurface=wgslFn(roadResolveWGSL,[receiverKey])
const wetFunctions=wgsl(`
${roadSkyWGSL}
${wetResponseWGSL}
${mirrorTraceWGSL}
${rainCoverWGSL}
fn rainSeed(cell:vec2f)->vec3f{
  return fract(cell.xyx*vec3f(.1031,.103,.0973));
}
fn rainScramble(seed:vec3f)->f32{
  let scrambled=seed+dot(seed,seed.yzx+33.33);
  return fract((scrambled.x+scrambled.y)*scrambled.z);
}
fn rainHash(cell:vec2f)->f32{
  return rainScramble(rainSeed(cell));
}
fn rainNoise(point:vec2f)->f32{
  let cell=floor(point);
  let t=fract(point);
  let weight=t*t*(3.-2.*t);
  // The two diagonal corners supply all six distinct seed components.
  let low=rainSeed(cell);
  let high=rainSeed(cell+1.);
  let lower=mix(rainScramble(low),rainScramble(vec3f(high.x,low.y,high.z)),weight.x);
  let upper=mix(rainScramble(vec3f(low.x,high.y,low.z)),rainScramble(high),weight.x);
  return mix(lower,upper,weight.y);
}
fn rainRipple(point:vec3f,normal:vec3f,footprint:f32,time:f32,
    portalStart:vec4f,portalEnd:vec4f,roof:vec4f)->vec2f{
  let grid=point.xz*2.7;
  let cell=floor(grid);
  let clock=time+rainHash(cell);
  let age=fract(clock);
  if(age>=.92){return vec2f(0.);}
  let seed=cell+(floor(clock)%256.)*vec2f(1.31,3.73);
  let center=.30+.40*vec2f(rainHash(seed+9.),rainHash(seed.yx-13.));
  let radial=fract(grid)-center;
  let gain=smoothstep(0.,.08,age)*(1.-smoothstep(.28,.92,age))*(1.-smoothstep(.235,.3,length(radial)));
  if(gain==0.){return vec2f(0.);}
  // Each impact belongs to one of the windscreen's 128 fall-speed bands.
  // Test its centre on the tangent plane so a portal never cuts a ring in half.
  let fallBand=floor(rainHash(seed+31.)*128.)/127.;
  let wind=vec3f(${rainfallWind.east}+.63*(fallBand-.5),-6.5-2.31*fallBand,${rainfallWind.south});
  let centerHeight=dot(radial,normal.xz)/normal.y;
  let impact=point+vec3f(-radial.x,centerHeight,-radial.y)/2.7;
  let exposure=wetExposure(impact,wind,portalStart,portalEnd,roof);
  if(exposure<=0.){return vec2f(0.);}
  let offset=radial-(wind-normal*dot(wind,normal)).xz*(.012*age);
  let rise=dot(offset,normal.xz)/normal.y;
  let radius=sqrt(dot(offset,offset)+rise*rise);
  let phase=(radius-age*.26)*23.;
  let echo=phase+1.98;
  let band=phase*exp(-phase*phase)+.37*echo*exp(-echo*echo);
  return (offset+rise*normal.xz/normal.y)/max(radius,.01)*band*gain*exposure*(1.-smoothstep(.006,.028,footprint));
}
fn wetCoord(clip:vec4f)->vec2f{
  return clip.xy*vec2f(.5,-.5)/max(clip.w,.000001)+.5;
}
fn wetEdge(coord:vec2f)->f32{
  let edge=min(coord,1.-coord);
  return min(edge.x,edge.y);
}
fn wetDepth(depth:texture_depth_2d,pixel:vec2i,inverse:mat4x4f)->f32{
  let value=textureLoad(depth,pixel,0);
  return (inverse[2].z*value+inverse[3].z)/(inverse[2].w*value+inverse[3].w);
}
fn wetPoint(value:f32,pixel:vec2i,size:vec2f,inverse:mat4x4f)->vec3f{
  let coord=(vec2f(pixel)+.5)/size;
  let clip=vec4f(coord*vec2f(2.,-2.)+vec2f(-1.,1.),value,1.);
  let point=inverse*clip;
  return point.xyz/max(.000001,point.w);
}
fn wetNeighbor(image:texture_2d<f32>,depth:texture_depth_2d,pixel:vec2i,axis:vec2i,
    size:vec2f,inverse:mat4x4f,origin:vec3f)->vec3f{
  let forward=all(pixel+axis<vec2i(size));
  let neighbor=select(pixel-axis,pixel+axis,forward);
  if(any(neighbor<vec2i(0))){return vec3f(0.);}
  let mask=textureLoad(image,neighbor,0).a;
  if(mask<=.135 || mask>=.54){return vec3f(0.);}
  let hit=wetPoint(textureLoad(depth,neighbor,0),neighbor,size,inverse);
  return select(origin-hit,hit-origin,forward);
}
// Fit a plane in reciprocal depth, where a constant slope has zero second
// difference even at the horizon. Reject baselines that straddle a kerb.
fn wetTangent(depth:texture_depth_2d,pixel:vec2i,axis:vec2i,size:vec2f,inverse:mat4x4f,
    origin:vec3f,raw:f32,tangent:vec3f,scale:f32,stability:f32,radius:i32)->vec3f{
  let offset=axis*radius;
  if(any(pixel<offset) || any(pixel+offset>=vec2i(size))){return tangent;}
  let a=textureLoad(depth,pixel-offset,0);
  let b=textureLoad(depth,pixel+offset,0);
  let factor=.5*inverse[2].w*scale/f32(radius);
  let dq=(b-a)*factor;
  let stepUV=vec2f(axis)/size;
  let slope=vec2f(inverse[0].x,-inverse[1].y)*stepUV*(2.*scale);
  let fit=origin.z*(origin*dq-vec3f(slope,0.));
  let diff=((b-raw)+(a-raw))*factor*origin.z*origin.z;
  let error=max(abs(fit.z-tangent.z),abs(diff));
  let confidence=1.-smoothstep(.08,.32,error/max(.003,length(tangent)));
  return mix(tangent,fit,confidence*stability);
}
fn wetFilter(image:texture_2d<f32>,depth:texture_depth_2d,pixel:vec2i,referenceZ:f32,inverse:mat4x4f)->vec4f{
  // Outside the viewport there is no reflected colour or filter weight.
  if(any(vec2u(pixel)>=textureDimensions(image))){return vec4f(0.);}
  let sampleColor=textureLoad(image,pixel,0);
  if(sampleColor.a<=.68){return vec4f(0.);}
  let gap=abs(wetDepth(depth,pixel,inverse)-referenceZ);
  let width=.09-.018*referenceZ;
  let weight=smoothstep(.68,.96,sampleColor.a)*(1.-smoothstep(width,2.*width,gap));
  return vec4f(sampleColor.rgb*weight,weight);
}
${wetHighlightWGSL}
${wetMirrorWGSL}
${driveStrideWGSL}
fn wetTrace(image:texture_2d<f32>,depth:texture_depth_2d,projection:mat4x4f,inverse:mat4x4f,
    origin:vec3f,direction:vec3f,bias:f32,coord:vec2f,cone:f32,grazing:f32,quick:bool,pressure:f32,sourcePixel:vec2i,sourceDepth:f32,reduced:bool)->vec4f{
  let size=vec2f(textureDimensions(depth));
  let clipStart=projection*vec4f(origin,1.);
  let clipRate=projection*vec4f(direction,0.);
  var stride=max(.052,bias);
  var density=0.;
  if(!quick && !reduced){density=wetSampling(clipStart,clipRate,size,bias,stride,pressure);}
  let ratio=select(1.184+.024*pressure-.049*density,1.26+.032*pressure,quick);
  let stepLimit=select(42-i32(4.*pressure)+i32(ceil(9.*density)),28-i32(2.*pressure),quick);
  let cap=select(mix(14.,5.6,grazing),20.,quick);
  var start=bias;
  // The source is the actual clamped texel, including the reduced-resolution
  // resolve. Both endpoints cache raw depth, never reconstructed view Z.
  var cachedPixel=sourcePixel;
  var cachedDepth=sourceDepth;
  for(var stepIndex=0;stepIndex<stepLimit;stepIndex++){
    let travel=start+stride;
    let clip=clipStart+clipRate*travel;
    if(travel>90. || clip.w<=0. || clip.z<0. || clip.z>clip.w){break;}
    var hitCoord=wetCoord(clip);
    if(wetEdge(hitCoord)<=0.){break;}
    let coarsePixel=vec2i(hitCoord*size);
    var coarseDepth=cachedDepth;
    if(any(coarsePixel!=cachedPixel)){
      coarseDepth=textureLoad(depth,coarsePixel,0);
    }
    var pixel=coarsePixel;
    var sampleDepth=coarseDepth;
    let tolerance=1.8*stride+.25;
    let nearClip=clip+projection[2]*tolerance;
    // When the tolerance extends past the near plane, every visible sample
    // already passes its front bound. Linearize only the refined hit.
    if(sampleDepth*clip.w<clip.z && (nearClip.z<0. || sampleDepth*nearClip.w>nearClip.z)){
      var nearHit=start;
      var farHit=travel;
      var sameSurface=false;
      for(var refinement=0;refinement<5;refinement++){
        let mid=(nearHit+farHit)*.5;
        let test=clipStart+mid*clipRate;
        let testCoord=wetCoord(test);
        // Only the first interval can start outside the view after biasing.
        if(stepIndex==0 && (test.w<=0. || test.z<0. || test.z>test.w || wetEdge(testCoord)<=0.)){
          nearHit=mid;
          continue;
        }
        let testPixel=vec2i(testCoord*size);
        var testDepth=sampleDepth;
        let sameTexel=all(testPixel==pixel);
        if(!sameTexel){
          testDepth=cachedDepth;
          if(any(testPixel!=cachedPixel)){testDepth=textureLoad(depth,testPixel,0);}
        }
        if(testDepth*test.w<test.z){
          farHit=mid;hitCoord=testCoord;pixel=testPixel;sampleDepth=testDepth;
        }else if(sameTexel && direction.z<-.0001){
          nearHit=mid;sameSurface=true;break;
        }else{
          nearHit=mid;cachedPixel=testPixel;cachedDepth=testDepth;
        }
      }
      let sampleZ=(inverse[2].z*sampleDepth+inverse[3].z)/(inverse[2].w*sampleDepth+inverse[3].w);
      if(sameSurface){
        farHit=clamp((sampleZ-origin.z)/direction.z,nearHit,farHit);
        hitCoord=wetCoord(clipStart+farHit*clipRate);
      }
      let error=sampleZ-(origin.z+farHit*direction.z);
      let thickness=.15+.06*stride;
      let separation=length(vec2f(pixel)+.5-coord*size);
      if(error<thickness && separation>1.5){
        let hit=textureLoad(image,pixel,0);
        // A second road surface is opaque. Preserve its distance in the
        // otherwise unused sign of the hit weight so the mirror can only
        // fill geometry in front of this crest or overpass.
        if(hit.a>.135 && hit.a<.54 && farHit>.42 && separation>4.){
          return vec4f(0.,0.,0.,-max(.025,farHit-bias));
        }
        if(hit.a>.7){
          let confidence=smoothstep(0.,.06,wetEdge(hitCoord))*(1.-smoothstep(39.,90.,farHit))*
            smoothstep(1.5,4.,separation)*(1.-smoothstep(.6*thickness,thickness,error));
          if(confidence<=0.){return vec4f(0.);}
          let blur=clamp(cone*farHit*size.y*.0015/max(.4,-sampleZ),.0,5.);
          let subpixel=hitCoord*size-vec2f(pixel)-.5;
          let radiance=wetGlint(image,depth,pixel,subpixel,hit.rgb,sampleZ,inverse,blur,grazing,quick,pressure);
          return vec4f(radiance,confidence);
        }
      }
    }
    // A rejected refined hit resumes at the original coarse endpoint.
    cachedPixel=coarsePixel;cachedDepth=coarseDepth;
    start=travel;
    stride=min(stride*ratio,cap);
  }
  return vec4f(0.);
}
`)

const wetLighting=wgslFn(`fn wetLighting(coord:vec2f,image:texture_2d<f32>,depth:texture_depth_2d,
    mirror:texture_2d<f32>,mirrorSampler:sampler,mirrorDepth:texture_depth_2d,projection:mat4x4f,inverse:mat4x4f,
    world:mat4x4f,mirrorClip:mat4x4f,mirrorSize:vec2f,frame:vec4f,deltaOnly:bool,
    portalStart:vec4f,portalEnd:vec4f,roof:vec4f,dome:texture_2d<f32>,domeSampler:sampler,sky:vec4f)->vec4f{
  let size=vec2f(textureDimensions(image));
  let pixel=clamp(vec2i(coord*size+select(0.,.001,deltaOnly)),vec2i(0),vec2i(size)-1);
  let source=textureLoad(image,pixel,0);
  // Reject material discontinuities before broadcasting the receiver mask.
  let continuity=1.-smoothstep(.04,.32,fwidth(source.a));
  let wet=select(0.,1.,source.a>.135 && source.a<.54 && continuity>=.01);
  let row=max(wet,abs(dpdxFine(wet)));
  let quadWet=max(row,abs(dpdyFine(row)));
  var origin=vec3f(0.);
  var rawDepth=0.;
  if(quadWet>0.){
    rawDepth=textureLoad(depth,pixel,0);
    origin=wetPoint(rawDepth,pixel,size,inverse);
  }
  var dx=dpdx(origin);
  var dy=dpdy(origin);
  let spacing=fwidth(vec2f(pixel));
  let base=select(source.rgb,vec3f(0.),deltaOnly);
  let quick=frame.z>0.;
  let pressure=select(-frame.z,frame.z-1.,quick);
  let roadRange=select(86.,72.,quick)-4.*pressure;
  if(wet==0. || origin.z<=-roadRange){return vec4f(base,select(1.,0.,deltaOnly));}
  let receiver=select(1.,wetSurfaceKey(origin.z),deltaOnly);
  if(!deltaOnly && any(spacing<vec2f(.5))){
    if(spacing.x<.5){dx=wetNeighbor(image,depth,pixel,vec2i(1,0),size,inverse,origin);}
    if(spacing.y<.5){dy=wetNeighbor(image,depth,pixel,vec2i(0,1),size,inverse,origin);}
  }
  let rotation=mat3x3f(world[0].xyz,world[1].xyz,world[2].xyz);
  let footprint=max(length((rotation*dx).xz),length((rotation*dy).xz));
  let stability=smoothstep(8.,19.,-origin.z);
  if(!quick && stability>0. && inverse[2].w!=0.){
    let radius=clamp(i32(.5+.0028*size.y),2,6);
    dx=wetTangent(depth,pixel,vec2i(1,0),size,inverse,origin,rawDepth,dx,max(1.,spacing.x),stability,radius);
    dy=wetTangent(depth,pixel,vec2i(0,1),size,inverse,origin,rawDepth,dy,max(1.,spacing.y),stability,radius);
  }
  let crossNormal=cross(dy,dx);
  let geometric=crossNormal*inverseSqrt(max(dot(crossNormal,crossNormal),1.e-24));
  let normalWorld=rotation*geometric;
  if(normalWorld.y<.65){return vec4f(base,receiver);}
  let worldPoint=(world*vec4f(origin,1.)).xyz;
  let point=worldPoint.xz;
  var puddles=.5;
  var detail=.5;
  var film=.5;
  if(footprint<.62){puddles=mix(rainNoise(point*1.18),.5,smoothstep(.13,.62,footprint));}
  if(footprint<.16){detail=mix(rainNoise(point*4.),.5,smoothstep(.035,.16,footprint));}
  if(footprint<2.5){film=mix(rainNoise(point*.23),.5,smoothstep(.66,2.5,footprint));}
  let local=smoothstep(.28,.78,puddles*.63+detail*.2+film*.17);
  let pool=clamp((.24-source.a)/.09,0.,1.);
  let water=mix(.69*local,.74+.26*local,pool);
  var normal=geometric;
  if(footprint<.105){
    var ripple=(vec2f(rainNoise(point*8.3),rainNoise(point.yx*7.7+18.))-.5)*
      mix(.022,.005,water)*(1.-smoothstep(.025,.105,footprint));
    if(!quick && footprint<.028 && water>.24 && frame.y>0.){
      ripple+=rainRipple(worldPoint,normalWorld,footprint,frame.x,portalStart,portalEnd,roof)*.034*smoothstep(.24,.8,water)*frame.y;
    }
    let slope=vec3f(ripple.x,0.,ripple.y);
    normal=normalize(geometric+(slope-normalWorld*dot(slope,normalWorld))*rotation);
  }
  let incident=normalize(origin);
  let perturbed=reflect(incident,normal);
  let direction=normalize(mix(reflect(incident,geometric),perturbed,smoothstep(.005,.035,dot(perturbed,geometric))));
  let incidence=clamp(dot(normal,-incident),0.,1.);
  let grazing=1.-smoothstep(.05,.52,incidence);
  let gain=(1.-smoothstep(48.,roadRange,-origin.z))*wetResponse(incidence,water)*continuity*(1.-smoothstep(.24,.54,source.a));
  // Both paths see the same film. Scale GGX width by the current focal
  // length relative to the 64-degree chase lens, before projecting the hit.
  let cone=wetCone(water)*abs(projection[1].y)/(.26*.26*1.6);
  let bias=clamp(footprint*.13,.022,.088);
  let mirrorPoint=mirrorClip*vec4f(origin,1.);
  let rate=mirrorClip*vec4f(direction,0.);
  let cropScale=mirrorSize/vec2f(textureDimensions(mirror));
  let planar=wetCoord(mirrorPoint);
  var estimate=vec4f(0.);
  var mirrorRanges=vec2f(-1.);
  var reflected=source.rgb;
  var mirrorWeight=0.;
  var priority=0.;
  if(frame.w>0.){
    estimate=wetPlanar(mirrorDepth,planar,mirrorPoint,rate,cropScale,&mirrorRanges);
    if(estimate.w>0.){
      let color=wetMirrorColor(mirror,mirrorSampler,estimate.xy,mirrorSize,estimate.z,mirrorPoint.w+rate.w*estimate.z,
        cone,grazing,quick,pressure,${mirrorMaxLod}.);
      mirrorWeight=smoothstep(.54,.88,color.a);
      reflected=mix(source.rgb,color.rgb,mirrorWeight);
      priority=estimate.w*mirrorWeight;
    }
  }
  // Fully covered, depth-consistent geometry needs no second ray march.
  // Blend the two paths at the boundary of the trusted mirror region.
  var hit=vec4f(0.);
  if(priority<1.){
    let receiverUV=(vec2f(pixel)+.5)/size;
    hit=wetTrace(image,depth,projection,inverse,origin+bias*geometric,direction,bias,receiverUV,cone,grazing,quick,pressure,pixel,rawDepth,deltaOnly);
  }
  if(frame.w>0. && hit.w<1. && (estimate.w<=0. || hit.w<0.)){
    reflected=source.rgb;
    mirrorWeight=0.;
    var mirrorUV=planar;
    var travel=0.;
    var unobstructed=1.;
    if(frame.w>1. || hit.w<0. || (pressure<3. && (!quick || pressure<1.))){
      if(frame.w>1.){
        let held=mirrorReproject(mirrorDepth,planar,mirrorPoint,rate,cropScale,mirrorRanges.x);
        mirrorUV=held.xy;
        travel=held.z;
        unobstructed=held.w;
      }else{
        let traced=mirrorRefine(mirrorDepth,planar,mirrorPoint,rate,cropScale,pressure,quick,mirrorRanges);
        mirrorUV=traced.xy;
        travel=traced.z;
      }
      if(hit.w<0.){
        let softness=.06-.009*hit.w;
        unobstructed*=smoothstep(.0,.035,travel)*smoothstep(-softness,softness,-hit.w-travel);
      }
    }else{
      mirrorUV+=(normal.xy-geometric.xy)*vec2f(.58,-.58)*cropScale;
    }
    let edge=min(mirrorUV,1.-mirrorUV)/cropScale;
    let visibility=unobstructed*smoothstep(0.,.01,min(edge.x,edge.y));
    if(visibility>0. && mirrorPoint.w>0.){
      let backdrop=wetMirrorColor(mirror,mirrorSampler,mirrorUV,mirrorSize,travel,mirrorPoint.w+rate.w*travel,
        cone,grazing,quick,pressure,${mirrorMaxLod}.);
      mirrorWeight=visibility*smoothstep(.54,.88,backdrop.a);
      reflected=mix(reflected,backdrop.rgb,mirrorWeight);
    }
  }
  // Negative hit.w is a road crest. A mirror hit also consumes the sky
  // response so the fallback cannot brighten a car, portal or bridge deck.
  if(hit.w>=0. && hit.w<1. && mirrorWeight<1. && sky.z>0.){
    let worldRay=rotation*direction;
    if(worldRay.y>.012){
      let open=wetExposure(worldPoint,worldRay,portalStart,portalEnd,roof);
      reflected+=skyResidual(dome,domeSampler,sky,worldRay,source.rgb,water,(1.-mirrorWeight)*open);
    }
  }
  reflected=mix(reflected,hit.rgb,max(0.,hit.w)*(1.-priority));
  return vec4f(base+(reflected-source.rgb)*gain,receiver);
}`,[wetFunctions,receiverKey])

function screenMaterial(fragmentNode){
  const material=new NodeMaterial()
  material.vertexNode=vec4(positionGeometry.xy,1,1)
  material.fragmentNode=fragmentNode
  material.depthTest=material.depthWrite=material.fog=false
  return material
}

function rainReflections({renderer,vehicles,path,settings,compileOnly,roadReflections,fastReflections,
    updateFinish,fitWetTarget,reflectionPressure,reflectionSize,bridgeFrame,releaseFinish,weather}){
  const size=new Vector2(),traceSize=new Vector2(),frame=new Vector4(),projection=new Matrix4(),inverse=new Matrix4(),worldMatrix=new Matrix4()
  const mirror=roadMirror(renderer)
  const wetSky=roadReflections?roadSky():null
  const cover=rainCover(bridgeFrame)
  const contacts=new Map()
  let disposed=false,pressure=0
  const scene=new Scene(),screen=new OrthographicCamera(-1,1,1,-1,0,2)
  let color,reflected,delta,triangle,trace,resolve,present,backdrop,background
  if(roadReflections){
    // Shadow opacity modulates RGB, leaving the surface classification in alpha.
    for(const {root} of vehicles)for(const child of root.children){
      if(child.name!=='wheel-contact'&&child.name!=='underbody-occlusion')continue
      const material=child.material
      if(material?.blending!==NormalBlending||material.premultipliedAlpha)continue
      const {blending,blendSrcAlpha,blendDstAlpha}=material
      contacts.set(material,{blending,blendSrcAlpha,blendDstAlpha})
      material.blending=CustomBlending
      material.blendSrcAlpha=ZeroFactor
      material.blendDstAlpha=OneFactor
      material.needsUpdate=true
    }
    color=new RenderTarget(1,1,{type:HalfFloatType,depthTexture:new DepthTexture(1,1,UnsignedIntType)})
    color.texture.userData.wetRoadMask=true
    reflected=new RenderTarget(1,1,{type:HalfFloatType,generateMipmaps:true,minFilter:LinearMipmapLinearFilter,
      depthTexture:new DepthTexture(1,1,UnsignedIntType)})
    reflected.texture.userData.maxMipLevel=mirrorMaxLod
    const reflectedImage=texture(reflected.texture,screenUV)
    const dome=texture(wetSky.image,screenUV)
    trace=screenMaterial(wetLighting(screenUV,texture(color.texture,screenUV),texture(color.depthTexture,screenUV),
      reflectedImage,sampler(reflectedImage),texture(reflected.depthTexture,screenUV),uniform(projection),uniform(inverse),uniform(worldMatrix),
      uniform(mirror.matrix),uniform(mirror.extent),uniform(frame),bool(fastReflections),
      uniform(cover.start),uniform(cover.end),uniform(cover.roof),dome,sampler(dome),uniform(wetSky.frame)))
    if(fastReflections){
      delta=new RenderTarget(1,1,{type:HalfFloatType,depthBuffer:false})
      const source=texture(color.texture,screenUV)
      const reduced=texture(delta.texture,screenUV)
      const correction=resolveWetSurface(screenUV,texture(color.depthTexture,screenUV),uniform(inverse),
        reduced,sampler(reduced),source.a,uniform(frame).z)
      resolve=screenMaterial(vec4(source.rgb.add(correction).max(0),1))
    }
    // With no cabin to overlay, apply the renderer's display transform here.
    // The fullscreen resolve needs neither a second HDR target nor MSAA.
    if(renderer.releaseFrameBuffer){
      present=screenMaterial(renderOutput((resolve??trace).fragmentNode,renderer.toneMapping,renderer.outputColorSpace))
    }
    const geometry=new BufferGeometry()
    geometry.setAttribute('position',new Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
    triangle=new Mesh(geometry,trace)
    triangle.frustumCulled=false
    scene.add(triangle)
    // Keep the road and the cockpit in a single HDR pass. With depth 1,
    // only uncovered samples need shading before the transparent windscreen.
    background=screenMaterial((resolve??trace).fragmentNode)
    background.depthTest=true
    background.depthFunc=EqualDepth
    backdrop=new Group()
    const road=new Mesh(geometry,background)
    road.frustumCulled=false
    road.renderOrder=backdrop.renderOrder=100000
    backdrop.add(road)
    // This opaque draw is the final reader of the original road color.
    // The windscreen copy ends that pass before overwriting the texture.
    let cabin=null,view=null,renderId=-1,returnFrame=null
    road.onAfterRender=(active,scene,camera)=>{
      if(active!==renderer||active._compilationPromises||disposed||!backdrop.visible||scene!==backdrop.parent)return
      const target=active.getRenderTarget()
      if(!target||target!==active._frameBufferTarget||target.texture===color.texture||target.texture.type!==HalfFloatType)return
      if(color.width!==target.width||color.height!==target.height)return
      cabin=scene;view=camera;renderId=active._nodes.nodeFrame.renderId
      cabin.userData.borrowWetFrame=borrowWetFrame
    }
    function borrowWetFrame(active,scene,camera,release){
      if(returnFrame||active!==renderer||scene!==cabin||camera!==view||!backdrop.visible||active._compilationPromises)return
      if(active._nodes.nodeFrame.renderId!==renderId||active.getRenderTarget()!==active._frameBufferTarget)return
      returnFrame=release
      return color.texture
    }
    backdrop.releaseWetFrame=()=>{
      if(cabin?.userData.borrowWetFrame===borrowWetFrame)cabin.userData.borrowWetFrame=null
      cabin=view=null;renderId=-1
      returnFrame?.(color.texture)
      returnFrame=null
    }
  }
  function prepare(options){
    renderer.getDrawingBufferSize(size)
    if(!size.x||!size.y)return false
    const quality=options?.quality??renderer.getPixelRatio()
    pressure=reflectionPressure(options)
    frame.z=quality<=1?1+pressure:0-pressure
    fitWetTarget(size,quality,renderer.maxTextureSize,options?.resolution)
    if(!compileOnly){
      if(color.width!==size.x||color.height!==size.y)color.setSize(size.x,size.y)
      reflectionSize(traceSize,size,fastReflections,pressure)
      if(delta&&(delta.width!==traceSize.x||delta.height!==traceSize.y))delta.setSize(traceSize.x,traceSize.y)
      mirror.resize(reflected,traceSize)
    }
    return true
  }
  function compile(){
    if(disposed||!roadReflections||!prepare(settings))return
    renderer.initRenderTarget(color)
    renderer.initRenderTarget(reflected)
    if(delta)renderer.initRenderTarget(delta)
    if(delta)renderer.compileWorld(scene,screen,{screen:false,mirror:delta})
    const optics=settings?.raceOptics?readOptics(settings).mode:'off'
    // Race optics samples world depth from color.depthTexture. Only the
    // fullscreen RGB resolve is written here, including in realism mode.
    if(optics!=='off'){
      const target=new RenderTarget(1,1,{type:HalfFloatType,depthBuffer:false})
      if(optics==='natural')rgbRadiance(renderer,target)
      try{
        triangle.material=resolve??trace
        renderer.compileWorld(scene,screen,{screen:false,mirror:target})
      }finally{
        triangle.material=trace
        target.dispose()
      }
      return
    }
    try{
      triangle.material=background
      renderer.compileWorld(scene,screen)
      if(present){
        triangle.material=present
        scene.userData.nativePresentation=true
        renderer.compileWorld(scene,screen)
      }
    }finally{
      scene.userData.nativePresentation=false
      triangle.material=trace
    }
  }
  function render(world,camera,clock=performance.now()*.001,progress,speed,sim,cabinScene){
    if(disposed||compileOnly)return
    const previous=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel()
    if(backdrop){backdrop.releaseWetFrame();backdrop.visible=false}
    const autoWorld=world.matrixWorldAutoUpdate
    try{
      updateFinish(clock,progress,speed,sim)
      if(!roadReflections){
        const destination=cabinScene&&!previous?renderer._getFrameBufferTarget():previous
        renderer.setRenderTarget(destination,face,level)
        renderer.render(world,camera)
        return
      }
      if(!prepare(settings??sim?.settings))return
      const direct=present&&!previous&&!cabinScene
      if(direct&&renderer._textures.has(renderer._frameBufferTarget))renderer.releaseFrameBuffer()
      if(autoWorld){world.updateMatrixWorld();world.matrixWorldAutoUpdate=false}
      renderer.setRenderTarget(color)
      renderer.render(world,camera)
      projection.copy(camera.projectionMatrix)
      inverse.copy(camera.projectionMatrixInverse)
      worldMatrix.copy(camera.matrixWorld)
      frame.x=clock*1.85%256
      frame.y=cover.update(path,progress,sim?.side)
      wetSky.update(world,path,progress,sim?.side)
      frame.w=+mirror.update(camera,sim,vehicles[0],reflected)
      const open=frame.y===1&&cover.start.z===0&&cover.start.w===0
      if(frame.w&&!mirror.reusable(world,camera,sim,clock,vehicles,reflected,pressure,open)){
        renderer.setRenderTarget(reflected)
        const active=renderer.shadowMap.autoUpdate,pending=renderer.shadowMap.needsUpdate
        renderer.shadowMap.autoUpdate=renderer.shadowMap.needsUpdate=false
        try{
          if(pressure>=1.5||frame.z>0.)weather.hide(world)
          mirror.render(world,reflected,pressure)
          mirror.remember(world,camera,sim,clock,vehicles,reflected,pressure,open)
        }catch(error){
          mirror.clear()
          throw error
        }finally{
          weather.restore()
          renderer.shadowMap.autoUpdate=active;renderer.shadowMap.needsUpdate=pending
        }
      }else if(!frame.w){
        mirror.clear()
        renderer.initRenderTarget(reflected)
      }else if(mirror.held)frame.w=2
      if(delta){
        renderer.setRenderTarget(delta)
        renderer.render(scene,screen)
        triangle.material=resolve
      }
      if(cabinScene&&!previous){
        if(backdrop.parent!==cabinScene)cabinScene.add(backdrop)
        backdrop.visible=true
        return backdrop
      }
      if(direct){
        triangle.material=present
        scene.userData.nativePresentation=true
      }
      renderer.setRenderTarget(previous,face,level)
      renderer.render(scene,screen)
    }finally{
      scene.userData.nativePresentation=false
      if(triangle)triangle.material=trace
      world.matrixWorldAutoUpdate=autoWorld
      renderer.setRenderTarget(previous,face,level)
    }
  }
  function dispose(){
    if(disposed)return
    disposed=true
    for(const [material,original] of contacts){
      Object.assign(material,original)
      material.needsUpdate=true
    }
    contacts.clear()
    mirror.clear()
    wetSky?.dispose()
    releaseFinish()
    vehicles=[];path=null
    backdrop?.releaseWetFrame()
    backdrop?.removeFromParent()
    background?.dispose()
    triangle?.removeFromParent()
    triangle?.geometry.dispose()
    trace?.dispose();resolve?.dispose();present?.dispose()
    color?.dispose();delta?.dispose();reflected?.dispose()
  }
  return {compile,render,dispose,get sceneDepth(){return disposed||compileOnly?undefined:color?.depthTexture}}
}

export const nativeReflections={paintProbe,probeTarget,captureProbe,rainReflections}
