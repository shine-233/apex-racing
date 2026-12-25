import {Group} from 'three'
import {
  coachkit,steel,mix,hump,wave,ease,blend,liftingWing,ovalMirror,honeycomb,roadWindow,roadHandle,
  lampGlass,lampHousing,roadDuct,smokedPane,lightPipe,roundGrid,engineBank,sideDuct,marking
} from './coachkit.js'
import {carbonWeave} from './carbon-weave.js'
import {hybridCabin} from './hybrids.js'
import {
  bodySections,canopySections,crease,scallop,fascia,reach,windowUV,cowl,rearWall,lampUV
} from './laferrari-profile.js'

export function laferrari(config){
  const {parent,paint,black,glass,silver,white,low}=config
  const kit=coachkit(config,{
    body:bodySections,front:.301,back:.182,floor:.112,joinCorners:true,crease,scallop,fascia,
    opening:z=>low?0:mix(reach(z),.508*ease((1.72-z)/.071),ease((z-rearWall)/.076))*ease((z-cowl+.07)/.07),
    glazing:{windowUV,columns:62,rows:26,road:true,tinted:true,engineCover:true,sensors:false,
      frame:black,color:0x192f3a,opacity:.371,metalness:.313,roughness:.086},
    doorPanel:flanks(config)
  })
  const {carbon,cap,face,grate,cabin,tail}=kit
  if(!low)carbonWeave(carbon)
  glass.name='laferrari-laminated-glass'
  parent.userData.glazing=glass
  const ruby=steel(0x770b18,.441,.134),alloy=steel(0xa7998f,.78,.247),lemon=steel(0xffc51c,.442,.244)
  const bands=[[-1.25,-1.118,black],[-1.118,-.302,glass],[-.302,.591,carbon],[.591,1.748,glass],[1.748,1.841,black]]
  const {roof,pillar,doorJoints}=cabin(canopySections,bands,z=>.187*hump((z+1.11)*2.36)-.078*hump((z-1.219)*2.92),reach,.052)
  roadWindow(config,windowUV,62,26).frame(kit,pillar)
  noseAssembly(config,kit,lemon)
  // Share the pair of fender crests, including white enamel independent
  // of the dimmable headlight lenses.
  const stripes=low?null:[steel(0x117141,.27,.31),steel(0xf1f2ec,.22,.31),steel(0xa70e18,.312,.239)]
  for(const side of [-1,1])doorAndMirror(config,kit,side,roof,pillar,doorJoints,lemon,stripes)
  powertrain(config,kit,roof,alloy)
  ferrariTail(config,kit,ruby,alloy)
  diffuserFlaps(parent,kit,low)
  const lip=(u,v)=>{
    const x=2*u-1
    return cap(x<0?-1:1,mix(tail-.221+.047*x**8,tail-.008,v),Math.abs(x)*.725,.008+.019*v+.004*wave(v))
  }
  liftingWing(config,kit,lip,{rise:.085,angle:.268,start:97,spacing:.291,edge:paint,light:[.006,.406],incidence:(brake,steer,lowDrag)=>brake?1:.41*lowDrag})
  kit.showPlate((u,v)=>face(1,(u-.5)*.521,.351+.12*v,.121),grate,.007)
  if(!low)hybridCabin(kit,{spider:false,cowl,rearWall,roof,pillar,black,silver,white,lemon})
}

// The inlet replaces a section of the door skin. Its front wall winds in
// toward the sill while the upper return becomes the shoulder of the wing.
function flanks({paint,low}){
  const screen=low?steel(0x06080d,.1,.81):honeycomb(92,'zy')
  const liner=steel(0x15181e,.423,.28)
  liner.userData.panelFollower=true
  if(!low)carbonWeave(liner)
  screen.userData.panelFollower=true
  return ({side,start,end,deck,wall,floor,grid})=>{
    const edge=(u,v)=>{
      const z=mix(start,end,u)
      return wall(side,z,mix(floor,deck(z,1),v))
    }
    const a=.606,b=.973,c=low?2/15:5/40,d=low?14/15:37/40
    const outer=(u,v)=>edge(mix(a,b,u),mix(c,d,v))
    const strip=(l,r,base,top,cols,rows)=>grid(paint,cols,rows,(u,v)=>edge(mix(l,r,u),mix(base,top,v)))
    strip(0,a,0,1,57,40).name='flank-mount'
    strip(b,1,0,1,6,40)
    strip(a,b,0,c,36,5)
    strip(a,b,d,1,36,3)
    // coachkit supplies the skin callback before it returns the trim tools.
    // Build all four returns directly against the same rim and mesh coordinates.
    const mouth=(u,v,t)=>{
      const s=.5+(u-.5)*(.78+.22*t),r=.5+(v-.5)*(.79+.21*t)
      const leading=.302+.099*r+.029*wave(r)
      const trailing=.827-.106*(1-r)**3-.061*r**5
      const z=mix(leading,trailing,s)
      const y=mix(.212+.181*s**1.6,.624+.055*s-.061*s**6,r)
      return wall(side,z,y,.016+.018*s-.111*(1-t))
    }
    grid(screen,36,32,(u,v)=>mouth(u,v,0)).name='laferrari-intake-screen'
    for(const vertical of [true,false])for(const limit of [0,1]){
      const boundary=(surface,t,depth)=>vertical?surface(limit,t,depth):surface(t,limit,depth)
      grid(liner,vertical?32:36,8,(t,depth)=>boundary(mouth,t,depth)).name='laferrari-intake-lining'
      grid(paint,vertical?32:36,11,(t,s)=>{
        const point=blend(boundary(mouth,t,1),boundary(outer,t),s)
        point[0]+=side*.013*wave(s)*wave(t)
        return point
      }).name='laferrari-intake-return'
    }
  }
}

function doorAndMirror(config,kit,side,roof,pillar,doorJoints,lemon,stripes){
  const {paint,black,glass,low}=config
  const {grid,trim,wall,cap,carbon,grate,border}=kit
  const pane=(u,v)=>pillar(side,...windowUV(u,v),low?.011:0)
  smokedPane(grid(glass,62,26,pane),low,true)
  border(black,.009,pane,50,23)
  trim(carbon,.016,u=>roof(side,mix(-1.085,.592,u),.991,.002),56)
  trim(black,.005,u=>roof(side,mix(-1.098,-.303,u),.949,.003),37)
  if(!low){
    trim(black,.0027,u=>roof(side,-.301+.763*u,.471+.035*wave(u),.002),31)
    trim(black,.0027,u=>roof(side,.462-.135*ease(u),.471+.529*u,.002),22)
  }
  // The two concave sides of each mirror stalk meet along a swept edge.
  const anchor=pane(.139,.964),end=[side*.993,.87,-.641]
  const arm=(u,v,face)=>{
    const point=blend(anchor,end,u)
    const chord=.065-.025*wave(u)
    point[0]+=side*face*(.003+.007*wave(v))
    point[1]+=.018*v-.056*wave(u)+face*.004*wave(v)
    point[2]+=chord*(v-.5)+.024*wave(u)
    return point
  }
  for(const sign of [-1,1])grid(carbon,25,7,(u,v)=>arm(u,v,sign)).name='laferrari-mirror-arm'
  for(const edge of [0,1])grid(carbon,25,3,(u,v)=>arm(u,edge,2*v-1))
  ovalMirror(kit,config,side,paint,anchor,[side*1.026,.894,-.634],[side*1.027,.89,-.555],
    [.114,.05,.071],[.103,.041],{elbow:arm(.5,.5,0),support:end,sweep:.258})
  const sill=z=>.195+.055*(z+.84)**2
  doorJoints(side,sill,[[-.804,-.782,-1.031,-.023],[.145,.172,.662,.004]])
  roadHandle(config,kit,wall,side,.026,.615,.121,paint,'flush')
  const sillBlade=(u,v)=>{
    const z=-.875+1.636*u
    return wall(side,z,.144+.036*u+v*(.043+.082*u**3),.009+.017*wave(v)*wave(u))
  }
  grid(carbon,58,9,sillBlade).name='laferrari-sill'
  trim(paint,.005,u=>sillBlade(u,1),48)
  const shield=(u,v)=>wall(side,-.876+.075*(u-.5)*(.12+.88*v**.43),.591+.081*v+.009*wave(u)*v,.006)
  grid(lemon,16,13,shield)
  border(grate,.0017,shield,14,11)
  if(!low){
    stripes.forEach((finish,i)=>grid(finish,6,3,(u,v)=>{
      const point=shield(.058+.294*(i+u),.878+.086*v)
      point[0]+=side*.0016
      return point
    }))
    trim(black,.0023,u=>cap(side,mix(-2.177,-1.11,u),.321+.283*u+.038*wave(u),.0028),48)
  }
}

function noseAssembly({paint,black,silver,white,low},kit,lemon){
  const {cap,face,grid,trim,grate,carbon,inlet,lens,border,headlamp}=kit
  const radiator=low?inlet:honeycomb(71)
  const cover=low?null:lampGlass(0xc6def5,.124)
  const vent=(u,v,h=0)=>{
    const span=2*u-1,z=-2.039+.487*v+.048*span**4
    return cap(span<0?-1:1,z,Math.abs(span)*(.136+.123*v),.005+h)
  }
  grid(inlet,44,23,vent).name='laferrari-hood-duct'
  const bridge=(u,v)=>vent(u,.235+.765*v,.039*(1-v)**2+.002)
  grid(paint,44,24,bridge)
  grid(carbon,44,7,(u,v)=>blend(vent(u,.235),bridge(u,0),v))
  trim(paint,.004,u=>bridge(u,0),36)
  for(const edge of [0,1])grid(paint,30,8,(u,v)=>blend(bridge(edge,u),vent(edge,.235+.765*u,-.009),v))
  const badge=(u,v,lift=0)=>cap(u<.5?1:-1,-2.271+.061*v,Math.abs(2*u-1)*.024,.008+lift)
  grid(lemon,10,12,badge)
  border(grate,.0018,badge,9,9)
  if(!low)marking(grid,black,'F',(u,v)=>badge(.74-.48*u,.761-.525*v,.0018))
  for(const side of [-1,1]){
    const intake=(u,v,push=0)=>{
      const inner=.035+.058*v**4,outer=.896-.142*v-.041*v**7
      const y=.133+.013*u+v*(.178+.067*u-.011*u**8)
      return face(-1,side*mix(inner,outer,u),y,.012+push)
    }
    roadDuct(kit,radiator,intake,49,21,.019,.038,.059,carbon,grate)
    const diverter=(u,v)=>intake(.644+.065*v+u*(.183-.107*v),v,.016+.039*wave(u))
    grid(carbon,19,25,diverter).name='laferrari-radiator-fin'
    trim(grate,.004,v=>diverter(.51,v),23)
    trim(paint,.012,u=>intake(u,0,.033),43)
    trim(paint,.009,v=>intake(0,v,.02),25)
    const splitter=(u,v)=>{
      const p=intake(u,.218+.082*u,.024+.054*v)
      p[1]+=.012*v**2
      return p
    }
    grid(carbon,45,8,splitter).name='laferrari-front-blade'
    trim(carbon,.008,u=>splitter(u,1),42)
    const lamp=(u,v,rise=0)=>{
      return cap(side,...lampUV(u,v),.006+rise)
    }
    grid(lens,68,21,lamp).name='laferrari-head-bed'
    border(black,.0055,lamp,61,15)
    if(!low){
      const lensTop=(u,v)=>lamp(u,v,.005+.032*ease(u/.096)*ease((1-u)/.062)+.005*wave(u)*wave(v))
      lampHousing(kit,'laferrari-head',82,21,cover,lensTop,(u,v)=>lamp(u,v,-.018),{frame:grate,bead:.002})
    }
    const projector=(around,r,lift=0)=>{
      const angle=2*Math.PI*around,u=.158+.078*r*Math.sin(angle)
      return lamp(u,.471+.328*r*Math.cos(angle)+.478*(.158-u),.011+lift)
    }
    headlamp(projector,white,false,low?0:.015)
    trim(silver,.008,u=>lamp(.262+.705*u,.677,.009),40)
    if(low)trim(white,.0065,u=>lamp(.28+.661*u,.683,.015),35)
    else for(let i=0;i<11;i++){
      const diode=(u,v)=>lamp(.276+.062*i+.037*u,.59+.154*v,.016+.002*wave(v))
      grid(white,5,4,diode).name='laferrari-daylight'
      trim(grate,.0018,v=>diode(0,v),4)
    }
  }
}

function powertrain({paint,black,silver,low},kit,roof,alloy){
  const {cap,grid,trim,border,carbon,inlet,grate,path}=kit
  const plenums=steel(0xb3211b,.248,.396),heat=steel(0x514844,.772,.331)
  const mesh=low?inlet:honeycomb(99,'xz')
  const scoop=(u,v)=>{
    const span=2*u-1
    return roof(span<0?-1:1,.462+.349*v,Math.abs(span)*(.205+.087*v),.004+.019*(1-v)*wave(u))
  }
  grid(carbon,32,13,scoop)
  grid(inlet,32,5,(u,v)=>{
    const p=scoop(u,0)
    p[1]-=.032*v
    return p
  })
  trim(carbon,.005,u=>scoop(u,0),32)
  for(const side of [-1,1]){
    const buttress=(u,v)=>{
      const outer=.993,inner=.879-.244*u
      return roof(side,.604+1.133*u,mix(inner,outer,v),.004+.013*wave(v)*wave(u))
    }
    grid(carbon,54,12,buttress).name='laferrari-buttress'
    trim(grate,.004,u=>buttress(u,0),52)
    const rim=(u,v,t=1)=>{
      const across=.5+(v-.5)*(.799+.201*t)
      const z=1.095+.719*u-.126*across+.062*(2*across-1)**4
      return cap(side,z,.618+.028*u+across*(.226-.076*u),.006+t*(.009+.05*wave(across)*(1-u)**2))
    }
    const lip=(point,edge,vertical,u,t)=>{
      const start=vertical?edge:u,r=vertical?u:edge
      const base=rim(1.137*start-.079,1.22*r-.11,0)
      base[1]-=.016
      return blend(point,base,t)
    }
    sideDuct(kit,'laferrari-shoulder-',47,15,mesh,rim,lip,()=>paint,carbon)
    for(let rib=0;rib<3;rib++){
      const louvre=(u,v)=>rim(.23+.224*rib+.109*v,.052+.896*u,.855-.574*v)
      grid(carbon,21,6,louvre).name='laferrari-rear-louvre'
      trim(grate,.003,u=>louvre(u,0),21)
    }
    const bay=(u,v,lift=0)=>{
      const z=.662+1.021*u
      return roof(side,z,.034+v*(.835-.235*u),(low?.007:-.083)+lift)
    }
    grid(inlet,48,16,bay).name='laferrari-engine-bed'
    border(carbon,.009,bay,42,13)
    if(low){
      grid(plenums,24,8,(u,v)=>bay(.104+.76*u,.354+.314*v,.009+.011*wave(v)))
      continue
    }
    for(const edge of [0,1]){
      grid(carbon,46,6,(u,v)=>bay(u,edge,.079*v))
      grid(grate,17,6,(u,v)=>bay(edge,u,.079*v))
    }
    grid(carbon,43,4,(u,v)=>roof(side,.599+1.138*u,.035*v,-.004))
    // Six inlet trumpets per bank. The tops follow the glass curvature
    // with clearance for the runner bands and the plug harness.
    engineBank(kit,(u,v,h)=>bay(.05+.838*u,v,h),{
      count:6,cover:plenums,alloy:silver,wire:heat,lettering:'FERRARI',side
    })
    const pipe=[bay(.818,.566,.035),bay(.931,.568,.039),bay(.92,.831,.037),bay(.803,.885,.023)]
    path(carbon,.031,pipe,25)
    for(const [i,j] of [[0,1],[2,3]])trim(alloy,.032,u=>blend(pipe[i],pipe[j],.12+.11*u),5)
    const harness=(u,v)=>bay(.905+.048*v,.024+.449*u,.023+.019*wave(u))
    grid(heat,21,6,harness).name='laferrari-engine-brace'
    trim(black,.003,u=>harness(u,.512),21)
  }
}

// The diffuser flaps share one transverse pivot. The mesh and pivot stay
// in model coordinates until sculpt() has scaled the rear overhang.
function bindDiffuser([{hinge}]){
  let previous,position=0
  return (speed,steer,brake,clock)=>{
    const flow=ease((Math.abs(speed)*3.6-65)/75)
    const target=flow*(brake?-.28:.174-.213*ease(Math.abs(steer)*4.5))
    const dt=clock-previous
    position=dt>0&&dt<.24?mix(position,target,1-Math.exp(-dt*14)):target
    previous=clock
    if(hinge.rotation.x!==position)hinge.rotation.x=position
  }
}

function diffuserFlaps(parent,kit,low){
  const {face,grid,carbon,border,trim,grate}=kit
  const origin=face(1,0,.166,.064),hinge=new Group()
  hinge.name='laferrari-diffuser-flaps'
  const first=parent.children.length
  for(const sign of [-1,1]){
    const blade=(u,v,h=0)=>{
      const x=.17+.349*u+.017*v
      return [sign*x,.166+.019*v+.008*wave(v)-h,origin[2]+.083*v-.008*(2*u-1)**6]
    }
    grid(carbon,27,10,blade).name='laferrari-diffuser-airfoil'
    border(grate,.0045,blade,26,8)
    if(!low){
      grid(carbon,27,10,(u,v)=>blade(u,v,.007+.005*wave(v)))
      for(const e of [0,1])grid(carbon,9,3,(v,t)=>blade(e,v,t*(.007+.005*wave(v))))
    }
    trim(grate,.007,u=>blade(u,0),25)
  }
  const panels=[{hinge}],parts=parent.children.slice(first)
  parent.userData.cornerAero={
    panels,bind:bindDiffuser,update:bindDiffuser(panels),
    mount({fixed,rear}){
      hinge.position.set(0,origin[1],fixed+(origin[2]-fixed)*rear)
      for(const part of parts){
        part.position.sub(hinge.position)
        hinge.add(part)
      }
      parent.add(hinge)
      parts.length=0
    }
  }
}

function ferrariTail({low,paint,red,silver,black},{face,wall,grid,trim,oval,carbon,inlet,lens,grate,border,outlet},ruby,alloy){
  const garnet=low?null:lampGlass(0xdc1931,.149)
  const mesh=low?inlet:honeycomb(63),titanium=steel(0x726759,0.739,0.244)
  const backbone=(along,ratio,push=0)=>face(1,(along*2-1)*(0.059+0.047*ratio**2),0.141+0.588*ratio,0.099+push+0.016*wave(along))
  grid(paint,24,42,backbone)
  const rainLamp=(along,ratio,push=0)=>face(1,(along-0.5)*0.107,0.117+0.162*ratio,0.128+push)
  grid(inlet,14,12,rainLamp);border(carbon,0.008,rainLamp)
  for(let row=0;row<5;row++)for(let col=0;col<3;col++)oval(red,rainLamp(0.215+0.284*col,0.127+0.187*row,0.005),[0.009,0.009,0.006])
  for(const side of [-1,1]){
    const grille=(along,ratio)=>face(1,side*along*(0.841-0.102*ratio),mix(0.434+0.013*along,0.649+0.041*along**3,ratio),0.009)
    grid(mesh,46,13,grille);border(carbon,0.007,grille,41,12)
    const diffuser=(along,ratio,push=0)=>face(1,side*along*(0.946-0.094*ratio**5-0.041*(1-ratio)**7),mix(0.127,0.463+0.017*along,ratio),0.012+push)
    grid(inlet,57,21,diffuser)
    const shelf=(along,ratio)=>diffuser(along,0.697+0.303*ratio,0.057-0.052*ratio**3)
    grid(carbon,47,11,shelf);trim(grate,0.005,along=>shelf(along,0),39)
    trim(ruby,0.012,along=>diffuser(0.426+0.226*along,0.753,0.066),19)
    const tunnel=(along,ratio,push=0)=>{
      const outer=0.664-0.061*ratio-0.028*ratio**10
      return face(1,side*mix(0.197+0.021*ratio**7,outer,along),0.082+0.244*ratio+0.009*along,0.038+push)
    }
    grid(inlet,42,11,tunnel)
    for(const edge of [0,1]){
      grid(carbon,13,8,(along,ratio)=>tunnel(edge,along,0.063*ratio))
      trim(grate,0.008,ratio=>tunnel(edge,ratio,0.063),21)
    }
    grid(carbon,31,8,(along,ratio)=>tunnel(along,1,0.063*ratio))
    trim(grate,0.007,along=>tunnel(along,1,0.063),29)
    trim(carbon,0.009,along=>tunnel(along,0.127,0.041),29)
    const center=face(1,side*0.822,0.687,0.053)
    const ring=(around,ratio,push=0)=>{
      const angle=around*2*Math.PI,east=0.104*ratio*Math.cos(angle),height=0.104*ratio*Math.sin(angle)
      return [center[0]+side*east,center[1]+height,center[2]-0.382*east+0.149*height+push]
    }
    roundGrid(grid,black,64,9,(around,ratio)=>ring(around,1.116*ratio),true);trim(carbon,0.009,around=>ring(around,1.102),53)
    roundGrid(grid,ruby,72,12,(around,ratio)=>ring(around,ratio,0.008+0.017*wave(ratio)),true)
    if(!low){
      const cover=(around,ratio)=>ring(around,ratio*1.024,.032+.018*(1-ratio**2))
      const seat=(around,ratio)=>face(1,side*(.803+.099*ratio*Math.cos(2*Math.PI*around)),.677+.094*ratio*Math.sin(2*Math.PI*around),-.013)
      lampHousing({grid,trim,carbon},'laferrari-tail',86,24,garnet,cover,seat,{frame:grate,bead:.002,round:true})
    }
    if(low)trim(red,.012,around=>ring(around,.849,.023),57)
    else lightPipe(grid,red,96,(around,radial,reach)=>ring(around,.849+.114*radial,.024+.008*reach),{loop:true})
    trim(alloy,0.006,around=>ring(around,0.531,0.027),49)
    roundGrid(grid,lens,54,9,(around,ratio)=>ring(around,0.498*ratio,0.028+0.009*(1-ratio**2)),true)
    trim(silver,0.0024,around=>ring(around,0.397,0.036),39)
    if(!low)for(let prism=0;prism<24;prism++){
      grid(ruby,4,5,(along,ratio)=>ring((prism+0.172+0.694*along)/24,0.614+0.318*ratio,0.021+0.007*wave(along)))
    }
    for(const across of [0.701,0.838]){
      const mouth=face(1,side*across,0.232+0.089*(across-0.701),0.091)
      outlet(mouth,.052,.052,silver,[titanium,alloy,silver],across>.8?.217:.184)
      if(!low)for(let hole=0;hole<18;hole++)roundGrid(grid,black,8,2,(around,ratio)=>{
        const angle=hole*Math.PI/9+0.059*ratio*Math.cos(2*Math.PI*around)
        const radius=0.049+0.0018*ratio*Math.sin(2*Math.PI*around)
        return [mouth[0]+radius*Math.cos(angle),mouth[1]+radius*Math.sin(angle),mouth[2]+0.005]
      },true)
    }
    trim(black,0.003,along=>wall(side,1.786+0.565*along,0.641+0.082*along,0.004),26)
  }
}
