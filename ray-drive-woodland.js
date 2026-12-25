// Keep the irradiance tree independent of camera-facing cards and LOD swaps.
// One reusable twelve-face silhouette per specimen costs the same as a box.
// Geometry and instance transforms are static after the stand is planted.
const forms=new WeakMap()
const faces=[0,1,4, 1,2,4, 2,3,4, 3,0,4, 1,0,5, 2,1,5, 3,2,5, 0,3,5,
  6,7,10, 7,8,10, 8,9,10, 9,6,10]

function silhouette(geometry){
  const {position:p,uv}=geometry.attributes
  if(!p||!uv)return null
  if(forms.has(p))return forms.get(p)
  const fir=geometry.userData.woodlandKind===2
  let left=Infinity,right=-Infinity,back=Infinity,front=-Infinity,low=Infinity,high=-Infinity
  // The first atlas column holds bark. The lower row is a projected card,
  // whose apparent width changes with view direction. Fit only leaf sprays.
  for(let i=0;i<p.count;i++){
    if(uv.getY(i)<.5||uv.getX(i)<.25)continue
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    left=Math.min(left,x);right=Math.max(right,x)
    back=Math.min(back,z);front=Math.max(front,z)
    low=Math.min(low,y);high=Math.max(high,y)
  }
  if(!(right>left&&front>back&&high>low)){forms.set(p,null);return null}
  // Inset the outermost twig tips. Leave space for light between adjacent
  // trees and below the raised crown, while retaining a tapered stem.
  const x=(left+right)*.5,z=(front+back)*.5,y=low+(high-low)*(fir?.24:.54)
  const w=(right-left)*.44,d=(front-back)*.44,r=fir?.014:.019
  const vertices=new Float32Array([x-w,y,z, x,y,z-d, x+w,y,z, x,y,z+d,
    x,high,z, x*.5,low,z*.5, -r,0,-r, r,0,-r, r,0,r, -r,0,r, x*.5,y,z*.5])
  const form={vertices,y,tint:fir?[.032,.074,.039]:[.067,.118,.032]}
  forms.set(p,form)
  return form
}

export function captureWoodland(woods,center,sun,parts,transfers,limit){
  if(!limit||!woods.length)return 0
  const candidates=[]
  const sx=sun?.y>.01?sun.x/sun.y:0,sz=sun?.y>.01?sun.z/sun.y:0
  for(const mesh of woods){
    // These batches store absolute transforms. Dynamic vegetation uses a
    // different source and does not enter the static architecture index.
    const sphere=mesh.boundingSphere
    if(sphere&&sphere.center.distanceToSquared(center)>(88+sphere.radius)**2)continue
    const form=silhouette(mesh.geometry.userData.near??mesh.geometry)
    if(!form)continue
    const data=mesh.instanceMatrix.array
    for(let i=0;i<data.length;i+=16){
      const x=data[i+12]-center.x,z=data[i+14]-center.z
      if(Math.abs(x)>88||Math.abs(z)>88||data[i+5]<2)continue
      const y=data[i+13]-center.y+form.y*data[i+5],range=x*x+z*z+y*y
      if(range>88*88)continue
      // A tree can be well outside the first bounce but shade the car. Rank
      // its projected shadow as well as the actual diffuse receiver distance.
      const shift=Math.max(0,y-1)
      const shadow=(x-sx*shift)**2+(z-sz*shift)**2
      const score=Math.min(range,shadow+.13*range)
      if(score>54*54)continue
      candidates.push({mesh,form,i,score})
    }
  }
  if(!candidates.length)return 0
  candidates.sort((a,b)=>a.score-b.score)
  const groups=new Map(),size=Math.min(limit,candidates.length)
  for(let i=0;i<size;i++){
    const tree=candidates[i]
    if(!groups.has(tree.form))groups.set(tree.form,[])
    groups.get(tree.form).push(tree)
  }
  for(const [form,trees] of groups){
    // Transfer private copies only. The source geometry is shared by every
    // instance, the renderer and subsequent 24 m rebuilds.
    const vertices=form.vertices.slice(),indices=new Uint16Array(faces)
    const matrices=new Float32Array(trees.length*12),tints=new Float32Array(trees.length*3)
    for(let n=0;n<trees.length;n++){
      const {mesh,i}=trees[n],m=mesh.instanceMatrix.array,c=mesh.instanceColor
      const k=n*12,id=i/16
      for(let j=0;j<3;j++){
        matrices[k+j]=m[i+j];matrices[k+3+j]=m[i+4+j];matrices[k+6+j]=m[i+8+j]
      }
      matrices[k+9]=m[i+12]-center.x;matrices[k+10]=m[i+13]-center.y;matrices[k+11]=m[i+14]-center.z
      tints[3*n]=form.tint[0]*(c?.getX(id)??1)
      tints[3*n+1]=form.tint[1]*(c?.getY(id)??1)
      tints[3*n+2]=form.tint[2]*(c?.getZ(id)??1)
    }
    transfers.push(vertices.buffer,indices.buffer,matrices.buffer,tints.buffer)
    parts.push({vertices,indices,matrices,tints})
  }
  return size*12
}
