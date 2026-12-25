import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Color,MeshLambertMaterial,ShaderLib,Vector3} from 'three'
import {reliefProfile,surveyLighting,bindLandSun} from '../terrain-landform.js'
import {groundPosition,groundCover} from '../terrain-ground.js'
import {habitatFor,vegetationLight} from '../terrain-ecology.js'

test('Regional moisture preserves level ground and the sign of each slope in sun and rain',()=>{
  for(const id of ['PT','A02','A04']){
    const track={id},heading=habitatFor(track)[0]
    const plane=grade=>vegetationLight(track,{groundAt:(x,z)=>
      42-grade*(x*Math.sin(heading)+z*Math.cos(heading))})
    const level=plane(0),sunny=plane(.5),sheltered=plane(-.5)
    const base=new Color(.35,.46,.25)
    for(const wet of [false,true])for(let i=-16;i<=16;i++){
      const args=[37*i,-19*i,.32,wet],tone=base.clone()
      assert.equal(level(tone,...args),1)
      assert.ok(tone.equals(base))
      assert.ok(sunny(base.clone(),...args)<1)
      assert.ok(sheltered(base.clone(),...args)>1)
    }
  }
})

test('Survey relief preserves every benchmark, bounds the slope and joins across rows',()=>{
  const rows=[[1,3,2,9],[2,7,5,8],[8,17,10,5],[4,15,9,3]]
  const sample=reliefProfile({pitch:12,originX:1,originZ:1,rows})
  for(let row=0;row<4;row++)for(let col=0;col<4;col++){
    assert.equal(sample(12*(col-1),12*(row-1)),rows[row][col])
  }
  for(let row=0;row<3;row++)for(let col=0;col<3;col++){
    const corners=[rows[row][col],rows[row+1][col],rows[row][col+1],rows[row+1][col+1]]
    for(let z=0;z<=12;z++)for(let x=0;x<=12;x++){
      const level=sample(12*(col-1)+x,12*(row-1)+z)
      assert.ok(level>=Math.min(...corners)-1e-8&&level<=Math.max(...corners)+1e-8)
    }
  }
  const h=.0001
  for(const axis of [x=>sample(x,6),z=>sample(6,z)]){
    assert.ok(Math.abs((axis(h)-axis(0))/h-(axis(0)-axis(-h))/h)<.001)
  }
  assert.equal(sample(-1e3,1e3),rows[3][0])
})

function slopes({ridge=0,curvature=0,wet=false,distance=154}={}){
  const width=81,count=width*width,site=(count-1)/2,spacing=12
  const altitude=new Float32Array(count),landLight=new Uint8Array(4*count)
  altitude[site+7]=ridge
  altitude[site]=-curvature
  const paint=surveyLighting({track:{id:'A04'},wet,box:{min:{y:-20},max:{y:72}},
    altitude,width,spacing,distances:new Float32Array(count).fill(distance**2),
    sun:new Vector3(1,.25,0).normalize(),reach:700,landLight,occlude:true,stress:.5})
  const color=new Color(.2,.25,.17)
  paint(color,site,distance,0,.5,0,0,true)
  return {light:Array.from(landLight.subarray(site*4,site*4+4)),color}
}

test('Terrain screens the sun behind a ridge, with no second direct shadow in rain',()=>{
  assert.deepEqual(slopes().light,[0,0,0,255])
  assert.deepEqual(slopes({ridge:52}).light,[255,0,0,255])
  assert.equal(slopes({ridge:52,wet:true}).light[0],0)
  assert.deepEqual(slopes({ridge:52,distance:18}).light,[0,0,0,0])
  const valley=slopes({curvature:2}),crest=slopes({curvature:-2})
  assert.deepEqual(valley.light.slice(1,3),[255,0])
  assert.deepEqual(crest.light.slice(1,3),[0,255])
  assert.ok(valley.color.g<crest.color.g)
})

test('Ground lighting follows the scene sun, with a neutral fallback',()=>{
  const material=new MeshLambertMaterial(),scene={userData:{}}
  const sun=bindLandSun(material)
  material.onBeforeRender(null,scene)
  assert.equal(sun.w,0)
  scene.userData={sunOffset:new Vector3(0,3,4),sun:{intensity:5}}
  material.onBeforeRender(null,scene)
  assert.ok(Math.abs(sun.y-.6)<1e-6&&Math.abs(sun.z-.8)<1e-6)
  assert.equal(sun.w,1)
  scene.userData.sun.intensity=.1
  material.onBeforeRender(null,scene)
  assert.equal(sun.w,0)
  material.dispose()
})

test('A shared ground coordinate feeds rock, bank and cover, with vertex-only cloud projection',()=>{
  for(const wet of [false,true]){
    const material=new MeshLambertMaterial()
    const shader={...ShaderLib.lambert,uniforms:{}}
    groundPosition(shader)
    groundCover(material,{wet,soil:null,verge:false,stress:'.57',lightScene:{}})
    material.onBeforeCompile(shader)
    groundPosition(shader)
    for(const code of [shader.vertexShader,shader.fragmentShader]){
      assert.equal(code.split('varying vec3 groundPoint;').length,2)
    }
    assert.equal(shader.vertexShader.includes('cloudShade(position)'),!wet)
    assert.equal(shader.fragmentShader.includes('cloudBankMap'),false)
    assert.equal(shader.fragmentShader.includes('terrainCloud'),!wet)
    material.dispose()
  }
})
