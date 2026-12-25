import assert from 'node:assert/strict'
import {Matrix4,Vector3} from 'three'
import {eifelApproach,eifelBoardLOD} from '../eifel-approach.js'
import {route,tracks} from '../catalog.js'

const path=route(tracks.find(track=>track.id==='DE2'))
let bends=0,slopes=0
for(const {distance} of path.track.landmarks)for(const side of [-1,1]){
  const station=distance-124,index=Math.round(station/path.step),row=path.get(index)
  const spot={station,row,east:row.x+side*(row.width+6.77)*row.rx,south:row.z+side*(row.width+6.77)*row.rz,up:row.y}
  for(const [height,lead] of [[1.928,52],[3.826,83]]){
    const {angle,pitch}=eifelApproach(path,spot,height,lead)
    const normal=new Vector3(Math.sin(angle-row.yaw),0,Math.cos(angle-row.yaw))
    const old=-side*(lead===52?.184:.194)-row.yaw
    const previous=new Vector3(Math.sin(old),0,Math.cos(old))
    let score=0,original=0
    for(const factor of [.63,1,1.37]){
      const eye=path.get(index-Math.round(lead*factor/path.step))
      const view=new Vector3(eye.x-spot.east,0,eye.z-spot.south).normalize()
      score+=view.dot(normal);original+=view.dot(previous)
    }
    assert.ok(score>=original-1e-10,'mean facing over approach')
    assert.ok(Math.abs(pitch)<=.16)
    if(score-original>.001)bends++
    if(Math.abs(pitch)>.07)slopes++
  }
}
assert.ok(bends>0&&slopes>0)
for(const incline of [-1,1]){
  const path={step:1,get:index=>({x:0,y:index*incline,z:-index})}
  const {angle,pitch}=eifelApproach(path,{row:{yaw:0},station:0,east:0,south:0,up:0},3.826,83)
  assert.equal(angle,0);assert.equal(pitch,.16*incline)
}
const detailed={},simple={},mesh={geometry:detailed}
const update=eifelBoardLOD(mesh,[[new Matrix4()],[new Matrix4().makeTranslation(1000,0,0)]],simple)
for(const [x,expected] of [[24,detailed],[108,detailed],[115,simple],[106,simple],[99,detailed],[750,simple],[990,detailed]]){
  update({x,z:0});assert.equal(mesh.geometry,expected)
}


