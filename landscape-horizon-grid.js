const turn=2*Math.PI
const face=(a,b,c,indices,cursor)=>{
  indices[cursor]=a
  indices[cursor+1]=b
  indices[cursor+2]=c
  return cursor+3
}

// Remove samples with little vertical error across any of the three bands.
// Keep enough local coverage that flat stretches do not become long chords.
export function reduceHorizon(columns,slope){
  const previous=new Int32Array(columns),next=new Int32Array(columns),cost=new Float64Array(columns+1)
  // Store the least-cost sector of each subtree. The left child wins ties,
  // preserving the original first-index rule at the seam and on flat coasts.
  let leaves=1
  while(leaves<columns)leaves*=2
  const winner=new Int32Array(2*leaves)
  cost[columns]=Infinity
  winner.fill(columns,leaves+columns)
  function choose(node){
    const left=winner[node*2],right=winner[node*2+1]
    winner[node]=cost[left]<=cost[right]?left:right
  }
  function refresh(i){
    for(let parent=(leaves+i)>>1;parent>0;parent>>=1)choose(parent)
  }
  function update(i){
    const a=previous[i],b=next[i],span=(b-a+columns)%columns
    if(span>4){cost[i]=Infinity;return}
    const weight=(i-a+columns)%columns/span
    let error=0
    for(let band=0;band<3;band++){
      const first=slope(band,a),last=slope(band,b)
      error=Math.max(error,Math.abs(slope(band,i)-(first+(last-first)*weight)))
    }
    cost[i]=error*span+span*1e-5
  }
  for(let i=0;i<columns;i++){
    previous[i]=(i+columns-1)%columns
    next[i]=(i+1)%columns
    winner[leaves+i]=i
    update(i)
  }
  for(let i=leaves-1;i>0;i--)choose(i)
  for(let remaining=columns;remaining>columns/2;remaining--){
    const selected=winner[1]
    if(cost[selected]===Infinity)break
    // Removing one bearing changes only its neighbours. Replay their paths
    // to the root instead of scanning every sector at each removal.
    const left=previous[selected],right=next[selected]
    previous[selected]=-1
    cost[selected]=Infinity
    next[left]=right
    previous[right]=left
    update(left)
    update(right)
    refresh(selected)
    refresh(left)
    refresh(right)
  }
  const retained=[]
  for(let i=0;i<columns;i++)if(previous[i]>=0)retained.push(i)
  return retained
}

function decodeGrid(encoded){
  if(typeof encoded==='function')return encoded()
  if(Uint8Array.fromBase64)return Uint8Array.fromBase64(encoded)
  const binary=atob(encoded),bytes=new Uint8Array(binary.length)
  for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i)
  return bytes
}

// The shared angular samples keep wedges aligned between distance bands.
// A smaller grid allocates fewer vertices as well as fewer triangles.
export function horizonGrid(scale,encoded,reduced,fog){
  const bytes=decodeGrid(encoded)
  const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),columns=bytes.length/18
  if(!Number.isInteger(columns)||columns<4||columns%2||columns>16384)throw new RangeError('Expected an even number of horizon sectors fitting a 16-bit grid')
  const samples=reduced?reduceHorizon(columns,(band,column)=>data.getInt16(6*(band*columns+column)+2,true)):null
  const width=samples?samples.length:columns
  const positions=new Float32Array(width*4*3),colors=new Float32Array(positions.length)
  const slopes=new Float32Array(width*4),indices=new Uint16Array(width*18)
  let peak=-Infinity
  for(let i=0;i<width;i++){
    const sample=samples?samples[i]:i
    const angle=(sample+.5)*turn/columns,sine=Math.sin(angle),cosine=Math.cos(angle)
    for(let row=1;row<=3;row++){
      const offset=6*((row-1)*columns+sample),vertex=row*width+i
      const radius=data.getUint16(offset,true)*2*scale
      const slope=data.getInt16(offset+2,true)/100000
      peak=Math.max(peak,slope)
      const rgb=data.getUint16(offset+4,true)
      slopes[vertex]=slope
      positions[3*vertex]=sine*radius
      positions[3*vertex+1]=slope*radius
      positions[3*vertex+2]=-cosine*radius
      colors[3*vertex]=((rgb>>11)/31)**2
      colors[3*vertex+1]=(((rgb>>5)&63)/63)**2
      colors[3*vertex+2]=((rgb&31)/31)**2
      if(row===1){
        slopes[i]=-290/radius
        positions[3*i]=positions[3*vertex]
        positions[3*i+1]=-290
        positions[3*i+2]=positions[3*vertex+2]
        fog.toArray(colors,3*i)
      }
    }
  }
  let cursor=0
  for(let row=2;row>=0;row--)for(let i=0;i<width;i++){
    const a=row*width+i,b=row*width+(i+1)%width,c=b+width,d=a+width
    if(Math.abs(slopes[a]-slopes[c])<=Math.abs(slopes[b]-slopes[d])){
      cursor=face(a,b,c,indices,cursor)
      cursor=face(a,c,d,indices,cursor)
    }else{
      cursor=face(a,b,d,indices,cursor)
      cursor=face(b,c,d,indices,cursor)
    }
  }
  return {positions,colors,indices,peak}
}
