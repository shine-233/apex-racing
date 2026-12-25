import assert from 'node:assert/strict'
import * as T from 'three'
import {cameraLens,cameraSaddle} from '../formula-camera.js'

const material=new T.MeshStandardMaterial()
const parts={carbon:material,titanium:material,black:material,glass:material}
for(const low of [false,true])for(const base of [.899,.914,.918]){
  const body=new T.Group()
  const height=(x,z)=>base-2.8*x*x-.37*(z-.421)
  const cowl=(angle,t)=>{
    const x=.105*Math.cos(2*Math.PI*angle),z=.215+t*.336
    return [x,height(x,z),z]
  }
  cameraSaddle(body,parts,cowl,low)
  const saddle=body.getObjectByName('broadcast-camera-saddle')
  const pos=saddle.geometry.attributes.position
  const count=low?4:16
  for(let i=0;i<count;i++){
    const ground=height(pos.getX(i),pos.getZ(i))
    assert.ok(pos.getY(i)<ground&&pos.getY(i+count)>ground)
    assert.ok(Math.abs(pos.getY(pos.count-count+i)-.955)<1e-6)
  }
  assert.equal(body.children.filter(mesh=>mesh.name==='broadcast-camera-screw').length,low?0:4)
  if(low)continue
  for(const side of [-1,1])cameraLens(body,parts,side)
  body.updateMatrixWorld(true)
  for(const side of [-1,1]){
    const hit=offset=>new T.Raycaster(new T.Vector3(side*.107+offset,.9554,.33),
      new T.Vector3(0,0,1)).intersectObject(body,true)[0]
    const glass=hit(.001),lip=hit(.0102)
    assert.equal(glass.object.name,'broadcast-camera-lens')
    assert.equal(lip.object.name,'broadcast-camera-barrel')
    assert.ok(glass.distance>lip.distance+.0008)
  }
}
