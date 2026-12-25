import assert from 'node:assert/strict'
import {cars,route,tracks} from './catalog.js'
import {Drive} from './drive.js'
import {raceSpotter} from './race-spotter.js'

// Use a straight stretch on the existing Monza layout. Drive owns the
// rivals and advances their steering, wheel loads and contact resolution.
// Seed a repeatable formation at the start of each fixed step, leaving
// the rendering consumer idle for several tenths of a second at a time.
const path=route(tracks.find(track=>track.id==='IT'))
const dt=1/120
for(const wet of [false,true]){
  const game=new Drive(path,cars[15],{race:true,raceLaps:4,rivalsCount:2,
    wet,sound:true,spotterAudio:true,damage:false})
  const [first,second]=game.rivals
  const side=game.car.width*1.38
  let step=0
  function formation(count,a,b){
    for(let tick=0;tick<count;tick++){
      const station=Math.floor((144+step*dt*25)/path.step)
      const road=path.get(station),distance=station*path.step
      // Drive.reset writes into its road sample. Never give it a route vertex.
      Object.assign(game.road,road)
      Object.assign(game,{started:true,clock:20+step*dt,progress:distance,
        x:road.x,y:road.y,z:road.z,yaw:road.yaw,yawRate:0,lat:0,side:0,speed:25})
      for(const [rival,lane,remote] of [[first,a,75],[second,b,130]]){
        Object.assign(rival,{distance:distance+(lane?0:remote),speed:25,side:lane*side,
          sideSpeed:0,heading:0,target:lane*side,plan:100,yawRate:0})
      }
      game.updateOpponents(dt)
      step++
    }
  }
  formation(1,0,0)
  assert.equal(raceSpotter(game,true),0)
  formation(40,-1,1)
  assert.equal(raceSpotter(game,true),3,'fixed steps confirm both sides during one long render')
  assert.equal(raceSpotter(game,true),0,'repeated reads consume no new observation')
  formation(48,0,0)
  formation(16,-1,0)
  formation(4,0,-1)
  assert.equal(raceSpotter(game,true),0,'pending cue expired when the first car left')
  formation(10,0,-1)
  assert.equal(raceSpotter(game,true),1,'replacement car confirmed independently')
  game.settings.spotterAudio=false
  formation(1,0,-1)
  game.settings.spotterAudio=true
  formation(16,0,-1)
  assert.equal(raceSpotter(game,true),0,'reopening starts a new observation')
  formation(13,0,-1)
  assert.equal(raceSpotter(game,true),1)
  formation(15,1,-1)
  const station=path.get(Math.floor((144+(step-1)*dt*25)/path.step))
  const before=station.z
  game.reset(true)
  assert.equal(station.z,before,'reset preserves the shared circuit geometry')
  formation(1,1,0)
  assert.equal(raceSpotter(game,true),0,'a respawn discards an undelivered cue')
  formation(13,1,0)
  assert.equal(raceSpotter(game,true),2)
  game.finished=true
  assert.equal(raceSpotter(game,true),0)
}
