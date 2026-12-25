// Ferrari 458 Italia, metres in body space. z is measured aft of the
// wheelbase midpoint. The end zones are fitted by sculpt.fitOverhang.
const clamp=x=>Math.max(0,Math.min(1,x))
const ease=x=>clamp(x)**2*(3-2*clamp(x))
const bell=x=>Math.exp(-x*x)
const mix=(a,b,t)=>a+(b-a)*t
const wave=t=>Math.sin(Math.PI*t)

// z, half-breadth, centre height, wing crest, shoulder roll, crest position.
// The first pair of arches carries the headlamps. On the rear pair the
// crest shifts inboard of the tyre to collect the gearbox cooling flow.
export const bodySections=[
  [-2.363,.753,.424,.445,.052,.755],[-2.312,.802,.477,.507,.063,.766],
  [-2.246,.849,.512,.573,.079,.772],[-2.139,.892,.545,.631,.089,.787],
  [-1.988,.930,.577,.699,.094,.796],[-1.804,.951,.616,.776,.102,.810],
  [-1.620,.958,.655,.829,.104,.822],[-1.416,.960,.688,.864,.094,.841],
  [-1.246,.959,.719,.868,.091,.842],[-1.048,.947,.752,.842,.103,.838],
  [-.876,.929,.766,.815,.113,.827],[-.641,.914,.770,.790,.118,.815],
  [-.290,.903,.776,.789,.115,.806],[.042,.902,.791,.802,.128,.811],
  [.296,.908,.807,.824,.131,.822],[.517,.924,.827,.858,.119,.820],
  [.733,.943,.844,.907,.102,.802],[.976,.956,.851,.942,.087,.795],
  [1.197,.962,.854,.944,.091,.785],[1.397,.964,.847,.926,.087,.781],
  [1.602,.962,.834,.896,.079,.789],[1.794,.952,.829,.878,.074,.809],
  [1.963,.925,.837,.869,.081,.841],[2.077,.892,.853,.857,.087,.866],
  [2.149,.874,.861,.840,.089,.888]
]

// z, screen centre height, window half-breadth, roll, longitudinal sweep.
// At the screen foot the corners move aft toward the A-posts. The hood
// cap and the wiper rig consume exactly the same station system.
export const glassSections=[
  [-1.226,.714,.681,.006,.241],[-1.151,.755,.686,.008,.246],
  [-1.004,.831,.664,.021,.202],[-.791,.939,.626,.034,.144],
  [-.551,1.057,.592,.045,.094],[-.366,1.137,.566,.051,.059],
  [-.225,1.177,.552,.053,.041],[-.071,1.201,.546,.055,.023],
  [.138,1.213,.551,.055,.008],[.351,1.201,.553,.048,-.006],
  [.531,1.176,.551,.033,-.013],[.671,1.146,.545,.019,-.019],
  [.919,1.086,.533,.016,-.026],[1.174,1.020,.514,.017,-.032],
  [1.405,.968,.482,.020,-.041],[1.647,.921,.455,.016,-.048],
  [1.796,.892,.425,.014,-.057],[1.901,.869,.404,.013,-.058],
  [2.062,.837,.367,.010,-.047]
]

// Cache the slopes once. The monotone harmonic mean avoids unwanted
// extrema near the roof apex or at the widest part of the rear wing.
export function table(rows){
  const last=rows.length-1
  const slope=rows.map((row,i)=>row.map((_,col)=>{
    const a=rows[Math.max(0,i-1)],b=rows[Math.min(last,i+1)]
    if(!i||i===last)return (b[col]-a[col])/(b[0]-a[0])
    const l=row[0]-a[0],r=b[0]-row[0]
    const left=(row[col]-a[col])/l,right=(b[col]-row[col])/r
    return left*right<=0?0:3*(l+r)/((l+2*r)/left+(2*l+r)/right)
  }))
  return (z,col)=>{
    let i=0,end=last
    while(end-i>1){
      const mid=(i+end)>>1
      if(z>rows[mid][0])i=mid
      else end=mid
    }
    const a=rows[i],b=rows[i+1],span=b[0]-a[0],t=clamp((z-a[0])/span)
    return mix(a[col],b[col],ease(t))+span*t*(1-t)*mix(slope[i][col],-slope[i+1][col],t)
  }
}
const body=table(bodySections),glass=table(glassSections)
export const halfWidth=z=>body(z,1)
export function sweep(z,t){
  const nose=ease((-z-1.744)/.619),tail=ease((z-1.719)/.430)
  return z+(.136*nose-.084*tail)*t**2+(.092*nose-.077*tail)*t**8
}

// The headlight outline is defined in plan. Both the paint depression
// and the separate optical carrier use this one family of sections.
const lamps=table([
  [0,.667,.681],[.043,.648,.734],[.109,.643,.786],[.201,.642,.820],
  [.266,.652,.835],[.346,.705,.842],[.450,.777,.850],[.594,.810,.869],
  [.777,.829,.888],[.923,.842,.903],[1,.847,.908]
])
export const lampStart=-2.313,lampSpan=.836
export function lampUV(u,v){
  const taper=.055*(1-u)**8*(1-v)**2-.041*u**6*v
  return [lampStart+lampSpan*u+taper,mix(lamps(u,1),lamps(u,2),v)]
}
export function deckLevel(z,t){
  const hood=body(z,2),wing=body(z,3),crest=body(z,5)
  const shoulder=ease((t-.394)/(crest-.394))
  const radius=clamp((t-crest)/(1-crest))
  const roll=1-Math.sqrt(1-radius*radius)
  let level=mix(hood,wing,shoulder)-body(z,4)*roll-.005*t*t
  if(z<-.775){
    const ridge=.411+.224*ease((z+2.296)/1.273)
    const k=ease((-z-.775)/.434)*ease((z+2.342)/.16)
    level+=k*(.012*bell((t-ridge)/.058)-.007*bell((t-ridge+.052)/.056))
    if(z>lampStart&&z<lampStart+lampSpan&&t>.61){
      const u=(z-lampStart)/lampSpan
      const v=(t-lamps(u,1))/(lamps(u,2)-lamps(u,1))
      level-=(.026+.018*bell((u-.235)/.134))*ease((u-.055)/.169)*ease((.96-u)/.127)*ease((v-.069)/.235)*ease((.931-v)/.235)
    }
  }else if(z>.447){
    const line=.778-.175*ease((z-.718)/1.161)
    const k=ease((z-.447)/.649)*ease((2.132-z)/.234)
    level+=k*(.015*bell((t-line)/.068)-.026*bell((t-line+.088)/.119))
  }
  return level
}
export const top=(side,z,t,rise=0)=>[side*t*halfWidth(z),deckLevel(z,t)+rise,sweep(z,t)]
export const belt=z=>deckLevel(z,1)
export const cowl=-.814,firewall=.636,floor=.108,nose=-2.363,tail=2.149
export const frontGlass=-1.151,header=-.215,roofEnd=.579,engineFront=.635,engineBack=1.821
export const opening=z=>.839*ease((z-cowl+.101)/.101)*ease((firewall+.081-z)/.081)

export function flank(side,z,y,push=0){
  const drop=clamp((belt(z)-y)/(belt(z)-floor)),wheel=bell((Math.abs(z)-1.325)/.415)
  const rear=ease((z-1.719)/.431),front=ease((-z-1.707)/.656)
  const roll=drop**4*(.073*rear+.031*front)
  // The swage starts on the front wing, peaks near the mirror and then
  // fades below the rear haunch. There is no intake cut in the door.
  const line=.638+.041*bell((z+.569)/.443)-.092*ease((z+.322)/1.313)
  const body=ease((z+1.116)/.232)*ease((1.088-z)/.523)
  const ridge=body*(.013*bell((y-line)/.03)-.025*bell((y-line+.061)/.091))
  const waist=.043*bell((z+.119)/.86)*bell((y-.383-.024*z)/.225)
  const keel=.012*bell((y-.238-.039*z)/.033)*body
  const scoop=.027*bell((z-.64-.21*(y-.53))/.237)*bell((y-.50)/.145)
  const tuck=.039*drop**2-.018*wheel*drop**2+.026*ease((drop-.799)/.201)*(1-wheel)
  const width=halfWidth(z)+ease(drop*6)*(ridge-waist+keel-scoop)-tuck-roll
  return [side*(width+push),y+roll*.693,sweep(z,1)+roll*(front-rear)]
}

export function roof(side,z,t,lift=0){
  const crease=.0033*bell((t-.524)/.067)*ease((z+.219)/.132)*ease((.578-z)/.116)
  const roll=glass(z,3)*(.633*t*t+.367*t**6)
  return [side*t*glass(z,2),glass(z,1)-roll+crease+lift,z+glass(z,4)*t*t]
}
export const reach=z=>.839-.083*ease((z-.628)/1.194)
export function pillar(side,z,t,push=0){
  const edge=roof(side,z,1),sill=top(side,edge[2],reach(z))
  const bulge=wave(t),hip=ease((z-.508)/.505)*ease((2.055-z)/.342)
  const crest=bell((z-1.202)/.547)*bell((t-.31)/.203)
  const x=mix(edge[0],sill[0],t)+side*(push+.016*bulge)
  const y=mix(edge[1],sill[1],t)+bulge*(.013+.068*crest)
  // Blend the buttress smoothly down into the rear wing, tangent to the
  // bonnet surface at the last section of the side window surround.
  if(hip<=0||t<=.63)return [x,y,edge[2]]
  const a=reach(z),span=halfWidth(edge[2])
  const slope=(deckLevel(edge[2],a+.002)-deckLevel(edge[2],a-.002))/(.004*span)
  const run=Math.abs(sill[0]-edge[0])-.016*Math.PI
  const correction=slope*run-(sill[1]-edge[1])+.013*Math.PI
  return [x,y+hip*correction*(t-1)*((t-.63)/.37)**2,edge[2]]
}
export function windowUV(along,t){
  const front=-.101-.954*t+.043*t**14-.085*wave(t)
  const back=.411+.487*Math.sin(1.51*t)-.069*t**10
  const z=mix(front,back,along)
  const upper=.062+.034*bell((z-.386)/.297)+.033*ease((-z-.214)/.521)
  const lower=.941-.129*ease((z-.412)/.492)-.08*ease((-z-.255)/.549)
  return [z,mix(upper,lower,t)]
}
