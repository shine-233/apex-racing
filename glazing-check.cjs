const assert=require('node:assert/strict')

async function check(){
  const {Group,MeshStandardMaterial,DoubleSide,Raycaster,Vector3,Box3,Matrix4,Color}=await import('three')
  const {cars}=await import('./catalog.js')
  const {sculpt}=await import('./sculpt.js')
  const {formulaCar}=await import('./formula.js')
  const {roadEye,steeringAngle}=await import('./coachkit.js')
  const material=()=>new MeshStandardMaterial({side:DoubleSide})
  const ray=new Raycaster(),origin=new Vector3(),direction=new Vector3()
  const summary={steeringWheels:0,shiftStrips:0,pointers:0,wipers:0,drivers:0,suspensionLinks:0,formulaWings:0,activeWings:0,windscreens:0,sideWindows:0,engineCovers:0,wheelArches:0,geometries:0,minimumBodyTriangles:Infinity,maximumBodyTriangles:0}
  summary.rearWipers=0
  summary.helmetClearances=0
  summary.navigators=0
  summary.mirrorPairs=0
  function mirrorMounts(parent,car){
    const mounts=parent.userData.bonnet?.mirrors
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
    if([3,5,11,12,13,14,27,28,29,30,31,33,34,39,41,42,43,60,61].includes(car.id))assert.ok(pointers?.length,`${car.name} instrument`)
    for(const {pivot,update,maxKph} of pointers??[]){
      const start=pivot.rotation.z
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
    if(car.id>=27){
      update(0,55)
      const deployed=hinge.rotation.x
      assert.ok(hinge.position.y-center.y>0.08&&deployed<0,`${car.name} full deployment`)
      update(1,55)
      assert.ok(hinge.rotation.x>deployed&&hinge.rotation.x<=0,`${car.name} lower drag`)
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
      return new Vector3(0,edge*rod.geometry.parameters.height,0).applyMatrix4(rod.matrix)
    }
    const base=tip(ram,-0.5),local=tip(ram,0.5).sub(hinge.position)
    for(const trim of [0.5,1,0]){
      update(trim)
      hinge.updateMatrix()
      assert.ok(Math.abs(hinge.rotation.x-trim*0.312)<0.01,`${car.name} rear wing angle`)
      assert.ok(base.distanceTo(tip(ram,-0.5))<1e-6,`${car.name} ram base`)
      assert.ok(base.distanceTo(tip(socket,-0.5))<1e-6,`${car.name} cylinder base`)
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
    if(car.type!=='P')mirrorMounts(parent,car)
    if([1,2,4,6,7,8,9,10,15,16,17,18,19,20,21,22,23,24,28,34,40].includes(car.id))lightTravel(parent,car)
    pointerTravel(parent,car)
    if(car.id===12)fanTravel(parent)
    if([23,24,25,27,28,29,32,35].includes(car.id))activeTravel(parent,car)
    if(car.id===30)panelTravel(parent,car)
    if(car.id===47)diffuserTravel(parent,car)
    const {steeringWheel,setSteering}=parent.userData
    assert.ok(steeringWheel?.children.length>0,`${car.name} wheel geometry`)
    assert.ok(Math.abs(steeringWheel.position.x-roadEye(car.id))<0.001,`${car.name} wheel offset ${steeringWheel.position.x}`)
    const envelope=new Box3().setFromObject(steeringWheel,true).getSize(new Vector3())
    assert.ok(envelope.x>0.24&&envelope.x<0.42&&envelope.z<0.2,`${car.name} steering geometry ${envelope.toArray()}`)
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
}

check().catch(error=>{console.error(error);process.exitCode=1})
