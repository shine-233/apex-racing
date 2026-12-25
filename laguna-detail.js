import {MeshStandardMaterial} from 'three'
import {detachedStructure,reserveFootprint} from './circuit-structures.js'
import {standingFan,finishCrowd,updateCrowd} from './laguna-spectators.js'
import {splitRail} from './laguna-split-rail.js'
import {buildHillsideAccess,corkscrewAccess,inHillsideAccess} from './laguna-hillside-access.js'
import {approachYaw,broadcastCamera} from './laguna-broadcast.js'
import {makeBroadcastPan,attachBroadcastPan} from './laguna-camera-tracking.js'
import {bindWindsock,buildLagunaSleeve} from './race-windsock.js'

const steel=0x81898a,cream=0xe4dfcd,ink=0x24323a,red=0xb93329,stone=0xada493
const shirts=[0x313e48,0x15508a,0xebede6,0xdeaf3e,0xc63c28,0x799592]

// Coordinate frame of the outside of the retaining wall, including the
// highly asymmetric gravel traps at 8 and 8A. The horizontal run is used
// for the centreline; interpolating a banked point's y would float the posts.
function edge(path,station,side,setback){
  const phase=station/path.step,i=Math.floor(phase),f=phase-i
  const a=path.get(i),b=path.get(i+1)
  const outer=p=>side*(p.width+5.52-(side<0?p.railInsetLeft:p.railInsetRight)+setback)
  const u=outer(a),v=outer(b)
  const x=(a.x+a.rx*u)*(1-f)+(b.x+b.rx*v)*f,z=(a.z+a.rz*u)*(1-f)+(b.z+b.rz*v)*f
  return {x,z,yaw:-Math.atan2(a.rz*(1-f)+b.rz*f,a.rx*(1-f)+b.rx*f)}
}

// Open-sided observation deck with a four-post fabric shade, camera and steps.
function cameraDeck({box,beam,face,detail,vertexCount},side,ground,roof,angle,mast){
  let level=-Infinity
  for(const x of [-1.47,1.47])for(const z of [-1.72,1.72])level=Math.max(level,ground(x,z))
  level+=2.5
  for(const x of [-1.47,1.47])for(const z of [-1.72,1.72]){
    const base=ground(x,z)
    box(x,base+.02,z,.46,.36,.46,stone)
    beam([x,base,z],[x,level+2.38,z],.11,steel)
    beam([x,base+.25,z],[x,level-.12,-z],.075,steel)
    beam([x,base+.25,z],[-x,level-.12,z],.075,steel)
  }
  box(0,level-.13,0,3.24,.26,3.75,ink)
  for(const s of [-1,1]){
    if(s===side){
      box(s*1.5,level+.9,.39,.07,.07,2.70,steel)
      beam([s*1.5,level,-.96],[s*1.5,level+.9,-.96],.066,steel)
      // A threshold closes the small gap between the platform and the last tread.
      box(s*1.594,level-.07,-1.395,.16,.14,.85,steel)
    }else box(s*1.5,level+.9,0,.07,.07,3.48,steel)
    box(0,level+.9,s*1.73,3.04,.07,.07,steel)
    box(0,level+.43,s*1.73,3.04,.77,.054,cream)
    box(0,level+.22,s*1.77,3.04,.15,.043,red)
  }
  const corners=[[-1.89,level+2.39,2.18],[1.89,level+2.39,2.18],[1.89,level+2.39,-2.18],[-1.89,level+2.39,-2.18]]
  for(let i=0;i<4;i++){
    const a=corners[i],b=corners[(i+1)%4],tip=[0,level+3.31,0]
    face([a,b,tip],roof);face([b,a,tip],cream)
    beam(a,b,.17,roof)
    if(detail)beam(a,tip,.04,cream)
  }
  const x=side*2.13,half=.57,entry=1.87,join=-.97,end=-1.82
  const base=Math.max(...[-half,0,half].flatMap(dx=>[entry,entry+.49].map(z=>ground(x+dx,z))))+.08
  const height=level-base,run=entry-join,steps=Math.max(8,Math.ceil(height/.205)),pitch=run/steps
  let pit=base
  for(const dx of [-half,half])for(const z of [entry,entry+.49])pit=Math.min(pit,ground(x+dx,z))
  box(x,(base+pit-.14)*.5,entry+.245,2*half,base-pit+.14,.55,stone)
  box(x,level-.09,(join+end)*.5,2*half,.18,join-end,steel)
  const heel=x+side*(half-.06)
  for(const z of [join-.10,end+.10]){
    const y=ground(heel,z)
    box(heel,y-.04,z,.32,.26,.32,stone)
    beam([heel,y,z],[heel,level-.085,z],.10,steel)
  }
  for(const dx of [-half+.055,half-.055]){
    const u=x+dx,y=p=>base+height*p
    beam([u,base-.08,entry],[u,level-.08,join],.13,steel)
    beam([u,base+1,entry],[u,level+1,join],.071,steel)
    if(detail)beam([u,base+.53,entry],[u,level+.53,join],.045,steel)
    for(let i=0;i<=steps;i+=Math.max(1,Math.floor(steps/4))){
      const t=i/steps,z=entry-run*t
      beam([u,y(t)-.09,z],[u,y(t)+1,z],.066,steel)
    }
  }
  for(let i=0;i<steps;i++){
    const y=base+height*(i+1)/steps,z=entry-pitch*(i+.5)
    box(x,y-.045,z,2*half,.09,pitch+.008,steel)
    if(detail)box(x,y+.008,z+pitch*.5-.034,2*half-.15,.016,.044,cream)
  }
  for(const u of [x-half+.055,x+half-.055])beam([u,level-.1,join],[u,level+1,join],.066,steel)
  // The deck-side guard stops here so that the landing turns onto the deck.
  for(const z of [join,end+.04])beam([heel,level,z],[heel,level+1,z],.066,steel)
  beam([heel,level+1,join],[heel,level+1,end+.04],.071,steel)
  beam([side*1.5,level+1,end+.04],[heel,level+1,end+.04],.071,steel)
  if(detail){
    beam([heel,level+.53,join],[heel,level+.53,end+.04],.045,steel)
    beam([side*1.5,level+.53,end+.04],[heel,level+.53,end+.04],.045,steel)
  }
  if(mast){
    mast.h=level+5.92
    beam([mast.x,level+2.37,mast.z],[mast.x,mast.h+.052,mast.z],.071,steel,true)
    beam([mast.x,mast.h-.09,mast.z],[mast.x,mast.h+.09,mast.z],.117,ink,true)
  }
  return broadcastCamera({box,beam,face,detail},-side*.8,level,angle,detail&&vertexCount)
}

// Split-rail spectator fence banks. Posts grow from the actual triangulated
// hillside, while spectators stand behind it in loose groups, facing the road.
function hillside(kit,path,origin,ground,start,end,side,setback,access){
  const {detail,face}=kit
  const near=detail?[]:null
  const c=Math.cos(origin.yaw),s=Math.sin(origin.yaw)
  const local=p=>{
    const dx=p.x-origin.x,dz=p.z-origin.z
    return [c*dx-s*dz,s*dx+c*dz]
  }
  const aisle=access?.map(local)
  const at=(station,extra=0)=>{
    const [x,z]=local(edge(path,station,side,setback+extra))
    return [x,ground(x,z),z]
  }
  let seed=start*7
  const stations=[]
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const n=Math.ceil((end-start)/2.7)
  for(let i=0;i<=n;i++){
    const d=start+(end-start)*i/n
    stations.push(at(d))
    if(i===n||random()<.29)continue
    const crowd=2+Math.floor(3*random())
    for(let j=0;j<crowd;j++){
      const station=d+.81*(j%2),extra=.84+Math.floor(j/2)*.99+random()*.19
      const height=1.45+.38*random(),coat=shirts[Math.floor(random()*shirts.length)]
      if(!detail&&j>0)continue
      const [u,,w]=at(station,extra)
      // Skip after drawing the random pose so the rest of the bank is unchanged.
      if(aisle&&inHillsideAccess(u,w,...aisle))continue
      const turn=origin.yaw-edge(path,station,side,setback).yaw
      standingFan(face,near,ground,u,w,-side*Math.cos(turn),-side*Math.sin(turn),height,coat,seed)
    }
  }
  splitRail(kit,stations,side,ground)
  if(aisle)buildHillsideAccess(kit,aisle[0],aisle[1],ground,near)
  return near?finishCrowd(face,near):0
}

export function addLagunaDetails(scene,path,settings={}){
  if(path.track.id!=='US9'||scene.userData.lagunaDetails)return
  scene.userData.lagunaDetails=true
  const detail=settings.quality>.8
  const material=new MeshStandardMaterial({vertexColors:true,roughness:settings.wet?.53:.83,metalness:.05})
  const sites=[]
  for(const [name,station,side,setback,color] of [
    ['andretti',535,1,7.4,cream],['turn-six',1911,-1,7.4,0x314967],
    ['corkscrew-crest',2446,1,6.1,cream],['rainey',2805,1,8.7,red]
  ]){
    const origin=edge(path,station,side,setback)
    reserveFootprint(scene,origin.x,origin.z,origin.yaw,6.3,5.1)
    const angle=approachYaw(path,station,origin,side)
    const pan=detail?makeBroadcastPan(station,path.track.length,origin,-side*.8,angle):null
    const mast=name==='corkscrew-crest'||name==='turn-six'?{x:side*1.47,z:1.72}:null
    sites.push({name,origin,pan,mast,build:(kit,ground)=>cameraDeck(kit,side,ground,color,angle,mast)})
  }
  for(const [name,start,end,side,setback] of [
    ['rahal-hillside',2204,2287,-1,6.3],['summit-hillside',2342,2424,-1,6.8],
    ['corkscrew-hillside',2529,2581,-1,5.2],['rainey-hillside',2824,2874,1,6.5]
  ]){
    const origin=edge(path,(start+end)/2,side,setback)
    for(let d=start;d<end;d+=6){
      const p=edge(path,d,side,setback+1.12)
      reserveFootprint(scene,p.x,p.z,p.yaw,3.1,7.2)
    }
    let access
    if(name==='corkscrew-hillside'){
      const {station,exitStation,near,far,width}=corkscrewAccess
      const a=edge(path,station,side,setback+near),b=edge(path,exitStation,side,setback+far)
      access=[a,b]
      const dx=b.x-a.x,dz=b.z-a.z
      reserveFootprint(scene,(a.x+b.x)/2,(a.z+b.z)/2,Math.atan2(dx,dz),width,Math.hypot(dx,dz))
    }
    sites.push({name,origin,build:(kit,ground)=>hillside(kit,path,origin,ground,start,end,side,setback,access)})
  }
  const previous=scene.userData.fitWoodlandRoots
  scene.userData.fitWoodlandRoots=(surface,shade,water)=>{
    delete scene.userData.fitWoodlandRoots
    previous?.(surface,shade,water)
    const groups=[]
    for(const {name,origin:{x,z,yaw},build,pan,mast} of sites){
      const c=Math.cos(yaw),s=Math.sin(yaw),base=surface(x,z)
      const ground=(u,v)=>surface(x+c*u+s*v,z-s*u+c*v)-base
      let suffix
      const mesh=detachedStructure(detail,material,kit=>{suffix=build(kit,ground)})
      const follow=pan&&suffix?attachBroadcastPan(mesh,pan,suffix):null
      if(!pan&&suffix)mesh.userData.crowdDetailIndices=suffix
      mesh.name='laguna-'+name;mesh.position.set(x,base,z);mesh.rotation.y=yaw
      let sleeve,wind
      if(mast){
        let clothStart
        sleeve=detachedStructure(detail,material,kit=>{clothStart=buildLagunaSleeve(kit)})
        sleeve.name=mesh.name+'-windsock'
        sleeve.position.set(mast.x,mast.h,mast.z)
        sleeve.matrixAutoUpdate=false;sleeve.updateMatrix();mesh.add(sleeve)
        wind=bindWindsock(sleeve,{clothStart,mouth:.33,length:2.04,yaw,phase:x*.017,rate:detail?20:10,restorePractice:false})
        wind(null)
      }
      mesh.matrixAutoUpdate=false;mesh.updateMatrix();scene.add(mesh);groups.push({mesh,follow,sleeve,wind})
    }
    const update=scene.userData.update,range=(detail?670:400)**2
    scene.userData.update=sim=>{
      update?.(sim)
      if(!Number.isFinite(sim?.x)||!Number.isFinite(sim?.z))return
      for(const {mesh,follow,sleeve,wind} of groups){
        const distanceSquared=(sim.x-mesh.position.x)**2+(sim.z-mesh.position.z)**2
        mesh.visible=distanceSquared<range
        follow?.(sim,distanceSquared<192*192)
        if(sleeve){
          sleeve.visible=distanceSquared<350*350
          if(sleeve.visible)wind(sim,distanceSquared)
        }
        if(mesh.visible)updateCrowd(mesh,distanceSquared)
      }
    }
  }
}
