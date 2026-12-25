import assert from 'node:assert/strict'
import {Color,Scene,Vector3} from 'three'
import {routeRelief,routeRegions} from '../landscape-routes.js'
import {cityRelief} from '../landscape-preview.js'
import {horizonGrid,reduceHorizon} from '../landscape-horizon-grid.js'
import {ridgeStreams} from '../landscape-bake.js'
import {rainRange,finishRaceHorizon} from '../race-horizon.js'
import {vegetationLight} from '../terrain-ecology.js'

const fog=new Color(0x9bb0c2)
const cursor=(grid,width,row,col)=>(row*width+col)*3
const angle=(grid,i)=>Math.atan2(grid.positions[i],-grid.positions[i+2])
const slope=(grid,i)=>grid.positions[i+1]/Math.hypot(grid.positions[i],grid.positions[i+2])
assert(Object.keys(routeRelief).length>=30)
for(const [key,[scale,encoded]] of Object.entries({...routeRelief,...cityRelief})){
  assert(scale>0&&scale<.5,key)
  assert(routeRegions[key],key)
  const full=horizonGrid(scale,encoded,false,fog)
  const low=horizonGrid(scale,encoded,true,fog)
  const width=full.positions.length/12
  assert.equal(low.positions.length*2,full.positions.length)
  assert.equal(low.indices.length*2,full.indices.length)
  for(const grid of [full,low]){
    assert(grid.positions.every(Number.isFinite))
    assert(grid.colors.every(value=>value>=0&&value<=1))
    assert(grid.indices.every(value=>value<grid.positions.length/3))
  }
  const kept=[]
  for(let i=0;i<width/2;i++){
    const direction=angle(low,cursor(low,width/2,1,i))
    const sector=Math.round(((direction+2*Math.PI)%(2*Math.PI))*width/(2*Math.PI)-.5)
    kept.push(sector)
    for(const row of [0,1,2,3]){
      assert(Math.abs(angle(low,cursor(low,width/2,row,i))-direction)<1e-6,key)
      assert(Math.abs(slope(low,cursor(low,width/2,row,i))-slope(full,cursor(full,width,row,sector)))<1e-7,key)
    }
  }
  for (let i=0;i<kept.length;i++)assert((kept[(i+1)%kept.length]-kept[i]+width)%width<=4,key)
}

const synthetic=reduceHorizon(32,(band,i)=>band===0&&i===0?1200:band===1&&i===9?-1600:band===2&&i===22?900:0)
assert.equal(synthetic.length,16)
for(const landmark of [0,9,22])assert(synthetic.includes(landmark),'Keep both peaks and a notch, including the angular seam')
assert.deepEqual(reduceHorizon(32,()=>0),Array.from({length:16},(_,i)=>2*i+1),'A flat horizon uses uniformly spaced sectors')
assert.deepEqual(reduceHorizon(384,()=>0),Array.from({length:192},(_,i)=>2*i+1),'Padded leaves never win a tie')

// Re-entry owns fresh GPU attributes and draw state, even when the underlying
// survey is reused. The closing sector must also feather cleanly into the fog.
const wetPath={track:{id:'AT',index:1},points:[new Vector3(-600,0,-450),new Vector3(640,30,570)]}
function enterWet(quality){
  const scene=new Scene()
  finishRaceHorizon(scene,wetPath,{wet:true,quality})
  return scene.getObjectByName('rain-mountain-profile')
}
assert.equal(enterWet(.8),undefined)
const firstWet=enterWet(1),wetGeometry=firstWet.geometry
const {position:wetPosition,color:wetColor}=wetGeometry.attributes
assert.ok(wetGeometry.index.count>0&&wetGeometry.index.count%18===0)
assert.ok(wetGeometry.index.array.every(i=>i<wetPosition.count))
for(let i=0;i<wetPosition.count;i+=4){
  assert.equal(wetColor.getW(i),0)
  assert.equal(wetColor.getW(i+3),0)
  assert.ok(wetColor.getW(i+2)>=wetColor.getW(i+1))
  assert.ok(wetPosition.getY(i+3)>=wetPosition.getY(i+2))
}
wetGeometry.setDrawRange(3,6)
wetGeometry.dispose();firstWet.material.dispose()
const secondWet=enterWet(2)
assert.notEqual(secondWet.geometry.attributes.position,wetPosition)
assert.equal(secondWet.geometry.attributes.position.array,wetPosition.array)
assert.equal(secondWet.geometry.drawRange.count,Infinity)
secondWet.geometry.dispose();secondWet.material.dispose()
const flatScene=new Scene()
rainRange(flatScene,wetPath,[null,null,1000,new Float32Array(288)])
assert.equal(flatScene.children.length,0)

// Four one-MiB entries fit exactly. Touch the oldest before adding another
// entry to distinguish a recency policy from insertion order.
const sample=(index,bake={})=>ridgeStreams({id:'sample',index:0},index,bake,()=>({
  positions:new Float32Array(131072),colors:new Float32Array(65536),indices:new Uint16Array(65536),offsets:new Float32Array(32768)
}))
const cached=[0,1,2,3].map(i=>sample(i))
assert.equal(sample(0),cached[0])
sample(4)
assert.equal(sample(0),cached[0])
assert.notEqual(sample(1),cached[1])
const sun=new Vector3(1,2,3),params={sun,fog,scale:.1}
const lit=sample(0,params)
assert.equal(sample(0,params),lit)
sun.negate()
assert.notEqual(sample(0,params),lit)

const aspect=routeRegions.PT[0]
const steady={groundAt:()=>40}
const sunny={groundAt:(x,z)=>40-(x*Math.sin(aspect)+z*Math.cos(aspect))*.5}
const sheltered={groundAt:(x,z)=>40+(x*Math.sin(aspect)+z*Math.cos(aspect))*.5}
const weathered=new Color(.35,.46,.25),bright=weathered.clone(),green=bright.clone()
const apply=terrain=>vegetationLight({id:'PT'},terrain)
assert.equal(apply(steady)(weathered,19,51,.1,false),1)
assert(apply(sunny)(bright,19,51,.1,false)<1)
assert(apply(sheltered)(green,19,51,.1,false)>1)
assert(bright.r>weathered.r&&green.r<weathered.r)
assert(apply(sunny)===apply(sunny))
