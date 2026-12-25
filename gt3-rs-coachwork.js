import {ease,mix,section,widthAt} from './gt3-profile.js'

// Surface coordinates are evaluated before fitOverhang. A parallel offset
// along Z would lift the trim off the swept corners of the bumper.
const blend=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t))
const arc=t=>Math.sin(Math.PI*t)

// Carry the broad crest of the rear fender past the axle. The roof, the
// engine screen, the wheel lip and the vertical tangent of the quarter all
// stay on their original mounting surfaces. The last shoulder station turns
// down onto the light cassette instead of dipping below its top edge.
export function rsHaunch(z,x){
  if(z<=1.642||x<=.568||x>=1)return 0
  const rise=.023*ease((z-1.642)/.432)+.009*ease((z-2.074)/.194)
  return rise*ease((x-.568)/.262)*(1-ease((x-.907)/.093))
}

// One continuous skin from the engine grille to the lamp brow. The middle
// of the lid rolls back underneath its lip before returning to the rear
// panel. Let that fold disappear gradually towards the outside shoulders.
const lidSections=[
  [0,2.04,0],[.084,2.059,0],[.21,2.099,.0024],[.342,2.151,.014],
  [.495,2.209,.044],[.578,2.235,.056],[.62,2.244,.0574],
  [.669,2.248,.054],[.722,2.242,.043],[.82,2.224,.017],
  [.879,2.224,.007],[.941,2.244,.0013],[1,2.268,0]
]
export const rsLidStart=lidSections[0][1]
export function rsDeck({patch,paint},side,top,shoulderNormals,previous){
  const columns=40,depth=t=>mix(rsLidStart,lidSections.at(-1)[1],t)
  // Cache the longitudinal section once. Dense sampling is needed only
  // through the rolled lip, not along the full length of the rear deck.
  const stations=Array.from({length:columns+1},(_,i)=>{
    const u=i/columns,z=depth(u)
    return {z,width:widthAt(z),crest:section(lidSections,u,1),rise:section(lidSections,u,2)}
  })
  const lid=patch(paint,columns,58,(u,v)=>{
    const {z,width,crest,rise}=stations[Math.round(u*columns)]
    const ratio=1-(1-v)**1.82,x=width*ratio
    const taper=1-ease((x-.422)/.178)
    if(!taper||u===0||u===1)return top(side,z,ratio)
    const rolled=mix(z,crest-.011*(x/.60)**4*arc(u)**2,taper)
    return top(side,rolled,x/widthAt(rolled),rise*taper*(1-.073*(x/.60)**4))
  })
  lid.name='rs-ducktail'
  shoulderNormals(lid,side,depth,true)
  // The two grids use different sampling densities along Z. Share the
  // edge normal at every matching vertex so the clearcoat is continuous.
  const stride=previous.geometry.userData.gridColumns
  const front=previous.geometry.attributes.normal,back=lid.geometry.attributes.normal
  for(let row=0;row<=58;row++){
    const a=(row+1)*stride-1,b=row*(columns+1)
    const x=front.getX(a)+back.getX(b),y=front.getY(a)+back.getY(b),z=front.getZ(a)+back.getZ(b)
    const length=Math.hypot(x,y,z)||1
    front.setXYZ(a,x/length,y/length,z/length)
    back.copyAt(b,front,a)
  }
}

// Quarter-ellipse from the vertical edge of the light box onto the deck.
// The outside corners have a short span of their own, so the top row of
// the corner patch never collapses to a triangle fan at the body shoulder.
export function rsBrow(a,b,t){
  const angle=.5*Math.PI*t
  const p=blend(a,b,1-Math.cos(angle))
  p[1]=mix(a[1],b[1],Math.sin(angle))
  return p
}

export function rsBrowCorner(side,top,rear,t){
  const angle=.5*Math.PI*t
  return top(side,rear-.018*(1-Math.sin(angle)),.921+.012*Math.cos(angle))
}

// A rolled roof edge follows the changing rake of both posts. Project the
// seams onto the two parent panels so the section tapers into the cowl and
// the backlight, including where the rear glass slopes towards the engine.
export function rsRoofEdge({patch,paint},side,crown,windowPoint){
  patch(paint,96,8,(u,v)=>{
    const z=mix(-.973,1.559,u),taper=ease(u/.12)*ease((1-u)/.15)
    const a=crown(side,z,.943),edge=crown(side,z,1),b=windowPoint(side,z,.072)
    const p=blend(blend(a,edge,v),blend(edge,b,v),v)
    const roll=arc(v)**2*taper
    p[0]+=side*(.0115*roll-.0022*v**6)
    p[1]+=.0105*roll-.0022*(1-v)**6
    return p
  }).name='rs-roof-shoulder'
}

// The shoulder swells underneath the lamp, then rolls back down into
// the dark apron. Keep the centre, the quarter join and both attachment
// lines unchanged so the optional rear assembly still lands on its datum.
export function rsBumperSweep(across,height){
  const x=Math.abs(across)
  if(height<=.532||height>=.649||x<.268)return 0
  const t=(height-.532)/.117
  const shoulder=ease((x-.268)/.301)*ease((1-x)/.18)
  return shoulder*arc(t)**2*(.013-.023*ease((t-.31)/.55))
}

export function rsBumperEdge({patch,black,graphite},apron,face,side){
  // Close the two exposed sides of the moulded apron. Curvature and height
  // are shared with the last column of the rear apron grid, including its
  // return near the reflector. The rolled lip ends inside the body skin.
  const edge=side>0?1:0
  const returnAt=(u,v)=>{
    const outer=apron(edge,u)
    const width=.974-.037*u**3+.024*v
    const inner=face(1,side*width,outer[1],-.005)
    const p=blend(outer,inner,v*v)
    p[0]+=side*.0042*arc(v)
    return p
  }
  patch(graphite,25,4,(u,v)=>returnAt(u,.64*v)).name='rs-apron-radius'
  patch(black,25,2,(u,v)=>returnAt(u,.64+.36*v)).name='rs-apron-return'
  // The upper face is a continuous rebate. Its inner edge is buried a
  // few millimetres below the bumper, leaving no air gap above the panel.
  patch(black,53,2,(u,v)=>{
    const p=apron(.5+side*.5*u,1)
    const root=face(1,side*.937*u,p[1]+.0018,-.004)
    return blend(p,root,v)
  }).name='rs-apron-rebate'
}

export function rsQuarterJoint({patch,flank,paint,voidMat},side,axle,arch,radius,sideLamp){
  // Start on the outer edge of the painted wheel lip. The join passes
  // above the pressure outlet, following the highlight around the tail.
  const startHeight=.609
  const start=axle+Math.sqrt((arch+.022)**2-(startHeight-radius)**2)
  const end=sideLamp(0,0)
  const seam=(u,dy,stand)=>{
    const z=mix(start,2.015,u)
    const y=mix(startHeight,end[1],.79*u+.21*u**4)-.008*arc(u)
    return flank(side,z,y+dy,stand+.0014+.0016*u**9)
  }
  patch(voidMat,46,2,(u,v)=>seam(u,.0032*(v-.5),.00067-.00046*arc(v))).name='rs-bumper-joint'
  // Short rolled paint shoulders catch grazing light on each shell edge.
  for(const direction of [-1,1])patch(paint,46,3,(u,v)=>{
    const dy=direction*(.0016+.0041*v)
    return seam(u,dy,.00067+.00066*arc(v)-.0042*v**3)
  }).name='rs-bumper-hem'
}

export function rsLampCavity({patch,black,graphite},side,bank,tail,rearCover,sideLamp,sideCover){
  // A varying-section separator sits under the lens, between the long centre
  // bar and the outer cassette. Stop either side of the active light guide.
  for(const [start,finish] of [[.026,.635],[.866,.983]]){
    const wall=(u,v,width)=>{
      const height=mix(start,finish,u)
      const across=.5+side*(.306+.0058*height+.00093*width)
      const root=tail(across,height,-.001)
      return blend(root,rearCover(across,height),.87*v)
    }
    for(const sign of [-1,1])patch(black,12,1,(u,v)=>wall(u,v,sign)).name='rs-lamp-divider'
    patch(graphite,12,1,(u,v)=>wall(u,1,2*v-1)).name='rs-lamp-divider-rim'
  }
  // The brake bank is recessed. Its upper brow and lower reflector are
  // thick sections, not floating, single-sided ribbons in the lamp box.
  for(const sign of [-1,1]){
    const edge=sign<0?-.222:.182
    patch(black,38,3,(u,v)=>bank(u,edge+sign*.028*arc(v),.001-.002*v)).name='rs-tail-socket-wall'
    patch(graphite,38,3,(u,v)=>{
      const t=sign<0?mix(-.19,-.103,v):mix(.128,.172,v)
      return bank(u,t,.004+.00089*arc(v))
    }).name='rs-tail-shoulder'
  }
  // Long, tapered return between the small side prisms and the rest of the
  // side light. Follow the side cover normal, independent of the rear taper.
  patch(graphite,11,3,(u,v)=>{
    const station=.268+.010*arc(u)+.007*v
    return blend(sideLamp(station,u),sideCover(station,u),.48+.26*arc(v))
  }).name='rs-tail-side-baffle'
  // Edge gasket on the slanting underside of each side lamp. Terminate in
  // the corner gasket at the same point as the original lamp side panel.
  patch(black,31,4,(u,v)=>{
    const p=sideCover(u,0)
    p[0]+=side*(.0014*arc(v)-.022*v**3)
    p[1]-=.0044*v
    return p
  }).name='rs-tail-side-gasket'
}

// Keep the base shoe and the main plane seat on their original datums. Cut
// a through-window in the broad straight portion of the upright. The two
// internal webs meet the same samples as the face around its rounded ends.
export function rsSwanNeck({patch,graphite,black},mount,side,fastener){
  const start=.107,end=.304,rows=20
  const section=(t,v,face)=>mount(t,v,face*(1-.24*(2*v-1)**8))
  const aperture=(t,edge,reach=0)=>{
    const u=.5-.5*Math.cos(Math.PI*t)
    const span=Math.sqrt(Math.max(0,1-(2*u-1)**6))
    const half=span*(.245-.047*u)
    return [mix(start,end,u),mix(.5+edge*half,.5+.5*edge,reach)]
  }
  const outer=(t,v,face)=>{
    const p=section(t,v,face)
    // A small crown on each cheek softens the long highlight along the
    // leading edge. Roll to the same tangent on both walls of the leg.
    p[0]+=face*.0012*arc(v)*arc(t)
    return p
  }
  for(const face of [-1,1]){
    patch(graphite,7,6,(u,v)=>outer(start*u,v,face)).name='rs-swan-base'
    patch(graphite,35,6,(u,v)=>outer(mix(end,1,u),v,face)).name='gt3-swan-neck'
    for(const edge of [-1,1]){
      patch(graphite,rows,3,(u,v)=>outer(...aperture(u,edge,v),face)).name='rs-swan-rail'
    }
  }
  for(const edge of [-1,1]){
    patch(black,rows,4,(u,v)=>{
      const [t,width]=aperture(u,edge)
      const p=outer(t,width,2*v-1)
      p[2]-=edge*.0026*arc(v)*arc(u)
      return p
    }).name='rs-swan-window'
    // Reuse all longitudinal stations of the adjoining skin, including
    // those near the two ends of the window, to keep the edges watertight.
    const stations=[...Array.from({length:7},(_,i)=>start*i/7),
      ...Array.from({length:rows},(_,i)=>aperture(i/rows,edge)[0]),
      ...Array.from({length:36},(_,i)=>mix(end,1,i/35))]
    patch(black,stations.length-1,4,(u,v)=>{
      const t=stations[Math.round(u*(stations.length-1))]
      const p=outer(t,.5+.5*edge,2*v-1)
      const roll=mount(t,.5+edge*(.5+.023*arc(v)),0)
      p[1]=roll[1];p[2]=roll[2]
      return p
    }).name='rs-swan-radius'
  }
  for(const t of [.087,.343])fastener(outer(t,.5,side),[side,0,0],.0044)
}

// The working face and its clearance to the moving DRS flap remain flat.
// The first two seats also support the optional HD fasteners. Leave their
// faces flush with the outer skin and add no second screw through either.
const plateSeats=[[.146,.236],[.442,.471],[.157,.817],[.884,.236],[.884,.817]]
export function rsEndPlate({patch,graphite,black},side,plate,fastener){
  const surface=(u,v)=>{
    const border=ease(Math.min(u/.13,(1-u)/.12))*ease(Math.min(v/.19,(1-v)/.19))
    const contour=.0034+.0015*arc(u)*arc(v)
    let press=border
    for(const [a,b] of plateSeats){
      const distance=Math.hypot((u-a)*.438,(v-b)*(.136+.083*a))
      press=Math.min(press,ease((distance-.021)/.028))
    }
    const x=.008-press*contour
    return plate(u,v,x)
  }
  patch(graphite,32,18,surface).name='gt3-wing-plate'
  // A satin band follows the leading edge. Wrap it onto the forward face
  // rather than drawing a flat decal or a tube around the plate perimeter.
  patch(black,18,4,(u,v)=>{
    const p=plate(.017*v,u,.008)
    p[0]+=side*(.0006*arc(v)-.0017*v**5)
    p[2]-=.00065*(1-v)
    return p
  }).name='rs-wing-edge-guard'
  for(const [i,[u,v]] of plateSeats.entries()){
    if(i>=2){
      fastener(surface(u,v),[side,0,0],.0047)
      continue
    }
    patch(black,24,3,(around,t)=>{
      const p=surface(u,v),angle=2*Math.PI*around,r=.0082+.0031*t
      p[0]+=side*(.00095*arc(t)-.0003)
      p[1]+=r*Math.sin(angle);p[2]+=r*Math.cos(angle)
      return p
    }).name='rs-plate-bushing'
  }
}
