import {BufferGeometry,Color,DoubleSide,Float32BufferAttribute,Mesh,MeshStandardMaterial,Uint16BufferAttribute} from 'three'
import {addMonzaStraight} from './monza-straight.js'
import {drainGrate,monzaDrainage} from './monza-drainage.js'
import {buildCircuitNormals} from './circuit-normals.js'
// Mirrors the start and end of the existing pit paving in surface.js. Keep
// geometry independent of surface -> catalog -> layouts -> monza imports.
const pitSpan=[150,218]

// Public 2025 circuit plan and the circuit operator's aerial view. Only the
// relative timing offsets are specified by the plan. The paint and drainage
// details use model stations and the sampled game cross section, in metres.
const roundRow=(station,step)=>Math.round(station/step)
const sides=[-1,1]
const ivory=0xe8e5d9,green=0x087451,red=0xc93232,coal=0x27292b
const mix=(a,b,t)=>a+(b-a)*t

function finalApron(track){
  const bend=track.landmarks.at(-1)
  return [bend.entry+29,bend.exit+36]
}

export function fitMonzaEdges(points,step,track){
  const [before,after]=pitSpan
  const [begin,end]=finalApron(track)
  const hard=[[-1,begin,end],[1,track.length-before,track.length],[1,0,after]]
  // Match the existing escape aprons built in trackside.js. The point sampled
  // by the tyre solver is the start of the three-metre ribbon section.
  for(const [index,side,start,tail] of [[0,-1,-18,0],[1,-1,-23,26],[4,1,-22,24]]){
    const bend=track.landmarks[index]
    hard.push([side,bend.distance+start,bend.exit+tail])
  }
  for(let index=0;index<points.length;index++){
    const point=points[index]
    point.gravelSide=Math.abs(point.curve)>.004?-Math.sign(point.curve):0
    point.apronMask=0
    const station=(index+.5)*step
    for(const [side,first,last] of hard){
      if(station<first||station>=last)continue
      point.apronMask|=side<0?1:2
      if(point.gravelSide===side)point.gravelSide=0
    }
  }
}

// Small flat-colour strips packed into one indexed draw per zone. Coordinates
// follow the same triangles as the verge, including the boundary of the lap.
function strips(scene,path,material,tag){
  const {step,get}=path,positions=[],colors=[],indices=[],tint=new Color()
  const wall=path.track.width+5.52
  const height=(row,x)=>row.y-row.bank*Math.max(-wall,Math.min(x,wall))
  function vertex(at,side,offset,rise){
    const i=Math.floor(at/step),t=at/step-i,p=get(i),q=get(i+1)
    const a=side*(p.width+offset),b=side*(q.width+offset)
    positions.push(mix(p.x+p.rx*a,q.x+q.rx*b,t),mix(height(p,a),height(q,b),t)+rise,mix(p.z+p.rz*a,q.z+q.rz*b,t))
    colors.push(Math.round(tint.r*65535),Math.round(tint.g*65535),Math.round(tint.b*65535))
  }
  function quad(a,side){
    if(side>0)indices.push(a,a+1,a+2,a+2,a+1,a+3)
    else indices.push(a,a+2,a+1,a+2,a+3,a+1)
  }
  // Both ends stay within one guardrail segment. Taper the streak along
  // the road while following the 115 mm fold, 5 mm ahead of the metal.
  function streak(side,start,end,low,tone,shade,topStart,topEnd){
    const first=positions.length/3
    tint.setHex(tone).multiplyScalar(shade)
    vertex(start,side,5.4,low);vertex(topStart,side,5.515,low+.146)
    vertex(end,side,5.4,low);vertex(topEnd,side,5.515,low+.146)
    quad(first,side)
  }
  function strip(side,start,end,inner,outer,level,tone,shade=1,innerEnd=inner,outerEnd=outer,top=level){
    const span=end-start
    if(span<.0001)return
    tint.setHex(tone).multiplyScalar(shade)
    const section=(distance,t)=>{
      vertex(distance,side,mix(inner,innerEnd,t),level)
      vertex(distance,side,mix(outer,outerEnd,t),top)
      if(!t)return
      quad(positions.length/3-4,side)
    }
    section(start,0)
    for(let i=Math.floor(start/step)+1;i*step<end-.00001;i++)section(i*step,(i*step-start)/span)
    section(end,1)
  }
  function housing(side,start,end,inner,outer,low,high,tone){
    strip(side,start,end,inner,outer,high,tone)
    strip(side,start,end,outer,inner,low,tone,.61)
    for(const x of [inner,outer])strip(side,start,end,x,x,low,tone,.9,x,x,high)
    for(const at of [start,end]){
      tint.setHex(tone).multiplyScalar(.81)
      const i=positions.length/3
      vertex(at,side,inner,low);vertex(at,side,outer,low)
      vertex(at,side,inner,high);vertex(at,side,outer,high)
      indices.push(i,i+1,i+2,i+2,i+1,i+3)
    }
  }
  function finish(){
    if(!indices.length)return
    const geometry=new BufferGeometry()
    geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
    geometry.setAttribute('color',new Uint16BufferAttribute(colors,3,true))
    geometry.setIndex(indices);buildCircuitNormals(geometry);geometry.computeBoundingSphere()
    const mesh=new Mesh(geometry,material)
    mesh.matrixAutoUpdate=false;mesh.receiveShadow=true;mesh.name='monza-'+tag
    scene.add(mesh)
    return mesh
  }
  return {strip,housing,streak,finish}
}

function pitPaint(batch,track){
  const {strip}=batch,[before,after]=pitSpan
  // Alternating tricolour wedges inside the paved strip. The slanted tips
  // leave the white racing boundary, start grid and DRS stripe clear.
  for(const direction of [1,-1]){
    const run=direction>0?before:after
    const station=distance=>direction>0?track.length-before+distance:after-distance
    function band(start,end,a,b,c,d,tone,level=.009,shade=1){
      if(direction>0)strip(1,station(start),station(end),a,b,level,tone,shade,c,d)
      else strip(1,station(end),station(start),c,d,level,tone,shade,a,b)
    }
    const tip=5,first=36,second=71,flat=run-19
    const palette=[green,ivory,red]
    for(const [from,to,w0,w1] of [[tip,first,.015,2.56],[first+3,second,.015,2.56],[second,flat,2.56,2.56]]){
      for(let k=0;k<3;k++){
        const edge=(index,w)=>.19+index*w/3
        band(from,to,edge(k,w0),edge(k+1,w0),edge(k,w1),edge(k+1,w1),palette[k])
      }
    }
    band(flat,run,.19,2.75,.19,2.75,green)
    for(const offset of [.05,2.8])band(tip,run,offset,offset+.097,offset,offset+.097,ivory)
    if(direction>0)band(run-.16,run,2.98,5.16,2.98,5.16,ivory)
  }
}

function alboreto(batch,path,detail){
  const {strip}=batch,{track,step}=path,[from,to]=finalApron(track)
  const first=roundRow(from,step),last=roundRow(to,step),begin=first*step,end=last*step
  // The real run-off is wider than this scene's rail corridor. Fit a
  // green ribbon, paved return and drain edge *inside* the collision wall.
  for(let i=first;i<last;i++){
    const start=i*step,finish=start+step
    const tone=.952+.046*Math.cos(i*8.568)
    strip(-1,start,finish,1.57,2.31,.006,0x22634d,tone)
    strip(-1,start,finish,2.31,4.88,.006,0x686865,tone)
    strip(-1,start,finish,4.88,5.44,.006,0x4c514d,tone)
    if(i%11===0)strip(-1,start,start+.031,2.32,4.85,.009,0x3c403d)
  }
  strip(-1,begin,end,2.27,2.316,.010,0xc2c6b9)
  // At the exit the paint narrows to the edge and stops before the grass.
  const bend=track.landmarks.at(-1),nose=bend.exit-64
  for(let i=0;i<10;i++){
    const start=nose+i*1.55
    strip(-1,start,start+1.55,2.34,2.72,.011,i%2?ivory:red)
  }
  if(!detail)return
  for(const [start,span,deflection] of [[begin+17,102,1.12],[begin+124,141,.94],[end-98,86,1.53]]){
    for(const trackOffset of [0,1.52]){
      const edge=t=>1.75+deflection*Math.sin(Math.PI*t)+trackOffset
      for(let k=0;k<37;k++){
        const s=start+span*k/37,e=start+span*(k+1)/37
        const a=edge(k/37),b=edge((k+1)/37)
        strip(-1,s,e,a-.103,a+.103,.013,0x494c46,.96+.035*Math.sin(k),b-.103,b+.103)
      }
    }
  }
}

export function addMonzaDetails(scene,path,settings){
  const detail=settings.quality>.8
  addMonzaStraight(scene,path,settings)
  // All the untextured markings remain independent culling zones, but use
  // one set of shader uniforms and one material for this circuit instance.
  const material=new MeshStandardMaterial({vertexColors:true,roughness:settings.wet?.43:.82,side:DoubleSide,envMapIntensity:settings.wet?.6:.27})
  material.name='monza-roadside-markings'
  const pits=strips(scene,path,material,'pit-wedges')
  pitPaint(pits,path.track);pits.finish()
  const outer=strips(scene,path,material,'alboreto-apron')
  alboreto(outer,path,detail);outer.finish()
  const {speedTrap,sectors}=path.track
  const stations=[[speedTrap,'trap'],[sectors[1],'s1'],[sectors[2],'s2']]
  const sensors=[]
  for(const [station,name] of stations){
    const equipment=strips(scene,path,material,'timing-'+name)
    timing(equipment,station,path,name==='trap',detail)
    const mesh=equipment.finish()
    if(mesh)sensors.push(mesh)
  }
  const drain=strips(scene,path,material,'serraglio-gutter')
  serraglio(drain,path,detail,settings.wet)
  catchFence(drain,path,detail)
  const gutter=drain.finish()
  if(gutter)sensors.push(gutter)
  const update=scene.userData.update
  scene.userData.update=sim=>{
    update?.(sim)
    for(const mesh of sensors){
      const {center,radius}=mesh.geometry.boundingSphere
      const limit=(detail?183:129)+radius+(mesh.visible?8:0)
      mesh.visible=(sim.x-center.x)**2+(sim.z-center.z)**2<limit*limit
    }
  }
}

function timing(batch,station,path,trap,detail){
  const {strip,housing}=batch,span=path.get(roundRow(station,path.step)).width
  // Flush cable slots with an amber roadside optical return. A speed trap
  // has two paired stations, while a split has a single narrow loop.
  for(const at of trap?[station-6,station]:[station]){
    for(const offset of [-.178,.178]){
      strip(1,at+offset-.011,at+offset+.011,.28-2*span,-.28,.006,0x343639)
      if(detail)strip(1,at+offset+.012,at+offset+.026,.28-2*span,-.28,.006,0x777672)
    }
    for(const side of sides){
      strip(side,at-.188,at+.188,-.307,-.278,.006,0x333437)
      strip(side,at-.077,at+.077,.124,.69,.004,ivory)
      strip(side,at-.079,at+.079,.696,.774,.004,red)
      housing(side,at-.178,at+.178,5.422,5.54,.96,1.115,0x4c5150)
      housing(side,at-.063,at+.063,5.438,5.526,1.115,1.65,0x858885)
      housing(side,at-.141,at+.141,5.307,5.52,1.35,1.574,0xbdbcaf)
      strip(side,at-.112,at+.112,5.306,5.306,1.365,coal,1,5.306,5.306,1.55)
      strip(side,at-.054,at+.054,5.304,5.304,1.415,side>0?0xee8c24:0x3d5962,1,5.304,5.304,1.51)
      if(!detail)continue
      housing(side,at-.165,at+.165,5.237,5.52,1.575,1.599,0x747a78)
      housing(side,at-.099,at+.099,5.374,5.502,1.133,1.278,0x343f44)
      for(const line of [1.17,1.212])strip(side,at-.071,at+.071,5.372,5.372,line,ivory,1,5.372,5.372,line+.014)
      strip(side,at+.058,at+.071,5.405,5.405,1.09,0x202323,1,5.405,5.405,1.364)
    }
  }
}

function serraglio(batch,path,detail,wet){
  const drain=monzaDrainage(path)
  if(!drain)return
  const {strip}=batch,{station:site,side,shoulder}=drain
  // The physical inlet is already placed by roadsideDrains. Continue the
  // concrete along its flanks without painting over its metal bars or film.
  const first=site-51,last=site+51
  const span=drainGrate.halfLength+.012,edge=drainGrate.halfWidth+.008
  const concrete=wet?0x484942:0x838177
  for(const [start,end] of [[first,site-span],[site+span,last]]){
    strip(side,start,end,.92,1.5,.003,concrete)
    strip(side,start,end,.958,1.462,.004,wet?0x383b38:0x6d706b)
    for(const x of [1.075,1.348])strip(side,start,end,x,x+.014,.005,coal)
  }
  strip(side,site-span,site+span,.92,shoulder-edge,.003,concrete)
  strip(side,site-span,site+span,shoulder+edge,1.5,.003,concrete)
  for(let i=-16;i<=16;i++)if(i)strip(side,site+i*3,site+i*3+.019,.92,1.5,.005,0x3e3f3d)
  const slots=detail?16:5
  for(const spacing of [-39,-21,-9,9,21,39]){
    const at=site+spacing
    strip(side,at-.49,at+.49,.955,1.468,.007,0x2f3333)
    strip(side,at-.45,at+.45,.989,1.432,.009,0x85847c)
    strip(side,at-.401,at+.401,1.04,1.38,.011,0x121619)
    for(let bar=0;bar<slots;bar++){
      const start=at-.4+bar*.8/slots
      strip(side,start,start+.46/slots,1.039,1.381,.013,0x565950)
    }
    if(!detail)continue
    strip(side,at-.404,at+.404,1.19,1.229,.014,0x6c706a)
    for(const x of [1.013,1.404])for(const offset of [-.426,.426]){
      strip(side,at+offset-.014,at+offset+.014,x-.014,x+.014,.014,coal)
    }
    for(const x of [1.07,1.345]){
      strip(side,at-.677,at-.448,x,x+.018,.011,0x63523d)
      strip(side,at+.448,at+.738,x,x+.018,.011,0x63523d)
    }
  }
}

function catchFence(batch,path,detail){
  const {step}=path,{strip,housing,streak}=batch
  // Pick up the same six-metre fence-post lattice used by scenery.js. Keep
  // the underside clear of the existing three corrugated impact rails.
  const pitch=Math.max(1,Math.round(6/step))*step
  const start=Math.ceil(2970/pitch),end=Math.floor(3084/pitch)
  const steel=0x8d9695,lime=0x646d5e,rust=0x80472d
  for(const side of sides){
    for(let k=start;k<end;k++){
      const a=k*pitch,b=(k+1)*pitch,fade=(1+Math.sin(413*k+side))*.5
      strip(side,a,b,5.512,5.512,1.022,0x626867,1,5.512,5.512,1.041)
      strip(side,a,b,5.485,5.485,1.036,steel,1,5.485,5.485,1.06)
      for(const h of [1.34,2.27,3.49]){
        strip(side,a,b,5.51,5.51,h,0x6e7979,1,5.51,5.51,h+.018)
        if(detail)strip(side,a-.071,a+.071,5.499,5.499,h-.023,steel,1,5.499,5.499,h+.041)
      }
      if(k%3===1){
        housing(side,a-.107,a+.107,5.451,5.578,1.081,1.257,coal)
        strip(side,a-.084,a+.084,5.449,5.449,1.104,side>0?ivory:0xb94c27,1,5.449,5.449,1.234)
      }
      if(!detail)continue
      // Interlock the cap joints with the upper lip of the guardrail.
      strip(side,a-.12,a+.12,5.486,5.639,1.062,steel)
      strip(side,a-.12,a+.12,5.478,5.478,.936,0x788183,1,5.478,5.478,1.063)
      for(const along of [-.082,.082]){
        const s=a+along
        strip(side,s-.021,s+.021,5.472,5.472,.97,coal,1,5.472,5.472,1.013)
        strip(side,s-.015,s+.015,5.47,5.47,.979,0xbcc2be,1,5.47,5.47,1.009)
      }
      // Streaks trace the face profile, so the deposit stays on the slanted
      // steel instead of floating in front of it at grazing incidence.
      for(let row=0;row<3;row++){
        const h=.148+row*.294
        const s=a+.057+.049*row,len=.088+.135*fade
        streak(side,s,s+len,h,row===0?lime:rust,.53+fade*.33,s+.018,s+len*.86)
        if(fade<.4)continue
        streak(side,s+.235,s+.284,h,rust,.66,s+.215,s+.269)
      }
    }
  }
}
