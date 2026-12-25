import assert from 'node:assert/strict'
import {ShaderLib} from 'three'
import {tracks} from '../catalog.js'
import {woodland} from '../woodland.js'

// Record each painted strip in the atlas viewport. The affine transform maps
// the bottom and top midpoints to the two surviving ends of a branch.
const strips=[],noop=()=>{},gradient=()=>({addColorStop:noop})
function canvas(){
  let x,y,tipX,tipY
  const sheet={getContext:()=>ctx}
  const ctx=new Proxy({canvas:sheet,createLinearGradient:gradient,createRadialGradient:gradient,
    translate(u,v){x=u;y=v},
    transform(a,b,c,d){tipX=x-c;tipY=y-d},
    drawImage(image,left,top,width,height,u,v,w,h){
      if(image.width!==768)return
      assert.equal(width,height)
      assert.deepEqual([u,v,w,h],[-1,-1,2,1])
      strips.push([x,y,tipX,tipY])
    }
  },{get:(t,k)=>t[k]??noop})
  return sheet
}
globalThis.document={createElement:canvas}
const track=tracks.find(t=>t.id==='DE2'),trees=[]
const grove=woodland(track,track.width+5.52,g=>trees.push(g),()=>true)
const row={x:0,y:1,z:12,width:track.width,rx:1,rz:0,grade:0,bank:0}
for(let kind=0;kind<4;kind++)grove.plant(row,1,36,{kind,height:11,station:kind+1})
assert.equal(trees.length,4)
assert.equal(grove.lit.map,grove.flat.map)
assert.equal(grove.lit.alphaTest,.34)
assert.equal(grove.flat.alphaTest,.39)
const expected=[]
for(const model of trees){
  const mid=model.userData.near.userData.grove,indices=mid.index.array
  const {position:p,uv}=mid.attributes,{min,max}=model.boundingBox
  const sx=244/(max.x-min.x),sy=244/(max.y-min.y)
  for(let view=0;view<4;view++){
    const angle=view*Math.PI/4,c=Math.cos(angle),s=Math.sin(angle)
    function center(a,b){
      const x=(p.getX(a)+p.getX(b))/2,y=(p.getY(a)+p.getY(b))/2,z=(p.getZ(a)+p.getZ(b))/2
      return [128+(x*c-z*s)*sx,250-(y-min.y)*sy]
    }
    for(let i=0;i<indices.length;i+=6){
      const a=indices[i]
      if(uv.getX(a)<.25||uv.getY(a)<.5)continue
      expected.push([...center(a,indices[i+1]),...center(indices[i+2],indices[i+4])])
    }
  }
}
// Painter depth sorting changes order but must never double or lose a spray.
assert.ok(expected.length>1000)
assert.equal(strips.length,expected.length)
for(const strip of strips){
  const i=expected.findIndex(pair=>pair.every((x,k)=>Math.abs(x-strip[k])<.0001))
  assert.ok(i>=0,'projected strip has no matching branch in the middle mesh')
  expected.splice(i,1)
}

globalThis.self??=globalThis
globalThis.navigator??={userAgent:''}
const G=await import('three/webgpu'),tsl=await import('three/tsl')
const renderer=new G.WebGPURenderer({canvas:{width:640,height:360,style:{},addEventListener(){},removeEventListener(){}}})
renderer.hasFeature=()=>false
const camera=new G.PerspectiveCamera(),scene=new G.Scene()
for(const source of [grove.lit,grove.flat]){
  const detail=source===grove.lit,geometry=detail?trees[0].userData.near:trees[0]
  const shader={...(detail?ShaderLib.lambert:ShaderLib.basic),uniforms:{}}
  source.onBeforeCompile(shader)
  const cutoff=shader.fragmentShader.match(/float cutoff=([^;]+);/)?.[1]
  assert.ok(cutoff?.includes('footprint'))
  const material=source.createNativeMaterial({source,renderer,tsl})
  const mesh=new G.InstancedMesh(geometry,material,1001)
  mesh.setColorAt(0,new G.Color(1,1,1))
  const builder=renderer.backend.createNodeBuilder(mesh,renderer)
  builder.camera=camera;builder.scene=scene;builder.build()
  const shaderText=builder.fragmentShader
  assert.ok(shaderText.includes(cutoff))
  const main=shaderText.slice(shaderText.indexOf('@fragment'))
  assert.equal(main.match(/\btreeSample\s*\(/g)?.length,1,'RGB and alpha must reuse the same atlas sample')
  const vertex=builder.vertexShader.slice(builder.vertexShader.indexOf('@vertex'))
  const offsets=vertex.match(/positionLocal = [^;]*positionLocal[^;]*;/g)
  assert.equal(offsets?.length,1)
  assert.ok(vertex.indexOf('treeBillboard(')>=0&&vertex.indexOf('treeBillboard(')<vertex.indexOf(offsets[0]))
  material.dispose();mesh.dispose()
}
grove.dispose()
console.log({strips:strips.length,materials:2})
