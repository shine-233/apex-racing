import * as T from 'three'
import {buildCircuitNormals} from './circuit-normals.js'
import {spaHillsideGuests} from './spa-descent.js'

const ironBlack=0x1e272a,charcoal=0x343e42,zinc=0x9aa3a2,steel=0x627073,concrete=0x9b9a90,linen=0xf1eee4
const ends=[-1,1]

// Cross sections run up the outside of the climb, from the service lane
// behind the catch fence to the edge of the existing woodland clearing.
// Both ends and both toes of the terrace disappear into the surveyed bank.
function climbSection(p,station,ground){
  const taper=T.MathUtils.smoothstep(station,43,67)*(1-T.MathUtils.smoothstep(station,176,204))
  const climb=T.MathUtils.smoothstep(station,46,116)
  const front=p.width+5.52+3.64,depth=4.43+8.29*climb
  const step=(fraction,rise)=>{
    const across=front+fraction*depth,x=p.x-p.rx*across,z=p.z-p.rz*across
    const floor=ground(x,z)
    const y=rise===null?floor-.68:T.MathUtils.lerp(floor-.45,Math.max(floor+.16,p.y+rise*(.48+.52*climb)),taper)
    return new T.Vector3(x,y,z)
  }
  // A narrow stone revetment below each of the two walking paths gives
  // the bank its contours in the long view from the old pit straight.
  const edge=[step(0,null),step(.073,.57),step(.083,1.21),step(.189,1.21),step(.409,2.51),
    step(.419,3.06),step(.526,3.06),step(.734,4.34),step(.799,4.34),step(1,null)]
  return {edge,station,p,front,depth}
}

function surfaceBatch(){
  const vertices=[],colours=[],indices=[],uv=[],color=new T.Color()
  function quad(a,b,c,d,tint,u=0,v=0,width=1,length=1){
    const i=vertices.length/3
    color.setHex(tint)
    for(const p of [a,b,c,d]){
      vertices.push(p.x,p.y,p.z)
      colours.push(Math.round(color.r*65535),Math.round(color.g*65535),Math.round(color.b*65535))
    }
    uv.push(u,v,u,v+length,u+width,v+length,u+width,v)
    indices.push(i,i+1,i+2,i,i+2,i+3)
  }
  function place(scene,name,map){
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    geometry.setAttribute('color',new T.Uint16BufferAttribute(colours,3,true))
    if(map)geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geometry.setIndex(indices)
    buildCircuitNormals(geometry)
    const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,map:map??null})
    const mesh=new T.Mesh(geometry,material)
    mesh.name=name;mesh.receiveShadow=true
    scene.add(mesh)
    return mesh
  }
  return {quad,place}
}

function terrace(scene,sections,cloth,detail,{frame,box,beam}){
  const turf=surfaceBatch(),map=scene.getObjectByName('spa-bank--1')?.material.map
  frame.identity()
  const at=(p,h)=>[p.x,p.y+h,-p.z]
  let firstRail=true
  for(let i=1;i<sections.length;i++){
    const row=sections[i],last=sections[i-1],a=last.edge,b=row.edge
    for(let col=0;col<a.length-1;col++){
      const span=a[col].distanceTo(a[col+1]),run=b[col].distanceTo(a[col])
      const corners=[a[col],b[col],b[col+1],a[col+1]]
      if(col===1||col===4)cloth.quad(...corners,i%3?0x827f72:0x938f80)
      else if(col===2||col===5)cloth.quad(...corners,col===2?0xaaa596:0xbdb7a6)
      else{
        const tint=map?(col===8?0x999f8e:col===3?0xcdd0b9:0xdde2cf):(col===8?0x46542f:0x718049)
        turf.quad(...corners,tint,col*.58,last.station/8,span/8,run/8)
      }
    }
    if(last.station<63||row.station>180)continue
    for(const k of [2,5]){
      if(firstRail)box(...at(a[k],.476),.088,1.062,.088,steel)
      const x=b[k].x,y=b[k].y,z=-b[k].z
      box(x,y+.476,z,.088,1.062,.088,steel)
      beam(at(a[k],.973),at(b[k],.973),.077,zinc)
      if(detail)beam(at(a[k],.47),at(b[k],.47),.057,steel)
    }
    firstRail=false
  }
  return turf.place(scene,'spa-raidillon-spectator-bank',map)
}

// Pagoda marquees have a hanging valance and a concave roof. The high
// points are deliberately staggered to break up the ridge line in profile.
function canopy(canvas,frame,height,width,depth,peak,accent){
  const corner=(x,z,f,y)=>new T.Vector3(x*width*f,y,z*depth*f).applyMatrix4(frame)
  const corners=[[-1,-1],[-1,1],[1,1],[1,-1]]
  const ring=(fraction,y)=>corners.map(([x,z])=>corner(x,z,fraction,y))
  let previous=ring(1,height-.31)
  for(const [fraction,rise,paint] of [[1,0,accent],[.53,.265,linen],[.18,.685,0xe6e5e1],[.025,1,linen]]){
    const next=ring(fraction,height+rise*peak)
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      canvas.quad(previous[i],previous[j],next[j],next[i],paint)
    }
    previous=next
  }
  canvas.quad(...previous,linen)
}

function pad(section,margin,rise,width,depth,ground,{frame,box}){
  const {p}=section,origin=new T.Vector3(p.x-p.rx*margin,p.y+rise,p.z-p.rz*margin)
  frame.makeRotationY(-p.yaw).setPosition(origin)
  // Platforms remain level even on the 17 percent climb. Sink each outer
  // corner below its own piece of terrain before laying the horizontal cap.
  let base=-.46
  const corner=new T.Vector3()
  for(const x of ends)for(const z of ends){
    corner.set(x*width/2,0,z*depth/2).applyMatrix4(frame)
    base=Math.min(base,ground(corner.x,corner.z)-origin.y-.39)
  }
  box(0,base*.5,0,width,-base,depth,0x717573)
  box(0,-.126,0,width+.24,.252,depth+.18,concrete)
  box(width/2+.11,-.236,0,.086,.176,depth+.19,charcoal)
}

function hospitality(section,variant,ground,canvas,guests,tools){
  const {frame,box,beam}=tools,width=4.94,depth=6.97,front=width/2
  const accent=variant%3===1?0x9a3532:0x35484d
  pad(section,section.front+section.depth*.767,5.97,width,depth,ground,tools)
  canopy(canvas,frame,3.29,2.66,3.74,variant%2===1?2.26:1.94,accent)
  box(-2.35,1.43,0,.146,2.862,6.92,0xd9d6c6)
  box(-2.263,1.63,0,.073,1.82,6.22,0x576b71)
  for(const side of ends){
    const z=side*3.384
    for(const x of ends){
      box(x*2.347,1.591,z,.099,3.182,.098,zinc)
      beam([x*2.347,2.34,z],[x*1.684,3.08,z],.081,zinc)
    }
    box(0,3.064,z,4.793,.129,.163,steel)
    box(0,1.096,z,width,.079,.078,zinc)
    box(0,.43,z,width,.85,.066,0xc2c3b8)
    box(side*2.359,3.063,0,.14,.148,6.83,steel)
  }
  box(front,.346,0,.083,.69,6.94,accent)
  for(const y of [.716,1.102])box(front,y,0,.093,.068,6.934,zinc)
  for(let i=-2;i<=2;i++)box(front,.543,i*1.691,.069,1.126,.069,zinc)
  // Front-facing row meshes sit on the cap, inboard of its balustrade.
  const placement=new T.Matrix4().makeRotationY(Math.PI/2)
  placement.setPosition(1.816,0,0).premultiply(frame)
  for(const shift of [-1.57,1.57])guests.push(placement.clone().multiply(new T.Matrix4().makeTranslation(shift,0,0)))
}

function broadcastLift(section,ground,tools){
  const {box,beam}=tools,ochre=0xe8a42e
  pad(section,section.front+section.depth*.914,4.92,4.79,7.68,ground,tools)
  box(0,.751,0,2.18,1.074,4.72,charcoal)
  box(0,1.66,.19,2.397,.978,2.79,ochre)
  box(0,1.684,1.34,2.28,.638,.554,ironBlack)
  for(const side of ends)for(const end of ends){
    const x=1.872*side,z=2.887*end
    beam([.65*side,.85,end*1.79],[x,.46,z],.236,ochre)
    box(x,.309,z,.18,.594,.18,steel)
    box(x,.065,z,.627,.13,.651,charcoal)
    box(side*1.054,.578,1.723*end,.467,1.144,.957,ironBlack)
  }
  // A knuckle boom and a telescoping jib carry a remotely operated camera.
  const elbow=[-1.846,8.29,2.963],joint=[2.031,13.171,-.993],tip=[4.68,16.53,-3.724]
  beam([0,1.896,-.89],elbow,.677,ochre)
  beam([0,1.827,1.273],[-1.04,5.52,1.32],.322,steel)
  beam(elbow,joint,.569,ochre)
  beam(joint,tip,.387,zinc)
  for(const p of [elbow,joint,tip])box(...p,.822,.774,.857,charcoal)
  box(4.68,16.816,-3.724,2.15,.238,2.04,ochre)
  box(4.68,17.243,-3.724,2.11,.67,1.991,charcoal)
  for(const side of ends){
    box(4.68,17.923,-3.724+side*.953,2.047,.069,.074,zinc)
    box(4.68+side*.986,17.923,-3.724,.078,.069,1.993,zinc)
    for(const end of ends)box(4.68+side*.986,17.59,-3.724+end*.953,.071,.745,.069,steel)
  }
  box(4.68,17.854,-3.724,.146,1.308,.157,zinc)
  box(4.68,18.661,-3.724,.676,.511,1.145,linen,0,.31,-.19)
  box(4.903,18.523,-4.408,.437,.379,.515,ironBlack,0,.31,-.19)
  box(4.987,18.472,-4.658,.36,.319,.042,0x41515c,0,.31,-.19)
}

function paths(sections,guests){
  for(let i=1;i<sections.length;i++){
    const {edge:b,station}=sections[i],a=sections[i-1].edge
    if(station<68||station>178||i%11===3)continue
    for(const k of [2,5]){
      if(k===5&&(station<86||i%7===0))continue
      if(k===2&&i%5===0)continue
      const before=a[k].clone().lerp(a[k+1],.63),after=b[k].clone().lerp(b[k+1],.63)
      const tangent=after.clone().sub(before),span=Math.hypot(tangent.x,tangent.z)
      const normal=new T.Vector3(-tangent.z/span,0,tangent.x/span)
      const frame=new T.Matrix4().makeBasis(tangent.multiplyScalar(1/2.94),new T.Vector3(0,1,0),normal)
      frame.setPosition(before.lerp(after,.5+.026*Math.sin(i*2.47+k)))
      guests.push(frame)
    }
  }
}

export function fitSpaHillside(scene,path,settings,tools){
  const previous=scene.userData.fitRaidillonFlags
  const {track,get,step}=path,center=track.landmarks[1].distance,detail=settings.quality>.8
  const first=Math.floor((center+43)/step),last=Math.ceil((center+204)/step)
  const forest=scene.userData.woodlandClearance
  for(let i=first;i<=last;i+=3){
    const row=get(i),distance=i*step-center
    forest?.reserve?.(row,-1,6,14+8*T.MathUtils.smoothstep(distance,46,116))
  }
  scene.userData.fitRaidillonFlags=ground=>{
    previous?.(ground)
    delete scene.userData.fitRaidillonFlags
    const sections=[],canvas=surfaceBatch(),guests=[],covered=[]
    for(let i=first;i<=last;i++)sections.push(climbSection(get(i),i*step-center,ground))
    const bank=terrace(scene,sections,canvas,detail,tools)
    const site=meters=>sections[Math.round((center+meters)/step)-first]
    broadcastLift(site(76),ground,tools)
    for(const [i,distance] of [105,114,123,138,147,156,165].entries()){
      hospitality(site(distance),i,ground,canvas,covered,tools)
    }
    paths(sections,guests)
    const structure=tools.flush()
    structure.name='spa-raidillon-hillside'
    const marquees=canvas.place(scene,'spa-raidillon-marquees')
    marquees.castShadow=detail
    const visitors=spaHillsideGuests(scene,guests,covered,settings)
    const origin=site(123).p,update=scene.userData.update
    const reach=scene.fog?.density>.003?565:788
    scene.userData.update=sim=>{
      update?.(sim)
      const distance=(sim.x-origin.x)**2+(sim.z-origin.z)**2
      bank.visible=marquees.visible=structure.visible=distance<reach*reach
      for(const group of visitors)group.visible=distance<368**2
    }
  }
}
