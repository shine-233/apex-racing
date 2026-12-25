// Bridge-local metres, measured from the existing Aremberg deck in the model.
// Keep the barrier inside the fascia and the road under the deck untouched.
const edge=24.69, deckTop=7.785, line=5.24
const zinc=0xb3b9b7, frame=0x788487, joint=0x657076, cap=0xc0c6bf
const bays=30

export function addArembergDeckRail({box,detail},side){
  const z=side*line
  const at=i=>-edge+2*edge*i/bays
  for(let i=0;i<=bays;i++){
    const x=at(i)
    // The plate rests on the concrete kerb. The hollow post's cap and foot
    // project slightly in close view, so the post reads separately from it.
    box(x,deckTop+.018,z,.205,.036,.245,joint)
    box(x,deckTop+.54,z,.081,1.08,.081,frame)
    if(detail){
      box(x,deckTop+1.08,z,.094,.022,.094,cap)
      for(const dx of [-.065,.065])for(const dz of [-.078,.078]){
        box(x+dx,deckTop+.045,z+dz,.024,.018,.024,zinc)
      }
    }
  }
  const rails=detail?[[.32,.053],[.653,.058],[1.041,.078]]:[[.52,.062],[1.041,.078]]
  // Bars are fixed on the deck side of the posts. The rail face overlaps
  // each post by 5–18 mm, depending on the rail section thickness.
  const face=z-side*.062
  for(const [height,size] of rails){
    const y=deckTop+height
    if(!detail){box(0,y,face,2*edge,size,size,zinc);continue}
    // Expansion sleeves cover 8 mm openings at six-bay intervals.
    for(let i=0;i<bays;i+=6){
      const a=at(i)+(i ? .004 : 0),b=at(i+6)-(i+6<bays ? .004 : 0)
      box((a+b)/2,y,face,b-a,size,size,zinc)
      if(i)box(at(i),y,face,.18,size+.014,size+.014,joint)
    }
    for(const sign of [-1,1])box(sign*edge,y,face,.026,size+.008,size+.008,cap)
  }
}
