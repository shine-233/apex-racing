import assert from 'node:assert/strict'
import {Matrix4,Scene,Texture,Vector3,Triangle} from 'three'
import {route,tracks} from '../catalog.js'
import {pitShoulder,railInset,roadHeight,speedwayWall} from '../surface.js'
import {lagunaShoulder} from '../laguna.js'
import {raisedKerb} from '../tyres.js'
import {circuitDrainage} from '../monza-drainage.js'

const noop=()=>{},gradient=()=>({addColorStop:noop})
const blank=(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)})
globalThis.document={createElement:()=>{
  const context=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,createImageData:blank,measureText:()=>({width:21})},{get:(target,key)=>target[key]??noop})
  return {getContext:()=>context}
}}
const {trackside}=await import('../trackside.js')
const quality=process.argv.includes('--low')?.8:process.argv.includes('--medium')?1.35:2,wet=process.argv.includes('--wet')
const wanted=process.argv.slice(2).filter(value=>!value.startsWith('--'))
let total=0,pools=0
for(const id of wanted.length?wanted:['US5','US9','MC','US8','IT']){
  const path=route(tracks.find(track=>track.id===id)),scene=new Scene(),boards=Array.from({length:id==='US5'?5:id==='US9'?4:3},()=>new Texture())
  trackside(scene,path,{quality,wet},boards)
  const mesh=scene.getObjectByName('roadside-drain-grates')
  assert.ok(mesh,`${id} has no roadside drains`)
  if(id==='IT'||id==='NL'){
    const site=circuitDrainage(path)
    assert.ok(site&&mesh.count===1)
    assert.equal(mesh.userData.drainageSite,site)
  }
  const pose=new Matrix4(),center=new Vector3(),point=new Vector3(),weights=new Vector3(),sample=new Vector3()
  const oval=speedwayWall(id),width=oval?5.52:id==='US9'?lagunaShoulder:1.56
  function edge(row,side,margin){
    const across=side*(row.width+margin)
    const up=roadHeight(row,across,path.track.width+5.52)-(oval?(margin?.014:.007):.006)
    return new Vector3(row.x+row.rx*across,up,row.z+row.rz*across)
  }
  function triangles(row,next,side){
    const near=edge(row,side,0),far=edge(row,side,width),last=edge(next,side,0),outer=edge(next,side,width)
    return [[near,far,last],[far,last,outer]].map(vertices=>({
      heights:new Vector3(...vertices.map(vertex=>vertex.y)),flat:vertices.map(vertex=>vertex.clone().setY(0))
    }))
  }
  function clearance(position,faces){
    sample.copy(position).setY(0)
    for(const {heights,flat} of faces){
      if(Triangle.getBarycoord(sample,...flat,weights)&&Math.min(weights.x,weights.y,weights.z)>-1e-5)return position.y-heights.dot(weights)
    }
    throw Error(`${id} sample outside shoulder ${position.toArray()}`)
  }
  const sites=[]
  let minimum=Infinity,maximum=-Infinity
  for(let index=0;index<mesh.count;index++){
    mesh.getMatrixAt(index,pose)
    center.setFromMatrixPosition(pose)
    let nearest=0,distance=Infinity
    for(const [serial,row] of path.points.entries()){
      const next=path.get(serial+1)
      const gap=point.copy(row).lerp(next,.5).distanceToSquared(center)
      if(gap<distance){nearest=serial;distance=gap}
    }
    const row=path.get(nearest),next=path.get(nearest+1)
    const lateral=(center.x-row.x)*row.rx+(center.z-row.z)*row.rz
    const side=Math.sign(lateral)
    assert.ok(Math.abs(lateral)>row.width+.2&&Math.abs(lateral)<row.width+5.52-railInset(row,side))
    assert.equal(pitShoulder(path.track,nearest*path.step,side),false)
    if(id==='NL')assert.ok(Math.abs(lateral)>row.width+1.05+.151)
    else assert.equal(raisedKerb(path.track,row,(nearest+.5)*path.step,side),false)
    if(id==='MC')assert.ok((nearest+.5)*path.step<1564||(nearest+.5)*path.step>1828)
    const faces=triangles(row,next,side)
    sites.push({center:center.clone(),faces,cross:side*(row.bank+next.bank)*.5})
    for(const across of [-.151,0,.151])for(const end of [-.77,.77]){
      point.set(across,0,end).applyMatrix4(pose)
      const gap=clearance(point,faces)
      minimum=Math.min(minimum,gap);maximum=Math.max(maximum,gap)
      assert.ok(gap<.0002&&gap>-.01,`${id} ${nearest} grate offset ${gap}`)
    }
  }
  assert.equal(mesh.material.metalness,.62)
  assert.equal(mesh.material.roughness,wet?.27:.56)
  assert.ok(mesh.receiveShadow&&!mesh.castShadow&&mesh.material.vertexColors)
  const water=scene.getObjectByName('roadside-standing-water')
  if(!wet||quality<=.8)assert.equal(water,undefined)
  if(water){
    const {position,color,normal}=water.geometry.attributes
    assert.ok(water.material.roughness<mesh.material.roughness&&!water.material.depthWrite)
    assert.equal(color.itemSize,4)
    for(let slot=0;slot<position.count;slot++){
      point.fromBufferAttribute(position,slot)
      const site=sites.find(candidate=>candidate.center.distanceToSquared(point)<1.4)
      assert.ok(site&&site.cross>=0)
      assert.ok(Math.abs(clearance(point,site.faces)-.002)<.0002)
      if(color.getW(slot)>.05)assert.ok(normal.getY(slot)>.99)
      if(slot%3===2)assert.equal(color.getW(slot),0)
    }
    pools+=position.count/39
  }
  total+=mesh.count
  console.log({id,quality,wet,count:mesh.count,minimum,maximum,pools:(water?.geometry.attributes.position.count??0)/39})
  scene.userData.dispose?.()
}
assert.ok(total>0)
if(!wanted.length&&wet&&quality>.8)assert.ok(pools>0)
