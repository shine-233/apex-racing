import assert from 'node:assert/strict'
import * as T from 'three'
import {tachShiftStrips} from './cockpit-992-shift.js'

const {lamps,update}=tachShiftStrips()
const {geometry,material}=lamps,{position,color}=geometry.attributes
assert.equal(lamps.name,'tach-shift-strips')
assert.equal(lamps.count,14)
assert.ok(lamps.isInstancedMesh&&material.vertexColors&&!material.transparent)
assert.equal(position.count,color.count)
assert.ok(geometry.index.count/3<=120)
assert.ok(color.getX(0)<.1&&color.getX(color.count-1)>1)

// All dimensions below are mm. Project the light guide onto the plane of
// the printed dial through the default 992 eye, expressed in cluster space.
const tick=181*124.8/408,rim=59.2,plate=3.5,eyeY=150,eyeZ=591
const matrix=new T.Matrix4(),point=new T.Vector3(),centres=[]
let previousLow
for(let i=0;i<lamps.count;i++){
  lamps.getMatrixAt(i,matrix)
  const centre=new T.Vector3().setFromMatrixPosition(matrix).multiplyScalar(1000)
  centres.push(centre)
  const bearing=centre.clone().normalize()
  let low=Infinity,high=-Infinity
  for(let v=0;v<position.count;v++){
    point.fromBufferAttribute(position,v).applyMatrix4(matrix).multiplyScalar(1000)
    assert.ok(point.z>plate&&point.z<5.5,'behind needle and clear of dial face')
    const t=(eyeZ-plate)/(eyeZ-point.z)
    point.set(point.x*t,eyeY+(point.y-eyeY)*t,0)
    // Project onto the central radius for a conservative lower bound that
    // also covers straight edges and triangle interiors between vertices.
    assert.ok(point.dot(bearing)>tick,'no overlap with luminous ticks')
    assert.ok(point.length()<rim,'clear of bezel and side screens')
    const angle=Math.atan2(point.y,Math.abs(point.x))
    low=Math.min(low,angle);high=Math.max(high,angle)
  }
  if(i%7)assert.ok(high<previousLow,'separate guides within each bank')
  previousLow=low
  if(i>=7){
    assert.ok(Math.abs(centre.x+centres[i-7].x)<1e-5)
    assert.ok(Math.abs(centre.y-centres[i-7].y)<1e-5)
  }
  const ray=new T.Raycaster(new T.Vector3(centre.x*.001,centre.y*.001,.02),new T.Vector3(0,0,-1))
  assert.equal(ray.intersectObject(lamps)[0]?.instanceId,i,'diffuser faces the driver')
}

const off=0x273039,tints=[0xff453d,0xff453d,0xffc93c,0xffc93c,0x26e070,0x26e070,0x26e070]
const paint=new T.Color()
let edits=0,last=0
const write=lamps.setColorAt.bind(lamps)
lamps.setColorAt=(index,tint)=>{edits++;write(index,tint)}
function sample(rev,lit){
  const version=lamps.instanceColor.version
  edits=0;update(rev)
  assert.equal(edits,2*Math.abs(lit-last))
  assert.equal(lamps.instanceColor.version,version+Number(last!==lit))
  for(let i=0;i<14;i++){
    lamps.getColorAt(i,paint)
    assert.equal(paint.getHex(),i%7<7-lit?off:tints[i%7])
  }
  last=lit
}
sample(.64,0)
for(const [i,threshold] of [.69,.732,.774,.816,.858,.9,.942].entries()){
  sample(threshold-1e-6,i);sample(threshold,i+1)
}
sample(.982,7);sample(.932,6);sample(.79,3);sample(.2,0)
sample(1.05,7);sample(0,0)
geometry.dispose();material.dispose();lamps.dispose()
console.log('992 tachometer guides clear the dial ticks and switch in seven mirrored steps.')
