// Deterministic outfit choices are independent of camera position or depth.
// The local D and I references show both caps and uncovered hair and many
// more dark jackets than saturated team colours. Colours are estimates.
const caps=[0xf7f4df,0x232d42,0x1f262b,0xd63d34,0x355d9c,0xf29a24]
const jackets=[0x202837,0x31363e,0x525e63,0x2c3b53,0x767e86,0xdddcd4]
const hair=[0x271f1b,0x392e2a,0x534338,0x191d22,0x8d887e]
const ponchos=[0x536f88,0x234771,0xdddeda,0xf2c44c,0x606b73,0x253541,0x9a323c]
export function standOutfit(x,z,pose,shirt,cap,wet=false){
  // Hash seat coordinates, not the row index alone, to avoid diagonal bands.
  let seed=Math.imul(Math.round(x*100),73856093)^Math.imul(Math.round(z*100),19349663)^Math.round(pose*997)
  seed=Math.imul(seed^(seed>>>16),0x45d9f3b)
  seed=Math.imul(seed^(seed>>>16),0x45d9f3b)
  seed=(seed^(seed>>>16))>>>0
  const hood=!!wet&&(seed&0x70)<0x60
  if(hood)return {shirt:ponchos[(seed>>>10)%ponchos.length],cap:null,hair:hair[(seed>>>17)%hair.length],
    folded:true,tilt:.025+.08*((seed>>>22)/1023),hood}
  return {hood,shirt:(seed&7)<4?jackets[(seed>>>4)%jackets.length]:shirt,
    cap:cap==null||(seed&0xf00)<0x500?null:(seed&0x1000)?cap:caps[(seed>>>13)%caps.length],
    hair:hair[(seed>>>17)%hair.length],folded:!!(seed&0x100000),tilt:((seed>>>22)/1023-.5)*.14}
}

// Metres in the stand's frame. Preserve both silhouettes at every distance.
// The geometry suffix only adds depth, so changing the draw range never
// changes an occupied seat, a coat colour, a cap or the number of draws.
export function addSpectator(face,near,x,y,z,height,w,shirt,skin,cap,pose,wet=false){
  const outfit=standOutfit(x,z,pose,shirt,cap,wet)
  shirt=outfit.shirt;cap=outfit.cap
  const lean=(pose-.5)*.06,turn=(pose-.5)*(outfit.hood ? .40 : .52)
  const c=Math.cos(turn),s=Math.sin(turn)
  const at=(u,h,v)=>{
    const forward=v+outfit.tilt*(h-.28)
    return [x+u*c+forward*s+lean*(h-.28),y+h,z-u*s+forward*c]
  }
  function shell(bottom,top,bw,tw,frontLow,frontHigh,backLow,backHigh,tint,backTint=tint,closeTop=true){
    const a=at(-bw,bottom,frontLow),b=at(bw,bottom,frontLow)
    const d=at(-tw,top,frontHigh),e=at(tw,top,frontHigh)
    face([a,b,e,d],tint)
    const f=at(-bw,bottom,backLow),g=at(bw,bottom,backLow)
    const h=at(-tw,top,backHigh),i=at(tw,top,backHigh)
    // A returning section of a folded circuit can see the opposite side of
    // the grandstand. Preserve each back panel in the base draw range too.
    face([g,f,h,i],backTint)
    if(!near)return
    near.push([[b,g,i,e],tint],[[f,a,d,h],tint])
    if(closeTop)near.push([[d,e,i,h],backTint])
  }
  // All seated figures must fit the narrowest occupied pitch (0.62 m).
  // Limit hood rotation separately as capes add width over the knees.
  // Narrow the collar independently of the jacket. The lower corners stay
  // above the seat, including for a spectator leaning into the next bend.
  const shoulder=height-.054
  const offset=pose*.05
  if(outfit.hood){
    if(!near){
      // Two front and two back quads match the budget for dry, uncovered spectators.
      // Keep the same colour and head position as the full-size hood.
      shell(.154,height+.022,w*.89,w,.31,.158+offset,-.13,-.068+offset,shirt)
      shell(height+.022,height+.264,.104,.089,.17+offset,.214+offset,-.06+offset,0,skin,shirt)
      return
    }
    // A rain cape drapes across the lap, with a folded ridge over the knees.
    // Its silhouette substitutes for both sleeves at the normal seating pitch.
    shell(.154,.409,w*.89,w*.96,.31,.317,-.13,-.118,shirt,shirt,false)
    shell(.409,shoulder,w*.96,w,.317,.173+offset,-.118,-.109+offset,shirt,shirt,false)
    shell(shoulder,height+.022,w,.129,.173+offset,.158+offset,-.109+offset,-.068+offset,shirt,shirt,false)
    shell(height+.022,height+.205,.129,.122,.158+offset,.218+offset,-.068+offset,-.06+offset,shirt,shirt,false)
    shell(height+.205,height+.264,.122,.068,.218+offset,.129+offset,-.06+offset,.001+offset,shirt)
    face([at(-.061,height+.039,.17+offset),at(.061,height+.039,.17+offset),at(.085,height+.183,.22+offset),at(-.085,height+.183,.22+offset)],skin)
    {
      near.push([[at(-.122,height+.205,.218+offset),at(-.096,height+.191,.253+offset),at(.096,height+.191,.253+offset),at(.122,height+.205,.218+offset)],shirt])
      for(const side of [-1,1]){
        const u=side*.092
        near.push([[at(u-.057,.026,.32),at(u+.057,.026,.32),at(u+.057,.166,.317),at(u-.057,.166,.317)],0x26343f])
      }
    }
    return
  }
  shell(.28,shoulder,w*.77,w,.14,.145+offset,-.126,-.08+offset,shirt,shirt,false)
  if(near)shell(shoulder,height,w,.086,.145+pose*.05,.129+pose*.05,-.08+pose*.05,-.021+pose*.05,shirt)
  shell(near?height:shoulder,height+.213,.079,.093,.163+pose*.05,.181+pose*.05,-.031+pose*.05,-.023+pose*.05,skin,near?outfit.hair:cap??outfit.hair,false)
  if(!near)return
  if(cap==null){
    shell(height+.163,height+.235,.098,.065,.185+offset,.132+offset,-.039+offset,-.002+offset,outfit.hair)
  }else{
    shell(height+.158,height+.246,.109,.081,.187+offset,.14+offset,-.041+offset,-.013+offset,cap)
    near.push([[at(-.107,height+.158,.187+offset),at(-.091,height+.14,.257+offset),at(.091,height+.14,.257+offset),at(.107,height+.158,.187+offset)],cap])
  }
  // Knees and shins sit in the clear strip between consecutive benches.
  for(const side of [-1,1]){
    // The outside face of each sleeve must face its own aisle. The two
    // forearm poses keep the elbows behind the knees and in the seat span.
    const elbow=side*(w+.009),wrist=side*(outfit.folded?.046:.108)
    const elbowY=height-.244,wristY=outfit.folded?height-.17:.447
    const wristZ=outfit.folded?.236:.297
    const arm=(points,tint)=>near.push([side<0?points.reverse():points,tint])
    arm([at(w*side,shoulder,.137),at(elbow,elbowY,.184),at(elbow,elbowY,.061),at(w*side,shoulder,.024)],shirt)
    arm([at(side*(w-.075),shoulder,.166),at(elbow-side*.082,elbowY,.184),at(elbow,elbowY,.184),at(w*side,shoulder,.137)],shirt)
    arm([at(elbow,elbowY+.081,.175),at(wrist,wristY+.067,wristZ),at(wrist,wristY,wristZ),at(elbow,elbowY,.184)],shirt)
    arm([at(elbow-side*.076,elbowY+.081,.175),at(wrist-side*.064,wristY+.067,wristZ),at(wrist,wristY+.067,wristZ),at(elbow,elbowY+.081,.175)],shirt)
    arm([at(wrist,wristY,wristZ),at(wrist,wristY+.067,wristZ),at(wrist-side*.068,wristY+.055,wristZ+.014),at(wrist-side*.063,wristY,wristZ+.016)],skin)
    const u=side*.092
    const a=at(u-.057,.026,.32),b=at(u+.057,.026,.32),d=at(u-.057,.403,.324),e=at(u+.057,.403,.324)
    near.push([[a,b,e,d],0x26343f],[[d,e,at(u+.057,.398,.069),at(u-.057,.398,.069)],0x334553])
  }
}

// Animated cars and replay cameras share the track's existing site visibility.
// A hysteresis band prevents repeated changes when idling near a threshold.
export function setCrowdRange(mesh,farCount,distanceSquared){
  if(!farCount)return
  const geometry=mesh.geometry
  const close=geometry.drawRange.count!==farCount
  const radius=close?178:151
  const count=distanceSquared<radius*radius?geometry.index.count:farCount
  if(geometry.drawRange.count!==count)geometry.setDrawRange(0,count)
}
