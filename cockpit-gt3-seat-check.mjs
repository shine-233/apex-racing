import assert from 'node:assert/strict'
import {Box3,Mesh,MeshBasicMaterial,Raycaster,Vector3} from 'three'
import {gt3BucketSeat} from './cockpit-gt3-seat.js'

for(const rs of [true,false]){
  const material=new MeshBasicMaterial(),seat=gt3BucketSeat({rs,carbon:material,lining:material,strap:material,hardware:material})
  seat.updateMatrixWorld(true)
  const bounds=new Box3().setFromObject(seat)
  assert.ok(bounds.min.x<-.2&&bounds.max.x>.2)
  assert.ok(bounds.min.y<-.43&&bounds.max.y>.19)
  assert.ok(bounds.min.z<-.18&&bounds.max.z>.26)
  assert.equal(seat.getObjectByName('gt3-harness-buckle')?.children.length,3)
  const buckle=seat.getObjectByName('gt3-harness-buckle')
  const target=buckle.children[1].getWorldPosition(new Vector3()),ray=new Raycaster()
  for(const z of [-.06,0,.12])for(const y of [-.04,.09]){
    const eye=new Vector3(0,y,z)
    ray.set(eye,target.clone().sub(eye).normalize())
    const hit=ray.intersectObject(seat,true)[0]
    assert.ok(hit&&hit.object.parent===buckle&&hit.point.y<-.18)
    for(const x of [-.5,0,.5]){
      ray.set(eye,new Vector3(x,-.14,-.9).normalize())
      assert.equal(ray.intersectObject(seat,true).length,0)
    }
  }
  seat.traverse(node=>{if(node.isMesh)node.geometry.dispose()})
  material.dispose()
}
