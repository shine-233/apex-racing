import {Matrix4,Vector4} from 'three'
import {probeEnvelope,wheelMounted} from './reflection-hulls.js'

const inverse=new Matrix4(),wing=new Vector4()
const radial=Array.from({length:8},(_,i)=>{
  // Opposite planes form a 16-sided tyre. Keep the axes first for early exits.
  const angle=[0,4,1,2,3,5,6,7][i]*Math.PI/8
  return [Math.cos(angle),Math.sin(angle)]
})

// A pair of parallel support planes in local space becomes an interval
// on a player-space ray. Transform the planes only once per dispatch. The
// normal need not be unit length and the offset includes suspension travel.
function slab(out,m,x,y,z,lo,hi){
  const shift=x*m[12]+y*m[13]+z*m[14]
  out.push(x*m[0]+y*m[1]+z*m[2],x*m[4]+y*m[5]+z*m[6],x*m[8]+y*m[9]+z*m[10],lo-shift,hi-shift)
}

// Reuse the finish projections measured for wet reflections. A shadow ray
// only needs visibility, so no player vertices, paint or normals cross the
// worker boundary. The three axes, six diagonals and four roof planes use
// the same basis as projectedBounds in reflection-hulls.js.
export function playerShadow(rig,car){
  const {root,body}=rig
  if(!root.visible||!body?.visible||body.parent!==root)return null
  const hull=probeEnvelope(rig,wing)
  if(!hull)return null
  const {low,high,sumLow,sumHigh,diffLow,diffHigh,tray,wheels}=hull
  const m=inverse.copy(body.matrix).invert().elements,parts=[],shell=[]
  let mask=0
  // A single convex hull across a Formula car's full front wing would also
  // close both gaps around the nose. End the hull at the axle centres and
  // keep the exposed wheels as independent occluders.
  let nose=low.z,tail=high.z
  if(car?.type==='F'&&car.base>0){
    nose=Math.max(nose,-car.base*.5);tail=Math.min(tail,car.base*.5)
  }
  if(nose<tail&&hull.meshes.every(mesh=>mesh.parent===body&&mesh.visible&&mesh.material.visible)){
    slab(shell,m,1,0,0,low.x,high.x)
    slab(shell,m,0,1,0,low.y,high.y)
    slab(shell,m,0,0,1,nose,tail)
    slab(shell,m,0,1,1,sumLow.x,sumHigh.x)
    slab(shell,m,1,0,1,sumLow.y,sumHigh.y)
    slab(shell,m,1,1,0,sumLow.z,sumHigh.z)
    slab(shell,m,0,1,-1,diffLow.x,diffHigh.x)
    slab(shell,m,-1,0,1,diffLow.y,diffHigh.y)
    slab(shell,m,1,-1,0,diffLow.z,diffHigh.z)
    slab(shell,m,0,1,-.26,-Infinity,diffHigh.w)
    slab(shell,m,0,1,.17,-Infinity,sumHigh.w)
    slab(shell,m,-.3,1,0,-Infinity,diffLow.w)
    slab(shell,m,.3,1,0,-Infinity,sumLow.w)
    parts.push(new Float32Array(shell));mask|=1
  }
  // Only use a measured tray, never the fallback rectangle that is fitted
  // to the paint bounds when the model has no explicit floor geometry.
  if(tray?.vertices){
    const {x,y,z,w}=tray.floor,floor=[]
    slab(floor,m,1,0,0,-x,x)
    slab(floor,m,0,1,0,w,w+tray.thickness)
    slab(floor,m,0,0,1,z-y,z+y)
    parts.push(new Float32Array(floor));mask|=2
  }
  // The moving blade is separate from the shell. The fitted centre and
  // inclination are in hinge space, before deployment and chassis pitch.
  const blade=hull.wing
  if(wing.w>0&&blade?.hinge.parent===body&&blade.panels.every(({part})=>part.visible&&part.material.visible)){
    const {hinge,center,tilt,halfSpan,halfChord,thickness}=blade
    const frame=inverse.multiplyMatrices(body.matrix,hinge.matrix).invert().elements,foil=[]
    const c=Math.cos(tilt),s=Math.sin(tilt),along=s*center.y+c*center.z,up=c*center.y-s*center.z
    slab(foil,frame,1,0,0,-halfSpan,halfSpan)
    slab(foil,frame,0,s,c,along-halfChord,along+halfChord)
    slab(foil,frame,0,c,-s,up-thickness,up+thickness)
    parts.push(new Float32Array(foil));mask|=64
  }
  for(let i=0;i<wheels.length;i++){
    const {axle,pivot,radius,halfWidth}=wheels[i]
    if(!wheelMounted(wheels[i],root)||!axle.visible||!pivot.visible)continue
    // Use the stationary hub so wheel spin cannot strobe the polygon edges.
    const frame=inverse.copy(pivot.matrix).invert().elements,tyre=[]
    slab(tyre,frame,1,0,0,-halfWidth,halfWidth)
    for(const [y,z] of radial)slab(tyre,frame,0,y,z,-radius,radius)
    parts.push(new Float32Array(tyre));mask|=4<<i
  }
  return parts.length?{parts,mask}:null
}
