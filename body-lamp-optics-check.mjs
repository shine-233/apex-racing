import assert from 'node:assert/strict'
import {Color,MathUtils,ShaderLib,Vector3} from 'three'
import {cars} from './catalog.js'
import {vehicle,dispose} from './models.js'
import {deformation} from './crumple.js'
import {lampShader} from './body-lamp-optics.js'

// Three builds the real WGSL graph without opening a window or a GPU device.
globalThis.self??=globalThis
globalThis.navigator??={userAgent:''}
const context=new Proxy({createImageData:(width,height)=>({data:new Uint8ClampedArray(width*height*4)}),createRadialGradient:()=>({addColorStop(){}})},{get:(target,name)=>target[name]??(()=>{})})
globalThis.document={createElement:()=>({getContext:()=>context})}
const G=await import('three/webgpu')
const {createNativeCar}=await import('./native-car.js')
const renderer=new G.WebGPURenderer({canvas:{width:800,height:450,style:{},addEventListener(){},removeEventListener(){}}})
const camera=new G.PerspectiveCamera(64,16/9,.1,120),scene=new G.Scene()
const bodyOf=s=>s.slice(s.indexOf('{')).replaceAll('vec3f','vec3').replace(/\b(float|vec3|let) /g,'')
assert.equal(bodyOf(lampShader(true)),bodyOf(lampShader(false)))
let programs=0
function compile(mesh,damaged){
  const source=mesh.material,shader={...ShaderLib.basic,uniforms:{}}
  source.onBeforeCompile(shader,{})
  assert.equal(shader.uniforms.lampSpan.value,source.userData.lampOptics)
  assert.match(shader.vertexShader,/normalMatrix\*normal,position.z/)
  assert.ok(shader.fragmentShader.includes(lampShader()))
  const optics=shader.fragmentShader.lastIndexOf('roadLampLens(')
  assert.ok(optics>shader.fragmentShader.indexOf('#include <color_fragment>'))
  const modulation=shader.fragmentShader.lastIndexOf('lensPower*')
  assert.equal(modulation>0,damaged)
  assert.ok(modulation<optics)
  const material=createNativeCar({source,renderer})
  const builder=renderer.backend.createNodeBuilder(new G.Mesh(mesh.geometry,material),renderer)
  builder.scene=scene;builder.camera=camera;builder.build()
  assert.equal(builder.fragmentShader.match(/roadLampLens/g)?.length,2)
  assert.ok(builder.fragmentShader.includes('0.456411'))
  assert.ok(builder.fragmentShader.includes('0.783538'))
  assert.ok(builder.fragmentShader.includes('cameraViewMatrix'))
  assert.equal(builder.vertexShader.includes('panelRest'),damaged)
  material.dispose()
  programs++
}

const point=new Vector3(),axis=new Vector3(),eye=new Vector3()
const chase=new Vector3(0,2.42,6.85)
const garage=new Vector3(Math.sin(-.94)*Math.cos(.23),Math.sin(.23),-Math.cos(-.94)*Math.cos(.23))
const tail=new Color(0xb40916),running=new Color(0xe51b22),brake=new Color(0xff3611),head=new Color(0xf3feff)
const totals={rear:0,front:0,darkRed:0,positionRed:0,brakeRed:0,headRed:0}
// Independent estimates in linear light, sampled on model vertices. These
// are camera directions, not rasterized visibility or screen brightness.
function estimate(mesh,camera,front){
  const {position,normal}=mesh.geometry.attributes,span=mesh.material.userData.lampOptics
  let low=Infinity,high=-Infinity,count=0
  for(let i=0;i<position.count;i++){
    point.fromBufferAttribute(position,i)
    if(point.z*span<.36)continue
    eye.subVectors(camera,point).normalize()
    axis.fromBufferAttribute(normal,i)
    axis.divideScalar(Math.sqrt(Math.max(.00001,axis.lengthSq())))
    const angle=Math.abs(eye.dot(axis)),focus=angle*angle,y=eye.negate().reflect(axis).y
    const sky=MathUtils.smoothstep(y,-.18,.45),band=1-MathUtils.smoothstep(Math.abs(y-.28),.02,.24)
    const specular=.73*(.042+.26*(1-angle)**5)*(.045+.62*sky+1.23*band)
    const beam=(front?.76:.68)+.45*focus
    const dark=tail.r*(.135+.145*focus+.12*sky)+specular
    const lit=(front?head.r:running.r)*beam+specular
    const stop=brake.r*(beam+.49+.25*focus)+specular
    assert.ok(Number.isFinite(lit)&&lit>dark&&stop>lit)
    if(front){totals.front++;totals.headRed+=lit}
    else{totals.rear++;totals.darkRed+=dark;totals.positionRed+=lit;totals.brakeRed+=stop}
    low=Math.min(low,front?lit:dark);high=Math.max(high,front?lit:dark);count++
  }
  assert.ok(count&&high-low>.0001,'lens shows no angular variation')
}

const focus=[33,34,15,40,6]
const batch=process.argv.includes('--all')?cars.filter(car=>car.type!=='F'):focus.map(id=>cars[id])
for(const low of [false,true])for(const car of batch){
  const rig=vehicle(car,0x413231,low),body=rig.body
  const front=body.children.find(m=>m.material?.userData.raceHeadLens)
  const rear=body.children.find(m=>m.material===body.userData.stopLens)
  assert.equal(rear.material.userData.lampOptics,1/car.length)
  assert.equal(front.material.userData.lampOptics,-1/car.length)
  assert.ok(rear.material.isMeshBasicMaterial&&rear.material.color.equals(tail))
  assert.ok(front.material.isMeshBasicMaterial&&front.material.color.equals(head))
  estimate(rear,chase,false)
  estimate(front,garage.clone().multiplyScalar(car.length*1.4).add(new Vector3(0,car.height*.5,0)),true)
  rig.setRearPositionLights(1);assert.ok(rear.material.color.equals(running))
  rig.animate(0,0,true,null);assert.ok(rear.material.color.equals(brake))
  if(focus.includes(car.id)){
    compile(front,false);compile(rear,false)
    const dents=deformation(body,car)
    dents.dent({front:.84,rear:.8,left:.52,right:.69,total:1,corners:[.95,.81,.79,.95]})
    compile(front,true);compile(rear,true)
    dents.restore();compile(rear,false)
  }
  dispose(rig.root)
  await Promise.resolve()
}
const formula=vehicle(cars[1],0x123456,true)
assert.equal(formula.body.userData.stopLens.userData.lampOptics,undefined)
dispose(formula.root)
for(const key of ['darkRed','positionRed','brakeRed','headRed'])totals[key]=Math.round(1000*totals[key]/(key==='headRed'?totals.front:totals.rear))/1000
assert.ok(totals.darkRed<tail.r*.5&&totals.brakeRed>1&&totals.positionRed<totals.brakeRed*.7)
console.log({pairs:batch.length,programs,...totals})
