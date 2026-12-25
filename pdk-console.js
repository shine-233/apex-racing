import * as T from 'three'

// Coordinates are millimetres in the 992 media console. The HD surface
// overlays this offline mesh, so the offline crests finish inside that shell.
function turned(profile,teeth=0,depth=0){
  const segments=teeth?teeth*2:40
  const surface=new T.LatheGeometry(profile.map(([radius,height])=>new T.Vector2(radius*.001,height*.001)),segments)
  const {position}=surface.attributes
  if(teeth){
    for(let i=0;i<position.count;i++){
      const j=i%profile.length,peak=Math.floor(i/profile.length)%2
      if(!peak)continue
      const factor=1+depth/profile[j][0]
      position.setX(i,position.getX(i)*factor);position.setZ(i,position.getZ(i)*factor)
    }
    const flat=surface.toNonIndexed()
    flat.computeVertexNormals();surface.dispose()
    return flat.rotateX(Math.PI/2)
  }
  return surface.rotateX(Math.PI/2)
}
export function dialSurfaces(){
  // The lip, fluted band and centre rotate around the dashboard normal.
  return {
    mount:turned([[11.9,5.05],[11.9,8.4],[11.64,9.19],[10.42,9.63],[10.38,8.2]]),
    band:turned([[10.48,8.7],[10.9,10.68],[10.99,16.53],[10.56,17.5],[9.74,17.74]],30,.56),
    bead:turned([[10.19,16.89],[10.35,17.71],[10.09,18.28],[9.5,18.44],[9.09,18.21],[8.96,17.36]]),
    face:turned([[9.23,16.62],[9.19,17.92],[8.7,18.38],[6.26,18.6],[0,18.72]])
  }
}
export function mountConsoleControls(root,pad,add,black,anodized,alloy,trim=root,left=trim,right=trim){
  // A common surround helps identify the five switches as a single bank.
  pad(root,black,0,-.082,.006,.172,.019,.012,.0036)
  for(let i=-2;i<=2;i++){
    const x=.032*i
    pad(root,anodized,x,-.082,.012,.0296,.0147,.008,.002)
    pad(trim,alloy,x,-.07697,.0161,.0268,.0029,.0036,.00076).rotation.x=.28
    if(i===0)continue // Keep the hazard marking unobstructed.
    pad(trim,black,x,-.08314,.0156,.0265,.0082,.0034,.00094).rotation.x=.26
    for(let j=-1;j<=1;j++)pad(trim,anodized,x+j*.00245,-.08312,.0173,.00092,.0036,.00073,.00019).rotation.x=.26
  }
  for(const side of [-1,1]){
    const dial=side<0?left:right
    const x=.111*side,{mount,band,bead,face}=dialSurfaces()
    add(dial,mount,anodized,x,-.082,0)
    add(dial,band,black,x,-.082,0)
    add(dial,bead,alloy,x,-.082,0)
    add(dial,face,black,x,-.082,0)
    pad(dial,alloy,x,-.07665,.01861,.00108,.0039,.00058,.00018)
  }
}
// The two vents share one divider. Each grip sits on the middle vane,
// with shallow ribs on the protruding face and a recessed dark foot.
export function mountConsoleAir(root,pad,black,anodized,alloy,trim=root){
  const mid=-.113
  pad(root,black,0,mid,.007,.244,.042,.018,.005)
  pad(trim,anodized,0,mid,.016,.0094,.041,.008,.0018)
  for(const side of [-1,1]){
    const x=side*.061
    for(let index=-2;index<=2;index++){
      const outer=Math.abs(index)===2
      const length=outer?.104:.108
      pad(outer?trim:root,outer?alloy:anodized,x,mid+index*.007,.015,length,outer?.001:.00135,.006,.00038).rotation.x=-.105
    }
    pad(root,black,x,mid,.0186,.0265,.0063,.0052,.00136)
    pad(trim,anodized,x,mid,.0215,.0254,.0057,.0025,.0009)
    for(let i=-5;i<=5;i++)pad(trim,alloy,x+i*.00194,mid,.0228,.00078,.00396,.00068,.00019).rotation.z=-.22
  }
}
// The left-hand switch shares the existing HD mount. The shallow offline
// parts remain below its outer surfaces when the full asset is present.
export function mountIgnition(root,pad,add,black,anodized,alloy,accent){
  const housing=new T.Group()
  housing.name='992-ignition'
  housing.position.set(-.252,-.277,-.565)
  housing.rotation.set(-.041,.118,0,'YXZ')
  root.add(housing)
  add(housing,turned([[32.6,-46],[32.25,-5.1],[31.1,1.7],[30.2,3.67],[27.8,4.21],[23.6,3.61],[23.5,-5]]),black)
  add(housing,turned([[29.1,3.05],[28.9,4.87],[28,5.62],[27.5,5.8],[22.1,5.8],[21.3,5.27],[21.2,1.8]]),anodized)
  add(housing,turned([[27.8,5.61],[27.58,6.02],[27.12,6.16],[26.72,5.95],[26.55,5.56]]),alloy)
  add(housing,turned([[21.9,.9],[21.43,6.03],[20.9,7.18],[19,7.42],[18,6.32],[0,6.32]]),black)
  add(housing,turned([[17.52,4.8],[17.83,9.74],[17.12,11.7],[15.22,12.31],[0,12.31]]),anodized)
  const roll=-.17,c=Math.cos(roll),s=Math.sin(roll)
  function lever(material,x,y,z,w,h,d,b){
    const part=pad(housing,material,c*x-s*y,s*x+c*y,z,w,h,d,b)
    part.rotation.z=roll
    return part
  }
  lever(black,0,0,.023,.0164,.0321,.0239,.00345)
  for(const side of [-1,1]){
    lever(anodized,side*.0079,0,.022,.0012,.021,.0225,.00054)
    for(let i=-4;i<=4;i++)lever(black,side*.00874,.00212*i,.022,.00109,.0012,.0175,.00048)
  }
  lever(alloy,0,.009,.03511,.00194,.0067,.00103,.0004)
  for(const notch of [-.55,-.18,.88,1.52]){
    const x=.02438*Math.sin(notch),y=.02438*Math.cos(notch)
    pad(housing,notch>1.4?accent:alloy,x,y,.00592,.00129,.00336,.00088,.00035).rotation.z=-notch
  }
  return housing
}
// Camera-facing part of the thumb roller. The barrel is centred at the
// same transverse axis as the Blender wheel. End supports remain stationary.
export function mountThumbRoller(wheel,side,pad,add,black,anodized,alloy){
  const x=side*.129,z=.0136
  const barrel=turned([[0,-4.76],[8.43,-4.76],[9.02,-4.25],[9.02,4.25],[8.43,4.76],[0,4.76]])
  barrel.rotateY(Math.PI/2)
  add(wheel,barrel,black,x,0,z)
  for(let i=-5;i<=5;i++){
    const a=i*Math.PI/14
    const rib=new T.CylinderGeometry(.000371,.000371,.00835,6,1).rotateZ(Math.PI/2)
    add(wheel,rib,anodized,x,.00922*Math.sin(a),z+.00922*Math.cos(a))
  }
  for(const flank of [-1,1]){
    pad(wheel,anodized,x+flank*.00688,0,.0141,.00299,.0254,.00542,.0013)
    pad(wheel,black,x+flank*.00562,0,.01718,.00168,.01991,.00732,.00078)
    pad(wheel,alloy,x+flank*.00541,0,.02101,.00109,.0188,.00107,.0004)
    pad(wheel,anodized,x,flank*.01208,.01415,.01452,.0042,.00569,.0018)
  }
}

// Open upper edge leaves room for the 12.8 mm status ring. The opening
// also clears the 29 x 14 mm rocker throughout its 1.6 mm travel.
export function drsGuard(){
  const left=[],right=[]
  for(const [points,side] of [[left,-1],[right,1]]){
    points.push([0,-8.19],[side*11.45,-8.19])
    for(let i=1;i<=8;i++){
      const a=(i/8-1)*Math.PI/2
      points.push([side*(11.45+4.64*Math.cos(a)),-3.55+4.64*Math.sin(a)])
    }
    points.push([side*16.09,3.55])
    for(let i=1;i<=8;i++){
      const a=i*Math.PI/16
      points.push([side*(11.45+4.64*Math.cos(a)),3.55+4.64*Math.sin(a)])
    }
    points.push([side*6.62,8.19])
  }
  function sweep(points,profile){
    const vertices=[],uv=[],faces=[]
    const count=profile.length
    for(let i=0;i<points.length;i++){
      const [x,y]=points[i],previous=points[Math.max(0,i-1)],next=points[Math.min(points.length-1,i+1)]
      const dx=next[0]-previous[0],dy=next[1]-previous[1],length=Math.hypot(dx,dy)
      for(let j=0;j<count;j++){
        const [r,z]=profile[j]
        vertices.push(.001*(x+r*dy/length),.001*(y-r*dx/length),z*.001)
        uv.push(i/(points.length-1),j/count)
        if(!i)continue
        const a=(i-1)*count+j,b=(i-1)*count+(j+1)%count
        faces.push(a,a+count,b+count,a,b+count,b)
      }
    }
    const base=(points.length-1)*count
    for(let j=1;j<count-1;j++)faces.push(0,j,j+1,base,base+j+1,base+j)
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geometry.setIndex(faces);geometry.computeVertexNormals()
    return geometry
  }
  const rim=sweep([...left.reverse(),...right.slice(1)],[[.6,20.72],[.6,23.37],[.24,23.96],[-.3,23.95],[-.63,23.25],[-.63,20.72]])
  const curve=Array.from({length:33},(_,i)=>{
    const angle=-.26+(Math.PI+.52)*i/32
    return [7.25*Math.cos(angle),11.5+7.25*Math.sin(angle)]
  })
  const hood=sweep(curve,[[.63,21.97],[.53,24.04],[.08,24.98],[-.36,24.98],[-.56,24.5],[-.56,21.97]])
  return {rim,hood}
}
export function mountDrsGuard(wheel,pad,add,black,anodized,alloy){
  const {rim,hood}=drsGuard()
  add(wheel,rim,anodized,-.14,-.056,0)
  add(wheel,hood,black,-.14,-.056,0)
  for(const side of [-1,1])pad(wheel,alloy,-.14+.0159*side,-.056,.02389,.00096,.0069,.00107,.00026)
}




// Local axes follow rotary_switch in cockpit-blender.py. The hub and printed
// legends stay on the steering wheel when the online grip replaces this trim.
export function mountWheelDial(group,add,pad,anodized,alloy,accent,redFace){
  const bezel=turned([[23.8,19],[24.25,25.6],[24.03,27.4],[23.44,28.56],[21.6,29.06],[20.33,28.53],[19.76,26.2],[19.76,19],[23.8,19]])
  const grip=turned([[19.6,27.9],[20.39,28.4],[20.61,29.6],[20.61,32.87],[20,33.55],[19.6,33.55]],34,.52)
  const edge=turned([[20.16,33.15],[20.73,33.67],[20.26,34.13],[19.82,34.13],[19.5,33.42],[19.5,33.15]])
  const buttonRim=turned([[16.49,33.21],[16.76,34.3],[16.76,36.39],[16.51,37.23],[15.92,37.64],[15.69,37.17],[15.69,33.21]])
  add(group,bezel,anodized)
  add(group,grip,anodized)
  add(group,edge,alloy)
  add(group,buttonRim,redFace?accent:anodized)
  const mark=(angle,radius,width,height,depth,material)=>{
    const part=pad(group,material,-radius*Math.sin(angle),radius*Math.cos(angle),depth,width,height,.00068,.00017)
    part.rotation.z=angle
  }
  for(let i=-5;i<=5;i++){
    const major=i===0||Math.abs(i)===5
    mark(i*Math.PI/7,.02255,major?.00096:.00061,major?.00195:.00115,.02918,i===0?accent:alloy)
  }
  for(const side of [-1,1]){
    mark(side*2.66,.02243,.00324,.00065,.02924,alloy)
    if(side<0)mark(side*2.66,.02243,.00065,.00248,.02928,alloy)
  }
  // A single index on the grip lines up with the centre detent on the bezel.
  mark(0,.0204,.00162,.00271,.03439,redFace?alloy:accent)
}
