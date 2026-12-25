import * as T from 'three'

// Timing lines use bacinger/f1-circuits (circuits.LICENSE). Coordinates are
// lat/lon, the heading is clockwise from north. Singapore runs in the reverse
// direction from the first segment of that file. See urban-skyline-notes.md.
const sites={
  AZ:[40.372688,49.853247,66.797,[
    ['baku-tv',40.35139,49.82333,0x97a8b9],
    ['port-baku',40.3756,49.8600,0x6e8da5]
  ]],
  SG:[1.291728,103.864144,352.542,[
    ['uob',1.28555,103.84972,0x7295a6],
    ['financial-centre',1.2791,103.8545,0x587f92]
  ]],
  SA:[21.631053,39.105076,341.113,[['jawhara',21.577833,39.110167,0x9dabb0]]],
  BH:[26.031766,50.510539,1.596,[['exhibition',26.031,50.498,0xc1b39f]]],
  QA:[25.489077,51.449681,331.353,[['katara',25.389333,51.531472,0x899ca3]]],
  AE:[24.46997,54.605463,82.281,[
    ['aldar',24.44111,54.57528,0x5c8898],
    ['yas-roof',24.4838,54.6070,0xb74f44]
  ]],
  US2:[25.959092,-80.237371,121.981,[['guitar',26.051318,-80.210034,0x6688a6]]],
  US3:[36.109904,-115.161202,41.641,[['strat',36.147386,-115.155389,0xb3ada5]]],
  ES2:[40.465178,-3.616887,260.016,[['cuatro-torres',40.47778,-3.68778,0x76909d]]],
  CN:[31.336835,121.21838,255.921,[['jiading',31.330841,121.254044,0x8e9eab]]]
}

// A district has one indexed mesh. Every silhouette, including the antennae,
// stays in the first range. Only glazing, mullions and trim are optional.
const square=[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]]
function polygon(sides){
  return Array.from({length:sides},(_,i)=>[.5*Math.cos(i*2*Math.PI/sides),.5*Math.sin(i*2*Math.PI/sides)])
}
const octagon=polygon(8),round=polygon(16),triangle=polygon(3)

function district(kind,tint,distance,horizon,sun,detail){
  const positions=[],colors=[],body=[],trim=[]
  const air=.74*Math.exp(-distance/12100),base=new T.Color(tint)
  const rim=base.clone().lerp(new T.Color(0xf1e9dc),.58)
  const glass=base.clone().multiplyScalar(.56)
  const cool=base.clone().lerp(new T.Color(0x527d93),.48)
  const palette=[base,glass,rim,cool]
  const tintAt=new T.Color()
  function vertex([x,y,z],color,light){
    positions.push(x,y,z)
    const contrast=air*(.37+.63*T.MathUtils.smoothstep(y,-15,100))
    tintAt.copy(color).multiplyScalar(light).lerp(horizon,1-contrast)
    colors.push(tintAt.r,tintAt.g,tintAt.b)
  }
  // Each section is [height, span X, span Z, shift X, shift Z]. The normal
  // of each side is retained as a separate colour discontinuity at corners.
  function loft(x,z,sections,color=base,outline=square,fine=false){
    if(fine&&!detail)return
    const indices=fine?trim:body
    let previous
    for(const [y,w,d=w,dx=0,dz=0] of sections){
      const ring=outline.map(([u,v])=>[x+dx+u*w,y,z+dz+v*d])
      if(previous)for(let i=0;i<ring.length;i++){
        const next=(i+1)%ring.length,a=previous[i],b=previous[next],c=ring[i],e=ring[next]
        const nx=b[2]-a[2],nz=a[0]-b[0],span=Math.hypot(nx,nz)||1
        const light=.75+.38*Math.max(0,(nx*sun.x+nz*sun.z)/span)
        const first=positions.length/3
        for(const point of [a,c,e,b])vertex(point,color,light)
        indices.push(first,first+1,first+2,first,first+2,first+3)
      }
      previous=ring
    }
    const first=positions.length/3
    for(const point of previous)vertex(point,color,1.17)
    for(let i=2;i<previous.length;i++)indices.push(first,first+i,first+i-1)
  }
  const slab=(x,z,y,w,h,d,color=base,outline=square,fine=false)=>loft(x,z,[[y,w,d],[y+h,w,d]],color,outline,fine)
  function tower(x,z,w,h,d,color=base,outline=square){
    slab(x,z,-24,w,h+24,d,color,outline)
    slab(x,z,h,w*.76,Math.min(6,.042*h),d*.76,glass,outline)
    if(detail){
      for(let level=h-6;level>14;level-=14)slab(x,z,level,w+1.1,1.8,d+1.1,glass,outline,true)
      slab(x,z,h-2,w+1.6,2.4,d+1.6,rim,outline,true)
    }
  }
  function neighbours(lots){
    for(const [i,[x,h,w,z]] of lots.entries())tower(x,z,w,h,w*.79,palette[i%4],i%5===2?octagon:square)
  }
  switch(kind){
    case 'baku-tv':
      loft(0,0,[[-32,39],[104,18],[202,13],[243,8]],rim,round)
      loft(0,0,[[158,17],[166,35],[181,35],[190,14]],glass,round)
      for(const level of [166,176,181])slab(0,0,level,37,2,37,rim,round,true)
      loft(0,0,[[239,7],[274,4],[310,1.6]],glass,octagon)
      for(const level of [251,267,283])slab(0,0,level,6,6,6,rim,octagon,true)
      neighbours([[-120,53,38,-30],[-67,67,32,0],[87,51,38,-26]])
      break
    case 'port-baku':
      tower(-41,0,76,163,61,cool,triangle)
      tower(33,-20,47,116,49,base)
      slab(-35,-2,0,162,22,78,rim)
      neighbours([[-144,56,38,-55],[-98,78,36,-7],[101,66,35,12],[151,85,32,-18]])
      break
    case 'uob':
      for(const [x,z,h] of [[-42,0,280],[42,31,162]]){
        loft(x,z,[[-26,62],[h*.53,62],[h*.55,55],[h*.76,55],[h*.78,47],[h*.96,47],[h,32]],base,octagon)
        for(const [fraction,w] of [[.52,64],[.75,57],[.95,49]])slab(x,z,h*fraction,w,3.5,w,rim,octagon,true)
        for(const sign of [-1,1])slab(x+sign*23,z+11,8,3,h*.73,9,rim,square,true)
      }
      neighbours([[-262,148,54,-65],[-200,102,45,19],[-136,214,51,-24],[-82,82,36,56],[104,173,41,-52],[155,195,43,22],[223,117,59,-65]])
      break
    case 'financial-centre':
      for(const [i,h] of [192,239,245,222,227].entries()){
        const x=(i-2)*66,z=[-28,26,-40,12,-48][i]
        tower(x,z,53,h-6,46,i%2?cool:base)
        for(const side of [-1,1])slab(x+side*25,z+23,10,2.5,h-10,3,rim,square,true)
      }
      neighbours([[-241,124,45,-26],[-191,136,46,62],[205,165,54,37],[278,108,67,-40]])
      break
    case 'jawhara':
      loft(0,0,[[-24,71,43],[148,64,39],[177,56,38,4],[187,18,36,20]],cool)
      for(const side of [-1,1])loft(0,0,[[0,7,51,side*32],[171,6,44,side*28]],rim)
      for(let level=20;level<154;level+=12)slab(0,22,level,60,2,3,rim,square,true)
      neighbours([[-288,83,58,0],[-203,116,54,-90],[-115,132,62,40],[96,105,49,-23],[196,165,62,-30],[277,94,53,-12]])
      break
    case 'exhibition':
      for(let i=0;i<10;i++){
        const x=(i-4.5)*59
        slab(x,0,-25,58,39,158,base)
        loft(x,0,[[14,58,162],[19,52,162],[24,20,162,-12]],rim)
        slab(x,82,10,48,4,3,glass,square,true)
        slab(x+27,81,-3,4,21,8,rim,square,true)
      }
      slab(0,88,-14,117,35,39,glass)
      loft(0,90,[[21,144,52],[27,126,48],[31,52,42]],rim)
      break
    case 'katara':
      for(const sign of [-1,1]){
        const arc=[[0,98,58,48],[37,92,56,78],[79,74,53,105],[129,56,45,125],[175,35,33,137],[211,5,14,141]]
        loft(0,0,arc.map(([y,w,d,x])=>[y,w,d,x*sign]),cool,octagon)
        loft(0,0,arc.map(([y,w,d,x])=>[y,5,d*.48,(x-w*.45)*sign,d*.08]),rim,octagon,true)
      }
      slab(0,0,-25,270,46,83,rim)
      neighbours([[-511,150,68,-130],[-352,184,66,12],[-242,117,61,-42],[251,142,72,-32],[385,208,77,-95],[517,177,83,-40]])
      break
    case 'aldar':{
      const arc=[]
      for(let i=0;i<=16;i++){
        const angle=i*Math.PI/16
        arc.push([53-57*Math.cos(angle),4+113*Math.sin(angle),22+14*Math.sin(angle)])
      }
      loft(0,0,arc,cool)
      for(const side of [-1,1])loft(0,0,arc.map(([y,w,d])=>[y,3.7,d+2,side*w*.5]),rim,square,true)
      for(const [y,w,d] of arc.slice(1,-1))slab(0,d*.5,y,w*.88,1,1.3,base,square,true)
      neighbours([[-251,45,73,37],[-144,58,66,0],[139,67,78,-22],[238,55,57,-11]])
      break
    }
    case 'yas-roof':
      slab(0,0,-26,331,42,168,glass)
      loft(0,0,[[15,427,288],[26,273,226],[45,72,77]],base,triangle)
      loft(0,0,[[15,362,242],[24,254,161],[37,100,85]],base,octagon)
      for(const side of [-1,1])slab(side*135,59,0,6,19,6,rim,square,true)
      break
    case 'guitar':{
      const curve=[[-26,123],[16,151],[42,158],[66,129],[78,100],[96,112],[113,119],[129,79],[137,20]]
      loft(0,0,curve.map(([y,w])=>[y,w,42]),cool)
      for(const side of [-1,1])loft(0,0,curve.map(([y,w])=>[y,5,44,side*w/2]),rim)
      for(let line=0;line<6;line++)slab(line*4-10,22,15,1.5,118,3,rim,square,true)
      neighbours([[-203,43,106,-20],[206,54,124,-50]])
      break
    }
    case 'strat':
      for(const side of [-1,1])loft(0,0,[[-25,15,22,side*25],[177,9,17,side*8],[253,8,14,side*7]],rim)
      slab(0,0,-22,17,290,17,base,octagon)
      loft(0,0,[[244,21],[255,48],[271,51],[286,34],[293,14]],glass,round)
      for(const y of [256,263,270])slab(0,0,y,53,2.3,53,rim,round,true)
      loft(0,0,[[289,10],[313,7],[350.2,2.2]],rim,octagon)
      neighbours([[-322,144,112,16],[-173,93,114,-88],[-86,76,47,-72],[126,87,164,-41],[295,132,76,38]])
      break
    case 'cuatro-torres':
      tower(-236,-27,51,218,52,cool)
      loft(-113,24,[[-25,63,55],[197,58,54],[236,49,41,2],[249,5,35,24]],base)
      tower(0,-47,66,230,60,glass,round)
      slab(136,0,-25,49,260,48,cool)
      for(const side of [-1,1])slab(136+side*29,0,-25,10,272,52,rim)
      slab(136,0,238,67,10,52,rim)
      for(const level of [82,157,232])slab(136,0,level,49,5,53,glass,square,true)
      tower(242,24,49,175,49,glass)
      break
    case 'jiading':
      neighbours([[-526,91,54,-38],[-449,139,42,-30],[-380,139,42,-25],[-305,131,46,-15],[-201,82,56,42],[-123,96,60,51],[-44,174,64,-102],[53,161,63,-98],[168,104,49,8],[240,99,49,14],[312,105,49,17],[406,132,58,-92],[491,115,61,-71]])
      slab(0,52,-24,327,45,27,rim)
      slab(0,60,12,308,6,19,glass,square,true)
      break
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setIndex(body.concat(trim))
  geometry.computeBoundingSphere()
  return {geometry,coarse:body.length,total:body.length+trim.length}
}

// The local equirectangular frame is sufficient over these site distances.
// Enforce a clear plane outside the entire course, not just at the start line.
// This also protects tracks whose authored corners differ from the map trace.
function location(path,lat,lon,heading,north,east){
  const start=path.get(0),rad=Math.PI/180
  const dx=(east-lon)*Math.cos((lat+north)*rad*.5),dy=north-lat
  const distance=Math.hypot(dx,dy)*rad*6371000
  // The geographic heading follows the timing line, while world yaw starts
  // at -Z. Shanghai's grid points along +X, a quarter turn from that axis.
  const bearing=Math.atan2(dx,dy)-heading*rad+(start.yaw??0)
  const x=Math.sin(bearing),z=-Math.cos(bearing)
  let outer=0
  for(const point of path.points)outer=Math.max(outer,(point.x-start.x)*x+(point.z-start.z)*z)
  const reach=Math.max(distance,outer+570)
  return {x:start.x+x*reach,z:start.z+z*reach,y:start.y-distance*distance/12742000,bearing,distance,reach}
}

export function installUrbanSkyline(scene,path,settings){
  const site=sites[path.track.id]
  if(!site||settings.wet)return ()=>{}
  const [lat,lon,heading,buildings]=site
  const root=new T.Group(),detail=settings.quality>.8
  root.name='urban-skyline-'+path.track.id
  root.userData.approximate=true
  root.userData.origin=[lat,lon,heading]
  // The road uses dense exponential fog. The skyline instead has baked aerial
  // perspective based on the original distance, like the far terrain layers.
  const material=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false,fog:false})
  const light=scene.userData.sunOffset?.clone()??new T.Vector3(75,51,-31)
  const horizon=scene.fog?.color??new T.Color(0xbcd0dd)
  const records=buildings.map(([kind,north,east,tint])=>{
    const anchor=location(path,lat,lon,heading,north,east)
    const sun=light.clone().normalize().applyAxisAngle(new T.Vector3(0,1,0),anchor.bearing)
    const data=district(kind,tint,anchor.distance,horizon,sun,detail&&anchor.distance<5100)
    const mesh=new T.Mesh(data.geometry,material)
    mesh.name='urban-'+kind
    mesh.userData.reference=[north,east]
    mesh.userData.siteDistance=anchor.distance
    mesh.userData.anchorDistance=anchor.reach
    mesh.rotation.y=-anchor.bearing
    root.add(mesh)
    return {...data,anchor,mesh,fine:detail}
  })
  scene.add(root)
  const previousUpdate=scene.userData.update,previousDispose=scene.userData.dispose
  let released=false
  function place(sim){
    if(released||!Number.isFinite(sim?.x)||!Number.isFinite(sim?.z))return
    const {x,z}=sim,y=Number.isFinite(sim.y)?sim.y:0
    for(const record of records){
      const {anchor,mesh,geometry,coarse,total}=record
      const dx=anchor.x-x,dz=anchor.z-z,range=Math.hypot(dx,dz)
      // Maintain angular size and true parallax while fitting the 2,600 m
      // camera far plane. The first derivative stays continuous at 900 m.
      const scale=range<=900?1:(900+350*(1-Math.exp((900-range)/350)))/range
      mesh.position.set(x+dx*scale,y+(anchor.y-y)*scale,z+dz*scale)
      mesh.scale.setScalar(scale)
      if(total!==coarse){
        record.fine=range<(record.fine?3150:2830)
        geometry.setDrawRange(0,record.fine?total:coarse)
      }
    }
  }
  place(path.get(0))
  function update(sim){previousUpdate?.(sim);place(sim)}
  function release(){
    if(released)return
    released=true
    root.removeFromParent()
    for(const {geometry} of records)geometry.dispose()
    material.dispose()
    if(scene.userData.update===update)scene.userData.update=previousUpdate
    if(scene.userData.dispose===dispose)scene.userData.dispose=previousDispose
  }
  function dispose(){release();previousDispose?.()}
  scene.userData.update=update
  scene.userData.dispose=dispose
  return release
}
