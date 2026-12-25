import * as T from 'three'
import {lampPower,glassStrain,glassThreshold,panelComposite,panelPulse,scrapeContact,suspensionStrike as panelStrike} from './scrape.js'
import {coveredSection,damagedFlow,rainfallWind,rainShelter,shelter} from './weather-cover.js'
import {finishMoisture,updateSurfaceWater,windshieldProjector} from './vehicle-finish.js'
import {headLamps,tailLamps} from './reflection-hulls.js'
import {concreteWall,speedwayWall,guardrailPaint} from './surface.js'
import {wallTyre} from './wheel-contact.js'
import {blockSize,fixedVertex,mapPanel,mapWarmPanels,panelDimensions,panelGlass,sharePanelMap,writePanelWeights} from './panel-maps.js'
import {collisionPanel,restPanelGeometry,sharedPanel} from './rival-panels.js'

const edge=(value,start,end)=>T.MathUtils.smoothstep(value,start,end)
const impactLift=(offset,slope)=>slope?T.MathUtils.clamp(offset*slope,-.14,.14):0
const dentBias=.22
function dentRun(offset,radius,slide){
  const station=offset/radius
  if(!slide||Math.abs(station)>=1.36)return station
  return station*(1-dentBias*slide*station*(1-edge(Math.abs(station),.55,1.36)))
}
function mergedDent(first,second,share,total,separation){
  const primary=first*(total-share),secondary=second*share
  const deeper=Math.max(primary,secondary),shallow=Math.min(primary,secondary)
  if(!deeper)return 0
  const overlap=shallow*(1-.2*(shallow/deeper)**2)
  return (primary+secondary-separation*overlap)/total
}
const sprayAt=(spray,right,forward)=>spray?T.MathUtils.lerp(spray[0],spray[1],edge(right,-.54,.54))*(1-edge(-forward,-.22,.72)):0
const severity=value=>Number.isFinite(value)?T.MathUtils.clamp(value,0,1):0
const damageBand=value=>Math.round(value*100)|(value>glassThreshold?128:0)
const mirrorThreshold=.23
const sideBand=value=>damageBand(value)+Number(value>mirrorThreshold)
const solidBarrier=id=>concreteWall(id)||speedwayWall(id)
const sliceSize=blockSize/8
const sliceMask=index=>1<<(Math.floor(index/sliceSize)&7)
// Mapping, deformation, seam repair and normal smoothing run sequentially.
// No scratch view survives its phase. Cached weights own a separate slice.
const scratch=new ArrayBuffer(65536)
const recent=new Uint32Array(scratch,0,8192)
const aliasScratch=new Uint16Array(scratch,recent.byteLength,blockSize/3)
const marked=new Uint8Array(scratch)
const weightScratch=new Float64Array(scratch,0,blockSize/3*5)
const normalBits=new Uint32Array(scratch)
const seamKeys=new Float64Array(scratch)
const normalSlots=new Uint16Array(scratch,0,8192)
const normalDeltas=new Uint8Array(scratch,normalSlots.byteLength,blockSize/3)
const normalLiterals=new Uint32Array(scratch,normalSlots.byteLength+normalDeltas.byteLength,blockSize)
const weightWarm=16 // Low four zone bits select the affected faces.
const slotFor=key=>Math.imul(Math.floor(key*16777216),0x9e3779b1)>>>16

// Restoring an earlier shader hook also restores its native layer. Keep
// live vectors out of serializable Material.userData.
const damageLayers=new WeakMap()
export const damageState=material=>damageLayers.get(material.onBeforeCompile)

function refreshMaterial(material){
  // Three keeps every prior program key on a live material. These effects
  // replace the previous variant, so release its references at the switch.
  material.dispose()
  material.needsUpdate=true
}

function resetMaterial(material,compile,cache){
  material.onBeforeCompile=compile
  material.customProgramCacheKey=cache
  refreshMaterial(material)
}

export function lampSlope(panels,material,lamp,front,side,tilt,center=lamp.y){
  let weight=0,east=0,up=0,depth=0,eastSq=0,upSq=0,cross=0,width=0,height=0
  const facing=front?1:-1
  let closest=Infinity
  for(const panel of panels){
    if(panel.material!==material)continue
    const {position,geometry}=panel,vertices=geometry.attributes.position.array
    for(let index=0;index<vertices.length;index+=9){
      const left=vertices[index]-lamp.x,middle=vertices[index+3]-lamp.x,right=vertices[index+6]-lamp.x
      const lateral=(left+middle+right)/3
      if(Math.abs(lateral)>lamp.w+.002||Math.abs((vertices[index+2]+vertices[index+5]+vertices[index+8])/3-lamp.z)>.22)continue
      const low=vertices[index+1]-center,mid=vertices[index+4]-center,high=vertices[index+7]-center
      const area=Math.abs((middle-left)*(high-low)-(right-left)*(mid-low))
      if(area<=1e-13)continue
      const vertical=(low+mid+high)/3
      if(Math.abs(vertical)<Math.abs(closest))closest=vertical
      if(Math.abs(vertical)>.105)continue
      const first=(vertices[index+2]-position[index+2])*facing
      const second=(vertices[index+5]-position[index+5])*facing
      const third=(vertices[index+8]-position[index+8])*facing
      const shift=(first+second+third)/3
      weight+=area;east+=area*lateral;up+=area*vertical;depth+=area*shift
      const moment=area/12
      eastSq+=moment*(left*left+middle*middle+right*right+9*lateral*lateral)
      upSq+=moment*(low*low+mid*mid+high*high+9*vertical*vertical)
      cross+=moment*(left*low+middle*mid+right*high+9*lateral*vertical)
      width+=moment*(left*first+middle*second+right*third+9*lateral*shift)
      height+=moment*(low*first+mid*second+high*third+9*vertical*shift)
    }
  }
  if(!weight){
    if(center===lamp.y&&Number.isFinite(closest)&&Math.abs(closest)>.105)lampSlope(panels,material,lamp,front,side,tilt,center+closest+Math.sign(closest)*.05)
    return
  }
  eastSq+=weight*.00016-east*east/weight;upSq+=weight*.00016-up*up/weight
  cross-=east*up/weight;width-=east*depth/weight;height-=up*depth/weight
  const area=eastSq*upSq-cross*cross
  tilt.setComponent(side*2,T.MathUtils.clamp((width*upSq-height*cross)/area,-.145,.145))
  tilt.setComponent(side*2+1,T.MathUtils.clamp((height*eastSq-width*cross)/area,-.105,.105))
}

function wallPose(vehicle){
  const pitch=vehicle.pitch||0,roll=vehicle.roll||0
  const cosine=Math.cos(pitch)
  return {base:.008+(vehicle.heave||0),forward:Math.sin(pitch),right:Math.sin(roll)*cosine,up:Math.cos(roll)*cosine}
}

function lensAnchor(panels,material,lamp,contact,front,solid,angles,slot,frame,expanded=false){
  const target=new T.Vector3(lamp.x,lamp.y,lamp.z)
  if(Number.isFinite(contact?.right)){
    target.x+=T.MathUtils.clamp(contact.right-lamp.x,-lamp.w*.68,lamp.w*.68)
    let rise=contact.paintRise||0
    if(contact.wall&&contact.pose){
      const pose=wallPose(contact.pose)
      const level=target.y*pose.up+pose.base+target.x*pose.right-target.z*pose.forward
      const rib=T.MathUtils.clamp(Math.floor((level-.001)/.294),0,2)
      rise=((solid?.469:.148+.294*rib)-level)/pose.up
    }
    target.y+=T.MathUtils.clamp(rise,-.048,.048)
  }
  const triangle=new T.Triangle(),point=new T.Vector3(),weights=new T.Vector3()
  const size=expanded?new T.Vector3(2*lamp.w+.04,.82,.91):new T.Vector3(2*lamp.w+.006,.27,.52)
  const bounds=new T.Box3().setFromCenterAndSize(new T.Vector3(lamp.x,lamp.y,lamp.z),size)
  let source,offset,nearest=Infinity
  for(const panel of panels){
    if(panel.material!==material)continue
    const vertices=panel.position??panel.geometry.attributes.position.array
    for(let index=0;index<vertices.length;index+=9){
      triangle.a.fromArray(vertices,index)
      triangle.b.fromArray(vertices,index+3)
      triangle.c.fromArray(vertices,index+6)
      if(!bounds.containsPoint(triangle.a)&&!bounds.containsPoint(triangle.b)&&!bounds.containsPoint(triangle.c)&&!bounds.intersectsTriangle(triangle))continue
      triangle.getNormal(point)
      if(point.lengthSq()===0||(!expanded&&!material.userData.lampCover&&point.z*(front?-1:1)<-.25))continue
      triangle.closestPointToPoint(target,point)
      if(point.x*lamp.x<=0||point.z*lamp.z<=0)continue
      const distance=point.distanceToSquared(target)
      if(distance>=nearest||!bounds.containsPoint(point)||!triangle.getBarycoord(point,weights))continue
      source=panel;offset=index;nearest=distance
    }
  }
  if(!source)return expanded?undefined:lensAnchor(panels,material,lamp,contact,front,solid,angles,slot,frame,true)
  const first=new T.Vector3(),second=new T.Vector3()
  function sample(vertices){
    triangle.a.fromArray(vertices,offset)
    triangle.b.fromArray(vertices,offset+3)
    triangle.c.fromArray(vertices,offset+6)
    first.subVectors(triangle.b,triangle.a)
    second.subVectors(triangle.c,triangle.a)
    point.copy(triangle.a).addScaledVector(first,weights.y).addScaledVector(second,weights.z)
  }
  sample(source.position??source.geometry.attributes.position.array)
  angles?.setComponent(slot,point.x*3.19+point.y*2.57+point.z*4.11)
  if(frame)point.toArray(frame.elements,0)
  triangle.getNormal(point)
  const east=Math.abs(point.x)>.95?new T.Vector3(0,0,front?1:-1):new T.Vector3(1,0,0)
  east.addScaledVector(point,-east.dot(point)).normalize()
  const up=new T.Vector3().crossVectors(point,east)
  const firstEast=east.dot(first),secondEast=east.dot(second)
  const firstUp=up.dot(first),secondUp=up.dot(second),upright=up.y<0?-1:1
  if(frame){
    east.toArray(frame.elements,3)
    up.multiplyScalar(upright).toArray(frame.elements,6)
  }
  return (anchor,across,rise,panes,corner)=>{
    if(panes)panes.setComponent(corner,source.geometry.attributes.glassPane.getX(offset/3))
    sample(source.geometry.attributes.position.array)
    anchor.set(point.x,point.y,point.z,anchor.w)
    triangle.getNormal(point)
    if(point.lengthSq()<.5)return
    across.copy(first).multiplyScalar(secondUp).addScaledVector(second,-firstUp)
    rise.copy(second).multiplyScalar(firstEast).addScaledVector(first,-secondEast)
    across.add(rise.cross(point)).normalize()
    rise.crossVectors(point,across).multiplyScalar(upright)
  }
}

const localizedDamage=`
      uniform vec4 panelDamage,panelSize,panelCenters,secondaryCenters,secondaryDamage;
      vec2 panelMask(vec3 point,vec4 amplitude){
        vec4 weights=mix(vec4(1.,0.,1.,0.),vec4(0.,1.,0.,1.),step(0.,point.zzxx));
        vec4 localized=(panelDamage-secondaryDamage)*(1.-smoothstep(.35,1.1,abs(point.xxzz-panelCenters)/panelSize.xxww));
        localized+=secondaryDamage*(1.-smoothstep(.35,1.1,abs(point.xxzz-secondaryCenters)/panelSize.xxww));
        weights*=amplitude*localized;
        return vec2(weights.x+weights.y,weights.z+weights.w)*smoothstep(vec2(.70,.72),vec2(.95,.92),abs(point.zx)/panelSize.yx);
      }
    `

function panelMotion(shader,panels){
  const {damage,dimensions,locations,motion}=panels
  shader.uniforms.panelDamage={value:damage}
  shader.uniforms.panelSize={value:dimensions}
  shader.uniforms.panelCenters={value:locations.centers}
  shader.uniforms.secondaryCenters={value:locations.secondary}
  shader.uniforms.secondaryDamage={value:locations.extra}
  shader.uniforms.panelMotion={value:motion}
  shader.vertexShader=localizedDamage+'uniform vec4 panelMotion;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vec2 flutter=panelMask(position,panelMotion)*(1.-smoothstep(.15,.48,abs(position.y/panelSize.z-.55)));
      transformed.xz+=sign(position.xz)*flutter.yx;
      transformed.y+=flutter.x*.43;`)
}

// WebGL's standard shadow pass substitutes a depth material, dropping the
// motion hook on paint and trim. Use the same displacement and live uniforms.
function panelDepth(panels){
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
  depth.customProgramCacheKey=()=>'panel-motion-depth'
  depth.onBeforeCompile=shader=>panelMotion(shader,panels)
  return depth
}

function followPanel(material,panels){
  const compile=material.onBeforeCompile,cache=material.customProgramCacheKey,key=cache.call(material)
  material.customProgramCacheKey=()=>`${key}-panel-motion`
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer)
    panelMotion(shader,panels)
  }
  damageLayers.set(material.onBeforeCompile,{kind:'motion',panels})
  refreshMaterial(material)
  return ()=>resetMaterial(material,compile,cache)
}

const damageSpray=`
      uniform vec2 damageSpray;
      float localWater(float moisture,vec2 point){
        float mist=mix(damageSpray.x,damageSpray.y,smoothstep(-.54,.54,point.x));
        return mix(moisture,1.,mist*(1.-smoothstep(-.22,.72,point.y)));
      }
    `

const fractureFacet=`
      vec3 edgeAlong=-dFdx(vViewPosition),edgeUp=-dFdy(vViewPosition);
      vec3 glassRight=cross(edgeUp,nonPerturbedNormal),glassTop=cross(nonPerturbedNormal,edgeAlong);
      float glassArea=dot(edgeAlong,glassRight);
      vec3 facet=(dot(edgeDirection,glassEast)*glassRight+dot(edgeDirection,glassUp)*glassTop)*sign(glassArea)/max(abs(glassArea),1e-10);
    `

const lensProjection=`
      vec3 dropLayer(vec2 cell,float footprint){
        vec3 random=fract(floor(cell).xyx*vec3(.113,.137,.119));
        random+=dot(random,random.yzx+23.7);
        random=fract((random.xxy+random.yzz)*random.zyx);
        float radius=.08+.198*random.z*random.z;
        vec2 offset=fract(cell)-.5-(random.xy-.5)*(.91-2.*radius);
        float feather=max(.025,footprint*47.);
        float density=(1.-smoothstep(radius-feather,radius+feather,length(offset)))*(1.-smoothstep(.001,.0032,footprint));
        density*=smoothstep(.11,.29,fract(random.x*7.81+random.y*3.73));
        return vec3(offset*density/radius,density);
      }
      vec3 lensBead(vec2 plane,float footprint,float rotation){
        if(footprint>=.0032)return vec3(0.);
        mat2 turn=mat2(.8,.6,-.6,.8);
        vec3 bead=dropLayer(turn*plane*vec2(116.,97.)+rotation,footprint);
        bead.xy=bead.xy*turn;
        if(footprint<.0016){
          vec3 mist=dropLayer(plane*vec2(221.,195.)-rotation,footprint*2.);
          if(mist.z*.72>bead.z)bead=mist*.72;
        }
        return bead;
      }
      float lensCoverage(vec3 offset,mat3 frame,vec3 surface,float curvature){
        vec3 axis=cross(frame[1],frame[2]);
        float alignment=abs(dot(axis,surface))/max(1e-12,length(surface));
        float separation=abs(dot(offset,axis));
        float limit=.008+curvature*dot(offset,offset);
        return smoothstep(.16,.47,alignment)*(1.-smoothstep(.63*limit,limit,separation));
      }
      float lensCrazing(vec2 plane,float footprint,float angle,float radius,float load){
        float extent=min(.037,radius*.29);
        float distanceToHit=length(plane);
        if(distanceToHit>=extent||footprint>=.0045)return 0.;
        float envelope=(1.-smoothstep(extent*.12,extent,distanceToHit))*load;
        float fine=1.-smoothstep(.0005,.0024,footprint);
        vec2 east=vec2(cos(angle),sin(angle));
        vec2 grain=vec2(dot(plane,east),dot(plane,vec2(-east.y,east.x)))*vec2(170.,517.);
        grain.y+=.29*sin(grain.x*2.7)+.19*sin(grain.x*4.1+grain.y*.43);
        vec3 seed=fract(floor(grain).xyx*vec3(.117,.103,.151));
        seed+=dot(seed,seed.zxy+27.5);
        float density=fract((seed.x+seed.z)*seed.y);
        float ridge=1.-smoothstep(.055,.28,abs(fract(grain.y)-.5));
        float haze=mix(.38,.12+density*(.25+.75*ridge),fine);
        return envelope*haze*(1.-smoothstep(.0018,.0045,footprint));
      }
    `

function coverDamage(material,panels){
  const compile=material.onBeforeCompile,cache=material.customProgramCacheKey,key=cache.call(material)
  const anchors=Array.from({length:4},()=>new T.Vector4(0,0,0,0))
  const east=anchors.map(()=>new T.Vector3(1,0,0)),up=anchors.map(()=>new T.Vector3(0,1,0))
  const frames=anchors.map(()=>new T.Matrix3())
  const panes=new T.Vector4(-1,-1,-1,-1)
  const wet=new T.Vector4(0,0,0,0),power=new T.Vector4(1,1,1,1),angle=new T.Vector4(0,0,0,0)
  material.customProgramCacheKey=()=>`${key}-lens-cover`
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer)
    panelMotion(shader,panels)
    shader.uniforms.coverHits={value:anchors}
    shader.uniforms.coverAcross={value:east};shader.uniforms.coverRise={value:up}
    shader.uniforms.coverFrame={value:frames}
    shader.uniforms.coverPanes={value:panes}
    shader.uniforms.coverMoisture={value:wet};shader.uniforms.coverPower={value:power}
    shader.uniforms.coverAngles={value:angle}
    shader.vertexShader='attribute vec3 panelRest; attribute float glassPane; varying float coverPane; varying vec3 coverPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      coverPane=glassPane;
      coverPoint=panelRest;`)
    shader.fragmentShader=`
      varying vec3 coverPoint;
      varying float coverPane;
      uniform vec4 coverPanes;
      uniform vec4 coverHits[4],coverPower,coverAngles;
      uniform mat3 coverFrame[4];
      uniform vec4 coverMoisture;
      ${lensProjection}
      ${crackPattern}
    `+shader.fragmentShader.replace('#include <lights_physical_fragment>',`
      int housing=coverPoint.z<0.?0:1;
      vec3 glassEast=dFdx(coverPoint),glassUp=dFdy(coverPoint);
      float footprint=max(length(glassEast),length(glassUp));
      vec3 edgeDirection=vec3(0.);
      int panes=coverHits[housing*2+1].w>0.?2:int(coverHits[housing*2].w>0.);
      for(int side=0;side<panes;side++){
        int corner=housing*2+side;
        vec4 impact=coverHits[corner];
        float load=smoothstep(.07,.76,1.-coverPower[corner]);
        if(impact.w<=0.||load<=0.||abs(coverPane-coverPanes[corner])>=.5)continue;
        mat3 frame=coverFrame[corner];
        vec3 offset=coverPoint-frame[0];
        if(dot(offset,offset)>impact.w*impact.w)continue;
        vec3 east=frame[1],up=frame[2];
        vec2 plane=vec2(dot(offset,east),dot(offset,up));
        float radius=impact.w*(.35+.65*load);
        vec3 line=radialCracks(plane,length(offset),load,footprint,coverAngles[corner],radius,impact.w);
        float exposure=lensCoverage(offset,frame,cross(glassEast,glassUp),2.9);
        float fracture=line.x*exposure;
        float haze=lensCrazing(plane,footprint,coverAngles[corner],impact.w,load)*exposure;
        haze*=1.-.58*coverMoisture[corner];
        diffuseColor.a=mix(diffuseColor.a,.79,haze);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.59,.65,.68),haze*.84);
        roughnessFactor=mix(roughnessFactor,.73,haze);
        metalnessFactor=mix(metalnessFactor,.04,haze);
        vec3 bead=vec3(0.);
        float pool=coverMoisture[corner]*exposure*load*(1.-smoothstep(radius*.32,radius,length(offset)));
        if((fracture>0.||pool>0.)&&coverMoisture[corner]>0.)bead=lensBead(plane,footprint,coverAngles[corner]);
        float film=coverMoisture[corner]*(.24+.62*bead.z)*(1.-smoothstep(.002,.009,footprint));
        diffuseColor.a=mix(diffuseColor.a,.9,fracture*(1.-film*.65));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.51,.64,.72),fracture*(1.-film*.53));
        metalnessFactor=mix(metalnessFactor,.07,fracture);
        roughnessFactor=mix(roughnessFactor,mix(.61,.09,film),fracture);
        edgeDirection+=fracture*(1.-film)*(line.y*east+line.z*up);
        float droplet=bead.z*pool;
        float rim=dot(bead.xy,bead.xy)*pool;
        diffuseColor.a=mix(diffuseColor.a,.54,droplet*.25+rim*.66);
        metalnessFactor=mix(metalnessFactor,.02,droplet);
        roughnessFactor=mix(roughnessFactor,.06,droplet);
        edgeDirection+=max(fracture*coverMoisture[corner],pool*1.43)*(bead.x*east+bead.y*up);
      }
      ${fractureFacet}
      normal=normalize(normal+facet*(.34/max(1.,length(facet)))*(1.-smoothstep(.0017,.006,footprint)));
      #include <lights_physical_fragment>`)
  }
  damageLayers.set(material.onBeforeCompile,{kind:'cover',panels,anchors,frames,panes,wet,power,angle})
  refreshMaterial(material)
  function attach(front,hits,across,rise,bindings){
    const start=front?0:2
    for(let side=0;side<2;side++){
      anchors[start+side]=hits[side];east[start+side]=across[side];up[start+side]=rise[side]
      frames[start+side]=bindings[side]
    }
  }
  function update(front,light,retained,angles){
    const start=front?0:2
    wet.setComponent(start,retained.value.x);wet.setComponent(start+1,retained.value.y)
    power.setComponent(start,light.x);power.setComponent(start+1,light.y)
    angle.setComponent(start,angles.x);angle.setComponent(start+1,angles.y)
  }
  function restore(){
    wet.set(0,0,0,0);power.set(1,1,1,1);angle.set(0,0,0,0)
    panes.set(-1,-1,-1,-1)
    resetMaterial(material,compile,cache)
  }
  return {material,attach,update,restore,panes}
}

function lampWater(car,front,moisture){
  const retained={value:new T.Vector2()}
  let exposedAt
  function collect(sim,rival,anchors){
    if(!sim?.settings?.wet)return restore()
    if(Number.isFinite(sim.clock)&&sim.clock===exposedAt)return
    const driver=rival||sim
    const heading=rival?rival.heading:sim.yaw-sim.road?.yaw
    const cosine=Math.cos(heading||0),sine=Math.sin(heading||0)
    const elapsed=sim.clock-exposedAt
    for(let index=0;index<2;index++){
      const anchor=anchors?.[index]
      const forward=anchor?.w?-anchor.z:(front?1:-1)*car.length*.42
      const across=anchor?.w?anchor.x:(index?1:-1)*car.width*.36
      const station=(rival?rival.distance:sim.progress)+forward*cosine-across*sine
      const side=(driver.side||0)+forward*sine+across*cosine
      const cover=sim.path?.track&&Number.isFinite(station)?rainShelter(sim.path,station,side,anchor?.w?anchor.y:car.height*.5):0
      const exposed=1-cover*(1-sprayAt(moisture.spray?.value,across,forward))
      const prior=retained.value.getComponent(index)
      const decay=Number.isFinite(elapsed)&&elapsed>=0?Math.exp(-elapsed/(exposed<prior?4.4:.32)):0
      retained.value.setComponent(index,exposed+(prior-exposed)*decay)
    }
    exposedAt=sim.clock
  }
  function restore(){retained.value.set(0,0);exposedAt=undefined}
  return {retained,collect,restore}
}

function lampDamage(material,car,panels,water,front=false){
  const compile=material.onBeforeCompile,cache=material.customProgramCacheKey
  const barrier=panels.barrier,reference=panels.lamps
  const key=cache.call(material),light=new T.Vector3(1,1,car.length)
  const anchors=[new T.Vector4(0,0,0,0),new T.Vector4(0,0,0,0)]
  const bindings=[],strikes=[],across=anchors.map(()=>new T.Vector3(1,0,0)),rise=anchors.map(()=>new T.Vector3(0,1,0))
  const angles=new T.Vector2()
  const frames=anchors.map(()=>new T.Matrix3())
  const cover=(front||panels.cover?.material.userData.lampCover==='both')?panels.cover:null
  const panes=cover?.panes??new T.Vector2(-1,-1),start=cover&&!front?2:0
  cover?.attach(front,anchors,across,rise,frames)
  const {retained}=water
  let needsLocation=true
  const tilt=new T.Vector4(0,0,0,0),rest=tilt.clone()
  material.userData.beamTilt=tilt
  const field=front?'headLight':'tailLight'
  material.userData[field]=light
  // Head and brake emitters have identical damage optics. Only the sign of
  // their depth changes. Keep cover partitions separate from exposed lenses.
  material.customProgramCacheKey=()=>`${key}-lamp${cover?'-covered':''}`
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer)
    shader.uniforms.lampPower={value:light}
    shader.uniforms.lampAxisSign={value:front?-1:1}
    shader.uniforms.lampFrame={value:frames}
    shader.uniforms.lampZones={value:anchors}
    panelMotion(shader,panels)
    const partition=cover?'':'attribute float glassPane; varying float lensPane; '
    if(!cover)shader.uniforms.lampPanes={value:panes}
    shader.vertexShader=partition+'attribute vec3 panelRest; uniform vec3 lampPower; uniform float lampAxisSign; varying float lensPower; varying vec3 lensPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      ${cover?'':'lensPane=glassPane;'}
      lensPoint=panelRest;
      float loss=mix(lampPower.x,lampPower.y,smoothstep(-.12,.12,panelRest.x));
      float depth=lampAxisSign*panelRest.z/lampPower.z;
      lensPower=mix(1.,loss,smoothstep(.29,.38,depth));`)
    shader.fragmentShader=`
      varying float lensPower;
      varying vec3 lensPoint;
      ${cover?'':'varying float lensPane; uniform vec2 lampPanes;'}
      uniform vec3 lampPower;
      uniform mat3 lampFrame[2];
      uniform vec4 lampZones[2];
    `+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float localLoss=0.;
      int emitters=lampZones[1].w>0.?2:int(lampZones[0].w>0.);
      for(int emitterSide=0;emitterSide<emitters;emitterSide++){
        float extent=lampZones[emitterSide].w;
        float load=smoothstep(.14,.76,1.-lampPower[emitterSide]);
        if(extent<=0.||load<=0.${cover?'':'||abs(lensPane-lampPanes[emitterSide])>=.5'})continue;
        mat3 zone=lampFrame[emitterSide];
        vec3 gap=lensPoint-zone[0];
        vec2 radial=vec2(dot(gap,zone[1]),dot(gap,zone[2]));
        float depth=abs(dot(gap,cross(zone[1],zone[2])));
        float radius=extent*(.27+.42*load);
        float shadow=load*(1.-smoothstep(.14,1.,length(radial*vec2(1.,1.55))/radius));
        localLoss=max(localLoss,shadow*(1.-smoothstep(.063,.17,depth)));
      }
      diffuseColor.rgb*=lensPower*(1.-.81*localLoss);`)
    if(cover)return
    shader.uniforms.lampHits={value:anchors}
    shader.uniforms.lampAcross={value:across}
    shader.uniforms.lampRise={value:rise}
    shader.uniforms.lampAngles={value:angles}
    shader.uniforms.lampMoisture=retained
    shader.fragmentShader=`
      uniform vec4 lampHits[2];
      uniform vec2 lampAngles;
      uniform vec2 lampMoisture;
      ${lensProjection}
      ${crackPattern}
    `+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 lensEast=dFdx(lensPoint),lensUp=dFdy(lensPoint);
      float footprint=max(length(lensEast),length(lensUp));
      float fracture=0.;
      int hits=lampHits[1].w>0.?2:int(lampHits[0].w>0.);
      for(int lensSide=0;lensSide<hits;lensSide++){
        vec4 hit=lampHits[lensSide];
        float lost=smoothstep(.07,.76,1.-lampPower[lensSide]);
        if(hit.w<=0.||lost<=0.||abs(lensPane-lampPanes[lensSide])>=.5)continue;
        mat3 frame=lampFrame[lensSide];
        vec3 offset=lensPoint-frame[0];
        if(dot(offset,offset)>hit.w*hit.w)continue;
        vec2 plane=vec2(dot(offset,frame[1]),dot(offset,frame[2]));
        float radius=hit.w*(.35+.65*lost);
        float crack=radialCracks(plane,length(offset),lost,footprint,lampAngles[lensSide],radius,hit.w).x;
        float haze=lensCrazing(plane,footprint,lampAngles[lensSide],hit.w,lost);
        crack=max(crack,.72*haze)*lensCoverage(offset,frame,cross(lensEast,lensUp),1.8);
        float film=lampMoisture[lensSide]*(1.-smoothstep(.002,.009,footprint));
        if(crack>0.&&film>0.)crack*=1.-film*(.25+.48*lensBead(plane,footprint,lampAngles[lensSide]).z);
        fracture=max(fracture,crack);
      }
      diffuseColor.rgb*=1.-.82*fracture;`)
  }
  damageLayers.set(material.onBeforeCompile,{kind:'lamp',panels,anchors,frames,panes,wet:retained.value,power:light,angle:angles,front,cover})
  refreshMaterial(material)
  function clearFracture(index){
    bindings[index]=null;strikes[index]=null
    panes.setComponent(start+index,-1)
    anchors[index].set(0,0,0,0);angles.setComponent(index,0)
    across[index].set(1,0,0);rise[index].set(0,1,0);frames[index].identity()
  }
  function update(left,right,damage){
    const hadBreak=light.x<=.93||light.y<=.93
    for(let index=0;index<2;index++){
      const broken=(index?right:left)<=.93
      if(broken===(light.getComponent(index)<=.93))continue
      needsLocation=true
      if(!broken){
        clearFracture(index)
        continue
      }
      strikes[index]=damage.contact
      for(let prior=(damage.priorContacts?.length??0)-1;prior>=0;prior--){
        const hit=damage.priorContacts[prior]
        if(lampPower(hit,index?1:-1,front)>.93)break
        strikes[index]=hit.contact??strikes[index]
      }
    }
    light.x=left;light.y=right
    if(hadBreak&&left>.93&&right>.93)return cover?.material??material
  }
  function locate(body,panels,contact){
    needsLocation=false
    const {lamps}=front?headLamps(body):tailLamps(body)
    const intact=front?reference.head:reference.tail
    rest.set(0,0,0,0)
    for(let index=0;index<2;index++){
      const slot=index?(front?1:2):0,lamp=lamps[slot],initial=intact[slot]
      const extent=initial.w?T.MathUtils.clamp(initial.w*1.36,.067,.24):0
      const anchor=anchors[index]
      if(!bindings[index])anchor.set(lamp.x,lamp.y,lamp.z,extent)
      if(!extent||!panels.length)continue
      lampSlope(panels,material,lamp,front,index,rest)
      if(light.getComponent(index)>.93)continue
      if(!bindings[index]){
        const lens=cover?.material??material
        bindLensPanes(panels,lens)
        bindings[index]=lensAnchor(panels,lens,initial,strikes[index]??contact,front,barrier.value,angles,index,frames[index])
        if(bindings[index])strikes[index]=null
        else anchor.w=0
      }
      bindings[index]?.(anchor,across[index],rise[index],panes,start+index)
    }
    tilt.copy(rest)
  }
  function bindFresh(body,panels,contact){
    if(needsLocation)locate(body,panels,contact)
  }
  function shake(motion,sim,rival){
    water.collect(sim,rival,anchors)
    cover?.update(front,light,retained,angles)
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
    clearFracture(0);clearFracture(1)
    light.set(1,1,car.length);tilt.set(0,0,0,0);rest.set(0,0,0,0)
    delete material.userData[field]
    delete material.userData.beamTilt
    resetMaterial(material,compile,cache)
  }
  return {update,locate,bindFresh,shake,restore}
}

function fractureNoise(key){
  const mixed=key%4096
  const square=(mixed*mixed+349)%4096
  return (square*(4095-square))%4096/4096
}

function windshieldRays(sample,hit,anchor,east,up,seed){
  const rays=[],normal=new T.Vector3().crossVectors(east,up)
  const point=new T.Vector3(),side=new T.Vector3(),rise=new T.Vector3(),offset=new T.Vector3()
  function project(start,distance,angle){
    let {across,height}=start
    const lateral=Math.cos(angle),vertical=Math.sin(angle)
    for(let iteration=0;iteration<5;iteration++){
      sample(point,across,height)
      offset.subVectors(point,anchor)
      const depth=normal.dot(offset)
      const radius=Math.sqrt(Math.max(0,distance*distance-depth*depth))
      const errorX=radius*lateral-east.dot(offset),errorY=radius*vertical-up.dot(offset)
      if(errorX*errorX+errorY*errorY<1e-10){
        if(Math.abs(depth)>.009+.57*distance*distance)return
        return {across,height}
      }
      const stepX=across>.5?-.001:.001,stepY=height>.5?-.001:.001
      sample(side,across+stepX,height).sub(point).divideScalar(stepX)
      sample(rise,across,height+stepY).sub(point).divideScalar(stepY)
      const width=east.dot(side),slope=up.dot(side),lean=east.dot(rise),lift=up.dot(rise)
      const determinant=width*lift-slope*lean
      if(Math.abs(determinant)<1e-8)return
      across+=(errorX*lift-errorY*lean)/determinant
      height+=(errorY*width-errorX*slope)/determinant
      if(across< -1||across>1||height<0||height>1)return
    }
  }
  for(let sector=0;sector<11;sector++){
    const key=Math.floor(seed*1024)+sector*191
    const noise=fractureNoise(key),bias=(noise-.5)*.34,heading=sector*2*Math.PI/11-seed-bias
    const spread=.274-Math.abs(bias)
    const limit=(.066+anchor.w*.38)*(.49+noise*.51)
    function zigzagAt(distance){
      const along=distance*63
      const joint=Math.floor(along),first=fractureNoise(key+(joint+1)*131)
      const next=fractureNoise(key+(joint+2)*131)
      const zigzag=((T.MathUtils.lerp(first,next,along-joint)-.5)*.0052+Math.sin(along*.69+noise*6)*.0022)*edge(distance,0,.017)
      return T.MathUtils.clamp(zigzag,-spread*distance,spread*distance)
    }
    const splitIndex=Math.round((.09+.27*noise)*.446*63),origin=splitIndex/63
    const splitLimit=Math.min(limit,origin+limit*(.26+.35*noise))
    const direction=noise<.5?-1:1,angle=.15+.23*noise
    function trace(points,index,end){
      let previous=points[0]??hit
      function at(distance){
        const zigzag=zigzagAt(distance)
        let radial=-zigzag
        if(points===fork){
          const split=distance-origin
          radial+=direction*(angle*split-zigzag*.53*edge(split,0,.019))
        }
        const offset=Math.asin(radial/distance)
        if(Math.abs(offset-bias)>.28559)return
        return project(previous,distance,heading+offset)
      }
      for(;index<=Math.ceil(end*63);index++){
        const distance=Math.min(index/63,end)
        const vertex=at(distance)
        if(!vertex){
          let low=(index-1)/63,high=index/63,tip
          for(let iteration=0;iteration<12;iteration++){
            const middle=(low+high)/2,projected=at(middle)
            if(projected){low=middle;tip=projected}
            else high=middle
          }
          if(tip&&low<distance)points.push(tip)
          break
        }
        points.push(vertex)
        previous=vertex
      }
    }
    const points=[],fork=[]
    trace(points,1,limit)
    if(!points.length)continue
    if(points.length>splitIndex){
      fork.push(points[splitIndex-1])
      trace(fork,splitIndex+1,splitLimit)
      if(fork.length<2)fork.length=0
    }
    const rings=[],frequency=8.9/.446
    for(let index=0;index<=limit*frequency*.76+noise;index++){
      const ringSeed=fractureNoise(key+(index+1)*457)
      if(ringSeed<=.24)continue
      const radius=(index+.5-noise)/frequency
      if(radius<.002)continue
      const reach=.076+ringSeed*.192
      let arc=[]
      for(let step=-3;step<=3;step++){
        const fraction=reach*step/3
        let distance=radius
        for(let repeat=0;repeat<4;repeat++)distance=(radius-zigzagAt(distance)*.48)/(1+fraction*(noise-.5)*.7)
        const offset=Math.asin(fraction-zigzagAt(distance)/distance)
        const vertex=Math.abs(offset-bias)<=.28559&&distance<limit*(.4+ringSeed*.29)&&project(hit,distance,heading+offset)
        if(vertex)arc.push(vertex)
        else if(arc.length){
          if(arc.length>1)rings.push(arc)
          arc=[]
        }
      }
      if(arc.length>1)rings.push(arc)
    }
    rays.push({...points.at(-1),sector,points,fork,rings})
  }
  return rays
}

const crackPattern=`
      vec3 fractureNoise(vec3 key){
        vec3 mixed=mod(key,4096.);
        vec3 square=mod(mixed*mixed+349.,4096.);
        return mod(square*(4095.-square),4096.)/4096.;
      }
      vec3 radialCracks(vec2 point,float distanceToHit,float load,float span,float seed,float radius,float fullRadius){
        if(distanceToHit>radius||load<=0.)return vec3(0.);
        float angle=(dot(point,point)>1e-12?atan(point.y,point.x):0.)+seed;
        float sector=floor(angle*1.7507044+.5);
        float along=distanceToHit*63.;
        float joint=floor(along);
        float key=floor(seed*1024.)+mod(sector,11.)*191.;
        vec3 samples=fractureNoise(key+vec3(0.,joint+1.,joint+2.)*131.);
        float noise=samples.x;
        float bias=(noise-.5)*.34,field=angle-sector*.57119866+bias;
        vec2 breaks=samples.yz-.5;
        float zigzag=(mix(breaks.x,breaks.y,fract(along))*.0052+sin(along*.69+noise*6.)*.0022)*smoothstep(.0,.017,distanceToHit);
        float spread=(.274-abs(bias))*distanceToHit;
        zigzag=clamp(zigzag,-spread,spread);
        float radial=distanceToHit*sin(field)+zigzag;
        float limit=radius*(.49+noise*.51);
        vec2 direction=point/max(.0001,length(point));
        vec2 across=vec2(-direction.y,direction.x);
        vec2 edgeAxis=across*sign(radial);
        float line=abs(radial);
        float split=distanceToHit-floor((.09+.27*noise)*fullRadius*63.+.5)/63.;
        float forkSign=noise<.5?-1.:1.;
        float fork=radial*forkSign-split*(.15+.23*noise)+zigzag*.53*smoothstep(0.,.019,split);
        if(split>0.&&split<limit*(.26+.35*noise)&&abs(fork)+.00027<line){
          line=abs(fork)+.00027;
          edgeAxis=(across*forkSign-direction*(.15+.23*noise))*sign(fork);
        }
        float frequency=min(72.,8.9/fullRadius);
        float ring=(distanceToHit+radial*(noise-.5)*.7+zigzag*.48)*frequency+noise;
        float ringSeed=fractureNoise(vec3(key+(floor(ring)+1.)*457.)).x;
        float ribs=abs(fract(ring)-.5)/frequency;
        float reach=(.076+ringSeed*.192)*distanceToHit;
        if(distanceToHit<limit*(.4+ringSeed*.29)&&ringSeed>.24&&abs(radial)<reach&&ribs+.00032<line){
          line=ribs+.00032;
          edgeAxis=direction*sign(fract(ring)-.5);
        }
        float crater=(1.-smoothstep(.001,.008+noise*.003,distanceToHit))*load;
        float feather=max(.00013,span*.53);
        float width=.00037+.00025*noise+.00019*(1.-smoothstep(.012,.087,distanceToHit));
        float opacity=(1.-smoothstep(.00012,width+feather,line))*min(1.,.0022/feather);
        float strength=max(crater,opacity*sqrt(load)*(1.-smoothstep(limit*.72,limit,distanceToHit)));
        float slope=smoothstep(.00004,width*.76,line)*(1.-crater);
        return vec3(strength,edgeAxis*slope);
      }`

function bindLensPanes(panels,material){
  let firstPane=0
  for(const panel of panels){
    if(panel.material!==material)continue
    const {geometry}=panel
    if(geometry.attributes.glassPane)return
    const {labels,total}=glassIslands(panel,firstPane)
    geometry.setAttribute('glassPane',new T.BufferAttribute(labels,1))
    firstPane+=total
  }
}

function glassIslands(panel,firstPane){
  return panelGlass(panel,firstPane,scratch)
}

// Crack projection can sample the original glass before a new dent has
// restored the previous one. Only displaced spans need a private copy.
function glassNormal(panel,index,target){
  const block=Math.floor(index/blockSize)
  for(let range=panel.sparseNormals?.[block];range;range=range.next){
    if(index>=range.begin&&index<range.begin+range.components)return target.fromArray(range.values,index-range.begin)
  }
  return target.fromArray(panel.normal,index)
}

function glazingDamage(material,car,damage,locations,moisture,wipers,{labels,sides,nearest:leadingEdge}){
  const {centers,secondary,extra}=locations
  const compile=material.onBeforeCompile,cache=material.customProgramCacheKey
  const key=cache.call(material)
  const anchors=Array.from({length:8},()=>new T.Vector4(0,0,0,0))
  const projections=[]
  const lastLoads=new T.Vector4(0,0,0,0)
  const panes=new Float32Array(8)
  const crackAngles=new Float32Array(8)
  const across=anchors.map(()=>new T.Vector3()),rise=anchors.map(()=>new T.Vector3())
  const axis=new T.Vector3(),projection={}
  const triangle=new T.Triangle(),target=new T.Vector3(),candidate=new T.Vector3(),weights=new T.Vector3(),normal=new T.Vector3()
  let screenProject
  function clearImpact(slot){
    anchors[slot].set(0,0,0,0)
    across[slot].set(0,0,0);rise[slot].set(0,0,0)
    crackAngles[slot]=0;projections[slot]=null;panes[slot]=0
  }
  function locate(panel,face,location,amount,slot,prior){
    const vertices=panel.position
    const anchor=anchors[slot]
    if(!amount){if(anchor.w)clearImpact(slot);return}
    if(anchor.w){anchor.w=amount;return}
    const side=face>=2,sign=face%2?1:-1
    const east=side?car.width*0.42*sign:location*0.78
    const widthScale=side?.2:1
    const south=side?location*0.62:car.length*0.18*sign
    const lift=(prior?locations.nextRise:locations.rise).getComponent(face)
    const level=car.height*.72+T.MathUtils.clamp(lift*(side?.7:.43),-.08,.1)
    const limit=car.length*(face===1?.49:.34)
    const partitioned=sides?.includes(3)
    function closest(project){
      let best=Infinity,nearest=-1
      for(let index=0;index<vertices.length;index+=3){
        const lateral=vertices[index],height=vertices[index+1],along=vertices[index+2]
        if(height<car.height*0.61||height>car.height*0.9||Math.abs(along)>limit||Math.abs(lateral)>car.width*.48)continue
        if(side){
          if(sides?sides[labels[index/3]]!==(sign<0?1:2):lateral*sign<car.width*.24)continue
        }else if(along*sign<car.length*.04)continue
        else if(partitioned){
          const label=labels[index/3]
          if(sides[label]!==3||face===1&&leadingEdge[label]<0)continue
        }
        const distance=((lateral-east)*widthScale)**2+(along-south)**2+(height-level)**2
        if(distance>=best||project&&!project(axis.set(lateral,height,along),projection))continue
        best=distance;nearest=index
      }
      return nearest
    }
    let nearest=closest()
    if(nearest<0)return
    if(face===0&&wipers?.sample){
      screenProject??=windshieldProjector(wipers)
      if(!screenProject(axis.fromArray(vertices,nearest),projection)){
        const windshield=closest(screenProject)
        if(windshield>=0)nearest=windshield
      }
    }
    anchor.set(vertices[nearest],vertices[nearest+1],vertices[nearest+2],amount)
    panes[slot]=labels[nearest/3]
    glassNormal(panel,nearest,axis)
    if(sides){
      target.set(east*widthScale,level,south)
      let best=candidate.set(anchor.x*widthScale,anchor.y,anchor.z).distanceToSquared(target)
      for(let index=0;index<vertices.length;index+=9){
        if(labels[index/3]!==panes[slot])continue
        triangle.a.fromArray(vertices,index)
        triangle.b.fromArray(vertices,index+3)
        triangle.c.fromArray(vertices,index+6)
        if(side){
          triangle.a.x*=widthScale;triangle.b.x*=widthScale;triangle.c.x*=widthScale
        }
        triangle.closestPointToPoint(target,candidate)
        const distance=candidate.distanceToSquared(target)
        if(!(distance<best)||Math.abs(candidate.z)>limit||candidate.y<car.height*.61||candidate.y>car.height*.9)continue
        if(!side&&candidate.z*sign<car.length*.04||Math.abs(candidate.x)>car.width*.48*widthScale)continue
        if(face===0&&screenProject){
          if(!screenProject(candidate,projection))continue
          if(wipers.sample(normal,projection.across,projection.height).distanceToSquared(candidate)>9e-8)continue
        }
        if(!triangle.getBarycoord(candidate,weights))continue
        best=distance
        anchor.set(candidate.x/widthScale,candidate.y,candidate.z,amount)
        glassNormal(panel,index,axis).multiplyScalar(weights.x)
        axis.addScaledVector(glassNormal(panel,index+3,normal),weights.y)
        axis.addScaledVector(glassNormal(panel,index+6,normal),weights.z)
      }
    }
    const phase=anchor.x*3.19+anchor.y*2.57+anchor.z*4.11+slot*.73
    crackAngles[slot]=T.MathUtils.euclideanModulo(phase,2*Math.PI)
    axis.normalize()
    if(!axis.lengthSq())axis.set(side?sign:0,0,side?0:sign)
    if((side?axis.x:axis.z)*sign<0)axis.negate()
    const tangent=across[slot].set(side?0:1,0,side?1:0)
    if(Math.abs(tangent.dot(axis))>.96)tangent.set(0,1,0)
    tangent.addScaledVector(axis,-axis.dot(tangent)).normalize()
    rise[slot].crossVectors(axis,tangent)
    if(rise[slot].y<0)rise[slot].negate()
    if(prior&&panes[slot]===panes[face]&&Math.hypot(anchor.x-prior.x,anchor.y-prior.y,anchor.z-prior.z)<.14)clearImpact(slot)
  }
  function update(panel){
    for(let face=0;face<4;face++){
      const load=damage.getComponent(face)
      if(lastLoads.getComponent(face)===load)continue
      lastLoads.setComponent(face,load)
      const amount=glassStrain(load,car)
      const repeat=amount*edge(extra.getComponent(face),.07,.39)
      locate(panel,face,centers.getComponent(face),amount,face)
      locate(panel,face,secondary.getComponent(face),repeat,face+4,anchors[face])
    }
  }
  function windshieldHit(slot){
    const point=anchors[slot]
    if(projections[slot]?.strain===point.w)return projections[slot]
    const hit={strain:point.w}
    if(!screenProject?.(point,hit))return
    hit.rays=windshieldRays(wipers.sample,hit,point,across[slot],rise[slot],crackAngles[slot])
    projections[slot]=hit
    return hit
  }
  material.customProgramCacheKey=()=>`${key}-fractured-glazing`
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer)
    shader.uniforms.glassBreaks={value:anchors}
    // Keep face indices stable on partial repair. A dynamic bound avoids
    // expanding all eight copies of the branching radial crack shader.
    shader.uniforms.glassBreakCount={get value(){
      let count=anchors.length
      while(count&&anchors[count-1].w<=0)count--
      return count
    }}
    shader.uniforms.crackPanes={value:panes}
    shader.uniforms.crackAngles={value:crackAngles}
    shader.uniforms.glassAcross={value:across}
    shader.uniforms.glassRise={value:rise}
    shader.uniforms.crackMoisture=shader.uniforms.fineMoisture??moisture.mist??{value:0}
    shader.uniforms.damageSpray=shader.uniforms.finishSpray??{value:new T.Vector2()}
    shader.uniforms.windowDimensions={value:new T.Vector3(car.width,car.height,car.length)}
    shader.vertexShader='attribute vec3 panelRest; attribute float glassPane; varying float paneId; varying vec3 glassPosition; varying vec2 sprayPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      paneId=glassPane;
      glassPosition=panelRest;
      sprayPoint=position.xz;`)
    shader.fragmentShader=`
      varying vec3 glassPosition;
      varying float paneId;
      varying vec2 sprayPoint;
      uniform vec3 windowDimensions;
      uniform vec4 glassBreaks[8];
      uniform int glassBreakCount;
      uniform float crackPanes[8];
      uniform float crackAngles[8];
      uniform vec3 glassAcross[8],glassRise[8];
      uniform float crackMoisture;
      ${damageSpray}
      ${lensProjection}
      ${crackPattern}
    `+shader.fragmentShader.replace('#include <lights_physical_fragment>',`
      vec3 glassEast=dFdx(glassPosition),glassUp=dFdy(glassPosition);
      float glassSpan=max(length(glassEast),length(glassUp));
      vec3 paneNormal=cross(glassEast,glassUp);
      paneNormal/=max(1e-12,length(paneNormal));
      float fracture=0.;
      float impactCore=0.;
      int crackSlot=0;
      vec2 crackPlane=vec2(0.);
      vec3 edgeDirection=vec3(0.);
      for(int index=0;index<glassBreakCount;index++){
        vec4 impact=glassBreaks[index];
        if(impact.w<=0.||abs(paneId-crackPanes[index])>.5)continue;
        vec3 offset=glassPosition-impact.xyz;
        float radius=.066+impact.w*.38;
        float lengthSq=dot(offset,offset);
        if(lengthSq>radius*radius)continue;
        vec3 axis=cross(glassAcross[index],glassRise[index]);
        float alignment=abs(dot(axis,paneNormal));
        float separation=abs(dot(axis,offset));
        float limit=.009+.57*lengthSq;
        if(alignment<.54||separation>limit)continue;
        vec2 plane=vec2(dot(offset,glassAcross[index]),dot(offset,glassRise[index]));
        float weight=smoothstep(.54,.84,alignment)*(1.-smoothstep(limit*.69,limit,separation));
        float distanceToHit=sqrt(lengthSq);
        vec3 crack=radialCracks(plane,distanceToHit,impact.w,glassSpan,crackAngles[index],radius,.446);
        if(weight*crack.x>fracture){
          fracture=weight*crack.x;
          crackSlot=index;
          crackPlane=plane;
          impactCore=1.-smoothstep(.0025,.014,distanceToHit);
          edgeDirection=crack.y*glassAcross[index]+crack.z*glassRise[index];
        }
      }
      vec3 windowCoords=abs(glassPosition)/windowDimensions;
      float paneEnd=crackSlot==1||crackSlot==5?.49:.34;
      fracture*=smoothstep(.56,.61,windowCoords.y)*(1.-smoothstep(paneEnd,paneEnd+.03,windowCoords.z))*(1.-smoothstep(.46,.49,windowCoords.x));
      impactCore*=fracture*(1.-smoothstep(.0012,.005,glassSpan));
      float shardDetail=impactCore*(1.-smoothstep(.00048,.0019,glassSpan));
      if(shardDetail>0.){
        vec2 cell=(crackPlane+vec2(.27*crackPlane.y,-.16*crackPlane.x))*371.+crackAngles[crackSlot];
        cell+=.16*sin(cell.yx*1.6);
        vec2 shardCell=floor(cell);
        float halfCell=step(1.,dot(fract(cell),vec2(1.)));
        float key=shardCell.x*257.+shardCell.y*103.+halfCell*191.;
        vec3 fragment=fractureNoise(key+vec3(17.,59.,83.));
        edgeDirection+=shardDetail*((fragment.x-.5)*glassAcross[crackSlot]+(fragment.y-.5)*glassRise[crackSlot]);
        impactCore+=shardDetail*(fragment.z-.5);
      }
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.56,.67,.72),fracture*.86);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.22,.25,.27),impactCore*.18);
      diffuseColor.a=mix(diffuseColor.a,1.,fracture*.72);
      roughnessFactor=mix(roughnessFactor,.67,fracture);
      roughnessFactor=mix(roughnessFactor,.82,impactCore*.34);
      metalnessFactor=mix(metalnessFactor,.09,fracture);
      float edgeDetail=fracture*(1.-smoothstep(.00063,.0028,glassSpan));
      if(edgeDetail>0.){
        vec2 cell=crackPlane*vec2(163.,189.)+crackAngles[crackSlot];
        float key=dot(floor(cell),vec2(353.,149.));
        vec3 noise=fractureNoise(key+vec3(0.,149.,353.));
        vec2 blend=smoothstep(vec2(.08),vec2(.92),fract(cell));
        float across=mix(noise.x,noise.z,blend.x);
        float along=mix(noise.y,fractureNoise(vec3(key+502.)).x,blend.x);
        float grain=mix(across,along,blend.y);
        vec3 axis=glassAcross[crackSlot]*.59+glassRise[crackSlot]*.81;
        float face=dot(edgeDirection,axis);
        float shade=clamp(.66*(1.-grain)-.34*face,0.,.83);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.17,.23,.28),shade*edgeDetail);
        diffuseColor.a*=1.-.36*shade*edgeDetail;
        roughnessFactor=mix(roughnessFactor,.16+.42*grain,edgeDetail);
        edgeDirection*=.59+.88*grain;
      }
      float retained=0.;
      if(fracture>0.&&glassSpan<.006){
        float water=localWater(crackMoisture,sprayPoint);
        vec3 bead=vec3(0.);
        if(water>0.)bead=lensBead(crackPlane,glassSpan,crackAngles[crackSlot]);
        retained=fracture*water*(.38+.62*bead.z)*(1.-smoothstep(.0011,.006,glassSpan));
        edgeDirection+=water*(bead.x*glassAcross[crackSlot]+bead.y*glassRise[crackSlot]);
        roughnessFactor=mix(roughnessFactor,.073,retained);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.19,.27,.34),retained*.68);
        diffuseColor.a=mix(diffuseColor.a,1.,retained*.54);
      }
      ${fractureFacet}
      float bevel=fracture*(1.-smoothstep(.0017,.006,glassSpan))*(1.-.71*retained);
      vec3 deflection=facet*min(.43,.43/max(.001,length(facet)))*bevel;
      normal=normalize(normal+deflection);
      #ifdef USE_CLEARCOAT
        clearcoatNormal=normalize(clearcoatNormal+deflection);
      #endif
      #include <lights_physical_fragment>`)
  }
  damageLayers.set(material.onBeforeCompile,{kind:'glass',car,anchors,across,rise,panes,crackAngles,moisture})
  refreshMaterial(material)
  function restore(){
    for(let slot=0;slot<anchors.length;slot++)clearImpact(slot)
    resetMaterial(material,compile,cache)
  }
  return {update,restore,anchors,windshieldHit}
}

function carbonSill(body,car){
  if(car.id!==15&&car.id!==36)return
  for(const mesh of body.children){
    if(!mesh.material?.userData.panelFollower)continue
    const position=restPanelGeometry(mesh.geometry).attributes.position
    let left=0,right=0
    for(let index=0;index<position.count;index++){
      if(Math.abs(position.getZ(index))>.55||position.getY(index)>.214||position.getY(index)<.07)continue
      const side=position.getX(index)
      if(Math.abs(side)<car.width*.415)continue
      if(side>0)right++;else left++
      if(left>=90&&right>=90)return mesh.material
    }
  }
}

function scuffs(material,panels,composite,rubs,donor,moisture,sill=false){
  const {locations}=panels
  const compile=material.onBeforeCompile,cache=material.customProgramCacheKey
  const key=cache.call(material),trim=sill||material.userData.trimScuffs===true
  const carbon=material.userData.panelCarbon===true
  const aramid=material.userData.panelAramid===true
  const film=material.userData.panelFilm===true&&!!panels.paint
  // Share the large scuff program across steel, carbon and aramid bodies.
  // The mask remains a vertex attribute, selected once per draw. Zero the
  // inactive varying explicitly since missing attributes may retain a GL
  // constant from a different VAO. WebGPU keeps its per-mesh vertex layouts.
  const defaults=material.defaultAttributeValues
  if(!trim)material.defaultAttributeValues={...defaults,panelCarbon:[0],panelAramid:[0]}
  material.customProgramCacheKey=()=>`${key}-${sill?'sill':trim?'trim':'paint'}${film?'-film':''}-scuffs`
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer)
    panelMotion(shader,panels)
    shader.uniforms.panelComposite={value:trim?1:composite}
    shader.uniforms.roadSkin={value:panels.roadSkin}
    if(sill)shader.uniforms.sillHeight={value:panels.sillHeight}
    if(film)shader.uniforms.underFilm={value:panels.paint.color}
    shader.uniforms.scuffMoisture=moisture
    shader.uniforms.damageSpray=moisture.spray??{value:new T.Vector2()}
    shader.uniforms.panelRise={value:locations.rise}
    shader.uniforms.secondaryRise={value:locations.nextRise}
    shader.uniforms.panelSlope={value:locations.tilt}
    shader.uniforms.secondarySlope={value:locations.nextTilt}
    shader.uniforms.panelSlide={value:locations.slide}
    shader.uniforms.secondarySlide={value:locations.nextSlide}
    shader.uniforms.wallScrapes={value:rubs.marks}
    shader.uniforms.wallPigments={value:rubs.pigments}
    shader.uniforms.wallPasses=rubs.passes
    shader.uniforms.wallRise={value:rubs.rise}
    shader.uniforms.solidWall=rubs.solid
    shader.uniforms.transferStreaks={value:donor.streaks}
    shader.uniforms.transferPigments={value:donor.pigments}
    shader.uniforms.transferAxes={value:donor.axes}
    shader.uniforms.tyrePrints={value:donor.rubber}
    shader.uniforms.tyreSlopes={value:donor.slopes}
    shader.uniforms.tyreLayers=donor.layers
    shader.uniforms.tyreDepth={value:donor.depth}
    shader.uniforms.transferPasses=donor.passes
    if(!trim)shader.uniforms.panelSubstrate={value:carbon?1:aramid?2:0}
    const zones=trim?'':'uniform int panelSubstrate; varying float carbonWeight,aramidWeight;\n'
    shader.vertexShader=zones+(trim?'':'attribute float panelCarbon,panelAramid;\n')+'attribute vec3 panelRest; varying vec3 panelPoint; varying vec2 sprayPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      panelPoint=panelRest;
      sprayPoint=position.xz;
      ${trim?'':`carbonWeight=0.;aramidWeight=0.;
      if(panelSubstrate==1)carbonWeight=panelCarbon;
      if(panelSubstrate==2)aramidWeight=panelAramid;`}`)
    shader.fragmentShader=(trim?'#define SCUFF_TRIM\n':'')+localizedDamage+`
      ${zones}
      varying vec3 panelPoint;
      varying vec2 sprayPoint;
      uniform float panelComposite,scuffMoisture,roadSkin;
      ${sill?'uniform float sillHeight;':''}
      ${film?'uniform vec3 underFilm;':''}
      ${damageSpray}
      uniform vec4 panelRise,secondaryRise,panelSlope,secondarySlope;
      uniform vec4 panelSlide,secondarySlide;
      uniform vec4 wallScrapes[8];
      uniform vec4 wallPigments[8];
      uniform float wallRise[8];
      uniform int wallPasses;
      uniform bool solidWall;
      uniform vec4 transferStreaks[8];
      uniform vec3 transferPigments[8];
      uniform vec2 transferAxes[8];
      uniform vec4 tyrePrints[4];
      uniform vec4 tyreSlopes[4];
      uniform int tyreLayers;
      uniform vec4 tyreDepth;
      uniform int transferPasses;
      float scuffHash(vec2 cell){
        vec3 mixed=fract(cell.xyx*vec3(.1031,.103,.0973));
        mixed+=dot(mixed,mixed.yzx+33.33);
        return fract((mixed.x+mixed.y)*mixed.z);
      }
      float rubberArc(float turns,float segments,float seed){
        float phase=turns*segments+seed;
        vec2 joints=mod(floor(phase)+vec2(0.,1.),segments);
        return mix(scuffHash(vec2(joints.x,seed)),scuffHash(vec2(joints.y,seed)),smoothstep(.03,.97,fract(phase)));
      }
      float foldDepth(float gap,float height,float radius,float pressure,float slide){
        if(pressure<.32)return 0.;
        float station=gap/radius;
        float edge=station*(1.-${dentBias}*slide*station*(1.-smoothstep(.55,1.36,abs(station))));
        float run=edge*radius;
        float span=1.-smoothstep(.18,.72,abs(edge));
        float ridge=height+.085*run+.038*abs(run+.068)-.017*sin(run*9.4);
        float line=abs(ridge-.093);
        float split=abs(ridge+.026+.23*run);
        float buckle=.0057*(1.-smoothstep(.001,.038,line));
        buckle-=.0039*(1.-smoothstep(.001,.027,split))*(1.-smoothstep(-.18,.28,edge));
        float end=abs(abs(edge)-.356+.46*height+.056*sin(12.*height));
        buckle+=.0046*(1.-smoothstep(.003,.049,end))*(1.-smoothstep(.052,.22,abs(height)));
        return buckle*span*smoothstep(.32,.94,pressure);
      }
      float faceFold(int face,float run,float radius,float mask){
        if(mask<=.16)return 0.;
        float height=panelPoint.y-panelSize.z*.54;
        float share=secondaryDamage[face];
        float gap=run-panelCenters[face];
        float depth=foldDepth(gap,height-panelRise[face]-clamp(gap*panelSlope[face],-.14,.14),radius,panelDamage[face]-share,panelSlide[face]);
        if(share>.32){
          gap=run-secondaryCenters[face];
          depth+=foldDepth(gap,height-secondaryRise[face]-clamp(gap*secondarySlope[face],-.14,.14),radius,share,secondarySlide[face]);
        }
        return depth*smoothstep(.16,.58,mask);
      }
      vec3 faceWear(int face,float run,float radius,float mask,out vec2 crossing){
        crossing=vec2(0.);
        if(mask<=0.)return vec3(0.);
        float primaryGap=run-panelCenters[face];
        float slide=panelSlide[face];
        float stripeBase=panelPoint.y/panelSize.z-.54+.014*run+.004*sin(13.*run);
        float height=stripeBase-(panelRise[face]+clamp(primaryGap*panelSlope[face],-.14,.14))/panelSize.z;
        float band=1.-smoothstep(.026,.264,abs(height));
        float share=secondaryDamage[face];
        if(share>0.){
          float secondaryGap=run-secondaryCenters[face];
          float second=stripeBase-(secondaryRise[face]+clamp(secondaryGap*secondarySlope[face],-.14,.14))/panelSize.z;
          vec2 bands=vec2(band,1.-smoothstep(.026,.264,abs(second)));
          vec2 force=vec2(panelDamage[face]-share,share)*(1.-smoothstep(.35,1.1,abs(vec2(primaryGap,secondaryGap))/radius));
          vec2 scores=force*bands*bands;
          crossing.x=scores.y>scores.x?height:second;
          crossing.y=sqrt(min(scores.x,scores.y)/max(.000001,scores.x+scores.y));
          crossing.y*=smoothstep(.001,.01,abs(height-second));
          if(scores.y>scores.x)height=second;
          slide=mix(slide,secondarySlide[face],scores.y/max(.000001,scores.x+scores.y));
          band=sqrt((scores.x+scores.y)/max(.000001,force.x+force.y));
        }
        return vec3(height,sqrt(mask)*band,slide);
      }
      vec2 scratchLine(vec2 scratch){
        scratch.y+=.17*sin(1.18*scratch.y+scratch.x*.43)+.092*sin(scratch.x*1.33+scratch.y*.59);
        return scratch;
      }
      vec3 scratchProfile(vec2 scratch){
        float seed=scuffHash(vec2(floor(scratch.y),7.));
        float slot=scratch.x*(.7+.9*seed)+seed;
        vec2 id=vec2(floor(slot),floor(scratch.y));
        float coverage=mix(scuffHash(id),scuffHash(id+vec2(1.,0.)),smoothstep(.13,.93,fract(slot)));
        float offset=abs(fract(scratch.y)-.5+.48*(seed-.5)+.075*sin(scratch.x*2.6+seed*15.));
        float ridge=(1.-smoothstep(.008,.094+.18*seed,offset))*smoothstep(.15,.56,coverage);
        return vec3(seed,coverage,ridge);
      }
      `+shader.fragmentShader.replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
      ${sill?`float reach=panelSize.w-.4;
      float station=clamp(.5+.5*panelPoint.z/reach,0.,1.);
      float rise=pow(station,sillHeight<.2?8.:4.);
      float cap=sillHeight+(sillHeight<.2?.107:.027)*rise;
      float sillZone=smoothstep(.79,.86,abs(panelPoint.x)/panelSize.x)*(1.-smoothstep(cap,cap+.018,panelPoint.y));
      sillZone*=smoothstep(.054,.074,panelPoint.y)*(1.-smoothstep(reach-.016,reach+.012,abs(panelPoint.z)));
      vec3 sillColour=diffuseColor.rgb;
      float sillMetal=metalnessFactor,sillRough=roughnessFactor;`:''}
      vec3 panelEast=dFdx(panelPoint),panelUp=dFdy(panelPoint);
      vec3 contactAxis=cross(panelEast,panelUp);
      vec2 contactFacing=smoothstep(vec2(.04),vec2(.46),abs(contactAxis.zx)/max(length(contactAxis),1e-12));
      vec2 masks=panelMask(panelPoint,vec4(1.));
      float endMask=masks.x,sideMask=masks.y;
      int endFace=panelPoint.z<0.?0:1,sideFace=panelPoint.x<0.?2:3;
      vec2 edgeDistance=abs(panelPoint.zx)/panelSize.yx;
      float endWeight=smoothstep(.5,.84,edgeDistance.x);
      float panelRun=panelPoint.z+panelPoint.x*endWeight;
      float crease=0.;
      #ifndef SCUFF_TRIM
      float backing=panelSubstrate==1?smoothstep(.48,.52,carbonWeight):panelComposite*(1.-roadSkin);
      float cornerWrap=smoothstep(.64,.97,edgeDistance.y)*(1.-smoothstep(.38,.96,panelPoint.y/panelSize.z));
      float plastic=roadSkin*(1.-backing)*smoothstep(.852,.925,edgeDistance.x+.052*cornerWrap)*(1.-smoothstep(.66,.94,panelPoint.y/panelSize.z));
      float bareMetal=max(0.,1.-backing-plastic);
      float foldSpan=max(length(panelEast),length(panelUp));
      if(max(endMask,sideMask)>.16&&foldSpan<.05){
        float endFold=faceFold(endFace,panelPoint.x,panelSize.x,endMask);
        float sideFold=faceFold(sideFace,panelPoint.z,panelSize.w,sideMask);
        crease=(endFold+sideFold)*(1.-smoothstep(.012,.05,foldSpan))*(1.-.79*backing-.64*plastic);
      }
      float creaseValley=smoothstep(.0007,.0042,crease);
      float creaseRidge=smoothstep(.0005,.0034,-crease);
      diffuseColor.rgb*=1.-.075*creaseValley;
      roughnessFactor=min(1.,roughnessFactor+creaseRidge*.046+creaseValley*.12);
      #endif
      vec2 endCross,sideCross;
      vec3 endWear=faceWear(endFace,panelPoint.x,panelSize.x,endMask*contactFacing.x,endCross);
      vec3 sideWear=faceWear(sideFace,panelPoint.z,panelSize.w,sideMask*contactFacing.y,sideCross);
      float blend=smoothstep(.32,.68,sideWear.y/max(.000001,endWear.y+sideWear.y));
      float stripeHeight=mix(endWear.x,sideWear.x,blend);
      float abrasion=max(endWear.y,sideWear.y);
      vec2 scratch=scratchLine(vec2(panelRun*5.6,stripeHeight*79.));
      vec3 scratchSample=scratchProfile(scratch);
      float lineSeed=scratchSample.x,coverage=scratchSample.y,ridge=scratchSample.z;
      float detail=1.-smoothstep(.62,1.85,max(fwidth(scratch.y),fwidth(scratch.x)));
      float grazing=mix(.49,1.,lineSeed)*mix(.3,1.,coverage);
      float wear=abrasion*mix(.31,.115+.26*grazing+1.05*ridge*coverage,detail);
      float grooveCut=abrasion*ridge*coverage*detail;
      vec2 crossing=endWear.y*endCross.y>sideWear.y*sideCross.y?endCross:sideCross;
      float overlap=max(endWear.y*endCross.y,sideWear.y*sideCross.y)*detail;
      if(overlap>.001){
        vec3 second=scratchProfile(scratchLine(vec2(scratch.x,crossing.x*79.)));
        float crossed=overlap*second.y*second.z;
        grooveCut=max(grooveCut,crossed);
        wear=max(wear,.115*abrasion+1.05*crossed);
      }
      vec2 wallEdge=contactFacing*smoothstep(vec2(.78),vec2(.95),edgeDistance);
      vec4 residue=vec4(0.);
      float powderDetail=1.-smoothstep(.57,1.64,max(fwidth(panelPoint.y)*274.,max(fwidth(panelPoint.x),fwidth(panelPoint.z))*151.));
      for(int pass=0;pass<min(wallPasses,4);pass++){
        int face=pass%2;
        float run=face==0?panelPoint.x:panelPoint.z;
        int index=(face==0?(panelPoint.z<0.?0:1):(panelPoint.x<0.?2:3))+4*(pass/2);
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
      ${film?`vec2 filmCell=floor(panelCell);
      vec2 filmBlend=smoothstep(vec2(0.),vec2(1.),fract(panelCell));
      float filmGrain=mix(mix(pigment,scuffHash(filmCell+vec2(1.,0.)),filmBlend.x),
        mix(scuffHash(filmCell+vec2(0.,1.)),scuffHash(filmCell+vec2(1.)),filmBlend.x),filmBlend.y);
      float rubbedFilm=smoothstep(.068,.224,wear+abrasion*resolution*(filmGrain-.5)*.41);
      diffuseColor.rgb=mix(diffuseColor.rgb,underFilm,rubbedFilm);
      metalnessFactor=mix(metalnessFactor,.47,rubbedFilm);
      roughnessFactor=mix(roughnessFactor,.211,rubbedFilm);`:''}
      paintLoss*=smoothstep(.25,.63,abrasion);
      vec2 flakeUV=vec2(panelRun*36.,stripeHeight*58.);
      float flakeSpan=max(fwidth(flakeUV.x),fwidth(flakeUV.y));
      float chipExposure=0.;
      float tornEdge=0.;
      float trailingLip=0.;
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
        #ifndef SCUFF_TRIM
        float slide=mix(endWear.z,sideWear.z,blend);
        float trailing=smoothstep(.005,.24,delta.x*slide);
        float rimFalloff=1.-smoothstep(.03,.15,abs(tear-.31));
        trailingLip=pressure*trailing*rimFalloff*(1.-smoothstep(.045,.17,flakeSpan));
        #endif
        chipExposure=pressure*fragment*(1.-smoothstep(.31,1.4,flakeSpan));
        paintLoss=max(paintLoss,chipExposure*1.19);
        grooveCut=max(grooveCut,chipExposure*.89)-.32*tornEdge;
      }
      #ifndef SCUFF_TRIM
      float stressFlake=smoothstep(.0011,.0036,abs(crease))*bareMetal*smoothstep(.45,.78,abrasion)*resolution;
      if(stressFlake>0.){
        float breakLine=abs(abs(crease)-.0029+.00061*(pigment-.5));
        float rupture=stressFlake*(1.-smoothstep(.00004,.00026,breakLine))*smoothstep(.24,.72,coverage);
        paintLoss=max(paintLoss,rupture*.93);
        chipExposure=max(chipExposure,rupture);
        grooveCut=max(grooveCut,rupture*.57);
      }
      #endif
      float chips=smoothstep(.44,.83,paintLoss);
      #ifdef SCUFF_TRIM
      ${sill?`float chalk=min(.89,wear*.33+grooveCut*detail*.63+chips*.32);
      vec2 fibres=vec2(panelPoint.z+panelPoint.y,panelPoint.z-panelPoint.y)*185.;
      float weave=mod(floor(fibres.x)+floor(fibres.y),4.)<2.?fibres.x:fibres.y;
      float filament=.5+.5*sin(weave*6.2831853);
      float strand=filament*(1.-smoothstep(.038,.46,max(fwidth(fibres.x),fwidth(fibres.y))));
      float split=strand*smoothstep(.15,.65,grooveCut+.43*wear);
      vec3 frayed=mix(vec3(.065,.073,.082),vec3(.31,.34,.36),split);
      grooveCut+=.17*split;
      `:`float chalk=min(.92,wear*.46+grooveCut*detail*.72+chips*.28);
      vec3 frayed=mix(vec3(.13,.137,.15),vec3(.28,.29,.3),grooveCut*resolution);
      `}
      diffuseColor.rgb=mix(diffuseColor.rgb,frayed,chalk);
      roughnessFactor=mix(roughnessFactor,.86,min(1.,chalk*1.5));
      metalnessFactor=mix(metalnessFactor,.045,min(1.,chalk*1.7));
      #else
      float primer=smoothstep(.24,.61,paintLoss)*(1.-chips);
      vec3 substrate=mix(vec3(.43,.45,.47),vec3(.024,.027,.031),backing);
      substrate=mix(substrate,vec3(.052,.057,.064),plastic);
      substrate=mix(substrate,vec3(.39,.236,.046),aramidWeight);
      substrate*=1.+resolution*(pigment-.5)*.45;
      float weaveDetail=1.-smoothstep(.022,.105,flakeSpan);
      float fray=0.;
      if(weaveDetail>0.&&chips+tornEdge+trailingLip>0.){
        vec2 weave=vec2(panelRun+panelPoint.y,panelRun-panelPoint.y)*185.;
        bool warp=mod(floor(weave.x)+floor(weave.y),4.)<2.;
        float strand=warp?weave.x:weave.y;
        float filament=sin(strand*6.2831853)*.5+.5;
        float fiber=backing*weaveDetail*filament;
        if(trailingLip>0.&&backing>0.){
          float crossing=warp?weave.y:weave.x;
          float broken=scuffHash(vec2(floor(strand),floor(crossing*.5)));
          fray=trailingLip*fiber*smoothstep(.23,.8,broken);
        }
        substrate+=vec3(.051,.056,.064)*fiber;
        if(panelSubstrate==2){
          float strands=sin(weave.x*15.7+sin(weave.y*2.3))*.5+.5;
          substrate+=aramidWeight*weaveDetail*strands*vec3(.19,.135,.033);
        }
        grooveCut+=fiber*chips*.13;
      }
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.055,.049,.04),min(.88,wear));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.26,.23,.19),primer*.73);
      diffuseColor.rgb=mix(diffuseColor.rgb,substrate,chips);
      vec3 edgeTint=mix(vec3(.61,.64,.67),vec3(.16,.18,.20),backing);
      edgeTint=mix(edgeTint,vec3(.205,.209,.216),plastic);
      edgeTint=mix(edgeTint,vec3(.62,.44,.14),aramidWeight);
      diffuseColor.rgb=mix(diffuseColor.rgb,edgeTint,tornEdge*.81);
      roughnessFactor=mix(roughnessFactor,.74,min(1.,wear*1.48));
      roughnessFactor=mix(roughnessFactor,mix(.41,.78,1.-bareMetal),chips);
      roughnessFactor=mix(roughnessFactor,mix(.26,.84,1.-bareMetal),tornEdge);
      metalnessFactor=mix(metalnessFactor,.06,primer);
      metalnessFactor=mix(metalnessFactor,.78*bareMetal+.09*backing+.025*plastic,chips);
      metalnessFactor=mix(metalnessFactor,.91*bareMetal+.048*backing+.015*plastic,tornEdge);
      float burr=trailingLip*bareMetal;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.66,.69),burr*.68);
      diffuseColor.rgb=mix(diffuseColor.rgb,edgeTint,fray*.94);
      roughnessFactor=mix(roughnessFactor,.19,burr);
      roughnessFactor=mix(roughnessFactor,.93,fray);
      metalnessFactor=mix(metalnessFactor,.94,burr);
      metalnessFactor=mix(metalnessFactor,.025,fray);
      grooveCut-=.34*burr+.25*fray;
      float metalGrain=bareMetal*max(chips,tornEdge)*(1.-smoothstep(.28,.87,fwidth(stripeHeight)*290.));
      if(metalGrain>0.){
        float score=stripeHeight*290.+.14*sin(panelRun*47.+lineSeed*6.);
        float grain=scuffHash(vec2(floor(score),lineSeed));
        float cut=1.-smoothstep(.035,.4,abs(fract(score)-.5));
        float polish=metalGrain*cut*(grain-.5);
        diffuseColor.rgb*=1.+.38*polish;
        roughnessFactor-=.24*polish;
        grooveCut-=.18*polish;
      }
      #endif
      diffuseColor.rgb=mix(diffuseColor.rgb,residue.rgb,residue.w);
      roughnessFactor=mix(roughnessFactor,solidWall?.94:.69,residue.w);
      metalnessFactor=mix(metalnessFactor,.06,residue.w);
      vec2 transferEdge=contactFacing*smoothstep(vec2(.69,.74),vec2(.91,.93),edgeDistance);
      float strandDetail=1.-smoothstep(.54,1.43,fwidth(panelPoint.y)*154.);
      float transferredPaint=0.;
      for(int pass=0;pass<min(transferPasses,4);pass++){
        int layer=transferPasses-1-pass;
        int face=layer%2;
        float run=face==0?panelPoint.x:panelPoint.z;
        int index=(face==0?(panelPoint.z<0.?0:1):(panelPoint.x<0.?2:3))+4*(layer/2);
        vec4 streak=transferStreaks[index];
        if(streak.w<=0.)continue;
        float along=(run-streak.x)/streak.y;
        vec2 axis=transferAxes[index];
        float lift=clamp((run-axis.x)*axis.y,-.14,.14);
        float height=panelPoint.y-streak.z-lift+.002*sin((run-axis.x)*19.+streak.z*37.);
        float envelope=transferEdge[face]*(1.-smoothstep(.51,1.,abs(along)))*(1.-smoothstep(.016,.069,abs(height)));
        float strand=height*154.;
        float seed=scuffHash(vec2(floor(strand),streak.z));
        float grain=scuffHash(floor(vec2(run*(3.+seed*5.)+seed,strand)));
        float strandRidge=1.-smoothstep(.14,.5,abs(fract(strand)-.5));
        float deposit=mix(.49,smoothstep(.09,.82,grain)*(.64+.36*strandRidge),strandDetail);
        float coverageRatio=streak.w*envelope*deposit*(1.-.8*chips);
        transferredPaint+=(1.-transferredPaint)*coverageRatio;
        diffuseColor.rgb=mix(diffuseColor.rgb,transferPigments[index],coverageRatio);
        roughnessFactor=mix(roughnessFactor,.67,coverageRatio);
        metalnessFactor=mix(metalnessFactor,.15,coverageRatio);
      }
      int wheelSide=panelPoint.x<0.?0:1;
      vec2 rubberAcross=panelEast.zy,rubberUp=panelUp.zy;
      float rubberCoverage=0.;
      int imprints=transferEdge.y>0.?min(tyreLayers,2):0;
      for(int pass=0;pass<imprints;pass++){
        int slot=wheelSide+2*(tyreLayers-1-pass);
        vec4 imprint=tyrePrints[slot];
        if(imprint.w<=0.)continue;
        vec4 slope=tyreSlopes[slot];
        vec2 wheel=panelPoint.zy-imprint.xy;
        float stretch=imprint.z/(imprint.z+.5*abs(slope.z));
        wheel.x=(wheel.x-.5*slope.z)*stretch;
        float radial=length(wheel)/imprint.z;
        if(radial>.58&&radial<1.05){
          float turns=atan(wheel.y,wheel.x)*.159154943;
          vec2 normalArc=normalize(wheel)*vec2(stretch,1.);
          float bandSpan=length(vec2(dot(normalArc,rubberAcross),dot(normalArc,rubberUp)))/imprint.z;
          float arcDetail=1.-smoothstep(.38,1.2,bandSpan*25.);
          float detailLevel=1.-smoothstep(.2,.86,bandSpan*67.);
          float band=radial*25.+imprint.x;
          float trail=mix(rubberArc(turns,23.,floor(band)),rubberArc(turns,23.,floor(band)+1.),smoothstep(.03,.97,fract(band)));
          float strand=radial*67.+.42*(trail-.5);
          float tread=scuffHash(vec2(floor(strand),imprint.x));
          float ridge=1.-smoothstep(.24,.5,abs(fract(strand)-.5));
          float breaks=rubberArc(turns,39.,floor(strand)+imprint.x);
          float bias=dot(wheel,slope.xy);
          float contactDepth=bias+.018*imprint.w;
          float pressure=smoothstep(-.011,.023,contactDepth+.015*arcDetail*(trail-.5));
          float recess=panelSize.x-abs(panelPoint.x);
          pressure*=smoothstep(-.018,.031,tyreDepth[slot]+bias-recess);
          float tyreEdge=smoothstep(.59,.8,radial)*(1.-smoothstep(.9,1.04,radial));
          float grain=.61+.58*arcDetail*(trail-.5)+detailLevel*(ridge*(.46*tread+.56*breaks)-.39);
          grain=clamp(grain,.03,1.)*pressure;
          float coating=transferEdge.y*imprint.w*tyreEdge*grain*(1.-.32*chips);
          rubberCoverage+=(1.-rubberCoverage)*coating;
          vec3 residue=mix(vec3(.012,.011,.01),vec3(.118,.076,.04),slope.w*(.81+.38*arcDetail*(trail-.5)));
          diffuseColor.rgb=mix(diffuseColor.rgb,residue,coating);
          metalnessFactor=mix(metalnessFactor,.02,coating);
          roughnessFactor=mix(roughnessFactor,.83,coating);
        }
      }
      float grooveWater=localWater(scuffMoisture,sprayPoint);
      float depositCover=mix(transferredPaint,1.,rubberCoverage);
      float grooveFilm=grooveWater*clamp(.71*wear+.59*grooveCut+.39*chipExposure+.58*depositCover,0.,1.);
      roughnessFactor=mix(roughnessFactor,.128,grooveFilm);
      diffuseColor.rgb*=1.-grooveFilm*.23;
      ${sill?`diffuseColor.rgb=mix(sillColour,diffuseColor.rgb,sillZone);
      metalnessFactor=mix(sillMetal,metalnessFactor,sillZone);
      roughnessFactor=mix(sillRough,roughnessFactor,sillZone);`:''}`).replace('#include <lights_physical_fragment>',`
      vec3 scrapeAcross=-dFdx(vViewPosition),scrapeUp=-dFdy(vViewPosition);
      vec3 scrapeRight=cross(scrapeUp,nonPerturbedNormal),scrapeTop=cross(nonPerturbedNormal,scrapeAcross);
      float projectedArea=dot(scrapeAcross,scrapeRight);
      float scoreDepth=grooveCut-.49*transferredPaint*strandDetail*(1.-rubberCoverage);
      vec3 grooveSlope=(dFdx(scoreDepth)*scrapeRight+dFdy(scoreDepth)*scrapeTop)*sign(projectedArea)/max(abs(projectedArea),1e-10);
      grooveSlope*=min(.00045,.16/max(.001,length(grooveSlope)))*detail*(1.-.54*grooveFilm);
      #ifndef SCUFF_TRIM
      vec3 foldSlope=(dFdx(crease)*scrapeRight+dFdy(crease)*scrapeTop)*sign(projectedArea)/max(abs(projectedArea),1e-10);
      grooveSlope+=foldSlope*min(1.,.29/max(.001,length(foldSlope)));
      #endif
      ${sill?'grooveSlope*=sillZone;':''}
      normal=normalize(normal+grooveSlope);
      #ifdef USE_CLEARCOAT
        float filledGrooves=grooveFilm*smoothstep(.12,.88,max(grooveCut,chipExposure));
        vec3 filmNormal=mix(clearcoatNormal,nonPerturbedNormal,filledGrooves*.83);
        clearcoatNormal=normalize(filmNormal+grooveSlope);
      #endif
      #include <lights_physical_fragment>
      #ifdef USE_CLEARCOAT
        material.clearcoat*=1.-min(1.,max(max(wear*1.8,chipExposure*1.43),depositCover));
        float waterCoat=grooveFilm*(1.-material.clearcoat)*.62;
        material.clearcoat+=waterCoat;
        float waterShare=waterCoat/max(.0001,material.clearcoat);
        material.clearcoatF0=mix(material.clearcoatF0,vec3(.0204),waterShare);
        material.clearcoatRoughness=mix(material.clearcoatRoughness,min(1.,.067+geometryRoughness),waterShare*filledGrooves);
      #endif`)
  }
  damageLayers.set(material.onBeforeCompile,{kind:'scuff',panels,composite,rubs,donor,moisture,sill,trim,carbon,aramid,film})
  refreshMaterial(material)
  return ()=>{
    if(!trim){
      if(defaults===undefined)delete material.defaultAttributeValues
      else material.defaultAttributeValues=defaults
    }
    resetMaterial(material,compile,cache)
  }
}

function preserveMirror(panel,part){
  if(!panel.mirrorCopies)return preservePanel(panel)
  if(panel.mirrorCopies.has(part))return
  const start=part.offset*3,end=start+part.count*3
  panel.mirrorCopies.set(part,{position:panel.position.slice(start,end),normal:panel.normal.slice(start,end)})
}

function restoreMirrors(panel){
  for(const [part,copy] of panel.mirrorCopies){
    panel.position.set(copy.position,part.offset*3)
    panel.normal.set(copy.normal,part.offset*3)
  }
}

function deformBlock(panel,block,weights,impact){
  const {front,rear,left,right,frontSpread,rearSpread,leftSpread,rightSpread,
    frontSeparation,rearSeparation,leftSeparation,rightSeparation,locations,shape,endTravel,sideTravel}=impact
  const {axle,half,belt}=shape,impactHeight=belt*.54
  const {centers,secondary,extra,rise,nextRise,tilt,nextTilt,slide,nextSlide}=locations
  const {geometry,aliases,changed}=panel
  const links=aliases[block],fixed=links instanceof Uint8Array?255:fixedVertex
  // Even an alias can write a signed zero. Claim a private array before
  // touching the first affected block, including updates after a side hit.
  if(panel.intact&&panel.position===geometry.attributes.position.array)preservePanel(panel)
  const coordinates=geometry.attributes.position.array
  let {position}=panel
  const {slices,cursors}=panel,base=block*8
  const stride=sliceSize/3
  let slice=0
  while(slice<8){
    const first=slice
    if(slices){
      if(!(slices[base+slice]&impact.affected)){slice++;continue}
      do{slice++}while(slice<8&&(slices[base+slice]&impact.affected))
    }else slice=8
    let offset=cursors?cursors[base+first]:0
    const last=Math.min(slice*stride,links.length)
    for(let vertex=first*stride,index=block*blockSize+first*sliceSize;vertex<last;vertex++,index+=3){
      const alias=links[vertex]
      if(alias===fixed)continue
      const east=position[index],up=position[index+1],south=position[index+2]
      if(alias){
        const match=index-alias*3
        coordinates[index]=coordinates[match];coordinates[index+1]=coordinates[match+1];coordinates[index+2]=coordinates[match+2]
        if(coordinates[match]!==east||coordinates[match+1]!==up||coordinates[match+2]!==south)changed[block]|=sliceMask(index)
        continue
      }
      const direct=south<0?front:rear,flank=east<0?left:right
      const entry=weights[offset++]
      let door=0,sideRipple=0,endWeight=0
      if(entry>0){
        const scale=weights[offset++]
        door=flank*entry*Math.abs(scale)
        sideRipple=weights[offset++]
        if(scale<0)endWeight=weights[offset++]
      }else endWeight=-entry
      const end=direct*endWeight,endRipple=endWeight?weights[offset++]:0
      if(!(end+door))continue
      const shoulder=up-impactHeight
      let sideHit=0,endHit=0
      if(door){
        const alongGap=south-(east<0?centers.z:centers.w)
        const along=dentRun(alongGap,axle,east<0?slide.z:slide.w)
        const sideShare=east<0?extra.z:extra.w
        const sideLift=impactLift(alongGap,east<0?tilt.z:tilt.w)
        const sideHeight=((shoulder-(east<0?rise.z:rise.w)-sideLift)/belt)**2*2.46
        let sideBowl=1-edge(along*along+sideHeight,0.015,0.73+0.25*(flank-sideShare))
        if(sideShare){
          const gap=south-(east<0?secondary.z:secondary.w),distance=dentRun(gap,axle,east<0?nextSlide.z:nextSlide.w)
          const lift=impactLift(gap,east<0?nextTilt.z:nextTilt.w)
          const height=((shoulder-(east<0?nextRise.z:nextRise.w)-lift)/belt)**2*2.46
          const dent=1-edge(distance*distance+height,0.015,0.73+0.25*sideShare)
          sideBowl=mergedDent(sideBowl,dent,sideShare,flank,east<0?leftSeparation:rightSeparation)
        }
        const sideSpread=east<0?leftSpread:rightSpread
        sideHit=door*(sideSpread+(1-sideSpread)*sideBowl)
      }
      if(end){
        const acrossGap=east-(south<0?centers.x:centers.y)
        const lateral=dentRun(acrossGap,half,south<0?slide.x:slide.y)
        const endShare=south<0?extra.x:extra.y
        const endLift=impactLift(acrossGap,south<0?tilt.x:tilt.y)
        const endHeight=((shoulder-(south<0?rise.x:rise.y)-endLift)/belt)**2*1.35
        let endBowl=1-edge(lateral*lateral+endHeight,0.036,0.83+0.41*(direct-endShare))
        if(endShare){
          const gap=east-(south<0?secondary.x:secondary.y),distance=dentRun(gap,half,south<0?nextSlide.x:nextSlide.y)
          const lift=impactLift(gap,south<0?nextTilt.x:nextTilt.y)
          const height=((shoulder-(south<0?nextRise.x:nextRise.y)-lift)/belt)**2*1.35
          const dent=1-edge(distance*distance+height,0.036,0.83+0.41*endShare)
          endBowl=mergedDent(endBowl,dent,endShare,direct,south<0?frontSeparation:rearSeparation)
        }
        const endSpread=south<0?frontSpread:rearSpread
        endHit=end*(endSpread+(1-endSpread)*endBowl)
      }
      if(!endHit&&!sideHit)continue
      if(position===coordinates){preservePanel(panel);position=panel.position}
      const lower=edge(up,.018,.162)
      const sideFold=sideHit?sideHit*flank*sideRipple:0
      const endFold=endHit?endHit*direct*endRipple:0
      coordinates[index]=east-Math.sign(east)*(sideHit*sideTravel+0.014*sideFold)+0.009*endFold
      coordinates[index+1]=up+lower*(0.028*endHit+0.014*endFold+0.011*sideFold)
      coordinates[index+2]=south-Math.sign(south)*(endHit*endTravel+0.018*endFold)+0.008*sideFold
      if(coordinates[index]!==east||coordinates[index+1]!==up||coordinates[index+2]!==south)changed[block]|=sliceMask(index)
    }
  }
}

function preservePanel(panel){
  if(panel.position!==panel.geometry.attributes.position.array)return
  if(panel.intact){
    const {position,normal}=panel.geometry.attributes
    position.array=panel.position.slice()
    normal.array=panel.normal.slice()
    return
  }
  panel.position=panel.position.slice()
  if(!panel.sparseNormals)panel.normal=panel.normal.slice()
  if(panel.geometry.attributes.panelRest)panel.geometry.setAttribute('panelRest',new T.BufferAttribute(panel.position,3))
}

function releaseRestPose(panel,budget){
  // Grid originals are already shared and immutable for the whole race.
  if(panel.intact)return budget
  const {geometry,position,previous}=panel
  const attributes=geometry.attributes
  if(attributes.position.array===position)return budget
  if(previous.some(Boolean)){
    if(panel.sparseNormals)return packRestPose(panel,budget)
    return budget
  }
  // The last deformation pass restored this entire mesh. Drop its separate
  // rest buffer only after the contact settles, to avoid GPU churn mid-slide.
  if(attributes.panelRest&&attributes.panelRest!==attributes.position){
    geometry.dispose()
    geometry.setAttribute('panelRest',attributes.position)
  }
  panel.position=attributes.position.array
  panel.normal=attributes.normal.array
  if(panel.sparseNormals)panel.sparseNormals.length=0
  return budget
}

function packRestPose(panel,budget){
  const {position,normal,geometry}=panel
  // Painted surfaces still need the entire original position buffer in
  // the shader. Their saved normals can be packed just like those of trim.
  const packPositions=!geometry.attributes.panelRest&&position instanceof Float32Array
  const packNormals=!panel.glass&&normal instanceof Float32Array
  if(!packPositions&&!packNormals)return budget
  const words=packPositions?new Uint32Array(position.buffer,position.byteOffset,position.length):null
  for(let block=panel.packBlock??0;block<panel.sparseNormals.length;block++){
    if(budget<=0){panel.packBlock=block;return budget}
    for(let range=panel.sparseNormals[block];range;range=range.next){
      if(packNormals&&!range.processed){
        // Only the saved slice still contains the original normals. The
        // live buffer already holds the result of the collision.
        const {values}=range
        const bits=new Uint32Array(values.buffer,values.byteOffset,values.length)
        const snapshot=vectorSnapshot(values,bits,0,values.length)
        if(snapshot.deltas){
          panel.normalWords??=new Uint32Array(normal.buffer,normal.byteOffset,normal.length)
          range.values=snapshot.values
          range.deltas=snapshot.deltas
        }
        range.processed=true
        budget-=range.components
      }
      if(packPositions){
        range.rest=vectorSnapshot(position,words,range.begin,range.begin+range.components)
        budget-=range.components
      }
    }
  }
  panel.packBlock=0
  if(packPositions){
    panel.packed=true
    panel.position=geometry.attributes.position.array
  }
  return budget
}

function unpackRestPose(panel,restore=false){
  const {packed,sparseNormals,position}=panel
  if(!packed){
    // A new dent or a lamp shader may need the original array while the
    // current panel is only partly packed. The full array is still intact.
    for(let block=0;block<panel.packBlock;block++){
      for(let range=sparseNormals[block];range;range=range.next)range.rest=null
    }
    panel.packBlock=0
    return
  }
  const target=restore?position:position.slice()
  const words=new Uint32Array(target.buffer,target.byteOffset,target.length)
  for(const head of sparseNormals){
    for(let range=head;range;range=range.next){
      restoreVectors(target,words,range.begin,range.rest)
      range.rest=null
    }
    if(restore)restoreNormals(panel,head)
  }
  panel.position=target
  panel.packed=false
}

export const mirrorSeverity=damage=>edge(damage,mirrorThreshold,.81)
export const mirrorTurn=(angles,side,scale)=>angles.set(.023*scale,-side*.047*scale,0,'YXZ')

export function mirrorVibration(sim,strike){
  if(!strike?.pulse||!sim||strike.resetSerial!==sim.resetSerial)return 0
  const age=sim.clock-strike.clock
  return age>=0&&age<.32?.32*strike.pulse*Math.exp(-13*age)*Math.sin(65*age):0
}

const trafficProfiles=new WeakMap()

function trafficProfile(body,car){
  if(trafficProfiles.has(body))return trafficProfiles.get(body)
  const density=80,center=Math.ceil(car.length*density/2)+8
  const columns=center*2,rows=Math.ceil(car.height*density)+8,count=rows*columns
  const precision=32768,extent=new Uint16Array(2*count)
  for(const {geometry,material} of body.children){
    if(!geometry||!material?.isMeshStandardMaterial||geometry.index)continue
    const vertices=geometry.attributes.position.array
    for(let index=0;index<vertices.length;index+=9){
      const along=center-vertices[index+2]*density,level=vertices[index+1]*density
      const start=vertices[index],first=vertices[index+3]-start,second=vertices[index+6]-start
      const east=(vertices[index+2]-vertices[index+5])*density,rise=(vertices[index+4]-vertices[index+1])*density
      const across=(vertices[index+2]-vertices[index+8])*density,up=(vertices[index+7]-vertices[index+1])*density
      const area=east*up-across*rise
      if(Math.abs(area)<1e-7)continue
      const minCol=Math.max(0,Math.ceil(along+Math.min(0,east,across))),maxCol=Math.min(columns-1,Math.floor(along+Math.max(0,east,across)))
      if(minCol>maxCol)continue
      const minRow=Math.max(0,Math.ceil(level+Math.min(0,rise,up))),maxRow=Math.min(rows-1,Math.floor(level+Math.max(0,rise,up)))
      for(let row=minRow;row<=maxRow;row++)for(let column=minCol;column<=maxCol;column++){
        const horizontal=column-along,vertical=row-level
        const left=(horizontal*up-vertical*across)/area,right=(vertical*east-horizontal*rise)/area
        if(left<0||right<0||left+right>1)continue
        const lateral=start+left*first+right*second
        const offset=row*columns+column+(lateral<0?count:0)
        extent[offset]=Math.max(extent[offset],Math.min(65535,Math.round(Math.abs(lateral)*precision)))
      }
    }
  }
  const profile=(station,height,side)=>{
    const column=Math.round(station*density)+center,row=Math.round(height*density)
    if(column<0||row<0||column>=columns||row>=rows)return 0
    return extent[row*columns+column+(side<0?count:0)]/precision
  }
  const nose=car.length*.5
  profile.sweep=(station,height,lateral,advance,lift,drift,hit)=>{
    if(!Number.isFinite(station+height+lateral+advance+lift+drift))return false
    const along=station*density+center,up=height*density
    const run=advance*density,rise=lift*density
    if(Math.max(along,along+run)<-.5||Math.min(along,along+run)>=columns-.5||
      Math.max(up,up+rise)<-.5||Math.min(up,up+rise)>=rows-.5)return false
    let start=0,end=1
    if(run){
      const front=(-.5-along)/run,rear=(columns-.5-along)/run
      start=Math.max(start,Math.min(front,rear));end=Math.min(end,Math.max(front,rear))
    }
    if(rise){
      const lower=(-.5-up)/rise,upper=(rows-.5-up)/rise
      start=Math.max(start,Math.min(lower,upper));end=Math.min(end,Math.max(lower,upper))
    }
    if(start>=end)return false
    let column=Math.round(along+start*run),row=Math.round(up+start*rise)
    const east=Math.sign(run),north=Math.sign(rise)
    const step=east?1/Math.abs(run):Infinity,jump=north?1/Math.abs(rise):Infinity
    let next=east?(column+.5*east-along)/run:Infinity
    let above=north?(row+.5*north-up)/rise:Infinity
    let found=false
    function sample(part,outside){
      const forward=station+advance*part,across=lateral+drift*part
      const end=nose-Math.abs(forward),flank=outside-Math.abs(across)
      const depth=Math.min(end,flank)
      if(depth<=hit.depth)return
      hit.depth=depth;hit.part=part
      hit.normal=end<flank?Math.sign(forward):0
      hit.side=end<flank?0:Math.sign(across)
      found=true
    }
    const limit=columns+rows+3
    for(let visit=0;visit<limit&&start<end;visit++){
      const finish=Math.min(end,next,above)
      if(column>=0&&row>=0&&column<columns&&row<rows&&finish>start){
        const mid=(start+finish)*.5,side=lateral+drift*mid<0?-1:1
        const outside=extent[row*columns+column+(side<0?count:0)]/precision
        if(outside>hit.depth){
          if(!drift)sample(mid,outside)
          sample(start,outside);sample(finish,outside)
          const direction=station+advance*mid<0?-1:1
          const crossing=(nose-outside-direction*station+side*lateral)/(direction*advance-side*drift)
          if(crossing>start&&crossing<finish)sample(crossing,outside)
        }
      }
      if(finish>=end)break
      if(next<=finish){column+=east;next+=step}
      if(above<=finish){row+=north;above+=jump}
      start=finish
    }
    return found
  }
  trafficProfiles.set(body,profile)
  return profile
}

function mirrorFrame(position,part){
  if(part.frame)return part.frame
  const normal=new T.Vector3(),east=new T.Vector3(),up=new T.Vector3(),start=new T.Vector3()
  for(let index=3*part.offset;index<3*(part.offset+part.count);index+=9){
    start.fromArray(position,index)
    east.fromArray(position,index+3).sub(start)
    up.fromArray(position,index+6).sub(start)
    normal.add(east.cross(up))
  }
  normal.normalize()
  if(normal.z<0)normal.negate()
  part.frame=new T.Quaternion().setFromUnitVectors(up.set(0,0,1),normal)
  return part.frame
}

function mountedMirrors(body,driver){
  const stations={}
  const edges={threshold:mirrorThreshold}
  for(const {geometry:render} of body.children)for(const part of restPanelGeometry(render)?.userData.mirrorParts??[]){
    if(part.trim||part.flex)continue
    const position=restPanelGeometry(render).attributes.position
    const side=Math.sign(position.getX(part.offset))
    stations[side]=-position.getZ(part.offset)
    if(!driver)continue
    const bands=new Map()
    for(let index=part.offset;index<part.offset+part.count;index++){
      const band=Math.floor(position.getY(index)*500),prior=bands.get(band)
      if(prior===undefined||side*position.getX(index)>side*position.getX(prior))bands.set(band,index)
    }
    const origin=new T.Vector3().fromBufferAttribute(position,part.offset)
    const local=mirrorFrame(position.array,part).clone().invert(),east=new T.Vector3()
    const spec=body.userData.bonnet?.mirrors?.[side]
    function vertex(index){
      const point=new T.Vector3().fromBufferAttribute(position,index)
      if(spec?.radiusX&&spec?.radiusY){
        east.copy(point).sub(origin).applyQuaternion(local)
        point.lensEast=east.x/(2*spec.radiusX)
        point.lensUp=east.y/(2*spec.radiusY)
      }
      return point
    }
    edges[side]=Array.from(bands.values(),vertex)
    const vertices=new Map(),outline=new Map()
    function weld(index){
      const key=Math.round(position.getX(index)*1e6)+','+Math.round(position.getY(index)*1e6)+','+Math.round(position.getZ(index)*1e6)
      if(!vertices.has(key))vertices.set(key,index)
      return vertices.get(key)
    }
    function boundary(first,next){
      const key=(Math.min(first,next)-part.offset)*part.count+Math.max(first,next)-part.offset
      if(!outline.delete(key))outline.set(key,[first,next])
    }
    for(let index=part.offset;index<part.offset+part.count;index+=3){
      const first=weld(index),second=weld(index+1),third=weld(index+2)
      if(first===second||second===third||third===first)continue
      boundary(first,second);boundary(second,third);boundary(third,first)
    }
    const links=new Map(outline.values()),start=links.keys().next().value,rim=[]
    let current=start
    while(links.has(current)){
      rim.push(vertex(current))
      const next=links.get(current)
      links.delete(current);current=next
    }
    if(current===start&&rim.length===outline.size&&rim.length>=3){
      rim.push(rim[0]);edges[side].rim=rim
      rim.bounds=new T.Box3().setFromPoints(rim).getBoundingSphere(new T.Sphere())
      const bent=new WeakMap(),frame=local.clone().invert()
      edges[side].deflected=strike=>{
        const scale=mirrorSeverity(strike.settledLoad??strike.load)
        if(!scale)return edges[side]
        let shape=bent.get(strike)
        if(shape?.scale===scale)return shape
        if(!shape){
          shape=[...edges[side]]
          shape.rim=rim.slice(0,-1).map(point=>Object.assign(point.clone(),{lensEast:point.lensEast,lensUp:point.lensUp}))
          shape.rim.push(shape.rim[0]);shape.rim.bounds=new T.Sphere()
          bent.set(strike,shape)
        }
        shape.scale=scale
        const rotation=new T.Quaternion().setFromEuler(mirrorTurn(new T.Euler(),side,scale))
        rotation.premultiply(frame).multiply(local)
        for(let vertex=0;vertex<rim.length-1;vertex++)shape.rim[vertex].copy(rim[vertex]).sub(origin).applyQuaternion(rotation).add(origin)
        new T.Box3().setFromPoints(shape.rim).getBoundingSphere(shape.rim.bounds)
        return shape
      }
    }
    edges[side].bounds=new T.Box3().setFromPoints(edges[side]).getBoundingSphere(new T.Sphere())
  }
  if(driver){
    edges.transfer=(damage,base)=>{
      const {contact}=damage,side=Math.sign(contact.sideShock)
      if(!side||!edges[side])return
      if(!damage.mirrorWear)Object.defineProperty(damage,'mirrorWear',{value:{}})
      const state=damage.mirrorWear[side]??={load:0}
      const direct=damage.mirrorStrikes?.[side]
      const wear=Math.max(state.load,direct?.load??0)
      state.load=mirrorImpact(stations[side],base,side,contact,0,damage[side<0?'left':'right'],wear,true)
      if(state.load>mirrorThreshold&&!state.pattern){
        state.pattern=direct?mirrorPattern(stations[side],side,direct,direct.firstLoad):mirrorPattern(stations[side],side,contact,state.load)
      }
    }
    if(driver.rivals?.length&&(edges[-1]||edges[1]))edges.traffic=trafficProfile(body,driver.car)
    driver.mirrorEdges=edges
  }
  return stations
}

function mirrorImpact(station,base,side,contact,previous,amount,wear,fresh){
  const direct=fresh&&side*contact.sideShock>0
  if(!direct&&amount===previous)return wear
  if(amount<previous||!Number.isFinite(station)||!Number.isFinite(contact?.forward))return amount
  const hit=direct?side*contact.sideShock:(amount-previous)/(1-previous)
  const distance=Math.abs(station-contact.forward)
  const share=(1-.9*edge(distance,base*.085,base*.73))*(contact.tyreFirst?.44:1)
  return wear+(1-wear)*share*hit
}

function mirrorPattern(station,side,contact,amount){
  const offset=T.MathUtils.clamp((contact?.forward??station)-station,-1,1)
  const slide=Math.tanh((contact?.slideForward??0)/14)
  const rise=Math.tanh((contact?.paintRise??0)*7+(contact?.slideUp??0)*.09)
  const seed=Math.round((2+offset)*17389+(1+slide)*701+(1+rise)*491+amount*883)
  if(Number.isFinite(contact?.lensEast+contact?.lensUp)){
    const inset=.39/Math.max(.5,Math.hypot(contact.lensEast,contact.lensUp))
    return {seed,east:contact.lensEast*inset,up:contact.lensUp*inset,angle:side*slide*.48,localized:true}
  }
  return {seed,east:side*(.251+.068*offset+.038*slide),up:rise*.098,angle:side*slide*.48}
}

function releaseCrackCanvas(event){
  const canvas=event.target.image
  canvas.width=0;canvas.height=0
}

export function mirrorCracks(side,aspect,uv,pattern,shardCanvas){
  let seed=(side>0?44693:21929)+(pattern?.seed??0)
  const random=()=>{seed=seed*16807%2147483647;return seed/2147483647}
  const canvas=document.createElement('canvas')
  const width=Math.round(176*aspect),height=176
  let across=.5,rise=.5
  for(let vertex=0;vertex<uv.count;vertex++){
    across=Math.max(across,Math.abs(uv.getX(vertex)-.5))
    rise=Math.max(rise,Math.abs(uv.getY(vertex)-.5))
  }
  canvas.width=2*Math.ceil(across*width)+4
  canvas.height=2*Math.ceil(rise*height)+4
  for(let vertex=0;vertex<uv.count;vertex++){
    uv.setXY(vertex,.5+(uv.getX(vertex)-.5)*width/canvas.width,.5+(uv.getY(vertex)-.5)*height/canvas.height)
  }
  const ctx=canvas.getContext('2d')
  const centerX=canvas.width*.5+width*(pattern?.east??.27*side),centerY=canvas.height*.5-height*(pattern?.up??0)+(pattern?.localized?0:22)*(random()-.5)
  ctx.translate(centerX,centerY)
  let shards
  if(shardCanvas){
    shardCanvas.width=canvas.width;shardCanvas.height=canvas.height
    shards=shardCanvas.getContext('2d')
    shards.translate(centerX,centerY)
  }
  ctx.lineCap='round'
  const crack=(points,gauge)=>{
    ctx.beginPath();ctx.moveTo(...points[0])
    for(let index=1;index<points.length;index++)ctx.lineTo(...points[index])
    ctx.strokeStyle='#06111ad9';ctx.lineWidth=3*gauge;ctx.stroke()
    ctx.strokeStyle='#ebf9ff';ctx.lineWidth=gauge;ctx.stroke()
  }
  const rays=[]
  for(let spoke=0;spoke<13;spoke++){
    const points=[[0,0]]
    let angle=(spoke+random()*0.74)*Math.PI*2/13+(pattern?.angle??0)
    const length=7+random()*19
    for(let step=0;step<length;step++){
      angle+=(random()-0.5)*0.45
      const [across,up]=points.at(-1),size=5+random()*16
      const point=[across+size*Math.cos(angle),up+size*Math.sin(angle)]
      points.push(point)
      if(step>1&&random()<0.26){
        const heading=angle+random()*1.25+0.3
        crack([point,[point[0]+size*Math.cos(heading),point[1]+size*Math.sin(heading)]],0.72)
      }
    }
    crack(points,1.1+random()*0.72);rays.push(points)
  }
  for(const [index,ray] of rays.entries())for(let step=1;step<7;step++){
    if(step*0.11>random())continue
    const next=rays[(index+1)%rays.length][step],point=ray[step]
    if(step<=2&&random()<0.45){
      ctx.fillStyle='#0c1218bb';ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(...point);ctx.lineTo(...next);ctx.fill()
    }
    if(shards){
      const angle=index*2.4+step*.77+(pattern?.angle??0),tilt=113-11*step
      shards.fillStyle=`rgb(${Math.round(128+tilt*Math.cos(angle))},${Math.round(128+tilt*Math.sin(angle))},255)`
      shards.beginPath();shards.moveTo(...ray[step-1]);shards.lineTo(...point);shards.lineTo(...next)
      shards.lineTo(...rays[(index+1)%rays.length][step-1]);shards.fill()
    }
    crack([point,next],0.95)
  }
  const map=new T.CanvasTexture(canvas)
  map.addEventListener('dispose',releaseCrackCanvas)
  map.userData.pattern=pattern
  if(shards)map.userData.junctions=rays.map((ray,index)=>{
    const [across,down]=ray[1+index%4]
    return [(centerX+across-canvas.width*.5)/width,(canvas.height*.5-centerY-down)/height]
  })
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
  return map
}

function exteriorCracks(panel,part,side,origin,frame,spec,pattern){
  const start=part.offset*3,end=start+part.count*3
  const geometry=new T.BufferGeometry(),uv=new T.BufferAttribute(new Float32Array(2*part.count),2)
  for(const name of ['position','normal'])geometry.setAttribute(name,new T.BufferAttribute(panel.geometry.attributes[name].array.subarray(start,end),3))
  geometry.setAttribute('uv',uv)
  const point=new T.Vector3()
  for(let vertex=0;vertex<part.count;vertex++){
    point.fromArray(panel.position,start+vertex*3).sub(origin).applyQuaternion(frame)
    uv.setXY(vertex,.5+point.x/(2*spec.radiusX),.5+point.y/(2*spec.radiusY))
  }
  const canvas=document.createElement('canvas')
  const map=mirrorCracks(side,spec.radiusX/spec.radiusY,uv,pattern,canvas)
  map.userData.owned=true
  const normalMap=new T.CanvasTexture(canvas)
  normalMap.addEventListener('dispose',releaseCrackCanvas)
  const mesh=new T.Mesh(geometry,fractureMaterial(map,normalMap))
  mesh.name='exterior-mirror-fracture';mesh.userData.side=side;mesh.receiveShadow=true
  return mesh
}

function fractureMaterial(map,normalMap){
  const material=new T.MeshStandardMaterial({map,normalMap,color:0xc8d9e4,metalness:.96,roughness:.125,transparent:true,side:T.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
  material.addEventListener('dispose',()=>normalMap.dispose())
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec4 fissure=texture2D(map,vMapUv);
      vec4 shard=texture2D(normalMap,vNormalMapUv);
      float cover=fissure.a+shard.a*(1.-fissure.a);
      diffuseColor.a=opacity*cover;`).replace('#include <normal_fragment_maps>',`
      vec2 tilt=(shard.rg-vec2(.502))*2.*normalScale*shard.a;
      normal=normalize(tbn*vec3(tilt,1.));`).replace('#include <opaque_fragment>',`
      outgoingLight=mix(outgoingLight,fissure.rgb,fissure.a/max(.0001,cover));
      #include <opaque_fragment>`)
  }
  damageLayers.set(material.onBeforeCompile,{kind:'mirror'})
  material.forceSinglePass=true
  return material
}

function releaseFracture(mesh){
  mesh.removeFromParent()
  mesh.geometry.dispose()
  mesh.material.map.dispose()
  mesh.material.dispose()
}

function deflectMirrors(originals,hits,body,fractures){
  for(const [side,mesh] of fractures){
    if(!mirrorSeverity(hits[side])||mesh.material.map.userData.pattern!==hits.pattern[side]){
      releaseFracture(mesh)
      fractures.delete(side)
    }else mesh.visible=false
  }
  if(!mirrorSeverity(Math.max(hits[-1],hits[1])))return
  const point=new T.Vector3(),offset=new T.Vector3()
  const mirrors=new Map()
  for(const panel of originals)for(const part of panel.geometry.userData.mirrorParts??[]){
    if(part.flex||part.trim)continue
    const {position}=panel
    const start=3*part.offset
    const origin=new T.Vector3().fromArray(position,start),side=Math.sign(origin.x)
    const scale=mirrorSeverity(hits[side])
    if(!scale)continue
    const frame=mirrorFrame(position,part),local=frame.clone().invert()
    const turn=new T.Quaternion().setFromEuler(mirrorTurn(new T.Euler(),side,scale))
    turn.premultiply(frame).multiply(local)
    mirrors.set(side,{origin,turn,scale,frame,local})
    const spec=body.userData.bonnet?.mirrors?.[side]
    if(body.userData.lowDetail||!spec||spec.electronic||typeof document==='undefined')continue
    let mesh=fractures.get(side)
    if(!mesh){
      mesh=exteriorCracks(panel,part,side,origin,local,spec,hits.pattern[side])
      fractures.set(side,mesh);body.add(mesh)
    }
    mesh.material.opacity=Math.sqrt(scale)
    mesh.material.normalScale.setScalar(.048*mesh.material.opacity)
    mesh.visible=true
    mesh.geometry.attributes.position.needsUpdate=true
    mesh.geometry.attributes.normal.needsUpdate=true
    mesh.geometry.boundingSphere=null
  }
  for(const panel of originals)for(const part of panel.geometry.userData.mirrorParts??[]){
    const start=3*part.offset,mirror=mirrors.get(Math.sign(panel.position[start]))
    if(!mirror)continue
    preserveMirror(panel,part)
    // The rigid mirror gets its own rotation after the body normals are
    // smoothed. Save only this insert when the surrounding mesh is sparse.
    if(panel.sparseNormals&&!part.flex){
      panel.mirrorNormals??=new Map()
      if(!panel.mirrorNormals.has(part))panel.mirrorNormals.set(part,panel.normal.slice(start,start+part.count*3))
    }
    const vertices=panel.geometry.attributes.position.array
    for(let vertex=0;vertex<part.count;vertex++){
      const weight=part.flex?.[vertex]??1
      if(!weight)continue
      const index=start+vertex*3
      point.fromArray(vertices,index)
      offset.copy(point).sub(mirror.origin).applyQuaternion(mirror.turn).add(mirror.origin)
      point.lerp(offset,weight).toArray(vertices,index)
      panel.changed[Math.floor(index/blockSize)]|=sliceMask(index)
    }
  }
  return mirrors
}

function orientMirrors(panel,mirrors){
  if(!mirrors||!panel.geometry.userData.mirrorParts)return
  const vector=new T.Vector3(),normals=panel.geometry.attributes.normal.array
  for(const part of panel.geometry.userData.mirrorParts){
    const {offset,count,flex}=part
    if(flex)continue
    const start=offset*3,end=start+count*3
    const mirror=mirrors.get(Math.sign(panel.position[start]))
    if(!mirror)continue
    const saved=panel.mirrorCopies?.get(part)?.normal??panel.mirrorNormals?.get(part)
    const source=saved??panel.normal,origin=saved?start:0
    for(let index=start;index<end;index+=3)vector.fromArray(source,index-origin).applyQuaternion(mirror.turn).toArray(normals,index)
  }
}

function uploadMirrorRange(attribute,start,count){
  for(const range of attribute.updateRanges){
    if(range.start<=start&&range.start+range.count>=start+count){
      attribute.needsUpdate=true
      return
    }
  }
  attribute.addUpdateRange(start,count)
  attribute.needsUpdate=true
}

function vibrateMirror(mirror,side,vibration,originals,fracture){
  if(!mirror||vibration===(mirror.vibration??0))return
  mirror.vibration=vibration
  const {origin,frame,turn,scale,local}=mirror
  if(!mirror.sections){
    mirror.sections=[]
    mirror.inverse=turn.clone().invert()
    mirror.angles=new T.Euler()
    mirror.rotation=new T.Quaternion()
    mirror.point=new T.Vector3()
    mirror.moved=new T.Vector3()
    for(const {geometry,position} of originals)for(const part of geometry.userData.mirrorParts??[]){
      const start=part.offset*3,end=start+part.count*3
      if(Math.sign(position[start])!==side)continue
      const attributes=geometry.attributes
      const rest=attributes.position.array.slice(start,end),normal=attributes.normal.array.slice(start,end)
      mirror.sections.push({attributes,start,rest,normal,flex:part.flex})
    }
  }
  const {point,moved,rotation}=mirror
  rotation.setFromEuler(mirrorTurn(mirror.angles,side,scale+vibration))
  rotation.premultiply(frame).multiply(local).multiply(mirror.inverse)
  for(const section of mirror.sections){
    const {attributes,start,rest,flex}=section
    const positions=attributes.position.array,normals=attributes.normal.array
    if(!vibration){
      positions.set(rest,start);normals.set(section.normal,start)
    }else for(let index=0;index<rest.length;index+=3){
      const weight=flex?.[index/3]??1
      if(!weight)continue
      point.fromArray(rest,index)
      moved.copy(point).sub(origin).applyQuaternion(rotation).add(origin)
      point.lerp(moved,weight).toArray(positions,start+index)
      point.fromArray(section.normal,index)
      point.lerp(moved.copy(point).applyQuaternion(rotation),weight).normalize().toArray(normals,start+index)
    }
    uploadMirrorRange(attributes.position,start,rest.length)
    uploadMirrorRange(attributes.normal,start,rest.length)
  }
  if(fracture){
    fracture.geometry.attributes.position.needsUpdate=true
    fracture.geometry.attributes.normal.needsUpdate=true
    fracture.geometry.boundingSphere=null
  }
  if(!vibration){
    mirror.sections=null
    mirror.inverse=mirror.angles=mirror.rotation=mirror.point=mirror.moved=null
  }
}

function movedFace(vertices,index,reference,origin){
  return vertices[index]!==reference[origin]||vertices[index+1]!==reference[origin+1]||vertices[index+2]!==reference[origin+2]||
    vertices[index+3]!==reference[origin+3]||vertices[index+4]!==reference[origin+4]||vertices[index+5]!==reference[origin+5]||
    vertices[index+6]!==reference[origin+6]||vertices[index+7]!==reference[origin+7]||vertices[index+8]!==reference[origin+8]
}

function faceNormal(target,points,index){
  const x=points[index],y=points[index+1],z=points[index+2]
  const ax=points[index+3]-x,ay=points[index+4]-y,az=points[index+5]-z
  const bx=points[index+6]-x,by=points[index+7]-y,bz=points[index+8]-z
  target.set(ay*bz-az*by,az*bx-ax*bz,ax*by-ay*bx)
}

function bracePanels(originals,ceiling,cache,revisit=false){
  let nearby,keyCount=0,needsRepair=false
  const deformed=new T.Vector3()
  const hash=(coordinates,index)=>coordinates[index]+coordinates[index+1]*31+coordinates[index+2]*127
  for(const {geometry,position,changed} of originals){
    if(geometry.index)continue
    const coordinates=geometry.attributes.position.array
    if(coordinates===position)continue
    for(let block=0;block<changed.length;block++){
      let bits=changed[block]
      while(bits){
        const low=bits&-bits,afterRun=(bits+low)&~bits
        bits&=~(afterRun-low)
        const begin=block*blockSize+sliceSize*(31-Math.clz32(low))
        const end=Math.min(position.length,block*blockSize+sliceSize*(31-Math.clz32(afterRun)))
        for(let index=begin;index<end;index+=9){
          if(position[index+1]>=ceiling&&position[index+4]>=ceiling&&position[index+7]>=ceiling)continue
          if(!movedFace(coordinates,index,position,index))continue
          const x=position[index],y=position[index+1],z=position[index+2]
          const ax=position[index+3]-x,ay=position[index+4]-y,az=position[index+5]-z
          const bx=position[index+6]-x,by=position[index+7]-y,bz=position[index+8]-z
          const nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx
          const square=nx*nx+ny*ny+nz*nz
          if(square<=1e-18)continue
          faceNormal(deformed,coordinates,index)
          if(nx*deformed.x+ny*deformed.y+nz*deformed.z<square*0.3)needsRepair=true
          else if(square>((ax*ax+ay*ay+az*az)+(bx*bx+by*by+bz*bz))**2*0.0004)continue
          // Thin faces alone do not require repair. Build a set lazily.
          if(!nearby&&keyCount+3>seamKeys.length)nearby=new Set(seamKeys.subarray(0,keyCount))
          for(let corner=index;corner<index+9;corner+=3){
            const key=hash(position,corner)
            if(nearby)nearby.add(key)
            else seamKeys[keyCount++]=key
          }
        }
      }
    }
  }
  if(!needsRepair)return null
  let reuse=false
  if(nearby){
    reuse=cache?.nearby?.size===nearby.size
    if(reuse)for(const key of nearby)if(!cache.nearby.has(key)){reuse=false;break}
  }else if(cache?.keys?.length===keyCount){
    reuse=true
    for(let index=0;index<keyCount;index++)if(cache.keys[index]!==seamKeys[index]){reuse=false;break}
  }
  if(!reuse){
    const keys=nearby?null:seamKeys.slice(0,keyCount)
    const strips=panelJoints(originals,ceiling,nearby??new Set(keys),hash)
    cache={keys,nearby,strips}
  }
  correctPanels(cache.strips)
  // A joint correction can disturb adjacent strips in a tightly curved grille.
  if(revisit)bracePanels(originals,ceiling,null)
  return cache.strips.length<=4096?cache:null
}

// Decode one bucket in descending vertex order. Compare the full key
// after hashing to disambiguate collisions in the worker's index.
function matchingVertices({position,joints},key,hash,visit){
  const {offsets,vertices}=joints
  const slot=slotFor(key)&(offsets.length-2),end=offsets[slot+1]
  let vertex=position.length/3,index=offsets[slot]
  while(index<end){
    let byte=vertices[index++],gap=byte&127,shift=7
    while(byte&128){
      byte=vertices[index++]
      gap|=(byte&127)<<shift
      shift+=7
    }
    vertex-=gap
    if(hash(position,3*vertex)===key)visit(vertex)
  }
}

// Filter the worker's incident-vertex lists into a bitset. Traversing bits
// in ascending order preserves the constraint solver's triangle ordering.
function nearbyFaces(panel,nearby,hash){
  const {position,joints}=panel
  if(!joints||nearby.size*192>position.length)return null
  const faces=new Uint32Array(Math.ceil(position.length/(9*32)))
  function mark(vertex){
    const face=Math.floor(vertex/3)
    faces[face>>>5]|=1<<(face&31)
  }
  for(const key of nearby)matchingVertices(panel,key,hash,mark)
  return faces
}

function panelJoints(originals,ceiling,nearby,hash){
  const joints=new Map(),strips=[]
  let highest=-Infinity
  marked.fill(0)
  for(const key of nearby)marked[slotFor(key)]|=1
  const first=new T.Vector3(),second=new T.Vector3(),third=new T.Vector3()
  const base=new T.Vector3(),offset=new T.Vector3(),normal=new T.Vector3()
  function close(key){return (marked[slotFor(key)]&1)&&nearby.has(key)}
  function joint(point){
    highest=Math.max(highest,point.y)
    const key=point.x+point.y*31+point.z*127
    const bucket=joints.get(key)
    for(let entry=bucket;entry;entry=entry.collision)if(entry.point.equals(point))return entry
    const vertex={point:point.clone(),collision:bucket,links:null,copies:null}
    joints.set(key,vertex)
    marked[slotFor(key)]|=2
    return vertex
  }
  function addStrip(position,index){
    if(position[index+1]>=ceiling&&position[index+4]>=ceiling&&position[index+7]>=ceiling)return
    first.fromArray(position,index);second.fromArray(position,index+3);third.fromArray(position,index+6)
    const across=first.distanceToSquared(second),along=second.distanceToSquared(third),diagonal=third.distanceToSquared(first)
    const longest=Math.max(across,along,diagonal)
    const start=longest===across?first:longest===along?second:third
    const end=longest===across?second:longest===along?third:first
    const tip=longest===across?third:longest===along?first:second
    base.subVectors(end,start);offset.subVectors(tip,start);normal.crossVectors(base,offset)
    const area=normal.length()
    if(area<=1e-9)return
    strips.push({id:strips.length,start:joint(start),end:joint(end),tip:joint(tip),axis:normal.clone().divideScalar(area),area,
      nextStart:null,nextEnd:null,nextTip:null})
  }
  for(const panel of originals){
    const {geometry,position}=panel
    if(geometry.index)continue
    const faces=nearbyFaces(panel,nearby,hash)
    if(faces){
      for(let word=0;word<faces.length;word++){
        let bits=faces[word]
        while(bits){
          const face=word*32+31-Math.clz32(bits&-bits)
          bits&=bits-1
          addStrip(position,9*face)
        }
      }
    }else for(let index=0;index<position.length;index+=9){
      if(position[index+1]>=ceiling&&position[index+4]>=ceiling&&position[index+7]>=ceiling)continue
      if(close(hash(position,index))||close(hash(position,index+3))||close(hash(position,index+6)))addStrip(position,index)
    }
  }
  // Prepend in reverse so the solver sees the original triangle and copy order.
  // A nondegenerate triangle belongs to exactly three distinct joint lists.
  for(let index=strips.length-1;index>=0;index--){
    const strip=strips[index]
    strip.nextStart=strip.start.links;strip.start.links=strip
    strip.nextEnd=strip.end.links;strip.end.links=strip
    strip.nextTip=strip.tip.links;strip.tip.links=strip
  }
  function attach(panel,index,matches){
    first.fromArray(panel.position,index)
    for(let entry=matches;entry;entry=entry.collision){
      if(!entry.point.equals(first))continue
      entry.copies={panel,index,next:entry.copies}
      break
    }
  }
  for(let part=originals.length-1;part>=0;part--){
    const panel=originals[part],position=panel.position
    if(panel.joints&&joints.size*192<=position.length){
      let current
      const copy=vertex=>attach(panel,3*vertex,current)
      for(const [key,matches] of joints){
        current=matches
        matchingVertices(panel,key,hash,copy)
      }
      continue
    }
    for(let index=position.length-3;index>=0;index-=3){
      if(position[index+1]>highest)continue
      const key=hash(position,index)
      if(!(marked[slotFor(key)]&2))continue
      const matches=joints.get(key)
      if(matches)attach(panel,index,matches)
    }
  }
  return strips
}

function correctPanels(strips){
  if(!strips.length)return
  const first=new T.Vector3(),second=new T.Vector3(),third=new T.Vector3()
  const base=new T.Vector3(),offset=new T.Vector3(),normal=new T.Vector3()
  // Every strip can occur at most once per pass. Keep the same insertion
  // order as a Set, with a byte per strip tagging the last pass it entered.
  const Index=strips.length<=65536?Uint16Array:Uint32Array
  const bytes=strips.length*Index.BYTES_PER_ELEMENT
  const needed=2*bytes+strips.length
  const workspace=needed<=scratch.byteLength?scratch:new ArrayBuffer(needed)
  const queued=new Uint8Array(workspace,2*bytes,strips.length)
  if(workspace===scratch)queued.fill(0)
  let active=new Index(workspace,0,strips.length),pending=new Index(workspace,bytes,strips.length)
  let activeCount=strips.length,pendingCount=0,pass=0
  function read(vertex,target){
    const {panel,index}=vertex.copies
    return target.fromArray(panel.geometry.attributes.position.array,index)
  }
  function move(vertex,point,gradient,amount){
    point.addScaledVector(gradient,amount)
    for(let copy=vertex.copies;copy;copy=copy.next){
      const {index,panel}=copy
      preservePanel(panel)
      point.toArray(panel.geometry.attributes.position.array,index)
      panel.changed[Math.floor(index/blockSize)]|=sliceMask(index)
    }
    for(let strip=vertex.links;strip;){
      if(queued[strip.id]!==pass+1){
        queued[strip.id]=pass+1
        pending[pendingCount++]=strip.id
      }
      if(strip.start===vertex)strip=strip.nextStart
      else if(strip.end===vertex)strip=strip.nextEnd
      else strip=strip.nextTip
    }
  }
  const atStart=new T.Vector3(),atEnd=new T.Vector3()
  let patches
  function connect(start,end,tip){
    patches??=new Map()
    const group=patches.get(start)??new Set([start])
    patches.set(start,group)
    for(const vertex of [end,tip]){
      const neighbor=patches.get(vertex)
      if(neighbor===group)continue
      for(const joint of neighbor??[vertex]){
        group.add(joint);patches.set(joint,group)
      }
    }
  }
  function stabilize(group){
    offset.set(0,0,0)
    for(const joint of group)offset.add(read(joint,first)).sub(joint.point)
    offset.divideScalar(group.size)
    for(const joint of group){
      read(joint,first)
      second.copy(joint.point).add(offset).sub(first)
      move(joint,first,second,.11)
    }
  }
  for(;pass<64;pass++){
    pendingCount=0
    let repairs
    for(let index=0;index<activeCount;index++){
      const strip=strips[pass===0?index:active[index]]
      const {start,end,tip,axis,area}=strip
      read(start,first);read(end,second);read(tip,third)
      base.subVectors(second,first);offset.subVectors(third,first)
      normal.crossVectors(axis,base)
      const projected=normal.dot(offset)
      if(pass>=48){
        if(projected>=area*0.08)continue
        connect(start,end,tip)
        repairs??=[]
        repairs.push(start)
        continue
      }
      const deficit=area*0.32-projected
      if(deficit<=area*0.02)continue
      atEnd.crossVectors(offset,axis)
      atStart.addVectors(normal,atEnd).negate()
      const amount=deficit/Math.max(1e-9,normal.lengthSq()+atStart.lengthSq()+atEnd.lengthSq())
      move(start,first,atStart,amount);move(end,second,atEnd,amount);move(tip,third,normal,amount)
    }
    if(repairs)for(const group of new Set(repairs.map(vertex=>patches.get(vertex))))stabilize(group)
    if(!pendingCount)break
    activeCount=pendingCount
    const previous=active;active=pending;pending=previous
  }
}

function smoothPanel(panel){
  const {geometry,aliases,changed,position}=panel
  if(!aliases)return
  const vertices=geometry.attributes.position.array,normals=geometry.attributes.normal.array
  const capacity=Math.ceil(position.length/96)
  const normalCopies=capacity<=normalBits.length?normalBits:new Uint32Array(capacity)
  if(normalCopies===normalBits)normalCopies.fill(0,0,capacity)
  for(let block=0;block<changed.length;block++){
    let bits=changed[block]
    const links=aliases[block]
    if(!bits||!links)continue
    const fixed=links instanceof Uint8Array?255:fixedVertex
    const base=block*(blockSize/3)
    while(bits){
      const low=bits&-bits,afterRun=(bits+low)&~bits
      bits&=~(afterRun-low)
      const first=(31-Math.clz32(low))*(sliceSize/3),last=Math.min(links.length,(31-Math.clz32(afterRun))*(sliceSize/3))
      for(let index=first;index<last;index++){
        const delta=links[index]
        if(!delta||delta===fixed)continue
        const vertex=base+index,offset=vertex*3
        const source=offset-3*delta
        if(vertices[source]===position[source]&&vertices[source+1]===position[source+1]&&vertices[source+2]===position[source+2])continue
        if(vertices[source]!==vertices[offset]||vertices[source+1]!==vertices[offset+1]||vertices[source+2]!==vertices[offset+2])continue
        const x=normals[source],y=normals[source+1],z=normals[source+2]
        const dx=normals[offset],dy=normals[offset+1],dz=normals[offset+2]
        const alignment=x*dx+y*dy+z*dz
        const size=x*x+y*y+z*z
        if(alignment<=0||alignment*alignment<.96*size)continue
        normals[source]=x+dx
        normals[source+1]=y+dy
        normals[source+2]=z+dz
        normalCopies[vertex>>>5]|=1<<(vertex&31)
      }
    }
  }
  // Each block starts on a bitset word boundary. Reuse its alias list
  // throughout the copy pass, including deltas reaching previous blocks.
  for(let block=0;block<changed.length;block++){
    if(!changed[block]||!aliases[block])continue
    const links=aliases[block],base=block*(blockSize/3)
    const end=Math.min(capacity,(block+1)*(blockSize/96))
    for(let word=base>>>5;word<end;word++){
      let mask=normalCopies[word]
      while(mask){
        const vertex=word*32+31-Math.clz32(mask&-mask)
        mask&=mask-1
        const offset=vertex*3,source=offset-3*links[vertex-base]
        const x=normals[source],y=normals[source+1],z=normals[source+2]
        const square=x*x+y*y+z*z
        if(Math.abs(square-1)>.000001){
          const length=Math.sqrt(square)
          normals[source]=x/length;normals[source+1]=y/length;normals[source+2]=z/length
        }
        normals[offset]=normals[source]
        normals[offset+1]=normals[source+1]
        normals[offset+2]=normals[source+2]
      }
    }
  }
}

// Preserve the original Float32 bit patterns, including the sign of zero.
// A zero delta introduces a literal triple. Other entries refer to a vertex
// already decoded in this span, so restoration needs no temporary arrays.
function vectorSnapshot(array,words,begin,end){
  normalSlots.fill(0)
  let size=0,count=0
  for(let index=begin;index<end;index+=3){
    const x=words[index],y=words[index+1],z=words[index+2]
    const slot=(Math.imul(x,73856093)^Math.imul(y,19349663)^Math.imul(z,83492791))>>>19
    const prior=normalSlots[slot]-1,source=begin+3*prior
    normalSlots[slot]=count+1
    if(prior>=0&&count-prior<=255&&words[source]===x&&words[source+1]===y&&words[source+2]===z){
      normalDeltas[count]=count-prior
    }else{
      normalDeltas[count]=0
      normalLiterals[size++]=x;normalLiterals[size++]=y;normalLiterals[size++]=z
    }
    count++
  }
  if(size*4+count>=(end-begin)*4)return {values:begin===0&&end===array.length?array:array.slice(begin,end)}
  const storage=new ArrayBuffer(size*4+count)
  const values=new Uint32Array(storage,0,size),deltas=new Uint8Array(storage,size*4)
  values.set(normalLiterals.subarray(0,size))
  deltas.set(normalDeltas.subarray(0,count))
  return {values,deltas}
}

function restoreVectors(array,words,begin,{values,deltas}){
  if(!deltas){array.set(values,begin);return}
  let literal=0,index=begin
  for(let vertex=0;vertex<deltas.length;vertex++,index+=3){
    const delta=deltas[vertex]
    if(delta){
      const source=index-3*delta
      words[index]=words[source];words[index+1]=words[source+1];words[index+2]=words[source+2]
    }else{
      words[index]=values[literal++];words[index+1]=values[literal++];words[index+2]=values[literal++]
    }
  }
}

function restoreNormals(panel,range){
  for(;range;range=range.next)restoreVectors(panel.normal,panel.normalWords,range.begin,range)
}

function saveNormals(panel,block){
  const mask=panel.changed[block]
  let saved=panel.sparseNormals[block]
  if(!mask){
    if(saved)panel.sparseNormals[block]=null
    return
  }
  if(saved?.mask===mask)return
  // At this point the previous pose has already been restored. When damage
  // moves away, discard obsolete spans instead of retaining their history.
  if(saved&&(saved.mask&~mask))saved=null
  let pending=mask&~(saved?.mask??0)
  while(pending){
    const first=pending&-pending,after=(pending+first)&~pending
    const run=after-first
    const begin=block*blockSize+sliceSize*(31-Math.clz32(first))
    const end=Math.min(panel.normal.length,block*blockSize+sliceSize*(31-Math.clz32(after)))
    // Capture intact normals before rotating faces. Delay compression until
    // contact settles, and keep glass directly addressable for crack anchors.
    const values=panel.normal.slice(begin,end)
    saved={begin,components:end-begin,values,deltas:null,processed:false,mask:run|(saved?.mask??0),next:saved}
    pending&=~run
  }
  panel.sparseNormals[block]=saved
}

function reorient(panel,copy=panel,start=0){
  const {geometry}=panel
  const {position:reference,normal}=copy
  const vertices=geometry.attributes.position.array,normals=geometry.attributes.normal.array
  if(vertices===reference)return
  if(geometry.index){
    for(let index=0;index<vertices.length;index++){
      if(vertices[index]===reference[index])continue
      panel.changed.fill(255)
      geometry.computeVertexNormals()
      break
    }
    return
  }
  const before=new T.Vector3(),after=new T.Vector3()
  const rotation=new T.Quaternion()
  if(panel.sparseNormals){
    for(let block=0;block<panel.changed.length;block++){
      if(panel.changed[block]||panel.sparseNormals[block])saveNormals(panel,block)
    }
  }
  function face(target,points,index){
    const x=points[index],y=points[index+1],z=points[index+2]
    const ax=points[index+3]-x,ay=points[index+4]-y,az=points[index+5]-z
    const bx=points[index+6]-x,by=points[index+7]-y,bz=points[index+8]-z
    target.set(ay*bz-az*by,az*bx-ax*bz,ax*by-ay*bx)
  }
  const limit=start+reference.length
  const firstBlock=Math.floor(start/blockSize),lastBlock=Math.ceil(limit/blockSize)
  for(let block=firstBlock;block<lastBlock;block++){
    let bits=panel.changed[block]
    // A mirror insert can start inside a slice. Include its partial first
    // slice and clip every dirty run to the insert’s own vertex range.
    if(block===firstBlock&&start%sliceSize)bits|=sliceMask(start)
    while(bits){
      const low=bits&-bits,afterRun=(bits+low)&~bits
      bits&=~(afterRun-low)
      const begin=Math.max(start,block*blockSize+sliceSize*(31-Math.clz32(low)))
      const end=Math.min(limit,block*blockSize+sliceSize*(31-Math.clz32(afterRun)))
      for(let index=begin;index<end;index+=9){
        const origin=index-start
        if(vertices[index]===reference[origin]&&vertices[index+1]===reference[origin+1]&&vertices[index+2]===reference[origin+2]&&
           vertices[index+3]===reference[origin+3]&&vertices[index+4]===reference[origin+4]&&vertices[index+5]===reference[origin+5]&&
           vertices[index+6]===reference[origin+6]&&vertices[index+7]===reference[origin+7]&&vertices[index+8]===reference[origin+8])continue
        face(before,reference,origin)
        face(after,vertices,index)
        const norm=Math.sqrt(before.lengthSq()*after.lengthSq())
        const projection=before.dot(after)
        if(!norm||projection>norm*.99999995)continue
        let turnX,turnY,turnZ,turnW
        if(projection<-.99*norm){
          rotation.setFromUnitVectors(before.normalize(),after.normalize())
          turnX=rotation.x;turnY=rotation.y;turnZ=rotation.z;turnW=rotation.w
        }else{
          turnX=before.y*after.z-before.z*after.y
          turnY=before.z*after.x-before.x*after.z
          turnZ=before.x*after.y-before.y*after.x
          turnW=projection+norm
          const inverse=1/Math.sqrt(turnX*turnX+turnY*turnY+turnZ*turnZ+turnW*turnW)
          turnX*=inverse;turnY*=inverse;turnZ*=inverse;turnW*=inverse
        }
        for(let offset=index;offset<index+9;offset+=3){
          const source=offset-start
          const originalX=normal[source],originalY=normal[source+1],originalZ=normal[source+2]
          const deltaX=2*(turnY*originalZ-turnZ*originalY)
          const deltaY=2*(turnZ*originalX-turnX*originalZ)
          const deltaZ=2*(turnX*originalY-turnY*originalX)
          normals[offset]=originalX+turnW*deltaX+turnY*deltaZ-turnZ*deltaY
          normals[offset+1]=originalY+turnW*deltaY+turnZ*deltaX-turnX*deltaZ
          normals[offset+2]=originalZ+turnW*deltaZ+turnX*deltaY-turnY*deltaX
        }
      }
    }
  }
  if(panel.material.isMeshStandardMaterial)smoothPanel(panel)
}

// Three drops a material's compiled programs on dispose(). Keep the damaged
// variants alive on separate materials until this race ends, including repairs.
const damagePreparers=new WeakMap(),damageGroups=new WeakMap(),nativeDamageGroups=new WeakMap()

// WebGPU pipeline layouts include the vertex formats. Use three vertices per
// variant so the first collision needn't allocate a second copy of every mesh.
function damagePreview(source,{rest,alias,pane}={}){
  const geometry=new T.BufferGeometry()
  if(source){
    source=restPanelGeometry(source)
    for(const [name,attr] of Object.entries(source.attributes)){
      if(name==='panelRest'||name==='glassPane')continue
      const data=new attr.array.constructor(3*attr.itemSize)
      const preview=new T.BufferAttribute(data,attr.itemSize,attr.normalized)
      preview.gpuType=attr.gpuType
      geometry.setAttribute(name,preview)
    }
    if(source.index)geometry.setIndex(new T.BufferAttribute(new source.index.array.constructor([0,1,2]),1))
    if(rest)geometry.setAttribute('panelRest',alias?geometry.attributes.position:new T.BufferAttribute(new Float32Array(9),3))
    if(pane)geometry.setAttribute('glassPane',new T.BufferAttribute(new Uint8Array(3),1))
  }else{
    for(const name of ['position','normal','uv']){
      const size=name==='uv'?2:3
      geometry.setAttribute(name,new T.BufferAttribute(new Float32Array(3*size),size))
    }
  }
  return geometry
}

function previewPanel(group,mesh,material){
  const {kind,cover}=damageState(material)
  const rest=kind!=='motion'
  // While only dimmed, a lamp has no pane labels. On fracture those
  // labels belong to its cover, or to the bare lens when it has no cover.
  const crackable=kind==='cover'||kind==='lamp'&&!cover
  function add(alias,pane){
    const preview=new T.Mesh(damagePreview(mesh.geometry,{rest,alias,pane}),material)
    // Native previews are siblings of the vehicles. A rear-view warmup
    // needs to hide only the previews that follow the driver's car.
    preview.damageSource=mesh
    preview.receiveShadow=mesh.receiveShadow
    preview.castShadow=mesh.castShadow
    group.add(preview)
  }
  // A standalone car can bind position twice until the first dent. For
  // a shared grid panel bindRest and dent always create distinct attributes,
  // even while the two typed arrays refer to the same immutable corners.
  for(const alias of rest&&!sharedPanel(mesh.geometry)?[false,true]:[false]){
    add(alias,kind==='glass'||crackable)
    if(crackable)add(alias,false)
  }
}

// Only grid twins use the very same immutable panel geometries. Skip their
// duplicate preview graphs before cloning materials or allocating impact
// tables. The actual cars keep separate lights, water and collision state.
function sameGridShell(body,prior){
  if(body.children.length!==prior.children.length)return false
  let matched=false
  for(let i=0;i<body.children.length;i++){
    const a=body.children[i],b=prior.children[i]
    if(!a.isMesh&&!b.isMesh)continue
    if(!a.isMesh||!b.isMesh||a.geometry!==b.geometry||!sharedPanel(a.geometry)||
      a.receiveShadow!==b.receiveShadow||a.castShadow!==b.castShadow)return false
    const x=a.material,y=b.material
    if(x.type!==y.type||x.side!==y.side||x.transparent!==y.transparent||x.vertexColors!==y.vertexColors||
      x.createNativeMaterial||y.createNativeMaterial||x.nativePaintProbe||y.nativePaintProbe||
      x.driverFinish!==y.driverFinish||!!x.rivalVarnish!==!!y.rivalVarnish||
      x.userData.lampCover!==y.userData.lampCover||x.userData.lampOptics!==y.userData.lampOptics||
      x.userData.panelFollower!==y.userData.panelFollower||x.userData.trimScuffs!==y.userData.trimScuffs||
      x.userData.panelFilm!==y.userData.panelFilm||x.customProgramCacheKey()!==y.customProgramCacheKey())return false
    matched=true
  }
  return matched
}

export function damageDrawables(scene,native=false){
  const groups=native?nativeDamageGroups:damageGroups
  let group=groups.get(scene)
  if(!group){
    group=new T.Group()
    groups.set(scene,group)
    const grids=native?new Map():null
    scene.traverse(node=>damagePreparers.get(node)?.(group,native,grids))
    const wall=scene.userData.wallScuffMaterial
    if(wall)group.add(new T.Mesh(native?damagePreview():new T.BufferGeometry(),wall.clone()))
    if(native)for(const mesh of group.children)mesh.frustumCulled=false
  }
  return group
}

// Only borrow existing WebGL previews when damage was enabled at load time.
export function damageShadowPreviews(scene){
  return damageGroups.get(scene)?.children
}

export function releaseDamageDrawables(scene){
  // The player's body survives the race and returns to the showroom even
  // when the disabled damage setting skipped compilation entirely.
  scene?.traverse(node=>damagePreparers.delete(node))
  for(const groups of [damageGroups,nativeDamageGroups]){
    const group=groups.get(scene)
    if(!group)continue
    groups.delete(scene)
    group.dispatchEvent({type:'dispose'})
    const materials=new Set()
    for(const mesh of group.children){
      if(groups===nativeDamageGroups||mesh.customDepthMaterial)mesh.geometry.dispose()
      if(mesh.customDepthMaterial)materials.add(mesh.customDepthMaterial)
      materials.add(mesh.material)
    }
    for(const material of materials)material.dispose()
    group.clear()
  }
}

// Run the CPU collision path once while the GPU compiles the course. Sample
// short triangle runs across the body so both ends and side panels exercise
// the same seam, normal and displacement loops as a real first contact.
let impactReady=false
export function warmImpact(body,car){
  if(impactReady)return
  const sample=new T.Group(),surface=new T.MeshStandardMaterial()
  const panels=body.children.filter(mesh=>mesh.isMesh&&!mesh.geometry.index&&mesh.material.isMeshStandardMaterial&&
    mesh.geometry.attributes.normal&&mesh.geometry.attributes.position.array.length>=blockSize)
  panels.sort((a,b)=>b.geometry.attributes.position.count-a.geometry.attributes.position.count)
  for(const mesh of panels.slice(0,2)){
    const geometry=new T.BufferGeometry()
    const {position,normal}=mesh.geometry.attributes
    const length=Math.min(position.array.length,blockSize*6)
    const stride=Math.floor(position.array.length/length)*blockSize
    for(const source of [position,normal]){
      const array=new Float32Array(length)
      for(let offset=0,start=0;offset<length;offset+=blockSize,start+=stride){
        array.set(source.array.subarray(start,start+Math.min(blockSize,length-offset)),offset)
      }
      geometry.setAttribute(source===position?'position':'normal',new T.BufferAttribute(array,3))
    }
    sample.add(new T.Mesh(geometry,surface))
  }
  if(!sample.children.length){surface.dispose();return}
  const controller=deformation(sample,car)
  try{
    mapWarmPanels(sample,car)
    controller.dent({total:.43,front:.3,rear:.2,left:.25,right:.15})
    controller.dent({total:.56,front:.4,rear:.28,left:.35,right:.25,
      contact:{right:car.width*.36,forward:car.base*.42,slideRight:2,slideForward:3,slideUp:.1}})
    impactReady=true
  }finally{
    controller.restore()
    damagePreparers.delete(sample)
    for(const mesh of sample.children)mesh.geometry.dispose()
    surface.dispose()
  }
}

export function deformation(body,car,driver){
  let signature=-1,glazing,tail,head,repairCache
  let deformedAt
  let settling=-1
  let locationChanged=false
  const originals=[],finishes=new Map(),intensity=new T.Vector4(0,0,0,0)
  const fractures=new Map()
  const stations=mountedMirrors(body,driver),mirrorHits={[-1]:0,1:0,pattern:{}}
  let mirrorSource,mirrors
  function mirrorMotion(sim,strikes){
    if(!mirrors)return
    for(const [side,mirror] of mirrors)vibrateMirror(mirror,side,mirrorVibration(sim,strikes?.[side]),originals,fractures.get(side))
  }
  const centers=new T.Vector4(0,0,0,0),secondary=new T.Vector4(0,0,0,0),extra=new T.Vector4(0,0,0,0)
  const rise=new T.Vector4(0,0,0,0),nextRise=new T.Vector4(0,0,0,0)
  const tilt=new T.Vector4(0,0,0,0),nextTilt=new T.Vector4(0,0,0,0)
  const slide=new T.Vector4(0,0,0,0),nextSlide=new T.Vector4(0,0,0,0)
  const locations={centers,secondary,extra,rise,nextRise,tilt,nextTilt,slide,nextSlide}
  const motion=new T.Vector4(0,0,0,0)
  const compression=new T.Vector4(0,0,0,0)
  let donor,rubs
  function prepareMarks(){
    const vectors=length=>Array.from({length},()=>new T.Vector4(0,0,0,0))
    donor={streaks:vectors(8),pigments:Array.from({length:8},()=>new T.Color()),axes:Array.from({length:8},()=>new T.Vector2()),
      rubber:vectors(4),slopes:vectors(4),depth:new T.Vector4(0,0,0,0),passes:{value:0},layers:{value:0}}
    rubs={marks:vectors(8),rise:new Float32Array(8),solid:panels.barrier,passes:{value:0},pigments:vectors(8),sample:new T.Color()}
  }
  const slidingMarks=new Map()
  let projectedDamage
  function reportWindshield(damage){
    if(!body.userData.wipers?.sample||!Object.isExtensible(damage))return
    if(projectedDamage)delete projectedDamage.windshieldHits
    projectedDamage=damage
    const hits=[]
    if(glazing){
      let missing=false
      for(const slot of [0,4]){
        const point=glazing.anchors[slot]
        if(!point.w)continue
        const hit=glazing.windshieldHit(slot)
        if(hit)hits.push(hit)
        else missing=true
      }
      if(missing&&!hits.length)return
    }
    Object.defineProperty(damage,'windshieldHits',{value:hits,configurable:true})
  }
  let lastContact,damageSource
  const pendingRubs=Array(4).fill(null)
  const strikes=Array(4).fill(null)
  let rubbedAt=-Infinity
  const rebound=new T.Vector4(0,0,0,0),shocks=new T.Vector4(0,0,0,0)
  let shakenAt=-Infinity,shakeSerial
  const shape=panelDimensions(car)
  const {axle,half,belt,overhang}=shape
  const impactHeight=belt*.54
  function dentSeparation(face,radius){
    if(!extra[face])return 0
    const separation=(centers[face]-secondary[face])/radius
    const offset=(rise[face]-nextRise[face])/belt
    return edge(separation*separation+2*offset*offset,.36,1.8)
  }
  const dimensions=new T.Vector4(half,car.length/2,belt,axle)
  const composite=panelComposite(car)
  const paintSurface=material=>material?.isMeshPhysicalMaterial&&material!==body.userData.glazing&&!material.userData.lampCover
  const paint=body.children.find(mesh=>paintSurface(mesh.material))?.material
  const finish=finishMoisture(paint)
  const moisture=finish??paint?.rivalVarnish??{value:0,mist:{value:0},clock:null}
  const noseWater=lampWater(car,true,moisture),rearWater=lampWater(car,false,moisture)
  const roadSkin=Number('BDEU'.includes(car.type)||[33,36,60,61].includes(car.id))
  const panels={damage:intensity,dimensions,locations,motion,moisture,barrier:{value:false},paint,roadSkin,sillHeight:car.id===15?.176:.2}
  const scuffed=material=>paintSurface(material)||material.userData.trimScuffs||material.userData.panelFilm
  damagePreparers.set(body,(group,native,grids)=>{
    if(grids&&!driver&&body.userData.lowDetail){
      const prior=grids.get(car)
      if(prior&&sameGridShell(body,prior))return
      if(!prior)grids.set(car,body)
    }
    if(!donor)prepareMarks()
    // The decal meshes and their canvases only exist after a collision.
    // WebGPU needs separate bindings for sRGB paint and linear normal data.
    if(body.children.some(mesh=>restPanelGeometry(mesh.geometry)?.userData.mirrorParts?.length)){
      const normal=native?new T.DataTexture(new Uint8Array(4),1,1):new T.Texture()
      const color=native?new T.DataTexture(new Uint8Array(4),1,1):normal
      if(native){
        color.colorSpace=T.SRGBColorSpace
        color.needsUpdate=normal.needsUpdate=true
      }
      const mirror=new T.Mesh(native?damagePreview():new T.BufferGeometry(),fractureMaterial(color,normal))
      if(!native)mirror.damageSource=body
      if(native)mirror.material.addEventListener('dispose',()=>color.dispose())
      mirror.receiveShadow=true
      group.add(mirror)
    }
    const copies=new Map(),sill=carbonSill(body,car)
    const previews=native?null:new Map()
    function duplicate(mesh){
      const source=mesh.material
      let material=copies.get(source)
      if(!material){
        material=source.clone()
        // Material.copy omits application hooks (paint, weather and probes).
        material.onBeforeCompile=source.onBeforeCompile
        material.customProgramCacheKey=source.customProgramCacheKey
        material.rivalVarnish=source.rivalVarnish
        if(source.createNativeMaterial)material.createNativeMaterial=source.createNativeMaterial
        if(native){
          material.vehicleFinish=source.vehicleFinish
          material.driverFinish=source.driverFinish
          material.bodyShadeStrength=source.bodyShadeStrength
          material.carbonWeave=source.carbonWeave
          material.grille=source.grille
          material.nativePaintProbe=source.nativePaintProbe
          material.webgpuTunnelPose=source.webgpuTunnelPose
        }
        copies.set(source,material)
        if(!native){
          const preview=new T.Mesh(mesh.geometry,material)
          preview.damageSource=mesh
          preview.castShadow=mesh.castShadow
          preview.receiveShadow=mesh.receiveShadow
          previews.set(source,preview)
          group.add(preview)
        }
      }
      return material
    }
    for(const mesh of body.children){
      if(!mesh.isMesh||copies.has(mesh.material))continue
      const {material}=mesh
      if(scuffed(material))scuffs(duplicate(mesh),panels,composite,rubs,donor,moisture)
      else if(material===sill)scuffs(duplicate(mesh),panels,1,rubs,donor,moisture,true)
      else if(material.userData.panelFollower)followPanel(duplicate(mesh),panels)
    }
    if(native&&car.type!=='F'&&body.userData.glazing){
      const glass=body.children.find(mesh=>mesh.material===body.userData.glazing)
      if(glass)glazingDamage(duplicate(glass),car,intensity,locations,moisture,body.userData.wipers,{})
    }
    if(body.userData.stopLens&&car.type!=='F'){
      const cover=body.children.find(mesh=>mesh.material?.userData.lampCover)
      const lamps={...panels,cover:cover&&coverDamage(duplicate(cover),panels)}
      const tailMesh=body.children.find(mesh=>mesh.material===body.userData.stopLens)
      const headMesh=headLamps(body).lens
      if(tailMesh)lampDamage(duplicate(tailMesh),car,lamps,rearWater)
      if(headMesh)lampDamage(duplicate(headMesh),car,lamps,noseWater,true)
    }
    // Bind each depth material to its own source so Three can copy the
    // correct side, alpha and displacement inputs during the shadow pass.
    if(!native){
      for(const mesh of body.children){
        if(!mesh.isMesh||!mesh.castShadow||mesh.customDepthMaterial)continue
        const preview=previews.get(mesh.material)
        if(!preview||!damageState(preview.material)?.panels)continue
        if(!preview.customDepthMaterial){
          preview.customDepthMaterial=panelDepth(panels)
          preview.castShadow=true
          const {kind,cover}=damageState(preview.material)
          const pane=kind==='cover'||kind==='lamp'&&!cover
          preview.geometry=damagePreview(mesh.geometry,{rest:kind!=='motion',alias:true,pane})
          preview.geometry.setDrawRange(0,0)
        }
        casterDepths??=new Map()
        casterDepths.set(mesh,preview.customDepthMaterial)
      }
      if(casterDepths)group.addEventListener('dispose',()=>{
        stopCastingMotion()
        casterDepths=null
      })
    }
    // The hooks above determine which attributes each native shader reads.
    if(native)for(const mesh of body.children){
      const material=copies.get(mesh.material)
      if(material)previewPanel(group,mesh,material)
      else if(mesh.material?.driverFinish&&mesh.geometry.index&&sharedPanel(mesh.geometry)){
        // Trim uses the regular shader even after impact. Warm the second
        // vertex layout once per race rather than compiling mid-collision.
        if(group.trimPreview)continue
        const preview=new T.Mesh(damagePreview(mesh.geometry),duplicate(mesh))
        preview.damageSource=mesh
        preview.receiveShadow=mesh.receiveShadow
        preview.castShadow=mesh.castShadow
        group.trimPreview=preview
        group.add(preview)
      }
    }
  })
  // Detach at rest so the sun cache can reuse a stationary car's shadow.
  // Native depth already uses positionNode and never creates casterDepths.
  let casterDepths,castingMotion=false,castersDirty=true
  function stopCastingMotion(){
    if(!castingMotion)return
    for(const [mesh,depth] of casterDepths){
      if(mesh.customDepthMaterial===depth)mesh.customDepthMaterial=undefined
    }
    castingMotion=false
    castersDirty=true
  }
  function castMotion(){
    if(!casterDepths)return
    if(!motion.lengthSq())return stopCastingMotion()
    if(!castersDirty)return
    castingMotion=true
    castersDirty=false
    for(const [mesh,depth] of casterDepths){
      if(!mesh.castShadow||mesh.customDepthMaterial)continue
      if(!damageState(mesh.material)?.panels)continue
      mesh.customDepthMaterial=depth
    }
  }
  let detachedSill
  const endTravel=Math.min(0.235,overhang*0.277),sideTravel=Math.min(0.14,half*0.148)
  function updateBuffers(panel){
    const {geometry,changed,previous,position}=panel
    const coordinates=geometry.attributes.position,normals=geometry.attributes.normal
    for(let channel=0;channel<2;channel++){
      const buffer=channel?normals:coordinates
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
    }
    let ranges=0
    for(let index=0;index<changed.length;index++){
      if(!previous[index]&&!changed[index])continue
      const mask=previous[index]|changed[index]
      const start=index*blockSize+sliceSize*(31-Math.clz32(mask&-mask))
      while(index+1<changed.length&&(previous[index+1]||changed[index+1]))index++
      const last=32-Math.clz32(previous[index]|changed[index])
      const end=Math.min(position.length,index*blockSize+last*sliceSize)
      for(let channel=0;channel<2;channel++){
        const buffer=channel?normals:coordinates
        const range=buffer.updateRanges[ranges]
        if(range){range.start=start;range.count=end-start}
        else buffer.addUpdateRange(start,end-start)
      }
      ranges++
    }
    coordinates.updateRanges.length=normals.updateRanges.length=ranges
    if(ranges){
      if(panel.intact)panel.mesh.geometry=geometry
      // Three clears ranges after a sub-upload, but leaves them queued when
      // recreating a complete buffer after repair or context restoration.
      for(const buffer of [coordinates,normals]){
        if(buffer.onUploadCallback===T.BufferAttribute.prototype.onUploadCallback)buffer.onUpload(buffer.clearUpdateRanges)
        buffer.needsUpdate=true
      }
    }
    panel.previous=changed;panel.changed=previous;previous.fill(0)
  }
  function interruptContact(){
    shakenAt=-Infinity;shakeSerial=undefined
    rebound.set(0,0,0,0);motion.set(0,0,0,0);shocks.set(0,0,0,0)
    rubbedAt=-Infinity
    pendingRubs.fill(null)
    strikes.fill(null)
    slidingMarks.clear()
  }
  function restore(){
    for(const panel of originals){
      const {geometry,position,normal,box,sphere}=panel
      if(panel.intact){
        panel.mesh.geometry=panel.intact
        geometry.dispose()
        continue
      }
      if(geometry.attributes.panelRest){
        if(geometry.attributes.glassPane||geometry.attributes.panelRest!==geometry.attributes.position)geometry.dispose()
        geometry.deleteAttribute('glassPane')
        geometry.deleteAttribute('panelRest')
      }
      if(panel.packed)unpackRestPose(panel,true)
      else if(panel.mirrorCopies)restoreMirrors(panel)
      else if(geometry.attributes.position.array!==position){
        geometry.attributes.position.array.set(position)
        if(panel.sparseNormals){
          panel.sparseNormals.forEach(range=>restoreNormals(panel,range))
        }else geometry.attributes.normal.array.set(normal)
      }
      geometry.boundingBox=box;geometry.boundingSphere=sphere
      updateBuffers(panel)
    }
    stopCastingMotion()
    for(const repair of finishes.values())repair()
    if(detachedSill){
      for(const mesh of body.children)if(mesh.material===detachedSill.copy)mesh.material=detachedSill.source
      detachedSill=null
    }
    for(const mesh of fractures.values())releaseFracture(mesh)
    fractures.clear()
    mirrorHits[-1]=mirrorHits[1]=0
    mirrorHits.pattern={}
    if(mirrorSource)delete mirrorSource.mirrorHits
    mirrorSource=null;mirrors=null
    glazing?.restore();glazing=null
    tail?.restore();tail=null
    head?.restore();head=null
    noseWater.restore();rearWater.restore()
    panels.cover?.restore();panels.cover=null
    finishes.clear();originals.length=0;signature=-1
    locationChanged=false
    repairCache=null
    deformedAt=undefined
    settling=-1
    delete body.userData.endCompression
    if(projectedDamage)delete projectedDamage.windshieldHits
    projectedDamage=null
    interruptContact()
    damageSource=null
    sampleClock=null
    if(!finish){moisture.clock=null;moisture.value=moisture.mist.value=0}
    panels.barrier.value=false
    lastContact=null
    if(donor){
      for(const rub of rubs.marks)rub.set(0,0,0,0)
      for(const pigment of rubs.pigments)pigment.set(0,0,0,0)
      rubs.rise.fill(0);rubs.passes.value=0
      donor.passes.value=donor.layers.value=0
      donor.depth.set(0,0,0,0)
      for(const streak of donor.streaks)streak.set(0,0,0,0)
      for(const pigment of donor.pigments)pigment.setRGB(1,1,1)
      for(const axis of donor.axes)axis.set(0,0)
      for(const print of donor.rubber)print.set(0,0,0,0)
      for(const slope of donor.slopes)slope.set(0,0,0,0)
      // Existing uniforms may remain bound through a repair and re-dent.
      rubs.sample.setRGB(1,1,1)
    }
    intensity.set(0,0,0,0);compression.set(0,0,0,0)
    for(const vector of Object.values(locations))vector.set(0,0,0,0)
  }
  function extendMark(streak,movement,clock){
    const phase=Number.isFinite(clock)?T.MathUtils.clamp((clock-movement.start)/movement.duration,0,1):1
    const distance=phase*(2-phase)
    streak.x=movement.origin+distance*movement.shift
    streak.y=movement.radius+distance*(movement.end-movement.radius)
    if(phase===1)slidingMarks.delete(streak)
  }
  function advancePaint(clock){
    for(const [streak,movement] of slidingMarks)extendMark(streak,movement,clock)
  }
  const filmCorners=Array.from({length:4},()=>({value:1}))
  let sampleClock=null
  function advanceFilm(sim,rival,clock,pose){
    if(!sim?.settings?.wet||!Number.isFinite(clock)){sampleClock=null;return}
    if(sampleClock===null){
      const known=Number.isFinite(moisture.clock)&&moisture.clock<=clock
      for(const corner of filmCorners)corner.value=known?moisture.value:1
      sampleClock=known?moisture.clock:clock
    }
    if(clock<=sampleClock)return
    const elapsed=clock-sampleClock,track=sim.path?.track
    sampleClock=clock
    const station=pose?.station??(rival?rival.distance:sim.progress)
    if(!track||!Number.isFinite(station))return
    if(!coveredSection(track,station)){
      for(const corner of filmCorners){
        if(corner.value===1)continue
        updateSurfaceWater(corner,elapsed,0,0)
        if(corner.value>.99999999)corner.value=1
      }
      return
    }
    const side=pose?.centerSide??pose?.side??(rival||sim).side??0
    const heading=pose?.heading??((rival?rival.heading:sim.yaw-sim.road?.yaw)||0)
    const cosine=Math.cos(heading),sine=Math.sin(heading)
    for(let index=0;index<4;index++){
      const right=index%2?half:-half,forward=index<2?dimensions.y:-dimensions.y
      const cover=rainShelter(sim.path,station+forward*cosine-right*sine,side+forward*sine+right*cosine,belt)
      updateSurfaceWater(filmCorners[index],elapsed,cover,0)
    }
  }
  function surfaceFilm(sim,right,forward){
    if(!sim?.settings?.wet)return 0
    if(sampleClock===null)return 1
    const width=T.MathUtils.clamp(.5+right/car.width,0,1)
    const length=T.MathUtils.clamp(.5+forward/car.length,0,1)
    const front=T.MathUtils.lerp(filmCorners[0].value,filmCorners[1].value,width)
    const rear=T.MathUtils.lerp(filmCorners[2].value,filmCorners[3].value,width)
    return T.MathUtils.lerp(T.MathUtils.lerp(rear,front,length),1,sprayAt(moisture.spray?.value,right,forward))
  }
  function imprintTyre(tyre,index,film){
    const {rubber,slopes}=donor
    const strength=tyre.pressure*(1-.46*film)*(1-.28*(tyre.water??0))
    const latest=rubber[index],older=rubber[index+2]
    const separation=print=>print.w?Math.hypot(print.x+tyre.forward,print.y-tyre.height):Infinity
    const recentGap=separation(latest),olderGap=separation(older)
    const near=Math.min(recentGap,olderGap)<tyre.radius*.37
    const replaceLatest=near?recentGap<=olderGap:latest.w<older.w
    if(strength<(replaceLatest?latest.w:older.w))return
    if(!replaceLatest&&latest.w){
      older.copy(latest);slopes[index+2].copy(slopes[index])
      donor.depth.setComponent(index+2,donor.depth.getComponent(index))
      donor.layers.value=2
    }else if(!donor.layers.value)donor.layers.value=1
    latest.set(-tyre.forward,tyre.height,tyre.radius,strength)
    donor.depth.setComponent(index,tyre.depth??.23)
    slopes[index].set(-(tyre.foreBias??0),tyre.upBias??0,-(tyre.sweep??0),tyre.dirt??0)
  }
  function scrapeSlope(vertical,along){
    if(!Number.isFinite(vertical)||!Number.isFinite(along)||Math.abs(along)<=.35)return 0
    return T.MathUtils.clamp(vertical/along,-.26,.26)
  }
  function transfer(contact,sim){
    const {wall,paintColor,right,forward,speed,slideRight,slideForward}=contact
    if(wall||!Number.isFinite(slideRight+slideForward+right+forward+speed))return
    const clock=contact.clock<sim?.clock?contact.clock:sim?.clock
    if(contact.rubber){
      const tyre=contact.rubber,index=right<0?0:1
      const film=surfaceFilm(sim,right,tyre.forward)
      imprintTyre(tyre,index,film)
    }
    if(contact.tyreFirst||!Number.isInteger(paintColor))return
    if(slidingMarks.size)advancePaint(clock)
    const flank=Math.abs(right)>=half-.002,end=Math.abs(forward)>=car.length*.5-.002
    const side=flank&&(!end||Math.abs(slideForward)>Math.abs(slideRight))
    const adhesion=T.MathUtils.lerp(.94,.56,surfaceFilm(sim,right,forward))*edge(speed,.8,6)
    if(!adhesion)return
    transferFace(contact,clock,side,adhesion)
    if(flank&&end&&right*slideRight*forward*slideForward<0){
      const ratio=Math.min(Math.abs(slideRight),Math.abs(slideForward))/Math.max(Math.abs(slideRight),Math.abs(slideForward))
      const wrap=edge(ratio,.12,.82)
      if(wrap)transferFace(contact,clock,!side,adhesion*wrap)
    }
  }
  function transferFace(contact,clock,side,adhesion){
    const {streaks,pigments,axes}=donor
    const {paintColor,right,forward,slideRight,slideForward}=contact
    const face=side?(right<0?2:3):(forward>0?0:1)
    const slide=side?-slideForward:slideRight
    const amount=edge(Math.abs(slide),.35,3.6)*adhesion
    if(amount<=0)return
    const size=side?car.length*.5:half
    let extent=Math.min(.57,.088+.028*Math.abs(slide))
    let radius=Math.min(.1,extent*.33)
    const at=side?-forward:right
    const slope=scrapeSlope(contact.slideUp,slide)
    let origin=T.MathUtils.clamp(at+Math.sign(slide)*radius*.65,-size+.75*radius,size-.75*radius)
    let end=T.MathUtils.clamp(at+Math.sign(slide)*extent*.65,-size+.75*extent,size-.75*extent)
    let opacity=amount
    const height=impactHeight+paintRise(contact)
    const continues=index=>{
      const mark=streaks[index],axis=axes[index]
      if(!mark.w||pigments[index].getHex()!==paintColor)return false
      const separated=point=>{
        const lift=T.MathUtils.clamp((point-axis.x)*axis.y,-.14,.14)
        const next=T.MathUtils.clamp((point-at)*slope,-.14,.14)
        return Math.abs(height+next-mark.z-lift)>=.061
      }
      if(separated(at)||separated(end-extent*.8)||separated(end+extent*.8))return false
      if(Math.abs(origin-mark.x)<=mark.y+radius)return true
      const motion=slidingMarks.get(mark)
      return motion&&Math.abs(origin-motion.origin-motion.shift)<=motion.end+radius
    }
    const older=face+4
    if(streaks[face].w&&!continues(face)){
      if(!continues(older)&&amount<.55*streaks[older].w)return
      const latest=streaks[face],color=pigments[face],axis=axes[face]
      streaks[face]=streaks[older];pigments[face]=pigments[older];axes[face]=axes[older]
      streaks[older]=latest;pigments[older]=color;axes[older]=axis
      donor.passes.value=Math.max(donor.passes.value,1+(older>>1))
    }
    donor.passes.value=Math.max(donor.passes.value,1+(face>>1))
    const streak=streaks[face]
    const continuing=continues(face)
    if(continuing){
      const prior=slidingMarks.get(streak)
      const previousEnd=prior?prior.origin+prior.shift:streak.x
      const previousExtent=prior?.end??streak.y
      if(end-extent>=previousEnd-previousExtent-1e-8&&end+extent<=previousEnd+previousExtent+1e-8){
        streak.w=Math.max(streak.w,amount)
        return
      }
      const low=Math.min(previousEnd-previousExtent,end-extent)
      const high=Math.max(previousEnd+previousExtent,end+extent)
      origin=streak.x;radius=streak.y
      end=(low+high)*.5;extent=(high-low)*.5
      opacity=Math.max(streak.w,amount)
    }else{
      slidingMarks.delete(streak)
      axes[face].set(at,slope)
    }
    streak.set(origin,radius,continuing?streak.z:height,opacity)
    pigments[face].setHex(paintColor)
    const duration=T.MathUtils.clamp(2*(extent-radius)/Math.abs(slide),.032,.19)
    const movement={start:clock,duration,origin,shift:end-origin,radius,end:extent}
    if(Number.isFinite(clock))slidingMarks.set(streak,movement)
    else extendMark(streak,movement,clock)
  }
  function rubGap(slot,point,radius,angle,rise){
    const rub=rubs.marks[slot]
    const across=Math.max(0,rub.x-point-radius,point-radius-rub.y)/.19
    const joint=T.MathUtils.clamp(point,rub.x,rub.y)
    const vertical=(rise-rubs.rise[slot]+joint*(angle-rub.w))/(rubs.solid.value?.105:.061)
    return across*across+vertical*vertical
  }
  function addRub(face,center,velocity,exposure,angle,rise,adhesion){
    if(!(Math.abs(velocity)>1.2&&exposure>0))return
    const primary=rubs.marks[face],second=rubs.marks[face+4],size=face<2?car.width:car.length
    let blend=-Math.expm1(-Math.abs(velocity)*exposure*.28)
    const radius=.09+size*.23*blend,point=center+radius*.65*Math.sign(velocity)
    const limit=T.MathUtils.clamp(angle,-.09,.09)
    rise+=(angle-limit)*center
    angle=limit
    const gap=primary.z?rubGap(face,point,radius,angle,rise):0
    const secondGap=second.z?rubGap(face+4,point,radius,angle,rise):Infinity
    const replace=gap>1&&secondGap>1
    const split=replace?second.z<=primary.z:secondGap<gap
    const slot=split?face+4:face
    const rub=rubs.marks[slot]
    if(replace&&rub.z){
      const prior=pendingRubs[face]
      const lift=rise+angle*center
      if(prior&&rubbedAt>=prior.clock&&rubbedAt-prior.clock<=.18&&Math.abs(center-prior.center)<.19&&Math.abs(lift-prior.lift)<.061){
        blend+=(1-blend)*prior.blend
      }
      if(blend<rub.z*.45){
        pendingRubs[face]={clock:rubbedAt,center,lift,blend}
        return
      }
      rub.z=0
    }
    pendingRubs[face]=null
    rubs.passes.value=Math.max(rubs.passes.value,1+(slot>>1))
    const accumulated=rub.z+(1-rub.z)*blend
    const extent=.09+size*.23*accumulated
    const shift=extent*.65*Math.sign(velocity)
    const start=center+shift-extent,end=center+shift+extent
    rub.x=rub.z?Math.min(start,rub.x):start
    rub.y=rub.z?Math.max(end,rub.y):end
    const influence=blend/accumulated
    const color=rubs.pigments[slot]
    color.x+=(rubs.sample.r-color.x)*influence
    color.y+=(rubs.sample.g-color.y)*influence
    color.z+=(rubs.sample.b-color.z)*influence
    color.w+=(adhesion-color.w)*influence
    rub.z=accumulated
    rub.w+=(angle-rub.w)*influence
    rubs.rise[slot]+=(rise-rubs.rise[slot])*influence
  }
  function markWall(sim,vehicle,forward,right,normalForward,normalRight,slide,exposure){
    const track=sim.path?.track,id=track?.id
    rubs.solid.value=solidBarrier(id)
    if(!(Math.abs(slide)>1.2))return
    let station
    if(id==='JP'&&vehicle.side>0){
      let point=vehicle.wallStation
      if(!Number.isFinite(point)){
        const heading=vehicle===sim?sim.yaw-vehicle.road.yaw:vehicle.heading
        const distance=vehicle===sim?sim.progress:vehicle.distance
        point=distance+forward*Math.cos(heading)-right*Math.sin(heading)
      }
      station=(Math.floor(T.MathUtils.euclideanModulo(point,track.length)/sim.path.step)+.5)*sim.path.step
    }
    rubs.sample.setHex(rubs.solid.value?0xf2f3ef:guardrailPaint(id,vehicle.side,station))
    const adhesion=T.MathUtils.lerp(1,rubs.solid.value?.36:.64,surfaceFilm(sim,right,forward))
    const pose=wallPose(vehicle),level=rubs.solid.value?.469:.442
    const heave=level-(level-pose.base)/pose.up,roll=pose.right/pose.up,pitch=pose.forward/pose.up
    if(Math.abs(right)>half*.5)addRub(right<0?2:3,-forward,-slide*normalRight,exposure*normalRight**2,-pitch,heave+right*roll,adhesion)
    if(Math.abs(forward)>car.length*.25)addRub(forward>0?0:1,right,-slide*normalForward,exposure*normalForward**2,roll,heave+forward*pitch,adhesion)
  }
  function washResidue(sim,rival,elapsed,pose){
    const {rubber,slopes}=donor
    if(!sim.settings?.wet||!(elapsed>0&&Number.isFinite(elapsed)))return
    const mud=slopes[0].w>0||slopes[1].w>0||slopes[2].w>0||slopes[3].w>0
    if(!rubs.passes.value&&!mud)return
    const vehicle=rival||sim,track=sim.path?.track
    const station=pose?.station??(rival?rival.distance:sim.progress)
    const centerSide=pose?.centerSide??pose?.side??vehicle.side??0
    const heading=pose?.heading??((rival?rival.heading:sim.yaw-sim.road?.yaw)||0)
    const cosine=Math.cos(heading),sine=Math.sin(heading)
    const yaw=pose?.yaw??(rival?rival.road?.yaw+heading:sim.yaw)
    const east=Number.isFinite(yaw)?Math.cos(yaw):0,south=Number.isFinite(yaw)?Math.sin(yaw):0
    const breeze=rainfallWind.south*east-rainfallWind.east*south
    const crosswind=rainfallWind.east*east+rainfallWind.south*south
    const speed=vehicle.speed||0,lateral=rival?.sideSpeed||0,turn=pose?.yawRate??vehicle.yawRate??0
    const pace=pose?.pace??(rival?speed*cosine+lateral*sine:speed)
    const drift=pose?.drift??(rival?lateral*cosine-speed*sine:sim.lat||0)
    function exposure(face,right,forward,height){
      const along=station+forward*cosine-right*sine
      const side=centerSide+forward*sine+right*cosine
      const rain=track&&Number.isFinite(along)?1-rainShelter(sim.path,along,side,height):1
      const spray=moisture.spray?.value
      const mist=sprayAt(spray,right,forward)*(face<2?1:.4)
      const lengthwise=pace-turn*right+breeze*rain
      const sideways=drift+turn*forward-crosswind*rain
      const wind=face<2?(face===0?lengthwise:-lengthwise):Math.abs(lengthwise)*.52+(face===2?-sideways:sideways)
      return rain*(.32+T.MathUtils.clamp(wind/55,0,1.5))+mist*.85
    }
    const floor=rubs.solid.value?.047:.32
    for(let slot=0;slot<2*rubs.passes.value;slot++){
      const pigment=rubs.pigments[slot]
      if(pigment.w<=floor)continue
      const face=slot%4,mark=rubs.marks[slot]
      const span=face<2?half:car.length*.5
      const center=T.MathUtils.clamp((mark.x+mark.y)*.5,-span,span)
      const forward=face===0?car.length*.46:face===1?-car.length*.46:-center
      const right=face===2?-half:face===3?half:center
      const rinse=exposure(face,right,forward,belt)
      if(rinse>0)pigment.w=floor+(pigment.w-floor)*Math.exp(-elapsed*rinse/(rubs.solid.value?12:43))
    }
    if(mud)for(let index=0;index<2*donor.layers.value;index++){
      const dirt=slopes[index].w,print=rubber[index]
      if(!dirt)continue
      const side=index%2
      const rinse=exposure(side+2,side?half:-half,-print.x,print.y)
      if(!(rinse>0))continue
      const retained=dirt*Math.exp(-elapsed*rinse/8)
      slopes[index].w=retained<.0001?0:retained
      print.w*=(1-.65*dirt)/(1-.65*slopes[index].w)
    }
  }
  function wallMarks(sim,rival,hit){
    const vehicle=rival||sim
    const clock=Number.isFinite(hit?.clock)?Math.min(sim.clock,Math.max(rubbedAt,hit.clock)):sim.clock
    const elapsed=clock-rubbedAt
    rubbedAt=clock
    advanceFilm(sim,rival,clock,hit?.pose)
    washResidue(sim,rival,elapsed,hit?.pose)
    if(hit){
      if(!hit.wall||!(hit.speed>1.85))return
      const {forward,right,normalForward,normalRight,slideForward,slideRight}=hit
      if(hit.tyreFirst??wallTyre(car,vehicle,forward,right))return
      const slide=slideForward*normalRight-slideRight*normalForward
      const exposure=.072*edge(hit.speed,1.85,8)
      markWall(sim,hit.pose??vehicle,forward,right,normalForward,normalRight,slide,exposure)
      return
    }
    if(!(elapsed>0&&elapsed<=.18)||!vehicle.road||!sim.path)return
    const contact=scrapeContact(sim,rival)
    if(!contact||Math.abs(contact.sliding)<1.2)return
    const heading=rival?rival.heading:sim.yaw-vehicle.road.yaw
    const cosine=Math.cos(heading),sine=Math.sin(heading)
    const forward=contact.station*cosine+contact.projection*sine
    const right=contact.projection*cosine-contact.station*sine
    if(wallTyre(car,vehicle,forward,right))return
    const normalForward=(sine+contact.slope*cosine)/contact.normal
    const normalRight=(cosine-contact.slope*sine)/contact.normal
    markWall(sim,vehicle,forward,right,normalForward,normalRight,-contact.sliding,elapsed*contact.pressure)
  }
  function collisionPulse(face,clock){
    const strike=strikes[face]
    if(!strike)return 0
    const age=clock-strike.clock
    if(age<0||age>.44){strikes[face]=null;return 0}
    const frequency=53+composite*18+face*3.41
    return strike.strength*Math.sin(age*frequency)*Math.exp(-age*(11.3+composite*3.4))
  }
  function registerStrike(sim,contact,front,rear,left,right){
    if(!sim||!Number.isFinite(contact?.clock)||contact.clock>sim.clock||sim.clock-contact.clock>.44||!(contact.speed>1.85))return
    const speed=edge(contact.speed,1.85,14)
    const changes=[front-intensity.x,rear-intensity.y,left-intensity.z,right-intensity.w]
    for(let face=0;face<4;face++){
      if(changes[face]<=0)continue
      const strength=speed*Math.sqrt(Math.min(1,changes[face]*8))
      const earlier=strikes[face]
      if(earlier&&strength<earlier.strength*Math.exp((earlier.clock-contact.clock)*(11.3+composite*3.4)))continue
      strikes[face]={clock:contact.clock,strength}
    }
  }
  function loosenedPanels(sim,rival,damage){
    if(!sim||sim.settings?.damage===false){
      motion.set(0,0,0,0);shakenAt=-Infinity;return
    }
    const body=rival||sim,flow=damagedFlow(sim,rival)
    const elapsed=sim.clock-shakenAt
    if(elapsed<0||elapsed>.4||shakeSerial!==body.resetSerial)rebound.set(0,0,0,0)
    else if(elapsed>0)rebound.multiplyScalar(Math.exp(-elapsed*(10.8+composite*3.1)))
    shakenAt=sim.clock;shakeSerial=body.resetSerial
    if(elapsed>0&&body.wheels&&damage.total>.16&&Math.abs(body.speed)>7){
      const frontLeft=panelStrike(body.wheels[0],sim.clock,body),frontRight=panelStrike(body.wheels[1],sim.clock,body)
      const rearLeft=panelStrike(body.wheels[2],sim.clock,body),rearRight=panelStrike(body.wheels[3],sim.clock,body)
      shocks.set(Math.max(frontLeft,frontRight),Math.max(rearLeft,rearRight),Math.max(frontLeft,rearLeft),Math.max(frontRight,rearRight))
      for(let face=0;face<4;face++){
        const strike=edge(shocks.getComponent(face),.14,.9)
        if(strike>rebound.getComponent(face))rebound.setComponent(face,strike)
      }
    }
    if(!flow&&rebound.lengthSq()<.00001&&!strikes.some(Boolean)){motion.set(0,0,0,0);return}
    for(let face=0;face<4;face++){
      const pulse=(flow+.87*rebound.getComponent(face))*panelPulse(sim.clock,composite,face)
      const travel=(pulse+1.72*collisionPulse(face,sim.clock))*(.006-.002*composite)
      motion.setComponent(face,T.MathUtils.clamp(travel,-.015,.015))
    }
  }
  function record(face,current,location,scale,height,slope,velocity){
    const before=intensity[face],added=current-before
    if(!added)return
    const direction=Number.isFinite(velocity)?Math.sign(velocity)*edge(Math.abs(velocity),.35,3.6):0
    if(!before||added<0||centers[face]!==location||rise[face]!==height||tilt[face]!==slope||extra[face])locationChanged=true
    if(!before||added<0){
      centers[face]=location;secondary[face]=0;extra[face]=0;rise[face]=height;nextRise[face]=0
      tilt[face]=slope;nextTilt[face]=0
      slide[face]=direction;nextSlide[face]=0
      return
    }
    const horizontal=scale*.55,vertical=belt*.24
    const distance=((location-centers[face])/horizontal)**2+((height-rise[face])/vertical)**2
    const threshold=extra[face]?((location-secondary[face])/horizontal)**2+((height-nextRise[face])/vertical)**2:1
    if(distance>threshold){
      extra[face]+=added
      secondary[face]+=(location-secondary[face])*added/extra[face]
      nextRise[face]+=(height-nextRise[face])*added/extra[face]
      nextTilt[face]+=(slope-nextTilt[face])*added/extra[face]
      nextSlide[face]+=(direction-nextSlide[face])*added/extra[face]
    }else{
      const weight=added/(current-extra[face])
      centers[face]+=(location-centers[face])*weight
      rise[face]+=(height-rise[face])*weight
      tilt[face]+=(slope-tilt[face])*weight
      slide[face]+=(direction-slide[face])*weight
    }
  }
  function paintRise(contact){
    return T.MathUtils.clamp(contact.paintRise||0,-belt*.24,belt*.24)
  }
  function dentRise(sim,rival,contact){
    const vehicle=contact.pose??rival??sim
    if(!contact.wall||!vehicle)return paintRise(contact)
    const level=solidBarrier(sim?.path?.track?.id)?.469:.442
    const pose=wallPose(vehicle)
    const lift=pose.base+contact.forward*pose.forward+contact.right*pose.right
    return T.MathUtils.clamp((level-lift)/pose.up,.018,belt)-impactHeight
  }
  function estimate(face,current,location){
    const before=intensity[face]
    if(current===before)return
    if(before&&current>before){
      extra[face]*=current/before
      return
    }
    locationChanged=true
    centers[face]=location;secondary[face]=0;extra[face]=0
    rise[face]=0;nextRise[face]=0
    tilt[face]=0;nextTilt[face]=0
    slide[face]=0;nextSlide[face]=0
  }
  function bindRest(surface){
    for(const panel of originals){
      const {geometry}=panel
      if(panel.material!==surface||geometry.attributes.panelRest)continue
      if(panel.packed||panel.packBlock)unpackRestPose(panel)
      const {position}=panel
      const current=geometry.attributes.position
      geometry.setAttribute('panelRest',!panel.intact&&current.array===position?current:new T.BufferAttribute(position,3))
      if(panel.intact)panel.mesh.geometry=geometry
    }
  }
  function prepareLamp(material,front){
    castersDirty=true
    if(!panels.cover){
      const cover=body.children.find(mesh=>mesh.material?.userData.lampCover)?.material
      if(cover&&(front||cover.userData.lampCover==='both')){
        bindRest(cover)
        panels.cover=coverDamage(cover,panels)
      }
    }
    bindRest(material)
    return lampDamage(material,car,panels,front?noseWater:rearWater,front)
  }
  function updateLights(damage){
    if(!body.userData.stopLens||car.type==='F')return
    const port=lampPower(damage,-1),starboard=lampPower(damage,1)
    const leftHead=lampPower(damage,-1,true),rightHead=lampPower(damage,1,true)
    if(!tail&&(port<1||starboard<1))tail=prepareLamp(body.userData.stopLens,false)
    const repairedTail=tail?.update(port,starboard,damage)
    if(!head&&(leftHead<1||rightHead<1)){
      const {lens}=headLamps(body)
      if(lens)head=prepareLamp(lens.material,true)
    }
    const repairedHead=head?.update(leftHead,rightHead,damage)
    if(!repairedHead&&!repairedTail)return
    const broken=Math.min(port,starboard,leftHead,rightHead)<=.93
    for(const {geometry,material} of originals){
      if(!geometry.attributes.glassPane||material!==repairedHead&&material!==repairedTail)continue
      if(material.userData.lampCover==='both'&&broken)continue
      geometry.dispose()
      geometry.deleteAttribute('glassPane')
    }
  }
  function rememberContact(sim,rival,contact,front,rear,left,right){
    const fresh=contact&&contact!==lastContact&&(!Number.isSafeInteger(contact.serial)||contact.serial!==lastContact?.serial)
    if(fresh){
      if(sim)wallMarks(sim,rival,contact)
      registerStrike(sim,contact,front,rear,left,right)
      transfer(contact,sim)
      lastContact=contact
    }
    if(fresh||left!==intensity.z||right!==intensity.w){
      const port=mirrorImpact(stations[-1],car.base,-1,contact,intensity.z,left,mirrorHits[-1],fresh)
      const starboard=mirrorImpact(stations[1],car.base,1,contact,intensity.w,right,mirrorHits[1],fresh)
      if(sideBand(port)!==sideBand(mirrorHits[-1])||sideBand(starboard)!==sideBand(mirrorHits[1]))locationChanged=true
      mirrorHits[-1]=port;mirrorHits[1]=starboard
      if(port>mirrorThreshold&&stations[-1]!==undefined)mirrorHits.pattern[-1]??=mirrorPattern(stations[-1],-1,contact,port)
      if(starboard>mirrorThreshold&&stations[1]!==undefined)mirrorHits.pattern[1]??=mirrorPattern(stations[1],1,contact,starboard)
    }
    if(front!==intensity.x||rear!==intensity.y||left!==intensity.z||right!==intensity.w){
      if(contact&&Number.isFinite(contact.right)&&Number.isFinite(contact.forward)){
        const lateral=T.MathUtils.clamp(contact.right,-0.76*half,0.76*half)
        const longitudinal=T.MathUtils.clamp(-contact.forward,-0.77*axle,0.77*axle)
        const height=dentRise(sim,rival,contact)
        const endSlope=scrapeSlope(contact.slideUp,contact.slideRight)
        const sideSlope=scrapeSlope(contact.slideUp,-contact.slideForward)
        record('x',front,lateral,half,height,endSlope,contact.slideRight);record('y',rear,lateral,half,height,endSlope,contact.slideRight)
        record('z',left,longitudinal,axle,height,sideSlope,-contact.slideForward);record('w',right,longitudinal,axle,height,sideSlope,-contact.slideForward)
      }else{
        const impactX=(right-left)*0.54*half,impactZ=(rear-front)*0.53*axle
        estimate('x',front,impactX);estimate('y',rear,impactX)
        estimate('z',left,impactZ);estimate('w',right,impactZ)
      }
      intensity.set(front,rear,left,right)
      updateGlazing()
      return !!glazing
    }
    return false
  }
  function updateGlazing(){
    if(!body.userData.glazing||car.type==='F')return
    const intact=Math.max(intensity.x,intensity.y,intensity.z,intensity.w)<=glassThreshold
    if(!glazing&&intact)return
    const glass=originals.find(panel=>panel.material===body.userData.glazing)
    if(!glass)return
    if(intact){
      glazing.restore()
      glazing=null
      for(const {geometry,material} of originals){
        if(material!==glass.material)continue
        const dropRest=!finishes.has(material)
        if(geometry.attributes.glassPane||dropRest&&geometry.attributes.panelRest!==geometry.attributes.position)geometry.dispose()
        geometry.deleteAttribute('glassPane')
        if(dropRest)geometry.deleteAttribute('panelRest')
      }
      if(projectedDamage)delete projectedDamage.windshieldHits
      projectedDamage=null
      return
    }
    if(!glazing){
      bindRest(glass.material)
      const islands=glassIslands(glass)
      glass.geometry.setAttribute('glassPane',new T.BufferAttribute(islands.labels,1))
      glazing=glazingDamage(glass.material,car,intensity,locations,moisture,body.userData.wipers,islands)
    }
    glazing.update(glass)
  }
  function rivalWater(sim,rival){
    if(!sim?.settings?.wet){moisture.clock=null;moisture.value=moisture.mist.value=0;return}
    if(!Number.isFinite(sim.clock)||sim.clock===moisture.clock)return
    if(moisture.clock===null||sim.clock<moisture.clock)moisture.value=moisture.mist.value=1
    else{
      const cover=sim.path?.track&&Number.isFinite(rival.distance)?shelter(sim.path.track,rival.distance,rival.side):0
      if(cover||moisture.value<1||moisture.mist.value<1){
        const heading=rival.heading||0,yaw=heading+(rival.road?.yaw||0)
        const speed=(rival.speed||0)*Math.cos(heading)+(rival.sideSpeed||0)*Math.sin(heading)
        const breeze=(rainfallWind.south*Math.cos(yaw)-rainfallWind.east*Math.sin(yaw))*(1-cover)
        updateSurfaceWater(moisture,sim.clock-moisture.clock,cover,Math.tanh((speed+breeze)/41))
      }
    }
    moisture.clock=sim.clock
  }
  function intactLights(sim,rival){
    if(!body.userData.stopLens||car.type==='F')return
    if(!head)noseWater.collect(sim,rival)
    if(!tail)rearWater.collect(sim,rival)
  }
  function deformationWeights(panel,block){
    const offset=writePanelWeights(panel.position,panel.aliases[block],block,blockSize,shape,weightScratch)
    // Use the shared workspace directly on a single impact. Only repeated
    // dents in this block need a private copy for subsequent frames.
    if(!(panel.zones[block]&weightWarm)){
      panel.zones[block]|=weightWarm
      return weightScratch
    }
    panel.weights??=[]
    return panel.weights[block]=weightScratch.slice(0,offset)
  }
  function directMirrors(strikes,contact){
    if(!strikes)return
    const before=contact?.serial??Infinity
    for(const side of [-1,1]){
      const strike=strikes[side]
      if(!strike||strike.after>=before)continue
      const load=contact?.mirrorLoad?.[side]??(strike.peakAfter>=before?strike.firstLoad:strike.load)
      if(load<=mirrorHits[side])continue
      mirrorHits[side]=load
      mirrorHits.pattern[side]??=mirrorPattern(stations[side],side,strike,strike.firstLoad??load)
      locationChanged=true
    }
  }
  function dent(damage,sim,rival){
    const driver=rival||sim
    const replaced=damageSource&&driver?.damage===damage&&damageSource!==damage
    const rewound=damage?.contact?.serial<lastContact?.serial
    if(replaced||rewound)restore()
    else if(sim&&Number.isFinite(shakenAt)&&(sim.clock<shakenAt||shakeSerial!==driver.resetSerial))interruptContact()
    if(sampleClock>sim?.clock)sampleClock=null
    if(!finish&&rival&&(sim?.settings?.wet||moisture.clock!==null))rivalWater(sim,rival)
    const strikes=damage?.mirrorStrikes
    if(!damage?.total&&!strikes||sim?.settings?.damage===false){
      if(originals.length)restore()
      advanceFilm(sim,rival,sim?.clock)
      intactLights(sim?.settings?.damage===false?null:sim,rival)
      return
    }
    const front=severity(damage.front),rear=severity(damage.rear),left=severity(damage.left),right=severity(damage.right)
    const key=damageBand(front)|(damageBand(rear)<<8)|(sideBand(left)<<16)|(sideBand(right)<<24)
    if(!key&&!strikes){if(originals.length)restore();advanceFilm(sim,rival,sim?.clock);intactLights(sim,rival);return}
    const mirrorOnly=!key
    if(originals.length&&(signature===0)!==mirrorOnly){
      const pattern=mirrorHits.pattern
      restore()
      mirrorHits.pattern=pattern
    }
    if(driver?.damage===damage)damageSource=damage
    if(!donor)prepareMarks()
    if(!mirrorOnly&&!panels.lamps&&body.userData.stopLens&&car.type!=='F'){
      panels.lamps={head:headLamps(body).lamps.map(lamp=>lamp.clone()),tail:tailLamps(body).lamps.map(lamp=>lamp.clone())}
    }
    let shared
    let sill=!mirrorOnly&&!originals.length?carbonSill(body,car):null
    if(sill){
      shared=new Set()
      const root=body.parent?.isGroup?body.parent:body
      root.traverse(node=>{if(node.isMesh&&node.parent!==body)shared.add(node.material)})
      if(shared.has(sill)){
        detachedSill={source:sill,copy:sill.clone()}
        detachedSill.copy.bodyShadeStrength=sill.bodyShadeStrength
        detachedSill.copy.carbonWeave=sill.carbonWeave
        for(const mesh of body.children)if(mesh.material===sill)mesh.material=detachedSill.copy
        sill=detachedSill.copy
      }
    }
    if(!originals.length)for(const mesh of body.children){
      if(!mesh.isMesh)continue
      const {material}=mesh
      const rest=sharedPanel(mesh.geometry),intact=rest&&mesh.geometry
      if(mirrorOnly&&!(rest??mesh.geometry).userData.mirrorParts)continue
      // Grid construction already prepared the corner order. Detach only
      // the impacted car. Its original arrays serve as the solver's read-only
      // reference, avoiding another position copy and sparse normal snapshots.
      // Unaffected panels keep drawing from the shared GPU buffers until
      // updateBuffers sees a write or the shader needs a rest-pose channel.
      const geometry=rest?collisionPanel(rest):mesh.geometry
      if(rest)sharePanelMap(rest,geometry)
      if(!mirrorOnly&&scuffed(material)){
        geometry.setAttribute('panelRest',rest?new T.BufferAttribute(rest.attributes.position.array,3):geometry.attributes.position)
        if(rest)mesh.geometry=geometry
        if(!finishes.has(material))finishes.set(material,scuffs(material,panels,composite,rubs,donor,moisture))
      }
      if(!mirrorOnly&&material.userData.panelFollower&&!finishes.has(material)){
        if(!shared){
          shared=new Set()
          const root=body.parent?.isGroup?body.parent:body
          root.traverse(node=>{if(node.isMesh&&node.parent!==body)shared.add(node.material)})
        }
        if(!shared.has(material)){
          if(material===sill)finishes.set(material,scuffs(material,panels,1,rubs,donor,moisture,true))
          else finishes.set(material,followPanel(material,panels))
        }
      }
      const box=geometry.boundingBox,sphere=geometry.boundingSphere
      const padding=Math.hypot(endTravel+0.035,sideTravel+0.035,0.065)
      if(box)geometry.boundingBox=box.clone().expandByScalar(padding)
      if(sphere){geometry.boundingSphere=sphere.clone();geometry.boundingSphere.radius+=padding}
      else geometry.boundingSphere=new T.Sphere(new T.Vector3(),Math.hypot(half,car.height,car.length/2)+padding+0.42)
      const source=rest??geometry
      const position=source.attributes.position.array,normal=source.attributes.normal.array
      const blocks=Math.ceil(position.length/blockSize)
      const glass=material===body.userData.glazing
      const sparseNormals=rest||mirrorOnly||geometry.index||position.length<=sliceSize?null:[]
      // A mirror often shares a merged mesh with unrelated trim. Only its
      // independent triangles need a rest pose until the first body impact.
      const mirrorCopies=!rest&&mirrorOnly&&!geometry.index?new Map():null
      originals.push({mesh,intact,geometry,material,position,normal,box,sphere,glass,sparseNormals,mirrorCopies,changed:new Uint8Array(blocks),previous:new Uint8Array(blocks),zones:null,aliases:null,mapped:false})
    }
    if(sill&&finishes.has(sill))bindRest(sill)
    const {contact,priorContacts}=damage
    let glassChanged=false
    if(priorContacts&&contact?.serial>(lastContact?.serial??0)+1){
      for(const previous of priorContacts){
        if(!previous.total||previous.contact.serial<=(lastContact?.serial??0)||previous.contact.serial>=contact.serial)continue
        directMirrors(strikes,previous.contact)
        if(rememberContact(sim,rival,previous.contact,severity(previous.front),severity(previous.rear),severity(previous.left),severity(previous.right)))glassChanged=true
      }
    }
    if(contact)directMirrors(strikes,contact)
    if(rememberContact(sim,rival,contact,front,rear,left,right))glassChanged=true
    directMirrors(strikes)
    if(damage.mirrorWear)for(const side of [-1,1]){
      const wear=damage.mirrorWear[side]
      if(!wear)continue
      const load=Math.max(wear.load,strikes?.[side]?.load??0)
      if(sideBand(load)!==sideBand(mirrorHits[side]))locationChanged=true
      mirrorHits[side]=load
      if(wear.pattern&&mirrorHits.pattern[side]?.seed!==wear.pattern.seed)mirrorHits.pattern[side]=wear.pattern
    }
    if(!rival&&stations[1]!==undefined&&mirrorSource!==damage&&Object.isExtensible(damage)){
      if(mirrorSource)delete mirrorSource.mirrorHits
      Object.defineProperty(damage,'mirrorHits',{value:mirrorHits,configurable:true})
      mirrorSource=damage
    }
    if(mirrorOnly){
      advanceFilm(sim,rival,sim?.clock)
      intactLights(sim,rival)
      if(signature===0&&!locationChanged){mirrorMotion(sim,strikes);return}
      signature=0;locationChanged=false
      for(const panel of originals){
        if(panel.mirrorCopies){restoreMirrors(panel);continue}
        const {geometry,position,normal}=panel
        if(geometry.attributes.position.array===position)continue
        for(const {offset,count} of geometry.userData.mirrorParts){
          const start=offset*3,end=start+count*3
          geometry.attributes.position.array.set(position.subarray(start,end),start)
          geometry.attributes.normal.array.set(normal.subarray(start,end),start)
        }
      }
      mirrors=deflectMirrors(originals,mirrorHits,body,fractures)
      for(const panel of originals){
        if(panel.mirrorCopies){
          for(const [part,copy] of panel.mirrorCopies)if(part.flex)reorient(panel,copy,3*part.offset)
        }else reorient(panel)
        orientMirrors(panel,mirrors);updateBuffers(panel)
      }
      mirrorMotion(sim,strikes)
      return
    }
    loosenedPanels(sim,rival,damage)
    if(sim&&rubbedAt<sim.clock)wallMarks(sim,rival)
    if(slidingMarks.size)advancePaint(sim?.clock)
    updateLights(damage)
    castMotion()
    intactLights(sim,rival)
    if(deformedAt!==undefined&&(sim?.clock<deformedAt||sim?.clock-deformedAt>2)){
      repairCache=null
      for(const panel of originals){
        panel.weights=null
        if(panel.aliases){
          panel.aliases=null
          panel.mapped=false
        }
      }
      deformedAt=undefined
      settling=0
    }
    if(key===signature&&!locationChanged){
      // Spread compaction over stable frames so simultaneous impacts do not
      // cause another frame spike when the contact caches expire together.
      if(settling>=0){
        let budget=blockSize*(rival?4:24)
        while(settling<originals.length&&budget>0){
          const panel=originals[settling]
          budget=releaseRestPose(panel,budget)
          if(!panel.packBlock)settling++
        }
        if(settling===originals.length)settling=-1
      }
      mirrorMotion(sim,strikes)
      if(!rival&&glazing&&(glassChanged||projectedDamage!==damage))reportWindshield(damage)
      head?.bindFresh(body,originals,contact);tail?.bindFresh(body,originals,contact)
      head?.shake(motion,sim,rival);tail?.shake(motion,sim,rival)
      return
    }
    signature=key
    settling=-1
    deformedAt=sim?.clock
    locationChanged=false
    if(!rival)reportWindshield(damage)
    const affected=(front?1:0)|(rear?2:0)|(left?4:0)|(right?8:0)
    const frontSpread=.08+.30*edge(front,.12,.87),rearSpread=.08+.30*edge(rear,.12,.87)
    const leftSpread=.035+.114*edge(left,.12,.87),rightSpread=.035+.114*edge(right,.12,.87)
    const frontSeparation=dentSeparation('x',half),rearSeparation=dentSeparation('y',half)
    const leftSeparation=dentSeparation('z',axle),rightSeparation=dentSeparation('w',axle)
    const impact={affected,front,rear,left,right,frontSpread,rearSpread,leftSpread,rightSpread,
      frontSeparation,rearSeparation,leftSeparation,rightSeparation,locations,shape,endTravel,sideTravel}
    for(const panel of originals){
      if(panel.packed||panel.packBlock)unpackRestPose(panel)
      const {geometry,normal,previous,position}=panel
      const coordinates=geometry.attributes.position.array
      for(let block=0;block<previous.length;block++){
        if(!previous[block])continue
        const begin=block*blockSize,end=begin+blockSize
        coordinates.set(position.subarray(begin,end),begin)
        if(panel.sparseNormals){
          restoreNormals(panel,panel.sparseNormals[block])
        }else geometry.attributes.normal.array.set(normal.subarray(begin,end),begin)
      }
      // Sparse reference normals share the live buffer. Restore them before
      // rebuilding the seam map after the previous contact cache expired.
      if(!panel.mapped)mapPanel(panel,shape,recent,aliasScratch)
      const {aliases,zones}=panel
      if(!aliases)continue
      for(let block=0;block<zones.length;block++){
        if(!(zones[block]&affected))continue
        const weights=panel.weights?.[block]??deformationWeights(panel,block)
        deformBlock(panel,block,weights,impact)
      }
    }
    mirrors=deflectMirrors(originals,mirrorHits,body,fractures)
    repairCache=bracePanels(originals,car.height*0.696,repairCache,car.type==='C')
    compression.set(0,0,0,0)
    for(const panel of originals){
      if(paintSurface(panel.material)&&car.type!=='F'){
        const {geometry,position,changed}=panel,vertices=geometry.attributes.position.array
        for(let block=0;block<changed.length;block++){
          let bits=changed[block]
          while(bits){
            const low=bits&-bits,afterRun=(bits+low)&~bits
            bits&=~(afterRun-low)
            const start=block*blockSize+sliceSize*(31-Math.clz32(low))
            const end=Math.min(position.length,block*blockSize+sliceSize*(31-Math.clz32(afterRun)))
            for(let index=start;index<end;index+=3){
              const depth=position[index+2]
              if(Math.abs(depth)<car.length*.415||position[index+1]<.095)continue
              const corner=(depth>0?2:0)+(position[index]>0?1:0)
              const shift=Math.abs(depth)-Math.abs(vertices[index+2])
              if(shift>compression.getComponent(corner))compression.setComponent(corner,shift)
            }
          }
        }
      }
      reorient(panel)
      orientMirrors(panel,mirrors)
      updateBuffers(panel)
    }
    mirrorMotion(sim,strikes)
    body.userData.endCompression=compression
    head?.locate(body,originals,contact);tail?.locate(body,originals,contact)
    head?.shake(motion,sim,rival);tail?.shake(motion,sim,rival)
  }
  return {dent,restore}
}
