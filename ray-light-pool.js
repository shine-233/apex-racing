import {Vector3} from 'three'

const sources=new WeakMap()
const candidate=child=>child.isPointLight||child.isSpotLight
function changeSource({target,child}){
  if(candidate(child))sources.delete(target)
}

// Both tracers share membership, never a snapshot of a lamp's pose or
// intensity. Pooled fixtures can move while their Object3D stays unchanged.
export function driveLightSources(scene){
  if(!scene.isScene||!scene.addEventListener)return scene.children
  let lights=sources.get(scene)
  if(!lights){
    lights=scene.children.filter(candidate)
    sources.set(scene,lights)
    scene.addEventListener('childadded',changeSource)
    scene.addEventListener('childremoved',changeSource)
  }
  return lights
}

const position=new Vector3(),axis=new Vector3()
// Photography uses the actual spot and point lights, including the rival
// stop lamps. No additional simulated rear emissive panels are needed.
export function photoLights(scene,center,camera){
  const emitters=[]
  for(const lamp of driveLightSources(scene)){
    if(!candidate(lamp)||!lamp.visible||!(lamp.intensity>0)||!(lamp.distance>0)||
      !lamp.name?.startsWith('race-')||!camera.layers.test(lamp.layers))continue
    lamp.getWorldPosition(position)
    if(position.distanceToSquared(center)>(lamp.distance+13)**2)continue
    let outer=-2,inner=-2
    if(lamp.isSpotLight){
      lamp.target.getWorldPosition(axis).sub(position).normalize()
      if(!axis.lengthSq())continue
      outer=Math.cos(lamp.angle);inner=Math.cos(lamp.angle*(1-lamp.penumbra))
    }else axis.set(0,0,0)
    position.sub(center)
    const gain=lamp.intensity/Math.PI
    emitters.push({id:lamp.id,fixture:lamp.userData.practicalFixture,
      x:position.x,y:position.y,z:position.z,dx:axis.x,dy:axis.y,dz:axis.z,outer,inner,
      r:lamp.color.r*gain,g:lamp.color.g*gain,b:lamp.color.b*gain,
      range2:lamp.distance*lamp.distance,decay:lamp.decay})
  }
  return emitters
}

export function samePhotoLights(before,after){
  if(!before||before.length!==after.length)return false
  for(let i=0;i<before.length;i++){
    const a=before[i],b=after[i]
    for(const key in a)if(a[key]!==b[key])return false
  }
  return true
}
