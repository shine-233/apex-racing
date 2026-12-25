import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
import {setTimeout as delay} from 'node:timers/promises'
import {buildSync} from 'esbuild'
import {hdDownloadBuffer} from '../hd-download.js'
import {hdSourceCache,startHdLoads} from '../hd-pipeline.js'

// Replacing a queued selection must never start its cancelled transfer.
const slot=(kind,bytes)=>({kind,asset:{bytes}})
const slots=new Map(['landscape','landmark','cockpit','body'].map(kind=>[kind,slot(kind,3)]))
const starts=[]
const pump=()=>startHdLoads(slots,10,item=>starts.push(item))
pump()
pump()
assert.deepEqual(starts.map(item=>item.kind),['body','cockpit'])
const old=slots.get('landmark')
slots.set('landmark',slot('landmark',9))
Object.assign(slots.get('body'),{loading:false,pending:{}})
pump()
assert.equal(starts.at(-1),slots.get('landscape'))
slots.delete('cockpit')
Object.assign(slots.get('landscape'),{loading:false,mounted:{}})
pump()
assert.equal(starts.at(-1),slots.get('landmark'))
assert.equal(starts.length,4)
assert(!starts.includes(old))

const cache=hdSourceCache(8)
const a={bytes:4},b={bytes:4},c={bytes:4}
const source={data:new ArrayBuffer(4)}
cache.set(a,source)
cache.set(b,source)
assert.equal(cache.get(a),source)
cache.set(c,source)
assert.equal(cache.get(b),undefined)
assert.equal(cache.get({...a}),undefined)
assert.equal(cache.get(a),source)
cache.clear()
assert.equal(cache.get(a),undefined)

// A self-contained triangle keeps the public API regression independent of
// Blender, the published catalogue, the network and a browser/GPU.
const json=JSON.stringify({
  asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{name:'Race1WheelTrim',mesh:0}],
  meshes:[{primitives:[{attributes:{POSITION:0,NORMAL:1}}]}],
  accessors:[0,1].map(bufferView=>({bufferView,componentType:5126,count:3,type:'VEC3',min:[0,0,0],max:[1,1,1]})),
  bufferViews:[0,36].map(byteOffset=>({buffer:0,byteOffset,byteLength:36})),buffers:[{byteLength:72}]
})
const data=Buffer.from(json.padEnd(Math.ceil(json.length/4)*4,' '))
const file=new Uint8Array(28+data.length+72)
const view=new DataView(file.buffer)
for(const [offset,n] of [[0,0x46546c67],[4,2],[8,file.length],[12,data.length],[16,0x4e4f534a],
  [20+data.length,72],[24+data.length,0x004e4942]]) view.setUint32(offset,n,true)
file.set(data,20)
new Float32Array(file.buffer,28+data.length).set([0,0,0,1,0,0,0,1,0,0,0,1,0,0,1,0,0,1])
const whole=hdDownloadBuffer(file.length,true)
whole.append(file,true)
assert.equal(whole.finish(),file.buffer)
const padded=new Uint8Array(file.length+2)
padded.set(file,1)
const partial=hdDownloadBuffer(file.length,true)
partial.append(padded.subarray(1,-1),true)
assert.deepEqual(new Uint8Array(partial.finish()),file)

const root=fileURLToPath(new URL('../',import.meta.url))
const bundle=buildSync({stdin:{resolveDir:root,contents:
  'export {createHdPack} from "./hd-pack.ts"; export {Group} from "three"'},
  platform:'node',format:'cjs',bundle:true,write:false,target:'node18'})
const mod={exports:{}}
const asset={file:'seat.glb',bytes:file.length,sha256:createHash('sha256').update(file).digest('hex')}
const location=new URL('https://example.invalid/APEX.html')
let requests=0
async function fetch(url){
  if(url.pathname==='/hd/manifest.json') return Response.json({version:1,assets:{'cockpit:1':asset}})
  assert.equal(url.pathname,'/hd/seat.glb')
  requests++
  return new Response(file)
}
new Function('module','exports','require','location','globalThis','fetch',bundle.outputFiles[0].text)(
  mod,mod.exports,createRequire(import.meta.url),location,{location,crypto:globalThis.crypto},fetch)
const {createHdPack,Group}=mod.exports
const pack=createHdPack()
const cabin=new Group(),wheel=new Group()
wheel.name='steering-wheel'
cabin.add(wheel)
const selection={carId:1,body:new Group(),cabin,inside:true}
async function ready(){
  for(let i=0;i<200 && pack.status().state==='loading';i++) await delay(5)
  const status=pack.status()
  assert.equal(status.state,'ready')
  assert.equal(status.bytes,file.length)
  assert.equal(status.loaded,1)
  return wheel.getObjectByName('Race1WheelTrim')
}
pack.sync(selection)
const first=await ready()
assert(first)
let disposed=0
first.geometry.addEventListener('dispose',()=>disposed++)
pack.cockpit(false)
assert.equal(disposed,1)
assert.equal(wheel.children.length,0)
pack.cockpit(true)
const second=await ready()
assert(second && second.geometry!==first.geometry)
assert.equal(requests,1)
pack.clear()
pack.sync(selection)
await ready()
assert.equal(requests,2)
pack.clear()
