// Run from the source directory after all six city GLBs are exported.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {buildSync} from 'esbuild'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'

const root=fileURLToPath(new URL('.',import.meta.url))
const terrain=readFileSync(new URL('terrain.js',import.meta.url),'utf8')
const code=buildSync({stdin:{resolveDir:root,contents:terrain+`
  export {ridges}
  export {Scene,FogExp2,PerspectiveCamera} from 'three'
  export {attachLandscape,setLandscapeDetail,reduceLandscapeAzimuths} from './landscape.ts'
  export {route,tracks} from './catalog.js'
`},bundle:true,format:'esm',write:false,platform:'node',target:'es2022',minify:true})
const {Scene,FogExp2,PerspectiveCamera,ridges,route,tracks,attachLandscape,setLandscapeDetail,reduceLandscapeAzimuths}=
  await import('data:text/javascript;base64,'+Buffer.from(code.outputFiles[0].contents).toString('base64'))
const sectors=24,bands=4,slots=new Uint16Array(sectors*bands),profile=new Float32Array(sectors*bands),colors=new Float32Array(sectors*bands*3)
for(let band=0;band<bands;band++)for(let col=0;col<sectors;col++){
  const vertex=band*sectors+(sectors-1-col)
  slots[band*sectors+col]=vertex
  profile[vertex]=band===1&&col===5?.7:band===2&&col===8?-.25:band===3&&col===12?.6:.1
  colors[3*vertex]=colors[3*vertex+1]=colors[3*vertex+2]=.1
  if(band===2&&col===17)colors[3*vertex+2]=1
}
const retained=reduceLandscapeAzimuths(sectors,bands,profile,slots,colors)
assert.equal(retained.length,sectors/3)
assert.ok([5,8,12].every(col=>retained.includes(col)),'independent radial peaks keep their own azimuth')
assert.ok(retained.includes(17),'strong local terrain color changes retain their bearing')
for(let i=0;i<retained.length;i++)assert.ok((retained[(i+1)%retained.length]-retained[i]+sectors)%sectors<=4,'reduced mesh keeps angular coverage at the seam')
assert.throws(()=>reduceLandscapeAzimuths(25,bands,profile,slots),RangeError,'invalid angular grids fail before decimation')
assert.throws(()=>reduceLandscapeAzimuths(sectors,bands,profile,slots,new Float32Array(1)),RangeError,'incomplete color profiles fail before decimation')
const camera=new PerspectiveCamera()
camera.position.set(174,25,-315)
camera.updateMatrixWorld()
for(const id of ['CN','SG','US2','US3','AZ','ES2']){
  const path=route(tracks.find(t=>t.id===id))
  const wet=new Scene()
  ridges(wet,path,{wet:true,quality:1})
  assert.equal(wet.children.length,0)
  const bytes=readFileSync(new URL('hd/landscape-'+id+'.glb',import.meta.url))
  for(const quality of [.75,1]){
    const scene=new Scene()
    scene.fog=new FogExp2(0x9bb0c2,.00217)
    ridges(scene,path,{wet:false,quality})
    const ring=scene.getObjectByName('terrain-ridgeline')
    assert.equal(ring.renderOrder,-20)
    const preview=ring.geometry
    assert.equal(preview.index.count,quality<1?3456:6912)
    assert.equal(preview.attributes.color.itemSize,3)
    const gltf=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
    const mesh=gltf.scene.getObjectByName('Horizon_'+id+'_0')
    assert.equal(mesh.userData.peakRefinements,2)
    assert.equal(!!mesh.userData.fineSourceTiles,id!=='AZ')
    assert.ok(Object.values(JSON.parse(mesh.userData.rasterDigests)).every(v=>/^[0-9a-f]{64}$/.test(v)))
    gltf.scene.userData.apexHD='landscape:'+id
    ring.onBeforeRender(null,scene,camera)
    const eye=ring.matrixWorld.clone()
    ring.updateMatrixWorld(true)
    const detach=attachLandscape(scene,gltf.scene)
    assert.equal(ring.geometry,mesh.geometry)
    ring.onBeforeRender(null,scene,camera)
    assert.ok(eye.elements.every((v,index)=>Math.abs(v-ring.matrixWorld.elements[index])<1e-6))
    ring.onAfterRender(null,scene,camera)
    assert.equal(ring.matrixWorld.elements[12],0)
    const full=ring.geometry.drawRange.count
    assert.equal(full,mesh.userData.columns*(mesh.userData.rows-1)*6)
    setLandscapeDetail(gltf.scene,false)
    assert.equal(ring.geometry.drawRange.count*3,full)
    setLandscapeDetail(gltf.scene,true)
    assert.equal(ring.geometry.drawRange.start,0)
    detach()
    assert.equal(ring.geometry,preview)
    assert.ok(ring.visible&& !ring.material.depthWrite)
    preview.dispose();mesh.geometry.dispose();mesh.material.dispose();ring.material.dispose()
  }
  console.log(id,'offline + HD + LOD + restoration')
}
