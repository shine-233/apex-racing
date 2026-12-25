import * as T from 'three'

// Millimetres in the unrolled surface. Match the existing collar and suede
// cap radii and the three-millimetre offset at the bottom of the shaft.
const profile=[[13.35,50.8],[14.1,51.5],[14.7,56],[16.9,69],[18.1,73],[18.15,74.4],[17.9,75.2]]
function point(angle,h,inset=0){
  let index=1
  while(index<profile.length-1&&h>profile[index][1])index++
  const [a,b]=profile[index-1],[c,d]=profile[index]
  const r=a+(h-b)*(c-a)/(d-b)-inset
  const offset=3*(1-T.MathUtils.smoothstep(h,49,82))
  return [.001*r*Math.sin(angle),.001*h,.001*(r*Math.cos(angle)-offset)]
}
function surface(){
  const vertices=[],uv=[],triangles=[]
  function vertex(x,y,z,u,v){
    vertices.push(x,y,z);uv.push(u,v)
    return vertices.length/3-1
  }
  function triangle(a,b,c){triangles.push(a,b,c)}
  function quad(a,b,c,d){triangles.push(a,b,c,a,c,d)}
  function build(){
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geometry.setIndex(triangles);geometry.computeVertexNormals()
    return geometry
  }
  return {vertex,triangle,quad,build}
}

// A pair of opposed recesses. Use the same boundary for the dark insert
// and the metallic bevel. Only the concave floor lies behind the bevel.
export function selectorNeck(){
  const shell=surface(),insert=surface()
  const levels=[50.8,51.5,52.8,53.3,53.8,54.3,54.8,55.3,56,57,59,61,63,65,66,67,67.5,68,68.5,69,69.5,70,70.5,71,72,73,74.4,75.2]
  const angles=[0,.035,.07,.105,.14,.175,.21,.245,.28,.315,.35,.5,.68,.86,1.04,1.22,1.4,Math.PI/2]
  const arc=[...angles.slice(1).reverse().map(a=>-a),...angles]
  const rows=[]
  for(const h of levels){
    const row=[]
    for(const center of [-Math.PI/2,Math.PI/2])for(const delta of arc.slice(0,-1)){
      const x=Math.abs(delta)*15.8-1.4,y=Math.abs(h-61.7)-5.8
      const distance=Math.hypot(Math.max(0,x),Math.max(0,y))+Math.min(Math.max(x,y),0)-2.65
      const inset=2.45*(1-T.MathUtils.smoothstep(distance,-1.35,.2))
      row.push({p:point(center+delta,h,inset),u:1+(center+delta)/Math.PI,v:(h-50.8)/24.4,distance})
    }
    rows.push(row)
  }
  function id(mesh,vertex){
    const key=mesh===shell?'metal':'dark'
    return vertex[key]??=mesh.vertex(...vertex.p,vertex.u,vertex.v)
  }
  for(let j=1;j<rows.length;j++)for(let i=0;i<rows[j].length;i++){
    const next=(i+1)%rows[j].length
    const a=rows[j-1][i],b=rows[j-1][next],c=rows[j][next],d=rows[j][i]
    const mesh=a.distance+b.distance+c.distance+d.distance< -3.6?insert:shell
    mesh.quad(id(mesh,a),id(mesh,b),id(mesh,c),id(mesh,d))
  }
  return {metal:shell.build(),dark:insert.build()}
}

// The optional Blender console has 23 stitches per row on a higher plinth.
// The offline stitches sit just above the existing 7.5 mm suede platform.
export function selectorSeams(){
  const mesh=surface(),pitch=134/23,r=.39
  for(const side of [-1,1])for(const offset of [55.6,59.2])for(let stitch=0;stitch<23;stitch++){
    const z=-67+pitch*(stitch+.5),start=mesh.vertex(.001*side*offset,.00726,.001*(z-.44*pitch),0,0)
    for(let j=1;j<=5;j++){
      const t=j/6,phase=Math.sin(Math.PI*t)
      for(let i=0;i<5;i++){
        const angle=i*Math.PI*2/5
        const x=side*offset+r*Math.cos(angle),y=7.26+.68*phase+r*Math.sin(angle)
        mesh.vertex(.001*x,.001*y,.001*(z+.88*pitch*(t-.5)),i/5,t)
      }
    }
    const end=mesh.vertex(.001*side*offset,.00726,.001*(z+.44*pitch),0,1)
    for(let i=0;i<5;i++){
      const next=(i+1)%5
      mesh.triangle(start,start+1+next,start+1+i)
      mesh.triangle(end,end-5+i,end-5+next)
      for(let j=0;j<4;j++){
        const base=start+1+5*j
        mesh.quad(base+i,base+next,base+next+5,base+i+5)
      }
    }
  }
  return mesh.build()
}
// Offline controls fit below the optional Blender caps. The cooling bank
// follows its pitch and centre spacing. Dimensions here are millimetres.
export function selectorClimate(){
  const shell=surface(),base=surface(),keys=surface()
  function body(mesh,center,width,depth,radius,low,high,bevel,tilted=false){
    const s=tilted?Math.sin(.19):0,c=tilted?Math.cos(.19):1
    function vertex(x,h,z){
      return mesh.vertex((center+x)*.001,(3.31+(tilted?2.8:0)+c*h-s*z)*.001,(-99.5+(tilted?1:0)+c*z+s*h)*.001,x/width+.5,z/depth+.5)
    }
    const sections=[[low,bevel],[low+bevel,0],[high-bevel,0],[high-.28*bevel,.28*bevel],[high,bevel]]
    let last,first
    for(const [h,inset] of sections){
      const row=[]
      for(let q=0;q<4;q++)for(let i=0;i<=3;i++){
        const angle=(q+i/3)*Math.PI/2
        const x=(q===0||q===3?1:-1)*(width/2-radius)+(radius-inset)*Math.cos(angle)
        const z=(q<2?1:-1)*(depth/2-radius)+(radius-inset)*Math.sin(angle)
        row.push(vertex(x,h,z))
      }
      if(!first)first=row
      if(last)for(let i=0;i<row.length;i++){
        const next=(i+1)%row.length
        mesh.quad(last[i],row[i],row[next],last[next])
      }
      last=row
    }
    const floor=vertex(0,low,0),top=vertex(0,high,0)
    for(let i=0;i<last.length;i++){
      const next=(i+1)%last.length
      mesh.triangle(floor,first[i],first[next]);mesh.triangle(top,last[next],last[i])
    }
  }
  body(base,0,111,22,5.4,-2.9,2.3,.86)
  for(const x of [-30,0,30]){
    body(shell,x,24.4,14.3,3.3,1.6,3.25,.72)
    body(base,x,20.2,7.7,1.8,-.45,8.45,1,true)
    body(keys,x,19.5,7.5,1.7,7.9,9.18,.51,true)
    // Chevron ridges are part of the brushed cap. Their roots meet the
    // cap, and the crest remains under the HD switch face at 10 mm.
    const s=Math.sin(.19),c=Math.cos(.19)
    for(let flute=-5;flute<=5;flute++){
      let last
      for(const z of [-2.95,0,2.95]){
        const row=[]
        for(const edge of [-1,0,1]){
          const h=edge===0?9.71:9.09
          const east=x+flute*1.53+edge*.56-.23*Math.abs(z)+.32
          row.push(keys.vertex(east*.001,(6.11+c*h-s*z)*.001,(-98.5+c*z+s*h)*.001,.5+edge*.5,.5+z/5.9))
        }
        if(last)for(let i=0;i<2;i++)keys.quad(last[i],row[i],row[i+1],last[i+1])
        last=row
      }
    }
  }
  return {frame:shell.build(),dark:base.build(),caps:keys.build()}
}

