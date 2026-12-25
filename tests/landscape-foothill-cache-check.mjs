import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import test from 'node:test'
import {buildSync} from 'esbuild'

// Expose only the terrain entry points needed by this test, as in landscape-check.
// Keep the bundle in memory and use the same Three.js instance for disposal.
const root=fileURLToPath(new URL('../',import.meta.url))
const source=readFileSync(new URL('../terrain.js',import.meta.url),'utf8')
const bundle=buildSync({stdin:{resolveDir:root,contents:source+`
  export {ridges,field,foothillNormals,foothillSurveys,hills,zones}
  export {tracks,route} from './catalog.js'
  export {dispose} from './models.js'
  export {BufferAttribute,BufferGeometry,FogExp2,Scene,ShaderLib,Vector3} from 'three'
`},bundle:true,write:false,platform:'node',target:'es2022',format:'esm',minify:true})
const {ridges,field,foothillNormals,foothillSurveys,hills,zones,tracks,route,dispose,
  BufferAttribute,BufferGeometry,FogExp2,Scene,ShaderLib,Vector3}=
  await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))

function compareNormals(position,index,actual,label){
  const reference=new BufferGeometry().setAttribute('position',position).setIndex(index)
  reference.computeVertexNormals()
  const expected=reference.getAttribute('normal'),a=new Vector3(),b=new Vector3()
  let worst=0,count=0
  for(let i=0;i<expected.count;i++){
    a.fromBufferAttribute(expected,i)
    if(a.lengthSq()===0)continue
    b.fromArray(actual,3*i).normalize()
    worst=Math.max(worst,Math.abs(1-a.dot(b)))
    count++
  }
  reference.dispose()
  assert.ok(count>1000&&worst<1e-4,label+' normal mismatch '+worst+' across '+count+' vertices')
}

// A sloping surface with a V trough crossing the closing edge. Its minimum
// along any line lies at an endpoint or at the exact bottom of the trough.
function cutValley(track){
  const [cx,cz]=foothillSurveys[track.id].origin
  const bottom=cx-5
  const groundAt=(x,z)=>7+.012*x+.005*z-Math.max(0,6-Math.abs(x-bottom))
  return {groundAt,clearance:(x,z)=>(Math.hypot(x-cx,z-cz)-218)**2,
    groundMinimum(x,z,dx,dz,dy){
      const t=(bottom-x)/dx,ends=Math.min(groundAt(x,z),groundAt(x+dx,z+dz)-dy)
      return t>0&&t<1?Math.min(ends,groundAt(bottom,z+t*dz)-t*dy):ends
    }}
}

function assertCovered(position,columns,stride,land){
  for(let column=0;column<columns;column++){
    const a=column*stride,b=(column+1)%columns*stride
    const x=position.getX(a),y=position.getY(a),z=position.getZ(a)
    const cover=land.groundMinimum(x,z,position.getX(b)-x,position.getZ(b)-z,position.getY(b)-y)-y
    assert.ok(cover>.175,'uncovered join at column '+column+' clearance '+cover)
  }
}

const daylight=new Vector3(75,51,-31),opposite=new Vector3(-75,51,31)
function enter(track,quality,land,{sun=daylight,wet=false,cached=false}={}){
  const scene=new Scene(),path=route(track),dense=quality>.8
  scene.fog=new FogExp2(cached?0xabbccc:0x84a2c2,.002)
  scene.userData.sunOffset=sun.clone()
  let probes=0
  const survey={...land,clearance(x,z){probes++;return land.clearance(x,z)}}
  ridges(scene,path,{quality,wet},field(13349+track.index*713),survey)
  const mesh=scene.getObjectByName('terrain-foothills')
  if(wet){
    assert.equal(mesh,undefined)
    assert.equal(probes,0)
    dispose(scene)
    return
  }
  assert.ok(mesh?.isMesh,track.id+' missing foothills')
  assert.equal(probes===0,cached,track.id+' unexpected clearance probes '+probes)
  const {geometry,material}=mesh,{position,color}=geometry.attributes,index=geometry.index
  const columns=dense?576:288,rows=dense?28:15
  assert.equal(position.count,columns*(rows+1))
  assert.equal(index.count,columns*rows*6)
  assert.equal(index.getX(2),(columns-1)*(rows+1)+1)
  assert.equal(color.count,position.count)
  assert.equal(position.version,0)
  assert.deepEqual(geometry.drawRange,{start:0,count:Infinity})
  assert.ok(position.array.every(Number.isFinite)&&color.array.every(Number.isFinite))
  assert.ok(index.array.every(i=>i<position.count))
  assertCovered(position,columns,rows+1,land)
  const shader={...ShaderLib.basic,uniforms:{}}
  material.onBeforeCompile(shader)
  assert.equal(shader.uniforms.ridgeHorizon.value,scene.fog.color,'stale atmosphere after scene change')
  if(!cached)compareNormals(position,index,foothillNormals(position.array,index.array),track.id)

  // Save independent bytes before teardown. Mutating the draw state here must
  // never truncate the next race, even when the CPU arrays are shared.
  const attributes=[position,color,index],copies=attributes.map(a=>a.array.slice())
  const resources=[geometry,material,...attributes]
  geometry.setDrawRange(3,6)
  position.needsUpdate=true
  let shapes=0,materials=0
  geometry.addEventListener('dispose',()=>shapes++)
  material.addEventListener('dispose',()=>materials++)
  scene.userData.dispose?.()
  dispose(scene)
  assert.equal(shapes,1)
  assert.equal(materials,1)
  return {copies,resources,arrays:attributes.map(a=>a.array)}
}

function sameBake(before,after,hit){
  before.resources.forEach((resource,i)=>assert.notEqual(resource,after.resources[i]))
  for(const [i,name] of ['position','color','index'].entries()){
    assert.deepEqual(after.copies[i],before.copies[i],name+' drift after scene disposal')
    assert.equal(before.arrays[i]===after.arrays[i],hit,name+' cache ownership')
  }
}

for(const id of ['AT','JP','US5','US9'])test(id+' foothills survive disposal, weather, quality and sun changes',()=>{
  const track=tracks.find(t=>t.id===id),land=cutValley(track)
  const full=enter(track,2,land)
  enter(track,2,land,{wet:true})
  const low=enter(track,.8,land)
  sameBake(full,enter(track,1.35,land,{cached:true}),true)
  sameBake(low,enter(track,.75,land,{cached:true}),true)
  const changed=enter(track,2,land,{sun:opposite})
  assert.deepEqual(changed.copies[0],full.copies[0],'lighting moved the mountains')
  assert.ok(changed.copies[1].some((v,i)=>Math.abs(v-full.copies[1][i])>.01),'stale sunlight')
  sameBake(full,enter(track,2,land),false)
  sameBake(full,enter({...track},2,land),false)
  const survey={...land,surveyToken:{}}
  const fitted=enter(track,2,survey)
  sameBake(fitted,enter(track,2,survey,{cached:true}),true)
  sameBake(fitted,enter(track,2,{...land,surveyToken:{}}),false)
})

test('Suzuka survey retains continuous terrain normals and a covered foothill seam across races',t=>{
  // The grass texture requires a canvas. Only the CPU survey is exercised here.
  if(!globalThis.document){
    const skip=()=>{},gradient=()=>({addColorStop:skip})
    const blank=(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)})
    globalThis.document={createElement:()=>{
      const context=new Proxy({createImageData:blank,createLinearGradient:gradient,createRadialGradient:gradient,
        getImageData:(x,y,w,h)=>blank(w,h)},{get:(target,key)=>target[key]??skip})
      return {getContext:()=>context}
    }}
    t.after(()=>{delete globalThis.document})
  }
  // Use a fresh track key to keep the actual survey separate from the V trough.
  const track={...tracks.find(t=>t.id==='JP')},settings={quality:1.35,wet:false,reflections:false}
  function race(cached){
    const path=route(track),scene=new Scene()
    scene.fog=new FogExp2(0xa0b1c2,.002)
    scene.userData.sunOffset=daylight.clone()
    const land=hills(scene,path,settings,field(13349+track.index*713),zones(scene,settings))
    try{
      if(!cached){
        // Recombine every cell first so boundary normals receive faces on both sides.
        const tiles=land.tiles,{position,normal}=tiles[0].attributes
        assert.ok(tiles.length>1)
        const indices=new Uint32Array(tiles.reduce((size,tile)=>size+tile.index.count,0))
        let offset=0
        for(const tile of tiles){
          assert.equal(tile.attributes.position,position)
          indices.set(tile.index.array,offset)
          offset+=tile.index.count
        }
        compareNormals(position,new BufferAttribute(indices,1),normal.array,'JP survey')
      }
      return enter(track,settings.quality,land,{cached})
    }finally{
      scene.userData.dispose?.()
      dispose(scene)
    }
  }
  sameBake(race(false),race(true),true)
})
