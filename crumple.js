import * as T from 'three'
import {lampPower,glassStrain,glassThreshold,panelComposite,panelPulse,scrapeContact,suspensionStrike} from './scrape.js'
import {damagedFlow,shelter} from './weather-cover.js'
import {finishMoisture,windshieldProjector} from './vehicle-finish.js'
import {headLamps,tailLamps} from './reflection-hulls.js'
import {concreteWall,speedwayWall,guardrailPaint} from './surface.js'

const edge=(value,start,end)=>T.MathUtils.smoothstep(value,start,end)
const severity=value=>Number.isFinite(value)?T.MathUtils.clamp(value,0,1):0
const recent=new Uint32Array(4096)
const marked=new Uint8Array(65536)
const blockSize=9*512
const sliceSize=blockSize/8
const sliceMask=index=>1<<(Math.floor(index/sliceSize)&7)
const fixedVertex=65535
const slotFor=key=>Math.imul(Math.floor(key*16777216),0x9e3779b1)>>>16

function resetMaterial(material,compile,cache){
  material.onBeforeCompile=compile
  material.customProgramCacheKey=cache
  material.dispose()
  material.needsUpdate=true
}

function lampSlope(panels,material,lamp,front,side,tilt){
  let count=0,east=0,up=0,depth=0,eastSq=0,upSq=0,cross=0,width=0,height=0
  for(const panel of panels){
    if(panel.material!==material)continue
    const {position,geometry}=panel,vertices=geometry.attributes.position.array
    for(let index=0;index<vertices.length;index+=3){
      const lateral=vertices[index]-lamp.x,vertical=vertices[index+1]-lamp.y
      if(Math.abs(lateral)>lamp.w+.002||Math.abs(vertical)>.105||Math.abs(vertices[index+2]-lamp.z)>.22)continue
      const shift=(vertices[index+2]-position[index+2])*(front?1:-1)
      count++;east+=lateral;up+=vertical;depth+=shift
      eastSq+=lateral*lateral;upSq+=vertical*vertical;cross+=lateral*vertical
      width+=lateral*shift;height+=vertical*shift
    }
  }
  if(count<3)return
  eastSq+=count*.00016-east*east/count;upSq+=count*.00016-up*up/count
  cross-=east*up/count;width-=east*depth/count;height-=up*depth/count
  const area=eastSq*upSq-cross*cross
  tilt.setComponent(side*2,T.MathUtils.clamp((width*upSq-height*cross)/area,-.145,.145))
  tilt.setComponent(side*2+1,T.MathUtils.clamp((height*eastSq-width*cross)/area,-.105,.105))
}

function lampDamage(material,car,front=false){
  const compile=material.onBeforeCompile,cache=material.customProgramCacheKey
  const key=cache.call(material),light=new T.Vector3(1,1,car.length)
  const anchors=[new T.Vector4(),new T.Vector4()]
  const retained={value:0}
  let exposedAt
  const tilt=new T.Vector4(0,0,0,0),rest=tilt.clone()
  material.userData.beamTilt=tilt
  const field=front?'headLight':'tailLight'
  material.userData[field]=light
  material.customProgramCacheKey=()=>`${key}-${field}`
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer)
    shader.uniforms.lampPower={value:light}
    shader.uniforms.lampHits={value:anchors}
    shader.uniforms.lampMoisture=retained
    shader.vertexShader='uniform vec3 lampPower; varying float lensPower; varying vec3 lensPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      lensPoint=position;
      float loss=mix(lampPower.x,lampPower.y,smoothstep(-.12,.12,position.x));
      float depth=${front?'-':''}position.z/lampPower.z;
      lensPower=mix(1.,loss,smoothstep(.29,.38,depth));`)
    shader.fragmentShader=`varying float lensPower;
      varying vec3 lensPoint;
      uniform vec4 lampHits[2];
      uniform float lampMoisture;
      ${crackPattern}
    `+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float footprint=max(length(dFdx(lensPoint)),length(dFdy(lensPoint)));
      vec4 hit=lampHits[lensPoint.x<0.?0:1];
      vec3 offset=lensPoint-hit.xyz;
      float lost=smoothstep(.07,.76,1.-lensPower);
      float crack=0.;
      if(hit.w>0.&&lost>0.){
        vec2 plane=vec2(offset.x,offset.y+offset.z*${front?'-.53':'.27'});
        float radius=hit.w*(.35+.65*lost);
        crack=radialCracks(plane,length(plane),lost,footprint,sign(lensPoint.x)*1.93,radius);
        crack*=1.-smoothstep(.09,.24,abs(offset.z));
        float bead=sin(plane.x*268.+plane.y*21.)*cos(plane.y*196.);
        float film=lampMoisture*(1.-smoothstep(.002,.009,footprint));
        crack*=1.-film*(.25+.48*smoothstep(.32,.88,bead));
      }
      diffuseColor.rgb*=lensPower*(1.-.82*crack);`)
  }
  material.needsUpdate=true
  function update(left,right,sim,rival){
    light.x=left;light.y=right
    if(!sim?.settings?.wet){retained.value=0;exposedAt=undefined;return}
    if(sim.clock===exposedAt)return
    const driver=rival||sim
    const heading=rival?rival.heading:sim.yaw-sim.road?.yaw
    const offset=(front?1:-1)*car.length*.42
    const station=(rival?rival.distance:sim.progress)+offset*Math.cos(heading||0)
    const side=(driver.side||0)+offset*Math.sin(heading||0)
    const exposed=sim.path?.track&&Number.isFinite(station)?1-shelter(sim.path.track,station,side):1
    const elapsed=sim.clock-exposedAt
    const decay=Number.isFinite(elapsed)&&elapsed>=0?Math.exp(-elapsed/(exposed<retained.value?4.4:.32)):0
    retained.value=exposed+(retained.value-exposed)*decay
    exposedAt=sim.clock
  }
  function locate(body,panels){
    const {lamps}=front?headLamps(body):tailLamps(body)
    rest.set(0,0,0,0)
    for(let index=0;index<2;index++){
      const lamp=lamps[index?(front?1:2):0]
      const extent=lamp.w?T.MathUtils.clamp(lamp.w*1.36,.067,.24):0
      anchors[index].set(lamp.x,lamp.y,lamp.z,extent)
      if(extent&&panels.length)lampSlope(panels,material,lamp,front,index,rest)
    }
    tilt.copy(rest)
  }
  function shake(motion){
    const end=front?motion.x:motion.y
    for(let side=0;side<2;side++){
      const loss=1-light.getComponent(side)
      const across=(side?motion.w:motion.z)*(side?1:-1)
      const offset=side*2
      tilt.setComponent(offset,T.MathUtils.clamp(rest.getComponent(offset)+loss*(across*1.42-end*.29),-.145,.145))
      tilt.setComponent(offset+1,T.MathUtils.clamp(rest.getComponent(offset+1)+loss*(end*2.36+across*.53),-.105,.105))
    }
  }
  function restore(){
    delete material.userData[field]
    delete material.userData.beamTilt
    resetMaterial(material,compile,cache)
  }
  return {update,locate,shake,restore}
}

const crackPattern=`
      float radialCracks(vec2 point,float distanceToHit,float load,float span,float seed,float radius){
        if(distanceToHit>radius||load<=0.)return 0.;
        float angle=atan(point.y,point.x+.00001)+seed;
        float sector=floor(angle*1.7507044+.5);
        float noise=fract(sin(mod(sector,11.)*127.1+seed)*4375.548);
        float field=angle-sector*.57119866+(noise-.5)*.34;
        float along=distanceToHit*63.;
        float joint=floor(along),jitter=mod(sector,11.)*5.36+seed;
        vec2 breaks=fract(sin(vec2(joint,joint+1.)*66.29+jitter)*4375.548)-.5;
        float zigzag=(mix(breaks.x,breaks.y,fract(along))*.0052+sin(along*.69+noise*6.)*.0022)*smoothstep(.0,.017,distanceToHit);
        float radial=distanceToHit*sin(field)+zigzag;
        float limit=radius*(.49+noise*.51);
        float line=abs(radial);
        float split=distanceToHit-(.18+.28*noise)*limit;
        float fork=radial*sign(noise-.5)-split*(.15+.23*noise)+zigzag*.53;
        if(split>0.&&split<limit*(.26+.35*noise))line=min(line,abs(fork)+.0004);
        float ring=(distanceToHit+radial*(noise-.5)*.7+zigzag*.48)*min(56.,7.1/radius)+noise;
        float ringSeed=fract(sin(floor(ring)*31.71+jitter)*4375.548);
        float ribs=abs(fract(ring)-.5)/min(56.,7.1/radius);
        if(distanceToHit<limit*(.4+ringSeed*.29)&&ringSeed>.24)line=min(line,ribs+.00045);
        float crater=(1.-smoothstep(.001,.008+noise*.003,distanceToHit))*load;
        float feather=max(.00024,span*.46);
        float opacity=(1.-smoothstep(.00045,.0011+feather,line))*min(1.,.003/feather);
        return max(crater,opacity*sqrt(load)*(1.-smoothstep(limit*.72,limit,distanceToHit)));
      }`

function glazingDamage(material,car,damage,centers,secondary,extra){
  const compile=material.onBeforeCompile,cache=material.customProgramCacheKey
  const key=cache.call(material)
  const anchors=Array.from({length:8},()=>new T.Vector4(0,0,0,0))
  const across=anchors.map(()=>new T.Vector3()),rise=anchors.map(()=>new T.Vector3())
  const axis=new T.Vector3()
  function locate(vertices,normals,face,location,amount,slot,prior){
    const anchor=anchors[slot]
    if(!amount){anchor.w=0;return}
    if(anchor.w){anchor.w=amount;return}
    const side=face>=2,sign=face%2?1:-1
    const east=side?car.width*0.42*sign:location*0.78
    const south=side?location*0.62:car.length*0.18*sign
    let best=Infinity,nearest=-1
    for(let index=0;index<vertices.length;index+=3){
      const lateral=vertices[index],height=vertices[index+1],along=vertices[index+2]
      if(height<car.height*0.61||height>car.height*0.9||Math.abs(along)>car.length*0.34||Math.abs(lateral)>car.width*.48)continue
      if(side?lateral*sign<car.width*0.24:along*sign<car.length*0.04)continue
      const distance=(lateral-east)**2+(along-south)**2+(height-car.height*0.72)**2
      if(distance<best){best=distance;nearest=index;anchor.set(lateral,height,along,amount)}
    }
    if(nearest<0)return
    axis.fromArray(normals,nearest).normalize()
    if(!axis.lengthSq())axis.set(side?sign:0,0,side?0:sign)
    if((side?axis.x:axis.z)*sign<0)axis.negate()
    const tangent=across[slot].set(side?0:1,0,side?1:0)
    if(Math.abs(tangent.dot(axis))>.96)tangent.set(0,1,0)
    tangent.addScaledVector(axis,-axis.dot(tangent)).normalize()
    rise[slot].crossVectors(axis,tangent)
    if(rise[slot].y<0)rise[slot].negate()
    if(prior&&Math.hypot(anchor.x-prior.x,anchor.y-prior.y,anchor.z-prior.z)<.14)anchor.w=0
  }
  function update(vertices,normals){
    for(let face=0;face<4;face++){
      const amount=glassStrain(damage.getComponent(face))
      const repeat=amount*edge(extra.getComponent(face),.07,.39)
      locate(vertices,normals,face,centers.getComponent(face),amount,face)
      locate(vertices,normals,face,secondary.getComponent(face),repeat,face+4,anchors[face])
    }
  }
  material.customProgramCacheKey=()=>`${key}-fractured-glazing`
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer)
    shader.uniforms.glassBreaks={value:anchors}
    shader.uniforms.glassAcross={value:across}
    shader.uniforms.glassRise={value:rise}
    shader.uniforms.crackMoisture=shader.uniforms.fineMoisture??{value:0}
    shader.uniforms.windowDimensions={value:new T.Vector3(car.width,car.height,car.length)}
    shader.vertexShader='varying vec3 glassPosition;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      glassPosition=position;`)
    shader.fragmentShader=`
      varying vec3 glassPosition;
      uniform vec3 windowDimensions;
      uniform vec4 glassBreaks[8];
      uniform vec3 glassAcross[8],glassRise[8];
      uniform float crackMoisture;
      ${crackPattern}
    `+shader.fragmentShader.replace('#include <lights_physical_fragment>',`
      float glassSpan=max(length(dFdx(glassPosition)),length(dFdy(glassPosition)));
      float fracture=0.;
      for(int index=0;index<8;index++){
        vec4 impact=glassBreaks[index];
        if(impact.w<=0.)continue;
        vec3 offset=glassPosition-impact.xyz;
        float radius=.066+impact.w*.38;
        float lengthSq=dot(offset,offset);
        if(lengthSq>radius*radius)continue;
        vec2 plane=vec2(dot(offset,glassAcross[index]),dot(offset,glassRise[index]));
        fracture=max(fracture,radialCracks(plane,sqrt(lengthSq),impact.w,glassSpan,2.37+float(index)*4.16,radius));
      }
      vec3 windowCoords=abs(glassPosition)/windowDimensions;
      fracture*=smoothstep(.56,.61,windowCoords.y)*(1.-smoothstep(.34,.37,windowCoords.z))*(1.-smoothstep(.46,.49,windowCoords.x));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.56,.67,.72),fracture*.86);
      diffuseColor.a=mix(diffuseColor.a,1.,fracture*.72);
      roughnessFactor=mix(roughnessFactor,.67,fracture);
      metalnessFactor=mix(metalnessFactor,.09,fracture);
      if(crackMoisture>0.&&fracture>0.){
        vec3 beadCell=glassPosition*vec3(123.,157.,119.);
        float beads=smoothstep(.39,.98,sin(beadCell.x+beadCell.z)*cos(beadCell.y-beadCell.z*.31));
        float retained=fracture*crackMoisture*(.38+.62*beads)*(1.-smoothstep(.0011,.006,glassSpan));
        roughnessFactor=mix(roughnessFactor,.073,retained);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.19,.27,.34),retained*.68);
        diffuseColor.a=mix(diffuseColor.a,1.,retained*.54);
      }
      #include <lights_physical_fragment>`)
  }
  material.needsUpdate=true
  function restore(){resetMaterial(material,compile,cache)}
  return {update,restore,anchors}
}

function scuffs(material,damage,dimensions,composite,centers,secondary,extra,motion,rubs,streaks,pigments,moisture){
  const compile=material.onBeforeCompile,cache=material.customProgramCacheKey
  const key=cache.call(material),trim=material.userData.trimScuffs===true
  material.customProgramCacheKey=()=>`${key}-${trim?'trim':'paint'}-scuffs`
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer)
    shader.uniforms.panelDamage={value:damage}
    shader.uniforms.panelSize={value:dimensions}
    shader.uniforms.panelComposite={value:trim?1:composite}
    shader.uniforms.scuffMoisture=moisture
    shader.uniforms.panelCenters={value:centers}
    shader.uniforms.secondaryCenters={value:secondary}
    shader.uniforms.secondaryDamage={value:extra}
    shader.uniforms.panelMotion={value:motion}
    shader.uniforms.wallScrapes={value:rubs.marks}
    shader.uniforms.wallPigments={value:rubs.pigments}
    shader.uniforms.wallRise={value:rubs.rise}
    shader.uniforms.solidWall=rubs.solid
    shader.uniforms.transferStreaks={value:streaks}
    shader.uniforms.transferPigments={value:pigments}
    const localizedDamage=`
      varying vec3 panelPoint;
      uniform vec4 panelDamage,panelSize,panelCenters,secondaryCenters,secondaryDamage;
      vec2 panelMask(vec3 point,vec4 amplitude){
        vec4 weights=mix(vec4(1.,0.,1.,0.),vec4(0.,1.,0.,1.),step(0.,point.zzxx));
        vec4 localized=(panelDamage-secondaryDamage)*(1.-smoothstep(.35,1.1,abs(point.xxzz-panelCenters)/panelSize.xxww));
        localized+=secondaryDamage*(1.-smoothstep(.35,1.1,abs(point.xxzz-secondaryCenters)/panelSize.xxww));
        weights*=amplitude*localized;
        return vec2(weights.x+weights.y,weights.z+weights.w)*smoothstep(vec2(.70,.72),vec2(.95,.92),abs(point.zx)/panelSize.yx);
      }
    `
    shader.vertexShader=localizedDamage+'uniform vec4 panelMotion;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      panelPoint=position;
      vec2 flutter=panelMask(position,panelMotion)*(1.-smoothstep(.15,.48,abs(position.y/panelSize.z-.55)));
      transformed.xz+=sign(position.xz)*flutter.yx;
      transformed.y+=flutter.x*.43;`)
    shader.fragmentShader=(trim?'#define SCUFF_TRIM\n':'')+localizedDamage+`
      uniform float panelComposite,scuffMoisture;
      uniform vec4 wallScrapes[4];
      uniform vec4 wallPigments[4];
      uniform vec4 wallRise;
      uniform bool solidWall;
      uniform vec4 transferStreaks[4];
      uniform vec3 transferPigments[4];
      float scuffHash(vec2 cell){
        vec3 mixed=fract(cell.xyx*vec3(.1031,.103,.0973));
        mixed+=dot(mixed,mixed.yzx+33.33);
        return fract((mixed.x+mixed.y)*mixed.z);
      }
      `+shader.fragmentShader.replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
      vec2 masks=panelMask(panelPoint,vec4(1.));
      float endMask=masks.x,sideMask=masks.y;
      float panelRun=sideMask>endMask?panelPoint.z:panelPoint.x;
      float stripeHeight=panelPoint.y/panelSize.z-.54+.014*panelRun+.004*sin(13.*panelRun);
      float abrasion=sqrt(max(endMask,sideMask))*(1.-smoothstep(.026,.264,abs(stripeHeight)));
      vec2 scratch=vec2(panelRun*5.6,stripeHeight*79.);
      scratch.y+=.17*sin(1.18*scratch.y+scratch.x*.43)+.092*sin(scratch.x*1.33+scratch.y*.59);
      float lineSeed=scuffHash(vec2(floor(scratch.y),7.));
      float runSlot=scratch.x*(.7+.9*lineSeed)+lineSeed;
      vec2 lineId=vec2(floor(runSlot),floor(scratch.y));
      float coverage=mix(scuffHash(lineId),scuffHash(lineId+vec2(1.,0.)),smoothstep(.13,.93,fract(runSlot)));
      float offset=abs(fract(scratch.y)-.5+.48*(lineSeed-.5)+.075*sin(scratch.x*2.6+lineSeed*15.));
      float ridge=(1.-smoothstep(.008,.094+.18*lineSeed,offset))*smoothstep(.15,.56,coverage);
      float detail=1.-smoothstep(.62,1.85,max(fwidth(scratch.y),fwidth(scratch.x)));
      float grazing=mix(.49,1.,lineSeed)*mix(.3,1.,coverage);
      float wear=abrasion*mix(.31,.115+.26*grazing+1.05*ridge*coverage,detail);
      float grooveCut=abrasion*ridge*coverage*detail;
      vec2 edgeDistance=abs(panelPoint.zx)/panelSize.yx;
      vec2 wallEdge=smoothstep(vec2(.78),vec2(.95),edgeDistance);
      vec4 residue=vec4(0.);
      float powderDetail=1.-smoothstep(.57,1.64,max(fwidth(panelPoint.y)*274.,max(fwidth(panelPoint.x),fwidth(panelPoint.z))*151.));
      for(int face=0;face<2;face++){
        float run=face==0?panelPoint.x:panelPoint.z;
        int index=face==0?(panelPoint.z<0.?0:1):(panelPoint.x<0.?2:3);
        vec4 rub=wallScrapes[index];
        float rise=panelPoint.y+rub.w*run+wallRise[index];
        float seamDetail=1.-smoothstep(.53,1.35,max(fwidth(rise)*105.,fwidth(run)*7.));
        if(rub.z<=0.)continue;
        float rib=solidWall?1.:clamp(floor((rise-.001)/.294),0.,2.);
        float height=solidWall?.469:.148+.294*rib;
        float seam=rise-height+.0016*sin(5.*run+rib)+.00065*sin(26.*run);
        float slot=floor(seam*105.)+rib*23.;
        float cut=scuffHash(vec2(slot,19.));
        float coat=scuffHash(vec2(slot,floor(run*7.+cut)));
        float strand=fract(seam*105.)-.5;
        float jitter=seamDetail*(.143*(cut-.5)+.039*(coat-.5))*(1.-smoothstep(.29,.5,abs(strand)));
        float trail=1.-smoothstep(-.064,.18,max(rub.x-run,run-rub.y)+jitter);
        float band=(1.-smoothstep(.014,solidWall?.137:.088,abs(seam)))*wallEdge[face]*trail*sqrt(rub.z);
        band*=1.-.33*abs(rib-1.);
        float score=abs(strand+.24*(cut-.5));
        float streaks=1.-smoothstep(.01,.13+.19*cut,score);
        float cutDepth=streaks*(.29+.71*coat);
        vec4 coating=wallPigments[index];
        float layer=.037+.69*cutDepth+.17*coat*coat+.21*streaks*cut;
        if(solidWall){
          float powder=.23;
          if(powderDetail>0.){
            vec2 speck=vec2(run*151.,seam*274.);
            speck.x+=.43*sin(1.24*speck.y)+.35*speck.y;
            speck.y+=.23*sin(.47*speck.x);
            float fleck=scuffHash(floor(speck));
            float radius=length(fract(speck)-.5);
            float grain=smoothstep(.12,.95,fleck)*(1.-smoothstep(.19,.53,radius));
            powder=mix(powder,grain,powderDetail);
          }
          layer=.074+.23*cutDepth+.63*powder*(.4+.6*coat);
        }
        float opacity=coating.w*band*min(1.,mix(solidWall?.226:.284,layer,seamDetail));
        if(opacity>residue.w)residue=vec4(coating.rgb,opacity);
        wear=max(wear,band*mix(.53,.27+.74*cutDepth+.15*coat,seamDetail));
        grooveCut=max(grooveCut,band*cutDepth*seamDetail);
        abrasion=max(abrasion,band);
      }
      vec2 panelCell=vec2(panelRun*115.,stripeHeight*72.);
      float resolution=1.-smoothstep(.52,1.5,max(fwidth(panelCell.x),fwidth(panelCell.y)));
      float pigment=scuffHash(floor(panelCell));
      float paintLoss=wear+abrasion*resolution*(pigment-.5)*.41;
      vec2 flakeUV=vec2(panelRun*36.,stripeHeight*58.);
      float flakeSpan=max(fwidth(flakeUV.x),fwidth(flakeUV.y));
      float chipExposure=0.;
      float tornEdge=0.;
      if(abrasion>.46&&flakeSpan<1.4){
        flakeUV.x+=.21*sin(flakeUV.y*3.6)+.23*sin(flakeUV.y*.91);
        flakeUV.y+=.14*sin(flakeUV.x*2.8)+.26*sin(flakeUV.x*.87);
        vec2 patchId=floor(flakeUV);
        float rupture=scuffHash(patchId+vec2(17.,10.));
        float chipSeed=scuffHash(patchId+vec2(6.,32.));
        vec2 delta=fract(flakeUV)-.5+vec2(chipSeed-.5,scuffHash(patchId)-.5)*.21;
        delta*=vec2(1.07+.84*chipSeed,1.64-.57*chipSeed);
        float rim=max(abs(delta.x),abs(delta.y))+.51*min(abs(delta.x),abs(delta.y));
        float tear=rim+(pigment-.5)*resolution*.19+.038*sin(23.*delta.x+chipSeed*7.)*cos(19.*delta.y);
        float fragment=1.-smoothstep(.2,.38+min(.1,.43*flakeSpan),tear);
        float pressure=smoothstep(.49,.94,abrasion)*smoothstep(.58,.88,rupture);
        float crust=1.-smoothstep(.012,.064+min(.13,flakeSpan),abs(tear-.295));
        tornEdge=pressure*crust*(1.-smoothstep(.07,.26,flakeSpan));
        chipExposure=pressure*fragment*(1.-smoothstep(.31,1.4,flakeSpan));
        paintLoss=max(paintLoss,chipExposure*1.19);
        grooveCut=max(grooveCut,chipExposure*.89)-.32*tornEdge;
      }
      float chips=smoothstep(.44,.83,paintLoss);
      #ifdef SCUFF_TRIM
      float chalk=min(.92,wear*.46+grooveCut*detail*.72+chips*.28);
      vec3 frayed=mix(vec3(.13,.137,.15),vec3(.28,.29,.3),grooveCut*resolution);
      diffuseColor.rgb=mix(diffuseColor.rgb,frayed,chalk);
      roughnessFactor=mix(roughnessFactor,.86,min(1.,chalk*1.5));
      metalnessFactor=mix(metalnessFactor,.045,min(1.,chalk*1.7));
      #else
      float primer=smoothstep(.24,.61,paintLoss)*(1.-chips);
      vec3 substrate=mix(vec3(.43,.45,.47),vec3(.024,.027,.031),panelComposite);
      substrate*=1.+resolution*(pigment-.5)*.45;
      float weaveDetail=1.-smoothstep(.022,.105,flakeSpan);
      if(weaveDetail>0.&&chips+tornEdge>0.){
        vec2 weave=vec2(panelRun+panelPoint.y,panelRun-panelPoint.y)*185.;
        float strand=mod(floor(weave.x)+floor(weave.y),4.)<2.?weave.x:weave.y;
        float filament=sin(strand*6.2831853)*.5+.5;
        float fiber=panelComposite*weaveDetail*filament;
        substrate+=vec3(.051,.056,.064)*fiber;
        grooveCut+=fiber*chips*.13;
      }
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.055,.049,.04),min(.88,wear));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.26,.23,.19),primer*.73);
      diffuseColor.rgb=mix(diffuseColor.rgb,substrate,chips);
      vec3 edgeTint=mix(vec3(.61,.64,.67),vec3(.16,.18,.20),panelComposite);
      diffuseColor.rgb=mix(diffuseColor.rgb,edgeTint,tornEdge*.81);
      roughnessFactor=mix(roughnessFactor,.74,min(1.,wear*1.48));
      roughnessFactor=mix(roughnessFactor,mix(.41,.78,panelComposite),chips);
      roughnessFactor=mix(roughnessFactor,mix(.26,.84,panelComposite),tornEdge);
      metalnessFactor=mix(metalnessFactor,.06,primer);
      metalnessFactor=mix(metalnessFactor,mix(.78,.09,panelComposite),chips);
      metalnessFactor=mix(metalnessFactor,mix(.91,.048,panelComposite),tornEdge);
      #endif
      diffuseColor.rgb=mix(diffuseColor.rgb,residue.rgb,residue.w);
      roughnessFactor=mix(roughnessFactor,solidWall?.94:.69,residue.w);
      metalnessFactor=mix(metalnessFactor,.06,residue.w);
      vec2 transferEdge=smoothstep(vec2(.69,.74),vec2(.91,.93),edgeDistance);
      float strandDetail=1.-smoothstep(.54,1.43,fwidth(panelPoint.y)*98.);
      for(int face=0;face<2;face++){
        float run=face==0?panelPoint.x:panelPoint.z;
        int index=face==0?(panelPoint.z<0.?0:1):(panelPoint.x<0.?2:3);
        vec4 streak=transferStreaks[index];
        if(streak.w<=0.)continue;
        float along=(run-streak.x)/streak.y;
        float height=panelPoint.y-streak.z+.006*along+.002*sin(run*19.);
        float envelope=transferEdge[face]*(1.-smoothstep(.51,1.,abs(along)))*(1.-smoothstep(.016,.069,abs(height)));
        float grain=scuffHash(floor(vec2(run*5.,height*98.)));
        float deposit=mix(.53,smoothstep(.14,.76,grain),strandDetail);
        float coverageRatio=streak.w*envelope*deposit*(1.-.8*chips);
        diffuseColor.rgb=mix(diffuseColor.rgb,transferPigments[index],coverageRatio);
        roughnessFactor=mix(roughnessFactor,.67,coverageRatio);
        metalnessFactor=mix(metalnessFactor,.15,coverageRatio);
      }
      float grooveFilm=scuffMoisture*min(1.,.71*wear+.59*grooveCut+.39*chipExposure);
      roughnessFactor=mix(roughnessFactor,.128,grooveFilm);
      diffuseColor.rgb*=1.-grooveFilm*.23;`).replace('#include <lights_physical_fragment>',`
      vec3 scrapeAcross=-dFdx(vViewPosition),scrapeUp=-dFdy(vViewPosition);
      vec3 scrapeRight=cross(scrapeUp,nonPerturbedNormal),scrapeTop=cross(nonPerturbedNormal,scrapeAcross);
      float projectedArea=dot(scrapeAcross,scrapeRight);
      vec3 grooveSlope=(dFdx(grooveCut)*scrapeRight+dFdy(grooveCut)*scrapeTop)*sign(projectedArea)/max(abs(projectedArea),1e-10);
      grooveSlope*=min(.00045,.16/max(.001,length(grooveSlope)))*detail*(1.-.54*grooveFilm);
      normal=normalize(normal+grooveSlope);
      #ifdef USE_CLEARCOAT
        clearcoatNormal=normalize(clearcoatNormal+grooveSlope);
      #endif
      #include <lights_physical_fragment>
      #ifdef USE_CLEARCOAT
        material.clearcoat*=1.-min(1.,max(wear*1.8,chipExposure*1.43));
        material.clearcoat+=grooveFilm*(1.-material.clearcoat)*.62;
      #endif`)
  }
  material.needsUpdate=true
  return ()=>resetMaterial(material,compile,cache)
}

function bracePanels(originals,ceiling){
  const joints=new Map(),strips=[],nearby=new Set()
  let highest=-Infinity,needsRepair=false
  marked.fill(0)
  const first=new T.Vector3(),second=new T.Vector3(),third=new T.Vector3()
  const base=new T.Vector3(),offset=new T.Vector3(),normal=new T.Vector3()
  const bent=new T.Vector3(),tipOffset=new T.Vector3(),deformed=new T.Vector3()
  const hash=(coordinates,index)=>coordinates[index]+coordinates[index+1]*31+coordinates[index+2]*127
  function mark(key){marked[slotFor(key)]|=1;nearby.add(key)}
  function close(key){return (marked[slotFor(key)]&1)&&nearby.has(key)}
  function joint(point){
    highest=Math.max(highest,point.y)
    const key=point.x+point.y*31+point.z*127
    let bucket=joints.get(key)
    if(!bucket){bucket=[];joints.set(key,bucket);marked[slotFor(key)]|=2}
    let vertex=bucket.find(entry=>entry.point.equals(point))
    if(!vertex){vertex={point:point.clone(),copies:[],links:[]};bucket.push(vertex)}
    return vertex
  }
  for(const {geometry,position,changed} of originals){
    if(geometry.index)continue
    const coordinates=geometry.attributes.position.array
    for(let index=0;index<position.length;index+=9){
      if(index%blockSize===0&&!changed[index/blockSize]){index+=blockSize-9;continue}
      if(position[index+1]>=ceiling&&position[index+4]>=ceiling&&position[index+7]>=ceiling)continue
      let moved=false
      for(let item=index;item<index+9;item++)if(position[item]!==coordinates[item]){moved=true;break}
      if(!moved)continue
      first.fromArray(position,index);second.fromArray(position,index+3);third.fromArray(position,index+6)
      base.subVectors(second,first);offset.subVectors(third,first);normal.crossVectors(base,offset)
      first.fromArray(coordinates,index);second.fromArray(coordinates,index+3);third.fromArray(coordinates,index+6)
      bent.subVectors(second,first);tipOffset.subVectors(third,first);deformed.crossVectors(bent,tipOffset)
      const square=normal.lengthSq()
      if(square<=1e-18)continue
      if(normal.dot(deformed)<square*0.3)needsRepair=true
      else if(square>(base.lengthSq()+offset.lengthSq())**2*0.0004)continue
      mark(hash(position,index));mark(hash(position,index+3));mark(hash(position,index+6))
    }
  }
  if(!needsRepair)return
  for(const {geometry,position} of originals){
    if(geometry.index)continue
    for(let index=0;index<position.length;index+=9){
      if(position[index+1]>=ceiling&&position[index+4]>=ceiling&&position[index+7]>=ceiling)continue
      if(!close(hash(position,index))&&!close(hash(position,index+3))&&!close(hash(position,index+6)))continue
      first.fromArray(position,index);second.fromArray(position,index+3);third.fromArray(position,index+6)
      const across=first.distanceToSquared(second),along=second.distanceToSquared(third),diagonal=third.distanceToSquared(first)
      const longest=Math.max(across,along,diagonal)
      const start=longest===across?first:longest===along?second:third
      const end=longest===across?second:longest===along?third:first
      const tip=longest===across?third:longest===along?first:second
      base.subVectors(end,start);offset.subVectors(tip,start);normal.crossVectors(base,offset)
      const area=normal.length()
      if(area<=1e-9)continue
      const strip={start:joint(start),end:joint(end),tip:joint(tip),axis:normal.clone().divideScalar(area),area}
      strip.start.links.push(strip);strip.end.links.push(strip);strip.tip.links.push(strip)
      strips.push(strip)
    }
  }
  for(const {geometry,position,changed} of originals){
    const coordinates=geometry.attributes.position.array
    for(let index=0;index<position.length;index+=3){
      if(position[index+1]>highest)continue
      const key=hash(position,index)
      if(!(marked[slotFor(key)]&2))continue
      const matches=joints.get(key)
      if(!matches)continue
      first.fromArray(position,index)
      for(const entry of matches)if(entry.point.equals(first))entry.copies.push({coordinates,index,changed})
    }
  }
  function read(vertex,target){
    const {coordinates,index}=vertex.copies[0]
    return target.fromArray(coordinates,index)
  }
  function move(vertex,point,gradient,amount){
    point.addScaledVector(gradient,amount)
    for(const {coordinates,index,changed} of vertex.copies){
      point.toArray(coordinates,index)
      changed[Math.floor(index/blockSize)]|=sliceMask(index)
    }
    for(const neighbor of vertex.links)pending.add(neighbor)
  }
  const atStart=new T.Vector3(),atEnd=new T.Vector3()
  let pending=new Set(),active=new Set()
  const translation=new T.Vector3(),desired=new T.Vector3()
  function relax(vertex,point,ratio){
    desired.addVectors(vertex.point,translation).sub(point)
    move(vertex,point,desired,ratio)
  }
  for(let pass=0;pass<56;pass++){
    pending.clear()
    for(const strip of pass===0?strips:active){
      const {start,end,tip,axis,area}=strip
      read(start,first);read(end,second);read(tip,third)
      base.subVectors(second,first);offset.subVectors(third,first)
      normal.crossVectors(axis,base)
      const projected=normal.dot(offset)
      if(pass>=48){
        if(projected>=area*0.08)continue
        translation.copy(first).sub(start.point).add(second).sub(end.point).add(third).sub(tip.point).multiplyScalar(1/3)
        const ratio=pass<54?0.44:1
        relax(start,first,ratio);relax(end,second,ratio);relax(tip,third,ratio)
        continue
      }
      const deficit=area*0.32-projected
      if(deficit<=area*0.02)continue
      atEnd.crossVectors(offset,axis)
      atStart.addVectors(normal,atEnd).negate()
      const amount=deficit/Math.max(1e-9,normal.lengthSq()+atStart.lengthSq()+atEnd.lengthSq())
      move(start,first,atStart,amount);move(end,second,atEnd,amount);move(tip,third,normal,amount)
    }
    if(!pending.size)break
    const previous=active;active=pending;pending=previous
  }
}

function reorient(panel){
  const {geometry,position:reference,normal}=panel
  const vertices=geometry.attributes.position.array,normals=geometry.attributes.normal.array
  if(geometry.index){
    for(let index=0;index<vertices.length;index++){
      if(vertices[index]===reference[index])continue
      panel.changed.fill(255)
      geometry.computeVertexNormals()
      break
    }
    return
  }
  const before=new T.Vector3(),after=new T.Vector3(),first=new T.Vector3(),second=new T.Vector3()
  const axis=new T.Vector3(),vertex=new T.Vector3(),rotation=new T.Quaternion()
  function face(target,points,index){
    first.set(points[index+3]-points[index],points[index+4]-points[index+1],points[index+5]-points[index+2])
    second.set(points[index+6]-points[index],points[index+7]-points[index+1],points[index+8]-points[index+2])
    return target.crossVectors(first,second)
  }
  for(let index=0;index<vertices.length;index+=9){
    if(index%blockSize===0&&!panel.changed[index/blockSize]){index+=blockSize-9;continue}
    let changed=false
    for(let offset=index;offset<index+9;offset++){
      if(vertices[offset]!==reference[offset]){changed=true;break}
    }
    if(!changed)continue
    face(before,reference,index);face(after,vertices,index)
    const norm=Math.sqrt(before.lengthSq()*after.lengthSq())
    const projection=before.dot(after)
    if(!norm||projection>norm*.99999995)continue
    if(projection<-.99*norm)rotation.setFromUnitVectors(before.normalize(),after.normalize())
    else{
      axis.crossVectors(before,after)
      rotation.set(axis.x,axis.y,axis.z,projection+norm).normalize()
    }
    for(let offset=index;offset<index+9;offset+=3){
      vertex.fromArray(normal,offset).applyQuaternion(rotation).toArray(normals,offset)
    }
  }
}

export function deformation(body,car){
  let signature=-1,glazing,tail,head
  const originals=[],finishes=new Map(),intensity=new T.Vector4(0,0,0,0)
  const centers=new T.Vector4(),secondary=new T.Vector4(),extra=new T.Vector4(0,0,0,0)
  const motion=new T.Vector4(0,0,0,0)
  const compression=new T.Vector4(0,0,0,0)
  const streaks=Array.from({length:4},()=>new T.Vector4(0,0,0,0))
  const pigments=Array.from({length:4},()=>new T.Color())
  const slidingMarks=new Map()
  let projectedDamage,screenProject
  function reportWindshield(damage){
    if(!body.userData.wipers?.sample||!Object.isExtensible(damage))return
    if(projectedDamage)delete projectedDamage.windshieldHits
    projectedDamage=damage
    const hits=[]
    if(glazing){
      screenProject??=windshieldProjector(body.userData.wipers)
      for(const slot of [0,4]){
        const point=glazing.anchors[slot]
        if(!point.w)continue
        const hit={strain:point.w}
        if(!screenProject(point,hit))return
        hits.push(hit)
      }
    }
    Object.defineProperty(damage,'windshieldHits',{value:hits,configurable:true})
  }
  let lastContact
  const rubs={marks:Array.from({length:4},()=>new T.Vector4(0,0,0,0)),rise:new T.Vector4(0,0,0,0),solid:{value:false},
    pigments:Array.from({length:4},()=>new T.Vector4(0,0,0,0)),sample:new T.Color()}
  let rubbedAt=-Infinity
  const rebound=new T.Vector4(0,0,0,0),shocks=new T.Vector4(0,0,0,0)
  let shakenAt=-Infinity
  const axle=car.base*0.5,half=car.width*0.5,overhang=car.length*0.5-axle
  const radius=car.wheelRadius??(car.type==='U'?0.404:car.type==='B'?0.312:car.type==='F'?0.36:0.35)
  const frontRadius=car.wheels?.[0]?.[2]??radius,rearRadius=car.wheels?.[1]?.[2]??radius
  const belt=car.height*('PCGH'.includes(car.type)?0.509:0.574)
  const dimensions=new T.Vector4(half,car.length/2,belt,axle)
  const composite=panelComposite(car)
  const moisture=finishMoisture(body.children.find(mesh=>mesh.material?.isMeshPhysicalMaterial)?.material)??{value:0}
  const endTravel=Math.min(0.235,overhang*0.277),sideTravel=Math.min(0.14,half*0.148)
  function updateBuffers(panel){
    const {geometry,changed,previous,position}=panel
    const buffers=[geometry.attributes.position,geometry.attributes.normal]
    for(const buffer of buffers){
      for(const range of buffer.updateRanges){
        const lastIndex=range.start+range.count-1
        const first=Math.floor(range.start/blockSize),last=Math.floor(lastIndex/blockSize)
        const from=256-sliceMask(range.start),through=2*sliceMask(lastIndex)-1
        if(first===last)previous[first]|=from&through
        else{
          previous[first]|=from;previous[last]|=through
          previous.fill(255,first+1,last)
        }
      }
      buffer.clearUpdateRanges()
    }
    for(let index=0;index<changed.length;index++){
      if(!previous[index]&&!changed[index])continue
      const mask=previous[index]|changed[index]
      const start=index*blockSize+sliceSize*(31-Math.clz32(mask&-mask))
      while(index+1<changed.length&&(previous[index+1]||changed[index+1]))index++
      const last=32-Math.clz32(previous[index]|changed[index])
      const end=Math.min(position.length,index*blockSize+last*sliceSize)
      for(const buffer of buffers)buffer.addUpdateRange(start,end-start)
    }
    for(const buffer of buffers)if(buffer.updateRanges.length)buffer.needsUpdate=true
    panel.previous=changed;panel.changed=previous;previous.fill(0)
  }
  function restore(){
    for(const panel of originals){
      const {geometry,position,normal,box,sphere}=panel
      geometry.attributes.position.array.set(position);geometry.attributes.normal.array.set(normal)
      geometry.boundingBox=box;geometry.boundingSphere=sphere
      updateBuffers(panel)
    }
    for(const repair of finishes.values())repair()
    glazing?.restore();glazing=null
    tail?.restore();tail=null
    head?.restore();head=null
    finishes.clear();originals.length=0;signature=-1
    delete body.userData.endCompression
    if(projectedDamage)delete projectedDamage.windshieldHits
    projectedDamage=null
    shakenAt=-Infinity;rebound.set(0,0,0,0)
    rubbedAt=-Infinity
    for(const rub of rubs.marks)rub.set(0,0,0,0)
    for(const pigment of rubs.pigments)pigment.set(0,0,0,0)
    rubs.rise.set(0,0,0,0);rubs.solid.value=false
    lastContact=null
    slidingMarks.clear()
    for(const streak of streaks)streak.w=0
    intensity.set(0,0,0,0);extra.set(0,0,0,0)
  }
  function extendMark(streak,movement,clock){
    const phase=Number.isFinite(clock)?T.MathUtils.clamp((clock-movement.start)/movement.duration,0,1):1
    const distance=phase*(2-phase)
    streak.x=movement.origin+distance*movement.shift
    streak.y=movement.radius+distance*(movement.end-movement.radius)
    if(phase===1)slidingMarks.delete(streak)
  }
  function transfer(contact,wet,clock){
    if(slidingMarks.size)for(const [streak,movement] of slidingMarks)extendMark(streak,movement,clock)
    if(!contact||contact===lastContact)return
    lastContact=contact
    const {wall,paintColor,right,forward,speed,slideRight,slideForward}=contact
    if(wall||!Number.isInteger(paintColor)||!Number.isFinite(slideRight+slideForward+right+forward+speed))return
    const side=Math.abs(right)>=half-.002&&(Math.abs(forward)<car.length*.5-.002||Math.abs(slideForward)>Math.abs(slideRight))
    const face=side?(right<0?2:3):(forward>0?0:1)
    const slide=side?-slideForward:slideRight
    const amount=edge(speed,.8,6)*edge(Math.abs(slide),.35,3.6)*(wet?.56:.94)
    const streak=streaks[face]
    if(amount<=0)return
    const size=side?car.length*.5:half
    let extent=Math.min(.57,.088+.028*Math.abs(slide))
    let radius=Math.min(.1,extent*.33)
    const at=side?-forward:right
    let origin=T.MathUtils.clamp(at+Math.sign(slide)*radius*.65,-size+.75*radius,size-.75*radius)
    let end=T.MathUtils.clamp(at+Math.sign(slide)*extent*.65,-size+.75*extent,size-.75*extent)
    let opacity=amount
    const continuing=streak.w&&pigments[face].getHex()===paintColor&&Math.abs(origin-streak.x)<=streak.y+radius
    if(continuing){
      const prior=slidingMarks.get(streak)
      const previousEnd=prior?prior.origin+prior.shift:streak.x
      const previousExtent=prior?.end??streak.y
      const low=Math.min(previousEnd-previousExtent,end-extent)
      const high=Math.max(previousEnd+previousExtent,end+extent)
      origin=streak.x;radius=streak.y
      end=(low+high)*.5;extent=(high-low)*.5
      opacity=Math.max(streak.w,amount)
    }else if(amount<.55*streak.w)return
    streak.set(origin,radius,belt*.58,opacity)
    pigments[face].setHex(paintColor)
    const duration=T.MathUtils.clamp(2*(extent-radius)/Math.abs(slide),.032,.19)
    const movement={start:clock,duration,origin,shift:end-origin,radius,end:extent}
    if(Number.isFinite(clock))slidingMarks.set(streak,movement)
    else extendMark(streak,movement,clock)
  }
  function addRub(face,center,velocity,exposure,angle,rise,adhesion){
    if(!(Math.abs(velocity)>1.2&&exposure>0))return
    const rub=rubs.marks[face],size=face<2?car.width:car.length
    const blend=-Math.expm1(-Math.abs(velocity)*exposure*.28)
    const accumulated=rub.z+(1-rub.z)*blend
    const extent=.09+size*.23*accumulated
    const shift=extent*.65*Math.sign(velocity)
    const start=center+shift-extent,end=center+shift+extent
    rub.x=rub.z?Math.min(start,rub.x):start
    rub.y=rub.z?Math.max(end,rub.y):end
    const influence=blend/accumulated
    const color=rubs.pigments[face]
    color.x+=(rubs.sample.r-color.x)*influence
    color.y+=(rubs.sample.g-color.y)*influence
    color.z+=(rubs.sample.b-color.z)*influence
    color.w+=(adhesion-color.w)*influence
    rub.z=accumulated
    rub.w+=(T.MathUtils.clamp(angle,-.09,.09)-rub.w)*influence
    const above=rubs.rise.getComponent(face)
    rubs.rise.setComponent(face,above+(rise-above)*influence)
  }
  function markWall(sim,vehicle,forward,right,normalForward,normalRight,slide,exposure){
    if(!(Math.abs(slide)>1.2))return
    const track=sim.path?.track,id=track?.id
    rubs.solid.value=concreteWall(id)||speedwayWall(id)
    let station
    if(id==='JP'&&vehicle.side>0){
      const heading=vehicle===sim?sim.yaw-vehicle.road.yaw:vehicle.heading
      const distance=vehicle===sim?sim.progress:vehicle.distance
      const point=distance+forward*Math.cos(heading)-right*Math.sin(heading)
      station=(Math.floor(T.MathUtils.euclideanModulo(point,track.length)/sim.path.step)+.5)*sim.path.step
    }
    rubs.sample.setHex(rubs.solid.value?0xf2f3ef:guardrailPaint(id,vehicle.side,station))
    const adhesion=sim.settings?.wet?(rubs.solid.value?.36:.64):1
    const heave=.008+(vehicle.heave||0),roll=vehicle.roll||0,pitch=vehicle.pitch||0
    if(Math.abs(right)>half*.5)addRub(right<0?2:3,-forward,-slide*normalRight,exposure*normalRight**2,-pitch,heave+right*roll,adhesion)
    if(Math.abs(forward)>car.length*.25)addRub(forward>0?0:1,right,-slide*normalForward,exposure*normalForward**2,roll,heave+forward*pitch,adhesion)
  }
  function washWall(sim,rival,elapsed){
    if(!sim.settings?.wet||!(elapsed>0&&Number.isFinite(elapsed)))return
    const vehicle=rival||sim,track=sim.path?.track
    const station=rival?rival.distance:sim.progress
    const heading=(rival?rival.heading:sim.yaw-sim.road?.yaw)||0
    const speed=T.MathUtils.clamp((vehicle.speed||0)/55,-1.5,1.5)
    const floor=rubs.solid.value?.047:.32
    for(let face=0;face<4;face++){
      const pigment=rubs.pigments[face]
      if(pigment.w<=floor)continue
      const forward=face===0?car.length*.46:face===1?-car.length*.46:0
      const right=face===2?-half:face===3?half:0
      const along=station+forward*Math.cos(heading)-right*Math.sin(heading)
      const side=(vehicle.side||0)+forward*Math.sin(heading)+right*Math.cos(heading)
      const rain=track&&Number.isFinite(along)?1-shelter(track,along,side):1
      const spray=moisture.spray?.value
      const mist=spray?(face===0?(spray[0]+spray[1])*.5:face===1?0:spray[face-2]*.4):0
      const wind=face<2?(face===0?speed:-speed):Math.abs(speed)*.52
      const rinse=rain*(.32+Math.max(0,wind))+mist*.85
      if(rinse>0)pigment.w=floor+(pigment.w-floor)*Math.exp(-elapsed*rinse/(rubs.solid.value?12:43))
    }
  }
  function wallMarks(sim,rival,hit){
    const vehicle=rival||sim
    const elapsed=sim.clock-rubbedAt
    rubbedAt=sim.clock
    washWall(sim,rival,elapsed)
    if(hit?.wall&&hit!==lastContact&&hit.speed>1.85){
      const {forward,right,normalForward,normalRight,slideForward,slideRight}=hit
      const slide=slideForward*normalRight-slideRight*normalForward
      const exposure=.072*edge(hit.speed,1.85,8)
      markWall(sim,vehicle,forward,right,normalForward,normalRight,slide,exposure)
      return
    }
    if(!(elapsed>0&&elapsed<=.18)||!vehicle.road||!sim.path)return
    const contact=scrapeContact(sim,rival)
    if(!contact||Math.abs(contact.sliding)<1.2)return
    const heading=rival?rival.heading:sim.yaw-vehicle.road.yaw
    const cosine=Math.cos(heading),sine=Math.sin(heading)
    const forward=contact.station*cosine+contact.projection*sine
    const right=contact.projection*cosine-contact.station*sine
    const normalForward=(sine+contact.slope*cosine)/contact.normal
    const normalRight=(cosine-contact.slope*sine)/contact.normal
    markWall(sim,vehicle,forward,right,normalForward,normalRight,-contact.sliding,elapsed*contact.pressure)
  }
  function loosenedPanels(sim,rival,damage){
    if(!sim||sim.settings?.damage===false){
      motion.set(0,0,0,0);shakenAt=-Infinity;return
    }
    const body=rival||sim,flow=damagedFlow(sim,rival)
    const elapsed=sim.clock-shakenAt
    if(elapsed<0||elapsed>.4)rebound.set(0,0,0,0)
    else if(elapsed>0)rebound.multiplyScalar(Math.exp(-elapsed*(10.8+composite*3.1)))
    shakenAt=sim.clock
    if(body.wheels&&damage.total>.16&&Math.abs(body.speed)>7){
      const frontLeft=suspensionStrike(body.wheels[0]),frontRight=suspensionStrike(body.wheels[1])
      const rearLeft=suspensionStrike(body.wheels[2]),rearRight=suspensionStrike(body.wheels[3])
      shocks.set(Math.max(frontLeft,frontRight),Math.max(rearLeft,rearRight),Math.max(frontLeft,rearLeft),Math.max(frontRight,rearRight))
      for(let face=0;face<4;face++){
        const strike=edge(shocks.getComponent(face),.14,.9)
        if(strike>rebound.getComponent(face))rebound.setComponent(face,strike)
      }
    }
    if(!flow&&rebound.lengthSq()<.00001){motion.set(0,0,0,0);return}
    for(let face=0;face<4;face++){
      const travel=(flow+.87*rebound.getComponent(face))*(.006-.002*composite)
      motion.setComponent(face,travel*panelPulse(sim.clock,composite,face))
    }
  }
  function record(face,current,location,scale){
    const before=intensity[face],added=current-before
    if(!before||added<0){
      centers[face]=location;extra[face]=0
      return
    }
    if(!added)return
    const distance=Math.abs(location-centers[face])
    if(extra[face]?distance>Math.abs(location-secondary[face]):distance>scale*0.55){
      extra[face]+=added
      secondary[face]+=(location-secondary[face])*added/extra[face]
    }else centers[face]+=(location-centers[face])*added/(current-extra[face])
  }
  function updateLights(damage,sim,rival){
    if(!body.userData.stopLens||car.type==='F')return
    const port=lampPower(damage,-1),starboard=lampPower(damage,1)
    if(!tail&&(port<1||starboard<1)){
      tail=lampDamage(body.userData.stopLens,car)
      tail.locate(body,originals)
    }
    tail?.update(port,starboard,sim,rival)
    const leftHead=lampPower(damage,-1,true),rightHead=lampPower(damage,1,true)
    if(!head&&(leftHead<1||rightHead<1)){
      const {lens}=headLamps(body)
      if(lens){head=lampDamage(lens.material,car,true);head.locate(body,originals)}
    }
    head?.update(leftHead,rightHead,sim,rival)
  }
  function dent(damage,sim,rival){
    if(!damage?.total||sim?.settings?.damage===false){if(originals.length)restore();return}
    loosenedPanels(sim,rival,damage)
    const front=severity(damage.front),rear=severity(damage.rear),left=severity(damage.left),right=severity(damage.right)
    const key=Math.round(front*100)|(Math.round(rear*100)<<7)|(Math.round(left*100)<<14)|(Math.round(right*100)<<21)
    if(!key){if(originals.length)restore();return}
    if(sim)wallMarks(sim,rival,damage.contact)
    transfer(damage.contact,sim?.settings?.wet,sim?.clock)
    updateLights(damage,sim,rival)
    if(key===signature){head?.shake(motion);tail?.shake(motion);return}
    signature=key
    const impactX=(right-left)*0.54*half,impactZ=(rear-front)*0.53*axle
    const contact=damage.contact
    if(contact&&Number.isFinite(contact.right)&&Number.isFinite(contact.forward)){
      const lateral=T.MathUtils.clamp(contact.right,-0.76*half,0.76*half)
      const longitudinal=T.MathUtils.clamp(-contact.forward,-0.77*axle,0.77*axle)
      record('x',front,lateral,half);record('y',rear,lateral,half)
      record('z',left,longitudinal,axle);record('w',right,longitudinal,axle)
    }else{
      centers.set(impactX,impactX,impactZ,impactZ)
      extra.set(0,0,0,0)
    }
    intensity.set(front,rear,left,right)
    if(!originals.length)for(const mesh of body.children){
      if(!mesh.isMesh)continue
      const {geometry,material}=mesh
      if((material.isMeshPhysicalMaterial||material.userData.trimScuffs)&&!finishes.has(material))finishes.set(material,scuffs(material,intensity,dimensions,composite,centers,secondary,extra,motion,rubs,streaks,pigments,moisture))
      const box=geometry.boundingBox,sphere=geometry.boundingSphere
      const padding=Math.hypot(endTravel+0.035,sideTravel+0.035,0.065)
      if(box)geometry.boundingBox=box.clone().expandByScalar(padding)
      if(sphere){geometry.boundingSphere=sphere.clone();geometry.boundingSphere.radius+=padding}
      else geometry.boundingSphere=new T.Sphere(new T.Vector3(),Math.hypot(half,car.height,car.length/2)+padding+0.42)
      const position=geometry.attributes.position.array.slice(),normal=geometry.attributes.normal.array.slice()
      const blocks=Math.ceil(position.length/blockSize)
      const aliases=new Uint16Array(position.length/3)
      originals.push({geometry,material,position,normal,box,sphere,changed:new Uint8Array(blocks),previous:new Uint8Array(blocks),zones:new Uint8Array(blocks),aliases,mapped:false})
    }
    if(body.userData.glazing&&car.type!=='F'&&(glazing||Math.max(front,rear,left,right)>glassThreshold)){
      const glass=originals.find(panel=>panel.material===body.userData.glazing)
      if(glass){
        glazing??=glazingDamage(glass.material,car,intensity,centers,secondary,extra)
        glazing.update(glass.position,glass.normal)
      }
    }
    if(!rival)reportWindshield(damage)
    const affected=(front?1:0)|(rear?2:0)|(left?4:0)|(right?8:0)
    for(const panel of originals){
      const {geometry,position,normal,previous,changed,zones,aliases,mapped}=panel
      const coordinates=geometry.attributes.position.array
      for(let block=0;block<previous.length;block++){
        if(!previous[block])continue
        const begin=block*blockSize,end=begin+blockSize
        coordinates.set(position.subarray(begin,end),begin)
        geometry.attributes.normal.array.set(normal.subarray(begin,end),begin)
      }
      if(!mapped)recent.fill(0)
      for(let index=0;index<position.length;index+=3){
        if(mapped&&index%blockSize===0&&!(zones[index/blockSize]&affected)){index+=blockSize-3;continue}
        const vertex=index/3
        let alias=aliases[vertex]
        if(alias===fixedVertex)continue
        const east=position[index],up=position[index+1],south=position[index+2]
        if(!mapped){
          const canEnd=up<car.height*.696&&Math.abs(south)-axle>-.108
          const canSide=up<belt&&Math.abs(east)/half>.417
          const faces=(canEnd?(south<0?1:2):0)|(canSide?(east<0?4:8):0)
          if(!faces){aliases[vertex]=fixedVertex;continue}
          zones[Math.floor(index/blockSize)]|=faces
          const slot=((east*23987|0)^(up*15281|0)^(south*57301|0))&4095
          const match=recent[slot]-1
          if(match>=0&&index-match<fixedVertex*3&&position[match]===east&&position[match+1]===up&&position[match+2]===south){
            alias=aliases[vertex]=(index-match)/3
          }else recent[slot]=index+1
        }
        if(alias){
          const match=index-alias*3
          coordinates[index]=coordinates[match];coordinates[index+1]=coordinates[match+1];coordinates[index+2]=coordinates[match+2]
          if(coordinates[match]!==east||coordinates[match+1]!==up||coordinates[match+2]!==south)changed[Math.floor(index/blockSize)]|=sliceMask(index)
          continue
        }
        const direct=south<0?front:rear,flank=east<0?left:right
        const width=Math.abs(east)/half,axis=Math.abs(south)-axle
        if((!direct||axis<=-0.108)&&(!flank||width<=0.417||up>=belt))continue
        const lower=edge(up,0.018,0.162)
        const window=1-edge(up,belt*0.603,belt)
        const endZone=edge(axis,-0.108,overhang+0.051)
        const sideZone=edge(width,0.417,0.953)
        const end=direct*endZone*(1-edge(up/car.height,0.398,0.696))
        const door=flank*sideZone*window
        if(!(end+door))continue
        const wheel=south<0?frontRadius:rearRadius
        const gap=axis*axis+(up-wheel)**2
        const keepArch=1-edge(width,0.296,0.708)*(1-edge(gap,(wheel+0.064)**2,(wheel+0.416)**2))
        if(keepArch===0){aliases[vertex]=fixedVertex;continue}
        const lateral=(east-(south<0?centers.x:centers.y))/half,along=(south-(east<0?centers.z:centers.w))/axle
        const shoulder=up/belt-0.54
        const sideShare=east<0?extra.z:extra.w,endShare=south<0?extra.x:extra.y
        const sideHeight=shoulder*shoulder*2.46,endHeight=shoulder*shoulder*1.35
        let sideBowl=1-edge(along*along+sideHeight,0.015,0.73+0.25*(flank-sideShare))
        let endBowl=1-edge(lateral*lateral+endHeight,0.036,0.83+0.41*(direct-endShare))
        if(sideShare){
          const distance=(south-(east<0?secondary.z:secondary.w))/axle
          const dent=1-edge(distance*distance+sideHeight,0.015,0.73+0.25*sideShare)
          sideBowl+=(dent-sideBowl)*sideShare/flank
        }
        if(endShare){
          const distance=(east-(south<0?secondary.x:secondary.y))/half
          const dent=1-edge(distance*distance+endHeight,0.036,0.83+0.41*endShare)
          endBowl+=(dent-endBowl)*endShare/direct
        }
        const sill=.48+.52*edge(up,.18,.36)
        const sideHit=door*(0.149+0.851*sideBowl)*keepArch*lower*sill
        const shell=edge(width,.29,.64)
        const archBlend=1-shell*(1-edge(Math.sqrt(gap),wheel+.064,wheel+.72))
        const corner=1-.35*shell*edge(axis,.19,.45)
        const endHit=end*(0.38+0.62*endBowl)*archBlend*(0.69+0.31*lower)*corner
        const sideFold=sideHit?sideHit*flank*Math.cos(20*up+2.61*south)*Math.cos(6.4*south-3.1*up):0
        const endFold=endHit?endHit*direct*Math.sin(17*up+4.6*east)*Math.cos(7.5*east-5.1*south):0
        coordinates[index]=east-Math.sign(east)*(sideHit*sideTravel+0.014*sideFold)+0.009*endFold
        coordinates[index+1]=up+lower*(0.028*endHit+0.014*endFold+0.011*sideFold)
        coordinates[index+2]=south-Math.sign(south)*(endHit*endTravel+0.018*endFold)+0.008*sideFold
        if(coordinates[index]!==east||coordinates[index+1]!==up||coordinates[index+2]!==south)changed[Math.floor(index/blockSize)]|=sliceMask(index)
      }
      panel.mapped=true
    }
    bracePanels(originals,car.height*0.696)
    compression.set(0,0,0,0)
    for(const panel of originals){
      if(panel.material.isMeshPhysicalMaterial&&car.type!=='F'){
        const {geometry,position,changed}=panel,vertices=geometry.attributes.position.array
        for(let block=0;block<changed.length;block++){
          if(!changed[block])continue
          const start=block*blockSize,end=Math.min(start+blockSize,position.length)
          for(let index=start;index<end;index+=3){
            const depth=position[index+2]
            if(Math.abs(depth)<car.length*.415||position[index+1]<.095)continue
            const corner=(depth>0?2:0)+(position[index]>0?1:0)
            const shift=Math.abs(depth)-Math.abs(vertices[index+2])
            if(shift>compression.getComponent(corner))compression.setComponent(corner,shift)
          }
        }
      }
      reorient(panel)
      updateBuffers(panel)
    }
    body.userData.endCompression=compression
    head?.locate(body,originals);tail?.locate(body,originals)
    head?.shake(motion);tail?.shake(motion)
  }
  return {dent,restore}
}
