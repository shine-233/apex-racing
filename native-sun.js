import {BackSide,DepthTexture,DirectionalLight,DoubleSide,FrontSide,RedFormat,RenderTarget,Scene} from 'three'
import {DirectionalLightNode,NodeMaterial} from 'three/webgpu'
import {raceCascade,farFadeStart,farFadeEnd,nearFadeStart,nearFadeEnd} from './race-cascade.js'
import {Discard,Fn,cameraViewMatrix,float,lightTargetDirection,normalView,normalWorld,positionWorld,renderGroup,texture,uniform,vec2,vec4,wgslFn} from 'three/tsl'

// Lambert trees, walls and grandstands need neither the road contact model
// nor paint's two-lobe receiver plane. Keep their fragment programs small,
// with the same phase-continuous depth filter as the WebGL scenery pass.
const sceneryVisibility=wgslFn(`fn sceneryVisibility(depths:texture_depth_2d,p:vec3f,bias:f32)->f32{
  let border=min(p.xy,vec2f(1.)-p.xy);
  let edge=min(border.x,border.y);
  let strength=smoothstep(${nearFadeStart},${nearFadeEnd},min(edge,min(p.z,1.-p.z)));
  let size=vec2f(textureDimensions(depths));
  if(strength<=0.||edge*min(size.x,size.y)<1.5){return 1.;}
  let pixel=p.xy*size;
  let cell=vec2i(pixel);
  let first=sceneryRow(depths,cell+vec2i(0,-1));
  let middle=sceneryRow(depths,cell);
  let last=sceneryRow(depths,cell+vec2i(0,1));
  let limit=vec3f(p.z+bias);
  if(all(min(first,min(middle,last))>=limit)){return 1.;}
  if(all(max(first,max(middle,last))<limit)){return 1.-strength;}
  let phase=fract(pixel)-.5;
  let wx=sceneryWeights(phase.x);
  let wy=sceneryWeights(phase.y);
  let lit=vec3f(dot(wx,step(limit,first)),dot(wx,step(limit,middle)),dot(wx,step(limit,last)));
  return mix(1.,dot(wy,lit),strength);
}
fn sceneryRow(depths:texture_depth_2d,cell:vec2i)->vec3f{
  return vec3f(textureLoad(depths,cell+vec2i(-1,0),0),textureLoad(depths,cell,0),textureLoad(depths,cell+vec2i(1,0),0));
}
fn sceneryWeights(phase:f32)->vec3f{
  let d=vec2f(.5-phase,.5+phase);
  let w=.5*d*d;
  return vec3f(w.x,1.-w.x-w.y,w.y);
}`)

// WebGPU depth textures can be fetched directly, preserving all 24 depth bits.
// Project the receiver plane once per fragment for the weighted 3x3 footprint.
const visibility=wgslFn(`fn sunVisibility(depths:texture_depth_2d,p:vec3f,bias:f32,span:f32,ground:bool,wet:bool,angularScale:f32,race:bool)->vec3f{
  let size=vec2f(textureDimensions(depths));
  let pixel=p.xy*size;
  let dx=dpdx(p);
  let dy=dpdy(p);
  let border=min(pixel,size-pixel);
  if(min(border.x,border.y)<1.5||p.z<=0.||p.z>=1.){return vec3f(1.,0.,0.);}
  let margin=min(min(border.x/size.x,border.y/size.y),min(p.z,1.-p.z));
  let strength=select(1.,smoothstep(${nearFadeStart},${nearFadeEnd},margin),ground||race);
  if(strength<=0.){return vec3f(1.,0.,0.);}
  let coarse=ground&&size.x<=512.;
  var first=vec3f(1.);
  var middle=vec3f(1.);
  var last=vec3f(1.);
  if(!coarse){
    let cell=vec2i(pixel);
    first=sunRow(depths,cell+vec2i(0,-1));
    middle=sunRow(depths,cell);
    last=sunRow(depths,cell+vec2i(0,1));
  }
  let closest=min(first,min(middle,last));
  let clear=!coarse&&all(closest>=vec3f(1.));
  if(clear&&!ground){return vec3f(1.,0.,0.);}
  let a=dx.xy*size;
  let b=dy.xy*size;
  let xx=dot(a,a);
  let yy=dot(b,b);
  // The trace bounds the squared major axis even on a banked corner.
  if(clear&&xx+yy<=4.){return vec3f(1.,0.,0.);}
  let xy=dot(a,b);
  let anisotropy=length(vec2f(xx-yy,2.*xy));
  let span2=.5*(xx+yy+anisotropy);
  let sampleSides=ground&&span2>4.&&anisotropy>.1*span2;
  if(clear&&!sampleSides){return vec3f(1.,0.,0.);}
  let plane=cross(dx,dy);
  var slope=vec2f(0.);
  if(abs(plane.z)>1.e-14){slope=clamp(-plane.xy/plane.z,vec2f(-16.),vec2f(16.))/size;}
  if(!ground){slope*=min(1.,6.*abs(bias)/max(1.e-9,abs(slope.x)+abs(slope.y)));}
  let phase=fract(pixel)-.5;
  let depth=p.z+select(bias,max(.35*bias,-.018/span),ground);
  var coverage=0.;
  var contact=0.;
  var shelter=0.;
  if(coarse){
    let taps=sunFootprint(depths,pixel,depth,slope);
    let hits=taps[0];
    coverage=dot(hits,vec4f(1.));
    if(coverage>0.){
      let gap=taps[1]*span;
      if(span2<16.){
        let openness=smoothstep(.08,1.6,dot(hits,gap)/max(coverage,.00001));
        shelter=strength*coverage*(1.-openness)*(1.-smoothstep(2.25,16.,span2));
      }
      contact=dot(hits,vec4f(1.)-smoothstep(vec4f(.055),vec4f(.36),gap));
      coverage+=.25*contact*(1.-smoothstep(.25,2.25,span2))*(1.-coverage)*(2.*coverage-1.);
    }
  }else if(!clear){
    // Every tap is at most 1.5 texels from the receiver on either axis.
    let range=1.5*(abs(slope.x)+abs(slope.y))+2.e-7;
    if(!sampleSides&&all(closest>=vec3f(depth+range))){return vec3f(1.,0.,0.);}
    let farthest=max(first,max(middle,last));
    let contactDepth=select(select(0.,.36,wet&&span2<36.),1.6,ground&&span2<16.)/span;
    if(!sampleSides&&all(farthest<vec3f(depth-range-contactDepth))){return vec3f(1.-strength,0.,0.);}
    let center=depth-dot(phase,slope);
    let line=vec3f(-slope.x,0.,slope.x);
    let top=min(vec3f(1.),vec3f(center-slope.y)+line)-first;
    let mid=min(vec3f(1.),vec3f(center)+line)-middle;
    let bottom=min(vec3f(1.),vec3f(center+slope.y)+line)-last;
    let wx=sunWeights(phase.x);
    let wy=sunWeights(phase.y);
    let h0=select(vec3f(0.),wx,top>vec3f(0.));
    let h1=select(vec3f(0.),wx,mid>vec3f(0.));
    let h2=select(vec3f(0.),wx,bottom>vec3f(0.));
    coverage=wy.x*dot(h0,vec3f(1.))+wy.y*dot(h1,vec3f(1.))+wy.z*dot(h2,vec3f(1.));
    if(!ground){return vec3f(1.-coverage*strength,0.,0.);}
    if(coverage>0.&&span2<16.){
      let distanceSum=span*(wy.x*dot(h0,top)+wy.y*dot(h1,mid)+wy.z*dot(h2,bottom));
      let separation=distanceSum/max(coverage,.00001);
      let openness=smoothstep(.08,1.6,separation);
      shelter=strength*coverage*(1.-openness)*(1.-smoothstep(2.25,16.,span2));
      if(angularScale>0.&&size.x>=1536.&&coverage<1.&&span2<6.25){
        let radius=min(3.5,separation*angularScale*size.x);
        coverage=racePenumbra(depths,pixel,depth,slope,coverage,radius,span2);
      }
    }
    // Dry receivers only use contact for the near penumbra. Wet receivers
    // also attenuate indirect specular until the six-texel footprint.
    if(coverage>0.&&span2<select(2.25,36.,wet)){
      if(!wet&&coverage>=1.){return vec3f(1.-strength,0.,shelter);}
      contact=wy.x*sunContact(h0,top*span)+wy.y*sunContact(h1,mid*span)+wy.z*sunContact(h2,bottom*span);
      if(span2<2.25){
        let amount=.25*contact*(1.-smoothstep(.25,2.25,span2));
        coverage+=amount*(1.-coverage)*(2.*coverage-1.);
      }
    }
  }
  if(sampleSides){
    let dir=select(vec2f(xy,span2-xx),vec2f(span2-yy,xy),xx>yy);
    let axis=mat2x2f(a,b)*normalize(dir);
    let offset=clamp(axis*min(.34,3.*inverseSqrt(span2)),vec2f(1.)-border,border-vec2f(1.));
    // A clear 3x3 footprint sometimes contains both bilinear footprints.
    if(clear&&all(abs(phase)+abs(offset)<=vec2f(1.))){return vec3f(1.,0.,0.);}
    let shift=dot(offset,slope);
    let side=sunBilinear(depths,pixel-offset,depth-shift,slope)+sunBilinear(depths,pixel+offset,depth+shift,slope);
    coverage+=(side-2.*coverage)*(.32*smoothstep(4.,25.,span2)*smoothstep(.1,.8,anisotropy/span2));
  }
  return vec3f(1.-strength*coverage,strength*contact*(1.-smoothstep(4.,36.,span2)),shelter);
}
fn racePenumbra(depths:texture_depth_2d,pixel:vec2f,depth:f32,slope:vec2f,coverage:f32,radius:f32,span2:f32)->f32{
  let blend=smoothstep(.56,1.62,radius)*(1.-smoothstep(1.,6.25,span2))*smoothstep(0.,.12,min(coverage,1.-coverage));
  if(blend<=0.){return coverage;}
  var dirs=array<vec2f,4>(vec2f(.924,.383),vec2f(-.383,.924),vec2f(-.924,-.383),vec2f(.383,-.924));
  var disk=2.*coverage;
  for(var k=0;k<4;k++){
    let d=dirs[k]*radius*.79;
    disk+=sunBilinear(depths,pixel+d,depth+dot(d,slope),slope);
  }
  return mix(coverage,disk/6.,blend);
}
fn sunRow(depths:texture_depth_2d,cell:vec2i)->vec3f{
  return vec3f(textureLoad(depths,cell+vec2i(-1,0),0),textureLoad(depths,cell,0),textureLoad(depths,cell+vec2i(1,0),0));
}
fn sunContact(hits:vec3f,gap:vec3f)->f32{
  return dot(hits,vec3f(1.)-smoothstep(vec3f(.055),vec3f(.36),gap));
}
fn sunWeights(phase:f32)->vec3f{
  let d=vec2f(.5-phase,.5+phase);
  let w=.5*d*d;
  return vec3f(w.x,1.-w.x-w.y,w.y);
}
fn sunFootprint(depths:texture_depth_2d,pixel:vec2f,depth:f32,slope:vec2f)->mat2x4f{
  let cell=vec2i(floor(pixel-.5));
  let phase=fract(pixel-.5);
  let z=depth-dot(phase,slope);
  let blockers=vec4f(textureLoad(depths,cell,0),textureLoad(depths,cell+vec2i(1,0),0),
    textureLoad(depths,cell+vec2i(0,1),0),textureLoad(depths,cell+vec2i(1,1),0));
  let receiver=min(vec4f(1.),z+vec4f(0.,slope,slope.x+slope.y));
  let hits=select(vec4f(0.),vec4f(1.),receiver>blockers);
  let weights=vec4f(1.-phase.x,phase.x,1.-phase.x,phase.x)*vec4f(1.-phase.y,1.-phase.y,phase.y,phase.y);
  return mat2x4f(hits*weights,receiver-blockers);
}
fn sunBilinear(depths:texture_depth_2d,pixel:vec2f,depth:f32,slope:vec2f)->f32{
  return dot(sunFootprint(depths,pixel,depth,slope)[0],vec4f(1.));
}`)

// Y is flipped in the WebGPU depth attachment; the affine remapping itself
// stays in the shared unflipped light coordinates until the final lookup.
const outerVisibility=wgslFn(`fn outerVisibility(depths:texture_depth_2d,p:vec3f,t:vec4f,u:vec4f)->f32{
  let uv=vec2f(p.x*t.x+t.y,1.-((1.-p.y)*t.x+t.z));
  let z=p.z*u.x+t.w;
  let point=vec3f(uv,z);
  let dx=dpdx(point);
  let dy=dpdy(point);
  let plane=cross(dx,dy);
  let nearBorder=min(p.xy,vec2f(1.)-p.xy);
  let edge=min(nearBorder.x,nearBorder.y);
  let margin=min(edge,min(p.z,1.-p.z));
  let rim=.5-(.5-edge)*t.x;
  if(u.w<.5||margin>=${nearFadeEnd}||rim<=${farFadeStart}||z<=0.||z>=1.){return 0.;}
  var slope=vec2f(0.);
  if(abs(plane.z)>1.e-14){slope=clamp(-plane.xy/plane.z,vec2f(-16.),vec2f(16.))/u.z;}
  let pixel=uv*u.z;
  let axial=smoothstep(0.,.035,min(z,1.-z));
  let strength=smoothstep(${farFadeStart},${farFadeEnd},rim)*axial*(1.-smoothstep(${nearFadeStart},${nearFadeEnd},margin));
  let depth=z+u.y;
  let center=farBilinear(depths,pixel,depth,slope);
  if(u.w<1.||u.z<1536.){return strength*center;}
  let a=dx.xy*u.z;
  let b=dy.xy*u.z;
  let xx=dot(a,a);
  let yy=dot(b,b);
  if(xx+yy<=2.25){return strength*center;}
  let xy=dot(a,b);
  let delta=length(vec2f(xx-yy,2.*xy));
  let span2=.5*(xx+yy+delta);
  if(span2<=2.25||delta<=.1*span2){return strength*center;}
  let dir=select(vec2f(xy,span2-xx),vec2f(span2-yy,xy),xx>yy);
  let offset=mat2x2f(a,b)*normalize(dir)*min(.34,3.*inverseSqrt(span2));
  let shift=dot(offset,slope);
  let side=farBilinear(depths,pixel-offset,depth-shift,slope)+farBilinear(depths,pixel+offset,depth+shift,slope);
  return strength*(center+(side-2.*center)*(.32*smoothstep(2.25,16.,span2)*smoothstep(.1,.8,delta/span2)));
}
fn farBilinear(depths:texture_depth_2d,pixel:vec2f,depth:f32,slope:vec2f)->f32{
  let cell=vec2i(floor(pixel-.5));
  let phase=fract(pixel-.5);
  let center=depth-dot(phase,slope);
  let limit=min(vec4f(1.),center+vec4f(0.,slope,slope.x+slope.y));
  let sampleDepth=vec4f(textureLoad(depths,cell,0),textureLoad(depths,cell+vec2i(1,0),0),
    textureLoad(depths,cell+vec2i(0,1),0),textureLoad(depths,cell+vec2i(1,1),0));
  let hit=select(vec4f(0.),vec4f(1.),limit>sampleDepth);
  return mix(mix(hit.x,hit.y,phase.x),mix(hit.z,hit.w,phase.x),phase.y);
}`)

// Contact-hardening showroom shadows. The two discs repeat the 22 blocker
// taps and 33 refinement taps used by the WebGL showroom floor.
function discSamples(count,rotation){
  return Array.from({length:count},(_,index)=>{
    const theta=index*2.39996323+rotation,radius=Math.sqrt((index+.5)/count)
    return 'vec2f('+(Math.cos(theta)*radius).toFixed(9)+','+(-Math.sin(theta)*radius).toFixed(9)+')'
  })
}
const floorVisibility=wgslFn(`fn floorVisibility(depths:texture_depth_2d,p:vec3f,zoom:f32,slope:f32,rise:f32,scale:f32)->f32{
  if(any(p<vec3f(0.))||any(p>vec3f(1.))){return 1.;}
  let size=vec2f(textureDimensions(depths));
  let phase=fract(p.xy*size-.5);
  var separation=0.;
  var blocked=0.;
  for(var i=0;i<4;i++){
    let corner=vec2f(f32(i%2),f32(i/2));
    let delta=corner-phase;
    let weight=vec2f(1.)-abs(delta);
    let gap=floorGap(depths,p,delta/size,slope/zoom);
    separation+=weight.x*weight.y*gap;
    blocked+=weight.x*weight.y*sign(gap);
  }
  let contact=blocked;
  separation*=6.;
  blocked*=6.;
  let limit=.0105*zoom;
  var hits=0.;
  for(var i=0;i<22;i++){
    let disc=floorDisc(i,rise);
    let gap=floorGap(depths,p,disc*limit,slope/zoom);
    let w=1.-.75*dot(disc,disc);
    separation+=gap*w;
    blocked+=sign(gap)*w;
    hits+=sign(gap);
  }
  if(blocked<=0.){return 1.;}
  let radius=min(limit,separation/blocked*scale*.9*zoom);
  let softness=smoothstep(.65,2.8,radius*size.y);
  if(softness<=0.){return 1.-contact;}
  var first=22;
  if(radius<limit){first=0;hits=0.;}
  for(var i=first;i<55;i++){
    hits+=sign(floorGap(depths,p,floorDisc(i,rise)*radius,slope/zoom));
  }
  return 1.-mix(contact,hits/55.,softness);
}
const floorOffsets=array<vec2f,55>(${discSamples(22,0)},${discSamples(33,Math.PI)});
fn floorDisc(i:i32,rise:f32)->vec2f{
  return floorOffsets[i]*vec2f(1.,rise);
}
fn floorGap(depths:texture_depth_2d,p:vec3f,delta:vec2f,slope:f32)->f32{
  let size=vec2i(textureDimensions(depths));
  let cell=clamp(vec2i((p.xy+delta)*vec2f(size)),vec2i(0),size-vec2i(1));
  let depth=textureLoad(depths,cell,0);
  return max(0.,p.z-delta.y*slope-depth);
}`)

class SunLightNode extends DirectionalLightNode{
  setup(builder){
    const {renderer,object,context,scene}=builder
    // Unlit vertex-colour scenery has no direct-light lobe or normal field.
    if(builder.material.isMeshBasicMaterial||builder.material.isMeshBasicNodeMaterial)return
    const light=this.light,shadow=light.shadow
    let shadowMask=float(1)
    if(light.castShadow&&object.receiveShadow&&renderer.shadowMap.enabled&&shadow.map){
      const ground=object.material?.customProgramCacheKey?.()?.includes('-ground-shadow')
      const floor=object.material?.isShadowMaterial
      // normalWorld uses a vertex varying in r170. Keep derivative-based
      // flat normals in the fragment stage when applying the receiver bias.
      const normal=builder.material.flatShading?normalView.transformDirection(cameraViewMatrix):normalWorld
      // Static receivers can skip object uploads after a camera switch. Keep
      // each light's shadow parameters with the camera's per-render uniforms.
      const position=ground?positionWorld:positionWorld.add(normal.mul(uniform(0).setGroup(renderGroup).onRenderUpdate(()=>shadow.normalBias)))
      const point=uniform(shadow.matrix).setGroup(renderGroup).mul(vec4(position,1))
      const coord=point.xyz.div(point.w).flipY().setZ(point.z.mul(2).sub(1))
      const depths=texture(shadow.map.depthTexture,vec2(0))
      const bias=uniform(0).setGroup(renderGroup).onRenderUpdate(()=>shadow.bias)
      const intensity=uniform(1).setGroup(renderGroup).onRenderUpdate(()=>shadow.intensity)
      const {camera}=shadow,span=camera.far-camera.near
      if(floor){
        const {x,y,z}=light.position,extent=camera.top-camera.bottom
        const zoom=uniform(1).setGroup(renderGroup).onRenderUpdate(()=>camera.zoom)
        const value=floorVisibility(depths,coord.setZ(coord.z.add(bias)),zoom,Math.hypot(x,z)/y*extent/span,y/light.position.length(),.055*span/extent)
        shadowMask=value.oneMinus().mul(intensity).oneMinus()
      }else if(!ground&&scene.userData?.sun===light&&object.material?.isMeshLambertMaterial){
        shadowMask=sceneryVisibility(depths,coord,bias).oneMinus().mul(intensity).oneMinus()
      }else{
        const wet=!!ground&&scene.backgroundBlurriness>0&&!!object.material.isMeshStandardMaterial
        const layer=ground&&raceCascade(shadow)
        const scale=layer?uniform(0).setGroup(renderGroup).onRenderUpdate(()=>layer.disk.value):float(0)
        const sample=visibility(depths,coord,bias,span,!!ground,wet,scale,scene.userData?.sun===light).toVar()
        let blocked=sample.x.oneMinus()
        if(layer?.shadow?.map){
          const outer=texture(layer.shadow.map.depthTexture,vec2(0))
          blocked=blocked.add(outerVisibility(outer,coord,uniform(layer.transform.value).setGroup(renderGroup),
            uniform(layer.params.value).setGroup(renderGroup)))
        }
        shadowMask=blocked.mul(intensity).oneMinus()
        if(ground){
          const {lightingModel}=context,indirect=lightingModel.indirect
          lightingModel.indirect=function(state,stack,builder){
            indirect.call(this,state,stack,builder)
            state.reflectedLight.indirectDiffuse.mulAssign(sample.z.mul(intensity).mul(wet ? .23 : .16).oneMinus())
            if(wet)state.reflectedLight.indirectSpecular.mulAssign(sample.y.mul(intensity).mul(.52).oneMinus())
          }
        }
      }
    }
    context.lightingModel.direct({lightDirection:lightTargetDirection(light),lightColor:this.colorNode.mul(shadowMask),
      reflectedLight:context.reflectedLight,shadowMask},builder.stack,builder)
  }
}

const reverseSide=[BackSide,FrontSide,DoubleSide]
function casterMaterial(material,source,side){
  const depth=new NodeMaterial()
  depth.isShadowNodeMaterial=true
  depth.fog=false
  depth.colorWrite=false
  // Concrete and glazing can install a colour-only UV varying through their
  // position node. Keep deforming bodywork and tyres on their live nodes.
  depth.positionNode=material.venueStaticPosition?null:material.positionNode??null
  depth.depthNode=material.depthNode??null
  depth.side=side
  depth.fragmentNode=material.shadowNode??vec4(0,0,0,1)
  depth.casterVersion=source.version
  if(!material.shadowNode&&source.alphaTest>0){
    // TSL texture nodes capture a particular atlas and UV channel. Rebuild
    // only when that binding changes. Matrix and opacity remain live inputs.
    const {map,alphaMap}=source,channel=map?.channel,alphaChannel=alphaMap?.channel
    depth.staleCutout=()=>map!==source.map||alphaMap!==source.alphaMap||channel!==map?.channel||alphaChannel!==alphaMap?.channel
    let alpha=uniform(source.opacity).onObjectUpdate(()=>source.opacity)
    if(source.map)alpha=alpha.mul(texture(source.map).a)
    if(source.alphaMap)alpha=alpha.mul(texture(source.alphaMap).g)
    const threshold=uniform(source.alphaTest).onObjectUpdate(()=>source.alphaTest)
    depth.fragmentNode=Fn(()=>{
      Discard(alpha.lessThan(threshold))
      return vec4(0,0,0,1)
    })()
  }
  return depth
}

// Filtering at renderObject is too late. By then Three has already culled,
// sorted and queued every road ribbon, spectator and blade of grass. Borrow
// live branches in their existing world transforms without reparenting. Stop
// at a caster parent so its descendants only enter the render list once.
function casterView(world){
  const depthScene=new Scene(),roots=depthScene.children
  depthScene.matrixWorldAutoUpdate=false
  // Keep the track instance layout and light-frustum GPU culling on the
  // borrowed view. Do not bring over the world's lights or render hooks.
  if(world.userData?.sun)depthScene.userData.sun=world.userData.sun
  let count=0,warming=false
  function visit(object){
    if(!object.visible)return
    if(object.castShadow&&(!warming||object.frustumCulled===false)&&(object.isMesh||object.isPoints||object.isLine)){
      roots[count++]=object
      return
    }
    for(let i=0;i<object.children.length;i++)visit(object.children[i])
  }
  function collect(warmup=false){
    count=0;warming=warmup
    visit(world)
    roots.length=count
    return depthScene
  }
  return {scene:depthScene,collect}
}

export function installNativeSun(renderer){
  renderer.library.lightNodes.set(DirectionalLight,SunLightNode)
  const passes=new WeakMap(),worlds=new WeakMap(),casters=new WeakMap()
  // compileWorld marks representative layouts as uncullable. Use the same
  // scene identity for their pipeline keys without queueing the whole grid.
  passes.castersFor=scene=>worlds.get(scene)?.nearCasters.collect(true)
  // r170 shares a material monitor across multiple static draw entries. Only
  // the first entry is guaranteed to refresh each pass. When a shadow target
  // resizes, its GPU views are destroyed while the DepthTexture stays alive.
  // Refresh each receiver once, including culled meshes that return later.
  let generation=0
  const {needsRefresh}=renderer._nodes
  renderer._nodes.needsRefresh=function(entry){
    const refresh=needsRefresh.call(this,entry)
    if(!entry.object.receiveShadow||entry.shadowGeneration===generation)return refresh
    entry.shadowGeneration=generation
    return true
  }
  function shadowTarget(x,y){
    const target=new RenderTarget(x,y,{format:RedFormat,depthTexture:new DepthTexture(x,y)})
    target.addEventListener('dispose',()=>generation++)
    return target
  }
  function configure(scene){
    if(worlds.has(scene))return
    const sun=scene.userData.sun??(scene.userData.mirror&&scene.children.find(light=>light.isDirectionalLight))
    if(!sun)return
    const {shadow}=sun,camera=shadow.camera,layer=raceCascade(shadow)
    const before=scene.onBeforeRender
    const nearCasters=casterView(scene)
    worlds.set(scene,{before,sun,nearCasters})
    let map,outerMap
    scene.onBeforeRender=function(renderer,world,view,target){
      before.call(this,renderer,world,view,target)
      if(!renderer.isWebGPURenderer||!renderer.shadowMap.enabled||!sun.castShadow)return
      if(layer&&!layer.shadow.map){
        // Keep the depth texture identity through all adaptive tiers. A 1x1
        // fallback lets prewarming bind a real depth view before the first lap.
        outerMap??=shadowTarget(1,1)
        layer.shadow.map=outerMap
      }
      const {x,y}=shadow.mapSize
      if(!shadow.map){
        // r170 requires a color attachment even though casters disable color
        // writes. Keep only R8 alongside the depth texture used by receivers.
        map??=shadowTarget(x,y)
        map.setSize(x,y)
        shadow.map=map
        shadow.needsUpdate=true
      }
      if(renderer._compilationPromises){
        renderer.initRenderTarget(shadow.map)
        if(layer)renderer.initRenderTarget(layer.shadow.map)
        return
      }
      if(layer&&renderer.shadowMap.autoUpdate&&layer.prepare(renderer,view)){
        const far=layer.shadow,level=renderer.getActiveMipmapLevel(),face=renderer.getActiveCubeFace()
        const old=renderer.getRenderTarget(),clear=renderer.autoClear,clearDepth=renderer.autoClearDepth,sort=renderer.sortObjects
        far.camera.layers.mask=view.layers.mask
        passes.set(far.camera,view)
        try{
          renderer.autoClear=renderer.autoClearDepth=true
          renderer.sortObjects=false
          renderer.setRenderTarget(far.map)
          layer.beginDraw()
          renderer.render(layer.staticScene,far.camera)
          far.needsUpdate=false
          layer.commit()
        }finally{
          layer.endDraw()
          renderer.sortObjects=sort
          passes.delete(far.camera)
          renderer.autoClear=clear;renderer.autoClearDepth=clearDepth
          renderer.setRenderTarget(old,face,level)
        }
      }
      if(!renderer.shadowMap.autoUpdate||!shadow.autoUpdate&&!shadow.needsUpdate)return
      camera.coordinateSystem=renderer.coordinateSystem
      camera.updateProjectionMatrix()
      camera.layers.mask=view.layers.mask
      shadow.updateMatrices(sun)
      shadow.map.setSize(x,y)
      const old=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel()
      const clear=renderer.autoClear,clearDepth=renderer.autoClearDepth,sort=renderer.sortObjects
      passes.set(camera,view)
      try{
        // Depth-only draws do not require painter ordering. The auxiliary
        // scene has no sky, environment, lights or camera-driven LOD hooks.
        renderer.sortObjects=false
        renderer.autoClear=renderer.autoClearDepth=true
        renderer.setRenderTarget(shadow.map)
        renderer.render(nearCasters.collect(),camera)
        shadow.needsUpdate=false
      }finally{
        renderer.autoClear=clear
        renderer.autoClearDepth=clearDepth
        renderer.sortObjects=sort
        passes.delete(camera)
        renderer.setRenderTarget(old,face,level)
      }
    }
  }
  function release(scene){
    const world=worlds.get(scene)
    if(!world)return
    scene.onBeforeRender=world.before
    const {shadow}=world.sun
    const layer=raceCascade(shadow)
    // A scene can be released between compileAsync and the first draw, or
    // during device recovery. Drop both borrowed roots and their draw lists.
    for(const borrowed of [world.nearCasters.scene,layer?.staticScene]){
      if(!borrowed)continue
      borrowed.children.length=0
      renderer._renderLists?.lists?.weakMap?.delete(borrowed)
      for(const contexts of Object.values(renderer._renderContexts?.chainMaps??{}))contexts.weakMap?.delete(borrowed)
    }
    layer?.dispose()
    shadow.map?.dispose()
    shadow.map=null
    shadow.needsUpdate=true
    worlds.delete(scene)
  }
  function releaseMaterial(material){
    const depth=casters.get(material)
    if(!depth)return
    material.removeEventListener('dispose',depth.releaseCaster)
    casters.delete(material)
    depth.dispose()
  }
  function draw(object,scene,camera,geometry,source,material,group,lights){
    let depth=casters.get(material)
    // Shadow side is not part of Material.version. A changed culled face
    // requires a fresh native pipeline even if the alpha bindings are stable.
    const side=source.shadowSide??reverseSide[source.side]
    if(depth&&(depth.casterVersion!==source.version||depth.side!==side||depth.staleCutout?.())){
      releaseMaterial(material)
      depth=null
    }
    if(!depth){
      depth=casterMaterial(material,source,side)
      depth.releaseCaster=()=>releaseMaterial(material)
      material.addEventListener('dispose',depth.releaseCaster)
      casters.set(material,depth)
    }
    const view=passes.get(camera)
    object.onBeforeShadow(renderer,object,view,camera,geometry,depth,group)
    try{
      // Ribbon hooks can trim an entire light-space interval. Keep the
      // callbacks balanced and let compileAsync prepare zero-count previews.
      const range=geometry.drawRange
      if(!renderer._compilationPromises&&((object.isInstancedMesh&&object.count===0)||
         (range?.count===0&&!range.ribbonTail)||group?.count===0))return
      renderer._handleObjectFunction(object,depth,scene,camera,lights,group,'sun')
    }
    finally{object.onAfterShadow(renderer,object,view,camera,geometry,depth,group)}
  }
  return {configure,release,releaseMaterial,draw,passes}
}
