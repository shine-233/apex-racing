// Run with Node 24. --baseline substitutes the two original constructors.
import {registerHooks} from 'node:module'
import {performance} from 'node:perf_hooks'
import assert from 'node:assert/strict'
const baseline=process.argv.includes('--baseline')
const paired=process.argv.includes('--paired')
const ambient=process.argv.includes('--ambient')
if(ambient)registerHooks({load(url,context,next){
  const result=next(url,context)
  if(url.endsWith('/body-occlusion.js'))result.source=result.source.toString()+'\nexport {packBody}'
  return result
}})
if(paired)registerHooks({load(url,context,next){
  const result=next(url,context)
  if(url.endsWith('/body-tube.js'))result.source=result.source.toString().replace(
    '  primeLength(path)', '  if(globalThis.fullBody)return new T.TubeGeometry(path,count,radius,radialSegments)\n  primeLength(path)')
  if(url.endsWith('/body-panel-strip.js'))result.source=result.source.toString().replace(
    'function simplifyPanel(mesh){','function simplifyPanel(mesh){if(globalThis.fullBody)return')
  return result
}})
if(baseline)registerHooks({load(url,context,next){
  if(url.endsWith('/body-tube.js'))return {format:'module',shortCircuit:true,source:
    "import {TubeGeometry} from 'three'; export function bodyTube(...args){return new TubeGeometry(...args)}"}
  if(url.endsWith('/body-panel-strip.js'))return {format:'module',shortCircuit:true,source:'export function simplifyPanel(){}'}
  return next(url,context)
}})
const context=new Proxy({createImageData:(width,height)=>({data:new Uint8ClampedArray(width*height*4)}),createRadialGradient:()=>({addColorStop(){}})},{get:(target,name)=>target[name]??(()=>{})})
globalThis.document={createElement:()=>({getContext:()=>context})}

const {vehicle,dispose}=await import('./models.js'),{cars}=await import('./catalog.js')
const {packBody}=ambient?await import('./body-occlusion.js'):{}
const sample=process.argv.slice(2).map(Number).filter(Number.isInteger)
const trials=Number(process.env.BODY_TRIALS)||1
function measure(car){
  const cpu=process.threadCpuUsage(),start=performance.now(),model=vehicle(car,0xabccee),ms=performance.now()-start
  const {user,system}=process.threadCpuUsage(cpu)
  const buffers=new Set(),data={id:car.id,triangles:model.triangles,bytes:0,body:0,meshes:0,paint:0,graphite:0,black:0}
  model.root.traverse(mesh=>{
    if(!mesh.isMesh)return
    data.meshes++
    const {geometry:g,material:m}=mesh
    const count=(g.index?.count??g.attributes.position.count)/3
    if(mesh.parent===model.body){
      data.body+=count
      if(m===model.finish[1])data.paint+=count
      else if(m.color.getHex()===0x22252c)data.graphite+=count
      else if(m.color.getHex()===0x11131a)data.black+=count
    }
    for(const attribute of [g.index,...Object.values(g.attributes),mesh.instanceMatrix,mesh.instanceColor]){
      if(attribute)buffers.add(attribute.array.buffer)
    }
  })
  for(const buffer of buffers)data.bytes+=buffer.byteLength
  if(ambient){
    const sources=[]
    let total=0
    for(const {isMesh,isInstancedMesh,geometry,material} of model.body.children){
      if(!isMesh||isInstancedMesh||geometry.index||!material.isMeshStandardMaterial||material.transparent||material===model.body.userData.glazing)continue
      const {position,normal}=geometry.attributes
      total+=position.count
      sources.push({coordinates:position.array,vectors:normal.array})
    }
    const blocks=packBody(sources,total)
    data.ambientVertices=total
    data.ambientSamples=blocks.reduce((sum,entry)=>sum+entry.positions.length/3,0)
    data.snapshot=total*24
  }
  assert.ok(data.meshes>0&&data.triangles>0&&data.bytes>0)
  dispose(model.root)
  return {...data,ms:Math.round(ms*10)/10,cpuMs:(user+system)/1000}
}
const report=[]
for(const car of cars){
  if(sample.length&&!sample.includes(car.id))continue
  if(paired){
    const pairs=[]
    for(let i=-1;i<trials;i++){
      const runs=[]
      for(const baseline of i%2?[false,true]:[true,false]){
        globalThis.fullBody=baseline
        runs[baseline?0:1]=measure(car)
      }
      assert.equal(runs[0].meshes,runs[1].meshes)
      assert.ok(runs[1].triangles<=runs[0].triangles&&runs[1].bytes<=runs[0].bytes)
      if(i>=0)pairs.push(runs)
    }
    for(const i of [0,1]){
      const median=key=>pairs.map(pair=>pair[i][key]).sort((a,b)=>a-b)[Math.floor(trials/2)]
      report.push({...pairs[0][i],ms:median('ms'),cpuMs:median('cpuMs')})
    }
    continue
  }
  if(trials>1)measure(car)
  const runs=Array.from({length:trials},()=>measure(car)).sort((a,b)=>a.ms-b.ms)
  report.push(runs[Math.floor(trials/2)])
}
console.log(JSON.stringify({baseline,trials,report}))

