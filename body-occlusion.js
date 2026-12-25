import {BufferAttribute} from 'three'
import {scheduleWorkers} from './worker-budget.js'
import {shadeBodyGPU,warmBodyGPU} from './body-occlusion-gpu.js'

function packBody(sources,remaining){
  const blocks=[]
  const capacity=Math.min(remaining,16383)
  const slots=new Uint16Array(16384),points=new Int16Array(capacity*3),directions=new Int8Array(capacity*3)
  let surface=0,index=0
  while(remaining){
    slots.fill(0)
    const distances=new Uint8Array(Math.min(remaining,capacity))
    let unique=0,cursor=0
    while(cursor<distances.length){
      const {coordinates,vectors}=sources[surface]
      const end=Math.min(coordinates.length,index+(distances.length-cursor)*3)
      for(;index<end;index+=3){
        // Source positions and normals are float32. Their scaled mantissas fit
        // exactly in a double, including the half-step before truncation.
        const east=Math.floor(coordinates[index]*6400+0.5)|0
        const up=Math.floor(coordinates[index+1]*6400+0.5)|0
        const north=Math.floor(coordinates[index+2]*6400+0.5)|0
        const slot=(Math.imul(east,73856093)^Math.imul(up,19349663)^Math.imul(north,83492791))&16383
        const prior=slots[slot]-1,offset=prior*3
        const normalX=Math.floor(vectors[index]*127+0.5)|0
        const normalY=Math.floor(vectors[index+1]*127+0.5)|0
        const normalZ=Math.floor(vectors[index+2]*127+0.5)|0
        if(prior>=0&&unique-prior<=255&&points[offset]===east&&points[offset+1]===up&&points[offset+2]===north&&
          directions[offset]===normalX&&directions[offset+1]===normalY&&directions[offset+2]===normalZ){
          distances[cursor++]=unique-prior
          continue
        }
        const target=unique*3
        points[target]=east;points[target+1]=up;points[target+2]=north
        directions[target]=normalX;directions[target+1]=normalY;directions[target+2]=normalZ
        cursor++
        slots[slot]=++unique
      }
      if(index===coordinates.length){surface++;index=0}
    }
    const positions=points.slice(0,unique*3),normals=directions.slice(0,unique*3)
    remaining-=distances.length
    blocks.push({positions,normals,distances})
  }
  return blocks
}

function traceBody({data:{blocks,total,volume,detailed,capacity,port,sources,gpu}}){
  let vertices=0,helpers=0
  if(sources){
    blocks=self.packBody(sources,total)
    sources.length=0
    if(gpu||capacity>1){
      vertices=blocks.reduce((sum,block)=>sum+block.positions.length/3,0)
      helpers=Math.min(4,capacity,Math.floor(vertices/50000))-1
      // The page can start the helpers while this worker voxelizes the car.
      if(!gpu&&helpers>0)self.postMessage({helpers})
    }
  }
  if(port&&!volume){
    port.onmessage=event=>self.onmessage({data:{...event.data,port}})
    port.onmessageerror=()=>port.postMessage(null)
    return
  }
  const cell=80,padding=24
  function voxelize(){
    let lowX=32767,lowY=32767,lowZ=32767,highX=-32768,highY=-32768,highZ=-32768
    for(const {positions} of blocks){
      for(let offset=0;offset<positions.length;offset+=3){
        const x=positions[offset],y=positions[offset+1],z=positions[offset+2]
        lowX=Math.min(lowX,x);lowY=Math.min(lowY,y);lowZ=Math.min(lowZ,z)
        highX=Math.max(highX,x);highY=Math.max(highY,y);highZ=Math.max(highZ,z)
      }
    }
    const minimum=[lowX,lowY,lowZ],maximum=[highX,highY,highZ]
    // Align the lateral voxel grid with the car's centreline. A mirror or
    // vent on one side must not shift the sampling phase of the whole body.
    if(detailed)minimum[0]=Math.floor(minimum[0]/cell)*cell
    const [width,height,depth]=maximum.map((value,axis)=>Math.ceil((value-minimum[axis])/cell)+padding*2+1)
    const cells=width*height*depth
    if(!Number.isFinite(cells)||cells>64000000)throw Error('Body bounds')
    const words=Math.ceil(cells/32)
    const shared=helpers>0&&self.crossOriginIsolated&&typeof SharedArrayBuffer!=='undefined'
    const grid=new Uint32Array(shared?new SharedArrayBuffer(words*4):words),stride=[1,width,width*height]
    const vertices=new Float64Array(9)
    function fill(positions,a,b,c){
      vertices[0]=(positions[a]-minimum[0])/cell+padding
      vertices[1]=(positions[a+1]-minimum[1])/cell+padding
      vertices[2]=(positions[a+2]-minimum[2])/cell+padding
      vertices[3]=(positions[b]-minimum[0])/cell+padding
      vertices[4]=(positions[b+1]-minimum[1])/cell+padding
      vertices[5]=(positions[b+2]-minimum[2])/cell+padding
      vertices[6]=(positions[c]-minimum[0])/cell+padding
      vertices[7]=(positions[c+1]-minimum[1])/cell+padding
      vertices[8]=(positions[c+2]-minimum[2])/cell+padding
      const edgeX=vertices[3]-vertices[0],edgeY=vertices[4]-vertices[1],edgeZ=vertices[5]-vertices[2]
      const armX=vertices[6]-vertices[0],armY=vertices[7]-vertices[1],armZ=vertices[8]-vertices[2]
      const areaX=Math.abs(edgeY*armZ-edgeZ*armY),areaY=Math.abs(edgeZ*armX-edgeX*armZ),areaZ=Math.abs(edgeX*armY-edgeY*armX)
      const major=areaX>areaY&&areaX>areaZ?0:areaY>areaZ?1:2
      const across=(major+1)%3,up=(major+2)%3
      const start=vertices[across],base=vertices[up],surface=vertices[major]
      const delta=vertices[across+3]-start,rise=vertices[up+3]-base,run=vertices[across+6]-start,lift=vertices[up+6]-base
      const determinant=delta*lift-rise*run
      if(Math.abs(determinant)<1e-7)return
      const left=Math.ceil(start+Math.min(0,delta,run)),right=Math.floor(start+Math.max(0,delta,run))
      if(left>right)return
      const bottom=Math.ceil(base+Math.min(0,rise,lift)),top=Math.floor(base+Math.max(0,rise,lift))
      for(let row=bottom;row<=top;row++)for(let column=left;column<=right;column++){
        const along=((column-start)*lift-(row-base)*run)/determinant
        const side=((row-base)*delta-(column-start)*rise)/determinant
        if(along<0||side<0||along+side>1)continue
        const layer=Math.round(surface+(vertices[major+3]-surface)*along+(vertices[major+6]-surface)*side)
        const address=column*stride[across]+row*stride[up]+layer*stride[major]
        grid[address>>>5]|=1<<(address&31)
      }
    }
    for(const {positions,distances} of blocks){
      let unique=0
      for(let offset=0;offset<distances.length;offset+=3){
        const first=distances[offset],second=distances[offset+1],third=distances[offset+2]
        const a=first?unique-first:unique++
        const b=second?unique-second:unique++
        const c=third?unique-third:unique++
        fill(positions,a*3,b*3,c*3)
      }
    }
    return {grid,minimum,width,stride}
  }
  // Every slice needs the entire car as an occluder, including distant blocks.
  const body=volume??voxelize()
  const {minimum,width,stride}=body
  let grid=body.grid
  function makeRays(){
    const directions=detailed?64:40,rays=[]
    function addRay(east,vertical,north){
      const steps=[],weights=[]
      for(let distance=1.5;distance<20;distance+=0.8){
        const advance=Math.round(east*distance)+width*Math.round(vertical*distance)+stride[2]*Math.round(north*distance)
        if(steps.at(-1)===advance)continue
        steps.push(advance)
        weights.push((20-distance)/18.5)
      }
      // Repeated samples of a voxel are coalesced. Weight by travel distance
      // in detailed mode so the attenuation stays independent of ray angle.
      if(!detailed)for(let i=0;i<steps.length;i++)weights[i]=1-i/steps.length
      weights.push(0)
      rays.push({east,vertical,north,steps,weights})
    }
    for(let sample=0;sample<(detailed?directions/2:directions);sample++){
      const axis=detailed?2*(sample+0.5)/directions:1-2*(sample+0.5)/directions
      const radius=Math.sqrt(1-axis*axis),azimuth=sample*2.39996323
      const across=radius*Math.cos(azimuth),north=radius*Math.sin(azimuth)
      if(detailed){
        addRay(axis,across,north)
        addRay(-axis,across,north)
      }else addRay(across,axis,north)
    }
    return rays
  }
  const rays=makeRays()
  function voxelOrigin(positions,normals,offset){
    const column=Math.floor((positions[offset]-minimum[0])/cell+normals[offset]*0.012+0.5)+padding
    const row=Math.floor((positions[offset+1]-minimum[1])/cell+normals[offset+1]*0.012+0.5)+padding
    const layer=Math.floor((positions[offset+2]-minimum[2])/cell+normals[offset+2]*0.012+0.5)+padding
    return column+width*row+stride[2]*layer
  }
  function packNormal(normals,offset){
    return ((normals[offset]&255)<<16)|((normals[offset+1]&255)<<8)|(normals[offset+2]&255)
  }
  function sampleSlot(origin,normalKey){
    return (Math.imul(origin,2654435761)^normalKey^(normalKey>>>12))&32767
  }
  function expand(blocks,total,shades,indices){
    const result=new Uint8Array(total)
    let start=0,unique=0
    for(const {distances} of blocks){
      for(let index=0;index<distances.length;index++){
        const distance=distances[index]
        const vertex=distance?unique-distance:unique++
        result[start++]=shades[indices?indices[vertex]:vertex]
      }
    }
    return result
  }
  function shadeBlocks(blocks,total){
    const directions=rays.length,origins=new Uint32Array(32768),cache=new Uint32Array(32768)
    // Nearby vertices can share an origin while their normals differ. Reuse only
    // the first occupied step, then apply the exact cosine for each normal.
    const rayOrigins=new Uint32Array(1024),hits=new Uint8Array(rayOrigins.length*directions)
    function firstHit(origin,steps){
      for(let step=0;step<steps.length;step++){
        const address=origin+steps[step]
        if(grid[address>>>5]&(1<<(address&31)))return step+1
      }
      return steps.length+1
    }
    function sampleVertex(positions,normals,offset){
      const normalX=normals[offset],normalY=normals[offset+1],normalZ=normals[offset+2]
      const origin=voxelOrigin(positions,normals,offset)
      const normalKey=packNormal(normals,offset)
      const slot=sampleSlot(origin,normalKey)
      if(origins[slot]===origin&&(cache[slot]>>>8)===normalKey)return cache[slot]&255
      const raySlot=(Math.imul(origin,2654435761)>>>22),base=raySlot*directions
      if(rayOrigins[raySlot]!==origin){
        rayOrigins[raySlot]=origin
        hits.fill(0,base,base+directions)
      }
      let blocked=0,weight=0
      for(let direction=0;direction<directions;direction++){
        const {east,vertical,north,steps,weights}=rays[direction]
        const cosine=normalX*east+normalY*vertical+normalZ*north
        if(cosine<=0)continue
        weight+=cosine
        const step=(hits[base+direction]||=firstHit(origin,steps))-1
        blocked+=cosine*weights[step]
      }
      const shade=weight?Math.round(255*blocked/weight):0
      origins[slot]=origin
      cache[slot]=(normalKey<<8)|shade
      return shade
    }
    let cursor=0
    const shades=new Uint8Array(total)
    for(const {positions,normals} of blocks){
      for(let offset=0;offset<positions.length;offset+=3)shades[cursor++]=sampleVertex(positions,normals,offset)
    }
    return expand(blocks,total,shades)
  }
  // The page owns all threads. Send the grid and each packed slice directly
  // between workers, without copying the geometry back through the UI thread.
  function cpu(){
    if(helpers>0){
      self.onmessage=event=>self.splitBlocks(blocks,total,vertices,event.data.channels,body,detailed,shadeBlocks)
      if(gpu)self.postMessage({helpers})
      return
    }
    const result=shadeBlocks(blocks,total)
    if(port)port.postMessage(result,[result.buffer])
    else self.postMessage(result,[result.buffer])
  }
  if(!gpu)return cpu()
  // Retain the packed mesh. Non-isolated pages lend the occupancy buffer to
  // the GPU path and receive it back only when CPU tracing is needed.
  try{
    const samples=new Uint32Array(vertices*2),slots=new Uint32Array(32768)
    let indices=new Uint32Array(vertices),cursor=0,count=0
    for(const {positions,normals} of blocks){
      for(let offset=0;offset<positions.length;offset+=3){
        const origin=voxelOrigin(positions,normals,offset),normalKey=packNormal(normals,offset)
        const slot=sampleSlot(origin,normalKey),prior=slots[slot]-1
        // Mirror the CPU cache: a hash collision must never merge normals
        // or positions whose offset voxel origins differ.
        if(prior>=0&&samples[prior*2]===origin&&samples[prior*2+1]===normalKey){
          indices[cursor++]=prior
          continue
        }
        samples[count*2]=origin
        samples[count*2+1]=normalKey
        indices[cursor++]=count
        slots[slot]=++count
      }
    }
    self.onmessage=({data})=>{
      if(!(data instanceof Uint8Array)||data.length!==count){
        indices=null
        if(!grid.byteLength)grid=body.grid=data.grid
        return cpu()
      }
      const result=expand(blocks,total,data,indices)
      self.postMessage(result,[result.buffer])
    }
    const transfer=[samples.buffer]
    if(grid.buffer instanceof ArrayBuffer)transfer.push(grid.buffer)
    self.postMessage({grid,vertices:samples.subarray(0,count*2),rays},transfer)
  }catch{
    cpu()
  }
}

function splitBlocks(blocks,total,vertices,channels,body,detailed,shadeBlocks){
  if(!channels.length){
    const result=shadeBlocks(blocks,total)
    self.postMessage(result,[result.buffer])
    return
  }
  const threads=channels.length+1,output=new Uint8Array(total)
  let pending=threads
  function collect(offset,data){
    output.set(data,offset)
    if(--pending===0)self.postMessage(output,[output.buffer])
  }
  const jobs=[]
  self.onmessage=event=>jobs[event.data.failed]?.()
  function dispatch(slice,offset,count){
    const index=jobs.length,channel=channels[index]
    function finish(event){
      if(!jobs[index])return
      jobs[index]=null
      channel.close()
      const data=event?.data
      const valid=data instanceof Uint8Array&&data.length===count
      collect(offset,valid?data:shadeBlocks(slice,count))
    }
    jobs.push(finish)
    channel.onmessage=channel.onmessageerror=finish
    try{channel.postMessage({blocks:slice,total:count,volume:body,detailed})}
    catch{finish()}
  }
  // The packing step deduplicates vertices independently in each block.
  // Balance actual ray counts while keeping the original output layout.
  let first=0,offset=0,remaining=vertices
  for(let lanes=threads;lanes>1;lanes--){
    const target=remaining/lanes
    let end=first,weight=0,count=0
    do{
      const {positions,distances}=blocks[end++]
      weight+=positions.length/3
      count+=distances.length
    }while(weight<target&&end<=blocks.length-lanes)
    dispatch(blocks.slice(first,end),offset,count)
    first=end;offset+=count;remaining-=weight
  }
  collect(offset,shadeBlocks(blocks.slice(first),total-offset))
}

function addOcclusion(material,strength,rigid=false){
  // Rigid hinges have no baked vertex data. WebGL can share the shell's
  // large probe shader with a zero weight. Keep their native layout intact.
  if(!rigid)material.bodyShadeStrength=strength
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey()+'-body-occlusion'
  material.defaultAttributeValues={...material.defaultAttributeValues,bodyShade:[0]}
  material.customProgramCacheKey=()=>key
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer)
    shader.uniforms.bodyShadeStrength=strength
    shader.vertexShader='attribute float bodyShade; uniform float bodyShadeStrength; varying float vBodyShade;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvBodyShade=bodyShadeStrength>0.?bodyShade*bodyShadeStrength:0.;')
    shader.fragmentShader='varying float vBodyShade;\n'+shader.fragmentShader.replace('#include <aomap_fragment>',[
      '#include <aomap_fragment>',
      'reflectedLight.indirectDiffuse *= 1.0 - vBodyShade;',
      'reflectedLight.indirectSpecular *= 1.0 - 0.60 * vBodyShade;',
      '#ifdef USE_CLEARCOAT',
      'clearcoatSpecularIndirect *= 1.0 - 0.32 * vBodyShade;',
      '#endif'
    ].join('\n'))
  }
  material.needsUpdate=true
}

export function bodyOcclusion(body,redraw,detailed=false,manager=null){
  const strength={value:0},surfaces=[],materials=new Set(),helpers=[]
  const cache=new Map()
  let worker,job,url,pending,timer,gpuTask,installed=false,total=0,backend='disabled'
  function stop(){
    clearTimeout(timer)
    gpuTask?.abort()
    gpuTask=null
    pending=null
    for(const helper of helpers)helper.terminate()
    helpers.length=0
    if(worker){
      worker.onmessage=worker.onerror=worker.onmessageerror=null
      worker.terminate()
      worker=null
    }
    if(url)URL.revokeObjectURL(url)
    url=null
    job?.release()
    job=null
  }
  function fail(){
    stop()
    backend='failed'
    redraw()
  }
  function apply({data,source}){
    let start=0
    let added=false
    for(const geometry of surfaces){
      const end=start+geometry.attributes.position.count
      const shade=geometry.attributes.bodyShade
      // Each quality owns its array. Switch views without overwriting the
      // cached rest-pose result, retaining the same WebGL attribute binding.
      if(shade){
        shade.array=data.subarray(start,end)
        shade.needsUpdate=true
      }else{
        geometry.setAttribute('bodyShade',new BufferAttribute(data.subarray(start,end),1,true))
        added=true
      }
      start=end
    }
    // WebGPU builds a vertex layout from the attributes present at compile time.
    if(added)for(const material of materials)material.needsUpdate=true
    backend=source
    redraw()
  }
  function prepare(){
    for(const mesh of body.children){
      const {geometry,material}=mesh
      if(!mesh.isMesh||mesh.isInstancedMesh||geometry.index||!material.isMeshStandardMaterial||material.transparent||material===body.userData.glazing)continue
      const {position,normal}=geometry.attributes
      if(!position?.count||position.count%3||position.itemSize!==3||normal?.itemSize!==3||normal.count!==position.count||position.isInterleavedBufferAttribute||normal.isInterleavedBufferAttribute)continue
      total+=position.count
      surfaces.push(geometry)
      materials.add(material)
    }
    if(total&&total<=2000000){
      const finishes=new Set(),hinges=new Set()
      for(const material of materials){
        addOcclusion(material,strength)
        if(material.vehicleFinish?.coating)finishes.add(material.vehicleFinish)
      }
      if(finishes.size)for(const child of body.children){
        if(!child.isGroup)continue
        child.traverse(({material})=>{
          if(!finishes.has(material?.vehicleFinish)||materials.has(material)||hinges.has(material))return
          hinges.add(material)
          addOcclusion(material,{value:0},true)
        })
      }
    }
    installed=true
  }
  function enable(active,nextDetail=detailed){
    if(!active||nextDetail!==detailed){
      stop()
      detailed=nextDetail
      backend='disabled'
    }
    if(!active){
      if(strength.value){strength.value=0;redraw()}
      return
    }
    if(backend!=='disabled'&&backend!=='failed')return
    strength.value=0.49
    if(cache.has(detailed))return apply(cache.get(detailed))
    if(typeof Worker==='undefined')return fail()
    if(!installed)prepare()
    if(!total||total>2000000)return fail()
    backend='pending'
    const sources=[],transfers=[]
    let surface=0,offset=0
    pending=function snapshot(flush=false){
      try{
        const deadline=performance.now()+1.5
        // Only copy the GPU attributes here. The worker quantizes and merges
        // vertices, even when damage forces the last snapshot to run early.
        while(surface<surfaces.length){
          const {position,normal}=surfaces[surface].attributes
          const end=Math.min(position.count*3,offset+65535*3)
          const coordinates=position.array.slice(offset,end),vectors=normal.array.slice(offset,end)
          sources.push({coordinates,vectors})
          transfers.push(coordinates.buffer,vectors.buffer)
          offset=end
          if(offset===position.count*3){surface++;offset=0}
          if(!flush&&surface<surfaces.length&&performance.now()>=deadline){
            timer=setTimeout(snapshot,0)
            return
          }
        }
        pending=null
        job=scheduleWorkers(capacity=>{
          try{startBake(capacity,sources,transfers)}
          catch{fail()}
        },1)
      }catch{fail()}
    }
    timer=setTimeout(pending,80)
    redraw()
  }
  function startBake(capacity,sources,transfers){
    const script=['self.packBody=',packBody.toString(),';self.splitBlocks=',splitBlocks.toString(),';self.onmessage=',traceBody.toString()]
    url=URL.createObjectURL(new Blob(script,{type:'text/javascript'}))
    const task=worker=new Worker(url)
    let deviceRequest,source='cpu'
    if(manager&&typeof AbortController!=='undefined'){
      try{deviceRequest=Promise.resolve(manager.acquire()).catch(()=>null)}
      catch{deviceRequest=null}
    }
    const gpu=!!deviceRequest&&manager.status!=='unavailable'&&manager.status!=='disposed'
    if(gpu)deviceRequest.then(warmBodyGPU)
    async function compute(input){
      const controller=gpuTask=new AbortController()
      const {signal}=controller
      let device=null,shades=null
      function fallback(){
        const {grid}=input
        task.postMessage({grid},grid.buffer instanceof ArrayBuffer?[grid.buffer]:[])
      }
      const timeout=setTimeout(()=>{
        if(task!==worker||controller!==gpuTask)return
        controller.abort()
        gpuTask=null
        manager.timeout?.(device)
        fallback()
      },5000)
      signal.addEventListener('abort',()=>clearTimeout(timeout),{once:true})
      try{
        device=await deviceRequest
        if(device&&device===manager.device&&!signal.aborted){
          const result=await shadeBodyGPU(device,input,signal)
          if(device===manager.device&&result instanceof Uint8Array&&result.length===input.vertices.length/2)shades=result
        }
      }catch{
        // Loss and validation errors both resume CPU tracing on this mesh.
      }
      clearTimeout(timeout)
      if(task!==worker||controller!==gpuTask)return
      gpuTask=null
      if(shades){
        task.postMessage(shades,[shades.buffer])
        source='webgpu'
      }else fallback()
    }
    task.onerror=task.onmessageerror=()=>{if(task===worker)fail()}
    task.onmessage=({data})=>{
      if(task!==worker)return
      if(data?.vertices){
        compute(data).catch(()=>{if(task===worker)fail()})
        return
      }
      if(data?.helpers){
        try{startHelpers(task,data.helpers)}
        catch{fail()}
        return
      }
      if(!(data instanceof Uint8Array)||data.length!==total)return fail()
      stop()
      const entry={data,source}
      cache.set(detailed,entry)
      apply(entry)
    }
    task.postMessage({sources,total,detailed,capacity,gpu},transfers)
    timer=setTimeout(fail,60000)
  }
  function startHelpers(task,count){
    const channels=[]
    for(let index=0;index<count;index++){
      if(!job.addHelper())break
      let helper,channel
      try{
        channel=new MessageChannel()
        const {port1,port2}=channel
        helper=new Worker(url)
        helper.onerror=helper.onmessageerror=event=>{
          event.preventDefault()
          if(task===worker)task.postMessage({failed:index})
        }
        helper.postMessage({port:port2},[port2])
        helpers.push(helper)
        channels.push(port1)
      }catch{
        helper?.terminate()
        channel?.port1.close()
        channel?.port2.close()
        job.releaseHelper()
        break
      }
    }
    task.postMessage({channels},channels)
  }
  function beforeDamage(){
    if(!pending)return
    clearTimeout(timer)
    pending(true)
  }
  function dispose(){
    stop()
    cache.clear()
    backend='disabled'
  }
  return {enable,beforeDamage,dispose,get backend(){return backend}}
}
