const assert=require('node:assert/strict')

function geometryData(parent,car,report){
  parent.traverse(mesh=>{
    if(!mesh.geometry)return
    const {attributes,index}=mesh.geometry
    for(const attribute of Object.values(attributes)){
      const values=attribute.array
      for(let key=0;key<values.length;key++)if(!Number.isFinite(values[key]))assert.fail(`${car.name} ${mesh.name} non-finite vertex`)
    }
    if(index)for(let key=0;key<index.count;key++)if(index.array[key]>=attributes.position.count)assert.fail(`${car.name} ${mesh.name} index outside mesh`)
    report.geometries++
  })
}

function gtIntakes(parent,car,report,Vector3){
  const screens=parent.children.filter(mesh=>mesh.name==='gt-radiator')
  const walls=parent.children.filter(mesh=>mesh.name==='gt-duct-wall')
  assert.equal(screens.length,car.id===17?5:car.id===20?4:3,`${car.name} intake count`)
  assert.equal(walls.length,screens.length*4,`${car.name} intake walls`)
  const width=mesh=>mesh.geometry.index.array[2]-1
  const point=new Vector3(),joint=new Vector3()
  for(const [index,screen] of screens.entries()){
    assert.ok(screen.material.userData.panelFollower,`${car.name} fixed intake surface`)
    if(!report.low)assert.ok(screen.material.customProgramCacheKey().startsWith('hexagonal-grille-'),`${car.name} grille pattern`)
    const position=screen.geometry.attributes.position,stride=width(screen),rows=position.count/stride
    for(const edge of [0,1])for(const vertical of [false,true]){
      const wall=walls[4*index+2*edge+Number(vertical)],lip=wall.geometry.attributes.position
      const columns=width(wall),height=lip.count/columns
      const length=vertical?rows:stride,depth=vertical?columns:height
      assert.equal(length,vertical?height:columns)
      for(let step=0;step<length;step++){
        const cursor=vertical?step*stride+edge*(stride-1):step+edge*(rows-1)*stride
        const inner=vertical?step*columns:step
        const outer=inner+(depth-1)*(vertical?1:columns)
        point.fromBufferAttribute(position,cursor).applyMatrix4(screen.matrixWorld)
        joint.fromBufferAttribute(lip,inner).applyMatrix4(wall.matrixWorld)
        assert.ok(point.distanceTo(joint)<1e-6,`${car.name} grille seam`)
        joint.fromBufferAttribute(lip,outer).applyMatrix4(wall.matrixWorld)
        assert.ok(point.distanceTo(joint)>0.003,`${car.name} duct depth`)
        report.ductJoints=(report.ductJoints??0)+1
      }
    }
  }
}

function fixedWing(parent,car,report,Vector3,Raycaster){
  const group=car.type==='P'?'prototype':'gt'
  const upper=parent.getObjectByName(`${group}-foil-upper`),lower=parent.getObjectByName(`${group}-foil-lower`)
  const posts=parent.children.filter(mesh=>mesh.name===`${group}-wing-post`)
  const plates=parent.children.filter(mesh=>mesh.name===`${group}-endplate`)
  if(group==='prototype'){
    const fins=parent.children.filter(mesh=>mesh.name==='prototype-fin')
    assert.equal(fins.length,car.id===11?0:2,`${car.name} fin`)
    if(car.id===9){
      assert.ok(!upper&&!lower&&!posts.length&&!plates.length,`${car.name} early wingless trim`)
      return
    }
  }
  assert.equal(posts.length,report.low&&group==='prototype'?2:4)
  assert.equal(plates.length,2)
  const width=mesh=>mesh.geometry.index.array[2]-1
  const point=new Vector3(),joint=new Vector3(),ray=new Raycaster()
  const deck=parent.children.filter(mesh=>mesh.name==='coach-deck')
  const shoes=parent.children.filter(mesh=>mesh.name==='gt-shoe')
  const shoesides=parent.children.filter(mesh=>mesh.name==='gt-shoe-edge')
  assert.equal(deck.length,group==='prototype'?4:2)
  assert.equal(shoes.length,report.low||group==='prototype'?0:2)
  assert.equal(shoesides.length,shoes.length*4)
  const deckHeight=(mesh,cursor)=>{
    point.fromBufferAttribute(mesh.geometry.attributes.position,cursor).applyMatrix4(mesh.matrixWorld)
    ray.ray.direction.set(0,-1,0)
    ray.ray.origin.copy(point).addScaledVector(ray.ray.direction,-0.1)
    const hit=ray.intersectObjects(deck,false)[0]
    assert.ok(hit,`${car.name} wing mount outside deck`)
    return hit.point.y
  }
  for(const side of shoesides){
    const stride=width(side),base=side.geometry.attributes.position.count-stride
    for(let cursor=0;cursor<stride;cursor++){
      const height=deckHeight(side,cursor)
      assert.ok(point.y<height,`${car.name} wing shoe base`)
      joint.fromBufferAttribute(side.geometry.attributes.position,base+cursor).applyMatrix4(side.matrixWorld)
      assert.ok(joint.y>height,`${car.name} wing shoe cover`)
      report.shoeJoints=(report.shoeJoints??0)+1
    }
  }
  for(const foil of [upper,lower]){
    const {position}=foil.geometry.attributes,stride=width(foil)
    for(const edge of [0,stride-1])for(let cursor=edge;cursor<position.count;cursor+=stride){
      point.fromBufferAttribute(position,cursor).applyMatrix4(foil.matrixWorld)
      const side=Math.sign(point.x)
      ray.ray.direction.set(-side,0,0)
      ray.ray.origin.copy(point).addScaledVector(ray.ray.direction,-0.01)
      const hit=ray.intersectObjects(plates,false)[0]
      assert.ok(hit&&Math.abs(hit.distance-0.01)<0.0001,`${car.name} endplate ${cursor}`)
      report[`${group}Tips`]++
    }
  }
  for(const post of posts){
    const {position}=post.geometry.attributes
    for(let cursor=0;cursor<width(post);cursor++){
      const height=deckHeight(post,cursor)
      assert.ok(point.y<height,`${car.name} detached tail support`)
    }
    for(let cursor=position.count-width(post);cursor<position.count;cursor++){
      point.fromBufferAttribute(position,cursor).applyMatrix4(post.matrixWorld)
      ray.ray.direction.set(0,-1,0)
      ray.ray.origin.copy(point).addScaledVector(ray.ray.direction,-0.1)
      const ceiling=ray.intersectObject(upper,false)[0],floor=ray.intersectObject(lower,false)[0]
      assert.ok(ceiling&&floor&&ceiling.point.y>=point.y&&floor.point.y<=point.y,`${car.name} upright ${cursor}`)
      report[`${group}Mounts`]++
    }
  }
}

function rearWing(parent,car,report,Vector3){
  const {update}=parent.userData.formulaWing
  const columns=report.low?10:28,rows=report.low?13:53
  const vector=new Vector3()
  const profile=(name,face)=>{
    const mesh=parent.getObjectByName(name),position=mesh.geometry.attributes.position
    assert.equal(position.count,rows*columns)
    return Array.from({length:rows},(_,row)=>Array.from({length:columns/2+1},(_,column)=>{
      const index=row*columns+(face*column+columns)%columns
      vector.fromBufferAttribute(position,index).applyMatrix4(mesh.matrixWorld)
      return [vector.z,vector.y]
    }))
  }
  const fixed=profile('rear-foil',1)
  const ordinate=(section,south)=>{
    for(let index=1;index<section.length;index++){
      const [start,base]=section[index-1],[end,tip]=section[index]
      if(start<=south&&south<=end)return base+(tip-base)*(south-start)/(end-start)
    }
    assert.fail(`${car.name} missing rear wing section at ${south}`)
  }
  const mounts=parent.children.filter(mesh=>mesh.name==='rear-foil-mount')
  assert.equal(mounts.length,2)
  const center=(rows-1)/2,underside=profile('rear-foil',-1)[center]
  for(const mount of mounts){
    const base=vector.set(0,-mount.geometry.parameters.height/2,0).applyMatrix4(mount.matrixWorld)
    assert.ok(ordinate(fixed[center],base.z)>=base.y&&ordinate(underside,base.z)<=base.y,`${car.name} mount seat`)
  }
  for(let step=12;step>=0;step--){
    update(step/12)
    parent.updateMatrixWorld(true)
    const flap=profile('rear-flap',-1)
    for(const [row,bottom] of fixed.entries()){
      const top=flap[row]
      assert.ok(top[0][0]<bottom.at(-1)[0],`${car.name} rear wing overlap ${step} row ${row}`)
      for(const [south] of [...top,...bottom]){
        if(south<top[0][0]||south>bottom.at(-1)[0])continue
        const gap=ordinate(top,south)-ordinate(bottom,south)
        assert.ok(gap>0.001,`${car.name} rear wing travel ${step} row ${row} gap ${gap}`)
        report.minRearSlotMm=Math.min(report.minRearSlotMm??Infinity,Math.round(gap*10000)/10)
        report.rearSamples++
      }
    }
  }
}

function frontWing(parent,car,report){
  const foils=parent.children.filter(mesh=>mesh.name==='front-foil')
  const plates=parent.children.filter(mesh=>mesh.name==='front-endplate')
  const links=parent.children.filter(mesh=>mesh.name==='front-foil-link')
  const columns=report.low?10:28,rows=report.low?17:49
  assert.equal(foils.length,car.id===4?5:4,`${car.name} front wing`)
  assert.equal(plates.length,2)
  assert.equal(links.length,report.low?0:(foils.length-1)*6)
  const sections=foils.map(mesh=>{
    const position=mesh.geometry.attributes.position
    assert.equal(position.count,columns*rows)
    return Array.from({length:rows},(_,row)=>{
      const face=direction=>Array.from({length:columns/2+1},(_,column)=>{
        const index=row*columns+(columns+direction*column)%columns
        return [position.getZ(index),position.getY(index)]
      })
      return {east:position.getX(row*columns),upper:face(1),lower:face(-1)}
    })
  })
  const height=(face,south)=>{
    for(let key=1;key<face.length;key++){
      const [start,low]=face[key-1],[end,high]=face[key]
      if(start<=south&&south<=end)return low+(high-low)*(south-start)/(end-start)
    }
    assert.fail(`${car.name} wing outside chord ${south}`)
  }
  for(let layer=1;layer<sections.length;layer++)for(let row=0;row<rows;row++){
    const bottom=sections[layer-1][row].upper,top=sections[layer][row].lower
    assert.ok(top[0][0]<bottom.at(-1)[0],`${car.name} missing slot overlap`)
    for(const [south] of [...bottom,...top]){
      if(south<top[0][0]||south>bottom.at(-1)[0])continue
      const gap=height(top,south)-height(bottom,south)
      assert.ok(gap>0.001,`${car.name} front wing slot ${layer} row ${row} gap ${gap}`)
      report.minSlotMm=Math.min(report.minSlotMm??Infinity,Math.round(gap*10000)/10)
      report.slotSamples++
    }
  }
  for(const plate of plates){
    const position=plate.geometry.attributes.position
    const side=Math.sign(plate.position.x),row=side<0?0:rows-1
    const inside=(south,up)=>{
      for(let index=0;index<position.count;index+=3){
        const area=offset=>{
          const start=index+offset,end=index+(offset+1)%3
          return (position.getZ(start)-south)*(position.getY(end)-up)-(position.getZ(end)-south)*(position.getY(start)-up)
        }
        const signs=[area(0),area(1),area(2)]
        if(signs.every(value=>value>=0)||signs.every(value=>value<=0))return true
      }
      return false
    }
    for(const foil of sections){
      const tip=foil[row]
      assert.ok(Math.abs(tip.east-plate.position.x-0.006)<0.006)
      for(const [south,up] of [...tip.upper,...tip.lower])assert.ok(inside(south,up),`${car.name} exposed foil tip ${south}, ${up}`)
    }
  }
  for(const link of links){
    const position=link.geometry.attributes.position
    const row=sections[0].findIndex(section=>Math.abs(section.east-link.position.x-0.002)<0.0001)
    const contacts=sections.map((foil,layer)=>{
      const {upper,lower}=foil[row]
      for(let key=0;key<position.count;key++){
        const south=position.getZ(key),up=position.getY(key)
        if(south<upper[0][0]||south>upper.at(-1)[0])continue
        if(up>=height(lower,south)&&up<=height(upper,south))return layer
      }
      return -1
    }).filter(layer=>layer>=0)
    assert.ok(contacts.length===2&&contacts[1]===contacts[0]+1,`${car.name} bracket ${row} touches ${contacts}`)
    report.brackets++
  }
}

async function check(){
  const {Box3,DoubleSide,Group,MeshStandardMaterial,Vector3,Raycaster}=await import('three')
  const {cars}=await import('./catalog.js')
  const {sculpt}=await import('./sculpt.js')
  const {formulaCar}=await import('./formula.js')
  const material=()=>new MeshStandardMaterial({side:DoubleSide})
  const low=process.argv.includes('--low')
  const filters=process.argv.slice(2).filter(value=>value!=='--low').map(Number)
  const report={low,cars:0,openWheels:0,geometries:0,slotSamples:0,rearSamples:0,brackets:0,gtTips:0,gtMounts:0,prototypeTips:0,prototypeMounts:0,maxLengthError:0,maxAxleError:0,maxFenderDelta:0,maxHeightDelta:0,maxOverallHeightDelta:0,maxFormulaWidthDelta:0}
  for(const car of cars){
    if(filters.length&&!filters.includes(car.id))continue
    const parent=new Group()
    if([1,2,4].includes(car.id))formulaCar(parent,car,material(),material(),material(),material(),material(),low)
    else sculpt({car,parent,red:material(),paint:material(),glass:material(),black:material(),silver:material(),white:material(),radius:car.wheelRadius??0.35,low})
    parent.updateMatrixWorld(true)
    geometryData(parent,car,report)
    if(car.type==='G')gtIntakes(parent,car,report,Vector3)
    if(car.type==='G'||car.type==='P')fixedWing(parent,car,report,Vector3,Raycaster)
    if([1,2,4].includes(car.id)){
      frontWing(parent,car,report)
      rearWing(parent,car,report,Vector3)
    }
    const envelope=new Box3().setFromObject(parent,true),size=envelope.getSize(new Vector3())
    const fenders=new Box3(),wheelCenters=[],main=new Box3()
    for(const mesh of parent.children){
      if(mesh.name==='roof-aerial'||mesh.name==='roof-scoop')continue
      main.union(new Box3().setFromObject(mesh,true))
    }
    for(const mesh of parent.children.filter(mesh=>mesh.name==='wheel-fender')){
      const bounds=new Box3().setFromObject(mesh,true)
      fenders.union(bounds)
      wheelCenters.push(Math.abs((bounds.min.z+bounds.max.z)/2))
    }
    const millimeters=value=>Math.round(value*10000)/10
    const length=millimeters(size.z-car.length),height=millimeters(main.max.y-car.height),overall=millimeters(envelope.max.y-car.height)
    const formula=car.type==='F'
    assert.equal(wheelCenters.length,formula?0:4,`${car.name} wheel openings`)
    const width=millimeters(size.x-car.width)
    const fender=formula?0:millimeters(fenders.max.x-fenders.min.x-car.width)
    const axle=formula?0:millimeters(Math.max(...wheelCenters.map(center=>Math.abs(center-car.base/2))))
    const tyreEnvelope=formula?millimeters(Math.max(size.x,...car.wheels.map(([track,breadth])=>track+breadth))-car.width):undefined
    if(formula){
      report.openWheels++
      report.maxFormulaWidthDelta=Math.max(report.maxFormulaWidthDelta,Math.abs(tyreEnvelope))
      if([3,5].includes(car.id)){
        const [,breadth,radius]=car.wheels[0]
        const bounds=new Box3(),point=new Vector3()
        for(const mesh of parent.children.filter(mesh=>mesh.name==='formula-wing')){
          const {position}=mesh.geometry.attributes
          for(let index=0;index<position.count;index++){
            point.fromBufferAttribute(position,index).applyMatrix4(mesh.matrixWorld)
            if(point.z<0)bounds.expandByPoint(point)
          }
        }
        const margin=millimeters(-car.base/2-bounds.max.z-Math.hypot(breadth/2,radius))
        assert.ok(!bounds.isEmpty()&&margin>0,`${car.name} front wing clearance ${margin}`)
        report[car.id===3?'mclarenMarginMm':'lotusMarginMm']=margin
      }
    }
    if(filters.length||Math.abs(length)>1||Math.abs(height)>10||Math.abs(fender)>10||axle>1||Math.abs(tyreEnvelope)>10)console.log(car.id,car.name,JSON.stringify({length,height,overall,width,tyreEnvelope,fender,axle}))
    report.maxLengthError=Math.max(report.maxLengthError,Math.abs(length))
    report.maxAxleError=Math.max(report.maxAxleError,axle)
    report.maxFenderDelta=Math.max(report.maxFenderDelta,Math.abs(fender))
    report.maxHeightDelta=Math.max(report.maxHeightDelta,Math.abs(height))
    report.maxOverallHeightDelta=Math.max(report.maxOverallHeightDelta,Math.abs(overall))
    report.cars++
  }
  console.log(JSON.stringify(report))
  assert.ok(report.cars&&report.maxLengthError<1,'body length')
  assert.ok(report.maxAxleError<1,'wheel opening center')
  assert.ok(report.maxFenderDelta<=10,'fender width')
  assert.ok(report.maxHeightDelta<=10,'height excluding rally roof accessories')
  assert.ok(report.maxFormulaWidthDelta<1,'formula width including tyres')
}

check().catch(error=>{console.error(error);process.exitCode=1})
