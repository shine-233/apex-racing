const {chromium}=require('playwright-core')
const esbuild=require('esbuild')

function checkCaliperBolts(pivot,side,front,formula,ray,origin,direction){
  const {rotor,thickness,plane,pistons}=pivot.userData.brakeFit
  const scale=rotor/0.205
  const parts=pivot.children.filter(part=>part.isMesh&&!part.geometry.attributes.uv)
  const boltLevel=pistons<=2?0.069:pistons>=8?0.11:0.102
  const up=formula?Math.sin(0.472)*rotor*0.912:boltLevel*scale
  const south=(front?1:-1)*(formula?Math.cos(0.472)*rotor*0.912:0.163*scale)
  const samples=formula?[[0.00014,0.0288],[0.003,0.03]]:[[0.00014,0.0354],[0.0038*scale,0.037]]
  for(const end of formula?[1,-1]:[1])for(const sign of [-1,1])for(const [offset,level] of samples){
    const axial=plane-(end<0?thickness:0)+end*0.05
    origin.set(side*axial,sign*up+offset,south+0.00012).applyMatrix4(pivot.matrixWorld)
    ray.set(origin,direction.set(-side*end,0,0))
    const hit=ray.intersectObjects(parts,false)[0]
    if(!hit||Math.abs(0.05-level-hit.distance)>0.00002)throw Error('caliper recess '+[rotor,side,front,sign,end,level,hit?.distance])
  }
}

async function checkVanes(){
  const assert=require('node:assert/strict')
  const {Group,LatheGeometry,Mesh,MeshStandardMaterial,Vector2,Vector3,Raycaster,DoubleSide}=await import('three')
  const {wheelBrake}=await import('./wheelBrake.js')
  const {frictionTrack}=await import('./wheelSurface.js')
  const {mergeWheel,brakePackage}=await import('./rims.js')
  const samples=[
    [39,0.14,0.024,36,{}],[37,0.174,0.035,44,{}],
    [15,0.195,0.0357,48,{competition:true}],[38,0.149,0.035,48,{pairedSlots:6}],
    [60,0.204,0.034,50,{dimpled:true}],[33,0.205,0.036,56,{drilled:true}],
    [36,0.195,0.034,56,{drilled:true}],[34,0.18,0.032,56,{drilled:true}]
  ]
  if(process.argv.includes('--vanes-all')){
    const {cars}=await import('./catalog.js')
    const {brakeSystem,classicDiscs,compactBrakes,gtDiscs,historicDiscs,hyperDiscs,roadDiscs}=await import('./brakes.js')
    samples.length=0
    for(const car of cars)for(const front of [true,false]){
      const {id}=car
      if([1,2,4].includes(id))continue
      const {spec,rotor,thickness,drum,vented,carbonVents,...options}=brakePackage(id,front)
      const hardware=classicDiscs[id]??compactBrakes[id]??gtDiscs[id]??historicDiscs[id]??hyperDiscs[id]??roadDiscs[id]
      if(hardware){
        const physics=brakeSystem(car),end=front?0:1
        assert.equal(spec.disc,hardware.disc)
        assert.equal(spec.thick,hardware.thick)
        assert.equal(drum?options.lining:rotor,physics.discs[end]/2000)
        assert.equal(thickness,physics.thickness[end]/1000)
      }
      if(id===23){
        assert.equal(rotor,front?0.21:0.1925)
        assert.equal(options.pistonCount,6)
      }
      if(id===24||id===28){
        assert.equal(rotor,front?0.199:0.19)
        assert.equal(thickness,front?(id===24?0.038:0.036):0.034)
      }
      if(id===29||id===33||id===48||id===53||id===60||id===61)assert.equal(options.castBridge,id<60?'porsche-black':'porsche-white')
      if(id===44){
        assert.equal(rotor,front?0.2:0.19)
        assert.equal(thickness,front?0.038:0.028)
        assert.equal(options.pistonCount,front?6:1)
        assert.equal(vented,true)
      }
      if(id===45)assert.equal(options.castBridge,front?'audi-ceramic':false)
      if(id===46){
        assert.equal(options.castBridge,'blackwing')
        assert.equal(spec.pistons,roadDiscs[id].pistons)
        assert.equal(options.pistonCount,front?6:4)
        assert.equal(rotor,front?0.2:0.185)
        assert.equal(spec.mass[front?0:1],front?7.5:5.8)
      }
      if(id===47)assert.equal(options.castBridge,'ultra')
      if(id===50)assert.equal(options.castBridge,'nextev')
      if(id===52)assert.equal(options.castBridge,front?'lamborghini':false)
      if(id===54)assert.equal(options.castBridge,'sport-sv')
      if(id===37||id===49||id===51){
        assert.equal(options.pistonCount,front?4:1)
        assert.equal(vented,true)
      }
      if(id===34){
        assert.equal(rotor,front?0.199:0.18)
        assert.equal(thickness,front?0.036:0.032)
        assert.equal(vented,true)
      }
      if(id===38){
        assert.equal(rotor,front?0.149:0.1515)
        assert.equal(thickness,front?0.028:0.023)
        assert.equal(vented,true)
      }
      if(id===39){
        assert.equal(spec.pistons,compactBrakes[id].pistons)
        assert.equal(options.pistonCount,1)
        assert.equal(rotor,0.14)
        assert.equal(thickness,front?0.022:0.0095)
        assert.equal(vented,front)
        assert.equal(drum,false)
      }
      if(id===55||id===57){
        assert.equal(rotor,id===55?(front?0.175:0.1525):(front?0.1675:0.14))
        assert.equal(thickness,id===55?(front?0.032:0.011):(front?0.03:0.01))
        assert.equal(vented,front)
        assert.equal(drum,false)
      }
      if(id===59){
        assert.equal(rotor,front?0.1375:0.1295)
        assert.equal(thickness,front?0.022:0.009)
        assert.equal(vented,front)
        assert.equal(drum,false)
      }
      if(id===56){
        assert.equal(rotor,front?0.17:0.155)
        assert.equal(thickness,front?0.030:0.023)
        assert.equal(vented,true)
      }
      if(id===51){
        assert.equal(rotor,front?0.2:0.18)
        assert.equal(options.castBridge,front?'ioniq':false)
      }
      if(id===57)assert.equal(options.castBridge,front?'works':false)
      if(id===27){
        assert.equal(rotor,front?0.21:0.2)
        assert.equal(thickness,front?0.044:0.033)
        assert.equal(options.pistonCount,front?8:6)
      }
      if(id===29){
        assert.equal(car.wheels[front?0:1][0],front?1.664:1.612)
        assert.equal(rotor,front?0.205:0.195)
        assert.equal(thickness,front?0.036:0.032)
      }
      if(id===35){
        assert.deepEqual(car.wheels[front?0:1],front?[1.72,0.265,0.34675]:[1.701,0.345,0.3702])
        assert.equal(rotor,front?0.205:0.195)
        assert.equal(thickness,front?0.038:0.032)
        assert.equal(options.pistonCount,front?10:4)
      }
      if(id>=40&&id<=43){
        const [diameter,breadth,frontDisc,rearDisc,frontCount,rearCount]=[[18,null,370,330,4,4],[18,8,368,310,6,4],[16,9,310,290,4,4],[17,9,355,313,4,2]][id-40]
        assert.equal(spec.inch[front?0:1],diameter)
        if(breadth)assert.equal(spec.breadth[front?0:1],breadth)
        assert.equal(rotor,(front?frontDisc:rearDisc)/2000)
        assert.equal(options.pistonCount,front?frontCount:rearCount)
        assert.equal(vented,true)
      }
      if(drum)continue
      const count=!vented||carbonVents?0:options.competition||options.pairedSlots?48:options.dimpled?50:options.drilled?56:rotor>=0.16?44:36
      samples.push([id,rotor,thickness,count,{...options,front,vented,carbonVents,barrel:spec.inch[front?0:1]*0.0127-0.017}])
    }
  }
  let mouths=0,bores=0,bytes=0,triangles=0,discs=0,solid=0,carbon=0,carbonMouths=0,saved=0
  for(const [id,rotor,thickness,count,options] of samples)for(const side of [-1,1]){
    const pivot=new Group(),axle=new Group(),material=()=>new MeshStandardMaterial({side:DoubleSide})
    const steel=material(),dark=material(),accent=material(),silver=material(),black=material()
    if(options.castBridge)accent.color.setHex(brakePackage(id,options.front).spec.caliper)
    pivot.userData.brakeFit={rotor}
    frictionTrack(steel,rotor,rotor*0.47,id,options.front??true)
    function profile(finish,points,steps=96){
      const geometry=new LatheGeometry(points.map(point=>new Vector2(...point)),steps)
      const mesh=new Mesh(geometry,finish)
      mesh.rotation.z=-side*Math.PI/2
      axle.add(mesh)
    }
    wheelBrake({pivot,axle,steel,dark,accent,silver,black,side,profile,rotor,thickness,barrel:rotor+0.034,face:0.125,front:true,vented:true,...options})
    const {vanes,plane,machining}=pivot.userData.brakeFit
    const ray=new Raycaster(),origin=new Vector3(),direction=new Vector3()
    checkCaliperBolts(pivot,side,options.front??true,false,ray,origin,direction)
    if(id===49){
      const pads=pivot.children.find(part=>part.material===dark)
      const backing=pivot.children.find(part=>part.material===black)
      const expected=options.front?0.0105:0.0085
      ray.far=0.018
      for(const end of [-1,1]){
        const face=plane-(end<0?thickness:0)
        ray.set(origin.set(side*face,0.003,(options.front?1:-1)*rotor*0.87),direction.set(side*end,0,0))
        const hits=ray.intersectObject(pads,false)
        const plate=ray.intersectObject(backing,false)[0]
        assert.equal(hits.length,2)
        assert(Math.abs(hits[0].distance-0.0003)<1e-6)
        assert(Math.abs(hits[1].distance-hits[0].distance-expected)<1e-6)
        assert(Math.abs(plate.distance-hits[1].distance)<1e-6)
      }
      ray.far=Infinity
    }
    if(id===55){
      assert.equal(options.castBridge,options.front?'brembo-white':false)
      assert.equal(options.bellBolts,options.front?10:12)
      const bell=axle.children.flatMap(part=>part.children).find(part=>part.material?.name==='wheel-bell')
      const shader={vertexShader:'',fragmentShader:'',uniforms:{}}
      bell.material.onBeforeCompile(shader)
      assert.equal(shader.uniforms.bellPitch.value,2*Math.PI/options.bellBolts)
      const {position,color}=bell.geometry.attributes,heads=new Set()
      for(let index=0;index<position.count;index++){
        const up=position.getY(index),south=position.getZ(index)
        if(color.getX(index)>0.02||Math.abs(Math.hypot(up,south)-rotor*0.47+0.007)>1e-6)continue
        const phase=Math.round(Math.atan2(south,up)/shader.uniforms.bellPitch.value)
        heads.add((phase+options.bellBolts)%options.bellBolts)
      }
      assert.equal(heads.size,options.bellBolts)
    }
    if(options.castBridge){
      const casting=pivot.children.find(part=>part.material===accent)
      assert(accent.vertexColors)
      if(id===50)assert.equal(accent.userData.enamelTint.getHex(),0x292b30)
      const {position,normal,color}=casting.geometry.attributes
      let letters=0
      for(let index=0;index<position.count;index++){
        if(options.castBridge==='works'?color.getX(index)<0.5:id===31||options.castBridge==='lamborghini'||id===47||id===54||options.castBridge==='porsche-black'?color.getY(index)>0.1:color.getY(index)<0.5)continue
        origin.fromBufferAttribute(position,index)
        assert(normal.getX(index)*side>0.999)
        assert(Math.abs(origin.x*side-plane-0.04072)<1e-6)
        ray.set(origin,direction.set(-side,0,0))
        ray.near=0.0001
        const bridge=ray.intersectObject(casting,false)[0]
        assert(bridge&&Math.abs(bridge.distance-0.00022)<1e-6,'missing casting under lettering '+[side,options.front,index,bridge?.distance])
        letters++
      }
      if(id===46){
        assert(letters>=60)
        const scale=rotor/0.205*(options.front?0.00108:0.00084)
        for(const [level,reach,ink] of [[-40,6,true],[-9,4,false],[16,4,false],[2,4,true],[-17,-1,false],[9,-1,false],[-22,-7,false],[4,-7,false]]){
          const rise=(level+2.5)*scale
          const radius=rotor/0.205*0.174+reach*scale-2.4*rise**2*0.205/rotor
          const end=options.front?1:-1
          ray.set(origin.set(side*(plane+0.05),side*end*rise,end*radius),direction.set(-side,0,0))
          const mark=ray.intersectObject(casting,false)[0]
          assert.ok(mark&&Math.abs(mark.distance-(ink?0.00928:0.0095))<1e-6,'V-Series inlay '+[level,reach,mark?.distance])
        }
      }else if(id===51)assert.equal(letters,10)
      else assert(letters>(id===27?70:100))
      ray.near=0
    }
    if(!count){
      assert(!vanes)
      if(options.carbonVents){
        carbon++
        const {columns,rows,center,spacing}=pivot.userData.brakeFit.vents
        const crown=axle.children.find(mesh=>mesh.material===steel&&mesh.geometry.index?.count===columns*rows*48)
        const passage=axle.children.find(mesh=>mesh.material!==steel&&mesh.geometry.index?.count===columns*rows*48)
        assert(crown&&passage)
        const {position,normal}=crown.geometry.attributes
        assert(position.count<columns*rows*16)
        saved+=(columns*rows*16-position.count)*24
        for(let vertex=0;vertex<position.count;vertex++){
          const facing=position.getY(vertex)*normal.getY(vertex)+position.getZ(vertex)*normal.getZ(vertex)
          assert(facing>rotor*0.999,'inverted vent mouth '+[id,side,vertex,facing])
        }
        for(let column=0;column<columns;column++)for(let row=0;row<rows;row++){
          const index=16*(column*rows+row),wall=passage.geometry.attributes
          const level=side*(center+(row-1)*spacing)
          assert(Math.abs(wall.position.getX(index)-level-side*0.0028)<1e-6)
          assert(wall.normal.getX(index)*side<-0.91)
          const depth=Math.hypot(wall.position.getY(index+1),wall.position.getZ(index+1))
          assert(Math.abs(rotor-depth-0.015)<1e-6)
          carbonMouths++
        }
      }
      else solid++
      continue
    }
    discs++
    assert.equal(vanes.count,count)
    assert(vanes.width>=0.0016&&vanes.width<=0.0044,'invalid vane width '+[id,vanes.width])
    const impeller=axle.children.find(mesh=>mesh.geometry.attributes.position.count===count*(vanes.sections+2)*4)
    assert(impeller,'missing indexed rotor vanes '+id)
    const geometry=impeller.geometry
    bytes+=geometry.index.array.byteLength+geometry.attributes.position.array.byteLength+geometry.attributes.normal.array.byteLength
    triangles+=geometry.index.count/3
    mergeWheel(axle)
    const disc=axle.children.find(mesh=>mesh.material===steel)
    for(const [radius,surface] of [[0.032,black],[0.0395,silver],[rotor*0.8,steel],[rotor+0.012,null]]){
      origin.set(-0.27*side,radius*Math.sin(0.125),radius*Math.cos(0.125))
      ray.set(origin,direction.set(side,0,0))
      const first=ray.intersectObjects(axle.children,true)[0]
      assert((first?.object.material??null)===surface,'incorrect inboard exposure '+[id,side,radius])
    }
    for(let index=0;index<count;index++){
      const sweep=vanes.drilled?0.36*2*Math.PI/count*(rotor-0.011-vanes.outer)/(rotor*0.115):0
      for(const shift of [0,0.5]){
        const angle=2*Math.PI*(index+shift)/count+sweep
        direction.set(0,-Math.sin(angle),-Math.cos(angle))
        origin.copy(direction).multiplyScalar(-rotor-0.003)
        origin.x=side*(plane-thickness/2)
        ray.set(origin,direction)
        const distance=ray.intersectObject(disc,false)[0]?.distance??Infinity
        assert(shift?Math.abs(distance-0.00375)<0.0001:distance>0.012,'blocked inlet or missing tip '+[id,side,index,shift,distance])
      }
      mouths++
    }
    if(vanes.drilled)for(let column=0;column<28;column++)for(let row=0;row<4;row++){
      const angle=(column+row*0.18)*2*Math.PI/28,radius=rotor-0.011-row*rotor*0.115
      direction.set(-side,0,0)
      for(const offset of [-0.0002,0.0002]){
        origin.set(side*(plane+0.001),radius*Math.sin(angle)+offset*Math.cos(angle),radius*Math.cos(angle)-offset*Math.sin(angle))
        ray.set(origin,direction)
        const hit=ray.intersectObject(disc,false)[0]
        assert(!hit,'blocked drilled bore '+[id,side,column,row,offset,hit?.distance])
      }
      bores++
    }
    if(options.pairedSlots)for(let index=0;index<12;index++)for(const face of [-1,1]){
      const angle=index*Math.PI/6,radius=0.77*rotor
      const slot=index%2===0?face>0:face<0
      direction.set(-side*face,0,0)
      origin.set(side*(plane+(face>0?0.001:-thickness-0.001)),radius*Math.cos(angle),radius*Math.sin(angle))
      ray.set(origin,direction)
      const hit=ray.intersectObject(disc,false)[0]
      assert(hit&&Math.abs(hit.distance-(slot?0.0026:0.001))<0.00005,'incorrect paired slot depth '+[id,side,index,face])
    }
  }
  const previousBytes=discs*54*(24*6*4+36*2)
  assert(bytes<previousBytes)
  assert(triangles<=discs*54*12)
  console.log('Rotor ventilation',{discs,mouths,bores,bytes,previousBytes,triangles,previousTriangles:discs*54*12})
  console.log('Caliper fasteners',{vented:discs,solid,carbon,probes:4*(discs+solid+carbon)})
  if(carbon)console.log('Carbon vents',{carbonMouths,saved})
}

async function checkFormula(){
  const assert=require('node:assert/strict')
  const {DataUtils,Group,LatheGeometry,Vector3,Raycaster}=await import('three')
  const {cars}=await import('./catalog.js')
  const {slick}=await import('./slick.js')
  const {mergeWheel}=await import('./rims.js')
  let wheels=0,probes=0,changes=0,badgeBytes=0,expandedBytes=0
  const tread={drySaved:0,wetSaved:0,maxTexelError:0,maxNormalError:0,seams:0,maxGap:0,maxMismatch:0}
  function checkShoulders(tyre,wall,radius){
    const {points,segments}=tyre.geometry.parameters
    const position=new Vector3(),normal=new Vector3(),seam=new Map()
    const local=wall.parent.matrixWorld.clone().invert()
    const transforms=new Map([wall,tyre].map(mesh=>[mesh,local.clone().multiply(mesh.matrixWorld)]))
    function sample(mesh,index){
      const attributes=mesh.geometry.attributes
      position.fromBufferAttribute(attributes.position,index).applyMatrix4(transforms.get(mesh))
      normal.fromBufferAttribute(attributes.normal,index).transformDirection(transforms.get(mesh))
      const station=Math.round(Math.atan2(position.y,position.z)*segments/(Math.PI*2))
      return (position.x<0?segments:0)+(station+segments)%segments
    }
    for(let index=0;index<wall.geometry.attributes.position.count;index++){
      const key=sample(wall,index)
      if(Math.abs(Math.hypot(position.y,position.z)-radius+0.029)<1e-6)seam.set(key,[position.clone(),normal.clone()])
    }
    assert.equal(seam.size,segments*2)
    for(let ring=0;ring<segments;ring++)for(const end of [0,points.length-1]){
      const key=sample(tyre,ring*points.length+end)
      const [edge,direction]=seam.get(key)
      tread.maxGap=Math.max(tread.maxGap,position.distanceTo(edge))
      tread.maxMismatch=Math.max(tread.maxMismatch,normal.distanceTo(direction))
      tread.seams++
      seam.delete(key)
    }
    assert.equal(seam.size,0)
  }
  function checkTread(shape,width){
    const {points,segments}=shape.parameters
    const reference=new LatheGeometry(points,segments)
    const {position,normal,uv}=shape.attributes
    assert.deepEqual(shape.index.array,reference.index.array)
    assert.deepEqual(position.array,reference.attributes.position.array)
    for(let index=0;index<position.count;index++){
      const length=Math.hypot(normal.getX(index),normal.getY(index),normal.getZ(index))
      tread.maxNormalError=Math.max(tread.maxNormalError,Math.abs(length-1))
      const along=Math.floor(index/points.length)/segments,across=0.5+points[index%points.length].y/width
      tread.maxTexelError=Math.max(tread.maxTexelError,2048*Math.abs(uv.getX(index)-along),384*Math.abs(uv.getY(index)-across))
    }
    reference.dispose()
    return position.count*20-normal.array.byteLength-uv.array.byteLength
  }
  for(const id of [1,2,4]){
    const car=cars[id],root=new Group(),labels=new Set(),covers=new Set()
    for(const front of [true,false])for(const side of [-1,1]){
      const pivot=new Group(),axle=new Group()
      root.add(pivot);pivot.add(axle);pivot.position.z=front?-1:1
      const [,width,radius]=car.wheels[front?0:1]
      slick(pivot,axle,side,width,radius,front,car)
      mergeWheel(axle)
      root.updateMatrixWorld(true)
      checkCaliperBolts(pivot,side,front,true,new Raycaster(),new Vector3(),new Vector3())
      let tyre
      axle.traverse(mesh=>{
        if(mesh.material?.name==='wheel-slick')tyre=mesh
        if(mesh.material?.name==='wheel-cover')covers.add(mesh.material.map)
      })
      const material=tyre.material,{lettering,spokeSweep,drainage}=material.userData
      labels.add(lettering.map)
      for(const type of ['dry','wet']){
        const shape=axle.getObjectByName('wheel-'+type+'-compound').geometry
        const {position,normal}=shape.attributes
        assert(shape.index&&!shape.attributes.uv)
        assert.equal(shape.index.count,type==='dry'?2970:4308)
        for(let vertex=0;vertex<normal.count;vertex++){
          const length=Math.hypot(normal.getX(vertex),normal.getY(vertex),normal.getZ(vertex))
          assert(Math.abs(length-1)<0.00001)
        }
        badgeBytes+=shape.index.array.byteLength+position.array.byteLength+normal.array.byteLength
        expandedBytes+=shape.index.count*32
      }
      const dry=material.map.image.data
      const wall=axle.children.find(mesh=>mesh.material?.name==='wheel-sidewall')
      tread.drySaved+=checkTread(tyre.geometry,width)
      checkShoulders(tyre,wall,radius)
      let rain
      for(const rimSpeed of [50,0,-50,0,50,0]){
        const wetTyre=rimSpeed!==0,old=tyre.geometry
        pivot.userData.updateWheel({rimSpeed,wetTyre,rollingRadius:radius})
        checkShoulders(tyre,wall,radius)
        assert.notEqual(old,tyre.geometry)
        assert.equal(spokeSweep.value>0,wetTyre)
        assert.equal(drainage.value.x>0,wetTyre)
        if(!rain){
          rain=material.map.image.data
          tread.wetSaved+=checkTread(tyre.geometry,width)
        }
        assert.notEqual(rain,dry)
        assert.equal(material.map.image.data,wetTyre?rain:dry)
        changes++
      }
      wheels++
      if(id===4)continue
      const mounts=axle.children.filter(mesh=>['wheel-rim','wheel-cover-seat'].includes(mesh.material?.name))
      const beam=new Raycaster(),direction=new Vector3(-side,0,0)
      for(let index=0;index<12;index++){
        const phase=index*Math.PI/6
        for(const [offset,depth] of [[0,0.005],[0.002,0.0038],[0.0033,0.005]]){
          const tangential=0.00016
          const origin=new Vector3(side*width/2,(0.2+offset)*Math.cos(phase)-tangential*Math.sin(phase),(0.2+offset)*Math.sin(phase)+tangential*Math.cos(phase))
          beam.set(origin.applyMatrix4(axle.matrixWorld),direction)
          const hit=beam.intersectObjects(mounts,false)[0]
          assert(hit&&Math.abs(hit.distance-depth)<0.00001,car.name+' cover screw '+index)
          probes++
        }
      }
    }
    assert.equal(labels.size,1)
    assert.equal(covers.size,id===4?0:1)
    const [strip]=labels
    const {data,width,height}=strip.image
    assert.equal(data.byteLength,39936)
    for(let row=0;row<height;row++){
      let previous=0
      for(let column=0;column<width;column++){
        const value=DataUtils.fromHalfFloat(data[row*width+column])
        assert(value>=previous&&value<=previous+0.052)
        previous=value
      }
      assert(row%26===0||row%26===25?previous===0:previous>1)
    }
    const tables=[...labels,...covers]
    let released=0
    for(const table of tables)table.addEventListener('dispose',()=>released++)
    for(const pivot of root.children){
      assert.equal(released,0)
      pivot.traverse(mesh=>{
        if(!mesh.isMesh)return
        mesh.geometry.dispose()
        if(mesh.material.map?.userData.owned)mesh.material.map.dispose()
        mesh.material.dispose()
      })
      assert(!pivot.userData.updateWheel)
    }
    assert.equal(released,tables.length)
    for(const table of tables)assert.equal(table.image.data,null)
  }
  assert(badgeBytes<expandedBytes)
  assert(tread.drySaved>0&&tread.wetSaved>0&&tread.maxNormalError<0.000027&&tread.maxTexelError<0.016)
  assert(tread.maxGap<1e-6&&tread.maxMismatch<0.00005)
  console.log('Formula wheels',{wheels,probes,changes,badgeBytes,expandedBytes,tread})
}

async function checkRoadChannels(){
  const assert=require('node:assert/strict')
  const {Group,LatheGeometry,MeshStandardMaterial,ShaderLib}=await import('three')
  const {lowWheel,brakePackage}=await import('./rims.js')
  const {roadTyre,roadPatterns}=await import('./roadTyre.js')
  const {cars}=await import('./catalog.js')
  const noop=()=>{}
  const context=new Proxy({
    createImageData:(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)}),
    putImageData({width,height,data}){
      const expected=new Uint8ClampedArray(data.length)
      let seed=718
      for(let row=0;row<height;row++)for(let column=0;column<width;column++){
        seed=(Math.imul(seed,1664525)+1013904223)>>>0
        const grain=(seed>>>28)-7,offset=(row*width+column)*4
        const value=row>54&&row<422?36+grain+2*Math.sin(row*2.7):26+grain*0.42
        expected[offset]=value;expected[offset+1]=value;expected[offset+2]=value+2;expected[offset+3]=255
      }
      assert.equal(Buffer.compare(Buffer.from(data.buffer),Buffer.from(expected.buffer)),0)
      this.putImageData=noop
    }
  },{get:(target,key)=>target[key]??noop})
  globalThis.document={createElement:()=>{
    const stamps=[]
    const brush=Object.create(context)
    brush.putImageData=pixels=>context.putImageData(pixels)
    brush.fillRect=(left,top,length,width)=>{
      if(brush.fillStyle==='#242426')stamps.push({left,top,length,width})
    }
    return {getContext:()=>brush,stamps}
  }}
  const stats={wheels:0,grooves:0,wearBars:0,patterns:0,shared:0,bytes:0,saved:0,maxNormalError:0,maxTexelError:0,maxWallError:0}
  const race={profiles:0,changes:0,releases:0,maxNormalError:0}
  function checkRaceProfile(shape){
    const {points,segments}=shape.parameters
    const reference=new LatheGeometry(points,segments)
    reference.normalizeNormals()
    const {normal,position}=shape.attributes
    assert.deepEqual(shape.index.array,reference.index.array)
    assert.deepEqual(position.array,reference.attributes.position.array)
    for(let index=0;index<normal.array.length;index++){
      const error=Math.abs(normal.array[index]/32767-reference.attributes.normal.array[index])
      race.maxNormalError=Math.max(race.maxNormalError,error)
    }
    reference.dispose()
    race.profiles++
  }
  const patterns=new Set()
  for(const car of cars){
    if([1,2,4].includes(car.id))continue
    const rubber=new MeshStandardMaterial(),geometry=new Set(),materials=new Set()
    for(const end of [0,1]){
      const {spec,tyreKind}=brakePackage(car.id,!end)
      const [,width,radius]=car.wheels[end],inch=spec.inch[end]
      if(car.id===30){
        assert.equal(width,end?0.355:0.255)
        assert.ok(Math.abs(radius-(end?0.35545:0.3305))<1e-6)
      }
      const bead=spec.breadth?spec.breadth[end]*0.0127:width/2-0.01
      if(tyreKind!=='road'){
        for(const side of [-1,1]){
          const axle=new Group()
          const casing=roadTyre(axle,rubber,side,radius,inch*0.0127,width/2,inch,tyreKind,bead,car.id,end,spec.supplier)
          const tyre=axle.children[0].children[0]
          materials.add(casing)
          if(!geometry.has(tyre.geometry))checkRaceProfile(tyre.geometry)
          if(casing.userData.setRain)for(const wet of [true,false]){
            const prior=tyre.geometry
            prior.addEventListener('dispose',()=>race.releases++)
            casing.userData.setRain(wet)
            race.changes++
            assert.equal(race.changes,race.releases)
            assert.notEqual(tyre.geometry,prior)
            assert.equal(casing.userData.drainage.value.x>0,wet)
            checkRaceProfile(tyre.geometry)
          }
          geometry.add(tyre.geometry)
        }
        continue
      }
      const mount=new Group(),distant=new Group()
      mount.add(distant)
      lowWheel(mount,distant,1,width,radius,!end,car.id,{rubber})
      mount.traverse(part=>{
        if(!part.isMesh)return
        materials.add(part.material);geometry.add(part.geometry)
      })
      const shader={...ShaderLib.standard,uniforms:{}}
      distant.children[0].material.onBeforeCompile(shader)
      const {tyreGrooves,tyreSpans,tyreLayout}=shader.uniforms
      const centers=tyreGrooves.value.toArray().filter(value=>value!==2)
      const spans=tyreSpans.value.toArray(),depth=tyreLayout.value.x
      if(tyreLayout.value.w){centers.push(tyreLayout.value.z);spans.push(tyreLayout.value.w)}
      let paired
      for(const side of [-1,1]){
        const axle=new Group()
        const casing=roadTyre(axle,rubber,side,radius,inch*0.0127,width/2,inch,tyreKind,bead,car.id,end,spec.supplier)
        const tyre=axle.children[0].children[0]
        materials.add(casing)
        patterns.add(casing.userData.channels.pattern)
        assert.equal(depth,casing.userData.deflection.grooveDepth)
        assert.equal(casing.userData.wallFlex.value,car.id===35||car.id===36?0.58:1)
        if(car.id===35)assert.equal(casing.map.name,end?'345/30  ZRF21  (111Y) XL':'265/35  ZRF20  (99Y) XL')
        const service={23:[99,108],26:[99,108],28:[93,106],29:[95,104]}[car.id]
        if(service)assert.ok(casing.map.name.endsWith('ZR'+inch+'  ('+service[end]+'Y)'))
        if(car.id===29){
          const seats=tyre.geometry.parameters.points.filter(point=>Math.abs(point.x-inch*0.0127+0.004)<1e-6)
          assert.equal(seats.length,2)
          assert.ok(Math.abs(seats[1].y-seats[0].y-(end?0.3175:0.2413))<1e-6)
        }
        if(car.id===30){
          assert.equal(casing.map.name,end?'355/25  ZR21  (107Y)':'255/30  ZR20  (92Y)')
          assert.equal(casing.map.userData.treadCompound,'PIRELLI   P ZERO CORSA')
        }
        if(car.id===49||car.id===51||car.id===54){
          const {points}=tyre.geometry.parameters
          const at=(drop,inset)=>points.some(point=>Math.abs(radius-point.x-drop)<1e-6&&Math.abs(width/2-point.y-inset)<1e-6)
          const {position,uv}=tyre.geometry.attributes
          function countGrooves(band,threshold,maxDepth){
            const row=points.findIndex((point,index)=>Math.abs((1-uv.getY(index))*512-band)<0.005)
            assert.ok(row>0,car.name+' missing outer shoulder')
            let cuts=0,low=false,previous=2
            for(let index=row;index<position.count;index+=points.length){
              const drop=points[row].x-Math.hypot(position.getX(index),position.getZ(index))
              assert.ok(drop>=-1e-6&&drop<maxDepth+1e-6,car.name+' invalid lateral groove depth')
              assert.ok(uv.getX(index)<previous,car.name+' folded lateral groove')
              previous=uv.getX(index)
              if(drop>threshold&&!low)cuts++
              low=drop>threshold
            }
            return cuts
          }
          if(car.id===49){
            assert.ok(at(0.001,end?0.022:0.024)&&at(0.008,0.007)&&at(0.024,0.0024),'incorrect T1 shoulder profile')
            assert.ok(at(radius-inch*0.0127-0.015,0.0003),'missing T1 rim protector')
            assert.ok(Math.abs(points.at(-1).y-points[0].y-(end?0.2667:0.2413))<1e-6,'incorrect Arachnid rim breadth')
            assert.equal(countGrooves(370,0.0047,0.0048),64,'incorrect T1 lateral groove count')
          }else if(car.id===54){
            assert.ok(at(0.001,end?0.025:0.027)&&at(0.009,0.008)&&at(0.023,0.002),'incorrect A/S 4 shoulder')
            assert.equal(countGrooves(373,0.0052,0.0053),72,'incorrect A/S 4 shoulder groove count')
            assert.equal(countGrooves(426,0.0011,0.0012),72,'missing A/S 4 groove outlets')
          }else{
            assert.ok(at(0.001,0.023)&&at(0.005,0.01)&&at(0.019,0.0024),'incorrect HN shoulder profile')
            assert.equal(countGrooves(371,0.001,0.0051),32,'incorrect HN long groove count')
            assert.equal(countGrooves(393,0.005,0.0051),32,'incorrect HN deep groove count')
            assert.equal(countGrooves(393,0.0034,0.0051),64,'incorrect HN short groove count')
            assert.equal(countGrooves(420,0.0009,0.002),64,'missing HN groove outlets')
          }
        }
        if(car.id>=40&&car.id<=43){
          const [marking,section,outerRadius,tread]=car.id===43?['235/40  R17  80W',0.25,0.31,0.23]:car.id===42?['255/50  R16  89W',0.256,0.3305,0.225]:['235/40  R18',0.225,0.325,0.21]
          assert.equal(casing.map.name,marking)
          assert.equal(width,section)
          assert.equal(radius,outerRadius)
          const shoulder=tyre.geometry.parameters.points.filter(point=>Math.abs(point.x-radius+0.001)<1e-6)
          assert.equal(shoulder.length,2)
          assert.ok(Math.abs(shoulder[1].y-shoulder[0].y-tread)<1e-6)
        }
        if(paired){
          assert.equal(tyre.geometry,paired.geometry)
          assert.equal(casing.map,paired.material.map)
          stats.shared++
        }
        paired=tyre
        const {position,normal,uv}=tyre.geometry.attributes
        const {segments,points}=tyre.geometry.parameters
        assert.ok(normal.normalized&&normal.array instanceof Int16Array)
        assert.ok(uv.normalized&&uv.array instanceof Uint16Array)
        assert.ok(position.array instanceof Float32Array)
        if(!geometry.has(tyre.geometry)){
          geometry.add(tyre.geometry)
          stats.bytes+=tyre.geometry.index.array.byteLength+position.array.byteLength+normal.array.byteLength+uv.array.byteLength
          stats.saved+=position.count*10
          for(let vertex=0;vertex<position.count;vertex++){
            const length=Math.hypot(normal.getX(vertex),normal.getY(vertex),normal.getZ(vertex))
            stats.maxNormalError=Math.max(stats.maxNormalError,Math.abs(length-1))
            const around=1-Math.atan2(position.getX(vertex),position.getZ(vertex))/(2*Math.PI)
            const delta=around-uv.getX(vertex)
            stats.maxTexelError=Math.max(stats.maxTexelError,Math.abs(delta-Math.round(delta))*2048)
          }
        }
        const edges=[]
        for(let point=0;point<points.length;point++){
          if(Math.abs(position.getZ(point)-radius+depth)<1e-6)edges.push(point)
          if(point)assert.ok(uv.getY(point)<=uv.getY(point-1),car.name+' inverted tread UV')
        }
        assert.equal(edges.length,centers.length*2,car.name+' incorrect channel count')
        const {stamps}=casing.map.image
        assert.equal(stamps.length,centers.length*8)
        for(const [slot,center] of centers.entries()){
          const inner=edges[2*slot],outer=edges[2*slot+1]
          assert.equal(inner+1,outer)
          assert.ok(Math.abs(position.getY(inner)-(center-spans[slot])*width/2)<1e-6,car.name+' inner edge mismatch')
          assert.ok(Math.abs(position.getY(outer)-(center+spans[slot])*width/2)<1e-6,car.name+' outer edge mismatch')
          let bars=0,high=false
          for(let ring=0;ring<segments;ring++){
            const first=ring*points.length+inner
            const radial=index=>Math.hypot(position.getX(index),position.getZ(index))
            const level=radial(first)-radius+depth
            if(level>0.001&&!high){
              const last=first+2*points.length
              const stamp=stamps[(7-bars)*centers.length+slot]
              assert.ok(Math.abs(uv.getX(first)*2048-stamp.left-stamp.length)<0.016)
              assert.ok(Math.abs(uv.getX(last)*2048-stamp.left)<0.016)
              assert.ok(Math.abs((1-uv.getY(first))*512-stamp.top)<0.004)
              assert.ok(Math.abs((1-uv.getY(first+1))*512-stamp.top-stamp.width)<0.004)
            }
            assert.ok(Math.abs(level)<1e-6||Math.abs(level-0.0016)<1e-6)
            assert.ok(Math.abs(radial(first)-radial(first+1))<1e-6)
            for(let index=first-1;index<=first+2;index++){
              const normalOut=(position.getX(index)*normal.getX(index)+position.getZ(index)*normal.getZ(index))/radial(index)
              const rise=radial(index-1)-radial(index+1),run=position.getY(index+1)-position.getY(index-1)
              const deviation=Math.abs(normal.getY(index)*run-normalOut*rise)/Math.hypot(run,rise)
              stats.maxWallError=Math.max(stats.maxWallError,deviation)
            }
            if(level>0.001&&!high)bars++
            high=level>0.001
          }
          assert.equal(bars,8,car.name+' incorrect wear bar count')
          stats.wearBars+=bars
          stats.grooves++
        }
        stats.wheels++
      }
    }
    for(const resource of [...geometry,...materials,rubber])resource.dispose()
  }
  delete globalThis.document
  stats.patterns=patterns.size
  assert.equal(stats.patterns,roadPatterns.length)
  assert.ok(stats.maxNormalError<0.000027)
  assert.ok(stats.maxWallError<0.00005)
  assert.ok(stats.maxTexelError<0.016)
  assert.ok(race.maxNormalError<0.000016)
  assert.equal(race.changes,120)
  console.log('Road tyre geometry',stats)
  console.log('Competition tyre geometry',race)
}

function measureLugs(axle,id,side,face,name){
  const mounting={
    27:[5,130,14],34:[5,114.3,14],36:[5,114.3,12],37:[5,112,14],38:[5,114.3,12],39:[4,100,12],
    44:[5,112,14],45:[5,112,14],46:[5,120,14],47:[5,114.3,14],48:[5,130,14],49:[5,120,14],
    51:[5,114.3,12],52:[5,130,14],53:[5,130,14],54:[5,120,14],55:[5,120,14],56:[5,112,14],
    57:[5,112,14],58:[4,100,12],59:[5,100,12]
  }[id]
  if(!mounting)return 0
  const [count,diameter,thread]=mounting,vertices=[],seats=[],heads=[]
  const closed=[27,34,37,44,45,48,52,53,54,55,56,57].includes(id)
  const cornerRadius=id===49?0.021/Math.sqrt(3):id===55?0.022/Math.sqrt(3):thread===14?0.011:0.0101
  const layout=axle.children.find(mesh=>mesh.material?.name==='wheel-alloy').material.userData.lugLayout.value
  if(layout.x!==count||layout.y!==diameter/2000||Math.abs(layout.z-cornerRadius-0.002)>1e-6||Math.abs(layout.w-face)>1e-6)throw Error(name+' incorrect lug shading layout')
  for(const mesh of axle.children){
    if(!mesh.isMesh)continue
    const {position,normal}=mesh.geometry.attributes
    for(let index=0;index<position.count;index++){
      const inset=face-position.getX(index)*side
      if(inset<0.0097||inset>0.0133)continue
      const up=position.getY(index),south=position.getZ(index)
      if(Math.abs(inset-0.0132)<0.00001)seats.push([up,south])
      if(Math.abs(inset-(closed?0.0098:0.01035))<0.00001)heads.push([up,south])
      if(Math.abs(inset-0.011)<0.00001&&Math.hypot(up,south)<0.08){
        vertices.push([up,south,normal.getX(index),normal.getY(index),normal.getZ(index)])
      }
    }
  }
  for(let index=0;index<count;index++){
    const angle=(index+0.5)*Math.PI*2/count,center=diameter/2000
    const centerUp=Math.cos(angle)*center,centerSouth=Math.sin(angle)*center
    const corners=new Set(),flats=new Set()
    for(const [up,south,axial,normalUp,normalSouth] of vertices){
      const deltaUp=up-centerUp,deltaSouth=south-centerSouth
      const radius=Math.hypot(deltaUp,deltaSouth)
      if(Math.abs(radius-cornerRadius)>0.00001)continue
      corners.add(Math.round(deltaUp*1e5)+','+Math.round(deltaSouth*1e5))
      if(Math.abs(axial)>0.0001)continue
      if(Math.abs((normalUp*deltaUp+normalSouth*deltaSouth)/radius-Math.cos(Math.PI/6))>0.00001)throw Error(name+' unexpected fastener normal')
      flats.add(Math.round(normalUp*1e5)+','+Math.round(normalSouth*1e5))
    }
    if(corners.size!==6||flats.size!==6)throw Error(name+' incorrect hex nut or bolt circle')
    const tip=heads.some(([up,south])=>Math.hypot(up-centerUp,south-centerSouth)<0.00001)
    if(!tip)throw Error(name+' incorrect recessed bolt or stud tip')
    const recess=seats.filter(([up,south])=>Math.abs(Math.hypot(up-centerUp,south-centerSouth)-(cornerRadius+0.0034))<0.00001)
    if(recess.length!==25)throw Error(name+' incorrect lug recess')
  }
  return count
}

async function checkHeat(){
  const assert=require('node:assert/strict')
  const {brakeSystem}=await import('./brakes.js')
  const {Group,MeshStandardMaterial}=await import('three')
  const {forgedWheel,lowWheel,mergeWheel}=await import('./rims.js')
  const {cars}=await import('./catalog.js')
  const {slick}=await import('./slick.js')
  const noop=()=>{}
  const context=new Proxy({createImageData:(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)})},{get:(target,key)=>target[key]??noop})
  const stats={near:0,distant:0,covered:0,drum:0,exposed:0,lugs:0}
  for(const car of cars)for(const low of [false,true]){
    const formula=[1,2,4].includes(car.id),root=new Group(),emissions=new Set(),sources=[]
    if(formula)delete globalThis.document
    else globalThis.document={createElement:()=>({getContext:()=>context})}
    const finishes={rubber:new MeshStandardMaterial(),black:new MeshStandardMaterial(),silver:new MeshStandardMaterial()}
    for(const side of [-1,1])for(const front of [true,false]){
      const pivot=new Group(),axle=new Group(),[track,width,radius]=car.wheels[front?0:1]
      root.add(pivot);pivot.add(axle);pivot.position.set(side*track/2,radius,(front?-1:1)*car.base/2)
      if(low)lowWheel(pivot,axle,side,width,radius,front,car.id,finishes)
      else{
        if(formula)slick(pivot,axle,side,width,radius,front,car)
        else forgedWheel(pivot,axle,side,width,radius,front,car.id,finishes)
        mergeWheel(axle)
      }
      const fit=pivot.userData.brakeFit,discs=[]
      const physics=brakeSystem(car),end=front?0:1
      assert.equal(fit.rotor,physics.discs[end]/2000+(fit.drum?0.012:0),car.name+' brake radius')
      assert.equal(fit.thickness,physics.thickness[end]/1000,car.name+' brake depth')
      if(!low&&!formula){
        const alloy=axle.children.find(mesh=>mesh.material?.name==='wheel-alloy')
        const {position,fitting,normal}=alloy.geometry.attributes
        const lip=fit.weightBack+0.042
        stats.lugs+=measureLugs(axle,car.id,side,lip,car.name)
        const cap=[]
        for(let index=0;index<position.count;index++){
          if(fitting.getX(index)!==2)continue
          const inset=lip-position.getX(index)*side
          if(Math.abs(inset-0.0015)<0.00001)cap.push(index)
        }
        assert.equal(cap.length,35,car.name+' valve cap ring')
        const hub=cap[17],level=position.getY(hub),south=position.getZ(hub)
        for(const vertex of cap.slice(17))assert.ok(side*normal.getX(vertex)>0.999,car.name+' tilted valve cap')
        const peaks=new Set()
        for(let index=0;index<position.count;index++){
          if(fitting.getX(index)!==2)continue
          const radial=position.getY(index)-level,lateral=position.getZ(index)-south
          if(Math.abs(Math.hypot(radial,lateral)-0.0044)>1e-6)continue
          const dot=radial*normal.getY(index)+lateral*normal.getZ(index)
          assert.ok(dot>0.002,car.name+' reversed grip facet')
          const phase=Math.round(Math.atan2(radial,lateral)*16/Math.PI)
          const row=Math.round(1e6*(lip-position.getX(index)*side))
          peaks.add(row+':'+(phase+32)%32)
        }
        assert.equal(peaks.size,80,car.name+' valve grip diamond count')
      }
      pivot.traverse(mesh=>{if(mesh.material?.name==='wheel-brake')discs.push(mesh.material)})
      assert.equal(discs.length,1,car.name+' wheel-brake count')
      const emission=discs[0].emissive
      emissions.add(emission)
      const corner=(pivot.position.z<0?0:2)+(pivot.position.x<0?0:1)
      const update=pivot.userData.updateWheel
      update({brakeTemp:510,brakeHeat:95000})
      assert.equal(emission.r,0)
      sources[corner]={update,emission,fit}
      stats[low?'distant':'near']++
      stats[fit.drum?'drum':fit.spokes?'exposed':'covered']++
    }
    assert.equal(emissions.size,4)
    for(const target of sources){
      target.update({brakeTemp:950,brakeEfficiency:0.95})
      for(const source of sources)assert.equal(source.emission.r>0,source===target&&!target.fit.drum,car.name+' brake heating '+low)
      target.update()
      assert.equal(target.emission.r,0)
    }
    root.traverse(mesh=>{if(mesh.material){mesh.geometry.dispose();mesh.material.dispose()}})
  }
  delete globalThis.document
  console.log('Independent wheel heat sources',stats)
}

async function checkDistant(){
  const assert=require('node:assert/strict')
  const {roadRimInches}=await import('./wheelFitment.js')
  assert.equal(roadRimInches(-1,true),null)
  assert.equal(roadRimInches(999,false),null)
  const roadDiameters=[
    [[20,21],[0,23,26,27,29,30,33,35,60,61]],[[19,20],[24,28,44]],
    [[16,16],[58]],[[17,17],[31,38,39]],[[18,18],[57,59]],[[19,19],[37,46,55,56]],
    [[20,20],[25,32,34,36]],[[21,21],[47,48,49,51,52]],[[22,22],[45,53]],[[23,23],[54]]
  ]
  const {Group,MeshStandardMaterial,Raycaster,Vector3,ShaderLib}=await import('three')
  const {lowWheel}=await import('./rims.js')
  const {cars}=await import('./catalog.js')
  const {brakeSystem}=await import('./brakes.js')
  const stats={wheels:0,heated:0,wetTyres:0,roadTyres:0,bands:0,bellRays:0,meshes:0,bytes:0,largest:0}
  const normal=new Vector3()
  const caster=new Raycaster()
  for(const car of cars){
    const rubber=new MeshStandardMaterial(),shapes=new Set(),discs=new Set(),materials=new Set(),tyres=new Set()
    const dryBand={1:2,2:1,4:3}[car.id]??0
    const swaps=dryBand>0||car.id>=6&&car.id<=11||car.id>=15&&car.id<=22||car.id===50
    let weight=0
    for(const front of [true,false])for(const side of [-1,1]){
      const pivot=new Group(),axle=new Group()
      pivot.add(axle)
      const [,width,radius]=car.wheels[front?0:1]
      lowWheel(pivot,axle,side,width,radius,front,car.id,{rubber})
      const fit=pivot.userData.brakeFit
      const diameter=roadDiameters.find(([,ids])=>ids.includes(car.id))?.[0][front?0:1]??null
      assert.equal(roadRimInches(car.id,front),diameter,car.name+' shared rim diameter')
      if(diameter)assert.equal(fit.rim,diameter*0.0127,car.name+' distant rim radius')
      const brake=axle.children.find(mesh=>mesh.material.name==='wheel-brake')
      const center=axle.children.find(mesh=>mesh.material.name==='wheel-alloy')
      const casing=axle.children[0].material
      if(!fit.drum)assert.equal(brake.material.userData.discFinish,brakeSystem(car).material)
      assert.ok(center.material.vertexColors&&center.geometry.attributes.color.normalized)
      assert.equal(center.geometry.attributes.color.count,center.geometry.attributes.position.count)
      axle.updateMatrixWorld(true)
      caster.ray.direction.set(-side,0,0)
      if(car.id===34){
        assert.equal(fit.rotor,front?0.199:0.18)
        assert.equal(fit.thickness,front?0.036:0.032)
      }
      if(car.id===38){
        assert.equal(fit.rotor,front?0.149:0.1515)
        assert.equal(fit.thickness,front?0.028:0.023)
      }
      if(car.id===39){
        assert.equal(fit.rotor,0.14)
        assert.equal(fit.thickness,front?0.022:0.0095)
        assert.equal(fit.drum,false)
      }
      if(car.id===39||car.id===56){
        const mazda=car.id===39
        const marks=mazda?[[69,0,true],[98,0,false],[146,0,false],[146,0.131,true],[146,-0.131,true],[193,0.131,true],[193,-0.131,true]]:
          [[135,-0.175,true],[135,-0.28,false],[135,-0.385,true],[206,-0.257,true],[206,-0.35,false],[206,-0.448,true],[206,0,true]]
        for(let group=0;group<fit.spokes;group++)for(const [radius,shift,occupied] of marks){
          const angle=(group+(mazda?0.5:0))*2*Math.PI/fit.spokes+side*shift
          caster.ray.origin.set(side*0.5,radius*Math.cos(angle)/1000,radius*Math.sin(angle)/1000)
          assert.equal(caster.intersectObject(center).length>0,occupied,car.name+' distant branch '+[side,group,radius,shift])
        }
        for(const [radius,bright] of mazda?[[-3,true],[6,false],[11.7,true]]:[[3,true],[-3,true],[13,false],[27,true]]){
          caster.ray.origin.set(side*0.5,radius/1000,0)
          const vertex=caster.intersectObject(center)[0].face.a
          assert.equal(center.geometry.attributes.color.getX(vertex)>0.9,bright,car.name+' distant cap mark '+radius)
        }
      }
      if(car.id===58){
        for(let arm=0;arm<10;arm++){
          const angle=side*(arm*Math.PI/5+(arm%2?1:-1)*(0.047-Math.atan2(8,154)))
          caster.ray.origin.set(side*0.5,0.154*Math.cos(angle),0.154*Math.sin(angle))
          const vertex=caster.intersectObject(center)[0].face.a,color=center.geometry.attributes.color
          assert.equal(color.getX(vertex)>color.getY(vertex)*2,arm===4||arm===5,car.name+' distant stripe '+arm)
        }
      }
      if(car.id===59){
        assert.equal(fit.rotor,front?0.1375:0.1295)
        assert.equal(fit.thickness,front?0.022:0.009)
        assert.equal(fit.drum,false)
      }
      if(car.id===55||car.id===57){
        assert.equal(fit.rotor,car.id===55?(front?0.175:0.1525):(front?0.1675:0.14))
        assert.equal(fit.thickness,car.id===55?(front?0.032:0.011):(front?0.03:0.01))
        assert.equal(fit.drum,false)
        if(car.id===57)for(const radius of [25,27.4,29]){
          caster.ray.origin.set(side*0.5,radius/1000,0)
          const vertex=caster.intersectObject(center)[0].face.a,color=center.geometry.attributes.color
          assert.equal(color.getX(vertex)>0.8&&color.getY(vertex)<0.1,radius===27.4,car.name+' distant cap ring')
        }
      }
      if(car.id>=6&&car.id<=9){
        const samples=car.id===6?[[154,-9,true],[154,9,true],[154,14,false],[154,-14,false]]:
          car.id===9?[[154,0,false],[154,26,true],[154,-26,true],[154,36,false],[195,-49,true],[195,49,true]]:
          car.id===7?[[94,0,true],[138,0,false],[138,18,true],[138,-18,true],[178,29,true],[178,-29,true],[178,42,false]]:
          [[92,-5,true],[92,15,false],[154,8,true],[154,12,false],[198,10,true],[198,-15,false]]
        for(let arm=0;arm<fit.spokes;arm++)for(const [reach,offset,expected] of samples){
          const angle=arm*2*Math.PI/fit.spokes+side*Math.atan2(offset,reach),distance=Math.hypot(reach,offset)/1000
          caster.ray.origin.set(side*0.5,distance*Math.cos(angle),distance*Math.sin(angle))
          assert.equal(caster.intersectObject(center).length>0,expected,car.name+' distant prototype spoke '+[side,arm,reach,offset])
        }
      }
      if(car.id===3||car.id===5||car.id>=12&&car.id<=14){
        const expected={3:15,5:23,12:21,13:12,14:19}[car.id]
        for(let arm=0;arm<fit.spokes;arm++)for(const offset of [0,expected-2,expected+3]){
          const angle=arm*2*Math.PI/fit.spokes+Math.atan2(offset,126),distance=Math.hypot(126,offset)/1000
          caster.ray.origin.set(side*0.5,distance*Math.cos(angle),distance*Math.sin(angle))
          assert.equal(caster.intersectObject(center).length>0,offset<expected,car.name+' distant classic spoke '+[arm,offset])
        }
        const position=center.geometry.attributes.position,face=fit.plane+0.068
        const junction=new Vector3(),rimPoint=new Vector3()
        let joined=false
        for(let index=0;index<position.count;index++){
          junction.fromBufferAttribute(position,index)
          const reach=Math.hypot(junction.y,junction.z)
          if(Math.abs(reach-fit.rim+0.022)<0.00004&&Math.abs(junction.x-face+0.006)<0.00004)joined=true
          if(junction.x>rimPoint.x)rimPoint.copy(junction)
        }
        assert.ok(joined&&Math.abs(face/rimPoint.x-(front?0.74:0.51))<0.001,car.name+' distant classic rim depth')
      }
      if([15,17,20,21,22].includes(car.id)){
        const samples=car.id===21?[[0,false],[25,true],[-25,true],[34,false]]:car.id===22?[[1,true],[7,true],[-5,true],[12,false]]:
          car.id===17?[[3,true],[22,false],[42,true],[-42,false]]:car.id===15?[[8,true],[-8,true],[11,false]]:[[14,true],[-14,true],[19,false]]
        for(let arm=0;arm<fit.spokes;arm++)for(const [offset,expected] of samples){
          const angle=arm*2*Math.PI/fit.spokes+side*Math.atan2(offset,154),distance=Math.hypot(154,offset)/1000
          caster.ray.origin.set(side*0.5,distance*Math.cos(angle),distance*Math.sin(angle))
          assert.equal(caster.intersectObject(center).length>0,expected,car.name+' distant GT3 spoke '+[side,arm,offset])
        }
      }
      if(car.id===24||car.id===26){
        const amg=car.id===24
        for(let arm=0;arm<fit.spokes;arm++){
          const angle=arm*2*Math.PI/fit.spokes
          const tests=amg?[[0.178,0.36,true],[0.178,0.54,false],[fit.rim-0.026,Math.PI/10,false]]:
            [[0.119,Math.PI/5,false],[0.14,Math.PI/5,!front],[0.212,Math.PI/5+0.38,!front]]
          if(!amg&&!front)tests.push([0.24,Math.PI/5,arm!==0])
          for(const [radius,offset,expected] of tests){
            const phase=angle+(amg?1:side)*offset
            caster.ray.origin.set(side*0.5,radius*Math.cos(phase),radius*Math.sin(phase))
            assert.equal(caster.intersectObject(center).length>0,expected,car.name+' distant panel '+[side,front,arm,radius,offset])
          }
        }
      }
      if(car.id===44){
        assert.equal(fit.rotor,front?0.2:0.19)
        assert.equal(fit.thickness,front?0.038:0.028)
      }
      if([25,29,31,33,35,44].includes(car.id)){
        const tip=fit.rim*1000-28,offset=Math.atan2(81,tip)
        const tests=car.id===29?[[152,0.105,true],[206,0,false],[Math.hypot(tip+2,39),Math.atan2(39,tip+2),true]]:
          car.id===44?[[94,0,false],[115,0,true],[142,0,false],[125,Math.PI/10,true],[196,Math.PI/10,true]]:
          car.id===33?[[68,0,false],[68,0.19,true],[103,0,true],[145,0,false],[154,0.136,true],[201,0.185,true]]:
          car.id===35?[[135,0,true],[156,0,false],[tip+6,offset,true],[tip+6,offset*0.6,false]]:
          car.id===25?[[64,0,false],[64,0.21,true],[64,0.345,false],[94,0,true],[165,0.038,true],[165,0.06,false]]:
          [[122,0,true],[155,0,true],[163,0,false],[174,0,false],[174,0.1,true],[174,0.22,false],[186,0,false],[195,0,true]]
        for(let arm=0;arm<fit.spokes;arm++)for(const [radius,offset,expected] of tests)for(const flank of offset?[-1,1]:[0]){
          const angle=arm*2*Math.PI/fit.spokes+flank*offset
          caster.ray.origin.set(side*0.5,radius/1000*Math.cos(angle),radius/1000*Math.sin(angle))
          const visible=caster.intersectObject(center).some(hit=>side*hit.point.x>fit.hub.plane)
          assert.equal(visible,expected,car.name+' distant opening '+[side,arm,radius,flank])
        }
      }
      if([23,27,28,30,32,34,36,37,38,55,57,59].includes(car.id)){
        const marks={23:[[133,10,true],[133,15,false]],27:[[97,-25,true],[153,-2,true],[153,9,false],[153,22,true],[153,-22,false],[216,22,true],[216,-2,true]],
          28:[[141,14,true],[141,18,false]],30:[97,142,211].flatMap(reach=>[-24,-12,0,12,24].map(offset=>[reach,offset,Math.abs(offset)===12])),
          32:[[120,0,false],[207,0,false],[207,-79,true],[207,-46,true],[207,-23,true],[207,33,true]],34:[[153,15,true],[153,19,false]],
          36:[[165,0,true],[165,14,false]],37:[[182,-12,true],[182,23,false],[182,66,true]],38:[[154,12,true],[154,21,false]],
          55:[[90,10,true],[160,8,true],[160,12,false],[160,-12,false]],
          57:[[91,0,false],[91,-32,true],[91,32,true],[155,0,false],[155,-38,true],[155,38,true],[155,52,false]],
          59:[[83,24,true],[83,-24,true],[119,0,false],[119,49,true],[119,-49,true],[178,90,true],[178,-90,true],[178,0,false]]}[car.id]
        if(car.id===37||car.id===59)for(const [along,rise,bright] of [[0,13,true],[19,0,true],[5.3,0,true],[0,1.7,true],[0,-5.5,false]]){
          caster.ray.origin.set(side*0.5,rise/1000,-side*along/1000)
          const vertex=caster.intersectObject(center)[0].face.a
          assert.equal(center.geometry.attributes.color.getX(vertex)>0.9,bright,car.name+' distant ovals '+[along,rise])
        }
        if(car.id<36){
          caster.ray.origin.set(side*0.5,0.019,0.003)
          const cap=caster.intersectObject(center)[0].face.a,color=center.geometry.attributes.color
          const red=color.getX(cap),blue=color.getZ(cap)
          assert(car.id===23?blue>red*5:car.id===34?red>blue*5:red<0.2&&blue<0.2,car.name+' distant hub color')
        }
        if(car.id===38||car.id===55)for(const [along,rise,letter] of [[1,2,true],[0,9,false],[10,8,true],[-10,8,true],[0,-7,false],[0,20,false]]){
          caster.ray.origin.set(side*0.5,rise/1000,-side*along/1000)
          const color=center.geometry.attributes.color,vertex=caster.intersectObject(center)[0].face.a
          const red=color.getX(vertex),green=color.getY(vertex),blue=color.getZ(vertex)
          const background=car.id===55?Math.max(red,green,blue)<0.1:Math.min(red,green,blue)>0.9
          assert(letter?red>green*2&&red>blue*2:background,car.name+' distant H mark '+[side,along,rise])
        }
        for(let group=0;group<fit.spokes;group++)for(const [reach,offset,occupied] of marks){
          const angle=group*2*Math.PI/fit.spokes+side*Math.atan2(offset,reach),distance=Math.hypot(reach,offset)/1000
          caster.ray.origin.set(side*0.5,distance*Math.cos(angle),distance*Math.sin(angle))
          assert.equal(caster.intersectObject(center).length>0,occupied,car.name+' distant forging '+[side,reach,offset])
        }
      }
      if(car.id>=40&&car.id<=43){
        caster.ray.origin.set(side*0.5,0.01,0.003)
        const cap=caster.intersectObject(center)[0].face.a
        assert(center.geometry.attributes.color.getX(cap)<0.17,car.name+' distant cap')
        if(car.id===40||car.id===43){
          const colors=center.geometry.attributes.color
          function redAt(vertical,lateral){
            caster.ray.origin.set(side*0.5,vertical,side*lateral)
            const vertex=caster.intersectObject(center)[0].face.a
            return colors.getX(vertex)>0.8&&colors.getY(vertex)<0.1
          }
          if(car.id===40)assert(redAt(0,-0.008)&&!redAt(0,0.008),car.name+' distant GR cap orientation')
          else for(const start of [0,Math.PI])for(let mark=0;mark<6;mark++){
            const angle=start+(mark-2.5)*0.084
            assert(redAt(0.101*Math.cos(angle),0.101*Math.sin(angle)),car.name+' distant disc marking '+mark)
            assert(!redAt(0.101*Math.cos(angle+0.042),0.101*Math.sin(angle+0.042)),car.name+' merged disc marking '+mark)
          }
        }
        for(let arm=0;arm<fit.spokes;arm++){
          const reach=car.id===42?100:154,shift=car.id===42?(arm%2?-2:2):0
          const half=[6,11,8,9][car.id-40]
          for(const flank of [-1,1])for(const offset of [half-2,half+3]){
            const tangent=shift+flank*offset,angle=arm*2*Math.PI/fit.spokes+side*Math.atan2(tangent,reach)
            const distance=Math.hypot(tangent,reach)/1000
            caster.ray.origin.set(side*0.5,distance*Math.cos(angle),distance*Math.sin(angle))
            assert.equal(caster.intersectObject(center).length>0,offset<half,car.name+' distant rally spoke '+[side,arm,tangent])
          }
        }
      }
      if([0,10,16,18,19,60,61].includes(car.id)){
        const touring=car.id===60||car.id===61
        const marks=touring?[[103,0,true],[153,0,false],[153,14,true],[153,-14,true],[209,23,true],[209,-23,true]]:
          car.id===0?[[202,0,false],[202,21,true],[202,-19,true]]:
          car.id===16?[[155,0,false],[155,26,true],[155,-26,true]]:
          car.id===19?[[154,4,true],[154,23,false],[154,41,true],[154,-41,false]]:
          [[154,0,true],[154,17,false],[154,-17,false]]
        if(touring){
          assert.equal(center.material.color.getHex(),car.id===60?0xbac0c4:0x444649)
          caster.ray.origin.set(side*0.5,0.019,0)
          const lock=caster.intersectObject(center)[0].face.a
          assert(center.geometry.attributes.color.getX(lock)<0.1,car.name+' distant centre lock')
        }
        for(let group=0;group<fit.spokes;group++)for(const [reach,sweep,occupied] of marks){
          const angle=group*2*Math.PI/fit.spokes+Math.atan2(sweep,reach),radius=Math.hypot(reach,sweep)/1000
          caster.ray.origin.set(side*0.5,radius*Math.cos(angle),radius*Math.sin(angle))
          assert.equal(caster.intersectObject(center).length>0,occupied,car.name+' distant wheel branch '+[group,reach,sweep])
        }
      }
      if(car.id>=52&&car.id<=54){
        const milled=car.id===53
        const marks=car.id===52?[[183,0,true],[183,16,true],[183,21,false],[235,22,true]]:
          milled?[[117,44,true],[167,52,true],[217,59,true],[251,50,true],[167,0,false],[260,0,false]]:
          [[85,0,true],[130,0,false],[132,34,true],[173,50,true],[257,75,true]]
        for(let arm=0;arm<5;arm++){
          const axis=(arm+(milled?0.5:0))*2*Math.PI/5
          for(const [reach,sweep,occupied] of marks)for(const flank of [-1,1]){
            const angle=axis+flank*Math.atan2(sweep,reach),radius=Math.hypot(reach,sweep)/1000
            caster.ray.origin.set(side*0.5,radius*Math.cos(angle),radius*Math.sin(angle))
            assert.equal(caster.intersectObject(center).length>0,occupied,car.name+' distant SUV spoke '+[side,arm,reach,sweep])
          }
          if(milled){
            const angle=axis+Math.PI/5+0.13
            caster.ray.origin.set(side*0.5,0.26*Math.cos(angle),0.26*Math.sin(angle))
            assert(caster.intersectObject(center).length,car.name+' distant rim pocket '+[side,arm])
          }
        }
      }
      if(car.id===49||car.id===50){
        const tesla=car.id===49,colors=center.geometry.attributes.color
        const marks=tesla?[[85,0,true],[99,0,false],[212,0,false],[222,0,true],[104,34,true],[160,63,true],[191,80,true]]:
          [[140,0,true],[177,0,false],[112,21,true],[172,41,true],[198,54,true]]
        for(let arm=0;arm<5;arm++)for(const [reach,sweep,occupied] of marks)for(const flank of [-1,1]){
          const angle=arm*2*Math.PI/5+flank*Math.atan2(sweep,reach),radius=Math.hypot(reach,sweep)/1000
          caster.ray.origin.set(side*0.5,radius*Math.cos(angle),radius*Math.sin(angle))
          const hit=caster.intersectObject(center)[0]
          assert.equal(Boolean(hit),occupied,car.name+' distant spoke window '+[side,arm,reach,sweep])
          if(hit&&!tesla)assert.equal(colors.getX(hit.face.a)<0.3,sweep===0,car.name+' distant carbon insert')
        }
        if(tesla)for(const [height,bright] of [[-9,true],[9,false],[13,true]]){
          caster.ray.origin.set(side*0.5,height/1000,0)
          const vertex=caster.intersectObject(center)[0].face.a
          assert.equal(colors.getX(vertex)>0.9,bright,car.name+' distant T mark')
        }
      }
      if([47,48,51].includes(car.id)){
        const marks=car.id===47?[[78,0,true],[150,0,false],[150,53,true],[206,71,true]]:
          car.id===48?[[76,0,true],[129,0,false],[129,44,true],[174,69,true],[207,87,true]]:
          [[103,22,true],[156,26,true],[228,32,true],[214,80,true],[220,59,false]]
        for(let group=0;group<5;group++)for(const [reach,sweep,occupied] of marks)for(const flank of [-1,1]){
          const angle=group*2*Math.PI/5+flank*Math.atan2(sweep,reach),radius=Math.hypot(reach,sweep)/1000
          caster.ray.origin.set(side*0.5,radius*Math.cos(angle),radius*Math.sin(angle))
          assert.equal(caster.intersectObject(center).length>0,occupied,car.name+' distant spoke '+[side,group,reach,sweep])
        }
        const colors=center.geometry.attributes.color
        if(car.id===47){
          caster.ray.origin.set(side*0.5,fit.rim-0.0075,0)
          const vertex=caster.intersectObject(center)[0].face.a
          assert(colors.getX(vertex)>0.9&&colors.getY(vertex)>0.7&&colors.getZ(vertex)<0.04,car.name+' distant yellow lip')
        }
        if(car.id===51)for(const [along,rise,red] of [[0,1,false],[5,5,true]]){
          caster.ray.origin.set(side*0.5,rise/1000,-side*along/1000)
          const vertex=caster.intersectObject(center)[0].face.a
          assert(colors.getX(vertex)>0.9&&(red?colors.getY(vertex)<0.1:colors.getY(vertex)>0.9),car.name+' distant N mark')
        }
      }
      if(car.id===45||car.id===46){
        if(car.id===46)assert.equal(fit.rotor,front?0.2:0.185)
        const avant=car.id===45
        for(let group=0;group<5;group++){
          const base=(group+(avant?0:0.5))*2*Math.PI/5
          for(const flank of [-1,1])for(const [reach,offset,occupied] of avant?[[145,0,true],[190,0,false],[222,56,true],[222,28,false]]:[[158,0,false],[158,24,true],[158,45,false],[175,73,true]]){
            const angle=base+flank*Math.atan2(offset,reach),distance=Math.hypot(reach,offset)/1000
            caster.ray.origin.set(side*0.5,distance*Math.cos(angle),distance*Math.sin(angle))
            assert.equal(caster.intersectObject(center).length>0,occupied,car.name+' distant fork '+[side,reach,offset])
          }
        }
      }
      for(let index=0;index<24;index++){
        const angle=(index+0.31)*Math.PI/12,band=fit.rotor*0.417
        caster.ray.origin.set(side*0.5,band*Math.cos(angle),band*Math.sin(angle))
        assert.ok(caster.intersectObject(center).length,car.name+' open brake bell')
        stats.bellRays++
      }
      const tyre=axle.children[0].geometry
      tyre.computeBoundingBox()
      const points=tyre.attributes.position
      let shoulder=0
      for(let index=0;index<points.count;index++){
        if(Math.hypot(points.getY(index),points.getZ(index))>radius-0.03)shoulder=Math.max(shoulder,points.getX(index))
      }
      assert.ok(Math.abs(shoulder-width/2)<0.000016,car.name+' compressed shoulder width')
      assert.ok(Math.abs(tyre.boundingBox.max.z-radius)<0.000016)
      if(car.id===33)assert.ok(Math.abs(tyre.boundingBox.max.z-(front?0.35025:0.3672))<0.000016)
      const {condition,drainage,dirt,footprint,compound,deformation,shoulders,spokeSweep}=casing.userData
      assert.equal(spokeSweep.value,0)
      pivot.userData.updateWheel({rimSpeed:-radius*180})
      assert.ok(Math.abs(spokeSweep.value-0.5)<1e-7)
      pivot.userData.updateWheel({rimSpeed:(radius-0.02)*25,rollingRadius:radius-0.02})
      assert.ok(Math.abs(spokeSweep.value-25/720)<1e-7)
      pivot.userData.updateWheel({rimSpeed:0,rollingRadius:radius-0.02})
      assert.equal(spokeSweep.value,0)
      tyres.add(condition.value)
      const surface={...ShaderLib.standard,uniforms:{}},depth={...ShaderLib.depth,uniforms:{}}
      casing.onBeforeCompile(surface)
      casing.userData.wheelDepth().onBeforeCompile(depth)
      assert.equal(surface.uniforms.patchShape.value,depth.uniforms.patchShape.value)
      assert.equal(surface.uniforms.tyreCondition,condition)
      assert.equal(surface.uniforms.tyreShoulders,shoulders)
      assert.equal(surface.uniforms.tyreRain,drainage)
      assert.equal(surface.uniforms.tyreDirt,dirt)
      assert.equal(surface.uniforms.tyreBand.value>0,dryBand!==0)
      assert.equal(compound.value,dryBand)
      const dryInk=surface.uniforms.tyreInk.value.getHex()
      assert.ok(surface.vertexShader.includes('min(floorGap,blend*patchShape.x)'))
      assert.ok(depth.vertexShader.includes('min(floorGap,blend*patchShape.x)'))
      const loaded={rollingRadius:radius-0.02,pressureLoss:0.95,load:2400,staticLoad:2200,contactLength:0.13}
      pivot.userData.updateWheel({...loaded,water:0.9,wear:0.4,dirt:0.6,wetTyre:true,innerWear:0.7,outerWear:0.1,innerTemp:139,outerTemp:85})
      assert.deepEqual(shoulders.value.toArray(),[0.7,0.1,1,0])
      const patch=surface.uniforms.patchShape.value
      assert.ok(patch.x>0&&patch.z>0&&Math.abs(patch.y-0.02)<1e-6)
      assert.ok(Math.abs(Math.hypot(radius-patch.x,0.065)-radius)<1e-7)
      assert.equal(footprint.value.x,patch.x)
      assert.equal(footprint.value.z,1)
      assert.equal(footprint.value.w,patch.y)
      assert.equal(deformation.value,2400/2200)
      assert.equal(condition.value.x,1)
      assert.equal(condition.value.y,0.4)
      assert.equal(dirt.value,0.6)
      assert.equal(drainage.value.x>0,swaps)
      assert.equal(drainage.value.z,dryBand?(front?0.1525:0.2025):swaps?width/2:0)
      const offsets=surface.uniforms.tyreGrooves.value.toArray().filter(value=>value!==2)
      const layout=surface.uniforms.tyreLayout.value
      const spans=surface.uniforms.tyreSpans.value.toArray()
      if(layout.w){offsets.push(layout.z);spans.push(layout.w)}
      if(swaps){
        assert.equal(offsets.length,dryBand?front?2:3:width>=0.32?3:2)
        assert.equal(layout.x,dryBand?0.0065:0.006)
        assert.equal(layout.y,1)
      }else if([3,5,12,13,14].includes(car.id))assert.equal(offsets.length,0)
      else{
        assert.ok(car.id===31?offsets.length===5:car.id===40||car.id===41?offsets.length===2:offsets.length===3||offsets.length===4)
        assert.ok(offsets[0]<0&&offsets.at(-1)>0)
        assert.ok(layout.x>=0.0045)
        const widths=spans.slice(0,offsets.length).map(value=>Math.round(value*width*1e6))
        if([23,26,27,29,60,61].includes(car.id))assert.deepEqual(widths,[5500,6000,5000])
        else if([24,33].includes(car.id))assert.deepEqual(widths,[7000,7000,2500])
        else if(car.id===31)assert.deepEqual(widths,[7000,6000,6000,5500,4500])
        else if([32,44,46,49,55].includes(car.id))assert.deepEqual(widths,[7500,8000,5500,2500])
        else if(car.id===35)assert.deepEqual(widths,[8000,9000,9000,7500])
        else if(car.id===37)assert.deepEqual(widths,[9000,10000,8000,2500])
        else if(car.id===39)assert.deepEqual(widths,[3000,8000,8000,7000])
        else if(car.id===40||car.id===41)assert.deepEqual(widths,[5500,5500])
        else if(car.id===42||car.id===43)assert.deepEqual(widths,[8500,4500,3500])
        else if(car.id===51)assert.deepEqual(widths,[9600,10000,9000,4000])
        else if(car.id===54)assert.deepEqual(widths,[10000,9500,8500,7500])
        else if(car.id===56)assert.deepEqual(widths,[9000,9000,8000,9000])
        else if(car.id===57)assert.deepEqual(widths,[5000,8000,9000,4000])
        else if(car.id===58)assert.deepEqual(widths,[5500,4500,4500,5500])
        else if(car.id===59)assert.deepEqual(widths,[5000,5500,5500,5000])
        else assert.deepEqual(widths,offsets.map(()=>[34,38,52].includes(car.id)?9000:6000))
        assert.equal(layout.y,0)
        stats.roadTyres++
      }
      assert.equal(compound.value,dryBand?4:0)
      if(dryBand){
        assert.equal(surface.uniforms.tyreInk.value.getHex(),0x258cf5)
        stats.bands++
      }
      if(swaps)stats.wetTyres++
      pivot.userData.updateWheel({...loaded,contactLength:0,temperature:112,wear:0.4})
      assert.deepEqual(shoulders.value.toArray(),[0.4,0.4,0.5,0.5])
      assert.equal(patch.x,0)
      assert.equal(patch.z,0)
      assert.equal(deformation.value,0)
      assert.equal(axle.children.length,3)
      assert.equal(pivot.children.length,fit.spokes&&!fit.drum?2:1)
      assert.ok(fit.rotor<fit.rim&&fit.rim<radius)
      discs.add(brake.material)
      pivot.traverse(mesh=>{
        if(!mesh.isMesh)return
        stats.meshes++
        materials.add(mesh.material)
        const geometry=mesh.geometry
        if(side===1)assert.ok(shapes.has(geometry),car.name+' unshared geometry')
        if(shapes.has(geometry))return
        shapes.add(geometry)
        assert.ok(geometry.index)
        assert.ok(geometry.attributes.position.normalized&&geometry.attributes.position.array instanceof Int16Array)
        weight+=geometry.index.array.byteLength
        for(const attribute of Object.values(geometry.attributes)){
          assert.ok(attribute.array.every(Number.isFinite))
          weight+=attribute.array.byteLength
        }
        const normals=geometry.attributes.normal
        assert.ok(normals.normalized)
        for(let index=0;index<normals.count;index++){
          normal.fromBufferAttribute(normals,index)
          assert.ok(Math.abs(normal.length()-1)<0.01,car.name+' invalid distant normal')
        }
      })
      pivot.userData.updateWheel({brakeTemp:950,camber:0.05})
      assert.equal(brake.material.emissive.r>0,!fit.drum)
      assert.equal(pivot.rotation.z,-side*0.05)
      if(!fit.drum)stats.heated++
      pivot.userData.updateWheel()
      assert.equal(brake.material.emissive.r,0)
      assert.equal(patch.length(),0)
      assert.equal(drainage.value.lengthSq(),0)
      assert.equal(condition.value.lengthSq(),0)
      assert.equal(shoulders.value.lengthSq(),0)
      assert.equal(dirt.value,0)
      assert.equal(compound.value,dryBand)
      assert.equal(surface.uniforms.tyreInk.value.getHex(),dryInk)
      stats.wheels++
    }
    assert.equal(discs.size,4)
    assert.equal(tyres.size,4)
    assert.ok(weight<=49152,car.name+' distant wheel geometry exceeds 48 KiB')
    for(const resource of [...shapes,...materials])resource.dispose()
    stats.bytes+=weight
    stats.largest=Math.max(stats.largest,weight)
  }
  console.log('Distant wheels',stats)
}

function rimMeasurements({Vector3,Raycaster}){
  const spokes={3:6,5:4,6:10,7:16,8:10,9:10,12:5,13:8,14:5,15:10,17:10,20:6,21:10,22:12,23:7,24:10,25:9,26:5,27:10,28:5,29:20,30:14,31:5,32:10,33:14,34:5,35:10,36:9,37:10,38:7,39:16,40:15,41:10,42:12,43:16,44:10,45:10,46:20,47:10,48:10,49:10,50:10,51:10,52:5,53:10,54:10,55:10,56:10,57:10,58:10,59:10,60:20,61:20}
  function measureSpokes(axle,id,side,name){
    const arms=spokes[id]
    if(!arms)return
    const wheel=axle.children.find(mesh=>mesh.material?.name==='wheel-alloy')
    if((id===60||id===61)&&wheel.material.color.getHex()!==(id===60?0xbac0c4:0x444649))throw Error(name+' incorrect GT3 wheel color')
    const ray=new Raycaster(),toward=new Vector3(-side,0,0).transformDirection(axle.matrixWorld)
    const start=new Vector3(),hits=[]
    function sample(angle,radius){
      start.set(side*0.3,Math.cos(angle)*radius,Math.sin(angle)*radius).applyMatrix4(axle.matrixWorld)
      ray.set(start,toward);hits.length=0
      ray.intersectObject(wheel,false,hits)
      return hits.length>0
    }
    const arc=Math.PI/180
    const probe=id===50?0.2:id===45?0.22:id===3||id===5||id===24||id===26||id===32?0.115:0.154
    let prior=sample(-arc,probe),count=0
    for(let index=0;index<360;index++){
      const occupied=sample(index*arc,probe)
      if(occupied&&!prior)count++
      prior=occupied
      if(id===43&&index%5===0&&!sample(index*arc,0.102))throw Error(name+' missing central rally disc')
    }
    if(count!==arms)throw Error(name+' expected '+arms+' distinct spokes but measured '+count)
    if(id===60||id===61)for(let group=0;group<10;group++){
      const angle=group*Math.PI/5
      if(!sample(angle,0.103)||sample(angle,0.153))throw Error(name+' incorrect touring fork opening')
      for(const flank of [-1,1])for(const [reach,sweep] of [[153,14],[209,23]]){
        if(!sample(angle+flank*Math.atan2(sweep,reach),Math.hypot(reach,sweep)/1000))throw Error(name+' missing touring spoke tip')
      }
    }
    if(id>=6&&id<=9){
      const scale=new Vector3().setFromMatrixScale(axle.matrixWorld).x
      const groups=id===7?8:id===9?5:10
      for(let arm=0;arm<groups;arm++){
        const angle=arm*2*Math.PI/groups
        if(id===9){
          if(sample(angle,0.154))throw Error(name+' blocked spoke pair '+arm)
          for(const offset of [-0.026,0.026])if(!sample(angle+Math.atan2(offset,0.154),Math.hypot(0.154,offset)))throw Error(name+' missing spoke pair '+arm)
        }else if(id===7){
          if(!sample(angle,0.094)||sample(angle,0.138))throw Error(name+' incorrect spoke fork '+arm)
          for(const offset of [-0.029,0.029])if(!sample(angle+Math.atan2(offset,0.178),Math.hypot(0.178,offset)))throw Error(name+' missing fork tip '+arm)
        }else{
          if(!sample(angle,0.154))throw Error(name+' missing spoke face '+arm)
          const basin=hits[0].distance
          for(const edge of [-0.008,0.008]){
            if(!sample(angle+Math.atan2(edge,0.154),Math.hypot(0.154,edge)))throw Error(name+' missing spoke edge '+arm)
            const relief=(basin-hits[0].distance)/scale
            if(id===8?relief<0.0014:relief>-0.001)throw Error(name+' incorrect spoke relief '+arm)
          }
        }
      }
    }
    if(id===3||id===5||id>=12&&id<=14){
      const half={3:14,5:22,12:21,13:12,14:19}[id]
      for(let arm=0;arm<arms;arm++)for(const flank of [-1,1])for(const offset of [half-2,half+3]){
        const angle=arm*2*Math.PI/arms+flank*Math.atan2(offset,126)
        if(sample(angle,Math.hypot(126,offset)/1000)!==(offset<half))throw Error(name+' incorrect classic spoke width '+[arm,offset])
      }
    }
    if([15,17,20,21,22].includes(id)){
      const groups=id===17||id===21?5:arms
      const marks=id===21?[[154,0,false],[154,25,true],[154,-25,true],[191,46,true],[191,-46,true]]:
        id===22?[[92,-14,true],[92,10,false],[154,7,true],[154,-5,true],[154,12,false]]:
        id===17?[[154,3,true],[154,22,false],[154,42,true],[154,-42,false],[195,-9,true],[195,50,true]]:
        id===15?[[154,8,true],[154,11,false],[81,12,true],[81,16,false]]:[[154,14,true],[154,19,false],[104,17,true],[104,22,false]]
      for(let arm=0;arm<groups;arm++)for(const [reach,offset,expected] of marks){
        const angle=arm*2*Math.PI/groups+side*Math.atan2(offset,reach)
        if(sample(angle,Math.hypot(reach,offset)/1000)!==expected)throw Error(name+' GT3 spoke '+[side,arm,reach,offset])
      }
    }
    if(id>=40&&id<=43){
      const marks={40:[[-11,2,12],[2,2,10],[12,13,8],[0,27,14]],41:[[0,10,14],[0,18,1],[0,24,14]],
        42:[[0,10,2],[0,16,14],[0,19,1]],43:[[-9.5,8,12],[11,8,12],[0,18,1],[0,25,10]]}[id]
      for(const [along,rise,kind] of marks){
        if(!sample(Math.atan2(-side*along,rise),Math.hypot(along,rise)/1000)||wheel.geometry.attributes.fitting.getX(hits[0].face.a)!==kind)throw Error(name+' rally cap '+[side,along,rise,kind])
      }
      for(let arm=0;arm<arms;arm++){
        const angle=arm*2*Math.PI/arms,reach=id===42?100:154,shift=id===42?(arm%2?-4:4):0
        const half=[6,11,9,9][id-40]
        for(const flank of [-1,1])for(const offset of [half-2,half+3]){
          const tangent=shift+flank*offset
          if(sample(angle+side*Math.atan2(tangent,reach),Math.hypot(tangent,reach)/1000)!==(offset<half))throw Error(name+' rally spoke '+[side,arm,tangent])
        }
      }
      if(id===43)for(const start of [0,Math.PI])for(let mark=0;mark<6;mark++){
        if(!sample(start+(mark-2.5)*0.084,0.101)||wheel.geometry.attributes.fitting.getX(hits[0].face.a)!==10)throw Error(name+' disc marking '+mark)
      }
      if(id===42){
        const rim=axle.parent.userData.brakeFit.rim,seat=rim-0.021
        for(let bolt=0;bolt<arms;bolt++)for(const [offset,kind] of [[0,1],[0.0026,2],[0.0048,14]]){
          const angle=(bolt+0.5)*2*Math.PI/arms+Math.atan2(offset,seat)
          if(!sample(angle,Math.hypot(seat,offset))||wheel.geometry.attributes.fitting.getX(hits[0].face.a)!==kind)throw Error(name+' rim fastener '+[side,bolt,kind])
        }
      }
    }
    if([23,28,34].includes(id)){
      const marks=id===23?[[0,29,11],[0,15,1],[11,2,14],[1,1,1]]:id===28?[[0,15,1],[1,-2,14]]:[[0,27,1],[0,20,7],[1,-2,1]]
      for(const [along,rise,finish] of marks){
        if(!sample(Math.atan2(-side*along,rise),Math.hypot(along,rise)/1000)||wheel.geometry.attributes.fitting.getX(hits[0].face.a)!==finish)throw Error(name+' center cap '+[along,rise,finish])
      }
      const scale=new Vector3().setFromMatrixScale(axle.matrixWorld).x
      function distance(angle,radius){
        if(!sample(angle,radius))throw Error(name+' missing wheel face '+[angle,radius])
        return hits[0].distance/scale
      }
      for(let group=0;group<arms;group++){
        const angle=group*2*Math.PI/arms,offset=id===23?0.0085:id===28?0.012:0.013
        const crest=distance(angle,0.154)
        for(const flank of [-1,1]){
          const flankDistance=distance(angle+flank*Math.atan2(offset,0.154),Math.hypot(offset,0.154))
          if((flankDistance-crest)*(id===23?-1:1)<0.00085)throw Error(name+' spoke relief '+[angle,flank])
        }
      }
      const rim=axle.parent.userData.brakeFit.rim,groove=distance(0,rim-0.0045),lip=distance(0,rim-0.003)
      if(groove-lip<0.0012||groove-lip>0.0016)throw Error(name+' wheel lip recess')
    }
    if([36,37,38].includes(id)){
      const badge=id===36?[[0,16.3,2],[0,10,1],[-8.55,0,1],[0,3.7,2]]:id===37?[[0,14,2],[20,0,2],[5.3,0,2],[0,-5.5,1]]:[[0,0,10],[0,7,0],[0,15,10]]
      const finish=()=>wheel.geometry.attributes.fitting.getX(hits[0].face.a)
      for(const [along,rise,kind] of badge){
        if(!sample(Math.atan2(-side*along,rise),Math.hypot(along,rise)/1000)||finish()!==kind)throw Error(name+' incorrect center cap '+[along,rise,kind])
      }
      if(id===36)for(const [offset,kind] of [[-24,12],[-14,12],[0,12],[14,10],[18,0]]){
        if(!sample(Math.PI/3-side*offset/244,0.244)||finish()!==kind)throw Error(name+' incorrect wheel lip script '+[offset,kind])
      }
      const marks=id===37?[[142,-7,2],[182,-12,2],[182,23,-1],[182,66,0]]:id===36?[[165,8,0],[165,12,-1]]:[[154,12,0],[154,16,-1]]
      const groups=id===37?5:arms
      for(let index=0;index<groups;index++)for(const [reach,offset,kind] of marks){
        const angle=index*2*Math.PI/groups+side*Math.atan2(offset,reach)
        const surface=sample(angle,Math.hypot(reach,offset)/1000)?finish():-1
        if(surface!==kind)throw Error(name+' incorrect forged face '+[side,reach,offset,surface])
      }
    }
    if(id===45){
      for(const ring of [-1.5,-0.5,0.5,1.5])for(const rise of [-0.0064,0,0.0064]){
        const lateral=-side*ring*0.0101
        if(!sample(Math.atan2(lateral,rise),Math.hypot(lateral,rise))||wheel.geometry.attributes.fitting.getX(hits[0].face.a)!==(rise?14:1))throw Error(name+' missing Audi hub rings')
        if(rise){
          const crown=hits[0].distance,edge=Math.sign(rise)*0.00719
          if(!sample(Math.atan2(lateral,edge),Math.hypot(lateral,edge))||hits[0].distance-crown<0.00012||hits[0].distance-crown>0.0003)throw Error(name+' missing Audi ring bevel')
        }
      }
      for(let group=0;group<5;group++){
        const angle=group*2*Math.PI/5
        if(!sample(angle,0.159)||sample(angle,0.192))throw Error(name+' misplaced Y junction')
        for(const arm of [-1,1])for(const [radius,offset] of [[0.187,0.021],[0.222,0.056],[0.241,0.075]]){
          if(!sample(angle+arm*Math.atan2(offset,radius),Math.hypot(radius,offset)))throw Error(name+' misplaced Y branch')
        }
      }
    }
    if(id===46||id===59){
      const checks=id===46?[[-10,2.7,7],[10,2.7,10],[0,-3,14],[10,-1.6,11]]:[[0,14,2],[20,0,2],[5.3,0,2],[0,1.7,2],[0,-5.5,1]]
      for(const [horizontal,vertical,kind] of checks){
        if(!sample(Math.atan2(-side*horizontal,vertical),Math.hypot(horizontal,vertical)/1000)||wheel.geometry.attributes.fitting.getX(hits[0].face.a)!==kind)throw Error(name+' wrong emblem finish '+[horizontal,vertical])
      }
      for(let group=0;group<5;group++){
        const angle=(group+(id===46?0.5:0))*2*Math.PI/5
        if(sample(angle,0.121)||sample(angle,0.18))throw Error(name+' blocked twin-spoke opening')
        const markers=id===46?[[0.158,0.024],[0.175,0.073],[0.197,0.088],[0.199,0.024]]:[[0.083,0.024],[0.119,0.049],[0.178,0.09]]
        for(const flank of [-1,1])for(const [radius,offset] of markers){
          if(!sample(angle+flank*Math.atan2(offset,radius),Math.hypot(radius,offset)))throw Error(name+' misplaced spoke '+[group,radius,offset])
        }
      }
    }
    if(id===50){
      const finish=()=>wheel.geometry.attributes.fitting.getX(hits[0].face.a)
      for(let arm=0;arm<5;arm++){
        const angle=arm*2*Math.PI/5
        if(!sample(angle,0.14)||finish()!==6||sample(angle,0.177))throw Error(name+' EP9 carbon insert misplaced')
        for(const flank of [-1,1])for(const [radius,offset] of [[0.112,0.021],[0.172,0.041],[0.198,0.054]]){
          if(!sample(angle+flank*Math.atan2(offset,radius),Math.hypot(radius,offset))||finish()!==2)throw Error(name+' missing EP9 milled edge')
        }
        if(!sample(angle,0.019)||finish()!==2||Math.abs(0.3-hits[0].distance-axle.parent.userData.brakeFit.weightBack-0.052)>0.0001)throw Error(name+' EP9 sleeve height')
        if(!sample(angle,0.237)||finish()!==2)throw Error(name+' missing EP9 silver lip')
      }
    }
    if(id===47){
      for(const [level,offset] of [[0,-0.0207],[0,0.0074],[-0.0005,0.024]]){
        const angle=Math.atan2(-side*offset,level)
        if(!sample(angle,Math.hypot(level,offset))||wheel.geometry.attributes.fitting.getX(hits[0].face.a)!==14)throw Error(name+' incomplete Xiaomi centre badge')
      }
    }
    if(id===49){
      for(let arm=0;arm<5;arm++){
        const angle=arm*2*Math.PI/5
        if(!sample(angle,0.085)||sample(angle,0.099)||sample(angle,0.212)||!sample(angle,0.222))throw Error(name+' incorrect Arachnid window')
        if(sample(angle+Math.PI/5,0.19)||!sample(angle+Math.PI/5,0.067))throw Error(name+' incorrect Arachnid cap')
        for(const flank of [-1,1])for(const [radial,offset] of [[0.104,0.034],[0.16,0.063],[0.191,0.08]]){
          if(!sample(angle+flank*Math.atan2(offset,radial),Math.hypot(radial,offset)))throw Error(name+' incomplete Arachnid spoke')
        }
      }
      if(!sample(Math.PI,0.009)||wheel.geometry.attributes.fitting.getX(hits[0].face.a)!==14)throw Error(name+' missing T emblem')
    }
    if(id===24){
      const kind=()=>wheel.geometry.attributes.fitting.getX(hits[0].face.a)
      for(const radius of [0.021,0.025,0.029,0.034]){
        for(let tooth=0;tooth<12;tooth++)if(!sample((tooth+0.5)*Math.PI/6,radius)||kind()!==14)throw Error(name+' discontinuous satin lock surface')
      }
      for(let arm=0;arm<3;arm++){
        const angle=arm*2*Math.PI/3
        if(!sample(angle,0.01)||kind()!==2)throw Error(name+' missing three-pointed star arm '+arm)
        if(sample(angle+Math.PI/3,0.01)&&kind()===2)throw Error(name+' obstructed three-pointed star recess '+arm)
      }
      for(let arm=0;arm<10;arm++){
        const angle=arm*Math.PI/5
        if(!sample(angle+Math.atan2(0.009,0.092),Math.hypot(0.092,0.009))||kind()!==13)throw Error(name+' missing turquoise inlay')
        if(!sample(angle+0.36,0.178)||kind()!==5)throw Error(name+' missing carbon segment')
        const rim=axle.parent.userData.brakeFit.rim
        if(sample(angle+Math.PI/10,rim-0.026))throw Error(name+' obstructed vent '+[arm,kind()])
        if(!arm&&(!sample(0.65*Math.PI/5,rim-0.022)||kind()!==2))throw Error(name+' missing valve cap')
      }
    }
    if(id===39)for(let group=0;group<8;group++){
      const center=(group+0.5)*Math.PI/4
      if(!sample(center,0.069)||sample(center,0.098))throw Error(name+' obstructed MX-5 fork')
      for(const flank of [-1,1])for(const radius of [0.116,0.146,0.193,0.205]){
        if(!sample(center+flank*Math.PI/24,radius))throw Error(name+' misplaced MX-5 fork tip')
      }
    }
    if(id===33)for(let group=0;group<7;group++){
      const center=group*2*Math.PI/7
      if(!sample(center,0.103)||sample(center,0.145))throw Error(name+' incorrect GT3 RS fork junction')
      for(const [radius,offset] of [[0.064,0.014],[0.153,0.021],[0.198,0.037]]){
        for(const flank of [-1,1])if(!sample(center+Math.atan2(flank*offset,radius),Math.hypot(radius,offset)))throw Error(name+' misplaced GT3 RS fork branch')
      }
      if(sample(center,0.068))throw Error(name+' missing GT3 RS triangular relief')
    }
    if(id===44){
      for(let segment=0;segment<5;segment++){
        const angle=segment*2*Math.PI/5
        if(sample(angle,0.094)||!sample(angle,0.115)||sample(angle,0.142))throw Error(name+' misplaced G80 wheel bridge')
        for(const flank of [-1,1])for(const radius of [0.083,0.125,0.196,0.229]){
          if(!sample(angle+flank*Math.PI/10,radius))throw Error(name+' missing G80 spoke')
        }
      }
      for(let quadrant=0;quadrant<4;quadrant++){
        const angle=side*((quadrant+0.5)*Math.PI/2-Math.PI/2)
        if(!sample(angle,0.009)||wheel.geometry.attributes.fitting.getX(hits[0].face.a)!==(quadrant%2?11:12))throw Error(name+' incorrect roundel sectors')
      }
    }
    if(id===55){
      const layout=wheel.material.userData.lugLayout.value
      if(layout.x!==5||layout.y!==0.06||Math.abs((layout.z-0.002)*Math.sqrt(3)-0.022)>1e-6)throw Error(name+' incorrect FL5 bolt pattern')
      for(const radius of [0.0002,0.013]){
        if(!sample(0,radius)||wheel.geometry.attributes.fitting.getX(hits[0].face.a)!==10)throw Error(name+' missing FL5 centre emblem')
      }
      for(let arm=0;arm<arms;arm++){
        const angle=arm*2*Math.PI/arms
        for(const radius of [0.095,0.154,0.217]){
          if(!sample(angle,radius)||sample(angle+0.18,radius)||sample(angle-0.18,radius))throw Error(name+' incorrect FL5 spoke taper')
        }
      }
    }
    if(id===35||id===52)for(const height of [0.001,0.0085,0.01325]){
      if(!sample(0,height)||wheel.geometry.attributes.fitting.getX(hits[0].face.a)!==7)throw Error(name+' missing Revuelto centre crest')
    }
    if(id===52)for(let arm=0;arm<5;arm++){
      const angle=arm*2*Math.PI/5
      if(!sample(angle,0.183))throw Error(name+' missing Alcione center')
      const depth=hits[0].distance
      for(const flank of [-1,1]){
        if(!sample(angle+flank*Math.atan2(0.01044,0.183),Math.hypot(0.01044,0.183))||Math.abs(depth-hits[0].distance-0.0016)>0.00005)throw Error(name+' incorrect Alcione shoulder')
      }
    }
    if(id===35)for(let arm=0;arm<5;arm++){
      const angle=arm*2*Math.PI/5
      if(!sample(angle,0.135)||sample(angle,0.156))throw Error(name+' incorrect Y branch split')
      for(const flank of [-1,1]){
        const tip=axle.parent.userData.brakeFit.rim-0.028
        const offset=flank*Math.atan2(0.081,tip)
        if(!sample(angle+offset,tip+0.01)||sample(angle+offset*0.6,tip+0.01))throw Error(name+' misplaced Revuelto spoke tip')
      }
    }
    if(id===32)for(let arm=0;arm<5;arm++){
      const angle=arm*2*Math.PI/5
      for(const offset of [-0.079,-0.046,-0.023,0.033]){
        const rayAngle=angle+side*Math.atan2(offset,0.207)
        if(!sample(rayAngle,Math.hypot(0.207,offset))||hits[0].face.normal.x*side<0.91)throw Error(name+' incorrect outer wheel branch '+[arm,side,offset])
      }
      for(const offset of [-0.081,-0.046,-0.022,0.036]){
        if(!sample(angle+side*Math.asin(offset/0.236),0.236))throw Error(name+' detached Nevera spoke '+[arm,side,offset])
      }
      if(sample(angle,0.207)||sample(angle,0.12))throw Error(name+' obstructed split spoke')
    }
    if(id===26){
      const rear=axle.parent.userData.brakeFit.rim>0.26
      const kind=()=>wheel.geometry.attributes.fitting.getX(hits[0].face.a)
      if(!sample(0,0.01)||kind()!==9)throw Error(name+' missing orange centre cap')
      for(let index=0;index<5;index++){
        const angle=(index+0.5)*2*Math.PI/5
        if(sample(angle,0.119))throw Error(name+' blocked hub opening')
        for(const offset of [-0.38,0,0.38])for(const radius of [0.14,0.173,0.212]){
          const covered=sample(angle+offset,radius)
          if(covered!==rear||covered&&(kind()!==8||hits[0].face.normal.x*side<0.95))throw Error(name+' incorrect Absolut aero panel '+[side,rear,index,offset,radius,covered&&kind(),hits[0]?.face.normal.x])
        }
        if(rear){
          sample(angle,0.24)
          const panel=hits.some(hit=>wheel.geometry.attributes.fitting.getX(hit.face.a)===8)
          if(panel!==(index!==0))throw Error(name+' incorrect valve cutout')
        }
      }
    }
    if(id===27||id===32){
      const scale=new Vector3().setFromMatrixScale(axle.matrixWorld).x
      const probes=id===32?[[0.3,11.7,true],[0.2,5.6,true],[5.4,3.3,true],[13,7,true],[-13,7,true],[0.3,3,false],[0.2,-6,false],[7.2,0,false]]:
        [[-11,10,true],[0.1,6,true],[0.1,-6,true],[15,5,true],[15,-5,true],[-14,5,false],[7,5,false],[7,-5,false]]
      for(const [horizontal,vertical,letter] of probes){
        start.set(side*0.3,vertical*0.001,-side*horizontal*0.001).applyMatrix4(axle.matrixWorld)
        ray.set(start,toward)
        const hit=ray.intersectObjects(axle.children,false)[0]
        const face=id===32?axle.parent.userData.brakeFit.plane+0.085:axle.parent.userData.brakeFit.rim<0.26?0.1425:0.1775
        if(!hit||hit.face.normal.x*side<0.99||Math.abs(0.3-hit.distance/scale-face-(letter?0.00215:0.002))>1e-5)throw Error(name+' incorrect cap inscription')
      }
    }
    if(id===25)for(let arm=0;arm<9;arm++){
      const angle=arm*2*Math.PI/9
      if(sample(angle,0.064)||!sample(angle,0.094))throw Error(name+' incorrect Senna root opening')
      for(const flank of [-1,1])if(!sample(angle+flank*0.21,0.064)||sample(angle+flank*0.345,0.064))throw Error(name+' missing Senna spoke branch')
    }
    if(id===27)for(let arm=0;arm<5;arm++){
      const angle=arm*2*Math.PI/5
      for(const [radius,shift] of [[0.097,-0.024],[0.153,-0.002],[0.153,0.022],[0.216,0.022],[0.216,-0.002]]){
        if(!sample(angle+side*Math.atan2(shift,radius),Math.hypot(shift,radius)))throw Error(name+' missing Chiron Y-spoke')
        if(hits[0].face.normal.x*side<0.86||wheel.geometry.attributes.fitting.getX(hits[0].face.a)!==2)throw Error(name+' incorrect Chiron machined surface')
      }
      if(sample(angle+0.06*side,0.154))throw Error(name+' filled Chiron Y-spoke gap')
    }
    if(id===28)for(let arm=0;arm<5;arm++){
      const angle=arm*2*Math.PI/5
      for(const flank of [-1,1]){
        if(!sample(angle+flank*0.21,0.08)||sample(angle+flank*0.31,0.08))throw Error(name+' incorrect LaFerrari spoke root')
        if(!sample(angle+flank*0.057,0.196)||sample(angle+flank*0.08,0.196))throw Error(name+' incorrect LaFerrari spoke taper')
        const bolt=angle+flank*Math.PI/10
        const distances=[0.0501,0.052,0.0532].map(radius=>{
          start.set(side*0.3,Math.cos(bolt)*radius,Math.sin(bolt)*radius).applyMatrix4(axle.matrixWorld)
          ray.set(start,toward)
          return ray.intersectObjects(axle.children,false)[0]?.distance??Infinity
        })
        const scale=new Vector3().setFromMatrixScale(axle.matrixWorld).x
        if(!Number.isFinite(distances[2])||Math.abs((distances[1]-distances[0])/scale-0.00015)>1e-5||Math.abs((distances[2]-distances[1])/scale-0.0003)>1e-5)throw Error(name+' missing LaFerrari centre trim fastener')
      }
    }
    if(id===29||id===48||id===53)for(const [horizontal,vertical,finish] of [[0,9,7],[5,5.6,10],[-5,-5.6,10],[5,3.7,1],[5,-3.7,7]]){
      const angle=Math.atan2(-side*horizontal,vertical),distance=Math.hypot(horizontal,vertical)*(id===29?0.001:0.002)
      if(!sample(angle,distance)||wheel.geometry.attributes.fitting.getX(hits[0].face.a)!==finish)throw Error(name+' incorrect shield color '+[side,horizontal,vertical,finish])
    }
    if(id===51){
      const finish=(angle,radius)=>sample(angle,radius)?wheel.geometry.attributes.fitting.getX(hits[0].face.a):-1
      if(finish(0,0.001)!==12||finish(-side*Math.PI/4,0.007)!==10)throw Error(name+' incorrect N badge')
      for(let arm=0;arm<5;arm++){
        const angle=arm*2*Math.PI/5
        if(finish(angle+Math.PI/5,0.257)!==2)throw Error(name+' missing IONIQ rim arc '+arm)
        for(const flank of [-1,1]){
          if(sample(angle+flank*0.262,0.228))throw Error(name+' blocked IONIQ tip opening '+arm)
          for(const [radius,shift] of [[0.103,0.022],[0.156,0.026],[0.228,0.032],[0.214,0.08]]){
            if(finish(angle+flank*Math.atan2(shift,radius),Math.hypot(radius,shift))!==2)throw Error(name+' missing IONIQ machining '+[arm,radius,flank])
          }
        }
      }
    }
    if(id===58){
      if(!sample(0,0.001)||wheel.geometry.attributes.fitting.getX(hits[0].face.a)!==2)throw Error(name+' missing silver H insignia')
      for(let arm=0;arm<10;arm++){
        const flank=arm%2?1:-1,angle=arm*Math.PI/5+flank*0.047
        for(const [radius,shift] of [[0.11,-0.007],[0.154,-0.008],[0.181,0]]){
          if(!sample(angle+flank*Math.atan2(shift,radius),Math.hypot(radius,shift)))throw Error(name+' misplaced Fit spoke '+arm)
          const accent=wheel.geometry.attributes.fitting.getX(hits[0].face.a)===10
          if(accent!==(arm===4||arm===5))throw Error(name+' misplaced HFP stripe '+arm)
        }
      }
    }
    if(id===57){
      const finish=(angle,radius)=>sample(angle,radius)?wheel.geometry.attributes.fitting.getX(hits[0].face.a):-1
      for(let arm=0;arm<5;arm++){
        const angle=arm*2*Math.PI/5
        if(finish(angle,0.0275)!==10||finish(angle,0.063)!==1||sample(angle,0.1))throw Error(name+' incorrect Works rim centre or fork '+arm)
        for(const [radius,shift] of [[0.091,0.032],[0.155,0.038],[0.195,0.04]])for(const flank of [-1,1]){
          if(finish(angle+flank*Math.atan2(shift,radius),Math.hypot(radius,shift))!==2)throw Error(name+' missing Works spoke machining '+[arm,radius,flank])
        }
      }
    }
    if(id===56){
      const polished=(angle,radius)=>sample(angle,radius)&&wheel.geometry.attributes.fitting.getX(hits[0].face.a)===2
      if(!polished(0,0.003)||!polished(Math.PI,0.003)||!polished(Math.PI/2,0.028))throw Error(name+' missing GTI wheel badge')
      for(let arm=0;arm<5;arm++){
        const angle=arm*2*Math.PI/5
        for(const [radius,inner,outer] of [[0.135,0.175,0.385],[0.172,0.223,0.422],[0.206,0.257,0.448]]){
          if(sample(angle-side*(inner+outer)/2,radius))throw Error(name+' obstructed GTI spoke opening '+[arm,radius])
          for(const shift of [inner,outer])if(!polished(angle-side*shift,radius))throw Error(name+' missing GTI machined face '+[arm,radius,shift])
        }
        if(!polished(angle-side*0.038,0.183)||!polished(angle-side*0.7,0.234))throw Error(name+' missing GTI rim trim '+arm)
      }
    }
    if(id===54){
      const finish=(angle,radius)=>sample(angle,radius)?wheel.geometry.attributes.fitting.getX(hits[0].face.a):-1
      if(!wheel.material.userData.carbonWheel||finish(0,0.0317)!==14||finish(0,0.0102)!==14)throw Error(name+' missing carbon hub trim')
      for(let arm=0;arm<5;arm++){
        const angle=arm*2*Math.PI/5
        if(finish(angle,0.085)!==8||sample(angle,0.13))throw Error(name+' incorrect SV fork')
        for(const flank of [-1,1])for(const [radius,offset] of [[0.132,0.034],[0.173,0.05],[0.257,0.075]]){
          if(finish(angle+flank*Math.atan2(offset,radius),Math.hypot(radius,offset))!==8)throw Error(name+' missing carbon spoke')
        }
      }
    }
    if(id===53)for(let arm=0;arm<5;arm++){
      const angle=(arm+0.5)*2*Math.PI/5
      for(const [radius,offset] of [[0.117,0.044],[0.167,0.052],[0.217,0.059],[0.251,0.05]]){
        if(sample(angle,radius))throw Error(name+' covered Cayenne spoke window')
        for(const flank of [-1,1])if(!sample(angle+flank*Math.atan2(offset,radius),Math.hypot(radius,offset)))throw Error(name+' missing Cayenne twin-spoke face')
      }
      if(!sample(angle+0.13+Math.PI/5,0.26)||sample(angle,0.26))throw Error(name+' incorrect Cayenne rim pocket')
    }
    if(id===48)for(let arm=0;arm<5;arm++){
      const angle=arm*2*Math.PI/5
      for(const [radius,offset] of [[0.129,0.044],[0.174,0.069],[0.207,0.087]]){
        if(sample(angle,radius))throw Error(name+' obstructed Taycan opening '+arm)
        for(const flank of [-1,1]){
          if(!sample(angle+flank*Math.atan2(offset,radius),Math.hypot(radius,offset))||wheel.geometry.attributes.fitting.getX(hits[0].face.a)!==2)throw Error(name+' missing Taycan machined face '+[arm,radius,flank])
        }
      }
    }
    if(id===29)for(let arm=0;arm<10;arm++){
      const angle=arm*2*Math.PI/10
      const reach=axle.parent.userData.brakeFit.rim-0.026
      if(sample(angle,0.206))throw Error(name+' obstructed Spyder spoke opening')
      for(const radial of [reach+0.018,reach+0.025]){
        if(!sample(angle+0.012,radial)||hits[0].face.normal.x*side<0.96)throw Error(name+' inverted Spyder outer arc')
      }
      for(const flank of [-1,1]){
        if(!sample(angle+flank*0.105,0.152)||!sample(angle+flank*Math.atan2(0.039,reach),Math.hypot(0.039,reach)))throw Error(name+' missing Spyder spoke flare')
        const finish=wheel.geometry.attributes.fitting.getX(hits[0].face.a)
        if(finish!==2)throw Error(name+' missing Spyder machined face')
      }
    }
    if(id===30)for(let arm=0;arm<7;arm++){
      const angle=arm*2*Math.PI/7
      for(const distance of [0.081,0.142,0.211]){
        if(sample(angle,distance))throw Error(name+' blocked double spoke opening')
        for(const flank of [-1,1]){
          const offset=Math.atan2(flank*0.012,distance)
          if(!sample(angle+offset,Math.hypot(distance,0.012))||wheel.geometry.attributes.fitting.getX(hits[0].face.a)!==2)throw Error(name+' missing machined spoke')
          if(sample(angle+offset*2.1,distance))throw Error(name+' oversized paired spokes')
        }
      }
    }
    if(id===31)for(let arm=0;arm<5;arm++){
      const angle=arm*2*Math.PI/5
      if(!sample(angle,0.122)||!sample(angle,0.195)||sample(angle,0.174))throw Error(name+' incorrect F1 spoke slot')
      for(const flank of [-1,1])if(!sample(angle+flank*0.1,0.174)||sample(angle+flank*0.22,0.174))throw Error(name+' missing F1 spoke edge')
    }
  }
  function measureF1Lock(axle,front,side,name){
    const face=(front?9:11.5)*0.0127+0.01,flats=new Set()
    let letters=0
    for(const mesh of axle.children){
      if(!mesh.isMesh)continue
      const {position,normal}=mesh.geometry.attributes
      for(let index=0;index<position.count;index++){
        const axial=position.getX(index)*side-face,radial=Math.hypot(position.getY(index),position.getZ(index))
        if(Math.abs(axial-0.00415)<0.00001&&radial<0.017){
          if(normal.getX(index)*side<0.99)throw Error(name+' reversed centre inscription')
          letters++
        }
        if(Math.abs(axial-0.001)<0.00001&&Math.abs(radial-0.039)<0.00001&&Math.abs(normal.getX(index))<0.01){
          flats.add(Math.round(100*Math.atan2(normal.getZ(index),normal.getY(index))))
        }
      }
    }
    if(letters!==68||flats.size!==6)throw Error(name+' incorrect centre nut')
  }
  function measureClearance(pivot,axle,fixed,side){
    const {drum}=pivot.userData.brakeFit
    const axleInverse=axle.matrixWorld.clone().invert(),pivotInverse=pivot.matrixWorld.clone().invert()
    const local=new Vector3(),start=new Vector3(),end=new Vector3()
    let caliperInner=Infinity,caliperFace=-Infinity,caliperRadius=0,spokeBack=Infinity
    for(const mesh of fixed){
      const position=mesh.geometry.getAttribute('position')
      const intoPivot=pivotInverse.clone().multiply(mesh.matrixWorld)
      for(let point=0;point<position.count;point++){
        local.fromBufferAttribute(position,point).applyMatrix4(intoPivot)
        const distance=Math.hypot(local.y,local.z)
        caliperRadius=Math.max(caliperRadius,distance)
        caliperInner=Math.min(caliperInner,distance)
        caliperFace=Math.max(caliperFace,local.x*side)
      }
    }
    if(!drum)axle.traverse(mesh=>{
      if(mesh.material?.name!=='wheel-alloy'&&mesh.material?.name!=='wheel-cover')return
      const position=mesh.geometry.getAttribute('position')
      const transform=axleInverse.clone().multiply(mesh.matrixWorld)
      const indices=mesh.geometry.index
      for(let point=0;point<(indices?.count??position.count);point++){
        const next=point%3===2?point-2:point+1
        start.fromBufferAttribute(position,indices?indices.getX(point):point).applyMatrix4(transform)
        end.fromBufferAttribute(position,indices?indices.getX(next):next).applyMatrix4(transform)
        const samples=Math.max(1,Math.ceil(start.distanceTo(end)/0.004))
        for(let sample=0;sample<samples;sample++){
          const ratio=sample/samples
          const distance=Math.hypot(start.y+(end.y-start.y)*ratio,start.z+(end.z-start.z)*ratio)
          if(distance>=caliperInner&&distance<=caliperRadius)spokeBack=Math.min(spokeBack,(start.x+(end.x-start.x)*ratio)*side)
        }
      }
    })
    return {caliperRadius,caliperFace,clearance:spokeBack-caliperFace}
  }
  return {spokes,measureSpokes,measureF1Lock,measureClearance}
}

async function checkSpokes(){
  const assert=require('node:assert/strict')
  const three=await import('three')
  const {cars}=await import('./catalog.js')
  const {forgedWheel,mergeWheel}=await import('./rims.js')
  const {spokes,measureSpokes,measureF1Lock,measureClearance}=rimMeasurements(three)
  const noop=()=>{},results=[]
  const context=new Proxy({createImageData:(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)})},{get:(target,key)=>target[key]??noop})
  globalThis.document={createElement:()=>({getContext:()=>context})}
  const ids=process.argv.slice(3).map(Number)
  for(const id of ids.length?ids:Object.keys(spokes).map(Number)){
    assert(spokes[id],'missing spoke count for '+id)
    const car=cars[id]
    for(const front of [true,false])for(const side of [-1,1]){
      const pivot=new three.Group(),axle=new three.Group(),metal=()=>new three.MeshStandardMaterial({side:three.DoubleSide})
      const [,width,radius]=car.wheels[front?0:1]
      pivot.add(axle)
      forgedWheel(pivot,axle,side,width,radius,front,id,{rubber:metal(),silver:metal(),black:metal()})
      mergeWheel(axle)
      pivot.updateMatrixWorld(true)
      measureSpokes(axle,id,side,car.name)
      if(id===31)measureF1Lock(axle,front,side,car.name)
      const fixed=pivot.children.filter(mesh=>mesh.material?.name==='wheel-caliper')
      const {clearance,caliperRadius,caliperFace}=measureClearance(pivot,axle,fixed,side)
      const fit=pivot.userData.brakeFit,barrel=fit.barrel-caliperRadius,weight=fit.weightBack-caliperFace
      if(fit.drum)assert(id===58&&!front&&fixed.length===0,'unexpected rear drum assembly')
      else assert(Number.isFinite(clearance)&&clearance>=0.002&&barrel>=0.0029&&weight>=0.002,car.name+' inadequate wheel clearance')
      const gap=value=>fit.drum?'N/A':+(value*1000).toFixed(2)
      results.push({car:car.name,front,side,spokes:spokes[id],gapMM:gap(clearance),barrelMM:gap(barrel),weightMM:gap(weight)})
      pivot.traverse(mesh=>{
        if(!mesh.isMesh)return
        mesh.geometry.dispose()
        mesh.material.map?.dispose()
        mesh.material.dispose()
      })
    }
  }
  delete globalThis.document
  console.table(results)
}

async function check(){
 const bundle=esbuild.buildSync({stdin:{resolveDir:__dirname,contents:`
 import {cars} from './catalog.js'
 import {brakeSystem} from './brakes.js'
 import {chassis} from './tyres.js'
 import {forgedWheel,lowWheel,mergeWheel} from './rims.js'
 import {slick,formulaChannels} from './slick.js'
 import {vehicle,dispose,metal} from './models.js'
 import {Box3,Vector3,Raycaster,Group,MeshStandardMaterial,WebGLRenderer,Scene,OrthographicCamera,AmbientLight,DirectionalLight,HemisphereLight,PMREMGenerator,DataUtils} from 'three'
 import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
 window.validate=async preview=>{
   const renderer=new WebGLRenderer({alpha:true})
   renderer.setSize(96,96)
   renderer.debug.onShaderError=(gl,program,vertex,fragment)=>{throw Error(gl.getShaderInfoLog(vertex)+' '+gl.getShaderInfoLog(fragment)+' '+gl.getProgramInfoLog(program))}
   const camera=new OrthographicCamera(-0.5,0.5,0.5,-0.5,0.05,4),scene=new Scene()
   scene.add(new AmbientLight(0xffffff,4))
   const gl=renderer.getContext(),pixels=new Uint8Array(96*96*4)
   if(preview==='alloy-gl'){
     const results=[]
     const {measureSpokes}=(${rimMeasurements.toString()})({Vector3,Raycaster})
     const environment=new RoomEnvironment(),pmrem=new PMREMGenerator(renderer),map=pmrem.fromScene(environment)
     scene.environment=map.texture
     const paint=()=>new MeshStandardMaterial()
     for(const id of [6,7,8,9,15,17,20,21,22,23,24,26,27,28,29,30,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59])for(const front of [true,false]){
       const car=cars[id],pivot=new Group(),axle=new Group(),side=front?-1:1
       const [,width,radius]=car.wheels[front?0:1]
       pivot.add(axle);scene.add(pivot)
       forgedWheel(pivot,axle,side,width,radius,front,id,{rubber:paint(),silver:paint(),black:paint()})
       mergeWheel(axle);scene.updateMatrixWorld(true)
       measureSpokes(axle,id,side,car.name)
       const fit=pivot.userData.brakeFit,face=fit.weightBack+0.042
       const alloy=axle.children.find(mesh=>mesh.material?.name==='wheel-alloy')
       alloy.customDepthMaterial=alloy.material.userData.wheelDepth()
       measureLugs(axle,id,side,face,car.name)
       measureFittings(alloy,front,fit.rim,side,face,car.name,id)
       pivot.traverse(mesh=>{if(mesh.isMesh)mesh.visible=mesh===alloy})
       camera.position.set(side*1.5,0,0);camera.lookAt(0,0,0);camera.zoom=1.7;camera.updateProjectionMatrix()
       function sample(){
         renderer.render(scene,camera)
         gl.readPixels(0,0,96,96,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
         return pixels.slice()
       }
       const dry=sample()
       let area=0,orange=0
       for(let offset=0;offset<dry.length;offset+=4){
         if(!dry[offset+3])continue
         area++
         if(dry[offset]>dry[offset+1]*1.25&&dry[offset+1]>dry[offset+2]*1.4)orange++
       }
       if(!area||id===26&&orange<6)throw Error(car.name+' missing wheel finish '+[area,orange])
       pivot.userData.updateWheel({wetTyre:true,water:0.85,rimDamage:0.8,dirt:0.42})
       const damaged=sample()
       const changes=damaged.filter((value,index)=>Math.abs(value-dry[index])>6).length
       if(changes<area/4)throw Error(car.name+' insufficient wheel finish response')
       if(id===26&&!front&&area<results.at(-1).area*1.35)throw Error(car.name+' missing rear panel coverage')
       let badge=0,bell=0
       if(id===29||id===35||id===44||id===48||id===52||id===53||id===55||id===57){
         pivot.userData.updateWheel({water:0,rimDamage:0,dirt:0})
         camera.zoom=22;camera.updateProjectionMatrix()
         const badgePixels=sample()
         for(let offset=0;offset<badgePixels.length;offset+=4){
           if(!badgePixels[offset+3])continue
           const red=badgePixels[offset],green=badgePixels[offset+1],blue=badgePixels[offset+2]
           if(id===44?blue>red*1.25&&blue>green*1.1:id===29||id===35||id===48||id===52||id===53?red>blue*1.4&&green>blue*1.25:red>green*1.5&&red>blue*1.5)badge++
         }
         if(badge<180)throw Error(car.name+' missing centre cap color '+badge)
         pivot.traverse(mesh=>{if(mesh.isMesh)mesh.visible=mesh.material.name==='wheel-bell'})
         camera.zoom=4;camera.updateProjectionMatrix()
         const bellPixels=sample()
         for(let offset=3;offset<bellPixels.length;offset+=4)if(bellPixels[offset])bell++
         if(bell<300)throw Error(car.name+' missing bell '+bell)
       }
       results.push({car:car.name,front,area,orange,changes,badge,bell})
       scene.remove(pivot);dispose(pivot)
     }
     map.dispose();pmrem.dispose();environment.dispose();renderer.dispose()
     return {results}
   }
   if(preview==='disc-gl'){
     const results=[]
     for(const id of [15,28,38,60]){
       const car=cars[id],vehicleRoot=new Group(),front=true
       const [,width,radius]=car.wheels[0]
       for(const side of [-1,1]){
         const pivot=new Group(),axle=new Group()
         vehicleRoot.add(pivot);pivot.add(axle)
         const material=()=>new MeshStandardMaterial()
         forgedWheel(pivot,axle,side,width,radius,front,id,{rubber:material(),silver:material(),black:material()})
         mergeWheel(axle);vehicleRoot.updateMatrixWorld(true)
         const fit=pivot.userData.brakeFit
         measureDisc(axle,fit,side,car.name)
         results.push({car:car.name,side,diameter:fit.rotor*2000,thickness:fit.thickness*1000,finish:fit.machining.slotted?'slotted':fit.machining.dimpled?'dimpled':'through'})
       }
       dispose(vehicleRoot)
     }
     renderer.dispose()
     return {results}
   }
   if(preview==='groove-gl'){
     const results=[]
     for(const id of [1,4,15,50,24,36,37,60]){
       const car=cars[id],mount=new Group(),axle=new Group(),stage=new Scene()
       const front=id!==4&&id!==37,side=front?1:-1,end=front?0:1
       const [,width,radius]=car.wheels[end],formula=id===1||id===4
       const rubber=new MeshStandardMaterial()
       mount.add(axle);scene.add(mount)
       let tread,channels
       if(formula){
         slick(mount,axle,side,width,radius,front,car)
         axle.traverse(mesh=>{if(mesh.material?.name==='wheel-slick')tread=mesh})
         channels=formulaChannels(front)
       }else{
         forgedWheel(mount,axle,side,width,radius,front,id,{rubber,silver:new MeshStandardMaterial(),black:new MeshStandardMaterial()})
         axle.traverse(mesh=>{if(mesh.material?.userData.channels)tread=mesh})
         channels=tread.material.userData.channels
       }
       const wetTyre=!!channels.crown
       mount.userData.updateWheel({wetTyre,load:0})
       const probe=tread.clone(),surface=probe.material,compile=surface.onBeforeCompile
       const key=surface.customProgramCacheKey()
       surface.customProgramCacheKey=()=>key+'-groove-slope'
       surface.onBeforeCompile=shader=>{
         compile(shader)
         shader.fragmentShader=shader.fragmentShader.replace('#include <dithering_fragment>','gl_FragColor=vec4(abs(mouldNormal.x),treadProfile.z,0.,1.);')
       }
       stage.add(probe)
       const center=channels.centers[0]*width*side/2
       const lens=new OrthographicCamera(-0.012,0.012,0.009,-0.009,0.05,3)
       lens.position.set(center,0,1);lens.lookAt(center,0,0)
       function sample(wear){
         mount.userData.updateWheel({wetTyre,wear,load:0})
         renderer.render(stage,lens)
         gl.readPixels(0,0,96,96,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
         let slope=0,cut=0
         for(let offset=0;offset<pixels.length;offset+=4){
           slope+=pixels[offset];cut+=pixels[offset+1]
         }
         if(cut<50000)throw Error(car.name+' missing groove '+cut)
         return slope
       }
       const fresh=sample(0),half=sample(0.5),worn=sample(1),reset=sample(0)
       if(!(fresh>half&&half>worn&&worn<fresh*0.7&&reset===fresh))throw Error(car.name+' worn groove slope '+[fresh,half,worn,reset])
       results.push({car:car.name,wetTyre,fresh,half,worn,reset})
       dispose(mount);rubber.dispose()
     }
     renderer.dispose()
     return {results}
   }
   if(preview==='distant-gl'){
     const results=[]
     for(const id of [24,26])for(const front of [true,false])for(const side of [-1,1]){
       const car=cars[id],mount=new Group(),axle=new Group(),stage=new Scene()
       const [,width,radius]=car.wheels[front?0:1],rubber=new MeshStandardMaterial()
       mount.add(axle)
       lowWheel(mount,axle,side,width,radius,front,id,{rubber})
       for(const piece of axle.children)piece.visible=piece.material.name==='wheel-alloy'
       for(const piece of mount.children)piece.visible=piece===axle
       stage.add(mount,new AmbientLight(0xffffff,4))
       camera.position.set(side*1.25,0,0);camera.lookAt(0,0,0)
       camera.zoom=2;camera.updateProjectionMatrix()
       renderer.render(stage,camera)
       gl.readPixels(0,0,96,96,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
       const {rim,spokes}=mount.userData.brakeFit
       for(let arm=0;arm<spokes;arm++){
         const angle=arm*2*Math.PI/spokes
         const samples=id===24?[[0.178,0.36,true],[0.178,0.536,false],[rim-0.026,Math.PI/10,false]]:
           [[0.115,Math.PI/5,false],[0.165,Math.PI/5,!front],[0.21,Math.PI/5+0.33,!front]]
         if(id===26&&!front)samples.push([0.239,Math.PI/5,arm!==0])
         for(const [reach,offset,filled] of samples){
           const phase=angle+(id===24?1:side)*offset
           const column=Math.floor(48-side*192*reach*Math.sin(phase)),row=Math.floor(48+192*reach*Math.cos(phase))
           if((pixels[(row*96+column)*4+3]>128)!==filled)throw Error(car.name+' distant panel pixel '+[front,side,arm,reach,offset])
         }
       }
       dispose(mount);rubber.dispose()
     }
     for(const id of [1,4,31,36,37,50]){
       const car=cars[id],mount=new Group(),axle=new Group(),stage=new Scene()
       const front=id!==4,side=id===4?-1:1
       const [,width,radius]=car.wheels[front?0:1]
       const rubber=new MeshStandardMaterial({color:0x171719,roughness:0.84})
       mount.add(axle)
       lowWheel(mount,axle,side,width,radius,front,id,{rubber})
       stage.add(mount,new AmbientLight(0xffffff,4))
       const tread=axle.children[0],depth=tread.material.userData.wheelDepth()
       function draw(state){
         mount.userData.updateWheel(state)
         renderer.render(stage,camera)
         gl.readPixels(0,0,96,96,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
         return pixels.slice()
       }
       function changed(first,last){
         let count=0
         for(let offset=0;offset<first.length;offset+=4){
           if(Math.abs(first[offset]-last[offset])+Math.abs(first[offset+1]-last[offset+1])+Math.abs(first[offset+2]-last[offset+2])>7)count++
         }
         return count
       }
       camera.position.set(side*1.25,0,0);camera.lookAt(0,0,0)
       camera.zoom=1;camera.updateProjectionMatrix()
       const dry=draw(),wet=draw({wetTyre:true}),ink=changed(dry,wet)
       if((id===1||id===4)&&ink<32)throw Error(car.name+' invisible compound bands '+ink)
       if(changed(dry,draw()))throw Error(car.name+' nonreversible compound swap')
       for(const piece of axle.children)piece.visible=piece===tread
       for(const piece of mount.children)piece.visible=piece===axle
       camera.position.set(0,0,1.25);camera.lookAt(0,0,0)
       camera.zoom=0.9/width;camera.updateProjectionMatrix()
       const clean=draw(),grooves=changed(clean,draw(id===31||id===36||id===37?{wear:1}:{wetTyre:true}))
       if(grooves<48)throw Error(car.name+' missing tread change '+grooves)
       if(id===31){
         for(const center of [-0.39,-0.215,-0.046,0.125,0.495]){
           const column=Math.round(47.5+center*43.2)
           let dark=0
           for(let row=24;row<72;row++){
             const offset=(row*96+column)*4
             if(clean[offset]+3<Math.min(clean[offset-12],clean[offset+12]))dark++
           }
           if(dark<36)throw Error(car.name+' faint drainage channel at '+center+' '+dark)
         }
       }
       const soil=changed(clean,draw({water:0.6,dirt:0.7}))
       if(soil<128)throw Error(car.name+' missing tyre contamination '+soil)
       const inside=draw({wear:0.5,innerWear:1,outerWear:0}),outside=draw({wear:0.5,innerWear:0,outerWear:1})
       let split=0
       for(let row=24;row<72;row++)for(let column=14;column<82;column++){
         const offset=(row*96+column)*4
         const sign=column<48?side:-side
         if(sign*(inside[offset]-outside[offset])>0)split++
       }
       if(split<512)throw Error(car.name+' incorrect shoulder direction '+split)
       camera.zoom=1;camera.updateProjectionMatrix()
       stage.overrideMaterial=depth
       const free=draw({load:0}),sag=changed(free,draw({load:2500,staticLoad:2200,rollingRadius:radius-0.03,pressureLoss:0.95}))
       if(sag<10)throw Error(car.name+' missing depth deformation '+sag)
       results.push({car:car.name,ink,grooves,soil,split,sag})
       dispose(mount);rubber.dispose()
     }
     renderer.dispose()
     return {results}
   }
   const calipers=preview==='calipers',vents=preview==='vents'
   const conditions=preview==='conditions',pressureView=preview==='pressure',brakes=preview==='brakes'||vents,dust=preview==='dust'||calipers
   const shouldersView=preview==='shoulders'
   const electricTyres=preview==='electric-tyres'
   const raceTyres=preview==='race-tyres'||electricTyres
   const wheelDetails=preview==='suv-wheels'||preview==='sedan-wheels'||preview==='japan-wheels'||preview==='supercar-wheels'
   const roadWheels=preview==='road-wheels'||preview==='performance-wheels'||preview==='electric-wheels'||wheelDetails
   const views={
     'road-wheels':[39,44,55,25,27,29,31,32,35],
     'performance-wheels':[33,60,61,24,26,28,30,36,47],
     'electric-wheels':[48,47,49,50,51,32,56,57,58],
     'suv-wheels':[52,53,54],
     'sedan-wheels':[46,45,59],
     'japan-wheels':[36,37,38],
     'supercar-wheels':[23,28,34],
     'electric-tyres':[48,49,51],
     vents:[6,7,8,9],calipers:[4,25,48],'race-tyres':[24,25,29],shoulders:[1,15,33],hubs:[4,14,15,33,34,36,39,45,61],
     dust:[15,38,60],brakes:[4,15,36],pressure:[4,15,48],conditions:[1,36,61],details:[23,34,37,38,40,41,42,43,60]
   }[preview]??[1,4,8,12,14,17,33,34,47]
   const seatSpecs={
     40:[8,8,18],41:[8,8,18],42:[9,9,16],43:[9,9,17],
     3:[11,16,13],5:[9,18,13],50:[13,13,19],
     6:[12.5,14,18],7:[12.5,14,18],8:[12.5,14,18],9:[13,13,18],12:[9.5,14,15],13:[8,12,15],14:[10.15,12.15,15],15:[12.5,13.5,18],17:[12.5,13,18],20:[13,13,18],
     23:[9.5,11.5,20,21],26:[9.5,12.5,20,21],29:[9.5,12.5,20,21],31:[9,11.5,17],33:[10,13,20,21],34:[8.5,10.5,20],35:[9.5,12,20,21],36:[10,10.5,20],37:[9,10,19],38:[7,9,17],39:[7,7,17],
     44:[9.5,10.5,19,20],46:[10,11,19],48:[9.5,11.5,21],49:[9.5,10.5,21],51:[9.5,9.5,21],52:[9.5,10.5,21],53:[10.5,11.5,22],55:[9.5,9.5,19],58:[6,6,16],60:[9.5,12,20,21],61:[9.5,12,20,21]
   }
   const sheet=document.createElement('canvas'),context=sheet.getContext('2d')
   let lighting
   if(preview){
     sheet.width=1440;sheet.height=vents?1920:1440
     context.fillStyle='#202328';context.fillRect(0,0,sheet.width,sheet.height)
     const studio=new Scene(),room=new RoomEnvironment(),generator=new PMREMGenerator(renderer)
     const strip=new Uint8Array(720*16*4)
     lighting=generator.fromScene(room,0.04)
     studio.environment=lighting.texture
     room.dispose();generator.dispose()
     studio.add(new HemisphereLight(0xffffff,0xa6a4a9,1))
     const key=new DirectionalLight(0xfff8ef,3.7)
     key.position.set(2,3,1);studio.add(key)
     if(roadWheels){
       key.position.set(1,1.5,-0.52)
       key.castShadow=true
       key.shadow.mapSize.set(1024,1024)
       Object.assign(key.shadow.camera,{left:-0.5,right:0.5,top:0.5,bottom:-0.5,near:0.2,far:3})
       key.shadow.camera.updateProjectionMatrix()
       key.shadow.normalBias=0.00035
       renderer.shadowMap.enabled=true
       const rimLight=new DirectionalLight(0xd3e3ff,2.2)
       rimLight.position.set(-0.44,0.6,0.7);studio.add(rimLight)
     }
     window.renderWheel=(pivot,car,column=0)=>{
       const index=raceTyres||wheelDetails?views.indexOf(car.id)+column*3:conditions||pressureView||brakes||dust||shouldersView?views.indexOf(car.id)*3+column:views.indexOf(car.id),left=index%3*480,top=Math.floor(index/3)*480
       renderer.setSize(720,720)
       const wheel=pivot.clone();wheel.position.setScalar(0);studio.add(wheel)
       if(pressureView)wheel.position.y=pivot.position.y-car.wheels[0][2]
       if(conditions)camera.position.set(1.32,0.45,1.12)
       else camera.position.set(1.5,0.23,-0.72)
       if(roadWheels){
         wheel.traverse(mesh=>{if(mesh.isMesh)mesh.castShadow=mesh.receiveShadow=true})
         const backdrop=context.createRadialGradient(left+230,top+178,38,left+230,top+234,316)
         backdrop.addColorStop(0,'#565a61');backdrop.addColorStop(1,'#14171b')
         context.fillStyle=backdrop;context.fillRect(left,top,480,480)
         camera.position.set(1.5,0.18,-0.5);camera.lookAt(0,0,0);camera.zoom=0.418/car.wheels[0][2]
         if(column===1){
           camera.position.set(1.5,0.28,-0.63)
           camera.lookAt(pivot.userData.brakeFit.weightBack+0.032,0,0);camera.zoom=6.1
         }else if(column===2){
           wheel.traverse(part=>{if(part.isMesh)part.visible=['wheel-brake','wheel-bell'].includes(part.material.name)||part.parent===wheel&&!part.geometry.attributes.uv})
           const {rotor,plane}=pivot.userData.brakeFit
           const target=new Vector3(plane+0.018,0,rotor*0.815)
           camera.position.set(1.5,0.34,0.82).add(target)
           camera.lookAt(target);camera.zoom=1/(1.58*rotor)
           camera.rotateZ(Math.PI/2)
         }
       }else if(raceTyres){
         const [,depth,radius]=car.wheels[0]
         const target=new Vector3(column===2?depth*0.357:0,0,column?radius:0)
         if(!column)camera.position.set(1.5,0.37,0.84)
         else if(column===1)camera.position.set(0,0,1.2)
         else camera.position.set(0.57,0.46,1.18).add(target)
         camera.lookAt(target);camera.zoom=[1.14,2.79,6.7][column]
       }else if(shouldersView){
         const [,depth,radius]=car.wheels[0]
         const target=new Vector3(depth*0.356,0,radius-0.004)
         camera.position.set(0.57,0.46,1.18).add(target)
         camera.lookAt(target);camera.zoom=7.7
       }else if(preview==='hubs'){
         const face=car.wheels[0][1]/2
         camera.position.set(1.5,0.3,-0.69)
         camera.lookAt(face-0.017,0,0);camera.zoom=5.2
       }else if(vents){
         wheel.traverse(part=>{if(part.isMesh)part.visible=part.material.name==='wheel-brake'||!!part.material.userData.ventGlow})
         const {rotor,vents:layout}=pivot.userData.brakeFit
         const target=new Vector3(layout.center,0,-rotor)
         camera.position.set(0.73,0.07,-1.34).add(target)
         camera.lookAt(target);camera.rotateZ(Math.PI/2);camera.zoom=10.4
       }else if(calipers){
         wheel.traverse(part=>{if(part.isMesh)part.visible=['wheel-brake','wheel-bell'].includes(part.material.name)||part.parent===wheel&&!part.geometry.attributes.uv})
         const {rotor,plane}=pivot.userData.brakeFit
         const target=new Vector3(plane+0.018,0,rotor*0.815)
         camera.position.set(1.5,0.34,0.82).add(target)
         camera.lookAt(target);camera.zoom=1/(1.58*rotor)
         camera.rotateZ(Math.PI/2)
       }else if(brakes){
         wheel.traverse(part=>{if(part.isMesh)part.visible=['wheel-brake','wheel-bell'].includes(part.material.name)||part.parent===wheel&&!part.geometry.attributes.uv})
         camera.position.set(1.5,0.34,0.93)
         camera.lookAt(0.068,0,0);camera.zoom=1/(2.44*pivot.userData.brakeFit.rotor)
       }else if(pressureView){
         const [,depth,radius]=car.wheels[0]
         const target=new Vector3(depth*0.26,0.123-radius,0)
         camera.position.set(0.68,0.044,1.75).add(target)
         camera.lookAt(target);camera.zoom=2.95
       }else{
         camera.lookAt(0,0,0);camera.zoom=conditions?1.11:1.18
       }
       camera.updateProjectionMatrix()
       renderer.render(studio,camera)
       gl.readPixels(0,352,720,16,gl.RGBA,gl.UNSIGNED_BYTE,strip)
       if(!strip.some((value,index)=>index%4===3&&value))throw Error(car.name+' empty preview '+preview+' '+column)
       context.drawImage(renderer.domElement,left+(roadWheels?10:0),top,460,460)
       const tyreModels=electricTyres?['Trofeo RS','Pilot Sport 4 S T1','P Zero HN']:['Cup 2 R','Trofeo R','Cup 2']
       const label=raceTyres?'   /   '+tyreModels[views.indexOf(car.id)]:shouldersView?'   /   '+['New','Wet','Hot + worn'][column]:dust?'   /   '+['Clean','Brake dust','Rinsed'][column]:brakes?'   /   '+['Cold','780 °C','940 °C'][column]:pressureView?'   /   '+['Full pressure','45% loss','84% loss'][column]:conditions?'   /   '+['Dry',car.id===1?'Full wet':'Wet','Wear + heat'][column]:''
       if(vents||calipers||(raceTyres||roadWheels)&&column){context.fillStyle='#15181bdd';context.fillRect(left,top+425,460,35)}
       context.fillStyle='#f1f1f1';context.textAlign='center';context.font='bold 17px Arial';context.fillText(car.brand+' '+car.name+label,left+(roadWheels?240:230),top+450)
       camera.zoom=1;camera.updateProjectionMatrix()
       studio.remove(wheel);renderer.setSize(96,96)
     }
     if(roadWheels){
       const results=[]
       const {measureSpokes}=(${rimMeasurements.toString()})({Vector3,Raycaster})
       for(const id of views){
         const car=cars[id],pivot=new Group(),axle=new Group(),[,depth,radius]=car.wheels[0]
         pivot.add(axle)
         forgedWheel(pivot,axle,1,depth,radius,true,id,{rubber:metal(0x171719,0,0.84),silver:metal(0xafbac4,0.76,0.231),black:metal(0x11131a,0.22,0.48)})
         mergeWheel(axle);pivot.updateMatrixWorld(true)
         measureSpokes(axle,id,1,car.name)
         window.renderWheel(pivot,car)
         if(wheelDetails){
           window.renderWheel(pivot,car,1)
           window.renderWheel(pivot,car,2)
         }
         results.push({model:car.name,frontDiscMM:pivot.userData.brakeFit.rotor*2000})
         dispose(pivot)
       }
       key.shadow.dispose();lighting.dispose();renderer.dispose()
       return {results,preview:sheet.toDataURL('image/png')}
     }
   }
   function renderTyre(mesh,side,name,sampleDirt,radius){
     const tyre=mesh.clone()
     const road=new Group();road.add(tyre);scene.add(road)
     camera.position.set(side,0,0);camera.lookAt(0,0,0)
     const deformation=tyre.material.userData.deformation
     function draw(load){
       deformation.value=load
       renderer.render(scene,camera)
       gl.readPixels(0,0,96,96,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
       let coverage=0
       for(let index=3;index<pixels.length;index+=4)if(pixels[index])coverage++
       return coverage
     }
     const unloaded=draw(0),loaded=draw(2)
     if(unloaded<350||loaded<=unloaded)throw Error(name+' unexpected tyre coverage '+unloaded+'/'+loaded)
     if(sampleDirt){
       const {condition,dirt}=tyre.material.userData
       camera.position.set(0,0,1);camera.lookAt(0,0,0)
       function sample(level,moisture){
         dirt.value=level;condition.value.x=moisture;draw(0)
         let red=0,blue=0
         for(let row=36;row<60;row++)for(let column=43;column<53;column++){
           const offset=(row*96+column)*4
           red+=pixels[offset];blue+=pixels[offset+2]
         }
         return {red:red/240,blue:blue/240}
       }
       const clean=sample(0,0),dirty=sample(1,0),wet=sample(1,1),cleared=sample(0,0)
       if(dirty.red<clean.red+8||dirty.red<dirty.blue+5||wet.red>dirty.red-6||cleared.red!==clean.red)throw Error(name+' missing dry/wet tyre dirt response')
     }
     const normals=mesh.material.clone()
     normals.customProgramCacheKey=()=> 'wheel-check-flatness'
     normals.onBeforeCompile=shader=>{
       mesh.material.onBeforeCompile(shader)
       shader.vertexShader='varying float validNormal;\\n'+shader.vertexShader.replace('#include <normal_vertex>','#include <normal_vertex>\\nvalidNormal=abs(dot(objectNormal,objectNormal)-1.)<0.005?1.:0.;')
       shader.fragmentShader='varying float validNormal;\\n'+shader.fragmentShader.replace('#include <dithering_fragment>','gl_FragColor=validNormal>0.999?vec4(abs(normalize(vNormal)),1.):vec4(1.,0.,1.,1.);')
     }
     tyre.material=normals
     camera.position.set(0,-1,0);camera.up.set(0,0,-1);camera.lookAt(0,0,0)
     function slope(load){
       draw(load)
       const samples=[43,52].map(row=>pixels[4*(row*96+48)+1]/255)
       return (samples[0]+samples[1])/2
     }
     const freeSlope=slope(0),contactSlope=slope(2)
     if(freeSlope<0.08||contactSlope>0.035)throw Error(name+' incorrect patch slope '+freeSlope+'/'+contactSlope)
     const footprint=mesh.material.userData.footprint.value
     footprint.x=radius-Math.sqrt(radius*radius-0.022**2)
     const short=slope(1)
     footprint.x=radius-Math.sqrt(radius*radius-0.094**2)
     const long=slope(1)
     footprint.x=-1
     if(short<0.065||long>0.035)throw Error(name+' incorrect pressure-dependent contact length '+short+'/'+long)
     road.rotation.set(0.21,1.05,-0.32,'YXZ')
     camera.position.applyQuaternion(road.quaternion);camera.up.applyQuaternion(road.quaternion);camera.lookAt(0,0,0)
     const {roadNormal}=mesh.material.userData
     roadNormal.value.applyQuaternion(road.quaternion)
     if(Math.abs(slope(2)-contactSlope)>0.01)throw Error(name+' tyre patch does not follow banking')
     const mount=tyre.rotation.z
     tyre.rotation.z+=side*0.076
     camera.zoom=6;camera.updateProjectionMatrix()
     const crown=Math.round(48-side*96*camera.zoom*radius*Math.sin(0.076))
     function tilt(load){
       draw(load)
       const samples=[]
       for(let column=crown-4;column<crown+4;column++){
         const offset=4*(47*96+column)
         if(pixels[offset+3])samples.push(pixels[offset]/255)
       }
       if(samples.length<8)throw Error(name+' insufficient camber samples')
       return samples.sort((first,second)=>first-second)[Math.floor(samples.length/2)]
     }
     const tilted=tilt(0),flattened=tilt(2)
     if(tilted<0.045||flattened>0.035)throw Error(name+' tyre patch does not follow wheel camber '+tilted+'/'+flattened)
     camera.zoom=2;camera.updateProjectionMatrix()
     footprint.set(radius-Math.sqrt(radius*radius-0.106**2),1.35,1,radius*0.075)
     for(const camber of [-0.104,0.104]){
       tyre.rotation.z=mount+camber
       draw(2.1)
       for(let pixel=0;pixel<pixels.length;pixel+=4){
         if(pixels[pixel]===255&&pixels[pixel+2]===255)throw Error(name+' degenerate flattened tyre normal')
       }
     }
     footprint.set(-1,1,0,0)
     camera.zoom=1;camera.updateProjectionMatrix()
     tyre.rotation.z=mount
     roadNormal.value.set(0,1,0)
     camera.up.set(0,1,0)
     normals.dispose()
     deformation.value=1
     scene.remove(road)
   }
   function measureFormula(axle,id,front,depth,radius,axleInverse){
     const legacy=id===4,seat=front?(legacy?0.348:0.3353):0.4293
     const lip=legacy?0.1651:0.2286,flange=legacy?0.179:0.2453
     const expected=front?(legacy?0.378:0.36):(legacy?0.462:0.455)
     if(Math.abs(depth-expected)>0.0001)throw Error(id+' incorrect tyre envelope')
     let seatSpan=0,wallSpan=0,treadSpan=0,outer=0,trim=0,valve=0
     const shield=axle.parent.children.find(part=>part.name==='fixed-brake-shield')
     if(!shield||shield.material.userData.rimDamage)throw Error(id+' brake shield follows wheel deflection')
     const side=Math.sign(axle.parent.position.x),probe=lip-0.0365
     const beam=new Raycaster(),axis=new Vector3(side,0,0).transformDirection(shield.matrixWorld)
     for(let sector=0;sector<24;sector++){
       const angle=sector*Math.PI/12+0.023
       const start=new Vector3(-side*depth,probe*Math.cos(angle),probe*Math.sin(angle))
       beam.set(start.applyMatrix4(shield.matrixWorld),axis)
       if(!!beam.intersectObject(shield,false).length!==(sector%2===0))throw Error(id+' brake shield duct mismatch '+sector)
     }
     const point=new Vector3(),seams={'wheel-slick':new Set(),'wheel-sidewall':new Set()}
     const seamNormals=new Map()
     axle.traverse(mesh=>{
       const name=mesh.material?.name
       if(!['wheel-slick','wheel-sidewall','wheel-rim'].includes(name))return
       const position=mesh.geometry.attributes.position,transform=axleInverse.clone().multiply(mesh.matrixWorld)
       for(let vertex=0;vertex<position.count;vertex++){
         point.fromBufferAttribute(position,vertex).applyMatrix4(transform)
         const distance=Math.hypot(point.y,point.z),span=2*Math.abs(point.x)
         if(seams[name]&&Math.abs(distance-radius+0.029)<0.00001&&Math.abs(span-depth+0.012)<0.00001){
           const segment=Math.round(Math.atan2(point.z,point.y)*72/Math.PI)
           const key=(point.x<0?144:0)+(segment+144)%144
           seams[name].add(key)
           const normal=new Vector3().fromBufferAttribute(mesh.geometry.attributes.normal,vertex).transformDirection(transform)
           if(normal.x*point.x<0||normal.y*point.y+normal.z*point.z<0)throw Error(id+' inverted formula shoulder normal')
           if(seamNormals.has(key)&&seamNormals.get(key).distanceTo(normal)>0.0001)throw Error(id+' unmatched formula shoulder normal')
           seamNormals.set(key,normal)
         }
         if(name==='wheel-rim'){
           outer=Math.max(outer,distance)
           const finish=mesh.geometry.attributes.fitting.getX(vertex)
           if(finish===4&&Math.abs(distance-lip+0.001)<0.00001)trim++
           if(finish===1&&Math.abs(distance-lip+0.012)<0.00601)valve++
         }
         if(name==='wheel-sidewall'){
           if(Math.abs(distance-(lip-0.004))<0.0001)seatSpan=Math.max(seatSpan,span)
           wallSpan=Math.max(wallSpan,span)
         }
         if(name==='wheel-slick'&&Math.abs(distance-(radius-0.002))<0.0001)treadSpan=Math.max(treadSpan,span)
       }
     })
     if(Math.abs(seatSpan-seat)>0.0001||Math.abs(outer-flange)>0.0001)throw Error(id+' incorrect formula rim dimensions')
     if(trim!==113||Boolean(valve)!==legacy)throw Error(id+' incorrect rim inlay or valve')
     if(Math.abs(wallSpan-depth)>0.0001||Math.abs(treadSpan-(front?0.305:0.405))>0.0001)throw Error(id+' incorrect tread or sidewall span')
     if(Object.values(seams).some(ring=>ring.size!==288))throw Error(id+' discontinuous formula shoulder seam')
   }
   function measureSidewall(bead,tread,depth,radius,side,id){
     const {deformation,deflection,footprint}=tread.material.userData
     if(bead.material.userData.wallLoad!==deformation)throw Error(id+' disconnected sidewall load')
     const lip=id===4?0.1651:0.2286,flange=id===4?0.179:0.2453
     const center=side*depth/2,height=0.003-(lip+radius)/2
     const lens=new OrthographicCamera(-0.024,0.024,0.024,-0.024,0.05,3)
     lens.position.set(center,height,1);lens.lookAt(center,height,0)
     const stage=new Scene(),probe=bead.clone(),load=deformation.value,shift=deflection.value.x
     stage.add(probe)
     function extent(force,lateral,spin=0){
       deformation.value=force;deflection.value.x=lateral;probe.rotation.x=spin
       renderer.render(stage,lens)
       gl.readPixels(0,0,96,96,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
       let sum=0
       for(let row=46;row<50;row++){
         let column=side>0?95:0
         while(column>=0&&column<96&&!pixels[4*(row*96+column)+3])column-=side
         if(column<=0||column>=95)throw Error(id+' missing sidewall silhouette')
         sum+=(column-47.5)*side
       }
       return sum*0.0005/4
     }
     const free=extent(0,0),compressed=extent(2,0),outward=extent(2,0.008),inward=extent(2,-0.008)
     const rolling=extent(2,0.008,Math.PI/2),restored=extent(0,0)
     footprint.value.y=1.25
     const soft=extent(2,0)
     footprint.value.y=1
     deformation.value=load;deflection.value.x=shift
     const expected=Math.min(0.012,0.1*(radius-0.029-flange))
     if(Math.abs(free)>0.0005||Math.abs(compressed-free-expected)>0.0007)throw Error(id+' incorrect loaded sidewall width '+free+'/'+compressed)
     if(Math.abs(soft-free-1.25*expected)>0.0007)throw Error(id+' incorrect pressure-dependent sidewall deflection')
     if(Math.abs(outward-inward-0.00992)>0.0007||Math.abs(rolling-outward)>0.0005||free!==restored)throw Error(id+' incorrect sidewall lateral or rolling response')
   }
   function measureFormulaCaliper(mesh,fit,front,side,name){
     const {rotor,thickness,vents,pistons}=fit,direction=front?1:-1
     if(pistons!==6)throw Error(name+' incorrect formula caliper piston count')
     const cast=(origin,normal)=>{
       const ray=new Raycaster(origin.clone().applyMatrix4(mesh.matrixWorld),normal.transformDirection(mesh.matrixWorld))
       const hit=ray.intersectObject(mesh,false)[0]
       return hit?.point.applyMatrix4(mesh.matrixWorld.clone().invert()).distanceTo(origin)
     }
     for(const angle of [-0.318,0,0.318])for(const end of [-1,1]){
       const center=vents.center+side*end*(thickness/2+0.05)
       const origin=new Vector3(center,direction*rotor*0.814*Math.sin(angle),direction*rotor*0.814*Math.cos(angle))
       const distance=cast(origin,new Vector3(-side*end,0,0))
       if(!(Math.abs(distance-0.017)<0.0005))throw Error(name+' missing caliper boss '+angle+'/'+end)
     }
     for(const angle of [-0.413,-0.149,0,0.149,0.413]){
       const normal=new Vector3(0,direction*Math.sin(angle),direction*Math.cos(angle))
       const origin=normal.clone().multiplyScalar(rotor+0.02);origin.x=vents.center
       const distance=cast(origin,normal.negate())
       if(angle===0?distance!==undefined:!(Math.abs(distance-0.00895)<0.0005))throw Error(name+' incorrect caliper bridge spacing')
     }
   }
   function measureWallMud(bead,tread,radius,rim,name){
     const {dirt,condition}=tread.material.userData
     if(bead.material.userData.dirt!==dirt)throw Error(name+' disconnected sidewall mud')
     const stage=new Scene(),height=(radius+rim)/2,span=Math.min(0.02,(radius-rim)*0.18)
     const lens=new OrthographicCamera(-span,span,span,-span,0.05,3)
     lens.position.set(1,height,0);lens.lookAt(0,height,0)
     stage.add(bead.clone(),new AmbientLight(0xffffff,4))
     const before=dirt.value,moisture=condition.value.x
     function draw(level,water){
       dirt.value=level;condition.value.x=water
       renderer.render(stage,lens)
       gl.readPixels(0,0,96,96,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
       return pixels.slice()
     }
     const bare=draw(0,0),muddy=draw(1,0),wet=draw(1,1),cleaned=draw(0,0)
     dirt.value=before;condition.value.x=moisture
     if(!bare.every((channel,index)=>channel===cleaned[index]))throw Error(name+' residual mud on sidewall')
     let spots=0
     for(let index=0;index<bare.length;index+=4){
       if(!bare[index+3]||muddy[index]<bare[index]+8||muddy[index]<muddy[index+2]+6)continue
       if(wet[index]<muddy[index]-5)spots++
     }
     if(spots<750)throw Error(name+' missing dry/wet sidewall residue '+spots)
   }
   function measureFloorShade(mesh,name){
     const stage=new Scene(),lens=new OrthographicCamera(-0.04,0.04,0.04,-0.04,0.05,3)
     const hub=new Group(),probe=mesh.clone()
     hub.add(probe);stage.add(hub,new AmbientLight(0xffffff,4))
     const {deformation,footprint}=mesh.material.userData
     const previous=deformation.value,original=footprint.value.clone()
     footprint.value.x=0
     function sample(direction,load,spin){
       deformation.value=load
       hub.rotation.x=spin
       lens.position.set(0,direction,0);lens.up.set(0,0,-direction);lens.lookAt(0,0,0)
       renderer.render(stage,lens)
       gl.readPixels(0,0,96,96,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
       let red=0
       for(let offset=0;offset<pixels.length;offset+=4)red+=pixels[offset]
       return red
     }
     for(const spin of [0,1.04]){
       const free=sample(-1,0,spin),loaded=sample(-1,1,spin),top=sample(1,0,spin),other=sample(1,1,spin)
       if(!loaded||loaded>free*0.79||top!==other)throw Error(name+' incorrect contact shade '+[free,loaded,top,other])
     }
     deformation.value=previous;footprint.value.copy(original)
   }
   function measureWearPits(mesh,side,depth,name){
     const stage=new Scene(),lens=new OrthographicCamera(-0.008,0.008,0.008,-0.008,0.05,3)
     const probe=mesh.clone(),relief=mesh.material.clone()
     relief.customProgramCacheKey=()=>mesh.material.customProgramCacheKey()+'-check-relief'
     relief.onBeforeCompile=shader=>{
       mesh.material.onBeforeCompile(shader)
       shader.fragmentShader=shader.fragmentShader.replace('#include <dithering_fragment>','gl_FragColor=vec4(abs(reliefSlope),1.);')
     }
     stage.add(probe,new AmbientLight(0xffffff,4))
     const {shoulders,exposure}=mesh.material.userData
     for(const shoulder of [-1,1]){
       const across=side*shoulder*depth*0.34
       lens.position.set(across,0,1);lens.lookAt(across,0,0)
       function contrast(wear){
         shoulders.value.set(shoulder<0?wear:0,shoulder>0?wear:0,0,0)
         renderer.render(stage,lens)
         gl.readPixels(0,0,96,96,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
         let inside=0,outside=0
         for(let row=42;row<54;row++)for(let column=42;column<54;column++){
           const offset=(row*96+column)*4
           inside+=pixels[offset]
           outside+=pixels[offset+4*34]
         }
         return outside-inside
       }
       const fresh=contrast(0),worn=contrast(1),reset=contrast(0)
       if(fresh<1300||fresh!==reset||worn>fresh*0.5)throw Error(name+' missing wear pits '+[shoulder,fresh,worn,reset])
       probe.material=relief
       function slope(wear,spin){
         exposure.value=spin
         contrast(wear)
         let count=0
         for(let offset=0;offset<pixels.length;offset+=4)if(pixels[offset]+pixels[offset+1]>21)count++
         return count
       }
       const newPit=slope(0,0),wornPit=slope(1,0),fast=slope(0,0.016)
       if(newPit<140||wornPit||fast)throw Error(name+' incorrect wear pit normals '+[newPit,wornPit,fast])
       exposure.value=0;probe.material=mesh.material
     }
     relief.dispose()
   }
   function measureShallowWear(mesh,side,depth,name){
     const stage=new Scene(),lens=new OrthographicCamera(-0.009,0.009,0.052,-0.052,0.05,3)
     const probe=mesh.clone(),surface=probe.material,normal=surface.clone()
     stage.add(probe,new AmbientLight(0xffffff,4))
     const {shoulders,exposure}=mesh.material.userData
     const lateral=side*depth*0.342
     lens.position.set(lateral,0,1);lens.lookAt(lateral,0,0)
     function relief(wear){
       shoulders.value.set(wear,wear,0,0)
       renderer.render(stage,lens)
       gl.readPixels(0,0,96,96,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
       let variation=0
       for(let pixel=384;pixel<pixels.length;pixel+=4)variation+=Math.abs(pixels[pixel]-pixels[pixel-384])
       return variation
     }
     const fresh=relief(0),worn=relief(1),newSet=relief(0)
     if(!fresh||fresh!==newSet||worn>=fresh*0.84)throw Error(name+' unexpected shallow tread relief '+[fresh,worn,newSet])
     normal.customProgramCacheKey=()=>surface.customProgramCacheKey()+'-check-cuts'
     normal.onBeforeCompile=shader=>{
       surface.onBeforeCompile(shader)
       shader.fragmentShader=shader.fragmentShader.replace('#include <dithering_fragment>','gl_FragColor=vec4(abs(reliefSlope),1.);')
     }
     probe.material=normal
     const original=exposure.value
     function sample(wear,spin){
       exposure.value=spin;relief(wear)
       let total=0
       for(let offset=0;offset<pixels.length;offset+=4)total+=pixels[offset]+pixels[offset+1]
       return total
     }
     const clean=sample(0,0),used=sample(1,0),fast=sample(0,0.02)
     exposure.value=original;normal.dispose()
     if(clean<1000||used>0.72*clean||fast)throw Error(name+' unexpected shoulder groove normals '+[clean,used,fast])
   }
   function measureWaterBeads(record,depth,name){
     const {pivot,tyreMeshes}=record
     const stage=new Scene(),lens=new OrthographicCamera(-0.018,0.018,0.018,-0.018,0.05,3)
     const probe=tyreMeshes[0].clone(),surface=probe.material,relief=surface.clone()
     relief.customProgramCacheKey=()=>surface.customProgramCacheKey()+'-check-water'
     relief.onBeforeCompile=shader=>{
       surface.onBeforeCompile(shader)
       shader.fragmentShader=shader.fragmentShader.replace('#include <dithering_fragment>','gl_FragColor=vec4(treadBeads,length(reliefSlope),roughnessFactor,1.);')
     }
     probe.material=relief;stage.add(probe)
     lens.position.set(depth*0.345,0,1);lens.lookAt(depth*0.345,0,0)
     function sample(water,rimSpeed){
       pivot.userData.updateWheel({water,rimSpeed})
       renderer.render(stage,lens)
       gl.readPixels(0,0,96,96,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
       let count=0
       for(let offset=0;offset<pixels.length;offset+=4)if(pixels[offset]>79&&pixels[offset+1]>5&&pixels[offset+2]<125)count++
       return count
     }
     const dry=sample(0,0),wet=sample(1,0),rolling=sample(1,56),cleared=sample(0,0)
     relief.dispose()
     if(dry||wet<32||rolling||cleared)throw Error(name+' incorrect tread moisture '+[dry,wet,rolling,cleared])
   }
   function measurePickup(mesh,side,depth,name){
     const stage=new Scene(),lens=new OrthographicCamera(-0.02,0.02,0.036,-0.036,0.05,3)
     stage.add(mesh.clone(),new AmbientLight(0xffffff,4))
     const {shoulders}=mesh.material.userData
     function draw(hot){
       const lateral=side*depth*0.369
       lens.position.set(lateral,0,1);lens.lookAt(lateral,0,0)
       shoulders.value.set(0,1,0,hot)
       renderer.render(stage,lens)
       gl.readPixels(0,0,96,96,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
       return pixels.slice()
     }
     const cold=draw(0),warm=draw(1),cooled=draw(0)
     shoulders.value.setScalar(0)
     let raised=0,scoured=0
     for(let pixel=0;pixel<cold.length;pixel+=4){
       if(cold[pixel]!==cooled[pixel])throw Error(name+' residual pickup after reset')
       if(warm[pixel]>cold[pixel]+3)raised++
       if(warm[pixel]<cold[pixel]-8)scoured++
     }
     if(raised<15||scoured<15)throw Error(name+' missing rubber deposits '+[raised,scoured])
   }
   function measurePitMark(mesh,side,radius,rim,name){
     const stage=new Scene(),lens=new OrthographicCamera(-0.106,0.106,0.039,-0.039,0.05,3)
     const center=(radius+rim)/2
     stage.add(mesh.clone(),new AmbientLight(0xffffff,4))
     lens.position.set(side,center,0);lens.lookAt(0,center,0)
     renderer.render(stage,lens)
     gl.readPixels(0,0,96,96,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
     let letters=0,code=0
     for(let column=0;column<96;column++)for(let row=0;row<96;row++){
       const pixel=(row*96+column)*4
       if(pixels[pixel]>110){
         if(column<40)letters++
         if(column>48)code++
       }
     }
     if(letters<45||code<110)throw Error(name+' missing pit marks '+[letters,code])
   }
   function measureRunout(pivot,bead,radius,rim,depth,side,front,name){
     const stage=new Scene(),lens=new OrthographicCamera(-0.0096,0.0096,0.0096,-0.0096,0.05,3)
     const hub=new Group(),height=(radius+rim)/2,center=side*depth/2
     lens.position.set(center,height,1);lens.lookAt(center,height,0)
     stage.add(hub);hub.add(bead.clone())
     function sample(damage,rotation){
       pivot.userData.updateWheel({rimDamage:damage,load:0})
       hub.rotation.x=rotation-Math.atan2(side*0.6,front?0.8:-0.8)
       renderer.render(stage,lens)
       gl.readPixels(0,0,96,96,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
       let total=0
       for(let row=42;row<54;row++){
         let column=side>0?95:0
         while(column>=0&&column<96&&!pixels[4*(row*96+column)+3])column-=side
         if(column<1||column>94)throw Error(name+' missing runout silhouette')
         total+=(column-47.5)*side
       }
       return total*0.2/12
     }
     const clean=sample(0,0),inward=sample(1,0),outward=sample(1,Math.PI),fixed=sample(0,0)
     if(clean!==fixed||Math.abs(inward-clean+1.35)>0.39||Math.abs(outward-clean-1.35)>0.39)throw Error(name+' unexpected runout '+[clean,inward,outward,fixed])
     pivot.userData.updateWheel()
   }
   function measureScuff(pivot,bead,radius,rim,side,front,name){
     const stage=new Scene(),lens=new OrthographicCamera(-0.023,0.023,0.023,-0.023,0.05,3)
     const mid=(radius+rim-0.018)/2
     stage.add(bead.clone(),new AmbientLight(0xffffff,4))
     function sample(sign,damage){
       const height=sign*(front?0.8:-0.8)*mid,depth=sign*side*0.6*mid
       lens.position.set(side,height,depth);lens.lookAt(0,height,depth)
       pivot.userData.updateWheel({rimDamage:damage,load:0})
       renderer.render(stage,lens)
       gl.readPixels(0,0,96,96,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
       return pixels.slice()
     }
     function countChanges(first,last){
       let count=0
       for(let pixel=0;pixel<first.length;pixel+=4)if(first[pixel+3]&&last[pixel+3]&&Math.abs(first[pixel]-last[pixel])>6)count++
       return count
     }
     const clean=sample(1,0),scuffed=sample(1,1),repaired=sample(1,0)
     if(countChanges(clean,scuffed)<500||countChanges(clean,repaired))throw Error(name+' incorrect damage scuff on outer sidewall')
     if(countChanges(sample(-1,0),sample(-1,1)))throw Error(name+' scuff on opposite side of rim dent')
     pivot.userData.updateWheel()
   }
   function measurePressureLoss(pivot,bead,face,radius,rim,name){
     const stage=new Scene(),lens=new OrthographicCamera(-0.048,0.048,0.048,-0.048,0.05,3)
     const height=0.003-(radius+rim)/2
     lens.position.set(face,height,1);lens.lookAt(face,height,0)
     stage.add(bead.clone())
     function offset(pressureLoss){
       pivot.userData.updateWheel({pressureLoss,load:3000,staticLoad:3000,contactLength:0.12,pressureKPa:220*(1-pressureLoss),hotPressureKPa:220})
       renderer.render(stage,lens)
       gl.readPixels(0,0,96,96,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
       let sum=0
       for(let row=46;row<50;row++){
         let column=95
         while(column>=0&&!pixels[4*(row*96+column)+3])column--
         if(column<=0||column>=95)throw Error(name+' missing pressure loss silhouette')
         sum+=column
       }
       return sum/4
     }
     const normal=offset(0),partial=offset(0.45),flat=offset(0.84),repaired=offset(0)
     pivot.userData.updateWheel()
     if(!(normal+2<partial&&partial+2<flat&&normal===repaired))throw Error(name+' incorrect deflated silhouette '+[normal,partial,flat,repaired])
   }
   function measureShadow(mesh,side,name){
     const stage=new Scene(),lens=new OrthographicCamera(-0.31,0.31,0.36,-0.36,0.05,3)
     const probe=mesh.clone(),sun=new DirectionalLight(0xffffff,3)
     probe.customDepthMaterial=mesh.customDepthMaterial
     sun.castShadow=true
     sun.shadow.mapSize.set(96,96)
     sun.shadow.camera.copy(lens)
     stage.add(probe,sun)
     lens.position.set(side*0.27,0,1);lens.lookAt(0,0,0)
     sun.position.copy(lens.position)
     renderer.shadowMap.enabled=true
     renderer.render(stage,lens)
     gl.readPixels(0,0,96,96,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
     const surface=pixels.slice()
     renderer.readRenderTargetPixels(sun.shadow.map,0,0,96,96,pixels)
     renderer.shadowMap.enabled=false
     let mismatch=0,count=0
     for(let pixel=3;pixel<pixels.length;pixel+=4){
       const casts=pixels[pixel]<255
       if(casts)count++
       if(casts!==(surface[pixel]>0))mismatch++
     }
     sun.dispose()
     if(!count||mismatch>2)throw Error(name+' shadow footprint mismatch '+[count,mismatch])
   }
   function measureFloor(rig,records,car,states){
     const lens=new OrthographicCamera(-0.285,0.285,0.024,-0.024,0.05,3)
     lens.position.set(0,0,1);lens.lookAt(0,0,0)
     const stage=new Scene()
     for(const loss of [0,0.45,0.84]){
       const wheels=states.map((state,index)=>{
         const radius=car.wheels[index<2?0:1][2]
         const camber=loss===0?0:index%2?0.104:-0.104
         return {...state,camber,spin:index*0.427,pressureLoss:loss,rollingRadius:radius*(1-0.075*loss**2),contactLength:0.1+0.11*loss,pressureKPa:220*(1-loss),hotPressureKPa:220}
       })
       rig.animate(0,0,false,wheels)
       for(const {pivot,axle,tyreMeshes,wheelIndex} of records){
         if(Math.abs(pivot.position.y-wheels[wheelIndex].rollingRadius)>1e-6)throw Error(car.name+' incorrect axle height')
         const wheel=new Group(),hub=new Group()
         wheel.position.y=pivot.position.y;wheel.quaternion.copy(pivot.quaternion)
         hub.quaternion.copy(axle.quaternion)
         wheel.add(hub);stage.add(wheel)
         hub.add(tyreMeshes[0].clone())
         const wall=axle.children.find(mesh=>mesh.material?.name==='wheel-sidewall')
         if(wall)hub.add(wall.clone())
         if(loss===0.84&&wheelIndex===1){
           measureShadow(tyreMeshes[0],1,car.name)
           if(wall)measureShadow(wall,1,car.name)
           measureShadow(axle.children.find(mesh=>mesh.material?.userData.rimDamage),1,car.name)
         }
         renderer.render(stage,lens)
         gl.readPixels(0,0,96,96,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
         let first=3
         while(first<pixels.length&&!pixels[first])first+=4
         const bottom=(Math.floor(first/384)-48)*0.5
         if(bottom<0||bottom>1)throw Error(car.name+' floor gap '+bottom+' mm at loss '+loss)
         stage.remove(wheel)
       }
     }
     rig.animate(0,0,false,states)
   }
   const hotFinishes=new Set()
   function measureRainGrooves(mesh,front,depth,radius,name,formula){
     const position=mesh.geometry.attributes.position
     const shoulder=formula?(front?0.1525:0.2025):depth/2
     const centers=formula?(front?[0.17,0.52]:[0.17,0.52,0.74]):(depth>=0.32?[41,104,140]:[47,118]).map(row=>row/215)
     const gap=formula?0.019:4/215,crown=formula?0.002:0.0016,drop=formula?0.0065:0.006
     if(mesh.material.userData.drainage.value.distanceTo(new Vector3(drop,crown,shoulder))>1e-6)throw Error(name+' rain groove wear profile mismatch')
     const profile=[]
     for(let point=0;point<position.count;point++){
       if(Math.abs(position.getX(point))>0.000001||position.getZ(point)<=0)continue
       const offset=position.getY(point)
       if(Math.abs(offset)>=shoulder)continue
       const depthBelowCrown=radius-crown*(offset/shoulder)**2-position.getZ(point)
       if(depthBelowCrown>0.0001)profile.push({offset,depthBelowCrown})
     }
     for(const side of [-1,1])for(const center of centers)for(const edge of [-1,1]){
       const target=depth*0.5*(side*center+edge*gap)
       const cut=profile.find(sample=>Math.abs(sample.offset-target)<0.00005)
       if(!cut||Math.abs(cut.depthBelowCrown-drop)>0.00005)throw Error(name+' invalid rain groove section')
       const transitions=[[formula?0.00062:depth*0.4/215,drop-0.00058],[formula?0.00185:depth*1.1/215,0.00055]]
       for(const [span,expected] of transitions){
         const bevel=profile.find(sample=>Math.abs(sample.offset-target-edge*span)<0.00005)
         if(!bevel||Math.abs(bevel.depthBelowCrown-expected)>0.00005)throw Error(name+' invalid rain groove bevel')
       }
     }
   }
   function measureTreadColor(mesh,name){
     const stage=new Scene(),lens=new OrthographicCamera(-0.057,0.057,0.057,-0.057,0.05,3)
     stage.add(mesh.clone(),new AmbientLight(0xffffff,4))
     lens.position.set(0,0,1);lens.lookAt(0,0,0)
     const exposure=mesh.material.userData.exposure,prior=exposure.value
     for(const phase of [0,0.025]){
       exposure.value=phase
       renderer.render(stage,lens)
       gl.readPixels(0,0,96,96,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
       let red=0,green=0,blue=0
       for(let offset=0;offset<pixels.length;offset+=4){
         red+=pixels[offset];green+=pixels[offset+1];blue+=pixels[offset+2]
       }
       if(red<18*96*96||red>60*96*96||Math.abs(red-green)>96*96||blue<red||blue>red*1.14)throw Error(name+' invalid tread tint '+[red,green,blue,phase])
     }
     exposure.value=prior
   }
   function measureHotBand(axle,radius,side,formula,name,caliper){
     const mesh=axle.children.find(child=>child.material?.name==='wheel-brake')
     const finish=mesh.material.userData.discFinish
     if(caliper.material.userData.rotorGlow!==mesh.material.emissive)throw Error(name+' disconnected caliper lighting')
     if(!caliper.material.userData.brakeDust||caliper.material.userData.brakeDust!==mesh.material.userData.brakeDust)throw Error(name+' disconnected caliper dust')
     if(!finish||hotFinishes.has(finish))return
     const stage=new Scene(),probe=mesh.clone(),material=probe.material
     const saved=material.emissive.clone(),extent=radius*1.05
     const lens=new OrthographicCamera(-extent,extent,extent,-extent,0.05,3)
     lens.position.set(side,0,0);lens.lookAt(0,0,0)
     stage.add(probe)
     material.emissive.setRGB(0.63,0.08,0.005)
     renderer.render(stage,lens)
     gl.readPixels(0,0,96,96,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
     const bore=formula?0.56:0.47
     let hat=0,inner=0,outer=0,innerSamples=0,outerSamples=0
     for(let column=0;column<96;column++)for(let row=0;row<96;row++){
       const offset=(row*96+column)*4
       if(!pixels[offset+3])continue
       const distance=Math.hypot(column-47.5,row-47.5)/48*1.05
       const ratio=(distance-bore)/(1-bore)
       const red=pixels[offset]
       if(ratio<0)hat=Math.max(hat,red)
       if(ratio>0.13&&ratio<0.23){inner+=red;innerSamples++}
       if(ratio>0.61&&ratio<0.77){outer+=red;outerSamples++}
     }
     if(hat>6||!innerSamples||!outerSamples||outer/outerSamples<inner/innerSamples+30)throw Error(name+' incorrect brake heat distribution')
     const bellStage=new Scene()
     axle.traverse(part=>{
       if(part.material?.name==='wheel-bell')bellStage.add(part.clone())
     })
     if(bellStage.children[0].material.userData.rotorGlow!==material.emissive)throw Error(name+' disconnected bell illumination')
     for(const intensity of [1,0]){
       material.emissive.setRGB(intensity,0,0)
       renderer.render(bellStage,lens)
       gl.readPixels(0,0,96,96,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
       let cool=0,lit=0
       for(let pixel=0;pixel<96*96;pixel++){
         const gap=bore*radius-Math.hypot(pixel%96-47.5,Math.floor(pixel/96)-47.5)*extent/48
         const red=pixels[pixel*4]
         if(gap>0.025||!intensity)cool=Math.max(cool,red)
         if(gap<0.011&&red>24)lit++
       }
       if(cool||intensity&&lit<110)throw Error(name+' misplaced disc heat on bell '+[cool,lit])
     }
     material.emissive.setRGB(0.63,0.08,0.005)
     const heating=material.userData.heating.value
     function sampleBrake(power,spin){
       heating.set(power,spin)
       renderer.render(stage,lens)
       gl.readPixels(0,0,96,96,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
       let total=0,spread=0,samples=0
       for(let column=0;column<96;column++)for(let row=0;row<96;row++){
         const distance=Math.hypot(column-47.5,row-47.5)/48*1.05
         const ratio=(distance-bore)/(1-bore)
         if(ratio<0.62||ratio>0.75)continue
         const offset=(row*96+column)*4
         if(!pixels[offset+3])continue
         const green=pixels[offset+1]
         total+=green;spread+=green*green;samples++
       }
       return {mean:total/samples,deviation:Math.sqrt(spread/samples-(total/samples)**2)}
     }
     const coast=sampleBrake(0,0),braking=sampleBrake(1,0),speed=sampleBrake(1,1)
     if(!(braking.mean>coast.mean+7&&braking.deviation>speed.deviation+3))throw Error(name+' incorrect rotor hot spots')
     heating.set(0,0)
     material.emissive.copy(saved)
     const hub=new Group()
     stage.add(hub,new AmbientLight(0xffffff,4))
     hub.add(probe)
     const forward=axle.parent.position.z<0?1:-1
     for(const spin of [0,Math.PI*0.5]){
       hub.rotation.x=spin
       renderer.render(stage,lens)
       gl.readPixels(0,0,96,96,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
       let occluded=0,lit=0,samples=0
       for(let row=43;row<53;row++)for(let radius=33;radius<42;radius++){
         const offset=4*(row*96+(forward*side>0?47-radius:48+radius))
         const opposite=4*(row*96+(forward*side>0?48+radius:47-radius))
         if(!pixels[offset+3]||!pixels[opposite+3])continue
         occluded+=pixels[offset];lit+=pixels[opposite];samples++
       }
       if(samples<32||occluded>lit*0.83)throw Error(name+' misplaced caliper shading at spin '+spin)
     }
     const casting=new Scene()
     casting.add(caliper.clone())
     const aim=radius*forward*0.81
     lens.position.set(0.9*side,0,aim+0.52*forward);lens.lookAt(0,0,aim)
     lens.zoom=1.6;lens.updateProjectionMatrix()
     function redLight(){
       renderer.render(casting,lens)
       gl.readPixels(0,0,96,96,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
       let total=0
       for(let offset=0;offset<pixels.length;offset+=4)total+=pixels[offset]
       return total
     }
     material.emissive.setRGB(0,0,0)
     const cold=redLight()
     material.emissive.setRGB(1.32,0.16,0.048)
     const hot=redLight()
     material.emissive.copy(saved)
     if(cold!==0||hot<3000)throw Error(name+' incorrect rotor glow at caliper '+cold+'/'+hot)
     casting.add(new AmbientLight(0xffffff,3))
     const deposition=caliper.material.userData.brakeDust
     const original=deposition.value
     deposition.value=0
     redLight()
     const clear=pixels.slice()
     deposition.value=1
     redLight()
     let changed=0
     for(let offset=0;offset<pixels.length;offset+=4)if(Math.abs(clear[offset]-pixels[offset])>=2)changed++
     if(changed<50)throw Error(name+' missing caliper dust response '+changed)
     deposition.value=0
     redLight()
     if(clear.some((value,index)=>value!==pixels[index]))throw Error(name+' residual caliper dust')
     deposition.value=original
     const barrel=new Scene(),rim=new Group(),axis=material.userData.rotorSpan.value.y
     for(const part of axle.children)if(part.material?.userData.rimDamage)rim.add(part.clone())
     barrel.add(rim)
     const view=new OrthographicCamera(-0.028,0.028,0.028,-0.028,0.03,1)
     view.position.set(axis,0,0)
     function reflected(direction,rotation,glow){
       material.emissive.setRGB(glow,0,0)
       rim.rotation.x=rotation
       view.lookAt(axis,0,direction)
       renderer.render(barrel,view)
       gl.readPixels(0,0,96,96,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
       let total=0
       for(let pixel=0;pixel<pixels.length;pixel+=4)total+=pixels[pixel]
       return total/(96*96)
     }
     const dim=reflected(forward,0,1.32),bright=reflected(-forward,0,1.32)
     const rotated=reflected(forward,Math.PI/2,1.32),cool=reflected(-forward,0,0)
     material.emissive.copy(saved)
     if(cool!==0||dim>=bright*0.73||bright<13||Math.abs(dim-rotated)>2)throw Error(name+' misplaced glow inside rim '+[cool,bright,dim,rotated])
     hotFinishes.add(finish)
   }
   function measureScrapes(axle,damage,radius,face,name){
     const stage=new Scene(),probe=new Group(),extent=radius*1.05
     const lens=new OrthographicCamera(-extent,extent,extent,-extent,0.05,3)
     lens.position.set(1,0,0);lens.lookAt(0,0,0)
     for(const mesh of axle.children)if(mesh.material?.userData.rimDamage)probe.add(mesh.clone())
     stage.add(probe,new AmbientLight(0xffffff,4))
     function draw(level){
       damage.value=level
       renderer.render(stage,lens)
       gl.readPixels(0,0,96,96,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
       return pixels.slice()
     }
     function offset(angle){
       probe.rotation.x=angle
       const clean=draw(0),worn=draw(1),repaired=draw(0)
       if(!clean.every((channel,index)=>channel===repaired[index]))throw Error(name+' wheel damage did not clear')
       let count=0,lateral=0,vertical=0
       for(let index=0;index<clean.length;index+=4){
         if(Math.abs(worn[index]-clean[index])<4)continue
         const column=index/4%96-47.5,row=Math.floor(index/384)-47.5
         if(Math.hypot(column,row)*1.05/48<0.65)throw Error(name+' rim damage covers wheel center')
         count++;lateral+=column;vertical+=row
       }
       if(count<30)throw Error(name+' missing visible rim damage')
       return [lateral/count,vertical/count]
     }
     const [left,up]=offset(0),[right,down]=offset(Math.PI)
     if(Math.hypot(left,up)<9||Math.hypot(left+right,up+down)>2)throw Error(name+' rim damage did not follow axle rotation')
     const dirt=probe.children[0].material.userData.dirt
     const bare=draw(0)
     dirt.value=1
     const muddy=draw(0)
     dirt.value=0
     const washed=draw(0)
     if(!bare.every((value,index)=>value===washed[index]))throw Error(name+' residual mud after cleaning')
     let stains=0
     for(let index=0;index<bare.length;index+=4){
       if(Math.abs(bare[index]-muddy[index])<5)continue
       const column=index/4%96-47.5,row=Math.floor(index/384)-47.5
       if(Math.hypot(column,row)*1.05/48<0.25)throw Error(name+' mud covered protected wheel center')
       stains++
     }
     if(stains<60)throw Error(name+' missing mud on wheel rim')
     probe.rotation.x=-Math.atan2(0.6,0.8)
     probe.position.y=-radius
     lens.far=1-face+0.018
     lens.zoom=extent/0.012
     lens.updateProjectionMatrix()
     function lip(level){
       const detail=draw(level)
       let outer=0
       for(let column=44;column<52;column++){
         let row=95
         while(row>=0&&!detail[4*(row*96+column)+3])row--
         if(row<0||row===95)throw Error(name+' missing wheel lip sample')
         outer+=row
       }
       return outer/8*0.25
     }
     const intact=lip(0),scuffed=lip(0.18),bent=lip(1),repaired=lip(0)
     if(scuffed!==intact||repaired!==intact||Math.abs(intact-bent-3)>0.35)throw Error(name+' incorrect wheel lip deflection '+(intact-bent)+' mm')
   }
   ${measureLugs.toString()}
   function measureHardware(axle,id,side,face,name){
     if([24,26,33,60,61].includes(id)){
       const recessed=id===24||id===26
       const offset=id===24?-0.002:id===26?-0.004:0.002
       const teeth=new Set()
       let sleeve=0,groove=0
       for(const part of axle.children){
         if(!part.isMesh)continue
         const {position,normal}=part.geometry.attributes
         for(let point=0;point<position.count;point++){
           const rise=position.getX(point)*side-face-offset
           const up=position.getY(point),south=position.getZ(point),radius=Math.hypot(up,south)
           if(Math.abs(rise-0.0008)<0.00001&&Math.abs(radius-0.0389)<0.00001)teeth.add(Math.floor(Math.atan2(south,up)*6/Math.PI))
           if(Math.abs(rise-(recessed?0.0024:0.002))<0.00001&&Math.abs(radius-(recessed?0.0216:0.0218))<0.00001)sleeve++
           if(Math.abs(rise-0.00256)<0.00001&&Math.abs(radius-0.02955)<0.00001&&normal.getX(point)*side>0.999)groove++
         }
       }
       if(teeth.size!==12||sleeve!==(recessed?49:97)||groove!==96)throw Error(name+' incorrect central lock geometry '+[teeth.size,sleeve,groove])
     }
     measureLugs(axle,id,side,face,name)
   }
   function measureFittings(wheel,front,rim,side,face,name,id){
     const {position,fitting}=wheel.geometry.attributes
     if(!wheel.material.userData.fittings||!fitting||fitting.count!==position.count||!wheel.customDepthMaterial)throw Error(name+' missing rotating fittings')
     let weights=0,cap=0,rubber=0,stripe=0
     const blades=new Set(),inserts=new Map()
     const center=new Vector3(),edge=new Vector3()
     for(let index=0;index<position.count;index++){
       const kind=fitting.getX(index)
       if(!kind)continue
       const inset=face-position.getX(index)*side
       const radial=Math.hypot(position.getY(index),position.getZ(index))
       if(kind===3){
         if(inset<0.02999||inset>0.04201||radial<rim-0.02061||radial>rim-0.01749)throw Error(name+' displaced balance weight')
         weights++
       }
       if(kind===1&&inset<0.025&&radial>rim-0.034)rubber++
       if(kind===7&&id===34){
         if(inset<0.00499||inset>0.00901||radial>0.02601)throw Error(name+' displaced yellow center cap')
       }else if(kind===7&&id!==29&&id!==35&&id!==46&&id!==48&&id!==52&&id!==53){
         if(inset<0.00349||inset>0.00441||radial<rim-0.00901||radial>rim-0.00559)throw Error(name+' displaced lip stripe')
         stripe++
       }
       if(kind===6){
         if(inset<0.01599||inset>0.03601||radial<0.07199||radial>0.1893)throw Error(name+' displaced carbon insert '+inset+' '+radial)
         const arm=Math.round(Math.atan2(position.getZ(index),position.getY(index))*2.5/Math.PI)
         inserts.set(arm,(inserts.get(arm)??0)+1)
       }
       if(kind===5){
         if(inset<0.00799||inset>0.01941||radial<0.14799||radial>rim-0.01499)throw Error(name+' displaced wheel blade '+inset+' '+radial)
         const angle=Math.atan2(position.getZ(index),position.getY(index))
         const arm=Math.floor((angle+0.03)*5/Math.PI)
         blades.add((arm+10)%10)
         if(angle-arm*Math.PI/5<0.041&&inset<0.009)throw Error(name+' exposed wheel blade root')
       }
       if(kind===2&&Math.abs(inset-0.0015)<0.00001){
         if(cap===0)edge.fromBufferAttribute(position,index)
         if(cap===17)center.fromBufferAttribute(position,index)
         cap++
       }
     }
     if(weights!==(front?2:3)*35||!rubber||cap!==35)throw Error(name+' missing valve or balance weight')
     if(blades.size!==(id===24?10:0))throw Error(name+' unexpected wheel blade count')
     if(stripe!==(id===47?516:0))throw Error(name+' incorrect lip stripe')
     if(inserts.size!==(id===50?5:0)||[...inserts.values()].some(count=>count!==64))throw Error(name+' incorrect carbon inserts')
     if(Math.abs(Math.hypot(center.y,center.z)-rim+0.022)>0.00001||Math.abs(edge.distanceTo(center)-0.0038)>0.00001)throw Error(name+' incorrect valve position')
     if(id===42)for(let bolt=0;bolt<12;bolt++){
       const angle=(bolt+0.5)*Math.PI/6,seat=rim-0.021
       const separation=Math.hypot(center.y-seat*Math.cos(angle),center.z-seat*Math.sin(angle))
       if(separation<0.0168)throw Error(name+' insufficient rim fastener clearance '+separation)
     }
     const witness=wheel.material.userData.witness?.value
     if(witness){
       const angle=Math.PI/2-side*witness.z*2*Math.PI
       if(Math.abs(Math.cos(angle)-witness.x)>0.00001||Math.abs(Math.sin(angle)-witness.y)>0.00001)throw Error(name+' tyre witness inverted')
       if(Math.hypot(center.y-witness.x*(rim-0.022),center.z-witness.y*(rim-0.022))>0.00001)throw Error(name+' valve witness misaligned')
     }
   }
   const reflections={stationary:0,rolling:0,samples:0}
   function measureDroplets(record,name){
     const {pivot,axle}=record
     const wheel=axle.children.find(mesh=>mesh.material?.name==='wheel-alloy').clone()
     const original=wheel.material,probe=original.clone()
     probe.onBeforeCompile=shader=>{
       original.onBeforeCompile(shader)
       shader.fragmentShader=shader.fragmentShader.replace('#include <dithering_fragment>','gl_FragColor=vec4(droplets,length(beadSlope),abs(cutterSlope)*16.,1.);')
     }
     probe.customProgramCacheKey=()=> 'wheel-check-droplets'
     wheel.material=probe
     const stage=new Scene(),lens=new OrthographicCamera(-0.033,0.033,0.033,-0.033,0.05,3)
     lens.position.set(1,0.138,0);lens.lookAt(0,0.138,0)
     stage.add(wheel)
     function sample(water,rimSpeed){
       pivot.userData.updateWheel({water,rimSpeed})
       renderer.render(stage,lens)
       gl.readPixels(0,0,96,96,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
       let visible=0
       for(let offset=0;offset<pixels.length;offset+=4)if(pixels[offset]>20&&pixels[offset+1]>5)visible++
       return visible
     }
     const dry=sample(0,0),wet=sample(0.86,0),spinning=sample(0.86,26),fast=sample(0.86,88),cleared=sample(0,0)
     if(name==='458 Italia'){
       function machining(zoom){
         lens.zoom=zoom;lens.updateProjectionMatrix()
         sample(0,0)
         let visible=0
         for(let offset=2;offset<pixels.length;offset+=4)if(pixels[offset]>5)visible++
         return visible
       }
       if(machining(2)<600||machining(0.3))throw Error(name+' incorrect machined finish distance')
     }
     probe.dispose()
     if(dry||fast||cleared||wet<6||spinning<2)throw Error(name+' incorrect alloy water '+[dry,wet,spinning,fast,cleared])
   }
   function measurePowder(record,name){
     const {pivot,axle}=record
     const wheel=axle.children.find(mesh=>mesh.material?.name==='wheel-alloy').clone()
     const stage=new Scene(),key=new DirectionalLight(0xffede3,4)
     const lens=new OrthographicCamera(-0.3,0.3,0.3,-0.3,0.05,3)
     key.position.set(1,1,1)
     lens.position.set(1,0.22,-0.71);lens.lookAt(0,0,0)
     stage.add(new AmbientLight(0xffffff,1.1),key,wheel)
     function sample(brakeDust){
       pivot.userData.updateWheel({brakeDust})
       renderer.render(stage,lens)
       gl.readPixels(0,0,96,96,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
       return pixels.slice()
     }
     const clean=sample(0),coated=sample(0.92),reset=sample(0)
     let count=0,changed=0
     for(let offset=0;offset<clean.length;offset+=4){
       if(clean[offset+3]!==coated[offset+3]||clean[offset]!==reset[offset])throw Error(name+' brake dust altered geometry or failed to reset')
       if(clean[offset+3])count++
       if(Math.abs(clean[offset]-coated[offset])>=3)changed++
     }
     if(count<200||changed<count*0.27)throw Error(name+' insufficient brake dust coverage '+changed+'/'+count)
   }
   function measureHighlights(record,name){
     const {pivot,axle,tyreMeshes}=record
     const wheel=axle.children.find(mesh=>mesh.material?.name==='wheel-alloy').clone()
     const exposure=tyreMeshes[0].material.userData.spokeSweep
     const stage=new Scene(),key=new DirectionalLight(0xffffff,3)
     const lens=new OrthographicCamera(-0.066,0.066,0.066,-0.066,0.05,3)
     key.position.set(1,0.2,1.1)
     lens.position.set(1,0.144,0);lens.lookAt(0,0.144,0)
     stage.add(key,wheel)
     const previous=new Uint8Array(pixels.length)
     const series=speed=>{
       pivot.userData.updateWheel({rimSpeed:speed})
       let delta=0
       for(let step=0;step<9;step++){
         wheel.rotation.x=step*0.023
         renderer.render(stage,lens)
         gl.readPixels(0,0,96,96,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
         if(step)for(let index=0;index<pixels.length;index+=4){
           if(previous[index+3]&&pixels[index+3])delta+=(previous[index]-pixels[index])**2
         }
         previous.set(pixels)
       }
       return delta
     }
     const stationary=series(0),rolling=series(86)
     const forward=exposure.value
     pivot.userData.updateWheel({rimSpeed:-86})
     if(!forward||exposure.value!==forward||stationary<=0||rolling<=0)throw Error(name+' invalid spoke response')
     pivot.userData.updateWheel()
     if(exposure.value)throw Error(name+' residual spoke motion')
     reflections.stationary+=stationary
     reflections.rolling+=rolling
     reflections.samples++
   }
   const {measureSpokes,measureF1Lock,measureClearance}=(${rimMeasurements.toString()})({Vector3,Raycaster})
   function measureCarbonDisc(axle,fit,side,name){
     const {rows,columns,spacing,center}=fit.vents
     if(rows*columns!==432||fit.rotor!==0.19||fit.thickness!==0.038)throw Error(name+' incorrect Hypercar brake package')
     const metal=axle.children.find(mesh=>mesh.material?.name==='wheel-brake')
     const passage=axle.children.find(mesh=>mesh.material?.userData.ventGlow)
     if(passage?.material.userData.ventGlow!==metal.material.emissive)throw Error(name+' disconnected carbon vent heat')
     const stage=new Scene(),lens=new OrthographicCamera(-0.006,0.006,0.006,-0.006,0.05,3)
     stage.add(passage.clone())
     const target=new Vector3(side*center,fit.rotor*Math.cos(Math.PI/columns),fit.rotor*Math.sin(Math.PI/columns))
     lens.position.set(0.52*side,1,0).add(target)
     lens.lookAt(target)
     const original=metal.material.emissive.clone()
     function channelLight(heat){
       metal.material.emissive.setRGB(heat,0,0)
       renderer.render(stage,lens)
       gl.readPixels(0,0,96,96,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
       let red=0
       for(let pixel=0;pixel<pixels.length;pixel+=4)red+=pixels[pixel]
       return red
     }
     const cold=channelLight(0),glowing=channelLight(1),cooled=channelLight(0)
     metal.material.emissive.copy(original)
     if(cold!==0||glowing<5000||cooled!==0)throw Error(name+' incorrect carbon vent lighting '+[cold,glowing,cooled])
     const ray=new Raycaster(),scale=new Vector3().setFromMatrixScale(axle.matrixWorld).y
     ray.far=scale*0.012
     for(let row=0;row<rows;row++){
       const angle=(columns*row/rows+0.5)*Math.PI*2/columns
       const up=Math.cos(angle),south=Math.sin(angle)
       const toward=new Vector3(0,-up,-south).transformDirection(axle.matrixWorld)
       function blocked(offset){
         const start=new Vector3(side*(center+spacing*(row-1)+offset),up*0.191,south*0.191).applyMatrix4(axle.matrixWorld)
         ray.set(start,toward)
         return ray.intersectObject(metal,false).length>0
       }
       if(blocked(0)||!blocked(0.0034))throw Error(name+' incorrect Hypercar disc opening')
     }
   }
   function measureRecess(metal,fit,side,name){
     const stage=new Scene(),probe=metal.clone(),hub=new Group()
     const lens=new OrthographicCamera(-0.007,0.007,0.007,-0.007,0.05,3)
     const {slotted,dimpled}=fit.machining
     const through=!slotted&&!dimpled
     const up=slotted?fit.rotor*0.77:0
     const south=slotted?0:fit.rotor-0.011
     lens.position.set(side,up,south);lens.lookAt(0,up,south)
     hub.add(probe);stage.add(hub,new AmbientLight(0xffffff,3))
     const glow=probe.material.emissive,original=glow.clone()
     for(const heat of [0,0.8]){
       glow.setRGB(heat,0,0)
       renderer.render(stage,lens)
       gl.readPixels(0,0,96,96,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
       let center=0,face=0
       for(let row=45;row<51;row++)for(let column=45;column<51;column++){
         const pixel=4*(96*row+column),outer=pixel+4*36*(slotted?1:96)
         if(Boolean(pixels[pixel+3])===through||!pixels[outer+3])throw Error(name+' incorrect opening on brake face')
         center+=pixels[pixel];face+=pixels[outer]
       }
       if((!through&&center<=0)||center>=face*0.84)throw Error(name+' incorrect machining shade '+[heat,center,face])
     }
     glow.copy(original)
     const surface=probe.material,depth=surface.clone()
     depth.onBeforeCompile=shader=>{
       surface.onBeforeCompile(shader)
       shader.fragmentShader=shader.fragmentShader.replace('#include <dithering_fragment>','gl_FragColor=vec4(cutDepth,0.,0.,1.);')
     }
     probe.material=depth
     for(const direction of [1,-1]){
       lens.position.set(direction*side,up,south);lens.lookAt(0,up,south)
       renderer.render(stage,lens)
       gl.readPixels(0,0,96,96,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
       const center=4*(48*96+48)
       if(through){
         if(pixels[center+3])throw Error(name+' blocked through bore '+direction)
       }else if(!pixels[center+3]||Math.abs(pixels[center]-(direction>0?255:0))>2)throw Error(name+' incorrect cavity depth on rotor face '+direction)
     }
     depth.dispose()
   }
   function measureDisc(axle,fit,side,name){
     const {plane,slotted,dimpled,pairedSlots}=fit.machining
     const metal=axle.children.find(mesh=>mesh.material?.name==='wheel-brake')
     measureRecess(metal,fit,side,name)
     const ray=new Raycaster(),toward=new Vector3(-side,0,0).transformDirection(axle.matrixWorld)
     const scale=new Vector3().setFromMatrixScale(axle.matrixWorld).x
     const count=pairedSlots?2*pairedSlots:4
     for(let ring=0;ring<count;ring++){
       const angle=slotted?ring*2*Math.PI/count:(ring*5+ring*0.18)*Math.PI/14
       const inside=pairedSlots&&ring%2
       const distance=slotted?fit.rotor*0.77:fit.rotor-0.011-ring*fit.rotor*0.115
       const up=slotted?Math.cos(angle)*distance:Math.sin(angle)*distance
       const south=slotted?Math.sin(angle)*distance:Math.cos(angle)*distance
       const tilt=slotted?angle+0.37+Math.PI/2:0
       function hit(offset,back=inside){
         const start=new Vector3(side*(back?plane-fit.thickness-0.001:plane+0.001),up+Math.cos(tilt)*offset,south+Math.sin(tilt)*offset).applyMatrix4(axle.matrixWorld)
         ray.set(start,back?toward.clone().negate():toward)
         const result=!pairedSlots&&(slotted||dimpled)?ray.intersectObjects(axle.children,true)[0]:ray.intersectObject(metal,false)[0]
         return result?result.distance/scale-0.001:Infinity
       }
       if(slotted){
         if(pairedSlots&&Math.abs(hit(0,!inside))>0.00005)throw Error(name+' incorrect disc slot stagger')
         if(Math.abs(hit(0)-0.0016)>0.00005)throw Error(name+' incorrect brake slot depth')
         if(Math.abs(hit(0.0017)-0.0003)>0.00005)throw Error(name+' incorrect brake slot chamfer')
       }else{
         if(dimpled){
           if(Math.abs(hit(0)-0.0028)>0.00005)throw Error(name+' incorrect dimple depth')
           if(Math.abs(hit(0.00235)-0.00175)>0.00005)throw Error(name+' incorrect conical brake recess')
         }else{
           for(const offset of [-0.0002,0.0002])if(hit(offset)!==Infinity||hit(offset,true)!==Infinity)throw Error(name+' blocked through bore '+ring)
           if(Math.abs(hit(0.00385,true)-0.00035)>0.00005)throw Error(name+' incorrect rear brake chamfer')
         }
         if(Math.abs(hit(0.00385)-0.00035)>0.00005)throw Error(name+' incorrect brake chamfer')
       }
       if(Math.abs(hit(0.005))>0.00005)throw Error(name+' missing rotor face')
     }
   }
   const archSections=[]
   function measureCrown(rig,pivot,axle,tyreMeshes,wheel,rim,seatWidth){
     const {side,front,staticCamber,radius}=wheel
     const origin=pivot.position,local=new Vector3()
     let opening=Infinity,lip=-Infinity
     for(const mesh of rig.body.children){
       if(mesh.material!==rig.finish[1])continue
       const position=mesh.geometry.attributes.position
       for(let index=0;index<position.count;index++){
         local.fromBufferAttribute(position,index).applyMatrix4(mesh.matrixWorld).sub(origin)
         if(Math.abs(local.z)>0.001||local.y<=0||local.x*side<=0)continue
         if(local.y<opening-0.00001){opening=local.y;lip=-Infinity}
         if(Math.abs(local.y-opening)<0.00001)lip=Math.max(lip,side*local.x)
       }
     }
     const crownRise=front?0.008*0.61:0
     if(!Number.isFinite(lip)||Math.abs(opening-radius-0.037-crownRise)>0.001)throw Error('918 missing arch section '+[side,front,opening,lip])
     const sine=Math.sin(staticCamber),cosine=Math.cos(staticCamber)
     let alloy=-Infinity,tyre=-Infinity,flange=-Infinity,top=-Infinity
     const alloyMeshes=axle.children.filter(mesh=>mesh.material?.name==='wheel-alloy')
     for(const mesh of [...tyreMeshes,...alloyMeshes]){
       const rubber=tyreMeshes.includes(mesh)
       const intoAxle=axle.matrixWorld.clone().invert().multiply(mesh.matrixWorld)
       const position=mesh.geometry.attributes.position
       for(let index=0;index<position.count;index++){
         local.fromBufferAttribute(position,index).applyMatrix4(intoAxle)
         const east=side*local.x,distance=Math.hypot(local.y,local.z)
         const out=east*cosine+distance*sine
         if(rubber){
           top=Math.max(top,distance*cosine-east*sine)
           tyre=Math.max(tyre,out)
         }else if(distance>=rim-0.017){
           flange=Math.max(flange,east-seatWidth/2)
           alloy=Math.max(alloy,out)
         }
       }
     }
     const mm=value=>+(value*1000).toFixed(2)
     const section={front,side,staticDeg:+(staticCamber*180/Math.PI).toFixed(2),flangeMM:mm(flange),lipMM:mm(lip),rimInsetMM:mm(lip-alloy),tyreInsetMM:mm(lip-tyre),verticalMM:mm(opening-top)}
     if(!(flange>0&&flange<=0.012&&alloy<lip&&tyre<lip&&top<opening&&top>=radius-0.001))throw Error('918 arch clearance '+JSON.stringify(section))
     archSections.push(section)
   }
   const results=[]
   const rotating={bytes:0,expanded:0,triangles:0}
   const profiles={unique:0,duplicated:0,vehicles:0}
   let caliperBuffers=0,expandedBuffers=0
   for(const car of cars){
     const id=car.id,formula=[1,2,4].includes(id)
     const rainCanvases=new Set()
     if(!car.wheels)throw Error('Missing wheel fitment for '+id)
     const rig=vehicle(car,car.color)
     const setup=id===29?chassis(car,false):null
     rig.root.updateMatrixWorld(true)
     const pivots=[]
     rig.root.traverse(node=>{if(node.userData.updateWheel)pivots.push(node)})
     if(pivots.length!==4)throw Error(car.name+' expected four suspension pivots, found '+pivots.length)
     let coverTexture,coverReleases=0
     const records=pivots.map(pivot=>{
       const axle=pivot.children.find(child=>child.isGroup)
       if(!axle)throw Error(car.name+' missing rotating axle group')
       const mounted=new Set()
       for(const mesh of axle.children){
         if(!mesh.isMesh)continue
         const {geometry,material}=mesh
         if(mounted.has(material))throw Error(car.name+' axle material repeated after batching')
         mounted.add(material)
         const count=geometry.index?.count??geometry.attributes.position.count
         if(!count||count%3)throw Error(car.name+' incomplete wheel triangles')
         if(geometry.index){
           for(const vertex of geometry.index.array)if(vertex>=geometry.attributes.position.count)throw Error(car.name+' invalid wheel index')
           rotating.bytes+=geometry.index.array.byteLength
         }
         rotating.triangles+=count/3
         for(const attribute of Object.values(geometry.attributes)){
           rotating.bytes+=attribute.array.byteLength
           rotating.expanded+=count*attribute.itemSize*attribute.array.BYTES_PER_ELEMENT
         }
       }
       const front=pivot.position.z<0,side=pivot.position.x<0?-1:1
       const wheelIndex=(front?0:2)+(side>0?1:0)
       if(car.id===31)measureF1Lock(axle,front,side,car.name)
       const [track,depth,radius]=car.wheels[front?0:1]
       if(!Math.sign(pivot.position.x)||track>=car.width)throw Error(car.name+' invalid left/right wheel placement')
       const tyreMeshes=[]
       axle.traverse(node=>{
         if(!node.isMesh)return
         const materials=Array.isArray(node.material)?node.material:[node.material]
         if(materials.some(material=>material.userData?.deformation))tyreMeshes.push(node)
       })
       if(!tyreMeshes.length)throw Error(car.name+' tyre geometry missing from axle')
       const seat=seatSpecs[id]
       const seatWidth=seat?seat[front?0:1]*0.0254:0
       const rim=seat?(front?seat[2]:seat[3]??seat[2])*0.0127:0
       let radial=0,vertices=0,halfWidth=0,periodTread=0
       let seatInside=Infinity,seatOutside=-Infinity,wallInside=Infinity,wallOutside=-Infinity
       const grooveEdges=[],grooveDepth=tyreMeshes[0].material.userData.deflection.grooveDepth
       const wearCandidates=[]
       axle.updateMatrixWorld(true)
       const axleInverse=axle.matrixWorld.clone().invert(),local=new Vector3()
       if(formula)measureFormula(axle,id,front,depth,radius,axleInverse)
       measureHardware(axle,id,side,seatWidth?seatWidth/2+0.01:depth/2,car.name)
       if(side>0)measureSpokes(axle,id,side,car.name)
       for(const mesh of tyreMeshes){
         const position=mesh.geometry.getAttribute('position')
         if(!position)throw Error(car.name+' tyre has no vertices')
         mesh.updateMatrixWorld(true)
         const intoAxle=axleInverse.clone().multiply(mesh.matrixWorld)
         for(let point=0;point<position.count;point++){
           local.fromBufferAttribute(position,point).applyMatrix4(intoAxle)
           const east=local.x,up=local.y,south=local.z
           if(!Number.isFinite(east+up+south))throw Error(car.name+' tyre has invalid vertices')
           const distance=Math.hypot(up,south)
           if(id===3&&Math.abs(distance-radius+0.002)<0.00001)periodTread=Math.max(periodTread,2*Math.abs(east))
           if(grooveDepth&&Math.abs(radius-distance-grooveDepth)<0.0001&&Math.abs(east)<depth*0.315&&!grooveEdges.some(edge=>Math.abs(edge-east)<0.00005))grooveEdges.push(east)
           if(grooveDepth&&Math.abs(radius-distance-grooveDepth+0.0016)<0.0001&&Math.abs(east)<depth*0.315)wearCandidates.push(east)
           radial=Math.max(radial,distance);vertices++
           halfWidth=Math.max(halfWidth,Math.abs(east))
           if(seatWidth&&Math.abs(distance-(rim-0.004))<0.0001){
             seatInside=Math.min(seatInside,east);seatOutside=Math.max(seatOutside,east)
           }
           if(seatWidth&&Math.abs(distance-(rim+radius)/2)<0.0001){
             wallInside=Math.min(wallInside,east);wallOutside=Math.max(wallOutside,east)
           }
         }
       }
       if(grooveDepth){
         if(wheelIndex===1){
           const canvas=tyreMeshes[0].material.map.image
           for(const mark of [0,1024]){
             const pixels=canvas.getContext('2d').getImageData(mark+396,459,74,12).data
             let raised=0
             for(let offset=0;offset<pixels.length;offset+=4)if(pixels[offset]>=42)raised++
             if(raised<42)throw Error(car.name+' unreadable moulded sidewall label')
           }
         }
         const trackDay=[23,24,25,26,27,28,29,30,33,42,43,47,48,53,60,61].includes(id)
         const broadChannels=[34,38,52].includes(id)
         if(tyreMeshes[0].material.userData.wallFlex.value!==(id===35||id===36?0.58:1))throw Error(car.name+' incorrect run-flat casing')
         const asphaltRA=id===40||id===41
         const expectedDepth=[24,25,33,47,48].includes(id)?0.0045:trackDay||asphaltRA?0.0053:id===58?0.007144:0.007
         if(grooveEdges.length!==(id===31?10:asphaltRA?4:trackDay||broadChannels||id===36&&front?6:8)||grooveDepth!==expectedDepth)throw Error(car.name+' incorrect tread pattern')
         if(broadChannels){
           const edges=grooveEdges.sort((first,second)=>first-second)
           for(let index=0;index<edges.length;index+=2)if(Math.abs(edges[index+1]-edges[index]-0.009)>0.00005)throw Error(car.name+' incorrect drainage width')
         }
         const sizes={
           41:['235/40 R18'],42:['255/50 R16 89W'],43:['235/40 R17 80W'],
           24:['285/35 ZR19','335/30 ZR20'],25:['245/35 ZR20 (93Y)','315/30 ZR20 (104Y)'],
           27:['285/30 ZR20 (99Y) BG2','355/25 ZR21 (107Y) BG2'],
           23:['265/35 ZR20 (99Y)','325/30 ZR21 (108Y)'],26:['265/35 ZR20 (99Y)','325/30 ZR21 (108Y)'],
           28:['265/30 ZR19 (93Y)','345/30 ZR20 (106Y)'],29:['265/35 ZR20 (95Y)','325/30 ZR21 (104Y)'],
           30:['255/30 ZR20 (92Y)','355/25 ZR21 (107Y)'],
           31:['P235/45 ZR17','P315/45 ZR17'],33:['275/35 ZR20 (102Y)','335/30 ZR21 (109Y)'],34:['235/35 ZR20 (88Y)','295/35 ZR20 (105Y) XL F'],
           35:['265/35 ZRF20 (99Y) XL','345/30 ZRF21 (111Y) XL'],
           36:['255/40 ZRF20 101Y','285/35 ZRF20 104Y'],
           37:['255/35 ZR19 (96Y) ★','275/35 ZR19 (100Y) ★'],38:['215/40 R17 83Y','255/40 R17 94Y'],39:['205/45 R17 84W'],
           40:['235/40 R18'],44:['275/35 R19 (100Y) ★','285/30 R20 (99Y) ★'],45:['285/30 ZR22 (101Y) XL AO'],
           46:['275/35 ZR19 (100Y) TPC','305/30 ZR19 (102Y) TPC'],47:['265/35 ZR21','305/30 ZR21'],48:['265/35 ZR21 (101Y) XL NF0','305/30 ZR21 (104Y) XL NF0'],
           49:['265/35 R21 (101Y) T1','295/30 R21 (102Y) T1'],51:['275/35 ZR21 103Y XL HN PNCS'],
           54:['285/40 R23 111Y XL ACOUSTIC ROV','305/35 R23 114Y XL ACOUSTIC ROV'],
           55:['265/30 ZR19 (93Y) DT1'],56:['235/35 R19 91Y +'],57:['215/40 R18 89Y ★'],58:['185/55 R16 83H'],59:['225/40 R18 88V M+S']
         }[id]
         const cup2=[23,26,27,29,60,61].includes(id),cup2r=id===24||id===33
         const pilot4s=[32,44,46,49,55].includes(id)
         const racePattern=pilot4s?'MICHELIN   PILOT SPORT 4S':cup2?'MICHELIN   PILOT SPORT CUP 2':cup2r?'MICHELIN   PILOT SPORT CUP 2 R':{
           31:'GOODYEAR   EAGLE F1',
           42:'PIRELLI   P7 CORSA CLASSIC D5',43:'PIRELLI   P7 CORSA CLASSIC D5',
           25:'PIRELLI   P ZERO TROFEO R',28:'PIRELLI   P ZERO CORSA',34:'PIRELLI   P ZERO',35:'BRIDGESTONE   POTENZA SPORT',
           36:'DUNLOP   SP SPORT MAXX GT600 DSST CTT',37:'MICHELIN   PILOT SUPER SPORT',38:'BRIDGESTONE   POTENZA RE070',
           39:'BRIDGESTONE   POTENZA S001',40:'PIRELLI   P ZERO RA',41:'PIRELLI   P ZERO RA',47:'PIRELLI   P ZERO TROFEO RS',48:'PIRELLI   P ZERO TROFEO RS ELECT',51:'PIRELLI   P ZERO PZ4 ELECT',
           54:'MICHELIN   PILOT SPORT ALL SEASON 4',56:'BRIDGESTONE   POTENZA S005',57:'PIRELLI   CINTURATO P7',58:'FIRESTONE   FR740',59:'DUNLOP   SP SPORT 5000'
         }[id]
         if(racePattern&&tyreMeshes[0].material.map.userData.treadCompound!==racePattern)throw Error(car.name+' incorrect factory tyre compound '+tyreMeshes[0].material.map.userData.treadCompound)
         if(racePattern&&(wheelIndex===1||wheelIndex===3)){
           const canvas=tyreMeshes[0].material.map.image
           if(racePattern.startsWith('MICHELIN'))for(const start of [0,1024]){
             const pixels=canvas.getContext('2d').getImageData(start+637,455,198,20).data
             let stamp=0,backing=0
             for(let offset=0;offset<pixels.length;offset+=4){
               if(pixels[offset]>=42)stamp++
               else if(pixels[offset]<16)backing++
             }
             if(stamp<300||backing<600)throw Error(car.name+' missing sidewall stamp '+[stamp,backing])
           }
           const outer=pilot4s?64:cup2?44:cup2r?36:{25:24,28:40,34:54,35:120,36:front?32:52,37:56,38:24,39:60,47:24,48:24,51:64,56:60,57:136,58:144,59:128}[id]
           const rows=asphaltRA?[[82,56],[184,56],[295,56],[372,56]]:
             id===31?[[82,104],[164,52],[201,52],[238,52],[299,104],[409,104]]:
             id===42||id===43?[[82,48],[145,48],[213,48],[258,48],[313,48],[374,48],[409,0]]:
             id===54?[[82,216],[233,216],[418,72]]:[[409,outer]]
           if(id===35)rows.push([82,60],[382,60])
           if(id===39)rows.push([82,60],[153,30],[301,30])
           if(id===56)rows.push([82,60],[170,60],[238,60],[301,60])
           if(id===57)rows.push([82,136],[163,136],[220,68],[322,68])
           if(id===58)rows.push([71,144],[191,144],[227,144],[284,144])
           if(id===59)rows.push([82,128],[238,128],[382,128])
           if(pilot4s)rows.push([82,64])
           if(cup2||cup2r)rows.push([82,72])
           if(id===51)rows.push([381,32])
           for(const [row,expected] of rows){
             const pixels=canvas.getContext('2d').getImageData(0,row,canvas.width,1).data
             let cuts=0
             if(asphaltRA){
               for(let offset=0;offset<pixels.length;offset+=4){
                 if(pixels[offset]>=25)continue
                 let edge=true
                 for(let step=1;step<=8;step++)if(pixels[(offset+step*4)%pixels.length]<25)edge=false
                 if(edge)cuts++
               }
             }else for(let offset=0;offset<pixels.length;offset+=4)if(pixels[offset]<20&&pixels[(offset+4)%pixels.length]>=20)cuts++
             if(cuts!==expected)throw Error(car.name+' incorrect shoulder cuts at row '+row+' '+cuts)
           }
         }
         if(sizes&&tyreMeshes[0].material.map.name.replaceAll('  ',' ')!==(front?sizes[0]:sizes[1]??sizes[0]))throw Error(car.name+' incorrect sidewall service description')
         if(id===38&&track!==(front?1.51:1.54))throw Error(car.name+' incorrect NSX-R track')
         if(id===33&&Math.abs(radial-(front?0.35025:0.3672))>0.00005)throw Error(car.name+' incorrect Cup 2 R nominal radius')
         if(id===27){
           const nominalRadius=front?0.3395:0.35545
           if(Math.abs(radial-nominalRadius)>0.00005||Math.abs(radius-nominalRadius)>0.00005||depth!==(front?0.285:0.355))throw Error(car.name+' incorrect Cup 2 BG2 tyre dimensions')
         }
         const trofeoRS=[-0.548,-0.179,0.175]
         const centers=pilot4s?[-0.497,-0.152,0.159,0.448]:cup2?[-0.485,-0.157,0.173]:cup2r?[-0.482,-0.155,0.129]:{
           31:[-0.39,-0.215,-0.046,0.125,0.495],
           42:[-0.555,-0.026,0.502],43:[-0.555,-0.026,0.502],
           25:[-0.55,-0.195,0.204],28:[-0.546,-0.164,0.277],34:[-0.55,-0.143,0.265],35:[-0.528,-0.203,0.128,0.436],
           36:front?[-0.54,-0.183,0.158]:[-0.556,-0.228,0.072,0.347],37:[-0.471,-0.153,0.158,0.425],38:[-0.525,-0.165,0.184],
           39:[-0.508,-0.211,0.093,0.394],40:[-0.476,0.041],41:[-0.476,0.041],45:[-0.56,-0.21,0.128,0.473],47:trofeoRS,48:trofeoRS,51:[-0.493,-0.182,0.15,0.449],
           54:[-0.439,-0.133,0.164,0.45],56:[-0.443,-0.152,0.14,0.445],57:[-0.515,-0.191,0.155,0.468],58:[-0.473,-0.149,0.149,0.473],59:[-0.469,-0.121,0.121,0.469]
         }[id]
         const widths=pilot4s?[0.0075,0.008,0.0055,0.0025]:cup2?[0.0055,0.006,0.005]:cup2r?[0.007,0.007,0.0025]:{
           31:[0.007,0.006,0.006,0.0055,0.0045],
           42:[0.0085,0.0045,0.0035],43:[0.0085,0.0045,0.0035],
           35:[0.008,0.009,0.009,0.0075],37:[0.009,0.01,0.008,0.0025],39:[0.003,0.008,0.008,0.007],40:[0.0055,0.0055],41:[0.0055,0.0055],51:[0.0096,0.01,0.009,0.004],
           54:[0.01,0.0095,0.0085,0.0075],56:[0.009,0.009,0.008,0.009],57:[0.005,0.008,0.009,0.004],58:[0.0055,0.0045,0.0045,0.0055],59:[0.005,0.0055,0.0055,0.005]
         }[id]
         if(centers){
           const edges=grooveEdges.map(value=>side*value).sort((first,second)=>first-second)
           for(const [index,ratio] of centers.entries()){
             const center=(edges[2*index]+edges[2*index+1])/2
             if(widths&&Math.abs(edges[2*index+1]-edges[2*index]-widths[index])>0.00005)throw Error(car.name+' incorrect groove width')
             if(Math.abs(center-ratio*depth/2)>0.00005)throw Error(car.name+' incorrect asymmetric groove position')
           }
         }
         // Shoulder cuts may share the radial height of a wear bar. Each bar spans both groove edges.
         const counts=grooveEdges.map(edge=>wearCandidates.filter(x=>Math.abs(edge-x)<.00005).length)
         const wearVertices=counts.reduce((a,b)=>a+b,0)
         if(counts.some(count=>count!==8*3)||wearVertices!==8*3*grooveEdges.length)throw Error(car.name+' wear indicator vertices '+wearVertices+' expected '+(8*3*grooveEdges.length)+' front '+front)
       }
       if(seatWidth){
         if(Math.abs(seatOutside-seatInside-seatWidth)>0.0005)throw Error(car.name+' incorrect bead width')
         if(Math.abs(wallOutside-wallInside-depth)>0.0005)throw Error(car.name+' incorrect mid-sidewall width')
         const extension=(track+seatWidth+0.02-car.width)/2
         if(id===3||id===5){
           const axleTrack=id===3?[1.824,1.67]:[1.73,1.63]
           const supplier=id===3?'GOODYEAR   EAGLE':'GOODYEAR'
           if(track!==axleTrack[front?0:1]||tyreMeshes[0].material.map.userData.treadCompound!==supplier)throw Error(car.name+' incorrect period tyre fitment')
           if(id===3&&Math.abs(periodTread-(front?11.75:16.3)*0.0254)>0.00001)throw Error(car.name+' incorrect nominal tread width')
           if(track+depth>car.width+0.00001||depth>(id===3?18:21)*0.0254||id===3&&radius>0.3302)throw Error(car.name+' excessive period wheel dimensions')
         }else if(id===15){
           const clearance=((front?2.039:2.050)-track-seatWidth-0.02)/2
           if(track!==(front?1.679:1.669)||Math.abs(clearance-(front?0.01125:0.00905))>0.0001)throw Error(car.name+' unexpected GT3 R rim clearance')
         }else if(id===20){
           if(track!==(front?1.69:1.7)||radius!==0.355||depth!==0.33||Math.abs(pivot.position.z)!==2.817/2)throw Error(car.name+' incorrect GT-R GT3 2018 tyre placement')
           if(Math.abs(extension-(front?0.0021:0.0071))>0.0001)throw Error(car.name+' unexpected rim extension')
         }else if(id===29){
           const sidewall=(car.width-track-depth)/2
           if(track!==(front?1.664:1.612)||Math.abs(sidewall-(front?0.0055:0.0015))>0.0001)throw Error(car.name+' incorrect tyre clearance')
           measureCrown(rig,pivot,axle,tyreMeshes,setup.wheels[wheelIndex],rim,seatWidth)
         }else if(id===60||id===61){
           if(Math.abs(extension-(front?0.00515:0.0129))>0.0001)throw Error(car.name+' unexpected rim extension')
         }else if(extension>0)throw Error(car.name+' rim exceeds body width')
       }
       const totalWidth=Math.max(depth,seatWidth||0)
       if(Math.abs(radial-radius)>0.0005||Math.abs(halfWidth*2+(formula?0.012:0)-totalWidth)>0.0005)throw Error(car.name+' tyre differs from fitment')
       if(Math.abs(pivot.position.x-side*track/2)>1e-6)throw Error(car.name+' wheel track mismatch')
       if(formula||[0,3,6,8,12,15,17,23,26,58,60].includes(id))renderTyre(tyreMeshes[0],side,car.name,wheelIndex===1,radius)
       const fixed=[]
       pivot.children.filter(child=>child!==axle&&child.isMesh).forEach(mesh=>{
         const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material]
         if(materials.some(material=>material.name==='wheel-caliper'))fixed.push(mesh)
       })
       const fit=pivot.userData.brakeFit
       if(!fit)throw Error(car.name+' missing brake clearance metadata')
       let bells=0
       axle.traverse(part=>{
         if(part.material?.name!=='wheel-bell')return
         bells++
         const {position,color}=part.geometry.attributes
         if(!part.material.vertexColors||!part.geometry.index||position.count!==color.count)throw Error(car.name+' missing bell mesh index or colors')
         const fasteners=new Set(),circle=fit.rotor*(formula?0.56:0.47)-(formula?0.006:0.007),bolts=id===55&&front?10:12
         let bore=Infinity
         for(let point=0;point<position.count;point++){
           const up=position.getY(point),depth=position.getZ(point),distance=Math.hypot(up,depth)
           bore=Math.min(bore,distance)
           if(Math.abs(distance-circle)<1e-6&&color.getX(point)<0.02){
             const index=Math.round(Math.atan2(depth,up)*bolts/(2*Math.PI))
             fasteners.add((index+bolts)%bolts)
           }
         }
         if(fasteners.size!==bolts||Math.abs(bore-0.025)>1e-6)throw Error(car.name+' incorrect bell hardware')
       })
       if(bells!==(fit.drum?0:1))throw Error(car.name+' incorrect brake bell count')
       if(formula){
         const diameter=id===4?(front?278:266):(front?328:280)
         const holes=front?(id===4?1470:1050):900
         if(fit.rotor!==diameter/2000||fit.thickness!==(id===4&&!front?0.028:0.032)||fit.vents.columns*fit.vents.rows!==holes)throw Error(car.name+' incorrect formula disc package')
       }
       if(id>=6&&id<=9){
         const limit=id===9?14:front?13.5:15
         if(Math.max(depth,seatWidth+0.02)>limit*0.0254||radius>0.3556||fit.rotor>0.1905||fit.pistons>6)throw Error(car.name+' endurance wheel outside FIA dimensional limits')
       }
       if([33,34,47].includes(id)&&fit.machining?.slotted!==false)throw Error(car.name+' expected drilled rotor')
       if(id>=6&&id<=9)measureCarbonDisc(axle,fit,side,car.name)
       if(id===6&&fit.pistons!==6)throw Error(car.name+' incorrect 499P caliper layout')
       if(id===39&&(fit.pistons!==1||Boolean(fit.vanes)!==front||fit.drum))throw Error(car.name+' incorrect standard single-piston brakes')
       if(id===39&&(fit.rotor!==0.14||fit.thickness!==(front?0.022:0.0095)))throw Error(car.name+' incorrect standard disc dimensions')
       if(id===59&&(fit.rotor!==(front?0.1375:0.1295)||fit.thickness!==(front?0.022:0.009)||Boolean(fit.vanes)!==front||fit.drum))throw Error(car.name+' incorrect Corolla brake package')
       if(id===55||id===57){
         const diameter=id===55?(front?350:305):(front?335:280),thickness=id===55?(front?32:11):(front?30:10)
         if(fit.rotor!==diameter/2000||fit.thickness!==thickness/1000||Boolean(fit.vanes)!==front||fit.drum)throw Error(car.name+' incorrect compact brake package')
       }
       if(id===17&&!fit.machining?.slotted)throw Error(car.name+' expected slotted rotor')
       if(id===38&&fit.machining?.pairedSlots!==6)throw Error(car.name+' expected six slots on each rotor face')
       if(id===34&&(fit.rotor!==(front?0.199:0.18)||fit.thickness!==(front?0.036:0.032)||!fit.vanes))throw Error(car.name+' incorrect 458 Italia brake package')
       if(id===44&&(fit.rotor!==(front?0.2:0.19)||fit.thickness!==(front?0.038:0.028)||fit.pistons!==(front?6:1)||!fit.vanes))throw Error(car.name+' incorrect M3 carbon-ceramic brake package')
       if(id===46&&(fit.rotor!==(front?0.2:0.185)||fit.pistons!==(front?6:4)||!fit.vanes))throw Error(car.name+' incorrect Blackwing carbon-ceramic brake package')
       if(id===38&&(fit.rotor!==(front?0.149:0.1515)||fit.thickness!==(front?0.028:0.023)||!fit.vanes))throw Error(car.name+' incorrect NSX-R brake package')
       if(id===28&&(fit.thickness!==(front?0.036:0.034)||fit.rotor!==(front?0.199:0.19)))throw Error(car.name+' incorrect LaFerrari brake dimensions')
       if(id===15&&(!fit.machining?.slotted||Math.abs(fit.thickness*1000-(front?35.7:32.1))>0.001||fit.rotor!==(front?0.195:0.185)))throw Error(car.name+' incorrect GT3 R brake package')
       if(id===45&&(fit.pistons!==(front?10:4)||fit.rotor!==(front?0.22:0.185)))throw Error(car.name+' incorrect RS Dynamic Plus brake package')
       if(id===47&&(fit.pistons!==(front?6:4)||fit.rotor!==(front?0.215:0.205)))throw Error(car.name+' incorrect Ultra brake package')
       if(id===48&&(fit.pistons!==(front?10:4)||fit.thickness!==(front?0.04:0.032)||fit.rotor!==(front?0.21:0.205)))throw Error(car.name+' incorrect Taycan brake package')
       if(id===50&&(fit.pistons!==6||fit.thickness!==(front?0.04:0.036)||fit.rotor!==0.204||depth!==0.32||radius!==0.3525||tyreMeshes[0].material.map.name!=='320/705 R19'))throw Error(car.name+' incorrect EP9 race package')
       if(id===52&&(fit.pistons!==(front?10:1)||fit.thickness!==(front?0.04:0.03)||fit.rotor!==(front?0.22:0.185)))throw Error(car.name+' incorrect Urus brake package')
       if(id===53&&(fit.pistons!==(front?10:4)||fit.thickness!==(front?0.04:0.032)||fit.rotor!==(front?0.2205:0.205)))throw Error(car.name+' incorrect Cayenne brake package')
       if((id===60||id===61)&&(!fit.machining?.dimpled||fit.rotor!==(front?0.204:0.19)||fit.thickness!==(front?0.034:0.03)||brakeSystem(car).material!=='ironRace'))throw Error(car.name+' expected GT3 iron brake')
       if(fit.drum){
         const shell=axle.children.find(mesh=>mesh.material?.name==='wheel-brake')
         const center=new Vector3(side*(seatWidth/2+0.01-0.08),0,0).applyMatrix4(axle.matrixWorld)
         const ray=new Raycaster(center,new Vector3(0,1,0).transformDirection(axle.matrixWorld))
         const wall=ray.intersectObject(shell,false)[0],scale=new Vector3().setFromMatrixScale(axle.matrixWorld).y
         if(!wall||Math.abs(wall.distance/scale-0.1005)>0.0001)throw Error(car.name+' rear drum bore mismatch')
       }
       if(fit.machining)measureDisc(axle,fit,side,car.name)
       if(!fit.drum&&!fixed.length)throw Error(car.name+' missing pivot-mounted brake caliper geometry')
       for(const mesh of pivot.children){
         if(fit.drum||!mesh.isMesh||mesh.geometry.attributes.uv)continue
         const {attributes,index}=mesh.geometry
         if(!index)throw Error(car.name+' missing caliper mesh index')
         if(index.count%3||attributes.normal.count!==attributes.position.count)throw Error(car.name+' malformed caliper mesh')
         for(const vertex of index.array)if(vertex>=attributes.position.count)throw Error(car.name+' caliper index references missing vertex')
         caliperBuffers+=attributes.position.array.byteLength+attributes.normal.array.byteLength+index.array.byteLength
         expandedBuffers+=index.count*24
       }
       if(formula)measureFormulaCaliper(fixed[0],fit,front,side,car.name)
       if(!formula&&!fit.drum){
         const housing=fixed[0].geometry.attributes.position
         const target=fit.rotor*(front?1:-1)*0.862
         let inside=0,outside=0
         const plane=fit.plane
         for(let point=0;point<housing.count;point++){
           const distance=housing.getX(point)*side-plane
           if(Math.abs(housing.getZ(point)-target)>fit.rotor*0.34)continue
           if(distance>=0.025)outside++
           if(distance<=-fit.thickness-0.025)inside++
         }
         if(inside<24||outside<24)throw Error(car.name+' missing caliper body across rotor')
       }
       let rotorRadius=0,rotor
       axle.traverse(mesh=>{
         if(!mesh.isMesh)return
         const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material]
         const disc=materials.find(material=>material.name==='wheel-brake')
         if(!disc)return
         rotor=disc
         const position=mesh.geometry.getAttribute('position')
         const intoAxle=axleInverse.clone().multiply(mesh.matrixWorld)
         for(let point=0;point<position.count;point++){
           local.fromBufferAttribute(position,point).applyMatrix4(intoAxle)
           rotorRadius=Math.max(rotorRadius,Math.hypot(local.y,local.z))
         }
       })
       if(!fit.drum&&rotor.userData.discFinish!==brakeSystem(car).material)throw Error(car.name+' brake material differs from physics')
       if(!fit.drum)measureHotBand(axle,fit.rotor,side,formula,car.name,fixed[0])
       const {caliperRadius,caliperFace,clearance}=measureClearance(pivot,axle,fixed,side)
       if(!formula&&!fit.drum&&!(fit.weightBack-caliperFace>=0.002))throw Error(car.name+' insufficient caliper to balance weight clearance')
       if(!fit.drum&&!Number.isFinite(clearance))throw Error(car.name+' missing spoke or wheel cover')
       if(clearance<0.002)throw Error(car.name+' wheel '+wheelIndex+' caliper to spoke gap (mm) '+(clearance*1000).toFixed(2))
       if(Math.abs(rotorRadius-fit.rotor)>0.001||rotorRadius>fit.barrel-0.002)throw Error(car.name+' rotor exceeds wheel barrel clearance')
       if(!fit.drum&&caliperRadius>fit.barrel-0.0029)throw Error(car.name+' caliper exceeds wheel barrel clearance')
       const alloys=axle.children.filter(mesh=>['wheel-alloy','wheel-rim'].includes(mesh.material?.name))
       const raceLock=axle.children.find(mesh=>mesh.material?.name==='wheel-race-lock')
       if(formula||id>=6&&id<=10||id>=15&&id<=22||id===50){
         const tread=tyreMeshes[0].material.userData
         if(!raceLock||raceLock.material.userData.brakeDust!==tread.brakeDust||raceLock.material.userData.spokeSweep!==tread.spokeSweep)throw Error(car.name+' disconnected race hub finish')
       }else if(raceLock)throw Error(car.name+' unexpected race lock')
       const damage=alloys[0]?.material.userData.rimDamage
       if(!formula)measureFittings(alloys[0],front,fit.rim,side,seatWidth?seatWidth/2+0.01:depth/2,car.name,id)
       if(id===1||id===2){
         let attached=0
         axle.traverse(part=>{
           if(!['wheel-cover','wheel-cover-seat'].includes(part.material?.name))return
           if(part.material.userData.rimDamage!==damage||!part.customDepthMaterial||part.rotation.z!==0)throw Error(car.name+' disconnected carbon wheel cover')
           if(part.material.name==='wheel-cover'){
             if(!part.geometry.attributes.uv)throw Error(car.name+' missing carbon weave UV')
             const weave=part.material.map
             if(!weave||part.material.bumpMap!==weave||coverTexture&&coverTexture!==weave)throw Error(car.name+' duplicated carbon weave map')
             if(!coverTexture)weave.addEventListener('dispose',()=>coverReleases++)
             coverTexture=weave
           }
           attached++
         })
         if(attached!==2)throw Error(car.name+' missing wheel cover or fastener seat')
       }
       if(!damage||alloys.some(mesh=>mesh.material.userData.rimDamage!==damage))throw Error(car.name+' missing wheel damage control')
       if(alloys.some(mesh=>mesh.material.userData.dirt!==tyreMeshes[0].material.userData.dirt))throw Error(car.name+' rim contamination does not follow tread')
       const bead=formula?axle.children.find(mesh=>mesh.material?.name==='wheel-sidewall'):tyreMeshes[0]
       if(wheelIndex===1&&[1,4,6,13,17,23,48,58,60].includes(id))measureFloorShade(tyreMeshes[0],car.name)
       if([1,4,5,7,15,17].includes(id))measureWearPits(tyreMeshes[0],side,depth,car.name)
       if([1,4,8,15,17,20,36,60].includes(id))measurePickup(tyreMeshes[0],side,depth,car.name)
       if([36,37,45,48,60].includes(id))measureShallowWear(tyreMeshes[0],side,depth,car.name)
       if((id>=6&&id<=11)||(id>=15&&id<=22)||id===50){
         if(bead.material.userData.raceSlot?.value!==wheelIndex)throw Error(car.name+' incorrect inspection mark')
         if(!bead.material.userData.witness||bead.material.userData.witness!==alloys[0].material.userData.witness)throw Error(car.name+' disconnected rim witness')
         if([8,15,17,20].includes(id))measurePitMark(bead,side,radius,fit.rim,car.name)
       }
       if(bead?.material.userData.beadDamage!==damage)throw Error(car.name+' bead damage does not follow rim')
       if(formula)measureSidewall(bead,tyreMeshes[0],depth,radius,side,id)
       if([1,4,6,13,17,23,58,60].includes(id))measureRunout(pivot,bead,radius,formula?(id===4?0.1651:0.2286):rim,depth,side,front,car.name)
       if([1,4,6,13,17,23,58,60].includes(id))measureScuff(pivot,bead,radius,formula?(id===4?0.179:0.2453):rim,side,front,car.name)
       if(wheelIndex===1&&[1,4,6,13,17,23,58,60].includes(id))measureWallMud(bead,tyreMeshes[0],radius,formula?(id===4?0.1651:0.2286):rim,car.name)
       if(wheelIndex===1&&[1,4,6,13,17,23,58,60].includes(id))measurePressureLoss(pivot,bead,depth/2,radius,formula?(id===4?0.1651:0.2286):rim,car.name)
       if(wheelIndex===1&&[1,4,23,60].includes(id))measureScrapes(axle,damage,formula?(id===4?0.179:0.2453):rim,formula?(id===4?0.183:0.17615):seatWidth/2+0.01,car.name)
       return {pivot,axle,tyreMeshes,fixed,vertices,wheelIndex,side,rotor,caliperRadius,clearance,damage,drum:fit.drum,roughness:tyreMeshes[0].material.roughness}
     })
     const casings=records.map(record=>record.tyreMeshes[0])
     if(new Set(casings.map(mesh=>mesh.material)).size!==4)throw Error(car.name+' shared wheel state')
     if(!formula&&!casings[0].material.userData.setRain){
       const shapes=new Set()
       profiles.vehicles++
       for(const {geometry} of casings){
         const bytes=Object.values(geometry.attributes).reduce((sum,attribute)=>sum+attribute.array.byteLength,geometry.index.array.byteLength)
         profiles.duplicated+=bytes
         if(!shapes.has(geometry))profiles.unique+=bytes
         shapes.add(geometry)
       }
       for(const first of [0,2]){
         const left=records.find(record=>record.wheelIndex===first).tyreMeshes[0]
         const right=records.find(record=>record.wheelIndex===first+1).tyreMeshes[0]
         if(left.geometry!==right.geometry)throw Error(car.name+' duplicate static tyre mesh')
       }
     }
     const staticStates=[]
     if([15,34,36,38].includes(id))measureDroplets(records.find(record=>record.wheelIndex===1),car.name)
     if([1,4,8,15,17,20,33,36,60].includes(id))measureWaterBeads(records.find(record=>record.wheelIndex===1),car.wheels[0][1],car.name)
     if([4,7,13,15,17,23,34,36,38,60].includes(id))measurePowder(records.find(record=>record.wheelIndex===1),car.name)
     if([7,15,17,23,34,36,38,60].includes(id))measureHighlights(records.find(record=>record.wheelIndex===1),car.name)
     records.forEach(record=>{staticStates[record.wheelIndex]={load:3000,staticLoad:3000,water:0,wear:0,brakeTemp:80,brakeEfficiency:1,spin:0,steer:0}})
     if([1,4,6,13,17,23,48,58,60].includes(id))measureFloor(rig,records,car,staticStates)
     if(id===33){
       for(const [front,ratio] of [[0.53,-0.052],[-0.09,0.026]]){
         const rear=Math.atan(Math.tan(front)*ratio)
         rig.animate(front,0,false,staticStates.map((wheel,index)=>({...wheel,steer:index<2?front:rear})))
         for(const {pivot,wheelIndex} of records){
           const angle=wheelIndex<2?front:rear
           const shadow=pivot.userData.getContactShadow()
           if(Math.abs(pivot.rotation.y+angle)>1e-6||Math.abs(shadow.rotation.z+angle)>1e-6)throw Error(car.name+' four-wheel steering mismatch')
         }
       }
     }
     rig.animate(0,0,false,staticStates)
     let labelStrip,labelReleases=0
     if(id===3||id===5){
       labelStrip=casings[0].material.userData.periodInk?.value
       if(!labelStrip||casings.some(tyre=>tyre.material.userData.periodInk?.value!==labelStrip))throw Error(car.name+' missing shared period lettering table')
       labelStrip.addEventListener('dispose',()=>labelReleases++)
       const {data,width,height}=labelStrip.image
       if(width!==513||height!==96)throw Error(car.name+' invalid lettering table layout')
       const totals=[0,0]
       for(let row=0;row<height;row++){
         const start=row*width
         if(data[start])throw Error(car.name+' nonzero lettering baseline')
         for(let column=start+1;column<start+width;column++){
           if(data[column]<data[column-1]||data[column]>=31744)throw Error(car.name+' invalid integrated lettering')
         }
         totals[row<48?0:1]+=DataUtils.fromHalfFloat(data[start+width-1])
       }
       if(Math.min(...totals)<1000||id===3&&totals[0]<totals[1]*1.2)throw Error(car.name+' missing period sidewall lettering')
     }
     if(formula){
       const tyres=records.map(({axle,tyreMeshes,wheelIndex})=>{
         const dry=axle.getObjectByName('wheel-dry-compound'),wet=axle.getObjectByName('wheel-wet-compound')
         const mesh=tyreMeshes[0],map=mesh.material.map
         measureTreadColor(mesh,car.name)
         if(!dry?.visible||!wet||wet.visible)throw Error(car.name+' invalid dry compound label')
         if([dry,wet].some(badge=>badge.material.userData.wallLoad!==mesh.material.userData.deformation))throw Error(car.name+' disconnected sidewall lettering')
         if([dry,wet].some(badge=>badge.material.userData.dirt!==mesh.material.userData.dirt))throw Error(car.name+' disconnected sidewall contamination')
         if(dry.material.userData.spokeSweep!==mesh.material.userData.spokeSweep)throw Error(car.name+' disconnected sidewall rotation')
         const strip=mesh.material.userData.lettering.map
         if(labelStrip&&strip!==labelStrip)throw Error(car.name+' duplicated sidewall lookup table')
         if(!labelStrip)strip.addEventListener('dispose',()=>labelReleases++)
         labelStrip=strip
         return {dry,wet,map,data:map.image.data,color:dry.material.color.getHex(),mesh,wheelIndex,count:mesh.geometry.attributes.position.count}
       })
       const rainStates=staticStates.map(wheel=>({...wheel,wetTyre:true}))
       rig.animate(0,0,false,rainStates)
       for(const {dry,wet,map,data,mesh,wheelIndex} of tyres){
         if(dry.visible||!wet.visible||wet.material.color.getHex()!==0x258cf5)throw Error(car.name+' invalid rain compound label')
         const [,depth,radius]=car.wheels[wheelIndex<2?0:1]
         measureRainGrooves(mesh,wheelIndex<2,depth,radius,car.name,true)
         measureTreadColor(mesh,car.name)
         let cuts=0
         if(data.byteLength!==2048*384||map.image.data.byteLength!==data.byteLength)throw Error(car.name+' unexpected formula tyre texture size')
         for(let index=0;index<data.length;index++)if(map.image.data[index]<data[index]*0.19)cuts++
         if(cuts<data.length*0.12||cuts>data.length*0.52)throw Error(car.name+' incorrect drainage pattern')
         for(const span of [-0.812,-0.36,0.36,0.812]){
           const row=Math.round((span+1)*(map.image.height-1)/2),width=map.image.width
           const channel=column=>{
             const pixel=row*width+column
             return map.image.data[pixel]<data[pixel]*0.19
           }
           let grooves=0
           for(let column=0;column<width;column++)if(channel(column)&&!channel((column+1)%width))grooves++
           if(grooves!==(Math.abs(span)>0.7?96:48))throw Error(car.name+' incorrect transverse rain groove count '+grooves)
         }
       }
       rig.animate(0,0,false,staticStates)
       for(const {dry,wet,map,data,color,mesh,count} of tyres)if(!dry.visible||wet.visible||map.image.data!==data||dry.material.color.getHex()!==color||mesh.geometry.attributes.position.count!==count)throw Error(car.name+' incomplete slick reset')
     }else if([8,15,17,20,50].includes(id)){
       const tyres=records.map(({tyreMeshes})=>tyreMeshes[0].material)
       const dry=tyres.map(material=>material.map)
       const dryShapes=casings.map(mesh=>mesh.geometry)
       const retired=new Set()
       function trackRemoval(shape){
         shape.addEventListener('dispose',()=>{
           if(retired.has(shape))throw Error(car.name+' repeated tread geometry release')
           retired.add(shape)
         })
       }
       for(const shape of dryShapes)trackRemoval(shape)
       const counts=records.map(({tyreMeshes})=>tyreMeshes[0].geometry.attributes.position.count)
       const released=new Map()
       for(const texture of new Set(dry))texture.addEventListener('dispose',()=>released.set(texture,(released.get(texture)??0)+1))
       for(const [index,tyre] of tyres.entries()){
         tyre.userData.setRain(true)
         const wetShape=casings[index].geometry
         if(!retired.has(dryShapes[index])||retired.size!==index+1||wetShape===dryShapes[index])throw Error(car.name+' incomplete single-wheel tyre change')
         if(casings.some((mesh,next)=>next>index&&mesh.geometry!==dryShapes[next]))throw Error(car.name+' unintended tyre change')
         trackRemoval(wetShape)
         tyre.userData.setRain(true)
         if(casings[index].geometry!==wetShape)throw Error(car.name+' repeated tyre change rebuilt geometry')
         for(const texture of dry){
           const expected=tyres.some(other=>other.map===texture)?0:1
           if((released.get(texture)??0)!==expected)throw Error(car.name+' premature shared slick texture release')
         }
       }
       rig.animate(0,0,false,staticStates.map(wheel=>({...wheel,wetTyre:true})))
       const rain=tyres.map(material=>material.map)
       for(const texture of rain)rainCanvases.add(texture.image)
       for(const texture of new Set(rain))texture.addEventListener('dispose',()=>released.set(texture,(released.get(texture)??0)+1))
       if(rain.some((map,index)=>map===dry[index]||map!==tyres[index].bumpMap))throw Error(car.name+' rain map mismatch')
       if(rain[0]===rain[2]||rain[1]===rain[3])throw Error(car.name+' missing left/right rain orientation')
       for(const {tyreMeshes,wheelIndex,side,pivot} of records){
         const [,depth,radius]=car.wheels[wheelIndex<2?0:1]
         measureRainGrooves(tyreMeshes[0],wheelIndex<2,depth,radius,car.name,false)
         measurePitMark(tyreMeshes[0],side,radius,pivot.userData.brakeFit.rim,car.name)
         measureShallowWear(tyreMeshes[0],side,depth,car.name)
       }
       rig.animate(0,0,false,staticStates)
       if(tyres.some((material,index)=>material.map!==dry[index]||material.bumpMap!==dry[index]))throw Error(car.name+' dry map reset failed')
       if(retired.size!==casings.length*2)throw Error(car.name+' incomplete wet tyre geometry release')
       if(rain.some(texture=>released.get(texture)!==1))throw Error(car.name+' duplicate rain texture release')
       if(records.some(({tyreMeshes},index)=>tyreMeshes[0].geometry.attributes.position.count!==counts[index]))throw Error(car.name+' dry profile reset failed')
     }
     if(preview&&views.includes(id)){
       const pivot=records.find(record=>record.wheelIndex===1).pivot
       if(raceTyres){
         for(let column=0;column<3;column++)window.renderWheel(pivot,car,column)
       }else if(shouldersView){
         const samples=[{},{wetTyre:id!==33,water:0.78},{wear:0.82,outerWear:1,temperature:126,outerTemp:142}]
         for(const [column,sample] of samples.entries()){
           rig.animate(0,0,false,staticStates.map(wheel=>({...wheel,...sample})))
           window.renderWheel(pivot,car,column)
         }
         rig.animate(0,0,false,staticStates)
       }else if(dust){
         for(const [column,brakeDust] of [0,0.93,0.23].entries()){
           rig.animate(0,0,false,staticStates.map(wheel=>({...wheel,brakeDust,water:column===2?0.57:0})))
           window.renderWheel(pivot,car,column)
         }
         rig.animate(0,0,false,staticStates)
       }else if(brakes){
         for(const [column,brakeTemp] of [80,780,940].entries()){
           rig.animate(0,0,false,staticStates.map(wheel=>({...wheel,brakeTemp,brakeHeat:column*76000})))
           window.renderWheel(pivot,car,column)
         }
         rig.animate(0,0,false,staticStates)
       }else if(pressureView){
         for(const [column,loss] of [0,0.45,0.84].entries()){
           const pressureStates=staticStates.map((wheel,index)=>({...wheel,pressureKPa:220*(1-loss),hotPressureKPa:220,pressureLoss:loss,rollingRadius:car.wheels[index<2?0:1][2]*(1-0.075*loss*loss),contactLength:[0.09,0.136,0.192][column]}))
           rig.animate(0,0,false,pressureStates)
           window.renderWheel(pivot,car,column)
         }
         rig.animate(0,0,false,staticStates)
       }else window.renderWheel(pivot,car)
       if(conditions){
         rig.animate(0,0,false,staticStates.map(wheel=>({...wheel,water:0.7,wetTyre:true})))
         window.renderWheel(pivot,car,1)
         rig.animate(0,0,false,staticStates.map(wheel=>({...wheel,wear:0.62,innerWear:0.84,outerWear:0.4,temperature:118,innerTemp:138,outerTemp:98,rimDamage:0.95,brakeTemp:940,brakeHeat:173000,flatSpot:0.87,flatAngle:1.8,dirt:0.26})))
         window.renderWheel(pivot,car,2)
         rig.animate(0,0,false,staticStates)
       }
     }
     const caliperMatrices=records.map(({fixed})=>fixed.map(mesh=>{mesh.updateMatrix();return mesh.matrix.clone()}))
     const pressures=staticStates.map((state,index)=>({...state,contactArea:index===0?0:0.018,contactLength:0.09+0.013*index,pressureKPa:200+index*10,hotPressureKPa:250,rollingRadius:0.29,rimSpeed:14.5}))
     rig.animate(0,0,false,pressures)
     const shadows=new Set()
     for(const {pivot,tyreMeshes,wheelIndex} of records){
       const {footprint,deflection,deformation}=tyreMeshes[0].material.userData
       const radius=deflection.radius,pressure=pressures[wheelIndex]
       const shadow=pivot.userData.getContactShadow()
       shadows.add(shadow.material)
       if(shadow.visible!==(wheelIndex!==0)||Math.abs(shadow.scale.y-(0.58+3.15*pressure.contactLength))>1e-6)throw Error(car.name+' shadow contact mismatch')
       const compression=wheelIndex===0?0:radius-Math.sqrt(radius**2-(pressure.contactLength/2)**2)
       if(Math.abs(footprint.value.x-compression)>1e-7||Math.abs(footprint.value.y-250/pressure.pressureKPa)>1e-7)throw Error(car.name+' wheel footprint mismatch')
       if(deformation.value!==(wheelIndex===0?0:1))throw Error(car.name+' incorrect unloaded contact patch')
       if(Math.abs(tyreMeshes[0].material.userData.exposure.value-50/(720*Math.PI))>1e-7)throw Error(car.name+' incorrect rolling radius blur')
     }
     if(shadows.size!==4)throw Error(car.name+' wheel shadows share opacity')
     const spin=[0.63,-0.47,1.12,-0.89],steer=[0.21,-0.18,0.07,-0.04]
     const loadedStates=[]
     records.forEach(record=>{const index=record.wheelIndex;loadedStates[index]={load:record.pivot.position.z<0?4800:3600,staticLoad:3000,water:0.3,wear:0.2,temperature:112,brakeTemp:640,brakeEfficiency:0.92,spin:spin[index],steer:steer[index],forceLat:2500,forceLong:-750,rimDamage:0.2+index*0.25,dirt:0.83-index*0.19,camber:-0.068+index*0.032}})
     for(const index of [0,1,2])Object.assign(loadedStates[index],{innerWear:0.35-index*0.04,outerWear:0.05+index*0.04,innerTemp:139,outerTemp:85})
     loadedStates.forEach((state,index)=>Object.assign(state,{brakeHeat:145000*index,brakeDust:0.12+0.28*index,flatSpot:0.21*(index+1),flatAngle:spin[index],rimSpeed:[0,-12,12,49][index]}))
     rig.root.rotation.set(-0.17,-0.92,0.28,'YXZ')
     rig.animate(0,0,false,loadedStates)
     rig.root.updateMatrixWorld(true)
     records.forEach(({pivot,axle,fixed,tyreMeshes,wheelIndex,side,rotor,roughness,damage,drum},index)=>{
       const stateIndex=wheelIndex
       const dustLevel=drum?0:loadedStates[stateIndex].brakeDust
       if(tyreMeshes[0].material.userData.brakeDust.value!==dustLevel)throw Error(car.name+' incorrect brake dust input')
       if(damage.value!==loadedStates[stateIndex].rimDamage)throw Error(car.name+' incorrect per-wheel rim damage')
       if(tyreMeshes[0].material.userData.dirt.value!==loadedStates[stateIndex].dirt)throw Error(car.name+' incorrect per-wheel dirt')
       const {value:shift,grooved,grooveDepth}=tyreMeshes[0].material.userData.deflection
       const surface=tyreMeshes[0].material.userData.condition.value
       const shoulders=tyreMeshes[0].material.userData.shoulders.value
       const {lockWear,exposure}=tyreMeshes[0].material.userData
       const scar=new Vector3(lockWear.value.x,0,lockWear.value.y).applyQuaternion(tyreMeshes[0].quaternion).applyQuaternion(axle.quaternion)
       if(scar.distanceTo(new Vector3(0,-1,0))>0.00001||lockWear.value.z!==loadedStates[stateIndex].flatSpot)throw Error(car.name+' incorrect lock-up scar placement')
       if(stateIndex===0?exposure.value!==0:!(exposure.value>0&&exposure.value<=0.026))throw Error(car.name+' unexpected wheel exposure')
       const expected=stateIndex===3?[0.2,0.2,0.5,0.5]:[loadedStates[stateIndex].innerWear,loadedStates[stateIndex].outerWear,1,0]
       if(shoulders.toArray().some((value,channel)=>Math.abs(value-expected[channel])>1e-6))throw Error(car.name+' tyre shoulder mismatch')
       if(surface.distanceTo(new Vector3(0.42,0.2,0.5))>0.00001)throw Error(car.name+' missing tread material response')
       if(tyreMeshes[0].material.userData.footprint.value.x!==-1||tyreMeshes[0].material.userData.footprint.value.y!==1)throw Error(car.name+' residual pressure correction')
       const expectedNormal=new Vector3(0,1,0).transformDirection(rig.root.matrixWorld)
       if(tyreMeshes[0].material.userData.roadNormal.value.distanceTo(expectedNormal)>0.0001)throw Error(car.name+' incorrect wheel surface orientation')
       if(!(shift.x*side>0&&shift.x*side<0.01))throw Error(car.name+' lateral force direction mismatch')
       const expectedShear=0.006*side*Math.tanh((-750*Math.cos(steer[stateIndex])+2500*Math.sin(steer[stateIndex]))/3000)
       if(Math.abs(tyreMeshes[0].material.userData.shear.value-expectedShear)>1e-7)throw Error(car.name+' longitudinal tyre shear mismatch')
       if(Math.abs(shift.y-(grooved?0.2*(grooveDepth-0.0016):0))>1e-6)throw Error(car.name+' tread depth mismatch')
       if(!(tyreMeshes[0].material.roughness<roughness))throw Error(car.name+' missing wet tyre response')
       if(drum?rotor.emissive.r!==0:!(rotor.emissive.r>0))throw Error(car.name+' incorrect brake glow')
       const heat=rotor.userData.heating?.value
       if(heat&&((heat.x>0)!==(stateIndex>0)||(heat.y>0)!==(stateIndex===3)))throw Error(car.name+' incorrect per-wheel rotor heat or speed')
       if(Math.abs(axle.rotation.x-spin[stateIndex])>1e-5)throw Error(car.name+' axle rotation mismatch')
       if(Math.abs(pivot.rotation.y+steer[stateIndex])>1e-5)throw Error(car.name+' steer articulation mismatch')
       if(Math.abs(pivot.rotation.z+side*loadedStates[stateIndex].camber)>1e-5)throw Error(car.name+' wheel camber mismatch')
       const shadow=pivot.userData.getContactShadow()
       const delta=shadow.position.clone().sub(pivot.position).applyAxisAngle(new Vector3(0,1,0),steer[stateIndex])
       const offset=Math.sin(pivot.rotation.z)*pivot.position.y+side*shift.x
       if(Math.abs(shadow.rotation.z+steer[stateIndex])>1e-6||Math.abs(delta.x-offset)>1e-6||Math.abs(delta.z+side*expectedShear)>1e-6)throw Error(car.name+' shadow outside contact patch')
       fixed.forEach((mesh,meshIndex)=>{
         mesh.updateMatrix()
         if(!mesh.matrix.elements.every((value,element)=>Math.abs(value-caliperMatrices[index][meshIndex].elements[element])<1e-6))throw Error(car.name+' caliper rotates with its wheel')
       })
       for(const mesh of tyreMeshes){
         const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material]
         for(const material of materials)if(material.userData?.deformation&&Math.abs(material.userData.deformation.value-(loadedStates[stateIndex].load/3000))>1e-6)throw Error(car.name+' tyre load did not reach deformation material')
       }
     })
     rig.root.rotation.set(0,0,0)
     rig.animate(0,0,false,staticStates.map(state=>({...state,load:0})))
     for(const {tyreMeshes,rotor,roughness,damage,pivot} of records){
       const material=tyreMeshes[0].material
       const shadow=pivot.userData.getContactShadow()
       if(shadow.visible||shadow.material.opacity!==0||shadow.scale.x!==1||shadow.scale.y!==1)throw Error(car.name+' residual shadow after wheel lift')
       if(pivot.rotation.z!==0)throw Error(car.name+' residual wheel camber')
       if(damage.value!==0)throw Error(car.name+' residual rim damage')
       if(rotor.userData.heating?.value.lengthSq())throw Error(car.name+' residual rotor hot spots')
       if(material.userData.dirt.value!==0||material.userData.brakeDust.value!==0)throw Error(car.name+' residual tyre dirt or brake dust')
       if(material.userData.drainage.value.lengthSq()!==0)throw Error(car.name+' residual rain groove wear')
       if(material.userData.shoulders.value.lengthSq()!==0)throw Error(car.name+' residual shoulder wear')
       if(material.userData.lockWear.value.lengthSq()!==0||material.userData.exposure.value)throw Error(car.name+' residual flat spot or rotation blur')
       if(material.userData.condition.value.lengthSq()!==0)throw Error(car.name+' residual tread material response')
       if(material.userData.shear.value!==0)throw Error(car.name+' residual longitudinal tyre shear')
       if(material.userData.deformation.value!==0||material.userData.deflection.value.lengthSq()!==0||material.roughness!==roughness||rotor.emissive.r!==0)throw Error(car.name+' residual tyre load or rotor heat')
     }
     const bounds=new Box3().setFromObject(rig.root,true).getSize(new Vector3())
     if(!bounds.toArray().every(Number.isFinite))throw Error(car.name+' invalid wheel assembly bounds')
     const clearance=Math.min(...records.map(record=>record.clearance))
     results.push({name:car.name,vertices:records.reduce((sum,record)=>sum+record.vertices,0),drums:records.filter(record=>record.drum).length,caliperRadiusMM:Math.round(1000*Math.max(...records.map(record=>record.caliperRadius))),spokeGapMM:Number.isFinite(clearance)?Math.round(clearance*1000):null})
     const maps=new Set(records.map(record=>record.tyreMeshes[0].material.map))
     const depths=new Set()
     for(const {axle} of records)axle.traverse(part=>{
       if(!part.material?.userData.wheelDepth)return
       if(!part.customDepthMaterial?.isMeshDepthMaterial)throw Error(car.name+' missing wheel depth material')
       depths.add(part.customDepthMaterial)
     })
     for(const depth of depths)depth.addEventListener('dispose',()=>depths.delete(depth))
     let releases=0
     for(const texture of maps)texture.addEventListener('dispose',()=>releases++)
     dispose(rig.root)
     if(depths.size)throw Error(car.name+' unreleased wheel depth materials')
     if(releases!==maps.size)throw Error(car.name+' missing or duplicate wheel texture release '+releases+'/'+maps.size)
     if(formula&&([...maps].some(texture=>texture.image.data)||records.some(({pivot})=>pivot.userData.updateWheel)))throw Error(car.name+' retained slick tyre data after disposal')
     if(labelStrip&&(labelReleases!==1||labelStrip.image.data))throw Error(car.name+' incorrect sidewall table release')
     if(coverTexture&&(coverReleases!==1||coverTexture.image.data))throw Error(car.name+' incorrect carbon texture release')
     if(!formula&&[...maps].some(texture=>texture.image.width||texture.image.height))throw Error(car.name+' retained tyre canvas after disposal')
     for(const canvas of rainCanvases)if(canvas.width||canvas.height)throw Error(car.name+' retained rain tyre canvas after disposal')
     renderer.renderLists.dispose()
     await new Promise(resolve=>setTimeout(resolve,0))
   }
   if(hotFinishes.size!==6)throw Error('missing brake heat profile')
   if(rotating.bytes>=rotating.expanded)throw Error('wheel batching lost index savings')
   if(reflections.samples!==8||reflections.rolling>=reflections.stationary)throw Error('spoke reflections '+JSON.stringify(reflections))
   lighting?.dispose()
   renderer.dispose()
   if(archSections.length!==4)throw Error('918 arch section count '+archSections.length)
   return {results,caliperBuffers,expandedBuffers,reflections,rotating,profiles,archSections,preview:preview?sheet.toDataURL('image/png'):null}
 }`},bundle:true,write:false}).outputFiles[0].text
 const browser=await chromium.launch({channel:'msedge',headless:true})
 try{
   const page=await browser.newPage()
   page.on('pageerror',error=>console.error(error))
   await page.addScriptTag({content:bundle})
   const mode=['alloy-gl','disc-gl','groove-gl','distant-gl','brakes','pressure','conditions','details','preview','dust','hubs','shoulders','race-tyres','electric-tyres','road-wheels','performance-wheels','electric-wheels','suv-wheels','sedan-wheels','japan-wheels','supercar-wheels','calipers','vents'].find(option=>process.argv.includes('--'+option))
   const {results,caliperBuffers,expandedBuffers,reflections,rotating,profiles,archSections,preview}=await page.evaluate(enabled=>window.validate(enabled),mode)
   if(mode==='alloy-gl'||mode==='disc-gl'||mode==='distant-gl'||mode==='groove-gl'){
     console.log(mode==='alloy-gl'?'Wheel finishes WebGL':mode==='disc-gl'?'Brake machining WebGL':mode==='distant-gl'?'Distant wheel WebGL pixel changes':'Near tyre WebGL groove wall slopes')
     console.table(results)
     return
   }
   if(preview)require('node:fs').writeFileSync('wheel-'+mode+'.png',Buffer.from(preview.split(',')[1],'base64'))
   if(mode?.endsWith('-wheels'))return console.table(results)
   console.log('Wheel geometry: fitted tyres, axle spin, steering, fixed calipers and load states')
   console.table(results)
   console.log('918 Spyder static camber: rotating wheel envelope below arch crown')
   console.table(archSections)
   console.log('Rotating axle geometry across catalogue',rotating,'saved',(100*(1-rotating.bytes/rotating.expanded)).toFixed(1)+'%')
   console.log('Static tyre geometry across catalogue',profiles,'saved',(100*(1-profiles.unique/profiles.duplicated)).toFixed(1)+'%')
   console.log('Spoke highlight frame difference (sum of squares)',reflections)
   console.log('Caliper geometry bytes across catalogue',caliperBuffers,'expanded',expandedBuffers,'saved',(100*(1-caliperBuffers/expandedBuffers)).toFixed(1)+'%')
 }finally{await browser.close()}
}

const run=process.argv.includes('--heat')?checkHeat:process.argv.includes('--spokes')?checkSpokes:process.argv.includes('--road-channels')?checkRoadChannels:process.argv.includes('--distant')?checkDistant:process.argv.includes('--formula')?checkFormula:process.argv.includes('--vanes')||process.argv.includes('--vanes-all')?checkVanes:check
run().catch(error=>{console.error(error);process.exitCode=1})
