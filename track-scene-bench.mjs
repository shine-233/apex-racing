// Node 24+, run from any directory:
// node track-scene-bench.mjs --tracks=JP,DE2,US5 --rounds=5 --frames=160 [--wet] [--baseline=PATH]
// Timings are CPU wall times with a blank canvas and no GPU submission. Each
// process uses the same current assets, Three and other subsystems, substituting
// just the four track modules from the read-only baseline for the first pass.
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {performance} from 'node:perf_hooks'
import * as T from 'three'

const args=process.argv.slice(2)
const option=(key,fallback)=>args.find(arg=>arg.startsWith('--'+key+'='))?.slice(key.length+3)??fallback
const baseline=resolve(option('baseline',fileURLToPath(new URL('../../../../2026-12-22/goal-codex-threads-01a26d99-2963-7c82/work/',import.meta.url))))
const rounds=Number(option('rounds',3)),frames=Number(option('frames',120)),wet=args.includes('--wet')
const requested=option('tracks','JP,DE2').split(',')
assert.ok(Number.isInteger(rounds)&&rounds>=1&&Number.isInteger(frames)&&frames>=3)
const median=values=>{
  const sorted=values.slice().sort((a,b)=>a-b),i=Math.floor(sorted.length/2)
  return sorted.length%2?sorted[i]:(sorted[i-1]+sorted[i])/2
}
const digest=()=>createHash('sha256')
const round=n=>Math.round(n*1000)/1000
const clock=()=>performance.now()
const mode=option('mode','compare')
if(mode==='compare'){
  const run=variant=>{
    const script=fileURLToPath(import.meta.url)
    const child=spawnSync(process.execPath,['--expose-gc',script,'--mode='+variant,...args],{encoding:'utf8',windowsHide:true,stdio:['ignore','pipe','inherit']})
    if(child.error)throw child.error
    assert.equal(child.status,0,variant+' failed')
    return JSON.parse(child.stdout.trim().split('\n').at(-1))
  }
  const before=run('before'),after=run('after')
  assert.equal(before.routes.hash,after.routes.hash,'route samples changed')
  assert.equal(before.scenes.length,after.scenes.length)
  const gain=(a,b)=>({before:round(a),after:round(b),speedup:round(a/b)})
  const scenes=before.scenes.map((a,i)=>{
    const b=after.scenes[i]
    assert.deepEqual(a.proof,b.proof,a.id+' changed geometry or visibility')
    return {id:a.id,buildMs:gain(a.buildMs,b.buildMs),roadClipUsPerView:gain(a.clipUs,b.clipUs),
      instanceClipUsPerView:gain(a.instancesUs,b.instancesUs),updateUsPerStep:gain(a.updateUs,b.updateUs),proof:b.proof}
  })
  console.log(JSON.stringify({node:process.version,baseline,rounds,frames,wet,quality:2,
    workload:'CPU only. One scene build per track. Median warmed passes for route construction and driving views.',
    routes:{count:after.routes.count,allRoutesMs:gain(before.routes.ms,after.routes.ms),hash:after.routes.hash},scenes},null,2))
}else{
  assert.ok(['before','after'].includes(mode))
  const names=['catalog.js','mapped-course.js','world.js','scenery.js']
  const files=new Map(names.map(name=>[new URL(name,import.meta.url).href,name]))
  const ribbons=new WeakSet()
  globalThis.recordRibbon=mesh=>ribbons.add(mesh)
  registerHooks({load(url,context,next){
    const name=files.get(url)
    if(!name)return next(url,context)
    let source=readFileSync(mode==='before'?resolve(baseline,name):new URL(url),'utf8')
    if(name==='world.js'){
      // Collect actual meshes without depending on function names after bundling.
      const header='function trimTrackRibbons(meshes,impactRails){'
      assert.ok(source.includes(header),'missing track ribbon entry point')
      source=source.replace(header,header+'\n  for(const mesh of meshes)globalThis.recordRibbon(mesh)')
    }
    return {format:'module',shortCircuit:true,source}
  }})
  const noop=()=>{},gradient=()=>({addColorStop:noop})
  const blank=(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)})
  const context=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,createImageData:blank,
    getImageData:(x,y,w,h)=>blank(w,h),measureText:()=>({width:21})},{get:(target,key)=>target[key]??noop})
  globalThis.document={createElement:()=>({getContext:()=>context})}
  const {tracks,route,speeds,cars}=await import('./catalog.js')
  const {racetrack}=await import('./world.js')
  const routes=benchmarkRoutes(tracks,route)
  const scenes=[]
  for(const id of requested){
    const track=tracks.find(track=>track.id===id)
    assert.ok(track,'unknown track '+id)
    globalThis.gc?.()
    const path=route(track),car=cars[15],settings={quality:2,wet,race:false,line:true,speeds:speeds(path,car,wet)}
    const start=clock(),scene=racetrack(path,settings),buildMs=clock()-start
    const strips=scene.children.filter(mesh=>ribbons.has(mesh))
    const batches=scene.children.filter(mesh=>typeof mesh.layers.visiblePrefix==='function')
    assert.ok(strips.length&&batches.length)
    const proof={id,strips:strips.length,batches:batches.length,geometry:geometryHash(strips)}
    const sim={path,settings,car,clock:0,side:0,speed:48,lat:0,impact:0,rivals:[],started:true,lap:1,valid:true,damage:{total:0}}
    const samples=[]
    for(let trial=-1;trial<rounds;trial++){
      const result=driveViews(scene,path,sim,strips,batches,trial===rounds-1?proof:null)
      if(trial>=0)samples.push(result)
    }
    const middle=field=>median(samples.map(value=>value[field]))*1000/frames
    scenes.push({id,buildMs,proof,clipUs:middle('clip'),instancesUs:middle('instances'),updateUs:middle('update')})
    scene.userData.dispose?.()
  }
  console.log(JSON.stringify({routes,scenes}))
}

function benchmarkRoutes(tracks,route){
  const hash=digest(),values=[]
  for(const track of tracks){
    const path=route(track)
    // Include all track-specific masks and offsets, in addition to the spline.
    hash.update(track.id).update(JSON.stringify(path.points))
  }
  for(let trial=0;trial<rounds;trial++){
    globalThis.gc?.()
    const start=clock()
    for(const track of tracks)route(track)
    values.push(clock()-start)
  }
  return {count:tracks.length,ms:median(values),hash:hash.digest('hex')}
}

function geometryHash(strips){
  const hash=digest()
  for(const {geometry,instanceMatrix} of strips){
    for(const attribute of [geometry.index,...Object.values(geometry.attributes),instanceMatrix]){
      if(attribute)hash.update(attribute.array)
    }
  }
  return hash.digest('hex')
}

function driveViews(scene,path,sim,strips,batches,proof){
  const gl={isWebGLRenderer:true,renderBufferDirect(){},shadowMap:{enabled:false},xr:{isPresenting:false}}
  const gpu={backend:{ribbonRanges:true,instanceRanges:true},shadowMap:{enabled:false},xr:{isPresenting:false}}
  const camera=new T.PerspectiveCamera(52,16/9,.1,2600)
  const hash=proof&&digest(),ranges=new Int32Array((strips.length+batches.length)*4)
  let update=0,clip=0,instances=0,drawn=0,active=0
  for(let i=0;i<frames;i++){
    const index=Math.floor(i*path.count/frames),row=path.get(index)
    const rear=i%3===2,target=path.get(index+(rear?-8:8)),renderer=i%3===1?gl:gpu
    Object.assign(sim,{index,road:row,x:row.x,y:row.y,z:row.z,yaw:row.yaw,progress:index*path.step,clock:sim.clock+.05})
    if(!i)scene.userData.resetTrackSignal?.(sim)
    let start=clock()
    scene.userData.update?.(sim)
    update+=clock()-start
    scene.updateMatrixWorld()
    camera.coordinateSystem=renderer===gpu?T.WebGPUCoordinateSystem:T.WebGLCoordinateSystem
    camera.updateProjectionMatrix()
    camera.position.set(row.x,row.y+1.2,row.z)
    camera.lookAt(target.x,target.y+1.2,target.z)
    camera.updateMatrixWorld(true)
    scene.onBeforeRender(renderer,scene,camera,null)
    let slot=0
    start=clock()
    for(const mesh of strips){
      const {geometry,material}=mesh
      mesh.onBeforeRender(renderer,scene,camera,geometry,material,null)
      const {start:first,count,ribbonTail:tail}=geometry.drawRange
      const length=Math.min(count,geometry.index.count-first)
      ranges[slot++]=first;ranges[slot++]=length;ranges[slot++]=tail?.start??0;ranges[slot++]=tail?.count??0
      drawn+=length+(tail?.count??0)
      mesh.onAfterRender(renderer,scene,camera,geometry,material,null)
    }
    clip+=clock()-start
    start=clock()
    for(const mesh of batches){
      const {geometry,material,layers}=mesh
      if(!mesh.visible||!layers.test(camera.layers)){
        ranges[slot++]=-1;ranges[slot++]=mesh.count;ranges[slot++]=0;ranges[slot++]=0
        continue
      }
      mesh.onBeforeRender(renderer,scene,camera,geometry,material,null)
      ranges[slot++]=layers.firstInstance;ranges[slot++]=mesh.count
      ranges[slot++]=layers.tailStart;ranges[slot++]=layers.tailCount
      active+=mesh.count+layers.tailCount
      mesh.onAfterRender(renderer,scene,camera,geometry,material,null)
    }
    instances+=clock()-start
    scene.onAfterRender(renderer,scene,camera)
    if(hash){
      hash.update(ranges)
      for(const {geometry} of strips){
        assert.equal(geometry.drawRange.start,0)
        assert.equal(geometry.drawRange.count,Infinity)
      }
    }
  }
  if(hash){
    assert.ok(drawn>0&&active>0)
    Object.assign(proof,{drawnIndices:drawn,activeInstances:active,windows:hash.digest('hex')})
  }
  return {clip,instances,update}
}
