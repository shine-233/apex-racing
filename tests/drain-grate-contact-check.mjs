import assert from 'node:assert/strict'
import {route,tracks} from '../catalog.js'
import {drainGrate,drainGrateShare} from '../monza-drainage.js'
import {circuitGrate,groundGrip,roadProfile,wheelRoad} from '../tyres.js'

for(const id of ['IT','NL']){
  const path=route(tracks.find(track=>track.id===id)),site=circuitGrate(path)
  assert.ok(site,id+' has a rendered drain and a contact patch')
  const edge=site.shoulder,width=.27,contactLength=.16
  const row=path.get(site.index),across=site.side*(row.width+edge)
  const share=(station,side=across,margin=edge,distance=0)=>drainGrateShare(path,station,side,margin,width,contactLength,distance)
  assert.equal(share(site.station),1)
  assert.equal(share(site.station+path.track.length),1)
  assert.equal(share(site.station,-across),0)
  assert.equal(share(site.station,across,edge+drainGrate.halfWidth+.14),0)
  assert.ok(Math.abs(share(site.station,across,edge+drainGrate.halfWidth)-.5)<1e-8)
  assert.equal(share(site.station+5),0)
  assert.ok(share(site.station,across,edge,6)<.5)

  const wheel={treadWidth:width,contactLength,load:1600,staticLoad:1600}
  const sim={path,settings:{wet:false},car:{type:'F'},speed:20}
  const contact=(station,margin)=>{
    const local=wheelRoad(path,row,station,wheel)
    roadProfile(wheel,path,local,margin,station,sim.speed,site.side*(local.width+margin))
    return groundGrip(sim,wheel)
  }
  const dry=contact(site.station,edge)
  assert.ok(wheel.grateShare>.6)
  sim.settings.wet=true
  assert.ok(contact(site.station,edge)<dry)
  assert.equal(contact(site.station,-1),1)
  assert.equal(wheel.grateShare,0)
}
