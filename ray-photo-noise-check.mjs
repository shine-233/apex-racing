// Measure mixed-light error against two full visibility traces, one per
// colour. Each reference preserves the same GGX perturbations and geometry.
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {PerspectiveCamera,PlaneGeometry,Matrix4} from 'three'
import {photoTraceWorker} from './ray-photo-worker.js'

const width=160,height=90,windowSize=width*height
const camera=new PerspectiveCamera(52,width/height,.01,40)
const lamps=[-1,1].map(side=>({x:side*.56,y:.18,z:-1.45,outer:-2,inner:-2,
  dx:0,dy:0,dz:0,r:side<0?.42:0,g:0,b:side>0?.54:0,range2:49,decay:2}))
const fine=new PlaneGeometry(8,8,112,84),simple=new PlaneGeometry(8,8)
function patch(geometry,z,receiver,metal){
  return {positions:geometry.attributes.position.array.slice(),indices:geometry.index.array.slice(),
    normals:geometry.attributes.normal.array.slice(),matrix:new Matrix4().makeTranslation(0,0,z).toArray(),
    normalMatrix:[1,0,0,0,1,0,0,0,1],receiver,material:{red:1,green:1,blue:1,metal,scatter:metal?.36:.83,
      roughness:.071,strength:.93,glowR:0,glowG:0,glowB:0,unlit:false}}
}
function kernel(worker){
  let result
  const host={postMessage(message){if(!message.done)result=message}}
  Function('self','('+worker.toString()+')()')(host)
  return (emitters,passes,dense=false)=>{
    const geometry=dense?fine:simple
    const pieces=[patch(geometry,-2,true,.6),patch(geometry,-1,false,dense?.55:0)]
    if(dense)for(let i=1;i<=3;i++)pieces.push(patch(fine,-2-.43*i,false,.5),patch(fine,-1+.43*i,false,.5))
    result=null
    host.onmessage({data:{pieces,count:geometry.index.count*pieces.length/3,
      clip:camera.projectionMatrix.toArray(),eye:[0,0,0],light:[0,1,0,0,0,0,.16],emitters,width,height,budget:15000,passes}})
    assert.equal(result.pass,passes);assert.equal(result.spacing,1);assert.equal(result.receivers,windowSize)
    return result
  }
}
function measureNoise(trace,passes,reference){
  const {output,rays,lampRays}=trace(lamps,passes)
  let squared=0,count=0,mean=0
  for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){
    const start=4*(y*width*2+x)
    for(let color=0;color<2;color++){
      const offset=start+color*2,error=output[offset]-reference[color][offset]
      count++;squared+=error*error;mean+=error
    }
  }
  return {rays,lampRays,rmse:Number(Math.sqrt(squared/count).toFixed(4)),bias:Number((mean/count).toFixed(4))}
}
const current=kernel(photoTraceWorker)
const baseline=process.argv[2]?kernel((await import(pathToFileURL(process.argv[2]))).photoTraceWorker):null
for(const passes of [5,10]){
  const reference=lamps.map(lamp=>current([lamp],passes).output)
  const after=measureNoise(current,passes,reference),before=baseline&&measureNoise(baseline,passes,reference)
  console.log(JSON.stringify({width,height,passes,before,after}))
  assert.equal(after.lampRays,passes*windowSize)
  assert.ok(Math.abs(after.bias)<.65)
}
if(baseline){
  const times=[[],[]],runs=[baseline,current]
  let result
  for(let repeat=-2;repeat<9;repeat++){
    let first
    for(const i of repeat%2?[1,0]:[0,1]){
      const start=performance.now()
      result=runs[i]([lamps[0]],3,true)
      if(repeat>=0)times[i].push(performance.now()-start)
      if(first)assert.deepEqual(result.output,first)
      first=result.output
    }
  }
  const [before,after]=times.map(list=>Number(list.sort((a,b)=>a-b)[4].toFixed(2)))
  console.log(JSON.stringify({width,height,triangles:result.triangles,rays:result.rays,passes:result.pass,
    beforeMS:before,afterMS:after,byteIdentical:true}))
}
fine.dispose();simple.dispose()
