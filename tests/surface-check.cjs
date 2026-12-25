const assert=require('node:assert/strict')

async function kerbTransitions(path,expectedEnds,expectedPaint){
  const {wheelRoad,roadProfile}=await import('../tyres.js')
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
      const boundary=(index+Number(leaving))*path.step
      for(const travel of [.12,.6,1.38]){
        const here=wheelRoad(path,point,boundary,wheel)
        const height=roadProfile(wheel,path,here,.75,boundary,30,side*(here.width+.75),travel)
        assert.ok(Math.abs(wheel.curbShare-.5)<1e-8)
        assert.ok(height>=0&&height<.01)
        const feedback=wheel.curb
        let integrated=0,vibration=0
        for(let sample=0;sample<100;sample++){
          const along=boundary+((sample+.5)/100-.5)*travel
          const row=wheelRoad(path,point,along,wheel)
          integrated+=roadProfile(wheel,path,row,.75,along,30,side*(row.width+.75))/100
          vibration+=wheel.curb/100
        }
        assert.ok(Math.abs(height-integrated)<.000001)
        assert.ok(feedback>0&&Math.abs(feedback-vibration)<.000001)
      }
      transitions++
    }
  }
  assert.equal(transitions,expectedEnds)
  assert.equal(painted,expectedPaint)
}

async function glenGravel(path){
  const {Drive,sampleRoad}=await import('../drive.js')
  const {cars}=await import('../catalog.js')
  const {groundGrip,rollingResistance,runoffFootprint}=await import('../tyres.js')
  const {effectProfile}=await import('../effects.js')
  const {gravelContact}=await import('../weather-cover.js')
  const {glenPaint:{branch}}=await import('../surface.js')
  const length=Math.hypot(branch.eastSpan,branch.southSpan)
  const axisX=-branch.southSpan/length,axisZ=branch.eastSpan/length
  let count=0,edges=0,playerContacts=0,vergeContacts=0,stripeContacts=0,colorContacts=0,paintRuns=0
  let loopEdges=0,loopContacts=0,accessContacts=0
  for(const car of cars)for(const wet of [false,true]){
    const sim=new Drive(path,car,{wet,race:true})
    const rival=sim.rivals[0]
    sim.rivals.length=1;sim.traffic=[rival,sim.player];sim.clock=1
    const station=4014,road=path.get(station/path.step)
    const inspect=(edge,gravel)=>{
      const side=-road.width-edge
      Object.assign(rival,{distance:station,speed:8,side,sideSpeed:0,heading:0})
      sim.updateOpponents(0)
      assert.ok(Math.abs(rival.side-side)<.001&&!rival.damage.contact)
      return rival.wheels.map(wheel=>{
        assert.equal(gravelContact(path,road,station,side,wheel,0,1),gravel)
        assert.ok(Math.abs(wheel.gravelShare-Number(gravel))<1e-10)
        return {grip:groundGrip(sim,wheel,8),resistance:rollingResistance(sim,wheel)}
      })
    }
    const paved=inspect(9,false),stones=inspect(31,true)
    for(const [corner,sample] of stones.entries()){
      assert.ok(sample.grip<paved[corner].grip)
      assert.ok(sample.resistance>paved[corner].resistance+.19)
      count++
    }
    const driver=new Drive(path,car,{wet,race:false})
    for(const mark of [2256,2268,2298,2280,-2280,2292,-2292,3996,4014,4044,4764,4812,-4764,-4812]){
      const station=Math.abs(mark),lawn=station<2400,access=station===2280||station===2292
      const boundary=access?mark<0?'accessOuter':'accessEdge':lawn?'grassEdge':mark<0?'gravelOuter':'gravelEdge'
      const stoneEdge=!lawn&&mark<0
      const index=station/path.step,first=path.get(index),next=path.get(index+1),sign=lawn?-1:first.gravelSide
      const near=sign*(first.width+first[boundary]),far=sign*(next.width+next[boundary])
      const startX=first.x+near*first.rx,startZ=first.z+near*first.rz
      const east=next.x+far*next.rx-startX,south=next.z+far*next.rz-startZ
      for(const front of [true,false]){
        const wheel=rival.wheels.find(wheel=>wheel.front===front&&wheel.side===sign)
        const axle=(front?1:-1)*car.base*.5
        const ratio=.5-.32*Math.sign(axle),distance=station+path.step*ratio
        const road=sampleRoad(path,index,ratio,rival.road)
        const depth=(startX-road.x)*road.rz-(startZ-road.z)*road.rx
        const section=(axle-depth)/(east*road.rz-south*road.rx)
        assert.ok(section>.05&&section<.95)
        const side=(startX+east*section-road.x)*road.rx+(startZ+south*section-road.z)*road.rz-wheel.offset
        Object.assign(rival,{distance,speed:8,side,sideSpeed:0,heading:0})
        sim.updateOpponents(0)
        assert.ok(Math.abs(wheel.gravelShare-(lawn?0:.5))<1e-7,`${car.id} @ ${station}, wheel ${wheel.corner}: ${wheel.gravelShare}`)
        assert.ok(Math.abs(wheel.looseShare-(stoneEdge?1:.5))<1e-7)
        for(const steer of [-.51,.18,1.57]){
          const rotated={...wheel,steer}
          const share=runoffFootprint(path,rotated,rival,distance,0,.2,Math.abs(side)-road.width)
          assert.ok(Math.abs(share-(stoneEdge?1:.5))<1e-7,`${station} ${steer} ${share}`)
          assert.ok(Math.abs(rotated.trapShare-(lawn?0:.5))<1e-7)
          const probe={treadWidth:wheel.treadWidth,contactLength:.2}
          const across=side+wheel.offset,angle=road.yaw+steer
          effectProfile(probe,path,road,Math.abs(across)-road.width,distance,across,startX+east*section,startZ+south*section,.13*Math.cos(angle),.13*Math.sin(angle))
          assert.ok(Math.abs(probe.looseShare-share)<1e-7&&Math.abs(probe.gravelShare-rotated.trapShare)<1e-7)
        }
        if(access)accessContacts++
        else if(lawn)loopEdges++
        else edges++
        if(!lawn&&![3996,4764].includes(station))continue
        const length=Math.hypot(east,south)
        const yaw=Math.atan2(east,-south),normalX=-south/length,normalZ=east/length
        const playerWheel=driver.wheels[wheel.corner]
        for(const [lap,share] of [[0,.25],[1,.5],[2,.75]]){
          const axis=sign*(share-.5)*playerWheel.treadWidth-wheel.offset
          const x=startX+east*.5+normalX*axis-normalZ*axle
          const z=startZ+south*.5+normalZ*axis+normalX*axle
          Object.assign(driver,{x,z,yaw,speed:8,lat:0,steer:0,yawRate:0,index,totalIndex:index+lap*path.count,lap:lap+1,started:true})
          driver.locate()
          driver.tick(1/120,{steer:0,throttle:0,brake:0})
          assert.ok(!driver.damage.contact)
          const expected=lawn?0:mark<0?1-share:share
          assert.ok(Math.abs(playerWheel.gravelShare-expected)<1e-7,`${car.id} @ ${station} lap ${lap}, player ${wheel.corner}: ${playerWheel.gravelShare} vs ${expected}`)
          assert.ok(Math.abs(playerWheel.looseShare-(stoneEdge?1:access&&mark>0?1-share:share))<1e-7)
          if(stoneEdge)vergeContacts++
          if(lawn){
            assert.equal(gravelContact(path,road,station,side,playerWheel,0,1),false)
            if(access)accessContacts++
            else loopContacts++
          }else playerContacts++
        }
      }
    }
    for(const [station,edge,share] of [[1980,6.8,.5],[1980,25.9,.5],[1980,18,1],[1986,9.8,0],[1989,9.8,1],[1992,9.8,1],[1998,10,1],[2001,11,1]])for(const wheel of driver.wheels){
      const row=path.get(station/path.step),axle=(wheel.front?1:-1)*car.base*.5
      const side=row.width+edge-wheel.offset
      const x=row.x+side*row.rx-axle*row.rz,z=row.z+side*row.rz+axle*row.rx
      const body={x,z,car,side,road:row}
      for(const [lap,steer] of [[0,-.47],[1,0],[2,.39]]){
        const rotated={...wheel,steer}
        assert.equal(runoffFootprint(path,rotated,body,station+lap*path.track.length,0,.11,edge),0)
        assert.ok(Math.abs(rotated.stripeShare-share)<.012,`${car.id} ${station} ${edge} ${steer} ${rotated.stripeShare} vs ${share}`)
        colorContacts++
      }
      const index=station/path.step
      Object.assign(driver,{x,z,yaw:row.yaw,speed:12,lat:0,steer:0,yawRate:0,index,totalIndex:index,lap:1,started:true})
      driver.locate()
      driver.tick(1/120,{steer:0,throttle:0,brake:0})
      assert.ok(!driver.damage.contact)
      assert.ok(Math.abs(wheel.paintShare-share)<.012,`${car.id} ${station} ${edge} ${wheel.corner}: ${wheel.paintShare} vs ${share}`)
      assert.ok(Math.abs(groundGrip(driver,wheel)-(1-.11*wheel.paintShare))<1e-7)
      paintRuns++
    }
    for(const [station,portion] of [[4335,.25],[4341,.5],[4347,.75]])for(const wheel of driver.wheels){
      const yaw=Math.atan2(axisZ,axisX),index=station/path.step
      const axle=(wheel.front?1:-1)*car.base*.5
      const x=branch.east+branch.eastSpan*portion-wheel.offset*axisX-axle*axisZ
      const z=branch.south+branch.southSpan*portion-wheel.offset*axisZ+axle*axisX
      Object.assign(driver,{x,z,yaw,speed:16,lat:0,steer:0,yawRate:0,index,totalIndex:index,lap:1,started:true})
      driver.locate()
      driver.tick(1/120,{steer:0,throttle:0,brake:0})
      assert.ok(!driver.damage.contact)
      const share=2*branch.halfWidth/(wheel.treadWidth*Math.cos(wheel.staticToe))
      assert.ok(Math.abs(wheel.paintShare-share)<1e-7,`${car.id} ${station} ${wheel.corner}: ${wheel.paintShare} vs ${share}`)
      assert.ok(Math.abs(groundGrip(driver,wheel)-(1-.11*share))<1e-7)
      stripeContacts++
    }
  }
  console.log(`Watkins Glen gravel grip, resistance and particle state: ${count} wet and dry wheel pairs, ${edges} half-tread crossings, ${playerContacts} player wheel contacts including ${vergeContacts} verge contacts`)
  console.log(`Watkins Glen Outer Loop grass: ${loopEdges} half-tread crossings, ${loopContacts} player wheel contacts`)
  console.log(`Watkins Glen Outer Loop access: ${accessContacts} wet and dry wheel contacts`)
  console.log(`Watkins Glen Off Camber stripe: ${stripeContacts} wet and dry tyre overlaps`)
  console.log(`Watkins Glen Inner Loop paint: ${colorContacts} steered tyre overlaps, ${paintRuns} grip tests`)
}

async function wallProjection(path,stations){
  const {sampleRoad,wallClearance}=await import('../drive.js')
  const {cars}=await import('../catalog.js')
  function wall(index,sign){
    const row=path.get(index),side=sign*(row.width+5.48-(sign<0?row.wallInsetLeft:row.wallInsetRight))
    return {east:row.x+row.rx*side,south:row.z+row.rz*side}
  }
  let projected=0,peak=0
  for(const car of cars)for(const station of stations){
    const index=Math.floor(station/path.step),fraction=station/path.step-index
    const signs=path.track.id==='US9'?[-1,1]:[path.get(index).projectWall]
    const road=sampleRoad(path,index,fraction,{})
    for(const sign of signs)for(let degrees=-180;degrees<180;degrees+=15){
      assert.ok(sign===1||sign===-1)
      const heading=degrees*Math.PI/180,cosine=Math.cos(heading),sine=Math.sin(heading)
      const hit=wallClearance(path,car,index,fraction,sign,heading)
      const along=hit.station*cosine+hit.projection*sine,across=hit.projection*cosine-hit.station*sine
      assert.ok(Math.abs(Math.max(Math.abs(along)*2/car.length,Math.abs(across)*2/car.width)-1)<1e-7)
      const point=(station+hit.wallOffset)/path.step,start=Math.floor(point),ratio=point-start
      const from=wall(start,sign),to=wall(start+1,sign),depth=sign*hit.margin+hit.projection
      const east=road.x+hit.station*road.rz+depth*road.rx,south=road.z-hit.station*road.rx+depth*road.rz
      const error=Math.hypot(east-from.east-ratio*(to.east-from.east),south-from.south-ratio*(to.south-from.south))
      peak=Math.max(peak,error);projected++
    }
  }
  assert.ok(peak<1e-7)
  console.log(`${path.track.id} ${projected} projected contacts, peak error ${peak.toExponential(3)} m`)
}

async function glenSurface(path){
  await wallProjection(path,[318,354.1,363,428.8,559.6,605.3,690,764.7,836.5,918.1,948,1045.1,1138.6,1212,1262.5,1344,
    1935,1942.2,1949.5,1953,1954.3,1959.6,1995.2,2028.3,2043.5,
    2243.2,2268,2292.7,2332.6,2663.4,2790,2810.5,2869.5,3240.1,3282,3296.3,3315.2,3978,3996,4007.2,4045.3,4285.3,4311.2,4332,4345.1,
    4730.8,4770,4811.4,4881.7,5006.5,5013,5025,5061.5])
  await glenGravel(path)
  const {wheelRoad,roadProfile,groundGrip}=await import('../tyres.js')
  const {unpaved}=await import('../weather-cover.js')
  const {railInset,hasCatchFence,glenPaint}=await import('../surface.js')
  for(const [entry,exit] of [[3354,3432],[4257,4383]]){
    for(let station=entry;station<exit;station+=1.5){
      const row=path.get(Math.floor(station/path.step))
      const local=wheelRoad(path,row,station,{})
      assert.ok(Math.abs(local.bank)<1e-8)
    }
  }
  assert.ok(path.get(3300/path.step).bank>.01)
  for(const [index,gap] of [3.96,4.03,3.65,2.92,3.23,3.33,2.92,2.71,3.17,3.15,3.04,3.13,3.59,3.54].entries()){
    const row=path.get(Math.min(3462,3156+24*index)/path.step)
    assert.ok(Math.abs(5.52-railInset(row,1)-gap)<.13)
  }
  assert.ok(path.get(4311/path.step).curve<-.01)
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
  for(const [station,margin] of [[2244,6],[2256,9.1],[2268,10],[2298,12],[2346,7.6]]){
    for(const share of [0,.25,.5,.75,1]){
      const wheel=sample(station,-1,margin+(share-.5)*.3)
      assert.ok(Math.abs(wheel.looseShare-share)<1e-8)
      assert.equal(wheel.gravelShare,0)
      if(share>.5)assert.equal(wheel.road,'grass')
    }
  }
  for(const [station,side] of [[3996,-1],[4764,1]]){
    const row=path.get(station/path.step)
    for(const share of [0,.25,.5,.75,1]){
      const wheel=sample(station,side,row.gravelEdge+(share-.5)*.3)
      assert.ok(Math.abs(wheel.gravelShare-share)<1e-8)
      assert.ok(Math.abs(unpaved(wheel)-share)<1e-8)
      assert.equal(wheel.paintShare,0)
    }
  }
  for(const station of [3984,4089,4722,4899]){
    const point=path.get(station/path.step)
    assert.equal(point.gravelEdge,point.gravelOuter)
  }
  for(const [station,side,portion] of [[3987,-1,.29],[4014,-1,.65],[4053,-1,.53],[4740,1],[4782,1],[4842,1]]){
    const row=path.get(station/path.step),rail=5.52-railInset(row,side)
    if(side<0)assert.ok(Math.abs((rail-row.gravelEdge)/(rail-1.56)-portion)<1e-8)
    else{
      assert.ok(rail-row.gravelOuter>5&&rail-row.gravelOuter<7)
      for(const share of [0,.25,.5,.75,1]){
        const wheel=sample(station,side,row.gravelOuter+(.5-share)*.3)
        assert.ok(Math.abs(wheel.gravelShare-share)<1e-8)
        assert.equal(wheel.looseShare,1)
      }
    }
    const next=path.get(station/path.step+1),center=(row.gravelEdge+next.gravelEdge)/2
    const transition=sample(station+path.step*.5,side,center)
    assert.ok(Math.abs(transition.gravelShare-.5)<1e-8)
    assert.equal(sample(station+path.step*.5,-side,center).gravelShare,0)
    for(const length of [.32,1.71])for(const offset of [-.12,.03,.16]){
      const edge=row.gravelEdge+offset
      const crossing=sample(station,side,edge,length)
      let integrated=0
      for(let tick=0;tick<200;tick++)integrated+=sample(station+length*((tick+.5)/200-.5),side,edge).gravelShare/200
      assert.ok(Math.abs(crossing.gravelShare-integrated)<.00002)
    }
  }
  assert.equal(hasCatchFence('US5',4300,-1),true)
  assert.equal(hasCatchFence('US5',4300,1),false)
  const dry={path,settings:{wet:false},car:{type:'GT'}}
  assert.equal(groundGrip(dry,sample(1986,1,9.8)),1)
  assert.equal(groundGrip(dry,sample(1965,1,9.8)),1)
  assert.equal(sample(1890,1,1.05).paintShare,.5)
  assert.equal(sample(1890,1,1.24).paintShare,0)
  assert.equal(sample(1800,1,1.56).looseShare,.5)
  for(const lap of [-1,0,1]){
    const offset=lap*path.track.length
    const painted=sample(offset+1980,1,9.8)
    assert.ok(painted.paintShare>.999)
    assert.ok(Math.abs(groundGrip(dry,painted)-.89)<1e-8)
    assert.equal(sample(offset+1986,1,9.8).paintShare,0)
    assert.equal(sample(offset+1980,-1,9.8).paintShare,0)
    for(const edge of [6.8,25.9])assert.ok(Math.abs(sample(offset+1980,1,edge).paintShare-.5)<1e-8)
    for(const edge of [6,27])assert.equal(sample(offset+1980,1,edge).paintShare,0)
    const {branch}=glenPaint,length=Math.hypot(branch.eastSpan,branch.southSpan)
    const axisX=-branch.southSpan/length,axisZ=branch.eastSpan/length
    const row=path.get(4347/path.step),cosine=row.rx*axisX+row.rz*axisZ
    const sine=Math.abs(row.rz*axisX-row.rx*axisZ)
    const center=((branch.east-row.x)*axisX+(branch.south-row.z)*axisZ)/cosine-row.width
    assert.ok(Math.abs(center-9.47)<.05)
    assert.ok(Math.abs(sample(offset+4347,1,center).paintShare-.156/(.3*cosine))<1e-7)
    assert.equal(sample(offset+4347,1,5).paintShare,0)
    for(const distance of [-1,1]){
      const line=sample(offset+4347,1,center,distance)
      assert.ok(Math.abs(line.paintShare-.156/sine)<1e-8)
      assert.ok(Math.abs(sample(offset+1978.223,1,9.8,distance).paintShare-.5)<1e-8)
      assert.ok(sample(offset+4347,1,center+.2,distance).paintShare>.15)
    }
  }
}

async function lagunaFootprints(path){
  const {cars}=await import('../catalog.js')
  const {Drive,sampleRoad}=await import('../drive.js')
  const {lagunaShoulder,lagunaGravelEdge}=await import('../laguna.js')
  const {lagunaGravel,pitShoulder}=await import('../surface.js')
  const {runoffFootprint}=await import('../tyres.js')
  const {effectProfile}=await import('../effects.js')
  let attempts=0,spins=0,transitions=0,rivalContacts=0
  for(const car of cars)for(const wet of [false,true]){
    const driver=new Drive(path,car,{wet,race:false})
    const race=new Drive(path,car,{wet,race:true})
    const rival=race.rivals[0]
    race.rivals.length=1;race.traffic=[rival,race.player];race.clock=1
    for(const [mark,side] of [[414,1],[486,1],[790,-1],[2450,1],[2475,1],[2500,-1],[3288,1]]){
      const index=Math.round(mark/path.step),first=path.get(index),next=path.get(index+1)
      assert.ok(lagunaGravel(path,index,side))
      const start=side*(first.width+lagunaGravelEdge(first,side)),finish=side*(next.width+lagunaGravelEdge(next,side))
      const east=first.x+first.rx*start,south=first.z+first.rz*start
      const deltaX=next.x+next.rx*finish-east,deltaZ=next.z+next.rz*finish-south
      const yaw=Math.atan2(deltaX,-deltaZ),sine=Math.sin(yaw),cosine=Math.cos(yaw)
      for(const wheel of driver.wheels.filter(tyre=>tyre.side===side)){
        const arm=(wheel.front?1:-1)*car.base*.5
        const tyre=rival.wheels[wheel.corner]
        const ratio=.5-.32*Math.sign(arm),distance=(index+ratio)*path.step
        const road=sampleRoad(path,index,ratio,rival.road)
        const depth=(east-road.x)*road.rz-(south-road.z)*road.rx
        const section=(arm-depth)/(deltaX*road.rz-deltaZ*road.rx)
        assert.ok(section>.05&&section<.95)
        const offset=(east+deltaX*section-road.x)*road.rx+(south+deltaZ*section-road.z)*road.rz-tyre.offset
        Object.assign(rival,{distance,speed:8,side:offset,sideSpeed:0,heading:0})
        race.updateOpponents(0)
        assert.ok(!rival.damage.contact&&Math.abs(rival.side-offset)<1e-7)
        assert.ok(Math.abs(tyre.gravelShare-.5)<1e-7,`${car.id} AI at ${mark} ${tyre.corner} ${tyre.gravelShare}`)
        assert.ok(Math.abs(tyre.looseShare-.5)<1e-7)
        if(first.greenApron&&side>0)assert.ok(Math.abs(tyre.paintShare-.5)<1e-7)
        rivalContacts++
        for(const [lap,share] of [[0,.25],[1,.5],[2,.75]]){
          const lateral=side*(share-.5)*wheel.treadWidth-wheel.offset
          const x=east+.5*deltaX+lateral*cosine-arm*sine,z=south+.5*deltaZ+lateral*sine+arm*cosine
          Object.assign(driver,{x,z,yaw,speed:8,lat:0,steer:0,yawRate:0,index,totalIndex:index+lap*path.count,lap:lap+1,started:true})
          driver.locate()
          driver.tick(1/120,{steer:0,throttle:0,brake:0})
          assert.ok(!driver.damage.contact)
          assert.ok(Math.abs(wheel.gravelShare-share)<1e-7,`${car.id} at ${mark} ${wheel.corner} ${wheel.gravelShare} vs ${share}`)
          assert.ok(Math.abs(wheel.looseShare-share)<1e-7)
          if(first.greenApron&&side>0)assert.ok(Math.abs(wheel.paintShare+share-1)<1e-7)
          attempts++
          if(share!==.5)continue
          for(const steer of [-.75,.33,1.24]){
            const test={...wheel,steer}
            const loose=runoffFootprint(path,test,{x,z,road:first,side,car},index*path.step,yaw-first.yaw,.38,lagunaShoulder)
            assert.ok(Math.abs(loose-.5)<1e-7&&Math.abs(test.trapShare-.5)<1e-7)
            const probe={treadWidth:wheel.treadWidth,contactLength:.38}
            effectProfile(probe,path,first,lagunaShoulder,(index+.5)*path.step,start,east+.5*deltaX,south+.5*deltaZ,.11*Math.cos(yaw+steer),.11*Math.sin(yaw+steer))
            assert.ok(Math.abs(probe.looseShare-loose)<1e-7&&Math.abs(probe.gravelShare-test.trapShare)<1e-7)
            if(first.greenApron&&side>0)assert.ok(Math.abs(probe.paintShare-.5)<1e-7)
            spins++
          }
        }
      }
    }
  }
  for(const [index,road] of path.points.entries())for(const side of [-1,1]){
    const station=index*path.step,prior=station-path.step
    const first=lagunaGravel(path,index-1,side),next=lagunaGravel(path,index,side)
    const pit=pitShoulder(path.track,station,side),before=pitShoulder(path.track,prior,side)
    if(first===next&&pit===before)continue
    for(const steer of [-.91,0,.83])for(const lap of [-1,0,1]){
      const wheel={front:true,offset:0,treadWidth:.35,steer,contactLength:.18}
      const body={side:side*(road.width+2.5),road,car:{base:0}}
      const loose=runoffFootprint(path,wheel,body,station+lap*path.track.length,0,-.44,2.5)
      assert.ok(Math.abs(loose-(pit||before?.5:1))<1e-7)
      assert.ok(Math.abs(wheel.trapShare-(Number(first)+Number(next))*.5)<1e-7)
      transitions++
    }
  }
  console.log(`Laguna Seca ${attempts} cross-lap wheel contacts, ${rivalContacts} rival crossings, ${spins} steered crossings, ${transitions} gravel and pit transitions`)
}

async function runoffContact(glen,laguna){
  const {roadContact}=await import('../effects.js')
  const {pitSide,pitShoulder,railInset}=await import('../surface.js')
  const {roadProfile,wheelRoad}=await import('../tyres.js')
  for(const path of [glen,laguna]){
    let gravel=0,pits=0
    if(path===laguna){
      let calls=0
      const route={...path,get(index){calls++;return path.get(index)}}
      const wheel={side:-1,treadWidth:.31,contactLength:.18}
      for(const [index,row] of path.points.entries()){
        const station=(index+.5)*path.step,local=wheelRoad(route,row,station,wheel)
        roadProfile(wheel,route,local,-local.width+1,station,38,-1,.23)
        assert.equal(wheel.gravelShare,0)
      }
      assert.equal(calls,2*path.count)
      console.log(`Laguna Seca ${path.count} in-lane wheel contacts, ${calls} path samples`)
    }
    for(const [index,row] of path.points.entries())for(const side of [-1,1]){
      const margin=side>0&&row.apronEdge?Math.max(row.apronEdge,path.get(index+1).apronEdge??1.63)+.58:2.21
      const station=(index+.5)*path.step,pathSide=side*(row.width+margin)
      const pit=pitShoulder(path.track,index*path.step,side)
      const gravelTrap=!pit&&path===laguna&&(row.curve*side<-.004||railInset(row,side)<0||railInset(path.get(index+1),side)<0||side>0&&!!row.greenApron&&!!path.get(index+1).greenApron)
      for(const lap of [-1,0,1]){
        const wheel={side,treadWidth:.31},progress=station+lap*path.track.length
        const local=wheelRoad(path,row,progress,wheel)
        roadProfile(wheel,path,local,margin,progress,24,pathSide,.18)
        if(pit)assert.equal(wheel.looseShare,0)
        if(path===laguna){
          assert.equal(wheel.gravelShare,Number(gravelTrap))
          roadProfile(wheel,path,local,margin,progress,0,pathSide,0)
          assert.equal(wheel.gravelShare,Number(gravelTrap))
          if(row.apronEdge>3&&side>0)for(const travel of [0,.18]){
            roadProfile(wheel,path,local,2.21,progress,24,row.width+2.21,travel)
            assert.equal(wheel.gravelShare,0)
            assert.equal(wheel.looseShare,0)
          }
        }
      }
      if(pit)pits++
      if(gravelTrap)gravel++
      if(path===laguna&&gravelTrap){
        const previous=path.get(index-1)
        if(previous.curve*side<-.004||railInset(previous,side)<0||railInset(row,side)<0||side>0&&previous.greenApron&&row.greenApron)continue
        const wheel={side,treadWidth:.31},progress=index*path.step
        const local=wheelRoad(path,row,progress,wheel)
        roadProfile(wheel,path,local,2.21,progress,24,pathSide,.71)
        assert.ok(Math.abs(wheel.gravelShare-.5)<1e-8)
      }
    }
    assert.ok(pits>90)
    if(path===laguna)assert.ok(gravel>250)
    console.log(`${path.track.id} ${pits} paved pit segments${gravel?`, ${gravel} gravel segments`:''} across 3 laps`)
  }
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
      for(const margin of [9,25.9,34.55])check(660,1,margin,-.006-.01*(margin-1.56)/(34.6-1.56))
      for(const [station,width] of [[3261,23.7],[3276,37.6],[3282,39.3],[3294,29.2],[3303,16]]){
        for(const fraction of [.1,.5,.99])check(station/path.step,-1,1.56+(width-1.56)*fraction,-.008-.008*fraction)
      }
      check(1540,-1,1.73,-.012)
      for(const [index,side] of [[1332,-1],[1588,1]]){
        const row=path.get(index),rail=5.52-railInset(row,side)
        check(index,side,(row.gravelEdge+row.gravelOuter)/2,.005)
        if(side>0)check(index,side,(row.gravelOuter+rail)/2,.005)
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
  const {lagunaKerbColor,lagunaMarkers,markerInterval}=await import('../laguna.js')
  const {pitShoulder}=await import('../surface.js')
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

async function shoulderPaint(path){
  const {roadHeight}=await import('../surface.js')
  const {lagunaStripe}=await import('../laguna.js')
  const {roadContact}=await import('../effects.js')
  const contact=roadContact(path,2)
  let flatCount=0,stripeCount=0,gaps=0,worst=0
  function vertex(point,side,margin){
    const across=side*(point.width+margin)
    return {east:point.x+point.rx*across,south:point.z+point.rz*across,height:roadHeight(point,across,path.track.width+5.52)+.003}
  }
  for(const [index,point] of path.points.entries())for(const side of [-1,1]){
    const mask=side<0?1:2,next=path.get(index+1)
    const flat=!!(point.kerbMask&(mask<<2))
    if(!flat&&!(path.track.id==='US9'&&point.kerbMask&mask))continue
    const first=flat?0:lagunaStripe.inner,last=flat?1.05:lagunaStripe.outer
    const lower=vertex(point,side,first),outer=vertex(point,side,last)
    const end=vertex(next,side,first),higher=vertex(next,side,last)
    for(const tip of [lower,higher]){
      const east=(tip.east+outer.east+end.east)/3,south=(tip.south+outer.south+end.south)/3
      const height=contact.roadHeight(index,east,south,NaN)
      worst=Math.max(worst,Math.abs(height-.009-(tip.height+outer.height+end.height)/3))
      if(flat)flatCount++
      else stripeCount++
    }
    if(!point.lip&&!next.lip)continue
    for(const margin of [1.0575,1.46,1.60]){
      const start=vertex(point,side,margin),finish=vertex(next,side,margin)
      const east=(start.east+finish.east)*.5,south=(start.south+finish.south)*.5
      const deck=contact.roadHeight(index,east,south,NaN,null,true)
      const height=contact.roadHeight(index,east,south,NaN)
      assert.ok(Math.abs(height-deck+.006)<1e-6)
      gaps++
    }
  }
  console.log(`${path.track.id}: ${flatCount} flat kerb faces, ${stripeCount} stripe faces, ${gaps} gaps, peak ${(worst*1000).toFixed(4)} mm`)
  assert.ok(flatCount>0&&worst<1e-7)
  if(path.track.id==='US9')assert.ok(stripeCount>1000&&gaps>100)
}

async function lagunaLips(path){
  const {lipCoverage,yellowLip,lipBands}=await import('../laguna.js')
  const {wheelRoad,roadProfile}=await import('../tyres.js')
  const {roadContact}=await import('../effects.js')
  const {roadHeight}=roadContact(path,.8)
  const center=(yellowLip.inner+yellowLip.outer)/2
  let starts=0,ends=0,probes=0,maximum=0,overlaps=0
  function triangleHeight(station,offset){
    if(offset<yellowLip.inner||offset>yellowLip.outer)return 0
    const sample=station/path.step,index=Math.floor(sample)
    const section=(sample-index)*4,row=Math.floor(section),along=section-row
    const begin=Math.abs(path.get(index).lip??0),end=Math.abs(path.get(index+1).lip??0)
    const low=begin+(end-begin)*row/4,high=begin+(end-begin)*(row+1)/4
    const band=offset<lipBands[1]?0:offset<lipBands[2]?1:2
    const across=(offset-lipBands[band])/(lipBands[band+1]-lipBands[band])
    const inner=Number(band>0),outer=Number(band<2)
    if(along+across<=1)return low*(inner*(1-along-across)+outer*across)+high*inner*along
    return high*(outer*(along+across-1)+inner*(1-across))+low*outer*(1-along)
  }
  for(const [index,point] of path.points.entries()){
    const next=path.get(index+1)
    if(!point.lip&&!next.lip)continue
    const side=Math.sign(point.lip||next.lip)
    assert.ok(point.kerbMask&(side<0?1:2))
    if(!point.lip)starts++
    if(!next.lip)ends++
    if(!point.lip||!next.lip){
      for(const edge of [1.18,1.32])for(const phase of [.12,.33,.81])for(const length of [0,.12,1.59]){
        const station=(index+phase)*path.step
        const wheel={side,treadWidth:.21}
        const local=wheelRoad(path,point,station,wheel)
        const lift=roadProfile(wheel,path,local,edge,station,40,side*(local.width+edge),length)
        let expected=0
        for(let row=0;row<64;row++)for(let column=0;column<64;column++){
          const along=station+length*((row+.5)/64-.5)
          const margin=edge+wheel.treadWidth*((column+.5)/64-.5)
          expected+=triangleHeight(along,margin)/4096
        }
        maximum=Math.max(maximum,Math.abs(lift-expected))
        probes++
      }
      const boundary=(index+Number(!next.lip))*path.step
      for(const length of [.11,.71,1.58])for(const direction of [-1,1]){
        const station=boundary+direction*path.track.length
        const wheel={side,treadWidth:.13,contactLength:.11}
        const local=wheelRoad(path,point,station,wheel)
        const height=roadProfile(wheel,path,local,center,station,40,side*(local.width+center),direction*length)
        const expected=yellowLip.height*length/(8*path.step)
        assert.ok(Math.abs(height-expected)<1e-9)
        assert.ok(Math.abs(wheel.paintShare+wheel.curbShare-.5)<1e-9)
      }
    }
    const station=(index+.5)*path.step
    const amplitude=Math.abs((point.lip??0)+(next.lip??0))*.5
    if(point.lip&&next.lip)for(const treadWidth of [.305,.405])for(const edge of [1.08,1.17,1.34,1.47]){
      const wheel={side,treadWidth,contactLength:.145}
      const local=wheelRoad(path,point,station,wheel),across=side*(local.width+edge)
      const rise=roadProfile(wheel,path,local,edge,station,35,across)
      const maxCurb=Math.max(0,1.05-edge+treadWidth*.5)/treadWidth
      const contact=(Math.min(edge+treadWidth*.5,yellowLip.outer)-Math.max(edge-treadWidth*.5,yellowLip.inner))/treadWidth
      const vibration=wheel.curb
      assert.ok(vibration>0&&vibration<=maxCurb+contact+1e-9)
      assert.ok(Math.abs(roadProfile(wheel,path,local,edge,station,-35,across)-rise)<1e-9)
      assert.ok(Math.abs(wheel.curb-vibration)<1e-9)
      assert.ok(Math.abs(roadProfile(wheel,path,local,edge,station,7.5,across)-rise)<1e-9)
      assert.ok(Math.abs(wheel.curb-vibration*.5)<1e-9)
      overlaps++
    }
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
  assert.equal(starts,10)
  assert.equal(ends,10)
  const hairpin=path.track.landmarks.find(turn=>turn.turn===11)
  assert.equal(path.get(Math.round(hairpin.distance/path.step)).lip,-yellowLip.height)
  console.log(`Laguna Seca ${probes} bevel contacts, peak integration error ${(1000*maximum).toFixed(4)} mm`)
  console.log(`Laguna Seca ${overlaps} mixed contact vibration and reverse travel cases`)
  assert.ok(maximum<.00002)
}

async function kerbGeometry(path,quality){
  const {Scene,FogExp2,MeshBasicMaterial,Vector3}=await import('three')
  const {roadHeight}=await import('../surface.js')
  const {kerbMesh}=await import('../world.js')
  const {lagunaKerbColor}=await import('../laguna.js')
  const {raisedKerb}=await import('../tyres.js')
  const {roadContact}=await import('../effects.js')
  const scene=new Scene(),material=new MeshBasicMaterial(),tiles=[]
  const wall=path.track.width+5.52,contact=roadContact(path,quality)
  const offset=(point,across,rise)=>{
    const margin=across+Math.sign(across)*(point.width-path.track.width)
    return [point.x+point.rx*margin,roadHeight(point,margin,wall)+rise,point.z+point.rz*margin]
  }
  scene.fog=new FogExp2(0xffffff,.003)
  for(const side of [-1,1]){
    const active=(point,index)=>raisedKerb(path.track,point,(index+.5)*path.step,side)
    kerbMesh(scene,path,offset,side,material,quality,active,index=>lagunaKerbColor((index+.5)*path.step,side),tiles)
  }
  const samples=new Map(),lipUvs=new Map(),direction=new Vector3()
  const pigments=new Set()
  let paired=0,lips=0,worst=0,triangles=0,worstCenter=0
  const start=new Vector3(),middle=new Vector3(),end=new Vector3(),centroid=new Vector3()
  for(const {mesh} of tiles){
    const {position,normal,uv,color}=mesh.geometry.attributes
    const indices=mesh.geometry.index.array
    const surfaceVertices=new Set()
    let nearest=0
    for(let offset=0;offset<indices.length;offset+=3){
      start.fromBufferAttribute(position,indices[offset])
      middle.fromBufferAttribute(position,indices[offset+1])
      end.fromBufferAttribute(position,indices[offset+2])
      centroid.copy(start).add(middle).add(end).multiplyScalar(1/3)
      direction.subVectors(middle,start).cross(end.sub(start))
      if(Math.abs(direction.y)<.01)continue
      for(let corner=0;corner<3;corner++)surfaceVertices.add(indices[offset+corner])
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
      if(path.track.id==='US5'){
        const row=path.get(nearest)
        const station=nearest*path.step
        const side=Math.sign((centroid.x-row.x)*row.rx+(centroid.z-row.z)*row.rz)
        const twoTone=uv.getX(indices[offset])>.5
        if(station>2700&&station<4350){
          assert.equal(twoTone,true)
          pigments.add(station<3000?6:station<3500?7:station<4150?8:9)
        }
        if(side>0&&station>=4377&&station<4440){
          assert.equal(twoTone,false)
          pigments.add('exit')
        }
      }
      worstCenter=Math.max(worstCenter,Math.abs(height-centroid.y-.009))
      triangles++
    }
    for(const index of surfaceVertices){
      const east=position.getX(index),south=position.getZ(index),height=position.getY(index)
      const key=[east,height,south].join(',')
      direction.fromBufferAttribute(normal,index)
      assert.ok(Math.abs(direction.length()-1)<1e-5)
      if(samples.has(key)){
        assert.ok(samples.get(key).distanceTo(direction)<1e-6)
        paired++
      }else samples.set(key,direction.clone())
      const yellow=color.getX(index)-color.getZ(index)>.3
      if(path.track.id==='US9'){
        const pixel=uv.getX(index)*640
        assert.equal(pixel>512,yellow)
        if(!yellow)assert.equal(color.getX(index),color.getZ(index))
        pigments.add(yellow?'yellow':pixel>256?'red':'white')
      }
      if(!yellow)continue
      if(lipUvs.has(key))assert.equal(lipUvs.get(key),uv.getY(index))
      else lipUvs.set(key,uv.getY(index))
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
  if(path.track.id==='US5')assert.equal(pigments.size,5)
  if(path.track.id==='US9')assert.ok(lips>250&&worst<.001&&pigments.size===3)
  return {triangles,paired,lips,worstCenter,worst}
}

async function kerbPaintCheck(context){
  const {kerbMaterial,corkscrewMaterial}=await import('../world.js')
  const {RGFormat,RepeatWrapping}=await import('three')
  const cache={}
  const green=corkscrewMaterial({wet:false,quality:2})
  const relief=green.roughnessMap.image.data,pigment=green.map.image.data
  let chips=0,streaks=0,released=0
  for(let pixel=0;pixel<128*2048;pixel++){
    assert.equal(pigment[pixel*4+3],255)
    if(relief[pixel*2+1]===254){
      assert.ok(relief[pixel*2]<136)
      assert.ok(pigment[pixel*4]>=pigment[pixel*4+1])
      chips++
    }else if(pigment[pixel*4+1]<90)streaks++
  }
  assert.ok(chips>2000&&streaks>1000)
  for(const map of [green.map,green.roughnessMap])map.addEventListener('dispose',()=>released++)
  green.dispose();assert.equal(released,2)
  console.log(`Corkscrew apron: ${chips} exposed base and ${streaks} dark rubber pixels`)
  for(const [id,width] of [[null,256],['US9',640],['US5',512]]){
    let paint
    context.putImageData=image=>{paint=image.data}
    const dry=kerbMaterial(cache,id,{quality:2,wet:false})
    delete context.putImageData
    const wet=kerbMaterial(cache,id,{quality:2,wet:true})
    const compact=kerbMaterial(cache,id,{quality:.8,wet:true})
    assert.equal(dry.map.image.width,width)
    assert.equal(dry.map.image.height,768)
    assert.equal(dry.map,wet.map)
    assert.equal(wet.map,compact.map)
    assert.equal(compact.bumpMap,null)
    assert.equal(compact.roughnessMap,null)
    assert.ok(wet.roughness<dry.roughness)
    if(id){
      const detail=dry.roughnessMap
      assert.equal(detail,dry.bumpMap)
      assert.equal(detail,wet.bumpMap)
      assert.equal(detail,wet.roughnessMap)
      assert.ok(wet.bumpScale<dry.bumpScale)
      assert.equal(detail.format,RGFormat)
      assert.equal(detail.wrapT,RepeatWrapping)
      const {data}=detail.image
      assert.equal(data.length,width*768*2)
      let chips=0,red=0,bare=0
      for(let row=0;row<768;row++)for(let col=0;col<width;col++){
        const pixel=2*(row*width+col)
        assert.ok(data[pixel]>0&&data[pixel+1]>0)
        if(col<256)continue
        if(id==='US9'&&col<512){
          const texel=((767-row)*512+col)*4
          const contrast=paint[texel]-paint[texel+2]
          if(data[pixel+1]===249){assert.ok(contrast>=7&&contrast<=9);bare++}
          else if(contrast>100)red++
          continue
        }
        if(id==='US5'){
          const source=2*(Math.floor(row*2/3)*width+col-256)
          assert.equal(data[pixel],data[source])
          assert.equal(data[pixel+1],data[source+1])
        }
        if(data[pixel]<128&&data[pixel+1]>=247)chips++
      }
      assert.ok(chips>400)
      if(id==='US9'){
        assert.ok(bare>4000&&red>150000)
        console.log(`Laguna Seca red panels: ${bare} exposed concrete pixels, ${red} painted pixels`)
      }
      console.log(`${id} ${width}x768 kerb relief, ${chips} chipped or recessed pixels on secondary paint`)
      detail.dispose()
    }else assert.equal(dry.bumpMap,null)
    dry.map.dispose();dry.dispose();wet.dispose();compact.dispose()
  }
}

async function copingCheck(path){
  const {Scene,Vector3,MeshBasicMaterial}=await import('three')
  const {montereyCoping,barrierRows,montereyFence}=await import('../world.js')
  const {railInset,roadHeight}=await import('../surface.js')
  const walls=barrierRows(path)
  const scene=new Scene(),spot=new Vector3(),expected=new Vector3()
  for(const side of [-1,1]){
    const rows=walls[side],material=new MeshBasicMaterial()
    const net=montereyFence(scene,side,rows,material,material)
    const cable=scene.getObjectByName(`monterey-cable-${side}`)
    const {position,uv}=net.geometry.attributes,wire=cable.geometry.attributes.position
    assert.equal(position.count,3*(path.count+1))
    assert.equal(wire.count,4*(path.count+1))
    assert.equal(net.geometry.index.count,path.count*12)
    assert.equal(cable.geometry.index.count,path.count*12)
    const length=rows.at(-1).distance,panels=rows.at(-1).panel,weaves=rows.at(-1).weave
    assert.equal(panels,Math.round(length/25.6))
    assert.equal(weaves,Math.round(length/1.55))
    let peak=0
    for(const [index,row] of rows.entries()){
      const base=index*3,anchor=index*4
      for(const band of [0,1,2]){
        assert.equal(uv.getY(base+band),Math.fround(row.weave))
        if(index===path.count)assert.ok(spot.fromBufferAttribute(position,band).equals(expected.fromBufferAttribute(position,base+band)))
      }
      for(const [station,height] of [[0,.04],[1,-.01],[2,.03],[3,-.02]]){
        spot.fromBufferAttribute(wire,anchor+station);spot.y+=height
        expected.fromBufferAttribute(position,base+(station<2?1:2))
        assert.ok(spot.distanceTo(expected)<.000025)
      }
      if(!index)continue
      const span=spot.fromBufferAttribute(position,base).distanceTo(expected.fromBufferAttribute(position,base-3))
      peak=Math.max(peak,Math.abs(span-(uv.getY(base)-uv.getY(base-3))*length/weaves))
      assert.ok(Math.abs(span-(row.panel-rows[index-1].panel)*length/panels)<.00015)
    }
    assert.ok(peak<.0005)
    console.log(`Laguna side ${side}: ${length.toFixed(2)} m wall, ${panels*4} panels, ${weaves} net repeats, peak mesh pitch error ${(1000*peak).toFixed(3)} mm`)
    net.geometry.dispose();cable.geometry.dispose();material.dispose();scene.remove(net,cable)
  }
  for(const wet of [false,true]){
    const mesh=montereyCoping(scene,path,walls,wet)
    const {position,normal,uv}=mesh.geometry.attributes
    let maximum=0,minimum=1
    assert.equal(position.count,path.count*24)
    for(const side of [-1,1])for(const [index,row] of path.points.entries()){
      const start=(index+Number(side>0)*path.count)*12
      const edge=row.width+5.52-railInset(row,side)
      for(const [offset,across,height] of [[0,0,1],[4,.021,1.02],[5,.318,1.01],[9,.34,.99]]){
        const margin=side*(edge+across)
        expected.set(row.x+margin*row.rx,roadHeight(row,margin,path.track.width+5.52)+height,row.z+margin*row.rz)
        spot.fromBufferAttribute(position,start+offset)
        maximum=Math.max(maximum,spot.distanceTo(expected))
        minimum=Math.min(minimum,normal.getY(start+offset))
        assert.equal(uv.getY(start+offset),Math.fround(walls[side][index].panel))
        spot.fromBufferAttribute(position,start+offset+2)
        expected.fromBufferAttribute(position,start+offset+(index===path.count-1?12-position.count/2:12))
        assert.ok(spot.equals(expected))
      }
    }
    assert.equal(mesh.material.roughness,wet?.33:.78)
    let disposed=0
    mesh.material.map.addEventListener('dispose',()=>disposed++)
    mesh.material.dispose();mesh.geometry.dispose();scene.remove(mesh)
    assert.equal(disposed,1)
    console.log(`Laguna Seca ${wet?'wet':'dry'} ${path.count*2} coping sections, peak gap ${(1000*maximum).toFixed(3)} mm, lowest normal ${minimum.toFixed(3)}`)
    assert.ok(maximum<.0002&&minimum>.4)
  }
}

async function tracksideObstacles(scene,origin,reach,...excluded){
  const {Mesh,Vector3,Matrix4}=await import('three')
  const obstacles=[],support=new Matrix4(),vertex=new Vector3()
  for(const mesh of scene.children){
    if(!mesh.isInstancedMesh||excluded.includes(mesh)||!mesh.visible)continue
    for(let slot=0;slot<mesh.count;slot++){
      mesh.getMatrixAt(slot,support)
      if(vertex.setFromMatrixPosition(support).distanceToSquared(origin)>reach**2)continue
      const item=new Mesh(mesh.geometry,mesh.material)
      item.name=mesh.name||mesh.geometry.name
      item.matrixWorld.copy(support)
      obstacles.push(item)
    }
  }
  return obstacles
}

async function glenTurnInCheck(scene,path,wet){
  const {Matrix4,Vector3,Line3,Raycaster}=await import('three')
  const {glenTurnIn,railInset}=await import('../surface.js')
  const {station,edge}=glenTurnIn,mark=Math.round(station/path.step)
  const face=scene.getObjectByName('glen-turn-in-face')
  const structure=scene.children.find(item=>item.geometry?.name==='glen-turn-in-frame')
  assert.ok(face&&structure)
  assert.equal(structure.count,1)
  assert.equal(face.material.roughness,wet?.37:.76)
  const rail=index=>{
    const row=path.get(index),offset=row.width+5.52-railInset(row,1)
    return new Vector3(row.x+row.rx*offset,0,row.z+row.rz*offset)
  }
  const segments=Array.from({length:18},(_,index)=>new Line3(rail(mark-9+index),rail(mark-8+index)))
  const support=new Matrix4(),vertex=new Vector3(),nearest=new Vector3()
  structure.getMatrixAt(0,support)
  const center=new Vector3().setFromMatrixPosition(face.matrix)
  const origin=new Vector3().setFromMatrixPosition(support)
  assert.ok(Math.abs(origin.clone().setY(0).distanceTo(rail(mark))-edge)<.001)
  const points=structure.geometry.getAttribute('position')
  let gap=Infinity,angle=0,views=0
  for(let index=0;index<points.count;index++){
    vertex.fromBufferAttribute(points,index).applyMatrix4(support).setY(0)
    for(const segment of segments)gap=Math.min(gap,vertex.distanceTo(segment.closestPointToPoint(vertex,true,nearest)))
  }
  const normal=new Vector3(0,0,1).transformDirection(face.matrix)
  const obstacles=await tracksideObstacles(scene,origin,32,structure),ray=new Raycaster(),direction=new Vector3()
  let blocked=0,sights=0
  for(const distance of [35,50,65,80,95,110])for(const offset of [-3,0,3]){
    const row=path.get(Math.round((station-distance)/path.step))
    const eye=new Vector3(row.x+row.rx*offset,row.y+1.05,row.z+row.rz*offset)
    angle=Math.max(angle,normal.angleTo(direction.subVectors(eye,center))*180/Math.PI)
    for(const across of [-2.36,0,2.36])for(const height of [-.19,.34]){
      direction.set(across,height,0).applyMatrix4(face.matrix).sub(eye)
      ray.far=direction.length()
      ray.set(eye,direction.normalize())
      const hit=ray.intersectObjects(obstacles,false)[0]
      if(hit){
        blocked++
        console.log('Occluded',distance,offset,across,height,hit.point.clone().sub(origin).toArray(),hit.object.geometry.name)
      }
      sights++
    }
    views++
  }
  console.log(`Watkins Glen turn-in board, ${gap.toFixed(3)} m rail clearance, ${views} views within ${angle.toFixed(1)}°, ${blocked}/${sights} blocked`)
  assert.equal(blocked,0)
  assert.ok(gap>1.5&&angle<22)
}

async function glenLampDetail(scene,path,quality){
  const {Matrix4,Vector3}=await import('three')
  const meshes=scene.children.filter(mesh=>mesh.geometry?.name.startsWith('glen-lamp-'))
  const target=new Vector3(),pose=new Matrix4(),counts={}
  const road=path.get(0),sim={path,road,side:0,speed:13,clock:0,progress:0,yaw:road.yaw,car:{width:1.9,length:4.48}}
  let near=0,far=0
  for(const mesh of meshes){
    const name=mesh.geometry.name.slice(10)
    counts[name]=(counts[name]??0)+mesh.count
    mesh.getMatrixAt(0,pose)
    target.setFromMatrixPosition(pose)
    const move=offset=>{
      Object.assign(sim,{x:target.x+offset,y:target.y,z:target.z})
      scene.userData.update(sim)
      assert.equal(mesh.visible,true)
      return mesh.geometry
    }
    const full=move(0),low=move(1200)
    assert.equal(move(0),full)
    assert.ok(full.index.count>low.index.count)
    assert.equal(full.name,low.name)
    near+=full.index.count*mesh.count/3
    far+=low.index.count*mesh.count/3
  }
  assert.deepEqual(counts,{head:15,base:4,mount:2,cantilever:9})
  assert.ok(far<near*.6)
  console.log(`Watkins Glen ${quality} lamp triangles, ${near} near / ${far} distant`)
  return {near,far}
}

async function glenSignals(scene,path,matrix,wet=false){
  const {hasCatchFence,railInset}=await import('../surface.js')
  const {Color,Vector3,Raycaster}=await import('three')
  const lamps=scene.getObjectByName('glen-caution-lenses')
  const spill=scene.getObjectByName('glen-lens-spill')
  assert.equal(!!spill,wet)
  if(spill){
    assert.equal(spill.instanceMatrix,lamps.instanceMatrix)
    const {position,color}=spill.geometry.attributes
    assert.equal(position.count,color.count)
    assert.equal(spill.material.depthWrite,false)
    const point=new Vector3(),along=new Vector3(),across=new Vector3(),normal=new Vector3()
    for(let index=0;index<spill.geometry.index.count;index+=3){
      const vertices=spill.geometry.index.array
      point.fromBufferAttribute(position,vertices[index])
      along.fromBufferAttribute(position,vertices[index+1]).sub(point)
      across.fromBufferAttribute(position,vertices[index+2]).sub(point)
      normal.crossVectors(along,across).normalize()
      if(point.z<.215)assert.ok(normal.dot(point)<-.15)
      else assert.ok(normal.z>.999)
    }
  }
  const flags=scene.getObjectByName('marshal-signal-flags'),tint=new Color()
  assert.ok(lamps)
  const stations=[305,640,930,1212,1510,1871,2167,2514,2751,3151,3426,3901,4241,4630,4983]
  const sim={path,car:{width:1.92,length:4.48},side:0}
  let clearance=Infinity,shielded=0,synced=0,angle=0,views=0,hoodGap=Infinity
  const normal=new Vector3(),sight=new Vector3()
  const source=new Vector3(),destination=new Vector3(),ray=new Raycaster()
  let blocked=0,rays=0
  const advance=(clock,speed,impact,count,signal)=>{
    Object.assign(sim,{clock,speed,impact})
    scene.userData.update(sim)
    assert.equal(lamps.count,count)
    assert.equal(lamps.visible,count>0)
    if(spill){assert.equal(spill.visible,count>0);assert.equal(spill.count,count)}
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
    const nearby=station!==4983&&flags.visible&&flags.count===1&&![2167,2514,2751].includes(station)
    if(nearby){
      flags.getColorAt(0,tint)
      assert.equal(tint.getHex(),0xffdd11)
      synced++
    }
    const lower=lens(0)
    const obstacles=await tracksideObstacles(scene,destination.fromArray(lower),75,lamps,spill)
    normal.set(0,0,1).transformDirection(matrix)
    for(const lead of [25,40,65])for(const lateral of [-3,0,3])for(const height of [.72,1.05,1.29]){
      const eye=path.get(Math.round((station-lead)/path.step))
      sight.set(eye.x+lateral*eye.rx-lower[0],eye.y-eye.bank*lateral+height-lower[1],eye.z+lateral*eye.rz-lower[2])
      angle=Math.max(angle,sight.angleTo(normal)*180/Math.PI)
      const along=sight.dot(normal)
      const horizontal=Math.sqrt(Math.max(0,sight.lengthSq()-along*along))
      hoodGap=Math.min(hoodGap,.167-.215*horizontal/along)
      source.fromArray(lower).add(sight)
      for(const level of [0,.359]){
        destination.fromArray(lower).y+=level
        sight.subVectors(destination,source)
        ray.far=sight.length()-.001
        ray.set(source,sight.normalize())
        const hit=ray.intersectObjects(obstacles,false)[0]
        if(hit){
          blocked++
          if(blocked<=4)console.log(`Lamp ${station}, height ${level}, at ${lead}, ${lateral} blocked by ${hit.object.name||hit.object.geometry.type} at ${hit.distance.toFixed(2)} m`,hit.object.matrixWorld.elements.slice(12,15),hit.point,hit.object.geometry.attributes.position.count)
        }
        rays++
      }
      views++
    }
    const target=path.get(Math.round(station/path.step))
    const across=(lower[0]-target.x)*target.rx+(lower[2]-target.z)*target.rz
    const along=(lower[0]-target.x)*target.rz-(lower[2]-target.z)*target.rx
    assert.ok(Math.abs(across)>target.width&&Math.abs(along)<2.5)
    const side=Math.sign(across)
    if(hasCatchFence('US5',station,side)){
      const index=Math.floor(station/path.step)
      const fence=serial=>{
        const row=path.get(serial),edge=side*(row.width+5.52-railInset(row,side))
        return [row.x+edge*row.rx,row.z+edge*row.rz]
      }
      const [east,south]=fence(index),[nextEast,nextSouth]=fence(index+1)
      const forward=nextEast-east,along=nextSouth-south
      const gap=side*((lower[0]-east)*along-(lower[2]-south)*forward)/Math.hypot(forward,along)
      clearance=Math.min(clearance,gap-.145)
      shielded++
    }
    advance(.375,0,0,1,'yellow')
    const upper=lens(0)
    assert.equal(lower[0],upper[0])
    assert.equal(lower[2],upper[2])
    assert.ok(Math.abs(upper[1]-lower[1]-.359)<.0001)
    advance(1.5,0,0,2,'doubleYellow')
    if(nearby){
      assert.equal(flags.count,2)
      flags.getColorAt(1,tint)
      assert.equal(tint.getHex(),0xffdd11)
    }
    assert.deepEqual(lens(0),upper)
    assert.deepEqual(lens(1),lower)
    advance(3.25,23,0,1,'yellow')
    advance(9,23,0,0,'')
  }
  assert.ok(shielded>5&&clearance>.15&&synced>=8)
  console.log(`Watkins Glen ${views} lamp views, peak angle ${angle.toFixed(1)}°, hood clearance ${(1000*hoodGap).toFixed(1)} mm`)
  console.log(`Watkins Glen ${wet?'wet':'dry'}: ${blocked}/${rays} lens centres occluded`)
  assert.equal(blocked,0)
  assert.ok(angle<20&&hoodGap>.08)
  console.log(`Watkins Glen ${synced} paired yellow and double-yellow flag stations`)
  console.log(`Watkins Glen ${stations.length} lamp stations: alternating, blocked, wraparound and reset passed, ${shielded} fenced lenses clear by ${clearance.toFixed(3)} m`)
  const progress=655,road=path.get(Math.round(progress/path.step))
  for(const reverse of [false,true]){
    const upstream={distance:398,speed:48,heading:0,side:0,damage:{total:0}}
    const downstream={distance:760,speed:46,heading:0,side:0,damage:{total:0}}
    Object.assign(sim,{progress,road,x:road.x,y:road.y,z:road.z,yaw:road.yaw,rivals:reverse?[downstream,upstream]:[upstream,downstream]})
    scene.userData.resetTrackSignal(sim)
    advance(0,31,0,0,'')
    upstream.damage.total=.32
    downstream.damage.total=.06
    advance(.125,31,0,2,'yellow')
    advance(5.5,31,0,1,'green')
    advance(10.25,31,0,0,'')
  }
  delete sim.rivals
  console.log('Watkins Glen adjacent incidents: yellow priority and green recovery passed in both orders')
}

async function glenCones(scene,path,roadHeight){
  const {Matrix4,Vector3}=await import('three')
  const feet=new Map(),origin=new Vector3(),corner=new Vector3(),base=new Matrix4(),after=new Matrix4()
  const key=matrix=>matrix.elements.slice(0,8).join(',')
  const models=name=>scene.children.filter(item=>item.geometry?.name===name)
  for(const mesh of models('glen-cone-base'))for(let slot=0;slot<mesh.count;slot++){
    mesh.getMatrixAt(slot,base)
    feet.set(key(base),{matrix:base.clone(),mesh,slot})
  }
  assert.equal(feet.size,11)
  let lowest=Infinity,highest=-Infinity,impacts=0
  for(const mesh of models('glen-cone'))for(let slot=0;slot<mesh.count;slot++){
    mesh.getMatrixAt(slot,base)
    const pad=feet.get(key(base))
    origin.setFromMatrixPosition(base)
    let nearest=0,distance=Infinity
    for(const [index,row] of path.points.entries()){
      const radius=(origin.x-row.x)**2+(origin.z-row.z)**2
      if(radius<distance){nearest=index;distance=radius}
    }
    for(const across of [-.2045,.2045])for(const along of [-.205,.205]){
      corner.set(across,0,along).applyMatrix4(pad.matrix)
      const gap=corner.y-roadHeight(nearest,corner.x,corner.z,NaN)+.009
      lowest=Math.min(lowest,gap)
      highest=Math.max(highest,gap)
    }
    const road=path.get(nearest),side=(origin.x-road.x)*road.rx+(origin.z-road.z)*road.rz
    const flank=Math.sign(side)
    for(const offset of [-.5,-1.8]){
      const margin=flank*(road.width+offset)
      const sim={path,road,progress:nearest*path.step,side:margin,x:road.x+margin*road.rx,y:road.y,z:road.z+margin*road.rz,yaw:road.yaw+flank*Math.PI*.5,speed:13,clock:0,car:{width:1.92,length:4.48}}
      scene.userData.resetTrackSignal(sim)
      scene.userData.update(sim)
      sim.clock=.05
      scene.userData.update(sim)
      mesh.getMatrixAt(slot,after)
      if(offset===-.5)assert.ok(Math.abs(after.elements[5])<.92)
      else assert.deepEqual(after.elements,base.elements)
    }
    for(const direction of [-1,1]){
      const sim={path,road,progress:nearest*path.step,side,x:origin.x,y:origin.y,z:origin.z,yaw:road.yaw+(direction<0?Math.PI:0),speed:24,clock:0,car:{width:1.92,length:4.48}}
      scene.userData.resetTrackSignal(sim)
      scene.userData.update(sim)
      for(let tick=1;tick<=4;tick++){
        sim.clock=tick/30
        scene.userData.update(sim)
      }
      pad.mesh.getMatrixAt(pad.slot,after)
      assert.deepEqual(after.elements,pad.matrix.elements)
      mesh.getMatrixAt(slot,after)
      assert.ok(Math.abs(after.elements[5])<.3)
      for(const along of [-.15,.15]){
        corner.set(0,0,along).applyMatrix4(after).applyMatrix4(pad.matrix.clone().invert())
        assert.ok(corner.y>.081)
      }
      sim.x=road.x;sim.z=road.z;sim.side=0
      for(let tick=5;tick<=96;tick++){
        sim.clock=tick/30
        scene.userData.update(sim)
      }
      mesh.getMatrixAt(slot,after)
      assert.deepEqual(after.elements,base.elements)
      impacts++
    }
  }
  assert.ok(impacts===22&&lowest>-.016&&highest<.0001)
  console.log(`Watkins Glen ${impacts} cone impacts and rebounds, 44 base contacts: ${(1000*lowest).toFixed(2)} to ${(1000*highest).toFixed(2)} mm`)
}

async function wallFooting(scene,path,roadHeight){
  const {Matrix4,Vector3,Line3}=await import('three')
  const {railInset}=await import('../surface.js')
  const base=new Matrix4(),contact=new Vector3(),origin=new Vector3()
  let highest=-Infinity,lowest=Infinity,total=0,maximum=0
  const rail=new Line3(),target=new Vector3(),center=new Vector3(),foot=new Vector3()
  const laguna=path.track.id==='US9'
  let steelGap=Infinity,hitError=0,pads=0
  const walls=scene.children.filter(item=>laguna?item.name==='laguna-tire-wall'||item.name==='laguna-pad-wall':item.name==='glen-tire-wall')
  for(const mesh of walls)for(let slot=0;slot<mesh.count;slot++){
    const pad=mesh.name==='laguna-pad-wall'
    if(pad)pads++
    mesh.getMatrixAt(slot,base)
    origin.setFromMatrixPosition(base)
    let nearest=0,distance=Infinity
    for(const [index,row] of path.points.entries()){
      const sign=Math.sign((origin.x-row.x)*row.rx+(origin.z-row.z)*row.rz)
      const reach=sign*(row.width+5.52-railInset(row,sign))
      const radius=(origin.x-row.x-reach*row.rx)**2+(origin.z-row.z-reach*row.rz)**2
      if(radius<distance){nearest=index;distance=radius}
    }
    const row=path.get(nearest)
    const side=Math.sign((origin.x-row.x)*row.rx+(origin.z-row.z)*row.rz)
    const field=side<0?'wallInsetLeft':'wallInsetRight'
    assert.ok(row[field]-railInset(row,side)>.4,`${mesh.name} ${slot} ${nearest} ${side} ${origin.x} ${origin.z}`)
    const setPoint=(vertex,serial,guarded)=>{
      const point=path.get(serial)
      const edge=side*(point.width+5.52-(guarded?point[field]:railInset(point,side)))
      vertex.set(point.x+edge*point.rx,0,point.z+edge*point.rz)
    }
    center.copy(origin).setY(0)
    foot.set(0,.42,.278).applyMatrix4(base).setY(0)
    let collision=Infinity
    for(let serial=nearest-2;serial<=nearest+1;serial++){
      setPoint(rail.start,serial,false);setPoint(rail.end,serial+1,false)
      steelGap=Math.min(steelGap,center.distanceTo(rail.closestPointToPoint(center,true,target))-.337-.115)
      setPoint(rail.start,serial,true);setPoint(rail.end,serial+1,true)
      collision=Math.min(collision,foot.distanceTo(rail.closestPointToPoint(foot,true,target)))
    }
    hitError=Math.max(hitError,collision)
    maximum=Math.max(maximum,Math.abs(origin.y-roadHeight(nearest,origin.x,origin.z,NaN)+.009))
    for(let sample=0;sample<(pad?4:8);sample++){
      const angle=sample*Math.PI/4
      if(pad)contact.set(sample&1?.684:-.684,-.023,sample&2?.3115:-.3115)
      else contact.set(.29*Math.cos(angle),-.017,.29*Math.sin(angle))
      contact.applyMatrix4(base)
      const gap=contact.y-roadHeight(nearest,contact.x,contact.z,NaN)+.009
      lowest=Math.min(lowest,gap)
      highest=Math.max(highest,gap)
    }
    total++
  }
  console.log(`${path.track.id} ${total-pads} tyre stacks and ${pads} pads: peak base mismatch ${(1000*maximum).toFixed(2)} mm, tread ${(1000*lowest).toFixed(2)} to ${(1000*highest).toFixed(2)} mm`)
  console.log(`${path.track.id} barrier clearance ${(steelGap*1000).toFixed(1)} mm, peak collision mismatch ${(hitError*1000).toFixed(1)} mm`)
  assert.ok(steelGap>.05&&hitError<.035)
  assert.ok(laguna?pads>0&&total>pads:total>700)
  assert.ok(maximum<.001&&highest<.005&&lowest>-.05)
}

async function barrierTransitions(path){
  const {paddedBarrier,railInset}=await import('../surface.js')
  const circumference=path.points.length*path.step
  let transitions=0,tests=0
  for(const side of [-1,1]){
    const field=side<0?'wallInsetLeft':'wallInsetRight'
    const padding=row=>row[field]-railInset(row,side)
    for(const [index,row] of path.points.entries()){
      const start=padding(row),end=padding(path.get(index+1))
      if((start>.33)===(end>.33))continue
      transitions++
      const cross=(.33-start)/(end-start)
      for(const ratio of [0,1/3,cross*.999,cross+.001*(1-cross),1])for(const lap of [-1,0,1]){
        const aim=(index+ratio)*path.step+lap*circumference
        assert.equal(paddedBarrier(path,aim,side*row.width),start*(1-ratio)+end*ratio>.33)
        tests++
      }
    }
    assert.equal(paddedBarrier(path,NaN,side),false)
  }
  assert.ok(transitions>0)
  console.log(`${path.track.id} ${transitions} pad transitions, ${tests} cross-lap samples`)
}

async function paddedHits(scene,path){
  const {Matrix4,Vector3,ShaderLib}=await import('three')
  const laguna=path.track.id==='US9'
  const car={width:1.9,length:4.6,height:1.31}
  const sim={path,car,clock:0,speed:30,rivals:[],started:true,damage:{},impact:0}
  const wheels=scene.children.filter(mesh=>laguna?mesh.name==='laguna-tire-wall'||mesh.name==='laguna-pad-wall':mesh.name==='glen-tire-wall')
  const rest=wheels.map(mesh=>mesh.instanceMatrix.array.slice())
  const surfaces=new Set(),details=new Set()
  function inspectTread(){
    for(const mesh of wheels){
      const {uv,position}=mesh.geometry.attributes
      const {bumpMap,roughnessMap}=mesh.material
      if(!uv){assert.equal(bumpMap,null);details.add('distant');continue}
      if(surfaces.has(mesh.geometry))continue
      surfaces.add(mesh.geometry)
      assert.equal(uv.count,position.count)
      assert.equal(bumpMap,roughnessMap)
      const {width,height,data}=bumpMap.image
      assert.ok(width===512&&height===128&&data.length===width*height*2)
      for(let column=0;column<width;column++){
        const middle=(63*width+column)*2,channel=(69*width+column)*2
        assert.ok(data[middle]-data[channel]>100&&data[middle+1]-data[channel+1]>30)
      }
      const near=uv.count>500,rows=near?9:5,columns=near?16:8
      details.add(near?'near':'middle')
      for(let level=0;level<5;level++)for(let row=0;row<rows;row++){
        const first=level*(columns+1)*rows+row,last=first+columns*rows
        assert.ok(Math.abs(uv.getX(last)-uv.getX(first)-1)<1e-6)
        assert.equal(uv.getY(last),uv.getY(first))
      }
    }
  }
  const shader={vertexShader:ShaderLib.standard.vertexShader}
  wheels[0].material.onBeforeCompile(shader)
  const pivot=Number(shader.vertexShader.match(/wallAnchor=instanceMatrix\[3\].xz-instanceMatrix\[2\].xz\*([\d.]+);/)?.[1])
  assert.ok(pivot>.3&&pivot<.32)
  const anchor=new Vector3(),point=new Vector3()
  let drift=0
  function compareAnchor(base,matrix){
    anchor.set(0,0,-pivot).applyMatrix4(base)
    point.set(0,0,-pivot).applyMatrix4(matrix)
    drift=Math.max(drift,anchor.distanceTo(point))
  }
  const matrix=new Matrix4(),origin=new Vector3(),contact=new Vector3()
  const locations=[]
  if(laguna){
    const {paddedBarrier}=await import('../surface.js')
    for(const flank of [-1,1]){
      let entry=null
      for(let station=0;station<path.track.length;station+=path.step){
        if(paddedBarrier(path,station,flank)){entry??=station;continue}
        if(entry!=null&&station-entry>15)locations.push([(station+entry)/2,flank])
        entry=null
      }
    }
  }else for(const station of [3259,3268,3277,3282,3298,3304,3986,3991,3995,3998,4015,4045])locations.push([station,-1])
  let tests=0,patched=0,peak=0,followUps=0,pads=0,swaps=0
  for(const [station,flank] of locations)for(const direction of [-1,1]){
    const yaw=flank*.41*direction,forward=direction*car.length/2,right=flank*car.width/2
    const progress=station-forward*Math.cos(yaw)+right*Math.sin(yaw)
    const index=Math.round(progress/path.step),road=path.get(index)
    const side=flank*(road.width+5.48-(flank<0?road.wallInsetLeft:road.wallInsetRight)-1.36)
    Object.assign(sim,{clock:0,index,progress,side,road,yaw:road.yaw+yaw,x:road.x+road.rx*side,y:road.y,z:road.z+road.rz*side,impact:0})
    sim.damage.contact=null
    scene.userData.update(sim)
    inspectTread()
    const original=new Set(scene.children)
    sim.clock=.24;sim.impact=.85;sim.damage.contact={wall:true,speed:9,forward,right}
    scene.userData.update(sim)
    const marks=scene.children.filter(mesh=>!original.has(mesh)&&mesh.geometry?.attributes.position.count>0)
    assert.ok(marks.length>0,`No rubber marks at ${station} m, approach ${direction}`)
    sim.clock+=.065;sim.impact=0
    scene.userData.update(sim)
    const moving=[]
    for(const [serial,mesh] of wheels.entries())for(let slot=0;slot<mesh.count;slot++){
      const base=new Matrix4().fromArray(rest[serial],slot*16)
      mesh.getMatrixAt(slot,matrix)
      if(matrix.equals(base))continue
      if(mesh.name==='laguna-pad-wall')pads++
      compareAnchor(base,matrix)
      const travel=origin.setFromMatrixPosition(base).distanceTo(contact.setFromMatrixPosition(matrix))
      peak=Math.max(peak,travel)
      moving.push({base,mesh,slot})
    }
    assert.equal(moving.length,marks.length)
    for(const [index,mark] of marks.entries()){
      const {base,mesh,slot}=moving[index]
      mesh.getMatrixAt(slot,matrix)
      origin.setFromMatrixPosition(base).applyMatrix4(mark.matrix)
      assert.ok(origin.distanceTo(contact.setFromMatrixPosition(matrix))<.0001)
    }
    const compressed=moving.map(({mesh,slot})=>{mesh.getMatrixAt(slot,matrix);return matrix.clone()})
    const rival={...sim,distance:progress+5,side:side-flank*2,heading:yaw,damage:{contact:null}}
    sim.rivals=[rival]
    scene.userData.update(sim)
    rival.damage.contact={wall:true,speed:9,forward,right,pose:{wallStation:station,side:flank}}
    scene.userData.update(sim)
    for(const [index,{mesh,slot}] of moving.entries()){
      mesh.getMatrixAt(slot,matrix)
      assert.ok(matrix.equals(compressed[index]))
    }
    sim.clock+=moving[0].mesh.name==='laguna-pad-wall'?.026:.045;scene.userData.update(sim)
    let extra=0
    for(const [index,{mesh,slot,base}] of moving.entries()){
      mesh.getMatrixAt(slot,matrix)
      const anchor=origin.setFromMatrixPosition(base)
      const previous=anchor.distanceTo(contact.setFromMatrixPosition(compressed[index]))
      const travel=anchor.distanceTo(contact.setFromMatrixPosition(matrix))
      compareAnchor(base,matrix)
      assert.ok(travel<.18)
      extra=Math.max(extra,travel-previous)
    }
    assert.ok(extra>.01)
    followUps++;sim.rivals=[]
    sim.clock+=.85;scene.userData.update(sim)
    for(const {mesh,slot,base} of moving){mesh.getMatrixAt(slot,matrix);assert.ok(matrix.equals(base))}
    const close=marks.map(mark=>mark.geometry),seen=new Set(close)
    for(const offset of [145,350,145,0]){
      scene.userData.update({...sim,x:sim.x+offset})
      assert.ok(marks.some(mark=>mark.visible))
      for(const [index,mark] of marks.entries()){
        if(mark.geometry!==close[index]&&mark.visible)swaps++
        if(!offset)assert.equal(mark.geometry,close[index])
        seen.add(mark.geometry)
      }
    }
    let released=0
    for(const geometry of seen)geometry.addEventListener('dispose',()=>released++)
    sim.clock=0;sim.damage.contact=null;scene.userData.update(sim)
    assert.equal(released,seen.size)
    assert.ok(marks.every(mark=>!mark.parent))
    patched+=marks.length;tests++
  }
  console.log(`${path.track.id} ${tests} oblique impacts, ${followUps} follow-ups, ${patched-pads} scuffed stacks and ${pads} scuffed pads, peak initial rebound travel ${(peak*1000).toFixed(1)} mm`)
  console.log(`${path.track.id} weathered wall texture anchor drift ${(drift*1000).toFixed(3)} mm`)
  console.log(`${path.track.id} ${swaps} projected marks visible on simplified walls`)
  assert.ok(swaps>0)
  assert.ok(drift<.0001)
  for(const offset of [130,260,0]){
    const index=Math.round((sim.progress-offset)/path.step),road=path.get(index)
    scene.userData.update({...sim,index,road,x:road.x,y:road.y,z:road.z,progress:index*path.step})
    inspectTread()
  }
  console.log(`${path.track.id} tyre wall relief levels ${[...details].join(', ')}`)
  assert.ok(details.has('near')&&details.has('distant')&&(laguna||details.has('middle')))
  assert.ok(peak>.05&&peak<.14)
  if(laguna)assert.ok(pads>0&&patched>pads)
  function replay(split){
    const [wallStation,side]=locations.at(-1)
    const collision=(clock,serial=1)=>({wall:true,speed:9,forward:2,right:side*.95,serial,clock,pose:{wallStation,side}})
    const rival={...sim,distance:wallStation+2,heading:0,damage:{contact:null}}
    sim.rivals=[rival];sim.damage={contact:null};sim.clock=0;scene.userData.update(sim)
    const original=new Set(scene.children)
    rival.damage.contact=collision(.22)
    if(split){sim.clock=.22;scene.userData.update(sim)}
    sim.damage.contact=collision(.24)
    if(split){sim.clock=.24;scene.userData.update(sim)}
    sim.damage.priorContacts=[{contact:sim.damage.contact}]
    sim.damage.contact={wall:false,clock:.25,serial:2}
    sim.clock=.265;scene.userData.update(sim)
    const marks=scene.children.filter(mesh=>!original.has(mesh)&&mesh.geometry?.attributes.position.count>0)
    assert.ok(marks.length>1)
    const matrices=marks.map(mark=>mark.matrix.clone())
    scene.userData.update(sim)
    assert.equal(scene.children.length,original.size+marks.length)
    sim.clock=0;scene.userData.update(sim)
    assert.ok(marks.every(mark=>!mark.parent))
    return matrices
  }
  assert.deepEqual(replay(false),replay(true))
  console.log(`${path.track.id} same-frame rival, barrier and car impacts match separate simulation updates`)
}

async function glenNet(scene,path,quality){
  const {Matrix4,MeshBasicMaterial,Scene,Vector3}=await import('three')
  const {glenFence,barrierRows}=await import('../world.js')
  const {hasCatchFence,glenTies}=await import('../surface.js')
  const post=scene.getObjectByName('glen-fence-posts'),ends=scene.getObjectByName('glen-fence-ends')
  const test=new Scene(),material=new MeshBasicMaterial(),base=new Matrix4()
  const target=new Vector3(),point=new Vector3(),wire=new Vector3()
  const columns=quality>.8?6:4,segments=new Map()
  const walls=barrierRows(path)
  for(const side of [-1,1]){
    const mesh=glenFence(test,path,side,material,material,quality,walls[side])
    const ropes=test.getObjectByName(`glen-fence-wire-${side}`)
    const {position,uv}=mesh.geometry.attributes
    const count=path.points.filter((row,index)=>hasCatchFence('US5',(index+.5)*path.step,side)).length
    assert.equal(mesh.geometry.index.count,count*(columns-1)*6)
    assert.equal(ropes.geometry.index.count,count*12)
    const end=position.count-columns
    for(let col=0;col<columns;col++){
      assert.ok(point.fromBufferAttribute(position,col).equals(target.fromBufferAttribute(position,end+col)))
      assert.equal(uv.getX(col),uv.getX(end+col))
      assert.ok(Number.isInteger(uv.getY(end+col)-uv.getY(col)))
    }
    segments.set(side,{position,uv,ropes:ropes.geometry.attributes.position,rows:0})
  }
  let regular=0,anchor=0,peak=0,cable=0,ties=0
  for(let index=0;index<path.count;index++)for(const side of [-1,1]){
    const before=hasCatchFence('US5',(index-.5)*path.step,side)
    const after=hasCatchFence('US5',(index+.5)*path.step,side)
    if(!before&&!after)continue
    const strip=segments.get(side),row=strip.rows++,first=row*columns
    assert.equal(strip.uv.getY(first),Math.fround(walls[side][index].weave))
    if(before&&after&&index%2)continue
    if(before&&after)post.getMatrixAt(regular++,base)
    else ends.getMatrixAt(anchor++,base)
    const lower=strip.uv.getX(first),upper=strip.uv.getX(first+1)
    for(const height of glenTies){
      const ratio=(height-1.02)/(3.75-1.02)
      const offset=3*(lower+(upper-lower)*ratio)-.5
      assert.ok(Math.abs(offset-Math.round(offset))<1e-6)
      ties++
    }
    for(let step=0;step<columns;step++){
      const angle=2*Math.atan2(.41,.77)*(step-1)/(columns-2)
      const radius=(.41**2+.77**2)/.82
      if(step)target.set(0,3.75+radius*Math.sin(angle),radius*(1-Math.cos(angle)))
      else target.set(0,1.02,0)
      target.applyMatrix4(base)
      point.fromBufferAttribute(strip.position,first+step)
      peak=Math.max(peak,target.distanceTo(point))
      if(step)assert.ok(strip.uv.getX(first+step)>strip.uv.getX(first+step-1))
      if(step!==1&&step!==columns-1)continue
      const start=row*4+(step===1?0:2)
      wire.fromBufferAttribute(strip.ropes,start).lerp(target.fromBufferAttribute(strip.ropes,start+1),.5)
      cable=Math.max(cable,wire.distanceTo(point))
    }
  }
  assert.equal(post.count,regular);assert.equal(ends.count,anchor)
  assert.equal(ties,7764)
  assert.ok(peak<.0002&&cable<.00002)
  console.log(`Watkins Glen ${quality} crown alignment, ${regular+anchor} supports, peak offset ${(peak*1000).toFixed(3)} mm, cables ${(cable*1000).toFixed(3)} mm`)
  for(const mesh of test.children)mesh.geometry.dispose()
  material.dispose()
}

async function glenJoints(scene,path){
  const {Matrix4,Vector3}=await import('three')
  const {railInset,roadHeight,pitBounds,hasCatchFence}=await import('../surface.js')
  const pose=new Matrix4(),origin=new Vector3(),axis=new Vector3()
  const panels=[scene.getObjectByName('glen-fence-joints'),scene.getObjectByName('glen-open-joints')]
  const ends=scene.getObjectByName('glen-fence-ends')
  const far=scene.getObjectByName('glen-fence-posts')
  const sim={path,side:0,speed:18,clock:0,car:{width:1.9,length:4.48}}
  const rail=(index,side)=>{
    const row=path.get(index),offset=side*(row.width+5.52-railInset(row,side))
    return new Vector3(row.x+offset*row.rx,roadHeight(row,offset,path.track.width+5.52),row.z+offset*row.rz)
  }
  let total=0,worst=0,gap=0
  for(let index=0;index<path.count;index+=2){
    const progress=index*path.step
    if(progress<pitBounds.US5[1]+29||progress>path.track.length-pitBounds.US5[0]-11)continue
    const road=path.get(index)
    Object.assign(sim,{progress,road,x:road.x,y:road.y,z:road.z,yaw:road.yaw})
    scene.userData.update(sim)
    for(const side of [-1,1]){
      const mesh=panels[Number(!hasCatchFence('US5',progress,side)||!hasCatchFence('US5',progress-path.step*.5,side))]
      const target=rail(index,side),tangent=rail(index+1,side).sub(rail(index-1,side))
      tangent.y=0;tangent.normalize()
      let found=false
      for(let slot=0;slot<mesh.count;slot++){
        mesh.getMatrixAt(slot,pose)
        origin.setFromMatrixPosition(pose)
        const offset=origin.distanceTo(target)
        if(offset>.01)continue
        axis.set(1,0,0).transformDirection(pose)
        worst=Math.max(worst,Math.acos(Math.min(1,Math.abs(axis.dot(tangent))))*180/Math.PI)
        gap=Math.max(gap,offset)
        found=true
        total++
        break
      }
      assert.ok(found)
    }
  }
  console.log(`Watkins Glen ${total} rail joints: maximum offset ${(1000*gap).toFixed(3)} mm, angle ${worst.toFixed(5)}°`)
  assert.ok(total>1500&&worst<.001&&gap<.001)
  let boundaries=0
  let regular=0
  for(let index=0;index<path.count;index++)for(const side of [-1,1]){
    const before=hasCatchFence('US5',(index-.5)*path.step,side),after=hasCatchFence('US5',(index+.5)*path.step,side)
    if(before&&after&&index%2===0){
      far.getMatrixAt(regular++,pose)
      origin.setFromMatrixPosition(pose)
      assert.ok(origin.distanceTo(rail(index,side))<.001)
    }
    if(before===after)continue
    const target=rail(index,side)
    let distance=Infinity
    for(let slot=0;slot<ends.count;slot++){
      ends.getMatrixAt(slot,pose)
      distance=Math.min(distance,origin.setFromMatrixPosition(pose).distanceTo(target))
    }
    assert.ok(distance<.001)
    boundaries++
  }
  console.log(`Watkins Glen ${boundaries} terminal fence posts aligned`)
  assert.ok(boundaries===16&&ends.count===boundaries)
  assert.equal(far.count,regular)
  return far.instanceMatrix.array
}

async function glenToeLawn(path,quality){
  const {railInset}=await import('../surface.js')
  const {Scene,Matrix4,Vector3,MeshLambertMaterial,ShaderLib}=await import('three')
  const {foliage}=await import('../foliage.js')
  const {woodlandClearance}=await import('../woodland.js')
  const {toeMowing}=await import('../terrain.js')
  const {roadContact}=await import('../effects.js')
  if(quality>.8){
    const material=new MeshLambertMaterial(),shader={...ShaderLib.lambert}
    toeMowing(material)
    material.onBeforeCompile(shader)
    assert.match(shader.vertexShader,/toeOffset=position.xz-/)
    assert.match(shader.fragmentShader,/fwidth\(toeOffset.x\)/)
    assert.match(shader.fragmentShader,/#include <color_fragment>/)
    material.dispose()
  }
  const scene=new Scene(),pose=new Matrix4(),position=new Vector3(),root=new Vector3()
  const {roadHeight}=roadContact(path,quality)
  const clearance=scene.userData.woodlandClearance=woodlandClearance(path)
  for(const south of [1190,1260,1320])for(const east of [190,230,270])assert.ok(clearance(east,south)<0)
  assert.ok(clearance(230,1420)>0)
  foliage(scene,path,{quality})
  scene.userData.update(path.get(Math.round(3297/path.step)))
  let inside=0,outside=0,deep=0,error=0,highest=-Infinity,railGap=Infinity
  for(const mesh of scene.children){
    if(!mesh.name.startsWith('vegetation-lawn-'))continue
    const start=Number(mesh.name.split('-').at(-1))
    if(start*path.step>3500)continue
    const vertices=mesh.geometry.attributes.position
    for(let slot=0;slot<mesh.count;slot++){
      mesh.getMatrixAt(slot,pose)
      position.setFromMatrixPosition(pose)
      let nearest=start,distance=Infinity
      for(let index=start;index<=start+Math.round(54/path.step);index++){
        const gap=position.distanceToSquared(path.get(index))
        if(gap<distance){nearest=index;distance=gap}
      }
      const row=path.get(nearest),across=(position.x-row.x)*row.rx+(position.z-row.z)*row.rz
      if(across>0){
        inside++
        for(let index=0;index<vertices.count;index++){
          root.fromBufferAttribute(vertices,index).applyMatrix4(pose)
          const reach=(root.x-row.x)*row.rx+(root.z-row.z)*row.rz
          railGap=Math.min(railGap,row.width+5.52-railInset(row,1)-reach)
        }
      }
      else outside++
      if(across< -row.width-8)deep++
      const floor=roadHeight(nearest,position.x,position.z,NaN)-.009
      error=Math.max(error,Math.abs(position.y+.005-floor))
      for(let index=0;index<vertices.count;index++){
        if(vertices.getY(index)>0)continue
        root.fromBufferAttribute(vertices,index).applyMatrix4(pose)
        highest=Math.max(highest,root.y+.009-roadHeight(nearest,root.x,root.z,NaN))
      }
    }
  }
  console.log(`US5 toe lawn ${quality}: ${inside} inside, ${outside} outside, ${deep} beyond 8 m, root error ${(error*1000).toFixed(3)} mm, highest ${(highest*1000).toFixed(3)} mm`)
  console.log(`US5 toe lawn ${quality}: inside blade to rail clearance ${railGap.toFixed(3)} m`)
  assert.ok(railGap>.04)
  assert.ok(inside>300&&outside>300&&deep>20&&error<.0001&&highest<.0001)
  for(const [turn,station,begin,end] of [[3,948,810,1062],[5,2268,2160,2364],[6,2790,2592,2910],[10,4812,4650,4902]]){
    scene.userData.update(path.get(station/path.step))
    let tussocks=0,vergePeak=-Infinity,vergeError=0
    for(const mesh of scene.children){
      if(!mesh.name.startsWith('vegetation-lawn-'))continue
      const start=Number(mesh.name.split('-').at(-1))
      if(start*path.step<begin||start*path.step>end)continue
      const vertices=mesh.geometry.attributes.position
      for(let slot=0;slot<mesh.count;slot++){
        mesh.getMatrixAt(slot,pose)
        position.setFromMatrixPosition(pose)
        let nearest=start,distance=Infinity
        for(let index=start;index<=start+Math.round(54/path.step);index++){
          const gap=position.distanceToSquared(path.get(index))
          if(gap<distance){nearest=index;distance=gap}
        }
        const floor=roadHeight(nearest,position.x,position.z,NaN)-.009
        vergeError=Math.max(vergeError,Math.abs(position.y+(turn===6||turn===3?.005:.006)-floor))
        for(let vertex=0;vertex<vertices.count;vertex++){
          if(vertices.getY(vertex)>0)continue
          root.fromBufferAttribute(vertices,vertex).applyMatrix4(pose)
          vergePeak=Math.max(vergePeak,root.y+.009-roadHeight(nearest,root.x,root.z,NaN))
        }
        tussocks++
      }
    }
    console.log(`US5 T${turn} ${quality} verge lawn: ${tussocks} clumps, root error ${(1000*vergeError).toFixed(3)} mm, uppermost root ${(1000*vergePeak).toFixed(3)} mm`)
    assert.ok(tussocks>340&&vergeError<.0001&&vergePeak<0)
  }
  scene.userData.dispose()
}

async function gravelCoverage(scene,path,contact){
  const {Matrix4,Vector3}=await import('three')
  const tiles=scene.children.filter(mesh=>mesh.name==='runoff-gravel')
  const pose=new Matrix4(),position=new Vector3()
  let maximum=0,stones=0,peak=0
  const sim={path,side:0,speed:17,clock:0,car:{width:1.86,length:4.57}}
  for(const tile of tiles){
    const center=tile.boundingSphere.center
    let index=0,distance=Infinity
    for(const [serial,point] of path.points.entries()){
      const gap=center.distanceToSquared(point)
      if(gap<distance){index=serial;distance=gap}
    }
    const road=path.get(index)
    Object.assign(sim,{progress:index*path.step,road,x:road.x,y:road.y,z:road.z,yaw:road.yaw})
    scene.userData.update(sim)
    assert.ok(tile.visible)
    peak=Math.max(peak,tiles.reduce((sum,mesh)=>mesh.visible?sum+mesh.count:sum,0))
    for(let slot=0;slot<tile.count;slot++){
      tile.getMatrixAt(slot,pose)
      position.setFromMatrixPosition(pose)
      let nearest=index,distance=Infinity
      for(let shift=-18;shift<=18;shift++){
        const gap=position.distanceToSquared(path.get(index+shift))
        if(gap<distance){nearest=index+shift;distance=gap}
      }
      const floor=contact.roadHeight(nearest,position.x,position.z,NaN)-.009
      maximum=Math.max(maximum,Math.abs(position.y-floor-.001))
      stones++
    }
  }
  console.log(`${path.track.id}: ${stones} gravel stones, peak visible ${peak}, height offset ${(1000*maximum).toFixed(3)} mm`)
  assert.ok(tiles.length>2&&stones>1000&&peak<3500&&maximum<.002)
}

async function boardAngles(path,frames){
  const {Vector3,Matrix4}=await import('three')
  const panels=[]
  for(const {mesh,slot} of frames.values()){
    const pose=new Matrix4()
    mesh.getMatrixAt(slot,pose)
    const center=new Vector3(0,.63,0).applyMatrix4(pose)
    const normal=new Vector3(0,0,1).transformDirection(pose)
    const inverse=pose.clone().invert()
    let index=0,distance=Infinity
    for(const [serial,row] of path.points.entries()){
      const radius=row.distanceToSquared(center)
      if(radius<distance){index=serial;distance=radius}
    }
    panels.push({center,normal,inverse,index})
  }
  let count=0,blocked=0,worst=0
  const sight=new Vector3(),crossing=new Vector3()
  for(const panel of panels){
    for(const distance of [30,45,60])for(const across of [-3,0,3]){
      const point=path.get(panel.index-Math.round(distance/path.step))
      const eye=new Vector3(point.x+point.rx*across,point.y+1.05-across*point.bank,point.z+point.rz*across)
      sight.subVectors(eye,panel.center)
      const angle=sight.angleTo(panel.normal)*180/Math.PI
      worst=Math.max(worst,angle)
      count++
      for(const other of panels){
        if(other===panel)continue
        const ratio=crossing.subVectors(other.center,panel.center).dot(other.normal)/sight.dot(other.normal)
        if(ratio<=0||ratio>=1)continue
        crossing.copy(panel.center).addScaledVector(sight,ratio).applyMatrix4(other.inverse)
        if(Math.abs(crossing.x)<.951&&Math.abs(crossing.y-.63)<.602){blocked++;break}
      }
    }
  }
  console.log(`${path.track.id} ${count} driver-to-marker angles: maximum ${worst.toFixed(1)}°, ${blocked} blocked by other boards`)
  assert.ok(worst<50&&blocked===0)
}

async function foldingCheck(scene){
  const {Matrix4,Vector3}=await import('three')
  const bases=scene.getObjectByName('braking-board-skids'),rods=scene.getObjectByName('braking-board-braces')
  const pins=scene.getObjectByName('braking-board-pins'),sleeves=scene.getObjectByName('braking-board-sleeves')
  const detail=new Matrix4()
  assert.equal(bases.count,32)
  assert.equal(rods.count,128)
  const base=new Matrix4(),rod=new Matrix4(),from=new Vector3(),to=new Vector3(),slots=new Map()
  for(let slot=0;slot<bases.count;slot++){
    bases.getMatrixAt(slot,base)
    slots.set(base.elements.join(','),slot)
  }
  return (origin,pose)=>{
    const slot=slots.get(origin.elements.join(','))
    bases.getMatrixAt(slot,base)
    let near=-1
    for(let index=0;index<pins.count;index++){
      pins.getMatrixAt(index,detail)
      if(detail.equals(base))near=index
    }
    assert.ok(near>=0&&pins.count<12&&sleeves.count===pins.count*4)
    for(let offset=0;offset<4;offset++){
      rods.getMatrixAt(slot*4+offset,rod)
      sleeves.getMatrixAt(near*4+offset,detail)
      assert.ok(rod.equals(detail))
    }
    for(const side of [-1,1]){
      rods.getMatrixAt(slot*4+Number(side>0),rod)
      from.set(side*.642,.084,-.72).applyMatrix4(base)
      to.set(side*.642,1.003,-.172).applyMatrix4(pose)
      assert.ok(from.distanceTo(new Vector3().applyMatrix4(rod))<.0002)
      assert.ok(to.distanceTo(new Vector3(0,1,0).applyMatrix4(rod))<.0002)
      rods.getMatrixAt(slot*4+2+Number(side>0),rod)
      from.set(side*.642,.084,-.095).applyMatrix4(base)
      to.set(side*.642,.133,-.122).applyMatrix4(pose)
      assert.ok(from.distanceTo(new Vector3().applyMatrix4(rod))<.0002)
      assert.ok(to.distanceTo(new Vector3(0,1,0).applyMatrix4(rod))<.0002)
    }
    return base
  }
}

function bracketClearance(geometry,pose,segment,ground,foot){
  let minimum=Infinity
  const {position}=geometry.attributes
  for(let vertex=0;vertex<position.count;vertex++){
    foot.fromBufferAttribute(position,vertex).applyMatrix4(pose)
    const surface=ground(segment,foot.x,foot.z,NaN)
    assert.ok(Number.isFinite(surface))
    minimum=Math.min(minimum,foot.y-surface+.009)
  }
  return minimum
}

async function wetBrakingBoards(scene,path,boards,ground){
  const {Matrix4,Vector3}=await import('three')
  const {railInset}=await import('../surface.js')
  const supports=await foldingCheck(scene)
  const rods=scene.getObjectByName('braking-board-braces')
  const sleeves=scene.getObjectByName('braking-board-sleeves')
  const skids=scene.getObjectByName('braking-board-skids')
  const anchors=new Map()
  const base=new Matrix4(),pose=new Matrix4(),frame=new Matrix4()
  const origin=new Vector3(),foot=new Vector3(),frames=new Map()
  for(let index=0;index<skids.count;index++){
    skids.getMatrixAt(index,base)
    anchors.set(base.elements.join(','),index)
  }
  for(const mesh of scene.children.filter(item=>item.name==='braking-board-frames')){
    for(let slot=0;slot<mesh.count;slot++){
      mesh.getMatrixAt(slot,base)
      frames.set(base.elements.join(','),{mesh,slot})
    }
  }
  let count=0,worst=0,margin=Infinity,rodGap=Infinity
  for(const board of boards){
    const faces=scene.children.find(item=>item.material?.map===board)
    for(let instance=0;instance<faces.count;instance++){
      faces.getMatrixAt(instance,base)
      const {mesh,slot}=frames.get(base.elements.join(','))
      origin.setFromMatrixPosition(base)
      let nearest=0,distance=Infinity
      for(const [index,row] of path.points.entries()){
        const gap=row.distanceToSquared(origin)
        if(gap<distance){nearest=index;distance=gap}
      }
      const road=path.get(nearest),side=(origin.x-road.x)*road.rx+(origin.z-road.z)*road.rz
      const flank=Math.sign(side)
      function rail(index){
        const row=path.get(index),across=flank*(row.width+5.52-railInset(row,flank))
        return new Vector3(row.x+across*row.rx,0,row.z+across*row.rz)
      }
      const walls=Array.from({length:6},(_,serial)=>{
        const first=rail(nearest+serial-3),line=rail(nearest+serial-2).sub(first),length=line.length()
        return {first,line:line.normalize(),length}
      })
      for(const direction of [-1,1])for(const offset of [-.87,.87,-1.76,1.76]){
        const speed=Math.abs(offset)>1?74:37
        const sim={path,road,progress:nearest*path.step,side:side+offset,x:origin.x+offset*road.rx,y:origin.y,z:origin.z+offset*road.rz,yaw:road.yaw+.22+(direction<0?Math.PI:0),speed,clock:0,car:{width:1.92,length:4.48}}
        scene.userData.resetTrackSignal(sim)
        for(let tick=0;tick<=26;tick++){
          sim.clock=tick/20
          scene.userData.update(sim)
          faces.getMatrixAt(instance,pose)
          for(const across of [-.949,.949])for(const height of [.028,1.239]){
            foot.set(across,height,0).applyMatrix4(pose)
            for(const {first,line,length} of walls){
              const east=foot.x-first.x,south=foot.z-first.z,along=east*line.x+south*line.z
              if(along<0||along>length)continue
              margin=Math.min(margin,flank*(east*line.z-south*line.x))
            }
          }
        }
        faces.getMatrixAt(instance,pose)
        mesh.getMatrixAt(slot,frame)
        assert.ok(Math.abs(pose.elements[5])<.32)
        const skids=supports(base,pose)
        let minimum=Infinity
        for(const across of [-.71,-.574,.574,.71])for(const along of [-.7925,.0705]){
          foot.set(across,-.05,along).applyMatrix4(skids)
          minimum=Math.min(minimum,foot.y-ground(nearest,foot.x,foot.z,NaN)+.009)
        }
        assert.ok(Math.abs(minimum+.001)<.0002)
        minimum=bracketClearance(mesh.geometry,frame,nearest,ground,foot)
        const hinge=anchors.get(base.elements.join(','))
        for(let link=0;link<4;link++){
          rods.getMatrixAt(hinge*4+link,frame)
          rodGap=Math.min(rodGap,bracketClearance(rods.geometry,frame,nearest,ground,foot))
          rodGap=Math.min(rodGap,bracketClearance(sleeves.geometry,frame,nearest,ground,foot))
        }
        worst=Math.max(worst,Math.abs(minimum))
        sim.clock=0
        scene.userData.update(sim)
        faces.getMatrixAt(instance,pose)
        assert.deepEqual(pose.elements,base.elements)
        count++
      }
    }
  }
  console.log(`Laguna Seca ${count} oblique wet hits and resets, peak settling mismatch ${(1000*worst).toFixed(3)} mm, minimum wall clearance ${margin.toFixed(3)} m`)
  console.log(`Laguna Seca ${count*4} collapsed rods and hinges, ground clearance ${(1000*rodGap).toFixed(3)} mm`)
  assert.ok(rodGap>=0)
  assert.ok(count===256&&worst<.002&&margin>.032)
}

async function sidewaysHits(scene,path,boards){
  const {Matrix4,Vector3}=await import('three')
  const origin=new Vector3(),base=new Matrix4(),pose=new Matrix4()
  let hits=0,misses=0,rivals=0
  for(const board of boards){
    const faces=scene.children.find(item=>item.material?.map===board)
    for(let instance=0;instance<faces.count;instance++){
      faces.getMatrixAt(instance,base)
      origin.setFromMatrixPosition(base)
      let nearest=0,distance=Infinity
      for(const [index,row] of path.points.entries()){
        const gap=row.distanceToSquared(origin)
        if(gap<distance){nearest=index;distance=gap}
      }
      const road=path.get(nearest),side=(origin.x-road.x)*road.rx+(origin.z-road.z)*road.rz
      for(const direction of [-1,1])for(const hit of [false,true]){
        const yaw=road.yaw+Math.PI/2
        const gap=direction*(hit?1.45:3.25)
        const sim={path,road,progress:nearest*path.step,side,x:origin.x+gap*Math.cos(yaw),y:origin.y,z:origin.z+gap*Math.sin(yaw),yaw,speed:0,lat:direction*24,clock:0,car:{width:1.92,length:4.48}}
        scene.userData.resetTrackSignal(sim)
        scene.userData.update(sim)
        sim.clock=.05
        scene.userData.update(sim)
        faces.getMatrixAt(instance,pose)
        if(hit){
          assert.ok(Math.abs(pose.elements[5])<.93)
          assert.ok(direction*pose.elements[9]<0)
          hits++
        }else{
          assert.deepEqual(pose.elements,base.elements)
          misses++
        }
        sim.clock=0
        scene.userData.update(sim)
        if(!hit)continue
        const rival={distance:nearest*path.step,road:{...road,x:sim.x-road.rx*side,z:sim.z-road.rz*side},heading:Math.PI/2,side,speed:-direction*24,sideSpeed:0,car:sim.car}
        Object.assign(sim,{side:0,x:road.x,z:road.z,lat:0,rivals:[rival]})
        scene.userData.resetTrackSignal(sim)
        scene.userData.update(sim)
        sim.clock=.05
        scene.userData.update(sim)
        faces.getMatrixAt(instance,pose)
        assert.ok(Math.abs(pose.elements[5])<.93)
        assert.ok(direction*pose.elements[9]<0)
        rivals++
        sim.clock=0
        scene.userData.update(sim)
      }
    }
  }
  console.log(`Laguna Seca ${hits} sideways sweeps, ${rivals} rival hits and ${misses} near misses passed`)
  assert.ok(hits===64&&misses===64&&rivals===64)
}

async function brakeFrames(glen,laguna){
  const {Matrix4,Scene,Texture,Vector3}=await import('three')
  const {roadContact}=await import('../effects.js')
  const {railInset,roadHeight:bankHeight}=await import('../surface.js')
  const noop=()=>{},gradient=()=>({addColorStop:noop})
  const createImageData=(width,height)=>({data:new Uint8ClampedArray(width*height*4)})
  const context=new Proxy({createImageData,createLinearGradient:gradient,createRadialGradient:gradient,measureText:()=>({width:21})},{get:(object,key)=>object[key]??noop})
  globalThis.document={createElement:()=>({getContext:()=>context})}
  const {trackside}=await import('../trackside.js')
  await kerbPaintCheck(context)
  await copingCheck(laguna)
  for(const quality of [.8,2])await glenToeLawn(glen,quality)
  for(const path of [glen,laguna])assert.deepEqual(await kerbGeometry(path,.8),await kerbGeometry(path,2))
  let highest=-Infinity,lowest=Infinity,feet=0,impacts=0,anchors=0,gap=0,settled=0
  for(const path of [laguna,glen]){
    const scene=new Scene(),boards=Array.from({length:path===laguna?4:5},()=>new Texture())
    const {roadHeight}=roadContact(path,.8)
    trackside(scene,path,{quality:.8,wet:false},boards)
    await barrierTransitions(path)
    await wallFooting(scene,path,roadHeight)
    const supports=path===laguna?await foldingCheck(scene):null
    const matrix=new Matrix4(),origin=new Vector3(),foot=new Vector3()
    const posts=path===glen?scene.getObjectByName('glen-fence-posts').instanceMatrix.array:null
    const lamps=path===glen?await glenLampDetail(scene,path,.8):null
    if(path===glen){
      await glenNet(scene,path,.8)
      await glenTurnInCheck(scene,path,false)
      await glenSignals(scene,path,matrix)
      await glenCones(scene,path,roadHeight)
    }
    const frames=new Map(),support=new Matrix4()
    for(const mesh of scene.children.filter(item=>item.name==='braking-board-frames')){
      for(let slot=0;slot<mesh.count;slot++){
        mesh.getMatrixAt(slot,support)
        frames.set(support.elements.join(','),{mesh,slot})
      }
    }
    assert.equal(frames.size,path===laguna?32:45)
    await boardAngles(path,frames)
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
          if(supports)supports(matrix,after)
          assert.deepEqual(support.elements.slice(0,8),after.elements.slice(0,8))
          assert.deepEqual(support.elements.slice(12),after.elements.slice(12))
        }
        if(path===laguna){
          assert.ok(Math.abs(after.elements[5])<.35)
          for(let tick=7;tick<=40;tick++){
            sim.clock=tick/30
            scene.userData.update(sim)
          }
          mesh.getMatrixAt(slot,support)
          const minimum=bracketClearance(mesh.geometry,support,nearest,roadHeight,foot)
          settled=Math.max(settled,Math.abs(minimum))
        }else assert.deepEqual(after.elements,matrix.elements)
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
    const detail=new Scene()
    const wet=roadContact(path,2)
    trackside(detail,path,{quality:2,wet:true,damage:true},boards)
    const tread=detail.getObjectByName(path===glen?'glen-tire-wall':'laguna-tire-wall').material
    let released=0
    for(const map of [tread.map,tread.bumpMap])map.addEventListener('dispose',()=>released++)
    await gravelCoverage(detail,path,wet)
    if(path===laguna){
      await wetBrakingBoards(detail,path,boards,wet.roadHeight)
      await sidewaysHits(detail,path,boards)
    }else{
      await glenNet(detail,path,2)
      await glenTurnInCheck(detail,path,true)
      const lampDetail=await glenLampDetail(detail,path,2)
      await glenSignals(detail,path,matrix,true)
      assert.equal(lamps.far,lampDetail.far)
      assert.ok(lamps.near<lampDetail.near)
      assert.deepEqual(await glenJoints(detail,path),posts)
      console.log(`Watkins Glen ${posts.length/16} distant posts aligned at both quality levels`)
    }
    await paddedHits(detail,path)
    detail.userData.dispose?.()
    assert.equal(released,2)
    boards.forEach(board=>board.dispose())
  }
  delete globalThis.document
  assert.equal(impacts,77)
  console.log(`${impacts} simulated brake board impacts and restarts passed`)
  console.log(`Watkins Glen ${anchors} brake marker rail brackets, maximum offset ${(1000*gap).toFixed(3)} mm`)
  assert.ok(anchors===45&&gap<.001)
  assert.equal(feet,256)
  console.log(`Laguna Seca 32 settled marker supports: peak mismatch ${(settled*1000).toFixed(3)} mm`)
  assert.ok(settled<.002)
  console.log(`Laguna Seca ${feet} brake frame contacts: ${(lowest*1000).toFixed(2)} to ${(highest*1000).toFixed(2)} mm`)
  assert.ok(lowest>-.015&&highest<0)
}

async function suzukaGravel(path){
  const {wheelRoad,roadProfile}=await import('../tyres.js')
  const {gravelContact}=await import('../weather-cover.js')
  let contacts=0
  for(const [index,row] of path.points.entries()){
    const start=index*path.step
    if(start<2460||start>=2595)continue
    const expected=start>=2474&&start<2580?-1:Math.abs(row.curve)>.004?-Math.sign(row.curve):0
    for(const side of [-1,1])for(const lap of [-1,0,1]){
      const station=start+.5*path.step+lap*path.track.length
      const wheel={side,arm:0,offset:0,treadWidth:.24,contactLength:.14}
      const point=wheelRoad(path,row,station,wheel)
      for(const edge of [1.4,1.56,1.8,4.5]){
        const across=side*(point.width+edge)
        roadProfile(wheel,path,point,edge,station,24,across)
        const share=expected!==side||edge<1.56?0:edge===1.56?.5:1
        assert.ok(Math.abs(wheel.gravelShare-share)<1e-9,`JP ${station} side ${side} edge ${edge}`)
        if(edge>1.56)assert.equal(gravelContact(path,row,station,across,wheel,0,1),expected===side)
        contacts++
      }
    }
  }
  assert.ok(contacts>1000)
  console.log(`Suzuka Degner gravel: ${contacts} tyre overlaps and lap wrap checks passed`)
}

async function test(){
  const {tracks,route}=await import('../catalog.js')
  const {runningSurface,pitShoulder}=await import('../surface.js')
  await suzukaGravel(route(tracks.find(track=>track.id==='JP')))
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
  await wallProjection(laguna,[-.1,0,.2,laguna.track.length+.1,...laguna.track.landmarks.flatMap(bend=>[bend.entry,bend.distance,bend.exit])])
  await kerbTransitions(laguna,50,5)
  await lagunaBrakes(laguna)
  await lagunaLips(laguna)
  await lagunaFootprints(laguna)
  console.log('Laguna Seca kerb ramps, flush paint, 10 yellow lips and 32 braking references passed')
  await runoffContact(glen,laguna)
  for(const course of [glen,laguna])await shoulderPaint(course)
  console.log('Watkins Glen and Laguna Seca pit, apron, gravel and banked runoff contacts passed')
  await brakeFrames(glen,laguna)
}
test().catch(error=>{console.error(error);process.exitCode=1})
