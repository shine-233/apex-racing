import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {eifelPaintLayer} from '../eifel-paint.js'

const rows=[{x:0,y:0,z:0,rx:1,rz:0,width:5,bank:.12},{x:.4,y:.8,z:-4,rx:.96,rz:.28,width:4,bank:-.11}]
const path={track:{width:5},count:2,get:i=>rows[(i+2)%2]}
for(const quality of [.8,2])for(const wet of [false,true]){
  const data=new Uint8Array(64*3),surface={data,columns:64,rows:3}
  data.fill(120,31,33)
  const layer=eifelPaintLayer(path,surface,{quality,wet}),n=quality===.8?16:32
  layer.add(0,2,.25,.5,1)
  layer.add(-1,1,.5,.25,.6)
  const {geometry,update}=layer.finish(),{position,uv,color}=geometry.attributes
  assert.equal(geometry.index.count,(4*n-2)*3*3)
  assert.equal(color.array[(n/2)*4+3],154)
  assert.equal(color.getW(0),1)
  const point=i=>new Vector3().fromBufferAttribute(position,i)
  const a=point(0),b=point(n),c=point(n+1),d=point(2*n+1)
  for(let i=0;i<(4*n-2)*3;i+=3){
    const ids=[...geometry.index.array.slice(i,i+3)]
    const [p,q,r]=ids.map(point)
    assert.ok(q.sub(p).cross(r.sub(p)).y>0,'winding and area')
    const side=ids.map(id=>(uv.getX(id)-.253)/.244+(uv.getY(id)-.503)*2/.119-1)
    assert.ok(Math.min(...side)>-1e-5||Math.max(...side)<1e-5,'no triangle crosses original diagonal')
    for(const id of ids){
      const x=(uv.getX(id)-.253)/.244,y=(uv.getY(id)-.503)*2/.119
      const expected=x+y<=1?a.clone().multiplyScalar(1-x-y).addScaledVector(b,x).addScaledVector(c,y)
        :d.clone().multiplyScalar(x+y-1).addScaledVector(b,1-y).addScaledVector(c,1-x)
      assert.ok(point(id).distanceTo(expected)<1e-5)
    }
  }
  if(wet){assert.equal(update,null);continue}
  const sim={clock:0,x:800,z:0}
  data.fill(255,31,33);update(sim);assert.equal(color.version,0)
  sim.x=0;update(sim);assert.equal(color.version,1)
  assert.equal(color.array[(n/2)*4+3],41)
  assert.equal(color.array[(2*n+2+n/2-1)*4+3],148)
  sim.clock=2;update(sim);assert.equal(color.version,1)
  data.fill(0);sim.clock=0;update(sim);assert.equal(color.version,2)
  assert.equal(color.getW(n/2),1);assert.equal(color.updateRanges.length,1)
}
