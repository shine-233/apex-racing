import assert from 'node:assert/strict'
import {Box3,DoubleSide,FogExp2,Matrix4,Ray,Raycaster,Scene,ShaderLib,Triangle,Vector3} from 'three'
import {rainfallWind} from './weather-cover.js'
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
  const lesmoSigns=[],bleachers=[],faces=[],woodland=[],supports=[],banks=[],ladders=[],rungs=[]
  const cantilevers=[],footings=[],meshFences=[],pylons=[]
  const displayParts=new Map(),decks=[],canopies=[],beams=[],standBatches=[],cameras=[],tripods=[],risers=[],rails=[],handles=[]
  const desks=[],cases=[],legsOfDesks=[],headsets=[]
  const banners=[],clamps=[],railsOfStands=[],railPosts=[],aisleSteps=[],seatBacks=[],railSigns=[]
  const shelves=[],sockets=[],stems=[],plates=[],rearPosts=[]
  const handrails=[],handPosts=[],rearRails=[]
  let mastFoot,mastPole,towerBanner
  const aerials=[]
  const spectatorTiers=[]
  const flanks=[],brackets=[],sidePosts=[]
  const huts=[],hutRoofs=[],hutPiers=[],hutRungs=[],hutLadders=[]
  const hutSigns=[],digits=[]
  const masts=[],housings=[],diffusers=[],louvres=[],arms=[]
  const fans=new Set(),pennants=[]
  let cameraVertices,cameraAxle
  const stats={...settings,boards:0,offset:0,footGap:0,views:0,platforms:0,exitDecks:0,shades:0}
  scene.updateMatrixWorld(true)
  scene.traverse(mesh=>{
    if(!mesh.isMesh)return
    if(mesh.name==='terrain-tile'||mesh.name.startsWith('monza-bank-')){
      mesh.material.side=DoubleSide;banks.push(mesh)
    }
    if(!mesh.isInstancedMesh&&mesh.geometry.attributes.position.count>1000&&mesh.material.isMeshLambertMaterial)roads.push(mesh)
    if(!mesh.isInstancedMesh&&mesh.material.isMeshBasicMaterial&&mesh.material.opacity===.73&&mesh.material.map)meshFences.push(mesh)
    if(!mesh.isInstancedMesh)return
    if(mesh.geometry.userData.seats)fans.add(mesh)
    if(mesh.geometry.attributes.rowSpan)spectatorTiers.push({mesh,near:mesh.geometry})
    if(mesh.geometry.parameters?.widthSegments===31&&mesh.geometry.parameters?.heightSegments===7)pennants.push(mesh)
    if(mesh.geometry.userData.terraceBanner)banners.push(mesh)
    if(mesh.geometry.userData.crew)for(let serial=0;serial<mesh.count;serial++){
      mesh.getMatrixAt(serial,matrix);headsets.push(matrix.clone())
    }
    if(mesh.geometry.userData.broadcastCamera||mesh.geometry.type==='CylinderGeometry'){
      if(mesh.geometry.userData.broadcastCamera){
        cameraVertices=mesh.geometry.attributes.position
        cameraAxle=mesh.geometry.userData.axle
        const source={...ShaderLib.lambert,uniforms:{}}
        mesh.material.onBeforeCompile(source)
        assert.equal(source.uniforms.cameraAxle.value,cameraAxle)
        assert.ok(Math.abs(cameraAxle-.183)<.00001)
        assert.ok(source.vertexShader.includes('transformed.y+=cameraAxle')&&source.vertexShader.includes('transformed.y-=cameraAxle'))
      }
      for(let serial=0;serial<mesh.count;serial++){
        mesh.getMatrixAt(serial,matrix);size.setFromMatrixScale(matrix)
        const isLeg=Math.abs(size.x-.064)<.0001&&Math.abs(size.y-Math.hypot(.46,1.14))<.0001
        if(Math.abs(size.x-.163)<.0001&&Math.abs(size.y-.431)<.0001)sockets.push(matrix.clone())
        if(Math.abs(size.x-.095)<.0001&&Math.abs(size.y-5.63)<.0001)stems.push(matrix.clone())
        if(Math.abs(size.x-.095)<.0001&&Math.abs(size.y-7.85)<.0001)mastPole=matrix.clone()
        if(Math.abs(size.x-.147)<.0001&&Math.abs(size.y-Math.hypot(1.3,.264))<.0001)arms.push(matrix.clone())
        if(Math.abs(size.x-.066)<.0001&&size.y>11)handrails.push(matrix.clone())
        const handle=Math.abs(size.x-.026)<.0001&&Math.abs(size.y-Math.hypot(.456,.097,.052))<.0001
        if(!mesh.geometry.userData.broadcastCamera&&!isLeg&&!handle)continue
        const location=matrix.clone()
        displayParts.set(location,()=>mesh.visible&&mesh.count>serial)
        if(isLeg)tripods.push(location)
        else if(handle)handles.push(location)
        else cameras.push(location)
      }
    }
    if(mesh.name.startsWith('monza-terrace-'))standBatches.push(mesh)
    if(mesh.name==='braking-board-frames')frames.push(mesh)
    if(mesh.geometry.userData.woodland)for(let serial=0;serial<mesh.count;serial++){
      mesh.getMatrixAt(serial,matrix)
      root.setFromMatrixPosition(matrix)
      const radius=mesh.geometry.userData.crownRadius*Math.hypot(matrix.elements[0],matrix.elements[2])
      woodland.push({east:root.x,south:root.z,radius})
    }
    if(mesh.geometry.type!=='BoxGeometry'&&mesh.geometry.type!=='PlaneGeometry')return
    for(let serial=0;serial<mesh.count;serial++){
      mesh.getMatrixAt(serial,matrix)
      size.setFromMatrixScale(matrix)
      if(Math.abs(size.x-5.427)<.0001&&Math.abs(size.y-1.388)<.0001)lesmoSigns.push(matrix.clone())
      if(Math.abs(size.x-4.924)<.0001&&Math.abs(size.y-1.367)<.0001)cantilevers.push(matrix.clone())
      if(mesh.name==='monza-cantilevers'&&Math.abs(size.x-.859)<.0001&&Math.abs(size.z-.872)<.0001)footings.push(matrix.clone())
      if(Math.abs(size.x-.431)<.0001&&Math.abs(size.y-.26)<.0001&&Math.abs(size.z-.431)<.0001)mastFoot=matrix.clone()
      if(Math.abs(size.x-.128)<.0001&&Math.abs(size.y-.184)<.0001&&Math.abs(size.z-.126)<.0001)aerials.push(new Vector3().setFromMatrixPosition(matrix))
      if(size.x>11&&Math.abs(size.y-.298)<.0001&&Math.abs(size.z-.054)<.0001)flanks.push(matrix.clone())
      if(Math.abs(size.x-.068)<.0001&&Math.abs(size.z-.063)<.0001)sidePosts.push(matrix.clone().invert())
      const signPanel=Math.abs(size.x-8.529)<.0001&&Math.abs(size.y-2.141)<.0001
      const signPrint=Math.abs(size.x-7.97)<.0001&&Math.abs(size.y-1.94)<.0001
      const signPost=mesh.geometry.userData.terraceSupport&&Math.abs(size.x-.217)<.0001&&Math.abs(size.z-.237)<.0001
      if(signPanel||signPrint||signPost){
        const location=matrix.clone(),parts=signPanel?bleachers:signPrint?faces:pylons
        parts.push(location)
        displayParts.set(location,()=>mesh.visible&&mesh.count>serial)
      }
      const register=parts=>{
        const location=matrix.clone()
        parts.push(location)
        displayParts.set(location,()=>mesh.visible&&mesh.count>serial)
      }
      if(Math.abs(size.x-.102)<.0001&&Math.abs(size.y-.109)<.0001&&Math.abs(size.z-.217)<.0001)register(brackets)
      if(Math.abs(size.x-2.996)<.0001&&Math.abs(size.z-3.324)<.0001)register(huts)
      if(Math.abs(size.x-3.29)<.0001&&Math.abs(size.z-3.659)<.0001)register(hutRoofs)
      if(Math.abs(size.x-.204)<.0001&&Math.abs(size.z-.209)<.0001)register(hutPiers)
      if(Math.abs(size.x-.103)<.0001&&Math.abs(size.z-.619)<.0001)register(hutRungs)
      if(Math.abs(size.x-.779)<.0001&&Math.abs(size.z-.079)<.0001&&Math.abs(size.y-.593)<.0001)register(hutSigns)
      if(Math.abs(size.x-.169)<.0001&&Math.abs(size.z-.171)<.0001)register(masts)
      if(Math.abs(size.x-.71)<.0001&&Math.abs(size.z-1.388)<.0001)register(housings)
      if(Math.abs(size.x-.582)<.0001&&Math.abs(size.z-1.238)<.0001)register(diffusers)
      if(Math.abs(size.x-.579)<.0001&&Math.abs(size.z-.013)<.0001)register(louvres)
      if(Math.abs(size.z-.019)<.0001&&(Math.abs(size.x-.043)<.0001||Math.abs(size.x-.197)<.0001))register(digits)
      if(Math.abs(size.x-.061)<.0001&&Math.abs(size.z-.061)<.0001&&Math.abs(size.y-4.228)<.0001)register(hutLadders)
      if(Math.abs(size.x-3.652)<.0001&&Math.abs(size.z-4.786)<.0001){stats.platforms++;register(decks)}
      if(Math.abs(size.x-3.764)<.0001&&Math.abs(size.z-4.418)<.0001){stats.exitDecks++;register(decks)}
      if(Math.abs(size.x-4.054)<.0001&&Math.abs(size.z-1.598)<.0001){stats.shades++;register(canopies)}
      if(Math.abs(size.x-.114)<.0001&&Math.abs(size.y-2.856)<.0001)register(beams)
      if(Math.abs(size.x-2.232)<.0001&&Math.abs(size.y-.456)<.0001)register(risers)
      if(Math.abs(size.x-.631)<.0001&&Math.abs(size.z-2.827)<.0001)register(desks)
      if(Math.abs(size.x-.673)<.0001&&Math.abs(size.z-.893)<.0001)register(cases)
      if(Math.abs(size.x-.529)<.0001&&Math.abs(size.z-.074)<.0001&&Math.abs(size.y-.992)<.0001)register(legsOfDesks)
      if(Math.abs(size.x-.128)<.0001&&Math.abs(size.y-.091)<.0001&&Math.abs(size.z-.067)<.0001)clamps.push(new Vector3().setFromMatrixPosition(matrix))
      if(Math.abs(size.x-.078)<.0001&&Math.abs(size.y-.085)<.0001&&size.z>6)railsOfStands.push(matrix.clone())
      if(Math.abs(size.x-.093)<.0001&&Math.abs(size.y-1.334)<.0001)railPosts.push(new Vector3().setFromMatrixPosition(matrix))
      if(Math.abs(size.x-.214)<.0001&&Math.abs(size.y-1.11)<.0001&&size.z>6)railSigns.push(new Vector3().setFromMatrixPosition(matrix))
      if(Math.abs(size.x-.869)<.0001&&Math.abs(size.y-.136)<.0001&&size.z>6)shelves.push(matrix.clone())
      if(Math.abs(size.x-.361)<.0001&&Math.abs(size.y-.134)<.0001&&Math.abs(size.z-.424)<.0001)plates.push(matrix.clone())
      if(Math.abs(size.x-.067)<.0001&&Math.abs(size.y-1.497)<.0001)rearPosts.push(matrix.clone())
      if(Math.abs(size.x-.059)<.0001&&Math.abs(size.z-.057)<.0001&&size.y>.85&&size.y<1.6)handPosts.push(new Vector3(0,.5,0).applyMatrix4(matrix))
      if(Math.abs(size.x-.053)<.0001&&Math.abs(size.y-.071)<.0001&&size.z>6)rearRails.push(matrix.clone())
      if(Math.abs(size.x-.398)<.0001&&Math.abs(size.y-.231)<.0001&&Math.abs(size.z-1.43)<.0001)aisleSteps.push(new Vector3().setFromMatrixPosition(matrix))
      if(Math.abs(size.x-.091)<.0001&&Math.abs(size.y-.46)<.0001&&size.z>5)seatBacks.push(matrix.clone())
      if(Math.abs(size.x-.069)<.0001&&Math.abs(size.y-.067)<.0001&&size.z>4)rails.push(matrix.clone())
      if(mesh.geometry.userData.terraceSupport){
        if(Math.abs(size.x-.183)<.0001||Math.abs(size.x-.157)<.0001)register(supports)
        if(Math.abs(size.x-.073)<.0001)ladders.push(matrix.clone())
      }
      if(Math.abs(size.x-.787)<.0001&&Math.abs(size.y-.046)<.0001&&Math.abs(size.z-.089)<.0001)rungs.push(matrix.clone())
    }
  })
  const cast=new Raycaster(),hits=[]
  const curbs=scene.children.filter(mesh=>mesh.isMesh&&!mesh.isInstancedMesh&&mesh.material.isMeshStandardMaterial&&mesh.material.vertexColors&&mesh.material.map&&mesh.material.side===DoubleSide)
  const runoff=scene.children.filter(mesh=>mesh.isMesh&&!mesh.isInstancedMesh&&mesh.material.isMeshStandardMaterial&&mesh.material.vertexColors&&mesh.material.polygonOffset&&mesh.material.roughness===(settings.wet?.51:.93))
  const marksGeometry=scene.getObjectByName('monza-course-markings').geometry.attributes
  stats.grooves=0;stats.grooveError=0;stats.wearBands=0;stats.wearWidth=Infinity;stats.runoffMarks=0
  for(let index=0;index<marksGeometry.position.count;index+=4){
    const tint=marksGeometry.color
    if(tint.getY(index)>tint.getZ(index)&&tint.getX(index)>.23*tint.getY(index)){
      const left=new Vector3().fromBufferAttribute(marksGeometry.position,index)
      const inside=new Vector3().fromBufferAttribute(marksGeometry.position,index+1)
      const span=left.distanceTo(inside)
      if(span<.1){
        stats.wearBands++
        stats.wearWidth=Math.min(stats.wearWidth,span)
        assert.ok(span>.025&&span<.068)
        for(let corner=0;corner<4;corner++){
          root.fromBufferAttribute(marksGeometry.position,index+corner)
          cast.ray.origin.copy(root);cast.ray.origin.y+=.05;cast.ray.direction.set(0,-1,0);cast.far=.09
          hits.length=0;cast.intersectObjects(runoff,false,hits)
          if(!hits.length)continue
          const gap=hits[0].distance-.05
          stats.runoffMin=Math.min(stats.runoffMin??Infinity,gap)
          stats.runoffMax=Math.max(stats.runoffMax??-Infinity,gap)
          stats.runoffMarks++
        }
      }
    }
    if(tint.getX(index)<=tint.getY(index)||tint.getY(index)<=tint.getZ(index))continue
    if(stats.grooves++%29!==0)continue
    for(const corner of [0,1,2,3]){
      const across=corner%2===0?1:0
      root.fromBufferAttribute(marksGeometry.position,index+corner).lerp(new Vector3().fromBufferAttribute(marksGeometry.position,index+2*Math.floor(corner/2)+across),.05)
      cast.ray.origin.copy(root);cast.ray.origin.y+=.05;cast.ray.direction.set(0,-1,0);cast.far=.09
      hits.length=0;cast.intersectObjects(curbs,false,hits)
      assert.ok(hits.length)
      stats.grooveError=Math.max(stats.grooveError,Math.abs(hits[0].distance-.053))
    }
  }
  cast.far=Infinity
  assert.ok((settings.quality>.8?stats.grooves>1000:stats.grooves===0)&&stats.grooveError<.001,`Grooves ${stats.grooves}, error ${stats.grooveError}`)
  if(settings.quality>.8)assert.ok(stats.wearBands>100&&stats.runoffMarks>200&&stats.runoffMin>.00395&&stats.runoffMax<.00405,`Runoff clearance ${stats.runoffMin} to ${stats.runoffMax}`)
  else{assert.equal(stats.wearBands,0);delete stats.wearWidth}
  const bridgeWings=scene.getObjectByName('serraglio-wings'),wings=bridgeWings.geometry
  const concrete=bridgeWings.material,uv=wings.attributes.uv
  let disposed=false
  if(settings.quality>.8){
    assert.equal(uv.count,wings.attributes.position.count)
    assert.ok(concrete.map.isDataTexture&&concrete.map===concrete.bumpMap)
    assert.equal(concrete.roughness,settings.wet?.62:.93)
    concrete.map.addEventListener('dispose',()=>{disposed=true})
  }else assert.ok(!uv&&!concrete.map)
  const sectionCount=settings.quality>.8?24:12,stripLength=sectionCount*8*4+12
  const centerSpan=stripLength*2
  assert.equal(wings.attributes.position.count,centerSpan+32)
  const vertex=index=>new Vector3().fromBufferAttribute(wings.attributes.position,index)
  stats.wingJoin=0;stats.wingSlope=0
  for(let edge=0;edge<32;edge+=4)for(const offset of [0,1]){
    const first=vertex(centerSpan+edge+offset),last=vertex(centerSpan+edge+3-offset)
    stats.wingJoin=Math.max(stats.wingJoin,first.distanceTo(vertex(edge+offset)),last.distanceTo(vertex(stripLength+edge+offset)))
    assert.ok(Math.abs(first.y-last.y)<.0001)
  }
  stats.beamSeats=0
  for(let serial=0;serial<deck.count;serial++){
    deck.getMatrixAt(serial,matrix);size.setFromMatrixScale(matrix)
    if(size.x<20||Math.abs(size.z-.67)>.0001)continue
    for(const width of [-.4,0,.4])for(const depth of [-.5,.5]){
      cast.ray.origin.set(width,-.5,depth).applyMatrix4(matrix)
      cast.ray.direction.set(0,1,0);hits.length=0;cast.intersectObject(bridgeWings,false,hits)
      assert.ok(hits.length&&size.y-hits[0].distance>.02&&size.y-hits[0].distance<.07)
      stats.beamSeats++
    }
  }
  assert.equal(stats.beamSeats,54)
  for(const start of [0,stripLength])for(let row=0;row<sectionCount;row++){
    const first=start+row*32
    for(let panel=0;panel<8;panel++){
      const edge=first+panel*4,next=first+(panel+1)%8*4
      stats.wingJoin=Math.max(stats.wingJoin,vertex(edge+1).distanceTo(vertex(next)))
      if(row)stats.wingJoin=Math.max(stats.wingJoin,vertex(edge).distanceTo(vertex(edge-29)))
      if(uv){
        assert.equal(uv.getX(edge),row*1.5/sectionCount)
        assert.equal(uv.getX(edge+3),(row+1)*1.5/sectionCount)
        if(row)assert.equal(uv.getY(edge),uv.getY(edge-29))
      }
      if(panel===3){
        assert.ok(wings.attributes.normal.getY(edge)>.93)
        const slope=vertex(edge+2).sub(vertex(edge+3))
        assert.ok(Math.abs(slope.length()-13.98)<.001)
        stats.wingSlope=Math.max(stats.wingSlope,Math.asin(slope.y/slope.length()))
      }
      if(panel===7)assert.ok(wings.attributes.normal.getY(edge)<-.93)
    }
  }
  assert.ok(stats.wingJoin<.0001&&Math.abs(stats.wingSlope-.257)<.0001)
  const bridgeCenter=course.get(Math.round(3027/course.step))
  const lettering=scene.getObjectByName('monza-signs'),paint=lettering.material
  const {position:marks,normal:directions,uv:printing}=lettering.geometry.attributes
  stats.signs=marks.count/4
  assert.equal(stats.signs,9)
  let releasedPaint=0
  paint.map.addEventListener('dispose',()=>releasedPaint++)
  assert.equal(paint.map.image.height,stats.signs*96)
  if(settings.quality>.8){
    assert.ok(paint.isMeshStandardMaterial&&lettering.receiveShadow)
    assert.equal(paint.emissiveMap,paint.map)
    assert.equal(paint.roughness,settings.wet?.38:.61)
  }else assert.ok(paint.isMeshBasicMaterial)
  for(let index=0;index<marks.count;index++){
    const row=(1-printing.getY(index))*paint.map.image.height-96*Math.floor(index/4)
    assert.ok(row>3.99&&row<92.01)
    if(!directions)continue
    root.fromBufferAttribute(directions,index)
    assert.ok(Math.abs(root.length()-1)<.001&&Math.abs(root.y)<.001)
  }
  stats.shadeChecks=0;stats.walkwayWidths=[]
  function checkShade(mesh,cover,start,strength,subdivisions){
    const {position:shadowVertices,color:shadowTones}=mesh.geometry.attributes
    assert.ok(!mesh.material.depthWrite&&mesh.material.transparent)
    let width=0
    for(let index=0;index<shadowVertices.count;index++){
      root.fromBufferAttribute(shadowVertices,index)
      const opacity=shadowTones.getW(index),column=index%13
      const row=Math.floor(start/course.step)+Math.floor(index/13)/subdivisions
      const getHeight=serial=>{
        const point=course.get(serial),wall=(point.width??course.track.width)+5.52
        return roadHeight(point,wall*(column/6-1),wall)
      }
      const height=getHeight(Math.floor(row))*(1-row%1)+getHeight(Math.ceil(row))*(row%1)
      assert.ok(Math.abs(root.y-height-.017)<.001)
      if(index<13||index>=shadowVertices.count-13)assert.equal(opacity,0)
      cast.ray.origin.copy(root);cast.ray.direction.set(0,1,0);hits.length=0
      cast.intersectObject(cover,false,hits)
      const ratio=opacity/(strength*((settings.quality>.8?.176:.286)+(settings.wet?.046:0)))
      if(column===6&&ratio>.5)width+=course.step/subdivisions
      if(hits.length)assert.ok(ratio>.48)
      else if(Math.abs(column-6)<=3)assert.ok(ratio<.52)
      stats.shadeChecks++
    }
    return width
  }
  stats.shadeWidth=checkShade(scene.getObjectByName('serraglio-shade'),bridgeWings,3009,1,1)
  assert.ok(stats.shadeWidth>13&&stats.shadeWidth<16.5)
  const nearby=woodland.filter(tree=>Math.hypot(tree.east-bridgeCenter.x,tree.south-bridgeCenter.z)<92)
  stats.wingMargin=Infinity
  for(const start of [0,stripLength])for(let row=0;row<sectionCount;row++){
    const face=start+row*32+28
    const corners=[0,1,2,3].map(index=>vertex(face+index))
    for(const tree of nearby){
      let interior=true
      for(let side=0;side<4;side++){
        const from=corners[side],to=corners[(side+1)%4]
        const east=tree.east-from.x,south=tree.south-from.z,across=to.x-from.x,along=to.z-from.z
        if((east*along-south*across)*(start?-1:1)>0)interior=false
        const fraction=Math.min(1,Math.max(0,(east*across+south*along)/(across**2+along**2)))
        stats.wingMargin=Math.min(stats.wingMargin,Math.hypot(east-fraction*across,south-fraction*along)-tree.radius)
      }
      assert.ok(!interior)
    }
  }
  assert.ok(stats.wingMargin>0&&Number.isFinite(stats.wingMargin),`Crown gap ${stats.wingMargin}`)
  stats.bankBases=0;stats.bankExposure=Infinity;stats.bankDepth=Infinity
  for(let serial=0;serial<deck.count;serial++){
    deck.getMatrixAt(serial,matrix);size.setFromMatrixScale(matrix)
    if(Math.abs(size.x-1.472)>.0001||Math.abs(size.z-1.519)>.0001)continue
    stats.bankBases++
    const pier=new Matrix4()
    deck.getMatrixAt(serial-1,pier)
    const foot=new Vector3(.5,0,0).applyMatrix4(pier),top=new Vector3(0,.5,0).applyMatrix4(matrix)
    assert.ok(foot.distanceTo(top)<.06)
    for(const east of [-.5,0,.5])for(const south of [-.5,0,.5]){
      root.set(east,.5,south).applyMatrix4(matrix)
      cast.ray.origin.copy(root);cast.ray.origin.y+=8;cast.ray.direction.set(0,-1,0)
      hits.length=0;cast.intersectObjects(banks,false,hits)
      assert.ok(hits.length)
      stats.bankExposure=Math.min(stats.bankExposure,root.y-hits[0].point.y)
      stats.bankDepth=Math.min(stats.bankDepth,hits[0].point.y-root.y+size.y)
    }
  }
  stats.clearance=Infinity;stats.landings=0;stats.treads=0;stats.exposure=Infinity;stats.anchorage=Infinity
  stats.antiSlip=0;stats.bridgeLights=0;stats.downpipes=0
  for(const station of [1611,4389]){
    const bridge=scene.getObjectByName(`monza-bridge-${station}`),flights=scene.getObjectByName(`monza-stairs-${station}`)
    assert.ok(bridge&&flights)
    const width=checkShade(scene.getObjectByName(`monza-shade-${station}`),bridge,station-6,.61,3)
    assert.ok(width>2.9&&width<4.1)
    stats.walkwayWidths.push(width)
    for(let serial=0;serial<bridge.count;serial++){
      bridge.getMatrixAt(serial,matrix);size.setFromMatrixScale(matrix)
      if(Math.abs(size.y-.031)<.0001&&Math.abs(size.z-1.417)<.0001)stats.bridgeLights++
      if(Math.abs(size.x-.124)<.0001&&Math.abs(size.y-6.062)<.0001)stats.downpipes++
    }
    const point=course.get(Math.round(station/course.step))
    for(const lane of [-5,-2.5,0,2.5,5])for(const along of [-1.195,0,1.195]){
      cast.ray.origin.set(point.x+point.rx*lane+point.rz*along,point.y-point.bank*lane,point.z+point.rz*lane-point.rx*along)
      cast.ray.direction.set(0,1,0);hits.length=0;cast.intersectObject(bridge,false,hits)
      assert.ok(hits.length)
      stats.clearance=Math.min(stats.clearance,hits[0].distance)
    }
    for(let serial=0;serial<flights.count;serial++){
      flights.getMatrixAt(serial,matrix);size.setFromMatrixScale(matrix)
      if(Math.abs(size.y-.272)<.0001)stats.treads++
      if(Math.abs(size.y-.012)<.0001&&Math.abs(size.z-2.234)<.0001){
        stats.antiSlip++
        const tread=new Matrix4()
        flights.getMatrixAt(serial-1,tread)
        const contact=new Vector3(0,-.5,0).applyMatrix4(matrix).applyMatrix4(tread.invert())
        assert.ok(Math.abs(contact.y-.5)<.0001&&Math.abs(Math.abs(contact.x)-.31)<.001)
      }
      if(Math.abs(size.x-1.76)>.0001)continue
      stats.landings++
      for(const edge of [-.5,0,.5])for(const along of [-.5,0,.5]){
        root.set(edge,.5,along).applyMatrix4(matrix)
        cast.ray.origin.copy(root);cast.ray.origin.y+=8;cast.ray.direction.set(0,-1,0)
        hits.length=0;cast.intersectObjects(banks,false,hits)
        assert.ok(hits.length)
        stats.exposure=Math.min(stats.exposure,root.y-hits[0].point.y)
        stats.anchorage=Math.min(stats.anchorage,hits[0].point.y-root.y+size.y)
      }
    }
  }
  stats.approachAngle=0;stats.approachViews=0;stats.faceGap=0;stats.treeMargin=Infinity
  stats.fenceMargin=Infinity;stats.fenceCrossings=0
  assert.equal(cantilevers.length,3)
  assert.equal(footings.length,5)
  stats.panelDepth=Infinity;stats.panelExposure=Infinity;stats.panelSamples=0
  for(const support of footings)for(const across of [-.5,0,.5])for(const depth of [-.5,0,.5]){
    root.set(across,.5,depth).applyMatrix4(support)
    cast.ray.origin.copy(root);cast.ray.origin.y+=8;cast.ray.direction.set(0,-1,0)
    hits.length=0;cast.intersectObjects(banks,false,hits)
    assert.ok(hits.length)
    stats.panelExposure=Math.min(stats.panelExposure,root.y-hits[0].point.y)
    stats.panelDepth=Math.min(stats.panelDepth,hits[0].point.y-root.y+support.elements[5])
    stats.panelSamples++
  }
  assert.equal(pylons.length,12)
  assert.ok(meshFences.length)
  stats.clearMeshRays=0
  const lampBoxes=[...masts,...housings].map(item=>new Box3(new Vector3(-.5,-.5,-.5),new Vector3(.5,.5,.5)).applyMatrix4(item))
  stats.lampViews=0
  assert.equal(lesmoSigns.length,2)
  assert.equal(bleachers.length,6)
  assert.equal(faces.length,6)
  stats.burial=Infinity
  stats.rungs=rungs.length
  stats.rungGap=0
  for(const rail of ladders){
    const center=new Vector3().setFromMatrixPosition(rail)
    const heights=rungs.map(rung=>new Vector3().setFromMatrixPosition(rung)).filter(point=>Math.abs(Math.hypot(point.x-center.x,point.z-center.z)-.384)<.01).map(point=>point.y).sort((first,last)=>last-first)
    assert.ok(heights.length>25)
    for(let serial=1;serial<heights.length;serial++)stats.rungGap=Math.max(stats.rungGap,Math.abs(heights[serial-1]-heights[serial]-.305))
  }
  for(const support of [...supports,...ladders,...pylons])for(const across of [-.5,.5])for(const depth of [-.5,.5]){
    root.set(across,-.5,depth).applyMatrix4(support)
    cast.ray.origin.copy(root);cast.ray.origin.y+=30;cast.ray.direction.set(0,-1,0)
    hits.length=0;cast.intersectObjects(banks,false,hits)
    assert.ok(hits.length)
    stats.burial=Math.min(stats.burial,hits[0].point.y-root.y)
  }
  for(const sign of bleachers){
    const front=new Vector3(0,0,.5).applyMatrix4(sign)
    stats.faceGap=Math.max(stats.faceGap,Math.min(...faces.map(face=>front.distanceTo(new Vector3().setFromMatrixPosition(face)))))
  }
  for(const sign of [...lesmoSigns,...bleachers,...cantilevers]){
    const center=new Vector3().setFromMatrixPosition(sign),normal=new Vector3(0,0,1).transformDirection(sign)
    const corners=course.track.landmarks.filter(mark=>mark.turn===6||mark.turn===7)
    const nearest=corners.find(mark=>center.distanceTo(course.get(Math.round((mark.entry+18)/course.step)))<20)
    if(lesmoSigns.includes(sign))assert.ok(nearest)
    const closest=course.points.reduce((best,point,index)=>point.distanceToSquared(center)<course.get(best).distanceToSquared(center)?index:best,0)
    const station=nearest?.entry??closest*course.step
    for(const approach of [41,65,90])for(const lane of [-3,0,3]){
      const point=course.get(Math.round((station-approach)/course.step))
      const eye=new Vector3(point.x+point.rx*lane,point.y+1.09,point.z+point.rz*lane)
      stats.approachAngle=Math.max(stats.approachAngle,normal.angleTo(eye.clone().sub(center))*180/Math.PI)
      cast.set(eye,center.clone().sub(eye).normalize());cast.far=eye.distanceTo(center)-.14
      hits.length=0;cast.intersectObjects(frames,false,hits)
      assert.equal(hits.length,0)
      for(const edge of [-.5,.5]){
        const goal=new Vector3(edge,-.5,.5).applyMatrix4(sign)
        const across=goal.x-eye.x,along=goal.z-eye.z,length=across*across+along*along
        {
          cast.set(eye,goal.clone().sub(eye).normalize());cast.far=eye.distanceTo(goal)-.016
          for(const lamp of lampBoxes)if(cast.ray.intersectBox(lamp,root))assert.ok(root.distanceTo(eye)>cast.far)
          stats.lampViews++
          hits.length=0;cast.intersectObjects(meshFences,false,hits)
          assert.equal(hits.length,0,`Fence intersection at ${station}, ${approach} m, lane ${lane}, corner ${edge}`)
          stats.clearMeshRays++
          const reference=course.get(closest)
          const travelSide=Math.sign((center.x-reference.x)*reference.rx+(center.z-reference.z)*reference.rz)
          let last
          for(let index=Math.floor((station-approach)/course.step)-1;index<=closest+2;index++){
            const road=course.get(index),reach=travelSide*(road.width+5.11-railInset(road,travelSide))
            const lip=new Vector3(road.x+road.rx*reach,roadHeight(road,reach,course.track.width+5.52)+4.61,road.z+road.rz*reach)
            if(last){
              const east=lip.x-last.x,south=lip.z-last.z,cross=across*south-along*east
              const offset=last.x-eye.x,depth=last.z-eye.z
              const ratio=(offset*south-depth*east)/cross,portion=(offset*along-depth*across)/cross
              if(ratio>=0&&ratio<=1&&portion>=0&&portion<=1){
                stats.fenceMargin=Math.min(stats.fenceMargin,eye.y+(goal.y-eye.y)*ratio-last.y-(lip.y-last.y)*portion)
                stats.fenceCrossings++
              }
            }
            last=lip
          }
        }
        for(const tree of woodland){
          const east=tree.east-eye.x,south=tree.south-eye.z
          if(east*east+south*south>180**2)continue
          const ratio=Math.min(1,Math.max(0,(east*across+south*along)/length))
          stats.treeMargin=Math.min(stats.treeMargin,Math.hypot(east-across*ratio,south-along*ratio)-tree.radius)
        }
      }
      stats.approachViews++
    }
  }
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
  stats.groupSamples=0
  stats.cameraDecks=0;stats.cameraViews=0
  stats.cameraClearance=Infinity
  stats.opticalError=0
  stats.fenceLift=0
  stats.trackingSamples=0;stats.clearOfFence=0;stats.maxPan=0;stats.maxDownTilt=0
  stats.observers=0;stats.desks=desks.length;stats.groundingGap=0
  stats.banners=0;stats.clampOffset=0;stats.billowing=0;stats.bannerBatches=0
  stats.frontRails=railsOfStands.length;stats.aisleSteps=aisleSteps.length;stats.aisleMargin=Infinity
  assert.ok(stats.frontRails>80&&stats.aisleSteps>180)
  const railDepth=settings.quality>.8?6:3
  assert.equal(railPosts.length,stats.frontRails*railDepth)
  assert.equal(railSigns.length+clamps.length/2,stats.frontRails)
  assert.equal(shelves.length,stats.frontRails)
  assert.equal(rearPosts.length,shelves.length*4)
  stats.handPosts=0;stats.handrails=handrails.length
  assert.ok(stats.handrails>30)
  for(const rail of handrails){
    const front=new Vector3(0,-.5,0).applyMatrix4(rail),back=new Vector3(0,.5,0).applyMatrix4(rail)
    for(const [tip,sections] of [[front,railsOfStands],[back,rearRails]]){
      assert.ok(sections.some(section=>{
        root.copy(tip).applyMatrix4(section.clone().invert())
        return Math.abs(root.x)<.02&&Math.abs(root.y)<.02&&Math.abs(root.z)<.5
      }))
    }
    const inverse=rail.clone().invert()
    const count=handPosts.filter(post=>{
      root.copy(post).applyMatrix4(inverse)
      return Math.abs(root.y)<.5&&Math.abs(root.x)<.02&&Math.abs(root.z)<.02
    }).length
    assert.ok(count>=5)
    stats.handPosts+=count
  }
  assert.equal(stats.handPosts,handPosts.length)
  stats.sideBoards=flanks.length;stats.sideClips=brackets.length
  stats.lamps=masts.length;stats.lampBars=louvres.length;stats.lampDepth=Infinity;stats.lampPostGap=Infinity
  assert.ok(stats.lamps>90&&stats.lampViews===198)
  assert.equal(arms.length,masts.length)
  assert.equal(housings.length,masts.length)
  assert.equal(diffusers.length,masts.length)
  assert.equal(louvres.length,settings.quality>.8?7*masts.length:0)
  for(const arm of arms){
    const base=new Vector3(0,-.5,0).applyMatrix4(arm),tip=new Vector3(0,.5,0).applyMatrix4(arm)
    const pole=masts.find(item=>root.set(0,.5,0).applyMatrix4(item).distanceTo(base)<.218)
    const body=housings.find(item=>root.setFromMatrixPosition(item).distanceTo(tip)<.092)
    assert.ok(pole&&body)
    const inverse=body.clone().invert()
    assert.ok(diffusers.some(item=>{
      root.setFromMatrixPosition(item).applyMatrix4(inverse)
      return Math.abs(root.x)<.001&&Math.abs(root.y*.217+.124)<.001&&Math.abs(root.z)<.001
    }))
    const strips=louvres.filter(item=>{
      root.setFromMatrixPosition(item).applyMatrix4(inverse)
      return Math.abs(root.x)<.001&&Math.abs(root.y*.217+.15)<.001&&Math.abs(root.z)<.45
    })
    assert.equal(strips.length,settings.quality>.8?7:0)
    root.set(0,-.5,0).applyMatrix4(pole)
    cast.ray.origin.copy(root);cast.ray.origin.y+=8;cast.ray.direction.set(0,-1,0);cast.far=20
    hits.length=0;cast.intersectObjects(banks,false,hits)
    assert.ok(hits.length)
    stats.lampDepth=Math.min(stats.lampDepth,hits[0].point.y-root.y)
    for(const sign of [...lesmoSigns,...cantilevers]){
      const center=new Vector3().setFromMatrixPosition(sign)
      stats.lampPostGap=Math.min(stats.lampPostGap,Math.hypot(center.x-root.x,center.z-root.z))
    }
  }
  cast.far=Infinity
  assert.ok(stats.lampDepth>.3&&stats.lampPostGap>5.5)
  stats.huts=huts.length;stats.hutRungs=hutRungs.length;stats.hutBurial=Infinity;stats.hutCrew=0
  stats.hutTree=Infinity;stats.hutGround=Infinity;stats.hutLamp=Infinity
  if(hutLadders.length){stats.hutFootMin=Infinity;stats.hutFootMax=-Infinity}
  assert.equal(hutRoofs.length,huts.length)
  assert.equal(hutSigns.length,settings.quality>.8?huts.length:0)
  const hutNumbers=[],mountedNumbers=[]
  for(const panel of hutSigns){
    const local=panel.clone().invert(),segments=[0,0]
    for(const mark of digits){
      root.setFromMatrixPosition(mark).applyMatrix4(local)
      if(Math.abs(root.x)>.5||Math.abs(root.y)>.5||Math.abs(root.z)>.7)continue
      assert.ok(Math.abs(root.z*.079-.048)<.001)
      mountedNumbers.push([displayParts.get(panel),displayParts.get(mark)])
      const digit=root.x<0?0:1,across=root.x*.779-(digit-.5)*.286,up=root.y*.593+.023
      const bit=Math.abs(across)<.001?3*Math.round(1-up/.184):(up>0?0:3)+(across<0?1:2)
      segments[digit]+=1<<bit
    }
    const labels=segments.map(value=>[119,36,93,109,46,107,123,37,127,111].indexOf(value))
    assert.ok(labels.every(value=>value>=0))
    hutNumbers.push(labels[0]*10+labels[1])
  }
  hutNumbers.sort((first,second)=>first-second)
  hutNumbers.forEach((number,index)=>assert.equal(number,index+1))
  stats.hutSigns=hutNumbers.length
  assert.equal(hutPiers.length,huts.length*4)
  assert.equal(hutRungs.length,settings.quality>.8?10*huts.length:0)
  assert.equal(hutLadders.length,settings.quality>.8?2*huts.length:0)
  for(const platform of huts){
    const inverse=platform.clone().invert()
    const inside=other=>{
      root.setFromMatrixPosition(other).applyMatrix4(inverse)
      return Math.abs(root.x)<.5&&Math.abs(root.z)<.5
    }
    const roof=hutRoofs.find(inside),piers=hutPiers.filter(inside)
    assert.equal(piers.length,4)
    assert.ok(roof)
    for(const pole of masts){
      root.setFromMatrixPosition(pole).applyMatrix4(inverse)
      const east=Math.max(0,Math.abs(root.x)*2.996-1.645),south=Math.max(0,Math.abs(root.z)*3.324-1.83)
      stats.hutLamp=Math.min(stats.hutLamp,Math.hypot(east,south)-.112)
    }
    for(const tree of woodland){
      root.set(tree.east,0,tree.south).applyMatrix4(inverse)
      const east=Math.max(0,Math.abs(root.x)*2.996-1.645),south=Math.max(0,Math.abs(root.z)*3.324-1.83)
      stats.hutTree=Math.min(stats.hutTree,Math.hypot(east,south)-tree.radius)
    }
    for(const across of [-.5,0,.5])for(const along of [-.5,0,.5]){
      root.set(across,-.5,along).applyMatrix4(platform)
      cast.ray.origin.copy(root);cast.ray.origin.y+=8;cast.ray.direction.set(0,-1,0);cast.far=20
      hits.length=0;cast.intersectObjects(banks,false,hits)
      assert.ok(hits.length)
      stats.hutGround=Math.min(stats.hutGround,root.y-hits[0].point.y)
    }
    for(const head of headsets.filter(inside)){
      const lift=root.setFromMatrixPosition(head).applyMatrix4(inverse).y*.228
      assert.ok(lift>1.69&&lift<1.72)
      stats.hutCrew++
    }
    for(const pier of piers){
      root.set(0,.5,0).applyMatrix4(pier).applyMatrix4(roof.clone().invert())
      assert.ok(Math.abs(root.y+.5)<.001)
      root.set(0,-.5,0).applyMatrix4(pier)
      cast.ray.origin.copy(root);cast.ray.origin.y+=9;cast.ray.direction.set(0,-1,0);cast.far=20
      hits.length=0;cast.intersectObjects(banks,false,hits)
      assert.ok(hits.length)
      stats.hutBurial=Math.min(stats.hutBurial,hits[0].point.y-root.y)
    }
  }
  cast.far=Infinity
  assert.equal(stats.hutCrew,settings.quality>.8?2*huts.length:0)
  assert.ok(stats.hutBurial>.29&&Number.isFinite(stats.hutBurial))
  assert.ok(stats.hutLamp>.5)
  assert.ok(stats.hutTree>.32&&stats.hutGround>1.3,`Tree gap ${stats.hutTree}, platform gap ${stats.hutGround}`)
  const mountedRungs=[]
  for(const rung of hutRungs)for(const end of [-.5,.5]){
    const tip=new Vector3(0,0,end).applyMatrix4(rung)
    const upright=hutLadders.find(rail=>{
      root.copy(tip).applyMatrix4(rail.clone().invert())
      return Math.abs(root.x)<.01&&Math.abs(root.z)<.05&&Math.abs(root.y)<.5
    })
    assert.ok(upright)
    mountedRungs.push([displayParts.get(rung),displayParts.get(upright)])
  }
  for(const rail of hutLadders){
    root.set(0,-.5,0).applyMatrix4(rail)
    cast.ray.origin.copy(root);cast.ray.origin.y+=8;cast.ray.direction.set(0,-1,0);cast.far=20
    hits.length=0;cast.intersectObjects(banks,false,hits)
    assert.ok(hits.length)
    const gap=root.y-hits[0].point.y
    stats.hutFootMin=Math.min(stats.hutFootMin,gap)
    stats.hutFootMax=Math.max(stats.hutFootMax,gap)
  }
  if(hutLadders.length)assert.ok(stats.hutFootMin>-.36&&stats.hutFootMax<-.12)
  cast.far=Infinity
  assert.ok(flanks.length>=16)
  let matched=0
  for(const board of flanks){
    const local=board.clone().invert()
    const clips=brackets.filter(clamp=>{
      root.setFromMatrixPosition(clamp).applyMatrix4(local)
      return Math.abs(root.x)<.5&&Math.abs(root.y)<.002&&Math.abs(Math.abs(root.z)*.054-.053)<.001
    })
    matched+=clips.length
    if(settings.quality>.8)assert.ok(clips.length>=6)
    else assert.equal(clips.length,0)
    for(const clip of clips)assert.ok(sidePosts.some(post=>{
      root.setFromMatrixPosition(clip).applyMatrix4(post)
      return Math.abs(root.x)<.005&&Math.abs(root.y)<.5&&Math.abs(root.z)<.005
    }))
  }
  assert.equal(matched,brackets.length)
  stats.flagBases=plates.length
  stats.flagBearing=0;stats.flagPins=0;stats.handFlags=0
  const prevailing=new Vector3(rainfallWind.east,0,rainfallWind.south).normalize()
  const mastBottom=new Vector3(0,-.5,0).applyMatrix4(mastPole),mastTop=new Vector3(0,.5,0).applyMatrix4(mastPole)
  assert.ok(mastBottom.distanceTo(root.set(0,.5,0).applyMatrix4(mastFoot))<.001)
  for(const mesh of pennants)for(let index=0;index<mesh.count;index++){
    mesh.getMatrixAt(index,matrix)
    const anchor=new Vector3().setFromMatrixPosition(matrix)
    if(mastTop.distanceTo(anchor)<1.2){
      assert.ok(prevailing.angleTo(root.set(1,0,0).transformDirection(matrix))<.042)
      towerBanner={mesh,matrix:matrix.clone()}
    }
    for(const stem of stems){
      const top=new Vector3(0,.5,0).applyMatrix4(stem)
      if(top.distanceTo(anchor)>1.2)continue
      assert.ok(Math.hypot(top.x-anchor.x,top.z-anchor.z)<.001&&Math.abs(top.y-anchor.y-1.1)<.001)
      stats.flagBearing=Math.max(stats.flagBearing,prevailing.angleTo(root.set(1,0,0).transformDirection(matrix)))
      stats.flagPins++
    }
  }
  assert.equal(stats.flagPins,plates.length)
  assert.ok(stats.flagBearing<.042)
  const towerCloth=towerBanner.mesh.geometry.attributes.position
  const firstTip=new Vector3().fromBufferAttribute(towerCloth,31)
  stats.mastMotion=0;stats.mastGround=Infinity;stats.antennaGap=Infinity
  assert.equal(aerials.length,2)
  function inspectTowerFlag(frame){
    sim.x=mastTop.x;sim.z=mastTop.z;sim.clock=frame/8;scene.userData.update(sim)
    assert.ok(towerBanner.mesh.visible)
    for(let vertex=0;vertex<towerCloth.count;vertex++){
      root.fromBufferAttribute(towerCloth,vertex)
      if(vertex===31)stats.mastMotion=Math.max(stats.mastMotion,root.distanceTo(firstTip))
      root.applyMatrix4(towerBanner.matrix)
      if(vertex%32===0)assert.ok(Math.hypot(root.x-mastTop.x,root.z-mastTop.z)<.001)
      stats.mastGround=Math.min(stats.mastGround,root.y-mastBottom.y)
      for(const tip of aerials){
        const gap=Math.hypot(root.x-tip.x,Math.max(0,root.y-tip.y),root.z-tip.z)
        stats.antennaGap=Math.min(stats.antennaGap,gap-.14)
      }
    }
  }
  for(const mesh of fans){
    const {position,gesture}=mesh.geometry.attributes
    const source={...ShaderLib.lambert,uniforms:{}}
    mesh.material.onBeforeCompile(source)
    assert.ok(source.vertexShader.includes('flagDirection*cloth'))
    assert.ok(Math.abs(source.uniforms.raceWind.value.x-prevailing.x)<.0001)
    assert.ok(Math.abs(source.uniforms.raceWind.value.y-prevailing.z)<.0001)
    for(let index=0;index<gesture.count;index++){
      if(gesture.getW(index)!==-2||gesture.getZ(index)!==0)continue
      const anchor=new Vector3().fromBufferAttribute(position,index)
      const lower=new Vector3().fromBufferAttribute(position,index+1)
      const poleEnd=new Vector3(),base=new Vector3()
      for(let row=0;row<5;row++){
        const pole=index-10+2*row
        base.addScaledVector(root.fromBufferAttribute(position,pole),.2)
        poleEnd.addScaledVector(root.fromBufferAttribute(position,pole+1),.2)
        assert.equal(gesture.getX(pole),gesture.getX(index))
        assert.equal(gesture.getY(pole),1)
      }
      assert.ok(poleEnd.distanceTo(anchor)<.0001)
      assert.ok(poleEnd.lerp(base,.196/.41).distanceTo(lower)<.0001)
      stats.handFlags+=mesh.count
    }
  }
  assert.ok(stats.handFlags>0||settings.wet)
  stats.middleFans=0;stats.nearFaces=0;stats.middleFaces=0;stats.distantFaces=0
  stats.distantProfile=Infinity
  const crowdModels=new Set(),releasedModels=new Set(),releasedFar=new Set()
  for(const mesh of fans){
    const near=mesh.geometry,middle=near.userData.middle,far=near.userData.silhouette
    assert.ok(middle&&middle.index.count<near.index.count*.5)
    assert.ok(far&&far.index.count<middle.index.count*.13)
    if(!crowdModels.has(near)){
      crowdModels.add(near)
      middle.addEventListener('dispose',()=>releasedModels.add(near))
      far.addEventListener('dispose',()=>releasedFar.add(near))
      for(const index of middle.index.array)assert.ok(index<near.attributes.position.count)
      for(const index of far.index.array)assert.ok(index<far.attributes.position.count)
      assert.equal(far.attributes.position.count,far.attributes.color.count)
      const distant=far.attributes.position
      for(let vertex=0;vertex<distant.count;vertex+=3){
        const left=distant.getX(vertex),center=distant.getX(vertex+1),right=distant.getX(vertex+2)
        const depth=distant.getZ(vertex+1)-distant.getZ(vertex)
        assert.ok(Math.abs(center-(left+right)*.5)<.0001&&depth>0)
        for(const angle of [0,Math.PI*.4,Math.PI*.5]){
          const half=(right-left)*.5*Math.cos(angle),front=depth*Math.sin(angle)
          stats.distantProfile=Math.min(stats.distantProfile,(Math.max(front,half)+half)/(right-left))
        }
      }
      for(const key of ['gesture','position','normal','color'])assert.equal(middle.attributes[key],near.attributes[key])
    }
    stats.middleFans+=mesh.count
    stats.nearFaces+=mesh.count*near.index.count/3
    stats.middleFaces+=mesh.count*middle.index.count/3
    stats.distantFaces+=mesh.count*far.index.count/3
  }
  assert.ok(stats.distantProfile>.14)
  const visitors=Array.from(fans).slice(0,8).map(mesh=>({mesh,near:mesh.geometry,material:mesh.material}))
  for(const {mesh,near,material} of visitors){
    const {center,radius}=mesh.boundingSphere
    const approach=gap=>{
      sim.x=center.x+gap+radius;sim.z=center.z
      scene.userData.update(sim)
      return mesh.geometry
    }
    assert.equal(approach(280),near.userData.silhouette)
    assert.ok(mesh.material.vertexColors&&mesh.material!==material)
    assert.equal(approach(109),near.userData.middle)
    assert.equal(mesh.material,material)
    assert.equal(approach(40),near)
    assert.equal(approach(109),near.userData.middle)
    assert.equal(approach(280),near.userData.silhouette)
  }
  assert.ok(visitors.length>3)
  assert.equal(sockets.length,stems.length)
  assert.equal(plates.length,sockets.length)
  assert.ok(plates.length>18)
  for(const plate of plates){
    const middle=new Vector3().setFromMatrixPosition(plate)
    assert.ok(shelves.some(shelf=>{
      root.copy(middle).applyMatrix4(shelf.clone().invert())
      return Math.abs(root.x)*.869<.254&&Math.abs(root.y*.136-.135)<.001&&Math.abs(root.z)<.5-.212/size.setFromMatrixScale(shelf).z
    }))
    assert.ok(sockets.some(socket=>root.setFromMatrixPosition(socket).sub(middle).distanceTo(new Vector3(0,.273,0))<.001))
    assert.ok(stems.some(stem=>root.set(0,-.5,0).applyMatrix4(stem).sub(middle).distanceTo(new Vector3(0,.33,0))<.001))
  }
  for(const rail of railsOfStands){
    const inverse=rail.clone().invert()
    let contacts=0
    for(const post of railPosts){
      root.copy(post).applyMatrix4(inverse)
      if(Math.abs(root.z)<.5&&Math.abs(root.x)*.078<.084&&Math.abs(root.y)*.085<.71)contacts++
    }
    assert.equal(contacts,railDepth)
    const touching=clamps.filter(clamp=>{
      root.copy(clamp).applyMatrix4(inverse)
      return Math.abs(root.z)<.5&&Math.abs(root.x)*.078<.103&&Math.abs(root.y)*.085<.088
    })
    const signs=railSigns.filter(sign=>{
      root.copy(sign).applyMatrix4(inverse)
      return Math.abs(root.z)<.05&&Math.abs(root.x)*.078<.146&&Math.abs(root.y)*.085<.62
    })
    assert.equal(touching.length*.5+signs.length,1)
  }
  const localSeats=seatBacks.map(seat=>({inverse:seat.clone().invert(),length:size.setFromMatrixScale(seat).z}))
  for(const step of aisleSteps){
    let gap=Infinity
    for(const {inverse,length} of localSeats){
      root.copy(step).applyMatrix4(inverse)
      if(Math.abs(root.x)*.091>.245||Math.abs(root.y)*.46>.34)continue
      gap=Math.min(gap,(Math.abs(root.z)-.5)*length-.715)
    }
    assert.ok(gap<.09)
    stats.aisleMargin=Math.min(stats.aisleMargin,gap)
  }
  assert.ok(stats.aisleMargin>.03,`Aisle margin ${stats.aisleMargin}`)
  assert.equal(banners.length>0,settings.quality>.8)
  for(const mesh of banners){
    const {position}=mesh.geometry.attributes
    assert.equal(mesh.geometry,banners[0].geometry)
    for(let serial=0;serial<mesh.count;serial++){
      mesh.getMatrixAt(serial,matrix)
      for(const corner of [0,mesh.geometry.parameters.widthSegments]){
        const edge=new Vector3().fromBufferAttribute(position,corner).applyMatrix4(matrix)
        stats.clampOffset=Math.max(stats.clampOffset,Math.min(...clamps.map(clamp=>clamp.distanceTo(edge))))
      }
      stats.banners++
    }
  }
  if(banners.length){
    const {position,normal}=banners[0].geometry.attributes,initial=position.array.slice()
    stats.angleSpread=0;stats.edgeMotion=0
    const rest=banners.map(mesh=>mesh.instanceMatrix.array.slice())
    const response=[]
    for(const [batch,mesh] of banners.entries())for(let serial=0;serial<mesh.count;serial++){
      const first=new Matrix4().fromArray(rest[batch],16*serial)
      const outward=new Vector3(0,0,1).transformDirection(first)
      response.push({mesh,serial,exposure:outward.dot(prevailing),samples:0,total:0})
    }
    for(let frame=1;frame<=32;frame++){
      const station=frame%2?3500:5350
      const eye=course.get(Math.round(station/course.step))
      sim.x=eye.x;sim.z=eye.z
      sim.clock=frame/8;scene.userData.update(sim)
      for(const record of response){
        if(!record.mesh.visible)continue
        record.mesh.getMatrixAt(record.serial,matrix)
        record.total+=Math.acos(matrix.elements[5]);record.samples++
      }
      for(const [batch,mesh] of banners.entries()){
        if(!mesh.visible)continue
        let low=1,high=0
        for(let serial=0;serial<mesh.count;serial++){
          mesh.getMatrixAt(serial,matrix)
          const first=new Matrix4().fromArray(rest[batch],16*serial)
          const anchor=new Vector3(0,.605,0)
          stats.edgeMotion=Math.max(stats.edgeMotion,anchor.clone().applyMatrix4(first).distanceTo(anchor.applyMatrix4(matrix)))
          const angle=Math.acos(matrix.elements[5])
          low=Math.min(angle,low);high=Math.max(angle,high)
        }
        stats.angleSpread=Math.max(stats.angleSpread,high-low)
      }
      for(let vertex=0;vertex<position.count;vertex++){
        assert.ok(position.getZ(vertex)>=0&&normal.getZ(vertex)>0)
        stats.billowing=Math.max(stats.billowing,Math.abs(position.getZ(vertex)-initial[vertex*3+2]))
        if(vertex<29)assert.equal(position.getY(vertex),initial[vertex*3+1])
      }
    }
    const average=side=>{
      const active=response.filter(record=>record.exposure*side>.4&&record.samples>8)
      assert.ok(active.length)
      return active.reduce((sum,record)=>sum+record.total/record.samples,0)/active.length
    }
    stats.outwardSwing=average(1);stats.inwardSwing=average(-1)
    assert.ok(stats.outwardSwing>stats.inwardSwing*1.25)
    assert.ok(stats.angleSpread>.012&&stats.edgeMotion<.0002)
    assert.ok(stats.billowing>.04&&stats.billowing<(settings.wet?.087:.152))
    assert.ok(stats.banners>24&&stats.clampOffset<.04)
  }
  assert.equal(stats.desks,settings.quality>.8?2:0)
  assert.equal(risers.length,3)
  stats.batches=standBatches.length
  stats.visibleBatches=0
  assert.equal(new Set(standBatches.map(mesh=>mesh.name)).size,5)
  assert.ok(standBatches.length<=26)
  assert.equal(beams.length,8)
  for(const landmark of [...bleachers,...decks]){
    const center=new Vector3().setFromMatrixPosition(landmark)
    const distance=location=>center.distanceTo(new Vector3().setFromMatrixPosition(location))
    const isSign=bleachers.includes(landmark)
    const closest=course.points.reduce((best,point,index)=>point.distanceToSquared(center)<course.get(best).distanceToSquared(center)?index:best,0)
    const rigs=cameras.filter(rig=>distance(rig)<3),legs=tripods.filter(foot=>distance(foot)<3)
    const controls=handles.filter(handle=>distance(handle)<3)
    const equipment=[...desks,...cases,...legsOfDesks].filter(part=>distance(part)<3)
    if(equipment.length){
      const operators=headsets.filter(head=>distance(head)<3),floor=center.y+landmark.elements[5]/2
      assert.equal(equipment.length,4)
      assert.equal(operators.length,2)
      stats.observers+=operators.length
      for(const part of equipment){
        const drop=part.elements[13]-part.elements[5]*.5-floor
        stats.groundingGap=Math.max(stats.groundingGap,Math.abs(drop-(desks.includes(part)?.9915:0)))
      }
      for(const head of operators)stats.groundingGap=Math.max(stats.groundingGap,Math.abs(head.elements[13]-floor-1.591))
    }
    if(rigs.length){
      stats.cameraDecks++
      assert.equal(rigs.length,1)
      assert.equal(legs.length,3)
      assert.equal(controls.length,2)
      const pivot=new Vector3().setFromMatrixPosition(rigs[0])
      const front=new Vector3(1,0,0).transformDirection(rigs[0]),side=new Vector3(0,0,1).transformDirection(rigs[0])
      for(const handle of controls){
        const end=new Vector3(0,.5,0).applyMatrix4(handle).sub(pivot)
        assert.ok(Math.abs(end.dot(front))<.001&&Math.abs(end.y+.308)<.001&&Math.abs(Math.abs(end.dot(side))-.132)<.001)
      }
      for(const offset of [-27,0,27])for(const lane of [-3,0,3]){
        const point=course.get(closest+Math.round(offset/course.step))
        const target=new Vector3(point.x+lane*point.rx,roadHeight(point,lane,course.track.width+5.52)+.68,point.z+lane*point.rz)
        const axle=pivot.clone();axle.y-=cameraAxle
        const delta=target.clone().sub(axle),ahead=delta.dot(front),reach=Math.hypot(delta.x,delta.z)
        assert.ok(ahead>=4&&reach<=56)
        stats.maxPan=Math.max(stats.maxPan,Math.abs(Math.atan2(delta.dot(side),ahead)))
        const angle=Math.atan2(delta.y,reach)-Math.asin(cameraAxle/delta.length())
        stats.maxDownTilt=Math.max(stats.maxDownTilt,-angle)
        const aim=delta.clone().setY(0).normalize().multiplyScalar(Math.cos(angle)).setY(Math.sin(angle))
        const lens=axle.clone().addScaledVector(aim,-cameraAxle*Math.tan(angle))
        lens.y=axle.y+cameraAxle*Math.cos(angle)
        stats.opticalError=Math.max(stats.opticalError,new Ray(lens,aim).distanceToPoint(target))
        delta.copy(target).sub(lens)
        cast.far=delta.length();cast.set(lens,delta.normalize())
        hits.length=0;cast.intersectObjects(meshFences,false,hits)
        if(!hits.length)stats.clearOfFence++
        else{
          assert.ok(lane*point.rx*front.x+lane*point.rz*front.z<0,`Unexpected fence hit at ${closest}, offset ${offset}, lane ${lane}`)
          for(let steps=1;steps<=30;steps++){
            const elevated=lens.clone();elevated.y+=steps*.1
            const aim=target.clone().sub(elevated)
            cast.far=aim.length();cast.set(elevated,aim.normalize())
            hits.length=0;cast.intersectObjects(meshFences,false,hits)
            if(!hits.length){stats.fenceLift=Math.max(stats.fenceLift,steps*.1);break}
          }
        }
        stats.trackingSamples++
      }
      const fence=rails.filter(rail=>distance(rail)<3)
      assert.equal(fence.length,4)
      const top=Math.max(...fence.map(rail=>rail.elements[13]+.5*rail.elements[5]))
      for(let sample=0;sample<=16;sample++){
        const tilt=-.48+.67*sample/16
        for(let index=0;index<cameraVertices.count;index++){
          const height=rigs[0].elements[13]-cameraAxle+cameraVertices.getX(index)*Math.sin(tilt)+(cameraVertices.getY(index)+cameraAxle)*Math.cos(tilt)
          stats.cameraClearance=Math.min(stats.cameraClearance,height-top)
        }
      }
    }
    const partners=isSign?[...faces.filter(face=>distance(face)<.5),...pylons.filter(post=>distance(post)<12)]:[...supports,...canopies,...beams,...risers].filter(part=>distance(part)<10)
    if(isSign)assert.equal(partners.length,3)
    else assert.ok(partners.length===5||partners.length===11)
    for(const lead of [-1160,-920,-685,-570,-430,-72,60,418,557,620,780,970,1090,1260]){
      const station=(closest*course.step+lead+course.track.length)%course.track.length
      visit(station)
      stats.visibleBatches=Math.max(stats.visibleBatches,standBatches.filter(mesh=>mesh.visible&&mesh.count>0).length)
      stats.bannerBatches=Math.max(stats.bannerBatches,banners.filter(mesh=>mesh.visible&&mesh.count>0).length)
      const visible=displayParts.get(landmark)()
      if(Math.abs(lead)<170)assert.ok(equipment.every(part=>displayParts.get(part)()))
      if(rigs.length){
        const live=displayParts.get(rigs[0])()
        if(Math.abs(lead)<170)assert.ok(live)
        if(live){
          assert.ok(visible&&[...legs,...controls].every(part=>displayParts.get(part)()))
          stats.cameraViews++
        }
      }
      if(Math.abs(lead)<500)assert.ok(visible,`Unexpected culling at ${station}, ${lead}`)
      assert.ok(partners.every(part=>displayParts.get(part)()===visible),`Missing component at ${closest}, ${lead}`)
      stats.groupSamples++
    }
  }
  stats.hiddenTreads=0
  assert.equal(stats.cameraDecks,settings.quality>.8?3:0)
  if(settings.quality>.8)assert.ok(stats.cameraClearance>.15&&Number.isFinite(stats.cameraClearance))
  else delete stats.cameraClearance
  assert.ok(stats.visibleBatches<stats.batches)
  for(const station of [1611,4389]){
    const flights=scene.getObjectByName(`monza-stairs-${station}`)
    visit(station-86)
    const closeCount=flights.count
    visit(station-260)
    assert.ok(flights.count>0)
    stats.hiddenTreads+=closeCount-flights.count
    visit(station-120)
    assert.equal(flights.count,closeCount)
  }
  assert.equal(stats.antiSlip,stats.treads)
  assert.equal(stats.hiddenTreads,stats.treads+stats.antiSlip)
  assert.equal(stats.bridgeLights,settings.quality>.8?10:0)
  assert.equal(stats.downpipes,settings.quality>.8?8:0)
  stats.near=visit(2950);stats.far=visit(2480)
  stats.opening=Infinity
  for(let station=3017;station<=3037;station+=2)for(const lane of [-5,0,5]){
    const point=course.get(Math.round(station/course.step))
    cast.ray.origin.set(point.x+point.rx*lane,point.y,point.z+point.rz*lane)
    cast.ray.direction.set(0,1,0);cast.far=20
    hits.length=0;cast.intersectObject(deck,false,hits)
    if(hits.length)stats.opening=Math.min(stats.opening,hits[0].distance)
  }
  for(let frame=0;frame<128;frame++)inspectTowerFlag(frame)
  assert.ok(stats.mastMotion>.25&&stats.mastGround>4.1&&stats.antennaGap>.29,`Tower ${stats.mastMotion}, ${stats.mastGround}, ${stats.antennaGap}`)
  stats.crowdRows=0;stats.crowdPeak=0
  const nearTier=settings.quality>.8?160:10
  const firstRows={...ShaderLib.lambert,uniforms:{}}
  visitors[0].material.onBeforeCompile(firstRows)
  const {raceField,raceEntries}=firstRows.uniforms
  for(const {mesh,near} of spectatorTiers){
    assert.equal(near.index.count/3,nearTier)
    assert.equal(mesh.material.defines?.MONZA_ROWS===1,settings.quality>.8)
    const source={...ShaderLib.lambert,uniforms:{}}
    mesh.material.onBeforeCompile(source)
    assert.ok(source.vertexShader.includes('float chest=')&&source.fragmentShader.includes('diffuseColor.rgb*=rowColor'))
    if(settings.quality>.8){
      assert.equal(source.uniforms.raceField,raceField)
      assert.equal(source.uniforms.raceEntries,raceEntries)
    }else assert.ok(!source.uniforms.raceEntries&&!source.uniforms.raceField)
    stats.crowdRows+=mesh.instanceMatrix.count
  }
  const previousRivals=sim.rivals
  const targets=Array.from({length:7},(_,entry)=>({road:course.get(120+entry*52),distance:(120+entry*52)*course.step,heading:0,speed:51+entry,side:-2+.4*entry,sideSpeed:entry*.11}))
  sim.rivals=[{...targets[0],road:null},...targets]
  scene.userData.update(sim)
  assert.equal(raceEntries.value,5)
  for(const [entry,vector] of raceField.value.entries()){
    const {road,speed,side,sideSpeed}=targets[entry]
    assert.ok(Math.abs((vector.x-road.x)*road.rx+(vector.y-road.z)*road.rz-side)<.0001)
    assert.ok(Math.abs(vector.z*road.rz-vector.w*road.rx-speed)<.0001)
    assert.ok(Math.abs(vector.z*road.rx+vector.w*road.rz-sideSpeed)<.0001)
  }
  sim.rivals=[];scene.userData.update(sim);assert.equal(raceEntries.value,0)
  sim.rivals=previousRivals
  assert.ok(stats.crowdRows>1200)
  const detailedRows=new Set(),distantRows=new Set(),visibleClips=new Set(),hiddenClips=new Set()
  const closeParts=[...brackets,...louvres,...hutLadders,...hutRungs,...hutSigns]
  stats.trimTotal=closeParts.length;stats.trimPeak=0
  for(let station=0;station<course.track.length;station+=72){
    visit(station)
    for(const [rung,rail] of mountedRungs)assert.equal(rung(),rail())
    for(const [panel,mark] of mountedNumbers)assert.equal(panel(),mark())
    let trims=0
    for(const clamp of closeParts){
      if(displayParts.get(clamp)()){visibleClips.add(clamp);trims++}
      else hiddenClips.add(clamp)
    }
    stats.trimPeak=Math.max(trims,stats.trimPeak)
    let faces=0
    for(const {mesh,near} of spectatorTiers){
      if(mesh.geometry===near)detailedRows.add(mesh)
      else{
        assert.equal(mesh.geometry.index.count/3,4)
        distantRows.add(mesh)
      }
      if(mesh.visible)faces+=mesh.count*mesh.geometry.index.count/3
    }
    stats.crowdPeak=Math.max(stats.crowdPeak,faces)
  }
  assert.equal(detailedRows.size,spectatorTiers.length)
  assert.equal(distantRows.size,spectatorTiers.length)
  assert.equal(visibleClips.size,closeParts.length)
  assert.equal(hiddenClips.size,closeParts.length)
  console.log(stats)
  assert.equal(stats.trackingSamples,settings.quality>.8?27:0)
  assert.ok(stats.bannerBatches<=4&&(!banners.length||stats.bannerBatches>0))
  assert.equal(stats.observers,settings.quality>.8?4:0)
  assert.ok(stats.groundingGap<.001)
  assert.ok(stats.clearOfFence>=stats.trackingSamples*2/3)
  assert.ok(stats.maxPan<1.26&&stats.maxDownTilt<.48)
  assert.ok(stats.opticalError<.0001)
  assert.ok(stats.approachAngle<40&&stats.approachViews===99&&stats.faceGap<.03)
  assert.ok(stats.panelSamples===45&&stats.panelDepth>.52&&stats.panelExposure>.17)
  assert.ok(stats.bankBases===24&&stats.bankExposure>.28&&stats.bankDepth>.41)
  assert.ok(stats.fenceCrossings>=153&&stats.fenceMargin>.15)
  assert.equal(stats.clearMeshRays,198)
  assert.ok(stats.exitDecks===4&&stats.shades===6&&supports.length===20&&stats.burial>.24)
  assert.equal(ladders.length,settings.quality>.8?10:0)
  assert.ok(stats.rungGap<.0001)
  assert.ok(stats.landings===4&&stats.exposure>.03&&stats.anchorage>.41&&stats.clearance>5.5)
  assert.ok(settings.quality>.8?stats.treads>=112:stats.treads===0)
  assert.ok(stats.treeMargin>0&&Number.isFinite(stats.treeMargin))
  assert.ok(stats.opening>5.5&&stats.opening<7)
  assert.ok(stats.platforms===1&&stats.boards===6&&stats.offset<.0002&&stats.footGap<.005)
  assert.equal(stats.near>stats.far,settings.quality>.8)
  scene.userData.dispose()
  assert.equal(releasedPaint,1)
  assert.equal(disposed,settings.quality>.8)
  assert.equal(crowdModels.size,releasedModels.size)
  assert.equal(crowdModels.size,releasedFar.size)
}
if(process.argv.includes('--monza')||process.argv.includes('--spa-pits')){
  const {surroundings}=await import('./scenery.js'),{Drive}=await import('./drive.js')
  const spa=process.argv.includes('--spa-pits')
  const course=route(tracks.find(track=>track.id===(spa?'BE':'IT'))),scene=new Scene(),width=course.track.width
  const settings={quality:process.argv.includes('--low')?.8:2,wet:process.argv.includes('--wet')}
  scene.fog=new FogExp2(0x9bb0c2,.00217)
  const offset=(point,east,rise)=>{
    const span=point.width??width,across=Math.abs(east)<=width?east*span/width:east+Math.sign(east)*(span-width)
    return [point.x+across*point.rx,roadHeight(point,across,width+5.52)+rise,point.z+across*point.rz]
  }
  surroundings(scene,course,offset,width+5.52,settings)
  const wires=[],clamps=[],ladders=[[],[]],pads=[],size=new Vector3(),gantry=course.get(Math.round(36/course.step))
  const stats={...settings,gutters:0,lights:0,maxGap:0,near:0,far:0}
  const seams=[[],[],[],[]],start=course.get(0),hillWires=[],hillClamps=[]
  const apronPanels=[],channelEdges=[],channelBars=[]
  const rooftop=[],awning=[],airUnits=[],feet=[],plinths=[],bases=[],poles=[],tripodPads=[]
  const cabins=[],collars=[],cabinRoofs=[]
  const endWalls=[],portals=[],endWindows=[],endVents=[],shades=[],mainWalls=[],ceiling=[]
  const windows=[],shutters=[],handles=[],rubberSeals=[],thresholds=[]
  const pitGroups=[[],[]]
  const lenses=[],visors=[],signals=[]
  if(spa){stats.posts=0;stats.platforms=0;stats.hillGap=0}
  const station=point=>(point.x-start.x)*start.rz-(point.z-start.z)*start.rx
  const sample=layer=>{
    const rear=new Vector3(0,0,.5).applyMatrix4(matrix),front=new Vector3(0,0,-.5).applyMatrix4(matrix)
    seams[layer].push({rear,front,station:station(rear)})
  }
  scene.traverse(mesh=>{
    if(mesh.geometry?.name==='monza-start-lights'){
      signals.push(mesh)
      for(let serial=0;serial<mesh.count;serial++){
        mesh.getMatrixAt(serial,matrix)
        lenses.push(new Vector3().setFromMatrixPosition(matrix))
      }
    }
    if(mesh.geometry?.name==='monza-start-visors')visors.push(mesh)
    if(mesh.isInstancedMesh&&mesh.material.userData.apron&&!spa){
      for(let serial=0;serial<mesh.count;serial++){
        mesh.getMatrixAt(serial,matrix)
        apronPanels.push(matrix.clone())
      }
    }
    if(!spa&&mesh.isInstancedMesh&&mesh.geometry.type==='CylinderGeometry'){
      for(let serial=0;serial<mesh.count;serial++){
        mesh.getMatrixAt(serial,matrix)
        size.setFromMatrixScale(matrix)
        if(Math.abs(size.x-.117)<.0001&&Math.abs(size.y-.062)<.0001)tripodPads.push(new Vector3(0,-.5,0).applyMatrix4(matrix))
        if(Math.abs(size.x-.095)<.0001&&Math.abs(size.y-5.71)<.0001)poles.push(new Vector3(0,-.5,0).applyMatrix4(matrix))
      }
    }
    if(!mesh.isInstancedMesh||mesh.geometry.type!=='BoxGeometry')return
    if(mesh.name==='monza-pit-entry')pitGroups[0].push(mesh)
    if(mesh.name==='monza-pit-exit')pitGroups[1].push(mesh)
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
      if(spa){
        if(Math.abs(size.x-.021)<.0001&&Math.abs(size.y-.022)<.0001&&size.z>2){
          for(const end of [-.5,.5])hillWires.push(new Vector3(0,0,end).applyMatrix4(matrix))
        }
        if(Math.abs(size.x-.076)<.0001&&Math.abs(size.y-.112)<.0001&&Math.abs(size.z-.232)<.0001)hillClamps.push(root.clone())
        if(Math.abs(size.x-.734)<.0001&&Math.abs(size.z-.738)<.0001)stats.posts++
        if(Math.abs(size.x-4.771)<.0001&&Math.abs(size.y-.248)<.0001)stats.platforms++
        if(Math.abs(size.x-.394)<.0001&&Math.abs(size.y-1.171)<.0001){
          const origin=course.get(Math.round(1180/course.step))
          sample(3)
          seams[3].at(-1).station=(root.x-origin.x)*origin.rz-(root.z-origin.z)*origin.rx
        }
        if(Math.abs(size.x-.374)<.0001&&Math.abs(size.y-.275)<.0001&&size.z>10)sample(0)
        if(Math.abs(size.x-.114)<.0001&&Math.abs(size.y-.364)<.0001&&size.z>6){
          const point=course.get(Math.round(station(root)/course.step))
          sample(root.y-point.y>10?2:1)
        }
        if(Math.abs(size.x-.163)<.0001&&Math.abs(size.y-.029)<.0001&&Math.abs(size.z-2.46)<.002)stats.lights++
        continue
      }
      if(Math.abs(size.x-.146)<.0001&&Math.abs(size.y-.25)<.0001&&size.z>12){
        sample(root.y<6?0:root.y<10?1:root.y<12?2:3)
      }
      if(Math.abs(size.x-.021)<.0001&&Math.abs(size.y-.009)<.0001&&size.z>12)channelEdges.push(matrix.clone())
      if(Math.abs(size.x-.275)<.0001&&Math.abs(size.y-.009)<.0001&&Math.abs(size.z-.022)<.0001)channelBars.push(root.clone())
      if(Math.abs(size.x-17.27)<.0001&&Math.abs(size.y-.32)<.0001&&root.y>11)rooftop.push(matrix.clone())
      if(Math.abs(size.x-3.46)<.0001&&Math.abs(size.y-.162)<.0001&&size.z>12)awning.push(matrix.clone())
      if(Math.abs(size.x-2.31)<.0001&&Math.abs(size.y-1.74)<.0001)airUnits.push(matrix.clone())
      if(Math.abs(size.x-2.475)<.0001&&Math.abs(size.y-.044)<.0001)feet.push(matrix.clone())
      if(Math.abs(size.x-.482)<.0001&&Math.abs(size.y-.16)<.0001)bases.push(matrix.clone())
      if(Math.abs(size.x-1.657)<.0001&&Math.abs(size.y-.276)<.0001)plinths.push(matrix.clone())
      if(Math.abs(size.x-6.22)<.0001&&Math.abs(size.y-3.44)<.0001)cabins.push(matrix.clone())
      if(Math.abs(size.x-6.29)<.0001&&Math.abs(size.y-.66)<.0001)collars.push(matrix.clone())
      if(Math.abs(size.x-8.66)<.0001&&Math.abs(size.y-.31)<.0001)cabinRoofs.push(matrix.clone())
      if(Math.abs(size.x-12.926)<.0001&&Math.abs(size.z-.154)<.0001)endWalls.push(matrix.clone())
      if(Math.abs(size.x-3.826)<.0001&&Math.abs(size.y-3.074)<.0001)portals.push(matrix.clone())
      if(Math.abs(size.x-11.676)<.0001&&Math.abs(size.y-2.687)<.0001)endWindows.push(matrix.clone())
      if(Math.abs(size.x-1.517)<.0001&&Math.abs(size.y-1.483)<.0001)endVents.push(matrix.clone())
      if(Math.abs(size.x-5.134)<.0001&&Math.abs(size.y-.236)<.0001)shades.push(matrix.clone())
      if(Math.abs(size.x-12.9)<.0001&&size.y>8&&size.z>12)mainWalls.push(matrix.clone())
      if(Math.abs(size.x-4.1)<.0001&&Math.abs(size.y-.583)<.0001)ceiling.push(matrix.clone())
      if(Math.abs(size.x-.109)<.0001&&Math.abs(size.y-3.184)<.0001)shutters.push(matrix.clone())
      if(Math.abs(size.x-.039)<.0001&&Math.abs(size.y-.314)<.0001&&Math.abs(size.z-.494)<.0001)windows.push(matrix.clone())
      if(Math.abs(size.x-.048)<.0001&&Math.abs(size.y-.057)<.0001&&Math.abs(size.z-.433)<.0001)handles.push(matrix.clone())
      if(Math.abs(size.x-.134)<.0001&&Math.abs(size.y-.068)<.0001&&size.z>3.9)rubberSeals.push(matrix.clone())
      if(Math.abs(size.x-.26)<.0001&&Math.abs(size.y-.035)<.0001&&size.z>3.9)thresholds.push(matrix.clone())
      if(root.distanceTo(gantry)>20)continue
      const side=Number((root.x-gantry.x)*gantry.rx+(root.z-gantry.z)*gantry.rz>0)
      if(Math.abs(size.x-.56)<.0001&&Math.abs(size.y-.041)<.0001&&Math.abs(size.z-.08)<.0001)ladders[side].push(root.y)
      if(Math.abs(size.x-.984)<.0001&&Math.abs(size.z-.937)<.0001)pads[side]=root.y+size.y/2
    }
  })
  if(spa){
    stats.hillWires=hillWires.length/2
    stats.hillClamps=hillClamps.length
    for(const end of hillWires)stats.hillGap=Math.max(stats.hillGap,Math.min(...hillClamps.map(clamp=>clamp.distanceTo(end))))
    stats.seams=seams.map(layer=>layer.length)
    stats.gutters=seams[0].length
    stats.maxSeam=0
    for(const layer of seams){
      layer.sort((first,last)=>first.station-last.station)
      for(let index=1;index<layer.length;index++)stats.maxSeam=Math.max(stats.maxSeam,layer[index].rear.distanceTo(layer[index-1].front))
    }
  }
  if(!spa){
    assert.equal(lenses.length,10)
    assert.equal(visors.reduce((count,mesh)=>count+mesh.count,0),10)
    const cast=new Raycaster()
    stats.startViews=0
    for(const point of [-100,-60,-30,0,12])for(const line of [-4,0,4])for(const center of lenses){
      const sample=course.get(Math.round(point/course.step))
      const eye=new Vector3(...offset(sample,line,.94))
      const direction=center.clone().add(new Vector3(.007,.004,0)).sub(eye)
      cast.far=direction.length()+.0001
      cast.set(eye,direction.normalize())
      assert.ok(cast.intersectObjects(signals,false).length>0,`Start disc ${center.toArray()} from ${eye.toArray()}`)
      assert.equal(cast.intersectObjects(visors,false).length,0)
      stats.startViews++
    }
    assert.deepEqual(seams.map(layer=>layer.length),[20,20,16,4])
    assert.equal(apronPanels.length,20)
    assert.equal(channelBars.length,settings.quality>.8?320:0)
    assert.equal(channelEdges.length,settings.quality>.8?40:0)
    stats.maxFasciaGap=0;stats.maxApronGap=0;stats.maxDrainError=0
    for(const layer of seams){
      layer.sort((first,last)=>first.station-last.station)
      for(let index=1;index<layer.length;index++)stats.maxFasciaGap=Math.max(stats.maxFasciaGap,layer[index].rear.distanceTo(layer[index-1].front))
    }
    const order=panel=>station(new Vector3().setFromMatrixPosition(panel))
    apronPanels.sort((first,last)=>order(first)-order(last))
    for(const [index,panel] of apronPanels.entries()){
      if(index)for(const edge of [-.5,.5]){
        const previous=new Vector3(-.5,edge,0).applyMatrix4(apronPanels[index-1])
        const current=new Vector3(.5,edge,0).applyMatrix4(panel)
        stats.maxApronGap=Math.max(stats.maxApronGap,current.distanceTo(previous))
      }
      if(settings.quality<=.8)continue
      for(let strip=-8;strip<8;strip++){
        const center=new Vector3(strip/16,.5-74.5/512,.003).applyMatrix4(panel)
        stats.maxDrainError=Math.max(stats.maxDrainError,Math.min(...channelBars.map(position=>position.distanceTo(center))))
      }
      for(const side of [-1,1]){
        const center=new Vector3(0,.5-74.5/512+side*.133/5.86,.002).applyMatrix4(panel)
        stats.maxDrainError=Math.max(stats.maxDrainError,Math.min(...channelEdges.map(edge=>root.setFromMatrixPosition(edge).distanceTo(center))))
      }
    }
    assert.ok(stats.maxFasciaGap<.001&&stats.maxApronGap<.001&&stats.maxDrainError<.001,JSON.stringify(stats))
    const frame=part=>new Vector3().setFromMatrixPosition(part)
    const onTop=(point,part)=>{
      const local=point.clone().applyMatrix4(part.clone().invert())
      return Math.abs(local.x)<.5&&Math.abs(local.z)<.5&&Math.abs(local.y-.5)<.001
    }
    stats.units=airUnits.length;stats.plinths=plinths.length;stats.bases=bases.length
    assert.deepEqual([rooftop.length,awning.length,bases.length,plinths.length],[20,17,6,3])
    assert.deepEqual([cabins.length,collars.length,cabinRoofs.length],[3,3,3])
    assert.ok(airUnits.length>3&&feet.length===airUnits.length*2)
    for(const part of feet)assert.ok(rooftop.some(deck=>onTop(new Vector3(0,-.5,0).applyMatrix4(part),deck)))
    for(const base of bases){
      assert.ok(poles.some(pole=>onTop(pole,base)))
      for(const edge of [-.49,.49])for(const end of [-.49,.49]){
        assert.ok(awning.some(deck=>onTop(new Vector3(edge,-.5,end).applyMatrix4(base),deck)))
      }
    }
    const bounds=part=>new Box3(new Vector3(-.5,-.5,-.5),new Vector3(.5,.5,.5)).applyMatrix4(part)
    const inside=(point,part)=>{
      const local=point.clone().applyMatrix4(part.clone().invert())
      return Math.max(Math.abs(local.x),Math.abs(local.y),Math.abs(local.z))<.5
    }
    assert.deepEqual([endWalls.length,portals.length,endWindows.length,endVents.length,shades.length],[2,2,4,settings.quality>.8?8:0,2])
    assert.equal(mainWalls.length,20);assert.equal(ceiling.length,4)
    assert.deepEqual([shutters.length,windows.length,handles.length,rubberSeals.length,thresholds.length],[6,settings.quality>.8?30:0,settings.quality>.8?12:0,59,60])
    stats.shutterGap=0
    for(const shutter of shutters){
      const match=part=>Math.abs(station(frame(part))-station(frame(shutter)))<.001
      const seal=rubberSeals.find(match),threshold=thresholds.find(match)
      assert.ok(seal&&threshold&&bounds(shutter).intersectsBox(bounds(seal)))
      for(const edge of [-.48,0,.48]){
        const contact=new Vector3(0,-.5,edge).applyMatrix4(seal)
        const gap=(contact.applyMatrix4(threshold.clone().invert()).y-.5)*.035
        stats.shutterGap=Math.max(stats.shutterGap,gap)
        assert.ok(gap>=0&&gap<.001)
      }
      const nearby=part=>Math.abs(station(frame(part))-station(frame(shutter)))<1.53
      assert.equal(windows.filter(nearby).length,settings.quality>.8?5:0)
      assert.equal(handles.filter(nearby).length,settings.quality>.8?2:0)
    }
    for(const wall of [...mainWalls,...ceiling]){
      const cap=new Vector3(0,.5,0).applyMatrix4(wall)
      assert.ok(rooftop.some(deck=>inside(cap,deck)))
    }
    for(const end of endWalls){
      const touches=part=>bounds(part).intersectsBox(bounds(end))
      assert.equal(portals.filter(touches).length,1)
      assert.equal(endWindows.filter(touches).length,2)
      assert.equal(endVents.filter(touches).length,settings.quality>.8?4:0)
      assert.equal(shades.filter(touches).length,1)
    }
    for(const edge of [-.49,.49])for(const end of [-.49,.49]){
      for(const cabin of cabins){
        assert.ok(rooftop.some(deck=>onTop(new Vector3(edge,-.5,end).applyMatrix4(cabin),deck)))
        assert.ok(collars.some(rim=>inside(new Vector3(edge,.5,end).applyMatrix4(cabin),rim)))
      }
      for(const collar of collars)assert.ok(cabinRoofs.some(roof=>inside(new Vector3(edge,.5,end).applyMatrix4(collar),roof)))
      for(const plinth of plinths)assert.ok(cabinRoofs.some(roof=>inside(new Vector3(edge,-.5,end).applyMatrix4(plinth),roof)))
    }
    for(const unit of airUnits){
      assert.equal(feet.filter(part=>bounds(unit).intersectsBox(bounds(part))).length,2)
      assert.ok(!awning.some(part=>bounds(unit).intersectsBox(bounds(part))))
    }
    if(settings.quality>.8)for(const plinth of plinths){
      assert.equal(tripodPads.filter(pad=>onTop(pad,plinth)).length,3,`Tripod at ${frame(plinth).toArray()}`)
    }
  }
  if(!spa)for(const [side,ladder] of ladders.entries()){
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
  if(!spa){
    const clock=scene.getObjectByName('monza-lap-clock')
    assert.equal(clock.visible,false)
    const bolts=clock.children.find(part=>part.isInstancedMesh)
    assert.equal(bolts?.count??0,settings.quality>.8?12:0)
    for(let serial=0;serial<(bolts?.count??0);serial++){
      bolts.getMatrixAt(serial,matrix)
      root.setFromMatrixPosition(matrix)
      assert.ok(Math.abs(Math.hypot(root.x,root.y)-.748)<.0001)
    }
    const hands=clock.children.filter(part=>part.geometry.type==='BoxGeometry')
    assert.equal(hands.length,2)
    visit(0)
    assert.ok(clock.visible)
    for(const time of [0,14.25,59.99,60,91.13,120.27]){
      sim.started=time>0;sim.time=time
      scene.userData.update(sim)
      assert.ok(Math.abs(hands[0].rotation.z+time*Math.PI/30)<.0001)
      assert.ok(Math.abs(hands[1].rotation.z+time*Math.PI/1800)<.0001)
      assert.ok(signals.every(mesh=>mesh.material.color.getHex()===(time?0x49191a:0xff7f61)))
    }
    assert.deepEqual(pitGroups.map(group=>group.length),settings.quality>.8?[2,2]:[0,0])
    if(settings.quality>.8){
      stats.pitTrim=0
      const visited=[0,0]
      for(let distance=-298;distance<350;distance+=18){
        visit((course.track.length+distance)%course.track.length)
        for(const [index,group] of pitGroups.entries()){
          const visible=group.filter(mesh=>mesh.visible&&mesh.count>0)
          assert.ok(visible.length===0||visible.length===group.length)
          if(visible.length)visited[index]++
          if(Math.abs(distance)<9)stats.pitTrim+=visible.reduce((sum,mesh)=>sum+mesh.count,0)
        }
      }
      assert.equal(stats.pitTrim,480)
      assert.ok(visited.every(count=>count>15&&count<22))
    }
  }
  console.log({...stats,wires:wires.length,clamps:clamps.length})
  if(spa){
    assert.equal(stats.seams[3],12)
    assert.equal(stats.platforms,2)
    assert.equal(stats.posts,3)
    if(settings.quality>.8)assert.ok(stats.hillWires>400&&stats.hillClamps===stats.hillWires+6&&stats.hillGap<.026)
    else assert.equal(stats.hillWires,0)
  }
  assert.ok(stats.gutters>8&&stats.far===0)
  if(spa)assert.ok(stats.maxSeam<.001&&stats.seams[1]===49&&stats.seams[2]===49)
  if(settings.quality>.8)assert.ok(stats.lights===(spa?196:32)&&stats.near>200&&stats.maxGap<.026&&clamps.length===wires.length+6)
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
  const spa=process.argv.includes('--spa'),park=spa||process.argv.includes('--park'),wet=process.argv.includes('--wet')
  const routePath=park?route(tracks.find(track=>track.id===(spa?'BE':'IT'))):process.argv.includes('--laguna')?route(tracks.find(track=>track.id==='US9')):path
  const scene=racetrack(routePath,{quality,wet}),surfaces=[],groves=[],horizon=[]
  scene.updateMatrixWorld(true)
  scene.traverse(mesh=>{
    if(mesh.name==='terrain-tile'||/^(laguna|glen|monza|spa)-bank-/.test(mesh.name)){
      mesh.material.side=DoubleSide
      surfaces.push(mesh)
    }
    if(mesh.isInstancedMesh&&mesh.geometry.userData.woodland)groves.push(mesh)
    if(mesh.name==='terrain-woodland')horizon.push(mesh)
  })
  const cast=new Raycaster(),hits=[]
  const stats={track:routePath.track.id,quality,wet,bank:0,land:0,error:0,outliers:0}
  const free=scene.userData.woodlandClearance
  if(routePath.track.id==='US5'){
    if(quality>.8){
      const {ShaderLib}=await import('three')
      const {barrierRows}=await import('./world.js')
      const rows=barrierRows(routePath)
      const railFaces=scene.children.filter(mesh=>mesh.geometry?.attributes.splice)
      assert.equal(railFaces.length,18)
      stats.splicePitchError=0;stats.spliceCount=0
      for(const mesh of railFaces){
        const {position,splice,uv}=mesh.geometry.attributes
        const shader={...ShaderLib.standard}
        mesh.material.onBeforeCompile(shader)
        assert.match(shader.vertexShader,/spliceDistance=splice;/)
        assert.match(shader.fragmentShader,/fwidth\(spliceDistance\)/)
        assert.equal(splice.count,position.count)
        if(position.count!==routePath.count*4)continue
        const start=routePath.get(0)
        const side=Math.sign((position.getX(0)-start.x)*start.rx+(position.getZ(0)-start.z)*start.rz)
        const wall=rows[side],pitch=wall.at(-1).distance/wall.at(-1).panel
        for(let index=0;index<routePath.count;index++){
          const vertex=index*4,span=wall[index+1].distance-wall[index].distance
          const gap=splice.getX(vertex+2)-splice.getX(vertex)
          assert.equal(splice.getX(vertex+(index%2)*2),0)
          assert.ok(Math.abs(gap-span)<.000001)
          const error=Math.abs((uv.getY(vertex+2)-uv.getY(vertex))*pitch-span)
          stats.splicePitchError=Math.max(stats.splicePitchError,error)
          if(!(index%2))stats.spliceCount++
        }
      }
      assert.ok(stats.spliceCount===7*routePath.count&&stats.splicePitchError<.0005)
    }
    const terrain=surfaces.filter(mesh=>mesh.name==='terrain-tile')
    const bank=scene.getObjectByName('glen-bank--1').geometry.attributes.position
    const foot=new Vector3(),edge=new Vector3()
    stats.toeCover=Infinity;stats.runoffGap=Infinity;stats.toeWidth=Infinity;stats.toeClear=Infinity
    const level=position=>{
      cast.ray.origin.set(position.x,position.y+60,position.z);cast.ray.direction.set(0,-1,0)
      hits.length=0;cast.intersectObjects(terrain,false,hits)
      assert.ok(hits.length>0)
      return hits[0].point.y
    }
    for(let station=3255;station<=3306;station+=3){
      const index=Math.round(station/routePath.step)
      foot.fromBufferAttribute(bank,index*4+1)
      edge.fromBufferAttribute(bank,index*4)
      stats.toeCover=Math.min(stats.toeCover,level(foot)-foot.y)
      stats.runoffGap=Math.min(stats.runoffGap,edge.y-level(edge))
      stats.toeWidth=Math.min(stats.toeWidth,Math.hypot(foot.x-edge.x,foot.z-edge.z))
      const row=routePath.get(index)
      for(let sample=1;sample<=10;sample++){
        const across=row.x+(edge.x-row.x)*sample/10,depth=row.z+(edge.z-row.z)*sample/10
        stats.toeClear=Math.min(stats.toeClear,-free.meadow(across,depth))
      }
    }
    assert.ok(stats.toeCover>0&&stats.runoffGap>.1&&stats.toeWidth>9.99&&stats.toeClear>0,JSON.stringify(stats))
    stats.toeTrees=0
    for(const mesh of [...groves,...horizon])for(let index=0;index<mesh.count;index++){
      mesh.getMatrixAt(index,matrix)
      root.setFromMatrixPosition(matrix)
      if(root.x<190||root.x>340||root.z<1310||root.z>1450)continue
      const span=Math.hypot(matrix.elements[0],matrix.elements[2])
      const crown=span*(mesh.geometry.userData.crownRadius??.5)
      assert.ok(free.meadow(root.x,root.z)>=crown-.001)
      stats.toeTrees++
    }
    assert.ok(stats.toeTrees>0)
  }
  if(routePath.track.id==='US9'){
    const {corkscrewOaks}=await import('./woodland.js')
    const nets=scene.children.filter(item=>item.name.startsWith('monterey-net-'))
    const cables=scene.children.filter(item=>item.name.startsWith('monterey-cable-'))
    assert.ok(nets.length===2&&cables.length===2)
    const posts=scene.children.filter(item=>item.geometry?.name==='monterey-posts')
    const {barrierRows}=await import('./world.js')
    const railRows=barrierRows(routePath)
    const tips=[],feet=[]
    for(const mesh of posts)for(let slot=0;slot<mesh.count;slot++){
      mesh.getMatrixAt(slot,matrix)
      if(matrix.elements[5]>2)feet.push(new Vector3(0,-.5,0).applyMatrix4(matrix))
      else tips.push(new Vector3(0,.5,0).applyMatrix4(matrix))
    }
    stats.posts=tips.length;stats.postError=0
    assert.equal(stats.posts,feet.length)
    assert.equal(stats.posts,(railRows[1].at(-1).panel+railRows[-1].at(-1).panel)*4)
    const target=new Vector3(),next=new Vector3()
    for(const side of [-1,1]){
      const rows=railRows[side],net=scene.getObjectByName(`monterey-net-${side}`).geometry.attributes.position
      let index=1
      for(let panel=.125;panel<rows.at(-1).panel;panel+=.25){
        while(rows[index].panel<panel)index++
        const start=rows[index-1],end=rows[index]
        const ratio=(panel-start.panel)/(end.panel-start.panel)
        const heading=Math.atan2(start.point.rz*(1-ratio)+end.point.rz*ratio,start.point.rx*(1-ratio)+end.point.rx*ratio)
        for(const [band,points] of [[0,feet],[2,tips]]){
          target.fromBufferAttribute(net,(index-1)*3+band).lerp(next.fromBufferAttribute(net,index*3+band),ratio)
          target.x+=side*.06*Math.cos(heading);target.z+=side*.06*Math.sin(heading)
          if(!band)target.y-=.035
          let best=Infinity
          for(const point of points)best=Math.min(best,target.distanceToSquared(point))
          stats.postError=Math.max(stats.postError,Math.sqrt(best))
        }
      }
    }
    assert.ok(stats.postError<.0002)
    stats.netCrossings=[0,0,0];stats.cableHits=[0,0,0];stats.postHits=[0,0,0]
    const walls=[]
    for(let index=Math.floor(2430/routePath.step);index<=Math.ceil(2585/routePath.step);index++){
      const row=routePath.get(index),edge=-row.width-5.52+railInset(row,-1)
      walls.push(new Vector3(row.x+edge*row.rx,roadHeight(row,edge,routePath.track.width+5.52)+1.02,row.z+edge*row.rz))
    }
    for(const mesh of horizon)for(let index=0;index<mesh.count;index++){
      mesh.getMatrixAt(index,matrix)
      root.setFromMatrixPosition(matrix)
      const span=Math.hypot(matrix.elements[0],matrix.elements[2])
      assert.ok(free.meadow(root.x,root.z)>=span*.5)
    }
    const targets=corkscrewOaks.map(oak=>{
      const point=routePath.get(Math.round(oak.station/routePath.step))
      return {east:point.x-oak.offset*point.rx,south:point.z-oak.offset*point.rz}
    })
    for(const mesh of groves)for(let index=0;index<mesh.count;index++){
      mesh.getMatrixAt(index,matrix)
      root.setFromMatrixPosition(matrix)
      const target=targets.find(oak=>Math.hypot(oak.east-root.x,oak.south-root.z)<.0001)
      if(!target){assert.ok(free.meadow(root.x,root.z)>0);continue}
      assert.ok(!target.crown)
      target.crown=root.clone()
      target.crown.y+=matrix.elements[5]*.87
    }
    stats.oaks=targets.filter(oak=>oak.crown).length
    assert.equal(stats.oaks,3)
    stats.oakSpacing=Infinity;stats.oakViews=0;stats.oakBlocked=0;stats.wallGap=Infinity
    for(const station of [2465,2468,2471,2474])for(const lane of [-4,-2,0]){
      const point=routePath.get(Math.round(station/routePath.step))
      const eye=new Vector3(point.x+lane*point.rx,point.y+1.15-lane*point.bank,point.z+lane*point.rz)
      let previous=-Infinity
      for(const [serial,{crown}] of targets.entries()){
        const bearing=Math.atan2(crown.z-eye.z,crown.x-eye.x)
        stats.oakSpacing=Math.min(stats.oakSpacing,(bearing-previous)*180/Math.PI)
        previous=bearing
        cast.set(eye,crown.clone().sub(eye).normalize())
        hits.length=0;cast.intersectObjects(surfaces,false,hits)
        if(hits[0]?.distance<eye.distanceTo(crown))stats.oakBlocked++
        hits.length=0;cast.intersectObjects(nets,false,hits)
        if(hits[0]?.distance<eye.distanceTo(crown))stats.netCrossings[serial]++
        hits.length=0;cast.intersectObjects(cables,false,hits)
        if(hits[0]?.distance<eye.distanceTo(crown))stats.cableHits[serial]++
        hits.length=0;cast.intersectObjects(posts,false,hits)
        if(hits[0]?.distance<eye.distanceTo(crown))stats.postHits[serial]++
        const toward=crown.clone().sub(eye),edge=new Vector3(),origin=new Vector3()
        for(let index=1;index<walls.length;index++){
          edge.subVectors(walls[index],walls[index-1])
          origin.subVectors(walls[index-1],eye)
          const area=toward.x*edge.z-toward.z*edge.x
          if(Math.abs(area)<1e-7)continue
          const along=(origin.x*edge.z-origin.z*edge.x)/area
          const ratio=(origin.x*toward.z-origin.z*toward.x)/area
          if(along<0||along>1||ratio<0||ratio>1)continue
          stats.wallGap=Math.min(stats.wallGap,toward.y*along-origin.y-edge.y*ratio)
        }
        stats.oakViews++
      }
    }
  }
  if(spa){
    const flags=scene.getObjectByName('raidillon-flags'),size=new Vector3()
    stats.pads=0;stats.gap=0;stats.toeCover=Infinity
    stats.platformFeet=0;stats.burial=Infinity;stats.topGap=Infinity;stats.contact=0
    const roof=[],trees=[]
    scene.traverse(mesh=>{
      if(!mesh.isInstancedMesh||mesh.geometry.type!=='BoxGeometry')return
      if(mesh.name==='spa-platform-supports'){
        for(let slot=0;slot<mesh.count;slot+=3){
          mesh.getMatrixAt(slot,matrix)
          const foot=matrix.elements[13]-matrix.elements[5]/2
          assert.ok(matrix.elements[5]>0)
          mesh.getMatrixAt(slot+2,matrix)
          const plate=matrix.elements[13],half=matrix.elements[5]/2
          mesh.getMatrixAt(slot+1,matrix)
          const top=matrix.elements[13]+matrix.elements[5]/2,bottom=matrix.elements[13]-matrix.elements[5]/2
          stats.contact=Math.max(stats.contact,Math.abs(foot-plate-half),Math.abs(plate-half-top))
          for(const across of [-.5,.5])for(const depth of [-.5,.5]){
            root.set(across,0,depth).applyMatrix4(matrix)
            cast.ray.origin.set(root.x,root.y+15,root.z);cast.ray.direction.set(0,-1,0)
            hits.length=0;cast.intersectObjects(surfaces,false,hits)
            stats.burial=Math.min(stats.burial,hits[0].point.y-bottom)
            stats.topGap=Math.min(stats.topGap,top-hits[0].point.y)
          }
          stats.platformFeet++
        }
        return
      }
      for(let serial=0;serial<mesh.count;serial++){
        mesh.getMatrixAt(serial,matrix)
        size.setFromMatrixScale(matrix)
        if(Math.abs(size.x-.394)<.0001&&Math.abs(size.y-1.171)<.0001)roof.push(new Vector3().setFromMatrixPosition(matrix))
      }
    })
    for(const mesh of groves)for(let serial=0;serial<mesh.count;serial++){
      mesh.getMatrixAt(serial,matrix)
      root.setFromMatrixPosition(matrix)
      if(root.distanceTo(roof[0])>350)continue
      const radius=mesh.geometry.userData.crownRadius*Math.hypot(matrix.elements[0],matrix.elements[2])
      trees.push({east:root.x,south:root.z,radius})
    }
    stats.sightGap=Infinity;stats.views=0
    for(const station of [997,1025,1055,1085])for(const lane of [-3,0,3])for(const target of roof){
      const point=routePath.get(Math.round(station/routePath.step))
      const east=point.x+lane*point.rx,south=point.z+lane*point.rz
      const span=target.x-east,run=target.z-south,length=span*span+run*run
      for(const tree of trees){
        const across=tree.east-east,along=tree.south-south
        const ratio=Math.max(0,Math.min(1,(across*span+along*run)/length))
        stats.sightGap=Math.min(stats.sightGap,Math.hypot(across-span*ratio,along-run*ratio)-tree.radius)
      }
      stats.views++
    }
    for(let index=0;index<flags.count;index++){
      flags.getMatrixAt(index,matrix)
      size.setFromMatrixScale(matrix)
      if(Math.abs(size.x-.691)>.0001)continue
      root.setFromMatrixPosition(matrix)
      cast.ray.origin.set(root.x,root.y+15,root.z);cast.ray.direction.set(0,-1,0)
      hits.length=0;cast.intersectObjects(surfaces,false,hits)
      stats.gap=Math.max(stats.gap,Math.abs(root.y+.43-hits[0].point.y))
      stats.pads++
    }
    const ground=surfaces.filter(mesh=>mesh.name==='terrain-tile')
    for(const side of [-1,1])for(let station=757;station<=1256;station+=5){
      const point=routePath.get(Math.round(station/routePath.step)),toe=scene.userData.bankToe(point,side)
      cast.ray.origin.set(toe.east,toe.height+100,toe.south)
      hits.length=0;cast.intersectObjects(ground,false,hits)
      stats.toeCover=Math.min(stats.toeCover,hits[0].point.y-toe.height)
    }
    assert.equal(stats.pads,9)
    assert.ok(stats.gap<.0001&&stats.toeCover>.22)
  }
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
  if(routePath.track.id==='US9'){
    assert.ok(stats.oakSpacing>5&&stats.oakViews===36&&stats.oakBlocked===0&&Number.isFinite(stats.wallGap)&&stats.wallGap>0)
    assert.equal(stats.netCrossings[2],0)
    assert.equal(stats.cableHits[2],0)
    assert.equal(stats.postHits[2],0)
  }
  if(spa){
    assert.ok(stats.burial>.309&&stats.topGap>.189&&stats.platformFeet===8&&stats.contact<.00005)
    assert.ok(stats.views===144&&stats.sightGap>0&&Number.isFinite(stats.sightGap))
  }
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
