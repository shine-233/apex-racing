import {MeshStandardNodeMaterial} from 'three/webgpu'
import {
  attribute,faceDirection,float,fwidth,instanceIndex,mix,normalView,positionGeometry,positionView,
  Fn,If,sampler,step,texture,uniform,uniformArray,uv,varying,vec2,vec3,vec4,wgslFn
} from 'three/tsl'
import {applyNativeWater} from './native-reflections.js'
import {applyNativeRoadJoints} from './native-road-joints.js'
import {applyDriveIrradiance} from './native-drive-irradiance.js'
import {pavementWearShader} from './pavement-finish.js'

const pavementWear=[false,true].map(wet=>wgslFn(pavementWearShader(wet,true)))

// Use the same raster coordinates for height and view-space derivatives.
const pavingNormal=wgslFn(`fn pavingNormal(view:vec3f,n:vec3f,face:f32,height:f32,scale:f32)->vec3f{
  let dx=normalize(dpdx(view));
  let dy=normalize(dpdy(view));
  let a=cross(dy,n);
  let b=cross(n,dx);
  let det=dot(dx,a)*face;
  let slope=dpdx(height)*a+dpdy(height)*b;
  return normalize(abs(det)*n-sign(det)*scale*slope);
}`)

const concreteBends=[false,true].map(wet=>wgslFn(`fn concreteBends(tarmac:vec3f,point:vec2f,lap:f32,straight:f32)->vec3f{
  let turn=abs(fract(point.y/(lap*.5)+.5)-.5)*lap*.5-straight*.5;
  let slab=smoothstep(-.06,.06,turn)*(1.-smoothstep(10.35,10.43,point.x));
${wet?`  let cut=abs(fract(vec2f(point.x/3.46,turn/4.7)+.5)-.5);
  let joint=1.-smoothstep(.001,.005+fwidth(turn)*.12,min(cut.x,cut.y));`:`  // Project each joint independently. At a distance retain the mean seam coverage.
  let cell=vec2f(point.x/3.46,turn/4.7);
  let pixel=max(fwidth(vec2f(point.x/3.46,point.y/4.7)),vec2f(.00001));
  let cut=abs(fract(cell+.5)-.5);
  let edge=vec2f(.003)-cut;
  let close=1.-smoothstep(vec2f(.001),vec2f(.005),cut);
  let filtered=clamp(edge/pixel+.5,vec2f(0.),min(vec2f(1.),.006/pixel));
  let stripe=mix(close,filtered,smoothstep(vec2f(.002),vec2f(.008),pixel));
  let cover=mix(stripe,vec2f(.006),smoothstep(vec2f(.45),vec2f(1.),pixel));
  let joint=cover.x+cover.y-cover.x*cover.y;`}
  let cement=tarmac*vec3f(1.41,1.38,1.33)+vec3f(.066,.061,.055);
  return mix(tarmac,cement*(1.-.24*joint),slab);
}`))

function repairPatches(repairs,wet){
  const patches=repairs.map(({station,span,center,length,width})=>`
    if(abs(point.y-${station.toFixed(3)})<${(length/2+.36).toFixed(3)}){
      let delta=vec2f(point.x*${span.toFixed(3)}-(${center.toFixed(3)}),point.y-${station.toFixed(3)});
      let border=abs(delta)-vec2f(${(width/2).toFixed(3)},${(length/2).toFixed(3)});
      ${wet?'':`// Grain and both waves can pull the edge in by at most .061 m.
      // Beyond another .042 m both the seam and fill have zero coverage.
      let blur=max(alongBlur,acrossBlur*${span.toFixed(3)});
      if(border.x>=blur+.104){return vec4f(1.);}`}
      let grain=textureSampleGrad(surface,grainSampler,pointUV,dx,dy).r;
      let edge=max(border.x,border.y)+.013*sin(delta.y*19.)${wet?'':'*fine'}+.026*sin(delta.y*3.6)+.23*(grain-.092);
      let fill=1.-smoothstep(-blur,blur,edge);
      let joint=(1.-smoothstep(0.,.042+blur,abs(edge+.008)))${wet?'':'*(.051/(.042+blur))'};
      let tone=mix(vec3f(1.),vec3f(.70,.72,.76)+.4*grain,fill)*(1.-.38*joint);
      return vec4f(tone,1.-.12*fill);
    }`).join('\n')
  return wgslFn(`fn repairPatches(point:vec2f,pointUV:vec2f,surface:texture_2d<f32>,grainSampler:sampler)->vec4f{
    let dx=dpdx(pointUV);
    let dy=dpdy(pointUV);
    ${wet?'let blur=max(.009,fwidth(point.y)*.16);':`let alongBlur=max(.009,fwidth(point.y)*.16);
    let acrossBlur=fwidth(point.x)*.32;
    let fine=1.-smoothstep(.11,.33,fwidth(point.y));`}
    ${patches}
    return vec4f(1.);
  }`)
}

// Differentiate the unwrapped station so filtering survives the lap seam.
const finishStripe=[false,true].map(wet=>wgslFn(`fn finishStripe(point:vec2f,station:f32,width:f32,grain:f32,deposit:f32,
    paint:texture_2d<f32>,paintSampler:sampler)->vec4f{
  let pixel=max(.002,.5*fwidth(station));
  let squares=vec2f(point.x,.5+point.y*.25/width);
  let dx=dpdx(vec2f(point.x,station*.25/width));
  let dy=dpdy(vec2f(point.x,station*.25/width));
  if(abs(point.y)>=width+.055+pixel){return vec4f(0.);}
  let border=smoothstep(width-pixel,width+pixel,abs(point.y));
  let checker=textureSampleGrad(paint,paintSampler,squares,dx,dy).r;
${wet?`  let coverage=1.-smoothstep(width+.055-pixel,width+.055+pixel,abs(point.y));`:`  let covered=min(point.y+pixel,width+.055)-max(point.y-pixel,-width-.055);
  let coverage=clamp(covered/(2.*pixel),0.,1.);`}
  let tint=vec3f(1.,.995,.954)*mix(checker,.72,border)*(.64+.55*grain);
  let enamel=coverage*clamp(.94-.33*deposit,0.,1.)${wet?'*min(1.,(width+.055)/pixel)':''};
  return vec4f(tint,enamel);
}`))

// Select the nearest Monza grid box, including the larger gap at pole.
const gridIndex=wgslFn(`fn gridIndex(station:f32,first:f32,afterPole:f32,pitch:f32,finalSlot:f32)->u32{
  let split=.5*(first+18.*pitch+afterPole);
  let start=select(first,afterPole-19.*pitch,station+.35>=split);
  return u32(clamp(floor((station+.35-start)/pitch+.5),0.,finalSlot));
}`)

const gridCoverage=wgslFn(`fn gridCoverage(offset:f32,span:f32,radius:f32)->f32{
  let covered=min(offset+radius,span)-max(offset-radius,-span);
  return clamp(covered/(2.*radius),0.,1.);
}`)

const monzaGrid=wgslFn(`fn monzaGrid(point:vec2f,base:vec3f,grain:f32,deposit:f32,finish:vec4f,
    box:vec4f,launch:vec4f,wear:texture_2d<f32>,wearSampler:sampler)->vec4f{
  let wearUV=point*vec2f(.213,.177);
  let dx=dpdx(wearUV);
  let dy=dpdy(wearUV);
  let radius=max(vec2f(.001),.5*fwidth(point));
  let delta=point-box.xy;
  let slot=box.z>0.&&abs(delta.x)<1.33+radius.x&&delta.y > -4.3&&delta.y < 3.61;
  let nearDetail=1.-smoothstep(.004,.024,max(radius.x,radius.y));
  let weight=nearDetail*(1.-smoothstep(102.,144.,abs(point.y+48.)));
  if(weight<=0.&&finish.a<=0.&&!slot){return vec4f(base*(1.-.44*deposit),1.-.25*deposit);}
  let flecks=textureSampleGrad(wear,wearSampler,wearUV*2.37,dx*2.37,dy*2.37).rg;
  var color=base*(1.+(flecks.g-.5)*weight*(1.-.6*deposit)*.94);
  var rubber=deposit;
  var enamel=0.;
  if(finish.a>0.||slot){
    let pigment=textureSampleGrad(wear,wearSampler,wearUV,dx,dy).r;
    let binder=clamp(.09+.77*pigment+.32*flecks.r,.06,1.);
    var abrasion=0.;
    if(radius.x<.089){
      let scale=vec2f(1.17,.027);
      let streak=textureSampleGrad(wear,wearSampler,wearUV*scale,dx*scale,dy*scale).r;
      abrasion=(1.-smoothstep(.34,.95,streak))*(1.-smoothstep(.018,.089,radius.x));
    }
    var sweep=0.;
    if(slot){
      let phase=clamp((delta.y+box.z)/launch.x,0.,1.);
      let spin=smoothstep(0.,.09,phase)*(1.-smoothstep(.13,1.,phase));
      let offset=abs(delta.x-launch.y*phase*phase)-box.w;
      let tread=.71*gridCoverage(offset,launch.z*.86,radius.x)+.29*gridCoverage(offset,launch.z,radius.x);
      sweep=spin*tread*(.38+.58*launch.w);
      let shoulder=abs(offset)-launch.z;
      let crumbs=smoothstep(-.032,.008,shoulder)*(1.-smoothstep(.012,.139,shoulder));
      let specks=1.-smoothstep(.29,.64,pigment*.68+flecks.r*.32);
      let smear=spin*tread*launch.w*(.53+.29*abrasion+.18*pigment)+crumbs*specks*nearDetail*spin*(.38+.5*launch.w);
      rubber=mix(deposit,1.,smear);
      let rim=(pigment-.79)*.041;
      let front=gridCoverage(delta.y,.07+rim,radius.y)*gridCoverage(delta.x,1.32,radius.x);
      let leg=gridCoverage(abs(delta.x)-1.25,.07+rim,radius.x)*gridCoverage(delta.y+.58,.51,radius.y);
      let wheel=1.-smoothstep(launch.z*.62,launch.z+.063,abs(offset));
      let faded=wheel*(.25+.38*abrasion+.15*(1.-pigment))*(1.-smoothstep(.04,.22,radius.y));
      enamel=min(1.,front+leg)*binder*(1.-faded)*(1.-.39*rubber);
      color=mix(color,vec3f(.82,.815,.776)*(.62+.55*grain),enamel);
    }
    if(finish.a>0.){
      let lanes=abs(abs(point.x)-2.);
      let tyre=max(sweep,1.-smoothstep(.084,.253,abs(lanes-.79)));
      enamel=finish.a*binder*(1.-(.22+.47*abrasion)*tyre);
      color=mix(color,finish.rgb,enamel);
    }
  }
  let exposed=weight*(1.-enamel)*(1.-rubber);
  return vec4f(color*(1.-.44*rubber),(1.+(.5-flecks.g)*.32*exposed)*(1.-.12*enamel)*(1.-.25*rubber));
}`,[gridCoverage])

function paintedSurface(data,station,color,grain,deposit,wet){
  const {length,finish,finishWidth,startingPaint}=data
  let roughness=deposit.mul(.25).oneMinus()
  if(finish){
    const offset=station.sub(step(length*.5,station).mul(length))
    const checker=texture(finish)
    const stripe=finishStripe[Number(wet)](vec2(uv().x,offset),station,float(finishWidth/16),grain,deposit,checker,sampler(checker))
    if(startingPaint){
      const {positions,launches,wear}=startingPaint
      const point=vec2(uv().x.mul(2).sub(1).mul(finishWidth),offset)
      const damage=texture(wear)
      const shade=(box,launch)=>monzaGrid(point,color,grain,deposit,stripe,box,launch,damage,sampler(damage))
      if(!positions.length)return shade(vec4(0),vec4(0))
      const boxes=uniformArray(positions),marks=uniformArray(launches)
      const first=positions[0].y,last=positions.at(-1).y
      const index=gridIndex(offset,float(first),float(positions[19].y),float(positions[1].y-first),float(positions.length-1))
      if(wet)return shade(boxes.element(index),marks.element(index))
      // Keep derivatives uniform. Only the two indexed reads depend on the
      // starting area, with a small margin for rounding at the end boxes.
      return Fn(()=>{
        const box=vec4(0).toVar(),launch=vec4(0).toVar()
        If(offset.greaterThan(first-4.31).and(offset.lessThan(last+3.62)),()=>{
          const slot=index.toVar()
          box.assign(boxes.element(slot))
          launch.assign(marks.element(slot))
        })
        return shade(box,launch)
      })()
    }
    color=mix(color,stripe.rgb,stripe.a)
    roughness=roughness.mul(stripe.a.mul(.12).oneMinus())
  }
  return vec4(color.mul(deposit.mul(.44).oneMinus()),roughness)
}

function runningSurface(source,material){
  const data=source.nativePavement
  const {rubberMap,history,width,step,rows,repairs,straight,length}=data
  const station=uv().y.mul(2*width)
  const offset=uv().x.mul(2).sub(1)
  const rubberUV=vec2(uv().x,station.div(step).add(.5).div(rows))
  const dynamic=texture(rubberMap,rubberUV).r
  // Match the GL strip's world-space grain shift at the vertices, leaving
  // station, rubber, and painted markings in the original road coordinates.
  const grainPhase=positionGeometry.xz.mul(vec2(.044,.055)).add(positionGeometry.zx.mul(vec2(-.021,.029)))
    .add(positionGeometry.y.mul(vec2(.031,-.016))).sin()
  const surfaceUV=varying(vec2(uv().x,uv().y.mul(data.aggregateScale)).add(grainPhase.mul(vec2(.028,.068))))
  const pavement=texture(source.map,surfaceUV)
  const aggregate=pavement.rgb
  const wheelPath=attribute('roadWear','vec2')
  const historyRow=rubberUV.y.mul(rows/(rows-1))
  const paving=texture(history,vec2(uv().x,historyRow))
  const age=paving.r.sub(.5)
  const rubberTrace=paving.g
  const grainTone=aggregate.g.sub(.127)
  const edgeDust=offset.abs().smoothstep(.69,.99)
  const crumbs=edgeDust.mul(wheelPath.y).mul(grainTone.smoothstep(-.083,-.054).oneMinus())
  const addedRubber=rubberTrace.mul(float(.94).sub(grainTone.mul(3.8)).clamp(.61,1))
  const deposit=mix(dynamic,float(1),addedRubber.mul(source.nativeRoadWater?.62:.91))
  const response=pavementWear[Number(!!source.nativeRoadWater)](wheelPath,grainTone,age,deposit,edgeDust).toVar()
  const tint=vec3(1).add(vec3(1.28,1.16,1.02).mul(age)).add(vec3(.057,.035,.018).mul(edgeDust))
  let color=aggregate.mul(uniform(source.color)).mul(tint).mul(crumbs.mul(.52).oneMinus()).mul(response.x.add(1))
  let roughness=float(source.roughness)
  const joint=data.joints&&applyNativeRoadJoints(data.joints,{
    color,grainTone,deposit,wheelPath,wet:!!source.nativeRoadWater,surfaceUV,historyRow,edgeDust,age
  })
  if(joint)color=joint.color
  const aggregateHeight=joint?.height?aggregate.r.add(joint.height):aggregate.r
  if(repairs){
    const paint=repairPatches(repairs,!!source.nativeRoadWater)(vec2(offset,station),surfaceUV.mul(2.64),pavement,sampler(pavement))
    color=color.mul(paint.rgb)
    roughness=roughness.mul(paint.a)
  }
  if(straight!=null)color=concreteBends[Number(!!source.nativeRoadWater)](color,vec2(uv().x.mul(2*width),station),float(length),float(straight))
  if(source.nativeRoadWater){
    material.normalNode=pavingNormal(positionView,normalView,faceDirection,aggregateHeight,float(source.bumpScale))
  }else{
    const binderUV=varying(uv().mul(vec2(2.73,data.binderScale)).add(vec2(.36,.17)).add(grainPhase.yx.mul(vec2(.053,-.032))))
    const binder=texture(source.map,binderUV).g
    const tread=wheelPath.x.abs().sub(.81).abs()
    const sweep=tread.smoothstep(.065,.48).oneMinus().mul(wheelPath.y.mul(.78).add(.22))
    const burnish=sweep.mul(float(.127).sub(binder).mul(4).add(.63).clamp(.24,1))
    color=color.mul(burnish.mul(.18).oneMinus())
    const polished=binder.sub(.127).mul(2.6).add(grainTone.mul(1.55)).clamp(-.17,.22)
    const margin=offset.abs().smoothstep(.76,1)
    color=color.mul(binder.sub(.127).mul(1.24).clamp(-.11,.13).add(1))
    roughness=roughness.add(margin.mul(.055)).add(age.mul(.23)).sub(polished.mul(deposit.mul(.6).oneMinus())).sub(burnish.mul(.064))
    const height=aggregateHeight.add(binder.mul(.35))
    // Anisotropic filtering preserves lateral grain even when a pixel spans a
    // long patch of road. Taper its normal response at grazing angles only.
    const footprint=fwidth(uv()).mul(2*width)
    const relief=footprint.x.max(footprint.y).smoothstep(.045,.36).mul(.84).oneMinus()
    const scale=deposit.mul(.58).oneMinus().mul(source.bumpScale).mul(relief)
    material.normalNode=pavingNormal(positionView,normalView,faceDirection,height,scale)
  }
  const surface=paintedSurface(data,station,color,aggregate.g,deposit,!!source.nativeRoadWater)
  material.colorNode=surface.rgb
  material.roughnessNode=roughness.mul(surface.a).add(response.y)
  // Match GL's ordering. Seals and chips affect exposed asphalt after
  // tyre polishing. The water film then covers the complete substrate.
  if(joint)material.roughnessNode=material.roughnessNode.add(joint.adjustment)
  if(data.irradiance)applyDriveIrradiance(material,data.irradiance,station)
  if(source.nativeRoadWater)applyNativeWater(material,source.nativeRoadWater)
}

const steelJoint=wgslFn(`fn steelJoint(distanceAlong:f32,surface:vec3f,roughness:f32)->vec4f{
  let width=max(.0004,fwidth(distanceAlong));
  let joint=1.-smoothstep(.005-width,.005+width,abs(distanceAlong));
  let lip=1.-smoothstep(.002-width,.002+width,abs(distanceAlong-.008));
  let detail=1.-smoothstep(.008,.045,width);
  let gloss=clamp(roughness+.31*(1.-surface.g)+detail*(.19*joint-.065*lip),.15,.97);
  return vec4f(surface*(1.+(.26*lip-.41*joint)*detail),gloss);
}`)

const gravelOffset=wgslFn(`fn gravelOffset(point:vec2f)->vec2f{
  let rake=.036*sin(point.y*.774)+.061*sin(point.y*.317+point.x*.258);
  return vec2f(point.x+rake,point.y);
}`)

const gravelSurface=wgslFn(`fn gravelSurface(point:vec2f,color:vec3f,roughness:f32)->vec4f{
  let rake=point*2.65;
  let lane=rake.x+.138*sin(.183*rake.y)+.043*sin(.74*rake.y);
  let rolled=abs(fract(lane/2.78+.5)-.5)*2.78;
  let feather=max(.024,.55*fwidth(lane));
  let coverage=1.-smoothstep(.068-feather,.068+feather,abs(rolled-.81));
  let tread=coverage*min(1.,.073/feather)*smoothstep(.18,.84,sin(.071*rake.y+.183*lane));
  let dust=sin(.734*lane+.116*rake.y)*sin(.241*rake.y-.227*lane);
  return vec4f(color*(1.+.105*dust-.154*tread),roughness*(1.-.082*tread));
}`)

const montereyPaving=wgslFn(`fn montereyPaving(profile:vec3f,plane:vec2f,detail:vec2f,roughness:f32,shade:f32)->vec4f{
  let finalTurn=profile.x>3000.;
  let station=profile.x-select(459.,3290.,finalTurn);
  let grain=clamp(.5+1.61*(detail.g-.5)+.36*(detail.r-.5),0.,1.);
  let contour=.12*sin(station*1.04)+.055*sin(station*3.81)+.29*grain;
  let dust=1.-smoothstep(-.18,.54,profile.z-contour);
  let radius=select(36.8,19.2,finalTurn);
  let depth=length(plane+vec2f(0.,radius))-radius;
  let tread=abs(abs(depth-select(3.52,2.17,finalTurn))-.81);
  let scuff=abs(abs(length(plane+vec2f(-2.3,radius+2.1))-radius-select(6.72,6.29,finalTurn))-.76);
  let width=max(.006,.5*fwidth(depth));
  let grooves=smoothstep(.006,.013+width,abs(tread-.082));
  let tracks=(1.-smoothstep(.105-width,.162+width,tread))*(.22+.12*grooves)+(1.-smoothstep(.09-width,.149+width,scuff))*.19;
  let rubber=tracks*smoothstep(0.,.54,profile.y)*(1.-dust)*(.39+.61*grain)*(1.-smoothstep(.13,.58,width));
  let mottling=sin(dot(plane,vec2f(.92,1.72)))*sin(dot(plane,vec2f(2.53,-.71)));
  let aggregate=vec3f(.32,.316,.295)*(.73+.55*grain+.042*mottling);
  let sand=vec3f(.46,.356,.229)*(.81+.55*grain);
  return vec4f(mix(aggregate,sand,dust)*(1.-rubber)*shade,clamp(roughness+.13*dust-.31*rubber,.17,.99));
}`)

const spinMark=wgslFn(`fn spinMark(delta:vec2f,radius:f32,width:f32,axis:vec2f,pixel:f32)->f32{
  let tread=abs(abs(length(delta)-radius)-width*.5);
  let mark=clamp((.113-tread)/pixel+.5,0.,min(1.,.226/pixel));
  return mark*smoothstep(-radius*.37,radius*.63,dot(delta,axis));
}`)

const scrubMark=wgslFn(`fn scrubMark(offset:f32,width:f32,pixel:f32)->f32{
  let shoulder=abs(abs(offset)-width*.5);
  return clamp((.115-shoulder)/pixel+.5,0.,min(1.,.23/pixel));
}`)

function glenApron({origin,slope,inner,outer,bands,branch}){
  const pigments=['blue','red','red','yellow','yellow']
  const bars=bands.map(([first,last],i)=>`${pigments[i]}+=max(0.,min(exitEdge,${last.toFixed(2)})-max(entryEdge,${first.toFixed(2)}));`).join('\n')
  return wgslFn(`fn glenApron(point:vec2f,world:vec2f,base:vec3f,roughness:f32,paintRoughness:f32)->vec4f{
    let across=abs(point.x);
    let station=point.y;
    let footprint=fwidth(vec2f(across,station));
    let worldPixel=fwidth(world);
    let bandPixel=max(.04,fwidth(station+across*${slope}));
    let pitchScale=mix(3.22,4.31,smoothstep(1930.,1950.,station)*(1.-smoothstep(2100.,2130.,station)));
    let strip=across/pitchScale+.006*sin(.51*station);
    let outerCut=smoothstep(4.,14.,across)*(1.-smoothstep(387.,447.,station))*smoothstep(317.,344.,station);
    let seam=abs(fract(strip+.5)-.5);
    let pixel=max(.002,fwidth(strip));
    var seamWeight=(1.-smoothstep(.002,.007+pixel,seam))*min(1.,.025/pixel);
    var tone=.95+.07*sin(floor(strip)*16.21);
    var repair=0.;
    var paint=0.;
    var rubber=0.;
    if(outerCut>0.){
      let turn=world-vec2f(11.31,-383.78);
      let paver=dot(turn,vec2f(-.222,.975))/3.67;
      let pitch=max(.004,dot(worldPixel,vec2f(.222,.975))/3.67);
      let cut=abs(fract(paver+.5)-.5);
      seamWeight=mix(seamWeight,(1.-smoothstep(.002,.006+pitch,cut))*min(1.,.019/pitch),outerCut);
      tone=mix(tone,.965+.033*sin(floor(paver)*9.53),outerCut);
      let blur=max(.045,max(worldPixel.x,worldPixel.y));
      rubber=.24*spinMark(turn,7.47,1.56,vec2f(.96,-.28),blur);
      rubber+=.18*spinMark(turn-vec2f(1.23,.52),8.84,1.61,vec2f(-.75,-.66),blur);
      rubber+=.19*spinMark(turn-vec2f(4.83,2.14),6.13,1.5,vec2f(.84,.54),blur);
      rubber+=.16*spinMark(turn-vec2f(22.89,29.96),33.27,1.64,vec2f(-.56,-.83),blur);
      rubber*=outerCut;
    }
    if(point.x>0.&&station>1935.&&station<2055.){
      let bend=(station-1997.)*.031;
      let trackout=across-3.34+1.63*bend*bend;
      let blur=max(.053,footprint.x+.102*abs(bend)*footprint.y);
      let fade=smoothstep(1935.,1954.,station)*(1.-smoothstep(2034.,2055.,station));
      var marks=.15*scrubMark(trackout,1.52,blur);
      marks+=.24*scrubMark(trackout+.49-.18*bend,1.65,blur);
      marks+=.18*scrubMark(trackout+.93+.27*bend,1.54,blur);
      marks+=.16*scrubMark(trackout-1.21-.59*bend,1.62,blur);
      marks+=.09*(1.-smoothstep(.42,2.13+blur,abs(trackout+.4)));
      rubber=marks*fade;
    }
    if(point.x<0.&&station>4998.&&station<5088.){
      let run=station-5031.;
      let entry=across-4.13+.0094*run*run;
      let exitLap=run-14.5;
      let drift=across-6.7+.0071*exitLap*exitLap;
      let blur=max(.045,footprint.x+.0188*abs(run)*footprint.y);
      let spread=max(.045,footprint.x+.0142*abs(exitLap)*footprint.y);
      let light=smoothstep(4998.,5010.,station)*(1.-smoothstep(5060.,5088.,station));
      var marks=.14*scrubMark(entry,1.54,blur)+.09*scrubMark(entry+.82-.071*run,1.47,blur);
      marks+=.17*scrubMark(drift,1.59,spread)+.11*scrubMark(drift-.57+.044*exitLap,1.63,spread);
      rubber=light*(marks+.069*(1.-smoothstep(.64,2.6+spread,abs(drift+.31))));
      let edge=across-6.4+.075*run;
      let line=max(.018,footprint.x+.075*footprint.y);
      repair=light*smoothstep(-line,line,edge);
      tone*=1.-.105*repair;
      seamWeight=max(seamWeight,light*clamp((.021-abs(edge))/line+.5,0.,min(1.,.042/line)));
    }
    let shift=(across-${inner})*${slope};
    if(point.x>0.&&station>1947.&&station<1982.){
      let span=min(across-7.5,26.4-across);
      let distanceAlong=station-1956.+shift;
      let boundary=min(span,min(distanceAlong,21.2-distanceAlong));
      let shade=.68+.067*floor(distanceAlong/8.5);
      let feather=max(.035,.5*max(footprint.x,bandPixel));
      repair=smoothstep(-feather,feather,boundary);
      tone*=mix(1.,shade,repair);
    }
    var color=base*tone*(1.-rubber)*(1.-.42*seamWeight);
    if(point.x>0.&&station>1968.&&station<2010.){
      let drift=station-${origin.toFixed(1)}+shift;
      let feather=max(.022,.5*footprint.x);
      let ends=smoothstep(-feather,feather,min(across-${inner},${outer}-across));
      let entryEdge=drift-.5*bandPixel;
      let exitEdge=drift+.5*bandPixel;
      var blue=0.;
      var red=0.;
      var yellow=0.;
      ${bars}
      paint=(blue+red+yellow)*ends/bandPixel;
      let pigment=blue*vec3f(.025,.187,.49)+red*vec3f(.53,.039,.021)+yellow*vec3f(.84,.611,.184);
      color=color*(1.-.89*paint)+pigment*(.68+color.r*2.7)*(.89*ends/bandPixel);
    }
    let delta=world-vec2f(${branch.east},${branch.south});
    let span=vec2f(${branch.eastSpan},${branch.southSpan});
    let axis=normalize(span);
    let along=dot(axis,delta);
    let side=dot(vec2f(-axis.y,axis.x),delta);
    let width=max(.003,fwidth(side));
    let endWidth=max(.003,fwidth(along));
    if(point.x>0.&&station>${branch.start.toFixed(1)}&&station<${branch.end.toFixed(1)}){
      let taper=clamp(min(along,length(span)-along)/endWidth+.5,0.,1.);
      paint=taper*clamp((${branch.halfWidth}-abs(side))/width+.5,0.,min(1.,${2*branch.halfWidth}/width));
      color=mix(color,vec3f(.69,.68,.61)*(.64+color.r*3.),paint*.86);
    }
    return vec4f(color,mix(roughness*(1.-.11*repair-.22*rubber),paintRoughness,paint));
  }`,[spinMark,scrubMark])
}

function runoffSurface(source){
  const {map,bumpScale,side,roughness,nativeRunoff:{kind,wet,layout}}=source
  const material=new MeshStandardNodeMaterial({side,roughness})
  const point=kind==='gravel'?varying(gravelOffset(uv())):uv()
  const sample=kind==='monterey'?texture(map):texture(map,point)
  let surface
  if(kind==='monterey'){
    const profile=attribute('apronProfile','vec3'),plane=attribute('apronPlane','vec2')
    surface=montereyPaving(profile,plane,sample.rg,float(roughness),float(wet?.51:1))
  }else{
    const color=sample.rgb.mul(uniform(source.color))
    surface=kind==='gravel'?gravelSurface(point,color,float(roughness)):
      glenApron(layout)(point.mul(12),positionGeometry.xz,color,float(roughness),float(wet?.31:.76))
  }
  material.colorNode=surface.rgb
  material.roughnessNode=surface.a
  if(source.bumpMap)material.normalNode=pavingNormal(positionView,normalView,faceDirection,sample.r,float(bumpScale))
  return material
}

function barrierSurface(source){
  const {map,bumpScale,side,roughness,metalness}=source
  const material=new MeshStandardNodeMaterial({side,roughness,metalness,vertexColors:true})
  // Some distant LODs have no UVs. Project scuffs in the undeformed local
  // frame to keep them attached while a tyre stack recoils after a strike.
  const phase=float(instanceIndex).mul(.618034)
  const across=phase.fract().add(positionGeometry.x.mul(.226)).add(positionGeometry.z.mul(.058))
  const height=positionGeometry.y.mul(.86).add(.04).saturate()
  material.colorNode=texture(map,varying(vec2(across,height))).rgb
  if(source.bumpMap){
    const row=positionGeometry.y.add(.018).max(0).div(.208).floor()
    const shift=phase.mul(1.731).add(row.mul(.362)).fract()
    const treadUV=varying(uv().add(vec2(shift,0)))
    const relief=texture(source.bumpMap,treadUV)
    material.normalNode=pavingNormal(positionView,normalView,faceDirection,relief.r,float(bumpScale))
    material.roughnessNode=relief.g.mul(roughness)
  }
  return material
}

export function createNativePavement({source}){
  if(source.nativeBarrier)return barrierSurface(source)
  if(source.nativeRunoff)return runoffSurface(source)
  if(source.nativeShoulder){
    const {side,roughness,bumpScale,nativeShoulder,shoulderHistory}=source
    const material=new MeshStandardNodeMaterial({side,roughness})
    const road=attribute('sampleRoad','vec2')
    const row=road.y.mul(nativeShoulder.image.height/shoulderHistory.image.height)
    const transfer=texture(shoulderHistory,vec2(road.x,row)).level(0)
    const age=varying(transfer.r.sub(.5))
    const edge=varying(texture(nativeShoulder,road).level(0).r.max(transfer.g))
    const phase=positionGeometry.dot(vec3(.029,-.016,.055)).sin().mul(.068)
    const albedo=texture(source.map,varying(uv().add(vec2(0,phase)))).rgb
    const grain=albedo.g.sub(.127),offset=uv().x.mul(12)
    const smear=edge.mul(offset.add(grain.mul(.28)).sub(age.mul(.36)).smoothstep(.015,.34).oneMinus())
    let chips=grain.smoothstep(.028,.085).mul(offset.smoothstep(0,.14).oneMinus())
    const weathering=offset.add(age.mul(.58)).sub(grain.mul(.75)).smoothstep(1.23,1.59)
    const silt=weathering.mul(age.mul(.73).add(.14).add(grain.mul(1.3)).clamp(.045,.39))
    const pigment=albedo.mul(uniform(source.color)).mul(age.mul(.91).add(1))
    let tint=mix(pigment,vec3(1.49,1.26,.94).mul(albedo.g),silt)
    if(source.dryShoulder){
      const pixel=fwidth(offset).mul(.5).max(.003)
      chips=chips.add(weathering.mul(grain.smoothstep(.016,.079)).mul(.47))
      const seam=float(.016).sub(offset).div(pixel.mul(2)).add(.5).clamp(0,float(.016).div(pixel).min(1))
      tint=tint.mul(seam.mul(.29).oneMinus())
    }
    material.colorNode=mix(tint,albedo.mul(.67),chips.mul(.68)).mul(smear.mul(.44).oneMinus())
    material.roughnessNode=smear.mul(.25).oneMinus().mul(roughness).add(chips.mul(.12)).sub(grain.mul(.56)).add(silt.mul(.24)).clamp(.17,.98)
    material.normalNode=pavingNormal(positionView,normalView,faceDirection,albedo.r,float(bumpScale))
    return material
  }
  if(source.nativeRelief){
    const {side,vertexColors,roughness,bumpScale}=source
    const material=new MeshStandardNodeMaterial({side,vertexColors,roughness})
    const albedo=texture(source.map)
    const detail=source.roughnessMap?texture(source.roughnessMap):albedo
    material.colorNode=albedo.rgb.mul(uniform(source.color))
    material.normalNode=pavingNormal(positionView,normalView,faceDirection,detail.r,float(bumpScale))
    if(source.roughnessMap)material.roughnessNode=detail.g.mul(roughness)
    return material
  }
  if(!source.nativePavement&&!source.nativeBoundary&&!source.nativeKerb&&!source.nativeSteel)return null
  const {map,bumpMap,bumpScale,side,roughness,alphaTest}=source
  const material=new MeshStandardNodeMaterial({map,bumpMap,bumpScale,side,roughness,alphaTest})
  if(source.nativeSteel){
    const joint=steelJoint(attribute('splice','float'),map?texture(map).rgb:vec3(1),float(roughness))
    material.vertexColors=source.vertexColors
    material.metalness=source.metalness
    material.colorNode=joint.rgb.mul(uniform(source.color))
    material.roughnessNode=joint.a
  }else if(source.nativeKerb){
    const layers=texture(map)
    const concrete=vec3(1,.955,.89).mul(layers.g)
    material.colorNode=attribute('color','vec3').mul(layers.r).add(concrete)
    material.roughnessNode=layers.b.mul(.58).add(.58).mul(roughness)
    if(source.kerbRelief)material.normalNode=pavingNormal(positionView,normalView,faceDirection,layers.r,float(source.kerbRelief))
  }else if(source.nativeBoundary){
    const {rubber,history,covered}=source.nativeBoundary
    const road=attribute('sampleRoad','vec2')
    const row=road.y.mul(rubber.image.height/history.image.height)
    const wearU=road.x.sub(.5).abs().greaterThan(.44).select(step(.5,road.x),road.x)
    const transfer=varying(texture(history,vec2(wearU,row)).level(0).g)
    const stripe=texture(map)
    const deposit=texture(rubber,road).r.max(transfer.mul(float(1.14).sub(stripe.g.mul(.59)).clamp(.55,1)))
    material.colorNode=vec4(stripe.rgb.mul(uniform(source.color)).mul(deposit.mul(.67).oneMinus()),stripe.a)
    material.roughnessNode=deposit.mul(.23).oneMinus().mul(roughness)
    if(covered)material.aoNode=attribute('paintCover','float').mul(.68).oneMinus()
  }else runningSurface(source,material)
  return material
}
