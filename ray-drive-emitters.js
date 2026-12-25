import {wetTyreFlash} from './race-rain-lamp.js'
import {MathUtils,Matrix4,Vector3} from 'three'
import {tailLamps} from './reflection-hulls.js'
import {lampPower} from './scrape.js'
import {driveLightSources} from './ray-light-pool.js'
export {driveLightSources}

const {clamp}=MathUtils

export function driveEmitterKey(lamp,owner){
  const fixture=lamp.userData?.practicalFixture
  return fixture===undefined?lamp.name+':'+owner:lamp.name+':'+owner+':'+fixture
}

// Keep invalidation and worker capture on the same range, including the
// player headlights when an emitter pool is repurposed between dispatches.
export function driveEmitterRange(lamp){
  if(!lamp.visible||!(lamp.intensity>.05)||!(lamp.distance>0))return 0
  const name=lamp.name??''
  if(lamp.isSpotLight){
    if(name.startsWith('race-dipped-')||name.startsWith('race-rival-dipped-'))return Math.min(lamp.distance,29)
    if(name.startsWith('race-stop-glow-'))return Math.min(lamp.distance,18)
  }
  if(lamp.isPointLight&&(name.startsWith('race-pit-flood-')||name.startsWith('race-fixed-practical-')))return Math.min(lamp.distance,16)
  return 0
}

// Capture the same emitters that are visible in the race. All positions
// and axes use the player frame, including suspension pitch and road bank.
export function driveEmitters(scene,sim,inverse,rivals,covered){
  const lights=[],pool=driveLightSources(scene)
  if(!pool.length&&!rivals.length)return lights
  const position=new Vector3(),worldPosition=new Vector3(),axis=new Vector3(),bodyToCar=new Matrix4()
  for(const lamp of pool){
    const range=driveEmitterRange(lamp)
    if(!range)continue
    lamp.getWorldPosition(worldPosition)
    position.copy(worldPosition).applyMatrix4(inverse)
    // The diffuse integral traces only local surfaces. No lamp farther
    // away than this can reach one of those surfaces with useful energy.
    if(position.lengthSq()>(range+13)**2)continue
    if(lamp.isSpotLight)lamp.target.getWorldPosition(axis).sub(worldPosition).transformDirection(inverse)
    const strength=lamp.intensity/Math.PI
    let owner='player'
    if(lamp.name.startsWith('race-rival-dipped-')){
      let nearest=Infinity
      for(const rival of rivals){
        const distance=worldPosition.distanceToSquared(rival.model.root.position)
        if(distance<nearest){nearest=distance;owner=rival.id}
      }
    }
    // An actual headlamp or stop lens can sit inside the convex body proxy.
    // Only the player's own beams bypass that proxy, never a track fixture.
    const playerMounted=lamp.isSpotLight&&(lamp.name.startsWith('race-dipped-')||lamp.name.startsWith('race-stop-glow-'))
    lights.push({key:driveEmitterKey(lamp,owner),playerMounted,position:position.toArray(),axis:lamp.isSpotLight?axis.toArray():null,
      inner:lamp.isSpotLight?Math.cos(lamp.angle*(1-lamp.penumbra)):0,outer:lamp.isSpotLight?Math.cos(lamp.angle):0,
      rgb:[lamp.color.r*strength,lamp.color.g*strength,lamp.color.b*strength],range})
  }
  const wet=!!sim.settings?.wet,dark=covered||sim.night||sim.lowLight||sim.settings?.night||sim.settings?.lowLight
  for(const {model,id} of rivals){
    const rival=sim.rivals?.[id-1]
    if(!rival)continue
    const formula=(rival.car??sim.car)?.type==='F'
    const active=formula?wetTyreFlash(rival.wheels,sim.clock):rival.braking
    if(!active)continue
    const {body}=model,{lens,lamps,heights,exposure}=tailLamps(body)
    if(!lens?.visible||!lens.material.visible)continue
    const output=lens.material.color,loss=lens.material.userData.tailLight
    const damage=sim.settings?.damage===false?null:rival.damage
    const left=loss?.x??lampPower(damage,-1),right=loss?.y??lampPower(damage,1)
    bodyToCar.multiplyMatrices(inverse,body.matrixWorld)
    const direction=axis.set(0,0,1).transformDirection(bodyToCar).toArray()
    for(let slot=0;slot<lamps.length;slot++){
      const lamp=lamps[slot]
      if(!(lamp.w>0))continue
      const level=slot===0?left:slot===2?right:(left+right)*.5
      const area=4*lamp.w*heights.getComponent(slot)
      const strength=(dark?32:wet?17:9)*clamp(area,.003,.12)*level*exposure.getComponent(slot)
      if(strength<=.006)continue
      position.set(lamp.x,lamp.y,lamp.z+.035).applyMatrix4(bodyToCar)
      lights.push({key:'race-rival-tail:'+id+':'+slot,position:position.toArray(),axis:direction,inner:.74,outer:.1,
        rgb:[output.r*strength,output.g*strength,output.b*strength],range:7.2})
    }
  }
  return lights
}
