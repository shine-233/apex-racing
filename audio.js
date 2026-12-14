import {clamp,wrap} from './catalog.js'
import {roadFrame} from './road-frame.js'
import {abrasiveContact,brakeSteam,damagedFlow,displacedWater,gravelContact,kerbContact,kerbPeak,paverContact,shelter,sprayWash,unpaved,waterFlux,wheelspin} from './weather-cover.js'
import {glassStrain,panelComposite,panelPulse,plankContact,scrapeContact,suspensionStrike} from './scrape.js'

function voiceProfile(car){
  const gt3Road=car.id===60||car.id===61,boxer=gt3Road||car.id===33||car.id===15||car.id===41
  const formula=car.type==='F',rotary=car.id===11
  const crossPlane=car.cyl===8&&![5,21,25,26,29,34].includes(car.id)
  const competition='FPGRCH'.includes(car.type)||car.id===33||gt3Road
  const pulses=rotary?8:car.cyl
  return {boxer,gt3Road,formula,rotary,crossPlane,competition,pulses,
    banks:crossPlane?'01101001':car.id===41?'0011':'0101010101010101',
    brightness:rotary?1.44:formula?1.38:gt3Road?1.06:boxer?1.14:crossPlane?0.79:competition?1.03:0.84,
    balance:crossPlane?0.13:boxer?0.24:formula?0.46:0.38,
    level:formula?0.91:gt3Road?.92:competition?1:0.72}
}

function cycleWave(context,profile,bank){
  const real=new Float32Array(161),imaginary=new Float32Array(161)
  const {pulses,banks,brightness,balance,rotary,boxer}=profile
  for(let harmonic=1;harmonic<real.length;harmonic++){
    const order=harmonic/pulses
    const envelope=Math.exp(-order/(brightness*(bank===2?6.7:3.7)))/Math.sqrt(0.43+order)
    for(let event=0;event<pulses;event++){
      const side=Number(banks[event]),variation=Math.sin(2.31*event+0.43)
      const delay=(side-0.5)*(boxer?0.073:0.026)+variation*(rotary?0.004:0.013)
      const phase=Math.PI*2*order*(event+delay)+Math.atan(order*0.78)
      const weight=bank===2?Math.min(1,order*0.42):side===bank?1:balance
      const strength=weight*envelope*(1+variation*0.084)/pulses
      real[harmonic]+=strength*Math.cos(phase)
      imaginary[harmonic]-=strength*Math.sin(phase)
    }
  }
  return context.createPeriodicWave(real,imaginary)
}

function rimWave(context){
  const real=new Float32Array(29),imaginary=new Float32Array(29)
  for(let harmonic=1;harmonic<real.length;harmonic++){
    const gain=harmonic**1.25*Math.exp(-harmonic*.29)
    real[harmonic]=gain*(1-.38*Math.cos(harmonic*.58))
    imaginary[harmonic]=-.38*gain*Math.sin(harmonic*.58)
  }
  return context.createPeriodicWave(real,imaginary)
}

function flatWave(context){
  const cosine=new Float32Array(13),sine=new Float32Array(13)
  for(let harmonic=1;harmonic<cosine.length;harmonic++){
    const compression=Math.exp(-.074*harmonic*harmonic)
    const rebound=.35*harmonic
    cosine[harmonic]=compression*(1-Math.cos(rebound))
    sine[harmonic]=-compression*Math.sin(rebound)
  }
  return context.createPeriodicWave(cosine,sine)
}

function transmittedEngine(voice,clock,delay,output,reset){
  const history=voice.history??=new Float64Array(128*3)
  if(reset){voice.cursor=0;voice.samples=0}
  if(clock!==voice.lastClock||reset){
    voice.cursor=(voice.cursor+3)%history.length
    voice.samples=Math.min(history.length/3,voice.samples+1)
  }
  const arrival=clock-delay
  let index=voice.cursor
  history[index]=clock;history[index+1]=voice.rev;history[index+2]=output
  for(let sample=1;sample<voice.samples;sample++){
    const previous=index===0?history.length-3:index-3
    if(history[previous]<=arrival){
      const fraction=clamp((arrival-history[previous])/(history[index]-history[previous]))
      voice.heardRev=history[previous+1]+fraction*(history[index+1]-history[previous+1])
      return history[previous+2]+fraction*(history[index+2]-history[previous+2])
    }
    index=previous
  }
  voice.heardRev=history[index+1]
  return history[index+2]
}

function opponentEngine(voice,rival,sim,fresh,delay){
  const {clock,setup,car}=sim
  const {gears,gearbox,shiftTime,shiftTorque}=setup
  const fraction=rival.speed*3.6/car.limit
  const load=rival.braking?0:clamp(0.36+(rival.acceleration||0)*0.095+fraction*0.4)
  const automatic=gearbox==='street'||gearbox==='auto8'
  const up=setup.torque?0.984:automatic?0.602+0.371*load:0.973
  const down=automatic?up*0.814:0.858
  let gear=voice.gear??0
  const elapsed=clock-voice.lastClock
  const reset=fresh||!Number.isFinite(elapsed)||elapsed>0.4
  if(reset){
    gear=0
    while(gear<gears.length-1&&fraction>gears[gear]*up)gear++
    voice.shiftEnd=clock
  }else if(clock>=voice.shiftEnd){
    if(gear<gears.length-1&&fraction>gears[gear]*up&&!rival.braking)gear++
    else if(gear>0&&fraction<gears[gear-1]*down)gear--
    if(gear!==voice.gear)voice.shiftEnd=clock+shiftTime
  }
  const variable=gearbox==='cvt',changing=clock<voice.shiftEnd
  const ratio=variable?clamp(fraction/(0.27+0.671*load),0.227,1.028):gears[gear]
  const throttle=load*clamp(rival.speed/3)
  const target=clamp(fraction/ratio,car.cyl?0.114+throttle*(setup.torque?0.414:0.319):0,1)
  voice.rev=reset?target:voice.rev+(target-voice.rev)*(1-Math.exp(-elapsed*(changing?28:42)))
  const output=(0.047+0.086*throttle)*(changing?0.39+0.61*shiftTorque:1)
  const transmitted=transmittedEngine(voice,clock,delay,output,reset)
  voice.gear=gear;voice.lastClock=clock
  return transmitted
}

function gearMesh(sim,speed){
  const {gearbox,gears}=sim.setup
  if(!sim.car.cyl)return speed*15.3
  if(sim.speed<-.3)return speed*54.2
  if(gearbox==='cvt')return sim.rev*sim.car.rpm/60*6.8
  const ratio=gears[sim.gear-1]??gears[0]
  const input=speed*3.6/(sim.car.limit*ratio)*sim.car.rpm/60
  const teeth=Math.round((gearbox==='modern'?10:12)+ratio*9)
  return input*teeth
}

function axleRotation(sim,first){
  const left=sim.wheels[first],right=sim.wheels[first+1]
  const sensed=left.hubSpeed||right.hubSpeed||left.rimSpeed||right.rimSpeed
  const tread=sensed?Math.abs((left.rimSpeed+right.rimSpeed)*.5):Math.abs(sim.speed)
  const ratio=first?sim.setup.gears[sim.gear-1]??1:1
  return clamp(tread*3.6/(sim.car.limit*ratio),0,1.1)*sim.car.rpm/60
}

function obstruction(sim,rival,deltaX,deltaY,deltaZ){
  const {path,progress}=sim,{track}=path
  const gap=wrap(rival.distance-progress+track.length*0.5,track.length)-track.length*0.5
  const distance=Math.abs(gap)
  if(distance<8)return 0
  if(distance>180)return 1
  const count=Math.ceil(distance/8)
  let blocked=0
  for(let sample=1;sample<count;sample++){
    const phase=sample/count,segment=path.get(Math.round((progress+gap*phase)/path.step))
    const across=(sim.x+deltaX*phase-segment.x)*segment.rx+(sim.z+deltaZ*phase-segment.z)*segment.rz
    const wall=segment.width+5.48-((across>0?segment.wallInsetRight:segment.wallInsetLeft)??0)
    const elevation=segment.y-across*segment.bank-(sim.y+deltaY*phase)
    blocked=Math.max(blocked,clamp((Math.abs(across)-wall+0.64)/3.4),clamp((elevation-0.37)/1.35))
    if(blocked===1)return 1
  }
  if(track.id==='MC'){
    const tunnel=Math.abs(shelter(track,progress)-shelter(track,rival.distance))
    blocked=Math.max(blocked,tunnel*0.53*clamp((distance-8)/34))
  }
  return blocked
}

function crushEnergy(current,previous){
  if(current<=previous||previous>=1)return 0
  return -Math.log(Math.max(0.000001,(1-current)/(1-previous)))
}

function collisionEvent(voice,damage,clock,fresh,car,impact=0){
  const contact=damage.contact?.serial!==voice.serial?damage.contact:null
  voice.serial=damage.contact?.serial
  const front=fresh?0:crushEnergy(damage.front,voice.front)
  const rear=fresh?0:crushEnergy(damage.rear,voice.rear)
  const left=fresh?0:crushEnergy(damage.left,voice.left)
  const right=fresh?0:crushEnergy(damage.right,voice.right)
  const glass=car.type==='F'||fresh?0:Math.sqrt(Math.max(0,
    front?glassStrain(damage.front)-glassStrain(voice.front):0,
    rear?glassStrain(damage.rear)-glassStrain(voice.rear):0,
    left?glassStrain(damage.left)-glassStrain(voice.left):0,
    right?glassStrain(damage.right)-glassStrain(voice.right):0))
  voice.front=damage.front;voice.rear=damage.rear;voice.left=damage.left;voice.right=damage.right
  const impulse=!fresh&&impact>voice.impact+0.12?impact:0
  voice.impact=impact
  if(fresh){voice.nextHit=clock;voice.lastSpeed=0;return}
  const energy=front+rear+left+right
  if(energy<0.016&&!impulse&&!(contact?.speed>2.8))return
  const speed=contact?.speed??Math.max(impulse*10,energy?1.85+17.2*energy**(1/1.65):0)
  if(clock<voice.nextHit&&speed<voice.lastSpeed*1.65)return
  voice.nextHit=clock+(speed<6?0.16:0.084);voice.lastSpeed=speed
  if(contact)return {speed,contact,glass,nose:clamp(contact.forward*2/car.length,-1,1),side:clamp(contact.right*2/car.width,-1,1)}
  return {speed,glass,nose:energy?(front-rear)/energy:0,side:energy?(right-left)/energy:null}
}

function wallRange(sim,sign,offset){
  const {path,progress,side}=sim
  const phase=progress/path.step,start=Math.floor(phase)
  const first=path.get(start),second=path.get(start+1)
  const field=sign<0?'wallInsetLeft':'wallInsetRight'
  const initial=(first.width??path.track.width)-(first[field]??0)
  const final=(second.width??path.track.width)-(second[field]??0)
  const span=initial+(final-initial)*(phase-start)+offset-sign*side
  const bank=first.bank+(second.bank-first.bank)*(phase-start)
  return span*Math.sqrt((1+bank*bank)/(1+((final-initial)/path.step)**2))
}

function impactEcho(sim,contact){
  if(!contact||sim.path.track.id!=='MC'||contact.speed<=4)return null
  const cover=shelter(sim.path.track,sim.progress)
  if(cover<.1)return null
  const angle=sim.yaw-sim.road.yaw,sine=Math.sin(angle),cosine=Math.cos(angle)
  const across=contact.right*cosine+contact.forward*sine,along=contact.forward*cosine-contact.right*sine
  const direct=Math.hypot(across,along)
  const echoes=[]
  for(const sign of [-1,1]){
    const wall=wallRange(sim,sign,4)
    const image=sign*2*wall-across
    const distance=Math.hypot(image,along),delay=(distance-direct)/343
    if(delay<.0035)continue
    const pan=clamp((cosine*image-sine*along)/distance,-.89,.89)
    const level=cover*(sim.settings.cam===1?.27:.43)/(1+distance/21)
    echoes.push({delay,pan,level,distance})
  }
  return echoes
}

function tunnelVoice(context,input,output){
  const send=context.createGain(),returnGain=context.createGain()
  send.gain.value=0;returnGain.gain.value=0
  input.connect(send);returnGain.connect(output)
  const sides=[-1,1].map(side=>{
    const early=context.createDelay(0.15),late=context.createDelay(0.15)
    const absorb=context.createBiquadFilter(),feedback=context.createGain()
    const pan=context.createStereoPanner?.()
    early.delayTime.value=0.04;late.delayTime.value=side<0?0.053:0.061
    absorb.frequency.value=3240;absorb.Q.value=-3
    feedback.gain.value=side<0?0.36:0.48
    send.connect(early).connect(absorb)
    absorb.connect(late).connect(feedback).connect(absorb)
    if(pan){pan.pan.value=side*0.75;absorb.connect(pan).connect(returnGain)}
    else absorb.connect(returnGain)
    return {side,early,late,absorb,feedback,pan}
  })
  function update(sim,amount,cabin){
    const time=context.currentTime
    send.gain.setTargetAtTime(amount,time,0.045)
    returnGain.gain.setTargetAtTime(amount*(cabin?0.13:0.205),time,0.09)
    for(const {side,early} of sides){
      const distance=clamp(wallRange(sim,side,4),0.67,24)
      early.delayTime.setTargetAtTime(2*distance/343,time,0.065)
    }
  }
  function release(){
    input.disconnect(send);send.disconnect();returnGain.disconnect()
    for(const {early,late,absorb,feedback,pan} of sides){
      early.disconnect();late.disconnect();absorb.disconnect();feedback.disconnect();pan?.disconnect()
    }
  }
  return {update,release}
}

function spectatorField(path){
  const lanes=[new Float32Array(path.count),new Float32Array(path.count)]
  const radius=Math.ceil(92/path.step)
  for(const [center,side] of path.spectatorZones??[]){
    const lane=lanes[side<0?0:1],first=Math.round(center/path.step)
    for(let offset=-radius;offset<=radius;offset++){
      const index=(first+offset+path.count)%path.count
      const distance=(first+offset)*path.step-center
      lane[index]+=0.34*clamp(1-Math.abs(distance)/92)**2
    }
  }
  return lanes
}

function structureVoice(context,input,output){
  const returns=[-1,1].map(side=>{
    const delay=context.createDelay(0.17),filter=context.createBiquadFilter(),gain=context.createGain()
    const pan=context.createStereoPanner?.()
    delay.delayTime.value=0.075+side*0.009;filter.type='lowpass';filter.frequency.value=2800;filter.Q.value=-0.4
    gain.gain.value=0
    input.connect(delay).connect(filter).connect(gain)
    if(pan){pan.pan.value=side*0.62;gain.connect(pan).connect(output)}
    else gain.connect(output)
    return {side,delay,filter,gain,pan}
  })
  function update(sim,cabin,amount,left,right){
    const time=context.currentTime,speed=Math.abs(sim.speed),curve=Math.abs(sim.path.get(sim.index).curve)
    for(const {side,delay,filter,gain} of returns){
      const distance=clamp(side<0?left:right,1.2,52)
      const material=clamp(1-distance/58)*amount
      const resonance=clamp(curve*distance*0.075)
      delay.delayTime.setTargetAtTime(clamp(distance*2/343+0.012,0.016,0.145),time,0.08)
      filter.frequency.setTargetAtTime((cabin?2100:3900)-resonance*1450,time,0.1)
      gain.gain.setTargetAtTime(material*(cabin?0.11:0.16)*(0.35+clamp(speed/38)*0.65),time,0.08)
    }
  }
  function release(){
    for(const {delay,filter,gain,pan} of returns){input.disconnect(delay);delay.disconnect();filter.disconnect();gain.disconnect();pan?.disconnect()}
  }
  return {update,release}
}

class RaceAudio {
  constructor(context){
    this.context=context
    this.master=context.createGain();this.master.gain.value=0
    const compressor=context.createDynamicsCompressor()
    this.compressor=compressor
    compressor.threshold.value=-13;compressor.ratio.value=5;compressor.knee.value=8
    compressor.attack.value=0.004;compressor.release.value=0.16
    this.cabin=context.createBiquadFilter();this.cabin.frequency.value=11500;this.cabin.Q.value=-3
    this.cabin.connect(compressor).connect(this.master).connect(context.destination)
    this.noise=context.createBuffer(1,context.sampleRate*3,context.sampleRate)
    const data=this.noise.getChannelData(0)
    for(let index=0;index<data.length;index++)data[index]=Math.random()*2-1
    this.engine=[this.layer('sine',-0.48),this.layer('sine',0.48),this.layer('sine',0,'bandpass',1.04)]
    this.intake=this.layer('noise',-0.18,'bandpass',0.93)
    this.boost=this.layer('noise',0.25,'bandpass',2.4)
    this.motor=this.layer('sine',-0.09)
    this.inverter=this.layer('triangle',0.1)
    this.transmission=this.layer('triangle',0)
    this.brakes=this.layer('noise',0,'bandpass',5.1)
    this.abs=this.layer('triangle',0)
    this.opponents=[]
    this.rims=Array(4).fill(null)
    this.flatSpots=Array(4).fill(null)
    this.sides=[-1,1].map(side=>({
      wind:this.layer('noise',side*0.79,'bandpass',0.56),
      rain:null,
      wall:this.layer('noise',side*0.88,'bandpass',0.81),
      spectators:null,
      road:this.layer('noise',side*0.6,'lowpass',0.3),
      spray:this.layer('noise',side*0.76,'bandpass',0.82),
      kerb:this.layer('triangle',side*0.58),
      scrub:this.layer('noise',side*0.67,'bandpass',1.48),
      squeal:this.layer('noise',side*0.71,'bandpass',21)
    }))
    this.enabled=false
    this.bursts=new Map()
    this.impacts=new Set()
    this.body={}
    this.idleTimer=null
    this.sleeping=false
    this.closed=false
    this.targets=new WeakMap()
  }
  source(){
    const source=this.context.createBufferSource()
    source.buffer=this.noise
    return source
  }
  layer(type,pan,filterType='lowpass',quality=-1){
    const context=this.context,noise=type==='noise'
    const source=noise?this.source():context.createOscillator()
    if(noise)source.loop=true
    else source.type=type
    const filter=context.createBiquadFilter(),gain=context.createGain()
    filter.type=filterType;filter.Q.value=quality;gain.gain.value=0
    source.connect(filter).connect(gain)
    let balance,stereo
    if(context.createStereoPanner){
      stereo=context.createStereoPanner();stereo.pan.value=pan
      balance=stereo.pan
      gain.connect(stereo).connect(this.cabin)
    }else gain.connect(this.cabin)
    if(noise)source.start(0,Math.random()*2.9)
    else source.start()
    function release(){
      source.stop();source.disconnect();filter.disconnect();gain.disconnect();stereo?.disconnect()
    }
    return {source,frequency:source.frequency,cutoff:filter.frequency,gain:gain.gain,balance,release}
  }
  set(param,value,ease=0.033){
    if(this.targets.get(param)===value)return
    this.targets.set(param,value)
    param.setTargetAtTime(value,this.context.currentTime,ease)
  }
  mix(layer,volume,cutoff,pitch,ease=0.033){
    this.set(layer.gain,volume,ease)
    this.set(layer.cutoff,cutoff,ease)
    if(layer.frequency)this.set(layer.frequency,pitch,ease)
  }
  burst(frequency,level,duration,delay=0,pan=0,resonance=0){
    const context=this.context,start=context.currentTime+delay,source=this.source()
    const filter=context.createBiquadFilter(),gain=context.createGain()
    const stereo=pan&&context.createStereoPanner?context.createStereoPanner():null
    if(resonance){filter.type='bandpass';filter.Q.value=resonance;this.impacts.add(source)}
    filter.frequency.setValueAtTime(frequency,start)
    filter.frequency.exponentialRampToValueAtTime(frequency*0.28,start+duration)
    gain.gain.setValueAtTime(0,start)
    gain.gain.linearRampToValueAtTime(level,start+0.003)
    gain.gain.exponentialRampToValueAtTime(0.0001,start+duration)
    source.connect(filter).connect(gain)
    if(stereo){stereo.pan.value=pan;gain.connect(stereo).connect(this.cabin)}
    else gain.connect(this.cabin)
    const release=()=>{
      source.onended=null
      this.bursts.delete(source)
      this.impacts.delete(source)
      source.disconnect();filter.disconnect();gain.disconnect();stereo?.disconnect()
    }
    this.bursts.set(source,release)
    source.onended=release
    source.start(start,Math.random()*2,duration)
  }
  collision(hit,pan,distance=0,level=1){
    const {mass}=this.car
    const energy=0.5*mass*hit.speed**2
    const force=clamp(Math.sqrt(energy/126000))
    const fracture=clamp((energy-16500)/78500)
    const reflections=distance?null:impactEcho(this.sim,hit.contact)
    const layers=(fracture>0?3:2)+(reflections?.length||0)
    if(distance&&this.impacts.size+layers>12)return
    while(this.impacts.size+layers>18){
      const first=this.impacts.values().next().value
      first.stop();this.bursts.get(first)()
    }
    const delay=distance/343
    const gain=force*level/Math.sqrt(1+this.impacts.size*0.17)
    const composite=panelComposite(this.car)
    const tone=(1+hit.nose*0.13)*clamp((1350/mass)**0.24,0.85,1.24)
    const bodyPan=distance?pan:pan*0.42
    this.burst(224*tone,gain*2.48,0.14+force*0.27,delay,bodyPan,0.86)
    this.burst((820+composite*460)*tone,gain*1.04,0.12+force*(0.32-composite*0.14),delay+0.007,pan,1.15)
    if(fracture>0){
      const brightness=(3310+composite*2540+hit.glass*1790)*tone/(1+distance/46)
      const intensity=gain*fracture*(0.42+0.2*composite+hit.glass*0.19)
      this.burst(brightness,intensity,0.17+fracture*0.12-hit.glass*0.06,delay+0.022,pan,1.48+hit.glass*1.17)
    }
    if(reflections)for(const echo of reflections){
      const frequency=(880+composite*410)*tone/(1+echo.distance/54)
      this.burst(frequency,gain*echo.level,.14+force*.12,.007+echo.delay,echo.pan,.91)
    }
  }
  releaseBursts(){
    for(const [source,release] of this.bursts){source.stop();release()}
  }
  scraping(voice,sim,rival,pan,level=1){
    const hit=level>0&&scrapeContact(sim,rival)
    if(!hit||Math.abs(hit.sliding)<1.2){
      if(voice.scrape){
        this.set(voice.scrape.gain,0,0.022)
        if(sim.clock>voice.scrapeUntil){voice.scrape.release();voice.scrape=null}
      }
      return
    }
    const travel=rival?rival.distance:sim.progress
    const pulse=0.82+0.11*Math.sin(travel*2.81)+0.07*Math.sin(travel*5.96)
    const speed=clamp(Math.abs(hit.sliding)/47)
    const gain=level*hit.pressure*Math.sqrt(speed)*pulse*(sim.settings.wet?0.165:0.26)
    const direction=rival?pan:hit.pan
    const scrape=voice.scrape??=this.layer('noise',direction,'bandpass',1.29)
    if(scrape.balance)this.set(scrape.balance,direction,0.017)
    this.mix(scrape,gain,1170+speed*2310+pulse*510,undefined,0.014)
    voice.scrapeUntil=sim.clock+0.25
  }
  releaseOpponents(count=0){
    while(this.opponents.length>count){
      const {engine,wake,scrape}=this.opponents.pop()
      engine.release();wake.release();scrape?.release()
    }
  }
  releaseScrapes(){
    this.body.scrape?.release();this.body.scrape=null
    this.plank?.release();this.plank=null
    for(const voice of this.opponents){voice.scrape?.release();voice.scrape=null}
    for(const side of this.sides){
      side.whistle?.release();side.whistle=null
      side.pavers?.release();side.pavers=null
    }
    this.wiper?.release();this.wiper=null;this.wiperPhase=null
    this.frontMotor?.release();this.frontMotor=null
    for(const voices of [this.rims,this.flatSpots]){
      for(const voice of voices)voice?.release()
      voices.fill(null)
    }
  }
  rollingPulse(sim,index,voices,gain,rate,cutoff){
    const wheel=sim.wheels[index],voice=voices[index]
    if(!gain){
      if(voice){
        this.set(voice.gain,0,.015)
        if(sim.clock>voice.until){voice.release();voices[index]=null}
      }
      return
    }
    if(!voice){
      const layer=this.layer('sine',wheel.side*.62)
      const wave=voices===this.rims?(this.rimWave??=rimWave(this.context)):(this.flatWave??=flatWave(this.context))
      layer.source.setPeriodicWave(wave)
      layer.frequency.value=rate
      voices[index]=layer
    }
    this.mix(voices[index],gain,cutoff,rate,.027)
    voices[index].until=sim.clock+.3
  }
  wheelNoise(sim,index,load,cabin){
    const wheel=sim.wheels[index]
    const damage=sim.settings.damage===false?0:clamp(((wheel.rimDamage||0)-.12)/.73)
    const flat=sim.settings.wear===false?0:clamp(((wheel.flatSpot||0)-.025)/.975)
    if(!damage&&!flat&&!this.rims[index]&&!this.flatSpots[index])return
    const rate=Math.abs(wheel.rimSpeed||0)/(2*Math.PI*wheel.radius)
    const gain=load*clamp((rate-1.7)/7.4)*(1-.45*wheel.hydro)
    this.rollingPulse(sim,index,this.rims,damage*gain*(cabin?.089:.063),rate,wheel.front?472:382)
    const contact=1-.65*unpaved(wheel)
    this.rollingPulse(sim,index,this.flatSpots,flat*gain*contact*(cabin?.134:.084),rate,wheel.front?163:132)
  }
  windshield(sim,cabin){
    if(!cabin||!sim.settings.wet||!Number.isFinite(sim.wiperPhase)){
      this.wiper?.release();this.wiper=null;this.wiperPhase=null
      return
    }
    const phase=sim.wiperPhase,wet=clamp(sim.wiperWet||0),previous=this.wiperPhase
    this.wiperPhase=phase
    const reversal=previous!==null&&previous<.5&&phase>=.5
    const parked=previous>=.5&&phase===0
    if(reversal||parked)this.burst(parked?328:514,.135-.056*wet,.071,0,parked?-.38:.38)
    if(!phase){
      if(this.wiper){
        this.set(this.wiper.gain,0,.024)
        if(sim.clock>=this.wiperUntil){this.wiper.release();this.wiper=null}
      }
      return
    }
    const voice=this.wiper??=this.layer('noise',0,'bandpass',2.4)
    const position=-Math.cos(phase*Math.PI*2),rate=Math.abs(Math.sin(phase*Math.PI*2))
    if(voice.balance)this.set(voice.balance,.38*position,.022)
    this.mix(voice,rate*(.088-.032*wet),530+434*rate+310*(1-wet),undefined,.019)
    this.wiperUntil=sim.clock+.4
  }
  releaseTunnel(){
    this.tunnel?.release();this.tunnel=null
  }
  releaseStructure(){
    this.structure?.release();this.structure=null
  }
  releaseCrowd(){
    for(const side of this.sides){
      if(!side.spectators)continue
      side.spectators.voices.release();side.spectators.whistles.release();side.spectators.roof?.release();side.spectators=null
    }
    this.arena=null;this.crowd=null
  }
  wake(){
    if(this.closed)return
    clearTimeout(this.idleTimer);this.idleTimer=null
    this.sleeping=false
    if(this.context.state==='running')return
    this.context.resume().then(()=>{
      if(this.sleeping&&!this.closed)this.sleep()
    }).catch(()=>{})
  }
  sleep(){
    this.sleeping=true;this.idleTimer=null
    this.releaseOpponents();this.releaseTunnel();this.releaseStructure();this.releaseCrowd()
    if(this.context.state==='running')this.context.suspend().then(()=>{
      if(!this.sleeping&&!this.closed)this.wake()
    }).catch(()=>{})
  }
  idle(immediate=false){
    if(this.sleeping||(!immediate&&this.idleTimer!==null))return
    this.sim=null;this.enabled=false
    this.set(this.master.gain,0,0.01)
    this.releaseBursts();this.releaseScrapes()
    if(immediate){clearTimeout(this.idleTimer);this.sleep()}
    else this.idleTimer=setTimeout(()=>this.sleep(),90)
  }
  close(){
    this.closed=true
    clearTimeout(this.idleTimer)
    this.releaseBursts();this.releaseScrapes();this.releaseOpponents();this.releaseTunnel();this.releaseStructure();this.releaseCrowd()
    this.context.close().catch(()=>{})
  }
  nearby(sim,cabin,fresh){
    const {car,rivals,yaw}=sim
    this.releaseOpponents(rivals.length)
    if(!rivals.length)return
    const east=Math.sin(yaw),west=Math.cos(yaw)
    const velocityX=sim.speed*east+sim.lat*west,velocityZ=sim.lat*east-sim.speed*west
    const road=sim.road
    const velocityY=road.grade*(velocityX*road.rz-velocityZ*road.rx)-road.bank*(velocityX*road.rx+velocityZ*road.rz)
    const frame=roadFrame(road,yaw,this.listenerFrame??={})
    const pitch=cabin?sim.pitch||0:0,roll=cabin?sim.roll||0:0
    const lateral=Math.cos(roll),vertical=Math.sin(roll)*Math.cos(pitch),rearward=Math.sin(roll)*Math.sin(pitch)
    const across=lateral*Math.cos(frame.roll)-vertical*Math.sin(frame.roll)
    const up=lateral*Math.sin(frame.roll)+vertical*Math.cos(frame.roll)
    const behind=up*Math.sin(frame.pitch)+rearward*Math.cos(frame.pitch)
    const earEast=west*across-east*behind,earSouth=east*across+west*behind,earHeight=up*Math.cos(frame.pitch)-rearward*Math.sin(frame.pitch)
    for(let index=0;index<rivals.length;index++){
      const rival=rivals[index]
      const voice=this.opponents[index]??={engine:this.layer('sine',0),wake:this.layer('noise',0,'bandpass',0.65)}
      const {engine,wake}=voice
      const here=rival.road,{rx:rightX,rz:rightZ,bank,grade}=here
      const deltaX=here.x+rightX*rival.side-sim.x
      const deltaZ=here.z+rightZ*rival.side-sim.z
      const deltaY=here.y-bank*rival.side-sim.y
      const distance=Math.max(1,Math.hypot(deltaX,deltaZ,deltaY))
      const reset=fresh||voice.rival!==rival
      const hit=collisionEvent(voice,rival.damage,sim.clock,reset,car)
      voice.rival=rival
      if(distance>95){voice.lastClock=undefined;this.set(engine.gain,0);this.set(wake.gain,0);this.scraping(voice,sim,rival,0,0);continue}
      if(voice.car!==car){
        voice.car=car
        if(car.cyl)engine.source.setPeriodicWave(this.rivalWave)
        else engine.source.type='sine'
      }
      const sourceX=rightZ*rival.speed+rightX*rival.sideSpeed
      const sourceZ=-rightX*rival.speed+rightZ*rival.sideSpeed
      const sourceY=grade*rival.speed-bank*rival.sideSpeed
      const radial=sourceX*deltaX+sourceY*deltaY+sourceZ*deltaZ
      const spread=343**2-sourceX**2-sourceY**2-sourceZ**2
      const delay=spread>0?(Math.sqrt(radial*radial+spread*distance*distance)-radial)/spread:0
      const heardX=deltaX-delay*sourceX,heardY=deltaY-delay*sourceY,heardZ=deltaZ-delay*sourceZ
      const range=Math.max(1,delay*343)
      const pan=clamp((heardX*earEast+heardZ*earSouth+heardY*earHeight)/range,-0.95,0.95)
      if(engine.balance){this.set(engine.balance,pan);this.set(wake.balance,pan)}
      const listener=(velocityX*heardX+velocityY*heardY+velocityZ*heardZ)/range
      const source=(sourceX*heardX+sourceY*heardY+sourceZ*heardZ)/range
      const doppler=clamp((343+listener)/(343+source),0.62,1.6)
      const blocked=obstruction(sim,rival,deltaX,deltaY,deltaZ)
      const clarity=1-0.71*blocked
      const level=(cabin?0.63:1)*clamp((95-distance)/40)/(1+(range/8)**1.67)*(1-0.82*blocked)
      this.scraping(voice,sim,rival,pan,level)
      if(hit&&(sim.impact<0.12||distance>car.length+1)){
        if(hit.contact){
          const {forward,right}=hit.contact
          const sine=Math.sin(rival.heading),cosine=Math.cos(rival.heading)
          const along=forward*cosine-right*sine,across=forward*sine+right*cosine
          const hitX=deltaX+rightZ*along+rightX*across,hitZ=deltaZ-rightX*along+rightZ*across
          const hitY=deltaY+grade*along-bank*across
          const range=Math.max(1,Math.hypot(hitX,hitY,hitZ))
          const direction=clamp((hitX*earEast+hitZ*earSouth+hitY*earHeight)/range,-0.95,0.95)
          const amplitude=(cabin?0.63:1)*clamp((95-range)/40)/(1+(range/8)**1.67)*(1-0.82*blocked)
          if(amplitude>0)this.collision(hit,direction,range,amplitude*0.72)
        }else{
          const direction=clamp((deltaX*earEast+deltaZ*earSouth+deltaY*earHeight)/distance,-.95,.95)
          const amplitude=(cabin?.63:1)*clamp((95-distance)/40)/(1+(distance/8)**1.67)*(1-.82*blocked)
          this.collision(hit,direction,distance,amplitude*.72)
        }
      }
      const entering=reset||!Number.isFinite(voice.lastClock)||sim.clock-voice.lastClock>.4
      const combustion=opponentEngine(voice,rival,sim,reset,delay),rev=voice.heardRev
      const pitch=rev*car.rpm/60*doppler*(car.cyl?0.5:4)
      const gain=car.cyl?0.025+rev*combustion:rev*0.043
      const heading=here.yaw+rival.heading
      const rise=grade*Math.cos(rival.heading)-bank*Math.sin(rival.heading)
      const exhaust=car.cyl?clamp((heardX*Math.sin(heading)-heardZ*Math.cos(heading)+heardY*rise)/(range*Math.hypot(1,rise)),-1,1):0
      const detail=clarity*(car.cyl?530+rev*1690:4200)/(1+range/60)
      this.mix(engine,level*gain*(1+.21*exhaust),detail*(1+.24*exhaust),pitch)
      let water=0,shoulder=0,gravel=0,plunge=0,position=0,station=0
      if(entering||!sim.settings.wet)voice.pool=0
      for(const wheel of rival.wheels){
        if(sim.settings.wet){
          const bit=1<<wheel.corner
          if(wheel.load<=0||wheel.water<.76)voice.pool&=~bit
          else if(wheel.water>1.07&&!(voice.pool&bit)){
            voice.pool|=bit
            if(!entering&&rival.speed>9&&distance<45){
              const volume=waterFlux(wheel,rival.speed,Math.sqrt(wheel.load/wheel.staticLoad))
              plunge+=volume;position+=volume*wheel.offset;station+=volume*wheel.arm
            }
          }
        }
        if(wheel.load<=0)continue
        if(sim.settings.wet)water+=displacedWater(wheel,undefined,sim.clock)*0.25
        if(sim.path.track.city)continue
        const loose=unpaved(wheel)
        shoulder+=(loose+abrasiveContact(wheel)*.63+paverContact(wheel)*.78)*.25
        if(loose&&gravelContact(sim.path,here,rival.distance,rival.side,wheel,Math.sin(rival.heading),Math.cos(rival.heading)))gravel+=loose*.25
      }
      if(plunge){
        const ahead=station/plunge,side=position/plunge
        const sprayX=deltaX+ahead*Math.sin(heading)+side*Math.cos(heading)
        const sprayZ=deltaZ-ahead*Math.cos(heading)+side*Math.sin(heading)
        const sprayY=deltaY+ahead*rise-side*(bank*Math.cos(rival.heading)+grade*Math.sin(rival.heading))
        const sprayDistance=Math.max(1,Math.hypot(sprayX,sprayY,sprayZ))
        const direction=clamp((sprayX*earEast+sprayZ*earSouth+sprayY*earHeight)/sprayDistance,-.95,.95)
        const power=Math.sqrt(clamp(plunge/52)),energy=clamp((rival.speed-9)/33)*power
        const volume=(cabin?.14:.24)*energy*(1-.82*blocked)/(1+(sprayDistance/8)**1.67)
        this.burst(clarity*doppler*(1930+24*rival.speed),volume,.11+.08*power,sprayDistance/343,direction)
      }
      const flow=damagedFlow(sim,rival)
      const plank=plankContact(sim,rival)
      const stones=gravel*(sim.settings.wet?.34:1)
      const turbulence=0.078+water*0.123+shoulder*0.089+0.067*flow+.078*plank+stones*.062
      this.mix(wake,level*clamp(rival.speed/38)*turbulence,clarity*doppler*(410+rival.speed*13+water*870-shoulder*190+flow*460+plank*870+stones*741))
    }
  }
  update(sim,enabled){
    if(!sim||!enabled){
      this.idle()
      return
    }
    const {car,settings,rev,throttle,gear,shift,impact,clock}=sim
    const cabin=settings.cam===1,speed=Math.abs(sim.speed),pace=clamp(speed/84)
    const fresh=this.sim!==sim||!this.enabled||this.car!==car||clock<this.clock
    const elapsed=fresh?0:Math.min(.15,clock-this.clock)
    this.clock=clock
    if(this.car!==car){
      this.car=car;this.profile=voiceProfile(car)
      if(car.cyl)this.engine.forEach(({source},bank)=>{
        const waveform=cycleWave(this.context,this.profile,bank)
        source.setPeriodicWave(waveform)
        if(bank===0)this.rivalWave=waveform
      })
    }
    if(fresh){
      this.releaseBursts();this.releaseScrapes();this.releaseTunnel();this.releaseStructure()
      if(this.arena!==sim.path){
        this.releaseCrowd()
        this.arena=sim.path;this.crowd=spectatorField(sim.path)
      }
      this.wake()
      this.sim=sim;this.enabled=true;this.nextPop=0;this.blip=0
      this.set(this.master.gain,0.68,0.028)
    }
    this.set(this.cabin.frequency,cabin?3400:11800,0.08)
    this.windshield(sim,cabin)
    this.scraping(this.body,sim)
    const plank=plankContact(sim)
    if(plank){
      const scrape=this.plank??=this.layer('noise',0,'bandpass',1.7)
      this.mix(scrape,plank*(cabin?.22:.16),1410+19*speed,undefined,.012)
      this.plankUntil=clock+.23
    }else if(this.plank){
      this.set(this.plank.gain,0,.015)
      if(clock>=this.plankUntil){this.plank.release();this.plank=null}
    }
    const hit=collisionEvent(this.body,sim.damage,clock,fresh,car,impact)
    if(hit){
      const flank=hit.side??(Math.abs(sim.side)>sim.road.width?Math.sign(sim.side)*Math.cos(sim.yaw-sim.road.yaw):0)
      this.collision(hit,0.86*flank)
    }
    this.nearby(sim,cabin,fresh)
    const {competition,level,brightness}=this.profile
    const {turbo}=sim.setup,boost=turbo?clamp(sim.boost):0
    if(!fresh){
      if(this.gear!==gear&&sim.speed>4&&sim.setup.shiftTime>0){
        const {shiftTime,shiftTorque}=sim.setup
        const down=gear<this.gear,cut=1-shiftTorque
        const attack=clamp(1-shiftTime/.29),force=.29+.31*cut+.12*throttle
        this.burst((280+243*attack)*(down?.88:1),force*(cabin?1:.72),.049+shiftTime*.54)
        if(down&&car.cyl){
          this.blipLength=.046+.62*shiftTime
          this.blip=clock+this.blipLength
        }else if(car.cyl&&competition&&rev>0.56)this.burst(2200,.12+.31*cut,.052+shiftTime*.28,shiftTime*.31)
      }
      if(car.cyl&&this.throttle-throttle>0.36&&rev>0.45&&clock>this.nextPop){
        if(turbo){
          const [lag,share,,retention]=turbo
          const vent=clamp(Math.max(this.lastBoost,boost)-retention)*clamp((this.throttle-throttle)*1.2)
          if(vent>.045)this.burst(3320+rev*1380+vent*560,vent*(.087+.16*share),.127+.59*lag+.091*vent)
        }
        if(competition){
          this.burst(1800,0.56*rev,0.129,0.073)
          if(rev>0.76)this.burst(970,0.47*rev,0.116,0.154)
        }
        this.nextPop=clock+0.37
      }
    }
    this.gear=gear;this.throttle=throttle;this.lastBoost=boost
    const blip=this.blip>clock?clamp((this.blip-clock)/this.blipLength):0
    const torque=shift?(sim.setup.shiftTorque??.19):1
    const load=Math.max(throttle*torque*(sim.tc?0.79:1),blip*0.86)
    const rotation=rev*car.rpm/60,overrun=(1-throttle)*rev
    const idle=0.007*Math.sin(clock*16)+0.011*Math.sin(clock*23.7)
    const cycle=rotation*0.5*(1+idle*(1-rev)**2+0.039*blip)
    const exhaust=car.cyl?level*(0.12+rev*0.074+load*0.29+overrun*0.046):0
    const opening=this.profile.gt3Road?clamp((rev*car.rpm-3900)/2300+load*.35):1
    const cutoff=brightness*(355+rev*1480+load*2350)*(.78+.22*opening)
    this.mix(this.engine[0],exhaust,cutoff,cycle,0.018)
    this.mix(this.engine[1],exhaust,cutoff*0.956,cycle,0.018)
    this.mix(this.engine[2],exhaust*(cabin?1.53:0.86),brightness*(570+rev*1210),cycle,0.021)
    this.mix(this.intake,car.cyl?(0.027+load*0.15+overrun*0.052)*rev:0,538+rev*1360)
    this.mix(this.boost,0.133*boost,1900+rev*1650+boost*500,undefined,turbo?turbo[0]*.12+.019:.055)
    const energy=sim.energy
    const recovering=energy?Math.sqrt(clamp(energy.regenKW*1000/energy.recovery)):0
    const driving=energy?Math.sqrt(clamp(energy.driveKW*1000/energy.peak)):0
    const electric=energy?clamp(speed/3)*(car.cyl?0.38:1)*((car.cyl?0:0.023)+driving*0.094+recovering*0.085):0
    const ev=energy?.type==='EV'
    const rearRotation=ev?axleRotation(sim,2):rotation
    if(ev){
      const torque=energy.motorTorque
      const frontCount=torque.length===4?2:1
      let front=0,rear=0
      for(let index=0;index<torque.length;index++){
        if(index<frontCount)front+=Math.abs(torque[index])
        else rear+=Math.abs(torque[index])
      }
      const share=front+rear?front/(front+rear):energy.frontShare
      const frontRotation=axleRotation(sim,0)
      const motor=this.frontMotor??=this.layer('sine',0)
      this.mix(motor,electric*(.17+.68*share)*clamp(frontRotation/8),3800,frontRotation*6,.022)
      this.mix(this.motor,electric*(.87-.68*share)*clamp(rearRotation/8),4500,rearRotation*4,.022)
      this.mix(this.inverter,electric*.39,6800,Math.max(frontRotation,rearRotation)*(recovering>.13?8:12))
    }else{
      this.mix(this.motor,electric,4500,rotation*4)
      this.mix(this.inverter,electric*.39,6800,rotation*(recovering>.13?8:12))
    }
    const reverse=sim.speed<-.3&&car.cyl
    const transmission=reverse?.061:competition?.024:.008
    const whine=transmission*clamp(speed/(reverse?6:20))*(.48+load+overrun)*(cabin?1.84:1)*(.42+.58*torque)
    this.mix(this.transmission,whine,reverse?2540:3700,gearMesh(sim,speed),shift?.017:.032)
    const wheels=sim.wheels
    let power=0,temperature=0,imbalance=0,fade=0
    for(const wheel of wheels){
      if(!wheel.brakeHeat)continue
      power+=wheel.brakeHeat
      temperature+=wheel.brakeTemp*wheel.brakeHeat
      imbalance+=wheel.side*wheel.brakeHeat
      fade+=clamp((wheel.brakeTemp-sim.setup.brakes.fade)/sim.setup.brakes.range)*wheel.brakeHeat
    }
    const brakeHeat=power?clamp(temperature/(power*sim.setup.brakes.fade)):0
    const hot=power?fade/power:0
    const friction=clamp(speed/3.5)*Math.sqrt(clamp(power/(car.mass*9.81*Math.max(3,speed))))
    if(this.brakes.balance)this.set(this.brakes.balance,power?0.76*imbalance/power:0)
    this.mix(this.brakes,friction*(0.053+0.076*(1-pace)+0.063*brakeHeat+0.056*hot),1840+speed*6.4+brakeHeat*185+hot*438)
    this.mix(this.abs,sim.abs?0.043:0,260,63+pace*9,0.017)
    const {path}=sim,{track}=path
    const station=wrap(sim.progress,track.length),cover=shelter(track,station,sim.side)
    const tunnel=track.id==='MC'?cover:0,passage=track.id==='MC'?0:cover
    const openSky=settings.wet?(1-tunnel)*(1-passage**4*0.68):0
    const wash=sprayWash(sim)
    const flow=damagedFlow(sim),composite=panelComposite(car)
    const roadWidth=path.get(sim.index).width??track.width
    const leftWall=wallRange(sim,-1,5.48),rightWall=wallRange(sim,1,5.48)
    const angle=sim.yaw-sim.road.yaw
    const span=0.5*(Math.abs(Math.cos(angle))*car.width+Math.abs(Math.sin(angle))*car.length)
    const verge=clamp((Math.abs(sim.side)-roadWidth*0.29)/(roadWidth*0.83))
    const structure=Math.max(passage*0.92,verge*0.45)*(1-tunnel)
    if(track.id==='MC'&&station>1530&&station<1860){
      this.tunnel??=tunnelVoice(this.context,this.cabin,this.compressor)
      this.tunnel.update(sim,tunnel,cabin)
    }else if(this.tunnel)this.releaseTunnel()
    if(structure>0.012){
      this.structure??=structureVoice(this.context,this.cabin,this.compressor)
      this.structure.update(sim,cabin,structure,leftWall,rightWall)
    }else if(this.structure)this.releaseStructure()
    for(let index=0;index<2;index++){
      const side=this.sides[index],{wind,road,spray,kerb,scrub,squeal}=side
      const cheers=this.crowd[index],phase=station/path.step
      const first=Math.floor(phase)%path.count,second=(first+1)%path.count
      const presence=clamp(cheers[first]+(cheers[second]-cheers[first])*(phase-Math.floor(phase)))*(1-tunnel)
      if(presence>0||side.spectators){
        const pan=index?0.8:-0.8
        const crowd=side.spectators??={voices:this.layer('noise',pan,'bandpass',3.9),whistles:this.layer('noise',pan,'bandpass',17)}
        const distance=clamp(1+(index?1:-1)*sim.side/36,0.4,1.4)
        const swell=0.89+0.14*Math.sin(clock*3.71+index)+0.06*Math.cos(clock*8.2+index*4)
        const loudness=presence*distance*swell*(cabin?0.047:0.11)*(0.45+0.55*clamp(speed/24))
        this.mix(crowd.voices,loudness,709+85*Math.sin(clock*2.8+index),undefined,0.1)
        this.mix(crowd.whistles,loudness*0.49*clamp(Math.sin(clock*2.06+index*1.32))**4,1940+124*Math.sin(clock*4.32+index),undefined,0.05)
        if(settings.wet&&presence>0.002){
          const roof=crowd.roof??=this.layer('noise',pan,'bandpass',1.2)
          const range=(index?rightWall:leftWall)+10.6
          const gain=presence*openSky*(cabin?.022:.048)*clamp(22/Math.max(1,range),.42,1.55)
          const patter=.8+.125*Math.sin(clock*19.7+index*3.11)+.075*Math.cos(clock*26.45+index*4.24)
          this.mix(roof,gain*patter,(cabin?1940:3560)/(1+Math.max(0,range)*.012),undefined,.06)
          crowd.until=clock+.4
        }else if(crowd.roof){
          this.set(crowd.roof.gain,0,.054)
          if(clock>=crowd.until||!settings.wet){crowd.roof.release();crowd.roof=null}
        }
      }
      if(settings.wet){
        side.rain??=this.layer('noise',index?0.92:-0.92,'bandpass',0.27)
        const patter=1+Math.sin(clock*13.7+index*3)*0.12+Math.sin(clock*29.8+index)*0.068
        const mist=index?wash.right:wash.left
        const offset=(index?1:-1)*car.width*.38
        const shade=cover?shelter(track,station-offset*Math.sin(angle),sim.side+offset*Math.cos(angle)):0
        const sky=track.id==='MC'?1-shade:1-.68*shade**4
        const shower=sky*(cabin?0.022:0.014)*(1+0.33*pace)+mist*(cabin?0.096:0.055)
        this.mix(side.rain,shower*patter,(cabin?1740:5200)*(1-0.32*mist),undefined,0.026)
      }else if(side.rain){side.rain.release();side.rain=null}
      const front=wheels[index],rear=wheels[index+2]
      const frontLoad=Math.sqrt(clamp(front.load/front.staticLoad,0,1.6)),rearLoad=Math.sqrt(clamp(rear.load/rear.staticLoad,0,1.6))
      this.wheelNoise(sim,index,frontLoad,cabin);this.wheelNoise(sim,index+2,rearLoad,cabin)
      if(fresh)side.nextRattle=clock+0.21
      if(settings.damage!==false&&sim.damage.total>0.16&&speed>7&&clock>=side.nextRattle&&impact<0.12){
        const damage=sim.damage,flank=index?damage.right:damage.left
        const forward=suspensionStrike(front)*Math.max(flank,damage.front)
        const behind=suspensionStrike(rear)*Math.max(flank,damage.rear)
        const shake=clamp((Math.max(forward,behind)-0.14)/0.62)
        if(shake>0){
          const frequency=(forward>behind?1220:937)*(1+panelComposite(car)*0.37)
          const intensity=shake*(cabin?0.34:0.23),pan=index?0.71:-0.71
          this.burst(frequency,intensity,0.053,0,pan)
          this.burst(frequency*0.68,intensity*0.57,0.044,0.026+shake*0.013,pan)
          side.nextRattle=clock+0.147+0.126*(1-shake)
        }
      }
      const frontStop=front.compression>0&&frontLoad?front.stop:0
      const rearStop=rear.compression>0&&rearLoad?rear.stop:0
      const strike=Math.max(frontStop,rearStop)
      if(fresh||strike<0.16)side.bottomed=false
      if(strike>0.56&&!side.bottomed){
        side.bottomed=true
        if(!fresh&&speed>4&&clock>=(side.nextStop??0)){
          const wheel=frontStop>rearStop?front:rear
          const impulse=clamp(0.42*strike+Math.abs(wheel.bumpVelocity)*0.48+Math.abs(wheel.velocity)*0.64)
          this.burst(wheel.front?390:305,impulse*(cabin?0.92:0.52),0.134,0,index?0.66:-0.66)
          side.nextStop=clock+0.16
        }
      }
      if(fresh)side.nextStop=0
      const contact=(frontLoad+rearLoad)*0.5
      const frontLoose=track.city?0:unpaved(front)*frontLoad,rearLoose=track.city?0:unpaved(rear)*rearLoad
      const loose=Math.max(frontLoose,rearLoose)
      const gravel=loose&&Math.max(
        frontLoose&&gravelContact(path,sim.road,station,sim.side,front,Math.sin(angle),Math.cos(angle))?frontLoose:0,
        rearLoose&&gravelContact(path,sim.road,station,sim.side,rear,Math.sin(angle),Math.cos(angle))?rearLoose:0)
      if(!gravel||settings.wet||speed<=5||fresh)side.stones=0
      else{
        side.stones+=elapsed*Math.min(12,speed*.22)*clamp(gravel)
        if(side.stones>=1){
          side.stones-=Math.min(side.stones,.76+Math.random()*.48)
          const size=Math.random(),strength=clamp(gravel)*clamp((speed-5)/34)
          const level=strength*(.055+.18*size)*(cabin?1:.72)
          this.burst(4130-size*2420,level,.021+.033*size,0,index?.78:-.78)
        }
      }
      const abrasive=(abrasiveContact(front)*frontLoad+abrasiveContact(rear)*rearLoad)*.5
      const clipping=Math.max(kerbContact(front)*frontLoad,kerbContact(rear)*rearLoad)
      const frontPeak=kerbPeak(front,clock),rearPeak=kerbPeak(rear,clock)
      const peak=Math.max(frontPeak,rearPeak)
      if(fresh||peak<.14)side.onKerb=false
      if(peak>.39&&!side.onKerb){
        side.onKerb=true
        if(!fresh&&speed>4&&strike<.56&&clock>=(side.nextKerb??0)){
          const energy=clamp(peak)*clamp(speed/19)
          this.burst((frontPeak>=rearPeak?612:458)+pace*184,energy*(cabin?.41:.28),.055+energy*.039,0,index?.76:-.76)
          side.nextKerb=clock+.074
        }
      }
      if(fresh)side.nextKerb=0
      const sideways=clamp((Math.abs(sim.lat)-speed*.34-1.6)/8)
      const frontSpin=wheelspin(front),rearSpin=wheelspin(rear)
      const frontSlip=Math.max(front.slip,frontSpin)*frontLoad,rearSlip=Math.max(rear.slip,rearSpin)*rearLoad
      const slip=Math.max(frontSlip,rearSlip,sideways*contact)
      const locking=clamp(Math.max(clamp((-front.slipRatio-0.28)/0.62)*frontLoad,clamp((-rear.slipRatio-0.28)/0.62)*rearLoad))
      const rubbing=frontSlip>rearSlip?front:rear
      const heated=clamp((rubbing.temperature-sim.setup.optimum+12)/55)
      const roll=clamp(speed/20),wet=settings.wet
      const water=wet?displacedWater(front,frontLoad,clock)*0.58+displacedWater(rear,rearLoad,clock)*0.42:0
      const hydro=wet&&contact?(front.hydro*frontLoad+rear.hydro*rearLoad)/(2*contact):0
      const paving=(paverContact(front)*frontLoad+paverContact(rear)*rearLoad)*.5
      const crossing=paving?Math.abs((sim.speed-front.offset*sim.yawRate)*Math.cos(angle)-sim.lat*Math.sin(angle)):0
      if(crossing>2){
        const rate=crossing/(4.12/16)
        if(!side.pavers){
          side.pavers=this.layer('triangle',index?.68:-.68)
          side.pavers.frequency.value=rate
        }
        const pressure=paving*clamp((crossing-2)/17)*(1-hydro)
        this.mix(side.pavers,pressure*(cabin?.12:.086),410+pace*220,rate,.017)
        side.pavers.until=clock+.24
      }else if(side.pavers){
        this.set(side.pavers.gain,0,.017)
        if(clock>=side.pavers.until){side.pavers.release();side.pavers=null}
      }
      const frontDepth=wet&&frontLoad?front.water:0,rearDepth=wet&&rearLoad?rear.water:0
      if(fresh||frontDepth<0.76)side.frontPool=false
      if(fresh||rearDepth<0.76)side.rearPool=false
      const frontEntry=frontDepth>1.07&&!side.frontPool,rearEntry=rearDepth>1.07&&!side.rearPool
      if(frontEntry||rearEntry){
        if(frontEntry)side.frontPool=true
        if(rearEntry)side.rearPool=true
        if(!fresh&&speed>9){
          const frontSpeed=frontEntry?Math.hypot(sim.speed-front.offset*sim.yawRate,sim.lat+front.arm*sim.yawRate):0
          const rearSpeed=rearEntry?Math.hypot(sim.speed-rear.offset*sim.yawRate,sim.lat+rear.arm*sim.yawRate):0
          const influx=waterFlux(front,frontSpeed,frontLoad)+waterFlux(rear,rearSpeed,rearLoad)
          const splash=Math.sqrt(clamp(influx/43))
          this.burst((frontEntry?2040:1760)+pace*1150,roll*splash*(0.25+pace*0.36),0.11+0.1*splash,0,index?0.74:-0.74)
        }
      }
      const jitter=Math.sin(clock*29+index*4)*33+Math.sin(clock*18.7+index)*19
      const draft=sim.draft||0
      const flutter=1-draft*(0.26+0.114*Math.sin(clock*28.1+index*1.9)+0.068*Math.cos(clock*39.7))
      const flank=index?sim.damage.right:sim.damage.left
      const exposure=flow*(flank*0.74+sim.damage.front*0.51+sim.damage.rear*0.34)
      this.mix(wind,pace**1.6*(cabin?0.16:0.25)*flutter*(1+0.6*exposure),375+pace*(855-337*draft+exposure*434))
      if(exposure>0.025){
        const face=flank*0.74>Math.max(sim.damage.front*0.51,sim.damage.rear*0.34)?index+2:sim.damage.front*0.51>sim.damage.rear*0.34?0:1
        const pulse=panelPulse(clock,composite,face)
        const whistle=side.whistle??=this.layer('noise',index?0.74:-0.74,'bandpass',6.8)
        const frequency=(510+23*speed)*(1+0.082*composite+0.04*pulse+0.034*index)
        this.mix(whistle,pace*exposure*(cabin?0.096:0.134)*(1+0.37*pulse),frequency,undefined,0.016)
        side.whistleUntil=clock+0.22
      }else if(side.whistle){
        this.set(side.whistle.gain,0,0.026)
        if(clock>=side.whistleUntil){side.whistle.release();side.whistle=null}
      }
      const wallClearance=(index?rightWall:leftWall)-span
      const wallContact=clamp((1.72-wallClearance)/0.78)
      this.mix(side.wall,roll*wallContact*(0.017+Math.abs(sim.lat)*0.0042)*(0.72+0.28*Math.sin(clock*47+index*2)**2),690+pace*920+Math.abs(sim.lat)*73)
      const gravelRumble=gravel?0.54+0.087*Math.sin(station*2.19+index*3.7)+0.074*Math.sin(station*3.51):0.43
      const roadTone=150+pace*212
      const grit=clamp(((front.dirt||0)*frontLoad+(rear.dirt||0)*rearLoad)*.5)*(1-clamp(loose))
      const roughness=abrasive*(wet?.8:1)
      const rumble=loose*gravelRumble+grit*.19+roughness*(.17+.12*pace)+paving*.19
      const spectrum=roadTone+clamp(loose)*((gravel?710+pace*265:495)-roadTone)+grit*173+roughness*428+paving*264
      this.mix(road,roll*((0.13+0.26*pace)*contact+rumble)*(1-hydro),spectrum)
      const spinWash=wet?Math.max(frontSpin,rearSpin):0
      this.mix(spray,Math.max(roll,spinWash*.34)*water*(0.104+0.136*pace),1370+pace*2110-hydro*920+spinWash*210,undefined,0.046)
      const steam=wet?clamp(.64*brakeSteam(front,clock)*frontLoad+.53*brakeSteam(rear,clock)*rearLoad)*Math.max(clamp((speed-2)/20),spinWash*.32):0
      if(steam>.02){
        const hiss=side.steam??=this.layer('noise',index?.72:-.72,'bandpass',1.64)
        this.mix(hiss,steam*(cabin?.057:.104),3870+1600*steam,undefined,.03)
        side.quietAt=clock+.4
      }else if(side.steam){
        this.set(side.steam.gain,0,.076)
        if(fresh||!wet||clock>=side.quietAt){side.steam.release();side.steam=null}
      }
      this.mix(kerb,Math.max(clipping*sim.curb,peak*.64)*0.177,420,24+speed*1.24,0.011)
      const frictionTone=1+0.39*locking+0.13*heated
      this.mix(scrub,slip*0.365*frictionTone+roll*(contact*(wet?0.045:0.014)+roughness*.056),(wet?1930:880+pace*335)*(1-0.27*locking)+roughness*297)
      const pitch=670+pace*199-slip*154+jitter+index*110-112*locking-51*heated
      const compound=wet?0.53:1.12
      this.mix(squeal,slip**1.3*(compound+clamp(loose)*(0.14-compound))*(1-hydro)*(1-0.45*locking),pitch)
    }
  }
}

let audio
export function soundOn(){
  const Context=window.AudioContext||window.webkitAudioContext
  if(!Context)return
  if(!audio){
    let context
    try{
      context=new Context({latencyHint:'interactive'})
      audio=new RaceAudio(context)
    }catch(error){
      context?.close().catch(()=>{})
      console.warn('无法初始化赛车音频',error)
      return
    }
  }
  audio.wake()
}
export function sound(sim,enabled){audio?.update(sim,enabled)}

if(typeof window!=='undefined')window.addEventListener('pagehide',event=>{
  if(!audio)return
  if(event.persisted){audio.idle(true);return}
  audio.close()
  audio=null
})
