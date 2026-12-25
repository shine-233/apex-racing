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
  if(car.type==='R')assert.equal(heads.length,4)
  if(car.id===24)assert.equal(heads.length,4)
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

const roadIntakes={26:3,28:2,29:2,32:2,36:4,37:3,38:3,39:1,44:4,45:3,46:6,47:3,48:3,49:3,50:3,51:3,52:4,53:3,54:5,55:4,56:1,57:2,58:1,59:3}
const roadVanes={44:4,45:4,46:4,48:6,49:4,50:7,51:4,52:4,53:4,54:4,55:6}
const tailVaneCounts={24:8,25:6,26:2,27:7,29:4,30:10,32:6,35:6}

function bodyIntakes(parent,car,report,Vector3,Raycaster,side=false){
  const flank=side&&[24,25,26,27,35,44,46,55].includes(car.id)
  const road=!flank&&car.id in roadIntakes,roadster=car.id===39,coupe=road&&!roadster
  const rally=car.type==='R',classic=car.type==='C',flared=rally||classic||road||side
  const prefix=flank?'flank-duct-':coupe?'road-duct-':roadster?'mx5-duct-':classic?'classic-duct-':rally?'rally-duct-':car.type==='P'?'prototype-vent-':'gt-vent-'
  const screens=parent.children.filter(mesh=>mesh.name===(flared?prefix+'screen':'gt-radiator'))
  const walls=parent.children.filter(mesh=>mesh.name===(flared?prefix+'lining':'gt-duct-wall'))
  const flares=parent.children.filter(mesh=>mesh.name===prefix+'flare')
  const count=road?roadIntakes[car.id]:classic?(car.id===12?3:1):rally?[1,4,4,2][car.id-40]:side?([15,18,19,21].includes(car.id)?4:2):car.type!=='G'?2:car.id===17?5:car.id===20?4:3
  if(flared)assert.equal(flares.length,walls.length)
  if(classic){
    const warp=parent.children.filter(mesh=>mesh.name==='grille-warp')
    const weft=parent.children.filter(mesh=>mesh.name==='grille-weft')
    const pattern=car.id===12?[[67,9],[21,7],[21,7]]:car.id===13?[[75,16]]:[[81,11]]
    const point=new Vector3(),other=new Vector3()
    const center=(target,part,step)=>target.fromBufferAttribute(part.geometry.attributes.position,part.geometry.userData.gridColumns+2*step).applyMatrix4(part.matrixWorld)
    let first=0,second=0
    if(!report.low)for(const [across,down] of pattern){
      for(let col=1;col<across;col++)for(let row=1;row<down;row++){
        center(point,warp[first+col-1],row);center(other,weft[second+row-1],col)
        assert.ok(Math.hypot(point.x-other.x,point.y-other.y)<1e-6,`${car.name} weave alignment`)
        const clearance=(point.z-other.z)*((col+row)%2?1:-1)
        assert.ok(clearance>.0006&&clearance<.002,`${car.name} grille crossing ${col}/${row} ${clearance}`)
        report.weaveCrossings=(report.weaveCrossings??0)+1
      }
      first+=across-1;second+=down-1
    }
    assert.deepEqual([warp.length,weft.length],[first,second])
    const uprights=parent.children.filter(mesh=>mesh.name==='classic-upright')
    assert.equal(uprights.length,report.low?0:[35,30,15][car.id-12])
    assert.equal(parent.children.filter(mesh=>mesh.name==='classic-rib').length+uprights.length,report.low?0:2*[46,37,15][car.id-12])
    if(car.id===14)for(const part of uprights){
      const position=part.geometry.attributes.position
      for(let vertex=0;vertex<position.count;vertex++)assert.ok(Math.abs(position.getX(vertex)-position.getX(0))<1e-6,'330 P4 tilted grille rib')
    }
  }
  if([58,59].includes(car.id)){
    const slats=parent.children.filter(mesh=>mesh.name==='compact-grille-slat')
    const edges=parent.children.filter(mesh=>mesh.name==='compact-grille-edge')
    assert.equal(slats.length,car.id===58?2:7)
    assert.equal(edges.length,report.low?0:2*slats.length)
    const point=new Vector3(),target=new Vector3()
    const read=(out,mesh,index)=>out.fromBufferAttribute(mesh.geometry.attributes.position,index).applyMatrix4(mesh.matrixWorld)
    const cast=new Raycaster(new Vector3(),new Vector3(),0,.02)
    for(const [index,slat] of slats.entries()){
      const cols=slat.geometry.userData.gridColumns,size=slat.geometry.attributes.position.count
      for(const edge of [0,1]){
        cast.ray.direction.set(edge?1:-1,0,0)
        for(let row=0;row<size/cols;row++){
          read(cast.ray.origin,slat,row*cols+edge*(cols-1)).addScaledVector(cast.ray.direction,-.01)
          const hit=cast.intersectObject(walls[edge*2+1],false)[0]
          assert.ok(hit&&Math.abs(hit.distance-.01)<.003,`${car.name} grille attachment ${index}/${edge}/${row} ${hit?.distance}`)
          report.slatMounts=(report.slatMounts??0)+1
        }
        if(report.low)continue
        const surface=edges[index*2+edge]
        for(let col=0;col<cols;col++){
          read(point,slat,(size-cols)*edge+col)
          read(target,surface,surface.geometry.attributes.position.count-cols+col)
          assert.ok(point.distanceTo(target)<1e-6,`${car.name} grille edge ${index}/${edge}/${col}`)
          report.slatJoints=(report.slatJoints??0)+1
        }
      }
    }
  }
  if(rally)assert.equal(parent.children.filter(mesh=>mesh.name==='rally-vane').length,[3,0,13,7][car.id-40])
  assert.equal(screens.length,count,`${car.name} intake count`)
  assert.equal(walls.length,screens.length*4,`${car.name} intake walls`)
  const width=mesh=>mesh.geometry.index.array[2]-1
  const point=new Vector3(),joint=new Vector3()
  const carPaint=flank&&parent.children.find(mesh=>mesh.name==='coach-deck').material
  const mounts=flank&&parent.children.filter(mesh=>mesh.name==='flank-mount'||mesh.name==='wheel-fender'||mesh.name==='coach-deck')
  const solid=parent.children.filter(mesh=>flank?mesh.material===carPaint||walls.includes(mesh)||flares.includes(mesh):classic||road?mesh.userData.frontPanel:rally?mesh.name==='rally-nose':mesh.isMesh&&!mesh.material.transparent&&(!side||!['fin','bead','edge'].some(part=>mesh.name===prefix+part)))
  const ray=new Raycaster(new Vector3(),new Vector3(0,0,1),0,.09995)
  for(const [index,screen] of screens.entries()){
    const fairing=car.id===33&&!side
    if(fairing){
      assert.equal(screen.userData.part,'rs-nose-fairing')
      assert.ok(!screen.material.transparent&&!screen.material.customProgramCacheKey().startsWith('hexagonal-grille-'))
      if(!report.low){
        assert.equal(parent.children.filter(mesh=>mesh.name==='gt3-center-radiator'&&mesh.material.userData.panelFollower).length,1)
        assert.equal(parent.children.filter(mesh=>mesh.name==='gt3-center-mesh'&&mesh.geometry.index?.count>0).length,1)
      }
    }else assert.ok(screen.material.userData.panelFollower,`${car.name} fixed intake surface`)
    if(!fairing&&!report.low&&!roadster&&(!rally||car.id<=41))assert.ok(screen.material.customProgramCacheKey().startsWith('hexagonal-grille-'),`${car.name} grille pattern`)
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
        if(flared){
          const flare=flares[4*index+2*edge+Number(vertical)]
          point.fromBufferAttribute(flare.geometry.attributes.position,inner).applyMatrix4(flare.matrixWorld)
          assert.ok(point.distanceTo(joint)<1e-6,`${car.name} shoulder seam`)
          if(flank){
            ray.ray.origin.fromBufferAttribute(flare.geometry.attributes.position,outer).applyMatrix4(flare.matrixWorld)
            ray.ray.direction.set(Math.sign(ray.ray.origin.x),0,0)
            const hit=ray.intersectObjects(mounts,false)[0]
            assert.ok(hit&&hit.distance<.042,`${car.name} flank mount ${index}/${edge}/${vertical}/${step} ${hit?.distance}`)
            report.flankContacts=(report.flankContacts??0)+1
          }else if(rally||classic||road){
            ray.ray.origin.fromBufferAttribute(flare.geometry.attributes.position,outer).applyMatrix4(flare.matrixWorld)
            ray.ray.origin.z-=.05
            const hit=ray.intersectObjects(solid,false)[0]
            assert.ok(hit&&hit.distance<=.05,`${car.name} intake ${index} edge ${edge}/${vertical} station ${step} gap ${hit?.distance}`)
            if(coupe)report.coupeGrilleJoints=(report.coupeGrilleJoints??0)+1
            else if(roadster)report.mx5GrilleJoints=(report.mx5GrilleJoints??0)+1
            else if(classic)report.classicGrilleJoints=(report.classicGrilleJoints??0)+1
            else report.rallyGrilleJoints=(report.rallyGrilleJoints??0)+1
          }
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

function bonnetLouvers(parent,car,report,Vector3,engine=false){
  const rally=car.type==='R',classic=car.type==='C',civic=car.id===55,prefix=engine?'engine-louver-':civic?'civic-louver-':classic?'classic-louver-':rally?'rally-louver-':'gt-louver-'
  const [beds,blades,walls,undersides,lips]=['bed','top','wall','bottom','lip'].map(key=>parent.children.filter(mesh=>mesh.name===prefix+key))
  assert.equal(beds.length,civic?1:classic?car.id===14?1:2:rally?car.id===41?0:2:4)
  assert.equal(blades.length,civic?4:engine?18:classic?[10,12,5][car.id-12]:2*(rally?[3,0,7,5][car.id-40]:[8,8,9,6,8,7,8,9][car.id-15]))
  assert.equal(walls.length,blades.length*2)
  assert.equal(undersides.length,report.low?0:blades.length)
  assert.equal(lips.length,undersides.length)
  const first=new Vector3(),second=new Vector3()
  const seam=(left,start,right,end)=>{
    first.fromBufferAttribute(left.geometry.attributes.position,start)
    second.fromBufferAttribute(right.geometry.attributes.position,end)
    assert.ok(first.distanceTo(second)<1e-6,`${car.name} ${left.name} to ${right.name} seam`)
    const key=engine?'engineLouverJoints':'louverJoints'
    report[key]=(report[key]??0)+1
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
  const expected=car.type==='G'?[9,7,9,7,9,7,9,7][car.id-15]:car.type==='P'?[8,6,8,6,10,4][car.id-6]:roadVanes[car.id]??6
  assert.equal(floors.length,car.type==='G'?1:2)
  assert.equal(vanes.length,2*expected)
  assert.equal(tips.length,2*expected)
  assert.equal(soles.length,expected)
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,.03)
  const point=new Vector3(),other=new Vector3()
  const read=(target,mesh,index)=>target.fromBufferAttribute(mesh.geometry.attributes.position,index).applyMatrix4(mesh.matrixWorld)
  const width=mesh=>mesh.geometry.index.array[2]-1
  if(roadVanes[car.id]){
    const skirts=parent.children.filter(mesh=>mesh.name==='road-diffuser-face')
    assert.equal(skirts.length,2)
    for(const [side,floor] of floors.entries()){
      const skirt=skirts[side],cols=width(floor),rows=floor.geometry.attributes.position.count/cols
      assert.equal(rows,width(skirt))
      for(let row=0;row<rows;row++){
        read(point,skirt,row)
        read(other,floor,(row+1)*cols-1)
        assert.ok(point.distanceTo(other)<1e-6,`${car.name} diffuser tray ${side}/${row}`)
        report.diffuserSurrounds=(report.diffuserSurrounds??0)+1
      }
    }
  }
  if(car.type==='G'){
    const face=parent.children.find(mesh=>mesh.name==='diffuser-face')
    const panel=parent.children.find(mesh=>mesh.userData.rearPanel)
    const walls=parent.children.filter(mesh=>mesh.name==='diffuser-lining')
    const casts=new Raycaster(new Vector3(),new Vector3(0,0,-1),0,.18)
    assert.equal(walls.length,4)
    const columns=width(face),rows=face.geometry.attributes.position.count/columns
    for(const edge of [0,1])for(const vertical of [false,true]){
      const wall=walls[edge*2+Number(vertical)],stride=width(wall)
      const back=vertical?stride-1:wall.geometry.attributes.position.count-stride
      for(let index=0;index<(vertical?rows:columns);index++){
        const vertex=vertical?index*stride:index
        read(point,face,vertical?index*columns+edge*(columns-1):edge*columns*(rows-1)+index)
        read(other,wall,vertex)
        assert.ok(point.distanceTo(other)<1e-6,`${car.name} diffuser surround gap`)
        read(other,wall,vertex+back)
        casts.ray.origin.copy(point)
        const hit=casts.intersectObject(panel,false)[0]
        assert.ok(hit&&hit.point.z>=other.z,`${car.name} diffuser surround mounting ${edge}/${vertical} ${index} gap ${other.z-hit?.point.z}`)
        report.diffuserSurrounds=(report.diffuserSurrounds??0)+1
      }
    }
  }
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

function sennaPanes(parent,report,Vector3,Raycaster){
  const parts=name=>parent.children.filter(mesh=>mesh.name==='senna-'+name)
  const [fixed,sliders,quarters,seals]=['fixed','slider','quarter','seal'].map(parts)
  assert.deepEqual([fixed.length,sliders.length,quarters.length,seals.length],report.low?[0,0,0,0]:[6,2,2,6])
  const ray=new Raycaster(new Vector3(),new Vector3(),0,.201)
  const read=(target,mesh,index)=>target.fromBufferAttribute(mesh.geometry.attributes.position,index).applyMatrix4(mesh.matrixWorld)
  const point=new Vector3(),joint=new Vector3()
  const body=parent.children.filter(mesh=>mesh.isMesh&&!mesh.isInstancedMesh)
  for(const [index,slider] of sliders.entries()){
    const upper=fixed[index*3+1],leading=fixed[index*3+2]
    const cols=slider.geometry.userData.gridColumns,rows=slider.geometry.attributes.position.count/cols
    for(let along=0;along<cols+rows;along++){
      const top=along<cols,step=top?along:along-cols
      read(point,slider,top?step:step*cols)
      read(joint,top?upper:leading,top?upper.geometry.attributes.position.count-cols+step:leading.geometry.userData.gridColumns*(step+1)-1)
      assert.ok(Math.abs(point.distanceTo(joint)-.005)<1e-6,'Senna slider offset')
      report.sliderEdges=(report.sliderEdges??0)+1
    }
  }
  for(const pane of [...fixed,...sliders,...quarters]){
    assert.ok(pane.material.transparent&&!pane.material.depthWrite)
    const cols=pane.geometry.userData.gridColumns,rows=pane.geometry.attributes.position.count/cols
    for(let row=3;row<rows-3;row+=3)for(let col=4;col<cols-4;col+=4){
      read(ray.ray.origin,pane,row*cols+col)
      ray.ray.direction.set(-Math.sign(ray.ray.origin.x),0,0)
      ray.ray.origin.addScaledVector(ray.ray.direction,-.2)
      const hit=ray.intersectObjects(body,false)[0]
      assert.equal(hit?.object.uuid,pane.uuid,`Senna ${pane.name} ${row}/${col} masked by ${hit?.object.name}`)
      report.paneSightlines=(report.paneSightlines??0)+1
    }
  }
}

function emitterClearance(parent,car,report,Vector3,Raycaster,model){
  const covers=parent.children.filter(mesh=>mesh.name===model+'-head-lens')
  const emitters=parent.children.filter(mesh=>mesh.name==='headlamp-emitter')
  assert.equal(emitters.length,car.id===28?2:car.id===23?4:[26,35].includes(car.id)?6:8)
  assert.equal(covers.length,2)
  for(const cover of covers)assert.ok(cover.material.transparent&&cover.material.opacity<.25&&!cover.material.depthWrite)
  const direction=car.id===27?new Vector3(0,0,1):new Vector3(0,-1,0)
  const ray=new Raycaster(new Vector3(),direction,0,.0451)
  const body=parent.children.filter(mesh=>mesh.isMesh&&!mesh.isInstancedMesh)
  const guides=body.filter(mesh=>mesh.name==='daylight-guide')
  assert.equal(guides.length,car.id===26?6:car.id===24?10:0)
  for(const [index,guide] of guides.entries()){
    const position=guide.geometry.attributes.position
    for(let vertex=0;vertex<position.count;vertex++){
      ray.ray.origin.fromBufferAttribute(position,vertex).applyMatrix4(guide.matrixWorld).addScaledVector(direction,-.045)
      const cover=ray.intersectObjects(covers,false)[0]
      assert.ok(cover&&cover.distance<.044,`${car.name} running light ${index}/${vertex} gap ${.045-cover?.distance}`)
      report.guideSightlines=(report.guideSightlines??0)+1
      report.minGuideGapMm=Math.min(report.minGuideGapMm??Infinity,Math.round((.045-cover.distance)*1e4)/10)
    }
  }
  for(const [index,emitter] of emitters.entries()){
    const position=emitter.geometry.attributes.position,cols=emitter.geometry.userData.gridColumns
    for(const row of [0,4,6])for(let col=0;col<cols-1;col+=row?3:cols){
      ray.ray.origin.fromBufferAttribute(position,row*cols+col).applyMatrix4(emitter.matrixWorld).addScaledVector(direction,-.045)
      const hit=ray.intersectObjects(body,false)[0]
      assert.ok(covers.includes(hit?.object),`${car.name} cell ${index} ${row}/${col} blocked by ${hit?.object.name}`)
      const gap=.045-hit.distance
      assert.ok(gap>.001,`${car.name} cell ${index} clearance ${gap}`)
      report.minEmitterGapMm=Math.min(report.minEmitterGapMm??Infinity,Math.round(gap*1e4)/10)
      report.emitterSightlines=(report.emitterSightlines??0)+1
    }
  }
}

function tintedPanes(parent,car,report,Vector3,Raycaster){
  const panes=parent.children.filter(mesh=>mesh.name==='tinted-door')
  const screens=parent.children.filter(mesh=>mesh.name==='tinted-screen')
  assert.equal(panes.length,2)
  assert.equal(screens.length,car.id===35?2:4)
  const glass=panes[0].material
  assert.equal(glass.transparent,!report.low)
  assert.equal(glass.depthWrite,report.low)
  assert.ok(glass.vertexColors)
  const ray=new Raycaster(new Vector3(),new Vector3(),0,.15)
  const body=parent.children.filter(mesh=>mesh.isMesh&&!mesh.isInstancedMesh)
  for(const mesh of body.filter(mesh=>mesh.material===glass)){
    const {position,color}=mesh.geometry.attributes,cols=mesh.geometry.userData.gridColumns
    const rows=position.count/cols
    assert.equal(color.count,position.count)
    assert.ok(color.getY(Math.floor(rows/2)*cols+Math.floor(cols/2))>.64)
    assert.ok(color.getY(0)<.15)
    if(screens.includes(mesh)){
      const opposite=screens.find(other=>other!==mesh&&other.geometry.attributes.position.getZ(0)===position.getZ(0))
      assert.ok(opposite)
      for(let col=0;col<cols;col++){
        assert.equal(color.getY(col),opposite.geometry.attributes.color.getY(col))
        assert.ok(Math.abs(position.getX(col))<1e-7)
        report.tintJoints=(report.tintJoints??0)+1
      }
    }else{
      for(const along of [.34,.44,.54,.64])for(const rise of [.28,.42,.56,.68]){
        const vertex=Math.round((rows-1)*rise)*cols+Math.round((cols-1)*along)
        ray.ray.origin.fromBufferAttribute(position,vertex).applyMatrix4(mesh.matrixWorld)
        ray.ray.direction.set(-Math.sign(ray.ray.origin.x),0,0)
        ray.ray.origin.addScaledVector(ray.ray.direction,-.149)
        const hit=ray.intersectObjects(body,false)[0]
        assert.ok(hit?.object===mesh,`${car.name} side glass ${along}/${rise} blocked by ${hit?.object.name}`)
        report.tintViews=(report.tintViews??0)+1
      }
    }
  }
  if(car.id!==32)return
  const pixels=body.filter(mesh=>mesh.name==='nevera-pixel')
  assert.equal(pixels.length,report.low?6:24)
  if(report.low)return
  ray.ray.direction.set(0,-1,0)
  for(const pixel of pixels){
    const position=pixel.geometry.attributes.position
    for(let vertex=0;vertex<position.count;vertex++){
      ray.ray.origin.fromBufferAttribute(position,vertex).applyMatrix4(pixel.matrixWorld).y+=.04
      const hit=ray.intersectObjects(body,false)[0]
      assert.ok(hit?.object.name==='hyper-head-lens'&&hit.distance<.039,`${car.name} matrix lamp ${vertex} masked by ${hit?.object.name}`)
      report.matrixViews=(report.matrixViews??0)+1
    }
  }
}

function pipeClearance(parent,car,report,Vector3,Raycaster){
  const pipes=parent.children.filter(mesh=>mesh.name==='tail-light-pipe')
  const caps=parent.children.filter(mesh=>mesh.name==='tail-light-cap')
  const joined=car.id===27,loop=car.id===28||car.id===29
  const covers=parent.children.filter(mesh=>mesh.name===(joined?'chiron':car.id===28?'laferrari':car.id===46?'blackwing':'hyper')+'-tail-lens')
  assert.equal(pipes.length,report.low?0:[24,26,35,46].includes(car.id)?6:2)
  assert.equal(caps.length,pipes.length*(loop?0:joined?1:2))
  if(report.low)return
  assert.equal(covers.length,2)
  for(const cover of covers)assert.ok(cover.material.transparent&&cover.material.opacity<.25&&!cover.material.depthWrite)
  const ray=new Raycaster(new Vector3(),new Vector3(0,0,-1),0,.05)
  const read=(target,mesh,index)=>target.fromBufferAttribute(mesh.geometry.attributes.position,index).applyMatrix4(mesh.matrixWorld)
  const point=new Vector3(),joint=new Vector3()
  let cursor=0
  const prisms=parent.children.filter(mesh=>mesh.name==='revuelto-prism')
  assert.equal(prisms.length,car.id===35?84:0)
  for(const [index,pipe] of [...pipes,...prisms].entries()){
    const cols=pipe.geometry.userData.gridColumns
    for(let vertex=0;vertex<pipe.geometry.attributes.position.count;vertex++){
      read(ray.ray.origin,pipe,vertex).z+=.05
      const cover=ray.intersectObjects(covers,false)[0]
      assert.ok(cover&&cover.distance<.049,`${car.name} pipe ${index}/${vertex} gap ${.05-cover?.distance}`)
      report.minPipeGapMm=Math.min(report.minPipeGapMm??Infinity,Math.round((.05-cover.distance)*1e4)/10)
      report.pipeSightlines=(report.pipeSightlines??0)+1
    }
    if(index>=pipes.length)continue
    if(loop){
      for(let row=0;row<13;row++){
        read(point,pipe,row*cols)
        read(joint,pipe,(row+1)*cols-1)
        assert.ok(point.distanceTo(joint)<1e-6,`${car.name} loop closure`)
        report.pipeJoints=(report.pipeJoints??0)+1
      }
      continue
    }
    for(const end of [0,1]){
      const cap=joined&&!end?pipes[1-index]:caps[cursor++]
      for(let row=0;row<13;row++){
        read(point,pipe,row*cols+end*(cols-1))
        read(joint,cap,joined&&!end?row*cols:row*2+1)
        assert.ok(point.distanceTo(joint)<1e-6,`${car.name} pipe end gap`)
        report.pipeJoints=(report.pipeJoints??0)+1
      }
    }
  }
}

function lampHousings(parent,car,report,Vector3,Raycaster,front=false,section=null){
  const classic=[12,13,14].includes(car.id),count=section==='nsxr-tail'?1:section==='huayra-tail'?6:[20,31].includes(car.id)||section==='nismo-ring'||section==='ioniq-head'?4:2
  const prefix=classic?'classic-':car.id===31?'f1-':{G:'gt-',R:'rally-',P:'prototype-'}[car.type]
  const round=['mx5-ring','spyder-head','laferrari-tail','huayra-tail','valkyrie-head'].includes(section)||car.id===57||count===4&&section!=='ioniq-head'||classic&&car.id!==12,joined=section==='mx5-strip'||section==='chiron-tail'||car.id===6||car.id===15
  const name=front?'head':'tail',category=name+'Joints',direction=front?1:-1
  const [lenses,walls]=['-lens','-wall'].map(label=>parent.children.filter(mesh=>mesh.name===(section??prefix+name)+label))
  const panels=parent.children.filter(mesh=>section?mesh.userData[front?'frontPanel':'rearPanel']:mesh.name===prefix+(front?'nose':'valance'))
  const bonnet=['nismo-head','cayenne-head','epnine-head','fastback-head','ultra-head','hyper-head','laferrari-head','spyder-head','valkyrie-head'].includes(section)?parent.children.filter(mesh=>mesh.name==='coach-deck'):null
  assert.deepEqual([lenses.length,walls.length,panels.length],[count,count*(round?1:joined?3:4),car.type==='P'||car.id===23?2:1])
  const point=new Vector3(),joint=new Vector3(),ray=new Raycaster(new Vector3(),new Vector3(0,0,direction),0,.08)
  const stride=mesh=>mesh.geometry.index.array[2]-1
  const read=(out,mesh,index)=>out.fromBufferAttribute(mesh.geometry.attributes.position,index).applyMatrix4(mesh.matrixWorld)
  const fairings=section==='mini-head'?parent.children.filter(mesh=>mesh.name==='mini-head-fairing'):null
  const beds=fairings&&parent.children.filter(mesh=>mesh.name==='mini-head-bed')
  const hood=fairings&&parent.children.filter(mesh=>mesh.name==='coach-deck')
  const quarters=section==='touring-tail'?parent.children.filter(mesh=>mesh.name==='touring-quarter'):null
  if(quarters)assert.equal(quarters.length,2)
  if(fairings)assert.deepEqual([beds.length,fairings.length],[2,2])
  let cursor=0
  if(car.id===31){
    for(const [label,count] of [['tail-slat',6],['port-lens',8],['port-wall',32],['reverse',1],['reflector',3]]){
      assert.equal(parent.children.filter(mesh=>mesh.name===prefix+label).length,count,`${car.name} ${label}`)
    }
    for(const [index,lens] of lenses.entries()){
      read(point,lens,0)
      read(joint,lens,lens.geometry.attributes.position.count-stride(lens))
      const target=index%2===0?.515:.677
      assert.ok(Math.abs(Math.abs(point.x)-target)<.0001&&Math.abs(point.y-.618)<.0001,`${car.name} lamp center`)
      assert.ok(Math.abs(Math.abs(joint.x-point.x)-.067)<.0001,`${car.name} lamp radius`)
      report.f1Lamps=(report.f1Lamps??0)+1
    }
  }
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
        const upper=bonnet&&(car.id!==36||(vertical?index/(rows-1):edge)>.52)
        if(fairings){
          const bed=beds[cursor-1],fairing=fairings[cursor-1]
          read(point,bed,bed.geometry.attributes.position.count-stride(bed)+index)
          assert.ok(point.distanceTo(joint)<1e-6,'Cooper S loose headlamp bed')
          read(point,fairing,index)
          assert.ok(point.distanceTo(joint)<1e-6,'Cooper S loose headlamp fairing')
          read(point,fairing,fairing.geometry.attributes.position.count-stride(fairing)+index)
          ray.ray.origin.copy(point).z-=.05
          const bumper=ray.intersectObjects(panels,false)[0]
          if(bumper&&bumper.distance<=.05)report.miniNoseJoints=(report.miniNoseJoints??0)+1
          else{
            const front=ray.intersectObjects(hood,false)[0]
            ray.ray.direction.set(0,-1,0)
            ray.ray.origin.copy(point).y+=.05
            const hit=ray.intersectObjects(hood,false)[0]
            assert.ok(hit?.distance<=.05||front?.distance<=.05,`${car.name} shoulder gap ${index} ${point.toArray()}`)
            report.miniHoodJoints=(report.miniHoodJoints??0)+1
            ray.ray.direction.set(0,0,1)
          }
        }else if(quarters&&(vertical?edge:index/(cols-1))>=.75){
          const side=Math.sign(joint.x)
          ray.ray.direction.set(-side,0,0)
          ray.ray.origin.copy(joint).x+=side*.04
          const hit=ray.intersectObjects(quarters,false)[0]
          assert.ok(hit&&hit.distance<=.04,`${car.name} tail wrap ${cursor}/${index} ${joint.toArray()} ${hit?.distance}`)
          report.quarterJoints=(report.quarterJoints??0)+1
        }else if(upper){
          ray.ray.direction.set(0,-1,0)
          ray.ray.origin.copy(joint).y+=.04
          const hit=ray.intersectObjects(bonnet,false)[0]
          assert.ok(hit&&hit.distance<=.04,`${car.name} brow joint ${cursor} ${index} gap ${hit?.distance}`)
        }else{
          ray.ray.direction.set(0,0,direction)
          ray.ray.origin.copy(joint)
          ray.ray.origin.z-=direction*.04
          if(Math.abs(joint.x)<1e-5)continue
          const hit=ray.intersectObjects(panels,false)[0]
          assert.ok(hit&&hit.distance<=.04,`${car.name} ${name} joint ${cursor} ${index} gap ${hit?.distance}`)
        }
        report[category]=(report[category]??0)+1
      }
    }
  }
  const family={32:['nevera-cell',6],37:['supra-cell',12],45:['avant-cell',8],48:['taycan-cell',10],51:front?['ioniq-cell',4]:['ioniq-pixel',54],52:['suv-cell',8],54:['suv-cell',8],55:['civic-cell',16]}[car.id]
  if(!front&&car.id!==51)return
  if(car.id===36){
    for(const axis of ['brow','head']){
      const beds=parent.children.filter(mesh=>mesh.name===`nismo-${axis}-bed`)
      const components=parent.children.filter(mesh=>mesh.userData.opticAxis===axis)
      const barrels=components.filter(mesh=>mesh.name==='covered-head-barrel')
      assert.equal(beds.length,2)
      assert.equal(barrels.length,axis==='brow'?2:6)
      ray.ray.direction.set(0,axis==='brow'?-1:0,axis==='head'?1:0)
      let clearance=Infinity,depth=Infinity,count=0
      for(const component of components){
        const barrel=component.name==='covered-head-barrel'
        const size=component.geometry.attributes.position.count
        for(let index=0;index<(barrel?stride(component):size);index++){
          read(ray.ray.origin,component,index).addScaledVector(ray.ray.direction,-.04)
          const seat=ray.intersectObjects(beds,false)[0]
          assert.ok(seat,`GT-R ${axis} misses bed ${index}`)
          if(barrel){
            read(joint,component,size-stride(component)+index)
            assert.ok(joint.sub(seat.point).dot(ray.ray.direction)>=0,'GT-R lamp barrel floating')
            report.headCollars=(report.headCollars??0)+1
            continue
          }
          const cover=ray.intersectObjects(lenses,false)[0]
          assert.ok(cover,`GT-R ${axis} misses glass ${index}`)
          clearance=Math.min(clearance,.04-cover.distance)
          depth=Math.min(depth,seat.distance-.04)
          count++
        }
      }
      assert.ok(count>0&&clearance>.002&&depth>.001,`GT-R ${axis} optic ${clearance} / ${depth}`)
      report.nismoOpticSamples=(report.nismoOpticSamples??0)+count
      report.nismoOpticGapMm=Math.min(report.nismoOpticGapMm??Infinity,Math.round(clearance*10000)/10)
    }
    return
  }
  if(family){
    const [prefix,expected]=family
    const cells=parent.children.filter(mesh=>mesh.name===prefix)
    const sides=parent.children.filter(mesh=>mesh.name===prefix+'-wall')
    assert.equal(cells.length,expected)
    assert.equal(sides.length,cells.length*4)
    for(const [index,part] of sides.entries()){
      const cell=cells[Math.floor(index/4)],edge=Math.floor(index/2)%2
      const span=stride(cell),size=cell.geometry.attributes.position.count
      for(let col=0;col<stride(part);col++){
        read(point,part,col)
        read(joint,cell,index%2?col*span+edge*(span-1):col+edge*(size-span))
        assert.ok(point.distanceTo(joint)<1e-6,`${car.name} cell seam`)
        ray.ray.origin.copy(point).addScaledVector(ray.ray.direction,-.04)
        assert.ok(ray.intersectObjects(lenses,false)[0]?.distance<.038,`${car.name} cell cover`)
        report.cellJoints=(report.cellJoints??0)+1
      }
    }
    return
  }
  const collars=parent.children.filter(mesh=>mesh.name==='headlamp-collar')
  assert.equal(collars.length,[28,39,57].includes(car.id)?2:[26,35,40,46,49,59].includes(car.id)?6:[24,25,27,29].includes(car.id)?8:car.id===50?12:report.low&&car.id===42?0:4)
  for(const collar of collars){
    const position=collar.geometry.attributes.position
    for(let index=position.count-stride(collar);index<position.count;index++){
      read(ray.ray.origin,collar,index).addScaledVector(ray.ray.direction,-.065)
      const hit=ray.intersectObjects(lenses,false)[0]
      assert.ok(hit&&hit.distance<=.065,`${car.name} reflector gap ${index} ${hit?.distance}`)
      report.headCollars=(report.headCollars??0)+1
    }
  }
}

function gt40Fillers(parent,report,Vector3,Raycaster){
  const parts=['seal','flange','collar','rim','lid'].map(name=>parent.children.filter(mesh=>mesh.name==='filler-'+name))
  const decks=parent.children.filter(mesh=>mesh.name==='coach-deck')
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,.04)
  const point=new Vector3(),end=new Vector3()
  const read=(target,mesh,index)=>target.fromBufferAttribute(mesh.geometry.attributes.position,index).applyMatrix4(mesh.matrixWorld)
  for(const group of parts)assert.equal(group.length,2)
  for(const side of [0,1]){
    const sections=parts.map(group=>group[side])
    for(const [index,mesh] of sections.entries()){
      const stride=mesh.geometry.userData.gridColumns
      for(let col=0;col<stride;col++){
        read(point,mesh,col)
        if(index){
          const previous=sections[index-1]
          read(end,previous,previous.geometry.attributes.position.count-stride+col)
          assert.ok(point.distanceTo(end)<1e-6,'GT40 filler rim gap')
        }else{
          ray.ray.origin.copy(point).y+=.02
          assert.ok(ray.intersectObjects(decks,false)[0]?.distance<=.02,'GT40 floating filler seal')
        }
        read(ray.ray.origin,mesh,mesh.geometry.attributes.position.count-stride+col)
        assert.ok(ray.intersectObjects(decks,false)[0]?.distance>.0001,'GT40 filler under fender')
        report.fillerJoints=(report.fillerJoints??0)+1
      }
    }
  }
}

function grilleFit(parent,report,Vector3){
  if(report.low)return
  const rails=parent.children.filter(part=>part.name==='mx5-rail')
  const supports=parent.children.filter(part=>part.name==='mx5-upright')
  assert.equal(rails.length,7)
  assert.equal(supports.length,23)
  const point=new Vector3(),other=new Vector3()
  const center=(part,index)=>{
    const {geometry}=part,position=geometry.attributes.position,stride=geometry.userData.gridColumns
    point.fromBufferAttribute(position,2*stride+index)
    other.fromBufferAttribute(position,3*stride+index)
    return point.lerp(other,.5).clone()
  }
  for(const [row,rail] of rails.entries())for(const [column,support] of supports.entries()){
    const cross=center(rail,2*(column+1)),joint=center(support,2*(row+1))
    assert.ok(Math.hypot(cross.x-joint.x,cross.y-joint.y)<.0001,'MX-5 grille crossing')
    assert.ok(joint.z-cross.z>.002&&joint.z-cross.z<.004,'MX-5 grille depth')
    report.railCrossings=(report.railCrossings??0)+1
  }
}

function deflectorFit(parent,report,Vector3,Raycaster){
  const shelf=parent.getObjectByName('mx5-shelf').geometry,fold=parent.getObjectByName('mx5-roof-fold').geometry
  const edge=new Vector3(),seam=new Vector3()
  const stride=shelf.userData.gridColumns
  assert.equal(stride,fold.userData.gridColumns)
  for(let col=0;col<stride;col++){
    seam.fromBufferAttribute(shelf.attributes.position,shelf.attributes.position.count-stride+col)
    edge.fromBufferAttribute(fold.attributes.position,col)
    assert.ok(edge.distanceTo(seam)<1e-6,'MX-5 fabric seam')
    report.fabricJoints=(report.fabricJoints??0)+1
  }
  const fairings=parent.children.filter(part=>part.name==='mx5-seat-fairing')
  assert.equal(fairings.length,2)
  for(const {geometry} of fairings){
    const {position}=geometry.attributes,columns=geometry.userData.gridColumns
    for(let start=0;start<position.count;start+=columns){
      edge.fromBufferAttribute(position,start)
      seam.fromBufferAttribute(position,start+columns-1)
      assert.ok(edge.distanceTo(seam)<1e-6,'MX-5 fairing closure')
      report.fairingJoints=(report.fairingJoints??0)+1
    }
  }
  const panel=parent.getObjectByName('mx5-deflector')
  const clips=parent.children.filter(part=>part.name==='mx5-deflector-clip')
  assert.equal(clips.length,report.low?0:2)
  if(report.low){assert.ok(!panel);return}
  const through=new Raycaster(),origin=new Vector3(),direction=new Vector3()
  through.far=.056
  const nearby=parent.children.filter(part=>part.isMesh&&part.position.z<1.01)
  const test=(east,up,face)=>{
    origin.set(east,up,.003+face*.028).applyMatrix4(panel.matrixWorld)
    direction.set(0,0,-face).transformDirection(panel.matrixWorld)
    through.set(origin,direction)
  }
  for(const face of [-1,1])for(let slot=-7;slot<=7;slot++){
    for(const up of [.034,.074,.115]){
      test(slot*.017,up,face)
      assert.equal(through.intersectObjects(nearby,false).length,0,'blocked MX-5 deflector slot')
      test(slot*.017+.0085,up,face)
      const hits=through.intersectObject(panel)
      assert.ok(hits.length>=2&&Math.abs(hits.at(-1).distance-hits[0].distance-.0084)<1e-6,'MX-5 deflector thickness')
      report.deflectorRays=(report.deflectorRays??0)+2
    }
  }
  for(const clip of clips){
    test(clip.position.x,.013,1)
    const hits=through.intersectObjects([clip,panel])
    assert.equal(hits[0].object,clip)
    assert.equal(hits.at(-1).object,clip)
    assert.ok(hits.some(hit=>hit.object===panel),'MX-5 deflector mounting')
  }
}

function shiftResets(parent,car,report){
  if(report.low||!parent.userData.shiftLever)return
  const {shiftLever:shift,driverArms}=parent.userData
  const resting=shift.palm.position.clone()
  const driver={}
  const drive=(clock,gear,resetSerial,player=driver)=>{
    shift.update({gear,clock,resetSerial,player})
    driverArms.update()
  }
  drive(20,1,1)
  const start=shift.knob.clone()
  for(const [clock,gear] of [[20.1,2],[20.24,2],[20.24,3],[20.31,3],[20.31,4],[20.36,4]]){
    const previous=shift.knob.clone(),palm=shift.palm.position.clone()
    drive(clock,gear,1)
    if(clock===20.24&&gear===3||clock===20.31&&gear===4){
      assert.ok(previous.distanceTo(shift.knob)<1e-6,`${car.name} shift re-entry`)
      assert.ok(palm.distanceTo(shift.palm.position)<1e-6,`${car.name} hand re-entry`)
    }
    report.shiftTransitions=(report.shiftTransitions??0)+1
  }
  const replacement={}
  for(const [clock,player,reason] of [[20.37,driver,'restart'],[20.56,replacement,'new driver'],[2,replacement,'rewind']]){
    assert.ok(shift.weight>.9)
    drive(clock,1,2,player)
    assert.ok(shift.knob.distanceTo(start)<1e-6&&shift.palm.position.distanceTo(resting)<1e-6,`${car.name} hand reset ${reason}`)
    assert.equal(shift.weight,0)
    report.shiftResets=(report.shiftResets??0)+1
    if(reason!=='rewind'){
      drive(clock+.01,2,2,player)
      drive(clock+.16,2,2,player)
    }
  }
  shift.update();driverArms.update()
}

function roadShiftTravel(parent,car,report,Vector3){
  const {shiftLever:shift,driverArms,grip,setSteering}=parent.userData
  if(report.low){assert.ok(!shift);return}
  const {lever,palm,boot,update}=shift
  assert.equal(shift.side,car.id===38?-1:1)
  const neutral=lever.position.clone(),staff=new Vector3(),hand=new Vector3(),sample=new Vector3()
  const sequential=car.id===40||car.id===41
  assert.equal(Boolean(boot),!sequential&&car.type!=='F')
  const position=boot?.geometry.attributes.position,stride=boot?.geometry.userData.gridColumns??0
  const bottom=(position?.count??0)-stride,rest=position?.clone()
  const controls=[1,2,3,4,5,...([5,11,40,42].includes(car.id)?[]:[6,5]),3,1,0,1]
  const lengths=driverArms.arms.map(arm=>arm.pieces.map(piece=>piece.scale.y))
  for(const [stage,gear] of controls.entries()){
    let peak=0
    for(let frame=0;frame<=32;frame++){
      setSteering(2.3*Math.sin(stage+frame*.059))
      update({gear:gear||1,reversing:gear===0,clock:stage+frame/60})
      driverArms.update()
      if(sequential&&stage){
        const pull=lever.rotation.x*Math.sign(gear-controls[stage-1])
        assert.ok(pull>=-1e-6&&pull<=.236,'sequential direction')
        peak=Math.max(peak,pull)
      }
      if(car.type!=='F')for(const [side,arm] of driverArms.arms.entries())for(const link of [0,1]){
        assert.ok(Math.abs(arm.pieces[link].scale.y-lengths[side][link])<1e-6,`${car.name} shift reach`)
      }
      if(car.type==='F'){
        assert.ok(shift.knob.x+.017<(car.id===3?.18:.197),'formula lever wall')
        assert.ok(Math.abs(shift.knob.distanceTo(neutral)-.103)<1e-6,'formula lever pivot')
        report.leverSamples=(report.leverSamples??0)+1
      }
      staff.set(0,.065,0).applyQuaternion(lever.quaternion).add(lever.position)
      if(shift.weight===1){
        hand.copy(palm.position).applyQuaternion(grip.quaternion).add(grip.position)
        assert.ok(hand.distanceTo(shift.knob)<1e-6,'gear knob contact')
        report.gripSamples=(report.gripSamples??0)+1
      }
      for(let col=0;col<stride;col++){
        sample.fromBufferAttribute(position,col).sub(staff)
        assert.ok(Math.abs(sample.y)<1e-6&&Math.abs(Math.hypot(sample.x,sample.z/1.12)-.012)<1e-6,'boot collar')
        sample.fromBufferAttribute(position,bottom+col)
        assert.ok(sample.distanceTo(hand.fromBufferAttribute(rest,bottom+col))<1e-6,'boot detached')
        report.bootSamples=(report.bootSamples??0)+1
      }
    }
    assert.ok(Math.abs(lever.position.y-neutral.y+(car.id===39&&gear===0?.008:0))<1e-6,'reverse push')
    assert.equal(shift.weight,0)
    if(sequential&&stage){
      assert.ok(peak>.21&&Math.abs(lever.rotation.x)<1e-6,'sequential throw')
      report.sequentialShifts=(report.sequentialShifts??0)+1
    }
  }
  update();setSteering(0);driverArms.update()
  assert.ok(lever.position.equals(neutral))
}

function shifterTravel(parent,car,report,Vector3,Raycaster){
  if(report.low){assert.ok(!parent.userData.shiftLever);return}
  const shift=parent.userData.shiftLever,{lever,update,palm}=shift
  const {driverArms,grip,setSteering}=parent.userData
  const lengths=driverArms.arms.map(arm=>arm.pieces.map(piece=>piece.scale.y))
  const resting=palm.position.clone(),knob=new Vector3(),hand=new Vector3()
  const plate=parent.getObjectByName('classic-gate'),neutral=lever.position.clone()
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,.025)
  const stops=car.id===14?[.03,-.03,-.03,0,0,.03]:[.04,-.015,-.015,.015,.015]
  const stem=lever.getObjectByName('shift-stem').geometry.parameters.radiusBottom
  function clearance(){
    for(let side=0;side<8;side++){
      const angle=side*Math.PI/4
      ray.ray.origin.set(stem*Math.cos(angle),.019,stem*Math.sin(angle)).add(lever.position).applyMatrix4(parent.matrixWorld)
      assert.equal(ray.intersectObject(plate,false).length,0,`${car.name} shifter intersects gate`)
      report.shiftSamples=(report.shiftSamples??0)+1
    }
  }
  clearance()
  const sequence=[...stops.keys(),...Array.from(stops.keys()).reverse()]
  for(const [index,gear] of sequence.entries()){
    for(let frame=0;frame<=31;frame++){
      update({gear:gear||1,reversing:gear===0,clock:index+frame/60})
      setSteering(2.3*Math.sin(index+frame*.059))
      driverArms.update()
      for(const [side,arm] of driverArms.arms.entries())for(const link of [0,1]){
        assert.ok(Math.abs(arm.pieces[link].scale.y-lengths[side][link])<1e-6,'shifter arm stretch')
      }
      if(shift.weight===1){
        knob.copy(lever.position);knob.y+=.103
        hand.copy(palm.position).applyQuaternion(grip.quaternion).add(grip.position)
        assert.ok(hand.distanceTo(knob)<1e-6,'shifter hand detached')
        report.gripSamples=(report.gripSamples??0)+1
      }
      clearance()
    }
    assert.ok(palm.position.distanceTo(resting)<1e-6,'hand not back on steering wheel')
    assert.ok(Math.abs(lever.position.x-neutral.x-stops[gear])<1e-6,'shifter column')
    assert.ok(Math.abs(lever.position.z-neutral.z-(gear%2?-.034:.034))<1e-6,'shifter row')
  }
  update();setSteering(0);driverArms.update();assert.ok(lever.position.equals(neutral))
}

function steeringBores(parent,car,report,Vector3,Raycaster){
  if(report.low)return
  const wheel=parent.userData.steeringWheel
  const spokes=wheel.children.filter(mesh=>mesh.name==='classic-spoke')
  assert.equal(spokes.length,3)
  const ray=new Raycaster(new Vector3(),new Vector3(),0,.04)
  const bores=car.id===12?[.062,.092]:car.id===13?[.068,.089,.108]:[.059,.084,.107]
  const edge=car.id===13?.008:.011
  for(const spoke of spokes){
    ray.ray.direction.set(0,0,-1).transformDirection(spoke.matrixWorld)
    for(const center of bores)for(const lateral of [0,edge,-edge]){
      ray.ray.origin.set(center,lateral,.02).applyMatrix4(spoke.matrixWorld)
      assert.equal(Boolean(ray.intersectObjects(wheel.children,false).length),lateral!==0,`${car.name} steering bore ${center}/${lateral}`)
      report.spokeSamples=(report.spokeSamples??0)+1
    }
  }
  const pad=wheel.getObjectByName('classic-steering-pad')
  const heads=wheel.children.filter(mesh=>mesh.name==='socket-head')
  const floors=wheel.children.filter(mesh=>mesh.name==='socket-floor')
  assert.equal(heads.length,car.id===13?0:6)
  assert.equal(floors.length,heads.length)
  for(const [index,head] of heads.entries()){
    const vertices=floors[index].geometry.attributes.position
    ray.ray.origin.fromBufferAttribute(vertices,0).lerp(new Vector3().fromBufferAttribute(vertices,7),.42).applyMatrix4(floors[index].matrixWorld)
    ray.ray.origin.addScaledVector(ray.ray.direction,-.01)
    const first=ray.intersectObjects(wheel.children,false)[0]
    assert.equal(first?.object.name,'socket-floor',`${car.name} covered steering screw ${index}`)
    const stride=head.geometry.userData.gridColumns
    for(let col=0;col<stride;col++){
      ray.ray.origin.fromBufferAttribute(head.geometry.attributes.position,col).applyMatrix4(head.matrixWorld)
      ray.ray.origin.addScaledVector(ray.ray.direction,-.01)
      assert.ok(ray.intersectObject(pad,false)[0]?.distance<.01,'detached steering screw')
      report.bossSamples=(report.bossSamples??0)+1
    }
  }
}

function seatGrommets(parent,report,Vector3,Raycaster){
  const [backs,rims,vents]=['classic-seat-back','seat-rim','seat-vent'].map(name=>parent.children.filter(mesh=>mesh.name===name))
  assert.deepEqual([backs.length,rims.length,vents.length],report.low?[0,0,0]:[2,56,56])
  const ray=new Raycaster(new Vector3(),new Vector3(0,0,1),0,.02),point=new Vector3()
  const read=(target,mesh,index)=>target.fromBufferAttribute(mesh.geometry.attributes.position,index).applyMatrix4(mesh.matrixWorld)
  for(const [index,rim] of rims.entries()){
    const vent=vents[index],stride=rim.geometry.userData.gridColumns
    for(let col=0;col<stride;col++){
      read(point,vent,vent.geometry.attributes.position.count-stride+col)
      read(ray.ray.origin,rim,col)
      assert.ok(point.distanceTo(ray.ray.origin)<1e-6,'GT40 seat grommet seam')
      assert.ok(ray.intersectObjects(backs,false)[0]?.distance>.0001,'GT40 seat grommet covered')
      read(ray.ray.origin,rim,rim.geometry.attributes.position.count-stride+col).z-=.01
      assert.ok(ray.intersectObjects(backs,false)[0]?.distance<.01,'GT40 detached seat grommet')
      report.seatJoints=(report.seatJoints??0)+1
    }
  }
}

function classicSpoilers(parent,car,report,Vector3){
  const [skins,sides,ends]=['skin','side','end'].map(name=>parent.children.filter(mesh=>mesh.name==='classic-spoiler-'+name))
  const count=car.id===12?2:1
  assert.deepEqual([skins.length,sides.length,ends.length],[count,2*count,2*count])
  const first=new Vector3(),second=new Vector3()
  const seam=(outer,from,inner,to)=>{
    first.fromBufferAttribute(outer.geometry.attributes.position,from)
    second.fromBufferAttribute(inner.geometry.attributes.position,to)
    assert.ok(first.distanceTo(second)<1e-6,`${car.name} spoiler seam`)
    report.spoilerJoints=(report.spoilerJoints??0)+1
  }
  for(const [index,skin] of skins.entries()){
    const stride=skin.geometry.userData.gridColumns,rows=skin.geometry.attributes.position.count/stride
    for(const edge of [0,1]){
      const side=sides[2*index+edge],end=ends[2*index+edge],depth=side.geometry.userData.gridColumns
      for(let col=0;col<stride;col++)seam(skin,col+edge*(rows-1)*stride,end,col)
      for(let row=0;row<rows;row++)seam(skin,row*stride+edge*(stride-1),side,row*depth)
      for(const corner of [0,1])for(let layer=0;layer<depth;layer++)seam(side,corner*(rows-1)*depth+layer,ends[2*index+corner],layer*stride+edge*(stride-1))
    }
  }
}

function fogLamps(parent,report,Vector3,Raycaster){
  const [bases,collars,panes,rings,optics]=['base','collar','pane','ring','optic'].map(name=>parent.children.filter(mesh=>mesh.name==='gt40-fog-'+name))
  assert.deepEqual([bases.length,collars.length,panes.length,rings.length],[2,2,2,2])
  const panel=parent.children.find(mesh=>mesh.userData.frontPanel)
  const ray=new Raycaster(new Vector3(),new Vector3(0,0,1),0,.08)
  const first=new Vector3(),second=new Vector3()
  const read=(target,mesh,index)=>target.fromBufferAttribute(mesh.geometry.attributes.position,index).applyMatrix4(mesh.matrixWorld)
  for(const [index,base] of bases.entries()){
    for(const [surface,wall] of [[base,collars[index]],[panes[index],rings[index]]]){
      const stride=surface.geometry.userData.gridColumns
      for(let col=0;col<stride;col++){
        read(first,surface,surface.geometry.attributes.position.count-stride+col)
        read(second,wall,col)
        assert.ok(first.distanceTo(second)<1e-6,'GT40 fog seam')
        if(surface===base){
          read(ray.ray.origin,wall,wall.geometry.attributes.position.count-stride+col).z-=.04
          assert.ok(ray.intersectObject(panel,false)[0]?.distance<.04,'GT40 fog seat')
        }
        report.fogJoints=(report.fogJoints??0)+1
      }
    }
  }
  for(const optic of optics){
    if(optic.geometry.type==='TubeGeometry'&&optic.geometry.parameters.radius===.007)continue
    for(let vertex=0;vertex<optic.geometry.attributes.position.count;vertex++){
      read(ray.ray.origin,optic,vertex).z-=.04
      const gap=.04-ray.intersectObjects(panes,false)[0]?.distance
      assert.ok(gap>.0005,`GT40 fog pane ${vertex} gap ${gap}`)
      report.fogSamples=(report.fogSamples??0)+1
      report.fogGapMm=Math.min(report.fogGapMm??Infinity,Math.round(gap*10000)/10)
    }
  }
}

function classicMarkers(parent,car,report,Vector3,Raycaster){
  const [lenses,walls,pins]=['classic-marker-lens','classic-marker-wall','marker-pin'].map(name=>parent.children.filter(mesh=>mesh.name===name))
  assert.deepEqual([lenses.length,walls.length,pins.length],[2,2,report.low?0:4])
  const ray=new Raycaster(new Vector3(),new Vector3(0,0,1),0,.08)
  const panel=parent.children.find(mesh=>mesh.userData.frontPanel)
  const point=new Vector3(),joint=new Vector3()
  const read=(target,mesh,index)=>target.fromBufferAttribute(mesh.geometry.attributes.position,index).applyMatrix4(mesh.matrixWorld)
  for(const [index,lens] of lenses.entries()){
    const wall=walls[index],stride=lens.geometry.userData.gridColumns
    for(let col=0;col<stride;col++){
      read(point,lens,lens.geometry.attributes.position.count-stride+col)
      read(joint,wall,wall.geometry.attributes.position.count-stride+col)
      assert.ok(point.distanceTo(joint)<1e-6,`${car.name} marker seam`)
      read(ray.ray.origin,wall,col).z-=.04
      assert.ok(ray.intersectObject(panel,false)[0]?.distance<.04,`${car.name} marker seat`)
      report.markerJoints=(report.markerJoints??0)+1
    }
    for(let vertex=0;vertex<lens.geometry.attributes.position.count;vertex++){
      read(ray.ray.origin,lens,vertex).z-=.04
      assert.ok(ray.intersectObject(panel,false)[0]?.distance>.044,`${car.name} marker lens masked`)
      report.markerSamples=(report.markerSamples??0)+1
    }
  }
}

function coupeWingFit(parent,car,report,Vector3,Raycaster){
  const parts=key=>parent.children.filter(mesh=>mesh.name==='coupe-foil-'+key)
  const [top,bottom,edges,tips,posts,webs,pads]=['top','bottom','edge','tip','post','web','pad'].map(parts)
  assert.deepEqual([top.length,bottom.length,edges.length,tips.length,posts.length,webs.length,pads.length],[1,1,2,2,4,4,report.low?0:2])
  const width=mesh=>mesh.geometry.userData.gridColumns
  const size=mesh=>mesh.geometry.attributes.position.count
  const read=(target,mesh,index)=>target.fromBufferAttribute(mesh.geometry.attributes.position,index).applyMatrix4(mesh.matrixWorld)
  const first=new Vector3(),second=new Vector3()
  const joint=(mesh,index,wall,cursor)=>{
    read(first,mesh,index)
    read(second,wall,cursor)
    assert.ok(first.distanceTo(second)<1e-6,`${car.name} ${wall.name} edge mismatch`)
    report.coupeWingJoints=(report.coupeWingJoints??0)+1
  }
  for(const [under,skin] of [top[0],bottom[0]].entries())for(const edge of [0,1]){
    const rim=edges[edge],tip=tips[edge]
    for(let index=0;index<width(skin);index++)joint(skin,index+edge*(size(skin)-width(skin)),rim,index+under*(size(rim)-width(rim)))
    for(let index=0;index<size(skin)/width(skin);index++)joint(skin,index*width(skin)+edge*(width(skin)-1),tip,index*width(tip)+under*(width(tip)-1))
  }
  const panel=parent.children.filter(mesh=>mesh.name==='coach-deck')
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,.06)
  for(const [index,post] of posts.entries()){
    for(const edge of [0,1]){
      const web=webs[index-index%2+edge]
      for(let row=0;row<size(web)/width(web);row++)joint(post,row*width(post)+edge*(width(post)-1),web,row*width(web)+index%2*(width(web)-1))
    }
    for(let station=0;station<width(post);station++){
      read(ray.ray.origin,post,station).y+=.03
      const deck=ray.intersectObjects(panel,false)[0]
      assert.ok(deck&&deck.distance<.03,`${car.name} floating spoiler base ${index}/${station} ${deck?.distance}`)
      read(ray.ray.origin,post,size(post)-width(post)+station)
      const hit=ray.intersectObjects(bottom,false)[0]
      assert.ok(hit&&hit.distance<.012,`${car.name} unattached spoiler support ${index}/${station} ${hit?.distance}`)
      report.coupeWingMounts=(report.coupeWingMounts??0)+1
    }
  }
}

function serviceCovers(parent,car,report,Vector3,Raycaster){
  const shells=parent.children.filter(mesh=>mesh.userData.servicePanel||mesh.name==='wheel-fender')
  const groups=['cover','bevel','gasket','seat'].map(name=>parent.children.filter(mesh=>mesh.name==='service-'+name))
  const ray=new Raycaster(new Vector3(),new Vector3(),0,.023)
  const read=(target,part,index)=>target.fromBufferAttribute(part.geometry.attributes.position,index).applyMatrix4(part.matrixWorld)
  const point=new Vector3(),end=new Vector3()
  const expected=report.low?0:car.id===48?2:1
  for(const parts of groups)assert.equal(parts.length,expected,`${car.name} service cover`)
  for(let door=0;door<expected;door++){
    const parts=groups.map(group=>group[door])
    const width=parts[0].geometry.userData.gridColumns
    const skin=parts[0],vertices=skin.geometry.attributes.position.count
    for(let sample=0;sample<vertices;sample+=3){
      read(point,skin,sample)
      ray.ray.direction.set(-Math.sign(point.x),0,0)
      ray.ray.origin.copy(point).addScaledVector(ray.ray.direction,-.008)
      const hit=ray.intersectObjects(shells,false)[0]
      assert.ok(hit&&hit.distance>.0082,`${car.name} cover skin ${sample} ${point.toArray()} ${hit?.distance}`)
      report.serviceSkin=(report.serviceSkin??0)+1
    }
    for(let index=0;index<width;index++){
      for(let layer=1;layer<parts.length;layer++){
        const last=parts[layer-1]
        read(point,last,last.geometry.attributes.position.count-width+index)
        read(end,parts[layer],index)
        assert.ok(point.distanceTo(end)<1e-6,`${car.name} cover ${layer} seam`)
        report.serviceSeams=(report.serviceSeams??0)+1
      }
      const seat=parts.at(-1)
      read(point,seat,seat.geometry.attributes.position.count-width+index)
      ray.ray.direction.set(-Math.sign(point.x),0,0)
      ray.ray.origin.copy(point).addScaledVector(ray.ray.direction,-.015)
      const hit=ray.intersectObjects(shells,false)[0]
      assert.ok(hit&&hit.distance<=.015,`${car.name} cover seat ${index} ${point.toArray()} ${hit?.distance}`)
      report.serviceMounts=(report.serviceMounts??0)+1
    }
  }
}

function ultraPod(parent,report,Vector3,Raycaster){
  const roots=parent.children.filter(mesh=>mesh.name==='ultra-roof')
  const pod=parent.children.find(mesh=>mesh.name==='ultra-pod')
  const crown=parent.children.find(mesh=>mesh.name==='ultra-crown')
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,.016)
  const inner=new Vector3(),outer=new Vector3()
  const read=(out,part,index)=>out.fromBufferAttribute(part.geometry.attributes.position,index).applyMatrix4(part.matrixWorld)
  const cols=pod.geometry.userData.gridColumns
  assert.equal(cols,crown.geometry.userData.gridColumns)
  for(let col=0;col<cols;col++){
    read(inner,pod,pod.geometry.attributes.position.count-cols+col)
    read(outer,crown,crown.geometry.attributes.position.count-cols+col)
    assert.ok(inner.distanceTo(outer)<1e-6,'SU7 sensor cap seam')
    read(ray.ray.origin,pod,col).y+=.012
    const hit=ray.intersectObjects(roots,false)[0]
    assert.ok(hit&&hit.distance<.012,`SU7 sensor base ${col} contact ${hit?.distance}`)
    report.ultraPodContacts=(report.ultraPodContacts??0)+1
  }
}

function shellSeams(group,name,count,report,metric,Vector3){
  const point=new Vector3(),other=new Vector3()
  const read=(out,part,index)=>out.fromBufferAttribute(part.geometry.attributes.position,index).applyMatrix4(part.matrixWorld)
  const width=part=>part.geometry.userData.gridColumns
  const size=part=>part.geometry.attributes.position.count
  const joint=(panel,index,wall,offset)=>{
    read(point,panel,index)
    read(other,wall,offset)
    assert.ok(point.distanceTo(other)<1e-6,`${wall.name} seam`)
    report[metric]=(report[metric]??0)+1
  }
  const [skins,tips,edges]=['skin','tip','edge'].map(key=>group.children.filter(part=>part.name===`${name}-${key}`))
  assert.deepEqual([skins.length,tips.length,edges.length],[count*2,count*2,count*2])
  for(const [index,skin] of skins.entries())for(const edge of [0,1]){
    const face=index%2,tip=tips[index-face+edge],rim=edges[index-face+edge]
    for(let row=0;row<size(skin)/width(skin);row++)joint(skin,row*width(skin)+edge*(width(skin)-1),tip,row*width(tip)+face*(width(tip)-1))
    for(let col=0;col<width(skin);col++)joint(skin,col+edge*(size(skin)-width(skin)),rim,col+face*(size(rim)-width(rim)))
  }
  return skins
}

function scoopFit(parent,car,report,Vector3,Raycaster){
  const parts=parent.children.filter(part=>part.name.startsWith('roof-scoop-'))
  const [screen,rims,jambs,ducts,returns]=['screen','rim','jamb','duct','return'].map(name=>parts.filter(part=>part.name==='roof-scoop-'+name))
  assert.deepEqual([screen.length,rims.length,jambs.length,ducts.length,returns.length],[1,2,2,2,2])
  const obstacles=parts.filter(part=>part!==screen[0])
  const cols=part=>part.geometry.userData.gridColumns
  const count=part=>part.geometry.attributes.position.count
  const vertex=(part,index)=>new Vector3().fromBufferAttribute(part.geometry.attributes.position,index).applyMatrix4(part.matrixWorld)
  const seam=(part,index,peer,offset)=>{
    assert.ok(vertex(part,index).distanceTo(vertex(peer,offset))<1e-6,`${car.name} ${part.name} gap`)
    report.ramSeams=(report.ramSeams??0)+1
  }
  const panel=screen[0]
  for(const edge of [0,1]){
    const rim=rims[edge],jamb=jambs[edge],duct=ducts[edge],wall=returns[edge]
    for(let col=0;col<cols(panel);col++){
      seam(duct,col,rim,count(rim)-cols(rim)+col)
      seam(panel,edge*(count(panel)-cols(panel))+col,duct,count(duct)-cols(duct)+col)
    }
    for(let row=0;row<count(panel)/cols(panel);row++){
      seam(wall,row*cols(wall),jamb,(row+1)*cols(jamb)-1)
      seam(panel,row*cols(panel)+edge*(cols(panel)-1),wall,(row+1)*cols(wall)-1)
    }
  }
  const ray=new Raycaster(new Vector3(),new Vector3(0,0,-1),0,.12)
  for(let row=1;row<count(panel)/cols(panel)-1;row++)for(let col=1;col<cols(panel)-1;col++){
    ray.ray.origin.copy(vertex(panel,row*cols(panel)+col))
    const hit=ray.intersectObjects(obstacles,false)[0]
    assert.ok(!hit,`${car.name} ram blockage ${hit?.object.name} at ${col}/${row}`)
    report.ramSightlines=(report.ramSightlines??0)+1
  }
}

function pivotWingFit(parent,car,report,Vector3,Raycaster){
  const {hinge,update}=parent.userData.activeWing
  const [,liner]=shellSeams(hinge,'pivot-foil',car.id===25?2:1,report,'pivotSeams',Vector3)
  if(car.id!==24)return
  const [base]=shellSeams(parent,'pivot-foil',1,report,'pivotSeams',Vector3)
  shellSeams(parent,'amg-spine',1,report,'amgSpineSeams',Vector3)
  const brackets=shellSeams(parent,'amg-bracket',2,report,'amgBracketSeams',Vector3)
  const deck=parent.children.filter(part=>part.name==='coach-deck')
  const probe=new Raycaster(new Vector3(),new Vector3(0,1,0),0,.022)
  for(const panel of brackets){
    const cols=panel.geometry.userData.gridColumns,positions=panel.geometry.attributes.position
    for(const edge of [0,1])for(let col=0;col<cols;col++){
      probe.ray.origin.fromBufferAttribute(positions,edge*(positions.count-cols)+col).applyMatrix4(panel.matrixWorld)
      const hit=probe.intersectObjects(edge?[base]:deck,false)[0]
      assert.ok(hit,`AMG ONE bracket ${edge}/${col}`)
      report.amgBracketContacts=(report.amgBracketContacts??0)+1
    }
  }
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,.2)
  const position=liner.geometry.attributes.position
  for(const trim of [0,.25,.5,.75,1]){
    update(trim)
    parent.updateMatrixWorld(true)
    let samples=0
    for(let vertex=0;vertex<position.count;vertex++){
      ray.ray.origin.fromBufferAttribute(position,vertex).applyMatrix4(liner.matrixWorld).y+=.05
      const hit=ray.intersectObject(base,false)[0]
      if(!hit)continue
      const gap=hit.distance-.05
      assert.ok(gap>.003,`AMG ONE foil clearance ${gap} at ${trim}`)
      report.amgSlotMm=Math.min(report.amgSlotMm??Infinity,Math.round(gap*1e4)/10)
      samples++
    }
    assert.ok(samples>position.count*.2,`AMG ONE foil overlap at ${trim}`)
    report.amgSlotSamples=(report.amgSlotSamples??0)+samples
  }
  update(0)
  parent.updateMatrixWorld(true)
}

function liftingWingFit(parent,car,report,Vector3,Raycaster){
  const {hinge,update}=parent.userData.activeWing
  const skins=shellSeams(hinge,'lift',1,report,'liftSeams',Vector3)
  const [shafts,sleeves,pins,seats]=['shaft','sleeve','pin','clevis'].map(name=>parent.getObjectsByProperty('name','lift-'+name))
  assert.deepEqual([shafts.length,sleeves.length,pins.length,seats.length],[2,2,2,4])
  const endpoint=(part,height)=>new Vector3(0,height,0).applyMatrix4(part.matrixWorld)
  const initial=shafts.map(shaft=>endpoint(shaft,-.5))
  const center=hinge.position.clone()
  const ray=new Raycaster(new Vector3(),new Vector3(0,1,0),0,.027)
  for(const [speed,trim,brake] of [[29,0,0],[34,.3,0],[39,.6,0],[55,1,0],[55,0,1],[0,0,0]]){
    update(trim,speed,brake)
    parent.updateMatrixWorld(true)
    for(const [index,shaft] of shafts.entries()){
      const base=endpoint(shaft,-.5),top=endpoint(shaft,.5)
      const joint=pins[index].geometry.boundingBox.getCenter(new Vector3()).applyMatrix4(pins[index].matrixWorld)
      const sleeve=sleeves[index]
      assert.ok(base.distanceTo(initial[index])<1e-6,`${car.name} lift base`)
      assert.ok(joint.distanceTo(top)<.0015,`${car.name} lift pin ${speed} ${joint.distanceTo(top)}`)
      assert.ok(endpoint(sleeve,-.036).distanceTo(base)<1e-6,`${car.name} sleeve foot`)
      assert.ok(Math.abs(sleeve.quaternion.dot(shaft.quaternion))>.999999,`${car.name} sleeve tilt`)
      assert.ok(base.distanceTo(top)>.075,`${car.name} lift shaft overlap`)
      ray.ray.origin.copy(top)
      ray.ray.direction.set(0,1,0).applyQuaternion(hinge.quaternion)
      assert.ok(ray.intersectObject(skins[1],false).length,`${car.name} lift mount`)
      report.liftMounts=(report.liftMounts??0)+1
    }
    if(speed===55)assert.ok(hinge.position.y>center.y+.08,`${car.name} lift travel`)
  }
  assert.ok(hinge.position.equals(center)&&hinge.rotation.x===0,`${car.name} lift reset`)
}

function jeskoFins(parent,report,Vector3,Raycaster){
  const skins=shellSeams(parent,'jesko-fin',2,report,'jeskoFinSeams',Vector3)
  const mount=parent.children.filter(part=>part.name==='coach-deck')
  const ray=new Raycaster(new Vector3(),new Vector3(0,1,0),0,.018)
  for(const skin of skins){
    const width=skin.geometry.userData.gridColumns
    const positions=skin.geometry.attributes.position
    for(let vertex=0;vertex<width;vertex++){
      ray.ray.origin.fromBufferAttribute(positions,vertex).applyMatrix4(skin.matrixWorld)
      assert.ok(ray.intersectObjects(mount,false)[0],`Jesko dorsal fin root ${vertex}`)
      report.jeskoFinMounts=(report.jeskoFinMounts??0)+1
    }
  }
}

function tailVanes(parent,car,report,Vector3,Raycaster){
  const skins=shellSeams(parent,'tail-vane',tailVaneCounts[car.id],report,'tailVaneSeams',Vector3)
  const mounts=parent.children.filter(part=>part.name==='tail-vane-bed')
  const ray=new Raycaster(new Vector3(),new Vector3(0,0,1),0,.034)
  for(const [index,skin] of skins.entries()){
    const width=skin.geometry.userData.gridColumns
    const positions=skin.geometry.attributes.position
    for(let vertex=0;vertex<positions.count;vertex+=width){
      ray.ray.origin.fromBufferAttribute(positions,vertex).applyMatrix4(skin.matrixWorld)
      const hit=ray.intersectObjects(mounts,false)[0]
      assert.ok(hit,`${car.name} tail vane ${index} detached at ${vertex/width}`)
      report.tailVaneMounts=(report.tailVaneMounts??0)+1
    }
  }
}

function activeTray(parent,report,Vector3,Raycaster){
  const {hinge,update}=parent.userData.activeWing
  const point=new Vector3()
  const read=(out,part,index)=>out.fromBufferAttribute(part.geometry.attributes.position,index).applyMatrix4(part.matrixWorld)
  const width=part=>part.geometry.userData.gridColumns
  const size=part=>part.geometry.attributes.position.count
  const shell=(group,name,count)=>shellSeams(group,'ultra-'+name,count,report,'ultraSeams',Vector3)
  const [roof,base]=shell(hinge,'ramp',1)
  const vanes=shell(hinge,'moving-vane',4)
  shell(parent,'fixed-vane',4)
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,.022)
  const watch=size(roof)-Math.ceil(width(roof)/2)
  const initial=read(point,roof,watch).y
  let previous=initial
  for(const lift of [.25,.5,.75,1,0]){
    update(lift)
    parent.updateMatrixWorld(true)
    const height=read(point,roof,watch).y
    assert.ok(lift?height<previous-.007:Math.abs(height-initial)<1e-6,'SU7 ramp movement')
    previous=height
    for(let index=0;index<size(base);index++)assert.ok(read(point,base,index).y>.08,'SU7 active tray clearance')
    for(const vane of vanes)for(let col=1;col<width(vane)-1;col++){
      read(ray.ray.origin,vane,col).y+=.012
      const hit=ray.intersectObject(roof,false)[0]
      assert.ok(hit&&Math.abs(hit.distance-.012)<.001,'SU7 active vane attachment')
      report.ultraRoots=(report.ultraRoots??0)+1
    }
  }
}

function hatchSpoiler(parent,car,report,Vector3,Raycaster){
  const parts=key=>parent.children.filter(mesh=>mesh.name==='hatch-'+key)
  const [tops,liners,edges,tips,roofs,seats,stops,lenses]=['spoiler','liner','edge','tip','roof','brake-seat','stop','stop-lens'].map(parts)
  assert.deepEqual([tops.length,liners.length,edges.length,tips.length,roofs.length,seats.length,stops.length,lenses.length],[1,1,2,2,2,1,1,report.low?0:1])
  const point=new Vector3(),joint=new Vector3(),ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,.05)
  const read=(target,mesh,index)=>target.fromBufferAttribute(mesh.geometry.attributes.position,index).applyMatrix4(mesh.matrixWorld)
  const cols=tops[0].geometry.userData.gridColumns,rows=tops[0].geometry.attributes.position.count/cols
  for(const [top,surface] of [liners[0],tops[0]].entries())for(const end of [0,1]){
    for(const [edge,part] of [edges[end],tips[end]].entries()){
      const span=part.geometry.userData.gridColumns
      assert.equal(span,edge?rows:cols)
      for(let index=0;index<span;index++){
        read(point,surface,edge?index*cols+end*(cols-1):end*(rows-1)*cols+index)
        read(joint,part,top*(part.geometry.attributes.position.count-span)+index)
        assert.ok(point.distanceTo(joint)<1e-6,`${car.name} spoiler edge ${edge}/${index}`)
        report.hatchSeams=(report.hatchSeams??0)+1
      }
    }
  }
  for(let index=1;index<cols-1;index++){
    read(ray.ray.origin,tops[0],index)
    read(point,liners[0],index)
    const hit=ray.intersectObjects(roofs,false)[0]
    assert.ok(hit&&hit.point.y>point.y,`${car.name} spoiler mount ${index} ${hit?.point.y-point.y}`)
    report.hatchRoots=(report.hatchRoots??0)+1
  }
  ray.ray.direction.set(0,0,-1)
  const stop=stops[0],vertices=stop.geometry.attributes.position
  for(let vertex=0;vertex<vertices.count;vertex++){
    read(ray.ray.origin,stop,vertex).z+=.025
    const seat=ray.intersectObjects(seats,false)[0],lens=ray.intersectObjects(lenses,false)[0]
    assert.ok(seat&&seat.distance<.04,`${car.name} high mounted stop bracket ${vertex}`)
    if(!report.low)assert.ok(lens&&lens.distance<.025,`${car.name} high mounted stop cover ${vertex}/${lens?.distance}`)
    report.hatchLightSamples=(report.hatchLightSamples??0)+1
  }
}

function compactLampElbows(parent,car,report,Vector3){
  const point=new Vector3(),joint=new Vector3(),sample=new Vector3()
  const pair=name=>{
    const meshes=parent.children.filter(mesh=>mesh.name==='compact-'+name)
    assert.equal(meshes.length,2,`${car.name} ${name}`)
    return meshes
  }
  const center=(target,mesh,last)=>{
    const steps=mesh.geometry.parameters.radialSegments,vertices=mesh.geometry.attributes.position
    const offset=last?vertices.count-steps-1:0
    target.set(0,0,0)
    for(let step=0;step<steps;step++)target.add(sample.fromBufferAttribute(vertices,offset+step))
    return target.divideScalar(steps).applyMatrix4(mesh.matrixWorld)
  }
  for(const layer of report.low?['lamp','guide']:['lamp','guide','lens']){
    const sides=pair('side-'+layer),rears=pair(layer==='lens'?'tail-lens':'rear-'+layer)
    for(const [index,elbow] of pair('elbow-'+layer).entries()){
      for(const [face,mesh] of [sides[index],rears[index]].entries()){
        if(layer==='guide'){
          const gap=center(point,elbow,face).distanceTo(center(joint,mesh,true))
          assert.ok(gap<.0001,`${car.name} light guide ${index}/${face} gap ${gap}`)
          report.compactGuideJoints=(report.compactGuideJoints??0)+1
          continue
        }
        const edge=elbow.geometry.userData.gridColumns,rows=elbow.geometry.attributes.position.count/edge
        const cols=mesh.geometry.userData.gridColumns
        assert.equal(rows,mesh.geometry.attributes.position.count/cols)
        for(let row=0;row<rows;row++){
          point.fromBufferAttribute(elbow.geometry.attributes.position,row*edge+face*(edge-1)).applyMatrix4(elbow.matrixWorld)
          joint.fromBufferAttribute(mesh.geometry.attributes.position,(row+1)*cols-1).applyMatrix4(mesh.matrixWorld)
          assert.ok(point.distanceTo(joint)<1e-6,`${car.name} ${layer} elbow ${index}/${face}/${row}`)
          report.compactLampJoints=(report.compactLampJoints??0)+1
        }
      }
    }
  }
}

function coveredHeadlamps(parent,car,report,Vector3,Raycaster){
  const meshes=name=>parent.children.filter(mesh=>mesh.name==='covered-'+name)
  const beds=meshes('head-bed'),covers=meshes('head-cover'),barrels=meshes('head-barrel')
  const pairs=car.id===30?4:2
  assert.deepEqual([beds.length,covers.length,barrels.length],[pairs,pairs,[34,58].includes(car.id)?2:4])
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,.4)
  if(car.type==='C'){
    const screws=parent.children.filter(mesh=>mesh.name==='lamp-screw')
    const washers=parent.children.filter(mesh=>mesh.name==='lamp-washer')
    assert.equal(screws.length,report.low?0:[12,20,22][car.id-12])
    assert.equal(washers.length,screws.length)
    const positions=new Set()
    for(const [index,screw] of screws.entries()){
      const support=washers[index]
      const read=vertex=>new Vector3().fromBufferAttribute(support.geometry.attributes.position,vertex).applyMatrix4(support.matrixWorld)
      const origin=read(0).lerp(read(12),.5)
      positions.add(origin.toArray().map(value=>Math.round(value*1000)).join(','))
      const east=read(6).sub(read(18)).normalize(),up=read(12).sub(read(0)).normalize()
      ray.ray.direction.crossVectors(up,east).normalize()
      for(const lateral of [0,-.002,.002]){
        ray.ray.origin.copy(origin).addScaledVector(east,.00031).addScaledVector(up,lateral).addScaledVector(ray.ray.direction,-.007)
        const hit=ray.intersectObjects([screw,support,...covers],false)[0]
        assert.equal(hit?.object.name,lateral?'lamp-screw':'lamp-washer',`${car.name} blocked lamp screw ${index}`)
        report.lampScrewSamples=(report.lampScrewSamples??0)+1
      }
    }
    assert.equal(positions.size,screws.length,`${car.name} coincident lamp screws`)
    ray.ray.direction.set(0,-1,0)
  }
  let margin=Infinity,depth=Infinity,miss=0,count=0
  const daylight=meshes('daylight'),markers=meshes('marker')
  if(car.id===34){
    // Six rows of three LEDs plus the two-cell lower row in each pod.
    for(const side of [-1,1])assert.equal(daylight.filter(mesh=>Math.sign(new Vector3().fromBufferAttribute(mesh.geometry.attributes.position,0).applyMatrix4(mesh.matrixWorld).x)===side).length,20)
    assert.equal(parent.children.filter(mesh=>mesh.name==='ferrari458-led-reflector').length,14)
  }
  assert.equal(daylight.length,car.id===34?40:car.id===58?2:0)
  assert.equal(markers.length,car.id===30?4:car.id===38?report.low?2:6:0)
  for(const mesh of [...meshes('optic'),...daylight,...markers]){
    const position=mesh.geometry.attributes.position
    for(let index=0;index<position.count;index++){
      ray.ray.origin.fromBufferAttribute(position,index).applyMatrix4(mesh.matrixWorld).y+=.2
      const cover=ray.intersectObjects(covers,false)[0],bed=ray.intersectObjects(beds,false)[0]
      if(!cover||!bed){miss++;continue}
      count++
      margin=Math.min(margin,.2-cover.distance)
      depth=Math.min(depth,bed.distance-.2)
    }
  }
  assert.ok(count>0&&miss===0&&margin>.002&&depth>.001,`${car.name} optic clearance ${margin} / ${depth} outside ${miss} of ${count+miss}`)
  if(car.id===38){
    const seals=parent.children.filter(mesh=>mesh.name==='nsxr-head-seal')
    assert.equal(seals.length,8)
    const vertex=new Vector3()
    for(const seal of seals){
      const strip=seal.geometry.attributes.position,segments=seal.geometry.parameters.radialSegments
      for(let step=0;step<strip.count;step+=segments+1){
        ray.ray.origin.set(0,0,0)
        for(let corner=0;corner<segments;corner++)ray.ray.origin.add(vertex.fromBufferAttribute(strip,step+corner))
        ray.ray.origin.divideScalar(segments).applyMatrix4(seal.matrixWorld).y+=.02
        const contact=ray.intersectObjects(beds,false)[0]
        assert.ok(contact&&Math.abs(contact.distance-.02)<.0035,`${car.name} head gasket seat ${contact?.distance}`)
        report.headSealSamples=(report.headSealSamples??0)+1
      }
    }
  }
  for(const barrel of barrels){
    const position=barrel.geometry.attributes.position,columns=barrel.geometry.index.array[2]-1
    for(let index=0;index<columns;index++){
      ray.ray.origin.fromBufferAttribute(position,index).applyMatrix4(barrel.matrixWorld)
      const bottom=new Vector3().fromBufferAttribute(position,position.count-columns+index).applyMatrix4(barrel.matrixWorld)
      const bed=ray.intersectObjects(beds,false)[0]
      assert.ok(bed&&bed.point.y>=bottom.y,`${car.name} reflector wall contact`)
      report.coveredHeadJoints=(report.coveredHeadJoints??0)+1
    }
  }
  report.coveredHeadSamples=(report.coveredHeadSamples??0)+count
  report.coveredHeadGapMm=Math.min(report.coveredHeadGapMm??Infinity,Math.round(margin*10000)/10)
  report.coveredBedGapMm=Math.min(report.coveredBedGapMm??Infinity,Math.round(depth*10000)/10)
}

function balanceFoil(parent,report,Vector3,Raycaster){
  const {hinge,update}=parent.userData.activeWing
  const pocket=parent.children.find(mesh=>mesh.name==='f1-pocket')
  const lower=hinge.children.find(mesh=>mesh.name==='f1-underside')
  const position=lower.geometry.attributes.position,cols=lower.geometry.index.array[2]-1
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,.2)
  let minimum=Infinity,previous=-1
  for(let step=0;step<=12;step++){
    update(0,55,.34+.43*step/12)
    parent.updateMatrixWorld(true)
    const pitch=-hinge.rotation.x
    assert.ok(pitch>previous,'F1 foil progression')
    previous=pitch
    for(let index=0;index<position.count;index++){
      if(index%cols===0||index%cols===cols-1)continue
      ray.ray.origin.fromBufferAttribute(position,index).applyMatrix4(lower.matrixWorld)
      ray.ray.origin.y+=.02
      const hit=ray.intersectObject(pocket,false)[0]
      assert.ok(hit,`F1 foil ${step}/${index} outside pocket`)
      minimum=Math.min(minimum,hit.distance-.02)
      report.foilSamples=(report.foilSamples??0)+1
    }
  }
  assert.ok(minimum>.001,`F1 foil clearance ${minimum}`)
  report.foilGapMm=Math.round(minimum*10000)/10
  update(0,0,0)
  parent.updateMatrixWorld(true)
}

function bonnetDetails(parent,car,report,{Group,PlaneGeometry,Vector3,Raycaster},bonnetTools){
  const [plates,shells,pins,levers]=['plate','shell','pin','lever'].map(name=>parent.children.filter(mesh=>mesh.name==='hood-catch-'+name))
  const classic=car.type==='C',count=report.low||classic?0:car.type==='G'?4:2,vintage=car.id>=41
  assert.deepEqual([plates.length,shells.length,pins.length,levers.length],[count,count,vintage?count:0,vintage?0:count])
  if(report.low)return
  const {coachTools,gtBonnet,rallyBonnet,rallyColors,classicLouvers,fitOverhang,material}=bonnetTools
  const hood=new Group(),tools=coachTools({parent:hood})
  const {nose,cap,fixed,forward}=parent.userData.bonnet
  const params={car,id:car.id,axle:car.base/2,silver:material(),black:material(),paint:material(),...(car.type==='R'?rallyColors(car.id):{steelBlue:material()})}
  const panels=parent.children.filter(mesh=>mesh.name==='coach-deck')
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,.12)
  const joint=new Vector3(),external=new Vector3()
  const read=(point,mesh,index)=>point.fromBufferAttribute(mesh.geometry.attributes.position,index).applyMatrix4(mesh.matrixWorld)
  const topName=(classic?'classic':car.type==='G'?'gt':'rally')+'-louver-top'
  const tops=parent.children.filter(mesh=>mesh.name===topName)
  let cursor=0,blade=0
  for(const side of [-1,1]){
    const patches=[]
    const grid=(material,columns,rows,point)=>{
      const patch={columns,rows,point,userData:{}}
      patches.push(patch)
      return patch
    }
    const decorate=classic?classicLouvers:car.type==='G'?gtBonnet:rallyBonnet
    decorate({...tools,nose,cap,grid},{...params,side},side)
    for(const {name,columns,rows,point} of patches){
      if(name!=='hood-catch-plate'&&name!==topName)continue
      const geometry=new PlaneGeometry(1,1,columns,rows),position=geometry.attributes.position
      for(let row=0;row<=rows;row++)for(let col=0;col<=columns;col++){
        position.setXYZ(row*(columns+1)+col,...point(col/columns,side>0?1-row/rows:row/rows))
      }
      fitOverhang([geometry],fixed,forward)
      const plate=name===topName?tops[blade++]:plates[cursor++]
      const counter=name===topName?'louverViewJoints':'catchViewJoints'
      for(let row=0;row<=rows;row++)for(let col=0;col<=columns;col++){
        read(external,plate,(side>0?rows-row:row)*(columns+1)+col)
        joint.fromBufferAttribute(position,row*(columns+1)+col)
        assert.ok(external.distanceTo(joint)<1e-6,`${car.name} ${name} mismatch`)
        report[counter]=(report[counter]??0)+1
      }
    }
  }
  assert.equal(cursor,count)
  assert.equal(blade,tops.length)
  const solids=parent.children.filter(mesh=>mesh.isMesh&&!mesh.material.transparent)
  for(const [index,plate] of plates.entries()){
    const shell=shells[index],columns=shell.geometry.index.array[2]-1
    for(let col=0;col<columns;col++){
      read(ray.ray.origin,plate,plate.geometry.attributes.position.count-columns+col)
      read(joint,shell,col)
      assert.ok(ray.ray.origin.distanceTo(joint)<1e-6,`${car.name} hood catch seam`)
      read(joint,shell,shell.geometry.attributes.position.count-columns+col)
      ray.ray.origin.copy(joint).y+=.05
      const hit=ray.intersectObjects(panels,false)[0]
      assert.ok(hit&&hit.point.y>=joint.y,`${car.name} hood catch ${index} base ${col} gap ${joint.y-hit?.point.y}`)
      report.catchEdges=(report.catchEdges??0)+1
    }
    read(ray.ray.origin,plate,0).y+=.09
    ray.ray.origin.x+=.001
    const hit=ray.intersectObjects(solids,false)[0]
    assert.ok(hit?.object===(vintage?pins[index]:levers[index]),`${car.name} hood clip ${index} hidden by ${hit?.object.name}`)
    report.catchSightlines=(report.catchSightlines??0)+1
  }
}

function towingEyes(parent,car,report,Vector3,Raycaster){
  const [bases,caps,loops]=['tow-base','tow-cap','tow-eye'].map(name=>parent.children.filter(mesh=>mesh.name===name))
  for(const group of [bases,caps,loops])assert.equal(group.length,report.low?0:2)
  const solids=parent.children.filter(mesh=>mesh.isMesh&&!mesh.material.transparent)
  const ray=new Raycaster(new Vector3(),new Vector3(),0,.15),joint=new Vector3()
  const read=(point,mesh,index)=>point.fromBufferAttribute(mesh.geometry.attributes.position,index).applyMatrix4(mesh.matrixWorld)
  for(const [index,base] of bases.entries()){
    const panel=parent.children.find(mesh=>mesh.userData[index?'rearPanel':'frontPanel'])
    const cap=caps[index],columns=base.geometry.index.array[2]-1
    const top=cap.geometry.attributes.position.count-columns,foot=base.geometry.attributes.position.count-columns
    ray.ray.direction.set(0,0,index?-1:1)
    for(let col=0;col<columns;col++){
      read(ray.ray.origin,base,col)
      read(joint,cap,top+col)
      assert.ok(joint.distanceTo(ray.ray.origin)<1e-6,`${car.name} towing eye seam`)
      read(joint,base,foot+col)
      const hit=ray.intersectObject(panel,false)[0]
      assert.ok(hit&&hit.distance<ray.ray.origin.distanceTo(joint),`${car.name} towing eye ${index} base ${col} gap ${hit?.distance}`)
      report.towJoints=(report.towJoints??0)+1
    }
    const loop=loops[index]
    const ring=loop.geometry.parameters.radialSegments,newPoint=new Vector3()
    let visible=0
    for(let sample=3;sample<=37;sample++){
      const first=sample*(ring+1)
      read(ray.ray.origin,loop,first)
      read(newPoint,loop,first+ring/2)
      ray.ray.origin.lerp(newPoint,.5).addScaledVector(ray.ray.direction,-.13)
      if(ray.intersectObjects(solids,false)[0]?.object===loop)visible++
    }
    assert.ok(visible>=32,`${car.name} tow eye ${index} visibility ${visible}/35`)
    report.towSightlines=(report.towSightlines??0)+visible
  }
}

function gtSideSkirts(parent,car,report,Vector3,Raycaster){
  const [skins,returns,caps,panels]=['skirt','return','cap','panel'].map(name=>parent.children.filter(mesh=>mesh.name==='gt-side-'+name))
  assert.deepEqual([skins.length,returns.length,caps.length,panels.length],[2,4,4,2])
  const ray=new Raycaster(new Vector3(),new Vector3(),0,.08),first=new Vector3(),second=new Vector3()
  const read=(target,mesh,index)=>target.fromBufferAttribute(mesh.geometry.attributes.position,index).applyMatrix4(mesh.matrixWorld)
  const stride=mesh=>mesh.geometry.index.array[2]-1
  const last=mesh=>mesh.geometry.attributes.position.count-stride(mesh)
  const seam=(left,start,right,end)=>{
    read(first,left,start)
    read(second,right,end)
    assert.ok(first.distanceTo(second)<1e-6,`${car.name} skirt seam ${left.name}/${right.name}`)
    report.skirtJoints=(report.skirtJoints??0)+1
  }
  const anchor=(mesh,index)=>{
    read(first,mesh,index)
    ray.ray.direction.set(-Math.sign(first.x),0,0)
    ray.ray.origin.copy(first).addScaledVector(ray.ray.direction,-.05)
    const hit=ray.intersectObjects(panels,false)[0]
    assert.ok(hit&&hit.distance<=.05,`${car.name} ${mesh.name} skirt root ${index} gap ${hit?.distance} at ${first.toArray()}`)
    report.skirtRoots=(report.skirtRoots??0)+1
  }
  for(const [side,skin] of skins.entries())for(const edge of [0,1]){
    const sheet=returns[side*2+edge],cap=caps[side*2+edge]
    for(let col=0;col<stride(skin);col++){
      seam(skin,edge*last(skin)+col,sheet,col)
      anchor(sheet,last(sheet)+col)
    }
    for(let row=0;row*stride(skin)<=last(skin);row++){
      seam(skin,row*stride(skin)+edge*(stride(skin)-1),cap,row*stride(cap))
      anchor(cap,(row+1)*stride(cap)-1)
    }
  }
}

function gtSidePipes(parent,car,report,Vector3,Raycaster){
  const parts=name=>parent.children.filter(mesh=>mesh.name===name)
  const panels=parts('gt-side-panel')
  const sequence=['flange','guard','neck','rim','throat','bore'].map(name=>parts('outlet-'+name))
  assert.equal(panels.length,2)
  assert.equal(parts('outlet-rivet').length,report.low?0:16)
  for(const group of sequence)assert.equal(group.length,2)
  const ray=new Raycaster(new Vector3(),new Vector3(),0,.1)
  const first=new Vector3(),second=new Vector3()
  const read=(point,mesh,index)=>point.fromBufferAttribute(mesh.geometry.attributes.position,index).applyMatrix4(mesh.matrixWorld)
  const solids=parent.children.filter(mesh=>mesh.isMesh&&!mesh.material.transparent)
  for(const side of [0,1]){
    const pieces=sequence.map(group=>group[side]),columns=pieces[0].geometry.index.array[2]-1
    const offset=(piece,end)=>end?piece.geometry.attributes.position.count-columns:0
    for(let col=0;col<columns;col++){
      for(let layer=1;layer<pieces.length;layer++){
        const left=pieces[layer-1],right=pieces[layer]
        read(first,left,col+offset(left,layer>=3))
        read(second,right,col+offset(right,layer===1||layer===5))
        assert.ok(first.distanceTo(second)<1e-6,`${car.name} exhaust seam ${layer}/${col}`)
        report.sidePipeSeams=(report.sidePipeSeams??0)+1
      }
      read(first,pieces[0],col+offset(pieces[0],true))
      ray.ray.direction.set(-Math.sign(first.x),0,0)
      ray.ray.origin.copy(first).addScaledVector(ray.ray.direction,-.05)
      const hit=ray.intersectObjects(panels,false)[0]
      assert.ok(hit&&hit.distance<=.05,`${car.name} side exhaust flange ${col} gap ${hit?.distance}`)
      report.sidePipeRoots=(report.sidePipeRoots??0)+1
      const bore=pieces.at(-1)
      read(first,bore,0)
      read(second,bore,offset(bore,true)+col)
      for(const radius of [.33,.67,.91]){
        ray.ray.origin.lerpVectors(first,second,radius).addScaledVector(ray.ray.direction,-.077)
        const visible=ray.intersectObjects(solids,false)[0]
        assert.equal(visible?.object===bore,true,`${car.name} outlet edge ${col}/${radius} blocked by ${visible?.object.name}`)
        report.sidePipeSightlines=(report.sidePipeSightlines??0)+1
      }
    }
  }
}

const sleevedPipes={12:2,13:2,14:4,15:2,18:2,19:2,21:2,24:3,25:3,27:4,28:4,30:4,31:4,34:3,36:4,37:2,38:2,39:2,40:1,41:1,42:1,43:1,44:4,45:2,46:4,52:4,53:2,54:4,55:3,56:2,57:2,58:1,59:1}

function outletSleeves(parent,car,report,Vector3,Raycaster){
  const parts=name=>parent.children.filter(mesh=>mesh.name===name)
  const panel=parent.children.find(mesh=>mesh.userData.rearPanel),shells=parts('outlet-shell'),sleeves=parts('outlet-sleeve')
  const bores=parts('outlet-bore'),solids=parent.children.filter(mesh=>mesh.isMesh&&!mesh.material.transparent)
  const count=sleevedPipes[car.id]
  assert.equal(shells.length,count)
  assert.equal(sleeves.length,count)
  assert.equal(bores.length,count)
  assert.equal(parts('outlet-band').length,report.low?0:count)
  const welds=parts('outlet-weld')
  assert.equal(welds.length,car.type==='C'&&!report.low?count:0)
  const ray=new Raycaster(new Vector3(),new Vector3(0,0,-1),0,.25)
  const start=new Vector3(),end=new Vector3(),adjacent=new Vector3()
  const read=(point,mesh,index)=>point.fromBufferAttribute(mesh.geometry.attributes.position,index).applyMatrix4(mesh.matrixWorld)
  for(const [index,sleeve] of sleeves.entries()){
    const columns=sleeve.geometry.index.array[2]-1,last=sleeve.geometry.attributes.position.count-columns
    const weld=welds[index]
    if(weld){
      const stride=weld.geometry.userData.gridColumns
      const center=new Vector3().fromBufferAttribute(bores[index].geometry.attributes.position,0).applyMatrix4(bores[index].matrixWorld)
      const probe=new Raycaster(new Vector3(),new Vector3(),0,.012)
      for(let col=0;col<stride;col++)for(const row of [0,3,7]){
        read(start,weld,row*stride+col)
        probe.ray.direction.subVectors(center,start).setZ(0).normalize()
        probe.ray.origin.copy(start).addScaledVector(probe.ray.direction,-.006)
        const sample=probe.intersectObject(shells[index],false)[0]?.distance
        assert.ok(row===3?sample>.006:sample<.006,`${car.name} weld ${index} ${row} ${col}`)
        report.weldSamples=(report.weldSamples??0)+1
      }
    }
    for(let col=0;col<columns;col++){
      read(start,shells[index],col)
      read(end,sleeve,col)
      assert.ok(start.distanceTo(end)<1e-6,`${car.name} exhaust sleeve seam`)
      read(end,sleeve,last+col)
      ray.ray.origin.copy(start).z+=.1
      ray.far=ray.ray.origin.z-end.z+.0001
      const hit=ray.intersectObject(panel,false)[0]
      assert.ok(hit&&hit.point.z>=end.z,`${car.name} exhaust ${index}/${col} gap ${end.z-hit?.point.z}`)
      report.sleeveJoints=(report.sleeveJoints??0)+1
      if(col%3)continue
      const bore=bores[index]
      ray.far=.25
      read(start,bore,0)
      const lip=bore.geometry.attributes.position.count-columns
      read(end,bore,lip+col)
      read(adjacent,bore,lip+(col===columns-1?col-1:col+1))
      end.lerp(adjacent,.5)
      for(const radius of [.33,.67,.91]){
        ray.ray.origin.lerpVectors(start,end,radius).z+=.18
        const visible=ray.intersectObjects(solids,false)[0]
        assert.ok(visible?.object===bore,`${car.name} tailpipe ${index} ${col}/${radius} blocked by ${visible?.object.name||visible?.object.geometry.type} at ${visible?.point.toArray()} from ${ray.ray.origin.toArray()}`)
        report.sleeveSightlines=(report.sleeveSightlines??0)+1
      }
    }
  }
}

function plateFitting(parent,car,report,Vector3,Raycaster){
  const panel=parent.children.find(mesh=>mesh.userData.platePanel)
  const plate=parent.children.find(mesh=>mesh.name==='plate-front')
  const walls=parent.children.filter(mesh=>mesh.name==='plate-wall')
  assert.ok(panel&&plate&&walls.length===4,`${car.name} plate assembly`)
  if(!report.low){
    const strokes=parent.children.filter(mesh=>mesh.material?.name==='plate-enamel')
    const count=new Set(strokes.map(mesh=>Math.sign(mesh.geometry.attributes.position.getZ(0)))).size
    assert.equal(count,[36,37,38,39].includes(car.id)?2:1,`${car.name} plate letters`)
    assert.ok(strokes.every(mesh=>mesh.material.userData.panelFollower&&mesh.material.emissive.getHex()===0))
    report.inscriptions=(report.inscriptions??0)+count
  }
  const ray=new Raycaster(new Vector3(),new Vector3(0,0,-1),0,.4)
  const stride=mesh=>mesh.geometry.index.array[2]-1
  const point=new Vector3(),joint=new Vector3()
  const read=(out,mesh,index)=>out.fromBufferAttribute(mesh.geometry.attributes.position,index).applyMatrix4(mesh.matrixWorld)
  const cols=stride(plate),rows=plate.geometry.attributes.position.count/cols
  for(const edge of [0,1])for(const vertical of [false,true]){
    const wall=walls[2*edge+Number(vertical)],offset=vertical?1:cols
    for(let index=0;index<(vertical?rows:cols);index++){
      const start=vertical?index*2:index
      read(point,plate,vertical?index*cols+(cols-1)*edge:index+(rows-1)*cols*edge)
      read(joint,wall,start)
      assert.ok(point.distanceTo(joint)<1e-6,`${car.name} plate seam`)
      read(joint,wall,start+offset)
      ray.ray.origin.copy(point)
      const hit=ray.intersectObject(panel,false)[0]
      assert.ok(hit&&hit.distance>.003&&hit.point.z>=joint.z,`${car.name} plate ${index} gap ${joint.z-hit?.point.z}`)
      report.plateJoints=(report.plateJoints??0)+1
    }
  }
  report.plates=(report.plates??0)+1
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
  assert.deepEqual([covers.length,cheeks.length,lips.length,walls.length,screens.length,ribs.length],[1,2,4,4,1,report.low||car.type==='C'?0:car.id===19?1:car.id===40?2:3])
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

function wingPlates(parent,car,report,Vector3){
  const group={G:'gt',R:'rally',P:'prototype'}[car.type]
  const [inside,outside,lips,caps]=['','-skin','-lip','-cap'].map(label=>parent.children.filter(mesh=>mesh.name===group+'-endplate'+label))
  const wings=[9,43].includes(car.id)?0:2,skins=report.low?0:wings
  assert.deepEqual([inside.length,outside.length,lips.length,caps.length],[wings,skins,skins*2,skins*2])
  const first=new Vector3(),second=new Vector3(),stride=mesh=>mesh.geometry.index.array[2]-1
  const last=mesh=>mesh.geometry.attributes.position.count-stride(mesh)
  const read=(target,mesh,index)=>target.fromBufferAttribute(mesh.geometry.attributes.position,index).applyMatrix4(mesh.matrixWorld)
  const seam=(left,start,right,end)=>{
    read(first,left,start)
    read(second,right,end)
    assert.ok(first.distanceTo(second)<1e-6,`${car.name} endplate seam ${left.name}/${right.name}`)
    report.endplateJoints=(report.endplateJoints??0)+1
  }
  for(const [index,skin] of outside.entries()){
    for(let vertex=0;vertex<skin.geometry.attributes.position.count;vertex++){
      read(first,inside[index],vertex)
      read(second,skin,vertex)
      const width=Math.abs(second.x)-Math.abs(first.x)
      assert.ok(width>.0049&&width<.0071,`${car.name} endplate thickness ${width}`)
      report.endplateGauges=(report.endplateGauges??0)+1
    }
    for(const edge of [0,1]){
      const lip=lips[index*2+edge],cap=caps[index*2+edge]
      for(const [layer,face] of [inside[index],skin].entries()){
        for(let col=0;col<stride(face);col++)seam(face,last(face)*edge+col,lip,last(lip)*layer+col)
        for(let row=0;row*stride(face)<=last(face);row++)seam(face,row*stride(face)+edge*(stride(face)-1),cap,row*stride(cap)+layer*(stride(cap)-1))
      }
      for(const corner of [0,1]){
        const closure=caps[index*2+corner]
        for(let row=0;row<stride(closure);row++)seam(lip,row*stride(lip)+corner*(stride(lip)-1),closure,edge*last(closure)+row)
      }
    }
  }
}

function coolingFan(parent,report,Vector3){
  const fan=parent.userData.coolingFan
  assert.equal(Boolean(fan),!report.low)
  const parts=name=>(fan?.rotor??parent).children.filter(mesh=>mesh.name==='fan-'+name)
  const [faces,bottoms,walls,tips,hubs]=['blade','bottom','wall','tip','hub'].map(parts)
  assert.deepEqual([faces.length,bottoms.length,walls.length,tips.length,hubs.length],report.low?[19,0,0,0,1]:[19,19,38,38,1])
  if(report.low)return
  const {rotor,update}=fan,first=new Vector3(),second=new Vector3()
  const stride=mesh=>mesh.geometry.index.array[2]-1
  const last=mesh=>mesh.geometry.attributes.position.count-stride(mesh)
  const read=(target,mesh,index)=>target.fromBufferAttribute(mesh.geometry.attributes.position,index).applyMatrix4(mesh.matrixWorld)
  const seam=(left,start,right,end)=>{
    read(first,left,start)
    read(second,right,end)
    assert.ok(first.distanceTo(second)<1e-6,'917 K fan blade seam')
    report.fanJoints=(report.fanJoints??0)+1
  }
  for(const [index,face] of faces.entries())for(const [layer,panel] of [face,bottoms[index]].entries()){
    for(const edge of [0,1]){
      const tip=tips[2*index+edge],wall=walls[2*index+edge]
      for(let col=0;col<stride(panel);col++)seam(panel,last(panel)*edge+col,tip,last(tip)*layer+col)
      for(let row=0;row*stride(panel)<=last(panel);row++)seam(panel,row*stride(panel)+edge*(stride(panel)-1),wall,row*stride(wall)+layer*(stride(wall)-1))
    }
    for(let col=0;col<stride(panel);col++){
      read(first,panel,col)
      assert.ok(hubs[0].worldToLocal(first).length()<.98,'917 K fan blade root')
    }
  }
  const radius=point=>Math.hypot(point.x-rotor.position.x,point.z-rotor.position.z)
  let rim=Infinity,blade=0,previous=0
  for(const mesh of parent.children.filter(mesh=>['fan-rim','fan-shroud'].includes(mesh.name))){
    for(let vertex=0;vertex<mesh.geometry.attributes.position.count;vertex++)rim=Math.min(rim,radius(read(first,mesh,vertex)))
  }
  for(let step=1;step<=13;step++){
    update(.51,step/53)
    assert.ok(Math.abs(previous-rotor.rotation.y)>.001,'917 K fan motion')
    previous=rotor.rotation.y
    parent.updateMatrixWorld(true)
    for(const tip of tips)for(let vertex=0;vertex<tip.geometry.attributes.position.count;vertex++){
      blade=Math.max(blade,radius(read(first,tip,vertex)))
      report.fanSamples=(report.fanSamples??0)+1
    }
  }
  assert.ok(Number.isFinite(rim)&&rim-blade>.004,'917 K fan shroud interference')
  report.fanGapMm=Math.round((rim-blade)*10000)/10
  update(0,0)
  parent.updateMatrixWorld(true)
}

function velocityStacks(parent,car,report,Vector3,Raycaster){
  const [bells,lips,throats,screens,seats]=['bell','lip','throat','screen','seat'].map(name=>parent.children.filter(mesh=>mesh.name==='stack-'+name))
  for(const parts of [bells,lips,throats,screens])assert.equal(parts.length,report.low?0:car.id===13?4:12)
  const read=(target,mesh,index)=>target.fromBufferAttribute(mesh.geometry.attributes.position,index).applyMatrix4(mesh.matrixWorld)
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,.03)
  const first=new Vector3(),second=new Vector3(),bounds=[]
  const lines=parent.children.filter(mesh=>mesh.name==='stack-line')
  const couplings=parent.children.filter(mesh=>mesh.name==='stack-coupling')
  const rails=parent.children.filter(mesh=>mesh.name==='stack-rail')
  if(car.id===12)assert.deepEqual([lines.length,couplings.length,rails.length],report.low?[0,0,0]:[12,12,2])
  for(const [index,line] of lines.entries()){
    const stride=line.geometry.userData.gridColumns,last=line.geometry.attributes.position.count-stride
    const side=index<6?-1:1
    for(let col=0;col<stride;col++){
      read(first,line,col);read(second,line,last+col)
      for(const [point,target,sense] of [[first,couplings[index],side],[second,bells[index],-side]]){
        ray.ray.direction.set(sense,0,0)
        ray.ray.origin.copy(point).addScaledVector(ray.ray.direction,-.014)
        const gap=ray.intersectObject(target,false)[0]?.distance
        assert.ok(gap>0&&gap<.014,`917 K feed line ${index}/${col} ${target.name} ${gap}`)
        report.feedJoints=(report.feedJoints??0)+1
      }
    }
  }
  ray.ray.direction.set(0,-1,0)
  for(const [index,bell] of bells.entries()){
    const lip=lips[index],throat=throats[index],screen=screens[index],stride=bell.geometry.userData.gridColumns
    const box={minX:Infinity,minZ:Infinity,maxX:-Infinity,maxZ:-Infinity}
    for(let col=0;col<stride;col++){
      for(const [start,end,last] of [[bell,lip,false],[lip,throat,false],[throat,screen,true]]){
        read(first,start,start.geometry.attributes.position.count-stride+col)
        read(second,end,last?end.geometry.attributes.position.count-stride+col:col)
        assert.ok(first.distanceTo(second)<1e-6,`${car.name} ${index} ${start.name} seam`)
        report.stackJoints=(report.stackJoints??0)+1
      }
      read(first,bell,col)
      ray.ray.origin.copy(first);ray.ray.origin.y+=.015
      const seatDepth=.015-ray.intersectObjects(seats,false)[0]?.distance
      assert.ok(seatDepth>.0007&&seatDepth<.0034,`${car.name} ${index} ${col} seat depth ${seatDepth}`)
      read(second,screen,col)
      ray.ray.origin.copy(second);ray.ray.origin.y+=.003
      assert.ok(ray.intersectObjects(seats,false)[0]?.distance>.004,`${car.name} ${index} seat blocks intake`)
      report.stackBases=(report.stackBases??0)+1
      read(first,lip,col)
      box.minX=Math.min(box.minX,first.x);box.maxX=Math.max(box.maxX,first.x)
      box.minZ=Math.min(box.minZ,first.z);box.maxZ=Math.max(box.maxZ,first.z)
    }
    for(const other of bounds){
      const gap=Math.max(other.minX-box.maxX,box.minX-other.maxX,other.minZ-box.maxZ,box.minZ-other.maxZ)
      assert.ok(gap>.005,`${car.name} ${index} stack clearance ${gap}`)
      report.stackGapMm=Math.min(report.stackGapMm??Infinity,Math.round(gap*10000)/10)
    }
    bounds.push(box)
  }
}

function performanceIntakes(parent,car,report,Vector3,Raycaster){
  const parts=name=>parent.children.filter(mesh=>mesh.name===name)
  const point=new Vector3(),other=new Vector3()
  const read=(target,part,index)=>target.fromBufferAttribute(part.geometry.attributes.position,index).applyMatrix4(part.matrixWorld)
  const check=(first,index,second,otherIndex)=>{
    read(point,first,index)
    read(other,second,otherIndex)
    assert.ok(point.distanceTo(other)<1e-6,`${car.name} ${first.name}/${second.name} seam ${index}`)
    report.shutterSeams=(report.shutterSeams??0)+1
  }
  if(car.id===56){
    const walls=parts('golf-hex-wall'),lips=parts('golf-hex-lip')
    assert.equal(parts('golf-air-guide').length,2)
    assert.equal(parts('golf-fog-emitter').length,10)
    assert.equal(walls.length,report.low?0:83)
    assert.equal(lips.length,walls.length)
    for(const [index,wall] of walls.entries())for(let col=0;col<13;col++)check(wall,39+col,lips[index],col)
  }else if(car.id===46||car.id===51){
    const count=report.low?0:car.id===46?6:10
    const blades=parts('airflow-blade'),ends=parts('airflow-end')
    assert.equal(blades.length,2*count)
    assert.equal(ends.length,blades.length)
    for(let index=0;index<count;index++)for(const upper of [0,1]){
      const blade=blades[2*index+upper]
      for(const edge of [0,1])for(let row=0;row<=10;row++)check(blade,row*39+38*edge,ends[2*index+edge],row*4+3*upper)
      if(upper)for(const row of [0,10])for(let col=0;col<39;col++)check(blade,row*39+col,blades[2*index],row*39+col)
    }
    if(car.id===51){
      const lip=parts('ioniq-lip'),edge=parts('ioniq-lip-edge')[0]
      assert.equal(lip.length,2)
      const cols=edge.geometry.userData.gridColumns
      const panel=parent.children.find(mesh=>mesh.userData.frontPanel)
      const ray=new Raycaster()
      for(const side of [0,1])for(let col=0;col<cols;col++){
        const rowEnd=lip[side].geometry.attributes.position.count-cols+col
        check(lip[side],rowEnd,edge,(edge.geometry.attributes.position.count-cols)*side+col)
        read(other,lip[side],col)
        ray.ray.origin.copy(point)
        if(col*2===cols-1)ray.ray.origin.x+=1e-6
        ray.ray.direction.subVectors(other,point).normalize()
        ray.far=point.distanceTo(other)
        const hit=ray.intersectObject(panel,false)[0]
        assert.ok(hit&&hit.distance>0,`${car.name} detached lip ${side}/${col}`)
        report.lipMounts=(report.lipMounts??0)+1
      }
    }
  }
  if(report.low)return
  const [emitter,cover,count,direction]={46:['blackwing-daylight','blackwing-drl-lens',34,1],51:['ioniq-prism','ioniq-tail-lens',44,-1],56:['golf-fog-emitter','golf-fog-lens',10,1],59:['corolla-daylight','corolla-day-lens',2,1]}[car.id]
  const emitters=parts(emitter),covers=parts(cover)
  assert.equal(emitters.length,count)
  assert.equal(covers.length,car.id===56?10:2)
  const ray=new Raycaster(new Vector3(),new Vector3(0,0,direction),0,.04)
  for(const [index,mesh] of emitters.entries())for(let vertex=0;vertex<mesh.geometry.attributes.position.count;vertex++){
    read(ray.ray.origin,mesh,vertex).z-=.04*direction
    const hit=ray.intersectObject(covers[Math.floor(index*covers.length/count)],false)[0]
    assert.ok(hit&&hit.distance<.039,`${car.name} ${emitter} ${index} lens clearance ${.04-hit?.distance}`)
    report.lensSamples=(report.lensSamples??0)+1
    report.minLensMm=Math.min(report.minLensMm??Infinity,Math.round((.04-hit.distance)*10000)/10)
  }
}

function rolledQuarters(parent,car,report,Vector3){
  const parts=name=>parent.children.filter(mesh=>mesh.name===name)
  const stride=mesh=>mesh.geometry.userData.gridColumns
  const read=(target,mesh,col,row)=>target.fromBufferAttribute(mesh.geometry.attributes.position,col+row*stride(mesh)).applyMatrix4(mesh.matrixWorld)
  const point=new Vector3(),other=new Vector3()
  const quarters=parts('rolled-quarter'),rearPanel=parent.children.find(mesh=>mesh.userData.rearPanel)
  assert.equal(quarters.length,2)
  for(const [index,quarter] of quarters.entries()){
    const rows=quarter.geometry.attributes.position.count/stride(quarter)
    for(let row=0;row<rows;row++){
      const column=stride(quarter)-1,edge=index*(stride(rearPanel)-1)
      read(point,quarter,column,row)
      read(other,rearPanel,edge,rows-1-row)
      assert.ok(point.distanceTo(other)<1e-6,`${car.name} rear panel seam ${index}/${row}`)
      point.fromBufferAttribute(quarter.geometry.attributes.normal,row*stride(quarter)+column)
      other.fromBufferAttribute(rearPanel.geometry.attributes.normal,(rows-1-row)*stride(rearPanel)+edge)
      assert.ok(point.dot(other)*(2*index-1)>.99999&&other.z>0,`${car.name} rear panel shading ${index}/${row}`)
      report.cornerJoints=(report.cornerJoints??0)+1
    }
  }
}

function quarterOutlets(parent,car,report,Vector3,Raycaster){
  const pieces=key=>parent.children.filter(mesh=>mesh.name==='quarter-outlet-'+key)
  const [screens,walls,rims]=['screen','lining','flare'].map(pieces)
  const panels=parent.children.filter(mesh=>mesh.userData.ports)
  const count=car.id===29&&!report.low?10:2
  assert.deepEqual([screens.length,walls.length,rims.length],[count,count*4,count*4])
  const solids=[...panels,...walls,...rims]
  const stride=mesh=>mesh.geometry.userData.gridColumns
  const read=(target,mesh,col,row)=>target.fromBufferAttribute(mesh.geometry.attributes.position,col+row*stride(mesh)).applyMatrix4(mesh.matrixWorld)
  const point=new Vector3(),joint=new Vector3(),ray=new Raycaster(new Vector3(),new Vector3(),0,.145)
  let index=0
  for(const panel of panels)for(const {left,right,bottom,top,axis} of panel.userData.ports){
    const screen=screens[index],columns=right-left,rows=top-bottom
    assert.equal(stride(screen),columns+1)
    assert.equal(screen.geometry.attributes.position.count,(rows+1)*(columns+1))
    for(const edge of [0,1])for(const vertical of [false,true]){
      const strip=index*4+2*edge+Number(vertical),wall=walls[strip],rim=rims[strip]
      const thickness=vertical?stride(wall):wall.geometry.attributes.position.count/stride(wall)
      const readWall=(target,mesh,along,reach)=>read(target,mesh,vertical?reach:along,vertical?along:reach)
      for(let along=0;along<=(vertical?rows:columns);along++){
        const col=vertical?columns*edge:along,row=vertical?along:rows*edge
        read(point,screen,col,row)
        readWall(joint,wall,along,0)
        assert.ok(point.distanceTo(joint)<1e-6,`${car.name} screen seam ${index}/${along}`)
        readWall(point,wall,along,thickness-1)
        readWall(joint,rim,along,0)
        assert.ok(point.distanceTo(joint)<1e-6,`${car.name} outlet edge ${index}/${along}`)
        readWall(point,rim,along,thickness-1)
        read(joint,panel,left+col,bottom+row)
        assert.ok(point.distanceTo(joint)<1e-6,`${car.name} outlet skin ${index}/${along}`)
        report.outletSeams=(report.outletSeams??0)+3
      }
    }
    for(let row=1;row<rows;row+=2)for(let col=1;col<columns;col+=2){
      read(point,screen,col,row)
      ray.ray.direction.set(0,0,0).setComponent(axis,Math.sign(point.getComponent(axis)))
      ray.ray.origin.copy(point).addScaledVector(ray.ray.direction,.00001)
      const hit=ray.intersectObjects(solids,false)[0]
      assert.ok(!hit,`${car.name} outlet ${index}/${col}/${row} hidden by ${hit?.object.name}`)
      report.outletViews=(report.outletViews??0)+1
    }
    index++
  }
  assert.equal(index,count)
}

function ductedCooling(parent,car,report,Vector3,Raycaster){
  const parts=name=>parent.children.filter(mesh=>mesh.name===name)
  const stride=mesh=>mesh.geometry.userData.gridColumns
  const read=(target,mesh,col,row)=>target.fromBufferAttribute(mesh.geometry.attributes.position,col+row*stride(mesh)).applyMatrix4(mesh.matrixWorld)
  const point=new Vector3(),other=new Vector3()
  const ray=new Raycaster(new Vector3(),new Vector3(),0,.145)
  const classic=car.type==='C',nismo=car.id===36,style=classic?'classic':'side'
  const panels=parts(nismo?'coach-deck':style+'-door')
  assert.equal(panels.length,nismo?2:10)
  if(nismo)assert.equal(parts('nismo-slot-foil').length,report.low?0:16)
  else assert.equal(parts(style+'-intake-blade').length,report.low?0:car.id===13?12:car.id===50?18:4)
  for(const rear of [false,true]){
    if(rear&&(!classic||car.id===12))continue
    const prefix=rear?'classic-rear-':nismo?'nismo-slot-':style+'-intake-'
    const [screens,walls,lips]=['screen','lining','flare'].map(label=>parts(prefix+label))
    const count=rear?1:nismo?8:2
    assert.deepEqual([screens.length,walls.length,lips.length],[count,count*4,count*4])
    const solids=rear?parts('classic-valance'):[...panels,...walls,...lips]
    for(const [index,screen] of screens.entries()){
      const columns=stride(screen),rows=screen.geometry.attributes.position.count/columns
      const skin=nismo?panels[Math.floor(index/4)]:null
      const start=nismo?(report.low?10:28)+index%4*(report.low?2:5):0
      for(const edge of [0,1])for(const vertical of [false,true]){
        const strip=2*edge+Number(vertical),wall=walls[index*4+strip],lip=lips[index*4+strip]
        const span=vertical?stride(wall):wall.geometry.attributes.position.count/stride(wall)
        const panel=panels[5*index+1+strip]
        const section=(target,mesh,along,reach)=>read(target,mesh,vertical?reach:along,vertical?along:reach)
        for(let station=0;station<(vertical?rows:columns);station++){
          read(point,screen,vertical?(columns-1)*edge:station,vertical?station:(rows-1)*edge)
          section(other,wall,station,0)
          assert.ok(point.distanceTo(other)<1e-6,`${car.name} ${prefix}screen joint`)
          section(point,wall,station,span-1)
          section(other,lip,station,0)
          assert.ok(point.distanceTo(other)<1e-6,`${car.name} ${prefix}rim joint`)
          if(!rear){
            section(point,lip,station,span-1)
            if(nismo){
              const startRow=report.low?10:28
              read(other,skin,start+(vertical?(columns-1)*edge:station),startRow+(vertical?station:(rows-1)*edge))
            }else read(other,panel,station,0)
            assert.ok(point.distanceTo(other)<1e-6,`${car.name} ${prefix}opening joint`)
            report.intakeJoints=(report.intakeJoints??0)+3
          }else report.rearGrilleJoints=(report.rearGrilleJoints??0)+2
        }
      }
      const endColumn=nismo?columns:columns-1
      for(let col=1;col<endColumn;col+=nismo?1:2)for(let row=1;row<rows-1;row+=2){
        read(point,screen,col,row)
        if(nismo){
          read(other,screen,col-1,row)
          point.lerp(other,.5)
          ray.ray.direction.set(0,1,0)
        }else ray.ray.direction.set(rear?0:Math.sign(point.x),0,rear?1:0)
        ray.ray.origin.copy(point).addScaledVector(ray.ray.direction,.00001)
        const block=ray.intersectObjects(solids,false)[0]
        assert.ok(!block,`${car.name} ${prefix}blocked at ${col}/${row} by ${block?.object.name}`)
        report.coolingViews=(report.coolingViews??0)+1
      }
    }
  }
  if(car.id===50){
    const skirts=parts('accent-skirt'),stripes=parts('skirt-stripe'),foils=parts('epnine-splitter')
    assert.deepEqual([skirts.length,stripes.length,foils.length],[2,2,4])
    for(const [index,stripe] of stripes.entries()){
      const columns=stride(stripe),rows=stripe.geometry.attributes.position.count/columns
      for(let slot=1;slot<columns-1;slot++)for(let row=0;row<rows;row++){
        read(ray.ray.origin,stripe,slot,row)
        ray.ray.direction.set(-Math.sign(ray.ray.origin.x),0,0)
        const hit=ray.intersectObject(skirts[index],false)[0]
        assert.ok(hit&&hit.distance<.006,`EP9 ${index} skirt accent gap ${slot}/${row} ${hit?.distance}`)
        report.stripeMounts=(report.stripeMounts??0)+1
      }
      const lower=foils[2*index],upper=foils[2*index+1]
      const width=stride(lower),height=lower.geometry.attributes.position.count/width
      for(let col=0;col<width;col++)for(let row=0;row<height;row++){
        if(col&&row&&col!==width-1&&row!==height-1)continue
        read(point,lower,col,row)
        read(other,upper,col,row)
        assert.ok(point.distanceTo(other)<1e-6,`EP9 splitter seam ${index}/${col}/${row}`)
        report.sideFoilJoints=(report.sideFoilJoints??0)+1
      }
    }
  }
  if(!classic)return
  if(car.id===12){
    assert.equal(parts('gearbox-rib').length,report.low?0:16)
    const joints=parts('truss-joint'),braces=parts('truss-brace')
    assert.equal(joints.length,16)
    assert.equal(braces.length,20)
    const jointCenters=joints.map(joint=>{
      const {position}=joint.geometry.attributes
      return new Vector3().fromBufferAttribute(position,0).lerp(other.fromBufferAttribute(position,position.count-1),.5).applyMatrix4(joint.matrixWorld)
    })
    for(const brace of braces){
      const {position}=brace.geometry.attributes,columns=position.count/2
      for(const edge of [0,1]){
        point.set(0,0,0)
        for(let index=0;index<columns-1;index++)point.add(other.fromBufferAttribute(position,edge*columns+index).applyMatrix4(brace.matrixWorld))
        point.divideScalar(columns-1)
        assert.ok(jointCenters.some(center=>center.distanceTo(point)<.001),`917 K detached truss at ${point.toArray()}`)
        report.trussEnds=(report.trussEnds??0)+1
      }
    }
    return
  }
  if(car.id===13){
    const feet=parts('ford-tail-foot')
    assert.equal(feet.length,4)
    const panel=parts('classic-valance')[0]
    ray.ray.direction.set(0,0,-1)
    for(const part of feet)for(let row=0;row<part.geometry.attributes.position.count/stride(part);row++){
      read(ray.ray.origin,part,0,row)
      const hit=ray.intersectObject(panel,false)[0]
      read(point,part,stride(part)-1,row)
      assert.ok(hit&&hit.point.z>point.z,`GT40 tail bracket gap ${row}`)
      report.tailFeet=(report.tailFeet??0)+1
    }
  }
  const [warp,weft,pins]=['warp','weft','fastener'].map(label=>parts('classic-rear-'+label))
  const expected=car.id===13?[81,23,10]:[64,17,10]
  assert.deepEqual([warp.length,weft.length,pins.length],report.low?[0,0,0]:expected)
  for(const [col,vertical] of warp.entries())for(const [row,horizontal] of weft.entries()){
    read(point,vertical,2*(row+1),1)
    read(other,horizontal,2*(col+1),1)
    const gap=(point.z-other.z)*((col+row)%2?-1:1)
    assert.ok(Math.hypot(point.x-other.x,point.y-other.y)<1e-6&&gap>.0006&&gap<.002,`${car.name} rear crossing ${col}/${row}`)
    report.rearWeave=(report.rearWeave??0)+1
  }
}

function raceNumbers(parent,car,report,Vector3,Raycaster){
  const parts=name=>parent.children.filter(mesh=>mesh.name===name)
  const ray=new Raycaster(new Vector3(),new Vector3(),0,.06),point=new Vector3()
  for(const nose of [false,true]){
    const prefix=nose?'race-nose-':'race-door-'
    const base=parts(nose?'coach-deck':'classic-door')
    const fields=parts(prefix+'field'),ink=parts(prefix+'ink')
    assert.equal(fields.length,nose?1:2)
    assert.ok(ink.length>=fields.length)
    for(const mesh of [...fields,...ink]){
      const backing=mesh.name.endsWith('ink')?fields:base
      const position=mesh.geometry.attributes.position
      for(let index=0;index<position.count;index++){
        point.fromBufferAttribute(position,index).applyMatrix4(mesh.matrixWorld)
        if(nose&&Math.abs(point.x)<1e-8)point.x=.000001
        if(nose)ray.ray.direction.set(0,-1,0)
        else ray.ray.direction.set(-Math.sign(point.x),0,0)
        ray.ray.origin.copy(point).addScaledVector(ray.ray.direction,-.03)
        const hit=ray.intersectObjects(backing,false)[0]
        const gap=hit?.distance-.03
        const maximum=report.low?.021:backing===fields?.0035:nose?.0085:.004
        assert.ok(gap>.0001&&gap<maximum,`${car.name} ${mesh.name} ${index} gap ${gap} at ${point.toArray()}`)
        report.roundelSamples=(report.roundelSamples??0)+1
      }
    }
  }
}

function rallyRoof(parent,car,report,Vector3,Raycaster){
  const parts=name=>parent.children.filter(mesh=>mesh.name===name)
  const roof=parts('rally-roof'),field=parts('rally-roof-field'),ink=parts('rally-roof-ink')
  const pads=parts('roof-aerial-base'),caps=parts('roof-aerial-cap')
  assert.equal(field.length,report.low?0:1)
  assert.equal(pads.length,report.low?0:[2,4,0,0][car.id-40])
  assert.equal(caps.length,pads.length)
  if(report.low)return
  assert.ok(ink.length>0)
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,.03),point=new Vector3(),joint=new Vector3()
  const read=(target,mesh,index)=>target.fromBufferAttribute(mesh.geometry.attributes.position,index).applyMatrix4(mesh.matrixWorld)
  const gap=surfaces=>{
    ray.ray.origin.copy(point).y+=.015
    const hit=ray.intersectObjects(surfaces,false)[0]
    assert.ok(hit,`${car.name} no roof at ${point.toArray()}`)
    return hit.distance-.015
  }
  for(const mesh of [...field,...ink]){
    const backing=mesh===field[0]?roof:field
    const stride=mesh.geometry.index.array[2]-1
    for(let index=0;index<mesh.geometry.attributes.position.count;index++){
      read(point,mesh,index)
      if(Math.abs(point.x)<1e-8)point.x=.000001
      const clearance=gap(backing)
      assert.ok(clearance>.00025&&clearance<.002,`${car.name} ${mesh.name} ${index%stride} at ${point.toArray()} gap ${clearance}`)
      report.roofNumberSamples=(report.roofNumberSamples??0)+1
    }
  }
  for(const [index,pad] of pads.entries()){
    const columns=pad.geometry.index.array[2]-1
    for(let vertex=0;vertex<columns;vertex++){
      read(point,pad,vertex)
      assert.ok(gap(roof)<0,`${car.name} aerial base`)
      assert.equal(ray.intersectObjects(field,false).length,0,`${car.name} aerial on roof number`)
      read(point,pad,pad.geometry.attributes.position.count-columns+vertex)
      read(joint,caps[index],vertex)
      assert.ok(point.distanceTo(joint)<1e-6&&gap(roof)>0,`${car.name} aerial cap`)
      report.aerialJoints=(report.aerialJoints??0)+1
    }
  }
}

function rallyWings(parent,car,report,Vector3,Raycaster){
  const spoiler=car.id===43,group=key=>parent.children.filter(mesh=>mesh.name==='rally-'+key)
  const posts=group(spoiler?'spoiler-post':'wing-post'),plates=group('endplate')
  const edges=group(spoiler?'spoiler-post-edge':'wing-post-edge')
  const deck=parent.children.filter(mesh=>mesh.name==='coach-deck')
  assert.equal(posts.length,report.low?2:4)
  assert.equal(edges.length,report.low?0:4)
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
  if(!report.low)for(const [index,post] of posts.entries()){
    for(const edge of [0,1]){
      const closure=edges[index-index%2+edge],cols=stride(post),width=stride(closure)
      for(let row=0;row*cols<post.geometry.attributes.position.count;row++)seam(post,row*cols+edge*(cols-1),closure,row*width+(index%2)*(width-1))
    }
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

function roofAccessories(parent,car,report,Vector3,Raycaster){
  const parts=name=>parent.children.filter(mesh=>mesh.name===name)
  const wagon=car.id===45
  const skins=parts(wagon?'avant-rail-deck':'m3-lip-skin')
  const walls=parts(wagon?'avant-rail-side':'m3-lip-edge')
  const caps=parts(wagon?'avant-rail-cap':'m3-lip-tip')
  const mounts=parts(wagon?'hatch-roof':'coach-deck')
  assert.deepEqual([skins.length,walls.length,caps.length,mounts.length],[4,4,wagon?4:2,2])
  if(!wagon)assert.equal(parts('m3-cowl-vane').length,8)
  const stride=mesh=>mesh.geometry.userData.gridColumns
  const point=new Vector3(),other=new Vector3()
  const ray=new Raycaster(new Vector3(),new Vector3(0,1,0),0,.023)
  const read=(target,mesh,col,row)=>target.fromBufferAttribute(mesh.geometry.attributes.position,row*stride(mesh)+col).applyMatrix4(mesh.matrixWorld)
  const joint=(surface,col,row,face,otherCol,up)=>{
    const height=face.geometry.attributes.position.count/stride(face)
    read(point,surface,col,row)
    read(other,face,otherCol,(height-1)*up)
    assert.ok(point.distanceTo(other)<1e-6,`${car.name} rail/lip seam ${col}/${row}`)
    report.accessoryJoints=(report.accessoryJoints??0)+1
  }
  for(const [index,surface] of skins.entries()){
    const cols=stride(surface),rows=surface.geometry.attributes.position.count/cols
    const up=index%2,offset=index-up
    for(const end of [0,1]){
      for(let col=0;col<cols;col++)joint(surface,col,(rows-1)*end,walls[offset+end],col,up)
      if(!wagon&&!end)continue
      for(let row=0;row<rows;row++)joint(surface,(cols-1)*end,row,caps[wagon?offset+end:offset/2],row,up)
    }
    if(up)continue
    for(let col=1;col<cols-1;col++)for(const row of wagon?[0,rows-1]:[0]){
      read(ray.ray.origin,surface,col,row)
      const hit=ray.intersectObjects(mounts,false)[0]
      assert.ok(hit,`${car.name} loose roof accessory ${index}/${col}/${row}`)
      report.accessoryMounts=(report.accessoryMounts??0)+1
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
  const {update,hinge,ram,socket}=parent.userData.formulaWing
  const pin=hinge.getObjectByName('drs-pin')
  if(!report.low){
    assert.ok(pin&&socket.name==='drs-sleeve',car.name+' DRS fittings')
    assert.equal(hinge.children.filter(mesh=>mesh.name==='drs-washer').length,2)
  }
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
    if(!report.low){
      const head=pin.getWorldPosition(new Vector3())
      const middle=ram.getWorldPosition(new Vector3())
      const foot=middle.clone().multiplyScalar(2).sub(head)
      const axis=head.clone().sub(foot).normalize()
      const sleeveCenter=socket.getWorldPosition(new Vector3())
      const end=foot.clone().addScaledVector(axis,.078)
      assert.ok(sleeveCenter.distanceTo(foot.clone().addScaledVector(axis,.039))<1e-6,car.name+' DRS pivot '+step)
      assert.ok(socket.getWorldDirection(new Vector3()).dot(axis)<1e-6&&
        new Vector3(0,1,0).transformDirection(socket.matrixWorld).dot(axis)>.999999,car.name+' DRS alignment '+step)
      assert.ok(head.distanceTo(end)>.02,car.name+' DRS exposed stroke '+step)
      const right=new Vector3(1,0,0).transformDirection(parent.matrixWorld)
      const probe=new Raycaster(end.clone().addScaledVector(right,.003).addScaledVector(axis,.01),axis.negate())
      const hit=probe.intersectObject(socket,false)[0]
      assert.ok(hit&&Math.abs(hit.distance-.022)<1e-5,car.name+' DRS sleeve bore '+step)
    }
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
  const three=await import('three')
  const {Box3,DoubleSide,Group,MeshStandardMaterial,Vector3,Raycaster}=three
  const {cars}=await import('./catalog.js')
  const {sculpt,fitOverhang}=await import('./sculpt.js')
  const {coachTools,classicLouvers}=await import('./coachkit.js')
  const {gtBonnet}=await import('./gtclass.js')
  const {rallyBonnet,rallyColors}=await import('./rally.js')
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
    if(car.id===31)balanceFoil(parent,report,Vector3,Raycaster)
    if(car.id===12)coolingFan(parent,report,Vector3)
    if(car.id===13)fogLamps(parent,report,Vector3,Raycaster)
    if(car.id===13)seatGrommets(parent,report,Vector3,Raycaster)
    if(car.id===13)gt40Fillers(parent,report,Vector3,Raycaster)
    if([36,38,47,55].includes(car.id))coupeWingFit(parent,car,report,Vector3,Raycaster)
    if([44,45,46,47,48,51,52,53,54,55,56,57,58,59].includes(car.id))serviceCovers(parent,car,report,Vector3,Raycaster)
    if(car.id===47){
      ultraPod(parent,report,Vector3,Raycaster)
      activeTray(parent,report,Vector3,Raycaster)
    }
    if(roadVanes[car.id])diffuserAssembly(parent,car,report,Vector3,Raycaster)
    if(tailVaneCounts[car.id])tailVanes(parent,car,report,Vector3,Raycaster)
    if(car.id===26)jeskoFins(parent,report,Vector3,Raycaster)
    if([24,25,26].includes(car.id))scoopFit(parent,car,report,Vector3,Raycaster)
    if([24,25,26,35,44,46,55].includes(car.id))bodyIntakes(parent,car,report,Vector3,Raycaster,true)
    if(car.id===55)bonnetLouvers(parent,car,report,Vector3)
    if([12,13,14,26,32,35,38,50,56].includes(car.id))rolledQuarters(parent,car,report,Vector3)
    if([26,29,32,35].includes(car.id))quarterOutlets(parent,car,report,Vector3,Raycaster)
    if(car.type==='C'||[36,38,50].includes(car.id))ductedCooling(parent,car,report,Vector3,Raycaster)
    if([46,51,56,59].includes(car.id))performanceIntakes(parent,car,report,Vector3,Raycaster)
    if(car.id===25)sennaPanes(parent,report,Vector3,Raycaster)
    if([28,29,32,35].includes(car.id))tintedPanes(parent,car,report,Vector3,Raycaster)
    if([24,25,26,27,28,29,32,35,46].includes(car.id))pipeClearance(parent,car,report,Vector3,Raycaster)
    if(car.id===27){
      assert.equal(parent.children.filter(mesh=>mesh.name==='chiron-rib').length,low?0:6)
      if(!low)bodyIntakes(parent,car,report,Vector3,Raycaster,true)
    }
    if([23,24,25].includes(car.id))pivotWingFit(parent,car,report,Vector3,Raycaster)
    if([27,28,29,32,35,48,50,53].includes(car.id))liftingWingFit(parent,car,report,Vector3,Raycaster)
    if(!low&&car.id===30)lampHousings(parent,car,report,Vector3,Raycaster,false,'huayra-tail')
    if(car.id===23)assert.equal(parent.children.filter(mesh=>mesh.name==='valkyrie-led').length,18)
    if(!low&&[23,24,25,26,27,28,29,32,35].includes(car.id)){
      const model=car.id===23?'valkyrie':car.id===27?'chiron':car.id===28?'laferrari':'hyper'
      if(car.id!==32)emitterClearance(parent,car,report,Vector3,Raycaster,car.id===29?'spyder':model)
      lampHousings(parent,car,report,Vector3,Raycaster,true,car.id===29?'spyder-head':model+'-head')
      lampHousings(parent,car,report,Vector3,Raycaster,false,car.id===28?'laferrari-tail':model+'-tail')
    }
    if(!low&&[36,37,38].includes(car.id))lampHousings(parent,car,report,Vector3,Raycaster,false,['nismo-ring','supra-tail','nsxr-tail'][car.id-36])
    if(!low&&car.id===36)lampHousings(parent,car,report,Vector3,Raycaster,true,'nismo-head')
    if(car.id in roadIntakes&&car.id!==39)bodyIntakes(parent,car,report,Vector3,Raycaster)
    if(!low&&car.id===37)lampHousings(parent,car,report,Vector3,Raycaster,true,'supra-head')
    if([45,51,52,53,54,56,57,58].includes(car.id))hatchSpoiler(parent,car,report,Vector3,Raycaster)
    if(!low&&[44,45,46,51].includes(car.id)){
      const model=car.id===46?'blackwing':car.id===51?'ioniq':'touring'
      lampHousings(parent,car,report,Vector3,Raycaster,true,model+'-head')
      lampHousings(parent,car,report,Vector3,Raycaster,false,model+'-tail')
    }
    if(!low&&car.id===57){
      lampHousings(parent,car,report,Vector3,Raycaster,true,'mini-head')
      lampHousings(parent,car,report,Vector3,Raycaster,false,'mini-tail')
    }
    if([47,48,49,50,52,53,54,55,56,58,59].includes(car.id))compactLampElbows(parent,car,report,Vector3)
    if(!low&&[47,48,49,50,52,53,54,55,56,58,59].includes(car.id)){
      lampHousings(parent,car,report,Vector3,Raycaster,false,'compact-tail')
      if(car.id===58)coveredHeadlamps(parent,car,report,Vector3,Raycaster)
      else if(car.id===47)lampHousings(parent,car,report,Vector3,Raycaster,true,'ultra-head')
      else if([48,49,50].includes(car.id))lampHousings(parent,car,report,Vector3,Raycaster,true,car.id===50?'epnine-head':'fastback-head')
      else if(car.type==='U')lampHousings(parent,car,report,Vector3,Raycaster,true,car.id===53?'cayenne-head':'suv-head')
      else lampHousings(parent,car,report,Vector3,Raycaster,true,'compact-head')
    }
    if(car.id===39){
      deflectorFit(parent,report,Vector3,Raycaster)
      bodyIntakes(parent,car,report,Vector3,Raycaster)
      grilleFit(parent,report,Vector3)
      if(!low)for(const section of ['mx5-ring','mx5-strip','mx5-head'])lampHousings(parent,car,report,Vector3,Raycaster,section==='mx5-head',section)
    }
    shiftResets(parent,car,report)
    if([3,5,11,31,38,39,40,41,42,43,46,55].includes(car.id))roadShiftTravel(parent,car,report,Vector3)
    if(car.type==='C'){
      raceNumbers(parent,car,report,Vector3,Raycaster)
      velocityStacks(parent,car,report,Vector3,Raycaster)
      classicMarkers(parent,car,report,Vector3,Raycaster)
      steeringBores(parent,car,report,Vector3,Raycaster)
      shifterTravel(parent,car,report,Vector3,Raycaster)
      classicSpoilers(parent,car,report,Vector3)
      if(car.id!==12)bonnetLouvers(parent,car,report,Vector3,true)
      bodyIntakes(parent,car,report,Vector3,Raycaster)
      for(const side of [-1,1])raisedVent(parent,car,report,Vector3,Raycaster,'shoulder-scoop-'+side)
    }
    if(['G','P','R'].includes(car.type))wingPlates(parent,car,report,Vector3)
    if(['C','R','G'].includes(car.type)){
      if(car.type!=='C')towingEyes(parent,car,report,Vector3,Raycaster)
      bonnetLouvers(parent,car,report,Vector3)
      bonnetDetails(parent,car,report,three,{coachTools,gtBonnet,rallyBonnet,rallyColors,classicLouvers,fitOverhang,material})
    }
    if(sleevedPipes[car.id])outletSleeves(parent,car,report,Vector3,Raycaster)
    if([16,17,20,22].includes(car.id))gtSidePipes(parent,car,report,Vector3,Raycaster)
    if([12,13,14,30,31,34,38].includes(car.id))coveredHeadlamps(parent,car,report,Vector3,Raycaster)
    if([25,26,28,29,32,35,36,37,38,39,40,41,42,43,44,45,46,48,49,51,52,53,54,55,56,57,58,59].includes(car.id))plateFitting(parent,car,report,Vector3,Raycaster)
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
      gtSideSkirts(parent,car,report,Vector3,Raycaster)
    }
    if(car.id===33||car.id===61)porscheWing(parent,car,report,Vector3,Raycaster)
    if([44,45].includes(car.id))roofAccessories(parent,car,report,Vector3,Raycaster)
    if(car.id===60)touringSpoiler(parent,report,Vector3,Raycaster)
    if([19,40,41].includes(car.id))raisedVent(parent,car,report,Vector3,Raycaster)
    if(car.id===41)raisedVent(parent,car,report,Vector3,Raycaster,'hood-scoop')
    if(car.type==='P'){
      prototypeIntake(parent,car,report,Vector3,Raycaster)
      prototypeExhaust(parent,car,report,Vector3,Raycaster)
      prototypeLights(parent,car,report,Vector3,Raycaster)
    }
    if(['G','R','P'].includes(car.type)||[12,13,14,31].includes(car.id))lampHousings(parent,car,report,Vector3,Raycaster)
    if(car.type==='R'){
      bodyIntakes(parent,car,report,Vector3,Raycaster)
      lampHousings(parent,car,report,Vector3,Raycaster,true)
      rallyWings(parent,car,report,Vector3,Raycaster)
      rallyRoof(parent,car,report,Vector3,Raycaster)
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
    const fenders=new Box3(),wheelCenters=[],main=new Box3(),mirrors=new Box3()
    const leftRight=[]
    for(const mesh of parent.children){
      if(mesh.name.startsWith('roof-aerial')||mesh.name==='roof-scoop'&&car.type==='R')continue
      const bounds=new Box3().setFromObject(mesh,true)
      main.union(bounds)
      if(['pod-shell','fender-mirror-shell','camera-shell'].includes(mesh.name)){
        mirrors.union(bounds)
        leftRight.push(Math.sign(bounds.max.x+bounds.min.x))
      }
    }
    assert.deepEqual(leftRight.sort(),[-1,1],`${car.name} mirror shells`)
    assert.ok(envelope.containsBox(mirrors),`${car.name} mirror envelope`)
    report.mirrorSpans=(report.mirrorSpans??0)+1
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
    const mirrorSpanMm=millimeters(mirrors.max.x-mirrors.min.x)
    const outerWidthMm=millimeters(size.x)
    const fenderWidthMm=formula?undefined:millimeters(fenders.max.x-fenders.min.x)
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
    if(filters.length||Math.abs(length)>1||Math.abs(height)>10||Math.abs(fender)>10||axle>1||Math.abs(tyreEnvelope)>10)console.log(car.id,car.name,JSON.stringify({length,height,overall,width,tyreEnvelope,fender,axle,fenderWidthMm,mirrorSpanMm,outerWidthMm}))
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
