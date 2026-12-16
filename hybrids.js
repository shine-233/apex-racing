import {coachkit,steel,mix,hump,wave,ease,blend,at,liftingWing,marking,ovalMirror,honeycomb,roadWindow,roadHandle,lampGlass,lampHousing,roadDuct,tailVane,smokedPane,lightPipe,panelOutlets} from './coachkit.js'

const ferrariBody=[
  [-2.342,0.849,0.383,0.501,0.061],[-2.22,0.894,0.465,0.562,0.065],[-1.966,0.946,0.541,0.702,0.072],
  [-1.629,0.985,0.605,0.818,0.075],[-1.327,0.993,0.669,0.846,0.078],[-1.012,0.976,0.713,0.806,0.078],
  [-0.729,0.933,0.723,0.764,0.076],[-0.256,0.881,0.727,0.738,0.071],[0.188,0.873,0.739,0.741,0.082],
  [0.582,0.919,0.754,0.779,0.085],[0.928,0.972,0.776,0.853,0.072],[1.326,0.996,0.802,0.897,0.084],
  [1.664,0.986,0.811,0.916,0.079],[2.033,0.961,0.826,0.869,0.084],[2.322,0.904,0.806,0.813,0.067]
]
const porscheBody=[
  [-2.313,0.841,0.427,0.476,0.052],[-2.183,0.889,0.486,0.561,0.064],[-1.952,0.934,0.583,0.709,0.074],
  [-1.678,0.957,0.654,0.823,0.076],[-1.365,0.969,0.69,0.85,0.079],[-1.032,0.952,0.719,0.822,0.075],
  [-0.71,0.913,0.731,0.766,0.076],[-0.247,0.884,0.742,0.756,0.075],[0.202,0.881,0.756,0.773,0.076],
  [0.573,0.92,0.783,0.819,0.079],[0.929,0.961,0.815,0.896,0.081],[1.364,0.97,0.841,0.916,0.085],
  [1.793,0.954,0.844,0.896,0.082],[2.047,0.934,0.828,0.862,0.072],[2.305,0.899,0.812,0.812,0.064]
]
const ferrariRoof=[
  [-1.254,0.652,0.661],[-1.041,0.76,0.636],[-0.681,0.944,0.587],[-0.438,1.051,0.552],[-0.213,1.102,0.533],
  [0.062,1.116,0.53],[0.324,1.096,0.537],[0.591,1.041,0.54],[1.042,0.954,0.526],[1.436,0.876,0.497],[1.832,0.792,0.466]
]
const porscheRoof=[
  [-1.186,0.693,0.676],[-0.939,0.842,0.642],[-0.582,1.023,0.609],[-0.362,1.113,0.581],[-0.172,1.153,0.559],
  [0.073,1.16635,0.555],[0.332,1.143,0.563],[0.544,1.118,0.568],[0.68,1.018,0.573],[0.768,0.841,0.596],[0.809,0.792,0.618]
]
function spyderBumper(point,depth,ratio){
  if(depth<1.778)return point
  const taper=ease((depth-1.778)/0.527)*ease((0.533-point[1])/0.407)
  point[0]*=1-0.067*taper**2
  point[1]+=0.029*taper**2*ratio**4
  point[2]-=0.092*taper**2
  return point
}

function spyderOutlets(paint,low){
  return (panel,profile,kit)=>{
    const {face,grid,trim,grate,inlet}=kit
    const screen=low?inlet:honeycomb(103)
    screen.userData.panelFollower=true
    const holes=[-1,1].map(side=>{
      const shape=(along,up)=>{
        const span=2*along-1
        const width=.157-.062*(1-up)**3-.012*up**8
        const bottom=.38+.049*span**2
        return face(1,side*.778+width*span,mix(bottom,.561+.012*side*span,up),.006)
      }
      const surround=(along,reach)=>{
        const point=shape(.024+.952*along,1)
        point[1]-=.029*reach
        point[2]+=.004+.008*wave(reach)
        return point
      }
      grid(grate,30,6,surround).name='spyder-outlet-frame'
      trim(grate,.002,along=>surround(along,1),30)
      return {shape,axis:2,depth:.063,bounds:side>0?[.776,.993,.306,.736]:[.007,.224,.306,.736]}
    })
    panelOutlets(kit,panel,profile,holes,paint,screen,low)
  }
}
export function hybrid(config){
  const {car,paint,black,glass,silver,red,white,low}=config,spider=car.id===29
  const stations=spider?porscheRoof:ferrariRoof
  const cowl=spider?-0.837:-0.884,rearWall=spider?0.482:0.549
  const reach=depth=>0.888-0.217*ease((depth-0.495)/0.876)
  const windowUV=(along,ratio)=>{
    const start=-0.244-(spider?0.757:0.825)*ratio+0.036*ratio**10,end=spider?0.347+0.129*ratio:0.327+0.426*ratio-0.099*ratio**7
    return [mix(start,end,along),mix(0.063,0.927-0.134*along**6,ratio)]
  }
  const kit=coachkit(config,{body:spider?porscheBody:ferrariBody,front:spider?0.304:0.278,back:0.172,floor:0.113,
    opening:depth=>{
      if(low)return 0
      const engine=spider?0:0.498*ease((1.689-depth)/0.088)
      return mix(reach(depth),engine,ease((depth-rearWall)/0.082))*ease((depth-cowl+0.064)/0.064)
    },
    glazing:{windowUV,columns:57,rows:24,road:true,tinted:true,engineCover:!spider,sensors:false,color:spider?0x1b3343:0x182c3c,opacity:spider?0.372:0.414,metalness:0.354,roughness:0.094},
    crease:(depth,ratio)=>{
      const rear=-0.019*hump((ratio-0.509)*10)*hump((depth-1.159)/0.784)
      if(spider)return 0.016*hump((ratio-0.322-0.187*(depth+2.133))*25)*hump((depth+1.578)/0.668)+rear
      const valley=0.064+0.275*(depth+2.342)
      const channel=0.016*hump((ratio-valley)*19)-0.039*ease((valley-ratio)*12)
      return channel*hump((depth+1.775)/0.608)+rear-0.036*hump((ratio-0.632)*13)*hump((depth-1.651)/0.414)
    },
    scallop:(depth,level)=>spider?-0.066*hump((level-0.351-depth*0.062)*8.5)*hump((depth+0.164)*1.633)+0.032*hump((level-0.638)*13)*hump(depth*1.8):hump(depth/0.934)*(-0.062*hump((level-0.415-0.189*depth)*7.81)+0.028*hump((level-0.265-0.116*depth)*17)),
    fascia(end,level,ratio){
      if(end<0&&spider)return 0.013*hump((level-0.397)*19)-0.076*hump((level-0.283)*9)*hump((ratio-0.702)*5.3)-0.047*hump((level-0.162)*17)
      if(end<0)return 0.028*hump(ratio*7)-0.061*hump((level-0.246)*10)*hump((ratio-0.484)*2.99)
      if(!spider)return -0.089*hump((level-0.583)*11)-0.084*ease((0.396-level)/0.182)+0.014*hump((level-0.413)*16)
      const valley=0.069*hump((level-0.488)*8)*hump((ratio-0.803)*6.6)
      const plate=0.048*hump((level-0.448)*9)*ease((0.513-ratio)/0.164)
      return -valley-plate-0.057*hump((level-0.731)*14)+0.023*hump((level-0.616)*23)
    },
    bumperShape:spider?spyderBumper:undefined,
    rearOutlets:spider?spyderOutlets(paint,low):undefined
  })
  const {carbon,inlet,lens,grate,grid,trim,oval,border,cap,wall,face,cabin,tail}=kit
  const pane=low?null:lampGlass(0xd8efff,.127)
  const alloy=steel(0x9e9692,0.78,0.247),ruby=steel(0x770b18,0.441,0.134),lemon=steel(0xc6df29,0.442,0.244)
  const collars=spider&&!low?[0xac8d5a,0x724e52,0x4b405e,0x404963,0x353e48].map(tint=>steel(tint,0.787,0.316)):null
  const bands=spider?[[-1.186,-1.079,black],[-1.079,-0.298,glass],[-0.298,-0.251,black],[-0.251,0.392,carbon],[0.392,0.591,paint],[0.591,0.777,glass],[0.777,0.809,carbon]]:[[-1.254,-1.126,black],[-1.126,-0.316,glass],[-0.316,0.58,carbon],[0.58,1.749,glass],[1.749,1.832,black]]
  const {roof,pillar,doorJoints}=cabin(stations,bands,depth=>0.185*hump((depth+1.117)*2.378)-(spider?0.031:0.084)*hump((depth-1.197)*2.961),reach,0.053)
  roadWindow(config,windowUV,57,24).frame(kit,pillar)
  if(spider){
    const lower=(along,ratio,push=0)=>face(-1,(2*along-1)*(0.493-0.101*ratio-0.044*ratio**7),0.116+0.102*ratio,0.018+push)
    grid(inlet,47,9,lower);border(carbon,0.009,lower)
    trim(grate,0.007,along=>lower(along,0.538,0.021),36)
    trim(carbon,0.011,along=>lower(along,1,0.029),39)
    const frontPlate=(along,ratio,lift=0)=>face(-1,(along-0.5)*0.648,0.251+0.118*ratio,0.019+lift)
    grid(black,26,9,frontPlate);border(grate,0.005,frontPlate)
    if(!low)marking(grid,silver,'918 SPYDER',(along,ratio)=>frontPlate(0.858-0.716*along,0.704-0.411*ratio,0.004))
    const gold=steel(0xddae63,0.772,0.234)
    const crest=(along,ratio,lift=0)=>cap(along<0.5?1:-1,-2.168+0.071*ratio,(0.041+0.018*ratio)*Math.abs(along-0.5)*2*ratio**0.29,0.003+lift)
    grid(gold,25,12,crest)
    if(!low){
      for(const band of [0.299,0.562])grid(ruby,19,3,(along,ratio)=>crest(0.092+0.816*along,band+0.103*ratio,0.002))
      grid(carbon,9,5,(along,ratio)=>crest(0.416+0.168*along,0.065+0.789*ratio,0.003))
    }
  }else{
    const bonnet=(along,ratio,lift=0)=>{
      const depth=-2.037+0.588*ratio
      return cap(along<0.5?-1:1,depth,Math.abs(2*along-1)*(0.121+0.156*ratio),0.004+lift)
    }
    grid(inlet,41,14,bonnet)
    const vane=(along,ratio)=>bonnet(along,0.126+0.874*ratio,0.033*(1-ratio)**2+0.004)
    grid(paint,38,27,vane)
    grid(inlet,37,6,(along,ratio)=>bonnet(along,0.126,0.037*ratio))
    for(const edge of [0,1])grid(paint,39,9,(along,ratio)=>blend(vane(edge,along),bonnet(edge,0.126+0.874*along,-0.006),ratio))
    const badge=(along,ratio)=>cap(along<0.5?1:-1,-2.268+0.061*ratio,Math.abs(2*along-1)*0.024,0.009)
    grid(lemon,9,9,badge);border(grate,0.0018,badge,8,8)
    const scoop=(along,ratio)=>roof(along<0.5?-1:1,0.423+0.404*ratio,Math.abs(2*along-1)*(0.223+0.069*ratio),0.005+0.023*(1-ratio)*wave(along))
    grid(carbon,32,12,scoop);trim(black,0.01,along=>scoop(along,0),26)
  }
  if(spider)spyderTail(config,kit,ruby)
  else ferrariTail(config,kit,ruby,alloy)
  const lip=(along,ratio)=>{
    const across=2*along-1
    if(spider)return cap(across<0?-1:1,mix(tail-0.318+0.063*across**8,tail-0.012,ratio),Math.abs(across)*0.917,0.009+0.012*ratio+0.008*wave(ratio))
    return cap(across<0?-1:1,mix(tail-0.198,tail-0.007,ratio),Math.abs(across)*0.722,0.007+ratio*0.015)
  }
  liftingWing(config,kit,lip,{rise:spider?0.185:0.082,angle:spider?0.173:0.272,start:spider?79:97,spacing:spider?0.196:0.298,edge:paint,light:[0.006,0.406]})
  const deckMesh=spider?honeycomb(107,'xz'):null
  const radiator=low?inlet:honeycomb(spider?71:59)
  for(const side of [-1,1]){
    const sideglass=(along,ratio)=>pillar(side,...windowUV(along,ratio),low?0.011:0)
    smokedPane(grid(glass,57,24,sideglass),low,true);border(black,0.01,sideglass,48,22)
    trim(spider?paint:carbon,0.019,along=>roof(side,mix(-1.091,spider?0.521:0.599,along),0.992,0.002),47)
    trim(black,0.005,along=>roof(side,mix(-1.069,-0.311,along),0.942,0.004),36)
    if(!low&&spider){
      for(const depth of [-0.251,0.392])trim(black,0.003,across=>roof(side,depth,across,0.002),28)
      const joint=(along,ratio)=>{
        const depth=mix(-.251,.392,along)
        const rise=.00022+.00021*wave(ratio)**2-.0014*ratio**9
        return roof(side,depth,.0046*ratio/at(porscheRoof,depth,2),rise)
      }
      grid(black,60,8,joint).name='spyder-roof-seal'
    }
    if(!low&&!spider){
      trim(black,0.003,along=>roof(side,-0.316+0.767*along,0.469+0.042*wave(along),0.002),28)
      trim(black,0.003,across=>roof(side,0.451-0.124*ease(across),0.469+0.531*across,0.002),18)
    }
    if(!spider)trim(black,0.0023,along=>cap(side,mix(-2.17,-1.09,along),0.308+0.305*along+0.044*wave(along),0.003),42)
    const arm=(along,ratio)=>{
      const base=sideglass(0.154,0.963)
      return [mix(base[0],side*1.022,along),mix(base[1],0.879,along)-0.061*wave(along)+0.024*ratio,mix(base[2],-0.627,along)+0.045*ratio]
    }
    grid(carbon,17,5,arm);border(carbon,0.01,arm,17,5)
    ovalMirror(kit,config,side,paint,arm(0,0.5),[side*1.024,0.887,-0.613],[side*1.024,0.884,-0.532],[0.114,0.049,0.073],[0.103,0.04],{elbow:arm(0.5,0.5),support:arm(1,0.5),sweep:spider?0.214:0.263})
    if(spider){
      const intake=(along,ratio,push=0)=>{
        const start=0.49-0.082*ratio+0.041*(1-ratio)**6
        const end=0.816+0.101*ratio-0.059*(1-ratio)**6-0.029*ratio**8
        return face(-1,side*mix(start,end,along),0.161+0.009*along+ratio*(0.216+0.023*along),0.013+push)
      }
      roadDuct(kit,radiator,intake,41,18,.019,.043,.051,carbon,grate)
      for(let vent=1;vent<=4;vent++){
        const blade=(along,ratio)=>intake(along,0.186*vent+ratio*0.037,0.005+ratio*0.027)
        grid(carbon,32,4,blade);trim(grate,0.0028,along=>blade(along,1),31)
      }
      if(!low)for(const station of [0.283,0.746])trim(grate,0.004,ratio=>intake(station,ratio,0.009),16)
      const sillHeight=(along,ratio)=>0.185+0.026*along+0.142*wave(along)**0.656*ratio
      const recess=(along,ratio,push=0)=>{
        const depth=-0.839+1.249*along+0.092*ratio*along
        return wall(side,depth,sillHeight(along,ratio),0.006+push)
      }
      grid(carbon,52,14,recess)
      grid(paint,52,14,(along,ratio)=>recess(along,0.891+0.671*ratio,0.003+0.012*wave(ratio)))
      trim(grate,0.004,along=>recess(along,0.889,0.007),41)
      const cut=(along,ratio,push=0)=>wall(side,0.156+0.243*ratio+0.062*wave(ratio)+along*(0.054+0.045*wave(ratio)),0.194+0.517*ratio,0.013+push)
      const sill=depth=>sillHeight((depth+0.839)/(1.249+0.092*1.562),1.562)+0.01
      doorJoints(side,sill,[[-0.76,-0.682,-0.965,0.007],[0.293,0.399,0.476,0.021]])
      roadHandle(config,kit,wall,side,0.195,0.615,0.138,paint,'flush')
      grid(carbon,8,12,(along,ratio)=>cut(along,0.723+0.171*ratio,0.009))
      trim(grate,0.005,ratio=>cut(1,0.723+ratio*0.171,0.012),11)
      const head=(around,ratio,raise=0)=>{
        const angle=2*Math.PI*around,outer=Math.cos(angle)*ratio,up=Math.sin(angle)*ratio
        return cap(side,-2.047+0.221*up+0.029*outer,0.743+0.157*outer+0.028*up,0.006+raise+0.012*(1-ratio**2))
      }
      grid(lens,56,16,head)
      if(!low){
        const cover=(around,ratio)=>head(around,ratio,.005+.031*ease((1-ratio)/.152))
        lampHousing(kit,'spyder-head',92,24,pane,cover,(around,ratio)=>head(around,ratio,-.022),{frame:grate,bead:.002,round:true})
      }
      trim(black,0.007,around=>head(around,1,0.002),58)
      const inner=(around,ratio,lift=0)=>{
        const angle=around*2*Math.PI,east=0.794*Math.cos(angle)*ratio,south=0.271+0.627*Math.sin(angle)*ratio
        return head(Math.atan2(south,east)/(Math.PI*2),Math.hypot(east,south),0.005+lift)
      }
      grid(carbon,44,11,inner)
      trim(silver,0.006,around=>inner(around,1,0.003),44)
      if(!low)for(let step=0;step<8;step++)trim(silver,0.0014,along=>inner(0.57+0.356*along,0.738+step*0.028,0.003),29)
      for(let unit=0;unit<4;unit++){
        const angle=(0.125+unit/4)*Math.PI*2
        kit.headlamp((around,ratio,lift=0)=>{
          const east=0.455*Math.cos(angle)+0.221*ratio*Math.cos(around*Math.PI*2)
          const depth=0.337+0.391*Math.sin(angle)+0.186*ratio*Math.sin(around*Math.PI*2)
          return head(Math.atan2(depth,east)/(2*Math.PI),Math.hypot(east,depth),0.011+lift)
        },white,false,low?0:.014)
      }
      grid(lens,18,6,(along,ratio)=>head(0.691+along*0.119,0.462+ratio*0.398,0.005))
      trim(grate,0.005,along=>head(0.705+along*0.09,0.518,0.011),15)
      trim(black,0.0021,along=>cap(side,mix(-2.049,-1.094,along),0.432+0.135*along,0.003),35)
      trim(black,0.0023,along=>cap(side,-2.049+0.025*along,0.432+0.568*along,0.003),36)
      const signal=(along,ratio,lift=0)=>wall(side,-1.921+0.207*along,0.544+0.031*ratio+0.022*(1-along)**5,0.005+lift)
      grid(lens,19,6,signal);border(carbon,0.003,signal,16,6)
      trim(silver,0.004,along=>signal(0.202+0.702*along,0.627,0.004),19)
      const vent=(along,ratio)=>wall(side,-1.132+0.321*along+0.069*(1-ratio),0.651+0.071*ratio+0.022*(1-along)**4,0.004+0.011*wave(ratio))
      grid(lens,11,12,(along,ratio)=>vent(along*0.163,ratio))
      trim(black,0.004,along=>vent(along,1),26)
      grid(paint,26,12,(along,ratio)=>vent(0.163+0.837*along,ratio))
      const filler=(around,ratio,lift=0)=>pillar(side,0.591+0.073*ratio*Math.cos(around*2*Math.PI),0.398+0.183*ratio*Math.sin(around*2*Math.PI),0.006+lift)
      grid(carbon,42,9,filler)
      trim(silver,0.007,around=>filler(around,0.876,0.005),39)
      trim(silver,0.009,along=>filler(along<0.5?0.5:0,Math.abs(2*along-1)*0.846,0.008),16)
      const nacelle=(along,ratio,lift=0)=>{
        const depth=mix(0.543,1.886,along),height=mix(1.097,0.858,ease(along*1.035))
        const point=cap(side,depth,0.174+ratio*(0.539-0.087*along),0.002)
        point[1]=mix(point[1],Math.max(height,point[1]+.008),wave(ratio)**0.576)+lift;return point
      }
      const portUV=(around,ratio)=>[0.398+0.093*ratio*Math.sin(2*Math.PI*around),0.487+0.239*ratio*Math.cos(2*Math.PI*around)]
      if(low)grid(carbon,52,31,nacelle)
      else{
        for(const edge of [0,1]){
          grid(deckMesh,22,25,(along,ratio)=>nacelle(mix(edge,0.305+0.186*edge,along),ratio))
          grid(deckMesh,34,12,(along,ratio)=>{
            const angle=Math.PI*along
            return nacelle(0.398-0.093*Math.cos(angle),mix(edge,0.487+(2*edge-1)*0.239*Math.sin(angle),ratio))
          })
        }
      }
      grid(paint,31,8,(along,ratio)=>{
        const start=nacelle(0,along),end=roof(side,0.466,0.274+0.692*along)
        return start.map((value,index)=>mix(value,end[index],ratio))
      })
      const center=nacelle(0.398,0.487,0.032)
      const port=(around,ratio,lift=0)=>{
        const angle=around*2*Math.PI,south=Math.sin(angle)*ratio
        return [center[0]+side*0.107*ratio*Math.cos(angle),center[1]+lift-0.036*south+0.017*(1-ratio),center[2]+0.105*south]
      }
      grid(carbon,62,6,(around,ratio)=>blend(port(around,1),nacelle(...portUV(around,1.016)),ratio))
      if(low)grid(inlet,44,9,port)
      else{
        grid(carbon,68,4,(around,ratio)=>port(around,0.751+0.249*ratio,0.002+0.006*wave(ratio)))
        collars.forEach((metal,index)=>grid(metal,68,3,(around,ratio)=>{
          const amount=(ratio+index)/collars.length
          return port(around,0.733-amount*0.071,0.004-0.082*amount)
        }))
        grid(inlet,68,5,(around,ratio)=>port(around,0.667*ratio,-0.077))
        trim(alloy,0.004,around=>port(around,0.708,-0.016),55)
        for(let vent=0;vent<24;vent++){
          const slot=(along,ratio)=>port((vent+0.152+0.632*along)/24,0.874+0.075*ratio,0.01)
          grid(inlet,4,2,slot);trim(alloy,0.0011,along=>slot(along,1),5)
        }
        for(let screw=0;screw<8;screw++)oval(silver,port(screw/8,0.86,0.007),[0.004,0.004,0.004])
      }
      trim(alloy,0.014,around=>port(around,1,0.006),43);trim(grate,0.01,around=>port(around,0.744,0.005),37)
      const manifold=(along,ratio)=>{
        const span=0.239-0.071*(2*along-1)**10
        return nacelle(0.483+0.409*along,0.487+span*(2*ratio-1),0.011+0.031*wave(ratio)*(1-0.887*along**5))
      }
      const shield=grid(grate,36,16,manifold)
      if(!low){
        const shape=(along,up)=>manifold(.137+.748*along,.186+.628*up-.047*(2*up-1)**5*(2*along-1)**6)
        panelOutlets(kit,shield,manifold,[{shape,axis:1,depth:.015,bounds:[.077,.949,.116,.884]}],grate,deckMesh,false)
      }
      border(carbon,0.009,manifold,29,13)
      const plenum=(along,ratio,lift=0)=>cap(side,1.075+0.705*along,0.192*ratio,0.041+0.082*wave(along)**0.691*(1-0.37*ratio**2)+lift)
      if(low)grid(silver,39,16,plenum)
      else{
        const slotted=grid(silver,56,36,plenum)
        slotted.name='spyder-plenum'
        const holes=[.191,.504,.817].map(rib=>({
          axis:1,depth:.026,bounds:[.112,.892,rib-.136,rib+.136],
          shape:(along,up)=>{
            const across=up*2-1,round=across**6*(2*along-1)**7
            return plenum(.152+.696*along-.022*round,rib+across*(.09-.014*(2*along-1)**8),.002)
          }
        }))
        panelOutlets(kit,slotted,plenum,holes,silver,deckMesh,false)
      }
      for(const edge of [0,1])grid(carbon,16,3,(along,ratio)=>plenum(edge,along,-0.044*ratio))
      grid(grate,36,8,(along,ratio)=>plenum(along,1,-0.117*ratio))
      if(low)for(const rib of [0.191,0.504,0.817]){
        const opening=(along,ratio,lift=0)=>plenum(0.163+0.681*along,rib+0.103*(2*ratio-1)*wave(along)**0.233,0.004+lift)
        grid(inlet,32,4,opening)
        trim(alloy,0.004,along=>opening(along,0,0.002),27)
      }
      trim(carbon,0.006,along=>plenum(along,0.003),31)
      trim(carbon,0.011,along=>nacelle(along,1),39)
      trim(carbon,0.007,ratio=>nacelle(1,ratio),29)
      if(!low)for(let rivet=1;rivet<6;rivet++)oval(alloy,nacelle(rivet/6,0.952,0.005),[0.008,0.004,0.008])
      trim(lemon,0.004,along=>wall(side,mix(-0.789,0.842,along),0.14,0.058),36)
    }else{
      const lower=along=>0.216+0.199*along**1.61-0.033*wave(along)
      const scoop=(along,ratio,push=0)=>{
        const depth=mix(-0.803,0.799,along)
        const base=lower(along)
        const top=0.675+0.037*wave(along)-0.26*along**5
        const bulge=0.051*wave(along)**0.742*wave(ratio)**0.763
        return wall(side,depth,mix(base,top,ratio),0.003+bulge+push)
      }
      grid(paint,73,36,scoop)
      const air=(along,ratio)=>scoop(0.735+0.265*along-0.023*wave(ratio)*(1-along),ratio*(0.683+0.306*along),0.005)
      grid(inlet,27,13,air)
      trim(black,0.0026,along=>air(along,1),23)
      trim(black,0.0026,along=>air(0,along),13)
      const sill=depth=>lower((depth+0.803)/1.602)-0.007
      const edge=(start,end)=>{
        const bottom=mix(-0.803,0.799,start),top=mix(-0.803,0.799,end)
        const profile=along=>{
          if(along<0.024)return blend(wall(side,bottom,sill(bottom)),scoop(start,0,0.004),along/0.024)
          if(along<0.948){
            const progress=(along-0.024)/0.924
            return scoop(mix(start,end,progress),progress,0.004)
          }
          return blend(scoop(end,1,0.004),wall(side,top,kit.deck(top,1)),(along-0.948)/0.052)
        }
        return [bottom,top,end<0.5?-1.033:0.654,0,profile]
      }
      doorJoints(side,sill,[edge(0.01,0.074),edge(0.664,0.704)])
      const release=(along,ratio,lift=0)=>scoop(0.611+0.061*along,0.822+0.069*ratio+0.013*wave(along),0.004+lift)
      grid(inlet,22,6,release).name='door-handle'
      border(carbon,0.0023,release,18,6)
      grid(paint,18,5,(along,ratio)=>release(0.072+0.856*along,0.479+0.451*ratio,0.004+0.005*wave(along)))
      trim(black,0.0028,along=>wall(side,0.261,mix(0.192,sill(0.261),along),0.005),18)
      trim(paint,0.006,along=>scoop(0.669+0.331*along,0,0.008),26)
      const shield=(along,ratio)=>wall(side,-0.893+0.072*(along-0.5)*ratio**0.365,0.593+0.086*ratio+0.011*wave(along)*ratio,0.006)
      grid(lemon,16,15,shield);border(carbon,0.0016,shield,16,15)
      const intake=(along,ratio,push=0)=>{
        const across=mix(0.025+0.037*ratio**7,0.871-0.107*ratio-0.046*ratio**7,along)
        return face(-1,side*across,0.13+0.009*along+ratio*(0.196+0.054*along-0.016*along**9),0.011+push)
      }
      roadDuct(kit,radiator,intake,47,17,.015,.027,.043,carbon,grate)
      grid(carbon,13,23,(along,ratio)=>intake(0.641+along*(0.203-0.084*ratio),ratio,0.007+0.046*wave(along)))
      trim(paint,0.01,ratio=>intake(0,ratio,0.009),23)
      trim(paint,0.012,along=>intake(along,0,0.027),34)
      const head=(along,ratio,lift=0)=>cap(side,-2.206+0.767*along+0.077*ratio*along**2,0.596+0.226*ease(along*2.061)+ratio*(0.073+0.129*hump((along-0.149)*4.827)),0.006+lift)
      grid(lens,42,13,head);border(black,0.006,head,39,11)
      if(!low){
        const cover=(along,ratio)=>head(along,ratio,.003+.03*ease(along/.068)+.006*wave(along)*wave(ratio))
        lampHousing(kit,'hyper-head',78,27,pane,cover,(along,ratio)=>head(along,ratio,-.019),{frame:grate,bead:.002})
      }
      trim(silver,0.009,along=>head(0.267+along*0.718,0.753,0.009),36)
      for(let diode=0;diode<11;diode++)trim(white,0.006,ratio=>head(0.291+diode*0.066+0.032*ratio,0.739,0.018),6)
      const projector=(around,ratio,push=0)=>{
        const depth=0.144+Math.sin(2*Math.PI*around)*ratio*0.089
        return head(depth,0.468+Math.cos(2*Math.PI*around)*ratio*0.342+0.677*(0.144-depth),0.012+push)
      }
      kit.headlamp(projector,white,false,low?0:.015)
      const gill=(along,ratio,lift=0)=>cap(side,1.193+0.753*along,0.584+0.063*along+(0.269-0.116*along)*ratio,0.006+lift)
      grid(paint,41,17,(along,ratio)=>gill(along,ratio,0.031*wave(ratio)*wave(along)))
      const hood=(along,ratio)=>gill(0.307*along,ratio,-0.002+0.078*along*wave(ratio)**0.733)
      grid(paint,39,21,hood)
      grid(inlet,32,12,(along,ratio)=>blend(hood(1,along),gill(0.474,along,0.033*wave(along)),ratio))
      trim(paint,0.006,ratio=>hood(1,ratio),28)
      const bay=(along,ratio,rise=0)=>roof(side,0.686+0.971*along,0.061+ratio*0.786,(low?0.006:-0.069)+rise)
      grid(inlet,36,16,bay);border(carbon,0.016,bay,36,13)
      if(!low){
        for(const edge of [0,1]){
          grid(carbon,36,3,(along,ratio)=>blend(bay(along,edge),roof(side,0.686+0.971*along,0.061+edge*0.786,-0.001),ratio))
          grid(carbon,16,3,(along,ratio)=>blend(bay(edge,along),roof(side,0.686+0.971*edge,0.061+along*0.786,-0.001),ratio))
        }
        grid(carbon,43,4,(along,ratio)=>roof(side,0.586+1.142*along,0.063*ratio,-0.006))
        grid(carbon,38,6,(along,ratio)=>roof(side,0.613+1.12*along,0.847+0.153*ratio,-0.006))
        const plenum=(along,ratio,rise=0)=>bay(0.113+0.718*along,0.388+(ratio-0.5)*(0.239+0.121*wave(along)),0.049+0.007*wave(ratio)+rise)
        grid(ruby,39,12,plenum)
        for(const edge of [0,1]){
          grid(ruby,35,4,(along,ratio)=>plenum(along,edge,-0.046*ratio))
          grid(ruby,14,4,(along,ratio)=>plenum(edge,along,-0.046*ratio))
          trim(silver,0.003,along=>plenum(0.066+0.868*along,0.119+0.762*edge),34)
          trim(carbon,0.008,along=>bay(0.063+0.857*along,0.052+0.907*edge,0.013),29)
        }
        marking(grid,silver,'FERRARI',(along,ratio)=>plenum(0.5+side*(along-0.5)*0.596,0.701-0.402*ratio,0.002),0.842)
        kit.path(grate,0.031,[bay(0.839,0.366,0.029),bay(0.91,0.406,0.032),bay(0.899,0.714,0.024),bay(0.821,0.863,0.021)],23)
        for(let screw=0;screw<6;screw++){
          const station=0.194+screw*0.109
          oval(carbon,bay(station,0.699,0.034),[0.013,0.008,0.013])
          oval(silver,bay(station,0.699,0.041),[0.005,0.003,0.005])
          trim(grate,0.004,along=>bay(station+0.014*wave(along),0.709+0.248*along,0.037-0.02*along),12)
        }
      }
      for(let cylinder=0;cylinder<6;cylinder++)trim(alloy,0.026,ratio=>bay(0.194+0.109*cylinder,0.098+0.831*ratio,0.011*wave(ratio)),16)
      if(low)trim(ruby,0.047,along=>bay(0.148+0.658*along,0.398),27)
      grid(carbon,41,9,(along,ratio)=>roof(side,0.659+1.009*along,1-(0.153+0.324*along)*ratio,0.004))
      trim(grate,0.003,along=>roof(side,0.659+1.009*along,0.846-0.323*along,0.006),39)
    }
  }
  const plate=(along,ratio)=>face(1,(along-0.5)*0.521,(spider?0.391:0.351)+ratio*0.12,spider?0.032:0.121)
  kit.showPlate(plate,grate,0.007)
  if(!low)hybridCabin(kit,{spider,cowl,rearWall,roof,pillar,black,silver,white,lemon})
}

function ferrariTail({low,paint,red,silver,black},{face,wall,grid,trim,oval,carbon,inlet,lens,grate,border,outlet},ruby,alloy){
  const garnet=low?null:lampGlass(0xdc1931,.149)
  const mesh=honeycomb(63),titanium=steel(0x726759,0.739,0.244)
  const backbone=(along,ratio,push=0)=>face(1,(along*2-1)*(0.059+0.047*ratio**2),0.141+0.588*ratio,0.099+push+0.016*wave(along))
  grid(paint,24,42,backbone)
  const rainLamp=(along,ratio,push=0)=>face(1,(along-0.5)*0.107,0.117+0.162*ratio,0.128+push)
  grid(inlet,14,12,rainLamp);border(carbon,0.008,rainLamp)
  for(let row=0;row<5;row++)for(let col=0;col<3;col++)oval(red,rainLamp(0.215+0.284*col,0.127+0.187*row,0.005),[0.009,0.009,0.006])
  for(const side of [-1,1]){
    const grille=(along,ratio)=>face(1,side*along*(0.841-0.102*ratio),mix(0.434+0.013*along,0.649+0.041*along**3,ratio),0.009)
    grid(low?inlet:mesh,46,13,grille);border(carbon,0.007,grille,41,12)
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
    grid(black,64,9,(around,ratio)=>ring(around,1.116*ratio));trim(carbon,0.009,around=>ring(around,1.102),53)
    grid(ruby,72,12,(around,ratio)=>ring(around,ratio,0.008+0.017*wave(ratio)))
    if(!low){
      const cover=(around,ratio)=>ring(around,ratio*1.024,.032+.018*(1-ratio**2))
      const seat=(around,ratio)=>face(1,side*(.803+.099*ratio*Math.cos(2*Math.PI*around)),.677+.094*ratio*Math.sin(2*Math.PI*around),-.013)
      lampHousing({grid,trim,carbon},'laferrari-tail',86,24,garnet,cover,seat,{frame:grate,bead:.002,round:true})
    }
    if(low)trim(red,.012,around=>ring(around,.849,.023),57)
    else lightPipe(grid,red,96,(around,radial,reach)=>ring(around,.849+.114*radial,.024+.008*reach),{loop:true})
    trim(alloy,0.006,around=>ring(around,0.531,0.027),49)
    grid(lens,54,9,(around,ratio)=>ring(around,0.498*ratio,0.028+0.009*(1-ratio**2)))
    trim(silver,0.0024,around=>ring(around,0.397,0.036),39)
    if(!low)for(let prism=0;prism<24;prism++){
      grid(ruby,4,5,(along,ratio)=>ring((prism+0.172+0.694*along)/24,0.614+0.318*ratio,0.021+0.007*wave(along)))
    }
    for(const across of [0.701,0.838]){
      const mouth=face(1,side*across,0.232+0.089*(across-0.701),0.091)
      outlet(mouth,.052,.052,silver,[titanium,alloy,silver],across>.8?.217:.184)
      if(!low)for(let hole=0;hole<18;hole++)grid(black,8,2,(around,ratio)=>{
        const angle=hole*Math.PI/9+0.059*ratio*Math.cos(2*Math.PI*around)
        const radius=0.049+0.0018*ratio*Math.sin(2*Math.PI*around)
        return [mouth[0]+radius*Math.cos(angle),mouth[1]+radius*Math.sin(angle),mouth[2]+0.005]
      })
    }
    trim(black,0.003,along=>wall(side,1.786+0.536*along,0.641+0.082*along,0.004),26)
  }
}

function spyderTail({low,red,silver,black,paint},{face,wall,grid,trim,oval,carbon,inlet,lens,grate,border},ruby){
  const garnet=low?null:lampGlass(0xb41324,.161)
  const smoke=steel(0x470611,0.344,0.207)
  const deck=(along,ratio)=>face(1,(along-0.5)*1.94,0.642+0.147*ratio+0.007*wave(along),0.006)
  grid(carbon,65,15,deck)
  const skirt=(along,ratio,push=0)=>{
    const across=along*2-1
    const upper=0.306+0.044*across**6+0.253*across**16
    return face(1,across,mix(0.103,upper,ratio),0.008+push)
  }
  grid(carbon,94,21,skirt)
  trim(grate,0.006,along=>skirt(along,1),64)
  const outlet=(along,ratio,push=0)=>{
    const across=along*2-1
    return face(1,across*(0.679-0.036*ratio-0.054*ratio**9),0.096+0.175*ratio-0.009*across**4,0.017+push)
  }
  grid(inlet,55,16,outlet).name='tail-vane-bed'
  trim(grate,0.008,along=>outlet(along,1,0.043),45)
  trim(carbon,0.012,along=>outlet(along,0.43,0.026),45)
  const light=(along,ratio,push=0)=>face(1,(along-0.5)*(0.297+0.048*ratio),0.212+ratio*0.043+0.009*(2*along-1)**6,0.057+push)
  grid(lens,26,7,light);border(carbon,0.006,light)
  trim(silver,0.007,along=>light(0.045+0.91*along,0.518,0.005),24)
  if(!low){
    for(let cell=0;cell<18;cell++)grid(silver,6,4,(along,up)=>light(.058+.0492*(cell+.863*along),.275+.467*up,.011+.002*wave(along)))
    const camera=(around,radius,depth=0)=>face(1,.024*radius*Math.cos(around*2*Math.PI),.168+.021*radius*Math.sin(around*2*Math.PI),.073+depth)
    grid(grate,32,5,(around,reach)=>camera(around,1-.28*reach,-.066*(1-reach)))
    grid(lens,32,6,(around,radius)=>camera(around,.72*radius,.003*(1-radius**2)))
    trim(silver,.002,around=>camera(around,.72),32)
  }
  for(const side of [-1,1]){
    const lamp=(along,ratio,push=0)=>{
      const across=0.478+0.483*along+0.068*(1-ratio)**3*(1-along)**3-0.016*along**4*ratio**3
      return face(1,side*across,0.656+0.022*along+0.102*ratio+0.018*(1-along)**6,0.018+push)
    }
    grid(smoke,42,14,lamp);border(black,0.008,lamp,37,12)
    if(!low){
      const cover=(along,ratio)=>lamp(along,ratio,.029+.006*wave(along)*wave(ratio))
      lampHousing({grid,trim,carbon},'hyper-tail',58,20,garnet,cover,(along,ratio)=>lamp(along,ratio,-.033),{frame:grate,bead:.002})
    }
    const inner=(along,ratio)=>lamp(0.096+0.851*along,0.211+0.61*ratio,0.012)
    grid(lens,31,11,inner)
    border(ruby,0.012,inner,31,12)
    const outline=(around,radial,reach)=>{
      const angle=2*Math.PI*around,side=Math.cos(angle),rise=Math.sin(angle)
      const scale=(side**10+rise**10)**-.1
      const across=.5095+side*scale*(.4275+.01*radial)
      const height=.5085+rise*scale*(.3265+.046*radial)
      return lamp(across,height,.023+.0035*reach)
    }
    if(low)trim(red,.005,around=>outline(around,0,0),96)
    else lightPipe(grid,red,120,outline,{loop:true})
    trim(grate,0.012,along=>lamp(0.183+0.671*along,0.529,0.014),29)
    trim(silver,0.004,along=>lamp(0.239+0.555*along,0.536,0.025),21)
    if(!low)for(let led=0;led<11;led++){
      const station=0.245+0.052*led
      grid(silver,4,3,(along,ratio)=>lamp(station+0.037*along,0.513+0.084*ratio,0.027))
    }
    const reflector=(along,up)=>face(1,side*(.665+.233*along),.536+.019*along+.015*up,.029)
    grid(ruby,29,6,reflector)
    trim(red,.004,along=>reflector(.027+.946*along,.56),24)
    for(const position of [.343,.469]){
      const vane=(along,ratio)=>outlet(.5+side*(position+.031*along),.022+(.896+.052*along)*ratio,-.013+along*(.056+.056*(1-ratio)**2))
      tailVane({grid,carbon,grate},vane,.011)
    }
    const panel=(along,ratio)=>wall(side,1.786+0.519*along,mix(0.116,0.201+0.402*along**2,ratio),0.005+0.037*wave(ratio)*wave(along))
    grid(carbon,38,14,panel);trim(grate,0.008,along=>panel(along,1),35)
    trim(paint,0.007,along=>lamp(along,1,0.004),32)
    oval(black,face(1,side*0.483,0.441,0.011),[0.009,0.009,0.009])
  }
}

function hybridCabin(kit,{spider,cowl,rearWall,roof,pillar,black,silver,white,lemon}){
  const {block,line,path,oval,border,grid,trim,grate,carbon,lens,inlet}=kit
  const suede=steel(0x232329,0.062,0.774),accent=spider?lemon:steel(0xc41c1c,0.202,0.329)
  const leather=spider?steel(0x645c51,0.057,0.528):steel(0x9d201a,0.077,0.638)
  const center=spider?0.343:0.326,seatTop=spider?1.038:0.983
  const stations=spider?[
    [0,0.236,0.136,0.142],[0.24,0.218,0.147,0.126],[0.44,0.215,0.192,0.09],
    [0.61,0.231,0.223,0.083],[0.73,0.18,0.243,0.062],[0.81,0.131,0.271,0.047],
    [0.933,0.115,0.301,0.038],[1,0.057,0.315,0.016]
  ]:[
    [0,0.227,0.11,0.14],[0.23,0.221,0.142,0.158],[0.43,0.205,0.197,0.142],
    [0.623,0.241,0.234,0.131],[0.726,0.218,0.258,0.082],[0.816,0.123,0.284,0.047],
    [0.962,0.119,0.342,0.044],[1,0.079,0.358,0.031]
  ]
  block(inlet,[0,0.17,-0.157],[1.368,0.057,1.467])
  for(const side of [-1,1]){
    const inner=(along,ratio)=>{
      const depth=mix(cowl,rearWall,along)
      const point=blend([side*0.644,0.195,depth],pillar(side,depth,1,-0.006),ratio)
      point[0]-=side*(0.046*wave(ratio)+0.059*wave(along)*hump((ratio-0.591)*13));return point
    }
    grid(carbon,32,22,inner)
    trim(suede,0.021,along=>inner(along,0.926),34)
    trim(accent,0.0023,along=>inner(along,0.863),33)
    trim(leather,0.021,along=>inner(0.276+0.496*along,0.595),24)
    trim(silver,0.009,along=>inner(0.27+0.208*along,0.689+0.046*wave(along)),18)
    for(const edge of [0,1])grid(inlet,14,7,(along,ratio)=>{
      const point=inner(edge,ratio);point[0]*=along;return point
    })
    grid(suede,22,11,(along,ratio)=>{
      const point=pillar(side,rearWall,ratio);point[0]*=along
      point[1]+=0.053*(1-ratio)*(1-0.65*along**2-0.35*along**8);return point
    })
    const seat=(along,ratio,lift=0)=>{
      const span=2*along-1
      return [side*center+span*at(stations,ratio,1),mix(0.253,seatTop,ratio),at(stations,ratio,2)-span**4*at(stations,ratio,3)-lift]
    }
    grid(carbon,26,39,seat);border(carbon,0.012,seat,24,33)
    const inserts=spider?[[0.066,0.273,0.286],[0.287,0.529,0.287],[0.538,0.684,0.281],[0.798,0.964,0.402]]:[[0.054,0.239,0.314],[0.252,0.394,0.297],[0.407,0.541,0.303],[0.552,0.665,0.286],[0.808,0.973,0.425]]
    for(const [bottom,top,width] of inserts){
      const pad=(along,ratio)=>seat(0.5+width*(2*along-1)*(0.841+0.159*wave(ratio)),mix(bottom,top,ratio),0.018+0.031*wave(along)*wave(ratio))
      grid(spider?suede:leather,12,10,pad);border(spider?suede:leather,0.008,pad,11,8)
      if(spider)for(const edge of [-1,1])trim(accent,0.0018,ratio=>pad(0.5+edge*0.41,ratio),11)
    }
    for(const edge of [-1,1]){
      const bolster=(along,ratio)=>seat(0.5+edge*(0.325+0.147*along),0.096+0.57*ratio,0.013+0.041*wave(along)*wave(ratio))
      grid(leather,9,22,bolster);border(leather,0.009,bolster,7,18)
      trim(accent,0.002,ratio=>bolster(0.792,ratio),19)
      const slot=(along,ratio)=>seat(0.5+edge*(0.092+0.244*along),0.7+0.054*ratio+0.019*wave(along),0.012)
      grid(inlet,12,6,slot);border(grate,0.005,slot,9,4)
    }
    const base=(along,ratio)=>[side*center+0.218*(2*along-1),0.24+0.079*ratio+0.114*(2*along-1)**4,0.128-0.432*ratio]
    grid(leather,26,18,base);border(carbon,0.013,base,24,12)
    trim(accent,0.002,along=>base(along,0.938),24)
    const harness=(along,ratio)=>[side*(0.594+0.048*along-0.493*ratio),0.866-0.545*ratio,0.297-0.364*ratio-0.118*wave(ratio)]
    grid(inlet,4,24,harness);trim(grate,0.002,ratio=>harness(0.156,ratio),22)
    block(silver,harness(0.5,1),[0.032,0.042,0.026])
  }
  const dash=(along,ratio)=>{
    const span=along*2-1
    return [0.716*span,0.66+0.052*wave(ratio)+0.041*hump((span+0.451)*4.359),cowl+0.419*ratio-0.089*span**4]
  }
  grid(suede,51,16,dash)
  grid(carbon,51,8,(along,ratio)=>{
    const point=dash(along,1);point[1]-=0.148*ratio;point[2]-=0.081*ratio;return point
  })
  trim(grate,0.014,along=>dash(along,1),45)
  trim(accent,0.0024,along=>dash(along,0.938),42)
  const hub=[-center,spider?0.639:0.601,-0.267]
  const rim=around=>{
    const angle=2*Math.PI*around,level=Math.max(spider?-0.914:-0.795,Math.min(spider?1:0.817,Math.cos(angle)))
    return [hub[0]+0.169*Math.sin(angle),hub[1]+0.164*level,hub[2]-0.042*level]
  }
  line(black,0.039,hub,[-center,0.562,-0.516])
  const finishWheel=kit.steering(hub,0.042/0.164)
  oval(carbon,hub,[0.062,0.061,0.04])
  trim(carbon,0.017,rim,54)
  for(const side of [-1,1]){
    trim(suede,0.019,ratio=>rim((0.141+0.203*ratio)*side),18)
    line(carbon,0.022,hub,rim(side*0.247));line(spider?silver:carbon,0.014,hub,rim(side*0.451))
    path(grate,0.012,[[-center+0.13*side,0.539,-0.32],[-center+0.137*side,0.615,-0.334],[-center+0.105*side,0.731,-0.364]],15)
  }
  if(spider)oval(lemon,[-center+0.092,hub[1]-0.034,-0.23],[0.021,0.021,0.015])
  else{
    oval(lemon,[-center,hub[1],-0.23],[0.021,0.021,0.005])
    for(const side of [-1,1])oval(accent,[-center+0.106*side,hub[1]-0.011,-0.242],[0.021,0.022,0.013])
    kit.lights(28,index=>{const point=rim(index*0.034/(2*Math.PI));point[2]+=0.017;return point},0.0023)
  }
  finishWheel()
  oval(suede,[-center,0.711,-0.47],[0.184,0.087,0.082])
  block(carbon,[0,0.298,-0.058],[0.148,0.206,0.809])
  if(spider){
    for(const offset of [-1,0,1]){
      const radius=offset?0.052:0.069
      const dial=(around,size)=>[-center+0.113*offset+radius*size*Math.sin(2*Math.PI*around),0.703+radius*size*Math.cos(2*Math.PI*around),-0.362]
      oval(lens,dial(0,0),[radius,radius,0.009]);trim(silver,0.004,around=>dial(around,1),34)
      for(let mark=-9;mark<=9;mark++){
        const start=dial(mark/24,0.91),end=dial(mark/24,mark%3===0?0.751:0.842)
        start[2]+=0.009;end[2]+=0.009;line(white,0.001,start,end)
      }
      const start=dial(0,0),end=dial(-0.318+offset*0.111,0.766)
      start[2]+=0.012;end[2]+=0.012
      if(offset)line(lemon,0.0017,start,end)
      else kit.pointer(lemon,start,0.766*radius)
    }
    block(grate,[0,0.532,-0.274],[0.192,0.402,0.037]).rotation.x=-0.69
    block(lens,[0,0.535,-0.249],[0.173,0.365,0.009]).rotation.x=-0.69
    trim(lemon,0.002,along=>[-0.077+0.154*along,0.592,-0.288],7)
    for(const edge of [-1,1])oval(silver,[0.056*edge,0.431,-0.146],[0.019,0.021,0.016])
  }else{
    block(lens,[-center,0.687,-0.396],[0.281,0.113,0.024])
    const dial=around=>[-center+0.048*Math.sin(2*Math.PI*around),0.687+0.048*Math.cos(2*Math.PI*around),-0.381]
    trim(lemon,0.003,dial,33);kit.pointer(white,[-center,0.687,-0.381],0.041)
    path(grate,0.023,[[0,0.403,0.056],[0,0.445,-0.115],[0,0.491,-0.307]],18)
    for(let button=0;button<3;button++)oval(silver,[0,0.453+0.015*button,-0.064-0.059*button],[0.018,0.016,0.019])
  }
  line(black,0.008,roof(1,-0.311,0,-0.012),[0,0.996,-0.449]);oval(black,[0,0.996,-0.449],[0.113,0.034,0.014]);oval(silver,[0,0.996,-0.443],[0.104,0.03,0.011])
}
