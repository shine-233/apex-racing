import {Group,Mesh,MeshBasicMaterial,MeshPhysicalMaterial,MeshStandardMaterial,BufferGeometry,Float32BufferAttribute,ShaderLib,Vector3,Matrix3,Color,Triangle,Euler,Quaternion} from 'three'
import {deformation} from './crumple.js'
import {vehicleFinish,finishMoisture,wetFinish,updateWetFinish} from './vehicle-finish.js'
import {coveredSection,kerbPeak,sampleKerb,shelter} from './weather-cover.js'
import {gt3} from './gt3.js'
import {nismo} from './nismo.js'
import {collisionComposite,panelComposite} from './scrape.js'
import {contactPlane} from './road-frame.js'

export function checkPanelLayout(body,car,low=false){
  for(const [index,mesh] of body.children.entries()){
    if(!mesh.isMesh)continue
    const {geometry}=mesh,{position,normal}=geometry.attributes
    const detail=car.name+(low?' low':'')+' body mesh '+index
    if(geometry.index||!position||position.count%3)throw Error(detail+' requires unindexed triangles for deformation')
    for(const attribute of [position,normal]){
      if(!attribute||attribute.itemSize!==3||attribute.count!==position.count||attribute.isInterleavedBufferAttribute||attribute.normalized||!(attribute.array instanceof Float32Array))throw Error(detail+' requires matching contiguous float positions and normals')
    }
    if(position.array.buffer===normal.array.buffer)throw Error(detail+' requires independent position and normal buffers')
  }
}

export function triangleCross(positions,index,edge,cross){
  edge.set(positions[index+3]-positions[index],positions[index+4]-positions[index+1],positions[index+5]-positions[index+2])
  cross.set(positions[index+6]-positions[index],positions[index+7]-positions[index+1],positions[index+8]-positions[index+2])
  return cross.crossVectors(edge,cross)
}

export function checkMirrorDamage(body,car,damage,low){
  const parts=[]
  for(const {geometry} of body.children)for(const part of geometry?.userData.mirrorParts??[]){
    const start=part.offset*3,end=start+part.count*3
    const positions=geometry.attributes.position.array.subarray(start,end)
    const normals=geometry.attributes.normal.array.subarray(start,end)
    parts.push({positions,normals,reference:positions.slice(),original:normals.slice(),side:Math.sign(positions[0]),flex:part.flex,trim:part.trim})
  }
  if(!parts.length)return 0
  const edge=new Vector3(),cross=new Vector3()
  function facing(positions){
    const normal=new Vector3()
    for(let index=0;index<positions.length;index+=9)normal.add(triangleCross(positions,index,edge,cross))
    if(normal.z<0)normal.negate()
    return normal.normalize()
  }
  for(const side of [-1,1]){
    const assembly=parts.filter(part=>part.side===side)
    const panes=assembly.filter(part=>!part.flex&&!part.trim),pane=panes[0]
    if(panes.length!==1||assembly.filter(part=>part.flex).length!==1)throw Error(car.name+' missing mirror insert or seal')
    const origin=new Vector3().fromArray(pane.reference),frame=new Quaternion().setFromUnitVectors(new Vector3(0,0,1),facing(pane.reference))
    const face=side<0?'left':'right'
    let layer,released=0
    for(const total of [.23,.234,.52,.81]){
      damage.dent({total,[face]:total})
      const ratio=(total-.23)/.58,scale=ratio*ratio*(3-2*ratio)
      const cracks=body.children.filter(mesh=>mesh.name==='exterior-mirror-fracture')
      if(low||total<=.23){
        if(cracks.length)throw Error(car.name+' unnecessary mirror fracture')
      }else{
        const mesh=cracks[0]
        if(cracks.length!==1||mesh.userData.side!==side||layer&&mesh!==layer)throw Error(car.name+' missing or duplicated mirror fracture')
        if(!layer){
          layer=mesh
          const {material}=mesh,{normalMap,map}=material
          if(!material.isMeshStandardMaterial||!normalMap||normalMap.image.width!==map.image.width||normalMap.image.height!==map.image.height)throw Error(car.name+' mismatched mirror shard texture')
          const shader={...ShaderLib.standard}
          material.onBeforeCompile(shader)
          if(!shader.fragmentShader.includes('texture2D(normalMap,vNormalMapUv)')||!shader.fragmentShader.includes('normal=normalize(tbn*vec3(tilt,1.))')||!shader.fragmentShader.includes('outgoingLight=mix(outgoingLight,fissure.rgb,'))throw Error(car.name+' missing exterior shard reflections')
          for(const resource of [mesh.geometry,material,map,normalMap])resource.addEventListener('dispose',()=>released++)
        }
        const {position,normal,uv}=mesh.geometry.attributes
        if(position.array.byteOffset!==pane.positions.byteOffset||position.array.buffer!==pane.positions.buffer||position.count!==pane.positions.length/3)throw Error(car.name+' detached mirror fracture')
        if(normal.array.byteOffset!==pane.normals.byteOffset||normal.array.buffer!==pane.normals.buffer||normal.count!==position.count)throw Error(car.name+' detached mirror fracture normals')
        if(uv.count!==position.count||uv.array.some(value=>!(value>0&&value<1))||uv.getX(0)!==.5||uv.getY(0)!==.5)throw Error(car.name+' invalid mirror fracture mapping')
        if(Math.abs(mesh.material.opacity-Math.sqrt(scale))>1e-6)throw Error(car.name+' incorrect mirror fracture opacity')
        if(mesh.material.normalScale.toArray().some(value=>Math.abs(value-.048*Math.sqrt(scale))>1e-6))throw Error(car.name+' incorrect mirror fragment tilt')
      }
      for(const {positions,reference,normals,original,side:direction,flex,trim} of parts){
        if(direction!==side||total<=.23){
          if(positions.some((value,index)=>value!==reference[index]||normals[index]!==original[index]))throw Error(car.name+' deflected an intact mirror '+direction)
          continue
        }
        if(flex){
          if(!flex.includes(0)||!flex.includes(1)||flex.some(value=>!(value>=0&&value<=1)))throw Error(car.name+' invalid mirror seal weights')
          if(positions.some((value,index)=>!flex[Math.floor(index/3)]&&value!==reference[index]))throw Error(car.name+' detached mirror seal')
        }else if(trim){
          const rotation=new Euler(.023*scale,-side*.047*scale,0,'YXZ'),local=frame.clone().invert()
          for(let index=0;index<positions.length;index+=3){
            edge.fromArray(reference,index).sub(origin).applyQuaternion(local).applyEuler(rotation).applyQuaternion(frame).add(origin)
            if(edge.distanceTo(cross.fromArray(positions,index))>1e-6)throw Error(car.name+' detached mirror trim')
          }
        }else{
          const rest=facing(reference),tilted=facing(positions)
          const error=Math.abs(rest.angleTo(tilted)-Math.acos(Math.cos(.023*scale)*Math.cos(.047*scale)))
          if(!(error<.00001&&side*(tilted.x-rest.x)<0&&tilted.y<rest.y))throw Error(car.name+' incorrect mirror tilt '+face+' '+total+' error '+error)
          const samples=new Map()
          for(let index=0;index<positions.length;index+=3){
            const key=reference.subarray(index,index+3).join()+':'+original.subarray(index,index+3).join()
            const first=samples.get(key)
            if(first===undefined)samples.set(key,index)
            else if(normals[index]!==normals[first]||normals[index+1]!==normals[first+1]||normals[index+2]!==normals[first+2])throw Error(car.name+' split reflection normal on mirror surface')
          }
        }
      }
    }
    damage.restore()
    if(layer&&(released!==4||layer.parent))throw Error(car.name+' retained damaged mirror resources')
    for(const {positions,normals,reference,original} of parts){
      if(positions.some((value,index)=>value!==reference[index]||normals[index]!==original[index]))throw Error(car.name+' mirror repair failed')
    }
    const impact=(serial,forward)=>({[face]:1,total:1,contact:{serial,forward,right:side*car.width/2,sideShock:side*.81}})
    const remote=impact(1,-car.length*.5),direct=impact(2,-origin.z)
    Object.assign(direct.contact,{slideForward:14,paintRise:.06})
    damage.dent(remote)
    if(!(remote.mirrorHits[side]<.23)||pane.positions.some((value,index)=>value!==pane.reference[index]))throw Error(car.name+' rear scrape broke mirror')
    damage.dent(direct)
    const deflection=direct.mirrorHits[side],moved=pane.positions.slice()
    if(!(deflection>=.81)||direct.mirrorHits[-side]||moved.every((value,index)=>value===pane.reference[index]))throw Error(car.name+' missed strike on mirror mount')
    const pattern=direct.mirrorHits.pattern[side]
    if(!(pattern.up>0&&pattern.angle*side>0&&pattern.east*side>.25))throw Error(car.name+' mirror impact direction lost')
    if(!low&&body.getObjectByName('exterior-mirror-fracture').material.map.userData.pattern!==pattern)throw Error(car.name+' inconsistent inside and outside mirror pattern')
    damage.dent(direct)
    if(direct.mirrorHits[side]!==deflection)throw Error(car.name+' duplicate mirror strike')
    const settled=parts.map(({positions,normals})=>[positions.slice(),normals.slice()])
    const strike={load:.55,pulse:.75,clock:.08,resetSerial:1,after:2,peakAfter:2}
    direct.mirrorStrikes={[side]:strike}
    const sim={settings:{damage:true},damage:direct,clock:.101,resetSerial:1,car}
    const matches=(part,index)=>part.positions.every((value,item)=>value===settled[index][0][item]&&part.normals[item]===settled[index][1][item])
    damage.dent(direct,sim)
    if(!parts.every((part,index)=>part.side===side||matches(part,index)))throw Error(car.name+' vibration crossed to opposite mirror')
    if(pane.positions.every((value,index)=>value===moved[index]))throw Error(car.name+' missing exterior vibration')
    for(const part of assembly){
      const rest=settled[parts.indexOf(part)][0]
      if(part.flex&&part.positions.some((value,index)=>!part.flex[Math.floor(index/3)]&&value!==rest[index]))throw Error(car.name+' exterior vibration detached outer seal')
    }
    const oscillating=pane.positions.slice()
    damage.dent(direct,sim)
    if(pane.positions.some((value,index)=>value!==oscillating[index]))throw Error(car.name+' exterior vibration drift at rest')
    sim.resetSerial++
    damage.dent(direct,sim)
    if(!parts.every(matches))throw Error(car.name+' reset did not settle exterior mirror')
    strike.resetSerial=sim.resetSerial;strike.clock=.1;sim.clock=.169
    damage.dent(direct,sim)
    if(pane.positions.every((value,index)=>value===moved[index]))throw Error(car.name+' missing fresh exterior vibration')
    sim.clock=.421
    damage.dent(direct,sim)
    if(!parts.every(matches))throw Error(car.name+' exterior mirror did not return to stable angle')
    delete direct.mirrorStrikes
    const repeated=impact(3,-origin.z+.25)
    repeated.contact.slideForward=-18
    damage.dent(repeated)
    if(repeated.mirrorHits.pattern[side]!==pattern)throw Error(car.name+' repeated strike moved mirror fracture')
    damage.restore()
    if(remote.mirrorHits||direct.mirrorHits)throw Error(car.name+' retained mirror impact projection')
    const replay={...direct,priorContacts:[remote]}
    damage.dent(replay)
    if(replay.mirrorHits[side]!==deflection||moved.some((value,index)=>value!==pane.positions[index]))throw Error(car.name+' missed grouped mirror impact')
    if(replay.mirrorHits.pattern[side].seed!==pattern.seed)throw Error(car.name+' inconsistent mirror fracture replay')
    damage.restore()
    if(car.type==='F'){
      const wheel=impact(1,-origin.z)
      wheel.contact.tyreFirst=true
      damage.dent(wheel)
      if(Math.abs(wheel.mirrorHits[side]-.44*.81)>1e-8)throw Error(car.name+' wheel strike transmitted incorrect mirror load')
      damage.restore()
    }
  }
  return 2
}

export function checkJoints(body,car,damage){
  const meshes=body.children.filter(mesh=>mesh.isMesh)
  const points=meshes.map(mesh=>mesh.geometry.attributes.position.array)
  const count=points.reduce((sum,buffer)=>sum+buffer.length/3,0)
  const buckets=new Uint32Array(1<<18),next=new Uint32Array(count)
  const groups=new Uint32Array(count),offsets=new Uint32Array(count),links=new Uint32Array(count)
  let same=0,cross=0,size=0
  function equal(buffer,item,index){
    const source=points[groups[index]],offset=offsets[index]
    return buffer[item]===source[offset]&&buffer[item+1]===source[offset+1]&&buffer[item+2]===source[offset+2]
  }
  for(const [group,buffer] of points.entries())for(let item=0;item<buffer.length;item+=3){
    const key=buffer[item]+buffer[item+1]*31+buffer[item+2]*127
    const hash=Math.imul(Math.floor(key*16777216),0x9e3779b1)>>>14
    let link=buckets[hash]
    while(link&&!equal(buffer,item,link-1))link=next[link-1]
    groups[size]=group;offsets[size]=item
    if(link){
      links[size]=link
      if(meshes[groups[link-1]].material===meshes[group].material)same++
      else cross++
    }else{
      next[size]=buckets[hash]
      buckets[hash]=size+1
    }
    size++
  }
  for(const sign of [-1,1]){
    const total=sign<0?.54:.96
    const contact={right:car.width*.34*sign,forward:car.base*.28*sign,paintRise:.12*sign}
    damage.dent({front:total,rear:total,left:total,right:total,total,contact})
    for(let index=0;index<count;index++){
      const link=links[index]
      if(!link||equal(points[groups[index]],offsets[index],link-1))continue
      throw Error(car.name+' separated joint '+groups[index]+':'+offsets[index]/3+' and '+groups[link-1]+':'+offsets[link-1]/3+' at '+total)
    }
  }
  damage.restore()
  return {same,cross}
}

export function checkImpactAngles(body,car,damage,single=true,paired=false){
  const panels=body.children.filter(mesh=>mesh.isMesh).map(({geometry})=>{
    const positions=geometry.attributes.position.array
    return {positions,original:positions.slice()}
  })
  const edge=new Vector3(),before=new Vector3(),after=new Vector3()
  let minimum=1,triangles=0,impacts=0
  function strike(face,total,right,forward,paintRise,slideUp=0){
    damage.dent({[face]:total,total,contact:{right,forward,paintRise,slideUp,slideForward:8,slideRight:8}})
    impacts++
    for(const [panel,{positions,original}] of panels.entries()){
      for(let index=0;index<original.length;index+=9){
        let changed=false
        for(let item=index;item<index+9;item++)if(original[item]!==positions[item]){changed=true;break}
        if(!changed)continue
        const square=triangleCross(original,index,edge,before).lengthSq()
        if(square<=1e-18)continue
        const ratio=triangleCross(positions,index,edge,after).dot(before)/square
        if(!(Number.isFinite(ratio)&&ratio>0&&after.lengthSq()>square*1e-10)){
          throw Error(car.name+' invalid triangle '+JSON.stringify({face,total,right,forward,paintRise,panel,index,ratio}))
        }
        minimum=Math.min(minimum,ratio);triangles++
      }
    }
    damage.restore()
  }
  for(const end of [-1,1])for(const side of [-1,1]){
    const bumper=end>0?'front':'rear',door=side>0?'right':'left'
    if(single)for(const total of [.18,.52,.9]){
      strike(bumper,total,side*car.width*.365,end*car.length*.5,side*end*.06)
      strike(door,total,side*car.width*.5,end*car.base*.24,-side*end*.06)
    }
    if(paired){
      const across=side*car.width*.38,along=end*car.base*.38,height=side*end*.081
      damage.dent({[bumper]:.48,total:.48,contact:{right:-across,forward:end*car.length*.5,paintRise:-height,slideUp:1.6,slideRight:8}})
      strike(bumper,.96,across,end*car.length*.5,height,-1.6)
      damage.dent({[door]:.72,total:.72,contact:{right:side*car.width*.5,forward:-along,paintRise:height,slideUp:-1.6,slideForward:8}})
      strike(door,.99,side*car.width*.5,along,-height,1.6)
    }
  }
  if(!triangles)throw Error(car.name+' no triangles moved')
  return {impacts,triangles,minimum}
}

function checkCarbonEdge(car,position,weight){
  const parent=new Group(),paint=new MeshPhysicalMaterial(),black=new MeshStandardMaterial()
  const front=car.id===36,build=front?nismo:gt3
  build({parent,car,paint,black,glass:black.clone(),silver:black.clone(),red:black.clone(),white:black.clone(),radius:car.wheelRadius??.35,low:false})
  const curves=parent.children.filter(mesh=>mesh.name==='door-edge').map(mesh=>mesh.geometry.parameters.path)
  const seams=[-1,1].map(side=>curves.find(path=>{
    const probe=path.getPoint(.65)
    return probe.x*side>0&&(front?probe.z<0:probe.z>0)
  }).getPoints(1000))
  const point=new Vector3(),end=new Vector3(),materials=new Set()
  parent.traverse(mesh=>{
    if(mesh.isMesh){mesh.geometry.dispose();materials.add(mesh.material)}
  })
  for(const material of materials)material.dispose()
  let count=0,worst=0
  const coverage=[0,0],base=front?.29:.22
  for(let index=0;index<position.count;index++){
    const next=index%3===2?index-2:index+1
    const first=weight.getX(index),last=weight.getX(next)
    if((first-.5)*(last-.5)>=0)continue
    point.fromBufferAttribute(position,index).lerp(end.fromBufferAttribute(position,next),(.5-first)/(last-first))
    if(Math.abs(point.x)<.72||point.y<base||point.y>.69)continue
    if(front?(point.z<-.82||point.z>-.68):(point.z<.27||point.z>.62))continue
    const side=point.x<0?0:1,seam=seams[side]
    coverage[side]|=1<<Math.min(4,Math.floor(5*(point.y-base)/(.69-base)))
    const closest=seam.reduce((best,sample)=>Math.abs(sample.y-point.y)<Math.abs(best.y-point.y)?sample:best)
    worst=Math.max(worst,Math.abs(point.z-closest.z))
    const backing=panelComposite(car),center=(1+backing)*.5
    const audible=collisionComposite(car,-point.z,point.x,point.y)
    if(Math.abs(audible-center)>.002*(1-backing)/(front?.18:.22))throw Error(car.name+' collision audio missed door edge')
    count++
  }
  if(count<30||coverage.some(mask=>mask!==31)||worst>.002)throw Error(car.name+' carbon zone seam mismatch '+worst*1000+' mm at '+count+' samples, coverage '+coverage)
}

export function checkDamageMaterials(rig,car,low,damage){
  const {body}=rig,materials=new Set(),shared=new Set()
  for(const mesh of body.children){
    if(!mesh.isMesh||mesh.material!==rig.finish[1])continue
    const {position,panelCarbon,panelAramid}=mesh.geometry.attributes
    if(car.id===15){
      if(!panelAramid?.normalized||panelAramid.count!==position.count||panelAramid.itemSize!==1||!mesh.material.userData.panelAramid)throw Error('GT3 R missing aramid wheel arches')
      const arches=[0,0,0,0]
      let other=0
      for(let index=0;index<position.count;index++){
        if(!panelAramid.getX(index)){other++;continue}
        const side=position.getX(index),depth=position.getZ(index)
        if(Math.abs(side)<car.width*.34||Math.abs(Math.abs(depth)-car.base*.5)>.55)throw Error('GT3 R aramid outside a wheel arch')
        arches[(side>0?1:0)+(depth>0?2:0)]++
      }
      if(arches.some(count=>count<100)||other<100)throw Error('GT3 R missing a wheel arch or adjacent carbon panel')
    }else if(panelAramid||mesh.material.userData.panelAramid)throw Error(car.name+' inherited aramid wheel arches')
    if(![33,36,60,61].includes(car.id)){
      if(panelCarbon||mesh.material.userData.panelCarbon)throw Error(car.name+' inherited GT3 carbon zones')
      continue
    }
    if(!panelCarbon?.normalized||panelCarbon.count!==position.count||panelCarbon.itemSize!==1||!mesh.material.userData.panelCarbon)throw Error(car.name+' missing carbon zones')
    const samples=[0,0,0,0,0]
    for(let index=0;index<position.count;index++){
      const side=Math.abs(position.getX(index)),height=position.getY(index),depth=position.getZ(index)
      let zone=-1
      if(car.id===36){
        if(side>.8&&Math.abs(depth)<.2&&height>.36&&height<.54)zone=0
        else if(side>.8&&depth<-1.12&&depth>-1.48&&height>.75&&height<.84)zone=1
        else if(side<.38&&depth<-1.59&&depth>-1.91&&height>.74&&height<.86)zone=2
        else if(side<.39&&depth>1.88&&depth<2.08&&height>.97)zone=3
        else if(side<.6&&depth>2.21&&height>.4&&height<.56)zone=4
      }else if(side>.8&&Math.abs(depth)<.2&&height>.36&&height<.54)zone=0
      else if(side>.8&&depth<-.92&&depth>-1.41&&height>.75&&height<.84)zone=1
      else if(side<.38&&depth<-1.59&&depth>-1.91&&height>.57&&height<.68)zone=2
      else if(side<.4&&depth>.66&&depth<.742&&height>1.19)zone=3
      else if(side<.49&&depth>1.97&&height>.24&&height<.51)zone=4
      if(zone<0)continue
      const expected=car.id===36?zone!==0:zone===2||car.id===33&&zone!==4
      if(panelCarbon.getX(index)!==Number(expected))throw Error(car.name+' incorrect material at zone '+zone)
      if(collisionComposite(car,-depth,side,height)!==(expected?1:panelComposite(car)))throw Error(car.name+' incorrect collision sound at zone '+zone)
      samples[zone]++
    }
    if(samples.some(count=>!count))throw Error(car.name+' incomplete panel material samples '+samples)
    if(car.id===33||car.id===36)checkCarbonEdge(car,position,panelCarbon)
  }
  rig.root.traverse(node=>{
    if(!node.isMesh)return
    if(node.parent===body)materials.add(node.material)
    else shared.add(node.material)
  })
  const initialMaterials=new Map(body.children.filter(mesh=>mesh.isMesh).map(mesh=>[mesh,mesh.material]))
  const state={front:.84,rear:.8,left:.52,right:.69,total:1,corners:[.95,.81,.79,.95]}
  const sim={clock:0,speed:41,progress:1100,yaw:0,side:0,road:{yaw:0},path:{track:{id:'MC',length:3337}},settings:{damage:true,wet:true}}
  const rival=low?{distance:1100,heading:0,speed:41,side:0,road:sim.road}:null
  if(!low){wetFinish([rig],true);updateWetFinish(rig,0,0,41)}
  damage.dent({total:0},sim,rival)
  sim.clock=3.8
  if(low)rival.distance=1695
  else{sim.progress=1695;updateWetFinish(rig,sim.clock,1,41)}
  damage.dent(state,sim,rival)
  let detached=0,released=0
  for(const [mesh,original] of initialMaterials){
    if(mesh.material===original)continue
    if(!shared.has(original)||!original.userData.panelFollower||!mesh.material.userData.panelFollower)throw Error(car.name+' replaced an unshared body material')
    materials.add(mesh.material)
    detached++
    mesh.material.addEventListener('dispose',()=>released++)
  }
  const stats={paint:0,glass:0,followers:0,restBytes:0}
  for(const mesh of body.children){
    const attributes=mesh.geometry?.attributes
    const rest=attributes?.panelRest
    if(attributes?.glassPane){
      if(attributes.glassPane.count!==attributes.position.count||mesh.material===rig.body.userData.glazing&&attributes.glassPane.array.BYTES_PER_ELEMENT!==1)throw Error(car.name+' incorrect glass partition buffer')
      stats.restBytes+=attributes.glassPane.array.byteLength
    }
    if(!rest||rest===attributes.position)continue
    if(rest.version||rest.count!==attributes.position.count||rest.itemSize!==3)throw Error('Invalid scuff coordinates on '+car.name)
    stats.restBytes+=rest.array.byteLength
  }
  let films=0,sills=0
  let motion
  for(const material of materials){
    const shader={...(material.isMeshPhysicalMaterial?ShaderLib.physical:material.isMeshBasicMaterial?ShaderLib.basic:ShaderLib.standard),uniforms:{}}
    material.onBeforeCompile(shader)
    const {panelMotion,scuffMoisture,crackMoisture}=shader.uniforms
    const lensWater=shader.uniforms.coverMoisture??shader.uniforms.lampMoisture
    if(lensWater){
      const amounts=lensWater.value.toArray()
      if(material.userData.lampCover==='front'&&(amounts[2]||amounts[3]))throw Error(car.name+' front cover inherited rear lamp water')
      if(material.userData.lampCover==='front')amounts.length=2
      if(amounts.some(amount=>Math.abs(amount-Math.exp(-3.8/4.4))>1e-8))throw Error(car.name+' first impact lost retained lamp water')
    }
    if(material.userData.panelCarbon&&(!shader.vertexShader.includes('carbonWeight=panelCarbon;')||!shader.fragmentShader.includes('smoothstep(.48,.52,carbonWeight)')))throw Error('GT3 material zones disconnected from scuff shader')
    if(material.userData.panelAramid&&(shader.uniforms.panelComposite?.value!==1||!shader.vertexShader.includes('aramidWeight=panelAramid;')||!shader.fragmentShader.includes('aramidWeight*weaveDetail')))throw Error('GT3 R wheel arches disconnected from scuff shader')
    if(material.userData.panelFilm){
      if(car.id!==33||!scuffMoisture||!panelMotion||!material.userData.panelCarbon||shared.has(material))throw Error('Unexpected livery scuff material')
      if(shader.uniforms.underFilm?.value!==rig.finish[1].color||!shader.fragmentShader.includes('diffuseColor.rgb,underFilm,rubbedFilm'))throw Error('Door stripe failed to expose player paint')
      for(const mesh of body.children){
        if(mesh.material!==material)continue
        const {panelRest,panelCarbon}=mesh.geometry.attributes
        if(!panelRest||panelCarbon?.count!==panelRest.count)throw Error('GT3 RS film missing a layer')
        // Measure from the curved sill. The detailed stripe includes the
        // lettering above the continuous band used on distant cars.
        const height=low?.08144:.13186,coverage=[0,0]
        for(let index=0;index<panelRest.count;index++){
          const x=panelRest.getX(index),z=panelRest.getZ(index)
          const rise=panelRest.getY(index)-(.267+.008*z-.004*z*z)
          if(Math.abs(x)<.79||Math.abs(z)>.82||rise<-.001||rise>height+.001)throw Error('GT3 RS film escaped the door stripe')
          coverage[Number(x>0)]|=(rise<.001?1:0)|(rise>height-.001?2:0)
        }
        if(coverage.some(mask=>mask!==3))throw Error('GT3 RS film lost a side or an edge')
      }
      films++
    }
    if(panelMotion){
      motion??=panelMotion.value
      if(motion!==panelMotion.value)throw Error(car.name+' has independent panel motion on connected trim')
    }
    if(material.userData.trimScuffs&&(!scuffMoisture||!panelMotion||shared.has(material)))throw Error(car.name+' invalid or shared trim scuff shader')
    if(material.userData.panelFollower){
      if(shared.has(material)===!!panelMotion)throw Error(car.name+' invalid follower or shared material override')
      if(scuffMoisture){
        if(!panelMotion||![15,36].includes(car.id)||!shader.uniforms.sillHeight||!shader.fragmentShader.includes('grooveSlope*=sillZone;'))throw Error(car.name+' scuffs reached a different liner')
        const counts=[0,0]
        for(const mesh of body.children){
          if(mesh.material!==material)continue
          const rest=mesh.geometry.attributes.panelRest
          for(let index=0;index<rest.count;index++){
            if(Math.abs(rest.getZ(index))>.55||Math.abs(rest.getX(index))<car.width*.415||rest.getY(index)>.214||rest.getY(index)<.07)continue
            counts[rest.getX(index)>0?1:0]++
          }
        }
        if(Math.min(...counts)<90)throw Error(car.name+' incomplete carbon sill geometry')
        sills++
      }
      if(panelMotion)stats.followers++
    }
    if(!scuffMoisture&&!crackMoisture)continue
    if(scuffMoisture){
      const road=[33,36,44,45,46,47,48,49,51,52,53,54,55,56,57,58,59,60,61].includes(car.id)
      if(shader.uniforms.roadSkin.value!==Number(road))throw Error(car.name+' incorrect road car material map')
      if(!shader.fragmentShader.includes('paintLoss*=smoothstep(.25,.63,abrasion)'))throw Error(car.name+' exposed substrate before the top coat was breached')
      if(!material.userData.panelFilm&&shader.uniforms.underFilm)throw Error(car.name+' retained another car’s livery')
    }
    const target=scuffMoisture?.value??crackMoisture.value
    const expected=scuffMoisture?.54+.46*Math.exp(-1):Math.exp(-3.8*(1+1.6*Math.tanh(1))/2.65)
    if(!(Math.abs(target-expected)<1e-8))throw Error(car.name+' incorrect tunnel moisture '+target+' expected '+expected)
    if(shader.fragmentShader.match(/uniform vec2 damageSpray;/g)?.length!==1)throw Error(car.name+' missing or duplicated damage spray')
    if(scuffMoisture)stats.paint++
    if(crackMoisture)stats.glass++
  }
  if(!stats.paint||stats.glass!==(car.type==='F'?0:1))throw Error(car.name+' missing or duplicated damage materials')
  damage.restore()
  if(released!==detached||[...initialMaterials].some(([mesh,original])=>mesh.material!==original))throw Error(car.name+' failed to restore shared body materials')
  if(body.children.some(mesh=>mesh.geometry?.attributes.panelRest||mesh.geometry?.attributes.glassPane))throw Error(car.name+' retained rest coordinates after repair')
  if(!low)wetFinish([rig],false)
  if(films!==(car.id===33?1:0))throw Error('Unexpected door stripe count for '+car.name)
  if(sills!==Number(car.id===15||car.id===36))throw Error('Unexpected sill count for '+car.name)
  return stats
}

export function checkRays(car,point,wipers,anchor,previous){
  const {rays}=point
  if(!(rays?.length>0&&rays.length<=11))throw Error(car.name+' missing projected rays')
  const sample=new Vector3()
  const radius=.066+point.strain*.38
  for(const ray of rays){
    const tip=ray.points.at(-1)
    if(!tip||tip.across!==ray.across||tip.height!==ray.height)throw Error(car.name+' invalid ray tip')
    if(ray.fork.length&&!ray.points.includes(ray.fork[0]))throw Error(car.name+' detached fork')
    for(const path of [ray.points,ray.fork,...ray.rings]){
      if(path!==ray.points&&path.length===1)throw Error(car.name+' empty fracture segment')
      let last=0
      for(const vertex of path){
        if(!(Math.abs(vertex.across)<=1&&vertex.height>=0&&vertex.height<=1))throw Error(car.name+' vertex outside windshield')
        const distance=wipers.sample(sample,vertex.across,vertex.height).distanceTo(anchor)
        if(!(distance<=radius+.00002))throw Error(car.name+' ray beyond crack radius')
        if(path===ray.points&&distance<last-.00002)throw Error(car.name+' inverted crack')
        last=distance
      }
    }
  }
  if(!previous)return
  const same=(first,second)=>first.across===second?.across&&first.height===second?.height
  const extent=tip=>wipers.sample(sample,tip.across,tip.height).distanceTo(anchor)
  for(const early of previous.rays){
    const grown=rays.find(ray=>ray.sector===early.sector)
    if(!grown)throw Error(car.name+' lost a radial crack')
    for(const branch of ['points','fork']){
      if(grown[branch].length<early[branch].length)throw Error(car.name+' crack shrank at '+branch)
      if(early[branch].length&&extent(grown[branch].at(-1))+.00002<extent(early[branch].at(-1)))throw Error(car.name+' crack tip receded at '+branch+' in sector '+early.sector)
      for(let index=0;index<early[branch].length-1;index++){
        if(!same(early[branch][index],grown[branch][index]))throw Error(car.name+' crack shifted at '+branch)
      }
    }
    for(const arc of early.rings){
      if(!grown.rings.some(next=>{
        const start=next.findIndex(point=>same(arc[0],point))
        return start>=0&&arc.every((point,index)=>same(point,next[start+index]))
      }))throw Error(car.name+' fracture ring moved in sector '+early.sector+' at strain '+point.strain)
    }
  }
}

export function checkScreenMesh(body,car,damage,renderer,firstOffset=-.46,secondOffset=.52){
  const {wipers,glazing}=body.userData
  if(!wipers?.sample)return {id:car.id,name:car.name,available:false}
  const hit={front:.6,total:.6,contact:{right:firstOffset,forward:car.length*.5}}
  damage.dent(hit)
  const first=hit.windshieldHits?.[0]
  hit.contact.right=secondOffset;hit.front=hit.total=.93
  damage.dent(hit)
  const shader={uniforms:{},vertexShader:'',fragmentShader:''}
  glazing.onBeforeCompile(shader,renderer)
  const anchors=shader.uniforms.glassBreaks.value
  const points=hit.windshieldHits??[]
  const error=points.map((point,index)=>wipers.sample(new Vector3(),point.across,point.height).distanceTo(anchors[index*4]))
  const correct=first?.across*firstOffset>0&&points.length===2&&points[1].across*secondOffset>0&&error.every(distance=>distance<=.004)
  const {panelRest:glass,glassPane:labels}=body.children.find(mesh=>mesh.material===glazing).geometry.attributes
  const panes=shader.uniforms.crackPanes.value
  if(!labels||labels.count!==glass.count||labels.itemSize!==1||labels.normalized)throw Error(car.name+' invalid glass partition')
  if(panes[0]!==panes[4])throw Error(car.name+' windshield split at centreline')
  const triangle=new Triangle(),sample=new Vector3(),target=new Vector3()
  let interior=0
  if(correct)points.forEach((point,index)=>{
    const anchor=anchors[index*4]
    let closest=Infinity,corner=Infinity
    target.copy(anchor)
    for(let vertex=0;vertex<glass.count;vertex+=3){
      if(labels.getX(vertex)!==panes[index*4])continue
      triangle.a.fromBufferAttribute(glass,vertex)
      triangle.b.fromBufferAttribute(glass,vertex+1)
      triangle.c.fromBufferAttribute(glass,vertex+2)
      corner=Math.min(corner,triangle.a.distanceToSquared(target),triangle.b.distanceToSquared(target),triangle.c.distanceToSquared(target))
      triangle.closestPointToPoint(target,sample)
      closest=Math.min(closest,sample.distanceToSquared(target))
    }
    if(!(closest<1e-12))throw Error(car.name+' fracture left glass surface by '+Math.sqrt(closest)*1000+' mm')
    if(corner>1e-10)interior++
    checkRays(car,point,wipers,anchor,index===0&&first)
  })
  const detail=correct?null:{firstOffset,secondOffset,points:points.map(({across,height})=>[across,height]),anchors:[anchors[0].toArray(),anchors[4].toArray()]}
  const rays=points.flatMap(point=>point.rays)
  let growth=0
  if(correct&&!renderer){
    let previous=points
    for(const amount of [.931,.932,.936,.945,.954,.963,.974,.98,.99,1]){
      hit.front=hit.total=amount
      damage.dent(hit)
      if(hit.windshieldHits?.length!==2)throw Error(car.name+' lost a windshield hit during crack growth')
      for(const [index,impact] of hit.windshieldHits.entries()){
        const prior=previous[index]
        if(impact.across!==prior.across||impact.height!==prior.height||impact.strain<prior.strain)throw Error(car.name+' impact moved or faded')
        if(impact.strain===prior.strain&&impact.rays!==prior.rays)throw Error(car.name+' saturated glass regenerated its rays')
        checkRays(car,impact,wipers,anchors[4*index],prior)
        growth++
      }
      previous=hit.windshieldHits
    }
  }
  damage.restore()
  if(hit.windshieldHits)throw Error(car.name+' retained points')
  return {id:car.id,name:car.name,available:true,correct,growth,interior,error:Math.max(0,...error),detail,rays:rays.length,forks:rays.filter(ray=>ray.fork.length).length,rings:rays.reduce((count,ray)=>count+ray.rings.length,0)}
}

export function checkLampSurface(body,car,low,damage,renderer){
  const result={samples:0,misses:[],error:0,replayed:0,windows:0}
  const glass=body.userData.glazing
  if(glass){
    const state={front:0,rear:0,left:.63,right:.63,total:.79,contact:{serial:1,forward:car.base*.385,right:0}}
    damage.dent(state)
    const shader={uniforms:{},vertexShader:'',fragmentShader:''}
    glass.onBeforeCompile(shader,renderer)
    const mesh=body.children.find(mesh=>mesh.material===glass)
    const {glassPane,panelRest}=mesh.geometry.attributes
    const {crackPanes,glassBreaks}=shader.uniforms
    const paneTriangle=new Triangle(),candidate=new Vector3(),nearest=new Vector3()
    function checkSurface(slot){
      const anchor=glassBreaks.value[slot],pane=crackPanes.value[slot]
      candidate.copy(anchor)
      let error=Infinity
      for(let vertex=0;vertex<glassPane.count;vertex+=3){
        if(glassPane.getX(vertex)!==pane)continue
        paneTriangle.a.fromBufferAttribute(panelRest,vertex)
        paneTriangle.b.fromBufferAttribute(panelRest,vertex+1)
        paneTriangle.c.fromBufferAttribute(panelRest,vertex+2)
        paneTriangle.closestPointToPoint(candidate,nearest)
        error=Math.min(error,nearest.distanceToSquared(candidate))
        if(error<1e-18)break
      }
      if(!(error<1e-12))throw Error(car.name+' glass anchor left its pane by '+Math.sqrt(error)*1000+' mm')
      const east=shader.uniforms.glassAcross.value[slot],rise=shader.uniforms.glassRise.value[slot]
      if(!(Math.abs(east.lengthSq()-1)+Math.abs(rise.lengthSq()-1)+Math.abs(east.dot(rise))<1e-6))throw Error(car.name+' invalid pane tangent at slot '+slot)
    }
    const bounds=new Map()
    for(let index=0;index<glassPane.count;index++){
      const pane=glassPane.getX(index),east=panelRest.getX(index)
      const limits=bounds.get(pane)??[Infinity,-Infinity,Infinity]
      limits[0]=Math.min(limits[0],east);limits[1]=Math.max(limits[1],east)
      limits[2]=Math.min(limits[2],panelRest.getZ(index))
      bounds.set(pane,limits)
    }
    damage.dent({...state,left:.96,right:.96,total:.99,contact:{serial:2,forward:-car.base*.385,right:0}})
    for(const slot of [2,3,6,7]){
      const hit=glassBreaks.value[slot]
      if(!hit.w)continue
      checkSurface(slot)
      const [minimum,maximum]=bounds.get(crackPanes.value[slot])
      if(slot%2?minimum<-.001:maximum>.001)throw Error(car.name+' side impact transferred to a screen')
    }
    for(const slot of [2,3]){
      const expected=[...bounds.values()].some(([minimum,maximum])=>slot===2?maximum<-.001:minimum>.001)
      if(expected!==!!glassBreaks.value[slot].w)throw Error(car.name+' incorrect side glazing in slot '+slot)
    }
    const rearPanes=[...bounds].filter(([,limits])=>limits[0]<-.001&&limits[1]>.001&&limits[2]>0)
    damage.dent({...state,rear:.67,total:.96,contact:{serial:3,forward:-car.length*.5,right:-car.width*.4}})
    damage.dent({...state,rear:1,total:1,contact:{serial:4,forward:-car.length*.5,right:car.width*.4}})
    for(const slot of [1,5]){
      const anchor=glassBreaks.value[slot]
      if(!!anchor.w!==!!rearPanes.length||anchor.w&&!rearPanes.some(([label])=>label===crackPanes.value[slot]))throw Error(car.name+' rear collision missed rear glass in slot '+slot)
      if(anchor.w)checkSurface(slot)
    }
    damage.restore()
  }
  const original=new Map(body.children.filter(mesh=>mesh.material===glass).map(mesh=>[mesh.geometry,mesh.geometry.attributes.position.array.slice()]))
  const bound=new Map()
  damage.dent({front:.13,rear:.16,total:.23})
  for(const mesh of body.children){
    if(mesh.material===glass&&mesh.geometry.attributes.panelRest)throw Error(car.name+' bound glass coordinates before fracture')
    if(mesh.material?.userData.headLight||mesh.material?.userData.tailLight)throw Error(car.name+' dimmed lamps on light contact')
  }
  damage.dent({front:.36,rear:.36,total:.45,corners:[.36,.36,.36,.36]})
  for(const mesh of body.children){
    if(mesh.material!==glass&&mesh.geometry?.attributes.glassPane)throw Error(car.name+' partitioned an unbroken lamp')
    const power=mesh.material?.userData.headLight??mesh.material?.userData.tailLight
    if(power&&!(power.x>.93&&power.x<1&&power.y>.93&&power.y<1))throw Error(car.name+' incorrect lamp brightness before cracking')
  }
  damage.restore()
  function verifyBindings(repeat){
    for(const [geometry,initial] of original){
      const {panelRest,position}=geometry.attributes
      if(!panelRest||panelRest!==position&&panelRest.version||panelRest.array.some((value,index)=>value!==initial[index]))throw Error(car.name+' lost original optical coordinates')
      if(repeat&&bound.get(geometry)!==panelRest&&bound.get(geometry)!==position)throw Error(car.name+' replaced fixed optical coordinates')
      bound.set(geometry,panelRest)
      if(!repeat)result.windows++
    }
  }
  const point=new Vector3(),closest=new Vector3(),triangle=new Triangle()
  const normal=new Vector3(),basis=new Vector3(),phases=new Map(),restFrames=new Map(),repairs=[]
  const restPoint=new Vector3(),restEast=new Vector3(),restUp=new Vector3(),weights=new Vector3(),restTriangle=new Triangle()
  const state={total:.95,front:.81,rear:.83,left:.57,right:.64,corners:[.9,.89,.87,.91],contact:{serial:1,right:.28,forward:car.length*.38,paintRise:.035}}
  const initial={...state},frames=new Map()
  function frame(shader){
    const {uniforms}=shader
    return JSON.stringify([uniforms.lampHits??uniforms.coverHits,uniforms.lampAcross??uniforms.coverAcross,uniforms.lampRise??uniforms.coverRise,uniforms.lampAngles??uniforms.coverAngles,uniforms.lampFrame??uniforms.coverFrame,uniforms.lampPanes??uniforms.coverPanes])
  }
  for(const repeat of [false,true]){
    if(repeat)Object.assign(state,{front:1,rear:1,left:.99,right:1,contact:{serial:2,right:-.71,forward:-car.length*.41,paintRise:-.025}})
    damage.dent(state)
    verifyBindings(repeat)
    const materials=new Set(body.children.map(mesh=>mesh.material).filter(material=>material&&(material.userData.lampCover||material.userData.headLight||material.userData.tailLight)))
    for(const material of materials){
      const tilt=material.userData.beamTilt
      if(tilt){
        const front=!!material.userData.headLight
        for(const slot of [0,1]){
          const slope=tilt.getComponent(slot*2),rise=tilt.getComponent(slot*2+1)
          if(!Number.isFinite(slope+rise)||Math.abs(slope)>.145||Math.abs(rise)>.105||(!slope&&!rise))result.misses.push({low,repeat,slot,front,slope,rise})
        }
      }
      const shader={...(material.userData.lampCover?ShaderLib.standard:ShaderLib.basic),uniforms:{}}
      material.onBeforeCompile(shader,renderer)
      if(tilt){
        if(!shader.vertexShader.includes('panelRest.z/lampPower.z')||!shader.vertexShader.includes('smoothstep(-.12,.12,panelRest.x)'))throw Error(car.name+' lamp brightness follows deformed body bounds')
        for(const mesh of body.children)if(mesh.material===material&&!mesh.geometry.attributes.panelRest)throw Error(car.name+' missing initial emitter coordinates')
      }
      const hits=shader.uniforms.lampHits?.value??shader.uniforms.coverHits?.value
      if(!hits)continue
      if(!shader.fragmentShader.includes('lensBead(plane,footprint,')||!shader.vertexShader.includes('=panelRest;'))throw Error(car.name+' detached water on lamp cracks')
      const across=shader.uniforms.lampAcross?.value??shader.uniforms.coverAcross.value
      const rise=shader.uniforms.lampRise?.value??shader.uniforms.coverRise.value
      const angles=shader.uniforms.lampAngles?.value??shader.uniforms.coverAngles.value
      const bindings=(shader.uniforms.lampFrame??shader.uniforms.coverFrame).value
      const panes=(shader.uniforms.lampPanes??shader.uniforms.coverPanes).value
      const water=shader.uniforms.lampMoisture?.value??shader.uniforms.coverMoisture?.value
      const power=shader.uniforms.coverPower?.value
      if(repeat)repairs.push({hits,across,rise,angles,frames:bindings,water,power,panes})
      if(!repeat)restFrames.set(material,bindings.map(binding=>binding.clone()))
      else if(bindings.some((binding,index)=>!binding.equals(restFrames.get(material)[index])))throw Error(car.name+' lamp fracture changed material coordinates')
      if(!repeat)phases.set(material,angles.clone())
      else if(!angles.equals(phases.get(material)))throw Error(car.name+' lamp crack rotated within the surface after a second impact')
      if(repeat)frames.set(material,frame(shader))
      hits.forEach((hit,slot)=>{
        if(!hit.w)return
        result.samples++
        point.copy(hit)
        const east=across[slot],up=rise[slot]
        const frame=bindings[slot].elements
        restPoint.fromArray(frame,0);restEast.fromArray(frame,3);restUp.fromArray(frame,6)
        if(Math.abs(restEast.lengthSq()-1)+Math.abs(restUp.lengthSq()-1)+Math.abs(restEast.dot(restUp))>1e-6)throw Error(car.name+' invalid initial lamp crack basis at '+slot)
        if(!(Math.abs(east.lengthSq()-1)+Math.abs(up.lengthSq()-1)+Math.abs(east.dot(up))<1e-6))throw Error(car.name+' invalid lamp crack basis at '+slot)
        basis.crossVectors(east,up)
        let error=Infinity,tangent=0,drift=Infinity
        for(const mesh of body.children){
          if(mesh.material!==material)continue
          const vertices=mesh.geometry.attributes.position.array
          const rest=mesh.geometry.attributes.panelRest?.array
          const labels=mesh.geometry.attributes.glassPane?.array
          if(!labels||labels.length!==vertices.length/3)throw Error(car.name+' missing lamp pane boundaries')
          if(!rest)throw Error(car.name+' missing lamp rest coordinates')
          for(let offset=0;offset<vertices.length;offset+=9){
            if(labels[offset/3]!==panes.getComponent(slot))continue
            if(labels[offset/3+1]!==labels[offset/3]||labels[offset/3+2]!==labels[offset/3])throw Error(car.name+' inconsistent lamp pane boundary')
            triangle.a.fromArray(vertices,offset);triangle.b.fromArray(vertices,offset+3);triangle.c.fromArray(vertices,offset+6)
            if(!triangle.getArea())continue
            triangle.closestPointToPoint(point,closest)
            const distance=closest.distanceTo(point)
            if(distance<1e-6){
              tangent=Math.max(tangent,Math.abs(triangle.getNormal(normal).dot(basis)))
              restTriangle.a.fromArray(rest,offset);restTriangle.b.fromArray(rest,offset+3);restTriangle.c.fromArray(rest,offset+6)
              if(triangle.getBarycoord(closest,weights)){
                closest.copy(restTriangle.a).multiplyScalar(weights.x).addScaledVector(restTriangle.b,weights.y).addScaledVector(restTriangle.c,weights.z)
                drift=Math.min(drift,closest.distanceTo(restPoint))
              }
            }
            error=Math.min(error,distance)
          }
        }
        result.error=Math.max(result.error,error)
        const front=material.userData.lampCover?slot<2:!!material.userData.headLight
        if(!(error<.000001&&drift<.000001&&tangent>1-1e-6)||(hit.x>0)!==!!(slot%2)||(hit.z<0)!==front)result.misses.push({low,repeat,slot,front,error,tangent,drift})
      })
    }
  }
  damage.restore()
  damage.dent({...state,priorContacts:[initial]})
  for(const [material,reference] of frames){
    const shader={uniforms:{},vertexShader:'',fragmentShader:''}
    material.onBeforeCompile(shader,renderer)
    if(frame(shader)!==reference)throw Error(car.name+' lamp crack changed while processing impacts in a batch')
    result.replayed+=(shader.uniforms.lampHits??shader.uniforms.coverHits).value.filter(anchor=>anchor.w).length
  }
  damage.restore()
  if(body.children.some(mesh=>mesh.geometry?.attributes.panelRest||mesh.geometry?.attributes.glassPane))throw Error(car.name+' retained lamp coordinates after repair')
  for(const {hits,across,rise,angles,frames,water,power,panes} of repairs){
    if(panes.toArray().some(value=>value!==-1))throw Error(car.name+' retained a lamp pane after repair')
    if(hits.some(hit=>hit.lengthSq()))throw Error(car.name+' retained a lamp fracture anchor after repair')
    if(frames.some(frame=>!frame.equals(new Matrix3())))throw Error(car.name+' retained a lamp fracture frame after repair')
    if(across?.some(vector=>vector.distanceTo(new Vector3(1,0,0))>1e-7)||rise?.some(vector=>vector.distanceTo(new Vector3(0,1,0))>1e-7))throw Error(car.name+' retained a lamp fracture axis after repair')
    if(angles?.toArray().some(value=>value!==0))throw Error(car.name+' retained a lamp fracture phase after repair')
    if(water?.toArray().some(Boolean))throw Error(car.name+' retained lens moisture after repair')
    if(power?.toArray().some(value=>value!==1))throw Error(car.name+' retained lamp dimming after repair')
  }
  if(result.samples!==8)result.misses.push({low,samples:result.samples})
  if(result.replayed!==4)result.misses.push({low,replayed:result.replayed})
  return result
}

function surface(body,material,points){
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(points,3))
  geometry.computeVertexNormals()
  body.add(new Mesh(geometry,material))
  return geometry
}

function joinedPanels(car){
  const body=new Group(),depth=-car.length*.5,base=car.height*.28
  const paint=new MeshPhysicalMaterial(),trim=new MeshStandardMaterial(),glass=new MeshStandardMaterial()
  trim.userData.trimScuffs=true
  body.userData.glazing=glass
  const panels=[paint,trim,glass].map((material,index)=>{
    const edge=index===0?-.39:index===1?.39:.18
    const geometry=surface(body,material,[0,base,depth,.018,base+.13,depth,edge,base+.033,depth+index*.019])
    const {position,normal}=geometry.attributes
    return {position,normal,geometry,material,source:position.array.slice(),initial:normal.array.slice(),compile:material.onBeforeCompile}
  })
  const damage=deformation(body,car),snapshot=[]
  for(let pass=0;pass<2;pass++){
    for(const [index,right] of [-.4,.57,-.48,.31].entries()){
      const front=.25+index*.24
      damage.dent({total:front,front,contact:{right,forward:-depth,paintRise:right*.19}})
      const first=panels[0].position.array
      if(first[2]<=panels[0].source[2])throw Error('Joined materials missed front dent')
      for(const {position} of panels)for(let offset=0;offset<6;offset++){
        if(position.array[offset]!==first[offset])throw Error('Separate paint, trim or glass positions at common edge')
      }
      if(!pass)snapshot.push(first.slice(0,6))
      else if(snapshot[index].some((value,offset)=>first[offset]!==value))throw Error('Joined edge changed after restart')
    }
    damage.restore()
    for(const {position,normal,source,initial,material,compile} of panels){
      if(source.some((value,index)=>value!==position.array[index])||initial.some((value,index)=>value!==normal.array[index]))throw Error('Joined edge retained deformation')
      if(material.onBeforeCompile!==compile)throw Error('Joined edge retained damaged surface')
    }
  }
  for(const {geometry,material} of panels){geometry.dispose();material.dispose()}
}

function panelFollowers(car){
  const root=new Group(),body=new Group(),wheel=new Group()
  root.add(body,wheel)
  const paint=new MeshPhysicalMaterial(),inlet=new MeshStandardMaterial(),shared=new MeshStandardMaterial()
  inlet.userData.panelFollower=shared.userData.panelFollower=true
  const compile=inlet.onBeforeCompile,cache=inlet.customProgramCacheKey
  const points=[.12,.4,-car.length*.5,.17,.41,-car.length*.5,.14,.38,-car.length*.5]
  const parts=[surface(body,paint,points),surface(body,inlet,points),surface(body,shared,points),surface(wheel,shared,points)]
  const rig=deformation(body,car),damage={front:.68,total:.68}
  rig.dent(damage,{damage,clock:.173,settings:{damage:true},speed:51,airDamageDrag:433})
  const panel={...ShaderLib.physical,uniforms:{}},liner={...ShaderLib.standard,uniforms:{}}
  paint.onBeforeCompile(panel);inlet.onBeforeCompile(liner)
  if(!liner.uniforms.panelMotion?.value.lengthSq()||liner.fragmentShader!==ShaderLib.standard.fragmentShader)throw Error('Panel follower has no motion or changed the liner finish')
  for(const name of ['panelMotion','panelSize','panelDamage','panelCenters','secondaryDamage','secondaryCenters']){
    if(liner.uniforms[name].value!==panel.uniforms[name].value)throw Error('Panel follower did not share '+name)
  }
  if(shared.onBeforeCompile!==compile||shared.customProgramCacheKey!==cache)throw Error('Wheel material inherited panel vibration')
  rig.restore()
  if(inlet.onBeforeCompile!==compile||inlet.customProgramCacheKey!==cache)throw Error('Panel follower survived repair')
  for(const geometry of parts)geometry.dispose()
  paint.dispose();inlet.dispose();shared.dispose()
}

function panelRebound(car){
  const body=new Group(),paint=new MeshPhysicalMaterial(),depth=-car.length*.5
  const geometry=surface(body,paint,[-.15,.4,depth,.15,.4,depth,.1,.5,depth])
  const rig=deformation(body,car),wheels=Array.from({length:4},()=>({load:3000,staticLoad:3000,bumpVelocity:0,velocity:0}))
  const damage={front:.6,right:.57,rear:.43,left:.38,total:.8}
  const sim={clock:.051,settings:{damage:true},speed:31,airDamageDrag:0,wheels,damage,resetSerial:1}
  const [,front,rear]=wheels
  const shader={uniforms:{},vertexShader:'',fragmentShader:''}
  rig.dent(damage,sim)
  paint.onBeforeCompile(shader)
  const motion=shader.uniforms.panelMotion.value
  const {position,normal}=geometry.attributes,versions=[position.version,normal.version]
  let reference
  for(const frequency of [60,120,240]){
    sim.resetSerial++;sim.clock=.09
    rig.dent(damage,sim)
    sim.clock=.1
    front.curbPeak=.91
    rig.dent(damage,sim)
    if(!motion.x||!motion.w||motion.y||motion.z||front.curbPeak!==.91)throw Error('Front right kerb peak missing or consumed')
    front.curbPeak=0;rear.rimStrikePeak=.94
    const frozen=motion.clone()
    rig.dent(damage,sim)
    if(!motion.equals(frozen))throw Error('Panel rebound advanced while paused')
    rear.load=0
    for(let frame=1;frame<=frequency/10;frame++){
      sim.clock=.1+frame/frequency
      rig.dent(damage,sim)
      if(motion.y||motion.z)throw Error('Airborne wheel shook rear left panels')
    }
    if(!motion.x||!motion.w||reference&&motion.clone().sub(reference).length()>1e-12)throw Error('Panel decay depends on frame rate')
    reference=motion.clone()
    rear.load=rear.staticLoad;sim.clock+=.01;sim.resetSerial++
    rig.dent(damage,sim)
    if(!motion.y||!motion.z||motion.x||motion.w||rear.rimStrikePeak!==.94)throw Error('Rear left rim peak missing or reset retained rebound')
    rear.rimStrikePeak=0
  }
  sim.clock=1;sim.resetSerial++
  front.curbPeak=.2
  sampleKerb(front,sim.clock)
  front.curbPeak=.91
  if(kerbPeak(front,sim.clock)!==.91)throw Error('A cached kerb peak hid a stronger impact')
  sampleKerb(front,sim.clock)
  front.curbPeak=.16
  sampleKerb(front,sim.clock)
  front.curbPeak=0
  if(kerbPeak(front,sim.clock)!==.91)throw Error('Repeated sampling lost the strongest impact')
  rear.rimSoundClock=sim.clock;rear.rimSoundPeak=.94
  rig.dent(damage,sim)
  if(!motion.x||!motion.w||!motion.y||!motion.z)throw Error('Panel missed a frame peak already read by feedback')
  sim.clock=1.01;sim.resetSerial++
  rig.dent(damage,sim)
  if(motion.lengthSq())throw Error('Frame peak survived a reset')
  if(position.version!==versions[0]||normal.version!==versions[1])throw Error('Panel motion reuploaded body geometry')
  rig.restore()
  if(motion.lengthSq())throw Error('Repaired panel retained vibration')
  const first={front:.58,total:.58,contact:{clock:1,serial:1,speed:13,forward:-depth,right:0}}
  const second={...first,right:.64,total:.86,contact:{clock:1.01,serial:2,speed:10,forward:0,right:car.width*.5}}
  const grouped={...second,priorContacts:[first]}
  sim.speed=0
  let baseline
  for(const frequency of [60,120,240])for(const batch of [false,true]){
    sim.clock=1
    if(!batch)rig.dent(first,sim)
    for(let tick=1;tick<=frequency/10;tick++){
      sim.clock=1+tick/frequency
      if(sim.clock<second.contact.clock)continue
      rig.dent(batch?grouped:second,sim)
    }
    if(!motion.x||!motion.w||motion.y||motion.z)throw Error('Collision rebound affected the wrong panels')
    if(baseline&&!motion.equals(baseline))throw Error('Collision rebound changed with frame rate or grouped contacts')
    baseline=motion.clone()
    rig.dent(grouped,sim)
    if(!motion.equals(baseline))throw Error('Collision motion advanced on pause')
    sim.clock+=.36
    rig.dent(grouped,sim)
    if(motion.lengthSq())throw Error('Collision motion did not settle')
    rig.restore()
  }
  sim.clock=1.05
  rig.dent(first,sim)
  sim.resetSerial++;sim.clock=1.06
  rig.dent(first,sim)
  if(motion.lengthSq())throw Error('Collision vibration survived reset')
  rig.restore()
  geometry.dispose();paint.dispose()
}

function panelSnapshots(car){
  const body=new Group(),material=new MeshStandardMaterial()
  const panels=[-1,0,1].map(side=>{
    const depth=side*car.length*.5,height=side?.4:car.height
    const geometry=surface(body,material,[-.17,height,depth,.08,height,depth,0,height+.06,depth])
    const {position,normal}=geometry.attributes,points=position.array.slice(),direction=normal.array.slice()
    let copies=0
    for(const attribute of [position,normal]){
      const buffer=attribute.array
      buffer.slice=(...args)=>{copies++;return Float32Array.prototype.slice.apply(buffer,args)}
    }
    return {geometry,copies:()=>copies,intact:()=>points.every((value,index)=>value===position.array[index])&&direction.every((value,index)=>value===normal.array[index])}
  })
  const damage=deformation(body,car),[front,roof,rear]=panels
  damage.dent({front:.76,total:.76})
  if(front.copies()!==2||front.intact()||!rear.intact()||rear.copies()||roof.copies())throw Error('Initial dent copied unaffected panels')
  damage.dent({front:.95,rear:.91,total:.99})
  if(front.copies()!==2||rear.copies()!==2||rear.intact()||roof.copies()||!roof.intact())throw Error('Late panel snapshot not isolated')
  damage.restore()
  for(const panel of panels){
    if(!panel.intact())throw Error('Deferred snapshot lost original positions or normals')
    panel.geometry.dispose()
  }
  material.dispose()
}

function passiveSnapshots(car){
  const height=car.height,depth=-car.length/2,top=.72*height
  let displaced=false
  for(const shift of [.00015,-.00015]){
    const body=new Group(),material=new MeshStandardMaterial()
    const strip=surface(body,material,[0,top,depth,shift,.405*height,depth,0,.24*height,depth])
    const roof=surface(body,material,[0,top,depth,.13,top+.11,depth,.14,top+.13,depth+.07])
    const {position,normal}=roof.attributes,original=position.array.slice(),direction=normal.array.slice()
    const damage=deformation(body,car)
    damage.dent({front:1,total:1})
    const moved=position.array.some((value,index)=>value!==original[index])
    if(moved){
      displaced=true
      for(let axis=0;axis<3;axis++){
        if(position.array[axis]!==strip.attributes.position.array[axis])throw Error('Separated joint during passive correction')
      }
      for(const attribute of [position,normal]){
        if(!attribute.updateRanges.length)throw Error('Passive correction did not upload a buffer')
        attribute.clearUpdateRanges()
      }
      const arrays=[position.array,normal.array,strip.attributes.position.array,strip.attributes.normal.array]
      const baseline=arrays.map(array=>array.slice())
      for(const front of [.97,.79,.12,.99,1])damage.dent({front,total:front})
      for(const [index,array] of arrays.entries()){
        if(array.some((value,item)=>value!==baseline[index][item]))throw Error('Repeated collision diverged at a repaired joint')
      }
    }
    damage.restore()
    if(moved&&(!position.updateRanges.length||!normal.updateRanges.length))throw Error('Passive repair did not upload a buffer')
    if(position.array.some((value,index)=>value!==original[index])||normal.array.some((value,index)=>value!==direction[index]))throw Error('Passive correction changed original panel')
    strip.dispose();roof.dispose();material.dispose()
  }
  if(!displaced)throw Error('Passive correction was not exercised')
}

function cornerPaint(car){
  const body=new Group(),material=new MeshPhysicalMaterial(),half=car.width*.5,nose=car.length*.5
  const geometry=surface(body,material,[half,.31,0,half,.39,.04,half,.4,.31])
  const damage=deformation(body,car)
  for(const forward of [-nose,nose])for(const right of [-half,half])for(const direction of [-1,1]){
    const end=forward<0?1:0,side=right<0?2:3
    for(const wrap of [true,false]){
      const contact={forward,right,paintColor:0x378ce1,speed:10,slideUp:.65,
        slideForward:direction*Math.sign(forward)*9,slideRight:(wrap?-1:1)*direction*Math.sign(right)*8}
      damage.dent({front:.4,rear:.4,left:.4,right:.4,total:.76,contact})
      const shader={uniforms:{},vertexShader:'',fragmentShader:''}
      material.onBeforeCompile(shader)
      const {transferStreaks,transferPigments,transferAxes}=shader.uniforms
      const streaks=transferStreaks.value
      for(const [slot,streak] of streaks.entries()){
        const required=slot===side||slot===end&&wrap
        if(!!streak.w!==required)throw Error('Incorrect corner transfer at '+slot+' wrapping '+wrap)
        if(!required)continue
        const axis=transferAxes.value[slot],slide=slot===end?contact.slideRight:-contact.slideForward
        if(transferPigments.value[slot].getHex()!==contact.paintColor||axis.x!==(slot===end?right:-forward)||Math.abs(axis.y-contact.slideUp/slide)>1e-8)throw Error('Wrong transferred corner pigment or slope')
      }
      if(wrap&&streaks[side].z!==streaks[end].z)throw Error('Corner transfer jumped in height')
      damage.restore()
      if(streaks.some(mark=>mark.w))throw Error('Repair did not remove transferred corner paint')
    }
  }
  geometry.dispose();material.dispose()
}

function slidingPaint(car){
  const body=new Group(),material=new MeshPhysicalMaterial(),side=car.width*.5
  const geometry=surface(body,material,[side,.3,0,side,.48,.05,side,.31,.25])
  const damage=deformation(body,car),sim={clock:0,settings:{damage:true},speed:0}
  const contact={right:side,forward:0,speed:8,slideForward:12,slideRight:0,paintColor:0x1548ff,paintRise:-.047}
  const state={right:.65,total:.65,contact}
  damage.dent(state,sim)
  const shader={uniforms:{},vertexShader:'',fragmentShader:''}
  material.onBeforeCompile(shader)
  const marks=shader.uniforms.transferStreaks.value,first=marks[3]
  const height=shader.uniforms.panelRise.value.w+shader.uniforms.panelSize.value.z*.54
  if(Math.abs(height-first.z)>1e-6)throw Error('Paint transfer and dent heights disagree')
  const original=first.clone()
  sim.clock=.001;state.contact={...contact,forward:.42}
  damage.dent(state,sim)
  if(marks[3]!==first||marks[7].w||first.y<=original.y)throw Error('Separated an overlapping paint transfer during its initial spread')
  for(let tick=1;tick<=24;tick++){
    sim.clock=.001+tick*.005;state.contact={...state.contact}
    damage.dent(state,sim)
  }
  if(Math.abs(first.x-first.y+.42+1.65*(.088+12*.028))>1e-6)throw Error('Repeated contact restarted an active paint transfer')
  state.contact={...contact,forward:-.85};damage.dent(state,sim)
  if(marks[7]!==first||!marks[3].w)throw Error('Separated scrapes incorrectly joined')
  damage.restore()
  if(marks.some(mark=>mark.w))throw Error('Paint transfer survived repair')
  const axes=shader.uniforms.transferAxes.value
  state.contact={...contact,slideUp:1.2,forward:-.142};damage.dent(state,sim)
  if(Math.abs(axes[3].y+.1)>1e-6||axes[3].x!==.142)throw Error('Incorrect side scrape slope')
  const previous=axes[3].clone()
  state.contact={...state.contact,slideUp:-1.2};damage.dent(state,sim)
  if(!axes[7].equals(previous)||axes[3].y!==-previous.y||!marks[7].w)throw Error('Crossing paint scrapes lost their directions')
  state.contact={...contact,slideRight:-6,forward:car.length*.5,right:0,slideUp:-.6};damage.dent(state,sim)
  if(Math.abs(axes[0].y-.1)>1e-6||axes[0].x!==0)throw Error('Incorrect nose scrape slope')
  state.contact={...state.contact,forward:-car.length*.5,slideUp:5};damage.dent(state,sim)
  if(axes[1].y!==-.26)throw Error('Rear scrape exceeded its slope limit')
  damage.restore()
  if(axes.some(axis=>axis.lengthSq()))throw Error('Paint directions survived repair')
  for(const sign of [-1,1]){
    state.contact={...contact,slideForward:12*sign}
    damage.dent(state,sim)
    const original=marks[3]
    state.contact={...state.contact,slideUp:1.44}
    damage.dent(state,sim)
    if(marks[7]!==original||axes[7].y||Math.abs(axes[3].y+.12*sign)>1e-9)throw Error('Divergent paint transfers merged at their common origin')
    damage.restore()
  }
  geometry.dispose();material.dispose()
}

function rubberPrints(car){
  const body=new Group(),paint=new MeshPhysicalMaterial(),right=car.width*.5
  const geometry=surface(body,paint,[right,.3,0,right,.48,.05,right,.31,.25])
  const rig=deformation(body,car),sim={settings:{damage:true,wet:false},clock:0}
  const rubber={height:.36,radius:.35,pressure:.74,forward:.18,foreBias:-.17,upBias:-.034,sweep:.053,depth:.128}
  const contact={right,forward:0,speed:8,slideForward:0,slideRight:0,rubber}
  const state={right:.54,total:.54,contact}
  rig.dent(state,sim)
  const shader={uniforms:{},vertexShader:'',fragmentShader:''}
  paint.onBeforeCompile(shader)
  const [port,starboard,olderPort,olderStarboard]=shader.uniforms.tyrePrints.value
  const [leftSlope,rightSlope,olderLeft,olderRight]=shader.uniforms.tyreSlopes.value
  if(leftSlope.lengthSq()||rightSlope.x!==.17||rightSlope.y!==-.034||rightSlope.z!==-.053)throw Error('Tyre contact slanted the wrong way')
  if(port.w||starboard.x!==-.18||starboard.y!==.36||starboard.z!==.35||starboard.w!==.74)throw Error('Tyre print misplaced')
  const previous=starboard.clone()
  state.contact={...contact,rubber:{...rubber,pressure:.21,forward:.12,sweep:-.072}}
  rig.dent(state,sim)
  if(!previous.equals(starboard)||rightSlope.z!==-.053||olderStarboard.w||shader.uniforms.tyreLayers.value!==1)throw Error('Light tyre touch erased an earlier print')
  state.contact={...contact,rubber:{...rubber,pressure:.21,forward:-.33,sweep:-.072,dirt:.76,depth:.06}}
  rig.dent(state,sim)
  if(!previous.equals(olderStarboard)||olderRight.z!==-.053||starboard.x!==.33||rightSlope.z!==.072||shader.uniforms.tyreLayers.value!==2)throw Error('Separated tyre prints merged')
  state.contact={...contact,rubber:{...rubber,pressure:.13,forward:.59}}
  rig.dent(state,sim)
  if(!previous.equals(olderStarboard)||starboard.x!==.33)throw Error('Third light mark displaced stronger tyre marks')
  state.contact={...contact,rubber:{...rubber}}
  rig.dent(state,sim)
  if(!previous.equals(starboard)||olderStarboard.x!==.33||olderRight.w!==.76)throw Error('Updated print did not preserve earlier mud')
  const depth=shader.uniforms.tyreDepth.value
  if(depth.x||depth.z||depth.y!==.128||depth.w!==.06)throw Error('Tyre contact depth changed sides or layers')
  sim.settings.wet=true;sim.clock+=.02
  state.contact={...contact,right:-right}
  rig.dent(state,sim)
  if(!previous.equals(starboard)||!(port.w>0&&port.w<starboard.w)||olderPort.w||olderLeft.w)throw Error('Wet tyre print missing or crossed the car')
  if(!(olderRight.w<.76&&olderStarboard.w<.21))throw Error('Mud on an older print ignored rain')
  rig.restore()
  if(olderStarboard.lengthSq()||olderRight.lengthSq()||depth.lengthSq()||shader.uniforms.tyreLayers.value)throw Error('Second tyre print survived repair')
  sim.settings.wet=false
  state.contact={...contact,rubber:{...rubber,dirt:.65,water:.9}}
  rig.dent(state,sim)
  paint.onBeforeCompile(shader)
  if(shader.uniforms.tyreSlopes.value[1].w!==.65||Math.abs(shader.uniforms.tyrePrints.value[1].w-.74*(1-.28*.9))>1e-9)throw Error('Tyre dirt or water lost at transfer')
  const stained=starboard.w
  sim.clock+=12;rig.dent(state,sim)
  if(starboard.w!==stained||rightSlope.w!==.65)throw Error('Dry weather washed tyre residue')
  sim.settings.wet=true;sim.path={track:{id:'MC',length:3337}};sim.progress=1695
  sim.clock+=12;rig.dent(state,sim)
  if(starboard.w!==stained||rightSlope.w!==.65)throw Error('Rain washed a sheltered tyre print')
  sim.progress=200;sim.clock+=12;rig.dent(state,sim)
  const faded=starboard.w,remaining=rightSlope.w
  if(!(faded<stained&&remaining>0&&remaining<.65))throw Error('Rain left tyre mud unchanged')
  rig.dent(state,sim)
  if(starboard.w!==faded||remaining!==rightSlope.w)throw Error('Tyre mud changed on pause')
  sim.clock+=600;rig.dent(state,sim)
  if(rightSlope.w!==0||Math.abs(starboard.w-stained*(1-.65*.65))>1e-9)throw Error('Rain washed off permanent rubber')
  rig.restore()
  if(port.lengthSq()||starboard.lengthSq()||leftSlope.lengthSq()||rightSlope.lengthSq())throw Error('Rubber print survived repair')
  geometry.dispose();paint.dispose()
}

function timedTransfers(car){
  const body=new Group(),paint=new MeshPhysicalMaterial(),right=car.width*.5
  const geometry=surface(body,paint,[right,.3,0,right,.48,.05,right,.31,.25])
  const rig=deformation(body,car),sim={settings:{damage:true},speed:0}
  const events=[0,.31,-.82,.49].map((forward,index)=>{
    const clock=1+index/120,total=.27+index*.11
    const contact={clock,serial:index+1,right,forward,speed:8,slideForward:12,slideRight:0,slideUp:index===2?-.62:.62,paintColor:index===2?0x873312:0x238701}
    return {total,right:total,contact}
  })
  function replay(consumed){
    for(const event of events.slice(0,consumed)){
      sim.clock=event.contact.clock
      rig.dent(event,sim)
    }
    const final={...events[3],priorContacts:events.slice(0,3)}
    sim.clock=1+4/120
    rig.dent(final,sim)
    const shader={uniforms:{},vertexShader:'',fragmentShader:''}
    paint.onBeforeCompile(shader)
    const marks=shader.uniforms.transferStreaks.value
    if(!(marks[3].y>marks[7].y&&marks[7].y>.1))throw Error('Paint transfer ignored its physics timestamp')
    const snapshots=[]
    for(const tick of [4,5,8,12,24]){
      sim.clock=1+tick/120
      rig.dent(final,sim)
      snapshots.push(JSON.stringify([marks,shader.uniforms.transferAxes.value]))
    }
    rig.restore()
    return snapshots.join('')
  }
  const baseline=replay(4)
  for(const consumed of [0,1,2,3])if(replay(consumed)!==baseline)throw Error('Timed paint transfer diverged after '+consumed+' earlier contacts')
  geometry.dispose();paint.dispose()
}

function timedTyreWash(car){
  const body=new Group(),paint=new MeshPhysicalMaterial(),right=car.width*.5
  const geometry=surface(body,paint,[right,.3,0,right,.48,.05,right,.31,.25])
  const rig=deformation(body,car)
  const sim={settings:{damage:true,wet:true},speed:34,lat:8,yaw:0,road:{yaw:0},progress:200,path:{track:{id:'MC',length:3337}}}
  const events=[.8,.25,.14,.88].map((pressure,index)=>{
    const rubber={height:.36,radius:.35,pressure,forward:.21,dirt:.7}
    const contact={clock:1+index*.04,serial:index+1,right:index%2?right:-right,forward:0,speed:8,slideForward:0,slideRight:0,rubber}
    return {total:.8,right:.53,left:.53,contact}
  })
  function replay(consumed,steps){
    for(const event of events.slice(0,consumed)){
      sim.clock=event.contact.clock
      rig.dent(event,sim)
    }
    const final={...events[3],priorContacts:events.slice(0,3)}
    for(let tick=1;tick<=steps;tick++){
      sim.clock=final.contact.clock+8*tick/steps
      rig.dent(final,sim)
    }
    const shader={uniforms:{},vertexShader:'',fragmentShader:''}
    paint.onBeforeCompile(shader)
    const {tyrePrints,tyreSlopes}=shader.uniforms
    const levels=[...tyrePrints.value,...tyreSlopes.value].map(vector=>vector.w)
    if(!(levels[4]<.7&&levels[4]>levels[5]&&levels[5]>0))throw Error('Tyre mud ignored rain direction')
    rig.restore()
    return levels
  }
  const baseline=replay(4,16)
  for(const consumed of [0,1,2,3]){
    const grouped=replay(consumed,1)
    if(grouped.some((value,index)=>Math.abs(value-baseline[index])>1e-10))throw Error('Tyre wash diverged after '+consumed+' earlier contacts')
  }
  const entrance=[1572,1574,1576,1579].map((station,index)=>{
    const heading=index*.09,pace=46-index,drift=14-index*3
    const pose={station,heading,yaw:heading+.23,side:0,pace,drift,yawRate:1.6-index*.2}
    const contact={...events[index].contact,pose,rubber:index?null:events[index].contact.rubber}
    return {...events[index],contact}
  })
  function crossTunnel(grouped,opponent){
    const rival=opponent?{road:{yaw:.23}}:null
    for(const event of entrance){
      const {clock,pose}=event.contact
      const {station,heading,yaw,pace,drift,yawRate}=pose
      const sine=Math.sin(heading),cosine=Math.cos(heading)
      if(rival)Object.assign(rival,{distance:station,heading,speed:pace*cosine-drift*sine,sideSpeed:pace*sine+drift*cosine,yawRate})
      else Object.assign(sim,{road:{yaw:.23},progress:station,yaw,speed:pace,lat:drift,yawRate})
      sim.clock=clock
      if(!grouped)rig.dent({...event,contact:{...event.contact,pose:undefined}},sim,rival)
    }
    if(grouped)rig.dent({...entrance[3],priorContacts:entrance.slice(0,3)},sim,rival)
    const shader={uniforms:{},vertexShader:'',fragmentShader:''}
    paint.onBeforeCompile(shader)
    const dirt=shader.uniforms.tyreSlopes.value[0].w
    rig.restore()
    return dirt
  }
  const reference=crossTunnel(false,false)
  if(!(reference>0&&reference<.7))throw Error('Tunnel approach did not rinse tyre dirt')
  for(const opponent of [true,false])if(Math.abs(crossTunnel(true,opponent)-reference)>1e-10)throw Error('Grouped tyre wash missed motion into tunnel')
  geometry.dispose();paint.dispose()
}

function timedAdhesion(car){
  const body=new Group(),paint=new MeshPhysicalMaterial(),right=car.width*.5
  const geometry=surface(body,paint,[right,.3,0,right,.48,.05,right,.31,.25])
  const sim={settings:{damage:true,wet:true},progress:1695,speed:0,path:{track:{id:'MC',length:3337}}}
  const events=[.6,1.3,1.9,2.2].map((clock,index)=>{
    const wall=index%2===0,total=.3+index*.13
    const contact={clock,serial:index+1,right,forward:0,speed:8,slideForward:12,slideRight:0,normalForward:0,normalRight:1,wall,paintColor:index===1?0x2567fd:0xe35124,pose:{heave:index===0?-.09:.09}}
    return {total,right:total,contact}
  })
  for(const rival of [{distance:1695,speed:0,heading:0,side:0},null]){
    const vehicle={finish:[paint]}
    if(!rival)vehicleFinish(paint)
    const rig=deformation(body,car)
    function replay(consumed){
      if(!rival)wetFinish([vehicle],true)
      function draw(state,clock){
        sim.clock=clock
        rig.dent(state,sim,rival)
        if(!rival)updateWetFinish(vehicle,clock,1)
      }
      draw({total:0},0)
      for(const event of events.slice(0,consumed))draw(event,event.contact.clock)
      draw({...events[3],priorContacts:events.slice(0,3)},2.6)
      const shader={uniforms:{},vertexShader:'',fragmentShader:''}
      paint.onBeforeCompile(shader)
      const {transferStreaks,wallPigments}=shader.uniforms
      const levels=[wallPigments.value[3].w,transferStreaks.value[7].w,wallPigments.value[7].w,transferStreaks.value[3].w]
      if(!(levels[2]>levels[0]&&levels[3]>levels[1]&&levels[1]>.56))throw Error('Contact moisture did not follow tunnel drying')
      rig.restore()
      if(!rival)wetFinish([vehicle],false)
      return levels
    }
    const baseline=replay(4)
    for(const consumed of [0,1,2,3]){
      const grouped=replay(consumed)
      if(grouped.some((value,index)=>Math.abs(value-baseline[index])>1e-8))throw Error('Grouped adhesion diverged after '+consumed+' earlier contacts')
    }
    if(!rival)wetFinish([vehicle],true)
    sim.clock=0;rig.dent({total:0},sim,rival)
    if(!rival)updateWetFinish(vehicle,sim.clock,0)
    const crossing=[1100,1695].map((station,index)=>{
      const state=events[1+2*index]
      return {...state,contact:{...state.contact,serial:index+1,pose:{station,side:0}}}
    })
    sim.clock=2.6;rig.dent({...crossing[1],priorContacts:[crossing[0]]},sim,rival)
    const shader={uniforms:{},vertexShader:'',fragmentShader:''}
    paint.onBeforeCompile(shader)
    const marks=shader.uniforms.transferStreaks.value
    const dryTime=crossing[1].contact.clock-crossing[0].contact.clock
    const retained=.54+.46*Math.exp(-dryTime/3.8)
    if(Math.abs(marks[7].w-.56)>1e-8||Math.abs(marks[3].w-(.94-.38*retained))>1e-8)throw Error('Contact moisture ignored the tunnel entrance between collisions')
    rig.restore()
    if(!rival)wetFinish([vehicle],false)
  }
  geometry.dispose();paint.dispose()
}

function timedRinsing(car){
  const body=new Group(),paint=new MeshPhysicalMaterial(),right=car.width*.5
  const geometry=surface(body,paint,[right,.3,0,right,.48,.05,right,.31,.25])
  const rig=deformation(body,car),sim={settings:{damage:true,wet:true},speed:38,yaw:0,progress:200}
  const events=[.08,-.08,.08,-.08].map((heave,index)=>{
    const clock=1+index/60,total=.27+index*.11
    const contact={clock,serial:index+1,right,forward:0,speed:8,slideForward:12,slideRight:0,normalForward:0,normalRight:1,wall:true,pose:{heave,side:1,wallStation:200}}
    return {total,right:total,contact}
  })
  function replay(consumed){
    for(const event of events.slice(0,consumed)){
      sim.clock=event.contact.clock
      rig.dent(event,sim)
    }
    const final={...events[3],priorContacts:events.slice(0,3)}
    sim.clock=1+4/60
    rig.dent(final,sim)
    const shader={uniforms:{},vertexShader:'',fragmentShader:''}
    paint.onBeforeCompile(shader)
    const pigments=shader.uniforms.wallPigments.value
    const earlier=pigments[3].w,later=pigments[7].w
    if(!(earlier>0&&earlier<later&&later<(sim.path.track.id==='CA'?.36:.64)))throw Error('Wet wall residue ignored time of impact')
    rig.dent(final,sim)
    if(earlier!==pigments[3].w||later!==pigments[7].w)throw Error('Wall pigment rinsed twice while paused')
    rig.restore()
    return [earlier,later]
  }
  for(const id of ['JP','CA']){
    sim.path={step:2,track:{id,length:5400}}
    const baseline=replay(4)
    for(const consumed of [0,1,2,3]){
      const grouped=replay(consumed)
      if(grouped.some((amount,index)=>Math.abs(amount-baseline[index])>1e-12))throw Error('Grouped wall wash diverged after '+consumed+' earlier contacts')
    }
  }
  geometry.dispose();paint.dispose()
}

function wallShelter(car){
  const body=new Group(),material=new MeshPhysicalMaterial(),side=car.width*.5
  const geometry=surface(body,material,[side,.3,0,side,.48,.05,side,.31,.25])
  const damage=deformation(body,car),state={right:.65,total:.65}
  const sim={clock:0,progress:1575,road:{yaw:0},path:{track:{id:'MC',length:3337}},settings:{damage:true,wet:true},speed:0}
  for(const yaw of [0,Math.PI]){
    sim.yaw=yaw
    for(const forward of [car.length*.32,-car.length*.32]){
      state.contact={wall:true,right:side,forward,speed:9,normalForward:0,normalRight:1,slideForward:-14,slideRight:0}
      damage.dent(state,sim)
    }
    const shader={uniforms:{},vertexShader:'',fragmentShader:''}
    material.onBeforeCompile(shader)
    const paints=shader.uniforms.wallPigments.value
    if(!paints[3].w||paints[3].w!==paints[7].w)throw Error('Missing matching scrape residue at tunnel entrance')
    sim.clock+=4
    damage.dent(state,sim)
    if((paints[3].w-paints[7].w)*Math.cos(yaw)<=0)throw Error('Shelter ignored the position of individual side scrapes')
    damage.restore()
  }
  geometry.dispose();material.dispose()
}

function cornerAdhesion(car){
  const body=new Group(),paint=new MeshPhysicalMaterial(),half=car.width*.5,front=car.length*.5
  const geometry=surface(body,paint,[half,.3,0,half,.48,.05,half,.31,.25])
  const sim={settings:{damage:true,wet:true},progress:1575,road:{yaw:0},path:{track:{id:'MC',length:3337}},speed:0}
  const damage=deformation(body,car)
  for(const heading of [0,Math.PI])for(const rival of [null,{distance:1575,side:0,heading,speed:0}]){
    sim.yaw=heading;sim.clock=0
    damage.dent({total:0},sim,rival)
    sim.clock=3.8
    for(const side of [-1,1]){
      const rubber={pressure:1,radius:.35,height:.36,forward:front*.43*side}
      const contact={right:half*side,forward:front*side,speed:8,slideForward:0,slideRight:9,paintColor:0x1548ff,rubber}
      damage.dent({total:.81,rear:.6,front:.6,contact},sim,rival)
    }
    const shader={uniforms:{},vertexShader:'',fragmentShader:''}
    paint.onBeforeCompile(shader)
    const marks=shader.uniforms.transferStreaks.value,prints=shader.uniforms.tyrePrints.value
    if(!marks[0].w||!marks[1].w||(marks[0].w-marks[1].w)*Math.cos(heading)<=0)throw Error('Paint adhesion ignored corner shelter')
    if(!prints[0].w||!prints[1].w||(prints[1].w-prints[0].w)*Math.cos(heading)<=0)throw Error('Rubber adhesion ignored corner shelter')
    const contact={right:half,forward:front,speed:8,slideForward:0,slideRight:9,paintColor:0x1548ff}
    const state={total:.6,front:.6,contact}
    sim.settings.damage=false
    damage.dent(state,sim,rival)
    if(marks[0].w||marks[1].w||prints[0].w||prints[1].w)throw Error('Disabling damage left wet transfer marks')
    sim.clock=0;sim.settings.damage=true
    damage.dent(state,sim,rival)
    if(Math.abs(marks[0].w-.56)>1e-9)throw Error('New session retained dry patches from the previous run')
    sim.settings.wet=false
    state.contact={...contact}
    damage.dent(state,sim,rival)
    if(Math.abs(marks[0].w-.94)>1e-9)throw Error('Dry session retained a rain film')
    sim.settings.wet=true
    damage.restore()
  }
  geometry.dispose();paint.dispose()
}

function washDirection(car){
  const body=new Group(),material=new MeshPhysicalMaterial(),side=car.width*.5
  const geometry=surface(body,material,[side,.3,0,side,.48,.05,side,.31,.25])
  const damage=deformation(body,car),state={left:.68,right:.65,total:.87}
  function wash(speed,lat,turn,opponent){
    const yaw=.37,heading=.21,road={yaw:yaw-heading}
    const sim={clock:0,progress:0,road,yaw,speed,lat,yawRate:turn,settings:{damage:true,wet:true}}
    const rival=opponent?{heading,road,yawRate:turn,distance:0,speed:speed*Math.cos(heading)-lat*Math.sin(heading),sideSpeed:lat*Math.cos(heading)+speed*Math.sin(heading)}:null
    for(const direction of [-1,1]){
      state.contact={wall:true,right:side*direction,forward:car.length*.32,speed:9,normalForward:0,normalRight:direction,slideForward:-14,slideRight:0}
      damage.dent(state,sim,rival)
    }
    const shader={uniforms:{},vertexShader:'',fragmentShader:''}
    material.onBeforeCompile(shader)
    sim.clock=15;damage.dent(state,sim,rival)
    const pigment=shader.uniforms.wallPigments.value
    const difference=pigment[2].w-pigment[3].w
    damage.restore()
    return difference
  }
  const drift=wash(37,13,0,false),opponent=wash(37,13,0,true)
  if(!(drift>0&&wash(37,-13,0,false)<0&&Math.abs(drift-opponent)<1e-8))throw Error('Lateral rain exposure differs between vehicle frames')
  if(!(wash(37,0,7,false)>0&&wash(37,0,-7,false)<0&&wash(0,0,0,false)<0))throw Error('Yaw or crosswind missing from wall residue wash')
  geometry.dispose();material.dispose()
}

function rivalFinish(car){
  const body=new Group(),paint=new MeshPhysicalMaterial(),glass=new MeshStandardMaterial()
  const front=-car.length*.5,base=car.height*.72
  body.userData.glazing=glass
  const hood=surface(body,paint,[0,.31,front,.11,.39,front,.23,.33,front])
  const screen=surface(body,glass,[-.2,base,front*.4,.2,base,front*.4,0,base+.06,front*.34])
  const damage=deformation(body,car),state={front:.81,total:.81}
  const sim={settings:{damage:true,wet:true},clock:0,progress:1695,path:{track:{id:'MC',length:3337}}}
  const rival={distance:1100,speed:41,heading:0,side:0,road:{yaw:0}}
  const read=material=>{
    const shader={...ShaderLib.standard,uniforms:{}}
    material.onBeforeCompile(shader)
    return shader.uniforms
  }
  damage.dent(state,sim,rival)
  const film=read(paint).scuffMoisture,mist=car.type==='F'?null:read(glass).crackMoisture
  if(film.value!==1||mist&&mist.value!==1)throw Error('Rival scratches stayed dry in rain')
  sim.clock=1;damage.dent(state,sim,rival)
  if(film.value!==1||mist&&mist.value!==1)throw Error('Rival followed player into shelter')
  rival.distance=1695;sim.progress=1100;sim.clock=4.8
  damage.dent(state,sim,rival)
  const covered=film.value,dried=mist?.value
  if(Math.abs(covered-(.54+.46*Math.exp(-1)))>1e-9||mist&&!(dried<covered&&dried>0))throw Error('Rival rain film ignored tunnel')
  const contact={right:0,forward:-front,speed:9,slideForward:-8,slideRight:7,paintColor:0x54da10}
  damage.dent({...state,contact},sim,rival)
  const amount=read(paint).transferStreaks.value[0].w
  if(Math.abs(amount-(.94-.38*covered))>1e-8)throw Error('Rival paint adhesion ignored its local rain film')
  rival.distance=1100;damage.dent(state,sim,rival)
  if(film.value!==covered||mist&&mist.value!==dried)throw Error('Rival moisture changed on pause')
  sim.clock=5.9;damage.dent(state,sim,rival)
  if(!(film.value>covered&&film.value<1)||mist&&mist.value<=dried)throw Error('Rival moisture failed to return in rain')
  sim.settings.wet=false;damage.dent(state,sim,rival)
  if(film.value||mist?.value)throw Error('Dry rival retained rain after a session change')
  damage.restore()
  sim.settings.wet=true;sim.clock=8;damage.dent({total:0},sim,rival)
  rival.distance=1695;sim.clock=9;damage.dent({total:0},sim,rival)
  sim.clock=11.8;damage.dent(state,sim,rival)
  if(Math.abs(read(paint).scuffMoisture.value-covered)>1e-9||mist&&Math.abs(read(glass).crackMoisture.value-dried)>1e-9)throw Error('Rival first hit forgot earlier rain exposure')
  damage.restore();hood.dispose();screen.dispose();paint.dispose();glass.dispose()
}

function sprayLocation(car){
  const body=new Group(),material=new MeshPhysicalMaterial(),front=car.length*.5
  const geometry=surface(body,material,[-.3,.3,-front,.3,.3,-front,0,.45,-front])
  const trim=new MeshStandardMaterial()
  trim.userData.trimScuffs=true
  const insert=surface(body,trim,[-.3,.17,-front,.3,.17,-front,0,.26,-front])
  const glass=new MeshPhysicalMaterial(),depth=-car.length*.18,base=car.height*.72
  const pane=surface(body,glass,[-.3,base,depth,.3,base,depth,0,base+.06,depth+.064])
  body.userData.glazing=glass
  vehicleFinish(material,glass)
  const initial=glass.onBeforeCompile
  const rig={finish:[material,glass],body}
  wetFinish([rig],true)
  const damage=deformation(body,car),state={front:.65,total:.65}
  const sim={clock:0,progress:1695,path:{track:{id:'MC',length:3337}},settings:{damage:true,wet:true},speed:0}
  for(const left of [1,0]){
    finishMoisture(material).spray.value.set([left,1-left])
    for(const direction of [-1,1]){
      state.contact={wall:true,right:direction*car.width*.4,forward:front,speed:9,normalForward:1,normalRight:0,slideForward:0,slideRight:direction*14}
      damage.dent(state,sim)
    }
    const shader={...ShaderLib.physical,uniforms:{}},trimShader={...ShaderLib.standard,uniforms:{}}
    material.onBeforeCompile(shader);trim.onBeforeCompile(trimShader)
    for(const program of [shader,trimShader]){
      const spray=program.uniforms.damageSpray
      if(spray!==finishMoisture(material).spray||spray.value[0]!==left||spray.value[1]!==1-left||!program.fragmentShader.includes('localWater(scuffMoisture,sprayPoint)'))throw Error('Paint or trim grooves missed spray')
      if(!program.vertexShader.includes('panelPoint=panelRest;')||!program.vertexShader.includes('sprayPoint=position.xz;'))throw Error('Spray and scratch coordinates mixed after deformation')
    }
    if(car.type!=='F'){
      const glassShader={...ShaderLib.physical,uniforms:{}}
      glass.onBeforeCompile(glassShader)
      if(glassShader.uniforms.damageSpray!==shader.uniforms.damageSpray||!glassShader.fragmentShader.includes('localWater(crackMoisture,sprayPoint)'))throw Error('Window cracks missed spray')
      if(!glassShader.vertexShader.includes('glassPosition=panelRest;')||!glassShader.vertexShader.includes('sprayPoint=position.xz;'))throw Error('Window fracture and spray coordinates mixed after deformation')
      if(glassShader.uniforms.scuffMoisture||glassShader.fragmentShader.match(/uniform vec2 damageSpray;/g)?.length!==1)throw Error('Paint shader incorrectly applied to glazing')
    }
    const paints=shader.uniforms.wallPigments.value
    if(!paints[0].w||paints[0].w!==paints[4].w)throw Error('Missing symmetric front scrapes')
    for(const direction of [-1,1]){
      state.contact={right:direction*car.width*.5,forward:.33,speed:8,slideForward:0,slideRight:0,rubber:{height:.36,radius:.35,pressure:.74,forward:.33,dirt:.6}}
      damage.dent(state,sim)
    }
    sim.clock+=12;damage.dent(state,sim)
    if((paints[4].w-paints[0].w)*(left?1:-1)<=0)throw Error('Front scrape ignored the side of incoming spray')
    const dirt=shader.uniforms.tyreSlopes.value
    if(!(dirt[1-left].w<.6&&dirt[left].w===.6))throw Error('Tyre print rinsed on the wrong side in spray')
    damage.restore()
    if(glass.onBeforeCompile!==initial)throw Error('Repair left the physical window shader modified')
  }
  sim.clock=0;updateWetFinish(rig,sim.clock,0)
  sim.clock=3.8;updateWetFinish(rig,sim.clock,1)
  const film=finishMoisture(material)
  for(const left of [1,0]){
    film.spray.value.set([left,1-left])
    for(const direction of [-1,1]){
      const contact={right:direction*car.width*.4,forward:front,speed:9,normalForward:1,normalRight:0,slideForward:0,slideRight:direction*14}
      state.contact={...contact,wall:true}
      damage.dent(state,sim)
      state.contact={...contact,paintColor:direction<0?0x174dda:0xf7441f}
      damage.dent(state,sim)
    }
    const shader={...ShaderLib.physical,uniforms:{}}
    material.onBeforeCompile(shader)
    const paint=shader.uniforms.transferStreaks.value,wall=shader.uniforms.wallPigments.value
    const side=left?1:-1
    if(!(side*(paint[0].w-paint[4].w)>0&&side*(wall[4].w-wall[0].w)>0))throw Error('Local mist did not reduce initial paint and wall adhesion')
    damage.restore()
  }
  wetFinish([rig],false)
  if(finishMoisture(material).spray.value.some(Boolean))throw Error('Groove mist survived the wet session')
  geometry.dispose();material.dispose();insert.dispose();trim.dispose();pane.dispose();glass.dispose()
}

function lampSpray(car){
  if(car.type==='F')return
  for(const covered of [false,true]){
    const body=new Group(),material=new MeshPhysicalMaterial(),front=car.length*.45
    const head=new MeshBasicMaterial({color:0xf3feff}),tail=new MeshBasicMaterial({color:0xd41020})
    const cover=new MeshStandardMaterial()
    body.userData.stopLens=tail
    vehicleFinish(material)
    surface(body,material,[-.3,.3,-front,.3,.3,-front,0,.45,-front])
    const lamps=depth=>[-1,1].flatMap(side=>[side*.58,.49,depth,side*.73,.49,depth,side*.64,.61,depth])
    surface(body,head,lamps(-front));surface(body,tail,lamps(front))
    if(covered){
      cover.userData.lampCover='both'
      surface(body,cover,[...lamps(-front-.003),...lamps(front+.003)])
    }
    const damage=deformation(body,car),state={front:.86,rear:.86,total:.98,corners:[.9,.9,.9,.9]}
    const sim={car,clock:0,progress:1695,path:{track:{id:'MC',length:3337}},settings:{damage:true,wet:true},speed:0}
    const spray=finishMoisture(material).spray.value
    spray.set([1,0]);damage.dent(state,sim)
    const moisture=material=>{
      const shader={...(covered?ShaderLib.standard:ShaderLib.basic),uniforms:{}}
      material.onBeforeCompile(shader)
      const name=covered?'coverMoisture':'lampMoisture'
      const values=shader.uniforms[name].value
      const width=covered?4:2,slot=covered?'corner':'lensSide'
      if(values.toArray().length!==width||!shader.fragmentShader.includes('uniform vec'+width+' '+name+';')||!shader.fragmentShader.includes(name+'['+slot+']'))throw Error('Lamp shader moisture dimensions did not match the damage state')
      return values
    }
    const nose=moisture(covered?cover:head),rear=covered?nose:moisture(tail)
    if(nose.x!==1||nose.y!==0)throw Error('Left lamp missed spray')
    spray.set([0,1]);damage.dent(state,sim)
    if(nose.x!==1||nose.y!==0)throw Error('Lamp spray changed on pause')
    sim.clock+=2;damage.dent(state,sim)
    if(!(nose.y>nose.x&&nose.x>0))throw Error('Lamp spray did not switch sides')
    if(covered?rear.z||rear.w:rear.x||rear.y)throw Error('Front lamp spray reached rear lights')
    sim.settings.wet=false;damage.dent(state,sim)
    if(nose.lengthSq()||rear.lengthSq())throw Error('Dry session retained individual lamp spray')
    damage.restore()
    sim.settings.wet=true
    for(const side of [-1,1]){
      spray.set(side<0?[1,0]:[0,1])
      const corners=[0,0,0,0],slot=side<0?0:1
      corners[slot]=.97
      damage.dent({front:.8,total:.8,corners,contact:{serial:1,right:side*.64,forward:front}},sim)
      const lens=covered?cover:head,shader={uniforms:{},vertexShader:'',fragmentShader:''}
      lens.onBeforeCompile(shader)
      const {uniforms}=shader,frames=(uniforms.lampFrame??uniforms.coverFrame).value
      const wet=(uniforms.lampMoisture??uniforms.coverMoisture).value
      const matrix=new Matrix3()
      if(wet.getComponent(slot)!==1||wet.getComponent(1-slot)!==0)throw Error('Same-clock lamp repair reused old moisture')
      if(frames[slot].equals(matrix)||!frames[1-slot].equals(matrix))throw Error('Same-clock lamp repair carried a fracture across sides')
      damage.restore()
      if(wet.lengthSq()||frames.some(frame=>!frame.equals(matrix)))throw Error('Same-clock repair retained lamp data')
    }
    spray.fill(0)
    sim.settings.wet=false
    damage.dent(state,sim)
    const bridgeWater=moisture(covered?cover:head)
    sim.path.track={id:'JP',length:5807}
    sim.road={yaw:0}
    const [station,depth,turn]=coveredSection(sim.path.track,2610)
    const entrance=station-depth*.5/Math.cos(turn)
    for(const yaw of [0,Math.PI]){
      sim.yaw=yaw
      let first
      for(const lap of [0,1]){
        sim.progress=entrance-front*Math.cos(yaw)+lap*sim.path.track.length
        sim.settings.wet=true;sim.clock+=.5;damage.dent(state,sim)
        if((bridgeWater.x-bridgeWater.y)*Math.cos(yaw)<=0)throw Error('Diagonal bridge shadow ignored headlamp orientation')
        if(first&&first.some((amount,index)=>Math.abs(amount-bridgeWater.getComponent(index))>1e-6))throw Error('Diagonal bridge shadow changed across laps')
        first=bridgeWater.toArray()
        sim.settings.wet=false;damage.dent(state,sim)
      }
    }
    damage.restore()
    state.contact={right:-.57,forward:front,paintRise:.032}
    sim.settings.wet=true;sim.yaw=.35;sim.progress=entrance-front*(Math.cos(sim.yaw)-Math.sin(sim.yaw)*Math.tan(turn));sim.clock+=.5
    damage.dent(state,sim)
    const lens=covered?cover:head
    const shader={uniforms:{},vertexShader:'',fragmentShader:''}
    lens.onBeforeCompile(shader)
    const anchors=(shader.uniforms.coverHits??shader.uniforms.lampHits).value
    const water=moisture(lens)
    for(let index=0;index<2;index++){
      const {x:right,z:depth}=anchors[index]
      const along=sim.progress-depth*Math.cos(sim.yaw)-right*Math.sin(sim.yaw)
      const side=right*Math.cos(sim.yaw)-depth*Math.sin(sim.yaw)
      const expected=1-shelter(sim.path.track,along,side)
      if(Math.abs(water.getComponent(index)-expected)>1e-8)throw Error('First wet frame sampled an undeformed lamp')
    }
    damage.restore()
    sim.path.track={id:'MC',length:3337};sim.yaw=0
    for(const rival of [null,{distance:1100,heading:0,side:0}]){
      sim.progress=1100;sim.clock+=.25;damage.dent({total:0},sim,rival)
      sim.progress=1695
      if(rival)rival.distance=1695
      sim.clock+=1.5;damage.dent({total:0},sim,rival)
      sim.clock+=2.3;damage.dent(state,sim,rival)
      const amounts=moisture(covered?cover:head).toArray()
      if(!covered)amounts.push(...moisture(tail).toArray())
      if(amounts.some(value=>Math.abs(value-Math.exp(-3.8/4.4))>1e-8))throw Error('First hit cleared water collected before the tunnel')
      damage.restore()
    }
    for(const end of [0,2])for(const first of [0,1]){
      const amount={front:.34,rear:.34,total:.62,left:0,right:0}
      const contact=index=>({serial:index===first?1:2,right:index?.77:-.77,paintRise:index?.043:-.043,forward:end?-front:front})
      const firstCorners=[0,0,0,0]
      firstCorners[end+first]=.97
      const finalCorners=firstCorners.slice()
      finalCorners[end+1-first]=.97
      const initial={...amount,contact:contact(first),corners:firstCorners}
      const final={...amount,front:.79,rear:.69,total:.96,contact:contact(1-first),corners:finalCorners}
      function impacts(grouped){
        if(!grouped)damage.dent(initial)
        damage.dent(grouped?{...final,priorContacts:[initial]}:final)
        const shader={uniforms:{},vertexShader:'',fragmentShader:''}
        const lamp=covered?cover:end?tail:head
        lamp.onBeforeCompile(shader)
        const uniform=shader.uniforms.coverHits??shader.uniforms.lampHits
        const start=covered?end:0
        const results=uniform.value.slice(start,start+2).map(value=>value.clone())
        const axes=shader.uniforms.coverAcross??shader.uniforms.lampAcross
        const phases=shader.uniforms.coverAngles??shader.uniforms.lampAngles
        const basis=axes.value.slice(start,start+2).map(value=>value.clone())
        const angles=phases.value.toArray().slice(start,start+2)
        damage.restore()
        return {results,basis,angles}
      }
      const single=impacts(false),grouped=impacts(true)
      if(single.results.some((point,index)=>!point.w||!point.equals(grouped.results[index])))throw Error('Lamp fracture bound to the wrong impact in a batch')
      if(single.basis.some((vector,index)=>!vector.equals(grouped.basis[index])||single.angles[index]!==grouped.angles[index]))throw Error('Lamp fracture rotated in a batch')
    }
    const history=[0,3,1,2].map((corner,index,order)=>({
      front:.56+index*.08,rear:.54+index*.08,total:.68+index*.08,
      corners:[0,1,2,3].map(slot=>order.indexOf(slot)<=index?.86:.1),
      contact:{serial:index+1,right:corner%2?.71:-.61,forward:corner<2?front:-front,paintRise:.026*index-.039}
    }))
    let expected
    for(const consumed of [3,0,1,2]){
      for(let index=0;index<consumed;index++)damage.dent(history[index])
      damage.dent({...history[3],priorContacts:history.slice(0,3)})
      const result=[]
      for(const lens of covered?[cover]:[head,tail]){
        const shader={uniforms:{},vertexShader:'',fragmentShader:''}
        lens.onBeforeCompile(shader)
        const {uniforms}=shader
        const frames=(uniforms.coverFrame??uniforms.lampFrame).value
        const angles=(uniforms.coverAngles??uniforms.lampAngles).value
        if(frames.some(frame=>frame.equals(new Matrix3())))throw Error('Missing one of four lamp fractures')
        result.push(JSON.stringify([frames,angles]))
      }
      expected??=result
      if(result.some((value,index)=>value!==expected[index]))throw Error('Four corner lamp phases changed with '+consumed+' previously rendered impacts')
      damage.restore()
    }
    for(const end of [0,2])for(const side of [-1,1]){
      const forward=end?-front:front,right=.65*side
      const corner=end+(side>0?1:0),corners=[0,0,0,0]
      corners[corner]=.97
      const contact={clock:sim.clock,forward,right,speed:13,serial:1}
      const impact={total:.69,front:end?0:.69,rear:end?.69:0,corners,contact}
      damage.dent(impact,sim)
      const lamp=end?tail:head,tilt=lamp.userData.beamTilt,rest=tilt.clone()
      const version=body.children[0].geometry.attributes.position.version
      sim.clock+=.023
      damage.dent(impact,sim)
      const moving=side>0?2:0,fixed=2-moving
      if([0,1].every(axis=>tilt.getComponent(moving+axis)===rest.getComponent(moving+axis)))throw Error('Damaged lens ignored collision rebound')
      if([0,1].some(axis=>tilt.getComponent(fixed+axis)!==rest.getComponent(fixed+axis)))throw Error('Intact lens shook with opposite corner')
      sim.clock+=.45
      damage.dent(impact,sim)
      if(!tilt.equals(rest)||version!==body.children[0].geometry.attributes.position.version)throw Error('Collision rebound left a permanent lamp shift')
      damage.restore()
      const fracture=(id,pitch,roll)=>{
        const pose={pitch,roll,side:1,wallStation:520}
        const contact={wall:true,pose,speed:12,right,forward,slideForward:-12,slideRight:0,normalForward:1,normalRight:0}
        sim.path={step:2,track:{id,length:5000}}
        sim.pitch=-pitch;sim.roll=-roll
        damage.dent({front:.34,rear:.34,total:.62,corners,contact},sim)
        const lamp=covered?cover:end?tail:head
        const shader={uniforms:{},vertexShader:'',fragmentShader:''}
        lamp.onBeforeCompile(shader)
        const uniform=shader.uniforms.coverHits??shader.uniforms.lampHits
        const height=uniform.value[covered?corner:corner-end].y
        damage.restore()
        return height
      }
      const upper=fracture('JP',.051/forward,.027/right)
      const lower=fracture('JP',0,0),solid=fracture('CA',.051/forward,.027/right)
      if(!(upper-lower>.035&&upper-solid>.035))throw Error('Wall lamp crack missed guardrail height or pose')
    }
    for(const mesh of body.children)mesh.geometry.dispose()
    for(const finish of [material,head,tail,cover])finish.dispose()
  }
}

function stackedGlazing(car){
  if(car.type==='F')return
  const body=new Group(),material=new MeshStandardMaterial(),height=car.height*.72
  const half=car.width*.42,depth=car.length*.18,points=[]
  for(const face of [0,1,2,3]){
    const sign=face%2?1:-1
    for(const [east,up] of [[-.2,-.09],[.2,-.09],[.2,.12],[-.2,-.09],[.2,.12],[-.2,.12]]){
      if(face<2)points.push(east,height+up,sign*depth)
      else points.push(sign*half,height+up,east)
    }
  }
  const geometry=surface(body,material,points),damage=deformation(body,car)
  body.userData.glazing=material
  const strike=(amount,paintRise)=>damage.dent({front:amount,rear:amount,left:amount,right:amount,total:amount,contact:{forward:0,right:0,paintRise}})
  const travel=car.height*('PCGH'.includes(car.type)?.509:.574)*.24
  const level=(sign,face)=>height+Math.max(-.08,Math.min(.1,sign*travel*(face>=2?.7:.43)))
  for(const sign of [-1,1]){
    strike(.56,sign*.3)
    const shader={uniforms:{},vertexShader:'',fragmentShader:''}
    material.onBeforeCompile(shader)
    const breaks=shader.uniforms.glassBreaks.value
    const first=breaks.slice(0,4).map(anchor=>anchor.clone())
    strike(.95,-sign*.3)
    for(const [face,anchor] of first.entries()){
      if(!anchor.w||Math.abs(anchor.y-level(sign,face))>1e-6)throw Error('Wrong glazing height at '+face+' '+anchor.y+' vs '+level(sign,face))
      if(anchor.y!==breaks[face].y)throw Error('Second impact shifted glass height at '+face)
      const other=breaks[face+4]
      const separate=level(1,face)-level(-1,face)>=.14
      if(separate?(!other.w||Math.abs(other.y-level(-sign,face))>1e-6):other.w)throw Error('Incorrect stacked fracture at '+face)
    }
    damage.restore()
  }
  geometry.dispose();material.dispose()
}

function groupedGlazing(car){
  if(car.type==='F')return
  const body=new Group(),material=new MeshStandardMaterial(),points=[]
  const height=car.height*.72,offset=car.width*.16
  for(const sign of [-1,1])for(const side of [-1,0,1]){
    const east=offset*side*.78,depth=car.length*.18*sign
    points.push(east,height,depth,east+.012,height,depth,east,height+.013,depth+.019)
  }
  const geometry=surface(body,material,points),damage=deformation(body,car)
  body.userData.glazing=material
  body.userData.wipers={sample:(target,across,rise)=>target.set(across*car.width*.32,height+(rise-.5)*.26,-car.length*.18+(rise-.5)*.38)}
  for(const direction of [-1,1])for(const side of [-1,1]){
    const face=direction>0?'front':'rear',slot=direction>0?0:1
    const event=(total,serial)=>({front:0,rear:0,left:0,right:0,[face]:total,total,contact:{serial,forward:direction*car.length*.5,right:offset*side*(serial===1?1:-1)}})
    const initial=event(.54,1),final=event(.99,2)
    function fracture(grouped){
      if(!grouped)damage.dent(initial)
      damage.dent(grouped?{...final,priorContacts:[initial]}:final)
      const shader={uniforms:{},vertexShader:'',fragmentShader:''}
      material.onBeforeCompile(shader)
      const anchor=shader.uniforms.glassBreaks.value[slot].clone()
      damage.restore()
      return anchor
    }
    const point=fracture(false)
    if(point.x*side<offset*.7||!point.w||!point.equals(fracture(true)))throw Error('Grouped contact moved the first glass crack')
    if(Math.abs(point.w-(car.id===15?.42:1))>1e-8)throw Error('Window damage ignored hard-coated polycarbonate')
    const second=event(.609,2),third=event(.612,3)
    third.contact.right=second.contact.right
    damage.dent(initial)
    damage.dent(second)
    const shader={uniforms:{},vertexShader:'',fragmentShader:''}
    material.onBeforeCompile(shader)
    const fracturePoints=shader.uniforms.glassBreaks.value
    if(fracturePoints[slot+4].w)throw Error('Secondary fracture appeared before the second dent reached threshold')
    const version=geometry.attributes.position.version
    damage.dent(third)
    if(!(fracturePoints[slot+4].w>0&&fracturePoints[slot+4].x*side<0))throw Error('Secondary fracture missed a sub-percent impact')
    if(version!==geometry.attributes.position.version)throw Error('Sub-percent secondary fracture reuploaded the pane')
    if(!slot){
      const projected=third.windshieldHits
      if(projected?.length!==2||projected[1].strain!==fracturePoints[4].w||projected[1].across*side>=0)throw Error('Delayed cockpit fracture after a sub-percent impact')
      if(initial.windshieldHits||second.windshieldHits)throw Error('Stale projection retained by a past contact')
      const baseline=JSON.stringify(projected)
      damage.restore()
      for(const impact of [initial,second,third])damage.dent(impact)
      if(JSON.stringify(third.windshieldHits)!==baseline)throw Error('Repair and reimpact changed windshield crack paths')
      const current={uniforms:{},vertexShader:'',fragmentShader:''}
      material.onBeforeCompile(current)
      const {glassBreaks,glassAcross,glassRise,crackAngles}=current.uniforms
      const partial={...event(.4,4),rear:.65,total:.8}
      damage.dent(partial)
      const cleared=index=>!glassBreaks.value[index].lengthSq()&&!glassAcross.value[index].lengthSq()&&!glassRise.value[index].lengthSq()&&!crackAngles.value[index]
      if(!cleared(0)||!cleared(4)||!glassBreaks.value[1].w||partial.windshieldHits?.length)throw Error('Front repair retained fracture state or cleared rear impact')
      damage.restore()
      if(!glassBreaks.value.every((point,index)=>cleared(index)))throw Error('Repair retained inactive glass coordinates')
      for(const consumed of [0,1,2]){
        damage.restore()
        const grouped={...third,priorContacts:[initial,second]}
        if(consumed>0)damage.dent(initial)
        if(consumed>1)damage.dent(second)
        damage.dent(grouped)
        if(JSON.stringify(grouped.windshieldHits)!==baseline)throw Error('Grouped contacts changed the cockpit fracture after '+consumed+' earlier hits')
      }
      const sample=body.userData.wipers.sample
      let excluded=0
      body.userData.wipers.sample=(target,across,rise)=>{
        sample(target,across,rise)
        if(excluded*across>.08)target.y+=.11
        return target
      }
      for(const hidden of [-1,1]){
        damage.restore()
        excluded=0
        damage.dent(initial)
        const pair=event(.77,2)
        damage.dent(pair)
        if(pair.windshieldHits?.length!==2)throw Error('Missing baseline windshield impacts')
        excluded=hidden
        const later=event(.91,3)
        damage.dent(later)
        if(later.windshieldHits?.length!==1||later.windshieldHits[0].across*hidden>=0)throw Error('Lost the projected fracture with an unavailable neighbour')
      }
      body.userData.wipers.sample=sample
      damage.restore()
      let samples=0
      body.userData.wipers.sample=(target,across,rise)=>{
        samples++
        return sample(target,across,rise)
      }
      const high=event(.54,1),low=event(.76,2)
      high.contact.paintRise=.25
      low.contact.paintRise=-.25
      low.contact.right=high.contact.right
      damage.dent(high);damage.dent(low)
      const prior=low.windshieldHits
      if(prior?.length!==1||!samples)throw Error('Overlapping impacts created a second glass crack')
      samples=0
      const rear={...low,contact:{serial:3,right:0,forward:-car.length*.5},rear:.6,total:.91}
      damage.dent(rear)
      if(samples||rear.windshieldHits?.[0]!==prior[0])throw Error('Rear impact resampled an unchanged windshield')
      body.userData.wipers.sample=sample
    }
    damage.restore()
  }
  geometry.dispose();material.dispose()
}

function groupedContacts(car){
  const body=new Group(),material=new MeshPhysicalMaterial(),east=car.width*.5
  const geometry=surface(body,material,[east,.31,-.34,east,.42,.015,east,.33,.41])
  const position=geometry.attributes.position,damage=deformation(body,car)
  const sim={clock:0,settings:{damage:true},speed:0}
  const events=[-.33,.38,-.29,.34].map((fraction,index)=>{
    const side=index%2?1:-1
    const contact={serial:index+1,right:side*east,forward:car.base*fraction,speed:8,slideForward:14,slideRight:-9,normalForward:0,normalRight:side,wall:side<0,paintColor:index===1?0x1245ff:0x42a590}
    return {front:0,rear:0,left:index<2?.34:.69,right:[0,.36,.36,.72][index],total:.4+index*.17,contact}
  })
  function snapshot(){
    const shader={uniforms:{},vertexShader:'',fragmentShader:''}
    material.onBeforeCompile(shader)
    const {panelCenters,secondaryCenters,secondaryDamage,wallScrapes,transferStreaks,transferPigments}=shader.uniforms
    if(!wallScrapes.value[2].z||!transferStreaks.value[3].w||!transferStreaks.value[7].w)throw Error('Missing grouped impact marks')
    return JSON.stringify([position.array,panelCenters.value,secondaryCenters.value,secondaryDamage.value,wallScrapes.value,transferStreaks.value,transferPigments.value])
  }
  for(const event of events)damage.dent(event,sim)
  const baseline=snapshot()
  damage.restore()
  const final={...events[3],priorContacts:events.slice(0,3)}
  for(const consumed of [0,1,2,3]){
    for(let index=0;index<consumed;index++)damage.dent(events[index],sim)
    const version=position.version
    damage.dent(final,sim);damage.dent(final,sim)
    if(snapshot()!==baseline||position.version!==version+1)throw Error('Grouped contact replay diverged after '+consumed+' earlier hits')
    damage.restore()
  }
  const touch={front:0,rear:0,left:0,right:0,total:0,contact:{...events[1].contact,serial:1,forward:-car.base*.35,speed:1.5,paintColor:0xff5500}}
  const strike={...events[1],left:0,priorContacts:[touch]}
  damage.dent(touch,sim);damage.dent(strike,sim)
  const shader={uniforms:{},vertexShader:'',fragmentShader:''}
  material.onBeforeCompile(shader)
  const transfers=shader.uniforms.transferStreaks.value
  if(!transfers[3].w||transfers[7].w)throw Error('Pre-damage touch left a phantom paint transfer')
  damage.restore()
  geometry.dispose();material.dispose()
}

function fineContacts(car){
  const body=new Group(),material=new MeshPhysicalMaterial(),front=car.length*.5,edge=car.width*.36
  const geometry=surface(body,material,[-edge,.24,-front,-edge,.37,-front,-edge+.028,.24,-front])
  const position=geometry.attributes.position,damage=deformation(body,car)
  const dent=(total,side)=>damage.dent({front:total,total,contact:{right:edge*side,forward:front}})
  for(const side of [-1,1]){
    dent(.401,side)
    const shader={uniforms:{},vertexShader:'',fragmentShader:''}
    material.onBeforeCompile(shader)
    const {secondaryDamage,secondaryCenters,panelCenters}=shader.uniforms,version=position.version
    const previous=position.array.slice()
    dent(.404,-side)
    if(position.version!==version+1||!position.array.some((value,index)=>value!==previous[index]))throw Error('Sub-percent impact missed the second contact location')
    dent(.404,-side)
    if(position.version!==version+1)throw Error('Repeated sub-percent impact uploaded unchanged geometry')
    dent(.407,side)
    if(Math.abs(secondaryDamage.value.x-.003)>1e-8||Math.abs(secondaryCenters.value.x+edge*side)>1e-8||Math.abs(panelCenters.value.x-edge*side)>1e-8)throw Error('Sub-percent impact reassigned to later contact')
    damage.restore()
  }
  geometry.dispose();material.dispose()
}

function paintCoordinates(car){
  const body=new Group(),paint=new MeshPhysicalMaterial(),trim=new MeshStandardMaterial(),bare=new MeshStandardMaterial()
  trim.userData.trimScuffs=true
  const front=car.length*.5,side=car.width*.5
  const bumper=surface(body,paint,[0,.31,-front,.17,.33,-front,.12,.42,-front])
  const roof=surface(body,paint,[0,car.height,0,.12,car.height,0,.12,car.height,.15])
  const sill=surface(body,trim,[side,.29,0,side,.27,.12,side,.38,.07])
  const undertray=surface(body,bare,[0,.14,0,.12,.14,0,.12,.14,.15])
  const rig=deformation(body,car),pieces=[bumper,roof,sill,undertray]
  const initial=pieces.map(piece=>piece.attributes.position.array.slice())
  const releases=pieces.map(()=>0)
  pieces.forEach((piece,index)=>piece.addEventListener('dispose',()=>releases[index]++))
  for(let cycle=1;cycle<=2;cycle++){
    rig.dent({front:.35,total:.35})
    const rest=bumper.attributes.panelRest
    if(rest===bumper.attributes.position||!rest||rest.version!==0)throw Error('Deformed bumper missing original surface coordinates')
    if(sill.attributes.panelRest!==sill.attributes.position||roof.attributes.panelRest!==roof.attributes.position||undertray.attributes.panelRest)throw Error('Untouched mesh allocated a rest buffer')
    for(const material of [paint,trim]){
      const shader={...ShaderLib.physical,uniforms:{}}
      material.onBeforeCompile(shader)
      if(!shader.vertexShader.includes('panelPoint=panelRest;'))throw Error('Scuff coordinates moved with the dented panel')
    }
    rig.dent({front:.71,right:.56,total:.89})
    const sideRest=sill.attributes.panelRest
    if(sideRest===sill.attributes.position||!sideRest)throw Error('Trim has no rest coordinates after impact')
    rig.dent({front:.93,right:.94,total:.99})
    if(rest!==bumper.attributes.panelRest||sideRest!==sill.attributes.panelRest||rest.version||sideRest.version)throw Error('Further collision reuploaded a scuff coordinate buffer')
    for(const index of [0,1,2]){
      if(pieces[index].attributes.panelRest.array.some((item,offset)=>item!==initial[index][offset]))throw Error('Rest coordinates drifted on later impact')
    }
    rig.restore()
    if(pieces.some(part=>part.attributes.panelRest)||releases[0]!==cycle||releases[2]!==cycle||releases[1]||releases[3])throw Error('Repair left an obsolete scuff buffer or disposed an unchanged mesh')
  }
  for(const piece of pieces)piece.dispose()
  paint.dispose();trim.dispose();bare.dispose()
}

function meetingHeight(car){
  const path={step:2,get:index=>({y:3.8+.17*index,bank:.117})}
  const shift=.37,side=.81,scale=.94
  for(const heading of [-2.7,-.27,0,.46,1.6])for(const sign of [-1,1]){
    const along=sign*car.length*.42,across=sign*car.width*.45
    const pose={station:shift-along/scale,side:side-across,heading}
    const expected=3.8+.17*shift/2-.117*side
    const slopes={}
    if(Math.abs(contactPlane(path,car,pose,scale,along,across,slopes)-expected)>1e-9)throw Error('Uniform grade or bank tilted the common contact point')
    if(Math.abs(slopes.grade-.085/scale)>1e-9||Math.abs(slopes.bank+.117)>1e-9)throw Error('Contact plane changed slope in world coordinates')
    if(Math.abs(slopes.deckTwist)>1e-9)throw Error('Uniform slope displaced a wheel hub')
  }
  for(const rate of [-.005,.005]){
    path.get=index=>({y:0,bank:.14+rate*index*path.step})
    const slopes={}
    contactPlane(path,car,{station:0,side:0,heading:0},scale,0,0,slopes)
    const expected=-rate*car.base*.5/scale/Math.hypot(1,.14)
    if(Math.abs(slopes.deckTwist-expected)>1e-9)throw Error('Changing bank displaced the wrong axle')
  }
  path.get=index=>({y:index>0?index*.22:0,bank:0})
  const crest=contactPlane(path,car,{station:0,side:0,heading:0},1,0,0)
  if(Math.abs(crest-.11*car.base*.25)>1e-9)throw Error('Contact point missed a change of grade between axles')
  for(const sign of [-1,1])for(const heading of [-2.79,-.16,0,.37,1.51]){
    const height=station=>3.8+.034*station+sign*.063*Math.abs(station)
    const bank=station=>sign*.14-.008*station
    path.get=index=>({y:height(index*path.step),bank:bank(index*path.step)})
    const pose={station:shift,side,heading},slopes={}
    const center=contactPlane(path,car,pose,scale,0,0,slopes)
    const normal=Math.hypot(1,slopes.grade,slopes.bank)
    for(const axle of [-1,1])for(const wheel of [-1,1]){
      const front=axle>0,forward=axle*car.base*.5
      const offset=wheel*(car.wheels?.[front?0:1]?.[0]??car.width*.83)*.5
      const along=forward*Math.cos(heading)-offset*Math.sin(heading)
      const across=forward*Math.sin(heading)+offset*Math.cos(heading)
      const station=pose.station+along/scale
      const road=height(station)-(pose.side+across)*bank(station)
      const plane=center+along*slopes.grade+across*slopes.bank
      const corrected=plane+normal*slopes.deckTwist*offset*axle
      if(Math.abs(corrected-road)>1e-9)throw Error('Wheel deck correction diverged at a banked crest')
    }
  }
}

function stackedContacts(car){
  const body=new Group(),material=new MeshPhysicalMaterial(),east=car.width*.5
  const geometry=surface(body,material,[east,.31,0,east,.42,.015,east,.33,.041])
  const damage=deformation(body,car)
  const dent=(total,paintRise,slideUp=0,slideForward=10)=>damage.dent({right:total,total,contact:{right:east,forward:0,paintRise,slideUp,slideForward}})
  for(const direction of [-1,1]){
    dent(.27,0)
    const shader={uniforms:{},vertexShader:'',fragmentShader:''}
    material.onBeforeCompile(shader)
    const offset=shader.uniforms.panelSize.value.z*.18*direction
    damage.restore()
    dent(.27,-offset,1.5*direction);dent(.54,offset,1.2*direction,-10)
    const split={uniforms:{},vertexShader:'',fragmentShader:''}
    material.onBeforeCompile(split)
    const {panelRise,secondaryRise,secondaryDamage,panelSlope,secondarySlope,panelSlide,secondarySlide}=split.uniforms
    const near=(value,target)=>Math.abs(value-target)<1e-6
    if(!near(panelRise.value.w,-offset)||!near(secondaryRise.value.w,offset)||!near(secondaryDamage.value.w,.27))throw Error('Stacked contacts merged into a central dent')
    if(!near(panelSlope.value.w,-.15*direction)||!near(secondarySlope.value.w,.12*direction))throw Error('Stacked contacts lost their sliding angles')
    if(panelSlide.value.w!==-1||secondarySlide.value.w!==1)throw Error('Stacked contacts lost opposing scrape directions')
    dent(.81,-offset*.8)
    if(!near(panelRise.value.w,-offset*.9)||!near(secondaryRise.value.w,offset)||!near(secondaryDamage.value.w,.27))throw Error('Lower contact moved the upper dent')
    dent(.9,offset*.6)
    if(!near(panelRise.value.w,-offset*.9)||!near(secondaryRise.value.w,offset*.9)||!near(secondaryDamage.value.w,.36))throw Error('Upper contact moved the lower dent')
    if(!near(panelSlope.value.w,-.075*direction)||!near(secondarySlope.value.w,.09*direction))throw Error('Incorrect weighted sliding angles')
    if(!near(secondarySlide.value.w,.5))throw Error('Opposing slides ignored damage weights')
    damage.restore()
    if(panelSlope.value.lengthSq()||secondarySlope.value.lengthSq()||panelSlide.value.lengthSq()||secondarySlide.value.lengthSq())throw Error('Repair retained sliding angles or direction')
  }
  geometry.dispose();material.dispose()
}

function openWheelBarrier(car){
  if(car.type!=='F')return
  const body=new Group(),paint=new MeshPhysicalMaterial(),half=car.width*.5
  const geometry=surface(body,paint,[half,.32,0,half,.35,.02,half,.31,.05])
  const rig=deformation(body,car),road={width:8,yaw:0}
  const path={track:{id:'CA',length:5807,width:8},step:3,get:()=>road}
  for(const side of [-1,1])for(const opponent of [false,true]){
    const wheels=Array.from({length:4},(_,index)=>({front:index<2,offset:(index%2?1:-1)*(half-.16),tyreWidth:.32,steer:0,radius:.34}))
    const sim={car,path,clock:0,settings:{damage:true},progress:0,yaw:0,lat:0}
    const vehicle={wheels,road,speed:6,side:side*(8+5.48-half),sideSpeed:0,heading:0,distance:0}
    const rival=opponent?vehicle:null
    if(!opponent)Object.assign(sim,vehicle)
    const state={total:.54,[side>0?'right':'left']:.54}
    function strike(forward,tyreFirst){
      const nose=forward===car.length*.5
      state.contact={wall:true,tyreFirst,right:nose?0:side*half,forward,speed:10,slideForward:-18,slideRight:9,normalForward:nose?1:0,normalRight:nose?0:side}
      rig.dent(state,sim,rival)
      const shader={uniforms:{},vertexShader:'',fragmentShader:''}
      paint.onBeforeCompile(shader)
      return shader.uniforms.wallScrapes.value[nose?0:side>0?3:2]
    }
    for(const forward of [-car.base*.5,0,car.base*.5]){
      const mark=strike(forward)
      if(mark.z)throw Error('Exposed tyre deposited barrier paint on bodywork')
      sim.clock+=.01;rig.dent(state,sim,rival)
      if(mark.z)throw Error('Sustained tyre contact deposited barrier paint')
    }
    if(!strike(car.length*.5).z||!strike(car.base*.17).z)throw Error('Exposed tyres blocked a body scrape')
    rig.restore()
    const front=wheels[side>0?1:0],rear=wheels[side>0?3:2]
    front.offset-=side*.09
    if(strike(0).z)throw Error('Rear tyre contact ignored')
    rear.offset-=side*.09
    if(strike(0,true).z)throw Error('Rebounded wheel changed recorded scrape')
    front.steer=side*.33
    if(strike(0).z)throw Error('Turned front tyre contact ignored')
    if(!strike(0,false).z)throw Error('Turned wheel erased recorded body contact')
    rig.restore()
    front.steer=0
    if(!strike(0).z)throw Error('Inset tyres blocked a body scrape')
    rig.restore()
    const rubber={forward:0,radius:.34,height:.34,pressure:.85}
    state.contact={tyreFirst:true,right:side*half,forward:0,speed:9,slideForward:12,slideRight:0,paintColor:0x37eaff,rubber}
    rig.dent(state,sim,rival)
    const shader={uniforms:{},vertexShader:'',fragmentShader:''}
    paint.onBeforeCompile(shader)
    const {tyrePrints,transferStreaks}=shader.uniforms
    if(!tyrePrints.value[side>0?1:0].w||transferStreaks.value.some(mark=>mark.w))throw Error('Exposed tyre mixed paint into rubber print')
    state.contact={...state.contact,tyreFirst:false,rubber:null}
    rig.dent(state,sim,rival)
    if(!transferStreaks.value[side>0?3:2].w)throw Error('Body contact did not resume paint transfer')
    rig.restore()
  }
  geometry.dispose();paint.dispose()
}

function barrierHeight(car){
  const body=new Group(),material=new MeshPhysicalMaterial(),east=car.width*.5
  const geometry=surface(body,material,[east,.32,0,east,.35,.02,east,.31,.05])
  const damage=deformation(body,car)
  for(const [id,level] of [['CA',.469],['JP',.442]])for(const side of [-1,1])for(const forward of [-.87,.87])for(const pitch of [-.017,.105]){
    const driver={heave:.019,roll:.02,pitch}
    const pose={...driver,wallStation:840,side}
    const contact={wall:true,right:side*east,forward,pose,speed:9,slideForward:18,slideRight:-9,normalForward:0,normalRight:side}
    const sim={clock:0,path:{track:{id,length:5807},step:1},settings:{damage:true},heave:-.036,roll:-.021,pitch:.012}
    damage.dent({total:.52,[side>0?'right':'left']:.52,contact},sim,side>0?{roll:.042,heave:-.06}:null)
    const shader={uniforms:{},vertexShader:'',fragmentShader:''}
    material.onBeforeCompile(shader)
    const belt=shader.uniforms.panelSize.value.z
    const height=shader.uniforms.panelRise.value[side>0?'w':'z']+belt*.54
    const world=new Vector3(contact.right,height,-forward).applyEuler(new Euler(driver.pitch,0,driver.roll)).y+.008+driver.heave
    if(height<belt-1e-6&&Math.abs(world-level)>1e-6)throw Error('Incorrect barrier dent height on '+id)
    const face=side>0?3:2
    const rub=shader.uniforms.wallScrapes.value[face],rise=shader.uniforms.wallRise.value[face]
    if(Math.abs(rub.w)>.09)throw Error('Wall scrape exceeded orientation limit')
    const impactHeight=level-rise+rub.w*forward
    const projected=new Vector3(contact.right,impactHeight,-forward).applyEuler(new Euler(driver.pitch,0,driver.roll)).y+.008+driver.heave
    if(Math.abs(projected-level)>1e-6||Math.abs(Math.min(impactHeight,belt)-height)>1e-6)throw Error('Wall scrape moved with post-impact suspension rebound')
    damage.restore()
  }
  geometry.dispose();material.dispose()
}

function barrierLayers(car){
  const body=new Group(),paint=new MeshPhysicalMaterial(),half=car.width*.5,depth=car.length*.5
  const geometry=surface(body,paint,[half,.32,0,half,.35,.02,half,.31,.05])
  const damage=deformation(body,car)
  for(const id of ['JP','CA'])for(const face of [0,1,2,3]){
    const sim={clock:0,path:{track:{id,length:5807},step:1},settings:{damage:true,wet:true}}
    const direction=face===0||face===3?1:-1
    const right=face<2?0:half*direction,forward=face<2?depth*direction:0
    const normalForward=face<2?direction:0,normalRight=face<2?0:direction
    const panel=['front','rear','left','right'][face]
    const state={total:.52,[panel]:.52}
    const strike=(height,station)=>{
      const pose={heave:height,wallStation:station,side:1}
      state.contact={wall:true,right,forward,pose,speed:9,slideForward:9,slideRight:9,normalForward,normalRight}
      damage.dent(state,sim)
    }
    const offset=id==='JP'?.039:.059
    strike(-offset,2568);strike(offset,840)
    const shader={uniforms:{},vertexShader:'',fragmentShader:''}
    paint.onBeforeCompile(shader)
    const {wallRise,wallScrapes,wallPigments}=shader.uniforms
    const primary=wallScrapes.value[face],secondary=wallScrapes.value[face+4]
    const lower=wallPigments.value[face],upper=wallPigments.value[face+4]
    if(!primary.z||!secondary.z||Math.abs(wallRise.value[face]+offset-.008)>1e-6||Math.abs(wallRise.value[face+4]-offset-.008)>1e-6)throw Error('Vertical wall scrapes lost their impact heights')
    if(id==='JP'&&lower.equals(upper))throw Error('Vertical wall scrapes shared the same paint')
    const previous=primary.z
    sim.clock+=1
    strike(offset-.005,840)
    if(primary.z!==previous||secondary.z<=previous||!(lower.w<upper.w))throw Error('Fresh impact changed the older wall scrape')
    damage.restore()
    const span=face<2?half:depth
    const scrape=(fraction,speed)=>{
      const pose={heave:0,wallStation:fraction===0?2568:840,side:1}
      state.contact={wall:true,right:face<2?span*fraction:right,forward:face<2?forward:-span*fraction,pose,speed,slideForward:5,slideRight:5,normalForward,normalRight}
      damage.dent(state,sim)
    }
    scrape(-.82,9);scrape(.82,7)
    const first=primary.clone(),second=secondary.clone()
    if(!first.z||!second.z||first.y>=second.x)throw Error('Separated scrapes joined prematurely')
    scrape(0,2.2)
    if(!primary.equals(first)||!secondary.equals(second))throw Error('Weak third scrape displaced a strong trace')
    scrape(0,10)
    if(!primary.equals(first)||secondary.x>=0||secondary.y<=0||secondary.y>=second.x)throw Error('Third scrape joined isolated wall marks')
    damage.restore()
    scrape(-.82,9);scrape(.82,7)
    for(let step=0;step<5;step++){
      sim.clock+=.25
      scrape(0,4)
    }
    if(!secondary.equals(second))throw Error('Isolated light touches accumulated into a new wall scrape')
    for(let step=0;step<4;step++){
      sim.clock+=1/120
      scrape(0,4)
    }
    if(!primary.equals(first)||secondary.x>=0||secondary.y<=0||secondary.y>=second.x)throw Error('Repeated light contacts failed to form a new wall scrape')
    damage.restore()
  }
  geometry.dispose();paint.dispose()
}

function barrierBoundary(car){
  const body=new Group(),material=new MeshPhysicalMaterial(),east=car.width*.5
  const geometry=surface(body,material,[east,.32,0,east,.35,.02,east,.31,.05])
  const damage=deformation(body,car)
  const length=5807,step=length/1936,path={track:{id:'JP',length},step}
  const sim={clock:0,path,settings:{damage:true},side:1,yaw:0,road:{yaw:0}}
  for(const entry of [true,false])for(const inside of [true,false])for(const lap of [-1,0,1]){
    const boundary=(entry?856:857)*step+lap*length,shift=inside===entry?.0001:-.0001
    const pose={wallStation:boundary+shift,side:1}
    const contact={wall:true,right:east,forward:.75,pose,speed:9,slideForward:18,slideRight:-9,normalForward:0,normalRight:1}
    sim.progress=boundary-shift-.75
    damage.dent({total:.52,right:.52,contact},sim,lap?{side:1,distance:sim.progress,heading:0}:null)
    const shader={uniforms:{},vertexShader:'',fragmentShader:''}
    material.onBeforeCompile(shader)
    const pigment=shader.uniforms.wallPigments.value[3]
    if(new Color(pigment.x,pigment.y,pigment.z).getHex()!==(inside?0xff6d0e:0xe6e8e5))throw Error('Wall paint sampled after crossing the Suzuka color boundary')
    damage.restore()
  }
  geometry.dispose();material.dispose()
}

function tiltedPanels(car){
  const belt=car.height*('PCGH'.includes(car.type)?.509:.574)
  for(const lateral of [true,false])for(const sign of [-1,1]){
    const body=new Group(),material=new MeshPhysicalMaterial(),points=[]
    const edge=sign*(lateral?car.width:car.length)*.5,run=(lateral?car.base:car.width)*.19
    const face=lateral?(sign<0?'left':'right'):(sign<0?'front':'rear')
    for(const offset of [-run,run]){
      const height=belt*.36
      if(lateral)points.push(edge,height,offset,edge,height+.012,offset,edge,height,offset+.013)
      else points.push(offset,height,edge,offset,height+.012,edge,offset+.013,height,edge)
    }
    const geometry=surface(body,material,points),position=geometry.attributes.position,damage=deformation(body,car)
    const rest=position.array.slice(),component=lateral?0:2
    function strike(direction,slide=1){
      const contact={right:lateral?edge:0,forward:lateral?0:-edge,slideForward:-8*slide,slideRight:8*slide,slideUp:direction*1.6}
      damage.dent({[face]:.82,total:.82,contact})
      const result=[0,9].map(index=>Math.abs(position.array[index+component]-rest[index+component]))
      damage.restore()
      if(rest.some((value,index)=>value!==position.array[index]))throw Error('Tilted impact survived repair on '+face)
      return result
    }
    const positive=strike(1),neutral=strike(0),negative=strike(-1)
    if(!(positive[0]>neutral[0]&&neutral[0]>negative[0]&&positive[1]<neutral[1]&&neutral[1]<negative[1]))throw Error('Dent failed to follow contact slope on '+face+' '+JSON.stringify({positive,neutral,negative}))
    const opposite=strike(0,-1),still=strike(0,0)
    if(!(opposite[0]>still[0]&&still[0]>neutral[0]&&opposite[1]<still[1]&&still[1]<neutral[1]))throw Error('Dent failed to follow sliding direction on '+face)
    geometry.dispose();material.dispose()
  }
}

function separatedDents(car){
  const height=car.height*('PCGH'.includes(car.type)?.509:.574)*.54
  for(const direction of [-1,1]){
    const depth=direction*car.length*.5,reach=car.width*.38
    const face=direction<0?'front':'rear'
    const body=new Group(),material=new MeshPhysicalMaterial(),points=[]
    for(const offset of [-reach,0,reach])points.push(offset,height,depth,offset+.01,height,depth,offset,height+.01,depth)
    const geometry=surface(body,material,points),position=geometry.attributes.position,damage=deformation(body,car)
    const rest=position.array.slice()
    const strike=(right,total)=>damage.dent({[face]:total,total,contact:{forward:-depth,right}})
    const compression=index=>Math.abs(position.getZ(index)-Math.fround(depth))
    strike(0,.94)
    const centered=compression(3)
    damage.restore()
    for(const side of [-1,1]){
      const first=side<0?0:6,second=6-first
      strike(side*reach,.47)
      const initial=compression(first)
      strike(-side*reach,.94)
      const middle=compression(3)/centered
      if(!(middle>.3&&middle<.55&&compression(first)>=initial&&compression(second)>0))throw Error('Separated '+face+' dents merged or receded at '+middle)
      damage.restore()
      if(rest.some((value,index)=>position.array[index]!==value))throw Error('Separated '+face+' dents survived repair')
    }
    geometry.dispose();material.dispose()
  }
}

function retainedDents(car){
  const height=car.height*('PCGH'.includes(car.type)?.509:.574)*.54
  for(const lateral of [false,true])for(const sign of [-1,1]){
    const face=lateral?(sign<0?'left':'right'):(sign<0?'front':'rear')
    const edge=sign*(lateral?car.width:car.length)*.5,radius=(lateral?car.base:car.width)*.5
    const body=new Group(),material=new MeshPhysicalMaterial(),points=[]
    for(let index=-36;index<=36;index++){
      const offset=radius*index/40
      if(lateral)points.push(edge,height,offset,edge,height+.006,offset,edge,height,offset+.006)
      else points.push(offset,height,edge,offset,height+.006,edge,offset+.006,height,edge)
    }
    const geometry=surface(body,material,points),position=geometry.attributes.position,damage=deformation(body,car)
    const rest=position.array.slice(),component=lateral?0:2
    const strike=(side,total)=>{
      const offset=radius*.76*side
      const contact=lateral?{right:edge,forward:-offset}:{right:offset,forward:-edge}
      damage.dent({[face]:total,total,contact})
      return Array.from({length:73},(_,index)=>sign*(rest[9*index+component]-position.array[9*index+component]))
    }
    for(const side of [-1,1]){
      const first=lateral?.72:.24,second=lateral?.27:.10,total=first+second
      const prior=strike(side,first),both=strike(-side,total)
      if(Math.max(...prior)<.006)throw Error('No first impact on '+face)
      if(both.some((depth,index)=>depth+1e-6<prior[index]))throw Error('Remote contact reversed a permanent dent on '+face)
      damage.restore()
      strike(-side,second)
      const reverse=strike(side,total)
      if(reverse.some((depth,index)=>Math.abs(depth-both[index])>1e-6))throw Error('Dent overlap depended on contact order on '+face)
      damage.restore()
      if(rest.some((value,index)=>position.array[index]!==value))throw Error('Permanent dent survived repair on '+face)
    }
    geometry.dispose();material.dispose()
  }
}

function cornerSpread(car){
  for(const direction of [-1,1])for(const lateral of [false,true]){
    const body=new Group(),material=new MeshPhysicalMaterial(),points=[]
    const fixed=direction*(lateral?car.width:car.length)*.5,height=car.height*.27,edge=lateral?car.base*.24:car.width*.365
    for(const offset of [-edge,edge]){
      const east=lateral?fixed:offset,depth=lateral?offset:fixed
      points.push(east,height,depth,east+.01,height+.02,depth,east-.03,height+.015,depth+.01)
    }
    const geometry=surface(body,material,points),damage=deformation(body,car)
    const face=lateral?(direction<0?'left':'right'):(direction<0?'front':'rear')
    const positions=geometry.attributes.position.array,component=lateral?0:2
    for(const side of [-1,1]){
      let previous=0
      for(const severity of [.18,.52,.9]){
        const contact=lateral?{right:fixed,forward:-edge*side}:{right:edge*side,forward:-fixed}
        damage.dent({[face]:severity,total:severity,contact})
        const first=Math.abs(positions[component]-Math.fround(fixed)),last=Math.abs(positions[component+9]-Math.fround(fixed))
        const ratio=side<0?last/first:first/last
        if(!(ratio>previous&&ratio<.5)||severity===.18&&ratio>.13)throw Error('Incorrect spread from offset impact at '+face)
        previous=ratio
      }
      damage.restore()
    }
    geometry.dispose();material.dispose()
  }
}

function sparseImpacts(car){
  const body=new Group(),paint=new MeshPhysicalMaterial(),points=[],block=9*512
  for(const depth of [-car.length*.5,0,car.length*.5])for(let index=0;index<512;index++){
    points.push(0,.4,depth,.03,.4,depth,0,.43,depth)
  }
  const panel=surface(body,paint,points)
  const rig=deformation(body,car),position=panel.attributes.position
  rig.dent({front:.32,total:.32})
  if(position.updateRanges.length!==1||position.updateRanges[0].start!==0||position.updateRanges[0].count!==block)throw Error('Forward collision modified unrelated faces')
  for(const attribute of [position,panel.attributes.normal])attribute.clearUpdateRanges()
  rig.dent({rear:.28,total:.28})
  if(position.updateRanges.length!==2||position.updateRanges[1].start!==block*2)throw Error('Missing rear impact or front repair')
  if(position.getZ(0)!==Math.fround(points[2])||position.array[block*2+2]>=Math.fround(points[block*2+2]))throw Error('Disjoint damage did not follow changed face')
  for(const depth of [-1,1]){
    const start=depth===1?block*2:0
    rig.dent(depth===1?{rear:.47,total:.47}:{front:.47,total:.47})
    if(position.array[start+2]===Math.fround(points[start+2]))throw Error('Revisited collision missed cached face')
    for(let item=start+9;item<start+block;item++)if(position.array[item]!==position.array[start+item%9])throw Error('Repeated vertex separated from its source')
  }
  rig.restore();panel.dispose();paint.dispose()
}

function slicedUploads(car){
  const body=new Group(),paint=new MeshPhysicalMaterial(),points=[],slice=64*9
  for(let vertex=0;vertex<512;vertex++){
    const depth=vertex===177?-car.length*.5:vertex===408?car.length*.5:0
    points.push(0,.4,depth,.03,.4,depth,0,.43,depth)
  }
  const panel=surface(body,paint,points),rig=deformation(body,car)
  function range(first,last){
    for(const attribute of [panel.attributes.position,panel.attributes.normal]){
      const ranges=attribute.updateRanges
      if(ranges.length!==1||ranges[0].start!==first*slice||ranges[0].count!==(last-first)*slice)throw Error('Incorrect partial upload '+JSON.stringify(ranges))
    }
  }
  rig.dent({front:.32,total:.32});range(2,3)
  rig.dent({rear:.47,total:.47});range(2,7)
  rig.dent({rear:.54,total:.54});range(2,7)
  for(const attribute of [panel.attributes.position,panel.attributes.normal])attribute.clearUpdateRanges()
  rig.restore();range(6,7)
  panel.dispose();paint.dispose()
}

export function checkPanels(car){
  joinedPanels(car)
  panelFollowers(car)
  panelRebound(car)
  panelSnapshots(car)
  passiveSnapshots(car)
  slidingPaint(car)
  cornerPaint(car)
  rubberPrints(car)
  timedTyreWash(car)
  timedTransfers(car)
  timedAdhesion(car)
  timedRinsing(car)
  wallShelter(car)
  cornerAdhesion(car)
  washDirection(car)
  rivalFinish(car)
  sprayLocation(car)
  lampSpray(car)
  groupedGlazing(car)
  stackedGlazing(car)
  tiltedPanels(car)
  separatedDents(car)
  retainedDents(car)
  groupedContacts(car)
  fineContacts(car)
  paintCoordinates(car)
  meetingHeight(car)
  stackedContacts(car)
  openWheelBarrier(car)
  barrierHeight(car)
  barrierLayers(car)
  barrierBoundary(car)
  cornerSpread(car)
  sparseImpacts(car)
  slicedUploads(car)
}
