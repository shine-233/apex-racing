import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import test from 'node:test'
import {buildSync} from 'esbuild'

const source=readFileSync(new URL('../terrain.js',import.meta.url),'utf8')
const bundle=buildSync({stdin:{resolveDir:fileURLToPath(new URL('../',import.meta.url)),contents:source+`
  export {field,hills,zones,gridReader,gridCursor,gridSample,rootPanel,woodland}
  export const snapshot=()=>lastTerrain
  export const pendingSurvey=()=>warmSurvey
  export {routeCache} from './route-cache.js'
  export {pavingHistory,prewarmPavementHistory} from './pavement-wear.js'
  export {runningSurface} from './surface.js'
  export {tracks,route} from './catalog.js'
  export {dispose} from './models.js'
  export {Scene,FogExp2,Matrix4,Vector3} from 'three'
`},bundle:true,write:false,platform:'node',target:'es2022',format:'esm',minify:true})
const {field,hills,zones,gridReader,gridCursor,gridSample,rootPanel,woodland,terrainSun,snapshot,
  pendingSurvey,routeCache,prewarmSurvey,prewarmCanopy,prewarmPavementHistory,pavingHistory,runningSurface,
  tracks,route,dispose,Scene,FogExp2,Matrix4,Vector3}=
  await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))

test('Repeated attribute reads and sloped panels follow the original terrain triangles',()=>{
  const width=23,height=15,spacing=8,left=-80,top=-55
  const altitude=Float32Array.from({length:width*height},(_,i)=>11*Math.sin(i*.34))
  const color=Float32Array.from({length:3*width*height},(_,i)=>.5+.5*Math.cos(i*.9))
  const cursor=gridCursor(width,height),matrix=new Matrix4()
  const {groundAt,settleRoots}=gridReader({width,height,altitude,left,top},spacing)
  for(let i=0;i<160;i++){
    const u=(i*7%89)*.25,v=(i*3%57)*.25
    cursor.locate(u,v)
    assert.equal(cursor.sample(altitude),gridSample(altitude,u,v,width,height))
    for(let k=0;k<3;k++)assert.equal(cursor.sample(color,3,k),gridSample(color,u,v,width,height,3,k))
    const x=left+u*spacing,z=top+v*spacing,angle=.79*i,span=1+i%46
    const dx=.5*span*Math.cos(angle),dz=-.5*span*Math.sin(angle)
    const a=groundAt(x-dx,z-dz),b=groundAt(x+dx,z+dz)
    rootPanel(matrix,angle,span,4,x,(a+b)*.5,z,b-a)
    const reference=matrix.clone()
    settleRoots(reference)
    settleRoots(matrix,a,b)
    assert.ok(matrix.elements.every((value,k)=>Math.abs(value-reference.elements[k])<1e-9))
    for(let step=0;step<=64;step++){
      const fraction=step/64-.5
      const foot=matrix.elements[13]+(b-a)*fraction-matrix.elements[5]*.5
      assert.ok(foot<=groundAt(x+2*dx*fraction,z+2*dz*fraction)+1e-6)
    }
  }
})

function render(track,options={}){
  const path=options.path??route(track),scene=new Scene()
  const settings={quality:options.quality??1.35,wet:!!options.wet,reflections:!!options.reflections}
  if(options.editRoad)path.points[11].y+=1
  scene.fog=new FogExp2(0xa0b1c2,.002)
  scene.userData.sunOffset=options.sun??terrainSun(path.get(0)).setLength(160)
  const group=zones(scene,settings)
  try{
    const land=hills(scene,path,settings,pendingSurvey()?.noise??field(13349+track.index*713),group)
    const cache=snapshot()
    assert.ok(cache&&cache.bytes<=24*1024*1024,track.id+' retained grid')
    assert.equal(land.surveyToken,cache.grid.surveyToken)
    const {position,normal,color}=land.tiles[0].attributes
    assert.notEqual(cache.grid.positions.buffer,position.array.buffer)
    assert.notEqual(cache.grid.colors.buffer,color.array.buffer)
    assert.deepEqual(cache.grid.colors,color.array)
    woodland(scene,group,land,settings,track)
    const matrices=[]
    scene.traverse(mesh=>{if(mesh.name==='terrain-woodland')matrices.push(mesh.instanceMatrix.array)})
    assert.ok(matrices.length>0&&matrices.every(m=>m.every(Number.isFinite)))
    const result={cache,matrices,colors:color.array.slice(),normals:normal.array.slice(),positions:position.array.slice()}
    position.array.fill(0);normal.array.fill(0);color.array.fill(0)
    return result
  }finally{
    scene.userData.dispose?.()
    dispose(scene)
  }
}

function installCanvas(t){
  const skip=()=>{},gradient=()=>({addColorStop:skip})
  const blank=(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)})
  globalThis.document={createElement:()=>{
    const context=new Proxy({createImageData:blank,createLinearGradient:gradient,createRadialGradient:gradient,
      getImageData:(x,y,w,h)=>blank(w,h)},{get:(target,key)=>target[key]??skip})
    return {getContext:()=>context}
  }}
  t.after(()=>{delete globalThis.document})
}

test('Treeless selections cancel canopy work while Monaco and Singapore share their atlas',async t=>{
  installCanvas(t)
  const callbacks=new Set(),idle=globalThis.requestIdleCallback,cancel=globalThis.cancelIdleCallback
  globalThis.requestIdleCallback=fn=>{callbacks.add(fn);return fn}
  globalThis.cancelIdleCallback=fn=>callbacks.delete(fn)
  t.after(()=>{
    prewarmCanopy(null)
    if(idle)globalThis.requestIdleCallback=idle
    else delete globalThis.requestIdleCallback
    if(cancel)globalThis.cancelIdleCallback=cancel
    else delete globalThis.cancelIdleCallback
  })
  const track=id=>tracks.find(item=>item.id===id)
  const pending=prewarmCanopy(track('MC'),true)
  assert.ok(pending instanceof Promise)
  const [stale]=callbacks
  for(const id of ['BH','A03','RU','AE','US2','QA','ES2','AZ','US3']){
    assert.ok(track(id))
    assert.equal(prewarmCanopy(track(id),true),undefined,id)
    assert.equal(prewarmCanopy(track(id)),undefined,id)
    assert.equal(callbacks.size,0,id)
  }
  await pending
  const current=prewarmCanopy(track('SG'),true)
  assert.ok(current instanceof Promise)
  stale()
  assert.equal(prewarmCanopy(track('MC'),true),current)
  assert.equal(callbacks.size,1)
  const [finish]=callbacks
  callbacks.delete(finish);finish()
  await current
  assert.equal(prewarmCanopy(track('SG')),undefined)
  assert.equal(prewarmCanopy(track('MC')),undefined)
})

test('Re-entering the same circuit keeps geometry and vegetation stable after teardown',t=>{
  installCanvas(t)
  for(const id of ['DE2','US5','A04']){
    const track=tracks.find(t=>t.id===id),first=render(track)
    const second=render(track,{quality:2,reflections:true})
    assert.ok(first.cache===second.cache,id+' missed the repeated grid')
    for(const key of ['matrices','colors','normals','positions'])assert.deepEqual(first[key],second[key],id+' '+key)
  }
  const track=tracks.find(t=>t.id==='A04')
  const dry=snapshot()
  const wet=render(track,{wet:true}).cache
  assert.ok(dry!==wet)
  const low=render(track,{wet:true,quality:.8}).cache
  assert.ok(low!==wet)
  const sun=new Vector3(-150,140,60)
  const reversed=render(track,{wet:true,quality:.8,sun}).cache
  assert.ok(low!==reversed)
  assert.ok(reversed!==render(track,{wet:true,quality:.8,sun,editRoad:true}).cache)
})

test('Terrain and pavement resume the selected route wrapper without carrying mutable race data',t=>{
  installCanvas(t)
  const callbacks=new Map(),idle=globalThis.requestIdleCallback,cancel=globalThis.cancelIdleCallback
  let id=0
  globalThis.requestIdleCallback=fn=>{callbacks.set(++id,fn);return id}
  globalThis.cancelIdleCallback=token=>callbacks.delete(token)
  t.after(()=>{
    prewarmSurvey(null);prewarmPavementHistory(null)
    if(idle)globalThis.requestIdleCallback=idle
    else delete globalThis.requestIdleCallback
    if(cancel)globalThis.cancelIdleCallback=cancel
    else delete globalThis.cancelIdleCallback
  })
  function next(single){
    const [token,fn]=callbacks.entries().next().value
    callbacks.delete(token)
    let remaining=single?1:10000
    fn({timeRemaining:()=>remaining-->0?4:0})
  }
  const track=tracks.find(t=>t.id==='A04'),load=routeCache(route),settings={quality:1.35,wet:false}
  function garage(path){
    prewarmSurvey(path,settings)
    prewarmPavementHistory(path,settings)
    assert.equal(callbacks.size,2)
    next(true);next(true)
    assert.equal(pendingSurvey().path,path)
    assert.ok(pendingSurvey().sun.equals(terrainSun(path.get(0)).setLength(160).normalize()))
  }
  function launch(path){
    const road=runningSurface(path,true)
    const {history}=pavingHistory(path,road.wear,settings)
    path.deposit=road.deposit;path.rubber=road.rubber
    const terrain=render(track,{path})
    assert.equal(callbacks.size,0)
    assert.equal(pendingSurvey(),null)
    history.dispose()
    return {terrain,rubber:road.data,history:history.image.data}
  }
  const old=load(tracks.find(t=>t.id==='A02'))
  garage(old)
  const stale=[...callbacks.values()]
  const first=load(track)
  garage(first)
  for(const fn of stale)fn({timeRemaining:()=>4})
  assert.equal(callbacks.size,2)
  const start=launch(first)
  const initial=start.rubber.slice()
  start.rubber.fill(0)
  const fresh=load(track)
  assert.notEqual(first,fresh)
  assert.equal(first.points,fresh.points)
  assert.equal(first.get,fresh.get)
  assert.equal(fresh.deposit,undefined)
  assert.equal(fresh.rubber,undefined)
  garage(fresh)
  while(callbacks.size){assert.ok(id<20000);next(false)}
  assert.ok(pendingSurvey().ready)
  const replay=launch(fresh)
  assert.equal(replay.history,start.history)
  assert.notEqual(replay.rubber,start.rubber)
  assert.deepEqual(replay.rubber,initial)
  assert.ok(replay.terrain.cache===start.terrain.cache)
  for(const key of ['positions','normals','colors','matrices'])assert.deepEqual(replay.terrain[key],start.terrain[key])
})
