import {BufferGeometry,Float32BufferAttribute} from 'three'

// The exposed portions of the lettering should remain the player's paint,
// even after a colour change or a scrape. Cut the vinyl at its design lines
// instead of overlaying a second decal or sampling an alpha texture.
export function doorStripe(side,flank,outlines){
  const bands=new Set([-.22,0,.56,1.1,1.6,2.1,2.6,3.1,3.6,4.08,4.56,5,5.5,6])
  const edges=[]
  for(const outline of outlines){
    for(let i=0;i<outline.length;i++){
      const [x,y]=outline[i],[nextX,nextY]=outline[(i+1)%outline.length]
      if(y===nextY)continue
      bands.add(y);bands.add(nextY)
      edges.push({min:Math.min(y,nextY),max:Math.max(y,nextY),at:h=>x+(nextX-x)*(h-y)/(nextY-y)})
    }
  }
  const rows=[...bands].sort((a,b)=>a-b)
  const points=[],indices=[]
  const project=(x,y)=>{
    const station=.035-side*((x-16.16)*.0308+(y-3)*.0135)
    return flank(side,station,.19+.0185*y,.004)
  }
  const strip=(left,right,bottom,top)=>{
    const a=left(bottom),b=right(bottom),c=left(top),d=right(top)
    const segments=Math.max(1,Math.ceil(Math.max(b-a,d-c)*1.38))
    for(let i=0;i<=segments;i++){
      const t=i/segments,index=points.length/3
      points.push(...project(a+(b-a)*t,bottom),...project(c+(d-c)*t,top))
      if(!i)continue
      if(b-a>1e-8)indices.push(index-2,index,index-1)
      if(d-c>1e-8)indices.push(index-1,index,index+1)
    }
  }
  for(let row=1;row<rows.length;row++){
    const bottom=rows[row-1],top=rows[row],sample=(top+bottom)*.5
    const cut=edges.filter(e=>e.min<sample&&sample<e.max).map(e=>e.at)
    cut.sort((a,b)=>a(sample)-b(sample))
    if(sample<3.6){
      cut.unshift(y=>-6.9-.35*y+.68*(1-Math.min(1,(y+.22)/.78))**2)
      cut.push(y=>39.22-.35*y-.68*(1-Math.min(1,(y+.22)/.78))**2)
    }
    for(let i=0;i<cut.length;i+=2)strip(cut[i],cut[i+1],bottom,top)
  }
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(points,3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}
