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

function fenderSeams(parent,car,report,Vector3){
  const reversed=[33,34,60,61].includes(car.id)
  const shoulders=[[],[]],arches=[]
  for(const mesh of parent.children){
    const fender=mesh.name==='wheel-fender'
    if(!fender&&!['gt3-deck','coach-deck'].includes(mesh.name))continue
    const {index,attributes:{position,normal}}=mesh.geometry,stride=index.array[2]-1
    if(!fender)for(let col=0;col<stride;col++){
      if(position.getX(col)!==0||Math.abs(normal.getX(col))>.36)continue
      assert.equal(normal.getX(col),0,`${car.name} off-center normal`)
      report.centerNormals=(report.centerNormals??0)+1
    }
    for(let vertex=0;vertex<position.count;vertex++){
      if(Math.abs(normal.getX(vertex)**2+normal.getY(vertex)**2+normal.getZ(vertex)**2-1)>1e-5)assert.fail(`${car.name} degenerate ${mesh.name} normal at ${vertex}`)
    }
    if(mesh.userData.midDeck)continue
    const start=reversed&&fender?0:position.count-stride
    const row=Array.from({length:stride},(_,index)=>new Vector3().fromBufferAttribute(position,start+index).applyMatrix4(mesh.matrixWorld))
    if(!fender){shoulders[Number(row[0].x>0)].push(...row);continue}
    arches.push(row)
    const first=new Vector3(),second=new Vector3(),third=new Vector3()
    for(let offset=0;offset<index.count;offset+=3){
      first.fromBufferAttribute(position,index.array[offset])
      second.fromBufferAttribute(position,index.array[offset+1]).sub(first)
      third.fromBufferAttribute(position,index.array[offset+2]).sub(first)
      assert.ok(second.cross(third).x*(reversed?1:-1)>0,`${car.name} inverted fender triangle ${offset/3}`)
      report.fenderFaces=(report.fenderFaces??0)+1
    }
  }
  for(const edge of shoulders)edge.sort((left,right)=>left.z-right.z)
  const joint=new Vector3()
  for(const arch of arches){
    const edge=shoulders[Number(arch[0].x>0)]
    const compare=(inner,outer)=>{
      let cursor=1
      for(const point of inner){
        if(point.z<outer[0].z||point.z>outer.at(-1).z)continue
        while(outer[cursor].z<point.z)cursor++
        const from=outer[cursor-1],to=outer[cursor]
        joint.lerpVectors(from,to,(point.z-from.z)/(to.z-from.z))
        const gap=joint.distanceTo(point)
        assert.ok(gap<1e-6,`${car.name} body seam ${point.z} gap ${gap}`)
        report.shoulderJoints=(report.shoulderJoints??0)+1
      }
    }
    for(let index=1;index<arch.length;index++)assert.ok(arch[index].z>arch[index-1].z,`${car.name} folded shoulder ${index}`)
    compare(arch,edge)
    compare(edge,arch)
  }
}

function fasteners(parent,car,report,Vector3,Raycaster){
  const [heads,lips,walls,floors]=['head','lip','wall','floor'].map(name=>parent.children.filter(mesh=>mesh.name==='socket-'+name))
  assert.ok([lips,walls,floors].every(parts=>parts.length===heads.length))
  if(report.low){assert.equal(heads.length,0);return}
  if(car.type==='G'||car.type==='P'&&car.id!==9||[33,60,61].includes(car.id))assert.ok(heads.length>0)
  if(!heads.length)return
  const first=new Vector3(),second=new Vector3(),center=new Vector3()
  const ray=new Raycaster(new Vector3(),new Vector3(),0,.0085)
  const fixed=parent.children.filter(mesh=>mesh.isMesh&&!mesh.material.transparent)
  const read=(point,part,index)=>point.fromBufferAttribute(part.geometry.attributes.position,index).applyMatrix4(part.matrixWorld)
  for(const [index,head] of heads.entries()){
    const lip=lips[index],wall=walls[index],floor=floors[index]
    for(let corner=0;corner<=6;corner++){
      read(first,head,57+corner*3);read(second,lip,corner*3)
      assert.ok(first.distanceTo(second)<1e-6,`${car.name} screw shoulder`)
      read(first,lip,19+corner*3);read(second,wall,corner)
      assert.ok(first.distanceTo(second)<1e-6,`${car.name} screw lip`)
      read(first,wall,7+corner);read(second,floor,7+corner)
      assert.ok(first.distanceTo(second)<1e-6,`${car.name} screw socket`)
    }
    read(center,floor,0)
    read(first,floor,7).sub(center);read(second,floor,8).sub(center)
    ray.ray.direction.crossVectors(second,first).normalize()
    ray.ray.origin.copy(center).addScaledVector(first,.19).addScaledVector(second,.14).addScaledVector(ray.ray.direction,-.008)
    const hit=ray.intersectObjects(fixed,false)[0]
    assert.ok(hit?.object===floor,`${car.name} screw socket ${index} covered by ${hit?.object.name}`)
    report.fasteners=(report.fasteners??0)+1
  }
}

function porscheLights(parent,car,report,Vector3,Raycaster){
  const parts=name=>parent.children.filter(mesh=>mesh.name===name)
  const beds=parts('gt3-lamp-bed'),covers=parts('gt3-lamp-cover')
  const rings=parts('gt3-projector-ring'),glass=parts('gt3-projector-glass'),lights=parts('gt3-lamp-led')
  assert.equal(beds.length,2)
  assert.equal(covers.length,2)
  assert.equal(rings.length,6)
  assert.equal(glass.length,2)
  assert.equal(lights.length,8)
  const point=new Vector3(),joint=new Vector3(),ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,.15)
  const read=(target,mesh,index)=>target.fromBufferAttribute(mesh.geometry.attributes.position,index).applyMatrix4(mesh.matrixWorld)
  for(const [index,lens] of glass.entries()){
    const stride=lens.geometry.index.array[2]-1
    const parts=[lens,...rings.slice(index*3,index*3+3).reverse()]
    for(let edge=0;edge<3;edge++)for(let column=0;column<stride;column++){
      read(point,parts[edge],parts[edge].geometry.attributes.position.count-stride+column)
      read(joint,parts[edge+1],column)
      assert.ok(point.distanceTo(joint)<1e-6,`${car.name} projector seam ${edge}`)
      report.projectorJoints=(report.projectorJoints??0)+1
    }
  }
  for(const part of [...lights,...glass,...rings]){
    const {position}=part.geometry.attributes
    for(let vertex=0;vertex<position.count;vertex+=3){
      read(point,part,vertex)
      ray.ray.origin.copy(point).y+=.075
      const cover=ray.intersectObjects(covers,false)[0],bed=ray.intersectObjects(beds,false)[0]
      const clearance=.075-cover?.distance,depth=bed?.distance-.075
      assert.ok(clearance>.003&&depth>.0001,`${car.name} ${part.name} cover ${clearance} bed ${depth}`)
      report.lampMarginMm=Math.min(report.lampMarginMm??Infinity,Math.round(clearance*10000)/10)
      report.lampSamples=(report.lampSamples??0)+1
    }
  }
}

function porscheDeck(parent,car,report,Vector3,Raycaster){
  const parts=name=>parent.children.filter(mesh=>mesh.name===name)
  const deck=[...parts('gt3-deck'),...parts('gt3-backlight-base')]
  const mounts=parts('gt3-wing-foot'),screens=parts('gt3-deck-screen'),vanes=parts('gt3-deck-vane')
  const rims=parts('outlet-rim'),walls=parts('gt3-outlet-wall'),bores=parts('outlet-bore')
  assert.equal(deck.length,4)
  assert.equal(screens.length,2)
  assert.equal(mounts.length,car.id===60?0:2)
  assert.equal(vanes.length,18)
  assert.ok([rims,walls,bores].every(part=>part.length===2))
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,.25)
  const stride=mesh=>mesh.geometry.index.array[2]-1
  const point=new Vector3(),end=new Vector3()
  const read=(target,mesh,index)=>target.fromBufferAttribute(mesh.geometry.attributes.position,index).applyMatrix4(mesh.matrixWorld)
  for(const mesh of screens){
    if(!report.low)assert.ok(mesh.material.customProgramCacheKey().startsWith('hexagonal-grille-xz-'))
    const columns=stride(mesh)
    for(let index=1;index<mesh.geometry.attributes.position.count;index++){
      if(index%columns===0)continue
      read(point,mesh,index)
      ray.ray.origin.copy(point).y+=.1
      const hit=ray.intersectObjects(deck,false)[0]
      assert.ok(hit&&hit.distance>.101,`${car.name} deck screen obstruction ${index} ${hit?.distance}`)
      report.deckClearanceMm=Math.min(report.deckClearanceMm??Infinity,Math.round((hit.distance-.1)*1e4)/10)
      report.deckSamples=(report.deckSamples??0)+1
    }
  }
  for(const mesh of vanes){
    const columns=stride(mesh)
    for(let index=0;index<mesh.geometry.attributes.position.count;index++){
      read(point,mesh,index)
      ray.ray.origin.copy(point).y+=.1
      assert.equal(ray.intersectObjects(mounts,false).length,0,`${car.name} deck vane intersects foot ${index}`)
      if(index%columns===Math.floor(columns/2)){
        const hit=ray.intersectObjects(screens,false)[0]
        assert.ok(hit&&hit.distance>.104,`${car.name} deck vane obstruction ${index} ${hit?.distance}`)
      }
      report.vaneSamples=(report.vaneSamples??0)+1
    }
  }
  for(const [index,wall] of walls.entries()){
    const rim=rims[index],bore=bores[index],columns=stride(wall)
    if(!report.low)assert.equal(wall.geometry.attributes.color.count,wall.geometry.attributes.position.count)
    for(let column=0;column<columns;column++){
      read(point,wall,column)
      read(end,rim,rim.geometry.attributes.position.count-columns+column)
      assert.ok(point.distanceTo(end)<1e-6,`${car.name} exhaust rim seam`)
      read(point,wall,wall.geometry.attributes.position.count-columns+column)
      read(end,bore,bore.geometry.attributes.position.count-columns+column)
      assert.ok(point.distanceTo(end)<1e-6,`${car.name} exhaust liner seam`)
      report.exhaustJoints=(report.exhaustJoints??0)+2
    }
  }
}

function bodyIntakes(parent,car,report,Vector3,Raycaster,side=false){
  const prefix=car.type==='P'?'prototype-vent-':'gt-vent-'
  const screens=parent.children.filter(mesh=>mesh.name===(side?prefix+'screen':'gt-radiator'))
  const walls=parent.children.filter(mesh=>mesh.name===(side?prefix+'lining':'gt-duct-wall'))
  const flares=parent.children.filter(mesh=>mesh.name===prefix+'flare')
  const count=side?([15,18,19,21].includes(car.id)?4:2):car.type!=='G'?2:car.id===17?5:car.id===20?4:3
  if(side)assert.equal(flares.length,walls.length)
  assert.equal(screens.length,count,`${car.name} intake count`)
  assert.equal(walls.length,screens.length*4,`${car.name} intake walls`)
  const width=mesh=>mesh.geometry.index.array[2]-1
  const point=new Vector3(),joint=new Vector3()
  const solid=parent.children.filter(mesh=>mesh.isMesh&&!mesh.material.transparent&&(!side||!['fin','bead','edge'].some(part=>mesh.name===prefix+part)))
  const ray=new Raycaster(new Vector3(),new Vector3(0,0,1),0,.09995)
  for(const [index,screen] of screens.entries()){
    assert.ok(screen.material.userData.panelFollower,`${car.name} fixed intake surface`)
    if(!report.low)assert.ok(screen.material.customProgramCacheKey().startsWith('hexagonal-grille-'),`${car.name} grille pattern`)
    const position=screen.geometry.attributes.position,stride=width(screen),rows=position.count/stride
    if(side)for(let row=1;row<rows-1;row+=3)for(let col=1;col<stride-1;col+=4){
      ray.ray.origin.fromBufferAttribute(position,row*stride+col).applyMatrix4(screen.matrixWorld)
      ray.ray.direction.set(-Math.sign(ray.ray.origin.x),0,0)
      ray.ray.origin.addScaledVector(ray.ray.direction,-.1)
      const hit=ray.intersectObjects(solid,false)[0]
      assert.ok(!hit,`${car.name} side screen ${row}/${col} masked by ${hit?.object.name}`)
      report.ventSightlines=(report.ventSightlines??0)+1
    }
    else if(car.type!=='G')for(let row=1;row<rows-1;row++)for(let col=1;col<stride-1;col++){
      ray.ray.origin.fromBufferAttribute(position,row*stride+col).applyMatrix4(screen.matrixWorld)
      ray.ray.origin.z-=.1
      assert.equal(ray.intersectObjects(solid,false).length,0,`${car.name} bumper masks screen`)
      report.ductSightlines=(report.ductSightlines??0)+1
    }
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
        if(side){
          const flare=flares[4*index+2*edge+Number(vertical)]
          point.fromBufferAttribute(flare.geometry.attributes.position,inner).applyMatrix4(flare.matrixWorld)
          assert.ok(point.distanceTo(joint)<1e-6,`${car.name} shoulder seam`)
          if(vertical&&(step===0||step===length-1)){
            const corner=flares[4*index+(step?2:0)],span=width(corner)
            for(let row=0;row<depth;row++){
              point.fromBufferAttribute(flare.geometry.attributes.position,inner+row)
              joint.fromBufferAttribute(corner.geometry.attributes.position,span*row+(span-1)*edge)
              assert.ok(point.distanceTo(joint)<1e-6,`${car.name} shoulder corner`)
              report.ventCorners=(report.ventCorners??0)+1
            }
          }
        }
        report.ductJoints=(report.ductJoints??0)+1
      }
    }
  }
}

function gtCanards(parent,car,report,Vector3,Raycaster){
  const [tops,bottoms,ends,tips,roots,mounts]=['top','bottom','end','tip','root','mount'].map(key=>parent.children.filter(mesh=>mesh.name==='gt-dive-'+key))
  assert.deepEqual([tops.length,bottoms.length,ends.length,tips.length,roots.length,mounts.length],[4,4,8,4,report.low?0:4,2])
  const first=new Vector3(),second=new Vector3(),ray=new Raycaster(new Vector3(),new Vector3(),0,.104)
  const stride=mesh=>mesh.geometry.index.array[2]-1
  const read=(point,mesh,index)=>point.fromBufferAttribute(mesh.geometry.attributes.position,index).applyMatrix4(mesh.matrixWorld)
  const seam=(left,start,right,finish)=>{
    read(first,left,start);read(second,right,finish)
    assert.ok(first.distanceTo(second)<1e-6,`${car.name} canard ${left.name} to ${right.name}`)
    report.canardJoints=(report.canardJoints??0)+1
  }
  for(const [index,top] of tops.entries()){
    const cols=stride(top),rows=top.geometry.attributes.position.count/cols
    for(const [layer,surface] of [top,bottoms[index]].entries()){
      for(const edge of [0,1]){
        const end=ends[2*index+edge]
        for(let row=0;row<rows;row++)seam(surface,cols*row+(cols-1)*edge,end,stride(end)*row+(stride(end)-1)*layer)
      }
      for(let col=0;col<cols;col++){
        const outer=col+(rows-1)*cols
        for(const [side,cap] of [roots[index],tips[index]].entries())if(cap)seam(surface,side?outer:col,cap,col+(cap.geometry.attributes.position.count-cols)*layer)
        read(first,surface,col);read(second,surface,outer)
        ray.ray.origin.copy(first)
        ray.far=ray.ray.direction.subVectors(second,first).length()
        ray.ray.direction.normalize()
        const hit=ray.intersectObjects(mounts,false)[0]
        assert.ok(hit,`${car.name} canard ${index} layer ${layer} column ${col} misses body`)
        assert.ok(ray.far-hit.distance>.012,`${car.name} covered canard tip`)
        report.canardMounts=(report.canardMounts??0)+1
      }
    }
  }
}

function gtLouvers(parent,car,report,Vector3){
  const [beds,blades,walls,undersides,lips]=['bed','top','wall','bottom','lip'].map(key=>parent.children.filter(mesh=>mesh.name==='gt-louver-'+key))
  assert.equal(beds.length,4)
  assert.equal(blades.length,2*[8,8,9,6,8,7,8,9][car.id-15])
  assert.equal(walls.length,blades.length*2)
  assert.equal(undersides.length,report.low?0:blades.length)
  assert.equal(lips.length,undersides.length)
  const first=new Vector3(),second=new Vector3()
  const seam=(left,start,right,end)=>{
    first.fromBufferAttribute(left.geometry.attributes.position,start)
    second.fromBufferAttribute(right.geometry.attributes.position,end)
    assert.ok(first.distanceTo(second)<1e-6,`${car.name} ${left.name} to ${right.name} seam`)
    report.louverJoints=(report.louverJoints??0)+1
  }
  for(const [index,blade] of blades.entries()){
    const stride=blade.geometry.index.array[2]-1,total=blade.geometry.attributes.position.count
    for(const side of [0,1]){
      const wall=walls[index*2+side]
      for(let column=0;column<stride;column++)seam(blade,(total-stride)*side+column,wall,wall.geometry.attributes.position.count-stride+column)
    }
    if(report.low)continue
    const lip=lips[index],under=undersides[index],lipStride=lip.geometry.index.array[2]-1
    for(let row=0;row<total/stride;row++){
      seam(blade,row*stride,lip,(row+1)*lipStride-1)
      seam(under,row*stride,lip,row*lipStride)
      seam(blade,(row+1)*stride-1,under,(row+1)*stride-1)
    }
  }
}

function diffuserAssembly(parent,car,report,Vector3,Raycaster){
  const [floors,vanes,tips,soles]=['floor','vane','tip','sole'].map(key=>parent.children.filter(part=>part.name==='diffuser-'+key))
  const expected=car.type==='G'?[9,7,9,7,9,7,9,7][car.id-15]:car.type==='P'?[8,6,8,6,10,4][car.id-6]:6
  assert.equal(floors.length,car.type==='G'?1:2)
  assert.equal(vanes.length,2*expected)
  assert.equal(tips.length,2*expected)
  assert.equal(soles.length,expected)
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,.03)
  const point=new Vector3(),other=new Vector3()
  const read=(target,mesh,index)=>target.fromBufferAttribute(mesh.geometry.attributes.position,index).applyMatrix4(mesh.matrixWorld)
  const width=mesh=>mesh.geometry.index.array[2]-1
  for(const [index,vane] of vanes.entries()){
    const columns=width(vane),rows=vane.geometry.attributes.position.count/columns
    const face=index%2,sole=soles[Math.floor(index/2)]
    for(let column=0;column<columns;column++){
      read(point,vane,column)
      read(other,sole,face*(sole.geometry.attributes.position.count-columns)+column)
      assert.ok(point.distanceTo(other)<1e-6,`${car.name} lower diffuser seam`)
      if(column===0||column===columns-1)continue
      read(point,vane,(rows-1)*columns+column)
      ray.ray.origin.copy(point).y+=.015
      const hit=ray.intersectObjects(floors,false)[0]
      assert.ok(hit&&hit.distance>.015&&hit.distance<.025,`${car.name} diffuser vane ${index} column ${column} root ${hit?.distance}`)
      report.diffuserRoots=(report.diffuserRoots??0)+1
    }
    for(const edge of [0,1]){
      const tip=tips[index-face+edge],stride=width(tip)
      for(let row=0;row<rows;row++){
        read(point,vane,row*columns+edge*(columns-1))
        read(other,tip,row*stride+face*(stride-1))
        assert.ok(point.distanceTo(other)<1e-6,`${car.name} diffuser tip seam`)
        report.diffuserJoints=(report.diffuserJoints??0)+1
      }
    }
  }
}

function prototypeLights(parent,car,report,Vector3,Raycaster){
  const [cups,rings,lenses]=['cup','ring','lens'].map(name=>parent.children.filter(mesh=>mesh.name==='prototype-'+name))
  const count=[18,8,8,0,8,4][car.id-6]
  for(const group of [cups,rings,lenses])assert.equal(group.length,count)
  const first=new Vector3(),second=new Vector3()
  const ray=new Raycaster(new Vector3(),new Vector3(0,0,1),0,.15)
  const solids=parent.children.filter(mesh=>mesh.isMesh&&!mesh.material.transparent)
  for(const [index,cup] of cups.entries()){
    const ring=rings[index],lens=lenses[index],columns=cup.geometry.index.array[2]-1
    for(const [outer,inner,edge] of [[cup,ring,0],[ring,lens,1]]){
      const start=outer.geometry.attributes.position,end=inner.geometry.attributes.position
      for(let col=0;col<columns;col++){
        first.fromBufferAttribute(start,start.count-columns+col)
        second.fromBufferAttribute(end,(end.count-columns)*edge+col)
        assert.ok(first.distanceTo(second)<1e-6,`${car.name} lamp seam ${index} ${col}`)
        report.prototypeLensSeams=(report.prototypeLensSeams??0)+1
      }
    }
    const position=lens.geometry.attributes.position
    ray.ray.origin.fromBufferAttribute(position,0).applyMatrix4(lens.matrixWorld)
    ray.ray.origin.z-=.12
    ray.ray.origin.x+=.0015
    ray.ray.origin.y+=.0007
    const hit=ray.intersectObjects(solids,false)[0]
    assert.ok(hit?.object===lens,`${car.name} light ${index} behind ${hit?.object.name}`)
    report.prototypeLights=(report.prototypeLights??0)+1
  }
}

function lampHousings(parent,car,report,Vector3,Raycaster,front=false){
  const prefix={G:'gt-',R:'rally-',P:'prototype-'}[car.type],round=car.id===20,joined=car.id===6||car.id===15
  const name=front?'head':'tail',category=name+'Joints',direction=front?1:-1
  const [lenses,walls,panels]=[name+'-lens',name+'-wall',front?'nose':'valance'].map(label=>parent.children.filter(mesh=>mesh.name===prefix+label))
  assert.deepEqual([lenses.length,walls.length,panels.length],[round?4:2,round?4:joined?6:8,car.type==='P'?2:1])
  const point=new Vector3(),joint=new Vector3(),ray=new Raycaster(new Vector3(),new Vector3(0,0,direction),0,.08)
  const stride=mesh=>mesh.geometry.index.array[2]-1
  const read=(out,mesh,index)=>out.fromBufferAttribute(mesh.geometry.attributes.position,index).applyMatrix4(mesh.matrixWorld)
  let cursor=0
  for(const lens of lenses){
    const cols=stride(lens),rows=lens.geometry.attributes.position.count/cols
    for(const edge of [0,1])for(const vertical of [false,true]){
      if(round&&(!edge||vertical)||joined&&vertical&&!edge)continue
      const wall=walls[cursor++],step=stride(wall),size=wall.geometry.attributes.position.count
      for(let index=0;index<(vertical?rows:cols);index++){
        read(point,lens,vertical?index*cols+(cols-1)*edge:index+(rows-1)*cols*edge)
        read(joint,wall,vertical?(index+1)*step-1:index+size-step)
        assert.ok(point.distanceTo(joint)<1e-6,`${car.name} ${name} lens seam`)
        read(joint,wall,vertical?index*step:index)
        ray.ray.origin.copy(joint)
        ray.ray.origin.z-=direction*.04
        if(Math.abs(joint.x)<1e-5)continue
        const hit=ray.intersectObjects(panels,false)[0]
        assert.ok(hit&&hit.distance<=.04,`${car.name} ${name} joint ${cursor} ${index} gap ${hit?.distance}`)
        report[category]=(report[category]??0)+1
      }
    }
  }
  if(!front)return
  const collars=parent.children.filter(mesh=>mesh.name==='headlamp-collar')
  assert.equal(collars.length,car.id===40?6:report.low&&car.id===42?0:4)
  for(const collar of collars){
    const position=collar.geometry.attributes.position
    for(let index=position.count-stride(collar);index<position.count;index++){
      read(ray.ray.origin,collar,index).z-=.04
      const hit=ray.intersectObjects(lenses,false)[0]
      assert.ok(hit&&hit.distance<=.04,`${car.name} reflector gap ${index} ${hit?.distance}`)
      report.headCollars=(report.headCollars??0)+1
    }
  }
}

function prototypeExhaust(parent,car,report,Vector3,Raycaster){
  const parts=name=>parent.children.filter(mesh=>mesh.name===name)
  const shields=parts('prototype-heat-shield'),edges=parts('prototype-heat-edge'),valance=parts('prototype-valance')
  const point=new Vector3(),joint=new Vector3()
  const ray=new Raycaster(new Vector3(),new Vector3(0,0,-1),0,.04)
  assert.equal(shields.length,2)
  assert.equal(edges.length,2)
  for(const [index,shield] of shields.entries()){
    const {position}=shield.geometry.attributes,columns=shield.geometry.index.array[2]-1
    const edge=edges[index].geometry.attributes.position
    for(let col=0;col<columns;col++){
      point.fromBufferAttribute(position,position.count-columns+col)
      joint.fromBufferAttribute(edge,col)
      assert.ok(point.distanceTo(joint)<1e-6,`${car.name} shield lip`)
      ray.ray.origin.copy(joint).z+=.02
      const hit=ray.intersectObjects(valance,false)[0]
      assert.ok(hit&&hit.distance>.02&&hit.distance<.029,`${car.name} shield to rear panel ${col} ${hit?.distance}`)
      report.heatShieldSamples=(report.heatShieldSamples??0)+1
    }
  }
}

function raisedVent(parent,car,report,Vector3,Raycaster,name='roof-scoop'){
  const pieces=parent.children.filter(mesh=>mesh.name===name)
  const [covers,cheeks,lips,walls,screens,ribs]=['cover','cheek','lip','wall','screen','rib'].map(label=>pieces.filter(mesh=>mesh.userData.part===label))
  assert.deepEqual([covers.length,cheeks.length,lips.length,walls.length,screens.length,ribs.length],[1,2,4,4,1,report.low?0:car.id===19?1:car.id===40?2:3])
  const point=new Vector3(),joint=new Vector3()
  const border=(part,vertical,edge)=>{
    const position=part.geometry.attributes.position,stride=part.geometry.index.array[2]-1
    return Array.from({length:vertical?position.count/stride:stride},(_,index)=>vertical?index*stride+edge*(stride-1):index+edge*(position.count-stride))
  }
  const seam=(first,firstAxis,firstEdge,second,secondAxis,secondEdge)=>{
    const from=border(first,firstAxis,firstEdge),to=border(second,secondAxis,secondEdge)
    assert.equal(from.length,to.length)
    for(const [index,start] of from.entries()){
      point.fromBufferAttribute(first.geometry.attributes.position,start)
      joint.fromBufferAttribute(second.geometry.attributes.position,to[index])
      assert.ok(point.distanceTo(joint)<1e-6,`${car.name} ${name} ${first.userData.part} to ${second.userData.part}`)
      report.ventJoints=(report.ventJoints??0)+1
    }
  }
  const cover=covers[0],screen=screens[0]
  seam(cover,false,0,lips[2],false,0)
  for(const edge of [0,1]){
    seam(cover,true,edge,cheeks[edge],false,1)
    seam(cheeks[edge],true,0,lips[2*edge+1],true,0)
    for(const vertical of [false,true]){
      const index=2*edge+Number(vertical)
      seam(lips[index],vertical,1,walls[index],vertical,0)
      seam(walls[index],vertical,1,screen,vertical,edge)
    }
    for(const stop of [0,1])for(const parts of [walls,lips])seam(parts[2*edge],true,stop,parts[2*stop+1],false,edge)
  }
  const other=parent.children.filter(mesh=>mesh.isMesh&&!mesh.material.transparent&&mesh!==screen&&!ribs.includes(mesh)&&!(mesh.name===name&&!mesh.userData.part))
  const ray=new Raycaster(new Vector3(),new Vector3(0,0,1),0,.1599)
  const position=screen.geometry.attributes.position,stride=screen.geometry.index.array[2]-1
  for(let row=1;row<position.count/stride-1;row++)for(let col=1;col<stride-1;col++){
    ray.ray.origin.fromBufferAttribute(position,row*stride+col).z-=.16
    const hit=ray.intersectObjects(other,false)[0]
    assert.ok(!hit,`${car.name} vent ${row}/${col} covered by ${hit?.object.userData.part??hit?.object.name}`)
    report.ventSamples=(report.ventSamples??0)+1
  }
}

function prototypeIntake(parent,car,report,Vector3,Raycaster){
  const decks=parent.children.filter(mesh=>mesh.name==='coach-deck')
  assert.equal(decks.length,4)
  for(const side of [0,1]){
    const center=decks[2*side],crown=decks[2*side+1],stride=center.geometry.index.array[2]-1
    assert.equal(stride,crown.geometry.index.array[2]-1)
    const edge=center.geometry.attributes.position
    const inner=new Vector3(),outer=new Vector3()
    for(let column=0;column<stride;column++){
      inner.fromBufferAttribute(edge,edge.count-stride+column)
      outer.fromBufferAttribute(crown.geometry.attributes.position,column)
      assert.ok(inner.distanceTo(outer)<1e-6,`${car.name} fender seam at ${column}`)
      report.prototypeSeams=(report.prototypeSeams??0)+1
    }
  }
  const [shell,lip,wall,screen]=['shell','lip','wall','screen'].map(key=>parent.getObjectByName('prototype-duct-'+key))
  if(car.id===11){assert.ok(!shell&&!lip&&!wall&&!screen);return}
  const other=parent.children.filter(mesh=>mesh.isMesh&&!mesh.material.transparent&&mesh.name!=='prototype-duct-fin'&&mesh!==screen)
  const {position}=screen.geometry.attributes,columns=screen.geometry.index.array[2]-1
  const ray=new Raycaster(new Vector3(),new Vector3(0,0,1),0,.1799)
  const point=new Vector3(),joint=new Vector3()
  const tail=parent.getObjectByName('prototype-duct-tail')
  for(const [first,start,second,end] of [[shell,0,lip,0],[lip,1,wall,0],[wall,1,screen,1],[shell,1,tail,1]]){
    for(let column=0;column<columns;column++){
      point.fromBufferAttribute(first.geometry.attributes.position,column+start*(first.geometry.attributes.position.count-columns))
      joint.fromBufferAttribute(second.geometry.attributes.position,column+end*(second.geometry.attributes.position.count-columns))
      assert.ok(point.distanceTo(joint)<1e-6,`${car.name} roof scoop seam`)
      report.scoopJoints=(report.scoopJoints??0)+1
    }
  }
  const edges=parent.children.filter(mesh=>mesh.name==='prototype-duct-side')
  const aprons=parent.children.filter(mesh=>mesh.name==='prototype-duct-apron')
  assert.equal(edges.length,2)
  assert.equal(aprons.length,4)
  for(const [index,edge] of edges.entries()){
    const {position}=edge.geometry.attributes,stride=edge.geometry.index.array[2]-1
    const root=position.count-stride
    for(let col=0;col<stride;col++){
      point.fromBufferAttribute(position,root+col)
      joint.fromBufferAttribute(shell.geometry.attributes.position,col*columns+(columns-1)*(1+index)*.5)
      assert.ok(point.distanceTo(joint)<1e-6,`${car.name} cowl edge ${col}`)
      report.scoopJoints++
    }
    for(const end of [0,1]){
      const apron=aprons[2*index+end],width=apron.geometry.index.array[2]-1
      for(let row=0;row<position.count/stride;row++){
        point.fromBufferAttribute(position,row*stride+end*(stride-1))
        joint.fromBufferAttribute(apron.geometry.attributes.position,(row+1)*width-1)
        assert.ok(point.distanceTo(joint)<1e-6,`${car.name} cowl ends ${row}`)
        report.scoopJoints++
      }
    }
  }
  for(let index=columns-1;index<position.count-columns;index++){
    ray.ray.origin.fromBufferAttribute(position,index).applyMatrix4(screen.matrixWorld).z-=.18
    const hit=ray.intersectObjects(other,false)[0]
    assert.ok(!hit,`${car.name} scoop at ${index} covered by ${hit?.object.name}`)
    report.scoopSamples=(report.scoopSamples??0)+1
  }
}

function mudguards(parent,car,report,Vector3,Raycaster){
  const [skins,edges,sides,strips,bolts]=['skin','edge','side','strip','bolt'].map(label=>parent.children.filter(mesh=>mesh.name==='rally-mud-'+label))
  assert.deepEqual([skins.length,edges.length,sides.length,strips.length,bolts.length],[8,8,8,report.low?0:4,report.low?0:12])
  const ends=parent.children.filter(mesh=>mesh.name==='wheel-throat')
  const first=new Vector3(),second=new Vector3(),ray=new Raycaster(new Vector3(),new Vector3(0,0,1),0,.029)
  const width=mesh=>mesh.geometry.index.array[2]-1
  const read=(point,mesh,index)=>point.fromBufferAttribute(mesh.geometry.attributes.position,index).applyMatrix4(mesh.matrixWorld)
  const seam=(skin,start,cap,end)=>{
    read(first,skin,start);read(second,cap,end)
    assert.ok(first.distanceTo(second)<1e-6,`${car.name} mudguard seam`)
    report.mudJoints=(report.mudJoints??0)+1
  }
  for(const [index,skin] of skins.entries()){
    const cols=width(skin),rows=skin.geometry.attributes.position.count/cols,layer=index%2
    for(const edge of [0,1]){
      const cap=edges[index-layer+edge],side=sides[index-layer+edge]
      for(let col=0;col<cols;col++)seam(skin,col+edge*cols*(rows-1),cap,col+layer*(cap.geometry.attributes.position.count-cols))
      for(let row=0;row<rows;row++)seam(skin,row*cols+edge*(cols-1),side,row*width(side)+layer*(width(side)-1))
    }
    if(layer)continue
    for(let col=Math.ceil(cols*.25);col<cols;col++){
      read(first,skin,col);read(second,skins[index+1],col)
      ray.ray.origin.copy(first);ray.ray.origin.z-=.01
      const hit=ray.intersectObjects(ends,false)[0]
      assert.ok(hit&&hit.point.z>=first.z&&hit.point.z<=second.z,`${car.name} mudguard root ${index}/${col}`)
      report.mudMounts=(report.mudMounts??0)+1
    }
  }
}

function rallyWings(parent,car,report,Vector3,Raycaster){
  const spoiler=car.id===43,group=key=>parent.children.filter(mesh=>mesh.name==='rally-'+key)
  const posts=group(spoiler?'spoiler-post':'wing-post'),plates=group('endplate')
  const deck=parent.children.filter(mesh=>mesh.name==='coach-deck')
  assert.equal(posts.length,2)
  assert.equal(plates.length,spoiler?0:2)
  assert.equal(group('divider').length,car.id===41?4:0)
  const point=new Vector3(),joint=new Vector3(),ray=new Raycaster()
  const stride=mesh=>mesh.geometry.index.array[2]-1
  const read=(target,mesh,index)=>target.fromBufferAttribute(mesh.geometry.attributes.position,index).applyMatrix4(mesh.matrixWorld)
  const seam=(mesh,vertex,other,index)=>{
    read(point,mesh,vertex);read(joint,other,index)
    assert.ok(point.distanceTo(joint)<1e-6,`${car.name} ${mesh.name} to ${other.name}`)
    report.rallyJoints=(report.rallyJoints??0)+1
  }
  for(const label of spoiler?['spoiler']:['upper','lower']){
    const [tops,bottoms,tips,edges]=['top','bottom','tip','edge'].map(name=>group(label+'-'+name))
    assert.deepEqual([tops.length,bottoms.length,tips.length,edges.length],[1,1,2,2])
    const top=tops[0],bottom=bottoms[0],cols=stride(top),rows=top.geometry.attributes.position.count/cols
    for(const [layer,face] of [top,bottom].entries())for(const side of [0,1]){
      const tip=tips[side],edge=edges[side]
      const width=stride(tip),offset=layer*(edge.geometry.attributes.position.count-cols)
      for(let row=0;row<rows;row++)seam(face,row*cols+side*(cols-1),tip,row*width+(width-1)*layer)
      for(let col=0;col<cols;col++)seam(face,col+(rows-1)*cols*side,edge,col+offset)
    }
    if(!spoiler&&car.id!==41)for(const tip of tips){
      for(let vertex=0;vertex<tip.geometry.attributes.position.count;vertex++){
        read(point,tip,vertex)
        ray.ray.direction.set(-Math.sign(point.x),0,0)
        ray.ray.origin.copy(point).addScaledVector(ray.ray.direction,-.01)
        const hit=ray.intersectObjects(plates,false)[0]
        assert.ok(hit&&Math.abs(hit.distance-.01)<.0001,`${car.name} ${label} endplate misses ${vertex}`)
        report.rallyTips=(report.rallyTips??0)+1
      }
    }
    if(car.id===41){
      const dividers=group('divider')
      for(const fin of [...plates,...dividers]){
        const width=stride(fin),offset=label==='lower'?0:fin.geometry.attributes.position.count-width
        for(let column=0;column<width;column++){
          read(point,fin,offset+column)
          ray.ray.direction.set(0,-1,0)
          ray.ray.origin.copy(point).addScaledVector(ray.ray.direction,-.1)
          const ceiling=ray.intersectObject(top,false)[0],floor=ray.intersectObject(bottom,false)[0]
          assert.ok(ceiling&&floor&&ceiling.point.y>=point.y&&floor.point.y<=point.y,`${car.name} ${label} ${fin.name} detached at ${column}`)
          report.rallyFinJoints=(report.rallyFinJoints??0)+1
        }
      }
    }
    if(label===(car.id===41?'upper':'lower'))continue
    ray.ray.direction.set(0,-1,0)
    for(const post of posts){
      const steps=stride(post),offset=post.geometry.attributes.position.count-steps
      for(let column=0;column<steps;column++){
        if(!spoiler){
          read(point,post,column)
          ray.ray.origin.copy(point).addScaledVector(ray.ray.direction,-.1)
          const base=ray.intersectObjects(deck,false)[0]
          assert.ok(base&&base.point.y>point.y,`${car.name} wing post detached from deck`)
        }
        read(point,post,(spoiler?0:offset)+column)
        ray.ray.origin.copy(point).addScaledVector(ray.ray.direction,-.1)
        const ceiling=ray.intersectObject(top,false)[0],floor=ray.intersectObject(bottom,false)[0]
        assert.ok(ceiling&&floor&&point.y<=ceiling.point.y&&point.y>=floor.point.y,`${car.name} ${label} post ${column} outside wing`)
        report.rallyMounts=(report.rallyMounts??0)+1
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

function touringSpoiler(parent,report,Vector3,Raycaster){
  const {spoiler,deploy}=parent.userData
  const pins=spoiler.children.filter(mesh=>mesh.name==='touring-spoiler-pin')
  const rods=parent.getObjectByName('touring-spoiler-jacks').children
  const deck=parent.getObjectByName('touring-underwing')
  const recess=parent.getObjectByName('touring-recess')
  const ray=new Raycaster(),point=new Vector3(),tip=new Vector3()
  assert.equal(pins.length,2)
  assert.equal(rods.length,2)
  const foot=rods.map(rod=>new Vector3(0,-.5,0).applyMatrix4(rod.matrixWorld))
  const origin=spoiler.position.clone()
  const {position}=deck.geometry.attributes
  for(let step=12;step>=0;step--){
    deploy(step/12)
    parent.updateMatrixWorld(true)
    assert.ok(Math.abs(spoiler.position.y-origin.y-.104*step/12)<1e-6,'Touring spoiler travel')
    for(const [index,rod] of rods.entries()){
      assert.ok(point.set(0,-.5,0).applyMatrix4(rod.matrixWorld).distanceTo(foot[index])<1e-6,'Touring base movement')
      tip.setFromMatrixPosition(pins[index].matrixWorld)
      assert.ok(point.set(0,.5,0).applyMatrix4(rod.matrixWorld).distanceTo(tip)<1e-6,'Touring pin movement')
      assert.ok(rod.scale.y>.004&&rod.scale.y<.149,'Touring strut stroke')
      ray.ray.direction.set(0,1,0).applyQuaternion(spoiler.quaternion)
      ray.ray.origin.copy(tip)
      const hit=ray.intersectObject(deck,false)[0]
      assert.ok(hit&&Math.abs(hit.distance-.007)<.0001,'Touring strut to spoiler joint')
      report.touringActuators=(report.touringActuators??0)+1
    }
    ray.ray.direction.set(0,-1,0)
    for(let index=0;index<position.count;index+=3){
      point.fromBufferAttribute(position,index).applyMatrix4(deck.matrixWorld)
      ray.ray.origin.copy(point);ray.ray.origin.y+=.02
      const hit=ray.intersectObject(recess,false)[0]
      if(!hit)continue
      const clearance=hit.distance-.02
      assert.ok(clearance>.002,'Touring recessed panel clearance')
      report.touringGapMm=Math.min(report.touringGapMm??Infinity,Math.round(clearance*10000)/10)
      report.touringSamples=(report.touringSamples??0)+1
    }
  }
  assert.ok(report.touringSamples>position.count,'Touring sampled contact area')
}

function porscheWing(parent,car,report,Vector3,Raycaster){
  const main=parent.getObjectByName('gt3-main-wing')
  const plates=parent.children.filter(mesh=>mesh.name==='gt3-wing-plate')
  const point=new Vector3(),target=new Vector3(),ray=new Raycaster()
  const vertex=(mesh,index)=>point.fromBufferAttribute(mesh.geometry.attributes.position,index).applyMatrix4(mesh.matrixWorld)
  const gap=(braking=false)=>{
    ray.ray.direction.set(Math.sign(point.x),0,0)
    ray.ray.origin.copy(point).addScaledVector(ray.ray.direction,-.05)
    const contacts=ray.intersectObjects(plates,false)
    if(!contacts.length&&braking&&point.y>1.303){
      const closest=Math.min(...plates.map(mesh=>Math.abs(mesh.geometry.attributes.position.getX(0))))
      report.porscheRaisedTips=(report.porscheRaisedTips??0)+1
      return [closest-Math.abs(point.x)]
    }
    assert.ok(contacts.length>=2,`${car.name} incomplete endplate at ${point.toArray()}`)
    return [contacts[0].distance-.05,contacts.at(-1).distance-.05]
  }
  assert.equal(plates.length,4)
  const pads=parent.children.filter(mesh=>mesh.name==='gt3-swan-pad')
  const tops=parent.children.filter(mesh=>mesh.name==='gt3-swan-top')
  const necks=parent.children.filter(mesh=>mesh.name==='gt3-swan-neck')
  assert.equal(pads.length,2)
  assert.equal(tops.length,2)
  assert.equal(necks.length,4)
  ray.ray.direction.set(0,-1,0)
  for(const pad of pads){
    const columns=pad.geometry.index.array[2]-1
    for(let column=0;column<columns;column++){
      vertex(pad,column)
      ray.ray.origin.copy(point).y+=.05
      const hits=ray.intersectObject(main,false)
      assert.ok(hits.length>=2&&hits[0].distance<.05&&hits.at(-1).distance>.05,`${car.name} seat contact ${column} ${hits.map(hit=>hit.distance)}`)
      report.porschePads=(report.porschePads??0)+1
    }
  }
  for(const neck of necks){
    const columns=neck.geometry.index.array[2]-1
    for(let index=columns-1;index<neck.geometry.attributes.position.count;index+=columns){
      vertex(neck,index)
      ray.ray.origin.copy(point).y+=.05
      const top=ray.intersectObjects(tops,false)[0],base=ray.intersectObject(main,false)[0]
      assert.ok(top&&top.distance<.05&&base&&base.distance>.05,`${car.name} swan neck seat`)
      report.porscheNecks=(report.porscheNecks??0)+1
    }
  }
  const stride=main.geometry.index.array[2]-1
  for(let row=0;row<main.geometry.attributes.position.count;row+=stride)for(const edge of [0,stride-1]){
    vertex(main,row+edge)
    const [inner,outer]=gap()
    assert.ok(inner<0&&outer>0,`${car.name} main wing tip`)
    report.porscheTips=(report.porscheTips??0)+1
  }
  if(car.id!==33)return
  const {flap,updateStrut}=parent.userData
  const parts=(group,name)=>group.children.filter(mesh=>mesh.name==='rs-wing-'+name)
  const struts=parent.getObjectByName('GT3 RS wing actuators')
  const rods=parts(struts,'rod'),cylinders=parts(struts,'cylinder'),links=parts(flap,'link')
  const caps=parts(flap,'cap'),pivots=parts(parent,'pivot')
  const panels=flap.children.filter(mesh=>mesh.name==='rs-flap')
  const braces=parent.children.filter(mesh=>mesh.name==='rs-fixed-brace')
  const sockets=flap.children.filter(mesh=>mesh.name==='rs-flap-yoke')
  assert.equal(panels.length,9)
  assert.equal(braces.length,28)
  assert.equal(sockets.length,8)
  const movingRay=new Raycaster(),from=new Vector3(),to=new Vector3()
  movingRay.ray.direction.set(0,-1,0)
  for(const socket of sockets){
    const columns=socket.geometry.index.array[2]-1
    for(let cursor=columns-1;cursor<socket.geometry.attributes.position.count;cursor+=columns){
      vertex(socket,cursor)
      movingRay.ray.origin.copy(point).y+=.04
      const hits=movingRay.intersectObjects(panels,false)
      assert.ok(hits.length>=2&&hits[0].distance<.04&&hits.at(-1).distance>.04,`GT3 RS yoke at ${cursor} ${hits.map(hit=>hit.distance)}`)
      report.porscheYokes=(report.porscheYokes??0)+1
    }
  }
  for(const [index,panel] of panels.entries()){
    if(!index)continue
    const previous=panels[index-1],columns=panel.geometry.index.array[2]-1,prior=previous.geometry.index.array[2]-1
    for(let cursor=0;cursor<panel.geometry.attributes.position.count;cursor+=columns){
      from.fromBufferAttribute(panel.geometry.attributes.position,cursor)
      to.fromBufferAttribute(previous.geometry.attributes.position,(cursor/columns+1)*prior-1)
      assert.ok(from.distanceTo(to)<1e-6,'GT3 RS flap seam')
      report.porscheFlapJoints=(report.porscheFlapJoints??0)+1
    }
  }
  const sleeves=parts(struts,'sleeve')
  const bearings=parts(struts,'bearing'),axles=parts(flap,'axle')
  for(const parts of [rods,cylinders,links,caps,pivots,sleeves,bearings,axles])assert.equal(parts.length,2)
  for(const bearing of bearings)for(const side of [-1,1]){
    movingRay.ray.origin.copy(bearing.position)
    movingRay.ray.direction.set(side,0,0)
    movingRay.far=bearing.scale.y*.5
    const contacts=movingRay.intersectObjects(braces,false)
    assert.ok(contacts.length>=2&&contacts[0].distance>.0155&&contacts.at(-1).distance>.024,'GT3 RS pin to bracket')
  }
  for(const pivot of pivots){
    const box=pivot.geometry.boundingBox
    box.getCenter(point).applyMatrix4(pivot.matrixWorld)
    assert.ok(Math.hypot(point.y-flap.position.y,point.z-flap.position.z)<1e-6,`${car.name} wing pivot`)
  }
  const endpoint=(mesh,end,vector)=>vector.set(0,end*.5,0).applyMatrix4(mesh.matrixWorld)
  for(const step of [-1,-.875,-.75,-.625,-.5,-.375,-.25,-.125,.125,.25,.375,.5,.625,.75,.875,1,0]){
    flap.rotation.x=step*(step<0?.48:.35)
    updateStrut(flap.rotation.x)
    parent.updateMatrixWorld(true)
    for(const brace of [...braces,...pivots,...rods,...cylinders,...sleeves,...links,...axles]){
      const {index,attributes:{position}}=brace.geometry
      for(let edge=0;edge<index.count;edge++){
        const start=index.array[edge],end=index.array[edge%3===2?edge-2:edge+1]
        from.fromBufferAttribute(position,start).applyMatrix4(brace.matrixWorld)
        to.fromBufferAttribute(position,end).applyMatrix4(brace.matrixWorld)
        const hydraulic=brace.name!=='rs-fixed-brace'&&brace.name!=='rs-wing-pivot'
        if(!hydraulic&&Math.max(from.z,to.z)<flap.position.z-.006)continue
        movingRay.ray.origin.copy(from)
        movingRay.ray.direction.subVectors(to,from).normalize()
        movingRay.far=to.distanceTo(from)
        if(hydraulic){
          assert.equal(movingRay.intersectObjects(braces,false).length,0,`GT3 RS bracket intersects ${brace.name} at ${step}`)
          report.porscheHydraulicEdges=(report.porscheHydraulicEdges??0)+1
        }
        assert.equal(movingRay.intersectObjects(panels,false).length,0,`GT3 RS flap intersects ${brace.name} at ${step}`)
        report.porscheBraceEdges=(report.porscheBraceEdges??0)+1
      }
    }
    for(const [index,cap] of caps.entries()){
      for(let cursor=0;cursor<cap.geometry.attributes.position.count;cursor++){
        vertex(cap,cursor)
        const [inner]=gap(step<0)
        assert.ok(inner>.0049&&inner<.0051,`${car.name} moving wing gap ${inner}`)
        report.porscheMovingTips=(report.porscheMovingTips??0)+1
      }
      const link=links[index],rod=rods[index],barrel=cylinders[index]
      assert.ok(endpoint(barrel,-1,point).distanceTo(bearings[index].position)<1e-6,`${car.name} hydraulic anchorage`)
      assert.ok(endpoint(link,1,point).distanceTo(axles[index].getWorldPosition(target))<1e-6,`${car.name} rocker pin`)
      endpoint(link,-1,point)
      assert.ok(Math.hypot(point.y-flap.position.y,point.z-flap.position.z)<1e-6,`${car.name} actuator pivot`)
      assert.ok(endpoint(link,1,point).distanceTo(endpoint(rod,1,target))<1e-6,`${car.name} actuator joint`)
      assert.ok(endpoint(barrel,1,point).distanceTo(endpoint(rod,-1,target))<1e-6,`${car.name} hydraulic travel`)
      assert.ok(rod.scale.y>.001&&rod.scale.y<barrel.scale.y,`${car.name} piston stroke`)
      report.porscheActuators=(report.porscheActuators??0)+1
    }
  }
}

function frontDeflectors(parent,car,report,Vector3){
  if(report.low)return
  const point=new Vector3(),[,width,radius]=car.wheels[0]
  for(const [index,upright] of parent.userData.suspension.uprights.entries()){
    const parts=upright.children.filter(mesh=>mesh.name.startsWith('wheel-deflector'))
    assert.equal(parts.length,index<2&&car.id!==4?16:0,`${car.name} deflector pieces`)
    for(const mesh of parts){
      const {position}=mesh.geometry.attributes
      for(let vertex=0;vertex<position.count;vertex++){
        point.fromBufferAttribute(position,vertex).applyMatrix4(mesh.matrix)
        const lateral=Math.max(0,Math.abs(point.x)-width*.5)
        const radial=Math.max(0,Math.hypot(point.y,point.z)-radius)
        const clearance=Math.hypot(lateral,radial)
        if(mesh.name==='wheel-deflector-seat')assert.ok(Math.hypot(point.y,point.z)<.202,`${car.name} mount inside wheel barrel`)
        else{
          assert.ok(clearance>.015,`${car.name} front deflector clearance ${clearance}`)
          report.deflectorMm=Math.min(report.deflectorMm??Infinity,Math.round(clearance*10000)/10)
        }
        report.deflectorSamples=(report.deflectorSamples??0)+1
      }
    }
  }
}

function formulaIntakes(parent,car,report,Vector3,Raycaster){
  const parts=name=>parent.children.filter(mesh=>mesh.name===name)
  const ray=new Raycaster(new Vector3(),new Vector3(0,0,1),0,.12)
  const point=new Vector3(),other=new Vector3()
  const read=(target,mesh,index)=>target.fromBufferAttribute(mesh.geometry.attributes.position,index).applyMatrix4(mesh.matrixWorld)
  const checkScreen=(screen,obstructions)=>{
    if(!report.low)assert.ok(screen.material.customProgramCacheKey().startsWith('hexagonal-grille-xy-'))
    const {geometry}=screen,columns=geometry.index.array[2]
    for(let index=columns-1;index<geometry.attributes.position.count-columns;index++){
      read(point,screen,index)
      ray.ray.origin.copy(point).z-=.12
      const hit=ray.intersectObjects(obstructions,false)[0]
      assert.ok(!hit,`${car.name} ${screen.name} sample ${index} obstructed by ${hit?.object.name}`)
      report.intakeSamples=(report.intakeSamples??0)+1
    }
  }
  checkScreen(parts('airbox-screen')[0],['engine-cowl','airbox-cowl','airbox-rim','airbox-throat'].map(name=>parts(name)[0]))
  const ducts=parts('formula-duct-screen')
  assert.equal(ducts.length,2)
  for(const [index,screen] of ducts.entries()){
    const rim=parts('formula-duct-rim')[index],throat=parts('formula-duct-throat')[index]
    const cowl=parts('formula-duct-cowl')[index],pod=parts('formula-pod-body')[index]
    checkScreen(screen,[rim,throat,cowl,pod])
    const columns=screen.geometry.index.array[2]
    for(const [first,start,second,end] of [[rim,0,throat,0],[rim,1,cowl,0],[throat,1,screen,1],[cowl,1,pod,0]]){
      for(let column=0;column<columns;column++){
        read(point,first,column+(first.geometry.attributes.position.count-columns)*start)
        read(other,second,column+(second.geometry.attributes.position.count-columns)*end)
        assert.ok(point.distanceTo(other)<1e-6,`${car.name} ${first.name} and ${second.name} seam`)
        report.podJoints=(report.podJoints??0)+1
      }
    }
  }
}

function airbox(parent,car,report,Vector3,Raycaster){
  const columns=report.low?20:64
  const point=new Vector3(),other=new Vector3()
  const ring=(name,edge,column,target)=>{
    const mesh=parent.getObjectByName('airbox-'+name),position=mesh.geometry.attributes.position
    return target.fromBufferAttribute(position,column+(position.count-columns)*edge).applyMatrix4(mesh.matrixWorld)
  }
  for(let column=0;column<columns;column++){
    for(const [first,start,second,end] of [['rim',0,'throat',0],['rim',1,'cowl',0],['throat',1,'screen',1]]){
      ring(first,start,column,point);ring(second,end,column,other)
      assert.ok(point.distanceTo(other)<1e-6,`${car.name} ${first} and ${second} seam`)
      report.airboxJoints=(report.airboxJoints??0)+1
    }
    ring('throat',1,column,point);ring('throat',0,column,other)
    assert.ok(point.z-other.z>.075,`${car.name} airbox depth`)
  }
  if(report.low)return
  const {helmet}=parent.userData
  const surfaces=parent.children.filter(mesh=>mesh.name.startsWith('airbox-')||mesh.name==='halo-tube')
  const ray=new Raycaster()
  ray.ray.origin.copy(helmet.position)
  for(const turn of [-.182,-.091,0,.091,.182]){
    helmet.rotation.set(0,-turn,-turn*.271)
    helmet.updateMatrixWorld(true)
    for(const mesh of surfaces){
      const {position}=mesh.geometry.attributes
      const step=mesh.name==='halo-tube'?4:mesh.name==='airbox-rim'?16:67
      for(let index=0;index<position.count;index+=step){
        point.fromBufferAttribute(position,index).applyMatrix4(mesh.matrixWorld)
        ray.ray.direction.subVectors(point,helmet.position).normalize()
        const shell=ray.intersectObject(helmet,true).at(-1)
        if(!shell)continue
        const gap=point.distanceTo(helmet.position)-shell.distance
        assert.ok(gap>.008,`${car.name} ${mesh.name} to helmet ${gap}`)
        report.airboxHelmetMm=Math.min(report.airboxHelmetMm??Infinity,Math.round(gap*10000)/10)
        report.airboxSightlines=(report.airboxSightlines??0)+1
      }
    }
  }
  helmet.rotation.set(0,0,0)
  helmet.updateMatrixWorld(true)
}

function beamWing(parent,car,report,Vector3,Raycaster){
  const parts=name=>parent.children.filter(mesh=>mesh.name===name)
  const bore=parts('formula-exhaust-bore')[0]
  const ray=new Raycaster(new Vector3(),new Vector3(0,-.052,-.281).normalize(),0,.36)
  const fixed=parent.children.filter(mesh=>mesh.isMesh)
  const columns=bore.geometry.index.array[2]
  const interior=new Vector3(),vertices=bore.geometry.attributes.position
  for(let index=columns;index<vertices.count;index++){
    const next=index%columns===columns-1?index+1-columns:index+1
    ray.ray.origin.fromBufferAttribute(vertices,index).lerp(interior.fromBufferAttribute(vertices,next),.29)
      .lerp(interior.fromBufferAttribute(vertices,index-columns),.24).applyMatrix4(bore.matrixWorld).addScaledVector(ray.ray.direction,-.35)
    const hit=ray.intersectObjects(fixed,false)[0]
    assert.ok(hit?.object===bore,`${car.name} tailpipe obstruction ${hit?.object.name} at ${index}`)
    report.pipeSamples=(report.pipeSamples??0)+1
  }
  const beams=parts('formula-beam'),plates=parts('rear-endplate'),struts=parts('formula-beam-strut')
  assert.equal(beams.length,car.id===4?0:4)
  assert.equal(struts.length,car.id===4||report.low?0:4)
  const point=new Vector3()
  for(const beam of beams){
    const {position}=beam.geometry.attributes,width=beam.geometry.index.array[2]
    for(let index=0;index<position.count;index++){
      point.fromBufferAttribute(position,index).applyMatrix4(beam.matrixWorld)
      const radial=Math.hypot(point.x,(point.y-.418-(point.z-2.108)*.052/.281)/Math.hypot(1,.052/.281))-.073
      assert.ok(radial>.008,`${car.name} lower beam to exhaust ${radial}`)
      report.beamClearanceMm=Math.min(report.beamClearanceMm??Infinity,Math.round(radial*10000)/10)
      if(index<position.count-width)continue
      ray.ray.direction.set(Math.sign(point.x),0,0)
      ray.ray.origin.copy(point).addScaledVector(ray.ray.direction,-.04)
      const hit=ray.intersectObjects(plates,false)[0]
      assert.ok(hit&&Math.abs(hit.distance-.04)<1e-6,`${car.name} beam to plate`)
      report.beamTips=(report.beamTips??0)+1
    }
  }
  for(const strut of struts){
    for(const end of [-1,1]){
      ray.ray.origin.set(0,end*strut.geometry.parameters.height/2,0).applyMatrix4(strut.matrixWorld)
      ray.ray.direction.set(0,-end,0)
      const hit=ray.intersectObjects(beams,false)[0]
      assert.ok(hit&&hit.distance<.005,`${car.name} beam strut seating ${hit?.distance}`)
      report.beamPosts=(report.beamPosts??0)+1
    }
  }
}

function rearWing(parent,car,report,Vector3,Raycaster){
  const {update,hinge}=parent.userData.formulaWing
  const columns=report.low?10:28,rows=report.low?13:53
  const vector=new Vector3()
  const plates=parent.children.filter(mesh=>mesh.name==='rear-endplate')
  const pins=parent.children.filter(mesh=>mesh.name==='rear-axle')
  const caps=hinge.children.filter(mesh=>mesh.name==='rear-cap')
  assert.equal(plates.length,2)
  assert.equal(pins.length,2)
  assert.equal(caps.length,2)
  const lateral=new Raycaster()
  const tipDistance=point=>{
    lateral.ray.direction.set(Math.sign(point.x),0,0)
    lateral.ray.origin.copy(point).addScaledVector(lateral.ray.direction,-.04)
    const hit=lateral.intersectObjects(plates,false)[0]
    assert.ok(hit,`${car.name} rear wing tip ${point.toArray()}`)
    return hit.distance-.04
  }
  const main=parent.getObjectByName('rear-foil')
  for(const row of [0,rows-1])for(let column=0;column<columns;column++){
    vector.fromBufferAttribute(main.geometry.attributes.position,row*columns+column).applyMatrix4(main.matrixWorld)
    const clearance=tipDistance(vector)
    assert.ok(clearance<=.0001&&clearance>-.0061,`${car.name} main wing to plate ${clearance}`)
    report.rearTips=(report.rearTips??0)+1
  }
  for(const [index,pin] of pins.entries()){
    const offset=pin.position.clone().sub(hinge.position)
    assert.ok(Math.abs(offset.y)+Math.abs(offset.z)<1e-6,`${car.name} wing hinge alignment`)
    const spindle=pin.geometry.parameters.height
    lateral.ray.direction.set(Math.sign(offset.x),0,0)
    lateral.ray.origin.copy(pin.position).addScaledVector(lateral.ray.direction,-spindle/2)
    const hit=lateral.intersectObject(caps[index],false)[0]
    assert.ok(hit&&hit.distance<spindle,`${car.name} pin through cap`)
  }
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
    for(const cap of caps){
      const position=cap.geometry.attributes.position
      for(let index=0;index<position.count;index++){
        vector.fromBufferAttribute(position,index).applyMatrix4(cap.matrixWorld)
        const clearance=tipDistance(vector)
        assert.ok(clearance>.003&&clearance<.009,`${car.name} flap to plate ${clearance}`)
        report.movingTips=(report.movingTips??0)+1
        report.rearSideMm=Math.min(report.rearSideMm??Infinity,Math.round(clearance*10000)/10)
      }
    }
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

function historicPipes(parent,car,report,{Vector3,Matrix4,Line3,Raycaster}){
  const parts=name=>parent.children.filter(mesh=>mesh.name===name)
  const runners=parts('formula-runner'),collectors=parts('formula-collector')
  assert.equal(collectors.length,2)
  assert.equal(runners.length,report.low?0:car.id===3?6:8)
  if(report.low)return
  const rim=parts('outlet-rim'),bores=parts('outlet-bore')
  const ray=new Raycaster(new Vector3(),new Vector3(0,0,-1),0,.31)
  assert.equal(rim.length,2)
  assert.equal(bores.length,2)
  const fixed=parent.children.filter(mesh=>mesh.isMesh)
  for(const bore of bores){
    const {position}=bore.geometry.attributes
    for(let index=0;index<32;index++){
      const around=index*Math.PI/16
      ray.ray.origin.fromBufferAttribute(position,0).applyMatrix4(bore.matrixWorld)
      ray.ray.origin.x+=.027*Math.cos(around+.013)
      ray.ray.origin.y+=.027*Math.sin(around+.013)
      ray.ray.origin.z+=.3
      const hit=ray.intersectObjects(fixed,false)[0]
      assert.ok(hit?.object===bore,`${car.name} outlet obstruction ${index} ${hit?.object.name}`)
      report.classicPipeSamples=(report.classicPipeSamples??0)+1
    }
  }
  const traces=runners.map(mesh=>mesh.geometry.parameters.path.getSpacedPoints(128))
  const point=new Vector3(),matrix=new Matrix4(),scale=new Vector3()
  for(const [index,trace] of traces.entries())for(const other of traces.slice(index+1)){
    if(trace[0].x*other[0].x<0)continue
    let gap=Infinity
    for(const start of trace)for(const end of other)gap=Math.min(gap,start.distanceTo(end)-.034)
    assert.ok(gap>.001,`${car.name} primary spacing ${gap}`)
    report.primarySpacingMm=Math.min(report.primarySpacingMm??Infinity,Math.round(gap*10000)/10)
    report.primaryPairs=(report.primaryPairs??0)+1
  }
  const {frame,uprights,update}=parent.userData.suspension
  for(const lift of [.043,-.043,.021,-.021,0]){
    for(const [index,upright] of uprights.entries())if(index>1)upright.matrix.elements[13]=car.wheels[1][2]+lift
    update([])
    for(const mesh of frame.children.filter(mesh=>mesh.isInstancedMesh))for(let slot=0;slot<mesh.count;slot++){
      mesh.getMatrixAt(slot,matrix)
      const axis=new Line3(new Vector3(0,-.5,0).applyMatrix4(matrix),new Vector3(0,.5,0).applyMatrix4(matrix))
      if(axis.start.z<0)continue
      scale.setFromMatrixScale(matrix)
      for(const trace of traces){
        if(trace[0].x*axis.start.x<0)continue
        for(const sample of trace){
          const gap=axis.closestPointToPoint(sample,true,point).distanceTo(sample)-.017-Math.max(scale.x,scale.z)
          assert.ok(gap>.002,`${car.name} primary clearance ${gap} at ${lift}`)
          report.primaryClearanceMm=Math.min(report.primaryClearanceMm??Infinity,Math.round(gap*10000)/10)
          report.primarySamples=(report.primarySamples??0)+1
        }
      }
    }
  }
}

function historicWing(parent,car,report,Vector3,Raycaster){
  const surfaces=name=>parent.children.filter(mesh=>mesh.userData.wingSection===name)
  const stride=mesh=>mesh.geometry.index.array[2]-1
  const ray=new Raycaster(),point=new Vector3()
  const vertex=(mesh,index)=>point.fromBufferAttribute(mesh.geometry.attributes.position,index).applyMatrix4(mesh.matrixWorld)
  for(const end of ['front','rear']){
    const plates=surfaces(end+'-plate')
    const bottom=surfaces(end+'-main-upper')
    const top=surfaces(end+'-flap-lower')
    assert.equal(plates.length,2)
    assert.equal(bottom.length,1)
    assert.equal(top.length,end==='rear'?1:car.id===3?2:0)
    for(const part of ['main','flap'])for(const face of ['lower','upper']){
      const skins=surfaces(`${end}-${part}-${face}`)
      assert.equal(skins.length,part==='main'?1:top.length)
      for(const mesh of skins){
        const columns=stride(mesh)
        for(const edge of skins.length===1?[0,columns-1]:[columns-1]){
          for(let index=edge;index<mesh.geometry.attributes.position.count;index+=columns){
            vertex(mesh,index)
            const side=Math.sign(point.x)
            ray.ray.direction.set(-side,0,0)
            ray.ray.origin.copy(point).addScaledVector(ray.ray.direction,-.05)
            const hit=ray.intersectObjects(plates,false)[0]
            assert.ok(hit&&Math.abs(hit.distance-.05)<1e-6,`${car.name} exposed ${end} ${part} ${face} at ${point.toArray()}`)
            report.historicTips=(report.historicTips??0)+1
          }
        }
      }
    }
    ray.ray.direction.set(0,-1,0)
    for(const flap of top){
      const columns=stride(flap)
      for(let column=1;column<columns-1;column++){
        let samples=0
        for(let index=column;index<flap.geometry.attributes.position.count;index+=columns){
          ray.ray.origin.copy(vertex(flap,index)).addScaledVector(ray.ray.direction,-.05)
          const hit=ray.intersectObjects(bottom,false)[0]
          if(!hit)break
          const gap=hit.distance-.05
          assert.ok(gap>.001,`${car.name} ${end} slot ${gap}`)
          report.historicSlotMm=Math.min(report.historicSlotMm??Infinity,Math.round(gap*10000)/10)
          report.historicSamples=(report.historicSamples??0)+1
          samples++
        }
        assert.ok(samples>0,`${car.name} ${end} overlap`)
      }
    }
    if(end==='rear'){
      const lips=surfaces('rear-lip')
      assert.equal(lips.length,report.low?0:1)
      for(const lip of lips){
        const count=lip.geometry.attributes.position.count,halfSpan=Math.abs(vertex(lip,0).x)
        for(let index=0;index<count;index++){
          ray.ray.origin.copy(vertex(lip,index)).addScaledVector(ray.ray.direction,-.05)
          if(Math.abs(point.x)>halfSpan-.001)continue
          const hit=ray.intersectObjects(top,false)[0]
          assert.ok(hit&&hit.distance<.049,`${car.name} rear lip to flap`)
          report.historicLipMm=Math.min(report.historicLipMm??Infinity,Math.round((.05-hit.distance)*10000)/10)
          report.historicLipSamples=(report.historicLipSamples??0)+1
        }
      }
      continue
    }
    const links=surfaces('front-link')
    assert.equal(links.length,car.id===3&&!report.low?6:0)
    for(const link of links){
      const columns=stride(link),last=link.geometry.attributes.position.count-columns
      for(const [name,offset] of [['main',0],['flap',last]])for(let column=0;column<columns;column++){
        ray.ray.origin.copy(vertex(link,offset+column)).addScaledVector(ray.ray.direction,-.05)
        const ceiling=ray.intersectObjects(surfaces(`front-${name}-upper`),false)[0]
        const floor=ray.intersectObjects(surfaces(`front-${name}-lower`),false)[0]
        assert.ok(ceiling?.distance<.05&&floor?.distance>.05,`${car.name} detached ${name} link`)
        report.historicJoints=(report.historicJoints??0)+1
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
    if(car.type!=='F')fenderSeams(parent,car,report,Vector3)
    fasteners(parent,car,report,Vector3,Raycaster)
    if([33,60,61].includes(car.id)){
      porscheDeck(parent,car,report,Vector3,Raycaster)
      porscheLights(parent,car,report,Vector3,Raycaster)
      diffuserAssembly(parent,car,report,Vector3,Raycaster)
    }
    if(car.type==='G'||[33,60,61].includes(car.id))bodyIntakes(parent,car,report,Vector3,Raycaster)
    if(car.type==='G'){
      gtCanards(parent,car,report,Vector3,Raycaster)
      gtLouvers(parent,car,report,Vector3)
    }
    if(car.id===33||car.id===61)porscheWing(parent,car,report,Vector3,Raycaster)
    if(car.id===60)touringSpoiler(parent,report,Vector3,Raycaster)
    if([19,40,41].includes(car.id))raisedVent(parent,car,report,Vector3,Raycaster)
    if(car.id===41)raisedVent(parent,car,report,Vector3,Raycaster,'hood-scoop')
    if(car.type==='P'){
      prototypeIntake(parent,car,report,Vector3,Raycaster)
      prototypeExhaust(parent,car,report,Vector3,Raycaster)
      prototypeLights(parent,car,report,Vector3,Raycaster)
    }
    if(['G','R','P'].includes(car.type))lampHousings(parent,car,report,Vector3,Raycaster)
    if(car.type==='R'){
      lampHousings(parent,car,report,Vector3,Raycaster,true)
      rallyWings(parent,car,report,Vector3,Raycaster)
      mudguards(parent,car,report,Vector3,Raycaster)
    }
    if(car.type==='G'||car.type==='P'){
      bodyIntakes(parent,car,report,Vector3,Raycaster,true)
      fixedWing(parent,car,report,Vector3,Raycaster)
      diffuserAssembly(parent,car,report,Vector3,Raycaster)
    }
    if([1,2,4].includes(car.id)){
      frontDeflectors(parent,car,report,Vector3)
      formulaIntakes(parent,car,report,Vector3,Raycaster)
      airbox(parent,car,report,Vector3,Raycaster)
      frontWing(parent,car,report)
      beamWing(parent,car,report,Vector3,Raycaster)
      rearWing(parent,car,report,Vector3,Raycaster)
    }
    const envelope=new Box3().setFromObject(parent,true),size=envelope.getSize(new Vector3())
    const fenders=new Box3(),wheelCenters=[],main=new Box3()
    for(const mesh of parent.children){
      if(mesh.name==='roof-aerial'||mesh.name==='roof-scoop'&&car.type==='R')continue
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
        historicPipes(parent,car,report,await import('three'))
        historicWing(parent,car,report,Vector3,Raycaster)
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
