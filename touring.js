import {coachkit,steel,mix,hump,wave,ease,roadHandle,roadInterior,marking,honeycomb,blend,roadDuct,roofSpoiler,lampGlass,lampHousing,diffuserBlade,serviceCover,flankDuct} from './coachkit.js'

const sedan=[
  [-2.396,0.834,0.791,0.778,0.086],[-2.331,0.891,0.814,0.844,0.09],[-2.062,0.936,0.839,0.894,0.069],
  [-1.684,0.949,0.868,0.919,0.076],[-1.404,0.951,0.889,0.929,0.078],[-1.042,0.931,0.917,0.927,0.079],
  [-0.762,0.916,0.936,0.953,0.077],[-0.17,0.914,0.957,0.974,0.078],[0.514,0.921,0.971,1.004,0.084],
  [0.969,0.942,0.992,1.03,0.078],[1.431,0.951,1.014,1.057,0.074],[1.841,0.934,1.035,1.05,0.072],
  [2.217,0.898,1.041,1.022,0.076],[2.387,0.861,1.033,1.003,0.068]
]
const estate=[
  [-2.495,0.876,0.794,0.812,0.078],[-2.367,0.931,0.837,0.873,0.079],[-2.072,0.961,0.868,0.931,0.068],
  [-1.757,0.972,0.907,0.953,0.071],[-1.468,0.975,0.942,0.952,0.076],[-1.051,0.955,0.977,0.975,0.072],
  [-0.769,0.944,0.997,0.992,0.083],[-0.127,0.939,1.015,1.009,0.082],[0.491,0.944,1.024,1.028,0.078],
  [0.987,0.957,1.036,1.053,0.076],[1.468,0.975,1.043,1.063,0.079],[1.91,0.961,1.036,1.062,0.082],
  [2.279,0.926,1.021,1.04,0.077],[2.492,0.869,1.006,1.018,0.072]
]
const sedanRoof=[
  [-0.986,0.895,0.733],[-0.809,1.006,0.721],[-0.431,1.273,0.657],[-0.19,1.374,0.632],[0.058,1.413,0.615],
  [0.371,1.433,0.616],[0.746,1.412,0.611],[1.041,1.353,0.608],[1.394,1.234,0.624],[1.763,1.087,0.647],[1.98,1.009,0.663]
]
const wagonRoof=[
  [-1.042,0.947,0.761],[-0.786,1.103,0.738],[-0.471,1.307,0.687],[-0.241,1.397,0.674],[0.037,1.444,0.651],
  [0.532,1.468,0.646],[1.012,1.461,0.641],[1.514,1.442,0.659],[1.923,1.416,0.665],[2.112,1.379,0.667],
  [2.287,1.184,0.703],[2.422,0.992,0.719]
]
function avantRails(kit,roof,side,low){
  const {grid,trim,carbon,grate}=kit
  const rail=(along,across,up)=>{
    const run=mix(-.054,1.929,along)
    const crown=ease(along/.086)*ease((1-along)/.117)
    const taper=.38+.62*crown
    const width=.875+.011*wave(along)+(.046-.013*up)*across*taper
    const height=mix(-.007,.003+crown*(.043+.003*(1-across**2)),up)
    return roof(side,run,width,height)
  }
  for(const edge of [0,1]){
    grid(carbon,76,8,(along,span)=>rail(along,span*2-1,edge)).name='avant-rail-deck'
    grid(carbon,76,6,(along,up)=>rail(along,edge*2-1,up)).name='avant-rail-side'
    grid(grate,8,6,(span,up)=>rail(edge,span*2-1,up)).name='avant-rail-cap'
  }
  if(low)return
  trim(grate,.0018,along=>rail(along,.912,1),76)
  trim(grate,.0025,along=>rail(along,1,.279),76)
  for(const station of [.127,.818]){
    const hatch=(along,span)=>{
      const point=rail(station+.049*along,.891*(span*2-1),1)
      point[1]+=.0018
      return point
    }
    grid(grate,7,7,hatch)
    kit.border(carbon,.001,hatch,7,7)
  }
}

function m3Lip(kit,side){
  const {grid,trim,carbon,grate,cap,tail}=kit
  const blade=(along,chord,up)=>{
    const taper=1-.67*along**8
    const depth=tail-.121+chord*(.106-.037*along**7)
    const lift=.003+.032*chord**1.46*taper+.004*wave(chord)
    return cap(side,depth,.904*along,mix(lift-.011-.005*wave(chord),lift,up))
  }
  for(const edge of [0,1]){
    grid(carbon,54,16,(along,chord)=>blade(along,chord,edge)).name='m3-lip-skin'
    grid(carbon,54,5,(along,up)=>blade(along,edge,up)).name='m3-lip-edge'
  }
  grid(carbon,16,5,(chord,up)=>blade(1,chord,up)).name='m3-lip-tip'
  trim(grate,.0021,along=>blade(along,1,1),54)
}

export function touring(config){
  const {paint,black,glass,silver,red,white,car}=config
  const wagon=car.id===45
  const windowUV=(along,ratio)=>{
    const start=-0.093-0.732*ratio+0.043*ratio**7,end=wagon?1.871+0.311*ratio-0.052*ratio**7:0.956+0.619*ratio-0.194*ratio**8
    return [mix(start,end,along),mix(0.049,0.946-(wagon?0.184:0.132)*along**5,ratio)]
  }
  const interior=roadInterior(config,windowUV,83,27)
  const kit=coachkit(config,{body:wagon?estate:sedan,floor:0.131,front:wagon?0.174:0.148,back:wagon?0.174:0.127,
    ...interior,
    crease:(depth,ratio)=>0.017*hump((ratio-0.276-0.192*(depth+2.23))*29)*hump((depth+1.609)/0.629)+0.009*hump((ratio-0.829)*39),
    scallop:(depth,level)=>hump(depth/1.48)*(0.023*hump((level-(wagon?0.879:0.831)-0.041*depth)*39)-0.037*hump((level-0.381-0.036*depth)*5.19)+0.017*hump((level-0.242-depth*0.027)*26)),
    fascia:(end,level,ratio)=>end<0?0.031*hump((level-0.513)*8)-0.036*hump((level-0.266)*9):0.037*hump((level-0.463)*7)-0.041*hump((level-0.598)*12)*hump(ratio*1.81)+0.018*hump((level-0.685)*38),
    bumperShape(point,depth,ratio){
      const level=point[1]
      const roll=ease((Math.abs(depth)-(wagon?2.157:2.076))/0.291)*ease((ratio-0.709)/0.291)
      const rear=depth>0
      const edge=roll*ease(((rear?0.919:0.665)-level)/0.136)
      const tuck=ease((depth-(wagon?2.112:2.007))/0.302)*ease((0.459-level)/0.308)
      point[0]*=1-edge*0.045-0.013*tuck
      point[1]+=tuck**2*(0.082*ratio**3+0.029)
      point[2]-=edge*(rear?0.062:-0.071)+tuck*(0.067+0.042*ratio**3)
      return point
    }
  })
  const {carbon,inlet,lens,grate,grid,trim,oval,border,outlet,cap,wall,face,mirror,cabin,nose,tail}=kit
  const shadow=steel(0x65051c,0.541,0.213),smoke=steel(0x454954,0.611,0.165),blue=steel(0x0063cb,0.384,0.221)
  const mesh=config.low?inlet:honeycomb(wagon?33:49)
  const clear=config.low?null:lampGlass(0xd1eafa,.125),garnet=config.low?null:lampGlass(0x952232,.182)
  const badgeRed=steel(0xcc1326,0.27,0.33),azure=steel(0x349bdc,0.35,0.29)
  const sportBadge=(end,east,level,push)=>{
    const base=(along,ratio,lift=0)=>face(end,east+end*(along-0.5+0.074*(1-ratio))*0.198,level-0.036*ratio,push+lift)
    if(wagon){
      grid(badgeRed,7,6,(along,ratio)=>base(along*0.261,ratio))
      marking(grid,silver,'RS6',(along,ratio)=>base(0.195+0.797*along,ratio,0.004))
    }else{
      for(const [index,shade] of [azure,blue,badgeRed].entries())grid(shade,3,6,(along,ratio)=>base((index+along)*0.089,ratio))
      marking(grid,silver,'M3',(along,ratio)=>base(0.334+0.666*along,ratio,0.003))
    }
  }
  const bands=wagon?[[-1.042,-0.956,black],[-0.956,-0.147,glass],[-0.147,-0.111,black],[-0.111,2.065,paint],[2.065,2.118,carbon],[2.118,2.369,glass],[2.369,2.422,paint]]:[[-0.986,-0.9,black],[-0.9,-0.157,glass],[-0.157,-0.122,black],[-0.122,0.979,carbon],[0.979,1.029,black],[1.029,1.859,glass],[1.859,1.98,paint]]
  const {roof,pillar,doorJoints}=cabin(wagon?wagonRoof:sedanRoof,bands,depth=>0.194*hump((depth+0.95)*2.643)-(wagon?0.08:0.129)*hump((depth-(wagon?2.293:1.664))*2.273),depth=>0.892-(wagon?0.015:0.095)*ease((depth-1.211)/0.677),0.049)
  interior.fit(kit,roof,pillar)
  if(wagon){
    const grille=(along,ratio,push=0)=>face(-1,(2*along-1)*(0.504+Math.min(0.189*ratio/0.667,0.189-0.163*(ratio-0.667)/0.333)),0.167+ratio*0.525,0.018+push)
    roadDuct(kit,mesh,grille,68,36,.024,.026,.029,carbon,grate)
    for(const offset of [-0.132,-0.044,0.044,0.132])trim(smoke,0.008,around=>face(-1,offset+0.063*Math.cos(Math.PI*2*around),0.579+0.055*Math.sin(Math.PI*2*around),0.039),33)
    grid(carbon,47,7,(along,ratio)=>grille(along,0.339+ratio*0.098,0.005))
    if(!config.low){
      for(const side of [-1,1]){
        const sensor=(along,ratio,push=0)=>grille(0.5+side*(0.21+0.136*along),0.686+0.183*ratio,0.016+push)
        grid(lens,18,6,sensor);border(grate,0.005,sensor)
        trim(smoke,0.004,along=>sensor(along,0.812,0.004),14)
      }
      sportBadge(-1,0.337,0.494,0.037)
    }
    const spoiler=(along,ratio)=>{
      const across=2*along-1,point=roof(across<0?-1:1,2.014,Math.abs(across),0.013)
      point[1]-=0.01*ratio;point[2]+=0.238*ratio;return point
    }
    roofSpoiler(kit,config,spoiler,paint,.398)
    if(config.low)trim(black,0.013,along=>roof(1,2.329-0.016*along,0.022+0.652*along,0.021),24)
    for(const offset of [-0.091,-0.03,0.03,0.091])trim(silver,0.0048,around=>face(1,offset+0.043*Math.cos(Math.PI*2*around),0.879+0.037*Math.sin(Math.PI*2*around),0.017),29)
  }else{
    for(const end of [-1,1]){
      const badge=face(end,0,end<0?0.753:0.879,0.017)
      oval(carbon,badge,[0.049,0.049,0.007]);oval(silver,[badge[0],badge[1],badge[2]+0.005*end],[0.039,0.039,0.006])
      for(const phase of [0,Math.PI])grid(blue,14,3,(around,ratio)=>[badge[0]+0.034*ratio*Math.cos(around*Math.PI/2+phase),badge[1]+0.034*ratio*Math.sin(around*Math.PI/2+phase),badge[2]+0.012*end])
    }
  }
  if(!config.low){
    sportBadge(1,wagon?-.606:.607,.674,.02)
    const recess=(along,ratio)=>face(1,(2*along-1)*(0.411+0.069*ratio),0.483+0.192*ratio,0.006)
    border(grate,0.003,recess,46,14)
    trim(carbon,0.008,along=>recess(0.36+0.28*along,1),17)
    oval(lens,face(1,0,0.671,0.018),[0.014,0.012,0.01])
    const anchor=(along,ratio,push=0)=>face(-1,(1-2*along)*0.337,0.306+0.134*ratio,0.063+push)
    grid(carbon,33,9,anchor);border(grate,0.006,anchor,29,8)
    marking(grid,silver,wagon?'RS 6':'M3',(along,ratio)=>anchor(0.321+0.358*along,0.801-0.602*ratio,0.005),0.826)
  }
  for(const side of [-1,1]){
    const window=(along,ratio)=>pillar(side,...windowUV(along,ratio),config.low?0.008:0)
    grid(glass,83,27,window);border(black,0.011,window,68,25)
    trim(wagon?smoke:black,0.007,along=>window(along,1),66)
    for(const [depth,offset,width] of wagon?[[0.277,0.074,0.092],[1.143,0.13,0.097]]:[[0.274,0.052,0.093],[0.964,0.159,0.044]]){
      interior.post(kit,pillar,side,depth,depth+offset,width)
    }
    trim(paint,0.016,along=>roof(side,mix(-0.897,wagon?2.018:1.838,along),0.99,0.004),65)
    trim(black,0.006,along=>roof(side,mix(-0.881,wagon?2.022:1.825,along),0.957,0.004),64)
    if(wagon)avantRails(kit,roof,side,config.low)
    mirror(side,pillar(side,-0.602,0.922),[side*(wagon?1.022:1.006),wagon?1.077:1.027,-0.511],1.021,wagon?silver:carbon)
    doorJoints(side,0.226,[[-0.817,-0.817,-0.782],[0.344,0.344,wagon?0.351:0.326],[1.009,wagon?1.234:1.132,wagon?1.273:1.123,0.078]])
    for(const depth of [0.096,wagon?0.936:0.873]){
      const level=kit.deck(depth,1)-0.052
      roadHandle(config,kit,wall,side,depth,level,0.162,paint)
    }
    trim(black,0.0029,along=>cap(side,mix(nose,-0.836,along),0.473+0.206*along,0.004),43)
    if(!wagon){
      const kidney=(along,ratio,push=0)=>{
        const bevel=0.037*((1-ratio)**11+ratio**8)
        return face(-1,side*(0.024+bevel+along*(0.418-0.094*ratio+0.021*wave(ratio)-2*bevel)),0.157+ratio*0.548+0.012*wave(along)*(2*ratio-1),0.017+push)
      }
      roadDuct(kit,mesh,kidney,34,39,.028,.019,.036,carbon,grate)
      for(const height of [0.188,0.371,0.596,0.796]){
        const rail=(along,ratio)=>kidney(along,height+0.034*ratio,0.013+0.009*ratio)
        grid(carbon,25,5,rail);trim(smoke,0.003,along=>rail(along,1),25)
      }
      if(!config.low){
        for(const height of [0.008,0.795])for(const edge of [0.081,0.919])trim(smoke,0.004,ratio=>kidney(edge+Math.sign(0.5-edge)*0.126*ratio,height+ratio*0.189,0.018),13)
        oval(smoke,kidney(0.92,0.42,0.024),[0.018,0.018,0.009])
        if(side<0)sportBadge(-1,-0.204,0.628,0.048)
      }
      const vent=(along,ratio,push=0)=>wall(side,-.997+.108*along+.036*ratio,.474+along*.096+ratio*.226,.01+push)
      const exit=flankDuct(kit,vent,18,27,.022,carbon,config.low)
      for(const level of [.281,.453,.625,.797]){
        const slat=(along,reach)=>exit(along,level+.045*reach,.087+.806*reach)
        grid(grate,18,5,slat).name='m3-cowl-vane'
        trim(level===.797?silver:carbon,.0027,along=>slat(along,1),18)
      }
    }
    const head=(along,ratio,push=0)=>{
      const east=wagon?0.681+0.242*along+ratio*(0.108*along-0.066):0.412+0.482*along+0.071*ratio*along-0.022*wave(ratio)
      const base=wagon?0.556+0.036*along:0.536+0.113*along-0.034*wave(along)
      const span=wagon?0.113+0.014*along:0.064+0.065*wave(along)+0.012*along
      const height=mix(base,Math.min(base+span,kit.deck(nose,east)-.012),ratio)
      return face(-1,side*east,height,0.018+push)
    }
    grid(lens,44,12,head);border(black,0.008,head,38,12)
    if(!config.low){
      const cover=(along,ratio)=>head(along,ratio,.023+.008*wave(along)+.005*wave(ratio))
      lampHousing(kit,'touring-head',56,16,clear,cover,(along,ratio)=>head(along,ratio,-.032),{frame:smoke,bead:.003})
    }
    if(wagon){
      trim(white,0.005,along=>head(0.085+0.835*along,0.353+0.389*ease((along-0.759)*5.1),0.012),27)
      for(let bar=0;bar<8;bar++)trim(white,0.0047,ratio=>head(0.097+bar*0.089+0.045*ratio,0.459+0.361*ratio,0.013),6)
      if(!config.low)for(let unit=0;unit<4;unit++){
        const cell=(along,ratio,push=0)=>head(0.164+unit*0.148+0.131*along,0.086+0.162*ratio,0.012+push)
        grid(unit===2?blue:grate,7,4,cell).name='avant-cell'
        border(silver,0.0014,cell,6,4)
        for(const edge of [0,1]){
          grid(smoke,7,3,(along,reach)=>cell(along,edge,-.015*reach)).name='avant-cell-wall'
          grid(carbon,4,3,(along,reach)=>cell(edge,along,-.015*reach)).name='avant-cell-wall'
        }
        grid(clear,12,6,(along,ratio)=>cell(along,ratio,.002+.003*wave(along)*wave(ratio)))
      }
    }else{
      for(const offset of [0.073,0.519]){
        trim(white,0.006,along=>head(offset+0.361*along,0.135+0.133*(1-along)**6+0.526*along**6,0.011),21)
        if(!config.low){
          const optic=(angle,radius,lift=0)=>head(offset+0.166+0.099*radius*Math.cos(2*Math.PI*angle),0.552+0.263*radius*Math.sin(2*Math.PI*angle),0.009+lift)
          kit.headlamp(optic,white,false,.013)
          trim(blue,0.002,along=>head(offset+0.044+0.207*along,0.881,0.014),9)
        }
      }
    }
    const intake=(along,ratio,push=0)=>{
      const start=wagon?0.599+0.269*ratio:0.466+0.094*ratio
      return face(-1,side*mix(start,wagon?0.931-0.027*ratio:0.833-0.112*ratio+0.029*wave(ratio),along),0.167+0.029*(1-along)+ratio*(wagon?0.294:0.178),0.017+push)
    }
    roadDuct(kit,mesh,intake,29,19,.018,.031,.046,carbon,grate)
    if(wagon){
      grid(smoke,24,7,(along,ratio)=>intake(1+0.135*ratio,along,0.008+0.018*ratio))
    }else{
      trim(carbon,0.009,ratio=>intake(0.497+0.117*ratio,ratio,0.014),15)
      const slot=(along,ratio)=>face(-1,side*(0.88+0.053*along-0.058*ratio),0.171+0.307*ratio-0.018*along,0.014)
      grid(inlet,9,17,slot);border(carbon,0.003,slot)
    }
    const tailLight=(along,ratio,push=0)=>{
      const start=wagon?0.208:0.283
      const across=Math.min(1,along/0.75)
      const reach=Math.max(0,along-0.75)*4
      const height=(wagon?0.731:0.761)+0.034*across-0.022*wave(across)+0.102*reach**2
      const span=(wagon?0.112:0.093)+0.039*across-0.107*reach**3
      const level=height+span*ratio
      const panel=face(1,side*mix(start+0.048*(1-ratio),1,across),level,0.016+push)
      const turn=ease((along-0.697)/0.103)
      panel[0]+=side*(0.014+push)*ease((across-0.847)/0.153)
      if(turn===0)return panel
      const edge=wall(side,tail-(wagon?0.34:0.381)*reach,level,0.017+push)
      edge[2]+=(0.016+push)*(1-turn)
      return blend(panel,edge,turn)
    }
    grid(shadow,72,14,tailLight);border(black,0.006,tailLight,72,13)
    if(!config.low){
      const cover=(along,ratio)=>tailLight(along,ratio,.024+.004*wave(along)+.004*wave(ratio))
      lampHousing(kit,'touring-tail',96,18,garnet,cover,(along,ratio)=>tailLight(along,ratio,-.029),{frame:smoke,bead:.003})
    }
    trim(red,0.011,along=>tailLight(0.042+0.898*along,0.236+0.498*(1-along)**5+0.331*along**7,0.011),68)
    trim(red,0.007,along=>tailLight(0.13+0.758*along,0.815,0.012),59)
    if(wagon)for(let bar=0;bar<12;bar++)trim(red,0.005,ratio=>tailLight(0.149+bar*0.047+0.021*ratio,0.469+0.257*ratio,0.011),6)
    if(!config.low){
      const reverse=(along,ratio)=>tailLight((wagon?0.137:0.191)+(wagon?0.282:0.209)*along,0.401+0.215*ratio,0.009)
      grid(smoke,21,6,reverse);border(grate,0.002,reverse,19,5)
      for(let rib=1;rib<=12;rib++)trim(silver,0.0013,ratio=>reverse(rib/13,ratio),6)
      const seam=wagon?0.506:0.414
      trim(black,0.003,ratio=>tailLight(seam+0.023*ratio,ratio,0.018),12)
      trim(grate,0.002,along=>wall(side,tail-(tail-car.base/2-car.wheels[1][2]-0.042)*along,0.526+0.068*along,0.004),29)
      if(side===1)serviceCover(kit,paint,side,tail-.546,.878,.088,.064,wagon?.477:.631,-.006)
    }
    const skirt=(along,ratio,push=0)=>{
      const start=.136+(wagon?.045:.057)*(1-ease((along-.279)/.127))
      const finish=.319+.095*ease((along-.282)/.133)-.089*along**12
      return face(1,side*along,mix(start,finish,ratio),.017+push)
    }
    const sections=config.low?41:48
    grid(carbon,sections,19,skirt).name='road-diffuser-face';trim(grate,0.006,along=>skirt(along,1,0.005),49)
    const reflector=(along,ratio,push=0)=>face(1,side*(0.653+0.267*along-0.012*ratio),0.448+0.013*along+0.033*ratio,0.012+push)
    grid(shadow,19,6,reflector);border(carbon,0.003,reflector)
    kit.reflector(along=>reflector(0.049+along*0.903,0.49,0.004),0.008)
    if(!config.low)for(const station of [0.312,0.841]){
      const sensor=angle=>face(1,side*(station+0.014*Math.cos(2*Math.PI*angle)),0.425+0.012*Math.sin(2*Math.PI*angle),0.004)
      trim(smoke,0.002,sensor,17)
    }
    if(wagon){
      outlet(face(1,side*.661,.267,.112),.137,.071,smoke,null,.262)
      trim(black,0.004,along=>face(1,side*0.744,0.471+along*0.512,0.006),19)
    }else{
      for(const across of [0.481,0.658])outlet(face(1,side*across,0.227,0.091),0.067,0.067,smoke,null,.169)
      m3Lip(kit,side)
    }
    const start=kit.arches[1].center+kit.arches[1].size+.033
    const underside=(along,across)=>{
      const stop=skirt(across,0)
      return [mix(side*across*.69,stop[0],along),mix(.118,stop[1],along**1.86),mix(start,stop[2],along)]
    }
    const floor=grid(carbon,32,sections,underside)
    floor.name='diffuser-floor'
    trim(grate,.005,across=>underside(1,across),48)
    grid(carbon,32,7,(along,reach)=>blend(underside(along,1),wall(side,mix(start,tail,along),.19+.102*along),reach))
    for(const station of wagon?[.117,.306]:[.103,.283]){
      const vane=(along,rise)=>{
        const taper=1-rise
        const position=underside(along*(1-.069*taper),station)
        position[0]+=side*.013*taper*along
        position[1]=mix((wagon?.107:.097)+.019*along**6-.006*wave(along),position[1],rise)
        return position
      }
      diffuserBlade(kit,vane,wagon?.011:.009,config.low,floor)
    }
  }
  const plate=(along,ratio)=>[(along-0.5)*0.489,0.515+ratio*0.127,tail+0.03-0.025*ratio]
  kit.showPlate(plate,grate,0.007)
}
