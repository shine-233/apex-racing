import * as T from 'three'
import {mergeAttributes,mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {classicDiscs,compactBrakes,gtDiscs,historicDiscs,hyperDiscs,racingCarbon,rallyDiscs,roadDiscs} from './brakes.js'
import {roadChannels,roadTyre} from './roadTyre.js'
import {raceFitments,rallyTreads,roadRimInches} from './wheelFitment.js'
import {hexProfile,nEmblem,ovalBadge,turnedProfile,ultraBadge,wheelBrake,worksBadge} from './wheelBrake.js'
import {driveNut,formulaChannels,spokeGeometry} from './slick.js'
import {alloyFinish,beadFinish,distantAlloy,distantDisc,distantTyre,distantTyreSegments,frictionTrack,lockFinish,markFitting,wheelSurface} from './wheelSurface.js'

const tau=2*Math.PI
function airBlade(rim,face,side,distant=false){
  const rows=[
    [0.148,0.083,0.386,0.017,0.001],
    [0.151,0.039,0.453,0.015,0.002],
    [0.157,-0.012,0.495,0.013,0.003],
    [0.169,-0.021,0.518,0.012,0.004],
    [0.187,-0.022,0.509,0.012,0.004],
    [rim-0.042,-0.023,0.474,0.012,0.004],
    [rim-0.037,-0.024,0.42,0.013,0.003],
    [rim-0.032,-0.025,0.249,0.014,0.002],
    [rim-0.024,-0.025,0.096,0.015,0.001],
    [rim-0.015,-0.025,0.041,0.015,0.001]
  ]
  if(distant)return aeroPanel([rows[0],rows[3],rows[5],rows[7],rows[9]],face,side,3,false,0,true)
  return aeroPanel(rows,face,side,12,false)
}

function absolutPanel(rim,face,side,valve,distant=false){
  const rows=[
    [0.127,0.166,0.019,0.001],[0.129,0.134,0.017,0.001],[0.135,0.107,0.014,0.0016],
    [0.154,0.088,0.011,0.002],[0.189,0.067,0.009,0.002],[rim-0.046,0.059,0.008,0.002],
    [rim-0.032,0.066,0.008,0.0016],[rim-0.025,0.079,0.009,0.001],[rim-0.023,0.086,0.011,0.001]
  ].map(([radius,edge,inset,rise])=>[radius,edge,tau/5-edge,inset,rise])
  if(distant)return aeroPanel([rows[0],rows[3],rows[5],rows[8]],face,side,8,true,valve?rim-0.022:0,true)
  return aeroPanel(rows,face,side,24,true,valve?rim-0.022:0)
}

function aeroPanel(rows,face,side,segments,symmetric,valve=0,distant=false){
  const points=[],indices=[],span=segments+1
  for(const [radius,start,end,inset,rise] of rows){
    const first=points.length/3
    for(let column=0;column<=segments;column++){
      const blend=column/segments,angle=start+(end-start)*blend
      const crown=symmetric?rise*4*blend*(1-blend):rise*blend*(2-blend)+(column===segments?-0.0006:0)
      const axial=face-inset+crown
      const cutout=valve?Math.max(0,1-((blend-0.5)*11)**2)*T.MathUtils.smoothstep(radius,valve-0.024,valve-0.001)*0.011:0
      points.push(side*axial,(radius-cutout)*Math.cos(angle),(radius-cutout)*Math.sin(angle))
      if(first&&column){
        const vertex=first+column
        indices.push(vertex-span-1,vertex-1,vertex,vertex-span-1,vertex,vertex-span)
      }
    }
  }
  if(!distant){
    const count=points.length/3
    for(let index=0;index<count;index++)points.push(points[index*3]-side*0.0024,points[index*3+1],points[index*3+2])
    for(let index=indices.length-1;index>=0;index--)indices.push(indices[index]+count)
    function edge(first,last){
      indices.push(first,last,first+count,first+count,last,last+count)
    }
    for(let column=0;column<segments;column++){
      edge(column,column+1)
      edge(count-span+column+1,count-span+column)
    }
    for(let row=span;row<count;row+=span){
      edge(row,row-span)
      edge(row-1,row+segments)
    }
  }
  if(side<0)indices.reverse()
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function rallyRim(points,rim,lip,side,valve){
  const segments=96,half=segments/2+2,axis=side*(valve-Math.PI/2)
  const section=points.reverse().map(point=>new T.Vector2(...point))
  const shell=new T.LatheGeometry(section,half*2)
  const {position,normal}=shell.attributes
  const center=rim-0.022
  for(let column=-half;column<=half;column++){
    const step=Math.abs(column)
    const offset=step<3?[0,0.0056,0.0105][step]/center:(step-2)*tau/segments
    const phase=axis+Math.sign(column)*offset
    for(let row=0;row<section.length;row++){
      const index=(half+column)*section.length+row
      const {x:radius,y:height}=section[row]
      const distance=Math.hypot(radius-center,center*offset)
      const pocket=1-T.MathUtils.smoothstep(distance,0.0064,0.011)
      const inset=Math.min(height,lip-0.012*pocket)
      position.setXYZ(index,radius*Math.sin(phase),inset,radius*Math.cos(phase))
    }
  }
  shell.computeVertexNormals()
  for(let row=0;row<section.length;row++){
    const last=half*2*section.length+row
    const average=new T.Vector3().fromBufferAttribute(normal,row).add(new T.Vector3().fromBufferAttribute(normal,last)).normalize()
    normal.setXYZ(row,average.x,average.y,average.z)
    normal.copyAt(last,normal,row)
    position.copyAt(last,position,row)
  }
  return shell
}

function raisedBadge(geometry,depth){
  const {position}=geometry.attributes
  const vertices=Array.from(position.array)
  const indices=Array.from(geometry.index.array),edges=new Map()
  for(let index=0;index<indices.length;index++){
    const start=indices[index],end=indices[index%3===2?index-2:index+1]
    if(!edges.delete(end*position.count+start))edges.set(start*position.count+end,[start,end])
  }
  const sides=new Map()
  function edgePoint(vertex){
    if(sides.has(vertex))return sides.get(vertex)
    const index=vertices.length/3,horizontal=position.getX(vertex),vertical=position.getY(vertex)
    vertices.push(horizontal,vertical,-depth)
    sides.set(vertex,index)
    return index
  }
  for(const [start,end] of edges.values()){
    const left=edgePoint(start),right=edgePoint(end)
    indices.push(start,left,end,end,left,right)
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.deleteAttribute('normal')
  geometry.deleteAttribute('uv')
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const {normal}=geometry.attributes
  for(let vertex=0;vertex<position.count;vertex++)normal.setXYZ(vertex,0,0,1)
  return geometry
}

function valveGripGeometry(){
  const vertices=[],indices=[]
  const columns=16,rows=6
  for(let row=0;row<=rows;row++)for(let column=0;column<columns;column++){
    const angle=(column+(row%2)*0.5)*tau/columns
    const height=-0.0062+row*0.0041/rows
    vertices.push(0.004*Math.sin(angle),height,0.004*Math.cos(angle))
  }
  for(let row=1;row<rows;row++)for(let column=0;column<columns;column++){
    const left=row*columns+column,right=row*columns+(column+1)%columns
    const center=(column+row%2)%columns,bottom=(row-1)*columns+center,top=(row+1)*columns+center
    const angle=(column+(1+row%2)*0.5)*tau/columns
    const apex=vertices.length/3
    vertices.push(0.0044*Math.sin(angle),vertices[left*3+1],0.0044*Math.cos(angle))
    indices.push(left,bottom,apex,bottom,right,apex,right,top,apex,top,left,apex)
  }
  for(let column=0;column<columns;column++){
    const next=(column+1)%columns,upper=rows*columns
    indices.push(column,next,columns+column,upper+next,upper+column,upper-columns+column)
  }
  const grip=new T.BufferGeometry()
  grip.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  grip.setIndex(indices)
  const faces=grip.toNonIndexed()
  faces.computeVertexNormals()
  return faces
}

// Valve dimensions in millimetres. Local +Y points out of the wheel.
// The seat overlaps the barrel by 3 mm and the cap stays behind the lip.
const valveTools=new Map()
function valveAssembly(classic){
  if(!valveTools.has(classic)){
    const parts=[]
    function turn(finish,rows,steps=16){
      const points=rows.map(([radius,depth])=>[radius/1000,-depth/1000])
      const part=steps===6?hexProfile(points):turnedProfile(points.map(point=>new T.Vector2(...point)),steps)
      parts.push(markFitting(part,finish))
    }
    turn(1,[[0,30],[7.6,30],[8,29],[8,24],[7.7,23.2],[7.25,22.1],[6.5,21.6],[4,21.6]],20)
    turn(14,[[6.25,21.7],[6.45,21.45],[6.45,20.6],[6.15,20.3],[3.75,20.3]])
    turn(2,[[4.85,20.3],[5.6,19.85],[5.6,17.6],[4.95,17],[4.55,17],[4.15,17.4],[4.15,20.3]],6)
    turn(classic?2:1,[[3.8,20.3],[3.8,16.6],[4.04,16.28],[4.04,15.8],[3.8,15.5],
      [3.8,9.8],[3.42,9.1],[3.42,6.6]])
    turn(2,[[3.4,9.2],[3.7,8.9],[3.7,8.2],[3.45,8.05],[3.7,7.8],[3.7,7.4],[3.4,7.25]])
    turn(1,[[3.4,7.3],[3.76,7.05],[3.76,6.7],[3.45,6.55]])
    turn(2,[[3.4,6.6],[4,6.2]])
    parts.push(markFitting(valveGripGeometry(),2))
    turn(2,[[4,2.1],[3.8,1.5],[3.8,1.5],[3.05,1.5],[2.8,1.72],[2.8,1.94],[0,1.94]])
    valveTools.set(classic,mergeWheelParts(parts))
  }
  return valveTools.get(classic).clone()
}

// Both faces of the backing tape follow the barrel. Use the same arc for
// the exposed ends, so the small rear weights fit even the 13-inch rims.
function balanceStrip(radius,azimuth,pitch,adhesive){
  const profile=adhesive?[[0.1,-5.5],[0.1,5.5],[-0.55,5.5],[-0.55,-5.5]]:
    [[-0.5,-6],[-0.5,6],[-2.8,6],[-3.6,5],[-3.6,3.8],[-3.3,3.45],[-3.6,3.1],
      [-3.6,-3.1],[-3.3,-3.45],[-3.6,-3.8],[-3.6,-5],[-2.8,-6]]
  const outline=profile.map(([reach,depth])=>new T.Vector2(radius+reach/1000,depth/1000))
  const sweep=(adhesive?0.952:0.9)*pitch
  const piece=new T.LatheGeometry([...outline,outline[0]],4,azimuth-sweep/2,sweep)
  const ends=[],triangles=T.ShapeUtils.triangulateShape(outline,[])
  const offset=4*(outline.length+1)
  for(const [a,b,c] of triangles)ends.push(a,b,c,offset+c,offset+b,offset+a)
  piece.setIndex([...piece.index.array,...ends])
  return piece
}

function fastenerHead(width,closed){
  const profile=[[width-0.001,-0.019],[width,-0.017],[width,-0.011],[width-0.0015,-0.009]]
  if(closed)profile.push([width-0.0032,-0.009],[width-0.0041,-0.00965],[width-0.0045,-0.0098],[0,-0.0098])
  else profile.push([0.0068,-0.009],[0.006,-0.0098],[0.006,-0.012])
  return hexProfile(profile)
}

// The 24–28.45 mm annulus on driveNut is planar. Keep each letter on that
// land, with local 'right' defined from outside the car on either flank.
// The tiny marks use the existing silver alloy fitting and rotate with it.
function lockLegend(side,race){
  const glyphs={
    C:[[[5,7],[1,7],[0,6],[0,1],[1,0],[5,0],[5,1.2],[1.4,1.2],[1.4,5.8],[5,5.8]]],
    E:[[[0,0],[0,7],[5,7],[5,5.8],[1.4,5.8],[1.4,4.1],[4.5,4.1],[4.5,2.9],[1.4,2.9],[1.4,1.2],[5,1.2],[5,0]]],
    N:[[[0,0],[0,7],[1.3,7],[3.7,2.5],[3.7,7],[5,7],[5,0],[3.7,0],[1.3,4.5],[1.3,0]]],
    T:[[[0,7],[5,7],[5,5.7],[3.2,5.7],[3.2,0],[1.8,0],[1.8,5.7],[0,5.7]]],
    R:[[[0,0],[0,7],[4,7],[5,6],[5,3.7],[3.9,2.7],[5.4,0],[3.9,0],[2.4,2.6],[1.4,2.6],[1.4,0]],[[1.4,3.8],[3.6,3.8],[3.6,5.8],[1.4,5.8]]],
    A:[[[0,0],[1.7,7],[3.3,7],[5,0],[3.7,0],[3.4,1.4],[1.6,1.4],[1.3,0]],[[1.9,2.6],[3.1,2.6],[2.5,5.5]]],
    L:[[[0,0],[0,7],[1.4,7],[1.4,1.25],[5,1.25],[5,0]]],
    O:[[[0,1],[0,6],[1,7],[4,7],[5,6],[5,1],[4,0],[1,0]],[[1.4,1.2],[3.6,1.2],[3.6,5.8],[1.4,5.8]]],
    K:[[[0,0],[0,7],[1.35,7],[1.35,4],[3.6,7],[5.25,7],[2.8,3.8],[5.4,0],[3.8,0],[1.9,2.8],[1.35,2.1],[1.35,0]]],
    P:[[[0,0],[0,7],[4,7],[5,6],[5,3.5],[4,2.5],[1.4,2.5],[1.4,0]],[[1.4,3.8],[3.6,3.8],[3.6,5.8],[1.4,5.8]]]
  }
  const shapes=[],radius=26.15
  function symbol(phase,offset,outline){
    const contour=vertices=>vertices.map(([x,y])=>{
      const a=phase-side*(offset+0.41*(x-2.5))/radius,r=(radius+0.41*(y-3.5))/1000
      return new T.Vector2(-side*r*Math.sin(a),r*Math.cos(a))
    })
    const shape=new T.Shape(contour(outline[0]))
    if(outline[1])shape.holes.push(new T.Path(contour(outline[1])))
    shapes.push(shape)
  }
  function inscription(phase,text){
    for(let i=0;i<text.length;i++)if(text[i]!==' ')symbol(phase,(i-(text.length-1)/2)*2.97,glyphs[text[i]])
  }
  if(race){
    inscription(Math.PI,side>0?'R':'L')
    for(const s of [-1,1])inscription(s*Math.PI/2,'RACE')
  }else{
    inscription(0,'CENTRAL LOCK')
    inscription(Math.PI,'OPEN')
    // Arrow tips follow the counterclockwise opening direction when viewed
    // from the outside. Short arc segments avoid cutting across the groove.
    for(const s of [-1,1]){
      const arc=[]
      for(let i=-7;i<=7;i++)arc.push([2.5+i*3.5,4.35])
      for(let i=7;i>=-7;i--)arc.push([2.5+i*3.5,2.65])
      symbol(s*Math.PI/2,0,[arc])
      symbol(s*Math.PI/2,-12,[[[-2,3.5],[6,7],[6,0]]])
    }
  }
  return new T.ShapeGeometry(shapes).rotateY(side*Math.PI/2)
}

function centreInscription(side,shape='slotted'){
  const vertices=[],indices=[]
  const outlines=shape==='mx5'?[
    [[0,12.5],[-7.5,11.7],[-13,9.4],[-15.5,6.5],[-16.5,2],[-16.2,-3.5],[-14.1,-7.6],[-10.5,-10.4],[-6,-12.1],[0,-12.6],[6,-12.1],[10.5,-10.4],[14.1,-7.6],[16.2,-3.5],[16.5,2],[15.5,6.5],[13,9.4],[7.5,11.7]],
    [[-16,5.4],[-11,4.5],[-6.1,3.1],[-2.5,1.1],[0,-1.5],[2.5,1.1],[6.1,3.1],[11,4.5],[16,5.4],[15,2.2],[9,1.1],[5.7,-0.2],[2.2,-2.8],[0,-7.3],[-2.2,-2.8],[-5.7,-0.2],[-9,1.1],[-15,2.2]]
  ]:shape==='fl5'?[
    [[-16,7],[-15.4,10],[-14,11.6],[-11,12.4],[0,13],[11,12.4],[14,11.6],[15.4,10],[16,7],[15.4,-3],[14.3,-9],[13,-11],[10,-12.2],[0,-12.8],[-10,-12.2],[-13,-11],[-14.3,-9],[-15.4,-3]],
    [[-11.8,11.8],[-8.6,12.1],[-6.6,4.2],[-5.3,2.3],[-3.7,1.8],[3.7,1.8],[5.3,2.3],[6.6,4.2],[8.6,12.1],[11.8,11.8],[10.4,-11.7],[6.6,-12.1],[5.7,-5.6],[4.5,-3.6],[3.3,-3.1],[-3.3,-3.1],[-4.5,-3.6],[-5.7,-5.6],[-6.6,-12.1],[-10.4,-11.7]]
  ]:shape==='nevera'?[
    [[-13.4,10.2],[-8,11.3],[0,11.8],[8,11.3],[13.4,10.2],[12.7,4.2],[10.8,-1.8],[8.5,-7],[4,-12.8],[0,-15.9],[-4,-12.8],[-8.5,-7],[-10.8,-1.8],[-12.7,4.2]],
    [[-6.1,6.7],[3.8,6.7],[5.9,5.5],[6.6,3.4],[6.3,1.5],[4.8,0],[1,-0.7],[4.3,-5.5],[3,-7.1],[-2.1,0.6],[3.5,0.9],[4.6,2],[4.5,4],[3.3,4.9],[-3.4,4.9],[-1,-8.7],[-3.5,-5.3]]
  ]:shape==='chiron'?[
    [[-16,11],[10,11],[13,10],[15,8],[16,5],[15,2],[13,0],[15,-2],[16,-5],[15,-8],[13,-10],[10,-11],[-16,-11],[-16,-8.4],[9,-8.4],[11,-8],[12.5,-6.5],[12.5,-3.5],[11,-2],[9,-1.4],[-13,-1.4],[-13,1.4],[9,1.4],[11,2],[12.5,3.5],[12.5,6.5],[11,8],[9,8.4],[-16,8.4]],
    [[-2,-8.4],[-2,-1.4],[1,-1.4],[1,-8.4]],
    [[-2,1.4],[-2,8.4],[1,8.4],[1,1.4]]
  ]:shape==='rs'?[
    [[-14,-4.6],[-11,4.6],[-1.2,4.6],[1.1,3.9],[1.7,2.5],[1,0.7],[-0.9,-0.5],[-2.2,-0.8],[0,-4.6],[-3.3,-4.6],[-6.2,-0.4],[-8.6,-0.4],[-10,-4.6]],
    [[1,-4.6],[1.8,-2.6],[10.1,-2.6],[11.1,-1.4],[10.3,-0.8],[5.4,-0.6],[3.6,0.2],[3.3,1.7],[4.4,3.6],[6.9,4.6],[14.7,4.6],[14,2.6],[7.1,2.6],[6.1,1.7],[7.1,1.2],[11.9,1],[13.5,0.3],[13.8,-1.1],[12.9,-3],[10.7,-4.6]]
  ]:[
    [[-13,-6],[-10,3],[-8,5],[-5,6],[4,6],[3,3],[-5,3],[-6,2],[-6.4,1],[2,1],[1,-2],[-7.4,-2],[-9,-6]],
    [[6,6],[9,6],[13,-6],[9,-6]]
  ]
  for(const outline of outlines){
    if(shape==='rs'||shape==='chiron'||(shape==='nevera'||shape==='fl5'||shape==='mx5')&&outline===outlines[1]){
      const path=points=>points.map(([horizontal,vertical])=>new T.Vector2(horizontal,vertical))
      const contour=path(outline)
      const holes=shape==='rs'&&outline===outlines[0]?[path([[-8.1,1.45],[-7.7,2.65],[-2.6,2.65],[-1.9,2.25],[-2.55,1.45]])]:[]
      const base=vertices.length/3
      for(const point of contour.concat(...holes))vertices.push(point.x*0.001,point.y*0.001,0)
      for(const triangle of T.ShapeUtils.triangulateShape(contour,holes))indices.push(...triangle.map(vertex=>base+vertex))
      continue
    }
    for(let edge=0;edge<outline.length;edge++){
      const [left,bottom]=outline[edge],[right,top]=outline[(edge+1)%outline.length]
      const length=Math.hypot(right-left,top-bottom),start=vertices.length/3
      const stroke=shape==='mx5'?1.05:shape==='fl5'?0.86:shape==='nevera'?0.66:0.35
      for(const along of [-0.22,length+0.22])for(const across of [-stroke,stroke]){
        const horizontal=left+((right-left)*along-(top-bottom)*across)/length
        const vertical=bottom+((top-bottom)*along+(right-left)*across)/length
        vertices.push(horizontal*0.001,vertical*0.001,0)
      }
      indices.push(start,start+2,start+1,start+1,start+2,start+3)
    }
  }
  const text=new T.BufferGeometry()
  text.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  text.setIndex(indices)
  return raisedBadge(text,shape==='rs'?0.0011:0.0004).rotateY(side*Math.PI/2)
}

const wheelBuffers=new WeakMap()

// Recesses can collapse after clamping or quantization. Preserve split normals
// and fitting IDs at coincident vertices on the surviving triangles.
function trimCollapsedFaces(geometry){
  const position=geometry.attributes.position
  const indices=geometry.index?.array,points=position.array
  const count=indices?.length??position.count
  let write=0,kept=indices
  for(let read=0;read<count;read+=3){
    const first=indices?indices[read]:read
    const second=indices?indices[read+1]:read+1
    const third=indices?indices[read+2]:read+2
    const a=first*3,b=second*3,c=third*3
    const abX=points[b]-points[a],abY=points[b+1]-points[a+1],abZ=points[b+2]-points[a+2]
    const acX=points[c]-points[a],acY=points[c+1]-points[a+1],acZ=points[c+2]-points[a+2]
    const x=abY*acZ-abZ*acY,y=abZ*acX-abX*acZ,z=abX*acY-abY*acX
    if(x*x+y*y+z*z<=1e-26){
      if(!kept){
        kept=count>65535?new Uint32Array(count):new Uint16Array(count)
        for(let index=0;index<write;index++)kept[index]=index
      }
      continue
    }
    if(write!==read){
      kept[write]=first
      kept[write+1]=second
      kept[write+2]=third
    }
    write+=3
  }
  if(write!==count){
    geometry.clearGroups()
    geometry.setIndex(new T.BufferAttribute(kept.slice(0,write),1))
  }
  return geometry
}

function shareWheelBuffers(vehicle,geometry){
  if(!vehicle)return geometry
  if(!wheelBuffers.has(vehicle)){
    wheelBuffers.set(vehicle,new Map())
    queueMicrotask(()=>wheelBuffers.delete(vehicle))
  }
  const buffers=wheelBuffers.get(vehicle)
  for(const [name,attribute] of Object.entries({index:geometry.index,...geometry.attributes})){
    if(!attribute||attribute.usage!==T.StaticDrawUsage)continue
    const data=attribute.array
    const key=name+':'+data.length
    if(!buffers.has(key))buffers.set(key,[])
    const matches=buffers.get(key)
    const bits=data instanceof Float32Array?new Uint32Array(data.buffer,data.byteOffset,data.length):data
    let shared=false
    for(const entry of matches){
      if(data===entry.data){
        shared=true
        break
      }
      if(data.constructor!==entry.data.constructor)continue
      let index=0
      while(index<bits.length&&bits[index]===entry.bits[index])index++
      if(index!==bits.length)continue
      attribute.array=entry.data
      shared=true
      break
    }
    if(!shared)matches.push({data,bits})
  }
  return geometry
}

const packedWheelMaterials=new Set(['wheel-brake','wheel-caliper','wheel-bell','wheel-alloy','wheel-rim',
  'wheel-cover','wheel-cover-seat','wheel-race-lock','wheel-sidewall'])

function storeWheelNormals(geometry,materialName){
  const normal=geometry.attributes.normal
  if(!normal||normal.usage!==T.StaticDrawUsage||!(normal.array instanceof Float32Array))return
  const packed=new Int16Array(normal.array.length)
  for(let i=0;i<packed.length;i++)packed[i]=Math.round(T.MathUtils.clamp(normal.array[i],-1,1)*32767)
  geometry.setAttribute('normal',new T.BufferAttribute(packed,3,true))
  if(materialName==='wheel-caliper'||materialName==='wheel-bell')indexBrakeSeams(geometry)
}

// Caliper castings and bell fasteners repeat complete vertices at part seams.
// Only weld bit-identical records after packing the normals. Keep triangle
// order and winding, including every depth caster and every hard edge.
function indexBrakeSeams(geometry){
  const {position,normal,color}=geometry.attributes
  const attributes=Object.entries(geometry.attributes)
  if(!geometry.index||!position.count||attributes.length!==(color?3:2)||!(position.array instanceof Float32Array)||
    attributes.some(([,a])=>a.itemSize!==3||a.count!==position.count||a.usage!==T.StaticDrawUsage))return
  const points=new Uint32Array(position.array.buffer,position.array.byteOffset,position.array.length)
  const size=2**Math.ceil(Math.log2(position.count*2))
  const slots=new Uint32Array(size),remap=new Uint32Array(position.count),sources=new Uint32Array(position.count)
  function same(values,a,b){
    return values[a]===values[b]&&values[a+1]===values[b+1]&&values[a+2]===values[b+2]
  }
  let count=0
  for(let vertex=0;vertex<position.count;vertex++){
    const start=vertex*3
    let hash=Math.imul(points[start],31)+points[start+1]
    hash=Math.imul(hash,31)+points[start+2]
    let slot=(hash^(hash>>>16))&(size-1)
    while(slots[slot]){
      const prior=sources[slots[slot]-1]
      if(same(points,start,prior)&&same(normal.array,start,prior)&&(!color||same(color.array,start,prior)))break
      slot=(slot+1)&(size-1)
    }
    if(!slots[slot]){
      sources[count]=start
      slots[slot]=++count
    }
    remap[vertex]=slots[slot]-1
  }
  if(count===position.count)return
  for(const [name,attribute] of attributes){
    const source=attribute.array,target=new source.constructor(count*3)
    for(let vertex=0;vertex<count;vertex++){
      const start=sources[vertex],offset=vertex*3
      target[offset]=source[start]
      target[offset+1]=source[start+1]
      target[offset+2]=source[start+2]
    }
    geometry.setAttribute(name,new T.BufferAttribute(target,3,attribute.normalized))
  }
  const indices=geometry.index.array.slice()
  for(let index=0;index<indices.length;index++)indices[index]=remap[indices[index]]
  geometry.setIndex(new T.BufferAttribute(indices,1))
}

// The wheel builder emits only static vertex attributes. Write indexed and
// non-indexed batches straight into one appropriately sized element buffer.
function mergeWheelParts(parts){
  if(!parts.some(part=>part.index))return mergeGeometries(parts)
  const merged=new T.BufferGeometry()
  for(const key of Object.keys(parts[0].attributes)){
    merged.setAttribute(key,mergeAttributes(parts.map(part=>part.attributes[key])))
  }
  let count=0
  for(const part of parts)count+=part.index?.count??part.attributes.position.count
  const indices=merged.attributes.position.count>65535?new Uint32Array(count):new Uint16Array(count)
  let cursor=0,offset=0
  for(const part of parts){
    const source=part.index?.array
    const vertices=part.attributes.position.count
    if(source){
      for(let i=0;i<source.length;i++)indices[cursor++]=offset+source[i]
    }else{
      for(let i=0;i<vertices;i++)indices[cursor++]=offset+i
    }
    offset+=vertices
  }
  merged.setIndex(new T.BufferAttribute(indices,1))
  return merged
}

export function mergeWheel(axle){
  const pivot=axle.parent,vehicle=pivot?.parent
  function prepare(node){
    if(node.isInstancedMesh)return
    const moving=node.material?.userData
    // Steering and spin live on the two parent groups. Local transforms of
    // the merged meshes stay fixed even when the shader flexes the rubber.
    if(node.isMesh||(!moving?.rimDamage&&!moving?.deflection&&!moving?.wallLoad)){
      node.updateMatrix()
      node.matrixAutoUpdate=false
    }
    if(node.isMesh&&!moving?.deflection){
      trimCollapsedFaces(node.geometry)
      if(node.parent===pivot||packedWheelMaterials.has(node.material.name))storeWheelNormals(node.geometry,node.material.name)
      shareWheelBuffers(vehicle,node.geometry)
    }
  }
  if(pivot?.userData.brakeFit)for(const fixed of pivot.children){
    if(fixed!==axle&&fixed.isMesh)prepare(fixed)
  }
  const groups=new Map()
  for(const mesh of [...axle.children]){
    if(!mesh.isMesh||mesh.isInstancedMesh){
      if(mesh.isGroup)mesh.traverse(prepare)
      continue
    }
    const {geometry,material}=mesh
    mesh.updateMatrix()
    geometry.deleteAttribute('uv')
    geometry.applyMatrix4(mesh.matrix)
    if(!groups.has(material))groups.set(material,[])
    groups.get(material).push(geometry)
    axle.remove(mesh)
  }
  for(const [material,parts] of groups){
    if(parts.length===1){
      const mesh=new T.Mesh(parts[0],material)
      prepare(mesh)
      axle.add(mesh)
      continue
    }
    const mesh=new T.Mesh(mergeWheelParts(parts),material)
    prepare(mesh)
    axle.add(mesh)
    for(const part of parts)part.dispose()
  }
}

const hardware={
  27:{pcd:130,thread:14,bolt:true},
  34:{pcd:114.3,thread:14,bolt:true},
  36:{pcd:114.3,thread:12},
  37:{pcd:112,thread:14,bolt:true},
  38:{pcd:114.3,thread:12},
  39:{pcd:100,thread:12},
  44:{pcd:112,thread:14,bolt:true},
  45:{pcd:112,thread:14,bolt:true},
  46:{pcd:120,thread:14},
  47:{pcd:114.3,thread:14},
  48:{pcd:130,thread:14,bolt:true},
  49:{pcd:120,thread:14,flats:21},
  51:{pcd:114.3,thread:12},
  52:{pcd:130,thread:14,bolt:true},
  53:{pcd:130,thread:14,bolt:true},
  54:{pcd:120,thread:14,bolt:true},
  55:{pcd:120,thread:14,flats:22,capped:true},
  56:{pcd:112,thread:14,bolt:true},
  57:{pcd:112,thread:14,bolt:true},
  58:{pcd:100,thread:12},
  59:{pcd:100,thread:12}
}
const gt3={inch:[18,18],bolts:0,pistons:[6,4],thick:[36,32],drilled:false}
const hypercar={...gt3,supplier:'MICHELIN   ENDURANCE',...racingCarbon[6],carbonVents:true}
const gt3Road={breadth:[9.5,12],pistons:[6,4],spokes:10,shape:'touring',bolts:0,caliper:0xb71b16,dimpled:true}
const profiles={
  0:{...roadDiscs[0],spokes:5,shape:'swept',bolts:0,finish:0x373d43,caliper:0xc62a19},
  1:{...racingCarbon[1],inch:[18,18],spokes:0,shape:'solid',bolts:0},
  2:{...racingCarbon[2],inch:[18,18],spokes:0,shape:'solid',bolts:0},
  4:{...racingCarbon[4],inch:[13,13],spokes:12,shape:'solid',bolts:0},
  3:{...historicDiscs[3],inch:[13,13],breadth:[11,16],supplier:'GOODYEAR   EAGLE',pistons:[4,4],spokes:6,shape:'historic',forging:'mp44',bolts:0,finish:0x202127,caliper:0x64625f,drilled:false},
  5:{...historicDiscs[5],inch:[13,13],breadth:[9,18],supplier:'GOODYEAR',pistons:[4,4],spokes:4,shape:'historic',forging:'lotus79',bolts:0,finish:0x292a2b,caliper:0x827969,drilled:false},
  6:{...hypercar,...raceFitments[6].rim,pistons:[6,6],spokes:10,shape:'499p',finish:0x323338,caliper:0x717171},
  7:{...hypercar,...raceFitments[7].rim,spokes:8,shape:'endurance',finish:0x35373c,caliper:0x727169},
  8:{...hypercar,...raceFitments[8].rim,spokes:10,shape:'gr010',finish:0x313338,caliper:0x858277},
  9:{...hypercar,...raceFitments[9].rim,spokes:5,shape:'9x8',finish:0x404449,caliper:0x9d9b8f},
  10:{...gt3,...racingCarbon[10],spokes:10,shape:'solid',finish:0x4a4d4e,caliper:0x848274},
  11:{...gt3,...historicDiscs[11],inch:[17,18],spokes:6,shape:'historic',finish:0xcca34f,caliper:0x696866},
  12:{...classicDiscs[12],inch:[15,15],breadth:[9.5,14],pistons:[4,4],spokes:5,shape:'classic',forging:'917k',bolts:0,finish:0x373839,caliper:0x6f6962,drilled:false},
  13:{...classicDiscs[13],inch:[15,15],breadth:[8,12],supplier:'GOODYEAR',pistons:[4,4],spokes:8,shape:'classic',forging:'gt40',bolts:0,finish:0x555657,caliper:0x74716a,drilled:false},
  14:{...classicDiscs[14],inch:[15,15],breadth:[10.15,12.15],supplier:'FIRESTONE',pistons:[4,4],spokes:5,shape:'classic',forging:'330p4',bolts:0,finish:0xae8545,caliper:0x76736d,drilled:false},
  15:{...gt3,...gtDiscs[15],...raceFitments[15].rim,spokes:10,shape:'gt3r',finish:0x585c61,caliper:0x4a4d50},
  16:{...gt3,...gtDiscs[16],spokes:6,shape:'fork',finish:0x383c40,caliper:0x8c9091},
  17:{...gt3,...gtDiscs[17],...raceFitments[17].rim,spokes:5,shape:'m4gt3',finish:0x5a5d61,caliper:0x414346},
  18:{...gt3,...gtDiscs[18],spokes:10,shape:'solid',finish:0x3b3c40,caliper:0xa12219},
  19:{...gt3,...gtDiscs[19],spokes:6,shape:'blade',finish:0x373c41,caliper:0x757777},
  20:{...gt3,...gtDiscs[20],...raceFitments[20].rim,spokes:6,shape:'gtrgt3',finish:0x47494f,caliper:0x69757b},
  21:{...gt3,...gtDiscs[21],spokes:5,shape:'z06gt3',finish:0x35373a,caliper:0x696b6e},
  22:{...gt3,...gtDiscs[22],spokes:12,shape:'mustang',finish:0x565860,caliper:0x424549},
  23:{...hyperDiscs[23],breadth:[9.5,11.5],pistons:[6,6],spokes:7,shape:'magnesium',bolts:0,finish:0x303236,caliper:0x222428},
  24:{...hyperDiscs[24],spokes:10,shape:'aero',bolts:0,finish:0x54585c,caliper:0x2e3437},
  25:{...hyperDiscs[25],spokes:9,shape:'senna',bolts:0,finish:0x47494c,caliper:0xe86b21},
  26:{...hyperDiscs[26],breadth:[9.5,12.5],pistons:[6,4],spokes:5,shape:'absolut',bolts:0,finish:0x232528,caliper:0xc6c9cb},
  27:{...hyperDiscs[27],pistons:[8,6],spokes:5,shape:'chiron',bolts:5,finish:0x24272b,caliper:0x202633},
  28:{...hyperDiscs[28],spokes:5,shape:'laferrari',bolts:0,finish:0x555659,caliper:0x37373a},
  29:{...hyperDiscs[29],breadth:[9.5,12.5],spokes:10,shape:'spyder',bolts:0,finish:0xa1a5ab,caliper:0xc7ec28},
  30:{...hyperDiscs[30],pistons:[6,4],spokes:7,shape:'huayra',bolts:0,finish:0x555557,caliper:0xc61c22},
  31:{...roadDiscs[31],breadth:[9,11.5],pistons:[4,4],spokes:5,shape:'slotted',bolts:0,finish:0xc1c2c3,caliper:0xa29067},
  32:{...roadDiscs[32],pistons:[6,6],spokes:5,shape:'nevera',bolts:5,finish:0xb59775,caliper:0x24282a},
  33:{...roadDiscs[33],breadth:[10,13],spokes:7,shape:'rs',bolts:0,finish:0xc31e28,caliper:0xffc108},
  34:{...roadDiscs[34],breadth:[8.5,10.5],spokes:5,shape:'star',bolts:5,finish:0xc4cbd2,caliper:0xf2ba18},
  35:{...hyperDiscs[35],breadth:[9.5,12],pistons:[10,4],spokes:5,shape:'revuelto',bolts:5,finish:0x252729,caliper:0xb5b6b9},
  36:{...roadDiscs[36],breadth:[10,10.5],spokes:9,shape:'nismo',bolts:5,finish:0x27282b,caliper:0xeec22b},
  37:{...roadDiscs[37],breadth:[9,10],spokes:5,shape:'supra',bolts:5,finish:0x303236,caliper:0xb01118,drilled:false},
  38:{...roadDiscs[38],breadth:[7,9],spokes:7,shape:'nsxr',bolts:5,finish:0xe1e3df,caliper:0x55565c,drilled:false,pairedSlots:6},
  39:{...compactBrakes[39],breadth:[7,7],spokes:8,shape:'mx5',bolts:4,finish:0x33353a,caliper:0x7b8084,drilled:false},
  40:{...raceFitments[40].rim,disc:rallyDiscs[40],pistons:[4,4],spokes:15,shape:'yaris',bolts:5,finish:0xa9abae,caliper:0x535253,drilled:false},
  41:{...raceFitments[41].rim,disc:rallyDiscs[41],pistons:[6,4],spokes:10,shape:'impreza',bolts:5,finish:0xb4934a,caliper:0x7f7770,drilled:false},
  42:{inch:[16,16],breadth:[9,9],disc:rallyDiscs[42],pistons:[4,4],spokes:12,shape:'quattro',bolts:5,finish:0xf3f1e7,caliper:0x756454,drilled:false},
  43:{...raceFitments[43].rim,disc:rallyDiscs[43],pistons:[4,2],spokes:16,shape:'disc',bolts:4,finish:0xe8e7dd,caliper:0x54504a,drilled:false},
  44:{...roadDiscs[44],breadth:[9.5,10.5],pistons:[6,1],spokes:5,shape:'g80',bolts:5,finish:0x25262a,caliper:0xb69351},
  45:{...roadDiscs[45],pistons:[10,4],spokes:5,shape:'avant',bolts:5,finish:0x343539,caliper:0xac222a},
  46:{...roadDiscs[46],breadth:[10,11],spokes:5,shape:'blackwing',bolts:5,finish:0x6b5749,caliper:0xad2522},
  47:{...roadDiscs[47],pistons:[6,4],spokes:5,shape:'ultra',bolts:5,finish:0x333439,caliper:0xf6c512},
  48:{...roadDiscs[48],breadth:[9.5,11.5],pistons:[10,4],spokes:5,shape:'taycan',bolts:5,finish:0x757779,caliper:0xcda65e},
  49:{...roadDiscs[49],breadth:[9.5,10.5],spokes:5,shape:'arachnid',bolts:5,finish:0x505054,caliper:0x343638,drilled:false},
  50:{...roadDiscs[50],inch:[19,19],breadth:[13,13],supplier:'EP9   SLICK',pistons:[6,6],spokes:5,shape:'ep9',bolts:0,finish:0x53565b,caliper:0x292b30,drilled:false},
  51:{...roadDiscs[51],breadth:[9.5,9.5],pistons:[4,1],spokes:5,shape:'ioniq',bolts:5,finish:0x16181d,caliper:0xd33c22,drilled:false},
  52:{...roadDiscs[52],breadth:[9.5,10.5],pistons:[10,1],spokes:5,shape:'alcione',bolts:5,finish:0xb9bdc2,caliper:0xf6c221},
  53:{...roadDiscs[53],breadth:[10.5,11.5],pistons:[10,4],spokes:5,shape:'milled',bolts:5,finish:0x9e8a67,caliper:0xf7cd2d},
  54:{...roadDiscs[54],pistons:[8,4],spokes:5,shape:'sport-sv',bolts:5,finish:0x34353a,caliper:0xf5d724},
  55:{...compactBrakes[55],breadth:[9.5,9.5],pistons:[4,2],spokes:10,shape:'fl5',bolts:5,finish:0x323438,caliper:0xcc2216,drilled:false},
  56:{...compactBrakes[56],pistons:[2,2],spokes:5,shape:'gti',bolts:5,finish:0x191b21,caliper:0xc41c1c,drilled:false},
  57:{...compactBrakes[57],pistons:[2,2],spokes:5,shape:'works',bolts:5,finish:0x1c1c1d,caliper:0x1c1c21,drilled:false},
  58:{...compactBrakes[58],breadth:[6,6],pistons:[2,0],spokes:10,shape:'fit',bolts:4,finish:0x2a2b30,caliper:0x9e9b95,drilled:false},
  59:{...compactBrakes[59],pistons:[2,2],spokes:5,shape:'nightshade',bolts:5,finish:0x8c6648,caliper:0x747371,drilled:false},
  60:{...gt3Road,...roadDiscs[60],finish:0xbac0c4},
  61:{...gt3Road,...roadDiscs[61],finish:0x444649}
}

for(const [carId,profile] of Object.entries(profiles)){
  if(!profile.inch)profile.inch=[roadRimInches(carId,true),roadRimInches(carId,false)]
}

export function brakePackage(id,front){
  const spec=profiles[id]??{...profiles[37],inch:[18,18],disc:[320,310]}
  const end=front?0:1,drum=!front&&spec.drumRear===true,lining=spec.disc[end]/2000
  const rotor=drum?lining+0.012:lining,vented=!drum&&(front||!spec.solidRear)
  const thickness=(spec.thick?.[end]??(front?35:vented?29:12))/1000
  const prototype=id>=6&&id<=11,competition=id>=15&&id<=22||prototype||id===50
  const tyreKind=prototype?'prototype':competition?'slick':spec.shape==='classic'||spec.shape==='historic'?spec.shape:'road'
  return {spec,drum,lining,prototype,rotor,thickness,vented,competition,tyreKind,carbonVents:spec.carbonVents,
    casting:id===52&&front?'urus':id===53&&front?'cayenne':id===54?'sport-sv':null,
    pistonCount:spec.pistons?.[end],padThickness:spec.pad?spec.pad[end]/1000:undefined,drilled:spec.drilled!==false,dimpled:spec.dimpled,pairedSlots:spec.pairedSlots,
    castBridge:id===29||id===33||id===48||id===53?'porsche-black':id===60||id===61?'porsche-white':
      id===31?'brembo':id===27?'bugatti':id===35||id===52&&front?'lamborghini':id===45&&front?'audi-ceramic':id===46?'blackwing':id===47?'ultra':id===50?'nextev':
      id===51&&front?'ioniq':id===54?'sport-sv':id===55&&front?'brembo-white':id===57&&front?'works':false,bellBolts:id===55&&front?10:12}
}

const distantSets=new WeakMap()

// Base coat response (metalness, roughness). The live wheel shader adds
// lacquer, brake dust and water on top. Fittings retain their own finishes.
const wheelCoatings={
  glossBlack:[0.34,0.213], enamel:[0.24,0.246], graphite:[0.55,0.345],
  satinBlack:[0.39,0.318], bronze:[0.73,0.305], silver:[0.81,0.252],
  cast:[0.66,0.396], powder:[0.28,0.348], motorsport:[0.62,0.329],
  polished:[0.82,0.219], forged:[0.74,0.27]
}
const wheelCoatByCar={
  3:'satinBlack',5:'satinBlack',11:'bronze',12:'cast',13:'cast',14:'bronze',
  23:'graphite',24:'graphite',25:'graphite',26:'satinBlack',27:'glossBlack',
  28:'graphite',29:'silver',30:'graphite',31:'cast',32:'bronze',33:'enamel',
  34:'silver',35:'satinBlack',36:'glossBlack',37:'glossBlack',38:'enamel',39:'satinBlack',
  40:'powder',41:'bronze',42:'powder',43:'powder',44:'glossBlack',45:'graphite',
  46:'bronze',47:'graphite',48:'graphite',49:'graphite',51:'glossBlack',52:'silver',
  53:'bronze',55:'satinBlack',56:'glossBlack',57:'glossBlack',58:'glossBlack',59:'bronze',
  60:'polished',61:'graphite'
}
function wheelCoat(id,competition){
  return wheelCoatings[wheelCoatByCar[id]??(competition?'motorsport':'forged')]
}

function slottedStar(side,face,front){
  const rows=[
    [39,0,0,24],[43,0,0,22.4],[49,0,0,18.5],[59,0,0,14],[72,0,0,10.5],[81,0,0,9],
    [81.25,44.8,0,8.96],[82,42,0,8.85],[84,39,0,8.55],[89,35.5,0,7.85],[95,32,0,7],
    [98,31,4,6.6],[102,30,6,6],[111,27,7.3,5],[125,24,8.5,4],
    [141,22.5,9.5,3.4],[154,22,10,3.1],[158,22.2,10.2,3],[161,22.6,10.4,3],
    [170,24,11,3.2],[179,27,11,3.6],[184,30,10,4],[187,33,7,4.2],
    [189,36,4,4.6],[190,38,0,4.9],[193,46,0,5.6],[195,56,0,6.4],
    [196,70,0,6.8],[196.6,88,0,7],[196.9,102,0,7.1],[197,0,0,7.2],[205,0,0,8]
  ]
  const vertices=[],indices=[],halfAngle=tau/10,seams=new Map()
  for(let arm=0;arm<5;arm++)for(const flank of [-1,1]){
    const direction=flank*side
    function triangle(first,second,third){
      if(first===second||second===third||first===third)return
      if(direction>0)indices.push(first,second,third)
      else indices.push(first,third,second)
    }
    let previous
    for(const [radius,width,slot,inset] of rows){
      const dish=front?0:9*Math.max(0,1-radius/160)**2
      const edge=width?Math.asin(width/radius):halfAngle
      const opening=Math.asin(slot/radius),span=edge-opening
      const depth=inset+dish
      const back=Math.min(39,depth+21)
      const bevel=Math.min(3.8/radius,span*0.23)
      const fillet=radius>=81&&radius<=197
      const slope=fillet?Math.max(0,1-(radius-81)/16)-Math.max(0,1-(197-radius)/15):0
      const outer=width?bevel*Math.sqrt(1-slope*slope):0,inner=slot?bevel*0.62:0
      const margin=slope*3.8
      const floor=slot?Math.min(back,depth+(radius-95)*0.34):depth
      const row=[]
      function vertex(angle,offset,distance=radius){
        const phase=(arm*2*halfAngle+flank*angle+tau)%tau
        const key=distance+':'+Math.round(phase*1e6)+':'+Math.round(offset*1e4)
        if(!seams.has(key)){
          seams.set(key,vertices.length/3)
          vertices.push(side*(face-offset/1000),distance*Math.cos(phase)/1000,distance*Math.sin(phase)/1000)
        }
        row.push(seams.get(key))
      }
      vertex(radius>158?opening:0,floor)
      vertex(opening,floor)
      vertex(opening,depth+(slot?2:0))
      vertex(opening+inner,depth)
      for(let step=1;step<6;step++)vertex(opening+inner+(span-inner-outer)*step/6,depth-0.3*Math.sin(step*Math.PI/6),radius-margin*(step/6)**2)
      vertex(edge-outer,depth,radius-margin)
      vertex(edge-outer*0.28,depth+(fillet?1.3:0),radius-margin*0.28)
      vertex(edge,depth+(fillet?4:0))
      vertex(edge,back)
      for(let step=5;step>0;step--)vertex(opening+span*step/6,back)
      vertex(opening,back)
      vertex(radius>158?opening:0,back)
      if(previous){
        for(let section=0;section<row.length-1;section++){
          if((section===0||section===row.length-2)&&radius>158&&radius<=190)continue
          if(section===11&&(radius<=81||radius>197))continue
          triangle(previous[section],row[section],row[section+1])
          triangle(previous[section],row[section+1],previous[section+1])
        }
      }
      previous=row
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

const golfLetters=[
  [[-14,23],[-9,25],[0,5],[9,25],[14,23],[3,1],[-3,1]],
  [[-26,7],[-23,11],[-11,-14],[-4,-1],[4,-1],[11,-14],[23,11],[26,7],[13,-21],[9,-21],[0,-5],[-9,-21],[-13,-21]]
].map(points=>new T.Shape(points.map(([horizontal,vertical])=>new T.Vector2(horizontal/1000,vertical/1000))))

const nSlash=new T.Shape([[1,0],[4,9],[8,9],[4,-3]].map(([horizontal,vertical])=>new T.Vector2(horizontal/1000,vertical/1000)))

const arachnidBranch=[[46,3,4,4],[52,7,6,3],[66,15,12,3.4],[78,19,15,4],[87,23,17,4],[92,28,14,4.2],[104,34,14,4.4],
  [131,48,15,4.8],[160,63,17,5.2],[191,80,19,5.3],[218,95,23,5.1],[226,99,25,5.1],[231,102,26,5.6],[235,104,27,6.4]]

function arachnidEmblem(){
  const crown=new T.Shape()
  crown.moveTo(-0.02,0.011);crown.quadraticCurveTo(0,0.018,0.02,0.011)
  crown.lineTo(0.019,0.009);crown.quadraticCurveTo(0,0.015,-0.019,0.009)
  const stem=new T.Shape([[-18,8],[-10,10],[-4,10.5],[0,6],[4,10.5],[10,10],[18,8],[13,3],
    [11,6],[6,6],[4,4],[0,-21],[-4,4],[-6,6],[-11,6],[-13,3]].map(([horizontal,vertical])=>new T.Vector2(horizontal/1000,vertical/1000)))
  return [stem,crown]
}

const roadForgings={
  touring:[{depth:20,path:[[39,0,12,30],[61,0,15,20,7],[91,0,13,16,7],[114,0,12,11.84,5.18]]},
    ...[-1,1].map(flank=>({depth:20,
      path:[[95,5,7,14.4,6.3],[119,9,6.4,10.4,4.55],[153,14,6,5.76,2.52],[-49,22,6,3],[-24,28,7,2],[-12,31,10,6]]
        .map(([reach,sweep,half,inset,dish])=>[reach,flank*sweep,half,inset,dish])
    }))],
  swept:[{depth:20,path:[[44,0,16,31],[89,-2,15,20],[154,7,11,9],[202,21,12,4],[-16,41,20,6]]},
    {depth:20,path:[[112,0,8,21],[175,-12,8,14],[213,-19,11,9],[-9,-18,20,9]]}],
  solid:[{depth:20,path:[[43,0,20,31],[92,-5,15,13],[228.6*0.72,1,11,2],[-9,6,19,6]]}],
  blade:[{depth:20,path:[[43,9,23,31],[97,13,19,13],[228.6*0.72,3,14,3],[-11,-14,22,6]]},
    {depth:20,path:[[57,9,13,34],[100,26,12,18],[228.6*0.66,41,10,7],[-14,54,14,7]]}],
  fork:[-1,1].map(flank=>({depth:20,
    path:[[44,8,7,29],[111,9,8,12],[228.6*0.68,58*0.44,6,6],[-14,58,9,7]]
      .map(([reach,sweep,half,inset])=>[reach,flank*sweep,half,inset])
  })),
  alcione:[{depth:23,path:[[37,0,29,22,6],[51,0,25,17,6],[69,0,23,14,6],[88,0,24,12,6],[129,0,21,8],
    [183,0,18,4],[216,0,20,2],[235,0,24,2.5],[244,0,29,3],[254,0,37,6]]}],
  milled:[{depth:24,path:[[35,0,22,17],[49,0,23,17,4],[63,0,20,16,4],[76,0,13,15,4],[84,0,9,16,4]]},
    ...[-1,1].map(flank=>({depth:25,flank,
      path:[[40,27,12,18,4],[59,33,14,16,4],[71,35,13,15,4],[85,38,10.5,13,4],[117,44,9,9],[167,52,8.2,5],
        [205,58,8,3],[217,59,8,2.5],[226,58,8,2.5],[240,54,9,2.5],[251,50,11,2.7],[259,47,13,3],[267,44,19,4]]
        .map(([reach,sweep,half,inset,dish])=>[reach,flank*sweep,half,inset,dish,Math.PI/5])
    }))],
  'sport-sv':[{depth:22,path:[[33,0,24,21,5],[51,0,25,18,5],[72,0,28,15,5],[85,0,29,14,5],[94,0,23,13,5],[99,0,14,13,5]]},
    ...[-1,1].map(flank=>({depth:26,
      path:[[70,14,14,15,5],[92,19,16,13,5],[108,25,15,12,5],[132,34,13.5,10],[155,43,13,6.5],[173,50,13,4],
        [192,56,13,2.5],[223,65,13,2],[257,75,14,3],[266,77,15,3],[273,78,18,4]]
        .map(([reach,sweep,half,inset,dish])=>[reach,flank*sweep,half,inset,dish])
    }))],
  arachnid:[{depth:18,path:[[41,0,2,8],[51,0,14,5],[68,0,26,4.3,1.5],[81,0,31,4.3,1.5],[87,0,19,5.3,1.5],[91,0,4,7.3,1.5]]},
    ...[-1,1].map(flank=>({depth:20,stations:[0,6,-1],
      path:arachnidBranch.map(([reach,sweep,half,inset])=>[reach,flank*sweep,half,inset,Math.max(0,141-reach)*0.024])
    }))],
  ep9:[...[-1,1].map(flank=>{
    const path=[[44,7,15,28],[62,11,12.5,21],[82,14,11,15],[112,19,9,9],[144,28,8.5,5],[172,39,8.4,2],
      [198,52,9,1],[213,60,11,2],[-22,64,14,6]].map(([reach,sweep,half,inset])=>[reach,flank*sweep,half,inset])
    return {path,depth:20,cut:path.map(([reach,sweep,half,inset])=>[reach,sweep+flank*half*0.22,half*0.52,inset-0.42])}
  }),{depth:4,finish:6,path:[[72,0,4.5,19],[83,0,6.2,16],[98,0,8,13.5],[120,0,14,10],[147,0,22,7],[163,0,28,6]]}],
  ultra:[{depth:20,path:[[41,0,23,30],[59,0,31,21,4],[78,0,37,17,4],[89,0,29,14,4],[98,0,16,13,4]]},
    ...[-1,1].map(flank=>({depth:20,
      path:[[64,13,19,21,4],[90,24,17,14,4],[100,36,16,11,4],[116,43,12,9],[150,53,10,4],[206,71,9,2],[-36,81,11,4],[-26,85,17,7]]
        .map(([reach,sweep,half,inset,dish])=>[reach,flank*sweep,half,inset,dish])
    }))],
  taycan:[{depth:17,path:[[33,0,18,17,5],[48,0,21,16,5],[65,0,19,14,5],[76,0,18,12,5],[86,0,11,10,5]]},
    ...[-1,1].map(flank=>({depth:16,polish:0.63,
      path:[[63,7,11,14,5],[76,12,11,12,5],[84,17,9,10,5],[99,26,7,8],[129,44,6,5],[174,69,5.8,3],[207,87,5.6,2],[230,101,6.2,2.5],[234,103,8,4]]
        .map(([reach,sweep,half,inset,dish])=>[reach,flank*sweep,half,inset,dish])
    }))],
  ioniq:[-1,1].flatMap(flank=>[
    [[38,15,12,16],[50,19,10,14],[69,20,10,11],[103,22,10,7],[156,26,10,4.4],[169,27,11,3.8],[182,28,12,3.5],[228,32,12,3.4],[253,34,13,4.6]],
    [[161,27,9,4.4],[171,34,9,4.1],[193,57,9,3.9],[214,80,8,3.8],[234,102,8,4.4]]
  ].map((rows,branch)=>{
    const path=rows.map(([reach,sweep,half,inset])=>[reach,flank*sweep,half,inset])
    return {depth:17,path,cutDepth:1.2,cut:path.map(([reach,sweep,half,inset])=>[reach,sweep,branch?3.1:4.5,inset-0.54])}
  })),
  spyder:[-1,1].map(flank=>({depth:16,stations:[0,5,9,-1],polish:0.49,
    path:[[53,12,7,30],[68,13,6.8,19,5],[83,14,6,16,5],[115,15,5.8,10.24,3.2],[153,16,5.7,6],
      [-67,17,5.5,3],[-59,19,5.4,3],[-45,31,5.3,3],[-36,37,5.7,3],[-26,39,6,3],[-17,38,7,4],[-13,34,9,6]]
      .map(([reach,sweep,half,inset,dish])=>[reach,flank*sweep,half,inset,dish])
  })),
  nevera:[{depth:20,path:[[38,0,16,22,4],[52,0,22,15,4],[65,0,25,12,4],[79,0,23,10,4],[90,0,10,9,4]]},
    ...[-1,1].map(flank=>({depth:16,
      path:[[58,flank*12,13,14,4],[77,flank*18,12,10,4],[97,flank*23-3,9,9],[138,flank*34-9,7,5],
        [182,flank*47-16,6,3],[213,flank*56-22,6,2],[228,flank*60-24,8,3],[flank>0?240:231,flank*61-25,9,4]]
    })),
    {depth:12,path:[[129,18,6,9],[153,15,5,7],[173,7,4,5],[197,-13,3.5,4],[226,-41,3.5,4],[241,-52,6,6]]},
    {depth:12,path:[[158,-54,5,8],[180,-58,4,6],[207,-46,3.5,5],[234,-24,3.5,4],[243,-15,6,6]]}],
  g80:[...[-1,1].flatMap(flank=>[
    {depth:17,path:[[52,0,15,27,4],[77,0,13,19,4],[98,0,9,15,4],[109,0,11,13,4],[131,0,9,10],
      [183,0,7,5],[-33,0,7.5,2],[-18,0,9,2.5],[-8,0,14,6]].map(row=>[...row.slice(0,4),row[4]??0,flank*Math.PI/10])},
    {depth:14,path:[[63,flank*2,5,22,4],[81,flank*22,6,17,4],[90,flank*30,6,16,4]]},
    {depth:15,path:[[96,flank*31,7,17,4],[112,flank*13,6,12],[117,flank*10,5,11]]}
  ]),{depth:14,path:[[111,0,14,12.5],[116,0,13,11.3],[120,0,10,12]]}],
  rs:[{depth:16,path:[[88,0,5,19,4],[96,0,12,17,4],[108,0,12,13],[117,0,7,11]]},
    ...[-1,1].map(flank=>({depth:16,stations:[0,4,7,-1],
      path:[[43,14,8,28,4],[52,16,6.7,26,4],[64,14,5.8,23,4],[87,7,5.7,19,4],[98,5,7,17,4],[108,6,7.5,13],
        [119,10,6.5,9],[153,21,5.5,4],[198,37,5.3,1],[-35,46,5.8,1],[-18,55,7,3],[-14,57,9,5]]
        .map(([reach,sweep,half,inset,dish])=>[reach,flank*sweep,half,inset,dish])
    }))],
  revuelto:[{depth:19,path:[[30,0,14,23,5],[52,0,19,17,5],[74,0,16,13,5],[112,0,12,8],[128,0,14,6],[139,0,16,5],[148,0,8,5]]},
    ...[-1,1].map(flank=>({depth:17,stations:[0,2,-1],
      path:[[124,6,8,7],[139,9,10,5],[154,20,9,4],[-46,68,8,3],[-36,76,9,3],[-28,82,14,5]]
        .map(([reach,sweep,half,inset])=>[reach,flank*sweep,half,inset])
    }))],
  fit:[{depth:20,stations:[0,2,5,-1],
    path:[[56,0,14,18],[71,-2,15,12],[82,-4,12,8],[110,-7,11,4.2],[139,-8,11,3.8],[154,-8,12,3.7],[163,-6,14,3.7],[181,0,18,3.8],[195,2,20,4.6]]
  }],
  nightshade:[{depth:20,path:[[31,0,17,21],[42,0,16,17],[54,0,16,13.5],[67,0,11,11]]},
    ...[-1,1].map(flank=>({depth:21,flank,
      path:[[45,7,9,16],[59,11,11,13],[68,15,10,11],[83,24,9,9],[119,49,8.5,5.6],[151,71,8,3],[178,90,8,2],[186,95,9.5,2.5],[193,98,12,4]]
        .map(([reach,sweep,half,inset])=>[reach,flank*sweep,half,inset])
    }))],
  mx5:[{depth:18,path:[[38,0,15,27],[54,0,14,20],[67,0,15,14],[78,0,13,11]]},
    ...[-1,1].map(flank=>({depth:16,
      path:[[56,6,7,19],[75,8,7.5,11],[93,11,7,8],[134,18,6.7,4],[179,23,7.5,2],[-22,25,8,2],[-12,27,10,5.5]]
        .map(([reach,sweep,half,inset])=>[reach,flank*sweep,half,inset])
    }))],
  gti:[...[
    [[38,0,13,18],[50,0.09,14,15],[72,0.24,14,11],[98,0.32,13,7],[135,0.385,14,5],[172,0.422,15,3.8],[206,0.448,15,3.4],[232,0.46,16,3.6]],
    [[38,0,13,18],[50,0,15,15],[72,0.04,17,11],[98,0.086,19,7],[135,0.175,19,5],[172,0.223,20,3.8],[206,0.257,22,3.4],[232,0.285,25,3.6]]
  ].map((rail,branch)=>({depth:18,stations:[0,2,4,-1],cutDepth:1.2,
    path:rail.map(([reach,shift,half,inset])=>[reach,0,half,inset,0,(branch?1:-1)*Math.atan((half-5)/reach)-shift]),
    cut:rail.map(([reach,shift,half,inset])=>[reach,0,reach<80?3.4:5,inset-0.55,0,-shift])
  })),{
    depth:16,cutDepth:1.2,
    path:[[138,0,9,7,0,-0.07],[178,0,15,5,0,-0.047],[231,0,19,4,0,0.014]],
    cut:[[148,0,1.2,5.6,0,-0.067],[183,0,4,4,0,-0.038],[233,0,5.8,3,0,0.015]]
  }],
  fl5:[{
    depth:17,
    path:[[53,0,18,28],[59,0,18,26],[76,0,16,22],[90,0,12,15],[123,0,9.6,9],[160,0,9,5],[195,0,9,2.7],
      [-24,0,9.8,2.4],[-14,0,12,3.5],[-8,0,17,6]],
    stations:[0,3,5,-1]
  }],
  works:[-1,1].map(flank=>{
    const path=[[42,0,8,16],[46,6,9,15],[53,10,10,14],[68,10,10,12],[73,12,12,11],[77,21,13,9],
      [82,29,14,8],[91,32,14,7],[108,34,14,5],[155,38,13,3.5],[195,40,12,3.3],[216,41,12,4]]
      .map(([reach,sweep,half,inset])=>[reach,flank*sweep,half,inset])
    return {depth:20,path,stations:[0,3,6,-1],cutDepth:1.2,
      cut:path.map(([reach,sweep,half,inset])=>[reach,sweep,reach<69?4:half-4,inset-0.55])}
  }),
  z06gt3:[-1,1].map(flank=>({
    depth:19,
    path:[[44,8,9,29],[68,9,8,20],[91,10,7.5,15],[111,12,7,12],[154,25,6.5,6],
      [176,36,6.5,5],[191,46,7,4.5],[202,53,8,5],[209,58,10,7]]
      .map(([reach,sweep,half,inset])=>[reach,flank*sweep,half,inset])
  })),
  mustang:[{
    depth:19,
    path:[[43,0,17,31,3],[60,-2,15,24,3],[78,-4,13,18,2],[92,-5,12,13,1],[154,1,8,3],
      [173,2,8,2],[-35,4,9,2.5],[-22,5,11,4],[-9,6,16,6]]
  }],
  mp44:[{
    depth:20,
    path:[[39,0,20,28],[57,0,18,23],[78,0,16,18],[98,0,14,12],[112,0,13,9],
      [126,0,14,8.5],[134,0,15,8.5],[140,0,17,9],[-20,0,19.5,10]]
  }],
  lotus79:[{
    depth:20,
    path:[[39,0,30,28],[55,0,28,23],[78,0,24,18],[96,0,21,13],[112,0,20,9],
      [126,0,22,8.5],[134,0,24,8.8],[140,0,27,9.3],[-20,0,29,10]]
  }],
  '917k':[{
    depth:20,
    path:[[43,0,32.4,30],[66,0,28,25],[87,0,24,22],[106,0,22,19],[126,0,21,16],
      [142,0,22,13],[154,0,24,11.5],[164,0,27,10.5],[-20,0,30,10]]
  }],
  gt40:[{
    depth:20,
    path:[[43,0,19,30],[66,0,16,25],[87,0,14,22],[108,0,12.7,18],[126,0,12.2,16],
      [142,0,12.6,13],[154,0,13.5,11.5],[164,0,15,10.5],[-20,0,17.5,10]]
  }],
  '330p4':[{
    depth:20,
    path:[[43,0,32,27],[58,0,32,22],[71,0,31,19],[87,0,27,16],[105,0,22,14],
      [125,0,19,12.5],[137,0,18,12],[154,0,21,11.5],[163,0,26,11.2],[-21,0,31,11]]
  }],
  gt3r:[{
    depth:19,
    path:[[43,0,19,30,3],[62,0,16,22,3],[81,0,13,16,2],[104,0,11,9,1],[154,0,9,3],
      [185,0,9.5,2],[-34,0,10,2.4],[-19,0,12,4],[-10,0,18,6]]
  }],
  m4gt3:[{
    depth:20,
    path:[[43,9,23,31,3],[67,12,22,21,3],[97,13,19,13,2],[125,8,16,7],[154,3,14,3],
      [175,-2,13,2.4],[-31,-9,15,3],[-19,-12,18,4],[-11,-14,22,6]]
  },{
    depth:17,
    path:[[57,9,13,34,3],[80,20,13,24,3],[100,26,12,18,2],[125,34,11,11],[154,42,10,7],
      [175,47,10,6],[192,50,11,5],[205,52,12,5],[215,54,14,7]]
  }],
  gtrgt3:[{
    depth:21,
    path:[[43,0,26,31],[61,0,25,24],[79,0,22,17],[104,0,19,11],[154,0,16,4],
      [182,0,16.5,3],[-35,0,18,3],[-22,0,20,4],[-10,0,25,6]]
  }],
  '499p':[{
    depth:20,
    path:[[43,0,20,30,4],[62,0,19,23,4],[82,0,16,15,3],[113,0,13,8,2],[154,0,11,3],
      [179,0,10.2,2],[-32,0,12,2.5],[-21,0,15,3.5],[-10,0,20,6]]
  }],
  '9x8':[-1,1].map(flank=>({
    depth:18,
    path:[[44,8,9,29],[65,9,9,24],[89,11,8,16],[111,14,8,12],[154,26,7,6],
      [178,39,7,4],[195,49,8,4],[204,54,9,5],[209,58,11,7]]
      .map(([reach,sweep,half,inset])=>[reach,flank*sweep,half,inset])
  })),
  gr010:[{
    depth:19,stations:[0,3,5,-1],
    path:[[43,0,20,31,3],[58,-1,19,25,4],[76,-3,17,19,4],[92,-5,15,13,3],[123,-2,12,6,1],
      [154,0,10.5,3],[177,2,10,2],[-30,4,12,2.5],[-18,5,15,4],[-9,6,19,6]]
  }],
  endurance:[{
    depth:20,
    path:[[44,0,22,30],[68,0,18,17,5],[91,0,15,12],[104,0,16,10]]
  },...[-1,1].map(flank=>({
    depth:20,
    path:[[82,7,8,14],[106,10,7,9],[136,17,7,6],[178,29,7,4],[-30,34,8,3],[-15,40,12,7]]
      .map(([reach,sweep,half,inset])=>[reach,sweep*flank,half,inset])
  }))],
  yaris:[{
    depth:19,
    path:[[43,0,12,32],[62,0,10,25],[76,0,9,20],[109,0,7,11],[154,0,6.2,6],
      [178,0,6,5],[-25,0,8,3],[-18,0,10,4],[-11,0,13,6]]
  }],
  impreza:[{
    depth:20,
    path:[[46,0,16,32],[65,0,15,24],[75,0,13,20],[96,0,12,14],[119,0,11,9],
      [154,0,10.5,7],[-34,0,11,6],[-22,0,13,6.6],[-11,0,17,8]]
  }],
  quattro:[{
    depth:19,
    path:[[45,-6,11,26],[63,-6,10,19],[82,-6,9,14],[111,-3,8.3,11],[138,0,8,10],
      [154,2,8.2,9],[171,4.5,9,8],[-22,5.5,11,8],[-17,6,12,9]]
  }],
  disc:[{
    depth:19,
    path:[[121,0,16,9],[132,0,14,7.8],[137,0,13,7],[145,0,10.5,4.5],[153,0,9,3],
      [175,0,8.7,2],[-23,0,9,2],[-16,0,12,4],[-11,0,16,6]]
  }],
  aero:[{
    depth:20,
    path:[[43,0,14,29],[92,0,11,15],[146,-2,9,6],[166,-3,10,5],[-45,-5,10,4],[-12,-9,16,7]]
  }],
  nismo:[{
    depth:21,
    path:[[58,0,24,27,5],[69,0,23,23,5],[77,0,19,19,4],[87,0,14,16,3],[101,0,11,12,2],
      [129,0,10,7,1],[165,0,9.1,4],[205,0,9.3,3],[222,0,10,3.4],[232,0,12,4.4],[241,0,21,7]]
  }],
  supra:[{
    depth:21,
    path:[[35,0,17,24,5],[51,0,17,19,5],[67,0,21,15,4],[83,-1,23,11,3],[97,-2,21,8.5,2],
      [112,-3,18,6,1],[142,-7,13,4],[182,-12,10,3],[211,-15,9.5,2.6],[221,-16,10,3],[230,-17,16,5]],
    cut:[[67,9,1,14.6,4],[83,6,5,10.6,3],[97,3,7,8.1,2],[112,-1,8,5.6,1],[142,-7,7.8,3.6],
      [182,-12,6.7,2.6],[211,-15,6.5,2.2],[221,-16,7,2.6],[230,-17,11,4.6]]
  },{
    depth:17,
    path:[[42,11,11,26,5],[55,15,9,21,4],[70,19,8,17,3],[82,23,8,13,2],[96,29,8,10,1],
      [127,42,7.5,7],[159,56,7,5.4],[191,70,7,4],[211,79,7.5,4.5],[216,81,10,6]]
  }],
  nsxr:[{
    depth:20,
    path:[[53,0,23,23,5],[68,0,22,17,4],[78,0,19,13,3],[93,0,16,9,2],[121,0,14,5.4,1],
      [154,0,13.5,3],[177,0,14,2.6],[190,0,15,3],[198,0,17.5,4],[205,0,23,6]]
  }],
  magnesium:[{
    depth:18,
    path:[[40,0,19,31,4],[56,0,19,24,5],[71,0,18,18,5],[94,0,15,12,4],[133,0,12,8,2],
      [177,0,11,5,1],[-45,0,10,3.8],[-26,0,13,4],[-14,0,21,6]]
  }],
  star:[{
    depth:20,
    path:[[46,0,31,31,3],[61,0,30,22,5],[74,0,27,15,6],[90,0,22,11,5],[115,0,18,8,3],
      [153,0,16,4,1],[185,0,16,2],[214,0,18,1.8],[-32,0,19,2],[-20,0,23,3],[-10,0,30,6]]
  }],
  laferrari:[{
    depth:21,
    path:[[52,0,36,21,5],[61,0,31,17,5],[67,0,26,15,5],[74,0,22,13,5],[87,0,19,11,5],
      [110,0,17,8.5,2.5],[141,0,15.5,4.6,1.35],[180,0,13.6,2],[-37,0,13,1.5],
      [-24,0,13.6,1.8],[-14,0,16,3],[-6,0,24,6]]
  }],
  chiron:[{
    depth:19,polish:0.8,
    path:[[32,22,9,21,4],[55,22,9,17,4],[84,22,8,13,4],[122,22,8,8],[167,22,9,4],
      [-32,22,11,2],[-19,22,12,2],[-12,22,14,3],[-6,22,21,4]]
  },{
    depth:15,polish:0.53,
    path:[[56,-47,6,22,4],[61,-55,5.5,16,4],[96,-25,5,11],[117,-8,5,8],
      [125,-4,5,7],[133,-2,5,6],[-34,-2,5,4],[-12,-2,6,6]]
  }],
  huayra:[-1,1].map(flank=>({
    depth:18,polish:0.79,
    path:[[42,10,10,20,4],[55,12,12,16,4],[62,12,11,14,4],[66,12,8.5,13,4],[73,12,6.8,12,4],[107,12,5.6,9],
      [157,12,5.3,4],[-48,12,5.4,2],[-31,12,5.9,2],[-23,12,7,2.5],[-17,12,11,3],[-14,12,12,3],[-9,12,12,4]]
      .map(([reach,sweep,half,inset,dish])=>[reach,sweep*flank,half,inset,dish])
  })),
  senna:[...[-1,1].map(flank=>({
    depth:15,
    path:[[48,16.5,6.8,26],[56,16,5,22],[63,13,4.7,20],[74,7,4.5,17],[80,5,4.9,16],[88,3.5,5.8,15]]
      .map(([reach,sweep,half,inset])=>[reach,sweep*flank,half,inset,4])
  })),{
    depth:16,
    path:[[80,0,4,18,4],[89,0,9,15,4],[97,0,9.5,13,4],[122,0,9,9],[165,0,7.5,5],
      [205,0,7,3],[227,0,7.5,3],[235,0,9,3.5],[-11,0,16,6]]
  }]
}

const distantSlots=[
  {depth:21,path:[[39,0,29,24,5],[81,0,44,9,2],[158,0,22,3]]},
  ...[-1,1].map(flank=>({depth:21,path:[[158,flank*11,11,3],[174,flank*18,7,3.4],[190,flank*19,19,4.9]]})),
  {depth:21,path:[[190,0,38,4.9],[194,0,45,6],[201,0,56,8]]}
]

function distantSpokes(rim,face,spokes,shape,front){
  const width=shape==='absolut'?0.014:Math.min(0.021,0.142/spokes)
  const root=0.043,tip=rim-0.012
  const vertices=[],indices=[]
  function connect(base){
    for(let cell=base;cell<vertices.length/3-4;cell++){
      const next=cell%4===3?cell-3:cell+1
      indices.push(cell,cell+4,next,next,cell+4,next+4)
    }
  }
  const forgings=shape==='slotted'?distantSlots:roadForgings[shape]
  if(forgings){
    for(let index=0;index<spokes;index++){
      const flank=(shape==='fit'||shape==='quattro')&&index%2===0?-1:1
      const angle=(index+(shape==='mx5'?0.5:0))*tau/spokes+(shape==='fit'?flank*0.047:0)
      for(const {path,depth,stations} of forgings){
        const start=vertices.length/3
        const base=shape==='chiron'?path[1]:shape==='huayra'?path[2]:path[0]
        const rows=stations?stations.map(station=>path.at(station)):[base,path[Math.floor(path.length/2)],path.at(-1)]
        for(const [reach,sweep,half,inset,dish=0,twist=0] of rows){
          const cosine=Math.cos(angle+twist),sine=Math.sin(angle+twist)
          const radius=reach<0?rim*1000+reach:reach
          for(const [edge,back] of [[-1,0],[1,0],[1,depth],[-1,depth]]){
            const tangent=flank*sweep+edge*(reach<0&&reach===path.at(-1)[0]?path.at(shape==='huayra'?-4:-2)[2]:half)
            vertices.push(face-(inset+back+(front?0:dish))/1000,(radius*cosine-tangent*sine)/1000,(radius*sine+tangent*cosine)/1000)
          }
        }
        connect(start)
      }
    }
  }else if(shape==='avant'||shape==='blackwing'){
    const avant=shape==='avant'
    const stem=avant?[[42,0,18,18],[134,0,11,5],[179,0,16,3]]:[[40,21,10,23],[94,26,11,13],[226,24,10,5]]
    const branch=avant?[[166,6,7,3],[194,28,9,2],[254,88,12,8]]:[[99,30,6,13],[136,46,5,9],[207,95,6,6]]
    for(let index=0;index<spokes;index++){
      const angle=(index+(avant?0:0.5))*tau/spokes
      const cosine=Math.cos(angle),sine=Math.sin(angle)
      for(const path of [stem,branch])for(const flank of avant&&path===stem?[0]:[-1,1]){
        const start=vertices.length/3
        for(const [reach,sweep,half,inset] of path)for(const [edge,back] of [[-1,0],[1,0],[1,16],[-1,16]]){
          const tangent=flank*sweep+edge*half
          vertices.push(face-(inset+back)/1000,(reach*cosine-tangent*sine)/1000,(reach*sine+tangent*cosine)/1000)
        }
        connect(start)
      }
    }
  }else for(let index=0;index<spokes;index++){
    const base=vertices.length/3
    const angle=index*tau/spokes
    for(const step of [0,0.48,1]){
      const radial=T.MathUtils.lerp(root,tip,step)
      const half=width*(step===0?1.37:step===1?1.19:0.82)
      const depth=face-(step===0?0.026:step===1?0.005:0.009)
      const cosine=Math.cos(angle),sine=Math.sin(angle)
      for(const [offset,inset] of [[-half,0],[half,0],[half,0.016],[-half,0.016]]){
        vertices.push(depth-inset,radial*cosine-offset*sine,radial*sine+offset*cosine)
      }
    }
    connect(base)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function distantCaliper(fit,pistons){
  const span=pistons===1?0.34:pistons>=8?0.61:0.52
  const outer=Math.min(fit.rotor+0.009,fit.barrel-0.003)
  const vertices=[],indices=[]
  for(let station=0;station<=6;station++){
    const angle=(station/3-1)*span,taper=Math.abs(station-3)/3
    const depth=fit.thickness/2+0.021-0.009*taper*taper
    const inside=fit.rotor*(0.725+0.045*taper)
    for(const [axial,radius] of [[depth,inside],[depth,outer],[-depth,outer],[-depth,inside]]){
      vertices.push(axial,Math.sin(angle)*radius,Math.cos(angle)*radius)
    }
    if(!station)continue
    const base=station*4
    for(let corner=0;corner<4;corner++){
      const first=base+corner,next=base+(corner+1)%4
      indices.push(first-4,first,next-4,first,next,next-4)
    }
  }
  indices.push(0,1,2,0,2,3,24,26,25,24,27,26)
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function distantParts(depth,radius,front,id){
  const modern=id===1||id===2||id===4,covered=id===1||id===2
  const options=brakePackage(id,front),{spec,drum,rotor,thickness}=options
  const end=front?0:1,rim=spec.inch[end]*0.0127
  const half=depth/2,bead=modern?half-0.021:spec.breadth?spec.breadth[end]*0.0127:half-0.01
  const lip=bead+0.01,historic=spec.shape==='classic'||spec.shape==='historic'
  const face=historic?lip*(front?0.74:0.51):lip-0.008,plane=face-0.068
  const spokes=covered?0:id===4?12:spec.spokes
  const machining=options.competition&&!options.carbonVents||options.pairedSlots?{slotted:true,pairedSlots:options.pairedSlots}:!modern&&!drum&&options.drilled?{dimpled:options.dimpled}:null
  const fit={rotor,thickness,plane,drum,rim,lip,barrel:rim-0.017,spokes,shape:modern?'solid':spec.shape,machining}
  function turn(section,segments=32){
    const shell=turnedProfile(section.map(([distance,axial])=>new T.Vector2(distance,axial)),segments)
    return shell.rotateZ(-Math.PI/2)
  }
  function pack(geometry){
    const {position,normal}=geometry.attributes
    const points=Int16Array.from(position.array,value=>Math.round(value*32767))
    const packed=Int8Array.from(normal.array,value=>Math.round(T.MathUtils.clamp(value,-1,1)*127))
    geometry.setAttribute('position',new T.BufferAttribute(points,3,true))
    geometry.setAttribute('normal',new T.BufferAttribute(packed,3,true))
    return trimCollapsedFaces(geometry)
  }
  const contactHalf=(modern?(front?0.1525:0.2025):(rallyTreads[id]??depth)/2)*0.84
  const tyreShoulder=Math.max(contactHalf+0.004,half-0.014)
  const tyre=pack(turn([[rim-0.003,-bead],[radius-0.029,-half],[radius-0.004,-tyreShoulder],
    [radius-0.001,-contactHalf],[radius,0],[radius-0.001,contactHalf],[radius-0.004,tyreShoulder],
    [radius-0.029,half],[(rim+radius)/2,half],[rim-0.003,bead]],distantTyreSegments))
  const hoop=turn(historic?[[rim,-bead],[rim,lip-0.005],[rim-0.007,lip],[rim-0.018,lip-0.01],
    [rim-0.022,face-0.006],[rim-0.024,face-0.015],[rim-0.017,face-0.023],[rim-0.017,-bead],[rim,-bead]]:
    [[rim,-bead],[rim,lip-0.005],[rim-0.007,lip],[rim-0.017,lip-0.006],[rim-0.017,-bead],[rim,-bead]])
  const inner=rotor*0.42
  fit.hub={inner:inner+0.004,outer:0.058,plane:face-0.035}
  const cap={magnesium:[0.026,[8,80,250]],star:[0.025,[250,165,8]],laferrari:[0.023,24],senna:[0.033,46],slotted:[0.022,9],chiron:[0.021,12],huayra:[0.029,15],absolut:[0.016,[255,67,2]],aero:[0.016,32],nsxr:[0.031,[255,252,247]],
    touring:[0.033,11],spyder:[0.033,13],nevera:[0.021,11],g80:[0.021,13],rs:[0.033,11],revuelto:[0.021,9],fl5:[0.031,12],works:[0.03,10],gti:[0.031,9],mx5:[0.027,21],fit:[0.027,15],nightshade:[0.028,9],supra:[0.026,9],
    alcione:[0.021,11],milled:[0.029,18],'sport-sv':[0.031,14],arachnid:[0.029,11],ep9:[0.022,26],ultra:[0.031,18],taycan:[0.03,195],ioniq:[0.03,12],yaris:[0.029,16],impreza:[0.026,26],quattro:[0.023,37],disc:[0.027,14]}[spec.shape]
  const hub=turn([[0,plane-thickness-0.002],[fit.hub.inner,plane-thickness-0.002],[fit.hub.inner,plane+0.001],
    [inner-0.004,plane+0.005],[0.042,face-0.044],[fit.hub.outer,fit.hub.plane],[fit.hub.outer,face-0.017],
    [0.035,face-0.011],[cap?.[0]??0.029,face+0.003],[0,face+0.003]],12)
  const pieces=[hoop,hub]
  const honda=spec.shape==='nsxr'||spec.shape==='fl5'||spec.shape==='fit'
  const toyota=spec.shape==='nightshade'||spec.shape==='supra'
  if(toyota){
    const rings=[[21,14.5,0],[15.9,6.5,7],[6.2,13.5,0]].map(([width,height,rise],index)=>{
      const ring=new T.RingGeometry(0.72,1,16).rotateY(Math.PI/2).scale(1,height/1000,width/1000)
      ring.deleteAttribute('uv')
      return ring.translate(face+0.0033+index*0.0002,rise/1000,0)
    })
    pieces.push(mergeGeometries(rings))
  }
  if(honda){
    const outline=[[-14,14],[-9,14],[-6,3],[6,3],[9,14],[14,14],[12,-14],[7,-14],[6,-3],[-6,-3],[-7,-14],[-12,-14]]
    const badge=new T.ShapeGeometry(new T.Shape(outline.map(([along,rise])=>new T.Vector2(along/1000,rise/1000))))
    badge.deleteAttribute('uv')
    pieces.push(badge.rotateY(Math.PI/2).translate(face+0.0033,0,0))
  }
  if(spec.shape==='works')pieces.push(turn([[0.0267,face+0.0033],[0.02835,face+0.0033]],20))
  if(spec.shape==='ultra')pieces.push(turn([[rim-0.009,lip+0.0003],[rim-0.006,lip+0.0003]],32))
  if(spec.shape==='milled'){
    const pocket=[[rim-0.023,face-0.02],[rim-0.019,face-0.009],[rim-0.016,face-0.009],[rim-0.012,face-0.014]]
    const arcs=Array.from({length:spokes},(_,index)=>{
      const arc=new T.LatheGeometry(pocket.map(point=>new T.Vector2(...point)),8,index*tau/spokes-Math.PI/2-0.419,0.838)
      arc.deleteAttribute('uv')
      return arc.rotateZ(-Math.PI/2)
    })
    pieces.push(mergeGeometries(arcs))
  }
  if(spec.shape==='arachnid'){
    const badge=new T.ShapeGeometry(arachnidEmblem(),3).rotateY(Math.PI/2).translate(face+0.0033,0,0)
    badge.deleteAttribute('uv')
    pieces.push(badge,turn([[rim-0.017,lip-0.048],[rim-0.05,lip-0.045],[rim-0.051,lip-0.04],
      [rim-0.038,lip-0.021],[rim-0.025,lip-0.012],[rim-0.013,lip-0.006]],32))
  }
  if(spec.shape==='ioniq'){
    for(const [outline,offset] of [[nEmblem(),0.0033],[nSlash,0.0035]]){
      const mark=new T.ShapeGeometry(outline).rotateY(Math.PI/2).translate(face+offset,0,0)
      mark.deleteAttribute('uv')
      pieces.push(mark)
    }
  }
  if(spec.shape==='mx5'){
    const oval=turn([[0.0145,face+0.0033],[0.0165,face+0.0033]],16).scale(1,0.76,1)
    const outline=[[-16,5],[-7,3],[0,-1],[7,3],[16,5],[15,2],[6,0],[0,-7],[-6,0],[-15,2]]
    const wing=new T.ShapeGeometry(new T.Shape(outline.map(([along,rise])=>new T.Vector2(along/1000,rise/1000))))
    wing.deleteAttribute('uv')
    pieces.push(mergeGeometries([oval,wing.rotateY(Math.PI/2).translate(face+0.0035,0,0)]))
  }
  if(spec.shape==='gti'){
    const letters=new T.ShapeGeometry(golfLetters).rotateY(Math.PI/2).translate(face+0.0035,0,0)
    letters.deleteAttribute('uv')
    pieces.push(mergeGeometries([turn([[0.026,face+0.0033],[0.029,face+0.0033]],20),letters]))
  }
  const panel=spec.shape==='absolut'&&!front
  if(panel||spec.shape==='aero'){
    const blades=Array.from({length:spokes},(_,index)=>{
      const blade=panel?absolutPanel(rim,face,1,!index,true):airBlade(rim,face,1,true)
      return blade.rotateX(index*tau/spokes)
    })
    pieces.push(mergeGeometries(blades))
  }
  if(covered)pieces.push(turn([[rim-0.012,face-0.012],[rim-0.04,face-0.005],[0.066,face-0.004],[0.033,face-0.012]]))
  if(spec.shape==='disc')pieces.push(turn([[0.049,face-0.018],[0.076,face-0.006],[0.131,face-0.007],[0.135,face-0.021]]))
  if(spec.shape==='disc'||spec.shape==='yaris'){
    const marks=[]
    if(spec.shape==='disc'){
      for(const base of [0,Math.PI])for(let index=0;index<6;index++){
        const angle=base+(index-2.5)*0.084
        const bar=new T.PlaneGeometry(0.0055,0.016).rotateY(Math.PI/2).translate(face-0.0054,0.101,0)
        marks.push(bar.rotateX(angle))
      }
    }else marks.push(new T.PlaneGeometry(0.016,0.016).rotateY(Math.PI/2).translate(face+0.0033,0,-0.008))
    const paint=mergeGeometries(marks)
    paint.deleteAttribute('uv')
    pieces.push(paint)
  }
  if(spokes)pieces.push(distantSpokes(rim,face,spokes,modern?'formula':spec.forging??spec.shape,front))
  const alloy=pack(mergeGeometries(pieces))
  const shades=new Uint8Array(alloy.attributes.position.count*3).fill(255)
  let cursor=0
  function shade(section,values){
    for(let index=0;index<section.attributes.position.count;index++,cursor+=3){
      const tint=values[index%values.length]
      if(Array.isArray(tint))shades.set(tint,cursor)
      else shades.fill(tint,cursor,cursor+3)
    }
  }
  const supra=spec.shape==='supra'
  const machined=spec.shape==='chiron'||spec.shape==='huayra'||spec.shape==='spyder'||spec.shape==='taycan'
  shade(hoop,historic?[68,214,255,198,147,83,52,34,56]:machined?[18,242,255,65,9,12]:supra?[28,204,248,67,19,34]:spec.shape==='ultra'?[19,34,42,29,9,14]:[68,214,255,198,34,56])
  shade(hub,[31,64,93,134,49,112,225,spec.shape==='slotted'?[190,138,92]:167,cap?.[1]??255,cap?.[1]??186])
  if(toyota||spec.shape==='gti'||spec.shape==='mx5'||spec.shape==='fit')shade(pieces[2],[255])
  else if(honda||spec.shape==='works')shade(pieces[2],spec.shape==='nsxr'?[[214,26,38]]:[[255,5,9]])
  if(spec.shape==='ultra')shade(pieces[2],[[255,193,5]])
  if(spec.shape==='milled')shade(pieces[2],[72,227,244,132])
  if(spec.shape==='arachnid'){
    shade(pieces[2],[255])
    shade(pieces[3],[42,50,83,180,213,184])
  }
  if(spec.shape==='ioniq'){
    shade(pieces[2],[255])
    shade(pieces[3],[[245,9,15]])
  }
  if(panel)shade(pieces[2],[97,132,176,201,223,201,176,132,97])
  if(spec.shape==='aero')shade(pieces[2],[38,65,88,115])
  if(covered)shade(pieces[2],[112,244,209,128])
  if(spec.shape==='disc')shade(pieces[2],[93,231,250,159])
  if(spec.shape==='disc'||spec.shape==='yaris')shade(pieces.at(-2),[[239,6,9]])
  if(spec.shape==='ep9'){
    const arm=[148,148,27,27,225,225,31,31,252,252,51,51]
    shade(pieces.at(-1),[...arm,...arm,35,35,11,11,42,42,17,17,56,56,19,19])
  }else if(spec.shape==='ultra')shade(pieces.at(-1),[23,23,6,6,44,44,11,11,38,38,8,8])
  else if(spec.shape==='ioniq')shade(pieces.at(-1),[111,17,5,5,239,21,6,6,237,24,7,7,143,12,5,5,228,17,6,6,214,20,6,6,17,111,5,5,21,239,6,6,24,237,7,7,12,143,5,5,17,228,6,6,20,214,6,6])
  else if(spec.shape==='spyder')shade(pieces.at(-1),[96,96,9,9,204,204,12,12,238,238,15,15,201,201,12,12])
  else if(spec.shape==='rs'){
    const branch=[168,168,48,48,212,212,66,66,244,244,88,88,220,220,74,74]
    shade(pieces.at(-1),[192,192,57,57,231,231,74,74,221,221,68,68,...branch,...branch])
  }else if(spec.shape==='fit'){
    const rows=[38,38,9,9,53,53,12,12,68,68,19,19,61,61,17,17]
    shade(pieces.at(-1),Array.from({length:spokes},(_,arm)=>arm===4||arm===5?
      rows.map((value,index)=>index%4<2?[value*3,3,5]:value):rows).flat())
  }else if(spokes)shade(pieces.at(-1),spec.shape==='gti'?[10,54,7,7,15,158,9,9,19,255,9,9,18,227,7,7,54,10,7,7,158,15,9,9,255,19,9,9,227,18,7,7,8,26,7,7,18,157,7,7,21,227,9,9]:
    spec.shape==='works'?[68,68,7,7,135,135,8,8,254,254,10,10,240,240,8,8]:
    spec.shape==='gr010'||spec.shape==='fl5'?[162,162,43,43,202,202,58,58,241,241,65,65,217,217,57,57]:machined?[145,145,10,10,253,253,14,14,241,241,17,17]:supra?[29,29,16,16,233,233,28,28,255,255,39,39,21,21,9,9,34,34,14,14,29,29,16,16]:[174,174,58,58,248,248,91,91,220,220,78,78])
  alloy.setAttribute('color',new T.BufferAttribute(shades,3,true))
  const disc=pack(turn([[inner,plane-thickness],[rotor,plane-thickness],[rotor,plane],[inner,plane],[inner,plane-thickness]],24))
  const caliper=covered||drum?null:pack(distantCaliper(fit,options.pistonCount))
  const twoTone=supra||spec.shape==='gti'||spec.shape==='works'||spec.shape==='ioniq'||spec.shape==='fit'||spec.shape==='ultra'
  const [metal,rough]=wheelCoat(id,options.competition)
  // Blend cut and painted facets into one lobe on distant wheels. Increase
  // the footprint of sharp highlights when the bevel becomes subpixel.
  const finish=new T.MeshStandardMaterial({name:'wheel-alloy',color:covered?0x2d3036:modern?0x42474c:machined?0xa6acb2:twoTone?0x80838a:spec.finish,
    vertexColors:true,metalness:covered||id===54?0.2:modern?0.58:machined||twoTone?0.67:metal,
    roughness:modern||id===54?0.34:Math.sqrt(rough*rough+0.028),side:T.DoubleSide})
  const paint=new T.MeshStandardMaterial({name:'wheel-caliper',color:modern?0x777775:spec.caliper,metalness:0.21,roughness:0.38})
  const channels=modern?formulaChannels(front):roadChannels(id,front,half,options.tyreKind)
  return {fit,tyre,alloy,disc,caliper,finish,paint,channels}
}

export function lowWheel(pivot,axle,side,depth,radius,front,id,{rubber}){
  if(!distantSets.has(rubber))distantSets.set(rubber,new Map())
  const cache=distantSets.get(rubber),key=[id,front,depth,radius].join('|')
  if(!cache.has(key))cache.set(key,distantParts(depth,radius,front,id))
  const {fit,tyre,alloy,disc,caliper,finish,paint,channels}=cache.get(key)
  pivot.userData.brakeFit=fit
  const casing=rubber.clone(),deform=distantTyre(casing,radius,fit.rim,depth/2,channels,id,side,fit.drum,front)
  const brake=new T.MeshStandardMaterial({name:'wheel-brake',color:0x494947,metalness:0.45,roughness:0.69,side:T.DoubleSide})
  const updateDisc=fit.drum?null:distantDisc(brake,fit,id)
  const mirrored=side<0&&['aero','swept','blade','solid'].includes(fit.shape)
  for(const [shape,material] of [[tyre,casing],[alloy,distantAlloy(finish,fit,casing,mirrored)],[disc,brake]]){
    const mesh=new T.Mesh(shape,material)
    if(shape===alloy&&mirrored)mesh.scale.x=-1
    else if(side<0)mesh.rotation.y=Math.PI
    mesh.updateMatrix()
    mesh.matrixAutoUpdate=false
    axle.add(mesh)
  }
  // Keep the casting geometry shared but give each corner its own paint. A
  // hot front-left brake must not tint the opposite wheel on the next draw.
  const casting=caliper?paint.clone():null
  let priorFilm=NaN,priorDust=NaN,priorSoil=NaN,priorRed=NaN,priorGreen=NaN,priorBlue=NaN
  let priorPaintRed=NaN,priorPaintGreen=NaN,priorPaintBlue=NaN,priorRoughness=NaN,priorMetalness=NaN
  if(casting){
    const pad=new T.Mesh(caliper,casting)
    pad.position.x=side*(fit.plane-fit.thickness/2)
    if(!front)pad.rotation.x=Math.PI
    pad.updateMatrix()
    pad.matrixAutoUpdate=false
    pivot.add(pad)
  }
  pivot.userData.updateWheel=state=>{
    const camber=-side*(state?.camber??0)
    if(pivot.rotation.z!==camber)pivot.rotation.z=camber
    deform(state,pivot.parent)
    updateDisc?.(state)
    if(casting){
      const {condition,dirt,brakeDust}=casing.userData
      const film=condition.value.x*(1-T.MathUtils.smoothstep(brake.emissive.r,0,0.46))
      const dust=brakeDust.value*0.36,soil=dirt.value*0.27
      const {r,g,b}=brake.emissive,pr=paint.color.r,pg=paint.color.g,pb=paint.color.b
      if(film===priorFilm&&dust===priorDust&&soil===priorSoil&&r===priorRed&&g===priorGreen&&b===priorBlue&&
          pr===priorPaintRed&&pg===priorPaintGreen&&pb===priorPaintBlue&&paint.roughness===priorRoughness&&paint.metalness===priorMetalness)return
      priorFilm=film;priorDust=dust;priorSoil=soil;priorRed=r;priorGreen=g;priorBlue=b
      priorPaintRed=pr;priorPaintGreen=pg;priorPaintBlue=pb;priorRoughness=paint.roughness;priorMetalness=paint.metalness
      casting.color.copy(paint.color).lerp(distantDust,dust).lerp(distantDirt,soil)
      casting.roughness=paint.roughness+0.24*dust+0.28*soil-0.091*film
      casting.metalness=paint.metalness*(1-dust)*(1-soil)
      casting.emissive.copy(brake.emissive).multiplyScalar((0.021+0.038*casting.color.r)*(1-dust)*(1-soil))
    }
  }
}

const distantDust=new T.Color(0.027,0.023,0.02)
const distantDirt=new T.Color(0.135,0.091,0.054)

export function forgedWheel(pivot,axle,side,depth,radius,front,id,{silver,black,rubber}){
  const italia=id===34,rs=id===33,end=front?0:1
  const {spec,drum,lining,tyreKind,...brakes}=brakePackage(id,front)
  const {rotor,thickness,competition}=brakes
  const classic=spec.shape==='classic',historic=spec.shape==='historic'
  const halfWidth=depth/2,inches=spec.inch[end],rim=inches*0.0127
  const bead=spec.breadth?spec.breadth[end]*0.0127:halfWidth-0.01
  const lip=bead+0.01
  const face=classic||historic?lip*(front?0.74:0.51):competition?lip-0.012:lip
  const metal=(color,metalness=0.7,roughness=0.28)=>new T.MeshStandardMaterial({color,metalness,roughness,side:T.DoubleSide})
  const alloy=metal(spec.finish,...wheelCoat(id,competition)),steel=metal(0x7f7d76,0.51,0.5),accent=metal(spec.caliper,0.21),dark=metal(0x090a0c,0,0.74)
  alloy.name='wheel-alloy'
  alloy.userData.fittings=true
  alloy.userData.carbonWheel=spec.shape==='sport-sv'
  steel.name='wheel-brake'
  accent.name='wheel-caliper'
  function part(parent,geometry,material,offset,up=0,south=0){
    // The palette already contains the silver fasteners and dark inserts.
    // Bake only spinning hardware into the rim. Keep the caliper on its pivot.
    if(parent===axle&&(material===silver||material===dark)){
      markFitting(geometry,material===silver?2:1)
      material=alloy
    }
    if(parent===axle&&material===black)material=hubFinish
    if(material===alloy&&!geometry.hasAttribute('fitting'))markFitting(geometry,alloy.userData.carbonWheel?8:0)
    const mesh=new T.Mesh(geometry,material);parent.add(mesh);mesh.position.set(offset*side,up,south);return mesh
  }
  function fitting(geometry,finish,offset,up=0,south=0){
    markFitting(geometry,finish)
    return part(axle,geometry,alloy,offset,up,south)
  }
  function inlay(inner,outer,finish,offset,scale=1,shift=0,vertical=1){
    const bevel=Math.min(0.00014,(outer-inner)/4)
    const points=[[outer,-0.00085],[outer,-bevel],[outer-bevel,0],[inner+bevel,0],[inner,-bevel],[inner,-0.00085]]
    const trim=turnedSection(points,48).scale(vertical,1,scale)
    fitting(trim,finish,offset,0,shift).rotation.z=-side*Math.PI/2
  }
  function turnedSection(points,resolution){
    return turnedProfile(points.map(([distance,offset])=>new T.Vector2(distance,offset)),resolution)
  }
  function profile(material,points,resolution=96,finish=0){
    const lathe=turnedSection(points,resolution)
    const shell=finish?fitting(lathe,finish,0):part(axle,lathe,material,0)
    shell.rotation.z=-side*Math.PI/2
  }
  function disk(material,size,offset,thickness,segments=80,up=0,south=0){
    part(axle,new T.CylinderGeometry(size,size,thickness,segments),material,offset,up,south).rotation.z=Math.PI/2
  }
  const tread=roadTyre(axle,rubber,side,radius,rim,halfWidth,inches,tyreKind,bead,id,end,spec.supplier)
  const {spokes,bolts,shape}=spec
  const mountingAngle=tau/spokes
  if(rs||shape==='touring'){
    const split=new T.Vector4(mountingAngle,rs?0.331:0.17,rs?0.0301:0.012,0)
    steel.userData.forkShade=accent.userData.forkShade={value:split}
    accent.onBeforeRender=()=>{split.w=axle.rotation.x}
  }
  const valve=shape==='arachnid'||shape==='milled'||shape==='nightshade'?0:shape==='gti'?-side*1.02:shape==='supra'?side*0.158:mountingAngle*(shape==='mx5'?4:shape==='swept'?0.57:shape==='blade'||shape==='m4gt3'?0.59:shape==='aero'?0.65:shape==='quattro'?0.68:0.5)
  if(competition)tread.userData.witness={value:new T.Vector3(Math.cos(valve),Math.sin(valve),side*(Math.PI/2-valve)/tau)}
  const damage=alloyFinish(alloy,rim,side,spec.shape==='milled'||italia||spec.shape==='touring'||shape==='taycan',front,lip,tread,steel)
  const hubFinish=beadFinish(black,tread)
  profile(black,tread.userData.beadGuard)
  const steppedLip=shape==='magnesium'||italia||shape==='laferrari'
  const barrel=[[rim-0.017,-lip],[rim-0.017,lip-0.016]]
  const beadSeat=[[rim+0.002,lip-0.012],[rim,-lip],[rim-0.017,-lip]]
  const groove=[[rim-0.006,lip-0.0046],[rim-0.005,lip-0.0053],[rim-0.0036,lip-0.0034],[rim-0.002,lip-0.003],[rim,lip-0.0045]]
  const shoulder=[[rim-0.012,lip-0.006],[rim-0.0105,lip-0.0047]]
  function rimSection(section,segments=96,finish=0){
    profile(alloy,section.reverse(),segments,finish)
  }
  function turnedLip(lead,edge,tail,segments,finish=2){
    rimSection([...barrel,...lead,edge[0]],segments)
    rimSection([edge[edge.length-1],...tail,...beadSeat],segments)
    rimSection(edge,segments,finish)
  }
  if(steppedLip){
    const setback=italia?0.011:shape==='magnesium'?0.009:0.012
    rimSection([...barrel,[rim-setback-0.003,lip-0.012],[rim-setback,lip-0.0045],[rim-setback+0.001,lip-0.0036],
      [rim-0.006,lip-0.0033],[rim-0.005,lip-0.0039],[rim-0.004,lip-0.0039],[rim-0.003,lip-0.0025],
      [rim-0.001,lip-0.003],[rim,lip-0.006],...beadSeat],128)
  }else if(shape==='ep9'||shape==='supra'){
    const edge=[[rim-0.008,lip-0.0046],[rim-0.007,lip-0.0038],[rim-0.003,lip-0.0027],[rim-0.0008,lip-0.0046],[rim,lip-0.006]]
    turnedLip([[rim-0.011,lip-0.005]],edge,[],128)
  }else if(shape==='spyder'){
    const edge=[[rim-0.004,lip-0.005],[rim-0.003,lip-0.0028],[rim+0.001,lip-0.0032],[rim+0.002,lip-0.005]]
    turnedLip(shoulder,edge,[],120)
  }else if(shape==='huayra'){
    const edge=[[rim-0.015,lip-0.012],[rim-0.015,lip-0.0035],[rim-0.013,lip-0.0024],[rim-0.001,lip-0.0026],[rim,lip-0.005]]
    turnedLip([],edge,[],112)
  }else if(shape==='chiron'){
    const edge=[[rim-0.005,lip-0.004],[rim-0.004,lip-0.0028],[rim-0.002,lip-0.0028],[rim-0.001,lip-0.004]]
    turnedLip(shoulder,edge,[],120)
  }else if(shape==='ultra'){
    const stripe=[[rim-0.009,lip-0.0044],[rim-0.0086,lip-0.0038],[rim-0.006,lip-0.0035],[rim-0.0056,lip-0.0044]]
    turnedLip(shoulder,stripe,groove.slice(1),128,7)
  }else if(shape==='nismo'){
    rimSection([...barrel,[rim-0.016,lip-0.012],[rim-0.014,lip-0.004],[rim-0.006,lip-0.004],...groove.slice(1),...beadSeat],128)
  }else if(shape==='gr010'){
    rimSection([...barrel,[rim-0.015,lip-0.014],[rim-0.013,lip-0.006],[rim-0.012,lip-0.004],
      [rim-0.009,lip-0.0038],[rim-0.007,lip-0.005],...groove.slice(1),...beadSeat],100)
  }else if(id>=40&&id<=42){
    const section=[[rim-0.017,-lip],[rim-0.017,lip-0.025],[rim-0.026,lip-0.021],[rim-0.024,lip-0.005],
      [rim-0.019,lip-0.002],[rim-0.01,lip-0.006],...groove,...beadSeat]
    part(axle,rallyRim(section,rim,lip,side,valve),alloy,0).rotation.z=-side*Math.PI/2
  }else if(shape==='arachnid'){
    rimSection([[rim-0.017,-lip],[rim-0.017,lip-0.048],[rim-0.05,lip-0.045],[rim-0.051,lip-0.04],[rim-0.05,lip-0.036],
      [rim-0.038,lip-0.021],[rim-0.025,lip-0.012],[rim-0.013,lip-0.006],[rim-0.005,lip-0.004],...groove.slice(2),...beadSeat])
  }else rimSection([...barrel,...shoulder,...groove,...beadSeat])
  if(shape==='nismo'){
    const letter=(outline,finish=12,hole)=>{
      const contour=points=>points.map(([along,rise])=>{
        const angle=mountingAngle*1.5-side*(along+0.24*rise)/244
        const reach=(244+rise)/1000
        return new T.Vector2(reach*Math.cos(angle),reach*Math.sin(angle))
      })
      const badge=new T.Shape(contour(outline))
      if(hole)badge.holes.push(new T.Path(contour(hole)))
      const patch=new T.ShapeGeometry(badge).rotateX(Math.PI/2).rotateZ(Math.PI/2)
      fitting(patch,finish,face-0.0032)
    }
    letter([[-25,-3],[-25,3],[-18,3],[-17,2],[-17,-3],[-19,-3],[-19,1.4],[-23,1.4],[-23,-3]])
    letter([[-15,-3],[-15,3],[-12.6,3],[-12.6,-3]])
    letter([[-11,-3],[-11,-1.5],[-5.5,-1.5],[-5.5,-0.7],[-10,-0.7],[-11,0],[-11,2],[-10,3],[-3,3],[-3,1.5],[-8.8,1.5],[-8.8,0.8],[-4,0.8],[-3,0],[-3,-2],[-4,-3]])
    letter([[-1,-3],[-1,3],[10,3],[11,2],[11,-3],[8.6,-3],[8.6,1.4],[6.2,1.4],[6.2,-3],[3.8,-3],[3.8,1.4],[1.4,1.4],[1.4,-3]])
    letter([[13,-2],[13,2],[14,3],[22,3],[23,2],[23,-2],[22,-3],[14,-3]],10,[[15.4,-1.4],[20.6,-1.4],[20.6,1.4],[15.4,1.4]])
  }
  if(classic||historic)profile(id===3?alloy:silver,[[rim-0.024,face-0.015],[rim-0.022,face-0.006],[rim-0.021,lip-0.019],[rim-0.018,lip-0.01],[rim-0.01,lip-0.005]])
  pivot.userData.brakeFit={rotor,thickness,barrel:rim-0.017,drum,spokes,shape,rim}
  if(!drum)frictionTrack(steel,rotor,rotor*0.47,id,front)
  wheelSurface(pivot,tread,steel,damage)
  if(drum){
    const plane=face-0.05,back=plane-thickness
    steel.color.setHex(0x494947);steel.roughness=0.69
    const bore=0.0561/2
    profile(steel,[[bore,plane],[0.064,plane],[0.069,plane-0.002],[0.073,plane-0.008],
      [lining-0.006,plane-0.008],[lining+0.004,plane-0.011],[rotor-0.004,plane-0.016],
      [rotor-0.004,back+0.009],[rotor-0.001,back+0.008],[rotor,back+0.007],
      [rotor,back+0.002],[rotor-0.002,back],[lining+0.001,back],[lining,back+0.001],
      [lining,plane-0.018],[lining-0.006,plane-0.014],[0.07,plane-0.014],[0.064,plane-0.007],
      [bore,plane-0.007],[bore,plane]])
    for(const radius of [lining-0.013,lining-0.008])profile(steel,[[radius-0.001,plane-0.008],
      [radius-0.0005,plane-0.007],[radius+0.0005,plane-0.007],[radius+0.001,plane-0.008]])
    const shield=part(pivot,new T.CylinderGeometry(rotor-0.002,rotor-0.002,0.002,80),dark,back-0.003)
    shield.rotation.z=Math.PI/2
    disk(dark,0.03,plane-0.003,0.011,48)
  }else wheelBrake({pivot,axle,side,face,barrel:rim-0.017,front,steel,silver,black,accent,dark,profile,...brakes})
  function spoke(angle,points,finish=alloy,thickness=0.02,inlay=false){
    const vertices=[]
    const section=shape==='avant'?[[-1,0.006],[-0.67,0.0007],[-0.58,0],[0.58,0],[0.67,0.0007],[1,0.006],[0.93,0.02],[-0.93,0.02]]:
      shape==='gtrgt3'?[[-1,0.007],[-0.8,0.001],[-0.67,0],[0.67,0],[0.8,0.001],[1,0.007],[0.93,0.02],[-0.93,0.02]]:
      shape==='gt3r'?[[-1,0.006],[-0.82,0],[-0.54,0.001],[0.54,0.001],[0.82,0],[1,0.006],[0.86,0.02],[-0.86,0.02]]:
      shape==='499p'||shape==='m4gt3'?[[-1,0.007],[-0.83,0.0016],[-0.21,0],[0.21,0],[0.83,0.0016],[1,0.007],[0.88,0.02],[-0.88,0.02]]:
      shape==='9x8'?[[-1,0.006],[-0.81,0.0009],[-0.59,0],[0.59,0],[0.81,0.0009],[1,0.006],[0.75,0.02],[-0.75,0.02]]:
      shape==='gr010'?[[-1,0.007],[-0.76,0],[-0.45,0.0018],[0.45,0.0018],[0.76,0],[1,0.007],[0.81,0.02],[-0.81,0.02]]:
      shape==='magnesium'?[[-1,0.005],[-0.76,0],[-0.49,0.002],[0.49,0.002],[0.76,0],[1,0.005],[0.8,0.02],[-0.8,0.02]]:
      shape==='star'?[[-1,0.006],[-0.82,0.0015],[-0.12,0],[0.12,0],[0.82,0.0015],[1,0.006],[0.86,0.02],[-0.86,0.02]]:
      shape==='laferrari'?[[-1,0.006],[-0.89,0.002],[-0.54,0],[0.54,0],[0.89,0.002],[1,0.006],[0.85,0.02],[-0.85,0.02]]:
      shape==='nismo'?[[-1,0.005],[-0.81,0],[-0.53,0.0002],[0.53,0.0002],[0.81,0],[1,0.005],[0.79,0.02],[-0.79,0.02]]:
      shape==='supra'?[[-1,0.008],[-0.81,0.001],[-0.72,0],[0.72,0],[0.81,0.001],[1,0.008],[0.89,0.02],[-0.89,0.02]]:
      shape==='nsxr'?[[-1,0.008],[-0.88,0.002],[-0.76,0],[0.76,0],[0.88,0.002],[1,0.008],[0.94,0.02],[-0.94,0.02]]:
      shape==='blackwing'?[[-1,0.006],[-0.86,0.0017],[-0.69,0],[0.69,0],[0.86,0.0017],[1,0.006],[0.91,0.02],[-0.91,0.02]]:
      rs?[[-1,0.0049],[-0.86,0.0017],[-0.45,0.00025],[0.45,0.00025],[0.86,0.0017],[1,0.0049],[0.85,0.02],[-0.85,0.02]]:
      shape==='touring'&&!inlay?[[-1,0.005],[-0.84,0.0008],[-0.55,0],[0.55,0],[0.84,0.0008],[1,0.005],[0.9,0.02],[-0.9,0.02]]:
      [[-1,0.003],[-0.81,0],[0.81,0],[1,0.003],[1,0.017],[0.81,0.02],[-0.81,0.02],[-1,0.017]]
    for(const [distance,sweep,width,offset,twist=0] of points){
      const cosine=Math.cos(angle+twist),sine=Math.sin(angle+twist)
      for(const [edge,inset] of section){
        const tangent=sweep+edge*width
        vertices.push((face-offset-inset*thickness/0.02)*side,distance*cosine-tangent*sine,distance*sine+tangent*cosine)
      }
    }
    const geometry=spokeGeometry(vertices,side)
    if(inlay)markFitting(geometry,inlay)
    part(axle,geometry,finish,0)
  }
  if(shape==='disc'){
    profile(alloy,[[0.059,face-0.026],[0.064,face-0.022],[0.071,face-0.009],[0.076,face-0.006],
      [0.126,face-0.006],[0.131,face-0.008],[0.135,face-0.011],[0.135,face-0.024],[0.061,face-0.034]])
    for(const radius of [0.079,0.123])profile(alloy,[[radius-0.001,face-0.006],[radius,face-0.005],[radius+0.001,face-0.006]])
    for(const start of [0,Math.PI])for(let index=0;index<6;index++){
      const angle=start+(index-2.5)*0.084
      spoke(angle,[[0.093,0,0.0025,0.0054],[0.109,0,0.003,0.0054]],alloy,0.001,10)
    }
  }
  if(shape==='slotted')part(axle,slottedStar(side,face,front),alloy,0)
  for(let index=0;index<spokes&&shape!=='slotted';index++){
    const angle=index*tau/spokes
    if(shape==='arachnid'){
      const [{path,depth}]=roadForgings.arachnid
      spoke(angle,path.map(([reach,sweep,half,inset,dish=0])=>[reach/1000,sweep/1000,half/1000,(inset+(front?0:dish))/1000]),alloy,depth/1000)
      for(const branch of [-1,1]){
        const vertices=[]
        for(const [radial,spread,width,depth] of arachnidBranch){
          const inset=depth+(!front?Math.max(0,141-radial)*0.024:0)
          for(const [edge,recess] of [[-1,6],[-0.81,1.8],[-0.42*branch,0],[0.84,2],[1,6],[1,18],[0.74,21],[-1,20]]){
            const tangent=branch*spread+edge*width
            const blend=T.MathUtils.smoothstep(radial,205,235)
            const reach=Math.sqrt(radial*radial+(spread*spread-tangent*tangent)*blend)
            const tip=T.MathUtils.smoothstep(radial,230,235)
            vertices.push(side*(face-(inset+recess*(1-tip*0.7))/1000),(reach*Math.cos(angle)-tangent*Math.sin(angle))/1000,
              (reach*Math.sin(angle)+tangent*Math.cos(angle))/1000)
          }
        }
        part(axle,spokeGeometry(vertices,side),alloy,0)
      }
      if(!index)disk(dark,0.011,lip-0.009,0.002,32,rim-0.022)
    }else if(shape==='fit'){
      const flank=index%2?1:-1
      const direction=angle+flank*0.047
      const [{path}]=roadForgings.fit
      spoke(direction,path.map(([radius,shift,width,inset])=>[radius/1000,flank*shift/1000,width/1000,inset/1000]),alloy,0.02)
      if(index===4||index===5){
        const stripe=[[69,-3,1,12],[82,-4,3,7.3],[110,-7,4.5,3.5],[139,-8,6,3.1],[154,-8,8,3],[163,-6,10,3],[181,0,14,3.1],[195,2,15,3.9]]
        spoke(direction,stripe.map(([radius,shift,width,inset])=>[radius/1000,flank*shift/1000,width/1000,inset/1000]),alloy,0.0012,10)
      }
    }else if(spec.forging){
      const [{path,depth}]=roadForgings[spec.forging]
      spoke(angle,path.map(([reach,sweep,half,inset])=>[reach<0?rim+reach/1000:reach/1000,sweep/1000,half/1000,inset/1000]),alloy,depth/1000)
      if(id===14){
        for(const flank of [-1,1])spoke(angle,[[0.055,0.023*flank,0.004,0.022],[0.083,0.021*flank,0.004,0.014],[0.128,0.014*flank,0.003,0.009],[rim-0.023,0.019*flank,0.003,0.01]])
        const recess=angle+Math.PI/spokes
        disk(dark,0.008,face-0.023,0.004,20,0.052*Math.cos(recess),0.052*Math.sin(recess))
      }else if(id===12)spoke(angle,[[0.058,0,0.006,0.021],[0.106,0,0.004,0.013],[rim-0.027,0,0.004,0.007]])
    }else if(historic){
      const width=0.016
      spoke(angle,[[0.039,0,width*1.25,0.028],[0.078,0,width,0.018],[rim*0.68,0,width*0.83,0.009],[rim-0.02,0,width*1.22,0.01]])
    }else if(shape==='avant'){
      const depth=front?0.017:0.022
      spoke(angle,[[0.033,0,0.026,depth+0.004],[0.046,0,0.02,depth],[0.062,0,0.016,depth-0.005],[0.082,0,0.014,0.009],
        [0.121,0,0.012,0.005],[0.152,0,0.011,0.003],[0.162,0,0.0125,0.002],[0.173,0,0.016,0.002],
        [0.178,0,0.015,0.003],[0.18,0,0.012,0.005],[0.181,0,0.01,0.009]],alloy,0.025)
      for(const arm of [-1,1]){
        spoke(angle,[[0.161,arm*0.006,0.006,0.003],[0.17,arm*0.008,0.008,0.0023],[0.178,arm*0.012,0.01,0.002],
          [0.187,arm*0.021,0.009,0.002],[0.222,arm*0.056,0.008,0.003],[0.241,arm*0.075,0.008,0.004],
          [0.248,arm*0.082,0.009,0.005],[0.254,arm*0.088,0.012,0.008]],alloy,0.022)
      }
    }else if(roadForgings[shape]){
      const direction=shape==='aero'||shape==='blade'||shape==='solid'||shape==='swept'?1:shape==='quattro'&&index%2===0?-side:side
      const axis=shape==='mx5'?angle+Math.PI/8:angle
      const convert=([reach,sweep,width,inset,dish=0,twist=0])=>[reach<0?rim+reach/1000:reach/1000,direction*sweep/1000,width/1000,(inset+(front?0:dish))/1000,direction*twist]
      for(const {path,cut,depth,polish,cutDepth=2,flank,finish} of roadForgings[shape]){
        const points=path.map(convert)
        spoke(axis,points,alloy,depth/1000,finish)
        if(shape==='alcione')for(const edge of [-1,1])spoke(axis,points.map(([reach,shift,width,inset])=>[reach,edge*width*0.58,width*0.25,inset-0.0016]),alloy,0.005)
        if(shape==='milled'&&flank)spoke(axis,points.map(([reach,shift,width,inset,twist])=>[reach,shift+direction*flank*width*0.12,width*0.53,inset-0.00055,twist]),alloy,0.002)
        if(shape==='nightshade'&&flank)spoke(axis,points.map(([reach,shift,width,inset])=>[reach,shift-direction*flank*width*0.48,width*0.21,inset-0.0013]),alloy,0.004)
        if(polish)spoke(axis,points.map(([reach,sweep,width,inset,twist])=>[reach,sweep,width*polish,inset-(shape==='taycan'?0.00041:shape==='huayra'?0.0004:shape==='spyder'?0.00032:0.0003),twist]),alloy,0.001,2)
        if(cut)spoke(axis,cut.map(convert),alloy,cutDepth/1000,2)
      }
      if(shape==='nightshade'){
        const saddle=[[rim-0.025,face-0.023],[rim-0.024,face-0.01],[rim-0.021,face-0.006],
          [rim-0.017,face-0.0055],[rim-0.013,face-0.009],[rim-0.012,face-0.016]]
        part(axle,new T.LatheGeometry(saddle.map(point=>new T.Vector2(...point)),12,side*(angle+Math.PI/5-Math.PI/2)-0.154,0.308),alloy,0).rotation.z=-side*Math.PI/2
      }
      if(shape==='milled'){
        const pocket=[[rim-0.023,face-0.02],[rim-0.021,face-0.011],[rim-0.019,face-0.009],
          [rim-0.016,face-0.009],[rim-0.014,face-0.012],[rim-0.012,face-0.014]]
        const lipArc=new T.LatheGeometry(pocket.map(point=>new T.Vector2(...point)),26,side*(angle-Math.PI/2)-0.419,0.838)
        part(axle,lipArc,alloy,0).rotation.z=-side*Math.PI/2
      }
      if(shape==='ultra')for(const branch of [-1,1]){
        spoke(angle,[[0.095,branch*0.041,0.004,front?0.011:0.015],[0.117,branch*0.049,0.003,0.008],
          [0.15,branch*0.058,0.002,0.002],[0.206,branch*0.076,0.002,0.001],[rim-0.037,branch*0.087,0.003,0.003]],alloy,0.005)
      }
      if(shape==='ioniq'){
        for(const flank of [-1,1])spoke(angle,[[0.18,flank*0.037,0.0014,0.003],[0.229,flank*0.041,0.0018,0.0029],[0.252,flank*0.044,0.0019,0.0039]],alloy,0.001,2)
        const arc=new T.RingGeometry(rim-0.013,rim-0.007,12,1,Math.PI/2+side*angle+0.433,mountingAngle-0.866)
        fitting(arc,2,face-0.0034).rotation.y=side*Math.PI/2
      }
      if(shape==='g80')for(const branch of [-1,1]){
        spoke(angle+branch*Math.PI/10,[[0.101,0,0.004,front?0.013:0.017],[0.139,0,0.0026,0.007],[0.183,0,0.0023,0.003],
          [rim-0.033,0,0.0027,0.0006],[rim-0.015,0,0.004,0.002]],alloy,0.005)
      }
      if(shape==='spyder'){
        const cap=new T.LatheGeometry([[rim-0.005,face-0.006],[rim-0.006,face-0.0033],[rim-0.01,face-0.0033],
          [rim-0.011,face-0.004],[rim-0.011,face-0.008]].map(point=>new T.Vector2(...point)),8,-0.143,0.286)
        fitting(cap,2,0).rotation.set(angle-Math.PI/2,0,-side*Math.PI/2,'XYZ')
      }
      if(shape==='revuelto'){
        const inset=front?0.017:0.022,tip=rim-0.028
        const ridge=[[0.055,0.013,0.003,inset-0.002],[0.081,0.011,0.003,inset-0.007],[0.112,0.008,0.003,0.006],
          [0.129,0.009,0.003,0.004],[0.14,0.013,0.003,0.003],[0.154,0.024,0.003,0.002],[tip-0.018,0.072,0.002,0.001],[tip,0.087,0.002,0.003]]
        for(const flank of [-1,1])spoke(angle,ridge.map(([radius,offset,width,depth])=>[radius,offset*flank,width,depth]),alloy,0.006)
      }
      if(shape==='gti')for(const [start,finish,width] of [[0.267,0.478,0.009],[0.51,1.257,0.006]]){
        const arc=new T.RingGeometry(rim-width-0.004,rim-0.004,Math.ceil((finish-start)*32),1,Math.PI/2+side*angle-finish,finish-start)
        fitting(arc,2,face-0.0028).rotation.y=side*Math.PI/2
      }
      if(shape==='works'){
        spoke(angle,[[0.047,0,0.003,0.0151],[0.051,0,0.006,0.014],[0.084,0,0.006,0.008],[0.089,0,0.004,0.007]],alloy,0.012,1)
        const arc=new T.RingGeometry(rim-0.012,rim-0.006,18,1,Math.PI/2+side*angle+0.31,mountingAngle-0.62)
        fitting(arc,2,face-0.0038).rotation.y=side*Math.PI/2
      }
      if(shape==='fl5')for(const edge of [-1,1])spoke(angle,[[0.079,edge*0.011,0.0026,0.019],[0.09,edge*0.008,0.002,0.0138],
        [0.123,edge*0.0064,0.0016,0.0079],[0.16,edge*0.006,0.0015,0.0039],[0.195,edge*0.006,0.0015,0.0016],
        [rim-0.024,edge*0.0066,0.0017,0.0013],[rim-0.014,edge*0.008,0.002,0.0026],[rim-0.009,edge*0.011,0.002,0.006]],alloy,0.004)
      if(shape==='touring'){
        const scallop=angle+Math.PI/spokes
        disk(dark,0.0048,face-0.024,0.0025,18,0.056*Math.cos(scallop),0.056*Math.sin(scallop))
      }
      if(shape==='endurance'){
        const pocket=angle+Math.PI/spokes
        disk(dark,0.005,face-0.024,0.002,18,0.055*Math.cos(pocket),0.055*Math.sin(pocket))
      }
      if(shape==='impreza')spoke(angle,[[0.066,0,0.006,0.022],[0.117,0,0.004,0.006],[rim-0.036,0,0.003,0.004],[rim-0.02,0,0.002,0.007]],alloy,0.006)
      if(shape==='quattro'){
        const outer=angle+Math.PI/spokes
        const level=(rim-0.021)*Math.cos(outer),south=(rim-0.021)*Math.sin(outer)
        const washer=new T.LatheGeometry([[0.0058,-0.007],[0.0058,-0.003],[0.0053,-0.0024],[0.0035,-0.0024]].map(point=>new T.Vector2(...point)),18)
        fitting(washer,14,face,level,south).rotation.z=-side*Math.PI/2
        const head=hexProfile([[0.004,-0.005],[0.004,-0.0018],[0.0034,-0.001],[0.0018,-0.001],[0.0015,-0.0013],[0.0015,-0.003]])
        fitting(head,2,face,level,south).rotation.z=-side*Math.PI/2
        fitting(new T.CircleGeometry(0.00155,6),1,face-0.0029,level,south).rotation.y=side*Math.PI/2
      }
      if(shape!=='aero')continue
      spoke(angle,[[0.057,0.0105,0.0016,0.024],[0.092,0.009,0.002,0.015],[0.141,0.0055,0.0015,0.0066],
        [0.15,0.005,0.0006,0.0056]],alloy,0.011,13)
      fitting(airBlade(rim,face,side),5,0).rotation.x=angle
      if(!index){
        profile(alloy,[[0.146,face-0.018],[0.146,face-0.006],[0.147,face-0.0045],[0.15,face-0.0045],[0.152,face-0.006],[0.152,face-0.016]],100)
        profile(alloy,[[rim-0.04,face-0.016],[rim-0.04,face-0.007],[rim-0.038,face-0.005],[rim-0.036,face-0.005],[rim-0.035,face-0.007],[rim-0.035,face-0.016]],100)
      }
    }else if(shape==='absolut'){
      const blade=front?0.019:0.012
      spoke(angle,[[0.045,0,0.032,0.027],[0.071,0,0.026,0.016],[0.099,0,blade+0.003,0.009],
        [0.128,0,blade,0.005],[0.161,0,blade-0.001,0.003],[rim-0.047,0,blade-0.001,0.002],
        [rim-0.03,0,blade,0.003],[rim-0.019,0,blade+0.005,0.005],[rim-0.011,0,blade+0.01,0.008]],alloy,0.017)
      spoke(angle,[[0.069,0,0.006,0.016],[0.1,0,0.0045,0.007],[0.13,0,0.004,0.003],
        [0.16,0,0.003,0.001],[rim-0.047,0,0.0024,0.0008],[rim-0.021,0,0.002,0.004]],alloy,0.005)
      if(!front)fitting(absolutPanel(rim,face,side,index===0),8,0).rotation.x=angle
    }else if(shape==='blackwing'){
      const center=angle+mountingAngle/2,root=front?0.018:0.023
      const primary=[[0.033,0.021,0.01,root+0.005],[0.048,0.024,0.0085,root+0.002],[0.063,0.025,0.008,root],
        [0.08,0.026,0.01,root-0.003],[0.092,0.026,0.011,root-0.005],[0.112,0.026,0.009,0.008],
        [0.127,0.025,0.008,0.006],[0.158,0.024,0.0073,0.004],[0.199,0.024,0.007,0.0025],
        [0.217,0.024,0.0078,0.003],[0.226,0.024,0.011,0.006]]
      const brace=[[0.092,0.03,0.006,root-0.004],[0.11,0.031,0.0065,0.01],[0.121,0.036,0.0065,0.009],
        [0.141,0.05,0.005,0.008],[0.175,0.073,0.0045,0.006],[0.197,0.088,0.0043,0.004],[0.207,0.095,0.006,0.006]]
      for(const flank of [-1,1]){
        for(const path of [primary,brace]){
          spoke(center,path.map(([reach,shift,width,inset])=>[reach,shift*flank,width,inset]),alloy,path===primary?0.02:0.014)
        }
        const ridge=[[0.056,0.019,0.001,root+0.001],[0.075,0.021,0.002,root-0.003],[0.09,0.022,0.0028,root-0.006],
          [0.112,0.023,0.0027,0.006],[0.127,0.023,0.002,0.004],[0.158,0.022,0.0018,0.0023],
          [0.199,0.022,0.0016,0.0012],[0.217,0.022,0.0015,0.0022],[0.226,0.022,0.001,0.006]]
        spoke(center,ridge.map(([reach,shift,width,inset])=>[reach,flank*shift,width,inset]),alloy,0.004)
      }
    }
  }
  const hub=hardware[id],circle=hub?hub.pcd/2000:0.051
  const porscheLock=rs||shape==='touring'||shape==='spyder'
  const recessedLock=id===24||id===26
  const senna=shape==='senna',laferrari=shape==='laferrari'
  if(['alcione','milled','sport-sv','nightshade','blackwing','avant'].includes(shape)){
    const mount=[]
    for(let step=0;step<100;step++){
      const phase=step*tau/100
      const radius=circle-0.012+0.026*(0.5-0.5*Math.cos(phase*bolts))**1.45
      mount.push(new T.Vector2(radius*Math.cos(phase),radius*Math.sin(phase)))
    }
    const flange=new T.ExtrudeGeometry(new T.Shape(mount),{depth:0.022,bevelSegments:3,bevelThickness:0.002,bevelSize:0.002})
    flange.rotateX(Math.PI/2).rotateZ(Math.PI/2).scale(side,1,1)
    part(axle,flange,alloy,face-0.048)
  }else disk(alloy,rs?0.051:senna?0.052:Math.max(0.065,circle+0.015),face-0.037,0.026)
  disk(black,bolts?0.033:0.043,face-0.021,0.011)
  if(bolts){
    const width=hub?.flats?hub.flats/(1000*Math.sqrt(3)):hub?.thread===14?0.011:0.0101
    const closed=hub?.bolt||hub?.capped
    alloy.userData.lugLayout={value:new T.Vector4(bolts,circle,width+0.002,face)}
    const washer=turnedSection([[width+0.0007,-0.02],[width+0.001,-0.0197],[width+0.001,-0.0184],
      [width+0.0006,-0.018],[width-0.0025,-0.018]],18)
    const fastener=fastenerHead(width,closed)
    const stud=closed?null:turnedSection([[0.0048,-0.0122],[0.0048,-0.0116],[0.00445,-0.01135],
      [0.00475,-0.0111],[0.0041,-0.01035],[0.002,-0.01035],[0.00115,-0.01085],[0,-0.01085]],16)
    for(let bolt=0;bolt<bolts;bolt++){
      const angle=(bolt+0.5)*tau/bolts,level=Math.cos(angle)*circle,south=Math.sin(angle)*circle
      const seat=[[width+0.002,0.022],[width+0.002,0.017],[width+0.0026,0.0144],
        [width+0.0034,0.0132],[width+0.0043,0.0132],[width+0.0051,0.0144],
        [width+0.0057,0.018],[width+0.0061,0.024]]
      const recess=new T.LatheGeometry(seat.map(([reach,inset])=>new T.Vector2(reach,-inset)),24)
      part(axle,recess,alloy,face,level,south).rotation.z=-side*Math.PI/2
      disk(dark,width+0.003,face-0.022,0.005,24,level,south)
      part(axle,washer.clone(),shape==='avant'?black:silver,face,level,south).rotation.z=-side*Math.PI/2
      const hex=fastener.clone()
      const head=part(axle,hex,hub?.capped||['revuelto','alcione','taycan','milled','gti','works','ultra','sport-sv','blackwing','nightshade','avant','supra','nismo'].includes(shape)?black:silver,face,level,south)
      head.rotation.set(angle,-Math.PI/2,-side*Math.PI/2,'XZY')
      if(!closed){
        disk(dark,0.006,face-0.013,0.002,18,level,south)
        part(axle,stud.clone(),black,face,level,south).rotation.z=-side*Math.PI/2
      }
    }
  }else if((!competition||historic)&&!porscheLock&&!recessedLock&&shape!=='slotted'&&shape!=='huayra'&&!senna&&!laferrari&&shape!=='magnesium'){
    disk(silver,0.035,face-0.013,0.016,12)
    disk(black,0.031,face-0.008,0.011,12)
  }
  if(shape==='huayra'){
    const seat=[[0.061,face-0.025],[0.061,face-0.018],[0.058,face-0.014],[0.051,face-0.009],
      [0.046,face-0.007],[0.042,face-0.007],[0.04,face-0.009],[0.037,face-0.016],[0.028,face-0.016]]
    fitting(new T.LatheGeometry(seat.map(point=>new T.Vector2(...point)),84),2,0).rotation.z=-side*Math.PI/2
    const hex=hexProfile([[0.034,-0.018],[0.038,-0.014],[0.038,-0.003],[0.035,0.001],[0.029,0.002],[0.027,0.001]])
    part(axle,hex,black,face).rotation.z=-side*Math.PI/2
    profile(black,[[0.029,face-0.003],[0.029,face+0.001],[0.027,face+0.002],[0.025,face+0.001],[0.024,face],[0,face+0.001]],56)
  }else if(shape==='slotted'){
    const nut=metal(0xab9676,0.72,0.32)
    profile(alloy,[[0.036,face-0.031],[0.04,face-0.03],[0.042,face-0.025],[0.043,face-0.022],[0.041,face-0.02],[0.034,face-0.02]])
    const hex=hexProfile([[0.035,-0.021],[0.039,-0.016],[0.039,0.001],[0.036,0.004],[0.028,0.004]])
    part(axle,hex,nut,face).rotation.z=-side*Math.PI/2
    profile(nut,[[0.032,face+0.001],[0.032,face+0.005],[0.03,face+0.007],[0.025,face+0.007],[0.023,face+0.005],[0.023,face-0.004]],48)
    profile(black,[[0.024,face-0.005],[0.024,face+0.003],[0.022,face+0.004],[0,face+0.004]],48)
    profile(silver,[[0.02,face+0.003],[0.019,face+0.0045],[0.018,face+0.0045],[0.017,face+0.003]],48)
    part(axle,centreInscription(side),silver,face+0.00415)
  }else if(id>=40&&id<=43){
    const radius=[0.029,0.026,0.023,0.027][id-40]
    profile(alloy,[[radius+0.007,face-0.027],[radius+0.007,face-0.018],[radius+0.004,face-0.013],
      [radius+0.002,face-0.012],[radius,face-0.012],[radius,face-0.014]],60)
    profile(alloy,[[radius,face-0.016],[radius,face-0.011],[radius-0.0015,face-0.01],[0,face-0.01]],60,id===40?8:1)
    const rimBand=id===41?0.003:0.0014
    inlay(radius-rimBand-0.001,radius-0.001,id===43?10:14,face-0.0097)
    if(id===40){
      for(const flank of [-1,1])fitting(raisedBadge(new T.PlaneGeometry(0.016,0.016),0.0005),flank>0?10:1,face-0.0096,0,-side*flank*0.008).rotation.y=side*Math.PI/2
      const letters=[[-13,5],[-3,5],[-3,2],[-10,2],[-10,-2],[-6,-2],[-6,-0.7],[-8,-0.7],[-8,1],[-3,1],[-3,-5],[-13,-5]]
      const right=[[3,-5],[3,5],[12,5],[13,4],[13,0],[10,-1],[14,-5],[10,-5],[7,-1],[6,-1],[6,-5]]
      const points=outline=>outline.map(([along,rise])=>new T.Vector2((along+rise*0.15)/1000,rise/1000))
      const letter=new T.Shape(points(right))
      letter.holes.push(new T.Path(points([[6,1],[10,1],[10,2.5],[6,2.5]])))
      fitting(raisedBadge(new T.ShapeGeometry([new T.Shape(points(letters)),letter]),0.0004),12,face-0.0093).rotation.y=side*Math.PI/2
    }else if(id===41||id===42){
      const hex=hexProfile([[0.013,-0.01],[0.013,-0.008],[0.012,-0.006],[0.008,-0.006],[0.007,-0.007],[0.007,-0.01]])
      fitting(hex,id===41?14:2,face).rotation.z=-side*Math.PI/2
      if(id===42)inlay(0.015,0.017,14,face-0.0096)
    }else{
      inlay(0.007,0.01,12,face-0.0095,0.85,side*0.0095)
      const letter=new T.Shape([[1,10],[17,10],[17,7],[6,-7],[16,-7],[16,-10],[1,-10],[1,-7],[12,7],[1,7]].map(([along,rise])=>new T.Vector2(along/1000,rise/1000)))
      fitting(raisedBadge(new T.ShapeGeometry(letter),0.0006),12,face-0.0095).rotation.y=side*Math.PI/2
    }
  }else if(shape==='magnesium'){
    profile(alloy,[[0.046,face-0.024],[0.046,face-0.018],[0.043,face-0.014],[0.039,face-0.012],[0.036,face-0.013]],72)
    fitting(driveNut(side,face-0.003),11,0)
    profile(alloy,[[0.0228,face-0.005],[0.0228,face],[0.0218,face+0.001],[0.02,face+0.001],[0.019,face],[0,face]],64,1)
    const wing=new T.Shape([[-18,4],[-6,4],[-4,5],[4,5],[6,4],[18,4],[15,0],[6,-2],[0,-5],[-6,-2],[-15,0]].map(([along,rise])=>new T.Vector2(along/1000,rise/1000)))
    fitting(raisedBadge(new T.ShapeGeometry(wing),0.0003),14,face+0.0002).rotation.y=side*Math.PI/2
    fitting(raisedBadge(new T.PlaneGeometry(0.012,0.003),0.0003),1,face+0.0004,0.001).rotation.y=side*Math.PI/2
  }else if(italia){
    profile(alloy,[[0.039,face-0.026],[0.039,face-0.016],[0.035,face-0.012],[0.031,face-0.011],[0.03,face-0.012]],72)
    profile(alloy,[[0.0298,face-0.012],[0.0298,face-0.009],[0.028,face-0.006],[0.026,face-0.006],[0.025,face-0.008]],64,1)
    profile(alloy,[[0.026,face-0.009],[0.026,face-0.006],[0.025,face-0.005],[0,face-0.005]],64,7)
  }else if(laferrari){
    profile(alloy,[[0.064,face-0.026],[0.066,face-0.023],[0.065,face-0.02],[0.061,face-0.016],
      [0.057,face-0.013],[0.052,face-0.012],[0.046,face-0.012],[0.044,face-0.013],[0.042,face-0.016]],80)
    for(let index=0;index<10;index++){
      const angle=(index+0.5)*tau/10,level=0.05*Math.cos(angle),south=0.05*Math.sin(angle)
      disk(black,0.0036,face-0.012,0.001,14,level,south)
      disk(silver,0.0027,face-0.0115,0.0006,12,level,south)
      disk(dark,0.00155,face-0.0112,0.0003,6,level,south)
    }
    profile(black,[[0.044,face-0.017],[0.044,face-0.012],[0.043,face-0.011],[0.041,face-0.011],[0.04,face-0.012],[0.04,face-0.016]],64)
    part(axle,driveNut(side,face+0.001),black,0)
    profile(alloy,[[0.023,face],[0.023,face+0.003],[0.022,face+0.004],[0.02,face+0.005],[0.017,face+0.0056],[0,face+0.0056]],48,1)
  }else if(senna){
    profile(alloy,[[0.051,face-0.035],[0.054,face-0.03],[0.054,face-0.024],[0.052,face-0.019],
      [0.049,face-0.016],[0.046,face-0.015],[0.043,face-0.016],[0.04,face-0.02],[0.035,face-0.024]],72)
    const lock=hexProfile([[0.036,-0.023],[0.039,-0.018],[0.039,-0.005],[0.037,-0.003],[0.032,-0.003]])
    part(axle,lock,black,face).rotation.z=-side*Math.PI/2
    profile(black,[[0.034,face-0.009],[0.034,face-0.002],[0.033,face+0.0008],[0.032,face+0.0018],
      [0.025,face+0.0018],[0.023,face+0.0005],[0.022,face-0.002],[0,face-0.002]],72)
    profile(silver,[[0.0315,face+0.0015],[0.0312,face+0.002],[0.0306,face+0.002],[0.0303,face+0.0015]],72)
    const badge=new T.Shape()
    badge.moveTo(-0.018,-0.005)
    badge.bezierCurveTo(-0.005,0.004,0.013,0.013,0.017,0.006)
    badge.bezierCurveTo(0.019,0.002,0.012,-0.005,0.007,-0.009)
    badge.bezierCurveTo(0.012,0.002,0.001,0.001,-0.018,-0.005)
    const emblem=raisedBadge(new T.ShapeGeometry(badge,9),0.0003)
    part(axle,emblem,silver,face-0.0018).rotation.y=side*Math.PI/2
  }else if(recessedLock){
    const height=face-(id===24?0.002:0.004)
    profile(alloy,[[0.047,face-0.022],[0.046,face-0.016],[0.043,face-0.012],[0.041,face-0.011],[0.039,face-0.012],[0.038,face-0.016],[0.023,face-0.017]],56)
    if(id===24)fitting(driveNut(side,height),14,0)
    else part(axle,driveNut(side,height),black,0)
    profile(id===24?alloy:silver,[[0.0224,height-0.009],[0.0224,height+0.001],[0.0216,height+0.0024],[0.0208,height+0.0024],[0.0202,height+0.0016],[0.0192,height+0.0016],[0.0188,height+0.001]],48,id===24?14:0)
    profile(black,[[0.019,height-0.004],[0.019,height+0.0007],[0.0184,height+0.0011],[0.0175,height+0.001],[0.0168,height-0.0002],[0.016,height-0.0008],[0,height-0.0008]],48)
    const cap=[[0.016,height-0.001],[0.0157,height],[0.0149,height+0.00035],[0.0105,height+0.0007],[0,height+0.0011]]
    if(id===26)fitting(turnedProfile(cap.map(point=>new T.Vector2(...point)),40),9,0).rotation.z=-side*Math.PI/2
    else{
      profile(black,cap,48)
      inlay(0.0144,0.0157,2,height+0.00055)
      const points=Array.from({length:6},(_,index)=>{
        const angle=index*Math.PI/3,radius=index%2?0.0016:0.0148
        return new T.Vector2(-side*radius*Math.sin(angle),radius*Math.cos(angle))
      })
      fitting(raisedBadge(new T.ShapeGeometry(new T.Shape(points)),0.001),2,height+0.00122).rotation.y=side*Math.PI/2
    }
  }else if(porscheLock){
    profile(silver,[[0.045,face-0.021],[0.045,face-0.016],[0.042,face-0.014],[0.0415,face-0.013],[0.0395,face-0.013],[0.039,face-0.014],[0.031,face-0.014]])
    part(axle,driveNut(side,face+0.002),black,0)
    if(rs||shape==='touring')fitting(lockLegend(side,false),14,face+0.00513)
    profile(silver,[[0.0224,face-0.007],[0.0224,face+0.003],[0.0218,face+0.004],[0.0208,face+0.004],[0.0204,face+0.003],[0.0196,face+0.003],[0.0192,face+0.002]])
    profile(black,[[0.0197,face-0.007],[0.0197,face+0.001],[0.0188,face+0.0023],[0.0173,face+0.0023],[0.017,face+0.0014],[0.016,face+0.0014],[0.0157,face+0.0023],[0.011,face+0.0028],[0,face+0.0031]],56)
    if(rs)fitting(centreInscription(side,'rs'),12,face+0.00328)
  }else if(shape==='ultra'){
    profile(alloy,[[0.075,face-0.031],[0.074,face-0.022],[0.067,face-0.018],[0.046,face-0.015],[0.037,face-0.013],
      [0.035,face-0.012],[0.034,face-0.012],[0.033,face-0.013],[0.033,face-0.016]],64)
    profile(alloy,[[0.0328,face-0.017],[0.0328,face-0.013],[0.032,face-0.011],[0.03,face-0.0105],[0,face-0.0105]],64,1)
    const badge=new T.ShapeGeometry(ultraBadge()).scale(0.00053,0.00053,1)
    fitting(raisedBadge(badge,0.0004),14,face-0.0102).rotation.y=side*Math.PI/2
  }else if(shape==='arachnid'){
    profile(alloy,[[0.08,face-0.025],[0.08,face-0.017],[0.078,face-0.013],[0.073,face-0.008],
      [0.064,face-0.006],[0.047,face-0.0053],[0.035,face-0.005],[0.032,face-0.006],[0.029,face-0.004]],90)
    profile(alloy,[[0.032,face-0.006],[0.031,face-0.0035],[0.029,face-0.0024],[0.028,face-0.003],[0,face-0.003]],64,1)
    fitting(raisedBadge(new T.ShapeGeometry(arachnidEmblem()),0.0005),14,face-0.0026).rotation.y=side*Math.PI/2
    disk(dark,0.0018,face-0.0054,0.001,16,0.047*Math.cos(valve+Math.PI/5),0.047*Math.sin(valve+Math.PI/5))
  }else if(shape==='ioniq'){
    profile(alloy,[[0.038,face-0.026],[0.038,face-0.021],[0.035,face-0.013],[0.033,face-0.011],[0.031,face-0.012],[0.029,face-0.01],[0,face-0.01]],64,1)
    fitting(raisedBadge(new T.ShapeGeometry(nEmblem()),0.00055),12,face-0.00955).rotation.y=side*Math.PI/2
    fitting(raisedBadge(new T.ShapeGeometry(nSlash),0.0006),10,face-0.0095).rotation.y=side*Math.PI/2
  }else if(shape==='avant'){
    profile(alloy,[[0.039,face-0.027],[0.039,face-0.015],[0.034,face-0.012],[0.031,face-0.011],[0.03,face-0.0115]],72)
    profile(alloy,[[0.03,face-0.014],[0.03,face-0.011],[0.028,face-0.01],[0,face-0.01]],64,1)
    profile(alloy,[[0.0285,face-0.0104],[0.0282,face-0.0097],[0.0268,face-0.0097],[0.0265,face-0.0101]],64,14)
    const section=[[7.25,-0.1],[7.2,0.24],[6.99,0.43],[5.84,0.43],[5.6,0.23],[5.57,-0.1]]
    for(const index of [-1.5,-0.5,0.5,1.5]){
      const ring=new T.LatheGeometry(section.map(([reach,height])=>new T.Vector2(reach/1000,height/1000)),36)
      fitting(ring,14,face-0.01+index*0.00005,0,-side*index*0.0101).rotation.z=-side*Math.PI/2
    }
  }else if(shape==='nismo'){
    profile(alloy,[[0.042,face-0.028],[0.041,face-0.022],[0.038,face-0.019],[0.0345,face-0.018],[0.033,face-0.02]],64)
    profile(alloy,[[0.0335,face-0.021],[0.0335,face-0.015],[0.0315,face-0.012],[0.029,face-0.012],[0.028,face-0.014],
      [0.026,face-0.014],[0.025,face-0.012],[0,face-0.012]],64,1)
    profile(alloy,[[0.018,face-0.012],[0.0175,face-0.0108],[0.0155,face-0.0108],[0.015,face-0.012]],64,2)
    const badge=new T.Shape([[-21,-4],[-20,4],[-17,5],[17,5],[20,4],[21,-4],[17,-5],[-17,-5]].map(([along,rise])=>new T.Vector2(along/1000,rise/1000)))
    fitting(raisedBadge(new T.ShapeGeometry(badge),0.0016),2,face-0.0106).rotation.y=side*Math.PI/2
    const alphabet={
      N:[[0,-2.4],[0,2.4],[1,2.4],[3.5,-1],[3.5,2.4],[4.4,2.4],[4.4,-2.4],[3.4,-2.4],[0.9,1],[0.9,-2.4]],
      I:[[0,-2.4],[0,2.4],[0.9,2.4],[0.9,-2.4]],
      S:[[0,-2.4],[0,-1.5],[3.3,-1.5],[3.3,-0.4],[0.6,-0.4],[0,0.2],[0,1.8],[0.6,2.4],[4.2,2.4],[4.2,1.5],[0.9,1.5],[0.9,0.5],[3.6,0.5],[4.2,-0.1],[4.2,-1.8],[3.6,-2.4]],
      A:[[0,-2.4],[2,2.4],[3,2.4],[5,-2.4],[4,-2.4],[3.5,-1.3],[1.5,-1.3],[1,-2.4]]
    }
    for(const [letter,shift] of [['N',-15],['I',-9],['S',-6.5],['S',-1],['A',4.5],['N',11]]){
      const path=points=>points.map(([along,rise])=>new T.Vector2((along+shift)/1000,rise/1000))
      const glyph=new T.Shape(path(alphabet[letter]))
      if(letter==='A')glyph.holes.push(new T.Path(path([[1.9,-0.45],[3.1,-0.45],[2.5,1.05]])))
      fitting(raisedBadge(new T.ShapeGeometry(glyph),0.00025),1,face-0.01042).rotation.y=side*Math.PI/2
    }
  }else if(shape==='nsxr'){
    profile(alloy,[[0.041,face-0.028],[0.039,face-0.017],[0.035,face-0.013],[0.031,face-0.012],[0.03,face-0.014]],64)
    profile(alloy,[[0.03,face-0.015],[0.03,face-0.012],[0.028,face-0.011],[0,face-0.011]],64)
    fitting(centreInscription(side,'fl5').scale(1,1.16,1.16),10,face-0.0107)
  }else if(shape==='blackwing'||shape==='nightshade'||shape==='supra'){
    const toyota=shape!=='blackwing'
    const seat=shape==='supra'?0.026:toyota?0.028:0.032
    profile(alloy,[[seat+0.009,face-0.026],[seat+0.008,face-0.015],[seat+0.004,face-0.01],[seat,face-0.009],[seat,face-0.011]],72)
    profile(alloy,[[seat,face-0.012],[seat,face-0.009],[seat-0.002,face-0.008],[0,face-0.008]],64,1)
    if(toyota)inlay(seat-0.0022,seat-0.0011,14,face-0.0079)
    else profile(alloy,[[0.0313,face-0.009],[0.0311,face-0.008],[0.0307,face-0.0077],[0.0299,face-0.0077],[0.0296,face-0.0081]],64,14)
    const glyph=(outline,kind,depth)=>{
      const points=outline.map(([horizontal,vertical])=>new T.Vector2(horizontal/1000,vertical/1000))
      fitting(raisedBadge(new T.ShapeGeometry(new T.Shape(points)),0.0003),kind,face-0.0078+depth).rotation.y=side*Math.PI/2
    }
    if(toyota){
      for(const [width,height,rise,offset] of [[21,14.5,0,0],[15.9,6.5,7,0.00025],[6.2,13.5,0,0.00045]]){
        const oval=ovalBadge(width/1000,height/1000,(width-2.4)/1000,(height-2.1)/1000,64,rise/1000)
        fitting(raisedBadge(new T.ShapeGeometry(oval,32),0.00085),2,face-0.0077+offset).rotation.y=side*Math.PI/2
      }
    }else{
      glyph([[-21,10],[-12,9],[0,10],[12,9],[21,10],[16,-6],[0,-12],[-16,-6]],2,0)
      glyph([[-18.8,7.8],[0,8.3],[18.8,7.8],[14,-4.7],[0,-10.2],[-14,-4.7]],1,0.00015)
      glyph([[-17.1,6.6],[0,7],[17.1,6.6],[16.6,4.7],[-16.6,4.7]],14,0.00032)
      glyph([[-15.9,3.6],[-4.5,3.6],[-4.5,1.5],[-15.3,1.5]],7,0.00032)
      glyph([[4.5,3.6],[15.9,3.6],[14.8,0.6],[4.5,0.6]],10,0.00032)
      glyph([[-3.2,3.6],[3.2,3.6],[3.2,-7],[0,-8.6],[-3.2,-7]],14,0.00032)
      glyph([[-14.3,-0.1],[-4.5,-0.1],[-4.5,-2.4],[-13.4,-2.4]],10,0.00032)
      glyph([[-12.7,-3.5],[-4.5,-3.5],[-4.5,-6.3]],11,0.00032)
      glyph([[4.5,-0.5],[14.1,-0.5],[13.4,-2.4],[4.5,-2.4]],11,0.00032)
      glyph([[4.5,-3.5],[12.7,-3.5],[4.5,-6.3]],7,0.00032)
    }
  }else if(shape==='fit'){
    profile(alloy,[[0.077,face-0.032],[0.076,face-0.02],[0.072,face-0.016],[0.067,face-0.014],[0.035,face-0.014],[0.03,face-0.011],[0.029,face-0.012]],72)
    profile(alloy,[[0.0285,face-0.013],[0.0285,face-0.01],[0.027,face-0.009],[0,face-0.009]],64)
    fitting(centreInscription(side,'fl5').scale(1,1.29,1.29),2,face-0.0087)
  }else if(shape==='works'){
    profile(alloy,[[0.038,face-0.025],[0.038,face-0.017],[0.034,face-0.012],[0.033,face-0.011],[0.031,face-0.012],[0.03,face-0.01],[0,face-0.01]],64,1)
    inlay(0.0267,0.02835,10,face-0.0096)
    for(const red of [false,true]){
      const badge=new T.ShapeGeometry(worksBadge(red)).translate(5.5,0,0).scale(0.00042,0.00042,1)
      fitting(raisedBadge(badge,0.00055),red?10:12,face-0.00955).rotation.y=side*Math.PI/2
    }
  }else if(shape==='gti'){
    profile(alloy,[[0.039,face-0.022],[0.039,face-0.015],[0.034,face-0.013],[0.032,face-0.012],[0.031,face-0.01],[0,face-0.01]],64,1)
    inlay(0.026,0.029,2,face-0.0096)
    fitting(raisedBadge(new T.ShapeGeometry(golfLetters),0.0006),2,face-0.0095).rotation.y=side*Math.PI/2
  }else if(shape==='sport-sv'){
    profile(alloy,[[0.043,face-0.025],[0.042,face-0.015],[0.037,face-0.009],[0.034,face-0.009],[0.033,face-0.012]],64)
    profile(alloy,[[0.034,face-0.011],[0.033,face-0.008],[0.031,face-0.007],[0.023,face-0.007],[0.022,face-0.0076],[0,face-0.0076]],64,1)
    for(const radius of [0.023,0.032])inlay(radius-0.00055,radius,14,face-0.0069)
    inlay(0.0185,0.01945,14,face-0.0074,1,0,0.54)
    const badge=(left,top,points)=>new T.Shape(points.map(([horizontal,vertical])=>new T.Vector2(
      (left+horizontal+0.29*vertical)/1000,(top+vertical)/1000)))
    const letterR=[[0,0],[0,4],[3,4],[3.8,3.2],[3.8,2.2],[3,1.6],[3.9,0],[2.4,0],[1.4,1.6],[1.2,1.6],[1.2,0]]
    const strokes=[badge(-9,0.6,[[0,4],[1.3,4],[1.3,1],[3.3,1],[3.3,0],[0,0]]),
      badge(-5,0.6,[[0,0],[1.1,4],[3,4],[4,0],[2.6,0],[2.4,0.85],[1.5,0.85],[1.3,0]]),
      badge(-0.4,0.6,[[0,0],[0,4],[1.1,4],[2.6,1.9],[2.6,4],[3.8,4],[3.8,0],[2.7,0],[1.1,2.1],[1.1,0]]),
      badge(4,0.6,[[0,0],[0,4],[2.6,4],[3.7,3.2],[3.7,0.8],[2.6,0]]),
      badge(-11.7,-4.7,letterR),
      badge(-7.3,-4.7,[[0,0.8],[0,3.2],[0.8,4],[3.1,4],[3.9,3.2],[3.9,0.8],[3.1,0],[0.8,0]]),
      badge(-2.5,-4.7,[[0,4],[1.3,4],[2,1],[2.7,4],[4,4],[2.9,0],[1.1,0]]),
      badge(2,-4.7,[[0,4],[3.7,4],[3.7,3.1],[1.3,3.1],[1.3,2.5],[3.2,2.5],[3.2,1.6],[1.3,1.6],[1.3,1],[3.7,1],[3.7,0],[0,0]]),
      badge(6.6,-4.7,letterR)]
    for(const [index,left,top] of [[3,4,0.6],[5,-7.3,-4.7]])strokes[index].holes.push(badge(left,top,[[1.2,1],[2.55,1],[2.55,3],[1.2,3]]))
    fitting(raisedBadge(new T.ShapeGeometry(strokes),0.0005),12,face-0.0072).rotation.y=side*Math.PI/2
  }else if(shape==='milled'){
    profile(alloy,[[0.049,face-0.025],[0.046,face-0.016],[0.041,face-0.012],[0.038,face-0.011],[0.0375,face-0.014]],64)
    profile(black,[[0.0375,face-0.012],[0.036,face-0.012],[0.035,face-0.014]],64)
    profile(alloy,[[0.0364,face-0.014],[0.036,face-0.011],[0.033,face-0.01],[0,face-0.01]],64)
  }else if(shape==='taycan'){
    profile(alloy,[[0.044,face-0.027],[0.044,face-0.018],[0.041,face-0.014],[0.038,face-0.013],[0.035,face-0.012],[0.034,face-0.013],[0.034,face-0.015]],64)
    profile(silver,[[0.0338,face-0.017],[0.0338,face-0.013],[0.033,face-0.012],[0.028,face-0.011],[0,face-0.01]],64)
  }else if(competition&&!historic){
    const lock=metal(shape==='ep9'?0x25262a:side>0?0x1957ab:0xb82b22,0.63,0.31)
    lockFinish(lock,side,face+0.008,tread)
    profile(silver,[[0.039,face-0.017],[0.039,face-0.012],[0.038,face-0.011],[0.021,face-0.011]])
    part(axle,driveNut(side,face+0.008),lock,0)
    if(shape==='gt3r')fitting(lockLegend(side,true),12,face+0.01113)
    if(shape==='ep9'){
      profile(alloy,[[0.022,face-0.013],[0.022,face+0.011],[0.0216,face+0.012],[0.0216,face+0.02],
        [0.0205,face+0.022],[0.017,face+0.022],[0.016,face+0.021],[0.016,face+0.014]],64,2)
      profile(black,[[0.016,face+0.014],[0.016,face-0.013]],64)
    }else profile(silver,[[0.022,face-0.013],[0.022,face+0.006],[0.021,face+0.007],[0.017,face+0.007],[0.016,face+0.006],[0.016,face-0.013]])
    disk(dark,0.016,face-0.007,0.005,32)
    part(axle,new T.CylinderGeometry(0.002,0.002,0.034,10),silver,face+0.003)
  }else if(bolts){
    profile(black,[[0.026,face-0.017],[0.026,face-0.005],[0.025,face-0.0018],[0.024,face-0.0009],[0.0216,face-0.0009],[0.0216,face-0.006],[0,face-0.006]],48)
    profile(silver,[[0.023,face-0.001],[0.0226,face],[0.0218,face+0.0004],[0.0212,face],[0.0212,face-0.001]],48)
    if(['g80','chiron','nevera','fl5','mx5','revuelto','alcione'].includes(shape)){
      profile(black,[[0.0215,face-0.001],[0.0215,face],[0.0208,face+0.0015],[0.02,face+0.002],[0,face+0.002]],48)
      if(shape==='revuelto'||shape==='alcione'){
        const outer=[[-14.3,11],[-7.8,13],[0,13.8],[7.8,13],[14.3,11],[14.1,4],[12,-4],[8,-10],[0,-16],[-8,-10],[-12,-4],[-14.1,4]]
        const shapePath=(points,scale=1)=>points.map(([horizontal,vertical])=>new T.Vector2(horizontal*scale/1000,vertical*scale/1000))
        const border=new T.Shape(shapePath(outer))
        border.holes.push(new T.Path(shapePath(outer,0.915)))
        const horns=new T.Shape(shapePath([[-9,0],[-7,2],[-3,2],[0,4],[5,3],[7,1],[10,2],[10.8,5],[10.9,1],[7,-1],[7.5,-4.5],[10,-5.7],[9,-6.6],[5.7,-5.7],[4.6,-2.3],[1,-2],[0,-5],[-1.8,-7.5],[-4,-7],[-2.3,-5.8],[-2.3,-2.3],[-4.2,-1],[-5,-4],[-7,-5],[-9.5,-3.3],[-11.5,-4.1],[-9.5,-2.1],[-7.8,-1.4],[-10,0.1],[-11,2],[-9,0.5]]))
        const crest=new T.Shape(shapePath([[-9.8,7.7],[0,9.5],[9.8,7.7],[9.5,6],[0,7.5],[-9.5,6]]))
        fitting(raisedBadge(new T.ShapeGeometry([border,horns,crest]),0.0003),7,face+0.0022).rotation.y=side*Math.PI/2
      }else if(shape==='g80'){
        profile(silver,[[0.0143,face+0.002],[0.0141,face+0.0023],[0.0133,face+0.0023],[0.0131,face+0.002]],48)
        for(let quadrant=0;quadrant<4;quadrant++){
          const sector=new T.CircleGeometry(0.0132,12,quadrant*Math.PI/2+0.012,Math.PI/2-0.024)
          fitting(raisedBadge(sector,0.0003),quadrant%2?11:12,face+0.0022).rotation.y=side*Math.PI/2
        }
      }else{
        const emblem=centreInscription(side,shape)
        if(shape==='fl5')fitting(emblem,10,face+0.00215)
        else part(axle,emblem,silver,face+0.00215)
      }
    }else profile(alloy,[[0.0215,face-0.001],[0.0215,face],[0.0208,face+0.0006],[0.016,face+0.0014],[0.009,face+0.002],[0,face+0.0023]],48)
  }else{
    disk(black,0.026,face-0.006,0.007);disk(alloy,0.017,face-0.001,0.005,24)
  }
  if(italia||laferrari){
    const size=italia?0.001:0.00075
    const outline=[[-9,12],[-7,16],[-7,18],[-5,16],[-3,18],[-3,16],[1,14],[-1,14],[2,11],[0,11],
      [1,8],[1,5],[6,0],[9,0],[12,5],[14,6],[12,2],[13,0],[15,-1],[13,-3],[10,-2],[8,-3],
      [8,-6],[5,-9],[9,-11],[7,-16],[4,-16],[6,-12],[2,-10],[1,-8],[-1,-11],[2,-15],[1,-18],
      [-3,-18],[-1,-16],[-4,-11],[-2,-6],[0,-4],[-4,1],[-6,0],[-10,3],[-13,0],[-15,1],[-11,6],
      [-6,4],[-6,6],[-10,8],[-13,6],[-15,7],[-11,11],[-5,9],[-4,12],[-6,12],[-9,10],[-11,11]]
    const horse=new T.Shape(outline.map(([along,rise])=>new T.Vector2(along*size,rise*size)))
    fitting(raisedBadge(new T.ShapeGeometry(horse),0.0003),italia?1:14,face+(italia?-0.0048:0.0058)).rotation.y=side*Math.PI/2
  }
  if(shape==='spyder'||shape==='taycan'||shape==='milled'){
    const size=shape==='spyder'?0.001:0.002
    const cap=face+(shape==='spyder'?0.00325:-0.00975)
    const shield=(finish,points)=>{
      const outline=new T.Shape(points.map(([horizontal,vertical])=>new T.Vector2(horizontal*size,vertical*size)))
      fitting(raisedBadge(new T.ShapeGeometry(outline),finish===7?0.0014:0.0002),finish,cap+(finish===7?0:0.00015)).rotation.y=side*Math.PI/2
    }
    shield(7,[[-9,9.6],[0,10.8],[9,9.6],[9,-1.4],[8.4,-4.1],[6.9,-6.9],[4.3,-9.6],[0,-12.1],[-4.3,-9.6],[-6.9,-6.9],[-8.4,-4.1],[-9,-1.4]])
    for(const [height,inner,outer,finish] of [[6.3,0.55,8.35,10],[4.45,3.7,8.35,1],[2.6,3.7,8.35,10],[0.75,3.7,8.35,1]]){
      shield(finish,[[inner,height],[outer,height],[outer,height-1.4],[inner,height-1.4]])
      shield(finish,[[-inner,-height],[-outer+(height>4?1.2:0.25),-height],[-outer+(height>4?0.65:0.12),-height+1.4],[-inner,-height+1.4]])
    }
    shield(1,[[-2.1,-3.1],[-1.2,-0.5],[-2.2,0.6],[-2.3,2.9],[-0.4,0.7],[0.4,1.2],[0.2,3.2],[1.2,4.2],[3,2.5],[1.7,2.5],[2,-0.5],[0,-1.1],[0.8,-3.5],[-0.6,-2.2],[-0.8,-1.6]])
  }
  if(classic&&id!==12){
    for(let wing=0;wing<3;wing++)spoke(wing*tau/3,[[0.019,0,0.012,-0.005],[0.035,0,0.01,-0.009],[0.058,side*0.006,0.008,-0.013],[0.064,side*0.009,0.003,-0.013]],silver)
    disk(silver,0.024,face+0.003,0.009,36)
  }
  const level=Math.cos(valve)*(rim-0.022),south=Math.sin(valve)*(rim-0.022)
  part(axle,valveAssembly(classic),alloy,lip,level,south).rotation.z=-side*Math.PI/2
  const count=front?2:3,increment=0.015/(rim-0.019)
  const center=valve+Math.floor(spokes/2)*mountingAngle
  const padCenter=lip-0.036
  pivot.userData.brakeFit.weightBack=padCenter-0.006
  for(let index=0;index<count;index++){
    const angle=center+(index-(count-1)*0.5)*increment
    const radius=rim-0.017
    const phase=side*(angle-Math.PI/2)
    fitting(balanceStrip(radius,phase,increment,false),3,padCenter).rotation.z=-side*Math.PI/2
    fitting(balanceStrip(radius,phase,increment,true),1,padCenter).rotation.z=-side*Math.PI/2
  }
}
