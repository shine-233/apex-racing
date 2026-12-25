// CPU depth coverage of the first chase view. Ignore transparent overlays and
// shader displacement. Treat alpha-cut cards conservatively as solid geometry.
import * as T from 'three'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {route,tracks,cars} from './catalog.js'
import {landmarkAnchor} from './landmark-anchor.ts'
import {monzaAnchor} from './hd-monza-anchor.ts'
import {roadFrame} from './road-frame.js'
import {galleryContacts} from './paddock-gallery-check.mjs'
import {chaseAim,chaseRatio,chaseDistance,chaseLimit,chaseFraming,chaseYaw} from './chase-camera.js'
const noop=()=>{},gradient=()=>({addColorStop:noop})
const blank=(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)})
const context=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,createImageData:blank,
  getImageData:(x,y,w,h)=>blank(w,h),measureText:()=>({width:21})},{get:(target,key)=>target[key]??noop})
globalThis.document={createElement:()=>({getContext:()=>context})}
const {racetrack}=await import('./world.js'),{Drive}=await import('./drive.js'),{vehicle}=await import('./models.js')
const id=process.argv[2]??'GB',low=process.argv.includes('--low')
const track=tracks.find(track=>track.id===id),path=route(track),car=cars.find(c=>c.id===33),settings={quality:low?.8:2,wet:process.argv.includes('--wet'),race:false,cam:0}
const sim=new Drive(path,car,settings)
const W=640,H=360,N=W*H,depth=new Float32Array(N),labels=new Uint32Array(N),groups=['sky'],tags=new WeakMap()
const names={IT:'monza-wing',CN:'shanghai-wing',BE:'spa-chalet',JP:'suzuka-wheel',GB:'silverstone-wing'}
const render={backend:{instanceRanges:true},shadowMap:{enabled:false},xr:{isPresenting:false}}
const add=T.Scene.prototype.add
T.Scene.prototype.add=function(...children){
  const trace=new Error().stack
  const from=trace.match(/\/([\w-]+)\.js:\d+:\d+/)?.[1]??'other'
  for(const item of children)tags.set(item,from)
  return add.apply(this,children)
}
const scene=racetrack(path,{...settings,speeds:sim.limits})
delete T.Scene.prototype.add
if(process.argv.includes('--verify')){
  let balconies=0,wingGuests=0,dividers=0
  galleryContacts(scene,id,settings.quality)
  scene.traverse(mesh=>{
    if(mesh.material?.name==='pit-garage-divider')dividers+=mesh.count
    const geo=mesh.geometry
    const wing=geo?.name==='silverstone-wing-guests'
    if(wing)wingGuests+=mesh.count
    else if(geo?.name==='hamilton-balcony-guests')balconies+=mesh.count
    else return
    const {occupied,columns}=geo.userData
    assert.ok(occupied>0&&occupied<=columns)
    assert.equal(columns,wing?9:14)
    assert.ok(geo.index.count/3<=64*occupied)
    const {position,gesture}=geo.attributes,feet=new Set()
    for(let i=0;i<position.count;i++)if(position.getY(i)===0)feet.add(gesture.getZ(i))
    assert.equal(feet.size,occupied)
    geo.computeBoundingBox()
    assert.ok(geo.boundingBox.min.x> -5.625&&geo.boundingBox.max.x<5.625)
  })
  assert.equal(balconies,id==='GB'&&!low?17:0)
  assert.equal(wingGuests,id==='GB'&&!low?82:0)
  assert.equal(dividers>0,!low&&id!=='IT')
  if(id==='GB'){
    const shell=scene.getObjectByName('silverstone-wing-shell')
    const frame=scene.getObjectByName('silverstone-wing-frame')
    assert.ok(shell.userData.photoArchitecture&&frame.isInstancedMesh&&frame.userData.photoArchitecture)
    const {position,color}=shell.geometry.attributes
    assert.equal(position.count,color.count)
    const top=new T.Vector3(path.get(0).width+13.93,path.get(0).y+13.42,-25)
    const ray=new T.Raycaster(top.clone().add(new T.Vector3(-1,0,0)),new T.Vector3(1,0,0),0,1)
    assert.equal(ray.intersectObject(shell).length>0,!low)
    if(!low){
      ray.ray.origin.z=-5
      assert.equal(ray.intersectObject(shell).length,0,'preserve the central sign')
    }
    shell.geometry.computeBoundingBox()
    assert.ok(shell.geometry.boundingBox.max.y>24)
    // Sample just below each end soffit. Rectangular panes leave gaps on
    // the high side of every sloping bay, including the clipped last pane.
    for(const end of [-1,1]){
      const station=180*end/path.step,first=Math.floor(station)
      const floor=T.MathUtils.lerp(path.get(first).y,path.get(first+1).y,station-first)+15.17
      let panes=0
      for(let i=0;i<64;i++){
        const x=top.x+(i+.5)*21.34/64
        ray.ray.origin.set(x,33,-end*179.995);ray.ray.direction.set(0,-1,0);ray.far=30
        const height=ray.intersectObject(shell)[0].point.y-.75
        if(height<floor+.003)continue
        ray.ray.origin.set(x,height,-end*181);ray.ray.direction.set(0,0,end);ray.far=1.12
        const hit=ray.intersectObject(shell)[0]
        assert.ok(hit&&Math.abs(hit.distance-1.0565)<.001,'end pane at '+x+' on '+end)
        panes++
      }
      assert.ok(panes>50)
    }
  }
}
const rig=vehicle(car,0xabccee)
rig.root.traverse(mesh=>tags.set(mesh,'car'));scene.add(rig.root)
const camera=new T.PerspectiveCamera(64,W/H,.06,2600)
const frustum=new T.Frustum(),vp=new T.Matrix4(),mvp=new T.Matrix4(),modelView=new T.Matrix4(),instance=new T.Matrix4()
const point=sim.road??path.get(sim.index),frame={}
roadFrame(point,sim.yaw,frame)
rig.root.position.set(sim.x,sim.y+.008,sim.z);rig.root.rotation.set(frame.pitch,-sim.yaw,frame.roll,'YXZ')
const yaw=chaseYaw(undefined,sim,0,false),east=Math.sin(yaw),south=-Math.cos(yaw),back=6.85
const limit=chaseLimit(path,sim.index,sim,east,south,back,camera),distance=chaseDistance(Infinity,limit,0,sim,camera,back)
const ratio=chaseRatio(distance,back),ahead=chaseAim(7,sim,0)*ratio**3+.05*(1-ratio)
chaseFraming(sim,camera,frame,back,distance,2.42,ahead,east,south,0,rig.body,[])
camera.updateProjectionMatrix();camera.updateMatrixWorld(true)
scene.userData.update(sim);scene.updateMatrixWorld(true)
frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
function classify(mesh){
  const g=mesh.geometry,u=g.userData,name=mesh.name||g.name||''
  let source=tags.get(mesh),parent=mesh.parent
  while(!source&&parent){source=tags.get(parent);parent=parent.parent}
  if(source==='car'||source==='HD')return source
  if(u.woodland||u.crownRadius||source==='foliage'||/tree|hedge|woodland|grove|understory/i.test(name))return 'trees'
  if(u.bleacher||u.seats||u.terraceBanner||u.terraceSupport||/stand|spectator/i.test(name))return 'grandstand'
  if(source==='scenery'||source==='landmarks'||source==='circuit-structures'||source==='monza-straight'||source==='paddock')return 'buildings'
  if(source==='terrain')return 'terrain'
  if(source==='trackside')return 'trackside'
  if(source==='world')return 'track'
  return source??'other'
}
let v=new Float32Array(0)
let submitted=0,draws=0
function triangle(a,b,c,label,side){
  const ax=v[a],ay=v[a+1],az=v[a+2],bx=v[b],by=v[b+1],bz=v[b+2],cx=v[c],cy=v[c+1],cz=v[c+2]
  if(az<=0||bz<=0||cz<=0)return
  const l=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),r=Math.min(W-1,Math.floor(Math.max(ax,bx,cx)))
  const t=Math.max(0,Math.ceil(Math.min(ay,by,cy))),d=Math.min(H-1,Math.floor(Math.max(ay,by,cy)))
  if(l>r||t>d)return
  const ux=bx-ax,uy=by-ay,vx=cx-ax,vy=cy-ay,det=ux*vy-uy*vx
  if(!det||side===T.FrontSide&&det>0||side===T.BackSide&&det<0)return
  const inverse=1/det
  for(let y=t;y<=d;y++)for(let x=l;x<=r;x++){
    const u=((x-ax)*vy-(y-ay)*vx)*inverse,w=((y-ay)*ux-(x-ax)*uy)*inverse
    if(u<0||w<0||u+w>1)continue
    const z=az+(bz-az)*u+(cz-az)*w,i=y*W+x
    if(z>depth[i]){depth[i]=z;labels[i]=label}
  }
}
function surface(mesh,mat,start,end,label){
  if(!mat.visible||mat.transparent&&mat.opacity<.7||mat.depthWrite===false||mat.alphaTest&&mat.map&&mat.name.includes('fence'))return
  const geo=mesh.geometry,pos=geo.attributes.position,indices=geo.index?.array
  if(v.length<pos.count*3)v=new Float32Array(pos.count*3)
  modelView.multiplyMatrices(vp,mesh.matrixWorld)
  const ranges=mesh.isInstancedMesh?[[mesh.layers.firstInstance||0,mesh.count],[mesh.layers.tailStart,mesh.layers.tailCount]]:[[0,1]]
  for(const [,count] of ranges)if(count&&end>start){submitted+=Math.floor((end-start)/3)*count;draws++}
  for(const [first,count] of ranges)for(let off=0;off<count;off++){
    if(mesh.isInstancedMesh){mesh.getMatrixAt(first+off,instance);mvp.multiplyMatrices(modelView,instance)}
    else mvp.copy(modelView)
    const e=mvp.elements
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i),w=e[3]*x+e[7]*y+e[11]*z+e[15],inv=1/w
      v[3*i]=W/2-.5+(e[0]*x+e[4]*y+e[8]*z+e[12])*inv*W/2
      v[3*i+1]=H/2-.5-(e[1]*x+e[5]*y+e[9]*z+e[13])*inv*H/2
      v[3*i+2]=w<camera.near||w>camera.far?-1:inv
    }
    if(indices)for(let i=start;i+2<end;i+=3)triangle(indices[i]*3,indices[i+1]*3,indices[i+2]*3,label,mat.side)
    else for(let i=start;i+2<end;i+=3)triangle(i*3,i*3+3,i*3+6,label,mat.side)
  }
}
function draw(mesh){
  if(!mesh.isMesh||!mesh.layers.test(camera.layers)||mesh.frustumCulled&&!frustum.intersectsObject(mesh))return
  const geo=mesh.geometry,mat=mesh.material
  if(!geo.attributes.position)return
  let group=classify(mesh)
  if(group!=='HD'&&process.argv.includes('--detail'))group+='/'+[tags.get(mesh),mesh.name||geo.name||geo.type,mesh.id,Object.keys(geo.userData).join('.'),mat.type,mat.map?'map':'',mat.alphaTest||'',mat.transparent?'alpha':'',mesh.count||1,(geo.index?.count??geo.attributes.position.count)/3].join('/')
  if(!groups.includes(group))groups.push(group)
  mesh.onBeforeRender(render,scene,camera,geo,mat,null)
  const label=groups.indexOf(group),start=geo.drawRange.start,end=Math.min(geo.index?.count??geo.attributes.position.count,start+geo.drawRange.count)
  if(Array.isArray(mat))for(const g of geo.groups)surface(mesh,mat[g.materialIndex],Math.max(start,g.start),Math.min(end,g.start+g.count),label)
  else surface(mesh,mat,start,end,label)
  mesh.onAfterRender(render,scene,camera,geo,mat,null)
}
function coverage(start,end){
  const counts={}
  for(let i=start;i<end;i++)counts[groups[labels[i]]]=(counts[groups[labels[i]]]??0)+1
  return Object.fromEntries(Object.entries(counts).sort((a,b)=>b[1]-a[1]).map(([key,n])=>[key,+(n*100/(end-start)).toFixed(3)]))
}
scene.onBeforeRender(render,scene,camera)
scene.traverseVisible(draw)
scene.onAfterRender(render,scene,camera)
const full=coverage(0,N),upper=coverage(0,N/2),band=coverage(W*54,W*157)
const budget={triangles:submitted,draws}
if(process.argv.includes('--offline')){
  scene.userData.dispose?.()
  console.log(JSON.stringify({id,quality:settings.quality,budget,full,upper,band}))
  process.exit(0)
}
const anchor=(id==='IT'?monzaAnchor:landmarkAnchor)(id,path)
const file=readFileSync(new URL('./hd/'+names[id]+'.glb',import.meta.url))
const hd=(await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),'' )).scene
hd.position.set(...anchor.position);hd.rotation.y=anchor.rotationY;hd.updateMatrixWorld(true)
tags.set(hd,'HD');hd.traverseVisible(draw)
const hdVisible=coverage(0,N).HD??0
labels.fill(0);depth.fill(0);hd.traverseVisible(draw)
const hdProjected=coverage(0,N).HD??0
scene.userData.dispose?.()
console.log(JSON.stringify({id,quality:settings.quality,car:car.name,frame:camera.position.toArray(),distance,budget,full,upper,band,hdVisible,hdProjected}))
