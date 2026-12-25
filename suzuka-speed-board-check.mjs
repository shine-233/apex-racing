import assert from 'node:assert/strict'
import {Scene,Mesh,Raycaster,Texture,Vector3} from 'three'
import {cars,route,tracks} from './catalog.js'
import {suzukaSites} from './suzuka-sites.js'
import {addSuzukaSpectatorSites} from './suzuka-stands.js'

for(const quality of [.7,1.25]){
  const scene=new Scene(),path=route(tracks.find(t=>t.id==='JP'))
  addSuzukaSpectatorSites(scene,path,{quality})
  scene.userData.fitWoodlandRoots(()=>0)
  for(const site of ['suzuka-T5-screen','suzuka-T11-screen']){
    const board=scene.getObjectByName(site)
    const display=board.getObjectByName(site+'-display')
    const speed=()=>display.userData.speed
    const siteData=suzukaSites(path.track).find(o=>o.id===site)
    const point=path.get(Math.round(siteData.station/path.step))
    const back=path.get(Math.round((siteData.station-46)/path.step))
    const front=new Vector3(0,0,1).applyQuaternion(board.quaternion)
    const view=new Vector3(back.x-board.position.x,0,back.z-board.position.z).normalize()
    const across=new Vector3(-point.rx*siteData.side,0,-point.rz*siteData.side)
    assert(front.dot(view)>=across.dot(view)-.02,'front faces approaching cars')
    assert.equal(board.children.length,1,'one LED draw per board')
    const structure=new Mesh(board.geometry,board.material)
    const down=(x,z)=>new Raycaster(new Vector3(x,3.97,z),new Vector3(0,-1,0),0,3.96).intersectObject(structure)[0]
    const deck=down(1,-.95),rung=down(-5.05,-.87)
    if(quality>.8){
      assert(Math.abs(deck.point.y-2.725)<.001,'rear walkway under the screen')
      assert(Math.abs(rung.point.y-2.725)<.04,'top rung reaches the landing')
    }else assert(!deck&&!rung,'distant detail omitted on low settings')
    const sim={x:board.position.x,z:board.position.z,speed:55,clock:2}
    const update=()=>scene.userData.update(sim)
    update();assert.equal(speed(),'198');assert.equal(display.userData.signal,'KM/H')
    const version=display.geometry.index.version
    update();assert.equal(display.geometry.index.version,version,'no redundant index upload')
    for(const [signal,text] of [['yellow','YELLOW'],['doubleYellow','2 YELLOW'],['green','GREEN'],['blue','BLUE'],['nextSlow','NEXT 80'],['slow80','SLOW 80']]){
      sim.trackSignal=signal;update();assert.equal(display.userData.signal,text)
      const geometry=display.geometry
      assert(geometry.drawRange.count>0&&geometry.drawRange.start+geometry.drawRange.count<=geometry.index.count)
    }
    assert.equal(speed(),'','a visible limit is never shown as the current speed')
    assert(display.userData.overLimit)
    const more=display.geometry.drawRange.count
    sim.speed=80/3.6;update();assert(!display.userData.overLimit)
    assert(display.geometry.drawRange.count<more,'remove overspeed markers immediately at the limit')
    sim.speed=55;sim.trackSignal='nextSlow';update();assert(!display.userData.overLimit)
    sim.trackSignal='';update();assert.equal(speed(),'198')
    sim.trackSignal='yellow';sim.cautionAt=()=> 'fullCourse';sim.speed=10;update()
    assert.equal(display.userData.signal,'FCY');assert.equal(speed(),'198')
    sim.clock=2.11;update();assert.equal(speed(),'36')
    sim.trackSignal='chequered';update();assert.equal(display.userData.signal,'finish')
    sim.trackSignal='';sim.finished=true;update();assert.equal(display.userData.signal,'finish')
    const flag=new Mesh(display.geometry,display.material)
    const hit=x=>new Raycaster(new Vector3(x,7.14,.3),new Vector3(0,0,-1)).intersectObject(flag).length
    assert(hit(-4.18)>0&&hit(-3.55)===0)
    sim.finished=false;sim.clock=0;sim.speed=-15;update();assert.equal(speed(),'54')
    sim.speed=NaN;update();assert.equal(speed(),'---')
    sim.x+=240;update();assert.equal(speed(),'---')
    sim.x+=60;update();assert.equal(speed(),'');assert(board.visible&&!display.visible)
    const illuminated=x=>new Raycaster(new Vector3(x,4,.3),new Vector3(0,0,-1)).intersectObject(flag).length>0
    sim.trackSignal='doubleYellow';update();assert(display.visible)
    assert(illuminated(-3)&&illuminated(3)&&!illuminated(0),'two separated warnings')
    sim.trackSignal='yellow';sim.cautionAt=undefined;update();assert(illuminated(0))
    sim.trackSignal='slow80';update();assert.equal(display.userData.signal,'SLOW 80')
    assert(display.geometry.drawRange.count<=display.geometry.index.count)
    sim.x-=60;sim.speed=0;update();assert.equal(speed(),'')
    sim.trackSignal='';sim.x-=240;update();assert.equal(speed(),'0')
  }
  const materials=new Set()
  scene.traverse(o=>{o.geometry?.dispose();if(o.material)materials.add(o.material)})
  for(const m of materials)m.dispose()
}

// Install venue and race control in the same order as world.js. Feeding an
// already-resolved flag directly to the display cannot catch a one-frame lag.
const noop=()=>{},gradient=()=>({addColorStop:noop})
const blank=(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)})
const context=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,createImageData:blank,
  measureText:()=>({width:21}),getImageData:(x,y,w,h)=>blank(w,h)},{get:(target,key)=>target[key]??noop})
globalThis.document={createElement:()=>({getContext:()=>context})}
const {trackside}=await import('./trackside.js')
const scene=new Scene(),settings={quality:.8,wet:false,race:false}
const path=route(tracks.find(t=>t.id==='JP'))
addSuzukaSpectatorSites(scene,path,settings)
const textures=Array.from({length:3},()=>new Texture())
trackside(scene,path,settings,textures)
for(const {station,id} of suzukaSites(path.track).filter(site=>site.type==='screen')){
  const index=Math.round((station-32)/path.step),road=path.get(index)
  const sim={path,settings,road,index,progress:station-32,x:road.x,y:road.y,z:road.z,yaw:road.yaw,side:0,speed:35,clock:0,car:cars[15]}
  const display=scene.getObjectByName(id+'-display')
  scene.userData.resetTrackSignal(sim);scene.userData.update(sim)
  assert.equal(display.userData.signal,'KM/H')
  sim.impact=.6;sim.clock=.125;scene.userData.update(sim)
  assert.equal(sim.trackSignal,'yellow')
  assert.equal(display.userData.signal,'YELLOW','display matches the initial caution frame')
  sim.impact=0;sim.clock=10;scene.userData.update(sim)
  assert.equal(sim.trackSignal,'')
  assert.equal(display.userData.signal,'KM/H','display clears on the release frame')
}
scene.userData.dispose?.()
for(const texture of textures)texture.dispose()
