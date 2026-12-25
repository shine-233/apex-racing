import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {selectorNeck,selectorSeams,selectorClimate} from '../pdk-selector.js'

test('Both grip pockets recess into a continuous rim',()=>{
  const {metal,dark}=selectorNeck()
  const shell=new T.Mesh(metal),pockets=new T.Mesh(dark)
  for(const side of [-1,1]){
    const pick=z=>new T.Raycaster(new T.Vector3(.04*side,.0617,z),new T.Vector3(-side,0,0),0,.04)
    const center=pick(-.002)
    assert.equal(center.intersectObject(shell).length,0)
    const bottom=center.intersectObject(pockets)[0]
    assert.ok(bottom&&Math.abs(bottom.point.x)>.012&&Math.abs(bottom.point.x)<.014)
    const edge=pick(.0037).intersectObject(shell)[0]
    assert.ok(edge&&Math.abs(edge.point.x)>Math.abs(bottom.point.x)+.001)
  }
  for(const geometry of [metal,dark]){
    assert.equal(geometry.attributes.position.count,geometry.attributes.uv.count)
    assert.ok(geometry.attributes.normal.array.every(Number.isFinite))
    geometry.dispose()
  }
})
test('Double rows of physical stitching with gaps and tucked ends',()=>{
  const geometry=selectorSeams(),mesh=new T.Mesh(geometry)
  const hit=(x,z)=>new T.Raycaster(new T.Vector3(x,.02,z),new T.Vector3(0,-1,0)).intersectObject(mesh)[0]
  for(const side of [-1,1])for(const x of [.0556,.0592]){
    for(let i=0;i<23;i++){
      const stitch=hit(x*side,-.067+.134*(i+.5)/23)
      assert.ok(stitch&&stitch.point.y>.008&&stitch.point.y<.0086)
      assert.equal(hit(x*side,-.067+.134*i/23),undefined)
    }
  }
  geometry.computeBoundingBox()
  assert.ok(geometry.boundingBox.min.y<.0075)
  geometry.dispose()
})

test('Three switch caps tilt toward the driver above their own dark bases',()=>{
  const {frame,dark,caps}=selectorClimate()
  const parts=[frame,dark,caps].map(geometry=>new T.Mesh(geometry))
  const hit=(x,z)=>new T.Raycaster(new T.Vector3(x,.04,z),new T.Vector3(0,-1,0)).intersectObjects(parts)[0]
  for(const x of [-.03,0,.03]){
    const front=hit(x,-.099),rear=hit(x,-.095)
    assert.equal(front.object.geometry,caps)
    assert.equal(rear.object.geometry,caps)
    assert.ok(front.point.y>rear.point.y)
    assert.equal(hit(x,-.105).object.geometry,frame)
  }
  for(const x of [-.015,.015])assert.equal(hit(x,-.099).object.geometry,dark)
  for(const part of parts){
    const geometry=part.geometry
    geometry.computeBoundingBox()
    assert.ok(geometry.boundingBox.max.z<-.086)
    assert.ok(geometry.boundingBox.min.z>-.118)
    assert.equal(geometry.attributes.normal.count,geometry.attributes.uv.count)
    geometry.dispose()
  }
})

