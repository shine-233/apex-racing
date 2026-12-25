// Run node tools/paint-optics.cjs to exercise both backends in a blank page.
// An odd target size makes the centre texel identical across Y conventions.
const path=require('node:path')
const assert=require('node:assert/strict')
const esbuild=require('esbuild'),{chromium}=require('playwright-core')
const root=path.resolve(__dirname,'..'),resolve=file=>path.resolve(root,file)
const threeSource=path.dirname(require.resolve('three/src/Three.js'))
const native=resolve('three-native.js')
const code=`import * as T from 'three'
import {WebGPURenderer} from 'three/webgpu'
import {vehicleFinish,finishMoisture,rivalFinish} from './vehicle-finish.js'
import {createNativeCar} from './native-car.js'
import {applyNativePaintNodes} from './native-paint-nodes.js'
import {lampFinish} from './body-lamp-optics.js'
const errors=[],infos=[]
let active='start'
function trap(m){errors.push(active+' '+m)}
window.runPaint=async function(gpu){
const renderer=gpu?new WebGPURenderer({antialias:false}):new T.WebGLRenderer({antialias:false})
if(gpu){
 await renderer.init()
 const device=renderer.backend.device,create=device.createShaderModule
 device.addEventListener('uncapturederror',e=>trap(e.error.message))
 device.createShaderModule=function(desc){
   const label=active,module=create.call(this,desc)
   infos.push(module.getCompilationInfo().then(({messages})=>{
     for(const m of messages){if(m.type==='error')errors.push([label,m.lineNum,m.message,desc.code.split(String.fromCharCode(10))[m.lineNum-1]])}
   }))
   return module
 }
}else renderer.debug.onShaderError=(gl,pr,v,f)=>trap([gl.getShaderInfoLog(v),gl.getShaderInfoLog(f),gl.getProgramInfoLog(pr)].join(' '))
renderer.setSize(17,17)
const sc=new T.Scene(),cam=new T.PerspectiveCamera(40,1,.1,10)
cam.position.set(.06,.1,2);cam.lookAt(0,0,.4)
sc.background=new T.Color(0x444753)
const sun=new T.DirectionalLight(0xffd99a,1.9);sun.position.set(.1,.14,1)
const point=new T.PointLight(0x99bcff,2);point.position.set(-2,1.1,1)
sc.add(sun,point,new T.HemisphereLight(0xeaf2ff,0x695d56,.85))
const plane=new T.PlaneGeometry(1,1);plane.translate(0,0,.7)
plane.setAttribute('color',new T.Float32BufferAttribute(new Array(12).fill(1),3))
plane.setAttribute('windshieldUV',new T.Float32BufferAttribute(new Array(8).fill(.4),2))
plane.setAttribute('glassBorder',new T.Float32BufferAttribute(new Array(4).fill(0),1))
const mesh=new T.Mesh(plane);sc.add(mesh)
const target=gpu?new T.RenderTarget(17,17):new T.WebGLRenderTarget(17,17)
if(gpu){
 // Match native-renderer.js's workaround for the missing argument to
 // r170's transparent pass during compileAsync.
 const trans=renderer._renderTransparents
 renderer._renderTransparents=function(list,b,c,d,e){
   if(!Array.isArray(b))return trans.call(this,list,[],b,c,d)
   return trans.call(this,list,b,c,d,e)
 }
}
renderer.setRenderTarget(target)
const paint=color=>new T.MeshPhysicalMaterial({color,metalness:.47,roughness:.211,clearcoat:1,clearcoatRoughness:.091,side:T.DoubleSide})
const pane=(transparent,vertexColors=false)=>new T.MeshStandardMaterial({color:0x295069,metalness:.64,roughness:.119,opacity:.29,transparent,vertexColors,side:T.DoubleSide,depthWrite:!transparent,forceSinglePass:true})
function material(source,tier){
 if(!gpu)return source
 return applyNativePaintNodes(createNativeCar({source,renderer}),tier)
}
const p=paint(0xa00d00),p2=paint(0x0d00a0),g=pane(true,true),g2=pane(true),insert=pane(false)
vehicleFinish(p,g);vehicleFinish(p2,g2);vehicleFinish(paint(0xffffff),insert)
const wet=finishMoisture(p),wet2=finishMoisture(p2)
wet2.value=.92;wet2.mist.value=.67;wet2.spray.value.set([.8,.64])
const r=paint(0xff3611),r2=paint(0x123fcc);rivalFinish(r);rivalFinish(r2);r2.rivalVarnish.value=.9
const l=new T.MeshBasicMaterial({color:0xff3611,vertexColors:true}),l2=new T.MeshBasicMaterial({color:0xe6e6e6})
lampFinish(l,.6);lampFinish(l2,-.37)
const results={}
async function draw(name,mat){
 active=name;mesh.material=mat
 await renderer.compileAsync(sc,cam)
 // The first draw establishes Three's camera and light uniform bindings.
 renderer.render(sc,cam)
 renderer.render(sc,cam)
 const data=gpu?await renderer.readRenderTargetPixelsAsync(target,8,8,1,1):new Uint8Array(4)
 if(!gpu)renderer.readRenderTargetPixels(target,8,8,1,1,data)
 await Promise.all(infos)
 results[name]=Array.from(data.slice(0,4))
 if(errors.length)throw Error('shader compilation')
}
try{
 for(const tier of (gpu?[0,1,2]:[2])){
   const a=material(p,tier),b=material(p2,tier)
   await draw('paint'+tier,a);await draw('second'+tier,b);await draw('return'+tier,a)
   wet.value=.93;await draw('wet'+tier,a);wet.value=0
   const clone=p.clone();clone.vehicleFinish=p.vehicleFinish;clone.color.setHex(0x05b807)
   if(gpu){await draw('wing'+tier,material(clone,tier));await draw('revert'+tier,a)}
 }
 const g1=material(g),gx=material(g2),m=material(r),n=material(r2)
 await draw('glass',g1);await draw('glass2',gx);await draw('back',g1)
 wet.value=.93;wet.mist.value=.86;await draw('rain',g1)
 mesh.rotation.y=Math.PI;mesh.position.z=1.4;await draw('inner',g1);mesh.rotation.y=0;mesh.position.z=0
 wet.value=0;wet.mist.value=0
 const vertex=plane.getAttribute('color'),edge=plane.getAttribute('glassBorder')
 vertex.array.fill(.1);vertex.needsUpdate=true;await draw('smoke',g1)
 vertex.array.fill(1);vertex.needsUpdate=true
 edge.array.fill(.98);edge.needsUpdate=true;await draw('border',g1)
 edge.array.fill(0);edge.needsUpdate=true;await draw('reset',g1)
 await draw('opaque',material(insert));await draw('rival',m);await draw('rival2',n);await draw('rivalBack',m)
 await draw('lamp',material(l));await draw('lamp2',material(l2));await draw('lampBack',material(l))
}catch(e){trap(e.stack)}
await Promise.all(infos)
return {results,errors,n:infos.length}
}
`
const bundle=esbuild.buildSync({
  alias:{three:path.join(threeSource,'Three.js'),'three/src':threeSource,'three/addons':path.resolve(threeSource,'../examples/jsm'),
    'three/webgpu':native,'three/tsl':native},
  stdin:{contents:code,resolveDir:root},bundle:true,write:false,target:'es2022'
}).outputFiles[0].text

function verify({results:r,errors,n},gpu){
  assert.deepEqual(errors,[])
  if(gpu)assert.ok(n>0)
  for(const tier of (gpu?[0,1,2]:[2])){
    const base=r['paint'+tier]
    assert.ok(base[0]>base[2]&&r['second'+tier][2]>r['second'+tier][0])
    assert.deepEqual(r['return'+tier],base)
    if(tier)assert.notDeepEqual(r['wet'+tier],base)
    if(gpu){
      const wing=r['wing'+tier]
      assert.ok(wing[1]>wing[0]&&wing[1]>wing[2])
      assert.deepEqual(r['revert'+tier],base)
    }
  }
  assert.deepEqual(r.back,r.glass)
  assert.deepEqual(r.reset,r.glass)
  assert.notDeepEqual(r.glass,r.rain)
  assert.ok(r.inner[1]<r.rain[1]&&r.smoke[1]<r.glass[1]&&r.border[1]<r.glass[1])
  for(const key of ['rival','lamp']){
    assert.deepEqual(r[key+'Back'],r[key])
    assert.notDeepEqual(r[key],r[key+'2'])
  }
  console.log(gpu?'WebGPU':'WebGL 2',Object.keys(r).length,'draws passed',gpu?n+' modules':'')
  return r
}

async function sample(browser,gpu){
  const page=await browser.newPage(),errors=[]
  const url='http://localhost:38144/paint'
  await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<body></body>'}))
  await page.goto(url)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.addScriptTag({content:bundle})
  const test=await page.evaluate(g=>window.runPaint(g),gpu)
  await page.close()
  test.errors.push(...errors)
  return verify(test,gpu)
}
async function main(){
  const browser=await chromium.launch({channel:process.env.APEX_BROWSER||'msedge',headless:true,
    args:['--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--use-angle=swiftshader','--use-webgpu-adapter=swiftshader']})
  try{
    const gpu=await sample(browser,true),gl=await sample(browser,false)
    let peak=0
    for(const [name,channels] of Object.entries(gl))for(const [index,value] of channels.entries()){
      const difference=Math.abs(gpu[name][index]-value)
      assert.ok(difference<=3,name+' '+gpu[name]+' vs '+channels)
      peak=Math.max(peak,difference)
    }
    console.log('Maximum channel difference',peak,'/ 255')
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
