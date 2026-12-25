import {Vector4,DynamicDrawUsage} from 'three'

// Scene instances already contain the actual layout of the garage bays,
// grandstands, towers and city blocks. Keep substantial, vertical, opaque
// cuboids. Trim, roofs, billboard cards, animated trains, glass, vegetation
// and the hand-fitted tunnel have separate lighting or capture paths.
const gridSize=48,range=32,slots=4
const indices=new WeakMap()
const cell=(x,z)=>x*65536+z

function staticBatch(mesh){
  return mesh?.isInstancedMesh&&mesh.receiveShadow&&mesh.geometry.type==='BoxGeometry'&&
    mesh.name!=='monaco-tunnel-shell'&&!mesh.material.transparent&&!mesh.material.isMeshBasicMaterial&&
    mesh.instanceMatrix.itemSize===16&&!mesh.instanceMatrix.isInterleavedBufferAttribute&&
    mesh.instanceMatrix.usage!==DynamicDrawUsage
}
// Only fixed woodland batches carry a species on all three LODs.
function forestBatch(mesh){
  return mesh?.isInstancedMesh&&Number.isInteger(mesh.geometry?.userData?.woodlandKind)&&
    mesh.instanceMatrix.itemSize===16&&mesh.instanceMatrix.usage!==DynamicDrawUsage
}
// A scenery instance buffer can cover a complete grandstand. Its existing
// conservative world-space bounds are sufficient to postpone classification
// until the camera approaches. Never recompute bounds on the opening frame.
function register(cache,mesh){
  if(staticBatch(mesh)){
    const sphere=mesh.boundingSphere
    cache.pending.set(mesh,{array:mesh.instanceMatrix.array,version:mesh.instanceMatrix.version,
      sphere:sphere?.radius>0&&Number.isFinite(sphere.radius)?sphere:null})
  }else if(forestBatch(mesh))cache.woods.push(mesh)
  if(mesh.userData?.photoArchitecture)cache.tagged.push(mesh)
}
function markCells(cache,batch){
  if(!batch.cells.size)return
  const revision=++cache.revision
  for(const key of batch.cells)cache.changed.set(key,revision)
}
function invalidateBatch({type,target,child}){
  const cache=indices.get(target)
  if(!cache||!child)return
  // Landmarks/trees have their own set of source meshes. A new set must
  // invalidate snapshots. Merely toggling an unrelated LOD need not.
  if(child.userData?.photoArchitecture||forestBatch(child)||cache.tagged.includes(child)||cache.woods.includes(child)){
    indices.delete(target);return
  }
  if(type==='childadded'){
    if(staticBatch(child)){
      register(cache,child)
      // The new batch may fall inside a parked camera's existing window.
      cache.added=++cache.revision
    }
    return
  }
  cache.pending.delete(child)
  const batch=cache.batches.get(child)
  if(batch){
    markCells(cache,batch)
    unlink(cache,batch)
    cache.batches.delete(child)
  }
}
function visible(wall,scene){
  const mesh=wall.mesh
  return wall.generation===wall.batch.generation&&mesh.parent===scene&&mesh.visible&&mesh.material.visible!==false&&wall.id<mesh.count
}

function unlink(cache,batch){
  for(const key of batch.cells){
    const list=cache.grid.get(key)
    if(!list)continue
    let kept=0
    for(const wall of list)if(wall.batch!==batch)list[kept++]=wall
    list.length=kept
    if(!kept)cache.grid.delete(key)
  }
  batch.cells.clear();batch.generation++
}
// Generated landmark/paddock batches have world-space instance matrices.
// A transformed parent or a non-unit base geometry would need another basis.
function worldBoxes(mesh){
  if(!staticBatch(mesh))return false
  const dims=mesh.geometry.parameters,e=mesh.matrixWorld.elements
  return dims?.width===1&&dims.height===1&&dims.depth===1&&e[0]===1&&e[5]===1&&e[10]===1&&
    !(e[12]||e[13]||e[14]||e[1]||e[2]||e[4]||e[6]||e[8]||e[9])
}
function insert(cache,batch,wall,dx,dz){
  const {x,z,id}=wall
  if(!Number.isFinite(x+z+dx+dz))return
  batch.last=Math.max(batch.last,id)
  dx+=range+3;dz+=range+3
  for(let a=Math.floor((x-dx)/gridSize);a<=Math.floor((x+dx)/gridSize);a++){
    for(let b=Math.floor((z-dz)/gridSize);b<=Math.floor((z+dz)/gridSize);b++){
      const key=cell(a,b)
      batch.cells.add(key)
      let list=cache.grid.get(key)
      if(!list)cache.grid.set(key,list=[])
      list.push(wall)
    }
  }
}
function indexBatch(cache,mesh,batch){
  if(batch){
    markCells(cache,batch)
    unlink(cache,batch)
  }else{
    batch={cells:new Set(),generation:0}
    cache.batches.set(mesh,batch)
  }
  batch.last=-1
  batch.count=mesh.count;batch.visible=mesh.visible&&mesh.material.visible!==false
  batch.array=mesh.instanceMatrix.array;batch.version=mesh.instanceMatrix.version
  batch.enabled=worldBoxes(mesh)
  if(batch.enabled){
    const data=mesh.instanceMatrix.array
    for(let i=0;i<data.length;i+=16){
      // A long thin roof may shade the track without being a facade. Keep
      // its original orientation and slope for the CPU visibility tree.
      if(data[i+5]>.08&&data[i+5]<2.2&&Math.abs(data[i+1])+Math.abs(data[i+9])<22){
        const a=data[i]**2+data[i+1]**2+data[i+2]**2,b=data[i+8]**2+data[i+9]**2+data[i+10]**2
        if(a*b>32**2&&Math.min(a,b)>1.3**2&&Math.max(a,b)<190**2){
          const dx=.5*(Math.abs(data[i])+Math.abs(data[i+8])),dz=.5*(Math.abs(data[i+2])+Math.abs(data[i+10]))
          insert(cache,batch,{mesh,batch,generation:batch.generation,id:i/16,roof:true,x:data[i+12],y:data[i+13],z:data[i+14],dx,dz},dx,dz)
        }
      }
      if(data[i+5]<2.2 || Math.abs(data[i+4])+Math.abs(data[i+6])>.002 ||
        Math.abs(data[i+1])+Math.abs(data[i+9])>.035)continue
      const w=.5*Math.hypot(data[i],data[i+2]),h=.5*data[i+5],d=.5*Math.hypot(data[i+8],data[i+10])
      if(Math.min(w,d)<.16 || Math.max(w,d)<1.6 || Math.max(w,d)>95 || h>115)continue
      const x=data[i+12],y=data[i+13],z=data[i+14],u=data[i]/(2*w),v=data[i+2]/(2*w)
      if(!Number.isFinite(x+y+z+w+h+d)||Math.abs(u*data[i+8]+v*data[i+10])>.002*d)continue
      const dx=Math.abs(u)*w+Math.abs(v)*d,dz=Math.abs(v)*w+Math.abs(u)*d
      insert(cache,batch,{mesh,batch,generation:batch.generation,id:i/16,x,y,z,w,h,d,u,v},dx,dz)
    }
  }
  if(batch.generation)markCells(cache,batch)
}
function collectFacades(scene,clock){
  const cache={grid:new Map(),batches:new Map(),pending:new Map(),changed:new Map(),added:0,tagged:[],woods:[],revision:0,clock}
  for(const mesh of scene.children??[])register(cache,mesh)
  scene.addEventListener?.('childadded',invalidateBatch)
  scene.addEventListener?.('childremoved',invalidateBatch)
  indices.set(scene,cache)
  return cache
}
export function architectureIndex(scene,refresh=false,now){
  const cache=indices.get(scene)??collectFacades(scene,now??0)
  if(refresh||Number.isFinite(now))refreshFacades(cache,now??cache.clock,refresh)
  return cache
}
// Loads are atomic per source batch. If a photo capture yields and another
// view visits the same sector, neither sees a half-built list of instances.
export function* prepareFacadeSlices(cache,center,radius){
  let work=0
  for(const [mesh,source] of cache.pending){
    const {sphere}=source
    if(sphere&&source.array===mesh.instanceMatrix.array&&source.version===mesh.instanceMatrix.version){
      const dx=sphere.center.x-center.x,dz=sphere.center.z-center.z
      if(dx*dx+dz*dz>(radius+8+sphere.radius)**2)continue
    }
    cache.pending.delete(mesh)
    indexBatch(cache,mesh,null)
    work+=mesh.instanceMatrix.count+16
    if(work>=768){work=0;yield}
  }
}
function prepare(cache,center,radius){
  for(const _ of prepareFacadeSlices(cache,center,radius)){}
}
// Whole batches are often hidden for being a kilometre behind the viewer.
// Only changes to cells queried by this snapshot invalidate its local BVH.
export function facadeRegionChanged(cache,center,radius,revision){
  if(cache.revision===revision)return false
  if(cache.added>revision)return true
  const margin=Math.max(0,radius-range-2),{x,z}=center
  for(let a=Math.floor((x-margin)/gridSize);a<=Math.floor((x+margin)/gridSize);a++){
    for(let b=Math.floor((z-margin)/gridSize);b<=Math.floor((z+margin)/gridSize);b++){
      if(cache.changed.get(cell(a,b))>revision)return true
    }
  }
  return false
}

export function nearbyFacades(scene,cache,center,radius,shadows=false,prepared=false){
  if(!prepared)prepare(cache,center,radius)
  const margin=Math.max(0,radius-range-2),unique=new Set(),walls=[]
  const {x,y,z}=center
  for(let a=Math.floor((x-margin)/gridSize);a<=Math.floor((x+margin)/gridSize);a++){
    for(let b=Math.floor((z-margin)/gridSize);b<=Math.floor((z+margin)/gridSize);b++){
      const list=cache.grid.get(cell(a,b))
      if(!list)continue
      for(const wall of list){
        if(unique.has(wall)||!visible(wall,scene))continue
        unique.add(wall)
        if(wall.roof){
          const dy=wall.y-y
          if(!shadows||dy<2.5||dy>64)continue
          const dx=Math.max(0,Math.abs(wall.x-x)-wall.dx),dz=Math.max(0,Math.abs(wall.z-z)-wall.dz)
          const distance=dx*dx+dz*dz+dy*dy
          if(distance<radius*radius)walls.push({mesh:wall.mesh,id:wall.id,distance:distance*.78})
          continue
        }
        const dx=wall.x-x,dz=wall.z-z
        const side=Math.max(0,Math.abs(dx*wall.u+dz*wall.v)-wall.w)
        const along=Math.max(0,Math.abs(dz*wall.u-dx*wall.v)-wall.d)
        const rise=Math.max(0,Math.abs(wall.y-y-1.05)-wall.h)
        const distance=side*side+along*along+rise*rise
        if(distance>.04&&distance<=radius*radius)walls.push({mesh:wall.mesh,id:wall.id,distance})
      }
    }
  }
  return walls.sort((left,right)=>left.distance-right.distance)
}

function refreshFacades(cache,clock,reset){
  if(!reset&&clock>=cache.clock&&clock-cache.clock<240)return
  cache.clock=clock
  for(const [mesh,batch] of cache.batches){
    if(mesh.instanceMatrix.array!==batch.array||mesh.instanceMatrix.version!==batch.version||batch.enabled!==worldBoxes(mesh)){
      indexBatch(cache,mesh,batch)
      continue
    }
    const shown=mesh.visible&&mesh.material.visible!==false
    if(batch.count===mesh.count&&batch.visible===shown)continue
    // Extra fasteners can be switched on and off without changing the
    // structural prefix. Keep accumulated radiance and the existing tree.
    if(batch.visible!==shown||Math.min(batch.count,mesh.count)<=batch.last)markCells(cache,batch)
    batch.count=mesh.count;batch.visible=shown
  }
}

export function buildingRays(){
  const vectors=Array.from({length:facadeVectors},()=>new Vector4(0,0,0,0))
  const selected=new Array(slots),desired=new Array(slots),ranks=new Float32Array(slots)
  const coverage=new Float32Array(slots)
  let cache=null,revision=-1,lastX=Infinity,lastZ=Infinity,lastY=Infinity,previousClock=null
  let preparedX=Infinity,preparedZ=Infinity
  function update(scene,position,reset,pressure=0,clock=0){
    const {x,y,z}=position
    const budget=Math.max(0,Math.ceil(slots-pressure))
    if(!budget){if(cache)release();return}
    const instant=reset||!cache||cache!==indices.get(scene)||clock<previousClock
    if(instant)cache=indices.get(scene)??collectFacades(scene,clock)
    refreshFacades(cache,clock,instant)
    const step=instant?1:Math.min(1,(clock-previousClock)/85)
    previousClock=clock
    let dirty=instant||facadeRegionChanged(cache,position,range,revision)||Math.abs(lastX-x)+Math.abs(lastZ-z)>1.25||Math.abs(lastY-y)>.6
    if(!dirty)for(const wall of selected)if(wall&&!visible(wall,scene)){dirty=true;break}
    if(dirty){
      if(instant||cache.added>revision||(x-preparedX)**2+(z-preparedZ)**2>18**2){
        prepare(cache,position,range+18)
        preparedX=x;preparedZ=z
      }
      lastX=x;lastZ=z;lastY=y
      ranks.fill(Infinity);desired.fill(null)
      if(instant){selected.fill(null);coverage.fill(0)}
      const list=cache.grid.get(cell(Math.floor(x/gridSize),Math.floor(z/gridSize)))
      if(list)for(const wall of list){
        if(wall.roof||!visible(wall,scene))continue
        const dx=wall.x-x,dz=wall.z-z
        const side=Math.max(0,Math.abs(dx*wall.u+dz*wall.v)-wall.w)
        const along=Math.max(0,Math.abs(dz*wall.u-dx*wall.v)-wall.d)
        const rise=Math.max(0,Math.abs(wall.y-y-1.05)-wall.h)
        const distance=side*side+along*along+rise*rise
        if(distance>range*range || distance<.04)continue
        // Nearest face first, with a small preference for a large visible
        // facade over a thin decorative pillar in the same bay.
        const score=distance*(1+1/(1+wall.h*Math.max(wall.w,wall.d)))*(selected.includes(wall)?.89:1)
        if(score>=ranks[slots-1])continue
        let i=slots-1
        while(i>0 && score<ranks[i-1]){ranks[i]=ranks[i-1];desired[i]=desired[i-1];i--}
        desired[i]=wall;ranks[i]=score
      }
    }
    revision=cache.revision
    // Keep stable slots through rank changes. Fade a displaced facade before
    // inserting its replacement. Do not interpolate unrelated box transforms.
    for(let i=0;i<slots;i++){
      const wall=selected[i]
      if(!wall)continue
      const rank=desired.indexOf(wall)
      if(!visible(wall,scene))coverage[i]=0
      else if(rank<0||rank>=budget)coverage[i]=Math.max(0,coverage[i]-step)
      else coverage[i]=Math.min(1,coverage[i]+step)
      if(!coverage[i])selected[i]=null
    }
    for(let i=0;i<budget;i++){
      const wall=desired[i]
      if(!wall||selected.includes(wall))continue
      const slot=selected.indexOf(null)
      if(slot<0)break
      selected[slot]=wall;coverage[slot]=step
    }
    const weights=vectors[2*slots]
    let count=0
    for(let i=0;i<slots;i++){
      const wall=selected[i]
      if(!wall||!coverage[i])continue
      const origin=vectors[count*2]
      origin.set(wall.x-x,wall.y-y,wall.z-z,wall.h)
      vectors[count*2+1].set(wall.u,wall.v,wall.w,wall.d)
      weights.setComponent(count++,coverage[i])
    }
    if(count<slots)vectors[count*2].w=0
  }
  function release(){cache=null;selected.fill(null);desired.fill(null);previousClock=null;vectors[0].w=0}
  return {vectors,update,release}
}

// The two cubemaps have different viewpoints but share the same physical
// ray. Return the entry distance, edge coverage and final opaque limit.
// Apply capture age and parallax separately at each eye.
export const facadeGLSL=`
    vec3 probeFacade(vec3 direction,vec3 offset,mat3 intersections){
      float down=intersections[0].x,opaqueDistance=abs(intersections[0].z);
      if(facadeBoxes[0].w>0. && abs(down)<.96){
        float limit=opaqueDistance>=17.999?32.:opaqueDistance;
        float distanceToFace=32.,solidLength=0.,confidence=0.;
        for(int i=0;i<${slots};i++){
          vec4 center=facadeBoxes[2*i];
          if(center.w<=0.)break;
          vec4 basis=facadeBoxes[2*i+1];
          vec3 relative=offset-center.xyz;
          vec2 along=vec2(-basis.y,basis.x);
          vec3 start=vec3(dot(relative.xz,basis.xy),relative.y,dot(relative.xz,along));
          vec3 travelDir=vec3(dot(direction.xz,basis.xy),direction.y,dot(direction.xz,along));
          vec3 extent=vec3(basis.z,center.w,basis.w);
          vec2 span=vec2(0.,48.);
          if(!clipSlabs(start,travelDir,-extent,extent,span))continue;
          if(span.x>.045 && span.x<min(distanceToFace,limit)){
            distanceToFace=span.x;solidLength=span.y-span.x;
            confidence=facadeBoxes[${slots*2}][i];
          }
        }
        if(solidLength>0.){
          float weight=smoothstep(.0,.22,solidLength)*(1.-smoothstep(20.,32.,distanceToFace));
          opaqueDistance=min(opaqueDistance,distanceToFace+(1.-confidence)*8.);
          return vec3(distanceToFace,weight*confidence,opaqueDistance);
        }
      }
      return vec3(0.,0.,opaqueDistance);
    }
`
export const facadeWGSL=`fn wetFacade(direction:vec3f,offset:vec3f,intersections:mat3x3f)->vec3f{
    var opaqueDepth=abs(intersections[0].z);
    if(wetPose(4,0).w>0. && abs(intersections[0].x)<.96){
      let limit=select(opaqueDepth,32.,opaqueDepth>=17.999);
      var distanceToFace=32.;
      var solidLength=0.;
      var confidence=0.;
      for(var k=0;k<${slots};k++){
        let box=wetPose(4,2*k);
        if(box.w<=0.){break;}
        let basis=wetPose(4,2*k+1);
        let relative=offset-box.xyz;
        let along=vec2f(-basis.y,basis.x);
        let start=vec3f(dot(relative.xz,basis.xy),relative.y,dot(relative.xz,along));
        let travelDir=vec3f(dot(direction.xz,basis.xy),direction.y,dot(direction.xz,along));
        let extent=vec3f(basis.z,box.w,basis.w);
        let interval=wetSlabs(start,travelDir,-extent,extent,vec2f(0.,48.));
        if(interval.x>.045 && interval.x<min(interval.y,min(distanceToFace,limit))){
          distanceToFace=interval.x;solidLength=interval.y-interval.x;
          confidence=wetPose(4,${slots*2})[k];
        }
      }
      if(solidLength>0.){
        let weight=smoothstep(.0,.22,solidLength)*(1.-smoothstep(20.,32.,distanceToFace));
        opaqueDepth=min(opaqueDepth,distanceToFace+(1.-confidence)*8.);
        return vec3f(distanceToFace,weight*confidence,opaqueDepth);
      }
    }
    return vec3f(0.,0.,opaqueDepth);
  }`
export const facadeVectors=2*slots+1
