export const clamp=value=>Math.max(0,Math.min(1,value))
export const mix=(start,end,ratio)=>start+(end-start)*ratio
export const ease=value=>clamp(value)**2*(3-2*clamp(value))
export const bell=value=>Math.exp(-value*value)

export const stations=[
  [-2.222,0.831,0.485,0.523,0.074],[-2.111,0.877,0.527,0.585,0.078],
  [-1.957,0.906,0.574,0.698,0.088],[-1.779,0.919,0.615,0.797,0.103],
  [-1.520,0.929,0.655,0.854,0.096],[-1.229,0.932,0.698,0.878,0.084],
  [-0.954,0.918,0.744,0.851,0.083],[-0.773,0.894,0.762,0.820,0.079],
  [-0.443,0.877,0.783,0.809,0.072],[-0.055,0.873,0.788,0.814,0.086],
  [0.347,0.884,0.797,0.819,0.087],[0.668,0.914,0.814,0.851,0.101],
  [0.942,0.939,0.820,0.883,0.104],[1.229,0.946,0.836,0.907,0.103],
  [1.506,0.936,0.842,0.897,0.111],[1.812,0.920,0.833,0.874,0.116],
  [2.040,0.892,0.833,0.843,0.106],[2.213,0.853,0.828,0.816,0.101],
  [2.268,0.818,0.823,0.803,0.097]
]

export function section(rows,depth,field){
  let index=0
  while(index<rows.length-2&&depth>rows[index+1][0])index++
  const prior=rows[Math.max(0,index-1)],start=rows[index],end=rows[index+1],after=rows[Math.min(index+2,rows.length-1)]
  const span=end[0]-start[0],ratio=clamp((depth-start[0])/span)
  const slopeStart=(end[field]-prior[field])/(end[0]-prior[0])*span
  const slopeEnd=(after[field]-start[field])/(after[0]-start[0])*span
  return mix(start[field],end[field],ease(ratio))+ratio*(1-ratio)*mix(slopeStart,-slopeEnd,ratio)
}
const profile=(depth,field)=>section(stations,depth,field)
export const widthAt=depth=>profile(depth,1)
const lensRadius=(depth,position)=>{
  const horizontal=position-0.687,vertical=depth+1.946
  return Math.hypot((0.166*horizontal-0.021*vertical)/0.021474,(0.134*vertical-0.037*horizontal)/0.021474)
}
export const hood=(depth,ratio,rs=false)=>{
  const center=profile(depth,2),shoulder=profile(depth,3)
  const blend=ease((ratio-0.335)/0.468)
  const roll=1-Math.sqrt(Math.max(0,1-clamp((ratio-0.765)/0.235)**2))
  const distance=depth<-1.628?lensRadius(depth,widthAt(depth)*ratio):5
  const socket=0.007*bell((distance-1.139)*7)-0.027*ease((1.036-distance)*4.8)
  const noseBend=0.026*ease((-depth-2.114)/0.108)
  const panel=mix(center,shoulder,blend)-roll*profile(depth,4)-0.013*ratio**2+0.009*bell((ratio-0.465)*24)*bell((depth+1.59)*2.9)+socket-noseBend
  if(!rs||depth<=.18||depth>=1.88||ratio<.53)return panel
  // Carry the quarter window into the broad RS haunch, then turn down
  // outside the crest. Leave the rear glass, engine lid and wing seats put.
  const hip=ease((depth-.18)/.78)*ease((1.88-depth)/.73)
  const crest=.833-.037*ease((depth-.66)/.78)
  return panel+hip*(.017*ease((ratio-.53)/.316)+.011*bell((ratio-crest)/.081)+.018*roll)
}

// The rear quarter opening is a pressure duct. Describe it in the side
// elevation so the pressed recess and its rolled rim share a boundary.
const ventCenter=t=>.722+t*(.161-.037*(1-t))
const ventBreadth=t=>.035+.027*t
const ventBottom=.533,ventRise=.229
export function quarterPoint(angle,radius){
  const y=radius*Math.sin(angle),t=.5+.5*y
  const x=radius*Math.cos(angle)*Math.sqrt(1+y*y+y**4)
  return [ventCenter(t)+x*ventBreadth(t),ventBottom+ventRise*t]
}

export function quarterInset(depth,level){
  if(depth<.628||depth>1.005||level<.504||level>.803)return 0
  const t=(level-ventBottom)/ventRise
  const x=(depth-ventCenter(t))/ventBreadth(t),y=2*t-1
  // x²+y⁶ is exactly one on the port perimeter. The depression must
  // disappear inside the 1.17 painted return, including at the waist.
  return .029*ease((1.348-x*x-y**6)/.91)
}

// Keep the relief behind the vertical blades clear of the arch hem and the
// lower sill. Both the door skin and the inset use this same local profile.
export function archInset(offset,height,rear){
  if(offset<=.025||offset>=.215||height<=.161||height>=.588)return 0
  const bottom=rear?.161:.181,top=rear?.559:.578
  const exit=rear?.201:.156
  const z=offset+.015*ease((height-.29)/.278)
  const along=ease((offset-.025)/.036)*ease((exit-z)/.047)
  const up=ease((height-bottom)/.062)*ease((top-height)/.064)
  return (rear?.035:.026)*along*up
}

export function rsFlank(depth,level,drop,bulge){
  const along=bell((depth+.045)/.811)
  const tuck=ease((drop-.317)/.658)
  const door=along*ease(drop*5.2)
  const lower=.031*tuck*along+.035*bell((level-.33-.04*depth)/.168)*door
  const rocker=.025*ease((drop-.812)*5.32)*(1-bulge)
  const sill=.012*bell((level-.208)/.041)*door
  // The crease starts above each extraction duct. The narrow highlight
  // rolls over a long, softer hollow, as on the moulded CFRP door skin.
  const crease=.625+.048*depth-.017*depth*depth
  const flow=ease((depth+1.051)/.242)*ease((.209-depth)/.674)
  const bevel=flow*(.010*bell((level-crease)/.023)-.030*bell((level-crease+.048)/.063))
  const tail=ease((depth-1.449)/.219)*ease((2.266-depth)/.332)
  const kick=level-.583-.051*(depth-1.636)
  const returnLip=tail*(.008*bell(kick/.023)-.031*bell((kick+.055)/.079))
  const scoop=.028*bell((depth-.649-.18*(level-.574))/.179)*bell((level-.55)/.168)
  return widthAt(depth)-.041*drop**2+.025*bulge*drop-lower-rocker+sill+
    ease(drop*8)*(bevel+returnLip-scoop)
}

export const cabinDepth=(depth,ratio)=>depth+ratio**2*(0.183*bell((depth+0.947)*2.2)-0.067*bell((depth-1.572)*2.63))
export const rearPost=ratio=>.596-.103*ratio
export const rearJoint=(depth,drop)=>depth+.031*Math.sin(drop*Math.PI)-.248*drop*drop
const rearStart=cabinDepth(rearPost(1),1)+.042
const edge=Array.from({length:43},(_,index)=>{
  const drop=index/42,depth=rearJoint(rearStart,drop)
  // Only the RS has a carbon door. Its seam starts on the raised haunch.
  return [depth,mix(hood(depth,1,true),.177,drop)]
})

function rearBoundary(height){
  let first=0,last=edge.length-1
  while(last-first>1){
    const middle=(first+last)>>1
    if(height<edge[middle][1])first=middle
    else last=middle
  }
  const high=edge[first],low=edge[last]
  return mix(high[0],low[0],clamp((high[1]-height)/(high[1]-low[1])))
}

export function gt3Carbon(lateral,level,depth,rs){
  const bonnet=depth>=-2.175&&depth<=-.87&&lateral<.40+.144*(depth+2.175)&&level>.49&&level<.865
  if(bonnet)return 1
  if(!rs)return 0
  const fender=depth>=-1.99&&depth<=-.71&&lateral>.57&&level>.45&&level<.93
  const roof=depth>=-.21&&depth<=.75&&level>1.16&&lateral<.58
  if(fender||roof)return 1
  if(level>=.177&&level<=.875&&depth>=-1.59&&depth<.648&&lateral>.72)return clamp(.5+(rearBoundary(level)-depth)/.22)
  return 0
}
