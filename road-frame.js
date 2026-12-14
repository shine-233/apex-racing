export function roadFrame(point,yaw,frame){
  const offset=yaw-point.yaw,cosine=Math.cos(offset),sine=Math.sin(offset)
  const grade=point.grade/Math.sqrt(Math.max(1e-8,1-point.grade**2))
  frame.forward=grade*cosine-point.bank*sine
  frame.right=-grade*sine-point.bank*cosine
  frame.pitch=Math.atan(frame.forward)
  frame.roll=Math.atan2(frame.right,Math.sqrt(1+frame.forward**2))
  return frame
}
