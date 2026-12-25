// Isolated GPU fixtures for wet-road receiver selection and projected step
// density. Run alongside reflection-budget-pixels.mjs for the full scene.
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {BufferGeometry,DataUtils,Float32BufferAttribute,Mesh,Vector3} from 'three'
import {crownGLSL,crownWGSL,fitCrown} from './ray-drive-crown.js'
import {roadResolveGLSL,roadKeyWGSL,roadResolveWGSL} from './ray-wet-filter.js'
import {driveStrideGLSL,driveStrideWGSL} from './ray-drive-stride.js'
import {mirrorTraceWGSL} from './ray-mirror.js'

// A tilted bonnet spans the centreline and multiple longitudinal cells.
// The analytic intersections are known before fitting or quantisation.
const mesh=new Mesh(new BufferGeometry())
const vertices=[]
for(const z of [-2,2])for(const x of [-1.2,1.2])vertices.push(x,.75+.15*z+.075*x,z)
mesh.geometry.setAttribute('position',new Float32BufferAttribute(vertices,3))
mesh.geometry.setIndex([0,1,3,0,3,2])
const hull={meshes:[mesh],low:new Vector3(-1.2,.1,-2),high:new Vector3(1.2,1.5,2)}
const rows=fitCrown(hull).flatMap(row=>row.toArray())
assert.equal(rows.length,16)
for(const [i,word] of rows.entries())for(let j=0;j<3;j++){
  const value=(word>>>(j*8))&255
  const expected=.75+.15*(-2+(i+.5)*.25)+.075*(j-1)*.31*2.4
  assert.ok(Math.abs(.1+1.4*(value-1)/254-expected)<.003)
}
mesh.position.y=.05;mesh.updateMatrix()
assert.notDeepEqual(fitCrown(hull).flatMap(row=>row.toArray()),rows)
assert.ok(fitCrown({...hull,meshes:[]}).every(row=>row.toArray().every(n=>n===0)))
mesh.geometry.dispose();mesh.material.dispose()
const words=Array.from({length:4},(_,i)=>rows.slice(i*4,i*4+4).map(word=>word+'.').join(','))
const roof=[.75,.75/.89,.75/.695,.15]
const roofGL=`
  float testRoof(vec3 velocity,float level){
    return crownEntry(vec3(0.,1.5,0.),velocity,vec2(.15,2.5),vec3(-1.2,.1,-2.),vec3(1.2,1.5,2.),
      ${words.map(row=>'vec4('+row+')').join(',')},level);
  }
`
const roofGPU=`
  fn wetPose(slot:i32,index:i32)->vec4f{
    let profile=array<vec4f,4>(${words.map(row=>'vec4f('+row+')').join(',')});
    return profile[index-21];
  }
  fn testRoof(velocity:vec3f,level:f32)->f32{
    return wetCrownEntry(0,vec3f(0.,1.5,0.),velocity,vec2f(.15,2.5),vec3f(-1.2,.1,-2.),vec3f(1.2,1.5,2.),level);
  }
`

const tap=(r,g,b,key=.5)=>[r,g,b,key]
const lamp=tap(.75,.25,-.25),back=tap(.125,-.25,.375)
const near=tap(0,.75,.5,.8),far=tap(0,.25,.5,.2),missing=tap(0,0,0,0)
const cases=[
  {name:'matching road',taps:[lamp,lamp,lamp,lamp],expected:lamp.slice(0,3)},
  {name:'signed road average',taps:[lamp,back,lamp,back],expected:[.4375,0,.0625]},
  {name:'layers cannot invent a receiver',taps:[near,far,near,far],expected:[0,0,0]},
  {name:'one visible tail lamp',taps:[lamp,near,far,missing],expected:lamp.slice(0,3)},
  {name:'lamp fading at a subpixel corner',taps:[lamp,near,far,missing],uv:[.625,.625],expected:[.1875,.0625,-.0625]},
  {name:'edge clamp',taps:[back,near,far,missing],uv:[.01,.01],expected:back.slice(0,3)},
  {name:'zero is neutral',taps:[missing,missing,missing,missing],expected:[0,0,0]},
  {name:'half pressure',taps:[lamp,back,near,far],pressure:.5,expected:[.4375,0,.0625]},
  {name:'no added steps at pressure one',taps:[lamp,near,far,missing],pressure:1,expected:lamp.slice(0,3)},
  {name:'single hardware lookup at pressure three',taps:[near,far,near,far],pressure:3,expected:[0,.5,.5]}
].map(({name,taps,uv=[.5,.5],expected,pressure=0})=>({
  name,taps:taps.flat(),halves:taps.flat().map(v=>DataUtils.toHalfFloat(v)),uv,pressure,
  expected:[...expected,Math.max(0,1-pressure)]
}))

function webgl({source,rows,byte}){
  const gl=document.createElement('canvas').getContext('webgl2')
  if(!gl)throw Error('WebGL 2 unavailable')
  const program=gl.createProgram()
  const compile=(kind,text)=>{
    const shader=gl.createShader(kind)
    gl.shaderSource(shader,text);gl.compileShader(shader)
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader))
    gl.attachShader(program,shader);gl.deleteShader(shader)
  }
  compile(gl.VERTEX_SHADER,`#version 300 es
  void main(){
    vec2 xy=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
    gl_Position=vec4(xy,0.,1.);
  }`)
  compile(gl.FRAGMENT_SHADER,`#version 300 es
  precision highp float;
  precision highp sampler2D;
  ${byte?'#define BYTE_REFLECTION 1':''}
  ${source}
  uniform sampler2D field;
  uniform vec2 uv;
  uniform float pressure;
  out vec4 result;
  void main(){
    if(pressure<0.){
      result=.5*vec4(testRoof(vec3(0.,-1.,0.),0.),testRoof(vec3(0.,-.8,.6),0.),
        testRoof(vec3(.2,-.77,-.6),0.),testRoof(vec3(0.,-1.,0.),1.5));
      return;
    }
    vec3 delta=wetCorrection(field,uv,-10.,pressure);
    float gain=wetSampling(vec4(0.,0.,0.,8.),vec4(0.,.7,0.,1.),vec2(1920.,1080.),.022,.052,pressure);
    result=vec4(delta*.5+.5,gain);
  }`)
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  const field=gl.createTexture(),target=gl.TEXTURE_2D
  gl.bindTexture(target,field)
  for(const p of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(target,p,gl.LINEAR)
  for(const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(target,p,gl.CLAMP_TO_EDGE)
  gl.viewport(0,0,1,1)
  gl.disable(gl.DITHER)
  const results=rows.map(({taps,uv,pressure})=>{
    const bytes=taps.map((value,i)=>Math.round(i%4===3?value*255:value*127+128))
    gl.texImage2D(target,0,byte?gl.RGBA8:gl.RGBA16F,2,2,0,gl.RGBA,byte?gl.UNSIGNED_BYTE:gl.FLOAT,
      byte?new Uint8Array(bytes):new Float32Array(taps))
    gl.uniform2fv(gl.getUniformLocation(program,'uv'),uv)
    gl.uniform1f(gl.getUniformLocation(program,'pressure'),pressure)
    gl.drawArrays(gl.TRIANGLES,0,3)
    const pixel=new Uint8Array(4)
    gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
    const code=gl.getError()
    if(code)throw Error('WebGL error '+code)
    return Array.from(pixel,(v,i)=>i===3?v/255:v*2/255-1)
  })
  gl.uniform1f(gl.getUniformLocation(program,'pressure'),-1)
  gl.drawArrays(gl.TRIANGLES,0,3)
  const crown=new Uint8Array(4)
  gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,crown)
  results.push(Array.from(crown,v=>2*v/255))
  gl.deleteTexture(field);gl.deleteProgram(program)
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  return results
}

async function webgpu({source,rows}){
  const adapter=await navigator.gpu?.requestAdapter()
  if(!adapter)throw Error('WebGPU unavailable')
  const device=await adapter.requestDevice()
  try{
    const module=device.createShaderModule({code:`
      ${source}
      @group(0) @binding(0) var field:texture_2d<f32>;
      @group(0) @binding(1) var linearSampler:sampler;
      @group(0) @binding(2) var sceneDepth:texture_depth_2d;
      @group(0) @binding(3) var<uniform> params:vec4f;
      @group(0) @binding(4) var<storage, read_write> outputPixel:array<vec4f>;
      @compute @workgroup_size(1) fn main(){
        let plane=mat4x4f(vec4f(0.),vec4f(0.),vec4f(0.),vec4f(0.,0.,-10.,1.));
        let delta=resolveWetSurface(params.xy,sceneDepth,plane,field,linearSampler,.16,-params.z);
        let gain=wetSampling(vec4f(0.,0.,0.,8.),vec4f(0.,.7,0.,1.),vec2f(1920.,1080.),.022,.052,params.z);
        outputPixel[u32(params.w)]=vec4f(delta,gain);
        if(params.w==0.){
          let start=vec4f(0.,0.,0.,1.);
          let forward=mirrorTrace(sceneDepth,vec2f(.5,.5),start,vec4f(.12,0.,1.,1.),vec2f(1.),0.,false);
          let reverse=mirrorTrace(sceneDepth,vec2f(.53125,.5),start,vec4f(-.12,0.,1.,1.),vec2f(1.),0.,false);
          outputPixel[arrayLength(&outputPixel)-1u]=vec4f(forward.x,forward.z,reverse.x,reverse.z);
          outputPixel[arrayLength(&outputPixel)-2u]=vec4f(testRoof(vec3f(0.,-1.,0.),0.),testRoof(vec3f(0.,-.8,.6),0.),
            testRoof(vec3f(.2,-.77,-.6),0.),testRoof(vec3f(0.,-1.,0.),1.5));
        }
      }`})
    const info=await module.getCompilationInfo()
    const errors=info.messages.filter(m=>m.type==='error').map(m=>m.lineNum+' '+m.message)
    if(errors.length)throw Error(errors.join('\n'))
    const pipeline=await device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'main'}})
    const field=device.createTexture({size:[2,2],format:'rgba16float',usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST})
    const depth=device.createTexture({size:[256,1],format:'depth32float',usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT})
    // Car occupies the right side of the image at t=.25. The first test
    // starts on the sky and must converge to the car's front edge. The
    // reverse test starts on the car but clears its outline before t=.25.
    const vertex=device.createShaderModule({code:`
      @vertex fn main(@builtin(vertex_index) i:u32)->@builtin(position) vec4f{
        return vec4f(select(-1.,3.,i==1u),select(-1.,3.,i==2u),.2,1.);
      }`})
    const draw=await device.createRenderPipelineAsync({layout:'auto',vertex:{module:vertex,entryPoint:'main'},
      depthStencil:{format:'depth32float',depthWriteEnabled:true,depthCompare:'always'}})
    const init=device.createCommandEncoder()
    const render=init.beginRenderPass({colorAttachments:[],depthStencilAttachment:{view:depth.createView(),
      depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'store'}})
    render.setPipeline(draw);render.setScissorRect(134,0,122,1);render.draw(3);render.end()
    device.queue.submit([init.finish()])
    const sampler=device.createSampler({minFilter:'linear',magFilter:'linear'})
    const uniforms=device.createBuffer({size:16,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
    const bytes=(rows.length+2)*16
    const output=device.createBuffer({size:bytes,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC})
    const readback=device.createBuffer({size:bytes,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST})
    const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[
      {binding:0,resource:field.createView()},{binding:1,resource:sampler},{binding:2,resource:depth.createView()},
      {binding:3,resource:{buffer:uniforms}},{binding:4,resource:{buffer:output}}
    ]})
    for(const [i,{halves,uv,pressure}] of rows.entries()){
      device.queue.writeTexture({texture:field},new Uint16Array(halves),{bytesPerRow:16},[2,2])
      device.queue.writeBuffer(uniforms,0,new Float32Array([...uv,pressure,i]))
      const encoder=device.createCommandEncoder()
      const pass=encoder.beginComputePass()
      pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.dispatchWorkgroups(1);pass.end()
      if(i===rows.length-1)encoder.copyBufferToBuffer(output,0,readback,0,bytes)
      device.queue.submit([encoder.finish()])
    }
    await readback.mapAsync(GPUMapMode.READ)
    const pixels=new Float32Array(readback.getMappedRange())
    const results=rows.map((_,i)=>Array.from(pixels.subarray(i*4,i*4+4)))
    results.push(Array.from(pixels.subarray(-8,-4)))
    const [enter,hit,leave,miss]=pixels.subarray(-4)
    if(!(enter>=134/256&&enter<136/256&&hit>.25&&hit<2&&leave<134/256&&miss===72)){
      throw Error('Mirror failed to resolve the foreground boundary '+[enter,hit,leave,miss])
    }
    readback.unmap()
    return results
  }finally{device.destroy()}
}

const browser=await chromium.launch({channel:'msedge',headless:true,args:[
  '--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--use-angle=swiftshader','--use-webgpu-adapter=swiftshader'
]})
try{
  const page=await browser.newPage()
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.route('http://localhost:38112/**',route=>route.fulfill({contentType:'text/html',body:'<body></body>'}))
  await page.goto('http://localhost:38112/drive')
  const gl=roadResolveGLSL+driveStrideGLSL+crownGLSL+roofGL
  const gpu=roadKeyWGSL+driveStrideWGSL+mirrorTraceWGSL+roadResolveWGSL+crownWGSL+roofGPU
  for(const [name,fn,source,byte,epsilon] of [
    ['WebGL 2 HDR',webgl,gl,false,.005],['WebGL 2 RGBA8',webgl,gl,true,.014],['WebGPU',webgpu,gpu,false,.001]
  ]){
    const result=await page.evaluate(fn,{source,rows:cases,byte})
    assert.deepEqual(errors,[])
    for(const [i,{name:test,expected}] of cases.entries())for(let j=0;j<4;j++){
      assert.ok(Math.abs(result[i][j]-expected[j])<=epsilon,
        name+' / '+test+' / '+j+' expected '+expected[j]+' got '+result[i][j])
    }
    for(const [i,value] of roof.entries())assert.ok(Math.abs(value-result.at(-1)[i])<.009,
      name+' body triangle '+i+' expected '+value+' got '+result.at(-1)[i])
    console.log(name,cases.length,'wet road cases and',roof.length,'body rays passed')
  }
}finally{await browser.close()}
