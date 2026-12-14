import * as T from 'three'
import {mergeGeometries,mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js'
import {bellFinish,caliperFinish,ventFinish} from './wheelSurface.js'

const tau=2*Math.PI

export function brakeBell(axle,side,plane,face,hat,disc,formula=false){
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
  for(let index=0;index<12;index++){
    const angle=tau*index/12,level=boltCircle*Math.cos(angle),depth=boltCircle*Math.sin(angle)
    turn(0x807970,[[0.0052,base],[0.0052,base+0.001],[0.0047,base+0.0014],[0.0032,base+0.0014]],12,level,depth)
    turn(0xbcb4a2,[[0.0039,base+0.001],[0.0039,base+0.003],[0.0035,base+0.0035],[0.0018,base+0.0035]],6,level,depth)
    turn(0x19191a,[[0.0018,base+0.0035],[0.0015,base+0.0025],[0,base+0.0025]],6,level,depth)
  }
  const metal=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:0.36,metalness:0.73})
  metal.name='wheel-bell'
  bellFinish(metal,disc,hat,boltCircle,side,plane,base)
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

function machinedFace(axle,side,plane,shell,rotor,hat,steel,thickness,slots,dimpled,inside=false){
  const circle=(radius,count,up=0,south=0)=>Array.from({length:count},(_,index)=>{
    const angle=index*tau/count
    return new T.Vector2(up+Math.sin(angle)*radius,south+Math.cos(angle)*radius)
  })
  const perimeter=circle(rotor-0.001,96),openings=[circle(hat,96)]
  const bevels={positions:[],indices:[]},walls={positions:[],indices:[]}
  function join(points,outer,inner,front,back){
    const add=(ring,index,depth)=>points.positions.push(side*(inside?plane-thickness+depth:plane-depth),ring[index].x,ring[index].y)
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
      const angle=(slot+(inside?0.5:0))*tau/slots,tilt=angle+0.37*side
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
  }else for(let set=0;set<28;set++)for(let hole=0;hole<4;hole++){
    const angle=(set+hole*0.18*side)*tau/28,distance=rotor-0.011-hole*rotor*0.115
    const up=Math.sin(angle)*distance,south=Math.cos(angle)*distance
    const edge=circle(0.0042,8,up,south),bore=circle(0.0035,8,up,south)
    openings.push(edge)
    join(bevels,edge,bore,0,0.0007)
    if(dimpled){
      const floor=circle(0.0012,8,up,south)
      join(walls,bore,floor,0.0007,0.0028)
      closeFloor(floor,0.0028)
    }else join(walls,bore,bore,0.0007,shell)
  }
  const points=[...perimeter,...openings.flat()]
  const start=bevels.positions.length/3
  for(const point of points)bevels.positions.push(side*(inside?plane-thickness:plane),point.x,point.y)
  for(const triangle of T.ShapeUtils.triangulateShape(perimeter,openings))for(const index of triangle)bevels.indices.push(start+index)
  const through=!slots&&!dimpled
  steel.userData.cavity={value:new T.Vector4(side,plane,through?shell:dimpled?0.0028:0.0016,through?thickness:inside?-thickness:0)}
  for(const {positions,indices} of [bevels,walls]){
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    geometry.setIndex(indices)
    geometry.computeVertexNormals();axle.add(new T.Mesh(geometry,steel))
  }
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
  const count=drilled?56:slotted?48:dimpled?50:rotor>=0.16?44:36
  const pitch=tau/count,outer=rotor-0.00075,inner=rotor*0.54
  const width=Math.min(0.0044,inner*pitch*0.33)
  const sections=drilled?3:curved?2:1
  const vertices=[],indices=[]
  function quad(first,second,third,fourth){
    indices.push(first,second,third,third,fourth,first)
  }
  for(let blade=0;blade<count;blade++){
    for(let row=0;row<=sections;row++){
      const blend=row/sections,radius=inner+(outer-inner)*blend
      const sweep=drilled?0.36*pitch*(rotor-0.011-radius)/(rotor*0.115):curved?0.21*(1-blend**1.6):0
      const angle=(blade+0.5)*pitch+side*sweep
      const start=vertices.length/3
      for(const direction of [-1,1]){
        const phase=angle+direction*width/(2*radius)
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
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  axle.add(new T.Mesh(geometry,steel))
  return {count,inner,outer,width,sections,curved,drilled}
}

export function wheelBrake({pivot,axle,side,face,rotor,barrel,thickness,front,vented,competition,carbonVents,pistonCount,drilled,dimpled=false,pairedSlots=0,steel,silver,black,accent,dark,profile}){
  const plane=face-(rotor<0.14?0.089:0.085),hat=rotor*0.47
  if(carbonVents){
    pivot.userData.brakeFit.vents=carbonDisc(axle,side,plane,rotor,hat,thickness,steel,dark,profile)
  }else if(vented){
    const shell=thickness*0.285
    const outer=[[rotor-0.001,plane],[rotor,plane-0.001],[rotor,plane-shell]]
    const slots=pairedSlots||(competition?12:0)
    if(drilled||slots){
      machinedFace(axle,side,plane,shell,rotor,hat,steel,thickness,slots,dimpled)
      pivot.userData.brakeFit.machining={plane,shell,slotted:slots>0,dimpled,pairedSlots}
    }else outer.unshift([hat,plane])
    const innerRadius=drilled&&!competition&&!dimpled?rotor-0.005:hat
    profile(steel,[...outer,[innerRadius,plane-shell]])
    if(innerRadius>hat)profile(steel,[[hat,plane-thickness+shell],[innerRadius,plane-thickness+shell]])
    const inner=[[innerRadius,plane-thickness+shell],[rotor,plane-thickness+shell]]
    if(pairedSlots){
      machinedFace(axle,side,plane,shell,rotor,hat,steel,thickness,slots,false,true)
      inner.push([rotor,plane-thickness+0.001],[rotor-0.001,plane-thickness])
    }else inner.push([rotor,plane-thickness],[hat,plane-thickness])
    profile(steel,inner)
    const vanes=ventilation(axle,steel,side,plane,rotor,thickness,shell,innerRadius>hat,slots>0,dimpled)
    pivot.userData.brakeFit.vanes=vanes
    profile(dark,[[vanes.inner,plane-shell],[vanes.inner,plane-thickness+shell]])
  }else profile(steel,[[hat,plane],[rotor-0.001,plane],[rotor,plane-0.001],[rotor,plane-thickness],[hat,plane-thickness]])
  brakeBell(axle,side,plane,face,hat,steel)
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
  const layout=new T.Vector4(covers,span,bossRadius,boltLevel)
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
    const cover=new T.LatheGeometry(rings.map(([ratio,depth])=>new T.Vector2(ratio*bossRadius,depth)),24)
    cover.rotateZ(-Math.PI/2)
    fixed(cover.clone().rotateZ(Math.PI),accent,-thickness-0.03375,level,reach)
    fixed(cover,accent,0.03375,level,reach)
    const recess=new T.TorusGeometry(0.83*bossRadius,0.00058,5,24)
    recess.rotateY(Math.PI/2)
    fixed(recess.clone(),dark,-thickness-0.03455,level,reach)
    fixed(recess,dark,0.03455,level,reach)
  }
  if(compact){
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
