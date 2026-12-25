import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync,existsSync} from 'node:fs'
import {Group,Mesh,BufferGeometry,Float32BufferAttribute,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {match992Trim,offlineTrim,batchWheelTrim} from './pdk-trim.js'

function cabin(){
  const root=new Group(),wheel=new Group(),dynamic=new Group()
  root.add(wheel);wheel.add(dynamic)
  wheel.name='steering-wheel';wheel.scale.setScalar(.918);wheel.rotation.z=.73
  dynamic.name='drs-switch';dynamic.position.z=-.0016
  const parts={}
  for(const key of ['air','keys','leftDial','rightDial','seams','climate','crown','ignition'])parts[key]=offlineTrim(root,key)
  for(const key of ['leftRoller','rightRoller','guard'])parts[key]=offlineTrim(wheel,key)
  for(const name of ['drs-indicator','PCM','hazard','gaiter','neck']){
    const child=new Group();child.name=name
    ;(name==='drs-indicator'?dynamic:root).add(child)
  }
  return {root,wheel,parts,dynamic}
}

function mesh(parent,points,label){
  const data=new Float32BufferAttribute(points.flat().map(n=>n*.001),3)
  const object=new Mesh(new BufferGeometry().setAttribute('position',data))
  object.userData.Component=label
  parent.add(object)
  return object
}
function fixture(){
  const model=new Group(),trim=new Group(),consoleRoot=new Group()
  trim.name='RS992WheelTrim';model.add(trim,consoleRoot)
  consoleRoot.position.set(.386,-.159,-.545);consoleRoot.rotation.y=-.196
  mesh(consoleRoot,[[-111,-82,19],[-100,-82,12],[-122,-82,12]],'Media console')
  // Positions on either side of a missing dial defeat a coarse bounding-box test.
  mesh(consoleRoot,[[84,-92,22],[128,-70,8],[128,-92,22]],'Media console')
  mesh(trim,[[-129,3,22.8],[-134,0,16],[-124,0,16]],'Left switches')
  mesh(trim,[[-156,-56,24],[-124,-56,24],[-140,-37,25]],'DRS switch guard')
  return {model,trim}
}

test('A mixed export changes only the covered components, leaving live controls alone',()=>{
  const {root,parts,dynamic}=cabin(),{model,trim}=fixture()
  parts.leftRoller.visible=false
  const swap=match992Trim(root,model,trim,33)
  for(const show of [true,true,false,true,false]){
    swap(show)
    for(const [key,group] of Object.entries(parts)){
      assert.equal(group.visible,key!=='leftRoller' && (!show||!['guard','leftDial'].includes(key)),key)
    }
    assert.equal(dynamic.position.z,-.0016)
    assert.equal(dynamic.visible,true)
    for(const name of ['drs-indicator','PCM','hazard','gaiter','neck'])assert.equal(root.getObjectByName(name).visible,true)
  }
})

test('The DRS trim is RS-only and the 963 uses a different steering anchor',()=>{
  for(const [id,name] of [[60,'RS992WheelTrim'],[61,'RS992WheelTrim'],[7,'RS992WheelTrim'],[33,'P963WheelTrim']]){
    const {root,parts}=cabin(),{model,trim}=fixture()
    trim.name=name
    match992Trim(root,model,trim,id)(true)
    assert.equal(parts.guard.visible,true)
    assert.equal(parts.leftRoller.visible,id===7||name!=='RS992WheelTrim')
  }
})

const folder=new URL('./dist/hd/',import.meta.url)
const files=existsSync(folder)?readdirSync(folder):[]
for(const id of [33,60,61]){
  const stem=id===33?'gt3rs-cockpit':'cockpit-'+id
  const filename=files.find(file=>file.startsWith(stem+'.') && file.endsWith('.glb'))
  test('Blender merged GLB for '+id+' restores offline geometry after detach',{skip:!filename},async()=>{
    const bytes=readFileSync(new URL(filename,folder))
    const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
    const trim=scene.getObjectByName('RS992WheelTrim')
    trim.position.setScalar(0);trim.quaternion.identity();trim.scale.setScalar(1)
    const {root,wheel,parts}=cabin()
    for(const name of id===33?['MODE','PASM','PTV+','ESC TC']:['MODE'])parts['dial-'+name]=offlineTrim(wheel,'dial-'+name)
    const swap=match992Trim(root,scene,trim,id)
    wheel.add(trim);root.add(scene)
    swap(true)
    for(const [key,part] of Object.entries(parts))assert.equal(part.visible,key==='guard'&&id!==33,key)
    swap(false);trim.removeFromParent();scene.removeFromParent()
    for(const part of Object.values(parts))assert.ok(part.visible)
    assert.ok(trim.position.equals(new Vector3()))
    assert.equal(wheel.rotation.z,.73)
  })
}

test('Unused vertices, hidden groups and incomplete triangles leave offline pieces in place',()=>{
  for(const kind of ['indices','group','range','parent']){
    const {root,parts}=cabin(),{model,trim}=fixture()
    const roller=trim.children[0],{geometry}=roller
    if(kind==='indices')geometry.setIndex([1,2,1])
    if(kind==='range')geometry.setDrawRange(0,2)
    if(kind==='parent')trim.visible=false
    if(kind==='group'){
      geometry.addGroup(0,3,1)
      roller.material=[roller.material,roller.material.clone()]
      roller.material[1].visible=false
    }
    match992Trim(root,model,trim,33)(true)
    assert.ok(parts.leftRoller.visible,kind)
    assert.equal(parts.leftDial.visible,false,kind)
  }
})

test('A single mesh can supply several dashboard areas without repeated position reads',()=>{
  const {root,parts}=cabin(),{model,trim}=fixture()
  const dial=model.children[1].children[0],{geometry}=dial
  geometry.computeBoundingBox()
  geometry.setIndex([0,1,2,2,1,0])
  const pos=geometry.getAttribute('position'),get=pos.getX.bind(pos)
  let reads=0
  pos.getX=i=>{reads++;return get(i)}
  const swap=match992Trim(root,model,trim,33)
  swap(true)
  assert.equal(parts.leftDial.visible,false)
  assert.ok(reads>0 && reads<=pos.count)
  const initial=reads
  swap(false);swap(true);swap(false)
  assert.equal(reads,initial)
})

test('The standard MODE knob and the RS dial bank use different steering coordinates',()=>{
  for(const id of [33,60,61]){
    const {root,wheel}=cabin(),{model,trim}=fixture()
    const mode=offlineTrim(wheel,'dial-MODE'),pasm=offlineTrim(wheel,'dial-PASM')
    mesh(trim,[[99,-32,25.2],[99,-76,30.2],[99,-39,34.2]],'MODE')
    mesh(trim,[[-102,-33,28],[-102,-77,33],[-102,-40,37]],'PASM')
    const swap=match992Trim(root,model,trim,id)
    swap(true)
    assert.equal(mode.visible,id===33)
    assert.equal(pasm.visible,id!==33)
    swap(false)
    assert.ok(mode.visible && pasm.visible)
  }
})

test('Merged steering finishes keep the uncovered part through repeated GLB replacements',()=>{
  const wheel=new Group(),single=offlineTrim(wheel,'leftRoller'),other=offlineTrim(wheel,'rightRoller')
  const left=mesh(single,[[0,0,0],[1,0,0],[0,1,0]])
  const right=mesh(other,[[0,0,0],[1,0,0],[0,1,0]])
  right.material=left.material
  single.position.x=-.129;other.position.x=.129
  left.geometry.setIndex([0,1,2])
  batchWheelTrim(wheel)
  assert.equal(wheel.children.length,1)
  const batch=wheel.children[0],{geometry}=batch
  for(const side of [-1,1,-1]){
    const {model,trim}=fixture()
    trim.scale.x=-side
    const swap=match992Trim(wheel,model,trim,33)
    const version=geometry.index.version
    for(const show of [true,false,true,false]){
      swap(show)
      assert.equal(geometry.drawRange.count,show?3:Infinity)
      assert.equal(geometry.index.version,version)
      assert.equal(Math.sign(geometry.attributes.position.getX(geometry.index.getX(0))),-side)
      assert.equal(new Set(geometry.index.array).size,6)
    }
  }
  const {model,trim}=fixture()
  mesh(trim,[[129,3,22.8],[134,0,16],[124,0,16]])
  const swap=match992Trim(wheel,model,trim,33)
  swap(true);assert.equal(batch.visible,false)
  swap(false);assert.equal(batch.visible,true)
})
