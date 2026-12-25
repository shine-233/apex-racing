const assert=require('node:assert/strict')

async function check(){
  const {Group,MeshStandardMaterial,DoubleSide,Raycaster,Vector3,Box3,Matrix4,Color,Line3}=await import('three')
  const {cars}=await import('./catalog.js')
  const {chassis}=await import('./tyres.js')
  const {sculpt}=await import('./sculpt.js')
  const {formulaCar}=await import('./formula.js')
  const {roadEye,steeringAngle,classicGauges}=await import('./coachkit.js')
  const material=()=>new MeshStandardMaterial({side:DoubleSide})
  const ray=new Raycaster(),origin=new Vector3(),direction=new Vector3()
  const summary={steeringWheels:0,shiftStrips:0,pointers:0,wipers:0,drivers:0,suspensionLinks:0,formulaWings:0,activeWings:0,windscreens:0,sideWindows:0,engineCovers:0,wheelArches:0,geometries:0,minimumBodyTriangles:Infinity,maximumBodyTriangles:0}
  summary.rearWipers=0
  summary.helmetClearances=0
  summary.navigators=0
  summary.mirrorPairs=0
  summary.fenderMirrors=0
  summary.mirrorSightlines=0
  summary.ovalMirrors=0
  summary.mirrorJoints=0
  summary.doorJoints=0
  summary.doorHandles=0
  summary.windowPosts=0
  summary.doorSightlines=0
  summary.blockedSightlines=0
  summary.compressedShoulders=0
  summary.minimumLinerGapMm=Infinity
  summary.linerSamples=0
  summary.canopyJoints=0
  summary.exhaustPorts=0
  const blockedOutlets=[]
  function outletFit(parent,car){
    const sideExit=[16,17,20,22].includes(car.id)
    const rims=parent.children.filter(mesh=>mesh.name==='outlet-rim')
    const bores=parent.children.filter(mesh=>mesh.name==='outlet-bore')
    if(sideExit||[33,60,61].includes(car.id))assert.equal(rims.length,2,`${car.name} pipe count`)
    assert.equal(bores.length,rims.length)
    if(!rims.length)return
    const solid=parent.children.filter(mesh=>mesh.isMesh&&!mesh.material.transparent)
    for(const [index,rim] of rims.entries()){
      const bounds=new Box3().setFromObject(rim,true)
      const center=bounds.getCenter(new Vector3()),size=bounds.getSize(new Vector3())
      const sign=Math.sign(center.x)
      direction.set(sideExit?-sign:0,0,sideExit?0:-1)
      for(const segment of [-1,0,1]){
        origin.copy(center).addScaledVector(direction,-0.25)
        origin.y+=0.153*segment*size.y+0.0015
        if(sideExit)origin.z+=0.002
        else origin.x+=0.002
        ray.set(origin,direction)
        const [hit]=ray.intersectObjects(solid,false)
        if(hit?.object!==bores[index]||hit.distance<=0.262)blockedOutlets.push([car.id,car.name,index,segment,hit?.object?.name,hit?.object?.material?.color.getHexString(),Math.round(1000*(hit?.distance-0.25))])
      }
      summary.exhaustPorts++
    }
  }
  function canopyFit(parent,car){
    const joints=parent.children.filter(mesh=>mesh.name==='canopy-joint').map(mesh=>mesh.geometry.parameters.path)
    for(const side of [-1,1]){
      const loop=joints.filter(path=>Math.sign(path.points[0].x)===side)
      assert.equal(loop.length,4,car.name+' canopy edges')
      for(const [index,path] of loop.entries()){
        const next=loop[(index+1)%loop.length]
        assert.ok(path.points.at(-1).distanceTo(next.points[0])<0.0001,car.name+' canopy corner')
        assert.ok(path.getLength()>(car.id===23?0.39:0.21),car.name+' canopy span')
        summary.canopyJoints++
      }
    }
  }
  function linerClearance(parent,car){
    const liners=parent.children.filter(mesh=>mesh.name==='wheel-liner')
    assert.equal(liners.length,4,car.name+' wheel liners')
    const {travel,wheels}=chassis(car,false)
    const classic=car.type==='C'
    const sections=classic?[[0.029,0.004],[0.017,0.013],[0.005,0.033]]:[[0.026,0.001],[0.014,0.006],[0.003,0.02]]
    for(const {front,side,offset,radius,tyreWidth,staticCamber,camberGain} of wheels){
      for(const [index,compression] of [0,travel/2,travel].entries()){
        const camber=Math.max(-Math.PI/45,Math.min(Math.PI/30,-staticCamber+compression*camberGain))
        for(const shoulder of [-1,1])for(const [inset,drop] of sections){
          const innerEdge=shoulder<0&&!classic&&inset===0.003?0.001:0
          const east=shoulder*(tyreWidth/2-inset-innerEdge),up=radius-drop-innerEdge
          const height=radius+compression+up*Math.cos(camber)+east*Math.sin(camber)
          const position=offset+side*(east*Math.cos(camber)-up*Math.sin(camber))
          origin.set(position,radius,(front?-1:1)*car.base/2)
          ray.set(origin,direction.set(0,1,0))
          const [hit]=ray.intersectObjects(liners,false)
          assert.ok(hit,`${car.name} ${front?'front':'rear'} ${side} ${shoulder} uncovered shoulder`)
          const gap=hit.point.y-height
          assert.ok(gap>0.001,`${car.name} ${front?'front':'rear'} ${side} ${shoulder} at ${compression} liner gap ${gap}`)
          summary.minimumLinerGapMm=Math.min(summary.minimumLinerGapMm,Math.floor(gap*10000)/10)
          summary.linerSamples++
          if(index===2)summary.compressedShoulders++
        }
      }
    }
  }
  function doorFit(parent,glass,car){
    const porsche=[33,60,61].includes(car.id)
    const body=parent.children.filter(mesh=>mesh.isMesh&&!mesh.isInstancedMesh)
    for(const mesh of body.filter(mesh=>mesh.name==='door-edge')){
      const {path}=mesh.geometry.parameters
      let blocked=0
      for(let index=1;index<20;index++){
        path.getPoint(index/20,origin).applyMatrix4(mesh.matrixWorld)
        const side=Math.sign(origin.x)
        origin.x+=side*0.119
        ray.set(origin,direction.set(-side,0,0))
        if(ray.intersectObjects(body,false)[0]?.object!==mesh)blocked++
      }
      assert.equal(blocked,0,`${car.name} ${path.points[0].toArray()} hidden door samples ${blocked}/19`)
      summary.doorSightlines+=19
      summary.blockedSightlines+=blocked
    }
    const panes=parent.children.filter(mesh=>mesh.material===glass).map(mesh=>mesh.geometry)
    const segment=new Line3(),closest=new Vector3()
    function glassGap(point){
      let minimum=Infinity
      for(const {attributes,index} of panes){
        if(!index)continue
        for(let vertex=0;vertex<index.count;vertex++){
          segment.start.fromBufferAttribute(attributes.position,index.array[vertex])
          if(Math.abs(segment.start.x-point.x)>0.087||Math.abs(segment.start.z-point.z)>0.087)continue
          const next=vertex%3===2?vertex-2:vertex+1
          segment.end.fromBufferAttribute(attributes.position,index.array[next])
          segment.closestPointToPoint(point,true,closest)
          minimum=Math.min(minimum,closest.distanceTo(point))
        }
      }
      return minimum
    }
    for(const side of [-1,1]){
      const curves=name=>parent.children.filter(mesh=>mesh.name===name).map(mesh=>mesh.geometry.parameters.path.points).filter(points=>Math.sign(points[0].x)===side)
      const edges=curves('door-edge'),shoulders=curves('door-shoulder'),frames=curves('door-frame'),sills=curves('door-sill')
      const skins=name=>parent.children.filter(mesh=>mesh.name===name).map(mesh=>mesh.geometry.attributes.position).filter(position=>Math.sign(position.getX(0))===side)
      const posts=skins('window-post'),liners=skins('window-liner')
      const coupe=porsche||car.id<=38||[39,40,42,50,57].includes(car.id),open=car.id===39
      assert.equal(posts.length,open||[12,25,27,28,29].includes(car.id)?0:coupe?1:car.id===58?3:2,car.name+' post count')
      assert.equal(liners.length,posts.length,car.name+' post trim')
      for(const [index,post] of posts.entries()){
        const liner=liners[index]
        assert.equal(post.count,liner.count)
        for(let vertex=0;vertex<post.count;vertex++){
          const thickness=side*(post.getX(vertex)-liner.getX(vertex))
          assert.ok(thickness>0.035&&thickness<0.048,`${car.name} post thickness ${thickness}`)
          assert.equal(post.getZ(vertex),liner.getZ(vertex))
          assert.equal(post.getY(vertex),liner.getY(vertex))
        }
        const foot=frames[(index+1)%frames.length].at(-1),landing=post.count-(porsche?10:5)
        assert.ok(Math.abs(post.getZ(landing)-foot.z)<0.001&&Math.abs(post.getY(landing)-foot.y)<0.001,`${car.name} ${side} post ${index} foot`)
        summary.windowPosts++
      }
      assert.equal(edges.length,coupe?2:3,car.name+' door count')
      assert.equal(edges.length,shoulders.length)
      if(open){
        const [belt]=curves('door-belt')
        assert.ok(belt,car.name+' open door gasket')
        frames.push([belt[0]],[belt.at(-1)])
      }
      assert.equal(edges.length,frames.length)
      assert.equal(edges.length-1,sills.length)
      const handles=skins(car.id===34?'ferrari458-door-pull':'door-handle')
      assert.equal(handles.length,[38,50].includes(car.id)?0:sills.length,car.name+' door handles')
      const borders=edges.map((edge,index)=>[...edge,...shoulders[index].slice(1),...frames[index].slice(1)])
      const edgeAt=(edge,height)=>{
        const upper=edge.findIndex(point=>point.y>=height)
        if(upper<1)return NaN
        const start=edge[upper-1],end=edge[upper]
        return start.z+(end.z-start.z)*(height-start.y)/(end.y-start.y)
      }
      for(const [index,points] of handles.entries()){
        let clearance=Infinity
        for(let vertex=0;vertex<points.count;vertex++){
          const height=points.getY(vertex),depth=points.getZ(vertex)
          clearance=Math.min(clearance,depth-edgeAt(borders[index],height),edgeAt(borders[index+1],height)-depth)
        }
        assert.ok(clearance>0.015,`${car.name} ${side} door ${index} handle clearance ${clearance}`)
        summary.doorHandles++
      }
      for(const [index,edge] of edges.entries()){
        const label=`${car.name} ${side} door ${index}`
        assert.ok(edge.at(-1).distanceTo(shoulders[index][0])<0.0001,label+' shoulder')
        assert.ok(shoulders[index].at(-1).distanceTo(frames[index][0])<0.0001,label+' pillar')
        if(!open){
          const gap=glassGap(frames[index].at(-1))
          assert.ok(gap<0.005,`${label} glass gap ${gap}`)
        }
        if(index>0)assert.ok(edge[0].distanceTo(sills[index-1].at(-1))<0.0001,label+' upper sill')
        if(index<sills.length)assert.ok(edge[0].distanceTo(sills[index][0])<0.0001,label+' lower sill')
        summary.doorJoints++
      }
    }
  }
  function mirrorMounts(parent,car){
    if(car.type==='P')parent.updateMatrixWorld(true)
    const mounts=parent.userData.bonnet?.mirrors
    if([1,2,4].includes(car.id)){
      const {frame,stem}=parent.userData.bonnet.halo
      assert.equal(stem.length,2)
      for(const point of [...frame[-1],...frame[1],...stem])assert.ok(point.length===3&&point.every(Number.isFinite),`${car.name} halo position`)
      assert.deepEqual(frame[-1][0],frame[1][0])
      assert.ok(stem[0][1]<stem[1][1]&&Math.hypot(...stem[1].map((value,index)=>value-frame[1][0][index]))<.005,`${car.name} halo joint`)
      for(const side of [-1,1])assert.ok(frame[side].slice(1).every(point=>side*point[0]>0),`${car.name} halo side ${side}`)
    }
    for(const side of [-1,1]){
      const mount=mounts?.[side]
      assert.ok(mount,`${car.name} mirror ${side}`)
      const {anchor,center,lens,support,elbow,radiusX,radiusY,size,lean,exponent}=mount
      if([1,2,4].includes(car.id))assert.equal(mount.brace?.length,2,`${car.name} mirror brace`)
      for(const point of [anchor,center,lens,support,elbow,...(mount.brace??[])].filter(Boolean)){
        assert.ok(point.length===3&&point.every(Number.isFinite),`${car.name} mirror position`)
      }
      assert.ok(side*lens[0]>0.3&&lens[1]>0.38&&lens[2]>center[2],`${car.name} mirror coordinates`)
      assert.ok(radiusX>=radiusY&&radiusY>0.01&&radiusX<0.16,`${car.name} mirror size`)
      assert.ok(size>0&&exponent>0&&exponent<=1&&Number.isFinite(lean),`${car.name} mirror profile`)
      assert.equal(!!mount.electronic,car.id===23)
      if(car.id!==23&&car.type!=='P'){
        const columns=[1,2,4].includes(car.id)?42:45
        const member=part=>parent.children.find(mesh=>mesh.name===`pod-${part}`&&Math.sign(mesh.geometry.attributes.position.getX(0))===side)?.geometry.attributes.position
        const pane=member('pane'),seal=member('seal'),shell=member('shell'),inset=member('inset')
        assert.ok(pane&&seal&&shell,`${car.name} missing pod surface`)
        const start=new Vector3(),end=new Vector3()
        assert.ok(start.fromBufferAttribute(pane,0).distanceTo(end.fromArray(lens))<0.0001,`${car.name} pod center`)
        if(car.id===3||car.id===5){
          assert.equal(exponent,car.id===3?0.38:1)
          for(let col=0;col<columns;col++){
            const angle=col*2*Math.PI/(columns-1)
            start.fromBufferAttribute(pane,pane.count-columns+col)
            assert.ok(Math.abs(Math.abs(start.x-lens[0])-radiusX*Math.abs(Math.cos(angle))**exponent)<0.00001,`${car.name} mirror width`)
            assert.ok(Math.abs(Math.abs(start.y-lens[1])-radiusY*Math.abs(Math.sin(angle))**exponent)<0.00001,`${car.name} mirror height`)
          }
        }
        for(let col=0;col<columns;col++){
          start.fromBufferAttribute(shell,shell.count-columns+col)
          end.fromBufferAttribute(seal,col)
          assert.ok(start.distanceTo(end)<1e-6,`${car.name} shell seal`)
          start.fromBufferAttribute(seal,seal.count-columns+col)
          if(inset){
            end.fromBufferAttribute(inset,col)
            assert.ok(start.distanceTo(end)<1e-6,`${car.name} inset seal`)
            start.fromBufferAttribute(inset,inset.count-columns+col)
            summary.mirrorJoints++
          }
          end.fromBufferAttribute(pane,pane.count-columns+col)
          assert.ok(start.distanceTo(end)<1e-6,`${car.name} pane seal`)
          summary.mirrorJoints+=2
        }
        summary.ovalMirrors++
      }
      if(car.type==='P'){
        const member=part=>parent.children.find(mesh=>mesh.name===`fender-mirror-${part}`&&Math.sign(mesh.geometry.attributes.position.getX(0))===side)
        const pane=member('pane'),shell=member('shell'),seal=member('seal'),stem=member('stem')
        assert.ok(pane,`${car.name} missing fender mirror ${side}`)
        assert.ok(shell&&seal&&stem,`${car.name} incomplete fender mirror ${side}`)
        const center=new Vector3().fromBufferAttribute(pane.geometry.attributes.position,0)
        assert.ok(center.distanceTo(new Vector3(...lens))<0.0011,`${car.name} pane position`)
        origin.set(roadEye(car.id),car.height*0.801,-0.24)
        const solid=parent.children.filter(mesh=>mesh.isMesh&&!mesh.material.transparent)
        const sight=new Raycaster(origin,direction,0.2)
        for(const vertex of [0,2,7,12,17,22,27,32,37]){
          const target=vertex?new Vector3().fromBufferAttribute(pane.geometry.attributes.position,41*6+vertex).lerp(center,0.031):new Vector3(...lens)
          sight.set(origin,direction.subVectors(target,origin).normalize())
          sight.far=origin.distanceTo(target)+0.005
          const [hit]=sight.intersectObjects(solid,false)
          assert.ok(hit?.object===pane,`${car.name} mirror viewing direction ${side} ${vertex}: ${hit?.object?.name} at ${hit?.distance}`)
          summary.mirrorSightlines++
        }
        const path=stem.geometry.parameters.path
        const station=new Vector3(),next=new Vector3()
        let joint=false
        for(let index=0;index<18;index++){
          path.getPointAt(index/18,station)
          path.getPointAt((index+1)/18,next)
          ray.set(station,direction.subVectors(next,station).normalize())
          const [hit]=ray.intersectObject(shell,false)
          if(hit&&hit.distance<=station.distanceTo(next)){joint=true;break}
        }
        assert.ok(joint,`${car.name} mirror stem misses shell`)
        summary.fenderMirrors++
      }
    }
    summary.mirrorPairs++
  }
  function wiperTravel(parent,car,rear=false){
    const {blades,hinges,update}=rear?parent.userData.rearWiper:parent.userData.wipers
    if(!rear){
      const {screenSample}=parent.userData.bonnet
      for(const east of [-0.95,0,0.95])for(const height of [0,0.52,1]){
        const slice=screenSample(east,height)
        const blade=parent.userData.wipers.sample(new Vector3(),east,height)
        assert.ok(slice.every(Number.isFinite)&&blade.equals(new Vector3(...slice)),`${car.name} windscreen surface`)
      }
    }
    const rest=blades.instanceMatrix.array.slice()
    const transform=new Matrix4()
    const tip=(index,end)=>{
      blades.getMatrixAt(index,transform)
      return new Vector3(0,end,0).applyMatrix4(transform)
    }
    const positions=hinges.map((hinge,index)=>tip(index*46+19,0.5))
    for(const sweep of [0.5,1,0]){
      update(sweep)
      assert.ok(blades.instanceMatrix.array.every(Number.isFinite),`${car.name} wiper matrix`)
      for(const [index,hinge] of hinges.entries()){
        const distance=tip(index*46+19,0.5).distanceTo(positions[index])
        assert.ok(sweep?distance>0.14:distance<1e-6,`${car.name} wiper travel`)
        assert.ok(tip(index*46+41,-0.5).distanceTo(hinge)<0.002,`${car.name} arm base`)
      }
    }
    assert.deepEqual(blades.instanceMatrix.array,rest,`${car.name} parked`)
    if(rear)summary.rearWipers+=hinges.length
    else summary.wipers+=hinges.length
  }
  function gloveFit(parent,car){
    const finger=new Vector3(),tip=new Vector3()
    let count=0,pads=0
    parent.userData.grip.traverse(part=>{
      if(part.name==='glove-pad')pads++
      if(part.name!=='glove-tip')return
      const {children}=part.parent
      const tube=children[children.indexOf(part)-1]
      const stride=part.geometry.userData.gridColumns
      const cap=part.geometry.attributes.position,knuckle=tube.geometry.attributes.position
      assert.equal(tube.geometry.parameters.radialSegments+1,stride)
      for(let col=0;col<stride;col++){
        finger.fromBufferAttribute(knuckle,knuckle.count-stride+col).add(tube.position)
        tip.fromBufferAttribute(cap,col).add(part.position)
        assert.ok(finger.distanceTo(tip)<1e-6,`${car.name} finger joint`)
        finger.fromBufferAttribute(cap,cap.count-1)
        tip.fromBufferAttribute(cap,cap.count-1-col)
        assert.ok(finger.distanceTo(tip)<1e-6,`${car.name} fingertip`)
        summary.fingerJoints=(summary.fingerJoints??0)+1
      }
      count++
    })
    assert.equal(count,18)
    assert.equal(pads,8)
  }
  function driverTravel(parent,car){
    const {steeringWheel,driverArms,helmet,grip,driver,driverTorso}=parent.userData
    assert.ok(helmet.parent===driver&&grip.parent===driver&&driverTorso.parent===driver,`${car.name} driver grouping`)
    assert.ok(steeringWheel.parent===parent,`${car.name} independent wheel`)
    if(car.type==='F')assert.ok(grip.quaternion.equals(steeringWheel.quaternion),`${car.name} hand rotation`)
    assert.equal(driverArms.arms.length,2)
    const size=new Box3().setFromObject(helmet,true).getSize(new Vector3())
    assert.ok(size.x>0.25&&size.x<0.33&&size.z>0.31&&size.z<0.38,`${car.name} helmet ${size.toArray()}`)
    driverArms.update()
    for(const {anchor,elbow,wrist,pieces} of driverArms.arms){
      const hand=wrist.clone().applyQuaternion(grip.quaternion).add(grip.position)
      assert.equal(pieces[0].parent.parent,driver)
      const sleeve=pieces[1].geometry,stride=sleeve.userData.gridColumns
      const {position,color}=sleeve.attributes
      assert.ok(pieces[1].material.vertexColors&&color?.count===position.count,`${car.name} cuff trim`)
      assert.equal(sleeve.index.count,(position.count/stride-1)*(stride-1)*6+(stride-3)*3,`${car.name} cuff closure`)
      let prior=-1
      const seam=new Vector3(),edge=new Vector3()
      for(let vertex=0;vertex<position.count;vertex+=stride){
        seam.fromBufferAttribute(position,vertex)
        edge.fromBufferAttribute(position,vertex+stride-1)
        assert.ok(seam.y>prior&&seam.distanceTo(edge)<1e-6,`${car.name} sleeve seam`)
        prior=seam.y
      }
      assert.equal(prior,1,`${car.name} sleeve wrist`)
      summary.cuffs=(summary.cuffs??0)+1
      for(const [index,base,end] of [[0,anchor,elbow],[1,elbow,hand]]){
        const sleeve=pieces[index]
        if(car.type!=='F'){
          const length=sleeve.userData.staticLength??=sleeve.scale.y
          assert.ok(length>0.21&&length<0.34&&Math.abs(length-sleeve.scale.y)<1e-6,`${car.name} arm length`)
        }
        sleeve.updateMatrix()
        assert.ok(sleeve.position.equals(base),`${car.name} sleeve base`)
        assert.ok(new Vector3(0,1,0).applyMatrix4(sleeve.matrix).distanceTo(end)<1e-6,`${car.name} sleeve attachment`)
      }
    }
  }
  function helmetClearance(parent,car){
    const {helmet,driver}=parent.userData
    const surroundings=parent.children.filter(child=>child!==driver)
    for(const offset of [[0,0,1],[0,0,-1],[0,1,0],[-1,0,0],[1,0,0],[0,0.6,-0.8],[0,0.6,0.8]]){
      ray.set(helmet.position,direction.set(...offset))
      const shell=ray.intersectObject(helmet).at(-1)?.distance
      assert.ok(shell>0.09&&shell<0.21,`${car.name} helmet surface ${offset}`)
      const barrier=ray.intersectObjects(surroundings)[0]?.distance??Infinity
      assert.ok(barrier-shell>0.005,`${car.name} helmet clearance ${offset}`)
      summary.helmetClearances++
    }
  }
  function navigatorTravel(parent,car){
    const {driver,navigator}=parent.userData
    const {head,suit,page,hand,arm,update}=navigator
    for(const part of [head,suit,page,arm])assert.ok(part.parent===driver,`${car.name} navigator grouping`)
    const contact=hand.position.clone().sub(page.position),start=head.rotation.x
    for(const clock of [2.3,6.6,7.015,7.43,7.78,8]){
      update(clock)
      if(clock<=7.43)assert.ok(hand.position.distanceTo(contact.clone().applyQuaternion(page.quaternion).add(page.position))<1e-5,`${car.name} page contact`)
      if(clock===2.3)assert.ok(Math.abs(start-head.rotation.x)>0.1,`${car.name} head movement`)
      if(clock===7.43)assert.ok(hand.position.x<page.position.x-0.08,`${car.name} page turn`)
      arm.updateMatrixWorld(true)
      for(const piece of arm.children)assert.ok(piece.matrixWorld.elements.every(Number.isFinite),`${car.name} navigator arm`)
    }
    assert.ok(hand.position.distanceTo(contact.add(page.position))<1e-5,`${car.name} navigator reset`)
    summary.navigators++
  }
  function fanTravel(parent){
    const {rotor,update}=parent.userData.coolingFan
    const rest=rotor.position.clone()
    update(0.1,0.01)
    const first=rotor.rotation.y
    update(0.2,0.02)
    assert.ok(first>0&&Math.abs(rotor.rotation.y-3*first)<1e-6,'917 K fan rotation')
    assert.ok(rotor.position.equals(rest),'917 K fan hub')
    update(0,0)
    assert.equal(rotor.rotation.y,0)
  }
  function pointerTravel(body,car){
    const {pointers}=body.userData
    if([5,11,12,13,14,27,28,29,30,31,33,34,39,41,42,43,60,61].includes(car.id))assert.ok(pointers?.length,`${car.name} instrument`)
    if(car.type==='C')assert.equal(pointers.length,[3,8,5][car.id-12])
    for(const {pivot,update,maxKph,gauge} of pointers??[]){
      const start=pivot.rotation.z
      if(gauge){
        const sample={car},readings=[]
        readings[gauge.index]={read:current=>current.value,max:100}
        classicGauges.set(sample,readings)
        const sweep=car.id===12?[280,104,276][gauge.index]:gauge.index===4?360:262.8
        for(const value of [-10,0,25,50,75,100,110]){
          sample.value=value;update(0,0,sample)
          const fraction=Math.max(0,Math.min(1,value/100))
          assert.ok(Math.abs(start-pivot.rotation.z-sweep*fraction*Math.PI/180)<1e-6,`${car.name} instrument ${gauge.index} sweep`)
        }
        sample.clock=1;sample.value=80
        Object.assign(readings[gauge.index],{sampleClock:1,fraction:.37})
        update(0,0,sample)
        assert.ok(Math.abs(start-pivot.rotation.z-sweep*.37*Math.PI/180)<1e-6,`${car.name} damped instrument`)
        sample.clock=1.1;update(0,0,sample)
        assert.ok(Math.abs(start-pivot.rotation.z-sweep*.8*Math.PI/180)<1e-6,`${car.name} stale instrument`)
        summary.dampedPointers=(summary.dampedPointers??0)+1
        sample.car={id:-1};update(0,0,sample)
        assert.equal(pivot.rotation.z,start,`${car.name} mismatched instrument`)
        summary.pointers++
        continue
      }
      assert.ok(start>2&&start<2.6,`${car.name} idle needle angle`)
      update(maxKph?0:0.5,maxKph/7.2)
      assert.ok(Math.abs(pivot.rotation.z)<1e-6,`${car.name} half scale`)
      update(maxKph?0:1.25,maxKph)
      assert.equal(pivot.rotation.z,-start,`${car.name} instrument stop`)
      update(0,0)
      assert.equal(pivot.rotation.z,start,`${car.name} reset`)
      summary.pointers++
    }
  }
  function mp44Display(body){
    const {strips,update}=body.userData.mp44Panel
    assert.equal(strips.count,104)
    assert.equal(strips.parent.parent,body)
    assert.ok(!body.userData.pointers)
    const color=new Color()
    const tint=index=>{strips.getColorAt(index,color);return color.getHex()}
    const digits=()=>Array.from({length:9},(_,digit)=>{
      let mask=0
      for(let bit=0;bit<7;bit++)if(tint(41+digit*7+bit)===0x28291e)mask|=1<<bit
      return mask
    })
    assert.equal(tint(0),0x252727)
    update(1,50,{gear:6,time:63.54})
    assert.equal(tint(29),0xf6b564)
    assert.equal(tint(31),0xff4730)
    assert.equal(tint(32),0x252727)
    assert.deepEqual(digits(),[125,6,127,63,0,6,63,79,109])
    update(.5,-5,{reversing:true,time:119.99})
    assert.equal(tint(0),0xf6b564)
    assert.equal(tint(1),0x252727)
    assert.deepEqual(digits(),[80,0,6,127,0,91,63,63,63])
    update()
    assert.equal(tint(0),0x252727)
    assert.deepEqual(digits(),[0,0,0,63,0,63,63,63,63])
    summary.tachometerBars=41;summary.lcdDigits=9
  }
  function lightTravel(body,car){
    const {revLights,updateLights,steeringWheel}=body.userData
    const color=new Color()
    const lamps=[1,2,4].includes(car.id)?15:17
    assert.equal(revLights?.count,lamps,`${car.name} lamp count`)
    assert.equal(revLights.parent.parent===steeringWheel,!['G','R'].includes(car.type),`${car.name} lamp mount`)
    const count=tint=>{
      let total=0
      for(let index=0;index<revLights.count;index++){
        revLights.getColorAt(index,color)
        if(color.getHex()===tint)total++
      }
      return total
    }
    assert.equal(count(0x222631),lamps,`${car.name} standby`)
    updateLights(0.8,0)
    const dark=count(0x222631)
    assert.ok(dark>0&&dark<lamps,`${car.name} partial strip`)
    updateLights(1,0.1)
    assert.equal(count(0x93caff),lamps,`${car.name} redline`)
    updateLights(0,0)
    assert.equal(count(0x222631),lamps,`${car.name} reset`)
    summary.shiftStrips++
  }
  function activeTravel(body,car){
    const {hinge,update}=body.userData.activeWing
    const center=hinge.position.clone()
    assert.ok(center.y>0.7&&center.z>1.8&&center.z<car.length*0.5,`${car.name} wing hinge`)
    const size=new Box3().setFromObject(hinge,true).getSize(new Vector3())
    assert.ok(size.x>1&&size.z<0.55,`${car.name} wing geometry ${size.toArray()}`)
    if(car.id===31){
      for(const [speed,brake] of [[55,0],[15,1],[55,.25],[55,.54],[55,1],[0,0]]){
        update(0,speed,brake)
        hinge.updateMatrix()
        if(speed<20||brake<.34)assert.ok(hinge.rotation.x===0,`${car.name} balance foil closed`)
        else if(brake===1)assert.ok(hinge.rotation.x<-.47,`${car.name} balance foil braking`)
        else assert.ok(hinge.rotation.x<-.1&&hinge.rotation.x>-.4,`${car.name} balance foil travel`)
        assert.ok(hinge.position.equals(center),`${car.name} balance foil hinge`)
        assert.equal(body.userData.wingRods.length,2)
        for(const {shaft,base,joint} of body.userData.wingRods){
          shaft.updateMatrix()
          assert.ok(new Vector3(0,-.5,0).applyMatrix4(shaft.matrix).distanceTo(base)<1e-6,`${car.name} balance foil foot`)
          assert.ok(new Vector3(0,.5,0).applyMatrix4(shaft.matrix).distanceTo(joint.clone().applyMatrix4(hinge.matrix))<1e-6,`${car.name} balance foil rod`)
        }
      }
    }else if(car.id>=27){
      update(0,55)
      const deployed=hinge.rotation.x
      assert.ok(hinge.position.y-center.y>0.08&&deployed<0,`${car.name} full deployment`)
      if(car.id===50){
        update(0,55,true,0)
        const braking=hinge.rotation.x
        assert.ok(braking<deployed-0.14,`${car.name} high downforce`)
        for(const steer of [-0.12,0.12]){
          update(0,55,false,steer)
          assert.ok(Math.abs(braking-hinge.rotation.x)<1e-6,`${car.name} cornering`)
        }
      }else{
        update(1,55)
        assert.ok(hinge.rotation.x>deployed&&hinge.rotation.x<=0,`${car.name} lower drag`)
      }
      update(0,0)
      assert.ok(hinge.position.equals(center)&&hinge.rotation.x===0,`${car.name} reset`)
    }else for(const trim of [0.5,1,0]){
      update(trim)
      assert.ok(hinge.position.equals(center),`${car.name} fixed pivot`)
      assert.ok(hinge.rotation.x>=0.15*trim&&hinge.rotation.x<=0.28*trim,`${car.name} low drag`)
      hinge.updateMatrix()
      assert.equal(body.userData.wingRods.length,2)
      for(const {shaft,base,joint,sleeveLength} of body.userData.wingRods){
        shaft.updateMatrix()
        assert.ok(shaft.scale.y>sleeveLength,`${car.name} actuator travel`)
        assert.ok(new Vector3(0,-0.5,0).applyMatrix4(shaft.matrix).distanceTo(base)<1e-6,`${car.name} actuator base`)
        assert.ok(new Vector3(0,0.5,0).applyMatrix4(shaft.matrix).distanceTo(joint.clone().applyMatrix4(hinge.matrix))<1e-6,`${car.name} actuator joint`)
      }
    }
    summary.activeWings++
  }
  function panelTravel(body,car){
    const {panels,update}=body.userData.cornerAero
    assert.equal(panels.length,4,`${car.name} corner aero count`)
    const bounds=panels.map(({hinge})=>new Box3().setFromObject(hinge,true))
    update(45,0,true,1)
    for(const [index,{hinge,axis}] of panels.entries()){
      const box=new Box3().setFromObject(hinge,true)
      assert.ok(box.max.y>bounds[index].max.y+0.049,`${car.name} brake lift`)
      assert.ok(axis.x>0.85,`${car.name} hinge axis`)
    }
    for(const sign of [-1,1]){
      update(45,sign*0.15,false,2+sign)
      for(const {side,angle} of panels)assert.ok(side===sign?angle>0.18:angle<0.1,`${car.name} corner balance`)
    }
    update(0,0,false,0)
    for(const [index,{hinge}] of panels.entries())assert.ok(new Box3().setFromObject(hinge,true).equals(bounds[index]),`${car.name} panel reset`)
    summary.cornerPanels=panels.length
  }
  function diffuserTravel(body,car){
    const {hinge,update}=body.userData.activeWing
    const rest=new Box3().setFromObject(hinge,true)
    assert.ok(rest.max.y<0.22&&rest.min.y>0.08&&rest.max.x>0.42,`${car.name} undertray`)
    update(1)
    const flat=new Box3().setFromObject(hinge,true)
    assert.ok(rest.max.y-flat.max.y>0.028&&flat.min.y>0.08,`${car.name} diffuser clearance`)
    update(0)
    assert.ok(rest.equals(new Box3().setFromObject(hinge,true)),`${car.name} diffuser reset`)
    summary.activeDiffusers=1
  }
  function wingTravel(body,car){
    const {hinge,ram,socket,update}=body.userData.formulaWing
    const tip=(rod,edge)=>{
      rod.updateMatrix()
      // The detailed sleeve is a lathed profile. Read the physical ends
      // of both meshes before their individual axial scales are applied.
      if(!rod.geometry.boundingBox)rod.geometry.computeBoundingBox()
      const {min,max}=rod.geometry.boundingBox
      return new Vector3(0,edge<0?min.y:max.y,0).applyMatrix4(rod.matrix)
    }
    const base=tip(ram,-0.5),local=tip(ram,0.5).sub(hinge.position)
    for(const trim of [0.5,1,0]){
      update(trim)
      hinge.updateMatrix()
      assert.ok(Math.abs(hinge.rotation.x-trim*0.312)<0.01,`${car.name} rear wing angle`)
      assert.ok(base.distanceTo(tip(ram,-0.5))<1e-6,`${car.name} ram base`)
      assert.ok(base.distanceTo(tip(socket,-0.5))<1e-6,`${car.name} cylinder base`)
      assert.ok(Math.abs(base.distanceTo(tip(socket,0.5))-.078)<1e-6,`${car.name} sleeve length`)
      assert.ok(local.clone().applyMatrix4(hinge.matrix).distanceTo(tip(ram,0.5))<1e-6,`${car.name} ram eye`)
    }
    summary.formulaWings++
  }
  function suspensionTravel(body,car){
    const {uprights,update}=body.userData.suspension
    const wheels=uprights.map((upright,index)=>({index,pivot:new Group(),center:new Vector3().setFromMatrixPosition(upright.matrix)}))
    assert.equal(wheels.length,4)
    const rest=new Matrix4(),current=new Matrix4(),start=new Vector3(),end=new Vector3()
    const groups=uprights[0].parent.children.filter(mesh=>mesh.isInstancedMesh)
    const arms=groups.flatMap(mesh=>Array.from({length:mesh.count},(_,index)=>{
      mesh.getMatrixAt(index,rest)
      const inner=new Vector3(0,-0.5,0).applyMatrix4(rest)
      const outer=new Vector3(0,0.5,0).applyMatrix4(rest)
      const wheel=wheels[(outer.z>0?2:0)+(outer.x>0?1:0)]
      return {mesh,index,inner,relative:outer.sub(wheel.center),wheel}
    }))
    const vintage=car.id===3||car.id===5,rally=car.type==='R'
    const followers=uprights[0].parent.children.filter(mesh=>mesh.isGroup&&!uprights.includes(mesh))
    assert.equal(arms.length,rally?16:vintage?22:26)
    assert.equal(followers.length,rally?8:vintage?4:0)
    for(const input of [1,-1,0]){
      body.rotation.set(input*0.015,0,input*0.019)
      body.position.y=input*0.009
      for(const {pivot,index,center} of wheels){
        pivot.position.copy(center)
        pivot.position.y+=input*(index-1.5)*0.011
        pivot.rotation.y=index<2?-input*0.214:0
      }
      update(wheels)
      for(const follower of followers){
        const lengthRatio=follower.matrix.determinant()
        assert.ok(Math.abs(lengthRatio-1)<(input?0.25:1e-6),`${car.name} spring and bearing travel`)
      }
      for(const {mesh,index,inner,relative,wheel} of arms){
        mesh.getMatrixAt(index,current)
        start.set(0,-0.5,0).applyMatrix4(current)
        end.set(0,0.5,0).applyMatrix4(current).applyMatrix4(body.matrix)
        assert.ok(start.distanceTo(inner)<1e-5,`${car.name} suspension chassis end`)
        assert.ok(end.distanceTo(relative.clone().applyMatrix4(wheel.pivot.matrix))<1e-5,`${car.name} suspension upright end`)
      }
    }
    summary.suspensionLinks+=arms.length
  }
  const engines=new Map([[0,[0.151,0.934]],[13,[0.046,0.837]],[14,[0.167,0.78]],[30,[0.33,1.04]],[31,[0.39,1]],[34,[0.18,1.04]]])
  assert.ok(cars.some(car=>car.type!=='F'),'expected non-formula cars')
  for(const car of cars){
    const parent=new Group(),glass=material(),paint=material()
    if([1,2,4].includes(car.id)){
      formulaCar(parent,car,paint,material(),glass,material(),material(),false)
      wingTravel(parent,car)
    }else sculpt({car,parent,paint,glass,black:material(),silver:material(),red:material(),white:material(),radius:car.wheelRadius??0.35,low:false})
    if(car.type==='F'||car.type==='R')suspensionTravel(parent,car)
    if(car.type==='R')navigatorTravel(parent,car)
    mirrorMounts(parent,car)
    if([1,2,4,6,7,8,9,10,15,16,17,18,19,20,21,22,23,24,28,34,40].includes(car.id))lightTravel(parent,car)
    pointerTravel(parent,car)
    if(car.id===3)mp44Display(parent)
    if(car.id===12)fanTravel(parent)
    if([23,24,25,27,28,29,31,32,35,48,50,53].includes(car.id))activeTravel(parent,car)
    if(car.id===30)panelTravel(parent,car)
    if(car.id===47)diffuserTravel(parent,car)
    const {steeringWheel,setSteering}=parent.userData
    assert.ok(steeringWheel?.children.length>0,`${car.name} wheel geometry`)
    assert.ok(Math.abs(steeringWheel.position.x-roadEye(car.id))<0.001,`${car.name} wheel offset ${steeringWheel.position.x}`)
    const envelope=new Box3().setFromObject(steeringWheel,true).getSize(new Vector3())
    assert.ok(envelope.x>0.24&&envelope.x<0.42&&envelope.z<0.2,`${car.name} steering geometry ${envelope.toArray()}`)
    gloveFit(parent,car)
    for(const input of [-0.2,0.2,0]){
      const angle=steeringAngle(car,input)
      setSteering(angle)
      driverTravel(parent,car)
      const axis=new Vector3(1,0,0).applyQuaternion(steeringWheel.quaternion)
      assert.ok(Math.abs(axis.x-Math.cos(angle))<1e-6&&Math.sign(axis.y)===-Math.sign(input),`${car.name} steering ${input}`)
    }
    summary.steeringWheels++
    summary.drivers++
    if(car.type==='F')continue
    wiperTravel(parent,car)
    if([45,51,54,56,57,58].includes(car.id))wiperTravel(parent,car,true)
    parent.updateMatrixWorld(true)
    outletFit(parent,car)
    if(car.id===23||car.id>=6&&car.id<=11)canopyFit(parent,car)
    else doorFit(parent,glass,car)
    linerClearance(parent,car)
    if(car.id!==39)helmetClearance(parent,car)
    assert.ok(glass.transparent&&glass.opacity>0&&glass.opacity<1&&!glass.depthWrite,`${car.name} glass`)
    const size=new Box3().setFromObject(parent,true).getSize(new Vector3())
    assert.ok(Math.abs(size.z-car.length)<0.01,`${car.name} length ${size.z}`)
    let faces=0
    const arches=[-1,1].flatMap((end,index)=>{
      const [track,width,radius]=car.wheels?.[index]??[car.width-0.324,0.262,car.wheelRadius??0.35]
      return [-1,1].map(side=>({axle:end*car.base/2,side,radius,inner:track/2,outer:(track+width)/2,gap:Infinity}))
    })
    const point=new Vector3()
    parent.traverse(mesh=>{
      if(!mesh.isMesh)return
      const {index,attributes}=mesh.geometry
      assert.ok(!index||index.array.every(value=>value<attributes.position.count),`${car.name} index`)
      for(const attribute of Object.values(attributes))assert.ok(attribute.array.every(Number.isFinite),`${car.name} vertex`)
      for(let vertex=0;vertex<attributes.position.count;vertex++){
        point.fromBufferAttribute(attributes.position,vertex).applyMatrix4(mesh.matrixWorld)
        const arch=arches[(point.z>0?2:0)+(point.x>0?1:0)]
        if(Math.abs(point.x)<arch.inner||Math.abs(point.x)>arch.outer||point.y<arch.radius-0.17)continue
        arch.gap=Math.min(arch.gap,Math.hypot(point.y-arch.radius,point.z-arch.axle)-arch.radius)
      }
      faces+=(index?.count??attributes.position.count)/3*(mesh.isInstancedMesh?mesh.count:1)
      summary.geometries++
    })
    summary.minimumBodyTriangles=Math.min(summary.minimumBodyTriangles,faces)
    summary.maximumBodyTriangles=Math.max(summary.maximumBodyTriangles,faces)
    for(const arch of arches){
      assert.ok(Number.isFinite(arch.gap)&&arch.gap>=0,`${car.name} ${arch.axle} ${arch.side} wheel arch ${arch.gap}`)
      summary.wheelArches++
    }
    function visible(axis){
      const side=axis==='x'
      for(const offset of [0.21,0.29,-0.18,0.1,-0.11,0.27,0.38,0.32,0.45,-0.25,-0.31,0.04,0.15]){
        for(const drop of [0.22,0.23,0.18,0.26,0.31,0.36])for(const slope of side?[0,-0.2,-0.3]:[0]){
          if(side)origin.set(1.5,car.height-drop-0.8*slope,offset)
          else origin.set(offset,car.height-drop,-4)
          ray.set(origin,direction.set(side?-1:0,slope,side?0:1).normalize())
          const hits=ray.intersectObjects(parent.children)
          if(hits[0]?.object.material!==glass)continue
          const solid=hits.find(hit=>!hit.object.material.transparent&&hit.distance>hits[0].distance+0.035)
          if(solid&&Math.abs(solid.point[axis])<(side?0.62:0.92))return true
        }
      }
      return false
    }
    assert.ok(visible('z'),`${car.name} windshield`)
    summary.windscreens++
    if(car.id!==39&&!car.openTop){
      assert.ok(visible('x'),`${car.name} side window`)
      summary.sideWindows++
    }
    if(engines.has(car.id)){
      const [east,south]=engines.get(car.id)
      for(const side of [-1,1]){
        ray.set(origin.set(side*east,3,south),direction.set(0,-1,0))
        const hits=ray.intersectObjects(parent.children)
        const cover=hits[0]?.object.material
        assert.ok(car.id===34?cover?.transparent&&cover.depthWrite===false:cover===glass,`${car.name} engine cover`)
        const solid=hits.find(hit=>!hit.object.material.transparent)
        assert.ok(solid&&solid.object.material!==paint&&solid.point.y>0.51&&solid.distance>hits[0].distance+0.014,`${car.name} engine`)
      }
      summary.engineCovers++
    }
  }
  const covered=cars.filter(car=>car.type!=='F')
  assert.equal(summary.steeringWheels,cars.length)
  assert.equal(summary.windscreens,covered.length)
  assert.equal(summary.wheelArches,covered.length*4)
  console.log(JSON.stringify(summary))
  if(blockedOutlets.length)console.log(JSON.stringify(blockedOutlets))
  assert.equal(blockedOutlets.length,0,'obstructed outlets')
}

check().catch(error=>{console.error(error);process.exitCode=1})
