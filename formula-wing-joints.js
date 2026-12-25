import * as T from 'three'

// The two flap lugs sit at +/-13 mm from the centreline. Keep the pin
// and washers rigid in flap space. Dimensions are estimated in metres.
export function wingPin(body,eye,{titanium,carbon}){
  function coaxial(name,material,profile,count=20){
    const points=profile.map(([x,r])=>new T.Vector2(r,x))
    const mesh=new T.Mesh(new T.LatheGeometry(points,count),material)
    mesh.name=name;mesh.rotation.z=-Math.PI/2;mesh.position.copy(eye)
    body.add(mesh)
  }
  coaxial('drs-pin',titanium,[[-.021,0],[-.021,.0058],[-.020,.007],[-.018,.007],
    [-.018,.004],[.018,.004],[.018,.007],[.020,.007],[.021,.0058],[.021,0]],12)
  coaxial('drs-bearing',carbon,[[-.009,0],[-.009,.009],[-.007,.0115],
    [.007,.0115],[.009,.009],[.009,0]])
  for(const side of [-1,1]){
    const profile=[[.0156,.004],[.0156,.008],[.0175,.008],[.018,.0075],[.018,.004]]
    if(side<0)profile.reverse()
    coaxial('drs-washer',carbon,profile.map(([x,r])=>[x*side,r]))
  }
}

// Reuse the existing actuator draw call. Restore its unscaled length
// before the rig's 78 mm sleeve scale is applied. The metal rod slides
// through an open 8.3 mm bore and the ridges stay on the fixed end.
export function wingSleeve(socket,length){
  const section=[[-39,0],[-39,13],[-38,14],[17,14],[18,15.4],[23,15.4],
    [24,14],[27,14],[28,15.4],[33,15.4],[34,14],[36,14],[37,12],
    [37,10],[39,9.4],[39,8.3],[27,8.3],[27,0]]
  const points=section.map(([mm,radius])=>new T.Vector2(radius*.001,mm*length/78))
  const geometry=new T.LatheGeometry(points,24)
  socket.geometry.dispose()
  socket.geometry=geometry
  socket.name='drs-sleeve'
}

// Estimated return line routing, in metres. Both fitting axes are parallel
// to the hinge. Putting the first one on the actuator pivot lets the loop
// swivel as a rigid arc with no stretching, skinning or buffer updates.
export function wingReturnLine(body,movingParts,mount,{titanium,black}){
  const loop=new T.Group()
  loop.name='drs-return-line'
  loop.position.copy(mount)
  movingParts.add(loop)
  const run=.051
  const arc=new T.CubicBezierCurve3(new T.Vector3(.031,0,0),new T.Vector3(.06,0,0),
    new T.Vector3(.055,0,run),new T.Vector3(.02,0,run))
  const hose=new T.Mesh(new T.TubeGeometry(arc,24,.0026,8,false),black)
  hose.name='drs-hose'
  loop.add(hose)
  const ferruleShape=[[0,0],[0,.005],[.003,.005],[.003,.004],[.006,.004],
    [.006,.0046],[.007,.0046],[.007,.004],[.009,.004],[.009,.0046],
    [.010,.0046],[.010,.004],[.011,.0035],[.011,.0025],[.011,0]]
  function ferrule(parent,name,origin){
    const mesh=new T.Mesh(new T.LatheGeometry(ferruleShape.map(([a,r])=>new T.Vector2(r,a)),12),titanium)
    mesh.rotation.z=-Math.PI/2
    mesh.position.copy(origin);mesh.name=name
    parent.add(mesh)
  }
  ferrule(body,'drs-fixed-union',mount.clone().add(new T.Vector3(.026,0,0)))
  ferrule(loop,'drs-sleeve-union',new T.Vector3(.012,0,run))
  return axis=>{loop.rotation.x=-Math.atan2(axis.y,axis.z)}
}
