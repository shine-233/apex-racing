import {traceLaunchLayout} from './ray-drive-launch.js'
import {roadBatch,roadQuad as strip} from './ray-drive-batch.js'
import {traceBridgeMesh} from './ray-drive-bridge.js'
import {traceRunoff,traceCrossingBanks} from './ray-drive-runoff.js'
import {traceProtection,traceRailPanel} from './ray-drive-protection.js'
import {traceFence} from './ray-drive-fence.js'
import {traceGallery} from './ray-drive-gallery.js'
import {traceSpielbergFacilities} from './ray-drive-facilities.js'
import {traceTrackSensors} from './ray-drive-track-sensors.js'
import {montereyCopingProfile} from './monterey-barrier-profile.js'
import {traceCurvePaint} from './curve-paint-rays.js'
import {Color,Matrix4,Vector3,Vector4} from 'three'
import {sarthePublicRoad,traceSarthePaint} from './sarthe-paint-rays.js'
import {lagunaKerbColor,lagunaGravelEdge,lagunaShoulder,lipBands,lipProfile} from './laguna.js'
import {concreteWall,guardrailPaint,hasCatchFence,lagunaGravel,paddedSpan,pitShoulder,kerbDivisions,kerbProfile,railInset,roadHeight,shoulderLevel,speedwayWall} from './surface.js'
import {kerbScale,raisedKerb} from './tyres.js'
import {coveredSection,drivingDeckPanels} from './weather-cover.js'

const stripes={FR:[0x1765a7,0xf3c51d],BE:[0xf3c51d,0xd2281e],GB:[0xf2f2ef,0x252628],
  IT:[0xe6322d,0xf6f6ef,0x138049],US5:[0xf2ca54,0xc33631,0x2764a6]}
const standard=[0xf2f2ef,0xe83125]

// The arch's four bands follow the weather model. Share one indexed grid
// across passes. Only project the unique vertices into the moving frame.
const archProfile=[[3.21,.72],[3.21,-.94],[3.16,-.94],[3.16,-1.13],[3.03,-1.13],
  [3.03,-1.42],[2.72,-1.42],[2.72,-1.56]]
const archRing=archProfile.concat(archProfile.slice().reverse().map(([d,h])=>[-d,h]),
  [[-3.16,.72],[-3.16,.89],[-3.03,.89],[-3.03,1.19],[-2.72,1.19],[-2.72,1.43],
   [2.72,1.43],[2.72,1.19],[3.03,1.19],[3.03,.89],[3.16,.89],[3.16,.72]])
let archIndices=null
function arch(row,track,inverse,parts,transfers){
  const scale=Math.hypot(row.rx,row.rz)
  if(!(scale>0))return
  const rx=row.rx/scale,rz=row.rz/scale,columns=archRing.length
  const radius=(row.width??track.width)+5.52+2.9,angle=Math.PI/70
  if(!archIndices){
    archIndices=new Uint16Array(48*columns*6)
    for(let i=0;i<48;i++)for(let j=0;j<columns;j++){
      const a=i*columns+j,b=i*columns+(j+1)%columns
      archIndices.set([a,b,a+columns,b,b+columns,a+columns],6*a)
    }
  }
  const vertices=new Float32Array(3*49*columns),indices=archIndices.slice(),p=new Vector3()
  let cursor=0
  for(let i=-24;i<=24;i++){
    const x=Math.sin(i*angle),y=Math.cos(i*angle)
    for(const [along,h] of archRing){
      const side=(radius+h)*x
      p.set(row.x+side*rx+along*rz,row.y+(radius+h)*y-3.5,row.z+side*rz-along*rx)
      p.applyMatrix4(inverse).toArray(vertices,cursor);cursor+=3
    }
  }
  transfers.push(vertices.buffer,indices.buffer)
  parts.push({vertices,indices,tint:new Color(0x343537).multiplyScalar(.72).toArray()})
}

// Bridge frames are fixed in world space. Transform only their corners
// when the car is close enough to see the deck or its shadow.
const entrance=new Vector4(),exit=new Vector4()
function crossing(path,progress,project,batch,inverse,parts,transfers){
  const {track,step,count}=path
  // Lightweight replay paths can omit station data for local bridges.
  if(track.id==='IT2'&&!track.landmarks?.[1]||track.id==='SG'&&!track.landmarks?.[0]||
     track.id==='US2'&&!track.landmarks?.[11]||track.id==='US5'&&!track.landmarks?.[0])return
  const span=coveredSection(track,progress)
  if(!span)return
  const [station,depth]=span,delta=progress-station
  if(Math.abs(delta-Math.round(delta/track.length)*track.length)>depth*.5+38)return
  const row=path.get(Math.round(station/step)%count)
  if(track.id==='FR')return arch(row,track,inverse,parts,transfers)
  // Some old path fixtures only have lateral vectors. They carry no
  // orientation for the bridge's yaw-based placement.
  if(!Number.isFinite(row.yaw)&&track.id!=='JP'&&track.id!=='CN'&&track.id!=='US9')return
  const layers=drivingDeckPanels(path,span,entrance,exit)
  function slab(panel){
    if(panel.panels){for(const child of panel.panels)slab(child);return}
    const {crossing,shift,halfWidth,halfDepth,height,thickness,topGrade=crossing.grade}=panel
    const {x,z,rx,rz,grade}=crossing
    const list=batch(0x969898),vertices=[]
    for(let i=0;i<(thickness?8:4);i++){
      const side=(i&1)?halfWidth:-halfWidth,along=shift+((i&2)?halfDepth:-halfDepth)
      const y=height+((i&4)?thickness+topGrade*along:grade*along)
      vertices.push(project(x+rx*side+rz*along,y,z+rz*side-rx*along))
    }
    strip(list,vertices[0],vertices[1],vertices[2],vertices[3])
    if(!thickness)return
    for(const [i,j,k] of [[4,1,2],[0,1,4],[2,1,4],[0,2,4],[1,2,4]]){
      strip(list,vertices[i],vertices[i+j],vertices[i+k],vertices[i+j+k])
    }
  }
  if(layers)slab(layers)
}

// Both views trace the same deck, ribs and pitched gallery sections. The
// photo hierarchy is centred on the car but retains world axes. Never send
// the road strip, paint, or the driving worker's mutable hierarchy with it.
export function capturePhotoCrossing(path,progress,center,transfers=[],triangleBudget=24000){
  const parts=[],buffers=[]
  if(!path?.track||!path.get||!Number.isFinite(progress)||!(triangleBudget>0))return {parts,triangles:0}
  const project=(x,y,z)=>[x-center.x,y-center.y,z-center.z]
  // Only geometry matters for photographic parallax and visibility. Merge
  // the tunnel's many material groups into one pair of transferable arrays.
  let packet
  function batch(){return packet??=roadBatch()}
  if(path.track.id==='MC'){
    // A glossy ray reaches 72 m. Include the receiver and the end of the
    // last six-metre section to avoid a gap near the two portals.
    traceGallery(path,progress,true,project,batch,80)
  }else{
    const inverse=path.track.id==='FR'?new Matrix4().makeTranslation(-center.x,-center.y,-center.z):null
    crossing(path,progress,project,batch,inverse,parts,buffers)
  }
  packet?.finish(parts,buffers,new Color(0x969898).multiplyScalar(.72).toArray())
  const triangles=parts.reduce((n,p)=>n+(p.indices?.length??p.vertices.length/3)/3,0)
  // Keep the deck atomic. Cutting a span at the budget boundary can leak
  // sunlight through one side of the road. Only commit its private copies.
  if(triangles>triangleBudget)return {parts:[],triangles:0}
  transfers.push(...buffers)
  return {parts,triangles}
}

export function driveRoadPatch(sim,inverse,transfers=[],reach=18,center=sim.progress){
  const {path,progress}=sim,{track,step,count}=path,{id}=track
  const oval=speedwayWall(id),concrete=concreteWall(id),ramped=id==='US5'||id==='US9'
  const palette=stripes[id]??standard,divisions=kerbDivisions(track,sim.settings?.quality??2)
  const half=Math.min(reach>18?32:22,Math.max(2,Math.ceil(reach/step))),base=Math.round(center/step)
  const detailed=(sim.settings?.quality??2)>.8
  const protection=[]
  const physicalWalls=traceProtection(path,base,half,detailed,inverse,protection,transfers)
  const point=new Vector3(),colors=new Map(),pavement=[],apron=[]
  function batch(color){
    if(!colors.has(color))colors.set(color,roadBatch())
    return colors.get(color)
  }
  function project(x,y,z){return point.set(x,y,z).applyMatrix4(inverse).toArray()}
  function corner(row,side,height=0){
    return project(row.x+side*row.rx,roadHeight(row,side,track.width+5.52)+height,row.z+side*row.rz)
  }
  function section(index){
    const row=path.get((index%count+count)%count),width=row.width??track.width
    const edges=[corner(row,-width),corner(row,width)]
    const walls=[-1,1].map(side=>{
      // The physics plane includes smooth lead-ins to energy absorbers.
      // Once their actual meshes are registered keep the supporting wall
      // behind them. Lightweight paths retain the collision approximation.
      const inset=physicalWalls?railInset(row,side):(side<0?row.wallInsetLeft:row.wallInsetRight)??railInset(row,side)
      const edge=side*(width+(oval?5.445:5.52)-inset)
      const rail=side*(width+5.52-railInset(row,side))
      if(id==='US9'&&detailed){
        const cap=montereyCopingProfile.map(([margin,height])=>corner(row,rail+side*margin,height))
        return {face:corner(row,edge,-.09),front:corner(row,edge,1),cap,extended:inset!==railInset(row,side),
          coping:cap[cap.length-1],rear:corner(row,rail+side*.34,-.15),pavement:corner(row,edge,-.016)}
      }
      // Keep the padded contact plane at the front of any energy absorber.
      const top=oval?(side<0?.921:1.244):1.02
      const front=corner(row,edge,top)
      if(oval||concrete){
        const back=edge+side*(oval?.495:.34)
        return {face:corner(row,edge,oval?-.094:-.09),front,
          coping:corner(row,back,top-(oval?.025:.01)),rear:corner(row,back,oval?-.17:-.15),
          pavement:corner(row,oval?edge+side*.075:edge,oval?-.014:-.016)}
      }
      const folds=[]
      const exposed=inset===railInset(row,side)
      for(const up of id==='US5'||physicalWalls?[.135,.429,.723]:[.135]){
        folds.push([corner(row,edge,up-.091),corner(row,edge-(exposed?.115:0)*side,up+.013),corner(row,edge,up+.159)])
      }
      return {face:corner(row,edge,-.12),front,folds,pavement:corner(row,edge,-.016)}
    })
    return {row,width,edges,walls}
  }
  function kerb(a,b,side,index,station){
    const panel=id==='US5'?Math.floor(index*step/4.56):index
    const color=id==='US9'?lagunaKerbColor(station,side):palette[panel%palette.length]
    const list=batch(color),from=ramped?kerbScale(path,index,0,side,a.row):1,to=ramped?kerbScale(path,index,1,side,a.row):1
    const cut=side>0?(a.row.rightDrain??0)/(2*step):0,end=1-(side>0?(b.row.rightDrain??0)/(2*step):0)
    // The separate yellow ridge has linear end ramps but no kerb wave.
    // Keep the visible mesh's subdivision and diagonal through each ramp.
    if(id==='US9'&&(a.row.lip*side>0||b.row.lip*side>0)){
      const ridge=batch(0xf1bb28)
      let prior
      for(const margin of lipBands){
        const profile=lipProfile(margin),column=[]
        const start=corner(a.row,side*(a.width+margin),shoulderLevel+Math.max(0,(a.row.lip??0)*side)*profile)
        const finish=corner(b.row,side*(b.width+margin),shoulderLevel+Math.max(0,(b.row.lip??0)*side)*profile)
        for(let i=0;i<=divisions;i++){
          const f=i/divisions,vertex=start.map((value,j)=>value+(finish[j]-value)*f)
          column.push(vertex)
          if(prior&&i)strip(ridge,prior[i-1],column[i-1],prior[i],vertex)
        }
        prior=column
      }
    }
    let previous
    for(const [margin,height] of kerbProfile){
      const start=corner(a.row,side*(a.width+margin),height>0?height*from:height)
      const finish=corner(b.row,side*(b.width+margin),height>0?height*to:height),column=[]
      for(let i=0;i<=divisions;i++){
        const f=Math.max(cut,Math.min(end,i/divisions))
        const wave=height<0?0:Math.sin(f*Math.PI*2)*.008*(from+(to-from)*f)
        const vertex=[]
        for(let j=0;j<3;j++)vertex.push(start[j]+(finish[j]-start[j])*f+inverse.elements[4+j]*wave)
        column.push(vertex)
        if(previous&&i)strip(list,previous[i-1],column[i-1],previous[i],vertex)
      }
      previous=column
    }
  }
  function glenRunoff(a,b,side,first,last,from,to){
    const turf=batch(sim.settings?.wet?0x3c512c:0x526e3b)
    const paved=a.row.apronMask&(side<0?1:2)
    function point(section,margin,height){return corner(section.row,side*(section.width+margin),height)}
    // The access road intersects the inside verge at the Loop. Interpolate
    // its actual margins, leaving grass on both sides of the paved strip.
    if(side<0&&a.row.grassEdge&&b.row.grassEdge){
      const inner=point(a,a.row.grassEdge,-.016),outer=point(b,b.row.grassEdge,-.016)
      strip(paved?apron:turf,from,inner,to,outer)
      if(a.row.accessEdge&&b.row.accessEdge&&a.row.accessOuter&&b.row.accessOuter){
        const start=point(a,a.row.accessEdge,-.016),end=point(b,b.row.accessEdge,-.016)
        const far=point(a,a.row.accessOuter,-.016),back=point(b,b.row.accessOuter,-.016)
        strip(turf,inner,start,outer,end)
        strip(apron,start,far,end,back)
        strip(turf,far,first.pavement,back,last.pavement)
      }else strip(turf,inner,first.pavement,outer,last.pavement)
      return
    }
    const trap=row=>row.gravelSide===side&&Number.isFinite(row.gravelEdge)&&Number.isFinite(row.gravelOuter)&&Number.isFinite(row.gravelHeight)
    const gravel=()=>batch(sim.settings?.wet?0x756b5e:0xb7a387)
    if(trap(a.row)&&trap(b.row)){
      const inner=point(a,a.row.gravelEdge,.006),outer=point(b,b.row.gravelEdge,.006)
      const start=point(a,a.row.gravelOuter,a.row.gravelHeight),end=point(b,b.row.gravelOuter,b.row.gravelHeight)
      strip(paved?apron:turf,from,inner,to,outer)
      strip(gravel(),inner,start,outer,end)
      if(side>0)strip(turf,start,first.pavement,end,last.pavement)
      return
    }
    strip(paved?apron:a.row.gravelSide===side?gravel():turf,from,first.pavement,to,last.pavement)
  }
  function paint(a,b,side,index,station,raised){
    // Like the visible road ribbons, scale markings inside the track with
    // local lane width but leave shoulder offsets in absolute metres.
    function band(color,inner,outer,height){
      const edge=(section,d)=>corner(section.row,side*(d<=0?section.width*(1+d/track.width):section.width+d),height)
      strip(batch(color),edge(a,inner),edge(a,outer),edge(b,inner),edge(b,outer))
    }
    if(oval){
      if(id==='US8')band(0xfffefa,-.185,-.035,.014)
      else if(side<0){
        band(0xffce23,-.325,-.172,.014)
        band(0xffce23,-.032,.121,.014)
      }else band(0xfffefa,-.15,-.012,.014)
      return
    }
    // The Sarthe public roads use their own lane markings.
    const curved=(id==='IT'||id==='US9')&&traceCurvePaint(path,side,index,project,batch(0xfffefa))
    if(!curved&&(id!=='FR'||!sarthePublicRoad(path,index)))band(0xfffefa,-.22,-.034,.012)
    const turn=!track.oval&&Math.abs(a.row.curve)>.0016
    if(id==='MC'&&turn&&!raised)band(palette[index%palette.length],0,1.05,.003)
    if(ramped&&(a.row.kerbMask&(side<0?4:8))){
      const color=side>0?(id==='US5'?0xdbcfc2:0x289578):id==='US9'?lagunaKerbColor(station,side):palette[Math.floor(index*step/4.56)%3]
      band(color,0,1.05,.003)
    }
    if(id!=='US5'&&(id==='US9'?raised:turn))band(0xfffefa,1.49,1.57,.003)
  }
  const registeredVerge=traceRunoff(path,base,half,sim.settings?.wet,project,batch,apron)
  let a=section(base-half)
  for(let i=base-half;i<base+half;i++){
    const b=section(i+1),index=(i%count+count)%count,station=(index+.5)*step
    strip(pavement,a.edges[0],a.edges[1],b.edges[0],b.edges[1])
    for(let slot=0;slot<2;slot++){
      const side=slot*2-1,first=a.walls[slot],last=b.walls[slot]
      const color=concrete||oval?0xa9a7a1:guardrailPaint(id,side,station)
      strip(batch(color),first.face,first.front,last.face,last.front)
      if(oval||concrete){
        const cap=batch(0xe6e8e5)
        if(first.cap){
          if(first.extended||last.extended)strip(cap,first.front,first.cap[0],last.front,last.cap[0])
          for(let k=1;k<first.cap.length;k++)strip(cap,first.cap[k-1],first.cap[k],last.cap[k-1],last.cap[k])
        }else strip(cap,first.front,first.coping,last.front,last.coping)
        strip(batch(0x787b7f),first.coping,first.rear,last.coping,last.rear)
      }else if(physicalWalls||!paddedSpan(a.row,b.row,.5,side)){
        const list=batch(color)
        if(id!=='US5'||!traceRailPanel(path,index,side,project,list)){
          for(let k=0;k<first.folds.length;k++){
            const start=first.folds[k],finish=last.folds[k]
            strip(list,start[0],start[1],finish[0],finish[1])
            strip(list,start[1],start[2],finish[1],finish[2])
          }
        }
        if(id==='US5'&&!hasCatchFence(id,station,side)){
          const edgeA=side*(a.width+5.663-railInset(a.row,side)),edgeB=side*(b.width+5.663-railInset(b.row,side))
          const topA=corner(a.row,edgeA,1.023),topB=corner(b.row,edgeB,1.023)
          strip(list,first.front,topA,last.front,topB)
          strip(list,topA,corner(a.row,edgeA,.917),topB,corner(b.row,edgeB,.917))
        }
      }
      if(!registeredVerge){
        const inner=oval?-.007:shoulderLevel
        const near=corner(a.row,side*a.width,inner),far=corner(b.row,side*b.width,inner)
        if(oval||pitShoulder(track,index*step,side)){
          strip(apron,near,first.pavement,far,last.pavement)
        }else{
          const width=id==='US9'?lagunaShoulder:1.56
          const edgeA=side*(a.width+width),edgeB=side*(b.width+width)
          strip(apron,near,corner(a.row,edgeA,inner),far,corner(b.row,edgeB,inner))
          let from=corner(a.row,edgeA,-.008),to=corner(b.row,edgeB,-.008)
          if(id==='US9'&&side>0&&a.row.apronEdge&&b.row.apronEdge){
            const green=a.row.greenApron&&b.row.greenApron
            from=corner(a.row,side*(a.width+lagunaGravelEdge(a.row,side)),-.008)
            to=corner(b.row,side*(b.width+lagunaGravelEdge(b.row,side)),-.008)
            strip(green?batch(0x289578):apron,corner(a.row,edgeA,inner),from,corner(b.row,edgeB,inner),to)
          }
          if(id==='US5')glenRunoff(a,b,side,first,last,from,to)
          else{
            const loose=id==='US9'?lagunaGravel(path,index,side):id==='JP'?a.row.gravelSide===side:!track.city&&a.row.curve*side<-.004
            const paved=track.city||a.row.paverSide===side||id==='CA'&&railInset(a.row,side)<0&&railInset(b.row,side)<0
            const verge=paved?apron:loose?batch(sim.settings?.wet?0x756b5e:0xb7a387):batch(sim.settings?.wet?0x3c512c:0x526e3b)
            strip(verge,from,first.pavement,to,last.pavement)
          }
        }
      }
      const raised=!track.oval&&raisedKerb(track,a.row,station,side)
      if(raised)kerb(a,b,side,index,station)
      paint(a,b,side,index,station,raised)
    }
    a=b
  }
  const wet=sim.settings?.wet,parts=[]
  function add(data,tint){
    const vertices=new Float32Array(data)
    transfers.push(vertices.buffer)
    parts.push({vertices,tint})
  }
  add(pavement,wet?[.054,.06,.065]:[.104,.108,.112])
  add(apron,wet?[.057,.064,.068]:[.12,.126,.129])
  traceLaunchLayout(path,base,half,project,batch)
  if(id==='FR')traceSarthePaint(path,base,half,project,batch)
  traceTrackSensors(path,progress,detailed,project,batch)
  if(id==='MC')traceGallery(path,progress,detailed,project,batch)
  else crossing(path,progress,project,batch,inverse,parts,transfers)
  traceSpielbergFacilities(path,progress,detailed,project,batch)
  parts.push(...protection)
  traceCrossingBanks(path,progress,wet,detailed,inverse,parts,transfers)
  if(id==='JP')traceBridgeMesh(path,progress,detailed,inverse,parts,transfers)
  traceFence(path,base,half,detailed,project,parts,transfers)
  for(const [color,group] of colors)group.finish(parts,transfers,new Color(color).multiplyScalar(.72).toArray())
  return parts
}
