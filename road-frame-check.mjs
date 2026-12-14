import assert from 'node:assert/strict'
import {cars,route,tracks} from './catalog.js'
import {roadContact} from './effects.js'
import {fitWheelbase,roadFrame} from './road-frame.js'

const car=cars[34]
const plane={deckHeight(index,east,south){return 3+.09*east+.17*south}}
for(const yaw of [0,.3,1.5,Math.PI,-2.7]){
  const position={x:0,y:3.008,z:0}
  const frame=fitWheelbase({forward:0,right:0},plane,0,position,yaw,car)
  assert.ok(Math.abs(frame.forward-(.09*Math.sin(yaw)-.17*Math.cos(yaw)))<1e-10)
  assert.ok(Math.abs(frame.right-(.09*Math.cos(yaw)+.17*Math.sin(yaw)))<1e-10)
  assert.ok(Math.abs(position.y-3.008)<1e-10)
  const original={...frame}
  fitWheelbase(frame,{deckHeight:()=>17},0,position,yaw,car)
  for(const field of Object.keys(original))assert.ok(Math.abs(frame[field]-original[field])<1e-10)
}

for(const [location,station] of [['US9',2465],['US5',3995],['BE',550],['MC',1333]]){
  const path=route(tracks.find(track=>track.id===location))
  const {roadHeight}=roadContact(path,2)
  const ground={deckHeight(index,east,south,base){return roadHeight(index,east,south,base+.009,null,true)-.009}}
  const turn=Math.round(station/path.step)
  let samples=0,peak=0
  for(const center of [0,turn])for(let offset=-12;offset<=12;offset++){
    const index=center+offset,point=path.get(index)
    const edge=(point.kerbMask&1?-1:1)*((point.width??path.track.width)-.21)
    for(const side of [-edge,0,edge])for(const slide of [0,.15,-.2]){
      const position={x:point.x+side*point.rx,y:point.y-side*point.bank+.008,z:point.z+side*point.rz}
      const yaw=point.yaw+slide,initial=position.y,frame=roadFrame(point,yaw,{})
      const grade=frame.forward
      fitWheelbase(frame,ground,index,position,yaw,car)
      assert.ok(Math.abs(frame.roll)<.65&&Math.abs(frame.pitch)<.65)
      assert.ok(Math.abs(position.y-initial)<.25)
      peak=Math.max(peak,Math.abs(position.y-initial))
      if(location==='US9'&&index===turn&&side===edge&&slide===0){
        assert.ok(frame.forward<grade-.04)
        console.log({grade,corkscrew:frame.forward})
      }
      samples++
    }
  }
  console.log({location,samples,peak})
}
