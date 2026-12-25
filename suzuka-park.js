import {CatmullRomCurve3,Group,MeshStandardMaterial,Vector3} from 'three'
import {coasterMotion} from './suzuka-coaster-motion.js'
import {detachedStructure,reserveFootprint} from './circuit-structures.js'
import {circuitSites} from './circuit-sites.js'

const rail=0xd84829,cream=0xefe9d7,steel=0x697777,navy=0x1a4562
const gold=0xf0ab34,slate=0x313f48,concrete=0x9c9c8e

export function addSuzukaPark(scene,path,settings){
  const [,station,side,width,depth,,extra,range]=circuitSites(path.track).find(site=>site[0]==='amusement-coaster')
  const point=path.get(Math.round(station/path.step))
  const offset=side*(point.width+5.52+3.9+width*.5+extra)
  const x=point.x+offset*point.rx,z=point.z+offset*point.rz,yaw=-Math.atan2(point.rz,point.rx)
  const detail=settings.quality>.8
  reserveFootprint(scene,x,z,yaw,width,depth)
  const previous=scene.userData.fitWoodlandRoots
  scene.userData.fitWoodlandRoots=(surface,shade,water)=>{
    delete scene.userData.fitWoodlandRoots
    previous?.(surface,shade,water)
    const origin=surface(x,z),c=Math.cos(yaw),s=Math.sin(yaw)
    const ground=(u,v)=>surface(x+c*u+s*v,z-s*u+c*v)-origin
    const park=new Group()
    park.name='suzuka-amusement-coaster'
    park.position.set(x,origin,z);park.rotation.y=yaw
    park.matrixAutoUpdate=false;park.updateMatrix()
    scene.add(park)
    const material=new MeshStandardMaterial({vertexColors:true,roughness:settings.wet?.4:.69,metalness:.18})
    const ride=ridePath(ground)
    const track=detachedStructure(detail,material,kit=>{
      buildTrack(kit,ride,ground)
      buildStation(kit,ride.getPoint(0).y,ground)
    })
    track.name='suzuka-park-rails'
    park.add(track)
    const animate=buildTrain(park,material,ride,detail)
    const update=scene.userData.update,limit=range**2*(detail?1:.58)
    let last=-1
    scene.userData.update=sim=>{
      update?.(sim)
      if(!Number.isFinite(sim?.x)||!Number.isFinite(sim?.z))return
      park.visible=(sim.x-x)**2+(sim.z-z)**2<limit
      if(!park.visible)return
      const time=Number.isFinite(sim.clock)?sim.clock:0
      const tick=Math.floor(time*(detail?24:12))
      if(tick===last)return
      last=tick
      animate(time)
    }
    animate(0)
  }
}

function ridePath(ground){
  const platform=Math.max(ground(-8,-37),ground(8,-37),ground(0,-41))+4.1
  const plan=[[0,-37],[8,-37],[15,-37],[24,-31,6.9],[29,-18,12.6],[29,-2,17.6],[24,10,14.8],[17,17,8],[6,23,6.8],[-8,34,11.2],[-20,32,12.7],[-28,22,10.3],[-30,7,6.4],[-25,-7,9.7],[-28,-21,8.2],[-24,-32,5.1],[-15,-37],[-8,-37]]
  const points=plan.map(([x,z,y])=>new Vector3(x,y==null?platform:y+ground(x,z),z))
  const curve=new CatmullRomCurve3(points,true,'centripetal')
  // Use the same physical arc length for both drawing budgets. Only the
  // number of rail segments varies, so switching quality keeps the phase.
  curve.arcLengthDivisions=448
  curve.getLength()
  return curve
}

// Both the track gauge and the car axles are measured along the same rolled
// lateral axis. Keep a continuous frame where the station crosses lap zero.
function makeFrame(curve){
  const p=new Vector3(),forward=new Vector3(),right=new Vector3(),up=new Vector3()
  const a=new Vector3(),b=new Vector3(),gravity=new Vector3(0,1,0)
  const wrap=u=>u-Math.floor(u),du=2/curve.getLength()
  function sample(u){
    curve.getPointAt(wrap(u),p)
    curve.getTangentAt(wrap(u),forward)
    curve.getTangentAt(wrap(u-du),a)
    curve.getTangentAt(wrap(u+du),b)
    const bank=Math.max(-.43,Math.min(.43,1.32*(a.x*b.z-a.z*b.x)))
    right.crossVectors(gravity,forward).normalize().applyAxisAngle(forward,bank)
    up.crossVectors(forward,right)
  }
  function at(x,y){return [p.x+right.x*x+up.x*y,p.y+right.y*x+up.y*y,p.z+right.z*x+up.z*y]}
  return {p,right,up,forward,sample,at}
}

function buildTrack({box,beam,detail},curve,ground){
  const frame=makeFrame(curve),steps=detail?224:112
  let previous
  for(let i=0;i<=steps;i++){
    frame.sample(i/steps)
    const section=[frame.at(-.42,0),frame.at(.42,0),frame.at(0,-.37)]
    if(previous){
      for(const r of [0,1])beam(previous[r],section[r],.13,rail,detail)
      beam(previous[2],section[2],.22,navy)
      if(i%2===0||!detail){
        beam(frame.at(-.54,-.1),frame.at(.54,-.1),.118,cream)
        beam(frame.at(0,-.08),section[2],.145,navy)
      }
    }
    previous=section
    if(i%(detail?8:4)||i===steps)continue
    const [x,y,z]=section[2],base=ground(x,z)
    beam([x,base-.1,z],section[2],.29,steel,true)
    box(x,base+.075,z,.89,.32,.89,concrete)
    if(y-base>8.5)for(const sign of [-1,1]){
      const [u,,v]=frame.at(sign*2.16,0),h=ground(u,v)
      beam([u,h,v],[x,y-1.8,z],.185,steel)
      box(u,h+.08,v,.62,.33,.62,concrete)
    }
  }
}

function buildStation({box,beam,face,railing,detail},level,ground){
  for(const sign of [-1,1]){
    const z=-37+sign*2.05
    box(0,level+.1,z,14.25,.34,2.43,concrete)
    box(0,level+.275,z-sign*1.06,14.25,.025,.16,gold)
    railing(sign===1?-.62:0,level+.27,z+sign*1.19,sign===1?12.76:14)
    for(const x of [-6.86,-2.28,2.28,6.86]){
      const v=z+sign*.91,base=ground(x,v)
      beam([x,base-.15,v],[x,level+3.04,v],.18,steel)
      box(x,base+.08,v,.68,.32,.68,concrete)
      beam([x,level+3.04,v],[x,level+3.85,-37],.16,cream)
      beam([x,level-1.4,v],[x,level-.06,z-sign*1.05],.145,steel)
      if(detail&&x<6){
        // Keep the boarding openings free. Each section has a waist-high
        // barrier, two rails and a high-contrast end post at the gap.
        const line=z-sign*.69
        for(let i=0;i<4;i++)box(x+i*.69,level+.73,line,.065,.92,.065,i===3?gold:navy)
        for(const h of [.75,1.18])box(x+1.035,level+h,line,2.07,.061,.061,navy)
      }
    }
    box(0,level+3.06,z+sign*1.29,14.94,.34,.15,rail)
  }
  const ridge=level+3.99,eave=level+3.13,half=7.51
  // Two continuous slopes replace the stair-stepped stack of roof boxes.
  // Close the edge and end faces so that the underside is visible too.
  for(const s of [-1,1]){
    const at=(x,v,dy=0)=>[x,ridge+(eave-ridge)*v+dy,-37+s*v*3.42]
    const outer=[at(-half,0),at(-half,1),at(half,1),at(half,0)]
    if(s<0)outer.reverse()
    face(outer,navy)
    face(outer.map(([x,y,z])=>[x,y-.13,z]).reverse(),cream)
    for(let i=0;i<4;i++){
      const a=outer[i],b=outer[(i+1)%4]
      if(a[2]===-37&&b[2]===-37)continue
      face([a,[a[0],a[1]-.13,a[2]],[b[0],b[1]-.13,b[2]],b],rail)
    }
    if(detail){
      for(let i=-7;i<=7;i++)beam(at(i,0,.015),at(i,1,.015),.038,steel)
      beam(at(-half,1,-.11),at(half,1,-.11),.105,steel,true)
      for(const x of [-6.86,6.86]){
        // Keep the drain on the far side of the open boarding gate. An
        // elbow returns it to the adjacent roof post above head height.
        const drain=s>0&&x>0?7.28:x
        const z=-37+s*3.42
        beam([drain,ground(drain,z),z],[drain,eave-.11,z],.095,steel,true)
        for(const h of drain===x?[.45,2.71]:[2.54,2.85])beam([drain,level+h,z],[x,level+h,-37+s*2.96],.052,steel)
      }
    }
  }
  box(0,ridge+.015,-37,15.09,.082,.185,steel)
  // A staircase on the inside of the loop leaves the boarding gate clear.
  const top=level+.27,landing=[-.99,-.45].flatMap(x=>[-33.82,-33.32,-32.82].map(z=>ground(x,z)))
  const base=Math.max(...landing)+.065,low=Math.min(...landing)-.14
  box(-.72,(base+low)/2,-33.32,.54,base-low,1.09,concrete)
  const n=Math.max(1,Math.ceil((top-base)/.19)),step=6.31/n,rise=(top-base)/n
  for(let i=0;i<n;i++){
    const x=-.45+i*step,y=base+(i+1)*rise
    box(x+.5*step,y-.055,-33.32,step+.005,.11,1.09,slate)
    if(detail)box(x+.034,y+.005,-33.32,.061,.01,1.035,gold)
  }
  for(const z of [-33.82,-32.82]){
    beam([-.45,base-.055,z],[5.86,top-.055,z],.13,steel)
    beam([-.45,base+1,z],[5.86,top+1,z],.076,cream)
    if(detail)beam([-.45,base+.54,z],[5.86,top+.54,z],.046,steel)
    for(let i=0;i<=4;i++){
      const y=base+(top-base)*i/4,x=-.45+6.31*i/4
      beam([x,y,z],[x,y+1,z],.065,steel)
    }
  }
  // Meet the deck edge exactly. The upper landing extends to the outer
  // side of the stair without a coplanar overlap with the platform.
  const deckEdge=-37+2.05+2.43/2,outer=-33.32+1.09/2
  box(6.48,top-.08,(deckEdge+outer)/2,1.24,.16,outer-deckEdge,concrete)
  // Turn onto the platform through the opening at +X. The lower deck
  // edge is flush with the final step. Support both free corners.
  for(const x of [5.94,7]){
    const z=-32.82,h=ground(x,z)
    box(x,h+.025,z,.41,.26,.41,concrete)
    beam([x,h,z],[x,top+1,z],.098,steel)
    beam([x,top-.93,z],[x,top-.12,-33.76],.091,steel)
  }
  for(const h of [.54,1]){
    beam([5.86,top+h,-32.82],[7,top+h,-32.82],.067,cream)
    beam([7,top+h,-32.82],[7,top+h,-33.76],.067,cream)
  }
  beam([7,top,-33.76],[7,top+1,-33.76],.071,steel)
}

function buildTrain(park,material,curve,detail){
  const cars=[]
  const count=detail?4:2
  const body=detachedStructure(detail,material,({box,beam})=>{
    box(0,.46,0,1.17,.34,2.13,rail)
    box(0,.69,0,1.04,.17,1.48,cream)
    box(0,.82,.94,1.09,.38,.16,gold)
    box(0,.42,0,.12,.11,2.34,steel)
    for(const side of [-1,1]){
      box(side*.6,.61,0,.09,.57,1.91,rail)
      box(side*.65,.71,0,.027,.11,1.91,gold)
      for(const z of [-.67,.67]){
        beam([side*.33,.185,z],[side*.51,.185,z],.25,slate,true)
        if(detail){
          beam([side*.31,.185,z],[side*.57,.185,z],.101,steel,true)
          box(side*.56,.25,z,.072,.205,.15,navy)
          // The guide wheel runs against the outside of the tubular rail.
          beam([side*.576,-.044,z],[side*.576,.044,z],.18,slate,true)
          beam([side*.576,.02,z],[side*.576,.21,z],.053,steel,true)
        }
      }
    }
    for(const row of [-.52,.36]){
      box(0,1.03,row-.23,1.04,.55,.15,navy)
      if(detail){
        for(const s of [-1,1]){
          box(s*.26,1.08,row,.34,.49,.29,s>0?cream:gold)
          box(s*.26,1.46,row+.035,.236,.245,.227,slate)
        }
        beam([-.52,1.07,row+.23],[.52,1.07,row+.23],.079,steel)
      }
    }
  })
  for(let i=0;i<count;i++){
    const car=i===0?body:body.clone()
    car.name='suzuka-coaster-car'
    car.matrixAutoUpdate=false
    park.add(car);cars.push(car)
  }
  const frame=makeFrame(curve),length=curve.getLength(),pitch=2.34,axle=.67
  // Preserve one timetable in both detail levels, even when only the two
  // lead carriages are drawn. Spacing stays fixed along the arc at all speeds.
  const motion=coasterMotion(curve,4,pitch)
  const rear=new Vector3(),front=new Vector3(),right=new Vector3(),up=new Vector3(),forward=new Vector3()
  return time=>{
    const lead=motion.distance(time)
    for(let i=0;i<cars.length;i++){
      const center=lead-i*pitch
      frame.sample((center-axle)/length)
      rear.copy(frame.p).addScaledVector(frame.up,.19)
      right.copy(frame.right)
      frame.sample((center+axle)/length)
      front.copy(frame.p).addScaledVector(frame.up,.19)
      forward.subVectors(front,rear).normalize()
      right.add(frame.right)
      up.crossVectors(forward,right).normalize()
      right.crossVectors(up,forward)
      rear.lerp(front,.5).addScaledVector(up,-.185)
      cars[i].matrix.makeBasis(right,up,forward).setPosition(rear)
      cars[i].matrixWorldNeedsUpdate=true
    }
  }
}
