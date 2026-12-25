import {BackSide,DataTexture,DoubleSide,Matrix3,Matrix4,NearestFilter,Vector2,Vector3,Vector4} from 'three'
import {scheduleWorkers} from './worker-budget.js'
import {photoTraceWorker} from './ray-photo-worker.js'
import {photoLights,samePhotoLights} from './ray-light-pool.js'
import {driveHierarchy} from './ray-drive-bvh.js'
import {captureArchitectureSlices,architectureChanged} from './ray-architecture.js'
import {captureWoodland} from './ray-drive-woodland.js'
import {capturePhotoCrossing} from './ray-drive-road.js'

// A map keeps the optional sampling path off ordinary drive materials.
// It is populated only after a whole sample pass is ready for presentation.
const fields=new WeakMap()
export const photoField=surface=>fields.get(surface)
const probeSurfaces=new WeakMap()
const crossings=new WeakMap()
export function photoProbeNormal(rig,normal,uniforms,sim){
  // The forced probe at photo entry has the exact station even in a
  // stacked crossing. A rig can outlive several tracks, so keep this
  // frozen pose on the race scene and never retain the simulator.
  const scene=rig.root.parent
  if(scene){
    if(sim?.path&&Number.isFinite(sim.progress)){
      const prior=crossings.get(scene)
      if(prior?.path!==sim.path||prior.progress!==sim.progress)crossings.set(scene,{path:sim.path,progress:sim.progress})
    }else crossings.delete(scene)
  }
  // The paint probe may already be frozen when the user first enables
  // photography. Retain only the live vectors, never its GPU resources.
  const frame=uniforms?.barrierFrame?.value,shape=uniforms?.pavementShape?.value,limits=uniforms?.barrierLimits?.value
  const previous=probeSurfaces.get(rig)
  if(!previous||previous.normal!==normal||previous.frame!==frame||previous.shape!==shape||previous.limits!==limits){
    probeSurfaces.set(rig,{normal,frame,shape,limits})
  }
}
function roadShape(probe){
  const frame=probe?.frame,shape=probe?.shape
  if(!frame||!shape)return []
  return [frame.x,frame.y,shape.x,shape.y,shape.z]
}
let enabled=false,current=null

// Only completed, published passes count. A scheduled worker has not yet
// contributed a ray to the image, and moving the camera drops every count.
// lampRays is the direct-light budget at first hits. Secondary specular
// and diffuse paths report their extra lamp visibility rays separately.
const emptyStats={pass:0,spacing:1,rays:0,triangles:0,receivers:0,primaryRays:0,primaryHits:0,
  secondaryRays:0,secondaryHits:0,tertiaryRays:0,tertiaryHits:0,diffuseRays:0,diffuseHits:0,sunRays:0,sunBlocked:0,
  convergedPixels:0,occludedPixels:0,samples:0,roadReturns:0,reused:false,empty:false,
  lampRays:0,lampBlocked:0,secondaryLampRays:0,secondaryLampBlocked:0,
  structureTriangles:0,structureHits:0,structureBlocked:0,woodlandTriangles:0,woodlandHits:0,woodlandBlocked:0,
  sourceTriangles:0,clusteredParts:0,meanVariance:0,meanCoverageVariance:0,denoisedPixels:0,
  preparationMs:0,tracingMs:0,filterMs:0}
export function photoTraceStatus(){
  const phase=!enabled?'off':typeof Worker==='undefined'?'unavailable':current?.phase??'waiting'
  return {phase,...(current?.stats??emptyStats)}
}

function discardWorker(state){
  clearTimeout(state.idle)
  state.cached=false
  if(state.worker){
    state.worker.onmessage=state.worker.onerror=state.worker.onmessageerror=null
    state.worker.terminate();state.worker=null
  }
  if(state.url){URL.revokeObjectURL(state.url);state.url=null}
}

function releaseJob(state,preserve=false){
  clearTimeout(state.start);clearTimeout(state.timeout)
  if(preserve&&state.worker){
    state.worker.onmessage=state.worker.onerror=state.worker.onmessageerror=null
    if(state.url){URL.revokeObjectURL(state.url);state.url=null}
    if(!state.cached){
      state.cached=true
      // An idle worker holds only one hierarchy, and no scheduler slot.
      // Continuous dragging must not renew this expiry on every frame.
      state.idle=setTimeout(()=>discardWorker(state),state.small?4500:8500)
    }
  }else discardWorker(state)
  state.job?.release();state.job=null
}

function releaseField(state){
  if(!state.field)return
  for(const material of state.surfaces){
    if(fields.get(material)!==state.field)continue
    fields.delete(material)
    material.needsUpdate=true
  }
  state.field.texture.dispose()
  state.field=null
}

function stop(){
  if(!current)return
  releaseJob(current);releaseField(current)
  current.scene.removeEventListener?.('childadded',current.invalidateGroups)
  current.scene.removeEventListener?.('childremoved',current.invalidateGroups)
  current.renderer.domElement.removeEventListener('webglcontextlost',stop)
  current=null
}

export function photoTrace(active){
  enabled=!!active
  if(!enabled)stop()
}

function lightAt(scene,covered){
  const sun=scene.userData.sun
  const exposure=covered?.17:1
  let light=[0,1,0,0,0,0,.62*exposure]
  const intensity=Math.max(0,scene.environmentIntensity??1)
  if(sun){
    const direction=new Vector3().subVectors(sun.position,sun.target.position).normalize()
    const gain=covered||sun.visible===false?0:Math.max(0,sun.intensity)/Math.PI
    light=[direction.x,direction.y,direction.z,sun.color.r*gain,sun.color.g*gain,sun.color.b*gain,
      exposure*Math.min(.6,.28+gain*.18)*Math.min(1,intensity)]
  }
  // The sky sampler excludes the solar disk. Apply scene IBL intensity
  // once, independently of the camera's background and exposure settings.
  const sky=scene.userData.driveSky
  if(sky?.diffuse?.length===3&&sky.diffuse.every(Number.isFinite)){
    const fill=scene.children.find(node=>node.isHemisphereLight)
    const hemi=fill?.visible?fill.intensity/Math.PI:0
    // Older panoramas could contain no samples in the solar annulus at
    // night. Never let a missing channel invalidate every exposure.
    for(const rgb of [sky.diffuse,sky.horizon,sky.circumsolar]){
      for(let i=0;i<3;i++){
        const channel=Number.isFinite(rgb?.[i])?rgb[i]:Number.isFinite(sky.horizon?.[i])?sky.horizon[i]:sky.diffuse[i]
        light.push(Math.min(8,Math.max(0,exposure*(channel*intensity+hemi*(fill?.color['rgb'[i]]??0)))))
      }
    }
    // Match the lower hemisphere used by the live irradiance worker.
    for(let i=0;i<3;i++)light.push(Math.min(8,Math.max(0,exposure*(
      .14*sky.diffuse[i]*intensity+hemi*(fill?.groundColor['rgb'[i]]??0)))))
  }
  return light
}

function materialSample(surface,own){
  const color=surface.color,glow=surface.emissive,gain=surface.emissiveIntensity??0
  const clearcoat=Math.min(1,Math.max(0,surface.clearcoat??0))
  const coat=clearcoat>.1?surface.clearcoatRoughness:surface.roughness
  const ior=Math.max(1,surface.ior??1.5)
  return {red:color.r,green:color.g,blue:color.b,
    glowR:(glow?.r??0)*gain,glowG:(glow?.g??0)*gain,glowB:(glow?.b??0)*gain,
    metal:Math.min(1,Math.max(0,surface.metalness??0)),scatter:Math.min(1,Math.max(.08,surface.roughness??.67)),
    f0:Math.min(1,((ior-1)/(ior+1))**2*(surface.specularIntensity??1)),
    clearcoat,coatRoughness:Math.min(1,Math.max(.0525,surface.clearcoatRoughness??.16)),
    unlit:!!surface.isMeshBasicMaterial,flat:!!surface.flatShading,
    strength:(own ? .93 : .74)*(surface.map ? .78 : 1),roughness:Math.max(.05,Math.min(.3,coat??.16))}
}

const version=attribute=>attribute?.data?.version??attribute?.version
function traceable(object){
  if(!object.isMesh||object.isInstancedMesh||object.isSkinnedMesh||object.isBatchedMesh||object.isSprite)return false
  const {material,geometry}=object,p=geometry?.attributes?.position
  if(!material?.color||!material.visible||material.transparent||material.opacity<.95||material.alphaTest>0||
    p?.itemSize!==3||p.count<3)return false
  const range=geometry.drawRange
  return Math.min((geometry.index?.count??p.count)-Math.max(0,range.start),range.count)>=3
}

// Only direct groups can be vehicle roots. Re-evaluate membership and
// positions on photo draws without rescanning thousands of scenery meshes.
function nearbyCars(state){
  const {scene,rig,center}=state,cars=[]
  state.groups??=scene.children.filter(object=>object!==rig.root&&object.isGroup)
  for(const object of state.groups){
    if(!object.visible||!object.children.some(child=>child.userData.glazing))continue
    const distance=object.position.distanceToSquared(center)
    if(distance<100)cars.push({object,distance})
  }
  return cars.sort((a,b)=>a.distance-b.distance).slice(0,2).map(car=>car.object)
}

// The reflected panels and occluders can change while the receiver stays
// still. Material.version is unsuitable here because the photo shader also
// changes it when a completed pass is published.
function changedPanels(state){
  if(!state.panels)return false
  if(state.architecture&&architectureChanged(state.architecture,state.scene,true))return true
  const rivals=nearbyCars(state)
  if(rivals.length!==state.rivals.length||rivals.some((car,i)=>car!==state.rivals[i]))return true
  let count=0,changed=false
  function compare(object){
    if(changed||!traceable(object))return
    const entry=state.panels[count++]
    if(entry?.object!==object){changed=true;return}
    const {geometry,material,position,normal,tint}=entry
    if(object.parent!==entry.parent||object.geometry!==geometry||object.material!==material||
      position!==geometry.attributes.position||normal!==geometry.attributes.normal||
      version(position)!==entry.positionVersion||version(normal)!==entry.normalVersion||
      entry.index!==geometry.index||entry.indexVersion!==version(geometry.index)||
      tint!==(material.vertexColors?geometry.attributes.color:null)||entry.tintVersion!==version(tint)||
      entry.start!==geometry.drawRange.start||entry.count!==geometry.drawRange.count||
      entry.roughness!==material.roughness||entry.metalness!==material.metalness||entry.flat!==!!material.flatShading||
      entry.coat!==material.clearcoat||entry.gloss!==material.clearcoatRoughness||
      entry.ior!==material.ior||entry.specular!==material.specularIntensity||entry.side!==material.side||
      entry.depthWrite!==material.depthWrite||entry.layers!==object.layers.mask||
      entry.mapped!==!!material.map||entry.gain!==material.emissiveIntensity||
      (entry.glow?!material.emissive?.equals(entry.glow):!!material.emissive)||
      !object.matrixWorld.equals(entry.pose)||!material.color.equals(entry.color))changed=true
  }
  for(const root of state.captured){
    root.updateWorldMatrix(true,true)
    root.traverseVisible(compare)
    if(changed)return true
  }
  return count!==state.panels.length
}

// The race meshes can contain hundreds of thousands of small wheel and
// grille faces. Give every category some space before allocating the rest
// to paint. Small fittings stay intact. Large parts share their category
// in proportion to the square root of their complexity, so a single rim
// or driver suit cannot consume the entire opposing car's budget.
function planSurfaces(groups,maximum){
  const sizes=groups.map(list=>list.reduce((total,item)=>total+item.count,0))
  const rival=Math.min(sizes[2],Math.floor(.145*maximum))
  const trim=Math.min(sizes[1],Math.floor(.29*maximum))
  const paint=Math.min(sizes[0],maximum-trim-rival)
  const other=Math.min(sizes[1],maximum-paint-rival)
  const quotas=[paint,other,Math.min(sizes[2],maximum-other-paint)]
  for(let group=0;group<3;group++){
    let available=quotas[group]
    const list=groups[group]
    if(available===sizes[group]){
      for(const item of list)item.quota=item.count
      continue
    }
    let mass=0
    for(const item of list){
      const m=item.object.material
      const weight=m.userData?.footprint||m.name==='wheel-sidewall'?1.4:m.isMeshPhysicalMaterial?1.25:1
      item.mass=weight*Math.sqrt(item.count);mass+=item.mass
    }
    list.sort((a,b)=>a.count/a.mass-b.count/b.mass)
    for(const item of list){
      item.quota=Math.min(item.count,available,Math.max(1,Math.round(available*item.mass/mass)))
      available-=item.quota;mass-=item.mass
    }
    // Reuse spare capacity from a large reduced surface on the next one.
    list.reverse()
  }
}

// A receiver and a reflected surface may share a geometry. Copy only the
// attributes used by the tracer and never transfer a live Three.js buffer.
function* geometrySnapshots(state,work){
  const {rig,center,surfaces,small}=state
  const max=small?155000:275000
  const sourceLimit=small?950000:1550000
  const groups=[[],[],[]]
  const panels=[],captured=[],rivals=nearbyCars(state)
  function* gather(root,own){
    captured.push(root)
    const stack=[root]
    let visited=0
    while(stack.length){
      if(++visited%64===0)yield
      const object=stack.pop()
      if(!object.visible)continue
      object.updateWorldMatrix(object===root,false)
      for(let i=object.children.length-1;i>=0;i--)stack.push(object.children[i])
      if(!traceable(object))continue
      const material=object.material,geometry=object.geometry
      const p=geometry.attributes.position
      const visible=!!(object.layers.mask&state.layers)
      const receiver=visible&&own&&surfaces.has(material)&&(material.flatShading||geometry.attributes.normal?.itemSize===3)
      const range=geometry.drawRange,source=geometry.index?.count??p.count
      const start=Math.max(0,range.start),count=Math.floor(Math.min(source-start,range.count)/3)
      groups[receiver?0:own?1:2].push({object,receiver,start,count,occluder:visible&&material.depthWrite})
      const normal=geometry.attributes.normal,tint=material.vertexColors?geometry.attributes.color:null
      panels.push({object,geometry,material,parent:object.parent,position:p,normal,tint,tintVersion:version(tint),
        index:geometry.index,indexVersion:version(geometry.index),start:range.start,count:range.count,
        roughness:material.roughness,metalness:material.metalness,flat:!!material.flatShading,coat:material.clearcoat,gloss:material.clearcoatRoughness,
        ior:material.ior,specular:material.specularIntensity,side:material.side,depthWrite:material.depthWrite,layers:object.layers.mask,
        gain:material.emissiveIntensity,glow:material.emissive?.clone(),mapped:!!material.map,
        positionVersion:version(p),normalVersion:version(normal),pose:object.matrixWorld.clone(),color:material.color.clone()})
    }
  }
  yield* gather(rig.root,true)
  yield
  // Nearby rivals have their own paint, wing, wheels and deformation. The
  // existing HDR probe retains the distant track, street furniture and sky.
  for(const object of rivals){yield* gather(object,false);yield}
  if(!groups[0].length)return
  planSurfaces(groups,max)
  // Repeated wheels, body hardware and rival parts often share buffers.
  // One structured-clone transfer is sufficient for every rigid instance.
  const copied=new WeakMap()
  for(let group=0;group<3;group++)for(const {object,receiver,occluder,start,count,quota} of groups[group]){
    if(!quota)continue
    const {index,attributes}=object.geometry,p=attributes.position
    const n=!object.material.flatShading&&attributes.normal?.itemSize===3?attributes.normal:null
    const tint=object.material.vertexColors&&attributes.color?.itemSize>=3&&attributes.color.count===p.count?attributes.color:null
    const base=index?0:start,vertices=index?p.count:3*count
    const prior=copied.get(object.geometry)
    if(n&&n.count<p.count)continue
    let piece
    if(prior&&!!prior.normals===!!n&&!!prior.colors===!!tint){
      prior.shared=true
      piece={positions:prior.positions,normals:prior.normals,colors:prior.colors,indices:prior.indices,shared:true}
    }else{
      // Bound transferred source data independently of the final BVH.
      // Repeated instances consume no additional attribute storage.
      if(work.vertices+vertices>3*sourceLimit||work.indexCount+(index?3*count:0)>6*sourceLimit)continue
      work.vertices+=vertices
      if(index)work.indexCount+=3*count
      const positions=new Float32Array(3*vertices),normals=n?new Float32Array(3*vertices):null
      const colors=tint?new Float32Array(3*vertices):null
      // A dense GLB can reference several megabytes of indices. Keep this
      // copy under the same per-turn budget as the attribute buffers.
      const indices=index?new index.array.constructor(3*count):null
      if(indices)for(let i=0;i<3*count;i+=65536){
        indices.set(index.array.subarray(start+i,start+Math.min(3*count,i+65536)),i)
        if(i+65536<3*count)yield
      }
      for(let first=0;first<vertices;first+=12288){
        const end=Math.min(vertices,first+12288)
        for(const [attribute,buffer] of [[p,positions],[n,normals],[tint,colors]]){
          if(!buffer)continue
          if(attribute.array instanceof Float32Array&&attribute.itemSize===3&&!attribute.isInterleavedBufferAttribute){
            buffer.set(attribute.array.subarray(3*(base+first),3*(base+end)),3*first)
          }else for(let i=first;i<end;i++){
            buffer[3*i]=attribute.getX(base+i);buffer[3*i+1]=attribute.getY(base+i);buffer[3*i+2]=attribute.getZ(base+i)
          }
        }
        yield
      }
      piece={positions,normals,colors,indices,shared:false}
      copied.set(object.geometry,piece)
      work.transfers.push(positions.buffer)
      if(normals)work.transfers.push(normals.buffer)
      if(colors)work.transfers.push(colors.buffer)
      if(indices)work.transfers.push(indices.buffer)
    }
    const matrix=object.matrixWorld.toArray()
    matrix[12]-=center.x;matrix[13]-=center.y;matrix[14]-=center.z
    const normalMatrix=n?new Matrix3().getNormalMatrix(object.matrixWorld).toArray():null
    const side=object.material.side
    const winding=side===DoubleSide?0:(side===BackSide?-1:1)*(object.matrixWorld.determinant()<0?-1:1)
    Object.assign(piece,{matrix,normalMatrix,receiver,occluder,winding,quota,material:materialSample(object.material,group<2)})
    work.pieces.push(piece)
    work.count+=quota
    if(work.pieces.length%64===0)yield
  }
  const architecture=yield* captureArchitectureSlices(state.scene,center,work.transfers)
  yield
  const {crossing}=state
  // The Shanghai galleries already publish their actual floors, windows
  // and ribs in the tagged architecture. Do not duplicate them with slabs.
  if(crossing&&!(crossing.path.track?.id==='CN'&&architecture.state.tracked.length)){
    const deck=capturePhotoCrossing(crossing.path,crossing.progress,center,work.transfers,24000-architecture.state.triangles)
    if(deck.triangles){
      architecture.parts.push(...deck.parts)
      architecture.state.triangles+=deck.triangles
      yield
    }
  }
  const woods=architecture.state.cache.woods
  if(woods?.length){
    const [x,y,z]=state.light
    work.woodland=[]
    captureWoodland(woods,center,{x,y,z},work.woodland,work.transfers,small?64:144)
  }
  // Publish the completed set atomically. A redraw during the incremental
  // copy must never compare a half-filled panel list with a whole car.
  state.panels=panels;state.captured=captured;state.rivals=rivals
  work.structures=architecture.parts;state.architecture=architecture.state
}

function present(state,{output,...stats}){
  const {width,height}=state
  if(!state.field){
    const texture=new DataTexture(output,width*2,height*2)
    texture.minFilter=texture.magFilter=NearestFilter
    texture.name='Photo reflection radiance and receiver geometry'
    state.field={texture,clip:new Matrix4(),frame:new Vector4()}
    for(const material of state.surfaces){
      fields.set(material,state.field)
      material.needsUpdate=true
    }
  }
  const {texture,clip,frame}=state.field
  texture.image.data=output;texture.needsUpdate=true
  clip.copy(state.clip)
  if(stats.crop){
    const [scale,dx,dy]=stats.crop
    const elements=clip.elements
    for(let i=0;i<16;i+=4){
      elements[i]=scale*elements[i]+dx*elements[i+3]
      elements[i+1]=scale*elements[i+1]+dy*elements[i+3]
    }
  }
  frame.set(width,height,clip.elements[15],1)
  state.stats={...emptyStats,...stats}
  state.redraw()
}

function launch(state){
  const work={pieces:[],transfers:[],count:0,vertices:0,indexCount:0}
  const revision=state.revision
  const alive=()=>state===current&&state.revision===revision&&enabled&&!state.renderer.isLost?.()
  const stopJob=(preserve=false)=>{
    if(state!==current||state.revision!==revision)return
    releaseJob(state,preserve===true)
    if(!state.stats.pass)releaseField(state)
    state.phase=state.stats.pass||state.stats.empty?'ready':'unavailable'
    state.redraw()
  }
  // Validate a parked hierarchy after the input settles. Dragging the lens
  // never walks every panel of the player and two opponents on each event.
  if(!alive())return stopJob()
  if(state.cached&&changedPanels(state)){
    discardWorker(state)
    state.panels=state.rivals=state.captured=state.architecture=null
  }
  const reuse=!!state.cached
  const snapshots=reuse?null:geometrySnapshots(state,work)
  function start(){
    if(!alive())return stopJob()
    try{
      if(reuse&&!state.worker){
        // The idle timeout may expire while waiting for a scheduler slot.
        releaseJob(state)
        state.panels=state.rivals=state.captured=state.architecture=null
        return launch(state)
      }
      clearTimeout(state.idle)
      if(!reuse){
        const script='('+photoTraceWorker.toString()+')('+driveHierarchy.toString()+')'
        state.url=URL.createObjectURL(new Blob([script],{type:'text/javascript'}))
        state.worker=new Worker(state.url)
      }
      const worker=state.worker
      state.cached=false
      state.phase='tracing'
      worker.onerror=event=>{event.preventDefault();stopJob()}
      worker.onmessageerror=stopJob
      worker.onmessage=({data})=>{
        if(!alive()||worker!==state.worker)return stopJob()
        if(data.done&&data.empty){
          state.stats={...emptyStats,empty:true,triangles:data.triangles,occludedPixels:data.occludedPixels}
          return stopJob()
        }
        if(data.done)return stopJob(data.reusable===true&&state.stats.pass>0)
        if(data.output?.length===state.width*state.height*16)present(state,data)
      }
      const {width,height,small,light,clip,eye}=state
      const budget=small?1800:3300
      clearTimeout(state.timeout)
      state.timeout=setTimeout(stopJob,budget+450)
      worker.postMessage({keep:true,reuse,pieces:work.pieces,count:work.count,clip:clip.toArray(),eye:eye.toArray(),light,
        structures:work.structures,woodland:work.woodland,roadNormal:state.roadNormal.toArray(),pavement:state.pavement,
        emitters:state.emitters,width,height,budget,
        near:state.near,maxZoom:state.maxZoom,adaptive:true,passes:small?5:10},work.transfers)
      state.redraw()
    }catch{stopJob()}
  }
  function advance(){
    if(!alive())return stopJob()
    try{
      const deadline=performance.now()+1.35
      do{
        if(snapshots.next().done){
          if(!work.count)return stopJob()
          state.job=scheduleWorkers(start,1)
          return
        }
      }while(performance.now()<deadline)
      state.start=setTimeout(advance,0)
    }catch{stopJob()}
  }
  state.timeout=setTimeout(stopJob,1400)
  if(reuse)state.job=scheduleWorkers(start,1)
  else advance()
}

// Called immediately before a photo draw. A moved lens must turn off the
// old field before that draw, including a synchronous PNG export.
export function photoTraceFrame(renderer,scene,camera,rig,redraw){
  if(!enabled||typeof Worker==='undefined'||!rig?.root||!camera?.isPerspectiveCamera)return stop()
  if(current&&(current.renderer!==renderer||current.rig!==rig||current.scene!==scene||
    rig.finish.some(surface=>!surface.envMap&&!current.surfaces.has(surface))||
    Array.from(current.surfaces).some(surface=>surface.envMap||!rig.finish.includes(surface))))stop()
  camera.updateWorldMatrix(true,false);rig.root.updateWorldMatrix(true,false)
  const probe=probeSurfaces.get(rig),crossing=crossings.get(scene)
  const size=renderer.getDrawingBufferSize(new Vector2()),light=lightAt(scene,probe?.limits?.w>0)
  if(!size.x||!size.y)return stop()
  if(!current){
    const surfaces=new Set(rig.finish.filter(surface=>!surface.envMap))
    if(!surfaces.size)return
    current={renderer,scene,rig,surfaces,redraw,revision:0,center:new Vector3(),eye:new Vector3(),
      clip:new Matrix4(),pose:new Matrix4(),body:new Matrix4(),projection:new Matrix4(),size:new Vector2()}
    current.invalidateGroups=({child})=>{if(child.isGroup)current.groups=null}
    scene.addEventListener?.('childadded',current.invalidateGroups)
    scene.addEventListener?.('childremoved',current.invalidateGroups)
    renderer.domElement.addEventListener('webglcontextlost',stop)
  }
  const state=current
  state.center.setFromMatrixPosition(rig.root.matrixWorld)
  const emitters=photoLights(scene,state.center,camera)
  const roadNormal=probe?.normal??new Vector3(0,1,0).applyQuaternion(rig.root.quaternion)
  const pavement=roadShape(probe)
  // The stand shortlist considers cast shadows. A changed sun direction
  // needs a new shortlist, while an exposure-only edit can keep the tree.
  const sameGeometry=state.crossing===crossing&&state.layers===camera.layers.mask&&state.body.equals(rig.root.matrixWorld)&&
    (!state.architecture?.cache.woods?.length||Math.abs(light[0]-state.light[0])+Math.abs(light[1]-state.light[1])+
      Math.abs(light[2]-state.light[2])<1e-6)
  const sameView=sameGeometry&&state.size.equals(size)&&state.pose.equals(camera.matrixWorld)&&
    state.roadNormal?.equals(roadNormal)&&
    state.pavement.length===pavement.length&&pavement.every((value,i)=>Math.abs(value-state.pavement[i])<1e-7)&&
    state.near===camera.near&&state.projection.equals(camera.projectionMatrix)&&
    light.length===state.light.length&&light.every((value,i)=>Math.abs(value-state.light[i])<1e-6)&&
    samePhotoLights(state.emitters,emitters)
  if(sameView&&(state.cached&&state.phase==='waiting'||!changedPanels(state)))return
  const preserve=!!(state.cached&&sameGeometry&&!sameView)
  state.revision++
  releaseJob(state,preserve)
  state.phase='waiting';state.stats=emptyStats
  if(!preserve)state.panels=state.rivals=state.captured=state.architecture=null
  state.roadNormal=roadNormal.clone();state.emitters=emitters;state.layers=camera.layers.mask;state.near=camera.near
  state.crossing=crossing;state.pavement=pavement
  if(state.field)state.field.frame.w=0
  state.pose.copy(camera.matrixWorld);state.projection.copy(camera.projectionMatrix)
  state.body.copy(rig.root.matrixWorld)
  state.eye.setFromMatrixPosition(state.pose).sub(state.center)
  state.clip.multiplyMatrices(state.projection,camera.matrixWorldInverse)
    .multiply(new Matrix4().makeTranslation(state.center.x,state.center.y,state.center.z))
  state.redraw=redraw;state.light=light;state.size.copy(size)
  state.small=(globalThis.navigator?.hardwareConcurrency??4)<=4
  const ratio=Math.min(1,900/Math.max(size.x,size.y),Math.sqrt((state.small?96000:216000)/(size.x*size.y)))
  const width=Math.max(1,Math.round(size.x*ratio)),height=Math.max(1,Math.round(size.y*ratio))
  state.maxZoom=Math.min(size.x/width,size.y/height,state.small?1.45:1.8)
  if(width!==state.width||height!==state.height)releaseField(state)
  state.width=width;state.height=height
  state.start=setTimeout(()=>launch(state),preserve?120:175)
}
