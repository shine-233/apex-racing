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
  const lesmoSigns=[],bleachers=[],faces=[],woodland=[],supports=[],banks=[],ladders=[],rungs=[]
  const cantilevers=[],footings=[],meshFences=[],pylons=[]
  const displayParts=new Map(),decks=[],canopies=[],beams=[],standBatches=[],cameras=[],tripods=[],risers=[],rails=[],handles=[]
  const desks=[],cases=[],legsOfDesks=[],headsets=[]
  const banners=[],clamps=[]
  let cameraVertices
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
    if(mesh.geometry.userData.terraceBanner)banners.push(mesh)
    if(mesh.geometry.userData.crew)for(let serial=0;serial<mesh.count;serial++){
      mesh.getMatrixAt(serial,matrix);headsets.push(matrix.clone())
    }
    if(mesh.geometry.userData.broadcastCamera||mesh.geometry.type==='CylinderGeometry'){
      if(mesh.geometry.userData.broadcastCamera)cameraVertices=mesh.geometry.attributes.position
      for(let serial=0;serial<mesh.count;serial++){
        mesh.getMatrixAt(serial,matrix);size.setFromMatrixScale(matrix)
        const isLeg=Math.abs(size.x-.064)<.0001&&Math.abs(size.y-Math.hypot(.46,1.14))<.0001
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
      if(Math.abs(size.x-3.652)<.0001&&Math.abs(size.z-4.786)<.0001){stats.platforms++;register(decks)}
      if(Math.abs(size.x-3.764)<.0001&&Math.abs(size.z-4.418)<.0001){stats.exitDecks++;register(decks)}
      if(Math.abs(size.x-4.054)<.0001&&Math.abs(size.z-1.598)<.0001){stats.shades++;register(canopies)}
      if(Math.abs(size.x-.114)<.0001&&Math.abs(size.y-2.856)<.0001)register(beams)
      if(Math.abs(size.x-2.232)<.0001&&Math.abs(size.y-.456)<.0001)register(risers)
      if(Math.abs(size.x-.631)<.0001&&Math.abs(size.z-2.827)<.0001)register(desks)
      if(Math.abs(size.x-.673)<.0001&&Math.abs(size.z-.893)<.0001)register(cases)
      if(Math.abs(size.x-.529)<.0001&&Math.abs(size.z-.074)<.0001&&Math.abs(size.y-.992)<.0001)register(legsOfDesks)
      if(Math.abs(size.x-.128)<.0001&&Math.abs(size.y-.091)<.0001&&Math.abs(size.z-.067)<.0001)clamps.push(new Vector3().setFromMatrixPosition(matrix))
      if(Math.abs(size.x-.069)<.0001&&Math.abs(size.y-.067)<.0001&&size.z>4)rails.push(matrix.clone())
      if(mesh.geometry.userData.terraceSupport){
        if(Math.abs(size.x-.183)<.0001||Math.abs(size.x-.157)<.0001)register(supports)
        if(Math.abs(size.x-.073)<.0001)ladders.push(matrix.clone())
      }
      if(Math.abs(size.x-.787)<.0001&&Math.abs(size.y-.046)<.0001&&Math.abs(size.z-.089)<.0001)rungs.push(matrix.clone())
    }
  })
  const cast=new Raycaster(),hits=[]
  stats.clearance=Infinity;stats.landings=0;stats.treads=0;stats.exposure=Infinity;stats.anchorage=Infinity
  stats.antiSlip=0;stats.bridgeLights=0;stats.downpipes=0
  for(const station of [1611,4389]){
    const bridge=scene.getObjectByName(`monza-bridge-${station}`),flights=scene.getObjectByName(`monza-stairs-${station}`)
    assert.ok(bridge&&flights)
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
  stats.trackingSamples=0;stats.clearOfFence=0;stats.maxPan=0;stats.maxDownTilt=0
  stats.observers=0;stats.desks=desks.length;stats.groundingGap=0
  stats.banners=0;stats.clampOffset=0;stats.billowing=0;stats.bannerBatches=0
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
    for(let frame=1;frame<=32;frame++){
      sim.clock=frame/8;scene.userData.update(sim)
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
        const delta=target.sub(pivot),ahead=delta.dot(front),reach=Math.hypot(delta.x,delta.z)
        assert.ok(ahead>=4&&reach<=56)
        stats.maxPan=Math.max(stats.maxPan,Math.abs(Math.atan2(delta.dot(side),ahead)))
        stats.maxDownTilt=Math.max(stats.maxDownTilt,Math.atan2(-delta.y,reach))
        cast.far=delta.length();cast.set(pivot,delta.normalize())
        hits.length=0;cast.intersectObjects(meshFences,false,hits)
        if(!hits.length)stats.clearOfFence++
        else assert.ok(lane*point.rx*front.x+lane*point.rz*front.z<0,`Unexpected fence hit at ${closest}, offset ${offset}, lane ${lane}`)
        stats.trackingSamples++
      }
      const fence=rails.filter(rail=>distance(rail)<3)
      assert.equal(fence.length,4)
      const top=Math.max(...fence.map(rail=>rail.elements[13]+.5*rail.elements[5]))
      for(let sample=0;sample<=16;sample++){
        const tilt=-.48+.67*sample/16
        for(let index=0;index<cameraVertices.count;index++){
          const height=rigs[0].elements[13]+cameraVertices.getX(index)*Math.sin(tilt)+cameraVertices.getY(index)*Math.cos(tilt)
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
  console.log(stats)
  assert.equal(stats.trackingSamples,settings.quality>.8?27:0)
  assert.ok(stats.bannerBatches<=4&&(!banners.length||stats.bannerBatches>0))
  assert.equal(stats.observers,settings.quality>.8?4:0)
  assert.ok(stats.groundingGap<.001)
  assert.ok(stats.clearOfFence>=stats.trackingSamples*2/3)
  assert.ok(stats.maxPan<1.26&&stats.maxDownTilt<.48)
  assert.ok(stats.approachAngle<40&&stats.approachViews===99&&stats.faceGap<.03)
  assert.ok(stats.panelSamples===45&&stats.panelDepth>.52&&stats.panelExposure>.17)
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
  if(spa){stats.posts=0;stats.platforms=0;stats.hillGap=0}
  const station=point=>(point.x-start.x)*start.rz-(point.z-start.z)*start.rx
  const sample=layer=>{
    const rear=new Vector3(0,0,.5).applyMatrix4(matrix),front=new Vector3(0,0,-.5).applyMatrix4(matrix)
    seams[layer].push({rear,front,station:station(rear)})
  }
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
