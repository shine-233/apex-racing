// Opt-in route sweep with actual game geometry. Set an optional list of
// venue IDs to focus a run. Use --expose-gc for long multi-track sessions.
import {Matrix4,Vector3} from 'three'
import {route,tracks} from './catalog.js'
import {coveredSection} from './weather-cover.js'
import {buildingRays} from './ray-buildings.js'
import {driveHierarchy} from './ray-drive-bvh.js'
import {driveLightWorker} from './ray-drive-light-worker.js'
import {driveRoadPatch} from './ray-drive-road.js'
import {captureDriveShadows} from './ray-architecture.js'
import assert from 'node:assert/strict'

const noop=()=>{},gradient=()=>({addColorStop:noop})
const blank=(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)})
const context=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,createImageData:blank,
  measureText:()=>({width:21}),getImageData:(x,y,w,h)=>blank(w,h)},{get:(target,key)=>target[key]??noop})
globalThis.document={createElement:()=>({getContext:()=>context})}
const {racetrack}=await import('./world.js')
const included=process.argv.slice(2),timings=[],reused=[],built=[]
let jobs=0,total=0,roofs=0,blocked=0,structureBlocked=0,scenes=0,extra=0,changed=0
let facadeHits=0,facadeBounces=0,litPoses=0

// Isolate colour transfer from direct sun visibility. The downward probe
// is 12 cm above the road. Even its most oblique primary sample reaches
// the floor before x=2, so a red response there requires a second hit.
function facadeTransport(){
  let result
  const host={postMessage(data){result=data}}
  driveLightWorker(driveHierarchy,host)
  const floor={vertices:[-20,0,-20,20,0,-20,20,0,20,-20,0,-20,20,0,20,-20,0,20],tint:[.4,.4,.4]}
  const vertices=[0,0,-14,0,0,14,0,9,14,0,0,-14,0,9,14,0,9,-14]
  const wall={vertices,transform:new Matrix4().makeTranslation(2,0,0).toArray(),tint:[.9,.03,.02]}
  const pair={vertices,matrices:new Float32Array([1,0,0,0,1,0,0,0,1,2,0,0,1,0,0,0,1,0,0,0,1,-2,0,0]),
    tints:new Float32Array([.9,.03,.02,.02,.03,.9])}
  const base={cars:[],road:[floor],span:[.95,1.4,2.3],light:[0,1,0,0,0,0,.5],samples:96,
    indirect:true,reset:true,structureBasis:new Matrix4().toArray()}
  function trace(options){
    host.onmessage({data:{...base,...options}})
    assert.ok(result.output.every(Number.isFinite))
    return result
  }
  const open=trace({structures:[]}),down=4*9,right=4*6,left=4*7
  assert.equal(open.structureHits+open.structureBounces,0)
  const direct=trace({structures:[wall],indirect:false})
  assert.ok(direct.structureHits>0)
  assert.equal(direct.structureBounces,0)
  assert.equal(direct.output[down],direct.output[down+1])
  const indirect=trace({})
  assert.ok(indirect.structureBounces>0&&indirect.structureBounces<=indirect.secondaryHits)
  assert.ok(indirect.output[down]>indirect.output[down+1])
  assert.ok(indirect.output[down+1]<open.output[down+1])
  const row=trace({structures:[pair]})
  assert.ok(row.output[right]>row.output[right+2]&&row.output[left]<row.output[left+2])
  const turn=trace({structureBasis:new Matrix4().makeRotationY(Math.PI).toArray()})
  assert.ok(turn.output[right]<turn.output[right+2]&&turn.output[left]>turn.output[left+2])
  assert.deepEqual(trace({structureBasis:null}).output,open.output,'A disabled pose cannot inherit the last building')
  assert.deepEqual(trace({structures:[]}).output,open.output,'An empty capture must evict all previous tints')
  const screen={...wall,transform:new Matrix4().makeTranslation(1.45,0,0).toArray(),tint:[.15,.15,.15]}
  const near={road:[floor,screen],indirect:false}
  const visible=trace(near),hidden=trace({...near,structures:[wall]})
  assert.equal(hidden.structureHits,0,'A more distant facade cannot displace a nearer road hit')
  assert.deepEqual(visible.output,hidden.output)
  console.log(JSON.stringify({case:'facade transport',primary:indirect.structureHits,secondary:indirect.structureBounces,
    downRGB:Array.from(indirect.output.slice(down,down+3))}))
}
facadeTransport()
const stats=values=>{
  values.sort((a,b)=>a-b)
  return [.5,.95,1].map(p=>Number(values[Math.min(values.length-1,Math.floor(p*values.length))].toFixed(3)))
}
function run(track){
  const path=route(track),settings={quality:2,wet:false,race:false},scene=racetrack(path,settings),facades=buildingRays()
  const poses=new Map([[0,null],[Math.round(track.length*.28),null],[Math.round(track.length*.62),null]])
  for(let i=0;i<track.length;i+=30){
    const span=coveredSection(track,i)
    if(span)poses.set(span[0],span)
  }
  scene.updateMatrixWorld()
  const spans=[]
  let result,largest=0,extraHere=0
  const host={postMessage(message){result=message}}
  driveLightWorker(driveHierarchy,host)
  for(const [progress,span] of poses){
    const row=path.get(Math.round(progress/path.step)),center=new Vector3(row.x,row.y,row.z)
    const pose=new Matrix4().makeRotationY(-row.yaw),inverse=pose.clone().setPosition(center).invert()
    facades.update(scene,center,true,0,progress)
    const transfer=[],start=performance.now()
    const {parts,state}=captureDriveShadows(scene,center,transfer)
    const structures=structuredClone(parts,{transfer})
    timings.push(performance.now()-start)
    const road=driveRoadPatch({settings,path,progress},inverse,[])
    const data={cars:[],road,span:[.95,1.4,2.3],samples:48,indirect:true,reset:true,light:[0,1,0,1,1,1,.2],structureBasis:pose.toArray()}
    const pre=performance.now()
    host.onmessage({data:{...data,structures}})
    built.push(performance.now()-pre)
    assert.ok(result.output.every(Number.isFinite))
    const baseline=result.output.slice(),time=performance.now()
    host.onmessage({data})
    reused.push(performance.now()-time)
    assert.deepEqual(result.output,baseline,'The cached tree must preserve the exact irradiance')
    if(span){
      spans.push([Math.round(progress),result.shadows,result.structureBlocked,Number(result.output[12].toFixed(4))])
      roofs++;if(result.shadows>180)blocked++
    }
    largest=Math.max(largest,state.triangles)
    structureBlocked+=result.structureBlocked
    total+=result.rays;jobs++
    const sun=scene.userData.sun,direction=scene.userData.sunOffset.clone().transformDirection(inverse)
    const energy=sun.intensity/Math.PI
    data.light=[...direction.toArray(),sun.color.r*energy,sun.color.g*energy,sun.color.b*energy,scene.environmentIntensity*.32,.00465]
    host.onmessage({data:{...data,structureBasis:null}})
    const localOnly=result
    assert.equal(localOnly.structureHits+localOnly.structureBounces+localOnly.structureBlocked,0)
    host.onmessage({data})
    const diffuse=result
    assert.ok(diffuse.output.every(Number.isFinite))
    assert.ok(diffuse.structureHits<=18*data.samples&&diffuse.structureBounces<=diffuse.secondaryHits)
    assert.ok(diffuse.secondaryRays<=18*data.samples&&diffuse.rays<=2*(18*data.samples+diffuse.secondaryRays))
    facadeHits+=diffuse.structureHits;facadeBounces+=diffuse.structureBounces
    if(diffuse.structureHits||diffuse.structureBounces)litPoses++
    // Preserve the original shadow-only contract with the same triangles.
    // Only the opt-in coloured payload is allowed to replace sky radiance.
    const uncoloured=structures.map(({tint,tints,...geometry})=>geometry)
    host.onmessage({data:{...data,structures:uncoloured}})
    assert.equal(result.structureHits+result.structureBounces,0)
    assert.equal(result.structureTriangles,diffuse.structureTriangles)
    if(!diffuse.structureHits&&!diffuse.structureBounces)assert.deepEqual(diffuse.output,result.output)
    assert.equal(result.shadows,localOnly.shadows+result.structureBlocked,'An overlapping blocker may only remove a light path once')
    assert.equal(result.rays,localOnly.rays)
    extra+=result.structureBlocked;extraHere+=result.structureBlocked
    if(result.structureBlocked)changed++
    for(let i=0;i<result.output.length;i++){
      if(i%4===3)assert.equal(result.output[i],localOnly.output[i])
      else assert.ok(result.output[i]<=localOnly.output[i]+.00001)
    }
  }
  console.log(JSON.stringify({venue:track.id,count:poses.size,largest,extraHere,spans}))
  facades.release();scene.userData.dispose?.()
  scenes++
}
for(const track of tracks)if(!included.length||included.includes(track.id)){
  run(track)
  globalThis.gc?.()
}
console.log(JSON.stringify({scenes,jobs,total,roofs,blocked,structureBlocked,extra,changed,facadeHits,facadeBounces,litPoses,copyMS:stats(timings),builtMS:stats(built),reuseMS:stats(reused)}))
