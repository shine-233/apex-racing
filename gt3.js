import * as T from 'three'
import {bodyTube} from './body-tube.js'
import {doorStripe} from './gt3-stripe.js'
import {beginSteering,carbonPanels,coachTools,diffuserBlade,fitOverhang,honeycomb,intakeFlange,mirrorMount,panelGrid,roadScreen,roundGrid,sillTray,socketScrew,stitchQuarter,windscreenArms} from './coachkit.js'
import {archInset,bell,cabinDepth,clamp,ease,hood as deckHeight,mix,quarterInset,rearJoint,rearPost,rsFlank,section,stations,widthAt} from './gt3-profile.js'
import {rsCrest,rsCuts,rsInlet,rsMark,rsQuarterPort,rsReflector,rsSideBlade,rsStripe,rsTailLetters,rsPlate} from './gt3-detail.js'
import {centreStop} from './gt3-centre-stop.js'
import {finishScreen,sidePane,sideRows} from './gt3-glazing.js'
import {rsBrow,rsBrowCorner,rsBumperSweep,rsBumperEdge,rsQuarterJoint,rsLampCavity,rsEndPlate,rsSwanNeck,rsDeck,rsHaunch,rsLidStart,rsRoofEdge} from './gt3-rs-coachwork.js'
import {bindRSStopOptics,rsLampBank,rsLampTurn,rsSideOptics} from './gt3-rs-lights.js'

const tau=2*Math.PI
const vec=point=>new T.Vector3(...point)
const offset=([east,up,south],right=0,rise=0,back=0)=>[east+right,up+rise,south+back]
const interpolate=(start,end,ratio)=>start.map((value,index)=>mix(value,end[index],ratio))
const steps=(count,fn)=>Array.from({length:count+1},(_,index)=>fn(index/count))

const cabinStations=[
  [-1.041,0.727,0.721],[-0.862,0.841,0.695],[-0.647,0.988,0.661],
  [-0.388,1.149,0.612],[-0.190,1.238,0.574],[0.062,1.281,0.554],
  [0.360,1.293,0.549],[0.634,1.272,0.551],[0.886,1.222,0.558],
  [1.182,1.124,0.573],[1.459,1.003,0.584],[1.732,0.894,0.572],
  [1.956,0.826,0.540]
]
const bumperSweep=(depth,ratio)=>{
  const nose=ease((-depth-1.68)/0.542),tail=ease((depth-1.715)/0.553)
  return (0.112*nose-0.103*tail)*ratio**2+(0.066*nose-0.046*tail)*ratio**8
}
const deckPoint=(side,depth,ratio,rise=0,rs=false)=>[side*widthAt(depth)*ratio,deckHeight(depth,ratio,rs)+rise,depth+bumperSweep(depth,ratio)]
const top=(side,depth,ratio,rise)=>deckPoint(side,depth,ratio,rise)

const cap=(side,depth,east,rise=0)=>top(side,depth,east/widthAt(depth),rise)
export {top as gt3Top,cap as gt3Cap}

export function gt3Outlets({side,touring,low,patch,line,black,voidMat,graphite,archReturn}){
  // The filler is in the right front wing. Use the very same projected seam
  // for the cockpit and external cameras, including the rolled outer edge.
  if(side===1&&!low){
    const filler=(around,radius,up)=>{
      const angle=tau*around
      return top(side,-.917+.076*radius*Math.cos(angle),.837+.075*radius*Math.sin(angle),up)
    }
    patch(black,48,3,(around,across)=>filler(around,.959+.041*across,.0021+.0005*Math.sin(Math.PI*across)))
    patch(graphite,48,2,(around,across)=>filler(around,.949+.01*across,.0007+.0014*across))
  }
  const surround=(surface,columns,rows,lift)=>{
    for(const edge of [0,1]){
      patch(graphite,columns,2,(along,ratio)=>surface(along,edge,mix(-.006,lift(along),ratio)))
      patch(graphite,2,rows,(ratio,across)=>surface(edge,across,mix(-.006,lift(edge),ratio)))
    }
  }
  if(touring){
    const outlet=(along,across,rise=0)=>cap(side,-1.867+0.154*along+0.024*across**2,0.036+0.351*across-0.022*along,rise+0.005)
    patch(voidMat,14,30,outlet)
    for(const edge of [0,1]){
      line(graphite,steps(24,across=>outlet(edge,across,0.005)),0.007,26)
      line(graphite,steps(12,along=>outlet(along,edge,0.005)),0.007,14)
    }
    if(!low){
      surround(outlet,14,30,()=>.005)
      for(let rib=1;rib<14;rib++){
        patch(graphite,10,6,(along,ratio)=>{
          const phase=ratio*Math.PI
          return outlet(along,rib/14-.009*Math.cos(phase),.008*Math.sin(phase))
        })
      }
    }
    return
  }
  // The central cooler discharges through two rounded openings. Keep this
  // parameterisation identical in the separate driver-view bonnet mesh.
  const bonnet=(along,across,rise=0)=>{
    const corner=(2*across-1)**8
    const depth=mix(-1.874+.021*corner,-1.413-.024*corner,along)+.029*across
    const inset=.015*(1-clamp(along))**9+.019*clamp(along)**9
    const lateral=mix(.086+.018*along+inset,.351+.071*along-inset,across)
    return cap(side,depth,lateral,.0037+rise)
  }
  patch(voidMat,22,15,bonnet)
  const wall=(u,v,rise)=>{
    const inset=.063*(1-rise)**1.75
    return bonnet(mix(.64*inset,1-.64*inset,u),mix(inset,1-inset,v),rise*(.009+.004*u))
  }
  for(const end of [0,1]){
    patch(black,22,4,(u,t)=>wall(u,end,t))
    patch(black,4,15,(t,v)=>wall(end,v,t))
    if(!low){
      patch(graphite,22,3,(u,t)=>bonnet(u,end+.014*(2*end-1)*t,mix(.009+.004*u,-.005,t*t)))
      patch(graphite,3,15,(t,v)=>bonnet(end+.01*(2*end-1)*t,v,mix(.009+.004*end,-.005,t*t)))
    }
  }
  const ramp=(across,t,reach=1)=>{
    const lift=.012+.029*Math.sin(Math.PI*t*.88)*(.42+.58*Math.sin(Math.PI*across))
    return bonnet(.012+.249*t,.025+.949*across,reach*lift)
  }
  const fence=(along,t,wall=0)=>{
    const span=.006+.072*(1-t)**2
    const lateral=.051+.039*along+.134*(1-t)**3+wall*span
    const depth=.017+.981*along+.191*along**2*t-.014*(1-along)**4*t
    const height=(.006+.074*ease(along/.192)*ease((1-along)/.316)+.016*(1-along)**3)*t
    return bonnet(depth,lateral,height)
  }
  patch(graphite,16,7,ramp)
  for(const side of [-1,1])patch(graphite,24,7,(u,t)=>fence(u,t,side))
  patch(black,24,2,(u,v)=>fence(u,1,2*v-1))
  if(!low){
    for(const end of [0,1]){
      patch(graphite,16,2,(across,lift)=>ramp(across,end,lift))
      patch(graphite,2,7,(lift,t)=>ramp(end,t,lift))
      patch(black,2,7,(v,t)=>fence(end,t,2*v-1))
    }
    for(let rib=0;rib<13;rib++){
      const center=.11+.066*rib
      patch(graphite,11,2,(along,t)=>bonnet(.267+.691*along,center+.004*(2*t-1),.0019+.0014*Math.sin(Math.PI*t)))
    }
  }
  // The two louvres follow the fender crown. Beyond the second louvre the
  // insert drops down the outside shoulder, following the front wheel arc.
  const ventStation=(along,ratio)=>{
    const swept=.089*ratio**2-.055*ratio**4
    return mix(-1.42,-1.085,along)+swept-.056*ratio**3*(1-along)
  }
  const ventReach=(along,ratio)=>mix(.731,.975,ratio)+.006*Math.sin(Math.PI*along)
  const extract=(along,ratio,height=0)=>{
    return top(side,ventStation(along,ratio),ventReach(along,ratio),.005+height)
  }
  patch(voidMat,16,13,extract)
  if(!low)surround(extract,16,13,()=>.002)
  for(let slot=0;slot<2;slot++){
    const blade=(across,chord,under=0)=>{
      const camber=.007*Math.sin(Math.PI*chord)
      const lift=.002+.024*chord+camber-under*(.004-.001*chord)
      return extract(.035+slot*.481+.39*chord,across,lift)
    }
    patch(graphite,13,6,blade)
    if(low)continue
    patch(black,13,6,(across,chord)=>blade(across,chord,1))
    for(const edge of [0,1]){
      patch(graphite,13,1,(across,under)=>blade(across,edge,under))
      patch(graphite,1,6,(under,chord)=>interpolate(extract(.035+slot*.481+.39*chord,edge),blade(edge,chord),under))
    }
  }
  if(archReturn){
    // Roll the insert over the same vertical tangent as the painted skin.
    // The outboard skirt then follows the tyre, tapering past the filler.
    const rim=(along,t)=>{
      const depth=ventStation(along,1),reach=mix(ventReach(along,1),1,1-(1-t)**2)
      const point=top(side,depth,reach,.005*(1-t))
      point[0]+=side*.004*t
      return point
    }
    patch(graphite,28,8,rim).name='rs-duct-arch-roll'
    archReturn(along=>ventStation(along,1))
  }
}

const touringMark=[
  [[6,6],[1.1,6],[0.35,5.75],[0,5.08],[0,0.95],[0.27,0.31],[1.04,0],[5.93,0],[5.93,3.52],[2.92,3.52],[2.92,2.46],[4.41,2.46],[4.41,1.15],[1.55,1.15],[1.55,4.84],[6,4.84]],
  [[6.48,6],[12.17,6],[12.17,4.84],[10.05,4.84],[10.05,0],[8.51,0],[8.51,4.84],[6.48,4.84]],
  [[12.64,6],[17.41,6],[18.1,5.7],[18.34,5.06],[18.34,3.66],[17.79,3.06],[18.34,2.49],[18.34,0.96],[18.1,0.34],[17.43,0],[12.41,0],[12.41,1.15],[16.86,1.15],[16.86,2.46],[13.48,2.46],[13.48,3.55],[16.86,3.55],[16.86,4.84],[12.64,4.84]],
]

export function gt3({parent,car,paint,black,glass,silver,red,white,radius=0.353,low}){
  const fixedWing=car.id===61,touring=car.id===60||fixedWing
  const hood=(depth,ratio)=>deckHeight(depth,ratio,!touring)+(touring?0:rsHaunch(depth,ratio))
  const top=(side,depth,ratio,rise=0)=>deckPoint(side,depth,ratio,rise+(touring?0:rsHaunch(depth,ratio)),!touring)
  const cap=(side,depth,east,rise)=>top(side,depth,east/widthAt(depth),rise)
  const chassis=parent.children.find(mesh=>mesh.geometry?.type==='BoxGeometry'&&mesh.geometry.parameters.depth>4)
  const frontInside=0.465
  if(chassis){chassis.scale.z=0.906;chassis.scale.x=2*frontInside*(touring?car.width/1.90:1)/chassis.geometry.parameters.width;chassis.position.y=0.127}
  const startIndex=parent.children.length
  const floor=0.108,front=stations[0][0],rear=stations.at(-1)[0],axle=car.base/2
  const frontRadius=car.wheels?.[0]?.[2]??radius,rearRadius=car.wheels?.[1]?.[2]??0.36
  const arch=frontRadius+0.034,rearArch=rearRadius+0.034
  const doorStart=-axle+arch,doorEnd=axle-rearArch
  const steel=(color,metalness,roughness)=>new T.MeshStandardMaterial({color,metalness,roughness,side:T.DoubleSide})
  const graphite=steel(0x22252c,0.39,0.29),voidMat=steel(0x05070a,0.05,0.86),lens=steel(0x152029,0.52,0.105)
  graphite.userData.trimScuffs=true
  voidMat.userData.panelFollower=true
  const lipstick=steel(0xc8091d,0.22,0.265),aluminum=steel(0x69717a,0.74,0.24)
  const doorFilm=touring?null:lipstick.clone()
  if(doorFilm){
    // Keep the user's selected colour. The solid basecoat and the printed
    // vinyl have different specular lobes under the same studio lights.
    paint.metalness=.318;paint.roughness=.229;paint.clearcoatRoughness=.101
    doorFilm.userData.panelFilm=true
    doorFilm.color.set(0xbc1425);doorFilm.metalness=.052;doorFilm.roughness=.341
  }
  const amber=new T.MeshBasicMaterial({color:0xf79f23,side:T.DoubleSide})
  const clearLens=steel(0xc0d3e0,0.46,0.094)
  clearLens.userData.lampCover=low?'front':'both'
  clearLens.transparent=true;clearLens.opacity=low?.275:touring?.207:.163;clearLens.depthWrite=false;clearLens.forceSinglePass=true
  if(!low){
    glass.color.set(0x233443)
    glass.metalness=0.42;glass.roughness=0.089
    glass.transparent=true;glass.opacity=0.43;glass.depthWrite=false;glass.forceSinglePass=true
  }
  const make=(geometry,material)=>{
    const mesh=new T.Mesh(geometry,material);parent.add(mesh);return mesh
  }
  function patch(material,cols,rows,point){
    const wide=low?Math.max(1,Math.round(cols*0.36)):cols,tall=low?Math.max(1,Math.round(rows*0.36)):rows
    return make(panelGrid(wide,tall,point),material)
  }
  function line(material,coords,size,resolution=16){
    const path=coords.length===2?new T.LineCurve3(vec(coords[0]),vec(coords[1])):new T.CatmullRomCurve3(coords.map(vec))
    const count=coords.length===2?1:low?Math.max(3,Math.ceil(resolution/3)):resolution
    return make(bodyTube(path,count,size,low?4:size<0.005?5:8),material)
  }
  const oval=(material,position,size)=>{
    const small=Math.max(...size)<=.008
    const ball=make(new T.SphereGeometry(1,low?10:small?16:24,low?6:small?8:14),material)
    ball.position.set(...position);ball.scale.set(...size);return ball
  }
  const fastener=socketScrew(patch,aluminum,graphite,black)
  function slab(material,position,size){
    const mesh=make(new T.BoxGeometry(...size),material);mesh.position.set(...position);return mesh
  }
  function letterwork(material,origin,scale,along,vertical,normal,project){
    const glyph=([across,up])=>new T.Vector2(across-(touring?9.17:16.14)+(up-3)*0.296,up-3)
    for(const outline of touring?touringMark:rsMark){
      const shape=new T.Shape(outline.map(glyph))
      if(outline.hole)shape.holes.push(new T.Path(outline.hole.map(glyph)))
      const geometry=new T.ShapeGeometry(shape)
      const positions=geometry.attributes.position
      for(let index=0;index<positions.count;index++){
        const point=origin.map((value,axis)=>value+scale*(positions.getX(index)*along[axis]+positions.getY(index)*vertical[axis])+0.001*normal[axis])
        positions.setXYZ(index,...(project?project(point):point))
      }
      geometry.computeVertexNormals();make(geometry,material)
    }
  }
  const flank=(side,depth,level,push=0)=>{
    const upper=hood(depth,1),ratio=clamp((upper-level)/(upper-floor)),axis=Math.abs(depth)-axle
    const swelling=bell(axis/0.397)
    if(!touring&&depth<1.94){
      const edge=rsFlank(depth,level,ratio,swelling)
      return [side*(edge+push),level,depth+bumperSweep(depth,1)]
    }
    const under=ease((ratio-0.337)/0.61)
    const waist=0.041*under*bell(depth/0.96)+0.031*bell((ratio-0.63)*4.5)*bell((depth-0.565)*5)
    const doors=bell(depth/0.814)*ease(ratio*5.3)
    const recess=0.037*bell((level-0.344-0.061*depth)/0.103)+0.021*bell((level-0.611-0.047*depth)/0.081)
    const muscle=0.014*bell((level-0.496-0.054*depth)/0.088)+0.028*bell((level-0.191)/0.062)+0.014*bell((level-0.603-0.065*depth)/0.029)*ease((0.2-depth)*1.66)
    const rocker=0.028*ease((ratio-0.814)*5.59)*(1-swelling)
    let edge=widthAt(depth)-0.041*ratio**2-waist+0.025*swelling*ratio+0.003*Math.sin(5*ratio)+doors*(muscle-recess)-rocker
    // Retain the established HD mounting surface at the rear corners.
    if(!touring&&depth<2.194)edge=mix(rsFlank(depth,level,ratio,swelling),edge,ease((depth-1.94)/.254))
    return [side*(edge+push),level,depth+bumperSweep(depth,1)]
  }
  const edgeHeight=depth=>hood(depth,1)
  const crown=(side,depth,ratio,rise=0)=>{
    const level=section(cabinStations,depth,1),reach=section(cabinStations,depth,2)
    const taper=ease((depth+1.042)*3.8)*ease((1.957-depth)*3.8)
    const rounded=0.041*ratio**2+0.022*ratio**7
    const channel=ease((depth+.19)/.146)*ease((.73-depth)/.162)
    const press=channel*(.0085*bell((ratio-.387)/.103)-.0105*(1-ease((ratio-.276)/.122)))
    return [side*reach*ratio,level-taper*rounded+press+rise,cabinDepth(depth,ratio)]
  }
  const beltWidth=depth=>0.789-0.144*ease((depth-0.65)/1.19)
  // The broad foot of the C-pillar turns into the deck skin. Sample its
  // rolling tangent once per station instead of once per window vertex.
  const beltSlope=touring?null:steps(88,t=>{
    const depth=.5+1.408*t,reach=beltWidth(depth),span=widthAt(depth)
    return (hood(depth,(reach+.002)/span)-hood(depth,(reach-.002)/span))/.004
  })
  const windowPoint=(side,depth,amount,push=0)=>{
    const roof=crown(side,depth,1),edge=cap(side,roof[2],beltWidth(roof[2]))
    const bow=Math.sin(amount*Math.PI)
    const point=offset(interpolate(roof,edge,amount),side*(push+.018*bow),.015*bow)
    if(beltSlope&&roof[2]>.5&&roof[2]<1.908){
      const z=roof[2],blend=ease((z-.5)/.588)*ease((1.908-z)/.218)
      const start=mix(.826,.452,ease((z-1.191)/.378))
      if(amount>start){
        const station=(z-.5)/.016,i=Math.min(beltSlope.length-2,Math.floor(station))
        const slope=mix(beltSlope[i],beltSlope[i+1],station-i)
        // A Hermite correction is zero at both ends. Its derivative at
        // the outer seam equals the difference between the two tangents.
        const basis=blend*(amount-1)*((amount-start)/(1-start))**2
        const dx=side*(edge[0]-roof[0]),run=.968*dx
        point[0]+=side*basis*(run-dx+.018*Math.PI)
        point[1]+=basis*(slope*run+roof[1]-edge[1]+.015*Math.PI)
      }
    }
    return point
  }
  const cowl=-0.737,shelf=1.411
  if(!low){
    gt3Cabin({parent,patch,oval,line,slab,letterwork,graphite,black,lipstick:touring?graphite:lipstick,aluminum,silver,lens,cowl,shelf,cap,crown,beltWidth,touring})
    const trim=(material,gauge,project,count)=>line(material,steps(count,project),gauge,count)
    const frame={grid:patch,trim,grate:aluminum,inlet:voidMat,carbon:graphite,lens}
    roadScreen(frame,crown,-0.965,-0.213,false,false)
    roadScreen(frame,crown,1.546,0.741,true)
  }
  const rsTools={patch,make,flank,paint,black,graphite,voidMat,low,amber,lipstick}
  const skin=touring||low?flank:(side,depth,level,push=0)=>{
    let inset=0
    if(depth<-.56)inset=archInset(depth-doorStart,level,false)
    else if(depth>axle+rearArch)inset=archInset(depth-axle-rearArch,level,true)
    else{
      inset=quarterInset(depth,level)
      if(inset>0)inset*=ease((edgeHeight(depth)-level)/.01)
    }
    return flank(side,depth,level,push-inset)
  }
  // Deck, wing and wheel strips sample different stations. At the vertical
  // tangent the shared normal follows the plan view, independent of height.
  // Fix only the meeting rows so highlights cross without a shading seam.
  const shoulderNormals=(mesh,side,station,deck=false)=>{
    if(touring)return
    const geometry=mesh.geometry,normal=geometry.attributes.normal
    const stride=geometry.userData.gridColumns,offset=deck?normal.count-stride:0
    for(let index=0;index<stride;index++){
      const z=station(index/(stride-1)),left=z-.001,right=z+.001
      if(left<front||right>rear)continue
      const dx=widthAt(right)-widthAt(left)
      const dz=.002+bumperSweep(right,1)-bumperSweep(left,1)
      const length=Math.hypot(dx,dz)
      normal.setXYZ(offset+index,dz/length,0,-side*dx/length)
    }
  }
  const frontCorners=[],rearCorners=[]
  const rearBase=across=>.266-.049*ease((Math.abs(across)-.727)/.188)
  const frontRows=28,rearRows=23
  const deckEnd=touring?rear:rsLidStart
  for(const side of [-1,1]){
    if(low){
      const panel=patch(paint,206,58,(along,across)=>top(side,mix(front,rear,along),1-(1-across)**1.82))
      panel.name='gt3-deck'
      shoulderNormals(panel,side,t=>mix(front,rear,t),true)
    }
    else for(const [start,end,inside] of [[front,cowl,false],[cowl,shelf,true],[shelf,deckEnd,false]]){
      const panel=patch(paint,Math.ceil(52*(end-start)),inside?28:58,(along,across)=>{
        const depth=mix(start,end,along),inner=inside?beltWidth(depth)/widthAt(depth):0
        return top(side,depth,mix(inner,1,1-(1-across)**1.82))
      })
      panel.name=end===deckEnd?'gt3-deck':'coach-deck'
      shoulderNormals(panel,side,t=>mix(start,end,t),true)
      if(!touring&&end===deckEnd)rsDeck(rsTools,side,top,shoulderNormals,panel)
    }
    for(const [start,end] of [[front,-axle-arch],[doorStart,doorEnd],[axle+rearArch,rear]]){
      const rows=!low&&start===front?frontRows:39
      const quarter=patch(paint,Math.round((end-start)*48),rows,(along,ratio)=>{
        const depth=mix(start,end,along)
        const crown=edgeHeight(depth)
        let height=mix(crown,floor,ratio)
        if(!low&&end===rear){
          const row=ratio*rows,base=rearBase(1)
          const target=row<=rearRows?mix(crown,base,row/rearRows):mix(base,floor,(row-rearRows)/(rows-rearRows))
          height=mix(height,target,ease(along))
        }
        return skin(side,depth,height)
      })
      if(start===front)frontCorners.push({side,quarter})
      if(end===rear)rearCorners.push({side,quarter})
      shoulderNormals(quarter,side,t=>mix(start,end,t))
    }
    const trayTools={grid:patch,trim:(material,gauge,project,count)=>line(material,steps(count,project),gauge,count)}
    sillTray(trayTools,graphite,aluminum,side,flank,floor,doorStart,doorEnd,low)
    for(const end of [-1,1]){
      const centerHeight=end<0?frontRadius:rearRadius,opening=end<0?arch:rearArch
      const inside=end<0?frontInside:0.536
      const height=(phase,extra=0)=>centerHeight+Math.sin(phase)*(opening+extra)+(end<0?(touring?0.022:0.005)*ease(Math.sin(phase)/0.66):0)
      const spread=phase=>end<0&&touring?0.019*ease(Math.sin(phase)/0.55)*ease((1-Math.sin(phase))/0.16):0
      const wheel=(phase,push=0,extra=0)=>{
        const depth=end*axle-Math.cos(phase)*(opening+extra)
        return flank(side,depth,height(phase,extra),push+spread(phase))
      }
      const wingPanel=patch(paint,82,16,(along,ratio)=>{
        const phase=along*Math.PI,depth=end*axle-opening*Math.cos(phase)
        return skin(side,depth,mix(edgeHeight(depth),height(phase),ratio),spread(phase)*ease(ratio))
      })
      wingPanel.name='wheel-fender'
      shoulderNormals(wingPanel,side,t=>end*axle-opening*Math.cos(t*Math.PI))
      // Preserve the wheelwell mouth and tyre clearance. The wider pressed
      // return rolls into the wing at a shallow tangent and has a short,
      // nearly flat face immediately outside the dark liner.
      const archStand=t=>{
        if(touring)return .001+.011*(1-t)**2+.004*Math.sin(Math.PI*t)
        return .012-.0024*ease(t/.244)-.0088*ease((t-.204)/.796)
      }
      const lip=(along,ratio)=>{
        const angle=along*Math.PI
        const breadth=.023-(touring?.009:end<0?.005:.003)*Math.sin(angle)
        return wheel(angle,archStand(ratio),ratio*breadth)
      }
      patch(paint,82,8,lip).name='wheel-lip'
      if(touring||low)line(black,steps(69,along=>lip(along,0)),0.0038,77)
      else{
        // Form the exposed paint edge with a rolled inner hem instead of
        // covering it with a second black cord around the entire arch.
        patch(graphite,82,4,(along,t)=>{
          const point=lip(along,0),angle=Math.PI*along
          const radius=.0027*Math.sin(Math.PI*t)
          point[0]+=side*(.0007-.0061*t)
          point[1]-=radius*Math.sin(angle)
          point[2]+=radius*Math.cos(angle)
          return point
        }).name='rs-wheel-hem'
      }
      const liner=(along,ratio)=>{
        const point=lip(along,0)
        const inset=(Math.abs(point[0])-inside)*ratio**2.2
        point[0]-=side*inset
        const rearRecess=!low&&end>0&&!touring
        const roll=rearRecess?ease((inset-.014)/.022):ease(inset/.017)
        const rise=(touring?0.059:0.039)*roll*Math.sin(Math.PI*along)**0.7
        const ceiling=hood(point[2],Math.abs(point[0])/widthAt(point[2]))-0.008
        point[1]+=Math.max(0,Math.min(rise,ceiling-point[1]))
        if(rearRecess)point[1]-=.0015*bell((inset-.012)/.006)*ease(inset/.005)*Math.sin(Math.PI*along)
        return point
      }
      patch(voidMat,82,16,liner).name='wheel-liner'
      patch(voidMat,82,low?3:4,(along,ratio)=>{
        const point=liner(along,1)
        point[1]=mix(low?.101:floor,point[1],ratio)
        return point
      }).name='wheel-back'
      for(const sign of [-1,1]){
        const depth=end*axle+sign*opening
        patch(voidMat,16,8,(along,ratio)=>{
          const point=flank(side,depth,mix(floor,centerHeight,ratio),0.012)
          point[0]=mix(point[0],side*inside,along**2.2)
          return point
        }).name='wheel-throat'
        const edge=(along,ratio)=>flank(side,depth+sign*ratio*0.023,mix(floor,centerHeight,along),archStand(ratio))
        patch(end===sign||sign>0?graphite:paint,low?21:16,low?7:8,edge)
        line(black,steps(19,along=>edge(along,0)),0.004,21)
      }
    }
    const roofAreas=[[-1.041,-0.965,black],[-0.965,-0.213,glass],[-0.213,-0.148,black],[-0.148,0.741,paint],[0.741,1.546,glass],[1.546,1.956,paint]]
    for(const [start,end,material] of roofAreas){
      const panel=patch(material,Math.max(4,Math.round((end-start)*42)),20,(along,ratio)=>crown(side,mix(start,end,along),ratio))
      if(!low&&material===glass)finishScreen(panel,side,start>0)
      if(end===1.956)panel.name='gt3-backlight-base'
    }
    const post=rearPost
    const openingRatio=(depth,ratio)=>{
      const lower=0.816-0.097*ease((depth-0.434)/0.776)-0.239*ease((-depth-0.19)*1.95)
      const upper=0.084+0.059*ease((depth-0.484)*1.64)+0.195*ease((-depth-0.016)*2.05)
      return mix(upper,lower,ratio)
    }
    const sash=(depth,ratio,push=0)=>windowPoint(side,depth,openingRatio(depth,ratio),(low?0.007:0)+push)
    const headerArc=ratio=>{
      const arc=Math.sqrt(1-(1-ratio)**2)
      // Round the tangent into the header. A singular derivative here
      // pulls the first glass row across the curved roof edge.
      return low?arc:arc*Math.tanh(arc/.1)
    }
    const frontEdge=ratio=>-.017-.659*headerArc(ratio)+.015*ratio**14
    const rearEdge=ratio=>{
      const cap=headerArc(ratio)
      if(touring)return .721+.505*cap-.142*ratio**6
      // The rear quarter glass follows the roof for most of its length.
      // At the belt line it turns back under the bright shoulder.
      return .731+.512*cap-.108*ratio**7-.045*(1-Math.sqrt(1-ratio**6))
    }
    if(low)patch(paint,94,14,(along,ratio)=>windowPoint(side,mix(-1.041,1.956,along),ratio))
    else for(const edge of [0,1]){
      patch(paint,144,9,(along,ratio)=>{
        const depth=mix(-1.041,1.956,along)
        return windowPoint(side,depth,mix(edge,openingRatio(depth,edge),ratio))
      })
      patch(paint,47,sideRows,(along,v)=>{
        const t=mix(v,ease(v),ease(edge?1-along:along))
        if(!edge)return sash(mix(-1.041,frontEdge(t),along),t)
        // Fade the change in pane length before the C-post rolls into the deck.
        const top=rearEdge(0)
        return sash(mix(top,1.956,along)+(rearEdge(t)-top)*(1-along)**2,t)
      }).name=edge?'gt3-c-post':'gt3-a-post'
    }
    const pillar=(along,ratio)=>sash(post(ratio)+0.083*along,ratio,0.003+0.003*Math.sin(along*Math.PI))
    patch(black,9,low?28:sideRows,pillar).name='window-post'
    if(!low){
      const backing=(along,ratio)=>sash(post(ratio)+0.083*along,ratio,-0.034-0.006*Math.sin(along*Math.PI))
      patch(graphite,9,sideRows,backing).name='window-liner'
      for(const edge of [0,1]){
        patch(voidMat,sideRows,4,(along,ratio)=>interpolate(backing(edge,along),pillar(edge,along),ratio))
        patch(graphite,9,4,(along,ratio)=>interpolate(backing(along,edge),pillar(along,edge),ratio))
        line(black,steps(24,along=>backing(edge,along)),0.004,25)
      }
    }
    for(const quarter of [false,true]){
      const limits=t=>quarter?[post(t)+.083,rearEdge(t)]:[frontEdge(t),post(t)]
      if(!low){
        sidePane({patch,sash,limits,side,quarter,glass,black,trim:car.id===60?silver:graphite,voidMat})
        continue
      }
      const pane=(along,ratio,push=0)=>sash(mix(...limits(ratio),along),ratio,push)
      patch(quarter?lens:glass,54,36,pane)
      for(const edge of [0,1]){
        line(black,steps(37,along=>pane(along,edge)),0.012,43)
        line(black,steps(38,ratio=>pane(edge,ratio)),0.011,44)
        if(touring&&quarter===Boolean(edge))line(fixedWing?graphite:silver,steps(32,ratio=>pane(edge,ratio,0.011)),0.005,36)
      }
    }
    if(!low)line(graphite,steps(19,ratio=>pillar(0.37,ratio)),0.003,24)
    if(!touring&&!low)rsRoofEdge(rsTools,side,crown,windowPoint)
    else line(paint,steps(24,ratio=>crown(side,mix(-0.973,1.526,ratio),1,0.004)),0.017,45)
    line(black,steps(19,ratio=>crown(side,0.744,ratio,0.004)),0.008,20)
    line(black,steps(17,ratio=>crown(side,-0.216,ratio,0.005)),0.009,21)
    const roofFin=(along,ratio,wall=1)=>{
      const depth=mix(.106+.057*ratio**2,.671-.018*ratio**4,along)
      const height=.021+.022*ease(along/.185)-.007*along**3
      const width=.0047+.005*(1-ratio)**4
      return crown(side,depth,.933-.027*along+.011*ratio+width*wall,.0018+ratio*height)
    }
    if(!touring){
      patch(black,26,7,(along,t)=>{
        const lateral=2*t-1,inset=.008*lateral**6
        return crown(side,mix(.076+inset,.698-inset,along),.934-.029*along+.037*lateral,
          -.001+.0055*(1-lateral**6)*(1-(2*along-1)**14))
      }).name='rs-roof-fin-plinth'
      for(const wall of [-1,1])patch(graphite,24,6,(along,ratio)=>roofFin(along,ratio,wall)).name='rs-roof-fin'
      patch(black,24,2,(along,width)=>roofFin(along,1,2*width-1)).name='rs-roof-fin-edge'
      for(const edge of [0,1])patch(black,2,6,(width,ratio)=>roofFin(edge,ratio,2*width-1)).name='rs-roof-fin-end'
    }
    const skirt=(along,ratio)=>{
      const depth=mix(doorStart,doorEnd,along)
      const tip=0.032*(2*along-1)**4,level=0.127+0.051*along**7+tip*0.52
      return [side*(0.726+0.179*ratio+tip),level-0.03*ratio-0.022*Math.sin(ratio*Math.PI),depth]
    }
    patch(graphite,48,13,skirt)
    patch(black,48,6,(along,ratio)=>interpolate(skirt(along,1),flank(side,mix(doorStart,doorEnd,along),0.156+0.062*along**7),ratio))
    line(black,steps(33,along=>skirt(along,1)),0.011,36)
    if(!touring){
      rsQuarterPort(rsTools,side)
      const livery=rsStripe(side,flank)
      if(low)patch(doorFilm,38,8,(along,up)=>livery(side,mix(-.668,.741,along)+.036*up,.186+.071*up,.006))
      else make(doorStripe(side,livery,rsCuts),doorFilm).name='rs-vinyl'
    }
    if(!low){
      const feet=[]
      for(const seam of [frontEdge(1),post(1)]){
        const joint=windowPoint(side,seam,1,0.002)
        const depth=joint[2]+(seam>0?0.042:-0.046)
        const frame=along=>windowPoint(side,seam,mix(1,openingRatio(seam,1),along),0.002*(1-along))
        line(black,steps(10,frame),0.0028,11).name='door-frame'
        const shoulder=along=>{
          const point=top(side,mix(depth,joint[2],ease(along)),mix(1,beltWidth(joint[2])/widthAt(joint[2]),along**1.72))
          point[0]+=side*(0.003-0.001*along)
          return point
        }
        line(black,steps(22,shoulder),0.0028,24).name='door-shoulder'
        const upright=along=>{
          const ratio=1-along
          const position=seam>0?rearJoint(depth,ratio):depth-0.025*Math.sin(Math.PI*ratio)+0.055*ratio**4
          return flank(side,position,mix(edgeHeight(position),0.177,ratio),0.003+0.0016*ease((ratio-0.711)/0.123))
        }
        line(black,steps(42,upright),0.0028,44).name='door-edge'
        feet.push(upright(0)[2])
      }
      line(black,steps(37,along=>flank(side,mix(...feet,along),0.177,0.0046)),0.0028,39).name='door-sill'
      const handle=(around,ratio,push=0)=>{
        const curve=v=>touring?v:Math.sign(v)*Math.abs(v)**.682
        const x=ratio*curve(Math.cos(tau*around)),y=ratio*curve(Math.sin(tau*around))
        const depth=.356+.113*x
        const height=.691+.025*y*(touring?1:1+.086*x)+.047*(depth-.356)
        return flank(side,depth,height,.005+push)
      }
      roundGrid(patch,voidMat,36,4,handle,true)
      if(touring){
        roundGrid(patch,paint,36,9,(around,ratio)=>handle(around,ratio*0.886,0.003+0.016*(1-ratio**2)),true).name='door-handle'
        line(aluminum,steps(21,along=>handle(0.5+0.5*along,0.806,0.009)),0.0018,22)
      }else{
        // Recessed handle with a shallow, flush upper face. Roll the lower
        // return away from the light to form the integrated finger grip.
        const lip=(around,t)=>{
          const lower=clamp(-Math.sin(tau*around))
          const reach=.926-.187*lower
          const lift=.0028+.006*(1-t**6)+.005*t*lower
          return handle(around,t*reach,lift)
        }
        roundGrid(patch,paint,36,7,lip,true).name='door-handle'
        roundGrid(patch,graphite,36,2,(around,t)=>interpolate(lip(around,1),handle(around,.913),t)).name='rs-handle-undercut'
        roundGrid(patch,paint,36,3,(around,t)=>handle(around,.966+.071*t,-.006*t+.0017*Math.sin(Math.PI*t))).name='rs-handle-bevel'
      }
      line(black,steps(24,ratio=>cap(side,mix(-2.175,-0.955,ratio),0.397+0.176*ratio,0.003)),0.003,31)
      line(black,steps(12,ratio=>cap(side,-2.175,0.397*ratio,0.002)),0.003,15)
    }
    const stalk=(around,ratio)=>{
      const angle=around*tau
      return [side*(0.781+0.153*ratio+0.017*Math.sin(angle)),0.792+0.077*ratio+0.022*Math.sin(angle),-0.471-0.009*ratio+(0.049-0.023*ratio)*Math.cos(angle)]
    }
    roundGrid(patch,black,25,7,stalk)
    const mirror=(around,ratio)=>{
      const angle=around*tau,width=0.112*Math.cos(angle),rise=0.057*Math.sin(angle)
      const scale=Math.sqrt(1-(1-ratio)**2)*(1+0.073*Math.sin(ratio*Math.PI))
      return [side*(0.976+width*scale-0.019*ratio),0.895+(rise+width*0.11)*scale,-0.576+ratio*(0.157-0.239*width)]
    }
    roundGrid(patch,paint,44,17,mirror,true).name='pod-shell'
    patch(graphite,24,16,(around,ratio)=>offset(mirror(0.49+0.552*around,ratio),0,-0.002,0))
    const mirrorLens=[side*0.957,0.895,-0.416]
    const pane=(around,ratio)=>{
      const angle=around*tau,width=0.104*ratio*Math.cos(angle)
      return [mirrorLens[0]+side*width,mirrorLens[1]+0.05*ratio*Math.sin(angle)+0.11*width,mirrorLens[2]-0.239*width-0.003*ratio**2]
    }
    roundGrid(patch,black,44,6,(around,ratio)=>offset(interpolate(mirror(around,1),pane(around,1),ratio),0,0,0.003*Math.sin(Math.PI*ratio))).name='pod-seal'
    roundGrid(patch,silver,44,8,pane,true).name='pod-pane'
    line(black,steps(43,around=>mirror(around,1)),0.002,43)
    if(!low){
      parent.userData.bonnet??={}
      mirrorMount(parent,side,[side*0.781,0.792,-0.471],[side*0.967,0.895,-0.501],mirrorLens,0.104,0.05,{lean:0.11,support:[side*0.934,0.869,-0.48]})
    }
    if(!low){
      if(touring)line(white,steps(19,ratio=>offset(mirror(0.035,0.354+0.462*ratio),side*0.002)),0.003,21)
      else patch(graphite,21,6,(along,t)=>{
        const station=mix(.336+.061*(2*t-1)**4,1,along)
        const angle=.004+.043*(t-.5)*(1-(1-along)**3)+.012*along
        const point=mirror(angle,station)
        return offset(point,side*(.0017+.0018*Math.sin(Math.PI*t)))
      }).name='rs-mirror-split'
    }
  }
  const face=(end,ratio,level,extension=0)=>{
    const depth=end<0?front:rear,upper=hood(depth,Math.abs(ratio))
    const reach=flank(1,depth,level)[0]
    const shape=end<0?0.041*bell((level-0.34)*8):0.026*bell((level-0.568)*17)-0.023*bell((level-0.338)*13)
    const swage=end>0&&!touring?rsBumperSweep(ratio,level):0
    const bend=shape*ease((upper-level)/0.081)*(1-ratio**4)+swage
    return [reach*ratio,level,depth+bumperSweep(depth,ratio)+end*(extension+bend)]
  }
  for(const end of [-1,1]){
    const depth=end<0?front:rear
    const fascia=patch(paint,low?66:116,low?26:end<0?frontRows:rearRows,(along,ratio)=>{
      let across=2*along-1
      if(!low){
        const reach=1-(1-Math.abs(across))**1.82
        if(ratio===0)return top(Math.sign(across),depth,reach)
        across=mix(across,Math.sign(across)*reach,1-ease(ratio/.43))
      }
      const lower=end<0?floor:rearBase(across)
      return face(end,across,mix(hood(depth,Math.abs(across)),lower,ratio))
    })
    if(!low){
      const corners=end<0?frontCorners:rearCorners
      for(const {side,quarter} of corners)stitchQuarter(side,quarter,fascia,end<0,true)
    }
  }
  const splitter=(along,ratio)=>{
    const across=2*along-1,edge=face(-1,across,floor,0.002*(1-across**8))
    return offset(edge,0.055*across*ratio,ratio*(-0.026+0.028*across**8),-ratio*(0.061-0.019*across**4))
  }
  patch(graphite,80,9,splitter).name='gt3-splitter'
  if(low||touring)line(black,steps(54,along=>splitter(along,1)),0.012,58)
  const splitterEdge=[]
  function vent(left,right,bottom,upper,relief){
    const vertex=(along,ratio,push=0)=>{
      const across=mix(left(ratio),right(ratio),along)
      const height=mix(bottom(along),upper(along),ratio)
      return face(-1,across,height,relief+push)
    }
    if(low)for(const edge of [0,1]){
      line(black,steps(13,along=>vertex(along,edge,0.002)),0.012,19)
      line(black,steps(6,ratio=>vertex(edge,ratio,0.002)),0.011,9)
    }
    return vertex
  }
  const centralSide=up=>.659-.047*up-(touring?0:.031*(1-up)**5+.029*up**5)
  const central=vent(up=>-centralSide(up),centralSide,along=>0.137+0.008*Math.sin(Math.PI*along),along=>0.286+0.011*Math.sin(Math.PI*along),0.013)
  if(!touring)rsInlet(rsTools,face)
  if(low){
    patch(voidMat,21,8,central)
    for(const station of [0.341,0.659])line(graphite,steps(12,ratio=>central(station,ratio,0.006)),0.004,14)
  }else{
    const columns=64,rows=9
    const throat=(along,ratio,reach)=>{
      const inset=.046*(1-reach)**1.4
      return central(mix(.15*inset,1-.15*inset,along),mix(inset,1-inset,ratio),mix(-.007,.016,reach))
    }
    patch(voidMat,columns,rows,(along,ratio)=>throat(along,ratio,0)).name='gt3-center-radiator'
    intakeFlange(patch,black,columns,rows,(along,ratio)=>throat(along,ratio,1),
      (along,ratio)=>central(1.009*along-.0045,1.112*ratio-.056,-.017),'gt3-center-flange')
    for(const edge of [0,1]){
      patch(graphite,columns,5,(along,reach)=>throat(along,edge,reach)).name='gt3-center-wall'
      patch(graphite,5,rows,(reach,ratio)=>throat(edge,ratio,reach)).name='gt3-center-wall'
      line(black,steps(columns,along=>throat(along,edge,1)),.003,columns)
      line(black,steps(rows,ratio=>throat(edge,ratio,1)),.003,rows)
    }
    for(const station of [.341,.659]){
      for(const side of [-1,1])patch(graphite,4,rows,(reach,ratio)=>{
        const width=.004+.003*(1-reach)**2
        return throat(station+side*width,ratio,mix(.41,1,reach))
      }).name='gt3-center-divider'
      patch(black,6,rows,(along,ratio)=>{
        const point=throat(station+.008*(along-.5),ratio,1)
        point[2]-=.002*Math.sin(Math.PI*along)
        return point
      }).name='gt3-center-edge'
    }
    // Neighbouring wires share a staggered junction on the curved intake.
    const joints=Array.from({length:rows+1},(_,row)=>Array.from({length:columns+1},(_,column)=>{
      const stagger=(column+row)%2?-.163:.163
      const height=row===0||row===rows?row:row+stagger
      return vec(throat(column/columns,height/rows,.41))
    }))
    const wires=columns*(rows-1)+Math.floor((columns-1)*rows/2)
    const positions=new T.BufferAttribute(new Float32Array(8*wires*3),3)
    const indices=new Uint16Array(24*wires)
    const direction=new T.Vector3(),horizontal=new T.Vector3(),vertical=new T.Vector3()
    let offset=0,cursor=0
    const wire=(start,end)=>{
      direction.subVectors(end,start).normalize()
      horizontal.set(-direction.y,direction.x,0).setLength(.0011)
      vertical.crossVectors(horizontal,direction)
      for(let corner=0;corner<4;corner++){
        const first=offset+2*corner,second=offset+2*((corner+1)%4)
        const normal=corner%2?vertical:horizontal
        if(corner>=2)normal.negate()
        positions.setXYZ(first,start.x+normal.x,start.y+normal.y,start.z+normal.z)
        positions.setXYZ(first+1,end.x+normal.x,end.y+normal.y,end.z+normal.z)
        indices[cursor++]=first
        indices[cursor++]=first+1
        indices[cursor++]=second
        indices[cursor++]=second
        indices[cursor++]=first+1
        indices[cursor++]=second+1
      }
      offset+=8
    }
    for(let row=0;row<rows;row++)for(let column=0;column<columns;column++){
      const point=joints[row][column]
      if(row>0)wire(point,joints[row][column+1])
      if(column>0&&(column+row)%2===0)wire(point,joints[row+1][column])
    }
    const grille=new T.BufferGeometry()
    grille.setAttribute('position',positions)
    grille.setIndex(new T.BufferAttribute(indices,1))
    grille.computeVertexNormals()
    make(grille,graphite).name='gt3-center-mesh'
  }
  if(touring){
    oval(aluminum,cap(1,-2.089,0,0.009),[0.025,0.008,0.033]).rotation.x=-0.377
    oval(amber,cap(1,-2.089,0,0.013),[0.021,0.007,0.027]).rotation.x=-0.377
    if(!low)for(const offsetX of [-0.01,0.01])for(const depth of [-2.098,-2.078])oval(lipstick,cap(Math.sign(offsetX),depth,Math.abs(offsetX),0.02),[0.006,0.003,0.006])
  }else rsCrest(rsTools,cap,lipstick,aluminum)
  const intakeMesh=touring?(low?voidMat:honeycomb(56)):graphite
  if(touring)intakeMesh.userData.panelFollower=true
  for(const side of [-1,1]){
    const mouth=vent(ratio=>side*(0.669-0.051*ratio),ratio=>side*(0.969-0.074*ratio**2),along=>0.128+0.008*along,along=>0.315+(touring?.061:.051)*along,0.017)
    const scoop=(along,ratio,reach)=>{
      const inset=.059*(1-reach)**1.32
      if(touring){
        const curve=.013+.024*(1-along)**4+.013*(1-ratio)**5-.005*ratio**5
        return mouth(mix(inset,1-inset,along),mix(inset,1-inset,ratio),mix(-.006,curve,reach))
      }
      // Single central radiator. The cheeks are unperforated air guides.
      const x=mix(.35*inset,1-.35*inset,along),y=mix(.52*inset,1-.52*inset,ratio)
      const fairing=.003+.024*(1-x)**4+.017*(1-y)**4-.009*ease((y-.764)/.158)+.007*x*x
      return mouth(x,y,fairing+.002*reach)
    }
    const cheek=patch(intakeMesh,25,19,(along,ratio)=>scoop(along,ratio,0))
    cheek.name='gt-radiator'
    if(!touring)cheek.userData.part='rs-nose-fairing'
    if(!low){
      const lip=(along,up)=>scoop(along,up,1)
      const seat=(along,up)=>mouth(1.052*along-.021,1.071*up-.039,-.021)
      const screw=intakeFlange(patch,black,25,19,lip,seat,'gt-duct-flange')
      if(touring)for(const edge of [0,1])for(const row of [.093,.892])screw(fastener,edge,row,edge?.005:.008)
    }
    for(const edge of [0,1]){
      patch(black,25,6,(along,reach)=>scoop(along,edge,reach)).name='gt-duct-wall'
      patch(black,6,19,(reach,ratio)=>scoop(edge,ratio,reach)).name='gt-duct-wall'
      if(touring){
        line(graphite,steps(25,along=>scoop(along,edge,1)),edge&&!low?.006:.005,26)
        line(graphite,steps(19,ratio=>scoop(edge,ratio,1)),edge?.005:.008,20)
      }
    }
    const blinker=(along,ratio,push=0)=>face(-1,side*(0.572+0.322*along+0.024*ratio),0.342+0.027*along+0.025*ratio,0.033+0.008*Math.sin(Math.PI*along)+push)
    patch(lens,25,7,blinker)
    if(low){
      line(black,steps(19,along=>blinker(along,0.854)),0.011,22)
      line(white,steps(19,along=>blinker(mix(0.107,0.862,along),0.344,0.004)),0.005,20)
    }else{
      const seat=(along,ratio,depth)=>blinker(along,ratio,mix(-.048,.008,depth))
      for(const edge of [0,1]){
        patch(graphite,25,3,(along,depth)=>seat(along,edge,depth)).name='gt3-marker-wall'
        patch(graphite,3,7,(depth,ratio)=>seat(edge,ratio,depth)).name='gt3-marker-end'
        line(black,steps(25,along=>seat(along,edge,1)),edge?.004:.002,25)
      }
      patch(clearLens,25,7,(along,ratio)=>blinker(along,ratio,.008+.002*Math.sin(Math.PI*ratio)*Math.sin(Math.PI*along))).name='gt3-marker-cover'
      const channel=(along,ratio,lift)=>blinker(mix(.107,.862,along),ratio,lift)
      patch(aluminum,48,5,(along,ratio)=>channel(along,mix(.131,.762,ratio),.002+.0015*Math.cos(2*Math.PI*ratio)+.0004*Math.cos(12*tau*along))).name='gt3-marker-reflector'
      patch(white,32,4,(along,ratio)=>channel(along,mix(.246,.647,ratio),.004+.001*Math.sin(Math.PI*ratio))).name='gt3-marker-led'
    }
    line(graphite,steps(24,along=>cap(side,mix(-2.175,-2.149,along),mix(0.397,0.798,along),0.002)),0.0017,28)
    if(!touring){
      const base=along=>flank(side,mix(front,-axle-arch,along),floor)
      const outer=along=>offset(base(along),side*(.055+.016*Math.sin(Math.PI*along)),.002+.085*along**2,-.042*(1-along)**5)
      const edge=side>0?1:0,bend=5/36
      const start=splitter(edge,1),before=splitter(edge-side*.012,1)
      const end=outer(bend),after=outer(bend+.001)
      // Match the nose tangent at the leading edge and the upsweep at the wheel.
      const rimAt=along=>{
        if(along>=bend||low)return outer(along)
        const t=along/bend
        return start.map((value,axis)=>{
          const entry=(value-before[axis])*1.72
          const exit=(after[axis]-end[axis])*bend/.001
          return mix(value,end[axis],ease(t))+t*(1-t)*mix(entry,-exit,t)
        })
      }
      const winglet=(along,ratio)=>interpolate(base(along),rimAt(along),ratio)
      const shoulder=along=>flank(side,mix(front,-axle-arch,along),.189+.113*along**2,.002)
      patch(graphite,36,9,winglet).name='gt3-splitter-corner'
      patch(black,36,6,(along,ratio)=>interpolate(rimAt(along),shoulder(along),ratio)).name='gt3-splitter-wall'
      if(low)line(black,steps(24,rimAt),.012,26)
      else{
        const rim=steps(36,rimAt)
        if(side<0)splitterEdge.push(...rim.reverse(),...steps(80,along=>splitter(along,1)).slice(1))
        else line(black,[...splitterEdge,...rim.slice(1)],.012,132).name='gt3-splitter-rim'
        for(const end of [0,1]){
          const cap=new T.BufferGeometry()
          cap.setAttribute('position',new T.Float32BufferAttribute([...base(end),...shoulder(end),...rimAt(end)],3))
          cap.computeVertexNormals()
          make(cap,black).name='gt3-splitter-end'
        }
      }
      patch(graphite,32,13,(along,ratio)=>{
        const depth=mix(-2.207+ratio*0.094,-axle-arch-0.004,along)
        return flank(side,depth,0.129+0.087*along**2+ratio*(0.126+0.128*along**2),0.006+0.007*ratio)
      })
    }
    const headlight=(right,vertical,elevation=0)=>{
      const depth=-1.946+0.166*vertical+0.037*right
      const position=0.687+0.134*right+0.021*vertical
      const distance=Math.hypot(right,vertical)
      const correction=0.027*ease((1.036-distance)*4.8)-0.007*bell((distance-1.139)*7)
      return cap(side,depth,position,correction+elevation)
    }
    const radial=(angle,distance,extra=0)=>headlight(Math.cos(angle)*distance,Math.sin(angle)*distance,0.005-0.024*ease((1-distance)*4.6)+extra)
    const cover=(around,ratio)=>headlight(Math.cos(tau*around)*ratio,Math.sin(tau*around)*ratio,.008+.013*(1-ratio**2))
    roundGrid(patch,lens,low?62:60,low?21:18,(along,ratio)=>radial(tau*along,ratio),true).name='gt3-lamp-bed'
    roundGrid(patch,clearLens,60,18,cover,true).name='gt3-lamp-cover'
    if(!low){
      roundGrid(patch,black,60,2,(around,ratio)=>interpolate(radial(tau*around,1),cover(around,1),ratio)).name='gt3-lamp-gasket'
    }
    for(const [ring,material,gauge] of [[1.026,paint,0.006],[0.989,black,0.004],[0.922,aluminum,0.003],[0.758,silver,0.0025]]){
      if(low&&ring<1)continue
      if(low||ring>=1)line(material,steps(42,along=>radial(tau*along,ring,0.003)),gauge,51)
      else{
        const band=ring<.8?aluminum:material
        roundGrid(patch,band,60,4,(around,ratio)=>{
          const radius=ring+gauge*(2*ratio-1)/.147
          return radial(tau*around,radius,.0006+gauge*Math.sin(Math.PI*ratio))
        }).name='gt3-lamp-trim'
      }
    }
    for(const across of [-1,1])for(const level of [-1,1]){
      const diode=(around,ratio,lift=0)=>{
        const angle=around*tau
        const shape=value=>touring?value:Math.sign(value)*Math.abs(value)**.719
        const x=ratio*shape(Math.cos(angle)),y=ratio*shape(Math.sin(angle))
        const east=across*(.504+(touring?.222:.191)*x)
        const rise=level*(.301+(touring?.102:.085)*y+.079*x)
        return headlight(east,rise,-0.008+lift)
      }
      if(low)roundGrid(patch,aluminum,29,5,diode,true)
      else roundGrid(patch,aluminum,29,3,(around,ratio)=>diode(around,.873+.127*ratio)).name='gt3-led-seat'
      const emitter=(around,ratio)=>diode(around,ratio*.723,.0085+.0016*(1-ratio**2))
      roundGrid(patch,white,29,5,emitter,true).name='gt3-lamp-led'
      line(black,steps(27,around=>diode(around,1)),0.004,29)
      if(!low){
        roundGrid(patch,aluminum,29,3,(around,ratio)=>diode(around,.723+.15*ratio,.0085*(1-ratio))).name='gt3-led-bezel'
        for(const split of [-.066,.066]){
          const x=-Math.sin(tau*split),span=Math.cos(tau*split)
          line(silver,steps(4,along=>{
            const y=span*(2*along-1)
            return emitter(Math.atan2(y,x)/tau,Math.hypot(x,y))
          }),.00073,4)
        }
      }
    }
    const projector=(around,radius,lift)=>{
      const angle=around*tau,east=radius*Math.cos(angle),rise=radius*Math.sin(angle)
      return headlight(.352*east-.054*rise,.262*rise-.078*east,lift)
    }
    const projectorRing=(material,inner,outer,start,finish,fillet=0)=>{
      roundGrid(patch,material,48,6,(around,ratio)=>projector(around,mix(inner,outer,ratio),mix(start,finish,ratio)+fillet*Math.sin(Math.PI*ratio))).name='gt3-projector-ring'
    }
    projectorRing(black,.923,1,.002,-.018,.002)
    projectorRing(aluminum,.77,.923,.003,.002,.003)
    projectorRing(graphite,.648,.77,-.003,.003,-.001)
    roundGrid(patch,lens,48,15,(around,ratio)=>projector(around,.648*ratio,-.003+.016*(1-ratio**2)),true).name='gt3-projector-glass'
    if(!low){
      if(!touring)rsReflector(rsTools,headlight,aluminum,lens)
      else for(const slope of [-1,1]){
        const reflector=(across,level)=>headlight((across-0.5)*(0.551+0.384*level),slope*(0.419+0.261*level),-0.009+0.008*level)
        patch(graphite,22,9,reflector)
        line(aluminum,steps(18,across=>reflector(across,0.866)),0.0028,20)
        for(let rib=1;rib<14;rib++)line(aluminum,steps(8,level=>reflector(rib/14,level)),0.0012,8)
      }
      for(const [radius,lift] of [[.65,-.003],[.811,.005],[.919,.002]])line(silver,steps(48,along=>projector(along,radius,lift)),.0009,48)
      for(let tooth=0;tooth<24;tooth++){
        const angle=tooth/24
        patch(black,2,3,(along,ratio)=>projector(angle+.014*along,.834+.053*ratio,.0057-.00073*ratio))
      }
      for(const quadrant of [-1,1]){
        const rib=(along,ratio)=>{
          const radius=.41+.285*ratio,angle=quadrant*.103*(2*along-1)+(quadrant===1?0:Math.PI)
          return radial(angle,radius,.008+.003*Math.sin(Math.PI*along))
        }
        patch(graphite,10,9,rib)
        line(aluminum,steps(12,along=>rib(along,.613)),.0013,13)
      }
    }
    const archReturn=station=>{
      const archLine=z=>{
        const radius=arch+.029
        return frontRadius+.005+Math.sqrt(Math.max(0,radius*radius-(z+axle)**2))
      }
      const insert=(u,t)=>{
        const z=station(u),top=edgeHeight(z),height=mix(top,archLine(z),t)
        return flank(side,z,height,.004+.0027*Math.sin(Math.PI*t))
      }
      patch(graphite,28,5,insert).name='rs-duct-arch-face'
      const taper=(along,t)=>{
        const root=station(1),z=mix(root,-axle+.304,along)
        const bottom=archLine(z),width=edgeHeight(root)-archLine(root)
        const span=width*(1-.963*ease(along))
        const push=.004+.0027*Math.sin(Math.PI*t)-.007*along**8
        return flank(side,z,bottom+(1-t)*span,push)
      }
      patch(graphite,14,5,taper).name='rs-duct-arch-tip'
      if(low)return
      for(const shape of [insert,taper]){
        patch(black,shape===insert?28:14,1,(along,t)=>offset(shape(along,1),-side*.01*t)).name='rs-duct-arch-edge'
      }
      patch(black,14,1,(along,t)=>offset(taper(along,0),-side*.01*t)).name='rs-duct-arch-edge'
      patch(black,1,5,(t,ratio)=>offset(insert(0,ratio),-side*.01*t)).name='rs-duct-arch-edge'
    }
    gt3Outlets({side,touring,low,patch,line,black,voidMat,graphite,archReturn})
    if(!touring){
      rsSideBlade(rsTools,side,doorStart,false)
      rsSideBlade(rsTools,side,axle+rearArch,true)
    }else if(!low)line(amber,steps(10,along=>flank(side,mix(-1.85,-1.69,along),0.421+along*0.016,0.006)),0.009,12)
  }
  const tail=(along,ratio,push=0)=>{
    const across=2*along-1
    const bottom=0.691-0.041*ease((Math.abs(across)-0.567)/0.073)+0.033*across**6
    return face(1,across,mix(bottom,0.768+0.013*across**2,ratio),0.011+push)
  }
  const strip=(along,ratio,push=0)=>{
    const across=2*along-1
    return face(1,across,0.733+0.019*across**4+0.016*ratio,0.021+push)
  }
  patch(lens,132,13,tail)
  const rolledBrow=!touring&&!low
  patch(paint,114,8,(along,ratio)=>{
    const span=2*along-1
    if(rolledBrow){
      const reach=Math.abs(span)*.933-.012*span**8
      return rsBrow(tail(along,1),top(Math.sign(span),rear,reach),ratio)
    }
    const point=interpolate(tail(along,1),top(Math.sign(span),rear,Math.abs(span)*0.933),ratio)
    point[1]+=0.009*Math.sin(ratio*Math.PI)
    return point
  })
  if(low)patch(red,100,4,strip)
  else{
    patch(lipstick,128,6,(along,ratio)=>strip(along,mix(-.17,1.17,ratio),-.008+.007*Math.sin(Math.PI*ratio))).name='gt3-tail-channel'
    patch(red,128,6,(along,ratio)=>strip(along,ratio,.003*Math.sin(Math.PI*ratio))).name='gt3-tail-guide'
  }
  line(lipstick,steps(73,along=>strip(along,-0.082,0.001)),0.0026,81)
  line(black,steps(108,along=>tail(along,0,0.001)),0.005,113)
  line(black,steps(74,along=>tail(along,1,0.003)),0.005,86)
  const rearCover=(along,ratio)=>tail(along,ratio,.004+.013*Math.sin(Math.PI*ratio)**.439)
  if(!low){
    patch(clearLens,128,11,rearCover).name='gt3-tail-cover'
    for(const edge of [0,1]){
      patch(graphite,128,1,(along,reach)=>tail(along,edge,mix(-.015,.004,reach))).name='gt3-tail-seat'
    }
  }
  if(!touring&&low){
    // Distant cars keep a single coarse deck with a shallow overlay.
    const sectionRows=[
      [0,2.066,0],[.125,2.115,.004],[.298,2.169,.0215],
      [.459,2.217,.049],[.528,2.237,.056],[.571,2.244,.0567],
      [.614,2.246,.0541],[.683,2.24,.045],[.869,2.214,.015],
      [.94,2.213,.005],[1,2.225,0]
    ]
    patch(paint,68,32,(along,t)=>{
      const span=Math.sin(Math.PI*(along-.5))
      const width=.458+.064*ease(t/.54)+.008*ease((t-.73)/.27)
      const fade=Math.sqrt(Math.max(0,1-span**16))
      const depth=section(sectionRows,t,1)-.014*span**6
      const height=section(sectionRows,t,2)*fade-.0014
      return cap(span<0?-1:1,depth,Math.abs(span)*width,height)
    }).name='rs-ducktail'
  }else if(fixedWing){
    const lip=(along,chord,edge)=>{
      const across=2*along-1,fade=Math.sqrt(Math.max(0,1-across**8))
      const depth=mix(2.124,2.252,chord)
      const height=fade*(0.029*chord**2+0.003)*edge
      return cap(across<0?-1:1,depth,Math.abs(across)*(0.736+0.029*chord),height-0.001)
    }
    patch(paint,76,14,(along,chord)=>lip(along,chord,1))
    patch(paint,76,6,(along,edge)=>lip(along,1,edge))
    line(graphite,steps(76,along=>lip(along,1,1)),0.0026,78)
  }
  const valance=(along,ratio)=>{
    const across=2*along-1
    const shoulder=ease((Math.abs(across)-0.706)/0.182)
    const height=mix(0.227-0.113*shoulder,0.298-0.059*shoulder,ratio)
    const point=face(1,across,height,0.011+0.014*ratio**5)
    point[2]-=0.018*(1-ratio)**2*(1-shoulder)
    return point
  }
  patch(graphite,68,13,valance)
  line(black,steps(61,along=>valance(along,1)),0.011,65)
  const apron=(along,ratio)=>{
    const across=(2*along-1)*(0.974-0.037*ratio**3)
    const shoulder=ease((Math.abs(across)-0.706)/0.182)
    const depth=0.014+0.038*ease((Math.abs(across)-0.349)/0.074)*Math.sin(ratio*Math.PI)**0.57
    const height=mix(0.289-0.069*shoulder,0.515+0.011*across**2,ratio)
    return face(1,across,height,depth)
  }
  patch(graphite,106,25,apron)
  line(black,steps(71,along=>apron(along,1)),0.006,74)
  if(!low&&!touring)for(const side of [-1,1])rsBumperEdge(rsTools,apron,face,side)
  if(touring){
    slab(graphite,[0,0.405,2.29],[0.512,0.144,0.015])
    slab(black,[0,0.405,2.299],[0.498,0.131,0.007])
    letterwork(white,[0,0.405,2.304],0.0093,[1,0,0],[0,1,0],[0,0,1])
    if(fixedWing)letterwork(graphite,[0,0.637,2.297],0.0067,[1,0,0],[0,1,0],[0,0,1])
  }else{
    rsPlate(rsTools,silver,lens,apron)
    letterwork(lipstick,[0,.649,0],.0069,[1,0,0],[0,.571,0],[0,0,1],([x,y])=>face(1,x/flank(1,rear,y)[0],y,.0022))
    if(!low)rsTailLetters(rsTools,aluminum,face)
  }
  const surround=(around,span)=>{
    const angle=tau*around,shape=value=>Math.sign(value)*Math.abs(value)**0.464
    return [shape(Math.cos(angle))*0.159*span,0.19+shape(Math.sin(angle))*0.081*span,2.289]
  }
  roundGrid(patch,voidMat,56,8,surround,true)
  line(black,steps(54,around=>surround(around,1)),0.007,57)
  if(!low&&touring){
    const glyphs=[['0004444202'],['0004444000'],['00044442022240'],['004042020444'],['44040040'],['0004','4044','0242'],['40000444','0242']]
    for(const [index,strokes] of glyphs.entries())for(const stroke of strokes){
      const points=stroke.match(/../g).map(pair=>face(1,(index-3)*0.088+(Number(pair[0])-2)*0.015,0.682+Number(pair[1])*0.008,0.029))
      for(let part=1;part<points.length;part++)line(aluminum,[points[part-1],points[part]],0.0037)
    }
  }
  const screen=low?voidMat:honeycomb(93,'xz')
  screen.userData.panelFollower=true
  const liner=low?graphite:steel(0xffffff,.66,.34)
  const oxidation=[0x8d8881,0x795942,0x463540,0x2c3748,0x202123,0x131417,0x08090b].map(color=>new T.Color(color))
  if(!low)liner.vertexColors=true
  for(const side of [-1,1]){
    const pipeX=side*0.069
    const pipe=(around,radius,depth)=>[pipeX+Math.cos(tau*around)*radius,0.19+Math.sin(tau*around)*radius,depth]
    const coating=car.id===60?silver:graphite
    roundGrid(patch,coating,48,6,(around,ratio)=>pipe(around,0.056+0.0018*Math.sin(Math.PI*ratio),2.315-0.061*ratio))
    roundGrid(patch,car.id===60?silver:aluminum,48,8,(around,ratio)=>pipe(around,0.054+0.002*Math.cos(Math.PI*ratio),2.315+0.0023*Math.sin(Math.PI*ratio))).name='outlet-rim'
    const throat=(around,ratio)=>pipe(around,0.052-0.006*ratio-0.0014*Math.sin(Math.PI*ratio),2.315-0.024*ratio)
    const wall=roundGrid(patch,liner,48,12,throat)
    wall.name='gt3-outlet-wall'
    roundGrid(patch,voidMat,48,4,(around,ratio)=>pipe(around,0.046*ratio,2.2898+0.0012*ratio),true).name='outlet-bore'
    if(!low){
      const colors=new T.BufferAttribute(new Float32Array(wall.geometry.attributes.position.count*3),3)
      const tint=new T.Color()
      for(let row=0;row<=12;row++)for(let column=0;column<=48;column++){
        const phase=tau*column/48,variation=.027*Math.sin(phase*3)+.015*Math.cos(phase*5)
        const stage=clamp(row/12+variation)*(oxidation.length-1),index=Math.min(Math.floor(stage),oxidation.length-2)
        tint.copy(oxidation[index]).lerp(oxidation[index+1],stage-index)
        colors.setXYZ(row*49+column,tint.r,tint.g,tint.b)
      }
      wall.geometry.setAttribute('color',colors)
      line(aluminum,steps(48,around=>pipe(around,0.0578,2.301)),0.0012,48)
      line(graphite,steps(48,around=>throat(around,.46)),0.0009,48)
      line(graphite,steps(6,ratio=>throat(.69,ratio)),.00062,8)
    }
    const floorPanel=(along,ratio)=>{
      const distance=mix(0.176,0.682,ratio)
      return [side*distance,0.097+0.147*along**1.73-0.043*ratio**6,1.782+along*(0.519-0.089*ratio**2)]
    }
    const tray=patch(black,28,23,floorPanel)
    tray.name='diffuser-floor'
    line(black,steps(20,ratio=>floorPanel(1,ratio)),0.009,23)
    const diffuserEdge=(along,ratio)=>{
      const start=floorPanel(along,1),end=valance(0.5+side*0.496,0)
      return interpolate(start,[end[0],end[1],end[2]-0.424*(1-along)],ratio)
    }
    patch(black,28,9,diffuserEdge).name='diffuser-side'
    patch(graphite,13,12,(along,ratio)=>interpolate(diffuserEdge(1,along),valance(0.5+side*mix(0.409,0.496,along),0.926),ratio))
    patch(black,19,7,(along,ratio)=>interpolate(floorPanel(1,along),valance(0.5+side*mix(0.107,0.409,along),0.424),ratio))
    patch(black,11,7,(along,ratio)=>interpolate(floorPanel(along,0),[side*0.156,0.118,1.782+0.505*along],ratio))
    for(const station of [.018,.319,.638]){
      const fin=(along,ratio)=>{
        const point=floorPanel(along*(1-0.075*(1-ratio)),station)
        point[0]+=side*.013*(1-ratio)*along
        point[1]=mix(0.085+0.012*station,point[1],ratio)
        return point
      }
      diffuserBlade({grid:patch,carbon:black,grate:graphite},fin,.008,low,tray)
    }
    const lowerSide=(along,ratio)=>{
      const depth=mix(1.634,rear,along),height=0.093+ratio*(0.104+0.183*along**2)
      return flank(side,depth,height,0.017+0.023*(1-ratio)**3)
    }
    patch(graphite,33,10,lowerSide)
    line(black,steps(24,along=>lowerSide(along,0)),0.012,24)
    patch(black,8,10,(along,ratio)=>interpolate(lowerSide(1,ratio),valance(side===1?1:0,ratio),along))
    patch(black,9,7,(along,ratio)=>interpolate(lowerSide(1,0),diffuserEdge(1,along),ratio))
    const sideLamp=(along,ratio)=>{
      const depth=mix(1.878+0.137*(1-ratio)**2,rear,along)
      const level=mix(0.698-0.013*along,0.778+0.003*along,ratio)
      return flank(side,depth,level,0.004+0.009*along)
    }
    patch(lens,31,11,sideLamp)
    patch(paint,32,rolledBrow?8:9,(along,ratio)=>{
      if(rolledBrow){
        const end=top(side,mix(1.878,rear,along)-.018*along**6,mix(.976,.933,along))
        return rsBrow(sideLamp(along,1),end,ratio)
      }
      const start=sideLamp(along,1),end=top(side,mix(1.878,rear,along),mix(0.976,0.933,along))
      const point=interpolate(start,end,ratio)
      point[1]+=0.009*Math.sin(ratio*Math.PI)*along
      return point
    })
    patch(paint,6,8,(along,ratio)=>{
      if(rolledBrow){
        const start=rsLampTurn(sideLamp(1,1),tail(side>0?1:0,1),along)
        return rsBrow(start,rsBrowCorner(side,top,rear,along),ratio)
      }
      const point=interpolate(interpolate(sideLamp(1,1),tail(side>0?1:0,1),along),top(side,rear,0.933),ratio)
      point[1]+=0.009*Math.sin(ratio*Math.PI)
      return point
    })
    line(black,steps(27,along=>sideLamp(along,1)),0.004,31)
    const outboard=side>0?1:0
    patch(lens,5,11,(along,ratio)=>interpolate(sideLamp(1,ratio),tail(outboard,ratio),along))
    if(low){
      line(red,steps(18,along=>sideLamp(0.287+0.713*along,0.769)),0.007,20)
      line(red,[sideLamp(1,0.769),strip(side>0?1:0,0.5)],0.007)
      const tailEnd=(along,level)=>tail(0.5+side*(0.316+0.173*along),level,0.012)
      line(lipstick,steps(17,along=>tailEnd(along,0.292+0.113*along)),0.008,21)
      line(aluminum,steps(17,along=>tailEnd(along,0.163+0.067*along)),0.003,21)
    }else{
      const sideCover=(along,ratio)=>{
        const thickness=.003+.008*Math.sin(Math.PI*ratio)**.56
        return offset(sideLamp(along,ratio),side*thickness)
      }
      const cornerCover=(along,ratio)=>{
        if(!touring)return rsLampTurn(sideCover(1,ratio),rearCover(outboard,ratio),along)
        const point=interpolate(sideCover(1,ratio),rearCover(outboard,ratio),along)
        const arch=.006*Math.sin(Math.PI*along)
        return offset(point,side*arch,0,arch)
      }
      patch(clearLens,31,11,sideCover).name='gt3-tail-side-cover'
      patch(clearLens,6,11,cornerCover).name='gt3-tail-corner-cover'
      for(const edge of [0,1]){
        patch(graphite,31,1,(along,reach)=>interpolate(offset(sideLamp(along,edge),-side*.016),sideCover(along,edge),reach)).name='gt3-tail-side-seat'
        patch(graphite,6,1,(along,reach)=>{
          const seat=interpolate(offset(sideLamp(1,edge),-side*.016),tail(outboard,edge,-.015),along)
          return interpolate(seat,cornerCover(along,edge),reach)
        }).name='gt3-tail-corner-seat'
      }
      patch(graphite,1,11,(reach,ratio)=>interpolate(offset(sideLamp(0,ratio),-side*.007),sideCover(0,ratio),reach)).name='gt3-tail-side-end'
      const sideGuide=(along,ratio)=>{
        const point=sideLamp(.287+.713*along,.769+.158*(ratio-.5))
        point[0]+=side*(.003+.003*Math.sin(Math.PI*ratio))
        return point
      }
      patch(red,24,6,sideGuide).name='gt3-tail-side'
      patch(red,6,6,(along,ratio)=>{
        const end=strip(side>0?1:0,ratio,.003*Math.sin(Math.PI*ratio))
        if(!touring)return rsLampTurn(sideGuide(1,ratio),end,along)
        const point=interpolate(sideGuide(1,ratio),end,along)
        return offset(point,side*.004*Math.sin(Math.PI*along),0,.005*Math.sin(Math.PI*along))
      }).name='gt3-tail-corner'
      const cells=19
      const bank=(along,ratio,lift)=>{
        const taper=.57+.43*ease(along*8)*ease((1-along)*8)
        const level=.328+.088*along+ratio*taper
        return tail(.5+side*(.316+.173*along),level,lift)
      }
      patch(graphite,38,6,(along,ratio)=>bank(along,mix(-.222,.182,ratio),.001+.003*Math.sin(Math.PI*ratio))).name='gt3-tail-socket'
      patch(aluminum,76,3,(along,ratio)=>bank(along,mix(-.19,-.133,ratio),.004+.002*Math.sin(Math.PI*ratio)+.001*Math.cos(tau*cells*along))).name='gt3-tail-prisms'
      patch(lipstick,38,6,(along,ratio)=>bank(along,mix(-.103,.128,ratio),.004+.004*Math.sin(Math.PI*ratio))).name='gt3-tail-reflector'
      if(!touring)rsLampBank(rsTools,bank,cells)
      for(let diode=0;diode<cells;diode++){
        patch(red,4,4,(across,ratio)=>{
          const along=(diode+.5+(across-.5)*(.62+.18*Math.sin(Math.PI*ratio))+.09*(ratio-.5))/cells
          return bank(along,mix(-.067,.093,ratio),.0085+.002*Math.sin(Math.PI*across)*Math.sin(Math.PI*ratio))
        }).name='gt3-tail-emitter'
      }
      if(touring){
        for(let optic=0;optic<4;optic++)line(aluminum,steps(11,ratio=>sideLamp(0.065+optic*0.055,0.141+ratio*0.711)),0.0025,13)
      }else{
        rsQuarterJoint(rsTools,side,axle,rearArch,rearRadius,sideLamp)
        rsLampCavity(rsTools,side,bank,tail,rearCover,sideLamp,sideCover)
        rsSideOptics(rsTools,side,sideLamp,sideGuide)
        // Four shallow flutes extend around the corner below the smoked
        // lens. Only the red guide and its LED bank receive brake input.
        const prism=(u,t,extra)=>{
          const angle=.031+.232*u+.009*Math.sin(Math.PI*t)
          const height=.123+.732*t+.024*u
          const thickness=.0017+.0014*(1-Math.cos(tau*4*u))
          return offset(sideLamp(angle,height),side*(thickness+extra))
        }
        patch(graphite,24,9,(u,t)=>prism(u,t,0)).name='rs-tail-flutes'
        for(let n=0;n<4;n++)patch(aluminum,2,9,(u,t)=>prism((n+.414+.084*u)/4,t,.00064)).name='rs-tail-flute-edge'
      }
      for(const distance of [0.426,0.587]){
        const sensor=(around,radius,depth)=>{
          const angle=tau*around
          const along=.5+side*(distance*.5+.0125*radius*Math.cos(angle))
          const up=.525+.082*radius*Math.sin(angle)
          return offset(apron(along,up),0,0,depth)
        }
        roundGrid(patch,black,24,4,(around,ratio)=>sensor(around,.814+.186*ratio,.004-.0055*ratio**2)).name='gt3-sensor-seal'
        roundGrid(patch,graphite,24,4,(around,ratio)=>sensor(around,.814*ratio,.004+.0013*(1-ratio**4)),true).name='gt3-sensor'
      }
    }
    const reflector=(along,ratio,lift=.013)=>{
      const station=.5+side*(.341+along*.139)
      const level=.338+.005*along+.023*ratio+.009*along**4
      const start=apron(station,0)[1],end=apron(station,1)[1]
      let up=(level-start)/(end-start)
      // The apron narrows toward the shoulder. Solve for the actual mounting height.
      up+=(level-apron(station,up)[1])/(end-start)
      return offset(apron(station,up),0,0,lift)
    }
    if(low)patch(lipstick,17,5,reflector)
    else{
      patch(lipstick,48,5,(along,ratio)=>reflector(along,ratio,.013+.0018*Math.sin(Math.PI*ratio)+.00046*Math.cos(tau*16*along))).name='gt3-reflector-prisms'
      for(const edge of [0,1]){
        patch(black,24,2,(along,reach)=>reflector(along,edge,mix(-.003,.0135,reach))).name='gt3-reflector-seat'
        patch(black,2,5,(reach,ratio)=>reflector(edge,ratio,mix(-.003,.0135+.0018*Math.sin(Math.PI*ratio),reach))).name='gt3-reflector-end'
      }
    }
    line(black,steps(12,along=>reflector(along,0)),.005,15)
    const grilleWidth=along=>.504-.039*along-.04*along**7
    const exhaustGrille=(across,along,lift=0)=>{
      const depth=mix(1.686,1.956,along),lateral=grilleWidth(along)*across
      const point=crown(side,depth,lateral/section(cabinStations,depth,2))
      const deck=cap(side,point[2],lateral)
      const height=cap(side,2*point[2]-deck[2],lateral)[1]
      point[1]=.5*(height+point[1]+Math.hypot(height-point[1],.009))+.005+lift
      return point
    }
    patch(screen,26,17,exhaustGrille).name='gt3-deck-screen'
    for(const edge of [0,1])line(graphite,steps(24,across=>exhaustGrille(across,edge,0.004)),0.005,27)
    line(graphite,steps(18,along=>exhaustGrille(1,along,0.004)),0.005,19)
    centreStop({patch,make,trace:(x,along,lift)=>exhaustGrille(x/grilleWidth(along),along,lift),
      low,graphite,black,lipstick,red})
    for(let slat=0;slat<9;slat++){
      const clipped=car.id!==60&&slat>=5&&slat<=7
      const vane=(ratio,span)=>{
        const along=mix(clipped?.894:.015,.982,span)
        const taper=.68+.32*Math.sin(Math.PI*span)
        const center=.073+.048*slat+.003*slat/8-.012*along-.049*along**7*slat/8
        const angle=mix(-Math.PI/2,Math.PI/2,ratio)
        const shift=.011*taper*Math.sin(angle)
        const lift=(clipped?.014:.024)*taper*Math.cos(angle)-.0018
        return exhaustGrille((center+shift)/grilleWidth(along),along,lift)
      }
      patch(graphite,10,clipped?6:18,vane).name='gt3-deck-vane'
      if(!low)for(const end of [0,1])patch(black,10,2,(ratio,height)=>interpolate(interpolate(vane(0,end),vane(1,end),ratio),vane(ratio,end),height))
    }
    if(!low){
      for(let strip=0;strip<9;strip++)line(graphite,steps(12,ratio=>crown(side,0.869+strip*0.067,ratio*0.951,0.002)),0.001,15)
    }
  }
  let wingSeat
  const wing=(level,chord,slope,base,span,moving=false)=>{
    const sectionPoint=(along,around)=>{
      const across=along*2-1,angle=around*tau,depth=0.5-0.5*Math.cos(angle)
      const camber=-0.017*Math.sin(Math.PI*depth)+0.012*across**2
      const inset=moving?.053*(1-ease((Math.abs(Math.abs(across*span)-.358)-.038)/.036)):0
      return [across*span,level+slope*depth+camber+0.017*Math.sin(angle)*(1-depth*0.74),base+chord*depth+0.035*across**2+inset*(1-depth)]
    }
    if(moving){
      const stops=[-span,-.432,-.396,-.32,-.284,.284,.32,.396,.432,span]
      for(const [index,left] of stops.slice(0,-1).entries()){
        const right=stops[index+1]
        const width=right-left,divisions=width<.1?6:Math.ceil(width/.043)
        patch(graphite,divisions,28,(along,around)=>sectionPoint(.5+.5*mix(left,right,along)/span,around)).name='rs-flap'
      }
      for(const side of [-1,1]){
        const sidePlate=(along,rise,push)=>{
          const root=[side*(.358+push),1.203+.004*rise,2.035]
          const tip=sectionPoint(.5+.5*root[0]/span,.098+.05*rise)
          tip[1]-=.002
          return interpolate(root,tip,along)
        }
        for(const edge of [-1,1]){
          patch(graphite,11,4,(along,rise)=>sidePlate(along,rise,.007*edge)).name='rs-flap-yoke'
          patch(graphite,11,4,(along,ratio)=>sidePlate(along,(edge+1)/2,.014*(ratio-.5))).name='rs-flap-yoke'
        }
      }
    }else patch(touring?graphite:paint,40,28,sectionPoint).name='gt3-main-wing'
    if(!moving)wingSeat=(east,depth,lift=0)=>{
      const lateral=east/span
      const station=clamp((depth-base-.035*lateral**2)/chord)
      const around=Math.acos(1-2*station)/tau
      return offset(sectionPoint((1+lateral)/2,around),0,lift)
    }
    if(moving)for(const edge of [0,1]){
      patch(graphite,14,3,(along,ratio)=>interpolate(sectionPoint(edge,.5*along),sectionPoint(edge,1-.5*along),ratio)).name='rs-wing-cap'
    }
    line(black,steps(24,along=>sectionPoint(along,0.5)),0.006,27)
  }
  let upperWing
  if(fixedWing){
    wing(1.071,0.266,0.041,1.919,0.795)
    for(const side of [-1,1]){
      const tip=(along,ratio,push=0)=>{
        const edge=1.922+0.022*(1-ratio)**2+0.015*ratio**3
        const height=1.047+0.008*(1-along)**3+0.029*along
        return [side*(0.795+push),height+ratio*(0.055+0.048*along),mix(edge,2.22+0.015*ratio,along)]
      }
      for(const edge of [0,1]){
        patch(graphite,26,8,(along,ratio)=>tip(along,ratio,(edge-.5)*.012)).name='gt3-wing-plate'
        patch(black,26,2,(along,ratio)=>tip(along,edge,(ratio-.5)*.012))
        patch(black,12,2,(along,ratio)=>tip(edge,along,(ratio-.5)*.012))
      }
      if(!low)for(const along of [.18,.8])fastener(tip(along,.37,.006),[side,0,0],.004)
    }
    parent.userData.hasRearWing=true
  }else if(touring){
    const deck=(along,chord,rise=0)=>{
      const span=along*2-1,depth=1.983+0.262*chord
      return cap(span<0?-1:1,depth,Math.abs(span)*(0.655+0.039*chord),rise+0.008+chord**4*0.023)
    }
    patch(voidMat,72,10,(along,chord)=>deck(along,chord,-0.004-0.023*chord**4)).name='touring-recess'
    const start=parent.children.length
    patch(paint,72,15,(along,chord)=>deck(along,chord,0.011))
    patch(graphite,72,10,deck).name='touring-underwing'
    for(const edge of [0,1]){
      patch(paint,72,3,(along,amount)=>deck(along,edge,amount*0.011))
      patch(paint,15,3,(chord,amount)=>deck(edge,chord,amount*0.011))
      line(black,steps(24,chord=>deck(edge,chord)),0.003,25)
    }
    line(graphite,steps(56,along=>deck(along,1,0.012)),0.005,58)
    upperWing=parent.children.slice(start)
  }else{
    wing(1.157,0.233,0.043,1.795,0.892)
    const upperStart=parent.children.length
    wing(1.203,0.165,0.073,2.035,0.878,true)
    upperWing=parent.children.slice(upperStart)
  }
  if(car.id!==60)for(const side of [-1,1]){
    const seatDepth=fixedWing?2.043:1.968
    const seatPoint=wingSeat(.358*side,seatDepth,.011)
    const support=fixedWing?[
      [0.334*side,0.826,1.757],[0.342*side,0.955,1.824],[0.353*side,1.076,1.868],
      [0.358*side,1.125,1.912],[0.358*side,1.13,1.974],[0.358*side,1.124,seatDepth-.008],seatPoint
    ]:[
      [0.334*side,0.844,1.757],[0.344*side,1.047,1.803],[0.357*side,1.138,1.767],
      [0.358*side,1.19,1.786],[0.358*side,1.21,1.844],[0.358*side,1.222,seatDepth-.006],seatPoint
    ]
    const profileLine=new T.CatmullRomCurve3(support.map(vec))
    const wingMount=(along,edge,face)=>{
      const point=profileLine.getPoint(along),direction=profileLine.getTangent(along)
      const width=(edge-0.5)*(0.043+0.096*(1-along)**5)
      const depth=point.z+direction.y*width
      const lower=wingSeat(point.x+face*.013,depth,.008)
      return [point.x+face*0.013,mix(point.y-direction.z*width,lower[1],ease((along-.934)/.066)),depth]
    }
    if(!fixedWing&&!low)rsSwanNeck(rsTools,wingMount,side,fastener)
    else for(const face of [-1,1]){
      patch(graphite,45,2,(along,ratio)=>wingMount(along,ratio,face)).name='gt3-swan-neck'
      patch(black,45,2,(along,ratio)=>wingMount(along,face===1?1:0,2*ratio-1))
    }
    const foot=(around,scale,rise)=>{
      const signed=value=>Math.sign(value)*Math.abs(value)**.54
      const angle=tau*around,east=side*(.358+.031*scale*signed(Math.cos(angle)))
      const depth=seatDepth+(fixedWing?.069:.052)*scale*signed(Math.sin(angle))
      return wingSeat(east,depth,rise)
    }
    roundGrid(patch,graphite,40,6,(around,height)=>foot(around,1-.073*height,mix(-.003,.012,height))).name='gt3-swan-pad'
    roundGrid(patch,graphite,40,9,(around,ratio)=>foot(around,.927*ratio,.012+.002*(1-ratio**2)),true).name='gt3-swan-top'
    if(!low)for(const along of [-1,1])for(const across of [-1,1]){
      const anchor=wingSeat(side*(.358+.019*across),seatDepth+.035*along,.013)
      fastener(anchor,[0,1,-.17],.0045)
    }
    oval(black,[0.335*side,0.898,1.761],[0.06,0.043,0.146]).name='gt3-wing-foot'
    if(fixedWing){
      if(!low){
        for(const along of [.17,.39,.61,.83])oval(black,wingMount(.78+along*.15,.45,side),[.003,.0036,.0036])
        for(const along of [.28,.78])fastener(wingMount(along,.5,side),[side,0,0],.005)
      }
      continue
    }
    const brace=(along,ratio,push=0)=>{
      const height=1.261+0.024*Math.sin(Math.PI*along)-0.011*along
      const seat=.032*bell((along-.25)/.15)*(1-ratio)
      return [side*(0.358+push),height+ratio*(0.026+0.013*along)-0.058*(1-along)**4-seat,1.832+along*0.184]
    }
    for(const center of [-.022,.022]){
      for(const edge of [-1,1]){
        patch(graphite,27,3,(along,ratio)=>brace(along,ratio,center+edge*.004)).name='rs-fixed-brace'
        patch(black,27,3,(along,ratio)=>brace(along,edge>0?1:0,center+.008*(ratio-.5))).name='rs-fixed-brace'
        patch(black,3,3,(rise,span)=>brace(edge>0?1:0,rise,center+.008*(span-.5))).name='rs-fixed-brace'
      }
      if(!low)for(const along of [.081,.282,.513,.836])fastener(brace(along,.562,center+Math.sign(center)*.004),[side*Math.sign(center),0,0],.004)
      line(graphite,[brace(.9,.25,center),[side*(.358+center),1.203,2.035]],.0055).name='rs-fixed-brace'
    }
    line(graphite,[brace(.045,.37,-.024),brace(.045,.37,.024)],.008)
    line(aluminum,[[0.327*side,1.203,2.035],[0.389*side,1.203,2.035]],0.008).name='rs-wing-pivot'
    for(const offset of [-.021,.021]){
      const east=side*(.358+offset)
      oval(graphite,[east,1.203,2.035],[.008,.014,.014])
      if(!low){
        fastener([east+side*.008,1.203,2.035],[side,0,0],.007)
      }
    }
    line(graphite,[[0.358*side,1.206,1.89],brace(.045,.37)],.012)
    const plate=(along,ratio,push=0)=>{
      const forward=1.795+0.037*ratio**2+0.031*(1-ratio)**3
      return [side*(0.891+push),1.068+0.063*(1-along)**2+(0.219-0.083*(1-along)**2)*ratio+0.035*along, mix(forward,2.252+0.029*ratio,along)]
    }
    if(low)patch(graphite,16,9,(along,ratio)=>plate(along,ratio,0.008)).name='gt3-wing-plate'
    else rsEndPlate(rsTools,side,plate,fastener)
    patch(black,16,9,(along,ratio)=>plate(along,ratio,-0.008)).name='gt3-wing-plate'
    for(const boundary of [0,1]){
      patch(graphite,16,2,(along,ratio)=>plate(along,boundary,(ratio-0.5)*0.016))
      patch(graphite,12,2,(along,ratio)=>plate(boundary,along,(ratio-0.5)*0.016))
    }
    if(!low)for(const along of [0.157,0.884])for(const ratio of [0.236,0.817])fastener(plate(along,ratio,-0.008),[-side,0,0],.005)
  }
  const fixedEnd=axle+arch+0.05,ends=[],bounds=new T.Box3()
  const identity=new T.Matrix4(),transformed=new T.Box3()
  const carbonPoint=new T.Vector3()
  for(const mesh of parent.children.slice(startIndex)){
    if(!mesh.isMesh)continue
    if(touring){
      const widthScale=car.width/1.90,heightScale=car.height/1.2934
      mesh.position.x*=widthScale;mesh.position.y*=heightScale
      mesh.scale.x*=widthScale;mesh.scale.y*=heightScale
    }
    mesh.updateMatrix()
    if(mesh.material===paint||mesh.material===doorFilm)carbonPanels(mesh,carbonPoint,car.id)
    const geometry=mesh.geometry
    geometry.computeBoundingBox()
    const local=mesh.matrix.equals(identity)
    const box=local?geometry.boundingBox:transformed.copy(geometry.boundingBox).applyMatrix4(mesh.matrix)
    if(box.min.z>=-fixedEnd&&box.max.z<=fixedEnd)continue
    // Still normalize the vertices as before, but avoid measuring an
    // identical box again when the transform is the identity.
    if(local)geometry.boundingBox=null
    geometry.applyMatrix4(mesh.matrix)
    if(local)geometry.boundingBox=box
    mesh.position.set(0,0,0);mesh.rotation.set(0,0,0);mesh.scale.setScalar(1);mesh.updateMatrix()
    ends.push(geometry);bounds.union(geometry.boundingBox)
  }
  const overhang=car.length/2-fixedEnd
  const frontScale=overhang/(-bounds.min.z-fixedEnd),rearScale=overhang/(bounds.max.z-fixedEnd)
  if(car.id===33)parent.userData.gt3RearFit={fixedEnd,rearScale}
  fitOverhang(ends,fixedEnd,frontScale,rearScale,true)
  if(car.id===33&&!low)bindRSStopOptics(parent,red)
  if(!low)windscreenArms(parent,car,(side,depth,ratio)=>{
    const point=crown(side,depth,ratio)
    if(touring){point[0]*=car.width/1.90;point[1]*=car.height/1.2934}
    return point
  },-0.965,-0.213,0,.741)
  if(fixedWing)return
  const flap=new T.Group()
  if(touring){
    flap.name='Touring retractable spoiler'
    const pivot=0.822
    flap.position.set(0,pivot,fixedEnd+(1.983-fixedEnd)*rearScale)
    for(const mesh of upperWing){
      mesh.geometry.translate(0,-pivot,-flap.position.z)
      flap.add(mesh)
    }
    parent.add(flap)
    const bottom=flap.getObjectByName('touring-underwing')
    const columns=bottom.geometry.index.array[2]-2,rows=bottom.geometry.attributes.position.count/(columns+1)-1
    const linkage=new T.Group()
    linkage.name='touring-spoiler-jacks'
    parent.add(linkage)
    for(const side of [-1,1]){
      const station=columns/2+side*Math.round(.276*columns)
      const joint=new T.Vector3().fromBufferAttribute(bottom.geometry.attributes.position,rows/2*(columns+1)+station)
      const base=joint.clone().add(flap.position)
      const seat=base.clone()
      seat.y-=.013
      base.y-=.168
      const barrel=new T.Mesh(new T.CylinderGeometry(.025,.028,.149,low?8:24),graphite)
      barrel.position.copy(base);barrel.position.y+=.0745
      const guide=new T.Mesh(new T.CylinderGeometry(.031,.031,.009,low?8:24),black)
      guide.position.copy(seat)
      parent.add(barrel,guide)
      if(!low){
        const foot=new T.Mesh(new T.BoxGeometry(.092,.01,.066),graphite)
        foot.position.copy(seat);foot.position.y-=.006
        parent.add(foot)
        for(const sign of [-1,1]){
          oval(aluminum,[seat.x+sign*.038,seat.y,seat.z],[.004,.003,.004])
          const bracket=new T.Mesh(new T.BoxGeometry(.009,.018,.036),black)
          bracket.position.copy(joint);bracket.position.x+=sign*.022
          bracket.position.y-=.006
          flap.add(bracket)
        }
      }
      const pin=new T.Mesh(new T.CylinderGeometry(.007,.007,.059,low?8:18),aluminum)
      pin.rotation.z=Math.PI/2;pin.position.copy(joint);pin.position.y-=.007
      pin.name='touring-spoiler-pin'
      flap.add(pin)
      const post=new T.Mesh(new T.CylinderGeometry(.016,.019,1,low?8:24),graphite)
      post.name='touring-spoiler-rod'
      linkage.add(post)
      post.userData.seat=seat.toArray()
      post.userData.pin=pin.position.toArray()
    }
    bindGT3Wing(parent,flap,linkage)
    return
  }
  flap.name='GT3 RS upper wing'
  flap.position.set(0,1.203,fixedEnd+(2.035-fixedEnd)*rearScale)
  for(const mesh of upperWing){
    mesh.geometry.translate(0,-flap.position.y,-flap.position.z)
    flap.add(mesh)
  }
  parent.add(flap)
  const actuators=new T.Group()
  actuators.name='GT3 RS wing actuators'
  parent.add(actuators)
  const axis=new T.Vector3(0,1,0)
  const tube=(material,diameter,group=actuators)=>{
    const mesh=new T.Mesh(new T.CylinderGeometry(diameter/2,diameter/2,1,low?7:16),material)
    group.add(mesh);return mesh
  }
  const mount=(material,point,group)=>{
    const pin=tube(material,0.017,group)
    pin.position.copy(point);pin.rotation.z=Math.PI/2;pin.scale.y=group===actuators?.055:.03
    pin.name=group===actuators?'rs-wing-bearing':'rs-wing-axle'
  }
  for(const side of [-1,1]){
    const hinge=new T.Vector3(0.358*side,1.243,flap.position.z-0.149)
    const lever=new T.Vector3(hinge.x,0.044,0.031)
    const stem=new T.Vector3(hinge.x,0,0)
    const link=tube(graphite,0.019,flap),leverAxis=lever.clone().sub(stem)
    link.position.lerpVectors(stem,lever,0.5);link.scale.y=leverAxis.length()
    link.quaternion.setFromUnitVectors(axis,leverAxis.normalize())
    mount(aluminum,hinge,actuators);mount(aluminum,lever,flap)
    const barrel=tube(lipstick,0.029),sleeve=tube(graphite,0.031),rod=tube(silver,0.011)
    link.name='rs-wing-link';barrel.name='rs-wing-cylinder';rod.name='rs-wing-rod';sleeve.name='rs-wing-sleeve'
    barrel.scale.y=0.132;sleeve.scale.y=0.008
    barrel.userData.lever=lever.toArray()
  }
  bindGT3Wing(parent,flap,actuators)
}

// Bind fresh movement state to each assembled or cloned GT3 wing. The hinge
// coordinates survive batching, which folds the original pins into the flap.
export function bindGT3Wing(parent,flap,linkage){
  const axis=new T.Vector3(0,1,0)
  if(linkage.name==='touring-spoiler-jacks'){
    const travel=new T.Vector3(),pivot=flap.position.y
    let previous=NaN
    const jacks=linkage.children.map(post=>({post,seat:vec(post.userData.seat),pin:vec(post.userData.pin)}))
    parent.userData.spoiler=flap
    parent.userData.deploy=amount=>{
      if(amount===previous)return
      previous=amount
      flap.rotation.x=-0.172*amount
      flap.position.y=pivot+0.104*amount
      for(const {seat,post,pin} of jacks){
        travel.copy(pin).applyQuaternion(flap.quaternion).add(flap.position).sub(seat)
        post.position.copy(seat).addScaledVector(travel,.5)
        post.scale.y=travel.length()
        post.quaternion.setFromUnitVectors(axis,travel.normalize())
      }
    }
    parent.userData.deploy(0)
    return
  }
  parent.userData.flap=flap
  const rotationAxis=new T.Vector3(1,0,0),controls=[]
  for(let i=0;i<linkage.children.length;i+=4){
    const [bearing,barrel,sleeve,rod]=linkage.children.slice(i,i+4)
    const hinge=bearing.position,lever=vec(barrel.userData.lever)
    const span=new T.Vector3(),length=barrel.scale.y
    controls.push(angle=>{
      span.copy(lever).applyAxisAngle(rotationAxis,angle).add(flap.position).sub(hinge)
      const stroke=span.length()-length
      span.normalize()
      barrel.position.copy(hinge).addScaledVector(span,length*0.5)
      sleeve.position.copy(hinge).addScaledVector(span,length-0.004)
      rod.position.copy(hinge).addScaledVector(span,length+stroke*0.5)
      rod.scale.y=stroke
      barrel.quaternion.setFromUnitVectors(axis,span)
      rod.quaternion.copy(barrel.quaternion);sleeve.quaternion.copy(barrel.quaternion)
    })
  }
  let previousAngle=NaN
  parent.userData.updateStrut=angle=>{
    if(angle===previousAngle)return
    previousAngle=angle
    for(const update of controls)update(angle)
  }
  parent.userData.updateStrut(0)
}

function gt3Cabin({parent,patch,oval,line,slab,letterwork,graphite,black,lipstick,aluminum,silver,lens,cowl,shelf,cap,crown,beltWidth,touring}){
  const fabric=new T.MeshStandardMaterial({color:0x28282b,roughness:0.84,side:T.DoubleSide})
  const seatSections=[[0,0.201,0.163,0.144],[0.22,0.193,0.202,0.098],[0.47,0.222,0.245,0.117],[0.643,0.233,0.288,0.105],[0.769,0.153,0.304,0.038],[0.928,0.133,0.333,0.046],[1,0.113,0.361,0.041]]
  slab(black,[0,0.236,0.323],[1.423,0.044,2.147])
  for(const side of [-1,1]){
    const edge=(depth,ratio)=>{
      const point=cap(side,depth,beltWidth(depth))
      return interpolate(point,[side*(beltWidth(depth)-0.064),0.246,depth],ratio)
    }
    patch(fabric,44,9,(along,ratio)=>edge(mix(cowl,shelf,along),ratio))
    line(black,steps(39,along=>edge(mix(cowl,shelf,along),0.036)),0.019,40)
    const armrest=(along,ratio)=>{
      const depth=mix(-0.357,0.415,along),width=Math.sin(along*Math.PI)**0.49
      const point=edge(depth,0.458+ratio*0.189+0.036*along)
      return offset(point,-side*width*(0.027+0.045*Math.sin(ratio*Math.PI)),0,0)
    }
    patch(graphite,27,12,armrest)
    line(lipstick,steps(24,along=>armrest(along,0.192)),0.0025,28)
    const loop=(along,ratio)=>offset(edge(-0.242+0.132*along,0.217+0.038*ratio),-side*0.073*Math.sin(Math.PI*along),-0.031*Math.sin(Math.PI*along))
    patch(lipstick,16,4,loop)
    for(const along of [0,1])oval(black,loop(along,0.5),[0.014,0.021,0.012])
    for(const depth of [cowl,shelf])patch(black,16,5,(across,ratio)=>{
      const point=cap(side,depth,beltWidth(depth)*across)
      return interpolate(point,[side*(beltWidth(depth)-0.064)*across,0.236,depth],ratio)
    })
    patch(fabric,26,9,(along,ratio)=>{
      const depth=mix(0.749,shelf,along)
      return [side*ratio*(beltWidth(depth)-0.022),0.695+0.113*along,depth]
    })
    line(graphite,[[side*0.56,0.338,0.64],[side*0.564,0.952,0.647],[side*0.489,1.142,0.683],[side*0.368,1.176,0.694],[0,1.181,0.694]],0.022,29)
    line(graphite,[[side*0.498,1.131,0.679],[-side*0.554,0.608,0.644]],0.021)
    line(graphite,[[side*0.499,1.111,0.69],[side*0.593,0.72,1.265]],0.022)
    const center=side*0.362
    const cushion=(along,across,push=0)=>{
      const breadth=section(seatSections,along,1),depth=section(seatSections,along,2),bolster=section(seatSections,along,3)
      return [center+across*breadth,0.323+along*0.794-0.031*along**13*across**4,depth-bolster*across**4+push]
    }
    const panel=(bottom,top,left,right)=>{
      const width=Math.ceil((right-left)*15),height=Math.ceil((top-bottom)*41)
      for(const layer of [0,0.039])patch(layer?graphite:fabric,width,height,(across,along)=>cushion(mix(bottom,top,along),mix(left,right,across),layer))
    }
    for(const [bottom,top] of [[0,0.653],[0.726,1]])panel(bottom,top,-1,1)
    for(const [left,right] of [[-1,-0.736],[-0.191,0.191],[0.736,1]])panel(0.653,0.726,left,right)
    const rim=(bottom,top,left,right)=>{
      for(const position of [left,right])patch(black,Math.ceil((top-bottom)*39),3,(along,ratio)=>cushion(mix(bottom,top,along),position,0.039*ratio))
      for(const height of [bottom,top])patch(black,Math.ceil(Math.abs(right-left)*15),3,(along,ratio)=>cushion(height,mix(left,right,along),0.039*ratio))
    }
    rim(0,1,-1,1)
    oval(fabric,[center,0.332,-0.012],[0.201,0.071,0.243])
    letterwork(lipstick,[center,1.034,0.321],0.0047,[-1,0,0],[0,1,0.243],[0,0,-1])
    for(const flank of [-1,1]){
      rim(0.653,0.726,flank*0.191,flank*0.736)
      line(lipstick,steps(36,along=>cushion(along,flank*0.871,-0.003)),0.0022,43)
      if(touring){
        if(flank===side)line(black,[[side*0.717,0.316,0.293],[side*0.705,0.896,0.386],[side*0.704,0.943,0.404]],0.018)
        continue
      }
      const belt=(along,across)=>{
        const point=cushion(0.11+along*0.572,flank*(0.241+across*0.262),-0.016)
        point[0]-=flank*0.046*(1-along)**4
        point[2]-=0.186*(1-along)**4
        return point
      }
      patch(lipstick,24,4,belt)
      patch(lipstick,14,4,(along,across)=>interpolate(belt(1,across),[center+flank*(0.061+0.055*across),0.785,0.652],along))
      for(const level of [0.704,0.761])line(aluminum,[belt(level,0),belt(level,1)],0.005)
      line(black,steps(15,along=>cushion(mix(0.763,0.968,along),flank*0.723,-0.002)),0.002,17)
    }
  }
  if(!touring)line(graphite,[[-0.556,0.783,0.652],[0.556,0.783,0.652]],0.023)
  const dash=(along,ratio)=>{
    const depth=mix(cowl,-0.435,ratio),across=2*along-1
    const raised=0.081*bell((across+0.473)/0.246)*Math.sin(Math.PI*ratio)**0.73
    return [across*(beltWidth(depth)-0.008),0.754+raised-0.033*ratio+0.028*across**2,depth]
  }
  patch(fabric,61,26,dash)
  for(const side of [-1,1]){
    patch(fabric,33,5,(across,ratio)=>interpolate(dash(0.5+side*0.5*across,0),cap(side,cowl,beltWidth(cowl)*across),ratio))
    patch(fabric,28,7,(across,ratio)=>interpolate([side*across*(beltWidth(shelf)-0.022),0.808,shelf],cap(side,shelf,beltWidth(shelf)*across),ratio))
    patch(fabric,26,8,(along,ratio)=>{
      const depth=mix(0.749,shelf,along)
      return interpolate([side*(beltWidth(depth)-0.022),0.695+0.113*along,depth],cap(side,depth,beltWidth(depth)),ratio)
    })
  }
  patch(graphite,61,9,(along,ratio)=>interpolate(dash(along,1),[(2*along-1)*0.731,0.441,-0.478],ratio))
  slab(lens,[0,0.624,-0.431],[0.284,0.136,0.048])
  for(const lateral of [-2,-1,0,1,2]){
    const center=-0.362+lateral*0.084,size=lateral===0?0.056:0.037
    const level=0.711-0.003*lateral**2
    const bezel=(angle,ratio,push=0)=>[center+size*ratio*Math.cos(angle),level+size*ratio*Math.sin(angle),-0.408+push]
    roundGrid(patch,black,31,5,(around,ratio)=>bezel(tau*around,ratio),true)
    line(aluminum,steps(31,around=>bezel(tau*around,1,0.002)),0.0035,35)
    if(!lateral){
      for(let tick=0;tick<=24;tick++){
        const angle=(1.232-0.061*tick)*Math.PI
        line(tick>20?lipstick:silver,[bezel(angle,tick%3?0.779:0.661,0.002),bezel(angle,0.901,0.002)],0.0012)
      }
      coachTools({parent}).pointer(lipstick,bezel(0,0,0.004),0.773*size,0.732)
    }
  }
  slab(black,[0,0.431,-0.084],[0.184,0.093,0.76])
  line(aluminum,[[0,0.482,-0.201],[0,0.542,-0.165]],0.015)
  oval(fabric,[0,0.546,-0.162],[0.031,0.038,0.043])
  const wheel=(angle,radius=1)=>[-0.362+0.177*radius*Math.cos(tau*angle),0.738+0.173*radius*Math.sin(tau*angle),-0.271-0.031*radius*Math.sin(tau*angle)]
  const finishWheel=beginSteering(parent,wheel(0,0),0.031/0.173)
  line(fabric,steps(55,angle=>wheel(angle)),0.019,62)
  line(lipstick,steps(7,ratio=>wheel(0.239+0.022*ratio)),0.0198,8)
  for(const angle of [0,0.5,0.75])line(graphite,[wheel(angle,0),wheel(angle)],0.021)
  for(const side of [-1,1]){
    const paddle=(across,ratio)=>offset(wheel((side<0?0.5:0)+side*(ratio-0.426)*0.195,0.606+across*0.139),0,0,-0.046)
    patch(aluminum,6,16,paddle)
    line(graphite,[paddle(0,0.416),offset(wheel(0,0),0,0,-0.046)],0.008)
    for(const level of [0,1]){
      const knob=offset(wheel(side<0?0.5:0,0.616),0,-0.017-0.042*level,0.018)
      line(graphite,[knob,wheel(side<0?0.5:0,0.471)],0.013)
      oval(black,knob,[0.022,0.022,0.009])
      line(level?lipstick:silver,steps(19,around=>offset(knob,0.017*Math.cos(tau*around),0.017*Math.sin(tau*around),0.006)),0.002,21)
    }
  }
  oval(black,wheel(0,0),[0.073,0.059,0.046])
  finishWheel()
  line(black,[wheel(0,0),[-0.362,0.639,-0.469]],0.039)
  line(black,[crown(1,-0.156,0),[0,1.081,-0.304]],0.014)
  oval(black,[0,1.075,-0.317],[0.124,0.041,0.026])
  oval(silver,[0,1.075,-0.306],[0.117,0.035,0.018])
}
