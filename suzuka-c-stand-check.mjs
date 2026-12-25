import assert from 'node:assert/strict'
import {Color,Mesh,Raycaster,Scene,Vector3} from 'three'
import {cars,route,tracks} from './catalog.js'
import {suzukaSites} from './suzuka-sites.js'
import {addSuzukaSpectatorSites} from './suzuka-stands.js'

const path=route(tracks.find(t=>t.id==='JP'))
const site=suzukaSites(path.track).find(s=>s.label==='C')
const edge=site.span/2,back=-site.depth/2,y=10.65
const ivory=0xf8f7f0,navy=0x183d5f,red=0xbc002d
for(const quality of [.7,1.25])for(const wet of [false,true]){
  const scene=new Scene()
  addSuzukaSpectatorSites(scene,path,{quality,wet})
  const stand=scene.getObjectByName(site.id)
  const anchor=path.get(Math.round(site.station/path.step))
  scene.userData.fitWoodlandRoots((x,z)=>anchor.y+.012*(x-anchor.x)-.02*(z-anchor.z))
  stand.updateMatrixWorld(true)
  const g=stand.geometry,local=new Mesh(g,stand.material)
  assert.equal(stand.children.length,0,'no separate draws for the end panels')
  assert.equal(g.groups.length,0)
  assert.equal(stand.material,scene.getObjectByName('suzuka-D').material)
  const cast=(origin,direction,far=1.25)=>{
    const [hit]=new Raycaster(origin,direction,0,far).intersectObject(local,false)
    assert.ok(hit,'no gap through the marker or cloth')
    return new Color().fromBufferAttribute(g.attributes.color,hit.face.a).getHex()
  }
  const range=d=>{
    scene.userData.update({x:stand.position.x+d,z:stand.position.z})
    return Math.min(g.index.count,g.drawRange.count)
  }
  const far=range(240)
  for(const distance of [240,100,162,188]){
    const count=range(distance),close=quality>.8&&(distance===100||distance===162)
    assert.equal(count,close?g.index.count:far)
    for(const side of [-1,1]){
      const end=(v,z)=>cast(new Vector3(side*(edge+1),v,z),new Vector3(-side,0,0))
      const wing=(u,v)=>end(y+v,back+1.335-side*u)
      const front=u=>cast(new Vector3(side*(edge-1.28)+u,y,back+1),new Vector3(0,0,-1))
      assert.equal(wing(-.70,0),ivory,'outer C has a left stem')
      assert.equal(wing(.70,0),navy,'outer C opens to the right')
      assert.equal(front(-.70),ivory)
      assert.equal(front(.70),navy)
      assert.equal(wing(.89,.82),close?0x697780:navy,'hardware uses the crowd LOD')
      for(const [u,v,tint] of [[0,0,red],[.62,.08,red],[-.23,-.54,red],[0,.84,ivory],[-1.32,.55,ivory],[1.23,-.73,ivory]]){
        assert.equal(end(2.46+v,back+2.1-side*u),tint,'folded flag field')
      }
    }
  }
  // Use actual road tangents and the fitted stand transform. This isolates
  // occlusion by the stand itself from fencing and other scene geometry.
  for(const lead of [145,110,85]){
    const p=path.get(Math.round((site.station-lead)/path.step))
    const eye=stand.worldToLocal(new Vector3(p.x,p.y+1.14,p.z))
    const forward=stand.worldToLocal(new Vector3(p.x+p.rz,p.y+p.grade+1.14,p.z-p.rx)).sub(eye).normalize()
    const target=new Vector3(-edge-.178,y,back+1.335-.7).sub(eye).normalize()
    assert.ok(target.dot(forward)>.8,'marker lies ahead of the Turn 2 exit')
    assert.equal(cast(eye,target,170),ivory,'the stand does not hide its upstream C')
  }
  range(1000)
  assert.equal(stand.visible,false)
  const materials=new Set()
  scene.traverse(({geometry,material})=>{geometry?.dispose();if(material)materials.add(material)})
  for(const material of materials)material.dispose()
}
console.log('Suzuka C stand end markers, flag field and shared geometry LOD')

if(process.argv.includes('--full')){
  // Raycaster treats the transparent catch-net texture as an opaque sheet.
  // Skip translucent materials but keep alpha-tested tree geometry, including
  // whole foliage cards, as a conservative check for canopy obstruction.
  const noop=()=>{},gradient=()=>({addColorStop:noop})
  const blank=(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)})
  const context=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,createImageData:blank,
    measureText:()=>({width:21}),getImageData:(x,y,w,h)=>blank(w,h)},{get:(target,key)=>target[key]??noop})
  globalThis.document={createElement:()=>({getContext:()=>context})}
  const {racetrack}=await import('./world.js')
  for(const quality of [.8,2])for(const wet of [false,true]){
    const settings={quality,wet,race:false},scene=racetrack(path,settings)
    const stand=scene.getObjectByName(site.id)
    let views=0
    for(const lead of [145,110,85]){
      const index=Math.round((site.station-lead)/path.step),road=path.get(index)
      const sim={path,settings,car:cars[15],index,road,progress:index*path.step,x:road.x,y:road.y,z:road.z,yaw:road.yaw,clock:0,side:0,speed:48}
      scene.userData.resetTrackSignal(sim);scene.userData.update(sim);scene.updateMatrixWorld(true)
      const shapes=[]
      scene.traverseVisible(m=>{if(m.isMesh&&m.geometry?.attributes.position&&!m.material.transparent)shapes.push(m)})
      const aim=stand.localToWorld(new Vector3(-edge-.178,y,back+1.335-.7))
      for(const side of [-3,0,3])for(const height of [.78,1.22]){
        const eye=new Vector3(road.x+road.rx*side,road.y-road.bank*side+height,road.z+road.rz*side)
        const ray=new Raycaster(eye,aim.clone().sub(eye).normalize(),0,eye.distanceTo(aim)+.1)
        const hit=ray.intersectObjects(shapes,false)[0]
        assert.ok(hit?.object===stand,JSON.stringify({quality,wet,lead,side,height,obstacle:hit?.object.name}))
        assert.equal(new Color().fromBufferAttribute(stand.geometry.attributes.color,hit.face.a).getHex(),ivory)
        views++
      }
    }
    scene.userData.dispose?.()
    console.log({quality,wet,views})
  }
}
