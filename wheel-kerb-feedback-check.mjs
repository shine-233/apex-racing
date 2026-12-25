import assert from 'node:assert/strict'
import test from 'node:test'
import {tracks,route,cars} from './catalog.js'
import {contactPatch,raisedKerb,wheelRoad,roadProfile} from './tyres.js'
import {Drive,sampleRoad} from './drive.js'

// world.kerbMesh selects complete panels from the starting row and midpoint.
function panel(path,index,side){
  return raisedKerb(path.track,path.get(index),(index+.5)*path.step,side)
}

test('tyre height and rumble agree with the rendered kerb throughout each transition panel',()=>{
  for(const track of tracks){
    const path=route(track),wheel={treadWidth:.25,contactLength:.15}
    for(let i=0;i<path.count;i++)for(const side of [-1,1]){
      const expected=panel(path,i,side)
      if(expected===panel(path,(i+1)%path.count,side))continue
      for(const f of [.15,.35,.5,.65,.85]){
        const station=(i+f)*path.step,point=wheelRoad(path,path.get(i),station,wheel)
        const rise=roadProfile(wheel,path,point,.51,station,36,side*(point.width+.51),.3)
        const label=track.id+' '+i+' '+side+' '+f
        assert.equal(wheel.curbShare>0,expected,label)
        assert.equal(rise>0,expected,label)
        assert.equal(wheel.curb>0,expected,label)
        assert.equal(point.curve,path.get(i).curve+(path.get(i+1).curve-path.get(i).curve)*(station/path.step-i))
      }
    }
  }
})

test('player tyre contact reaches the correct pad side and preserves braking feedback',async t=>{
  const nodes={device:{},dialog:{open:false}}
  const prior=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>{if(prior)Object.defineProperty(globalThis,'document',prior);else delete globalThis.document})
  globalThis.document=Object.assign(new EventTarget(),{hidden:false,getElementById:id=>nodes[id]})
  const {drivingPulse}=await import('./controls.js')
  for(const id of ['A01','IT','MC']){
    const path=route(tracks.find(track=>track.id===id))
    for(const side of [-1,1])for(const raised of [false,true]){
      // Test the tail of a segment whose interpolated curvature would
      // indicate the opposite surface without discrete panel selection.
      let i=2
      while(i<path.count-2){
        const curve=path.get(i).curve*.15+path.get(i+1).curve*.85
        if(panel(path,i,side)===raised&&panel(path,i+1,side)!==raised&&(Math.abs(curve)>.0016)!==raised)break
        i++
      }
      assert(i<path.count-2)
      for(const hz of [60,120,240])for(const wet of [false,true])for(const brake of [0,1]){
        const sim=new Drive(path,cars[1],{wet,stability:true,abs:true,damage:false})
        const front=Number(side>0),wheel=sim.wheels[front]
        const station=(i+.85)*path.step,progress=station-wheel.arm,index=Math.floor(progress/path.step),road={}
        sampleRoad(path,index,progress/path.step-index,road)
        const width=wheelRoad(path,road,station,wheel).width
        const offset=(width+.51)*side-wheel.offset+.5*road.curve*wheel.arm**2
        Object.assign(sim,{side:offset,speed:33,started:true,progress,index,totalIndex:index,yaw:road.yaw,brake,clock:1/hz})
        contactPatch(sim,1/hz,road,0,brake)
        assert(wheel.load>0)
        assert.equal(wheel.curbPeak>0,raised)
        const state={brakeInput:brake}
        const pulse=drivingPulse(sim,state,10,1)
        assert.equal(!!(state.curbMask&(1<<front)),raised)
        assert.equal(state.curbMask&(side>0?5:10),0)
        if(raised)assert.equal(state.curbBias,side)
        assert.equal(!!state.absMask,!!brake)
        assert.equal(pulse?.brakePulse>0,!!brake)
        for(const tyre of sim.wheels){tyre.airborne=true;tyre.load=0}
        const lifted={brakeInput:brake}
        drivingPulse(sim,lifted,10,1)
        assert.equal(lifted.curbMask|lifted.absMask,0)
      }
    }
  }
})
