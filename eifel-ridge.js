import {BufferGeometry,Color,Float32BufferAttribute,Mesh,MeshLambertMaterial,Uint16BufferAttribute} from 'three'

// A compressed background silhouette of Hohe Acht, visible across the trees
// on the climb from the Karussell. Its footprint follows the outer hillside.
export function addEifelRidge(scene,path,settings){
  const corner=path.track.landmarks.find(mark=>mark.name==='Hohe Acht')
  const point=path.get(Math.round(corner.distance/path.step))
  const east=point.x-291*point.rx+163*point.rz,south=point.z-291*point.rz-163*point.rx
  let radius=253
  for(const p of path.points)radius=Math.min(radius,Math.hypot(p.x-east,p.z-south)-63)
  if(radius<135)return
  const height=point.y+Math.min(115,.48*radius),detailed=settings.quality>.8
  const previous=scene.userData.fitWoodlandRoots
  scene.userData.fitWoodlandRoots=(surface,shade,water)=>{
    delete scene.userData.fitWoodlandRoots
    previous?.(surface,shade,water)
    const geometry=summitGeometry(east,south,height,radius,surface,detailed)
    const material=new MeshLambertMaterial({vertexColors:true})
    const peak=new Mesh(geometry,material)
    peak.name='eifel-hohe-acht'
    peak.position.set(east,height,south)
    peak.matrixAutoUpdate=false
    peak.updateMatrix()
    scene.add(peak)
    const update=scene.userData.update,limit=(settings.wet?880:1420)**2
    scene.userData.update=sim=>{
      update?.(sim)
      if(Number.isFinite(sim?.x)&&Number.isFinite(sim?.z))peak.visible=(sim.x-east)**2+(sim.z-south)**2<limit
    }
  }
}

function summitGeometry(east,south,height,radius,surface,detailed){
  const positions=[],colors=[],indices=[],tint=new Color(),tau=2*Math.PI
  let seed=7469
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  function vertex(x,y,z,color,shade=1){
    const index=positions.length/3
    positions.push(x,y,z)
    tint.setHex(color).multiplyScalar(shade)
    colors.push(Math.round(tint.r*65535),Math.round(tint.g*65535),Math.round(tint.b*65535))
    return index
  }
  function band(a,b,c,d){indices.push(a,b,c,a,c,d)}
  // Arc length is positive around +Y. The first rows form a rock shelf,
  // then the tree-covered slopes blend down below the sampled ground mesh.
  const columns=detailed?72:44,rows=detailed?20:14
  const center=vertex(0,0,0,0x737550),trees=[]
  for(let row=0;row<rows;row++){
    const f=row/(rows-1),r=9+(radius-9)*f
    for(let k=0;k<columns;k++){
      const theta=tau*k/columns
      const reach=r*(.917+.041*Math.cos(3*theta+f)+.029*Math.sin(5*theta-f)+.012*Math.cos(11*theta))
      const x=reach*Math.cos(theta),z=-reach*Math.sin(theta)
      const base=surface(east+x,south+z)-height
      const undulation=Math.sin(Math.PI*f)*(5.4*Math.cos(4*theta+f*4)+3.1*Math.cos(9*theta-f)+random()*4)
      const blend=f*f*(2.42-1.42*f)
      const y=base*blend+undulation-3.4*f-6*Math.pow(f,14)
      const shade=.74+random()*.27
      const v=vertex(x,y,z,row<=1?0x73765c:row<4?0x536546:0x39573a,shade)
      const next=k===columns-1?v+1-columns:v+1
      if(!row)indices.push(center,v,next)
      else band(v-columns,v,next,next-columns)
      if(row>1&&row<rows-2&&random()<.73)trees.push([x,y,z])
    }
  }
  function ring(x,y,z,r,n,color,phase=0){
    const first=positions.length/3
    for(let i=0;i<n;i++){
      const angle=tau*i/n+phase
      vertex(x+Math.cos(angle)*r,y,z-Math.sin(angle)*r,color)
    }
    return first
  }
  function taper(x,y,z,r1,r2,h,n,color,phase=0){
    const a=ring(x,y,z,r1,n,color,phase)
    if(!r2){
      const apex=vertex(x,y+h,z,color,1.15)
      for(let i=0;i<n;i++)indices.push(a+i,a+(i+1)%n,apex)
      return
    }
    const b=ring(x,y+h,z,r2,n,color,phase)
    for(let i=0;i<n;i++){
      const j=(i+1)%n
      band(a+i,a+j,b+j,b+i)
    }
    for(let i=1;i<n-1;i++)indices.push(b,b+i,b+i+1)
  }
  const foliage=[0x294a36,0x38583a,0x2a4632,0x466044,0x314e3d]
  for(const [x,y,z] of trees){
    const h=8+random()*12,r=h*(.206+random()*.124)
    const tone=foliage[Math.floor(random()*foliage.length)]
    taper(x,y-3.4,z,r,0,h+3.4,5,tone,random()*tau)
    if(detailed&&h>13)taper(x,y+.25*h,z,r*.8,0,h*.88,5,tone,random()*tau)
  }
  // The lookout's battered stone shaft, corbelled gallery and stone parapet.
  const ashlar=0x887d69,cap=0xb5ab91,shade=0x514e44
  taper(0,-1,0,5.9,5.3,2.16,16,shade)
  taper(0,1.16,0,5.29,3.92,2.08,16,ashlar)
  taper(0,3.24,0,3.91,3.36,9.13,20,ashlar)
  taper(0,12.37,0,3.39,4.24,1.54,20,shade)
  taper(0,13.91,0,4.31,4.31,.47,20,cap)
  taper(0,14.38,0,4.05,4.02,1.35,20,ashlar)
  taper(0,15.73,0,4.17,4.17,.4,20,cap)
  for(let i=0;i<12;i++){
    const a=tau*i/12,x=Math.cos(a),z=-Math.sin(a)
    taper(x*3.67,11.56,z*3.67,.28,.45,2.31,6,ashlar)
    if(i%2===0){
      const at=(theta,y,r)=>vertex(r*Math.cos(theta),y,-r*Math.sin(theta),0x292e28)
      band(at(a-.098,8.75,3.65),at(a+.098,8.75,3.65),at(a+.098,10.52,3.54),at(a-.098,10.52,3.54))
    }
  }
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new Uint16BufferAttribute(colors,3,true))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}
