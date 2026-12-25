import {sampleRaceTraffic} from '../race-spotter-sampling.js'
import {recordNearby,liveTraffic} from '../lap-results.js'
import assert from 'node:assert/strict'
import {raceSpotter,sampleRaceSpotter,updateSpotter} from '../race-spotter.js'
const state=[]
assert.equal(updateSpotter(state,0,1),0)
assert.equal(updateSpotter(state,.09,1),0)
assert.equal(updateSpotter(state,.1,1),1,'left car after confirmation')
assert.equal(updateSpotter(state,.3,3),0)
assert.equal(updateSpotter(state,.4,3),2,'right cue is independent')
assert.equal(updateSpotter(state,.5,2),0)
assert.equal(updateSpotter(state,.7,3),0,'brief loss does not rearm left')
assert.equal(updateSpotter(state,.8,2),0)
assert.equal(updateSpotter(state,.98,2),0)
assert.equal(updateSpotter(state,1.15,2),0)
assert.equal(updateSpotter(state,1.2,3),0)
assert.equal(updateSpotter(state,1.3,3),1,'left rearms after sustained clear space')
const both=[]
assert.equal(updateSpotter(both,0,3),0)
assert.equal(updateSpotter(both,.1,3),3)

const road={x:0,y:0,z:0,rx:1,rz:0,yaw:0,width:6}
const car={width:2,length:4.4,height:1.3}
const rival=(side,height=0)=>({road:{...road,y:height},side,distance:200,car})
const sim={settings:{race:true},started:true,finished:false,reversing:false,
  clock:0,resetSerial:1,x:0,y:0,z:0,yaw:0,side:0,road,car,progress:200,
  path:{track:{length:1400}},rivals:[rival(-2.4),rival(2.4,6)]}
function spot(time,enabled=true){sim.clock=time;return raceSpotter(sim,enabled)}
assert.equal(spot(0),0)
assert.equal(spot(.1),1,'bridge traffic does not trigger the right cue')
sim.rivals.push(rival(2.4))
assert.equal(spot(.2),0)
assert.equal(spot(.3),2,'same-road traffic triggers the right cue')
assert.equal(spot(.31,false),0)
assert.equal(spot(.4),0)
assert.equal(spot(.5),3)
sim.reversing=true
assert.equal(spot(.6),0)
sim.reversing=false
assert.equal(spot(.7),0)
sim.resetSerial++
assert.equal(spot(.8),0)
assert.equal(spot(.9),3)
sim.finished=true
assert.equal(spot(1),0)

sim.finished=false
assert.equal(spot(1.1),0)
assert.equal(spot(1.7),0,'a gap cannot complete a pending cue')
assert.equal(spot(1.8),3)
assert.equal(spot(2.3),0,'a cue needs a new observation window after a gap')
sim.path={track:{length:1400}}
assert.equal(spot(2.4),0,'an equally long replacement route clears pending proximity')
assert.equal(spot(2.5),3)
sim.path.track.length=Infinity
assert.equal(spot(2.6),0)
sim.path.track.length=1400
assert.equal(spot(2.7),0,'invalid route state clears active proximity')
assert.equal(spot(2.8),3)
assert.equal(spot(-1),0)
assert.equal(spot(0),0)
assert.equal(spot(.1),3)

// A hitch during side-by-side racing must neither repeat an existing alert nor
// count as observation time for a newly approaching car on the opposite side.
const stint=[]
assert.equal(updateSpotter(stint,0,1),0)
assert.equal(updateSpotter(stint,.1,1),1)
assert.equal(updateSpotter(stint,.2,3),0)
assert.equal(updateSpotter(stint,.55,3),0)
assert.equal(updateSpotter(stint,.64,3),0)
assert.equal(updateSpotter(stint,.65,3),2)
assert.equal(updateSpotter(stint,.02,3),0,'clock rollback starts a new session')
assert.equal(updateSpotter(stint,.12,3),3)
assert.equal(updateSpotter(stint,NaN,3),0)
assert.equal(updateSpotter(stint,.13,3),0)
assert.equal(updateSpotter(stint,.23,3),3,'invalid clocks release stale latches')
assert.equal(spot(.6),0)
assert.equal(spot(.7),0,'both cars still alongside after the hitch')
sim.rivals=[]
assert.equal(spot(.8),0)
assert.equal(spot(.99),0)
assert.equal(spot(1.16),0)
sim.rivals=[rival(-2.4)]
assert.equal(spot(1.18),0)
assert.equal(spot(1.28),1,'a cleared side can warn again after a hitch')

// A single clear sample followed by a long stall is not a confirmed gap.
// Both flanks were busy. Only the left flank gets sustained clear samples.
{
  const state=[]
  assert.equal(updateSpotter(state,0,3),0)
  assert.equal(updateSpotter(state,.1,3),3)
  assert.equal(updateSpotter(state,.2,0),0)
  assert.equal(updateSpotter(state,.81,0),0)
  assert.equal(updateSpotter(state,.91,2),0)
  assert.equal(updateSpotter(state,1.02,2),0)
  assert.equal(updateSpotter(state,1.16,2),0)
  assert.equal(updateSpotter(state,1.17,3),0)
  assert.equal(updateSpotter(state,1.27,3),1)
}


// Missing player positions must not falsely clear a latched flank.
{
  const game={...sim,clock:0,x:0,z:0,progress:200,rivals:[rival(-2.4)]}
  const sample=(clock,x=0)=>{game.clock=clock;game.x=x;return raceSpotter(game,true)}
  assert.equal(sample(0),0)
  assert.equal(sample(.08,NaN),0)
  assert.equal(sample(.11),0)
  assert.equal(sample(.21),1)
  assert.equal(sample(.22,NaN),0)
  assert.equal(sample(.42,NaN),0)
  assert.equal(sample(.62,NaN),0)
  assert.equal(sample(.65),0)
  assert.equal(sample(.75),0)
  assert.equal(sample(.03,NaN),0)
  assert.equal(sample(.04),0)
  assert.equal(sample(.14),1)
}

// A missing rival does not rearm a cue for that flank, or suppress a
// simultaneous valid vehicle entering the opposite side of the player.
{
  const hidden=rival(-2.4),other=rival(2.4)
  const game={...sim,clock:0,x:0,z:0,progress:200,rivals:[hidden]}
  const sample=clock=>{game.clock=clock;return raceSpotter(game,true)}
  assert.equal(sample(0),0)
  assert.equal(sample(.1),1)
  hidden.distance=NaN
  game.rivals.push(other)
  assert.equal(sample(.15),0)
  assert.equal(sample(.25),2)
  assert.equal(sample(.45),0)
  assert.equal(sample(.55),0)
  hidden.distance=200
  assert.equal(sample(.6),0)
  assert.equal(sample(.7),0)
  game.rivals=[other]
  assert.equal(sample(.8),0)
  assert.equal(sample(1),0)
  assert.equal(sample(1.15),0)
  game.rivals.push(hidden)
  assert.equal(sample(1.2),0)
  assert.equal(sample(1.3),1)
}

// An untracked car with missing telemetry cannot freeze a different
// driver's confirmed departure. A known car affects its own flank only.
{
  const left=rival(-2.4),right=rival(2.4),remote=rival(0)
  remote.distance=NaN
  const game={...sim,clock:0,x:0,z:0,progress:200,rivals:[left,right,remote]}
  const sample=clock=>{game.clock=clock;return raceSpotter(game,true)}
  assert.equal(sample(0),0)
  assert.equal(sample(.1),3)
  left.distance=NaN
  game.rivals=[left,remote]
  assert.equal(sample(.2),0)
  assert.equal(sample(.4),0)
  assert.equal(sample(.55),0)
  left.distance=200
  game.rivals=[left,remote,right]
  assert.equal(sample(.56),0)
  assert.equal(sample(.66),2)
  game.rivals=[remote,right]
  assert.equal(sample(.8),0)
  left.distance=NaN
  game.rivals=[left,remote,right]
  assert.equal(sample(1),0)
  assert.equal(sample(1.15),0)
  left.distance=200
  assert.equal(sample(1.18),0)
  assert.equal(sample(1.28),1)
}

// A non-finite heading is unknown near the player. Valid positions still
// prove a rival has left when it travels well outside the local corridor.
for(const source of ['player','rival','road']){
  const left=rival(-2.4),right=rival(2.4)
  const game={...sim,clock:0,x:0,z:0,progress:200,rivals:[left]}
  const sample=clock=>{game.clock=clock;return raceSpotter(game,true)}
  const yaw=value=>{
    if(source==='player')game.yaw=value
    else if(source==='rival')left.heading=value
    else left.road.yaw=value
  }
  assert.equal(sample(0),0)
  assert.equal(sample(.1),1)
  yaw(NaN)
  game.rivals.push(right)
  assert.equal(sample(.2),0)
  assert.equal(sample(.3),source==='player'?0:2)
  assert.equal(sample(.5),0)
  assert.equal(sample(.6),0)
  yaw(0)
  assert.equal(sample(.7),0)
  assert.equal(sample(.8),source==='player'?2:0)
  yaw(Infinity)
  left.distance=340;left.road.z=-140
  assert.equal(sample(.9),0)
  assert.equal(sample(1.1),0)
  assert.equal(sample(1.25),0)
  yaw(0)
  left.distance=200;left.road.z=0
  assert.equal(sample(1.26),0)
  assert.equal(sample(1.36),1)
}

// Older recordings may contain only the track tangent.
{
  const right=rival(2.4)
  delete right.road.yaw
  const game={...sim,clock:0,x:0,z:0,progress:200,rivals:[right]}
  assert.equal(raceSpotter(game,true),0)
  game.clock=.1
  assert.equal(raceSpotter(game,true),2)
}

// The spotter must have its own narrow edge hysteresis even with a hidden
// map. A map sample from before enabling the cue must not prime a new cue.
for(const sign of [-1,1]){
  const vehicle=rival(sign*2.4)
  const game={...sim,clock:0,x:0,z:0,yaw:0,progress:200,rivals:[vehicle]}
  const sample=(clock,side,enabled=true)=>{
    game.clock=clock
    vehicle.side=sign*side
    return raceSpotter(game,enabled)
  }
  assert.equal(sample(0,2.4),0)
  assert.equal(sample(.06,4.1),0)
  assert.equal(sample(.1,4.1),sign<0?1:2)
  assert.equal(sample(.15,4.1,false),0)
  assert.equal(sample(.2,4.1),0)
  assert.equal(sample(.3,4.1),0)
  assert.equal(sample(.4,2.4),0)
  assert.equal(sample(.72,4.1),0)
  assert.equal(sample(.83,4.1),0)
  assert.equal(sample(.9,2.4),0)
  assert.equal(sample(1,2.4),sign<0?1:2)
}
// Looking at the standings can prime the map's wider exit envelope. It
// cannot make the spotter report a fresh approach at that same distance.
for(const sign of [-1,1]){
  const vehicle=rival(sign*4.1)
  const game={...sim,clock:0,x:0,z:0,yaw:0,progress:200,rivals:[vehicle]}
  const direction=sign<0?'左侧并排':'右侧并排'
  const sample=clock=>{game.clock=clock;return raceSpotter(game,true)}
  recordNearby(game,vehicle,direction)
  assert.equal(liveTraffic(game,vehicle,1400).direction,direction)
  assert.equal(sample(0),0)
  assert.equal(sample(.1),0)
  vehicle.side=sign*2.4
  assert.equal(sample(.15),0)
  game.rivals=[]
  assert.equal(sample(.18),0)
  game.rivals=[vehicle]
  vehicle.side=sign*4.1
  assert.equal(sample(.19),0)
  assert.equal(sample(.3),0)
  vehicle.side=sign*2.4
  assert.equal(sample(.35),0)
  assert.equal(sample(.45),sign<0?1:2)
  vehicle.side=sign*4.1
  game.path={track:{length:1400}}
  recordNearby(game,vehicle,direction)
  assert.equal(sample(.5),0)
  assert.equal(sample(.6),0)
}

// Require one continuous sighting, even if two consecutive short passes
// happen to occupy the same side. Once latched, keep the direction quiet
// through a handover and a change of ordering within the rival array.
for(const sign of [-1,1]){
  const first=rival(sign*2.4),second=rival(sign*2.5)
  const game={...sim,clock:0,x:0,z:0,yaw:0,progress:200,rivals:[first]}
  const sample=(clock,...rivals)=>{game.clock=clock;game.rivals=rivals;return raceSpotter(game,true)}
  assert.equal(sample(0,first),0)
  assert.equal(sample(.07,second),0)
  assert.equal(sample(.1,second),0)
  assert.equal(sample(.16,first,second),0)
  assert.equal(sample(.17,second,first),sign<0?1:2)
  assert.equal(sample(.2,first),0)
  assert.equal(sample(.31,first),0)
  assert.equal(sample(.45),0)
  assert.equal(sample(.64),0)
  assert.equal(sample(.81),0)
  assert.equal(sample(.9,second),0)
  second.distance=NaN
  assert.equal(sample(.95,second,first),0)
  second.distance=200
  assert.equal(sample(1,second,first),0)
  assert.equal(sample(1.05,second),0)
  assert.equal(sample(1.1,second),sign<0?1:2)
}

// A long rendered frame can contain many uninterrupted fixed positions.
// Deliver current flanks once, dropping the ones that have already cleared.
for(const sign of [-1,1]){
  const vehicle=rival(sign*2.4)
  const create=()=>({...sim,settings:{race:true,sound:true,spotterAudio:true},clock:0,
    x:0,z:0,yaw:0,progress:200,rivals:[]})
  for(const reason of ['active','depart','reset','disable','lost','rewind','hitch','finish','swap']){
    const game=create()
    assert.equal(raceSpotter(game,true),0)
    game.rivals.push(vehicle)
    for(let frame=1;frame<=36;frame++){
      game.clock=frame/120
      sampleRaceSpotter(game)
    }
    if(reason==='depart')game.rivals=[]
    if(reason==='reset')game.resetSerial++
    if(reason==='disable'){
      game.settings.spotterAudio=false
      sampleRaceSpotter(game)
      game.settings.spotterAudio=true
    }
    if(reason==='lost')game.x=NaN
    if(reason==='rewind')game.clock=.05
    if(reason==='hitch')game.clock=1
    if(reason==='finish')game.finished=true
    if(reason==='swap')game.rivals=[rival(-sign*2.4)]
    assert.equal(raceSpotter(game,true),reason==='active'?(sign<0?1:2):0,reason)
    assert.equal(raceSpotter(game,true),0,'no repeated delivery at the same timestamp')
  }
  const inactive=create()
  inactive.rivals.push(vehicle)
  for(let frame=0;frame<30;frame++){
    inactive.clock=frame/120
    sampleRaceSpotter(inactive)
  }
  assert.equal(raceSpotter(inactive,true),0,'no retroactive cue before the first enabled observation')
}

// Same-side replacement before the next video frame. An unplayed cue
// must not be delivered for a car that is now gone. Its replacement can
// still earn a cue after 100 ms of uninterrupted observation.
for(const sign of [-1,1]){
  const first=rival(sign*2.4),second=rival(sign*2.6)
  const game={...sim,settings:{race:true,sound:true,spotterAudio:true},clock:0,
    x:0,z:0,yaw:0,progress:200,rivals:[first]}
  assert.equal(raceSpotter(game,true),0)
  game.clock=.1
  sampleRaceTraffic(game)
  game.rivals=[second]
  game.clock=.14
  sampleRaceTraffic(game)
  assert.equal(raceSpotter(game,true),0)
  game.clock=.24
  sampleRaceTraffic(game)
  assert.equal(raceSpotter(game,true),sign<0?1:2)
  game.clock=.26
  assert.equal(raceSpotter(game,false),0)
  for(let frame=40;frame<80;frame++){
    game.clock=frame/120
    sampleRaceTraffic(game)
  }
  assert.equal(raceSpotter(game,true),0,'the disabled consumer was detached')
}

// Cumulative distances can differ by more than one lap. Remote cars need
// no geometry access. Cross-line and lapped cars still need their full pose.
for(const laps of [-3,-1,0,1,3]){
  const vehicle=rival(-2.4),far={distance:1399+1400*laps+30,
    get road(){throw new Error('unreachable rival geometry should be skipped')}}
  const game={...sim,clock:0,x:0,z:0,yaw:0,progress:1399,
    settings:{race:true,sound:true,spotterAudio:true},rivals:[far,vehicle]}
  vehicle.distance=1401+1400*laps
  vehicle.road.z=-2
  assert.equal(raceSpotter(game,true),0)
  game.clock=.1
  assert.equal(raceSpotter(game,true),1)
  game.settings.spotterAudio=false
  game.clock=.11
  sampleRaceTraffic(game)
  game.settings.spotterAudio=true
  game.clock=.12
  assert.equal(raceSpotter(game,true),0)
  game.clock=.22
  assert.equal(raceSpotter(game,true),1,'a disabled observer has to start fresh')
}
