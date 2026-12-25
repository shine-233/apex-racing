// node paint-runoff-check.mjs [--gpu]. Float buffers only, no image capture.
import assert from 'node:assert/strict'
import {MeshPhysicalMaterial,ShaderLib} from 'three'
import {vehicleFinish} from './vehicle-finish.js'
import {paintGLSL,paintWGSL,depositWGSL} from './paint-surface.js'

const source=new MeshPhysicalMaterial({clearcoat:1,roughness:.22,clearcoatRoughness:.09})
const glass=new MeshPhysicalMaterial({transparent:true})
vehicleFinish(source,glass)
function fragment(material){
  const shader={...ShaderLib.physical,uniforms:{}}
  material.onBeforeCompile(shader,{})
  return shader.fragmentShader
}
const glsl=fragment(source)
assert.ok(glsl.includes(paintGLSL))
assert.ok(glsl.includes('runoff=paintRunoff(finishPoint,panelAxis,finishSpan,moisture,studioPaint)'))
assert.ok(glsl.includes('paintRubber,studioPaint,runoff.w)'))
assert.ok(glsl.includes('marks.xyz+runoff.xyz*covered'))
assert.ok(!fragment(glass).includes('paintRunoff'))

globalThis.self??=globalThis
globalThis.navigator??={userAgent:''}
const {MeshPhysicalNodeMaterial}=await import('three/webgpu')
const {vec4}=await import('three/tsl')
const {nativePaintFilm,nativePaintTier,applyNativePaintNodes}=await import('./native-paint-nodes.js')
assert.equal(nativePaintTier(glass,2),0)
assert.equal(nativePaintTier(source,.8),0)
function trace(root){
  const seen=new Set(),queue=[root]
  while(queue.length){
    const node=queue.pop()
    if(seen.has(node))continue
    seen.add(node)
    if(node.functionNode?.code?.startsWith('fn paintTrace('))return node
    queue.push(...node.getChildren())
  }
  assert.fail('Missing paintTrace binding')
}
for(const quality of [1,2]){
  const native=new MeshPhysicalNodeMaterial({clearcoat:1})
  native.vehicleFinish=source.vehicleFinish
  native[nativePaintFilm]=vec4(.8,0,.6,.2)
  applyNativePaintNodes(native,nativePaintTier(source,quality))
  const pass=trace(native.roughnessNode)
  assert.equal(pass.parameters.length,8)
  const functions=pass.functionNode.includes[0].code
  assert.equal(functions,quality===2?paintWGSL:depositWGSL)
  assert.ok(functions.includes('fn paintSediment('))
  for(const extra of ['paintRunoff','paintPeel','paintHairlines'])assert.equal(functions.includes('fn '+extra+'('),quality===2)
  if(quality===1)assert.ok(functions.length<paintWGSL.length)
  assert.equal(pass.functionNode.code.includes('paintRunoff('),quality===2)
  if(quality===2){
    assert.equal(trace(native.clearcoatNormalNode),pass)
    assert.equal(trace(native.clearcoatRoughnessNode),pass)
  }else assert.equal(native.clearcoatNormalNode,null)
  native.dispose()
}
source.dispose();glass.dispose()
console.log('Runoff connected to paint, shared by both coat nodes and excluded from glass and reduced native quality.')

// A fixed seed removes float hash differences across drivers. For y=0 this
// places a .143-cell radius crest in the centre of column zero, with gap=0.
// Compare the actual shader surface functions against an analytic profile.
const rows=[],expected=[]
function sample(d,span,wet=1,mode=0){
  rows.push([d,span,wet,mode])
  const u=Math.max(0,Math.min(1,(span*14/.143-.32)/.92))
  const fade=1-u*u*(3-2*u),rim=Math.max(0,1-d*d)
  const a=mode===2?0:wet*fade
  const slope=.048*d*rim*fade*a,along=1.15/14*2.1*.5*slope
  const core=rim*rim*a
  expected.push(mode===1?[.056*slope,.37*slope-along,slope,core]:[slope,-.82*along,along,core])
}
for(const mode of [0,1])for(const d of [-1.2,-1,-.56,0,.56,1,1.2]){
  for(const span of [.0001,.004,.008,.012,.016,.04])sample(d,span,1,mode)
  sample(d,.001,.34,mode)
  sample(d,.001,0,mode)
  sample(d,.001,1,2)
}
// Same position and loading for each material. Compare ratios to the dry sample.
rows.push([0,0,0,3],[0,0,1,3])
function fixture(native){
  const f=native?'let':'float',v=native?'let':'vec4'
  const v3=native?'vec3f':'vec3',v4=native?'vec4f':'vec4'
  return `${native?'fn carGrain(p:vec3f)->vec3f':'vec3 finishGrain(vec3 p)'}{return ${v3}(0.,.0625,0.);}
    ${native?paintWGSL:paintGLSL}
    ${native?'fn probe(row:vec4f)->vec4f':'vec4 probe(vec4 row)'}{
      ${f} x=(.5+.143*row.x)/14.;
      if(row.w==3.){
        ${v} size=${v4}(1.34,.95,.33,.34);
        ${v} load=${v4}(.2);
        ${v} zero=${v4}(0.);
        ${native?'let':'vec3'} p=${v3}(.98,.22,-.38);
        return ${v4}(paintSediment(p,.024,size,load,zero,zero,0.,row.z).w,
                     paintSediment(p,.024,size,zero,load,zero,0.,row.z).w,
                     paintSediment(p,.024,size,zero,zero,load,0.,row.z).w,0.);
      }
      if(row.w==1.){return paintRunoff(${v3}(0.,0.,x),${v3}(1.,0.,0.),row.y,row.z,0.);}
      return paintRunoff(${v3}(x,0.,0.),${v3}(0.,1.,0.),row.y,row.z,row.w);
    }`
}

function webgl({code,rows}){
  const gl=document.createElement('canvas').getContext('webgl2')
  if(!gl)throw Error('WebGL 2 unavailable')
  try{
    const program=gl.createProgram()
    function shader(type,source){
      const part=gl.createShader(type)
      gl.shaderSource(part,source)
      gl.compileShader(part)
      if(!gl.getShaderParameter(part,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(part))
      gl.attachShader(program,part)
    }
    shader(gl.VERTEX_SHADER,`#version 300 es
      precision highp float;
      ${code}
      layout(location=0) in vec4 params;
      out vec4 value;
      void main(){value=probe(params);gl_Position=vec4(0.,0.,0.,1.);}`)
    shader(gl.FRAGMENT_SHADER,`#version 300 es
      precision highp float;
      out vec4 result;
      void main(){result=vec4(0.);}`)
    gl.transformFeedbackVaryings(program,['value'],gl.INTERLEAVED_ATTRIBS)
    gl.linkProgram(program)
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
    gl.useProgram(program)
    const input=gl.createBuffer(),result=gl.createBuffer(),data=new Float32Array(rows.flat())
    gl.bindBuffer(gl.ARRAY_BUFFER,input)
    gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW)
    gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,0)
    gl.enableVertexAttribArray(0)
    const target=gl.TRANSFORM_FEEDBACK_BUFFER
    gl.bindBuffer(target,result)
    gl.bufferData(target,data.byteLength,gl.STREAM_READ)
    gl.bindBufferBase(target,0,result)
    gl.enable(gl.RASTERIZER_DISCARD)
    gl.beginTransformFeedback(gl.POINTS)
    gl.drawArrays(gl.POINTS,0,rows.length)
    gl.endTransformFeedback()
    gl.getBufferSubData(target,0,data)
    if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL 2 transform feedback failed')
    return Array.from(data)
  }finally{gl.getExtension('WEBGL_lose_context')?.loseContext()}
}

async function webgpu({code,rows}){
  const adapter=await navigator.gpu?.requestAdapter()
  if(!adapter)throw Error('WebGPU unavailable')
  const device=await adapter.requestDevice()
  try{
    const module=device.createShaderModule({code:`${code}
      @group(0) @binding(0) var<storage,read_write> samples:array<vec4f>;
      @compute @workgroup_size(1) fn main(@builtin(global_invocation_id) id:vec3u){
        samples[id.x]=probe(samples[id.x]);
      }`})
    const info=await module.getCompilationInfo()
    const errors=info.messages.filter(m=>m.type==='error')
    if(errors.length)throw Error(errors.map(m=>m.lineNum+' '+m.message).join(' / '))
    const pipeline=await device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'main'}})
    const data=new Float32Array(rows.flat()),size=data.byteLength
    const buffer=device.createBuffer({size,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC|GPUBufferUsage.COPY_DST})
    const read=device.createBuffer({size,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST})
    device.queue.writeBuffer(buffer,0,data)
    const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer}}]})
    const encoder=device.createCommandEncoder(),pass=encoder.beginComputePass()
    pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.dispatchWorkgroups(rows.length);pass.end()
    encoder.copyBufferToBuffer(buffer,0,read,0,size)
    device.queue.submit([encoder.finish()])
    await read.mapAsync(GPUMapMode.READ)
    const values=Array.from(new Float32Array(read.getMappedRange()))
    read.unmap()
    return values
  }finally{device.destroy()}
}

if(process.argv.includes('--gpu')){
  const {chromium}=await import('playwright-core')
  const browser=await chromium.launch({channel:'msedge',headless:true,args:[
    '--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--use-angle=swiftshader','--use-webgpu-adapter=swiftshader'
  ]})
  try{
    const page=await browser.newPage()
    const url='http://localhost:38112/paint'
    await page.route(url,route=>route.fulfill({contentType:'text/html',body:'<body></body>'}))
    await page.goto(url)
    for(const [name,fn] of [['WebGL 2',webgl],['WebGPU',webgpu]]){
      const values=await page.evaluate(fn,{code:fixture(fn===webgpu),rows})
      for(const [i,want] of expected.flat().entries())assert.ok(Math.abs(values[i]-want)<2e-5,
        name+' sample '+rows[i>>2]+' channel '+(i%4)+' expected '+want+' actual '+values[i])
      const base=values.slice(-8,-5),clean=values.slice(-4,-1)
      for(const [i,retained] of [.52,.24,.91].entries()){
        assert.ok(base[i]>0&&Math.abs(clean[i]/base[i]-retained)<2e-5,name+' sediment '+i)
      }
      console.log(name,rows.length,'runoff samples passed')
    }
  }finally{await browser.close()}
}
