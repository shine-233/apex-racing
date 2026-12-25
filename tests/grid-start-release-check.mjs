import assert from 'node:assert/strict'
import {GridStart,gridLampCount,gridReleaseAt,gridSignalColumns} from '../grid-start.js'

const dt=1/120
const idle={throttle:0,brake:0}
const launch={throttle:1,brake:0}
function race(withHud){
  const hud=withHud?element():null
  globalThis.document=withHud?{getElementById:()=>hud,createElement:element}:undefined
  const tones=[],countdownSamples=[]
  const sim={settings:{sound:true},holds:0,releases:0,ticks:0,
    holdGrid(step,input,countdownActive){this.holds++;countdownSamples.push([input,countdownActive])},releaseGrid(){this.releases++},
    tick(step,input){
      assert.equal(this.releases,1,'physics only starts after the grid releases')
      assert.equal(step,dt)
      assert.equal(input,launch)
      assert.equal(gridLampCount(sim),0,'track signal is cleared before physics advances')
      this.ticks++
    }}
  const grid=new GridStart(sim,tone=>tones.push(tone),()=>0)
  grid.step(idle,dt)
  assert.equal(gridLampCount(sim),0,'the countdown waits for a pedal input')
  assert.deepEqual(countdownSamples,[[idle,false]],'waiting without a countdown does not request fuel consumption')
  grid.step(launch,dt)
  grid.step(idle,dt)
  assert.deepEqual(countdownSamples.slice(1),[[launch,true],[idle,true]],'fuel consumption remains active after the countdown starts, including when the pedal is released')
  const maxSteps=Math.ceil(gridReleaseAt(0)/dt)+2
  let sawAll=false
  for(let i=0;i<maxSteps&&!grid.released;i++){
    grid.step(launch,dt)
    if(gridLampCount(sim)===gridSignalColumns)sawAll=true
  }
  assert.equal(sawAll,true)
  assert.equal(sim.releases,1)
  assert.equal(sim.ticks,1,'the first physics step runs at lights out')
  assert.deepEqual(tones,[false,false,false,false,false,true])
  if(hud){
    assert.equal(hud.children.length,1,'only the announcement remains after lights out')
    assert.match(hud.children[0].textContent,/红灯已灭/)
  }
  grid.step(launch,dt)
  assert.equal(sim.releases,1)
  assert.equal(sim.ticks,2)
  grid.dispose()
  grid.dispose()
  assert.equal(gridLampCount(sim),0)
  if(hud)assert.deepEqual(hud.children,[],'disposal also removes the announcement')
}

function element(){
  return {children:[],classList:{add(){}},setAttribute(){},appendChild(child){
    child.parent=this
    this.children.push(child)
    return child
  },append(...nodes){for(const node of nodes)this.appendChild(node)},remove(){
    if(this.parent)this.parent.children=this.parent.children.filter(child=>child!==this)
  }}
}

race(false)
race(true)
console.log('Grid start release and cleanup passed')
