import * as T from 'three'

const TAU=2*Math.PI
const wrap=value=>(value+1)%1

// Arc runs from the right side towards the top. Positive Z is aft.
// Positions and depths follow the procedural cowl, in metres.
const profiles={
  1:{station:.768,sweep:.037,curve:.007,gap:.0036,locks:[.057,.164]},
  2:{station:.812,sweep:.048,curve:.014,gap:.0042,locks:[.034,.096,.173]},
  4:{station:.713,sweep:.026,curve:.004,gap:.0032,locks:[.043,.153]}
}

function builder(body,material,name){
  const vertices=[],indices=[],normals=[]
  function surface(columns,rows,sample,sampleNormal,flip=false){
    const start=vertices.length/3
    for(let row=0;row<=rows;row++)for(let column=0;column<columns;column++){
      const arc=column/columns,travel=row/rows
      vertices.push(...sample(arc,travel).toArray())
      if(sampleNormal)normals.push(...sampleNormal(arc,travel).toArray())
      if(row===rows)continue
      const a=start+row*columns+column,b=start+row*columns+(column+1)%columns
      if(flip)indices.push(a,a+columns,b,b,a+columns,b+columns)
      else indices.push(a,b,a+columns,b,b+columns,a+columns)
    }
  }
  function finish(){
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    geometry.setIndex(indices)
    if(normals.length)geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
    else geometry.computeVertexNormals()
    const mesh=new T.Mesh(geometry,material)
    mesh.name=name
    body.add(mesh)
    return mesh
  }
  return {surface,finish}
}

function cowlFrame(profile,arc,travel){
  const delta=.00025
  const sample=(a,t)=>new T.Vector3(...profile(wrap(a),t))
  const before=Math.max(0,travel-delta),after=Math.min(1,travel+delta)
  const fore=sample(arc,after).sub(sample(arc,before))
  const speed=fore.length()/(after-before)
  fore.normalize()
  const cross=sample(arc+delta,travel).sub(sample(arc-delta,travel))
  const normal=cross.cross(fore).normalize()
  // Keep the frame consistently oriented on both sides of the cowl.
  return {point:sample(arc,travel),fore,across:new T.Vector3().crossVectors(normal,fore),normal,speed}
}

function ring(target,frame,outline){
  target.surface(18,outline.length-1,(around,travel)=>{
    const index=Math.round(travel*(outline.length-1))
    const [radius,height,socket]=outline[index]
    const angle=TAU*around
    const phase=angle%(Math.PI/3)-Math.PI/6
    const r=socket?radius*Math.cos(Math.PI/6)/Math.cos(phase):radius
    return frame.point.clone().addScaledVector(frame.normal,height)
      .addScaledVector(frame.fore,r*Math.cos(angle)).addScaledVector(frame.across,r*Math.sin(angle))
  })
}

export function formulaEngineCover(body,carId,profile,materials,columns,rows){
  const style=profiles[carId]
  const {shell,black,carbon,titanium}=materials
  // Each shell, lip and flange ring samples the same azimuths. The
  // off-grid fasteners also need the true local speed at their own arcs.
  const edges=new Map()
  const edge=arc=>{
    const existing=edges.get(arc)
    if(existing)return existing
    const angle=arc*TAU
    const station=style.station+style.sweep*Math.sin(angle)+style.curve*Math.cos(2*angle)
    const {speed}=cowlFrame(profile,arc,station)
    const mm=1/Math.max(.1,speed)
    const result={front:station-style.gap*.5*mm,rear:station+style.gap*.5*mm,mm}
    edges.set(arc,result)
    return result
  }
  const point=(arc,travel,offset=0)=>{
    if(!offset)return new T.Vector3(...profile(arc,travel))
    const frame=cowlFrame(profile,arc,travel)
    return frame.point.addScaledVector(frame.normal,offset)
  }
  // Keep the original row spacing through the airbox and its junction.
  // Reparameterize only the section aft of that region to meet the open seam.
  const cutRows=Math.round(rows*.62),cut=cutRows/rows
  const shellMesh=builder(body,shell,'engine-cowl')
  const addPanel=(count,range)=>shellMesh.surface(columns,count,
    (arc,t)=>point(arc,range(arc,t)),(arc,t)=>cowlFrame(profile,arc,range(arc,t)).normal)
  addPanel(cutRows,(_,t)=>cut*t)
  addPanel(Math.round(rows*.18),(arc,t)=>T.MathUtils.lerp(cut,edge(arc).front,t))
  addPanel(Math.round(rows*.28),(arc,t)=>T.MathUtils.lerp(edge(arc).rear,1,t))
  shellMesh.finish()

  const lips=builder(body,carbon,'formula-cowl-lips')
  const flange=builder(body,black,'formula-cowl-flange')
  for(const [key,side] of [['front',1],['rear',-1]]){
    lips.surface(columns,2,(arc,t)=>{
      const gap=edge(arc)
      return point(arc,gap[key]+side*.00055*gap.mm*t,-.0037*t)
    },null,side<0)
  }
  flange.surface(columns,1,(arc,t)=>{
    const gap=edge(arc)
    return point(arc,T.MathUtils.lerp(gap.front-.0008*gap.mm,gap.rear+.0008*gap.mm,t),-.0037)
  })

  const hardware=builder(body,titanium,'formula-cowl-locks')
  for(const fraction of style.locks)for(const arc of [fraction,.5-fraction]){
    const gap=edge(arc)
    const frame=cowlFrame(profile,arc,gap.rear+.021*gap.mm)
    // Seat is inset in the cover. The shallow dark socket floor remains
    // above the uncut skin under each stud so it cannot pick up paint colour.
    ring(flange,frame,[[.0076,-.0012],[.0073,.00065],[.0058,.00086],[.0053,-.0003]])
    ring(hardware,frame,[[.0056,.00045],[.00565,.00102],[.0051,.00175],[.00255,.00175,true],
      [.0021,.00127,true]])
    ring(flange,frame,[[.0021,.00127,true],[.0019,.00082,true],[.00002,.00082]])
  }
  lips.finish();flange.finish();hardware.finish()
}
