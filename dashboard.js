import * as T from 'three'
import {texture,touringSpoiler} from './models.js'
import {shiftPattern} from './coachkit.js'
import {drivingBackwards,practiceGoal} from './lap-results.js'

const tau=Math.PI*2
const light='#f6f9fb',subtle='#b4c3d2',red='#ff453d'

export function indicatedGear(sim,forward=sim.gear){
  if(sim.reversing)return 'R'
  if(sim.setup?.gearbox==='cvt')return 'D'
  if(forward==='D'&&sim.setup?.gears?.length>1)forward=`D${sim.gear}`
  if(sim.manualHold>0&&forward===`D${sim.gear}`)return `M${sim.gear}`
  return forward
}
function rollingBack(sim){
  return !sim.reversing&&sim.speed<-.035
}
function handbrakeLevel(sim){
  return sim.handTravel>=0.045?Math.round(sim.handTravel*100):0
}
function emptyBattery(sim){
  return sim.energy?.type==='EV'&&sim.energy.soc<=0
}
function pedalStatus(sim){
  if(sim.finished||sim.reversing)return ''
  if(sim.reverseTime>0)return 'R…'
  if(sim.reverseCoast)return 'BWD'
  if(sim.assistBrake>0)return 'BAS'
  if(emptyBattery(sim))return '0%'
  if(sim.assistThrottle===0)return 'CUT'
  if(sim.assistThrottle<1)return 'LIM'
  if(rollingBack(sim))return 'ROLL'
  if(sim.hillHold>0&&sim.speed===0)return sim.brake||sim.handTravel||sim.throttle||drivingBackwards(sim)?'HOLD':'GAS'
  return ''
}
function pedalTint(status){
  if(status==='0%')return red
  return status==='GAS'?'#62e6b0':status==='HOLD'?'#75caff':'#ffbe41'
}
function pedalLevel(sim,status){
  if(status==='R…')return sim.reverseTime/0.42
  if(status==='BAS')return sim.assistBrake
  if(status==='LIM')return sim.assistThrottle
  if(status==='HOLD'||status==='GAS')return sim.hillHold/1.25
  return 0
}
function driveLabel(sim,normal='GAS'){
  if(sim.reversing)return 'REV'
  if(sim.reverseCoast||sim.assistBrake>0||sim.assistThrottle===0)return 'OFF'
  return sim.assistThrottle<1?'LIM':normal
}
function brakeLabel(sim,normal='BRK'){
  return sim.assistBrake>0&&sim.assistBrake===sim.brake?'BAS':normal
}
function upshiftLight(sim,threshold=0.95){
  return !sim.finished&&sim.rev>=threshold&&sim.speed>0&&!sim.reversing&&!sim.shift&&sim.gear<sim.setup?.gears?.length
}
function drsStatus(sim){
  if(sim.finished)return ''
  const ready=sim.drsReady&&!sim.brake&&!sim.handTravel&&!sim.settings.wet
  const opening=ready&&sim.drsRequest!==false
  if(sim.trim>0.1)return opening?'DRS OPEN':'CLOSING'
  return opening?'OPENING':ready?'DRS READY':''
}
function wingAngle(sim){
  return -0.35+0.35*sim.trim-0.48*sim.airbrake
}
function driveLamps(ctx,sim,east,down,size,includeFaults=true){
  const lamps=[]
  if(includeFaults){
    const pressure=pressureWarning(sim),damage=sim.settings.damage===false?0:sim.damage?.total||0
    if(sim.wheels?.some(wheel=>wheel.brakeTemp>750))lamps.push(['BRK',red])
    if(pressure)lamps.push(['TP',pressure===2?red:'#ffbe41'])
    if(damage>0.05)lamps.push(['DMG',damage>0.33?red:'#ffbe41'])
  }
  if(handbrakeLevel(sim))lamps.push(['HB',red])
  const status=pedalStatus(sim)
  if(status)lamps.push([status,pedalTint(status)])
  if(sim.manualHold>0&&!sim.reversing&&lamps.length<4)lamps.push(['M','#75caff'])
  if(!lamps.length)return false
  const spacing=8.7/Math.max(3,lamps.length)
  for(const [index,[sign,tint]] of lamps.entries()){
    const center=east+(index-(lamps.length-1)/2)*size*spacing
    const width=(spacing-0.18)*size
    ctx.fillStyle=tint;ctx.fillRect(center-width/2,down-size*0.65,width,size*1.3)
    label(ctx,sign,center,down,Math.min(size,width/(sign.length*0.8)),'#10161c',700)
  }
  return true
}
function panelRefresh(period){
  let previous=-Infinity,lastGear,lastHand,lastShift,lastManual,lastStatus,lastReset
  let lastLap,lastValid,lastFinish
  return sim=>{
    const gear=sim.reversing?'R':sim.gear,hand=handbrakeLevel(sim)
    const shift=sim.shift>0,manual=sim.manualHold>0,status=pedalStatus(sim)
    const handChanged=!!hand!==!!lastHand||sim.clock===previous&&hand!==lastHand
    const lapChanged=sim.lap!==lastLap||sim.valid!==lastValid||sim.finished!==lastFinish
    if(!lapChanged&&sim.clock>=previous&&sim.clock-previous<period&&gear===lastGear&&!handChanged&&shift===lastShift&&manual===lastManual&&status===lastStatus&&sim.resetSerial===lastReset)return false
    lastLap=sim.lap;lastValid=sim.valid;lastFinish=sim.finished
    previous=sim.clock;lastGear=gear;lastHand=hand;lastShift=shift;lastManual=manual;lastStatus=status;lastReset=sim.resetSerial
    return true
  }
}

function label(ctx,value,east,down,size,color=light,weight=600,slant=false){
  ctx.font=`${slant?'italic ':''}${weight} ${size}px Arial,sans-serif`
  ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(value,east,down)
}
function ring(ctx,east,down,radius,start,end,color,width){
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.arc(east,down,radius,start,end);ctx.stroke()
}
function circle(ctx,east,down,radius,color){
  ctx.fillStyle=color;ctx.beginPath();ctx.arc(east,down,radius,0,tau);ctx.fill()
}
function line(ctx,from,to,color,width){
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(...from);ctx.lineTo(...to);ctx.stroke()
}
function lapTime(sim){
  return sim.finished?sim.last:sim.time
}
function practiceStart(sim){
  return sim.practiceTarget!=null&&sim.lap===1&&!sim.settings.race
}
function lapLabel(sim){
  return practiceStart(sim)?'OUT LAP':'LAP '+sim.lap
}
function lapValid(sim){
  return sim.finished?sim.lastValid:sim.valid
}
function clock(sim){
  const tenths=Math.round(lapTime(sim)*10)
  return `${Math.floor(tenths/600)}:${(tenths%600/10).toFixed(1).padStart(4,'0')}`
}
function pressureLevel(wheel,damageEnabled){
  const low=wheel.pressureKPa<wheel.hotPressureKPa*0.8
  if(damageEnabled&&wheel.leakRate>0)return wheel.pressureLoss>=0.2||low?2:1
  return low?1:0
}
function pressureWarning(sim){
  if(!sim.car||sim.car.type==='C'||[3,5,11,31,38,41,42,43].includes(sim.car.id))return 0
  let level=0
  for(const wheel of sim.wheels||[])level=Math.max(level,pressureLevel(wheel,sim.settings.damage!==false))
  return level
}
function warnings(ctx,sim,east,down,size,activeOnly=false){
  const damage=sim.settings.damage===false?0:sim.damage?.total||0
  const hot=sim.wheels?.some(wheel=>wheel.brakeTemp>750)
  const pressure=pressureWarning(sim)
  const hand=handbrakeLevel(sim),status=pedalStatus(sim),manual=sim.manualHold>0&&!sim.reversing
  const shifting=sim.shift>0&&!sim.reversing&&sim.setup?.shiftTime>0
  if(activeOnly&&!sim.abs&&!sim.tc&&!hot&&damage<=0.05&&!pressure&&!hand&&!status&&!manual&&!shifting)return false
  const states=[['ABS',sim.abs,'#ffbe41'],['TC',sim.tc,'#ffbe41'],['DMG',false,'#ffbe41']]
  const free=[2]
  if(!sim.tc)free.push(1)
  if(!sim.abs)free.push(0)
  const overflow=[]
  const reserve=(word,tint)=>{
    if(free.length)states[free.shift()]=[word,true,tint]
    else overflow.push([word,tint])
  }
  if(hot)reserve('BRK',red)
  if(pressure)reserve('TP',pressure===2?red:'#ffbe41')
  if(damage>0.05)reserve('DMG',damage>0.33?red:'#ffbe41')
  if(hand)reserve('HB',red)
  if(status)reserve(status,pedalTint(status))
  if((manual||shifting)&&free.length)states[free.shift()]=[manual?'M':'D',true,shifting?'#a5f6df':'#75caff']
  for(const [index,[word,tint]] of overflow.entries()){
    const spacing=size*2.92*Math.min(1,3/overflow.length)
    const left=east+spacing*index-size*4.2
    const width=spacing-size*0.36
    ctx.fillStyle=tint;ctx.fillRect(left,down,width,size*0.74)
    label(ctx,word,left+width/2,down+size*0.38,Math.min(size*0.69,width/(word.length*0.8)),'#0b0e10',700)
    const level=word==='HB'?sim.handTravel:pedalLevel(sim,word)
    if(level){
      ctx.fillStyle=light;ctx.fillRect(left,down+size*0.64,width*level,size*0.1)
    }
  }
  for(const [index,[word,active,tint]] of states.entries()){
    const offset=east+(index-1)*size*2.92
    if(overflow[index]){
      const width=size*2.56
      ctx.fillStyle=tint;ctx.fillRect(offset-width/2,down-size*0.74,width,size*0.74)
      label(ctx,word,offset,down-size*0.36,size*0.69,'#0b0e10',700)
      continue
    }
    if(word==='TP'){
      ctx.save();ctx.translate(offset,down);ctx.scale(size,size)
      ctx.fillStyle='#262d35';ctx.fillRect(-1.28,-0.74,2.56,1.48)
      ctx.strokeStyle=tint;ctx.lineWidth=0.124;ctx.lineCap='round'
      ctx.beginPath();ctx.moveTo(-0.56,-0.52)
      ctx.quadraticCurveTo(-0.98,0,-0.62,0.43);ctx.lineTo(0.62,0.43)
      ctx.quadraticCurveTo(0.98,0,0.56,-0.52)
      for(let tooth=-2;tooth<=2;tooth++){ctx.moveTo(tooth*0.227,0.43);ctx.lineTo(tooth*0.227,0.54)}
      ctx.moveTo(0,-0.46);ctx.lineTo(0,0.015);ctx.stroke()
      circle(ctx,0,0.227,0.075,tint);ctx.restore();continue
    }
    ctx.fillStyle=active?tint:'#262d35';ctx.fillRect(offset-size*1.28,down-size*0.74,size*2.56,size*1.48)
    label(ctx,word,offset,down,word.length>3?size*0.8:size,active?'#0b0e10':'#969fa8',700)
    const pedal=pedalLevel(sim,word)
    if(word==='HB'||word==='M'||word==='D'||pedal){
      const level=pedal||(word==='HB'?sim.handTravel:shifting?1-sim.shift/sim.setup.shiftTime:sim.manualHold/2.5)
      ctx.fillStyle=word==='HB'?'#461f24':'#163452';ctx.fillRect(offset-size*1.28,down+size*0.5,size*2.56,size*0.24)
      ctx.fillStyle=light;ctx.fillRect(offset-size*1.28,down+size*0.5,size*2.56*T.MathUtils.clamp(level,0,1),size*0.24)
    }
  }
  return true
}
function glint(ctx,width,height){
  ctx.save()
  ctx.lineWidth=Math.max(1,height*0.008);ctx.strokeStyle='#a7c8e826'
  ctx.strokeRect(0,0,width,height);ctx.restore()
}
function routeOutline(ctx,path){
  const bounds=new T.Box3().setFromPoints(path.points),center=bounds.getCenter(new T.Vector3()),size=bounds.getSize(new T.Vector3())
  const scale=Math.min(182/size.x,136/size.z)
  const mapPoint=point=>[1021+(point.x-center.x)*scale,210+(point.z-center.z)*scale]
  ctx.beginPath();path.points.forEach(point=>ctx.lineTo(...mapPoint(point)));ctx.closePath();ctx.lineWidth=5;ctx.strokeStyle='#b9cdd8';ctx.stroke()
  return mapPoint
}
function needle(ctx,east,down,angle,radius,tint){
  ctx.save();ctx.translate(east,down);ctx.rotate(angle)
  ctx.shadowColor='#000';ctx.shadowOffsetY=3;ctx.shadowBlur=6
  ctx.fillStyle=tint;ctx.beginPath();ctx.moveTo(-28,5);ctx.lineTo(radius,2);ctx.lineTo(radius,-2);ctx.lineTo(-28,-5);ctx.closePath();ctx.fill()
  ctx.restore();circle(ctx,east,down,14,'#020408');ring(ctx,east,down,13,0,tau,'#737781',1.5)
}
function backdrop(car){
  const canvas=document.createElement('canvas');canvas.width=1440;canvas.height=416
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#030508';ctx.fillRect(0,0,1440,416)
  for(const [east,radius] of [[153,128],[419,154],[1287,128],[1021,154],[720,202]]){
    const gradient=ctx.createRadialGradient(east,204,18,east,204,radius)
    gradient.addColorStop(0,'#20272d');gradient.addColorStop(0.86,'#0d121a');gradient.addColorStop(1,'#020306')
    circle(ctx,east,208,radius,gradient);ring(ctx,east,208,radius-1,0,tau,east===720?'#757981':'#424b54',3)
    ring(ctx,east,208,radius-10,Math.PI*0.755,Math.PI*2.245,'#b4c0c9',2)
  }
  const maxTicks=car.cyl?Math.ceil(car.rpm/1000)+1:10
  const redline=car.cyl?car.rpm/(maxTicks*1000):0.94
  for(let step=0;step<=10*maxTicks;step++){
    const ratio=step/(10*maxTicks),angle=Math.PI*(0.735+ratio*1.53),major=step%10===0
    const mark=radius=>[720+Math.cos(angle)*radius,208+Math.sin(angle)*radius]
    const tint=ratio>=redline?red:light
    line(ctx,mark(190),mark(major?168:step%5===0?175:182),tint,major?5:2)
    if(major)label(ctx,car.cyl?step/10:step,...mark(145),maxTicks>11?23:28,tint,700,true)
  }
  ring(ctx,720,208,184,Math.PI*(0.735+redline*1.53),Math.PI*2.265,'#ff211aa0',16)
  label(ctx,car.id===33?'GT3 RS':car.name.slice(0,12),720,120,26,light,800,true)
  label(ctx,car.cyl?'RPM × 1000':'POWER %',720,151,18,subtle)
  for(let step=0;step<=40;step++){
    const angle=Math.PI*(0.75+step*1.5/40),tick=radius=>[419+Math.cos(angle)*radius,208+Math.sin(angle)*radius]
    line(ctx,tick(144),tick(step%5===0?125:136),light,step%5===0?4:1.5)
    if(step%5===0)label(ctx,step*10,...tick(103),19,subtle)
  }
  label(ctx,'km/h',419,254,22,subtle);label(ctx,'LAP',419,305,19,subtle)
  label(ctx,'G-FORCE',153,132,23)
  for(const radius of [28,56])ring(ctx,153,210,radius,0,tau,'#5f707f',1.5)
  line(ctx,[87,210],[219,210],'#8594a2',1.5);line(ctx,[153,145],[153,275],'#8594a2',1.5)
  label(ctx,'TRACK',1021,95,24)
  label(ctx,'INPUT',1287,131,21)
  ctx.fillStyle='#343d49';ctx.fillRect(1264,176,94,18);ctx.fillRect(1264,222,94,18)
  return canvas
}

function telemetry(car,compact){
  const width=compact?800:1440,height=compact?218:416
  const map=texture(width,height,()=>{}),ctx=map.image.getContext('2d')
  map.generateMipmaps=false;map.minFilter=T.LinearFilter
  const refresh=panelRefresh(compact?0.09:0.032)
  function update(sim){
    if(!refresh(sim))return
    const speed=Math.round(Math.abs(sim.speed)*3.6),gear=indicatedGear(sim,car.cyl?sim.gear:'D')
    ctx.fillStyle='#070b10';ctx.fillRect(0,0,width,height)
    if(compact){
      ctx.fillStyle='#131920';ctx.fillRect(0,0,width,54)
      label(ctx,'TRACK',87,29,28,light,700,true)
      warnings(ctx,sim,381,27,26)
      label(ctx,sim.settings.wet?'WET':'DRY',677,29,26,subtle)
      ctx.fillStyle=red;ctx.fillRect(21,51,132,4)
      label(ctx,clock(sim),165,110,61,lapValid(sim)?light:red,700)
      label(ctx,lapLabel(sim),164,172,28,subtle)
      label(ctx,speed,380,109,63,light,700,true)
      label(ctx,'km/h',380,172,25,subtle)
    }else{
      const gradient=ctx.createLinearGradient(0,0,0,370)
      gradient.addColorStop(0,'#101d2c');gradient.addColorStop(1,'#050608')
      ctx.fillStyle=gradient;ctx.fillRect(4,4,1432,405)
      for(let segment=0;segment<36;segment++){
        const tint=segment<22?'#44d19d':segment<30?'#ffd34f':'#ff453d'
        ctx.fillStyle=segment+1<=sim.rev*36?tint:'#2c3440';ctx.fillRect(22+segment*39,28,33,31)
      }
      label(ctx,lapLabel(sim),201,134,44,subtle)
      label(ctx,clock(sim),201,217,71,lapValid(sim)?light:red)
      warnings(ctx,sim,197,317,34)
      line(ctx,[392,91],[392,317],'#56606c',3)
      line(ctx,[1002,91],[1002,317],'#56606c',3)
      label(ctx,gear,533,197,219,upshiftLight(sim,0.94)?red:'#ffcc40',800,true)
      label(ctx,speed,812,177,154,light,800,true)
      label(ctx,'km/h',812,277,35,subtle)
      label(ctx,`${Math.round(sim.rev*car.rpm)} RPM`,702,358,48)
      label(ctx,car.name,1221,119,46,light,700,true)
      label(ctx,sim.settings.wet?'WET':'DRY',1221,329,36,subtle)
    }
    const across=compact?575:1181,down=compact?95:194,length=compact?187:208
    for(const [index,word,level,tint] of [[0,driveLabel(sim),sim.throttle,'#62e6b0'],[1,brakeLabel(sim),sim.brake,red]]){
      const lineY=down+index*(compact?54:64)
      label(ctx,word,across-(compact?46:68),lineY,compact?26:36,subtle)
      ctx.fillStyle='#2b323c';ctx.fillRect(across,lineY-12,length,24)
      ctx.fillStyle=tint;ctx.fillRect(across,lineY-12,length*(level||0),24)
    }
    glint(ctx,width,height);map.needsUpdate=true
  }
  return {map,update}
}

function mechanicalPanel(car){
  const ford=car.id===13,porsche=car.id===12,lotus=car.id===5,rotary=car.id===11,classic=car.type==='C'
  const scale=Math.ceil(car.rpm/1000)+1
  const ivory=ford?'#ebe8da':porsche?'#cae9d9':lotus?'#e9d29f':classic?'#fff5d7':'#fafafa'
  const start=0.77*Math.PI,span=1.46*Math.PI
  const gauges=[
    {title:car.id===14?'GIRI × 1000':porsche?'1/min × 1000':'RPM × 1000',max:scale,steps:scale,limit:car.rpm/1000,radius:ford?0.057:porsche?0.064:rotary?0.055:classic?0.061:0.048,read:sim=>sim.rev*car.rpm/1000},
    {title:ford?'MPH':'KM/H',max:ford?220:porsche?400:360,steps:ford?11:porsche?10:9,radius:ford?0.049:0.04,read:sim=>Math.abs(sim.speed)*(ford?2.236936:3.6)},
    {title:ford?'BRAKE °F':'BRAKE °C',max:ford?1800:1000,steps:ford?6:5,limit:ford?1382:750,radius:0.033,read:sim=>Math.max(...sim.wheels.map(wheel=>wheel.brakeTemp))*(ford?1.8:1)+(ford?32:0)},
    {title:ford?'TYRE °F':'TYRE °C',max:ford?320:160,steps:4,limit:ford?262:128,radius:0.033,read:sim=>Math.max(...sim.wheels.map(wheel=>wheel.temperature))*(ford?1.8:1)+(ford?32:0)},
    {title:'SEC',max:60,steps:12,radius:0.034,read:sim=>lapTime(sim)%60}
  ]
  if(!classic){
    gauges.length=lotus?4:3
    gauges[1].radius=lotus?0.034:0.031
    gauges[2].radius=0.028
    if(lotus)gauges[3].radius=0.028
  }
  const tile=384
  const map=texture(tile*gauges.length,tile,ctx=>{
    gauges.forEach(({title,max,steps,limit},index)=>{
      ctx.save();ctx.translate(tile*(index+0.5),tile/2)
      const fade=ctx.createRadialGradient(-37,-49,0,0,0,192)
      fade.addColorStop(0,ford?'#333537':porsche?'#252927':'#2d2928');fade.addColorStop(0.87,'#111316');fade.addColorStop(1,'#040507')
      circle(ctx,0,0,192,fade)
      const timer=index===4,angle=fraction=>timer?fraction*tau-Math.PI/2:start+fraction*span
      if(limit)ring(ctx,0,0,166,angle(limit/max),angle(1),'#b93123',23)
      if(!porsche)ring(ctx,0,0,178,angle(0),angle(1),ivory,2)
      for(let tick=0;tick<=steps*5-(timer?1:0);tick++){
        const major=tick%5===0,ratio=tick/(steps*5),phase=angle(ratio)
        const point=radius=>[Math.cos(phase)*radius,Math.sin(phase)*radius]
        line(ctx,point(176),point(major?148:165),ivory,major?5:2.7)
        if(major)label(ctx,Math.round(ratio*max),...point(119),index===2?25:30,ivory,porsche?500:700)
      }
      label(ctx,title,0,timer?66:78,index?26:22,ivory,600)
      if(!index)label(ctx,car.name.toUpperCase(),0,115,20,ivory,600)
      ring(ctx,0,0,185,Math.PI*1.11,Math.PI*1.86,'#ffffff38',3)
      ctx.restore()
    })
  })
  const screen=map.image.getContext('2d'),original=document.createElement('canvas')
  original.width=184;original.height=42
  original.getContext('2d').drawImage(map.image,100,315,184,42,0,0,184,42)
  let previous=-1,previousSignal=0,previousStatus='',previousReset
  return {map,gauges,update(sim){
    const delta=sim.clock-previous
    for(const [index,gauge] of gauges.entries()){
      const target=T.MathUtils.clamp(gauge.read(sim)/gauge.max,0,1)
      const instant=previous<0||delta<0||delta>0.35||index===4||previousReset!==sim.resetSerial
      gauge.fraction=instant?target:T.MathUtils.damp(gauge.fraction,target,index===0?29:index===1?11:4,delta)
      gauge.needle.rotation.z=index===4?Math.PI/2-tau*target:-start-span*gauge.fraction
    }
    previous=sim.clock;previousReset=sim.resetSerial
    const signal=(handbrakeLevel(sim)?1:0)+(sim.reversing?2:sim.manualHold>0?4:0)
    const status=pedalStatus(sim)
    if(previousSignal!==signal||previousStatus!==status){
      previousSignal=signal;previousStatus=status
      screen.drawImage(original,100,315)
      if(sim.reversing)label(screen,'R',handbrakeLevel(sim)?227:192,336,32,ivory,700)
      driveLamps(screen,sim,sim.reversing?161:192,336,20,false)
      map.needsUpdate=true
    }
  }}
}

function mp44Display(car){
  return digitalSurface(768,256,0.032,(ctx,sim,speed)=>{
    ctx.fillStyle='#07090d';ctx.fillRect(0,0,768,128)
    const rpm=sim.rev*car.rpm
    for(let index=0;index<=40;index++){
      const east=44+index*17,major=index%5===0,threshold=6000+index*200
      if(major)label(ctx,threshold/1000,east,24,30,'#d2d7d7')
      line(ctx,[east,major?44:55],[east,67],'#c5c8c4',major?4:2)
      ctx.fillStyle=rpm<threshold?'#252727':threshold>=car.rpm*0.96?'#ff4730':'#f6b564'
      ctx.fillRect(east-6,72,13,43)
    }
    const fade=ctx.createLinearGradient(0,128,0,256)
    fade.addColorStop(0,'#958765');fade.addColorStop(1,'#d0c098')
    ctx.fillStyle=fade;ctx.fillRect(0,128,768,128)
    label(ctx,indicatedGear(sim),79,197,109,'#28291e',800)
    line(ctx,[150,140],[150,244],'#484632',5)
    label(ctx,speed,313,197,104,'#28291e',800)
    label(ctx,'km/h',477,204,40,'#28291e')
    if(sim.finished||!driveLamps(ctx,sim,659,195,24))label(ctx,clock(sim),648,195,64,lapValid(sim)?'#28291e':'#8a1717')
  })
}

function segmentedDisplay(){
  const lit='#ffb858',unlit='#402010'
  const segments=[[8,4,38,7],[46,11,7,38],[46,58,7,38],[8,96,38,7],[1,58,7,38],[1,11,7,38],[8,50,38,7]]
  const masks=[63,6,91,79,102,109,125,7,127,111]
  return digitalSurface(544,224,0.067,(ctx,sim)=>{
    ctx.fillStyle='#1c1109';ctx.fillRect(0,0,544,224)
    const digit=(value,east,down,scale)=>{
      const mask=masks[value]||0
      for(const [index,[left,top,width,height]] of segments.entries()){
        ctx.fillStyle=mask&(1<<index)?lit:unlit
        ctx.fillRect(east+left*scale,down+top*scale,width*scale,height*scale)
      }
    }
    if(sim.reversing)label(ctx,'R',64,112,157,lit,900)
    else digit(sim.gear,15,17,1.77)
    line(ctx,[127,15],[127,209],lit,3)
    const tenths=Math.round(lapTime(sim)*10)
    const seconds=String(tenths%600).padStart(3,'0')
    const minutes=String(Math.floor(tenths/600)%100).padStart(2,'0')
    for(const [index,value] of [...minutes,...seconds].entries())digit(value,[145,211,300,366,460][index],16,1.06)
    for(const down of [52,92])circle(ctx,282,down,6,lit)
    circle(ctx,442,119,6,lit)
    if(!driveLamps(ctx,sim,219,176,19))label(ctx,lapLabel(sim),219,176,practiceStart(sim)?31:39,lit,800)
    const peak=Math.round(Math.max(...sim.wheels.map(wheel=>wheel.temperature)))
    label(ctx,`TYRE ${peak}°`,412,176,39,lit,800)
    glint(ctx,544,224)
  })
}

function roadEnergy(ctx,battery,east,down,width,accent){
  const net=battery.driveKW-battery.regenKW,regen=net<0
  const limit=(regen?battery.recovery:battery.peak)*0.001
  const power=limit>0?T.MathUtils.clamp(net/limit,-1,1):0
  const soc=T.MathUtils.clamp(battery.soc,0,1),tone=regen?'#49eeb2':accent
  const scale=width/300
  ctx.save();ctx.translate(east,down);ctx.scale(scale,scale)
  ctx.fillStyle='#34404e';ctx.fillRect(-142,-17,44,28);ctx.fillRect(-99,-10,5,14)
  ctx.fillStyle=soc<0.1?red:light;ctx.fillRect(-139,-14,38*soc,22)
  label(ctx,Math.round(100*soc)+'%',-54,-1,24,light,700)
  label(ctx,Math.round(net)+' kW',70,-1,30,tone,700)
  ctx.fillStyle='#334455';ctx.fillRect(-142,18,284,7)
  ctx.fillStyle=tone;ctx.fillRect(0,18,142*power,7)
  ctx.fillStyle=light;ctx.fillRect(-1,15,2,13)
  ctx.restore()
}

function italiaPanel(car){
  const hybrid=car.id===28,limit=car.rpm/10000
  const face=document.createElement('canvas');face.width=1440;face.height=416
  const ctx=face.getContext('2d')
  ctx.fillStyle='#07090b';ctx.fillRect(0,0,1440,416)
  for(const offset of [141,935]){
    const shade=ctx.createLinearGradient(offset,88,offset,338)
    shade.addColorStop(0,'#132332');shade.addColorStop(1,'#080b0f')
    ctx.fillStyle=shade;ctx.fillRect(offset,82,363,258)
    line(ctx,[offset+17,139],[offset+346,139],'#415568',2)
  }
  label(ctx,hybrid?'LaFerrari':'458 ITALIA',325,114,37,light,800,true)
  label(ctx,'LAP TIME',1116,114,29,subtle,700)
  const finish=ctx.createRadialGradient(704,187,0,720,208,199)
  finish.addColorStop(0,'#ffe55c');finish.addColorStop(0.79,'#ffc00e');finish.addColorStop(1,'#b27611')
  circle(ctx,720,208,198,finish)
  ring(ctx,720,208,191,Math.PI*(0.75+1.5*limit),Math.PI*2.25,'#e0271b',16)
  for(let step=0;step<=100;step++){
    const angle=Math.PI*(0.75+step*0.015)
    const point=distance=>[720+distance*Math.cos(angle),208+distance*Math.sin(angle)]
    line(ctx,point(189),point(step%10===0?156:step%5===0?167:182),'#12100c',step%10===0?5:2)
    if(step%10===0)label(ctx,step/10,...point(132),33,'#100d09',800,true)
  }
  label(ctx,'RPM × 1000',720,144,19,'#251707',700)
  ctx.fillStyle='#100e0d';ctx.fillRect(667,256,106,98)
  const map=texture(1440,416,screen=>screen.drawImage(face,0,0)),screen=map.image.getContext('2d')
  map.generateMipmaps=false;map.minFilter=T.LinearFilter
  const refresh=panelRefresh(0.033)
  return {map,update(sim){
    if(!refresh(sim))return
    screen.drawImage(face,0,0)
    label(screen,Math.round(Math.abs(sim.speed)*3.6),325,214,108,light,700,true)
    label(screen,'km/h',325,292,29,subtle)
    label(screen,clock(sim),1116,190,65,lapValid(sim)?light:red)
    const charge=hybrid&&Number.isFinite(sim.energy?.soc)
    if(charge)roadEnergy(screen,sim.energy,1116,247,302,'#ffce35')
    else label(screen,lapLabel(sim),1116,252,37,subtle)
    warnings(screen,sim,1116,309,28)
    needle(screen,720,208,Math.PI*(0.75+sim.rev*1.5*limit),175,'#352820')
    label(screen,indicatedGear(sim),720,307,89,upshiftLight(sim)?red:light,700,true)
    glint(screen,1440,416);map.needsUpdate=true
  }}
}

function nismoConsole(){
  const history=[]
  let historyReset
  return digitalSurface(960,540,0.041,(ctx,sim)=>{
    ctx.fillStyle='#060d16';ctx.fillRect(0,0,960,540)
    ctx.fillStyle='#172430';ctx.fillRect(0,0,960,66)
    label(ctx,'GT-R     /     PERFORMANCE',247,37,31,light,700,true)
    label(ctx,clock(sim),793,37,40,lapValid(sim)?light:red,700)
    const lateral=sim.lateral/9.81,axial=sim.accel/9.81,total=Math.hypot(lateral,axial)
    const scale=181/Math.max(2,total),east=239+lateral*scale,down=290+axial*scale
    for(const radius of [45,90,135,180])ring(ctx,239,290,radius,0,tau,'#516472',2)
    line(ctx,[55,290],[423,290],'#677986',2);line(ctx,[239,105],[239,475],'#677986',2)
    if(historyReset!==sim.resetSerial||history.length&&history.at(-1).time>sim.clock)history.length=0
    historyReset=sim.resetSerial
    if(history.at(-1)?.time!==sim.clock)history.push({east,down,time:sim.clock})
    while(history.length&&sim.clock-history[0].time>1.1)history.shift()
    for(const sample of history){
      ctx.globalAlpha=Math.max(0,1-(sim.clock-sample.time)/1.1)
      circle(ctx,sample.east,sample.down,5,'#9fc7ed')
    }
    ctx.globalAlpha=1;circle(ctx,east,down,12,red)
    label(ctx,total.toFixed(2)+' g',239,505,41,light)
    for(const [index,text,value,tint] of [[0,'BOOST',sim.boost,'#5eaaff'],[1,driveLabel(sim,'THROTTLE'),sim.throttle,'#63e8b2'],[2,brakeLabel(sim,'BRAKE'),sim.brake,red]]){
      const rise=140+index*132
      label(ctx,text,578,rise,36,subtle)
      label(ctx,Math.round(value*100)+'%',837,rise,49,light)
      for(let tick=0;tick<30;tick++)line(ctx,[479+tick*14,rise+37],[479+tick*14,rise+71],tick<Math.round(value*30)?tint:'#273642',11)
    }
  })
}

function f1Panel(car){
  const nismo=car.id===36
  const plate=document.createElement('canvas');plate.width=1440;plate.height=416
  const face=plate.getContext('2d'),sweep=fraction=>Math.PI*(0.75+1.5*T.MathUtils.clamp(fraction,0,1))
  face.fillStyle='#090b0d';face.fillRect(0,0,1440,416)
  for(const [east,radius,legend,steps,increment] of [[310,155,'km/h',nismo?9:10,40],[720,204,'× 1000 RPM',8,1],[1130,155,nismo?'BOOST %':'BRAKE °C',5,nismo?20:200]]){
    const shade=face.createRadialGradient(east-radius*0.2,176,3,east,208,radius)
    shade.addColorStop(0,'#252729');shade.addColorStop(0.82,'#111416');shade.addColorStop(1,'#030405')
    circle(face,east,208,radius,nismo&&east===720?'#9e151b':shade)
    ring(face,east,208,radius-5,0,tau,'#8b8c86',4)
    if(east===720||east===1130&&!nismo)ring(face,east,208,radius*0.855,sweep(east===720?car.rpm/8000:0.75),sweep(1),nismo?'#ffd54e':'#be3124',radius*0.094)
    for(let tick=0;tick<=steps*5;tick++){
      const angle=sweep(tick/(steps*5)),major=tick%5===0
      const point=distance=>[east+Math.cos(angle)*distance,208+Math.sin(angle)*distance]
      line(face,point(radius*0.91),point(radius*(major?0.75:0.85)),'#efe9d7',major?4.2:1.8)
      if(major)label(face,tick*increment/5,...point(radius*0.624),east===720?33:22,'#e4dfd1',700)
    }
    label(face,legend,east,208-radius*0.32,east===720?21:18,'#d9d9d7',600)
  }
  return digitalSurface(1440,416,0.032,(ctx,sim,speed)=>{
    ctx.drawImage(plate,0,0)
    label(ctx,speed,310,272,47,'#e5c196',700)
    label(ctx,indicatedGear(sim),720,310,61,upshiftLight(sim)?red:'#e5c196',700)
    driveLamps(ctx,sim,720,360,19)
    label(ctx,clock(sim),1130,269,30,lapValid(sim)?'#e5c196':red,700)
    glint(ctx,1440,416)
  })
}

function mx5Panel(car){
  const face=document.createElement('canvas');face.width=1440;face.height=416
  const plate=face.getContext('2d'),sweep=fraction=>Math.PI*(0.75+1.5*T.MathUtils.clamp(fraction,0,1))
  plate.fillStyle='#101215';plate.fillRect(0,0,1440,416)
  for(let row=0;row<416;row+=4){
    plate.fillStyle=row%8?'#14171a':'#171a1d';plate.fillRect(0,row,1440,2)
  }
  for(const [east,radius,steps,max,title] of [[331,148,7,140,'TYRE °C'],[720,196,8,8,'×1000 r/min'],[1109,148,6,240,'km/h']]){
    const shade=plate.createRadialGradient(east-radius*0.18,168,7,east,208,radius)
    shade.addColorStop(0,'#30363a');shade.addColorStop(0.81,'#161a1d');shade.addColorStop(1,'#07090b')
    circle(plate,east,208,radius,shade);ring(plate,east,208,radius-5,0,tau,'#92999d',3)
    ring(plate,east,208,radius-12,0,tau,'#41474b',3)
    if(east===331){
      label(plate,'LAP DIST',east,115,23,subtle,700)
      line(plate,[227,185],[435,185],'#727779',2)
      line(plate,[227,232],[435,232],'#727779',2)
      continue
    }
    if(east===720){
      const redline=car.rpm/8000
      ring(plate,east,208,176,sweep(redline),sweep(1),'#ce3223',10)
      for(let stripe=0;stripe<8;stripe++){
        const angle=sweep(redline-(8-stripe)/128)
        line(plate,[east+170*Math.cos(angle),208+170*Math.sin(angle)],[east+181*Math.cos(angle+0.013),208+181*Math.sin(angle+0.013)],'#ec513e',3.6)
      }
    }
    for(let tick=0;tick<=steps*5;tick++){
      const fraction=tick/(steps*5),angle=sweep(fraction),major=tick%5===0
      const point=distance=>[east+Math.cos(angle)*distance,208+Math.sin(angle)*distance]
      const alert=east===720&&fraction*8000>=car.rpm
      line(plate,point(radius*0.89),point(radius*(major?0.75:0.83)),alert?'#de4033':'#e5e4de',major?3.7:1.7)
      if(major)label(plate,Math.round(fraction*max),...point(radius*0.58),radius>170?23:19,'#eceae3',700)
    }
    label(plate,title,east,208-radius*0.31,radius>170?20:18,'#ccd0d2',600)
  }
  return digitalSurface(1440,416,0.032,(ctx,sim,speed)=>{
    ctx.drawImage(face,0,0)
    const avgTire=sim.wheels.reduce((total,wheel)=>total+wheel.temperature,0)/sim.wheels.length
    const length=sim.path.track.length,distance=T.MathUtils.clamp(sim.progress-(sim.lap-1)*length,0,length)
    label(ctx,(distance/1000).toFixed(1)+' km',331,153,37,light,700)
    label(ctx,'TYRE '+Math.round(avgTire)+' °C',331,209,26,avgTire>115?red:light,600)
    ctx.fillStyle='#070a0d';ctx.fillRect(674,267,92,80)
    label(ctx,indicatedGear(sim),720,310,63,'#e5ebe9',700)
    ctx.fillStyle='#070a0d';ctx.fillRect(1059,283,100,46)
    label(ctx,speed,1109,307,42,light,700)
    label(ctx,clock(sim),331,258,28,lapValid(sim)?light:red,600)
    warnings(ctx,sim,331,304,18)
    glint(ctx,1440,416)
  })
}

function nsxrPanel(car){
  const plate=document.createElement('canvas');plate.width=1440;plate.height=416
  const face=plate.getContext('2d'),sweep=fraction=>Math.PI*(0.75+1.5*T.MathUtils.clamp(fraction,0,1))
  face.fillStyle='#101011';face.fillRect(0,0,1440,416)
  for(let row=0;row<52;row++)for(let east=(row%4-3)*4;east<1440;east+=16){
    face.fillStyle='#1b1b1c';face.fillRect(east,row*8,7,7)
    face.fillStyle='#252526';face.fillRect(east,row*8,2,7)
    face.fillStyle='#171719';face.fillRect(east+8,row*8,7,3)
  }
  for(const [east,radius,title,maximum,steps] of [[372,198,'×1000 r/min',9,9],[1068,198,'km/h',320,8]]){
    const faceGradient=face.createRadialGradient(east-radius*0.15,170,4,east,208,radius)
    faceGradient.addColorStop(0,'#29292a');faceGradient.addColorStop(0.82,'#151516');faceGradient.addColorStop(1,'#08080a')
    circle(face,east,208,radius,faceGradient)
    ring(face,east,208,radius-8,0,tau,'#d9241b',7)
    ring(face,east,208,radius-13,0,tau,'#6b130c',2)
    if(east===372)ring(face,east,208,radius-21,sweep(car.rpm/9000),sweep(1),'#df3e40',11)
    for(let tick=0;tick<=steps*5;tick++){
      const fraction=tick/(steps*5),angle=sweep(fraction),major=tick%5===0
      const point=distance=>[east+Math.cos(angle)*distance,208+Math.sin(angle)*distance]
      line(face,point(radius*0.91),point(radius*(major?0.76:0.84)),east===372&&fraction*9000>=car.rpm?'#ff4436':'#ff9c48',major?4:1.7)
      if(major)label(face,Math.round(maximum*fraction),...point(radius*0.62),24,'#ff882e',700)
    }
    label(face,title,east,208+radius*0.33,20,'#ff9a48',700)
  }
  label(face,'NSX-R',720,75,42,'#f84335',800,true)
  label(face,'km/h',720,229,28,subtle)
  return digitalSurface(1440,416,0.032,(screen,sim,speed)=>{
    screen.drawImage(plate,0,0)
    label(screen,speed,720,167,96,'#ff9c48',700)
    screen.fillStyle='#09090a';screen.fillRect(585,251,270,69)
    label(screen,indicatedGear(sim),620,288,50,light,700)
    label(screen,clock(sim),766,287,42,lapValid(sim)?light:red,600)
    warnings(screen,sim,720,352,26)
    glint(screen,1440,416)
  })
}

function spyderPanel(car){
  const face=document.createElement('canvas');face.width=1440;face.height=416
  const plate=face.getContext('2d'),sweep=fraction=>Math.PI*(0.735+1.53*T.MathUtils.clamp(fraction,0,1))
  plate.fillStyle='#06090d';plate.fillRect(0,0,1440,416)
  for(const [east,radius] of [[322,149],[720,199],[1118,149]]){
    const shade=plate.createRadialGradient(east-radius*0.18,173,6,east,208,radius)
    shade.addColorStop(0,'#1e2933');shade.addColorStop(0.74,'#0a1016');shade.addColorStop(0.96,'#1c2730');shade.addColorStop(1,'#080b0e')
    circle(plate,east,208,radius,shade);ring(plate,east,208,radius-5,0,tau,'#9ba4a7',3)
    ring(plate,east,208,radius-12,0,tau,'#414b52',2)
    for(let tick=0;tick<=50;tick++){
      const fraction=tick/50,major=tick%5===0,angle=sweep(fraction),point=distance=>[east+Math.cos(angle)*distance,208+Math.sin(angle)*distance]
      line(plate,point(radius*0.91),point(radius*(major?0.75:0.84)),fraction>0.9&&east===720?'#ff4b39':'#e8ebec',major?4:1.6)
      if(major)label(plate,Math.round((east===720?10:east===322?350:100)*fraction),...point(radius*0.61),east===720?21:18,'#dce2e5',700)
    }
    if(east!==1118)label(plate,east===720?'×1000 RPM':'km/h',east,208-radius*0.29,17,'#b5c0c6',700)
  }
  return digitalSurface(1440,416,0.032,(screen,sim,speed)=>{
    screen.drawImage(face,0,0)
    const braking=sim.brake>0.01
    const battery=sim.energy,net=battery?battery.driveKW-battery.regenKW:0
    const tint=battery?net<0?'#49eeb2':'#b9f947':braking?red:'#b9f947'
    label(screen,battery?net<0?'REGEN %':'E-POWER %':`${braking?brakeLabel(sim):driveLabel(sim)} %`,1118,167,21,tint)
    label(screen,speed,322,265,47,light,700)
    if(battery)roadEnergy(screen,battery,1118,261,220,'#b9f947')
    else label(screen,clock(sim),1118,265,30,lapValid(sim)?light:red,600)
    label(screen,indicatedGear(sim),720,294,70,upshiftLight(sim)?red:light,700)
    if(!driveLamps(screen,sim,720,352,20))label(screen,'918',720,352,26,'#b9f947',700,true)
    glint(screen,1440,416)
  })
}

function jeskoPanel(car){
  let rotation=0
  const panel=digitalSurface(800,480,0.032,(ctx,sim,speed)=>{
    ctx.fillStyle='#05090c';ctx.fillRect(0,0,800,480)
    const scale=1/(Math.abs(Math.cos(rotation))+800/480*Math.abs(Math.sin(rotation)))
    ctx.translate(400,240);ctx.rotate(rotation);ctx.scale(scale,scale);ctx.translate(-400,-240)
    const pulse=sim.rev>0.95,accent=pulse?red:'#e3f18d'
    for(let step=0;step<48;step++){
      const angle=Math.PI*(1.11+step*0.78/47)
      const point=radius=>[400+Math.cos(angle)*radius,402+Math.sin(angle)*radius]
      line(ctx,point(373),point(338),step<sim.rev*48?step>43?red:accent:'#31424a',12)
    }
    label(ctx,speed,400,191,169,light,600)
    label(ctx,'km/h',400,287,39,subtle)
    label(ctx,indicatedGear(sim),135,292,104,accent,700)
    driveLamps(ctx,sim,135,203,25)
    label(ctx,practiceStart(sim)?'OUT':'LAP',657,248,31,subtle)
    label(ctx,practiceStart(sim)?'LAP':sim.lap,657,310,61,light)
    line(ctx,[29,366],[771,366],'#344148',3)
    label(ctx,`${Math.round(sim.rev*car.rpm)} RPM`,194,422,48,accent)
    label(ctx,clock(sim),603,422,54,lapValid(sim)?light:red)
    glint(ctx,800,480)
  })
  panel.level=angle=>{rotation=angle}
  return panel
}

function mechanicalGmeter(){
  let position=0,velocity=0,previous=-1,previousReset
  return digitalSurface(320,320,0.032,(ctx,sim)=>{
    const elapsed=sim.clock-previous,gravity=9.81
    const target=Math.atan2(sim.lateral,gravity)
    if(previous<0||elapsed<0||elapsed>0.24||sim.resetSerial!==previousReset){position=target;velocity=0}
    else if(elapsed>0){
      const count=Math.ceil(elapsed*120),step=elapsed/count
      for(let index=0;index<count;index++){
        velocity+=((target-position)*172-velocity*16)*step
        position+=velocity*step
      }
    }
    previous=sim.clock;previousReset=sim.resetSerial
    circle(ctx,160,160,160,'#101416')
    ring(ctx,160,160,151,0,tau,'#717978',3)
    for(let tick=-10;tick<=10;tick++){
      const angle=Math.PI/2-Math.atan(tick/5),major=tick%5===0
      const point=radius=>[160+Math.cos(angle)*radius,141+Math.sin(angle)*radius]
      line(ctx,point(143),point(major?118:131),major?light:subtle,major?5:2)
      if(major)label(ctx,Math.abs(tick/5),...point(102),22,light)
    }
    label(ctx,'LATERAL',160,66,21,subtle)
    label(ctx,`${Math.abs(sim.lateral/gravity).toFixed(2)} g`,160,102,31,light)
    needle(ctx,160,141,Math.PI/2-position,125,'#e3f18d')
    glint(ctx,320,320)
  })
}

function forwardRoute(sim){
  return !sim.finished&&!drivingBackwards(sim)&&!rollingBack(sim)
}
function finishApproach(sim){
  if(!sim.settings.race||sim.lap!==3||!forwardRoute(sim))return 0
  const remaining=3*sim.path.track.length-sim.progress
  return remaining>0&&remaining<=100?Math.ceil(remaining):0
}
function upcoming(sim,ahead=0){
  if(!forwardRoute(sim))return null
  const {length,landmarks}=sim.path.track
  if(!landmarks?.length)return null
  const station=T.MathUtils.euclideanModulo(sim.progress,length)
  const index=landmarks.findIndex(mark=>mark.distance>station)
  const slot=(index<0?landmarks.length:index)+ahead
  const turn=landmarks[slot%landmarks.length]
  const distance=turn.distance-station+Math.floor(slot/landmarks.length)*length
  if(sim.settings.race&&sim.progress+distance>=3*length)return null
  const goal=sim.practiceTarget===turn.distance?practiceGoal(sim,length):null
  const target=goal&&!goal.passed&&Math.abs(goal.distance-sim.progress-distance)<0.001
  return {right:turn.direction==='R',distance:Math.ceil(distance),number:turn.turn,radius:turn.radius,target}
}

function direction(ctx,east,down,side,scale,color){
  ctx.save();ctx.translate(east,down);ctx.scale(side?scale:-scale,scale)
  ctx.lineJoin='round';ctx.lineCap='round';ctx.strokeStyle=color;ctx.lineWidth=9
  ctx.beginPath();ctx.moveTo(-19,24);ctx.lineTo(-19,1);ctx.quadraticCurveTo(-19,-15,-4,-15);ctx.lineTo(24,-15);ctx.stroke()
  ctx.beginPath();ctx.moveTo(10,-29);ctx.lineTo(24,-15);ctx.lineTo(10,-1);ctx.stroke();ctx.restore()
}

function digitalSurface(width,height,period,render){
  const map=texture(width,height,()=>{}),ctx=map.image.getContext('2d')
  map.generateMipmaps=false;map.minFilter=T.LinearFilter
  const refresh=panelRefresh(period)
  return {map,update(sim){
    if(!refresh(sim))return
    ctx.save();ctx.clearRect(0,0,width,height)
    render(ctx,sim,Math.round(Math.abs(sim.speed)*3.6));ctx.restore();map.needsUpdate=true
  }}
}

function electricHud(showGear=false){
  return digitalSurface(768,168,0.032,(ctx,sim,speed)=>{
    const status=pedalStatus(sim),hand=handbrakeLevel(sim)
    const turn=upcoming(sim),finish=turn?0:finishApproach(sim)
    ctx.shadowBlur=11;ctx.shadowColor='#092333';ctx.shadowOffsetY=3
    const offset=turn||finish?0:167,gearVisible=showGear||sim.reversing||status||hand>0
    if(gearVisible){
      const gear=indicatedGear(sim,sim.car?.cyl?sim.gear:'D')
      label(ctx,gear,offset+53,status||hand?50:83,String(gear).length>1?55:76,'#a8f3d4',700)
      if(status){
        const level=pedalLevel(sim,status),tint=pedalTint(status),down=hand?102:123
        label(ctx,status,offset+53,down,status.length>3?28:33,tint,700)
        if(level)line(ctx,[offset+13,down+17],[offset+13+80*level,down+17],tint,4)
      }
      if(hand)label(ctx,'HB',offset+53,status?143:123,36,red,700)
    }
    label(ctx,speed,offset+(gearVisible?213:161),78,gearVisible?113:139,'#eefeff',700)
    label(ctx,'km/h',offset+(gearVisible?374:349),93,gearVisible?36:43,'#cef8ff')
    if(turn){
      const tone=turn.target||turn.distance<90?'#ffce59':'#9effed'
      line(ctx,[446,30],[446,128],'#e5ffffbd',4)
      direction(ctx,508,83,turn.right,1.28,tone)
      if(turn.target)label(ctx,'TARGET',649,38,27,tone,700)
      label(ctx,`${turn.distance} m`,649,turn.target?106:88,turn.distance>=1000?44:50,tone)
    }else if(finish){
      line(ctx,[446,30],[446,128],'#e5ffffbd',4)
      label(ctx,'FINISH',605,48,36,'#cef8ff',700)
      label(ctx,`${finish} m`,605,110,58,'#eefeff',700)
    }
  })
}

function routeDisplay(path,east,down,width,height){
  const bounds=new T.Box3().setFromPoints(path.points),center=bounds.getCenter(new T.Vector3()),size=bounds.getSize(new T.Vector3())
  const scale=Math.min(width/size.x,height/size.z),stroke=new Path2D()
  const point=sample=>[east+(sample.x-center.x)*scale,down+(sample.z-center.z)*scale]
  for(const sample of path.points)stroke.lineTo(...point(sample))
  stroke.closePath()
  return (ctx,index,color)=>{
    ctx.save();ctx.lineJoin='round';ctx.lineCap='round'
    for(const [thickness,tone] of [[24,'#080e15'],[15,'#8194a9'],[6,'#dfebfa']]){
      ctx.strokeStyle=tone;ctx.lineWidth=thickness;ctx.stroke(stroke)
    }
    const here=point(path.get(index));circle(ctx,...here,25,'#060b16');circle(ctx,...here,19,color)
    ctx.restore()
  }
}

function electricConsole(car){
  let route
  return digitalSurface(1120,672,0.083,(ctx,sim)=>{
    const accent=car.id===47?'#ffe658':'#76d3ff'
    const background=ctx.createLinearGradient(0,0,0,672)
    background.addColorStop(0,'#1a242e');background.addColorStop(1,'#04080d')
    ctx.fillStyle=background;ctx.fillRect(0,0,1120,672)
    ctx.fillStyle=accent;ctx.fillRect(36,27,9,40)
    label(ctx,car.id===47?'ULTRA':car.brand.toUpperCase(),139,50,39,accent,800,true)
    label(ctx,'赛道模式',330,49,34)
    label(ctx,sim.path.track.title,851,49,35,light)
    line(ctx,[33,92],[1087,92],'#425369',2)
    for(let across=40;across<=540;across+=40)for(let down=125;down<580;down+=40)circle(ctx,across,down,2,'#344354')
    route??=routeDisplay(sim.path,293,326,438,322)
    route(ctx,sim.index,accent)
    label(ctx,practiceStart(sim)?'弯道练习':`第 ${sim.lap} 圈`,170,551,36,subtle)
    label(ctx,clock(sim),367,546,66,lapValid(sim)?light:red,700)
    line(ctx,[567,119],[567,566],'#344356',2)
    label(ctx,'轮胎温度  °C',829,151,37,subtle)
    for(const [index,wheel] of sim.wheels.entries()){
      const east=835+wheel.side*115,down=wheel.front?242:343
      const color=wheel.temperature>115?red:wheel.temperature<50?'#79c5ff':'#73e9b6'
      ctx.fillStyle='#223142';ctx.fillRect(east-96,down-43,192,82)
      ctx.fillStyle=color;ctx.fillRect(east-96,down-43,8,82)
      label(ctx,['FL','FR','RL','RR'][index],east-48,down,29,subtle)
      label(ctx,Math.round(wheel.temperature),east+30,down,56,color,700)
    }
    const load=Math.hypot(sim.lateral,sim.accel)/9.81
    label(ctx,'加速度',712,458,32,subtle);label(ctx,'最高刹车温度',958,458,30,subtle)
    label(ctx,`${load.toFixed(2)} g`,712,522,48)
    label(ctx,`${Math.round(Math.max(...sim.wheels.map(wheel=>wheel.brakeTemp)))} °C`,957,522,49)
    ctx.fillStyle='#18202a';ctx.fillRect(0,597,1120,75)
    const battery=sim.energy
    label(ctx,'赛道',134,635,32,accent)
    label(ctx,battery?`电池  ${Math.round(battery.temperature)} °C`:'实时数据',387,635,32,battery?.temperature>62?red:subtle)
    label(ctx,sim.settings.wet?'湿地':'干地',685,635,32,subtle);warnings(ctx,sim,919,636,28)
    glint(ctx,1120,672)
  })
}

function plaidPanel(){
  const ink='#f6f8fa',green='#5dc396'
  return digitalSurface(1280,360,0.032,(ctx,sim,speed)=>{
    const energy=sim.energy,power=energy?energy.driveKW-energy.regenKW:0,regen=power<0
    const limit=regen?energy.recovery:energy?.peak
    const demand=limit?T.MathUtils.clamp(power*1000/limit,-1,1):0
    const background=ctx.createLinearGradient(0,0,0,360)
    background.addColorStop(0,'#12161b');background.addColorStop(1,'#252b31')
    ctx.fillStyle=background;ctx.fillRect(0,0,1280,360)
    label(ctx,'TRACK',167,57,37,subtle,500)
    label(ctx,clock(sim),174,141,63,lapValid(sim)?ink:red,500)
    label(ctx,lapLabel(sim),168,202,34,subtle,500)
    warnings(ctx,sim,171,281,31)
    const reverse=sim.reversing
    for(const [index,letter] of ['R','D'].entries())label(ctx,letter,412,136+index*76,index===Number(!reverse)?55:41,index===Number(!reverse)?ink:'#69747d',600)
    label(ctx,speed,621,134,185,ink,500)
    label(ctx,'km/h',621,242,39,subtle,500)
    line(ctx,[355,304],[874,304],'#434b53',8)
    line(ctx,[513,289],[513,319],ink,3)
    if(demand)line(ctx,[513,304],[513+demand*(regen?158:361),304],regen?green:ink,10)
    const batteryColor=energy?.soc<0.15?red:green
    ctx.strokeStyle='#99a2aa';ctx.lineWidth=4;ctx.strokeRect(944,60,118,47)
    ctx.fillStyle='#99a2aa';ctx.fillRect(1065,73,7,20)
    ctx.fillStyle=batteryColor;ctx.fillRect(949,65,108*(energy?.soc||0),37)
    label(ctx,energy?`${Math.round(energy.soc*100)}%`:'–',1150,87,52,ink,500)
    label(ctx,`${Math.round(power)} kW`,1070,185,62,regen?green:ink,500)
    label(ctx,regen?'REGEN':'DRIVE',1070,246,31,subtle,500)
    label(ctx,energy?`${Math.round(energy.temperature)} °C`:'',1070,305,43,energy?.temperature>51?red:subtle,500)
    glint(ctx,1280,360)
  })
}

function taycanPanel(car,mode){
  if(mode==='projection')return electricHud()
  if(mode==='console')return electricConsole(car)
  if(mode==='lower')return digitalSurface(800,568,0.112,(ctx,sim)=>{
    const {soc,temperature,driveKW,regenKW,capacity,derate}=sim.energy
    ctx.fillStyle='#07090e';ctx.fillRect(0,0,800,568)
    label(ctx,'ENERGY',400,62,39,subtle)
    const charge=soc>0.15?'#7ee2bb':red
    for(let step=0;step<32;step++){
      ctx.fillStyle=step<soc*32?charge:'#32424b';ctx.fillRect(81+step*20,111,16,56)
    }
    label(ctx,`${(capacity*soc/3.6e6).toFixed(1)} kWh`,240,231,54,charge)
    label(ctx,`${Math.round(temperature)} °C`,595,231,52,temperature>54?red:light)
    for(const [index,[name,value]] of [['DRAW',driveKW],['REGEN',regenKW],['AVAILABLE',100*derate]].entries()){
      const down=326+index*83
      label(ctx,name,213,down,36,subtle)
      label(ctx,Math.round(value)+(index===2?'%':' kW'),578,down,48,index===1?'#7ee2bb':light)
      line(ctx,[78,down+39],[722,down+39],'#263440',2)
    }
    glint(ctx,800,568)
  })
  return digitalSurface(1600,442,0.033,(ctx,sim,speed)=>{
    const {energy}=sim,net=energy.driveKW-energy.regenKW
    const phase=value=>Math.PI*(0.735+1.53*value),active=!sim.finished&&(energy.launch||energy.attack)
    const ready=energy.soc>0.14&&energy.temperature<55&&(Math.abs(sim.speed)<1||sim.speed>12)
      &&!sim.reversing&&!sim.brake&&!sim.handTravel&&!pedalStatus(sim)
    const boost=sim.finished?'LAP TIME':energy.launch?'LAUNCH':energy.attack?'ATTACK':energy.cooldown?'COOLDOWN':ready?'READY':'LAP TIME'
    ctx.fillStyle='#05070b';ctx.fillRect(0,0,1600,442)
    for(const [east,radius] of [[430,162],[800,212],[1170,162]]){
      circle(ctx,east,221,radius,'#0e151c')
      ring(ctx,east,221,radius-9,phase(0),phase(1),'#364653',15)
      for(let tick=0;tick<=40;tick++){
        const angle=phase(tick/40),point=length=>[east+Math.cos(angle)*length,221+Math.sin(angle)*length]
        line(ctx,point(radius-20),point(radius-(tick%5?25:33)),subtle,tick%5?1.5:3)
      }
    }
    ring(ctx,430,221,153,phase(0),phase(energy.soc),'#74dbb6',15)
    label(ctx,'BATTERY',430,158,28,subtle)
    label(ctx,Math.round(energy.soc*100)+'%',430,227,64,light)
    label(ctx,Math.round(energy.temperature)+' °C',430,295,33,subtle)
    const demand=net<0?-net*1000/energy.recovery:net*1000/energy.dischargeLimit
    const tone=net<0?'#74dbb6':active?'#ffb92b':'#d8edff'
    ring(ctx,800,221,203,phase(0),phase(Math.min(1,demand)),tone,15)
    label(ctx,indicatedGear(sim,`D${sim.gear}`),800,108,46,light)
    label(ctx,speed,800,208,125,light)
    label(ctx,'km/h',800,281,32,subtle)
    label(ctx,Math.round(net)+' kW',800,354,37,tone)
    if(active)ring(ctx,1170,221,153,phase(0),phase(active/(energy.launch?7:10)),'#ffb92b',15)
    label(ctx,boost,1170,156,32,active?'#ffb92b':subtle)
    const showBoost=!sim.finished&&(active||energy.cooldown)
    label(ctx,showBoost?showBoost.toFixed(1)+' s':clock(sim),1170,231,53,showBoost||lapValid(sim)?light:red)
    warnings(ctx,sim,1170,296,23)
    glint(ctx,1600,442)
  })
}

function electricHyperPanel(car,mode){
  const ep9=car.id===50,accent=ep9?'#61e2dc':'#99cfff'
  if(mode==='console')return electricConsole(car)
  if(mode==='wheel')return digitalSurface(640,256,0.035,(ctx,sim,speed)=>{
    ctx.fillStyle='#04090e';ctx.fillRect(0,0,640,256)
    label(ctx,speed,319,110,139,light)
    label(ctx,'km/h',319,206,35,subtle)
    label(ctx,indicatedGear(sim,'D'),88,104,82,accent)
    driveLamps(ctx,sim,94,232,21)
    label(ctx,Math.round(sim.energy.soc*100)+'%',541,103,52,accent)
    for(const side of [-1,1]){
      const across=320+side*226,value=side<0?sim.brake:sim.throttle
      ctx.fillStyle='#27303b';ctx.fillRect(across-72,179,144,26)
      ctx.fillStyle=side<0?red:accent;ctx.fillRect(across-72,179,144*value,26)
    }
    glint(ctx,640,256)
  })
  if(mode==='passenger')return digitalSurface(1120,300,0.078,(ctx,sim,speed)=>{
    ctx.fillStyle='#060d13';ctx.fillRect(0,0,1120,300)
    const metrics=[['km/h',speed],['LAP TIME',clock(sim)],['LATERAL G',(sim.lateral/9.81).toFixed(2)],['BATTERY',Math.round(sim.energy.soc*100)+'%']]
    for(const [index,[title,value]] of metrics.entries()){
      const across=index*280+140
      label(ctx,title,across,84,32,subtle)
      label(ctx,value,across,184,68,index===1&&!lapValid(sim)?red:accent,600)
      if(index)line(ctx,[across-140,63],[across-140,231],'#263e51',3)
    }
    glint(ctx,1120,300)
  })
  return digitalSurface(1280,400,0.042,(ctx,sim,speed)=>{
    const energy=sim.energy,net=energy.driveKW-energy.regenKW,returning=net<0
    const flowColor=returning?'#81efb8':accent
    const depth=ctx.createLinearGradient(0,0,0,400)
    depth.addColorStop(0,ep9?'#112a2f':'#172033');depth.addColorStop(1,'#020408')
    ctx.fillStyle=depth;ctx.fillRect(0,0,1280,400)
    const maxTorque=Math.max(1000,...energy.motorTorque.map(Math.abs))
    label(ctx,'WHEEL  N·m',237,54,29,subtle)
    for(const [index,torque] of energy.motorTorque.entries()){
      const across=index%2?340:133,down=index<2?128:250,tint=sim.wheels[index].recoveryForce?'#81efb8':accent
      label(ctx,['FL','FR','RL','RR'][index],across-62,down,26,subtle)
      label(ctx,Math.round(torque),across+24,down,43,light)
      ctx.fillStyle='#304253';ctx.fillRect(across-85,down+36,170,11)
      ctx.fillStyle=tint;ctx.fillRect(across-85,down+36,170*Math.abs(torque)/maxTorque,11)
    }
    label(ctx,sim.reversing?'R':ep9?'EP9':'N E V E R A',640,51,sim.reversing?55:35,accent,800,true)
    label(ctx,speed,640,176,148,light,600)
    label(ctx,'km/h',640,268,36,subtle)
    warnings(ctx,sim,640,350,32)
    label(ctx,returning?'REGEN  kW':'DRAW  kW',1035,54,30,subtle)
    label(ctx,Math.round(Math.abs(net)),1035,151,92,flowColor)
    ctx.fillStyle='#304253';ctx.fillRect(872,223,326,18)
    ctx.fillStyle=flowColor;ctx.fillRect(872,223,326*Math.min(1,Math.abs(net)*1000/(returning?energy.recovery:energy.dischargeLimit)),18)
    label(ctx,Math.round(energy.soc*100)+'%',956,308,48,energy.soc<0.15?red:light)
    label(ctx,Math.round(energy.temperature)+' °C',1125,308,44,energy.temperature>60?red:light)
    glint(ctx,1280,400)
  })
}

function ioniqPanel(car,mode){
  if(mode==='projection')return electricHud()
  if(mode==='console'){
    let route
    return digitalSurface(1200,480,0.079,(ctx,sim)=>{
      ctx.fillStyle='#101827';ctx.fillRect(0,0,1200,480)
      route??=routeDisplay(sim.path,312,243,506,313)
      route(ctx,sim.index,'#ff5341')
      label(ctx,'N   TRACK',898,71,48,'#a8d7ff',800,true)
      label(ctx,clock(sim),898,173,94,lapValid(sim)?light:red)
      for(const [index,name] of ['FRONT','REAR'].entries()){
        const value=sim.energy.motorTorque[index],down=285+index*91
        label(ctx,name,715,down,31,subtle)
        const recovering=sim.wheels.some(wheel=>wheel.front===(index===0)&&wheel.recoveryForce)
        label(ctx,`${Math.round(value)} N·m`,985,down,47,recovering?'#65e9c7':light)
        line(ctx,[657,down+38],[1120,down+38],'#405669',3)
      }
      glint(ctx,1200,480)
    })
  }
  return digitalSurface(1200,480,0.035,(ctx,sim,speed)=>{
    const {energy}=sim,net=energy.driveKW-energy.regenKW,tint=net<0?'#68f5bf':'#a9dcff'
    ctx.fillStyle='#081322';ctx.fillRect(0,0,1200,480)
    const angle=ratio=>Math.PI*(0.72+ratio*1.56)
    const capacity=net<0?energy.recovery:energy.dischargeLimit
    for(let step=0;step<65;step++){
      const phase=angle(step/64),point=radius=>[600+Math.cos(phase)*radius,241+Math.sin(phase)*radius]
      line(ctx,point(185),point(219),step/65<Math.abs(net)*1000/capacity?tint:'#263a52',10)
    }
    label(ctx,'N',600,117,58,'#a9dcff',900,true)
    label(ctx,speed,600,236,137,light)
    label(ctx,'km/h',600,324,35,subtle)
    label(ctx,indicatedGear(sim,'D'),600,407,57,light)
    label(ctx,'BATTERY',211,130,35,subtle)
    label(ctx,Math.round(energy.soc*100)+'%',211,229,77,light)
    label(ctx,Math.round(energy.temperature)+' °C',211,330,45,energy.temperature>58?red:tint)
    label(ctx,net<0?'REGEN  kW':'DRAW  kW',990,130,33,tint)
    label(ctx,Math.round(Math.abs(net)),990,229,77,light)
    warnings(ctx,sim,990,338,29)
    glint(ctx,1200,480)
  })
}

function electricPanel(car){
  const accent=car.id===47?'#fbe047':'#73ddfe'
  return digitalSurface(1152,324,0.032,(ctx,sim,speed)=>{
    const gradient=ctx.createLinearGradient(0,0,0,337)
    gradient.addColorStop(0,'#141f31');gradient.addColorStop(0.73,'#040812');gradient.addColorStop(1,'#121b25')
    ctx.fillStyle=gradient;ctx.fillRect(0,0,1152,324)
    if(!warnings(ctx,sim,576,41,31,true))label(ctx,car.id===47?'ULTRA':car.brand.toUpperCase(),576,40,38,accent,800,true)
    label(ctx,speed,575,150,174,light,600);label(ctx,'km/h',576,254,34,subtle)
    label(ctx,indicatedGear(sim,'D'),335,142,81,light,600)
    const battery=sim.energy,watts=battery?battery.driveKW-battery.regenKW:0
    if(battery)label(ctx,`${Math.round(battery.soc*100)}%`,334,215,36,battery.soc<0.15?red:'#76e9a8')
    else if(!sim.finished&&!sim.reversing&&!sim.brake&&!sim.handTravel&&!pedalStatus(sim))label(ctx,'READY',334,215,36,'#76e9a8')
    const demand=battery?watts/(car.hp*0.7355):sim.brake>0?-sim.brake:sim.throttle
    const title=battery?demand<0?'REGEN kW':'POWER kW':demand<0?brakeLabel(sim,'BRAKE'):driveLabel(sim,'PEDAL')
    const tint=demand<0?battery?'#62fcc0':red:accent
    label(ctx,battery?Math.round(Math.abs(watts)):`${Math.round(Math.abs(demand)*100)}%`,889,143,67)
    label(ctx,title,890,211,31,tint)
    for(const sign of [-1,1])for(let step=0;step<14;step++){
      const across=576+sign*(157+step*25),base=293-step**2*0.22
      line(ctx,[across,base],[across+sign*9,base-22],step<Math.abs(demand)*14?tint:'#334050',16)
    }
    glint(ctx,1152,324)
  })
}

function grandPrixPanel(car){
  const accent=car.id===1?'#f9d534':car.id===2?'#ff625a':'#42dfc0'
  return digitalSurface(800,480,0.024,(ctx,sim,speed)=>{
    const deployed=sim.energy?.driveKW||0,regen=sim.energy?.regenKW||0
    const charge=T.MathUtils.clamp(sim.energy?.soc??0,0,1)
    ctx.fillStyle='#06090f';ctx.fillRect(0,0,800,480)
    ctx.fillStyle='#24303e';ctx.fillRect(0,0,800,78)
    label(ctx,car.name,111,42,52,accent,800,true)
    label(ctx,practiceStart(sim)?'OUT':'L'+sim.lap,326,42,practiceStart(sim)?40:52,light,700)
    label(ctx,clock(sim),589,42,62,lapValid(sim)?light:red,700)
    ctx.fillStyle=upshiftLight(sim)?red:accent;ctx.fillRect(12,92,214,246)
    label(ctx,indicatedGear(sim),112,221,232,'#040609',900,true)
    label(ctx,speed,407,178,164,light,800,true)
    const wing=drsStatus(sim)
    if(wing){
      ctx.fillStyle=wing==='DRS OPEN'?'#62ffaa':'#ffdf74';ctx.fillRect(247,244,324,49)
      label(ctx,wing,409,270,41,'#040609',800)
    }else label(ctx,'km/h',414,275,49,subtle)
    label(ctx,'ERS',687,128,46,accent)
    label(ctx,Math.round(charge*100)+'%',687,201,74,light,700)
    label(ctx,Math.round(deployed-regen)+' kW',686,274,45,regen>deployed?'#64da96':light)
    ctx.fillStyle='#303845';ctx.fillRect(239,317,544,21)
    ctx.fillStyle=accent;ctx.fillRect(239,317,544*charge,21)
    const rpm=Math.round(sim.rev*car.rpm)
    label(ctx,rpm+' RPM',204,398,rpm>=10000?60:64,sim.rev>=0.98?red:light,700)
    warnings(ctx,sim,604,398,42)
    glint(ctx,800,480)
  })
}

function treadBand(ctx,wheel,optimum,east,down){
  const middle=wheel.temperature,left=wheel.side<0?wheel.outerTemp:wheel.innerTemp,right=wheel.side<0?wheel.innerTemp:wheel.outerTemp
  for(let zone=-1;zone<=1;zone++){
    const level=(zone<0?left:zone>0?right:middle)??middle
    const delta=level-optimum
    ctx.fillStyle=delta< -22?'#449eea':delta< -10?'#8fe3ff':delta<14?'#87f695':delta<28?'#ffbe41':red
    ctx.fillRect(east+zone*65-30,down,60,9)
  }
}

function tyrePressure(ctx,sim,wheel,east,down,size,color=light){
  const measured=Number.isFinite(wheel.pressureKPa)
  const level=pressureLevel(wheel,sim.settings.damage!==false)
  const tint=level===2?red:level?'#ffbe41':color
  const value=measured?(wheel.pressureKPa/100).toFixed(2):'–'
  label(ctx,value,east,down,size,tint,level?800:600)
  if(level){
    ctx.fillStyle=tint;ctx.fillRect(east-size,down+size*0.42,2*size,Math.max(2,size*0.075))
  }
}

function cornerWarning(ctx,sim,wheel,east,down){
  if(sim.settings.damage===false)return false
  const rim=wheel.rimDamage||0,arm=wheel.suspensionDamage||0
  const leaking=wheel.leakRate>0
  if(!leaking&&Math.max(rim,arm)<0.12)return false
  const alert=(text,center,width,severe,size)=>{
    ctx.fillStyle=severe?red:'#ffbe41';ctx.fillRect(center-width/2,down-17,width,34)
    label(ctx,text,center,down+1,size,'#070c12',900)
  }
  const split=leaking&&(rim>=0.12||arm>=0.12)
  if(leaking){
    const value=Number.isFinite(wheel.pressureKPa)?(wheel.pressureKPa/100).toFixed(2):'–'
    const severe=pressureLevel(wheel,true)===2
    alert('LEAK '+value,east-(split?40:0),split?120:200,severe,split?22:30)
  }
  if(rim>=0.12&&arm>=0.12){
    alert(split?'R':'RIM',east+(split?42:-51),split?36:98,rim>=0.45,29)
    alert(split?'S':'SUS',east+(split?82:51),split?36:98,arm>=0.45,29)
  }else if(rim>=0.12||arm>=0.12){
    alert(rim>=0.12?'RIM':'SUS',east+(split?62:0),split?76:200,Math.max(rim,arm)>=0.45,30)
  }
  return true
}

function gtDisplay(car){
  const revPattern=shiftPattern(car.id)
  const [accent,layout,channel]=[
    ['#ff684e','time drive tyres','WEAR'],
    ['#3af1d1','tyres drive time','LOAD'],
    ['#82ccff','drive time tyres','SLIP'],
    ['#ffe434','time drive tyres','LOAD'],
    ['#acfc46','tyres time drive','WEAR'],
    ['#fe564a','tyres drive time','SLIP'],
    ['#ffdb30','drive tyres time','LOAD'],
    ['#94bfff','time tyres drive','WEAR']
  ][car.id-15]
  const order=layout.split(' '),across=name=>240+order.indexOf(name)*480
  const drive=across('drive'),time=across('time'),tyres=across('tyres')
  const channelValue=channel==='WEAR'?wheel=>Math.round(100*wheel.wear):channel==='SLIP'?
    wheel=>Math.round(100*wheel.slipRatio):wheel=>Math.round(100*wheel.load/wheel.staticLoad)
  const face=digitalSurface(1440,416,0.032,(ctx,sim,speed)=>{
    const shift=upshiftLight(sim),rev=T.MathUtils.clamp((sim.rev-0.48)/0.48,0,1)
    ctx.fillStyle=shift?'#661514':'#05090d';ctx.fillRect(0,0,1440,416)
    for(let index=0;index<48;index++){
      const rank=revPattern==='center'?23.5-Math.abs(index-23.5):revPattern==='split'?Math.abs(index-23.5)-0.5:index
      const progress=rank/(revPattern==='ramp'?48:24),height=revPattern==='ramp'?18+42*progress:36+18*progress
      ctx.fillStyle=progress>=rev?'#2f3a48':progress>0.82?red:progress>0.62?'#ffbd32':accent
      ctx.fillRect(index*30+3,66-height,25,height)
    }
    for(const middle of [time,drive,tyres]){
      ctx.fillStyle='#101d2a';ctx.fillRect(middle-234,80,468,328)
      ctx.fillStyle='#253b51';ctx.fillRect(middle-232,82,464,61)
    }
    label(ctx,car.name.toUpperCase(),time,115,41,accent,800,true)
    label(ctx,clock(sim),time,204,87,lapValid(sim)?light:red,800)
    label(ctx,lapLabel(sim),time-114,287,49,light,800)
    label(ctx,sim.settings.wet?'WET':'DRY',time+118,287,49,sim.settings.wet?'#81dcff':'#f4cb68',800)
    for(const [offset,pedal,color] of [[0,sim.brake,red],[1,sim.throttle,'#64f780']]){
      const start=time-210,down=333+offset*34
      ctx.fillStyle='#394756';ctx.fillRect(start,down,420,24)
      ctx.fillStyle=color;ctx.fillRect(start,down,420*T.MathUtils.clamp(pedal||0,0,1),24)
    }
    label(ctx,Math.round(car.rpm*sim.rev)+' RPM',drive,116,49,shift||sim.rev>=0.98?red:light,800)
    ctx.fillStyle=shift?red:accent;ctx.fillRect(drive-225,155,151,238)
    label(ctx,indicatedGear(sim),drive-156,285,201,'#091017',900,true)
    label(ctx,speed,drive+74,233,143,light,800,true)
    label(ctx,'km/h',drive+77,307,36,subtle)
    warnings(ctx,sim,drive+77,364,33)
    label(ctx,`T °C   B °C   bar   ${channel} %`,tyres,115,31,accent,800)
    for(const wheel of sim.wheels){
      const center=tyres+wheel.side*114,down=wheel.front?214:337
      ctx.fillStyle=wheel.abs?'#654222':wheel.tc?'#26543c':'#182b3b';ctx.fillRect(center-111,down-57,222,114)
      treadBand(ctx,wheel,sim.setup.optimum,center,down-54)
      const temp=wheel.temperature>120?red:wheel.temperature<54?'#9fe1ff':'#b2ffa0'
      label(ctx,Math.round(wheel.temperature),center-54,down-14,52,temp,700)
      label(ctx,Math.round(wheel.brakeTemp),center+53,down-14,44,wheel.brakeTemp>750?red:'#ffcb72',700)
      if(cornerWarning(ctx,sim,wheel,center,down+32))continue
      tyrePressure(ctx,sim,wheel,center-53,down+32,34,subtle)
      label(ctx,channelValue(wheel)+'%',center+52,down+32,32,wheel.slip>0.6?red:light,700)
    }
    glint(ctx,1440,416)
  })
  return face
}

const enduranceTint=['#ffd629','#f16a72','#f6f7f7','#bdea13','#ed5262']

function endurancePower(car){
  const accent=enduranceTint[car.id-6],capacity=76,history=new Float32Array(capacity)
  let last=-1,length=0,start=0,priorMode,priorReset
  return digitalSurface(768,384,0.064,(ctx,sim)=>{
    const battery=sim.energy,hybrid=Number.isFinite(battery?.soc)&&Number.isFinite(battery?.driveKW)&&Number.isFinite(battery?.regenKW)
    const deploy='#ffb83a',recovery='#53e9c7'
    let front=0,rear=0
    for(const wheel of sim.wheels){
      const forward=sim.speed-wheel.offset*sim.yawRate,right=sim.lat+wheel.arm*sim.yawRate
      const work=(wheel.forceLong*forward+wheel.forceLat*right)*0.001
      if(wheel.front)front+=work
      else rear+=work
    }
    const power=hybrid?battery.driveKW-battery.regenKW:front+rear
    const limit=hybrid?Math.max(battery.peak||0,battery.recovery||0)*0.001:car.hp*0.7355
    const scale=Math.max(1,limit),tint=power>=0?deploy:recovery
    const charge=hybrid?T.MathUtils.clamp(battery.soc,0,1):0
    if(sim.clock<last||sim.clock-last>0.45||hybrid!==priorMode||sim.resetSerial!==priorReset){length=0;start=0;last=-1}
    priorReset=sim.resetSerial
    if(last<0||sim.clock-last>=0.078){
      history[start]=power/scale;start=(start+1)%capacity
      length=Math.min(capacity,length+1);last=sim.clock
    }
    priorMode=hybrid
    ctx.fillStyle='#08111a';ctx.fillRect(0,0,768,384)
    ctx.fillStyle='#1c3043';ctx.fillRect(0,0,768,58)
    label(ctx,car.name,172,31,37,accent,800,true)
    const drive=hybrid&&battery.prototype?(battery.frontMotor?'FRONT MGU':'REAR MGU'):'HYBRID'
    label(ctx,hybrid?drive+'  /  kW':'CONTACT  /  kW',553,31,36,light,800)
    for(let bar=0;bar<length;bar++){
      const sample=history[(start-1-bar+capacity)%capacity]
      const value=T.MathUtils.clamp(sample,-1,1)
      ctx.fillStyle=sample>=0?deploy:recovery;ctx.fillRect(458-bar*5.86,190,4.8,-value*107)
    }
    line(ctx,[12,190],[470,190],'#97a6b6',2)
    for(const level of [-1,1])line(ctx,[12,190+level*107],[470,190+level*107],'#667482',1.5)
    label(ctx,Math.round(power),614,147,81,tint,800)
    label(ctx,hybrid?(power<0?'REGEN':'DRIVE'):(power<0?'RETARD':'TRACTION'),615,218,32,tint,800)
    label(ctx,hybrid?'SOC '+Math.round(charge*100)+'%':'Σ  kW',615,274,43,light,700)
    if(hybrid){
      ctx.fillStyle='#203747';ctx.fillRect(16,326,736,38)
      ctx.fillStyle=charge<0.1?red:recovery;ctx.fillRect(16,326,736*charge,38)
      for(let index=1;index<24;index++)line(ctx,[16+index*736/24,326],[16+index*736/24,364],'#08111a',3)
    }else{
      label(ctx,'FRONT  '+Math.round(front),186,348,43,light,700)
      label(ctx,'REAR  '+Math.round(rear),572,348,43,light,700)
    }
    glint(ctx,768,384)
  })
}

function racePanel(car){
  const accent=enduranceTint[car.id-6]||'#ffe36b'
  return digitalSurface(1440,416,0.032,(ctx,sim,speed)=>{
    const flashing=upshiftLight(sim),lower=car.type==='P'?0.43:0.54
    ctx.fillStyle=flashing?'#701212':'#07111d';ctx.fillRect(0,0,1440,416)
    const level=T.MathUtils.clamp((sim.rev-lower)/(1-lower),0,1)
    for(let stripe=0;stripe<40;stripe++){
      const across=19+stripe*35,down=43-stripe*0.75
      ctx.fillStyle=stripe>=level*40?'#2f3844':stripe>32?'#ff3a39':stripe>26?'#ffcb39':'#59e099'
      ctx.fillRect(across,down,30,78-down)
    }
    for(const start of [18,986]){
      ctx.fillStyle='#0d2033';ctx.fillRect(start,93,436,306)
      line(ctx,[start,162],[start+436,162],'#607488',3)
    }
    label(ctx,`${car.type==='P'?'ENDURANCE':car.type==='R'?'RALLY':'GT'}    ${lapLabel(sim)}`,233,129,practiceStart(sim)?36:44,accent,800,true)
    if(car.id===40&&sim.energy?.type==='ERS'){
      label(ctx,clock(sim),233,202,65,lapValid(sim)?light:red,700)
      label(ctx,`${Math.round(car.rpm*sim.rev)} RPM`,233,266,46,light,700)
      roadEnergy(ctx,sim.energy,233,340,412,accent)
    }else{
      label(ctx,clock(sim),233,225,85,lapValid(sim)?light:red,700)
      label(ctx,`${Math.round(car.rpm*sim.rev)} RPM`,233,327,58,light,700)
    }
    ctx.fillStyle=flashing?'#ff4425':accent;ctx.fillRect(467,93,184,246)
    label(ctx,indicatedGear(sim),555,236,240,'#030a11',900,true)
    label(ctx,speed,811,200,162,light,800,true)
    label(ctx,'km/h',806,300,41,subtle)
    warnings(ctx,sim,709,374,35)
    label(ctx,'T °C   /   B °C   /   bar',1204,129,37,accent,800)
    for(const wheel of sim.wheels){
      const east=1204+wheel.side*110,down=wheel.front?226:338
      ctx.fillStyle='#162d43';ctx.fillRect(east-105,down-53,210,102)
      treadBand(ctx,wheel,sim.setup.optimum,east,down-47)
      const color=wheel.temperature>120?red:wheel.temperature<54?'#9fe1ff':'#b2ffa0'
      if(!cornerWarning(ctx,sim,wheel,east,down+29))tyrePressure(ctx,sim,wheel,east,down+29,34,subtle)
      label(ctx,Math.round(wheel.temperature),east-49,down-13,40,color,700)
      label(ctx,Math.round(wheel.brakeTemp),east+48,down-13,38,wheel.brakeTemp>750?red:'#ffcb72',700)
    }
    glint(ctx,1440,416)
  })
}

function rallyGauges(car){
  const impreza=car.id===41,quattro=car.id===42
  const accent=impreza?'#ef9437':quattro?'#f6e7bd':'#d3ee93'
  const maximum=Math.ceil(car.rpm/1000)+1
  const dials=impreza?[[325,151,'SPEED'],[720,199,'RPM'],[1115,151,'BOOST']]:quattro?
    [[196,136,'TYRE'],[544,194,'RPM'],[926,172,'SPEED'],[1253,133,'BOOST']]:
    [[183,128,'BOOST'],[526,186,'SPEED'],[914,186,'RPM'],[1257,128,'BRAKE']]
  const face=document.createElement('canvas');face.width=1440;face.height=416
  const ink=face.getContext('2d'),phase=ratio=>Math.PI*(0.76+1.48*ratio)
  const scales={SPEED:[240,6,'km/h'],RPM:[maximum,maximum,'× 1000 RPM'],BOOST:[100,5,'BOOST %'],TYRE:[160,4,'TYRE °C'],BRAKE:[900,6,'BRAKE °C']}
  for(const [east,radius,title] of dials){
    const [limit,steps,legend]=scales[title]
    circle(ink,east,208,radius,'#090b0c');ring(ink,east,208,radius-7,0,tau,'#414647',6)
    if(title==='RPM')ring(ink,east,208,radius-27,phase(car.rpm/(1000*maximum)),phase(1),'#c91a15',19)
    for(let mark=0;mark<=steps*5;mark++){
      const ratio=mark/(steps*5),angle=phase(ratio),point=distance=>[east+Math.cos(angle)*distance,208+Math.sin(angle)*distance]
      line(ink,point(radius-15),point(radius-(mark%5?22:36)),accent,mark%5?2:4)
      if(!(mark%5))label(ink,Math.round(limit*ratio),...point(radius-55),radius>170?28:21,accent)
    }
    label(ink,legend,east,205+radius*0.34,19,accent)
  }
  const map=texture(1440,416,()=>{}),screen=map.image.getContext('2d')
  const tach=dials.find(([, ,title])=>title==='RPM')[0]
  const read={SPEED:sim=>Math.abs(sim.speed)*3.6,RPM:sim=>car.rpm*sim.rev/1000,BOOST:sim=>100*sim.boost,
    TYRE:sim=>Math.max(...sim.wheels.map(wheel=>wheel.temperature)),BRAKE:sim=>Math.max(...sim.wheels.map(wheel=>wheel.brakeTemp))}
  const rallyDials=dials.map(([east,radius,title])=>({east,radius,title,angle:sim=>-phase(T.MathUtils.clamp(read[title](sim)/scales[title][0],0,1))}))
  let previousGear=null,previousHand,previousStatus,previousShift
  return {map,rallyDials,update(sim){
    for(const dial of rallyDials)dial.needle.rotation.z=dial.angle(sim)
    const gear=indicatedGear(sim,sim.manualHold>0?`D${sim.gear}`:sim.gear)
    const hand=handbrakeLevel(sim),status=pedalStatus(sim),shift=sim.shift>0
    if(gear===previousGear&&hand===previousHand&&status===previousStatus&&shift===previousShift)return
    previousGear=gear;previousHand=hand;previousStatus=status;previousShift=shift
    screen.drawImage(face,0,0)
    label(screen,gear,tach,316,39,shift?'#ffffff':accent)
    if(hand){
      label(screen,'HB',tach-60,316,23,red,700)
      line(screen,[tach-78,332],[tach-78+36*hand/100,332],red,4)
    }
    if(status)label(screen,status,tach+63,316,status.length>3?17:21,pedalTint(status),700)
    glint(screen,1440,416);map.needsUpdate=true
  }}
}

function rallyNotes(){
  return digitalSurface(880,450,0.066,(ctx,sim)=>{
    const turn=upcoming(sim),finish=turn?0:finishApproach(sim)
    ctx.fillStyle='#d5cfb7';ctx.fillRect(0,0,880,450)
    for(let down=71;down<450;down+=67)line(ctx,[5,down],[875,down],'#a2aaaf',2)
    line(ctx,[67,0],[67,450],'#cf7360',3)
    label(ctx,'ROAD BOOK',226,39,40,'#182834',700,true)
    const station=sim.finished?sim.path.track.length:T.MathUtils.euclideanModulo(sim.progress,sim.path.track.length)
    label(ctx,`${(station/1000).toFixed(2)} km`,694,39,45,'#293a47',700,true)
    if(turn){
      const next=sim.path.track.landmarks.length>1?upcoming(sim,1):null
      const grade=corner=>Number.isFinite(corner.radius)?[28,48,78,123,192].filter(bound=>Math.abs(corner.radius)>bound).length+1:''
      const note=corner=>(corner.right?'R':'L')+grade(corner)
      if(turn.target){ctx.fillStyle='#f8d35a';ctx.fillRect(102,102,291,102)}
      direction(ctx,161,163,turn.right,2.3,'#142638')
      label(ctx,note(turn),327,149,86,'#203449',700,true)
      label(ctx,`${turn.distance} m`,625,152,81,turn.distance<130?'#bb2b18':'#1e263a',700,true)
      if(next){
        const gap=next.distance-turn.distance
        if(next.target){ctx.fillStyle='#f8d35a';ctx.fillRect(102,219,291,86)}
        direction(ctx,163,264,next.right,1.19,'#516276')
        label(ctx,note(next),326,260,59,'#516276',700,true)
        label(ctx,`+ ${gap} m`,622,260,51,'#516276',700,true)
      }
    }else if(sim.finished||finish)label(ctx,finish?`FINISH   ${finish} m`:'FINISH',455,195,65,'#213249',700)
    else if(sim.reversing||rollingBack(sim))label(ctx,sim.reversing?'REVERSE':'ROLLING BACK',455,195,65,'#a12a19',700)
    else if(drivingBackwards(sim))label(ctx,'WRONG WAY',455,195,65,'#a12a19',700)
    else label(ctx,sim.path.track.title,455,195,65,'#213249')
    label(ctx,'STAGE',232,367,53,'#213249',700,true);label(ctx,clock(sim),581,363,95,lapValid(sim)?'#11263e':'#a12a19',700,true)
    for(let down=19;down<450;down+=34){
      circle(ctx,29,down,9,'#0c1522');line(ctx,[3,down],[27,down],'#5a636c',6)
    }
  })
}

function dualDials(car){
  const plate=document.createElement('canvas');plate.width=1440;plate.height=416
  const ctx=plate.getContext('2d'),speedRange=Math.ceil(car.limit/40)*40,rpmRange=Math.ceil(car.rpm/1000)+1
  const white=[38,39,57].includes(car.id),tint=white?'#191c1e':'#ececec'
  const face=white?'#f3f1dd':'#101317',accent=[41,44,57].includes(car.id)?'#ff8b23':'#ff303e'
  ctx.fillStyle='#06090b';ctx.fillRect(0,0,1440,416)
  for(const [east,limit,increment,legend] of [[372,rpmRange,1,'× 1000 RPM'],[1068,speedRange,40,'km/h']]){
    circle(ctx,east,208,198,face);ring(ctx,east,208,195,0,tau,'#878d94',5)
    ring(ctx,east,208,188,0,tau,'#34373d',6)
    if(east<720)ring(ctx,east,208,170,Math.PI*(0.74+car.rpm*1.52/1000/limit),Math.PI*2.26,'#db473f',23)
    for(let tick=0;tick<=limit/increment*10;tick++){
      const angle=Math.PI*(0.74+1.52*tick*increment/(10*limit)),major=tick%10===0
      const spot=radius=>[east+Math.cos(angle)*radius,208+Math.sin(angle)*radius]
      line(ctx,spot(182),spot(major?151:tick%5===0?164:174),tint,major?5:2)
      if(major)label(ctx,tick*increment/10,...spot(125),28,tint,700,true)
    }
    label(ctx,legend,east,281,24,tint,600)
  }
  ctx.fillStyle='#101b28';ctx.fillRect(570,52,300,313)
  label(ctx,'km/h',720,248,28,subtle)
  return digitalSurface(1440,416,0.032,(screen,sim,speed)=>{
    screen.drawImage(plate,0,0)
    if(car.id!==59){
      needle(screen,372,208,Math.PI*(0.74+1.52*car.rpm*sim.rev/1000/rpmRange),169,accent)
      needle(screen,1068,208,Math.PI*(0.74+1.52*Math.min(1,speed/speedRange)),169,accent)
    }
    label(screen,speed,720,181,123,light,700)
    screen.fillStyle=upshiftLight(sim,0.945)?red:'#344452';screen.fillRect(586,279,70,70)
    label(screen,indicatedGear(sim,car.id===59?'D':sim.gear),620,316,59,light,700)
    label(screen,clock(sim),763,316,48,lapValid(sim)?light:red)
    if(!warnings(screen,sim,720,87,28,true))label(screen,car.brand.toUpperCase(),720,90,31,light,600)
    glint(screen,1440,416)
  })
}

function huayraPanel(car){
  const plate=document.createElement('canvas');plate.width=1440;plate.height=416
  const face=plate.getContext('2d'),bronze='#f3c285',sweep=fraction=>Math.PI*(0.71+1.58*fraction)
  const enamel=face.createLinearGradient(0,0,0,416)
  enamel.addColorStop(0,'#56606a');enamel.addColorStop(0.47,'#0d1319');enamel.addColorStop(1,'#292c32')
  for(const [east,step,title] of [[370,1,'× 1000 RPM'],[1070,50,'km/h']]){
    circle(face,east,208,204,enamel)
    ring(face,east,208,197,0,tau,bronze,3)
    for(let radius=54;radius<185;radius+=4)ring(face,east,208,radius,0,tau,'#c6d6e21e',1)
    if(step===1)ring(face,east,208,172,sweep(car.rpm/8000),sweep(1),red,20)
    for(let tick=0;tick<=80;tick++){
      const angle=sweep(tick/80),major=tick%10===0
      const point=radius=>[east+Math.cos(angle)*radius,208+Math.sin(angle)*radius]
      line(face,point(188),point(major?151:tick%5===0?164:175),major?light:bronze,major?5:2)
      if(major)label(face,tick*step/10,...point(123),31,light,600,true)
    }
    label(face,title,east,280,22,bronze)
  }
  face.fillStyle='#08131a';face.fillRect(584,68,272,280)
  label(face,'H U A Y R A   B C',720,99,23,bronze,700,true)
  label(face,'km/h',720,224,22,subtle)
  return digitalSurface(1440,416,0.024,(ctx,sim,speed)=>{
    ctx.drawImage(plate,0,0)
    for(const [east,value] of [[370,sim.rev*car.rpm/8000],[1070,speed/400]]){
      needle(ctx,east,208,sweep(Math.min(1,value)),177,'#ff6543')
      ring(ctx,east,208,19,0,tau,bronze,4);circle(ctx,east,208,6,'#bdc4cd')
    }
    label(ctx,speed,720,168,95,light,700,true)
    label(ctx,indicatedGear(sim),630,266,61,upshiftLight(sim,0.945)?red:bronze,700)
    label(ctx,clock(sim),754,266,41,lapValid(sim)?light:red)
    warnings(ctx,sim,720,320,25)
    glint(ctx,1440,416)
  })
}

function chironPanel(car){
  const plate=document.createElement('canvas');plate.width=1440;plate.height=416
  const face=plate.getContext('2d'),blue='#65c6ff',sweep=value=>Math.PI*(0.727+1.546*value/500)
  face.fillStyle='#030609';face.fillRect(0,0,1440,416)
  for(const side of [-1,1]){
    const across=720+side*341
    const shade=face.createRadialGradient(across,208,32,across,208,200)
    shade.addColorStop(0,'#19232e');shade.addColorStop(1,'#04080c')
    circle(face,across,208,158,shade)
    ring(face,across,208,148,0,tau,'#384353',4)
    ring(face,across,208,140,Math.PI*0.765,Math.PI*2.235,'#7d92a8',2)
  }
  const dial=face.createRadialGradient(713,183,10,720,208,200)
  dial.addColorStop(0,'#1b2633');dial.addColorStop(0.63,'#0a1017');dial.addColorStop(0.97,'#232a30');dial.addColorStop(1,'#0a1014')
  circle(face,720,208,202,dial)
  for(let radius=85;radius<=154;radius+=3)ring(face,720,208,radius,0,tau,'#62748333',0.8)
  ring(face,720,208,196,0,tau,'#aab2ba',4)
  ring(face,720,208,190,sweep(0),sweep(500),'#3a556a',2)
  for(let step=0;step<=100;step++){
    const angle=sweep(step*5),major=step%10===0
    const point=distance=>[720+distance*Math.cos(angle),208+distance*Math.sin(angle)]
    line(face,point(187),point(major?160:step%2?181:174),major?light:'#bccdd7',major?5:2)
    if(major)label(face,step*5,...point(134),28,light,600)
  }
  label(face,'km/h',720,132,24,subtle)
  label(face,'CHIRON',720,346,21,light,700,true)
  label(face,'× 1000',379,158,25,subtle)
  label(face,'LAP',1061,136,26,subtle)
  return digitalSurface(1440,416,0.032,(ctx,sim,speed)=>{
    ctx.drawImage(plate,0,0)
    const revs=sim.rev*car.rpm,gear=indicatedGear(sim)
    ring(ctx,379,208,123,Math.PI*0.765,Math.PI*(0.765+1.47*Math.min(1,revs/8000)),sim.rev>0.946?red:blue,14)
    for(let tick=0;tick<=8;tick++){
      const angle=Math.PI*(0.765+1.47*tick/8)
      label(ctx,tick,379+Math.cos(angle)*100,208+Math.sin(angle)*100,22,tick*1000>=car.rpm?red:light)
    }
    label(ctx,gear,379,222,95,upshiftLight(sim,0.946)?red:light,700)
    label(ctx,Math.round(revs)+' RPM',379,308,22,subtle)
    label(ctx,practiceStart(sim)?'OUT':sim.lap,1061,173,40,blue)
    label(ctx,clock(sim),1061,227,53,lapValid(sim)?light:red)
    warnings(ctx,sim,1061,282,23)
    needle(ctx,720,208,sweep(Math.min(500,Math.abs(sim.speed)*3.6)),178,'#ec472e')
    circle(ctx,720,208,15,'#ced2d7');circle(ctx,720,208,12,'#525967');circle(ctx,720,208,8,'#14191e')
    ctx.fillStyle='#070b0f';ctx.fillRect(661,249,118,64)
    label(ctx,speed,720,283,54,light,600)
    glint(ctx,1440,416)
  })
}

function hyperCluster(car,slim){
  const valkyrie=car.id===23,senna=car.id===25,accent=valkyrie?'#beef59':senna?'#ff9e31':'#5ee9d7'
  const width=valkyrie?850:1200,height=slim?174:valkyrie?480:460
  return digitalSurface(width,height,0.032,(ctx,sim,speed)=>{
    const gear=indicatedGear(sim),rpm=Math.round(sim.rev*car.rpm)
    const shift=upshiftLight(sim),tone=shift?red:accent
    const shade=ctx.createLinearGradient(0,0,0,height)
    shade.addColorStop(0,shift?'#520c14':'#152332');shade.addColorStop(1,'#020508')
    ctx.fillStyle=shade;ctx.fillRect(0,0,width,height)
    if(slim){
      label(ctx,gear,79,92,136,tone,800,true)
      label(ctx,speed,288,87,110,light,700,true);label(ctx,'km/h',450,111,40,subtle)
      for(let step=0;step<30;step++){
        ctx.fillStyle=step>=sim.rev*30?'#303740':step>26?red:accent
        ctx.fillRect(526+step*21,54-step*0.83,17,34+step*0.83)
      }
      if(!driveLamps(ctx,sim,669,127,26))label(ctx,`${rpm} RPM`,669,127,38,sim.rev>=0.98?red:light,700,true)
      label(ctx,clock(sim),1032,127,42,lapValid(sim)?light:red,700)
    }else if(valkyrie){
      ctx.fillStyle=tone;ctx.fillRect(17,19,816,54)
      label(ctx,'TRACK',117,48,40,'#0a1214',800,true)
      label(ctx,`${rpm} RPM`,674,48,42,'#0a1214',700)
      line(ctx,[310,92],[310,372],'#53636e',3)
      label(ctx,gear,166,233,286,tone,800,true)
      label(ctx,speed,571,171,170,light,700,true);label(ctx,'km/h',562,261,37,subtle)
      label(ctx,lapLabel(sim),168,412,51,light,700)
      label(ctx,clock(sim),562,409,64,lapValid(sim)?light:red,700)
      warnings(ctx,sim,562,324,39)
    }else if(senna){
      for(let step=0;step<43;step++){
        const east=53+step*26,down=52+Math.abs(21-step)**2*0.13
        line(ctx,[east,down+45],[east+6,down],step>=43*sim.rev?'#46525d':step>38?red:accent,20)
      }
      if(!driveLamps(ctx,sim,223,195,32))label(ctx,'SENNA',223,195,43,accent,800,true)
      label(ctx,clock(sim),227,271,65,lapValid(sim)?light:red,600)
      label(ctx,lapLabel(sim),227,343,38,subtle)
      label(ctx,gear,591,240,213,tone,800,true)
      label(ctx,speed,928,235,138,light,700,true);label(ctx,'km/h',934,325,41,subtle)
      label(ctx,`${rpm} RPM`,591,388,40,light,600)
    }else{
      for(let row=0;row<9;row++){
        const base=142+row*33
        line(ctx,[41,base],[1159,base],row%2?'#14202d':'#1f3242',2)
      }
      for(let step=0;step<55;step++){
        const east=34+step*20.7,down=81-step*0.96
        ctx.fillStyle=step>=55*sim.rev?'#364451':step>49?red:step>44?'#f2d447':accent
        ctx.fillRect(east,down,16,115-down)
        if(step%5===0)label(ctx,step/5,east+7,143,27,subtle)
      }
      label(ctx,'AMG  ONE',203,211,46,accent,800,true)
      label(ctx,`${rpm} RPM`,202,286,45,light,700)
      warnings(ctx,sim,201,374,33)
      ctx.fillStyle=shift?red:'#b1eee8';ctx.fillRect(406,175,195,256)
      label(ctx,gear,504,317,228,'#071516',800,true)
      label(ctx,speed,800,268,146,light,700,true);label(ctx,'km/h',795,377,43,subtle)
      const battery=Number.isFinite(sim.energy?.soc)?sim.energy:null
      label(ctx,battery?'HYBRID':'LAP',1062,231,35,subtle)
      label(ctx,battery?Math.round(battery.soc*100)+'%':practiceStart(sim)?'OUT':sim.lap,1062,298,52,accent,700)
      label(ctx,sim.settings.wet?'WET':'DRY',1062,378,32,subtle)
    }
    glint(ctx,width,height)
  })
}

function hyperConsole(car){
  const portrait=car.id===25||car.id===26||car.id===35,width=portrait?544:1024,height=portrait?800:530
  const accent=car.id===26?'#e3f18d':car.id===35?'#ffca45':portrait?'#ffa33b':car.id===23?'#baf45a':'#63eed7'
  let route
  return digitalSurface(width,height,0.084,(ctx,sim)=>{
    ctx.fillStyle='#060d14';ctx.fillRect(0,0,width,height)
    ctx.fillStyle='#1a2734';ctx.fillRect(0,0,width,74)
    label(ctx,portrait?'TRACK':car.id===60?'GT3 TOURING':car.name.toUpperCase(),portrait?119:car.type==='U'||car.id===46?236:186,39,37,accent,800,true)
    label(ctx,lapLabel(sim),width-113,39,34,light)
    const east=portrait?272:268,down=portrait?261:283
    route??=routeDisplay(sim.path,east,down,405,portrait?260:280)
    route(ctx,sim.index,accent)
    const across=portrait?272:770,base=portrait?469:144
    label(ctx,clock(sim),across,base,83,lapValid(sim)?light:red,700)
    for(const [index,text,value,color] of [[0,driveLabel(sim),sim.throttle,accent],[1,brakeLabel(sim),sim.brake,red]]){
      const level=base+94+index*64
      label(ctx,text,across-163,level,35,light)
      ctx.fillStyle='#364251';ctx.fillRect(across-91,level-13,302,27)
      ctx.fillStyle=color;ctx.fillRect(across-91,level-13,302*value,27)
    }
    const hybrid=sim.energy?.type==='ERS'
    warnings(ctx,sim,across,base+(hybrid&&portrait?216:253),38)
    if(hybrid)roadEnergy(ctx,sim.energy,across,portrait?750:478,411,accent)
    else if(!portrait)label(ctx,sim.settings.wet?'WET':'DRY',across,474,36,subtle)
    glint(ctx,width,height)
  })
}

function revueltoPanel(car,mode){
  if(mode==='console')return hyperConsole(car)
  if(mode==='passenger')return digitalSurface(960,224,0.065,(ctx,sim,speed)=>{
    ctx.fillStyle='#090e13';ctx.fillRect(0,0,960,224)
    label(ctx,speed,148,93,122,light,800,true);label(ctx,'km/h',146,182,36,subtle)
    label(ctx,indicatedGear(sim),379,93,122,'#ffca45',800,true);label(ctx,'GEAR',379,182,31,subtle)
    for(const [index,title,value,color] of [[0,driveLabel(sim),sim.throttle,'#60e9b1'],[1,brakeLabel(sim),sim.brake,red]]){
      const down=73+index*81
      label(ctx,title,560,down,37,light)
      ctx.fillStyle='#34393d';ctx.fillRect(627,down-16,290,32)
      ctx.fillStyle=color;ctx.fillRect(627,down-16,290*value,32)
    }
  })
  return digitalSurface(1200,440,0.032,(ctx,sim,speed)=>{
    const rpm=car.rpm*sim.rev,accent=rpm>car.rpm*0.94?red:'#ffca45'
    ctx.fillStyle='#060b11';ctx.fillRect(0,0,1200,440)
    for(const side of [-1,1]){
      for(let index=0;index<5;index++){
        const east=600+side*(145+index*25)
        line(ctx,[east,36],[east+side*123,220],'#282d32',7)
        line(ctx,[east+side*123,220],[east,404],'#282d32',7)
      }
      line(ctx,[600+side*141,34],[600+side*266,220],accent,6)
      line(ctx,[600+side*266,220],[600+side*141,406],accent,6)
    }
    for(let step=0;step<=50;step++){
      const angle=Math.PI*(0.81+1.38*step/50)
      const point=radius=>[600+radius*Math.cos(angle),229+radius*Math.sin(angle)]
      const tint=step*200>car.rpm?red:step*200<=rpm?accent:'#4d5158'
      line(ctx,point(206),point(183),tint,13)
      if(step%5===0)label(ctx,step/5,...point(154),31,light)
    }
    label(ctx,indicatedGear(sim),600,207,151,accent,800,true)
    label(ctx,Math.round(rpm),600,314,53,light,700,true)
    label(ctx,'RPM',600,367,29,subtle)
    label(ctx,speed,167,202,127,light,800,true);label(ctx,'km/h',167,300,34,subtle)
    label(ctx,lapLabel(sim),1030,118,39,subtle)
    label(ctx,clock(sim),1030,204,63,lapValid(sim)?light:red,700)
    warnings(ctx,sim,1030,305,37)
    glint(ctx,1200,440)
  })
}

function fitPanel(car){
  const face=document.createElement('canvas');face.width=1440;face.height=416
  const ctx=face.getContext('2d'),phase=value=>Math.PI*(0.75+1.5*value)
  ctx.fillStyle='#101318';ctx.fillRect(0,0,1440,416)
  for(const [east,radius,limit,step,title] of [[339,150,8,1,'× 1000 RPM'],[720,200,220,20,'km/h']]){
    circle(ctx,east,208,radius,'#05090f')
    ring(ctx,east,208,radius-8,0,tau,'#869198',8)
    ring(ctx,east,208,radius-17,0,tau,'#59bdff',5)
    if(east===339)ring(ctx,east,208,radius-28,phase(car.rpm/8000),phase(1),'#e84541',18)
    for(let tick=0;tick<=5*limit/step;tick++){
      const angle=phase(tick*step/(5*limit)),point=length=>[east+Math.cos(angle)*length,208+Math.sin(angle)*length]
      line(ctx,point(radius-23),point(radius-(tick%5?31:42)),light,tick%5?2:4)
      if(!(tick%5))label(ctx,tick*step/5,...point(radius-62),east===339?24:27,light)
    }
    label(ctx,title,east,278,18,subtle)
  }
  circle(ctx,1100,208,147,'#111b25');ring(ctx,1100,208,145,0,tau,'#84939f',6)
  return digitalSurface(1440,416,0.033,(screen,sim,speed)=>{
    screen.drawImage(face,0,0)
    label(screen,indicatedGear(sim,'D'),1100,130,54,'#a5fbd3')
    label(screen,speed+' km/h',1100,207,41,light)
    label(screen,clock(sim),1100,269,32,lapValid(sim)?subtle:red)
    driveLamps(screen,sim,1100,306,21)
    glint(screen,1440,416)
  })
}

function avantPanel(car,mode){
  if(mode==='console')return hyperConsole(car)
  if(mode==='lower')return digitalSurface(864,396,0.15,(ctx,sim)=>{
    ctx.fillStyle='#101318';ctx.fillRect(0,0,864,396)
    line(ctx,[432,24],[432,372],'#57616c',3)
    for(const side of [-1,1]){
      const center=432+side*216
      label(ctx,side<0?'TYRES   °C   /   bar':'BRAKES   °C',center,56,36,subtle,700)
      for(const [index,wheel] of sim.wheels.entries()){
        const across=center+(index%2?98:-98),down=index<2?163:298,value=side<0?wheel.temperature:wheel.brakeTemp
        const hot=value>(side<0?115:750),cold=value<(side<0?50:90),tint=hot?red:cold?'#76beff':'#82e7b4'
        ctx.fillStyle='#202834';ctx.fillRect(across-89,down-58,178,116)
        label(ctx,['FL','FR','RL','RR'][index],across-(side<0?48:0),down-26,26,subtle)
        if(side<0)tyrePressure(ctx,sim,wheel,across+29,down-26,32)
        label(ctx,Math.round(value),across,down+20,52,tint)
      }
    }
    glint(ctx,864,396)
  })
  let route
  return digitalSurface(1200,440,0.033,(ctx,sim,speed)=>{
    const back=ctx.createLinearGradient(0,0,0,440)
    back.addColorStop(0,'#2b333a');back.addColorStop(0.45,'#05060a');back.addColorStop(1,'#171b21')
    ctx.fillStyle=back;ctx.fillRect(0,0,1200,440)
    const phase=fraction=>Math.PI*(0.78+fraction*1.44)
    const scale=car.rpm/8000
    ring(ctx,600,220,182,phase(0),phase(1),'#454e58',49)
    ring(ctx,600,220,182,phase(scale),phase(1),'#ad1922',49)
    ring(ctx,600,220,182,phase(0),phase(scale*sim.rev),sim.rev>0.96?red:'#e4e6eb',11)
    for(let step=0;step<=40;step++){
      const angle=phase(step/40),point=radius=>[600+Math.cos(angle)*radius,220+Math.sin(angle)*radius]
      line(ctx,point(204),point(step%5?196:188),light,step%5?1.4:3)
      if(!(step%5))label(ctx,step/5,...point(139),29,light)
    }
    needle(ctx,600,220,phase(sim.rev*scale),200,red)
    circle(ctx,600,220,106,'#0a0e13')
    label(ctx,indicatedGear(sim),600,203,120,light,700)
    label(ctx,'× 1000 RPM',600,276,23,subtle)
    label(ctx,speed,600,358,71,light)
    label(ctx,'km/h',600,409,24,subtle)
    route??=routeDisplay(sim.path,214,206,263,189)
    route(ctx,sim.index,red)
    label(ctx,'RS 6',214,371,36,light,800,true)
    label(ctx,lapLabel(sim),993,114,36,subtle)
    label(ctx,clock(sim),993,195,68,lapValid(sim)?light:red)
    warnings(ctx,sim,993,303,28)
    glint(ctx,1200,440)
  })
}

function mView(car,mode){
  if(mode==='console'){
    let route
    return digitalSurface(1280,480,0.076,(ctx,sim)=>{
      const background=ctx.createLinearGradient(0,0,1200,250)
      background.addColorStop(0,'#092342');background.addColorStop(0.55,'#121826');background.addColorStop(1,'#170f19')
      ctx.fillStyle=background;ctx.fillRect(0,0,1280,480)
      route??=routeDisplay(sim.path,336,249,540,308)
      route(ctx,sim.index,'#64cdff')
      line(ctx,[650,57],[650,424],'#55616b',2)
      label(ctx,'M3  COMPETITION',968,75,38,light,700,true)
      label(ctx,clock(sim),965,166,85,lapValid(sim)?light:red,700)
      for(const side of [-1,1]){
        const across=960+side*144,actual=side<0?sim.throttle:sim.brake,color=side<0?'#23adfd':'#ff4234'
        label(ctx,side<0?driveLabel(sim):brakeLabel(sim,'BRAKE'),across,266,33,subtle)
        label(ctx,Math.round(100*actual)+'%',across,326,54,color)
        ctx.fillStyle='#273544';ctx.fillRect(across-111,379,222,16)
        ctx.fillStyle=color;ctx.fillRect(across-111,379,222*actual,16)
      }
      glint(ctx,1280,480)
    })
  }
  return digitalSurface(1200,440,0.032,(ctx,sim,speed)=>{
    const rpm=sim.rev*car.rpm
    ctx.fillStyle='#050811';ctx.fillRect(0,0,1200,440)
    for(const side of [-1,1]){
      const ramp=ctx.createLinearGradient(0,331,0,45)
      ramp.addColorStop(0,'#004781');ramp.addColorStop(0.7,'#55ccff');ramp.addColorStop(1,'#e6f6ff')
      for(let step=0;step<40;step++){
        const proportion=step/40,across=600+side*(225+156*proportion),down=374-314*proportion
        const hot=step*200>=car.rpm
        ctx.fillStyle=rpm>step*200?(hot?red:ramp):hot?'#94232c':'#25384b'
        ctx.fillRect(across-39,down-7,78,6)
        if(!(step%5))label(ctx,step/5,across+side*78,down,32,light)
      }
      label(ctx,'8',600+side*458,59,34,red)
      for(let lamp=0;lamp<8;lamp++){
        const active=rpm>car.rpm*(0.8+lamp*0.025)
        ctx.fillStyle=active?(lamp>5?red:lamp>3?'#ffcf31':'#32c672'):'#243443'
        ctx.fillRect(586+side*(226-29*lamp),40,26,15)
      }
    }
    label(ctx,indicatedGear(sim),600,137,115,upshiftLight(sim,0.97)?red:light,700)
    label(ctx,speed,600,260,125,light,700)
    label(ctx,'km/h',600,337,32,subtle)
    warnings(ctx,sim,600,399,25)
    glint(ctx,1200,440)
  })
}

function cooperPanel(car){
  let route
  return digitalSurface(768,768,0.04,(ctx,sim,speed)=>{
    const glow=ctx.createRadialGradient(384,320,40,384,384,393)
    glow.addColorStop(0,'#124449');glow.addColorStop(0.83,'#08202a');glow.addColorStop(1,'#030a13')
    circle(ctx,384,384,384,glow)
    const rpm=sim.rev*car.rpm,tint=rpm>car.rpm*0.94?red:'#9bffd0'
    ring(ctx,384,384,359,Math.PI*0.82,Math.PI*2.18,'#244653',13)
    ring(ctx,384,384,359,Math.PI*0.82,Math.PI*(0.82+1.36*sim.rev),tint,13)
    for(let step=0;step<=60;step++){
      const angle=Math.PI*(0.82+1.36*step/60),point=radius=>[384+radius*Math.cos(angle),384+radius*Math.sin(angle)]
      line(ctx,point(340),point(step%5?333:322),'#b5e7ea',step%5?2:4)
    }
    label(ctx,speed,369,165,124,light,700);label(ctx,'km/h',501,183,29,tint)
    label(ctx,'COOPER S',384,252,30,tint,700,true)
    route??=routeDisplay(sim.path,384,393,306,192)
    route(ctx,sim.index,'#ffa744')
    label(ctx,indicatedGear(sim,'D'+sim.gear),147,362,52,light,700)
    label(ctx,'GEAR',147,410,23,subtle)
    label(ctx,Math.round(rpm),621,362,43,light,700)
    label(ctx,'RPM',621,410,23,subtle)
    label(ctx,lapLabel(sim),384,543,31,tint)
    label(ctx,clock(sim),384,596,58,lapValid(sim)?light:red,700)
    warnings(ctx,sim,384,672,28)
  })
}

function sportDials(car){
  const supra=car.id===37
  return digitalSurface(1200,440,0.032,(ctx,sim,speed)=>{
    const rpm=sim.rev*car.rpm,gear=indicatedGear(sim)
    ctx.fillStyle=supra?'#101216':'#0c101b';ctx.fillRect(0,0,1200,440)
    if(!supra)for(let row=0;row<9;row++)for(let column=0;column<22;column++){
      const east=column*58+(row%2)*29,down=row*50
      const point=step=>[east+30*Math.sin(step*Math.PI/3),down+30*Math.cos(step*Math.PI/3)]
      for(let edge=0;edge<3;edge++)line(ctx,point(edge),point(edge+1),'#232738',3)
    }
    for(const [east,limit,steps,reading,title] of supra?[[600,8000,8,rpm,'× 1000']]:[[259,8000,8,rpm,'× 1000'],[941,300,10,speed,'km/h']]){
      const angle=ratio=>Math.PI*(0.71+1.58*ratio),point=(phase,size)=>[east+size*Math.cos(phase),221+size*Math.sin(phase)]
      circle(ctx,east,221,213,'#0e131b')
      ring(ctx,east,221,192,angle(0),angle(1),'#495566',19)
      ring(ctx,east,221,192,angle(0),angle(Math.min(1,reading/limit)),supra?'#e8f0fa':'#fe3534',19)
      if(limit===8000)ring(ctx,east,221,208,angle(car.rpm/8000),angle(1),red,7)
      for(let tick=0;tick<=steps*5;tick++){
        const phase=angle(tick/(steps*5))
        line(ctx,point(phase,179),point(phase,tick%5?172:156),light,tick%5?2:4)
        if(tick%5===0)label(ctx,limit===8000?tick/5:tick*6,...point(phase,133),31,light)
      }
      const phase=angle(Math.min(1,reading/limit))
      line(ctx,point(phase,92),point(phase,182),supra?red:'#ffe1d9',7)
      label(ctx,limit===8000?gear:speed,east,211,limit===8000?122:94,light,700,true)
      label(ctx,title,east,316,28,subtle)
    }
    if(supra){
      label(ctx,speed,205,191,150,light,700,true);label(ctx,'km/h',205,306,35,subtle)
    }else label(ctx,'GTI',600,104,72,red,800,true)
    const east=supra?990:600
    label(ctx,lapLabel(sim),east,supra?114:179,40,subtle)
    label(ctx,clock(sim),east,supra?196:250,68,lapValid(sim)?light:red,700)
    warnings(ctx,sim,east,supra?295:340,36)
    glint(ctx,1200,440)
  })
}

function sportsManualPanel(car){
  const civic=car.id===55,accent=civic?'#ff4836':'#6acdfa'
  return digitalSurface(1200,440,0.028,(ctx,sim,speed)=>{
    const rpm=Math.round(sim.rev*car.rpm),gear=indicatedGear(sim)
    const background=ctx.createLinearGradient(0,0,0,440)
    background.addColorStop(0,civic?'#290f14':'#172536');background.addColorStop(1,'#050810')
    ctx.fillStyle=background;ctx.fillRect(0,0,1200,440)
    if(civic){
      for(let tick=0;tick<=80;tick++){
        const east=97+tick*12.55,up=58+Math.max(0,17-tick)*4.7
        line(ctx,[east,up],[east-9,up+52],tick*100<=rpm?tick>=70?red:'#fff2d7':tick>=70?'#9a2c26':'#423e45',9)
        if(tick%10===0)label(ctx,tick/10,east+1,up-24,34,tick>=70?red:light,700,true)
      }
      label(ctx,'TYPE R',200,265,62,accent,800,true)
      label(ctx,rpm+' rpm',201,340,40,subtle)
      label(ctx,gear,440,240,166,upshiftLight(sim,0.94)?accent:light,800,true)
      label(ctx,speed,660,240,172,light,700,true);label(ctx,'km/h',656,342,37,subtle)
      label(ctx,lapLabel(sim),974,203,43,subtle)
      label(ctx,clock(sim),975,282,62,lapValid(sim)?light:red,700)
      warnings(ctx,sim,968,367,36)
    }else{
      for(let tick=0;tick<=80;tick++){
        const angle=(0.89+1.22*tick/80)*Math.PI,point=radius=>[600+radius*Math.cos(angle),295+radius*Math.sin(angle)]
        line(ctx,point(252),point(tick%10?230:216),tick*100<=rpm?tick*100>=car.rpm?red:accent:tick*100>=car.rpm?'#8e3629':'#394656',8)
        if(tick%10===0)label(ctx,tick/10,...point(193),35,tick*100>=car.rpm?red:light)
      }
      label(ctx,speed,600,223,135,light,700);label(ctx,'km/h',600,302,34,subtle)
      label(ctx,gear,600,374,78,upshiftLight(sim,0.94)?red:accent,800)
      label(ctx,'BLACKWING',175,128,42,light,700,true)
      label(ctx,lapLabel(sim),175,209,41,subtle)
      label(ctx,clock(sim),175,276,65,lapValid(sim)?light:red,700)
      label(ctx,'RPM',1022,137,37,subtle);label(ctx,rpm,1022,218,84,accent,700)
      warnings(ctx,sim,1022,322,37)
    }
    glint(ctx,1200,440)
  })
}

function suvPanel(car){
  const urus=car.id===52,accent=urus?'#ffd04e':'#dcbc92'
  return digitalSurface(1200,440,0.032,(ctx,sim,speed)=>{
    ctx.fillStyle='#080e13';ctx.fillRect(0,0,1200,440)
    const gear=indicatedGear(sim)
    if(urus){
      for(let row=0;row<9;row++){
        const width=row*28
        line(ctx,[85,315+row*9],[285+width,81+row*9],'#162531',2)
        line(ctx,[1115,315+row*9],[915-width,81+row*9],'#162531',2)
      }
      const mark=(fraction,offset)=>[119+962*fraction,165-Math.min(115,560*fraction)+offset]
      for(let index=0;index<=70;index++){
        const ratio=index/70,active=ratio<=sim.rev*car.rpm/7000
        line(ctx,mark(ratio,0),mark(ratio,40),active?index>=62?red:accent:'#424952',10)
        if(index%10===0)label(ctx,index/10,...mark(ratio,68),32,index>60?red:light,800,true)
      }
      label(ctx,'URUS',223,301,53,accent,800,true)
      label(ctx,speed,509,248,154,light,800,true)
      label(ctx,'km/h',524,351,34,subtle)
      label(ctx,gear,756,248,144,upshiftLight(sim,0.94)?red:accent,800,true)
      label(ctx,clock(sim),987,226,54,lapValid(sim)?light:red)
      warnings(ctx,sim,993,307,31)
    }else{
      for(const side of [-1,1]){
        const east=600+side*369,fraction=side<0?speed/320:sim.rev*car.rpm/8000
        const end=Math.PI*(0.77+1.46*Math.min(1,fraction))
        ring(ctx,east,217,178,Math.PI*0.77,Math.PI*2.23,'#263139',6)
        ring(ctx,east,217,178,Math.PI*0.77,end,side>0&&sim.rev>0.94?red:accent,6)
        for(let index=0;index<=40;index++){
          const angle=Math.PI*(0.77+index*1.46/40)
          const point=radius=>[east+Math.cos(angle)*radius,217+Math.sin(angle)*radius]
          const tint=side>0&&index>=34?red:subtle
          line(ctx,point(167),point(index%5?162:151),tint,index%5?2:4)
          if(index%5===0)label(ctx,index/5*(side<0?40:1),...point(127),25,tint,400)
        }
        label(ctx,side<0?speed:Math.round(sim.rev*car.rpm),east,218,side<0?79:59,light,500)
        label(ctx,side<0?'km/h':'rpm',east,286,29,subtle)
      }
      label(ctx,'S V',600,74,46,accent,700,true)
      label(ctx,gear,600,184,128,light,500)
      label(ctx,clock(sim),600,287,56,lapValid(sim)?light:red,500)
      warnings(ctx,sim,600,362,31)
    }
    glint(ctx,1200,440)
  })
}

function tireMonitor(){
  return digitalSurface(840,270,0.15,(ctx,sim)=>{
    ctx.fillStyle='#040a10';ctx.fillRect(0,0,840,270)
    label(ctx,'PRESSURE   bar',190,44,36,'#ffce4f',800,true)
    label(ctx,'TYRES   °C',596,44,38,'#ffce4f',800,true)
    line(ctx,[381,20],[381,250],'#39454e',3)
    for(const [index,wheel] of sim.wheels.entries()){
      const east=index%2?657:439,down=index<2?119:211
      const tint=wheel.temperature>115?red:wheel.temperature<50?'#86caff':'#68edbc'
      tyrePressure(ctx,sim,wheel,index%2?282:102,down,54)
      label(ctx,['FL','FR','RL','RR'][index],east,down,39,subtle)
      label(ctx,Math.round(wheel.temperature),east+98,down,56,tint,600)
    }
    glint(ctx,840,270)
  })
}

function performancePanel(car){
  const accent=({23:'#6ef3c3',24:'#28edce',25:'#ffa91b',26:'#bbf088',27:'#7baff9',28:'#ffdb47',30:'#fab97b',35:'#f1ce4f',44:'#52bcff',45:'#fd526b',46:'#fed28b',52:'#f9ce2a'})[car.id]||'#cce1fc'
  return digitalSurface(1440,416,0.032,(ctx,sim,speed)=>{
    ctx.fillStyle='#070d17';ctx.fillRect(0,0,1440,416)
    const angle=Math.PI*(0.76+1.48*sim.rev)
    const sweep=ctx.createLinearGradient(530,0,905,0)
    sweep.addColorStop(0,'#406482');sweep.addColorStop(0.59,accent);sweep.addColorStop(1,'#ff6546')
    for(const side of [-1,1]){
      const across=720+side*213
      for(let row=0;row<7;row++){
        const base=118+row*32
        line(ctx,[across,base],[across+side*484,base+row*8-35],'#1c2b3a',2)
      }
    }
    const maximum=Math.ceil(car.rpm/1000)
    circle(ctx,720,208,201,'#101821');ring(ctx,720,208,187,Math.PI*0.76,Math.PI*2.24,'#344253',25)
    ring(ctx,720,208,187,Math.PI*0.76,angle,sweep,25)
    for(let tick=0;tick<=maximum*5;tick++){
      const ratio=tick*200/car.rpm,radians=Math.PI*(0.76+1.48*ratio)
      if(ratio>1.004)break
      const position=length=>[720+Math.cos(radians)*length,208+Math.sin(radians)*length]
      line(ctx,position(175),position(tick%5?165:153),light,tick%5?2:4)
      if(tick%5===0)label(ctx,tick/5,...position(137),23,light,700,true)
    }
    label(ctx,indicatedGear(sim),720,131,73,upshiftLight(sim,0.945)?red:accent,800,true)
    label(ctx,speed,720,226,117,light,800,true);label(ctx,'km/h',720,299,30,subtle)
    label(ctx,`${Math.round(sim.rev*car.rpm)} rpm`,720,366,35,light,700)
    label(ctx,car.name.toUpperCase(),315,127,33,accent,700,true)
    label(ctx,clock(sim),329,219,72,lapValid(sim)?light:red,700)
    label(ctx,lapLabel(sim),328,299,32,subtle)
    label(ctx,'G-FORCE',1108,129,33,accent,700,true)
    label(ctx,(Math.hypot(sim.lateral,sim.accel)/9.81).toFixed(2)+' g',1108,220,67)
    warnings(ctx,sim,1108,303,31)
    glint(ctx,1440,416)
  })
}

function spoilerIndicator(ctx,travel){
  const tint=travel>=0.995?'#9ce6fb':'#ffd071'
  ctx.save();ctx.translate(1055,210)
  label(ctx,'SPOILER',0,-64,29,subtle,700)
  ctx.strokeStyle=light;ctx.lineWidth=5;ctx.lineCap='round';ctx.beginPath()
  ctx.moveTo(-81,-16);ctx.quadraticCurveTo(-40,-12,-17,9)
  ctx.bezierCurveTo(2,17,27,20,62,20);ctx.lineTo(68,35);ctx.lineTo(-12,35);ctx.stroke()
  const raise=33*travel
  for(const east of [16,47])line(ctx,[east,18],[east-5*travel,11-raise-(east-16)*0.17*travel],subtle,4)
  ctx.save();ctx.translate(29-5*travel,9-raise);ctx.rotate(-0.172*travel)
  line(ctx,[-33,0],[35,0],tint,9);ctx.restore()
  label(ctx,Math.round(100*travel)+'%',0,72,32,tint,700)
  ctx.restore()
}

const flatSixRefresh=0.032

function aeroConsole(){
  let route
  return digitalSurface(1024,530,flatSixRefresh,(ctx,sim,speed)=>{
    const braking=sim.airbrake>0.1,wing=drsStatus(sim)
    const tint=braking?red:wing==='DRS OPEN'?'#62ffaa':wing?'#ffdf74':light
    ctx.fillStyle='#070909';ctx.fillRect(0,0,1024,530)
    ctx.fillStyle='#202225';ctx.fillRect(0,0,1024,72)
    label(ctx,'GT3 RS',116,37,42,light,700,true)
    label(ctx,lapLabel(sim),540,37,33,subtle)
    label(ctx,clock(sim),851,37,46,lapValid(sim)?light:red,700)
    line(ctx,[508,109],[508,484],'#394044',2)
    route??=routeDisplay(sim.path,254,245,398,245)
    route(ctx,sim.index,'#ffdc34')
    warnings(ctx,sim,254,450,43)
    label(ctx,braking?'AIR BRAKE':wing||'DOWNFORCE',766,126,46,tint,700)
    ctx.save();ctx.translate(767,261)
    ctx.lineWidth=6;ctx.strokeStyle='#a9b1b9';ctx.beginPath()
    ctx.moveTo(-183,22);ctx.bezierCurveTo(-95,-7,-27,-3,51,10);ctx.quadraticCurveTo(-61,15,-183,22);ctx.stroke()
    ctx.translate(92,-20);ctx.rotate(wingAngle(sim))
    ctx.fillStyle=tint;ctx.beginPath();ctx.moveTo(-68,4);ctx.quadraticCurveTo(-32,-22,101,-5);ctx.quadraticCurveTo(4,9,-68,4);ctx.fill();ctx.restore()
    circle(ctx,859,241,7,'#62676c')
    label(ctx,Math.round((sim.downforce||0)/9.81)+' kgf',766,369,74,light,700)
    label(ctx,speed+' km/h',766,452,42,subtle)
    glint(ctx,1024,530)
  })
}

function flatSixCluster(car){
  const touring=car.id===60,rs=car.id===33
  const plate=document.createElement('canvas');plate.width=1440;plate.height=416
  const face=plate.getContext('2d')
  face.fillStyle='#030407';face.fillRect(0,0,1440,416)
  for(const side of [-1,1]){
    const across=720+side*335
    const gradient=face.createLinearGradient(across,45,across,366)
    gradient.addColorStop(0,'#101621');gradient.addColorStop(1,'#060c15')
    face.fillStyle=gradient;face.fillRect(side<0?12:935,39,493,343)
    ring(face,across,209,118,0,tau,'#526271',2)
  }
  for(const [size,color] of [[204,'#393c42'],[197,'#17191e'],[188,'#2d3035'],[179,'#0d1015'],[154,'#212328'],[114,'#030407']])circle(face,720,208,size,color)
  for(let radius=117;radius<152;radius+=3)ring(face,720,208,radius,0,tau,'#38383a',0.8)
  ring(face,720,208,165,Math.PI*2,Math.PI*2.13,'#b5162b',10)
  for(let step=0;step<=100;step++){
    const angle=Math.PI*(0.875+step*0.0125),major=step%10===0
    const position=radius=>[720+Math.cos(angle)*radius,208+Math.sin(angle)*radius]
    line(face,position(174),position(major?152:165),step>=90?'#ff273b':major?light:touring?'#bcc3cd':'#dbb342',major?6:2)
    if(major)label(face,step/10,...position(133),32,light,700)
  }
  label(face,rs?'GT3 RS':'GT3',720,163,28,'#bbc1ca',700,true)
  label(face,'1/min × 1000',720,371,16,light,500)
  label(face,'LAP',385,145,33,subtle)
  if(!rs){
    for(const east of [134,1306])ring(face,east,209,104,0,tau,'#57626f',2)
    label(face,'PDK',134,155,31,subtle)
    label(face,'TYRE °C',1306,155,28,subtle)
  }
  let route
  return digitalSurface(1440,416,flatSixRefresh,(ctx,sim,speed)=>{
    ctx.drawImage(plate,0,0)
    label(ctx,clock(sim),385,217,53,lapValid(sim)?light:red,600)
    label(ctx,practiceStart(sim)?'OUT':sim.lap,385,277,37,light,700)
    const braking=rs&&sim.airbrake>0.1,wing=rs?drsStatus(sim):'',open=wing==='DRS OPEN'||wing==='CLOSING'
    const focused=sim.settings.race===true
    if(focused){
      ctx.fillStyle='#04070b'
      ctx.fillRect(12,39,251,343);ctx.fillRect(1177,39,251,343)
    }else if(!rs){
      label(ctx,indicatedGear(sim,'D'+sim.gear),134,231,70,light,700)
      for(const wheel of sim.wheels){
        const temperature=Math.round(wheel.temperature)
        label(ctx,temperature,1306+wheel.side*43,wheel.front?207:252,35,temperature>120?red:temperature<54?'#94cafa':light,700)
      }
    }
    const travel=touring?touringSpoiler(sim.speed):0
    if(travel>0.005)spoilerIndicator(ctx,travel)
    else if(braking||open){
      label(ctx,braking?'AIR BRAKE':wing,1055,147,25,braking?red:wing==='CLOSING'?'#ffdf74':'#62ffaa')
      ctx.save();ctx.translate(1055,217);ctx.rotate(wingAngle(sim))
      ctx.fillStyle=braking?red:wing==='CLOSING'?'#ffdf74':'#62ffaa';ctx.beginPath();ctx.moveTo(-70,0);ctx.quadraticCurveTo(-20,-23,70,0);ctx.quadraticCurveTo(4,6,-70,0);ctx.fill();ctx.restore()
      label(ctx,Math.round((sim.downforce||0)/9.81)+' kgf',1055,283,30,light)
    }else{
      label(ctx,wing||'TRACK',1055,147,wing?25:30,wing?'#ffdf74':subtle)
      if(focused){
        label(ctx,indicatedGear(sim),1055,229,105,upshiftLight(sim,0.965)?red:light,700)
        label(ctx,'PDK',1055,292,27,subtle)
      }else{
        route??=routeDisplay(sim.path,1055,230,150,97);route(ctx,sim.index,'#fcec56')
      }
    }
    ctx.fillStyle='#0a111f';ctx.fillRect(631,248,178,66)
    label(ctx,speed,695,273,56,light,700);label(ctx,'km/h',695,308,20,subtle)
    label(ctx,indicatedGear(sim),776,278,47,light,700)
    warnings(ctx,sim,386,315,25,true)
    glint(ctx,1440,416)
  })
}

function stopwatch(){
  return digitalSurface(320,320,0.066,(ctx,sim)=>{
    circle(ctx,160,160,160,'#0a0c10')
    for(let index=0;index<60;index++){
      const angle=Math.PI*(index/30-.5),mark=radius=>[160+radius*Math.cos(angle),160+radius*Math.sin(angle)]
      line(ctx,mark(147),mark(index%5?136:121),light,index%5?1.8:5)
      if(index%5===0)label(ctx,index||60,...mark(103),23)
    }
    ctx.fillStyle='#13181f';ctx.fillRect(93,194,134,35)
    label(ctx,clock(sim),160,212,29,lapValid(sim)?light:red)
  })
}

export function instrumentPanel(car,mode){
  if(car.id===51)return ioniqPanel(car,mode)
  if(car.id===48)return taycanPanel(car,mode)
  if(car.id===32||car.id===50)return electricHyperPanel(car,mode)
  if(car.id===58||car.id===59)return mode==='console'?hyperConsole(car):car.id===58?fitPanel(car):{...dualDials(car),bezel:'dual'}
  if(car.id===36)return mode==='console'?nismoConsole():f1Panel(car)
  if(car.id===35)return revueltoPanel(car,mode)
  if(car.id===44)return mView(car,mode)
  if(car.id===45)return avantPanel(car,mode)
  if(car.id===57)return mode==='projection'?electricHud(true):cooperPanel(car)
  if([37,56].includes(car.id))return mode==='console'?hyperConsole(car):sportDials(car)
  if(car.id===46||car.id===55)return mode==='projection'?electricHud():mode==='console'?hyperConsole(car):sportsManualPanel(car)
  if(car.id===3)return mp44Display(car)
  if(car.type==='C'||[5,11].includes(car.id))return mode==='aux'&&car.id===11?segmentedDisplay():mechanicalPanel(car)
  if([1,2,4].includes(car.id)&&!mode)return grandPrixPanel(car)
  if(car.id===30)return mode==='console'?hyperConsole(car):huayraPanel(car)
  if(car.type==='U'){
    if(mode==='console')return hyperConsole(car)
    if(mode==='tires')return tireMonitor()
    if(car.id!==53)return suvPanel(car)
  }
  if(car.id===26)return mode==='console'?hyperConsole(car):mode==='stopwatch'?mechanicalGmeter():jeskoPanel(car)
  if([23,24,25].includes(car.id))return mode==='console'?hyperConsole(car):hyperCluster(car,mode==='slim')
  if(car.id===31&&!mode)return f1Panel(car)
  if(car.id===39)return mode==='console'?hyperConsole(car):mx5Panel(car)
  if(car.id===38&&!mode)return {...nsxrPanel(car),bezel:'dual'}
  if(car.id===49&&!mode)return plaidPanel()
  if(car.id===29&&!mode)return spyderPanel(car)
  if([33,60,61].includes(car.id)){
    if(mode==='console')return car.id===33?aeroConsole():hyperConsole(car)
    return mode==='stopwatch'?stopwatch():flatSixCluster(car)
  }
  if(!car.cyl)return mode==='projection'?electricHud():mode==='console'?electricConsole(car):electricPanel(car)
  if(car.type==='R')return mode==='console'?rallyNotes():car.id===40?racePanel(car):rallyGauges(car)
  if(!mode&&car.type==='G')return gtDisplay(car)
  if(car.type==='P'&&car.id!==11)return mode==='console'?endurancePower(car):racePanel(car)
  if(mode==='console'||car.type==='F')return telemetry(car,mode==='console')
  if(car.id===27)return {...chironPanel(car),bezel:'single'}
  if(car.id===28||car.id===34)return italiaPanel(car)
  if('HDXU'.includes(car.type)&&![29,31,53,59].includes(car.id))return {...performancePanel(car),bezel:'single'}
  if(![29,33,53].includes(car.id))return {...dualDials(car),bezel:'dual'}
  const face=backdrop(car),map=texture(face.width,face.height,ctx=>ctx.drawImage(face,0,0))
  map.generateMipmaps=false;map.minFilter=T.LinearFilter
  const ctx=map.image.getContext('2d')
  let mapPoint
  const refresh=panelRefresh(0.032)
  function update(sim){
    if(!refresh(sim))return
    if(!mapPoint)mapPoint=routeOutline(face.getContext('2d'),sim.path)
    ctx.drawImage(face,0,0)
    const speed=Math.round(Math.abs(sim.speed)*3.6),rpm=sim.rev*car.rpm
    const scale=car.cyl?(Math.ceil(car.rpm/1000)+1)*1000:1
    const fraction=car.cyl?rpm/scale:sim.throttle||0
    needle(ctx,419,208,Math.PI*(0.75+1.5*Math.min(1,speed/400)),136,red)
    needle(ctx,720,208,Math.PI*(0.735+1.53*fraction),175,'#ff302d')
    const gear=indicatedGear(sim,car.cyl?sim.gear:'D')
    ctx.fillStyle='#080d13';ctx.fillRect(620,248,200,114)
    ctx.fillStyle=upshiftLight(sim,0.94)?'#d01716':'#29323e';ctx.fillRect(627,263,55,65)
    label(ctx,gear,653,296,49,light,700,true)
    label(ctx,speed,750,293,73,light,700,true);label(ctx,'km/h',750,345,23,subtle)
    label(ctx,practiceStart(sim)?'OUT':sim.lap,460,305,32)
    const lateral=sim.lateral/9.81,axial=sim.accel/9.81,load=Math.hypot(lateral,axial)
    const gain=load>2?56/load:28
    circle(ctx,153+lateral*gain,210+axial*gain,8,'#5afae1')
    label(ctx,load.toFixed(2)+' g',153,292,24)
    circle(ctx,...mapPoint(sim.path.get(sim.index)),8,red)
    label(ctx,clock(sim),1021,316,36,lapValid(sim)?light:red)
    label(ctx,driveLabel(sim),1232,185,18,subtle);label(ctx,brakeLabel(sim),1232,231,18,subtle)
    ctx.fillStyle='#62e6b0';ctx.fillRect(1264,176,94*(sim.throttle||0),18)
    ctx.fillStyle=red;ctx.fillRect(1264,222,94*(sim.brake||0),18)
    label(ctx,sim.settings.wet?'WET':'DRY',1287,282,24,subtle)
    warnings(ctx,sim,720,127,24,true)
    glint(ctx,1440,416)
    map.needsUpdate=true
  }
  return {map,update}
}
