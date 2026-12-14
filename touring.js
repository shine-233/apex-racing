import {coachkit,steel,mix,hump,wave,ease,roadInterior} from './coachkit.js'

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
    fascia:(end,level)=>end<0?0.031*hump((level-0.513)*8)-0.036*hump((level-0.266)*9):0.037*hump((level-0.463)*7)
  })
  const {carbon,inlet,lens,grate,grid,trim,oval,block,border,duct,outlet,cap,wall,face,mirror,cabin,nose,tail}=kit
  const shadow=steel(0x65051c,0.541,0.213),smoke=steel(0x454954,0.611,0.165),blue=steel(0x0063cb,0.384,0.221)
  const bands=wagon?[[-1.042,-0.956,black],[-0.956,-0.147,glass],[-0.147,-0.111,black],[-0.111,2.065,paint],[2.065,2.118,carbon],[2.118,2.369,glass],[2.369,2.422,paint]]:[[-0.986,-0.9,black],[-0.9,-0.157,glass],[-0.157,-0.122,black],[-0.122,0.979,carbon],[0.979,1.029,black],[1.029,1.859,glass],[1.859,1.98,paint]]
  const {roof,pillar}=cabin(wagon?wagonRoof:sedanRoof,bands,depth=>0.194*hump((depth+0.95)*2.643)-(wagon?0.08:0.129)*hump((depth-(wagon?2.293:1.664))*2.273),depth=>0.892-(wagon?0.015:0.095)*ease((depth-1.211)/0.677),0.049)
  interior.fit(kit,roof,pillar)
  if(wagon){
    const grille=(along,ratio,push=0)=>face(-1,(2*along-1)*(0.595+0.102*Math.min(1,4*ratio,4*(1-ratio))),0.161+ratio*0.564,0.012+push)
    duct(grille,41,17,carbon,0.017)
    for(const offset of [-0.132,-0.044,0.044,0.132])trim(silver,0.006,around=>face(-1,offset+0.063*Math.cos(Math.PI*2*around),0.579+0.055*Math.sin(Math.PI*2*around),0.034),33)
    grid(carbon,45,8,(along,ratio)=>grille(along,0.331+ratio*0.136,0.006))
    const spoiler=(along,ratio)=>{
      const across=2*along-1,point=roof(across<0?-1:1,2.014,Math.abs(across),0.013)
      point[1]-=0.01*ratio;point[2]+=0.238*ratio;return point
    }
    grid(paint,59,11,spoiler);border(carbon,0.015,spoiler,56,12)
    trim(red,0.008,along=>{const point=spoiler(0.301+0.398*along,1);point[2]+=0.014;return point},24)
    if(config.low)trim(black,0.013,along=>roof(1,2.329-0.016*along,0.022+0.652*along,0.021),24)
    for(const offset of [-0.091,-0.03,0.03,0.091])trim(silver,0.0048,around=>face(1,offset+0.043*Math.cos(Math.PI*2*around),0.879+0.037*Math.sin(Math.PI*2*around),0.017),29)
  }else{
    for(const end of [-1,1]){
      const badge=face(end,0,end<0?0.753:0.879,0.017)
      oval(carbon,badge,[0.049,0.049,0.007]);oval(silver,[badge[0],badge[1],badge[2]+0.005*end],[0.039,0.039,0.006])
      for(const phase of [0,Math.PI])grid(blue,14,3,(around,ratio)=>[badge[0]+0.034*ratio*Math.cos(around*Math.PI/2+phase),badge[1]+0.034*ratio*Math.sin(around*Math.PI/2+phase),badge[2]+0.012*end])
    }
  }
  for(const side of [-1,1]){
    const window=(along,ratio)=>pillar(side,...windowUV(along,ratio),config.low?0.008:0)
    grid(glass,83,27,window);border(black,0.011,window,68,25)
    trim(wagon?smoke:black,0.007,along=>window(along,1),66)
    for(const [depth,offset,width] of wagon?[[0.277,0.074,0.092],[1.143,0.13,0.097]]:[[0.274,0.052,0.093],[0.964,0.159,0.044]]){
      grid(black,7,23,(along,ratio)=>pillar(side,depth+offset*ratio+width*(along-0.5),mix(0.037,ratio>0.71&&depth>0.654?0.92:0.949,ratio),0.015))
    }
    trim(paint,0.016,along=>roof(side,mix(-0.897,wagon?2.018:1.838,along),0.99,0.004),65)
    trim(black,0.006,along=>roof(side,mix(-0.881,wagon?2.022:1.825,along),0.957,0.004),64)
    if(wagon)trim(carbon,0.016,along=>roof(side,mix(-0.049,1.922,along),0.878,0.007+0.027*wave(along)**0.412),52)
    mirror(side,pillar(side,-0.602,0.922),[side*(wagon?1.022:1.006),wagon?1.077:1.027,-0.511],1.021,wagon?silver:carbon)
    for(const edge of [-0.817,0.344,1.234]){
      trim(black,0.003,along=>{
        const depth=edge>1?edge-0.225*ease((0.793-along)*2.394):edge+0.016*wave(along)
        return wall(side,depth,mix(0.226,kit.deck(depth,1),along),0.004)
      },32)
      trim(black,0.003,ratio=>cap(side,edge,0.869+0.131*ratio,0.004),13)
    }
    trim(black,0.003,along=>wall(side,mix(-0.818,0.998,along),0.226,0.004),42)
    for(const depth of [0.096,0.936]){
      const level=kit.deck(depth,1)-0.052
      trim(black,0.016,along=>wall(side,depth+0.162*along,level,0.006),13)
      trim(paint,0.013,along=>wall(side,depth+0.161*along,level+0.009,0.014),13)
    }
    trim(black,0.0029,along=>cap(side,mix(nose,-0.836,along),0.473+0.206*along,0.004),43)
    if(!wagon){
      const kidney=(along,ratio,push=0)=>{
        const bevel=0.037*((1-ratio)**11+ratio**8)
        return face(-1,side*(0.024+bevel+along*(0.418-0.094*ratio+0.021*wave(ratio)-2*bevel)),0.157+ratio*0.548+0.012*wave(along)*(2*ratio-1),0.017+push)
      }
      duct(kidney,13,12,carbon,0.014)
      for(let slot=1;slot<=8;slot++)trim(smoke,0.007,along=>kidney(along,slot/9,0.011),18)
      const vent=(along,ratio)=>wall(side,-0.982+0.091*along+0.042*ratio,0.469+along*0.113+ratio*0.216,0.01)
      grid(inlet,17,9,vent);border(carbon,0.007,vent,15,8)
      trim(silver,0.007,along=>vent(along,0.743),13)
    }
    const head=(along,ratio,push=0)=>face(-1,side*((wagon?0.686:0.384)+(wagon?0.288:0.584)*along-0.021*ratio),0.537+0.066*along+ratio*(0.14-0.046*along)+0.019*along**8,0.011+push)
    grid(lens,44,12,head);border(black,0.008,head,38,12)
    if(wagon){
      trim(white,0.009,along=>head(along,0.718-0.403*ease(along*4.214),0.012),27)
      for(let bar=0;bar<7;bar++)trim(white,0.0047,ratio=>head(0.288+bar*0.09+0.029*ratio,0.451+0.382*ratio,0.013),6)
    }else{
      for(const offset of [0.073,0.519]){
        trim(white,0.009,along=>head(offset+0.361*along,0.191+0.456*(1-along)**6+0.116*along**6,0.011),19)
        grid(smoke,15,5,(along,ratio)=>head(offset+0.084+along*0.217,0.446+ratio*0.276,0.011))
      }
    }
    const intake=(along,ratio,push=0)=>{
      const start=wagon?0.682+0.084*ratio:0.493+0.067*ratio
      return face(-1,side*mix(start,0.951-0.041*ratio,along),0.169+0.049*along+ratio*(0.213+0.072*along),0.012+push)
    }
    duct(intake,14,8,carbon,0.012)
    for(const level of [0.281,0.584])trim(carbon,0.012,along=>intake(along,level,0.014),18)
    const tailLight=(along,ratio,push=0)=>face(1,side*((wagon?0.207:0.273)+(wagon?0.761:0.691)*along),0.718+0.042*along-0.033*wave(along)+ratio*(0.107+0.031*along),0.016+push)
    grid(shadow,41,12,tailLight);border(black,0.007,tailLight,36,13)
    trim(red,0.013,along=>tailLight(0.042+0.898*along,0.253+0.474*(1-along)**5,0.011),38)
    trim(red,0.008,along=>tailLight(0.27+0.672*along,0.807,0.012),29)
    if(wagon)for(let bar=0;bar<12;bar++)trim(red,0.005,ratio=>tailLight(0.263+bar*0.056+0.021*ratio,0.469+0.257*ratio,0.011),6)
    grid(carbon,32,11,(along,ratio)=>face(1,side*along,0.136+ratio*(0.224+0.053*along),0.017))
    trim(red,0.01,along=>face(1,side*(0.74+0.145*along),0.471+0.012*along,0.01),16)
    if(wagon){
      outlet(face(1,side*0.722,0.267,0.091),0.144,0.073,smoke)
      trim(black,0.004,along=>face(1,side*0.744,0.471+along*0.512,0.006),19)
    }else{
      for(const across of [0.481,0.658])outlet(face(1,side*across,0.227,0.091),0.067,0.067,smoke)
      const spoiler=(along,ratio)=>cap(side,tail-0.117+0.086*ratio,along*0.884,0.009+0.023*ratio)
      grid(carbon,37,7,spoiler);border(carbon,0.009,spoiler,32,8)
    }
    for(const across of [0.103,0.283])block(grate,face(1,side*across,0.213,-0.073),[0.017,0.168,0.253]).rotation.x=-0.188
  }
  const plate=(along,ratio)=>face(1,(along-0.5)*0.589,0.511+ratio*0.137,0.014)
  grid(black,23,8,plate);border(grate,0.007,plate)
  kit.showPlate(plate)
}
