import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Matrix3,Matrix4,PerspectiveCamera,PlaneGeometry} from 'three'
import {photoTraceWorker} from './ray-photo-worker.js'
import {driveHierarchy} from './ray-drive-bvh.js'

const width=56,height=56,pixels=width*height
function panel(z,{size=8,x=0,y=0,angle=0,receiver=false,occluder=false,winding=0,material={}}={}){
  const transform=new Matrix4().makeRotationX(angle).setPosition(x,y,z)
  const d=size/2
  return {
    positions:new Float32Array([-d,-d,0,d,-d,0,d,d,0,-d,d,0]),
    normals:new Float32Array([0,0,1,0,0,1,0,0,1,0,0,1]),indices:new Uint16Array([0,1,2,0,2,3]),
    matrix:transform.toArray(),normalMatrix:new Matrix3().getNormalMatrix(transform).toArray(),receiver,occluder,winding,
    material:{red:.76,green:.63,blue:.52,glowR:0,glowG:0,glowB:0,metal:.92,scatter:.16,roughness:.064,
      clearcoat:.84,coatRoughness:.094,f0:.04,strength:.93,unlit:false,...material}
  }
}
function worker(){
  const messages=[],host={postMessage:data=>messages.push(data)}
  Function('self','('+photoTraceWorker.toString()+')('+driveHierarchy.toString()+')')(host)
  return (pieces,{eye=[0,0,0],...options}={})=>{
    const camera=new PerspectiveCamera(75,1,.01,30)
    camera.position.fromArray(eye);camera.updateMatrixWorld()
    const clip=new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).toArray()
    messages.length=0
    const count=pieces.reduce((n,piece)=>n+piece.indices.length/3,0)
    host.onmessage({data:{pieces,count,width,height,clip,eye,
      light:[0,1,0,0,0,0,.16],budget:10000,passes:5,...options}})
    const end=messages.pop()
    assert.equal(end.done,true)
    if(end.empty)return end
    const result=messages.at(-1)
    assert.equal(result.pass,options.passes??5)
    assert.equal(result.spacing,1)
    assert.equal(result.rays,result.primaryRays+result.secondaryRays+result.tertiaryRays+result.diffuseRays+
      result.sunRays+result.lampRays+result.secondaryLampRays)
    return result
  }
}
const pair=()=>[panel(-2,{receiver:true,winding:1}),panel(-1,{occluder:true,winding:-1,material:{glowR:.25}})]

test('Dense coplanar leaves preserve all seams and agree with a two-face panel',()=>{
  const geometry=new PlaneGeometry(8,8,45,39),pieces=pair()
  Object.assign(pieces[1],{positions:geometry.attributes.position.array.slice(),normals:geometry.attributes.normal.array.slice(),
    indices:geometry.index.array.slice()})
  const dense=worker()(pieces,{passes:1}),simple=worker()(pair(),{passes:1})
  assert.equal(dense.triangles,45*39*2+2)
  assert.equal(dense.primaryHits,pixels)
  assert.equal(dense.tertiaryHits,simple.tertiaryHits)
  assert.deepEqual(dense.output,simple.output)
  geometry.dispose()
})

test('A large panel stays connected when the hierarchy quota is smaller than its original mesh',()=>{
  const geometry=new PlaneGeometry(8,8,170,139),pieces=pair(),source=geometry.attributes.position.array
  Object.assign(pieces[0],{positions:source,normals:geometry.attributes.normal.array,indices:geometry.index.array,quota:5800})
  const trace=worker(),result=trace(pieces,{passes:1,count:5802,keep:true})
  assert.equal(result.clusteredParts,1)
  assert.equal(result.sourceTriangles,170*139*2+2)
  assert.ok(result.triangles<=5802&&result.triangles>1200)
  assert.equal(result.receivers,pixels)
  assert.equal(result.primaryHits,pixels)
  const fromCache=trace([],{passes:1,keep:true,reuse:true})
  assert.equal(fromCache.sourceTriangles,result.sourceTriangles)
  assert.deepEqual(result.output,fromCache.output)
  assert.equal(source[2],0)
  geometry.dispose()
})

test('A nearer tree moves the reflected probe ahead of the facade and occludes direct sunlight',()=>{
  const tree=panel(0,{size:48}),vertices=tree.positions,indices=tree.indices
  function woodland(z){return [{vertices,indices,matrices:Float32Array.of(1,0,0,0,1,0,0,0,1,0,0,z)}]}
  const trace=worker(),view=()=>[panel(-2,{receiver:true})]
  const structures=[{vertices,indices,transform:new Matrix4().makeTranslation(0,0,6).toArray()}]
  const first=trace(view(),{passes:1,keep:true,structures,woodland:woodland(4)})
  assert.equal(first.woodlandTriangles,2);assert.equal(first.structureHits,0)
  assert.ok(first.woodlandHits>pixels/3)
  const cached=trace([],{passes:1,reuse:true})
  assert.equal(cached.woodlandHits,first.woodlandHits);assert.deepEqual(cached.output,first.output)
  const back=trace(view(),{passes:1,structures,woodland:woodland(12)})
  assert.equal(back.woodlandHits,0);assert.ok(back.structureHits>pixels/3)
  const panels=()=>[panel(-2,{receiver:true}),panel(-1,{material:{metal:0,scatter:.86,clearcoat:0}})]
  const light=[Math.sqrt(.96),0,-.2,5,4,3,.3]
  const open=trace(panels(),{passes:1,light}),shadow=trace(panels(),{passes:1,light,woodland:woodland(-4)})
  assert.equal(open.woodlandBlocked,0);assert.ok(open.sunBlocked<open.sunRays)
  assert.ok(shadow.woodlandBlocked>0);assert.equal(shadow.sunBlocked,shadow.sunRays)
})

test('Three glossy intersections keep coloured throughput and a single branch per vertex',()=>{
  const result=worker()(pair())
  assert.equal(result.receivers,pixels)
  assert.equal(result.primaryRays,pixels*5)
  assert.ok(result.secondaryRays>pixels*4)
  assert.ok(result.tertiaryHits>pixels)
  assert.ok(result.tertiaryHits<=result.tertiaryRays&&result.tertiaryRays<=result.secondaryHits)
  assert.ok(result.secondaryHits<=result.secondaryRays&&result.secondaryRays<=result.primaryHits)
  const center=4*(height*width+width/2)
  assert.ok(result.output[center]>result.output[center+2]+45)
})

test('A parked hierarchy rerasterizes the new camera and agrees with a fresh exposure',()=>{
  const trace=worker(),pieces=pair()
  const first=trace(pieces,{keep:true})
  const moved={eye:[.22,.12,0],light:[.2,.8,-.5656854,.3,.36,.45,.32]}
  const second=trace([],{...moved,keep:true,reuse:true}),fresh=worker()(pair(),moved)
  assert.equal(first.reused,false);assert.equal(second.reused,true)
  assert.equal(second.triangles,fresh.triangles);assert.equal(second.rays,fresh.rays)
  assert.deepEqual(second.output,fresh.output)
  assert.notDeepEqual(second.output,first.output)
})

test('Shared attributes retain independent rigid transforms, including parked copies',()=>{
  const pieces=pair(),a=pieces[0],b=pieces[1]
  b.positions=a.positions;b.normals=a.normals;b.indices=a.indices
  a.shared=b.shared=true
  const source=a.positions,original=source.slice()
  const result=worker()(pieces)
  assert.deepEqual(source,original)
  assert.deepEqual(result.output,worker()(pair()).output)
})

test('Paint bounds use extra texture samples and fully masked surfaces cast no rays',()=>{
  const small=()=>[panel(-2,{receiver:true,size:1.1})]
  const trace=worker(),full=trace(small()),cropped=trace(small(),{maxZoom:1.75})
  assert.equal(cropped.crop[0],1.75)
  assert.ok(cropped.receivers>full.receivers*2.6)
  const hidden=trace([panel(-2,{receiver:true}),panel(-1,{occluder:true,winding:1})])
  assert.equal(hidden.empty,true);assert.equal(hidden.occludedPixels,pixels)
  const half=trace([panel(-2,{receiver:true}),panel(-1,{x:.5,size:1,occluder:true,winding:1})])
  assert.ok(half.occludedPixels>0);assert.equal(half.receivers+half.occludedPixels,pixels)
  assert.equal(half.primaryRays,half.receivers*5)
})

test('Adaptive sampling preserves the output and reports actual rays for smooth misses',()=>{
  const view=()=>[panel(-2,{receiver:true})]
  const fixed=worker()(view(),{passes:10}),adaptive=worker()(view(),{passes:10,adaptive:true})
  assert.deepEqual(adaptive.output,fixed.output)
  assert.ok(adaptive.convergedPixels>pixels*.8)
  assert.ok(adaptive.primaryRays<fixed.primaryRays*.5)
  assert.equal(adaptive.samples,adaptive.primaryRays/pixels)
})

test('Near-plane clipping retains a partially visible reflector and its depth mask',()=>{
  const shape={size:.8,angle:Math.PI/3,winding:1}
  const visible=worker()([panel(-.3,{...shape,receiver:true})],{passes:1,near:.015})
  assert.ok(visible.receivers>pixels/2&&visible.receivers<pixels)
  const masked=worker()([panel(-2,{receiver:true}),panel(-.3,{...shape,occluder:true})],{passes:1,near:.015})
  assert.equal(masked.occludedPixels,visible.receivers)
  assert.equal(masked.receivers+masked.occludedPixels,pixels)
})

test('Sky diffuse channels tint a reflected diffuse patch without a second sun',()=>{
  const light=[0,1,0,0,0,0,.5,.06,.1,.7,.06,.1,.7,1,1,1]
  const pieces=[panel(-2,{receiver:true}),panel(-1,{material:{red:1,green:1,blue:1,metal:0,scatter:.84,clearcoat:0}})]
  const result=worker()(pieces,{light,passes:1})
  const center=4*(height*width+width/2)
  assert.equal(result.sunRays,0)
  assert.ok(result.output[center+2]>result.output[center]+60)
})

test('Zero-radiance occluders retain their own coverage variance and edge filter',()=>{
  const paint=panel(-2,{receiver:true,material:{roughness:.14}})
  const black=panel(-1,{size:1.6,x:-.26,material:{red:0,green:0,blue:0,unlit:true}})
  const result=worker()([paint,black],{passes:10,adaptive:true})
  assert.equal(result.meanVariance,0)
  assert.ok(result.meanCoverageVariance>0)
  assert.ok(result.denoisedPixels>0&&result.convergedPixels>0)
  let partial=0
  for(let row=0;row<height;row++)for(let col=0;col<width;col++){
    const a=result.output[4*(row*2*width+col)+3]
    if(a>0&&a<230)partial++
  }
  assert.ok(partial>width)
})

test('An empty nocturnal solar annulus preserves moonlight and visible warm lamps',()=>{
  const rgb=[.005,.01,.03],light=[0,1,0,0,0,0,.45,...rgb,...rgb,NaN,NaN,NaN]
  const lamp={x:1,y:0,z:-1.5,r:1,g:.2,b:.04,dx:0,dy:0,dz:0,outer:-2,inner:-2,range2:49,decay:2}
  const panels=()=>[panel(-2,{receiver:true}),panel(-1,{material:{red:1,green:1,blue:1,metal:0,scatter:.85,clearcoat:0}})]
  const night=worker()(panels(),{light}),lit=worker()(panels(),{light,emitters:[lamp]})
  const fixed=worker()(panels(),{light:[...light.slice(0,13),...rgb],emitters:[lamp]})
  const center=4*(height*width+width/2)
  assert.ok(Number.isFinite(lit.meanVariance)&&Number.isFinite(night.meanVariance))
  assert.ok(night.output[center+2]>night.output[center]&&night.output[center]>0)
  assert.ok(lit.output[center]>night.output[center]+90&&lit.lampRays>0)
  assert.deepEqual(lit.output,fixed.output)
})

test('A backlit reflection rejects the sun behind the panel and the sun occluded by the receiver',()=>{
  const view=()=>[panel(-2,{receiver:true}),panel(-1,{material:{metal:0,scatter:.85,clearcoat:0}})]
  const render=(x,z)=>worker()(view(),{light:[x,0,z,5,4,3,.3]})
  const back=render(0,1),blocked=render(0,-1),rim=render(Math.sqrt(.9975),-.05)
  assert.equal(back.sunRays,0)
  assert.ok(blocked.sunRays>0);assert.equal(blocked.sunRays,blocked.sunBlocked)
  assert.deepEqual(back.output,blocked.output)
  assert.equal(rim.sunBlocked,0);assert.equal(rim.sunRays,back.primaryRays)
  const center=4*(height*width+width/2)
  assert.ok(rim.output[center]>back.output[center]+20)
})

test('A downward secondary reflection reaches the local road and shifts with its fitted grade',()=>{
  const view=()=>[panel(-2,{receiver:true,size:1,y:1}),panel(-1,{y:1,angle:-Math.PI/6})]
  const options={eye:[0,1,0],roadNormal:[0,1,0],passes:1}
  const flat=worker()(view(),options)
  const grade=worker()(view(),{...options,pavement:[1,0,.032,.01,.08]})
  assert.ok(flat.roadReturns>0&&grade.roadReturns>0)
  assert.notDeepEqual(flat.output,grade.output)
})
