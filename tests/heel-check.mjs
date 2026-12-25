import assert from 'node:assert/strict'
import {Box3,DoubleSide,FogExp2,Matrix4,Ray,Raycaster,Scene,ShaderLib,Triangle,Vector3} from 'three'
import {rainfallWind} from '../weather-cover.js'
import {cars,tracks,route} from '../catalog.js'
import {railInset,roadHeight} from '../surface.js'
import {gridPosition as startingSlot} from '../grid-position.js'

const skip=()=>{},gradient=()=>({addColorStop:skip})
const blank=(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)})
globalThis.document={createElement:()=>{
  const context=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,createImageData:blank,
    getImageData:(east,south,width,height)=>blank(width,height),measureText:()=>({width:21})},
    {get:(target,key)=>target[key]??skip})
  return {getContext:()=>context}
}}
const {foliage}=await import('../foliage.js')
const {innerLoopScreen,innerLoopSite,woodlandClearance}=await import('../woodland.js')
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
  const {racetrack}=await import('../world.js'),{Drive}=await import('../drive.js')
  const course=route(tracks.find(track=>track.id==='IT'))
  const settings={quality:process.argv.includes('--low')?.8:2,wet:process.argv.includes('--wet')}
  const scene=racetrack(course,settings),sim=new Drive(course,cars[0],settings)
  const deck=scene.getObjectByName('serraglio-banking'),frames=[],roads=[],size=new Vector3()
  const lesmoSigns=[],bleachers=[],faces=[],woodland=[],supports=[],banks=[],ladders=[],rungs=[]
  const cantilevers=[],footings=[],meshFences=[],pylons=[]
  const fenceArms=[],fenceCollars=[],fenceCaps=[]
  const startRails=[]
  const displayParts=new Map(),decks=[],canopies=[],beams=[],standBatches=[],cameras=[],tripods=[],risers=[],rails=[],handles=[]
  const ascariBoards=new Map()
  const sectionBoards=new Set()
  const desks=[],cases=[],legsOfDesks=[],headsets=[]
  const crewMaterials=new Set()
  const crewModels=new Set()
  const crewTiers=[]
  const jackets=[],jacketAssets=new Set(),releasedJackets=new Set()
  const boots=[],zippers=[],backPatches=[]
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
  let cameraVertices,cameraAxle,cameraBounds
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
    if(mesh.geometry.name==='monza-crew-jacket'){
      const near=mesh.geometry,far=near.userData.distant
      jacketAssets.add(near);jacketAssets.add(far);jacketAssets.add(mesh.material)
      jackets.push({mesh,near,far})
      assert.equal(mesh.material.color.getHex(),settings.wet?0xe0e7ec:0xffffff)
    }
    if(mesh.geometry.userData.crew){
      crewTiers.push({mesh,near:mesh.geometry,material:mesh.material})
      crewMaterials.add(mesh.material)
      crewModels.add(mesh.geometry)
      for(let serial=0;serial<mesh.count;serial++){
        mesh.getMatrixAt(serial,matrix);headsets.push(matrix.clone())
      }
    }
    if(mesh.geometry.name==='monza-work-boot'){
      const near=mesh.geometry,far=near.userData.distant
      assert.equal(near.index.count/3,212);assert.equal(far.index.count/3,32)
      boots.push({mesh,near,far})
    }
    if(mesh.geometry.userData.broadcastCamera||mesh.geometry.type==='CylinderGeometry'){
      if(mesh.geometry.userData.broadcastCamera){
        cameraVertices=mesh.geometry.attributes.position
        cameraAxle=mesh.geometry.userData.axle
        cameraBounds=mesh.geometry.boundingSphere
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
    if(mesh.material?.name?.startsWith('monza-stand-')){
      const paint=mesh.material,labels=paint.userData.sections
      const shader={...ShaderLib.lambert,uniforms:{}}
      paint.onBeforeCompile(shader)
      assert.equal(shader.uniforms.sectionRows.value,labels.length)
      assert.ok(shader.vertexShader.includes('float(gl_InstanceID)'))
      assert.deepEqual([paint.map.image.width,paint.map.image.height],[1536,labels.length*192])
      if(mesh.name.startsWith('monza-terrace-'))assert.equal(mesh.count,1)
      else{
        assert.equal(mesh.count,labels.length,paint.name)
        for(const [index,label] of labels.entries()){
          if(paint.name==='monza-stand-18'){
            mesh.getMatrixAt(index,matrix)
            ascariBoards.set(Number(label),matrix.clone())
          }else for(const letter of label.slice(2))sectionBoards.add(label.slice(0,2)+letter)
        }
      }
    }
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
      if(Math.abs(size.x-.016)<.0001&&Math.abs(size.y-.193)<.0001&&Math.abs(size.z-.014)<.0001)zippers.push(matrix.clone())
      if(Math.abs(size.x-.027)<.0001&&Math.abs(size.y-.079)<.0001&&Math.abs(size.z-.183)<.0001)backPatches.push(matrix.clone())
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
      if(Math.abs(size.x-.094)<.0001&&Math.abs(size.z-.082)<.0001&&size.y>.81&&size.y<.94)fenceArms.push(matrix.clone())
      if(Math.abs(size.x-.177)<.0001&&Math.abs(size.y-.143)<.0001&&Math.abs(size.z-.149)<.0001)register(fenceCollars)
      if(Math.abs(size.x-.147)<.0001&&Math.abs(size.y-.086)<.0001&&Math.abs(size.z-.153)<.0001)register(fenceCaps)
      if(Math.abs(size.x-.081)<.0001&&Math.abs(size.y-.079)<.0001&&size.z>11||Math.abs(size.x-.058)<.0001&&Math.abs(size.z-2.573)<.0001)startRails.push(matrix.clone())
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
  const topNets=meshFences.map(mesh=>mesh.geometry.attributes.position).filter(vertices=>vertices.count===course.count*4&&vertices.getY(1)-vertices.getY(0)<1)
  assert.equal(topNets.length,2)
  stats.fencePosts=fenceArms.length;stats.postError=0
  const postStep=Math.max(1,Math.round(6/course.step))
  assert.equal(fenceArms.length,2*Math.ceil(course.count/postStep))
  assert.equal(fenceCaps.length,settings.quality>.8?fenceArms.length:0)
  assert.equal(fenceCollars.length,fenceCaps.length)
  const fit=(parts,level)=>{
    const anchors=parts.map(part=>new Vector3(0,level,0).applyMatrix4(part))
    return target=>{
      const match=anchors.findIndex(anchor=>anchor.distanceToSquared(target)<.0001)
      assert.ok(match>=0,`Missing fence fitting near ${target.toArray()}`)
      stats.postError=Math.max(stats.postError,target.distanceTo(anchors[match]))
      anchors[match]=anchors.at(-1);anchors.pop()
    }
  }
  const elbow=fit(fenceArms,-.5),end=fit(fenceArms,.5),collar=fit(fenceCollars,0),cap=fit(fenceCaps,0)
  for(const vertices of topNets)for(let index=0;index<course.count;index+=postStep){
    const knee=new Vector3().fromBufferAttribute(vertices,index*4),tip=new Vector3().fromBufferAttribute(vertices,index*4+1)
    const outward=knee.clone().sub(tip).setY(0).normalize()
    elbow(knee.clone().addScaledVector(outward,.046));end(tip.addScaledVector(outward,.046))
    if(settings.quality>.8){collar(knee.addScaledVector(outward,.042));cap(tip)}
  }
  assert.ok(stats.postError<.0005)
  const curbs=scene.children.filter(mesh=>mesh.isMesh&&!mesh.isInstancedMesh&&mesh.material.isMeshStandardMaterial&&mesh.material.vertexColors&&mesh.material.map&&mesh.material.side===DoubleSide)
  const runoff=scene.children.filter(mesh=>mesh.isMesh&&!mesh.isInstancedMesh&&mesh.material.isMeshStandardMaterial&&mesh.material.vertexColors&&mesh.material.polygonOffset&&mesh.material.roughness===(settings.wet?.51:.93))
  const roadMarkings=scene.getObjectByName('monza-course-markings').geometry,marksGeometry=roadMarkings.attributes
  stats.grooves=0;stats.grooveError=0;stats.wearBands=0;stats.wearWidth=Infinity;stats.runoffMarks=0
  stats.shoulderMarks=0;stats.shoulderGap=0
  for(let index=0;index<marksGeometry.position.count;index+=4){
    const tint=marksGeometry.color
    if(tint.getX(index)===tint.getY(index)&&tint.getY(index)===tint.getZ(index)){
      if(stats.shoulderMarks++%11===0)for(let corner=0;corner<4;corner++){
        root.fromBufferAttribute(marksGeometry.position,index+corner)
        cast.ray.origin.copy(root);cast.ray.origin.y+=.05;cast.ray.direction.set(0,-1,0);cast.far=.09
        hits.length=0;cast.intersectObjects(curbs,false,hits)
        assert.ok(hits.length)
        stats.shoulderGap=Math.max(stats.shoulderGap,Math.abs(hits[0].distance-.053))
      }
    }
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
  assert.ok((settings.quality>.8?stats.grooves>1000:stats.grooves===0)&&stats.grooveError<.0001,`Grooves ${stats.grooves}, error ${stats.grooveError}`)
  assert.ok((settings.quality>.8?stats.shoulderMarks>250:stats.shoulderMarks===0)&&stats.shoulderGap<.0001,`Strip count ${stats.shoulderMarks}, error ${stats.shoulderGap}`)
  if(settings.quality>.8)assert.ok(stats.wearBands>100&&stats.runoffMarks>200&&stats.runoffMin>.00395&&stats.runoffMax<.00405,`Runoff clearance ${stats.runoffMin} to ${stats.runoffMax}`)
  else{assert.equal(stats.wearBands,0);delete stats.wearWidth}
  const bridgeWings=scene.getObjectByName('serraglio-wings'),wings=bridgeWings.geometry
  const concrete=bridgeWings.material,uv=wings.attributes.uv
  let disposed=false,filmReleased=false
  if(settings.quality>.8){
    assert.equal(uv.count,wings.attributes.position.count)
    assert.ok(concrete.map.isDataTexture&&concrete.map===concrete.bumpMap)
    assert.equal(concrete.roughness,settings.wet?.62:.93)
    if(settings.wet){
      const film=concrete.roughnessMap,paint=concrete.map.image.data
      assert.ok(film.isDataTexture&&film.image.data.length*2===paint.length)
      const tone=[0,0],count=[0,0],data=film.image.data
      for(let index=0;index<data.length;index+=2){
        assert.ok(data[index+1]>=95)
        const group=data[index+1]<190?0:data[index+1]>235?1:-1
        if(group>=0){tone[group]+=paint[index*2+1];count[group]++}
      }
      assert.ok(count[0]>300&&count[1]>10000&&tone[0]/count[0]+30<tone[1]/count[1])
      stats.runoffFilm=count[0]
      film.addEventListener('dispose',()=>{filmReleased=true})
    }else assert.equal(concrete.roughnessMap,null)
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
  const parapetPosts=[],parapetRails=[],parapetCovers=[],parapetClips=[]
  const drains=scene.getObjectByName('serraglio-drains'),drainRings=[],drainHoppers=[]
  const drainTroughs=[],screenBolts=[],drainLips=[]
  let oldBacking
  for(let serial=0;serial<deck.count;serial++){
    deck.getMatrixAt(serial,matrix);size.setFromMatrixScale(matrix)
    if(Math.abs(size.x-.068)<.0001&&Math.abs(size.y-1.35)<.0001)parapetPosts.push(matrix.clone())
    if(Math.abs(size.y-.058)<.0001&&Math.abs(size.z-.05)<.0001&&size.x<5)parapetRails.push(matrix.clone())
    if(Math.abs(size.y-.14)<.0001&&Math.abs(size.z-.482)<.0001&&size.x<5)parapetCovers.push(matrix.clone())
    if(Math.abs(size.x-.217)<.0001&&Math.abs(size.y-.098)<.0001)parapetClips.push(matrix.clone())
    if(Math.abs(size.x-.275)<.0001&&Math.abs(size.y-.076)<.0001)drainRings.push(matrix.clone())
    if(Math.abs(size.x-.42)<.0001&&Math.abs(size.y-.359)<.0001)drainHoppers.push(matrix.clone().invert())
    if(Math.abs(size.y-.047)<.0001&&Math.abs(size.z-.243)<.0001)drainTroughs.push(matrix.clone())
    if(Math.abs(size.x-.472)<.0001&&Math.abs(size.z-.387)<.0001)drainLips.push(matrix.clone().invert())
    if(Math.abs(size.x-10.51)<.0001&&Math.abs(size.y-1.082)<.0001)oldBacking=matrix.clone().invert()
    if(Math.abs(size.x-.093)<.0001&&Math.abs(size.z-.043)<.0001)screenBolts.push(matrix.clone())
    if(size.x<20||Math.abs(size.z-.67)>.0001)continue
    for(const width of [-.4,0,.4])for(const depth of [-.5,.5]){
      cast.ray.origin.set(width,-.5,depth).applyMatrix4(matrix)
      cast.ray.direction.set(0,1,0);hits.length=0;cast.intersectObject(bridgeWings,false,hits)
      assert.ok(hits.length&&size.y-hits[0].distance>.02&&size.y-hits[0].distance<.07)
      stats.beamSeats++
    }
  }
  assert.equal(stats.beamSeats,54)
  assert.equal(drainTroughs.length,2)
  assert.equal(drainLips.length,2)
  for(const [index,matrix] of drainTroughs.entries()){
    const first=new Vector3(-.5,0,0).applyMatrix4(matrix),last=new Vector3(.5,0,0).applyMatrix4(matrix)
    assert.ok(Math.abs(first.y-last.y-.207)<.001)
    last.applyMatrix4(drainLips[index])
    assert.ok(Math.max(Math.abs(last.x),Math.abs(last.y),Math.abs(last.z))<.5)
  }
  assert.equal(screenBolts.length,settings.quality>.8?8:0)
  assert.equal(Boolean(drains),settings.quality>.8)
  assert.equal(drainRings.length,drains?12:0)
  assert.equal(drainHoppers.length,2)
  stats.drainFits=0
  if(drains){
    const {position,normal}=drains.geometry.attributes
    assert.equal(position.count,252)
    assert.equal(drains.material.roughness,settings.wet?.37:.76)
    for(let serial=0;serial<2;serial++){
      const tip=(serial*7+6)*18
      for(let index=tip;index<tip+18;index++){
        root.fromBufferAttribute(position,index).applyMatrix4(drainHoppers[serial])
        assert.ok(Math.max(Math.abs(root.x),Math.abs(root.y),Math.abs(root.z))<.5)
      }
      for(let index=tip-108;index<tip-18;index++){
        const outward=new Vector3().fromBufferAttribute(normal,index)
        const opposite=index+(index%18>=9?-9:9)
        const diameter=new Vector3().fromBufferAttribute(position,index).sub(root.fromBufferAttribute(position,opposite))
        assert.ok(diameter.normalize().dot(outward)>.99)
      }
    }
    for(const ring of drainRings)for(const sign of [-1,1]){
      cast.ray.origin.set(sign,0,0).applyMatrix4(ring)
      cast.ray.direction.set(-sign,0,0).transformDirection(ring)
      hits.length=0;cast.intersectObject(drains,false,hits)
      assert.ok(hits.length&&Math.abs(hits[0].distance-.18)<.002)
      stats.drainFits++
    }
  }
  stats.arcRailBays=parapetCovers.length;stats.arcRailError=0;stats.arcCoverGap=-Infinity
  assert.equal(parapetCovers.length,settings.quality>.8?72:48)
  assert.equal(parapetRails.length,parapetCovers.length*3)
  assert.equal(parapetClips.length,settings.quality>.8?72:0)
  for(const rail of parapetRails)for(const end of [-.5,.5]){
    const contact=new Vector3(end,0,0).applyMatrix4(rail)
    const error=Math.min(...parapetPosts.map(post=>{
      root.copy(contact).applyMatrix4(post.clone().invert())
      return Math.hypot(root.x*.068,root.z*.068,Math.max(0,Math.abs(root.y)-.5)*1.35)
    }))
    stats.arcRailError=Math.max(stats.arcRailError,error)
  }
  assert.ok(stats.arcRailError<.01)
  for(const strip of parapetCovers)for(const offset of [-.44,0,.44]){
    cast.ray.origin.set(offset,.5,0).applyMatrix4(strip);cast.ray.direction.set(0,-1,0)
    hits.length=0;cast.intersectObject(bridgeWings,false,hits)
    assert.ok(hits.length)
    stats.arcCoverGap=Math.max(stats.arcCoverGap,hits[0].distance-.14)
  }
  assert.ok(stats.arcCoverGap<0)
  for(const clip of parapetClips){
    const foot=new Vector3().setFromMatrixPosition(clip)
    assert.ok(parapetPosts.some(post=>new Vector3(0,-.549/1.35,0).applyMatrix4(post).distanceTo(foot)<.0005))
  }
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
  stats.backingGap=0;stats.bridgeSignCorners=0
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
    root.fromBufferAttribute(marks,index).applyMatrix4(oldBacking)
    if(Math.abs(root.z)<2&&Math.abs(root.x)<1){
      assert.ok(Math.abs(root.x)<.5&&Math.abs(root.y)<.5&&root.z>.5)
      stats.backingGap=Math.max(stats.backingGap,(root.z-.5)*.059)
      stats.bridgeSignCorners++
    }
    const row=(1-printing.getY(index))*paint.map.image.height-96*Math.floor(index/4)
    assert.ok(row>3.99&&row<92.01)
    if(!directions)continue
    root.fromBufferAttribute(directions,index)
    assert.ok(Math.abs(root.length()-1)<.001&&Math.abs(root.y)<.001)
  }
  assert.equal(stats.bridgeSignCorners,4)
  assert.ok(stats.backingGap<.008)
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
  stats.grilleBars=0;stats.drainSleeves=0;stats.gutterBrackets=0
  for(const station of [1611,4389]){
    const bridge=scene.getObjectByName(`monza-bridge-${station}`),flights=scene.getObjectByName(`monza-stairs-${station}`)
    assert.ok(bridge&&flights)
    const width=checkShade(scene.getObjectByName(`monza-shade-${station}`),bridge,station-6,.61,3)
    assert.ok(width>2.9&&width<4.1)
    stats.walkwayWidths.push(width)
    const fixtures=[],grille=[],upper=[],lower=[],sleeves=[]
    for(let serial=0;serial<bridge.count;serial++){
      bridge.getMatrixAt(serial,matrix);size.setFromMatrixScale(matrix)
      if(Math.abs(size.y-.031)<.0001&&Math.abs(size.z-1.417)<.0001){fixtures.push(matrix.clone().invert());stats.bridgeLights++}
      if(Math.abs(size.x-.124)<.0001&&Math.abs(size.y-6.062)<.0001){lower.push(new Vector3(0,.5,0).applyMatrix4(matrix));stats.downpipes++}
      if(Math.abs(size.x-.124)<.0001&&Math.abs(size.y-2.242)<.0001)upper.push(new Vector3(0,-.5,0).applyMatrix4(matrix))
      if(Math.abs(size.x-.161)<.0001&&Math.abs(size.y-.711)<.0001)sleeves.push(matrix.clone().invert())
      if(Math.abs(size.x-.239)<.0001&&Math.abs(size.y-.029)<.0001)grille.push(new Vector3(0,.5,0).applyMatrix4(matrix))
      if(Math.abs(size.x-.087)<.0001&&Math.abs(size.y-.219)<.0001)stats.gutterBrackets++
    }
    for(const lamp of fixtures){
      const rows=grille.filter(bar=>{
        root.copy(bar).applyMatrix4(lamp)
        return Math.abs(root.x)<.01&&Math.abs(root.y)<.5&&Math.abs(root.z)<.5
      })
      assert.equal(rows.length,7)
      stats.grilleBars+=rows.length
    }
    for(const [index,sleeve] of sleeves.entries()){
      for(const joint of [lower[index],upper[index]]){
        root.copy(joint).applyMatrix4(sleeve)
        assert.ok(Math.abs(root.x)<.01&&Math.abs(root.y)<.5&&Math.abs(root.z)<.01)
      }
      stats.drainSleeves++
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
  stats.sweepSamples=0
  stats.trackingSamples=0;stats.clearOfFence=0;stats.maxPan=0;stats.maxDownTilt=0
  stats.observers=0;stats.desks=desks.length;stats.groundingGap=0
  stats.banners=0;stats.clampOffset=0;stats.billowing=0;stats.bannerBatches=0;stats.pitBanners=0
  stats.frontRails=railsOfStands.length;stats.aisleSteps=aisleSteps.length;stats.aisleMargin=Infinity
  assert.ok(stats.frontRails>80&&stats.aisleSteps>180)
  const railDepth=settings.quality>.8?6:3
  assert.equal(railPosts.length,stats.frontRails*railDepth)
  assert.equal(railSigns.length+clamps.length/2,stats.frontRails+(settings.quality>.8?8:0))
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
  const timingTower=scene.getObjectByName('monza-clock-tower'),louvers=[],flanges=[]
  const towerRails=[],towerBases=[],towerColumns=[],towerSkirts=[],towerFloors=[],towerDisplays=[]
  const towerGutters=[],towerBars=[],towerEdging=[],towerDrains=[],towerPipes=[]
  const towerPart=(width,height,depth)=>Math.abs(size.x-width)<.0001&&Math.abs(size.y-height)<.0001&&Math.abs(size.z-depth)<.0001
  for(let serial=0;serial<timingTower.instanceMatrix.count;serial++){
    timingTower.getMatrixAt(serial,matrix);size.setFromMatrixScale(matrix)
    if(Math.abs(size.x-.136)<.0001&&Math.abs(size.z-1.18)<.0001)louvers.push(matrix.clone())
    if(Math.abs(size.x-.173)<.0001&&Math.abs(size.z-.057)<.0001)flanges.push(matrix.clone().invert())
    if(towerPart(.07,1.16,.07))towerColumns.push(matrix.clone())
    if(towerPart(.064,.072,4.796)||towerPart(4.837,.072,.062))towerRails.push(matrix.clone())
    if(towerPart(.177,.032,.168))towerBases.push(matrix.clone())
    if(towerPart(.036,.15,4.83)||towerPart(4.831,.15,.039))towerSkirts.push(matrix.clone())
    if(towerPart(5.02,.196,5.23))towerFloors.push(matrix.clone())
    if(towerPart(.168,.014,3.747))towerGutters.push(matrix.clone())
    if(towerPart(.164,.025,.023))towerBars.push(matrix.clone())
    if(towerPart(.015,.029,3.767))towerEdging.push(matrix.clone())
    if(towerPart(.147,.034,.381))towerDrains.push(matrix.clone())
    if(towerPart(.131,.641,.088))towerPipes.push(matrix.clone())
  }
  assert.deepEqual([towerFloors.length,towerColumns.length,towerRails.length],[1,16,8])
  assert.deepEqual([towerBases.length,towerSkirts.length],settings.quality>.8?[16,4]:[0,0])
  const towerFloor=towerFloors[0].clone().invert()
  const towerFooting=scene.getObjectByName('monza-tower-footing')
  assert.equal(!!towerFooting,settings.quality>.8)
  if(towerFooting){
    assert.equal(towerFooting.material,concrete)
    const {position,uv}=towerFooting.geometry.attributes
    const footing=new Box3()
    for(let vertex=0;vertex<position.count;vertex++){
      footing.expandByPoint(root.fromBufferAttribute(position,vertex).applyMatrix4(towerFloor))
      assert.ok(uv.getY(vertex)>0&&uv.getY(vertex)<=1)
    }
    assert.ok(Math.abs(footing.max.y*.196+2.89-.3)<.001)
    assert.ok(Math.abs(footing.max.x*5.02-2.19)<.001&&Math.abs(footing.max.z*5.23-2.225)<.001)
  }
  const towerBounds=part=>new Box3(new Vector3(-.5,-.5,-.5),new Vector3(.5,.5,.5)).applyMatrix4(part.clone().premultiply(towerFloor))
  const towerPiers=towerColumns.map(towerBounds)
  const gutters=towerGutters.map(towerBounds),edging=towerEdging.map(towerBounds),pipes=towerPipes.map(towerBounds)
  stats.towerGrateBars=towerBars.length
  assert.deepEqual([gutters.length,edging.length,pipes.length,towerBars.length,towerDrains.length],settings.quality>.8?[2,4,4,78,4]:[0,0,0,0,0])
  for(const bar of towerBars.map(towerBounds)){
    assert.equal(gutters.filter(gutter=>gutter.intersectsBox(bar)).length,1)
    assert.equal(edging.filter(edge=>edge.intersectsBox(bar)).length,2)
  }
  for(const drain of towerDrains.map(towerBounds)){
    assert.equal(gutters.filter(gutter=>gutter.intersectsBox(drain)).length,1)
    assert.equal(pipes.filter(pipe=>pipe.intersectsBox(drain)).length,1)
  }
  for(const base of [...towerBases,...towerSkirts]){
    const bounds=towerBounds(base)
    assert.ok(Math.abs(bounds.min.y-.5)<.001&&Math.min(bounds.min.x,bounds.min.z)>-.5&&Math.max(bounds.max.x,bounds.max.z)<.5)
    assert.equal(towerPiers.filter(pier=>pier.intersectsBox(bounds)).length,towerBases.includes(base)?1:5)
  }
  const towerBarrier=towerRails.map(towerBounds)
  for(const rail of towerBarrier)assert.equal(towerPiers.filter(pier=>pier.intersectsBox(rail)).length,5)
  scene.traverse(mesh=>{
    if(mesh.material?.name!=='timing-pylon')return
    for(let index=0;index<mesh.count;index++){
      mesh.getMatrixAt(index,matrix)
      const bounds=towerBounds(matrix)
      if(bounds.min.x>-.5&&bounds.max.x<.5)towerDisplays.push(bounds)
    }
  })
  assert.equal(towerDisplays.length,2)
  stats.towerRailGap=(Math.min(...towerDisplays.map(screen=>screen.min.y))-Math.max(...towerBarrier.map(rail=>rail.max.y)))*.196
  assert.ok(stats.towerRailGap>.36)
  assert.deepEqual([louvers.length,flanges.length],settings.quality>.8?[80,32]:[0,0])
  for(const vent of louvers)for(const end of [-.5,.5]){
    const anchor=new Vector3(0,0,end).applyMatrix4(vent)
    assert.ok(flanges.some(clip=>{
      root.copy(anchor).applyMatrix4(clip)
      return Math.max(Math.abs(root.x),Math.abs(root.y),Math.abs(root.z))<.5
    }))
  }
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
  stats.umbrellas=0;stats.umbrellaSwing=0;stats.umbrellaHands=0
  let shaftClearance=Infinity,canopyClearance=Infinity
  for(const mesh of fans){
    const {position,gesture}=mesh.geometry.attributes
    const source={...ShaderLib.lambert,uniforms:{}}
    mesh.material.onBeforeCompile(source)
    assert.ok(source.vertexShader.includes('flagDirection*cloth'))
    assert.ok(Math.abs(source.uniforms.raceWind.value.x-prevailing.x)<.0001)
    assert.ok(Math.abs(source.uniforms.raceWind.value.y-prevailing.z)<.0001)
    assert.equal(mesh.material.defines?.MONZA_UMBRELLAS===1,settings.wet)
    assert.ok(source.vertexShader.includes('vec3 grip=vec3(gesture.y,gesture.z,0.18)'))
    for(let index=0;index<gesture.count;index++){
      if(gesture.getW(index)===-4){
        const grip=new Vector3(gesture.getY(index),gesture.getZ(index),.18)
        const base=new Vector3(),tip=new Vector3()
        for(let edge=0;edge<4;edge++){
          base.addScaledVector(root.fromBufferAttribute(position,index+edge*2),.25)
          tip.addScaledVector(root.fromBufferAttribute(position,index+edge*2+1),.25)
        }
        const mid=mesh.geometry.userData.middle.index.array
        let canopyFloor=Infinity,headTop=-Infinity
        const maxTilt=.057+.033+.013
        const frameStart=8+8*13,umbrellaEnd=frameStart+8*4*6
        for(let vertex=0;vertex<umbrellaEnd;vertex++){
          const slot=index+vertex
          assert.equal(gesture.getW(slot),-4)
          assert.equal(gesture.getX(slot),gesture.getX(index))
          assert.equal(gesture.getY(slot),gesture.getY(index))
          assert.equal(gesture.getZ(slot),gesture.getZ(index))
          if(vertex<8)assert.ok(mid.includes(slot))
          else{
            if(vertex>=frameStart)assert.ok(!mid.includes(slot))
            const rise=position.getY(slot)-grip.y
            const span=Math.hypot(position.getX(slot)-grip.x,position.getZ(slot)-grip.z)
            canopyFloor=Math.min(canopyFloor,rise*Math.cos(maxTilt)-span*Math.sin(maxTilt))
          }
        }
        let fingerCount=0
        const handBounds=new Box3()
        for(let slot=index+umbrellaEnd;slot<gesture.count&&gesture.getX(slot)===gesture.getX(index);slot++){
          if(gesture.getW(slot)===-5){
            assert.equal(gesture.getY(slot),grip.x)
            assert.equal(gesture.getZ(slot),grip.y)
            handBounds.expandByPoint(root.fromBufferAttribute(position,slot))
            fingerCount++
          }
          if(gesture.getW(slot)<=0)continue
          const pivot=gesture.getZ(slot),rise=position.getY(slot)-grip.y
          const radius=Math.hypot(position.getX(slot)-pivot,position.getZ(slot)-.127)
          const drift=Math.abs(rise)*Math.tan(maxTilt)+.013/Math.cos(maxTilt)
          shaftClearance=Math.min(shaftClearance,grip.x-pivot-radius-drift)
          headTop=Math.max(headTop,rise)
        }
        assert.ok(fingerCount>0&&handBounds.containsPoint(grip))
        stats.umbrellaHands+=mesh.count
        assert.ok(Number.isFinite(headTop))
        canopyClearance=Math.min(canopyClearance,canopyFloor-headTop)
        const axis=new Vector3(prevailing.z,0,-prevailing.x)
        for(let sample=0;sample<24;sample++){
          const angle=.057+.033*Math.sin(1.75*sample)+.013*Math.sin(3.97*sample+gesture.getX(index))
          const swing=point=>point.clone().sub(grip).applyAxisAngle(axis,angle).add(grip)
          const upper=swing(tip),lower=swing(base)
          stats.umbrellaSwing=Math.max(stats.umbrellaSwing,upper.distanceTo(tip))
          assert.ok(lower.lerp(upper,.07/.858).distanceTo(grip)<.0001)
        }
        stats.umbrellas+=mesh.count
        index+=umbrellaEnd-1
        continue
      }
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
  if(settings.wet){
    assert.ok(stats.umbrellas>0&&stats.umbrellaSwing>.061&&stats.umbrellaSwing<.082)
    assert.equal(stats.umbrellas,stats.umbrellaHands)
    assert.ok(shaftClearance>0&&canopyClearance>0,JSON.stringify({shaftClearance,canopyClearance}))
    Object.assign(stats,{shaftClearance,canopyClearance})
  }
  else assert.equal(stats.umbrellas,0)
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
      if(size.setFromMatrixScale(matrix).x<3)stats.pitBanners++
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
    assert.equal(stats.pitBanners,8)
  }
  assert.equal(stats.desks,settings.quality>.8?2:0)
  assert.equal(risers.length,3)
  stats.batches=standBatches.length
  stats.ascariBoards=[...ascariBoards.keys()].sort((first,second)=>first-second)
  stats.sectionBoards=[...sectionBoards].sort()
  assert.deepEqual(stats.sectionBoards,['06A','06B','06C','08A','08B','21A','21B','21C','21D','21E','23A','23B'])
  assert.deepEqual(stats.ascariBoards,[18,19,20])
  for(const number of [19,20]){
    const current=new Vector3().setFromMatrixPosition(ascariBoards.get(number))
    const previous=new Vector3().setFromMatrixPosition(ascariBoards.get(number-1))
    assert.ok(current.distanceTo(previous)>24&&current.distanceTo(previous)<80)
  }
  stats.visibleBatches=0
  assert.equal(new Set(standBatches.map(mesh=>mesh.name)).size,5)
  assert.ok(standBatches.length<=26)
  assert.equal(beams.length,8)
  stats.startTracking=0;stats.nearHandrail=Infinity;stats.startTilt=0
  const origin=course.get(0)
  for(const rig of cameras){
    const center=new Vector3().setFromMatrixPosition(rig),relative=center.clone().sub(origin)
    const along=relative.x*origin.rz-relative.z*origin.rx,across=relative.x*origin.rx+relative.z*origin.rz
    if(Math.abs(along)>60||across>-13||across< -28)continue
    const front=new Vector3(1,0,0).transformDirection(rig)
    const side=new Vector3(0,0,1).transformDirection(rig)
    const rail=startRails.filter(part=>center.distanceTo(new Vector3().setFromMatrixPosition(part))<2)
    assert.equal(rail.length,2)
    const top=Math.max(...rail.map(part=>part.elements[13]+part.elements[5]/2))
    for(const lead of [-27,0,27])for(const lane of [-3,0,3]){
      const sample=course.get(Math.round((along+lead)/course.step))
      const target=new Vector3(sample.x+sample.rx*lane,roadHeight(sample,lane,course.track.width+5.52)+.68,sample.z+sample.rz*lane)
      const axle=center.clone();axle.y-=cameraAxle
      const delta=target.clone().sub(axle)
      const yaw=Math.atan2(delta.dot(side),delta.dot(front))
      assert.ok(Math.abs(yaw)<1.26)
      const pitch=Math.atan2(delta.y,Math.hypot(delta.x,delta.z))-Math.asin(cameraAxle/delta.length())
      stats.startTilt=Math.max(stats.startTilt,-pitch)
      assert.ok(-pitch<.51,`Requested pitch ${pitch}`)
      const forward=delta.clone().setY(0).normalize()
      const lens=axle.clone().addScaledVector(forward,-cameraAxle*Math.sin(pitch))
      lens.y+=cameraAxle*Math.cos(pitch)
      delta.copy(target).sub(lens)
      const lateral=new Vector3().setFromMatrixPosition(rail[0]).sub(lens).dot(front)
      stats.nearHandrail=Math.min(stats.nearHandrail,lens.y+delta.y*lateral/delta.dot(front)-top)
      cast.far=delta.length();cast.set(lens,delta.normalize());hits.length=0
      cast.intersectObjects(meshFences,false,hits)
      assert.equal(hits.length,0,`Start camera at ${along}, lead ${lead}, lane ${lane}`)
      stats.startTracking++
    }
  }
  assert.equal(stats.startTracking,settings.quality>.8?27:0)
  if(settings.quality>.8)assert.ok(stats.nearHandrail>.16)
  else delete stats.nearHandrail
  stats.pitViews=0;stats.pitTilt=0
  const fascia=scene.getObjectByName('monza-garage-fascia').geometry.attributes.position
  stats.pitLabels=0;stats.pitLabelMargin=Infinity
  for(let start=0;start<fascia.count;start+=4){
    const first=new Vector3().fromBufferAttribute(fascia,start),last=new Vector3().fromBufferAttribute(fascia,start+1)
    if(Math.abs(first.distanceTo(last)-2.076)>.002)continue
    const center=first.clone().lerp(last,.5).sub(origin)
    const along=center.x*origin.rz-center.z*origin.rx
    for(const lead of [-23,-12,0])for(const lane of [-3,0,3])for(const fraction of [0,.5,1]){
      const sample=course.get(Math.round((along+lead)/course.step))
      const eye=new Vector3(sample.x+sample.rx*lane,roadHeight(sample,lane,course.track.width+5.52)+.72,sample.z+sample.rz*lane)
      const delta=first.clone().lerp(last,fraction).sub(eye)
      cast.far=delta.length();cast.set(eye,delta.normalize());hits.length=0
      cast.intersectObjects(meshFences,false,hits)
      assert.ok(hits.length,`Pit label at ${along} / ${lead} / ${lane} / ${fraction}`)
      const {point,object,face}=hits[0],vertices=object.geometry.attributes.position
      const corners=[face.a,face.b,face.c].map(index=>new Vector3().fromBufferAttribute(vertices,index))
      const bottom=corners.sort((first,last)=>first.y-last.y)[0]
      const other=corners.find(vertex=>Math.hypot(vertex.x-bottom.x,vertex.z-bottom.z)>.01)
      const edge=other.clone().sub(bottom)
      if(edge.y>2)edge.y-=2.73
      const fractionAlong=((point.x-bottom.x)*edge.x+(point.z-bottom.z)*edge.z)/(edge.x**2+edge.z**2)
      stats.pitLabelMargin=Math.min(stats.pitLabelMargin,point.y-bottom.y-edge.y*fractionAlong)
      stats.pitLabels++
    }
  }
  assert.equal(stats.pitLabels,135)
  assert.ok(stats.pitLabelMargin>.01)
  for(const rig of cameras){
    const center=new Vector3().setFromMatrixPosition(rig),relative=center.clone().sub(origin)
    const along=relative.x*origin.rz-relative.z*origin.rx,across=relative.x*origin.rx+relative.z*origin.rz
    if(Math.abs(along)>152||Math.abs(across-course.track.width-6.578)>.01)continue
    const forward=new Vector3(1,0,0).transformDirection(rig)
    const lateral=new Vector3(0,0,1).transformDirection(rig)
    const axle=center.clone();axle.y-=cameraAxle
    for(const lead of [-22,0,22])for(const lane of [-3,0,3]){
      const sample=course.get(Math.round((along+lead)/course.step))
      const target=new Vector3(sample.x+sample.rx*lane,roadHeight(sample,lane,course.track.width+5.52)+.68,sample.z+sample.rz*lane)
      const delta=target.clone().sub(axle),reach=Math.hypot(delta.x,delta.z)
      const pan=Math.atan2(delta.dot(lateral),delta.dot(forward))
      const pitch=Math.atan2(delta.y,reach)-Math.asin(cameraAxle/delta.length())
      stats.pitTilt=Math.max(stats.pitTilt,-pitch)
      const lens=axle.clone().addScaledVector(delta.clone().setY(0).normalize(),-cameraAxle*Math.sin(pitch))
      lens.y+=cameraAxle*Math.cos(pitch)
      delta.copy(target).sub(lens)
      cast.far=delta.length();cast.set(lens,delta.normalize());hits.length=0
      cast.intersectObjects(meshFences,false,hits)
      assert.equal(hits.length,0,`Pit rig ${along} / ${lead} / ${lane}`)
      assert.ok(Math.abs(pan)<1.26&&-pitch<.51,`Pit rig pan ${pan} tilt ${pitch}`)
      stats.pitViews++
    }
  }
  assert.equal(stats.pitViews,settings.quality>.8?27:0)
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
        else assert.fail(`Fence hit at ${closest}, offset ${offset}, lane ${lane}`)
        stats.trackingSamples++
      }
      const fence=rails.filter(rail=>distance(rail)<3)
      assert.equal(fence.length,4)
      const top=Math.max(...fence.map(rail=>rail.elements[13]+.5*rail.elements[5]))
      for(let sample=0;sample<=16;sample++){
        const tilt=-.51+.70*sample/16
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
  if(cameraBounds){
    for(const pan of [-1.26,-.64,0,.64,1.26])for(const tilt of [-.51,-.083,.19]){
      const vertical=new Vector3(0,1,0),lateral=new Vector3(0,0,1)
      for(let index=0;index<cameraVertices.count;index++){
        root.fromBufferAttribute(cameraVertices,index).addScaledVector(vertical,cameraAxle)
        root.applyAxisAngle(lateral,tilt).applyAxisAngle(vertical,-pan).addScaledVector(vertical,-cameraAxle)
        assert.ok(cameraBounds.containsPoint(root))
        stats.sweepSamples++
      }
    }
  }
  assert.equal(stats.cameraDecks,settings.quality>.8?3:0)
  if(settings.quality>.8)assert.ok(stats.cameraClearance>.15&&Number.isFinite(stats.cameraClearance),`Camera clearance ${stats.cameraClearance}`)
  else delete stats.cameraClearance
  assert.ok(stats.visibleBatches<stats.batches)
  visit(course.track.length-231)
  assert.equal(timingTower.count,timingTower.instanceMatrix.count)
  const towerPanels=scene.getObjectByName('monza-tower-cladding')
  let releasedCladding=0
  stats.towerPanels=towerPanels?.count??0
  assert.equal(stats.towerPanels,settings.quality>.8?42:0)
  if(towerPanels){
    const {map,bumpMap,roughness}=towerPanels.material
    assert.equal(map,bumpMap)
    assert.equal(roughness,settings.wet?.32:.61)
    assert.deepEqual([map.image.width,map.image.height],[256,320])
    map.addEventListener('dispose',()=>releasedCladding++)
    const panels=[],positions=towerPanels.geometry.attributes.position
    assert.ok(towerPanels.visible)
    for(let serial=0;serial<towerPanels.count;serial++){
      towerPanels.getMatrixAt(serial,matrix);matrix.premultiply(towerFloor)
      const normal=new Vector3(0,0,1).transformDirection(matrix)
      assert.ok(normal.dot(root.setFromMatrixPosition(matrix))>.32)
      const bounds=new Box3()
      for(let vertex=0;vertex<positions.count;vertex++)bounds.expandByPoint(root.fromBufferAttribute(positions,vertex).applyMatrix4(matrix))
      assert.ok(!panels.some(other=>other.intersectsBox(bounds)))
      assert.ok(bounds.min.y>.5||bounds.max.y<-.5)
      panels.push(bounds)
    }
    assert.equal(panels.filter(bounds=>bounds.min.y>.5).length,24)
  }
  visit(course.track.length-101)
  assert.equal(timingTower.count,timingTower.instanceMatrix.count)
  if(towerPanels)assert.ok(towerPanels.visible)
  visit(0)
  if(towerPanels)assert.ok(!towerPanels.visible)
  stats.towerTrim=timingTower.instanceMatrix.count-timingTower.count
  assert.equal(stats.towerTrim,settings.quality>.8?380:0)
  visit(course.track.length-101)
  assert.equal(timingTower.instanceMatrix.count-timingTower.count,stats.towerTrim)
  if(towerPanels)assert.ok(!towerPanels.visible)
  for(const station of [1611,4389]){
    const flights=scene.getObjectByName(`monza-stairs-${station}`),bridge=scene.getObjectByName(`monza-bridge-${station}`)
    visit(station-86)
    const closeCount=flights.count
    assert.equal(bridge.count,bridge.instanceMatrix.count)
    visit(station-144)
    assert.equal(bridge.count,bridge.instanceMatrix.count)
    visit(station-260)
    assert.ok(flights.count>0)
    assert.equal(bridge.instanceMatrix.count-bridge.count,settings.quality>.8?152:0)
    stats.hiddenTreads+=closeCount-flights.count
    visit(station-144)
    assert.equal(bridge.instanceMatrix.count-bridge.count,settings.quality>.8?152:0)
    visit(station-120)
    assert.equal(flights.count,closeCount)
    assert.equal(bridge.count,bridge.instanceMatrix.count)
  }
  assert.equal(stats.antiSlip,stats.treads)
  assert.equal(stats.hiddenTreads,stats.treads+stats.antiSlip)
  assert.equal(stats.bridgeLights,settings.quality>.8?10:0)
  assert.deepEqual([stats.grilleBars,stats.gutterBrackets,stats.drainSleeves],settings.quality>.8?[70,68,8]:[0,0,0])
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
  assert.equal(crewMaterials.size,settings.quality>.8?1:0)
  assert.equal(jacketAssets.size,settings.quality>.8?3:0)
  stats.jackets=jackets.reduce((count,{mesh})=>count+mesh.count,0)
  assert.equal(stats.jackets,crewTiers.reduce((count,{mesh})=>count+mesh.count,0))
  stats.boots=boots.reduce((count,{mesh})=>count+mesh.count,0)
  assert.equal(stats.boots,2*stats.jackets)
  assert.equal(zippers.length,stats.jackets);assert.equal(backPatches.length,stats.jackets)
  for(const {mesh} of jackets)for(let index=0;index<mesh.count;index++){
    mesh.getMatrixAt(index,matrix);matrix.invert()
    for(const [parts,depth,rise] of [[zippers,.142,.098],[backPatches,.14,.143]]){
      const matching=parts.filter(part=>{
        root.setFromMatrixPosition(part).applyMatrix4(matrix)
        return Math.abs(Math.abs(root.x)*.292-depth)<.0001&&Math.abs(root.y*.578-rise)<.0001&&Math.abs(root.z*.474)<.0001
      })
      assert.equal(matching.length,1)
    }
  }
  for(const asset of jacketAssets){
    asset.addEventListener('dispose',()=>releasedJackets.add(asset))
    if(!asset.isBufferGeometry)continue
    const {position,normal,color}=asset.attributes
    assert.equal(asset.index.count/3,asset.userData.distant?388:52)
    assert.equal(position.count,color.count)
    for(let vertex=0;vertex<position.count;vertex++){
      const point=root.fromBufferAttribute(position,vertex)
      assert.ok(Math.hypot(point.x,point.z)<.53&&Math.abs(point.y)<=.5)
      const outward=new Vector3().fromBufferAttribute(normal,vertex)
      assert.ok(Math.abs(outward.length()-1)<.0001)
      assert.ok(point.x*outward.x+point.z*outward.z>0)
    }
  }
  stats.crewBounds=0;stats.proxyBounds=0
  for(const near of crewModels)for(const geometry of [near,near.userData.proxy]){
    const yawAxis=new Vector3(0,1,0),pitchAxis=new Vector3(0,0,1)
    const {uniformTint,color,position}=geometry.attributes
    assert.equal(uniformTint.count,position.count)
    assert.equal(color.count,position.count)
    assert.equal(new Set(uniformTint.array).size,2)
    assert.ok(new Set(color.array).size>=8)
    if(geometry!==near)assert.equal(geometry.index.count/3,80)
    for(const yaw of [-.82,-.26,0,.26,.82])for(const pitch of [-.145,0,.373]){
      for(let index=0;index<geometry.attributes.position.count;index++){
        root.fromBufferAttribute(geometry.attributes.position,index)
        root.y+=.095;root.applyAxisAngle(pitchAxis,pitch);root.y-=.095
        root.applyAxisAngle(yawAxis,-yaw)
        assert.ok(geometry.boundingSphere.containsPoint(root))
        if(geometry===near)stats.crewBounds++
        else stats.proxyBounds++
      }
    }
  }
  for(const material of crewMaterials){
    const source={...ShaderLib.lambert,uniforms:{}}
    material.onBeforeCompile(source)
    assert.equal(material.defines.MONZA_CREW,1)
    assert.equal(source.uniforms.raceField,raceField)
    assert.equal(source.uniforms.raceEntries,raceEntries)
    assert.ok(source.vertexShader.includes('attention=mix(attention,turn,passing*response)'))
    assert.ok(source.vertexShader.includes('interest=mix(interest,focus,passing*response)'))
  }
  for(const {mesh,near} of spectatorTiers){
    assert.equal(near.index.count/3,nearTier)
    assert.equal(mesh.material.defines?.MONZA_ROWS===1,settings.quality>.8)
    const source={...ShaderLib.lambert,uniforms:{}}
    mesh.material.onBeforeCompile(source)
    assert.ok(source.vertexShader.includes('float chest=')&&source.fragmentShader.includes('diffuseColor.rgb*=rowColor'))
    if(settings.quality>.8){
      assert.ok(source.vertexShader.includes('terraceSeed=rowHash'))
      assert.ok(source.fragmentShader.includes('shirt*printFade'))
      assert.ok(source.fragmentShader.includes('floor(vMapUv.x*20.0)'))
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
  const closeCrew=new Set(),farCrew=new Set()
  const closeJackets=new Set(),farJackets=new Set()
  const uniforms=[...jackets,...boots]
  stats.peakUniformFaces=0;stats.peakUniformBatches=0;stats.activeUniformFaces=0;stats.fullUniformFaces=0
  const wearTiles=scene.children.filter(mesh=>mesh.name.startsWith('monza-kerb-wear-'))
  const closeWear=new Set(),farWear=new Set()
  stats.wearTiles=wearTiles.length;stats.peakMarkings=0
  stats.wearTriangles=wearTiles.reduce((sum,tile)=>sum+tile.geometry.drawRange.count/3,0)
  assert.equal(stats.wearTriangles,2*(stats.grooves+stats.wearBands+stats.shoulderMarks))
  let cursor=roadMarkings.drawRange.count
  for(const tile of wearTiles){
    assert.equal(tile.geometry.attributes.position,marksGeometry.position)
    assert.equal(tile.geometry.index,roadMarkings.index)
    const {start,count}=tile.geometry.drawRange
    assert.equal(start,cursor)
    cursor+=count
    for(const index of tile.geometry.index.array.subarray(start,cursor))assert.ok(tile.geometry.boundingSphere.containsPoint(root.fromBufferAttribute(marksGeometry.position,index)))
  }
  if(wearTiles.length)assert.equal(cursor,roadMarkings.index.count)
  const closeParts=[...brackets,...louvres,...hutLadders,...hutRungs,...hutSigns]
  const fenceParts=[...fenceCaps,...fenceCollars]
  stats.fenceClips=fenceParts.length;stats.fencePeak=0
  stats.trimTotal=closeParts.length;stats.trimPeak=0
  for(let station=0;station<course.track.length;station+=72){
    visit(station)
    for(const {mesh,near,material} of crewTiers){
      assert.equal(mesh.material,material)
      if(mesh.geometry===near)closeCrew.add(mesh)
      else{
        assert.equal(mesh.geometry,near.userData.proxy)
        farCrew.add(mesh)
      }
    }
    let uniformFaces=0,uniformBatches=0
    for(const {mesh,near,far} of uniforms){
      if(mesh.geometry===near)closeJackets.add(mesh)
      else{assert.equal(mesh.geometry,far);farJackets.add(mesh)}
      if(!mesh.visible)continue
      uniformFaces+=mesh.count*mesh.geometry.index.count/3
      stats.fullUniformFaces+=mesh.count*near.index.count/3
      uniformBatches++
    }
    stats.activeUniformFaces+=uniformFaces
    stats.peakUniformFaces=Math.max(stats.peakUniformFaces,uniformFaces)
    stats.peakUniformBatches=Math.max(stats.peakUniformBatches,uniformBatches)
    let activeTriangles=0
    for(const tile of wearTiles){
      if(tile.visible){closeWear.add(tile);activeTriangles+=tile.geometry.drawRange.count/3}
      else farWear.add(tile)
    }
    stats.peakMarkings=Math.max(stats.peakMarkings,activeTriangles)
    for(const [rung,rail] of mountedRungs)assert.equal(rung(),rail())
    for(const [panel,mark] of mountedNumbers)assert.equal(panel(),mark())
    let trims=0
    for(const clamp of closeParts){
      if(displayParts.get(clamp)()){visibleClips.add(clamp);trims++}
      else hiddenClips.add(clamp)
    }
    stats.trimPeak=Math.max(trims,stats.trimPeak)
    let fittings=0
    for(const clip of fenceParts){
      if(displayParts.get(clip)()){visibleClips.add(clip);fittings++}
      else hiddenClips.add(clip)
    }
    stats.fencePeak=Math.max(stats.fencePeak,fittings)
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
  stats.crewBatches=crewTiers.length
  assert.equal(closeCrew.size,crewTiers.length)
  assert.equal(farCrew.size,crewTiers.length)
  assert.equal(closeJackets.size,jackets.length+boots.length)
  assert.equal(farJackets.size,jackets.length+boots.length)
  if(uniforms.length)assert.ok(stats.activeUniformFaces<stats.fullUniformFaces*.35)
  assert.equal(closeWear.size,wearTiles.length)
  assert.equal(farWear.size,wearTiles.length)
  if(settings.quality>.8)assert.ok(stats.peakMarkings<stats.wearTriangles/2)
  assert.equal(distantRows.size,spectatorTiers.length)
  assert.equal(visibleClips.size,closeParts.length+fenceParts.length)
  assert.equal(hiddenClips.size,closeParts.length+fenceParts.length)
  console.log(stats)
  assert.equal(stats.trackingSamples,settings.quality>.8?27:0)
  assert.ok(stats.bannerBatches<=4&&(!banners.length||stats.bannerBatches>0))
  assert.equal(stats.observers,settings.quality>.8?4:0)
  assert.ok(stats.groundingGap<.001)
  assert.equal(stats.clearOfFence,stats.trackingSamples)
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
  assert.equal(releasedCladding,settings.quality>.8?1:0)
  assert.equal(disposed,settings.quality>.8)
  assert.equal(filmReleased,settings.quality>.8&&settings.wet)
  assert.equal(crowdModels.size,releasedModels.size)
  assert.equal(crowdModels.size,releasedFar.size)
  assert.equal(jacketAssets.size,releasedJackets.size)
}
if(process.argv.includes('--monza')||process.argv.includes('--spa-pits')){
  const {surroundings}=await import('../scenery.js'),{Drive}=await import('../drive.js')
  const spa=process.argv.includes('--spa-pits')
  const course=route(tracks.find(track=>track.id===(spa?'BE':'IT'))),scene=new Scene(),width=course.track.width
  const settings={quality:process.argv.includes('--low')?.8:process.argv.includes('--medium')?1.35:2,wet:process.argv.includes('--wet')}
  scene.fog=new FogExp2(0x9bb0c2,.00217)
  const offset=(point,east,rise)=>{
    const span=point.width??width,across=Math.abs(east)<=width?east*span/width:east+Math.sign(east)*(span-width)
    return [point.x+across*point.rx,roadHeight(point,across,width+5.52)+rise,point.z+across*point.rz]
  }
  surroundings(scene,course,offset,width+5.52,settings)
  const gantryStation=spa?36:66,gantry=course.get(Math.round(gantryStation/course.step))
  const wires=[],clamps=[],ladders=[[],[]],pads=[],size=new Vector3()
  const stats={...settings,gutters:0,lights:0,maxGap:0,near:0,far:0}
  const seams=[[],[],[],[]],start=course.get(0),hillWires=[],hillClamps=[]
  const turnbuckles=[],locknuts=[]
  const cableBatches=new Map()
  const apronPanels=[],channelEdges=[],channelBars=[]
  let stripBounds,entryRun
  const bootSoles=[]
  const rooftop=[],awning=[],airUnits=[],feet=[],plinths=[],bases=[],poles=[],tripodPads=[]
  const cabins=[],collars=[],cabinRoofs=[]
  const panels=[],valleys=[],apices=[],anchors=[],shackles=[],stays=[]
  const landings=[],treads=[],seating=[],benches=[],platformFeet=[],boothFloors=[],stairsRungs=[],stairsRails=[]
  const pressPlinths=[],cameraSlabs=[]
  const chairBases=[],chairPosts=[],chairSeats=[],deskSupports=[],deskTops=[],deskScreens=[],deskMounts=[],deskSills=[]
  const pressSeats=[]
  const spareGroups=new Map(),spares=[],storage=[],crates=[]
  const rackPosts=[],rackPads=[],drawers=[],cabinets=[],garageSlabs=[]
  const worktops=[],backs=[],braces=[],toolRails=[],hooks=[],keyboards=[],screenFeet=[],lampClamps=[]
  const coolingFans=[],coolingScreens=[],tyreBases=[],rollingTyres=[]
  const ducts=[],blowerFeet=[],lightFeet=[],lightPosts=[],lightBridges=[]
  const fanLeads=[],fanOutlets=[],fanPlugs=[],fanGlands=[]
  const stackedRubber=[],pallets=[],toolCasters=[],toolChests=[],drawerFronts=[],forks=[]
  const telemetryPads=[],telemetryKeys=[],telemetryShades=[],telemetryBases=[]
  const overhead=[],arms=[],plates=[],crossbars=[],sockets=[],hoses=[]
  const tyreResources=new Set(),disposedTyres=new Set()
  const pitFeeds=new Map(),releasedFeeds=new Set()
  const pitDisplays=[],pitHousings=[],hoods=[],panelSupports=[],panelBraces=[]
  const pitBroadcast=[],pitSupports=[],pitAnchors=[],pitRoofs=[]
  const teamBoards=[]
  const ceilingPanels=[],stripBacks=[],indoorStrips=[],gatewayRails=[],gatewayStrips=[]
  const garageBraces=[],braceEnds=[],braceHeads=[],dividers=[],jambs=[],shutterRails=[],guideStrips=[]
  const handrails=[],walkPosts=[],walkFeet=[],walkFloors=[],walkLids=[],walkLamps=[],walkLights=[]
  const suiteGlass=new Set(),pitMaps=new Set(),panes=[]
  const telemetryMaps=new Set()
  const mullions=[],fins=[],fasciaRails=[]
  const balconies=[],balustrades=[],balconyPosts=[],balconyPlates=[]
  const endRails=[],endPosts=[],endPlates=[]
  const balconyGuests=[]
  const trolleyGroups=new Map(),trolleyRims=[],trolleyNuts=[]
  const glazing=[],sideGlass=[],glassClips=[],podiumPads=[],caps=[]
  const towerPads=[],towerAnchors=[],towerCollars=[],towerStays=[],towerWindows=[],towerBars=[]
  let towerRoof,towerCamera
  let pitBoardMap,pitBoardPanel
  const bridgeBoxes=[],armClips=[],armBars=[]
  let stairPlatform
  const endWalls=[],portals=[],endWindows=[],endVents=[],shades=[],mainWalls=[],ceiling=[]
  const windows=[],shutters=[],handles=[],rubberSeals=[],thresholds=[]
  const pitGroups=[[],[]]
  const lenses=[],visors=[],signals=[],blooms=[]
  const lampRims=[],lampCollars=[],lampFaces=[],lampStays=[],lampPosts=[],lampSinks=[]
  const lampStraps=[],lampArms=[],lampCabinets=[],lampDecks=[],lampHinges=[]
  const sensorBoxes=[],sensorCaps=[],conduits=[],leadClips=[],timingCases=[],timingEdges=[]
  const timingScreens=[]
  const towerScreens=[]
  if(spa){stats.posts=0;stats.platforms=0;stats.hillGap=0}
  const station=point=>(point.x-start.x)*start.rz-(point.z-start.z)*start.rx
  const sample=layer=>{
    const rear=new Vector3(0,0,.5).applyMatrix4(matrix),front=new Vector3(0,0,-.5).applyMatrix4(matrix)
    seams[layer].push({rear,front,station:station(rear)})
  }
  scene.traverse(mesh=>{
    if(mesh.geometry?.name==='monza-balcony'){
      const soles=[],vertices=mesh.geometry.attributes.position
      for(let index=0;index<vertices.count;index++)if(vertices.getY(index)===0)soles.push(new Vector3().fromBufferAttribute(vertices,index))
      assert.ok(soles.length>=12&&soles.length%12===0)
      for(let index=0;index<mesh.count;index++){
        mesh.getMatrixAt(index,matrix)
        balconyGuests.push({row:mesh.geometry,base:matrix.clone(),soles})
      }
    }
    if(mesh.geometry?.name==='monza-start-lights'){
      signals.push(mesh)
      for(let serial=0;serial<mesh.count;serial++){
        mesh.getMatrixAt(serial,matrix)
        lenses.push(new Vector3().setFromMatrixPosition(matrix))
      }
    }
    if(mesh.geometry?.name==='monza-start-visors')visors.push(mesh)
    if(mesh.material?.name==='monza-start-glow')blooms.push(mesh)
    if(mesh.material?.name==='start-timing-panels')timingScreens.push(mesh)
    if(mesh.material?.name==='timing-pylon')towerScreens.push(mesh)
    if(mesh.geometry?.name==='monza-start-rims'||mesh.geometry?.name==='monza-start-collars'){
      const parts=mesh.geometry.name==='monza-start-rims'?lampRims:lampCollars
      for(let index=0;index<mesh.count;index++){
        mesh.getMatrixAt(index,matrix)
        parts.push(matrix.clone())
      }
    }
    if(mesh.material?.name==='monza-tool-drawers'){
      assert.equal(mesh.material.map,mesh.material.emissiveMap)
      assert.deepEqual([mesh.material.map.image.width,mesh.material.map.image.height],[288,384])
      for(let serial=0;serial<mesh.count;serial++){
        mesh.getMatrixAt(serial,matrix)
        drawers.push(matrix.clone())
      }
    }
    if(mesh.material?.name==='monza-telemetry-keys'){
      assert.equal(mesh.material.map,mesh.material.bumpMap)
      assert.deepEqual([mesh.material.map.image.width,mesh.material.map.image.height],[512,192])
      for(let serial=0;serial<mesh.count;serial++){
        mesh.getMatrixAt(serial,matrix)
        telemetryKeys.push(matrix.clone())
      }
    }
    if(mesh.material?.name==='garage-telemetry')telemetryMaps.add(mesh.material.map)
    if(mesh.material?.name==='monza-pit-board'){
      pitBoardMap=mesh.material.map;pitBoardPanel=new Matrix4();mesh.getMatrixAt(0,pitBoardPanel)
    }
    if(mesh.material?.name?.startsWith('monza-monitor-')){
      const {map,name}=mesh.material
      if(!pitFeeds.has(name)){
        pitFeeds.set(name,map)
        map.addEventListener('dispose',()=>releasedFeeds.add(map))
      }
      assert.equal(pitFeeds.get(name),map)
      stats.monitorCount=(stats.monitorCount??0)+mesh.count
    }
    if(!spa&&mesh.isInstancedMesh&&mesh.geometry.type==='PlaneGeometry'&&mesh.material.map){
      for(let serial=0;serial<mesh.count;serial++){
        mesh.getMatrixAt(serial,matrix);size.setFromMatrixScale(matrix)
        if(Math.abs(size.x-1.52)<.0001&&Math.abs(size.y-.627)<.0001){
          pitDisplays.push(matrix.clone());pitMaps.add(mesh.material.map)
        }
      }
    }
    if(mesh.name==='monza-press-chairs')pressSeats.push(mesh)
    if(mesh.geometry?.userData.pitTyre){
      tyreResources.add(mesh.geometry)
      tyreResources.add(mesh.geometry.userData.pitTyre)
      if(settings.quality>.8){
        assert.equal(mesh.material.name,spa?'pit-rubber':'monza-pit-rubber')
        assert.equal(mesh.material.map,mesh.material.bumpMap)
        assert.deepEqual([mesh.material.map.image.width,mesh.material.map.image.height],[1024,256])
        assert.equal(mesh.material.roughness,settings.wet?.52:.86)
        tyreResources.add(mesh.material);tyreResources.add(mesh.material.map)
        for(const geometry of [mesh.geometry,mesh.geometry.userData.pitTyre]){
          const {position,uv}=geometry.attributes
          const profileSize=geometry.parameters.points.length
          for(let index=0;index<uv.count;index++){
            const lateral=uv.getY(index)
            assert.ok(lateral>0&&lateral<1)
            if(index%profileSize===profileSize-1){
              assert.equal(lateral,uv.getY(index-1))
              continue
            }
            assert.ok(position.getY(index)*(lateral-.5)>0)
            if(Math.hypot(position.getX(index),position.getZ(index))>.359)assert.ok(Math.abs(lateral-.5)<.25)
          }
        }
      }
    }
    if(mesh.geometry?.name==='monza-cooling-rotor')coolingFans.push(mesh)
    if(mesh.geometry?.name==='monza-cooling-duct'){
      const {position}=mesh.geometry.attributes
      assert.equal(mesh.geometry.index.count/3,432)
      for(let index=0;index<position.count;index++){
        root.fromBufferAttribute(position,index)
        assert.ok(Math.hypot(root.x,root.z)>.375&&Math.hypot(root.x,root.z)<.419)
      }
      for(let serial=0;serial<mesh.count;serial++){
        mesh.getMatrixAt(serial,matrix)
        ducts.push(matrix.clone())
      }
    }
    if(mesh.name.startsWith('monza-trolley-')){
      if(!trolleyGroups.has(mesh.name))trolleyGroups.set(mesh.name,[])
      trolleyGroups.get(mesh.name).push(mesh)
      for(let index=0;index<mesh.count;index++){
        mesh.getMatrixAt(index,matrix);size.setFromMatrixScale(matrix)
        if(mesh.geometry.name==='monza-trolley-rim')trolleyRims.push(matrix.clone())
        if(mesh.geometry.type==='CylinderGeometry'&&Math.abs(size.x-.014)<.0001&&Math.abs(size.y-.021)<.0001)trolleyNuts.push(new Vector3().setFromMatrixPosition(matrix))
      }
    }
    if(mesh.geometry?.name==='monza-tyre-near'&&!mesh.name.startsWith('monza-spares-')){
      for(let serial=0;serial<mesh.count;serial++){
        mesh.getMatrixAt(serial,matrix)
        if(Math.abs(matrix.elements[6])>.98)rollingTyres.push(new Vector3().setFromMatrixPosition(matrix))
        else if(matrix.elements[5]>.98)stackedRubber.push(matrix.clone())
      }
    }
    if(mesh.name.startsWith('monza-spares-')){
      if(!spareGroups.has(mesh.name))spareGroups.set(mesh.name,[])
      spareGroups.get(mesh.name).push(mesh)
      if(mesh.geometry.name==='monza-tyre-near'){
        assert.equal(mesh.geometry.index.count/3,784)
        assert.equal(mesh.geometry.userData.pitTyre.index.count/3,168)
        for(let index=0;index<mesh.count;index++){
          mesh.getMatrixAt(index,matrix)
          spares.push(new Vector3(0,0,0).applyMatrix4(matrix))
        }
      }
    }
    if(mesh.isInstancedMesh&&mesh.material.name==='monza-podium-glass'){
      assert.equal(mesh.material.opacity,settings.wet?.31:.24)
      const group=mesh.geometry.type==='PlaneGeometry'?glazing:sideGlass
      for(let serial=0;serial<mesh.count;serial++){
        mesh.getMatrixAt(serial,matrix)
        group.push(matrix.clone())
      }
    }
    if(mesh.geometry?.name==='monza-work-boot'){
      for(let serial=0;serial<mesh.count;serial++){
        mesh.getMatrixAt(serial,matrix)
        bootSoles.push({frame:matrix.clone(),near:mesh.geometry,far:mesh.geometry.userData.distant})
      }
    }
    if(mesh.isInstancedMesh&&mesh.material.userData.apron&&!spa){
      const shader={...ShaderLib.standard,uniforms:{}}
      mesh.material.onBeforeCompile(shader)
      assert.deepEqual([mesh.material.map.image.width,mesh.material.map.image.height],[1024,1024])
      assert.equal(mesh.material.bumpMap,mesh.material.map)
      assert.ok(shader.vertexShader.includes('gl_InstanceID==9?0.0:0.5'))
      assert.ok(shader.vertexShader.includes('vBumpMapUv.y=vMapUv.y'))
      assert.equal(Boolean(shader.uniforms.apronClock),settings.wet)
      assert.equal(Boolean(shader.uniforms.apronWind),settings.wet)
      if(settings.wet){
        const speed=Math.hypot(rainfallWind.east,rainfallWind.south)||1
        assert.deepEqual(shader.uniforms.apronWind.value.toArray(),[rainfallWind.east/speed,rainfallWind.south/speed])
        assert.ok(shader.fragmentShader.includes('apronWind*life*0.065'))
      }
      const mirrors=settings.wet&&settings.quality>.8
      assert.equal(shader.fragmentShader.includes('(vRoughnessMapUv.y-1.0)'),mirrors)
      assert.equal(shader.fragmentShader.includes('reflect(-apronEye,filmNormal)'),mirrors)
      assert.equal(shader.vertexShader.includes('apronFrame[0]'),mirrors)
      stripBounds=shader.uniforms.entryStrip?.value
      entryRun=shader.uniforms.entryRun?.value
      assert.equal(Boolean(entryRun),mirrors)
      assert.equal(Boolean(stripBounds),mirrors)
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
        if(Math.abs(size.x-.102)<.0001&&Math.abs(size.y-.067)<.0001)lightFeet.push(new Vector3(0,-.5,0).applyMatrix4(matrix))
        if(Math.abs(size.x-.07)<.0001&&Math.abs(size.y-1.94)<.0001)lightPosts.push(new Vector3(0,.5,0).applyMatrix4(matrix))
        if(Math.abs(size.x-.169)<.0001&&Math.abs(size.y-.078)<.0001)toolCasters.push(matrix.clone())
        if(Math.abs(size.x-.034)<.0001&&size.y>.1&&size.y<.16)hoses.push(matrix.clone())
        if(Math.abs(size.x-.146)<.0001&&Math.abs(size.y-Math.hypot(3.381,.99))<.0001)garageBraces.push(matrix.clone())
        if(Math.abs(size.x-.019)<.0001&&size.y<.24&&mesh.geometry.parameters.radialSegments===5)fanLeads.push(matrix.clone())
        if(Math.abs(size.x-.032)<.0001&&Math.abs(size.y-.021)<.0001)caps.push(new Vector3(0,-.5,0).applyMatrix4(matrix))
        if(Math.abs(size.x-16.12)<.0001&&Math.abs(size.y-.62)<.0001)towerRoof=matrix.clone()
        if(matrix.elements[13]>26){
          if(Math.abs(size.x-.051)<.0001&&size.y>7)towerStays.push(matrix.clone())
          if(Math.abs(size.x-.268)<.0001&&Math.abs(size.y-.157)<.0001)towerCollars.push(matrix.clone())
        }
        if(Math.abs(size.x-.075)<.0001&&size.y>2.9&&size.y<3.9&&matrix.elements[13]>14)towerBars.push(matrix.clone())
        if(Math.abs(size.x-.095)<.0001&&Math.abs(size.y-5.71)<.0001)poles.push(new Vector3(0,-.5,0).applyMatrix4(matrix))
        if(Math.abs(size.x-.075)<.0001&&size.y>7&&new Vector3(0,-.5,0).applyMatrix4(matrix).y>16)stays.push(matrix.clone())
      }
    }
    if(!mesh.isInstancedMesh||mesh.geometry.type!=='BoxGeometry')return
    if(mesh.name==='monza-pit-entry')pitGroups[0].push(mesh)
    if(mesh.name==='monza-pit-exit')pitGroups[1].push(mesh)
    const cableParts={wires:[],clamps:[],sleeves:[],nuts:[]}
    for(let serial=0;serial<mesh.count;serial++){
      mesh.getMatrixAt(serial,matrix)
      size.setFromMatrixScale(matrix)
      if((Math.abs(size.x-.019)<.0001||Math.abs(size.x-.021)<.0001)&&Math.abs(size.y-.022)<.0001&&size.z>2){
        cableBatches.set(mesh,cableParts)
        cableParts.wires.push(serial)
      }
      if(Math.abs(size.x-.019)<.0001&&Math.abs(size.y-.022)<.0001&&size.z>2){
        wires.push({mesh,serial,first:new Vector3(0,0,.5).applyMatrix4(matrix),last:new Vector3(0,0,-.5).applyMatrix4(matrix)})
      }
      if(Math.abs(size.x-.068)<.0001&&Math.abs(size.y-.112)<.0001&&Math.abs(size.z-.232)<.0001)clamps.push(new Vector3().setFromMatrixPosition(matrix))
      if(Math.abs(size.x-.053)<.0001&&Math.abs(size.y-.058)<.0001&&Math.abs(size.z-.383)<.0001)turnbuckles.push(matrix.clone())
      if(Math.abs(size.x-.076)<.0001&&Math.abs(size.y-.081)<.0001&&Math.abs(size.z-.057)<.0001)locknuts.push(matrix.clone())
      if(Math.abs(size.y-.112)<.0001&&Math.abs(size.z-.232)<.0001)cableParts.clamps.push(serial)
      if(Math.abs(size.y-.058)<.0001&&Math.abs(size.z-.383)<.0001)cableParts.sleeves.push(serial)
      if(Math.abs(size.y-.081)<.0001&&Math.abs(size.z-.057)<.0001)cableParts.nuts.push(serial)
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
      if(size.x>2&&Math.abs(size.y-.21)<.0001&&Math.abs(size.z-12)<.02&&root.y>10)panels.push(matrix.clone())
      if(Math.abs(size.x-.388)<.0001&&Math.abs(size.y-.128)<.0001&&size.z>10)valleys.push(matrix.clone())
      if(Math.abs(size.x-.522)<.0001&&Math.abs(size.y-.389)<.0001)apices.push(matrix.clone())
      if(Math.abs(size.x-.47)<.0001&&Math.abs(size.y-.089)<.0001)anchors.push(matrix.clone())
      if(Math.abs(size.x-.198)<.0001&&Math.abs(size.y-.263)<.0001)shackles.push(matrix.clone())
      if(Math.abs(size.x-3.717)<.0001&&Math.abs(size.y-.38)<.0001)landings.push(matrix.clone())
      if(Math.abs(size.x-.483)<.0001&&Math.abs(size.y-.254)<.0001)treads.push(matrix.clone())
      if(Math.abs(size.x-.942)<.0001&&Math.abs(size.y-.53)<.0001)seating.push(matrix.clone())
      if(Math.abs(size.x-.363)<.0001&&Math.abs(size.y-.072)<.0001)benches.push(matrix.clone())
      if(Math.abs(size.x-1.966)<.0001&&Math.abs(size.y-.218)<.0001)stairPlatform=matrix.clone()
      if(Math.abs(size.x-.134)<.0001&&Math.abs(size.y-2.078)<.0001)platformFeet.push(matrix.clone())
      if(Math.abs(size.x-.088)<.0001&&Math.abs(size.y-.043)<.0001&&Math.abs(size.z-.762)<.0001)stairsRungs.push(matrix.clone())
      if(Math.abs(size.x-.068)<.0001&&Math.abs(size.y-3.006)<.0001)stairsRails.push(matrix.clone())
      if(Math.abs(size.x-10.72)<.0001&&Math.abs(size.y-.49)<.0001&&root.y<11)boothFloors.push(matrix.clone())
      if(Math.abs(size.x-1.314)<.0001&&Math.abs(size.y-.376)<.0001)pressPlinths.push(matrix.clone())
      if(Math.abs(size.x-.478)<.0001&&Math.abs(size.y-.044)<.0001&&Math.abs(size.z-.488)<.0001)chairBases.push(matrix.clone())
      if(Math.abs(size.x-.113)<.0001&&Math.abs(size.y-.752)<.0001&&Math.abs(size.z-.112)<.0001)chairPosts.push(matrix.clone())
      if(Math.abs(size.x-.469)<.0001&&Math.abs(size.y-.11)<.0001&&Math.abs(size.z-.503)<.0001)chairSeats.push(matrix.clone())
      if(Math.abs(size.x-.182)<.0001&&Math.abs(size.y-1.082)<.0001&&Math.abs(size.z-.096)<.0001)deskSupports.push(matrix.clone())
      if(Math.abs(size.x-.529)<.0001&&Math.abs(size.y-.107)<.0001)deskTops.push(matrix.clone())
      if(Math.abs(size.x-.096)<.0001&&Math.abs(size.y-.437)<.0001&&Math.abs(size.z-.748)<.0001)deskScreens.push(matrix.clone())
      if(Math.abs(size.x-.086)<.0001&&Math.abs(size.y-.11)<.0001&&Math.abs(size.z-.105)<.0001)deskMounts.push(matrix.clone())
      if(Math.abs(size.x-.119)<.0001&&Math.abs(size.y-.146)<.0001&&size.z>1.9)deskSills.push(matrix.clone())
      if(Math.abs(size.x-1.82)<.0001&&Math.abs(size.y-.089)<.0001&&Math.abs(size.z-.862)<.0001)storage.push(matrix.clone())
      if(Math.abs(size.x-.076)<.0001&&Math.abs(size.y-2.108)<.0001)rackPosts.push(matrix.clone())
      if(Math.abs(size.x-.123)<.0001&&Math.abs(size.y-.037)<.0001&&Math.abs(size.z-.116)<.0001)rackPads.push(matrix.clone())
      if(Math.abs(size.x-2.22)<.0001&&Math.abs(size.y-1.139)<.0001)cabinets.push(matrix.clone())
      if(Math.abs(size.x-6.05)<.0001&&Math.abs(size.y-.12)<.0001&&size.z>12)garageSlabs.push(matrix.clone())
      if(Math.abs(size.x-.711)<.0001&&Math.abs(size.y-.571)<.0001&&Math.abs(size.z-.64)<.0001)crates.push(matrix.clone())
      if(Math.abs(size.x-2.27)<.0001&&Math.abs(size.y-.062)<.0001&&Math.abs(size.z-.91)<.0001)worktops.push(matrix.clone())
      if(Math.abs(size.x-1.46)<.0001&&Math.abs(size.y-.91)<.0001&&Math.abs(size.z-.12)<.0001)backs.push(matrix.clone())
      if(Math.abs(size.x-.078)<.0001&&Math.abs(size.y-1.151)<.0001)braces.push(matrix.clone())
      if(Math.abs(size.x-1.178)<.0001&&Math.abs(size.y-.075)<.0001)toolRails.push(matrix.clone())
      if(Math.abs(size.x-.082)<.0001&&Math.abs(size.y-.104)<.0001&&Math.abs(size.z-.061)<.0001)hooks.push(matrix.clone())
      if(Math.abs(size.x-.172)<.0001&&Math.abs(size.y-.037)<.0001&&Math.abs(size.z-.436)<.0001)keyboards.push(matrix.clone())
      if(Math.abs(size.x-.36)<.0001&&Math.abs(size.y-.063)<.0001&&Math.abs(size.z-.48)<.0001)screenFeet.push(matrix.clone())
      if(Math.abs(size.x-.091)<.0001&&Math.abs(size.y-.117)<.0001&&Math.abs(size.z-.123)<.0001)lampClamps.push(matrix.clone())
      if(Math.abs(size.x-.84)<.0001&&Math.abs(size.y-.084)<.0001&&Math.abs(size.z-1.77)<.0001)tyreBases.push(matrix.clone())
      if(Math.abs(size.x-.014)<.0001&&Math.abs(size.z-.012)<.0001&&size.y>.2)coolingScreens.push(matrix.clone())
      if(Math.abs(size.x-.593)<.0001&&Math.abs(size.y-.079)<.0001)blowerFeet.push(new Vector3(0,-.5,0).applyMatrix4(matrix))
      if(Math.abs(size.x-.091)<.0001&&Math.abs(size.y-.182)<.0001)fanOutlets.push(matrix.clone())
      if(Math.abs(size.x-.091)<.0001&&Math.abs(size.y-.078)<.0001)fanPlugs.push(matrix.clone())
      if(Math.abs(size.x-.094)<.0001&&Math.abs(size.y-.083)<.0001)fanGlands.push(matrix.clone())
      if(Math.abs(size.x-.071)<.0001&&Math.abs(size.y-.062)<.0001&&Math.abs(size.z-.857)<.0001)lightBridges.push(matrix.clone())
      if(Math.abs(size.x-.94)<.0001&&Math.abs(size.y-1.205)<.0001&&Math.abs(size.z-1.73)<.0001)toolChests.push(matrix.clone())
      if(Math.abs(size.x-.216)<.0001&&Math.abs(size.y-.038)<.0001&&Math.abs(size.z-.568)<.0001)telemetryPads.push(matrix.clone())
      if(Math.abs(size.x-.308)<.0001&&Math.abs(size.y-.035)<.0001&&Math.abs(size.z-1.207)<.0001)telemetryShades.push(matrix.clone())
      if(Math.abs(size.x-1.05)<.0001&&Math.abs(size.y-.13)<.0001&&Math.abs(size.z-1.86)<.0001)telemetryBases.push(matrix.clone())
      if(Math.abs(size.x-.87)<.0001&&Math.abs(size.y-.094)<.0001&&Math.abs(size.z-.87)<.0001)pallets.push(matrix.clone())
      if(Math.abs(size.x-.024)<.0001&&Math.abs(size.y-.174)<.0001&&Math.abs(size.z-1.611)<.0001)drawerFronts.push(matrix.clone())
      if(Math.abs(size.x-.067)<.0001&&Math.abs(size.y-.134)<.0001&&Math.abs(size.z-.016)<.0001)forks.push(matrix.clone())
      if(Math.abs(size.x-5.49)<.0001&&Math.abs(size.y-.19)<.0001)overhead.push(matrix.clone())
      if(Math.abs(size.x-.192)<.0001&&Math.abs(size.y-.86)<.0001)arms.push(matrix.clone())
      if(Math.abs(size.x-.49)<.0001&&Math.abs(size.y-.072)<.0001&&Math.abs(size.z-.536)<.0001)plates.push(matrix.clone())
      if(Math.abs(size.x-.141)<.0001&&Math.abs(size.y-.106)<.0001&&Math.abs(size.z-1.235)<.0001)crossbars.push(matrix.clone())
      if(Math.abs(size.x-.094)<.0001&&Math.abs(size.y-.21)<.0001&&Math.abs(size.z-.11)<.0001)sockets.push(matrix.clone())
      if(Math.abs(size.x-.21)<.0001&&Math.abs(size.y-.73)<.0001&&Math.abs(size.z-1.71)<.0001)pitHousings.push(matrix.clone())
      if(Math.abs(size.x-.231)<.0001&&Math.abs(size.y-.055)<.0001&&Math.abs(size.z-1.779)<.0001)hoods.push(matrix.clone())
      if(Math.abs(size.x-.188)<.0001&&Math.abs(size.y-.718)<.0001&&Math.abs(size.z-.046)<.0001)hoods.push(matrix.clone())
      if(Math.abs(size.x-.112)<.0001&&Math.abs(size.y-.097)<.0001&&Math.abs(size.z-6.021)<.0001)panelSupports.push(matrix.clone())
      if(Math.abs(size.x-.304)<.0001&&Math.abs(size.y-.172)<.0001&&Math.abs(size.z-.121)<.0001)panelBraces.push(matrix.clone())
      if(Math.abs(size.x-1.279)<.0001&&Math.abs(size.y-.105)<.0001)pitBroadcast.push(matrix.clone())
      if(Math.abs(size.x-.091)<.0001&&Math.abs(size.y-1.028)<.0001)pitSupports.push(matrix.clone())
      if(Math.abs(size.x-.192)<.0001&&Math.abs(size.y-.048)<.0001&&Math.abs(size.z-.201)<.0001)pitAnchors.push(matrix.clone())
      if(Math.abs(size.x-2.24)<.0001&&Math.abs(size.y-.26)<.0001&&Math.abs(size.z-6.92)<.0001)pitRoofs.push(matrix.clone())
      if(Math.abs(size.x-.08)<.0001&&Math.abs(size.y-.763)<.0001&&Math.abs(size.z-2.155)<.0001)teamBoards.push(matrix.clone())
      if(Math.abs(size.x-6.32)<.0001&&Math.abs(size.y-.1)<.0001&&size.z>12)ceilingPanels.push(matrix.clone())
      if(Math.abs(size.x-1.11)<.0001&&Math.abs(size.y-3.19)<.0001&&size.z>12){
        suiteGlass.add(mesh.material)
        panes.push(matrix.clone())
      }
      if(Math.abs(size.x-.144)<.0001&&Math.abs(size.y-3.33)<.0001&&Math.abs(size.z-.086)<.0001)mullions.push(matrix.clone())
      if(Math.abs(size.x-.081)<.0001&&Math.abs(size.y-2.24)<.0001&&Math.abs(size.z-.047)<.0001)fins.push(matrix.clone())
      if(Math.abs(size.x-.184)<.0001&&Math.abs(size.y-.079)<.0001&&size.z>12)fasciaRails.push(matrix.clone())
      if(Math.abs(size.x-2.58)<.0001&&Math.abs(size.y-.14)<.0001&&size.z>12)balconies.push(matrix.clone())
      if(Math.abs(size.x-.074)<.0001&&Math.abs(size.y-.064)<.0001&&size.z>12)balustrades.push(matrix.clone())
      if(Math.abs(size.x-.059)<.0001&&Math.abs(size.y-1.026)<.0001&&Math.abs(size.z-.064)<.0001)balconyPosts.push(matrix.clone())
      if(Math.abs(size.x-.147)<.0001&&Math.abs(size.y-.04)<.0001&&Math.abs(size.z-.162)<.0001)balconyPlates.push(matrix.clone())
      if(size.x>2&&size.x<2.4&&Math.abs(size.y-.064)<.0001&&Math.abs(size.z-.061)<.0001)endRails.push(matrix.clone())
      if(Math.abs(size.x-.069)<.0001&&Math.abs(size.y-1.026)<.0001&&Math.abs(size.z-.053)<.0001)endPosts.push(matrix.clone())
      if(Math.abs(size.x-.158)<.0001&&Math.abs(size.y-.04)<.0001&&Math.abs(size.z-.113)<.0001)endPlates.push(matrix.clone())
      if(Math.abs(size.x-.226)<.0001&&Math.abs(size.y-.048)<.0001&&size.z>3.5)stripBacks.push(matrix.clone())
      if(Math.abs(size.x-.18)<.0001&&Math.abs(size.y-(settings.quality>.8?.048:.08))<.0001&&size.z>3.5&&size.z<3.7)indoorStrips.push(matrix.clone())
      if(Math.abs(size.x-.215)<.0001&&Math.abs(size.y-.049)<.0001&&size.z>3.8)gatewayRails.push(matrix.clone())
      if(Math.abs(size.x-.181)<.0001&&Math.abs(size.y-.251)<.0001)braceEnds.push(matrix.clone())
      if(Math.abs(size.x-.273)<.0001&&Math.abs(size.y-.134)<.0001)braceHeads.push(matrix.clone())
      if(Math.abs(size.x-.27)<.0001&&Math.abs(size.y-4.57)<.0001&&Math.abs(size.z-.185)<.0001)jambs.push(matrix.clone())
      if(Math.abs(size.x-.114)<.0001&&Math.abs(size.y-3.227)<.0001)shutterRails.push(matrix.clone())
      if(Math.abs(size.x-.044)<.0001&&Math.abs(size.y-3.227)<.0001)guideStrips.push(matrix.clone())
      if(Math.abs(size.x-11.26)<.0001&&Math.abs(size.y-.068)<.0001)handrails.push(matrix.clone())
      if(Math.abs(size.x-.067)<.0001&&Math.abs(size.y-1.01)<.0001&&Math.abs(size.z-.069)<.0001)walkPosts.push(matrix.clone())
      if(Math.abs(size.x-.146)<.0001&&Math.abs(size.z-.141)<.0001)walkFeet.push(matrix.clone())
      if(Math.abs(size.x-6.93)<.0001&&Math.abs(size.y-.121)<.0001)walkFloors.push(matrix.clone())
      if(Math.abs(size.x-6.9)<.0001&&Math.abs(size.y-.1)<.0001&&size.z>4)walkLids.push(matrix.clone())
      if(Math.abs(size.x-.29)<.0001&&Math.abs(size.y-.12)<.0001&&size.z>2.6&&size.z<2.62)walkLamps.push(matrix.clone())
      if(Math.abs(size.x-.227)<.0001&&Math.abs(size.y-.051)<.0001&&size.z>2.46&&size.z<2.48)walkLights.push(matrix.clone())
      if(mesh.material.name==='monza-garage-divider'){
        assert.equal(mesh.material.emissiveMap,mesh.material.map)
        assert.equal(mesh.material.map.image.width,768)
        dividers.push(matrix.clone())
      }
      if(Math.abs(size.x-.14)<.0001&&Math.abs(size.y-.047)<.0001&&size.z>3.8)gatewayStrips.push(matrix.clone())
      if(Math.abs(size.x-.127)<.0001&&Math.abs(size.y-.057)<.0001&&Math.abs(size.z-.048)<.0001)glassClips.push(matrix.clone())
      if(Math.abs(size.x-1.247)<.0001&&Math.abs(size.y-.216)<.0001)podiumPads.push(matrix.clone())
      if(Math.abs(size.x-.087)<.0001&&Math.abs(size.y-3.26)<.0001)towerWindows.push(matrix.clone())
      if(root.y>26){
        if(Math.abs(size.x-.659)<.0001&&Math.abs(size.y-.184)<.0001)towerPads.push(matrix.clone())
        if(Math.abs(size.x-2.258)<.0001&&Math.abs(size.y-.122)<.0001)towerPads.push(matrix.clone())
        if(Math.abs(size.x-.457)<.0001&&Math.abs(size.y-.186)<.0001)towerPads.push(matrix.clone())
        if(Math.abs(size.x-.391)<.0001&&Math.abs(size.y-.132)<.0001)towerPads.push(matrix.clone())
        if(Math.abs(size.x-.112)<.0001&&Math.abs(size.y-.192)<.0001)towerAnchors.push(matrix.clone())
        if(Math.abs(size.x-1.27)<.0001&&Math.abs(size.z-1.317)<.0001)towerCamera=matrix.clone()
      }
      if(Math.abs(size.x-1.375)<.0001&&Math.abs(size.y-.07)<.0001||Math.abs(size.x-1.262)<.0001&&Math.abs(size.y-.148)<.0001)cameraSlabs.push(matrix.clone())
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
      if(Math.abs(size.x-.112)<.0001&&Math.abs(size.y-.173)<.0001&&Math.abs(size.z-.148)<.0001)armClips.push(matrix.clone())
      if(Math.abs(size.x-.83)<.0001&&Math.abs(size.y-.058)<.0001&&Math.abs(size.z-.071)<.0001)armBars.push(matrix.clone())
      if(root.distanceTo(gantry)>20)continue
      if(Math.abs(size.x-.69)<.0001&&Math.abs(size.y-1.11)<.0001&&Math.abs(size.z-.49)<.0001)sensorBoxes.push(matrix.clone())
      if(Math.abs(size.x-.737)<.0001&&Math.abs(size.y-.072)<.0001) sensorCaps.push(matrix.clone())
      if(Math.abs(size.x-5.06)<.0001&&Math.abs(size.y-.036)<.0001)conduits.push(matrix.clone())
      if(Math.abs(size.x-.036)<.0001&&Math.abs(size.y-.203)<.0001)leadClips.push(matrix.clone())
      if(Math.abs(size.x-5.44)<.0001&&Math.abs(size.y-1.42)<.0001)timingCases.push(matrix.clone())
      if(Math.abs(size.x-.092)<.0001&&Math.abs(size.y-1.39)<.0001)timingEdges.push(matrix.clone())
      if(Math.abs(size.x-.066)<.0001&&Math.abs(size.y-.33)<.0001&&Math.abs(size.z-.072)<.0001)lampStraps.push(matrix.clone())
      if(Math.abs(size.x-.074)<.0001&&Math.abs(size.y-.053)<.0001&&Math.abs(size.z-.281)<.0001)lampArms.push(matrix.clone())
      if(Math.abs(size.x-.733)<.0001&&Math.abs(size.y-1.46)<.0001)lampCabinets.push(matrix.clone())
      if(Math.abs(size.z-1.91)<.0001&&Math.abs(size.y-.074)<.0001)lampDecks.push(matrix.clone())
      if(Math.abs(size.x-.053)<.0001&&Math.abs(size.y-.171)<.0001&&Math.abs(size.z-.016)<.0001)lampHinges.push(matrix.clone())
      if(Math.abs(size.x-.682)<.0001&&Math.abs(size.y-1.364)<.0001)lampFaces.push(matrix.clone())
      if(Math.abs(size.x-.089)<.0001&&Math.abs(size.y-.074)<.0001&&Math.abs(size.z-.148)<.0001)lampStays.push(matrix.clone())
      if(Math.abs(size.x-.081)<.0001&&Math.abs(size.y-1.4)<.0001)lampPosts.push(matrix.clone())
      if(Math.abs(size.x-.53)<.0001&&Math.abs(size.y-.45)<.0001)lampSinks.push(matrix.clone())
      if(root.y<5&&Math.abs(station(root)-gantryStation)<2&&size.y>.4)bridgeBoxes.push(matrix.clone().invert())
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
  assert.equal(tyreResources.size,settings.quality>.8?4:2)
  for(const resource of tyreResources)resource.addEventListener('dispose',()=>disposedTyres.add(resource))
  if(!spa){
    assert.equal(lenses.length,10)
    assert.equal(signals.length,1)
    assert.equal(blooms.length,1)
    assert.equal(blooms[0].count,10)
    assert.equal(visors.reduce((count,mesh)=>count+mesh.count,0),10)
    const cast=new Raycaster()
    const checkLamp=(center,eye)=>{
      const direction=center.clone().add(new Vector3(.007,.004,0)).sub(eye)
      cast.far=direction.length()+.0001
      cast.set(eye,direction.normalize())
      assert.ok(cast.intersectObjects(signals,false).length>0,`Start disc ${center.toArray()} from ${eye.toArray()}`)
      assert.equal(cast.intersectObjects(visors,false).length,0)
      return direction
    }
    stats.startViews=0
    for(const point of [-100,-60,-30,0,12])for(const line of [-4,0,4])for(const center of lenses){
      const sample=course.get(Math.round(point/course.step))
      checkLamp(center,new Vector3(...offset(sample,line,.94)))
      stats.startViews++
    }
    const race=new Drive(course,cars[0],{...settings,race:true})
    stats.gridViews=0;stats.maxLampElevation=0
    for(const [index,driver] of [race,...race.rivals].entries()){
      const slot=startingSlot(course,index-1),{road,side}=driver
      assert.equal(driver===race?driver.progress:driver.distance,slot.distance)
      assert.equal(side,slot.side)
      const eye=new Vector3(road.x+side*road.rx,road.y-road.bank*side+.72,road.z+side*road.rz)
      for(const center of lenses){
        assert.ok(station(center)-station(eye)>23)
        const sight=checkLamp(center,eye)
        stats.maxLampElevation=Math.max(stats.maxLampElevation,Math.asin(sight.y)*180/Math.PI)
        stats.gridViews++
      }
    }
    assert.equal(stats.gridViews,60)
    assert.ok(stats.maxLampElevation<15)
    assert.deepEqual(seams.map(layer=>layer.length),[20,20,16,4])
    assert.ok(bridgeBoxes.length>5)
    const unitCube=new Box3(new Vector3(-.5,-.5,-.5),new Vector3(.5,.5,.5))
    const direction=new Vector3(0,0,1).transformDirection(pitBoardPanel)
    stats.boardViews=0;stats.boardAngle=0
    for(const distance of [18,31,50,75,120,178])for(const lane of [-4,0,4]){
      const sample=course.get(Math.round((gantryStation+21-distance)/course.step))
      const eye=new Vector3(...offset(sample,lane,.94))
      for(const across of [-.44,0,.44])for(const row of [-.34,0,.34]){
        const target=new Vector3(across,row,0).applyMatrix4(pitBoardPanel)
        const toward=eye.clone().sub(target).normalize()
        stats.boardAngle=Math.max(stats.boardAngle,direction.angleTo(toward)*180/Math.PI)
        const view=new Ray(target,toward)
        for(const inverse of bridgeBoxes){
          const hit=view.clone().applyMatrix4(inverse).intersectBox(unitCube,root)
          if(hit)assert.ok(hit.applyMatrix4(inverse.clone().invert()).distanceTo(target)>eye.distanceTo(target))
        }
        stats.boardViews++
      }
    }
    assert.ok(stats.boardAngle<25)
    assert.equal(apronPanels.length,20)
    assert.equal(channelBars.length,settings.quality>.8?320:0)
    assert.equal(channelEdges.length,settings.quality>.8?40:0)
    stats.maxFasciaGap=0;stats.maxApronGap=0;stats.maxDrainError=0
    for(const layer of seams){
      layer.sort((first,last)=>first.station-last.station)
      for(let index=1;index<layer.length;index++)stats.maxFasciaGap=Math.max(stats.maxFasciaGap,layer[index].rear.distanceTo(layer[index-1].front))
    }
    const order=panel=>station(new Vector3().setFromMatrixPosition(panel))
    const crossing=apronPanels[9]
    if(entryRun){
      assert.equal(Math.round(entryRun.x/(entryRun.z*3)),16)
      assert.ok(Math.abs(entryRun.x+entryRun.y-246.3)<.00001)
      assert.equal(Math.round(entryRun.y/(entryRun.w*3)),4)
      for(let serial=1;serial<apronPanels.length;serial++)assert.ok(order(apronPanels[serial])>order(apronPanels[serial-1]))
    }
    apronPanels.sort((first,last)=>order(first)-order(last))
    stats.mirroredLights=0;stats.lampGap=0
    for(const [index,panel] of apronPanels.entries()){
      if(index)for(const edge of [-.5,.5]){
        const previous=new Vector3(-.5,edge,0).applyMatrix4(apronPanels[index-1])
        const current=new Vector3(.5,edge,0).applyMatrix4(panel)
        stats.maxApronGap=Math.max(stats.maxApronGap,current.distanceTo(previous))
      }
      if(settings.quality<=.8)continue
      if(stripBounds){
        const span=new Vector3().setFromMatrixScale(panel)
        assert.ok(Math.abs(span.x/3-(index<16?entryRun.z:entryRun.w))<.001)
        for(const offset of [-1,0,1]){
          const center=new Vector3(offset/3,.5-stripBounds.x/span.y,stripBounds.y).applyMatrix4(panel)
          const lamp=gatewayStrips.find(strip=>new Vector3(0,-.5,0).applyMatrix4(strip).distanceTo(center)<.001)
          assert.ok(lamp)
          for(const side of [-1,1])for(const end of [-1,1]){
            const corner=new Vector3(side*.5,-.5,end*.5).applyMatrix4(lamp)
            const estimate=new Vector3(offset/3+end*(1/6-stripBounds.w/span.x),.5-(stripBounds.x-side*stripBounds.z)/span.y,stripBounds.y).applyMatrix4(panel)
            stats.lampGap=Math.max(stats.lampGap,corner.distanceTo(estimate))
          }
          stats.mirroredLights++
        }
      }
      for(let strip=-8;strip<8;strip++){
        const center=new Vector3(strip/16,.5-74.5/512,.003).applyMatrix4(panel)
        stats.maxDrainError=Math.max(stats.maxDrainError,Math.min(...channelBars.map(position=>position.distanceTo(center))))
      }
      for(const side of [-1,1]){
        const center=new Vector3(0,.5-74.5/512+side*.133/5.86,.002).applyMatrix4(panel)
        stats.maxDrainError=Math.max(stats.maxDrainError,Math.min(...channelEdges.map(edge=>root.setFromMatrixPosition(edge).distanceTo(center))))
      }
    }
    assert.equal(stats.mirroredLights,settings.wet&&settings.quality>.8?60:0)
    assert.ok(stats.lampGap<.001,JSON.stringify(stats))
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
    assert.deepEqual([lampRims.length,lampCollars.length,lampFaces.length,lampStays.length,lampPosts.length,lampSinks.length],[10,10,5,10,5,10])
    assert.deepEqual([lampCabinets.length,lampDecks.length],[5,2])
    assert.deepEqual([timingCases.length,timingEdges.length],[2,4])
    assert.equal(timingScreens.length,2)
    assert.equal(timingScreens[0].material,timingScreens[1].material)
    assert.equal(towerScreens.reduce((total,screen)=>total+screen.count,0),4)
    for(const edge of timingEdges)assert.ok(timingCases.some(panel=>inside(new Vector3(0,0,-.49).applyMatrix4(edge),panel)))
    assert.deepEqual([sensorBoxes.length,sensorCaps.length,conduits.length,leadClips.length],settings.quality>.8?[2,2,4,12]:[0,0,0,0])
    for(const cap of sensorCaps){
      assert.ok(sensorBoxes.some(sensor=>inside(new Vector3(0,-.49,0).applyMatrix4(cap),sensor)))
      assert.ok(lampDecks.some(deck=>inside(new Vector3(0,.49,0).applyMatrix4(cap),deck)))
    }
    for(const clip of leadClips){
      assert.ok(lampDecks.some(deck=>inside(new Vector3(0,.49,0).applyMatrix4(clip),deck)))
      for(const rise of [6.63,6.71])assert.ok(conduits.some(lead=>inside(new Vector3(0,(rise-6.702)/.203,0).applyMatrix4(clip),lead)))
    }
    assert.deepEqual([lampStraps.length,lampArms.length,lampHinges.length],settings.quality>.8?[10,10,10]:[0,0,0])
    for(const hinge of lampHinges)assert.ok(lampFaces.some(face=>inside(new Vector3(0,0,-.4).applyMatrix4(hinge),face)))
    for(const strap of lampStraps)assert.ok(lampDecks.some(deck=>inside(new Vector3(0,.5,0).applyMatrix4(strap),deck)))
    for(const arm of lampArms){
      assert.ok(lampStraps.some(strap=>inside(new Vector3(0,0,-.5).applyMatrix4(arm),strap)))
      assert.ok(lampCabinets.some(cabinet=>inside(new Vector3(0,0,.5).applyMatrix4(arm),cabinet)))
    }
    for(const stay of lampStays){
      assert.ok(lampSinks.some(sink=>inside(new Vector3(0,0,.5).applyMatrix4(stay),sink)))
      assert.ok(lampPosts.some(post=>inside(new Vector3(0,0,-.5).applyMatrix4(stay),post)))
    }
    const centers=lampRims.map(frame)
    for(const ring of lampCollars){
      const face=new Vector3(0,.011,0).applyMatrix4(ring)
      assert.ok(centers.some(center=>center.distanceTo(face)<.0001))
      assert.ok(lampFaces.some(plate=>inside(new Vector3(0,-.011,0).applyMatrix4(ring),plate)))
    }
    for(const mesh of visors)for(let index=0;index<mesh.count;index++){
      mesh.getMatrixAt(index,matrix)
      const mount=new Vector3(0,-.135,0).applyMatrix4(matrix)
      assert.ok(centers.some(center=>center.distanceTo(mount)<.0001))
    }
    assert.deepEqual([armClips.length,armBars.length],[2,2])
    for(const arm of armBars)assert.ok(armClips.some(clip=>inside(new Vector3(.334,0,0).applyMatrix4(arm),clip)))
    stats.canopyPanels=panels.length;stats.stays=stays.length;stats.valleyGap=0
    assert.deepEqual([panels.length,valleys.length],[90,18])
    assert.equal(stays.length,4*apices.length)
    assert.ok(stays.length>=28&&anchors.length===stays.length&&shackles.length===stays.length)
    for(const stay of stays){
      const tip=new Vector3(0,-.5,0).applyMatrix4(stay),shoe=new Vector3(0,.5,0).applyMatrix4(stay)
      assert.ok(apices.some(part=>inside(tip,part)))
      assert.ok(shackles.some(part=>inside(shoe,part)))
    }
    for(const pad of anchors){
      for(const edge of [-.48,.48])for(const end of [-.48,.48]){
        const contact=new Vector3(edge,-.5,end).applyMatrix4(pad)
        assert.ok(panels.some(panel=>onTop(contact,panel)))
      }
    }
    valleys.sort((first,last)=>order(first)-order(last))
    let joints=0
    for(let index=1;index<valleys.length;index++){
      const first=valleys[index-1],last=valleys[index]
      if(order(last)-order(first)>13)continue
      joints++
      stats.valleyGap=Math.max(stats.valleyGap,new Vector3(0,0,-.5).applyMatrix4(first).distanceTo(new Vector3(0,0,.5).applyMatrix4(last)))
    }
    assert.equal(joints,15)
    assert.ok(stats.valleyGap<.001)
    assert.deepEqual([treads.length,seating.length,landings.length,platformFeet.length,boothFloors.length],[104,72,8,4,8])
    assert.equal(benches.length,settings.quality>.8?72:0)
    for(const bench of benches)for(const end of [-.48,.48]){
      assert.ok(seating.some(tier=>onTop(new Vector3(0,-.5,end).applyMatrix4(bench),tier)))
    }
    for(const foot of platformFeet){
      assert.ok(landings.some(deck=>onTop(new Vector3(0,-.5,0).applyMatrix4(foot),deck)))
      assert.ok(inside(new Vector3(0,.5,0).applyMatrix4(foot),stairPlatform))
    }
    assert.deepEqual([stairsRails.length,stairsRungs.length],[2,7])
    for(const rung of stairsRungs)for(const end of [-.47,.47])assert.ok(stairsRails.some(rail=>inside(new Vector3(0,0,end).applyMatrix4(rung),rail)))
    stats.aisleClearance=Math.min(...treads.map(tread=>Math.abs(station(frame(tread))-station(frame(stairPlatform)))-Math.hypot(tread.elements[10],tread.elements[8])/2-1.384))
    assert.ok(stats.aisleClearance>.8)
    assert.deepEqual([pressPlinths.length,cameraSlabs.length],[2,3])
    assert.deepEqual([deskTops.length,deskSupports.length,deskMounts.length,deskScreens.length],[36,72,36,36])
    assert.deepEqual([chairBases.length,chairPosts.length,chairSeats.length],[36,36,36])
    assert.equal(deskSills.length,settings.quality>.8?48:0)
    for(const base of [...chairBases,...deskSupports])assert.ok(boothFloors.some(deck=>onTop(new Vector3(0,-.5,0).applyMatrix4(base),deck)))
    for(const post of chairPosts){
      assert.ok(chairBases.some(base=>onTop(new Vector3(0,-.5,0).applyMatrix4(post),base)))
      assert.ok(chairSeats.some(seat=>onTop(new Vector3(0,-.5,0).applyMatrix4(seat),post)))
    }
    for(const screen of deskMounts){
      assert.ok(deskTops.some(top=>inside(new Vector3(0,-.5,0).applyMatrix4(screen),top)))
      assert.ok(deskScreens.some(panel=>inside(new Vector3(0,.5,0).applyMatrix4(screen),panel)))
    }
    stats.commentators=chairSeats.length
    stats.spares=spares.length
    assert.ok(tyreBases.length>0)
    stats.carts=tyreBases.length
    assert.equal(trolleyRims.length,settings.quality>.8?tyreBases.length*2:0)
    assert.equal(trolleyNuts.length,trolleyRims.length*5)
    for(const rim of trolleyRims){
      const inverse=rim.clone().invert()
      assert.ok(rollingTyres.some(tyre=>{
        root.copy(tyre).applyMatrix4(inverse)
        return Math.abs(root.y+.1685)<.0001&&Math.hypot(root.x,root.z)<.001
      }))
      assert.equal(trolleyNuts.filter(nut=>{
        root.copy(nut).applyMatrix4(inverse)
        return Math.abs(root.y-.046)<.0001&&Math.abs(Math.hypot(root.x,root.z)-.043)<.0004
      }).length,5)
    }
    assert.equal(rollingTyres.length,tyreBases.length*4)
    for(const tyre of rollingTyres){
      tyre.y-=.36
      assert.ok(tyreBases.some(base=>onTop(tyre,base)))
    }
    stats.coolers=0
    for(const fan of coolingFans){
      const {position,normal}=fan.geometry.attributes
      assert.equal(position.count,270)
      assert.equal(fan.geometry.index.count/3,384)
      const shader={...ShaderLib.lambert,uniforms:{}}
      fan.material.onBeforeCompile(shader)
      assert.ok(shader.vertexShader.includes('rotor*transformed.yz'))
      for(let index=0;index<position.count;index++){
        root.fromBufferAttribute(position,index)
        assert.ok(root.x>-.02&&root.x<.02&&Math.hypot(root.y,root.z)<.365)
        assert.ok(fan.geometry.boundingSphere.containsPoint(root))
        assert.ok(Math.abs(root.fromBufferAttribute(normal,index).length()-1)<.0001)
      }
      for(let serial=0;serial<fan.count;serial++){
        fan.getMatrixAt(serial,matrix)
        const inverse=matrix.clone().invert()
        assert.equal(ducts.filter(duct=>{
          root.setFromMatrixPosition(duct).applyMatrix4(inverse)
          return Math.abs(root.x-.03)<.0001&&Math.hypot(root.y,root.z)<.0001
        }).length,1)
        assert.equal(coolingScreens.filter(grate=>{
          root.setFromMatrixPosition(grate).applyMatrix4(inverse)
          return Math.abs(root.x+.041)<.001&&Math.hypot(root.y,root.z)<.36
        }).length,11)
        stats.coolers++
      }
    }
    assert.equal(stats.coolers,settings.quality>.8?stats.carts:0)
    assert.equal(pitDisplays.length,15)
    stats.suites=panes.length*3
    assert.equal(stats.suites,120)
    assert.deepEqual([mullions.length,fins.length,fasciaRails.length],[322,322,40])
    assert.deepEqual([balconies.length,balustrades.length,balconyPosts.length,balconyPlates.length],[40,80,240,settings.quality>.8?240:0])
    stats.balconyGuests=0
    assert.equal(balconyGuests.length,settings.quality>.8?30:0)
    assert.equal(new Set(balconyGuests.map(guest=>guest.row)).size,settings.quality>.8?5:0)
    for(const {base,soles} of balconyGuests){
      const deck=balconies.find(floor=>onTop(frame(base),floor))
      assert.ok(deck)
      for(const sole of soles)assert.ok(onTop(sole.clone().applyMatrix4(base),deck))
      stats.balconyGuests+=soles.length/12
    }
    for(const part of [...balconyPosts,...balconyPlates])assert.ok(balconies.some(deck=>onTop(new Vector3(0,-.5,0).applyMatrix4(part),deck)))
    for(const post of balconyPosts){
      for(const rise of [.5,.5-.573/1.026])assert.ok(balustrades.some(rail=>inside(new Vector3(0,rise,0).applyMatrix4(post),rail)))
    }
    assert.deepEqual([endRails.length,endPosts.length,endPlates.length],[8,8,settings.quality>.8?8:0])
    for(const part of [...endPosts,...endPlates])assert.ok(balconies.some(deck=>onTop(new Vector3(0,-.5,0).applyMatrix4(part),deck)))
    for(const rail of endRails){
      assert.ok(balustrades.some(part=>inside(new Vector3(-.5,0,0).applyMatrix4(rail),part)))
      assert.ok(mullions.some(part=>inside(new Vector3(.5,0,0).applyMatrix4(rail),part)))
    }
    for(const post of endPosts){
      for(const rise of [.5,.5-.573/1.026])assert.ok(endRails.some(rail=>inside(new Vector3(.1,rise,0).applyMatrix4(post),rail)))
    }
    const paneBounds=panes.map(frame=>frame.clone().invert())
    const mullionBounds=mullions.map(frame=>frame.clone().invert())
    const embedded=(part,bounds,along)=>{
      assert.ok([-.31,.31].some(side=>{
        const surface=new Vector3(.5,along,side).applyMatrix4(part)
        return bounds.some(inverse=>{
          root.copy(surface).applyMatrix4(inverse)
          return root.x>-.5&&root.x<-.38&&Math.abs(root.y)<.5&&Math.abs(root.z)<.5
        })
      }))
    }
    for(const elevation of [-.39,0,.39]){
      for(const rib of mullions)embedded(rib,paneBounds,elevation)
      for(const fin of fins)embedded(fin,mullionBounds,elevation)
      for(const bar of fasciaRails)embedded(bar,paneBounds,elevation)
    }
    if(settings.quality>.8){
      const screens=new Set(),operators=new Set(),fract=value=>value-Math.floor(value)
      for(const [index,panel] of panes.entries()){
        const center=frame(panel),span=new Vector3().setFromMatrixColumn(panel,2),height=new Vector3().setFromMatrixColumn(panel,1)
        const ratio=height.length()*3/span.length()
        const normal=new Vector3().crossVectors(span.normalize(),height.normalize())
        const seed=fract(center.x*.183+center.y*.027+center.z*.117)
        for(const offset of [-12,0,12]){
          const road=course.get(Math.round((station(center)+offset)/course.step))
          const eye=new Vector3(road.x,road.y+.72,road.z)
          for(let across=0;across<72;across++)for(let up=0;up<32;up++){
            const side=(across+.5)/72,vertical=(up+.5)/32
            const ray=root.set(-.5,vertical-.5,side-.5).applyMatrix4(panel).sub(eye)
            const depth=-ray.dot(normal)
            assert.ok(depth>0&&depth/ray.length()>.16)
            const slope=ray.dot(span)*ratio/depth,rise=ray.dot(height)/depth
            const room=Math.floor(side*3),entry=fract(side*3),variant=fract(seed+room*.413)
            if(variant>.21&&Math.abs(entry+slope-.42-.16*variant)<.254&&Math.abs(vertical+rise-.57)<.163)screens.add(index*3+room)
            const seat=entry+.59*slope,person=fract(variant*17.4+Math.floor(seat*3)*.382)
            if(variant<.14||seat<0||seat>1||person<.29)continue
            const lateral=(fract(seat*3)-.5)/(3*ratio)-(person-.61)*.075
            if(Math.hypot(lateral/.038,(vertical+rise*.59-.419-.054*person)/.052)<1)operators.add(index*3+room)
          }
        }
      }
      stats.suiteScreens=screens.size;stats.suiteOperators=operators.size
      assert.ok(screens.size>50&&operators.size>50)
    }
    assert.equal(suiteGlass.size,1)
    for(const glass of suiteGlass){
      const shader={...ShaderLib.standard,uniforms:{}}
      glass.onBeforeCompile(shader)
      const scale=settings.wet?(settings.quality>=2?3:settings.quality>.8?2:1):1
      const {width,height,data}=glass.roughnessMap.image
      assert.deepEqual([width,height],[384*scale,96*scale])
      assert.equal(glass.bumpMap,scale>1?glass.roughnessMap:null)
      if(settings.wet){
        let dryCount=0,dryRoughness=0,dropCount=0,dropRoughness=0
        for(let row=0;row<height;row++)for(let column=0;column<width;column++){
          const index=4*(row*width+column)
          if(column%(scale*32)<2*scale||row<4*scale||row>=height-5*scale){
            assert.equal(data[index],0)
            assert.equal(data[index+1],253)
          }else if(data[index]>128){
            dropCount++;dropRoughness+=data[index+1]
          }else if(data[index]===0){
            dryCount++;dryRoughness+=data[index+1]
          }
        }
        assert.ok(dropCount>128*scale*scale&&dryCount>width*height/2)
        assert.ok(dropRoughness/dropCount<.75*dryRoughness/dryCount)
        stats.rainTexels=dropCount
      }
      assert.equal(glass.defines.MONZA_TELEMETRY===1,settings.quality>.8)
      if(settings.quality>.8){
        assert.ok(pitMaps.has(shader.uniforms.suiteMonitor.value))
        assert.ok(shader.fragmentShader.includes('texture2D(suiteMonitor'))
        assert.ok(shader.fragmentShader.includes('vec2 seat=entry+slope*0.59'))
        assert.ok(shader.fragmentShader.indexOf('vec2 seat=')<shader.fragmentShader.indexOf('vec2 desk='))
      }else assert.ok(!shader.uniforms.suiteMonitor)
    }
    const fascia=scene.getObjectByName('monza-garage-fascia')
    const atlas=fascia.material.map.image
    assert.deepEqual([atlas.width,atlas.height],settings.quality>=2?[4096,870]:settings.quality>.8?[3072,870]:[1280,600])
    assert.equal(fascia.material.map,fascia.material.emissiveMap)
    assert.equal(teamBoards.length,5)
    const {position:signVertices,uv:signUV}=fascia.geometry.attributes
    assert.equal(signVertices.count,180)
    stats.garageBraces=garageBraces.length;stats.dividers=dividers.length
    assert.deepEqual([garageBraces.length,braceEnds.length,braceHeads.length,dividers.length],[60,60,60,settings.quality>.8?60:0])
    for(const support of garageBraces){
      assert.ok(braceEnds.some(plate=>inside(new Vector3(0,-.5,0).applyMatrix4(support),plate)))
      assert.ok(braceHeads.some(plate=>inside(new Vector3(0,.5,0).applyMatrix4(support),plate)))
    }
    const alignments=[]
    const labels=[]
    let wallTiles=0
    for(let first=0;first<signVertices.count;first+=4){
      const left=root.fromBufferAttribute(signVertices,first).clone()
      const right=root.fromBufferAttribute(signVertices,first+1).clone()
      if(root.fromBufferAttribute(signVertices,first+2).y-left.y>3){
        if(settings.quality>.8){
          const leftUV=signUV.getX(first)*8,topUV=(1-signUV.getY(first+2))*atlas.height
          assert.ok(Math.abs(leftUV-(wallTiles%8+.002))<.0001)
          assert.ok(Math.abs(topUV-(481+130*Math.floor(wallTiles/8)))<.0001)
          assert.ok(Math.abs((signUV.getX(first+1)-signUV.getX(first))*8-.996*(wallTiles===9?2/3:1))<.0001)
        }
        wallTiles++
      }
      if(left.distanceTo(right)>12&&root.fromBufferAttribute(signVertices,first+2).y-left.y<1.3){
        for(const fraction of [1/3,2/3,1])alignments.push(left.clone().lerp(right,fraction))
      }
      if(Math.abs(left.distanceTo(right)-2.076)>.002)continue
      assert.ok(station(left)>station(right))
      const across=signUV.getX(first)*4,row=(1-signUV.getY(first))*atlas.height/(settings.quality>.8?96:120)
      assert.ok(Math.abs(across%1-.346)<.0001)
      assert.ok(Math.abs(row%1-61/(settings.quality>.8?64:192))<.0001)
      const garage=4*Math.floor(row)+Math.floor(across)
      labels.push(garage*3+2)
      const center=left.lerp(root.fromBufferAttribute(signVertices,first+3),.5)
      assert.equal(teamBoards.filter(frame=>{
        root.copy(center).applyMatrix4(frame.clone().invert())
        return Math.abs(root.x+.55)<.003&&Math.abs(root.y)<.001&&Math.abs(root.z)<.001
      }).length,1)
    }
    assert.equal(wallTiles,20)
    assert.equal(alignments.length,60)
    assert.equal(jambs.length,60)
    for(const plate of braceEnds){
      const axis=frame(plate)
      assert.equal(alignments.filter(point=>Math.abs(station(point)-station(axis))<.001).length,1)
      const connector=new Vector3(.49,0,0).applyMatrix4(plate)
      assert.equal(jambs.filter(column=>inside(connector,column)).length,1)
    }
    assert.deepEqual(labels,[11,20,38,47,56])
    assert.equal(ceilingPanels.length,20)
    stats.indoorStrips=indoorStrips.length;stats.entryStrips=gatewayStrips.length
    assert.equal(indoorStrips.length,177)
    assert.equal(stripBacks.length,settings.quality>.8?177:0)
    assert.equal(gatewayStrips.length,60)
    assert.equal(gatewayRails.length,60)
    const beneath=(light,panel)=>{
      const point=new Vector3(0,.5,0).applyMatrix4(light).applyMatrix4(panel.clone().invert())
      return Math.abs(point.x)<.5&&Math.abs(point.z)<.5&&Math.abs(point.y+.5)<.001
    }
    for(const strip of indoorStrips)assert.ok((stripBacks.length?stripBacks:ceilingPanels).some(panel=>beneath(strip,panel)))
    for(const strip of gatewayStrips)assert.ok(gatewayRails.some(panel=>beneath(strip,panel)))
    for(const backing of stripBacks)assert.ok(ceilingPanels.some(panel=>inside(new Vector3(0,.5,0).applyMatrix4(backing),panel)))
    stats.walkPosts=walkPosts.length
    assert.deepEqual([walkFloors.length,walkLids.length,walkLamps.length,walkLights.length],[1,1,4,4])
    assert.deepEqual([handrails.length,walkPosts.length,walkFeet.length],settings.quality>.8?[4,16,16]:[0,0,0])
    for(const support of walkPosts){
      assert.ok(walkFeet.some(foot=>onTop(new Vector3(0,-.5,0).applyMatrix4(support),foot)))
      for(const rise of [.55,1.03])assert.ok(handrails.some(rail=>inside(new Vector3(0,(rise-.57)/1.01,0).applyMatrix4(support),rail)))
    }
    for(const foot of walkFeet)assert.ok([...walkFloors,...garageSlabs].some(floor=>onTop(new Vector3(0,-.5,0).applyMatrix4(foot),floor)))
    for(const lamp of walkLamps){
      assert.ok(walkLights.some(light=>beneath(light,lamp)))
      assert.ok([...walkLids,...ceilingPanels].some(roof=>inside(new Vector3(0,.5,0).applyMatrix4(lamp),roof)))
    }
    assert.deepEqual([pitBroadcast.length,pitSupports.length,pitAnchors.length,pitRoofs.length],[3,12,12,5])
    for(const roof of pitBroadcast){
      assert.equal(tripodPads.filter(pad=>onTop(pad,roof)).length,settings.quality>.8?3:0)
      assert.equal(pitSupports.filter(support=>inside(new Vector3(0,.5,0).applyMatrix4(support),roof)).length,4)
    }
    for(const mount of pitAnchors){
      assert.ok(pitRoofs.some(roof=>onTop(new Vector3(0,-.5,0).applyMatrix4(mount),roof)))
      assert.equal(pitSupports.filter(support=>inside(new Vector3(0,-.5,0).applyMatrix4(support),mount)).length,1)
    }
    assert.equal(pitHousings.length,15)
    assert.equal(hoods.length,settings.quality>.8?45:0)
    assert.equal(panelSupports.length,5)
    assert.equal(panelBraces.length,20)
    for(const support of panelSupports){
      assert.equal(panelBraces.filter(part=>inside(new Vector3(.23,0,0).applyMatrix4(part),support)).length,4)
      assert.equal(pitHousings.filter(part=>inside(new Vector3(.46,0,0).applyMatrix4(part),support)).length,3)
    }
    stats.monitorSightlines=0
    const shadows=hoods.map(hood=>hood.clone().invert())
    for(const panel of pitDisplays){
      for(const [east,up] of [[0,0],[-.5,.5],[-.5,-.5],[.5,.5],[.5,-.5]]){
        const back=new Vector3(east,up,-.008).applyMatrix4(panel)
        assert.ok(pitHousings.some(part=>inside(back,part)))
        const eye=new Vector3(east,up,0).applyMatrix4(panel)
        const sight=new Ray(eye,new Vector3(0,0,1).transformDirection(panel))
        for(const inverse of shadows){
          const hit=sight.clone().applyMatrix4(inverse).intersectBox(unitCube,root)
          if(hit)assert.ok(hit.applyMatrix4(inverse.clone().invert()).distanceTo(eye)>.5)
        }
        stats.monitorSightlines++
      }
    }
    stats.ducts=ducts.length;stats.lightFeet=lightFeet.length
    assert.equal(ducts.length,stats.coolers)
    assert.equal(blowerFeet.length,2*stats.carts)
    assert.equal(lightFeet.length,3*stats.coolers)
    assert.equal(lightPosts.length,stats.coolers)
    for(const pole of lightPosts)assert.ok(lightBridges.some(bridge=>inside(pole,bridge)))
    for(const foot of [...blowerFeet,...lightFeet]){
      assert.ok(apronPanels.some(panel=>{
        root.copy(foot).applyMatrix4(panel.clone().invert())
        return Math.abs(root.x)<.5&&Math.abs(root.y)<.5&&Math.abs(root.z)<.0001
      }))
    }
    stats.chests=toolChests.length;stats.stack=stackedRubber.length;stats.casterError=0
    assert.ok(stats.chests>0)
    assert.equal(toolCasters.length,4*stats.chests)
    assert.equal(drawerFronts.length,settings.quality>.8?5*stats.chests:0)
    stats.controlPads=telemetryKeys.length
    for(const parts of [telemetryPads,telemetryKeys,telemetryShades])assert.equal(parts.length,settings.quality>.8?stats.chests:0)
    for(const pad of telemetryPads){
      const base=telemetryBases.find(part=>onTop(new Vector3(0,-.5,0).applyMatrix4(pad),part))
      assert.ok(base)
      const key=telemetryKeys.find(part=>frame(part).distanceTo(frame(pad))<.03)
      assert.ok(key)
      for(const side of [-.5,.5])for(const end of [-.5,.5]){
        const corner=new Vector3(side,end,0).applyMatrix4(key).applyMatrix4(pad.clone().invert())
        assert.ok(Math.abs(corner.x)<.5&&Math.abs(corner.z)<.5&&Math.abs((corner.y-.5)*.038-.002)<.0001)
      }
    }
    assert.equal(forks.length,settings.quality>.8?8*stats.chests:0)
    assert.equal(pallets.length,3)
    assert.equal(stats.stack,7*stats.chests+11)
    const apronLocal=apronPanels.map(panel=>panel.clone().invert())
    const onApron=point=>{
      for(const inverse of apronLocal){
        root.copy(point).applyMatrix4(inverse)
        if(Math.abs(root.x)<.5&&Math.abs(root.y)<.5)return root.z
      }
      return Infinity
    }
    stats.apronBoots=0;stats.shopBoots=0
    for(const {frame:shoe,near,far} of bootSoles){
      const center=frame(shoe),outside=Math.abs(onApron(center))<.5
      const floor=[...garageSlabs,...walkFloors].find(part=>onTop(center,part))
      if(!outside&&!floor)continue
      if(outside)stats.apronBoots++
      else stats.shopBoots++
      for(const geometry of [near,far]){
        const vertices=geometry.attributes.position
        for(let vertex=0;vertex<vertices.count&&vertices.getY(vertex)===0;vertex++){
          const point=new Vector3().fromBufferAttribute(vertices,vertex).applyMatrix4(shoe)
          assert.ok(outside?Math.abs(onApron(point))<.0001:onTop(point,floor))
        }
      }
    }
    assert.deepEqual([stats.apronBoots,stats.shopBoots],settings.quality>.8?[42,36]:[0,0])
    const leadEnds=fanLeads.flatMap(segment=>[-.5,.5].map(end=>new Vector3(0,end,0).applyMatrix4(segment)))
    stats.fanLeads=fanLeads.length
    assert.equal(fanLeads.length,16*stats.carts)
    for(const parts of [fanOutlets,fanGlands,fanPlugs])assert.equal(parts.length,stats.carts)
    for(const plug of fanPlugs)assert.ok(fanOutlets.some(outlet=>inside(new Vector3(.48,0,0).applyMatrix4(plug),outlet)))
    for(const box of [...fanGlands,...fanPlugs])assert.equal(leadEnds.filter(end=>inside(end,box)).length,1)
    stats.grateCrossings=0
    for(const end of leadEnds){
      if([...fanGlands,...fanPlugs].some(box=>inside(end,box)))continue
      assert.ok(leadEnds.some(other=>other!==end&&other.distanceToSquared(end)<1e-7))
      const height=onApron(end)
      assert.ok(height>.0094&&height<.24)
      if(settings.quality>.8&&Math.abs(root.y-.5+74.5/512)*5.86<.144){
        assert.ok(height>=.0169)
        stats.grateCrossings++
      }
    }
    assert.ok(stats.grateCrossings>=8*stats.coolers)
    for(const caster of toolCasters){
      const contact=new Vector3(0,0,.5).applyMatrix4(caster)
      stats.casterError=Math.max(stats.casterError,Math.abs(onApron(contact)))
    }
    assert.ok(stats.casterError<.0001,JSON.stringify(stats))
    for(const chest of toolChests){
      const close=object=>{
        root.setFromMatrixPosition(object).applyMatrix4(chest.clone().invert())
        return Math.abs(root.x)<.55&&Math.abs(root.z)<.5
      }
      assert.equal(toolCasters.filter(close).length,4)
      assert.equal(drawerFronts.filter(close).length,settings.quality>.8?5:0)
      assert.equal(forks.filter(close).length,settings.quality>.8?8:0)
    }
    const layers=[0,0,0,0],indoor=[0,0,0,0]
    for(const tyre of stackedRubber){
      const foot=new Vector3(0,-.167,0).applyMatrix4(tyre)
      let height=onApron(foot),heights=layers
      if(!Number.isFinite(height)){
        heights=indoor
        for(const pallet of pallets){
          root.copy(foot).applyMatrix4(pallet.clone().invert())
          if(Math.abs(root.x)<.5&&Math.abs(root.z)<.5)height=(root.y-.5)*.094
        }
      }
      const layer=Math.round(height/.334)
      assert.ok(layer>=0&&layer<4&&Math.abs(height-.334*layer)<.0001,`Stack ${height}`)
      heights[layer]++
    }
    assert.deepEqual(layers,[2,2,2,1].map(count=>count*stats.chests))
    assert.deepEqual(indoor,[3,3,3,2])
    assert.equal(overhead.length,stats.chests)
    assert.equal(arms.length,overhead.length)
    assert.equal(plates.length,overhead.length)
    assert.equal(crossbars.length,overhead.length)
    assert.equal(sockets.length,4*overhead.length)
    for(const arm of arms){
      assert.ok(overhead.some(girder=>inside(new Vector3(0,-.5,0).applyMatrix4(arm),girder)))
      assert.ok(plates.some(plate=>inside(new Vector3(0,.434,0).applyMatrix4(arm),plate)))
    }
    for(const crossbar of crossbars)assert.ok(overhead.some(girder=>inside(frame(crossbar),girder)))
    const hoseEnds=hoses.flatMap(segment=>[-.5,.5].map(end=>new Vector3(0,end,0).applyMatrix4(segment)))
    const passage=walkFloors[0],centerLine=station(frame(passage)),halfWidth=size.setFromMatrixScale(passage).z*.5
    const crosswalkMid=frame(passage).applyMatrix4(crossing.clone().invert()).x
    assert.ok(Math.abs(crosswalkMid-1/3)<.0001,String(crosswalkMid))
    assert.ok(Math.abs(size.setFromMatrixScale(crossing).x-196.3/16)<.001)
    stats.passageHoseGap=Math.min(...hoseEnds.map(point=>Math.abs(station(point)-centerLine)))-halfWidth-.017
    assert.ok(stats.passageHoseGap>5.5)
    const garage26=centerLine-halfWidth*4
    for(const units of [overhead,toolChests])assert.equal(units.filter(part=>Math.abs(station(frame(part))-garage26)<.001).length,1)
    stats.hoseSegments=hoses.length
    assert.equal(hoses.length,24*overhead.length)
    for(const socket of sockets){
      const top=new Vector3(0,.5,0).applyMatrix4(socket)
      assert.ok(crossbars.some(crossbar=>inside(top,crossbar)))
      assert.equal(hoseEnds.filter(end=>inside(end,socket)).length,1)
    }
    for(const end of hoseEnds){
      if(sockets.some(socket=>inside(end,socket)))continue
      assert.ok(hoseEnds.some(other=>other!==end&&end.distanceToSquared(other)<1e-7))
    }
    stats.worktops=worktops.length;stats.toolHooks=hooks.length
    assert.equal(worktops.length,44)
    assert.equal(backs.length,worktops.length)
    const count=settings.quality>.8?worktops.length:0
    stats.drawers=drawers.length;stats.rackPads=rackPads.length
    assert.deepEqual([garageSlabs.length,cabinets.length,drawers.length,rackPosts.length,rackPads.length],[20,44,count,4*count,4*count])
    for(const post of rackPosts)assert.ok(rackPads.some(pad=>onTop(new Vector3(0,-.5,0).applyMatrix4(post),pad)))
    for(const ground of [...rackPads,...cabinets])assert.ok(garageSlabs.some(slab=>onTop(new Vector3(0,-.5,0).applyMatrix4(ground),slab)))
    for(const cabinet of cabinets)assert.ok(worktops.some(top=>onTop(new Vector3(0,-.5,0).applyMatrix4(top),cabinet)))
    for(const panel of drawers){
      const cabinet=cabinets.find(candidate=>inside(new Vector3(0,0,-.01).applyMatrix4(panel),candidate))
      assert.ok(cabinet)
      for(const side of [-.5,.5])for(const end of [-.5,.5]){
        const vertex=new Vector3(side,end,0).applyMatrix4(panel).applyMatrix4(cabinet.clone().invert())
        assert.ok(Math.abs(vertex.y)<.5&&Math.abs(vertex.z)<.5&&Math.abs((vertex.x+.5)*2.22+.005)<.0001)
      }
    }
    for(const parts of [braces,toolRails,screenFeet,keyboards,lampClamps])assert.equal(parts.length,count)
    for(const part of [...backs,...braces,...screenFeet,...keyboards]){
      assert.ok(worktops.some(deck=>onTop(new Vector3(0,-.5,0).applyMatrix4(part),deck)))
    }
    for(const brace of braces)assert.ok(lampClamps.some(clamp=>inside(new Vector3(0,.5,0).applyMatrix4(brace),clamp)))
    assert.equal(hooks.length,5*count)
    for(const rail of toolRails){
      assert.ok(backs.some(back=>inside(new Vector3(0,0,.45).applyMatrix4(rail),back)))
      assert.equal(hooks.filter(hook=>inside(new Vector3(0,0,.46).applyMatrix4(hook),rail)).length,5)
    }
    if(settings.quality>.8){
      assert.equal(spareGroups.size,4)
      assert.ok(spares.length>=100&&spares.length===crates.length*2)
      for(const tyre of spares){
        tyre.y-=.36
        assert.ok(storage.some(shelf=>onTop(tyre,shelf)))
      }
      for(const crate of crates)assert.ok(storage.some(shelf=>onTop(new Vector3(0,-.5,0).applyMatrix4(crate),shelf)))
    }else assert.equal(spares.length,0)
    for(const base of pressPlinths)assert.ok(boothFloors.some(deck=>onTop(new Vector3(0,-.5,0).applyMatrix4(base),deck)))
    for(const slab of cameraSlabs)assert.ok([stairPlatform,...pressPlinths].some(deck=>onTop(new Vector3(0,-.5,0).applyMatrix4(slab),deck)))
    stats.standFeet=tripodPads.filter(pad=>cameraSlabs.some(deck=>onTop(pad,deck))).length
    assert.equal(stats.standFeet,settings.quality>.8?9:0)
    assert.deepEqual([glazing.length,sideGlass.length,podiumPads.length],[18,2,2])
    assert.deepEqual([glassClips.length,caps.length],settings.quality>.8?[34,68]:[0,0])
    for(const clip of glassClips)assert.equal(caps.filter(tip=>inside(tip,clip)).length,2)
    const edge=(panel,sign)=>new Vector3(.5*sign,0,0).applyMatrix4(panel)
    const orderGlass=(first,last)=>station(frame(first))-station(frame(last))
    glazing.sort(orderGlass);sideGlass.sort(orderGlass)
    stats.glassError=0
    for(const [serial,panel] of glazing.entries()){
      const first=edge(panel,1),last=edge(panel,-1)
      if(serial){
        const previous=edge(glazing[serial-1],-1)
        stats.glassError=Math.max(stats.glassError,Math.abs(previous.distanceTo(first)-.006*Math.cos(Math.PI/36)))
        if(settings.quality>.8){
          for(const level of [-.46,.442]){
            const end=first.clone(),neighbor=previous.clone();end.y+=level;neighbor.y+=level
            assert.ok(glassClips.some(clip=>inside(end,clip)&&inside(neighbor,clip)))
          }
        }
      }else assert.ok(first.distanceTo(edge(sideGlass[0],-1))<.0031)
      if(serial===17)assert.ok(last.distanceTo(edge(sideGlass[1],-1))<.0031)
    }
    assert.ok(stats.glassError<.00002)
    for(const pad of podiumPads)assert.equal(tripodPads.filter(tip=>onTop(tip,pad)).length,settings.quality>.8?3:0)
    assert.deepEqual([towerPads.length,towerAnchors.length,towerCollars.length,towerStays.length],[14,6,3,6])
    towerPads.push(towerCamera)
    stats.towerPads=towerPads.length;stats.towerGap=0
    const slab=new Vector3(0,.5,0).applyMatrix4(towerRoof)
    for(const pad of towerPads)for(const east of [-.5,.5])for(const end of [-.5,.5]){
      const foot=new Vector3(east,-.5,end).applyMatrix4(pad)
      stats.towerGap=Math.max(stats.towerGap,Math.abs(foot.y-slab.y))
      assert.ok(foot.distanceTo(slab)<8.06*Math.cos(Math.PI/12))
    }
    assert.ok(stats.towerGap<.00001)
    assert.equal(tripodPads.filter(foot=>onTop(foot,towerCamera)).length,settings.quality>.8?3:0)
    for(const stay of towerStays){
      assert.ok(towerCollars.some(collar=>inside(new Vector3(0,-.5,0).applyMatrix4(stay),collar)))
      assert.ok(towerAnchors.some(anchor=>inside(new Vector3(0,.5,0).applyMatrix4(stay),anchor)))
    }
    assert.equal(towerWindows.length,settings.quality>.8?36:0)
    for(const window of towerWindows)assert.equal(towerBars.filter(bar=>inside(frame(bar),window)).length,2)
    assert.deepEqual([endWalls.length,portals.length,endWindows.length,endVents.length,shades.length],[2,2,4,settings.quality>.8?8:0,2])
    assert.equal(mainWalls.length,20);assert.equal(ceiling.length,4)
    assert.deepEqual([shutters.length,windows.length,handles.length,rubberSeals.length,thresholds.length],[6,settings.quality>.8?30:0,settings.quality>.8?12:0,59,60])
    stats.shutterRails=shutterRails.length
    assert.deepEqual([shutterRails.length,guideStrips.length],settings.quality>.8?[118,118]:[0,0])
    for(const rail of shutterRails){
      const edge=new Vector3(-.49,0,0).applyMatrix4(rail)
      assert.equal(guideStrips.filter(strip=>inside(edge,strip)).length,1)
      const foot=new Vector3(0,-.5,0).applyMatrix4(rail)
      const sill=thresholds.find(part=>Math.abs(station(foot)-station(frame(part)))<2.1)
      assert.ok(sill)
      foot.applyMatrix4(sill.clone().invert())
      assert.ok(Math.abs(foot.z)<.5&&Math.abs(foot.x)<.5&&Math.abs((foot.y-.5)*.035)<.0001)
    }
    if(settings.quality>.8)for(const seal of rubberSeals){
      for(const side of [-1,1])assert.ok(shutterRails.some(rail=>inside(new Vector3(-.36,0,side*.495).applyMatrix4(seal),rail)))
    }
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
  const axes=wires.map(({first,last})=>new Ray(first,last.clone().sub(first).normalize()))
  for(let index=0;index<hillWires.length;index+=2){
    const first=hillWires[index+1]
    axes.push(new Ray(first,hillWires[index].clone().sub(first).normalize()))
  }
  assert.equal(locknuts.length,2*turnbuckles.length)
  stats.turnbuckles=turnbuckles.length;stats.tensionOffset=0
  for(const sleeve of turnbuckles){
    const center=new Vector3().setFromMatrixPosition(sleeve)
    const axis=axes.find(line=>line.origin.distanceTo(center)<.37)
    assert.ok(axis)
    for(const end of [-.5,.5]){
      const point=new Vector3(0,0,end).applyMatrix4(sleeve)
      stats.tensionOffset=Math.max(stats.tensionOffset,axis.distanceToPoint(point))
      const nut=locknuts.find(part=>root.setFromMatrixPosition(part).distanceToSquared(point)<.001)
      assert.ok(nut)
      assert.ok(axis.distanceToPoint(root)<.0003)
      assert.ok(Math.abs(point.applyMatrix4(nut.clone().invert()).z)<.5)
    }
  }
  assert.equal(stats.turnbuckles,settings.quality>.8?(spa?222:108):0)
  assert.ok(stats.tensionOffset<.0001)
  const sim=new Drive(course,cars[0],settings)
  function visit(station){
    sim.index=sim.totalIndex=Math.round(station/course.step)
    sim.progress=station;sim.reset(true);sim.started=true
    scene.userData.update(sim)
    return wires.filter(({mesh,serial})=>mesh.visible&&serial<mesh.count).length
  }
  stats.near=visit(0);stats.far=visit(course.track.length*.5)
  assert.equal(cableBatches.size,settings.quality>.8?(spa?2:1):0)
  for(const [mesh,parts] of cableBatches){
    assert.equal(parts.clamps.length,parts.wires.length+6)
    assert.equal(parts.nuts.length,parts.sleeves.length*2)
    const tiers=new Set()
    for(let distance=0;distance<course.track.length;distance+=60){
      visit(distance)
      const visible=indices=>indices.filter(index=>mesh.visible&&index<mesh.count).length
      const cables=visible(parts.wires),clips=visible(parts.clamps),extras=visible(parts.sleeves)
      assert.equal(clips,cables?cables+6:0)
      assert.equal(visible(parts.nuts),extras*2)
      assert.ok(!extras||cables)
      tiers.add(extras?2:cables?1:0)
    }
    assert.equal(tiers.size,3)
  }
  visit(course.track.length*.5)
  if(!spa){
    const clock=scene.getObjectByName('monza-lap-clock')
    assert.ok(pressSeats.length&&pressSeats.every(mesh=>!mesh.visible))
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
    assert.ok(pressSeats.every(mesh=>mesh.visible))
    stats.pressTrim=pressSeats.reduce((total,mesh)=>total+mesh.count,0)
    assert.equal(stats.pressTrim,settings.quality>.8?504:144)
    const unlit=signals[0].material.map
    for(const time of [0,1/120,14.25,59.99,60,91.13,120.27]){
      sim.started=time>0;sim.time=time
      scene.userData.update(sim)
      assert.ok(Math.abs(hands[0].rotation.z+time*Math.PI/30)<.0001)
      assert.ok(Math.abs(hands[1].rotation.z+time*Math.PI/1800)<.0001)
      assert.equal(signals[0].material.color.getHex(),time?0xffffff:0xff7f61)
      assert.equal(signals[0].material.map===unlit,time>0)
      assert.equal(blooms[0].material.visible,time===0)
    }
    for(const pedal of ['throttle','brake']){
      const trial=new Drive(course,cars[0],settings)
      const input={steer:.2,throttle:0,brake:0}
      trial.tick(1/120,input);scene.userData.update(trial)
      assert.equal(trial.clock,0)
      assert.equal(blooms[0].material.visible,true)
      assert.notEqual(signals[0].material.map,unlit)
      input[pedal]=.5
      trial.tick(1/120,input);scene.userData.update(trial)
      assert.equal(trial.clock,1/120)
      assert.equal(blooms[0].material.visible,false)
      assert.equal(signals[0].material.map,unlit)
    }
    assert.deepEqual(pitGroups.map(group=>group.length),settings.quality>.8?[2,2]:[0,0])
    if(settings.quality>.8){
      stats.pitTrim=0
      assert.equal(trolleyGroups.size,2)
      stats.trolleyTrim=0
      stats.spareFaces=0
      const full=new Set(),simplified=new Set(),hidden=new Set()
      const visited=[0,0]
      for(let distance=-298;distance<350;distance+=18){
        visit((course.track.length+distance)%course.track.length)
        let faces=0
        let cartParts=0
        for(const group of trolleyGroups.values()){
          assert.equal(group.length,3)
          assert.ok(group.every(mesh=>mesh.visible===group[0].visible))
          if(group[0].visible)cartParts+=group.reduce((sum,mesh)=>sum+mesh.count,0)
        }
        stats.trolleyTrim=Math.max(stats.trolleyTrim,cartParts)
        for(const [name,group] of spareGroups){
          assert.equal(group.length,3)
          assert.ok(group.every(mesh=>mesh.visible===group[0].visible&&mesh.count===group[0].count))
          if(!group[0].visible){hidden.add(name);continue}
          const tyre=group.find(mesh=>mesh.geometry.name.startsWith('monza-tyre-'))
          if(tyre.geometry.name==='monza-tyre-near')full.add(name)
          else simplified.add(name)
          faces+=tyre.count*tyre.geometry.index.count/3
        }
        stats.spareFaces=Math.max(stats.spareFaces,faces)
        for(const [index,group] of pitGroups.entries()){
          const visible=group.filter(mesh=>mesh.visible&&mesh.count>0)
          assert.ok(visible.length===0||visible.length===group.length)
          if(visible.length)visited[index]++
          if(Math.abs(distance)<9)stats.pitTrim+=visible.reduce((sum,mesh)=>sum+mesh.count,0)
        }
      }
      assert.equal(stats.pitTrim,480+4*(rubberSeals.length-shutters.length))
      assert.equal(stats.trolleyTrim,tyreBases.length*32)
      assert.deepEqual([full.size,simplified.size,hidden.size],[4,4,4])
      assert.ok(stats.spareFaces<spares.length*784*.7)
      assert.ok(visited.every(count=>count>15&&count<22))
    }
    const race=new Drive(course,cars[0],{...settings,race:true})
    const {recordRaceLap}=await import('../lap-results.js')
    const finishTest=new Drive(course,cars[0],{...settings,race:true})
    const endLine=course.track.length*3
    Object.assign(finishTest,{lap:3,started:true,time:0,clock:274.6903,finished:true,progress:endLine,last:90,lastValid:true})
    finishTest.rivals.forEach((rival,index)=>Object.assign(rival,{finished:false,distance:endLine-100-index}))
    Object.assign(finishTest.rivals[0],{finished:true,finishTime:274.69,distance:endLine})
    Object.assign(finishTest.rivals[1],{finished:true,finishTime:274.6901,distance:endLine})
    const ticker=towerScreens[0].material.map.image.getContext('2d'),rows=[]
    ticker.fillText=value=>rows.push(value)
    finishTest.finished=false;finishTest.started=false;finishTest.clock=0;finishTest.lap=1
    scene.userData.update(finishTest)
    assert.equal(rows[0],'GRID')
    rows.length=0;finishTest.started=true
    scene.userData.update(finishTest)
    assert.equal(rows[0],'RACE')
    rows.length=0;finishTest.lap=2
    scene.userData.update(finishTest)
    assert.deepEqual(rows.slice(0,2),['RACE','LAP 02'])
    rows.length=0;finishTest.lap=3;finishTest.clock=274.6903
    scene.userData.update(finishTest)
    assert.equal(rows[0],'FINAL')
    rows.length=0
    scene.userData.update(finishTest)
    assert.equal(rows.length,0)
    finishTest.rivals[1].finishTime=NaN
    scene.userData.update(finishTest)
    assert.deepEqual(rows.slice(0,5),['FINAL','LAP 03','–','01','CHECK'])
    rows.length=0;finishTest.rivals[1].finishTime=274.6901
    scene.userData.update(finishTest)
    assert.deepEqual(rows.slice(0,5),['FINAL','LAP 03',1,'01','4:34.690'])
    rows.length=0;finishTest.rivals[1].finished=false
    scene.userData.update(finishTest)
    assert.deepEqual(rows.slice(5,7),[2,'YOU'])
    rows.length=0;finishTest.progress=endLine-1
    scene.userData.update(finishTest)
    assert.deepEqual(rows.slice(8,10),[3,'YOU'])
    rows.length=0;finishTest.progress=endLine
    scene.userData.update(finishTest)
    assert.deepEqual(rows.slice(5,7),[2,'YOU'])
    rows.length=0;finishTest.rivals[1].finished=true
    scene.userData.update(finishTest)
    assert.deepEqual(rows.slice(5,7),[2,'02'])
    rows.length=0;finishTest.finished=true
    recordRaceLap(finishTest,0,1/120,endLine-.5)
    finishTest.rivals[0].finishTime=271
    finishTest.rivals[2].distance=endLine-30
    scene.userData.update(finishTest)
    assert.deepEqual(rows.slice(0,14),['FINISH','LAP 03',1,'01','4:34.690',2,'02','<0.001 s',3,'YOU','<0.001 s',4,'03','LEFT 102 m'])
    rows.length=0;finishTest.rivals[2].finished=true;finishTest.rivals[2].finishTime=275
    scene.userData.update(finishTest)
    assert.equal(rows.length,0)
    ticker.fillText=skip
    const timingMap=timingScreens[0].material.map,display=timingMap.image.getContext('2d')
    const captions=[]
    display.fillText=caption=>captions.push(caption)
    const readTiming=(values,expected)=>{
      const version=timingMap.version
      captions.length=0
      Object.assign(race,values);scene.userData.update(race)
      assert.deepEqual(captions,expected)
      assert.equal(timingMap.version,version+Number(expected.length>0))
    }
    readTiming({time:59.999},['RACE','LAP','TIME','01','00:59.9'])
    readTiming({time:60},['RACE','LAP','TIME','01','01:00.0'])
    readTiming({time:60.09},[])
    readTiming({time:.03,lap:2,last:119.9996,lastValid:true},['RACE','LAP','LAST','02','02:00.000'])
    readTiming({lastValid:false},['RACE','LAP','VOID','02','02:00.000'])
    readTiming({time:9},['RACE','LAP','TIME','02','00:09.0'])
    readTiming({finished:true,lap:3,time:0,clock:280.3786},['FINISH','POSITION','TOTAL','01','04:40.379'])
    race.rivals[0].finished=true;race.rivals[0].finishTime=264
    readTiming({},['FINISH','POSITION','TOTAL','02','04:40.379'])
    race.rivals[0].finishTime=NaN
    readTiming({},['FINISH','POSITION','TOTAL','--','04:40.379'])
    race.rivals[0].finished=false
    Object.assign(race,{lap:1,time:0,clock:0,finished:false,last:0})
    const board=pitBoardMap.image.getContext('2d'),lines=['','','']
    board.fillText=(letter,left,top)=>{lines[Math.floor(top/153)]+=letter}
    stats.boardUpdates=0
    const readBoard=(elapsed,expected)=>{
      lines.fill('');race.clock=elapsed
      const version=pitBoardMap.version
      scene.userData.update(race)
      assert.equal(pitBoardMap.version,version+Number(!!expected))
      if(expected){assert.deepEqual(lines,expected);stats.boardUpdates++}
    }
    race.rivals.forEach((rival,index)=>{rival.distance=-12.6-index*5})
    readBoard(0,['P1','L01','RACE'])
    race.started=true
    readBoard(.1,['P1','L01','+13M'])
    race.rivals[0].distance=72.2;race.rivals[1].distance=27.8
    readBoard(.19,['P3','L01','-28M'])
    race.rivals[1].distance=27.2
    readBoard(.22,null)
    readBoard(.26,['P3','L01','-27M'])
    race.rivals[1].distance=.1
    readBoard(.55,['P3','L01','0M'])
    race.lap=2
    readBoard(.56,['P3','L02','0M'])
    race.lap=3;race.progress=endLine-41.7
    Object.assign(race.rivals[0],{distance:endLine+16,finished:true,finishTime:.57})
    readBoard(.58,['P2','L03','-42M'])
    race.rivals[0].distance=endLine+32
    readBoard(.76,null)
    race.finished=true;race.progress=endLine
    readBoard(.79,['P2','L03','FIN'])
    Object.assign(race.rivals[0],{distance:72.2,finished:false,finishTime:0})
    race.progress=0
    race.settings.race=false;race.last=93.38;race.lastValid=true;race.finished=false
    readBoard(.61,['TIME','L03','1:33.3'])
    race.lastValid=false
    readBoard(.63,['TIME','L03','VOID'])
    race.last=0;race.lap=1
    readBoard(.65,['TIME','L01','OUT'])
    assert.equal(stats.boardUpdates,11)
    assert.equal(telemetryMaps.size,1)
    const [telemetry]=telemetryMaps,consolePanel=telemetry.image.getContext('2d')
    const rpmTexts=[],rpmLights=[]
    consolePanel.fillText=value=>rpmTexts.push(value)
    consolePanel.fillRect=(left,top,width,height)=>{
      if(top===52&&width===8&&height===12)rpmLights.push(consolePanel.fillStyle)
    }
    Object.assign(race,{rev:.95,speed:60,gear:4,throttle:.721,brake:.118,clock:.705})
    scene.userData.update(race)
    assert.deepEqual(rpmTexts.slice(3),['216 KM/H',Math.round(.95*race.car.rpm)+' RPM','G 4','THROTTLE','72%','BRAKE','12%','SPEED','216'])
    assert.deepEqual(rpmLights.slice(-3),['#ffbf49','#ff5159','#274555'])
    stats.rpmLights=rpmLights.length
    assert.equal(stats.rpmLights,14)
    assert.equal(pitFeeds.size,settings.quality>.8?2:0)
    if(pitFeeds.size){
      assert.equal(stats.monitorCount,10)
      const positions=pitFeeds.get('monza-monitor-positions'),tyres=pitFeeds.get('monza-monitor-tyres')
      const route=positions.image.getContext('2d'),values=tyres.image.getContext('2d')
      const marks=[],text=[],lines=[],sectors=[],boundaries=[]
      route.moveTo=(east,south)=>sectors.push([[east,south]])
      route.lineTo=(east,south)=>sectors.at(-1).push([east,south])
      route.translate=(east,south)=>boundaries.push([east,south])
      route.arc=(east,south,size)=>marks.push({east,south,size})
      route.fillText=label=>text.push(label)
      values.fillText=label=>lines.push(label)
      race.settings.race=true;race.settings.damage=true;race.settings.wear=true;race.clock=.76
      race.rivals.forEach((rival,index)=>{rival.road=course.get(index*50)})
      Object.assign(race.wheels[0],{pressureKPa:186,hotPressureKPa:250,temperature:87.1,wear:.117})
      Object.assign(race.wheels[1],{pressureLoss:.25,pressureKPa:106})
      Object.assign(race.wheels[2],{pressureLoss:.03,leakRate:.002})
      Object.assign(race.wheels[3],{wear:.82,pressureKPa:race.wheels[3].hotPressureKPa})
      scene.userData.update(race)
      assert.deepEqual(text,['MONZA','LAP 1','P3'])
      stats.mapSectors=sectors.length
      assert.equal(sectors.length,3)
      for(const [index,segment] of sectors.entries()){
        assert.deepEqual(boundaries[index],segment[0])
        const next=sectors[(index+1)%sectors.length][0],end=segment.at(-1)
        assert.ok(Math.hypot(next[0]-end[0],next[1]-end[1])<.0001)
        const samples=(course.track.sectors[index+1]-course.track.sectors[index])/course.step
        assert.equal(segment.length,Math.ceil(samples/8)+1)
        for(const [east,south] of segment)assert.ok(east>0&&east<205&&south>0&&south<132)
      }
      assert.equal(marks.length,6)
      assert.equal(marks.at(-1).size,6)
      for(const {east,south} of marks)assert.ok(east>0&&east<205&&south>0&&south<132)
      assert.equal(lines.length,21)
      assert.deepEqual(lines.slice(1,5),['FL','87','186','12%'])
      assert.deepEqual([lines[5],lines[10],lines[15],lines[20]],['TP','LOSS','LEAK','WEAR'])
      assert.ok(!lines.join(' ').includes('NaN'))
      const stamp=positions.version
      race.clock=.89;scene.userData.update(race)
      assert.equal(positions.version,stamp)
      lines.length=0;race.settings.wear=false;race.settings.damage=false
      Object.assign(race.wheels[3],{brakeTemp:race.setup.brakes.fade+race.setup.brakes.range})
      race.clock=1.01;scene.userData.update(race)
      assert.ok(!lines.includes('LOSS')&&!lines.includes('LEAK'))
      assert.equal(lines.filter(label=>label==='OFF').length,4)
      assert.equal(lines[20],'FADE')
      assert.equal(positions.version,stamp+1)
      assert.equal(tyres.version,positions.version)
      rpmTexts.length=0;text.length=0
      Object.assign(race,{lap:2,last:91.32,lastValid:true,time:.008})
      scene.userData.update(race)
      assert.deepEqual(text,['MONZA','LAP 2','P3'])
      assert.deepEqual(rpmTexts.slice(0,3),['P3','LAP  02','LAST 1:31.320'])
      const active=[]
      route.fillRect=(left,top,width,height)=>{if(top===114&&height===9)active.push((left-213)/34)}
      for(const gate of course.track.sectors.slice(1,-1))for(const difference of [-.01,.01]){
        race.progress=gate+difference;race.clock+=.251
        scene.userData.update(race)
      }
      assert.deepEqual(active,[0,1,1,2])
      Object.assign(race,{progress:course.track.length*3,clock:280.3786,lap:3,time:0,last:91.82,lastValid:true})
      scene.userData.update(race)
      race.finished=true
      race.rivals[0].finished=true;race.rivals[0].finishTime=263
      rpmTexts.length=0;text.length=0
      scene.userData.update(race)
      assert.deepEqual(text,['MONZA','LAP 3','P2'])
      assert.deepEqual(rpmTexts.slice(0,3),['FIN  P2','LAP  03','TOTAL 4:40.379'])
      const finishedVersion=positions.version
      scene.userData.update(race)
      assert.equal(positions.version,finishedVersion)
      race.finished=false
      race.index=Math.floor(course.count*.5);race.clock=2
      scene.userData.update(race)
      assert.equal(positions.version,finishedVersion)
    }
  }
  console.log({...stats,wires:wires.length,clamps:clamps.length})
  if(spa){
    assert.equal(stats.seams[3],12)
    assert.equal(stats.platforms,2)
    assert.equal(stats.posts,3)
    if(settings.quality>.8)assert.ok(stats.hillWires>400&&stats.hillClamps===stats.hillWires+6&&stats.hillGap<.0001)
    else assert.equal(stats.hillWires,0)
  }
  assert.ok(stats.gutters>8&&stats.far===0)
  if(spa)assert.ok(stats.maxSeam<.001&&stats.seams[1]===49&&stats.seams[2]===49)
  if(settings.quality>.8)assert.ok(stats.lights===(spa?196:32)&&stats.near>200&&stats.maxGap<.0001&&clamps.length===wires.length+6)
  else assert.ok(stats.lights===0&&wires.length===0)
  scene.userData.dispose()
  assert.equal(disposedTyres.size,tyreResources.size)
  assert.equal(releasedFeeds.size,pitFeeds.size)
}
if(process.argv.includes('--stands')){
  const {racetrack}=await import('../world.js'),{Drive}=await import('../drive.js')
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
    {
      const {barrierRows}=await import('../world.js'),walls=barrierRows(course)
      const zones=laguna?[[4,1000,1260,-1,-524,-261,-240,56]]:[[1,285,465,-1,-90,100,-490,-330],[2,520,760,-1,228,338,-400,-292],[3,891,1104,1,375,511,-117,74],
        [10,4620,4890,1,290,430,325,465],[11,4950,5124,-1,-65,40,335,460]]
      for(const [turn,begin,end,side,west,east,north,south] of zones){
        const rail=walls[side],first=Math.floor(begin/course.step),last=Math.ceil(end/course.step)
        let count=0,gap=Infinity
        for(const mesh of benches)for(let serial=0;serial<mesh.count;serial++){
          mesh.getMatrixAt(serial,matrix)
          root.setFromMatrixPosition(matrix)
          if(root.x<west||root.x>east||root.z<north||root.z>south)continue
          count++
          for(const corner of [-.5,.5])for(let sample=0;sample<=16;sample++){
            root.set(corner,0,sample/16-.5).applyMatrix4(matrix)
            for(let index=first;index<last;index++){
              const start=rail[index],finish=rail[index+1]
              const across=finish.east-start.east,along=finish.south-start.south
              const offset=root.x-start.east,depth=root.z-start.south
              const ratio=Math.min(1,Math.max(0,(offset*across+depth*along)/(across**2+along**2)))
              gap=Math.min(gap,(offset-ratio*across)**2+(depth-ratio*along)**2)
            }
          }
        }
        console.log(`${course.track.id} T${turn}: ${count} benches, nearest rail ${Math.sqrt(gap).toFixed(2)} m`)
        const expected={1:5*31+5*32,2:5*23,3:5*12,4:12*17,10:5*37+3*10,11:2*19+5*29}
        assert.equal(count,expected[turn])
        assert.ok(gap>4)
      }
    }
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
  const {racetrack}=await import('../world.js')
  const quality=process.argv.includes('--high')?2:.8
  const spa=process.argv.includes('--spa'),park=spa||process.argv.includes('--park'),wet=process.argv.includes('--wet')
  const routePath=park?route(tracks.find(track=>track.id===(spa?'BE':'IT'))):process.argv.includes('--laguna')?route(tracks.find(track=>track.id==='US9')):path
  const damage=!process.argv.includes('--no-damage')
  const scene=racetrack(routePath,{quality,wet,damage}),surfaces=[],groves=[],horizon=[]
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
  const timingSite=routePath.track.id==='IT'?routePath.get(Math.round(-231/routePath.step)):null
  if(timingSite)Object.assign(stats,{towerGrove:[0,0,0],towerGroveGap:Infinity})
  if(timingSite||routePath.track.id==='US9'){
    const road=scene.getObjectByName('apex-pavement').geometry.attributes.position
    const ray=new Ray(new Vector3(),new Vector3(0,-1,0)),hit=new Vector3()
    const corners=Array.from({length:4},()=>new Vector3())
    const inner=new Vector3(),outer=new Vector3(),anchor=new Vector3()
    stats.paintSamples=0;stats.paintMin=Infinity;stats.paintMax=-Infinity;stats.paintWidthError=0
    for(const side of [-1,1]){
      const {position,sampleRoad}=scene.getObjectByName(`apex-boundary-${side}`).geometry.attributes
      for(let vertex=0;vertex<position.count;vertex+=2){
        inner.fromBufferAttribute(position,vertex);outer.fromBufferAttribute(position,vertex+1)
        stats.paintWidthError=Math.max(stats.paintWidthError,Math.abs(Math.hypot(inner.x-outer.x,inner.z-outer.z)-.186))
        for(const offset of [0,1]){
          const point=offset?outer:inner
          if(vertex===position.count-2)assert.equal(point.distanceTo(anchor.fromBufferAttribute(position,offset)),0)
          const phase=sampleRoad.getY(vertex+offset)*(routePath.count+1)-.5
          assert.ok(sampleRoad.getX(vertex+offset)>0&&sampleRoad.getX(vertex+offset)<1)
          ray.origin.copy(point);ray.origin.y+=1
          let contact=false
          for(const shift of [0,-1,1]){
            const section=(Math.floor(phase)+shift+routePath.count)%routePath.count
            for(let corner=0;corner<4;corner++)corners[corner].fromBufferAttribute(road,section*4+corner)
            if(ray.intersectTriangle(corners[0],corners[1],corners[2],false,hit)||ray.intersectTriangle(corners[1],corners[3],corners[2],false,hit)){
              contact=true;break
            }
          }
          assert.ok(contact,`Missing road under ${side} stripe at ${phase}`)
          stats.paintMin=Math.min(stats.paintMin,point.y-hit.y)
          stats.paintMax=Math.max(stats.paintMax,point.y-hit.y)
          stats.paintSamples++
        }
      }
    }
    assert.ok(stats.paintMin>.002&&stats.paintMax<.023&&stats.paintWidthError<.002,JSON.stringify(stats))
  }
  if(routePath.track.id==='US5'){
    const {roadContact}=await import('../effects.js')
    const contact=roadContact(routePath,quality),target=new Vector3()
    stats.apronHeightError=0;stats.runoffSamples=0
    for(const side of [-1,1]){
      const names=[`glen-paving-${side}`,`glen-gravel-${side}`]
      if(side>0)names.push('glen-trap-verge')
      else names.push('glen-loop-verge','glen-loop-access','glen-loop-strip')
      const strips=names.map(name=>scene.getObjectByName(name))
      cast.ray.direction.set(0,-1,0)
      for(const [index,row] of routePath.points.entries()){
        const next=routePath.get(index+1)
        const station=index*routePath.step
        const hardstand=side<0?station>=312&&station<525||station>=4992&&station<5088:station>=1938&&station<2055||station>=4284&&station<4410
        if(!hardstand&&!(side<0&&row.grassEdge&&next.grassEdge)&&(row.gravelSide!==side||next.gravelSide!==side))continue
        for(const fraction of [.17,.65,.87])for(const radial of [.03,.27,.54,.79,.97]){
          const from=side*(row.width+1.56+radial*(3.96-(side<0?row.railInsetLeft:row.railInsetRight)))
          const to=side*(next.width+1.56+radial*(3.96-(side<0?next.railInsetLeft:next.railInsetRight)))
          target.lerpVectors(row,next,fraction)
          target.x+=(1-fraction)*from*row.rx+fraction*to*next.rx
          target.z+=(1-fraction)*from*row.rz+fraction*to*next.rz
          cast.ray.origin.copy(target);cast.ray.origin.y+=10
          hits.length=0;cast.intersectObjects(strips,false,hits)
          assert.equal(hits.length,1,`${index} ${fraction} ${radial} ${hits.map(hit=>hit.object.name)}`)
          const height=contact.roadHeight(index,target.x,target.z,NaN)-.009
          stats.apronHeightError=Math.max(stats.apronHeightError,Math.abs(height-hits[0].point.y))
          stats.runoffSamples++
        }
      }
    }
    assert.ok(stats.runoffSamples>4400&&stats.apronHeightError<.0001,JSON.stringify(stats))
    const pavement=scene.getObjectByName('glen-paving--1').material
    const shader={vertexShader:ShaderLib.standard.vertexShader,fragmentShader:ShaderLib.standard.fragmentShader}
    pavement.onBeforeCompile(shader)
    assert.ok(shader.vertexShader.includes('apronWorld=position.xz;'))
    assert.equal(shader.fragmentShader.match(/glenSpin\(/g).length,5)
    assert.equal(shader.fragmentShader.match(/glenScrub\(/g).length,9)
    const {glenPost}=await import('../surface.js')
    const locks=[],hinges=[],jambs=[],measure=new Vector3()
    scene.updateMatrixWorld(true)
    scene.traverse(mesh=>{
      if(!mesh.isInstancedMesh||mesh.geometry.type!=='BoxGeometry')return
      for(let serial=0;serial<mesh.instanceMatrix.count;serial++){
        mesh.getMatrixAt(serial,matrix)
        measure.setFromMatrixScale(matrix)
        const group=Math.abs(measure.x-.098)<.001&&Math.abs(measure.y-.248)<.001?locks:
          Math.abs(measure.x-.113)<.001&&Math.abs(measure.y-.139)<.001?hinges:
          Math.abs(measure.x-.138)<.001&&Math.abs(measure.z-2.765)<.001?jambs:null
        if(group)group.push(new Vector3().setFromMatrixPosition(matrix.premultiply(mesh.matrixWorld)))
      }
    })
    stats.gateShift=0
    for(const station of [1959,2025]){
      const post=glenPost(routePath,station/routePath.step,1)
      const limit=(group,side,rise,offset)=>{
        const near=glenPost(routePath,station/routePath.step+side,1)
        const ratio=side?3/Math.hypot(near.east-post.east,near.south-post.south):0
        const expect=new Vector3(post.east+Math.sin(post.heading)*offset,post.up+rise,post.south+Math.cos(post.heading)*offset)
        expect.addScaledVector(new Vector3(near.east-post.east,near.up-post.up,near.south-post.south),ratio)
        stats.gateShift=Math.max(stats.gateShift,Math.min(...group.map(actual=>actual.distanceTo(expect))))
      }
      if(quality>.8)limit(locks,0,1.84,.103)
      for(const side of [-1,1]){
        limit(jambs,side,2.385,.047)
        if(quality>.8)for(const rise of [1.29,2.4,3.52])limit(hinges,side,rise,.096)
      }
    }
    assert.ok(stats.gateShift<.001,JSON.stringify(stats))
    assert.ok(shader.fragmentShader.includes('float stripeCross=')&&shader.fragmentShader.includes('-.22*rubberCover'))
    if(quality>.8){
      const {ShaderLib}=await import('three')
      const {barrierRows}=await import('../world.js')
      const rows=barrierRows(routePath)
      const railFaces=scene.children.filter(mesh=>mesh.geometry?.attributes.splice)
      assert.equal(railFaces.length,18)
      stats.splicePitchError=0;stats.spliceCount=0;stats.smoothJoins=0;stats.sharpJoins=0
      const firstNormal=new Vector3(),nextNormal=new Vector3()
      for(const mesh of railFaces){
        const {position,normal,splice,uv}=mesh.geometry.attributes
        const shader={...ShaderLib.standard}
        mesh.material.onBeforeCompile(shader)
        assert.match(shader.vertexShader,/spliceDistance=splice;/)
        assert.match(shader.fragmentShader,/fwidth\(spliceDistance\)/)
        assert.match(shader.fragmentShader,/roughnessFactor=clamp\(roughnessFactor\+\.31\*steelScuff/)
        assert.ok(shader.fragmentShader.indexOf('float steelScuff')<shader.fragmentShader.indexOf('#include <color_fragment>'))
        assert.equal(mesh.material.roughness,wet?.26:.51)
        assert.equal(splice.count,position.count)
        for(let vertex=0;vertex<position.count;vertex+=4)for(const edge of [0,1]){
          const left=vertex+2+edge,right=(vertex+4+edge)%position.count
          if(!firstNormal.fromBufferAttribute(position,left).equals(nextNormal.fromBufferAttribute(position,right)))continue
          firstNormal.fromBufferAttribute(normal,left);nextNormal.fromBufferAttribute(normal,right)
          assert.ok(Math.abs(firstNormal.length()-1)<.00001)
          if(firstNormal.dot(nextNormal)<.95)stats.sharpJoins++
          else{assert.ok(firstNormal.equals(nextNormal));stats.smoothJoins++}
        }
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
      assert.ok(stats.smoothJoins>routePath.count*27)
      const {Drive}=await import('../drive.js')
      const {DecalGeometry}=await import('three/addons/geometries/DecalGeometry.js')
      const simulation=new Drive(routePath,cars[0],{quality,wet,damage})
      const rails=scene.userData.glenRails,original=new Map()
      assert.equal(!!rails,damage)
      for(const geometry of railFaces.map(mesh=>mesh.geometry)){
        const {position,normal}=geometry.attributes
        original.set(geometry,{position:position.array.slice(),normal:normal.array.slice()})
      }
      stats.dentPeak=0;stats.railStrikes=0;stats.paintGap=0;stats.paintSamples=0
      const triangle=new Triangle(),paintPoint=new Vector3(),projected=new Vector3()
      for(const [station,side] of [[3327,1],[4575,-1],[-3,-1],[5433,1]]){
        const index=Math.round(station/routePath.step),row=routePath.get(index)
        const lateral=side*(row.width+5.52-railInset(row,side)-simulation.car.width/2)
        Object.assign(simulation,{clock:0,impact:0,speed:30,side:lateral,road:row,index:(index+routePath.count)%routePath.count,totalIndex:index,x:row.x+lateral*row.rx,z:row.z+lateral*row.rz,y:row.y,yaw:row.yaw})
        simulation.damage.contact=null
        scene.userData.update(simulation)
        const initial=new Set(scene.children)
        let prior=0,mark
        for(const speed of [6,10,17]){
          simulation.clock+=.35
          simulation.damage.contact={wall:true,speed,forward:0,right:side,pose:{side,wallStation:station}}
          const previous=mark?.geometry
          scene.userData.update(simulation)
          const marks=scene.children.filter(mesh=>!initial.has(mesh)&&mesh.geometry instanceof DecalGeometry)
          if(!damage){
            assert.equal(marks.length,0)
            for(const [geometry,saved] of original){
              assert.deepEqual(geometry.attributes.position.array,saved.position)
              assert.deepEqual(geometry.attributes.normal.array,saved.normal)
            }
            continue
          }
          assert.ok(marks.length>0,`missing scrape at ${station}`)
          mark=marks[0]
          assert.notEqual(previous,mark.geometry)
          const first=(simulation.index-1)*4
          let maximum=0
          for(const [serial,geometry] of rails[side].entries()){
            const {position,normal}=geometry.attributes
            const before=original.get(geometry).position
            for(let local=0;local<8;local++){
              const vertex=first+local
              firstNormal.fromBufferAttribute(position,vertex).sub(nextNormal.fromArray(before,vertex*3))
              const displacement=side*(firstNormal.x*row.rx+firstNormal.z*row.rz)
              const pressed=serial%2===0?local===3||local===5:local===2||local===4
              assert.ok(pressed?displacement>0:displacement===0)
              maximum=Math.max(maximum,displacement)
              assert.ok(Math.abs(firstNormal.fromBufferAttribute(normal,vertex).length()-1)<.00001)
            }
          }
          assert.ok(maximum>prior&&maximum<.092)
          for(const scrape of marks){
            const vertices=scrape.geometry.attributes.position
            assert.ok(vertices.count>0)
            for(let point=0;point<vertices.count;point++){
              paintPoint.fromBufferAttribute(vertices,point)
              let gap=Infinity
              for(const geometry of rails[side]){
                const position=geometry.attributes.position,indices=geometry.index.array
                for(let face=first*1.5;face<first*1.5+12;face+=3){
                  triangle.a.fromBufferAttribute(position,indices[face])
                  triangle.b.fromBufferAttribute(position,indices[face+1])
                  triangle.c.fromBufferAttribute(position,indices[face+2])
                  gap=Math.min(gap,paintPoint.distanceTo(triangle.closestPointToPoint(paintPoint,projected)))
                }
              }
              stats.paintGap=Math.max(stats.paintGap,gap);stats.paintSamples++
            }
          }
          prior=maximum;stats.dentPeak=Math.max(stats.dentPeak,maximum);stats.railStrikes++
        }
        simulation.clock=0;scene.userData.update(simulation)
        assert.ok(!mark?.parent)
        for(const [geometry,saved] of original){
          assert.deepEqual(geometry.attributes.position.array,saved.position)
          assert.deepEqual(geometry.attributes.normal.array,saved.normal)
        }
      }
      assert.ok(stats.paintGap<.0001&&(damage?stats.paintSamples>500:stats.paintSamples===0))
      if(damage){
        const formula=cars.find(car=>car.type==='F')
        const openWheel=new Drive(routePath,formula,{quality,wet,damage})
        const station=3327,index=station/routePath.step,road=routePath.get(index)
        const side=road.width+5.52-railInset(road,1)-formula.width/2
        Object.assign(openWheel,{speed:40,side,road,progress:station,index,totalIndex:index,x:road.x+side*road.rx,z:road.z+side*road.rz,y:road.y,yaw:road.yaw})
        function imprint(forward,right,slideForward,roll){
          openWheel.clock=0;openWheel.damage.contact=null
          scene.userData.update(openWheel)
          const prior=new Set(scene.children)
          openWheel.clock=.25
          openWheel.damage.contact={wall:true,speed:12,forward,right,slideForward,slideRight:-12,normalRight:1,normalForward:0,pose:{wallStation:station,side:1,roll}}
          scene.userData.update(openWheel)
          const mark=scene.children.find(mesh=>!prior.has(mesh)&&mesh.geometry instanceof DecalGeometry)
          assert.ok(mark)
          const vertices=mark.geometry.attributes.position
          const next=routePath.get(index+1)
          const surface=row=>{
            const across=row.width+5.445-railInset(row,1)
            return new Vector3(row.x+across*row.rx,row.y-across*row.bank,row.z+across*row.rz)
          }
          const tangent=surface(next).sub(surface(road)).normalize()
          let low=Infinity,high=-Infinity,start=Infinity,end=-Infinity
          for(let vertex=0;vertex<vertices.count;vertex++){
            const across=(vertices.getX(vertex)-road.x)*road.rx+(vertices.getZ(vertex)-road.z)*road.rz
            const along=(vertices.getX(vertex)-road.x)*road.rz-(vertices.getZ(vertex)-road.z)*road.rx
            const rise=vertices.getY(vertex)-road.y+road.bank*across-road.grade*along
            low=Math.min(low,rise);high=Math.max(high,rise)
            const span=paintPoint.fromBufferAttribute(vertices,vertex).dot(tangent)
            start=Math.min(start,span);end=Math.max(end,span)
          }
          return {height:(high+low)/2,length:end-start}
        }
        const wheel=openWheel.wheels[1]
        const stamp=imprint(formula.base*.5,wheel.offset,0,0)
        const sliding=imprint(formula.base*.5,wheel.offset,-35,0)
        const panel=imprint(formula.length*.5,.6,0,0)
        const rolled=imprint(formula.length*.5,.6,0,-.33)
        stats.wheelScrape=stamp.height;stats.panelScrape=panel.height
        stats.directLength=stamp.length;stats.slideLength=sliding.length
        assert.ok(Math.abs(stamp.height-((wheel.rollingRadius??wheel.radius)+(wheel.bump??0)))<.012)
        assert.ok(Math.abs(sliding.height-stamp.height)<.006)
        assert.ok(Math.abs(panel.height-.442)<.012&&rolled.height<panel.height)
        assert.ok(Math.abs(stamp.length-.48)<.001&&Math.abs(sliding.length-2.335)<.001)
        openWheel.clock=0;scene.userData.update(openWheel)
      }
    }
    const terrain=surfaces.filter(mesh=>mesh.name==='terrain-tile')
    const banks=[-1,1].map(side=>scene.getObjectByName(`glen-bank-${side}`).geometry.attributes.position)
    const foot=new Vector3(),edge=new Vector3()
    stats.toeCover=Infinity;stats.runoffGap=Infinity;stats.toeWidth=Infinity;stats.toeClear=Infinity
    const level=position=>{
      cast.ray.origin.set(position.x,position.y+60,position.z);cast.ray.direction.set(0,-1,0)
      hits.length=0;cast.intersectObjects(terrain,false,hits)
      assert.ok(hits.length>0)
      return hits[0].point.y
    }
    for(const [begin,end,bank] of [[354,405,banks[0]],[1950,2070,banks[1]],[2250,2298,banks[0]],[3255,3306,banks[0]],[3984,4029,banks[0]],[4317,4347,banks[1]],[4740,4878,banks[1]],[5010,5058,banks[0]]])for(let station=begin;station<=end;station+=3){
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
    const {corkscrewOaks,crestOaks,infieldOaks,fifthOaks,sixthOaks,rahalOaks,raineyOaks,tenthOak,eleventhOaks}=await import('../woodland.js')
    const {roadContact}=await import('../effects.js')
    const contact=roadContact(routePath,quality)
    const strips=['monterey-paving','monterey-green','monterey-gravel-right'].map(name=>scene.getObjectByName(name))
    const paving=strips[0].geometry.attributes
    const apronMaterial=strips[0].material
    assert.equal(apronMaterial.map.image.width,quality>.8?512:256)
    assert.equal(apronMaterial.bumpMap,quality>.8?apronMaterial.map:null)
    assert.equal(apronMaterial.map.image.data.length,2*apronMaterial.map.image.width**2)
    const apronWidth=[0,0]
    for(let vertex=0;vertex<paving.position.count;vertex++){
      const distance=paving.apronProfile.getX(vertex),near=paving.apronProfile.getY(vertex),far=paving.apronProfile.getZ(vertex)
      const row=routePath.get(Math.round(distance/routePath.step))
      assert.ok(Math.abs(near+far+1.63-row.apronEdge)<.0001)
      assert.ok(Math.abs(6.7*paving.uv.getX(vertex)-paving.position.getX(vertex))<.0001)
      assert.ok(Math.abs(6.7*paving.uv.getY(vertex)-paving.position.getZ(vertex))<.0001)
      const bend=distance>3000?1:0
      const origin=routePath.get(Math.round((bend?3290:459)/routePath.step))
      const across=paving.apronPlane.getY(vertex)+origin.width+1.63,along=paving.apronPlane.getX(vertex)
      assert.ok(Math.abs(origin.x+across*origin.rx+along*origin.rz-paving.position.getX(vertex))<.0001)
      assert.ok(Math.abs(origin.z+across*origin.rz-along*origin.rx-paving.position.getZ(vertex))<.0001)
      apronWidth[bend]=Math.max(apronWidth[bend],near+far)
    }
    stats.apronWidth=apronWidth.map(value=>Math.round(value*100)/100)
    assert.deepEqual(stats.apronWidth,[10.67,9.17])
    const green=strips[1].material
    assert.equal(green.roughness,(wet?.31:.76)*(quality>.8?255/217:1))
    assert.equal(green.bumpMap,green.roughnessMap)
    assert.equal(!!green.bumpMap,quality>.8)
    const greenUv=strips[1].geometry.attributes.uv
    let minUv=1,maxUv=0
    for(let vertex=0;vertex<greenUv.count;vertex++){
      const across=greenUv.getX(vertex)*green.map.repeat.x+green.map.offset.x
      const along=greenUv.getY(vertex)*green.map.repeat.y+green.map.offset.y
      assert.ok(across>=-.001&&across<=1.001)
      minUv=Math.min(minUv,along);maxUv=Math.max(maxUv,along)
    }
    assert.ok(Math.abs(minUv)<.01&&Math.abs(1-maxUv)<.01)
    stats.apronSamples=0;stats.apronError=0;stats.apronClearance=Infinity
    cast.ray.direction.set(0,-1,0)
    for(const [index,row] of routePath.points.entries()){
      const next=routePath.get(index+1)
      if(!row.apronEdge||!next.apronEdge)continue
      const target=new Vector3()
      for(const fraction of [.17,.65,.87])for(const radial of [.03,.37,.68,.97])for(const paved of [true,false]){
        const lateral=point=>point.width+(paved?1.63+radial*(point.apronEdge-1.63):point.apronEdge+radial*(5.52-point.railInsetRight-point.apronEdge))
        const from=lateral(row),to=lateral(next)
        target.lerpVectors(row,next,fraction)
        target.x+=(1-fraction)*from*row.rx+fraction*to*next.rx
        target.z+=(1-fraction)*from*row.rz+fraction*to*next.rz
        cast.ray.origin.copy(target);cast.ray.origin.y+=10
        hits.length=0;cast.intersectObjects(strips,false,hits)
        assert.equal(hits.length,1,`${index} ${fraction} ${radial} ${hits.map(hit=>hit.object.name)}`)
        assert.equal(hits[0].object.name,paved?row.greenApron?'monterey-green':'monterey-paving':'monterey-gravel-right')
        const height=contact.roadHeight(index,target.x,target.z,NaN)-.009
        stats.apronError=Math.max(stats.apronError,Math.abs(height-hits[0].point.y))
        hits.length=0;cast.intersectObjects(surfaces,false,hits)
        if(hits.length)stats.apronClearance=Math.min(stats.apronClearance,height-hits[0].point.y)
        stats.apronSamples++
      }
    }
    assert.ok(stats.apronSamples===2448&&stats.apronError<.0002&&stats.apronClearance>0,JSON.stringify(stats))
    const rightGravel=scene.getObjectByName('monterey-gravel-right'),leftGravel=scene.getObjectByName('monterey-gravel-left')
    stats.trapSamples=0;stats.trapError=0;stats.trapClearance=Infinity
    for(const [start,end,side] of [[600,1290,-1],[1422,1782,1],[1935,2175,1],[2331,2508,1],[2490,2583,-1],[2619,2949,1],[2880,3207,-1]])for(let index=Math.round(start/routePath.step);index<Math.round(end/routePath.step);index++){
      const row=routePath.get(index),next=routePath.get(index+1)
      for(const fraction of [.17,.65,.87])for(const radial of [.03,.37,.68,.97]){
        const lateral=point=>{
          const start=side>0?point.apronEdge??1.63:1.63
          return -side*(point.width+start+radial*(5.52-start-railInset(point,side)))
        }
        const from=lateral(row),to=lateral(next)
        cast.ray.origin.lerpVectors(row,next,fraction)
        cast.ray.origin.x-=(1-fraction)*from*row.rx+fraction*to*next.rx
        cast.ray.origin.z-=(1-fraction)*from*row.rz+fraction*to*next.rz
        cast.ray.origin.y+=10
        hits.length=0;cast.intersectObject(side<0?leftGravel:rightGravel,false,hits)
        assert.equal(hits.length,1)
        const height=contact.roadHeight(index,cast.ray.origin.x,cast.ray.origin.z,NaN)-.009
        stats.trapError=Math.max(stats.trapError,Math.abs(height-hits[0].point.y))
        hits.length=0;cast.intersectObjects(surfaces,false,hits)
        if(hits.length&&height-hits[0].point.y<stats.trapClearance){
          stats.trapClearance=height-hits[0].point.y
          stats.closestTrap=[index,fraction,radial,hits[0].object.name,hits[0].faceIndex]
        }
        stats.trapSamples++
      }
    }
    assert.ok(stats.trapSamples===8868&&stats.trapError<.0002&&stats.trapClearance>0,JSON.stringify(stats))
    const nets=scene.children.filter(item=>item.name.startsWith('monterey-net-'))
    const cables=scene.children.filter(item=>item.name.startsWith('monterey-cable-'))
    assert.ok(nets.length===2&&cables.length===2)
    const posts=scene.children.filter(item=>item.geometry?.name==='monterey-posts')
    const {barrierRows}=await import('../world.js')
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
    const ridge=raineyOaks.map(oak=>{
      const point=routePath.get(Math.round(oak.station/routePath.step))
      return {east:point.x+oak.offset*point.rx,south:point.z+oak.offset*point.rz,station:oak.station}
    })
    const tenth=routePath.get(Math.round(tenthOak.station/routePath.step))
    const tenthEast=tenth.x+tenthOak.offset*tenth.rx,tenthSouth=tenth.z+tenthOak.offset*tenth.rz
    stats.tenthOak=0
    const approach=crestOaks(routePath),fifth=fifthOaks(routePath),sixth=sixthOaks(routePath),rahal=rahalOaks(routePath)
    const infield=infieldOaks(routePath),eleventh=eleventhOaks(routePath)
    const survey=[...approach,...infield,...fifth,...sixth,...rahal,...eleventh]
    const crestSite=woodlandClearance(routePath)
    crestSite.reserveOaks()
    stats.crestDiameterError=0;stats.crestContact=0;stats.crestGap=Infinity;stats.crestMeadow=0;stats.bowlOaks=0
    // All tree batches now have LOD margins. Only surveyed oaks keep 3D foliage at distance.
    const forms=new Set(groves.map(mesh=>mesh.geometry).filter(geometry=>geometry.userData.canopyShade))
    function leaves(geometry){
      const {position,uv}=geometry.attributes,keys=new Set()
      for(let index=0;index<position.count;index++)if(uv.getX(index)>.25){
        keys.add([position.getX(index),position.getY(index),position.getZ(index),uv.getX(index),uv.getY(index)].join(','))
      }
      return keys
    }
    assert.equal(forms.size,3)
    stats.heldLeaves=0
    for(const form of forms){
      const near=leaves(form.userData.near),far=leaves(form)
      assert.ok(far.size>330&&far.size<near.size)
      for(const vertex of far)assert.ok(near.has(vertex))
      stats.heldLeaves+=far.size
    }
    stats.raineyGap=Infinity;stats.raineyContact=0
    for(const mesh of groves)for(let index=0;index<mesh.count;index++){
      mesh.getMatrixAt(index,matrix)
      root.setFromMatrixPosition(matrix)
      if(Math.hypot(root.x-tenthEast,root.z-tenthSouth)<.0001){
        stats.tenthOak++
        assert.ok(free.meadow(root.x,root.z)<0)
        cast.ray.origin.set(root.x,root.y+80,root.z);cast.ray.direction.set(0,-1,0)
        hits.length=0;cast.intersectObjects(surfaces,false,hits)
        assert.ok(Math.abs(hits[0]?.point.y-root.y)<.001)
        continue
      }
      const crest=survey.find(oak=>Math.hypot(oak.east-root.x,oak.south-root.z)<.0001)
      if(crest){
        assert.ok(!crest.found)
        crest.found=true
        const width=Math.hypot(matrix.elements[0],matrix.elements[2])
        const radius=width*mesh.geometry.userData.crownRadius
        stats.crestDiameterError=Math.max(stats.crestDiameterError,Math.abs(radius*2-crest.diameter))
        stats.crestGap=Math.min(stats.crestGap,crestSite(root.x,root.z)-radius)
        if(!approach.includes(crest))assert.ok(free.meadow(root.x,root.z)<0)
        else if(free.meadow(root.x,root.z)<0){
          if(crest.offset<0)stats.crestMeadow++
          else stats.bowlOaks++
        }
        cast.ray.origin.set(root.x,root.y+80,root.z);cast.ray.direction.set(0,-1,0)
        hits.length=0;cast.intersectObjects(surfaces,false,hits)
        assert.ok(hits.length>0)
        stats.crestContact=Math.max(stats.crestContact,Math.abs(hits[0].point.y-root.y))
        continue
      }
      const mapped=ridge.find(oak=>Math.hypot(oak.east-root.x,oak.south-root.z)<.0001)
      if(mapped){
        assert.ok(!mapped.found)
        mapped.found=true
        const width=Math.hypot(matrix.elements[0],matrix.elements[2])
        stats.raineyGap=Math.min(stats.raineyGap,free(root.x,root.z)-width*mesh.geometry.userData.crownRadius)
        cast.ray.origin.set(root.x,root.y+80,root.z);cast.ray.direction.set(0,-1,0)
        hits.length=0;cast.intersectObjects(surfaces,false,hits)
        assert.ok(hits.length>0)
        stats.raineyContact=Math.max(stats.raineyContact,Math.abs(hits[0].point.y-root.y))
      }
      const target=targets.find(oak=>Math.hypot(oak.east-root.x,oak.south-root.z)<.0001)
      if(!target){assert.ok(free.meadow(root.x,root.z)>0);continue}
      assert.ok(!target.crown)
      target.crown=root.clone()
      target.crown.y+=matrix.elements[5]*.87
    }
    stats.oaks=targets.filter(oak=>oak.crown).length
    stats.raineyOaks=ridge.filter(oak=>oak.found).length
    assert.deepEqual(ridge.filter(oak=>!oak.found),[])
    assert.ok(stats.raineyGap>-.001&&stats.raineyContact<.001,JSON.stringify(stats))
    stats.canopyShades=scene.userData.canopyShadeCount
    assert.equal(stats.tenthOak,1)
    stats.crestOaks=approach.filter(oak=>oak.found).length
    stats.infieldOaks=infield.filter(oak=>oak.found).length
    assert.equal(stats.infieldOaks,48)
    stats.eleventhOaks=eleventh.filter(oak=>oak.found).length
    assert.equal(stats.eleventhOaks,48)
    stats.fifthOaks=fifth.filter(oak=>oak.found).length
    assert.equal(stats.fifthOaks,92)
    stats.sixthOaks=sixth.filter(oak=>oak.found).length
    assert.equal(stats.sixthOaks,83)
    stats.rahalOaks=rahal.filter(oak=>oak.found).length
    assert.equal(stats.rahalOaks,32)
    assert.equal(rahal.filter(oak=>oak.offset<0).length,23)
    assert.equal(stats.crestMeadow,12)
    assert.equal(stats.bowlOaks,24)
    assert.deepEqual(survey.filter(oak=>!oak.found).map(oak=>[oak.station,oak.offset]),[])
    assert.ok(stats.crestContact<.001&&stats.crestGap>=-.001&&stats.crestDiameterError<.001,JSON.stringify(stats))
    assert.equal(stats.canopyShades,corkscrewOaks.length+raineyOaks.length+survey.length+1)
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
  if(timingSite){
    const patches=scene.getObjectByName('monza-tower-grove-shade')
    assert.equal(!!patches,quality>.8)
    if(patches){
      const {position,color}=patches.geometry.attributes
      stats.groveShades=position.count/37
      assert.equal(scene.userData.canopyShadeCount,stats.groveShades)
      assert.ok(stats.groveShades>42)
      stats.groveShadeError=0
      for(let index=0;index<position.count;index++){
        const offset=index%37
        if(offset>=25)assert.equal(color.getW(index),0)
        if(offset>0&&(offset-1)%4!==0)continue
        root.fromBufferAttribute(position,index)
        ray.origin.set(root.x,root.y+10,root.z)
        cast.set(ray.origin,ray.direction);hits.length=0;cast.intersectObjects(surfaces,false,hits)
        assert.ok(hits.length)
        stats.groveShadeError=Math.max(stats.groveShadeError,Math.abs(root.y-hits[0].point.y-.014))
      }
      assert.ok(stats.groveShadeError<.0002)
    }
  }
  for(const mesh of groves)for(let serial=0;serial<mesh.count;serial++){
    mesh.getMatrixAt(serial,matrix)
    root.setFromMatrixPosition(matrix)
    if(park){
      const radius=mesh.geometry.userData.crownRadius*Math.hypot(matrix.elements[0],matrix.elements[2])
      stats.crownGap=Math.min(stats.crownGap,free(root.x,root.z)-radius)
      if(timingSite){
        const deltaEast=root.x-timingSite.x,deltaSouth=root.z-timingSite.z
        const lateral=-deltaEast*timingSite.rx-deltaSouth*timingSite.rz-timingSite.width
        const advance=deltaEast*timingSite.rz-deltaSouth*timingSite.rx
        if(Math.abs(advance)<48&&lateral>0&&lateral<61){
          const gap=Math.hypot(Math.max(0,Math.abs(lateral-8.89)-2.51),Math.max(0,Math.abs(advance)-2.615))-radius
          stats.towerGroveGap=Math.min(stats.towerGroveGap,gap)
          stats.towerGrove[lateral<31?0:lateral<46?1:2]++
        }
      }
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
  if(spa){
    const {Drive}=await import('../drive.js')
    const sim=new Drive(routePath,cars[0],{quality,wet,damage,race:false})
    const crossing=scene.getObjectByName('eau-rouge-crossing'),portals=[]
    stats.descentWalls=[0,0];stats.descentGap=0;stats.descentRoof=0;stats.descentLights=0;stats.roofGap=0
    for(const id of [1,2]){
      let previous,previousRoof
      scene.traverse(mesh=>{
        if(mesh.name!==`spa-descent-${id}`)return
        for(let slot=0;slot<mesh.instanceMatrix.count;slot++){
          mesh.getMatrixAt(slot,matrix)
          if(Math.abs(matrix.elements[5]-.15)<.0001)stats.descentLights++
          const front=Math.abs(matrix.elements[5]-.84)<.0001
          if(!front&&Math.abs(matrix.elements[5]-.112)>.0001)continue
          const scale=Math.hypot(matrix.elements[8],matrix.elements[10])
          const end=.5*(1-(front?.16:.021)/scale)
          const start=new Vector3(0,0,end).applyMatrix4(matrix)
          if(front){
            if(previousRoof)stats.roofGap=Math.max(stats.roofGap,previousRoof.distanceTo(start))
            previousRoof=new Vector3(0,0,-end).applyMatrix4(matrix)
            stats.descentRoof++
            continue
          }
          if(previous)stats.descentGap=Math.max(stats.descentGap,previous.distanceTo(start))
          previous=new Vector3(0,0,-end).applyMatrix4(matrix)
          stats.descentWalls[id-1]++
        }
      })
    }
    assert.deepEqual(stats.descentWalls,[17,15])
    assert.ok(stats.descentGap<.001&&stats.roofGap<.001)
    assert.equal(stats.descentRoof,17)
    assert.equal(stats.descentLights,51)
    const chairs=[],audience=[],levels=new Map(),forward=new Vector3()
    scene.traverse(mesh=>{
      if(mesh.geometry?.name==='raidillon-audience'){
        const {gesture,position}=mesh.geometry.attributes
        assert.equal(gesture.count,position.count)
        assert.ok(mesh.geometry.userData.occupied<=mesh.geometry.userData.columns)
        audience.push({mesh,geometry:mesh.geometry})
      }
      if(mesh.geometry?.name!=='raidillon-seat')return
      chairs.push(mesh)
      for(let slot=0;slot<mesh.instanceMatrix.count;slot++){
        mesh.getMatrixAt(slot,matrix)
        forward.setFromMatrixColumn(matrix,2).normalize()
        root.setFromMatrixPosition(matrix)
        const level=Math.round(root.y*100)
        if(!levels.has(level))levels.set(level,[])
        levels.get(level).push(root.dot(forward))
      }
    })
    stats.seatShells=chairs.reduce((sum,mesh)=>sum+mesh.instanceMatrix.count,0)
    stats.hillFans=audience.reduce((sum,{mesh,geometry})=>sum+mesh.instanceMatrix.count*geometry.userData.occupied,0)
    stats.closeFans=audience.reduce((sum,{mesh,geometry})=>sum+(geometry.userData.close?mesh.instanceMatrix.count*geometry.userData.occupied:0),0)
    stats.frontFans=audience.reduce((sum,{mesh,geometry})=>sum+(geometry.userData.front?mesh.instanceMatrix.count*geometry.userData.occupied:0),0)
    assert.equal(stats.seatShells,quality>.8?4600-12*17:0)
    assert.equal(audience.reduce((sum,{mesh,geometry})=>sum+mesh.instanceMatrix.count*geometry.userData.columns,0),stats.seatShells)
    assert.ok(quality>.8?stats.hillFans>3500&&stats.hillFans<stats.seatShells:!stats.hillFans)
    assert.ok(quality>.8?stats.closeFans>900&&stats.closeFans<1230:!stats.closeFans)
    assert.ok(quality>.8?stats.frontFans>350&&stats.frontFans<500:!stats.frontFans)
    assert.equal(levels.size,quality>.8?18:0)
    if(quality>.8){
      let aisles=0
      stats.seatPitch=Infinity;stats.aisleWidth=Infinity
      for(const row of levels.values()){
        row.sort((left,right)=>left-right)
        for(let index=1;index<row.length;index++){
          const pitch=row[index]-row[index-1]
          stats.seatPitch=Math.min(stats.seatPitch,pitch)
          if(pitch>1.4){aisles++;stats.aisleWidth=Math.min(stats.aisleWidth,pitch-.456)}
        }
      }
      assert.equal(aisles,54)
      assert.ok(stats.seatPitch>.5&&stats.aisleWidth>1.65)
    }
    stats.mown=0;stats.maxGrass=0
    const grassSize=new Vector3(),slope=new Vector3()
    for(const station of [830,1030,1180]){
      const point=routePath.get(Math.round(station/routePath.step))
      sim.x=point.x;sim.y=point.y;sim.z=point.z
      scene.userData.update(sim)
      if(quality>.8&&station===830)assert.ok(chairs.every(mesh=>!mesh.visible))
      if(quality>.8&&station===1180)assert.ok(chairs.some(mesh=>mesh.visible))
      if(quality>.8&&station===830)assert.ok(audience.every(({mesh,geometry})=>mesh.geometry!==geometry))
      if(quality>.8&&station===1180)assert.ok(audience.some(({mesh,geometry})=>mesh.visible&&mesh.geometry===geometry))
      scene.traverse(mesh=>{
        if(!mesh.visible||!mesh.name.startsWith('vegetation-lawn-'))return
        for(let index=0;index<mesh.count;index++){
          mesh.getMatrixAt(index,matrix)
          grassSize.setFromMatrixScale(matrix)
          slope.setFromMatrixColumn(matrix,1).normalize()
          assert.ok(slope.y>.95)
          stats.maxGrass=Math.max(stats.maxGrass,grassSize.y)
          stats.mown++
        }
      })
    }
    assert.ok(stats.mown>100&&stats.maxGrass<.124)
    const stream=scene.getObjectByName('eau-rouge-stream').geometry
    const shore=scene.getObjectByName('eau-rouge-bank').geometry
    const water=stream.attributes.position,banks=shore.attributes.position
    function creekRows(geometry,stride){
      const {position,uv}=geometry.attributes,rows=new Map()
      assert.equal(position.count,uv.count)
      assert.equal(position.count%stride,0)
      let previous,breaks=0,cursor=0
      for(let base=0;base<position.count;base+=stride){
        const station=uv.getY(base)
        const portal=previous<0&&station>0
        if(portal)breaks++
        if(base)assert.ok(station>previous&&(portal||(station-previous)*11<=(quality>.8?2:4)+.001))
        for(let index=base+1;index<base+stride;index++){
          assert.equal(uv.getY(index),station)
          assert.ok(uv.getX(index)>uv.getX(index-1))
          if(!base||portal)continue
          for(const corner of [index-stride-1,index-1,index,index-stride-1,index,index-stride]){
            assert.equal(geometry.index.getX(cursor++),corner)
          }
        }
        rows.set(station,base)
        previous=station
      }
      assert.equal(breaks,1)
      assert.equal(cursor,geometry.index.count)
      return rows
    }
    const streamRows=creekRows(stream,3),bankRows=creekRows(shore,10)
    assert.equal(bankRows.size,streamRows.size+2)
    for(const [station,base] of streamRows){
      const row=bankRows.get(station)
      assert.ok(row!==undefined)
      for(const side of [-1,1]){
        const edge=new Vector3().fromBufferAttribute(water,base+1+side)
        const inside=row+(side<0?4:5)
        const toe=new Vector3().fromBufferAttribute(banks,inside)
        const lip=new Vector3().fromBufferAttribute(banks,inside+side)
        const end=base===0||base===water.count-3
        assert.ok(Math.abs(toe.y-edge.y-(end?.09:-.18))<.001)
        assert.ok(Math.abs(Math.hypot(edge.x-toe.x,edge.z-toe.z)-.3)<.001)
        const overlap=toe.lerp(lip,.3/.36)
        assert.ok(Math.hypot(overlap.x-edge.x,overlap.z-edge.z)<.001)
        assert.ok(overlap.y-edge.y>.077&&overlap.y-edge.y<.125)
      }
    }
    const tiles=surfaces.filter(mesh=>mesh.name==='terrain-tile')
    for(const [station,row] of bankRows)if(!streamRows.has(station)){
      assert.ok(row===0||row===banks.count-10)
      const adjacent=shore.attributes.uv.getY(row===0?10:row-10)
      assert.ok(Math.abs(Math.abs(station-adjacent)*11-1.5)<.001)
      for(let vertex=row;vertex<row+10;vertex++){
        cast.ray.origin.fromBufferAttribute(banks,vertex);cast.ray.direction.set(0,1,0)
        hits.length=0;cast.intersectObjects(tiles,false,hits)
        assert.ok(hits.length&&hits[0].distance>.17)
      }
    }
    scene.traverse(mesh=>{if(mesh.name.startsWith('eau-rouge-portal-'))portals.push(mesh)})
    assert.equal(portals.length,2)
    const checkRange=(origin,near,far,read,full,reduced)=>{
      const middle=(near+far)*.5
      for(const [distance,count] of [[0,full],[middle,full],[far+1,reduced],[middle,reduced],[near-1,full]]){
        sim.x=origin.x+distance;sim.z=origin.z
        scene.userData.update(sim)
        assert.equal(read(),count)
      }
    }
    const valley=routePath.get(Math.round((routePath.track.landmarks[1].distance+24)/routePath.step))
    stats.crossingTrim=quality>.8?144:0
    const capacity=crossing.instanceMatrix.count
    checkRange(valley,108,126,()=>crossing.count,capacity,capacity-stats.crossingTrim)
    const chalet=scene.getObjectByName('eau-rouge-chalet'),panes=scene.getObjectByName('eau-rouge-glazing')
    const house=routePath.get(Math.round(864/routePath.step)),parts=chalet.instanceMatrix.count
    const trim=quality>.8?266:0
    stats.glazing=panes?.count??0
    assert.equal(stats.glazing,quality>.8?32:0)
    checkRange(house,124,145,()=>chalet.count,parts,parts-trim)
    if(panes)checkRange(house,124,145,()=>panes.visible,true,false)
    const foundation=scene.getObjectByName('eau-rouge-foundation')
    sim.x=house.x+150;sim.z=house.z;scene.userData.update(sim)
    const fixed=foundation.count
    stats.steps=(foundation.count-8)/2
    stats.stairTrim=foundation.instanceMatrix.count-fixed
    assert.ok(quality>.8?stats.stairTrim>80:stats.stairTrim===0)
    assert.ok(stats.steps>=1&&Number.isInteger(stats.steps))
    for(let index=8;index<foundation.count;index+=2){
      foundation.getMatrixAt(index,matrix)
      root.setFromMatrixPosition(matrix)
      cast.ray.origin.set(root.x,root.y+15,root.z);cast.ray.direction.set(0,-1,0)
      hits.length=0;cast.intersectObjects(surfaces,false,hits)
      assert.ok(hits.length&&root.y-matrix.elements[5]/2<hits[0].point.y)
    }
    checkRange(house,124,145,()=>foundation.count,foundation.instanceMatrix.count,fixed)
    if(quality>.8){
      const post=new Vector3(),tread=new Vector3(),size=new Vector3()
      let supports=0
      for(let index=fixed;index<foundation.count;index++){
        foundation.getMatrixAt(index,matrix)
        size.setFromMatrixScale(matrix)
        if(Math.abs(size.y-.055)>.0001||Math.abs(size.x-.126)>.0001)continue
        post.setFromMatrixPosition(matrix)
        const step=Math.max(0,supports%(stats.steps+1)-1)
        foundation.getMatrixAt(9+step*2,matrix)
        tread.setFromMatrixPosition(matrix)
        const overlap=tread.y+matrix.elements[5]/2-post.y+size.y/2
        assert.ok(overlap>.004&&overlap<.006)
        supports++
      }
      assert.equal(supports,2*(stats.steps+1))
    }
    const rocks=scene.getObjectByName('eau-rouge-rocks')
    if(quality>.8){
      sim.x=house.x+400;sim.z=house.z;scene.userData.update(sim)
      stats.pebbles=rocks.instanceMatrix.count-rocks.count
      assert.ok(stats.pebbles>900&&rocks.count>0)
    }else assert.equal(rocks,undefined)
    stats.portalTrim=[]
    const steps=quality>.8?23:11,outline=(4*steps+18)*6
    for(const {geometry} of portals){
      const point=index=>new Vector3().fromBufferAttribute(geometry.attributes.position,index)
      const left=point(0),right=point((steps-1)*16+1)
      assert.ok(Math.abs(left.distanceTo(right)-4.96)<.001)
      const center=left.lerp(right,.5),surface=new Vector3()
      center.y-=.403
      let contact=Infinity
      for(let index=1;index<water.count;index+=3)contact=Math.min(contact,center.distanceTo(surface.fromBufferAttribute(water,index)))
      assert.ok(contact<.001)
      const full=geometry.index.count
      assert.equal(geometry.attributes.uv?.count??0,quality>.8?geometry.attributes.position.count:0)
      stats.portalTrim.push((full-outline)/3)
      assert.ok(quality>.8?full>outline:full===outline)
      checkRange(center,150,174,()=>Math.min(full,geometry.drawRange.count),full,outline)
      if(rocks){sim.x=center.x;sim.z=center.z;scene.userData.update(sim);assert.equal(rocks.count,rocks.instanceMatrix.count)}
    }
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
  if(timingSite)assert.ok(stats.towerGroveGap>6&&stats.towerGrove.every(count=>count>=5))
  assert.ok(stats.bank>50&&stats.land>50&&stats.error<.0001)
  scene.userData.dispose()
}
if(process.argv.includes('--bridge')){
  const {surroundings}=await import('../scenery.js')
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
