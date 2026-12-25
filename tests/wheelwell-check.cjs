const assert=require('node:assert/strict')

const cases=[
  ['parking',1,0,0,0,0,0],
  ['hairpin',0.67,0.05,0.02,0.16,0,24],
  ['entry',0.38,0.32,-0.17,0.36,0,41],
  ['corner',0.19,0.24,0.23,0.52,0,65],
  ['crest',0.29,0.06,0.04,0.18,0.033,52],
  ['bump',0.13,0.74,0.58,0.26,0.013,86]
]

function smooth(value){
  const ratio=Math.min(1,Math.max(0,value))
  return ratio*ratio*(3-2*ratio)
}

function profile(wheel,classic){
  const half=wheel.tyreWidth/2
  const points=classic?[[0.029,0.004],[0.017,0.013],[0.005,0.033],[0,0.048]]:
    [[0.026,0.001],[0.014,0.006],[0.003,0.02],[0,0.036]]
  const slopes=[]
  for(let index=1;index<points.length;index++){
    const [inside,rise]=points[index-1],[outside,fall]=points[index]
    const slope=(fall-rise)/(inside-outside)
    slopes.push([slope,rise-slope*(half-inside),1/Math.hypot(1,slope)])
  }
  return {half,slopes}
}

async function check(){
  const {BoxGeometry,DoubleSide,Euler,Group,Matrix4,Mesh,MeshStandardMaterial,Vector3}=await import('three')
  const {cars}=await import('../catalog.js')
  const {steeringLock}=await import('../steering.js')
  const {chassis,bodyMotion,steerWheels,footprint}=await import('../tyres.js')
  const {sculpt}=await import('../sculpt.js')
  const {formulaCar}=await import('../formula.js')
  const {brakePackage}=await import('../rims.js')
  const material=()=>new MeshStandardMaterial({side:DoubleSide})
  const low=process.argv.includes('--low')
  const filters=process.argv.slice(2).filter(value=>value!=='--low').map(Number)
  const body=new Matrix4(),inverse=new Matrix4(),local=new Matrix4(),rotation=new Euler()
  const point=new Vector3(),first=new Vector3(),second=new Vector3(),third=new Vector3()
  const report={low,cars:0,poses:0,samples:0,flexSamples:0,joints:0,corners:0,trays:0,minFenderHeight:Infinity,maxRoll:0,maxSteer:0,maxRearSteer:0,overlap:0,parts:{}}
  for(const car of cars){
    if(filters.length&&!filters.includes(car.id))continue
    const formula=car.type==='F'
    const parent=new Group()
    const chassisBox=new Mesh(new BoxGeometry(car.width*0.77,0.085,car.length*0.94),material())
    chassisBox.position.y=0.11
    if(!formula)parent.add(chassisBox)
    if([1,2,4].includes(car.id))formulaCar(parent,car,material(),material(),material(),material(),material(),low)
    else sculpt({car,parent,paint:material(),glass:material(),black:material(),silver:material(),red:material(),white:material(),radius:car.wheelRadius??0.35,low})
    parent.updateMatrixWorld(true)
    const setup=chassis(car,false),{wheels,travel}=setup,driver={car,wheels}
    const rims=wheels.map(wheel=>{
      const axle=wheel.front?0:1
      const {spec}=brakePackage(car.id,wheel.front)
      if(!spec.breadth)return null
      const lip=spec.breadth[axle]*0.0127+0.01
      if(lip<=wheel.tyreWidth/2)return null
      report.wideRims=(report.wideRims??0)+1
      return {lip,edge:spec.inch[axle]*0.0127+0.015}
    })
    const panels=wheels.map(()=>[])
    const trays=parent.children.filter(mesh=>mesh.name==='sill-tray')
    assert.equal(trays.length,formula||car.type==='P'||car.id===23?0:2,`${car.name} undertray count`)
    report.trays+=trays.length
    if(!formula)for(const wheel of wheels){
      const samples=[]
      const params=chassisBox.geometry.parameters
      const edge=0.5*params.width*chassisBox.scale.x*wheel.side
      const halfLength=0.5*params.depth*chassisBox.scale.z
      for(let station=-32;station<=32;station++){
        const depth=(wheel.front?-1:1)*car.base/2+station*0.014
        if(Math.abs(depth)>halfLength)continue
        for(let row=-2;row<=2;row++)samples.push(edge,chassisBox.position.y+row*params.height*chassisBox.scale.y/4,depth)
      }
      panels[wheel.corner].push({part:'chassis',samples:new Float32Array(samples)})
    }
    // Low-detail DRS hinges and actuators are named assemblies. Sample their
    // moving meshes in the assembled pose, retaining the owner's part label.
    const parts=[]
    for(const child of parent.children){
      if(child.isMesh)parts.push(child)
      else if(formula&&child.name.startsWith('formula-'))child.traverse(node=>{
        if(node.isMesh)parts.push({name:child.name,geometry:node.geometry,matrixWorld:node.matrixWorld})
      })
    }
    for(const mesh of parts){
      const sidePipe=[16,17,20,22].includes(car.id)&&mesh.name.startsWith('outlet-')
      const deck=mesh.name==='coach-deck'||mesh.name==='gt3-deck'
      const vents=mesh.name.startsWith('gt-louver-')||mesh.name.startsWith('rally-louver-')||mesh.name.startsWith('gt-vent-')||mesh.name.startsWith('prototype-vent-')||mesh.name.startsWith('gt-dive-')||mesh.name.startsWith('nismo-slot-')||mesh.name.startsWith('side-intake-')||mesh.name.startsWith('quarter-outlet-')||mesh.name==='epnine-splitter'
      const aero=deck||vents||mesh.name==='urus-fender-trim'||mesh.name.startsWith('gt-side-')||mesh.name.startsWith('diffuser-')||mesh.name.startsWith('rally-mud-')||formula&&(mesh.name.startsWith('formula-')||['front-foil','front-endplate','front-foil-link'].includes(mesh.name))
      if(!aero&&!sidePipe&&!['wheel-liner','wheel-lip','wheel-throat','wheel-back','wheel-fender','wheel-rib','wheel-bolt','sill-tray','sill-flange','sill-bolt'].includes(mesh.name))continue
      const {index,attributes:{position}}=mesh.geometry
      const indices=index?.count??position.count
      const samples=new Float32Array(position.count*3+indices)
      for(let vertex=0;vertex<position.count;vertex++){
        point.fromBufferAttribute(position,vertex).applyMatrix4(mesh.matrixWorld).toArray(samples,3*vertex)
      }
      for(let offset=0;offset<indices;offset+=3){
        first.fromArray(samples,(index?index.array[offset]:offset)*3)
        second.fromArray(samples,(index?index.array[offset+1]:offset+1)*3)
        third.fromArray(samples,(index?index.array[offset+2]:offset+2)*3)
        first.add(second).add(third).divideScalar(3).toArray(samples,position.count*3+offset)
      }
      if(aero){
        const outer=wheels.map(()=>[])
        for(let offset=0;offset<samples.length;offset+=3){
          const east=samples[offset],south=samples[offset+2]
          if(Math.abs(east)<0.25||Math.abs(Math.abs(south)-car.base/2)>0.6)continue
          const corner=(east>0?1:0)+(south>0?2:0)
          outer[corner].push(east,samples[offset+1],south)
        }
        for(const [corner,points] of outer.entries())if(points.length)panels[corner].push({part:mesh.name,samples:new Float32Array(points)})
        continue
      }
      const corner=(samples[0]>0?1:0)+(samples[2]>0?2:0)
      if(sidePipe||mesh.name.startsWith('sill-')){
        for(const axle of [0,2])panels[corner%2+axle].push({part:mesh.name,samples})
        continue
      }
      panels[corner].push({part:mesh.name.slice(6),samples,stride:index.array[2]-1,count:position.count})
    }
    for(const corner of panels){
      if(formula){
        assert.ok(corner.length,`${car.name} missing aerodynamic panels`)
        continue
      }
      for(const name of ['liner','lip','fender','throat'])assert.ok(corner.some(panel=>panel.part===name),`${car.name} missing ${name}`)
      assert.ok(corner.some(panel=>panel.part.endsWith('-deck')),`${car.name} missing upper surface`)
      const lip=corner.find(panel=>panel.part==='lip'),liner=corner.find(panel=>panel.part==='liner')
      const fender=corner.find(panel=>panel.part==='fender')
      assert.equal(liner.stride,lip.stride)
      assert.equal(fender.stride,lip.stride)
      const reversed=[33,34,60,61].includes(car.id)
      let height=Infinity
      for(let vertex=0;vertex<lip.stride;vertex++){
        first.fromArray(lip.samples,3*vertex)
        second.fromArray(liner.samples,3*vertex)
        assert.ok(first.distanceTo(second)<1e-6,`${car.name} detached liner ${vertex}`)
        const outer=fender.samples[vertex*3+1],inner=fender.samples[(fender.count-fender.stride+vertex)*3+1]
        height=Math.min(height,reversed?outer-inner:inner-outer)
        report.joints++
      }
      assert.ok(height>0.001,`${car.name} folded fender`)
      report.minFenderHeight=Math.min(report.minFenderHeight,height)
      const ends=corner.filter(panel=>panel.part==='throat').sort((front,rear)=>front.samples[2]-rear.samples[2])
      assert.equal(ends.length,2)
      for(const [edge,wall] of ends.entries()){
        assert.equal(wall.stride,liner.count/liner.stride,car.name+' wheel throat sampling')
        const start=car.type==='P'?0:wall.count-wall.stride
        for(let vertex=0;vertex<wall.stride;vertex++){
          first.fromArray(wall.samples,3*(start+vertex))
          second.fromArray(liner.samples,3*(vertex*liner.stride+edge*(liner.stride-1)))
          assert.ok(first.distanceTo(second)<1e-6,`${car.name} detached end ${edge} ${vertex}: ${first.distanceTo(second)}`)
          report.corners++
        }
      }
    }
    const worst={}
    for(const [label,lock,front,rear,transfer,bump,kph] of cases)for(const direction of [-1,1]){
      driver.speed=kph/3.6
      driver.steer=direction*lock*steeringLock(car)
      steerWheels(driver)
      for(const wheel of wheels){
        const outside=-wheel.side*direction
        wheel.compression=travel*((wheel.front?front:rear)+outside*transfer)
        wheel.bump=outside>0&&wheel.front?bump:0
        wheel.load=wheel.staticLoad*(1+(wheel.front?front:rear)+outside*transfer)
        footprint(wheel)
      }
      bodyMotion(driver,car,setup)
      body.makeRotationFromEuler(rotation.set(driver.pitch,0,driver.roll)).setPosition(0,driver.heave,0)
      report.maxRoll=Math.max(report.maxRoll,Math.abs(driver.roll)*180/Math.PI)
      for(const wheel of wheels){
        const {side,front,radius,tyreWidth,offset,steer,camber,rollingRadius,load,staticLoad,contactLength,corner}=wheel
        assert.ok(Number.isFinite(steer)&&Number.isFinite(camber),`${car.name} ${label} wheel angle`)
        if(!front)report.maxRearSteer=Math.max(report.maxRearSteer,Math.abs(steer)*180/Math.PI)
        const {half,slopes}=profile(wheel,car.type==='C')
        const rim=rims[corner]
        inverse.makeRotationFromEuler(rotation.set(0,-steer,-side*camber))
        inverse.setPosition(offset,rollingRadius+wheel.bump,(front?-1:1)*car.base/2).invert()
        local.multiplyMatrices(inverse,body)
        const depth=radius-Math.sqrt(radius**2-0.25*contactLength**2)
        const lateral=direction*transfer*1.75
        const shift=0.009*Math.tanh(lateral)*Math.min(1,load/staticLoad)
        const spread=0.014*0.56*Math.min(2.1,load/staticLoad)*Math.min(1.35,wheel.hotPressureKPa/wheel.pressureKPa)
        report.maxSteer=Math.max(report.maxSteer,Math.abs(steer)*180/Math.PI)
        for(const {part,samples} of panels[corner]){
          for(let index=0;index<samples.length;index+=3){
            point.fromArray(samples,index).applyMatrix4(local)
            const radial=Math.sqrt(point.y**2+point.z**2)
            const contact=1-smooth((radial+point.y-depth)/0.036)
            if(contact>0)report.flexSamples++
            const across=Math.abs(point.x-shift*contact)/(1+contact*spread/(tyreWidth/2))
            let overlap=Math.min(radius-radial,half-across)
            if(overlap>0)for(const [slope,intercept,normal] of slopes){
              overlap=Math.min(overlap,(radius-radial-slope*across-intercept)*normal)
            }
            if(rim){
              const rimOverlap=Math.min(rim.edge-radial,rim.lip-Math.abs(point.x))
              report.minRimMarginMm=Math.min(report.minRimMarginMm??Infinity,Math.round(-10000*rimOverlap)/10)
              overlap=Math.max(overlap,rimOverlap)
            }
            report.samples++
            if(overlap<=0)continue
            report.overlap++
            const amount=Math.ceil(10000*overlap)/10
            if(amount>(worst[part]?.[0]??0))worst[part]=[amount,label,corner,...samples.slice(index,index+3).map(value=>Math.round(value*1000))]
            report.parts[part]=Math.max(report.parts[part]??0,amount)
          }
        }
      }
      report.poses++
    }
    if(Object.keys(worst).length)console.log(car.id,car.name,JSON.stringify(worst))
    report.cars++
  }
  assert.ok(report.cars&&report.samples)
  console.log(JSON.stringify(report))
  if(!filters.length)assert.ok(report.flexSamples>0)
  assert.equal(report.overlap,0,'wheel housing overlaps tyre envelope')
}

check().catch(error=>{console.error(error);process.exitCode=1})
