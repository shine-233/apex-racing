import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {brakePackage,mergeWheel} from './rims.js'
import {turnedProfile,wheelBrake} from './wheelBrake.js'
import {frictionTrack} from './wheelSurface.js'

function assembly(id,front,side){
  const {spec,...brakes}=brakePackage(id,front)
  const {rotor}=brakes
  const pivot=new T.Group(),axle=new T.Group()
  pivot.add(axle)
  pivot.userData.brakeFit={rotor}
  const finish=()=>new T.MeshStandardMaterial({side:T.DoubleSide})
  const accent=finish(),black=finish(),silver=finish(),dark=finish(),steel=finish()
  accent.name='wheel-caliper'
  steel.name='wheel-brake'
  frictionTrack(steel,rotor,rotor*0.47,id,front)
  function profile(material,points,segments=96){
    const geometry=turnedProfile(points.map(([r,x])=>new T.Vector2(r,x)),segments)
    const mesh=new T.Mesh(geometry,material)
    mesh.rotation.z=-side*Math.PI/2
    axle.add(mesh)
  }
  const barrel=spec.inch[front?0:1]*0.0127-0.017
  wheelBrake({pivot,axle,side,front,face:0.125,barrel,steel,black,silver,dark,accent,profile,...brakes})
  mergeWheel(axle)
  pivot.updateMatrixWorld(true)
  const fixed=pivot.children.filter(node=>node.isMesh)
  assert.equal(fixed.length,4,'one fixed mesh per finish')
  for(const material of [black,silver,accent,dark]){
    const batch=fixed.filter(node=>node.material===material)
    assert.equal(batch.length,1)
    assert.ok(batch[0].geometry.index)
  }
  const {plane,pistons}=pivot.userData.brakeFit
  const ray=new T.Raycaster(),scale=rotor/0.205,direction=front?1:-1
  function surface(level,radius,material){
    ray.set(new T.Vector3(side*(plane+0.06),level*scale,direction*radius*scale),new T.Vector3(-side,0,0))
    const hit=ray.intersectObjects(fixed,false)[0]
    assert.ok(hit?.object.material===material,'unexpected visible surface at '+[id,front,side,level,radius])
    return 0.06-hit.distance
  }
  return {surface,pistons,accent,black,silver}
}

test('floating calipers expose the backing plate between two supported fingers',()=>{
  for(const [id,front] of [[39,true],[39,false],[37,false],[44,false],[49,false],[51,false],[52,false]]){
    for(const side of [-1,1]){
      const {surface,pistons,accent,black,silver}=assembly(id,front,side)
      assert.equal(pistons,1)
      const plate=id===49?0.0127:0.01145
      for(const sign of [-1,1]){
        assert.ok(Math.abs(surface(sign*0.011,0.156,black)-plate)<1e-6,'backing depth')
        assert.ok(Math.abs(surface(sign*0.04,0.16,accent)-0.0348)<1e-6,'finger face')
      }
      assert.ok(Math.abs(surface(0.002,0.193,accent)-0.0348)<1e-6,'continuous bridge')
      const spring=surface(0.00013,0.166,silver)-plate
      assert.ok(spring>0.0027&&spring<0.0035,'spring should bear against the plate')
    }
  }
})

test('compact opposed pistons retain the closed outer casting',()=>{
  for(const side of [-1,1]){
    const {surface,pistons,accent}=assembly(56,false,side)
    assert.equal(pistons,2)
    assert.ok(Math.abs(surface(0.011,0.156,accent)-0.0348)<1e-6)
  }
})
