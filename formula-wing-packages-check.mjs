import assert from 'node:assert/strict'
import * as T from 'three'
import {cars} from './catalog.js'
import {formulaCar} from './formula.js'

const near=(a,b)=>assert.ok(Math.abs(a-b)<2e-6,`expected ${b}, got ${a}`)
const vector=new T.Vector3(),ray=new T.Raycaster()
const make=(id,low)=>{
  const root=new T.Group()
  const material=()=>new T.MeshStandardMaterial({side:T.DoubleSide})
  formulaCar(root,cars[id],material(),material(),material(),material(),material(),low)
  root.updateMatrixWorld(true)
  return root
}

function checkCar(id,low,root){
  const parts=name=>root.children.filter(part=>part.name===name)
  const count=(name,n)=>assert.equal(parts(name).length,n,cars[id].name+' '+name)
  const w11=id===4,sf24=id===2
  count('rear-pylon-arch',w11?0:1)
  count('rear-centre-pillar',w11?0:1)
  count('sf24-pylon-winglet',sf24?2:0)
  count('sf24-pylon-cap',sf24?2:0)
  count('rb19-heel-winglet',id===1&&!low?2:0)
  count('w11-wing-pillar',w11?2:0)
  count('w11-hanging-vane',w11?6:0)
  count('w11-upwash-strake',w11&&!low?8:0)
  count('w11-footplate',w11&&!low?2:0)
  count('front-diveplane',w11||low?0:2)

  // Measure actual meshes at stations shared by both LODs.
  const leadingY=(mesh,at)=>{
    const {attributes:{position},userData:{gridColumns}}=mesh.geometry
    const row=(position.count/gridColumns-1)*at
    assert.ok(Number.isInteger(row))
    return position.getY(row*gridColumns)
  }
  const front=leadingY(parts('front-foil')[0],.875)
  if(w11)assert.ok(front>.135)
  else if(sf24)near(front,.075+.041*Math.sin(.75*Math.PI)+.019*.75)
  else assert.ok(front<.104)
  const main=parts('rear-foil')[0]
  const rise=leadingY(main,1)-leadingY(main,.5)
  near(rise,w11?.012:sf24?.076:.051)
  near(leadingY(main,0),leadingY(main,1))
  const plates=parts('rear-endplate')
  const covered=(y,z)=>{
    ray.set(vector.set(.45,y,z),new T.Vector3(1,0,0))
    return ray.intersectObjects(plates,false).length>0
  }
  if(w11){
    for(let i=0;i<4;i++){
      const z=2.714-.036*i
      assert.ok(covered(.949,z)&&!covered(.973,z),'saw cut must be open above the pivot')
    }
  }else{
    assert.equal(covered(.894,2.465),sf24,'RB19 has the recessed shoulder')
    assert.ok(covered(.894,2.54),'solid bearing area')
    // The centre support must start inside the arch and terminate in the
    // mainplane. Test actual intersections including coarse tessellation.
    for(const dir of [-1,1])for(const x of [-.006,.006])for(const station of [-1,0,1]){
      const z=dir<0?2.28+.04*station:2.34+.03*station
      const outer=dir<0?'rear-pylon-arch':'rear-foil'
      ray.set(vector.set(x,.6,z),new T.Vector3(0,dir,0))
      // The swept pillar can enter the ray above its origin. Its final
      // intersection is the end that must sit inside the receiving shell.
      const seat=ray.intersectObject(parts('rear-centre-pillar')[0],false).at(-1)
      const hits=ray.intersectObject(parts(outer)[0],false)
      assert.ok(seat&&hits.length>=2&&seat.distance>hits[0].distance&&seat.distance<hits.at(-1).distance,
        cars[id].name+' detached support at '+z)
    }
  }

  let triangles=0
  const hardware=/^(w11-|sf24-pylon-|rb19-heel-|rear-pylon-|rear-centre-)/
  const shared=new Set(root.children.filter(m=>m.isMesh&&!hardware.test(m.name)).map(m=>m.material))
  for(const piece of root.children.filter(m=>hardware.test(m.name))){
    assert.ok(shared.has(piece.material),'new material batch for '+piece.name)
    const {attributes:{position,normal},index}=piece.geometry
    triangles+=(index?.count??position.count)/3
    assert.ok(position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite))
    for(let i=0;i<position.count;i++){
      const {x,y,z}=vector.fromBufferAttribute(position,i).applyMatrix4(piece.matrixWorld)
      assert.ok(Math.abs(x)<=1&&Math.abs(z)<=cars[id].length/2&&y>.065&&y<.98)
      if(z<2.108||z>2.4)continue
      const slope=.052/.281
      const clearance=Math.hypot(x,(y-.418-(z-2.108)*slope)/Math.hypot(1,slope))-.071
      assert.ok(clearance>.003,piece.name+' touches the exhaust')
    }
  }
  assert.ok(triangles<=(low?300:1700),'wing detail triangle budget '+triangles)
  return {front,rise,triangles}
}

// Exercise the same renderer-independent assembly as bodyfit-check.cjs.
// Retain the previous DRS rig across each switch to catch shared state.
let previous
const values=new Map()
for(const low of [true,false])for(const id of [1,2,4]){
  const root=make(id,low),result=checkCar(id,low,root)
  if(low)values.set(id,result)
  else for(const key of ['front','rise'])near(result[key],values.get(id)[key])
  const rig=root.userData.formulaWing,flap=rig.hinge.getObjectByName('rear-flap')
  const geometry=flap.geometry
  near(rig.hinge.rotation.x,0)
  for(const trim of [1,.4,0,.8]){
    rig.update(trim)
    near(rig.hinge.rotation.x,trim*(id===4?.316:.309))
    assert.equal(flap.geometry,geometry)
    if(previous)near(previous.hinge.rotation.x,previous.angle)
  }
  previous={hinge:rig.hinge,angle:rig.hinge.rotation.x}
  console.log(cars[id].name,low?'low':'high',result)
}
