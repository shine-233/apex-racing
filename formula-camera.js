import * as T from 'three'
import {formulaCameraMount} from './formula-onboard-view.js'

// Estimated dimensions in metres. Fit the foot to the existing cowl loft
// at each station. The T-shaped camera housing stays in its original pose.
export function cameraSaddle(body,{carbon,titanium},surface,low=false){
  const positions=[],indices=[]
  const segments=low?4:16
  function bottom(x,z){
    // The cowl is linear in z for a given angular coordinate. Around its
    // top x decreases monotonically between the following two angles.
    let a=.125,b=.375,point
    for(let i=0;i<18;i++){
      const angle=(a+b)*.5
      const start=surface(angle,0)[2],end=surface(angle,1)[2]
      point=surface(angle,(z-start)/(end-start))
      if(point[0]>x)a=angle
      else b=angle
    }
    return point[1]
  }
  function section(scale,height,seat){
    const offset=positions.length/3
    for(let i=0;i<segments;i++){
      const angle=Math.PI*2*i/segments
      const x=.036*scale*Math.cos(angle),z=.421+.039*scale*Math.sin(angle)
      const y=seat?bottom(x,z)+height:height
      positions.push(x,y,z)
      if(offset){
        const left=offset+i,right=offset+(i+1)%segments
        indices.push(left-segments,left,right,right,right-segments,left-segments)
      }
    }
  }
  section(1,low?-.008:-.0025,true)
  if(!low){
    section(1,.0025,true)
    section(.93,.004,true)
    section(.72,.0042,true)
    section(.62,.007,true)
  }
  section(.63,.945,false)
  section(.86,.955,false)
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setIndex(indices);geometry.computeVertexNormals()
  const mesh=new T.Mesh(geometry,carbon)
  mesh.name='broadcast-camera-saddle';body.add(mesh)
  if(low)return
  for(const side of [-1,1])for(const corner of [-1,1]){
    const x=side*.026,z=.421+.016*corner
    const screw=new T.Mesh(new T.CylinderGeometry(.0024,.003,.0035,8),titanium)
    screw.name='broadcast-camera-screw'
    screw.position.set(x,bottom(x,z)+.0037,z)
    screw.rotation.x=-.37
    body.add(screw)
  }
}

export function cameraLens(body,{black,glass,titanium},side){
  // Profile runs outward along the camera optical axis, toward -z. The
  // glass is convex with a recessed perimeter behind the protective lip.
  function mount(name,material,profile){
    const points=profile.map(([z,radius])=>new T.Vector2(radius,-z))
    const mesh=new T.Mesh(new T.LatheGeometry(points,24),material)
    mesh.name=name;mesh.rotation.x=-Math.PI/2
    mesh.position.set(side*formulaCameraMount.across,formulaCameraMount.height,0);body.add(mesh)
  }
  mount('broadcast-camera-barrel',black,[[.411,.0125],[.389,.0125],[.388,.013],
    [.385,.013],[.3835,.0115],[.3835,.0095],[.384,.009],[.39,.009]])
  mount('broadcast-camera-bezel',titanium,[[.3865,.0129],[.3865,.01325],
    [.3857,.01325],[.3857,.0129]])
  mount('broadcast-camera-lens',glass,[[.389,.0092],[.387,.008],
    [.3858,.006],[.385,.003],[formulaCameraMount.depth,0]])
}
