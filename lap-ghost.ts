// A compact, time-indexed recording. Unlike distance telemetry it preserves
// stops and changes of direction. No object on this path participates in Drive.
interface PoseSource {
  time:number, x:number, y:number, z:number, yaw:number, progress:number,
  pitch:number, roll:number, heave:number, steer:number, spin:number,
  speed:number, brake:number, trim:number, airbrake:number,
  last:number, started:boolean, finished:boolean, lap:number, valid:boolean, resetSerial:number,
  road:{yaw:number,grade:number,bank:number}
}
interface Reference {number:number,standing:boolean,seconds:number}
interface Tape {data:Float32Array,count:number,reference?:Reference}
export interface LapPose {
  x:number,y:number,z:number,yaw:number,distance:number,pitch:number,roll:number,heave:number,
  steer:number,spin:number,speed:number,brake:number,trim:number,airbrake:number,
  road:{yaw:number,grade:number,bank:number}
}
const stride=18, perSecond=30, durationLimit=20*60, capacity=perSecond*durationLimit+2
const gapLimit=.12, valueLimit=1e9
const tape=():Tape=>({data:new Float32Array(stride*perSecond*60),count:0})
const slot=(ref:Reference)=>ref.standing?0:1
const shortest=(a:number,b:number,t:number)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t
export const maxReplayBytes=16*1024*1024

function validFrame(data:Float32Array,k:number,length:number){
  const time=data[k],distance=data[k+5]
  if(k ? time<=data[k-stride] || time-data[k-stride]>gapLimit : time!==0)return false
  if(distance< -length||distance>length+10)return false
  for(let i=k;i<k+stride;i++)if(!Number.isFinite(data[i])||Math.abs(data[i])>valueLimit)return false
  return true
}

function validReference(ref:Reference){
  return typeof ref.standing==='boolean'&&Number.isSafeInteger(ref.number)&&ref.number>=1&&
    typeof ref.seconds==='number'&&ref.seconds>0&&ref.seconds<=durationLimit
}

function closedTape(data:Float32Array,count:number,seconds:number,length:number){
  const end=(count-1)*stride
  return count>=2&&Math.abs(data[end]-seconds)<=.002&&Math.abs(data[end+5]-length)<=.01
}

export function ghostEngineRules(cylinders:number,settings:Record<string,unknown>){
  return cylinders>0?Number(settings.fuelSimulation===true)+2*Number(settings.engineThermalSimulation===true):0
}

export function ghostContext(base:unknown[],engineRules:number){
  return JSON.stringify(engineRules?[...base,engineRules]:base)
}

export function createGhostRecorder(length:number) {
  let current=tape(),lap=1,lastTime=-1,serial:number|undefined,interrupted=false
  const best:(Tape|undefined)[]=[]
  let imported:Tape|undefined
  const pose:LapPose={x:0,y:0,z:0,yaw:0,distance:0,pitch:0,roll:0,heave:0,steer:0,spin:0,speed:0,brake:0,trim:0,airbrake:0,road:{yaw:0,grade:0,bank:0}}
  function append(sim:PoseSource,time:number,distance:number) {
    if(interrupted || current.count>=capacity || !Number.isFinite(time) || time<0 || time>durationLimit){
      interrupted=true
      return
    }
    let data=current.data
    if(current.count*stride>=data.length){
      current.data=new Float32Array(Math.min(capacity*stride,data.length*2))
      current.data.set(data)
      data=current.data
    }
    const k=current.count*stride
    data[k]=time;data[k+1]=sim.x;data[k+2]=sim.y;data[k+3]=sim.z;data[k+4]=sim.yaw;data[k+5]=distance
    data[k+6]=sim.pitch;data[k+7]=sim.roll;data[k+8]=sim.heave;data[k+9]=sim.steer;data[k+10]=sim.spin
    data[k+11]=sim.speed;data[k+12]=sim.brake;data[k+13]=sim.trim;data[k+14]=sim.airbrake
    data[k+15]=sim.road.yaw;data[k+16]=sim.road.grade;data[k+17]=sim.road.bank
    if(!validFrame(data,k,length)){interrupted=true;return}
    current.count++
    lastTime=time
  }
  function observe(sim:PoseSource){
    if(!sim.started||sim.finished||interrupted)return
    if(serial===undefined)serial=sim.resetSerial
    if(!sim.valid||serial!==sim.resetSerial||lap!==sim.lap||!Number.isFinite(sim.time)||
      sim.time<0||sim.time>durationLimit||sim.time<lastTime-1e-6){interrupted=true;return}
    if(sim.time-lastTime>=1/perSecond-1e-7)append(sim,current.count?sim.time:0,sim.progress-(lap-1)*length)
  }
  function finish(sim:PoseSource,improved?:Reference){
    if(improved && validReference(improved) && improved.number===lap && !interrupted && current.count && serial===sim.resetSerial && sim.last>lastTime){
      // A crossing interpolated a few microseconds after a sample can have
      // the same Float32 timestamp. Keep the finish pose at that instant.
      if(current.count>1&&Math.fround(sim.last)===current.data[(current.count-1)*stride])current.count--
      append(sim,sim.last,length)
      if(!interrupted&&closedTape(current.data,current.count,improved.seconds,length)){
        current.reference=improved
        const old=best[slot(improved)]
        best[slot(improved)]=current
        current=old??tape()
      }
    }
    current.count=0;current.reference=undefined
    lastTime=-1;interrupted=false;serial=sim.resetSerial;lap=sim.lap
    if(!sim.finished)append(sim,0,0)
  }
  function exportTape(reference:Reference|undefined,context:string) {
    if(!reference)return
    const record=best[slot(reference)]
    if(!record||record.reference!==reference||record.count<2)return
    const result=JSON.stringify({version:1,context,standing:reference.standing,number:reference.number,
      seconds:reference.seconds,frames:Array.from(record.data.subarray(0,record.count*stride))})
    return result.length<=maxReplayBytes?result:undefined
  }
  function importTape(source:string,context:string) {
    if(!source||source.length>maxReplayBytes)return
    try {
      const packet=JSON.parse(source)
      if(packet?.version!==1||packet.context!==context||!validReference(packet)||!Array.isArray(packet.frames))return
      const frames=packet.frames as unknown[],count=frames.length/stride
      if(!Number.isInteger(count)||count<2||count>capacity)return
      const data=new Float32Array(frames.length)
      for(let i=0;i<frames.length;i++){
        const value=frames[i]
        if(typeof value!=='number'||!Number.isFinite(value)||Math.abs(value)>valueLimit)return
        data[i]=value
        if(i%stride===5&&(value< -length||value>length+10))return
        if(i%stride===stride-1&&!validFrame(data,i-stride+1,length))return
      }
      if(!closedTape(data,count,packet.seconds,length))return
      const reference={standing:packet.standing,number:packet.number,seconds:packet.seconds}
      imported={data,count,reference}
      return reference
    } catch {return}
  }
  function sample(reference:Reference|undefined,time:number,useImported=false) {
    if(!reference||!Number.isFinite(time)||time<0||time>reference.seconds)return
    const record=useImported?imported:best[slot(reference)]
    if(!record||record.reference!==reference||record.count<2)return
    const data=record.data
    let a=0,b=record.count-1
    while(b-a>1){
      const mid=(a+b)>>>1
      if(data[mid*stride]<=time)a=mid
      else b=mid
    }
    a*=stride;b*=stride
    const dt=data[b]-data[a]
    if(dt<=0||dt>gapLimit)return
    const t=Math.max(0,Math.min(1,(time-data[a])/dt))
    const at=(index:number)=>data[a+index]+(data[b+index]-data[a+index])*t
    pose.x=at(1);pose.y=at(2);pose.z=at(3);pose.yaw=shortest(data[a+4],data[b+4],t);pose.distance=at(5)
    pose.pitch=at(6);pose.roll=at(7);pose.heave=at(8);pose.steer=at(9);pose.spin=at(10)
    pose.speed=at(11);pose.brake=at(12);pose.trim=at(13);pose.airbrake=at(14)
    pose.road.yaw=shortest(data[a+15],data[b+15],t);pose.road.grade=at(16);pose.road.bank=at(17)
    return pose
  }
  return {observe,finish,sample,exportTape,importTape}
}
