import assert from 'node:assert/strict'
import {Drive} from './drive.js'
import {cars,route,tracks} from './catalog.js'

// Two starts with the same opponents, only the player's brake balance changes.
// Alternate pure bias edits and presets that also change pressure / alignment.
function compare(car,track,wet,steps,extra){
  const path=route(track)
  function grid(settings){
    const game=new Drive(path,car,{race:true,rivalsCount:9,wet,damage:true,wear:true,...settings})
    game.clock=12
    game.limits.fill(23)
    for(const [i,r] of game.rivals.entries())Object.assign(r,{distance:100+22*i,speed:50,plan:25,target:r.side})
    return game
  }
  const stock=grid({}),custom=grid(extra)
  assert.notEqual(stock.brakeBias,custom.brakeBias)
  const compareRivals=()=>{
    for(const [i,rival] of stock.rivals.entries()){
      const other=custom.rivals[i]
      assert.equal(other.setup.brakeOffset,0)
      assert.equal(other.brakeBias,rival.brakeBias)
      assert.equal(other.distance,rival.distance)
      assert.equal(other.speed,rival.speed)
      for(const [corner,wheel] of rival.wheels.entries()){
        const peer=other.wheels[corner]
        assert.equal(peer.forceLong,wheel.forceLong)
        assert.equal(peer.brakeTemp,wheel.brakeTemp)
        assert.equal(peer.wear,wheel.wear)
      }
    }
  }
  compareRivals()
  for(let i=0;i<steps;i++)for(const game of [stock,custom]){
    game.clock+=1/120
    game.updateOpponents(1/120)
  }
  compareRivals()
}
for(const [i,car] of cars.entries()){
  const preset=i%2?{brakeBias:10}:{brakeBias:-10,tyreFrontKPa:8,rearCamber:.5}
  compare(car,tracks[i%tracks.length],i%4<2,2,preset)
}
for(const wet of [false,true])for(const brakeBias of [-10,10]){
  compare(cars[15],tracks.find(t=>t.id==='IT'),wet,220,{brakeBias})
}
