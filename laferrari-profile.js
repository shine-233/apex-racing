// Ferrari LaFerrari F150, metres in body coordinates.
// z is measured from the midpoint between the two axles. The first and last
// body stations are intentionally outside the wheel arches so Blender and the
// runtime sculpt pass can fit the front and rear overhangs independently.
export const clamp=value=>Math.max(0,Math.min(1,value))
export const mix=(start,end,ratio)=>start+(end-start)*ratio
export const ease=value=>clamp(value)**2*(3-2*clamp(value))
export const bell=value=>Math.exp(-value*value)
export const wave=ratio=>Math.sin(Math.PI*ratio)

// z, half breadth, centre height, wing crest, shoulder roll, crest position.
// The sixth field marks the visual ridge position for offline body exporters.
// coachkit consumes the first five fields and leaves the ridge to deckLevel.
export const bodySections=[
  [-2.351,.816,.389,.465,.044,.748],[-2.285,.865,.425,.529,.056,.758],
  [-2.143,.904,.476,.607,.063,.768],[-1.955,.949,.521,.712,.068,.777],
  [-1.702,.979,.576,.806,.068,.792],[-1.495,.988,.618,.843,.071,.804],
  [-1.325,.989,.648,.852,.072,.812],[-1.092,.983,.684,.832,.071,.821],
  [-.905,.968,.704,.792,.068,.829],[-.708,.937,.718,.758,.066,.834],
  [-.353,.894,.728,.734,.062,.839],[.027,.873,.735,.738,.065,.842],
  [.274,.879,.743,.749,.068,.839],[.558,.911,.754,.79,.069,.832],
  [.813,.952,.774,.838,.068,.824],[1.076,.987,.787,.883,.075,.817],
  [1.325,.996,.801,.907,.081,.812],[1.599,.989,.815,.922,.087,.81],
  [1.853,.979,.821,.907,.087,.807],[2.062,.958,.826,.866,.079,.804],
  [2.239,.933,.816,.84,.071,.8],[2.351,.906,.806,.827,.064,.796]
]

// z, canopy height, canopy half breadth, roof roll, glass sweep.
export const canopySections=[
  [-1.25,.645,.669,.006,.011],[-1.116,.726,.651,.009,.014],
  [-.919,.828,.625,.018,.019],[-.689,.946,.581,.028,.022],
  [-.478,1.033,.551,.038,.021],[-.306,1.085,.532,.045,.018],
  [-.12,1.11,.524,.051,.013],[.054,1.116,.523,.053,.008],
  [.246,1.106,.53,.052,.002],[.426,1.079,.538,.047,-.005],
  [.623,1.035,.54,.039,-.011],[.892,.978,.538,.029,-.018],
  [1.179,.928,.518,.022,-.024],[1.457,.879,.494,.017,-.031],
  [1.671,.838,.469,.014,-.036],[1.841,.804,.442,.012,-.04]
]

// Compatibility aliases used by the GLB source scripts.
export const stations=bodySections
export const canopy=canopySections

export function table(rows){
  const last=rows.length-1
  const slopes=rows.map((row,index)=>row.map((_,column)=>{
    const before=rows[Math.max(0,index-1)],after=rows[Math.min(last,index+1)]
    if(!index||index===last)return (after[column]-before[column])/(after[0]-before[0])
    const left=row[0]-before[0],right=after[0]-row[0]
    const slopeLeft=(row[column]-before[column])/left
    const slopeRight=(after[column]-row[column])/right
    return slopeLeft*slopeRight<=0?0:3*(left+right)/((left+2*right)/slopeLeft+(2*left+right)/slopeRight)
  }))
  return (z,column)=>{
    let index=0
    while(index<last-1&&z>rows[index+1][0])index++
    const start=rows[index],end=rows[index+1],span=end[0]-start[0]
    const ratio=clamp((z-start[0])/span)
    return mix(start[column],end[column],ease(ratio))+span*ratio*(1-ratio)*
      mix(slopes[index][column],-slopes[index+1][column],ratio)
  }
}

const body=table(bodySections), canopyTable=table(canopySections)
export const halfWidth=z=>body(z,1)
export const bodyHeight=z=>body(z,2)
export const wingHeight=z=>body(z,3)
export const shoulderRoll=z=>body(z,4)
export const crestPosition=z=>body(z,5)

export const nose=bodySections[0][0]
export const tail=bodySections.at(-1)[0]
export const floor=.112
export const cowl=-.888
export const rearWall=.552
export const reach=z=>.889-.225*ease((z-.501)/.878)

export function crease(z,w){
  const noseFlow=ease((-z-.986)/.431)
  const ridge=.077+.277*(z+2.351)
  const shoulder=bell((z-1.419)/.617)
  return noseFlow*(.022*bell((w-ridge)*18)-.036*bell((w-ridge-.092)*8))+
    shoulder*(.019*bell((w-.825)*13)-.03*bell((w-.618)*13))
}

export function scallop(z,y){
  const sideFlow=bell((z-.028)/.773)
  return sideFlow*(-.089*bell((y-.392-.167*z)*7.7)+.039*bell((y-.23-.103*z)*14))+
    .016*bell((y-.585-.066*z)*20)*bell((z+.192)/.605)
}

export function fascia(end,y,w){
  if(end<0)return .042*bell(w*9)-.087*bell((y-.237)*10)*bell((w-.46)*2.94)+.014*bell((y-.341)*24)
  return -.086*bell((y-.588)*10)-.086*ease((.398-y)/.187)+.019*bell((y-.416)*18)
}

// Coachwork deck. t is zero at the centre ridge and one at the shoulder.
export function deckLevel(z,t){
  const drop=1-Math.sqrt(1-clamp((t-.791)/.209)**2)
  return mix(body(z,2),body(z,3),ease((t-.345)/.464))-drop*body(z,4)+crease(z,t)
}
export const belt=z=>deckLevel(z,1)
export function sweep(z,t){
  const noseBend=.301*ease((nose+.619-z)/.619)
  const rearBend=.182*ease((z-tail+.472)/.472)
  return z+(noseBend-rearBend)*(.57*t**2+.43*t**8)
}
export const top=(side,z,t,lift=0)=>[side*t*halfWidth(z),deckLevel(z,t)+lift,sweep(z,t)]

// Raw canopy and pillar samples. The runtime cabin helper adds its own glass
// edge curvature. Offline exporters can use these functions as-is.
export function roof(side,z,t,lift=0){
  const width=canopyTable(z,2),height=canopyTable(z,1),roll=canopyTable(z,3),offset=canopyTable(z,4)
  return [side*t*width,height-roll*(.65*t*t+.35*t**8)+lift,z+offset*t*t]
}
export function pillar(side,z,t,push=0){
  const crown=roof(side,z,1),sill=top(side,crown[2],reach(z)),bulge=wave(t)
  return [mix(crown[0],sill[0],t)+side*(push+.023*bulge),
    mix(crown[1],sill[1],t)+.013*bulge,crown[2]]
}

export function windowUV(along,t){
  const front=-.26-.82*t+.047*t**9
  const back=.329+.445*t-.112*t**7
  const z=mix(front,back,along)
  return [z,mix(.062+.025*along**5,.928-.165*along**6,t)]
}

// Parametric lamp strip in front-side coordinates. side is applied by callers.
export const lampStart=-2.227
export const lampSpan=.817
export function lampUV(along,t){
  const z=lampStart+lampSpan*along+.062*t*along**2+.029*(1-along)**6*(2*t-1)**2
  const center=.694+.163*ease(along*1.757)+.022*along
  const width=.05+.147*bell((along-.153)*4.549)+.029*wave(along)
  return [z,center+width*(t-.5)]
}

// Side elevation of the visible outer surface. The intake mouth in
// laferrari.js uses a separate recessed projection, while this helper gives
// Blender a stable skin boundary for the surrounding door and sill.
export function flank(side,z,y,push=0){
  const drop=clamp((belt(z)-y)/(belt(z)-floor))
  const wheel=bell((Math.abs(z)-1.325)/.415)
  const front=ease((-z-1.707)/.656),rear=ease((z-1.719)/.431)
  const roll=drop**4*(.073*rear+.031*front)
  const line=.638+.041*bell((z+.569)/.443)-.092*ease((z+.322)/1.313)
  const bodyFlow=ease((z+1.116)/.232)*ease((1.088-z)/.523)
  const ridge=bodyFlow*(.013*bell((y-line)/.03)-.025*bell((y-line+.061)/.091))
  const waist=.043*bell((z+.119)/.86)*bell((y-.383-.024*z)/.225)
  const keel=.012*bell((y-.238-.039*z)/.033)*bodyFlow
  const scoop=.027*bell((z-.64-.21*(y-.53))/.237)*bell((y-.50)/.145)
  const tuck=.039*drop**2-.018*wheel*drop**2+.026*ease((drop-.799)/.201)*(1-wheel)
  const width=halfWidth(z)+ease(drop*6)*(ridge-waist+keel-scoop)-tuck-roll
  return [side*(width+push),y+roll*.693,sweep(z,1)+roll*(front-rear)]
}

export const profile={
  id:28,name:'Ferrari LaFerrari',units:'metres',bodySections,canopySections,stations,
  nose,tail,floor,cowl,rearWall,reach,halfWidth,bodyHeight,wingHeight,deckLevel,
  sweep,top,roof,pillar,windowUV,lampUV,flank,crease,scallop,fascia
}
export default profile
