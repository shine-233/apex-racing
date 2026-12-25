import assert from 'node:assert/strict'
import {Mesh,MeshBasicMaterial,Raycaster,Vector3} from 'three'
import {doorPull992,pullEdges992} from './cockpit-992-pull.js'

for(const rs of [true,false]){
  const grip=new Mesh(doorPull992(rs),new MeshBasicMaterial())
  const edges=new Mesh(pullEdges992(rs),grip.material)
  const hit=(mesh,x,y,z,dx,dy,dz)=>{
    const ray=new Raycaster(new Vector3(x,y,z),new Vector3(dx,dy,dz))
    const nearest=ray.intersectObject(mesh)[0]
    assert.ok(nearest)
    assert.ok(nearest.face.normal.dot(ray.ray.direction)<0)
    return nearest.point
  }
  for(const t of [.1,.25,.5,.75,.9]){
    const bow=Math.sin(Math.PI*t),x=.112*(t-.5),y=bow*(rs?-.007:.003)
    const front=hit(grip,x,y,.08,0,0,-1).z,back=hit(grip,x,y,0,0,0,1).z
    assert.ok(Math.abs(front-.013-bow*(rs?.028:.021))<.00005)
    assert.ok(Math.abs(front-back-(rs?.0024-.0006*bow:.0038+.0034*bow))<.00002)
  }
  for(const side of [-1,1]){
    // Probe halfway through the straight lip. The lever rolls into its
    // underside below 29.1 mm and is intentionally narrower there.
    const y=rs?-.007:.003,z=rs?.038:.030
    const lip=hit(grip,0,y+.02*side,z,0,-side,0)
    assert.ok(Math.abs(lip.y-y-side*(rs?.0095:.007))<1e-6)
    assert.ok(Math.abs(hit(grip,side*.07,0,.012,-side,0,0).x-.056*side)<1e-6)
    const n=rs?22:30
    for(let i=0;i<n;i++){
      const t=.044+.912*(i+.5)/n,x=.112*(t-.5)
      const sy=(rs?-.007:.003)*Math.sin(t*Math.PI)+side*.809*(rs?.0095:.007)
      const rise=hit(edges,x,sy,.08,0,0,-1).z-hit(grip,x,sy,.08,0,0,-1).z
      assert.ok(rise>.00015 && rise<.0007)
    }
  }
  grip.geometry.dispose();edges.geometry.dispose();grip.material.dispose()
}
