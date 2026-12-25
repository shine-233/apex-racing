import {BufferGeometry,Float32BufferAttribute,Uint8BufferAttribute,DynamicDrawUsage} from 'three'
import {roadHeight} from './surface.js'

// Follow the same diagonal as the asphalt ribbon, even across changes of
// camber. Subdividing across the road as independent quads would bridge
// the two planes and bury some of the letters in the inside of a bend.
export function eifelPaintLayer(path,surface,settings){
  const {get,count,track}=path,wall=track.width+5.52
  const positions=[],uv=[],indices=[],blocks=[]
  const divisions=surface?(settings.quality<=.8?16:32):1
  function vertex(a,b,t,u,v){
    const index=positions.length/3
    for(let axis=0;axis<3;axis++)positions.push(Math.fround(a[axis])*(1-t)+Math.fround(b[axis])*t)
    uv.push(u,v)
    return index
  }
  function add(row,span,left,bottom,tint){
    const start=positions.length/3,center=get(row+Math.floor(span*.5))
    const u=t=>left+.003+.244*t,v=t=>bottom+.003+.119*t/span
    const edge=(p,d)=>[p.x+p.rx*d,roadHeight(p,d,wall),p.z+p.rz*d]
    let previous,right
    for(let band=0;band<=span;band++){
      const point=get(row+band),width=point.width??track.width
      const a=edge(point,-width),b=edge(point,width),current=positions.length/3
      for(let i=0;i<=divisions;i++)vertex(a,b,i/divisions,u(i/divisions),v(band))
      if(band){
        // D(0) is the far left, D(1) is the near right.
        let d=current
        for(let i=0;i<divisions;i++){
          const t=(i+1)/divisions
          const next=i+1===divisions?previous+divisions:vertex(a,right,t,u(t),v(band-t))
          indices.push(previous+i,previous+i+1,d,d,next,current+i+1)
          if(i+1<divisions)indices.push(previous+i+1,next,d)
          if(i)indices.push(d,current+i+1,current+i)
          d=next
        }
      }
      previous=current;right=b
    }
    blocks.push({start,row,span,x:center.x,z:center.z,tint})
  }
  function finish(){
    const geometry=new BufferGeometry()
    geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
    geometry.setAttribute('uv',new Float32BufferAttribute(uv,2))
    geometry.setIndex(indices);geometry.computeVertexNormals()
    const colors=new Uint8BufferAttribute(new Uint8Array(positions.length/3*4).fill(255),4,true)
    geometry.setAttribute('color',colors)
    const dynamic=surface&&!settings.wet
    if(dynamic)colors.setUsage(DynamicDrawUsage)
    const update=coatLetters(blocks,colors,surface,count,divisions)
    update()
    return {geometry,update:dynamic?update:null}
  }
  return {add,finish}
}

// Read the same linear rubber samples as the pavement, without consuming
// or resetting the renderer's dirty rows. The opacity curve is an estimate.
function coatLetters(blocks,colors,surface,count,divisions){
  const {columns,data}=surface??{},rgba=colors.array
  function amount(row,i){
    if(!surface)return 0
    const col=Math.max(0,Math.min(columns-1,i*columns/divisions-.5))
    const start=Math.floor(col),k=row*columns+start
    return start===columns-1?data[k]:data[k]+(data[k+1]-data[k])*(col-start)
  }
  let last=-Infinity,lastX=Infinity,lastZ=Infinity
  return sim=>{
    if(sim){
      const time=sim.clock??0
      if(time>=last&&time-last<.12&&(sim.x-lastX)**2+(sim.z-lastZ)**2<80**2)return
      last=time;lastX=sim.x;lastZ=sim.z
    }
    let low=rgba.length,high=-1
    for(const block of blocks){
      if(sim&&(sim.x-block.x)**2+(sim.z-block.z)**2>320**2)continue
      const {row,span,start,tint}=block
      let vertex=start,previous
      for(let band=0;band<=span;band++){
        const current=((row+band)%count+count)%count
        for(let i=0;i<=divisions;i++)write(vertex++,tint,amount(current,i))
        if(band)for(let i=1;i<divisions;i++){
          const t=i/divisions
          write(vertex++,tint,amount(current,i)*(1-t)+amount(previous,i)*t)
        }
        previous=current
      }
    }
    if(sim&&high>=low){
      // Keep one encompassing range if multiple changes occur while culled.
      for(const range of colors.updateRanges){
        low=Math.min(low,range.start);high=Math.max(high,range.start+range.count-1)
      }
      colors.clearUpdateRanges();colors.addUpdateRange(low,high-low+1);colors.needsUpdate=true
    }
    function write(vertex,tint,rubber){
      const offset=vertex*4,alpha=Math.round(tint*(255-.84*rubber))
      if(rgba[offset+3]===alpha)return
      rgba[offset+3]=alpha
      low=Math.min(low,offset);high=Math.max(high,offset+3)
    }
  }
}
