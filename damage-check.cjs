const assert=require('node:assert/strict')

function wheelBarriers(Drive,cars){
  const count=120,step=3,track={length:count*step,width:7},inset=1.5
  const points=Array.from({length:count},(_,index)=>({x:0,y:0,z:-index*step,rx:1,rz:0,yaw:0,grade:0,bank:0,curve:0,
    wallInsetLeft:index===10?inset:0,wallInsetRight:index===10?inset:0}))
  const path={track,points,count,step,get:index=>points[(index%count+count)%count]}
  let tested=0
  for(const car of cars)for(const side of [-1,1])for(const axle of [-1,1]){
    const sim=new Drive(path,car,{race:true,damage:true})
    const rival=sim.rivals[0]
    sim.rivals.length=1
    sim.traffic=[rival,sim.player]
    const reach=axle*car.base*.5,half=car.width*.5,station=10*step
    const wall=track.width+5.48-inset+.02
    Object.assign(sim,{x:side*(wall-half),z:-(station-reach),index:10,totalIndex:10,clock:1,lat:side*6,speed:17})
    sim.locate()
    const angle=Math.atan2(3,12),cosine=Math.cos(angle),sine=Math.sin(angle)
    Object.assign(rival,{distance:station-reach*cosine+half*sine,side:side*(wall-half*cosine-reach*sine),sideSpeed:side*3,speed:3})
    sim.progress=90
    sim.updateOpponents(0)
    for(const vehicle of [sim,rival]){
      const hit=vehicle.damage.contact
      assert(hit?.wall&&hit.speed>1.85&&Math.abs(hit.forward-reach)<1e-8,car.name+' wall failed to reach axle')
      assert(Math.abs(hit.sideShock*side-vehicle.damage[side<0?'left':'right'])<1e-9,car.name+' incorrect side impulse on first hit')
      const wheel=vehicle.wheels.find(candidate=>candidate.side===side&&candidate.front===(axle>0))
      const exposed=car.type==='F'&&Math.abs(wheel.offset)+wheel.tyreWidth*.5+.025>=half
      assert.equal(!!hit.tyreFirst,exposed,car.name+' wrong wall material at axle')
      tested++
    }
  }
  console.log('Checked',tested,'individual axle contacts against a protruding barrier')
}

async function tyreContacts(cars){
  const {route,tracks}=await import('./catalog.js')
  const {Drive}=await import('./drive.js')
  const {chassis,footprint}=await import('./tyres.js')
  const {Euler,Quaternion,Vector3}=await import('three')
  const path=route(tracks.find(track=>track.id==='IT'))
  const step=3,count=120,track={length:count*step,width:7}
  const points=Array.from({length:count},(_,index)=>({x:0,y:0,z:-index*step,rx:1,rz:0,yaw:0,grade:0,bank:0,curve:0}))
  const flatPath={track,points,count,step,get:index=>points[(index%count+count)%count]}
  wheelBarriers(Drive,cars)
  let tested=0,prints=0,axes=0,maxError=0,maxCenter=0,clear=0
  function roadRotation(pose){
    const sine=Math.sin(pose.heading),cosine=Math.cos(pose.heading)
    const along=pose.grade*cosine+pose.bank*sine
    const across=pose.bank*cosine-pose.grade*sine
    return new Quaternion().setFromEuler(new Euler(Math.atan(along),-pose.heading,Math.atan2(across,Math.hypot(1,along)),'YXZ'))
  }
  function shoulderPoint(car,hit,source,wheel,spacing,rotation,inverse,outward){
    const center=new Vector3(source.pose.side-hit.pose.side,0,-spacing)
    const axes=[hit,source].map(({pose})=>new Vector3(Math.cos(pose.heading),0,Math.sin(pose.heading)))
    const extent=car.width*.5*(1+Math.abs(axes[0].dot(axes[1])))+car.length*.5*axes[0].clone().cross(axes[1]).length()
    const closest=axes.reduce((first,next)=>Math.abs(center.dot(first))>=Math.abs(center.dot(next))?first:next)
    const distance=center.dot(closest)
    center.addScaledVector(closest,Math.sign(distance)*extent-distance)
    const origin=new Vector3(source.right,0,-source.forward).applyEuler(new Euler(0,-source.pose.heading,0))
    origin.add(center).applyEuler(new Euler(0,hit.pose.heading,0))
    const lift=point=>point.pose.heave+point.pose.pitch*point.forward+point.pose.roll*point.right
    origin.y=2*hit.paintRise-lift(source)+lift(hit)-hit.pose.heave
    const deck=Math.max(-.085,Math.min(.085,source.pose.deckTwist*wheel.offset*(wheel.front?1:-1)))
    const shoulder=new Vector3(wheel.offset-source.right,wheel.rollingRadius+wheel.bump+deck,source.forward+(wheel.front?-1:1)*car.base*.5)
    return shoulder.applyQuaternion(rotation).add(origin).applyQuaternion(inverse).addScaledVector(outward,wheel.tyreWidth*.5)
  }
  function impact(car,side,gap,{spin=30,damage=true,rise=0,steer=0,dirty=false,yaw=0,deflate=false,pitch=0,roll=0,bump=0,lat=8,yawRate=0,axleOnly=false,circuit=path,lap=0}={}){
    const sim=new Drive(circuit,car,{race:true,wet:false,damage})
    sim.rivals.length=1
    const rival=sim.rivals[0]
    sim.traffic=[rival,sim.player]
    Object.assign(rival,{distance:gap,side:side*(car.width-.04),speed:24,plan:2,target:side*car.width})
    Object.assign(sim,{clock:1,speed:30,lat:side*lat,pitch,roll,yawRate:side*yawRate,progress:lap*circuit.track.length})
    sim.yaw+=side*yaw
    for(const wheel of sim.wheels){
      wheel.rimSpeed=axleOnly&&wheel.front!==(gap>0)?0:spin
      wheel.bumpVelocity=rise;wheel.steer=steer
      if(wheel.side===side)wheel.bump=bump
      if(dirty&&wheel.side===side){wheel.dirt=.74;wheel.water=.5}
      if(deflate&&wheel.side===side){
        wheel.leakRate=.01
        wheel.lostCharge=.8*wheel.pressureKPa/(wheel.gasTemp+273.15)
        footprint(wheel)
      }
    }
    // The recorded tyre strike belongs to the incoming line. Separation can
    // move the player onto a different lane scale before this call returns.
    const incomingScale=sim.player.scale
    sim.updateOpponents(1/120)
    const first=sim.damage.contact,second=rival.damage.contact
    assert(first&&second,car.name+' missing paired side impact')
    assert(Math.abs(first.pose.pace-30)<1e-8&&Math.abs(first.pose.drift-side*lat)<1e-8,car.name+' collision overwrote pre-impact velocity')
    assert.equal(first.slideUp,-second.slideUp,car.name+' mismatched vertical slip')
    if(gap&&Math.abs(yaw)<.01){
      for(const [hit,source,wheels] of [[first,second,rival.wheels],[second,first,sim.wheels]]){
        const tyre=hit.rubber
        if(!tyre&&circuit!==flatPath)continue
        const difference=source.pose.station-hit.pose.station,length=circuit.track.length
        const spacing=(difference-Math.round(difference/length)*length)*(rival.scale+incomingScale)*.5
        const separation=spacing*Math.cos(hit.pose.heading)+(source.pose.side-hit.pose.side)*Math.sin(hit.pose.heading)
        const front=tyre?tyre.forward>separation:separation<0
        const wheel=wheels.find(candidate=>candidate.front===front&&candidate.side===Math.sign(source.right))
        const outward=new Vector3(wheel.side,0,0).applyEuler(new Euler(0,-wheel.steer,-wheel.side*wheel.camber))
        const rotation=roadRotation(hit.pose).invert().multiply(roadRotation(source.pose))
        const inverse=new Quaternion().setFromEuler(new Euler(hit.pose.pitch,0,hit.pose.roll)).invert()
        outward.applyQuaternion(rotation).applyQuaternion(inverse)
        const shoulder=shoulderPoint(car,hit,source,wheel,spacing,rotation,inverse,outward)
        if(!tyre){
          const reach=wheel.side*(shoulder.x-hit.right)+.88*wheel.radius*Math.hypot(outward.y,outward.z)
          assert(reach<=-.09,car.name+' missed exposed tyre')
          clear++
          continue
        }
        const error=Math.hypot(tyre.upBias+outward.y,tyre.foreBias-outward.z)
        maxError=Math.max(maxError,error)
        assert(error<1e-12,car.name+' wheel contact pressure disagrees with the rendered wheel axis by '+error)
        const offset=Math.hypot(tyre.height-shoulder.y,tyre.forward+shoulder.z)
        maxCenter=Math.max(maxCenter,offset)
        assert(offset<1e-8,car.name+' shoulder projection moved by '+offset+' m')
        axes++
      }
    }
    if(axleOnly&&second.rubber){
      const wheel=sim.wheels.find(candidate=>candidate.front===(gap>0)&&candidate.side===side)
      const angle=first.pose.heading-second.pose.heading
      const horizontal=(wheel.offset-first.right)*Math.cos(angle)+(Math.sign(gap)*car.base*.5-first.forward)*Math.sin(angle)
      const arm=horizontal+side*.5*wheel.tyreWidth*Math.cos(wheel.camber)*Math.cos(steer+angle)
      const expected=Math.max(-.085,Math.min(.085,(second.slideForward-side*yawRate*arm)*.012))
      assert(Math.abs(second.rubber.sweep-expected)<1e-9,car.name+' tyre sweep ignored shoulder velocity')
    }
    if(rise)assert(Math.abs(first.slideUp+rise)<.4,car.name+' wrong heave sign or magnitude')
    return [first,second]
  }
  for(const car of cars){
    const before=prints
    const rear=chassis(car,false,path.track.id).wheels.find(wheel=>!wheel.front)
    for(const side of [-1,1]){
      const offset=car.base*.45
      for(const sign of [-1,1]){
        impact(car,side,offset*sign,{circuit:flatPath,pitch:sign*.032,roll:-side*.027,steer:side*.16,yaw:sign*.003})
        impact(car,side,offset*sign,{circuit:flatPath,pitch:-sign*.083,roll:side*.071,steer:-side*.34,yaw:sign*.009})
      }
      for(const gap of [0,offset,-offset]){
        const contacts=impact(car,side,gap)
        for(const hit of contacts){
          tested++
          assert.equal(Boolean(hit.rubber),gap!==0,car.name+' wrong tyre contact at '+gap+' m')
          assert.equal(!!hit.tyreFirst,car.type==='F',car.name+' incorrect paint transfer from exposed tyre at '+gap+' m')
          if(!hit.rubber)continue
          const {pressure,height,forward,radius,foreBias,upBias,sweep}=hit.rubber
          assert(Number.isFinite(pressure+height+forward+radius),car.name+' invalid tyre print')
          assert(pressure>0&&pressure<=1&&radius>0,car.name+' impossible tyre print')
          assert(Math.abs(foreBias)<=1&&Math.abs(upBias)<=1&&Math.abs(sweep)<=.085,car.name+' invalid tyre print slope')
          assert(sweep*hit.slideForward>=0,car.name+' tyre print moved against slip')
          assert(Math.abs(Math.abs(forward)-car.base*.5)>=radius*1.24,car.name+' tyre print in wheel well')
          prints++
        }
        for(const yaw of [-.004,.004]){
          const rotated=impact(car,side,gap,{yaw})
          for(const [index,hit] of rotated.entries()){
            const skew=hit.rubber,level=contacts[index].rubber
            if(!gap)assert(!skew,car.name+' skewed wheel-to-wheel contact marked a door')
            else assert(skew&&Math.abs(skew.forward-level.forward)<.025,car.name+' near-parallel contact moved the tyre print away from the axle')
          }
        }
      }
      const straight=impact(car,side,-offset)[1].rubber
      assert(straight,car.name+' rolling player wheel missed rival door')
      const gentle=impact(car,side,-offset,{lat:5.2})[1].rubber
      assert(gentle.depth<straight.depth&&gentle.depth>=-.12&&straight.depth<=.23,car.name+' tyre contact depth ignored impact speed')
      for(const sign of [-1,1]){
        const yawRate=sign*6.4/car.base
        const approaching=impact(car,side,sign*offset,{lat:3.1,yawRate,axleOnly:true})[1]
        const separating=impact(car,side,sign*offset,{lat:3.1,yawRate:-yawRate,axleOnly:true})[1]
        assert(approaching.rubber&&!separating.rubber,car.name+' turning tyre marked a door as it moved away')
      }
      const dirty=impact(car,side,-offset,{dirty:true})[1].rubber
      assert(dirty.dirt===.74&&dirty.water===.7&&!straight.water&&!straight.dirt,car.name+' tyre contamination transferred from wrong side')
      const flat=impact(car,side,-offset,{deflate:true})[1].rubber
      assert(flat.radius===straight.radius&&flat.height<straight.height,car.name+' tyre print ignored sidewall height after pressure loss')
      // Negative gap puts the player's rear wheel against the rival's door.
      // Reinforced sidewalls limit the hub drop on a deflated tyre.
      const sag=Math.min(straight.radius*.075,(rear.runFlatHeight||Infinity)*.22)*.8**2
      const [driver,donor]=impact(car,side,-offset)
      const vertical=new Vector3(0,1,0).applyQuaternion(roadRotation(driver.pose)).applyQuaternion(roadRotation(donor.pose).invert())
      vertical.applyQuaternion(new Quaternion().setFromEuler(new Euler(donor.pose.pitch,0,donor.pose.roll)).invert())
      assert(Math.abs(flat.height-straight.height+sag*vertical.y)<1e-9,car.name+' tyre mark drifted off the deflated hub')
      const level=impact(car,side,offset)[0].rubber
      for(const pitch of [-.025,.025]){
        const pitched=impact(car,side,offset,{pitch})[0].rubber
        const pitchedCenter=new Vector3(0,level.height,-level.forward).applyEuler(new Euler(-pitch,0,0))
        assert(Math.abs(pitched.forward+pitchedCenter.z)<1e-9,car.name+' tyre print did not shift along the pitching door')
        assert(Math.abs(pitched.height-pitchedCenter.y)<1e-9,car.name+' tyre print pitch used the collision midpoint')
        assert(Math.abs(pitched.foreBias-level.foreBias*Math.cos(pitch)-level.upBias*Math.sin(pitch))<1e-9,car.name+' tyre contact arc ignored pitch')
        const tilted=impact(car,side,offset,{roll:pitch})[0].rubber
        assert((tilted.upBias-level.upBias)*side*pitch<0,car.name+' tyre contact arc tilted towards the wrong side')
        if(level.depth>-.1&&level.depth<.21){
          const lateral=(level.height*Math.cos(pitch)-tilted.height)/Math.sin(pitch)
          const expected=new Vector3(lateral,level.height,-level.forward).applyEuler(new Euler(0,0,-pitch))
          assert(Math.abs(tilted.depth-level.depth+side*(expected.x-lateral))<1e-9,car.name+' tyre depth did not follow the rolling door')
          assert(Math.abs(lateral-side*car.width*.5)<.12,car.name+' tyre print did not follow door roll')
        }
        const raised=impact(car,side,-offset,{bump:pitch})[1].rubber
        assert(Math.abs(raised.height-straight.height-pitch*vertical.y)<1e-9,car.name+' tyre print did not track wheel motion')
      }
      const locked=impact(car,side,-offset,{spin:0})
      assert(!locked[1].rubber,car.name+' locked player wheel marked a rival')
      for(const hit of locked)assert.equal(!!hit.tyreFirst,car.type==='F',car.name+' locked tyre changed paint transfer')
      assert(!impact(car,side,-offset,{damage:false}).some(hit=>hit.rubber),car.name+' tyre mark with damage off')
      assert(!impact(car,side,-offset,{yaw:.53}).some(hit=>hit.rubber),car.name+' tyre mark on an oblique collision')
      impact(car,side,0,{rise:1.24*side})
      const outward=impact(car,side,-offset,{steer:.12*side})[1].rubber
      const inward=impact(car,side,-offset,{steer:-.12*side})[1].rubber
      assert(outward.forward<straight.forward&&straight.forward<inward.forward,car.name+' tyre shoulder projection reversed')
      assert(outward.foreBias>0&&inward.foreBias<0,car.name+' tyre pressure did not follow steering')
    }
    assert(prints>before,car.name+' rotating wheel produced no tyre marks')
  }
  console.log('Checked',tested,'side contacts,',prints,'tyre marks, steering, contamination, pressure loss, wheel lock, disabled damage and heave for',cars.length,'cars')
  const reference=cars.find(car=>car.id===33)
  let crossed=0
  if(reference)for(const track of tracks){
    const circuit=route(track)
    for(const side of [-1,1])for(const gap of [-.45*reference.base,.45*reference.base]){
      const baseline=impact(reference,side,gap,{circuit})
      const lapped=impact(reference,side,gap,{circuit,lap:1})
      for(const [index,hit] of lapped.entries()){
        const expected=baseline[index]
        assert(Math.abs(expected.paintRise-hit.paintRise)<1e-8,track.id+' paint height changed across the lap boundary')
        assert(hit.rubber&&expected.rubber,track.id+' lost tyre print during lapping')
        for(const [field,value] of Object.entries(hit.rubber))assert(Math.abs(expected.rubber[field]-value)<1e-8,track.id+' lapped tyre print changed '+field)
        crossed++
      }
    }
  }
  if(crossed)console.log('Checked',crossed,'tyre prints and paint heights across the lap boundary for',tracks.length,'circuits')
  console.log('Compared',axes,'contact pressure axes to 3D rotations, maximum vector error',maxError,'max center error (m)',maxCenter,'clear shoulders',clear)
}

async function snapshots(cars,meshChecks){
  const {createHash}=require('node:crypto')
  const {deformation}=await import('./crumple.js')
  const {checkPanelLayout,checkImpactAngles,checkLampSurface,checkScreenMesh,checkJoints,checkDamageMaterials,checkMirrorDamage}=await import('./damage-panels.js')
  const context=new Proxy({createImageData:(width,height)=>({data:new Uint8ClampedArray(width*height*4)}),createRadialGradient:()=>({addColorStop(){}})},{get:(target,name)=>target[name]??(()=>{})})
  globalThis.document={createElement:()=>({getContext:()=>context})}
  const {vehicle,dispose}=await import('./models.js')
  const {Drive}=await import('./drive.js')
  const {Mesh,MeshBasicMaterial,DoubleSide,Raycaster,Euler,Quaternion,Vector3}=await import('three')
  const {route,tracks}=await import('./catalog.js')
  const {wallClearance}=await import('./drive.js')
  const screenMesh=process.argv.includes('--screen-mesh'),screens=[]
  const mirrorMesh=process.argv.includes('--mirror-mesh')
  let mirrors=0,projections=0,origins=0
  function mirrorCourses(body,car){
    let contacts=0,clearances=0,projected=0,prechecks=0
    let projectedCalls=0,projectedReads=0
    for(const track of tracks){
      const circuit=route(track),sim=new Drive(circuit,car,{damage:true})
      deformation(body,car,sim)
      const samplePoint=circuit.get
      let reads=0
      circuit.get=index=>{reads++;return samplePoint(index)}
      const stations=new Set([0,circuit.count-1])
      for(const key of ['grade','curve','bank','wallInsetLeft','wallInsetRight']){
        let peak=0
        for(const [index,point] of circuit.points.entries())if(Math.abs(point[key]??0)>Math.abs(circuit.get(peak)[key]??0))peak=index
        stations.add(peak)
      }
      for(const sign of [-1,1]){
        const project=circuit.points.findIndex(row=>row.projectWall===sign)
        if(project>=0)stations.add(project)
      }
      for(const index of stations)for(const sign of [-1,1]){
        const road=circuit.get(index),hit=wallClearance(circuit,car,index,0,sign,0)
        const offset=sign*(hit.margin-.055)
        if(hit.wallOffset!==undefined)projected++
        const detail=track.id+' at '+index+' side '+sign
        function sample(lap){
          const damage={front:0,rear:0,left:0,right:0,total:0}
          Object.assign(sim,{damage,x:road.x+road.rx*offset,z:road.z+road.rz*offset,yaw:road.yaw,index,totalIndex:index+lap*circuit.count,
            speed:27,lat:sign*2,clock:.25,roll:0,heave:0,pitch:0,yawRate:0})
          const before=reads
          sim.locate()
          if(hit.wallOffset!==undefined){
            projectedCalls++
            projectedReads+=reads-before
          }
          assert(!damage.mirrorStrikes?.[-sign],'Wrong mirror on '+detail)
          const strike=damage.mirrorStrikes?.[sign]
          if(strike)assert(Number.isFinite(strike.lensEast+strike.lensUp+strike.paintRise+strike.load)&&strike.load>.23&&strike.load<=1,'Invalid mirror strike on '+detail)
          return strike
        }
        const first=sample(0),next=sample(1)
        assert.deepEqual(first,next,'Mirror contact shifted across lap at '+detail)
        const rim=sim.mirrorEdges[sign].rim,bounds=rim.bounds
        for(const gap of [.16,.28,.6]){
          const offset=sign*(hit.margin-gap),yawRate=sign*2.5
          function visit(){
            const damage={front:0,rear:0,left:0,right:0,total:0}
            Object.assign(sim,{damage,x:road.x+road.rx*offset,z:road.z+road.rz*offset,yaw:road.yaw,index,totalIndex:index,
              speed:47,lat:sign*4,clock:.25,roll:-sign*.08,heave:-.07,pitch:.012,yawRate})
            sim.locate(1/120)
            return damage.mirrorStrikes?.[sign]
          }
          const accelerated=visit()
          rim.bounds=null
          const full=visit()
          rim.bounds=bounds
          assert.deepEqual(accelerated,full,'Mirror bounds discarded a strike '+detail+' '+gap)
          prechecks++
        }
        if(first)contacts++
        else clearances++
      }
    }
    assert(contacts&&clearances&&projected,'Mirror course sample omitted a wall condition')
    assert(projectedReads>0&&projectedReads<=80*projectedCalls,'Projected wall lookups scaled with mirror vertices')
    console.log('Projected wall reads per locate',projectedReads/projectedCalls,'across',projectedCalls,'calls')
    console.log('Swept rim bounds matched full scans',prechecks)
    console.log('Across',tracks.length,'circuits',contacts,'mirror contacts and',clearances,'clearances matched across laps, including',projected,'projected walls')
  }
  function checkProjection(body,car,low){
    const driver={car,rivals:low?[]:[{}]}
    const model=deformation(body,car,driver)
    const {traffic}=driver.mirrorEdges
    for(const side of [-1,1]){
      const edge=driver.mirrorEdges[side]
      if(!edge?.length)continue
      assert(edge.rim?.length>=4&&edge.rim[0]===edge.rim.at(-1),car.name+' mirror rim is open')
      const bounds=edge.rim.bounds
      assert(edge.rim.every(tip=>tip.distanceTo(bounds.center)<=bounds.radius+1e-12),car.name+' mirror tip outside full rim bounds')
      if(!low)assert(edge.rim.every(tip=>Number.isFinite(tip.lensEast+tip.lensUp)),car.name+' missing mirror rim coordinates')
      if(!low)for(const direction of [-1,1]){
        const tip=edge.rim.reduce((best,vertex)=>direction*(vertex.lensUp-best.lensUp)>0?vertex:best)
        const adjacent=edge.rim[edge.rim.indexOf(tip)+1]
        for(const fraction of [0,.5]){
          const interpolate=field=>tip[field]+fraction*(adjacent[field]-tip[field])
          const strike={after:0,load:.75,forward:-interpolate('z'),lensEast:interpolate('lensEast'),lensUp:interpolate('lensUp')}
          const damage={front:0,rear:0,left:0,right:0,total:0,mirrorStrikes:{[side]:strike}}
          model.dent(damage)
          checkMirrorOrigin(body,side,strike,damage.mirrorHits.pattern[side],car.name+' '+side+' '+direction+' '+fraction,fraction)
          const bent=edge.deflected(strike),pane=body.getObjectByName('exterior-mirror-fracture')
          const vertices=pane.geometry.attributes.position,actual=new Vector3()
          assert(bent===edge.deflected(strike)&&bent.rim!==edge.rim,'Missing independent deflected rim '+car.name)
          for(let index=0;index<bent.rim.length-1;index++){
            const vertex=bent.rim[index]
            assert(vertex.lensEast===edge.rim[index].lensEast&&vertex.lensUp===edge.rim[index].lensUp,'Mirror deflection shifted fracture coordinates '+car.name)
            assert(bent.rim.bounds.containsPoint(vertex),'Deflected rim exceeds bounds '+car.name)
            let closest=Infinity
            for(let cursor=0;cursor<vertices.count;cursor++)closest=Math.min(closest,actual.fromBufferAttribute(vertices,cursor).distanceToSquared(vertex))
            assert(closest<1e-12,'Deflected rim disagrees with rendered mirror '+car.name)
          }
          model.restore();origins++
        }
      }
    }
    if(!traffic)return
    if(car.id===44){
      let cases=0,contacts=0,interior=0
      for(const side of [-1,1])for(const speed of [-1,1])for(const slope of [-1,0,1])for(const sweep of [-.04,0,.04]){
        for(const along of [-1.34,-.25,.48,1.27])for(const clearance of [-.05,.035,.1]){
          const station=along-.25*speed,height=.975-.025*slope,lateral=side*(car.width*.5+clearance-.5*sweep)
          const advance=.5*speed,lift=.05*slope,drift=side*sweep
          const hit={depth:0},back={depth:0}
          traffic.sweep(station,height,lateral,advance,lift,drift,hit)
          traffic.sweep(station+advance,height+lift,lateral+drift,-advance,-lift,-drift,back)
          const detail=[side,speed,slope,sweep,along,clearance]
          assert(Math.abs(hit.depth-back.depth)<1e-9,'Asymmetric traffic profile crossing '+detail)
          const penetration=part=>{
            const forward=station+advance*part,across=lateral+drift*part
            return Math.min(car.length*.5-Math.abs(forward),traffic(forward,height+lift*part,across)-Math.abs(across))
          }
          let deepest=0
          for(let sample=0;sample<4096;sample++)deepest=Math.max(deepest,penetration((sample+.5)/4096))
          assert(Math.abs(deepest-hit.depth)<.00007,'Traffic profile missed occupied cell '+detail)
          if(hit.depth){
            assert(hit.part>=0&&hit.part<=1,'Contact outside physical step '+detail)
            if(penetration(0)<=0&&penetration(1)<=0)interior++
            contacts++
          }
          cases++
        }
      }
      assert(contacts>0&&contacts<cases&&interior>0,'Missing intermediate traffic contact')
      console.log('Mirror traffic sweeps',cases,'contacts',contacts,'intermediate only',interior)
    }
    const material=new MeshBasicMaterial({side:DoubleSide})
    const shell=body.children.filter(mesh=>mesh.material?.isMeshStandardMaterial&&!mesh.geometry.index).map(mesh=>new Mesh(mesh.geometry,material))
    const raycaster=new Raycaster()
    for(const side of [-1,1]){
      const edge=driver.mirrorEdges[side]
      if(!edge?.length)continue
      const level=Math.round(80*edge[0].y)/80
      for(const station of [0,Math.round(-40*car.base)/80,Math.round(-80*edge[0].z)/80]){
        raycaster.ray.origin.set(side*car.width,level,-station)
        raycaster.ray.direction.set(-side,0,0)
        const hit=raycaster.intersectObjects(shell,false)[0]
        const expected=hit?Math.max(0,side*hit.point.x):0
        const projected=traffic(station,level,side)
        assert(Math.abs(projected-expected)<.000016,car.name+' mirror projection '+[side,station,level,projected,expected])
        projections++
      }
    }
    material.dispose()
  }
  function checkSweptRim(path,car,edges){
    const sim=new Drive(path,car,{damage:true}),rim=edges[1].rim
    sim.mirrorEdges=edges
    let cases=0,maxReads=0,tests=0,reads=0
    const get=path.get
    path.get=index=>{reads++;return get(index)}
    for(let halfMillimeters=-240;halfMillimeters<=300;halfMillimeters++){
      const heave=halfMillimeters/2000,line=1.02-.008-heave
      let previous,hit,outer=0,nearest=0
      for(const tip of rim){
        if(previous&&(previous.y-line)*(tip.y-line)<0){
          const part=(line-previous.y)/(tip.y-previous.y)
          const across=previous.x+(tip.x-previous.x)*part
          if(across>outer){
            outer=across
            hit={z:previous.z+(tip.z-previous.z)*part,east:previous.lensEast+(tip.lensEast-previous.lensEast)*part,
              up:previous.lensUp+(tip.lensUp-previous.lensUp)*part}
          }
        }
        if(tip.y<=line)nearest=Math.max(nearest,tip.x)
        previous=tip
      }
      if(!hit||nearest>=outer||nearest<=car.width/2)continue
      const wall=path.track.width+5.48-.3,offset=wall-(outer+nearest)/2
      cases++
      for(const id of ['IT','US9'])for(const speed of [60,-60]){
        path.track.id=id
        const detail=[id,speed,heave].join(' ')
        function sample(delta,elapsed,side=offset){
          Object.assign(sim,{x:side,z:-(11*path.step+hit.z+delta),index:11,totalIndex:11,speed,clock:1,heave,
            damage:{front:0,rear:0,left:0,right:0,total:0}})
          reads=0
          sim.locate(elapsed)
          maxReads=Math.max(maxReads,reads)
          assert(!sim.damage.contact&&!sim.damage.mirrorStrikes?.[-1],'Wrong swept part '+detail)
          return sim.damage.mirrorStrikes?.[1]
        }
        const end=speed/240
        assert(!sample(-end,0)&&!sample(end,0),'Rim endpoints not clear '+detail)
        assert(!sample(end,1/600)&&!sample(end,1/120,wall-outer-.0001),'Swept outside valid time or depth '+detail)
        for(const strike of [sample(0,0),sample(end,1/120)]){
          assert(strike,'Swept rim missed crest '+detail)
          assert(Math.abs(strike.forward+hit.z)+Math.abs(strike.lensEast-hit.east)+Math.abs(strike.lensUp-hit.up)<1e-8,'Wrong swept rim point '+detail)
        }
        tests++
      }
    }
    path.get=get;path.track.id='IT'
    assert(cases>=144,'Swept rim lost M3 boundary cases')
    assert(maxReads<=80,'Swept rim projection exceeded route lookup budget')
    console.log('Swept mirror rim',cases,'heights,',tests,'direction and wall cases, maximum route reads',maxReads)
  }
  function checkMirrorOrigin(body,side,strike,pattern,detail,fraction=0){
    const pane=body.getObjectByName('exterior-mirror-fracture')
    assert(pane?.visible&&pane.userData.side===side,'Missing visible cracked mirror '+detail)
    const spec=body.userData.bonnet.mirrors[side],map=pane.material.map
    assert.equal(map.userData.pattern,pattern,'Exterior pattern changed '+detail)
    const uv=pane.geometry.attributes.uv
    const scaleU=Math.round(176*spec.radiusX/spec.radiusY)/map.image.width,scaleV=176/map.image.height
    const startU=.5+pattern.east*scaleU,startV=.5+pattern.up*scaleV
    const contactU=.5+strike.lensEast*scaleU,contactV=.5+strike.lensUp*scaleV
    let nearest=Infinity,inside=false
    for(let vertex=0;vertex<uv.count;vertex+=3){
      const originU=uv.getX(vertex),originV=uv.getY(vertex)
      const firstU=uv.getX(vertex+1)-originU,firstV=uv.getY(vertex+1)-originV
      const lastU=uv.getX(vertex+2)-originU,lastV=uv.getY(vertex+2)-originV
      for(let corner=vertex;corner<vertex+3;corner++){
        const next=vertex+(corner-vertex+1)%3
        const east=uv.getX(corner)*(1-fraction)+uv.getX(next)*fraction
        const up=uv.getY(corner)*(1-fraction)+uv.getY(next)*fraction
        nearest=Math.min(nearest,Math.hypot(east-contactU,up-contactV))
      }
      const determinant=firstU*lastV-firstV*lastU
      if(Math.abs(determinant)<1e-12)continue
      const along=((startU-originU)*lastV-(startV-originV)*lastU)/determinant
      const across=((startV-originV)*firstU-(startU-originU)*firstV)/determinant
      if(along>=-1e-7&&across>=-1e-7&&along+across<=1.0000001)inside=true
    }
    assert(nearest<1e-6,'Contact missed the original mirror UV '+detail)
    assert(inside,'Fracture center missed the rendered lens '+detail)
    assert(Math.abs(pattern.east*strike.lensUp-pattern.up*strike.lensEast)<1e-8&&pattern.up*strike.lensUp>0,'Fracture direction drifted '+detail)
  }
  function probe(car,low){
    const rig=vehicle(car,car.color,low),damage=deformation(rig.body,car)
    checkPanelLayout(rig.body,car,low)
    if(mirrorMesh)mirrors+=checkMirrorDamage(rig.body,car,damage,low)
    if(mirrorMesh)checkProjection(rig.body,car,low)
    if(mirrorMesh&&car.id===44&&!low){
      mirrorCourses(rig.body,car)
      const crowns=[['US9',1001,0,.04276],['IT',209,.05,.11176],['DE',143,.05,.09958],['JP',814,.05,.09741]]
      for(const [id,index,roll,heave] of crowns){
        const path=route(tracks.find(track=>track.id===id)),sim=new Drive(path,car,{damage:true})
        const model=deformation(rig.body,car,sim)
        const road=path.get(index),offset=.006-wallClearance(path,car,index,0,-1,0).margin
        for(const elapsed of [0,1/600,1/120]){
          Object.assign(sim,{damage:{front:0,rear:0,left:0,right:0,total:0},x:road.x+road.rx*offset,z:road.z+road.rz*offset,
            index,totalIndex:index,speed:35,lat:-3,yaw:road.yaw,roll,pitch:0,heave,yawRate:0})
          sim.locate(elapsed)
          const strike=sim.damage.mirrorStrikes?.[-1],detail=[id,index,elapsed]
          assert(!sim.damage.contact&&!sim.damage.mirrorStrikes?.[1],'Unrelated crown damage '+detail)
          assert.equal(!!strike,elapsed===1/120,'Incorrect crown crossing interval '+detail)
          if(strike){
            assert(strike.lensUp<-.4&&Number.isFinite(strike.lensEast),'Incorrect lower mirror hit '+detail)
            model.dent(sim.damage,sim)
            checkMirrorOrigin(rig.body,-1,strike,sim.damage.mirrorHits.pattern[-1],detail)
            model.restore()
          }
        }
      }
      console.log('M3 wall crown contacts with timestep controls',crowns.map(([id,index])=>id+' '+index))
      for(const [id,index,side,depth] of [['US9',310,-1,.015],['US5',886,1,.006]]){
        const path=route(tracks.find(track=>track.id===id)),sim=new Drive(path,car,{damage:true})
        deformation(rig.body,car,sim)
        const road=path.get(index),tip=sim.mirrorEdges[side].rim.reduce((best,point)=>side*(point.x-best.x)>0?point:best)
        const width=road.width+5.48-road[side<0?'wallInsetLeft':'wallInsetRight']
        function sample(speed,delta,elapsed){
          const offset=side*(width+depth)-tip.x,along=tip.z+delta
          Object.assign(sim,{damage:{front:0,rear:0,left:0,right:0,total:0},x:road.x+road.rx*offset+road.rz*along,
            z:road.z+road.rz*offset-road.rx*along,index,totalIndex:index,speed,lat:0,yaw:road.yaw,roll:0,pitch:0,heave:0,yawRate:0})
          sim.locate(elapsed)
          assert(!sim.damage.contact&&!sim.damage.mirrorStrikes?.[-side],id+' wrong swept contact')
          return sim.damage.mirrorStrikes?.[side]
        }
        for(const speed of [-60,60]){
          const end=speed/240
          assert(!sample(speed,-end,0)&&!sample(speed,end,0),id+' endpoints not clear')
          assert(sample(speed,0,0),id+' missing reference contact')
          assert(!sample(speed,end,1/600),id+' exceeded real step')
          const strike=sample(speed,end,1/120)
          assert(strike&&Number.isFinite(strike.lensEast+strike.lensUp),id+' skipped swept corner at '+speed)
          sim.reset(true)
          assert(!sample(0,end,1/120)&&!sample(speed,end,0),id+' reset or stopped replayed crossing')
        }
        console.log(id,index,'mirror swept wall corner at ±60 m/s, clear endpoints, static and reset controls')
      }
      const step=3,count=100,track={length:step*count,width:7,id:'IT'}
      const points=Array.from({length:count},(_,index)=>({x:0,y:0,z:-index*step,rx:1,rz:0,yaw:0,grade:0,bank:0,curve:0}))
      const path={track,count,step,points,get:index=>points[(index%count+count)%count]}
      for(const side of [-1,1])for(const delta of [-.0001,.0001]){
        const sim=new Drive(path,car,{damage:true})
        const lower={x:side*(car.width*.5+.04),y:.992,z:-.4,lensEast:side*.27,lensUp:-.4}
        const upper={x:side*(car.width*.5+.08),y:1.032,z:-.44,lensEast:side*.47,lensUp:.2}
        const rim=[lower,upper,lower]
        sim.mirrorEdges={threshold:.23,[side]:Object.assign([lower,upper],{rim})}
        Object.assign(sim,{x:side*(track.width+5.48-car.width*.5-.06+delta),z:-30,index:10,totalIndex:10,speed:33,lat:side*4,clock:1})
        sim.locate()
        const strike=sim.damage.mirrorStrikes?.[side]
        assert.equal(Boolean(strike),delta>0,'Wall top contact boundary')
        if(strike)assert(Math.abs(strike.lensEast-side*.37)+Math.abs(strike.lensUp+.1)+Math.abs(strike.forward-.42)<1e-8,'Wall top interpolated strike moved')
        assert(!sim.damage.contact&&!sim.damage.total,'Wall top contact damaged chassis')
      }
      for(const point of points)Object.assign(point,{width:track.width,wallInsetLeft:0,wallInsetRight:0})
      points[11].wallInsetLeft=points[11].wallInsetRight=.3
      const shared={car}
      deformation(rig.body,car,shared)
      checkSweptRim(path,car,shared.mirrorEdges)
      let spinning=0
      for(const id of ['IT','US9'])for(const side of [-1,1])for(const speed of [-60,-24,24,60])for(const yawRate of [-3,3]){
        track.id=id
        const sim=new Drive(path,car,{damage:true})
        const reach=side*(car.width*.5+.06),forward=.4,time=1/180
        const point={x:reach,y:.94,z:-forward,lensEast:.3*side,lensUp:.25}
        sim.mirrorEdges={threshold:.23,[side]:[point]}
        const contact=new Vector3(reach,0,-forward).applyEuler(new Euler(0,yawRate*time,0))
        for(const delta of [-.000025,.000025]){
          const x=side*(track.width+5.48-.3+delta)-contact.x,z=-11*step-contact.z-speed*time
          Object.assign(sim,{x,z,index:11,totalIndex:11,speed,yawRate,clock:1,damage:{front:0,rear:0,left:0,right:0,total:0}})
          sim.locate(1/120)
          assert(!sim.damage.contact,'Body touched during yaw sweep')
          const strike=sim.damage.mirrorStrikes?.[side],detail=[id,side,speed,yawRate,delta]
          assert.equal(!!strike,delta>0,'Incorrect rotating mirror clearance '+detail)
          if(strike){
            const velocity=new Vector3(-yawRate*contact.z,0,-speed+yawRate*contact.x)
            const approach=side*velocity.x-Math.sign(speed)*.3/step*velocity.z
            const load=.62*delta/.09+.52*Math.max(0,Math.min(1,approach/5))+.29*Math.min(1,Math.abs(velocity.z)/35)
            const local=velocity.clone().applyEuler(new Euler(0,-yawRate*time,0))
            assert(Math.abs(strike.load-load)<1e-8,'Incorrect rotating mirror impact load '+detail)
            assert(Math.abs(strike.slideForward-local.z)<1e-8,'Incorrect rotating mirror slide '+detail)
          }
          spinning++
        }
      }
      track.id='IT'
      console.log('Rotating mirror sweep against rigid transform',spinning)
      let pitched=0
      for(const slope of [-.12,.12]){
        for(const point of points)Object.assign(point,{y:-point.z*slope,grade:slope/Math.hypot(1,slope)})
        for(const id of ['IT','US9'])for(const side of [-1,1])for(const speed of [-60,60])for(const yawRate of [-3,3]){
          track.id=id
          const sim=new Drive(path,car,{damage:true}),time=1/240
          const pitch=new Euler(Math.atan(slope),0,0),yaw=new Euler(0,yawRate*time,0)
          const reach=side*(car.width*.5+.068),forward=.42
          const project=height=>new Vector3(reach,height,-forward).applyEuler(pitch).applyEuler(yaw)
          const heightAtCorner=({y,z})=>y+slope*z+.008
          const baseline=heightAtCorner(project(0)),height=(1.02-baseline)/(heightAtCorner(project(1))-baseline)
          const contact=project(height),z=-11*step-contact.z-speed*time
          const lower={x:reach-side*.012,y:height-.04,z:-forward+.025,lensEast:side*.1,lensUp:-.35}
          const upper={x:reach+side*.012,y:height+.04,z:-forward-.025,lensEast:side*.5,lensUp:.15}
          for(const flip of [false,true])for(const delta of [-.000025,.000025]){
            const rim=flip?[upper,lower,upper]:[lower,upper,lower]
            sim.mirrorEdges={threshold:.23,[side]:Object.assign([lower,upper],{rim})}
            const x=side*(track.width+5.48-.3+delta)-contact.x
            Object.assign(sim,{x,z,index:11,totalIndex:11,speed,yawRate,clock:1,damage:{front:0,rear:0,left:0,right:0,total:0}})
            sim.locate(1/120)
            const strike=sim.damage.mirrorStrikes?.[side],detail=[slope,id,side,speed,yawRate,flip,delta]
            assert(!sim.damage.contact,'Body touched in pitched sweep '+detail)
            assert.equal(!!strike,delta>0,'Incorrect pitched mirror clearance '+detail)
            if(strike)assert(Math.abs(strike.lensEast-side*.3)+Math.abs(strike.lensUp+.1)<1e-8,'Pitched mirror contact moved '+detail)
            pitched++
          }
        }
      }
      track.id='IT'
      for(const point of points)Object.assign(point,{y:0,grade:0})
      console.log('Rotating rim crossings on slopes',pitched)
      let reversals=0
      for(const id of ['IT','US9'])for(const side of [-1,1])for(const travel of [-1,1]){
        track.id=id
        const sim=new Drive(path,car,{damage:true}),time=1/240,yawRate=side*travel*5
        const point={x:side*1.08,y:.94,z:-.4,lensEast:side*.4,lensUp:.05}
        sim.mirrorEdges={threshold:0,[side]:[point]}
        const mid=new Vector3(point.x,0,point.z).applyEuler(new Euler(0,yawRate*time,0))
        const speed=yawRate*mid.x,lat=yawRate*mid.z,z=-11*step-.000024-mid.z-speed*time
        for(const delta of [-.00012,.00012])for(const elapsed of [0,1/1200,1/120]){
          const x=side*(track.width+5.48-.3+delta)+lat*time-mid.x
          Object.assign(sim,{x,z,index:11,totalIndex:11,speed,lat,yawRate,clock:1,damage:{front:0,rear:0,left:0,right:0,total:0}})
          sim.locate(elapsed)
          const detail=[id,side,travel,delta,elapsed]
          assert(!sim.damage.contact,'Body touched in reversing sweep '+detail)
          assert.equal(!!sim.damage.mirrorStrikes?.[side],delta>0&&elapsed===1/120,'Missed double crossing '+detail)
          reversals++
        }
      }
      track.id='IT'
      console.log('Mirror tip double crossings and controls',reversals)
      let crown=0
      for(const id of ['IT','US9'])for(const side of [-1,1])for(const speed of [-35,35])for(const yawRate of [-2,0,2]){
        const bank=-side*.12,time=1/240,lat=side*5,margin=track.width+5.48
        track.id=id
        for(const point of points)Object.assign(point,{bank,wallInsetLeft:0,wallInsetRight:0})
        const sim=new Drive(path,car,{damage:true})
        for(const delta of [-.000025,.000025])for(const elapsed of [0,1/600,1/120]){
          const reach=side*1.08,altitude=1.02-.008-bank*(reach-side*delta)
          const local=new Vector3(reach,altitude,-.4).applyEuler(new Euler(0,-yawRate*time,0)).applyEuler(new Euler(0,0,Math.atan(bank)))
          const point={x:local.x,y:local.y,z:local.z,lensEast:side*.4,lensUp:-.15}
          const x=side*(margin+delta)-reach+lat*time,z=-10.5*step+.4-speed*time
          sim.mirrorEdges={threshold:.23,[side]:[point]}
          Object.assign(sim,{x,z,index:10,totalIndex:10,speed,lat,yawRate,clock:1,damage:{front:0,rear:0,left:0,right:0,total:0}})
          sim.locate(elapsed)
          const detail=[id,side,speed,yawRate,delta,elapsed],strike=sim.damage.mirrorStrikes?.[side]
          assert(!sim.damage.contact,'Body touched during wall crown sweep '+detail)
          assert.equal(!!strike,delta>0&&elapsed===1/120,'Wall crown sweep clearance '+detail)
          if(strike)assert(Math.abs(strike.paintRise+point.y-1.02)<1e-8,'Wall crown sweep height '+detail)
          crown++
        }
      }
      track.id='IT'
      for(const point of points)point.bank=0
      points[11].wallInsetLeft=points[11].wallInsetRight=.3
      console.log('Straight wall crown sweeps on cross slopes',crown)
      let sprung=0
      points[11].wallInsetLeft=points[11].wallInsetRight=0
      for(const id of ['IT','US9'])for(const side of [-1,1])for(const speed of [-40,40])for(const yawRate of [-3,0,3]){
        track.id=id
        const sim=new Drive(path,car,{damage:true}),duration=1/120
        const point={x:side*1.08,y:1.012,z:-.4,lensEast:side*.4,lensUp:.1}
        const inner={x:side*.94,y:1.05,z:-.32,lensEast:-side*.4,lensUp:.4}
        const rim=[point,inner,point]
        rim.bounds={center:new Vector3(side*1.01,1.031,-.36),radius:.085}
        sim.mirrorEdges={threshold:.23,[side]:Object.assign([point,inner],{rim})}
        for(const [heave,pitch,roll] of [[.005,0,0],[0,.012,0],[0,0,side*.005],[.003,.004,side*.003]]){
          const project=direction=>{
            const tip=new Vector3(point.x,point.y,point.z).applyEuler(new Euler(direction*pitch,0,direction*roll))
            tip.y+=direction*heave
            return tip
          }
          const from=project(-1),to=project(1),part=(to.y-point.y)/(to.y-from.y)
          const lat=side*5,rewind=duration*part
          const contact=to.clone().applyEuler(new Euler(0,yawRate*rewind,0))
          contact.addScaledVector(from.sub(to).applyEuler(new Euler(0,yawRate*duration,0)),part)
          for(const delta of [-.000025,.000025])for(const moving of [false,true]){
            const x=side*(track.width+5.48+delta)+lat*rewind-contact.x
            Object.assign(sim,{x,z:-10.5*step,index:10,totalIndex:10,speed,lat,yawRate,heave,pitch,roll,clock:1,damage:{front:0,rear:0,left:0,right:0,total:0}})
            if(moving)sim.locate(duration,-heave,-pitch,-roll)
            else sim.locate(duration)
            const strike=sim.damage.mirrorStrikes?.[side],detail=[id,side,speed,yawRate,heave,pitch,roll,delta,moving]
            assert(!sim.damage.contact,'Body touched in suspension sweep '+detail)
            assert.equal(!!strike,moving&&delta>0,'Suspension wall clearance '+detail)
            if(strike){
              assert(Math.abs(strike.paintRise+point.y-1.02)<1e-8,'Suspension mirror contact height '+detail)
              assert.equal(strike.lensEast,point.lensEast,'Suspension damage missed outer edge '+detail)
            }
            sprung++
          }
        }
      }
      console.log('Mirror wall crown sweeps during suspension travel',sprung)
      let sway=0
      for(const id of ['IT','US9'])for(const side of [-1,1])for(const speed of [-40,40])for(const angle of [-.005,.005]){
        track.id=id
        const sim=new Drive(path,car,{damage:true}),duration=1/120
        const reach=1.08,height=1.012/Math.cos(angle),heave=-2*reach*Math.sin(angle)
        const roll=side*angle,lat=2*side*(height-.3*reach)*Math.sin(angle)/duration
        const lower={x:side*(reach-.012),y:height-.04,z:-.4,lensEast:side*.2,lensUp:-.35}
        const upper={x:side*(reach+.012),y:height+.04,z:-.4,lensEast:side*.4,lensUp:.15}
        for(const flip of [false,true])for(const delta of [-.000003,.000003])for(const part of [0,.2,1]){
          const rim=flip?[upper,lower,upper]:[lower,upper,lower]
          sim.mirrorEdges={threshold:.23,[side]:Object.assign([lower,upper],{rim})}
          const x=side*(track.width+5.48+delta-reach*Math.cos(angle))+lat*duration/2
          Object.assign(sim,{x,z:-10.5*step,index:10,totalIndex:10,speed,lat,heave,roll,clock:1,damage:{front:0,rear:0,left:0,right:0,total:0}})
          sim.locate(duration*part,heave*(1-2*part),0,roll*(1-2*part))
          const strike=sim.damage.mirrorStrikes?.[side],detail=[id,side,speed,angle,flip,delta,part]
          assert(!sim.damage.contact,'Chassis touched during roll '+detail)
          assert.equal(!!strike,part===1&&delta>0,'Mirror rim grazing during roll '+detail)
          if(strike)assert(Math.abs(strike.lensEast-side*.3)+Math.abs(strike.lensUp+.1)<1e-8,'Mirror rim shifted during roll '+detail)
          sway++
        }
      }
      console.log('Mirror rim grazing wall crown during roll without yaw',sway)
      let bouncing=0
      for(const id of ['IT','US9'])for(const player of [true,false])for(const side of [-1,1])for(const direction of [-1,1])for(const lift of [-.002,.002]){
        track.id=id
        const sim=new Drive(path,car,{race:!player,damage:true,stability:false})
        const body=player?sim:sim.rivals[0],offset=side*(track.width+5.48-1.08-.00025)
        const tip={x:side*1.08,y:1.012,z:0,lensEast:side*.4,lensUp:.1}
        sim.mirrorEdges={threshold:.23,[side]:[tip]}
        body.heave=lift
        for(const wheel of body.wheels){wheel.bump=lift;wheel.bumpVelocity=direction*1.4}
        if(player){
          Object.assign(sim,{started:true,x:offset,z:-30,index:10,totalIndex:10,speed:40,lat:side*.35,clock:1})
          sim.tick(1/120,{throttle:0,brake:0,steer:0})
        }else{
          sim.rivals.length=1;sim.traffic=[body,sim.player]
          Object.assign(body,{distance:30,side:offset,sideSpeed:side*.35,speed:40})
          sim.progress=90;sim.clock=1;sim.updateOpponents(1/120)
        }
        const detail=[id,player,side,direction,lift],strike=body.damage.mirrorStrikes?.[side]
        assert(!body.damage.contact&&direction*body.heave>0,'Unexpected suspension motion '+detail)
        assert.equal(!!strike,direction<0||lift<0,'Missed suspension movement '+detail)
        if(direction>0&&lift<0)assert(Math.abs(strike.paintRise+tip.y-1.02)<1e-8,'Suspension did not cross wall crown '+detail)
        bouncing++
      }
      console.log('Player and rival mirror response to wheel bounce',bouncing)
      let doubleCrown=0
      for(const id of ['IT','US9'])for(const side of [-1,1])for(const speed of [-40,40])for(const yawRate of [-5,5]){
        track.id=id
        const sim=new Drive(path,car,{damage:true}),time=1/240,margin=track.width+5.48
        const bank=side*.15,slope=.12,reach=side*1.08,forward=.45
        const lat=slope*yawRate*reach/bank,offset=side*(margin+.045)-reach
        const surface=new Euler(Math.atan(slope),0,Math.atan2(-bank,Math.hypot(1,slope)),'YXZ')
        for(const row of points)Object.assign(row,{bank,y:-row.z*slope,grade:slope/Math.hypot(1,slope),wallInsetLeft:0,wallInsetRight:0})
        for(const delta of [-.000003,.000003])for(const elapsed of [0,1/600,1/120]){
          const height=1.02+delta-.008-bank*(side*margin-offset)+slope*forward
          const tip=new Vector3(reach,height,-forward).applyEuler(new Euler(0,-yawRate*time,0)).applyQuaternion(new Quaternion().setFromEuler(surface).invert())
          tip.lensEast=side*.4;tip.lensUp=-.15
          sim.mirrorEdges={threshold:.23,[side]:[tip]}
          const x=offset+lat*time,z=-10.5*step+forward-speed*time
          Object.assign(sim,{x,z,index:10,totalIndex:10,speed,lat,yawRate,clock:1,damage:{front:0,rear:0,left:0,right:0,total:0}})
          sim.locate(elapsed)
          const strike=sim.damage.mirrorStrikes?.[side],detail=[id,side,speed,yawRate,delta,elapsed]
          assert(!sim.damage.contact,'Body touched in double crown sweep '+detail)
          assert.equal(!!strike,delta<0&&elapsed===1/120,'Incorrect double crown interval '+detail)
          if(strike)assert(Math.abs(strike.paintRise+tip.y-1.02)<1e-8,'Incorrect double crown height '+detail)
          doubleCrown++
        }
      }
      for(const point of points)Object.assign(point,{bank:0,y:0,grade:0})
      console.log('Mirror tip double wall crown crossings and controls',doubleCrown)
      let crownGrazes=0
      for(const slope of [-.12,0,.12])for(const side of [-1,1]){
        const bank=side*slope,margin=track.width+5.48,reach=side*1.08,forward=.45,time=1/240
        const surface=new Euler(Math.atan(slope),0,Math.atan2(-bank,Math.hypot(1,slope)),'YXZ')
        const inverse=new Quaternion().setFromEuler(surface).invert()
        for(const row of points)Object.assign(row,{bank,y:-row.z*slope,grade:slope/Math.hypot(1,slope)})
        for(const id of ['IT','US9'])for(const speed of [-40,40])for(const yawRate of [-4,4]){
          track.id=id
          const sim=new Drive(path,car,{damage:true}),change=.08-slope*.05
          const lat=yawRate*(.024*slope*reach-side*change*forward)/(side*change+.024*bank)
          for(const size of slope?[1,.015]:[1])for(const delta of [-.000008,.000008]){
            const offset=side*(margin+delta)-reach,height=1.02-.008-bank*(side*margin-offset)+slope*forward
            const ends=[-1,1].map(direction=>{
              const scale=direction*size
              const vertex=new Vector3(reach+scale*side*.012,height+scale*.04,-forward-scale*.025)
              vertex.applyEuler(new Euler(0,-yawRate*time,0)).applyQuaternion(inverse)
              return Object.assign(vertex,{lensEast:side*(.35+direction*.05),lensUp:-.1+direction*.2})
            })
            const x=offset+lat*time,z=-10.5*step+forward-speed*time
            for(const flip of [false,true])for(const elapsed of [0,1/600,1/120]){
              const rim=flip?[ends[1],ends[0],ends[1]]:[ends[0],ends[1],ends[0]]
              sim.mirrorEdges={threshold:.23,[side]:Object.assign(ends,{rim})}
              Object.assign(sim,{x,z,index:10,totalIndex:10,speed,lat,yawRate,clock:1,damage:{front:0,rear:0,left:0,right:0,total:0}})
              sim.locate(elapsed)
              const strike=sim.damage.mirrorStrikes?.[side],detail=[slope,id,side,speed,yawRate,delta,flip,elapsed,size]
              assert(!sim.damage.contact,'Body touched during crown graze '+detail)
              assert.equal(!!strike,delta>0&&elapsed===1/120,'Incorrect tangential rim clearance '+detail)
              if(strike)assert(Math.abs(strike.lensEast-side*.35)+Math.abs(strike.lensUp+.1)<1e-8,'Crown graze moved '+detail)
              crownGrazes++
            }
          }
        }
      }
      for(const row of points)Object.assign(row,{bank:0,y:0,grade:0})
      console.log('Tangential mirror rim sweeps across wall crowns',crownGrazes)
      let grazes=0
      for(const slope of [-.02,0,.02]){
        points[10].wallInsetLeft=points[10].wallInsetRight=.1+slope*step/2
        points[11].wallInsetLeft=points[11].wallInsetRight=.1-slope*step/2
        for(const id of ['IT','US9'])for(const side of [-1,1])for(const speed of [-40,40])for(const yawRate of [-4,4]){
          track.id=id
          const sim=new Drive(path,car,{damage:true}),time=1/240
          const tip={x:side*1.08,y:.97,z:-.42,lensEast:side*.4,lensUp:.05}
          const mid=new Vector3(tip.x,0,tip.z).applyEuler(new Euler(0,yawRate*time,0))
          const lat=side*slope*(speed-yawRate*mid.x)+yawRate*mid.z
          sim.mirrorEdges={threshold:.23,[side]:[tip]}
          for(const delta of [-.000025,.000025])for(const elapsed of [0,1/600,1/120]){
            const x=side*(track.width+5.48-.1+delta)+lat*time-mid.x,z=-10.5*step-mid.z-speed*time
            Object.assign(sim,{x,z,index:10,totalIndex:10,speed,lat,yawRate,clock:1,damage:{front:0,rear:0,left:0,right:0,total:0}})
            sim.locate(elapsed)
            const strike=sim.damage.mirrorStrikes?.[side],detail=[slope,id,side,speed,yawRate,delta,elapsed]
            assert(!sim.damage.contact,'Body touched during tangential sweep '+detail)
            assert.equal(!!strike,delta>0&&elapsed===1/120,'Incorrect tangential mirror clearance '+detail)
            if(strike){
              assert(Math.abs(strike.load-(.29+.62*delta/.09))<1e-8,'Incorrect tangential load '+detail)
              assert(Math.sign(strike.slideForward)===-Math.sign(speed),'Incorrect tangential slide '+detail)
            }
            grazes++
          }
        }
      }
      track.id='IT'
      points[10].wallInsetLeft=points[10].wallInsetRight=0
      points[11].wallInsetLeft=points[11].wallInsetRight=.3
      console.log('Tangential mirror sweeps on straight and tapered walls',grazes)
      let reversing=0
      for(const id of ['IT','US9'])for(const side of [-1,1]){
        track.id=id
        const sim=new Drive(path,car,{damage:true,stability:false})
        const model=deformation(rig.body,car,sim)
        const x=side*(track.width+5.48-car.width*.5-.035)
        Object.assign(sim,{x,z:-60,index:20,totalIndex:20,clock:1,started:true,speed:-3,reverseTime:.7})
        const controls={brake:.46,throttle:0,steer:0}
        sim.tick(1/120,controls);model.dent(sim.damage,sim)
        const strike=sim.damage.mirrorStrikes?.[side],pattern=sim.damage.mirrorHits?.pattern[side]
        assert(sim.reversing&&strike?.slideForward>0&&pattern?.angle*side>0,'Incorrect reverse impact direction '+id)
        const first=strike.clock
        for(let frame=0;frame<24;frame++)sim.tick(1/120,controls)
        assert(!sim.damage.contact&&!sim.damage.mirrorStrikes[-side]&&strike.clock===first,'Continuous reverse playback '+id)
        sim.x=0
        for(let frame=0;frame<24;frame++)sim.tick(1/120,controls)
        assert(strike.clock===first,'Unexpected detached reverse pulse '+id)
        sim.x=x;sim.tick(1/120,controls);model.dent(sim.damage,sim)
        assert(strike.clock>first&&sim.damage.mirrorHits.pattern[side]===pattern,'Missing reverse pulse or moved crack '+id)
        assert(!sim.damage.contact&&!sim.damage.total&&sim.speed<0,'Unexpected reverse body impulse '+id)
        model.restore();reversing++
      }
      track.id='IT'
      console.log('Reverse gear sustained and repeated mirror impacts',reversing)
      for(const side of [-1,1])for(const order of [1,-1]){
        const sim=new Drive(path,car,{damage:true})
        const outer={x:side*1.11,y:.94,z:0,lensEast:.3*side,lensUp:.25}
        const inner={...outer,x:side*.89,lensEast:-.3*side}
        const rim=order>0?[inner,outer,inner]:[outer,inner,outer]
        sim.mirrorEdges={threshold:0,[side]:Object.assign([inner,outer],{rim})}
        const time=1/480,yawRate=side*5,speed=5
        const contact=new Vector3(outer.x,0,0).applyEuler(new Euler(0,yawRate*time,0))
        const x=side*(track.width+5.48-.3+.000025)-contact.x,z=-11*step-contact.z-speed*time
        Object.assign(sim,{x,z,index:11,totalIndex:11,speed,yawRate,clock:1})
        sim.locate()
        assert(!sim.damage.mirrorStrikes,'Opposed mirror endpoints must be clear at rest')
        sim.locate(1/120)
        const strike=sim.damage.mirrorStrikes?.[side]
        assert(strike&&Math.abs(strike.lensEast-outer.lensEast)<1e-8,'Missed opposed mirror sweep')
      }
      let integrated=0
      for(const id of ['IT','US5','US9'])for(const player of [true,false])for(const side of [-1,1])for(const damage of [true,false])for(const elapsed of [1/120,1/600]){
        track.id=id
        points[10].projectWall=id==='US5'?side:0
        const sim=new Drive(path,car,{race:!player,damage,stability:false})
        sim.mirrorEdges=shared.mirrorEdges
        const edge=sim.mirrorEdges[side].rim.reduce((best,tip)=>side*(tip.x-best.x)>0?tip:best)
        const offset=side*(track.width+5.48-.3+.01)-edge.x,station=11*step+edge.z-.25
        const body=player?sim:sim.rivals[0],detail=[id,player?'player':'rival',side,damage,elapsed].join(' ')
        if(player){
          Object.assign(sim,{started:true,x:offset,z:-station,index:10,totalIndex:10,speed:60,clock:1})
          sim.locate()
          assert(!sim.damage.mirrorStrikes,'Already touching before tick '+detail)
          sim.tick(elapsed,{throttle:0,brake:0,steer:0})
        }else{
          sim.rivals.length=1;sim.traffic=[body,sim.player]
          Object.assign(body,{distance:station,side:offset,sideSpeed:0,speed:60})
          sim.progress=90;sim.clock=1;sim.updateOpponents(elapsed)
        }
        assert(!body.damage.contact&&!body.damage.mirrorStrikes?.[-side],'Sweep damaged wrong part '+detail)
        const strike=body.damage.mirrorStrikes?.[side]
        assert.equal(!!strike,damage&&elapsed===1/120,'Incorrect integrated mirror sweep '+detail)
        if(strike)assert(strike.lensEast*side>0&&strike.slideForward<0&&strike.load>.23,'Incorrect integrated mirror location or direction '+detail)
        integrated++
      }
      track.id='IT'
      points[10].projectWall=0
      console.log('Player and rival mirror sweeps with damage and timestep controls',integrated)
      let corners=0
      for(const projected of [false,true])for(const side of [-1,1])for(const flip of [false,true]){
        track.id=projected?'US9':'IT'
        for(const crest of [.4,.415,.42,.425])for(const delta of [-.0001,.0001])for(const speed of [-33,33]){
          const sim=new Drive(path,car,{damage:true})
          const reach=car.width*.5+.06
          const lower={x:side*reach,y:.992,z:-.4,lensEast:side*.27,lensUp:-.4}
          const upper={x:side*reach,y:1.032,z:-.44,lensEast:side*.47,lensUp:.2}
          const rim=flip?[upper,lower,upper]:[lower,upper,lower]
          sim.mirrorEdges={threshold:.23,[side]:Object.assign([lower,upper],{rim})}
          const station=Math.min(.42,crest),margin=track.width+5.48-.3+(crest-station)*.3/step
          Object.assign(sim,{x:side*(margin-reach+delta),z:-33+crest,index:10,totalIndex:10,speed,lat:side*4,clock:1})
          sim.locate()
          const strike=sim.damage.mirrorStrikes?.[side],part=(station-.4)/.04
          const detail=[track.id,side,flip,crest,delta,speed].join(' ')
          assert.equal(Boolean(strike),delta>0,'Folded wall contact boundary '+detail)
          if(strike){
            const closing=4+(crest===station?Math.abs(speed):speed)*.3/step
            const expected=.62*delta/.09+.52*Math.min(1,closing/5)+.29*Math.abs(speed)/35
            assert(Math.abs(strike.load-expected)<1e-8,'Folded wall load '+detail)
            assert(Math.abs(strike.forward-station)<1e-8,'Folded wall station '+detail)
            assert(Math.abs(strike.lensEast-side*(.27+.2*part))+Math.abs(strike.lensUp+.4-.6*part)<1e-8,'Folded wall coordinates '+detail)
          }
          assert(!sim.damage.contact&&!sim.damage.total,'Folded wall contact damaged chassis '+detail)
          corners++
        }
      }
      console.log('Folded mirror wall boundaries and top intersections',corners)
      let touches=0,cleared=0,clipped=0
      for(const id of ['US7','US8','US9','IT']){
        const circuit=route(tracks.find(track=>track.id===id))
        const bank=circuit.points.reduce((peak,row)=>Math.abs(peak)>Math.abs(row.bank)?peak:row.bank,0)
        const slope=id==='US9'?-.12:0
        track.id=id
        for(const point of points)Object.assign(point,{y:-point.z*slope,bank,grade:slope/Math.hypot(1,slope),width:track.width,wallInsetLeft:0,wallInsetRight:0})
        const sim=new Drive(path,car,{damage:true})
        deformation(rig.body,car,sim)
        for(const sign of [-1,1])for(const travel of [1,-1])for(const turn of [-.027,-.012,0,.012,.027])for(const heave of [-.09,0,.13]){
          const yaw=(travel<0?Math.PI:0)+turn
          const side=travel*sign,edge=sign*(track.width+5.48),offset=sign*(wallClearance(path,car,10,0,sign,yaw).margin-.022)
          const top=id==='US7'||id==='US8'?sign>0?1.244:.921:1.02
          const pitch=.012,roll=-.026*sign
          const forward=slope*Math.cos(yaw)-bank*Math.sin(yaw),across=-bank*Math.cos(yaw)-slope*Math.sin(yaw)
          const surface=new Euler(Math.atan(forward),-yaw,Math.atan2(across,Math.hypot(1,forward)),'YXZ')
          const body=new Euler(pitch,0,roll)
          let deepest=0,expected,previous
          for(const tip of sim.mirrorEdges[side].rim){
            const point=tip.clone().applyEuler(body)
            point.y+=heave;point.applyEuler(surface)
            const rise=point.y+.008+bank*(edge-offset)+slope*point.z
            const penetration=sign*(point.x+offset-edge)
            if(previous&&(rise>top)!==(previous.rise>top)){
              const part=(top-rise)/(previous.rise-rise)
              const depth=penetration*(1-part)+previous.penetration*part
              if(depth>deepest){
                deepest=depth
                expected={lensEast:tip.lensEast*(1-part)+previous.tip.lensEast*part,lensUp:tip.lensUp*(1-part)+previous.tip.lensUp*part,clipped:true}
              }
            }
            previous={tip,penetration,rise}
            if(rise<0||rise>top||penetration<=deepest)continue
            deepest=penetration;expected=tip
          }
          Object.assign(sim,{damage:{front:0,rear:0,left:0,right:0,total:0},x:offset,z:-30,index:10,totalIndex:10,speed:travel*34,lat:side*3,clock:1,yaw,heave,roll,pitch})
          sim.locate()
          const strike=sim.damage.mirrorStrikes?.[side]
          const detail=[id,sign,yaw,heave].join(' ')
          assert(!sim.damage.contact&&!sim.damage.mirrorStrikes?.[-side],'Unrelated banked mirror contact '+detail)
          assert.equal(!!strike,!!expected,'Banked mirror clearance '+detail)
          if(strike){
            touches++
            if(expected.clipped)clipped++
            assert(Math.abs(strike.lensEast-expected.lensEast)<1e-8,'Banked mirror horizontal contact '+detail)
            assert(Math.abs(strike.lensUp-expected.lensUp)<1e-8,'Banked mirror vertical contact '+detail)
          }else cleared++
        }
      }
      assert(touches&&cleared&&clipped,'Banked mirror sweep missed contact transition')
      console.log('Banked mirror sweep',touches,'contacts and',cleared,'clearances, including',clipped,'wall top intersections')
      for(const point of points)Object.assign(point,{y:0,grade:0,bank:0})
      for(const projected of [false,true])for(const side of [-1,1]){
        track.id=projected?'US5':'IT'
        for(const point of points)Object.assign(point,{projectWall:projected?side:0,wallInsetLeft:0,wallInsetRight:0,width:track.width})
        const sim=new Drive(path,car,{damage:false}),model=deformation(rig.body,car,sim)
        const center=side*(track.width+5.48-car.width/2-.005)
        Object.assign(sim,{x:center,z:-30,index:10,totalIndex:10,speed:33,lat:side*4,clock:1})
        sim.locate();assert(!sim.damage.mirrorStrikes,'Disabled mirror contact')
        sim.settings.damage=true;sim.heave=.5;sim.locate();assert(!sim.damage.mirrorStrikes,'Mirror crossed above wall')
        sim.heave=0;sim.locate();model.dent(sim.damage,sim)
        assert(sim.damage.mirrorHits?.[side]>.23&&!sim.damage.mirrorHits[-side],'Missing isolated mirror contact')
        assert(!sim.damage.total&&!sim.damage.contact&&sim.x===center&&sim.speed===33&&sim.lat===side*4,'Mirror touched chassis')
        assert(!rig.body.children.some(mesh=>mesh.geometry?.attributes.panelRest),'Isolated mirror contact activated body scuffs')
        const load=sim.damage.mirrorHits[side]
        const pattern=sim.damage.mirrorHits.pattern[side]
        assert(pattern.localized&&side*pattern.east>0&&pattern.up<0,'Mirror fracture missed low wall contact')
        assert(Math.hypot(pattern.east,pattern.up)<=.390001,'Fracture outside lens')
        sim.locate();model.dent(sim.damage,sim)
        assert.equal(sim.damage.mirrorHits[side],load,'Repeated mirror pressure')
        const signal=sim.damage.mirrorStrikes[side]
        assert(signal.clock===1&&signal.pulse===load,'Mirror feedback missing at first strike')
        sim.clock=1.09;sim.locate()
        assert.equal(signal.clock,1,'Continuous mirror pressure repeated feedback')
        sim.clock=1.23;sim.lat=0;sim.locate()
        assert(signal.clock===1.23&&signal.pulse<=load&&signal.load===load,'New mirror pulse did not preserve peak damage')
        sim.reset(true)
        assert(signal.resetSerial!==sim.resetSerial&&signal.load===load,'Reset inherited mirror vibration or lost damage')
        Object.assign(sim,{x:center,z:-30,index:10,totalIndex:10,speed:33,lat:side*2,clock:1.25})
        sim.locate();model.dent(sim.damage,sim)
        assert(signal.clock===1.25&&signal.resetSerial===sim.resetSerial,'Reset suppressed immediate fresh mirror contact')
        assert.equal(sim.damage.mirrorHits.pattern[side],pattern,'Reset moved the first mirror fracture')
        sim.damage.front=sim.damage.total=.43;model.dent(sim.damage,sim)
        assert(rig.body.children.some(mesh=>mesh.geometry?.attributes.panelRest),'Body damage missing after mirror contact')
        assert.equal(sim.damage.mirrorHits.pattern[side],pattern,'Body damage reset mirror pattern')
        model.restore()
        const flank=side<0?'left':'right'
        sim.damage[flank]=.7;sim.damage.total=.91
        sim.damage.contact={serial:1,sideShock:side*.7,forward:sim.damage.mirrorStrikes[side].forward,right:side*car.width*.5,slideForward:12}
        model.dent(sim.damage,sim)
        assert.equal(sim.damage.mirrorHits.pattern[side].seed,pattern.seed,'Batched body strike moved earlier mirror fracture')
        model.restore()
        const strike=sim.damage.mirrorStrikes[side]
        const contact=(serial,load,shock)=>({serial,sideShock:side*shock,forward:strike.forward,right:side*car.width*.5,mirrorLoad:{[side]:load}})
        const first={front:0,rear:0,left:0,right:0,[flank]:.2,total:.2,contact:contact(1,.26,.2)}
        const second={...first,[flank]:.44,total:.44,contact:contact(2,.78,.3),priorContacts:[first]}
        const stages={...strike,firstLoad:.26,after:0,peakAfter:2,load:.8}
        second.mirrorStrikes={[side]:stages}
        model.dent(second)
        const combined=second.mirrorHits[side],seed=second.mirrorHits.pattern[side].seed
        model.restore()
        first.mirrorStrikes={[side]:{...stages,load:.26,peakAfter:0}}
        model.dent(first)
        model.dent({...second,mirrorStrikes:{[side]:{...stages,load:.78,peakAfter:1}}})
        model.dent(second)
        assert(combined>.8&&Math.abs(combined-second.mirrorHits[side])<1e-7&&seed===second.mirrorHits.pattern[side].seed,'Batched mirror pressure lost intermediate load')
        model.restore()
        const field=new Drive(path,car,{race:true,damage:true}),rival=field.rivals[0]
        deformation(rig.body,car,field)
        field.rivals.length=1;field.traffic=[rival,field.player];field.clock=1
        Object.assign(rival,{distance:30,side:center,speed:33,sideSpeed:0,plan:2,target:center})
        field.updateOpponents(0)
        assert(rival.damage.mirrorStrikes?.[side]?.load>.23&&!rival.damage.mirrorStrikes[-side],'Rival missed wall brush')
        assert(!rival.damage.total&&!rival.damage.contact&&!field.damage.mirrorStrikes,'Rival mirror strike transferred to chassis')
      }
      for(const side of [-1,1])for(const lap of [0,1]){
        const sim=new Drive(path,car,{race:true,damage:false}),model=deformation(rig.body,car,sim)
        const rival=sim.rivals[0],edge=sim.mirrorEdges[side]
        const reach=Math.max(...edge.map(point=>side*point.x))
        const clearance=car.width/2+reach-.02
        assert(clearance>car.width+.025,'Missing protruding mirror in traffic test')
        sim.rivals.length=1;sim.traffic=[rival,sim.player]
        Object.assign(sim,{clock:1,speed:33,lat:side*4,progress:lap*track.length})
        const quarter=-edge[0].z+car.base*.5
        Object.assign(rival,{distance:quarter,side:side*clearance,speed:19,plan:2,target:side*clearance})
        sim.updateOpponents(0);assert(!sim.damage.mirrorStrikes,'Disabled mirror contact in traffic')
        sim.settings.damage=true;sim.heave=1;sim.updateOpponents(0)
        assert(!sim.damage.mirrorStrikes,'Mirror above rival roof')
        sim.heave=0;rival.distance=-edge[0].z+car.length*.62;sim.updateOpponents(0)
        assert(!sim.damage.mirrorStrikes,'Mirror behind rival')
        rival.distance=-edge[0].z;sim.updateOpponents(0)
        assert(!sim.damage.mirrorStrikes,'Recessed window touched mirror')
        rival.distance=quarter;sim.updateOpponents(0);model.dent(sim.damage,sim)
        assert(sim.damage.mirrorHits?.[side]>.23&&!sim.damage.mirrorHits[-side],'Missing mirror contact in traffic')
        assert(!sim.damage.contact&&!rival.damage.contact&&!sim.damage.total&&sim.lat===side*4&&sim.speed===33,'Mirror clipped rival chassis')
        assert(Math.abs(sim.damage.mirrorStrikes[side].slideForward+14)<1e-6,'Wrong rival slide velocity')
        assert(!rival.damage.mirrorStrikes,'Rival mirror touched empty space')
        rival.distance=-quarter;sim.updateOpponents(0)
        const strike=rival.damage.mirrorStrikes?.[-side]
        assert(strike?.load>.23&&!rival.damage.mirrorStrikes[side]&&!rival.damage.total,'Rival mirror failed to touch player quarter panel')
        assert(Math.abs(strike.slideForward-14)<1e-6,'Wrong player slide on rival mirror')
        model.restore()
      }
      for(const side of [-1,1])for(const elapsed of [0,1/120]){
        const sim=new Drive(path,car,{race:true,damage:true}),rival=sim.rivals[0]
        deformation(rig.body,car,sim)
        const spacing=2.14
        sim.rivals.length=1;sim.traffic=[rival,sim.player]
        Object.assign(sim,{clock:1,speed:72,progress:track.length})
        Object.assign(rival,{distance:-.22-12*elapsed,side:side*spacing,speed:12,plan:2,target:side*spacing})
        sim.updateOpponents(elapsed)
        assert.equal(Boolean(sim.damage.mirrorStrikes?.[side]),elapsed>0,'Player mirror swept past rival')
        assert.equal(Boolean(rival.damage.mirrorStrikes?.[-side]),elapsed>0,'Rival mirror swept past player')
        assert(!sim.damage.contact&&!rival.damage.contact,'Swept mirror applied chassis impulse')
      }
      let register=0
      for(const side of [-1,1])for(const slope of [-.12,0,.12])for(const bank of [-.15,0,.15])for(const heading of [-.025,.025]){
        for(const row of points)Object.assign(row,{bank,y:-row.z*slope,grade:slope/Math.hypot(1,slope)})
        const sim=new Drive(path,car,{race:true,damage:true}),rival=sim.rivals[0],spacing=side*2.14
        const point=new Vector3(side*1.08,.962,-.43)
        const edge=[point],samples=[]
        edge.bounds={center:point,radius:0}
        sim.mirrorEdges={threshold:.23,[side]:edge,traffic:(station,height,lateral)=>{samples.push([station,height,lateral]);return 0}}
        sim.rivals.length=1;sim.traffic=[rival,sim.player]
        Object.assign(sim,{clock:1,speed:32,lat:0,progress:30,yaw:heading,roll:side*.033,pitch:-.026,heave:.023})
        Object.assign(rival,{distance:30.17,side:spacing,speed:20,plan:2,target:spacing})
        sim.updateOpponents(0)
        const detail=[side,slope,bank,heading]
        assert.equal(samples.length,1,'Missed traffic pose '+detail)
        function pose(vehicle,yaw){
          const cosine=Math.cos(yaw),sine=Math.sin(yaw)
          const grade=slope*cosine-bank*sine,cross=-slope*sine-bank*cosine
          return {
            road:new Quaternion().setFromEuler(new Euler(Math.atan(grade),-yaw,Math.atan2(cross,Math.hypot(1,grade)),'YXZ')),
            suspension:new Quaternion().setFromEuler(new Euler(vehicle.pitch,0,vehicle.roll))
          }
        }
        const source=pose(sim,heading),target=pose(rival,rival.heading)
        const world=point.clone().applyQuaternion(source.suspension)
        world.y+=sim.heave
        world.applyQuaternion(source.road).sub(new Vector3(spacing,.17*slope-spacing*bank,-.17)).applyQuaternion(target.road.invert())
        world.y-=rival.heave
        world.applyQuaternion(target.suspension.invert())
        const [station,height,lateral]=samples[0]
        assert(Math.hypot(station+world.z,height-world.y,lateral-world.x)<1e-8,'Traffic mirror pose disagrees with mesh '+detail)
        register++
      }
      console.log('Side contacts matched rendered vehicle transforms',register)
      for(const row of points)Object.assign(row,{bank:0,y:0,grade:0})
      let paired=0
      for(const side of [-1,1])for(const speed of [20,45])for(const source of [-.009,0,.009])for(const target of [-.009,0,.009]){
        const sim=new Drive(path,car,{race:true,damage:true}),rival=sim.rivals[0],spacing=side*2.14
        const point=new Vector3(side*1.08,.962,-.43),edge=[point],samples=[]
        edge.bounds={center:point,radius:0}
        const traffic=()=>0
        traffic.sweep=(station,height,lateral,advance,lift,drift)=>{samples.push({height,lift});return false}
        sim.mirrorEdges={threshold:.23,[side]:edge,traffic}
        sim.rivals.length=1;sim.traffic=[rival,sim.player]
        Object.assign(sim,{clock:1,speed,progress:30,heave:0})
        Object.assign(rival,{distance:30.17,side:spacing,speed:20,plan:2,target:spacing,heave:target})
        sim.updateOpponents(1/120,source,0,0)
        const detail=[side,speed,source,target]
        assert.equal(samples.length,1,'Missed suspension in traffic '+detail)
        assert(Math.abs(samples[0].height+samples[0].lift-point.y-source+target)<1e-8,'Wrong relative suspension travel '+detail)
        paired++
      }
      console.log('Paired mirror suspension sweeps',paired)
      let narrow=0
      for(const side of [-1,1]){
        const sim=new Drive(path,car,{race:true,damage:true}),rival=sim.rivals[0]
        deformation(rig.body,car,sim)
        const {traffic}=sim.mirrorEdges,reach=1.08,spacing=2.14
        const outside=(station,level)=>traffic(station,level,-side)+reach-spacing
        let best=0,middle,height
        for(let row=66;row<=94;row++)for(let column=12;column<80;column++){
          const level=row/80,station=column/80,depth=outside(station,level)
          if(depth<=best||outside(station-.075,level)>=0||outside(station+.075,level)>=0)continue
          best=depth;middle=station;height=level
        }
        assert(best>.005,'Missing protrusion for narrow traffic feature '+side)
        const ends=[-1,1].map(direction=>Object.assign(new Vector3(side*reach,height,-.4-direction*.075),{lensEast:side*.3,lensUp:.4*direction}))
        const edge=[...ends]
        edge.bounds={center:new Vector3(side*reach,height,-.4),radius:.075}
        sim.mirrorEdges={threshold:.23,[side]:edge,traffic}
        sim.rivals.length=1;sim.traffic=[rival,sim.player]
        Object.assign(sim,{clock:1,speed:60,progress:30})
        Object.assign(rival,{distance:30.4-middle,side:side*spacing,speed:20,plan:2,target:side*spacing})
        sim.updateOpponents(0)
        assert(!sim.damage.mirrorStrikes,'Mirror traffic endpoints were not clear')
        let origin
        for(const flip of [true,false]){
          edge.rim=flip?[ends[1],ends[0],ends[1]]:[ends[0],ends[1],ends[0]]
          sim.player.damage=sim.damage={front:0,rear:0,left:0,right:0,total:0}
          sim.updateOpponents(0)
          const strike=sim.damage.mirrorStrikes?.[side]
          assert(strike&&Math.abs(strike.lensUp)<.4,'Missing interior contact on rim in traffic '+[side,flip])
          assert(Math.abs(strike.forward-.4-.075*strike.lensUp/.4)<1e-8,'Traffic fracture detached from edge')
          if(origin)assert(Math.abs(origin.lensUp-strike.lensUp)+Math.abs(origin.lensEast-strike.lensEast)<1e-8,'Traffic fracture shifted with vertex order')
          origin=strike
          assert(!sim.damage.contact&&!rival.damage.contact,'Mirror-only edge hit moved chassis')
          narrow++
        }
      }
      console.log('Narrow traffic features touching only edge interiors',narrow)
      let separated=0
      for(const side of [-1,1])for(const lap of [0,1])for(const elapsed of [0,1/600,1/120])for(const direction of [-1,1]){
        const sim=new Drive(path,car,{race:true,damage:true}),rival=sim.rivals[0],spacing=car.width+.56
        deformation(rig.body,car,sim)
        sim.rivals.length=1;sim.traffic=[rival,sim.player]
        Object.assign(sim,{clock:1,speed:72,lat:-side*direction*(spacing-2.08)*120,progress:lap*track.length})
        Object.assign(rival,{distance:-.45-12*elapsed,side:side*spacing,speed:12,plan:2,target:side*spacing})
        sim.updateOpponents(elapsed)
        const detail=[side,lap,elapsed,direction]
        assert.equal(!!sim.damage.mirrorStrikes?.[side],elapsed===1/120&&direction===1,'Lateral mirror sweep missed after separation '+detail)
        assert(!sim.damage.contact&&!rival.damage.contact,'Separated mirror contact moved chassis '+detail)
        separated++
      }
      console.log('Mirror traffic lateral separation and controls',separated)
      let tilted=0
      for(const side of [-1,1])for(const id of ['IT','US9']){
        track.id=id
        const sim=new Drive(path,car,{damage:true}),model=deformation(rig.body,car,sim)
        const edge=sim.mirrorEdges[side],bent=edge.deflected({load:.81})
        const reach=shape=>Math.max(...shape.rim.map(point=>side*point.x))
        const clean=reach(edge),deflected=reach(bent)
        assert(Math.abs(clean-deflected)>1e-6,'No lateral mirror deflection')
        const offset=side*(track.width+5.48-.5*(clean+deflected))
        for(const damaged of [false,true]){
          const damage={front:0,rear:0,left:0,right:0,total:0}
          if(damaged)damage.mirrorStrikes={[side]:{load:.81,clock:0,lastTouch:0,pulse:.81,resetSerial:sim.resetSerial}}
          Object.assign(sim,{x:offset,z:-30,index:10,totalIndex:10,speed:40,lat:side*3,clock:1,damage,heave:-.23})
          sim.locate()
          const strike=damage.mirrorStrikes?.[side]
          assert.equal(strike?.lastTouch===1,damaged?deflected>clean:clean>deflected,'Wrong collision boundary after deflection '+[id,side,damaged])
          assert(!damage.contact&&!damage.total,'Mirror repair probe hit chassis')
          if(damaged)assert.equal(strike.settledLoad,.81,'Lost permanent deflection')
          tilted++
        }
        assert.equal(reach(edge),clean,'Mirror deflection contaminated other drivers')
        model.restore()
      }
      console.log('Deflected and restored mirror wall contacts',tilted)
      let transferred=0
      for(const side of [-1,1])for(const id of ['IT','US9'])for(const direct of [false,true])for(const batched of [false,true]){
        track.id=id
        const sim=new Drive(path,car,{damage:true}),model=deformation(rig.body,car,sim)
        const offset=side*(track.width+5.48-car.width*.5),edge=sim.mirrorEdges[side]
        if(direct){
          Object.assign(sim,{x:offset-side*.008,z:-30,index:10,totalIndex:10,speed:24,lat:side*2,clock:.5})
          sim.locate()
          assert(sim.damage.mirrorStrikes?.[side],'Missing initial mirror shock')
          if(!batched)model.dent(sim.damage,sim)
        }
        for(const clock of [1,2]){
          Object.assign(sim,{x:offset+side*.025,z:-30,index:10,totalIndex:10,speed:12,lat:side*15,clock,yawRate:0,heave:.45})
          sim.locate()
          if(!batched)model.dent(sim.damage,sim)
        }
        if(batched)model.dent(sim.damage,sim)
        const state=sim.damage.mirrorWear?.[side],detail=[side,id,direct,batched]
        assert(state?.load>.23&&!sim.damage.mirrorWear[-side],'Side impact did not tilt the mirror '+detail)
        assert(Math.abs(sim.damage.mirrorHits[side]-state.load)<1e-9,'Visible mirror tilt and collision load disagree '+detail)
        assert(edge.deflected(state)!==edge,'Missing mirror deflection after side impact '+detail)
        model.restore();transferred++
      }
      console.log('Mirror transfer after individual and batched flank impacts',transferred)
      let originsPreserved=0
      for(const side of [-1,1])for(const contacts of [3,5,8]){
        const sim=new Drive(path,car,{damage:true}),model=deformation(rig.body,car,sim)
        const first={serial:1,sideShock:side*.34,right:side*.7,forward:0,slideForward:14,mirrorLoad:{}}
        sim.damage={front:0,rear:0,left:.34,right:.34,total:.34,contact:first}
        model.dent(sim.damage,sim)
        const initial=sim.damage.mirrorHits.pattern[side],history=[]
        for(let index=2;index<=contacts;index++){
          history.push({front:sim.damage.front,rear:sim.damage.rear,left:sim.damage.left,right:sim.damage.right,total:sim.damage.total,corners:sim.damage.corners?.slice(),contact:sim.damage.contact})
          sim.damage.contact={serial:index,sideShock:side*.8,right:side*.72,forward:-.35,slideForward:-17,mirrorLoad:{}}
          sim.damage.total=Math.min(.99,sim.damage.total+.002)
        }
        Object.defineProperty(sim.damage,'priorContacts',{value:history})
        model.dent(sim.damage,sim)
        assert.equal(sim.damage.mirrorHits.pattern[side].seed,initial.seed,'Dense impact history moved first mirror fracture '+[side,contacts])
        assert(Math.abs(sim.damage.mirrorHits.pattern[side].east-initial.east)+Math.abs(sim.damage.mirrorHits.pattern[side].up-initial.up)<1e-12,'Dense contact relocated first crack')
        model.restore();originsPreserved++
      }
      console.log('First mirror fracture retained through dense contacts',originsPreserved)
      let projectedCenters=0
      for(const side of [-1,1])for(const ratio of [0,.12,.49,.72,.91])for(const yaw of [0,Math.PI]){
        track.id='IT'
        const plain=wallClearance(path,car,10,ratio,side,yaw)
        track.id='US9'
        const projected=wallClearance(path,car,10,ratio,side,yaw)
        assert(Math.abs(projected.station-plain.station)+Math.abs(projected.projection-plain.projection)+Math.abs(projected.wallOffset)<1e-8,'Projected flat wall moved contact center')
        projectedCenters++
      }
      console.log('Parallel flat wall contact centers',projectedCenters)
      let gradedCenters=0
      for(const side of [-1,1])for(const ratio of [0,.14,.48,.87])for(const numerator of [-.035,0,.035])for(const travel of [-1,1]){
        const spacing=[-5.9,-3.4,-1.1,0,1.65,3.08,5.7],origin=ratio*spacing[4]
        for(const [index,station] of spacing.entries()){
          const row=points[index+7]
          row.z=-30-station
          row.width=track.width+numerator*station
        }
        const yaw=Math.atan(side*numerator)+(travel<0?Math.PI:0)
        const hit=wallClearance(path,car,10,ratio,side,yaw)
        const expected=-numerator*car.width*.5/Math.hypot(1,numerator)
        const position=expected+origin,segment=spacing.findIndex(station=>station>=position)
        const part=(position-spacing[segment-1])/(spacing[segment]-spacing[segment-1])
        const station=(segment-4+part-ratio)*step
        const detail=[side,ratio,numerator,travel]
        assert(Math.abs(hit.station-expected)<1e-8,'Projected center on unequal wall spans '+detail)
        assert(Math.abs(hit.wallOffset-station)<1e-8,'Projected scrape shifted across unequal wall spans '+detail)
        assert(Math.abs(hit.projection-side*car.width*.5/Math.hypot(1,numerator))<1e-8,'Projected scrape tilted '+detail)
        gradedCenters++
      }
      console.log('Parallel tapered wall contacts on unequal spans',gradedCenters)
      let aligned=0
      for(const side of [-1,1])for(const ratio of [0,.14,.48,.87])for(const slope of [-.075,-.035,.035,.075])for(const travel of [-1,1]){
        for(const [index,row] of points.entries()){
          row.z=-index*step;row.width=track.width+slope*(index-10)*step
        }
        const yaw=Math.atan(side*slope)+(travel<0?Math.PI:0)
        track.id='US9'
        const projected=wallClearance(path,car,10,ratio,side,yaw)
        track.id='IT'
        const reference=wallClearance(path,car,10,ratio,side,yaw)
        const detail=[side,ratio,slope,travel]
        for(const field of ['margin','projection','station','taper']){
          assert(Math.abs(projected[field]-reference[field])<1e-8,'Parallel contact discrepancy '+field+' '+detail)
        }
        aligned++
      }
      console.log('Aligned ordinary and projected tapered walls',aligned)
    }
    if(screenMesh&&!low){
      const offset=car.width*.5
      for(const offsets of [[],[offset,-offset]]){
        const screen=checkScreenMesh(rig.body,car,damage,undefined,...offsets)
        if(!screen.available)break
        assert(screen.correct,car.name+' windshield projection '+JSON.stringify(screen.detail))
        screens.push(screen)
      }
    }
    const materials=process.argv.includes('--materials')?checkDamageMaterials(rig,car,low,damage):null
    const lamps=process.argv.includes('--lamp-mesh')&&car.type!=='F'?checkLampSurface(rig.body,car,low,damage):null
    if(lamps)assert.deepEqual(lamps.misses,[],car.name+' lamp mesh '+JSON.stringify(lamps.misses))
    const single=process.argv.includes('--angles'),paired=process.argv.includes('--paired-angles')
    const angles=single||paired?checkImpactAngles(rig.body,car,damage,single,paired):null
    const joints=process.argv.includes('--joints')?checkJoints(rig.body,car,damage):null
    if(!process.argv.includes('--snapshots')){
      dispose(rig.root)
      return {total:0,saved:0,angles,lamps,joints,materials}
    }
    const meshes=rig.body.children.filter(mesh=>mesh.isMesh)
    const buffers=meshes.flatMap(({geometry})=>[geometry.attributes.position.array,geometry.attributes.normal.array])
    const key=car.name+(low?' rival':' player')
    function hash(){
      const digest=createHash('sha256')
      for(const buffer of buffers)digest.update(buffer)
      return digest.digest('hex')
    }
    const before=hash()
    const metadata=()=>meshes.flatMap(({geometry,material})=>[
      geometry.boundingBox,geometry.boundingSphere,material.onBeforeCompile,material.customProgramCacheKey,
      material.userData.headLight,material.userData.tailLight,material.userData.beamTilt
    ])
    const initial=metadata()
    function restored(state,phase){
      assert.equal(hash(),before,key+' geometry changed after '+phase)
      for(const [index,entry] of metadata().entries())assert.equal(entry,initial[index],key+' stale mesh metadata after '+phase+' at '+index)
      assert(!('endCompression' in rig.body.userData),key+' bumper compression survived '+phase)
      assert(!('windshieldHits' in state),key+' windshield projection survived '+phase)
    }
    let copied=0,total=0
    for(const buffer of buffers){
      total+=buffer.byteLength
      buffer.slice=(...args)=>{
        const result=Float32Array.prototype.slice.apply(buffer,args)
        copied+=result.byteLength
        return result
      }
    }
    damage.dent({front:.76,total:.76})
    const saved=total-copied
    assert.notEqual(hash(),before,key+' missed front impact')
    const impact={front:.99,left:.96,right:.81,rear:.89,total:1}
    damage.dent(impact)
    assert(copied<=total,key+' redundant snapshots')
    damage.restore()
    restored(impact,'repair')
    for(const buffer of buffers)delete buffer.slice
    for(const disabled of [true,false]){
      const fresh=deformation(rig.body,car)
      fresh.dent(impact)
      assert(rig.body.userData.endCompression,key+' missing second-session deformation')
      if(disabled)fresh.dent(impact,{settings:{damage:false}})
      else fresh.dent({total:0})
      restored(impact,disabled?'disabling damage':'zero damage')
    }
    dispose(rig.root)
    return {total,saved,angles,lamps,joints,materials}
  }
  const screensOnly=screenMesh&&meshChecks.length===1
  for(const low of screensOnly?[false]:[false,true]){
    mirrors=0
    let original=0,savings=0,impacts=0,triangles=0,minimum=1,samples=0,maximum=0,replayed=0
    let same=0,cross=0,paint=0,glass=0,followers=0,restBytes=0,largest=0,model
    let windows=0
    for(const car of cars){
      const {total,saved,angles,lamps,joints,materials}=probe(car,low)
      if(materials){
        paint+=materials.paint;glass+=materials.glass;followers+=materials.followers
        restBytes+=materials.restBytes
        if(materials.restBytes>largest){largest=materials.restBytes;model=car.name}
      }
      original+=total;savings+=saved
      if(joints){same+=joints.same;cross+=joints.cross}
      if(lamps){
        samples+=lamps.samples;replayed+=lamps.replayed;maximum=Math.max(maximum,lamps.error)
        windows+=lamps.windows
      }
      if(angles){
        impacts+=angles.impacts;triangles+=angles.triangles
        minimum=Math.min(minimum,angles.minimum)
      }
      global.gc?.()
    }
    if(mirrorMesh)console.log(low?'Rivals':'Players',mirrors,'independent mirror panes checked for tilt, seal and repair')
    if(!low&&projections)console.log('Checked',projections,'mirror contact profile samples against side rays')
    if(!low&&origins)console.log('Checked',origins,'mirror crack origins against actual lens UV triangles')
    if(paint)console.log(low?'Rivals':'Players',paint,'scuffed finishes,',glass,'glazing materials and',followers,'moving liners')
    if(paint)console.log('Additional scuff vertex buffer bytes per model, mean',Math.round(restBytes/cars.length),'peak',largest,model)
    if(same||cross)console.log(low?'Rivals':'Players',same,'same-material joints and',cross,'cross-material joints stayed closed')
    if(samples)console.log(low?'Rivals':'Players',samples,'lamp anchors,',replayed,'replayed in batches, maximum projection error (mm)',maximum*1000)
    if(samples)console.log(windows,'glass meshes retained original fracture coordinates after repeated impacts')
    if(impacts)console.log(cars.length,low?'rivals':'players',impacts,'offset impacts',triangles,'deformed triangles, minimum projection ratio',minimum.toFixed(5))
    if(original)console.log(cars.length,low?'rivals':'players','restored, first-hit snapshot savings',savings,'of',original,'bytes',(savings/original*100).toFixed(2)+'%')
  }
  if(screenMesh){
    if(!screens.length){console.log('No windshield sampler on the selected vehicles');return}
    const total=field=>screens.reduce((sum,screen)=>sum+screen[field],0)
    console.log(total('interior'),'of',2*screens.length,'windshield impacts projected between vertices')
    console.log(new Set(screens.map(screen=>screen.id)).size,'windshields,',screens.length,'impact pairs,',total('growth'),'growth checks,',total('rays'),'rays,',total('forks'),'forks,',total('rings'),'rings, max error (mm)',1000*Math.max(...screens.map(screen=>screen.error)))
  }
}

async function lampMatrices(){
  const {lampSlope}=await import('./crumple.js')
  const {tailLamps,headLamps}=await import('./reflection-hulls.js')
  const {Mesh,Group,MeshBasicMaterial,BufferGeometry,Float32BufferAttribute,InterleavedBuffer,InterleavedBufferAttribute,Vector3,Vector4}=await import('three')
  let worst=0
  for(const front of [false,true])for(const side of [0,1])for(const reversed of [false,true]){
    const lamp={x:side?.625:-.625,y:.5,z:front?-2:2,w:.125}
    for(const slices of [1,8,32]){
      const rest=[],bent=[]
      for(const start of [-.125,0]){
        const count=start<0?slices:1
        for(let column=0;column<count;column++){
          const corners=[[0,0],[1,0],[1,1],[1,1],[0,1],[0,0]]
          for(const [step,row] of reversed?corners.reverse():corners){
            const east=start+.125*(column+step)/count,up=(row-.5)*.125
            const shift=.03125+east*.0625-up*.046875
            rest.push(lamp.x+east,lamp.y+up,lamp.z)
            bent.push(lamp.x+east,lamp.y+up,lamp.z+(front?shift:-shift))
          }
        }
      }
      const geometry=new BufferGeometry(),material=new MeshBasicMaterial(),tilt=new Vector4(0,0,0,0)
      geometry.setAttribute('position',new Float32BufferAttribute(bent,3))
      lampSlope([{geometry,material,position:new Float32Array(rest)}],material,lamp,front,side,tilt)
      const expected=(rise,width)=>rise/(1+.00016*12/(width*width))
      worst=Math.max(worst,Math.abs(tilt.getComponent(2*side)-expected(.0625,.25)),Math.abs(tilt.getComponent(2*side+1)-expected(-.046875,.125)))
      assert.equal(tilt.getComponent(2-2*side),0)
      assert.equal(tilt.getComponent(3-2*side),0)
      geometry.dispose();material.dispose()
    }
  }
  assert(worst<1e-9,'Lamp tilt depends on triangle density or winding '+worst)
  console.log('Maximum area-weighted lamp slope error across asymmetric subdivisions',worst)
  let checked=0
  for(const front of [true,false])for(const indexed of [true,false])for(const transform of ['identity','rotated','mirrored']){
    const vertices=[],indices=[]
    for(const side of [-1,1]){
      const start=vertices.length/3
      for(const [along,up] of [[0,0],[1,0],[0,1],[1,1]])vertices.push(side*(.46+along*.28),.41+up*.12,(front?-1:1)*(2+.024*along+.01*up))
      for(const slot of [0,1,2,2,1,3])indices.push(start+slot)
    }
    const data=indexed?vertices:indices.flatMap(index=>vertices.slice(index*3,index*3+3))
    function sample(interleaved){
      const body=new Group(),geometry=new BufferGeometry(),material=new MeshBasicMaterial({color:front?0xf3feff:0xd41020})
      const mesh=new Mesh(geometry,material),read=front?headLamps:tailLamps
      body.userData.stopLens=material;body.add(mesh)
      const attribute=interleaved?new InterleavedBufferAttribute(new InterleavedBuffer(new Float32Array(data),3),3,0):new Float32BufferAttribute(data,3)
      geometry.setAttribute('position',attribute)
      if(indexed)geometry.setIndex(indices)
      if(transform==='rotated'){mesh.rotation.set(.031,.042,-.083);mesh.position.set(.02,.08,.03)}
      if(transform==='mirrored')mesh.scale.x=-1
      mesh.updateMatrix()
      const values=[]
      for(let step=0;step<3;step++){
        if(step===1){
          for(let slot=0;slot<attribute.count;slot++)if(attribute.getX(slot)>0)attribute.setZ(slot,attribute.getZ(slot)+(front?.09:-.09))
          attribute.needsUpdate=true
        }
        if(step===2){mesh.rotation.y+=.024;mesh.position.y+=.01}
        const group=read(body),revision=group.revision
        assert.equal(read(body).revision,revision)
        const axis=new Vector3().fromBufferAttribute(attribute,0).applyMatrix4(mesh.matrix)
        const lamp=group.lamps[axis.x<0?0:front?1:2]
        assert(lamp.w>0&&Math.abs(lamp.x-axis.x)<=lamp.w+.00001)
        values.push(JSON.stringify([group.lamps,group.profiles,group.heights,group.exposure]))
      }
      assert.notEqual(values[0],values[1]);assert.notEqual(values[1],values[2])
      geometry.dispose();material.dispose()
      return values
    }
    assert.deepEqual(sample(false),sample(true))
    checked+=3
  }
  console.log(checked,'lamp groups checked against interleaved coordinates, including damage and matrix updates')
}

async function check(){
  if(process.argv.includes('--lamp-matrices'))return lampMatrices()
  const meshChecks=['--snapshots','--angles','--paired-angles','--lamp-mesh','--joints','--materials','--screen-mesh','--mirror-mesh']
  const offline=['--panels','--tyres',...meshChecks]
  if(process.argv.some(arg=>offline.includes(arg))){
    const {cars}=await import('./catalog.js')
    const ids=process.argv.slice(2).filter(arg=>!offline.includes(arg)).map(Number)
    const targets=ids.length?cars.filter(car=>ids.includes(car.id)):cars
    assert.equal(targets.length,ids.length||cars.length,'Unknown or duplicated vehicle ID')
    if(process.argv.includes('--tyres'))await tyreContacts(targets)
    if(process.argv.includes('--panels')){
      const {checkPanels}=await import('./damage-panels.js')
      for(const car of targets){
        try{checkPanels(car)}catch(error){throw Error(car.name+': '+error.message,{cause:error})}
      }
      console.log('Checked synthetic panel deformation for',targets.length,'vehicle profiles without a browser')
    }
    const selected=meshChecks.filter(option=>process.argv.includes(option))
    if(selected.length)await snapshots(targets,selected)
    return
  }
  const {chromium}=require('playwright-core')
  const {build}=require('esbuild')
  const profile=process.argv.includes('--profile')
  const captureNormals={name:'capture-panel-rotation',setup(builder){
    if(profile&&process.env.DAMAGE_REFLECTIONS)builder.onLoad({filter:/[\\/]reflection-hulls\.js$/},()=>({contents:require('node:fs').readFileSync(process.env.DAMAGE_REFLECTIONS,'utf8')}))
    builder.onLoad({filter:/[\\/]audio\.js$/},({path})=>({contents:require('node:fs').readFileSync(path,'utf8')+'\nexport {collisionEvents,pausedDamage,RaceAudio}'}))
    builder.onLoad({filter:/[\\/]crumple\.js$/},({path})=>{
      let source=require('node:fs').readFileSync(profile&&process.env.DAMAGE_SOURCE||path,'utf8')
      if(profile){
        source=source.replace('const {lamps}=front?headLamps(body):tailLamps(body)','const started=performance.now();const {lamps}=front?headLamps(body):tailLamps(body);window.lampStep(front,performance.now()-started)')
        for(const [name,marker] of Object.entries({
          shape:'const affected=(front?1:0)',brace:'repairCache=bracePanels(',
          normals:'compression.set(0,0,0,0)\n    for(const panel',lights:'body.userData.endCompression=compression'
        })){
          source=source.replaceAll('\r\n','\n')
          assert(source.includes(marker),name)
          source=source.replace(marker,'window.dentStep("'+name+'");'+marker)
        }
        return {contents:source+'\nexport {lensAnchor}',loader:'js'}
      }
      const marker='function smoothPanel(panel){'
      assert(source.includes(marker))
      return {contents:source.replace(marker,marker+'window.recordPanelNormals(panel);')+'\nexport {lensAnchor}',loader:'js'}
    })
  }}
  const bundle=await build({plugins:[captureNormals],stdin:{resolveDir:__dirname,contents:`
    import {cars,route,tracks} from './catalog.js'
    import {Drive} from './drive.js'
    import {collisionEvents,pausedDamage,RaceAudio} from './audio.js'
    import {cockpit} from './cockpit.js'
    import {CanvasTexture,EquirectangularReflectionMapping,SRGBColorSpace,BoxGeometry} from 'three'
    import {vehicle,dispose} from './models.js'
    import {deformation,lensAnchor} from './crumple.js'
    import {headLamps,tailLamps} from './reflection-hulls.js'
    import {checkPanels,checkPanelLayout,triangleCross,checkLampSurface,checkScreenMesh,checkRays} from './damage-panels.js'
    import {glassThreshold} from './scrape.js'
    import {wetFinish,updateWetFinish} from './vehicle-finish.js'
    import {Color,Vector3,Quaternion,WebGLRenderer,Scene,PerspectiveCamera,HemisphereLight,DirectionalLight,Mesh,MeshPhysicalMaterial,MeshStandardMaterial,BufferGeometry,Float32BufferAttribute,Group} from 'three'
    const path=route(tracks.find(track=>track.id==='IT'))
    const rotated=new WeakMap()
    window.recordPanelNormals=panel=>{
      const geometry=panel.geometry,normals=geometry.attributes.normal.array
      let snapshot=rotated.get(geometry)
      if(!snapshot){snapshot=new Float32Array(normals.length);rotated.set(geometry,snapshot)}
      snapshot.set(normals)
    }
    const scene=new Scene(),camera=new PerspectiveCamera(38,1.6,0.1,30)
    const sun=new DirectionalLight(0xfff4ed,3.4)
    sun.position.set(3,5,-3)
    scene.add(sun,new HemisphereLight(0xf6faff,0x747476,1.7))
    camera.position.set(4,1.6,-4.4);camera.lookAt(0,0.64,0)
    const renderer=new WebGLRenderer({preserveDrawingBuffer:true})
    renderer.setSize(384,240,false)
    const graphics=renderer.getContext(),allocated=new WeakMap()
    const allocate=graphics.bufferData.bind(graphics)
    graphics.bufferData=(target,data,...args)=>{
      allocate(target,data,...args)
      if(target===graphics.ARRAY_BUFFER&&ArrayBuffer.isView(data))allocated.set(data,graphics.getParameter(graphics.ARRAY_BUFFER_BINDING))
    }
    function readBack(car,uploads,phase){
      const previous=graphics.getParameter(graphics.COPY_READ_BUFFER_BINDING)
      try{
        for(const [index,{buffer}] of uploads.entries()){
          const handle=allocated.get(buffer.array)
          if(!handle)throw Error(car.name+' unallocated attribute '+index)
          const actual=new buffer.array.constructor(buffer.array.length)
          graphics.bindBuffer(graphics.COPY_READ_BUFFER,handle)
          graphics.getBufferSubData(graphics.COPY_READ_BUFFER,0,actual)
          if(graphics.getError()!==graphics.NO_ERROR)throw Error(car.name+' WebGL readback failed')
          for(let offset=0;offset<actual.length;offset++)if(actual[offset]!==buffer.array[offset]){
            throw Error(car.name+' stale WebGL buffer '+index+' at '+offset+' after '+phase)
          }
        }
      }finally{graphics.bindBuffer(graphics.COPY_READ_BUFFER,previous)}
    }
    function scuffBuffers(car,body){
      const uploads=[]
      for(const {geometry} of body.children){
        const rest=geometry?.attributes.panelRest
        if(rest&&rest!==geometry.attributes.position)uploads.push({buffer:rest})
        if(geometry?.attributes.glassPane)uploads.push({buffer:geometry.attributes.glassPane})
      }
      if(!uploads.length)throw Error(car.name+' did not allocate scuff coordinates')
      readBack(car,uploads,'damage coordinate upload')
      const handles=uploads.map(({buffer})=>allocated.get(buffer.array))
      return ()=>{
        if(handles.some(handle=>graphics.isBuffer(handle)))throw Error(car.name+' leaked a scuff coordinate buffer')
      }
    }
    function render(root){
      const context=renderer.getContext(),width=context.drawingBufferWidth,height=context.drawingBufferHeight
      const data=new Uint8Array(width*height*4)
      scene.add(root);renderer.render(scene,camera);scene.remove(root)
      context.readPixels(0,0,width,height,context.RGBA,context.UNSIGNED_BYTE,data)
      if(context.getError()!==context.NO_ERROR||context.isContextLost())throw Error('Damage rendering failed')
      return data
    }
    function changedPixels(before,after){
      let count=0
      for(let channel=0;channel<before.length;channel+=4){
        if(Math.abs(before[channel]-after[channel])+Math.abs(before[channel+1]-after[channel+1])+Math.abs(before[channel+2]-after[channel+2])>12)count++
      }
      return count
    }
    function impacts(car){
      const sim=new Drive(path,car,{damage:true,wet:false,race:false})
      const states=[]
      for(const [speed,side,yaw] of [[14,1,0.48],[38,-1,-0.83],[29,1,2.12]]){
        const previous=sim.damage.total
        sim.reset()
        if(sim.damage.total!==previous)throw Error(car.name+' reset erased damage')
        const road=sim.road,across=side*(road.width+5.46)
        Object.assign(sim,{x:road.x+road.rx*across,z:road.z+road.rz*across,yaw:road.yaw+yaw,speed})
        sim.locate()
        if(!(sim.damage.total>previous&&sim.impact>0))throw Error(car.name+' no contact impulse')
        if(!sim.damage.contact?.wall||sim.damage.contact.serial!==states.length+1)throw Error(car.name+' missing wall contact')
        const {contact}=sim.damage,pose=contact.pose
        const station=sim.progress+contact.forward*Math.cos(yaw)-contact.right*Math.sin(yaw)
        if(!pose||pose.side!==side||!Number.isFinite(pose.wallStation+pose.heave+pose.pitch+pose.roll)||Math.abs(station-pose.wallStation)>1e-6)throw Error(car.name+' unstable wall contact pose')
        if(Object.keys(sim.damage).includes('priorContacts')||(sim.damage.priorContacts?.length??0)!==states.length)throw Error(car.name+' invalid contact history')
        for(const [index,entry] of (sim.damage.priorContacts??[]).entries()){
          if(entry.contact!==states[index].contact||['front','rear','left','right'].some(face=>entry[face]!==states[index][face]))throw Error(car.name+' contact history overwritten')
        }
        states.push({...sim.damage,contact:sim.damage.contact})
      }
      return states
    }
    function repeatedHits(){
      return [
        {front:0.91,rear:0.43,left:0.38,right:0.12,total:0.994},
        {front:0.24,rear:0.97,left:0.22,right:0.94,total:0.997},
        {front:1,rear:0.88,left:0.96,right:0.91,total:1},
        {front:0.72,rear:1,left:1,right:0.76,total:1},
        {front:0.98,rear:0.31,left:0.67,right:1,total:1}
      ]
    }
    window.dentProfile=index=>{
      const car=cars[index],rig=vehicle(car,car.color),damage=deformation(rig.body,car)
      const meshes=rig.body.children.filter(mesh=>mesh.isMesh),rows=[]
      const steps=repeatedHits(),cases=[...impacts(car),...steps,...steps]
      const start=render(rig.root)
      let stamp,phase,times
      window.lampStep=(front,elapsed)=>{times[front?'head':'tail']=elapsed}
      window.dentStep=next=>{
        const now=performance.now()
        times[phase]=now-stamp
        phase=next;stamp=now
      }
      function hash(data,seed=2166136261){
        const words=new Uint32Array(data.buffer,data.byteOffset,data.byteLength/4)
        for(let item=0;item<words.length;item++)seed=Math.imul(seed^words[item],16777619)
        return seed>>>0
      }
      for(const state of cases){
        times={};phase='setup';stamp=performance.now()
        const begin=stamp
        damage.dent(state)
        window.dentStep('display')
        const total=stamp-begin
        const pixels=render(rig.root)
        window.dentStep('identical')
        damage.dent(state)
        window.dentStep('verification')
        let position=0,normal=0
        for(const mesh of meshes){
          position=hash(mesh.geometry.attributes.position.array,position)
          normal=hash(mesh.geometry.attributes.normal.array,normal)
        }
        const lights=[headLamps(rig.body),tailLamps(rig.body)].flatMap(group=>[...group.lamps,...group.profiles,group.heights,group.lens?.material.userData.beamTilt].flatMap(vector=>vector?.toArray()??[]))
        const row={step:rows.length,total,...times,position,normal,pixels:hash(pixels),lampHash:hash(new Float64Array(lights))}
        for(const key of ['total','setup','shape','brace','normals','lights','head','tail','display','identical'])row[key]=Math.round((row[key]??0)*10)/10
        rows.push(row)
      }
      damage.restore()
      if(hash(start)!==hash(render(rig.root)))throw Error(car.name+' repair mismatch')
      dispose(rig.root)
      return rows
    }
    function splitContact(car){
      const panel=new BufferGeometry(),body=new Group(),paint=new MeshPhysicalMaterial()
      const height=car.height*0.30,depth=-car.length/2,offset=car.width*0.38
      const points=[]
      for(const point of [-offset,0,offset])points.push(point,height,depth,point+0.025,height,depth,point,height+0.025,depth)
      for(const sample of [.17,.44]){
        const station=car.height*sample
        points.push(0,station,depth,.025,station,depth,0,station+.025,depth)
      }
      panel.setAttribute('position',new Float32BufferAttribute(points,3));panel.computeVertexNormals()
      body.add(new Mesh(panel,paint))
      const rig=deformation(body,car),position=panel.attributes.position
      const dent=(front,right)=>rig.dent({front,total:front,contact:{right,forward:-depth}})
      dent(0.4,-offset)
      const first=position.getZ(0)
      if(first<=position.getZ(6))throw Error(car.name+' first contact missed the left side')
      dent(0.8,offset)
      if(position.getZ(0)<=first||position.getZ(6)<=first)throw Error(car.name+' prior dent moved across nose')
      const middle=position.getZ(3)
      const shader={uniforms:{},vertexShader:'',fragmentShader:''}
      paint.onBeforeCompile(shader,renderer)
      const uniforms=shader.uniforms
      if(Math.abs(uniforms.panelCenters.value.x+offset)>1e-6||Math.abs(uniforms.secondaryCenters.value.x-offset)>1e-6||uniforms.secondaryDamage.value.x!==0.4)throw Error(car.name+' paint did not retain both contacts')
      rig.restore();dent(0.8,0)
      if(position.getZ(3)-middle<0.01)throw Error(car.name+' two separate contacts collapsed to one')
      function heightDent(front,right,paintRise){
        rig.dent({front,total:front,contact:{right,forward:-depth,paintRise}})
        return [position.getZ(9),position.getZ(12)]
      }
      rig.restore()
      const below=heightDent(.77,0,-.125)
      rig.restore()
      const above=heightDent(.77,0,.125)
      if(!(above[1]>below[1]+.001&&below[0]>above[0]+.001))throw Error('Front panel ignored impact height')
      rig.restore()
      heightDent(.4,-offset,-.07);heightDent(.8,offset,.082)
      if(Math.abs(uniforms.panelRise.value.x+.07)>1e-7||Math.abs(uniforms.secondaryRise.value.x-.082)>1e-7)throw Error('Dents lost distinct vertical offsets')
      const displaced=position.array.slice()
      rig.dent({front:.8,rear:.32,total:.9})
      if(displaced.some((value,index)=>value!==position.array[index]))throw Error('Unlocated rear impact moved previous front dents')
      if(Math.abs(uniforms.panelRise.value.x+.07)>1e-7||Math.abs(uniforms.secondaryRise.value.x-.082)>1e-7)throw Error('Unlocated rear impact erased front paint marks')
      const positions=uniforms.panelCenters.value.x,second=uniforms.secondaryCenters.value.x
      rig.dent({front:.96,rear:.32,total:.98})
      if(uniforms.panelCenters.value.x!==positions||uniforms.secondaryCenters.value.x!==second||Math.abs(uniforms.secondaryDamage.value.x-.48)>1e-6)throw Error('Unlocated third impact erased the original split')
      if(Math.abs(uniforms.panelRise.value.x+.07)>1e-7||Math.abs(uniforms.secondaryRise.value.x-.082)>1e-7)throw Error('Unlocated third impact moved front paint marks')
      function rub(speed,count){
        rig.restore()
        const road=path.get(0),damage={front:.4,right:.6,total:.8}
        const driver={car,road,damage,settings:{damage:true},speed,clock:0,yaw:road.yaw,progress:0,side:road.width+5.48-car.width*.5,path,lat:0,yawRate:0}
        rig.dent(damage,driver)
        const shader={uniforms:{},vertexShader:'',fragmentShader:''}
        paint.onBeforeCompile(shader,renderer)
        const [front,rear,left,right]=shader.uniforms.wallScrapes.value
        const version=position.version
        for(let frame=1;frame<=count;frame++){
          driver.clock=.2*frame/count;rig.dent(damage,driver)
        }
        const mark=right.clone()
        driver.side=0;driver.clock+=.025;rig.dent(damage,driver)
        if(front.z||rear.z||left.z||!mark.equals(right)||position.version!==version)throw Error('Wall rub changed side, faded or uploaded a mesh')
        rig.restore()
        if(right.z)throw Error('Repair left wall rub in place')
        return mark
      }
      const forward=rub(26,6),fast=rub(26,24),reverse=rub(-26,6)
      if(forward.z<=0||Math.abs(forward.z-fast.z)>1e-6||forward.x<=reverse.x)throw Error('Wall rub direction or frame-rate dependence')
      function bounce(normalForward,normalRight,slide,opponent,site){
        const contact={wall:true,right:Math.sign(normalRight)*car.width*.5,forward:Math.sign(normalForward)*car.length*.5,speed:9,normalForward,normalRight,
          slideForward:-9*normalForward+slide*normalRight,slideRight:-9*normalRight-slide*normalForward}
        const damage={front:.5,total:.5,contact}
        const driver={damage,speed:0,roll:.02,pitch:-.02,side:site?.side??0,road:path.get(0),heading:0,distance:site?.station}
        const sim={car,clock:0,path,settings:{damage:true,wet:site?.wet},...opponent?{}:driver}
        if(site)sim.path={...path,step:1,track:{...path.track,id:site.id,length:5807}}
        const draw=()=>rig.dent(damage,sim,opponent?driver:null)
        draw()
        const shader={uniforms:{},vertexShader:'',fragmentShader:''}
        paint.onBeforeCompile(shader,renderer)
        const rubs=shader.uniforms.wallScrapes.value,first=rubs.map(mark=>mark.clone()),version=position.version
        const pigments=shader.uniforms.wallPigments.value
        const passes=shader.uniforms.wallPasses
        if(passes.value!==(slide?normalRight?2:1:0))throw Error('Wall shader pass count mismatch')
        if(site){
          const mark=pigments[normalRight>0?3:2]
          const paint=new Color(mark.x,mark.y,mark.z).getHex()
          if(paint!==site.color||shader.uniforms.solidWall.value!==site.solid||mark.w!==site.adhesion)throw Error('Wall pigment mismatch at '+site.id)
          const height=shader.uniforms.panelRise.value.x+shader.uniforms.panelSize.value.z*.54
          const world=.008+Math.cos(driver.pitch)*(height*Math.cos(driver.roll)+contact.right*Math.sin(driver.roll))+contact.forward*Math.sin(driver.pitch)
          if(Math.abs(world-(site.solid?.469:.442))>1e-6)throw Error('Wall deformation is not at the contact height')
        }
        if(!slide&&pigments.some(mark=>mark.w))throw Error('Normal impact transferred wall pigment')
        draw();sim.clock=.03;draw()
        if(position.version!==version||rubs.some((mark,index)=>!mark.equals(first[index])))throw Error('Repeated or paused wall impact')
        rig.restore()
        if(rubs.some(mark=>mark.lengthSq()))throw Error('Repair left wall impact marks')
        if(passes.value||pigments.some(mark=>mark.lengthSq()))throw Error('Repair left wall pigment')
        return first
      }
      const rightHit=bounce(0,1,-28,false),leftHit=bounce(0,-1,28,true)
      if(!(rightHit[3].z>0&&rightHit[3].w>0&&rightHit[3].equals(leftHit[2]))||rightHit[2].z||leftHit[3].z)throw Error('Lost isolated wall scrape')
      const frontHit=bounce(1,0,-19,false),backHit=bounce(-1,0,-19,true)
      if(!(frontHit[0].z>0&&frontHit[0].w>0&&frontHit[0].z===backHit[1].z&&frontHit[0].x>backHit[1].x)||frontHit[1].z||backHit[0].z)throw Error('Bumper scrape reversed or missing')
      if(bounce(.8,.6,0,false).some(mark=>mark.z))throw Error('A normal impact created sliding damage')
      const corner=bounce(.8,.6,23,true)
      if(!(corner[0].z>corner[3].z&&corner[3].z>0)||corner[1].z||corner[2].z)throw Error('Oblique wall scrape missed its corner')
      for(const id of ['CA','AZ','US9','US7','US8'])bounce(0,1,-28,false,{id,color:0xf2f3ef,solid:true,adhesion:1})
      bounce(0,1,-28,false,{id:'CA',color:0xf2f3ef,solid:true,wet:true,adhesion:.36})
      bounce(0,1,-28,false,{id:'US5',color:0x669fd1,solid:false,wet:true,adhesion:.64})
      for(const side of [-1,1])bounce(0,side,-28,true,{id:'JP',station:5807+2568,side,color:side>0?0xff6d0e:0xe6e8e5,solid:false,adhesion:1})
      function wash(id,wet,speed,frames,station=0){
        const contact={wall:true,right:car.width*.5,forward:0,speed:9,normalForward:0,normalRight:1,slideRight:-9,slideForward:-28}
        const state={right:.46,total:.46,contact}
        const sim={clock:0,speed,progress:station,path:{track:tracks.find(track=>track.id===id)},settings:{damage:true,wet},damage:state}
        rig.dent(state,sim)
        const shader={uniforms:{},vertexShader:'',fragmentShader:''}
        paint.onBeforeCompile(shader,renderer)
        const pigment=shader.uniforms.wallPigments.value[3],rub=shader.uniforms.wallScrapes.value[3]
        const start=pigment.w,scar=rub.clone(),version=position.version
        for(let frame=0;frame<=frames;frame++){
          sim.clock=frame*48/frames;rig.dent(state,sim)
          if(!frame&&pigment.w!==start)throw Error('Wash advanced during pause')
        }
        if(!scar.equals(rub)||version!==position.version)throw Error('Rain washed out permanent abrasion')
        const fraction=pigment.w/start
        rig.restore()
        return fraction
      }
      const slow=wash('CA',true,0,10),fastWash=wash('CA',true,52,10),fine=wash('CA',true,52,480)
      if(!(fastWash>0&&fastWash<slow&&slow<1&&Math.abs(fastWash-fine)<1e-6))throw Error('Water erosion rate mismatch')
      if(wash('CA',false,52,10)!==1||wash('CA',true,52,10,1740)!==1||wash('US5',true,52,10)<=fastWash)throw Error('Shelter or wall material ignored during wash')
      const sameSide={right:.5,total:.5}
      const driver={clock:0,speed:0,settings:{damage:true},damage:sameSide}
      function brush(forward,heave){
        driver.heave=heave
        sameSide.contact={wall:true,right:car.width*.5,forward,speed:9,normalForward:0,normalRight:1,slideRight:-9,slideForward:-14}
        rig.dent(sameSide,driver)
      }
      brush(1.36,.02)
      const damageShader={uniforms:{},vertexShader:'',fragmentShader:''}
      paint.onBeforeCompile(damageShader,renderer)
      const scars=damageShader.uniforms.wallScrapes.value,rise=damageShader.uniforms.wallRise.value
      const initial=scars[3].clone()
      brush(-1.13,-.02)
      if(damageShader.uniforms.wallPasses.value!==4)throw Error('Secondary side rub not rendered')
      if(!scars[3].equals(initial)||!scars[7].z||scars[3].y>=scars[7].x||rise[3]<=rise[7])throw Error('Two distant rubs merged on the same door')
      const later=scars[7].clone()
      brush(-1.01,-.02)
      if(!scars[3].equals(initial)||scars[7].z<=later.z||scars[7].x>=later.x)throw Error('Continued rub extended the wrong scrape')
      rig.restore()
      if(scars.some(mark=>mark.z)||rise.some(Boolean))throw Error('Secondary wall rub survived repair')
      rig.restore();panel.dispose();paint.dispose()
    }
    function paintSeams(car,paint,hardFirst=false){
      const panel=new BufferGeometry(),body=new Group()
      const depth=-car.length*.5,points=[
        -.37,.26,depth,.08,.46,depth,.08,.26,depth,
        -.37,.26,depth,-.37,.46,depth,.08,.46,depth,
        -.37,.26,depth,.08,.26,depth,.08,.26,depth+.11
      ]
      if(hardFirst)points.unshift(...points.splice(18,9))
      else{
        const collision=-.37+4096/23987
        points.splice(9,0,collision,.26,depth,collision+.05,.32,depth,collision+.05,.26,depth)
      }
      panel.setAttribute('position',new Float32BufferAttribute(points,3));panel.computeVertexNormals()
      body.add(new Mesh(panel,paint))
      const rig=deformation(body,car),normals=panel.attributes.normal,original=normals.array.slice(),positions=panel.attributes.position,reference=positions.array.slice()
      const slot=index=>hardFirst?(index+3)%9:index<3?index:index+3
      const sample=index=>new Vector3().fromBufferAttribute(normals,slot(index))
      function verifyWeld(phase){
        for(const [first,second] of [[0,3],[1,5]])for(let axis=0;axis<3;axis++){
          const left=positions.getComponent(slot(first),axis),right=positions.getComponent(slot(second),axis)
          if(left!==right)throw Error(car.name+' opened paint seam '+phase+' '+first+'/'+second+' axis '+axis+' '+left+'/'+right)
        }
      }
      for(const front of [.54,.78,1]){
        rig.dent({front,total:front,contact:{forward:-depth,right:.26,paintRise:.09}})
        verifyWeld('during deformation')
        const raw=rotated.get(panel)
        for(const [first,second] of [[0,3],[1,5]]){
          const mean=new Vector3().fromArray(raw,3*slot(first)).add(new Vector3().fromArray(raw,3*slot(second))).normalize()
          if(mean.distanceTo(sample(first))>1e-6)throw Error('Incorrect average at paint seam')
        }
        if(!sample(0).equals(sample(3))||!sample(1).equals(sample(5)))throw Error('Split clearcoat normal on a smooth seam')
        if(Math.abs(sample(0).dot(sample(6)))>.35)throw Error('Authored sharp edge was smoothed')
        if(sample(0).z===-1)throw Error('Smooth seam ignored the new slope')
      }
      rig.restore()
      if(original.some((value,index)=>value!==normals.array[index]))throw Error('Repair changed original normals')
      if(reference.some((value,index)=>value!==positions.array[index]))throw Error('Repair changed original seam vertices')
      verifyWeld('after repair')
      panel.dispose();paint.dispose()
    }
    function splitGlazing(car){
      const geometry=new BufferGeometry(),body=new Group(),glass=new MeshStandardMaterial()
      const across=car.width*.26,height=car.height*.72,along=-car.length*.18
      const points=[]
      for(const side of [-1,1])points.push(side*across,height,along,side*across+.032,height,along,side*across,height+.032,along+.057)
      geometry.setAttribute('position',new Float32BufferAttribute(points,3));geometry.computeVertexNormals()
      body.userData.glazing=glass;body.add(new Mesh(geometry,glass))
      const rig=deformation(body,car),compile=glass.onBeforeCompile
      const dent=(front,side)=>rig.dent({front,total:front,contact:{right:side*across,forward:car.length*.5}})
      dent(.59,-1)
      const shader={uniforms:{},vertexShader:'',fragmentShader:''}
      glass.onBeforeCompile(shader,renderer)
      const cracks=shader.uniforms.glassBreaks.value,first=cracks[0].clone()
      const angles=shader.uniforms.crackAngles.value,originalAngle=angles[0]
      const span=shader.uniforms.glassAcross.value[0],rise=shader.uniforms.glassRise.value[0]
      const surfaceNormal=new Vector3().fromBufferAttribute(geometry.attributes.normal,0)
      if(Math.abs(span.dot(rise))+Math.abs(span.dot(surfaceNormal))+Math.abs(rise.dot(surfaceNormal))+Math.abs(span.length()-1)+Math.abs(rise.length()-1)>1e-6)throw Error('Crack plane does not follow the windshield')
      if(first.x>=0||!first.w||cracks[4].w)throw Error('Unexpected first windshield impact')
      dent(.92,1)
      if(angles[0]!==originalAngle||angles[0]===angles[4])throw Error('Second impact changed an earlier crack pattern')
      if(cracks[0].x!==first.x||cracks[0].w<=first.w||cracks[4].x<=0||!cracks[4].w)throw Error('Windshield lost the initial or second crack')
      const previousCrack=cracks[4].clone(),secondAngle=angles[4]
      rig.dent({front:.97,total:.97})
      if(cracks[4].w<previousCrack.w||cracks[4].x!==previousCrack.x||angles[4]!==secondAngle)throw Error('Unlocated third impact erased second crack')
      const savedCamera=camera.position.clone(),savedRotation=camera.quaternion.clone()
      const eye=new Vector3().copy(first),axis=new Vector3().crossVectors(span,rise).normalize()
      camera.position.copy(eye).addScaledVector(axis,.16)
      camera.lookAt(eye)
      const originalStrength=cracks[0].w
      const growthPixels=amount=>{cracks[0].w=amount;return render(body)}
      const intact=growthPixels(0),initial=growthPixels(.33),grown=growthPixels(.95)
      cracks[0].w=originalStrength
      let faded=0,visible=0
      for(let offset=0;offset<intact.length;offset+=4){
        const difference=frame=>Math.abs(frame[offset]-intact[offset])+Math.abs(frame[offset+1]-intact[offset+1])+Math.abs(frame[offset+2]-intact[offset+2])
        if(difference(initial)>18){visible++;if(difference(grown)<8)faded++}
      }
      if(visible<12||faded>visible*.01)throw Error('Existing cracks moved during growth '+faded+'/'+visible)
      const crackPixels=()=>{
        const visible=render(body)
        cracks[0].w=0
        const clean=render(body)
        cracks[0].w=originalStrength
        return changedPixels(visible,clean)
      }
      if(crackPixels()<12)throw Error('No cracks on target pane')
      const offset=axis.clone().multiplyScalar(.042)
      cracks[0].set(first.x+offset.x,first.y+offset.y,first.z+offset.z,originalStrength)
      if(crackPixels())throw Error('Cracks transferred to separated parallel glass')
      cracks[0].copy(first);cracks[0].w=originalStrength
      const previous=rise.clone()
      rise.copy(axis)
      if(crackPixels())throw Error('Cracks transferred to an adjacent perpendicular pane')
      rise.copy(previous)
      camera.position.copy(savedCamera);camera.quaternion.copy(savedRotation)
      rig.restore()
      if(glass.onBeforeCompile!==compile)throw Error('Windshield material not restored')
      for(const side of [1,-1]){
        dent(.59,side)
        const fresh={uniforms:{},vertexShader:'',fragmentShader:''}
        glass.onBeforeCompile(fresh,renderer)
        if((fresh.uniforms.crackAngles.value[0]===originalAngle)!==(side<0))throw Error('Glass impact location did not produce a repeatable crack pattern')
        rig.restore()
      }
      geometry.dispose();glass.dispose()
    }
    function transferPaint(rig,damage,car){
      const contact={wall:false,speed:8,right:car.width*.5,forward:0,paintColor:0x23fa00,slideRight:-8,slideForward:12}
      const state={front:0,rear:0,left:0,right:.43,total:.43,contact}
      const sim={clock:1,settings:{damage:true,wet:false},speed:0,damage:state}
      damage.dent(state,sim)
      const shader={uniforms:{},vertexShader:'',fragmentShader:''}
      rig.finish[1].onBeforeCompile(shader,renderer)
      const marks=shader.uniforms.transferStreaks.value,colors=shader.uniforms.transferPigments.value
      const streak=marks[3],amount=streak.w
      const restHeight=streak.z
      if(!(amount>0&&streak.x<0)||marks.slice(0,3).some(mark=>mark.w)||colors[3].getHex()!==contact.paintColor)throw Error('Incorrect paint transfer')
      const start=streak.clone()
      damage.dent(state,sim)
      if(!start.equals(streak))throw Error('Paint transfer advanced during pause')
      sim.clock+=.015;damage.dent(state,sim)
      const intermediate=streak.clone()
      sim.clock+=.2;damage.dent(state,sim)
      if(!(start.y<intermediate.y&&intermediate.y<streak.y&&streak.x<intermediate.x&&intermediate.x<start.x))throw Error('Paint transfer did not spread in slide direction')
      const first=render(rig.root)
      state.contact={...contact,paintColor:0x2244ff}
      damage.dent(state,sim)
      sim.clock+=.215;damage.dent(state,sim)
      const second=render(rig.root)
      if(colors[3].getHex()!==state.contact.paintColor||changedPixels(first,second)<4)throw Error('No visible impact from donor paint')
      const latest=marks[3],prior=latest.clone()
      if(colors[7].getHex()!==contact.paintColor||marks[7]!==streak||shader.uniforms.transferPasses.value!==4)throw Error('Earlier paint removed by second contact')
      const savedOpacity=streak.w
      streak.w=0
      if(changedPixels(second,render(rig.root))<2)throw Error('Older paint is not rendered')
      streak.w=savedOpacity
      state.contact={...state.contact,forward:.43}
      damage.dent(state,sim)
      if(!prior.equals(latest))throw Error('Continuing scrape shrank on contact')
      sim.clock+=.2;damage.dent(state,sim)
      if(latest.x-latest.y>=prior.x-prior.y||latest.x+latest.y<prior.x+prior.y-1e-6)throw Error('Continuing scrape did not retain older paint')
      const extended=render(rig.root)
      state.contact={...contact,wall:true}
      damage.dent(state,sim)
      if(changedPixels(extended,render(rig.root)))throw Error('Wall contact added vehicle paint')
      state.contact={...contact,forward:.41}
      damage.dent(state,sim)
      if(marks[3]!==streak||marks[7]!==latest)throw Error('Older paint did not resume as newest layer')
      state.contact={...contact,paintColor:0xff0000,speed:1.05}
      damage.dent(state,sim)
      if(marks[3]!==streak||colors[7].getHex()!==0x2244ff)throw Error('Light tap replaced strong paint')
      state.contact={...contact,paintColor:0xff0000,slideForward:-24}
      damage.dent(state,sim)
      sim.clock+=.21;damage.dent(state,sim)
      if(colors[3].getHex()!==0xff0000||colors[7].getHex()!==contact.paintColor||marks[3].x<=0)throw Error('Third paint did not replace older layer')
      damage.restore()
      if(marks.some(mark=>mark.w)||shader.uniforms.transferPasses.value)throw Error('Paint transfer survived repair')
      sim.settings.wet=true;state.contact={...contact,slideForward:-12}
      damage.dent(state,sim)
      if(!(marks[3].x>0&&marks[3].w>0&&marks[3].w<amount))throw Error('Wet or reversed paint transfer incorrect')
      damage.restore()
      const run=new Drive(path,car,{race:true,wet:false})
      run.rivals.length=1
      const rival=run.rivals[0]
      run.traffic=[rival,run.player]
      Object.assign(rival,{distance:0,side:car.width-.04,speed:14,plan:2,target:car.width,paintColor:0x2244ff})
      Object.assign(run,{clock:1,speed:30,lat:6,roll:.035,pitch:.02,heave:.072})
      for(const wheel of run.wheels)wheel.bumpVelocity=1.24
      run.updateOpponents(1/120)
      const impact=run.damage.contact,other=rival.damage.contact
      if(!(impact?.paintRise<-.02&&impact.paintRise===-other?.paintRise))throw Error('Vehicle contact did not record opposite height offsets')
      if(!(impact.slideUp<-.7&&impact.slideUp===-other.slideUp))throw Error('Vehicle contact did not record relative suspension velocity')
      damage.dent(run.damage,run)
      if(Math.abs(shader.uniforms.transferAxes.value[3].y+impact.slideUp/impact.slideForward)>1e-6)throw Error('Suspension velocity not reflected in paint slope')
      const raised=marks[3].clone()
      if(Math.abs(raised.z-restHeight-impact.paintRise)>1e-6)throw Error('Contact rise did not shift donor paint')
      run.heave=0;run.roll=0;run.pitch=0;run.clock+=.3
      damage.dent(run.damage,run)
      if(marks[3].z!==raised.z)throw Error('Suspension rebound moved the paint')
      run.damage.contact={...impact,paintRise:.065}
      damage.dent(run.damage,run)
      if(marks[7].w||marks[3].z!==raised.z)throw Error('Duplicate contact deposited a second paint layer')
      run.damage.contact={...impact,serial:impact.serial+1,clock:run.clock,paintRise:.065}
      damage.dent(run.damage,run)
      if(marks[7].z!==raised.z||Math.abs(marks[3].z-restHeight-.065)>1e-6)throw Error('Separated vertical scrapes collapsed')
      damage.restore()
    }
    function paneBoundary(car){
      const width=car.width*.28,base=car.height*.68,depth=-car.length*.18
      const slope=car.height*.15,run=car.length*.075
      const sample=(target,across,height)=>target.set(width*across,base+slope*height,depth+run*height)
      for(const across of [-.993,0,.993])for(const height of [.006,.5,.994]){
        if(!across&&height===.5)continue
        const pane=new BufferGeometry(),body=new Group(),material=new MeshStandardMaterial()
        const point=sample(new Vector3(),across,height)
        const sign=across>0?-1:1,direction=height>.5?-1:1
        const corners=[point,sample(new Vector3(),across+sign*.001,height),sample(new Vector3(),across,height+direction*.001)]
        pane.setAttribute('position',new Float32BufferAttribute(corners.flatMap(vertex=>vertex.toArray()),3));pane.computeVertexNormals()
        body.userData.glazing=material;body.userData.wipers={sample}
        body.add(new Mesh(pane,material))
        const damage=deformation(body,car),shader={uniforms:{},vertexShader:'',fragmentShader:''}
        const state={total:0,front:0,contact:{right:point.x/.78,forward:car.length*.5}}
        const compile=material.onBeforeCompile
        for(const amount of [glassThreshold-.001,glassThreshold,glassThreshold+.004]){
          state.front=state.total=amount
          damage.dent(state)
          const cracked=amount>glassThreshold
          if(!!state.windshieldHits?.length!==cracked||(material.onBeforeCompile!==compile)!==cracked)throw Error('Glass threshold lost in panel quantization')
        }
        damage.restore()
        if(state.windshieldHits||material.onBeforeCompile!==compile)throw Error('Threshold fracture persisted after repair')
        let previous
        for(const amount of [.53,.55,.57,.6,.64,.69,.75,.82,.9,.98]){
          state.front=state.total=amount
          damage.dent(state)
          material.onBeforeCompile(shader,renderer)
          const anchor=shader.uniforms.glassBreaks.value[0],current=state.windshieldHits?.[0]
          if(!current)throw Error('Missing pane boundary contact')
          checkRays(car,current,body.userData.wipers,anchor,previous)
          if(!current.rays.some(ray=>Math.min(1-Math.abs(ray.across),1-ray.height,ray.height)<.0001))throw Error('Crack did not reach the edge of the pane')
          previous=current
        }
        damage.restore();pane.dispose();material.dispose()
      }
    }
    function checkWindshield(rig,damage,car){
      const hit={front:.6,total:.6,contact:{right:-.46,forward:car.length*.5}}
      damage.dent(hit)
      if(hit.windshieldHits?.length!==1||hit.windshieldHits[0].across>=0||Object.keys(hit).includes('windshieldHits'))throw Error('Missing left glass impact')
      const first=hit.windshieldHits[0]
      hit.rear=.14
      damage.dent(hit)
      if(hit.windshieldHits[0].rays!==first.rays)throw Error('Unrelated hit regenerated windshield paths')
      hit.contact.right=.52;hit.front=hit.total=.93
      damage.dent(hit)
      if(hit.windshieldHits?.length!==2||hit.windshieldHits[1].across<=0)throw Error('Missing second glass impact')
      const shader={uniforms:{},vertexShader:'',fragmentShader:''}
      rig.body.userData.glazing.onBeforeCompile(shader,renderer)
      const anchors=shader.uniforms.glassBreaks.value
      for(const [index,point] of hit.windshieldHits.entries()){
        const position=rig.body.userData.wipers.sample(new Vector3(),point.across,point.height)
        if(position.distanceTo(anchors[index*4])>.004||point.strain!==anchors[index*4].w)throw Error('Windshield projection mismatch')
        checkRays(car,point,rig.body.userData.wipers,anchors[index*4],index===0&&first)
      }
      if(!hit.windshieldHits[0].rays.some(ray=>ray.fork.length&&ray.rings.length))throw Error('Missing secondary crack paths')
      const updated={...hit},prior=hit.windshieldHits
      damage.dent(updated)
      if(hit.windshieldHits||updated.windshieldHits?.length!==2||updated.windshieldHits.some((point,index)=>point.rays!==prior[index].rays))throw Error('Replacement damage state lost windshield paths')
      const moisture=shader.uniforms.crackMoisture
      if(!moisture||moisture.value!==0)throw Error('Dry windshield retained moisture')
      const film=material=>{
        const shader={uniforms:{},vertexShader:'',fragmentShader:''}
        material.onBeforeCompile(shader,renderer)
        return shader.uniforms.scuffMoisture
      }
      const paint=film(rig.finish[1]),trim=film(rig.body.children.find(mesh=>mesh.material?.userData.trimScuffs).material)
      if(!paint||paint!==trim||paint.value!==0)throw Error('Damaged trim and body do not share water film')
      wetFinish([rig],true)
      updateWetFinish(rig,0,0,20)
      if(moisture.value!==1||paint.value!==1)throw Error('Damage did not receive rain')
      rig.body.userData.wipers.update(.72)
      updateWetFinish(rig,.24,0,20)
      if(moisture.value!==1)throw Error('Wiper incorrectly emptied fractures')
      updateWetFinish(rig,4.24,1,20)
      if(!(moisture.value>0&&moisture.value<.3&&paint.value>moisture.value&&paint.value<.8))throw Error('Tunnel drying failed')
      wetFinish([rig],false)
      rig.body.userData.wipers.update(0)
      if(moisture.value!==0||paint.value!==0)throw Error('Dry restart retained drops')
      damage.restore()
      if(hit.windshieldHits||updated.windshieldHits)throw Error('Windshield impacts survived repair')
    }
    function rotatingLamp(){
      const geometry=new BufferGeometry(),material=new MeshStandardMaterial()
      const lamp={x:.6,y:.45,z:2,w:.12},origin=new Vector3(lamp.x,lamp.y,lamp.z)
      const points=[new Vector3(-.04,-.05,0),new Vector3(.09,-.01,0),new Vector3(-.04,.08,0)]
      const position=new Float32BufferAttribute(new Float32Array(9),3)
      geometry.setAttribute('position',position)
      const turn=new Quaternion(),sample=new Vector3(),east=new Vector3(),rise=new Vector3(),anchor=new Vector3()
      function orient(){
        points.forEach((point,index)=>sample.copy(point).applyQuaternion(turn).add(origin).toArray(position.array,index*3))
      }
      orient()
      const bind=lensAnchor([{geometry,material}],material,lamp,{right:.613,paintRise:.007},false)
      if(!bind)throw Error('Missing lamp triangle')
      bind(anchor,east,rise)
      const initial=anchor.clone().sub(origin)
      for(const axis of [new Vector3(1,0,0),new Vector3(0,1,0),new Vector3(0,0,1)]){
        for(const angle of [.16,.75,1.22,1.37,1.59,1.88,0]){
          turn.setFromAxisAngle(axis,angle);orient();bind(anchor,east,rise)
          if(sample.copy(initial).applyQuaternion(turn).add(origin).distanceTo(anchor)>1e-6)throw Error('Lamp fracture slipped off the triangle')
          if(sample.set(1,0,0).applyQuaternion(turn).distanceTo(east)>1e-5||sample.set(0,1,0).applyQuaternion(turn).distanceTo(rise)>1e-5)throw Error('Lamp fracture rotated independently of the triangle')
        }
      }
      points[0].x=-.16
      material.userData.lampCover='both'
      for(let order=0;order<6;order++){
        if(order===3)points.reverse()
        orient()
        const ordered=lensAnchor([{geometry,material}],material,lamp,{right:.613,paintRise:.007},false)
        if(!ordered)throw Error('Lamp anchor missing when first triangle vertex lies beyond lens bounds')
        ordered(anchor,east,rise)
        if(sample.copy(initial).add(origin).distanceTo(anchor)>1e-6)throw Error('Lamp anchor depended on triangle ordering')
        for(const [stretch,shear,slip,compression] of [[1.27,0,0,.73],[.96,.29,.29,.83],[1.16,-.42,.12,.67],[1,0,0,1]]){
          points.forEach((point,index)=>sample.set(stretch*point.x+shear*point.y,slip*point.x+compression*point.y,0).add(origin).toArray(position.array,index*3))
          ordered(anchor,east,rise)
          const rotation=Math.atan2(slip-shear,stretch+compression)
          if(sample.set(Math.cos(rotation),Math.sin(rotation),0).distanceTo(east)>1e-5||sample.set(-Math.sin(rotation),Math.cos(rotation),0).distanceTo(rise)>1e-5)throw Error('Lamp crack twisted with individual triangle edge during shear')
        }
        points.push(points.shift())
      }
      geometry.dispose();material.dispose()
    }
    function simplifiedLamps(car){
      const rig=vehicle(car,car.color,true),damage=deformation(rig.body,car)
      const cover=rig.body.children.find(mesh=>mesh.material?.userData.lampCover==='front')?.material
      if(!cover)throw Error('Missing front cover on low-detail vehicle')
      const compile=cover.onBeforeCompile
      const shaderFor=material=>{
        const shader={uniforms:{},vertexShader:'',fragmentShader:''}
        material.onBeforeCompile(shader,renderer)
        return shader
      }
      for(const frontFirst of [false,true]){
        const state={total:.89,front:frontFirst?.86:0,rear:frontFirst?0:.86,corners:frontFirst?[.9,.84,0,0]:[0,0,.93,.86]}
        damage.dent(state)
        if((cover.onBeforeCompile!==compile)!==frontFirst)throw Error('Damage enabled a cover on the wrong end of the car')
        state.front=state.rear=.86;state.corners=[.9,.84,.93,.86]
        damage.dent(state)
        const head=shaderFor(rig.body.children.find(mesh=>mesh.material?.userData.headLight).material)
        const tail=shaderFor(rig.body.userData.stopLens),outer=shaderFor(cover)
        if(head.uniforms.lampHits||!tail.uniforms.lampHits?.value.every(hit=>hit.w>0))throw Error('Incorrect fallback layer on uncovered rear lamps')
        if(!outer.uniforms.coverHits?.value.every((hit,slot)=>slot<2?hit.w>0:hit.w===0))throw Error('Front cover fracture leaked onto missing rear cover')
        render(rig.root)
        const lens=rig.body.userData.stopLens,compileLens=lens.onBeforeCompile,key=lens.customProgramCacheKey
        lens.customProgramCacheKey=()=>key.call(lens)+'-lamp-bond'
        const sample=new Group(),mode={value:0}
        for(const mesh of rig.body.children)if(mesh.material===lens)sample.add(new Mesh(mesh.geometry.clone(),lens))
        lens.onBeforeCompile=function(shader,renderer){
          compileLens.call(this,shader,renderer)
          shader.uniforms.legacyPower=mode
          shader.vertexShader='uniform float legacyPower;\\n'+shader.vertexShader
            .replace('panelRest.z/lampPower.z','mix(panelRest.z,position.z,legacyPower)/lampPower.z')
          shader.fragmentShader='uniform float legacyPower;\\n'+shader.fragmentShader
            .replace('1.-lampPower[lensSide]', '1.-mix(lampPower[lensSide],lensPower,legacyPower)')
            .replace('#include <dithering_fragment>','#include <dithering_fragment>\\ngl_FragColor=vec4(fracture,lensPower,0.,1.);')
        }
        lens.needsUpdate=true
        const original=camera.position.clone(),rotation=camera.quaternion.clone()
        const anchor=tail.uniforms.lampHits.value[frontFirst?0:1]
        camera.position.set(anchor.x,anchor.y,anchor.z+.29)
        camera.lookAt(anchor.x,anchor.y,anchor.z)
        const baseline=render(sample),shift=car.length*.23
        for(const mesh of sample.children){
          const vertices=mesh.geometry.attributes.position
          for(let index=0;index<vertices.count;index++)vertices.setZ(index,vertices.getZ(index)-shift)
          vertices.needsUpdate=true
          mesh.geometry.boundingSphere=null
        }
        camera.position.z-=shift
        const moved=render(sample)
        mode.value=1
        const originalPower=render(sample)
        for(const channel of [0,1]){
          let drift=0,legacy=0
          for(let pixel=channel;pixel<baseline.length;pixel+=4){
            if(Math.abs(baseline[pixel]-moved[pixel])>12)drift++
            if(Math.abs(baseline[pixel]-originalPower[pixel])>12)legacy++
          }
          if(drift>16||legacy<40)throw Error('Uncovered lamp compression channel '+channel+' changed '+drift+'/'+legacy)
        }
        lens.onBeforeCompile=compileLens;lens.customProgramCacheKey=key
        camera.position.copy(original);camera.quaternion.copy(rotation)
        for(const mesh of sample.children)mesh.geometry.dispose()
        damage.restore()
        if(cover.onBeforeCompile!==compile)throw Error('Repair left partial lamp coverage')
      }
      dispose(rig.root)
    }
    function rearLights(rig,damage,car){
      const lens=rig.body.userData.stopLens
      const cover=rig.body.children.find(mesh=>mesh.material?.userData.lampCover==='both')?.material
      if(!cover)throw Error(car.name+' missing transparent headlight and tail light covers')
      const coverCompile=cover.onBeforeCompile,coverKey=cover.customProgramCacheKey
      if(!lens)throw Error(car.name+' missing brake light material')
      const originalPosition=camera.position.clone(),originalAim=camera.quaternion.clone()
      const compile=lens.onBeforeCompile,key=lens.customProgramCacheKey
      camera.position.set(0,.73,car.length*.5+2.73);camera.lookAt(0,.73,0)
      damage.dent({rear:.92,right:1,total:.98})
      const masked=render(rig.root)
      const shader={uniforms:{},vertexShader:'',fragmentShader:''}
      cover.onBeforeCompile(shader,renderer)
      const hits=shader.uniforms.coverHits.value
      if(hits[2].x>=0||hits[3].x<=0||!hits[3].w)throw Error(car.name+' brake lens crack misplaced')
      hits[3].w=0
      const noCrack=render(rig.root)
      if(!changedPixels(masked,noCrack))throw Error(car.name+' missing brake lens cracks')
      lens.onBeforeCompile=compile;lens.customProgramCacheKey=key;lens.needsUpdate=true
      const clear=render(rig.root)
      let left=0,right=0
      for(let index=0;index<clear.length;index+=4){
        const change=Math.max(0,clear[index]-masked[index])
        if((index/4)%384<192)left+=change
        else right+=change
      }
      damage.restore();camera.position.copy(originalPosition);camera.quaternion.copy(originalAim)
      if(!(right>left&&left>0))throw Error(car.name+' brake light damage missing or reversed '+left+'/'+right)
      const state={front:.71,rear:.71,left:.41,right:.41,total:.98,corners:[.96,0,0,.96]}
      damage.dent(state)
      const frontLens=rig.body.children.find(mesh=>mesh.material?.userData.headLight).material
      const head=frontLens.userData.headLight
      const tail=lens.userData.tailLight
      if(head.x>=1||head.y!==1||tail.x!==1||tail.y!==head.x)throw Error(car.name+' corner light damage leaked across axles')
      const version=rig.body.children.find(mesh=>mesh.isMesh).geometry.attributes.position.version
      const tilt=frontLens.userData.beamTilt,rest=tilt.clone()
      const moving={settings:{damage:true},clock:1.053,speed:49,airDamageDrag:291,damage:state}
      damage.dent(state,moving)
      if(tilt.equals(rest)||tilt.z!==rest.z||tilt.w!==rest.w)throw Error('Vibration affected wrong headlight')
      const shaking=tilt.clone()
      damage.dent(state,moving)
      if(!tilt.equals(shaking))throw Error('Lamp drifted while paused')
      moving.speed=0;moving.clock+=.37;damage.dent(state,moving)
      if(!tilt.equals(rest))throw Error('Lamp did not settle')
      const tailShader={uniforms:{},vertexShader:'',fragmentShader:''}
      lens.onBeforeCompile(tailShader,renderer)
      for(const material of [frontLens,rig.finish[1],cover]){
        const other={uniforms:{},vertexShader:'',fragmentShader:''}
        material.onBeforeCompile(other,renderer)
        for(const field of ['panelMotion','panelDamage','panelCenters','secondaryCenters','secondaryDamage','panelSize']){
          if(!tailShader.uniforms[field]||tailShader.uniforms[field].value!==other.uniforms[field]?.value)throw Error('Lamp housing separated from paint during motion: '+field)
        }
      }
      const coverShader={uniforms:{},vertexShader:'',fragmentShader:''}
      cover.onBeforeCompile(coverShader,renderer)
      if(tailShader.fragmentShader.includes('radialCracks')||!coverShader.fragmentShader.includes('radialCracks'))throw Error('Tail lamp fracture drew on the wrong layer')
      const lampAngles=coverShader.uniforms.coverAngles.value,early=lampAngles.clone()
      const lampHits=coverShader.uniforms.coverHits.value,opposite=lampHits[3].clone()
      state.contact={right:-car.width*.45,forward:-car.length*.5,paintRise:.031}
      state.corners[2]=.74;damage.dent(state)
      if(!(tail.y<tail.x&&tail.x<1)||head.y!==1)throw Error(car.name+' second corner light damage missing')
      if(lampAngles.z===early.z||lampAngles.w!==early.w||!lampHits[3].equals(opposite))throw Error('Lamp fracture did not bind independently of panel damage')
      const latest=lampHits[2].clone(),phase=lampAngles.z
      state.contact.right=-car.width*.24;state.corners[2]=.87;damage.dent(state)
      if(!lampHits[2].equals(latest)||lampAngles.z!==phase)throw Error('Lamp fracture drifted after another impact')
      const water=coverShader.uniforms.coverMoisture.value
      moving.settings.wet=true
      moving.path={track:{id:'MC',length:3337}};moving.progress=1400
      damage.dent(state,moving)
      if(water.toArray().some(value=>value!==1))throw Error('Broken lenses failed to collect rain')
      moving.progress=1575;moving.clock+=1;damage.dent(state,moving)
      if(!(water.x<water.z&&water.y<water.w&&water.x>0))throw Error('Tunnel portal did not separate front and rear lights')
      const held=water.x
      damage.dent(state,moving)
      if(held!==water.x)throw Error('Lamp dried while paused')
      moving.progress=1695;moving.clock+=6;damage.dent(state,moving)
      if(water.toArray().some(value=>!(value<.3)))throw Error('Lamp water stayed in tunnel')
      moving.settings.wet=false;damage.dent(state,moving)
      if(water.lengthSq())throw Error('Lamp moisture survived dry restart')
      if(version!==rig.body.children.find(mesh=>mesh.isMesh).geometry.attributes.position.version)throw Error('Corner light damage uploaded geometry')
      moving.settings.damage=false;damage.dent(state,moving)
      if(frontLens.userData.beamTilt||lens.userData.beamTilt)throw Error('Disabling damage did not restore lenses')
      if(cover.onBeforeCompile!==coverCompile||cover.customProgramCacheKey!==coverKey)throw Error('Repair left lens shader attached')
      damage.restore()
    }
    window.fleetCount=cars.length
    window.windshieldCheck=ids=>cars.filter(car=>ids.includes(car.id)).map(car=>{
      const rig=vehicle(car,car.color)
      try{
        return checkScreenMesh(rig.body,car,deformation(rig.body,car),renderer)
      }finally{dispose(rig.root)}
    })
    window.sideGlass=()=>{
      renderer.setSize(560,350,false)
      const results=[]
      for(const id of [6,7,8,9,10,15,17,33,36,39,44,58]){
        const car=cars[id],rig=vehicle(car,car.color),damage=deformation(rig.body,car)
        const side=id%2?1:-1,slot=side>0?3:2,field=side>0?'right':'left'
        const hits=[]
        for(const height of [-.12,.12]){
          damage.dent({[field]:.94,total:.94,contact:{right:side*car.width*.5,forward:0,paintRise:height}})
          const shader={uniforms:{},vertexShader:'',fragmentShader:''}
          rig.body.userData.glazing.onBeforeCompile(shader,renderer)
          const impact=shader.uniforms.glassBreaks.value[slot]
          if(id===39){
            if(impact.w)throw Error('Open MX-5 side hit marked the windshield')
            damage.restore()
            continue
          }
          if(!impact.w||impact.x*side<=0)throw Error(car.name+' missing side fracture')
          camera.position.set(impact.x+side*.47,impact.y+.08,impact.z)
          camera.lookAt(impact.x,impact.y,impact.z)
          const active=render(rig.root)
          impact.w=0
          hits.push({height:impact.y,pixels:changedPixels(active,render(rig.root))})
          damage.restore()
        }
        if(hits.length)results.push({car:car.name,delta:(hits[1].height-hits[0].height)*1000,low:hits[0].pixels,high:hits[1].pixels})
        dispose(rig.root)
      }
      return results
    }
    window.rearGlass=()=>{
      renderer.setSize(560,350,false)
      const counts=[]
      for(const id of [6,39,43,45,51,54,56,57,58]){
        const car=cars[id],rig=vehicle(car,car.color),damage=deformation(rig.body,car)
        damage.dent({rear:.93,total:.93,contact:{right:0,forward:-car.length*.5}})
        const shader={uniforms:{},vertexShader:'',fragmentShader:''}
        rig.body.userData.glazing.onBeforeCompile(shader,renderer)
        const impact=shader.uniforms.glassBreaks.value[1]
        if((id===6||id===39)&&impact.w)throw Error(car.name+' rear hit cracked a separate window')
        if(id!==6&&id!==39){
          if(!impact.w||impact.z<car.length*.34)throw Error(car.name+' missing hatch glass impact')
          camera.position.set(impact.x,impact.y+.19,impact.z+.45)
          camera.lookAt(impact.x,impact.y,impact.z)
          const active=render(rig.root)
          impact.w=0
          counts.push({car:car.name,changed:changedPixels(active,render(rig.root))})
        }
        damage.restore();dispose(rig.root)
      }
      return counts
    }
    window.glassBond=()=>{
      const counts=[]
      renderer.setSize(640,400,false)
      for(const car of [cars[15],cars[33],cars[44]]){
        const material=new MeshPhysicalMaterial({clearcoat:1}),body=new Group(),geometry=new BufferGeometry()
        const height=car.height*.72,depth=-car.length*.18,vertices=[]
        const corners=[[-.15,-.12],[-.15,.12],[.15,.12],[.15,-.12]]
        for(let index=0;index<4;index++){
          vertices.push(0,height,depth)
          for(const [east,up] of [corners[index],corners[(index+1)%4]])vertices.push(east,height+up,depth)
        }
        vertices.push(...vertices.map((value,index)=>index%3===2?value-.004:value))
        geometry.setDrawRange(0,12)
        vertices.push(0,.16,-car.length*.49,.03,.16,-car.length*.49,0,.19,-car.length*.49)
        geometry.setAttribute('position',new Float32BufferAttribute(vertices,3));geometry.computeVertexNormals()
        body.userData.glazing=material;body.add(new Mesh(geometry,material))
        const current=geometry.attributes.position,original=current.array.slice()
        const damage=deformation(body,car),mode={value:new Vector3(0,0,0)}
        const compile=material.onBeforeCompile
        material.onBeforeCompile=function(shader,renderer){
          compile.call(this,shader,renderer)
          shader.uniforms.paneTest=mode
          shader.vertexShader='uniform vec3 paneTest;\\n'+shader.vertexShader
          shader.fragmentShader='uniform vec3 paneTest;\\n'+shader.fragmentShader
        }
        const mild={front:.21,total:.21,contact:{serial:1,right:0,forward:car.length*.5}}
        const deep={front:.9,total:.9,contact:{serial:2,right:0,forward:car.length*.5}}
        damage.dent(mild)
        if(geometry.attributes.panelRest||!current.array.some((value,index)=>original[index]!==value))throw Error('Light contact failed to bend the low insert')
        damage.dent(deep)
        const rest=geometry.attributes.panelRest
        if(rest===current||rest.array.some((value,index)=>value!==original[index]))throw Error('Glass bound to the earlier dent')
        const fracture=material.onBeforeCompile
        material.onBeforeCompile=function(shader,renderer){
          fracture.call(this,shader,renderer)
          shader.uniforms.crackMoisture={value:1}
          shader.vertexShader=shader.vertexShader.replace('glassPosition=panelRest;','glassPosition=mix(panelRest,position,paneTest.x);')
          shader.fragmentShader=shader.fragmentShader
            .replace('abs(paneId-crackPanes[index])>.5','(paneTest.z<.5&&abs(paneId-crackPanes[index])>.5)')
            .replace('#include <dithering_fragment>','#include <dithering_fragment>\\ngl_FragColor=vec4(vec3(mix(fracture,retained,paneTest.y)),1.);')
        }
        camera.position.set(0,height,depth-.31);camera.lookAt(0,height,depth)
        const shift=.03125
        function sample(legacy,beads,ignorePane=0){
          mode.value.set(legacy,beads,ignorePane)
          return render(body)
        }
        const dry=sample(0,0),wet=sample(0,1)
        geometry.setDrawRange(12,12)
        const separate=sample(0,0),separateWet=sample(0,1)
        const crossing=changedPixels(separate,sample(0,0,1)),crossingWet=changedPixels(separateWet,sample(0,1,1))
        if(separate.some((value,index)=>index%4!==3&&value)||separateWet.some((value,index)=>index%4!==3&&value))throw Error('Crack crossed a 4 mm air gap')
        geometry.setDrawRange(0,12)
        for(let index=0;index<12;index++)current.setX(index,current.getX(index)+shift)
        current.needsUpdate=true;camera.position.x+=shift
        const drift=changedPixels(dry,sample(0,0)),beadDrift=changedPixels(wet,sample(0,1))
        const old=changedPixels(dry,sample(1,0)),oldBeads=changedPixels(wet,sample(1,1))
        const projection=camera.projectionMatrix.clone()
        const distort=projection.clone().set(.83,-.18,0,0,-.12,.91,0,0,0,0,1,0,0,0,0,1)
        camera.projectionMatrix.multiply(distort.invert())
        for(let index=0;index<12;index++){
          const east=original[index*3],rise=original[index*3+1]-height
          current.setXY(index,shift+.83*east+.18*rise,height+.12*east+.91*rise)
        }
        current.needsUpdate=true
        const shear=changedPixels(dry,sample(0,0)),shearWet=changedPixels(wet,sample(0,1))
        camera.projectionMatrix.copy(projection)
        counts.push({car:car.name,drift,beadDrift,old,oldBeads,crossing,crossingWet,shear,shearWet})
        material.onBeforeCompile=fracture
        damage.restore()
        if(geometry.attributes.panelRest||geometry.attributes.glassPane||current.array.some((value,index)=>value!==original[index]))throw Error('Glass repair retained the shifted mesh')
        geometry.dispose();material.dispose()
      }
      return counts
    }
    window.captureBevel=()=>{
      const car=cars[33],rig=vehicle(car,'#f5f3ec'),damage=deformation(rig.body,car)
      const state={front:.92,total:.92,contact:{right:-.46,forward:car.length*.5}}
      damage.dent(state)
      const material=rig.body.userData.glazing,compile=material.onBeforeCompile
      const shader={uniforms:{},vertexShader:'',fragmentShader:''}
      compile.call(material,shader,renderer)
      const anchor=shader.uniforms.glassBreaks.value[0],target=new Vector3().copy(anchor)
      const axis=new Vector3().crossVectors(shader.uniforms.glassAcross.value[0],shader.uniforms.glassRise.value[0])
      if(axis.z>0)axis.negate()
      camera.position.copy(target).addScaledVector(axis,.34)
      camera.lookAt(target)
      sun.position.copy(axis).multiplyScalar(4).add(new Vector3(2,1,-.4))
      const bevel={value:0},moisture={value:0},core={value:1},beads={value:1},shards={value:1},grain={value:1}
      material.onBeforeCompile=function(shader,renderer){
        compile.call(this,shader,renderer)
        shader.uniforms.bevelWeight=bevel
        shader.uniforms.coreWeight=core
        shader.uniforms.crackMoisture=moisture
        shader.uniforms.beadWeight=beads
        shader.uniforms.shardWeight=shards
        shader.uniforms.grainWeight=grain
        shader.fragmentShader='uniform float bevelWeight,coreWeight,beadWeight,shardWeight,grainWeight;\\n'+shader.fragmentShader
          .replace('float edgeDetail=fracture','float edgeDetail=grainWeight*fracture')
          .replace('vec3 deflection=facet','vec3 deflection=bevelWeight*facet')
          .replace('impactCore*=fracture','impactCore*=coreWeight*fracture')
          .replace('float shardDetail=impactCore','float shardDetail=shardWeight*impactCore')
          .replace('bead=lensBead(crackPlane','bead=beadWeight*lensBead(crackPlane')
      }
      const image=document.createElement('canvas'),context=image.getContext('2d')
      const width=720,height=450,counts=[],coreCounts=[],beadCounts=[],shardCounts=[],grainCounts=[]
      image.width=2*width;image.height=2*height
      renderer.setSize(width,height,false)
      scene.add(rig.root)
      for(let row=0;row<2;row++){
        moisture.value=row
        for(let column=0;column<2;column++){
          bevel.value=column
          renderer.render(scene,camera)
          context.drawImage(renderer.domElement,column*width,row*height)
        }
        const pixels=column=>context.getImageData(column*width,row*height,width,height).data
        counts.push(changedPixels(pixels(0),pixels(1)))
        const original=render(rig.root)
        core.value=0
        coreCounts.push(changedPixels(original,render(rig.root)))
        core.value=1
        beads.value=0
        beadCounts.push(changedPixels(original,render(rig.root)))
        beads.value=1
        shards.value=0
        shardCounts.push(changedPixels(original,render(rig.root)))
        shards.value=1
        grain.value=0
        grainCounts.push(changedPixels(original,render(rig.root)))
        grain.value=1
        scene.add(rig.root)
      }
      scene.remove(rig.root);damage.restore();dispose(rig.root)
      return {counts,coreCounts,beadCounts,shardCounts,grainCounts,image:image.toDataURL('image/jpeg',.97).split(',')[1]}
    }
    window.checkLampSurfaces=ids=>cars.filter(car=>ids.includes(car.id)).map(car=>{
      if(car.type==='F')return {id:car.id,name:car.name,samples:0,misses:[],error:0}
      const detailed=lampSurface(car,false),simple=lampSurface(car,true)
      return {id:car.id,name:car.name,samples:detailed.samples+simple.samples,misses:detailed.misses.concat(simple.misses),error:Math.max(detailed.error,simple.error)}
    })
    function lampSurface(car,low){
      const rig=vehicle(car,car.color,low),damage=deformation(rig.body,car)
      checkPanelLayout(rig.body,car,low)
      const result=checkLampSurface(rig.body,car,low,damage,renderer)
      dispose(rig.root)
      return result
    }
    window.lampPanes=()=>{
      const car=cars[33],results=[]
      renderer.setSize(480,300,false)
      const canvas=document.createElement('canvas'),context=canvas.getContext('2d',{willReadFrequently:true})
      canvas.width=480;canvas.height=300
      for(const covered of [false,true]){
        const rig=vehicle(car,car.color),body=rig.body
        const material=covered?body.children.find(mesh=>mesh.material?.userData.lampCover).material:body.userData.stopLens
        if(!covered)for(const mesh of body.children)if(mesh.material?.userData.lampCover)mesh.material.userData.lampCover='front'
        const lamp=body.children.find(mesh=>mesh.material===material)
        const depth=car.length*.45,points=[]
        for(const side of [-1,1])for(const start of [.51,.642]){
          const end=start+.126
          const lower=[side*start,.43,depth],upper=[side*end,.57,depth]
          points.push(...lower,side*end,.43,depth,...upper,...lower,...upper,side*start,.57,depth)
        }
        const reference=lamp.geometry,geometry=new BufferGeometry()
        geometry.setAttribute('position',new Float32BufferAttribute(points,3))
        geometry.computeVertexNormals()
        lamp.geometry=geometry
        const damage=deformation(body,car)
        damage.dent({rear:.36,total:.36,corners:[0,0,0,.36],contact:{right:.637,forward:-depth}})
        const weak=body.userData.stopLens.userData.tailLight.y
        if(!(weak>.93&&weak<1)||geometry.attributes.glassPane)throw Error('Lamp partitioned before its first crack')
        const sample=new Mesh(geometry,material)
        scene.add(sample)
        camera.position.set(.64,.5,depth+.25);camera.lookAt(.64,.5,depth)
        renderer.render(scene,camera)
        const first={rear:.84,total:.84,corners:[0,0,.76,.76],contact:{serial:1,right:.637,forward:-depth}}
        damage.dent(first)
        const shader={uniforms:{},vertexShader:'',fragmentShader:''}
        material.onBeforeCompile(shader,renderer)
        const index=covered?3:1,labels=geometry.attributes.glassPane
        const panes=(shader.uniforms.coverPanes??shader.uniforms.lampPanes).value
        const hit=(shader.uniforms.coverHits??shader.uniforms.lampHits).value[index]
        const frame=(shader.uniforms.coverFrame??shader.uniforms.lampFrame).value[index]
        const pane=panes.getComponent(index),extent=hit.w
        if(!extent||pane!==labels.getX(12)||pane===labels.getX(18))throw Error('Lamp fracture missed separate panel '+JSON.stringify({covered,pane,extent,point:frame.elements.slice(0,3)}))
        camera.position.set(hit.x,hit.y,hit.z+.25);camera.lookAt(hit.x,hit.y,hit.z)
        const capture=(start,radius,joined=false)=>{
          geometry.setDrawRange(start,6)
          hit.w=radius
          if(joined)panes.setComponent(index,labels.getX(18))
          renderer.render(scene,camera)
          if(joined)panes.setComponent(index,pane)
          context.drawImage(renderer.domElement,0,0)
          return context.getImageData(0,0,480,300).data
        }
        const initial=capture(18,0,false),isolated=changedPixels(initial,capture(18,extent,false))
        const joined=changedPixels(initial,capture(18,extent,true))
        const fractured=changedPixels(capture(12,0,false),capture(12,extent,false))
        geometry.setDrawRange(0,24)
        const left=panes.getComponent(index-1),leftFrame=(shader.uniforms.coverFrame??shader.uniforms.lampFrame).value[index-1]
        const retained=leftFrame.clone()
        damage.dent({...first,corners:[0,0,.76,0]})
        if(panes.getComponent(index)!==-1||panes.getComponent(index-1)!==left||!leftFrame.equals(retained))throw Error('Partial repair changed the other lens')
        const repaired=changedPixels(capture(12,extent),capture(12,0))
        damage.dent({...first,contact:{serial:2,right:.71,forward:-depth}})
        if(panes.getComponent(index)!==labels.getX(18)||!leftFrame.equals(retained))throw Error('Crack did not move to the replacement lamp pane')
        const fresh=hit.w
        const previous=changedPixels(capture(12,0),capture(12,fresh))
        const next=changedPixels(capture(18,0),capture(18,fresh))
        const rest=geometry.attributes.panelRest,position=geometry.attributes.position
        const center=labels.getX(18)
        for(let index=12;index<24;index++){
          const east=points[index*3]-.64
          rest.setX(index,east)
          position.setXYZ(index,east,rest.getY(index),depth)
          labels.setX(index,center)
        }
        rest.needsUpdate=true;position.needsUpdate=true;labels.needsUpdate=true
        camera.position.set(0,.5,depth+.25);camera.lookAt(0,.5,depth)
        frame.identity();frame.set(.004,1,0,.5,0,1,depth,0,0)
        const crossing=changedPixels(capture(12,0),capture(12,fresh))
        labels.array.fill(center+1,12,18);labels.needsUpdate=true
        const blocked=changedPixels(capture(12,0),capture(12,fresh))
        results.push({covered,isolated,joined,fractured,repaired,previous,next,crossing,blocked})
        scene.remove(sample);damage.restore();lamp.geometry=reference;geometry.dispose();dispose(rig.root)
      }
      return results
    }
    window.captureLamps=()=>{
      const car=cars[33],rig=vehicle(car,'#f5f3ec'),damage=deformation(rig.body,car)
      const image=document.createElement('canvas'),context=image.getContext('2d',{willReadFrequently:true})
      const width=560,height=350,counts=[],beadCounts=[],hazeCounts=[],emitterCounts=[]
      const cover=rig.body.children.find(mesh=>mesh.material?.userData.lampCover)
      if(!cover)throw Error(car.name+' missing marked lamp cover')
      image.width=3*width;image.height=2*height
      renderer.setSize(width,height,false)
      renderer.setClearColor(0x394451)
      scene.add(rig.root)
      for(const [row,field] of ['headLight','tailLight'].entries()){
        const direction=row?1:-1
        const face=row?'rear':'front'
        const state={[face]:.63,total:.75,corners:[0,.63,0,.63],contact:{right:.64,forward:-direction*car.length*.5}}
        damage.dent(state)
        const material=rig.body.children.find(mesh=>mesh.material?.userData[field]).material
        const source=material.onBeforeCompile,emitter={value:1}
        material.onBeforeCompile=function(program,renderer){
          source.call(this,program,renderer)
          program.uniforms.testEmitter=emitter
          program.fragmentShader='uniform float testEmitter;\\n'+program.fragmentShader
            .replace('1.-.81*localLoss','1.-testEmitter*.81*localLoss')
        }
        const shader={uniforms:{},vertexShader:'',fragmentShader:''}
        material.onBeforeCompile(shader,renderer)
        const coverShader={uniforms:{},vertexShader:'',fragmentShader:''}
        cover.material.onBeforeCompile(coverShader,renderer)
        const compile=cover.material.onBeforeCompile,beads={value:1},haze={value:1}
        cover.material.onBeforeCompile=function(program,renderer){
          compile.call(this,program,renderer)
          program.uniforms.testBeads=beads
          program.uniforms.testHaze=haze
          program.fragmentShader='uniform float testBeads,testHaze;\\n'+program.fragmentShader
            .replace('bead=lensBead(', 'bead=testBeads*lensBead(')
            .replace('float haze=lensCrazing(', 'float haze=testHaze*lensCrazing(')
        }
        const hit=coverShader.uniforms.coverHits.value[row?3:1],extent=hit.w
        if(shader.fragmentShader.includes('radialCracks')||!hit.w)throw Error(car.name+' lamp cover lost its impact anchor')
        camera.position.set(hit.x+.1,hit.y+(row?.038:.22),hit.z+direction*.35)
        camera.lookAt(hit.x,hit.y,hit.z)
        for(let column=0;column<3;column++){
          hit.w=column?extent:0
          coverShader.uniforms.coverMoisture.value.setComponent(row?3:1,column===2?1:0)
          renderer.render(scene,camera)
          context.drawImage(renderer.domElement,column*width,row*height)
        }
        const pixels=column=>context.getImageData(column*width,row*height,width,height).data
        counts.push([changedPixels(pixels(0),pixels(1)),changedPixels(pixels(1),pixels(2))])
        for(const [effect,output] of [[beads,beadCounts],[haze,hazeCounts],[emitter,emitterCounts]]){
          effect.value=0
          const differences=[]
          for(const wet of [0,1]){
            coverShader.uniforms.coverMoisture.value.setComponent(row?3:1,wet)
            renderer.render(scene,camera)
            const reference=pixels(1+wet)
            context.drawImage(renderer.domElement,(1+wet)*width,row*height)
            differences.push(changedPixels(reference,pixels(1+wet)))
            context.putImageData(new ImageData(reference,width,height),(1+wet)*width,row*height)
          }
          output.push(differences)
          effect.value=1
        }
        damage.restore()
      }
      scene.remove(rig.root);dispose(rig.root)
      return {counts,beadCounts,hazeCounts,emitterCounts,image:image.toDataURL('image/jpeg',.97).split(',')[1]}
    }
    window.captureMirror=async(viewport)=>{
      const car=cars[44],rig=vehicle(car,car.color),sim=new Drive(path,car,{damage:true,wet:false,quality:1.5})
      const damage=deformation(rig.body,car,sim),spec=rig.body.userData.bonnet.mirrors[-1]
      const pans=[]
      for(const side of [-1,1]){
        const voice={},strike={clock:.04,pulse:.73,resetSerial:sim.resetSerial}
        sim.clock=0;sim.damage={front:0,rear:0,left:0,right:0,total:0}
        collisionEvents(voice,sim,null,true)
        sim.clock=.05;sim.damage.mirrorStrikes={[side]:strike}
        strike.resetSerial--
        if(collisionEvents(voice,sim,null,false))throw Error('Stale mirror sound after reset')
        strike.resetSerial=sim.resetSerial
        const hits=collisionEvents(voice,sim,null,false)
        if(hits?.length!==1||!hits[0].lensOnly||hits[0].side!==side||side*hits[0].contact.right<=0)throw Error('Missing localized mirror audio')
        const context=new OfflineAudioContext(2,14400,48000),player=new RaceAudio(context)
        context.removeEventListener('statechange',player.onStateChange)
        Object.assign(player,{car,sim,cabin:context.destination})
        player.collision(hits[0],hits[0].side*.86)
        if(player.bursts.size!==1)throw Error('Mirror sound used body collision layers')
        const event=player.bursts.values().next().value.event
        const {frequency,level,duration,pan}=event
        if(!(frequency>3200&&level>0&&duration<.25&&side*pan>0))throw Error('Bad mirror audio envelope')
        if(event.anchor?.right!==hits[0].contact.right||event.anchor.height!==hits[0].height)throw Error('Missing mirror audio position')
        Object.assign(player.seat,{mounted:true,offset:.4*side,advance:1.1,height:1.6})
        player.camera=3;player.cameraSerial=2
        player.resumeBursts(sim,[{...event,arrival:sim.clock}])
        const replay=Array.from(player.bursts.values())[1]?.event
        if(!replay||side*replay.pan<=0||Math.abs(replay.pan-pan)<.05)throw Error('Mirror sound did not follow camera change')
        Array.from(player.bursts.values())[1].fade(0)
        const wave=await context.startRendering()
        const energy=channel=>wave.getChannelData(channel).reduce((total,sample)=>total+sample*sample,0)
        const near=energy(side>0?1:0),far=energy(side>0?0:1)
        if(!(near>.0001&&near>4*far))throw Error('Wrong stereo field for mirror sound')
        pans.push(side*10*Math.log10(near/far))
        sim.clock=.08
        if(collisionEvents(voice,sim,null,false)||collisionEvents(pausedDamage(voice),sim,null,true,.07))throw Error('Duplicate mirror sound')
        sim.clock=.31;strike.clock=.3
        if(collisionEvents(voice,sim,null,false)?.length!==1)throw Error('Missing second mirror sound')
      }
      sim.clock=0
      const image=document.createElement('canvas'),sky=document.createElement('canvas')
      image.width=1152;image.height=1200;sky.width=1024;sky.height=512
      const sheet=image.getContext('2d'),bands=sky.getContext('2d')
      bands.fillStyle='#bfdbec';bands.fillRect(0,0,1024,512)
      bands.fillStyle='#38434b';bands.fillRect(0,256,1024,256)
      for(let column=0;column<1024;column+=22){
        bands.fillStyle=column%44?'#fff7cf':'#395937';bands.fillRect(column,191+Math.cos(column)*33,18,94)
      }
      const env=new CanvasTexture(sky);env.colorSpace=SRGBColorSpace;env.mapping=EquirectangularReflectionMapping
      scene.environment=env;scene.background=new Color(0x71838a)
      const focus=new Vector3(...spec.lens)
      if(viewport){
        renderer.setSize(viewport.width,viewport.height,false)
        camera.aspect=viewport.width/viewport.height
      }
      camera.fov=23
      camera.zoom=Math.min(1,camera.aspect/1.6)
      camera.updateProjectionMatrix()
      camera.position.copy(focus).add(new Vector3(.028,.015,.42));camera.lookAt(focus)
      const save=(column,row)=>{
        const canvas=renderer.domElement,scale=Math.min(canvas.width/384,canvas.height/240)
        const width=384*scale,height=240*scale
        sheet.drawImage(canvas,(canvas.width-width)/2,(canvas.height-height)/2,width,height,384*column,240*row,384,240)
      }
      renderer.shadowMap.enabled=true;sun.castShadow=true;sun.position.copy(focus).add(new Vector3(-1,2,2))
      scene.add(sun.target);sun.target.position.copy(focus)
      Object.assign(sun.shadow.camera,{left:-.24,right:.24,top:.24,bottom:-.24});sun.shadow.normalBias=.0005
      const shade=new Mesh(new BoxGeometry(.05,.05,.05),new MeshStandardMaterial())
      shade.castShadow=true;shade.position.copy(focus).add(new Vector3(-.1,.2,.2))
      const before=render(rig.root);save(0,0)
      const brush=new Drive(path,car,{damage:true,wet:false,quality:1.5})
      brush.mirrorEdges=sim.mirrorEdges
      const road=path.get(0),wall=(road.width??path.track.width)+5.48-(road.wallInsetLeft??0)
      const across=-wall+car.width*.5+.25
      Object.assign(brush,{x:road.x+road.rx*across,z:road.z+road.rz*across,yaw:road.yaw,speed:24,lat:-2.28,started:true})
      brush.locate()
      if(brush.damage.mirrorStrikes)throw Error('Mirror started inside wall')
      for(let step=0;step<12;step++)brush.tick(1/120,{})
      const hit=brush.damage
      if(!hit.mirrorStrikes?.[-1]||hit.total||hit.contact)throw Error('Failed to isolate grazing mirror on track')
      const strike=hit.mirrorStrikes[-1]
      if(hit.mirrorStrikes[1]||!strike.pulse||strike.clock<=0||strike.resetSerial!==brush.resetSerial)throw Error('Invalid isolated mirror impulse')
      damage.dent(hit);const pane=rig.body.getObjectByName('exterior-mirror-fracture')
      if(!hit.mirrorHits.pattern[-1]?.localized||hit.mirrorHits.pattern[-1].up>=0)throw Error('Mirror missed low contact in track view')
      const mirrorHits={[-1]:hit.mirrorHits[-1],1:0,pattern:hit.mirrorHits.pattern}
      const after=render(rig.root);save(1,0)
      const tilt=pane.material.normalScale.clone();pane.material.normalScale.setScalar(0)
      const flat=render(rig.root);pane.material.normalScale.copy(tilt)
      scene.add(shade);const shadow=render(rig.root);save(2,0)
      pane.receiveShadow=false
      const unshaded=render(rig.root)
      pane.receiveShadow=true;scene.remove(shade)
      function outside(age,column){
        sim.clock=strike.clock+age
        damage.dent(hit,sim)
        const pixels=render(rig.root);save(column,4)
        return pixels
      }
      const pushed=outside(.021,0),returning=outside(.069,1),settled=outside(.321,2)
      if(changedPixels(after,settled))throw Error('Exterior mirror failed to settle to the permanent damage angle')
      damage.restore();const repair=render(rig.root)
      const cabin=cockpit(car,rig.body.userData.bonnet),lens=cabin.root.getObjectByName('door-mirror-lens')
      const rear=new Scene();rear.background=env
      const vehicleView=new PerspectiveCamera(65,camera.aspect,.06,600)
      function seated(time,amount,quality){
        sim.settings.quality=quality;sim.damage={left:0,right:0,front:0,rear:0,total:0,mirrorHits:amount?mirrorHits:null,mirrorStrikes:amount?hit.mirrorStrikes:null}
        cabin.update(sim)
        const unit=lens.parent
        camera.position.copy(unit.position).add(new Vector3(0,0,.42).applyQuaternion(unit.quaternion));camera.lookAt(unit.position)
        cabin.renderMirror(renderer,rear,vehicleView,rig.root,time,null,viewport?camera:null,sim)
        return render(cabin.root)
      }
      const clean=seated(100,false,1.5);save(0,1)
      sim.clock=strike.clock+.021
      const flex=seated(200,true,1.5);save(0,3)
      sim.clock=strike.clock+.069
      const rebound=seated(248,true,1.5);save(1,3)
      sim.clock=strike.clock+.321
      const broken=seated(500,true,1.5);save(1,1);save(2,3)
      const shared=seated(600,true,1);save(2,1)
      const reset=seated(700,false,1.5)
      function repairDifference(original,repaired){
        const base=new Uint32Array(original.buffer),result=new Uint32Array(repaired.buffer)
        if(base.length!==result.length)throw Error('Mirror repair changed canvas size')
        let count=0
        for(let pixel=0;pixel<base.length;pixel++)if(base[pixel]!==result[pixel])count++
        return count
      }
      const counts=[changedPixels(before,after),changedPixels(after,flat),changedPixels(after,shadow),changedPixels(clean,broken),changedPixels(shared,broken),changedPixels(shadow,unshaded),repairDifference(before,repair),repairDifference(clean,reset)]
      sim.settings.wet=true;sim.clock=2
      const wet=seated(800,true,1.5);save(0,2)
      const drops=lens.getObjectByName('mirror-droplets')
      if(!drops.userData.trapped)throw Error('Missing water in mirror fractures')
      function withoutRefraction(){
        const uv=drops.geometry.attributes.lensUv,original=uv.array.slice()
        try{
          for(let index=0;index<uv.count;index++)uv.setZ(index,0).setW(index,0)
          uv.needsUpdate=true
          return render(cabin.root)
        }finally{
          uv.array.set(original);uv.needsUpdate=true
        }
      }
      const still=withoutRefraction();save(1,2)
      const total=drops.geometry.drawRange.count
      drops.geometry.setDrawRange(0,total-drops.userData.trapped)
      const clearCracks=render(cabin.root)
      drops.geometry.setDrawRange(0,total)
      const wetShared=seated(900,true,1);save(2,2)
      const stillShared=withoutRefraction()
      counts.push(changedPixels(wet,still),changedPixels(wet,clearCracks),changedPixels(wetShared,stillShared),changedPixels(flex,rebound),changedPixels(rebound,broken))
      counts.push(changedPixels(pushed,returning),changedPixels(returning,settled))
      dispose(cabin.root);cabin.dispose();dispose(rig.root);dispose(shade);env.dispose()
      return {counts,pans,image:image.toDataURL('image/jpeg',.96).split(',')[1]}
    }
    window.captureGlass=()=>{
      const car=cars[33],rig=vehicle(car,'#f5f3ec'),damage=deformation(rig.body,car)
      renderer.setSize(1280,800,false)
      renderer.setClearColor(0x394451)
      camera.position.set(-.86,2.06,-2.11);camera.lookAt(0,1.014,-.65)
      scene.add(rig.root)
      const dent=(front,right)=>damage.dent({front,total:front,contact:{right,forward:car.length*.5}})
      dent(.6,-.46);dent(.93,.52)
      renderer.render(scene,camera)
      const image=renderer.domElement.toDataURL('image/jpeg',.97).split(',')[1]
      scene.remove(rig.root);damage.restore();dispose(rig.root)
      return image
    }
    window.captureWall=(wet=false,barrier=false,fold=false,spray=false)=>{
      const car=cars[33],rig=vehicle(car,'#f5f3ec'),damage=deformation(rig.body,car)
      const image=document.createElement('canvas'),context=image.getContext('2d')
      const width=640,height=400,counts=[]
      image.width=width*2;image.height=height*3
      renderer.setSize(width,height,false)
      renderer.setClearColor(0x394451)
      scene.add(rig.root)
      if(wet){wetFinish([rig],true);updateWetFinish(rig,1,0,0)}
      for(const [row,face] of ['right','front','rear'].entries()){
        const normalForward=[0,1,-1][row],normalRight=row?0:1
        const contact={wall:true,right:row?.29:car.width*.5,forward:row?normalForward*car.length*.5:.22,speed:9,normalForward,normalRight}
        const severity=fold?.91:wet?.72:.25
        const state={[face]:severity,total:severity}
        const sim={clock:1,settings:{damage:true,wet},speed:0,damage:state}
        if(fold&&face==='rear')sun.position.set(-3,4,3)
        if(row){camera.position.set(.44,.54,-normalForward*(car.length*.5+1.22));camera.lookAt(.16,.39,-normalForward*car.length*.47)}
        else{camera.position.set(2.18,.46,-.32);camera.lookAt(.84,.39,.03)}
        const override={value:0},mist={value:new Float32Array(2)}
        for(const [column,slide] of [wet||barrier?-38:0,fold?0:-38].entries()){
          if(barrier){
            damage.restore()
            sim.path={track:{id:column?'AZ':'US5'}}
          }
          if(!wet||!column){
            state.contact={...contact,slideForward:-9*normalForward+slide*normalRight,slideRight:-9*normalRight-slide*normalForward}
            damage.dent(state,sim)
          }
          if((wet||fold)&&!column)for(const mesh of rig.body.children){
            const material=mesh.material
            if(!material?.userData.trimScuffs&&!material?.isMeshPhysicalMaterial)continue
            const compile=material.onBeforeCompile
            material.onBeforeCompile=function(shader,renderer){
              compile.call(this,shader,renderer)
              if(fold){
                shader.uniforms.foldWeight=override
                shader.fragmentShader='uniform float foldWeight;\\n'+shader.fragmentShader.replace('float creaseValley=', 'crease*=foldWeight; float creaseValley=')
              }else{
                shader.uniforms.scuffMoisture=override
                if(spray)shader.uniforms.damageSpray=mist
              }
            }
          }
          override.value=spray?.54:column
          mist.value[1]=column
          renderer.render(scene,camera)
          context.drawImage(renderer.domElement,column*width,row*height)
        }
        const pixels=column=>context.getImageData(column*width,row*height,width,height).data
        counts.push(changedPixels(pixels(0),pixels(1)))
        damage.restore()
      }
      if(wet)wetFinish([rig],false)
      scene.remove(rig.root);dispose(rig.root)
      return {counts,image:image.toDataURL('image/jpeg',.96).split(',')[1]}
    }
    window.wetGrooves=()=>{
      const car=cars[33],rig=vehicle(car,'#f5f3ec'),damage=deformation(rig.body,car)
      const paint=rig.finish[1],nose=car.length*.5
      renderer.setSize(1024,640,false)
      camera.position.set(.14,.7,-nose-.44);camera.lookAt(.16,.56,-nose+.26)
      sun.position.set(.1,2,-4)
      wetFinish([rig],true);updateWetFinish(rig,1,0,0)
      damage.dent({front:.82,total:.82,contact:{wall:true,right:.29,forward:nose,speed:9,normalForward:1,normalRight:0,slideForward:-9,slideRight:38}})
      const compile=paint.onBeforeCompile,mode={value:new Vector3(0,1,1)}
      let moisture
      paint.onBeforeCompile=function(shader,renderer){
        compile.call(this,shader,renderer)
        moisture=shader.uniforms.scuffMoisture
        if(moisture!==shader.uniforms.finishWet||shader.uniforms.damageSpray!==shader.uniforms.finishSpray)throw Error('Paint and damage use different water inputs')
        moisture.value=.54;moisture.spray.value.set([0,1])
        shader.uniforms.grooveTest=mode
        shader.fragmentShader='uniform vec3 grooveTest;\\n'+shader.fragmentShader
          .replace('float grooveFilm=', 'if(grooveTest.x==1.)grooveWater=localWater(scuffMoisture,panelPoint.xz); if(grooveTest.x==2.)grooveWater=mix(finishWet,1.,sprayDensity()); float grooveFilm=')
          .replace('float filledGrooves=grooveFilm','float filledGrooves=grooveTest.y*grooveFilm')
          .replace('float waterShare=waterCoat','float waterShare=grooveTest.y*waterCoat')
          .replace('#include <dithering_fragment>','#include <dithering_fragment>\\nif(grooveTest.z>.5)gl_FragColor=vec4(vec3(64.*grooveFilm*abs(grooveWater-mix(finishWet,1.,sprayDensity()))),1.);')
      }
      function frame(sample,highlight=1,diagnostic=1){
        mode.value.set(sample,highlight,diagnostic)
        return render(rig.root)
      }
      const film=frame(0),offset=changedPixels(film,frame(1)),mismatch=changedPixels(film,frame(2))
      moisture.value=1;moisture.spray.value.fill(0)
      const wet=changedPixels(frame(0,0,0),frame(0,1,0))
      wetFinish([rig],false)
      const dry=changedPixels(frame(0,0,0),frame(0,1,0))
      damage.restore();dispose(rig.root)
      return {offset,mismatch,wet,dry}
    }
    window.cornerFinish=()=>{
      const car=cars[44],rig=vehicle(car,'#d6d1c0'),damage=deformation(rig.body,car)
      const paint=rig.finish[1],half=car.width*.5,nose=car.length*.5
      renderer.setSize(768,480,false)
      function cornerView(){
        camera.position.set(half+.48,.49,-nose-.46);camera.lookAt(half*.86,.46,-nose*.89)
      }
      cornerView()
      const clean=render(rig.root)
      function strike(){
        damage.dent({front:.92,right:.89,total:.98,contact:{serial:1,right:half,forward:nose,paintColor:0xe04017,speed:12,slideRight:8,slideForward:9,slideUp:.72}})
      }
      strike()
      const shader={uniforms:{},vertexShader:'',fragmentShader:''}
      paint.onBeforeCompile(shader,renderer)
      const {transferStreaks,transferPigments}=shader.uniforms
      if(!transferStreaks.value.some(streak=>streak.w))throw Error('Corner paint transfer missing')
      const slope=shader.uniforms.panelSlope.value
      if(Math.abs(slope.x-.09)>1e-6||Math.abs(slope.w+.08)>1e-6||slope.y||slope.z)throw Error('Wrong corner scrape angles')
      const direction=shader.uniforms.panelSlide.value
      if(!(direction.x>.9&&direction.w<-.9&&!direction.y&&!direction.z))throw Error('Wrong corner damage direction')
      const compile=paint.onBeforeCompile,enabled={value:new Vector3(1,1,1)},relief={value:1},seamDamage={value:1},stretch={value:1}
      paint.onBeforeCompile=function(program,renderer){
        compile.call(this,program,renderer)
        program.uniforms.finishEnabled=enabled
        program.uniforms.paintRelief=relief
        program.uniforms.seamDamage=seamDamage
        program.uniforms.foldStretch=stretch
        program.fragmentShader='uniform vec3 finishEnabled; uniform float paintRelief,seamDamage,foldStretch;\\n'+program.fragmentShader
          .replace('*slide*station','*foldStretch*slide*station')
          .replace('endFold+sideFold','finishEnabled.x*endFold+finishEnabled.y*sideFold')
          .replace('float metalGrain=', 'float metalGrain=finishEnabled.z*')
          .replace('float scoreDepth=grooveCut-', 'float scoreDepth=grooveCut-paintRelief*')
          .replace('float stressFlake=smoothstep(', 'float stressFlake=seamDamage*smoothstep(')
      }
      const counts=[]
      for(let channel=0;channel<3;channel++){
        if(channel===2){
          camera.position.set(half+.31,.45,-nose*.74);camera.lookAt(half*.86,.42,-nose*.73)
        }
        const damaged=render(rig.root)
        enabled.value.setComponent(channel,0)
        counts.push(changedPixels(damaged,render(rig.root)))
        enabled.value.setComponent(channel,1)
      }
      cornerView()
      const tilted=render(rig.root)
      relief.value=0
      counts.push(changedPixels(tilted,render(rig.root)))
      relief.value=1
      seamDamage.value=0
      counts.push(changedPixels(tilted,render(rig.root)))
      seamDamage.value=1
      slope.set(0,0,0,0)
      counts.push(changedPixels(tilted,render(rig.root)))
      slope.set(.09,0,0,-.08)
      const edged=render(rig.root)
      direction.set(-direction.x,-direction.y,-direction.z,-direction.w)
      counts.push(changedPixels(edged,render(rig.root)))
      direction.set(-direction.x,-direction.y,-direction.z,-direction.w)
      stretch.value=0
      counts.push(changedPixels(edged,render(rig.root)))
      stretch.value=1
      function repair(){
        if(transferStreaks.value.some(streak=>streak.lengthSq())||transferPigments.value.some(color=>color.getHex()!==0xffffff))throw Error('Repair retained donor paint')
        for(const key of ['panelCenters','secondaryCenters','panelDamage','secondaryDamage','panelRise','secondaryRise','panelSlope','secondarySlope','panelSlide','secondarySlide']){
          if(shader.uniforms[key].value.lengthSq())throw Error('Stale '+key)
        }
        const restored=render(rig.root)
        if(clean.some((value,index)=>value!==restored[index]))throw Error('Corner repair changed clean pixels')
      }
      damage.restore();repair()
      for(const disabled of [false,true]){
        strike()
        if(changedPixels(tilted,render(rig.root)))throw Error('Repeated impact changed repaired corner finish')
        if(disabled)damage.dent({total:.98},{settings:{damage:false}})
        else damage.dent({total:0})
        repair()
      }
      dispose(rig.root)
      return counts
    }
    window.contactFacing=()=>{
      const car=cars[44],body=new Group(),east=car.width*.5
      const material=new MeshPhysicalMaterial({side:2}),height=car.height*.574*.54
      const geometry=new BufferGeometry(),points=[]
      for(const horizontal of [false,true]){
        for(const [depth,lift] of [[-.3,0],[.3,0],[-.3,.12],[.3,0],[.3,.12],[-.3,.12]]){
          if(horizontal)points.push(east-lift,height,depth)
          else points.push(east,height+lift,depth)
        }
      }
      geometry.setAttribute('position',new Float32BufferAttribute(points,3));geometry.computeVertexNormals()
      body.add(new Mesh(geometry,material))
      const damage=deformation(body,car),legacy={value:0}
      damage.dent({right:.61,total:.61,contact:{right:east,forward:.13,slideForward:-13,slideRight:0,paintColor:0x45adf9,speed:9}})
      const compile=material.onBeforeCompile
      material.onBeforeCompile=function(shader,renderer){
        compile.call(this,shader,renderer)
        shader.uniforms.testFacing=legacy
        shader.fragmentShader='uniform float testFacing;\\n'+shader.fragmentShader
          .replace('vec2 masks=panelMask(', 'contactFacing=mix(contactFacing,vec2(1.),testFacing); vec2 masks=panelMask(')
          .replace('#include <dithering_fragment>','#include <dithering_fragment>\\ngl_FragColor=vec4(abrasion,transferredPaint,0.,1.);')
      }
      renderer.setSize(512,320,false)
      camera.position.set(east+.36,height+.43,0);camera.lookAt(east-.06,height,0)
      const samples=[]
      for(const start of [0,6]){
        geometry.setDrawRange(start,6)
        legacy.value=0
        const current=render(body)
        legacy.value=1
        const previous=render(body)
        const masked=channel=>{
          let before=0,after=0
          for(let offset=channel;offset<current.length;offset+=4){
            before+=Number(previous[offset]>12);after+=Number(current[offset]>12)
          }
          return {before,after}
        }
        samples.push({abrasion:masked(0),transfer:masked(1)})
      }
      damage.restore();geometry.dispose();material.dispose()
      return samples
    }
    window.crossedWear=()=>{
      const car=cars[44],rig=vehicle(car,'#eee7d7'),damage=deformation(rig.body,car)
      const paint=rig.finish[1],east=car.width*.5,active={value:1}
      renderer.setSize(640,400,false)
      camera.position.set(east+.64,.46,0);camera.lookAt(east-.09,.46,0)
      const clean=render(rig.root)
      function configure(){
        const compile=paint.onBeforeCompile
        paint.onBeforeCompile=function(shader,renderer){
          compile.call(this,shader,renderer)
          shader.uniforms.crossingWeight=active
          shader.fragmentShader='uniform float crossingWeight;\\n'+shader.fragmentShader
            .replace('float overlap=max(endWear.y', 'float overlap=crossingWeight*max(endWear.y')
        }
      }
      const counts=[]
      for(const direction of [-1,1]){
        const strike=(total,sign)=>damage.dent({right:total,total,contact:{right:east,forward:.44*sign,slideForward:8,slideUp:1.52*sign}})
        strike(.45,direction)
        configure()
        function compare(){
          active.value=1
          const current=render(rig.root)
          active.value=0
          const changed=changedPixels(current,render(rig.root))
          active.value=1
          return changed
        }
        const single=compare()
        strike(.9,-direction)
        const double=compare()
        damage.restore()
        counts.push({single,double,repaired:changedPixels(clean,render(rig.root))})
      }
      dispose(rig.root)
      return counts
    }
    window.captureStacked=()=>{
      const car=cars[33],rig=vehicle(car,'#f5f3ec'),damage=deformation(rig.body,car)
      const width=640,height=400,offset=.146
      const dent=(total,paintRise)=>damage.dent({right:total,total,contact:{right:car.width*.5,forward:0,paintRise}})
      dent(.42,-offset);dent(.84,offset)
      const shader={uniforms:{},vertexShader:'',fragmentShader:''}
      rig.finish[1].onBeforeCompile(shader,renderer)
      const {panelDamage,secondaryDamage,panelMotion}=shader.uniforms
      if(Math.abs(secondaryDamage.value.w-.42)>1e-6)throw Error('Missing secondary door impact')
      const attributes=rig.body.children.filter(mesh=>mesh.isMesh).flatMap(({geometry})=>[geometry.attributes.position,geometry.attributes.normal])
      const versions=attributes.map(attribute=>attribute.version)
      const image=document.createElement('canvas'),context=image.getContext('2d')
      image.width=width*2;image.height=height*2
      renderer.setSize(width,height,false)
      camera.position.set(2.18,.41,-.09);camera.lookAt(.84,.41,0)
      scene.add(rig.root)
      for(let layer=0;layer<4;layer++){
        secondaryDamage.value.w=(layer&2)?.42:0
        panelDamage.value.w=secondaryDamage.value.w+((layer&1)?.42:0)
        renderer.render(scene,camera)
        if(panelMotion.value.lengthSq()||attributes.some((attribute,index)=>attribute.version!==versions[index]))throw Error('Door moved during scuff comparison')
        context.drawImage(renderer.domElement,layer%2*width,Math.floor(layer/2)*height)
      }
      const pixels=(layer,row)=>context.getImageData(layer%2*width,Math.floor(layer/2)*height+row*height/2,width,height/2).data
      const counts=[0,1].map(row=>[1,2,3].map(layer=>changedPixels(pixels(0,row),pixels(layer,row))))
      scene.remove(rig.root);damage.restore();dispose(rig.root)
      return {counts,image:image.toDataURL('image/jpeg',.97).split(',')[1]}
    }
    window.sillFinish=()=>{
      const rows=[]
      renderer.setSize(720,450,false)
      for(const index of [15,36]){
        const car=cars[index],rig=vehicle(car,'#eee7d7'),damage=deformation(rig.body,car)
        const half=car.width*.5,level=index===15?.126:.17
        function view(){camera.position.set(half+.36,level+.043,0);camera.lookAt(half,level,0)}
        view()
        const clean=render(rig.root)
        const strike=amount=>damage.dent({right:amount,total:amount,contact:{right:half,forward:0,slideForward:9,paintRise:-.22}})
        strike(.16);strike(.97)
        const sill=rig.body.children.find(mesh=>mesh.material?.userData.panelFollower&&mesh.geometry.attributes.panelRest)?.material
        if(!sill)throw Error(car.name+' missed carbon sill')
        const compile=sill.onBeforeCompile,mode={value:1}
        sill.onBeforeCompile=function(program,renderer){
          compile.call(this,program,renderer)
          program.uniforms.testSill=mode
          program.fragmentShader='uniform float testSill;\\n'+program.fragmentShader
            .replace('float sillZone=', 'float sillZone=min(testSill,1.)*')
            .replace('float split=strand', 'float split=(2.-testSill)*strand')
        }
        function frame(amount){mode.value=amount;return render(rig.root)}
        const active=frame(1),visible=changedPixels(active,frame(0)),strand=changedPixels(active,frame(2))
        camera.position.set(.17,car.height+.48,.18);camera.lookAt(0,car.height,.24)
        const roof=changedPixels(frame(0),frame(1))
        camera.position.set(half+.32,.49,.08);camera.lookAt(half,.49,.08)
        const door=changedPixels(frame(0),frame(1))
        damage.restore();view()
        const repair=changedPixels(clean,render(rig.root))
        rows.push({car:car.name,visible,strand,roof,door,repair})
        dispose(rig.root)
      }
      return rows
    }
    window.coatingLayers=()=>{
      const results=[]
      renderer.setSize(640,400,false)
      for(const index of [15,33,36,44,55,60,61]){
        const car=cars[index],rig=vehicle(car,'#eee7d7'),damage=deformation(rig.body,car)
        const paint=rig.finish[1],half=car.width*.5
        const film=rig.body.children.find(mesh=>mesh.material?.userData.panelFilm)?.material
        camera.position.set(half+.49,.33,-.07);camera.lookAt(half,.315,-.07)
        const clean=render(rig.root)
        const strike=amount=>damage.dent({right:amount,total:amount,contact:{right:half,forward:.07,slideForward:9}})
        strike(.13)
        const compile=paint.onBeforeCompile,mode={value:0}
        paint.onBeforeCompile=function(program,renderer){
          compile.call(this,program,renderer)
          program.uniforms.coatingTest=mode
          program.fragmentShader='uniform float coatingTest;\\n'+program.fragmentShader
            .replace('paintLoss*=smoothstep','if(coatingTest<1.5)paintLoss*=smoothstep')
            .replace('#include <dithering_fragment>','#include <dithering_fragment>\\nif(coatingTest>.5)gl_FragColor=vec4(primer,chips,grooveCut,1.);')
        }
        const coat=film?.onBeforeCompile,under={value:paint.color.clone()}
        if(film)film.onBeforeCompile=function(program,renderer){
          coat.call(this,program,renderer)
          if(program.uniforms.underFilm?.value!==paint.color)throw Error('Livery color source mismatch')
          program.uniforms.underFilm=under
        }
        const light=render(rig.root)
        let stripe=0
        if(film){
          under.value.set('#1323a2')
          stripe=changedPixels(light,render(rig.root))
          under.value.copy(paint.color)
        }
        function layers(channel){
          mode.value=channel
          const pixels=render(rig.root)
          return pixels
        }
        const shallow=layers(1),old=changedPixels(shallow,layers(2))
        strike(.96)
        const deep=changedPixels(shallow,layers(1))
        mode.value=0
        damage.restore()
        const repaired=changedPixels(clean,render(rig.root))
        results.push({name:car.name,old,deep,stripe,repaired})
        dispose(rig.root)
      }
      return results
    }
    window.captureSubstrate=mode=>{
      const plastic=mode==='plastic',zones=mode!=='substrate'&&!plastic,aramid=mode==='aramid',nismo=mode==='nismo'
      const car=cars[aramid?15:nismo?36:33],rig=vehicle(car,'#f5f3ec'),damage=deformation(rig.body,car)
      const material=rig.finish[1],name=aramid?'panelAramid':'panelCarbon'
      const masks=rig.body.children.map(mesh=>mesh.geometry?.attributes[name]).filter(Boolean).map(mask=>[mask,mask.array.slice()])
      if(!masks.length)throw Error(car.name+' missing substrate attribute '+name)
      if(!zones)material.userData.panelCarbon=false
      const forward=aramid?car.base*.5-.37:nismo?.9:.08
      damage.dent(zones?{right:.99,total:.99,contact:{right:car.width*.5,forward}}:{front:.99,total:.99,contact:{right:.37,forward:car.length*.5}})
      const image=document.createElement('canvas'),context=image.getContext('2d')
      const width=720,height=450
      image.width=width*2;image.height=height
      renderer.setSize(width,height,false)
      if(aramid){camera.position.set(1.54,.55,-forward);camera.lookAt(.98,.48,-forward)}
      else if(nismo){camera.position.set(1.4,.53,-forward);camera.lookAt(.86,.446,-forward)}
      else if(zones){camera.position.set(1.32,.466,-.115);camera.lookAt(.8,.413,-.08)}
      else{camera.position.set(.39,.459,-2.404);camera.lookAt(.33,.437,-2.06)}
      scene.add(rig.root)
      const compile=material.onBeforeCompile,composite={value:0}
      if(!zones)material.onBeforeCompile=function(shader,renderer){
        compile.call(this,shader,renderer)
        shader.uniforms.roadSkin=plastic?composite:{value:0}
        shader.uniforms.panelComposite=plastic?{value:0}:composite
      }
      for(let column=0;column<2;column++){
        composite.value=column
        if(zones)for(const [mask,original] of masks){
          if(column)mask.array.set(original)
          else mask.array.fill(0)
          mask.needsUpdate=true
        }
        renderer.render(scene,camera)
        context.drawImage(renderer.domElement,column*width,0)
      }
      const pixels=column=>context.getImageData(column*width,0,width,height).data
      const count=changedPixels(pixels(0),pixels(1))
      scene.remove(rig.root);damage.restore();dispose(rig.root)
      return {count,image:image.toDataURL('image/jpeg',.97).split(',')[1]}
    }
    window.captureRubber=(mode='rubber')=>{
      const multiple=mode==='rubber-pair',depth=mode==='rubber-depth'
      const car=cars[33],rig=vehicle(car,'#f5f3ec'),damage=deformation(rig.body,car)
      const sim=new Drive(path,car,{race:true,wet:false})
      sim.rivals.length=1
      const rival=sim.rivals[0]
      sim.traffic=[rival,sim.player]
      Object.assign(rival,{distance:1.25,side:car.width-.04,speed:24,plan:2,target:car.width})
      Object.assign(sim,{clock:1,speed:30,lat:8})
      sim.updateOpponents(1/120)
      const contact=sim.damage.contact
      if(!contact?.rubber)throw Error('Missing tyre contact on the player door')
      const image=document.createElement('canvas'),context=image.getContext('2d')
      const width=720,height=450
      image.width=width*2;image.height=height*2
      renderer.setSize(width,height,false)
      camera.position.set(2.39,.61,-.23);camera.lookAt(.94,.46,-.21)
      scene.add(rig.root)
      const first=contact.rubber,second={...first,forward:first.forward-.47,dirt:.77,foreBias:-.043}
      const depths=[[null],[{...first,depth:.094}],[first],[{...first,depth:.23}]]
      const variants=depth?depths:multiple?[[null],[first],[second],[first,second]]:[[null],[first],[{...first,dirt:.94}],[{...first,foreBias:.27}]]
      for(const [index,marks] of variants.entries()){
        if(multiple&&index)damage.restore()
        for(const rubber of marks){
          const impact={...contact,rubber}
          damage.dent({...sim.damage,contact:impact},sim)
        }
        renderer.render(scene,camera)
        context.drawImage(renderer.domElement,index%2*width,Math.floor(index/2)*height)
      }
      const pixels=index=>context.getImageData(index%2*width,Math.floor(index/2)*height,width,height).data
      const reference=pixels(depth?0:multiple?3:1),counts=(depth?[1,2,3]:multiple?[0,1,2]:[0,2,3]).map(index=>changedPixels(pixels(index),reference))
      scene.remove(rig.root);damage.restore();dispose(rig.root)
      return {counts,image:image.toDataURL('image/jpeg',.97).split(',')[1]}
    }
    window.captureTransfer=(heavy=false,multiple=false)=>{
      const car=cars[33],rig=vehicle(car,'#f5f3ec'),damage=deformation(rig.body,car)
      const contact={wall:false,speed:9,right:car.width*.5,forward:-.38,paintColor:0x174dda,slideRight:-9,slideForward:22,slideUp:multiple?-1.86:0}
      const state={front:0,rear:0,left:0,right:heavy?.99:.59,total:heavy?.99:.59,contact}
      const sim={clock:1,settings:{damage:true,wet:false},speed:0,damage:state}
      const image=document.createElement('canvas'),context=image.getContext('2d')
      image.width=1440;image.height=900
      renderer.setSize(720,450,false)
      renderer.setClearColor(0x394451)
      camera.position.set(3,.69,-.5);camera.lookAt(0,.6,0)
      if(heavy){camera.position.set(1.91,.51,-.28);camera.lookAt(.84,.4,.07)}
      scene.add(rig.root)
      for(let index=0;index<4;index++){
        if(multiple){
          if(index===2)state.contact={...contact,paintColor:0xde2c07,forward:-.04,slideForward:-16,paintRise:.052}
          sim.clock=[1,1.2,1.21,1.41][index]
          damage.dent(state,sim)
        }else if(index){sim.clock=[0,1,1.012,1.2][index];damage.dent(state,sim)}
        renderer.render(scene,camera)
        context.drawImage(renderer.domElement,index%2*720,Math.floor(index/2)*450)
      }
      scene.remove(rig.root);damage.restore();dispose(rig.root)
      return image.toDataURL('image/jpeg',.94).split(',')[1]
    }
    window.damageCheck=(ids,oblique)=>cars.filter(car=>!ids.length||ids.includes(car.id)).map(car=>{
      if(car.id===33){
        splitContact(car);checkPanels(car);splitGlazing(car);paneBoundary(car);rotatingLamp();simplifiedLamps(car)
        const trim=new MeshStandardMaterial()
        trim.userData.trimScuffs=true
        for(const material of [new MeshPhysicalMaterial(),new MeshStandardMaterial(),trim]){
          paintSeams(car,material.clone(),true)
          paintSeams(car,material)
        }
      }
      const rig=vehicle(car,car.color),damage=deformation(rig.body,car)
      checkPanelLayout(rig.body,car)
      if(car.id===33){rearLights(rig,damage,car);transferPaint(rig,damage,car);checkWindshield(rig,damage,car)}
      const preview=render(rig.root)
      const rival=[12,14,23,31,32].includes(car.id)?vehicle(car,'#2672df',true):null
      const rivalPreview=rival&&render(rival.root)
      const meshes=rig.body.children.filter(mesh=>mesh.isMesh)
      const geometries=()=>meshes.map(mesh=>mesh.geometry)
      const finishes=meshes.map(({material,geometry})=>({
        compile:material.onBeforeCompile,cache:material.customProgramCacheKey,box:geometry.boundingBox,sphere:geometry.boundingSphere
      }))
      const capture=()=>geometries().map(geometry=>({
        positions:geometry.attributes.position.array.slice(),
        normals:geometry.attributes.normal.array.slice()
      }))
      const original=capture(),edge=new Vector3(),cross=new Vector3()
      function triangleArea(positions,index){
        triangleCross(positions,index,edge,cross)
        return Math.hypot(cross.x,cross.y,cross.z)
      }
      let faces=0
      const reference=original.map(({positions})=>{
        const normals=new Float64Array(positions.length/9*4)
        for(let index=0;index<positions.length;index+=9){
          const area=triangleArea(positions,index)
          if(!Number.isFinite(area))throw Error(car.name+' non-finite initial triangle')
          if(area<=1e-9)continue
          const offset=index/9*4
          normals[offset]=cross.x/area;normals[offset+1]=cross.y/area;normals[offset+2]=cross.z/area
          normals[offset+3]=area
          faces++
        }
        return normals
      })
      let flips=0,minRatio=1,degenerate=0,invalid=0,maxNormalError=0
      const examples=[],repairIssues=[]
      const before=new Vector3(),after=new Vector3(),rotation=new Quaternion(),expected=new Vector3(),actual=new Vector3()
      let firstHit=0,slowestHit=0
      const steps=repeatedHits()
      const angled=[]
      if(oblique)for(const end of [-1,1])for(const side of [-1,1])for(const strike of [.33,.96]){
        const impact={front:0,rear:0,left:0,right:0,total:1,contact:{right:side*car.width*.5,forward:end*car.length*.5,paintRise:side*end*.14}}
        impact[end>0?'front':'rear']=1
        impact[side>0?'right':'left']=strike
        angled.push(impact)
      }
      const cases=[...impacts(car),...angled,...steps,...steps]
      const verifyGpu=car.id===41||car.id===42
      const versions=()=>meshes.map(({geometry})=>geometry.attributes.position.version+geometry.attributes.normal.version)
      const uploads=meshes.flatMap(({geometry})=>[geometry.attributes.position,geometry.attributes.normal]).map(buffer=>({buffer,previous:buffer.array.slice()}))
      let fullBytes=0,dirtyBytes=0,restBytes=0
      function syncBuffers(measure=false){
        if(measure)for(const {geometry} of meshes){
          const rest=geometry.attributes.panelRest
          if(rest&&rest!==geometry.attributes.position)restBytes+=rest.array.byteLength
          if(geometry.attributes.glassPane)restBytes+=geometry.attributes.glassPane.array.byteLength
        }
        for(const [index,{buffer,previous}] of uploads.entries()){
          const {array,updateRanges}=buffer
          if(measure)fullBytes+=array.byteLength
          let bound=-1
          for(const {start,count} of updateRanges){
            if(start<=bound)throw Error(car.name+' overlapping upload ranges')
            bound=start+count
            if(start<0||count<=0||start+count>array.length)throw Error(car.name+' invalid upload range')
            if(measure)dirtyBytes+=count*array.BYTES_PER_ELEMENT
            previous.set(array.subarray(start,start+count),start)
          }
          for(let offset=0;offset<array.length;offset++)if(previous[offset]!==array[offset]){
            const attribute=index%2?'normal':'position'
            throw Error(car.name+' missed vertex upload in mesh '+Math.floor(index/2)+' '+attribute+'['+offset+'] '+previous[offset]+' vs '+array[offset]+' ranges '+JSON.stringify(updateRanges))
          }
        }
      }
      const unchanged=(state,phase)=>{
        const baseline=versions()
        damage.dent(state)
        if(versions().some((version,index)=>version!==baseline[index]))throw Error(car.name+' redundant buffer upload during '+phase)
      }
      unchanged({front:0.001,total:0.001},'minor contact')
      for(const state of cases){
        for(const {geometry} of meshes)rotated.delete(geometry)
        const start=performance.now()
        damage.dent(state)
        const delay=performance.now()-start
        unchanged(state,'duplicate contact')
        if(state===cases[0])firstHit=delay
        else slowestHit=Math.max(slowestHit,delay)
        syncBuffers(state===cases[0])
        if(verifyGpu&&(state===cases[0]||state===cases[2])){
          render(rig.root)
          readBack(car,uploads,state===cases[0]?'single impact':'two impacts before render')
        }
        for(const [group,geometry] of geometries().entries()){
          const referenceNormals=reference[group]
          const positions=geometry.attributes.position.array,normals=geometry.attributes.normal.array
          const facing=rotated.get(geometry)??normals
          for(let index=0,offset=0;index<positions.length;index+=9,offset+=4){
            const area=referenceNormals[offset+3]
            if(!area)continue
            before.fromArray(referenceNormals,offset)
            const current=triangleArea(positions,index),ratio=cross.dot(before)/area
            if(current<area*1e-5)degenerate++
            if(ratio<0)flips++
            if(ratio<0&&examples.length<4){
              examples.push({group,index,area,ratio,step:cases.indexOf(state),vertices:Array.from(original[group].positions.slice(index,index+9)),deformed:Array.from(positions.slice(index,index+9))})
            }
            minRatio=Math.min(minRatio,ratio)
            if(!Number.isFinite(ratio))invalid++
            after.copy(cross).normalize()
            rotation.setFromUnitVectors(before,after)
            for(let vertex=index;vertex<index+9;vertex+=3){
              expected.fromArray(original[group].normals,vertex).applyQuaternion(rotation)
              actual.fromArray(facing,vertex)
              const error=expected.distanceToSquared(actual)
              if(error>.00001&&examples.length<4)examples.push({group,index,vertex,step:cases.indexOf(state),error,area,expected:expected.toArray(),actual:actual.toArray(),vertices:Array.from(original[group].positions.slice(index,index+9)),deformed:Array.from(positions.slice(index,index+9)),mirror:!!geometry.userData.mirrorParts})
              if(!Number.isFinite(error)||actual.lengthSq()<1e-10)invalid++
              else maxNormalError=Math.max(maxNormalError,error)
              if(facing!==normals){
                expected.fromArray(normals,vertex)
                if(!(Math.abs(expected.lengthSq()-1)<1e-5&&actual.dot(expected)>.94))invalid++
              }
            }
          }
        }
      }
      if(!geometries().some((geometry,index)=>geometry.attributes.position.array.some((component,item)=>component!==original[index].positions[item])))throw Error(car.name+' unchanged by collisions')
      let restoreErrors=0
      function verifyRepair(){
        function issue(group,field,item,actual,expected){
          restoreErrors++
          if(repairIssues.length<4)repairIssues.push({group,field,item,actual,expected})
        }
        meshes.forEach(({geometry,material},index)=>{
          const position=geometry.attributes.position.array,normal=geometry.attributes.normal.array
          const finish=finishes[index]
          if(geometry.attributes.panelRest)issue(index,'stale surface coordinates')
          if(geometry.attributes.glassPane)issue(index,'stale pane partition')
          if(material.onBeforeCompile!==finish.compile||material.customProgramCacheKey!==finish.cache)issue(index,'material')
          if(geometry.boundingBox!==finish.box||geometry.boundingSphere!==finish.sphere)issue(index,'bounds')
          for(let item=0;item<position.length;item++)if(position[item]!==original[index].positions[item])issue(index,'position',item,position[item],original[index].positions[item])
          for(let item=0;item<normal.length;item++)if(normal[item]!==original[index].normals[item])issue(index,'normal',item,normal[item],original[index].normals[item])
        })
      }
      const damaged=render(rig.root),pixels=changedPixels(preview,damaged)
      const released=scuffBuffers(car,rig.body)
      if(verifyGpu)readBack(car,uploads,'repeated impacts')
      if(pixels<100)throw Error(car.name+' no visible impact')
      let scuffPixels=0,crackPixels=0
      if([15,33,44].includes(car.id)){
        const state=cases.at(-1),baseline=versions()
        const moving={damage:state,settings:{damage:true},clock:0.22,speed:77,airDamageDrag:655}
        damage.dent(state,moving)
        const active=render(rig.root)
        moving.clock+=.042;damage.dent(state,moving)
        if(!changedPixels(active,render(rig.root)))throw Error(car.name+' damaged panels not responding to airflow')
        moving.speed=0;damage.dent(state,moving)
        if(changedPixels(damaged,render(rig.root)))throw Error(car.name+' stationary panels vibrating')
        moving.speed=26;moving.airDamageDrag=0;moving.clock=.451
        moving.wheels=Array.from({length:4},()=>({bumpVelocity:1.46,velocity:0,load:0,staticLoad:3200}))
        damage.dent(state,moving)
        if(changedPixels(damaged,render(rig.root)))throw Error(car.name+' airborne wheel shook panels')
        moving.wheels[1].load=3480;moving.clock=.468;damage.dent(state,moving)
        if(!changedPixels(damaged,render(rig.root)))throw Error(car.name+' missing right front panel response')
        moving.speed=0;moving.clock=1.18;damage.dent(state,moving)
        if(changedPixels(damaged,render(rig.root)))throw Error(car.name+' panel rebound did not settle')
        if(versions().some((version,index)=>version!==baseline[index]))throw Error(car.name+' panel motion uploaded geometry')
        function isolate(material){
          const index=meshes.findIndex(mesh=>mesh.material===material)
          const {onBeforeCompile,customProgramCacheKey}=material
          material.onBeforeCompile=finishes[index].compile
          material.customProgramCacheKey=finishes[index].cache
          material.needsUpdate=true
          const difference=changedPixels(damaged,render(rig.root))
          material.onBeforeCompile=onBeforeCompile
          material.customProgramCacheKey=customProgramCacheKey
          material.needsUpdate=true
          return difference
        }
        scuffPixels=isolate(rig.finish[1]);crackPixels=isolate(rig.finish[0])
        if(scuffPixels<8)throw Error(car.name+' missing paint scuffs')
        if(crackPixels<4)throw Error(car.name+' missing glass cracks')
        if(car.id===33){
          const trim=meshes.find(mesh=>mesh.material.userData.trimScuffs)?.material
          if(!trim||isolate(trim)<8)throw Error(car.name+' missing graphite damage')
        }
      }
      let rivalAfter,rivalReleased
      if(rival){
        if(changedPixels(rivalPreview,render(rival.root)))throw Error(car.name+' impact leaked into rival')
        const rivalDamage=deformation(rival.body,car)
        rivalDamage.dent(steps[0])
        rivalAfter=render(rival.root)
        rivalReleased=scuffBuffers(car,rival.body)
        if(changedPixels(rivalPreview,rivalAfter)<100)throw Error(car.name+' no visible rival damage')
      }
      damage.restore();verifyRepair();syncBuffers()
      released()
      if(changedPixels(preview,render(rig.root)))throw Error(car.name+' visible damage persisted after restoration')
      if(verifyGpu)readBack(car,uploads,'repair')
      if(rival){
        if(changedPixels(rivalAfter,render(rival.root)))throw Error(car.name+' restoring player affected rival')
        dispose(rival.root)
        rivalReleased()
      }
      damage.dent(cases[0]);damage.dent({total:0});verifyRepair()
      if(verifyGpu){
        for(const state of steps){
          damage.dent(state)
          damage.dent(cases[1])
          damage.restore()
          verifyRepair();syncBuffers()
          if(changedPixels(preview,render(rig.root)))throw Error(car.name+' paint failed repeated repair')
          readBack(car,uploads,'repeated repair')
        }
      }
      dispose(rig.root)
      return {id:car.id,name:car.name,faces,flips,degenerate,invalid,restoreErrors,minRatio,maxNormalError,examples,repairIssues,firstHit,slowestHit,pixels,scuffPixels,crackPixels,dirtyBytes,fullBytes,restBytes}
    })
  `},bundle:true,write:false,target:'es2022'})
  const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader']})
  try{
    const windshields=process.argv.includes('--windshields')
    const lampSurfaces=process.argv.includes('--lamp-surfaces')
    const oblique=process.argv.includes('--oblique')
    const ids=process.argv.slice(2).filter(arg=>arg!=='--windshields'&&arg!=='--oblique'&&arg!=='--lamp-surfaces').map(Number),rows=[]
    let total=ids.length
    do{
      const page=await browser.newPage(),errors=[]
      page.on('pageerror',error=>errors.push(error.stack||error.message))
      page.on('console',message=>{if(message.type()==='error')errors.push(message.text())})
      await page.addScriptTag({content:bundle.outputFiles[0].text})
      if(profile){
        for(const id of ids.filter(Number.isFinite)){
          const samples=await page.evaluate(index=>window.dentProfile(index),id)
          assert.deepEqual(errors,[])
          const heavy=samples.slice(3)
          const median=field=>{
            const ordered=heavy.map(row=>row[field]).sort((first,second)=>first-second)
            return Math.round((ordered[4]+ordered[5])*5)/10
          }
          const fields=['total','setup','shape','brace','normals','lights','head','tail','display','identical']
          const result={id,median:Object.fromEntries(fields.map(key=>[key,median(key)])),peak:Math.max(...samples.slice(1).map(row=>row.total)),frames:samples.map(row=>[row.position,row.normal,row.pixels,row.lampHash])}
          if(process.argv.includes('--verbose'))console.table(samples)
          console.log(JSON.stringify(result))
        }
        return
      }
      if(process.argv.includes('--mirror-render')){
        function verifyMirror(result,name){
          const {counts,image}=result
          assert.deepEqual(errors,[])
          require('node:fs').writeFileSync(name,Buffer.from(image,'base64'))
          assert(counts.slice(0,6).every(value=>value>30)&&counts.slice(6,8).every(value=>value===0)&&counts.slice(8).every(value=>value>0))
        }
        const desktop=await page.evaluate(()=>window.captureMirror())
        console.log('Exterior, shard normals, shadow, interior, shared, shard shadow, two repairs, wet refraction, trapped beads, shared refraction, interior and exterior flex and recovery',desktop.counts)
        console.log('Mirror stereo balance in dB',desktop.pans)
        verifyMirror(desktop,'damage-mirrors.jpg')
        if(process.argv.includes('--mobile'))for(const viewport of [{width:390,height:844},{width:844,height:390}]){
          const mobile=await browser.newPage({viewport,isMobile:true,hasTouch:true})
          mobile.on('pageerror',error=>errors.push(error.stack||error.message))
          mobile.on('console',message=>{if(message.type()==='error')errors.push(message.text())})
          await mobile.addScriptTag({content:bundle.outputFiles[0].text})
          const result=await mobile.evaluate(size=>window.captureMirror(size),viewport)
          await mobile.close()
          console.log('Mobile mirror rendering',viewport,result.counts)
          verifyMirror(result,'damage-mirrors-'+viewport.width+'x'+viewport.height+'.jpg')
        }
        return
      }
      if(process.argv.includes('--side-glass')){
        const counts=await page.evaluate(()=>window.sideGlass())
        assert.deepEqual(errors,[])
        console.log('Side window fracture height change in mm and isolated pixels',counts)
        assert.equal(counts.length,11)
        assert(counts.every(({delta,low,high})=>delta>1&&low>50&&high>50))
        return
      }
      if(process.argv.includes('--rear-glass')){
        const counts=await page.evaluate(()=>window.rearGlass())
        assert.deepEqual(errors,[])
        console.log('Rear window fracture pixels',counts)
        assert(counts.every(({changed})=>changed>100))
        return
      }
      if(process.argv.includes('--glass-bond')){
        const counts=await page.evaluate(()=>window.glassBond())
        assert.deepEqual(errors,[])
        console.log('Glass crack and retained water drift under a controlled pane translation',counts)
        assert(counts.every(({drift,beadDrift,old,oldBeads})=>drift<20&&beadDrift<20&&old>100&&oldBeads>100))
        assert(counts.every(({crossing,crossingWet})=>crossing>100&&crossingWet>100))
        assert(counts.every(({shear,shearWet})=>shear<20&&shearWet<20))
        return
      }
      if(process.argv.includes('--bevel')){
        const {image,counts,coreCounts,beadCounts,shardCounts,grainCounts}=await page.evaluate(()=>window.captureBevel())
        assert.deepEqual(errors,[])
        require('node:fs').writeFileSync('damage-bevel.jpg',Buffer.from(image,'base64'))
        console.log('Dry and wet glass edge pixels',counts)
        console.log('Dry and wet impact core pixels',coreCounts)
        console.log('Dry and wet crack bead pixels',beadCounts)
        console.log('Dry and wet impact shard pixels',shardCounts)
        console.log('Dry and wet crack edge grain pixels',grainCounts)
        assert(grainCounts.every(count=>count>600))
        assert(shardCounts.every(count=>count>10))
        assert(beadCounts[0]===0&&beadCounts[1]>10)
        assert(counts.every(count=>count>80))
        assert(coreCounts.every(count=>count>0))
        return
      }
      if(process.argv.includes('--lamp-panes')){
        const results=await page.evaluate(()=>window.lampPanes())
        assert.deepEqual(errors,[])
        console.log('Separated lens pixels across a 6 mm gap',results)
        assert(results.every(({isolated,joined,fractured})=>isolated===0&&joined>10&&fractured>10))
        assert(results.every(({repaired,previous,next})=>repaired===0&&previous===0&&next>10))
        assert(results.every(({crossing,blocked})=>crossing>10&&blocked===0))
        return
      }
      if(process.argv.includes('--lamps')){
        const {image,counts,beadCounts,hazeCounts,emitterCounts}=await page.evaluate(()=>window.captureLamps())
        assert.deepEqual(errors,[])
        require('node:fs').writeFileSync('damage-lamps.jpg',Buffer.from(image,'base64'))
        console.log('Dry and wet front/rear lamp crack pixels',counts)
        console.log('Dry and wet front/rear isolated bead pixels',beadCounts)
        console.log('Dry and wet front/rear isolated lens crazing pixels',hazeCounts)
        console.log('Dry and wet front/rear localized emitter loss pixels',emitterCounts)
        assert(emitterCounts.every(([dry,wet])=>dry>10&&wet>10))
        assert(hazeCounts.every(([dry,wet])=>dry>20&&dry>wet))
        assert(counts.every(([fracture,wet])=>fracture>80&&wet>20))
        assert(beadCounts.every(([dry,wet])=>dry===0&&wet>600))
        return
      }
      if(process.argv.includes('--glass')){
        const image=await page.evaluate(()=>window.captureGlass())
        assert.deepEqual(errors,[])
        require('node:fs').writeFileSync('damage-glass.jpg',Buffer.from(image,'base64'))
        return
      }
      if(process.argv.includes('--wall')||process.argv.includes('--film')||process.argv.includes('--barrier')||process.argv.includes('--fold')||process.argv.includes('--spray')){
        const spray=process.argv.includes('--spray'),wet=spray||process.argv.includes('--film'),barrier=process.argv.includes('--barrier'),fold=process.argv.includes('--fold')
        const {image,counts}=await page.evaluate(options=>window.captureWall(...options),[wet,barrier,fold,spray])
        assert.deepEqual(errors,[])
        require('node:fs').writeFileSync(spray?'damage-spray.jpg':wet?'damage-film.jpg':barrier?'damage-barrier.jpg':fold?'damage-fold.jpg':'damage-wall.jpg',Buffer.from(image,'base64'))
        console.log(spray?'Right spray':wet?'Water film':barrier?'Barrier coating':fold?'Metal fold':'Wall scrape','pixels on right, front, rear',counts)
        if(spray)assert(counts[0]>=80&&counts[1]>=80&&!counts[2])
        else assert(counts.every(count=>count>=80))
        return
      }
      if(process.argv.includes('--wet-grooves')){
        const counts=await page.evaluate(()=>window.wetGrooves())
        assert.deepEqual(errors,[])
        console.log('Groove film 64x error mask vs rest and paint coordinates, wet and dry highlight pixels',counts)
        assert(counts.offset>80&&counts.mismatch===0&&counts.wet>80&&counts.dry===0)
        return
      }
      if(process.argv.includes('--corner-finish')){
        const counts=await page.evaluate(()=>window.cornerFinish())
        assert.deepEqual(errors,[])
        console.log('Corner front and side folds, bare metal grain, transferred paint relief, seam fracture, sliding angle, direction and fold stretch pixels',counts,'and three clean repairs')
        assert(counts.every(count=>count>=80))
        return
      }
      if(process.argv.includes('--contact-facing')){
        const [door,lip]=await page.evaluate(()=>window.contactFacing())
        assert.deepEqual(errors,[])
        console.log('Door and perpendicular lip abrasion and paint pixels',door,lip)
        for(const channel of ['abrasion','transfer']){
          assert(door[channel].before>80&&door[channel].after===door[channel].before)
          assert(lip[channel].before>80&&lip[channel].after===0)
        }
        return
      }
      if(process.argv.includes('--crossed-wear')){
        const counts=await page.evaluate(()=>window.crossedWear())
        assert.deepEqual(errors,[])
        console.log('Secondary scratch line pixels for both strike orders',counts)
        assert(counts.every(({single,double,repaired})=>single===0&&double>50&&repaired===0))
        return
      }
      if(process.argv.includes('--stacked')){
        const {counts,image}=await page.evaluate(()=>window.captureStacked())
        assert.deepEqual(errors,[])
        require('node:fs').writeFileSync('damage-stacked.jpg',Buffer.from(image,'base64'))
        const [upper,lower]=counts
        console.log('Lower, upper and stacked scuff pixels in top/bottom halves',counts)
        assert(upper[1]>upper[0]&&lower[0]>lower[1])
        assert(upper[2]>80&&lower[2]>80)
        return
      }
      if(process.argv.includes('--sill-finish')){
        const results=await page.evaluate(()=>window.sillFinish())
        assert.deepEqual(errors,[])
        console.log('Carbon sill and strand pixels, roof, door and repair differences',results)
        assert(results.every(row=>row.visible>80&&row.strand>10&&!row.roof&&!row.door&&!row.repair))
        return
      }
      if(process.argv.includes('--coating-layers')){
        const results=await page.evaluate(()=>window.coatingLayers())
        assert.deepEqual(errors,[])
        console.log('Light vs earlier primer, deep abrasion, stripe color and repair pixels',results)
        assert(results.every(row=>row.old>10&&row.deep>100&&!row.repaired))
        assert(results[1].stripe>10)
        return
      }
      const substrates=['substrate','plastic','skin','aramid','nismo'].filter(mode=>process.argv.includes('--'+mode))
      for(const mode of substrates){
        const {image,count}=await page.evaluate(mode=>window.captureSubstrate(mode),mode)
        assert.deepEqual(errors,[])
        require('node:fs').writeFileSync('damage-'+mode+'.jpg',Buffer.from(image,'base64'))
        console.log(mode,'substrate pixels',count)
        assert(count>=100)
      }
      const tyreModes=['rubber','rubber-pair','rubber-depth'].filter(mode=>process.argv.includes('--'+mode))
      for(const mode of tyreModes){
        const {image,counts}=await page.evaluate(mode=>window.captureRubber(mode),mode)
        assert.deepEqual(errors,[])
        require('node:fs').writeFileSync('damage-'+mode+'.jpg',Buffer.from(image,'base64'))
        console.log(mode,'changed tyre print pixels',counts)
        assert(counts.every(count=>count>100))
        if(mode==='rubber-pair')assert(counts[0]>Math.max(counts[1],counts[2]))
        if(mode==='rubber-depth')assert(counts[0]<counts[1]&&counts[1]<counts[2])
      }
      if(tyreModes.length)return
      if(process.argv.includes('--transfer')||process.argv.includes('--chips')||process.argv.includes('--layers')){
        const heavy=process.argv.includes('--chips'),multiple=process.argv.includes('--layers')
        const image=await page.evaluate(options=>window.captureTransfer(...options),[heavy,multiple])
        assert.deepEqual(errors,[])
        require('node:fs').writeFileSync(heavy?'damage-chips.jpg':multiple?'damage-layers.jpg':'damage-transfer.jpg',Buffer.from(image,'base64'))
        return
      }
      if(substrates.length)return
      if(!total){
        total=await page.evaluate(()=>window.fleetCount)
        for(let index=0;index<total;index++)ids.push(index)
      }
      const batch=ids.slice(rows.length,rows.length+(lampSurfaces||windshields?4:2))
      const result=await page.evaluate(({subset,windshields,oblique,lampSurfaces})=>lampSurfaces?window.checkLampSurfaces(subset):windshields?window.windshieldCheck(subset):window.damageCheck(subset,oblique),{subset:batch,windshields,oblique,lampSurfaces})
      assert.equal(result.length,batch.length)
      assert.deepEqual(errors,[])
      rows.push(...result)
      await page.close()
      console.log(rows.length+' / '+total+' complete')
    }while(rows.length<total)
    if(lampSurfaces){
      const failures=rows.filter(row=>row.misses.length),samples=rows.reduce((sum,row)=>sum+row.samples,0)
      for(const row of failures)console.log(row.id,row.name,JSON.stringify(row.misses))
      console.log(samples,'fracture centers on',rows.filter(row=>row.samples).length,'models,',failures.length,'models missed, max error (mm)',Math.max(...rows.map(row=>row.error))*1000)
      assert(samples>0)
      assert.equal(failures.length,0)
      return
    }
    if(windshields){
      const windows=rows.filter(row=>row.available)
      const failures=windows.filter(row=>!row.correct)
      for(const row of failures)console.log(row.id,row.name,JSON.stringify(row.detail))
      console.log(windows.length,'windshields,',failures.length,'mismatches, peak projected error (mm)',Math.max(...windows.map(row=>row.error))*1000)
      for(const collection of ['rays','forks','rings'])console.log(collection,windows.reduce((count,row)=>count+row[collection],0))
      assert(windows.length>0)
      assert.equal(failures.length,0)
      return
    }
    console.log(`Visible pixel changes per model: ${Math.min(...rows.map(row=>row.pixels))} to ${Math.max(...rows.map(row=>row.pixels))}`)
    for(const row of rows)if(row.scuffPixels)console.log(`${row.name} paint-only pixel changes: ${row.scuffPixels}`)
    const ratio=rows.reduce((sum,row)=>sum+row.dirtyBytes,0)/rows.reduce((sum,row)=>sum+row.fullBytes,0)
    console.log(`First hit position and normal update ranges vs full buffers: ${(ratio*100).toFixed(1)}%`)
    console.log('Additional first hit scuff buffer bytes, all tested players:',rows.reduce((total,row)=>total+row.restBytes,0))
    const output=rows.map(({id,name,faces,flips,degenerate,invalid,restoreErrors,minRatio,maxNormalError,firstHit,slowestHit})=>({id,name,faces,flips,degenerate,invalid,restoreErrors,minRatio:+minRatio.toFixed(4),normalError:+maxNormalError.toFixed(7),firstMs:Math.round(firstHit),repeatMs:Math.round(slowestHit)}))
    console.table(output.filter(row=>process.argv.length>2||[12,14,23,31,32].includes(row.id)||row.flips||row.degenerate||row.invalid||row.restoreErrors||row.normalError>0.00001))
    const failures=rows.filter(row=>row.flips||row.degenerate||row.invalid||row.restoreErrors||row.maxNormalError>0.00001)
    console.log(`Checked ${rows.length} vehicle models; ${failures.length} failures`)
    for(const failure of failures)console.error(failure.id,JSON.stringify({triangles:failure.examples,repaired:failure.repairIssues}))
    assert.equal(rows.length,total)
    assert.equal(failures.length,0)
  }finally{await browser.close()}
}

check().catch(error=>{console.error(error);process.exitCode=1})
