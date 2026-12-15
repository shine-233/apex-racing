import {coachTools,at,steel,mix,ease,wave,hump,blend,aperture,hingedWing,wingShell,mirrorMount,windscreenArms,roofSamples,lampHousing,lampGlass} from './coachkit.js'

const sections=[
  [-2.18,0.906,0.394,0.364,0.012,0.341],[-2.113,0.926,0.418,0.424,0.049,0.295],
  [-1.905,0.958,0.46,0.593,0.125,0.205],[-1.72,0.974,0.504,0.7,0.117,0.181],
  [-1.385,0.98,0.568,0.781,0.034,0.181],[-1.106,0.974,0.623,0.74,0.061,0.193],
  [-0.925,0.961,0.651,0.677,0.084,0.2],[-0.678,0.913,0.674,0.611,0.063,0.425],
  [-0.517,0.865,0.697,0.581,0.036,0.514],[-0.131,0.844,0.724,0.584,0.022,0.541],
  [0.332,0.871,0.743,0.623,0.029,0.558],[0.49,0.907,0.782,0.658,0.045,0.51],
  [0.776,0.954,0.802,0.728,0.112,0.288],[0.972,0.972,0.779,0.793,0.167,0.236],
  [1.385,0.981,0.742,0.863,0.072,0.238],[1.717,0.978,0.704,0.819,0.142,0.278],
  [1.87,0.971,0.681,0.782,0.128,0.443],[2.067,0.944,0.659,0.745,0.048,0.602],
  [2.189,0.91,0.648,0.775,0.015,0.722]
]
const canopy=[
  [-1.36,0.552,0.417],[-1.259,0.65,0.434],[-1.046,0.751,0.469],[-0.707,0.91,0.495],
  [-0.487,0.976,0.507],[-0.249,1.021,0.514],[0.002,1.038,0.518],[0.251,1.021,0.503],
  [0.499,0.978,0.459],[0.742,0.916,0.408],[1.103,0.839,0.362],[1.562,0.741,0.303],[1.893,0.662,0.255]
]
const venturi=[
  [0,0.025,0.173],[0.11,0.057,0.425],[0.22,0.135,0.482],[0.455,0.401,0.465],
  [0.64,0.612,0.396],[0.79,0.701,0.277],[0.9,0.698,0.145],[1,0.554,0.089]
]

export function valkyrie(config){
  const {parent,paint,black,glass,red,white,silver,car,radius,low}=config
  const {carbon,lens,grate,inlet,grid,trim,line,oval,block,border,outlet,path,steering,lights,headlamp}=coachTools(config)
  const acid=steel(0xd8d939,0.378,0.228),titanium=steel(0xa28b62,0.64,0.261),ruby=steel(0x7c0513,0.51,0.176)
  const clear=low?null:lampGlass(0xe3eff9,.125),garnet=low?null:lampGlass(0xba1531,.138)
  const chassis=parent.children.find(mesh=>mesh.geometry?.type==='BoxGeometry'&&mesh.geometry.parameters.depth>2.5)
  if(chassis){chassis.scale.set(0.198,0.883,0.614);chassis.position.y=0.132}
  const nose=sections[0][0],tail=sections.at(-1)[0],axle=car.base/2
  const span=depth=>at(sections,depth,1)
  const sheet=(side,depth,ratio,offset=0)=>{
    const spread=span(depth),front=ease((-depth-1.806)/0.374),rear=ease((depth-1.826)/0.363)
    const vane=0.079*hump((depth+1.251)/0.372)*hump((ratio-0.524)/0.099)
    const trough=0.085*hump((depth-1.403)/0.718)*hump((ratio-0.555)/0.153)
    const shoulder=ease((ratio-0.398)/0.431),roll=1-Math.sqrt(1-ease((ratio-0.82)/0.18)**2)
    let height=mix(at(sections,depth,2),at(sections,depth,3),shoulder)-at(sections,depth,4)*roll-vane-trough
    const [track,width,level]=car.wheels[depth<0?0:1],arch=level+0.116,distance=Math.abs(depth)-axle
    if(Math.abs(distance)<arch){
      const ceiling=level+Math.sqrt(arch**2-distance**2)
      const overlap=ease((spread*ratio-(track-width)/2+0.119)/0.091)
      height+=overlap*Math.max(0,ceiling-height)
    }
    return [side*spread*ratio,height+offset,depth+front*0.09*ratio**4-rear*0.109*ratio**3]
  }
  parent.userData.bonnet={nose,cap:sheet}
  const flank=(side,depth,level,push=0)=>{
    const point=sheet(side,depth,1),taper=(point[1]-level)**2*(0.052+0.095*hump(depth/0.746))
    return [point[0]+side*(push-taper),level,point[2]]
  }
  const tub=(side,depth,ratio)=>{
    const point=sheet(side,depth,0.577),seat=0.124+0.243*hump((depth+1.988)/0.633)+0.361*ease((depth-1.067)/1.052)
    return [side*mix(0.153+0.268*hump(depth/0.969),Math.abs(point[0]),ratio),mix(seat,point[1]-0.013,ratio),depth]
  }
  const bubble=(side,depth,ratio,offset=0)=>{
    const width=at(canopy,depth,2),level=at(canopy,depth,1)
    const sweep=0.407*hump((depth+1.241)/0.492)-0.137*hump((depth-1.293)/0.477)
    const south=depth+sweep*ratio**3,edge=sheet(side,south,width/span(south))[1]
    const curve=1-Math.sqrt(Math.max(0,1-ratio**3.327))
    return [side*(ratio*width+offset*ratio**3),mix(level,edge,curve)+offset*(1-ratio**4),south]
  }
  const windowUV=(along,ratio)=>[mix(-0.504-0.218*ratio+0.037*ratio**5,0.234+0.157*ratio-0.077*ratio**5,along),0.664+0.332*(1-(1-ratio)**2)+0.091*along**7*(1-ratio)**2]
  const cutout=depth=>low?0:(at(canopy,depth,2)-0.034)/span(depth)*ease((depth+0.986)/0.147)*ease((0.524-depth)/0.136)
  if(!low){
    Object.assign(glass,{transparent:true,depthWrite:false,forceSinglePass:true,opacity:0.357,metalness:0.347,roughness:0.093})
    glass.color.set(0x1d3342)
    const suede=steel(0x313436,0.061,0.711),belt=steel(0xb2c429,0.153,0.462)
    block(black,[0,0.252,-0.211],[0.775,0.059,1.218])
    for(const side of [-1,1]){
      grid(carbon,32,17,(along,ratio)=>{
        const depth=mix(-0.854,0.411,along)
        return blend([side*0.393,0.257,depth],sheet(side,depth,cutout(depth)+0.011),ratio)
      })
      grid(carbon,19,14,(along,ratio)=>blend([side*0.385*along,0.247,0.397],bubble(side,0.393,along,-0.023),ratio))
      const seat=(along,ratio,lift=0)=>{
        const across=along*2-1
        return [side*0.199+across*(0.192-0.089*ease((ratio-0.622)/0.206)),0.289+0.573*ratio,0.038+0.298*ratio-0.081*across**4-lift]
      }
      grid(carbon,24,36,seat);border(black,0.012,seat,18,29)
      for(const [start,end] of [[0.035,0.279],[0.297,0.474],[0.492,0.651],[0.753,0.967]]){
        const pad=(along,ratio)=>seat(0.117+0.766*along,mix(start,end,ratio),0.021+0.012*wave(along)*wave(ratio))
        grid(suede,13,9,pad);border(suede,0.007,pad,11,7)
      }
      const base=(along,ratio)=>[side*0.199+0.351*(along-0.5),0.302+0.142*ratio+0.056*(along*2-1)**4,0.049-0.447*ratio]
      grid(suede,19,14,base);border(carbon,0.009,base,17,11)
      for(const edge of [-1,1]){
        const strap=(along,ratio)=>seat(0.5+edge*(0.083+0.157*along),0.726-0.663*ratio,0.049)
        grid(belt,5,19,strap);trim(grate,0.0016,ratio=>strap(0.8,ratio),19)
        block(silver,strap(0.52,0.272),[0.048,0.018,0.014])
        grid(belt,5,3,(along,ratio)=>blend(strap(along,0),[side*0.199+edge*(0.039+0.049*along),0.679,0.387],ratio))
      }
      oval(silver,[side*0.199,0.326,0.007],[0.034,0.03,0.013])
      block(grate,[side*0.346,0.673,-0.606],[0.141,0.082,0.024]).rotation.y=-side*0.32
      block(lens,[side*0.346,0.673,-0.596],[0.129,0.071,0.017]).rotation.y=-side*0.32
    }
    block(carbon,[0,0.472,-0.758],[0.792,0.328,0.204])
    block(grate,[0,0.643,-0.562],[0.153,0.103,0.044]);block(lens,[0,0.643,-0.536],[0.142,0.091,0.011])
    line(carbon,0.036,[-0.199,0.626,-0.327],[-0.199,0.562,-0.731])
    const finishWheel=steering([-0.199,0.626,-0.318],0.051/0.181)
    for(const side of [-1,1]){
      path(suede,0.016,[[-0.199+side*0.064,0.536,-0.293],[-0.199+side*0.121,0.554,-0.306],[-0.199+side*0.133,0.627,-0.315],[-0.199+side*0.112,0.703,-0.339],[-0.199+side*0.062,0.717,-0.344]],23)
      for(let row=0;row<4;row++)oval([acid,ruby,silver,acid][row],[-0.199+0.094*side,0.665-row*0.026,-0.294],[0.009,0.009,0.007])
      block(silver,[-0.199+0.108*side,0.617,-0.363],[0.038,0.108,0.011])
    }
    block(carbon,[-0.199,0.626,-0.318],[0.225,0.123,0.031]);block(lens,[-0.199,0.629,-0.298],[0.136,0.08,0.013])
    lights(car.id,index=>[-0.199+0.008*index,0.681,-0.301])
    finishWheel()
  }
  const splitter=(along,ratio)=>{
    const across=along*2-1,edge=Math.abs(across)
    return [across*0.973,0.087+0.023*ratio+0.032*hump((edge-0.754)/0.025)+0.023*edge**18,-2.243+0.192*edge**4+ratio*0.287]
  }
  grid(carbon,126,12,splitter);trim(carbon,0.014,along=>splitter(along,0),116)
  grid(carbon,82,8,(along,ratio)=>{
    const across=2*along-1
    return [0.679*across,0.129+0.035*ratio-0.018*across**4,-2.204+ratio*0.231+0.068*across**2]
  })
  const scoop=(along,ratio)=>{
    const across=2*along-1,depth=0.203+1.262*ratio
    const height=at(canopy,depth,1)+(0.036+0.063*wave(ratio))*Math.sqrt(1-across**4)
    return [across*(0.126+0.058*wave(ratio)),height,depth]
  }
  grid(carbon,39,61,scoop)
  grid(inlet,36,5,(along,ratio)=>{const point=scoop(along,0);point[1]-=0.059*ratio;return point})
  trim(carbon,0.008,along=>scoop(along,0),31)
  const windscreen=(side,depth,ratio,lift=0)=>bubble(side,depth-(low?0:0.216*ratio*(depth+1.254)/0.727),ratio,lift)
  if(!low){
    windscreenArms(parent,car,windscreen,-1.254,-0.527)
    parent.userData.bonnet.roofPoints=roofSamples((side,along,across)=>bubble(side,mix(-.527,.376,along)-.216*(1-along)*across,across))
  }
  const wing=(along,ratio,under=0)=>{
    const across=along*2-1
    return [across*0.716,0.821-0.074*across**2+0.063*ratio-0.019*wave(ratio)-under*(0.008+0.028*wave(ratio)),1.941+0.239*ratio-0.049*across**2]
  }
  const pivot=wing(0.966,0.693)
  const moving=hingedWing(config,{line,oval,carbon,grate},pivot,0.197,[0.65,0.658,2.063],wing(0.947,0.322,1))
  moving(()=>{
    wingShell(grid,carbon,'pivot-foil',64,19,wing)
    trim(grate,.0027,along=>wing(along,1,.5),57)
    for(const edge of [0,1]){
      oval(grate,wing(edge?0.966:0.034,0.693),[0.022,0.013,0.014])
    }
  })
  block(black,[0,0.561,2.096],[0.534,0.134,0.081])
  block(grate,[0,0.555,2.14],[0.479,0.106,0.019])
  block(inlet,[0,0.311,2.111],[0.059,0.29,0.142])
  for(let row=0;row<3;row++)line(red,0.006,[-0.019,0.387+row*0.017,2.185],[0.019,0.387+row*0.017,2.185])
  oval(carbon,[0,0.882,1.073],[0.027,0.075,0.249]);oval(red,[0,0.889,1.297],[0.014,0.018,0.031])
  for(const side of [-1,1]){
    grid(paint,184,48,(along,ratio)=>{
      const depth=mix(nose,tail,along)
      return sheet(side,depth,mix(cutout(depth),1,ratio))
    }).name='coach-deck'
    grid(carbon,106,15,(along,ratio)=>tub(side,mix(nose,tail,along),ratio))
    grid(black,72,7,(along,ratio)=>{
      const point=tub(side,mix(nose,tail,along),0);point[0]*=ratio;return point
    })
    for(const [start,end,material] of [[-1.36,-1.254,black],[-1.254,-0.527,glass],[-0.527,0.376,paint],[0.376,1.893,carbon]]){
      if(!low&&material===paint)aperture(grid,paint,(along,ratio)=>[mix(start,end,along)-0.216*(1-along)*ratio,ratio],windowUV,(depth,ratio)=>bubble(side,depth,ratio),47,24)
      else grid(material,Math.ceil(52*(end-start)),39,(along,ratio)=>{
        const curve=1-(1-ratio)**2,offset=!low&&material===glass?0.216*along*curve:0
        return bubble(side,mix(start,end,along)-offset,curve)
      })
    }
    const window=(along,ratio)=>bubble(side,...windowUV(along,ratio),low?0.006:0)
    grid(glass,47,24,window);border(black,0.012,window,44,19)
    trim(black,0.014,along=>windscreen(side,-0.527,along,0.004),31)
    trim(black,0.012,along=>windscreen(side,-1.254,along,0.005),28)
    const doorFront=ratio=>-0.494-(low?0:0.216*ratio)
    const doorRear=ratio=>0.356-0.014*wave(ratio)
    const doorBase=0.9993,doorTop=0.235
    const frame=[
      along=>[mix(doorFront(doorTop),doorRear(doorTop),along),doorTop],
      along=>{const ratio=mix(doorTop,doorBase,along);return [doorRear(ratio),ratio]},
      along=>[mix(doorRear(doorBase),doorFront(doorBase),along),doorBase],
      along=>{const ratio=mix(doorBase,doorTop,along);return [doorFront(ratio),ratio]}
    ]
    for(const edge of frame){
      trim(black,0.0032,along=>bubble(side,...edge(along),0.002),43).name='canopy-joint'
      if(!low)trim(inlet,0.005,along=>bubble(side,...edge(along),-0.013),43)
    }
    const seat=bubble(side,doorRear(doorBase),1)
    trim(black,0.0032,ratio=>sheet(side,seat[2],mix(Math.abs(seat[0])/span(seat[2]),1,ratio),0.002),21)
    if(!low){
      const pane=(along,ratio,lift=-0.003)=>windscreen(side,mix(-1.254,-0.527,along),ratio,lift)
      for(const edge of [0,1]){
        grid(inlet,39,4,(across,along)=>pane(edge+(1-2*edge)*(0.037+0.025*across**8)*along,across))
        grid(carbon,47,4,(along,ratio)=>bubble(side,...windowUV(along,edge),-0.018*ratio))
        grid(carbon,24,4,(along,ratio)=>bubble(side,...windowUV(edge,along),-0.018*ratio))
      }
      grid(inlet,39,4,(along,ratio)=>pane(along,1-0.004*ratio**2))
      border(inlet,0.006,(along,ratio)=>bubble(side,...windowUV(along,ratio),-0.018),47,24)
      for(const depth of [-0.371,0.197]){
        const hinge=(along,ratio)=>bubble(side,depth+0.098*along,0.216+0.038*ratio,0.004+0.003*wave(ratio))
        grid(carbon,13,7,hinge)
        trim(grate,0.002,along=>hinge(along,0.5),12)
        for(const along of [0.291,0.709])trim(black,0.0015,ratio=>hinge(along,ratio),8)
      }
    }
    const arches=[-1,1].map((end,index)=>{
      const level=car.wheels?.[index]?.[2]??radius
      return {center:end*axle,level,size:level+0.035}
    })
    const frontGap=-axle+arches[0].size,backGap=axle-arches[1].size
    for(const {center,level,size} of arches){
      const arc=(along,extra=0,push=0)=>flank(side,center-(size+extra)*Math.cos(along*Math.PI),level+(size+extra)*wave(along),push)
      grid(paint,62,10,(along,ratio)=>{
        const depth=center-size*Math.cos(along*Math.PI)
        return flank(side,depth,mix(level+size*wave(along),sheet(side,depth,1)[1],ratio))
      }).name='wheel-fender'
      const lip=(along,ratio)=>arc(along,0.017*ratio,0.001+0.003*wave(ratio))
      grid(paint,62,6,lip).name='wheel-lip'
      const linerRows=low&&center<0?38:15
      grid(inlet,62,linerRows,(along,ratio)=>{
        const point=lip(along,0),slide=ratio**2.35
        point[0]=mix(point[0],0.573*side,slide)
        const ceiling=sheet(side,point[2],Math.abs(point[0])/span(point[2]))[1]-0.009
        point[1]+=Math.min(0.069*wave(along)**0.57,ceiling-point[1])*ease(slide/0.045)
        return point
      }).name='wheel-liner'
      for(const edge of [-1,1]){
        const depth=center+edge*size
        grid(inlet,linerRows,9,(along,ratio)=>{
          const point=flank(side,depth,mix(at(sections,depth,5),level,ratio),0.001*ratio);point[0]=mix(point[0],0.573*side,along**2.35);return point
        }).name='wheel-throat'
        for(const height of [0.229,0.429])line(grate,0.019,[side*0.177,height,center+edge*0.323],[side*0.682,height+0.017,center])
      }
    }
    for(const [start,end] of [[nose,-axle-arches[0].size],[frontGap,backGap],[axle+arches[1].size,tail]]){
      const edge=depth=>flank(side,depth,at(sections,depth,5))
      grid(paint,Math.ceil(59*(end-start)),16,(along,ratio)=>{
        const depth=mix(start,end,along)
        return flank(side,depth,mix(at(sections,depth,5),sheet(side,depth,1)[1],ratio))
      })
      grid(carbon,Math.ceil(46*(end-start)),8,(along,ratio)=>{
        const depth=mix(start,end,along)
        return blend(edge(depth),tub(side,depth,0.932),ratio)
      })
    }
    const cowl=(along,ratio)=>sheet(side,-1.754+0.843*along,0.488+0.088*along+(ratio-0.5)*(0.033+0.144*wave(along)**0.63),0.006)
    grid(inlet,46,16,cowl);border(acid,0.004,cowl,41,6)
    trim(black,0.003,along=>sheet(side,-1.948+0.464*along**1.8,0.473*along,0.004),24)
    const lamp=(around,reach,lift=0)=>{
      const angle=2*Math.PI*around,across=reach*Math.cos(angle),south=reach*Math.sin(angle)
      return sheet(side,-1.995+0.109*south+0.046*across,0.844+0.107*across,0.008+0.014*(1-reach**2)+lift)
    }
    grid(lens,45,13,lamp);trim(carbon,0.008,around=>lamp(around,1),45)
    if(!low){
      const cover=(around,ratio)=>lamp(around,ratio,.004+.025*ease((1-ratio)/.21))
      lampHousing({grid,trim,carbon},'valkyrie-head',78,22,clear,cover,(around,ratio)=>lamp(around,ratio,-.022),{round:true,frame:grate,bead:.0018})
    }
    trim(titanium,0.005,around=>lamp(0.061+0.417*around,0.812,0.004),22)
    for(const offset of [-0.397,0.397]){
      headlamp((around,ratio,lift=0)=>{
        const across=offset+0.286*ratio*Math.cos(around*2*Math.PI),depth=0.277*ratio*Math.sin(around*2*Math.PI)
        return lamp(Math.atan2(depth,across)/(Math.PI*2),Math.hypot(across,depth),0.004+lift)
      },white,false,low?0:.008)
    }
    trim(white,0.005,around=>lamp(0.559+0.313*around,0.73,0.006),21)
    const front=(along,ratio)=>{
      const point=sheet(side,nose,along)
      point[1]-=ratio*(0.035+0.157*along**14);point[2]+=ratio*0.087;return point
    }
    grid(paint,51,8,front).userData.frontPanel=true;trim(paint,0.009,along=>front(along,0),46)
    grid(inlet,42,7,(along,ratio)=>blend(front(along,1),[side*along*0.864,0.127,-1.914],ratio))
    trim(acid,0.004,along=>splitter(0.5+side*(0.363+0.137*along),0),24)
    line(acid,0.006,[side*0.195,0.139,-2.201],[side*0.674,0.125,-2.133])
    for(const amount of [0.154,0.711])line(carbon,0.019,[side*amount,0.107,-2.091],[side*amount,0.381,-2.028])
    const vent=(along,ratio)=>flank(side,-0.961+0.344*along+0.023*ratio,0.507+0.022*along+ratio*(0.047+0.027*along),0.008)
    grid(carbon,24,8,vent);border(black,0.009,vent)
    for(let slat=0;slat<3;slat++)grid(acid,5,6,(along,ratio)=>vent(0.146+0.243*slat+along*0.188-0.035*ratio,0.169+0.678*ratio))
    const camera=flank(side,-0.896,0.482,0.018)
    const glassCenter=[camera[0]+side*0.007,camera[1],camera[2]+0.078]
    oval(black,camera,[0.026,0.023,0.077]).name='camera-shell'
    mirrorMount(parent,side,flank(side,-0.896,0.482),camera,glassCenter,0.011,0.011,{electronic:true})
    if(!low){
      const ring=(around,extent,depth)=>{
        const east=extent*Math.cos(around*Math.PI*2)
        return [glassCenter[0]+side*east,glassCenter[1]+extent*Math.sin(around*Math.PI*2),glassCenter[2]+depth-0.214*east]
      }
      grid(grate,28,4,(around,ratio)=>ring(around,0.015+0.003*ratio,-0.016*ratio))
      grid(lens,28,7,(around,ratio)=>ring(around,0.015*ratio,0.004*(1-ratio**2)))
      trim(carbon,0.002,around=>ring(around,0.013,0),28)
      trim(silver,0.0007,along=>ring(0.173+0.186*along,0.007,0.003),8)
    }
    const fence=(along,ratio)=>[side*(0.812+0.067*ratio-0.044*wave(along)),0.077+0.425*ratio,frontGap+0.107+0.467*along-0.079*ratio]
    grid(carbon,25,19,fence);trim(carbon,0.008,along=>fence(along,0),22)
    const sill=(along,ratio)=>[side*mix(0.241,0.913+0.034*along,ratio),0.107+0.029*wave(3*along)*ratio**5+0.019*ratio**3,-0.172+1.175*along]
    grid(carbon,51,15,sill);trim(acid,0.006,along=>sill(along,1),49)
    grid(carbon,39,15,(along,ratio)=>blend(sill(along,0.612),flank(side,0.131+0.847*along,0.581),ratio))
    const aft=(along,ratio)=>sheet(side,0.812+1.144*along,0.306+0.148*ratio,0.006)
    grid(inlet,46,12,aft);border(carbon,0.009,aft)
    if(!low)for(let rib=0;rib<11;rib++)trim(grate,0.009,ratio=>aft(0.061+0.088*rib,ratio),12)
    const diffuser=(around,along)=>{
      const throat=1-along,reach=mix(at(venturi,around,1),0.167+0.351*around,throat**1.43)
      const rise=mix(0.103+0.065*wave(around),at(venturi,around,2),along**1.823)
      return [side*reach,rise,0.392+along*(1.843-0.126*around**3)]
    }
    grid(carbon,58,48,diffuser)
    trim(acid,0.005,around=>diffuser(around,1),59)
    grid(grate,51,12,(around,ratio)=>{
      const point=diffuser(around,1)
      point[0]+=side*(0.012-0.075*around)*ratio;point[1]-=(0.052+0.028*wave(around))*ratio;point[2]-=0.113*ratio;return point
    })
    const light=(along,ratio,push=0)=>[side*(.636+.239*along),.566+.138*ratio-.02*along**3,2.123-.085*along**3+push]
    grid(inlet,32,15,light);border(carbon,.013,light)
    const tray=(along,ratio)=>light(along*1.067-.033,ratio*1.12-.06,-.031)
    grid(carbon,42,18,tray).userData.rearPanel=true
    if(!low){
      const cover=(along,ratio)=>light(along,ratio,.019+.005*wave(along)*wave(ratio))
      lampHousing({grid,trim,carbon},'valkyrie-tail',42,21,garnet,cover,(along,ratio)=>light(along,ratio,-.037),{frame:grate,bead:.002})
    }
    trim(ruby,0.013,along=>light(along,0.954),24)
    for(let row=0;row<3;row++)for(let col=0;col<3;col++){
      const led=(along,offset=0,push=0)=>light(.054+col*.327+along*.213,.165+.216*row+offset,push)
      if(!low){
        const channel=(along,ratio,reach)=>led(along,(ratio-.5)*.144,.011-.014*reach)
        for(const edge of [0,1]){
          grid(carbon,11,3,(along,reach)=>channel(along,edge,reach))
          grid(grate,5,3,(ratio,reach)=>channel(edge,ratio,reach))
        }
      }
      trim(ruby,.009,along=>led(along,0,.002),9)
      trim(red,.005,along=>led(along,0,.012),9).name='valkyrie-led'
    }
    const rear=(along,ratio)=>{
      const point=blend(sheet(side,tail,along),[side*along*0.866,0.503+0.182*along**4,2.063-0.05*along],ratio)
      point[2]-=0.069*ease((0.257-along)/0.093)*ease(ratio/0.13)*ease((1-ratio)/0.242)
      return point
    }
    grid(carbon,46,11,rear)
    grid(carbon,42,7,(along,reach)=>blend(tray(along,1),rear(.685+.299*along,.297),reach))
    grid(carbon,42,7,(along,reach)=>blend(tray(along,0),rear(.704+.286*along,.842),reach))
    for(const edge of [0,1])grid(carbon,18,7,(ratio,reach)=>blend(tray(edge,ratio),rear(mix(.704+.286*edge,.685+.299*edge,ratio),mix(.842,.297,ratio)),reach))
    line(carbon,0.019,[side*0.644,0.61,2.063],wing(side>0?0.966:0.034,0.693))
    outlet([side*0.078,0.664,2.228],0.068,0.062,titanium)
    line(carbon,0.061,[side*0.092,0.639,2.156],[side*0.18,0.598,1.769])
    grid(carbon,32,17,(along,ratio)=>{
      const depth=1.541+0.613*along,level=sheet(side,depth,0.185*ratio)[1]
      return [side*0.198*ratio,level+0.123*ease(along)*Math.sqrt(1-ratio**4),depth]
    })
  }
}
