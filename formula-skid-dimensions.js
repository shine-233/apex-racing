// Existing APEX simulation dimensions in metres. The mechanical probe
// spans the whole shoe. Only the flat titanium face carries polish marks.
export const plankWidth=.27,plankLength=.15,plankBevel=.004
export const plankContactDepth=wheelbase=>.41*wheelbase

// In a bend the road centre moves sideways under a rigid chassis. Use
// the longitudinal reach of the actual point including its yaw offset.
export function plankRoadSide(side,curve,along){
  return side-.5*curve*along*along
}
