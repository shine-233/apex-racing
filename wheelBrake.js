import * as T from 'three'
import {mergeGeometries,mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js'
import {bellFinish,caliperFinish,ventFinish} from './wheelSurface.js'

const tau=2*Math.PI
const drillGroups=28,drillRows=4,boreRadius=.0035
const drillRadius=(rotor,row)=>rotor-.011-row*rotor*.115
const drillPhase=row=>row*.18*tau/drillGroups

export function brakeBell(axle,side,plane,face,hat,disc,formula=false,bolts=12){
  const parts=[],neck=Math.min(formula?0.041:0.051,hat-0.021)
  const seat=face-plane-(formula?0.034:0.049)
  const boltCircle=hat-(formula?0.006:0.007)
  const base=formula?0.002:0.005
  function turn(color,section,segments=64,level=0,depth=0){
    const part=new T.LatheGeometry(section.map(([radius,rise])=>new T.Vector2(radius,rise)),segments)
    part.rotateZ(-side*Math.PI/2).translate(side*plane,level,depth)
    part.deleteAttribute('uv')
    part.normalizeNormals()
    const tint=new T.Color(color),colors=new Float32Array(part.attributes.position.count*3)
    for(let index=0;index<colors.length;index+=3)tint.toArray(colors,index)
    part.setAttribute('color',new T.BufferAttribute(colors,3))
    parts.push(part)
  }
  turn(0x323439,[[0.025,-0.005],[hat+0.002,-0.005],[hat+0.002,0],[hat-0.002,base],[hat-0.013,base],
    [neck+0.003,0.014],[neck,0.019],[neck,seat-0.004],[neck+0.003,seat-0.001],[neck+0.002,seat],
    [0.026,seat],[0.025,seat-0.001],[0.025,-0.005]])
  turn(0xa69f93,[[neck,0.019],[neck+0.001,0.02],[neck+0.001,0.022],[neck,0.023]])
  turn(0x65666a,[[hat-0.014,base],[hat-0.012,base+0.0003],[hat-0.002,base+0.0003],[hat,base-0.002]])
  for(let index=0;index<bolts;index++){
    const angle=tau*index/bolts,level=boltCircle*Math.cos(angle),depth=boltCircle*Math.sin(angle)
    turn(0x807970,[[0.0052,base],[0.0052,base+0.001],[0.0047,base+0.0014],[0.0032,base+0.0014]],12,level,depth)
    turn(0xbcb4a2,[[0.0039,base+0.001],[0.0039,base+0.003],[0.0035,base+0.0035],[0.0018,base+0.0035]],6,level,depth)
    turn(0x19191a,[[0.0018,base+0.0035],[0.0015,base+0.0025],[0,base+0.0025]],6,level,depth)
  }
  const metal=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:0.36,metalness:0.73})
  metal.name='wheel-bell'
  bellFinish(metal,disc,hat,boltCircle,side,plane,base,tau/bolts)
  const bell=new T.Group()
  bell.add(new T.Mesh(mergeGeometries(parts),metal))
  axle.add(bell)
  for(const part of parts)part.dispose()
}

function groupCasting(groups,geometry,material){
  geometry.deleteAttribute('uv')
  if(!geometry.index){
    const indexed=mergeVertices(geometry,1e-7)
    geometry.dispose()
    geometry=indexed
  }
  if(!groups.has(material))groups.set(material,[])
  groups.get(material).push(geometry)
}

function recessedBolt(size,depth){
  const rows=[[1,0],[1,0.87],[0.89,1],[0.51,1],[0.44,0.89],[0.44,0.67]]
  const profile=rows.map(([radius,offset])=>new T.Vector2(size*radius,depth*offset))
  const turned=new T.LatheGeometry(profile,6)
  const bolt=turned.toNonIndexed()
  turned.dispose()
  bolt.computeVertexNormals()
  return bolt.rotateZ(-Math.PI/2)
}

function arcSection(inner,outer,angle,sweep,depth,bevel,center=0.182){
  const first=Math.PI/2-angle-sweep/2,last=first+sweep
  const shape=new T.Shape()
  shape.absarc(0,-center,outer,first,last,false)
  shape.absarc(0,-center,inner,last,first,true)
  shape.closePath()
  const geometry=new T.ExtrudeGeometry(shape,{depth,bevelSize:bevel,bevelThickness:bevel,bevelSegments:1,curveSegments:Math.max(2,Math.ceil(sweep*5))})
  return geometry.rotateY(Math.PI/2).rotateX(Math.PI/2)
}

function porscheLetters(){
  const shapes=[]
  function glyph(origin,vertices,counter){
    const points=edges=>edges.map(([level,reach])=>new T.Vector2(origin+level,reach))
    const shape=new T.Shape(points(vertices))
    if(counter)shape.holes.push(new T.Path(points(counter)))
    shapes.push(shape)
  }
  const bowl=[[2.1,2.7],[8.9,2.7],[9.5,2.4],[9.5,1.1],[8.9,0.8],[2.1,0.8]]
  glyph(-50,[[0,-4.6],[0,4.6],[9.6,4.6],[10.9,4.2],[11.6,3.3],[11.6,0.4],[10.9,-0.6],[9.6,-1.1],[2.1,-1.1],[2.1,-4.6]],bowl)
  glyph(-36.6,[[0,-2.7],[0,2.7],[0.6,4],[1.9,4.6],[9.8,4.6],[11.1,4],[11.7,2.7],[11.7,-2.7],[11.1,-4],[9.8,-4.6],[1.9,-4.6],[0.6,-4]],
    [[2.1,2.2],[2.6,2.7],[9.1,2.7],[9.6,2.2],[9.6,-2.2],[9.1,-2.7],[2.6,-2.7],[2.1,-2.2]])
  glyph(-22.9,[[0,-4.6],[0,4.6],[9.6,4.6],[11,4.1],[11.6,3.2],[11.6,0.2],[10.6,-0.7],[11.6,-1.7],[11.6,-4.6],[9.5,-4.6],[9.5,-1.9],[8.9,-1.1],[2.1,-1.1],[2.1,-4.6]],bowl)
  glyph(-9.2,[[0,-4.6],[0,-2.7],[9,-2.7],[9.6,-2.2],[9.6,-1.4],[9,-0.9],[1.8,-0.9],[0.5,-0.4],[0,0.5],[0,3.2],[0.5,4.1],[1.8,4.6],[11.6,4.6],[11.6,2.7],[2.6,2.7],[2,2.2],[2,1.4],[2.6,0.9],[9.8,0.9],[11.1,0.4],[11.6,-0.5],[11.6,-3.2],[11.1,-4.1],[9.8,-4.6]])
  glyph(4.4,[[11.4,2.7],[2.7,2.7],[2.1,2.1],[2.1,-2.1],[2.7,-2.7],[11.4,-2.7],[11.4,-4.6],[1.9,-4.6],[0.6,-4],[0,-2.7],[0,2.7],[0.6,4],[1.9,4.6],[11.4,4.6]])
  glyph(17.9,[[0,-4.6],[0,4.6],[2.1,4.6],[2.1,1],[9.5,1],[9.5,4.6],[11.6,4.6],[11.6,-4.6],[9.5,-4.6],[9.5,-1],[2.1,-1],[2.1,-4.6]])
  glyph(31.8,[[0,-4.6],[0,4.6],[11.5,4.6],[11.5,2.7],[2.1,2.7],[2.1,0.9],[11.1,0.9],[11.1,-0.9],[2.1,-0.9],[2.1,-2.7],[11.5,-2.7],[11.5,-4.6]])
  return curvedLetters(shapes)
}

function bugattiLetters(){
  const shapes=[]
  function outline(offset,points,holes=[]){
    const path=edges=>edges.map(([level,reach])=>new T.Vector2(level+offset,reach))
    const shape=new T.Shape(path(points))
    for(const ring of holes)shape.holes.push(new T.Path(path(ring)))
    shapes.push(shape)
  }
  outline(-46,[[0,8],[7,8],[10,6],[10,2],[8,0],[10,-2],[10,-6],[7,-8],[0,-8]],
    [[[3,5],[6,5],[7,4],[7,2],[6,1],[3,1]],[[3,-5],[6,-5],[7,-4],[7,-2],[6,-1],[3,-1]]])
  outline(-32,[[0,8],[3,8],[3,-4],[4,-5],[6,-5],[7,-4],[7,8],[10,8],[10,-5],[7,-8],[3,-8],[0,-5]])
  outline(-18,[[10,4],[7,4],[6,5],[4,5],[3,4],[3,-4],[4,-5],[6,-5],[7,-4],[7,-1],[5,-1],[5,1],[10,1],[10,-5],[7,-8],[3,-8],[0,-5],[0,5],[3,8],[7,8],[10,5]])
  outline(-4,[[0,-8],[4,8],[8,8],[12,-8],[9,-8],[8,-4],[4,-4],[3,-8]],[[[4.6,-1],[6,5],[7.4,-1]]])
  for(const origin of [11,25])outline(origin,[[0,8],[11,8],[11,5],[7,5],[7,-8],[4,-8],[4,5],[0,5]])
  outline(41,[[0,8],[3,8],[3,-8],[0,-8]])
  return curvedLetters(shapes)
}

function lamborghiniLetters(){
  const shapes=[]
  function pen(offset,points,width=1.25){
    const path=points.map(([level,reach])=>new T.Vector2(offset+level+reach*0.29,reach))
    const left=[],right=[]
    for(const [index,point] of path.entries()){
      const tangent=path[Math.min(path.length-1,index+1)].clone().sub(path[Math.max(0,index-1)]).normalize()
      const normal=new T.Vector2(-tangent.y,tangent.x).multiplyScalar(width/2)
      left.push(point.clone().add(normal));right.push(point.clone().sub(normal))
    }
    shapes.push(new T.Shape([...left,...right.reverse()]))
  }
  function loop(offset){
    pen(offset,[[6,2],[4,3],[2,2.6],[0,0.3],[0,-2.7],[1.4,-4.7],[3.6,-4.6],[5.5,-2.6],[6,0.2],[5.8,2.4]])
  }
  function arch(offset){
    pen(offset,[[0,-4.7],[0.3,3],[0.4,-0.8],[2.2,1.7],[4.4,3],[5.7,2.3],[5.7,-3.4],[6.6,-4.5],[8,-3.8]])
  }
  function dot(offset){
    pen(offset,[[0,3],[0,-3.6],[1.4,-4.6],[3.4,-3.1]])
    pen(offset,[[0,5],[0,6.8]],1.6)
  }
  pen(-50,[[-0.5,3],[1,6.5],[4.6,8.3],[6.6,7],[6.7,4],[5,0.5],[0,-4.9],[5,-3.9],[12,-5.7],[18,-6.3]],1.55)
  loop(-39);pen(-33,[[0,3],[0,-4],[1.4,-4.5],[3,-3.6]])
  arch(-30);arch(-24)
  loop(-15);pen(-15,[[0,-2],[0,7.8],[0.9,8.9],[2.3,8.4],[2.3,6.2],[0,2.3]])
  loop(-7);pen(-1,[[0,2],[1.8,1],[4,1.5]])
  pen(3,[[0,-4.7],[0,3],[0,-0.5],[2,2.2],[4,2.8],[5,2]])
  loop(9);pen(15,[[0,3],[0,-7.6],[-1.2,-10],[-3.3,-10.2],[-4.4,-8.7],[-3,-6.7],[2.4,-4.2]])
  arch(18);pen(18,[[0,1],[0.7,8.6],[1.9,9],[2.7,7.7],[1.8,4],[0,1]])
  dot(26);arch(30);dot(38)
  pen(40,[[0,-3.9],[3,-4.6],[6,-3.1],[8,-1]])
  return curvedLetters(shapes)
}

function castLettering(){
  const shapes=[]
  function stroke(points){
    const shape=new T.Shape(points.map(point=>new T.Vector2(...point)))
    shapes.push(shape)
    return shape
  }
  function bowl(center,stem=false){
    const circle=radius=>Array.from({length:16},(_,index)=>new T.Vector2(center+radius*Math.cos(index*tau/16),radius*Math.sin(index*tau/16)))
    const ring=new T.Shape(circle(7.25))
    ring.holes.push(new T.Path(circle(3.35)))
    shapes.push(ring)
    if(stem)stroke([[center-7.25,0],[center-7.25,10],[center-6,11.35],[center-3.4,11.35],[center-3.4,0]])
  }
  bowl(-46,true)
  stroke([[-36,-7],[-36,1],[-35,4],[-33,6.3],[-30,7.2],[-26,7.2],[-26,3.5],[-30,3.5],[-32,1.5],[-32,-7]])
  const eye=new T.Shape()
  eye.absarc(-17,0,7.25,0.72,tau-0.72)
  eye.absarc(-17,0,3.35,-0.72,0.72,true)
  shapes.push(eye)
  stroke([[-11.55,4.8],[-9.9,1],[-9.9,-1.1],[-18.7,-1.1],[-18.7,1.25],[-13.7,1.25],[-14.5,2.25]])
  stroke([[-7,-7],[-7,2],[-6,5],[-3,7],[0,7],[3.5,5.4],[7,7],[10,7],[13,5],[14,2],[14,-7],[10,-7],[10,1.6],[8.8,3.2],[6.8,3.2],[5.5,1.6],[5.5,-7],[1.5,-7],[1.5,1.6],[0,3.2],[-1.7,3.2],[-3,1.6],[-3,-7]])
  bowl(24,true)
  bowl(41)
  return curvedLetters(shapes)
}

export function worksBadge(red=false){
  const shapes=[]
  function polygon(points){
    shapes.push(new T.Shape(points.map(([horizontal,vertical])=>new T.Vector2(horizontal+0.33*vertical,vertical))))
  }
  if(!red)for(const [left,top] of [[-51,10],[-28,10],[-39.5,3.33],[-51,-3.34],[-28,-3.34]]){
    polygon([[left,top],[left+11.5,top],[left+11.5,top-6.67],[left,top-6.67]])
  }
  const strokes={J:'400 404 044 033',O:'000 400 404 004 000',H:'000 004|002 402|400 404',N:'004 000 404 400',C:'400 000 004 404',P:'004 000 400 402 002',E:'400 000 004 404|002 302',R:'004 000 400 402 002|202 404',W:'000 104 202 304 400',K:'000 004|400 002 404',S:'400 000 002 402 404 004'}
  for(const [word,top] of red?[['WORKS',-4.5]]:[['JOHN',9.5],['COOPER',2.5]]){
    const step=52/word.length
    for(const [index,letter] of [...word].entries())for(const line of strokes[letter].split('|')){
      const points=line.split(' ').map(code=>[-13+step*index+Number(code[0])*(step-2.7)/4,top-Number(code[2])*1.17])
      for(let segment=1;segment<points.length;segment++){
        const [left,bottom]=points[segment-1],[right,upper]=points[segment]
        const length=Math.hypot(right-left,upper-bottom),along=(right-left)/length*0.69,rise=(upper-bottom)/length*0.69
        polygon([[left-along-rise,bottom-rise+along],[right+along-rise,upper+rise+along],[right+along+rise,upper+rise-along],[left-along+rise,bottom-rise-along]])
      }
    }
  }
  return shapes
}

function curvedLetters(shapes,scale=0.00114){
  const letters=new T.ShapeGeometry(shapes,8)
  const position=letters.attributes.position
  for(let index=0;index<position.count;index++){
    const level=(position.getX(index)+2.5)*scale
    const reach=position.getY(index)*scale
    position.setXYZ(index,0,level,reach-0.008-2.4*level*level)
  }
  letters.computeVertexNormals()
  return letters
}

function caliperBridge(angle,sweep,halfWidth){
  const contour=[[-1,0.209],[-1,0.222],[-0.91,0.2239],[-0.73,0.2245],[-0.59,0.2241],[-0.5,0.222],
    [0,0.2218],[0.5,0.222],[0.59,0.2241],[0.73,0.2245],[0.91,0.2239],[1,0.222],[1,0.209],
    [0.86,0.2075],[0,0.2075],[-0.86,0.2075]].map(([side,radius])=>{
      const phase=angle+sweep*side/2
      return new T.Vector2(radius*Math.sin(phase),radius*Math.cos(phase)-0.182)
    })
  const points=[],indices=[],count=contour.length
  const center=new T.Vector2(0.216*Math.sin(angle),0.216*Math.cos(angle)-0.182)
  const sections=[[-halfWidth,0.19],[-halfWidth+0.0016,0],[halfWidth-0.0016,0],[halfWidth,0.19]]
  for(const [offset,bevel] of sections){
    const base=points.length/3
    for(const [index,point] of contour.entries()){
      const corner=point.clone().lerp(center,bevel)
      points.push(offset,corner.x,corner.y)
      if(!base)continue
      const here=base+index,next=base+(index+1)%count
      indices.push(here-count,here,next,next,next-count,here-count)
    }
  }
  const last=3*count
  for(const [first,second,third] of T.ShapeUtils.triangulateShape(contour,[])){
    indices.push(first,third,second,last+first,last+second,last+third)
  }
  const bridge=new T.BufferGeometry()
  bridge.setAttribute('position',new T.Float32BufferAttribute(points,3))
  bridge.setIndex(indices)
  bridge.computeVertexNormals()
  return bridge
}

export function formulaShield(pivot,side,face){
  const {barrel,plane,thickness}=pivot.userData.brakeFit
  const edge=barrel-0.005,inner=edge-0.028,outer=edge-0.013
  const inlet=-face+0.021,back=plane-thickness-0.043
  const parts=[]
  function ring(points,steps=72,start=0,span=tau){
    const section=points.map(([radius,axial])=>new T.Vector2(radius,axial))
    const shape=new T.LatheGeometry(section,steps,start,span)
    shape.rotateZ(-side*Math.PI/2)
    shape.normalizeNormals()
    parts.push(shape)
  }
  ring([[0.041,back],[0.043,back],[0.046,back-0.004],[0.063,inlet+0.039],
    [inner-0.006,inlet+0.003],[inner-0.002,inlet],[inner,inlet],[inner,inlet+0.013]])
  ring([[outer,inlet+0.013],[outer,inlet],[edge-0.004,inlet],[edge,inlet+0.004],
    [edge,back-0.002],[edge-0.002,back],[edge-0.004,back]])
  for(let slot=0;slot<12;slot++){
    const phase=slot*tau/12
    ring([[inner,inlet],[outer,inlet]],2,phase-tau/72,tau/36)
    for(const end of [-1,1]){
      const wall=new T.PlaneGeometry(0.013,outer-inner)
      wall.translate(side*(inlet+0.0065),(inner+outer)/2,0)
      wall.rotateX(Math.PI/2+side*(phase+end*tau/72))
      parts.push(wall)
    }
  }
  const carbon=new T.MeshStandardMaterial({color:0x24262a,metalness:0.29,roughness:0.43,side:T.DoubleSide})
  const shield=new T.Mesh(mergeGeometries(parts),carbon)
  shield.name='fixed-brake-shield'
  pivot.add(shield)
  for(const part of parts)part.dispose()
}

export function formulaCaliper(pivot,side,front,plane,body,lining,metal,disc){
  const {rotor,thickness}=pivot.userData.brakeFit
  caliperFinish(body,disc,rotor,side*(plane-thickness/2),thickness)
  const direction=front?1:-1,groups=new Map()
  function add(geometry,finish,offset,angle=0,distance=0){
    geometry.scale(side,side*direction,direction)
    geometry.translate(side*(plane+offset),side*direction*Math.sin(angle)*distance,direction*Math.cos(angle)*distance)
    groupCasting(groups,geometry,finish)
  }
  function arc(finish,inner,outer,angle,sweep,offset,depth,bevel){
    add(arcSection(rotor*inner,rotor+outer,angle,sweep,depth,bevel,0),finish,offset)
  }
  const travel=rotor*0.814,cap=rotor*0.124
  for(const end of [1,-1]){
    const face=end>0?0:-thickness
    arc(lining,0.606,-0.004,0,0.882,face+(end>0?0.001:-0.009),0.008,0.0004)
    arc(metal,0.597,-0.001,0,0.901,face+(end>0?0.009:-0.0115),0.0025,0.0004)
    arc(body,0.633,0.004,0,1.034,face+(end>0?0.013:-0.026),0.013,0.0018)
    for(const angle of [-0.318,0,0.318]){
      const boss=new T.SphereGeometry(1,20,10).scale(0.007,cap,cap)
      add(boss,body,face+end*0.026,angle,travel)
      const lip=new T.TorusGeometry(cap*0.68,0.00085,5,20).rotateY(Math.PI/2)
      add(lip,body,face+end*0.031,angle,travel)
    }
    for(const angle of [-0.472,0.472]){
      const head=recessedBolt(0.0048,0.004)
      if(end<0)head.rotateZ(Math.PI)
      add(head,metal,face+end*0.026,angle,rotor*0.912)
      add(new T.CylinderGeometry(0.0023,0.0023,0.001,6).rotateZ(Math.PI/2),lining,face+end*0.0283,angle,rotor*0.912)
    }
    for(let rib=0;rib<4;rib++){
      const distance=rotor-0.003-rib*0.0032
      arc(body,(distance-0.001)/rotor,distance-rotor,0,0.807,face+(end>0?0.0265:-0.0315),0.005,0.0003)
    }
  }
  for(const angle of [-0.413,-0.149,0.149,0.413])arc(body,1+0.002/rotor,0.0102,angle,0.091,-thickness-0.023,thickness+0.046,0.00085)
  for(const [finish,parts] of groups)pivot.add(new T.Mesh(mergeGeometries(parts),finish))
  pivot.userData.brakeFit.pistons=6
}

const drilledFaces=new WeakMap()

function machinedFace(axle,side,plane,shell,rotor,hat,steel,thickness,slots,dimpled,inside=false){
  const through=!slots&&!dimpled
  steel.userData.cavity={value:new T.Vector4(side,plane,through?shell:dimpled?0.0028:0.0016,through?thickness:inside?-thickness:0)}
  const vehicle=through&&axle.parent?.parent
  if(!vehicle){
    for(const geometry of faceGeometry(side,plane,shell,rotor,hat,thickness,slots,dimpled,inside))axle.add(new T.Mesh(geometry,steel))
    return
  }
  let templates=drilledFaces.get(vehicle)
  if(!templates){
    templates=new Map()
    drilledFaces.set(vehicle,templates)
    queueMicrotask(()=>drilledFaces.delete(vehicle))
  }
  const key=[rotor,hat,shell,thickness].join(':')
  if(!templates.has(key))templates.set(key,faceGeometry(1,thickness/2,shell,rotor,hat,thickness,0,false,false))
  for(const template of templates.get(key)){
    const face=new T.Mesh(template.clone(),steel)
    face.position.x=side*(plane-thickness/2)
    axle.add(face)
  }
}

function faceGeometry(side,plane,shell,rotor,hat,thickness,slots,dimpled,inside){
  const through=!slots&&!dimpled
  const outward=inside?-side:side
  const circle=(radius,count,up=0,south=0)=>Array.from({length:count},(_,index)=>{
    const angle=index*tau/count
    return new T.Vector2(up+Math.sin(angle)*radius,south+Math.cos(angle)*radius)
  })
  const perimeter=circle(rotor-0.001,96),openings=[circle(hat,96)]
  const channels=[openings[0]]
  const bevels={positions:[],indices:[]},walls={positions:[],indices:[]}
  function join(points,outer,inner,front,back){
    const add=(ring,index,depth)=>points.positions.push(side*(inside?plane-thickness+depth:plane-depth),ring[index].x,ring[index].y)
    if(through){
      const start=points.positions.length/3
      for(let edge=0;edge<outer.length;edge++){
        add(outer,edge,front);add(inner,edge,back)
        const current=start+edge*2,next=start+(edge+1)%outer.length*2
        if(edge%2)points.indices.push(current,next,next+1,current,next+1,current+1)
        else points.indices.push(current,next,current+1,next,next+1,current+1)
      }
      return
    }
    for(let edge=0;edge<outer.length;edge++){
      const next=(edge+1)%outer.length
      const start=points.positions.length/3
      add(outer,edge,front);add(outer,next,front);add(inner,edge,back);add(inner,next,back)
      points.indices.push(start,start+1,start+2,start+1,start+3,start+2)
    }
  }
  function closeFloor(floor,depth){
    const start=walls.positions.length/3
    for(const point of floor)walls.positions.push(side*(inside?plane-thickness+depth:plane-depth),point.x,point.y)
    for(let index=1;index<floor.length-1;index++)walls.indices.push(start,start+index,start+index+1)
  }
  if(slots){
    const depth=0.0016,reach=rotor*0.77,span=rotor*0.172
    for(let slot=0;slot<slots;slot++){
      const angle=(slot+(inside?0.5:0))*tau/slots,tilt=angle+0.37
      const center=new T.Vector2(reach*Math.cos(angle),reach*Math.sin(angle))
      const outline=width=>Array.from({length:10},(_,index)=>{
        const phase=(index%5)*Math.PI/4-Math.PI/2,sign=index<5?1:-1
        return new T.Vector2(sign*(span+width*Math.cos(phase)),sign*width*Math.sin(phase)).rotateAround(new T.Vector2(),tilt).add(center)
      })
      const edge=outline(0.002),floor=outline(0.0014)
      openings.push(edge)
      join(bevels,edge,floor,0,0.0006)
      join(walls,floor,floor,0.0006,depth)
      closeFloor(floor,depth)
    }
  }else for(let set=0;set<drillGroups;set++)for(let hole=0;hole<drillRows;hole++){
    const angle=set*tau/drillGroups+drillPhase(hole),distance=drillRadius(rotor,hole)
    const up=Math.sin(angle)*distance,south=Math.cos(angle)*distance
    const edge=circle(0.0042,8,up,south),bore=circle(boreRadius,8,up,south)
    openings.push(edge)
    join(bevels,edge,bore,0,0.0007)
    if(dimpled){
      const floor=circle(0.0012,8,up,south)
      join(walls,bore,floor,0.0007,0.0028)
      closeFloor(floor,0.0028)
    }else{
      channels.push(bore)
      join(walls,bore,bore,0.0007,shell)
    }
  }
  if(slots?outward<0:outward>0){
    bevels.indices.reverse();walls.indices.reverse()
  }
  function surface(mesh,rim,holes,offset,direction){
    const start=mesh.positions.length/3
    for(const point of [...rim,...holes.flat()])mesh.positions.push(side*offset,point.x,point.y)
    for(const triangle of T.ShapeUtils.triangulateShape(rim,holes)){
      if(direction<0)triangle.reverse()
      for(const index of triangle)mesh.indices.push(start+index)
    }
  }
  surface(bevels,perimeter,openings,inside?plane-thickness:plane,outward)
  if(through)surface(walls,circle(rotor,96),channels,plane-shell,-side)
  return [bevels,walls].map(({positions,indices})=>{
    if(through){
      const count=positions.length/3,center=side*(2*plane-thickness)
      for(let index=0;index<count*3;index+=3)positions.push(center-positions[index],positions[index+1],positions[index+2])
      for(let index=indices.length-1;index>=0;index--)indices.push(count+indices[index])
    }
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    return geometry
  })
}

function carbonDisc(axle,side,plane,rotor,hat,thickness,steel,dark,profile){
  const columns=144,rows=3,spacing=0.008,opening=0.0028,depth=0.015
  const center=plane-thickness/2,edge=spacing*rows/2
  ventFinish(dark,steel,rotor,center*side,edge,depth)
  profile(steel,[[hat,plane],[rotor-0.001,plane],[rotor,plane-0.001],[rotor,center+edge]],columns*2)
  profile(steel,[[rotor,center-edge],[rotor,plane-thickness+0.001],[rotor-0.001,plane-thickness],[hat,plane-thickness]],columns*2)
  profile(dark,[[rotor-depth,center+edge],[rotor-depth,center-edge]],columns)
  const crown=[],wall=[],mouthIndices=[],wallIndices=[]
  const stride=2*columns,grid=new Int32Array(stride*(rows*2+1)).fill(-1)
  function edgePoint(column,row){
    const index=row*stride+column%stride
    if(grid[index]!==-1)return grid[index]
    const angle=column*tau/stride
    grid[index]=crown.length/3
    crown.push(side*(center+(row-rows)*spacing/2),rotor*Math.cos(angle),rotor*Math.sin(angle))
    return grid[index]
  }
  for(let column=0;column<columns;column++)for(let row=0;row<rows;row++){
    const angle=(column+0.5)*tau/columns,offset=center+spacing*(row-1)
    const start=wall.length/3,mouth=[],lip=[]
    for(let corner=0;corner<8;corner++){
      const phase=corner*tau/8,across=Math.cos(phase),around=Math.sin(phase)
      lip.push(edgePoint(column*2+1+Math.round(around),row*2+1+Math.round(across)))
      const innerAngle=angle+around*opening/rotor
      const point=side*(offset+opening*across),cosine=Math.cos(innerAngle),sine=Math.sin(innerAngle)
      mouth.push(crown.length/3)
      crown.push(point,rotor*cosine,rotor*sine)
      wall.push(point,rotor*cosine,rotor*sine,point,(rotor-depth)*cosine,(rotor-depth)*sine)
      const current=start+corner*2,next=start+(corner+1)%8*2
      wallIndices.push(current,next,current+1,next,next+1,current+1)
    }
    for(let corner=0;corner<8;corner++){
      const next=(corner+1)%8
      mouthIndices.push(lip[corner],lip[next],mouth[corner],lip[next],mouth[next],mouth[corner])
    }
  }
  for(const [vertices,indices,material] of [[crown,mouthIndices,steel],[wall,wallIndices,dark]]){
    const geometry=new T.BufferGeometry()
    if(side>0)indices.reverse()
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geometry.setIndex(indices)
    geometry.computeVertexNormals();axle.add(new T.Mesh(geometry,material))
  }
  return {columns,rows,spacing,center,depth}
}

function ventilation(axle,steel,side,plane,rotor,thickness,shell,drilled,slotted,dimpled){
  const curved=slotted||dimpled||drilled
  const count=drilled?2*drillGroups:slotted?48:dimpled?50:rotor>=0.16?44:36
  const pitch=tau/count,outer=rotor-0.00075,inner=rotor*0.54
  let width=Math.min(0.0044,inner*pitch*0.33)
  const sections=curved?2:1
  const path=[]
  for(let row=0;row<=sections;row++){
    const blend=row/sections
    const radius=drilled&&row===1?drillRadius(rotor,2):inner+(outer-inner)*blend
    const sweep=drilled?drillPhase((drillRadius(rotor,0)-radius)/(rotor*.115)):curved?0.21*(1-blend**1.6):0
    path.push({radius,sweep})
  }
  if(drilled)for(let step=1;step<=sections;step++){
    const point=path[step-1],adjacent=path[step]
    const turn=adjacent.sweep-point.sweep
    const radial=adjacent.radius*Math.cos(turn)-point.radius,tangent=adjacent.radius*Math.sin(turn)
    const squared=radial**2+tangent**2
    for(let row=0;row<drillRows;row++)for(const direction of [-1,1]){
      const phase=drillPhase(row)+direction*pitch/2-point.sweep,radius=drillRadius(rotor,row)
      const across=radius*Math.sin(phase),along=radius*Math.cos(phase)-point.radius
      const fraction=Math.max(0,Math.min(1,(along*radial+across*tangent)/squared))
      const clearance=Math.hypot(along-fraction*radial,across-fraction*tangent)-boreRadius
      width=Math.min(width,2*(clearance-0.0001))
    }
  }
  const vertices=[],indices=[]
  function quad(first,second,third,fourth){
    indices.push(first,second,third,third,fourth,first)
  }
  for(let blade=0;blade<count;blade++){
    for(let row=0;row<=sections;row++){
      const {radius,sweep}=path[row]
      const angle=(blade+0.5)*pitch+sweep
      const halfSpan=width/(2*radius)
      const start=vertices.length/3
      for(const direction of [-1,1]){
        const phase=angle+direction*halfSpan
        const up=radius*Math.sin(phase),south=radius*Math.cos(phase)
        vertices.push(side*(plane-shell),up,south,side*(plane-thickness+shell),up,south)
      }
      if(row){
        quad(start-4,start-3,start+1,start)
        quad(start-2,start+2,start+3,start-1)
      }
    }
    const mouth=vertices.length/3
    vertices.push(...vertices.slice(-12))
    quad(mouth,mouth+1,mouth+3,mouth+2)
  }
  if(side>0)indices.reverse()
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  axle.add(new T.Mesh(geometry,steel))
  return {count,inner,outer,width,sections,curved,drilled}
}

export function wheelBrake({pivot,axle,side,face,rotor,barrel,thickness,front,vented,competition,carbonVents,pistonCount,drilled,dimpled=false,pairedSlots=0,castBridge=false,bellBolts=12,steel,silver,black,accent,dark,profile}){
  const plane=face-(rotor<0.14?0.089:0.085),hat=rotor*0.47
  if(carbonVents){
    pivot.userData.brakeFit.vents=carbonDisc(axle,side,plane,rotor,hat,thickness,steel,dark.clone(),profile)
  }else if(vented){
    const shell=thickness*0.285
    const outer=[[rotor-0.001,plane],[rotor,plane-0.001],[rotor,plane-shell]]
    const slots=pairedSlots||(competition?12:0)
    if(drilled||slots){
      machinedFace(axle,side,plane,shell,rotor,hat,steel,thickness,slots,dimpled)
      pivot.userData.brakeFit.machining={plane,shell,slotted:slots>0,dimpled,pairedSlots}
    }else outer.unshift([hat,plane])
    const through=drilled&&!slots&&!dimpled
    if(!through)outer.push([hat,plane-shell])
    profile(steel,outer)
    const inner=through?[]:[[hat,plane-thickness+shell]]
    inner.push([rotor,plane-thickness+shell])
    if(pairedSlots||through){
      if(pairedSlots)machinedFace(axle,side,plane,shell,rotor,hat,steel,thickness,slots,false,true)
      inner.push([rotor,plane-thickness+0.001],[rotor-0.001,plane-thickness])
    }else inner.push([rotor,plane-thickness],[hat,plane-thickness])
    profile(steel,inner)
    const vanes=ventilation(axle,steel,side,plane,rotor,thickness,shell,through,slots>0,dimpled)
    pivot.userData.brakeFit.vanes=vanes
    profile(dark,[[vanes.inner,plane-shell],[vanes.inner,plane-thickness+shell]])
  }else profile(steel,[[hat,plane],[rotor-0.001,plane],[rotor,plane-0.001],[rotor,plane-thickness],[hat,plane-thickness]])
  brakeBell(axle,side,plane,face,hat,steel,false,bellBolts)
  const back=plane-thickness,collar=Math.min(0.043,hat*0.76)
  profile(black,[[hat,plane-0.004],[hat,back],[hat-0.002,back-0.002],[collar,back-0.002],
    [collar-0.004,back-0.006],[collar-0.004,back-0.018],[0.023,back-0.018],[0.023,plane]],36)
  profile(silver,[[collar-0.004,back-0.009],[collar-0.003,back-0.01],[collar-0.003,back-0.014],[collar-0.004,back-0.015]],32)
  const direction=front?1:-1,scale=rotor/0.205
  const pistons=pistonCount??(front?6:4),floating=pistons===1
  const covers=floating?0:pistons/2
  const compact=covers<=1,longBody=covers>=4
  steel.userData.caliperShade.value.z=(compact?0.082:longBody?0.125:0.116)/0.205
  Object.assign(pivot.userData.brakeFit,{pistons,thickness,plane})
  const boltLevel=compact?0.069:longBody?0.11:0.102
  const span=covers===5?0.078:covers===4?0.073:covers===3?0.066:0.054
  const bossRadius=covers?Math.min(0.024,0.087/covers):0
  const layout=new T.Vector4(castBridge?0:covers,span,bossRadius,boltLevel)
  caliperFinish(accent,steel,rotor,side*(plane-thickness/2),thickness,layout)
  const outline=new T.Shape()
  if(compact){
    outline.moveTo(-0.082,-0.027);outline.lineTo(-0.081,0.004)
    outline.quadraticCurveTo(-0.071,0.024,-0.038,0.03)
    outline.lineTo(-0.022,0.018);outline.lineTo(0.022,0.018);outline.lineTo(0.038,0.03)
    outline.quadraticCurveTo(0.071,0.024,0.081,0.004)
    outline.lineTo(0.082,-0.027);outline.lineTo(0.063,-0.043)
    outline.lineTo(0.04,-0.042);outline.quadraticCurveTo(0,-0.026,-0.04,-0.042)
    outline.lineTo(-0.063,-0.043)
  }else{
    const shoulder=longBody?0.125:0.116
    outline.moveTo(-shoulder,-0.03)
    if(competition){
      for(const [level,reach] of [[-0.114,0],[-0.082,0.02],[-0.035,0.033],[-0.021,0.025],[0.021,0.025],[0.035,0.033],[0.082,0.02],[0.114,0],[shoulder,-0.03]])outline.lineTo(level,reach)
    }else{
      outline.quadraticCurveTo(-shoulder-0.011,-0.011,-shoulder+0.007,0.008)
      outline.bezierCurveTo(-0.059,0.044,0.056,0.044,shoulder-0.007,0.008)
      outline.quadraticCurveTo(shoulder+0.011,-0.011,shoulder,-0.03)
    }
    outline.lineTo(0.097,-0.058);outline.lineTo(0.073,-0.056)
    outline.quadraticCurveTo(0,-0.026,-0.073,-0.056);outline.lineTo(-0.097,-0.058)
  }
  outline.closePath()
  const housing=new T.ExtrudeGeometry(outline,{depth:0.024,bevelSize:0.004,bevelThickness:0.005,bevelSegments:3,curveSegments:8})
  housing.rotateY(Math.PI/2);housing.rotateX(Math.PI/2)
  const groups=new Map()
  function fixed(geometry,material,offset,level,reach){
    geometry.scale(side,side*direction*scale,direction*scale)
    geometry.translate(side*(plane+offset),level*scale,direction*(rotor+(reach-0.023)*scale))
    groupCasting(groups,geometry,material)
  }
  const padSweep=compact?0.653:longBody?1.065:0.99
  for(const offset of [0.0013,-thickness-0.0073]){
    fixed(arcSection(0.143,0.202,0,padSweep,0.006,0.0005),dark,offset,0,0)
  }
  for(const offset of [0.008,-thickness-0.011]){
    fixed(arcSection(0.141,0.207,0,padSweep+0.06,0.003,0.00045),black,offset,0,0)
  }
  if(!floating)fixed(housing.clone().scale(0.7,1,1).rotateZ(Math.PI),accent,-thickness-0.0145,0,0)
  if(competition){
    for(const end of [-1,1]){
      const level=end*0.101
      fixed(new T.CylinderGeometry(0.0062,0.0062,0.008,6),silver,0.019,level+end*0.014,-0.012)
      fixed(new T.CylinderGeometry(0.0033,0.0033,0.008,10),silver,0.019,level+end*0.021,-0.012)
      fixed(new T.CapsuleGeometry(0.0041,0.004,2,8),dark,0.019,level+end*0.026,-0.012)
    }
  }
  fixed(housing.scale(0.7,1,1),accent,0.0145,0,0)
  if(floating){
    fixed(new T.CylinderGeometry(0.034,0.034,0.028,28).rotateZ(Math.PI/2),accent,-thickness-0.025,0,-0.008)
    fixed(new T.CylinderGeometry(0.027,0.027,0.003,28).rotateZ(Math.PI/2),dark,-thickness-0.039,0,-0.008)
    fixed(arcSection(0.16,0.213,0,0.697,0.008,0.001),accent,-thickness-0.022,0,0)
    for(const end of [-1,1]){
      fixed(new T.CylinderGeometry(0.0095,0.0095,0.027,12).rotateZ(Math.PI/2),accent,-thickness-0.013,end*0.054,0.013)
      fixed(new T.CylinderGeometry(0.006,0.006,0.008,6).rotateZ(Math.PI/2),silver,-thickness-0.028,end*0.054,0.013)
    }
  }
  for(let index=0;index<covers;index++){
    const level=covers===1?0:span*(2*index/(covers-1)-1)
    const reach=-0.003-2.3*level**2
    const rings=[[0,0.0022],[0.51,0.0022],[0.58,0.003],[0.72,0.003],[0.77,0.0024],[0.8,0.001],[0.92,0.001],[1,-0.001],[1,-0.006]]
    const cover=new T.LatheGeometry(rings.reverse().map(([ratio,depth])=>new T.Vector2(ratio*bossRadius,depth)),24)
    cover.rotateZ(-Math.PI/2)
    fixed(cover.clone().rotateZ(Math.PI),accent,-thickness-0.03375,level,reach)
    const recess=new T.TorusGeometry(0.83*bossRadius,0.00058,5,24)
    recess.rotateY(Math.PI/2)
    fixed(recess.clone(),dark,-thickness-0.03455,level,reach)
    if(!castBridge){
      fixed(cover,accent,0.03375,level,reach)
      fixed(recess,dark,0.03455,level,reach)
    }
  }
  let letters,redLetters
  if(castBridge){
    const bridge=arcSection(0.154,0.194,0,compact?0.657:0.91,0.005,0.0035)
    fixed(bridge,accent,0.032,0,0)
    letters=castBridge.startsWith('porsche')?porscheLetters():castBridge==='bugatti'?bugattiLetters():castBridge==='lamborghini'?lamborghiniLetters():castBridge==='works'?curvedLetters(worksBadge(),0.00094):castLettering()
    fixed(letters,accent,0.04072,0,0)
    if(castBridge==='works'){
      redLetters=curvedLetters(worksBadge(true),0.00094)
      fixed(redLetters,accent,0.04072,0,0)
    }
  }else if(compact){
    const spring=[[-0.059,-0.022],[-0.056,-0.011],[-0.049,0.004],[-0.032,0.004],[0,-0.011],[0.032,0.004],[0.049,0.004],[0.056,-0.011],[0.059,-0.022]]
    const curve=new T.CatmullRomCurve3(spring.map(([level,reach])=>new T.Vector3(Math.abs(level)>0.058?-0.004:0,level,reach)))
    fixed(new T.TubeGeometry(curve,32,0.0017,6),silver,0.036,0,0)
  }else if(competition||longBody){
    const rib=new T.Shape()
    rib.moveTo(-0.095,-0.022);rib.quadraticCurveTo(0,0.018,0.095,-0.022)
    rib.lineTo(0.089,-0.029);rib.quadraticCurveTo(0,0.005,-0.089,-0.029);rib.closePath()
    const stiffener=new T.ExtrudeGeometry(rib,{depth:0.006,bevelSize:0.0015,bevelThickness:0.0015,bevelSegments:2})
    stiffener.rotateY(Math.PI/2);stiffener.rotateX(Math.PI/2)
    fixed(stiffener,accent,0.03,0,0)
  }
  for(const end of [-1,1]){
    fixed(recessedBolt(0.006,0.006),silver,0.031,end*boltLevel,-0.019)
    fixed(new T.CylinderGeometry(0.0028,0.0028,0.002,6).rotateZ(Math.PI/2),dark,0.0344,end*boltLevel,-0.019)
  }
  const bridges=compact?[-0.046,0.046]:competition?[-0.078,-0.031,0.031,0.078]:[-0.08,0,0.08]
  for(const level of bridges){
    const angle=Math.asin(level/0.218)
    const sweep=competition?0.072:compact?0.091:0.104
    const depth=competition?0.022:0.025
    fixed(caliperBridge(angle,sweep,thickness/2+depth),accent,-thickness/2,0,0)
  }
  const clearance=barrel-rotor-0.003
  for(const [material,parts] of groups){
    if(letters&&material===accent){
      material.vertexColors=true
      const light=castBridge!=='brembo'
      const pigment=light?material.color.clone():new T.Color(1,1,1)
      if(light)material.color.setHex(0xffffff)
      const ink=castBridge==='bugatti'?[194,201,212]:castBridge==='lamborghini'||castBridge==='porsche-black'?[3,4,5]:light?[247,247,239]:[250,8,6]
      for(const part of parts){
        const colors=new Uint8Array(part.attributes.position.count*3)
        const tone=part===letters?ink:part===redLetters?[222,4,6]:pigment.toArray().map(channel=>Math.round(channel*255))
        for(let offset=0;offset<colors.length;offset+=3)colors.set(tone,offset)
        part.setAttribute('color',new T.BufferAttribute(colors,3,true))
      }
    }
    const geometry=mergeGeometries(parts),position=geometry.attributes.position
    let changed=false
    for(let index=0;index<position.count;index++){
      const up=position.getY(index),south=position.getZ(index),radius=Math.hypot(up,south)
      if(radius<=rotor+clearance*0.55)continue
      const blend=clearance*0.45
      const excess=radius-rotor-clearance*0.55
      const projected=rotor+clearance*0.55+blend*Math.tanh(excess/blend)
      position.setY(index,up*projected/radius)
      position.setZ(index,south*projected/radius)
      changed=true
    }
    if(changed)geometry.computeVertexNormals()
    pivot.add(new T.Mesh(geometry,material))
  }
}
