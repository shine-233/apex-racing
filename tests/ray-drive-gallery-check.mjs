import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Matrix4} from 'three'
import {driveHierarchy} from '../ray-drive-bvh.js'
import {driveRoadPatch} from '../ray-drive-road.js'

function gallery(station,{grade=0,quality=2,lap=0}={}){
  const step=3,count=1200,length=step*count,transfers=[]
  const path={step,count,track:{id:'MC',width:5,length},get(index){
    index=((index%count)+count)%count
    return {x:2000,y:100+grade*(index*step-station),z:-index*step,rx:1,rz:0,yaw:0,width:5,bank:0,curve:0}
  }}
  const road=driveRoadPatch({path,progress:station+lap*length,settings:{quality}},new Matrix4().makeTranslation(-2000,-100,station),transfers)
  const tree=driveHierarchy(structuredClone(road,{transfer:transfers}))
  return (x,y,z,dx,dy,dz)=>{
    const hit={}
    return tree.trace(x,y,z,dx,dy,dz,12,hit)?hit.t:Infinity
  }
}
function near(actual,expected){assert.ok(Math.abs(actual-expected)<1e-5,actual+' != '+expected)}

test('Monaco overhead boxwork leaves a gap between the glass strips',()=>{
  for(const quality of [.7,2])for(const lap of [-1,0,2]){
    const cast=gallery(1578,{lap,quality})
    for(const side of [-1,1]){
      near(cast(side*4.71,1,0,0,1,0),5.945)
      near(cast(side*4.71,1,-2.62,0,1,0),6.195)
    }
    near(cast(0,1,0,0,1,0),6.41)
    near(cast(0,1,-2.62,0,1,0),6.74)
    assert.equal(cast(0,3,-2.62,-1,0,0),Infinity)
  }
})

test('Monaco lamp enclosure follows the same pitch as the longitudinal roof',()=>{
  const grade=.2,cast=gallery(1608,{grade})
  for(const z of [-1.5,0,1.5]){
    near(cast(4.71,1,z,0,1,0),6.07-grade*z-.125*Math.hypot(1,grade))
  }
})

test('Monaco service door projects from the inner wall only at detailed quality',()=>{
  const detail=gallery(1608),low=gallery(1608,{quality:.7})
  near(detail(0,2.71,0,1,0,0),9.6-.769-.083/2)
  near(low(0,2.71,0,1,0,0),9.045)
  near(detail(0,2.71,-1.5,1,0,0),9.045)
})
