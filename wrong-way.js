const enterHeading=-0.55
const exitHeading=-0.25
const enterSpeed=-3 // metres per second along the circuit
const enterDelay=1.25
const exitDelay=0.35
const offCourseGrace=0.4

export function createWrongWay(){
  return {active:false,elapsed:0,offCourseElapsed:0}
}

export function updateWrongWay(state,dt,heading,forward,lateral,onCourse){
  if(!state.active)state.offCourseElapsed=0
  if(!Number.isFinite(heading)||!Number.isFinite(forward)||!Number.isFinite(lateral)){
    state.active=false
    state.elapsed=state.offCourseElapsed=0
    return
  }
  if(!Number.isFinite(dt)||dt<=0)return
  if(!onCourse){
    // Boundary jitter must not cancel a warning, but off-track movement
    // supplies no evidence of either a wrong-way run or a correction.
    state.elapsed=0
    if(state.active){
      state.offCourseElapsed+=dt
      if(state.offCourseElapsed+1e-9>=offCourseGrace){
        state.active=false
        state.offCourseElapsed=0
      }
    }
    return
  }
  state.offCourseElapsed=0
  const alignment=Math.cos(heading)
  const along=forward*alignment-lateral*Math.sin(heading)
  // Short slides and backing up while still facing the race direction are normal.
  const changing=state.active?alignment>exitHeading||along>1:alignment<enterHeading&&along<enterSpeed
  if(!changing){state.elapsed=0;return}
  state.elapsed+=dt
  if(state.elapsed+1e-9>=(state.active?exitDelay:enterDelay)){
    state.active=!state.active
    state.elapsed=0
  }
}
