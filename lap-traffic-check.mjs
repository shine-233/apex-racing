import assert from 'node:assert/strict'
import {test} from 'node:test'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'

const {outputFiles}=await build({entryPoints:[fileURLToPath(new URL('./lap-traffic.ts',import.meta.url))],bundle:true,write:false,format:'esm'})
const {recordReplayTraffic,replayTrafficAt}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))
const car=(distance,side,finished=false)=>({distance,side,finished})

test('preserve a recorded opponent at an exact time next to missing data',()=>{
  const recording=recordReplayTraffic(3)
  recording.add(0,[car(10,1),car(NaN,0),car(90,0)])
  recording.add(.25,[car(NaN,1),car(20,-1),car(100,1)])
  recording.add(.5,[car(30,NaN),car(30,-2,true),car(110,2,true)],true)
  const at=time=>replayTrafficAt(recording.traffic,time)

  assert.deepEqual(at(0),[{index:0,...car(10,1)},{index:2,...car(90,0)}])
  assert.deepEqual(at(.125),[{index:2,...car(95,.5)}])
  assert.deepEqual(at(.25),[{index:1,...car(20,-1)},{index:2,...car(100,1)}])
  assert.deepEqual(at(.375),[{index:1,...car(25,-1.5)},{index:2,...car(105,1.5)}])
  assert.deepEqual(at(.5),[{index:1,...car(30,-2,true)},{index:2,...car(110,2,true)}])
})

test('preserve both endpoints without interpolating across a sampling interruption',()=>{
  const recording=recordReplayTraffic(1)
  recording.add(0,[car(100,1)])
  recording.add(1,[car(150,2,true)],true)
  const at=time=>replayTrafficAt(recording.traffic,time)

  assert.deepEqual(at(-.1),[])
  assert.deepEqual(at(0),[{index:0,...car(100,1)}])
  assert.deepEqual(at(.5),[])
  assert.deepEqual(at(1),[{index:0,...car(150,2,true)}])
  assert.deepEqual(at(1.1),[])
})
