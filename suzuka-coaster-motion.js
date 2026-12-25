// Build a periodic time-of-flight table once in arc length coordinates.
// At the back of the lift the train has a small launch speed. Elsewhere
// convert mean train height into speed, with powered lifts and station
// brakes keeping a continuous circuit. These are visual estimates.
export function coasterMotion(curve,cars,pitch){
  const length=curve.getLength(),steps=384,ds=length/steps
  const elevation=new Float64Array(steps),speed=new Float64Array(steps)
  const travel=new Float64Array(steps+1)
  let peak=-Infinity
  for(let i=0;i<steps;i++){
    const u=(i*ds-(cars-1)*pitch*.5)/length
    elevation[i]=curve.getPointAt(u-Math.floor(u)).y
  }
  // Approximate the centre of mass over all cars, including the one
  // already descending while the rear carriage is still climbing.
  const mean=new Float64Array(steps)
  for(let i=0;i<steps;i++){
    for(let j=0;j<cars;j++){
      const q=i+steps+((cars-1)*.5-j)*pitch/ds,k=Math.floor(q)
      mean[i]+=(elevation[k%steps]*(1-(q-k))+elevation[(k+1)%steps]*(q-k))/cars
    }
    peak=Math.max(peak,mean[i])
  }
  for(let i=0;i<steps;i++){
    const s=i*ds
    const inStation=s<7+(cars-1)*pitch||length-s<=7
    const grade=(mean[(i+1)%steps]-mean[(i+steps-1)%steps])/(2*ds)
    const onLift=s<length*.31&&grade>.06
    speed[i]=inStation?3.4:onLift?5.3:Math.min(17,Math.sqrt(5.3**2+2*9.81*(peak-mean[i])))
  }
  // Sweep across the seam in both directions. This limits changes in
  // speed even when the camera first sees the train near the station.
  for(let j=steps*2-1;j>=0;j--){
    const i=j%steps
    speed[i]=Math.min(speed[i],Math.sqrt(speed[(i+1)%steps]**2+2*3.9*ds))
  }
  for(let j=0;j<steps*2;j++){
    const i=j%steps
    speed[i]=Math.min(speed[i],Math.sqrt(speed[(i+steps-1)%steps]**2+2*4.9*ds))
  }
  for(let i=0;i<steps;i++)travel[i+1]=travel[i]+2*ds/(speed[i]+speed[(i+1)%steps])
  const period=travel[steps]
  function distance(time){
    if(!Number.isFinite(time))return 0
    const t=time-Math.floor(time/period)*period
    let lo=0,hi=steps
    while(hi-lo>1){
      const mid=(lo+hi)>>1
      if(travel[mid]<=t)lo=mid
      else hi=mid
    }
    const dt=t-travel[lo]
    const a=(speed[(lo+1)%steps]-speed[lo])/(travel[lo+1]-travel[lo])
    return lo*ds+dt*(speed[lo]+.5*dt*a)
  }
  return {period,distance}
}
