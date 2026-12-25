// node tools/hd-landmark-clearance.mjs [--json] [IT ...]
// Optional offline review of the Blender overlays against actual course data.
// Uses the same world placement as hd-pack.ts, including the two custom frames.
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {buildSync} from 'esbuild'
import {Vector3,Raycaster} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {route,tracks} from '../catalog.js'
import {practiceLaunch} from '../lap-results.js'
import {sourceFiles,keyFor} from '../hd-publish.cjs'
import {landmarkBounds} from '../hd-landmark-bounds.cjs'

const root=fileURLToPath(new URL('../',import.meta.url))
const bundle=buildSync({stdin:{contents:
  "export {monzaAnchor} from './hd-monza-anchor.ts';export {landmarkAnchor} from './landmark-anchor.ts'",
  resolveDir:root},write:false,bundle:true,platform:'node',format:'esm'})
const {monzaAnchor,landmarkAnchor}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
const loader=new GLTFLoader()

// Project the mesh into each nearby road frame and clip each triangle to the
// entire lane strip. An edge crossing the road with no vertex over it counts.
function clip(vertices,inside){
  let a=vertices.at(-1),u=a&&inside(a)
  const out=[]
  for(const b of vertices){
    const v=inside(b)
    if((u<0)!==(v<0))out.push(a.clone().lerp(b,u/(u-v)))
    if(v>=0)out.push(b)
    a=b;u=v
  }
  return out
}
function roadGrid({points,get,step}){
  const cells=new Map()
  function visit(x0,x1,z0,z1,each){
    for(let x=Math.floor(x0/28);x<=Math.floor(x1/28);x++){
      for(let z=Math.floor(z0/28);z<=Math.floor(z1/28);z++)each(x*100000+z)
    }
  }
  points.forEach((p,i)=>{
    const q=get(i+1),dx=q.x-p.x,dz=q.z-p.z,length=Math.hypot(dx,dz)
    const nx=-dz/length,nz=dx/length,width=Math.max(p.width,q.width)
    const bank=(p.bank+q.bank)/2,grade=(q.y-p.y)/length
    const segment={station:i*step,width,length,project(v){
      const x=v.x-p.x,z=v.z-p.z,across=x*nx+z*nz,ahead=x*nz-z*nx
      return new Vector3(across,v.y-p.y-ahead*grade+across*bank,ahead)
    }}
    visit(Math.min(p.x,q.x)-width,Math.max(p.x,q.x)+width,Math.min(p.z,q.z)-width,Math.max(p.z,q.z)+width,key=>{
      if(!cells.has(key))cells.set(key,[])
      cells.get(key).push(segment)
    })
  })
  let pass=0
  return (a,b,c,record)=>{
    pass++
    visit(Math.min(a.x,b.x,c.x),Math.max(a.x,b.x,c.x),Math.min(a.z,b.z,c.z),Math.max(a.z,b.z,c.z),key=>{
      for(const s of cells.get(key)??[]){
        if(s.seen===pass)continue
        s.seen=pass
        const x=s.project(a),y=s.project(b),z=s.project(c)
        if(Math.min(x.z,y.z,z.z)>s.length || Math.max(x.z,y.z,z.z)<0 ||
           Math.min(x.x,y.x,z.x)>s.width || Math.max(x.x,y.x,z.x)<-s.width)continue
        const local=clip(clip([x,y,z],v=>v.z),v=>s.length-v.z)
        const road=clip(clip(local,v=>v.x+s.width),v=>s.width-v.x)
        if(road.some(v=>v.y>=-.04))for(const v of road)record(v.y,s.station+v.z)
      }
    })
  }
}

function driverView(path,scene,vertices,center,radius){
  const {points,get,step,track}=path,ray=new Raycaster(),eye=new Vector3(),dir=new Vector3()
  const tangent=Math.tan(64*Math.PI/360),skip=Math.max(1,Math.floor(vertices.length/3600))
  let rays=0,blocked=0,stations=0,best,firstBlock,score=0
  for(const [i,p] of points.entries()){
    const distance=Math.hypot(center.x-p.x,center.z-p.z)-radius
    if(distance>650)continue
    eye.set(p.x,p.y+1.1,p.z)
    if(distance<=101){
      stations++
      for(const delta of [4,8,15,20,30])for(const side of [-.66,0,.66]){
        const q=get(i+delta),lat=q.width*side
        dir.set(q.x+q.rx*lat,q.y-lat*q.bank+.22,q.z+q.rz*lat).sub(eye)
        ray.far=dir.length()
        if((dir.x*p.rz-dir.z*p.rx)/ray.far<.69)continue
        ray.set(eye,dir.normalize());rays++
        const [hit]=ray.intersectObject(scene,true)
        if(!hit)continue
        firstBlock??={at:i*step,part:hit.object.name,point:hit.point.toArray()}
        blocked++
      }
    }
    if(i%3)continue
    let u0=1,u1=-1,v0=1,v1=-1,n=0
    for(let k=0;k<vertices.length;k+=skip){
      const v=vertices[k],x=v.x-p.x,z=v.z-p.z,depth=x*p.rz-z*p.rx,lat=x*p.rx+z*p.rz
      if(depth<4 || depth>650)continue
      const u=lat/(depth*tangent*16/9),h=(v.y-eye.y-depth*p.grade+lat*p.bank)/(depth*tangent)
      if(Math.abs(u)>1 || Math.abs(h)>1)continue
      u0=Math.min(u0,u);u1=Math.max(u1,u);v0=Math.min(v0,h);v1=Math.max(v1,h);n++
    }
    const size=(u1-u0)*(v1-v0)*Math.min(1,n/840)
    if(n>=12 && size>score){
      best={at:Math.round(i*step),width:Math.round(800*(u1-u0)),height:Math.round(450*(v1-v0))}
      score=size
    }
  }
  let practice
  if(best)for(const mark of track.landmarks??[]){
    if(!Number.isFinite(mark.distance))continue
    const {launch}=practiceLaunch(mark.distance,track.length,step)
    const drive=Math.round((best.at-launch+track.length)%track.length)
    if(!practice || practice.drive>drive)practice={corner:mark.name,target:mark.distance,launch,drive}
  }
  return {stations,rays,blocked,firstBlock,best,practice}
}

async function review(track,file){
  const {id}=track,path=route(track),anchor=(id==='IT'?monzaAnchor:landmarkAnchor)(id,path)
  if(!anchor)throw Error('No HD anchor for '+id)
  const bytes=readFileSync(root+'hd/'+file),bounds=landmarkBounds(bytes)
  const {scene}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
  scene.position.set(...anchor.position);scene.rotation.y=anchor.rotationY;scene.updateMatrixWorld(true)
  const center=new Vector3(...bounds.center).applyMatrix4(scene.matrixWorld)
  const visit=roadGrid(path),vertices=[]
  let clearance,triangles=0
  scene.traverse(mesh=>{
    if(!mesh.isMesh)return
    const {index,attributes:{position}}=mesh.geometry
    const offset=vertices.length
    for(let i=0;i<position.count;i++)vertices.push(new Vector3().fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld))
    const point=i=>vertices[offset+(index?index.getX(i):i)]
    const record=(height,at)=>{
      if(!clearance || clearance.height>height)clearance={height,at,part:mesh.name}
    }
    for(let j=0;j<(index??position).count;j+=3){
      triangles++
      visit(point(j),point(j+1),point(j+2),record)
    }
  })
  return {id,file,triangles,anchor,bounds,clearance,...driverView(path,scene,vertices,center,bounds.radius)}
}

const args=process.argv.slice(2),ids=args.filter(arg=>arg!=='--json')
const files=new Map(sourceFiles(root+'hd').map(file=>[keyFor(file),file]))
const reports=[]
for(const id of ids.length?ids:tracks.map(track=>track.id)){
  const track=tracks.find(t=>t.id===id),file=files.get('landmark:'+id)
  if(!track || !file)throw Error('Unknown track or missing HD geometry for '+id)
  const report=await review(track,file)
  reports.push(report)
  if(!report.best || report.blocked || report.clearance?.height<2.8)process.exitCode=1
}
if(args.includes('--json'))console.log(JSON.stringify(reports,null,2))
else console.table(reports.map(r=>({track:r.id,triangles:r.triangles,clearance:r.clearance?.height.toFixed(3)??'-',
  rays:r.rays,blocked:r.blocked,view:r.best?.at,practice:r.practice?.corner,drive:r.practice?.drive})))
