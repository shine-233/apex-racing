import test from 'node:test'
import assert from 'node:assert/strict'
import {DoubleSide,Matrix4,Raycaster,Scene,Vector3} from 'three'
import {route,tracks} from './catalog.js'
import {addLagunaDetails} from './laguna-detail.js'
import {buildHillsideAccess,corkscrewAccess,hillsideAccessLayout,inHillsideAccess} from './laguna-hillside-access.js'

const path=route(tracks.find(track=>track.id==='US9'))
const {station,exitStation,near,far,width}=corkscrewAccess
// Independently interpolate the left edge from the two adjacent path rows.
function behindFence(station,extra){
  const phase=station/path.step,i=Math.floor(phase)
  const point=row=>{
    const u=row.width+5.52-row.railInsetLeft+5.2+extra
    return [row.x-u*row.rx,row.z-u*row.rz]
  }
  const a=point(path.get(i)),b=point(path.get(i+1))
  return a.map((value,j)=>value+(phase-i)*(b[j]-value))
}
const start=behindFence(station,near),end=behindFence(exitStation,far)
const dx=end[0]-start[0],dz=end[1]-start[1],length=Math.hypot(dx,dz)
const almost=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b)

test('Short or invalid terrain profiles cannot leave partial geometry',()=>{
  assert.equal(hillsideAccessLayout(start,start,()=>0),null)
  let draws=0
  buildHillsideAccess({face:()=>draws++,beam:()=>draws++,detail:true},[0,0],[4,0],x=>x>3?NaN:x)
  assert.equal(draws,0)
  assert.ok(inHillsideAccess(0,1,[0,0],[4,0]))
  assert.ok(!inHillsideAccess(-2,0,[0,0],[4,0]))
  assert.ok(!inHillsideAccess(4,1.6,[0,0],[4,0]))
})

for(const grade of [-.31,.05,.31])test('Crossfall, steps and handrail continuity at grade '+grade,()=>{
  const ground=(x,z)=>grade*x-.12*z
  const {panels,run}=hillsideAccessLayout([0,0],[10,0],ground)
  for(const [i,p] of panels.entries()){
    assert.equal(p.steep,Math.abs(grade)>.15)
    almost(p.top[1]-p.top[0],p.steep?0:run*grade)
    for(const t of [0,.25,.5,.75,1])for(const side of [-1,1]){
      const level=ground((i+t)*run,-side*width/2)
      assert.ok(level+.0549<=p.top[0]+t*(p.top[1]-p.top[0]))
      assert.ok(level-.1099>=p.bottom[side<0?0:1])
    }
  }
  const faces=[],posts=[],spans=[],trim=[]
  const beam=(a,b)=>{if(a[0]===b[0])posts.push([a,b]);else spans.push([a,b])}
  buildHillsideAccess({beam,face:q=>faces.push(q),detail:true},[0,0],[10,0],ground,trim)
  const normals=faces.map(([a,b,c])=>new Vector3(...b).sub(new Vector3(...a)).cross(new Vector3(...c).sub(new Vector3(...a))).normalize())
  assert.equal(normals.filter(n=>n.y>.9).length,panels.length)
  assert.equal(normals.filter(n=>n.x*Math.sign(grade)<-.99).length,panels[0].steep?panels.length:1)
  assert.equal(posts.length,spans.length+2)
  for(const [[x,y,z]] of posts)almost(y,ground(x,z)-.11)
  for(const [x,y,z] of spans.flat())assert.ok(posts.some(([,b])=>b[0]===x&&b[2]===z&&Math.abs(b[1]-y-.02)<1e-6))
  assert.ok(trim.length>=4*spans.length)
})

const down=new Raycaster(new Vector3(),new Vector3(0,-1,0))
function height(meshes,x,z){
  down.ray.origin.set(x,120,z)
  const hit=down.intersectObjects(meshes,false)[0]
  assert.ok(hit,'Missing surface at '+x+', '+z)
  return hit.point.y
}

for(const quality of [.7,1.25])test('Corkscrew corridor, footprint and grouped LOD at quality '+quality,()=>{
  const scene=new Scene(),ground=(x,z)=>.26*((x-start[0])*dx+(z-start[1])*dz)/length
  addLagunaDetails(scene,path,{quality})
  const footprint=scene.userData.circuitFootprints.find(([x,z])=>Math.hypot(x-(start[0]+end[0])/2,z-(start[1]+end[1])/2)<.001)
  assert.ok(footprint)
  almost(footprint[2],dz/length);almost(footprint[3],dx/length)
  almost(footprint[4],width/2+1);almost(footprint[5],length/2+1)
  scene.userData.fitWoodlandRoots(ground)
  scene.updateMatrixWorld(true)
  assert.equal(scene.children.filter(mesh=>mesh.name.endsWith('-hillside')).length,4)
  const mesh=scene.getObjectByName('laguna-corkscrew-hillside')
  const {x,z}=mesh.position,geometry=mesh.geometry,full=geometry.index.count
  const {panels,at}=hillsideAccessLayout(start,end,ground)
  for(const d of [0,200,125]){
    scene.userData.update({x:x+d,z})
    if(quality>.8){
      if(d===200)assert.ok(geometry.drawRange.count<full)
      else assert.equal(geometry.drawRange.count,full)
    }else assert.ok(!mesh.userData.crowdDetailIndices)
    for(const p of panels)for(const u of [-.69,0,.69])almost(height([mesh],...at((p.s0+p.s1)/2,u)),p.top[0],.001)
    const first=panels[0]
    const mark=height([mesh],...at(.02/length,0))-first.top[0]
    almost(mark,quality>.8&&d<150?.006:0,.001)
  }
  scene.traverse(mesh=>mesh.geometry?.dispose())
  mesh.material.dispose()
})

// Optional full scene. Canvas calls are inert, all intersection tests use the
// game's CPU-side mesh buffers. No rendering or screenshot capture is needed.
if(process.argv.includes('--terrain'))test('Live terrain banks and woodland leave the walking surface clear',async()=>{
  const noop=()=>{},gradient=()=>({addColorStop:noop})
  const blank=(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)})
  globalThis.document={createElement:()=>({getContext:()=>new Proxy({createLinearGradient:gradient,
    createRadialGradient:gradient,createImageData:blank,getImageData:(x,z,w,h)=>blank(w,h),measureText:()=>({width:21})},
    {get:(target,key)=>target[key]??noop})})}
  const {racetrack}=await import('./world.js')
  const quality=process.argv.includes('--high')?2:.8,wet=process.argv.includes('--wet')
  const scene=racetrack(path,{quality,wet}),banks=[],matrix=new Matrix4(),root=new Vector3()
  try{
    scene.updateMatrixWorld(true)
    const mesh=scene.getObjectByName('laguna-corkscrew-hillside')
    let trees=0
    scene.traverse(item=>{
      if(item.name==='terrain-tile'||item.name.startsWith('laguna-bank-')){
        item.material.side=DoubleSide
        banks.push(item)
      }
      if(item.isInstancedMesh&&(item.geometry.userData.woodland||item.name==='terrain-woodland')){
        for(let i=0;i<item.count;i++){
          trees++
          item.getMatrixAt(i,matrix)
          root.setFromMatrixPosition(matrix).applyMatrix4(item.matrixWorld)
          assert.ok(!inHillsideAccess(root.x,root.z,start,end,.1),'Trunk in path at '+root.x+', '+root.z)
        }
      }
    })
    assert.ok(trees>0&&banks.some(item=>item.name==='laguna-bank--1')&&banks.some(item=>item.name==='terrain-tile'))
    const {at,panels}=hillsideAccessLayout(start,end,()=>0)
    let clearance=Infinity,steps=0,last
    for(const p of panels){
      for(const t of [.1,.5,.9])for(const u of [-.72,-.35,0,.35,.72]){
        const mark=at(p.s0+(p.s1-p.s0)*t,u)
        const delta=height([mesh],...mark)-height(banks,...mark)
        clearance=Math.min(clearance,delta)
        assert.ok(delta>0&&delta<.85,'Unexpected deck clearance '+delta)
      }
      const entrance=height([mesh],...at(p.s0+.005/length,0))
      if(Math.abs(entrance-last)>.045)steps++
      last=height([mesh],...at(p.s1-.005/length,0))
    }
    console.log({quality,wet,trees,panels:panels.length,steps,clearance})
    assert.ok(steps>0)
  }finally{scene.userData.dispose()}
})
