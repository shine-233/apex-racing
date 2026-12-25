import {Vector3} from 'three'
import {at,blend,coachTools,diffuserBlade,ease,honeycomb,hump,mix,steel,wave,windscreenArms,wingLettering,wingEndplate,marking,mirrorMount,roadEye,socketScrew,sideDuct,lampHousing,roundGrid,roadShifter} from './coachkit.js'
import {touringDriver,shoulderHarness} from './roadster.js'

const profiles={
  6:{
    spine:[[-1,0.422,0.298],[-0.864,0.413,0.376],[-0.646,0.302,0.523],[-0.415,0.447,0.546],[0,0.617,0.541],[0.416,0.62,0.609],[0.723,0.512,0.571],[1,0.733,0.504]],
    screen:[-1.108,-0.324,0.186,1.362,0.437,0.274],
    arch:[0.382,0.596,0.795,0.619,0.631,0.817,0.568],
    nose:0.221,sill:0.097,tunnel:0.218,waist:0.074,wing:0.919,leg:0.684,intake:0.161,accent:0xffd629
  },
  7:{
    spine:[[-1,0.585,0.296],[-0.831,0.522,0.388],[-0.62,0.445,0.52],[-0.435,0.447,0.538],[0,0.527,0.578],[0.333,0.67,0.565],[0.731,0.614,0.587],[1,0.819,0.531]],
    screen:[-1.05,-0.345,0.283,1.383,0.399,0.291],
    arch:[0.328,0.568,0.807,0.56,0.595,0.792,0.594],
    nose:0.145,sill:0.083,tunnel:0.117,waist:0.124,wing:0.981,leg:0.324,intake:0.131,accent:0xc50f18
  },
  8:{
    spine:[[-1,0.273,0.344],[-0.856,0.263,0.428],[-0.648,0.247,0.523],[-0.472,0.401,0.604],[0,0.615,0.626],[0.452,0.606,0.682],[0.744,0.678,0.595],[1,0.756,0.58]],
    screen:[-1.121,-0.303,0.247,1.161,0.417,0.293],
    arch:[0.346,0.648,0.826,0.644,0.687,0.818,0.586],
    nose:0.286,sill:0.104,tunnel:0.321,waist:0.079,wing:0.941,leg:0.421,intake:0.137,accent:0xf6f7f7
  },
  9:{
    spine:[[-1,0.568,0.287],[-0.843,0.489,0.437],[-0.657,0.415,0.579],[-0.411,0.452,0.627],[0,0.604,0.62],[0.415,0.586,0.619],[0.736,0.726,0.602],[1,0.887,0.691]],
    screen:[-1.191,-0.416,0.228,1.616,0.47,0.295],
    arch:[0.411,0.593,0.811,0.623,0.668,0.809,0.719],
    nose:0.148,sill:0.084,tunnel:0.138,waist:0.182,wing:0,leg:0,intake:0.144,accent:0xbdea13
  },
  10:{
    spine:[[-1,0.173,0.267],[-0.863,0.182,0.361],[-0.641,0.222,0.501],[-0.389,0.394,0.562],[0,0.58,0.597],[0.388,0.627,0.582],[0.791,0.464,0.561],[1,0.626,0.509]],
    screen:[-0.965,-0.269,0.178,1.124,0.389,0.232],
    arch:[0.286,0.643,0.806,0.589,0.627,0.801,0.569],
    nose:0.138,sill:0.084,tunnel:0.337,waist:0.059,wing:0.898,leg:0.245,intake:0.108,accent:0xc51721
  },
  11:{
    spine:[[-1,0.622,0.204],[-0.861,0.617,0.371],[-0.611,0.618,0.563],[-0.474,0.606,0.591],[0,0.596,0.604],[0.323,0.642,0.635],[0.627,0.687,0.683],[1,0.841,0.659]],
    screen:[-1.226,-0.388,0.219,1.335,0.511,0.336],
    arch:[0.235,0.483,0.806,0.677,0.636,0.794,0.682],
    nose:0.131,sill:0.107,tunnel:0.039,waist:0.035,wing:0.951,leg:0.444,intake:0,accent:0x007045
  }
}

export function prototypeBody(car,radius=car.wheelRadius??0.35){
  const {id,base,width,length}=car,half=width/2,axle=base/2,period=id===11
  const {spine,arch,nose,tunnel,waist,accent}=profiles[id]
  const front=-length/2+0.101,rear=length/2-(period?0.235:0.071),deck=spine.map(([station,...rest])=>[station*(station<0?-front:rear),...rest])
  const [lip,archLead,peak,archTrail,hip,shoulder,tail]=arch
  const sideSections=[
    [front,half-0.058,lip],[front+0.219,half-0.023,archLead],[-axle-0.248,half-0.002,peak-0.033],
    [-axle,half,peak],[-axle+0.314,half-0.002,peak-0.06],[-axle+0.518,half-0.038,archTrail],
    [-0.412,half-waist,archTrail-0.062],[0.081,half-waist*0.872,hip-0.057],[0.635,half-waist*0.42,hip],
    [axle-0.372,half-0.018,shoulder-0.098],[axle,half,shoulder],[axle+0.279,half-0.003,shoulder-0.035],
    [rear,half-0.031,tail]
  ]
  const archShape=depth=>hump((depth+axle)/0.613)+hump((depth-axle)/0.576)
  const frontSpan=Math.min(0.633,-front-axle-(car.wheels?.[0]?.[2]??radius)-0.057)
  const frontBend=Math.min(nose,frontSpan*0.592)
  const noseSweep=depth=>frontBend*ease((front+frontSpan-depth)/frontSpan)
  const lock=40*Math.PI/180,secant=1/Math.cos(lock),tangent=Math.tan(lock)
  const wheelClearance=(depth,across,height)=>{
    const wheel=car.wheels?.[depth<0?0:1]
    if(!wheel)return height
    const [track,breadth,level]=wheel,span=level+0.073,delta=Math.abs(depth)-axle
    if(Math.abs(delta)>=span)return height
    // The 499P rear fairing spans both the engine cover and the wheel
    // crown. Begin the shoulder inboard, keeping the same full-clearance
    // point and the original tyre envelope at every steering angle.
    const fairing=id===6&&depth>0
    const overlap=fairing?ease((across-(track-breadth)/2+.265)/.237):
      ease((across-(track-breadth)/2+(depth<0?.115:.139))/.111)
    const roof=level+Math.sqrt(span**2-delta**2)
    if(fairing){
      const step=roof-height
      return height+overlap*(Math.abs(step)<.044?(step+.044)**2/.176:Math.max(0,step))
    }
    const raised=height+overlap*Math.max(0,roof-height)
    if(depth>=0)return raised
    const offset=track/2-across,halfTyre=breadth/2+.016
    const radius=level+.039
    const projected=Math.max(0,offset**2+delta**2-halfTyre**2)
    if(projected>=radius**2)return raised
    const inner=halfTyre*secant+tangent*Math.abs(delta)
    const turn=ease((inner+.065-offset)/.074)
    return raised+turn*Math.max(0,level+Math.sqrt(radius**2-projected)-raised)
  }
  const spineHeight=(depth,ratio)=>{
    const ridge=0.023*hump((ratio-0.713)/0.113)*hump((depth+axle)/0.744)
    const level=at(deck,depth,2),drop=0.029+0.053*archShape(depth)
    if(id===6&&depth>.96&&depth<rear){
      // Run a tapered convex engine cover into the fin, then roll it down
      // into the two channels beside the rear arches. Keep the lamp rail,
      // wing feet and the full width of the existing centre panel.
      const envelope=ease((depth-.96)/.47)*ease((rear-depth)/.226)
      const fraction=(depth-.96)/(rear-.96)
      const rise=.067*(1-.64*fraction**2)
      const roll=1-ease(ratio/(.88-.22*fraction))
      const panel=rise*roll-drop*ease(ratio)
      return level+mix(-drop*ratio**3,panel,envelope)+ridge
    }
    return level-drop*ratio**3+ridge
  }
  const center=(side,depth,ratio,lift=0)=>{
    const span=at(deck,depth,1),height=spineHeight(depth,ratio)
    return [side*ratio*span,wheelClearance(depth,ratio*span,height)+lift,depth+0.284*ratio**2*noseSweep(depth)]
  }
  const crown=(side,depth,ratio,lift=0)=>{
    const span=at(sideSections,depth,1),arching=archShape(depth)
    const cut=tunnel*hump((depth+axle+0.179)/0.817)*hump((ratio-0.221)/0.158)
    const drop=0.044*(1-Math.sqrt(Math.max(0,1-ease((ratio-0.695)/0.305)**2)))
    const roll=ease(ratio/(0.512+0.218*arching))
    const level=mix(spineHeight(depth,1),at(sideSections,depth,2),roll)-drop-cut*ease(ratio*8)
    const setback=noseSweep(depth)*(0.284+0.716*ratio**3)-0.064*ratio**2*ease((depth-rear+0.394)/0.394)
    const across=mix(at(deck,depth,1),span,ratio)
    return [side*across,wheelClearance(depth,across,level)+lift,depth+setback]
  }
  const mirrorAt=side=>{
    const center=crown(side,-axle+0.222,0.725,0.127)
    const lens=[center[0],center[1],center[2]+0.041]
    const stem=[crown(side,-axle+0.224,0.653),[center[0]-side*0.012,center[1]-0.032,center[2]],center]
    return {center,lens,stem}
  }
  return {front,rear,deck,half,axle,period,center,crown,archShape,accent,mirrorAt,windshield:profiles[car.id].screen[0]}
}

const raceNumbers=['51','06','08','93','02','55']

// The two composite skins share stations but have different across-car
// sampling. Give their common edge one reflection normal in both LODs.
function fairRearSeam(inner,outer){
  const stride=inner.userData.gridColumns
  const {position,normal:a}=inner.attributes,b=outer.attributes.normal
  const start=position.count-stride
  const left=new Vector3(),right=new Vector3(),seam=new Vector3()
  for(let i=0;i<stride;i++){
    const depth=position.getZ(start+i)
    if(depth<=.88)continue
    left.fromBufferAttribute(a,start+i)
    right.fromBufferAttribute(b,i)
    const blend=.5*ease((depth-.88)/.28)
    seam.copy(left).lerp(right,blend).normalize()
    a.setXYZ(start+i,seam.x,seam.y,seam.z)
    if(blend===.5)b.setXYZ(i,seam.x,seam.y,seam.z)
    else{
      right.lerp(left,blend).normalize()
      b.setXYZ(i,right.x,right.y,right.z)
    }
  }
}

function fenderMirror(config,tools,mirror,side,shell,glass){
  const {car,parent,black,low}=config
  const {path,grid,trim,oval,carbon,grate}=tools
  const {center,lens,stem}=mirror
  const unit=point=>{const length=Math.hypot(...point);return point.map(value=>value/length)}
  const toward=unit([lens[0]-roadEye(car.id),lens[1]-car.height*0.801,lens[2]+0.24])
  const aim=unit([side*0.312,-0.066,1])
  const [east,up,south]=unit(aim.map((value,index)=>value-toward[index]))
  const reach=Math.hypot(east,south)
  const ring=(around,wide,high,depth)=>{
    const angle=around*Math.PI*2,across=wide*Math.cos(angle),rise=high*Math.sin(angle)
    return [lens[0]+east*depth+(south*across-east*up*rise)/reach,lens[1]+up*depth+reach*rise,lens[2]+south*depth-(east*across+south*up*rise)/reach]
  }
  mirrorMount(parent,side,stem[0],center,lens,0.064,0.03,{elbow:stem[1],support:stem[2]})
  path(carbon,0.014,stem,18).name='fender-mirror-stem'
  roundGrid(grid,shell,40,14,(around,along)=>{
    const angle=along*Math.PI/2,span=Math.sin(angle)
    return ring(around,0.078*span,0.037*span,-0.007-0.095*Math.cos(angle))
  },true).name='fender-mirror-shell'
  roundGrid(grid,black,40,5,(around,ratio)=>ring(around,0.078-0.014*ratio,0.037-0.007*ratio,-0.007+0.007*ratio+0.003*wave(ratio))).name='fender-mirror-seal'
  roundGrid(grid,glass,40,9,(around,ratio)=>ring(around,0.064*ratio,0.03*ratio,0.001*(1-ratio**2)),true).name='fender-mirror-pane'
  if(low)return
  trim(carbon,0.0016,around=>ring(around,0.065,0.031,0),42).name='pod-trim'
  trim(grate,0.0014,around=>ring(around,0.078,0.037,-0.007),42)
  oval(carbon,stem[0],[0.024,0.013,0.036])
  for(const end of [-1,1])oval(grate,[stem[0][0],stem[0][1]+0.009,stem[0][2]+0.023*end],[0.004,0.003,0.004])
}

export function prototypes(config){
  const {parent,car,paint,black,glass,white,silver,red,radius,low}=config
  const {id,height}=car
  const {screen,nose,sill,wing,leg,intake}=profiles[id]
  const {front,rear,deck,half,axle,period,center,crown,archShape,accent,mirrorAt}=prototypeBody(car,radius)
  const tools=coachTools(config),{carbon,inlet,trim,grid,oval,border,duct}=tools
  const stripe=steel(accent,0.278,0.235),pearl=steel(0xf5f6fa,0.34,0.27)
  const sideNet=low?inlet:honeycomb([73,68,64,81,75,51][id-6],'zy')
  sideNet.userData.panelFollower=true
  const mirrorGlass=low?silver:steel(0xb3c6d6,0.95,0.071)
  const chassis=parent.children.find(mesh=>mesh.geometry?.type==='BoxGeometry'&&mesh.geometry.parameters.depth>2.5)
  if(chassis){chassis.scale.set(0.513,0.458,0.91);chassis.position.y=0.084}
  parent.userData.hasRearWing=true
  const [windshield,header,corner,hatch,wide,narrow]=screen
  const flank=(side,depth,ratio,push=0)=>{
    const point=crown(side,depth,1),tuck=(period?0.062:0.182)*hump((depth+0.493)/0.728)
    point[0]+=side*(push-tuck*wave(ratio)**2-0.033*ratio**2*(1-archShape(depth)))
    point[1]=mix(point[1],sill,ratio)
    return point
  }
  const sideAt=(side,depth,level,push=0)=>{
    const top=crown(side,depth,1)[1]
    return flank(side,depth,(top-level)/(top-sill),push)
  }
  const tip=(side,across,ratio,push=0)=>{
    const point=center(side,front,across)
    point[1]=mix(sill+0.015,point[1],ratio);point[2]+=0.049*wave(ratio)-push
    return point
  }
  const [frontWheel,rearWheel]=[-1,1].map((sign,index)=>{
    const level=car.wheels?.[index]?.[2]??radius
    return {axis:sign*axle,level,size:level+0.032}
  })
  const splitter=(across,ratio)=>{
    const offset=2*across-1
    return [offset*(half-0.013),0.061+0.026*ratio+0.021*offset**8,front-0.096+0.618*ratio+nose*offset**4]
  }
  grid(carbon,76,10,splitter);border(carbon,0.011,splitter,66,8)
  const cabinHeight=height-(period?0.002:0.084)
  const canopy=[
    [windshield,wide,at(deck,windshield,2)+0.009],[mix(windshield,header,0.431),wide-0.049,mix(at(deck,windshield,2),cabinHeight,0.597)],
    [header,narrow+0.017,cabinHeight-0.029],[mix(header,corner,0.456),narrow,cabinHeight],[corner,narrow-0.011,cabinHeight-0.018],
    [mix(corner,hatch,0.456),narrow-0.043,mix(cabinHeight,at(deck,hatch,2),0.477)],
    [hatch,0.116,(id===6?center(1,hatch,0)[1]:at(deck,hatch,2))+0.009]
  ]
  const roof=(side,depth,ratio,lift=0)=>{
    const warp=0.232*hump((depth-windshield)/0.681)-0.071*hump((depth-corner)/0.416)
    const level=at(canopy,depth,2),point=center(side,depth+warp,0.952)
    const drop=1-Math.sqrt(Math.max(0,1-ratio**3))
    const screenLift=(1-drop)*0.064*hump((depth-windshield)/0.268)*ratio**2
    return [side*ratio*mix(at(canopy,depth,1),Math.abs(point[0]),drop),mix(level,point[1]-0.009,drop)-0.036*ratio**2+screenLift+lift,depth+warp*ratio**2]
  }
  const cowl=windshield+0.307,firewall=corner+0.156
  const cutout=depth=>low?0:0.826*ease((depth-cowl+0.087)/0.087)*ease((firewall+0.082-depth)/0.082)
  const rearFrame=ratio=>corner+0.211-0.134*(1-ratio)**2
  if(!low){
    Object.assign(glass,{transparent:true,depthWrite:false,forceSinglePass:true,opacity:period?0.334:0.392,metalness:0.331,roughness:0.089})
    glass.color.set(period?0x284349:0x1d3241)
    prototypeCabin({config,parent,tools,center,roof,period,id,cabinHeight,cowl,firewall,header,windshield,corner,black,silver,stripe,pearl})
    windscreenArms(parent,car,roof,windshield,header,0,corner)
    const number=raceNumbers[id-6]
    const plate=(along,ratio,lift=0)=>{
      const depth=front+0.602+(0.5-ratio)*(period?0.343:0.401)
      const east=(0.5-along)*(period?0.444:0.406)
      return center(Math.sign(east)||1,depth,Math.abs(east)/at(deck,depth,1),0.011+lift)
    }
    grid(pearl,24,27,plate)
    if(!period){
      grid(inlet,18,6,(along,ratio)=>plate(along,ratio*0.205,0.002))
      grid(stripe,8,6,(along,ratio)=>plate(0.779+0.221*along,ratio*0.205,0.004))
      marking(grid,pearl,id===10?'LMP1':'HYPER',(along,ratio)=>plate(0.052+0.631*along,0.045+0.116*ratio,0.005))
    }
    marking(grid,inlet,number,(along,ratio)=>plate(0.11+0.721*along+0.054*(1-ratio),(period?0.149:0.307)+(period?0.693:0.577)*ratio,0.004),1.393)
  }
  for(const side of [-1,1]){
    const spine=grid(paint,208,18,(along,ratio)=>{
      const depth=mix(front,rear,along)
      return center(side,depth,mix(cutout(depth),1,ratio))
    })
    spine.name='coach-deck'
    spine.userData.midDeck=true
    const shoulder=grid(paint,208,44,(along,ratio)=>crown(side,mix(front,rear,along),ratio))
    shoulder.name='coach-deck'
    if(id===6)fairRearSeam(spine.geometry,shoulder.geometry)
    grid(paint,27,12,(along,ratio)=>tip(side,along,ratio))
    for(const [start,end] of [[front,-axle-frontWheel.size],[-axle+frontWheel.size,axle-rearWheel.size],[axle+rearWheel.size,rear]]){
      grid(paint,Math.ceil(42*(end-start)),22,(along,ratio)=>flank(side,mix(start,end,along),ratio))
    }
    for(const wheel of [frontWheel,rearWheel]){
      const {axis,size,level}=wheel
      const [track,tyreWidth]=car.wheels[axis<0?0:1]
      const innerWall=Math.min(half-0.386,(track-tyreWidth)/2-0.035)
      const edge=(along,padding=0,push=0)=>sideAt(side,axis-(size+padding)*Math.cos(Math.PI*along),level+(size+padding)*wave(along),push)
      grid(paint,62,13,(along,ratio)=>{
        const depth=axis-size*Math.cos(Math.PI*along),ceiling=crown(side,depth,1)[1]
        return sideAt(side,depth,mix(level+size*wave(along),ceiling,ratio))
      }).name='wheel-fender'
      const lip=(along,ratio)=>edge(along,0.017*ratio,0.001+0.005*wave(ratio))
      grid(paint,62,6,lip).name='wheel-lip'
      grid(inlet,62,15,(along,ratio)=>{
        const point=lip(along,0),slide=ratio**2.35
        point[0]=mix(point[0],side*innerWall,slide)
        point[1]+=0.033*ease(slide/0.034)*wave(along)**0.57
        return point
      }).name='wheel-liner'
      for(const sign of [-1,1])grid(inlet,15,6,(along,ratio)=>{
        const point=sideAt(side,axis+sign*size,mix(level,sill,ratio),0.001*(1-ratio));point[0]=mix(point[0],side*innerWall,along**2.35);return point
      }).name='wheel-throat'
    }
    const podFace=(along,ratio,push=0)=>{
      const point=crown(side,front,along)
      point[1]=mix(sill,Math.max(sill+0.022,point[1]),ratio);point[2]+=0.054*(1-ratio)-push
      return point
    }
    grid(id===9||id===8?carbon:paint,43,12,podFace)
    const ductFace=(along,ratio,push=0)=>podFace(0.023+0.426*along,0.074+0.802*ratio,0.012+push)
    duct(ductFace,9,4,carbon,0.009)
    grid(inlet,28,9,(along,ratio)=>tip(side,along,0.032+0.507*ratio,0.008))
    for(const [start,stop,material] of [[windshield,header,glass],[header,corner,paint],[corner,hatch,paint]]){
      if(!low&&material===paint)continue
      grid(material,Math.ceil(47*(stop-start)),35,(along,ratio)=>roof(side,mix(start,stop,along),1-(1-ratio)**2))
    }
    if(!low){
      grid(paint,81,18,(along,ratio)=>roof(side,mix(header,hatch,along),0.673*ratio))
      grid(paint,81,9,(along,ratio)=>roof(side,mix(header,hatch,along),1-0.029*(1-ratio)**2))
      grid(carbon,4,19,(along,ratio)=>roof(side,header+0.019*along,0.673+0.298*ratio))
      grid(paint,53,19,(along,ratio)=>roof(side,mix(rearFrame(ratio),hatch,along),0.673+0.298*ratio))
    }
    const window=(along,ratio)=>{
      const point=roof(side,mix(header+0.019,rearFrame(ratio),along),0.673+0.298*ratio,low?0.009:0)
      if(low)point[0]+=side*0.006*ratio
      return point
    }
    grid(glass,36,19,window);border(black,0.011,window,32,14)
    trim(black,0.014,ratio=>roof(side,mix(windshield,header,ratio),0.965,0.004),34)
    trim(black,0.012,ratio=>roof(side,header,ratio,0.004),28)
    const rail=period?0.396:0.487
    const joint=(along,ratio,offset=0.002)=>{
      const across=mix(rail,0.986,ratio),height=Math.max(0,(across-0.673)/0.298)
      const point=roof(side,mix(header+0.006,rearFrame(height)+0.036,along),across)
      point[0]+=side*offset*across
      point[1]+=offset*(1-across**4)
      return point
    }
    for(const edge of [along=>joint(along,0),along=>joint(1,along),along=>joint(1-along,1),along=>joint(0,1-along)]){
      trim(black,0.0033,edge,39).name='canopy-joint'
    }
    if(!low){
      const rebate=(along,ratio,depth)=>{
        const point=window(along,ratio)
        point[0]-=side*0.017*depth
        point[1]-=0.011*depth*(1-ratio**3)
        return point
      }
      for(const edge of [0,1]){
        grid(carbon,36,4,(along,ratio)=>rebate(along,edge,ratio))
        grid(carbon,19,4,(along,ratio)=>rebate(edge,along,ratio))
        grid(inlet,30,4,(along,ratio)=>roof(side,mix(windshield,header,edge+(1-2*edge)*ratio*(0.032+0.037*along**8)),0.964*along,-0.003))
      }
      border(inlet,0.006,(along,ratio)=>rebate(along,ratio,1),36,19)
      grid(inlet,37,6,(along,ratio)=>roof(side,mix(windshield,header,along),0.965+0.035*ratio,-0.002))
      const socket=(around,radius,offset=0)=>joint(0.848+0.061*radius*Math.cos(Math.PI*2*around),0.26+0.071*radius*Math.sin(Math.PI*2*around),0.005+offset)
      grid(carbon,29,5,socket)
      trim(silver,0.0016,around=>socket(around,1,0.002),27)
      trim(stripe,0.005,along=>joint(0.811+0.074*along,0.26,0.009),11)
    }
    const skirt=(along,ratio)=>{
      const depth=mix(-axle+frontWheel.size,axle-rearWheel.size,along),point=flank(side,depth,0.978)
      point[0]=mix(point[0]-0.219*side,side*(half-0.011),ratio);point[1]=0.062+0.024*along**2+0.017*ratio
      return point
    }
    grid(carbon,44,9,skirt);border(carbon,0.008,skirt,38,9)
    sidework({id,side,axle,tools,frontWheel,rearWheel,flank,sideAt,sideNet,crown,skirt,window,stripe,pearl,paint,silver,low})
    fenderMirror(config,tools,mirrorAt(side),side,id===10?stripe:paint,mirrorGlass)
    optics({id,side,front,axle,period,tools,crown,podFace,center,white,silver,stripe,pearl,paint,low})
  }
  tailwork({id,tools,rear,half,axle,tyre:car.wheels[1],header,corner,height,cabinHeight,wing,leg,intake,period,roof,crown,center,paint,red,stripe,pearl,silver,low})
}

function prototypeCabin({config,parent,tools,center,roof,period,id,cabinHeight,cowl,firewall,header,windshield,corner,black,silver,stripe,pearl}){
  const {carbon,inlet,grate,lens,block,grid,trim,line,path,border,oval}=tools
  const cloth=steel(0x292c31,0.031,0.779),fabric=steel(period?0x135cbe:0xca1c23,0.073,0.561)
  const warning=steel(0xf5ab22,0.274,0.194),driver=[0.05,-0.049,0.063,-0.051,0.042,0.107][id-6]
  const seatTop=cabinHeight-0.117,seatDepth=corner-0.302,dash=cabinHeight-0.351
  const shoulder=cabinHeight-0.414,depth=seatDepth+0.033,buckle=[driver,0.365,depth-0.135]
  block(inlet,[0,0.153,(cowl+firewall)/2],[0.791,0.042,firewall-cowl+0.065])
  block(carbon,[0,(dash+0.135)/2,cowl],[0.653,dash-0.135,0.045])
  for(const side of [-1,1]){
    const sill=(along,ratio)=>{
      const depth=mix(cowl,firewall,along),edge=center(side,depth,0.855)
      return [mix(0.349*side,edge[0],ratio),mix(0.151,edge[1],ratio),depth]
    }
    grid(carbon,36,14,sill);trim(grate,0.016,along=>sill(along,0.938),28)
    grid(black,26,11,(along,ratio)=>blend(roof(side,firewall,along,-0.031),[side*0.382*along,0.136,firewall-0.035],ratio))
    trim(grate,0.022,ratio=>roof(side,corner+0.041,ratio*0.918,-0.044),23)
    trim(carbon,0.019,along=>roof(side,mix(header,corner+0.052,along),0.612,-0.032),20)
    line(grate,0.017,[side*0.301,0.213,firewall-0.069],roof(side,corner+0.041,0.918,-0.044))
    trim(black,0.013,ratio=>roof(side,mix(windshield,header,0.109),0.964*ratio,0.006),24)
    grid(black,26,6,(along,ratio)=>roof(side,mix(windshield,header,0.113*ratio),along,0.002))
    grid(period?stripe:carbon,24,4,(along,ratio)=>roof(side,mix(header-0.052,header,ratio),0.964*along,0.003))
  }
  const profile=[[0,0.173,0.032,0.12],[0.219,0.176,0.072,0.091],[0.541,0.186,0.119,0.073],[0.657,0.196,0.171,0.066],[0.722,0.139,0.192,0.036],[0.836,0.13,0.224,period?0.035:0.136],[0.943,0.126,0.241,period?0.024:0.121],[1,0.078,0.251,0.04]]
  const seat=(along,ratio,push=0)=>{
    const span=2*along-1
    return [driver+span*at(profile,ratio,1),mix(0.185,seatTop,ratio),seatDepth+at(profile,ratio,2)-at(profile,ratio,3)*span**4-push]
  }
  grid(carbon,26,36,seat);border(grate,0.008,seat,19,29)
  for(const [start,end] of [[0.029,0.39],[0.411,0.628],[0.747,0.982]]){
    const pad=(along,ratio)=>seat(0.085+0.83*along,mix(start,end,ratio),0.026+0.013*wave(along)*wave(ratio))
    grid(cloth,21,11,pad);border(cloth,0.006,pad,17,9)
  }
  const cradle=(along,ratio)=>[driver+0.361*(along-0.5),0.208+0.113*ratio+0.068*(along*2-1)**4,seatDepth+0.069-0.468*ratio]
  grid(cloth,27,11,cradle);border(carbon,0.009,cradle,18,11)
  for(const side of [-1,1]){
    const slot=(along,ratio)=>seat(0.5+side*(0.068+0.254*along),0.649+0.073*ratio,0.013)
    grid(inlet,8,4,slot);border(grate,0.004,slot,8,4)
    const belt=shoulderHarness(slot,driver,side,shoulder,depth,buckle)
    grid(fabric,6,19,belt);trim(grate,0.0015,ratio=>belt(0.839,ratio),19)
    grid(fabric,5,3,(along,ratio)=>blend(slot(along,0.477),[driver+side*(0.049+0.047*along),dash-0.032,firewall-0.037],ratio))
    const clasp=belt(0.446,0.271);clasp[2]-=0.009
    block(silver,clasp,[0.053,0.024,0.011])
  }
  oval(grate,buckle,[0.043,0.032,0.023])
  oval(silver,[driver,buckle[1],buckle[2]-0.014],[0.018,0.018,0.017])
  const dashDepth=cowl+0.251,hub=[driver,dash-0.087,Math.min(depth-0.263,dashDepth+0.182)]
  const fascia=(along,ratio)=>{
    const span=along*2-1
    return [0.354*span,dash+0.042*wave(ratio)-0.072*span**4,cowl+0.251*ratio-0.027*span**2]
  }
  grid(cloth,36,13,fascia);trim(grate,0.016,along=>fascia(along,1),28)
  grid(carbon,36,7,(along,ratio)=>{const point=fascia(along,1);point[1]-=0.151*ratio;return point})
  line(black,0.029,hub,[driver,dash-0.119,dashDepth-0.088])
  const finishWheel=tools.steering(hub,period?0.031/0.139:0.032/0.156)
  if(period){
    const wheel=angle=>[driver+0.143*Math.sin(2*Math.PI*angle),hub[1]+0.139*Math.cos(2*Math.PI*angle),hub[2]-0.031*Math.cos(2*Math.PI*angle)]
    trim(cloth,0.014,wheel,51);trim(warning,0.015,angle=>wheel(0.99+0.02*angle),4)
    for(const spoke of [0.249,0.501,0.751])line(grate,0.012,hub,wheel(spoke))
    finishWheel()
    for(const offset of [-1,0,1]){
      const radius=offset?0.036:0.052,origin=driver+offset*0.089
      const gauge=(angle,ratio,depth)=>[origin+radius*Math.sin(2*Math.PI*angle)*ratio,dash-0.019+radius*Math.cos(2*Math.PI*angle)*ratio,dashDepth+depth]
      oval(inlet,gauge(0,0,0.011),[radius,radius,0.016]);trim(silver,0.004,angle=>gauge(angle,1,0.021),23)
      for(let mark=-8;mark<=8;mark++)line(pearl,0.0011,gauge(mark/22,mark%2?0.746:0.647,0.027),gauge(mark/22,0.875,0.027))
      if(offset)line(warning,0.0017,gauge(0,0,0.029),gauge(-0.217+0.082*offset,0.764,0.029))
      else tools.pointer(warning,gauge(0,0,0.029),radius*0.764,16/22)
    }
    const base=new Vector3(.337,dash-.235,seatDepth-.232)
    block(carbon,[base.x,(base.y+.173)/2,base.z],[.162,base.y-.173,.188])
    roadShifter(config,tools,{base,leather:cloth,seam:stripe,finish:black})
  }else{
    block(carbon,hub,[0.229,0.133,0.029]);block(lens,[driver,hub[1]+0.013,hub[2]+0.017],[0.138,0.074,0.012])
    for(const side of [-1,1]){
      path(cloth,0.017,[[driver+side*0.071,hub[1]-0.077,hub[2]+0.016],[driver+side*0.121,hub[1]-0.059,hub[2]+0.012],[driver+side*0.133,hub[1],hub[2]],[driver+side*0.114,hub[1]+0.077,hub[2]-0.013],[driver+side*0.065,hub[1]+0.079,hub[2]-0.016]],22)
      block(silver,[driver+side*0.094,hub[1],hub[2]-0.034],[0.043,0.112,0.008])
      for(let row=0;row<4;row++)oval([warning,stripe,pearl,fabric][row],[driver+side*0.093,hub[1]+0.042-0.028*row,hub[2]+0.018],[0.008,0.008,0.009])
      oval(grate,[driver+side*0.049,hub[1]-0.043,hub[2]+0.018],[0.018,0.018,0.013])
    }
    tools.lights(id,index=>[driver+0.0075*index,hub[1]+0.058,hub[2]+0.016],0.0028)
    finishWheel()
  }
  touringDriver(tools,{parent,black,silver,low:false},driver,stripe,{depth:depth-0.013,level:shoulder+0.188,reach:period?0.143:0.133,tilt:period?0.031/0.139:0.032/0.156,lap:0.297})
  const consoleSide=-Math.sign(driver),panel=(along,ratio)=>[consoleSide*(0.194+0.116*along),0.279+(dash-0.354)*ratio,seatDepth-0.024-0.369*ratio]
  grid(carbon,12,19,panel);border(grate,0.008,panel,11,14)
  for(let row=0;row<6;row++)for(let col=0;col<3;col++){
    const point=panel(0.175+0.316*col,0.144+0.142*row)
    block(row===5?fabric:col===2?warning:grate,point,[0.021,0.016,0.025])
  }
}

function sidework({id,side,axle,tools,frontWheel,rearWheel,flank,sideAt,sideNet,crown,skirt,window,stripe,pearl,paint,silver,low}){
  const {grid,border,trim,oval,inlet,grate,carbon}=tools
  const start=-axle+frontWheel.size+.053,end=axle-rearWheel.size-.062
  const opening=(ratio)=>{
    if(id===6)return [start+.233*ratio,.721-.429*ratio+.077*wave(ratio)]
    if(id===7)return [start+.143+.226*ratio,.782-.177*ratio**3]
    if(id===8)return [start+.033+.102*ratio,.352+.409*ratio-.081*wave(ratio)]
    if(id===9)return [start+.379*ratio,.411+.459*ratio]
    if(id===10)return [start+.022,.917-.355*ratio**2]
    return [.298+.083*ratio,end-.076]
  }
  const scoop=(along,ratio,push=0,reach=1)=>{
    const [lead,trail]=opening(ratio)
    const top=id===7?.347-.262*along:id===9?.129+.139*wave(along):id===11?.193:.139+.056*along
    const base=id===6?.852-.278*along:id===8?.889-.224*along**2:id===11?.763:.812-.069*wave(along)
    const flare=(id===11?.012:.024)*along**2*(.25+.75*wave(ratio))
    return flank(side,mix(lead,trail,along),mix(top,base,ratio),.015+(.012+flare)*reach+push)
  }
  const mouth=(along,ratio,reach)=>{
    const inset=.027*(1-reach)
    return scoop(mix(inset,1-inset,along),mix(inset,1-inset,ratio),.002*wave(reach),reach)
  }
  const shoulder=(lip,edge,vertical,along,ratio)=>{
    const run=vertical&&edge?Math.min(end-lip[2]-.013,.143):0
    const taper=.013*(along**10-(1-along)**10),span=.013*(edge*2-1)
    const depth=lip[2]+(vertical?span+run*wave(along):taper)
    const target=sideAt(side,depth,lip[1]-(vertical?taper:span),-.004)
    const section=blend(lip,target,ease(ratio))
    section[0]+=side*wave(ratio)*(.003+run*.138*wave(along))
    return section
  }
  sideDuct(tools,'prototype-vent-',id===11?21:49,18,sideNet,mouth,shoulder,(edge,vertical)=>edge&&vertical&&id!==10?paint:carbon)
  if(id===6)trim(stripe,.006,ratio=>scoop(1,ratio,.001),18).name='prototype-vent-bead'
  const edge=(along,ratio)=>{
    const point=skirt(along,.897+.079*ratio)
    point[1]+=.008+.019*ratio
    return point
  }
  grid(id===8?pearl:stripe,43,4,edge)
  if(id===6||id===8||id===10){
    const bridge=(along,ratio)=>{
      const curve=id===6?.888-.608*along:id===8?.198+.438*along:.421+.092*wave(along)
      const point=scoop(along,curve+ratio*(id===10?.055:.129),.013)
      point[0]+=side*.045*wave(ratio)*wave(along)
      return point
    }
    grid(id===6?paint:id===8?pearl:carbon,42,9,bridge).name='prototype-vent-fin'
    trim(id===8?carbon:stripe,.006,along=>bridge(along,1),41).name='prototype-vent-bead'
    if(id===10)for(const station of [.233,.422,.609,.783])trim(grate,.005,ratio=>scoop(station+.059*ratio,.546+.389*ratio,.009),12).name='prototype-vent-fin'
  }else if(id===7){
    const arrow=(along,ratio)=>scoop(along,.991-.535*along-(.031+.221*along)*ratio,.014)
    grid(stripe,42,9,arrow).name='prototype-vent-fin';trim(pearl,.006,along=>arrow(along,1),38).name='prototype-vent-bead'
  }else if(id===9){
    for(const mark of [.278,.438,.598]){
      const claw=(along,ratio)=>scoop(mark+.225*along+.056*ratio*(1-.78*along),.081+.851*along,.016)
      grid(stripe,24,5,claw).name='prototype-vent-fin'
    }
  }else{
    const panel=(along,ratio)=>flank(side,mix(start,.276,along),.142+.683*ratio,.007)
    grid(stripe,44,13,(along,ratio)=>panel(along,ratio*Math.abs(2*along-1)))
    trim(pearl,.009,along=>panel(along,Math.abs(2*along-1)),42)
    for(let slat=1;slat<6;slat++)trim(grate,.006,ratio=>scoop(slat/6,ratio,.008),15).name='prototype-vent-fin'
  }
  const extractor=(along,ratio,lift=0)=>{
    const depth=mix(end-.365,end+.031,along),across=id===11?.588:id===7?.187:.335
    return crown(side,depth,across+(.182+.102*along)*ratio,.008+lift)
  }
  grid(inlet,27,12,extractor);border(carbon,.006,extractor,25,10)
  const slots=id===6?3:id===7?5:id===11?7:4
  for(let slot=0;slot<slots;slot++){
    grid(id===11?stripe:carbon,4,11,(along,ratio)=>extractor((slot+.091+.751*along)/slots,ratio,.004+.019*along))
  }
  if(low)return
  if(id===11){
    const field=(along,ratio,lift=0)=>flank(side,-.327+side*(.5-along)*.431,.764-.529*ratio,.029+lift)
    grid(pearl,28,15,field)
    border(carbon,.004,field,27,13)
    marking(grid,inlet,raceNumbers[id-6],(along,ratio)=>field(.115+.738*along+.043*(1-ratio),.123+.754*ratio,.005),1.328)
  }
  const slider=(along,ratio,push=0)=>{
    const point=window(.164+.414*along,.223+.552*ratio)
    point[0]+=side*(.006+push)
    point[1]+=(.004+push*.5)*(1-ratio**2)
    return point
  }
  border(grate,.004,slider,15,10)
  border(carbon,.005,(along,ratio)=>slider(along,ratio,-.013),19,13)
  for(const edge of [0,1]){
    trim(grate,.003,along=>slider(-.072+1.484*along,edge,.002),20)
    for(const stop of [-.052,.061,.939,1.393])oval(silver,slider(stop,edge,.004),[.003,.004,.004])
  }
  trim(grate,.004,ratio=>slider(.652,ratio,.002),13)
  trim(silver,.005,ratio=>slider(.53,.346+.308*ratio,.004),9)
}

function optics({id,side,front,axle,period,tools,crown,podFace,center,white,silver,stripe,pearl,paint,low}){
  const {trim,grid,border,carbon,inlet,lens}=tools
  const projector=(center,width,height,depth,tilt,power=1)=>{
    const signed=value=>Math.sign(value)*Math.abs(value)**power
    const ring=(around,radius,lift)=>{
      const angle=2*Math.PI*around
      const east=radius*width*signed(Math.cos(angle)),rise=radius*height*signed(Math.sin(angle))
      return [center[0]+east,center[1]+rise*Math.cos(tilt)+lift*Math.sin(tilt),center[2]+rise*Math.sin(tilt)-lift*Math.cos(tilt)]
    }
    const columns=period?48:32
    roundGrid(grid,carbon,columns,6,(around,ratio)=>ring(around,1+.076*wave(ratio),mix(-depth,.69*depth,ratio))).name='prototype-cup'
    roundGrid(grid,silver,columns,7,(around,ratio)=>ring(around,1-.181*ratio,depth*(.69+.112*wave(ratio)))).name='prototype-ring'
    roundGrid(grid,white,columns,8,(around,ratio)=>ring(around,.819*ratio,depth*(1.29-.6*ratio**2)),true).name='prototype-lens'
    if(!low){
      for(let fin=0;fin<12;fin++)grid(lens,2,3,(along,ratio)=>ring((fin+.24*along)/12,.846+.096*ratio,.81*depth))
      if(period)for(let index=-3;index<=3;index++){
        const along=index*.222,span=Math.sqrt(.819**2-along**2)
        trim(silver,.00032,ratio=>{
          const rise=span*(2*ratio-1),distance=Math.hypot(along,rise)
          return ring(Math.atan2(rise,along)/(2*Math.PI),distance,depth*(1.29-.6*(distance/.819)**2))
        },16)
      }
    }
  }
  const light=(along,ratio,lift=0)=>{
    if(id===7)return podFace(0.265+0.692*along,0.531+0.418*ratio-0.055*along,0.016+lift)
    if(id===6)return crown(side,front+0.024+0.102*ratio+0.042*along**2,0.352+0.581*along,0.011+lift)
    if(id===8||id===9){
      const reach=id===9?0.311+0.607*along+0.064*ratio:0.463+0.458*along-0.034*ratio
      const forward=id===9?0.689:0.486
      if(ratio<forward)return podFace(reach,mix(0.139,1,ratio/forward),0.011+lift)
      const point=crown(side,front+(id===9?0.114:0.211)*(ratio-forward)/(1-forward),reach,0.011+lift)
      point[2]-=(0.011+lift)*hump((ratio-forward)/0.137)
      return point
    }
    if(id===10)return crown(side,front+0.024+0.361*ratio+0.032*along,0.541+0.371*along-0.072*ratio,0.012+lift)
    return crown(side,front+0.087+0.438*ratio+0.016*along,0.036+0.872*along+0.029*ratio,0.012+lift)
  }
  grid(lens,34,17,light);border(carbon,0.009,light,28,12)
  if(id===9){
    for(const claw of [0.173,0.483,0.789]){
      const path=(ratio,lift)=>light(claw+.093*ratio,.053+.907*ratio,lift)
      trim(white,.012,ratio=>path(ratio,.009),24)
      if(!low)for(const edge of [-1,1])trim(silver,.0017,ratio=>{
        const point=path(ratio,.007)
        point[0]+=edge*.0145
        return point
      },32)
    }
  }else if(id===7){
    for(const row of [.24,.69])for(const col of [.264,.709])projector(light(col,row,.008),.052,.021,.018,.214,.346)
  }else if(id===6){
    for(const row of [0.213,0.748])trim(white,0.008,along=>light(0.084+0.824*along,row,0.012),22)
    trim(white,0.008,ratio=>light(0.084,mix(0.213,0.748,ratio),0.012),9)
    const fog=(along,ratio,push=0)=>podFace(0.582+0.321*along,0.179+0.657*ratio,0.018+push)
    grid(inlet,18,9,fog);border(carbon,0.007,fog,15,9)
    for(const col of [.231,.512,.789])for(const row of [.213,.524,.823])projector(fog(col,row,.006),.014,.014,.011,.163,.875)
  }else{
    for(const col of [0.276,0.727])for(const row of period?[0.621]:[0.286,0.682]){
      const point=light(col,row,period?.032:.012),scale=period?0.061:id===8?0.042:0.032
      const tilt=id===8&&row<.5?.171:period?.514:.73
      projector(point,scale,scale*.88,.68*scale,tilt)
    }
    if(!period)trim(white,0.007,ratio=>light(0.893,ratio,0.009),22)
    if(id===10)border(stripe,0.006,(along,ratio)=>light(along,ratio,0.007),26,17)
  }
  prototypeTrim({id,side,front,axle,period,tools,crown,center,stripe,pearl,paint,low})
}

export function prototypeTrim({id,side,front,axle,period,tools,crown,center,stripe,pearl,paint,low,frontOnly,frontEdge}){
  const {trim,grid,border,carbon,inlet,grate}=tools
  function wingBand(start,end,across,lift){
    const limits=new Map()
    return (along,ratio)=>{
      if(frontEdge){
        if(!limits.has(ratio)){
          let limit=1
          if(end>frontEdge(across(1,ratio))){
            let upper=1
            limit=0
            for(let step=0;step<18;step++){
              const mid=(limit+upper)/2
              if(mix(start,end,mid)>frontEdge(across(mid,ratio)))upper=mid
              else limit=mid
            }
          }
          limits.set(ratio,limit)
        }
        along*=limits.get(ratio)
      }
      return crown(side,mix(start,end,along),across(along,ratio),lift)
    }
  }
  if(period){
    const bands=[[front,-axle-0.336,false],[-axle-0.336,-axle+0.404,true],[-axle+0.416,0.53,false],[0.536,1.17,true]]
    for(const [start,end,reverse] of frontOnly?bands.slice(0,2):bands){
      const panel=wingBand(start,end,(along,ratio)=>mix(reverse?0.984:0.114,reverse?0.114:0.984,along)*ratio,0.007)
      grid(stripe,39,19,panel);trim(pearl,0.008,along=>panel(along,1),32)
    }
  }else{
    const vent=(along,ratio)=>crown(side,-axle-0.199+0.406*along,0.574+0.274*ratio,0.007)
    grid(inlet,23,14,vent);border(carbon,0.006,vent,17,11)
    for(let slot=0;slot<(low?3:6);slot++)grid(carbon,4,10,(along,ratio)=>{
      const point=vent((slot+0.838*along)/(low?3:6),ratio);point[1]+=0.023*(1-along);return point
    })
    const stripeStart=id===6?0.036:id===8?0.429:0.261
    const stripeEnd=frontEdge?Math.min(-1.121,frontEdge(0)):-1.121
    grid(stripe,54,6,(along,ratio)=>center(side,mix(front+0.061,stripeEnd,along),stripeStart+ratio*(id===7?0.306:0.114),0.007))
    if(id===7)grid(stripe,51,9,wingBand(front+0.118,-axle+0.44,(along,ratio)=>0.272+0.072*along+0.208*ratio,0.006))
    if(id===8)grid(pearl,48,18,wingBand(front+0.026,-axle+0.438,(along,ratio)=>0.452*ratio,0.006))
    if(id===6)grid(stripe,29,8,(along,ratio)=>center(side,mix(front+0.099,-axle,along),0.663+0.163*ratio,0.006))
    if(id===8||id===10){
      const vane=(along,ratio)=>crown(side,mix(front+0.079,-axle+0.164,along),0.104+0.124*ratio,0.012+0.079*wave(along))
      grid(grate,33,9,vane);trim(paint,0.009,along=>vane(along,1),27)
    }
  }
}

function tailwork({id,tools,rear,half,axle,tyre,header,corner,height,cabinHeight,wing,leg,intake,period,roof,crown,center,paint,red,stripe,pearl,silver,low}){
  const {carbon,inlet,grate,lens,grid,line,trim,oval,border,outlet}=tools
  const [throat,vaneCount,exhaust,lampStart,lampHeight]=[
    [.491,4,.178,0,.107],[.434,3,.285,.011,.129],[.471,4,.316,.661,.209],
    [.556,3,.243,.474,.271],[.469,5,.218,.683,.218],[.388,2,.339,.566,.223]
  ][id-6]
  const ruby=steel(0x7b0715,.336,.157)
  const [track,breadth,radius]=tyre,innerWheel=(track-breadth)/2
  const midline=center(1,rear,1)[0]/crown(1,rear,1)[0]
  const rearFace=(side,along,ratio,push=0)=>{
    const point=along<midline?center(side,rear,along/midline):crown(side,rear,(along-midline)/(1-midline))
    point[1]=mix(0.074,point[1],ratio);point[2]+=push-0.046*wave(ratio)
    return point
  }
  for(const side of [-1,1]){
    grid(paint,51,16,(along,ratio)=>rearFace(side,along,mix(throat,1,ratio))).name='prototype-valance'
    const diffuser=(along,ratio)=>{
      const point=rearFace(side,along,throat,.008)
      const sweep=ease((Math.abs(point[0])-innerWheel+.185)/.154)
      const start=axle+mix(.147,radius+.044,sweep)
      return [point[0],mix(0.064,point[1],ratio**2),mix(start,point[2],ratio)]
    }
    const tray=grid(carbon,37,28,diffuser)
    tray.name='diffuser-floor'
    trim(carbon,.009,along=>diffuser(along,1),37)
    const channel=(along,ratio)=>{
      const point=diffuser(along,.574)
      point[1]=mix(.056,point[1],ratio)
      return point
    }
    grid(inlet,37,5,channel).name='diffuser-channel'
    for(const edge of side===1?[0,1]:[1])grid(carbon,18,5,(along,ratio)=>{
      const point=diffuser(edge,along)
      point[1]=mix(.056,point[1],ratio)
      return point
    }).name='diffuser-side'
    for(let vane=0;vane<vaneCount;vane++){
      const blade=(along,ratio)=>{
        const point=diffuser((vane+.344)/vaneCount,along)
        point[1]=mix(0.056,point[1],ratio);point[2]+=0.033*along*(1-ratio);return point
      }
      diffuserBlade(tools,blade,period?.008:id===9?.009:.006,low,tray)
    }
    const lampFoot=(along,ratio)=>{
      const bend=id===6?.053*along**6:id===7?-.114*along**7:id===10?.043*along:0
      const across=mix(lampStart,.964,along)
      const roof=rearFace(side,across,1)[1]
      const height=id===6||id===7?mix(id===6?.424:.451,id===6?.481:.518,ratio)+bend*.52:
        id===9||period?mix(id===9?.44:.454,id===9?.593:.589,ratio):mix(.074,roof,.9-lampHeight*(1-ratio)+bend)
      const joint=rearFace(side,across,Math.min(.976,Math.max(throat+.023,(height-.074)/(roof-.074))),-.006)
      return {joint,height}
    }
    const lamp=(along,ratio,push=0)=>{
      const {joint:point,height}=lampFoot(along,ratio)
      point[1]=height
      point[2]+=.029+push+.003*wave(ratio)
      return point
    }
    const seat=(across,up)=>{
      const {joint}=lampFoot(across,up)
      if(low)joint[2]-=.006
      return joint
    }
    lampHousing(tools,'prototype-tail',42,8,lens,lamp,seat,{joined:id===6})
    const guide=(gauge,project,count)=>{
      trim(ruby,gauge*1.29,along=>{
        const point=project(along)
        point[2]-=gauge*.831
        return point
      },count)
      trim(red,gauge,project,count).name='prototype-lamp-guide'
    }
    const panel=(cols,rows,shape)=>{
      grid(red,cols,rows,shape).name='prototype-lamp-guide'
      for(const edge of [0,1])for(const vertical of [false,true]){
        const frame=(along,reach)=>vertical?shape(edge,along,-.012*reach):shape(along,edge,-.012*reach)
        if(vertical)grid(ruby,2,rows,(reach,along)=>frame(along,reach))
        else grid(ruby,cols,2,frame)
      }
    }
    if(id===9){
      for(const nib of [.134,.422,.716]){
        const claw=(along,ratio,push=0)=>lamp(nib+.114*ratio+(.098-.064*ratio)*along,.076+.847*ratio,.011+push)
        panel(6,13,claw)
        border(ruby,.0022,(along,ratio)=>claw(along,ratio,-.002),6,11)
      }
      const fin=(along,ratio)=>{
        const point=crown(side,mix(axle-0.276,rear,along),0.655-0.177*along)
        point[1]+=0.151*ratio*along**1.3;return point
      }
      grid(paint,38,8,fin);trim(stripe,0.008,along=>fin(along,1),31)
    }else if(period){
      for(const cell of [.261,.714]){
        const point=lamp(cell,.527,.016)
        oval(ruby,point,[.054,.051,.019])
        const ring=(angle,reach,push)=>[point[0]+reach*Math.cos(2*Math.PI*angle),point[1]+reach*Math.sin(2*Math.PI*angle),point[2]+push]
        guide(.009,angle=>ring(angle,.038,.014),32)
        if(!low){
          trim(grate,.0024,angle=>ring(angle,.056,0),38)
          for(let rib=0;rib<18;rib++)grid(ruby,2,5,(along,ratio)=>ring((rib+.11*along)/18,.03+.016*ratio,.018+.005*wave(ratio)))
        }
      }
      const rearBand=(along,ratio)=>rearFace(side,.467*along,.684+.231*ratio,.015)
      grid(stripe,21,6,rearBand);trim(pearl,.007,along=>rearBand(along,1),21)
    }else if(id===8){
      for(const row of [.243,.709])guide(.009,along=>lamp(.106+.791*along,row,.012),25)
      guide(.011,ratio=>lamp(.901,.244+.467*ratio,.012),13)
    }else if(id===10){
      for(let bar=0;bar<4;bar++){
        const segment=(along,ratio,push=0)=>lamp(.064+.208*bar+.154*along+.051*ratio,.143+.684*ratio,.009+push)
        panel(7,9,segment)
      }
    }else{
      if(!low)for(let cell=0;cell<36;cell++)grid(grate,3,7,(along,ratio)=>lamp((cell+.151+.687*along)/36,.241+.579*ratio,.002+.003*wave(ratio)))
      guide(.012,along=>lamp(along,.593,.012),34)
      if(id===7)guide(.008,ratio=>lamp(.947,.098+.497*ratio,.012),11)
      if(id===6)trim(stripe,.007,along=>lamp(along,.148,.008),36)
    }
    if(!period){
      const fin=(along,ratio)=>{
        const depth=mix(corner+0.041,rear-0.058,along),foot=center(side,depth,0)
        return [side*(0.009+0.033*(1-ratio)**3),mix(foot[1]-0.022,mix(cabinHeight+0.046,height-(id===9?0.371:0.085),along),ratio),depth]
      }
      grid(id===7||id===10?carbon:paint,58,12,fin).name='prototype-fin'
      if(side===1){
        const close=(along,ratio,across)=>{
          const point=fin(along,ratio)
          point[0]*=2*across-1
          return point
        }
        grid(carbon,58,3,(along,across)=>close(along,1,across))
        for(const edge of [0,1])grid(carbon,3,12,(across,ratio)=>close(edge,ratio,across))
      }
      trim(carbon,0.01,along=>fin(along,1),47)
      grid(stripe,43,4,(along,ratio)=>{
        const point=fin(along,.799+.052*ratio)
        point[0]+=side*.003
        return point
      })
      if(!low){
        for(let rivet=0;rivet<7;rivet++)oval(grate,fin(0.208+rivet*0.114,0.912),[0.006,0.007,0.007])
        const field=(along,ratio,lift=0)=>{
          const point=fin((id===9?.522:.618)+side*(.5-along)*.163,.235+.512*ratio)
          point[0]+=side*(.003+lift)
          return point
        }
        grid(pearl,21,9,field)
        border(grate,.0025,field,21,9)
        marking(grid,inlet,raceNumbers[id-6],(along,ratio)=>field(.122+.701*along+.051*(1-ratio),.137+.721*ratio,.002),1.343)
      }
    }
    const port=rearFace(side,exhaust,throat+.134,.059)
    const width=period?.041:id===10?.049:id===9?.057:.053
    const rise=period?.04:id===8?.036:id===9?.033:.039
    outlet(port,width,rise,silver,[grate,silver,grate])
    const span=Math.abs(crown(side,rear,1)[0]),flange=period?.018:id===9?.031:.024
    const shield=(around,ratio,lift=0)=>{
      const phase=around*2*Math.PI,across=Math.cos(phase),up=Math.sin(phase)
      const east=port[0]+side*(width*1.056+flange*ratio)*across
      const level=port[1]+(rise*1.056+ratio*(up<0?.008:.018))*up
      const station=Math.abs(east)/span
      const altitude=(level-.074)/(rearFace(side,station,1)[1]-.074)
      const depth=rearFace(side,station,altitude,.004)[2]
      const bead=.0017*wave(3*ratio)**2
      return [east,level,mix(port[2]-.021,depth,ratio**.73)+bead+lift]
    }
    grid(grate,48,15,shield).name='prototype-heat-shield'
    grid(carbon,48,3,(around,ratio)=>shield(around,1,-.009*ratio)).name='prototype-heat-edge'
    trim(carbon,.0036,around=>shield(around,1),48)
    if(!low){
      trim(silver,.0014,around=>shield(around,0),48)
      for(const along of [.241,.598])trim(silver,.0009,around=>shield(around,along),48)
      for(const around of [.047,.171,.329,.453,.597,.903]){
        const pin=shield(around,.854,.001)
        oval(silver,pin,[.0028,.0028,.002])
      }
    }
  }
  if(!period){
    const [offset,reach,power,taper,curve]=[
      [.159,.722,.589,.132,.044],[.186,.778,.824,.276,.031],[.146,.701,.66,.219,.053],
      [.219,.793,.592,.337,.035],[.125,.669,.784,.163,.039]
    ][id-6]
    const inletDepth=header+offset
    const section=(around,scale,along=0)=>{
      const angle=around*2*Math.PI
      const signed=value=>Math.sign(value)*Math.abs(value)**power
      const across=signed(Math.cos(angle)),rise=signed(Math.sin(angle))
      const width=intake*(1-.568*along**1.18)*scale
      return [across*width*(1-rise*taper),height-.037-.09*along**2+rise*scale*(.037-.014*along),inletDepth+reach*along+curve*across**2*(1-along)]
    }
    const profile=(around,along)=>section(around,1,along)
    const lip=(around,ratio)=>{
      const point=section(around,1-.145*ratio)
      point[2]-=.006*wave(ratio)
      return point
    }
    const port=(around,ratio,scale=1)=>{
      const point=section(around,(.855-.112*ratio)*scale)
      point[2]=mix(point[2],inletDepth+.085,ratio)
      return point
    }
    roundGrid(grid,paint,56,26,profile).name='prototype-duct-shell'
    roundGrid(grid,carbon,56,8,lip).name='prototype-duct-lip'
    roundGrid(grid,grate,56,11,port).name='prototype-duct-wall'
    roundGrid(grid,low?inlet:honeycomb(136),56,8,(around,scale)=>port(around,1,scale),true).name='prototype-duct-screen'
    roundGrid(grid,carbon,56,6,(around,scale)=>section(around,scale,1),true).name='prototype-duct-tail'
    for(const side of [-1,1]){
      const skirt=(around,along,ratio)=>{
        const shoulder=profile(around,along)
        const root=roof(side,shoulder[2],Math.abs(shoulder[0])/(.224+.069*along),-.004)
        const point=blend(root,shoulder,ratio)
        point[0]+=side*.009*wave(ratio)*Math.abs(shoulder[0])/intake
        return point
      }
      const edge=side===1?1:.5
      grid(carbon,low?27:26,6,(along,ratio)=>skirt(edge,along,ratio)).name='prototype-duct-side'
      for(const end of [0,1])grid(carbon,14,6,(across,ratio)=>skirt(mix(.75,edge,across),end,ratio)).name='prototype-duct-apron'
      if(!low){
        trim(carbon,.0016,along=>profile(side===1?.071:.429,along),34)
        const station=side===1?.183:.317
        grid(carbon,11,3,(along,ratio)=>blend(port(station,along),port(1-station,along),ratio)).name='prototype-duct-fin'
        line(grate,.002,port(station,0),port(1-station,0)).name='prototype-duct-fin'
      }
    }
  }
  if(!wing)return
  const fastener=socketScrew(grid,silver,grate,inlet)
  const wingLevel=height-(period?0.073:0.091),wingEnd=rear+(period?0.221:0.044)
  const [chord,sweep,rise,camber,tip]=({
    6:[.321,.036,.048,.031,.007],7:[.293,.019,.052,.027,.009],8:[.328,.042,.056,.034,.005],
    10:[.278,.016,.049,.028,.004],11:[.337,.024,.043,.025,.002]
  })[id]
  const aerofoil=(along,ratio,down=0)=>{
    const across=2*along-1,curve=Math.max(0,wave(ratio))
    const thickness=.004+.031*Math.sqrt(curve)*(1.21-.655*ratio)
    return [across*wing,wingLevel+rise*ratio-camber*curve+tip*across**4-down*thickness,wingEnd-(chord-.013*across**4)*(1-ratio)-sweep*across**2]
  }
  for(const edge of [0,1]){
    grid(period?paint:carbon,51,17,(along,ratio)=>aerofoil(along,ratio,edge)).name=edge?'prototype-foil-lower':'prototype-foil-upper'
    grid(carbon,51,3,(along,ratio)=>aerofoil(along,edge,ratio))
    trim(carbon,edge?.0022:.004,along=>aerofoil(along,edge,.5),45)
  }
  if(!low)wingLettering(tools,pearl,['FERRARI','PORSCHE','TOYOTA',null,'AUDI','MAZDA'][id-6],aerofoil,wing)
  for(const side of [-1,1]){
    const plate=(along,ratio)=>{
      const bevel=id===6?.051*ratio:id===7?.049*along**4:id===8?.06*(1-ratio):.013
      const lift=id===10?.088*along**4:id===7?.052*(1-along)**5:.022*along
      const front=wingEnd-chord-sweep-.063+bevel
      const back=wingEnd-sweep+.014+.012*(1-ratio)
      const base=wingLevel-(period?.089:.176)+lift
      return [side*wing,mix(base,wingLevel+rise+tip+.013,ratio),mix(front,back,along)]
    }
    wingEndplate(tools,'prototype',side,plate,period?paint:carbon,carbon,16,12,.007,low)
    if(!low){
      const bracket=(along,ratio)=>{
        const point=aerofoil(side>0?1:0,.122+.793*along,.432)
        point[0]+=side*.008
        point[1]+=.022*(ratio-.5)
        return point
      }
      grid(grate,20,3,bracket)
      for(const station of [.074,.388,.689,.927]){
        const point=bracket(station,.5)
        fastener(point,[side,0,0],.006)
      }
    }
    const anchor=(along,offset,lift)=>{
      const depth=rear-.416+.214*along,across=leg+offset
      const inner=Math.abs(center(side,depth,1)[0])
      if(across<=inner)return center(side,depth,across/inner,lift)
      const outer=Math.abs(crown(side,depth,1)[0])
      return crown(side,depth,(across-inner)/(outer-inner),lift)
    }
    const mount=(along,ratio,offset=0)=>{
      const point=anchor(along,offset,-.009)
      const target=aerofoil(0.5+side*(leg+offset)/(2*wing),0.331+0.366*along,.86)
      return blend(point,target,ratio)
    }
    if(low)grid(carbon,11,17,mount).name='prototype-wing-post'
    else{
      const spine=(along,ratio,section)=>mount(along,ratio,section*(.005+.008*wave(along)+.004*(1-ratio)))
      const shoe=(along,ratio,under=1.126)=>aerofoil(.5+(side*leg+.069*(ratio-.5))/(2*wing),.251+.536*along,under)
      const base=(along,ratio,lift=.006)=>anchor(-.067+1.134*along,.068*(ratio-.5),lift)
      grid(grate,16,5,shoe)
      grid(carbon,16,5,base)
      border(grate,.003,base,16,5)
      border(carbon,.0034,shoe,17,5)
      for(const edge of [0,1]){
        grid(carbon,11,17,(along,ratio)=>spine(along,ratio,2*edge-1)).name='prototype-wing-post'
        grid(carbon,3,17,(along,ratio)=>spine(edge,ratio,2*along-1))
        for(const along of [true,false]){
          const count=along?16:5
          grid(grate,count,3,(axis,ratio)=>shoe(along?axis:edge,along?edge:axis,mix(1.126,.94,ratio)))
          grid(carbon,count,3,(axis,ratio)=>base(along?axis:edge,along?edge:axis,mix(.006,-.009,ratio)))
        }
        for(const station of [.124,.876]){
          fastener(shoe(station,.149+.702*edge),[0,-1,0],.005)
          fastener(base(station,.149+.702*edge),[0,1,0],.005)
        }
      }
    }
    for(const edge of [0,1])trim(carbon,0.009,ratio=>mount(edge,ratio),18)
    if(id===6)line(stripe,0.014,plate(0.027,0.254),plate(0.936,0.271))
    if(id===7||id===8||id===10){
      grid(stripe,21,4,(along,ratio)=>{const point=plate(along,.654-.423*along+.173*ratio);point[0]+=side*.007;return point})
    }
  }
}
