import {coachkit,mix,hump,wave,ease,steel,coupeCabin} from './coachkit.js'

const body=[
  [-2.194,0.791,0.623,0.627,0.077],[-2.103,0.846,0.652,0.691,0.081],[-1.865,0.896,0.675,0.782,0.085],
  [-1.549,0.925,0.714,0.855,0.081],[-1.211,0.929,0.777,0.879,0.076],[-0.937,0.904,0.815,0.831,0.071],
  [-0.606,0.877,0.842,0.831,0.071],[-0.123,0.868,0.823,0.838,0.072],[0.385,0.878,0.827,0.874,0.081],
  [0.791,0.911,0.854,0.952,0.088],[1.229,0.932,0.911,1.001,0.095],[1.578,0.915,0.925,0.983,0.101],
  [1.918,0.89,0.954,0.942,0.09],[2.116,0.842,1.024,0.907,0.092],[2.182,0.786,1.013,0.863,0.091]
]
const canopy=[
  [-0.842,0.812,0.675],[-0.614,0.934,0.657],[-0.229,1.152,0.599],[-0.018,1.241,0.565],[0.163,1.271,0.548],
  [0.396,1.279,0.549],[0.61,1.263,0.536],[0.888,1.215,0.522],[1.219,1.112,0.516],[1.567,0.999,0.519],[1.817,0.919,0.535]
]
const windowUV=(along,ratio)=>[mix(0.014-0.667*ratio+0.03*ratio**10,0.639+0.555*ratio-0.124*ratio**5,along),mix(0.051,0.953-0.334*along**6,ratio)]
const cowl=-0.484,divider=0.809
export function supra(config){
  const {paint,black,glass,silver,red,white,low}=config
  const kit=coachkit(config,{body,front:0.209,back:0.149,floor:0.124,
    opening:depth=>low?0:0.877*ease((depth-cowl+0.08)/0.08)*ease((divider-depth+0.088)/0.088),
    glazing:{windowUV,columns:68,rows:26,color:0x223649,opacity:0.384,metalness:0.368,roughness:0.095},
    roofShape:(depth,ratio)=>(0.02*hump((ratio-0.514)*4)-0.038*hump(ratio*3.9))*ease((depth+0.058)*5)*ease((1.086-depth)*4),
    crease:(depth,ratio)=>0.015*hump((ratio-0.172-(depth+2.183)*0.29)*26)*hump((depth+1.511)/0.691)-0.016*hump((ratio-0.517)*12)*hump((depth+1.258)/0.697),
    scallop:(depth,level)=>hump(depth/0.866)*(0.027*hump((level-0.319-0.192*depth)*11)-0.051*hump((level-0.436-0.107*depth)*6)),
    fascia:(end,level,ratio)=>end<0?0.076*hump(ratio*3.451)-0.024*hump((level-0.299)*7):0.027*hump((level-0.465)*9)-0.052*hump((level-0.754)*8)
  })
  const {carbon,inlet,lens,grate,grid,trim,oval,block,border,duct,outlet,cap,wall,face,mirror,cabin,nose}=kit
  const {roof,pillar}=cabin(canopy,[[-0.842,-0.761,black],[-0.761,-0.048,glass],[-0.048,-0.009,black],[-0.009,0.823,paint],[0.823,0.849,black],[0.849,1.697,glass],[1.697,1.817,paint]],depth=>0.154*hump((depth+0.794)*2.406)-0.149*hump((depth-1.399)*1.946),depth=>0.877-0.117*ease((depth-0.766)/0.839),0.05)
  if(!low)coupeCabin(kit,{roof,pillar,black,white,silver,cowl,divider,seatDepth:0.287,center:0.342,height:1.122,dashLevel:0.764,frontHeader:-0.032,rearHeader:0.862,rearEnd:1.631,digital:true,accent:steel(0x871c23,0.067,0.537)})
  const grille=(along,ratio,push=0)=>face(-1,(along*2-1)*(0.552-0.167*ratio-0.018*wave(ratio)),0.147+0.276*ratio-0.011*wave(along),0.012+push)
  duct(grille,37,9,carbon,0.013)
  const crest=face(-1,0,0.546,0.013)
  oval(black,crest,[0.053,0.036,0.011])
  for(const [wide,high] of [[0.051,0.033],[0.015,0.03],[0.042,0.013]])trim(silver,0.0029,around=>[wide*Math.cos(2*Math.PI*around),0.546+high*Math.sin(2*Math.PI*around),crest[2]-0.012],27)
  for(const side of [-1,1]){
    const window=(along,ratio)=>pillar(side,...windowUV(along,ratio),low?0.008:0)
    grid(glass,68,26,window);border(black,0.014,window,53,24)
    trim(black,0.021,along=>roof(side,mix(-0.823,0.787,along),0.986,0.003),47)
    trim(paint,0.017,along=>roof(side,mix(0.769,1.68,along),0.988,0.005),35)
    trim(black,0.009,ratio=>pillar(side,0.649+0.151*ratio,0.102+0.726*ratio,0.016),21)
    mirror(side,pillar(side,-0.359,0.951),[side*0.976,0.922,-0.337],0.964,carbon)
    trim(black,0.003,along=>wall(side,-0.607+0.087*along,0.207+0.542*along,0.004),28)
    trim(black,0.003,along=>wall(side,mix(-0.609,0.205,along),0.207,0.005),28)
    const scoop=(along,ratio)=>wall(side,0.183+0.409*along+ratio*(0.184-0.112*along),0.207+0.56*along-0.017*ratio,0.008)
    grid(inlet,37,9,scoop);border(carbon,0.006,scoop,34,9)
    trim(paint,0.022,along=>scoop(along,0.06),39)
    trim(black,0.014,along=>wall(side,0.412+0.15*along,0.74,0.009),13)
    trim(paint,0.011,along=>wall(side,0.426+0.125*along,0.745,0.012),13)
    trim(black,0.003,along=>cap(side,mix(nose,-0.806,along),0.391+0.299*along,0.004),46)
    const hood=(along,ratio)=>cap(side,-1.209+0.422*along,0.817+0.094*along+ratio*(0.021+0.027*wave(along)),0.005)
    grid(inlet,27,7,hood);border(carbon,0.004,hood,26,8)
    const light=(along,ratio,raise=0)=>cap(side,nose+0.014+0.294*along**1.59+ratio*(0.149-0.107*along),0.349+0.569*along+ratio*0.051,0.006+raise)
    grid(lens,39,15,light);border(black,0.007,light,34,11)
    for(let lamp=0;lamp<6;lamp++){
      const unit=(along,ratio)=>light(0.087+lamp*0.126+along*0.102,0.244+0.471*ratio,0.011)
      grid(white,8,4,unit);border(silver,0.0025,unit,8,4)
    }
    trim(white,0.007,along=>light(0.038+along*0.907,0.089+0.406*(1-along)**8,0.011),34)
    const intake=(along,ratio,push=0)=>face(-1,side*(0.699+0.242*along-0.193*ratio+0.113*along*ratio),0.174+0.052*along+ratio*(0.276+0.017*along),0.012+push)
    duct(intake,11,9,carbon,0.011)
    trim(carbon,0.01,along=>intake(along,0.418,0.014),18)
    const rear=(along,ratio,push=0)=>face(1,side*(0.278+0.701*along),0.639+0.075*wave(along)+ratio*(0.122-0.086*along**6),0.015+push)
    grid(lens,39,11,rear);border(black,0.007,rear,34,11)
    trim(red,0.013,along=>rear(0.051+0.896*along,0.231+0.478*along**2,0.01),36)
    trim(red,0.009,along=>rear(0.055+0.623*along,0.667,0.012),29)
    trim(red,0.011,ratio=>rear(0.056,0.214+0.448*ratio,0.01),9)
    const slit=(along,ratio)=>face(1,side*(0.868+along*0.087+0.021*ratio),0.32+ratio*0.312,0.012)
    grid(inlet,11,25,slit);border(carbon,0.007,slit,11,21)
    grid(carbon,36,12,(along,ratio)=>face(1,side*along,0.129+ratio*(0.211+0.056*wave(along)),0.016))
    outlet(face(1,side*0.728,0.226,0.089),0.082,0.076)
    for(const across of [0.186,0.393,0.508])block(grate,face(1,side*across,0.205,-0.079),[0.013,0.154,0.276]).rotation.x=-0.23
    trim(black,0.003,along=>cap(side,1.642+0.516*along,0.697-0.056*along,0.003),25)
  }
  const plate=(along,ratio)=>face(1,(along-0.5)*0.612,0.448+ratio*0.141,0.017)
  grid(black,29,8,plate);border(carbon,0.007,plate)
  kit.showPlate(plate)
  block(red,face(1,0,0.239,0.029),[0.097,0.049,0.016])
}
