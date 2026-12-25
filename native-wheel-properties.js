// cacheSunShadow compares live depth inputs by reference and value. Only
// expose the inputs used for vertex displacement, excluding wetness and heat.
const profiles=new WeakMap()

function depthInputs(wheel){
  const {kind,state}=wheel
  if(kind==='alloy')return {rimDamage:wheel.damage,strikeAxis:wheel.axis}
  if(kind==='distant')return {
    patchGround:{value:wheel.ground},patchShape:{value:wheel.patch},patchShift:{value:wheel.shift},
    rimDamage:state.rimDamage,strikeAxis:state.strikeAxis
  }
  const common={
    roadNormal:state.roadNormal,tyreLoad:state.deformation,footprint:state.footprint,
    treadShear:state.shear,tyreShift:{get value(){return state.deflection.value.x}}
  }
  if(kind==='wall')return {...common,rimDamage:wheel.damage}
  const contact={...common,tyreProfile:state.profile,tyreSeat:state.seat,rimDamage:state.beadDamage,wallFlex:state.wallFlex}
  if(kind==='bead')return contact
  return {...contact,lockWear:state.lockWear,rainChannels:state.drainage,
    innerWear:{get value(){return state.shoulders.value.x}},outerWear:{get value(){return state.shoulders.value.y}}}
}

export function nativeWheelProperties(object){
  const wheel=object.nativeWheelDepth
  if(!wheel)return {uniforms:object.uniforms}
  let profile=profiles.get(wheel)
  if(!profile){
    const uniforms=depthInputs(wheel)
    profile={uniforms,uniformsList:Object.keys(uniforms).map(id=>({id}))}
    profiles.set(wheel,profile)
  }
  return profile
}
