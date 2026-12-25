import * as T from 'three'
import {marking,roundGrid} from './coachkit.js'
import {belt,flank,top,windowUV,reach,roof,pillar,engineBack,engineFront} from './ferrari458-profile.js'

const tau=Math.PI*2
const mix=(a,b,t)=>a+(b-a)*t
const lerp=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)]
const clamp=x=>Math.max(0,Math.min(1,x))
const ease=x=>clamp(x)**2*(3-2*clamp(x))
const sine=t=>Math.sin(Math.PI*t)

export function italiaArch({loft,low,paint,carbon,cavity},side,end,center,level,arch,lip){
  // Carry the rolled paint edge down to the threshold on either side of
  // each tyre, then turn the lower edge inwards into the wheelhouse.
  for(const sign of [-1,1]){
    const station=sign<0?0:1
    const foot=(along,across)=>{
      const seat=lip(station,across)
      const z=center+sign*(arch+.029*across)
      const y=mix(level,.104,along)
      const point=flank(side,z,y,.0083-.0076*ease(across)+.0016*sine(2*across))
      return lerp(seat,point,ease(along))
    }
    loft(paint,14,8,foot).name='ferrari458-arch-foot'
    loft(cavity,14,2,(along,t)=>{
      const p=foot(along,0);p[0]-=side*.018*t;return p
    }).name='ferrari458-arch-liner'
  }
  if(low)return
  loft(carbon,88,5,(along,t)=>{
    const p=lip(along,0),angle=Math.PI*along
    p[0]-=side*.012*t
    p[1]-=.0027*sine(t)*Math.sin(angle)
    p[2]+=.0027*sine(t)*Math.cos(angle)
    return p
  }).name='ferrari458-arch-hem'
}

export function italiaFoot({loft,strip,carbon,cavity,paint,screen,low},side,sill,start,end){
  const rail=(along,t)=>{
    const outer=sill(along,0),inner=flank(side,mix(start,end,along),.108,-.022)
    const p=lerp(outer,inner,t)
    p[1]-=.013*sine(t)+.006*(1-t)
    return p
  }
  loft(carbon,68,8,rail).name='ferrari458-sill-return'
  loft(carbon,68,3,(along,t)=>lerp(rail(along,0),sill(along,0),t)).name='ferrari458-sill-lip'
  strip(paint,t=>sill(t,.784),.0044,46).name='ferrari458-sill-ridge'
  // The bay cooling scoops are below the sill, just ahead of the rear
  // tyres. Their outer wall rises into the moulded fairing of the arch.
  const intake=(along,t,out=0)=>{
    const lip=sill(.764+.216*along,.119)
    const span=mix(.057,.192,ease(along))
    return [lip[0]-side*(.018+span*t),.078+.017*t+.014*along**3+out,lip[2]-.04*t*(1-along)]
  }
  loft(screen,18,7,intake).name='ferrari458-floor-cooling-inlet'
  for(const edge of [0,1]){
    loft(carbon,18,3,(u,t)=>lerp(intake(u,edge),intake(u,edge,.017),t)).name='ferrari458-floor-duct'
    loft(cavity,7,3,(v,t)=>intake(edge,v,.017*t)).name='ferrari458-floor-duct-end'
  }
  if(!low)for(const v of [.31,.69])strip(carbon,u=>intake(u,v,-.002),.002,14)
}

// A projected enamel emblem. It follows curved paint or an inclined vent
// panel without installing a font, texture or third-party CAD asset.
export function italiaSign({loft,strip},material,stamp){
  const horse=[
    [[.27,.10],[.39,.15],[.47,.31],[.53,.39],[.65,.46],[.67,.60],[.55,.67],[.50,.77]],
    [[.26,.06],[.32,.09],[.36,.15],[.22,.29],[.24,.31]],
    [[.38,.18],[.56,.29],[.54,.43],[.46,.49]],
    [[.52,.62],[.39,.72],[.38,.86],[.27,.93],[.39,.94]],
    [[.57,.65],[.64,.77],[.55,.92],[.44,.94]],
    [[.42,.42],[.24,.40],[.18,.56],[.15,.54]],
    [[.51,.38],[.37,.30],[.23,.37],[.19,.33]],
    [[.63,.54],[.76,.54],[.75,.35],[.88,.27],[.86,.19]],
    [[.64,.55],[.82,.48],[.85,.34],[.91,.32]]
  ]
  const body=(t,v)=>{
    const y=.123+.568*t
    const center=.346+.254*t+.024*sine(t*3)
    const width=.032+.071*sine(t)**.7+.044*sine(t*2)**2
    return stamp(center+width*(2*v-1),y)
  }
  loft(material,16,5,body).name='ferrari458-insignia'
  const p=stamp(.5,.5),q=stamp(.5,.57),size=Math.hypot(...p.map((v,i)=>v-q[i]))
  for(const path of horse){
    const curve=new T.CatmullRomCurve3(path.map(([u,v])=>new T.Vector3(...stamp(u,v))))
    strip(material,t=>curve.getPoint(t).toArray(),size*.336,13).name='ferrari458-insignia-line'
  }
}

export function italiaBadge(kit,side,project){
  const {loft,low,black,yellow,silver,enamel}=kit
  const crest=(u,v,raise=0)=>{
    const x=2*u-1,y=2*v-1
    const width=side ? .047*(1-.54*v**3-.43*v**8) : .024
    const curve=side ? .006*(x*x-.251)*(1-v) : .0014*y**8*x*x
    return project(x*width,(side ? .105 : .078)*(.5-v)+curve,raise)
  }
  for(const [material,scale,up] of [[silver,1,.0011],[black,.937,.0017],[yellow,.877,.0022]]){
    loft(material,12,14,(u,v)=>crest(.5+(u-.5)*scale,.5+(v-.5)*scale,up)).name='ferrari458-shield'
  }
  if(low)return
  const green=kit.green??=new T.MeshStandardMaterial({color:0x147644,metalness:.12,roughness:.31,side:T.DoubleSide})
  for(const [i,material] of [green,silver,enamel].entries()){
    loft(material,5,2,(u,v)=>crest(.089+.274*(i+u),.078+.069*v,.0028)).name='ferrari458-tricolore'
  }
  italiaSign(kit,black,(u,v)=>crest(.144+.713*u,.144+.648*v,.0032))
}

// Continue a decoration over the top of the fender, even when it crosses
// the vertical tangent between the deck and the side panel.
function surface(side,z,y,offset){
  const seam=belt(z)
  if(y<=seam)return flank(side,z,y,offset)
  let a=.79,b=1
  for(let i=0;i<14;i++){
    const mid=(a+b)*.5
    if(top(side,z,mid)[1]<y)b=mid
    else a=mid
  }
  const p=top(side,z,(a+b)*.5)
  p[0]+=side*offset;p[1]+=offset*ease((y-seam)/.079)
  return p
}

export function italiaDoor(kit,side){
  const {loft,strip,paint,black,carbon,cavity,silver,enamel,ellipsoid}=kit
  const pair=(points,name)=>{
    const path=new T.CatmullRomCurve3(points.map(([z,y])=>new T.Vector3(z,y,0)))
    strip(black,u=>{const v=path.getPoint(u);return surface(side,v.x,v.y,.0018)},.0021,56).name=name
  }
  const front=-.879,back=.409
  const start=[-.803,.238],end=[.207,.228]
  pair([start,[-.863,.249],[-.884,.364],[-.893,.557],[front,belt(front)]],'door-edge')
  pair([end,[.273,.251],[.346,.409],[.419,.587],[back,belt(back)]],'door-edge')
  pair([start,[-.477,.212],[-.012,.218],end],'door-sill')
  for(const [depth,along] of [[front,0],[back,.789]]){
    const [station,opening]=windowUV(along,1),landing=roof(side,station,1)[2]
    strip(black,t=>{
      const point=top(side,mix(depth,landing,ease(t)),mix(1,reach(station),t**1.82),.0015*t)
      const seam=pillar(side,station,1,.0019)
      const endPoint=top(side,landing,reach(station),.0015)
      for(let axis=0;axis<3;axis++)point[axis]+=(seam[axis]-endPoint[axis])*ease(t)
      point[0]+=side*.0018*(1-t)
      return point
    },.0021,22).name='door-shoulder'
    strip(black,t=>pillar(side,station,mix(1,opening,t),.0019),.0021,13).name='door-frame'
  }
  // The 458 pull is a tapered painted tongue with a black finger pocket
  // against the rear edge of the door. It sits directly on the swage.
  const handle=(u,v,push=0)=>{
    const mid=2*v-1
    const z=.251+.124*u+.012*mid-.011*mid**6*u**3
    const y=.638+.008*u+(.008+.039*ease(u))*mid
    return surface(side,z,y,.0029+push)
  }
  loft(cavity,19,12,handle).name='ferrari458-handle-recess'
  const grip=(u,v,under=0)=>handle(.014+.897*u,.037+.894*v,.002+sine(v)*(.004+.018*u)-.014*under*u)
  loft(paint,19,12,grip).name='ferrari458-door-pull'
  loft(carbon,19,6,(u,v)=>grip(u,v,1)).name='ferrari458-handle-return'
  for(const edge of [0,1]){
    loft(paint,19,3,(u,t)=>grip(u,edge,t)).name='ferrari458-handle-rim'
    loft(carbon,12,3,(v,t)=>grip(edge,v,t)).name='ferrari458-handle-seat'
  }
  if(side===-1){
    ellipsoid(silver,surface(side,.283,.57,.002),[.003,.009,.009]).name='ferrari458-lock'
    ellipsoid(black,surface(side,.283,.57,.004),[.002,.004,.0015])
  }
  italiaBadge(kit,side,(x,y,h)=>surface(side,-.982+.91*x,.706+y,h))
  const indicator=(angle,radius,rise)=>{
    const a=tau*angle
    return surface(side,-.939+.0135*radius*Math.cos(a),.592+.0135*radius*Math.sin(a),rise)
  }
  roundGrid(loft,silver,24,4,(u,v)=>indicator(u,v,.002+.004*sine(v)),true).name='ferrari458-marker-bezel'
  roundGrid(loft,kit.amber??=new T.MeshStandardMaterial({color:0xef8d1e,roughness:.146,metalness:.194,side:T.DoubleSide}),24,5,(u,v)=>indicator(u,.812*v,.004+.006*(1-v*v)),true).name='ferrari458-marker-lens'
  if(side===1){
    const filler=(u,scale=1,lift=.002)=>surface(side,1.046+.072*scale*Math.cos(tau*u),.801+.069*scale*Math.sin(tau*u),lift)
    strip(black,u=>filler(u),.0022,47).name='ferrari458-fuel-door'
    roundGrid(loft,paint,48,10,(u,v)=>filler(u,v*.974,.0013+.0009*(1-v*v)),true).name='ferrari458-filler'
  }
}

export function italiaButtress({loft,strip,paint,black,carbon,cavity,screen,low},side,shoulderVent){
  // The mouth sits above the gearbox oil coolers. Its forward edge dives
  // into the rear wing while the rear lip shadows the throat.
  const mouth=(u,v,raise=0)=>{
    const p=shoulderVent(u,v,raise)
    const depth=1.666+.15*u+.052*v**3-.052*u*v**4
    const outer=top(side,depth,.845)
    const inner=pillar(side,depth,.527)
    const vtx=lerp(inner,outer,v)
    p[0]=vtx[0];p[2]=vtx[2]
    p[1]=Math.max(p[1],vtx[1]+.001+raise)
    return p
  }
  const well=(u,v,h=0)=>{
    const p=mouth(.112+.812*u,.025+.948*v,h)
    p[1]+=.004+.008*ease(u)
    return p
  }
  loft(screen,20,28,well).name='ferrari458-side-intake'
  for(const end of [0,1]){
    loft(carbon,20,4,(u,t)=>well(u,end,.004*sine(t)-.016*t)).name='ferrari458-oil-duct'
    const lip=(v,t)=>{
      const p=well(end,v)
      const out=mouth(end,.025+.948*v,-.011)
      const point=lerp(p,out,t)
      point[1]+=(end ? .019 : .004)*sine(t)*sine(v)**.53
      return point
    }
    loft(paint,28,8,lip).name='ferrari458-intake-lip'
    if(!low)strip(black,v=>well(end,v),.0025,29)
  }
  if(!low){
    for(const v of [.199,.414,.629,.844])loft(cavity,13,2,(t,h)=>well(t,v,.001+.003*h)).name='ferrari458-duct-vane'
    strip(black,t=>pillar(side,mix(engineFront,engineBack,t),.012,.002),.0022,56).name='ferrari458-hatch-reveal'
  }
}

export function italiaGrille(kit,grille){
  const {loft,carbon,low,cavity,silver}=kit
  const shield=(u,v,h=0)=>grille((2*u-1)*(.176+.066*v),.031+.934*v,.005+.018*(1-v)**4+h)
  loft(cavity,20,10,shield).name='ferrari458-front-dam'
  loft(carbon,20,3,(u,t)=>shield(u,0,.005-.028*t)).name='ferrari458-front-dam-return'
  if(!low)italiaSign(kit,silver,(u,v)=>shield(.309+.382*u,.786-.623*v,.0046))
}

export function italiaHeatShield({loft,strip,low,carbon,silver,cavity},hatch){
  for(const side of [-1,1]){
    const panel=(u,t,lift=0)=>{
      const p=hatch(.053+.879*u,.5+side*(.397+.094*t))
      p[1]+=-.014-.015*sine(t)+lift
      return p
    }
    loft(carbon,32,8,panel).name='ferrari458-hatch-channel'
    if(low)continue
    strip(cavity,t=>panel(t,.99),.005,34).name='ferrari458-hatch-gasket'
    strip(silver,t=>panel(t,.074),.0016,34).name='ferrari458-hatch-rail'
    for(let i=0;i<6;i++)loft(cavity,6,2,(u,t)=>panel(.093+.101*i+.036*u+.025*t,.157+.727*t,.0016)).name='ferrari458-hatch-slot'
  }
  if(!low)marking(loft,silver,'FERRARI',(u,v)=>roof(u<.5?-1:1,1.964+.034*(v-.5),.637*Math.abs(u-.5),.005),.927)
}
