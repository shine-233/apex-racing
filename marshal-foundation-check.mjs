import assert from 'node:assert/strict'
import {Matrix4,Raycaster,Vector3} from 'three'
import {route,tracks} from './catalog.js'

const noop=()=>{},gradient=()=>({addColorStop:noop})
const blank=(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)})
globalThis.document={createElement:()=>{
  const context=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,createImageData:blank,
    getImageData:(east,south,width,height)=>blank(width,height),measureText:()=>({width:21})},
    {get:(target,key)=>target[key]??noop})
  return {getContext:()=>context}
}}
const {racetrack}=await import('./world.js')
const wet=process.argv.includes('--wet'),quality=process.argv.includes('--low')?.8:2
const cast=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,14)
const base=new Matrix4(),support=new Matrix4(),point=new Vector3()
const sites=process.argv.slice(2).filter(value=>!value.startsWith('--'))
let extensions=0
for(const id of sites.length?sites:['US5','US9','BE','IT']){
  const path=route(tracks.find(track=>track.id===id)),scene=racetrack(path,{quality,wet})
  scene.updateMatrixWorld(true)
  const surface=[],posts=[],foundations=scene.getObjectByName('marshal-foundations')
  scene.traverse(mesh=>{
    if(mesh.name==='terrain-tile'||mesh.name.includes('-bank-'))surface.push(mesh)
    if(mesh.name==='marshal-posts')posts.push(mesh)
  })
  assert.ok(surface.length&&posts.length)
  assert.equal(scene.userData.fitWoodlandRoots,undefined)
  const bases=new Map()
  for(let slot=0;slot<(foundations?.count??0);slot++){
    foundations.getMatrixAt(slot,support)
    const key=[support.elements[12],support.elements[14]].join(',')
    bases.set(key,support.clone())
  }
  let checked=0,stations=0,worst=-Infinity,prior=-Infinity
  for(const post of posts)for(let slot=0;slot<post.count;slot++){
    stations++
    post.getMatrixAt(slot,base)
    const key=[base.elements[12],base.elements[14]].join(',')
    assert.equal(base.elements[5],1)
    const footing=bases.get(key)
    let bottom=base.elements[13]-.6495
    if(footing){
      assert.ok(Math.abs(footing.elements[13]+footing.elements[5]*.5-base.elements[13]+.6)<.0001)
      bottom=footing.elements[13]-footing.elements[5]*.5
      bases.delete(key)
      extensions++
    }
    for(let serial=0;serial<48;serial++){
      const edge=Math.floor(serial/12),fraction=(serial%12)/6-1
      point.set(1.65*(edge%2?fraction:edge-1),0,1.155*(edge%2?edge-2:fraction)).applyMatrix4(base)
      cast.ray.origin.copy(point);cast.ray.origin.y+=4
      const [hit]=cast.intersectObjects(surface,false)
      assert.ok(hit,`${id} station ${stations} sample ${serial} has no ground`)
      prior=Math.max(prior,point.y-.6495-hit.point.y)
      worst=Math.max(worst,bottom-hit.point.y)
      checked++
    }
  }
  console.log({id,quality,wet,stations,checked,extended:foundations?.count??0,prior,worst})
  assert.equal(bases.size,0)
  assert.ok(worst<.001)
  scene.userData.dispose?.()
}
if(!sites.length)assert.ok(extensions>0)
