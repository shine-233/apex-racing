import assert from 'node:assert/strict'
import {Bone,BufferGeometry,Float32BufferAttribute,Group,Mesh,Quaternion,Skeleton,SkinnedMesh,Uint16BufferAttribute,Vector3} from 'three'
import {prepareSleeveMorphs,sleeveElbowBlend,sleeveMorphWeights} from '../driver-sleeve-shape.js'

const joint=.302,radius=.061,z=joint-.038,seamOffset=.0011
const span=(mesh,a,b)=>mesh.getVertexPosition(a,new Vector3()).distanceTo(mesh.getVertexPosition(b,new Vector3()))
const sweep=[.29,.97,1.74,2.28,2.83]

for(const azimuth of [-2.41,-.77,0,Math.PI*.5,2.08]){
  const u=Math.cos(azimuth),v=Math.sin(azimuth)
  const around=[[u,v],[-u,-v],[-v,u],[v,-u],[u,v],[u,v]]
  const geo=new BufferGeometry(),pos=[],norm=[],weights=[],indices=[]
  for(const [i,[x,y]] of around.entries()){
    const at=i===5?.1:z,r=radius+(i===4?seamOffset:0),w=sleeveElbowBlend(at,joint)
    pos.push(r*x,r*y,at);norm.push(x,y,0);indices.push(0,1,0,0);weights.push(1-w,w,0,0)
  }
  geo.setAttribute('position',new Float32BufferAttribute(pos,3))
  geo.setAttribute('normal',new Float32BufferAttribute(norm,3))
  geo.setAttribute('skinIndex',new Uint16BufferAttribute(indices,4))
  geo.setAttribute('skinWeight',new Float32BufferAttribute(weights,4))
  const group=new Group(),original=new Mesh(geo)
  group.add(original);prepareSleeveMorphs(group,joint)
  assert.equal(geo.morphTargetsRelative,true)
  assert.equal(geo.morphAttributes.position.length,5)
  for(const attribute of geo.morphAttributes.normal){
    for(let vertex=0;vertex<around.length;vertex++){
      const [x,y]=around[vertex]
      assert.ok(Math.abs(Math.hypot(x+attribute.getX(vertex),y+attribute.getY(vertex),attribute.getZ(vertex))-1)<1e-6)
    }
  }
  const sleeve=new SkinnedMesh(geo,original.material),start=new Bone(),end=new Bone()
  start.add(end);sleeve.add(start);end.position.z=joint
  const skeleton=new Skeleton([start,end]);sleeve.bind(skeleton)
  const axis=new Vector3(-v,u,0),rotation=new Quaternion(),rest=new Vector3()
  for(const angle of sweep){
    end.quaternion.setFromAxisAngle(axis,angle*.5);sleeve.updateMatrixWorld(true)
    const influence=sleeve.morphTargetInfluences
    influence.fill(0)
    const before=span(sleeve,0,1)
    sleeve.getVertexPosition(5,rest)
    const direction=new Vector3(0,0,1).applyQuaternion(rotation.setFromAxisAngle(axis,angle))
    sleeveMorphWeights(influence,direction.x,direction.y,direction.z)
    assert.ok(Math.abs(span(sleeve,0,1)-2*radius)<3e-6,'elbow diameter should be restored at the middle of each blend')
    assert.ok(Math.abs(span(sleeve,2,3)-2*radius)<3e-6,'elbow width along the rotation axis should stay unchanged')
    assert.ok(span(sleeve,0,1)>before,'the correction should counteract linear skinning collapse')
    assert.ok(Math.abs(span(sleeve,0,4)-seamOffset)<3e-6,'trim should stay aligned with the deforming cloth')
    assert.ok(sleeve.getVertexPosition(5,new Vector3()).distanceTo(rest)<1e-9,'the cuff should remain unchanged')
  }
  sleeveMorphWeights(sleeve.morphTargetInfluences,0,0,1)
  assert.deepEqual(sleeve.morphTargetInfluences,[0,0,0,0,0])
  geo.dispose();skeleton.dispose();original.material.dispose()
}
console.log('Sleeve correction maintains elbow width, cuff placement and seam alignment across bend angles')
