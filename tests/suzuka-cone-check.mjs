import assert from 'node:assert/strict'
import {Matrix4,Raycaster,Vector3} from 'three'
import {cars,route,tracks} from '../catalog.js'

const noop=()=>{},gradient=()=>({addColorStop:noop})
const blank=(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)})
const context=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,createImageData:blank,measureText:()=>({width:21}),
  getImageData:(east,south,width,height)=>blank(width,height)}, {get:(target,key)=>target[key]??noop})
globalThis.document={createElement:()=>({getContext:()=>context})}
const {racetrack}=await import('../world.js')
const path=route(tracks.find(track=>track.id==='JP'))
const anchors=[[2520,-1,.53],[2558,-1,.46],[2586,1,3.81],[2590,1,3.21],[2594,1,2.63],[2598,1,2.26]]
const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,.5)
for(const quality of [.8,2])for(const wet of [false,true]){
  const settings={wet,quality,race:false},scene=racetrack(path,settings)
  scene.updateMatrixWorld(true)
  const surface=scene.children.filter(mesh=>mesh.isMesh&&!mesh.isInstancedMesh&&mesh.visible&&!mesh.material.transparent)
  function instances(name){
    const result=[]
    for(const mesh of scene.children)if(mesh.name===name)for(let slot=0;slot<mesh.count;slot++){
      const pose=()=>{const base=new Matrix4();mesh.getMatrixAt(slot,base);return base}
      result.push({pose,rest:pose()})
    }
    assert.equal(result.length,6)
    return result
  }
  const pads=instances('suzuka-cone-base'),cones=instances('suzuka-cone')
  const gravel=scene.children.filter(mesh=>mesh.name==='runoff-gravel')
  const matrix=new Matrix4(),stone=new Vector3(),bridge=path.get(Math.round(2530/path.step))
  let gravelSamples=0,bridgeStones=0
  for(const mesh of gravel){
    assert.equal(mesh.visible,false)
    for(let slot=0;slot<mesh.count;slot+=11){
      mesh.getMatrixAt(slot,matrix)
      stone.setFromMatrixPosition(matrix)
      if(stone.distanceTo(bridge)>48)continue
      ray.ray.origin.copy(stone).y+=.25
      const hit=ray.intersectObjects(surface,false)[0]
      assert.ok(hit&&Math.abs(hit.distance-.251)<.003)
      bridgeStones++
    }
    gravelSamples+=mesh.count
  }
  assert.ok(bridgeStones>4)
  let clearance=0,impacts=0
  for(const [station,side,offset] of anchors){
    const index=Math.round(station/path.step),road=path.get(index)
    const across=side*(road.width+offset),east=road.x+road.rx*across,south=road.z+road.rz*across
    const find=({rest})=>Math.hypot(rest.elements[12]-east,rest.elements[14]-south)<.05
    const pad=pads.find(find),cone=cones.find(find)
    assert.ok(pad&&cone)
    const pivot=new Vector3(0,.082,0).applyMatrix4(pad.rest)
    assert.ok(pivot.distanceTo(new Vector3().setFromMatrixPosition(cone.rest))<.0002)
    for(const lateral of [-.2045,.2045])for(const along of [-.205,.205]){
      ray.ray.origin.set(lateral,0,along).applyMatrix4(pad.rest)
      ray.ray.origin.y+=.25
      const hit=ray.intersectObjects(surface,false)[0]
      assert.ok(hit)
      clearance=Math.max(clearance,Math.abs(hit.distance-.25))
    }
    for(const speed of [-27,42]){
      const sim={car:cars[15],path,index,road,progress:station,settings,x:east,y:pivot.y+9.8,z:south,side:across,speed,lat:0,yaw:road.yaw,clock:0}
      scene.userData.resetTrackSignal(sim);scene.userData.update(sim)
      sim.clock=.03;scene.userData.update(sim)
      assert.ok(cone.pose().equals(cone.rest))
      sim.y=pivot.y;sim.clock=.06;scene.userData.update(sim)
      assert.ok(!cone.pose().equals(cone.rest))
      assert.ok(pad.pose().equals(pad.rest))
      const tip=new Vector3(0,.68,0).applyMatrix4(cone.pose()).applyMatrix4(pad.rest.clone().invert())
      assert.equal(Math.sign(tip.z),-Math.sign(speed))
      sim.side=0;sim.x=road.x;sim.z=road.z
      for(let tick=0;tick<90;tick++){sim.clock+=.03;scene.userData.update(sim)}
      assert.ok(cone.pose().equals(cone.rest))
      assert.ok(pad.pose().equals(pad.rest))
      impacts++
    }
  }
  console.log({quality,wet,clearance,impacts,gravelSamples,bridgeStones})
  assert.ok(clearance<.005)
  scene.userData.dispose?.()
}
