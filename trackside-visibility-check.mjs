import assert from 'node:assert/strict'
import {Box3,Frustum,Matrix4,PerspectiveCamera,Scene,Texture,WebGLCoordinateSystem,WebGPUCoordinateSystem} from 'three'
import {cars,route,tracks} from './catalog.js'
import {hasCatchFence,pitBounds,railInset,roadHeight} from './surface.js'

const noop=()=>{},gradient=()=>({addColorStop:noop})
const blank=(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)})
const context=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,createImageData:blank,
  measureText:()=>({width:21}),getImageData:(x,y,w,h)=>blank(w,h)},{get:(target,key)=>target[key]??noop})
globalThis.document={createElement:()=>({getContext:()=>context})}
const {racetrack}=await import('./world.js')
const {woodland}=await import('./woodland.js')
const {trackside}=await import('./trackside.js')

// Moving the same stand of trees must change its growth pattern without
// advancing the seed or relocating measured trees. Rain changes colour only.
function sampleGrove(dx,wet){
  const track=tracks.find(t=>t.id==='BE'),trees=[]
  const plant=(geo,mat,row,side,y,z,width,height,depth,color,yaw)=>{
    trees.push({width,height,yaw,tint:color.toArray()})
  }
  const grove=woodland(track,track.width+5.52,plant,()=>true,wet)
  const row={x:dx,y:1,z:12,width:track.width,rx:1,rz:0,grade:.062,bank:0}
  grove.plant(row,1,35,{kind:1,station:70,height:14})
  for(let i=0;i<96;i++){
    row.z+=5
    grove.plant(row,1,35)
  }
  grove.dispose()
  return trees
}
const day=sampleGrove(0,false),cloud=sampleGrove(0,true),shift=sampleGrove(73,false)
assert.equal(day.length,97)
assert.deepEqual(day[0],cloud[0]);assert.deepEqual(day[0],shift[0])
let darker=0,lighter=0,shorter=0,taller=0
for(let i=1;i<day.length;i++){
  const tree=day[i],other=shift[i],wet=cloud[i]
  assert.equal(tree.yaw,other.yaw);assert.equal(tree.width,other.width)
  assert.equal(tree.height,wet.height);assert.equal(tree.width,wet.width)
  for(const a of [tree,other,wet])assert.ok(a.tint.every(c=>c>.2&&c<1.6))
  if(tree.tint[1]>wet.tint[1])darker++
  if(tree.tint[1]<wet.tint[1])lighter++
  if(tree.height<other.height*.95)shorter++
  if(tree.height>other.height*1.05)taller++
}
assert.ok(Math.min(darker,lighter,shorter,taller)>10)
console.log({darker,lighter,shorter,taller})

// The middle LOD owns only its index. Each leaf keeps the same four outer
// vertices and the fading projected quad remains exactly the last two faces.
{
  const track=tracks.find(t=>t.id==='DE2'),species=new Set(),row={x:0,y:1,z:12,width:track.width,rx:1,rz:0,grade:0,bank:0}
  const grove=woodland(track,track.width+5.52,geo=>species.add(geo),()=>true)
  for(let kind=0;kind<7;kind++)grove.plant(row,1,36,{kind,height:11,station:kind+1})
  let slots=0,bytes=0,released=0
  assert.equal(species.size,7)
  for(const model of species){
    const near=model.userData.near,mid=near.userData.grove
    if(!near.attributes.hasProjection.array[0]){assert.ok(!mid);continue}
    slots++
    for(const [key,buffer] of Object.entries(near.attributes))assert.equal(mid.attributes[key],buffer)
    const indices=mid.index.array,used=new Set(indices)
    assert.ok(indices.length<near.index.count*.55)
    assert.equal(indices.length%3,0)
    assert.ok(indices.every(n=>n<mid.attributes.position.count))
    assert.deepEqual(indices.slice(-6),near.index.array.slice(-6))
    const uv=near.attributes.uv
    let leaves=0
    for(let i=0;i<uv.count;i++){
      if(uv.getX(i)<.25||uv.getY(i)<.5)continue
      // Keep the bottom and top of every folded leaf spray.
      if(uv.getY(i)<.6||uv.getY(i)>.95){assert.ok(used.has(i));leaves++}
    }
    assert.ok(leaves>100)
    bytes+=indices.byteLength
    mid.addEventListener('dispose',()=>released++)
  }
  grove.dispose();grove.dispose()
  assert.equal(slots,4);assert.equal(released,slots)
  console.log({slots,bytes,released})
}

const camera=new PerspectiveCamera(52,16/9,.1,2600),clip=new Matrix4(),view=new Frustum()
const renderer={backend:{instanceRanges:true},shadowMap:{enabled:false}}
const worldBox=new Box3(),pose=new Matrix4()
let initial=0,drawn=0,culled=0,visible=0,folded=0,simplified=0
function verify(path,settings){
  const {track,get,count,step}=path,glen=track.id==='US5'
  const scene=racetrack(path,settings)
  const rows=(glen?['glen-fence-joints','glen-open-joints']:['trackside-rail-joints']).map(name=>scene.getObjectByName(name))
  const buffers=rows.map(mesh=>mesh.instanceMatrix.data)
  for(const row of rows)row.geometry.computeBoundingBox()
  const trees=scene.children.filter(mesh=>mesh.isInstancedMesh&&mesh.geometry.userData.woodland&&mesh.geometry.userData.near?.attributes.hasProjection?.array[0]===1)
  const forms=new Map(trees.map(tree=>[tree,tree.geometry.userData.near]))
  const stride=Math.round(6/step),reach=settings.quality===2?13:8
  const before=glen?pitBounds.US5[0]+11:345,after=glen?pitBounds.US5[1]+29:345
  const sim={path,settings,car:cars[15],clock:0,side:0,speed:48,rivals:[],started:true,lap:1,valid:true}
  for(let sample=-1;sample<=65;sample++){
    const index=Math.floor(sample*count/64),road=get(index),progress=index*step
    Object.assign(sim,{index,road,progress,x:road.x,y:road.y,z:road.z,yaw:road.yaw,clock:sample+1})
    if(sample===-1)scene.userData.resetTrackSignal(sim)
    scene.userData.update(sim);scene.updateMatrixWorld(true)
    const center=Math.round(((progress%track.length+track.length)%track.length)/step/stride)
    const sizes=rows.map(()=>0)
    for(let j=center-reach;j<=center+reach;j++){
      const d=j*stride*step
      if(d<after||d>track.length-before||track.id==='MC'&&d>=1564&&d<=1828)continue
      for(const sign of [-1,1]){
        const high=hasCatchFence(track.id,d,sign)&&(!glen||hasCatchFence(track.id,d-step*.5,sign))
        if(!high&&!glen)continue
        const row=get(j*stride),side=sign*(row.width+5.52-railInset(row,sign))
        const group=Number(!high)
        rows[group].getMatrixAt(sizes[group]++,pose)
        const e=pose.elements
        assert.ok(Math.hypot(e[12]-row.x-row.rx*side,e[13]-roadHeight(row,side,track.width+5.52),e[14]-row.z-row.rz*side)<.001)
      }
    }
    for(const tree of trees){
      const detailed=forms.get(tree)
      if(tree.geometry===detailed){folded++;continue}
      const mid=tree.geometry===detailed.userData.grove
      if(mid)simplified++
      const a=tree.instanceMatrix.array
      for(let i=12;i<a.length;i+=16){
        const distance=(a[i]-road.x)**2+(a[i+2]-road.z)**2
        assert.ok(distance>=52**2,'a close tree lost its full form')
        assert.ok(mid||distance>=115**2,'a blended tree lost its branch geometry')
      }
    }
    for(const sign of [-1,1]){
      camera.coordinateSystem=sign===1?WebGPUCoordinateSystem:WebGLCoordinateSystem
      camera.updateProjectionMatrix()
      const target=get(index+sign*8)
      camera.position.set(road.x,road.y+1.1,road.z);camera.lookAt(target.x,target.y+1.1,target.z);camera.updateMatrixWorld(true)
      view.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),camera.coordinateSystem)
      scene.onBeforeRender(renderer,scene,camera)
      rows.forEach((mesh,k)=>{
        const old=mesh.instanceMatrix,count=mesh.count,geometry=mesh.geometry
        assert.equal(count,sizes[k]);assert.equal(old.data,buffers[k]);assert.equal(old.data.version,0)
        if(!count)return
        const hits=[]
        for(let i=0;i<count;i++){
          mesh.getMatrixAt(i,pose)
          if(view.intersectsBox(worldBox.copy(geometry.boundingBox).applyMatrix4(pose)))hits.push(i)
        }
        mesh.onBeforeRender(renderer,scene,camera,geometry,mesh.material)
        const first=(mesh.instanceMatrix.offset-old.offset)/16
        initial+=count;drawn+=mesh.count
        for(const i of hits)assert.ok(i>=first&&i<first+mesh.count,'clipped rail inside camera')
        mesh.onAfterRender(renderer,scene,camera,geometry,mesh.material)
        assert.equal(mesh.count,count);assert.equal(mesh.instanceMatrix,old)
      })
      scene.onAfterRender(renderer,scene,camera)
    }
    for(const tree of trees)if(tree.visible){
      if(tree.geometry.userData.near)culled++
      else visible++
    }
  }
  scene.userData.dispose?.()
}
for(const [id,quality,wet] of [['JP',2,false],['US5',1,true],['MC',2,false]]){
  verify(route(tracks.find(track=>track.id===id)),{quality,wet,race:false})
}
assert.ok(initial>5000&&drawn<initial*.65&&visible&&culled&&folded&&simplified)
console.log({initial,drawn,visible,culled,folded,simplified})

{
  const path=route(tracks.find(t=>t.id==='CN')),scene=racetrack(path,{quality:2,race:false})
  const pieces=[],wings=[],pose=new Matrix4(),bounds=new Box3()
  for(const mesh of scene.children){
    const slots=mesh.userData.photoInstances
    if(!mesh.userData.photoArchitecture||!slots)continue
    assert.equal(new Set(slots).size,slots.length)
    mesh.geometry.computeBoundingBox()
    for(const i of slots){
      assert.ok(i>=0&&i<mesh.instanceMatrix.count)
      mesh.getMatrixAt(i,pose)
      bounds.copy(mesh.geometry.boundingBox).applyMatrix4(pose)
      if(mesh.geometry.type==='BufferGeometry'){
        wings.push(pose.clone().invert());assert.ok(bounds.min.y>20)
      }
      pieces.push([pose.clone(),mesh.geometry.boundingBox])
    }
  }
  assert.equal(wings.length,2);assert.equal(pieces.length,890)
  const lane=new Box3()
  lane.min.set(-path.track.width,-1,-15);lane.max.set(path.track.width,6,15)
  for(const bridge of wings){
    let roof=0
    for(const [matrix,box] of pieces){
      bounds.copy(box).applyMatrix4(pose.multiplyMatrices(bridge,matrix))
      assert.ok(!lane.intersectsBox(bounds),'gallery intrudes into the racing lane')
      if(bounds.min.x<0&&bounds.max.x>0&&bounds.min.z<0&&bounds.max.z>0&&bounds.min.y>14)roof++
    }
    assert.ok(roof>=4,'clear lane is covered by a bridge')
  }
  scene.userData.dispose?.()
}

for(const [id,name] of [['US9','laguna-tire-wall'],['NL','zandvoort-tire-wall']]){
  const scene=new Scene(),path=route(tracks.find(t=>t.id===id)),settings={quality:2,wet:true}
  const boards=Array.from({length:3},()=>new Texture())
  trackside(scene,path,settings,boards)
  const wall=scene.getObjectByName(name),{center,radius}=wall.boundingSphere
  const {geometry,material,count}=wall
  const sim={path,settings,car:cars[15],index:0,progress:0,road:path.get(0),clock:0,speed:35,side:0,rivals:[]}
  for(const range of [10,140,250,140,10]){
    scene.userData.update({...sim,x:center.x+radius+range,y:center.y,z:center.z})
    assert.equal(wall.count,count)
    assert.equal(wall.geometry===geometry,range===10)
    assert.equal(wall.material===material,range<250)
    if(range===140)assert.ok(wall.geometry.index.count<geometry.index.count*.3&&wall.geometry.attributes.uv)
  }
  scene.userData.dispose?.()
  for(const board of boards)board.dispose()
}
