import {filmOffset,filmHeading,shoulderOffset,shoulderWeight,waterRadius} from './weather-cover.js'

// The AI evaluates several lanes at the same station. Only the distance
// component of the four samples can be shared between candidate lanes.
// A hypothetical line follows the route tangent, with the current steering
// angle retained to make a zero-heading preview agree with the live patch.
function preparePatch(result,wheel,heading,wear){
  const length=filmOffset(wheel,waterRadius(wheel)),width=shoulderOffset(wheel)
  const angle=heading+filmHeading(wheel),c=Math.cos(angle),s=Math.sin(angle)
  const advance=length*c,drift=length*s,skew=width*s,lateral=width*c
  result.x=advance+skew;result.y=drift-lateral
  result.u=advance-skew;result.v=drift+lateral
  result.weight=.5+.5*shoulderWeight(wheel,wear)
  return result
}
const live={}
const previews=new WeakMap()
export function wetPatchDepth(path,point,station,side,wheel,heading,wear,baseAt,depthAt,preview,samples){
  // Existing centre probes and airborne tyres without a measured contact
  // length retain their exact single-point values.
  if(!(wheel.contactLength>0&&Number.isFinite(wheel.contactLength))){
    if(samples)samples.single=true
    return depthAt(path,point,station,side,preview?.base)
  }
  let patch=live
  if(preview&&typeof preview==='object'){
    let axles=previews.get(preview)
    if(!axles){axles=[{},{}];previews.set(preview,axles)}
    patch=axles[(wheel.side??wheel.offset)<0?0:1]
    if(patch.wheel!==wheel||patch.station!==station||patch.path!==path||patch.baseAt!==baseAt||patch.trackLength!==path.track.length||
        patch.length!==wheel.contactLength||patch.steer!==wheel.steer||patch.width!==wheel.treadWidth||patch.bias!==wheel.shoulderBias||
        patch.wear!==wear||patch.inner!==wheel.innerWear||patch.outer!==wheel.outerWear||patch.average!==wheel.wear||
        patch.radius!==waterRadius(wheel)||patch.heading!==heading){
      preparePatch(patch,wheel,heading,wear)
      patch.wheel=wheel;patch.station=station;patch.path=path;patch.baseAt=baseAt;patch.trackLength=path.track.length
      patch.length=wheel.contactLength;patch.steer=wheel.steer;patch.width=wheel.treadWidth;patch.bias=wheel.shoulderBias
      patch.wear=wear;patch.inner=wheel.innerWear;patch.outer=wheel.outerWear;patch.average=wheel.wear
      patch.radius=waterRadius(wheel);patch.heading=heading
      const length=path.track.length
      patch.a=baseAt(length,station+patch.x);patch.b=baseAt(length,station-patch.u)
      if(patch.x===patch.u){patch.c=patch.a;patch.d=patch.b}
      else {patch.c=baseAt(length,station+patch.u);patch.d=baseAt(length,station-patch.x)}
    }
  }else preparePatch(live,wheel,heading,wear)
  const a=depthAt(path,point,station+patch.x,side+patch.y,patch.a)
  const b=depthAt(path,point,station-patch.u,side-patch.v,patch.b)
  const c=depthAt(path,point,station+patch.u,side+patch.v,patch.c)
  const d=depthAt(path,point,station-patch.x,side-patch.y,patch.d)
  const left=.5*(a+b),right=.5*(c+d)
  if(samples){
    samples.a=a;samples.b=b;samples.c=c;samples.d=d
    samples.weight=patch.weight;samples.single=false
  }
  return left+(right-left)*patch.weight
}

// Water pressure is nonlinear near onset. A deep shoulder can produce lift
// even while the footprint average remains below the threshold.
function pointLift(depth,width,pressure,wear,speed){
  const onset=Math.min(66,Math.max(21,41.6*Math.sqrt(pressure/(depth*width+.11))))*(1-.32*wear)
  if(speed<=onset||depth<=0)return 0
  const f=Math.min(1,(speed-onset)/24)
  return f*f*(3-2*f)*Math.min(1,depth/2.5)*(.42+.12*wear)
}
export function wetPatchLift(wheel,samples,depth,scale,wear,travel){
  if(!(travel>21*(1-.32*wear)&&scale>0))return 0
  const width=Number.isFinite(wheel.treadWidth)&&wheel.treadWidth>0?Math.min(1.44,Math.max(.75,wheel.treadWidth/.27)):1
  const reference=wheel.sidewallPressureKPa??wheel.startPressureKPa
  const pressure=reference>0&&Number.isFinite(reference)&&wheel.pressureKPa>=0&&Number.isFinite(wheel.pressureKPa)?wheel.pressureKPa/reference:1
  if(samples.single)return pointLift(depth*scale,width,pressure,wear,travel)
  const {a,b,c,d,weight}=samples
  if(a===b&&a===c&&a===d)return pointLift(a*scale,width,pressure,wear,travel)
  const left=.5*(pointLift(a*scale,width,pressure,wear,travel)+pointLift(b*scale,width,pressure,wear,travel))
  const right=.5*(pointLift(c*scale,width,pressure,wear,travel)+pointLift(d*scale,width,pressure,wear,travel))
  return left+(right-left)*weight
}

