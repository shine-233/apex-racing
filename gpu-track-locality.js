// Morton order for opaque terrain only. Ribbons use moving index windows
// whose ordinal position along the route must never change. Sort centroids
// inside each region after vertex packing, before either renderer uploads.
function interleave(x){
  x=(x|(x<<4))&0x0f0f
  x=(x|(x<<2))&0x3333
  return (x|(x<<1))&0x5555
}

function projectedArea(indices,p){
  let total=0
  for(let start=0;start<indices.length;start+=192){
    let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity
    const end=Math.min(start+192,indices.length)
    for(let i=start;i<end;i++){
      const k=indices[i]*3,x=p[k],z=p[k+2]
      left=Math.min(left,x);right=Math.max(right,x)
      top=Math.min(top,z);bottom=Math.max(bottom,z)
    }
    total+=(right-left)*(bottom-top)
  }
  return total
}

export function localizeGround(tiles){
  if(!tiles.length)return
  // Mark only the final packed owner. r170 can bind this Float32 XYZ
  // attribute directly as storage without widening or copying its elements.
  tiles[0].attributes.position.trackGroundPositions=true
  let codes=new Uint16Array(0),scratch=new Uint32Array(0),sorted=new Uint32Array(0)
  const hist=new Uint32Array(256)
  function prefix(){
    let sum=0
    for(let i=0;i<hist.length;i++){
      const n=hist[i];hist[i]=sum;sum+=n
    }
  }
  for(const tile of tiles){
    const order=tile.index.array,n=order.length/3
    if(n<256||!Number.isInteger(n)||tile.groups.length||!tile.boundingBox)continue
    if(codes.length<n){
      const capacity=2**Math.ceil(Math.log2(n))
      codes=new Uint16Array(capacity);scratch=new Uint32Array(capacity);sorted=new Uint32Array(capacity*3)
    }
    const p=tile.attributes.position.array,{min,max}=tile.boundingBox
    const scale=255/(3*Math.max(.01,max.x-min.x,max.z-min.z))
    hist.fill(0)
    for(let i=0;i<n;i++){
      const a=3*order[i*3],b=3*order[i*3+1],c=3*order[i*3+2]
      const x=(p[a]+p[b]+p[c]-3*min.x)*scale
      const z=(p[a+2]+p[b+2]+p[c+2]-3*min.z)*scale
      codes[i]=interleave(x)|(interleave(z)<<1)
      hist[codes[i]&255]++
    }
    prefix()
    for(let i=0;i<n;i++)scratch[hist[codes[i]&255]++]=i
    hist.fill(0)
    for(let i=0;i<n;i++)hist[codes[i]>>8]++
    prefix()
    for(let i=0;i<n;i++){
      const src=scratch[i],dst=3*hist[codes[src]>>8]++
      sorted[dst]=order[3*src];sorted[dst+1]=order[3*src+1];sorted[dst+2]=order[3*src+2]
    }
    // Retain existing strips wherever they already give tighter boxes.
    const candidate=sorted.subarray(0,order.length)
    const before=projectedArea(order,p),after=projectedArea(candidate,p)
    if(after<before*.94){
      order.set(candidate)
      tile.userData.meshletAreaRatio=after/before
    }
  }
}
