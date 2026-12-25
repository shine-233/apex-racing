import {MathUtils,PointLight,SpotLight,Vector3} from 'three'
import {pitBounds,pitSide} from './surface.js'

const {clamp,smoothstep}=MathUtils
const warm=0xffe1b9,covered=0xfff1d1
const tunnelStart=1578,tunnelStep=6,tunnelEnd=tunnelStart+39*tunnelStep
export const lapOffset=(station,anchor,length)=>{
  const delta=station-anchor
  return delta-Math.round(delta/length)*length
}

// The Monaco luminaires use the same six-metre cadence, height and sides in
// landmarks.js. Up to two neighboring positions blend into the local pool.
export function circuitPracticalLights(scene,path,settings){
  const {track}=path,garage=pitBounds[track.id],hasTunnel=track.id==='MC'
  const slotCount=hasTunnel&&settings.quality>=2?2:1,lights=[]
  // At most two stations are resident. Their mount points are fixed in
  // the road frame. Only intensity changes between successive fixtures.
  const stations=[NaN,NaN],tunnel=[false,false]
  function relocate(pair,meter,inside){
    if(stations[pair]===meter&&tunnel[pair]===inside)return false
    stations[pair]=meter;tunnel[pair]=inside
    return true
  }
  if(garage&&settings.quality>=2||hasTunnel)for(let i=0;i<slotCount*2;i++){
    const light=new PointLight(warm,0,17,2)
    light.name='race-fixed-practical-'+i
    lights.push(light);scene.add(light)
  }
  function altitude(station){
    const offset=station/path.step,base=Math.floor(offset)
    return MathUtils.lerp(path.get(base).y,path.get(base+1).y,offset-base)
  }
  function move(light,station,lateral,above,color,range,ceiling){
    // The light object is pooled. Temporal lighting needs the physical fixture.
    light.userData.practicalFixture=(ceiling===undefined?'garage:':'tunnel:')+station
    const offset=station/path.step,base=Math.floor(offset),phase=offset-base
    const a=path.get(base),b=path.get(base+1),lerp=MathUtils.lerp
    const rx=lerp(a.rx,b.rx,phase),rz=lerp(a.rz,b.rz,phase),bank=lerp(a.bank??0,b.bank??0,phase)
    const height=ceiling??(lerp(a.y,b.y,phase)-lateral*bank)
    light.position.set(lerp(a.x,b.x,phase)+lateral*rx,height+above,
      lerp(a.z,b.z,phase)+lateral*rz)
    light.distance=range;light.color.setHex(color)
  }
  function update(sim){
    if(!lights.length)return
    const progress=sim.progress??0
    const tunnelStation=hasTunnel?tunnelStart+lapOffset(progress,tunnelStart,track.length):0
    const enclosure=hasTunnel?smoothstep(Math.min(tunnelStation-tunnelStart,tunnelEnd-tunnelStation),-6,8):0
    const strength=sim.night||sim.lowLight||settings.night||settings.lowLight?1.65:settings.wet?1.2:1
    if(enclosure>0){
      const adjust=clamp((tunnelStation-tunnelStart)/tunnelStep,0,(tunnelEnd-tunnelStart)/tunnelStep)
      const first=Math.floor(adjust),phase=adjust-first
      for(let j=0;j<2;j++){
        const slot=first+j,part=j?phase:1-phase
        const meter=Math.min(tunnelEnd,tunnelStart+tunnelStep*slot)
        const fade=smoothstep(part,0,1)*enclosure
        const pair=slot&1,index=pair*slotCount
        lights[index].intensity=(slotCount===1?34:21)*fade*strength
        if(slotCount>1)lights[index+1].intensity=lights[index].intensity
        if(!fade||!relocate(pair,meter,true))continue
        // The ceiling spans a straight chord between consecutive section
        // boundaries and stays level across a banked road.
        const deck=(altitude(meter-3)+altitude(meter+3))*.5
        if(slotCount===1)move(lights[index],meter,0,6.92,covered,15,deck)
        else{
          move(lights[index],meter,-4.71,6.92,covered,15,deck)
          move(lights[index+1],meter,4.71,6.92,covered,15,deck)
        }
      }
      return
    }
    if(garage){
      const station=lapOffset(progress,0,track.length)
      const spacing=12,side=pitSide(track.id),first=Math.floor(station/spacing)
      for(let j=0;j<2;j++){
        const slot=first+j,meter=slot*spacing,pair=slot&1,index=pair*slotCount
        const active=meter>=-garage[0]&&meter<=garage[1]
        const part=active?1-smoothstep(Math.abs(station-meter),0,spacing):0
        lights[index].intensity=part*strength*29
        if(slotCount>1)lights[index+1].intensity=part*strength*13
        if(!part||!relocate(pair,meter,false))continue
        const width=path.get(Math.round(meter/path.step)).width??track.width
        move(lights[index],meter,(width+5.15)*side,4.6,warm,17)
        if(slotCount>1)move(lights[index+1],meter,(width+9.2)*side,4.25,warm,14)
      }
    }else for(const light of lights)light.intensity=0
  }
  return {update,dispose(){for(const light of lights){scene.remove(light);light.dispose()}}}
}

// Stable slots prevent both transient shader recompilation and rapid switching
// between adjacent cars. A simulation reset must never cross-fade old poses.
export function rivalLightPool(scene,settings,enabled,power,place,rear=false){
  const count=enabled&&settings.race?(settings.quality>=2?2:1):0
  const slots=[],candidates=[],byRig=new Map(),forward=new Vector3(),toward=new Vector3()
  const reachAtFull=rear?34:46,fadeIn=rear?.1:.16,fadeOut=rear?.13:.12
  let clock,simulation,serial,fleet,frame=0
  for(let i=0;i<count;i++){
    const light=rear?new SpotLight(0xff2933,0,21,.76,.92,2):new SpotLight(0xf5f5ec,0,54,.323,.77,2)
    light.name=(rear?'race-rival-stop-glow-':'race-rival-dipped-')+i
    light.position.set(0,rear?.6:1,0);light.target.position.set(0,rear?.4:0,rear?12:-20)
    slots.push({light,current:null,pending:null,blend:0})
    scene.add(light,light.target)
  }
  const order=(a,b)=>b.score-a.score||a.index-b.index
  function reset(){
    byRig.clear();candidates.length=0
    for(const slot of slots){
      slot.current=null;slot.pending=null;slot.blend=0;slot.light.intensity=0
    }
  }
  function update(sim,vehicles){
    if(!count)return
    const elapsed=sim.clock-clock
    const cut=simulation!==sim||serial!==sim.resetSerial||fleet!==vehicles||elapsed<0||elapsed>.5
    if(cut)reset()
    const dt=cut||!Number.isFinite(elapsed)?1/60:clamp(elapsed,0,.25)
    simulation=sim;serial=sim.resetSerial;fleet=vehicles;clock=sim.clock;frame++
    candidates.length=0
    for(const slot of slots)if(slot.current)slot.current.previous=frame
    const player=vehicles?.[0],origin=player?.root.position,detail=settings.detailScale??1
    const reach=reachAtFull*clamp(detail,.55,1)
    forward.set(0,0,-1)
    if(player?.root.quaternion)forward.applyQuaternion(player.root.quaternion)
    if(origin)for(let i=1;i<vehicles.length;i++){
      const rig=vehicles[i],driver=sim.rivals?.[i-1]
      if(!driver||!rig.root.visible||Math.abs(rig.root.position.y-origin.y)>(rear?6:7))continue
      toward.copy(rig.root.position).sub(origin)
      const distanceSquared=toward.lengthSq()
      if(distanceSquared>=reach*reach)continue
      const strength=power(driver,driver.distance??driver.progress??0,sim,rig)
      if(!(strength>0))continue
      const distance=Math.sqrt(distanceSquared)
      const fade=1-smoothstep(distance,reach*(rear?.56:.54),reach)
      let data=byRig.get(rig)
      if(!data||data.driver!==driver){data={rig,driver};byRig.set(rig,data)}
      data.index=i;data.frame=frame
      data.flux=strength*fade*(rear?1:.3+.45*clamp(detail,0,1))
      // Reserve the scarce local lamps for vehicles in the player's forward
      // view when candidates are otherwise similar. Keep a floor so rear-view
      // mirrors and rapid camera turns can still receive useful emitters.
      const view=distance>.001?smoothstep(forward.dot(toward)/distance,-.4,.65):1
      data.score=fade*(1-distance/reach)*(.34+.66*view)*(data.previous===frame?1.22:1)*(rear?.35+strength:1)
      candidates.push(data)
    }
    candidates.sort(order)
    const limit=Math.min(slots.length,candidates.length)
    for(let i=0;i<limit;i++)candidates[i].selected=frame
    for(const slot of slots){
      const active=slot.current
      // Keep an eligible emitter in its own slot while it fades. An emitter
      // that went dark or became ineligible must stop contributing at once.
      if(active&&active.frame!==frame){slot.current=null;slot.blend=0}
      slot.pending=slot.current?.selected===frame?slot.current:null
      if(slot.pending)slot.pending.assigned=frame
    }
    let cursor=0
    for(const slot of slots){
      if(!slot.pending){
        while(cursor<limit&&candidates[cursor].assigned===frame)cursor++
        if(cursor<limit)slot.pending=candidates[cursor++]
      }
      const flash=rear&&slot.pending?.driver.car?.type==='F'
      if(slot.current!==slot.pending){
        // Preserve the short, unfiltered flash of Formula rain lights.
        slot.blend=flash?0:Math.max(0,slot.blend-dt/fadeOut)
        if(!slot.blend)slot.current=slot.pending
      }
      const active=slot.current
      if(active&&active===slot.pending){
        slot.blend=cut||flash?1:Math.min(1,slot.blend+dt/fadeIn)
      }
      if(!active||!slot.blend){slot.light.intensity=0;continue}
      place(slot.light,active.rig,active.driver,active.flux*slot.blend,0)
    }
  }
  return {update,dispose(){
    reset();fleet=null;simulation=null
    for(const {light} of slots){scene.remove(light,light.target);light.dispose()}
    slots.length=0
  }}
}
