// Reference: the AIA facilities gallery and the operator's T5 overview.
// The mapped Torre Vip outline gives a horizontal scale of about 46.7 m.
// The operator lists four storeys and 48 boxes. Three rings of 16 are an estimate.
const white=0xdeddd6,concrete=0xb4b3ab,slab=0x91938f,shadow=0x42464b
const alloy=0x929faa,aluminium=0xc6c9ca,night=0x1d303a,roof=0x525a61
const pane=[0x184052,0x1b485c,0x214c5c,0x2a5665,0x184356,0x1e4250]

export const algarveTowerRoofRadius=23.35
const footprintScale=algarveTowerRoofRadius/22.16,foundation=22.45
export const algarveTowerFootingRadius=foundation*footprintScale

// Two dining terraces of 149 m² each (AIA facilities). Their azimuths and
// furnishings are inferred. The annulus sits inside the existing handrail.
function diningTerraces({face,beam,detail},floor){
  const inner=17.63*footprintScale,outer=21.62*footprintScale
  const span=2*149/(outer*outer-inner*inner),segments=detail?24:12
  const board=0xa48464,edge=0x584b40,canvas=[0xd4c2a2,0xdcd8cd]
  for(const center of [0,Math.PI]){
    const rim=(angle,r,h)=>[Math.cos(angle)*r,floor+h,Math.sin(angle)*r]
    const step=span/segments
    for(let i=0;i<segments;i++){
      const a=center-span*.5+i*step,b=a+step
      face([rim(a,inner,.042),rim(b,inner,.042),rim(b,outer,.042),rim(a,outer,.042)],i%2?board:0xad8b68)
      face([rim(a,outer,0),rim(a,outer,.042),rim(b,outer,.042),rim(b,outer,0)],edge)
    }
    for(const side of [-1,1]){
      const end=center+side*span*.5
      const inset=[rim(end,inner,0),rim(end,inner,.042),rim(end,outer,.042),rim(end,outer,0)]
      face(side<0?inset:inset.reverse(),edge)
    }
    // Keep a clear passage between the glazing and tables. Table legs,
    // chairs and folded fabric all use the same tangent frame as the deck.
    for(let i=0;i<6;i++){
      const theta=center+((i+.5)/6-.5)*span,c=Math.cos(theta),s=Math.sin(theta)
      const r=outer-1.5
      const pt=(u,h,v)=>[c*(r+v)-s*u,floor+.042+h,s*(r+v)+c*u]
      const disk=(radius,h,count)=>Array.from({length:count},(_,k)=>{
        const t=k*2*Math.PI/count
        return pt(radius*Math.cos(t),h,radius*Math.sin(t))
      })
      // The same winding works for bevels, umbrella skirts and the base.
      // With a tangent-first frame the top ring already faces upward.
      function trim(lower,upper,color){
        for(let k=0;k<upper.length;k++){
          const j=(k+1)%upper.length
          face([lower[k],lower[j],upper[j],upper[k]],color)
        }
      }
      const top=disk(.54,.77,detail?12:6),underside=disk(.54,.71,top.length)
      face(top,white)
      trim(underside,top,aluminium)
      face(underside.reverse(),shadow)
      beam(pt(0,0,0),pt(0,.73,0),.11,alloy)
      if(detail){
        const foot=disk(.29,.035,8)
        face(foot,shadow)
        trim(disk(.32,0,8),foot,alloy)
        for(const side of [-1,1]){
          const chair=(u,h,v)=>pt(side*(.87+u),h,v)
          const pan=[chair(-.22,.44,-.23),chair(.22,.44,-.23),chair(.22,.44,.23),chair(-.22,.44,.23)]
          face(side===1?pan:pan.reverse(),white)
          const back=[chair(.21,.44,-.23),chair(.3,.93,-.21),chair(.3,.93,.21),chair(.21,.44,.23)]
          if(side<0)back.reverse()
          face(back,canvas[i%2]);face([...back].reverse(),board)
          for(const v of [-.19,.19]){
            beam(chair(-.19,0,v),chair(-.15,.44,v),.04,alloy)
            beam(chair(.23,0,v),chair(.18,.44,v),.04,alloy)
          }
        }
      }
      if(i%2===0){
        // Roof clearance is 2.86 m from the concrete floor. Use short
        // café parasols so that the tip stays below the roof even at T5.
        beam(pt(0,.74,0),pt(0,2.58,0),.056,alloy)
        const hem=disk(1.24,2.11,8),peak=pt(0,2.58,0)
        if(detail)trim(disk(1.24,2.015,8),hem,canvas[i%2])
        for(let k=0;k<8;k++){
          const a=hem[k],b=hem[(k+1)%8]
          face([a,b,peak],canvas[k%2]);face([b,a,peak],0x9d927f)
          if(detail)beam([a[0],a[1]-.012,a[2]],[peak[0],peak[1]-.012,peak[2]],.025,aluminium)
        }
      }
    }
  }
}

export function algarveTower({face,beam,box,detail},{ground=()=>0}){
  const n=detail?96:48,angles=2*Math.PI/n,height=3.16
  const ring=(i,r,h)=>[r*footprintScale*Math.cos(i*angles),h,r*footprintScale*Math.sin(i*angles)]
  const rim=Array.from({length:n},(_,i)=>{
    const [x,,z]=ring(i,foundation,0)
    return ground(x,z)
  })
  const base=Math.max(...rim,ground(0,0))+.22
  // Mesh-local +Y points up. Around the ring, outward-facing panels start
  // at the bottom, then follow their left mullion up to the soffit.
  function panel(i,r,b,t,color,end=i+1){
    face([ring(i,r,b),ring(i,r,t),ring(end,r,t),ring(end,r,b)],color)
  }
  function ledge(i,inner,outer,y,color,down=false){
    const quad=[ring(i,inner,y),ring(i+1,inner,y),ring(i+1,outer,y),ring(i,outer,y)]
    face(down?quad.reverse():quad,color)
  }
  for(let i=0;i<n;i++){
    const j=i+1,low=Math.min(rim[i],rim[j%n])-.43
    panel(i,foundation,low,base,slab)
    face([[0,base,0],ring(j,foundation,base),ring(i,foundation,base)],concrete)
    const bay=Math.floor(i*16/n)
    panel(i,19.18,base,base+height,bay%4===0?night:bay%4===1?0x4b302b:0x838581)
    if(i%(n/16)===0)beam(ring(i,19.47,base),ring(i,19.47,base+height),.61,concrete)
    if(detail&&bay%4===0&&i!==(bay+.5)*n/16)beam(ring(i,19.2,base),ring(i,19.2,base+height),.088,alloy)
    if(bay%4===0){
      // Recessed lobby openings repeat around the plinth. Keep the opening
      // and lintel at the same angular position in both tessellations.
      const center=(bay+.5)*n/16,half=n*.0095
      if(i===Math.floor(center)){
        const left=center-half,right=center+half,head=base+2.43
        const jamb=(at,y)=>ring(at,19.31,y)
        for(const at of [left,center,right])beam(jamb(at,base),jamb(at,head),.105,aluminium)
        for(const at of [left,center]){
          beam(jamb(at,head),jamb(at+half,head),.145,white)
          panel(at,19.26,base,head,0x285163,at+half)
          if(detail)beam(jamb(at,base+.12),jamb(at+half,base+.12),.18,alloy)
        }
        if(detail){
          for(const s of [-1,1]){
            const at=center+s*half*.16
            beam(ring(at,19.38,base+.83),ring(at,19.38,base+1.31),.045,aluminium,true)
            for(const h of [.84,1.30])beam(ring(at,19.26,base+h),ring(at,19.38,base+h),.04,aluminium)
          }
        }
      }
    }
  }
  for(let level=0;level<4;level++){
    const balcony=base+height*(level+1),floor=balcony+.3,next=balcony+height
    const lounge=level===3,wall=lounge?17.5:19.86,r=21.89
    for(let i=0;i<n;i++){
      const j=i+1,bay=Math.floor(i*16/n),slot=i%(n/16)
      panel(i,r,balcony,floor,slab)
      ledge(i,level===0?19.16:19.82,r,balcony,shadow,true)
      ledge(i,wall-.03,r,floor,concrete)
      panel(i,r+.018,floor-.12,floor,white)
      panel(i,wall,floor,next,pane[(bay*11+level*3+Math.floor(slot/2))%pane.length])
      panel(i,wall+.026,next-.25,next,night)
      if(detail){
        // Lower glass catches the warm apron while the darker soffit
        // shades the head of the curtain wall. Leave the doorway clear.
        if(slot||lounge)panel(i,wall+.014,floor,floor+.71,0x344c54)
        if(!slot&&!lounge){
          const start=wall+.11,end=r-.44
          // Both sides of a thin suite divider are visible on the hairpin.
          const screen=[ring(i,start,floor+.1),ring(i,start,floor+1.66),ring(i,end,floor+1.24),ring(i,end,floor+.1)]
          face(screen,0x70868b)
          face([...screen].reverse(),0x70868b)
          beam(screen[1],screen[2],.067,aluminium)
          beam(ring(i,end,floor),screen[2],.078,alloy)
          beam(screen[0],screen[3],.061,alloy)
        }
      }
      if(!slot||detail){
        const size=slot?.063:.22
        beam(ring(i,wall+.044,floor),ring(i,wall+.044,next),size,slot?alloy:white)
      }
      if(!slot&&detail&&!lounge){
        // A narrower door interrupts the glass between the suites.
        const door=wall+.091
        panel(i+.035,door,floor,next-.31,0x2d5260,i+.73)
        beam(ring(i+.73,door,floor),ring(i+.73,door,next-.3),.089,aluminium)
        beam(ring(i+.08,door+.03,floor+1.04),ring(i+.65,door+.03,floor+1.04),.054,alloy)
      }
      const edge=r-.11
      beam(ring(i,edge,floor),ring(i,edge,floor+1.06),.049,alloy)
      for(const h of detail?[.37,.69,1.06]:[1.06])beam(ring(i,edge,floor+h),ring(j,edge,floor+h),.051,aluminium)
      if(detail&&!lounge&&slot>0&&slot<n/16-1){
        const color=level===2&&bay%5===0?0xbe6766:white
        const count=3
        for(let k=0;k<count;k++){
          const a=i+(k+.075)/count,b=i+(k+.925)/count
          const at=(p,rise,inset)=>ring(p,edge-inset,floor+rise)
          // The pan faces up and the rounded leading lip faces the track.
          // The two inset corners reduce the width at the shoulder.
          const left=at(a,.42,.86),right=at(b,.42,.86)
          const frontL=at(a,.42,.46),frontR=at(b,.42,.46)
          face([left,at(a,.78,.96),at(b,.78,.96),right],color)
          face([at(a,.78,.96),at(a+.033,.86,.98),at(b-.033,.86,.98),at(b,.78,.96)],color)
          face([left,right,frontR,frontL],color)
          face([at(a,.35,.48),frontL,frontR,at(b,.35,.48)],color)
        }
        // A continuous rail sits beneath the middle of all three pans.
        beam(ring(i,edge-.68,floor+.35),ring(j,edge-.68,floor+.35),.15,slab)
        beam(ring(i+.5,edge-.68,floor),ring(i+.5,edge-.68,floor+.34),.16,slab)
      }
    }
  }
  const top=base+height*5
  diningTerraces({face,beam,detail},base+height*4+.3)
  for(let i=0;i<n;i++){
    const end=i+1,r=22.16
    ledge(i,17.42,r,top,shadow,true)
    panel(i,r,top,top+.21,roof)
    face([[0,top+.21,0],ring(end,r,top+.21),ring(i,r,top+.21)],roof)
    if(detail)panel(i,r+.015,top+.16,top+.22,aluminium)
  }
  box(0,top+.66,0,6.54,.89,3.73,concrete)
  for(const z of [-1.56,1.56])box(0,top+1.12,z,6.78,.115,.46,alloy)
  beam([0,top+1,0],[0,top+4.31,0],.176,aluminium,true)
  if(detail){
    for(const s of [-1,1]){
      box(.27*s,top+2.45,0,.24,1.91,.34,white)
      beam([0,top+1.62,0],[.26*s,top+1.62,0],.093,alloy)
      for(let i=0;i<6;i++){
        const x=(i-2.5)*.94
        beam([x,top+.28,s*1.91],[x,top+1.51,s*3.36],.108,alloy)
      }
      box(0,top+1.49,s*3.36,5.62,.118,.16,alloy)
    }
  }
}
