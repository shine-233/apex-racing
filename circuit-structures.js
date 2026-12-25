import {BoxGeometry,BufferGeometry,Color,CylinderGeometry,Float32BufferAttribute,Matrix4,Mesh,MeshStandardMaterial,Quaternion,Uint16BufferAttribute,Vector3} from 'three'
import {circuitSites} from './circuit-sites.js'

// Buildings use local metres with X to the driver's right, Z toward an
// approaching car and Y zero at the top of the foundation.
const concrete=0xb8b9b1,white=0xf0f1ea,steel=0x79858a,red=0xc52f32

// Bake boxes, diagonal braces and circular fittings into one draw per site.
// Building-local coordinates retain precision on small handrails and lenses.
function structure(cube,tube,detail){
  const positions=[],indices=[],colors=[],tint=new Color(),vertex=new Vector3()
  const axis=new Vector3(0,1,0),rotation=new Quaternion(),direction=new Vector3()
  const center=new Vector3(),matrix=new Matrix4(),scale=new Vector3()
  function part(shape,color){
    const offset=positions.length/3,source=shape.attributes.position
    tint.setHex(color)
    const r=Math.round(tint.r*65535),g=Math.round(tint.g*65535),b=Math.round(tint.b*65535)
    for(let i=0;i<source.count;i++){
      vertex.fromBufferAttribute(source,i).applyMatrix4(matrix)
      positions.push(vertex.x,vertex.y,vertex.z)
      colors.push(r,g,b)
    }
    for(const index of shape.index.array)indices.push(index+offset)
  }
  function box(x,y,z,w,h,d,color){
    matrix.makeScale(w,h,d).setPosition(x,y,z)
    part(cube,color)
  }
  function face(points,color){
    const offset=positions.length/3
    tint.setHex(color)
    const r=Math.round(tint.r*65535),g=Math.round(tint.g*65535),b=Math.round(tint.b*65535)
    for(const [x,y,z] of points){positions.push(x,y,z);colors.push(r,g,b)}
    for(let i=2;i<points.length;i++)indices.push(offset,offset+i-1,offset+i)
  }
  // Closed gable with its ridge parallel to local Z. The two skins of the
  // roof extend beyond the end walls and cast shadows over the windows.
  function roof(x,y,z,width,depth,rise,walls,tiles,overhang=.32){
    const half=width*.5,end=depth*.5,slope=Math.atan2(rise,half)
    const length=Math.hypot(half,rise),trim=overhang/Math.cos(slope)
    face([[x-half,y,z+end],[x+half,y,z+end],[x,y+rise,z+end]],walls)
    face([[x+half,y,z-end],[x-half,y,z-end],[x,y+rise,z-end]],walls)
    for(const s of [-1,1]){
      matrix.makeRotationZ(-s*slope).scale(scale.set(length+trim,.17,depth+2*overhang))
      matrix.setPosition(x+s*(half+overhang)/2,y+.038+(rise-overhang*Math.tan(slope))/2,z)
      part(cube,tiles)
    }
    box(x,y+rise+.07,z,.2,.16,depth+2*overhang+.05,tiles)
  }
  function beam(a,b,size,color,round=false){
    center.fromArray(a)
    direction.fromArray(b).sub(center)
    const length=direction.length()
    center.addScaledVector(direction,.5)
    rotation.setFromUnitVectors(axis,direction.normalize())
    matrix.compose(center,rotation,scale.set(size,length,size))
    part(round?tube:cube,color)
  }
  function railing(x,y,z,w,along=false){
    const count=Math.ceil(w/1.65)
    const at=(u,v)=>along?[x,y+v,z+u]:[x+u,y+v,z]
    for(let i=0;i<=count;i++)beam(at(w*(i/count-.5),0),at(w*(i/count-.5),1.04),.068,steel)
    for(const h of detail?[.37,.69,1.04]:[.54,1.04])beam(at(-w/2,h),at(w/2,h),.058,white)
  }
  function warningBoard(x,z,width,base,height){
    const count=Math.round(2*width/height),pitch=width/count
    box(x,base+height*.5,z,width,height,.105,red)
    for(let i=0;i<count;i++){
      const across=x-width/2+(i+.5)*pitch
      box(across,base+height*(i%2?.25:.75),z+.057,pitch,.5*height,.02,white)
    }
    if(detail)for(const h of [base,base+height])box(x,h,z,width+.08,.043,.16,steel)
  }
  function finish(material){
    const geometry=new BufferGeometry()
    geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
    geometry.setAttribute('color',new Uint16BufferAttribute(colors,3,true))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    const mesh=new Mesh(geometry,material)
    mesh.receiveShadow=true
    mesh.castShadow=detail
    return mesh
  }
  return {detail,box,beam,face,roof,railing,warningBoard,finish,vertexCount:()=>positions.length/3}
}

export function detachedStructure(detail,material,build){
  const cube=new BoxGeometry(),tube=new CylinderGeometry(.5,.5,1,detail?12:7)
  const batch=structure(cube,tube,detail)
  build(batch)
  const mesh=batch.finish(material)
  cube.dispose();tube.dispose()
  return mesh
}

export function addDetached(scene,path,settings,prefix,name,station,side,width,depth,turn,build){
  const detail=settings.quality>.8
  const material=new MeshStandardMaterial({vertexColors:true,roughness:settings.wet?.48:.76,metalness:settings.wet?.15:.06,envMapIntensity:settings.wet?.55:.28})
  material.name=prefix+'-'+name
  const location=locate(path,station,side,width,depth,turn,0)
  reserveFootprint(scene,location.x,location.z,location.yaw,width,depth)
  const mesh=detachedStructure(detail,material,build)
  mesh.name=prefix+'-'+name
  mesh.position.set(location.x,location.y,location.z)
  mesh.rotation.y=location.yaw
  mesh.matrixAutoUpdate=false;mesh.updateMatrix();scene.add(mesh)
  const update=scene.userData.update,limit=(detail?1450:850)**2
  scene.userData.update=sim=>{update?.(sim);if(Number.isFinite(sim?.x)&&Number.isFinite(sim?.z))mesh.visible=(sim.x-location.x)**2+(sim.z-location.z)**2<limit}
  return mesh
}

// Terrain's tree index uses 32 metre cells. Subdivide long structures so the
// nearest cell also contains the end of each roof and the banks of a bridge.
export function reserveFootprint(scene,x,z,yaw,width,depth){
  const entries=scene.userData.circuitFootprints??=[]
  const c=Math.cos(yaw),s=Math.sin(yaw),nx=Math.ceil(width/21),nz=Math.ceil(depth/21)
  const w=width/nx,d=depth/nz
  for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
    const u=w*(i+.5)-width*.5,v=d*(j+.5)-depth*.5
    entries.push([x+c*u+s*v,z-s*u+c*v,c,s,w*.5+1,d*.5+1])
  }
}

function locate(path,station,side,width,depth,turn,extra){
  const fraction=station/path.step,index=Math.floor(fraction),mix=fraction-index
  const a=path.get(index),b=path.get(index+1),read=key=>a[key]+mix*(b[key]-a[key])
  const yaw=Math.atan2(read('rz'),read('rx'))
  const halfSpan=.5*(width*Math.cos(turn)+depth*Math.abs(Math.sin(turn)))
  const setback=side*(read('width')+5.52+3.9+halfSpan+extra)
  return {x:read('x')+Math.cos(yaw)*setback,y:read('y'),z:read('z')+Math.sin(yaw)*setback,yaw:-yaw-side*turn}
}

// Sample the same triangle surface as the trees and marshal huts. The slab
// stays level while its skirt runs below the lowest point on the perimeter.
function fitPlinth(mesh,width,depth,surface){
  const position=mesh.geometry.attributes.position,point=new Vector3()
  let low=Infinity,high=-Infinity
  mesh.updateMatrix()
  for(const side of [-1,1])for(let step=-6;step<=6;step++)for(const end of [true,false]){
    point.set(.5*width*(end?side:step/6),0,.5*depth*(end?step/6:side)).applyMatrix4(mesh.matrix)
    const y=surface(point.x,point.z)
    if(Number.isFinite(y)){low=Math.min(low,y);high=Math.max(high,y)}
  }
  if(!Number.isFinite(high))return
  mesh.position.y=high+.13
  // The first primitive is always the site's concrete plinth.
  for(let i=0;i<24;i++)if(position.getY(i)<-.01)position.setY(i,low-.22-mesh.position.y)
  position.needsUpdate=true
  mesh.geometry.computeBoundingSphere()
  mesh.updateMatrix()
}

export function placeStructures(scene,path,settings,prefix,builders){
  const detail=settings.quality>.8
  const material=new MeshStandardMaterial({vertexColors:true,roughness:settings.wet?.48:.76,metalness:settings.wet?.15:.06,envMapIntensity:settings.wet?.55:.28})
  material.name=prefix+'-trackside'
  const cube=new BoxGeometry(),tube=new CylinderGeometry(.5,.5,1,detail?16:10)
  const clusters=[],refits=[]
  for(const [name,station,side,width,depth,turn,extra=0,radius=650] of circuitSites(path.track)){
    const fit=builders[name]?.fitToGround,build=fit??builders[name]
    if(!build)continue
    const location=locate(path,station,side,width,depth,turn,extra)
    reserveFootprint(scene,location.x,location.z,location.yaw,width,depth)
    const batch=structure(cube,tube,detail)
    if(side&&!fit)batch.box(0,-1,0,width,2,depth,concrete)
    const site={station,side,width,depth}
    build(batch,site)
    const mesh=batch.finish(material)
    mesh.name=prefix+'-'+name
    mesh.position.set(location.x,location.y,location.z)
    mesh.rotation.y=location.yaw
    mesh.matrixAutoUpdate=false
    mesh.updateMatrix()
    clusters.push({mesh,width,depth,plinth:side&&!fit,limit:(radius*(detail?1:.64))**2})
    if(fit)refits.push({mesh,build,site})
    scene.add(mesh)
  }
  cube.dispose();tube.dispose()
  const fitRoots=scene.userData.fitWoodlandRoots
  scene.userData.fitWoodlandRoots=(surface,shade,water)=>{
    delete scene.userData.fitWoodlandRoots
    fitRoots?.(surface,shade,water)
    for(const {mesh,width,depth,plinth} of clusters)if(plinth)fitPlinth(mesh,width,depth,surface)
    // Round footings and separate bridge approaches have their own datum.
    // Sample each one in local coordinates without shifting the entire mesh.
    for(const {mesh,build,site} of refits){
      const point=new Vector3()
      const ground=(x,z)=>{
        point.set(x,0,z).applyMatrix4(mesh.matrix)
        const y=surface(point.x,point.z)
        return Number.isFinite(y)?y-mesh.position.y:0
      }
      const fitted=detachedStructure(detail,material,kit=>build(kit,{...site,ground}))
      mesh.geometry.dispose()
      mesh.geometry=fitted.geometry
    }
  }
  const update=scene.userData.update
  scene.userData.update=sim=>{
    update?.(sim)
    if(!Number.isFinite(sim?.x)||!Number.isFinite(sim?.z))return
    for(const {mesh,limit} of clusters)mesh.visible=(sim.x-mesh.position.x)**2+(sim.z-mesh.position.z)**2<limit
  }
  // The scene's standard traversal owns these geometries and the shared material.
}

