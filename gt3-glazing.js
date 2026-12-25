import {Vector3} from 'three'
import {smokedPane} from './coachkit.js'
import {ease,mix} from './gt3-profile.js'

// Both sheets are modelled from the centre outwards. Preserve the opposite
// winding of the two grids, but use the same tangent at the centre join.
export function finishScreen(mesh,side,rear){
  smokedPane(mesh,false)
  mesh.name=rear?'gt3-rear-screen':'gt3-windscreen'
  const {attributes:{position,normal},userData:{gridColumns}}=mesh.geometry
  for(let i=0;i<gridColumns;i++){
    const a=Math.max(0,i-1),b=Math.min(gridColumns-1,i+1)
    const dy=position.getY(b)-position.getY(a),dz=position.getZ(b)-position.getZ(a)
    const scale=side/Math.hypot(dy,dz)
    normal.setXYZ(i,0,dz*scale,-dy*scale)
  }
}

export const sideRows=44

// Walk from the B-post along the roof, down the A/C-post, then back along
// the belt. The bright moulding ends at the B-post. Only the seal continues.
function surround({patch,mesh,side,quarter,black,trim,voidMat}){
  const {attributes:{position,normal},userData:{gridColumns:stride}}=mesh.geometry
  const cols=stride-1,rows=position.count/stride-1
  const perimeter=2*(cols+rows),moulding=perimeter-rows
  const rim=[]
  const add=(u,v)=>{
    const vertex=v*stride+(quarter?u:cols-u)
    rim.push({point:new Vector3().fromBufferAttribute(position,vertex),
      outward:new Vector3().fromBufferAttribute(normal,vertex).multiplyScalar(side)})
  }
  for(let i=0;i<cols;i++)add(i,0)
  for(let i=0;i<rows;i++)add(cols,i)
  for(let i=cols;i>0;i--)add(i,rows)
  for(let i=rows;i>0;i--)add(0,i)

  // A fixed physical chord damps mitres at the two tight corners even
  // where the quarter-pane samples are only a couple of millimetres apart.
  function tangent(index,step){
    const start=rim[index].point
    let left=quarter?.033:.022
    for(let i=0;i<perimeter;i++){
      const a=rim[index].point
      index=(index+step+perimeter)%perimeter
      const b=rim[index].point,length=a.distanceTo(b)
      if(length>=left)return a.clone().lerp(b,left/length).sub(start).normalize().multiplyScalar(step)
      left-=length
    }
    throw new RangeError('992 window perimeter is shorter than the trim chord')
  }
  for(const [index,frame] of rim.entries()){
    const before=tangent(index,-1),after=tangent(index,1)
    // Limit the inside lip where the A-post folds into the lower rail.
    const reach=Math.sqrt(2/Math.max(quarter?.6:1.5,1+before.dot(after)))
    frame.inward=new Vector3().crossVectors(frame.outward,before.add(after)).normalize()
      .multiplyScalar((quarter?side:-side)*reach)
  }
  const scratch=new Vector3()
  function band(name,material,profile,length=perimeter){
    const segments=profile.length-1
    const strip=patch(material,length,segments,(u,v)=>{
      const {point,inward,outward}=rim[Math.round(u*length)%perimeter]
      const [across,rise]=profile[Math.round(v*segments)]
      return scratch.copy(point).addScaledVector(inward,across).addScaledVector(outward,rise).toArray()
    })
    strip.name=name
    if(length!==perimeter)return
    // Match shading at the duplicate closing column of the sweep.
    const normals=strip.geometry.attributes.normal,other=new Vector3()
    for(let j=0;j<=segments;j++){
      const a=j*(length+1),b=a+length
      scratch.fromBufferAttribute(normals,a).add(other.fromBufferAttribute(normals,b)).normalize()
      normals.setXYZ(a,scratch.x,scratch.y,scratch.z)
      normals.copyAt(b,normals,a)
    }
  }
  // Cross sections in metres, measured in the pane's tangent plane and
  // along its normal. The return starts on the exact glass perimeter.
  band('gt3-window-return',voidMat,[[0,0],[0,-.015],[.002,-.018],[.005,-.0185]])
  band('gt3-window-seal',black,[[-.008,-.0025],[-.0075,.001],[-.005,.0026],
    [.002,.003],[.005,.0022],[.0065,.0004],[.0065,-.0015]])
  band('gt3-window-moulding',trim,[[-.005,.0026],[-.004,.0037],[.0007,.004],[.002,.003]],moulding)
}

export function sidePane({patch,sash,limits,side,quarter,glass,black,trim,voidMat}){
  const cols=quarter?28:54
  // The A/C-post arcs have a square-root tangent at the header. Ease the
  // transverse coordinate there, retaining even spacing against the B-post.
  const sample=(u,v)=>{
    const t=mix(v,ease(v),ease(quarter?u:1-u))
    const [start,end]=limits(t)
    return [mix(start,end,u),t]
  }
  const mesh=patch(glass,cols,sideRows,(u,v)=>sash(...sample(u,v)))
  smokedPane(mesh,false,true)
  mesh.name=quarter?'gt3-quarter-glass':'gt3-door-glass'

  // The first and last rows fan out where the roof meets the narrow glass
  // tip. Evaluate the local surface slopes independently of triangle aspect.
  const {normal}=mesh.geometry.attributes
  const along=new Vector3(),down=new Vector3(),other=new Vector3()
  const delta=.0005
  for(let j=0;j<=sideRows;j++)for(let i=0;i<=cols;i++){
    const [depth,t]=sample(i/cols,j/sideRows)
    along.fromArray(sash(depth+delta,t)).sub(other.fromArray(sash(depth-delta,t)))
    down.fromArray(sash(depth,t+delta)).sub(other.fromArray(sash(depth,t-delta)))
    along.cross(down).normalize()
    normal.setXYZ(j*(cols+1)+i,along.x,along.y,along.z)
  }
  surround({patch,mesh,side,quarter,black,trim,voidMat})
}
