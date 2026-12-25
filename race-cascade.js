import {Box3,DirectionalLight,DynamicDrawUsage,Frustum,Matrix4,MeshDepthMaterial,PCFSoftShadowMap,RGBADepthPacking,Scene,Vector3,Vector4} from 'three'
import {weatherInputs} from './weather-volume-inputs.js'

const cascades=new WeakMap(),bridges=new WeakMap()

// The cached map is recentered in jumps. Its visible edge, however, must
// follow the near grid continuously. Leave four metres for snapped texels
// and the full anisotropic footprint even on the 1024 tier.
const farSpan=352,travel=24
export const farFadeStart=(travel+4)/farSpan
export const farFadeEnd=farFadeStart+42/farSpan
// Leave a clear rim for a 1.5 texel near footprint even at 256. Blend in
// depth too so a bank can cross the clip plane without a stripe of light.
export const nearFadeStart=.006,nearFadeEnd=.088

// Foliage atlases can be swapped or scrolled without a material recompile.
// Track depth inputs once per material in each near or far snapshot. A
// cloned texture can receive new pixels via its shared source independently.
export function cutoutChanged(material,states,scan,webgl=false){
  if(Array.isArray(material)){
    let dirty=false
    for(const part of material)if(part&&cutoutChanged(part,states,scan,webgl))dirty=true
    return dirty
  }
  let state=states.get(material)
  if(state?.scan===scan)return false
  if(!state){state={};states.set(material,state)}
  state.scan=scan
  const threshold=material.alphaTest,cutout=threshold>0||material.alphaHash
  // WebGL r170 bumps the colour material's version twice per transparent
  // double-sided view. Its stock packed-depth path copies the actual depth
  // inputs separately. Retain the version for custom and native bindings.
  const version=webgl&&!material.displacementMap&&!material.clipShadows?0:material.version
  let dirty=state.threshold!==threshold||state.hash!==material.alphaHash||state.visible!==material.visible||
    state.side!==material.side||state.shadowSide!==material.shadowSide||state.version!==version||
    state.wireframe!==material.wireframe||state.linewidth!==material.wireframeLinewidth
  state.threshold=threshold;state.hash=material.alphaHash;state.visible=material.visible
  state.side=material.side;state.shadowSide=material.shadowSide;state.version=version
  state.wireframe=material.wireframe;state.linewidth=material.wireframeLinewidth
  if(!cutout)return dirty
  if(state.opacity!==material.opacity){state.opacity=material.opacity;dirty=true}
  for(const key of cutoutMaps){
    const texture=material[key],previous=state[key]
    if(!texture){
      if(previous){dirty=true;state[key]=null}
      continue
    }
    if(texture.matrixAutoUpdate)texture.updateMatrix()
    if(!previous||previous.id!==texture.id||previous.version!==texture.version||
       previous.source!==texture.source?.id||previous.sourceVersion!==texture.source?.version||
       previous.channel!==texture.channel||!previous.matrix.equals(texture.matrix)){
      const next=state[key]??={matrix:texture.matrix.clone()}
      next.id=texture.id;next.version=texture.version;next.channel=texture.channel
      next.source=texture.source?.id;next.sourceVersion=texture.source?.version
      next.matrix.copy(texture.matrix);dirty=true
    }
  }
  return dirty
}
const cutoutMaps=['map','alphaMap']
export const raceCascade=shadow=>cascades.get(shadow)

// An upload is not necessarily motion. Camera crews and brake boards can
// rewrite an identical active prefix at 30 Hz. Compare the exact uploaded
// floats only when the dynamic stream advances. Static trees need no copy.
function rigidStream(attribute,count){
  return attribute?.usage===DynamicDrawUsage&&attribute.itemSize===16&&!attribute.isInterleavedBufferAttribute&&
    attribute.array instanceof Float32Array&&!attribute.normalized&&count>=0&&count<=attribute.count
}

export function instanceChanges(rec,attribute,count,visit){
  const version=attribute?.version??attribute?.data?.version
  const reset=rec.stream!==attribute||rec.active!==count
  if(!reset&&rec.revision===version)return false
  rec.stream=attribute;rec.active=count;rec.revision=version
  const data=attribute?.array
  if(!rigidStream(attribute,count)){
    rec.pose=null
    return true
  }
  const end=count*16
  if(reset||!rec.pose){rec.pose=data.slice(0,end);return true}
  const old=rec.pose
  let changed=false
  for(let offset=0;offset<end;offset+=16){
    for(let i=offset;i<offset+16;i++)if(old[i]!==data[i]){
      changed=true
      if(visit){visit(old,offset);visit(data,offset)}
      break
    }
  }
  if(changed)old.set(data.subarray(0,end))
  return changed
}

function attachGL(renderer,scene,state){
  const api=renderer.shadowMap
  let bridge=bridges.get(api)
  if(!bridge){
    const worlds=new WeakMap(),original=api.render
    // r170 normally switches one depth material between regular meshes and
    // both instance layouts. Each switch reconstructs its program key and
    // active uniforms. Opaque packed depth never reads the colour texture,
    // so keep a stable program per layout for both sun cameras. Custom depth,
    // clipping, cutouts and displaced meshes stay on the stock path.
    const layouts=[]
    let submit
    function submitDepth(camera,world,geometry,depth,mesh,group){
      if(depth.isMeshDepthMaterial&&depth.depthPacking===RGBADepthPacking&&mesh.isMesh&&
          !mesh.customDepthMaterial&&!depth.alphaTest&&!depth.alphaHash&&!depth.displacementMap&&
          !depth.wireframe&&!depth.clipShadows&&!mesh.isSkinnedMesh&&!mesh.isBatchedMesh&&
          !mesh.morphTargetInfluences&&!mesh.morphTexture&&!Object.hasOwn(mesh,'onBeforeShadow')){
        const layout=mesh.isInstancedMesh?(mesh.instanceColor?2:1):0
        const packed=layouts[layout]??=new MeshDepthMaterial({depthPacking:RGBADepthPacking})
        packed.side=depth.side
        depth=packed
      }
      return submit.call(renderer,camera,world,geometry,depth,mesh,group)
    }
    // r170 only has a valid render state inside its own shadow callback.
    // The auxiliary light never enters the color pass.
    api.render=function(lights,world,view){
      const layer=worlds.get(world)
      if(!layer||!api.enabled||!api.autoUpdate||api.type!==PCFSoftShadowMap){
        return original.call(api,lights,world,view)
      }
      const install=!submit&&typeof renderer.renderBufferDirect==='function'
      if(install){submit=renderer.renderBufferDirect;renderer.renderBufferDirect=submitDepth}
      try{
        const pending=api.needsUpdate
        try{
          if(layer.prepare(renderer,view)){
            // WebGLShadowMap restores the previous framebuffer only on
            // success. An interrupted patch must not leave its scissor or
            // depth target bound for a later camera or recovery frame.
            const target=renderer.getRenderTarget?.(),face=renderer.getActiveCubeFace?.()
            const mip=renderer.getActiveMipmapLevel?.()
            try{
              const casters=layer.beginDraw()
              original.call(api,layer.lights,casters,view)
            }catch(error){
              renderer.setRenderTarget?.(target,face,mip)
              throw error
            }
            finally{layer.endDraw()}
            layer.commit()
          }
        }finally{api.needsUpdate=pending}
        return original.call(api,lights,world,view)
      }finally{
        if(install){renderer.renderBufferDirect=submit;submit=null}
      }
    }
    bridge={worlds,original,layouts,wrapper:api.render,users:0}
    bridges.set(api,bridge)
  }
  bridge.worlds.set(scene,state)
  bridge.users++
  return ()=>{
    bridge.worlds.delete(scene)
    if(--bridge.users===0){
      for(const material of bridge.layouts)material?.dispose()
      bridge.layouts.length=0
      if(api.render===bridge.wrapper){api.render=bridge.original;bridges.delete(api)}
    }
  }
}

export function installRaceCascade(scene,sun,settings){
  if(!(settings.quality>=2))return
  const near=sun.shadow,light=new DirectionalLight(),shadow=light.shadow
  const staticScene=new Scene(),center=new Vector3(),previous=new Vector3(),axis=new Vector3(),savedAxis=new Vector3()
  const up=new Vector3(),right=new Vector3(),eye=new Vector3(),rotation=new Matrix4()
  // At the track's solar elevation, 148 m along light-space Y projects to
  // 236 m along the ray on flat ground. Reserve depth for tall grandstands,
  // sloping roads and motion parallel to the sun between cache updates.
  const span=farSpan,range=736,axialTravel=48
  light.name='race-static-sun'
  shadow.autoUpdate=false
  Object.assign(shadow.camera,{left:-span/2,right:span/2,top:span/2,bottom:-span/2,near:.5,far:range+.5})
  shadow.camera.updateProjectionMatrix()
  staticScene.matrixWorldAutoUpdate=false
  const map={value:null},transform={value:new Vector4()},params={value:new Vector4()},disk={value:0}
  const stats={renders:0,reuses:0,casters:0,enabled:false,texels:0,nearSpan:120,farSpan:span,
    scans:0,recenters:0,changes:0,proxies:0,patches:0,patchedTexels:0}
  let owner,ownerApi,detach,primaryView,ready=false,valid=false,size=0,mask,serial=0,epoch=0,lastEpoch=-1
  const records=[],lastUp=new Vector3(),dynamic=new Set(),proxies=[]
  // w=0 has no far depth, .75 selects the single bilinear footprint for
  // auxiliary views and reduced detail, 1 permits long-axis filtering.
  function sampling(view=primaryView){
    // Photographic accumulation freezes depth after the first lens sample.
    // Keep its penumbra on every sample and reduce only the auxiliary views.
    const frozenPhoto=near.camera.zoom>1&&view===primaryView
    const reduced=(ownerApi?.autoUpdate===false&&!frozenPhoto)||(settings.detailScale??1)<.95
    // Cloud transmission already attenuates direct radiance. Broaden just
    // the penumbra here, without dimming either the sun or the sky twice.
    const transmission=scene.userData.cloudTransmission
    const cloud=Number.isFinite(transmission)?Math.min(.35,Math.max(0,1-transmission)):0
    disk.value=reduced?0:(settings.wet ? .014 : .00465)*(1+1.6*cloud)/stats.nearSpan
    return reduced ? .75 : 1
  }
  function invalidate(){valid=ready=stats.enabled=false;params.value.w=disk.value=0}
  // Orthographic coordinates are affine. Project the old AND new bounds of
  // each moving instance so previously obscured surfaces are redrawn too.
  // Leave a two-texel guard for float32 transforms and rasterization.
  const region=new Box3(),footprint=new Box3(),projection=new Matrix4(),pose=new Matrix4()
  const patch=new Scene(),crop=new Frustum(),savedScissor=new Vector4()
  patch.matrixWorldAutoUpdate=false
  let localBox,partial=false,scissored=false,invalidBounds=false
  function includePose(data,offset){
    if(!localBox)return
    pose.fromArray(data,offset).premultiply(projection)
    footprint.copy(localBox).applyMatrix4(pose)
    const {min,max}=footprint,pad=2/size
    if(!Number.isFinite(min.x+min.y+min.z+max.x+max.y+max.z)){invalidBounds=true;return}
    if(max.x< -pad||min.x>1+pad||max.y< -pad||min.y>1+pad||max.z< -pad||min.z>1+pad)return
    region.union(footprint)
  }
  function patchCasters(){
    const {min,max}=region,target=shadow.map
    const x=Math.max(0,Math.floor(min.x*size)-2),y=Math.max(0,Math.floor(min.y*size)-2)
    const right=Math.min(size,Math.ceil(max.x*size)+2),top=Math.min(size,Math.ceil(max.y*size)+2)
    const area=(right-x)*(top-y)
    if(!(area>0&&area<size*size*.5)||target.scissorTest||!target.scissor||target.samples||
        target.width!==size||target.height!==size)return staticScene
    // r170 binds the target (including its scissor) immediately before the
    // clear. Keep the full viewport, projection, UV phase and depth range.
    savedScissor.copy(target.scissor)
    target.scissor.set(x,y,right-x,top-y)
    scissored=target.scissorTest=true
    crop.copy(shadow.getFrustum())
    const planes=crop.planes,pitch=span/size
    planes[0].constant-=(size-right-1)*pitch
    planes[1].constant-=(x-1)*pitch
    planes[2].constant-=(y-1)*pitch
    planes[3].constant-=(size-top-1)*pitch
    for(const mesh of staticScene.children){
      // A dynamic batch's aggregate sphere can lag the uploaded matrices.
      if(!mesh.frustumCulled||mesh.children.length||mesh.instanceMatrix?.usage===DynamicDrawUsage||
         mesh.material.displacementMap||Array.isArray(mesh.material)||crop.intersectsObject(mesh))patch.children.push(mesh)
    }
    stats.patches++;stats.patchedTexels+=area
    return patch
  }
  // Borrow stable geometry and leaf cutouts, or omit distant fasteners. The
  // driver's current LOD is restored before the near pass, even on failure.
  function beginDraw(){
    for(const index of proxies){
      const mesh=staticScene.children[index],rec=records[index]
      rec.liveGeometry=mesh.geometry;rec.liveMaterial=mesh.material;rec.liveCount=mesh.count
      mesh.geometry=mesh.farShadowGeometry??mesh.geometry
      mesh.material=rec.mat
      if(mesh.farShadowCount!=null)mesh.count=rec.amount
    }
    return partial?patchCasters():staticScene
  }
  function endDraw(){
    if(scissored){
      shadow.map.scissor.copy(savedScissor)
      shadow.map.scissorTest=scissored=false
      patch.children.length=0
    }
    for(const index of proxies){
      const mesh=staticScene.children[index],rec=records[index]
      if(!rec.liveGeometry)continue
      mesh.geometry=rec.liveGeometry;mesh.material=rec.liveMaterial
      if(mesh.farShadowCount!=null)mesh.count=rec.liveCount
      rec.liveGeometry=rec.liveMaterial=null
    }
  }
  function clearCasters(){
    staticScene.children.length=records.length=stats.casters=0
    patch.children.length=0
    partial=false
    proxies.length=stats.proxies=0
    dynamic.clear()
  }
  function dispose(){
    owner?.domElement?.removeEventListener?.('webglcontextlost',invalidate)
    detach?.();detach=null;owner=ownerApi=primaryView=null
    shadow.dispose();shadow.map=shadow.mapPass=null
    clearCasters();invalidate();map.value=null;size=stats.texels=0
  }
  function bind(renderer){
    // Context restoration replaces WebGLShadowMap on the same renderer.
    if(owner===renderer&&ownerApi===renderer.shadowMap)return
    if(owner)dispose()
    owner=renderer;ownerApi=renderer.shadowMap
    if(renderer.isWebGLRenderer&&ownerApi.render){
      detach=attachGL(renderer,scene,state)
      owner.domElement?.addEventListener?.('webglcontextlost',invalidate)
    }
  }
  // Borrow live static meshes without reparenting. Streamed woodlands, mutable
  // rails and LOD swaps invalidate the cache independently of camera motion.
  const depthStates=new WeakMap()
  let scanId=0
  function collect(moved){
    scanId++;stats.scans++
    const frustum=shadow.getFrustum(),children=staticScene.children
    const webgl=owner.isWebGLRenderer===true
    region.makeEmpty()
    invalidBounds=false
    let count=0,proxyCount=0,dirty=false
    dynamic.clear()
    for(const rig of weatherInputs.get(scene)?.vehicles??[])dynamic.add(rig.root)
    function visit(mesh){
      if(!mesh.visible||dynamic.has(mesh)||mesh.isGroup&&mesh.children[0]?.userData?.glazing)return
      if(mesh.isMesh&&mesh.castShadow&&!mesh.isSkinnedMesh&&!mesh.customDepthMaterial&&
        !mesh.morphTargetInfluences&&mesh.material.visible!==false&&(mesh.layers.mask&mask)&&
        (!mesh.frustumCulled||frustum.intersectsObject(mesh))){
        const material=mesh.farShadowMaterial??mesh.material,geometry=mesh.farShadowGeometry??mesh.geometry
        const position=geometry.attributes.position,amount=mesh.farShadowCount??mesh.count
        if(mesh.farShadowGeometry||mesh.farShadowMaterial||mesh.farShadowCount!=null)proxies[proxyCount++]=count
        if(cutoutChanged(material,depthStates,scanId,webgl))dirty=true
        const rec=records[count]??={matrix:new Matrix4()}
        const vertex=position?.version??position?.data?.version
        const instance=mesh.instanceMatrix
        // A replacement attribute can start at the same version as its
        // predecessor. Keep the owner too, including both alpha UV channels.
        const cutout=material.alphaTest>0||material.alphaHash
        const map=cutout&&material.map,alpha=cutout&&material.alphaMap
        const uv=map?geometry.attributes[map.channel?'uv'+map.channel:'uv']:null
        const mask=alpha?geometry.attributes[alpha.channel?'uv'+alpha.channel:'uv']:null
        const uvVersion=uv?.version??uv?.data?.version,maskVersion=mask?.version??mask?.data?.version
        const altered=children[count]!==mesh||rec.geometry!==geometry.id||rec.position!==position||rec.vertex!==vertex||
            rec.indexBuffer!==geometry.index||rec.index!==geometry.index?.version||rec.stream!==instance||
            rec.uv!==uv||rec.uvVersion!==uvVersion||rec.mask!==mask||rec.maskVersion!==maskVersion||
            rec.amount!==amount||rec.mat!==material||
            rec.start!==geometry.drawRange.start||
            rec.length!==geometry.drawRange.count||!rec.matrix.equals(mesh.matrixWorld)
        // Only unmodified rigid meshes with ordinary packed depth have local
        // effects. Changes in membership, layout or opacity repaint in full.
        localBox=null
        if(!altered&&!dirty&&!moved&&webgl&&ready&&rigidStream(instance,amount)&&
           rec.revision!==instance.version&&rec.pose&&mesh.isInstancedMesh&&!mesh.children.length&&
           !Array.isArray(material)&&!material.wireframe&&!material.displacementMap&&!material.clipShadows&&
           !Object.hasOwn(mesh,'onBeforeShadow')&&!Object.hasOwn(mesh,'onAfterShadow')&&
           !Object.hasOwn(mesh,'onBeforeRender')&&position&&!position.isGLBufferAttribute){
          // Recompute on position changes even when an importer left stale
          // geometry bounds behind. The box is owned by the depth snapshot.
          if(!rec.bounds)rec.bounds=new Box3().setFromBufferAttribute(position)
          if(!rec.bounds.isEmpty()){
            localBox=rec.bounds
            projection.multiplyMatrices(shadow.matrix,mesh.matrixWorld)
          }
        }
        if(instanceChanges(rec,instance,amount,localBox?includePose:null)&&!localBox)dirty=true
        if(altered){
          dirty=true;children[count]=mesh
          rec.bounds=null
          rec.geometry=geometry.id;rec.position=position;rec.vertex=vertex
          rec.indexBuffer=geometry.index;rec.index=geometry.index?.version
          rec.amount=amount
          rec.uv=uv;rec.uvVersion=uvVersion;rec.mask=mask;rec.maskVersion=maskVersion
          rec.mat=material
          rec.start=geometry.drawRange.start;rec.length=geometry.drawRange.count
          rec.matrix.copy(mesh.matrixWorld)
        }
        count++
      }
      for(const child of mesh.children)visit(child)
    }
    visit(scene)
    localBox=null
    dirty||=invalidBounds||children.length!==count
    records.length=children.length=stats.casters=count
    proxies.length=stats.proxies=proxyCount
    partial=!dirty&&!region.isEmpty()
    return dirty||partial
  }
  function prepare(renderer,view){
    bind(renderer)
    const resolution=near.mapSize.x,detail=settings.detailScale??1
    const enabled=resolution>=1024&&detail>=.75&&renderer.shadowMap.enabled&&renderer.shadowMap.type===PCFSoftShadowMap
    stats.enabled=enabled
    if(!enabled){
      params.value.w=disk.value=0;valid=false
      // A dropped detail tier can last for the rest of a race. Release the
      // far attachments but preserve the texture identities bound by TSL.
      // Temporary render-pass overrides should keep their storage.
      if((resolution<1024||detail<.75)&&size>1){
        ready=false
        clearCasters()
        size=stats.texels=1
        shadow.mapSize.set(1,1)
        map.value=null
        if(shadow.map){
          shadow.map.setSize(1,1)
          // There is no far draw at this tier to initialize a resized depth
          // attachment, but native materials still bind it in the color pass.
          if(renderer.isWebGPURenderer)renderer.initRenderTarget(shadow.map)
        }
      }
      return false
    }
    const nextSize=Math.min(renderer.capabilities.maxTextureSize,resolution>=2048?1536:1024)
    const camera=near.camera,zoom=camera.zoom
    const width=(camera.right-camera.left)/zoom,depth=camera.far-camera.near
    primaryView=view
    stats.nearSpan=width
    center.setFromMatrixPosition(sun.target.matrixWorld)
    axis.setFromMatrixPosition(sun.matrixWorld).sub(center)
    const distance=axis.length()
    if(distance<1e-5){params.value.w=disk.value=0;valid=false;return false}
    axis.divideScalar(distance)
    // Only displacement across a side can exhaust that side's guard band.
    // Driving diagonally or straight into the sun used to waste refreshes.
    const shift=eye.subVectors(center,previous)
    const moved=!valid||!shadow.map||size!==nextSize||mask!==view.layers.mask||
      Math.abs(shift.dot(right))>travel||Math.abs(shift.dot(up))>travel||Math.abs(shift.dot(axis))>axialTravel||
      savedAxis.distanceToSquared(axis)>1e-12||!lastUp.equals(camera.up)
    if(moved){
      stats.recenters++
      size=stats.texels=nextSize;mask=view.layers.mask
      previous.copy(center);savedAxis.copy(axis);lastUp.copy(camera.up)
      shadow.mapSize.set(size,size)
      shadow.map?.setSize(size,size)
      shadow.camera.up.copy(camera.up)
      shadow.camera.coordinateSystem=renderer.coordinateSystem
      shadow.camera.updateProjectionMatrix()
      rotation.lookAt(axis,eye.setScalar(0),camera.up)
      right.setFromMatrixColumn(rotation,0);up.setFromMatrixColumn(rotation,1)
      const pitch=span/size
      light.target.position.copy(right).multiplyScalar(Math.round(center.dot(right)/pitch)*pitch)
        .addScaledVector(up,Math.round(center.dot(up)/pitch)*pitch).addScaledVector(axis,center.dot(axis))
      light.position.copy(light.target.position).addScaledVector(axis,range*.5)
      light.updateMatrixWorld();light.target.updateMatrixWorld();shadow.updateMatrices(light)
    }
    const scan=moved||lastEpoch!==epoch
    let dirty=false
    if(scan){lastEpoch=epoch;dirty=collect(moved)}
    if(!moved&&dirty)stats.changes++
    // Parallel orthographic cameras share a diagonal affine transform in
    // shadow coordinates. Reuse the existing varying even on wet pavement.
    const delta=eye.subVectors(center,light.target.position)
    const ratio=width/span
    transform.value.set(ratio,.5*(1-ratio)+delta.dot(right)/span,.5*(1-ratio)+delta.dot(up)/span,
      (range*.5-distance+camera.near-shadow.camera.near-delta.dot(axis))/range)
    params.value.set(depth/range,-.16*span/size/range,size,ready?sampling():0)
    if(!moved&&!dirty&&ready){stats.reuses++;return false}
    shadow.needsUpdate=true;valid=false
    return true
  }
  function commit(){
    valid=ready=true;stats.renders++;map.value=shadow.map.texture;params.value.w=sampling()
  }
  const state={shadow,lights:[light],staticScene,transform,params,map,disk,bind,prepare,beginDraw,endDraw,commit,dispose,stats}
  cascades.set(near,state)
  scene.userData.sunCascades=stats
  const before=scene.onBeforeRender,release=scene.userData.dispose,update=scene.userData.update
  scene.onBeforeRender=function(renderer,world,view,target){
    before.call(this,renderer,world,view,target)
    bind(renderer)
    if(!renderer.shadowMap.enabled){valid=false;params.value.w=disk.value=0;stats.enabled=false}
    else if(ready&&valid)params.value.w=sampling(view)
  }
  scene.userData.update=sim=>{
    update?.(sim)
    epoch=Number.isFinite(sim.clock)?Math.floor(sim.clock*6):Math.floor(++serial/10)
  }
  scene.userData.dispose=()=>{dispose();cascades.delete(near);release?.()}
  return state
}
