// node bpycar-grips-check.mjs [directory] after generating bpycar_grips.mjs
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Raycaster,Vector3} from 'three'
import {inspectGlb,wheelTrimFor} from './hd-contract.cjs'
import {sampleTrims,supported} from './bpycar_grips.mjs'

const dir=process.argv[2]||'hd'
const source=await sampleTrims(supported)
let samples=0,buttons=0,selectors=0,triangles=0,min=Infinity,max=-Infinity
const loader=new GLTFLoader(),ray=new Raycaster(),forward=new Vector3(0,0,-1)
assert.throws(()=>wheelTrimFor('cockpit:999',[{name:'Race1WheelTrim'}]),/Unknown steering/)
for(const {id,grips,dials,buttons:keys,scale} of source){
  const key='cockpit:'+id,info={}
  const bytes=await readFile(join(dir,'cockpit-'+id+'.glb'))
  triangles+=inspectGlb(bytes,key,info)
  assert.equal(info.wheelTrim,'Race'+id+'WheelTrim')
  const wrong=id===1?4:1
  assert.throws(()=>wheelTrimFor('cockpit:'+wrong,[{name:info.wheelTrim}]),/Expected a unique/)
  const {scene}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
  scene.updateMatrixWorld(true)
  const trim=scene.getObjectByName(info.wheelTrim),meshes=trim.children
  assert.equal(meshes.length,6)
  const fabric=meshes.find(m=>m.material.name.endsWith('.Alcantara'))
  assert(fabric)
  for (const mesh of meshes){
    assert(mesh.geometry.attributes.position.array.every(Number.isFinite))
    assert(mesh.geometry.attributes.normal.array.every(Number.isFinite))
  }
  for(const {vertices} of grips)for(let t=8;t<=28;t++){
    const point=k=>new Vector3().fromArray(vertices,45*t+3*k)
    const crown=point(0),center=point(7).lerp(crown,.5)
    const direction=center.clone().sub(crown).normalize()
    ray.set(crown.clone().addScaledVector(direction,-.01),direction)
    const hit=ray.intersectObject(fabric,false)[0]
    assert(hit,key+' missing grip at station '+t)
    const rise=(.01-hit.distance)*1000*scale
    assert(rise>.25&&rise<3.4,key+' grip lift '+rise+' at '+t)
    assert(hit.face.normal.dot(direction)<-.55,key+' front winding at '+t)
    min=Math.min(min,rise);max=Math.max(max,rise);samples++
  }
  function front(x,y){
    ray.set(new Vector3(x,y,.035),forward)
    return ray.intersectObjects(meshes,false)[0]?.point.z??0
  }
  for(const [x,y,side] of keys){
    buttons++
    assert(front(x+side*.0126,y)>.0139,key+' missing guard')
    for(let i=0;i<16;i++){
      const angle=i*Math.PI/8
      const depth=front(x+.01084*Math.cos(angle),y+.01084*Math.sin(angle))
      assert(depth<.0141,key+' blocked switch '+x+'/'+y+' at '+angle)
    }
    assert(front(x,y)<.018,key+' blocked label')
  }
  for(const [x,y] of dials){
    selectors++
    assert(front(x+.01754,y)>.0092,key+' missing selector rim')
    assert(front(x+.0118,y)>.019,key+' missing knurl')
    assert(front(x,y)<.0205,key+' blocked pointer')
  }
}
console.log({cars:source.length,samples,buttons,selectors,triangles,gripLiftMM:[min.toFixed(3),max.toFixed(3)]})
