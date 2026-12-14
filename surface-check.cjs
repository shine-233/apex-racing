const assert=require('node:assert/strict')

async function kerbTransitions(path,expectedEnds,expectedPaint){
  const {wheelRoad,roadProfile}=await import('./tyres.js')
  let transitions=0,painted=0
  for(const [index,point] of path.points.entries())for(const side of [-1,1]){
    const mask=side<0?1:2
    const ramp=point.kerbMask&mask
    const entering=ramp&&!(path.get(index-1).kerbMask&mask)
    const leaving=ramp&&!(path.get(index+1).kerbMask&mask)
    const flat=point.kerbMask&(mask<<2)
    if(!entering&&!leaving&&!flat)continue
    const station=(index+.5)*path.step,wheel={side,treadWidth:.3}
    const local=wheelRoad(path,point,station,wheel)
    const rise=roadProfile(wheel,path,local,.75,station,30,side*(local.width+.75))
    if(flat){
      assert.equal(rise,0)
      assert.equal(wheel.paintShare,1)
      if(!(path.get(index-1).kerbMask&(mask<<2)))painted++
    }else{
      const scale=point.lowKerb&&side>0?.5:1
      assert.ok(rise>.02*scale&&rise<.04*scale)
      assert.ok(Math.abs(wheel.curb-.355*scale)<1e-8)
      transitions++
    }
  }
  assert.equal(transitions,expectedEnds)
  assert.equal(painted,expectedPaint)
}

async function glenSurface(path){
  const {wheelRoad,roadProfile,groundGrip}=await import('./tyres.js')
  const {unpaved}=await import('./weather-cover.js')
  const {railInset,hasCatchFence}=await import('./surface.js')
  function sample(station,side,edge,distance=0){
    const wheel={side,treadWidth:.3}
    const row=path.get(Math.floor(station/path.step))
    const local=wheelRoad(path,row,station,wheel)
    const height=roadProfile(wheel,path,local,edge,station,30,side*(local.width+edge),distance)
    return {...wheel,height}
  }
  const start=sample(321,1,.75),ramp=sample(322.5,1,.75),low=sample(325.5,1,.75)
  const standard=sample(3301.5,1,.75),fall=sample(3415.5,1,.75)
  assert.equal(start.height,0)
  assert.equal(start.curb,0)
  assert.ok(Math.abs(ramp.height*2-low.height)<1e-8)
  assert.ok(Math.abs(standard.height-2*low.height)<1e-8)
  assert.ok(Math.abs(standard.curb-2*fall.curb)<1e-8)
  assert.equal(sample(3417,1,.75).curbShare,0)
  for(const [station,side] of [[3996,-1],[4764,1]]){
    const row=path.get(station/path.step)
    for(const share of [0,.25,.5,.75,1]){
      const wheel=sample(station,side,row.gravelEdge+(share-.5)*.3)
      assert.ok(Math.abs(wheel.gravelShare-share)<1e-8)
      assert.ok(Math.abs(unpaved(wheel)-share)<1e-8)
      assert.equal(wheel.paintShare,0)
    }
  }
  for(const station of [3951,4095,4692,4875]){
    const point=path.get(station/path.step)
    assert.equal(point.gravelEdge,5.52-railInset(point,point.gravelSide))
  }
  for(const [station,side,portion] of [[3978,-1,.18],[4014,-1,.61],[4053,-1,.48],[4716,1,.12],[4782,1,.55],[4842,1,.55]]){
    const row=path.get(station/path.step),rail=5.52-railInset(row,side)
    assert.ok(Math.abs((rail-row.gravelEdge)/(rail-1.56)-portion)<1e-8)
    const next=path.get(station/path.step+1),center=(row.gravelEdge+next.gravelEdge)/2
    const transition=sample(station+path.step*.5,side,center)
    assert.ok(Math.abs(transition.gravelShare-.5)<1e-8)
    assert.equal(sample(station+path.step*.5,-side,center).gravelShare,0)
  }
  assert.equal(hasCatchFence('US5',4300,-1),true)
  assert.equal(hasCatchFence('US5',4300,1),false)
  const dry={path,settings:{wet:false},car:{type:'GT'}}
  assert.equal(groundGrip(dry,sample(1986,1,6)),1)
  assert.equal(groundGrip(dry,sample(1965,1,6)),1)
  assert.equal(sample(1890,1,1.05).paintShare,.5)
  assert.equal(sample(1890,1,1.24).paintShare,0)
  assert.equal(sample(1800,1,1.56).looseShare,.5)
  for(const lap of [-1,0,1]){
    const offset=lap*path.track.length
    const painted=sample(offset+1980,1,6)
    assert.ok(painted.paintShare>.999)
    assert.ok(Math.abs(groundGrip(dry,painted)-.89)<1e-8)
    assert.equal(sample(offset+1986,1,6).paintShare,0)
    assert.equal(sample(offset+1980,-1,6).paintShare,0)
    assert.ok(Math.abs(sample(offset+1980,1,3).paintShare-.5)<1e-8)
    assert.ok(Math.abs(sample(offset+4346.2,1,8.4).paintShare-.52)<1e-8)
    assert.equal(sample(offset+4346.2,1,5).paintShare,0)
    for(const distance of [-1,1]){
      const line=sample(offset+4346.2,1,8.4,distance)
      assert.ok(Math.abs(line.paintShare-.156/.95)<1e-8)
      assert.ok(Math.abs(sample(offset+1978.223,1,6,distance).paintShare-.5)<1e-8)
      assert.ok(sample(offset+4346.2,1,8.7,distance).paintShare>.15)
    }
  }
}

async function runoffContact(glen,laguna){
  const {roadContact}=await import('./effects.js')
  const {pitSide,railInset}=await import('./surface.js')
  for(const path of [glen,laguna])for(const quality of [.8,1.5]){
    const {roadHeight}=roadContact(path,quality)
    function check(index,side,margin,rise){
      const point=path.get(index),across=side*(point.width+margin)
      const east=point.x+across*point.rx,south=point.z+across*point.rz
      const expected=point.y-across*point.bank+rise+.009
      const sampled=roadHeight(index,east,south,NaN)
      assert.ok(Math.abs(sampled-expected)<1e-7,`${path.track.id} ${index} ${side} ${margin}: ${sampled} vs ${expected}`)
    }
    check(0,pitSide(path.track.id),3,-.006)
    if(path===glen){
      check(630,1,.75,.003)
      check(660,1,9,-.006-.01*(9-1.56)/(13.5-1.56))
      check(1540,-1,1.73,-.012)
      for(const [index,side] of [[1332,-1],[1588,1]]){
        const row=path.get(index),rail=5.52-railInset(row,side)
        check(index,side,(row.gravelEdge+rail)/2,.005)
      }
    }else{
      const index=path.points.findIndex(row=>railInset(row,1)<-8)
      assert.ok(index>=0)
      check(index,1,(1.63+5.52-railInset(path.get(index),1))/2,-.012)
      check(index,1,1.6,-.006)
    }
  }
}

async function lagunaBrakes(path){
  const {lagunaKerbColor,lagunaMarkers,markerInterval}=await import('./laguna.js')
  const {pitShoulder}=await import('./surface.js')
  let count=0
  for(const bend of path.track.landmarks){
    const zone=lagunaMarkers(bend)
    if(!zone)continue
    const side=bend.direction==='R'?-1:1
    const first=zone.entry-markerInterval
    if([5,6,10,11].includes(bend.turn))assert.ok(Math.abs(first-bend.entry)<1e-8)
    if(bend.turn===2){
      const third=first-2*markerInterval
      const row=path.get(Math.floor(third/path.step))
      assert.ok(row.kerbMask&2)
      assert.equal(lagunaKerbColor(third,side),0xf3f1e7)
    }
    for(let order=1;order<=4;order++){
      const station=zone.entry-order*markerInterval
      assert.ok(station<bend.distance&&!pitShoulder(path.track,station,side))
      count++
    }
  }
  assert.equal(count,32)
}

async function lagunaLips(path){
  const {lipCoverage,yellowLip}=await import('./laguna.js')
  const {wheelRoad,roadProfile}=await import('./tyres.js')
  const {roadContact}=await import('./effects.js')
  const {roadHeight}=roadContact(path,.8)
  const center=(yellowLip.inner+yellowLip.outer)/2
  let starts=0,ends=0
  for(const [index,point] of path.points.entries()){
    const next=path.get(index+1)
    if(!point.lip&&!next.lip)continue
    const side=Math.sign(point.lip||next.lip)
    assert.ok(point.kerbMask&(side<0?1:2))
    if(!point.lip)starts++
    if(!next.lip)ends++
    const station=(index+.5)*path.step
    const amplitude=Math.abs((point.lip??0)+(next.lip??0))*.5
    for(const width of [.125,.3,.405]){
      const wheel={side,treadWidth:width}
      const local=wheelRoad(path,point,station,wheel)
      const base=roadProfile(wheel,path,{...local,lip:0},center,station,40,side*(local.width+center))
      const rise=roadProfile(wheel,path,local,center,station,40,side*(local.width+center))
      const overlap=lipCoverage(center,width)
      assert.ok(Math.abs(rise-base-overlap*amplitude)<1e-8)
      assert.ok(wheel.curb>.2&&wheel.curb<=1)
      const yellow=Math.min(1,.37/width),redWhite=Math.max(0,.5-(center-1.05)/width)
      assert.ok(Math.abs(wheel.curbShare+wheel.paintShare-yellow-redWhite)<1e-9)
      const opposite=-side*(local.width+center)
      const other=roadProfile(wheel,path,local,center,station,40,opposite)
      assert.equal(other,roadProfile(wheel,path,{...local,lip:0},center,station,40,opposite))
    }
    const stripe={side,treadWidth:.3}
    const local=wheelRoad(path,point,station,stripe)
    roadProfile(stripe,path,local,1.59,station,30,side*(local.width+1.59))
    assert.ok(Math.abs(stripe.paintShare-.08/.3)<1e-8)
    assert.ok(Math.abs(stripe.looseShare-.11/.3)<1e-8)
    if(point.lip){
      const across=side*(point.width+center)
      const height=roadHeight(index,point.x+point.rx*across,point.z+point.rz*across,NaN)
      assert.ok(Math.abs(height-(point.y-point.bank*across-.006+yellowLip.height+.009))<.003)
    }
  }
  assert.equal(starts,9)
  assert.equal(ends,9)
}

async function kerbGeometry(path,quality){
  const {Scene,FogExp2,MeshBasicMaterial,Vector3}=await import('three')
  const {roadHeight}=await import('./surface.js')
  const {kerbMesh}=await import('./world.js')
  const {raisedKerb}=await import('./tyres.js')
  const {roadContact}=await import('./effects.js')
  const scene=new Scene(),material=new MeshBasicMaterial(),tiles=[]
  const wall=path.track.width+5.52,contact=roadContact(path,quality)
  const offset=(point,across,rise)=>{
    const margin=across+Math.sign(across)*(point.width-path.track.width)
    return [point.x+point.rx*margin,roadHeight(point,margin,wall)+rise,point.z+point.rz*margin]
  }
  scene.fog=new FogExp2(0xffffff,.003)
  for(const side of [-1,1]){
    const active=(point,index)=>raisedKerb(path.track,point,(index+.5)*path.step,side)
    kerbMesh(scene,path,offset,side,material,quality,active,()=>0xffffff,tiles)
  }
  const samples=new Map(),direction=new Vector3()
  let paired=0,lips=0,worst=0,triangles=0,worstCenter=0
  const start=new Vector3(),middle=new Vector3(),end=new Vector3(),centroid=new Vector3()
  for(const {mesh} of tiles){
    const {position,normal,uv,color}=mesh.geometry.attributes
    const indices=mesh.geometry.index.array
    let nearest=0
    for(let offset=0;offset<indices.length;offset+=3){
      start.fromBufferAttribute(position,indices[offset])
      middle.fromBufferAttribute(position,indices[offset+1])
      end.fromBufferAttribute(position,indices[offset+2])
      centroid.copy(start).add(middle).add(end).multiplyScalar(1/3)
      direction.subVectors(middle,start).cross(end.sub(start))
      if(Math.abs(direction.y)<.01)continue
      let distance=Infinity
      const look=path.get(nearest)
      const local=Math.hypot(centroid.x-look.x,centroid.z-look.z)<18
      const first=local?nearest-5:0,last=local?nearest+5:path.count-1
      for(let serial=first;serial<=last;serial++){
        const row=path.get(serial)
        const gap=(centroid.x-row.x)**2+(centroid.z-row.z)**2
        if(gap<distance){distance=gap;nearest=serial}
      }
      const height=contact.roadHeight(nearest,centroid.x,centroid.z,NaN)
      worstCenter=Math.max(worstCenter,Math.abs(height-centroid.y-.009))
      triangles++
    }
    for(let index=0;index<position.count;index++){
      const across=uv.getX(index)
      if(Math.abs(normal.getY(index))<.5||across<.05||across>.95)continue
      const east=position.getX(index),south=position.getZ(index),height=position.getY(index)
      const key=[east,height,south].join(',')
      direction.fromBufferAttribute(normal,index)
      assert.ok(Math.abs(direction.length()-1)<1e-5)
      if(samples.has(key)){
        assert.ok(samples.get(key).distanceTo(direction)<1e-6)
        paired++
      }else samples.set(key,direction.clone())
      if(color.getX(index)-color.getZ(index)<.3)continue
      let nearest=0,distance=Infinity
      for(const [serial,row] of path.points.entries()){
        const gap=(east-row.x)**2+(south-row.z)**2
        if(gap<distance){distance=gap;nearest=serial}
      }
      const landing=contact.roadHeight(nearest,east,south,NaN)
      worst=Math.max(worst,Math.abs(landing-height-.009))
      lips++
    }
    mesh.geometry.dispose()
  }
  material.dispose()
  console.log(`${path.track.id} (${quality}): ${paired} matching kerb normals, ${lips} lip vertex contacts, peak offset ${(1000*worst).toFixed(3)} mm`)
  console.log(`${triangles} kerb face contacts, peak offset ${(1000*worstCenter).toFixed(3)} mm`)
  assert.ok(paired>300)
  assert.ok(triangles>10000&&worstCenter<.001)
  if(path.track.id==='US9')assert.ok(lips>250&&worst<.001)
  return {triangles,paired,lips,worstCenter,worst}
}

function glenSignals(scene,path,matrix){
  const lamps=scene.getObjectByName('glen-caution-lenses')
  assert.ok(lamps)
  const stations=[305,640,930,1212,1510,1871,2167,2514,2751,3151,3426,3901,4241,4630,4983]
  const sim={path,car:{width:1.92,length:4.48},side:0}
  const advance=(clock,speed,impact,count,signal)=>{
    Object.assign(sim,{clock,speed,impact})
    scene.userData.update(sim)
    assert.equal(lamps.count,count)
    assert.equal(lamps.visible,count>0)
    assert.equal(sim.trackSignal,signal)
  }
  const lens=slot=>{
    lamps.getMatrixAt(slot,matrix)
    return matrix.elements.slice(12,15)
  }
  for(const station of stations){
    const progress=station===4983?path.track.length+5:station+5
    const road=path.get(Math.round(progress/path.step))
    Object.assign(sim,{progress,road,x:road.x,y:road.y,z:road.z,yaw:road.yaw})
    scene.userData.resetTrackSignal(sim)
    advance(0,21,0,0,'')
    advance(.125,21,.6,1,'yellow')
    const lower=lens(0)
    const target=path.get(Math.round(station/path.step))
    const across=(lower[0]-target.x)*target.rx+(lower[2]-target.z)*target.rz
    const along=(lower[0]-target.x)*target.rz-(lower[2]-target.z)*target.rx
    assert.ok(Math.abs(across)>target.width&&Math.abs(along)<2.5)
    advance(.375,0,0,1,'yellow')
    const upper=lens(0)
    assert.equal(lower[0],upper[0])
    assert.equal(lower[2],upper[2])
    assert.ok(Math.abs(upper[1]-lower[1]-.359)<.0001)
    advance(1.5,0,0,2,'doubleYellow')
    assert.deepEqual(lens(0),upper)
    assert.deepEqual(lens(1),lower)
    advance(3.25,23,0,1,'yellow')
    advance(9,23,0,0,'')
  }
  console.log(`Watkins Glen ${stations.length} lamp stations: alternating, blocked, wraparound and reset passed`)
}

async function brakeFrames(glen,laguna){
  const {Matrix4,Scene,Texture,Vector3}=await import('three')
  const {roadContact}=await import('./effects.js')
  const {railInset,roadHeight:bankHeight}=await import('./surface.js')
  const noop=()=>{},gradient=()=>({addColorStop:noop})
  const context=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,measureText:()=>({width:21})},{get:(object,key)=>object[key]??noop})
  globalThis.document={createElement:()=>({getContext:()=>context})}
  const {trackside}=await import('./trackside.js')
  for(const path of [glen,laguna])assert.deepEqual(await kerbGeometry(path,.8),await kerbGeometry(path,2))
  let highest=-Infinity,lowest=Infinity,feet=0,impacts=0,anchors=0,gap=0
  for(const path of [laguna,glen]){
    const scene=new Scene(),boards=Array.from({length:path===laguna?4:5},()=>new Texture())
    const {roadHeight}=roadContact(path,.8)
    trackside(scene,path,{quality:.8,wet:false},boards)
    const matrix=new Matrix4(),origin=new Vector3(),foot=new Vector3()
    if(path===glen)glenSignals(scene,path,matrix)
    const frames=new Map(),support=new Matrix4()
    for(const mesh of scene.children.filter(item=>item.name==='braking-board-frames')){
      for(let slot=0;slot<mesh.count;slot++){
        mesh.getMatrixAt(slot,support)
        frames.set(support.elements.join(','),{mesh,slot})
      }
    }
    assert.equal(frames.size,path===laguna?32:45)
    for(const board of boards){
      const markers=scene.children.find(item=>item.material?.map===board)
      assert.equal(markers?.count,path===laguna?8:9)
      for(let instance=0;instance<markers.count;instance++){
        markers.getMatrixAt(instance,matrix)
        const {mesh,slot}=frames.get(matrix.elements.join(','))
        origin.setFromMatrixPosition(matrix)
        let nearest=0,distance=Infinity
        for(const [index,row] of path.points.entries()){
          const radius=(origin.x-row.x)**2+(origin.z-row.z)**2
          if(radius<distance){nearest=index;distance=radius}
        }
        const row=path.get(nearest)
        const side=(origin.x-row.x)*row.rx+(origin.z-row.z)*row.rz
        const sim={path,road:row,progress:nearest*path.step,side,x:origin.x,y:origin.y,z:origin.z,yaw:row.yaw,speed:21,clock:0,car:{width:1.92,length:4.48}}
        scene.userData.resetTrackSignal(sim)
        scene.userData.update(sim)
        const after=new Matrix4()
        for(let tick=1;tick<=6;tick++){
          sim.clock=tick/30
          scene.userData.update(sim)
          markers.getMatrixAt(instance,after)
          mesh.getMatrixAt(slot,support)
          assert.deepEqual(support.elements.slice(0,8),after.elements.slice(0,8))
          assert.deepEqual(support.elements.slice(12),after.elements.slice(12))
        }
        if(path===laguna)assert.ok(Math.abs(after.elements[5])<.35)
        else assert.deepEqual(after.elements,matrix.elements)
        sim.clock=0
        scene.userData.update(sim)
        markers.getMatrixAt(instance,after)
        mesh.getMatrixAt(slot,support)
        assert.deepEqual(after.elements,matrix.elements)
        assert.deepEqual(support.elements,matrix.elements)
        impacts++
        if(path===glen){
          const flank=Math.sign(side)
          const pivot=foot.set(flank*1.035,-.121,-.131).applyMatrix4(matrix)
          const rail=serial=>{
            const sample=path.get(serial),across=flank*(sample.width+5.52-railInset(sample,flank))
            return new Vector3(sample.x+across*sample.rx,bankHeight(sample,across,path.track.width+5.52)+.921,sample.z+across*sample.rz)
          }
          let shortest=Infinity
          for(let serial=nearest-3;serial<=nearest+3;serial++){
            const first=rail(serial),line=rail(serial+1).sub(first)
            const fraction=Math.min(1,Math.max(0,pivot.clone().sub(first).dot(line)/line.lengthSq()))
            shortest=Math.min(shortest,pivot.distanceTo(first.addScaledVector(line,fraction)))
          }
          gap=Math.max(gap,shortest)
          assert.ok(matrix.elements[10]*row.rx-matrix.elements[8]*row.rz>.97)
          anchors++
          continue
        }
        for(const across of [-.71,-.574,.574,.71])for(const along of [-.7925,.0705]){
          foot.set(across,-.05,along).applyMatrix4(matrix)
          const clearance=foot.y-roadHeight(nearest,foot.x,foot.z,NaN)+.009
          highest=Math.max(highest,clearance)
          lowest=Math.min(lowest,clearance)
          feet++
        }
      }
    }
    scene.userData.dispose?.()
    boards.forEach(board=>board.dispose())
  }
  delete globalThis.document
  assert.equal(impacts,77)
  console.log(`${impacts} simulated brake board impacts and restarts passed`)
  console.log(`Watkins Glen ${anchors} brake marker rail brackets, maximum offset ${(1000*gap).toFixed(3)} mm`)
  assert.ok(anchors===45&&gap<.001)
  assert.equal(feet,256)
  console.log(`Laguna Seca ${feet} brake frame contacts: ${(lowest*1000).toFixed(2)} to ${(highest*1000).toFixed(2)} mm`)
  assert.ok(lowest>-.015&&highest<0)
}

async function test(){
  const {tracks,route}=await import('./catalog.js')
  const {runningSurface,pitShoulder}=await import('./surface.js')
  const path=route(tracks.find(track=>track.id==='IT'))
  const surface=runningSurface(path)
  const driver={index:0,speed:35,side:0,slip:0.5,brake:0.4,started:true,rivals:[],settings:{wet:false}}
  const sample=()=>surface.rubber(0,0.8,false)
  const before=sample()
  surface.deposit(driver)
  const after=sample()
  assert.ok(after>before&&before>1)
  assert.ok(surface.rubber(0,0.8,true)<1)
  assert.equal(surface.rubber(0,12,false),1)
  surface.deposit(driver);assert.equal(sample(),after)
  assert.ok(surface.flush()&&!surface.flush())
  assert.deepEqual(surface.data.slice(0,64),surface.data.slice(-64))
  assert.ok(pitShoulder(path.track,5700,1)&&!pitShoulder(path.track,90,-1)&&!pitShoulder(path.track,250,1))
  console.log('Groove transfer, seam, dry/wet grip and pit limits passed')
  const glen=route(tracks.find(track=>track.id==='US5'))
  await glenSurface(glen)
  await kerbTransitions(glen,40,2)
  console.log('Watkins Glen kerb ramps, gravel share and fence transitions passed')
  const laguna=route(tracks.find(track=>track.id==='US9'))
  await kerbTransitions(laguna,52,3)
  await lagunaBrakes(laguna)
  await lagunaLips(laguna)
  console.log('Laguna Seca kerb ramps, flush paint, 9 yellow lips and 32 braking references passed')
  await runoffContact(glen,laguna)
  console.log('Watkins Glen and Laguna Seca pit, apron, gravel and banked runoff contacts passed')
  await brakeFrames(glen,laguna)
}
test().catch(error=>{console.error(error);process.exitCode=1})
