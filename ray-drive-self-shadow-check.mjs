import assert from 'node:assert/strict'
import {test} from 'node:test'
import {runInNewContext} from 'node:vm'
import {BoxGeometry,DirectionalLight,Group,Matrix4,Mesh,MeshStandardMaterial,PointLight,Scene,SpotLight} from 'three'
import {driveHierarchy} from './ray-drive-bvh.js'
import {driveEmitters} from './ray-drive-emitters.js'
import {driveLight} from './ray-drive-light.js'
import {driveLightWorker} from './ray-drive-light-worker.js'
import {playerShadow} from './ray-drive-self-shadow.js'

const floor={vertices:[-20,0,-20,20,0,-20,20,0,20,-20,0,-20,20,0,20,-20,0,20],tint:[1,1,1]}
const sun=[0,1,0,1,1,1,0],dark=[0,1,0,0,0,0,0],span=[.95,1.4,2.3]
function vehicle(t){
  const root=new Group(),body=new Group(),paint=new MeshStandardMaterial(),finish=[paint]
  const panel=new Mesh(new BoxGeometry(1.8,1,4),paint)
  panel.position.y=.8;body.add(panel);root.add(body)
  const rig={root,body,finish},car={width:1.9,height:1.4,length:4.6,base:2.6}
  t.after(()=>{panel.geometry.dispose();paint.dispose()})
  function capture(){root.updateMatrixWorld(true);return playerShadow(rig,car)?.parts}
  return {root,body,paint,rig,car,panel,capture}
}
function worker(){
  let result
  const host={postMessage(data){result=data}}
  runInNewContext('('+driveLightWorker.toString()+')('+driveHierarchy.toString()+',self)',{self:host})
  return (player,extra={})=>{
    const data={cars:[],road:[floor],light:sun,span,samples:64,reset:true,player,...extra}
    host.onmessage({data:structuredClone(data)})
    return result
  }
}

test('Body shadows block sun without intercepting primary rays, adding samples or darkening unoccluded sky',t=>{
  const {capture,body,root,panel}=vehicle(t),run=worker(),down=4*9
  const clear=run(),shadow=run(capture())
  assert.equal(clear.playerBlocked,0)
  assert.ok(shadow.playerBlocked>0)
  assert.equal(shadow.playerBlocked,shadow.shadows)
  for(const field of ['rays','triangles','contacts','wheelContacts'])assert.equal(shadow[field],clear[field])
  assert.equal(shadow.contacts,0)
  for(let i=3;i<72;i+=4)assert.equal(shadow.output[i],clear.output[i])
  assert.ok(shadow.output[down]<clear.output[down]*.1)
  assert.ok(shadow.output.every(Number.isFinite))
  const indirect={indirect:true,light:[0,1,0,0,0,0,.4]}
  assert.deepEqual(run(capture(),indirect).output,run(undefined,indirect).output)
  root.position.set(1250,35,-2170);root.rotation.set(.23,1.84,-.2)
  assert.deepEqual(run(capture()).output,shadow.output)
  body.rotation.y=Math.PI/2;body.position.x=5
  assert.ok(run(capture()).output[down]>.95)
  body.rotation.y=0;body.position.x=0
  panel.geometry.translate(5,0,0)
  assert.ok(run(capture()).output[down]>.95)
  panel.visible=false
  assert.equal(capture(),undefined)
})

test('Finite segments stop at nearby lamps and keep the player beams independent of the body proxy',t=>{
  const {capture}=vehicle(t),run=worker(),player=capture()
  const fixture={key:'fixed',position:[0,3,0],rgb:[1,1,1],range:12}
  function sample(lamp,shadow=player,road=[floor]){return run(shadow,{road,emitters:[lamp],light:dark})}
  const blocked=sample(fixture),visible=sample(fixture,null)
  assert.equal(blocked.emitterRays,visible.emitterRays)
  assert.equal(blocked.playerBlocked,blocked.emitterBlocked)
  assert.ok(blocked.playerBlocked>0&&blocked.output[36]<visible.output[36])
  const low=sample({...fixture,position:[0,.18,0]})
  assert.ok(low.emitterRays>0);assert.equal(low.playerBlocked,0)
  const own={...fixture,playerMounted:true}
  assert.deepEqual(sample(own).output,visible.output)
  const roof={...floor,vertices:floor.vertices.map((v,i)=>i%3===1?2:v)}
  assert.ok(sample(own,player,[floor,roof]).emitterBlocked>0)
  const scene=new Scene()
  for(const name of ['race-dipped-0','race-stop-glow-0','race-rival-dipped-0','race-fixed-practical-0']){
    const lamp=name.includes('fixed')?new PointLight(0xffffff,3,15):new SpotLight(0xffffff,3,15)
    lamp.name=name;lamp.position.set(0,3,0);scene.add(lamp)
    if(lamp.target)scene.add(lamp.target)
    t.after(()=>lamp.dispose())
  }
  const lights=driveEmitters(scene,{settings:{}},new Matrix4(),[],false)
  assert.deepEqual(lights.map(l=>!!l.playerMounted),[true,true,false,false])
})

test('Moving blade and steered wheel shadow the ground separately and disappear on detachment',t=>{
  const {body,root,capture,paint,car}=vehicle(t),run=worker()
  const pivot=new Group(),axle=new Group(),hinge=new Group()
  const wheel=new Mesh(new BoxGeometry(.32,.72,.72),paint)
  const blade=new Mesh(new BoxGeometry(1.6,.04,.42),paint)
  pivot.add(axle);axle.add(wheel);root.add(pivot);pivot.position.set(1.25,.36,-1.5)
  hinge.add(blade);body.add(hinge);body.userData.formulaWing={hinge};hinge.position.set(0,1.35,2.24)
  car.type='F'
  t.after(()=>{wheel.geometry.dispose();blade.geometry.dispose()})
  const base=capture()
  assert.equal(base.length,3)
  axle.rotation.x=1.2
  assert.deepEqual(capture(),base)
  pivot.rotation.y=.45;hinge.rotation.x=.32
  const rotated=capture()
  assert.deepEqual(rotated[0],base[0]);assert.notDeepEqual(rotated[1],base[1]);assert.notDeepEqual(rotated[2],base[2])
  const all=run(rotated,{samples:512})
  hinge.visible=false
  const noBlade=run(capture(),{samples:512})
  axle.removeFromParent()
  const shell=capture()
  assert.equal(shell.length,1)
  const noWheel=run(shell,{samples:512})
  assert.ok(all.playerBlocked>noBlade.playerBlocked&&noBlade.playerBlocked>noWheel.playerBlocked)
  assert.equal(all.rays,noWheel.rays)
})

test('The live GI job sends only player planes and invalidates history on loss of the shell',async t=>{
  const {root,rig,panel,car}=vehicle(t),scene=new Scene(),jobs=[]
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'Worker')
  globalThis.Worker=class{
    constructor(){this.host={postMessage:data=>this.onmessage({data})};driveLightWorker(driveHierarchy,this.host)}
    postMessage(data,transfer){const copy=structuredClone(data,{transfer});jobs.push(copy);this.host.onmessage({data:copy})}
    terminate(){}
  }
  scene.add(root);scene.userData.sun=new DirectionalLight(0xffffff,Math.PI)
  const field=driveLight(rig,[])
  t.after(()=>{
    field.release()
    if(descriptor)Object.defineProperty(globalThis,'Worker',descriptor)
    else delete globalThis.Worker
  })
  const sim={car,clock:1,started:true,progress:50,settings:{quality:2},
    path:{count:100,step:1,track:{id:'IT',width:5,length:100},get:i=>({x:0,y:0,z:50-i,rx:1,rz:0,bank:0,width:5})}}
  async function advance(){
    field.update(scene,sim,false,0,false)
    await Promise.resolve()
    sim.clock+=.01;field.update(scene,sim,false,0,false);sim.clock+=.07
    return field.status()
  }
  assert.ok((await advance()).playerBlocked>0)
  assert.equal(jobs[0].cars.length,0)
  assert.equal(jobs[0].player.length,1)
  assert.equal(jobs[0].player[0].length,13*5)
  assert.ok(panel.geometry.attributes.position.array.byteLength>0)
  assert.equal((await advance()).frame,2)
  panel.visible=false
  const hidden=await advance()
  assert.equal(jobs[2].player,undefined)
  assert.equal(jobs[2].reset,true)
  assert.equal(hidden.playerBlocked,0);assert.equal(hidden.frame,1)
})
