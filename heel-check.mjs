import assert from 'node:assert/strict'
import {DoubleSide,FogExp2,Matrix4,Ray,Raycaster,Scene,Triangle,Vector3} from 'three'
import {cars,tracks,route} from './catalog.js'
import {railInset,roadHeight} from './surface.js'

const skip=()=>{},gradient=()=>({addColorStop:skip})
const blank=(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)})
globalThis.document={createElement:()=>{
  const context=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,createImageData:blank,
    getImageData:(east,south,width,height)=>blank(width,height),measureText:()=>({width:21})},
    {get:(target,key)=>target[key]??skip})
  return {getContext:()=>context}
}}
const {foliage}=await import('./foliage.js')
const {innerLoopScreen,innerLoopSite,woodlandClearance}=await import('./woodland.js')
const path=route(tracks.find(track=>track.id==='US5')),wall=path.track.width+5.52
const screen=innerLoopScreen(path),tower=path.get(Math.round(innerLoopSite/path.step)),clearance=woodlandClearance(path)
const offset=26.2+tower.width-path.track.width
const center=new Vector3(tower.x+tower.rx*offset,0,tower.z+tower.rz*offset)
let views=0,maxAngle=0,diameterGap=Infinity,sightGap=-Infinity
for(const station of [1680,1710,1764,1797,1821])for(const lane of [-4,0,4]){
  const sample=path.get(Math.round(station/path.step))
  const eye=new Vector3(sample.x+lane*sample.rx,0,sample.z+lane*sample.rz)
  const normal=new Vector3(-screen.rz,0,screen.rx)
  const direction=eye.clone().sub(new Vector3(screen.x,0,screen.z))
  const angle=direction.angleTo(normal)*180/Math.PI
  if(station===1764&&lane===0)assert.ok(angle<.001)
  maxAngle=Math.max(maxAngle,angle)
  for(const end of [-4.93,4.93]){
    const goal=new Vector3(screen.x+screen.rx*end,0,screen.z+screen.rz*end).addScaledVector(normal,.35)
    const line=new Ray(eye,goal.clone().sub(eye).normalize())
    diameterGap=Math.min(diameterGap,line.distanceToPoint(center)-2.97)
    for(let distance=0;distance<=eye.distanceTo(goal);distance++){
      const target=line.at(distance,new Vector3())
      const across=(target.x-tower.x)*tower.rx+(target.z-tower.z)*tower.rz
      if(across>=10)sightGap=Math.max(sightGap,clearance.meadow(target.x,target.z))
    }
    views++
  }
}
console.log({views,maxAngle,diameterGap,sightGap})
assert.ok(maxAngle<26&&diameterGap>0&&sightGap<0)
const triangles=[]
for(let index=Math.floor(3750/path.step)-1;index<=Math.ceil(4130/path.step)+1;index++)for(const side of [-1,1]){
  const vertices=[]
  for(const sample of [path.get(index),path.get(index+1)])for(const far of [false,true]){
    const shift=side*(sample.width+(far?5.52-railInset(sample,side):1.56))
    vertices.push(new Vector3(sample.x+shift*sample.rx,roadHeight(sample,shift,wall)-(far?.016:.008),sample.z+shift*sample.rz))
  }
  triangles.push(new Triangle(vertices[0],vertices[1],vertices[2]),new Triangle(vertices[1],vertices[3],vertices[2]))
}
const ray=new Ray(new Vector3(),new Vector3(0,-1,0)),hit=new Vector3()
const matrix=new Matrix4(),root=new Vector3()
if(process.argv.includes('--lesmo')){
  const {racetrack}=await import('./world.js'),{Drive}=await import('./drive.js')
  const course=route(tracks.find(track=>track.id==='IT'))
  const settings={quality:process.argv.includes('--low')?.8:2,wet:process.argv.includes('--wet')}
  const scene=racetrack(course,settings),sim=new Drive(course,cars[0],settings)
  const deck=scene.getObjectByName('serraglio-banking'),frames=[],roads=[],size=new Vector3()
  const stats={...settings,boards:0,offset:0,footGap:0,views:0,platforms:0}
  scene.updateMatrixWorld(true)
  scene.traverse(mesh=>{
    if(!mesh.isMesh)return
    if(!mesh.isInstancedMesh&&mesh.geometry.attributes.position.count>1000&&mesh.material.isMeshLambertMaterial)roads.push(mesh)
    if(!mesh.isInstancedMesh)return
    if(mesh.name==='braking-board-frames')frames.push(mesh)
    if(mesh.geometry.type!=='BoxGeometry')return
    for(let serial=0;serial<mesh.count;serial++){
      mesh.getMatrixAt(serial,matrix)
      size.setFromMatrixScale(matrix)
      if(Math.abs(size.x-3.652)<.0001&&Math.abs(size.z-4.786)<.0001)stats.platforms++
    }
  })
  const cast=new Raycaster(),hits=[]
  for(const turn of course.track.landmarks.filter(turn=>[6,7].includes(turn.turn)))for(const distance of [150,100,50]){
    const station=turn.entry-distance,index=Math.floor(station/course.step)
    const target=point=>new Vector3(point.x-(point.width+3.86)*point.rx,0,point.z-(point.width+3.86)*point.rz)
    const expected=target(course.get(index)).lerp(target(course.get(index+1)),station/course.step-index)
    for(const mesh of frames)for(let serial=0;serial<mesh.count;serial++){
      mesh.getMatrixAt(serial,matrix)
      root.setFromMatrixPosition(matrix);root.y=0
      if(root.distanceTo(expected)>1)continue
      stats.boards++
      stats.offset=Math.max(stats.offset,root.distanceTo(expected))
      for(const across of [-.71,-.574,.574,.71])for(const depth of [-.7925,.0705]){
        const foot=new Vector3(across,-.05,depth).applyMatrix4(matrix)
        cast.ray.origin.copy(foot);cast.ray.origin.y+=.31;cast.ray.direction.set(0,-1,0);cast.far=.62
        hits.length=0;cast.intersectObjects(roads,false,hits)
        assert.ok(hits.length)
        stats.footGap=Math.max(stats.footGap,Math.abs(foot.y-hits[0].point.y))
      }
      for(const approach of distance===150?[21,43]:[21,43,71,95])for(const lane of [-3,0,3]){
        const point=course.get(Math.round((station-approach)/course.step))
        const eye=new Vector3(point.x+lane*point.rx,point.y+1.09,point.z+lane*point.rz)
        const center=new Vector3(0,.63,0).applyMatrix4(matrix)
        cast.set(eye,center.clone().sub(eye).normalize());cast.far=eye.distanceTo(center)-.04
        hits.length=0;cast.intersectObjects(frames,false,hits)
        assert.equal(hits.length,0)
        stats.views++
      }
    }
  }
  function visit(station){
    sim.index=sim.totalIndex=Math.round(station/course.step)
    sim.progress=station;sim.reset(true);sim.started=true
    scene.userData.update(sim)
    return deck.count
  }
  stats.near=visit(2950);stats.far=visit(2480)
  stats.opening=Infinity
  for(let station=3017;station<=3037;station+=2)for(const lane of [-5,0,5]){
    const point=course.get(Math.round(station/course.step))
    cast.ray.origin.set(point.x+point.rx*lane,point.y,point.z+point.rz*lane)
    cast.ray.direction.set(0,1,0);cast.far=20
    hits.length=0;cast.intersectObject(deck,false,hits)
    if(hits.length)stats.opening=Math.min(stats.opening,hits[0].distance)
  }
  console.log(stats)
  assert.ok(stats.opening>5.5&&stats.opening<7)
  assert.ok(stats.platforms===1&&stats.boards===6&&stats.offset<.0002&&stats.footGap<.005)
  assert.equal(stats.near>stats.far,settings.quality>.8)
  scene.userData.dispose()
}
if(process.argv.includes('--monza')){
  const {surroundings}=await import('./scenery.js'),{Drive}=await import('./drive.js')
  const course=route(tracks.find(track=>track.id==='IT')),scene=new Scene(),width=course.track.width
  const settings={quality:process.argv.includes('--low')?.8:2,wet:process.argv.includes('--wet')}
  scene.fog=new FogExp2(0x9bb0c2,.00217)
  const offset=(point,east,rise)=>{
    const span=point.width??width,across=Math.abs(east)<=width?east*span/width:east+Math.sign(east)*(span-width)
    return [point.x+across*point.rx,roadHeight(point,across,width+5.52)+rise,point.z+across*point.rz]
  }
  surroundings(scene,course,offset,width+5.52,settings)
  const wires=[],clamps=[],ladders=[[],[]],pads=[],size=new Vector3(),gantry=course.get(Math.round(36/course.step))
  const stats={...settings,gutters:0,lights:0,maxGap:0,near:0,far:0}
  scene.traverse(mesh=>{
    if(!mesh.isInstancedMesh||mesh.geometry.type!=='BoxGeometry')return
    for(let serial=0;serial<mesh.count;serial++){
      mesh.getMatrixAt(serial,matrix)
      size.setFromMatrixScale(matrix)
      if(Math.abs(size.x-.019)<.0001&&Math.abs(size.y-.022)<.0001&&size.z>2){
        wires.push({mesh,serial,first:new Vector3(0,0,.5).applyMatrix4(matrix),last:new Vector3(0,0,-.5).applyMatrix4(matrix)})
      }
      if(Math.abs(size.x-.068)<.0001&&Math.abs(size.y-.112)<.0001&&Math.abs(size.z-.232)<.0001)clamps.push(new Vector3().setFromMatrixPosition(matrix))
      if(Math.abs(size.x-.388)<.0001&&Math.abs(size.y-.128)<.0001&&size.z>10)stats.gutters++
      if(Math.abs(size.x-.196)<.0001&&Math.abs(size.y-.036)<.0001&&Math.abs(size.z-1.58)<.0001)stats.lights++
      root.setFromMatrixPosition(matrix)
      if(root.distanceTo(gantry)>20)continue
      const side=Number((root.x-gantry.x)*gantry.rx+(root.z-gantry.z)*gantry.rz>0)
      if(Math.abs(size.x-.56)<.0001&&Math.abs(size.y-.041)<.0001&&Math.abs(size.z-.08)<.0001)ladders[side].push(root.y)
      if(Math.abs(size.x-.984)<.0001&&Math.abs(size.z-.937)<.0001)pads[side]=root.y+size.y/2
    }
  })
  for(const [side,ladder] of ladders.entries()){
    ladder.sort((first,last)=>first-last)
    assert.equal(ladder.length,24)
    assert.ok(pads[side]-ladder.at(-1)>0&&pads[side]-ladder.at(-1)<.33)
    for(let index=1;index<ladder.length;index++)assert.ok(Math.abs(ladder[index]-ladder[index-1]-.33)<.0001)
  }
  for(const {first,last} of wires){
    for(const end of [first,last]){
      const gap=Math.min(...clamps.map(clamp=>clamp.distanceTo(end)))
      stats.maxGap=Math.max(stats.maxGap,gap)
    }
  }
  const sim=new Drive(course,cars[0],settings)
  function visit(station){
    sim.index=sim.totalIndex=Math.round(station/course.step)
    sim.progress=station;sim.reset(true);sim.started=true
    scene.userData.update(sim)
    return wires.filter(({mesh,serial})=>mesh.visible&&serial<mesh.count).length
  }
  stats.near=visit(0);stats.far=visit(course.track.length*.5)
  console.log({...stats,wires:wires.length,clamps:clamps.length})
  assert.ok(stats.gutters>8&&stats.far===0)
  if(settings.quality>.8)assert.ok(stats.lights===32&&stats.near>200&&stats.maxGap<.026&&clamps.length===wires.length+6)
  else assert.ok(stats.lights===0&&wires.length===0)
  scene.userData.dispose()
}
if(process.argv.includes('--stands')){
  const {racetrack}=await import('./world.js'),{Drive}=await import('./drive.js')
  const laguna=process.argv.includes('--laguna'),wet=process.argv.includes('--wet')
  const low=process.argv.includes('--low')
  const course=laguna?route(tracks.find(track=>track.id==='US9')):path,settings={quality:low?.8:2,wet,reflections:false}
  const scene=racetrack(course,settings),sim=new Drive(course,cars[0],settings)
  const decks=[],benches=[]
  scene.traverse(mesh=>{
    if(mesh.name.startsWith('monterey-deck-'))decks.push(mesh)
    if(mesh.geometry?.name==='folded-bleacher')benches.push(mesh)
  })
  assert.equal(decks.length,laguna?4:0)
  function visit(station){
    sim.index=sim.totalIndex=Math.round(station/course.step)
    sim.progress=station;sim.reset(true);sim.started=true
    scene.userData.update(sim)
  }
  if(low)assert.equal(benches.length,0)
  else{
    assert.ok(benches.length>0)
    const bench=benches[0],geometry=bench.geometry,proxy=geometry.userData.bleacher
    for(const shape of [geometry,proxy])shape.computeBoundingBox()
    assert.ok(geometry.boundingBox.equals(proxy.boundingBox))
    assert.equal(bench.material.roughness,wet?.29:.54)
    const normals=geometry.attributes.normal
    for(let index=0;index<normals.count;index++)assert.ok(Math.abs(root.fromBufferAttribute(normals,index).length()-1)<.001)
    const near=laguna?1112:0,far=laguna?2500:2450
    visit(near)
    const visible=benches.filter(mesh=>mesh.geometry===geometry)
    assert.ok(visible.length>0)
    visit(far)
    assert.ok(visible.every(mesh=>mesh.geometry===proxy))
    visit(near)
    assert.ok(visible.every(mesh=>mesh.geometry===geometry&&mesh.material.isMeshStandardMaterial))
  }
  const parts=[]
  for(const mesh of decks){
    const station=Number(mesh.name.slice('monterey-deck-'.length))
    visit(station)
    const total=mesh.count
    visit(station+235)
    assert.ok(mesh.count>0&&(low?mesh.count===total:mesh.count<total))
    const layers=[[],[],[],[]],size=new Vector3()
    for(let serial=0;serial<mesh.count;serial++){
      mesh.getMatrixAt(serial,matrix)
      size.setFromMatrixScale(matrix)
      const layer=[1.77,1.91,1.62,2.82].findIndex(width=>Math.abs(size.x-width)<.0001)
      if(layer<0)continue
      const center=matrix.elements[13]
      layers[layer].push([center-size.y/2,center+size.y/2])
    }
    assert.deepEqual(layers.map(entries=>entries.length),[2,4,4,2])
    for(let layer=1;layer<layers.length;layer++)for(const [bottom] of layers[layer]){
      const overlap=layers[layer-1][0][1]-bottom
      assert.ok(overlap>=0&&overlap<.011)
    }
    parts.push([total,mesh.count])
    visit(station)
    assert.equal(mesh.count,total)
  }
  if(laguna){
    const approaches=scene.getObjectByName('monterey-approaches')
    const size=new Vector3(),surfaces=[],cast=new Raycaster(),hits=[]
    scene.updateMatrixWorld(true)
    scene.traverse(mesh=>{
      if(mesh.name==='terrain-tile'||mesh.name.startsWith('laguna-bank-')){
        mesh.material.side=DoubleSide
        surfaces.push(mesh)
      }
    })
    const ramps=new Map()
    function elevation(){
      cast.ray.origin.set(root.x,root.y+100,root.z)
      cast.ray.direction.set(0,-1,0)
      hits.length=0
      cast.intersectObjects(surfaces,false,hits)
      assert.ok(hits.length)
      return hits[0].point.y
    }
    let pads=0,steps=0,clearance=Infinity,burial=Infinity
    for(let serial=0;serial<approaches.count;serial++){
      approaches.getMatrixAt(serial,matrix)
      size.setFromMatrixScale(matrix)
      if(Math.abs(size.y-.36)<.001&&size.z>4){
        root.setFromMatrixPosition(matrix)
        const station=size.z>7?1842.2:2609.2,origin=course.get(Math.round(station/course.step))
        const offset=(root.x-origin.x)*origin.rx+(root.z-origin.z)*origin.rz
        const key=Math.sign(offset)*station
        if(!ramps.has(key)||ramps.get(key).distance<Math.abs(offset))ramps.set(key,{matrix:matrix.clone(),distance:Math.abs(offset)})
      }
      const pad=[3.08,3.68].some(width=>Math.abs(size.x-width)<.001)&&Math.abs(size.z-1.58)<.001
      const tread=[2.88,3.48].some(width=>Math.abs(size.x-width)<.001)&&Math.abs(size.y-.27)<.001
      if(!pad&&!tread)continue
      if(pad)pads++
      else steps++
      for(const across of [-.5,.5])for(const along of [-.5,.5]){
        root.set(across,.5,along).applyMatrix4(matrix)
        const gap=root.y-elevation()
        if(pad)burial=Math.min(burial,size.y-gap)
        clearance=Math.min(clearance,gap)
      }
    }
    let rampDepth=Infinity
    for(const [station,ramp] of ramps)for(let sample=-4;sample<=4;sample++){
      root.set(Math.sign(station)*.5,.5,sample/8).applyMatrix4(ramp.matrix)
      rampDepth=Math.min(rampDepth,elevation()-root.y)
    }
    console.log({pads,steps,clearance,burial,rampDepth})
    assert.ok(ramps.size===4&&rampDepth>.05)
    assert.ok(pads===6&&steps===302&&clearance>.039&&burial>.1)
  }
  console.log({track:course.track.id,wet,benches:benches.reduce((count,mesh)=>count+mesh.count,0),parts})
  scene.userData.dispose()
}
if(process.argv.includes('--forest')){
  const {racetrack}=await import('./world.js')
  const quality=process.argv.includes('--high')?2:.8
  const park=process.argv.includes('--park'),wet=process.argv.includes('--wet')
  const routePath=park?route(tracks.find(track=>track.id==='IT')):process.argv.includes('--laguna')?route(tracks.find(track=>track.id==='US9')):path
  const scene=racetrack(routePath,{quality,wet}),surfaces=[],groves=[],horizon=[]
  scene.updateMatrixWorld(true)
  scene.traverse(mesh=>{
    if(mesh.name==='terrain-tile'||/^(laguna|glen|monza)-bank-/.test(mesh.name)){
      mesh.material.side=DoubleSide
      surfaces.push(mesh)
    }
    if(mesh.isInstancedMesh&&mesh.geometry.userData.woodland)groves.push(mesh)
    if(mesh.name==='terrain-woodland')horizon.push(mesh)
  })
  const cast=new Raycaster(),hits=[]
  const stats={track:routePath.track.id,quality,wet,bank:0,land:0,error:0,outliers:0}
  const free=scene.userData.woodlandClearance
  if(park){
    stats.crownGap=Infinity
    stats.backdrop=0
    for(const mesh of horizon)for(let serial=0;serial<mesh.count;serial++){
      mesh.getMatrixAt(serial,matrix)
      root.setFromMatrixPosition(matrix)
      const span=Math.hypot(matrix.elements[0],matrix.elements[2])
      assert.ok(free.meadow(root.x,root.z)>=span*.5)
      stats.backdrop++
    }
    assert.ok(stats.backdrop>100)
  }
  for(const mesh of groves)for(let serial=0;serial<mesh.count;serial++){
    mesh.getMatrixAt(serial,matrix)
    root.setFromMatrixPosition(matrix)
    if(park){
      const radius=mesh.geometry.userData.crownRadius*Math.hypot(matrix.elements[0],matrix.elements[2])
      stats.crownGap=Math.min(stats.crownGap,free(root.x,root.z)-radius)
    }
    ray.origin.set(root.x,root.y+100,root.z)
    cast.set(ray.origin,ray.direction)
    hits.length=0
    cast.intersectObjects(surfaces,false,hits)
    assert.ok(hits.length)
    if(hits[0].object.name==='terrain-tile')stats.land++
    else stats.bank++
    const error=root.y-hits[0].point.y
    if(Math.abs(error)>.0001&&stats.outliers++<3)console.log({root,error,ground:hits[0].object.name})
    stats.error=Math.max(stats.error,Math.abs(error))
  }
  console.log(stats)
  if(park)assert.ok(stats.crownGap>=-.0002&&Number.isFinite(stats.crownGap))
  assert.ok(stats.bank>50&&stats.land>50&&stats.error<.0001)
  scene.userData.dispose()
}
if(process.argv.includes('--bridge')){
  const {surroundings}=await import('./scenery.js')
  const scene=new Scene(),width=path.track.width
  scene.fog=new FogExp2(0x9bb0c2,.00217)
  const offset=(point,east,rise)=>{
    const span=point.width??width,across=Math.abs(east)<=width?east*span/width:east+Math.sign(east)*(span-width)
    return [point.x+across*point.rx,roadHeight(point,across,wall)+rise,point.z+across*point.rz]
  }
  surroundings(scene,path,offset,wall,{quality:2,wet:false})
  const station=path.track.landmarks[0].exit+49,index=Math.round(station/path.step),anchor=path.get(index)
  const size=new Vector3(),edges=[-1,1].map(side=>{
    const line=[]
    for(let serial=index-4;serial<=index+10;serial++){
      const point=path.get(serial)
      const [east,height,south]=offset(point,side*(wall-railInset(point,side)),0)
      line.push({across:(east-anchor.x)*anchor.rx+(south-anchor.z)*anchor.rz,along:(east-anchor.x)*anchor.rz-(south-anchor.z)*anchor.rx,height})
    }
    return line
  })
  const crossing=path.get(Math.round(path.track.glenBridge/path.step))
  const banks=[],stairs=[[],[],[],[]]
  for(const station of [index,Math.round(path.track.glenBridge/path.step)])for(let serial=station-5;serial<=station+12;serial++)for(const side of [-1,1]){
    const vertices=[]
    for(const sample of [path.get(serial),path.get(serial+1)])for(const outer of [false,true]){
      const span=side*(outer?44:wall-railInset(sample,side))
      vertices.push(new Vector3(...offset(sample,span,outer?-3.82:-.069)))
    }
    banks.push(new Triangle(vertices[0],vertices[1],vertices[2]),new Triangle(vertices[1],vertices[3],vertices[2]))
  }
  const record={supports:0,treads:0,beams:0,legs:0,pads:0,wallGap:Infinity,beamHeight:Infinity,burial:Infinity,stepHeight:0,padError:0}
  scene.traverse(item=>{
    if(!item.isInstancedMesh||item.geometry.type!=='BoxGeometry')return
    for(let serial=0;serial<item.instanceMatrix.count;serial++){
      item.getMatrixAt(serial,matrix)
      root.setFromMatrixPosition(matrix)
      const straight=Math.hypot(root.x-crossing.x,root.z-crossing.z)<39
      if(!straight&&Math.hypot(root.x-anchor.x,root.z-anchor.z)>39)continue
      size.setFromMatrixScale(matrix)
      const origin=straight?crossing:anchor,across=(root.x-origin.x)*origin.rx+(root.z-origin.z)*origin.rz
      const flight=stairs[Number(straight)*2+Number(across>0)]
      const matches=(width,depth)=>Math.abs(size.x-width)<.001&&Math.abs(size.z-depth)<.001
      const pad=straight?matches(2.02,1.88):matches(2.42,1.65)
      const leg=straight?matches(.23,.24):matches(.229,.217)
      const tread=straight?matches(1.69,.277):Math.abs(size.x-2.19)<.001&&Math.abs(size.y-.183)<.001
      const landing=straight?matches(3.6,1.8):matches(2.29,4.4)
      if(landing&&!straight)assert.ok(Math.abs(root.y+size.y/2-origin.y-8.01)<.0001)
      if(tread||pad||landing)flight.push(root.y+size.y/2)
      if(leg||pad){
        if(leg)record.legs++
        else record.pads++
        let clearance=Infinity
        for(const end of [-.5,.5])for(const face of [-.5,.5]){
          root.set(end,-.5,face).applyMatrix4(matrix)
          ray.origin.set(root.x,root.y+12,root.z)
          assert.ok(banks.some(triangle=>ray.intersectTriangle(triangle.a,triangle.b,triangle.c,false,hit)))
          record.burial=Math.min(record.burial,hit.y-root.y)
          clearance=Math.min(clearance,root.y+size.y-hit.y)
        }
        if(pad)record.padError=Math.max(record.padError,Math.abs(clearance-.045))
      }
      if(straight)continue
      const support=Math.abs(size.x-1.37)<.001&&Math.abs(size.z-1.39)<.001
      const beam=size.x>30&&Math.abs(size.y-.164)<.001&&Math.abs(size.z-.34)<.001
      if(!support&&!tread&&!beam)continue
      if(beam)record.beams++
      else if(support)record.supports++
      else record.treads++
      for(const end of [-.5,.5])for(const face of [-.5,.5]){
        root.set(end,-.5,face).applyMatrix4(matrix)
        const across=(root.x-anchor.x)*anchor.rx+(root.z-anchor.z)*anchor.rz
        const along=(root.x-anchor.x)*anchor.rz-(root.z-anchor.z)*anchor.rx
        const line=edges[Number(across>0)],next=line.findIndex(node=>node.along>=along)
        assert.ok(next>0)
        const before=line[next-1],after=line[next],ratio=(along-before.along)/(after.along-before.along)
        const barrier=before.across+(after.across-before.across)*ratio
        const height=before.height+(after.height-before.height)*ratio
        if(beam)record.beamHeight=Math.min(record.beamHeight,root.y-height)
        else record.wallGap=Math.min(record.wallGap,Math.abs(across)-Math.abs(barrier))
      }
    }
  })
  for(const flight of stairs){
    flight.sort((first,second)=>first-second)
    const step=(flight.at(-1)-flight[0])/(flight.length-1)
    assert.ok(flight.length>30&&step>.14&&step<=.2)
    for(let serial=1;serial<flight.length;serial++){
      const rise=flight[serial]-flight[serial-1]
      assert.ok(Math.abs(rise-step)<.0001)
      record.stepHeight=Math.max(record.stepHeight,rise)
    }
  }
  console.log(record)
  assert.deepEqual([record.supports,record.beams,record.legs,record.pads],[4,3,12,4])
  assert.ok(record.burial>.2&&record.padError<.0001)
  assert.ok(record.wallGap>3&&record.beamHeight>5.5)
  scene.userData.dispose()
}
for(const quality of [2,.8]){
  const scene=new Scene()
  foliage(scene,path,{quality})
  scene.userData.update(path.get(Math.round(3995/path.step)))
  let samples=0,error=0,roots=0,floating=0,highest=-Infinity
  scene.traverse(item=>{
    if(!item.name.startsWith('vegetation-lawn'))return
    for(let serial=0;serial<item.count;serial++){
      const [east,height,south]=item.instanceMatrix.array.subarray(serial*16+12,serial*16+15)
      ray.origin.set(east,20,south)
      const face=triangles.find(triangle=>ray.intersectTriangle(triangle.a,triangle.b,triangle.c,false,hit))
      assert.ok(face)
      samples++
      error=Math.max(error,Math.abs(height+.003-hit.y))
      item.getMatrixAt(serial,matrix)
      const positions=item.geometry.attributes.position
      for(let index=0;index<positions.count;index++){
        if(positions.getY(index)>0)continue
        root.fromBufferAttribute(positions,index).applyMatrix4(matrix)
        ray.origin.set(root.x,20,root.z)
        if(!ray.intersectTriangle(face.a,face.b,face.c,false,hit)){
          assert.ok(triangles.some(triangle=>ray.intersectTriangle(triangle.a,triangle.b,triangle.c,false,hit)),`No surface at ${root.x}, ${root.z}`)
        }
        roots++
        highest=Math.max(highest,root.y-hit.y)
        if(root.y>hit.y+.0001)floating++
      }
    }
  })
  console.log({quality,samples,error,roots,highest,floating})
  assert.ok(samples>0&&error<.0001&&roots>0&&floating===0)
  scene.userData.dispose()
}
