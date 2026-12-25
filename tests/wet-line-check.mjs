import assert from 'node:assert/strict'
import {route,tracks} from '../catalog.js'
import {previewHydro,wetGrip} from '../tyres.js'

for(const id of ['IT','NL','MC','GB']){
  const path=route(tracks.find(track=>track.id===id))
  const settings={wet:true,wear:true}
  const wheel=Object.freeze({front:true,treadWidth:.292,load:3000,wear:.26,sidewallPressureKPa:205,pressureKPa:198,
    hydro:.35,hydroTarget:.28,water:.77,offset:-.76})
  const driver={speed:61,settings,path,yawRate:0}
  let peak=0
  for(let index=0;index<path.count;index+=13){
    const point=path.get(index),station=index*path.step
    for(const fraction of [-.86,-.32,0,.32,.86]){
      const side=fraction*(point.width??path.track.width)
      const preview=previewHydro(path,point,station,side,driver,wheel)
      const actual={...wheel}
      wetGrip(driver,actual,point,0,side,station)
      assert.equal(preview,actual.hydroTarget)
      assert.ok(preview>=0&&preview<=.54)
      const nextLap=previewHydro(path,point,station+path.track.length,side,driver,wheel)
      assert.ok(Math.abs(preview-nextLap)<1e-9)
      peak=Math.max(peak,preview)
    }
  }
  assert.ok(peak>0,id)
  driver.speed=5
  assert.equal(previewHydro(path,path.get(0),0,0,driver,wheel),0)
}
console.log('Wet racing line preview agrees with front tyre model without changing wheel state')
