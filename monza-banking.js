import * as T from 'three'

// The operator's historical account gives the nominal radius and the maximum
// *grade* at the rim. The preserved bridge, span and transitions use local fits.
const half=6.99,topAngle=Math.atan(.8),bridgeAngle=.046,jointAngle=.257
const bay=5.8,spans=18,blendLength=bay*12,fallLength=bay*spans
const sides=[-1,1]
export const serraglio={station:3027,turn:.19,radius:320,joint:34.8,end:34.8+fallLength}

// Positive 'along' is the high/outside edge, hence a negative centreline
// deflection. Across is measured on the surface, not its horizontal projection.
export function bankingPoint(span,side,distance,across,lift=0){
  const {joint,radius}=serraglio,angle=distance/radius
  const near=T.MathUtils.smoothstep(distance,0,joint)
  const blend=T.MathUtils.smoothstep(distance-joint,0,blendLength)
  const inside=bridgeAngle+(jointAngle-bridgeAngle)*(near-blend)
  const outside=bridgeAngle+(jointAngle-bridgeAngle)*near+(topAngle-jointAngle)*blend
  // Integrate a linearly changing tangent angle over the cross section. This
  // keeps the slab length constant while the outer edge rolls up to 80 percent.
  const mean=(inside+outside)/2,delta=(outside-inside)*across/(4*half)
  const chord=across*(Math.abs(delta)<1e-8?1:Math.sin(delta)/delta)
  const reach=radius+chord*Math.cos(mean+delta)
  const rise=7.18+.3*near-1.92*T.MathUtils.smoothstep(distance-joint,0,fallLength)
  return [side*(span+.17+reach*Math.sin(angle)),rise+chord*Math.sin(mean+delta)+lift,reach*Math.cos(angle)-radius]
}

// Reserve oriented strips before either the roadside trees or distant groves
// are placed. A single axis-aligned exclusion would erase much of the park.
export function reserveMonzaBanking(path,clearance){
  const {station,turn,end}=serraglio,point=path.get(Math.round(station/path.step))
  const span=(point.width??path.track.width)+5.52+2.65
  const frame=new T.Matrix4().makeRotationY(turn-point.yaw).setPosition(point.x,point.y,point.z)
  const pointAt=(side,distance)=>{
    const [east,up,along]=bankingPoint(span,side,distance,0)
    return new T.Vector3(east,up,-along).applyMatrix4(frame)
  }
  for(const side of sides){
    let first=pointAt(side,0)
    for(let row=1;row<=12;row++){
      const next=pointAt(side,end*row/12),dx=next.x-first.x,dz=next.z-first.z
      const length=Math.hypot(dx,dz),rx=dz/length,rz=-dx/length,depth=16.6
      const x=(first.x+next.x)/2-rx*(4+depth/2),z=(first.z+next.z)/2-rz*(4+depth/2)
      clearance.reserve({x,z,width:0,rx,rz},1,length/2+.39,depth)
      first=next
    }
  }
}

// Shared strip vertices keep the hard parapet corners, curved driving surface
// and soffit smooth in both renderers, with no second material or extra atlas.
function bankSurface(frame,span,detail){
  const positions=[],colors=[],indices=[],uv=[],point=new T.Vector3(),color=new T.Color()
  const divisions=detail?12:6,steps=detail?spans*3:spans
  const road=Array.from({length:divisions+1},(_,n)=>-half+2*half*n/divisions)
  const skin=road.map((across,n)=>[across,.465,n/divisions])
  const soffit=road.map((across,n)=>[across,-.465,n/divisions]).reverse()
  const strips=[
    [[[-7.25,-.465,0],[-7.25,1.34,1]],0xb7afa0],
    [[[-7.25,1.34,0],[-half,1.34,1]],0x827f72],
    [[[-half,1.34,1],[-half,.465,0]],0x9c9585],
    [skin,0xa39d8d],
    [[[half,.465,0],[half,1.34,1]],0x9c9585],
    [[[half,1.34,0],[7.25,1.34,1]],0x827f72],
    [[[7.25,1.34,1],[7.25,-.465,0]],0xb7afa0],
    [[[7.25,-.465,1],...soffit,[-7.25,-.465,0]],0x918d80]
  ]
  const append=(side,distance,across,lift,u,v,tone,shade=1)=>{
    const [east,up,along]=bankingPoint(span,side,distance,across,lift)
    point.set(east,up,-along).applyMatrix4(frame)
    positions.push(point.x,point.y,point.z)
    color.set(tone).multiplyScalar(shade)
    colors.push(color.r,color.g,color.b)
    if(detail)uv.push(u,v)
  }
  function connect(index,width,side){
    const a=index-width-1,b=index-width,c=index,d=index-1
    if(side<0)indices.push(a,b,c,c,d,a)
    else indices.push(a,c,b,c,a,d)
  }
  for(const side of sides){
    for(const [profile,tone] of strips)for(let row=0;row<=steps;row++){
      const distance=serraglio.joint+fallLength*row/steps
      for(const [index,[across,lift,v]] of profile.entries()){
        const shade=profile===skin?1-.19*Math.abs(across/half)**8:1
        append(side,distance,across,lift,distance/(bay*4),v,tone,shade)
        if(row&&index)connect(positions.length/3-1,profile.length,side)
      }
    }
    // Close the far cut with strips matching the curved underside one for one.
    for(const [row,across] of [-7.25,...road,7.25].entries()){
      const height=Math.abs(across)>half?1.34:.465
      append(side,serraglio.end,across,-.465,row/8,0,0x8d897e)
      append(side,serraglio.end,across,height,row/8,1,0x8d897e)
      if(row)connect(positions.length/3-1,2,side)
    }
    for(const edge of sides){
      const across=edge*half,end=edge*7.25,start=positions.length/3
      append(side,serraglio.end,across,.465,0,0,0x8d897e)
      append(side,serraglio.end,across,1.34,0,1,0x8d897e)
      append(side,serraglio.end,end,1.34,1,1,0x8d897e)
      if(side*edge<0)indices.push(start,start+1,start+2)
      else indices.push(start,start+2,start+1)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Uint16BufferAttribute(colors.map(value=>Math.round(value*65535)),3,true))
  if(detail)geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices);geometry.computeVertexNormals()
  return geometry
}

// The lower face of the nine inherited girders is at 6.135 m. Their support
// ledge ends at 5.915 m. A layered plate fits this gap on either abutment.
function bridgeBearings(span,box,beam){
  for(const side of sides){
    const seat=side*(span-1.217),wall=side*(span-.993)
    for(let girder=-4;girder<=4;girder++){
      const along=girder*1.66
      box(seat,5.937,along,.49,.057,.911,0x68665e)
      box(seat,6.024,along,.364,.132,.571,0x383b38)
      box(seat,6.114,along,.465,.057,.778,0x7f7b6f)
      for(const end of sides){
        box(seat-side*.149,5.984,along+end*.357,.071,.062,.071,0x4d514c)
        box(seat-side*.19,6.027,along+end*.25,.043,.173,.036,0x91897b)
      }
      if(girder%3)continue
      // These three unobstructed parts of the wall show the old shuttering
      // seams, tie pockets, and small ferric deposits below the steel plates.
      for(let course=0;course<5;course++){
        const y=.758+.948*course
        box(wall,y,along,.023,.023,2.977,0x706d61)
        for(const end of sides){
          const shift=along+end*.91
          box(wall,y+.309,shift,.029,.072,.071,0x68675b)
          if((course+girder+end)%3)continue
          const length=.153+.109*Math.sin((course+1)*(shift+13))**2
          beam([wall,y+.296,shift],[wall,y+.296-length,shift+.025],.021,0x7d624a,.036)
        }
      }
    }
  }
}

// The two extensions share one surface draw and a single instanced hardware
// draw. The terrain pass rewrites only the leading foundation instances.
export function addMonzaBanking(scene,frame,span,detail,material,{box,beam,flush,refit}){
  const plate=new T.Mesh(bankSurface(frame,span,detail),material)
  plate.name='serraglio-oval';plate.castShadow=detail;plate.receiveShadow=true
  scene.add(plate)
  const local=frame.clone(),origin=new T.Vector3().setFromMatrixPosition(local)
  const at=(side,row,across,lift)=>bankingPoint(span,side,serraglio.joint+row*bay,across,lift)
  const concrete=0x999788,rust=0x714a34
  function foundations(surface){
    const foot=new T.Vector3()
    for(const side of sides)for(let row=1;row<=spans;row++)for(const edge of sides){
      const [east,,along]=at(side,row,edge*4.2)
      let low=Infinity,high=-Infinity
      if(surface){
        for(const x of [-.71,0,.71])for(const z of [-.75,0,.75]){
          foot.set(east+x,0,-along+z).applyMatrix4(local)
          const ground=surface(foot.x,foot.z)-foot.y
          low=Math.min(low,ground);high=Math.max(high,ground)
        }
      }else{low=-3.8;high=-.38}
      const base=low-.42,level=high+.29
      box(east,(base+level)/2,along,1.42,level-base,1.5,0x8b887b)
      box(east,level-.045,along,1.47,.152,1.551,0xa09e90)
      const top=at(side,row,edge*6.43,-.477),bottom=[east,level-.049,along]
      beam(top,bottom,.739,concrete)
      if(detail){
        const fork=top.map((value,index)=>value*.29+bottom[index]*.71)
        beam(fork,at(side,row,edge*1.18,-.537),.473,0x8d8b7f)
      }
    }
  }
  foundations()
  for(const side of sides)for(let row=1;row<=spans;row++){
    for(let strip=-3;strip<3;strip++){
      beam(at(side,row,strip*2.33,-.612),at(side,row,(strip+1)*2.33,-.612),.403,0x8b8879,.397)
    }
    for(const edge of sides){
      const post=(shift,lift)=>at(side,shift,edge*7.12,1.34+lift)
      const intervals=detail?3:2
      for(let interval=0;interval<intervals;interval++){
        const start=row-1+interval/intervals,end=row-1+(interval+1)/intervals
        const a=side===1?start:end,b=side===1?end:start
        beam(post(a,.046),post(b,.046),.14,0x817e75,.482)
        beam(post(a,1.322),post(b,1.322),.058,rust,.05)
        box(...post(end,.702),.068,1.35,.068,rust)
      }
    }
  }
  const silhouette=flush()
  silhouette.name='serraglio-oval-piers'
  if(detail){
    for(const side of sides)for(let row=1;row<=spans;row++){
      for(const edge of sides){
        const post=(shift,lift)=>at(side,shift,edge*7.12,1.34+lift)
        const a=side===1?row-1:row,b=side===1?row:row-1
        for(const lift of [.482,.872])beam(post(a,lift),post(b,lift),.058,rust,.05)
        beam(post(row,.815),post(row-1/3,.144),.036,0x5d4232)
        const joint=edge*7.267
        beam(at(side,row,joint,-.452),at(side,row,joint,1.323),.042,0x716f65)
        for(const level of [.39,1.087])box(...at(side,row,joint,level),.092,.091,.094,0x666358)
      }
      // Cast ribs follow each segment of the curved crossfall. Narrow
      // expansion joints sit on top of the road, clear of the parapets.
      for(let strip=-6;strip<6;strip++){
        beam(at(side,row,strip*1.165,.472),at(side,row,(strip+1)*1.165,.472),.032,0x716c61)
      }
    }
    bridgeBearings(span,box,beam)
    const trim=flush()
    trim.name='serraglio-oval-joints';trim.castShadow=false
    const update=scene.userData.update
    scene.userData.update=sim=>{
      update?.(sim)
      const range=(sim.x-origin.x)**2+(sim.z-origin.z)**2
      if(range<214**2)trim.visible=true
      else if(range>234**2)trim.visible=false
    }
  }
  return surface=>{
    foundations(surface)
    refit(silhouette)
    silhouette.instanceMatrix.needsUpdate=true
    silhouette.computeBoundingSphere()
  }
}
