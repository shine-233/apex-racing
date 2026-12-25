const assert=require('node:assert/strict')

const banksOnly=process.argv.includes('--banks')
const meadowDrive=process.argv.includes('--meadow-drive')
const forestEdge=process.argv.includes('--forest-edge')
const driving=meadowDrive||forestEdge
const seamsOnly=process.argv.includes('--seams')
const geometryOnly=seamsOnly||process.argv.includes('--geometry')
const bundle=geometryOnly?null:require('esbuild').buildSync({
  stdin:{contents:`${banksOnly||driving?"export {racetrack} from './world.js';":''}${driving?"export {Drive} from './drive.js';export {cars} from './catalog.js';":''}export {terrain} from './terrain.js';export {tracks,route} from './catalog.js';export {rainfallWind} from './weather-cover.js';export {roadHeight} from './surface.js';export {dispose} from './models.js';export {Scene,Vector3,FogExp2,PerspectiveCamera,OrthographicCamera,WebGLRenderer,HemisphereLight,DirectionalLight} from 'three'`,resolveDir:__dirname},
  bundle:true,write:false,format:'iife',globalName:'environment',target:'es2022'
})

function measure({id,wet,quality,gpu,offline},environment=globalThis.environment){
  const {terrain,tracks,route,dispose,Scene,Vector3,FogExp2}=environment
  const path=route(tracks.find(track=>track.id===id)),scene=new Scene(),start=path.get(0)
  scene.fog=new FogExp2(wet?0x899ca9:0x9bb0c2,wet?.0041:.00217)
  scene.userData.sunOffset=new Vector3(75*start.rx+31*start.rz,51,75*start.rz-31*start.rx)
  let groundAt
  scene.userData.fitWoodlandRoots=sample=>{groundAt=sample}
  terrain(scene,path,{wet,quality,reflections:true})
  const meshes=[],geometry=new Set(),material=new Set(),buffers=new Set(),instances=new Set()
  const tiles=[],boxes=new Set(),leaves=new Set(),paint=new Set(),stones=new Set()
  const record={id,wet,quality,triangles:0,instances:0,vehicles:0,wheels:0,contactError:0,woodland:0,understory:0}
  if(id==='US5')record.campers=[0,0]
  record.foothills=0;record.rootGap=0;record.understoryGap=0
  const banks=new Map(),period=Math.round(path.count*path.step/12)
  record.cuttings={rows:0,segments:0,borders:0,heightError:0,oldError:0,maxWidthRate:0,maxTintRate:0}
  const bytes=set=>Array.from(set).reduce((sum,buffer)=>sum+buffer.byteLength,0)
  scene.traverse(mesh=>{
    if(!mesh.isMesh)return
    meshes.push(mesh)
    const shape=mesh.geometry,finish=mesh.material
    geometry.add(shape);material.add(finish)
    for(const attribute of Object.values(shape.attributes))buffers.add(attribute.array.buffer)
    if(shape.index)buffers.add(shape.index.array.buffer)
    const count=mesh.isInstancedMesh?mesh.count:1
    record.triangles+=(shape.index??shape.attributes.position).count*count/3
    if(mesh.isInstancedMesh){
      record.instances+=count
      instances.add(mesh.instanceMatrix.array.buffer)
      if(mesh.instanceColor)instances.add(mesh.instanceColor.array.buffer)
      if(!mesh.instanceMatrix.array.every(Number.isFinite))throw Error(id+' non-finite matrix')
      if(id==='US5'&&shape.type==='BoxGeometry'){
        const values=mesh.instanceMatrix.array
        for(let base=0;base<values.length;base+=16){
          const across=values[base+12]-694,along=values[base+14]-1234
          if(Math.abs(across)>54||Math.abs(along)>22)continue
          const size=offset=>Math.hypot(values[base+offset],values[base+offset+1],values[base+offset+2])
          if(Math.abs(size(0)-2.46)<.001&&Math.abs(size(4)-2.48)<.001&&Math.abs(size(8)-6.52)<.001)record.campers[along<0?0:1]++
        }
      }
    }
    if(mesh.name==='parking-shells'){
      record.vehicles+=count
      if(id==='US9')for(let offset=14;offset<mesh.instanceMatrix.array.length;offset+=16){
        if(Math.abs(mesh.instanceMatrix.array[offset]-46)<6.1)throw Error('Wolf Hill cross aisle blocked')
      }
    }
    if(mesh.name==='parking-wheels'){
      record.wheels+=count
      if(shape.index.count!==192||!shape.attributes.color||mesh.instanceColor)throw Error('Wheel and hub geometry')
      const matrices=mesh.instanceMatrix.array
      for(let offset=0;offset<matrices.length;offset+=16){
        const east=matrices[offset+12]-.33*matrices[offset+4]
        const level=matrices[offset+13]-.33*matrices[offset+5]
        const south=matrices[offset+14]-.33*matrices[offset+6]
        record.contactError=Math.max(record.contactError,Math.abs(level-groundAt(east,south)))
      }
    }
    if(mesh.name==='terrain-woodland'||mesh.name==='terrain-understory'){
      const canopy=mesh.name==='terrain-woodland',key=canopy?'rootGap':'understoryGap'
      if(canopy)record.woodland+=count
      else record.understory+=count
      const axes=mesh.instanceMatrix.array
      for(let base=0;base<axes.length;base+=16){
        const segments=Math.max(2,Math.ceil(Math.hypot(axes[base],axes[base+2])/.25))
        for(let index=0;index<=segments;index++){
          const fraction=index/segments-.5
          const ground=groundAt(axes[base+12]+axes[base]*fraction,axes[base+14]+axes[base+2]*fraction)
          const bottom=axes[base+13]-axes[base+5]*.5+axes[base+1]*fraction
          record[key]=Math.max(record[key],bottom-ground)
        }
      }
    }
    if(mesh.name==='terrain-foothills'){
      const {position,color}=shape.attributes,columns=quality>.8?576:288,rows=quality>.8?28:15
      if(position.count!==columns*(rows+1)||shape.index.count!==columns*rows*6)throw Error(id+' foothill grid')
      if(!position.array.every(Number.isFinite)||!color.array.every(value=>Number.isFinite(value)&&value>=0))throw Error(id+' foothill attributes')
      for(let row=1;row<=rows;row++){
        const offset=(row-1)*6,peer=(columns-1)*(rows+1)+row
        if(shape.index.array[offset]!==row||shape.index.array[offset+2]!==peer)throw Error(id+' open horizon')
      }
      for(let column=0;column<columns;column++){
        const first=column*(rows+1),last=(column+1)%columns*(rows+1)
        for(let tick=0;tick<=16;tick++){
          const read=axis=>(axis.call(position,first)*(16-tick)+axis.call(position,last)*tick)/16
          const cover=groundAt(read(position.getX),read(position.getZ))-read(position.getY)
          if(!(cover>.175))throw Error(id+' foothill seam '+cover)
        }
      }
      record.foothills+=position.count
    }
    if(mesh.name==='terrain-tile')tiles.push(shape)
    if(mesh.name==='terrain-cutting'){
      const {position,uv,normal}=shape.attributes,stats=record.cuttings
      stats.segments+=shape.index.count/24
      stats.rows+=position.count/5
      const tint=shape.attributes.color
      for(let corner=0;corner<shape.index.count;corner+=24){
        const row=shape.index.array[corner],next=row+5
        const deltaWidth=12*Math.abs(uv.getX(next+2)-uv.getX(row+2))
        const deltaTint=Math.abs(tint.getX(next)-tint.getX(row))/Math.max(.0001,tint.getX(row))
        stats.maxWidthRate=Math.max(stats.maxWidthRate,deltaWidth/path.step)
        stats.maxTintRate=Math.max(stats.maxTintRate,deltaTint/path.step)
      }
      for(let row=0;row<position.count;row+=5){
        const index=Math.round(uv.getY(row)*path.count/period)%path.count,point=path.get(index)
        const east=position.getX(row)-point.x,south=position.getZ(row)-point.z
        const span=east*point.rx+south*point.rz,side=Math.sign(span),wall=path.track.width+5.52
        const height=environment.roadHeight(point,span,wall)-3.82
        stats.heightError=Math.max(stats.heightError,Math.abs(position.getY(row)-height))
        stats.oldError=Math.max(stats.oldError,Math.abs(height-(point.y-side*wall*point.bank-3.82)))
        const key=index*2+(side>0?1:0),peer=banks.get(key)
        if(peer){
          stats.borders++
          for(const name of ['position','normal','color'])for(let offset=0;offset<15;offset++){
            const current=shape.attributes[name].array[row*3+offset]
            if(current!==peer.shape.attributes[name].array[peer.row*3+offset])throw Error(id+' discontinuity in '+name)
          }
        }
        banks.set(key,{row,shape})
        for(let offset=0;offset<5;offset++){
          const length=Math.hypot(normal.getX(row+offset),normal.getY(row+offset),normal.getZ(row+offset))
          if(!(Math.abs(1-length)<.0001))throw Error(id+' invalid cutting normal')
        }
      }
    }
    if(shape.type==='BoxGeometry')boxes.add(shape)
    if(shape.type==='DodecahedronGeometry')stones.add(shape)
    if(shape.type==='PlaneGeometry'&&shape.parameters.widthSegments===2&&shape.parameters.heightSegments===2)leaves.add(shape)
    if(mesh.isInstancedMesh&&finish.isMeshLambertMaterial&&!finish.map&&!finish.vertexColors&&finish.side===0&&mesh.name!=='parking-shells')paint.add(finish)
  })
  if(!tiles.length)throw Error(id+' missing terrain')
  const {shoreWet,position:ground}=tiles[0].attributes
  if(!!shoreWet!==(quality>.8&&id!=='US8'))throw Error(id+' unexpected shoreline data')
  if(shoreWet){
    if(!shoreWet.normalized||shoreWet.itemSize!==2)throw Error(id+' invalid shoreline encoding')
    record.shore={submerged:0,exposed:0}
    for(let index=0;index<shoreWet.count;index++){
      if(shoreWet.getX(index)<.05)continue
      const progress=Math.max(0,Math.min(1,(ground.getZ(index)+378)/30))
      const datum=id==='US9'?(wet?-8.8:-9.6):-35.8+3.9*progress*progress*(3-2*progress)+(wet?.62:0)
      const rise=shoreWet.getY(index)*32767/512
      if(Math.abs(rise-ground.getY(index)+datum)>.001)throw Error(id+' shoreline datum mismatch')
      if(rise<-.02)record.shore.submerged++
      if(rise>.02&&rise<.55)record.shore.exposed++
    }
    if(!record.shore.exposed||!record.shore.submerged)throw Error(id+' missing shoreline transition')
  }
  const used=new Uint8Array(tiles[0].attributes.position.count)
  for(const tile of tiles)for(const index of tile.index.array){
    if(index>=used.length)throw Error(id+' invalid terrain index')
    used[index]=1
  }
  if(used.includes(0))throw Error(id+' unreferenced terrain vertices')
  if(id!=='US8'){
    const pitch=quality>.8?2:3,edges=new Map(),seam=new Set()
    for(const tile of tiles){
      const indices=tile.index.array
      for(let index=0;index<indices.length;index+=3){
        for(let corner=0;corner<3;corner++){
          const first=indices[index+corner],last=indices[index+(corner+1)%3]
          const east=ground.getX(first)-ground.getX(last),south=ground.getZ(first)-ground.getZ(last)
          if(Math.abs(Math.hypot(east,south)-pitch)>.001)continue
          const key=Math.min(first,last)*ground.count+Math.max(first,last)
          edges.set(key,(edges.get(key)??0)+1)
          const third=indices[index+(corner+2)%3]
          const area=Math.abs(east*(ground.getZ(third)-ground.getZ(first))-south*(ground.getX(third)-ground.getX(first)))
          if(area>pitch*pitch*2)seam.add(key)
        }
      }
    }
    if(!seam.size||[...edges.values()].some(count=>count!==2))throw Error(id+' open or overlapping wetland edge')
    record.shoreEdges=seam.size
    for(const key of seam){
      const index=Math.floor(key/ground.count)
      if(Math.abs(ground.getY(index)-groundAt(ground.getX(index),ground.getZ(index)))>.001)throw Error(id+' disconnected wetland')
    }
  }
  record.terrainVertices=used.length
  for(const tile of tiles)for(const [name,attribute] of Object.entries(tiles[0].attributes)){
    if(tile.attributes[name]!==attribute)throw Error(id+' copied terrain '+name)
  }
  const visible=[]
  const stride=wet?320:480,reach=wet?540:960
  record.earlyCulls=0
  for(const mesh of meshes){
    if(mesh.name!=='terrain-tile')continue
    const {boundingBox,index}=mesh.geometry,corner=index.array[0]
    const east=(Math.floor(ground.getX(corner)/stride)+.5)*stride
    const south=(Math.floor(ground.getZ(corner)/stride)+.5)*stride
    const dx=(east-boundingBox.min.x>boundingBox.max.x-east?boundingBox.min.x:boundingBox.max.x)-east
    const dz=(south-boundingBox.min.z>boundingBox.max.z-south?boundingBox.min.z:boundingBox.max.z)-south
    const radius=Math.hypot(dx,dz)
    if(radius+15<=stride*.71)continue
    record.earlyCulls++
    for(const advance of [100,15,-.1]){
      const offset=1+(reach+advance)/radius
      scene.userData.update({x:east+dx*offset,y:0,z:south+dz*offset,clock:0})
    }
    if(!mesh.parent.visible)throw Error(id+' tile hidden inside draw range')
  }
  let renderer,camera
  if(gpu){
    renderer=window.terrainRenderer??=new environment.WebGLRenderer({antialias:false})
    renderer.setSize(360,202)
    camera=new environment.PerspectiveCamera(68,360/202,.1,3100)
    scene.add(new environment.HemisphereLight(0xf0f8ff,0x65603d,2))
    record.drawCalls=[]
    record.drawTriangles=[]
  }
  for(let sample=0;sample<24;sample++){
    const index=Math.floor(path.count*sample/24),point=path.get(index)
    scene.userData.update({...point,clock:sample})
    if(renderer&&sample%6===0){
      camera.position.set(point.x,point.y+12,point.z)
      const target=path.get(index+Math.round(73/path.step))
      camera.lookAt(target.x,target.y,target.z)
      renderer.render(scene,camera)
      record.drawCalls.push(renderer.info.render.calls)
      record.drawTriangles.push(renderer.info.render.triangles)
    }
    let batches=0
    scene.traverseVisible(mesh=>{if(mesh.isMesh)batches++})
    visible.push(batches)
  }
  if(id==='US9'&&renderer){
    const survey=new environment.OrthographicCamera(-9,9,5.05,-5.05,.1,100)
    survey.position.set(245,groundAt(245,24.5)+25,24.5)
    survey.up.set(0,0,-1);survey.lookAt(245,groundAt(245,24.5),24.5)
    scene.userData.update(survey.position)
    for(const mesh of meshes)mesh.visible=mesh.name==='terrain-tile'
    renderer.render(scene,survey)
    const context=renderer.getContext(),pixels=new Uint8Array(360*4)
    context.readPixels(0,101,360,1,context.RGBA,context.UNSIGNED_BYTE,pixels)
    let stripes=0
    for(let offset=4;offset<pixels.length;offset+=4)if(pixels[offset+1]-pixels[offset-3]>30)stripes++
    if(stripes<5)throw Error('Wolf Hill stall lines missing, found '+stripes)
  }
  scene.userData.update({x:10000,y:0,z:10000,clock:25})
  scene.traverseVisible(mesh=>{
    if(mesh.name==='terrain-tile'||mesh.name==='terrain-woodland')throw Error(id+' distant terrain still active')
  })
  const pending=new Set([...geometry,...material,...meshes.filter(mesh=>mesh.isInstancedMesh)])
  if(renderer)record.resident={...renderer.info.memory}
  const uniformMaps=new Map()
  for(const finish of material){
    const key=finish.customProgramCacheKey()
    if(!key.includes('speedway-lots-')&&!key.includes('harbor-cross-flow-'))continue
    if(key.includes('harbor-cross-flow-')){
      const {image,generateMipmaps}=finish.bumpMap
      if(image.width!==512||image.height!==512||image.data?.length!==512*512||!generateMipmaps)throw Error(id+' wave texture dimensions')
      if(!offline&&(!image.data.some(value=>value>139)||!image.data.some(value=>value<118)))throw Error(id+' empty waves')
    }
    const shader={uniforms:{},vertexShader:'',fragmentShader:''}
    finish.onBeforeCompile(shader)
    for(const name of ['speedwayLots','basinHeights']){
      const map=shader.uniforms[name]?.value
      if(map){pending.add(map);uniformMaps.set(name,map)}
    }
  }
  const paving=uniformMaps.get('speedwayLots'),basin=uniformMaps.get('basinHeights')
  if(!paving||paving.image.width!==2048||paving.image.height!==2048)throw Error(id+' parking texture')
  if(id==='US9'&&!offline){
    const road=paving.image.getContext('2d').getImageData(1280+186,1024+46,207,1).data
    for(let channel=3;channel<road.length;channel+=4)if(road[channel]!==255)throw Error('Wolf Hill cross road gap')
  }
  if(!!basin!==(quality>.8&&id!=='US8'))throw Error(id+' reflection field')
  record.basinBytes=basin?.image.data.byteLength??0
  let releases=0
  for(const map of uniformMaps.values())map.addEventListener('dispose',()=>releases++)
  for(const item of pending)item.addEventListener('dispose',()=>pending.delete(item))
  scene.userData.dispose?.();dispose(scene)
  if(releases!==uniformMaps.size)throw Error(id+' texture disposal count '+releases)
  if(paving.image.width||paving.image.height)throw Error(id+' parking canvas retained')
  if(renderer){
    renderer.renderLists.dispose()
    record.remaining={...renderer.info.memory}
    if(renderer.getContext().getError()!==0)throw Error(id+' WebGL error')
  }
  return {...record,meshes:meshes.length,geometry:geometry.size,materials:material.size,tiles:tiles.length,
    boxes:boxes.size,leaves:leaves.size,paint:paint.size,stones:stones.size,unreleased:pending.size,
    geometryBytes:bytes(buffers),instanceBytes:bytes(instances),
    minVisible:Math.min(...visible),maxVisible:Math.max(...visible)}
}

function fittedBanks({wet,quality}){
  const {racetrack,tracks,route,dispose,Vector3}=environment
  const path=route(tracks.find(track=>track.id==='US9'))
  const scene=racetrack(path,{wet,quality,reflections:true,grid:false,line:false})
  const road={},edges=[],period=Math.round(path.count*path.step/12)
  scene.traverse(mesh=>{
    if(mesh.name.startsWith('laguna-bank-'))road[mesh.name.slice(12)]=mesh.geometry.attributes.position
    if(mesh.name==='terrain-cutting')edges.push(mesh.geometry.attributes)
  })
  const terrainPoint=new Vector3(),roadPoint=new Vector3(),toe=new Vector3()
  let adjusted=0,matched=0,error=0
  for(const side of [-1,1]){
    for(let index=0;index<path.count;index++){
      const bank=scene.userData.bankToe(path.get(index),side)
      if(!bank)continue
      adjusted++
      toe.set(bank.east,bank.height,bank.south)
      for(const row of [index*4+1,((index+path.count-1)%path.count)*4+3]){
        roadPoint.fromBufferAttribute(road[side],row)
        error=Math.max(error,roadPoint.distanceTo(toe))
      }
    }
  }
  for(const {position,uv} of edges)for(let row=0;row<position.count;row+=5){
    const index=Math.round(uv.getY(row)*path.count/period)%path.count,point=path.get(index)
    terrainPoint.fromBufferAttribute(position,row)
    const side=Math.sign((terrainPoint.x-point.x)*point.rx+(terrainPoint.z-point.z)*point.rz)
    if(scene.userData.bankToe(point,side))throw Error('Duplicate slope '+index)
    roadPoint.fromBufferAttribute(road[side],index*4+1)
    error=Math.max(error,roadPoint.distanceTo(terrainPoint))
    matched++
  }
  scene.userData.dispose?.();dispose(scene)
  return {wet,quality,adjusted,matched,error}
}

function foothillView({id,quality}){
  const {terrain,route,tracks,Scene,Vector3,FogExp2,WebGLRenderer,PerspectiveCamera,HemisphereLight,dispose}=environment
  const scene=new Scene(),path=route(tracks.find(track=>track.id===id))
  const renderer=window.terrainRenderer??=new WebGLRenderer({antialias:false}),width=320,height=180
  renderer.setSize(width,height)
  scene.fog=new FogExp2(0x9bb0c2,.00217)
  scene.userData.sunOffset=new Vector3(75,51,31)
  terrain(scene,path,{wet:false,quality,reflections:true})
  scene.add(new HemisphereLight(0xe1efff,0x887048,2))
  const hills=scene.getObjectByName('terrain-foothills'),camera=new PerspectiveCamera(32,width/height,.1,2600)
  const context=renderer.getContext(),frame=visible=>{
    hills.visible=visible
    renderer.render(scene,camera)
    const pixels=new Uint8Array(width*height*4)
    context.readPixels(0,0,width,height,context.RGBA,context.UNSIGNED_BYTE,pixels)
    return pixels
  }
  let affected=0,drift=0,views=0,roadPixels=0,roadViews=0
  for(let sample=0;sample<28;sample++){
    const driving=sample>=4,index=Math.round(path.count*(driving?(sample-4)/24:sample/4))
    const point=path.get(index),target=path.get(index+Math.round(74/path.step))
    const across=point.x-(id==='JP'?465:500),along=point.z-(id==='JP'?385:-225)
    camera.position.set(point.x,point.y+(driving?1.25:46),point.z)
    if(driving){
      camera.fov=58;camera.updateProjectionMatrix()
      camera.lookAt(target.x,target.y+1.25,target.z)
    }else camera.lookAt(point.x+across,point.y+(id==='AT'?72:12),point.z+along)
    scene.userData.update({...point,clock:2})
    const reference=frame(true),plain=frame(false),restored=frame(true)
    let changed=0
    for(let index=0;index<plain.length;index+=4){
      if(plain[index+1]!==reference[index+1])changed++
      if(restored[index+1]!==reference[index+1])drift++
    }
    if(driving){
      roadPixels+=changed
      if(changed>20)roadViews++
    }else{
      affected+=changed
      if(changed>20)views++
    }
  }
  scene.userData.dispose?.();dispose(scene)
  return {id,quality,affected,views,roadPixels,roadViews,drift}
}

function meadowRoute({id,wet,quality}){
  const {tracks,route,racetrack,WebGLRenderer,PerspectiveCamera,dispose,Drive,cars}=environment
  const path=route(tracks.find(track=>track.id===id)),settings={wet,quality,reflections:true,grid:false,line:false,race:false}
  const scene=racetrack(path,settings),sim=new Drive(path,cars[0],settings)
  const renderer=window.terrainRenderer??=new WebGLRenderer({antialias:false}),camera=new PerspectiveCamera(64,256/144,.1,2600)
  renderer.setSize(256,144)
  let maxVisible=0,total=0,draws=0
  scene.traverse(mesh=>{if(mesh.name==='terrain-understory')total+=mesh.count})
  for(let sample=0;sample<20;sample++){
    const index=Math.floor(path.count*sample/20),road=path.get(index),aim=path.get(index+30)
    Object.assign(sim,{road,index,x:road.x,y:road.y,z:road.z,yaw:road.yaw,progress:index*path.step,clock:sample})
    scene.userData.update(sim)
    let visible=0
    scene.traverseVisible(mesh=>{if(mesh.name==='terrain-understory')visible+=mesh.count})
    maxVisible=Math.max(maxVisible,visible)
    if(sample%5)continue
    camera.position.set(road.x,road.y+2,road.z);camera.lookAt(aim.x,aim.y,aim.z)
    renderer.render(scene,camera)
    if(renderer.info.render.calls>0)draws++
  }
  scene.userData.dispose?.();dispose(scene)
  return {id,wet,quality,maxVisible,total,draws}
}

function forestEdgeView({id,wet,farm,quality}){
  const {tracks,route,racetrack,Drive,cars,PerspectiveCamera,WebGLRenderer,dispose}=environment
  const path=route(tracks.find(track=>track.id===id)),settings={wet,quality,reflections:true,grid:false,line:false,race:false}
  const scene=racetrack(path,settings),sim=new Drive(path,cars[0],settings)
  const width=480,height=270,camera=new PerspectiveCamera(64,width/height,.1,2600)
  const renderer=window.terrainRenderer??=new WebGLRenderer({antialias:false}),context=renderer.getContext()
  renderer.setSize(width,height)
  const woods=[],hedges=[]
  scene.traverse(mesh=>{
    if(mesh.name==='terrain-woodland')woods.push(mesh)
    if(mesh.name==='terrain-field-hedges')hedges.push(mesh)
  })
  const probe={uniforms:{},vertexShader:'',fragmentShader:''}
  woods[0].material.onBeforeCompile(probe)
  const contrast=probe.uniforms.leafContrast,normal=contrast?.value
  const lowland=id==='JP'||id==='GB'
  if(lowland)scene.getObjectByName('terrain-tile').material.onBeforeCompile(probe)
  const hollow=probe.uniforms.hollowIntensity,moisture=hollow?.value
  const count=id==='FR3'?40:10
  const baseline=new Uint8Array(width*height*4),comparison=new Uint8Array(baseline.length)
  const instances=woods.reduce((sum,mesh)=>sum+mesh.count,0)
  const record={id,wet,quality,instances,woods:[],detail:[],hedges:[],raised:[],ground:[],damp:[],brush:[],drift:0}
  const tiles=[],brush=[]
  if(lowland)scene.traverse(mesh=>{
    if(mesh.name==='terrain-tile')tiles.push(mesh)
    if(mesh.name==='terrain-understory')brush.push(mesh)
  })
  function render(target){
    renderer.render(scene,camera)
    context.readPixels(0,0,width,height,context.RGBA,context.UNSIGNED_BYTE,target)
  }
  function difference(threshold){
    render(comparison)
    let pixels=0
    for(let offset=1;offset<baseline.length;offset+=4){
      if(Math.abs(baseline[offset]-comparison[offset])>threshold)pixels++
    }
    return pixels
  }
  function hide(meshes){
    const active=meshes.filter(mesh=>mesh.visible)
    for(const mesh of active)mesh.visible=false
    const pixels=difference(2)
    for(const mesh of active)mesh.visible=true
    return pixels
  }
  for(let sample=0;sample<count;sample++){
    const index=Math.floor(path.count*sample/count),road=path.get(index)
    Object.assign(sim,{road,index,x:road.x,y:road.y,z:road.z,yaw:road.yaw,progress:index*path.step,clock:sample*20/count})
    scene.userData.update(sim)
    for(const raised of farm&&sample%(count/10)===0?[false,true]:[false]){
      const aim=path.get(index+(raised?60:30))
      camera.position.set(road.x,road.y+(raised?135:2),road.z);camera.lookAt(aim.x,aim.y,aim.z)
      render(baseline)
      if(!raised){
        record.woods.push(hide(woods))
        if(lowland)record.ground.push(hide(tiles))
        if(brush.length)record.brush.push(hide(brush))
        if(hollow){
          hollow.value=0
          record.damp.push(difference(2))
          hollow.value=moisture
        }
        if(contrast){
          contrast.value=0
          record.detail.push(difference(2))
          contrast.value=normal
        }
      }
      if(farm)record[raised?'raised':'hedges'].push(hide(hedges))
      record.drift+=difference(0)
    }
  }
  scene.userData.dispose?.();dispose(scene)
  return record
}

function meadowView({id,wet,quality}){
  const {terrain,route,tracks,Scene,Vector3,FogExp2,WebGLRenderer,PerspectiveCamera,dispose,rainfallWind}=environment
  const scene=new Scene(),path=route(tracks.find(track=>track.id===id))
  const renderer=window.terrainRenderer??=new WebGLRenderer({antialias:false}),width=256,height=144
  renderer.setSize(width,height)
  scene.fog=new FogExp2(0x899ca9,.003)
  scene.userData.sunOffset=new Vector3(75,51,31)
  terrain(scene,path,{wet,quality,reflections:true})
  const patches=[],woods=[]
  scene.traverse(mesh=>{
    if(mesh.name==='terrain-understory')patches.push(mesh)
    else if(mesh.name==='terrain-woodland')woods.push(mesh)
    else if(mesh.isMesh)mesh.visible=false
  })
  const camera=new PerspectiveCamera(52,width/height,.1,550),context=renderer.getContext()
  let subject
  const frame=clock=>{
    scene.userData.update({...camera.position,clock})
    for(const mesh of patches)mesh.visible=mesh===subject
    for(const mesh of woods)mesh.visible=mesh===subject
    renderer.render(scene,camera)
    const pixels=new Uint8Array(width*height*4)
    context.readPixels(0,0,width,height,context.RGBA,context.UNSIGNED_BYTE,pixels)
    return pixels
  }
  const views=[]
  for(const height of id==='AT'||id==='JP'?[192,256,0]:id==='PT'?[256,0]:[192,0]){
    const patch=height?patches.find(mesh=>mesh.material.map.image.height===height):woods[0]
    subject=patch
    const point=new Vector3().fromArray(patch.instanceMatrix.array,12)
    if(height)camera.position.copy(point).add(new Vector3(1.5,1.7,4.5))
    else{
      const axes=patch.instanceMatrix.array
      camera.position.copy(point).addScaledVector(new Vector3(axes[8],0,axes[10]),axes[5]*1.2)
    }
    camera.lookAt(point)
    const initial=frame(1),motion=frame(1.8),{east,south}=rainfallWind
    let reversed,still,later
    try{
      rainfallWind.east=-east;rainfallWind.south=-south
      reversed=frame(1)
      rainfallWind.east=0;rainfallWind.south=0
      still=frame(1);later=frame(2)
    }finally{rainfallWind.east=east;rainfallWind.south=south}
    const reset=frame(1)
    let pixels=0,drift=0,windPixels=0,calmDrift=0
    for(let offset=0;offset<initial.length;offset+=4){
      if(initial[offset+1]!==motion[offset+1])pixels++
      if(initial[offset+1]!==reset[offset+1])drift++
      if(initial[offset+1]!==reversed[offset+1])windPixels++
      if(still[offset+1]!==later[offset+1])calmDrift++
    }
    views.push({height,pixels,drift,windPixels,calmDrift})
  }
  scene.userData.update({x:-5000,z:5000,clock:2})
  const distant=patches.filter(mesh=>mesh.visible).length
  scene.userData.dispose?.();dispose(scene)
  return {id,wet,quality,distant,views}
}

function creekView({id,wet,quality}){
  const {terrain,route,tracks,Scene,Vector3,FogExp2,WebGLRenderer,PerspectiveCamera,HemisphereLight,DirectionalLight,dispose}=environment
  const scene=new Scene(),path=route(tracks.find(track=>track.id===id))
  const renderer=window.terrainRenderer??=new WebGLRenderer({antialias:false}),width=288,height=162
  renderer.setSize(width,height)
  scene.fog=new FogExp2(0x899ca9,.003)
  scene.userData.sunOffset=new Vector3(75,51,31)
  terrain(scene,path,{wet,quality,reflections:quality>1.35})
  const river=id==='BE'?'eau-rouge':'lambro'
  const bank=scene.getObjectByName(river+'-bank'),stones=scene.getObjectByName(river+'-rocks')
  const positions=stones.instanceMatrix.array,point=new Vector3().fromArray(positions,Math.floor(stones.count*.39)*16+12)
  scene.traverse(mesh=>{if(mesh.isMesh)mesh.visible=mesh.name.startsWith(river+'-')})
  const camera=new PerspectiveCamera(53,width/height,.1,180)
  camera.position.copy(point).add(new Vector3(0,3.7,2.5));camera.lookAt(point)
  const sun=new DirectionalLight(0xffefd5,2.3)
  sun.position.copy(scene.userData.sunOffset)
  scene.add(sun,new HemisphereLight(0xe1efff,0x887048,1.2))
  scene.userData.update({...camera.position,clock:7})
  const context=renderer.getContext(),frame=()=>{
    renderer.render(scene,camera)
    const pixels=new Uint8Array(width*height*4)
    context.readPixels(0,0,width,height,context.RGBA,context.UNSIGNED_BYTE,pixels)
    return pixels
  }
  const reference=frame(),mask=bank.geometry.attributes.shoreWet
  const saved=mask.array.slice()
  mask.array.fill(0);mask.needsUpdate=true
  const dryBank=frame()
  mask.array.set(saved);mask.needsUpdate=true
  const wetStones=stones.material.onBeforeCompile,cacheKey=stones.material.customProgramCacheKey
  stones.material.onBeforeCompile=()=>{};stones.material.customProgramCacheKey=()=>'dry-creek-stones';stones.material.needsUpdate=true
  const dryStones=frame()
  stones.material.onBeforeCompile=wetStones;stones.material.customProgramCacheKey=cacheKey;stones.material.needsUpdate=true
  const restored=frame()
  const changed=sample=>{
    let count=0
    for(let offset=0;offset<sample.length;offset+=4){
      if(sample[offset]!==reference[offset]||sample[offset+1]!==reference[offset+1]||sample[offset+2]!==reference[offset+2])count++
    }
    return count
  }
  scene.userData.dispose?.();dispose(scene)
  return {id,wet,quality,bankPixels:changed(dryBank),rockPixels:changed(dryStones),drift:changed(restored)}
}

function harborView({wet,id,quality}){
  const {terrain,tracks,route,Scene,Vector3,FogExp2,PerspectiveCamera,WebGLRenderer,HemisphereLight,DirectionalLight,dispose}=environment
  const path=route(tracks.find(track=>track.id===id)),scene=new Scene()
  const width=384,height=216,renderer=window.terrainRenderer??=new WebGLRenderer({antialias:false})
  renderer.setSize(width,height)
  scene.fog=new FogExp2(wet?0x899ca9:0x9bb0c2,wet?.0041:.00217)
  scene.userData.sunOffset=new Vector3(75,51,31)
  terrain(scene,path,{wet,quality,reflections:true})
  const water=scene.getObjectByName('terrain-water'),level=water.geometry.attributes.position.getY(0)
  const pots=scene.getObjectByName('monaco-balcony-flowers'),mount=pots?.instanceMatrix.array.slice(0,16)
  const harborObjects=[]
  scene.traverse(mesh=>{
    if(!mesh.isMesh&&!mesh.isLine&&!mesh.isPoints)return
    if((id==='MC'||id==='SG')&&mesh.visible)harborObjects.push(mesh)
    mesh.visible=mesh===water
  })
  const camera=new PerspectiveCamera(45,width/height,.1,560)
  const [east,south]=id==='MC'?[352,103]:id==='SG'?[-870,525]:[-620,800]
  camera.position.set(east,level+4.6,south)
  camera.lookAt(east+15,level,south+4)
  const sun=new DirectionalLight(0xfff0d8,wet?1.2:3.1)
  sun.position.copy(scene.userData.sunOffset)
  scene.add(sun,new HemisphereLight(0xe1efff,0x887048,1.1))
  const context=renderer.getContext()
  const frame=clock=>{
    scene.userData.update({...camera.position,clock})
    renderer.render(scene,camera)
    const pixels=new Uint8Array(width*height*4)
    context.readPixels(0,0,width,height,context.RGBA,context.UNSIGNED_BYTE,pixels)
    if(context.getError()!==0)throw Error('Harbor WebGL error')
    return pixels
  }
  const detailed=frame(2),moved=frame(2.25),repeat=frame(2)
  const finish=water.material,compile=finish.onBeforeCompile,key=finish.customProgramCacheKey()
  const lanterns=scene.getObjectByName('hercules-lanterns')
  const {signalSide,position}=lanterns?.geometry.attributes??{}
  const signalSamples=[]
  for(const direction of id==='MC'?[-1,1]:[]){
    const center=new Vector3(),point=new Vector3()
    let count=0
    for(let site=0;site<position.count;site++)if(signalSide.getX(site)===direction){
      center.add(point.fromBufferAttribute(position,site));count++
    }
    center.divideScalar(count)
    const time=direction<0?.75:2.25,channel=direction<0?0:1
    water.visible=false;lanterns.visible=true
    camera.position.copy(center).add(new Vector3(-7.6,.31,2.7))
    camera.lookAt(center)
    const flash=frame(time),dark=frame(3-time),replay=frame(time)
    let bright=0,drift=0
    for(let offset=channel;offset<flash.length;offset+=4){
      if(flash[offset]-dark[offset]>24)bright++
      if(flash[offset]!==replay[offset])drift++
    }
    lanterns.visible=false;water.visible=true
    const target=center.clone().setY(2*level-center.y)
    const eye=center.clone().setY(level+5.5).add(new Vector3(-24,0,direction<0?-10:12))
    camera.position.copy(eye);camera.lookAt(target)
    signalSamples.push({bright,drift,eye,target,time,channel,lit:frame(time)})
  }
  finish.customProgramCacheKey=()=>`${key}-unlit`
  finish.onBeforeCompile=shader=>{
    compile.call(finish,shader)
    shader.fragmentShader=shader.fragmentShader.replaceAll('harborSignal(harborDrift.z,','harborSignal(0.,')
  }
  finish.needsUpdate=true
  const lamps=signalSamples.map(({bright,drift,eye,target,time,channel,lit})=>{
    camera.position.copy(eye);camera.lookAt(target)
    const unlit=frame(time)
    let reflected=0
    for(let offset=channel;offset<lit.length;offset+=4)if(lit[offset]-unlit[offset]>4)reflected++
    return {bright,drift,reflected}
  })
  camera.position.set(east,level+4.6,south)
  camera.lookAt(east+15,level,south+4)
  finish.customProgramCacheKey=()=>`${key}-flat`
  finish.onBeforeCompile=shader=>{
    compile.call(finish,shader)
    shader.fragmentShader=shader.fragmentShader.replace('normal=normalize(normal-mat3(viewMatrix)*vec3(harborSlope.x,0.,harborSlope.y));','')
  }
  finish.needsUpdate=true
  const flat=frame(2)
  let affected=0,motion=0,visible=0,drift=0
  for(let offset=1;offset<detailed.length;offset+=4){
    if(detailed[offset])visible++
    if(Math.abs(detailed[offset]-flat[offset])>1)affected++
    if(Math.abs(detailed[offset]-moved[offset])>1)motion++
    if(detailed[offset]!==repeat[offset])drift++
  }
  if(id!=='MC'){
    const wall=scene.getObjectByName('marina-promenade')
    const {position,waterContact}=wall.geometry.attributes
    let anchor=-1,wettest=-1
    const plazaStart=wall.geometry.userData.plazaStart??position.count
    for(let sample=0;sample<plazaStart;sample++){
      if(position.getY(sample)>=level||waterContact.getX(sample)<=wettest)continue
      anchor=sample;wettest=waterContact.getX(sample)
    }
    if(wettest<.7)throw Error('No waterfront at '+id)
    const target=new Vector3().fromBufferAttribute(position,anchor).setY(level+.19)
    let nearest,range=Infinity
    for(let index=0;index<path.count;index++){
      const point=path.get(index),distance=Math.hypot(target.x-point.x,target.z-point.z)
      if(distance<range){nearest=point;range=distance}
    }
    camera.position.set(target.x+(target.x-nearest.x)*5/range,level+.7,target.z+(target.z-nearest.z)*5/range)
    camera.lookAt(target)
    const mirror=scene.getObjectByName('promenade-reflection')
    const plazaOffset=mirror.geometry.userData.plazaOffset
    mirror.geometry.setDrawRange(0,plazaOffset)
    water.visible=false;mirror.visible=true
    const reflected=frame(2),rippled=frame(2.72),restored=frame(2)
    let mirrorMotion=0,mirrorDrift=0
    for(let offset=1;offset<reflected.length;offset+=4){
      if(Math.abs(reflected[offset]-rippled[offset])>1)mirrorMotion++
      if(reflected[offset]!==restored[offset])mirrorDrift++
    }
    mirror.visible=false
    water.visible=false;wall.visible=true
    const first=frame(2),next=frame(2.72),paused=frame(2)
    let wallMotion=0,wallDrift=0
    for(let offset=1;offset<first.length;offset+=4){
      if(Math.abs(first[offset]-next[offset])>1)wallMotion++
      if(first[offset]!==paused[offset])wallDrift++
    }
    const fittings=scene.getObjectByName('promenade-fittings')
    fittings.visible=true
    const active=fittings.count,total=fittings.instanceMatrix.count
    const pose=scene.matrix.clone()
    fittings.getMatrixAt(0,pose)
    camera.position.set(3.8,1.35,-2.47).applyMatrix4(pose)
    camera.lookAt(target.set(0,-.41,0).applyMatrix4(pose))
    const close=frame(2)
    fittings.visible=false
    const bare=frame(2)
    let fittingPixels=0
    for(let offset=1;offset<close.length;offset+=4)if(Math.abs(close[offset]-bare[offset])>7)fittingPixels++
    camera.position.y+=160
    frame(2)
    const distant=fittings.count
    let plazaMotion=0,plazaDrift=0,bankMotion=0,bankDrift=0,flyer,helix,drive
    if(id==='SG'){
      const paving=scene.getObjectByName('flyer-promenade')
      let site=plazaStart+1
      for(let sample=site;sample<position.count;sample+=2){
        if(waterContact.getX(sample)>waterContact.getX(site))site=sample
      }
      target.fromBufferAttribute(position,site).setY(level+.15)
      const radial=target.clone().sub(paving.position).setY(0).normalize()
      camera.position.copy(target).addScaledVector(radial,4.5);camera.position.y+=.43
      camera.lookAt(target)
      const still=frame(2),rolling=frame(2.72),repeated=frame(2)
      for(let offset=1;offset<still.length;offset+=4){
        if(Math.abs(still[offset]-rolling[offset])>1)plazaMotion++
        if(still[offset]!==repeated[offset])plazaDrift++
      }
      mirror.geometry.setDrawRange(plazaOffset,mirror.geometry.index.count-plazaOffset)
      wall.visible=false;mirror.visible=true
      const calm=frame(2),swash=frame(2.72),replay=frame(2)
      for(let offset=1;offset<calm.length;offset+=4){
        if(Math.abs(calm[offset]-swash[offset])>1)bankMotion++
        if(calm[offset]!==replay[offset])bankDrift++
      }
      mirror.visible=false;wall.visible=true
      const deck=scene.getObjectByName('flyer-footbridge')
      deck.updateMatrix()
      let comparison=0
      const compare=(mesh,uniform,frameMatrix,eye,aim)=>{
        const finish=mesh.material,compile=finish.onBeforeCompile
        let entry
        const cacheKey=`flyer-test-${uniform}-${wet}-${comparison++}`
        finish.customProgramCacheKey=()=>cacheKey
        finish.onBeforeCompile=shader=>{
          compile.call(finish,shader)
          entry=shader.uniforms[uniform]
          if(uniform==='wheelOcclusion'){
            entry=shader.uniforms.wheelOcclusion={value:1}
            shader.fragmentShader='uniform float wheelOcclusion;\n'+shader.fragmentShader.replace('1.-helixBlocking*','1.-wheelOcclusion*helixBlocking*')
          }
          if(uniform==='platform'){
            entry=shader.uniforms.showPlatform={value:1}
            shader.fragmentShader='uniform float showPlatform;\n'+shader.fragmentShader.replace('if(segment%2==1','if(showPlatform>.5&&segment%2==1')
          }
        }
        finish.needsUpdate=true
        camera.position.set(...eye).applyMatrix4(frameMatrix)
        camera.lookAt(target.set(...aim).applyMatrix4(frameMatrix))
        const lit=frame(2),reference=entry.value.clone?.()??entry.value
        if(uniform==='rainBounds')entry.value.x+=2000
        else if(uniform==='helixSun')entry.value.multiplyScalar(-1)
        else if(typeof reference==='number')entry.value=0
        else entry.value.elements[12]+=2000
        const plain=frame(2)
        if(typeof reference==='number')entry.value=reference
        else entry.value.copy(reference)
        const replay=frame(2)
        let pixels=0,drift=0
        for(let offset=1;offset<lit.length;offset+=4){
          if(Math.abs(lit[offset]-plain[offset])>2)pixels++
          if(lit[offset]!==replay[offset])drift++
        }
        return {uniform,pixels,drift}
      }
      flyer=[compare(wall,'bridgeSpace',deck.matrix,[-2.3,-1.12,-4.9],[-5.95,-.4,-3.5])]
      wall.visible=false;water.visible=true
      finish.onBeforeCompile=compile
      flyer.push(compare(water,'flyerBridge',deck.matrix,[-2,.65,-10],[-1,-3,0]))
      finish.onBeforeCompile=compile
      const wheel=deck.matrix.clone().makeRotationY(deck.rotation.y-.83).setPosition(paving.position)
      flyer.push(compare(water,'flyerWheel',wheel,[36,18,115],[0,-88,0]))
      const columns=scene.getObjectByName('helix-piers')
      columns.getMatrixAt(0,pose)
      const pier=deck.matrix.clone().makeTranslation(pose.elements[12],level,pose.elements[14])
      finish.onBeforeCompile=compile
      flyer.push(compare(water,'helixSun',pier,[3,19,11],[-3,0,0]))
      finish.onBeforeCompile=compile
      flyer.push(compare(water,'wheelOcclusion',pier,[-18,7,-22],[0,0,0]))
      finish.onBeforeCompile=compile
      const walkway=scene.getObjectByName('helix-walkway'),spans=walkway.geometry.attributes
      let outermost=0
      for(let index=0;index<spans.helixSite.count;index++){
        if(spans.helixSite.getX(index)>spans.helixSite.getX(outermost))outermost=index
      }
      const lookout=pose.clone().makeTranslation(spans.position.getX(outermost),level,spans.position.getZ(outermost))
      flyer.push(compare(water,'platform',lookout,[4,13,-8],[0,0,0]))
      const glass=scene.getObjectByName('marina-crystal-pavilions'),truss=scene.getObjectByName('helix-truss')
      for(const east of [-678,-531]){
        const building=pose.clone().makeTranslation(east,0,532)
        finish.onBeforeCompile=compile
        flyer.push(compare(water,'bayPower',building,[0,level+9,-48],[0,2*level-7,0]))
        water.visible=false;glass.visible=true
        flyer.push(compare(glass,'bayPower',building,[7,8,-39],[0,7,0]))
        glass.visible=false;water.visible=true
      }
      finish.onBeforeCompile=compile
      flyer.push(compare(water,'bayPower',pier,[-18,10,-22],[0,-8,0]))
      water.visible=false;truss.visible=true
      flyer.push(compare(truss,'bayPower',pier,[-18,12,-22],[0,8,0]))
      truss.visible=false;walkway.visible=true
      const marker=spans.helixSite.array.findIndex((value,index)=>index%3===1&&value===17&&spans.helixSite.array[index+1]===1)
      const corner=(marker-1)/3
      const center=new Vector3().fromBufferAttribute(spans.position,corner).lerp(new Vector3().fromBufferAttribute(spans.position,corner+1),.5)
      flyer.push(compare(walkway,'markerPower',pose.clone().makeTranslation(center.x,center.y,center.z),[0,4,1],[0,0,0]))
      walkway.visible=false;water.visible=true
      if(wet){
        finish.onBeforeCompile=compile
        flyer.push(compare(water,'rainBounds',deck.matrix,[-1,-.4,-.22],[-.7,-4,-.36]))
        water.visible=false;walkway.visible=true
        const site=spans.helixSite.array.findIndex((value,index)=>index%3===1&&value===20&&spans.helixSite.array[index+1]===1)
        const start=(site-1)/3
        const axis=new Vector3().fromBufferAttribute(spans.helixDirection,start)
        target.fromBufferAttribute(spans.position,start).lerp(new Vector3().fromBufferAttribute(spans.position,start+1),.5)
        camera.position.copy(target).addScaledVector(axis,-5);camera.position.y+=2.4
        camera.lookAt(target)
        const original=walkway.material.onBeforeRender,forward=frame(2)
        walkway.material.onBeforeRender=()=>original().negate()
        const reversed=frame(2)
        walkway.material.onBeforeRender=original
        const restored=frame(2)
        let pixels=0,drift=0
        for(let offset=1;offset<forward.length;offset+=4){
          if(Math.abs(forward[offset]-reversed[offset])>2)pixels++
          if(forward[offset]!==restored[offset])drift++
        }
        flyer.push({uniform:'helixWind',pixels,drift})
        walkway.visible=false
      }
      water.visible=false
      target.setFromMatrixPosition(pose).setY(level+.044)
      camera.position.copy(target).add(new Vector3(2.6,.51,1.63))
      camera.lookAt(target)
      helix=[]
      for(const name of ['helix-piers','helix-pier-contact']){
        scene.traverse(mesh=>{if(mesh.name===name)mesh.visible=true})
        const calm=frame(2),crest=frame(2.53),restored=frame(2)
        let motion=0,drift=0
        for(let offset=1;offset<calm.length;offset+=4){
          if(Math.abs(calm[offset]-crest[offset])>1)motion++
          if(calm[offset]!==restored[offset])drift++
        }
        scene.traverse(mesh=>{if(mesh.name===name)mesh.visible=false})
        helix.push({name,motion,drift})
      }
      drive=[]
      for(const mesh of harborObjects)mesh.visible=true
      mirror.geometry.setDrawRange(0,mirror.geometry.index.count)
      for(const [station,mesh] of [[3880,glass],[4360,truss]]){
        const eye=path.get(Math.round(station/path.step)),ahead=path.get(Math.round((station+38)/path.step))
        camera.position.copy(eye);camera.position.y+=1.08
        camera.lookAt(ahead.x,ahead.y+1.08,ahead.z)
        frame(2)
        const probe=compare(mesh,'bayPower',pose.clone().identity(),camera.position.toArray(),[ahead.x,ahead.y+1.08,ahead.z])
        drive.push({station,pixels:probe.pixels,drift:probe.drift})
      }
    }
    const bases=[]
    if(id==='AE')for(const name of ['yas-promenade-lights','yas-quay-services']){
      const mesh=scene.getObjectByName(name),local=wall.geometry.attributes.serviceDelta
      mesh.getMatrixAt(0,pose)
      mesh.visible=true
      camera.position.set(1.83,1.54,-1).applyMatrix4(pose)
      camera.lookAt(target.set(0,.23,0).applyMatrix4(pose))
      const shaded=frame(2),saved=local.array.slice()
      const full=mesh.geometry.index.count/3
      for(let index=0;index<local.count;index++)local.setY(index,5)
      local.needsUpdate=true
      const unshaded=frame(2)
      local.array.set(saved);local.needsUpdate=true
      let contact=0
      for(let offset=1;offset<shaded.length;offset+=4)if(unshaded[offset]-shaded[offset]>1)contact++
      camera.position.y+=67
      frame(2)
      const reduced=Math.min(full,mesh.geometry.drawRange.count/3)
      camera.position.y+=193
      frame(2)
      bases.push({name,contact,full,reduced,distant:mesh.count})
      mesh.visible=false
    }
    scene.userData.dispose?.();dispose(scene);renderer.renderLists.dispose()
    return {id,quality,wet,visible,motion,affected,drift,wallMotion,wallDrift,mirrorMotion,mirrorDrift,fittingPixels,active,total,distant,bases,plazaMotion,plazaDrift,bankMotion,bankDrift,flyer,helix,drive,pixels:width*height}
  }
  water.visible=false
  const club=scene.getObjectByName('hercules-yacht-club')
  const clubAnchor=path.get(Math.round(1958/path.step)),exit=path.get(Math.round(1870/path.step))
  const clubAxis=clubAnchor.width+5.5+4.4+4.32+14.9
  const clubCenter=new Vector3(clubAnchor.x-clubAxis*clubAnchor.rx,level+1.824,clubAnchor.z-clubAxis*clubAnchor.rz)
  const clubDetail=[]
  club.visible=true
  for(const view of ['exit','roof']){
    if(view==='exit'){
      camera.position.copy(exit);camera.position.y+=1
      camera.lookAt(clubCenter.clone().add(new Vector3(0,9,0)))
    }else{
      const roof=clubCenter.clone().add(new Vector3(2.84*clubAnchor.rx-11*clubAnchor.rz,16.79,2.84*clubAnchor.rz+11*clubAnchor.rx))
      camera.position.copy(roof).add(new Vector3(0,14,4));camera.lookAt(roof)
    }
    const renderClub=club.onBeforeRender
    const clad=frame(2)
    club.onBeforeRender=()=>club.geometry.setDrawRange(0,club.geometry.userData.claddingStart)
    const plain=frame(2)
    club.onBeforeRender=renderClub
    const restored=frame(2)
    let pixels=0,drift=0
    for(let offset=1;offset<clad.length;offset+=4){
      if(Math.abs(clad[offset]-plain[offset])>3)pixels++
      if(clad[offset]!==restored[offset])drift++
    }
    clubDetail.push({view,pixels,drift})
  }
  club.visible=false
  const flybridges=harborObjects.filter(mesh=>mesh.geometry.userData.flybridgeStart!==undefined)
  const drive=[]
  for(const mesh of harborObjects)mesh.visible=true
  finish.onBeforeCompile=compile;finish.customProgramCacheKey=()=>key;finish.needsUpdate=true
  for(const station of [2380,2420,2460]){
    const eye=path.get(Math.round(station/path.step)),target=path.get(Math.round((station+57)/path.step))
    camera.position.copy(eye);camera.position.y+=1.08
    camera.lookAt(target.x,target.y+1.08,target.z)
    frame(2)
    const whole=frame(2),callbacks=flybridges.map(mesh=>mesh.onBeforeRender)
    for(const mesh of flybridges)mesh.onBeforeRender=()=>mesh.geometry.setDrawRange(0,mesh.geometry.userData.flybridgeStart)
    const bare=frame(2)
    flybridges.forEach((mesh,index)=>{mesh.onBeforeRender=callbacks[index]})
    const restored=frame(2)
    let pixels=0,drift=0
    for(let offset=1;offset<whole.length;offset+=4){
      if(Math.abs(whole[offset]-bare[offset])>3)pixels++
      if(whole[offset]!==restored[offset])drift++
    }
    drive.push({station,pixels,drift})
  }
  for(const mesh of harborObjects)mesh.visible=false
  const hull=scene.getObjectByName('yacht-hulls')
  hull.visible=true
  const points=hull.geometry.attributes.position
  const beam=new Vector3().fromBufferAttribute(points,17)
  const across=beam.clone().sub(new Vector3().fromBufferAttribute(points,49)).normalize()
  beam.y=level+.18
  camera.position.copy(beam).addScaledVector(across,2.6)
  camera.lookAt(beam)
  const heave=[]
  const measureHeave=mesh=>{
    const probe={vertexShader:'#include <common>',fragmentShader:'#include <common>',uniforms:{}}
    mesh.material.onBeforeCompile(probe)
    const heights=probe.uniforms.boatRise.value
    const slopes=probe.uniforms.boatTilt.value
    const update=scene.userData.update
    const reference=frame(2.57)
    scene.userData.update=sim=>{
      update(sim)
      heights.fill(0)
    }
    const staticFrame=frame(2.57)
    scene.userData.update=sim=>{
      update(sim)
      for(let slot=2;slot<slopes.length;slot+=4)slopes[slot]=slopes[slot+1]=0
    }
    const levelFrame=frame(2.57)
    scene.userData.update=update
    const replay=frame(2.57)
    let pixels=0,tilt=0,drift=0
    for(let offset=1;offset<reference.length;offset+=4){
      if(reference[offset]!==staticFrame[offset])pixels++
      if(reference[offset]!==levelFrame[offset])tilt++
      if(reference[offset]!==replay[offset])drift++
    }
    heave.push({name:mesh.name,pixels,tilt,drift})
  }
  measureHeave(hull)
  const wash=frame(2),rising=frame(2.57),returned=frame(2)
  let washMotion=0,washDrift=0
  for(let offset=1;offset<wash.length;offset+=4){
    if(Math.abs(wash[offset]-rising[offset])>1)washMotion++
    if(wash[offset]!==returned[offset])washDrift++
  }
  const portlight=hull.geometry.attributes.coating.array.indexOf(252)
  const pane=new Vector3(),corner=new Vector3()
  for(let index=0;index<4;index++)pane.add(corner.fromBufferAttribute(points,portlight+index))
  pane.multiplyScalar(.25)
  const windowNormal=new Vector3().fromBufferAttribute(hull.geometry.attributes.normal,portlight)
  const boatCenter=corner.fromBufferAttribute(points,17).lerp(new Vector3().fromBufferAttribute(points,49),.5)
  if(windowNormal.dot(boatCenter.sub(pane))>0)windowNormal.negate()
  windowNormal.y=0;windowNormal.normalize()
  camera.position.copy(pane).addScaledVector(windowNormal,1.12);camera.position.y+=.61
  camera.lookAt(pane)
  const reflection=frame(2),ripples=[frame(2.57),frame(3.5),frame(5)],returnedGlare=frame(2)
  let glareMotion=0,glareDrift=0
  for(let row=height/2-6;row<height/2+6;row++)for(let column=width/2-16;column<width/2+16;column++){
    const offset=(row*width+column)*4+1
    if(ripples.some(pixels=>Math.abs(reflection[offset]-pixels[offset])>1))glareMotion++
    if(reflection[offset]!==returnedGlare[offset])glareDrift++
  }
  const windows=hull.geometry.attributes.coating.array.indexOf(0)+16
  const glass=new Vector3().fromBufferAttribute(points,windows).lerp(corner.fromBufferAttribute(points,windows+1),.5)
  const paneNormal=new Vector3().fromBufferAttribute(hull.geometry.attributes.normal,windows)
  const tangent=new Vector3(-paneNormal.z,0,paneNormal.x).normalize()
  const cabinFrame=distance=>{
    camera.position.copy(glass).addScaledVector(paneNormal,2.35).addScaledVector(tangent,distance)
    camera.lookAt(glass)
    return frame(2)
  }
  const viewing=[-1.18,1.18],parallax=viewing.map(cabinFrame)
  const coating=hull.material,prepare=coating.onBeforeCompile,glassKey=coating.customProgramCacheKey()
  coating.customProgramCacheKey=()=>`${glassKey}-no-parallax`
  coating.onBeforeCompile=shader=>{
    prepare.call(coating,shader)
    shader.fragmentShader=shader.fragmentShader.replace('vec3 offset=-cabinEye*(.57/max(.32,incidence));','vec3 offset=vec3(0.);')
  }
  coating.needsUpdate=true
  const cabinPixels=viewing.map((distance,index)=>{
    const planar=cabinFrame(distance)
    let affected=0
    for(let offset=1;offset<planar.length;offset+=4)if(Math.abs(planar[offset]-parallax[index][offset])>1)affected++
    return affected
  })
  hull.visible=false
  const foam=[]
  scene.traverse(mesh=>{if(mesh.name==='hercules-water-contact'){foam.push(mesh);mesh.visible=true}})
  beam.y=level+.072
  camera.position.copy(beam).addScaledVector(across,1.6);camera.position.y+=2.1
  camera.lookAt(beam)
  measureHeave(foam.find(mesh=>mesh.geometry.attributes.hullSlide))
  const foamSite=foam.find(mesh=>mesh.geometry.attributes.uv.array.includes(210)).geometry.attributes
  const firstFoam=(foamSite.uv.array.indexOf(210)-1)/2
  const froth=new Vector3().fromBufferAttribute(foamSite.position,firstFoam)
  camera.position.copy(froth).add(new Vector3(1,3.6,1))
  camera.lookAt(froth)
  const tide=frame(2),wave=frame(2.57),stillTide=frame(2)
  let foamMotion=0,foamDrift=0
  for(let offset=1;offset<tide.length;offset+=4){
    if(Math.abs(tide[offset]-wave[offset])>1)foamMotion++
    if(tide[offset]!==stillTide[offset])foamDrift++
  }
  for(const mesh of foam)mesh.visible=false
  const quay=scene.getObjectByName('hercules-quay')
  quay.visible=true
  const section=32*Math.floor((2270-1880)/path.step)+24
  const edge=quay.geometry.attributes.position
  const wall=new Vector3().fromBufferAttribute(edge,section)
  const face=wall.clone().sub(new Vector3().fromBufferAttribute(edge,section-8)).normalize()
  wall.y=level+.32
  camera.position.copy(wall).addScaledVector(face,3.6)
  camera.position.y+=.35
  camera.lookAt(wall)
  const lowWater=frame(2),highWater=frame(2.57),restoredWater=frame(2)
  let quayMotion=0,quayDrift=0
  for(let offset=1;offset<lowWater.length;offset+=4){
    if(Math.abs(lowWater[offset]-highWater[offset])>1)quayMotion++
    if(lowWater[offset]!==restoredWater[offset])quayDrift++
  }
  quay.visible=false
  const stones=scene.getObjectByName('hercules-breakwater-stone')
  stones.visible=true
  const rockFace=new Vector3().fromArray(stones.instanceMatrix.array,12)
  rockFace.y=level+.27
  camera.position.copy(rockFace).add(new Vector3(3.6,1.2,2.8))
  camera.lookAt(rockFace)
  const shore=frame(2),shoreWave=frame(2.57),shoreStill=frame(2)
  let stoneMotion=0,stoneDrift=0
  for(let offset=1;offset<shore.length;offset+=4){
    if(Math.abs(shore[offset]-shoreWave[offset])>1)stoneMotion++
    if(shore[offset]!==shoreStill[offset])stoneDrift++
  }
  stones.visible=false
  const masts=scene.getObjectByName('sailboat-mast-reflections')
  masts.visible=true
  const anchor=new Vector3().fromArray(masts.instanceMatrix.array,12)
  const mastHeight=masts.instanceMatrix.array[5]
  camera.position.copy(anchor).add(new Vector3(-5,mastHeight*.5,28))
  camera.lookAt(anchor.clone().lerp(camera.position,.55).setY(anchor.y))
  measureHeave(masts)
  const mastStart=frame(.75),mastFollow=frame(1.41),mastReturn=frame(.75)
  let mastPixels=0,mastMotion=0,mastDrift=0
  for(let offset=1;offset<mastStart.length;offset+=4){
    if(mastStart[offset])mastPixels++
    if(Math.abs(mastStart[offset]-mastFollow[offset])>1)mastMotion++
    if(mastStart[offset]!==mastReturn[offset])mastDrift++
  }
  masts.visible=false
  const reflections=scene.getObjectByName('yacht-reflections')
  reflections.visible=true
  const reflectionCenter=new Vector3().fromArray(reflections.instanceMatrix.array,12)
  camera.position.copy(reflectionCenter).add(new Vector3(-38,6.7,70))
  camera.lookAt(reflectionCenter.clone().lerp(camera.position,.27).setY(reflectionCenter.y))
  measureHeave(reflections)
  const near=frame(.75),later=frame(1.41),paused=frame(.75)
  let reflectionMotion=0,reflectionDrift=0
  for(let offset=1;offset<near.length;offset+=4){
    if(Math.abs(near[offset]-later[offset])>1)reflectionMotion++
    if(near[offset]!==paused[offset])reflectionDrift++
  }
  reflections.visible=false
  const shadow=hull.parent.children.find(mesh=>mesh.name==='boat-shadows')
  shadow.visible=true
  camera.position.copy(beam).addScaledVector(across,2.3);camera.position.y+=3.8
  camera.lookAt(beam)
  measureHeave(shadow)
  shadow.visible=false
  const balconies=scene.getObjectByName('monaco-balconies')
  const lining=scene.getObjectByName('monaco-balcony-lining')
  balconies.visible=true;lining.visible=true
  const poses=balconies.instanceMatrix.array
  const center=new Vector3().fromArray(poses,12),outward=new Vector3().fromArray(poses,8)
  center.addScaledVector(outward,.5);center.y+=.68
  camera.position.copy(center).addScaledVector(outward.normalize(),4.5);camera.position.y+=.79
  camera.lookAt(center)
  const shaded=frame(2)
  const active=lining.count,triangles=active*32+balconies.count*24
  balconies.material.onBeforeCompile=()=>{};balconies.material.needsUpdate=true
  const plain=frame(2)
  let panels=0
  for(let offset=1;offset<plain.length;offset+=4)if(Math.abs(shaded[offset]-plain[offset])>1)panels++
  balconies.visible=false;lining.visible=false;pots.visible=true
  center.fromArray(mount,12);center.y+=.25
  camera.position.copy(center).addScaledVector(outward.fromArray(mount,8),1.8);camera.position.y+=.31
  camera.lookAt(center)
  const still=frame(.15),gust=frame(.58),rewind=frame(.15)
  let flutter=0,potDrift=0
  for(let offset=1;offset<still.length;offset+=4){
    if(Math.abs(still[offset]-gust[offset])>1)flutter++
    if(still[offset]!==rewind[offset])potDrift++
  }
  scene.userData.dispose?.();dispose(scene);renderer.renderLists.dispose()
  return {id,quality,wet,visible,motion,affected,drift,washMotion,washDrift,foamMotion,foamDrift,quayMotion,quayDrift,mastPixels,mastMotion,mastDrift,reflectionMotion,reflectionDrift,
    stoneMotion,stoneDrift,glareMotion,glareDrift,cabinPixels,clubDetail,drive,lamps,panels,active,triangles,flutter,potDrift,heave,pixels:width*height}
}

function reliefView(sample){
  const {terrain,tracks,route,Scene,Vector3,FogExp2,PerspectiveCamera,WebGLRenderer,HemisphereLight,DirectionalLight,dispose}=environment
  const lake=sample==='US9-lake',id=lake?'US9':sample
  const width=innerWidth,height=innerHeight
  const renderer=window.terrainRenderer??=new WebGLRenderer({antialias:false,preserveDrawingBuffer:true})
  renderer.setSize(width,height)
  document.body.style.margin='0'
  renderer.domElement.style.display='block'
  document.body.append(renderer.domElement)
  const path=route(tracks.find(track=>track.id===id)),scene=new Scene()
  scene.fog=new FogExp2(0x9bb0c2,.00217)
  scene.userData.sunOffset=new Vector3(75,51,31)
  terrain(scene,path,{wet:false,quality:2,reflections:true})
  let tile
  scene.traverse(mesh=>{
    if(!mesh.isMesh)return
    mesh.visible=mesh.name==='terrain-tile'
    if(mesh.visible)tile??=mesh
  })
  const {position,normal,color,lakeShore}=tile.geometry.attributes
  const target=new Vector3(),outward=new Vector3(),start=path.get(0)
  let nearest=Infinity
  for(let index=0;index<position.count;index++){
    const level=normal.getY(index),red=color.getX(index),green=color.getY(index)
    if(lake){
      if(lakeShore.getX(index)<.99||Math.abs(position.getY(index)+9.12)>.08)continue
    }else if(id==='MC'?level>.65||level<.32:id==='US5'?green<red+.08||level<.85:red<green+.04||level<.85||lakeShore.getX(index)>.01)continue
    const distance=(position.getX(index)-start.x)**2+(position.getZ(index)-start.z)**2
    if(distance>=nearest)continue
    nearest=distance
    target.fromBufferAttribute(position,index);outward.fromBufferAttribute(normal,index)
  }
  if(!Number.isFinite(nearest))throw Error('No terrain sample '+id)
  const camera=new PerspectiveCamera(46,width/height,.1,400)
  const side=new Vector3().crossVectors(outward,new Vector3(0,0,1)).normalize()
  camera.position.copy(target).addScaledVector(outward,5)
  camera.lookAt(target)
  scene.userData.update({...target,clock:0})
  const sun=new DirectionalLight(0xfff3e0,3)
  sun.position.copy(outward).addScaledVector(side,1.6)
  scene.add(sun,new HemisphereLight(0xe1efff,0x887048,1.1))
  const context=renderer.getContext()
  function draw(){
    renderer.render(scene,camera)
    const pixels=new Uint8Array(width*height*4)
    context.readPixels(0,0,width,height,context.RGBA,context.UNSIGNED_BYTE,pixels)
    return pixels
  }
  const material=tile.material,compile=material.onBeforeCompile,key=material.customProgramCacheKey()
  const detailed=draw()
  material.customProgramCacheKey=()=>`${key}-flat`
  material.onBeforeCompile=shader=>{
    compile.call(material,shader)
    shader.fragmentShader=shader.fragmentShader.replace('normal=normalize(normal-incline*faceDirection);','')
  }
  material.needsUpdate=true
  const flat=draw()
  material.customProgramCacheKey=()=>key;material.onBeforeCompile=compile;material.needsUpdate=true
  camera.position.addScaledVector(side,.3)
  const moved=draw()
  let affected=0,motion=0,visible=0
  for(let offset=1;offset<detailed.length;offset+=4){
    if(detailed[offset])visible++
    if(Math.abs(detailed[offset]-flat[offset])>1)affected++
    if(Math.abs(detailed[offset]-moved[offset])>1)motion++
  }
  scene.userData.dispose?.();dispose(scene);renderer.renderLists.dispose()
  return {sample,width,height,affected,motion,visible,pixels:width*height}
}

function checkGeometry(sample){
  const {id,wet,quality}=sample
  assert.equal(sample.unreleased,0)
  assert.equal(sample.boxes,1)
  assert.equal(sample.paint,1)
  assert(sample.leaves<=1&&sample.stones<=1)
  assert(sample.materials<=19&&sample.geometryBytes+sample.instanceBytes<13*1024*1024)
  assert(sample.tiles>1&&sample.vehicles>0&&sample.woodland>0)
  if(id==='US5')assert(sample.campers.every(count=>count>0))
  assert.equal(sample.wheels,quality>.8?sample.vehicles*4:0)
  assert(sample.contactError<.0001)
  assert(sample.cuttings.heightError<.0001)
  assert(sample.cuttings.maxWidthRate<.022&&sample.cuttings.maxTintRate<.045)
  if(id!=='US8'){
    assert(sample.cuttings.rows<sample.cuttings.segments*1.25)
    assert(sample.cuttings.borders>0)
  }
  assert.equal(sample.understory>0,quality>.8&&id!=='US8')
  assert.equal(sample.foothills>0,!wet&&id!=='US8')
  assert(sample.rootGap<.001)
  assert(sample.understoryGap<.001)
  assert(sample.earlyCulls>0)
  assert(sample.minVisible>0&&sample.maxVisible<=sample.meshes)
  if(id!=='US8')assert(sample.minVisible<sample.meshes)
}

function tunnelGeometry(scene,path,groundAt,roadHeight,quality){
  const {step,get,track}=path,shading=scene.getObjectByName('monaco-tunnel-shade')
  const lamps=scene.getObjectByName('monaco-tunnel-lamps'),wall=scene.getObjectByName('monaco-retaining-wall')
  assert.equal(lamps.count,80)
  const poses=lamps.instanceMatrix.array
  let lampGap=0,levelGap=0
  for(let base=0;base<poses.length;base+=16){
    for(const [first,second] of [[0,4],[0,8],[4,8]]){
      let dot=0
      for(let axis=0;axis<3;axis++)dot+=poses[base+first+axis]*poses[base+second+axis]
      assert(Math.abs(dot)<.000001)
    }
    if(base<32)continue
    const previous=base-32
    const exit=poses[previous+13]-poses[previous+9]*3/4.7,entry=poses[base+13]+poses[base+9]*3/4.7
    lampGap=Math.max(lampGap,Math.abs(exit-entry))
    levelGap=Math.max(levelGap,Math.abs(poses[previous+13]-poses[base+13]))
  }
  assert(lampGap<.00001&&levelGap>.12)
  const {position,color}=shading.geometry.attributes,columns=13,rows=position.count/columns,divisions=quality>.8?3:2
  const start=Math.floor(1568/step)
  let clearance=Infinity,change=0,previous=0,sideLight=0
  assert.equal(rows,(Math.ceil(1822/step)-start)*divisions+1)
  for(let row=0;row<rows;row++){
    const sample=start+row/divisions,station=sample*step,base=row*columns,center=base+6
    const opacity=color.getW(center)
    assert(opacity>=0&&opacity<.5)
    if(station<=1568||station>=1822)assert.equal(opacity,0)
    if(station>=1587&&station<=1796){
      assert(opacity>.45)
      assert(color.getW(base)>0&&color.getW(base+12)>0)
      sideLight=Math.max(sideLight,color.getW(base+11)-color.getW(base+1))
    }
    if(row&&station<1590)assert(opacity>=previous)
    if(row&&station>1797)assert(opacity<=previous)
    change=Math.max(change,Math.abs(opacity-previous));previous=opacity
    if(row%divisions)continue
    const point=get(sample)
    for(let column=0;column<columns;column++){
      const east=position.getX(base+column),south=position.getZ(base+column)
      const edge=(east-point.x)*point.rx+(south-point.z)*point.rz
      const road=roadHeight(point,edge,track.width+5.52)
      assert(Math.abs(position.getY(base+column)-road-.018)<.0001)
      if(column===0||column===12)assert(Math.abs(edge)>point.width+4.045)
      clearance=Math.min(clearance,road-groundAt(east,south))
    }
  }
  assert(change<.065&&clearance>2&&sideLight>.1)
  const points=wall.geometry.attributes.position,first=Math.floor(1540/step),last=Math.floor(1880/step)
  let gap=0,burial=Infinity
  for(let index=first;index<=last;index++){
    const point=get(index),edge=-(point.width+5.52+3.5),base=points.count-(last-index+1)*7
    const east=point.x+edge*point.rx,south=point.z+edge*point.rz,upper=roadHeight(point,edge,track.width+5.52)-3.82
    assert(Math.abs(east-points.getX(base))<.0001&&Math.abs(south-points.getZ(base))<.0001)
    assert(Math.abs(upper-points.getY(base))<.0001)
    gap=Math.max(gap,upper-groundAt(east,south))
    burial=Math.min(burial,groundAt(points.getX(base+6),points.getZ(base+6))-points.getY(base+6))
  }
  assert(gap>0&&burial>1)
  const {position:quay,uv:paving,quaySite}=scene.getObjectByName('hercules-quay').geometry.attributes
  let packed=0,prior=0
  for(const mesh of [wall,scene.getObjectByName('hercules-quay'),scene.getObjectByName('hercules-yacht-club')]){
    const shape=mesh.geometry,{position,normal,color}=shape.attributes
    assert(normal.array instanceof Int16Array&&normal.normalized)
    assert(color.array instanceof Uint8Array&&color.normalized)
    const gain=mesh.name==='hercules-yacht-club'?1:1.25
    assert(mesh.material.color.toArray().every(value=>value===gain))
    for(let site=0;site<position.count;site++){
      const length=Math.hypot(normal.getX(site),normal.getY(site),normal.getZ(site))
      assert(Math.abs(length-1)<.00003,`${mesh.name} normal ${site} ${length}`)
    }
    packed+=Object.values(shape.attributes).reduce((total,attr)=>total+attr.array.byteLength,shape.index.array.byteLength)
    prior+=position.count*(mesh.name==='hercules-yacht-club'?6:15)
  }
  prior+=packed
  assert.equal(!!quaySite,quality>.8)
  if(quaySite)assert.equal(quaySite.count,quay.count)
  const sections=Math.floor(2950/step)-last
  assert.equal(quay.count,sections*32+24)
  let quayBurial=Infinity
  for(let section=0;section<=sections;section++){
    const toe=section===sections?sections*32-1:section*32+30
    const bed=groundAt(quay.getX(toe),quay.getZ(toe))
    quayBurial=Math.min(quayBurial,bed-quay.getY(toe))
    if(section===sections)continue
    const front=section*32+20
    if(quaySite){
      const start=section*32+8
      const pathSpan=Math.hypot(quay.getX(start)-quay.getX(start+1),quay.getZ(start)-quay.getZ(start+1))
      assert(Math.abs(quaySite.getX(start+1)-quaySite.getX(start)-pathSpan)<.0002)
      if(section)assert.equal(quaySite.getX(start),quaySite.getX(start-31))
      for(let side=0;side<4;side++){
        assert(Math.abs(quaySite.getY(start+side)-(side<2?0:3.6))<.00001)
        assert(Math.abs(quaySite.getZ(start+side)-1.8)<.00001)
      }
      assert.equal(quaySite.getY(front),-1)
      assert(Math.abs(quaySite.getZ(front+6)-.26)<.00001)
    }
    const run=Math.hypot(quay.getX(front+1)-quay.getX(front),quay.getZ(front+1)-quay.getZ(front))
    for(const strip of [0,2,4]){
      for(let corner=0;corner<4;corner++){
        const site=section*32+strip*4+corner
        assert(Math.abs(paving.getX(site)*10-quay.getX(site))<.0002)
        assert(Math.abs(paving.getY(site)*9-quay.getZ(site))<.0002)
      }
    }
    for(let site=front;site<=toe;site+=2){
      assert(Math.abs((paving.getX(site+1)-paving.getX(site))*10-run)<.0002)
      assert(Math.abs(paving.getY(site)*9-quay.getY(site))<.0001)
      if(section)assert.equal(paving.getX(site),paving.getX(site-31))
    }
  }
  assert(quayBurial>.89)
  for(const end of [0,1]){
    const cap=sections*32+end*12,row=end?(sections-1)*32+1:0
    for(let band=0;band<=5;band++){
      const corner=cap+band*2,peer=row+band*4
      assert.equal(quay.getX(corner),quay.getX(peer))
      assert.equal(quay.getY(corner),quay.getY(peer))
      assert.equal(quay.getZ(corner),quay.getZ(peer))
      assert(quay.getY(corner+1)<groundAt(quay.getX(corner),quay.getZ(corner)))
    }
  }
  const tip=points.count-7
  assert(Math.hypot(points.getX(tip)-quay.getX(2),points.getZ(tip)-quay.getZ(2))<.0001)
  assert(quay.getY(2)>points.getY(tip))
  assert(quay.getY(sections*32+3)<points.getY(tip))
  const apronGaps=[]
  const hillCount=(Math.floor(917/step)-Math.floor(347/step)+1)*6
  const wallSite=wall.geometry.attributes.wallSite
  assert.equal(!!wallSite,quality>.8)
  if(wallSite){
    assert.equal(wallSite.count,points.count)
    assert(wallSite.array instanceof Int16Array&&!wallSite.normalized)
    for(let row=0;row<hillCount;row+=6){
      const height=points.getY(row),footing=height-wallSite.getY(row)/256
      assert(height-footing>=2)
      for(let vertex=row;vertex<row+6;vertex++){
        assert(Math.abs(wallSite.getX(vertex)/256+points.getY(vertex)-height)<.002)
        assert(Math.abs(wallSite.getY(vertex)/256+footing-points.getY(vertex))<.004)
        assert.equal(wallSite.getZ(vertex),Math.floor(347/step)+row/6)
      }
    }
    assert(wallSite.array.subarray(hillCount*3).every(value=>value===0))
  }
  for(const end of [0,1]){
    const cap=hillCount+end*7,outer=end?hillCount-6:0
    for(let corner=0;corner<6;corner++){
      assert.equal(points.getX(cap+corner),points.getX(outer+corner))
      assert.equal(points.getY(cap+corner),points.getY(outer+corner))
      assert.equal(points.getZ(cap+corner),points.getZ(outer+corner))
    }
    for(const foot of [cap+5,cap+6])assert(points.getY(foot)<groundAt(points.getX(foot),points.getZ(foot)))
  }
  let shoulder=hillCount+14
  const wallUV=wall.geometry.attributes.uv
  for(const [start,stop,stride] of [[0,hillCount,6],[tip-(last-first)*7,tip+7,7]]){
    assert.equal(wallUV.getX(start),0)
    for(let site=start+stride;site<stop;site+=stride){
      const run=Math.hypot(points.getX(site)-points.getX(site-stride),points.getZ(site)-points.getZ(site-stride))
      assert(Math.abs(10*(wallUV.getX(site)-wallUV.getX(site-stride))-run)<.0002)
      for(let band=1;band<stride;band++)assert.equal(wallUV.getX(site),wallUV.getX(site+band))
    }
  }
  for(const [side,from,to] of [[-1,240,1540],[1,240,347],[1,917,2074],[-1,2950,3260]]){
    let peak=0
    const beginning=Math.floor(from/step),end=Math.floor(to/step)
    const firstRow=beginning-Number(from===917),lastRow=end+Number(to===347)
    for(let row=firstRow;row<=lastRow;row++,shoulder+=4){
      const index=Math.max(beginning,Math.min(end,row)),turn=row-index
      const point=get(index),reach=turn ? .32 : 3.5,edge=side*(point.width+5.52+reach)
      const east=points.getX(shoulder),south=points.getZ(shoulder),up=points.getY(shoulder)
      assert(Math.hypot(east-point.x-point.rx*edge,south-point.z-point.rz*edge)<.0001)
      assert(Math.abs(up-roadHeight(point,edge,track.width+5.52)+.069+3.751*reach/3.5)<.0001)
      const drop=up-groundAt(east,south)
      if(!turn)peak=Math.max(peak,drop)
      const toe=shoulder+3
      assert(groundAt(points.getX(toe),points.getZ(toe))-points.getY(toe)>.89)
      if(turn){
        const inset=(points.getX(toe)-east)*point.rz-(points.getZ(toe)-south)*point.rx
        assert(Math.abs(inset*turn-.18)<.0001)
      }
      if(row>firstRow){
        const length=Math.hypot(east-points.getX(shoulder-4),south-points.getZ(shoulder-4))
        const span=10*(wallUV.getX(shoulder)-wallUV.getX(shoulder-4))
        assert(length>.2&&Math.abs(length-span)<.0003)
      }
      if(index===beginning&&from===2950){
        const cap=sections*32+14
        assert(Math.hypot(east-quay.getX(cap),south-quay.getZ(cap))<.0001)
        assert(quay.getY(cap)>up&&quay.getY(cap+1)<up)
      }else if(!turn&&(row===firstRow||row===lastRow))assert(drop<=0)
      for(let neighbor=0;neighbor<path.count;neighbor++){
        const distance=Math.abs(neighbor-index)
        if(Math.min(distance,path.count-distance)*step<60)continue
        const other=get(neighbor)
        assert(Math.hypot(east-other.x,south-other.z)>other.width+5.52+.18)
      }
    }
    apronGaps.push(peak)
  }
  assert.equal(shoulder,points.count-(last-first+1)*7)
  return {rows,clearance,change,sideLight,gap,burial,lampGap,levelGap,quayBurial,apronGaps,packed,prior}
}

function gardenClearance({Scene,Vector3,trackside,dispose},path,tree,radius,settings){
  const fixtures=new Scene(),pose=tree.matrixWorld.clone(),inverse=pose.clone()
  const center=new Vector3().fromArray(tree.instanceMatrix.array,12),local=new Vector3(),nearest=new Vector3()
  trackside(fixtures,path,settings)
  fixtures.updateMatrixWorld()
  let gap=Infinity
  fixtures.traverse(mesh=>{
    if(!mesh.isInstancedMesh)return
    const geometry=mesh.geometry
    if(!geometry.boundingBox)geometry.computeBoundingBox()
    for(let slot=0;slot<mesh.count;slot++){
      mesh.getMatrixAt(slot,pose)
      pose.premultiply(mesh.matrixWorld)
      if(Math.hypot(pose.elements[12]-center.x,pose.elements[14]-center.z)>32)continue
      if(Math.abs(pose.elements[5])<.9999)continue
      local.copy(center).applyMatrix4(inverse.copy(pose).invert())
      geometry.boundingBox.clampPoint(local,nearest).applyMatrix4(pose)
      gap=Math.min(gap,Math.hypot(nearest.x-center.x,nearest.z-center.z)-radius)
    }
  })
  fixtures.userData.dispose();dispose(fixtures)
  assert(Number.isFinite(gap)&&gap>.25,`hairpin garden to trackside fittings: ${gap}`)
  return gap
}

function gardenGeometry(scene,path,groundAt,quality,wet,environment){
  const {ShaderLib}=environment
  const garden=scene.getObjectByName('monaco-hairpin-garden'),bed=garden.geometry
  const tree=scene.getObjectByName('monaco-hairpin-palm')
  const pose=tree.instanceMatrix.array,soil=bed.attributes.position,palm=tree.geometry.attributes.position
  const flex=bed.attributes.budFlex
  assert.equal(!!flex,quality>.8)
  assert.equal(tree.castShadow,quality>.8)
  if(tree.castShadow){
    assert(tree.receiveShadow&&tree.customDepthMaterial.isMeshDepthMaterial)
    assert.equal(tree.customDepthMaterial.map,tree.material.map)
    assert.equal(tree.customDepthMaterial.alphaTest,tree.material.alphaTest)
    const visible={...ShaderLib.lambert,uniforms:{}},depth={...ShaderLib.depth,uniforms:{}}
    tree.material.onBeforeCompile(visible);tree.customDepthMaterial.onBeforeCompile(depth)
    const blossoms={...ShaderLib.lambert,uniforms:{}}
    garden.material.onBeforeCompile(blossoms)
    assert.equal(blossoms.uniforms.palmClock,visible.uniforms.palmClock)
    assert.equal(blossoms.uniforms.palmWind.value,visible.uniforms.palmWind.value)
    assert(blossoms.vertexShader.includes('transformed.xz+=palmWind*(budFlex*drift)'))
    assert(flex.normalized&&flex.count===soil.count)
    assert(flex.array.subarray(0,1+96*9+24*12).every(value=>value===0))
    for(let offset=1+96*9+24*12;offset<soil.count;offset+=59){
      assert.equal(flex.getX(offset),0)
      assert.equal(flex.getX(offset+33),0)
      assert(flex.getX(offset+34)>.08)
    }
    for(const shader of [visible,depth]){
      assert(shader.vertexShader.includes('float gust=1.15*palmClock'))
      assert(shader.vertexShader.includes('transformed+=local;'))
      assert(shader.fragmentShader.includes('#include <alphatest_fragment>'))
      assert.equal(shader.uniforms.palmClock,visible.uniforms.palmClock)
      assert.equal(shader.uniforms.palmWind.value,visible.uniforms.palmWind.value)
    }
  }
  const east=soil.getX(0),south=soil.getZ(0)
  assert(Math.abs(east-pose[12])<.0001&&Math.abs(south-pose[14])<.0001)
  assert(pose[13]+pose[5]*palm.getY(0)<soil.getY(0))
  for(const mesh of [bed,tree.geometry]){
    for(const field of Object.values(mesh.attributes))assert(field.array.every(Number.isFinite))
    assert(mesh.index.array.every(index=>index<mesh.attributes.position.count))
    const references=new Uint8Array(mesh.attributes.position.count)
    for(let start=0;start<mesh.index.count;start+=3){
      const first=mesh.index.getX(start),second=mesh.index.getX(start+1),third=mesh.index.getX(start+2)
      assert(first!==second&&second!==third&&first!==third)
      references[first]=references[second]=references[third]=1
    }
    assert(references.every(Boolean))
  }
  let clearance=Infinity,radius=0,crown=0,burial=Infinity
  for(let site=0;site<soil.count;site++)radius=Math.max(radius,Math.hypot(soil.getX(site)-east,soil.getZ(site)-south))
  for(let site=0;site<palm.count;site++)crown=Math.max(crown,Math.hypot(palm.getX(site)*pose[0],palm.getZ(site)*pose[10]))
  for(let section=0;section<(quality>.8?96:48);section++){
    const toe=1+section*9
    burial=Math.min(burial,groundAt(soil.getX(toe),soil.getZ(toe))-soil.getY(toe))
  }
  const offset=point=>[point.x-(point.width+5.52)*point.rx-east,point.z-(point.width+5.52)*point.rz-south]
  for(let index=0;index<path.count;index++){
    const [start,depth]=offset(path.get(index)),[end,far]=offset(path.get(index+1))
    const across=end-start,along=far-depth
    const ratio=Math.max(0,Math.min(1,-(start*across+depth*along)/(across**2+along**2)))
    clearance=Math.min(clearance,Math.hypot(start+ratio*across,depth+ratio*along))
  }
  const reserve=quality>.8?(wet?.51:.26):0
  assert(burial>.64&&clearance-radius>.6&&clearance-crown>reserve)
  assert(bed.attributes.normal.normalized&&bed.attributes.color.normalized)
  let joints=0,buds=0
  if(quality>.8){
    for(let seam=0;seam<24;seam++){
      const site=1+96*9+seam*12
      for(let row=site;row<site+12;row+=2){
        const gap=Math.hypot(soil.getX(row+1)-soil.getX(row),soil.getZ(row+1)-soil.getZ(row))
        assert(Math.abs(gap-.018)<.0002)
      }
      joints++
    }
    const pigment=bed.attributes.color.array
    for(let site=0;site<soil.count;site++){
      if(pigment[site*3]===204&&pigment[site*3+1]>120&&pigment[site*3+2]<35){
        assert(bed.attributes.normal.getY(site)>.95)
        buds++
      }
    }
    assert.equal(buds,320)
  }
  const levels=[]
  for(const distance of [200,115,32]){
    const camera={matrixWorld:tree.matrixWorld.clone().makeTranslation(east+distance,soil.getY(0),south)}
    garden.onBeforeRender(null,scene,camera)
    levels.push((bed.drawRange.count+tree.geometry.index.count)/3)
  }
  assert(levels[0]>0&&levels[0]<levels[1]&&levels[1]<levels[2])
  assert.equal(bed.drawRange.count,bed.index.count)
  const bytes=Object.values(bed.attributes).reduce((total,attr)=>total+attr.array.byteLength,bed.index.array.byteLength)
  const fixtureGap=gardenClearance(environment,path,tree,radius,{quality,wet,race:!wet})
  return {levels,bytes,margin:clearance-radius,fixtureGap,burial,crown,joints,buds}
}

function contactGeometry(scene,boats,quality,wet,ShaderLib,reflectionShader){
  const ribbons=[],hulls=[]
  scene.traverse(mesh=>{
    if(mesh.name==='hercules-water-contact')ribbons.push(mesh)
    if(mesh.name==='yacht-hulls')hulls.push(mesh.geometry)
  })
  const motion={...ShaderLib.basic,uniforms:{}}
  scene.getObjectByName('yacht-hulls').material.onBeforeCompile(motion)
  const {boatRise:lift,boatTilt:tilt,boatLevel:water}=motion.uniforms
  if(quality<=.8){
    assert.equal(ribbons.length,0)
    assert(!lift&&!tilt&&!water)
    return null
  }
  assert(ribbons.length>0)
  if(reflectionShader){
    assert.equal(reflectionShader.uniforms.boatRise,lift)
    assert.equal(reflectionShader.uniforms.boatTilt,tilt)
  }
  scene.userData.update({x:0,y:0,z:0,clock:2.57})
  const shore=scene.getObjectByName('hercules-quay').geometry.attributes.position
  const foundation=scene.getObjectByName('hercules-yacht-club').geometry.attributes.position
  const level=boats.values().next().value[13]+.03,expected=[]
  const moved=(vessel,east,up,south)=>{
    const centerEast=tilt.value[4*vessel],centerSouth=tilt.value[4*vessel+1]
    const roll=tilt.value[4*vessel+2],pitch=tilt.value[4*vessel+3]
    const norm=Math.hypot(roll,pitch),angle=Math.asin(norm)
    if(!norm)return [east,up+lift.value[vessel],south]
    const across=(east-centerEast)*(roll/norm)+(south-centerSouth)*(pitch/norm)
    const shift=across*(Math.cos(angle)-1)-(up-water.value)*norm
    return [east+shift*roll/norm,water.value+lift.value[vessel]+norm*across+Math.cos(angle)*(up-water.value),south+shift*pitch/norm]
  }
  const footings=new Set()
  let eastSum=0,southSum=0
  for(let site=0;site<foundation.count;site++){
    if(foundation.getY(site)!==foundation.getY(0))continue
    const east=foundation.getX(site),south=foundation.getZ(site)
    if(footings.has(`${east},${south}`))continue
    footings.add(`${east},${south}`)
    eastSum+=east;southSum+=south
  }
  let triangles=0,boatsides=0,quay=0,piers=0,bytes=0,error=0,club=0
  for(const hull of hulls){
    const points=hull.attributes.position
    for(let site=0;site<hull.index.count;site+=3){
      const bottom=hull.index.array[site],top=hull.index.array[site+1]
      if(points.getY(bottom)>=level||points.getY(top)<=level)continue
      const next=hull.index.array[site+2]
      for(const foot of [bottom,next]){
        const vessel=hull.attributes.vesselId.getX(foot)
        assert.equal(vessel,hull.attributes.vesselId.getX(top))
        const lower=moved(vessel,points.getX(foot),points.getY(foot),points.getZ(foot))
        const upper=moved(vessel,points.getX(top),points.getY(top),points.getZ(top))
        const ratio=(level-lower[1])/(upper[1]-lower[1])
        assert(ratio>0&&ratio<1)
        const edgeLength=Math.hypot(points.getX(foot)-points.getX(top),points.getY(foot)-points.getY(top),points.getZ(foot)-points.getZ(top))
        assert(Math.abs(Math.hypot(...upper.map((point,index)=>point-lower[index]))-edgeLength)<1e-8)
        expected.push([lower[0]*(1-ratio)+upper[0]*ratio,lower[2]*(1-ratio)+upper[2]*ratio])
      }
    }
  }
  assert.equal(expected.length,boats.size*64)
  const shoreSamples=new Set()
  for(let site=20;site<shore.count-24;site+=32){
    for(const corner of [site,site+1])shoreSamples.add(`${shore.getX(corner)},${shore.getZ(corner)}`)
  }
  const hullSamples=[]
  for(const mesh of ribbons){
    const shape=mesh.geometry,{position,uv,hullSlide}=shape.attributes
    if(hullSlide){
      const foam={...ShaderLib.basic,uniforms:{}}
      mesh.material.onBeforeCompile(foam)
      assert.equal(foam.uniforms.boatRise,lift)
      assert.equal(foam.uniforms.boatTilt,tilt)
      assert.equal(hullSlide.count,position.count)
      bytes+=hullSlide.array.byteLength
    }
    assert(uv.normalized&&position.array.every(Number.isFinite))
    assert(shape.index.array.every(index=>index<position.count))
    triangles+=shape.index.count/3
    bytes+=position.array.byteLength+uv.array.byteLength+shape.index.array.byteLength
    const {center,radius}=shape.boundingSphere
    for(const distance of [radius+300,0]){
      const camera={matrixWorld:mesh.matrixWorld.clone().makeTranslation(center.x+distance,center.y,center.z)}
      mesh.onBeforeRender(null,scene,camera)
      assert.equal(shape.drawRange.count,distance?0:shape.index.count)
    }
    for(let site=0;site<position.count;site+=2){
      const east=position.getX(site),south=position.getZ(site)
      assert(Math.abs(position.getY(site)-level)<.00001)
      assert.equal(position.getY(site),position.getY(site+1))
      const width=Math.hypot(east-position.getX(site+1),south-position.getZ(site+1))
      assert(width>.2&&width<1.62)
      assert.equal(uv.getX(site),0);assert.equal(uv.getX(site+1),1)
      const amount=uv.array[site*2+1]
      if(amount===143){
        const vessel=hullSlide.getX(site)
        assert(vessel>0&&vessel<lift.value.length)
        const roll=tilt.value[4*vessel+2],pitch=tilt.value[4*vessel+3]
        const along=-hullSlide.getZ(site),across=-hullSlide.getY(site)
        const cosine=Math.sqrt(1-roll*roll-pitch*pitch)
        const projection=roll*across+pitch*along
        const origin=moved(vessel,east,level,south)
        const shift=(level-origin[1])/(cosine+projection)
        boatsides++
        hullSamples.push([origin[0]+shift*(across-roll*(1+projection/(1+cosine))),origin[2]+shift*(along-pitch*(1+projection/(1+cosine)))])
      }
      else if(amount===201){
        const liner=scene.getObjectByName('hercules-passenger-ship')
        assert(liner&&Math.abs(width-1.17)<.0001)
        assert((position.getX(site+1)-east)*(east-416.22)+(position.getZ(site+1)-south)*(south-90)>0)
      }
      else if(amount===210){quay++;shoreSamples.delete(`${east},${south}`)}
      else if(amount===229){
        assert(footings.has(`${east},${south}`))
        const towardSea=(position.getX(site+1)-east)*(east-eastSum/footings.size)+(position.getZ(site+1)-south)*(south-southSum/footings.size)
        assert(towardSea>0)
        club++
      }
      else{assert(amount===184||amount===255);piers++}
    }
  }
  assert.equal(shoreSamples.size,0)
  assert(club>footings.size*.5&&club<footings.size)
  assert.equal(hullSamples.length,expected.length)
  for(const points of [hullSamples,expected])points.sort((left,right)=>left[0]-right[0])
  for(let index=0;index<expected.length;index++){
    const [east,south]=expected[index]
    let nearest=Infinity
    for(let other=index;other>=0&&hullSamples[other][0]>east-.001;other--){
      nearest=Math.min(nearest,Math.hypot(east-hullSamples[other][0],south-hullSamples[other][1]))
    }
    for(let other=index+1;other<hullSamples.length&&hullSamples[other][0]<east+.001;other++){
      nearest=Math.min(nearest,Math.hypot(east-hullSamples[other][0],south-hullSamples[other][1]))
    }
    error=Math.max(error,nearest)
  }
  assert(error<.0002&&piers>0,`floating waterline error ${error}`)
  const {vertexShader,fragmentShader}=ShaderLib.basic,shader={vertexShader,fragmentShader,uniforms:{}}
  ribbons[0].material.onBeforeCompile(shader)
  for(const name of ['monaco-palace-cypresses','monaco-rock-pines']){
    const grove=scene.getObjectByName(name)
    const leaves={vertexShader:ShaderLib.lambert.vertexShader,fragmentShader:ShaderLib.lambert.fragmentShader,uniforms:{}}
    grove.material.onBeforeCompile(leaves)
    assert.equal(leaves.uniforms.groveTime,shader.uniforms.waveTime)
    const {x:east,y:south}=leaves.uniforms.groveWind.value
    assert(Math.abs(Math.hypot(east,south)-(wet?.16:.081))<.00001)
    assert(leaves.vertexShader.includes('smoothstep(.11,1.,position.y)'))
    assert(leaves.vertexShader.includes('transformed.z+=dot(drift,longitudinal)'))
    const poses=grove.instanceMatrix.array
    for(let base=0;base<poses.length;base+=16){
      const across=poses[base],side=poses[base+2],forward=poses[base+8],along=poses[base+10]
      const localEast=(east*across+south*side)/(across*across+side*side)
      const localSouth=(east*forward+south*along)/(forward*forward+along*along)
      assert(Math.abs(across*localEast+forward*localSouth-east)<.00001)
      assert(Math.abs(side*localEast+along*localSouth-south)<.00001)
    }
  }
  if(quality>=2)checkHullWash(scene,ShaderLib,shader.uniforms.waveTime)
  const stone={vertexShader:ShaderLib.standard.vertexShader,fragmentShader:ShaderLib.standard.fragmentShader,uniforms:{}}
  const pavement=scene.getObjectByName('hercules-quay').material
  pavement.onBeforeCompile(stone)
  const grain=pavement.bumpMap
  assert(grain.isDataTexture&&grain.generateMipmaps&&grain.image.data.byteLength===65536)
  assert(grain.image.data.some(pixel=>pixel>185)&&grain.image.data.some(pixel=>pixel<67))
  assert.equal(stone.uniforms.pavingRain.value,Number(wet))
  assert(stone.vertexShader.includes('stoneLocation=position.xz'))
  assert(stone.fragmentShader.includes('wash-=(.86+.30*pavingRain)*(.034*surge+.066*swell)'))
  const rocks={...ShaderLib.standard,uniforms:{}}
  const tidal=scene.getObjectByName('hercules-breakwater-stone').material
  tidal.onBeforeCompile(rocks)
  assert.equal(tidal.defines.HARBOR_STONE,1)
  assert.equal(rocks.uniforms.washClock,shader.uniforms.waveTime)
  assert.equal(rocks.uniforms.waveStrength.value,wet?1.16:.86)
  assert(stone.fragmentShader.includes('mix(blocks,aggregate,isWalk)')&&stone.fragmentShader.includes('slabSlope'))
  assert.equal(stone.uniforms.washClock,shader.uniforms.waveTime)
  assert(stone.vertexShader.includes('paving=quaySite;')&&stone.fragmentShader.includes('float damp='))
  assert(stone.vertexShader.includes('fixture=furnitureSite/512.;')&&stone.fragmentShader.includes('length(foot)'))
  assert(stone.fragmentShader.includes('roughnessFactor,.29,damp)'))
  const wall={vertexShader:ShaderLib.standard.vertexShader,fragmentShader:ShaderLib.standard.fragmentShader,uniforms:{}}
  scene.getObjectByName('monaco-retaining-wall').material.onBeforeCompile(wall)
  assert(Math.abs(wall.uniforms.wallTide.value-(level-.072))<.0001)
  assert.equal(wall.uniforms.wallRain.value,Number(wet))
  assert(wall.vertexShader.includes('weathering=wallSite/vec3(256.,256.,5.);'))
  assert.equal(wall.fragmentShader.split('textureGrad(map,stoneUv').length,4)
  assert(wall.fragmentShader.includes('perturbNormalArb(-vViewPosition,normal,gradient,faceDirection)'))
  assert(wall.fragmentShader.includes('float wetBand=')&&wall.fragmentShader.includes('roughnessFactor,.32,wetBand)'))
  assert(shader.uniforms.coastMask.value.isDataTexture)
  if(reflectionShader){
    assert.equal(shader.uniforms.waveTime,reflectionShader.uniforms.waveTime)
    assert.equal(shader.uniforms.coastMask.value,reflectionShader.uniforms.coastMask.value)
    const flow=shader.fragmentShader.match(/vec2 drift=sin[\s\S]*?waveTime\*\.92;/)
    assert(flow&&reflectionShader.fragmentShader.includes(flow[0]))
  }
  assert.equal(shader.uniforms.washReach.value,wet?137:205)
  assert(shader.fragmentShader.includes('fwidth(band)')&&shader.vertexShader.includes('washFade='))
  return {triangles,bytes,boatsides,quay,piers,club,error}
}

function shadowCoverage({Scene,ShaderLib,dispose,waterShadows}){
  const data=new Uint8Array(128*128).fill(157)
  data[42*128+85]=156
  const mask={image:{data,width:128,height:128}},bounds={x:0,y:0,z:1}
  for(const count of [1,3]){
    const scene=new Scene()
    const poses=[[28,0,41,.26,1],[84,0,42,.53,1],[5,0,5,0,1]]
    waterShadows(scene,poses.slice(0,count),{mask,bounds,monaco:true})
    const mesh=scene.getObjectByName('boat-shadows')
    const {vertexShader,fragmentShader}=ShaderLib.basic,shader={vertexShader,fragmentShader,uniforms:{}}
    mesh.material.onBeforeCompile(shader)
    const {data:alpha,width,height}=mesh.material.map.image
    assert.equal(alpha.byteLength,width*height)
    assert(shader.fragmentShader.includes('diffuseColor.a*=texture2D(map,vMapUv).r;'))
    assert.equal(mesh.material.color.getHex(),0x0c202d)
    for(let row=0;row<height;row++)for(let col=0;col<width/2;col++){
      const site=row*width+col
      assert.equal(alpha[site],alpha[row*width+width-col-1])
      if(!row||row===height-1||!col)assert.equal(alpha[site],0)
      if(col)assert(alpha[site]>=alpha[site-1])
      if(row)assert(Math.abs(alpha[site]-alpha[site-width])<15)
    }
    if(count===1){
      assert.equal(mesh.geometry.attributes.waterOnly,undefined)
      assert.equal(shader.uniforms.coastMask,undefined)
    }else{
      assert.deepEqual([...mesh.geometry.attributes.waterOnly.array],[1,0,0])
      assert(shader.fragmentShader.includes('if(openWater<.5)'))
      assert.equal(shader.uniforms.coastMask.value,mask)
    }
    dispose(scene)
  }
}

function flatProjection(){
  for(const above of [.121,.53,1.7,6,23])for(const height of [2.141,5.05,8.62,11.7]){
    const far=above/(above+height)
    for(let row=0;row<=64;row++)for(let col=0;col<=64;col++){
      const depth=row/64,across=col/64
      const scale=above/(above+depth*height),mix=(1-scale)/(1-far)
      const horizontal=(1-mix)*across+mix*across*far,vertical=mix*far
      const ratio=1-vertical*height/above
      assert(ratio>.001)
      assert(Math.abs(horizontal/ratio-across)<1e-10&&Math.abs(vertical/ratio-depth)<1e-10)
    }
  }
  for(const height of [.4,2,15,68])for(const start of [0,3.81]){
    const end=start?33:8.62,near=height/(height+start),far=height/(height+end)
    for(const rise of [.02,.23,.47,.68,.997]){
      const level=start+rise*(end-start),ratio=height/(height+level)
      const blend=(ratio-near)/(far-near)
      const recovered=((1-blend)*near*start+blend*far*end)/ratio
      assert(Math.abs(level-recovered)<1e-10)
    }
  }
}

function checkHullProjection(scene,reflection,shader){
  const poses=reflection.instanceMatrix.array,profiles=reflection.geometry.attributes.cabinProfile
  const reduction=reflection.geometry.attributes.cabinReduction
  assert.equal(reduction.count,reflection.count)
  assert(reduction.array.every(Number.isFinite))
  assert(shader.vertexShader.includes('middle=max(middle,sill-secondStep*setback)'))
  assert(shader.fragmentShader.includes('upperContour.zw,smoothstep(5.56,6.2,level)'))
  assert(shader.fragmentShader.includes('float crossWave=sin(crossPhase)'))
  assert(shader.fragmentShader.includes('pixelHeight*vesselHeight*3.08'))
  assert(shader.fragmentShader.includes('dot(footprint,vec2(22.8,44.3))'))
  assert(shader.fragmentShader.includes('smoothstep(-.018-penumbra,.028+penumbra,inset)'))
  assert(!shader.fragmentShader.includes('fwidth(phase)'))
  const hulls=[]
  scene.traverse(mesh=>{
    if(mesh.name!=='yacht-hulls')return
    const {position}=mesh.geometry.attributes
    for(let site=0;site<position.count;site++){
      if(position.getY(site)>=poses[13])continue
      hulls.push({position,site,coating:mesh.geometry.attributes.coating,cabinStation:mesh.geometry.attributes.cabinStation})
      site+=63
    }
  })
  assert.equal(hulls.length,reflection.count)
  const matched=new Set()
  let error=0,samples=0
  for(let index=0;index<hulls.length;index++){
    const base=index*16
    const bowEast=poses[base+12]-14.8*.79*poses[base+8],bowSouth=poses[base+14]-14.8*.79*poses[base+10]
    const boat=hulls.find(({position,site})=>Math.hypot(position.getX(site)-bowEast,position.getZ(site)-bowSouth)<.001)
    assert(boat&&!matched.has(boat))
    matched.add(boat)
    const {position,site,coating,cabinStation}=boat
    const scale=Math.hypot(poses[base+8],poses[base+10]),width=Math.hypot(poses[base],poses[base+2])
    if(coating){
      const heading=(coating.getX(site+256)-3)*Math.PI/248
      const lateral=Math.abs(Math.cos(heading)*poses[base+8]-Math.sin(heading)*poses[base+10])/scale
      assert(lateral<Math.sin(Math.PI/496)+.000001)
    }
    const sections=profiles.getW(index)?shader.uniforms.cruiserStations.value:shader.uniforms.yachtStations.value
    assert.equal(sections.length,17)
    const layers=Math.round((poses[base+5]/scale-2.5)/2.04)
    assert(layers>=1&&layers<=3)
    const rim=[],deck=[],cabins=Array.from({length:layers},()=>({sill:[],glass:[]}))
    const rake=reduction.getW(index)
    assert(rake>.7&&rake<1)
    if(layers===1)assert(!reduction.getX(index)&&!reduction.getY(index)&&!reduction.getZ(index))
    let portlights=0
    for(let station=0;station<32;station++){
      const progress=slot=>profiles.getW(index)?Math.min(1,Math.min(slot,32-slot)/14):(1-Math.cos(Math.PI*slot/16))/2
      const onSide=slot=>progress(slot)>.19&&progress(slot)<.84
      if(onSide(station)&&onSide(station+1))portlights++
    }
    const cabinBase=site+4*64+33+4*portlights
    if(coating)for(let corner=site+4*64+33;corner<cabinBase;corner++){
      assert.equal(coating.getX(corner),252+(corner-site-4*64-33)%4)
    }
    if(coating)for(let layer=0;layer<layers;layer++){
      const band=cabinBase+layer*(3*64+33+8*4)+64
      let length=0
      const stops=[]
      for(let station=0;station<32;station++){
        const current=band+station*2,next=band+(station+1)%32*2
        assert.equal(cabinStation.getX(current),cabinStation.getX(current+1))
        stops.push(length)
        length+=Math.hypot(position.getX(next)-position.getX(current),position.getZ(next)-position.getZ(current))
      }
      for(let station=0;station<32;station++){
        const phase=stops[station]*256/length
        assert(Math.abs(cabinStation.getX(band+station*2)-phase)<.51)
      }
    }
    for(let station=0;station<32;station++){
      const bottom=site+station*2,top=bottom+1
      const blend=(poses[base+13]-position.getY(bottom))/(position.getY(top)-position.getY(bottom))
      const east=position.getX(bottom)*(1-blend)+position.getX(top)*blend-poses[base+12]
      const south=position.getZ(bottom)*(1-blend)+position.getZ(top)*blend-poses[base+14]
      rim.push([east,south])
      const capture=(shape,vertex)=>shape.push([position.getX(vertex)-poses[base+12],position.getZ(vertex)-poses[base+14]])
      capture(deck,site+193+station*2)
      for(const [layer,{sill,glass}] of cabins.entries()){
        const start=cabinBase+layer*(3*64+33+8*4)+1+station*2
        capture(sill,start);capture(glass,start+64)
        if(coating){assert.equal(coating.getX(start+63),0);assert.equal(coating.getX(start+64),2)}
      }
    }
    for(let step=0;step<36;step++){
      const angle=step*Math.PI/18,cosine=Math.cos(angle),sine=Math.sin(angle)
      const across=Math.abs(cosine*poses[base]+sine*poses[base+2]),along=cosine*poses[base+8]+sine*poses[base+10]
      let rendered=0,rail=0
      const outlines=Array(layers).fill(0)
      for(const {x,y,z,w} of sections){
        const end=x*across+y*along,depth=profiles.getX(index)+(y+.95)/13.85*profiles.getY(index)
        rendered=Math.max(rendered,end*(z+w*.065/scale))
        rail=Math.max(rail,end*1.02)
        const back=reduction.getX(index)+(y+.95)/13.85*reduction.getY(index)
        const lateral=x/3.7*across*scale/width
        const first=lateral*profiles.getZ(index)+depth*along,delta=lateral*reduction.getZ(index)+back*along
        for(let layer=0;layer<layers;layer++)outlines[layer]=Math.max(outlines[layer],first-delta*layer/Math.max(1,layers-1))
      }
      const compare=(outline,edge)=>{
        let expected=0
        for(const [east,south] of outline)expected=Math.max(expected,east*cosine+south*sine)
        error=Math.max(error,Math.abs(edge-expected))
        samples++
      }
      compare(rim,rendered);compare(deck,rail)
      for(const [layer,{sill,glass}] of cabins.entries()){
        compare(sill,outlines[layer]);compare(glass,outlines[layer]*rake)
        assert(outlines[layer]>0&&outlines[layer]<=(layer?outlines[layer-1]:rail))
      }
      assert(rendered>0&&rendered<=rail)
    }
  }
  assert(error<.0002,`vessel contour ${error}`)
  return {error,samples}
}

function checkBlinds(shape,material,quality,shop=false){
  const {position,blind,glazing,normal}=shape.attributes
  assert.equal(!!material.defines.PORT_INTERIOR,quality>=2)
  if(quality>=2){
    const shader={vertexShader:'#include <begin_vertex>',fragmentShader:'#include <emissivemap_fragment>',uniforms:{}}
    material.onBeforeCompile(shader)
    const scale=shader.uniforms.paneScale.value
    assert.equal(scale.x,shop?1/.99:1/2.18)
    assert.equal(scale.y,shop?1/2.17:1/2.93)
    assert(shader.vertexShader.includes('position-cameraPosition')&&shader.fragmentShader.includes('min(distanceToWall.x,distanceToWall.y)'))
  }
  assert(!blind.normalized&&blind.array.byteLength===position.count)
  const shades=new Set()
  let windows=0
  for(let start=0;start<blind.count;start++){
    if(glazing.getX(start)===0||position.getY(start+2)-position.getY(start)<2){
      assert.equal(blind.getX(start),0)
      continue
    }
    const shade=blind.getX(start)/4
    assert(Number.isInteger(shade)&&shade>0&&shade<=63)
    for(let slot=0;slot<4;slot++){
      assert.equal(blind.getX(start+slot),shade*4+slot)
      assert.equal(glazing.getX(start+slot),1)
      const right=normal.getZ(start+slot),forward=-normal.getX(start+slot)
      const along=position.getX(start+1)-position.getX(start),depth=position.getZ(start+1)-position.getZ(start)
      assert(right*along+forward*depth>.97*Math.hypot(along,depth))
    }
    shades.add(shade);windows++;start+=3
  }
  assert(shades.size>=8)
  return windows
}

function checkArcades(scene,path,groundAt,quality,waterfront,Raycaster){
  const site=waterfront(path.track,path),arches=[],footings=[],obstacles=[]
  const buildings=site.site.buildings
  let nearby=0,distant=0,clearance=Infinity,burial=Infinity,panes=0,shops=0
  scene.traverse(mesh=>{
    if(mesh.isMesh&&mesh.name!=='monaco-port-arcades'&&!mesh.material.transparent)obstacles.push(mesh)
    if(mesh.name==='monaco-port-arcades'){
      arches.push(mesh)
      const shape=mesh.geometry,{center,radius}=shape.boundingSphere
      assert(shape.attributes.color.normalized&&shape.attributes.normal.normalized)
      assert(shape.attributes.position.array.every(Number.isFinite))
      assert(shape.index.array.every(index=>index<shape.attributes.position.count))
      const {glazing,position,color}=shape.attributes
      assert.equal(!!glazing,quality>.8)
      if(glazing){
        shops+=checkBlinds(shape,mesh.material,quality,true)
        assert(glazing.normalized&&glazing.count===position.count)
        assert.equal(mesh.material.customProgramCacheKey(),scene.getObjectByName('hercules-yacht-club').material.customProgramCacheKey())
        for(let vertex=0;vertex<position.count;vertex+=4){
          for(let corner=1;corner<4;corner++)assert.equal(glazing.getX(vertex),glazing.getX(vertex+corner))
          if(!glazing.getX(vertex))continue
          panes++
          const height=position.getY(vertex+2)-position.getY(vertex)
          assert(Math.abs(height-.85)<.00002||Math.abs(height-2.17)<.00002)
          assert(color.getY(vertex)<color.getY(vertex+2))
        }
      }
      nearby+=shape.index.count/3
      if(quality<=.8)distant+=shape.index.count/3
      else{
        const camera={matrixWorld:mesh.matrixWorld.clone().makeTranslation(center.x+radius+210,center.y,center.z)}
        mesh.onBeforeRender(null,scene,camera)
        distant+=shape.drawRange.count/3
        camera.matrixWorld.makeTranslation(center.x,center.y,center.z)
        mesh.onBeforeRender(null,scene,camera)
        assert.equal(shape.drawRange.count,shape.index.count)
      }
    }
    if(!mesh.isInstancedMesh||mesh.geometry.type!=='BoxGeometry')return
    const values=mesh.instanceMatrix.array
    for(let base=0;base<values.length;base+=16){
      if(Math.abs(Math.hypot(values[base],values[base+2])-17.8)<.0001)footings.push(values.subarray(base,base+16))
    }
  })
  assert(buildings.length===6&&arches.length>0&&nearby>0)
  const expected=buildings.reduce((sum,{bays,floors})=>sum+4*bays+floors*(2+bays*(quality>=2?2:1)),0)
  assert.equal(panes,quality>.8?expected:0)
  assert.equal(shops,quality>.8?140:0)
  assert(quality>.8?nearby>distant:nearby===distant)
  for(const {point,east,south,span} of buildings){
    assert(site.reserved(east,south))
    const bottom=footings.find(matrix=>Math.hypot(matrix[12]-east,matrix[14]-south)<.001)
    assert(bottom)
    for(const across of [-8.9,8.9])for(const along of [-span/2-.48,span/2+.48]){
      const bed=groundAt(east+point.rx*across+point.rz*along,south+point.rz*across-point.rx*along)
      burial=Math.min(burial,bed-(bottom[13]-bottom[5]/2))
    }
    for(const other of path.points){
      const dx=other.x-east,dz=other.z-south
      const lateral=Math.max(0,Math.abs(dx*point.rx+dz*point.rz)-9.25)
      const depth=Math.max(0,Math.abs(dx*point.rz-dz*point.rx)-span*.5-.55)
      clearance=Math.min(clearance,Math.hypot(lateral,depth)-other.width-5.52)
    }
  }
  assert(clearance>2&&burial>1.29)
  const rays=new Raycaster(),hits=[]
  for(const [station,section] of [[1806,0],[2832,4]]){
    const base=path.get(Math.round(station/path.step)),eye=base.clone(),target=eye.clone()
    const {point,east,south}=buildings[section]
    eye.y+=1
    target.set(east-point.rx*8.51,point.y-(point.width+5.52)*point.bank+4.84,south-point.rz*8.51)
    const direction=target.sub(eye).normalize()
    assert(direction.x*base.rz-direction.z*base.rx>.77)
    rays.set(eye,direction)
    rays.far=100
    const result=rays.intersectObjects(arches,false)
    assert(result.length>0)
    rays.far=result[0].distance-.03
    const blocked=rays.intersectObjects(obstacles,false)
    assert(!blocked.length,`port residence at ${station} blocked by ${blocked[0]?.object.name} at ${blocked[0]?.distance}`)
    hits.push(result[0].distance)
  }
  return {nearby,distant,clearance,burial,hits,panes,shops}
}

function checkEnsign(scene,quality,flag,columns){
  const cloth=flag.geometry.attributes.position
  const stride=columns+1,half=cloth.count/2
  const initial=cloth.array.slice()
  for(const clock of [1.13,1.14,3.82,0]){
    scene.userData.update({x:flag.position.x,z:flag.position.z,clock})
    flag.onBeforeRender()
    assert.deepEqual(cloth.array.subarray(3*(half-stride),3*half),cloth.array.subarray(3*half,3*(half+stride)))
    for(let row=0;row<cloth.count;row+=stride){
      assert.equal(cloth.getX(row),0);assert.equal(cloth.getZ(row),0)
      let run=0
      for(let site=row+1;site<row+stride;site++)run+=Math.hypot(cloth.getX(site)-cloth.getX(site-1),cloth.getY(site)-cloth.getY(site-1),cloth.getZ(site)-cloth.getZ(site-1))
      assert(Math.abs(run-2.88)<.00001)
    }
    if(clock>0&&quality>.8)assert.notDeepEqual(cloth.array,initial)
    else assert.deepEqual(cloth.array,initial)
  }
}

function checkRetainingView(scene,path,Raycaster){
  const wall=scene.getObjectByName('monaco-retaining-wall'),points=wall.geometry.attributes.position
  const eye=path.get(Math.round(1958/path.step)).clone(),target=eye.clone(),foot=eye.clone()
  const start=Math.floor(347/path.step),bays=new Set()
  eye.y+=2
  for(let station=602;station<=767;station+=15){
    const row=(Math.round(station/path.step)-start)*6
    target.fromBufferAttribute(points,row+3).lerp(foot.fromBufferAttribute(points,row+4),.5)
    const distance=eye.distanceTo(target)
    const cast=new Raycaster(eye,target.sub(eye).normalize(),0,distance+.01)
    const hit=cast.intersectObject(wall,false)[0]
    if(!hit||Math.abs(hit.distance-distance)>.01)continue
    bays.add(Math.floor((row/6+start)/5))
  }
  assert(bays.size>=3,`retaining wall from 1958m ${bays.size} bays`)
  return bays.size
}

function checkCypresses(scene,path,quality,groundAt,pine=false){
  const mesh=scene.getObjectByName(pine?'monaco-rock-pines':'monaco-palace-cypresses')
  if(quality<=.8){assert(!mesh);return null}
  assert(mesh?.count>0)
  const values=mesh.instanceMatrix.array,shape=mesh.geometry
  const {position,normal}=shape.attributes
  let margin=Infinity,clearance=Infinity,rootError=0
  for(let vertex=0;vertex<position.count;vertex++){
    assert(Math.hypot(position.getX(vertex),position.getZ(vertex))<=(pine?1.01:1.001))
    assert(Math.abs(Math.hypot(normal.getX(vertex),normal.getY(vertex),normal.getZ(vertex))-1)<.0001)
  }
  for(let offset=0;offset<values.length;offset+=16){
    const east=values[offset+12],south=values[offset+14],level=values[offset+13]
    const radius=Math.hypot(values[offset],values[offset+2])
    rootError=Math.max(rootError,Math.abs(level-groundAt(east,south)))
    assert(level+position.getY(0)*values[offset+5]<groundAt(east,south)-.55)
    for(let prev=0;prev<offset;prev+=16){
      const extent=radius+Math.hypot(values[prev],values[prev+2])
      margin=Math.min(margin,Math.hypot(east-values[prev+12],south-values[prev+14])-extent*(pine?.91:1))
    }
    for(const point of path.points)clearance=Math.min(clearance,Math.hypot(point.x-east,point.z-south)-radius-point.width-5.52)
  }
  assert(rootError<.0002&&margin>(pine?-.0001:.36)&&clearance>20)
  const camera={matrixWorld:mesh.matrixWorld.clone().makeTranslation(-2000,0,-2000)}
  const nearby=shape.drawRange.count*mesh.count/3
  mesh.onBeforeRender(null,scene,camera)
  const distant=shape.drawRange.count*mesh.count/3
  assert(distant<nearby*.3&&shape.drawRange.start+shape.drawRange.count===shape.index.count)
  const reach=pine?quality>=2?214:146:quality>=2?227:163
  let nearSamples=0
  for(const point of path.points){
    let minimum=Infinity
    for(let site=12;site<values.length;site+=16){
      const distance=(point.x-values[site])**2+(point.z-values[site+2])**2
      minimum=Math.min(minimum,distance)
    }
    camera.matrixWorld.makeTranslation(point.x,point.y,point.z)
    mesh.onBeforeRender(null,scene,camera)
    assert.equal(shape.drawRange.start===0,minimum<reach*reach)
    if(!shape.drawRange.start)nearSamples++
  }
  assert(nearSamples>0&&nearSamples<path.count)
  camera.matrixWorld.makeTranslation(values[12],values[13],values[14])
  mesh.onBeforeRender(null,scene,camera)
  assert.equal(shape.drawRange.start,0)
  assert.equal(shape.drawRange.count*mesh.count/3,nearby)
  return {trees:mesh.count,margin,clearance,rootError,nearby,distant,nearSamples}
}

function checkButtresses(scene,path,quality,ShaderLib){
  const pillars=scene.getObjectByName('monaco-buttress'),pipes=scene.getObjectByName('monaco-downpipe')
  if(quality<=.8){assert(!pillars&&!pipes);return null}
  const {vertexShader,fragmentShader}=ShaderLib.standard,shader={vertexShader,fragmentShader,uniforms:{}}
  pillars.material.onBeforeCompile(shader)
  assert.equal(pillars.material.map,scene.getObjectByName('hercules-quay').material.bumpMap)
  assert(shader.vertexShader.includes('vMapUv=vMapUv*panel')&&shader.fragmentShader.includes('float leak='))
  assert.equal(pipes.geometry.parameters.radialSegments,quality>=2?12:8)
  let columns=0,plinths=0,downpipes=0,collars=0,margin=Infinity
  for(const mesh of [pillars,pipes]){
    const values=mesh.instanceMatrix.array
    let anchor
    for(let offset=0;offset<values.length;offset+=16){
      const width=Math.hypot(values[offset],values[offset+2]),height=values[offset+5]
      const length=Math.hypot(values[offset+8],values[offset+10])
      const east=values[offset+12],south=values[offset+14]
      if(mesh===pillars){
        if(Math.abs(length-.98)<.0001){columns++;continue}
        assert(Math.abs(length-1.45)<.0001&&Math.abs(width-1.11)<.0001)
        plinths++
      }else if(height>1){
        assert(Math.abs(width-.17)<.0001)
        anchor=offset;downpipes++
      }else{
        assert(Math.abs(width-.25)<.0001)
        assert.equal(east,values[anchor+12]);assert.equal(south,values[anchor+14])
        assert(Math.abs(values[anchor+13]-values[offset+13])<values[anchor+5]*.5)
        collars++
      }
      const radius=mesh===pillars?Math.hypot(width,length)*.5:width*.5
      for(let row=Math.round(1370/path.step);row<Math.round(2490/path.step);row++){
        const point=path.get(row)
        margin=Math.min(margin,Math.hypot(point.x-east,point.z-south)-radius-point.width-5.52)
      }
    }
  }
  const start=Math.floor(347/path.step),end=Math.floor(917/path.step)
  assert.equal(columns,Math.floor(end/5)-Math.floor((start-1)/5))
  assert(plinths>0&&downpipes>0&&collars>downpipes&&margin>.4)
  return {columns,plinths,downpipes,collars,margin}
}

function checkEntranceLanterns(scene,water,quality,ShaderLib){
  const lamps=scene.getObjectByName('hercules-lanterns'),steps=quality>=2?24:12
  const {position,normal,signalSide}=lamps.geometry.attributes
  const level=scene.getObjectByName('terrain-water').geometry.attributes.position.getY(0)
  assert.equal(lamps.geometry.index.count,steps*2*31*3)
  assert.equal(!!signalSide,quality>.8)
  for(let site=0;site<position.count;site++){
    const length=Math.hypot(normal.getX(site),normal.getY(site),normal.getZ(site))
    assert(Math.abs(length-1)<.00003)
    if(signalSide?.getX(site)){
      const height=position.getY(site)-level
      assert(Math.min(Math.abs(height-8.86),Math.abs(height-10.16))<.0001)
    }
  }
  if(!signalSide)return
  for(const side of [-1,1])assert.equal(signalSide.array.filter(value=>value===side).length,steps*4)
  const {vertexShader,fragmentShader}=ShaderLib.lambert,shader={vertexShader,fragmentShader,uniforms:{}}
  lamps.material.onBeforeCompile(shader)
  assert(shader.fragmentShader.includes('totalEmissiveRadiance+=lantern*lens'))
  assert(shader.vertexShader.includes('harborSignal(signalTime,signalSide)'))
  for(let site=0;site<position.count;site++)if(signalSide.getX(site)){
    const center=signalSide.getX(site)<0?shader.uniforms.redCenter.value:shader.uniforms.greenCenter.value
    assert(Math.abs(center.y-level-9.51)<.0001)
    assert(Math.abs(Math.hypot(center.x-position.getX(site),center.z-position.getZ(site))-1.19)<.0001)
  }
  if(water.uniforms.clubTiers){
    assert.equal(water.fragmentShader.match(/harborSignal\(harborDrift.z,/g)?.length,2)
    for(const clock of [.75,2.25,0]){
      scene.userData.update({clock,x:0,y:0,z:0})
      assert.equal(shader.uniforms.signalTime.value,clock)
      assert.equal(water.uniforms.harborDrift.value.z,clock)
    }
  }
}

function checkClubReflection(scene,shader,path,Raycaster){
  const club=scene.getObjectByName('hercules-yacht-club')
  const {x:east,y:south,z:rx,w:rz}=shader.uniforms.clubCenter.value
  const tiers=shader.uniforms.clubTiers.value
  const water=scene.getObjectByName('terrain-water').geometry.attributes.position.getY(0)
  const origin=path.get(0).clone(),direction=origin.clone()
  assert.equal(tiers.length,5)
  assert(Math.abs(Math.hypot(rx,rz)-1)<.00001)
  assert(shader.fragmentShader.includes('float clubWall(')&&shader.fragmentShader.includes('clubTiers[layer]'))
  assert(shader.fragmentShader.includes('if(byDocks||byClub)')&&shader.fragmentShader.includes('clubHit?1.:'))
  const surface=scene.getObjectByName('terrain-water').geometry.attributes.position
  let samples=0
  for(let vertex=0;vertex<surface.count;vertex++){
    const horizontal=surface.getX(vertex)-east,depth=surface.getZ(vertex)-south
    const across=-horizontal*rx-depth*rz,along=horizontal*rz-depth*rx
    if(across>tiers[0].z&&across<tiers[0].z+78&&Math.abs(along)<tiers[0].w)samples++
  }
  assert(samples>0,`no water near club facade ${east} ${south}`)
  let error=0,rays=0
  for(const [layer,tier] of tiers.entries()){
    const heights=layer===0?[.9]:[1.855,3.93]
    for(const height of heights){
      const base=layer===0?0:1.824+4.1*(layer-1),window=layer>0&&height<3
      const radius=tier.z-(window?1.77:layer===0?.3:0),straight=tier.w-(window?2.55:0)
      for(let step=0;step<12;step++){
        const angle=step*Math.PI/6,across=Math.cos(angle),along=Math.sin(angle)
        const cross=tier.x+(radius+3)*across,run=tier.y+(radius+3)*along+(step%6?Math.sign(along)*straight:0)
        origin.set(east-cross*rx+run*rz,water+base+height,south-cross*rz-run*rx)
        direction.set(across*rx-along*rz,0,across*rz+along*rx)
        const hit=new Raycaster(origin,direction,0,5).intersectObject(club,false)[0]
        assert(hit,`missing club wall ${layer} ${height} ${step}`)
        error=Math.max(error,Math.abs(hit.distance-3))
        rays++
      }
    }
  }
  assert(error<.1,`club reflection offset ${error}`)
  return {rays,error,samples}
}

function checkYachtClub(scene,path,quality,groundAt,Raycaster,ShaderLib,wet){
  const club=scene.getObjectByName('hercules-yacht-club'),shape=club.geometry
  const {position,normal}=shape.attributes,{center}=shape.boundingSphere
  assert(position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite))
  assert(shape.index.array.every(vertex=>vertex<position.count))
  let panelArea=0,clearance=Infinity,burial=Infinity,distant=shape.index.count/3,windows=0,footings=0,stays=0
  const obstacles=[]
  scene.traverse(mesh=>{
    if(mesh.isMesh&&mesh!==club&&!mesh.material.transparent)obstacles.push(mesh)
    if(!mesh.isInstancedMesh||mesh.geometry.type!=='BoxGeometry')return
    const transforms=mesh.instanceMatrix.array
    for(let base=0;base<transforms.length;base+=16){
      if(Math.abs(transforms[base+5]-.25)>.0001)continue
      const length=Math.hypot(transforms[base+8],transforms[base+10]),width=Math.hypot(transforms[base],transforms[base+2])
      if(Math.abs(length-20)<.001&&Math.abs(width-4)<.001)panelArea+=length*width
    }
  })
  assert(Math.abs(panelArea-160)<.001)
  const anchor=path.get(Math.round(1958/path.step)),eye=path.get(Math.round(1870/path.step)).clone()
  const target=anchor.clone(),axis=anchor.width+5.5+4.4+4.32+14.9
  for(let vertex=0;vertex<position.count;vertex++){
    const length=Math.hypot(normal.getX(vertex),normal.getY(vertex),normal.getZ(vertex))
    assert(Math.abs(length-1)<.001)
    if(position.getY(vertex)>position.getY(0)+.01)continue
    const east=position.getX(vertex),south=position.getZ(vertex)
    burial=Math.min(burial,groundAt(east,south)-position.getY(vertex))
    for(const point of path.points)clearance=Math.min(clearance,Math.hypot(point.x-east,point.z-south)-point.width-5.52)
  }
  assert(clearance>5&&burial>.5,`club ground ${clearance} ${burial}`)
  const cladding=(shape.index.count-(shape.userData.claddingStart??shape.index.count))/3
  assert.equal(cladding>0,quality>.8)
  assert(cladding<1500)
  if(quality>.8){
    const mask=shape.attributes.glazing
    windows=checkBlinds(shape,club.material,quality)
    assert(mask.normalized&&mask.count===position.count)
    assert(mask.array.includes(255)&&mask.array.includes(0))
    const {vertexShader,fragmentShader}=ShaderLib.standard,shader={vertexShader,fragmentShader,uniforms:{}}
    club.material.onBeforeCompile(shader)
    assert.equal(shader.uniforms.interiorLight.value,wet?.71:.43)
    assert(shader.fragmentShader.includes('screen*shades')&&shader.vertexShader.includes('floor(blind*.25)/63.'))
    assert(shader.vertexShader.includes('windowPanel=glazing;'))
    assert(shader.fragmentShader.includes('roughnessFactor,windowPanel)')&&shader.fragmentShader.includes('.36,windowPanel)'))
    const camera={matrixWorld:club.matrixWorld.clone().makeTranslation(center.x+345,center.y,center.z)}
    club.onBeforeRender(null,scene,camera)
    distant=shape.drawRange.count/3
    assert(shape.drawRange.count<shape.userData.claddingStart)
    assert(distant<shape.index.count/3)
    camera.matrixWorld.makeTranslation(center.x,center.y,center.z)
    club.onBeforeRender(null,scene,camera)
    assert.equal(shape.drawRange.count,shape.index.count)
    const level=scene.getObjectByName('terrain-water').geometry.attributes.position.getY(0)+1.824
    const localPoint=(out,along,rise)=>anchor.clone().set(anchor.x-(axis+out)*anchor.rx+anchor.rz*along,level+rise,anchor.z-(axis+out)*anchor.rz-anchor.rx*along)
    const reference=anchor.clone(),sample=anchor.clone(),sides=quality>=2?5:4
    let cable=position.count-14*sides*4
    for(const sign of [-1,1]){
      const end=localPoint(-2.82+sign*4.27,10,26.8)
      for(const along of [10,1.19,18.81]){
        const brace=along===10,out=-2.82+(brace?0:sign*6.36)
        const start=localPoint(out,along,brace?23.67:16.71)
        if(!brace){
          const down=reference.set(0,-1,0)
          const roof=new Raycaster(start,down,0,1).intersectObject(club,false)[0]
          assert(roof&&Math.abs(roof.distance-.31)<.001,`roof below support ${out},${along}`)
          footings++
        }
        const sections=brace?1:3
        for(const tip of [0,1]){
          reference.set(0,0,0)
          const base=cable+tip*((sections-1)*sides*4+1)
          for(let side=0;side<sides;side++)reference.add(sample.fromBufferAttribute(position,base+4*side))
          assert(reference.divideScalar(sides).distanceTo(tip?end:start)<.0002)
        }
        cable+=sections*sides*4
        stays++
      }
    }
    assert.equal(cable,position.count)
    for(const entry of [-31,14])for(const side of [-1,1]){
      const along=entry+side,offset=axis-16
      const start=anchor.clone().set(anchor.x-offset*anchor.rx+anchor.rz*along,level+1.48,anchor.z-offset*anchor.rz-anchor.rx*along)
      const direction=anchor.clone().set(-anchor.rx,0,-anchor.rz)
      const ray=new Raycaster(start,direction,0,6),door=ray.intersectObject(club,false)[0]
      assert(door&&Math.abs(door.distance-5.08)<.001&&mask.getX(door.face.a)===1)
    }
  }
  eye.y+=1
  target.set(anchor.x-axis*anchor.rx,anchor.y+4,anchor.z-axis*anchor.rz)
  const rays=new Raycaster(eye,target.sub(eye).normalize(),0,105),hit=rays.intersectObject(club,false)[0]
  assert(hit)
  rays.far=hit.distance-.05
  const blocked=rays.intersectObjects(obstacles,false)[0]
  assert(!blocked,`club view blocked by ${blocked?.object.name} at ${blocked?.distance}`)
  return {panelArea,burial,clearance,nearby:shape.index.count/3,distant,cladding,hit:hit.distance,windows,footings,stays}
}

function checkFurnitureShadows(scene,lamps,Raycaster){
  const pavement=scene.getObjectByName('hercules-quay')
  const {furnitureSite:local,position}=pavement.geometry.attributes
  assert(local.array instanceof Int16Array&&local.count===position.count)
  const start=pavement.position.clone(),down=start.clone().set(0,-1,0)
  let error=0,feet=0,bins=0
  function sample(matrix,base,bench,offset,shift){
    start.set(matrix[base+12],matrix[base+13]+.5,matrix[base+14])
    const hit=new Raycaster(start,down,0,1).intersectObject(pavement,false)[0]
    assert(hit,`missing paving under ${start.x}, ${start.z}`)
    const {a:first,b:second,c:third}=hit.face
    const basis=hit.barycoord
    const blend=axis=>(local[axis](first)*basis.x+local[axis](second)*basis.y+local[axis](third)*basis.z)/512
    assert.equal(local.getZ(first),bench?512:-512)
    error=Math.max(error,Math.hypot(blend('getX')-offset,Math.abs(blend('getY'))-shift))
  }
  const poses=lamps.instanceMatrix.array
  for(let base=0;base<lamps.count*16;base+=16)sample(poses,base,false,0,0)
  scene.traverse(mesh=>{
    if(!mesh.isInstancedMesh||mesh.geometry.type!=='BoxGeometry')return
    const matrix=mesh.instanceMatrix.array
    for(let base=0;base<mesh.count*16;base+=16){
      const height=matrix[base+5],width=Math.hypot(matrix[base],matrix[base+2]),length=Math.hypot(matrix[base+8],matrix[base+10])
      if(Math.abs(height-.46)<.0001&&Math.abs(width-.49)<.0001&&Math.abs(length-.11)<.0001){
        sample(matrix,base,true,0,.74);feet++
      }else if(Math.abs(height-.766)<.0001&&Math.abs(width-.43)<.0001&&Math.abs(length-.43)<.0001){
        sample(matrix,base,true,-.03,1.74);bins++
      }
    }
  })
  assert(feet===bins*2&&feet>0&&error<.0015,`fixture shading ${feet} ${bins} ${error}`)
  return {feet,bins,error}
}

function checkPromenade(scene,quay,entries,quality,wet,ShaderLib,Raycaster){
  const lamps=scene.getObjectByName('hercules-promenade-lamps'),poses=lamps.instanceMatrix.array
  const {position}=lamps.geometry.attributes
  assert.equal(lamps.geometry.index.count,quality>.8?18*10*6:6*6*6)
  if(quality>.8){
    const {normal}=lamps.geometry.attributes
    for(let site=17*20;site<position.count;site++)assert(position.getX(site)*normal.getX(site)+position.getZ(site)*normal.getZ(site)>.16)
    const camera={matrixWorld:lamps.matrixWorld.clone()}
    for(const offset of [110,0]){
      camera.matrixWorld.makeTranslation(poses[12],poses[13]+offset,poses[14])
      lamps.onBeforeRender(null,scene,camera)
      assert.equal(lamps.geometry.drawRange.count,(offset?17:18)*10*6)
    }
    const {vertexShader,fragmentShader}=ShaderLib.standard,shader={vertexShader,fragmentShader,uniforms:{}}
    lamps.material.onBeforeCompile(shader)
    assert(shader.fragmentShader.includes('totalEmissiveRadiance+=bulbColor'))
    assert.equal(shader.uniforms.bulbColor.value.r,wet?.46:.14)
  }
  assert(Math.abs(position.getY(0))<.00001)
  let station=8,total=0,count=0,error=0
  for(let site=8;site<quay.count-24;site+=32){
    const span=Math.hypot(quay.getX(site)-quay.getX(site+1),quay.getZ(site)-quay.getZ(site+1))
    for(;station<total+span;station+=32){
      const ratio=(station-total)/span
      const blend=(slot,axis)=>quay[axis](slot)*(1-ratio)+quay[axis](slot+1)*ratio
      const east=blend(site,'getX'),south=blend(site,'getZ')
      if(entries.some(([west,depth])=>Math.abs(west-east)<9&&Math.abs(depth-south)<5))continue
      const lateral=blend(site+2,'getX')-east,depth=blend(site+2,'getZ')-south
      const factor=.47/Math.hypot(lateral,depth),base=count*16
      error=Math.max(error,Math.hypot(east+factor*lateral-poses[base+12],south+factor*depth-poses[base+14],quay.getY(site)-poses[base+13]))
      count++
    }
    total+=span
  }
  assert.equal(lamps.count,count)
  assert(count>20&&error<.001)
  const shade=quality>.8?checkFurnitureShadows(scene,lamps,Raycaster):null
  return {count,error,shade}
}

function checkLifeRings(scene,rings,quality,wet){
  if(!rings)return
  const {geometry:shape}=rings,{position,normal,color}=shape.attributes
  const camera={matrixWorld:rings.matrixWorld.clone()},pose=rings.instanceMatrix.array
  const distance=wet?45:69
  for(const offset of [distance+1,distance-1]){
    camera.matrixWorld.makeTranslation(pose[12],pose[13]+offset,pose[14])
    rings.onBeforeRender(null,scene,camera)
    assert.equal(shape.drawRange.count/3,offset>distance?160:quality>=2?1440:768)
    assert.equal(shape.drawRange.start,offset>distance?shape.index.count-480:0)
  }
  let grips=0,wraps=0
  for(let site=0;site<position.count;site++){
    const east=position.getX(site),up=position.getY(site),depth=position.getZ(site)
    const radius=Math.hypot(east,up),tube=Math.hypot(radius-.27,depth)
    assert(Math.abs(Math.hypot(normal.getX(site),normal.getY(site),normal.getZ(site))-1)<.00003)
    if(radius>.4059)grips++
    if(tube>.074&&tube<.0761&&color.getY(site)>.9)wraps++
    assert(radius>=.27-.076-.00001&&radius<=.397+.009+.00001)
  }
  assert.equal(grips,4)
  assert.equal(wraps,quality>=2?80:32)
  return {grips,wraps,nearby:shape.drawRange.count/3,distant:160}
}

function checkRails(mesh,scene,quality){
  const {geometry:shape}=mesh,{position}=shape.attributes
  const {center,radius}=shape.boundingSphere
  const camera={matrixWorld:mesh.matrixWorld.clone()}
  const range=distance=>{
    camera.matrixWorld.makeTranslation(center.x+radius+distance,center.y,center.z)
    mesh.onBeforeRender(null,scene,camera)
    return shape.drawRange.count
  }
  assert.equal(range(277),0)
  const permanent=range(121),all=range(13)
  assert(permanent>0&&all===position.count)
  assert(quality>=2?all>permanent:all===permanent)
  const hull=mesh.parent.children.find(object=>object.name==='yacht-hulls').geometry.attributes.position
  const key=(array,index)=>`${array.getX(index)},${array.getY(index)},${array.getZ(index)}`
  const rails=new Set(),pillars=new Set(),anchors=new Set()
  for(let vertex=0;vertex<permanent;vertex+=2){
    if(position.getX(vertex)===position.getX(vertex+1)&&position.getZ(vertex)===position.getZ(vertex+1)){
      assert(position.getY(vertex+1)>position.getY(vertex))
      anchors.add(key(position,vertex));pillars.add(key(position,vertex+1))
    }else{
      rails.add(key(position,vertex));rails.add(key(position,vertex+1))
    }
  }
  for(const tip of pillars)assert(rails.has(tip))
  const posts=anchors.size
  assert(posts>0)
  for(let vertex=0;vertex<hull.count&&anchors.size;vertex++)anchors.delete(key(hull,vertex))
  assert.equal(anchors.size,0)
  const fenders=mesh.parent.children.find(object=>object.name==='yacht-fenders')
  if(fenders){
    const rigging=mesh.parent.children.find(object=>object.name==='yacht-rigging').geometry.attributes.position
    for(let line=rigging.count-fenders.count*2;line<rigging.count;line+=2)assert(pillars.has(key(rigging,line)))
  }
  return posts
}

function checkFenders(mesh,scene){
  const rig=mesh.parent.children.find(child=>child.name==='yacht-rigging')
  const {center,radius}=mesh.boundingSphere,camera={matrixWorld:mesh.matrixWorld.clone()}
  const ties=rig.geometry.attributes.position,permanent=ties.count-mesh.count*2
  const transforms=mesh.instanceMatrix.array,count=mesh.count
  for(const distance of [radius+180,0]){
    camera.matrixWorld.makeTranslation(center.x+distance,center.y,center.z)
    mesh.onBeforeRender(null,scene,camera);rig.onBeforeRender(null,scene,camera)
    assert.equal(mesh.count,distance?0:count)
    assert.equal(rig.geometry.drawRange.count,distance?permanent:ties.count)
  }
  for(let index=0;index<count;index++){
    const base=index*16,vertex=permanent+index*2+1
    assert.equal(ties.getX(vertex),transforms[base+12])
    assert.equal(ties.getZ(vertex),transforms[base+14])
    assert(Math.abs(ties.getY(vertex)-transforms[base+13]-transforms[base+5]*1.234)<.00001)
    assert(ties.getY(vertex-1)>ties.getY(vertex))
  }
  return count
}

function checkStandingRigging(flag,Raycaster){
  const lines=flag.parent.children.find(child=>child.name==='yacht-rigging').geometry.attributes.position
  const hull=flag.parent.children.find(child=>child.name==='yacht-hulls')
  const tip=flag.position.clone(),point=tip.clone(),previous=tip.clone()
  tip.y+=.64*flag.scale.x/.62
  const ray=new Raycaster(point,tip.clone().set(0,-1,0),0,.16)
  let stays=0,shrouds=0,error=0
  for(let vertex=1;vertex<lines.count;vertex+=2){
    point.fromBufferAttribute(lines,vertex)
    if(point.distanceTo(tip)>.001)continue
    let base=vertex-1
    for(let step=0;step<3&&base>=2;step++){
      point.fromBufferAttribute(lines,base)
      if(point.distanceTo(previous.fromBufferAttribute(lines,base-1))>.001)break
      base-=2
    }
    if(vertex-base===1)stays++
    else{assert.equal(vertex-base,7);shrouds++}
    point.fromBufferAttribute(lines,base);point.y+=.08
    const hit=ray.intersectObject(hull,false)[0]
    assert(hit)
    error=Math.max(error,Math.abs(hit.distance-.08))
  }
  assert.equal(stays,2)
  assert.equal(shrouds,2)
  assert(error<.0002,`standing rigging attachment ${error}`)
}

function checkShorePower(scene,quality,docks,level){
  const services=scene.getObjectByName('hercules-shore-power')
  assert.equal(!!services,quality>.8)
  if(!services)return
  const positions=services.instanceMatrix.array.slice(),matrixWorld=scene.matrixWorld.clone()
  let index=0
  for(const dock of docks){
    if(!dock.slips)continue
    for(let station=13;station<dock.length-1;station+=28){
      const start=16*index++
      assert(Math.abs(positions[start+12]-dock.east-station)<.0001)
      assert(Math.abs(positions[start+13]-level-1.76)<.0001)
      assert(Math.abs(positions[start+14]-dock.south)<.0001)
      assert(Math.abs(positions[start]+1)<.0001)
    }
  }
  assert.equal(services.count,index)
  return {count:index,checkRange(){
    for(const height of [900,62,0]){
      matrixWorld.makeTranslation(positions[12],positions[13]+height,positions[14])
      scene.onBeforeRender(null,scene,{matrixWorld})
      assert.equal(services.count>0,height<900)
      assert.equal(services.geometry.drawRange.count===services.geometry.index.count,height===0)
    }
  }}
}

function checkCapstans(scene,quality,boats,Raycaster){
  const gear=scene.getObjectByName('yacht-capstans')
  assert.equal(!!gear,quality>=2)
  if(!gear)return
  const positions=gear.instanceMatrix.array.slice(),deck=[]
  const origin=scene.position.clone(),down=origin.clone().set(0,-1,0)
  const ray=new Raycaster(origin,down,0,.26)
  let error=0
  scene.traverse(mesh=>{if(mesh.name==='yacht-hulls')deck.push(mesh)})
  assert.equal(gear.count,3*boats)
  assert(positions.every(Number.isFinite))
  const matrixWorld=scene.matrixWorld.clone()
  const braces=scene.getObjectByName('monaco-awning-braces')
  const blooms=scene.getObjectByName('monaco-balcony-flowers')
  if(blooms){
    const poses=blooms.instanceMatrix.array.slice()
    matrixWorld.makeTranslation(poses[12],poses[13],poses[14])
    scene.onBeforeRender(null,scene,{matrixWorld})
    assert(blooms.count>0&&blooms.count<poses.length/16)
    assert.equal(blooms.geometry.drawRange.count/3,191)
  }
  if(braces){
    const attribute=braces.instanceMatrix,poses=attribute.array.slice()
    function viewBraces(start){
      matrixWorld.makeTranslation(poses[start+12],poses[start+13],poses[start+14])
      scene.onBeforeRender(null,scene,{matrixWorld})
      assert(braces.count>0&&braces.count<poses.length/16)
      const slot=start?(braces.count-1)*16:0
      for(let offset=0;offset<16;offset++)assert.equal(attribute.array[slot+offset],poses[start+offset])
      return 16*braces.count
    }
    // A culled pass leaves the larger set of matrices pending for the next view.
    attribute.clearUpdateRanges()
    const larger=viewBraces(poses.length-16)
    assert.deepEqual(attribute.updateRanges,[{start:0,count:larger}])
    const smaller=viewBraces(0)
    assert(smaller<larger)
    assert.deepEqual(attribute.updateRanges,[{start:0,count:larger}])
    // After an upload the new range must cover exactly the current view.
    for(const start of [poses.length-16,0]){
      attribute.clearUpdateRanges()
      const count=viewBraces(start)
      assert.equal(count,start?larger:smaller)
      assert.deepEqual(attribute.updateRanges,[{start:0,count}])
    }
  }
  let near=0
  for(const offset of [10000,56,0]){
    matrixWorld.makeTranslation(positions[12],positions[13]+offset,positions[14])
    scene.onBeforeRender(null,scene,{matrixWorld})
    if(offset>100){
      assert.equal(gear.count,0)
      if(braces)assert.equal(braces.count,0)
      if(blooms){
        assert.equal(blooms.count,0)
        assert.equal(blooms.geometry.drawRange.count/3,140)
      }
    }
    else{
      assert(gear.count>0&&gear.count<3*boats&&gear.count%3===0)
      assert.equal(gear.instanceMatrix.updateRanges[0].count,16*gear.count)
      near=gear.count
    }
    assert.equal(gear.geometry.drawRange.count/3,offset?54:252)
  }
  for(const start of [positions.length-48,0]){
    matrixWorld.makeTranslation(positions[start+12],positions[start+13],positions[start+14])
    scene.onBeforeRender(null,scene,{matrixWorld})
    let matched=false
    for(let index=0;index<gear.count*16;index+=48){
      if(gear.instanceMatrix.array[index+12]!==positions[start+12])continue
      if(gear.instanceMatrix.array[index+14]!==positions[start+14])continue
      matched=true
      for(let slot=0;slot<48;slot++)assert.equal(gear.instanceMatrix.array[index+slot],positions[start+slot])
    }
    assert(matched)
  }
  for(let start=0;start<positions.length;start+=16){
    origin.fromArray(positions,start+12);origin.y+=.13
    const intersections=ray.intersectObjects(deck,false)
    assert(intersections.length>0)
    error=Math.max(error,Math.abs(intersections[0].distance-.13))
  }
  assert(error<.0002,`foredeck attachment ${error}`)
  return {instances:3*boats,near,error}
}

function passengerShip(scene,groundAt,quality,path,Raycaster,wet){
  const mesh=scene.getObjectByName('hercules-passenger-ship')
  const water=scene.getObjectByName('terrain-water').geometry.attributes.position.getY(0)
  assert(mesh,`missing passenger ship, depth ${water-groundAt(416.22,90)} ${water-groundAt(416.22,150)}`)
  const {position,normal}=mesh.geometry.attributes
  let clearance=Infinity,dock=Infinity,channel=Infinity,top=0
  assert(normal.normalized&&normal.array.every(Number.isFinite))
  assert(mesh.geometry.index.array.every(index=>index<position.count))
  for(let site=0;site<position.count;site++){
    const east=position.getX(site),south=position.getZ(site),height=position.getY(site)
    clearance=Math.min(clearance,height-groundAt(east,south))
    dock=Math.min(dock,432-4.68-east)
    channel=Math.min(channel,east-370)
    top=Math.max(top,height-water)
  }
  assert(clearance>.18&&dock>.8&&channel>35&&Math.abs(top-(quality>.8?34.31:28.94))<.001)
  const near=mesh.geometry.index.count/3
  let far=near
  if(quality>.8){
    const camera={matrixWorld:mesh.matrixWorld.clone().makeTranslation(-200,0,0)}
    mesh.onBeforeRender(null,scene,camera)
    far=mesh.geometry.drawRange.count/3
    camera.matrixWorld.makeTranslation(200,0,120)
    mesh.onBeforeRender(null,scene,camera)
    assert(far<near&&mesh.geometry.drawRange.count===near*3)
  }
  const obstacles=[]
  scene.traverse(object=>{
    if(object.isMesh&&object!==mesh&&!object.material.transparent&&!object.material.alphaTest)obstacles.push(object)
  })
  const views=[],detailed=[]
  for(const distance of [2400,2450,2500]){
    const center=path.get(Math.round(distance/path.step)),eye=center.clone()
    eye.y+=1
    if(quality>.8){
      mesh.onBeforeRender(null,scene,{matrixWorld:mesh.matrixWorld.clone().makeTranslation(eye.x,eye.y,eye.z)})
      if(mesh.geometry.drawRange.count===near*3)detailed.push(distance)
    }
    const sight=eye.clone().set(416.22,water+20,90).sub(eye).normalize()
    assert(sight.x*center.rz-sight.z*center.rx>.8)
    const ray=new Raycaster(eye,sight,0,530),hull=ray.intersectObject(mesh,false)[0]
    assert(hull)
    ray.far=hull.distance-.01
    if(!ray.intersectObjects(obstacles,false).length)views.push(distance)
  }
  assert.equal(views.length,3)
  assert.equal(detailed.length,wet||quality<=.8?0:quality>=2?3:2)
  return {clearance,dock,channel,near,far,views,detailed}
}

function checkSwellSlope(shader,wet,mirrored){
  const code=shader.fragmentShader
  const normal=code.indexOf('normal=normalize(normal-mat3(viewMatrix)*vec3(harborSlope.x,0.,harborSlope.y))')
  assert(normal>code.indexOf('#include <normal_fragment_maps>')&&normal<code.indexOf('#include <lights_physical_fragment>'))
  if(mirrored)assert(normal<code.indexOf('vec3 bayRay=mix('))
  assert(code.includes(`harborSlope*=waveClarity*${wet?'1.16':'.86'};`))
  assert(code.includes('vec2 harborSlope=swellSlope*.021+crestSlope*.008;'))
  const field=(east,south,clock)=>{
    const angle=east*.28+.14*clock,turn=south*.65-.31*clock
    const across=east+.38*Math.sin(turn),along=south+.38*Math.sin(angle)
    const crest=across*2.17+along*4.13+clock*1.1
    const swell=across*.74-along*.81-clock*.92+.62*Math.sin(crest)
    const primary=.021*Math.cos(swell),secondary=Math.cos(crest)*(.008+.62*primary)
    const first=.74*primary+2.17*secondary,second=-.81*primary+4.13*secondary
    return {height:.021*Math.sin(swell)+.008*Math.sin(crest),
      east:first+.38*.28*Math.cos(angle)*second,south:second+.38*.65*Math.cos(turn)*first}
  }
  const delta=1e-4
  for(let sample=0;sample<81;sample++){
    const east=193.14+sample*1.71,south=175.32-sample*2.45,clock=sample*.182
    const gradient=field(east,south,clock)
    const horizontal=field(east+delta,south,clock).height-field(east-delta,south,clock).height
    const vertical=field(east,south+delta,clock).height-field(east,south-delta,clock).height
    assert(Math.hypot(horizontal/(2*delta)-gradient.east,vertical/(2*delta)-gradient.south)<1e-7)
  }
}

function checkTerraceRoofs(scene,quality,wet,ShaderLib){
  const mesh=scene.getObjectByName('monaco-terrace-roofs')
  const braces=scene.getObjectByName('monaco-awning-braces')
  assert.equal(!!braces,quality>=2)
  const anchor=scene.matrixWorld.clone(),point=scene.position.clone()
  const {position,roofTile}=mesh.geometry.attributes
  const homes=scene.getObjectByName('monaco-residence').instanceMatrix.array
  let minimum=Infinity,maximum=0,alignment=0
  let tiles=0,fabric=0,error=0,attachment=0
  for(let start=0;start<position.count;start+=3){
    const canopy=roofTile.getY(start)<0
    for(let edge=0;edge<3;edge++){
      const left=start+edge,right=start+(edge+1)%3
      assert.equal(roofTile.getY(right)<0,canopy)
      if(canopy)continue
      const span=Math.hypot(position.getX(left)-position.getX(right),position.getY(left)-position.getY(right),position.getZ(left)-position.getZ(right))
      const mapped=Math.hypot(roofTile.getX(left)-roofTile.getX(right),roofTile.getY(left)-roofTile.getY(right))
      error=Math.max(error,Math.abs(span-mapped))
      if(roofTile.getY(left)>roofTile.getY(right))assert(position.getY(left)<position.getY(right))
    }
    if(canopy){
      if(fabric%6===0){
        const left=point.fromBufferAttribute(position,start),right=left.clone().fromBufferAttribute(position,start+2)
        const width=left.distanceTo(right),center=left.lerp(right,.5)
        let best=Infinity
        for(let index=0;index<homes.length;index+=16){
          const east=center.x-homes[index+12],south=center.z-homes[index+14]
          if(Math.abs(east)>16||Math.abs(south)>16)continue
          const span=Math.hypot(homes[index],homes[index+2]),depth=Math.hypot(homes[index+8],homes[index+10])
          const across=(east*homes[index]+south*homes[index+2])/span+span*.5
          const along=(east*homes[index+8]+south*homes[index+10])/depth
          const pitch=span/Math.round(span/2.45),column=Math.round(across/pitch)
          if(column<1||column>=Math.round(span/2.45))continue
          best=Math.min(best,Math.hypot(Math.abs(along)-depth*.5,across-column*pitch,width-2*pitch+.1))
        }
        alignment=Math.max(alignment,best)
        minimum=Math.min(minimum,width);maximum=Math.max(maximum,width)
        if(braces){
          braces.getMatrixAt(fabric/6,anchor);anchor.invert()
          for(const edge of [start+12,start+14]){
            point.fromBufferAttribute(position,edge).applyMatrix4(anchor)
            attachment=Math.max(attachment,Math.abs(Math.abs(point.x)-2.44),Math.abs(point.y+.46),Math.abs(point.z-1.27))
          }
        }
        for(let panel=0;panel<3;panel++){
          const first=start+panel*6
          const span=Math.hypot(position.getX(first+2)-position.getX(first),position.getZ(first+2)-position.getZ(first))
          assert(Math.abs(span-width)<.00015)
          assert.equal(roofTile.getY(first),-1-panel)
          assert.equal(roofTile.getY(first+1),-2-panel)
          assert(position.getY(first)>position.getY(first+1))
          if(panel<2)for(const axis of ['getX','getY','getZ']){
            assert.equal(position[axis](first+1),position[axis](first+6))
            assert.equal(position[axis](first+5),position[axis](first+8))
          }
        }
      }
      fabric++
    }else tiles++
  }
  assert(tiles>0&&tiles%6===0&&error<.00015)
  assert(alignment<.00015,`awning alignment ${alignment}`)
  if(braces){
    assert.equal(braces.count,fabric/6)
    assert.equal(braces.geometry.index.count/3,60)
    assert(attachment<.0001,`awning brace gap ${attachment}`)
  }
  if(quality>.8){
    const shader={...ShaderLib.lambert,uniforms:{}}
    mesh.material.onBeforeCompile(shader)
    assert.equal(shader.uniforms.tileRain.value,Number(wet))
    assert(shader.fragmentShader.includes('if(tileCoord.y>=0.)')&&fabric>0&&fabric%6===0)
    assert(shader.fragmentShader.includes('distanceToStripe')&&shader.vertexShader.includes('if(roofTile.y< -1.)'))
    assert(Math.abs(shader.uniforms.awningWind.value.length()-(wet?.081:.053))<.0001)
    const grove={...ShaderLib.lambert,uniforms:{}}
    scene.getObjectByName('monaco-rock-pines').material.onBeforeCompile(grove)
    assert.equal(grove.uniforms.groveTime,shader.uniforms.awningTime)
  }else assert.equal(fabric,0)
  return {roofs:tiles/6,awnings:fabric/6,error,braces:braces?.count,attachment,minimum,maximum,alignment}
}

function checkTerraceGround(scene,groundAt,quality,wet,ShaderLib){
  const bases=scene.getObjectByName('monaco-terrace-foundation')
  const homes=scene.getObjectByName('monaco-residence')
  const facade={...ShaderLib.standard,uniforms:{}}
  homes.material.onBeforeCompile(facade)
  assert.equal(homes.receiveShadow,quality>.8)
  assert.equal(homes.material.customProgramCacheKey()==='terrace-recess',quality>.8)
  assert.equal(facade.vertexShader.includes('vec3 faceNormal=normalize(mat3(instanceMatrix)*normal)'),quality>.8)
  assert.equal(facade.fragmentShader.includes('vec2 through=panel+recessRay.xy'),quality>.8)
  assert.equal(facade.fragmentShader.includes('metalnessFactor=mix(.013,.29,glazing)'),quality>.8)
  assert.equal(facade.uniforms.plasterRain?.value,quality>.8?Number(wet):undefined)
  assert.equal(!!bases,quality>.8)
  if(!bases)return
  const corners=bases.geometry.attributes.groundCorners,poses=bases.instanceMatrix.array
  const grid=scene.getObjectByName('terrain-tile').geometry.attributes.position
  const spacing=grid.getX(1)-grid.getX(0)
  let columns=1
  while(columns<grid.count&&grid.getZ(columns)===grid.getZ(0))columns++
  assert(columns<grid.count&&spacing>0)
  let triangles=0
  const coverage=new Uint8Array(grid.count)
  scene.traverse(item=>{
    if(item.name!=='terrain-tile')return
    const indices=item.geometry.index.array
    triangles+=indices.length/3
    for(let site=0;site<indices.length;site+=6)coverage[indices[site]]=1
  })
  assert(bases.receiveShadow&&bases.material.bumpMap===bases.material.map)
  assert(corners.isInstancedBufferAttribute&&corners.count===bases.count&&corners.itemSize===4)
  const shader={...ShaderLib.standard,uniforms:{}}
  bases.material.onBeforeCompile(shader)
  assert.equal(shader.uniforms.foundationRain.value,Number(wet))
  assert(shader.vertexShader.includes('vBumpMapUv=vMapUv;')&&shader.fragmentShader.includes('float dampFoot='))
  assert(shader.vertexShader.includes('foundationBays=vec3(vMapUv.x*bays,span.x/bays'))
  assert(shader.fragmentShader.includes('float clearance=weatherSite.x+weatherSite.y-foundationBays.z;'))
  assert(shader.fragmentShader.includes('sin(opening.y*60.)')&&shader.fragmentShader.includes('foundationRain,grille)'))
  let error=0,burial=Infinity,grade=0
  for(let plot=0;plot<bases.count;plot++){
    const offset=plot*16
    let low=Infinity,high=-Infinity
    for(let corner=0;corner<4;corner++){
      const across=corner%2-.5,along=corner<2?-.5:.5
      const east=poses[offset+12]+across*poses[offset]+along*poses[offset+8]
      const south=poses[offset+14]+across*poses[offset+2]+along*poses[offset+10]
      const col=Math.floor((east-grid.getX(0))/spacing),row=Math.floor((south-grid.getZ(0))/spacing)
      assert(coverage[row*columns+col],`missing ground under terrace ${plot}, ${corner}`)
      const sample=groundAt(east,south),height=corners.array[4*plot+corner]
      error=Math.max(error,Math.abs(sample-height))
      burial=Math.min(burial,height-poses[offset+13]+.5*poses[offset+5])
      low=Math.min(low,height);high=Math.max(high,height)
    }
    grade=Math.max(grade,high-low)
  }
  assert(error<.002&&grade>1,`terrace terrain error ${error}, relief ${grade}`)
  assert(burial>1.29,`terrace base ${burial}`)
  const rails=scene.getObjectByName('monaco-balconies'),shape=rails.geometry
  const coating={...ShaderLib.standard,uniforms:{}}
  rails.material.onBeforeCompile(coating)
  assert.equal(coating.uniforms.balconyRain.value,Number(wet))
  assert(coating.fragmentShader.includes('float groove=')&&coating.fragmentShader.includes('float runoff='))
  const {position,normal}=shape.attributes,vector=scene.position.clone()
  const first=vector.clone(),second=vector.clone(),third=vector.clone()
  for(let slot=0;slot<shape.index.count;slot+=3){
    const start=shape.index.getX(slot)
    first.fromBufferAttribute(position,start)
    second.fromBufferAttribute(position,shape.index.getX(slot+1)).sub(first)
    third.fromBufferAttribute(position,shape.index.getX(slot+2)).sub(first)
    vector.fromBufferAttribute(normal,start)
    assert(second.cross(third).normalize().dot(vector)>.999)
  }
  const posesRails=rails.instanceMatrix.array
  const lining=scene.getObjectByName('monaco-balcony-lining')
  assert.equal(lining.count,rails.count)
  assert.deepEqual(posesRails,lining.instanceMatrix.array)
  assert.equal(shape.drawRange.count/3,24)
  assert.equal(lining.geometry.drawRange.count/3,32)
  assert.deepEqual(lining.geometry.index.array,shape.index.array.slice(shape.drawRange.count))
  assert(rails.count>0&&posesRails.every(Number.isFinite))
  const blooms=scene.getObjectByName('monaco-balcony-flowers')
  assert.equal(!!blooms,quality>=2)
  let mountError=0
  if(blooms){
    const poses=blooms.instanceMatrix.array
    assert(poses.every(Number.isFinite)&&blooms.count>0)
    const leaves={...ShaderLib.lambert,uniforms:{}}
    blooms.material.onBeforeCompile(leaves)
    const breeze={...ShaderLib.lambert,uniforms:{}}
    scene.getObjectByName('monaco-rock-pines').material.onBeforeCompile(breeze)
    assert.equal(leaves.uniforms.flowerClock,breeze.uniforms.groveTime)
    assert(Math.abs(leaves.uniforms.flowerWind.value.length()-(wet?.047:.031))<.0001)
    const points=blooms.geometry.attributes.position
    for(let index=0;index<24;index++){
      assert(points.getY(index)<=.280001&&points.getZ(index)<=.18)
    }
    assert(blooms.geometry.index.array.every(index=>index<blooms.geometry.attributes.position.count))
    for(let pot=0;pot<poses.length;pot+=16){
      let gap=Infinity
      for(let rail=0;rail<posesRails.length;rail+=16){
        const height=poses[pot+13]-posesRails[rail+13]-1.21
        if(Math.abs(height)>.001)continue
        const east=poses[pot+12]-posesRails[rail+12],south=poses[pot+14]-posesRails[rail+14]
        const width=Math.hypot(posesRails[rail],posesRails[rail+2]),depth=Math.hypot(posesRails[rail+8],posesRails[rail+10])
        const across=(east*posesRails[rail]+south*posesRails[rail+2])/width
        const outward=(east*poses[pot+8]+south*poses[pot+10])
        if(Math.abs(across)+.724*Math.hypot(poses[pot],poses[pot+2])>width*.5)continue
        gap=Math.min(gap,Math.hypot(height,outward-depth*.5+.075))
      }
      mountError=Math.max(mountError,gap)
    }
    assert(mountError<.00015,`balcony planter ${mountError}`)
  }
  return {bases:bases.count,homes:homes.count,balconies:rails.count,error,grade,burial,triangles,planters:blooms?.count,mountError}
}

function harborGeometry(environment,wet,quality,reflections,layout){
  const {terrain,route,tracks,Scene,FogExp2,dispose,ShaderLib,Raycaster,herculesDocks,landmarks,roadHeight,waterfront}=environment
  const scene=new Scene(),path=route(tracks.find(track=>track.id==='MC'))
  scene.fog=new FogExp2(wet?0x899ca9:0x9bb0c2,wet?.0041:.00217)
  const mirrored=quality>.8&&reflections
  let groundAt
  scene.userData.fitWoodlandRoots=sample=>{groundAt=sample}
  terrain(scene,path,{quality,wet,reflections})
  const buildings=scene.children.length
  landmarks(scene,path,{quality,wet})
  const tunnel=tunnelGeometry(scene,path,groundAt,roadHeight,quality)
  tunnel.garden=gardenGeometry(scene,path,groundAt,quality,wet,environment)
  tunnel.terraces=checkTerraceGround(scene,groundAt,quality,wet,ShaderLib)
  tunnel.roofs=checkTerraceRoofs(scene,quality,wet,ShaderLib)
  const structures=scene.children.slice(buildings),eye=path.get(Math.round(1625/path.step)).clone()
  eye.y+=1
  const cast=new Raycaster(),tip=eye.clone()
  cast.far=50
  scene.updateMatrixWorld()
  tunnel.passengerShip=passengerShip(scene,groundAt,quality,path,Raycaster,wet)
  const arcades=checkArcades(scene,path,groundAt,quality,waterfront,Raycaster)
  tunnel.club=checkYachtClub(scene,path,quality,groundAt,Raycaster,ShaderLib,wet)
  tunnel.wallBays=checkRetainingView(scene,path,Raycaster)
  tunnel.buttresses=checkButtresses(scene,path,quality,ShaderLib)
  tunnel.cypresses=checkCypresses(scene,path,quality,groundAt)
  tunnel.pines=checkCypresses(scene,path,quality,groundAt,true)
  if(quality>.8)for(const name of ['monaco-palace-cypresses','monaco-rock-pines','monaco-balconies','monaco-residence']){
    const poses=scene.getObjectByName(name).instanceMatrix.array
    if(!layout.has(name))layout.set(name,poses.slice())
    const previous=layout.get(name)
    assert.equal(poses.length,previous.length,`${name} count changed with weather or quality`)
    const difference=poses.findIndex((value,index)=>Math.abs(value-previous[index])>.0002)
    assert.equal(difference,-1,`${name} changed at ${difference} from ${previous[difference]} to ${poses[difference]}`)
  }
  tunnel.masts=0;tunnel.clearTips=0
  const water=scene.getObjectByName('terrain-water'),coast=new Map(),edges=new Map()
  const {position,normal}=water.geometry.attributes
  const quay=scene.getObjectByName('hercules-quay').geometry.attributes.position
  const connected=[],berthEntries=[],bollards=[]
  const reflection=scene.getObjectByName('yacht-reflections'),boats=new Map()
  const mastReflection=scene.getObjectByName('sailboat-mast-reflections'),poles=new Map()
  const hulls={vertices:0,triangles:0,bytes:0,express:0,fenders:0,cleats:0,posts:0,portlights:0,helms:0,flybridges:0}
  let unmasked=0
  const key=(points,index)=>`${points.getX(index)},${points.getZ(index)}`
  let pairs=0,segments=0,ridges=0,borders=0
  const used=new Uint8Array(position.count)
  for(const index of water.geometry.index.array){
    assert(index<position.count)
    used[index]=1
  }
  assert(!used.includes(0))
  for(let index=0;index<position.count;index++){
    assert(Math.abs(normal.getY(index)-1)<.0001)
    const point=key(position,index)
    assert(!coast.has(point),'coincident water vertices')
    coast.set(point,position.getY(index))
  }
  assert.equal(water.renderOrder,3)
  if(quality>.8){
    const {vertexShader,fragmentShader}=ShaderLib.standard,shader={vertexShader,fragmentShader,uniforms:{}}
    water.material.onBeforeCompile(shader)
    assert.equal(shader.fragmentShader.match(/vec2 inverseCourse=/g)?.length??0,mirrored?7:0)
    assert.equal(shader.fragmentShader.match(/vec2 lamp=/g)?.length??0,mirrored?2:0)
    assert.equal(!!shader.uniforms.clubTiers,mirrored)
    assert.equal(!!shader.uniforms.linerSite,mirrored)
    assert(shader.vertexShader.includes('harborPosition=position.xz;'))
    assert(shader.fragmentShader.includes('float windWave=sin(crestPhase)'))
    checkSwellSlope(shader,wet,mirrored)
    assert.equal(shader.fragmentShader.includes('float ringGlint='),wet)
    assert.equal(shader.fragmentShader.includes('float ringHeight='),wet)
    assert.equal(shader.fragmentShader.match(/float radialPixel=/g)?.length??0,wet?2:0)
    assert.equal(shader.fragmentShader.match(/dot\(radialDir,rainDx\)/g)?.length??0,wet?2:0)
    assert(shader.fragmentShader.includes('vec2 gustSite=mat2('))
    assert.equal(shader.fragmentShader.match(/ringHeight\+=drop/g)?.length??0,wet?2:0)
    assert(shader.fragmentShader.includes('texture2D(bumpMap,crossFlowUv*3.'))
    assert(shader.fragmentShader.indexOf('float waveClarity=')>shader.fragmentShader.indexOf('float crossHeight='))
    for(const clock of [.9,1.4,0]){
      scene.userData.update({x:0,y:0,z:0,clock})
      assert.equal(shader.uniforms.harborDrift.value.z,clock)
    }
    if(mirrored){
      const liner=scene.getObjectByName('hercules-passenger-ship')
      const {x:east,y:south,z:beam,w:reach}=shader.uniforms.linerSite.value
      const range=shader.uniforms.linerRange.value
      assert(shader.fragmentShader.includes('float travel=clubWall(shipLocal,')&&shader.fragmentShader.includes('travel=clubWall(cabin,'))
      assert(shader.fragmentShader.includes('length(cameraPosition.xz-linerSite.xy)<=linerRange'))
      assert(shader.fragmentShader.includes('float bridge=clubWall(shipLocal+vec2(0.,16.),bayRay.xz,6.72,17.86,'))
      assert(shader.fragmentShader.includes('float funnel=clubWall(shipLocal-vec2(0.,15.),bayRay.xz,3.24,2.53,'))
      assert(shader.fragmentShader.includes('float dome=nearest-sqrt(chord/raySquared);'))
      let error=0,samples=0
      let upperError=0,upperSamples=0
      for(const distance of [range+1,range-1]){
        liner.onBeforeRender(null,scene,{matrixWorld:liner.matrixWorld.clone().makeTranslation(east+distance,0,south)})
        for(let deck=-1;deck<5;deck++)for(const side of [-1,1])for(const offset of [-12,0,12]){
          const height=deck<0?.072:7.46+deck*2.78+1.31
          const depth=deck<0?0:1.1-deck*1.84
          const tenderSite=depth+offset+16
          const tender=distance<=range&&height>8.64&&height<10.63&&Math.abs((tenderSite+4.91)%9.82-4.91)<3.6
          const half=tender?10.04:deck<0?beam:deck===4?8.89:8.58-deck*.16
          const center=eye.clone().set(east+side*30,position.getY(0)+height,south+depth+offset)
          const hit=new Raycaster(center,eye.clone().set(-side,0,0),0,40).intersectObject(liner,false)[0]
          assert(hit&&Math.abs(offset)<reach-beam)
          const gap=Math.abs(30-half-hit.distance)
          assert(gap<.45,`deck ${deck}, side ${side}, offset ${offset}, expected ${half}, hit ${30-hit.distance}`)
          error=Math.max(error,gap);samples++
        }
        for(const side of [-1,1]){
          const start=distance>range?146:122
          function upperHit(station,rise,half,radius=0){
            const origin=eye.clone().set(east+side*start,position.getY(0),south+station)
            const ray=eye.clone().set(-side*(start-half),rise,0)
            const expected=ray.length()-radius
            const hit=new Raycaster(origin,ray.normalize(),0,157).intersectObject(liner,false)[0]
            assert(hit,`upper deck missing at ${station}, ${rise}`)
            const gap=Math.abs(expected-hit.distance)
            assert(gap<.2,`upper deck mismatch at ${station}, ${rise}, ${gap}`)
            upperError=Math.max(upperError,gap);upperSamples++
          }
          for(const station of [-30,-16,0])for(const rise of [22.45,23.42])upperHit(station,rise,6.72)
          for(const station of [13,15,17])for(const rise of [25.12,26.18,28.24])upperHit(station,rise,3.24)
          if(distance<=range)for(const station of [-31,-19])upperHit(station,27.4,0,1.55)
        }
      }
      tunnel.passengerShip.reflection={samples,error,upperSamples,upperError}
    }
    checkEntranceLanterns(scene,shader,quality,ShaderLib)
    if(mirrored)tunnel.club.reflection=checkClubReflection(scene,shader,path,Raycaster)
  }else{
    const {vertexShader,fragmentShader}=ShaderLib.standard,shader={vertexShader,fragmentShader,uniforms:{}}
    water.material.onBeforeCompile(shader)
    assert.equal(shader.fragmentShader.match(/texture2D\(bumpMap,/g)?.length,1)
    assert(!shader.fragmentShader.includes('#include <normal_fragment_maps>'))
    assert(!shader.fragmentShader.includes('dockDistance'))
    checkEntranceLanterns(scene,shader,quality,ShaderLib)
  }
  scene.traverse(mesh=>{
    if(mesh.name==='yacht-fenders')hulls.fenders+=checkFenders(mesh,scene)
    if(mesh.name==='yacht-rails')hulls.posts+=checkRails(mesh,scene,quality)
    if(mesh.name==='yacht-fittings'||mesh.name==='sailboat-masts'){
      if(mesh.name==='sailboat-masts'){
        assert(quality>.8&&mesh.count===4)
        const {radiusTop,radiusBottom}=mesh.geometry.parameters
        assert.equal(radiusTop/radiusBottom,.52)
      }
      const poses=mesh.instanceMatrix.array
      for(let base=0;base<poses.length;base+=16){
        const helmScale=poses[base+5]/.86
        if(Math.abs(Math.hypot(poses[base],poses[base+2])-helmScale*.32)<.0001&&Math.abs(Math.hypot(poses[base+8],poses[base+10])-helmScale*.38)<.0001){
          const hull=mesh.parent.children.find(child=>child.name==='yacht-hulls')
          const {position}=hull.geometry.attributes
          const center=eye.clone().set(poses[base+12],poses[base+13],poses[base+14])
          const hit=new Raycaster(center,eye.clone().set(0,-1,0),0,helmScale*.44).intersectObject(hull,false)[0]
          assert(hit&&hit.distance/helmScale>.38)
          const across=eye.clone().set(poses[base],0,poses[base+2]).normalize()
          const aft=eye.clone().set(poses[base+8],0,poses[base+10]).normalize()
          center.addScaledVector(aft,.34*helmScale);center.y+=.49*helmScale
          const vertex=eye.clone()
          let rim=0
          for(let index=0;index<position.count;index++){
            vertex.fromBufferAttribute(position,index).sub(center).divideScalar(helmScale)
            if(Math.abs(vertex.length()-.539)>.001)continue
            if(Math.abs(vertex.dot(aft)*.987-vertex.y*.16)>.001)continue
            if(Math.abs(vertex.dot(across))>.54)continue
            rim++
          }
          assert(rim>=24)
          hulls.helms++
        }
        const cleatScale=poses[base+5]/.077
        if(Math.abs(Math.hypot(poses[base],poses[base+2])-cleatScale*.39)<.0001&&Math.abs(Math.hypot(poses[base+8],poses[base+10])-cleatScale*.15)<.0001){
          const rig=mesh.parent.children.find(child=>child.name==='yacht-rigging').geometry.attributes.position
          let attached=false
          for(let vertex=0;vertex<rig.count;vertex+=2){
            if(rig.getX(vertex)===poses[base+12]&&rig.getZ(vertex)===poses[base+14]&&Math.abs(rig.getY(vertex)-poses[base+13])<poses[base+5]*.5){
              attached=true
              break
            }
          }
          assert(attached)
          hulls.cleats++
        }
        const scale=poses[base+5]/.25
        if(Math.abs(Math.hypot(poses[base],poses[base+2])-scale*4.43)<.0001&&Math.abs(Math.hypot(poses[base+8],poses[base+10])-scale*.91)<.0001){
          assert(scale<.86&&scale>.1)
          assert(Math.abs(poses[base+13]-water.geometry.attributes.position.getY(0)-scale*1.46)<.0001)
          hulls.express++
        }
        if(poses[base+5]<20)continue
        poles.set(`${poses[base+12]},${poses[base+14]}`,[poses[base+13],poses[base+5],poses[base+8],poses[base+10]])
        tip.set(poses[base+12],poses[base+13]+poses[base+5]*.5,poses[base+14])
        assert(groundAt(tip.x,tip.z)<water.geometry.attributes.position.getY(0)-2.6)
        cast.set(eye,tip.sub(eye).normalize())
        if(!cast.intersectObjects(structures,false).length)tunnel.clearTips++
        tunnel.masts++
      }
    }
    if(mesh.name==='yacht-hulls'){
      const {attributes,index}=mesh.geometry,{position,color,normal}=attributes
      const {coating,cabinStation}=attributes
      const start=mesh.geometry.userData.flybridgeStart
      if(start!==undefined){
        const count=(index.count-start)/(62*3)
        assert(Number.isInteger(count)&&count>0)
        hulls.flybridges+=count
        if(coating){
          let panes=0
          for(let corner=start;corner<index.count;corner++){
            const vertex=index.getX(corner)
            if(coating.getX(vertex)!==2)continue
            assert.equal(cabinStation.getX(vertex),255)
            panes++
          }
          assert.equal(panes,count*12)
        }
        const camera={matrixWorld:mesh.matrixWorld.clone().makeTranslation(1200,0,700)}
        mesh.onBeforeRender(null,scene,camera)
        assert.equal(mesh.geometry.drawRange.count,start)
        camera.matrixWorld.makeTranslation(113,0,-327)
        mesh.onBeforeRender(null,scene,camera)
        assert.equal(mesh.geometry.drawRange.count,index.count)
      }
      assert.equal(!!coating,quality>=2)
      assert.equal(!!cabinStation,quality>=2)
      if(coating){
        assert.equal(cabinStation.count,position.count)
        assert.equal(coating.count,position.count)
        assert(coating.array.includes(0)&&coating.array.includes(1)&&coating.array.includes(2)&&coating.array.some(value=>value>=3))
        for(let triangle=0;triangle<index.count;triangle+=3){
          const first=coating.array[index.array[triangle]]
          const second=coating.array[index.array[triangle+1]],third=coating.array[index.array[triangle+2]]
          if(first>=252){
            assert((first===252&&second===253||first===253&&second===255)&&third===254)
            if(first===252)hulls.portlights++
          }else if(first===0||second===0||third===0){
            assert(first===0&&second===2&&third===0||first===2&&second===2&&third===0)
          }else assert(second===first&&third===first)
        }
        const {vertexShader,fragmentShader}=ShaderLib.standard,shader={vertexShader,fragmentShader,uniforms:{}}
        mesh.material.onBeforeCompile(shader)
        assert(shader.vertexShader.includes('attribute float coating;'))
        assert(shader.vertexShader.includes('float heading=(coating-3.)'))
        assert(shader.vertexShader.includes('vec3 ray=reflect(normalize(transformed-cameraPosition),normalize(normal+tiltShift('))
        assert(shader.fragmentShader.includes('float skyline=smoothstep(.11-boardWidth.x'))
        assert(shader.fragmentShader.includes('vec3 cabinNormal=inverseTransformDirection(vNormal,viewMatrix)'))
        assert(shader.fragmentShader.includes('offset=-cabinEye*(.57/max(.32,incidence))'))
        assert(shader.fragmentShader.includes('atan(cabinPhase.y,cabinPhase.x)'))
        assert(shader.fragmentShader.includes('sin(shadeHeight*64.)')&&!mesh.material.flatShading)
        assert(shader.fragmentShader.includes('boardWidth=fwidth(teakBoards)'))
        assert(shader.fragmentShader.includes('abs(rimDistance+.042)')&&shader.fragmentShader.includes('.79,portTrim)'))
        assert(shader.fragmentShader.includes('roughnessFactor,.156,yachtSurface.x)'))
        assert(shader.fragmentShader.includes('metalnessFactor,.41,yachtSurface.x)'))
        hulls.bytes+=coating.array.byteLength+cabinStation.array.byteLength
      }
      assert(color.normalized&&normal.normalized)
      assert.equal(position.count,normal.count)
      assert.equal(position.count,color.count)
      assert(index.array.every(value=>value<position.count))
      for(let site=0;site<normal.count;site++){
        const length=Math.hypot(normal.getX(site),normal.getY(site),normal.getZ(site))
        assert(Math.abs(length-1)<.00003)
      }
      hulls.vertices+=position.count;hulls.triangles+=index.count/3
      hulls.bytes+=index.array.byteLength+position.array.byteLength+normal.array.byteLength+color.array.byteLength
    }
    if(mesh.name==='boat-shadows'){
      const values=mesh.instanceMatrix.array
      const mask=mesh.geometry.attributes.waterOnly
      unmasked+=mask?mask.array.reduce((sum,value)=>sum+value,0):mesh.count
      for(let index=0;index<mesh.count;index++){
        const base=index*16,coordinate=`${values[base+12]},${values[base+14]}`
        assert(!boats.has(coordinate))
        boats.set(coordinate,values.subarray(base,base+16))
      }
    }
    if(mesh.isInstancedMesh&&mesh.geometry.type==='BoxGeometry'){
      const values=mesh.instanceMatrix.array
      for(let base=0;base<values.length;base+=16){
        if(Math.abs(values[base+5]-.56)<.001&&Math.abs(Math.hypot(values[base],values[base+2])-.19)<.001&&Math.abs(Math.hypot(values[base+8],values[base+10])-.33)<.001){
          bollards.push([values[base+12]-.2*values[base]/.19,values[base+14]-.2*values[base+2]/.19])
        }
        if(Math.abs(values[base+5]-.28)>.001||Math.abs(values[base+2]+4.5)>.001)continue
        const length=values[base+8],south=values[base+14],west=values[base+12]-length*.5
        const dock=herculesDocks.find(dock=>dock.slips&&dock.south===south)
        if(!dock)continue
        assert(Math.abs(west+length-dock.east-dock.length)<.001)
        for(const depth of [south-2.25,south,south+2.25]){
          let overlap=-Infinity
          for(let index=20;index<quay.count-24;index+=32){
            const start=quay.getZ(index),end=quay.getZ(index+1)
            if((start>depth)===(end>depth))continue
            const ratio=(depth-start)/(end-start)
            const east=quay.getX(index)*(1-ratio)+quay.getX(index+1)*ratio
            if(east<dock.east)overlap=Math.max(overlap,east-west)
          }
          assert(overlap>0&&overlap<4,'dock must meet quay and stay off raceway')
        }
        connected.push(Math.round(dock.east-west))
        berthEntries.push([west,south])
      }
    }
    if(mesh.name==='terrain-ridgeline'){
      const {attributes,index}=mesh.geometry,rows=quality>.8?6:4,columns=quality>.8?768:384
      assert.equal(attributes.position.count,columns*(rows+1))
      assert.equal(index.count,columns*rows*6)
      for(const field of Object.values(attributes))assert(field.array.every(Number.isFinite))
      const {color}=attributes
      assert.equal(color.itemSize,wet?4:3)
      const radius=[1770,1360,950][ridges],distance=[3600,2700,1600][ridges]
      const ridge=attributes.position
      const summit=column=>ridge.getY(column*(rows+1)+rows)/radius
      assert(Math.abs(summit(columns/2)-([1116,768,392][ridges]-7)/distance)<.004)
      assert(Math.abs(summit(columns/4))<.01)
      assert(Math.abs(summit(columns*3/4)-(wet?437/1600:([535,382,437][ridges]-7)/distance))<.005)
      if(!wet&&quality>.8){
        const shader={...ShaderLib.basic,uniforms:{}}
        mesh.material.onBeforeCompile(shader)
        assert.equal(shader.uniforms.ridgeScale.value,distance/radius)
      }
      if(wet){
        assert(mesh.material.transparent&&!mesh.material.depthWrite&&mesh.material.forceSinglePass)
        for(let column=0;column<columns;column++){
          const bottom=column*(rows+1)
          assert.equal(color.getW(bottom),1)
          assert.equal(color.getW(bottom+rows),0)
          for(let site=bottom+1;site<=bottom+rows;site++)assert(color.getW(site)<=color.getW(site-1))
          assert(Math.abs(color.getX(bottom)-scene.fog.color.r)<.00001)
          assert(Math.abs(color.getY(bottom)-scene.fog.color.g)<.00001)
          assert(Math.abs(color.getZ(bottom)-scene.fog.color.b)<.00001)
          const look=path.get(Math.round(1958/path.step))
          const direction=(ridge.getX(bottom)*look.rz-ridge.getZ(bottom)*look.rx)/radius
          if(direction>.998){
            assert(summit(column)>.086&&summit(column)<.21)
            for(let row=bottom;row<=bottom+rows;row++){
              if(ridge.getY(row)/radius<Math.min(.096,summit(column)*.48))assert.equal(color.getW(row),1)
              if(ridge.getY(row)/radius<.04)assert.equal(color.getX(row),color.getX(bottom))
            }
          }
        }
      }
      for(let row=1;row<=rows;row++){
        const last=index.count-6*(rows-row+1)
        assert.equal(index.array[last],row)
        assert.equal(index.array[last+2],(columns-1)*(rows+1)+row)
      }
      ridges++
    }
    if(mesh.name!=='terrain-embankment')return
    const {position,normal,uv}=mesh.geometry.attributes
    pairs+=position.count/2;segments+=mesh.geometry.index.count/6
    const local=new Set()
    for(let index=0;index<position.count;index+=2){
      const corner=key(position,index),across=normal.getX(index),along=normal.getZ(index)
      assert.equal(corner,key(position,index+1))
      assert(!local.has(corner),'wall corner not shared')
      local.add(corner)
      assert(Math.abs(position.getY(index)-coast.get(corner)-.014)<.0001)
      assert(position.getY(index+1)<coast.get(corner))
      for(const site of [index,index+1])assert(Math.abs(uv.getY(site)*11-position.getY(site)+coast.get(corner))<.0001)
      assert(Math.abs(Math.hypot(across,along)-1)<.0001)
      assert.equal(across,normal.getX(index+1));assert.equal(along,normal.getZ(index+1))
      if(edges.has(corner)){
        assert.deepEqual(edges.get(corner),[across,along]);borders++
      }
      edges.set(corner,[across,along])
    }
  })
  assert(pairs>0&&pairs<segments*2&&borders>0)
  assert.equal(connected.length,5)
  const rings=scene.getObjectByName('hercules-quay-life-rings')
  const quayUV=scene.getObjectByName('hercules-quay').geometry.attributes.uv
  const axis=path.get(Math.round(1958/path.step))
  const gap=(east,south)=>{
    const across=(axis.x-east)*axis.rx+(axis.z-south)*axis.rz-(axis.width+5.5+4.4+4.32+14.9)
    const along=(axis.x-east)*axis.rz-(axis.z-south)*axis.rx
    return Math.hypot(across,Math.max(0,Math.abs(along)-46.3))-15.2
  }
  let next=6,posts=0,ladders=0,entries=0
  for(let site=20;site<quay.count-24;site+=32){
    const start=quayUV.getX(site)*10,end=quayUV.getX(site+1)*10
    if(gap(quay.getX(site),quay.getZ(site))<0){
      assert.equal(quay.getY(site),quay.getY(site-12))
      entries++
    }
    for(;next<end;next+=12){
      const ratio=(next-start)/(end-start)
      const east=quay.getX(site)*(1-ratio)+quay.getX(site+1)*ratio
      const south=quay.getZ(site)*(1-ratio)+quay.getZ(site+1)*ratio
      if(gap(east,south)<2.74)continue
      if(berthEntries.some(([west,depth])=>Math.abs(west-east)<8&&Math.abs(depth-south)<4))continue
      if(next%72===30){
        if(quality>.8){
          const pose=rings.instanceMatrix.array,base=ladders*16
          assert(Math.abs(Math.hypot(east-pose[base+12],south-pose[base+14])-Math.hypot(.34,1.12))<.0003)
        }
        ladders++
      }else{
        assert(bollards.some(([anchor,depth])=>Math.hypot(anchor-east,depth-south)<.0003))
        posts++
      }
    }
  }
  assert.equal(bollards.length,posts)
  assert(entries>24)
  assert.equal(rings?.count??0,quality>.8?ladders:0)
  tunnel.fixtures={posts,ladders,lamps:checkPromenade(scene,quay,berthEntries,quality,wet,ShaderLib,Raycaster)}
  tunnel.fixtures.rings=checkLifeRings(scene,rings,quality,wet)
  assert(hulls.express>0&&hulls.express<boats.size)
  const services=checkShorePower(scene,quality,herculesDocks,position.getY(0))
  hulls.capstans=checkCapstans(scene,quality,boats.size,Raycaster)
  services?.checkRange()
  tunnel.fixtures.power=services?.count??0
  assert.equal(tunnel.masts,4)
  assert.equal(hulls.fenders,quality>=2?(boats.size-tunnel.masts)*4:0)
  assert.equal(hulls.cleats,quality>.8?(boats.size-tunnel.masts)*2:0)
  assert(tunnel.clearTips>=1)
  assert(boats.size>0)
  assert(unmasked>0&&unmasked<=boats.size)
  assert(hulls.triangles>boats.size*500)
  assert.equal(hulls.flybridges>0,quality>.8)
  assert.equal(!!reflection,mirrored)
  assert.equal(!!mastReflection,mirrored)
  const {vertexShader,fragmentShader}=ShaderLib.basic,shader={vertexShader,fragmentShader,uniforms:{}}
  if(reflection){
    assert.equal(reflection.count,boats.size)
    assert.equal(reflection.geometry.index.count,6)
    assert.equal(mastReflection.geometry.index.count,6)
    const values=reflection.instanceMatrix.array,tints=new Set(),profiles=reflection.geometry.attributes.cabinProfile
    assert.equal(profiles.count,reflection.count)
    let cruisers=0
    for(let index=0;index<reflection.count;index++){
      const base=index*16,coordinate=`${values[base+12]},${values[base+14]}`
      const shadow=boats.get(coordinate)
      assert(shadow)
      const scale=Math.hypot(values[base+8],values[base+10]),beam=Math.hypot(values[base],values[base+2])/scale
      const express=profiles.getW(index),start=profiles.getX(index)-profiles.getY(index),end=profiles.getX(index)+profiles.getY(index)
      assert(express===0||express===1)
      assert(Math.abs(profiles.getZ(index)-beam*(express?2.79:5.9*.53))<.00001)
      assert(start<0&&end>0&&Math.abs(end/start+(express?.86:1.34))<.00001)
      if(express)assert(Math.abs(values[base+5]/scale-4.415)<.00001)
      cruisers+=express
      assert(Math.abs(values[base+13]-shadow[13]-.023)<.00001)
      for(const offset of [0,2]){
        assert(Math.abs(values[base+offset]*16-shadow[offset])<.00001)
        assert(Math.abs(values[base+8+offset]*43+shadow[4+offset])<.00001)
      }
      tints.add(reflection.instanceColor.getX(index))
    }
    assert.equal(cruisers,hulls.express)
    assert(tints.size>1)
    reflection.material.onBeforeCompile(shader)
    assert(shader.vertexShader.includes('hullDistance>=harborReach'))
    assert(shader.vertexShader.includes('attribute vec4 cabinProfile;')&&shader.vertexShader.includes('hullContour=vec4(rail*axis'))
    assert(shader.fragmentShader.includes('mix(hull,hullContour.zw,cabinLevel)'))
    hulls.projection=checkHullProjection(scene,reflection,shader)
    assert(shader.fragmentShader.includes('#include <color_fragment>'))
    assert(shader.fragmentShader.includes('coastMask'))
    assert.equal(mastReflection.count,poles.size)
    const columns=mastReflection.instanceMatrix.array
    for(let base=0;base<columns.length;base+=16){
      const [center,height,across,along]=poles.get(`${columns[base+12]},${columns[base+14]}`)
      const level=columns[base+13]-.065
      assert(Math.abs(center-height/2-level-Math.hypot(columns[base],columns[base+2]))<.00001)
      assert(Math.abs(center+height/2-level-columns[base+5])<.00001)
      assert(Math.hypot(columns[base+8]*.45-across,columns[base+10]*.45-along)<.00001)
    }
    const projected={vertexShader,fragmentShader,uniforms:{}}
    mastReflection.material.onBeforeCompile(projected)
    assert(projected.vertexShader.includes('range>=mastReach'))
    assert.equal(projected.uniforms.waveTime,shader.uniforms.waveTime)
    assert.equal(projected.uniforms.coastMask.value,shader.uniforms.coastMask.value)
    assert(projected.vertexShader.includes('mastPoint=')&&projected.fragmentShader.includes('mastFade*stroke'))
    const ripples=projected.fragmentShader.match(/vec2 drift=sin[\s\S]*?fwidth\(crossPhase\)\)\);/)
    assert(ripples&&shader.fragmentShader.includes(ripples[0]))
    assert(projected.vertexShader.includes('tip=pennantTip+tiltShift(')&&projected.vertexShader.includes('dot(right,tip.xz)'))
    assert(projected.fragmentShader.includes('shifted.x-.5*ensignReach.x'))
    assert(projected.fragmentShader.includes('length(vec2(.145,.225)*mastView.xy)*taper'))
    const tips=mastReflection.geometry.attributes.pennantTip,flags=[]
    scene.traverse(mesh=>{if(mesh.name==='hercules-sail-ensign')flags.push(mesh)})
    assert.equal(tips.count,flags.length)
    const sample=time=>{
      scene.userData.update({clock:time,x:0,y:0,z:0})
      for(let index=0;index<tips.count;index++){
        const start=index*16
        const flag=flags.find(mesh=>Math.hypot(mesh.position.x-columns[start+12],mesh.position.z-columns[start+14])<.001)
        assert(flag)
        const cloth=flag.geometry.attributes.position
        const edge=scene.position.clone().fromBufferAttribute(cloth,cloth.count/2-1)
        const tip=scene.position.clone().fromBufferAttribute(tips,index)
        assert(edge.applyQuaternion(flag.quaternion).multiplyScalar(.62).distanceTo(tip)<.000001)
      }
      return tips.array.slice()
    }
    const first=sample(1.25),version=tips.version
    assert.deepEqual(first,sample(1.26))
    assert.equal(tips.version,version)
    assert.notDeepEqual(first,sample(1.89))
    assert.deepEqual(first,sample(1.25))
  }
  const contact=contactGeometry(scene,boats,quality,wet,ShaderLib,mirrored?shader:null)
  const flag=scene.getObjectByName('hercules-club-ensign')
  checkEnsign(scene,quality,flag,quality>.8?16:5)
  const passengerFlag=scene.getObjectByName('hercules-passenger-ensign')
  assert.equal(!!passengerFlag,quality>.8)
  if(passengerFlag){
    assert.equal(passengerFlag.rotation.y,flag.rotation.y)
    const mast=scene.getObjectByName('hercules-passenger-ship').geometry.attributes.position
    const anchor=passengerFlag.position
    let match=false
    for(let site=0;site<mast.count;site++){
      if(Math.hypot(mast.getX(site)-anchor.x,mast.getY(site)-anchor.y-.26,mast.getZ(site)-anchor.z)<.001)match=true
    }
    assert(match)
    checkEnsign(scene,quality,passengerFlag,9)
  }
  let ensigns=0
  scene.traverse(mesh=>{
    if(mesh.name!=='hercules-sail-ensign')return
    assert.equal(mesh.rotation.y,flag.rotation.y)
    const pole=poles.get(`${Math.fround(mesh.position.x)},${Math.fround(mesh.position.z)}`)
    assert(pole&&Math.abs(pole[0]+pole[1]*.5-mesh.position.y-.64*mesh.scale.x/.62)<.0001)
    checkStandingRigging(mesh,Raycaster)
    checkEnsign(scene,quality,mesh,9)
    ensigns++
  })
  assert.equal(ensigns,quality>.8?4:0)
  assert.equal(hulls.posts,quality>.8?boats.size*15:0)
  assert.equal(hulls.helms,quality>=2?8:0)
  assert.equal(ridges,wet?1:3)
  const skyline=scene.children.filter(mesh=>mesh.name==='terrain-ridgeline')
  assert.equal(skyline.length,ridges)
  for(const mesh of skyline)assert.equal(mesh.position.y,0)
  scene.userData.update({x:99,y:61,z:-580,clock:3})
  for(const [layer,mesh] of skyline.entries()){
    const influence=[1770/3600,1360/2700,950/1600][layer]
    assert(Math.abs(mesh.position.x-(99+201*influence))<.0001)
    assert(Math.abs(mesh.position.y-61*(1-influence))<.0001)
    assert(Math.abs(mesh.position.z-(-580+230*influence))<.0001)
  }
  scene.userData.dispose?.();dispose(scene)
  return {id:'MC',wet,quality,reflections,water:position.count,segments,pairs,borders,ridges,connected,boats:boats.size,unmasked,hulls,tunnel,contact,arcades}
}

function checkHullWash(scene,ShaderLib,clock){
  const material=scene.getObjectByName('yacht-hulls').material
  const shader={...ShaderLib.standard,uniforms:{}}
  material.onBeforeCompile(shader)
  const water=scene.getObjectByName('terrain-water').geometry.attributes.position.getY(0)
  assert(Math.abs(shader.uniforms.hullLevel.value-water)<.0001)
  if(clock)assert.equal(shader.uniforms.waveTime,clock)
  assert(shader.vertexShader.includes('transformed.y-hullLevel'))
  assert(shader.fragmentShader.includes('vec2 samplePos=splashSite.xy;'))
  assert(shader.fragmentShader.includes('dot(localFlow,vec2(2.17,4.13))+waveTime*1.1'))
  assert(shader.fragmentShader.includes('sin(crest+surge*.62)'))
  assert(shader.fragmentShader.includes('dot(hullPixel,vec2(2.17,4.13))'))
  const reflection=scene.getObjectByName('yacht-reflections')
  if(reflection){
    const mirror={...ShaderLib.basic,uniforms:{}}
    reflection.material.onBeforeCompile(mirror)
    const flow=shader.fragmentShader.slice(shader.fragmentShader.indexOf('vec2 drift='),shader.fragmentShader.indexOf('float surge=')).trim()
    assert(flow.length>150&&mirror.fragmentShader.includes(flow))
  }
  assert(shader.fragmentShader.includes('roughnessFactor,.12,splash)'))
  const {boatRise:rise,boatTilt:tilt}=shader.uniforms
  assert.equal(tilt.value.length,rise.value.length*4)
  let first,initialTilt
  for(const tick of [1.25,3.68,1.25,0]){
    scene.userData.update({x:0,y:0,z:0,clock:tick})
    assert.equal(shader.uniforms.waveTime.value,tick)
    assert.equal(rise.value[0],0)
    assert(rise.value.every(height=>Math.abs(height)<.09))
    assert(rise.value.some(height=>Math.abs(height)>.017))
    assert(tilt.value.every(Number.isFinite))
    assert(tilt.value.slice(0,4).every(value=>value===0))
    let peak=0
    for(let slot=6;slot<tilt.value.length;slot+=4)peak=Math.max(peak,Math.hypot(tilt.value[slot],tilt.value[slot+1]))
    assert(peak>.001&&peak<.01045)
    if(!first){first=rise.value.slice();initialTilt=tilt.value.slice()}
    else if(tick===1.25){assert.deepEqual(first,rise.value);assert.deepEqual(initialTilt,tilt.value)}
    else{assert.notDeepEqual(first,rise.value);assert.notDeepEqual(initialTilt,tilt.value)}
  }
  const hulls=new Set()
  scene.traverse(mesh=>{
    if(!mesh.name.startsWith('yacht-')&&!['boat-shadows','sailboat-mast-reflections','sailboat-masts','hercules-sail-ensign'].includes(mesh.name))return
    const probe={...(mesh.material.isMeshStandardMaterial?ShaderLib.standard:ShaderLib.basic),uniforms:{}}
    mesh.material.onBeforeCompile(probe)
    assert.equal(probe.uniforms.boatRise,rise,mesh.name)
    assert.equal(probe.uniforms.boatTilt,tilt,mesh.name)
    const {vesselId,lineWeight}=mesh.geometry.attributes
    if(vesselId){
      assert(vesselId.array.every(index=>index>0&&index<rise.value.length))
      if(mesh.name==='yacht-hulls')for(const index of vesselId.array)hulls.add(index)
    }
    if(lineWeight){
      assert.equal(lineWeight.count,vesselId.count)
      if(mesh.name==='yacht-rigging'){
        const {position,tetherCurve,tetherAxis}=mesh.geometry.attributes
        assert.equal(tetherCurve.count,position.count)
        assert.equal(tetherAxis.count,position.count)
        assert(tetherCurve.array.every(Number.isFinite)&&tetherAxis.array.every(Number.isFinite))
        const rig={...ShaderLib.basic,uniforms:{}}
        mesh.material.onBeforeCompile(rig)
        assert(rig.vertexShader.includes('attribute float tetherCurve;'))
        assert(rig.vertexShader.includes('float tension=clamp(-4.2*axialMotion,-.11,.11);'))
        for(let index=0;index<lineWeight.count;index+=2){
          const start=lineWeight.getX(index),end=lineWeight.getX(index+1)
          if(start===end)continue
          assert(start>end)
          for(const vertex of [index,index+1]){
            const amount=lineWeight.getX(vertex)
            assert(Math.abs(tetherCurve.getX(vertex)-Math.sin(Math.PI*amount))<1e-6)
            assert(Math.abs(Math.hypot(tetherAxis.getX(vertex),tetherAxis.getY(vertex),tetherAxis.getZ(vertex))-1)<1e-5)
          }
          if(end>0){
            assert.equal(tetherCurve.getX(index+1),tetherCurve.getX(index+2))
          }else assert.equal(tetherCurve.getX(index+1),0)
        }
      }
      for(let index=0;index<lineWeight.count;index+=2){
        assert.equal(vesselId.getX(index),vesselId.getX(index+1))
        if(lineWeight.getX(index+1)===0){
          for(let span=0;span<5;span++){
            assert.equal(lineWeight.array[index-2*span],51*(span+1))
            assert.equal(lineWeight.array[index-2*span+1],51*span)
          }
        }
      }
    }
  })
  assert.equal(hulls.size,rise.value.length-1)
}

function marinaGeometry({terrain,route,tracks,Scene,FogExp2,dispose,ShaderLib,Raycaster,helixRoute,rainfallWind,Vector3},id,wet,quality,reflections=true){
  const scene=new Scene(),path=route(tracks.find(track=>track.id===id))
  scene.fog=new FogExp2(wet?0x899ca9:0x9bb0c2,wet?.0041:.00217)
  terrain(scene,path,{quality,wet,reflections})
  if(id==='AE'||id==='SG'){
    const wall=scene.getObjectByName('marina-promenade')
    const {position,uv,waterContact,mooringDelta}=wall.geometry.attributes
    const fittings=scene.getObjectByName('promenade-fittings')
    assert.equal(!!fittings,quality>.8)
    const service=wall.geometry.attributes.serviceDelta
    assert.equal(!!service,id==='AE'&&quality>.8)
    if(id==='SG'){
      const plaza=scene.getObjectByName('flyer-promenade'),bridge=path.get(Math.round(4475/path.step))
      assert.equal(!!plaza.material.bumpMap,quality>.8)
      plaza.updateMatrixWorld(true)
      const ray=new Raycaster(),pose=plaza.matrix.clone(),anchor=plaza.position.clone()
      ray.ray.direction.set(0,-1,0)
      const channel=scene.getObjectByName('terrain-water')
      channel.updateMatrixWorld(true)
      const palms=scene.getObjectByName('flyer-palms')
      assert(palms.count>=15&&palms.instanceMatrix.array.every(Number.isFinite))
      const helix=scene.getObjectByName('helix-truss')
      assert(helix.count>1100&&helix.instanceMatrix.array.every(Number.isFinite))
      const lights=helix.geometry.attributes.litStation
      const facade=scene.getObjectByName('marina-crystal-pavilions').geometry.attributes
      assert.equal(!!lights,quality>.8)
      assert.equal(!!facade.pavilionSurface,quality>.8)
      if(lights){
        assert.equal(lights.count,helix.count)
        const stations=new Uint8Array(281)
        for(const site of lights.array)if(site>=0)stations[site]++
        assert(stations.every((count,site)=>count===(site?4:0)))
        assert.equal(facade.pavilionSurface.count,facade.position.count)
        assert(facade.position.array.every(Number.isFinite))
        assert(facade.pavilionSurface.array.includes(1)&&facade.pavilionSurface.array.includes(2))
      }
      const curve=helixRoute(path)
      assert(Math.abs(curve.getLength()-285)<.01)
      const walkway=scene.getObjectByName('helix-walkway').geometry.attributes
      assert.equal(!!walkway.helixSite,quality>.8)
      assert.equal(!!walkway.helixDirection,quality>.8&&wet)
      if(walkway.helixDirection){
        for(let index=0;index<walkway.position.count;index++){
          if(walkway.helixSite.getZ(index)!==1)continue
          const direction=curve.getTangentAt(walkway.helixSite.getY(index)/280)
          assert(direction.distanceTo(anchor.fromBufferAttribute(walkway.helixDirection,index))<.00001)
        }
      }
      if(walkway.helixSite)assert.equal(walkway.helixSite.count,walkway.position.count)
      for(const station of [28,84,140,196]){
        const center=curve.getPointAt(station/280),direction=curve.getTangentAt(station/280)
        for(const reach of [3.12,6,10.42]){
          ray.ray.origin.copy(center).add(anchor.set(direction.z*reach,.5,-direction.x*reach))
          const hits=ray.intersectObject(scene.getObjectByName('helix-walkway'),false)
          assert(hits.some(hit=>Math.abs(hit.distance-.5)<.03))
          assert(hits.some(hit=>Math.abs(hit.distance-1.02)<.01))
        }
        for(let offset=-3.5;offset<=3.5;offset+=.5){
          const position=curve.getPointAt((station+offset)/280)
          const side=curve.getTangentAt((station+offset)/280)
          ray.ray.direction.set(side.z,0,-side.x).normalize()
          for(const eye of [.24,.8,1.4,1.8,2.16]){
            ray.ray.origin.copy(position);ray.ray.origin.y+=eye
            ray.far=5.8
            assert(!ray.intersectObject(helix,false).length,`blocked helix platform ${station} offset ${offset} height ${eye}`)
          }
        }
        ray.far=Infinity;ray.ray.direction.set(0,-1,0)
      }
      let piers=0,primary=0
      const railSites=[]
      for(let index=0;index<helix.count;index++){
        helix.getMatrixAt(index,pose)
        const axes=pose.elements
        const length=Math.hypot(axes[4],axes[5],axes[6])
        assert(length>.04&&length<10,`helix member ${index} length ${length}`)
        const diameter=2*Math.hypot(axes[0],axes[1],axes[2])
        if(Math.abs(diameter-.273)<1e-6)primary++
        if(Math.abs(diameter-.166)<1e-6&&Math.abs(axes[5])>1)railSites.push(new Vector3(axes[12],axes[13],axes[14]))
        if(diameter>2){
          piers++
          assert(Math.abs(axes[13]-length/2+1.018-channel.geometry.attributes.position.getY(0))<.001)
        }
      }
      for(const station of [28,84,140,196]){
        for(const side of [-1,1]){
          const ratio=(station+side*4.3)/280
          const direction=curve.getTangentAt(ratio)
          const opening=curve.getPointAt(ratio).add(new Vector3(direction.z*2.96,.605,-direction.x*2.96))
          assert(railSites.some(site=>site.distanceTo(opening)<.002),`platform railing gap at ${station} side ${side}`)
        }
      }
      assert.equal(piers,quality>.8?0:4)
      assert.equal(primary,quality>.8?560:280)
      const columns=scene.getObjectByName('helix-piers')
      assert.equal(!!columns,quality>.8)
      if(columns){
        assert.equal(columns.count,4)
        const contacts=[]
        scene.traverse(mesh=>{if(mesh.name==='helix-pier-contact')contacts.push(mesh)})
        const faces=quality>=2?40:24
        assert.equal(contacts.reduce((sum,mesh)=>sum+mesh.geometry.index.count,0),4*faces*6)
        const shader={...ShaderLib.standard,uniforms:{}},foam={...ShaderLib.basic,uniforms:{}}
        columns.material.onBeforeCompile(shader);contacts[0].material.onBeforeCompile(foam)
        assert.equal(shader.uniforms.waveTime,foam.uniforms.waveTime)
        for(let index=0;index<columns.count;index++){
          columns.getMatrixAt(index,pose)
          anchor.setFromMatrixPosition(pose)
          const expected=curve.getPointAt([45,110,175,240][index]/285)
          assert(Math.hypot(anchor.x-expected.x,anchor.z-expected.z)<.001)
          assert(Math.abs(anchor.y+1-channel.geometry.attributes.position.getY(0))<.001)
          assert(pose.elements[5]>2)
          let aligned=0
          for(const mesh of contacts){
            const rim=mesh.geometry.attributes.position
            for(let site=0;site<rim.count;site+=2){
              const gap=Math.hypot(anchor.x-rim.getX(site),anchor.z-rim.getZ(site))
              if(Math.abs(gap-1.286)<.001)aligned++
            }
          }
          assert.equal(aligned,faces)
        }
      }
      if(quality>.8){
        const shader={...ShaderLib.standard,uniforms:{}}
        channel.material.onBeforeCompile(shader)
        assert.equal(!!shader.uniforms.basinHeights,reflections)
        assert.equal(!!shader.uniforms.rainScreen,wet)
        if(wet){
          const mask=shader.uniforms.rainScreen.value,bounds=shader.uniforms.rainBounds.value
          const {data,width,height}=mask.image
          const value=point=>{
            const column=Math.floor((point.x-bounds.x)*bounds.z*width)
            const row=Math.floor((point.z-bounds.y)*bounds.w*height)
            return data[row*width+column]
          }
          const original=data.slice(),version=mask.version
          const {east,south}=rainfallWind
          const tick=()=>scene.userData.update({...bridge,clock:2})
          tick();assert.equal(mask.version,version)
          try{
            for(const sign of [1,-1]){
              rainfallWind.east=sign*east;rainfallWind.south=sign*south
              tick()
              for(let station=2;station<=278;station+=2){
                const center=curve.getPointAt(station/280),direction=curve.getTangentAt(station/280)
                const fall=(center.y-channel.geometry.attributes.position.getY(0))/7.655
                center.x+=fall*rainfallWind.east;center.z+=fall*rainfallWind.south
                assert.equal(value(center),255,`deck rain leak ${station}`)
                center.x-=8*direction.z;center.z+=8*direction.x
                assert.equal(value(center),0,`open water blocked ${station}`)
              }
              if(sign<0)assert(data.some((pixel,index)=>pixel===255&&!original[index]))
            }
          }finally{rainfallWind.east=east;rainfallWind.south=south;tick()}
          assert.deepEqual(data,original)
          assert.equal(mask.version,version+2)
        }
        if(reflections){
          const pixels=shader.uniforms.basinHeights.value.image.data
          assert(pixels.some((value,index)=>index%4===1&&value>pixels[index-1]+20))
        }
      }
      let treeCount=0
      scene.traverse(mesh=>{
        if(mesh.name!=='terrain-woodland')return
        assert(mesh.instanceMatrix.array.every(Number.isFinite))
        treeCount+=mesh.count
      })
      assert(treeCount>36,`Flyer woodland panels ${treeCount}`)
      for(let station=4475;station<=4565;station+=3){
        const row=path.get(Math.round(station/path.step))
        for(const side of [8,34,40,46]){
          ray.ray.origin.set(row.x+row.rx*side,row.y+2,row.z+row.rz*side)
          assert.equal(!!ray.intersectObject(channel,false)[0],side>8,`Flyer channel at ${station} m, offset ${side} m`)
        }
      }
      const deck=scene.getObjectByName('flyer-footbridge')
      assert.equal(!!deck,quality>.8)
      if(deck){
        deck.updateMatrixWorld(true)
        assert(deck.material.bumpMap===plaza.material.bumpMap)
        assert(deck.geometry.attributes.uv.array.every(Number.isFinite))
        const segments=quality>=2?192:72,start=position.count-segments*4
        assert.equal(wall.geometry.userData.plazaStart,start)
        for(let index=start;index<position.count;index+=4){
          anchor.fromBufferAttribute(position,index)
          assert(Math.abs(Math.hypot(anchor.x-plaza.position.x,anchor.z-plaza.position.z)-52)<.001)
          assert(Math.abs(anchor.y-plaza.position.y+.13)<.001)
          const next=index+4===position.count?start:index+4
          assert(ray.ray.origin.fromBufferAttribute(position,index+2).distanceTo(anchor.fromBufferAttribute(position,next))<.001)
        }
        assert(Math.abs(uv.getX(position.count-1)/1.2-274)<.001)
        for(const side of [-1,1])for(let post=-4;post<=4;post++){
          ray.ray.origin.set(post*1.62,1,side*3.92).applyMatrix4(deck.matrixWorld)
          const hit=ray.intersectObjects([plaza,deck],false)[0]
          assert(hit&&Math.abs(hit.point.y-bridge.y+(post>=2?.4:.415))<.001)
        }
      }
      let clearance=Infinity
      for(const name of ['flyer-promenade-lights','flyer-promenade-markers']){
        const mesh=scene.getObjectByName(name)
        assert.equal(!!mesh,quality>.8)
        if(!mesh)continue
        assert.equal(mesh.count,16)
        for(let index=0;index<mesh.count;index++){
          mesh.getMatrixAt(index,pose)
          anchor.setFromMatrixPosition(pose)
          ray.ray.origin.copy(anchor);ray.ray.origin.y+=.14
          const hit=ray.intersectObject(plaza,false)[0]
          assert(hit&&Math.abs(hit.point.y-anchor.y)<.001,`${name} unsupported base ${index}`)
          const east=anchor.x-plaza.position.x,south=anchor.z-plaza.position.z
          assert(Math.abs(Math.hypot(east,south)-50.6)<.001)
          if(east*bridge.rx+south*bridge.rz<0)clearance=Math.min(clearance,Math.abs(east*bridge.rz-south*bridge.rx)-.37-4.07)
        }
      }
      if(quality>.8)assert(clearance>.49&&clearance<.55)
      if(fittings)for(let index=0;index<fittings.count;index++){
        fittings.getMatrixAt(index,pose)
        anchor.setFromMatrixPosition(pose)
        const east=anchor.x-bridge.x,south=anchor.z-bridge.z
        const side=east*bridge.rx+south*bridge.rz-38,depth=east*bridge.rz-south*bridge.rx
        assert(Math.abs(side)>7.4||Math.abs(depth)>4.5,`mooring ${index} intersects Flyer bridge`)
      }
    }
    if(id==='AE')for(const name of ['yas-promenade-lights','yas-quay-services']){
      const mesh=scene.getObjectByName(name)
      assert.equal(!!mesh,quality>.8)
      if(!mesh)continue
      assert(mesh.count>20&&mesh.instanceMatrix.array.every(Number.isFinite))
      const body=mesh.geometry
      assert(body.index.count/3>290&&body.attributes.position.array.every(Number.isFinite))
      assert.equal(body.attributes.normal.count,body.attributes.position.count)
      const ray=new Raycaster(),pose=wall.matrix.clone(),anchor=wall.position.clone()
      ray.ray.direction.set(0,-1,0)
      for(let index=0;index<mesh.count;index++){
        mesh.getMatrixAt(index,pose)
        anchor.setFromMatrixPosition(pose)
        ray.ray.origin.copy(anchor);ray.ray.origin.y+=.14
        const hit=ray.intersectObject(wall,false)[0]
        assert(hit&&Math.abs(hit.point.y-anchor.y)<.02,`${name} unsupported base ${index}`)
        const corner=hit.face.a
        assert.equal(service.getW(corner),Number(name==='yas-quay-services'))
        const offset=anchor.fromBufferAttribute(position,corner).applyMatrix4(pose.invert())
        assert(offset.distanceTo(ray.ray.origin.fromBufferAttribute(service,corner))<.001,`${name} detached shadow ${index}`)
      }
    }
    const mirror=scene.getObjectByName('promenade-reflection')
    assert.equal(!!mirror,quality>.8&&reflections)
    if(mirror){
      const {position,quayTile,quayPlane,quayMooring}=mirror.geometry.attributes
      const mirrorShader={...ShaderLib.basic,uniforms:{}},wallShader={...ShaderLib.standard,uniforms:{}}
      mirror.material.onBeforeCompile(mirrorShader)
      wall.material.onBeforeCompile(wallShader)
      assert.equal(mirrorShader.uniforms.waveTime,wallShader.uniforms.wallClock)
      assert.equal(mirrorShader.uniforms.mooringRange.value,wallShader.uniforms.mooringRange.value)
      assert.equal(mirrorShader.uniforms.mooringRange.value,quality>=2?135:95)
      const plazaOffset=mirror.geometry.userData.plazaOffset
      assert.equal(plazaOffset<mirror.geometry.index.count,id==='SG')
      if(id==='SG'){
        const center=scene.getObjectByName('flyer-promenade').position
        const radial=index=>Math.hypot(position.getX(index)-center.x,position.getZ(index)-center.z)
        for(let index=plazaOffset/6*4;index<position.count;index+=2){
          assert(Math.abs(radial(index+1)-52)<.001)
          assert(radial(index)>52&&radial(index)<53)
          assert.equal(quayMooring.getX(index),8)
        }
      }
      assert(position.count>20)
      for(const attribute of [position,quayTile,quayPlane,quayMooring]){
        assert.equal(attribute.count,position.count)
        assert(attribute.array.every(Number.isFinite))
      }
      for(let first=0;first<position.count;first+=4){
        assert.equal(quayTile.getZ(first),0)
        assert(quayTile.getZ(first+1)>0)
        assert(Math.abs(Math.hypot(quayPlane.getX(first),quayPlane.getY(first))-1)<1e-6)
      }
    }
    assert.equal(!!uv,quality>.8)
    assert.equal(!!waterContact,quality>.8)
    assert.equal(!!mooringDelta,quality>.8)
    if(quality>.8){
      assert(fittings.count>24&&fittings.instanceMatrix.array.every(Number.isFinite))
      const body=fittings.geometry
      assert(body.attributes.position.count===body.attributes.normal.count)
      assert(body.attributes.position.count===body.attributes.color.count)
      assert(body.index.count/3>(quality>=2?1200:290))
      wall.updateMatrixWorld(true)
      const ray=new Raycaster(),pose=wall.matrix.clone(),foot=wall.position.clone()
      ray.ray.direction.set(0,-1,0)
      for(let index=0;index<fittings.count;index++){
        fittings.getMatrixAt(index,pose)
        foot.set(-.56,0,0).applyMatrix4(pose)
        ray.ray.origin.copy(foot);ray.ray.origin.y+=.14
        const hit=ray.intersectObject(wall,false)[0]
        assert(hit&&Math.abs(hit.point.y-foot.y)<.02,`${id} unsupported bollard ${index}`)
      }
      for(let index=0;index<fittings.count;index++){
        fittings.getMatrixAt(index,pose)
        ray.ray.origin.set(.3,-.184,0).applyMatrix4(pose)
        ray.ray.direction.set(-1,0,0).transformDirection(pose)
        const hit=ray.intersectObject(wall,false)[0]
        assert(hit&&Math.abs(hit.distance-.3)<.03,`${id} unsupported fender ${index}`)
      }
      assert.equal(uv.count,position.count)
      assert.equal(mooringDelta.count,position.count)
      const group=wall.userData.capSize
      for(let index=group;index<position.count-group;index+=4){
        const edge=foot.fromBufferAttribute(position,index).distanceTo(ray.ray.origin.fromBufferAttribute(position,index+3))
        const local=foot.fromBufferAttribute(mooringDelta,index).distanceTo(ray.ray.origin.fromBufferAttribute(mooringDelta,index+3))
        assert(Math.abs(edge-local)<.00002,`${id} inconsistent shadow mapping at ${index}`)
      }
      assert.equal(waterContact.count,position.count)
      assert(uv.array.every(Number.isFinite))
      assert(waterContact.array.every(weight=>weight>=0&&weight<=1))
      assert(waterContact.array.some(weight=>weight>.7))
      assert(wall.material.bumpMap?.isDataTexture)
      const shader={...ShaderLib.standard,uniforms:{}}
      wall.material.onBeforeCompile(shader)
      assert(shader.fragmentShader.includes('roughnessFactor=mix(roughnessFactor,.32,damp);'))
      assert.equal(shader.fragmentShader.includes('float rain=sin(slab.x'),wet)
    }
  }
  const posts=new Map(),lines=[]
  let hulls=0,boats=0,fenders=0,knots=0,stanchions=0,waterlines=0
  scene.traverse(mesh=>{
    if(mesh.name==='yacht-water-contact'){
      const {position,hullSlide}=mesh.geometry.attributes
      assert(hullSlide.count===position.count&&hullSlide.array.every(Number.isFinite))
      for(let vertex=0;vertex<position.count;vertex+=128){
        const boat=hullSlide.getX(vertex)
        assert(boat>0)
        for(let site=vertex;site<vertex+128;site++)assert.equal(hullSlide.getX(site),boat)
        waterlines++
      }
    }
    if(mesh.name==='boat-shadows')boats+=mesh.count
    if(mesh.name==='yacht-fenders')fenders+=checkFenders(mesh,scene)
    if(mesh.name==='yacht-rails')stanchions+=checkRails(mesh,scene,quality)
    if(mesh.name==='yacht-rigging')lines.push(mesh)
    if(mesh.name==='yacht-hulls'){
      const shape=mesh.geometry,{position,normal,color}=shape.attributes
      assert.equal(position.count,normal.count);assert.equal(color.count,normal.count)
      assert(position.array.every(Number.isFinite)&&shape.index.array.every(value=>value<position.count))
      hulls+=shape.index.count/3
    }
    if(id!=='AE'||!mesh.isInstancedMesh||mesh.geometry.type!=='BoxGeometry')return
    const poses=mesh.instanceMatrix.array
    for(let base=0;base<poses.length;base+=16){
      if(Math.abs(poses[base]-.31)>.0001||Math.abs(poses[base+5]-.84)>.0001||Math.abs(poses[base+10]-.33)>.0001)continue
      posts.set(`${poses[base+12]},${poses[base+14]}`,poses[base+13])
    }
  })
  assert(boats>0&&hulls>boats*300)
  assert.equal(waterlines,quality>.8?boats:0)
  const capstans=checkCapstans(scene,quality,boats,Raycaster)
  assert.equal(stanchions,quality>.8?boats*15:0)
  const reflection=scene.getObjectByName('yacht-reflections')
  assert.equal(!!reflection,quality>.8&&reflections)
  if(!reflections&&quality>=2)checkHullWash(scene,ShaderLib)
  if(reflection){
    const profile=reflection.geometry.attributes.cabinProfile
    assert.equal(reflection.count,boats);assert.equal(profile.count,boats)
    assert(profile.array.every(Number.isFinite))
    const shader={...ShaderLib.basic,uniforms:{}}
    reflection.material.onBeforeCompile(shader)
    checkHullProjection(scene,reflection,shader)
    if(quality>=2)checkHullWash(scene,ShaderLib,shader.uniforms.waveTime)
  }
  if(id==='AE'&&quality>.8){
    for(const rig of lines){
      const points=rig.geometry.attributes.position
      const floats=rig.parent.children.find(child=>child.name==='yacht-fenders')?.count??0
      const limit=points.count-floats*2
      assert.equal(limit%20,0)
      for(let vertex=9;vertex<limit;vertex+=10){
        const center=posts.get(`${points.getX(vertex)},${points.getZ(vertex)}`)
        assert(Math.abs(points.getY(vertex)-center)<.42)
        knots++
      }
    }
    assert(knots>0&&knots<=posts.size*2)
  }else assert.equal(lines.length,0)
  assert.equal(fenders,quality>=2?knots*2:0)
  scene.userData.dispose?.();dispose(scene)
  return {id,wet,quality,reflections,boats,hulls,fenders,knots,stanchions,capstans,waterlines}
}

function lowlandTiles(scene,path,groundAt,wet,quality){
  const reach=wet?472:700,tiles=[]
  scene.traverse(mesh=>{if(mesh.name==='terrain-tile')tiles.push(mesh.geometry)})
  const {attributes}=tiles[0],{position,hollow}=attributes
  const extent=axis=>{
    const values=path.points.map(point=>point[axis])
    return Math.ceil((Math.max(...values)-Math.min(...values)+reach*2)/12)+1
  }
  const total=extent('x')*extent('z'),used=new Uint8Array(position.count)
  assert.equal(!!hollow,quality>.8)
  if(hollow){
    assert(hollow.normalized&&hollow.array instanceof Int8Array)
    assert(hollow.array.some(value=>value>20)&&hollow.array.some(value=>value<0))
  }
  for(const tile of tiles){
    for(const [name,attribute] of Object.entries(attributes))assert.equal(tile.attributes[name],attribute)
    for(const index of tile.index.array){
      assert(index<position.count)
      used[index]=1
    }
  }
  assert(used.every(Boolean))
  for(let index=0;index<position.count;index++){
    const height=groundAt(position.getX(index),position.getZ(index))
    assert(Math.abs(height-position.getY(index))<.001,'packed terrain elevation')
  }
  const bytes=Object.values(attributes).reduce((sum,attribute)=>sum+attribute.array.byteLength,0)
  const originalBytes=(bytes/position.count-(hollow?1:0))*total
  assert(bytes<originalBytes)
  return {total,vertices:position.count,bytes,originalBytes}
}

function landscapeSeams({terrain,landUse,route,tracks,Scene,FogExp2,Vector3,ShaderLib,Raycaster,dispose},id,wet,quality){
  const scene=new Scene(),path=route(tracks.find(track=>track.id===id))
  scene.fog=new FogExp2(0xa0b1c2,.002)
  scene.userData.sunOffset=new Vector3(75,51,-31)
  let groundAt,waterAt
  scene.userData.fitWoodlandRoots=(sample,shade,water)=>{groundAt=sample;waterAt=water}
  terrain(scene,path,{wet,quality,reflections:true})
  const record={id,wet,quality,woodland:0,margin:Infinity,stones:0,stoneError:0}
  const crops=id==='GB'&&landUse(path.track,'crops')
  if(id==='GB')record.shrubs=0
  if(id==='JP'||id==='GB')record.lowlands=lowlandTiles(scene,path,groundAt,wet,quality)
  const grass=landUse(path.track,'grass'),canopy=landUse(path.track,'rows'),scrub=landUse(path.track,'shrubs')
  if(id==='JP'||id==='AT'){
    const hills=scene.getObjectByName('terrain-foothills')
    assert.equal(!!hills,!wet)
    if(hills){
      const columns=quality>.8?576:288,rows=quality>.8?28:15
      const {position}=hills.geometry.attributes,indices=hills.geometry.index.array
      assert.equal(position.count,columns*(rows+1))
      assert.equal(indices.length,columns*rows*6)
      assert.equal(indices[2],(columns-1)*(rows+1)+1)
      const background=scene.children.filter(mesh=>mesh.name==='terrain-ridgeline')
      assert.equal(background.length,2)
      assert(background.every(mesh=>!mesh.material.depthWrite&&mesh.renderOrder<hills.renderOrder))
      record.ringCover=Infinity
      const [east,south,high,low,relief]=id==='JP'?[465,385,5,24,68]:[500,-225,14,39,518]
      for(let column=0;column<columns;column++){
        const first=column*(rows+1),last=(column+1)%columns*(rows+1)
        const outer=first+rows
        assert(Math.abs(Math.hypot(position.getX(outer)-east,position.getZ(outer)-south)-2400)<.001)
        for(let tick=0;tick<=32;tick++){
          const read=axis=>(axis.call(position,first)*(32-tick)+axis.call(position,last)*tick)/32
          const cover=groundAt(read(position.getX),read(position.getZ))-read(position.getY)
          record.ringCover=Math.min(record.ringCover,cover)
        }
      }
      assert(record.ringCover>.175,`${id} ring cover ${record.ringCover}`)
      const spread=position.getY(columns/48*high*(rows+1)+rows)-position.getY(columns/48*low*(rows+1)+rows)
      assert(Math.abs(spread-relief)<9,`${id} outer ring relief ${spread}`)
    }
  }
  if(id==='NL'){
    record.meadow=0
    record.duneRise=groundAt(-260,0)-groundAt(-92,0)
    assert(record.duneRise>4&&record.duneRise<16,`Zandvoort foredune ${record.duneRise}`)
  }
  if(id==='PT'){
    record.shrubs=0
    record.valleyDepth=groundAt(960,440)-groundAt(1040,120)
    assert(record.valleyDepth>45&&record.valleyDepth<70,`Algarve ravine ${record.valleyDepth}`)
  }
  if(id==='AT'||id==='JP'){
    record.meadow=0;record.shrubs=0;record.upland=0
  }
  if(id==='AT'){
    record.rise=groundAt(1080,-180)-groundAt(300,-180)
    assert(record.rise>45&&record.rise<155,`Spielberg hillside ${record.rise}`)
  }
  record.cuttings=0;record.toeCover=Infinity;record.oldToeCover=Infinity
  record.shoreWeight=0
  scene.traverse(mesh=>{
    if(mesh.name==='terrain-cutting'){
      const {position}=mesh.geometry.attributes,indices=mesh.geometry.index.array
      for(let offset=0;offset<indices.length;offset+=24){
        record.cuttings++
        const first=indices[offset]+4,last=first+5
        const east=position.getX(first),south=position.getZ(first),height=position.getY(first)
        const across=position.getX(last)-east,along=position.getZ(last)-south,rise=position.getY(last)-height
        const from=groundAt(east,south)-.42,to=groundAt(east+across,south+along)-.42
        for(let step=0;step<=16;step++){
          const fraction=step/16,ground=groundAt(east+across*fraction,south+along*fraction)
          record.toeCover=Math.min(record.toeCover,ground-height-rise*fraction)
          record.oldToeCover=Math.min(record.oldToeCover,ground-from-(to-from)*fraction)
        }
      }
    }
    const undergrowth=(id==='AT'||id==='NL'||id==='PT'||id==='JP'||id==='GB')&&mesh.name==='terrain-understory'
    if(mesh.name!=='terrain-woodland'&&!undergrowth)return
    if(undergrowth){
      const shader={...ShaderLib.basic,uniforms:{}}
      mesh.material.onBeforeCompile(shader)
      const {oatWind,oatTime}=shader.uniforms
      assert(oatWind.value.length()>0)
      scene.userData.update({x:640,z:0,clock:17})
      assert.equal(oatTime.value,17)
      record[mesh.material.map.image.height===192?'meadow':'shrubs']+=mesh.count
    }else if(!record.woodland){
      const shader={...ShaderLib.basic,uniforms:{}}
      mesh.material.onBeforeCompile(shader)
      if(quality>.8)assert(shader.vertexShader.includes('min(1.,uv.y*2.)'))
      if(['BE','DE3','IT2','DE','JP','AT','GB','FR3','IT3'].includes(id)){
        assert.equal(shader.uniforms.leafContrast?.value,quality>.8?(wet?.51:1):undefined)
        assert.equal(shader.fragmentShader.includes('sunwardLeaf'),quality>.8)
      }
    }
    if(!undergrowth)record.woodland+=mesh.count
    const poses=mesh.instanceMatrix.array
    for(let base=0;base<poses.length;base+=16){
      if(undergrowth){
        const east=poses[base+12],south=poses[base+14]
        if(mesh.material.map.image.height===192){
          assert(grass(east,south,0)>=(id==='JP'?.23999:.45999),`${id} grass outside meadow`)
        }else if(id==='PT'){
          assert(scrub(east,south,0)>=.10999,'Algarve shrub outside scrubland')
        }else if(id==='GB'){
          const cover=canopy(east,south,0)
          assert(cover>=.10999&&cover<=.75001&&crops(east,south,1)<=.29001,'Silverstone shrub outside forest edge')
        }else{
          assert(grass(east,south,0)>=.06999&&canopy(east,south,0)>=.11999,`${id} shrub outside forest edge`)
        }
      }
      if(!undergrowth&&(id==='JP'||id==='AT')){
        let nearest=Infinity
        for(let index=0;index<path.count;index+=8){
          const point=path.points[index]
          nearest=Math.min(nearest,(point.x-poses[base+12])**2+(point.z-poses[base+14])**2)
        }
        if(nearest>425**2){
          record.upland++
          assert(nearest<640**2,`${id} woodland outside near terrain`)
        }
      }
      const segments=Math.ceil(Math.hypot(poses[base],poses[base+2])/.33)
      for(let sample=0;sample<=segments;sample++){
        const fraction=sample/segments-.5
        const bottom=poses[base+13]-.5*poses[base+5]+fraction*poses[base+1]
        const east=poses[base+12]+poses[base]*fraction,south=poses[base+14]+poses[base+2]*fraction
        record.margin=Math.min(record.margin,groundAt(east,south)-bottom)
        if(waterAt)record.shoreWeight=Math.max(record.shoreWeight,waterAt(east,south))
      }
    }
  })
  assert.equal(record.cuttings>0,!path.track.city&&!path.track.oval,`${id} cutting coverage`)
  assert(record.toeCover>.075,`${id} toe cover ${record.toeCover}`)
  assert(record.woodland||path.track.city||path.track.desert||path.track.oval,`${id} missing woodland`)
  assert(record.margin>.023,`${id} roots margin ${record.margin}`)
  assert(record.shoreWeight<.391,`${id} woodland crossing shoreline ${record.shoreWeight}`)
  if(id==='NL')assert.equal(record.meadow>100,quality>.8,`dune grass ${record.meadow}`)
  if(id==='PT')assert.equal(record.shrubs>100,quality>.8,`Algarve scrub ${record.shrubs}`)
  if(id==='GB')assert(quality>.8?record.shrubs>0&&record.shrubs<=900:record.shrubs===0)
  if(id==='AT'||id==='JP'){
    assert.equal(record.upland>0,!wet&&quality>.8,`${id} upland woodland ${record.upland}`)
    assert.equal(record.meadow>100,quality>.8,`meadow ${record.meadow}`)
    assert.equal(record.shrubs>100,quality>.8,`shrubs ${record.shrubs}`)
    assert(record.meadow+record.shrubs<10000)
  }
  if(id==='IT'||id==='BE'){
    const river=id==='IT'?'lambro':'eau-rouge'
    const bank=scene.getObjectByName(river+'-bank'),water=scene.getObjectByName(river+'-stream')
    const rocks=scene.getObjectByName(river+'-rocks'),points=bank.geometry.attributes.position
    assert.equal(bank.parent,water.parent)
    assert.equal(!!rocks,quality>.8)
    assert.equal(!!bank.geometry.attributes.shoreWet,quality>.8)
    const faces=bank.geometry.index.array,edges=new Map()
    for(let first=0;first<faces.length;first+=3){
      const from=faces[first],to=faces[first+1],last=faces[first+2]
      const area=(points.getX(to)-points.getX(from))*(points.getZ(last)-points.getZ(from))-
        (points.getX(last)-points.getX(from))*(points.getZ(to)-points.getZ(from))
      assert(area<-.0001,`${id} folded bank at ${first}`)
      for(const [start,end] of [[from,to],[to,last],[last,from]]){
        const key=Math.min(start,end)*points.count+Math.max(start,end)
        edges.set(key,(edges.get(key)??0)+1)
      }
    }
    record.bankEdges=0
    const portals=[-1,1].map(side=>scene.getObjectByName('eau-rouge-portal-'+side)).filter(Boolean)
    for(const [key,count] of edges){
      if(count===2)continue
      assert.equal(count,1)
      const first=Math.floor(key/points.count),last=key%points.count
      const atMouth=last-first===1&&portals.some(mesh=>{
        const rim=mesh.geometry.attributes.position
        return Math.hypot(points.getX(first)-rim.getX(0),points.getZ(first)-rim.getZ(0))<26
      })
      if(atMouth)continue
      record.bankEdges++
      for(let sample=0;sample<=32;sample++){
        const value=read=>(read.call(points,first)*(32-sample)+read.call(points,last)*sample)/32
        const cover=groundAt(value(points.getX),value(points.getZ))-value(points.getY)
        assert(cover>.075,`${id} riverbank cover ${cover} at ${first} to ${last}`)
      }
    }
    assert(record.bankEdges>100)
    if(rocks){
      const shader={...ShaderLib.standard,uniforms:{}}
      rocks.material.onBeforeCompile(shader)
      const plane=shader.uniforms.creekLevel.value
      const stream=water.geometry.attributes.position,mask=bank.geometry.attributes.shoreWet
      for(let index=0;index<stream.count;index+=3){
        const level=plane.x*stream.getX(index)+stream.getY(index)+plane.z*stream.getZ(index)+plane.w
        assert(Math.abs(level)<.0001,`${id} waterline ${level}`)
      }
      for(let index=0;index<points.count;index++){
        const height=plane.x*points.getX(index)+points.getY(index)+plane.z*points.getZ(index)+plane.w
        assert(Math.abs(mask.getY(index)*32767/512-height)<.0011,`${id} bank waterline ${height}`)
      }
      const cast=new Raycaster(new Vector3(),new Vector3(0,-1,0)),poses=rocks.instanceMatrix.array
      record.stones=rocks.count
      assert(record.stones>50)
      for(let base=0;base<poses.length;base+=16){
        cast.ray.origin.set(poses[base+12],poses[base+13]+2,poses[base+14])
        const [hit]=cast.intersectObject(bank,false)
        assert(hit,`${id} stone ${base/16} outside riverbank`)
        record.stoneError=Math.max(record.stoneError,Math.abs(2-hit.distance-poses[base+5]*.18))
      }
      assert(record.stoneError<.0005,`${id} bank error ${record.stoneError}`)
    }
    for(const end of [0,points.count-1])for(let bearing=0;bearing<8;bearing++){
      const radius=wet?540:960,angle=bearing*Math.PI/4
      const x=points.getX(end)+Math.cos(angle)*radius,z=points.getZ(end)+Math.sin(angle)*radius
      scene.userData.update({x,z,clock:0})
      assert(bank.parent.visible,`${id} stream culled too soon`)
    }
    scene.userData.update({x:1e5,z:1e5,clock:0})
    assert(!bank.parent.visible)
  }
  scene.userData.dispose?.();dispose(scene)
  return record
}

async function offlineGeometry(){
  if(banksOnly||driving||process.argv.includes('--relief')||process.argv.includes('--gpu'))throw Error('--geometry must run separately from browser checks')
  const skip=()=>{},gradient=()=>({addColorStop:skip})
  const blank=(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)})
  globalThis.document={createElement:()=>{
    const context=new Proxy({createImageData:blank,createLinearGradient:gradient,createRadialGradient:gradient,
      getImageData:(east,south,width,height)=>blank(width,height),measureText:()=>({width:21})},
      {get:(target,key)=>target[key]??skip})
    return {getContext:()=>context}
  }}
  const {terrain,landUse}=await import('./terrain.js'),{tracks,route}=await import('./catalog.js')
  const {roadHeight}=await import('./surface.js'),{dispose}=await import('./models.js')
  const {Scene,Vector3,FogExp2,ShaderLib,Raycaster}=await import('three')
  const {herculesDocks,waterShadows,waterfront,helixRoute}=await import('./waterfront.js')
  const {rainfallWind}=await import('./weather-cover.js')
  const {landmarks}=await import('./landmarks.js')
  const {trackside}=await import('./trackside.js')
  const environment={terrain,landUse,tracks,route,roadHeight,dispose,Scene,Vector3,FogExp2,ShaderLib,Raycaster,herculesDocks,landmarks,waterShadows,waterfront,trackside,helixRoute,rainfallWind}
  if(seamsOnly){
    const all=process.argv.includes('--all'),quick=all&&!process.argv.includes('--matrix')
    const ids=all?tracks.map(track=>track.id):['BE','IT','AT','JP','PT','NL']
    for(const id of ids)for(const wet of quick?[false]:[false,true])for(const quality of quick?[2]:[2,1.35,.8]){
      console.log(JSON.stringify(landscapeSeams(environment,id,wet,quality)))
    }
    return
  }
  shadowCoverage(environment)
  flatProjection()
  const layout=new Map()
  let completed=0
  for(const wet of [false,true])for(const quality of [2,1.35,.8]){
    for(const reflections of quality>.8?[true,false]:[true]){
      console.log(JSON.stringify(harborGeometry(environment,wet,quality,reflections,layout)))
      completed++
    }
  }
  for(const id of ['AE','SG','SA'])for(const wet of [false,true])for(const quality of [2,1.35,.8]){
    for(const reflections of quality===2?[true,false]:[true]){
      console.log(JSON.stringify(marinaGeometry(environment,id,wet,quality,reflections)))
      completed++
    }
  }
  for(const id of ['US5','US9','US8'])for(const wet of [false,true])for(const quality of [2,1.35,.8]){
    const sample=measure({id,wet,quality,offline:true},environment)
    console.log(JSON.stringify(sample))
    checkGeometry(sample)
    completed++
  }
  console.log(`${completed} terrain geometry samples passed; canvas drawing and WebGL not tested`)
}

async function run(){
  if(geometryOnly)return offlineGeometry()
  const {chromium}=require('playwright-core')
  const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader']})
  try{
    const page=await browser.newPage(),errors=[]
    page.on('pageerror',error=>errors.push(error.message))
    page.on('console',message=>{if(message.type()==='error')errors.push(message.text())})
    await page.addScriptTag({content:bundle.outputFiles[0].text})
    if(process.argv.includes('--foothills')){
      for(const id of ['JP','AT'])for(const quality of [2,1.35,.8]){
        const result=await page.evaluate(foothillView,{id,quality})
        console.log(JSON.stringify(result))
        assert.deepEqual(errors,[])
        assert(result.views>=2&&result.affected>100)
        assert(result.roadViews>0&&result.roadPixels>50)
        assert.equal(result.drift,0)
      }
      await page.evaluate(()=>window.terrainRenderer.dispose())
      return
    }
    if(forestEdge){
      const farms=['GB','FR3','IT3'],matrix=process.argv.includes('--matrix')
      const sparsePanels=new Map()
      for(const id of ['BE','DE3','IT2','DE','JP','AT',...farms])for(const quality of matrix?[.8,1.35,2]:[2]){
        const farm=quality>.8&&farms.includes(id),samples=[]
        for(const wet of [false,true]){
          const result=await page.evaluate(forestEdgeView,{id,wet,farm,quality})
          console.log(JSON.stringify(result))
          assert.deepEqual(errors,[])
          assert.equal(result.drift,0)
          assert.equal(result.detail.length,quality>.8?result.woods.length:0)
          if(id==='GB'||id==='JP'){
            assert.equal(result.damp.length,quality>.8?result.woods.length:0)
            assert.equal(result.brush.length,result.damp.length)
            assert(result.ground.some(Boolean))
            if(quality>.8)assert(result.damp.some(Boolean))
          }
          if(matrix&&id==='FR3'){
            if(quality===.8)sparsePanels.set(wet,result.instances)
            else{
              const added=result.instances-sparsePanels.get(wet)
              assert(added>0&&added<=128&&added%2===0,'Magny-Cours sparse canopy budget')
            }
          }
          samples.push(result)
        }
        const views=key=>samples.flatMap(sample=>sample[key]).filter(Boolean).length
        assert(views('woods')>=(quality>.8?10:4),id+' woodland visibility')
        if(quality>.8)assert(views('detail')>=4,id+' canopy lighting')
        if(farm)assert(views('raised')>=2,id+' field hedges')
      }
      await page.evaluate(()=>window.terrainRenderer.dispose())
      return
    }
    if(meadowDrive){
      for(const id of ['JP','PT','AT','NL'])for(const wet of [false,true])for(const quality of [2,1.35,.8]){
        const result=await page.evaluate(meadowRoute,{id,wet,quality})
        console.log(JSON.stringify(result))
        assert.deepEqual(errors,[])
        assert.equal(result.draws,4)
        if(quality>.8)assert(result.maxVisible>0&&result.maxVisible<result.total)
        else assert.equal(result.total,0)
      }
      await page.evaluate(()=>window.terrainRenderer.dispose())
      return
    }
    if(process.argv.includes('--meadows')){
      for(const id of ['JP','AT','NL','PT'])for(const wet of [false,true])for(const quality of [1.35,2]){
        const result=await page.evaluate(meadowView,{id,wet,quality})
        console.log(JSON.stringify(result))
        assert.deepEqual(errors,[])
        assert.equal(result.distant,0)
        assert(result.views.every(view=>view.pixels>20&&view.drift===0&&view.windPixels>20&&view.calmDrift===0))
      }
      await page.evaluate(()=>window.terrainRenderer.dispose())
      return
    }
    if(process.argv.includes('--creeks')){
      for(const id of ['BE','IT'])for(const wet of [false,true])for(const quality of [1.35,2]){
        const result=await page.evaluate(creekView,{id,wet,quality})
        console.log(JSON.stringify(result))
        assert.deepEqual(errors,[])
        assert(result.bankPixels>100&&result.rockPixels>20)
        assert.equal(result.drift,0)
      }
      await page.evaluate(()=>window.terrainRenderer.dispose())
      return
    }
    if(process.argv.includes('--swell')){
      for(const id of ['SG','AE','MC'])for(const quality of id==='MC'?[2]:[1.35,2])for(const wet of [false,true]){
        const sample=await page.evaluate(harborView,{wet,id,quality})
        console.log(JSON.stringify(sample))
        assert.deepEqual(errors,[])
        assert(sample.visible>sample.pixels*.5&&sample.affected>sample.visible*.02&&sample.motion>sample.visible*.05)
        assert.equal(sample.drift,0)
        if(id!=='MC'){
          assert(sample.wallMotion>40)
          assert.equal(sample.wallDrift,0)
          assert(sample.mirrorMotion>40)
          assert.equal(sample.mirrorDrift,0)
          assert(sample.active>0&&sample.active<sample.total)
          assert(sample.fittingPixels>100)
          assert.equal(sample.distant,0)
          if(id==='SG'){
            for(const probe of sample.drive){
              assert(probe.pixels>0,`unlit landmark from ${probe.station}`)
              assert.equal(probe.drift,0)
            }
            assert.equal(sample.helix.length,2)
            for(const probe of sample.helix){
              assert(probe.motion>40,`${probe.name} motion ${probe.motion}`)
              assert.equal(probe.drift,0)
            }
            assert.equal(sample.flyer.length,wet?15:13)
            for(const probe of sample.flyer){
              assert(probe.pixels>30,`${probe.uniform} pixels ${probe.pixels}`)
              assert.equal(probe.drift,0)
            }
            assert(sample.plazaMotion>40)
            assert.equal(sample.plazaDrift,0)
            assert(sample.bankMotion>40)
            assert.equal(sample.bankDrift,0)
          }
          assert.equal(sample.bases.length,id==='AE'?2:0)
          for(const base of sample.bases){
            assert(base.contact>150)
            assert.equal(base.distant,0)
            if(quality>=2)assert(base.reduced<base.full)
          }
          continue
        }
        assert(sample.washMotion>sample.pixels*.001)
        for(const probe of sample.heave){
          assert(probe.pixels>0,`${probe.name} did not respond to vessel heave`)
          assert(probe.tilt>0,`${probe.name} did not respond to vessel tilt`)
          assert.equal(probe.drift,0)
        }
        assert.equal(sample.washDrift,0)
        assert(sample.glareMotion>4)
        assert.equal(sample.glareDrift,0)
        assert(sample.cabinPixels.every(count=>count>60))
        assert.equal(sample.clubDetail.length,2)
        assert(sample.drive.some(view=>view.pixels>10))
        assert(sample.drive.every(view=>view.drift===0))
        for(const probe of sample.clubDetail){
          assert(probe.pixels>40,`${probe.view} cladding pixels ${probe.pixels}`)
          assert.equal(probe.drift,0)
        }
        assert(sample.foamMotion>30)
        assert.equal(sample.foamDrift,0)
        assert(sample.quayMotion>40)
        assert.equal(sample.quayDrift,0)
        assert(sample.stoneMotion>40)
        assert.equal(sample.stoneDrift,0)
        for(const lamp of sample.lamps){
          assert(lamp.bright>80&&lamp.reflected>10)
          assert.equal(lamp.drift,0)
        }
        assert(sample.mastPixels>80&&sample.mastMotion>40)
        assert.equal(sample.mastDrift,0)
        assert(sample.reflectionMotion>30)
        assert.equal(sample.reflectionDrift,0)
        assert(sample.panels>sample.pixels*.04)
        assert(sample.active>0&&sample.active<742)
        assert(sample.flutter>sample.pixels*.001)
        assert.equal(sample.potDrift,0)
      }
      await page.evaluate(()=>window.terrainRenderer.dispose())
      return
    }
    if(banksOnly){
      for(const wet of [false,true])for(const quality of [2,1.35,.8]){
        const result=await page.evaluate(fittedBanks,{wet,quality})
        console.log(JSON.stringify(result))
        assert.deepEqual(errors,[])
        assert(result.adjusted>0&&result.matched>0&&result.error<.0001)
      }
      return
    }
    if(process.argv.includes('--relief')){
      for(const id of ['MC','US5','US9','US9-lake'])for(const [width,height] of [[960,540],[390,844]]){
        await page.setViewportSize({width,height})
        const result=await page.evaluate(reliefView,id)
        console.log(JSON.stringify(result))
        await page.screenshot({path:`${__dirname}/terrain-relief-${id}-${width}.jpg`,quality:93})
        assert.deepEqual(errors,[])
        assert(result.visible>result.pixels*.85&&result.motion>result.pixels*.1&&result.affected>result.pixels*.01)
      }
      await page.evaluate(()=>window.terrainRenderer.dispose())
      return
    }
    const render=process.argv.includes('--gpu')
    let cachedTextures=0
    for(const id of ['US5','US9','US8'])for(const wet of [false,true])for(const quality of [2,1.35,.8]){
      const sample=await page.evaluate(measure,{id,wet,quality,gpu:render})
      console.log(JSON.stringify(sample))
      assert.deepEqual(errors,[])
      if(render){
        assert.equal(sample.remaining.geometries,0)
        assert.equal(sample.remaining.textures,sample.resident.textures-(sample.basinBytes?2:1))
        cachedTextures=sample.remaining.textures
        assert(sample.drawCalls.every(count=>count>0))
      }
      checkGeometry(sample)
    }
    if(render){
      for(const id of ['US9','US5','US8']){
        const repeat=await page.evaluate(measure,{id,quality:1.35,wet:false,gpu:true})
        assert.deepEqual(repeat.remaining,{geometries:0,textures:cachedTextures})
        assert.deepEqual(errors,[])
      }
      console.log(`Reloaded all three tracks, 0 geometries and ${cachedTextures} shared textures remain`)
    }
    await page.evaluate(()=>window.terrainRenderer?.dispose())
  }finally{await browser.close()}
}

run().catch(error=>{console.error(error);process.exitCode=1})
