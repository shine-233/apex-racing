import assert from 'node:assert/strict'
import * as T from 'three'
import {groundProjection,underbody} from './underbody.js'

function specimen(height,car={width:2,length:4},rival=false){
  const root=new T.Group(),body=new T.Group()
  const plate=new T.Mesh(new T.BoxGeometry(1.3,.16,1.42),new T.MeshBasicMaterial())
  plate.position.set(.2,height+.08,-.9)
  body.add(plate);root.add(body)
  underbody(root,body,car,rival)
  const shade=root.getObjectByName('underbody-occlusion')
  const {data,width,height:rows}=shade.material.map.image
  const sample=(east,south)=>data[Math.floor((.5-south/shade.geometry.parameters.height)*rows)*width+Math.floor((.5+east/shade.geometry.parameters.width)*width)]
  assert.ok(data.every((value,index)=>index%width>0&&index%width<width-1&&index>=width&&index<data.length-width||value===0))
  return {data,sample,shade,body}
}
const car={width:2,length:4},low=specimen(.09,car),raised=specimen(.58)
assert.ok(low.sample(.2,-.9)>180)
assert.ok(low.sample(.2,-.9)>raised.sample(.2,-.9)*1.5)
assert.ok(low.sample(.2,.9)<10)
assert.ok(low.sample(.72,-.9)>low.sample(-.72,-.9)*2)
const repeat=specimen(.09,car)
assert.equal(low.data,repeat.data)
assert.notEqual(low.shade.material,repeat.shade.material)
for(const rivalFirst of [false,true]){
  const model={width:2,length:4}
  const a=specimen(rivalFirst?.58:.09,model,rivalFirst)
  const b=specimen(rivalFirst?.09:.58,model,!rivalFirst)
  assert.equal(a.sample(.2,-.9),rivalFirst?raised.sample(.2,-.9):low.sample(.2,-.9))
  assert.equal(b.sample(.2,-.9),rivalFirst?low.sample(.2,-.9):raised.sample(.2,-.9))
  assert.notEqual(a.data,b.data)
  assert.equal(specimen(rivalFirst?.58:.09,model,rivalFirst).data,a.data)
}
const formula={width:2,length:5.5,type:'F',id:1,base:3.6}
const rival=specimen(.58,formula,true),player=specimen(.58,formula)
assert.ok(player.sample(0,.7)>rival.sample(0,.7)+50,'plank should occlude the road')
assert.equal(player.body.children.filter(node=>node.name==='formula-skid-plank').length,1)
assert.ok(!rival.body.getObjectByName('formula-skid-plank'))
const nextPlayer=specimen(.58,formula)
assert.ok(nextPlayer.body.getObjectByName('formula-skid-plank'))
assert.equal(nextPlayer.data,player.data)
{
  // Grouped, instanced parts must use only the visible draw range, in rig space.
  const root=new T.Group(),body=new T.Group(),parent=new T.Group()
  parent.position.set(474,26,-132);parent.rotation.y=.37
  parent.add(root);root.add(body);root.rotation.z=-.17
  const geometry=new T.PlaneGeometry(.62,.68).rotateX(-Math.PI/2)
  const opaque=new T.MeshBasicMaterial(),hidden=new T.MeshBasicMaterial(),glass=new T.MeshBasicMaterial({transparent:true})
  hidden.visible=false
  geometry.clearGroups();geometry.addGroup(0,6,1)
  const plates=new T.InstancedMesh(geometry,[glass,opaque],3)
  plates.count=2
  for(const [i,x] of [-.66,.66,0].entries())plates.setMatrixAt(i,new T.Matrix4().makeTranslation(x,.04,-.8))
  body.add(plates)
  for(const [i,material] of [glass,hidden,opaque,opaque,opaque].entries()){
    const panel=new T.Mesh(geometry.clone(),[opaque,material])
    if(i===2)panel.geometry.setDrawRange(0,0)
    if(i===3)panel.geometry.clearGroups()
    if(i===4)panel.geometry.setDrawRange(0,2)
    panel.position.set(i<3?(i-1)*.66:(i-3.5)*.66,.04,i<3?.8:1.6);body.add(panel)
  }
  underbody(root,body,{width:2,length:4})
  const {width,height,data}=root.getObjectByName('underbody-occlusion').material.map.image
  const sample=(x,z)=>data[Math.floor((.5-z/5.6)*height)*width+Math.floor((.5+x/3.6)*width)]
  for(const x of [-.66,.66])assert.ok(sample(x,-.8)>180)
  assert.ok(sample(0,-.8)<20,'inactive instances should be ignored')
  for(const x of [-.66,0,.66])assert.ok(sample(x,.8)<10,'do not project a hidden, transparent or clipped panel')
  for(const x of [-.33,.33])assert.ok(sample(x,1.6)<10,'no groups or incomplete triangles should not cast shadows')
}
{
  function stack(parts){
    const root=new T.Group(),body=new T.Group()
    root.add(body)
    for(const [low,high] of parts){
      const panel=new T.Mesh(new T.BoxGeometry(.64,high-low,2.4),new T.MeshBasicMaterial())
      panel.position.set(.53,(low+high)*.5,0);body.add(panel)
    }
    underbody(root,body,{width:2,length:4})
    return root.getObjectByName('underbody-occlusion').material.map.image.data
  }
  const layers=[[.04,.05],[.4,.41],[.79,.8]],solid=stack([[.04,.8]])
  const separated=stack(layers)
  assert.deepEqual(stack([...layers].reverse()),separated,'layer order must be independent of traversal order')
  assert.deepEqual(stack([...layers,[.045,.795]]),solid,'a bridge must close all intersecting gaps')
  assert.deepEqual(stack([layers[0],layers[2],layers[1],[.403,.422],[.42,.796]]),stack([layers[0],[.4,.8]]))
  assert.ok(solid[80*80+39]-separated[80*80+39]>10,'side rays pass through the space under a wing')
}
// Both faces of a thin panel may lie between two coarse distance samples.
// Compare the centre of a wide panel with analytic ray/plane intersections.
{
  const root=new T.Group(),body=new T.Group(),height=.517
  const sheet=new T.Mesh(new T.BoxGeometry(3.6,.001,3.6),new T.MeshBasicMaterial())
  sheet.position.y=height+.0005
  body.add(sheet);root.add(body)
  underbody(root,body,{width:3.6,length:3.6})
  const {width,height:rows,data}=root.getObjectByName('underbody-occlusion').material.map.image
  let expected=0
  for(let i=0;i<48;i++){
    const distance=height/Math.sqrt((i+.5)/48)
    if(distance<=1.6)expected+=255/(1+2.6*distance*distance)/48
  }
  assert.ok(Math.abs(data[rows/2*width+width/2]-expected)<1,'first hit on a one millimetre panel')
}
{
  // Reversing the triangle winding or tessellating a flat sheet must not
  // introduce diagonal cracks. Exercise both signs of each clipped axis.
  function panels(divisions,reverse){
    const rig=new T.Group(),body=new T.Group()
    rig.add(body)
    for(const x of [-1.15,1.15])for(const z of [-2.1,2.1]){
      const g=new T.PlaneGeometry(.68,.68,divisions,divisions).rotateX(-Math.PI/2)
      if(reverse){
        const ids=g.index.array
        for(let i=0;i<ids.length;i+=3){const first=ids[i];ids[i]=ids[i+2];ids[i+2]=first}
      }
      const part=new T.Mesh(g,new T.MeshBasicMaterial())
      part.position.set(x,.06,z);body.add(part)
    }
    underbody(rig,body,{width:2,length:4})
    return rig.getObjectByName('underbody-occlusion').material.map.image.data
  }
  const a=panels(1,false),b=panels(12,true)
  assert.deepEqual(a,b)
  for(const x of [14,65])for(const z of [20,139])assert.ok(a[z*80+x]>190)
  assert.equal(a[80*80+40],0,'far corner shadows must not wrap into the centre')
}
const shader={fragmentShader:T.ShaderLib.basic.fragmentShader,vertexShader:T.ShaderLib.basic.vertexShader,uniforms:{}}
low.shade.material.onBeforeCompile(shader)
low.body.rotation.set(.05,0,-.025);low.body.position.y=.08
low.shade.onBeforeRender()
const lift=shader.uniforms.contactLift.value
assert.ok(lift.x<0&&lift.y>0&&lift.z===.08)
console.log({lower:low.sample(.2,-.9),raised:raised.sample(.2,-.9),empty:low.sample(.2,.9),bytes:low.data.byteLength})

const root=low.shade.parent
const patch=new T.Mesh(new T.PlaneGeometry(.62,.67,6,6),new T.MeshBasicMaterial())
patch.name='wheel-contact'
patch.rotation.set(-Math.PI/2,0,-.36)
patch.position.set(.81,.018,-1.24)
patch.scale.set(1.06,1.21,1)
root.add(patch)
root.position.set(18,3.008,-32)
root.rotation.set(.063,-.31,-.042,'YXZ')
const sampleHeight=(east,south)=>3-.06*(east-18)-.085*(south+32)
const projection=groundProjection(root,(index,east,south,fallback,normal)=>{
  assert.equal(index,9)
  normal.set(-.06,-.085)
  return sampleHeight(east,south)+.009
})
projection.project(9)
root.updateMatrixWorld(true)
let error=0,vertices=0
for(const mesh of [low.shade,patch]){
  const position=mesh.geometry.attributes.position
  for(let index=0;index<position.count;index++){
    const world=new T.Vector3().fromBufferAttribute(position,index).applyMatrix4(mesh.matrixWorld)
    const gap=world.y-sampleHeight(world.x,world.z)
    error=Math.max(error,Math.abs(gap-(mesh===patch?.015:.013)))
    vertices++
  }
}
assert.ok(error<=.00011)
const version=low.shade.geometry.attributes.position.version
projection.project(9)
assert.equal(low.shade.geometry.attributes.position.version,version)
// Applying a parent placement must preserve the road clearance in world space.
const grid=new T.Group()
grid.position.set(.9,.032,-.31)
grid.add(root)
projection.project(9)
grid.updateMatrixWorld(true)
for(const mesh of [low.shade,patch]){
  const position=mesh.geometry.attributes.position
  for(let index=0;index<position.count;index++){
    const world=new T.Vector3().fromBufferAttribute(position,index).applyMatrix4(mesh.matrixWorld)
    const gap=world.y-sampleHeight(world.x,world.z)
    assert.ok(Math.abs(gap-(mesh===patch?.015:.013))<=.00011)
  }
}
projection.restore()
for(const mesh of [low.shade,patch]){
  const position=mesh.geometry.attributes.position
  for(let index=0;index<position.count;index++)assert.equal(position.getZ(index),0)
}
console.log({vertices,error})

{
  let calls=0
  const fixed=groundProjection(root,(index,x,z)=>{calls++;return sampleHeight(x,z)+.009},true)
  fixed.project(9)
  const baseline=calls
  calls=0
  for(let frame=0;frame<120;frame++)fixed.project(9)
  assert.equal(calls,0,'a parked car reuses the projected vertices')
  patch.rotation.z+=.1;fixed.project(9)
  assert.ok(calls>0&&calls<=patch.geometry.attributes.position.count*2,'steering invalidates only its wheel')
  console.log({initial:baseline,stationaryFrames:120,stationaryCalls:0,steeringCalls:calls})
  grid.position.x+=.7;calls=0;fixed.project(9)
  assert.ok(calls>=vertices,'parent transform changed')
  calls=0;fixed.project(10)
  assert.ok(calls>=vertices,'overlapping track deck changed')
  calls=0;fixed.restore();fixed.project(10)
  assert.ok(calls>=vertices,'restore invalidated the fixed deck')
  calls=0;patch.geometry.attributes.position.needsUpdate=true;fixed.project(10)
  assert.ok(calls>0&&calls<=patch.geometry.attributes.position.count*2,'external edit invalidated the wheel')
}

{
  // A banked contact patch begins on the rising face of a kerb and shifts
  // across its crown during projection. The outer face slopes back down.
  const chassis=new T.Group(),patch=new T.Mesh(new T.PlaneGeometry(.1,.2,2,2),new T.MeshBasicMaterial())
  patch.name='wheel-contact';patch.rotation.x=-Math.PI/2
  chassis.rotation.z=-.2;chassis.position.set(-.006,.01,0);chassis.add(patch)
  const kerb=x=>.084-Math.abs(x)*.35
  let calls=0
  const contact=groundProjection(chassis,(index,x,z,fallback,gradient)=>{
    calls++
    gradient.set(x<0?.35:-.35,0)
    return kerb(x)
  })
  const positions=patch.geometry.attributes.position
  contact.project(0)
  chassis.updateMatrixWorld(true)
  const center=new T.Vector3().fromBufferAttribute(positions,4).applyMatrix4(patch.matrixWorld)
  assert.ok(center.x>0,'projection must cross the kerb crown')
  assert.ok(Math.abs(center.y-kerb(center.x)-.006)<.00001,'use the face under the projected vertex')
  assert.ok(calls<=2*positions.count,'bound refinement cost')
  calls=0;chassis.rotation.z=0;contact.project(0)
  assert.equal(calls,positions.count,'level chassis only needs a single sample per vertex')
}
