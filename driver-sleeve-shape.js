import {Float32BufferAttribute,MathUtils} from 'three'

const before=.076,after=.078,maxCorrection=Math.SQRT2-1
const names=['elbow-volume-x','elbow-volume-y','elbow-volume-xy','elbow-fold-x','elbow-fold-y']

// The sleeve distributes the bend over two adjacent pairs of joints. Each
// pair spans half the total angle. Keep the corrective profiles and the
// elbow's skin weights on the same intervals, including on seam strips.
export function sleeveElbowBlend(depth,joint){
  return depth<joint?MathUtils.smoothstep(depth,joint-before,joint):MathUtils.smoothstep(depth,joint,joint+after)
}

function volume(depth,joint){
  const w=sleeveElbowBlend(depth,joint)
  return 1/Math.sqrt(1-2*w*(1-w))-1
}

function fold(depth,joint){
  const z=depth-joint+.01
  const envelope=Math.exp(-((z/.058)**2))*(1-MathUtils.smoothstep(Math.abs(z),.073,.091))
  return envelope*(.0021*Math.cos(z*149)+.00076*Math.cos(z*81+.67))
}

function setupGeometry(geometry,joint){
  const {position,normal}=geometry.attributes
  const positions=names.map(()=>new Float32Array(position.count*3))
  const normals=names.map(()=>new Float32Array(position.count*3))
  const step=.0001
  for(let vertex=0;vertex<position.count;vertex++){
    const x=position.getX(vertex),y=position.getY(vertex),z=position.getZ(vertex)
    if(Math.abs(z-joint)>.105)continue
    const family=volume(z,joint),cloth=fold(z,joint)
    const volumeSlope=(volume(z+step,joint)-volume(z-step,joint))/(2*step)
    const foldSlope=(fold(z+step,joint)-fold(z-step,joint))/(2*step)
    const nx=normal.getX(vertex),ny=normal.getY(vertex),nz=normal.getZ(vertex)
    const radius=Math.hypot(x,y),u=radius>1e-5?x/radius:0,v=radius>1e-5?y/radius:0
    for(let target=0;target<names.length;target++){
      let dx=0,dy=0,xx=1,xy=0,yx=0,yy=1,xz=0,yz=0
      if(target===0){dx=x*family;xx+=family;xz=x*volumeSlope}
      else if(target===1){dy=y*family;yy+=family;yz=y*volumeSlope}
      else if(target===2){dx=y*family;dy=x*family;xy+=family;yx+=family;xz=y*volumeSlope;yz=x*volumeSlope}
      else if(radius>1e-5){
        // A positive contribution curls in the direction of the bend. The
        // opposite face reverses the crease across the elbow.
        const east=target===3?1:0,up=1-east,signed=east*u+up*v
        const du=(east-signed*u)*cloth/radius,dv=(up-signed*v)*cloth/radius
        const turn=signed*cloth/radius
        dx=u*signed*cloth;dy=v*signed*cloth
        xx+=u*du+turn*(1-u*u);xy+=u*dv-turn*u*v
        yx+=v*du-turn*u*v;yy+=v*dv+turn*(1-v*v)
        xz=u*signed*foldSlope;yz=v*signed*foldSlope
      }
      // Transform the existing normal by the inverse transpose of this
      // target's Jacobian. The seam strips keep their authored edge normals.
      const det=xx*yy-xy*yx,ax=(yy*nx-yx*ny)/det,ay=(xx*ny-xy*nx)/det
      const az=nz-xz*ax-yz*ay,length=Math.hypot(ax,ay,az)||1
      const i=vertex*3,dp=positions[target],dn=normals[target]
      dp[i]=dx;dp[i+1]=dy
      dn[i]=ax/length-nx;dn[i+1]=ay/length-ny;dn[i+2]=az/length-nz
    }
  }
  const attributes=arrays=>arrays.map((data,i)=>{
    const attribute=new Float32BufferAttribute(data,3)
    attribute.name=names[i]
    return attribute
  })
  geometry.morphTargetsRelative=true
  geometry.morphAttributes.position=attributes(positions)
  geometry.morphAttributes.normal=attributes(normals)
}

export function prepareSleeveMorphs(group,joint){
  for(const mesh of group.children)if(mesh.isMesh)setupGeometry(mesh.geometry,joint)
}

export function sleeveMorphWeights(weights,x,y,z){
  const span=Math.hypot(x,y)
  if(span<1e-5&&z>=0){
    weights[0]=weights[1]=weights[2]=weights[3]=weights[4]=0
    return
  }
  const u=span<1e-5?-1:x/span,v=span<1e-5?0:y/span
  // Linear skinning shortens radii perpendicular to the bend axis by
  // sqrt(1 - 2*w*(1-w)*(1-cos(theta))). Scale the local radial correction
  // for the current angle. The middle of each blend interval is exact.
  const halfCos=Math.sqrt(MathUtils.clamp((1+z)*.5,0,1))
  const gain=(Math.sqrt(2/(1+halfCos))-1)/maxCorrection
  const gathering=1-MathUtils.smoothstep(z,-.66,.76)
  weights[0]=gain*u*u;weights[1]=gain*v*v;weights[2]=gain*u*v
  weights[3]=gathering*u;weights[4]=gathering*v
}
