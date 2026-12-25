// Local metres. +v faces the track, +u is the spectator's right in the
// model frame. The two soles touch the actual hillside independently.
const skins=[0x915a3f,0xbf8258,0xe8b488,0x6d4937,0xd19b76]
const jeans=[0x283442,0x405878,0x5e615b,0x39414c,0x756552]
const caps=[0xe7e4de,0xb8352c,0x204b80,0x34353a]
const hair=[0x342a26,0x493931,0x8b6948,0x786a5c]
const dark=0x20282c

export function standingFan(face,near,ground,x,z,fx,fz,height,shirt,seed){
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const pick=list=>list[Math.floor(random()*list.length)]
  const skin=pick(skins),pants=pick(jeans),hat=random()<.67?pick(caps):null,hairColor=pick(hair)
  const action=random(),camera=action<.19,wave=action>.8,raised=random()<.5?-1:1
  const pitch=(random()-.5)*.41,c=Math.cos(pitch),s=Math.sin(pitch)
  const forwardX=fx*c-fz*s,forwardZ=fz*c+fx*s
  const stance=.086+.042*random(),step=(random()-.5)*.155
  const at=(u,y,v)=>[x+forwardZ*u+forwardX*v,y,z-forwardX*u+forwardZ*v]
  const floor=(u,v)=>{
    const [p,,q]=at(u,0,v)
    return ground(p,q)
  }
  const base=(floor(-stance,-step)+floor(stance,step))*.5
  const lean=(random()-.5)*.072,tilt=camera?.046:random()*.045
  const pos=(u,h,v)=>at(u+lean*h,base+height*h,v+tilt*h)
  const extra=(points,color)=>near.push([points,color])
  // Lower and upper quadrilaterals start at the left front corner. Keep
  // the main volumes closed from both trackside and uphill viewpoints.
  function solid(draw,lower,upper,color,back=color){
    for(let i=0;i<4;i++){
      const next=(i+1)%4
      draw([lower[i],lower[next],upper[next],upper[i]],i===2?back:color)
    }
    draw(upper,color)
    draw([lower[3],lower[2],lower[1],lower[0]],color)
  }
  function ring(u,h,v,w,d){
    return [pos(u-w,h,v+d),pos(u+w,h,v+d),pos(u+w,h,v-d),pos(u-w,h,v-d)]
  }
  function block(draw,u,h,v,w,t,d,color){
    solid(draw,ring(u,h,v,w,d),ring(u,h+t,v,w,d),color)
  }
  for(const side of [-1,1]){
    const u=side*stance,v=side*step
    const sole=[[-.062,.169],[.062,.169],[.062,-.071],[-.062,-.071]].map(([a,b])=>at(u+a,floor(u+a,v+b)-.012,v+b))
    const ankle=Math.max(...sole.map(p=>p[1]))+.082
    const shoe=sole.map(([a,,b])=>[a,ankle,b])
    solid(face,sole,shoe,dark)
    const shin=[at(u-.05,ankle-.02,v+.052),at(u+.05,ankle-.02,v+.052),at(u+.05,ankle-.02,v-.052),at(u-.05,ankle-.02,v-.052)]
    const knee=ring(u*.88,.282,v*.58+.039,.059,.073)
    solid(face,shin,knee,pants)
    solid(face,knee,ring(side*.078,.535,0,.081,.103),pants)
  }
  const hem=ring(0,.481,0,.166,.115),shoulders=ring(0,.786,0,.214,.118)
  solid(face,hem,shoulders,shirt)
  solid(face,shoulders,ring(0,.823,.013,.107,.088),shirt)
  block(face,0,.813,.028,.058,.063,.058,skin)
  solid(face,ring(0,.855,.049,.067,.08),ring(0,.974,.037,.092,.097),skin,hairColor)
  solid(face,ring(0,.952,.032,.096,.103),ring(0,1,.02,.079,.087),hat??hairColor)
  for(const side of [-1,1]){
    const lifted=wave&&raised===side
    const elbowH=camera?.736:lifted?.915:.629
    const elbowU=side*(camera?.249:lifted?.347:.222)
    const elbowV=camera?.197:lifted?.069:.062
    const shoulder=ring(side*.203,.776,0,.06,.079)
    const elbow=ring(elbowU,elbowH,elbowV,.047,.05)
    const handH=camera?.911:lifted?1.091:.499
    const handU=camera?side*.096:lifted?side*.294:side*.173
    const handV=camera?.216:lifted?.098:.147
    const hand=ring(handU,handH,handV,.036,.045)
    if(lifted)solid(face,shoulder,elbow,shirt)
    else solid(face,elbow,shoulder,shirt)
    if(lifted||camera)solid(face,elbow,hand,skin)
    else solid(face,hand,elbow,skin)
    if(near)block(extra,handU,handH-.017,handV,.04,.052,.045,skin)
  }
  if(!near)return
  if(hat!=null)block(extra,0,.947,.151,.102,.011,.066,hat)
  if(camera){
    block(extra,0,.886,.205,.103,.064,.057,dark)
    block(extra,.017,.895,.314,.041,.045,.065,0x49525a)
    block(extra,.017,.898,.385,.036,.039,.009,0x16212c)
  }else if(random()<.42)block(extra,0,.915,.143,.083,.021,.016,0x263441)
}

// Append fine parts as an index suffix in the same site draw. The front
// row, colours, poses and feet never change when passing the LOD boundary.
export function finishCrowd(face,near){
  let count=0
  for(const [points,color] of near){
    face(points,color)
    count+=3*(points.length-2)
  }
  return count
}

export function updateCrowd(mesh,distanceSquared){
  const suffix=mesh.userData.crowdDetailIndices
  if(!suffix)return
  const geometry=mesh.geometry,far=geometry.index.count-suffix
  const radius=geometry.drawRange.count===far?142:171
  const count=distanceSquared<radius*radius?geometry.index.count:far
  if(geometry.drawRange.count!==count)geometry.setDrawRange(0,count)
}
