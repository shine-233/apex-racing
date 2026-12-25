import * as T from 'three'
import {aperture,coachTools,marking,ovalMirror,sillTray,steel,windscreenArms,roadScreen,roadWindow,coveredProjector,panelGrid,roundGrid,honeycomb,stitchQuarter,smokedPane} from './coachkit.js'
import {carbonWeave} from './carbon-weave.js'
import {cowl,firewall,floor,nose,tail,frontGlass,header,roofEnd,engineFront,engineBack,table,halfWidth,sweep,deckLevel,top,belt,flank,roof,pillar,windowUV,opening,lampUV} from './ferrari458-profile.js'
import {italiaArch,italiaDoor,italiaFoot,italiaButtress,italiaBadge,italiaGrille,italiaSign,italiaHeatShield} from './ferrari458-detail.js'

const mix=(start,finish,amount)=>start+(finish-start)*amount
const clamp=value=>Math.max(0,Math.min(1,value))
const ease=value=>clamp(value)**2*(3-2*clamp(value))
const hump=value=>Math.exp(-value*value)
const wave=value=>Math.sin(Math.PI*value)
const around=value=>2*Math.PI*value
const vec=coords=>new T.Vector3(...coords)
const series=(count,fn)=>Array.from({length:count+1},(_,index)=>fn(index/count))
const blend=(first,last,ratio)=>first.map((value,index)=>mix(value,last[index],ratio))

// Adjacent pieces have independent tessellation in z but share the same
// cross-section. Keep the reflected highlight continuous at each join.
function joinLofts(first,last){
  if(!first)return
  const a=first.geometry,b=last.geometry
  const from=a.attributes.normal,to=b.attributes.normal
  const row=a.userData.gridColumns,stride=b.userData.gridColumns
  const n=new T.Vector3(),m=new T.Vector3()
  for(let i=row-1,j=0;i<from.count;i+=row,j+=stride){
    n.fromBufferAttribute(from,i).add(m.fromBufferAttribute(to,j)).normalize()
    from.setXYZ(i,n.x,n.y,n.z);to.setXYZ(j,n.x,n.y,n.z)
  }
}

export function ferrari458({parent,car,paint,black,glass,silver,red,white,low}){
  const tools=coachTools({parent,silver,low})
  parent.userData.glazing=glass
  glass.name='458-laminated-glass'
  glass.userData.glassLayer={transmission:.72,ior:1.48,thickness:.004,tint:0x25373d}
  if(!low){
    glass.transparent=true;glass.opacity=.351;glass.depthWrite=false;glass.forceSinglePass=true
    glass.metalness=.31;glass.roughness=.081;glass.color.set(0x25373d)
    // Solid lacquer with a narrow clearcoat lobe. The colour remains
    // editable through the garage's original paint instance.
    paint.metalness=.245;paint.roughness=.233;paint.clearcoat=.64;paint.clearcoatRoughness=.097
  }
  const chassis=parent.children.find(mesh=>mesh.geometry?.type==='BoxGeometry'&&mesh.geometry.parameters.depth>4)
  const frontInside=0.535
  if(chassis){chassis.scale.z=0.89;chassis.scale.x=2*frontInside/chassis.geometry.parameters.width;chassis.position.y=0.127}
  const axle=car.base/2,frontRadius=car.wheels?.[0]?.[2]??.336,rearRadius=car.wheels?.[1]?.[2]??.357
  const frontArch=frontRadius+.039,rearArch=rearRadius+.036
  const doorStart=-axle+frontArch,doorEnd=axle-rearArch
  const dark=(color,metalness,roughness)=>new T.MeshStandardMaterial({color,metalness,roughness,side:T.DoubleSide})
  const {carbon}=tools,cavity=dark(0x040506,0.05,0.92),lamp=dark(0x253137,0.66,0.145)
  carbon.color.set(0x202329);carbon.roughness=.32
  if(!low)carbonWeave(carbon)
  const enamel=dark(0xb9080e,0.35,0.238),yellow=dark(0xffbf05,0.17,0.233)
  carbon.userData.weave={scale:330,axis:'xz',clearcoat:.18}
  carbon.userData.finishLayer={type:'twill-carbon',clearcoat:.18,roughness:.32}
  cavity.userData.finishLayer={type:'cavity',absorption:.92}
  const add=(material,geometry,center)=>{
    const mesh=new T.Mesh(geometry,material)
    if(center)mesh.position.set(...center)
    parent.add(mesh);return mesh
  }
  const loft=(material,cols,rows,sample,reverse=false)=>{
    const width=low?Math.max(1,Math.round(cols*.36)):cols,height=low?Math.max(1,Math.round(rows*.36)):rows
    return add(material,panelGrid(width,height,sample,reverse))
  }
  const wire=(material,points,radius,count=16)=>{
    const straight=points.length===2
    const path=straight?new T.LineCurve3(...points.map(vec)):new T.CatmullRomCurve3(points.map(vec))
    return add(material,new T.TubeGeometry(path,straight?1:low?Math.max(3,Math.round(count/3)):count,radius,low?4:radius<0.005?5:8,false))
  }
  const strip=(material,sample,radius,count=21)=>wire(material,series(count,sample),radius,count)
  const ellipsoid=(material,position,size,rows=7)=>{
    const mesh=add(material,new T.SphereGeometry(1,12,rows))
    mesh.position.set(...position);mesh.scale.set(...size);return mesh
  }
  const block=(material,position,size)=>{
    const mesh=add(material,new T.BoxGeometry(...size));mesh.position.set(...position);return mesh
  }
  if(!low)parent.userData.bonnet={nose,cap:top,widthAt:halfWidth,opening}
  // Scuff shaders already drive panel motion, including on the low shell.
  delete carbon.userData.panelFollower
  carbon.userData.trimScuffs=true;cavity.userData.panelFollower=true
  carbon.name='458-satin-carbon';cavity.name='458-duct-shadow';lamp.name='458-optic-graphite'
  enamel.name='458-intake-red';yellow.name='458-badge-enamel'
  const meshwork=low?cavity:honeycomb(98,'xy')
  const screen=low?cavity:honeycomb(104,'xz')
  const kit={...tools,loft,strip,wire,ellipsoid,block,add,parent,car,silver,black,paint,glass,red,white,low,carbon,cavity,lamp,enamel,yellow,meshwork,screen}
  const shoulder=(mesh,side,depthAt,last)=>{
    const {attributes:{normal},userData:{gridColumns:stride}}=mesh.geometry
    const base=last?normal.count-stride:0
    for(let i=0;i<stride;i++){
      const z=depthAt(i/(stride-1)),a=Math.max(nose,z-.001),b=Math.min(tail,z+.001)
      const dx=halfWidth(b)-halfWidth(a),dz=sweep(b,1)-sweep(a,1)
      const length=Math.hypot(dx,dz)
      normal.setXYZ(base+i,dz/length,0,-side*dx/length)
    }
  }
  const frames=roadWindow({black,low},windowUV,66,30)
  frames.frame(tools,pillar)
  const endPost=windowUV(0.789,1)[0]
  const noseReturns=new Map(),tailReturns=new Map()
  for(const side of [-1,1]){
    let priorDeck,priorRoof
    // Each strip shares its stations with its neighbour. Only the body
    // side of the cockpit is painted, leaving a real interior opening.
    for(const [start,end,cols] of [[nose,-axle-frontArch,40],[-axle-frontArch,doorStart,44],[doorStart,doorEnd,102],[doorEnd,axle+rearArch,46],[axle+rearArch,tail,26]]){
      const station=t=>mix(start,end,t)
      const deck=loft(paint,cols,54,(along,t)=>{
        const z=station(along),inside=low?0:opening(z)
        return top(side,z,mix(inside,1,1-(1-t)**1.87))
      })
      deck.name='coach-deck'
      shoulder(deck,side,station,true)
      joinLofts(priorDeck,deck)
      priorDeck=deck
      if(start===doorEnd||end===doorStart)continue
      const wall=loft(paint,cols,start===doorStart?46:start===nose?42:91,(along,t)=>{
        const z=station(along)
        return flank(side,z,mix(belt(z),floor,t))
      })
      wall.name=start===doorStart?'ferrari458-door-skin':'ferrari458-bumper-return'
      shoulder(wall,side,station,false)
      if(start===nose)noseReturns.set(side,wall)
      if(end===tail)tailReturns.set(side,wall)
    }
    sillTray(tools,carbon,tools.grate,side,flank,floor,doorStart,doorEnd,low)
    for(const end of [-1,1]){
      const center=end*axle,arch=end<0?frontArch:rearArch,level=end<0?frontRadius:rearRadius
      const inside=end<0?frontInside:0.558
      const height=(ratio,offset=0)=>level+(arch+offset)*wave(ratio)+(end<0?0.018*ease(wave(ratio)/0.65):0)
      const wheelArc=(ratio,offset=0,push=0)=>flank(side,center-(arch+offset)*Math.cos(Math.PI*ratio),height(ratio,offset),push)
      const fender=loft(paint,88,16,(along,ratio)=>{
        const depth=center-arch*Math.cos(Math.PI*along)
        return flank(side,depth,mix(belt(depth),height(along),ratio))
      })
      fender.name='wheel-fender'
      shoulder(fender,side,t=>center-arch*Math.cos(Math.PI*t),false)
      const lip=(along,ratio)=>wheelArc(along,(.029-.009*wave(along))*ratio,.0083-.0076*ease(ratio)+.0016*wave(2*ratio))
      loft(paint,88,8,lip).name='wheel-lip'
      italiaArch(kit,side,end,center,level,arch,lip)
      const liner=(along,ratio)=>{
        const point=lip(along,0)
        point[0]=mix(point[0],side*inside,ratio)
        const ceiling=deckLevel(point[2],Math.abs(point[0])/halfWidth(point[2]))-0.009
        point[1]+=Math.min(0.069*wave(along)**0.57,ceiling-point[1])*ease(ratio/0.061)
        return point
      }
      loft(cavity,88,18,(along,ratio)=>liner(along,ratio**2.35)).name='wheel-liner'
      loft(cavity,88,3,(along,ratio)=>{
        const point=liner(along,1)
        point[1]=mix(0.102,point[1],ratio)
        return point
      }).name='wheel-back'
      // The rotating disc and fixed caliper both belong to the wheel pivot.
      // Only the liner and arch stay on the sprung body when the wheel steers.
      for(const edge of [-1,1]){
        const depth=center+arch*edge
        loft(cavity,18,6,(along,ratio)=>{
          const point=flank(side,depth,mix(floor,level,ratio),0.0083*ratio)
          point[0]=mix(point[0],side*inside,along**2.35)
          return point
        }).name='wheel-throat'
        wire(paint,[flank(side,depth,floor),flank(side,depth,level)],0.008)
      }
    }
    for(const [start,end,material] of [[-1.226,frontGlass,carbon],[frontGlass,header,glass],[header,-.167,black],[-.167,roofEnd,paint],[roofEnd,engineFront,black],[engineBack,1.873,black],[1.873,2.062,paint]]){
      const panel=loft(material,Math.max(4,Math.ceil((end-start)*50)),27,(along,t)=>roof(side,mix(start,end,along),t))
      if(material===glass)smokedPane(panel,low)
      panel.name=material===glass?'ferrari458-windscreen':material===black?'ferrari458-glazing-border':'ferrari458-roof'
      joinLofts(priorRoof,panel)
      priorRoof=end===engineFront?undefined:panel
    }
    if(low)loft(paint,110,23,(along,ratio)=>pillar(side,mix(-1.226,2.062,along),ratio))
    else aperture(loft,paint,(along,ratio)=>[mix(-1.226,2.062,along),ratio],windowUV,(depth,ratio)=>pillar(side,depth,ratio),66,30)
    const pane=(along,height)=>pillar(side,...windowUV(along,height),low ? .006 : 0)
    const sideGlass=loft(glass,66,30,pane)
    smokedPane(sideGlass,low,true)
    sideGlass.name='ferrari458-side-glass'
    for(const boundary of [0,1]){
      strip(black,along=>pane(along,boundary),boundary ? .008 : .009,56).name='ferrari458-window-seal'
      strip(black,ratio=>pane(boundary,ratio),.009,36).name='ferrari458-window-seal'
    }
    frames.post(tools,pillar,side,windowUV(.945,0)[0],endPost,.025)
    strip(black,ratio=>roof(side,mix(frontGlass,header,ratio),1),.009,38).name='ferrari458-windscreen-seal'
    strip(black,ratio=>roof(side,mix(engineFront,engineBack,ratio),1),.011,44).name='ferrari458-hatch-seal'
    const sill=(along,across)=>{
      const depth=mix(doorStart,doorEnd,along)
      const tip=ease((along-.634)/.366),height=.101+.019*wave(along)+(.109+.167*tip+.029*(1-along)**6)*across
      const point=flank(side,depth,height)
      const edge=.899+.014*wave(along)+.039*tip+.015*(1-along)**6
      point[0]=side*mix(edge+.019*wave(across),Math.abs(point[0])-.003,across**3)
      return point
    }
    loft(paint,68,17,sill).name='ferrari458-keel'
    italiaFoot(kit,side,sill,doorStart,doorEnd)
    const shoulderVent=(along,across,rise=0)=>{
      const depth=mix(1.665+.056*across**3,1.847-.021*across**4,along)
      const ratio=mix(.438+.071*(1-along)**3,.852-.055*(1-along)**2,across)
      return top(side,depth,ratio,rise+.004+.027*ease((.664-ratio)/.209))
    }
    italiaButtress(kit,side,shoulderVent)
    if(!low)italiaDoor(kit,side)
    const stalk=[pillar(side,-0.727,0.844),[side*0.832,0.774,-0.569],[side*0.925,0.862,-0.507]]
    ovalMirror(tools,{parent,silver,low},side,paint,stalk[0],[side*0.958,0.891,-0.518],[side*0.956,0.89,-0.428],[0.116,0.055,0.082],[0.094,0.042],{elbow:stalk[1],support:stalk[2],sweep:0.221})
    wire(carbon,stalk,0.022,18)
  }
  const hatch=(along,across)=>roof(Math.sign(across-.5)||1,mix(engineFront,engineBack,along),Math.abs(across*2-1))
  const cover=loft(glass,59,54,hatch)
  smokedPane(cover,low,true)
  cover.name='ferrari458-engine-cover'
  const bay=(along,across)=>{
    const point=hatch(along,across)
    point[1]-=0.016+0.226*wave(along)**0.62*wave(across)**0.43
    return point
  }
  loft(cavity,43,40,bay).name='ferrari458-engine-bay'
  if(!low){
    const shield=(along,ratio,rise=0)=>{
      const across=along*2-1
      const leading=.037*across**2+.085*hump(across*3.7)
      const depth=mix(1.515,1.847,ratio)-leading*(1-ease(ratio*4))
      const width=.332+.058*ratio-.034*(1-ratio)**4
      return [across*width,roof(1,depth,0)[1]-.058-.017*across**2+rise,depth]
    }
    loft(carbon,26,14,shield).name='ferrari458-engine-shroud'
    for(let slot=0;slot<5;slot++){
      loft(cavity,24,2,(along,ratio)=>shield(.12+.76*along,.256+.113*slot+.059*ratio,.003))
      loft(tools.grate,24,2,(along,ratio)=>shield(.12+.76*along,.256+.113*slot+.021*ratio,.003+.004*wave(along)*ratio))
    }
    for(const side of [-1,1]){
      strip(silver,along=>shield(.5+side*.442,.079+.852*along,.003),.003,10)
      for(const ratio of [.164,.878])block(silver,shield(.5+side*.391,ratio,.002),[.013,.008,.011])
    }
  }
  for(const side of [-1,1]){
    strip(carbon,amount=>roof(side,engineBack,amount),.012,24)
    strip(black,amount=>roof(side,engineFront,amount),.011,24)
    const casting=(along,across,rise=0)=>{
      const depth=0.872+along*0.632,roll=Math.abs(across)**3.7
      const bell=1-0.467*(2*along-1)**8
      const level=roof(1,depth,0)[1]-0.058-0.032*roll-0.041*(1-bell)
      return [side*(0.173+0.105*across*bell),level+rise,depth]
    }
    loft(enamel,48,19,(along,ratio)=>casting(along,2*ratio-1)).name='ferrari458-v8-plenum'
    const wall=(along,across,ratio)=>{
      const point=casting(along,across,-0.087*ratio)
      point[0]-=side*across*0.011*ratio
      return point
    }
    for(const edge of [-1,1]){
      loft(enamel,39,6,(along,ratio)=>wall(along,edge,ratio))
      loft(enamel,23,6,(along,ratio)=>wall((edge+1)/2,along*2-1,ratio))
      strip(silver,amount=>casting(0.084+0.832*amount,edge*0.482,0.002),0.0038,26)
    }
    wire(carbon,[[side*0.187,0.948,0.902],[side*0.267,0.946,0.816],[side*0.35,0.926,0.919],[side*0.337,0.873,1.127]],0.042,26)
    if(!low){
      marking(loft,silver,'FERRARI',(along,ratio)=>casting(0.5+side*(along-0.5)*0.576,(0.5-ratio)*0.528,0.002),0.846)
      for(const edge of [-1,1]){
        strip(carbon,amount=>wall(amount,edge,0.47),0.003,27)
        for(const along of [0.105,0.329,0.684,0.895])ellipsoid(silver,casting(along,edge*0.83),[0.005,0.005,0.005])
      }
      for(const depth of [1.028,1.055]){
        const along=(depth-0.919)/0.208
        const center=blend([side*0.35,0.926,0.919],[side*0.337,0.873,1.127],along)
        strip(silver,angle=>[center[0]+0.043*Math.cos(around(angle)),center[1]+0.042*Math.sin(around(angle)),center[2]+0.011*Math.sin(around(angle))],0.004,24)
      }
      for(let cylinder=0;cylinder<4;cylinder++){
        const depth=0.967+cylinder*0.141,level=0.937-0.031*cylinder
        wire(silver,[[side*0.211,level,depth],[side*0.303,level-0.011,depth],[side*0.319,level-0.085,depth]],0.022,12)
        wire(carbon,[[side*0.119,level,depth],[0,level-0.024,depth]],0.029)
        loft(silver,16,3,(angle,along)=>{
          const radius=.029+.002*wave(along)
          return [side*(.048+.009*along),level-.024+.024*(.048+.009*along)/.119+radius*Math.cos(around(angle)),depth+radius*Math.sin(around(angle))]
        })
        wire(black,[[side*0.327,level-0.041,depth],[side*0.373,level-0.023,depth+0.021],[side*0.385,level-0.019,depth+0.054]],0.005,11)
        block(carbon,[side*0.321,level-0.047,depth],[0.055,0.019,0.041]).rotation.z=side*0.391
      }
      wire(carbon,[[side*0.385,0.945,0.969],[side*0.385,0.819,1.491]],0.008)
      wire(black,[[side*.032,.923,.933],[side*.032,.878,1.143],[side*.032,.803,1.448]],.006,10)
      strip(carbon,amount=>roof(side,mix(0.632,1.878,amount),0.927,0.004),0.008,33)
      for(let slat=0;slat<7;slat++)strip(black,amount=>roof(side,0.775+0.122*slat+0.038*amount,mix(0.919,0.996,amount),0.009),0.009,6)
    }
  }
  italiaHeatShield(kit,hatch)
  const clear=new T.MeshPhysicalMaterial({color:0x7697a0,metalness:.288,roughness:.068,transparent:true,depthWrite:false,opacity:low ? .248 : .136,forceSinglePass:true,transmission:low ? 0 : .84,ior:1.52,thickness:.002,side:T.DoubleSide})
  clear.name='458-headlamp-crystal';clear.userData.lampCover='front'
  clear.userData.glassLayer={transmission:.84,ior:1.52,thickness:.002,tint:0x7697a0}
  for(const side of [-1,1]){
    const pod=(along,ratio,rise=0)=>{
      const [depth,across]=lampUV(along,ratio)
      return top(side,depth,across,(low ? .012 : .0057)+rise)
    }
    loft(lamp,64,26,pod).name='covered-head-bed'
    tools.border(black,.0034,pod,58,13)
    const dome=(along,ratio)=>{
      const lens=.034+.091*hump((along-.246)/.149)
      return lens*wave(clamp(along))**.353*wave(clamp(ratio))**.428
    }
    // Tip the bi-xenon barrel forward under the swept polycarbonate cover.
    // The terminal angle is independent of the paint roll over the wing.
    const pivot=pod(.239,.498)
    const projector=(angle,reach,rise=0)=>{
      const x=.0525*reach*Math.cos(around(angle)),y=.0525*reach*Math.sin(around(angle))
      return [pivot[0]+side*(x+.112*y+.075*rise),pivot[1]+.051+.787*y+.601*rise,pivot[2]+.617*y-.782*rise+.056*x]
    }
    coveredProjector(parent,tools,silver,white,projector,.125)
    if(!low){
      loft(carbon,48,3,(angle,ratio)=>projector(angle,1.085-.083*ratio,-.014+.013*ratio))
      loft(silver,48,2,(angle,ratio)=>projector(angle,1.098-.013*ratio,-.014+.002*wave(ratio)))
      for(let rib=0;rib<6;rib++){
        const along=.063+.014*rib
        loft(carbon,10,2,(across,ratio)=>pod(along+.005*ratio,.24+.52*across,.004+.002*ratio))
      }
    }
    strip(silver,t=>pod(mix(.154,.979,t),.891,.0075),.0029,41).name='ferrari458-headlight'
    const duct=(along,ratio)=>{
      const edge=pod(.176+.109*ratio,0),start=top(side,-2.301,.448,.004)
      const [z,u]=lampUV(.176+.109*ratio,0)
      const p=top(side,mix(-2.301,z,along),mix(.448,u,along),.004+.002*along)
      return along===1?edge:along===0?start:p
    }
    loft(screen,27,8,duct).name='ferrari458-brake-inlet'
    if(!low){
      for(const edge of [0,1])loft(carbon,27,4,(u,t)=>{
        const p=duct(u,edge);p[1]+=.003*wave(u)*t-.014*t**4;p[0]+=side*.003*t;return p
      }).name='ferrari458-brake-inlet-rim'
    }
    // Six rows of three and a two-cell lower row, twenty DRLs per side.
    for(let diode=0;diode<7;diode++){
      const center=.391+diode*.0878
      const vane=(along,ratio,rise=0)=>{
        const run=center+.068*(ratio-.5)+.022*along,across=mix(.119,.902,along)
        const lift=Math.min(.011,.37*dome(run,across))*(.618+.382*wave(ratio))
        return pod(run,across,lift+rise)
      }
      loft(silver,13,6,vane).name='ferrari458-led-reflector'
      if(!low)loft(carbon,13,2,(u,t)=>vane(u,.081*t,-.004*(1-t))).name='ferrari458-led-socket'
      for(const cell of diode===0?[.378,.851]:[.203,.477,.853]){
        if(!low){
          const well=(u,t,rise)=>vane(cell+.122*t*Math.cos(2*Math.PI*u),.526+.238*t*Math.sin(2*Math.PI*u),rise)
          roundGrid(loft,carbon,12,3,(u,t)=>well(u,t,.0015),true).name='ferrari458-led-well'
          roundGrid(loft,silver,12,2,(u,t)=>well(u,.73+.27*t,.0027+.0016*wave(t))).name='ferrari458-led-collar'
        }
        roundGrid(loft,white,12,low?4:6,(angle,r)=>vane(cell+.052*r*Math.cos(around(angle)),.526+.083*r*Math.sin(around(angle)),.004+.002*(1-r*r)),true).name='covered-daylight'
      }
    }
    loft(clear,64,26,(u,v)=>pod(u,v,dome(u,v))).name='covered-head-cover'
    for(const edge of [0,1]){
      loft(carbon,64,3,(u,t)=>pod(u,edge,-.013*t)).name='ferrari458-headlight-seat'
      loft(carbon,26,3,(v,t)=>pod(edge,v,-.013*t)).name='ferrari458-headlight-end'
    }
    const slot=(along,across,rise=0)=>{
      const z=mix(-1.976,-1.488,along)+.032*across*along**4
      const t=.898+.032*along+.042*wave(along)*across
      return top(side,z,t,.005+rise)
    }
    loft(screen,32,9,slot).name='ferrari458-radiator-exit'
    for(const edge of [0,1]){
      loft(paint,32,5,(u,t)=>{
        const point=slot(u,edge,.003*wave(t)*wave(u)-.008*t*t)
        point[0]+=side*(2*edge-1)*.009*t*wave(u)
        return point
      }).name='ferrari458-radiator-exit-lip'
    }
    if(!low){
      strip(black,t=>top(side,-2.301,.448*t,.0024),.0021,22).name='ferrari458-bonnet-edge'
      strip(black,t=>duct(t,1),.0018,24).name='ferrari458-bonnet-edge'
      strip(black,t=>pod(.285+.715*t,0),.0019,45).name='ferrari458-bonnet-edge'
      const [start,across]=lampUV(1,0)
      strip(black,t=>top(side,mix(start,-.974,t),mix(across,.779,t),.0022),.0021,27).name='ferrari458-bonnet-edge'
      strip(black,t=>top(side,mix(-.974,-.918,t),mix(.779,.997,t),.0022),.0021,20).name='ferrari458-wing-joint'
      const nozzle=(angle,ratio)=>{
        const a=around(angle),x=Math.sign(Math.cos(a))*Math.abs(Math.cos(a))**.55,y=Math.sign(Math.sin(a))*Math.abs(Math.sin(a))**.55
        return top(side,-2.214+.037*ratio*x,.852+.039*ratio*y,.0023)
      }
      strip(black,u=>nozzle(u,1),.0012,32).name='ferrari458-washer-door'
    }
  }
  const face=(east,amount,project=0)=>{
    const depth=nose,across=Math.abs(east)/halfWidth(depth)
    const upper=deckLevel(depth,across),level=mix(floor,upper,amount)
    const inset=0.031*wave(amount)+0.026*(1-amount)-0.008*hump((amount-0.841)*8)
    const [width,height,edge]=flank(1,depth,level)
    const crown=0.035*(1-Math.sqrt(1-clamp((amount-0.817)/0.183)**2))
    const fade=1-across**4
    const point=[Math.sign(east)*width*across,mix(height,level,fade),sweep(depth,across)-project+(edge-sweep(depth,1))*(1-fade)+(inset-0.035+crown)*fade]
    return blend(point,top(east<0?-1:1,nose,across),ease((amount-.952)/.048))
  }
  const mouthWidth=t=>.713-.127*(1-t)**2-.027*t**8
  const intakeDepth=(distance,t)=>{
    const v=clamp((t-.096)/.636),ratio=distance/mouthWidth(v)
    const lower=.092+.044*ratio**6,upper=.729-.033*ratio**4
    const wall=ease((1-ratio)/.066)*ease((t-lower)/.083)*ease((upper-t)/.076)
    return wall*(.067+.024*ease((distance-.125)/.221))
  }
  const frontPanel=loft(paint,136,42,(across,amount)=>{
    const east=(across*2-1)*halfWidth(nose)
    return face(east,amount,low?0:-intakeDepth(Math.abs(east),amount))
  })
  frontPanel.name='ferrari458-nose'
  for(const [side,wall] of noseReturns)stitchQuarter(side,wall,frontPanel,true)
  const lip=(along,ratio)=>{
    const across=along*2-1,point=face(halfWidth(nose)*across,0)
    point[0]+=across*0.024*ratio
    point[1]-=0.013*ratio
    point[2]-=0.022*ratio
    return point
  }
  loft(carbon,65,4,lip)
  strip(black,along=>lip(along,1),0.007,58)
  for(const side of [-1,1]){
    const edge=(along,ratio)=>{
      const depth=mix(nose,-axle-0.375,along),point=flank(side,depth,floor)
      point[0]+=side*ratio*(0.024-0.013*along)
      point[1]-=0.013*ratio
      point[2]-=0.022*ratio*(1-along)**4
      return point
    }
    loft(carbon,33,5,edge)
    strip(black,along=>edge(along,1),0.007,31)
  }
  const grille=(along,ratio,out=0)=>{
    const amount=Math.abs(along),edge=mouthWidth(ratio)
    const inset=low?0:.031*ease((1-amount)/.12)*ease((1-ratio)/.17)*ease(ratio/.17)
    return face(along*edge,mix(.084+.044*amount**6,.738-.033*amount**4,ratio),.008+out-inset)
  }
  loft(meshwork,104,24,(u,t)=>grille(2*u-1,t)).name='ferrari458-grille'
  italiaGrille(kit,grille)
  for(const edge of [0,1]){
    loft(carbon,92,5,(u,t)=>grille(2*u-1,edge+(edge?-1:1)*.038*t,.002+.005*wave(t)-.006*t)).name='ferrari458-grille-rim'
    strip(black,u=>grille(2*u-1,edge,.004),.0043,88)
  }
  for(const side of [-1,1]){
    // Rounded leading edge and cambered pressure face on the flexible
    // winglet. This is the factory road profile at rest.
    const vane=(along,across,under=0)=>{
      const position=.203+.044*across
      const climb=1-ease(along/.406)
      const level=.284+.397*climb+.042*wave(across)-.084*across+.027*along**3
      const push=.016+.068*across+.009*climb-.011*under*(1-across)
      const p=grille(side*mix(position,.996,along),level,push)
      p[1]-=(.005+.011*(1-across)**3+.009*climb)*under
      return p
    }
    loft(carbon,44,11,vane).name='ferrari458-winglet'
    loft(black,44,7,(u,v)=>vane(u,v,1)).name='ferrari458-winglet-underside'
    for(const edge of [0,1]){
      loft(carbon,44,3,(u,t)=>vane(u,edge,t)).name='ferrari458-winglet-edge'
      loft(carbon,11,3,(v,t)=>vane(edge,v,t)).name='ferrari458-winglet-end'
    }
    strip(carbon,t=>vane(t,1),.0048,38)
    strip(paint,t=>grille(side,t,.005),.0097,33)
    if(!low){
      loft(carbon,28,4,(u,t)=>grille(side*(1-.043*t),u,.002+.009*t*wave(u))).name='ferrari458-grille-end'
      for(const position of [.33,.62,.88])loft(carbon,2,16,(u,t)=>grille(side*(position+.009*u),.046+.885*t,.004+.002*wave(u))).name='ferrari458-grille-support'
    }
  }
  italiaBadge(kit,0,(x,y,h)=>top(x<0?-1:1,-2.233+y,Math.abs(x)/halfWidth(-2.233+y),h))
  const contour=table([
    [0.108,-0.146],[0.176,-0.091],[0.278,-0.044],[0.357,-0.02],[0.392,0.003],
    [0.416,0.009],[0.526,0.014],[0.564,0.02],[0.581,0.018],[0.606,0.001],
    [0.724,-0.024],[0.799,-0.027],[0.818,-0.006],[0.862,0]
  ])
  const fascia=(across,level,push=0)=>{
    const distance=Math.abs(across),ratio=distance/halfWidth(tail),weight=1-ratio**4
    const kink=0.043*ratio**3*hump((level-0.395)*13)
    const shelf=0.057*ease((level-0.382)/0.043)*ease((0.566-level)/0.029)*ease((0.298+0.485*(level-0.391)-distance)/0.068)
    const depth=contour(level-kink,1)-shelf-0.038*ease((0.358-level)*23)*ease((0.213-distance)*23)
    const [width,height,edge]=flank(1,tail,level)
    const corner=ease((ratio-0.746)/0.254)*ease((0.689-level)/0.35)
    const round=0.086*corner*(1-ratio)**0.48
    const point=[Math.sign(across)*(width*ratio+round),mix(height,level,weight),sweep(tail,ratio)+depth*weight+push+(edge-sweep(tail,1))*(1-weight)]
    const join=ease(1-(deckLevel(tail,ratio)-level)/.034)
    const crown=top(across<0?-1:1,tail,ratio)
    point[0]=mix(point[0],crown[0],join)
    point[2]=mix(point[2],crown[2]+push,join)
    return point
  }
  const rearPanel=loft(paint,144,91,(along,ratio)=>{
    const across=2*along-1
    return fascia(halfWidth(tail)*across,mix(floor,deckLevel(tail,Math.abs(across)),ratio))
  })
  rearPanel.name='ferrari458-rear-panel'
  rearPanel.userData.rearPanel=true
  for(const [side,wall] of tailReturns)stitchQuarter(side,wall,rearPanel)
  const ruby=dark(0xab0311,0.21,0.107)
  const pane=dark(0xf33834,0.06,0.088)
  pane.transparent=true;pane.opacity=0.239;pane.depthWrite=false;pane.forceSinglePass=true
  const frost=dark(0xece5d6,0.469,0.144)
  const lipHeight=distance=>0.149+0.088*ease((distance-0.166)/0.073)-0.099*ease((distance-0.411)/0.214)
  const ramp=(across,along)=>{
    const distance=Math.abs(across),level=lipHeight(distance)
    const point=fascia(across,level,0.029)
    point[1]=mix(0.072,level,along**2)
    point[2]-=0.385*(1-along)
    return point
  }
  loft(carbon,120,23,(across,along)=>ramp((2*across-1)*0.696,along)).name='ferrari458-diffuser'
  loft(carbon,120,8,(across,ratio)=>{
    const east=(2*across-1)*0.696,point=ramp(east,1)
    return blend(point,fascia(east,floor,0.006),ratio)
  })
  for(const side of [-1,1]){
    const exit=(along,height,push=0)=>{
      const inner=0.319+0.11*(1-height)+0.059*(1-height)**9
      const outer=0.838-0.082*(1-height)**5
      const level=mix(0.659+0.018*(1-along)**5+0.025*along**6,0.803-0.025*along**2,height)
      return fascia(side*mix(inner,outer,along),level,0.006+push)
    }
    loft(meshwork,48,16,exit).name='ferrari458-tail-grille'
    tools.border(carbon,0.004,exit,42,11)
    if(!low){
      loft(black,42,2,(along,ratio)=>exit(along,1-.094*ratio,.004+.011*ratio*wave(along)))
      loft(carbon,42,2,(along,ratio)=>exit(along,.074*ratio,.003+.009*ratio*wave(along)))
      loft(carbon,3,12,(along,ratio)=>exit(.031*along,ratio,.004+.011*along*wave(ratio)))
    }
    for(const edge of [0,1]){
      loft(paint,44,6,(along,ratio)=>exit(along,edge+(2*edge-1)*0.057*ratio,0.009*wave(ratio)))
    }
    strip(black,along=>fascia(side*0.319*along,0.803,0.002),0.002,19)
    strip(black,along=>top(side,mix(1.865,tail,along),0.560+0.05*along,0.002),0.0025,17)
    const surround=(along,ratio,push=0)=>{
      const edge=mix(0.209+0.083*ratio+0.015*ratio**6,0.71-0.033*ratio**2+0.013*wave(ratio),along)
      const top=0.283+0.083*along-0.017*(1-along)**6
      return fascia(side*edge,mix(lipHeight(edge),top,ratio),0.009+push)
    }
    loft(meshwork,63,18,surround).name='ferrari458-lower-grille'
    tools.border(carbon,0.006,surround,44,14)
    strip(carbon,along=>surround(along,0,0.019),0.012,55)
    const reflector=(along,ratio,push=0)=>surround(mix(0.762-0.101*ratio+0.011*(1-ratio)**4,0.959,along),mix(0.534+0.025*(1-along)**4,0.921,ratio),0.01+push)
    loft(ruby,23,11,reflector).name='ferrari458-reflector'
    tools.border(carbon,0.004,reflector,18,9)
    if(!low)for(let stripe=1;stripe<9;stripe++)strip(enamel,along=>reflector(along,stripe/9,0.002),0.0015,11)
    for(const distance of [0.252,0.392,0.531]){
      const fin=(along,ratio,thickness)=>{
        const point=ramp(side*(distance-0.038*(1-along)+thickness),0.218+0.773*along)
        point[1]=mix(point[1]+0.005,0.067+0.018*along**6,ratio)
        point[2]+=0.023*along**2*(1-ratio**4)
        return point
      }
      for(const edge of [-1,1])loft(carbon,23,7,(along,ratio)=>fin(along,ratio,0.0026*edge))
      strip(carbon,ratio=>fin(1,ratio,0),0.003,12)
      strip(carbon,along=>fin(along,1,0),0.003,19)
    }
    italiaLight({loft,strip,side,paint,black,enamel,ruby,red,pane,silver,frost,low})
  }
  const housing=(along,ratio,push=0)=>{
    const arc=around(along),radius=0.072*ratio
    const oval=value=>Math.sign(value)*Math.abs(value)**0.619
    return fascia(radius*2.478*oval(Math.cos(arc)),0.249+radius*oval(Math.sin(arc)),0.008+push)
  }
  roundGrid(loft,meshwork,72,15,housing,true).name='ferrari458-exhaust-mesh'
  strip(carbon,along=>housing(along,1),0.005,65)
  const tempered=dark(0xa18c76,0.791,0.245)
  for(const index of [-1,0,1]){
    const size=index===0?0.044:0.048
    const depth=2.137-.007*Math.abs(index)
    tools.outlet([index*.11,.249,depth],size,size,silver,[tempered,silver],.192)
    if(!low){
      const throat=(angle,radius,offset)=>[index*.11+size*radius*Math.cos(around(angle)),.249+size*radius*Math.sin(around(angle)),depth+offset]
      loft(tempered,48,3,(angle,ratio)=>throat(angle,.812-.05*ratio,-.011-.007*ratio))
      loft(carbon,48,2,(angle,ratio)=>throat(angle,.762-.024*ratio,-.018-.007*ratio))
      for(let notch=0;notch<24;notch++){
        loft(cavity,3,2,(along,ratio)=>throat((notch+.18+.64*along)/24,.799-.023*ratio,-.012-.003*ratio))
      }
    }
  }
  block(black,[0,0.477,2.115],[0.462,0.118,0.009])
  block(carbon,[0,0.477,2.121],[0.451,0.107,0.003])
  if(!low){
    italiaSign(kit,silver,(u,v)=>fascia(.103*(u-.5),.779-.134*v,.0055))
    marking(loft,frost,'458',(along,ratio)=>[-0.183+0.222*along-0.022*ratio,0.51-0.031*ratio,2.124],1.182)
    marking(loft,frost,'ITALIA',(along,ratio)=>[-0.027+0.223*along-0.017*ratio,0.469-0.021*ratio,2.124],1.134)
    for(const side of [-1,1])ellipsoid(silver,[side*0.214,0.477,2.123],[0.004,0.004,0.002])
  }
  strip(red,along=>fascia(mix(-0.204,0.204,along),0.853,0.004),0.005,23)
  if(!low){
    windscreenArms(parent,car,roof,frontGlass,header,0,roofEnd)
    roadScreen(tools,roof,frontGlass,header,false,false)
    italiaCabin(tools,{black,silver,yellow,enamel,white,roof,pillar})
  }
}

function italiaLight({loft,strip,side,paint,black,enamel,ruby,red,pane,silver,frost,low}){
  const lens=(angle,radius,reach=0)=>{
    const east=radius*Math.cos(around(angle)),rise=radius*Math.sin(around(angle))
    return [side*(0.736+east),0.769+rise,2.105+reach-0.265*east-0.039*rise]
  }
  const ring=(material,outer,inner,start,end,bulge=0)=>{
    const mesh=roundGrid(loft,material,76,bulge?7:1,(along,ratio)=>{
      const t=inner===0?1-ratio:ratio
      return lens(along,mix(outer,inner,t),mix(start,end,t)+bulge*wave(t))
    },inner===0)
    mesh.name=material===red?'ferrari458-brake-ring':'ferrari458-taillight-ring'
    return mesh
  }
  roundGrid(loft,paint,78,14,(along,ratio)=>{
    const point=lens(along,0.099+0.022*ratio,0.002-0.184*ratio)
    point[1]-=0.063*ratio**2
    point[0]+=side*0.007*ratio
    return point
  }).name='ferrari458-taillight-cowl'
  ring(paint,0.099,0.094,0.002,0.005,0.001)
  ring(black,0.094,0.09,0.005,0.006)
  ring(ruby,0.09,0.054,0.006,0.013,0.003)
  ring(red,0.083,0.061,0.011,0.014,0.002)
  ring(enamel,0.058,0.054,0.013,0.016)
  ring(silver,0.054,0.024,0.016,0.01)
  ring(frost,0.024,0,0.01,0.019,0.002)
  if(low)return
  loft(silver,120,4,(along,ratio)=>lens(along,mix(0.021,0.052,ratio),0.011+0.006*ratio+0.003*wave(30*along)**2))
  ring(black,0.091,0.089,0.009,0.012)
  ring(ruby,0.089,0.085,0.012,0.016)
  ring(enamel,0.059,0.056,0.017,0.02)
  ring(silver,0.056,0.053,0.02,0.018)
  ring(silver,0.022,0.018,0.015,0.02)
  ring(frost,0.018,0.009,0.02,0.021)
  ring(silver,0.009,0,0.021,0.024)
  for(const radius of [0.025,0.043,0.051])strip(frost,along=>lens(along,radius,0.019),0.0013,65)
  for(let section=0;section<24;section++){
    const cell=(along,ratio,push=0)=>lens((section+0.074+0.852*along)/24,0.059+0.026*ratio,0.0157+0.003*wave(along)*wave(ratio)+push)
    loft(ruby,5,5,cell)
    loft(red,6,6,(along,ratio)=>cell(0.064+0.872*along,0.088+0.824*ratio,0.0007))
    loft(frost,4,2,(along,ratio)=>cell(0.252+0.5*along,0.742+0.046*ratio,0.0012))
    loft(enamel,2,3,(along,ratio)=>cell(.011+.068*along,.063+.874*ratio,.0011))
    loft(frost,4,4,(along,ratio)=>lens((section+0.15+0.7*along)/24,0.032+0.009*ratio,0.018+0.002*wave(along)))
  }
  ring(pane,0.091,0.053,0.008,0.021,0.009)
}

function italiaCabin(kit,{black,silver,yellow,enamel,white,roof,pillar}){
  const {carbon,inlet,lens,grate,grid,trim,border,line,path,oval,block}=kit
  const leather=steel(0x994a2a,0.07,0.598),suede=steel(0x252123,0.049,0.772),seam=steel(0xedb485,0.063,0.503)
  const seatStations=table([
    [0.262,0.227,0.118,0.133],[0.42,0.228,0.157,0.145],[0.56,0.217,0.194,0.107],
    [0.695,0.233,0.216,0.089],[0.783,0.218,0.241,0.072],[0.842,0.142,0.267,0.047],
    [0.956,0.124,0.312,0.039],[1.028,0.107,0.339,0.021],[1.047,0.041,0.346,0.008]
  ])
  block(inlet,[0,0.179,-0.084],[1.391,0.045,1.445])
  for(const side of [-1,1]){
    const door=(along,ratio)=>{
      const depth=mix(cowl,firewall,along)
      const point=blend([side*0.661,0.193,depth],pillar(side,depth,1,-0.011),ratio)
      point[0]-=side*(0.012*wave(ratio)+0.069*wave(along)*hump((ratio-0.61)*12));return point
    }
    grid(leather,36,22,door).name='ferrari458-door-card'
    for(const edge of [0,1])grid(inlet,12,7,(along,ratio)=>{
      const point=door(edge,ratio);point[0]*=along;return point
    })
    grid(suede,24,11,(along,ratio)=>{
      const point=pillar(side,firewall,ratio);point[0]*=along
      point[1]+=0.044*(1-ratio)*(1-0.65*along**2-0.35*along**6);return point
    })
    trim(suede,0.019,along=>door(along,0.944),32)
    trim(seam,0.0018,along=>door(along,0.873),31)
    trim(carbon,0.017,along=>door(0.194+0.519*along,0.611),24)
    trim(silver,0.009,along=>door(0.253+0.273*along,0.687+0.088*wave(along)),14)
    const center=side*0.343
    const seat=(along,ratio,lift=0)=>{
      const span=along*2-1,level=mix(0.262,1.047,ratio)
      return [center+span*seatStations(level,1),level,seatStations(level,2)-span**4*seatStations(level,3)-lift]
    }
    grid(carbon,32,42,seat).name='ferrari458-seat-shell'
    border(carbon,0.012,seat,22,36)
    for(const [bottom,top,width] of [[0.074,0.251,0.299],[0.264,0.409,0.307],[0.421,0.542,0.311],[0.553,0.661,0.321],[0.769,0.968,0.424]]){
      const insert=(along,ratio)=>seat(0.5+width*(2*along-1)*(0.924+0.076*wave(ratio)),mix(bottom,top,ratio),0.016+0.036*wave(along)*wave(ratio))
      grid(leather,14,12,insert);border(leather,0.009,insert,9,7)
    }
    for(const edge of [-1,1]){
      const bolster=(along,ratio)=>seat(0.5+edge*(0.323+0.149*along),0.068+0.609*ratio,0.014+0.044*wave(along)*wave(ratio))
      grid(leather,9,21,bolster);border(suede,0.008,bolster,7,16)
      trim(seam,0.002,ratio=>bolster(0.731,ratio),21)
      const slot=(along,ratio)=>seat(0.5+edge*(0.067+0.279*along),0.692+0.048*ratio+0.014*wave(along),0.012)
      grid(inlet,11,6,slot);border(grate,0.005,slot,9,5)
    }
    const base=(along,ratio)=>[center+0.224*(2*along-1),0.261+0.078*ratio+0.115*(2*along-1)**4,0.126-0.419*ratio]
    grid(leather,24,14,base);border(carbon,0.012,base,19,12)
    trim(seam,0.0024,along=>base(along,0.916),21)
    const belt=(along,ratio)=>[side*(0.603+0.048*along-0.499*ratio),0.903-0.567*ratio,0.313-0.382*ratio-0.134*wave(ratio)]
    grid(inlet,4,24,belt);trim(grate,0.002,ratio=>belt(0.14,ratio),21)
    block(silver,belt(0.5,1),[0.039,0.042,0.026])
  }
  const dash=(along,ratio)=>{
    const span=2*along-1
    return [0.694*span,0.676+0.063*wave(ratio)+0.047*hump((span+0.481)*4.331),-0.789+0.358*ratio-0.068*span**4]
  }
  grid(suede,52,16,dash)
  grid(leather,52,8,(along,ratio)=>{
    const point=dash(along,1);point[1]-=0.154*ratio;point[2]-=0.079*ratio;return point
  })
  trim(grate,0.012,along=>dash(along,1),44)
  trim(seam,0.0022,along=>dash(along,0.951),44)
  for(const center of [-0.626,-0.079,0.062,0.605]){
    const depth=Math.abs(center)>0.5?-0.461:-0.415
    const vent=(around,size)=>[center+size*Math.sin(2*Math.PI*around),0.667+size*Math.cos(2*Math.PI*around),depth]
    oval(inlet,vent(0,0),[0.057,0.057,0.013]);trim(silver,0.006,around=>vent(around,0.056),31)
    for(let slat=0;slat<6;slat++){
      const start=vent(slat/6,0.009),end=vent(slat/6+0.056,0.049)
      start[2]+=0.012;end[2]+=0.012;line(grate,0.003,start,end)
    }
  }
  oval(suede,[-0.343,0.726,-0.477],[0.206,0.093,0.096])
  block(lens,[-0.343,0.712,-0.389],[0.31,0.093,0.031])
  const dial=(ratio,radius)=>[-0.343+radius*Math.sin(around(ratio)),0.715+radius*Math.cos(around(ratio)),-0.345]
  oval(yellow,[-0.343,0.715,-0.36],[0.068,0.068,0.014]);trim(silver,0.005,ratio=>dial(ratio,0.068),38)
  for(let mark=-12;mark<=12;mark++)line(black,0.0014,dial(mark/32,0.059),dial(mark/32,mark%3===0?0.046:0.053))
  kit.pointer(enamel,dial(0,0),0.048)
  const hub=[-0.343,0.624,-0.257]
  const wheel=ratio=>{
    const angle=around(ratio),level=Math.max(-0.853,Math.cos(angle))
    return [hub[0]+0.169*Math.sin(angle),hub[1]+0.165*level,hub[2]-0.042*level]
  }
  line(black,0.041,hub,[-0.343,0.556,-0.51])
  for(const side of [-1,1])path(silver,0.013,[[-0.343+side*0.119,0.538,-0.29],[-0.343+side*0.137,0.636,-0.318],[-0.343+side*0.092,0.753,-0.354]],15)
  const finishWheel=kit.steering(hub,0.042/0.165)
  oval(carbon,hub,[0.071,0.063,0.041])
  trim(carbon,0.017,wheel,57);oval(yellow,[-0.343,0.624,-0.219],[0.02,0.02,0.005])
  for(const side of [-1,1]){
    trim(suede,0.019,ratio=>wheel(side*(0.147+0.194*ratio)),19)
    line(carbon,0.021,hub,wheel(side*0.243));line(grate,0.011,hub,wheel(side*0.45))
    oval(enamel,[-0.343+side*0.105,0.613,-0.236],[0.021,0.021,0.014])
  }
  kit.lights(34,index=>{const point=wheel(index*0.034/(2*Math.PI));point[2]+=0.017;return point},0.0023)
  finishWheel()
  block(carbon,[0,0.319,-0.043],[0.157,0.227,0.825])
  block(leather,[0,0.438,0.136],[0.141,0.033,0.312])
  for(let index=0;index<3;index++)oval(silver,[0,0.44,-0.11-0.066*index],[0.021,0.011,0.021])
  line(black,0.008,roof(1,-0.21,0,-0.017),[0,1.034,-0.38]);oval(black,[0,1.034,-0.38],[0.117,0.034,0.014]);oval(silver,[0,1.034,-0.371],[0.111,0.029,0.009])
}
