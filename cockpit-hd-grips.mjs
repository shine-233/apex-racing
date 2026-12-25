// node interior-check.cjs --resources --race-grips=<directory containing raw racing GLBs>
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Matrix4,PerspectiveCamera,Raycaster,Scene,Vector3} from 'three'
import {supported} from './bpycar_grips.mjs'
import {inspectGlb} from './hd-contract.cjs'

function depthBound(group,wheel,minimum){
  let depth=minimum?Infinity:-Infinity
  const inverse=wheel.matrixWorld.clone().invert(),transform=new Matrix4(),point=new Vector3()
  group.traverse(mesh=>{
    if(!mesh.isMesh)return
    transform.multiplyMatrices(inverse,mesh.matrixWorld)
    const positions=mesh.geometry.attributes.position
    for(let i=0;i<positions.count;i++){
      const {z}=point.fromBufferAttribute(positions,i).applyMatrix4(transform)
      depth=minimum?Math.min(depth,z):Math.max(depth,z)
    }
  })
  return depth
}

export async function checkRaceGrips(dir,{cars,path,Drive,cockpit,buildVehicle,dispose,renderer}){
  const counter={cars:0,poses:0,pulls:0,rays:0,existingOcclusion:0,additionalOcclusion:0,readoutActive:0,paddleGapMM:Infinity}
  const loader=new GLTFLoader(),ray=new Raycaster(),target=new Vector3(),instance=new Matrix4()
  for(const id of supported){
    const car=cars[id],info={},bytes=await readFile(join(dir,'cockpit-'+id+'.glb'))
    inspectGlb(bytes,'cockpit:'+id,info)
    const {scene}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
    const model=buildVehicle(car,car.color),cabin=cockpit(car,model.body.userData.bonnet)
    const sim=new Drive(path,car,{assist:true,wet:false,damage:true,quality:2})
    sim.started=true
    const wheel=cabin.root.getObjectByName('steering-wheel'),cluster=cabin.root.getObjectByName('instrument-cluster')
    const panel=cluster.children.find(node=>node.material?.map?.image?.width>=600),pos=panel.geometry.attributes.position
    const bulbs=cabin.root.getObjectByName('shift-lights'),blades=wheel.children.filter(node=>node.userData.blade)
    assert.equal(blades.length,2);assert.equal(pos.count,4);assert.ok(bulbs.count>=15)
    const trim=scene.getObjectByName(info.wheelTrim),stock=[]
    trim.position.set(0,0,0);trim.quaternion.identity();trim.scale.setScalar(1);trim.updateMatrix()
    wheel.add(trim)
    const camera=new PerspectiveCamera(65,16/9,.01,4),view=camera.clone(),rear=new Scene()
    const eye=camera.position,point=new Vector3()
    function advance(seconds){
      sim.clock+=seconds
      camera.fov=cabin.fov(16/9,{lift:100*eye.y,reach:100*eye.z,tilt:0})
      camera.updateProjectionMatrix();camera.updateMatrixWorld(true)
      cabin.renderMirror(renderer,rear,view,model.root,sim.clock*1000,eye,camera,sim)
      cabin.update(sim);cabin.root.updateMatrixWorld(true)
      assert.deepEqual(trim.matrixWorld.elements,wheel.matrixWorld.elements,car.name+' detached trim')
      if(!seconds)return
      const gap=(depthBound(trim,wheel,true)-Math.max(...blades.map(blade=>depthBound(blade,wheel,false))))*wheel.scale.x*1000
      assert.ok(gap>0,car.name+' paddle overlap '+gap)
      counter.paddleGapMM=Math.min(counter.paddleGapMM,gap)
    }
    function stockParts(){
      stock.length=0
      trim.visible=false
      cabin.root.traverseVisible(node=>{
        if(!node.isMesh||node===bulbs||node===panel||node.material.transparent||!node.material.colorWrite)return
        if(node.isSkinnedMesh){node.skeleton.update();node.computeBoundingSphere()}
        stock.push(node)
      })
      trim.visible=true
    }
    let added=0
    function probe(location){
      counter.rays++
      target.sub(eye);ray.far=target.length()-.0001;ray.set(eye,target.normalize())
      const hit=ray.intersectObject(trim,true)[0]
      if(!hit)return
      if(ray.intersectObjects(stock,false).length)counter.existingOcclusion++
      else {
        const overlay=cabin.root.getObjectByName('steering-readout')
        if(overlay?.visible&&overlay.material.opacity>.9)counter.readoutActive++
        if(process.argv.includes('--verbose'))console.log(id,sim.steer,eye.y,eye.z,location,hit.object.material.name)
        added++
      }
    }
    advance(.1)
    for(const damaged of [false,true]){
      let shaken=false
      if(damaged){
        sim.impact=1
        sim.damage={front:.85,left:.7,right:.45,rear:0,total:.92,
          contact:{serial:1,speed:17,forward:.8,right:.5,clock:sim.clock}}
      }
      for(const steer of [0,-.17,.17,-.35,.35]){
        sim.steer=steer;advance(.06)
        if(cabin.root.position.length()>.001)shaken=true
        for(const [lift,reach] of [[0,0],[.09,-.06],[-.04,.12]]){
          eye.set(0,lift,reach);advance(0);stockParts();counter.poses++
          for(let i=0;i<13;i++)for(let j=0;j<7;j++){
            point.fromBufferAttribute(pos,0)
            point.x+=(pos.getX(1)-point.x)*(i+.5)/13
            point.y+=(pos.getY(2)-point.y)*(j+.5)/7
            target.copy(point).applyMatrix4(panel.matrixWorld);probe('lcd '+i+' '+j)
          }
          for(let i=0;i<bulbs.count;i++){
            bulbs.getMatrixAt(i,instance)
            target.setFromMatrixPosition(instance).applyMatrix4(bulbs.matrixWorld);probe('lamp '+i)
          }
        }
      }
      for(const direction of [-1,1]){
        const blade=blades.find(node=>Math.sign(node.position.x)===direction)
        sim.lastPaddle={direction};advance(.04);advance(.027);advance(.033)
        assert.equal(blade.rotation.x,.145);advance(.11);assert.equal(blade.rotation.x,0)
        counter.pulls++
      }
      if(damaged)assert.ok(shaken,car.name+' did not move after impact')
    }
    if(added)console.log({id,name:car.name,added})
    counter.additionalOcclusion+=added;counter.cars++
    cabin.dispose();dispose(cabin.root);dispose(model.root)
  }
  assert.equal(counter.additionalOcclusion,0,'HD grip obscured the LCD or shift lamps')
  return counter
}
