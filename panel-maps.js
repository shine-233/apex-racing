import {scheduleWorkers} from './worker-budget.js'
import {headLens} from './reflection-hulls.js'
import {restPanelGeometry} from './rival-panels.js'

export const blockSize=9*512
export const fixedVertex=65535

export function panelDimensions(car){
  const {height}=car
  const belt=height*('PCGH'.includes(car.type)?0.509:0.574)
  const radius=car.wheelRadius??(car.type==='U'?0.404:car.type==='B'?0.312:car.type==='F'?0.36:0.35)
  const frontRadius=car.wheels?.[0]?.[2]??radius,rearRadius=car.wheels?.[1]?.[2]??radius
  const axle=car.base*.5,overhang=car.length*.5-axle
  return {height,axle,half:car.width*.5,belt,overhang,frontRadius,rearRadius}
}

// Clones share immutable seam links and rest-pose weights. Each car retains
// its own live positions, normals, impact parameters and upload ranges.
const templates=new WeakMap()
const shapeKey=dimensions=>[
  dimensions.height,dimensions.axle,dimensions.half,dimensions.belt,
  dimensions.overhang,dimensions.frontRadius,dimensions.rearRadius
].join(':')
function panelKey(geometry){
  let key=templates.get(geometry)
  if(!key)templates.set(geometry,key={})
  return key
}
export function sharePanelMap(source,copy){
  templates.set(copy,panelKey(source))
}

function buildLinks({position,normal,smooth},dimensions,blockSize,fixedVertex,recent,aliasScratch,slices){
  const {height,axle,half,belt}=dimensions
  const zones=new Uint8Array(Math.ceil(position.length/blockSize))
  let aliases=null
  function matches(index,match){
    return match>=0&&index-match<fixedVertex*3&&position[match]===position[index]&&position[match+1]===position[index+1]&&position[match+2]===position[index+2]&&
      (!smooth||normal[match]===normal[index]&&normal[match+1]===normal[index+1]&&normal[match+2]===normal[index+2])
  }
  recent.fill(0)
  for(let block=0;block<zones.length;block++){
    const begin=block*blockSize,end=Math.min(position.length,begin+blockSize)
    let zone=0,longest=0
    for(let index=begin;index<end;index+=3){
      const east=position[index],up=position[index+1],south=position[index+2]
      const canEnd=up<height*.696&&Math.abs(south)-axle>-.108
      const canSide=up<belt&&Math.abs(east)/half>.417
      const faces=(canEnd?(south<0?1:2):0)|(canSide?(east<0?4:8):0)
      const vertex=(index-begin)/3
      if(!faces){aliasScratch[vertex]=fixedVertex;continue}
      zone|=faces
      const crease=smooth?(normal[index]*337|0)^(normal[index+1]*673|0)^(normal[index+2]*1361|0):0
      const slot=((east*23987|0)^(up*15281|0)^(south*57301|0)^crease)&4095
      const match=recent[slot]-1,prior=recent[slot+4096]-1
      let delta=0
      if(matches(index,match))delta=(index-match)/3
      else{
        recent[slot+4096]=match+1
        if(matches(index,prior)){
          delta=(index-prior)/3
          recent[slot]=prior+1
        }else recent[slot]=index+1
      }
      if(slices){
        // Aliases can match +0 and -0. Keep their copy operation even
        // on an inactive side when a component could change its sign.
        const signedZero=delta&&(east===0||up===0||south===0)
        slices[block*8+Math.floor(vertex/(blockSize/24))]|=signedZero?15:faces
      }
      aliasScratch[vertex]=delta
      longest=Math.max(longest,delta)
    }
    zones[block]=zone
    if(!zone)continue
    // The hash spans blocks. Narrow links only if every backward distance
    // fits below 255, the narrowed form of the fixed-vertex marker.
    const count=(end-begin)/3
    aliases??=[]
    aliases[block]=longest<255?new Uint8Array(aliasScratch.subarray(0,count)):aliasScratch.slice(0,count)
  }
  return {aliases,zones}
}

// Standalone so the worker and the synchronous fallback use exactly the
// same arithmetic, including the double-precision crease waveforms.
export function writePanelWeights(position,links,block,blockSize,dimensions,scratch,cursors,base=0){
  const {height,axle,half,belt,overhang,frontRadius,rearRadius}=dimensions
  function edge(x,min,max){
    if(x<=min)return 0
    if(x>=max)return 1
    x=(x-min)/(max-min)
    return x*x*(3-2*x)
  }
  const begin=block*blockSize,end=Math.min(position.length,begin+blockSize)
  let offset=base
  const stride=cursors?blockSize/8:blockSize
  for(let first=begin,slice=block*8;first<end;first+=stride,slice++){
    if(cursors)cursors[slice]=offset-base
    const last=Math.min(first+stride,end)
    for(let index=first;index<last;index+=3){
      if(links[(index-begin)/3])continue
      const east=position[index],up=position[index+1],south=position[index+2]
      const width=Math.abs(east)/half,axis=Math.abs(south)-axle
      const wheel=south<0?frontRadius:rearRadius,gap=axis*axis+(up-wheel)**2
      const keepArch=1-edge(width,.296,.708)*(1-edge(gap,(wheel+.064)**2,(wheel+.416)**2))
      const lower=edge(up,.018,.162),shell=edge(width,.29,.64)
      const blend=1-shell*(1-edge(Math.sqrt(gap),wheel+.064,wheel+.72))
      const corner=1-.35*shell*edge(axis,.19,.45)
      const direct=keepArch&&edge(axis,-.108,overhang+.051)*(1-edge(up/height,.398,.696))*blend*(.69+.31*lower)*corner
      const side=keepArch&&lower&&edge(width,.417,.953)*(1-edge(up,belt*.603,belt))
      // Positive entries start a side dent, negative entries an end-only
      // dent. A negative side scale marks a following end weight. The
      // scale is strictly positive wherever the side weight is nonzero.
      scratch[offset++]=side||-direct
      if(side){
        const scale=keepArch*lower*(.48+.52*edge(up,.18,.36))
        scratch[offset++]=direct?-scale:scale
        scratch[offset++]=Math.cos(20*up+2.61*south)*Math.cos(6.4*south-3.1*up)
        if(direct)scratch[offset++]=direct
      }
      if(direct)scratch[offset++]=Math.sin(17*up+4.6*east)*Math.cos(7.5*east-5.1*south)
    }
  }
  return offset-base
}

// Pane connectivity depends on the original triangles, so compute it once
// alongside deformation weights before an impact needs the labels.
function paneLabels(count,limit){
  return limit<=256?new Uint8Array(count):limit<=65536?new Uint16Array(count):new Float32Array(count)
}

function partitionGlass(position,indexed,firstPane,scratch,allocate){
  const count=position.length/3
  const base=firstPane??0
  if(indexed)return {labels:allocate(count,base+1).fill(base),sides:null,total:1}
  // Links use zero for the end of the chain and vertex + 1 for a live entry.
  const Link=count<=255?Uint8Array:count<=65535?Uint16Array:Uint32Array
  const faces=Math.floor(count/3),cells=1<<Math.ceil(Math.log2(Math.max(1,faces)))
  const keyBytes=count*Float64Array.BYTES_PER_ELEMENT
  const linkCount=faces+cells+4*count
  const bytes=keyBytes+linkCount*Link.BYTES_PER_ELEMENT
  const workspace=bytes<=scratch.byteLength?scratch:new ArrayBuffer(bytes)
  // A borrowed normal snapshot can start partway into the worker batch.
  const buffer=workspace.buffer??workspace,offset=workspace.byteOffset??0
  const pointKeys=new Float64Array(buffer,offset,count)
  const links=new Link(buffer,offset+keyBytes,linkCount)
  const parents=links.subarray(0,faces),buckets=links.subarray(faces,faces+cells)
  const nextPoint=links.subarray(faces+cells,faces+cells+count)
  const heads=links.subarray(faces+cells+count,faces+cells+2*count)
  const nextEdge=links.subarray(faces+cells+2*count,faces+cells+3*count)
  const targets=links.subarray(faces+cells+3*count)
  // Only chain heads are read before they are written. Output labels and
  // windshield metadata must outlive the workspace, so allocate them below.
  if(workspace===scratch){buckets.fill(0);heads.fill(0)}
  function root(index){
    while(index!==parents[index]){
      parents[index]=parents[parents[index]]
      index=parents[index]
    }
    return index
  }
  function point(index){
    const east=Math.round(position[index]*10000),up=Math.round(position[index+1]*10000),south=Math.round(position[index+2]*10000)
    const key=east+131072*(up+131072*south)
    const cell=(Math.imul(east,73856093)^Math.imul(up,19349663)^Math.imul(south,83492791))&(buckets.length-1)
    for(let prior=buckets[cell]-1;prior>=0;prior=nextPoint[prior]-1)if(pointKeys[prior]===key)return prior
    const vertex=index/3
    nextPoint[vertex]=buckets[cell];buckets[cell]=vertex+1;pointKeys[vertex]=key
    return vertex
  }
  function connect(edge,first,last){
    if(first===last)return
    const start=Math.min(first,last),end=Math.max(first,last)
    for(let prior=heads[start]-1;prior>=0;prior=nextEdge[prior]-1){
      if(targets[prior]!==end)continue
      parents[root(Math.floor(edge/3))]=root(Math.floor(prior/3))
      return
    }
    nextEdge[edge]=heads[start];targets[edge]=end;heads[start]=edge+1
  }
  for(let face=0;face<parents.length;face++){
    parents[face]=face
    const offset=face*9,first=point(offset),second=point(offset+3),third=point(offset+6)
    const edge=3*face
    connect(edge,first,second);connect(edge+1,second,third);connect(edge+2,third,first)
  }
  let total=0
  for(let face=0;face<parents.length;face++)if(root(face)===face)total++
  const labels=allocate(count,base+total)
  const sides=firstPane===undefined?new Uint8Array(total):null
  const nearest=sides?new Float32Array(total).fill(Infinity):null
  let next=base
  for(let face=0;face<parents.length;face++)if(parents[face]===face)labels[face*3]=next++
  for(let face=0;face<parents.length;face++){
    const offset=face*3,label=labels[parents[face]*3]
    labels[offset]=labels[offset+1]=labels[offset+2]=label
    if(!sides)continue
    const start=offset*3
    nearest[label]=Math.min(nearest[label],position[start+2],position[start+5],position[start+8])
    if(Math.min(position[start],position[start+3],position[start+6])<-.001)sides[label]|=1
    if(Math.max(position[start],position[start+3],position[start+6])>.001)sides[label]|=2
  }
  return {labels,sides,nearest,total}
}

export function panelGlass({geometry,position},firstPane,scratch){
  const saved=prepared.get(templates.get(geometry)??geometry)
  if(!geometry.index&&saved?.islands&&saved.length===position.length){
    if(saved.firstPane===firstPane)return saved.islands
    // A split lens may follow indexed or uncached panes. Its offset only
    // becomes known at binding time. Keep the shared template zero-based.
    if(saved.firstPane===0&&firstPane>0){
      const {labels:local,total}=saved.islands
      const labels=paneLabels(local.length,firstPane+total)
      for(let i=0;i<local.length;i++)labels[i]=local[i]+firstPane
      return {labels,sides:null,nearest:null,total}
    }
  }
  return partitionGlass(position,!!geometry.index,firstPane,scratch,paneLabels)
}

// One immutable reverse index per rest mesh. The same lookup serves both
// incident triangles and copies of a joint, including those on other panels.
// Most duplicates lie a few vertices apart. Encode the descending vertex
// list per bucket as unsigned base-128 gaps, starting at the vertex count.
function jointIndex(position,workspace){
  const count=position.length/3
  const buckets=1<<Math.min(16,Math.ceil(Math.log2(count/16)))
  const offsets=new Uint32Array(buckets+1)
  const linkBytes=count*Uint32Array.BYTES_PER_ELEMENT
  const capacity=count*Math.ceil(Math.log2(count+1)/7)
  // Each link is assigned before use. Only the written prefix of the
  // encoded bytes escapes, copied into an independent result buffer.
  const previous=workspace?.byteLength>=linkBytes?
    new Uint32Array(workspace.buffer,workspace.byteOffset,count):new Uint32Array(count)
  const bytes=workspace?.byteLength>=linkBytes+capacity?
    new Uint8Array(workspace.buffer,workspace.byteOffset+linkBytes,capacity):new Uint8Array(capacity)
  for(let vertex=0;vertex<count;vertex++){
    const index=vertex*3
    const key=position[index]+position[index+1]*31+position[index+2]*127
    const slot=(Math.imul(Math.floor(key*16777216),0x9e3779b1)>>>16)&(buckets-1)
    previous[vertex]=offsets[slot]
    offsets[slot]=vertex+1
  }
  let size=0
  for(let slot=0;slot<buckets;slot++){
    let next=count,vertex=offsets[slot]-1
    offsets[slot]=size
    while(vertex>=0){
      let gap=next-vertex
      while(gap>=128){
        bytes[size++]=128|(gap&127)
        gap>>>=7
      }
      bytes[size++]=gap
      next=vertex
      vertex=previous[vertex]-1
    }
  }
  offsets[buckets]=size
  return {offsets,vertices:bytes.slice(0,size)}
}

function mapBatch({data:{panels,dimensions,blockSize,fixedVertex,recycle}},kernel=self){
  let workspace
  const recent=new Uint32Array(8192),scratch=new Uint16Array(blockSize/3)
  const blockCapacity=blockSize/3*5
  let groupSize=1
  for(const panel of panels)groupSize=Math.min(8,Math.max(groupSize,Math.ceil(panel.position.length/blockSize)))
  const lengths=new Uint16Array(groupSize)
  const capacity=groupSize*blockCapacity
  let weights
  const maps=[],buffers=[]
  for(const panel of panels){
    const slices=new Uint8Array(Math.ceil(panel.position.length/blockSize)*8)
    const map=kernel.buildLinks(panel,dimensions,blockSize,fixedVertex,recent,scratch,slices)
    maps.push(map)
    buffers.push(map.zones.buffer)
    // Worker snapshots are disjoint, aligned copies. After link building
    // the normals are dead. Local warmup still owns its live attributes.
    if(recycle&&panel.normal&&panel.normal.byteLength>(workspace?.byteLength??0))workspace=panel.normal
    if(panel.position.length>=blockSize){
      map.joints=kernel.jointIndex(panel.position,workspace)
      buffers.push(map.joints.offsets.buffer,map.joints.vertices.buffer)
    }
    if(!weights&&(map.aliases||panel.glass)){
      weights=workspace?.byteLength>=capacity*Float64Array.BYTES_PER_ELEMENT?
        new Float64Array(workspace.buffer,workspace.byteOffset,capacity):new Float64Array(capacity)
    }
    if(panel.glass){
      const islands=kernel.partitionGlass(panel.position,false,panel.firstPane,weights,kernel.paneLabels)
      map.islands=islands
      buffers.push(islands.labels.buffer)
      if(islands.sides)buffers.push(islands.sides.buffer,islands.nearest.buffer)
    }
    if(!map.aliases)continue
    map.slices=slices
    map.cursors=new Uint16Array(slices.length)
    buffers.push(slices.buffer,map.cursors.buffer)
    map.weights=[]
    // Use a bounded staging area, then transfer one exact-size buffer per
    // group. Float64 weights go first, followed by two-byte-aligned links.
    for(let first=0;first<map.aliases.length;first+=groupSize){
      const end=Math.min(first+groupSize,map.aliases.length)
      let count=0,linkBytes=0
      for(let block=first;block<end;block++){
        const links=map.aliases[block]
        if(!links)continue
        const size=kernel.writePanelWeights(panel.position,links,block,blockSize,dimensions,weights,map.cursors,count)
        lengths[block-first]=size
        count+=size
        linkBytes+=links.byteLength+(links.byteLength%2)
      }
      if(!linkBytes)continue
      const valuesBytes=count*Float64Array.BYTES_PER_ELEMENT
      const group=new ArrayBuffer(valuesBytes+linkBytes)
      new Float64Array(group,0,count).set(weights.subarray(0,count))
      let valueOffset=0,linkOffset=valuesBytes
      for(let block=first;block<end;block++){
        const links=map.aliases[block]
        if(!links)continue
        const size=lengths[block-first]
        map.weights[block]=new Float64Array(group,valueOffset,size)
        valueOffset+=size*Float64Array.BYTES_PER_ELEMENT
        const packed=new links.constructor(group,linkOffset,links.length)
        packed.set(links)
        map.aliases[block]=packed
        linkOffset+=links.byteLength+(links.byteLength%2)
      }
      buffers.push(group)
    }
  }
  kernel.postMessage(maps,buffers)
}

function rememberPanelMaps(entries,data,shape){
  let index=0
  for(const [key,{smooth,position,firstPane}] of entries){
    const {aliases,zones,weights,islands,joints,slices,cursors}=data[index++]
    prepared.set(key,{aliases,zones,weights,islands,joints,slices,cursors,firstPane,smooth,length:position.length,shape})
  }
}

export function mapWarmPanels(body,car){
  if(typeof Worker!=='function')return
  const dimensions=panelDimensions(car),shape=shapeKey(dimensions)
  const entries=body.children.map(({geometry})=>{
    const {position,normal}=geometry.attributes
    return [geometry,{position:position.array,normal:normal.array,smooth:true}]
  })
  const panels=entries.map(([,panel])=>panel)
  // Local callbacks keep the sampled buffers on this thread. Weak keys let
  // them go with the two temporary meshes when warmImpact returns.
  try{
    mapBatch({data:{panels,dimensions,blockSize,fixedVertex}},{
      buildLinks,writePanelWeights,jointIndex,
      postMessage(data){rememberPanelMaps(entries,data,shape)}
    })
  }catch{
    // Keep warmImpact available when a one-time scratch allocation fails.
  }
}

const prepared=new WeakMap()
export function mapPanel(panel,dimensions,recent,scratch){
  const saved=prepared.get(templates.get(panel.geometry)??panel.geometry)
  const smooth=!!panel.material.isMeshStandardMaterial
  if(saved&&saved.smooth===smooth&&saved.length===panel.position.length&&saved.shape===shapeKey(dimensions)){
    panel.aliases=saved.aliases
    panel.weights=saved.weights
    panel.slices=saved.slices
    panel.cursors=saved.cursors
    panel.joints=saved.joints
    // The synchronous fallback uses a private flag in each zone byte.
    panel.zones=saved.zones.slice()
  }else{
    panel.joints=panel.slices=panel.cursors=null
    const {position,normal}=panel
    const map=buildLinks({position,normal,smooth},dimensions,blockSize,fixedVertex,recent,scratch)
    panel.aliases=map.aliases
    panel.zones=map.zones
  }
  panel.mapped=true
}

// Run during loading, in parallel with shader compilation. Snapshot only
// intact panels. A cancelled or late worker leaves synchronous mapping viable.
export function preparePanelMaps(bodies,car){
  if(typeof Worker!=='function')return
  const sources=new Map()
  const dimensions=panelDimensions(car),shape=shapeKey(dimensions)
  for(const body of bodies){
    const {glazing,stopLens}=body.userData
    const cover=stopLens&&body.children.find(mesh=>mesh.material?.userData.lampCover)?.material
    const front=stopLens&&!cover?headLens(body)?.material:undefined
    const rear=cover?.userData.lampCover==='both'?undefined:stopLens
    for(const {isMesh,geometry:render,material} of body.children){
      if(!isMesh)continue
      // Index expansion and island labelling are paid once at grid load.
      // A private collision mesh will inherit this key even mid-worker.
      const geometry=restPanelGeometry(render),key=panelKey(geometry)
      if(prepared.get(key)?.shape===shape||sources.has(key))continue
      const {position,normal}=geometry.attributes
      const glass=car.type!=='F'&&!geometry.index&&(material===glazing||material===cover||material===front||material===rear)
      if(!glass&&position.count<blockSize/3)continue
      const smooth=!!material.isMeshStandardMaterial
      sources.set(key,{position:position.array,normal:smooth?normal.array:null,smooth,glass,firstPane:material===glazing?undefined:0})
    }
  }
  if(!sources.size)return
  const workers=new Set()
  let url,timer
  const job=scheduleWorkers(start,0)
  function stop(){
    clearTimeout(timer)
    for(const worker of workers)worker.terminate()
    workers.clear()
    if(url)URL.revokeObjectURL(url)
    url=null
    sources.clear()
    job.release()
  }
  function submit({worker,entries}){
    function finish(){
      if(!workers.delete(worker))return
      worker.terminate()
      if(workers.size)job.releaseHelper()
      else stop()
    }
    worker.onerror=event=>{event.preventDefault();finish()}
    worker.onmessageerror=finish
    worker.onmessage=({data})=>{
      if(!workers.has(worker))return
      try{
        if(Array.isArray(data)&&data.length===entries.length){
          rememberPanelMaps(entries,data,shape)
        }
      }finally{finish()}
    }
    try{
      // Preserve each attribute's element type and leave the live geometry
      // attached. Eight-byte strides also handle mixed-width typed arrays.
      const stride=array=>Math.ceil(array.byteLength/8)*8
      let bytes=0
      for(const [,{position,normal}] of entries){
        bytes+=stride(position)
        if(normal)bytes+=stride(normal)
      }
      const snapshot=new ArrayBuffer(bytes)
      let offset=0
      function copy(array){
        const view=new array.constructor(snapshot,offset,array.length)
        view.set(array)
        offset+=stride(array)
        return view
      }
      const panels=entries.map(([,panel])=>({
        ...panel,position:copy(panel.position),normal:panel.normal?copy(panel.normal):undefined
      }))
      worker.postMessage({panels,dimensions,blockSize,fixedVertex,recycle:true},[snapshot])
    }catch{finish()}
  }
  function start(){
    try{
      const script=['self.buildLinks=',buildLinks.toString(),';self.writePanelWeights=',writePanelWeights.toString(),
        ';self.paneLabels=',paneLabels.toString(),';self.partitionGlass=',partitionGlass.toString(),
        ';self.jointIndex=',jointIndex.toString(),';self.onmessage=',mapBatch.toString()]
      url=URL.createObjectURL(new Blob(script,{type:'text/javascript'}))
      const entries=Array.from(sources)
      const total=entries.reduce((sum,entry)=>sum+entry[1].position.length/3,0)
      const limit=Math.min(3,entries.length,Math.max(1,Math.floor(total/300000)))
      const batches=[]
      do{
        let worker
        try{worker=new Worker(url)}
        catch{
          if(!batches.length)return stop()
          job.releaseHelper()
          break
        }
        workers.add(worker)
        batches.push({worker,entries:[],size:0})
      }while(batches.length<limit&&job.addHelper())
      // Assign larger panels first so a completed batch can be published
      // independently without cutting the mesh or its alias chains apart.
      if(batches.length>1)entries.sort((a,b)=>b[1].position.length-a[1].position.length)
      for(const entry of entries){
        let target=batches[0]
        for(const batch of batches)if(batch.size<target.size)target=batch
        target.entries.push(entry)
        target.size+=entry[1].position.length
      }
      timer=setTimeout(stop,15000)
      for(const batch of batches)submit(batch)
    }catch{stop()}
  }
  return stop
}
