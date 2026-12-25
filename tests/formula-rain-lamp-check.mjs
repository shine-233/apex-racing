import assert from 'node:assert/strict'
import * as T from 'three'
import {formulaRainLamp,wingRainLamp} from '../formula-rain-lamp.js'

const body=new T.Group()
const black=new T.MeshStandardMaterial(),carbon=new T.MeshStandardMaterial()
const titanium=new T.MeshStandardMaterial(),red=new T.MeshBasicMaterial()
formulaRainLamp(body,{black,carbon,titanium,red})
body.updateMatrixWorld(true)
const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,0,-1))
function rear(x,y){
  ray.ray.origin.set(x,y,3)
  return ray.intersectObjects(body.children)[0]
}
const lamps=body.getObjectByName('rain-lamp-lenses')
assert.equal(lamps.material,red,'reuse the animated wet-weather light material')
assert.equal(lamps.geometry.index.count/3,18*16*9)
for(const sign of [-1,1]){
  assert.equal(rear(sign*.028,.237-.084).object.material,carbon,'drain gap')
  assert.equal(rear(sign*.036,.237-.084).object.material,black,'perimeter seal')
  assert.equal(rear(sign*.0505,.237).object.material,black,'side seal')
  for(const edge of [-1,1]){
    const y=.237+edge*.079
    const socket=rear(sign*.045+.0001,y),head=rear(sign*.045+.002,y)
    assert.equal(socket.object.material,black,'recessed socket')
    assert.equal(head.object.material,titanium,'metal cap')
    assert.ok(head.point.z>socket.point.z+.0015)
  }
}
assert.equal(rear(0,.237+.073).object.name,'rain-lamp-visor')
for(let row=0;row<6;row++)for(let col=-1;col<=1;col++){
  const x=col*.029,y=.177+row*.024
  const lens=rear(x+.0001,y+.0001)
  assert.equal(lens.object,lamps)
  assert.ok(Math.abs(lens.point.z-2.435)<.0001)
  assert.equal(rear(x+.011,y).object.material,titanium)
  assert.equal(rear(x+.012,y).object.material,black)
  assert.equal(rear(x+.013,y).object.material,carbon)
}
for(const mesh of body.children){
  const {geometry}=mesh
  assert.ok(geometry.attributes.normal.array.every(Number.isFinite))
  const {position,normal}=geometry.attributes
  assert.ok(position.count>0&&position.array.every(Number.isFinite))
  assert.equal(normal.count,position.count)
  if(geometry.index){
    assert.ok(geometry.index.count>0&&geometry.index.count%3===0)
    assert.ok(geometry.index.array.every(i=>i<position.count))
  }else{
    // ExtrudeGeometry emits one vertex per triangle corner on the backplate.
    assert.equal(mesh.name,'rain-lamp-backplate')
    assert.equal(position.count%3,0)
  }
}

{
  const rival=new T.Group()
  formulaRainLamp(rival,{black,carbon,titanium,red},true)
  rival.updateMatrixWorld(true)
  assert.equal(rival.children.length,2)
  assert.equal(rival.getObjectByName('rain-lamp-lenses').geometry.index.count/3,18*8)
  for(let row=0;row<6;row++)for(let col=-1;col<=1;col++){
    ray.ray.origin.set(col*.029+.00001,.177+row*.024+.00001,3)
    const centre=ray.intersectObjects(rival.children)[0]
    assert.equal(centre.object.material,red)
    assert.ok(Math.abs(centre.point.z-2.435)<.0001)
    ray.ray.origin.y+=.012
    assert.equal(ray.intersectObjects(rival.children)[0].object.material,carbon)
  }
}
for(const legacy of [false,true])for(const side of [-1,1])for(const low of [false,true]){
  const wing=new T.Group(),face=legacy?.023:.021
  const light=(s,push=0)=>legacy?[side*.523,.351+.159*s,2.361+.103*s+push]:
    [side*(.506+.024*s),.353+.157*s,2.376+.064*s+push]
  wingRainLamp(wing,{carbon,red,titanium,black},light,face,low)
  wing.updateMatrixWorld(true)
  const lenses=wing.getObjectByName('wing-lamp-lenses')
  if(!low)for(const s of [.024,.976]){
    const [x,y]=light(s,face)
    ray.ray.origin.set(x+.002,y+.00001,3)
    assert.equal(ray.intersectObjects(wing.children)[0].object.material,titanium)
    ray.ray.origin.x=x+.0001
    assert.equal(ray.intersectObjects(wing.children)[0].object.material,black)
  }
  assert.equal(lenses.material,red)
  assert.equal(lenses.geometry.index.count/3,9*(low?6*3:16*7))
  for(let i=0;i<9;i++){
    const s=.108+.098*i,[x,y,z]=light(s,face)
    ray.ray.origin.set(x+.00001,y+.00001,3)
    const hit=ray.intersectObjects(wing.children)[0]
    assert.equal(hit.object,lenses)
    assert.ok(Math.abs(hit.point.z-z-.0092)<.00005)
    if(low){
      const sideView=new T.Raycaster(new T.Vector3(x+.05,y+.00001,z-.006),new T.Vector3(-1,0,0))
      const hit=sideView.intersectObject(lenses)[0]
      assert.ok(hit&&hit.point.x-x>.006&&hit.point.x-x<.0084,'lens extends into rail')
    }else{
      ray.ray.origin.set(x+.00865,y+.00001,3)
      assert.equal(ray.intersectObjects(wing.children)[0].object.material,carbon)
    }
    if(i<8){
      const [u,v]=light(s+.049)
      ray.ray.origin.set(u,v,3)
      assert.equal(ray.intersectObjects(wing.children).length,0,'keep the dark gaps between adjacent LEDs')
    }
  }
}
