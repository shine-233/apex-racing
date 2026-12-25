// Aim at the actual approach rather than the tangent at the tower. A
// 0.45-radian stop keeps the whole tripod, operator and hood inside the
// guard rails. The rear of the equipment needs more space on the outside.
export function approachYaw(path,station,origin,side){
  const c=Math.cos(origin.yaw),s=Math.sin(origin.yaw)
  for(const lead of [72,48,28,14]){
    const sample=(station-lead)/path.step,index=Math.floor(sample),fraction=sample-index
    const a=path.get(index),b=path.get(index+1)
    const dx=a.x+(b.x-a.x)*fraction-origin.x,dz=a.z+(b.z-a.z)*fraction-origin.z
    const forward=s*dx+c*dz-.29
    if(!(forward>5))continue
    const across=c*dx-s*dz+side*.8
    const angle=Math.atan2(across,forward)*side
    return side*Math.max(-.45,Math.min(.38,angle))
  }
  return 0
}

// Measurements are illustrative, in metres above the platform floor.
export function broadcastCamera({box,beam,face,detail},x,level,yaw=0,track=false){
  const charcoal=0x242e36,steel=0x7f898e,body=0x39444c,black=0x151e25
  const navy=0x28425b,skin=0xb58a69,white=0xe5e8de,red=0xb8352c
  const c=Math.cos(yaw),s=Math.sin(yaw)
  const at=(u,h,v)=>[x+c*u+s*(v-.29),level+h,.29-s*u+c*(v-.29)]
  const part=(u,h,v,w,t,d,color)=>{
    if(!yaw){box(x+u,level+h,v,w,t,d,color);return}
    const ring=y=>[at(u-w/2,y,v+d/2),at(u+w/2,y,v+d/2),at(u+w/2,y,v-d/2),at(u-w/2,y,v-d/2)]
    const lower=ring(h-t/2),upper=ring(h+t/2)
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      face([lower[i],lower[j],upper[j],upper[i]],color)
    }
    face(upper,color);face(lower.reverse(),color)
  }
  const strut=(a,b,size,color,round=false)=>beam(at(...a),at(...b),size,color,round)
  // Rubber shoes, telescopic legs, central spreader and fluid head. Leave
  // space between the two rear legs for the operator's forward foot.
  for(const [u,v] of [[-.4,.16],[.4,.16],[0,.92]]){
    part(u,.028,v,.112,.056,.112,black)
    const joint=[u*.55,.617,.49+(v-.49)*.55]
    strut([u,.049,v],joint,.046,steel)
    strut(joint,[0,1.254,.49],.069,charcoal)
    if(detail){
      part(...joint,.086,.071,.085,black)
      strut([0,.412,.49],[u*.784,.302,.49+(v-.49)*.784],.022,steel)
    }
  }
  strut([0,.378,.49],[0,1.25,.49],.043,body)
  strut([0,1.212,.49],[0,1.302,.49],.204,black,true)
  let start,tiltStart,tiltEnd
  // Append fixed parts before the swivelling head and upper body. The
  // geometry builder reports the vertex cursor, independent of tube LOD.
  for(const side of [-1,1]){
    const footZ=-.514+side*.147
    part(side*.139,.045,footZ+.043,.126,.09,.259,black)
    const knee=[side*.113,.459,-.343+side*.088]
    strut([side*.139,.076,footZ],knee,.116,charcoal)
    strut(knee,[side*.086,.914,-.473],.149,charcoal)
  }
  if(detail){
    const side=Math.sign(x)||1
    const wire=[[side*.33,1.073,.255],[side*.396,.653,.202],[side*.432,.06,.157],[side*.432,.021,.638]]
    for(let i=1;i<wire.length;i++)strut(wire[i-1],wire[i],.022,black)
    beam(at(...wire[wire.length-1]),[x+side*.298,level+.02,1.106],.022,black)
    beam([x+side*.298,level+.02,1.106],[x+side*.298,level+.199,1.182],.022,black)
    const casePart=(u,h,v,w,t,d,color)=>box(x+u,level+h,v,w,t,d,color)
    casePart(side*.298,.169,1.337,.453,.338,.336,charcoal)
    casePart(side*.298,.292,1.337,.466,.03,.346,steel)
    casePart(side*.298,.358,1.337,.132,.051,.047,black)
  }
  if(track)start=track()
  part(0,1.306,.49,.262,.078,.38,steel)
  if(track)tiltStart=track()-start
  part(0,1.51,.49,.423,.38,.93,body)
  // Nested lens barrel ends in a dark recess, set behind a four-sided hood.
  strut([0,1.51,.926],[0,1.51,1.07],.295,black,true)
  strut([0,1.51,1.061],[0,1.51,1.175],.327,charcoal,true)
  strut([0,1.51,1.169],[0,1.51,1.189],.273,0x193748,true)
  part(0,1.73,.605,.18,.064,.122,red)
  part(0,1.537,-.047,.219,.137,.158,black)
  part(0,1.565,-.122,.179,.099,.05,charcoal)
  for(const side of [-1,1]){
    strut([side*.102,1.299,.41],[side*.263,1.203,-.012],.033,steel)
    strut([side*.263,1.203,-.012],[side*.279,1.204,-.169],.05,black)
  }
  if(detail){
    const opening=(v,w,h)=>[at(-w,1.51+h,v),at(w,1.51+h,v),at(w,1.51-h,v),at(-w,1.51-h,v)]
    const rim=opening(1.317,.222,.182),inner=opening(1.149,.156,.157)
    for(let i=0;i<4;i++){
      const next=(i+1)%4,plate=[inner[i],inner[next],rim[next],rim[i]]
      face(plate,black);face([...plate].reverse(),charcoal)
      beam(rim[i],rim[next],.018,body)
    }
    strut([0,1.51,1.064],[0,1.51,1.081],.331,white,true)
    for(const side of [-1,1]){
      for(let i=0;i<5;i++)part(side*.213,1.526,.239+i*.038,.012,.127,.016,black)
      part(side*.213,1.492,.742,.016,.102,.26,white)
      part(side*.222,1.487,.752,.008,.043,.193,red)
    }
    part(0,1.724,.345,.063,.075,.22,black)
    // Route the cable down the rear leg to the equipment case. It stays
    // inside the deck and clear of the landing on the opposite side.
    const side=Math.sign(x)||1
    strut([side*.2,1.428,.057],[side*.33,1.073,.255],.022,black)
  }
  if(track)tiltEnd=track()-start
  const grips=[]
  for(const side of [-1,1]){
    strut([side*.183,1.348,-.359],[side*.266,1.094,-.322],.123,navy)
    const forearm=track&&track()-start
    strut([side*.266,1.094,-.322],[side*.277,1.201,-.109],.081,skin)
    const hand=track&&track()-start
    part(side*.277,1.203,-.109,.093,.099,.122,skin)
    if(track)grips.push({forearm,hand,end:track()-start})
  }
  strut([0,.862,-.479],[0,1.338,-.352],.327,navy)
  part(0,1.345,-.349,.419,.114,.258,navy)
  strut([0,1.37,-.355],[0,1.486,-.304],.141,skin)
  part(0,1.551,-.283,.202,.233,.209,skin)
  part(0,1.661,-.284,.231,.076,.238,charcoal)
  part(0,1.634,-.133,.216,.022,.127,charcoal)
  if(detail){
    for(const side of [-1,1]){
      part(side*.113,1.554,-.296,.059,.115,.1,black)
      strut([side*.119,1.563,-.299],[side*.084,1.707,-.299],.026,black)
      strut([side*.14,1.356,-.493],[side*.095,1.082,-.591],.033,white)
    }
    part(0,1.705,-.299,.182,.026,.028,black)
    strut([-.119,1.519,-.262],[-.052,1.473,-.15],.014,charcoal)
    part(-.052,1.473,-.15,.03,.028,.036,black)
  }
  if(track)return {count:track()-start,level,tiltStart,tiltEnd,grips,yaw}
}
