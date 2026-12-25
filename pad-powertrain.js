// Continuous cues run only between discrete tyre, steering and chassis events.
// No motor state is synthesized for devices which expose only digital buttons.
const unit=value=>Number.isFinite(value)?Math.min(1,Math.max(0,value)):0
const presets={engineGain:.28,roadGain:.34,pressureGain:.4}
export const powertrainGains=[['lockGain','制动抱死振动比例',0,1],['shiftGain','换挡振动比例',0,1],
  ['shiftCueGain','升挡时机提示比例',0,1],['engineGain','引擎与起步预转',0,1],['roadGain','轮胎滚动路噪',0,1],['pressureGain','油刹压感提示',0,1]]
export const powertrainDefaults={lockGain:1,shiftGain:1,shiftCueGain:0,engineGain:0,roadGain:0,pressureGain:0}
export const powertrainPreset=Object.freeze(presets)
export const powertrainSamples={引擎转速:{},发车预转:{},滚动路噪:{},升挡提示:{},油门压感:{},刹车压感:{}}
export function powertrainDemo(source){
  const engine=source==='引擎转速'||source==='发车预转',grid=source==='发车预转'
  const shiftDemo=source==='升挡提示'
  const speed=grid?0:30,brake=source==='刹车压感'?.82:0,throttle=source==='油门压感'||engine||shiftDemo?.84:0
  return {gridHeld:grid,started:!grid,gridThrottle:grid?throttle:0,speed,brake,throttle,rev:shiftDemo?.96:.75,
    gear:shiftDemo?3:1,setup:shiftDemo?{gears:[3,1.8,1.2,.45]}:undefined,car:{cyl:engine?8:0,limit:shiftDemo?250:undefined},
    wheels:[{front:true,side:-1,load:3000,staticLoad:3000,road:'asphalt',hubSpeed:speed,rimSpeed:speed,bumpVelocity:.17}]}
}
export function powertrainGain(source){
  if(source==='发车预转'||source==='引擎转速')return 'engineGain'
  if(source==='滚动路噪')return 'roadGain'
  if(source==='油门压感'||source==='刹车压感')return 'pressureGain'
  if(source==='抱死')return 'lockGain'
  if(source==='升挡提示')return 'shiftCueGain'
  if(source==='换挡')return 'shiftGain'
}
function rollingLevel(sim,speed){
  if(speed<=4)return 0
  let contact=0,noise=0
  for(const wheel of sim.wheels??[]){
    if(wheel.airborne||wheel.handLocked||wheel.brakeLocked||wheel.road!=='asphalt'||!(wheel.load>0))continue
    const weight=unit(wheel.load/Math.max(wheel.staticLoad??wheel.load,1))*(1-unit(wheel.hydro))
    const surface=unit(Math.abs(wheel.bumpVelocity)/.38)
    const rolling=unit((Math.abs(wheel.rimSpeed??wheel.hubSpeed??0)-2)/12)
    contact+=weight*rolling
    noise+=surface*weight*rolling
  }
  return unit((speed-4)/34)*unit((contact*.36+.64*noise)/Math.max(1,sim.wheels?.length??0))
}
// Route each resistance cue to the pedal that physically requested it. This
// deliberately excludes auto-brake, key-only input and foot-off coasting.
function pedalLoad(sim,state,brake){
  const route=state.pedalRoute
  if(!route)return 0
  const reverse=state.reversePulse
  const effort=brake?reverse?sim.throttle:sim.brake:route.stopping?sim.brake:sim.throttle
  const value=brake?reverse?route.drive:route.stopping?0:route.pressure:reverse?0:route.stopping?route.pressure:route.drive
  return unit(Math.min(value,effort))
}
export function powertrainPulse(sim,state,now,strength,upshiftReady=false){
  if(sim.finished||!(strength>0)||now<state.nextTexture||state.airborne)return null
  const shiftCue=unit(state.shiftCueGain)
  const shiftReady=!!(shiftCue&&upshiftReady&&!sim.gridHeld&&sim.started&&sim.speed>1&&!sim.reversing&&!sim.shift)
  if(shiftReady&&state.shiftCueArmed!==false&&now>=(state.nextShiftCue||0)){
    state.shiftCueArmed=false;state.nextShiftCue=now+420;state.nextTexture=now+132
    const level=unit((sim.rev-.89)/.11)
    return {source:'升挡提示',texture:true,shiftCue:true,textureLevel:level,duration:24,cueUntil:now+44,
      strong:strength*shiftCue*(.12+.17*level),weak:strength*shiftCue*(.18+.2*level)}
  }
  const engine=unit(state.engineGain),road=unit(state.roadGain),pressure=unit(state.pressureGain)
  if(!engine&&!road&&!pressure)return null
  const grid=!!sim.gridHeld,speed=Math.abs(sim.speed||0)
  if(!(grid||sim.started&&speed>1))return null
  // Keep motor duty modest. Vary cadence with engine speed rather than trying
  // to control mechanical frequency, which GamepadActuator does not expose.
  const rpm=unit(sim.rev),load=unit(grid?sim.gridThrottle:sim.throttle)
  const rev=sim.car?.cyl>0&&load>.04?unit((rpm-.12)/.73)*(.32+.68*load):0
  const noise=!grid&&road?rollingLevel(sim,speed):0
  const brake=!grid&&pressure?pedalLoad(sim,state,true):0
  const throttle=!grid&&pressure?pedalLoad(sim,state,false):0
  const brakeLevel=unit((brake-.19)/.81)**1.24,throttleLevel=unit((throttle-.52)/.48)**1.25
  const force=Math.max(brakeLevel,throttleLevel)
  const resistance=force*pressure,engineLevel=rev*engine,roadLevel=noise*road
  const peak=Math.max(engineLevel,roadLevel,resistance)
  if(!(peak>0))return null
  const forceCue=brakeLevel>=throttleLevel?'刹车压感':'油门压感'
  const source=peak===resistance?forceCue:peak===engineLevel?grid?'发车预转':'引擎转速':'滚动路噪'
  const engineCue=source==='发车预转'||source==='引擎转速'
  const duration=engineCue?21:source==='滚动路噪'?17:27
  const gap=engineCue?157-81*rpm:source==='滚动路噪'?151-63*unit(speed/50):142-54*force
  // No nextPulse here. A new collision or ABS sample takes precedence.
  state.nextTexture=now+gap
  const level=engineCue?rev:source==='滚动路噪'?noise:force
  const pulse={source,texture:true,textureLevel:level,duration,cueUntil:now+38,
    strong:strength*Math.max(.16*engineLevel,.08*roadLevel,.18*brakeLevel*pressure,.05*throttleLevel*pressure),
    weak:strength*Math.max(.09*engineLevel,.23*roadLevel,.06*brakeLevel*pressure,.14*throttleLevel*pressure)}
  if(brakeLevel&&pressure)pulse.brakePulse=brakeLevel*pressure*.62*strength
  if(throttleLevel&&pressure)pulse.throttlePulse=throttleLevel*pressure*.44*strength
  if(grid&&state.pedalRoute?.drive>0)pulse.throttlePulse=engineLevel*.24*strength
  return pulse
}
export function textureExpired(sim,pulse){
  if(sim.finished)return true
  if(pulse.source==='发车预转')return !sim.gridHeld||!(sim.gridThrottle>.04)
  if(sim.gridHeld||!sim.started||!(Math.abs(sim.speed)>1))return true
  if(pulse.source==='滚动路噪')return !rollingLevel(sim,Math.abs(sim.speed))
  if(pulse.source==='引擎转速')return !(sim.throttle>.04)
  return !(sim.throttle>.04||sim.brake>.04)
}
