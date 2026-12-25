import {test} from 'node:test'
import assert from 'node:assert/strict'
import {driveHierarchy} from './ray-drive-bvh.js'
import {traceTrackSensors} from './ray-drive-track-sensors.js'
import {roadBatch} from './ray-drive-batch.js'

function sensors(station,detailed=true,adjust=()=>({}),lap=0){
  const track={id:'IT',width:5,length:1200,speedTrap:6,sectors:[0,301.5,750]}
  const path={count:400,step:3,track,get(i){
    assert.ok(i>=0&&i<this.count)
    return {x:0,y:0,z:-(i>200?i-400:i)*3,width:5,bank:0,rx:1,rz:0,...adjust(i)}
  }}
  const colors=new Map(),parts=[],transfers=[]
  traceTrackSensors(path,station+track.length*lap,detailed,(x,y,z)=>[x,y,z],color=>{
    if(!colors.has(color))colors.set(color,roadBatch())
    return colors.get(color)
  })
  for(const [color,batch] of colors)batch.finish(parts,transfers,color)
  const tree=driveHierarchy(parts)
  return (side,y,z)=>{
    const hit={}
    if(!tree.trace(0,y,z,side,0,0,12,hit))return null
    return {t:hit.t,color:parts[hit.material].tint}
  }
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<.00001,a+' != '+b)

test('Monza paired sensor bases, columns and optical windows agree with the visual housings on either side of lap zero',()=>{
  for(const lap of [-1,0,2]){
    const cast=sensors(0,true,undefined,lap)
    for(const z of [0,-6])for(const side of [-1,1]){
      assert.equal(cast(side,.64,z),null)
      near(cast(side,1,z).t,10.422)
      near(cast(side,1.3,z).t,10.438)
      near(cast(side,1.46,z).t,10.304)
      assert.equal(cast(side,1.46,z).color,side>0?0xee8c24:0x3d5962)
      near(cast(side,1.46,z+.08).t,10.306)
      near(cast(side,1.46,z+.12).t,10.307)
      near(cast(side,1.585,z).t,10.237)
      assert.equal(cast(side,1.46,z+.16),null)
    }
  }
  near(sensors(0,false)(1,1.585,0).t,10.438)
  assert.equal(sensors(42)(1,1.46,-6),null)
})

test('Monza split stations follow interpolated road height, width and bank without inventing a second detector',()=>{
  const cast=sensors(301.5,true,i=>({width:i===101?5.2:5,bank:.08,y:(i-100)*.3}))
  for(const side of [-1,1]){
    const y=.15-side*10.404*.08+1.46
    near(cast(side,y,-301.5).t,10.404)
    assert.equal(cast(side,y,-295.5),null)
  }
  near(sensors(750)(1,1.46,450).t,10.304)
})
