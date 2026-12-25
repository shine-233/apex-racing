import {CodeNode} from 'three/webgpu'
import {
  Fn,attribute,buffer,cameraViewMatrix,faceDirection,float,materialClearcoat,materialClearcoatNormal,materialClearcoatRoughness,
  materialColor,materialMetalness,materialNormal,materialOpacity,materialRoughness,mix,normalMap,
  modelNormalMatrix,normalView,output,positionGeometry,positionLocal,positionView,texture,uniform,vec3,vec4,wgslFn
} from 'three/tsl'

// The CPU updates dents and normals in the shared geometry. Apply the short
// suspension impulse on top of that position, including in shadow passes.
const flutter=wgslFn(`fn panelFlutter(p:vec3f,size:vec4f,damage:vec4f,centers:vec4f,secondary:vec4f,extra:vec4f,motion:vec4f)->vec3f{
  let sides=select(vec4f(1.,0.,1.,0.),vec4f(0.,1.,0.,1.),p.zzxx>=vec4f(0.));
  let first=vec4f(1.)-smoothstep(vec4f(.35),vec4f(1.1),abs(p.xxzz-centers)/size.xxww);
  let second=vec4f(1.)-smoothstep(vec4f(.35),vec4f(1.1),abs(p.xxzz-secondary)/size.xxww);
  let w=sides*motion*((damage-extra)*first+extra*second);
  let ends=smoothstep(vec2f(.70,.72),vec2f(.95,.92),abs(p.zx)/size.yx);
  let shift=vec2f(w.x+w.y,w.z+w.w)*ends*(1.-smoothstep(.15,.48,abs(p.y/size.z-.55)));
  return vec3f(sign(p.x)*shift.y,.43*shift.x,sign(p.z)*shift.x);
}`)

// r170 clones this binding for each draw object. Keep the last upload on
// that clone so a mirror or a newly visible panel still gets its first copy.
function updateVehicleTable(){
  const revision=this.nodeUniform.tableRevision
  if(this.uploadedRevision===revision)return false
  this.uploadedRevision=revision
  return true
}

// Pack once per render, including for paint and trim sharing an impact
// history. Compare the actual float32 bits before scheduling GPU writes.
export class VehicleTable extends CodeNode{
  constructor(name,count,write){
    super('',[],'wgsl')
    this.entryName=name
    const data=new Float32Array(count*4)
    const next=new Float32Array(data.length)
    const previousBits=new Uint32Array(data.buffer),nextBits=new Uint32Array(next.buffer)
    this.entries=buffer(data,'vec4',count).onRenderUpdate((frame,node)=>{
      write(next)
      for(let i=0;i<nextBits.length;i++){
        if(previousBits[i]===nextBits[i])continue
        data.set(next)
        node.tableRevision++
        break
      }
    })
    this.entries.tableRevision=0
  }
  generate(builder){
    const entries=this.entries.build(builder)
    const {uniformGPU}=builder.getDataFromNode(this.entries,builder.shaderStage,builder.globalCache)
    uniformGPU.update=updateVehicleTable
    this.code='fn '+this.entryName+'(i:i32)->vec4f{return '+entries+'[i];}'
    return super.generate(builder)
  }
}

function waterFilm(moisture,point,field=moisture){
  const water=uniform(field.value).onObjectUpdate(()=>field.value)
  if(!moisture.spray)return water
  const spray=moisture.spray.value
  const left=uniform(0).onObjectUpdate(()=>spray[0]),right=uniform(0).onObjectUpdate(()=>spray[1])
  const mist=mix(left,right,point.x.smoothstep(-.54,.54)).mul(point.z.smoothstep(-.22,.72).oneMinus())
  return mix(water,1,mist)
}

// Limit scratches and broad sheet-metal folds independently. Differentiating
// the film, detail or sill mask with the height creates a false raised edge.
function panelSlope(result,trim){
  const right=positionView.dFdy().cross(normalView),up=normalView.cross(positionView.dFdx())
  const area=positionView.dFdx().dot(right)
  const orientation=area.sign().mul(faceDirection).div(area.abs().max(1e-10))
  function slope(height,scale,limit){
    const gradient=right.mul(height.dFdx()).add(up.mul(height.dFdy())).mul(orientation)
    return gradient.mul(float(limit).div(gradient.length().max(.001)).min(scale))
  }
  const scratches=slope(result[1].z,.00045,.16).mul(result[1].w)
  const tilt=trim?scratches:scratches.add(slope(result[2].x,1,.29))
  return tilt.mul(result[3].x)
}

function mirrorDamage(material,source){
  const fissure=texture(source.map),shard=texture(source.normalMap)
  const cover=fissure.a.add(shard.a.mul(fissure.a.oneMinus()))
  const paint=fissure.a.div(cover.max(.0001))
  const tilt=shard.rg.sub(.502).mul(uniform(source.normalScale)).mul(shard.a).add(.5)
  material.normalNode=normalMap(vec3(tilt,1))
  material.opacityNode=uniform(source.opacity).onObjectUpdate(()=>source.opacity).mul(cover)
  material.colorNode=uniform(source.color)
  material.outputNode=vec4(mix(output.rgb,fissure.rgb,paint),output.a)
}

// Four rows per impact. Store pane and orientation alongside the local axes
// to reject nearby disconnected glass before computing any crack detail.
function fractureTable(state){
  const {anchors,frames,panes,wet,power,angle,across,rise,crackAngles}=state
  return new VehicleTable('damageEntry',anchors.length*4,data=>{
    for(let index=0;index<anchors.length;index++){
      const offset=index*16
      if(frames){
        const basis=frames[index].elements
        for(let i=0;i<9;i++)data[offset+i+Math.floor(i/3)]=basis[i]
        data[offset+3]=anchors[index].w
        data[offset+7]=panes.getComponent(index)
        data[offset+11]=angle.getComponent(index)
        data[offset+12]=wet.getComponent(index)
        data[offset+13]=1-power.getComponent(index)
      }else{
        anchors[index].toArray(data,offset)
        across[index].toArray(data,offset+4)
        rise[index].toArray(data,offset+8)
        data[offset+7]=panes[index]
        data[offset+11]=crackAngles[index]
      }
    }
  })
}

const fracture=`fn lensFracture(p:vec3f,pane:f32,mode:i32,dimensions:vec3f,water:f32)->mat3x3f{
  let dx=dpdx(p);
  let dy=dpdy(p);
  let span=max(length(dx),length(dy));
  let axis=cross(dx,dy);
  let normal=axis/max(length(axis),1e-12);
  let window=mode==0;
  let start=select(0,2,mode==1&&p.z>=0.);
  let count=select(2,8,window);
  var strength=0.;
  var retained=0.;
  var core=0.;
  var tilt=vec3f(0.);
  var lightLoss=0.;
  var haze=0.;
  for(var i=start;i<start+count;i++){
    let hit=damageEntry(i*4);
    if(hit.w<=0.){continue;}
    let east=damageEntry(i*4+1);
    if(mode!=3&&abs(east.w-pane)>.5){continue;}
    let up=damageEntry(i*4+2);
    let state=damageEntry(i*4+3);
    let delta=p-hit.xyz;
    let plane=vec2f(dot(delta,east.xyz),dot(delta,up.xyz));
    let perpendicular=cross(east.xyz,up.xyz);
    let depth=abs(dot(perpendicular,delta));
    if(mode>=2){
      let loss=smoothstep(.14,.76,state.y);
      let shadow=loss*(1.-smoothstep(.14,1.,length(plane*vec2f(1.,1.55))/(hit.w*(.27+.42*loss))));
      lightLoss=max(lightLoss,shadow*(1.-smoothstep(.063,.17,depth)));
      if(mode==3){continue;}
    }
    let force=select(smoothstep(.07,.76,state.y),hit.w,window);
    let radius=select(hit.w*(.35+.65*force),.066+.38*force,window);
    let dist=length(delta);
    if(force<=0.||dist>radius){continue;}
    let alignment=abs(dot(perpendicular,normal));
    let limit=select(.008+select(1.8,2.9,mode==1)*dist*dist,.009+.57*dist*dist,window);
    let facing=select(smoothstep(.16,.47,alignment),smoothstep(.54,.84,alignment),window);
    var weight=facing*(1.-smoothstep(.65*limit,limit,depth));
    if(window){
      let coords=abs(p)/dimensions;
      let end=select(.34,.49,i==1||i==5);
      weight*=smoothstep(.56,.61,coords.y)*(1.-smoothstep(end,end+.03,coords.z))*(1.-smoothstep(.46,.49,coords.x));
    }
    if(weight<=0.){continue;}
    let seed=up.w;
    let cracks=carCracks(plane,dist,force,span,seed,radius,select(hit.w,.446,window));
    let wet=select(state.x,water,window);
    let mist=fract(floor(plane*vec2f(170.,517.)+seed)*vec2f(.117,.151));
    let dust=fract((mist.x+mist.y)*mist.y*23.7);
    let extent=min(.037,hit.w*.29);
    if(!window){
      let envelope=(1.-smoothstep(.12*extent,extent,dist))*force*weight;
      haze=max(haze,envelope*(.12+.44*dust)*(1.-.58*wet)*(1.-smoothstep(.0018,.0045,span)));
    }
    if(weight*cracks.x<=strength){continue;}
    strength=weight*cracks.x;
    core=(1.-smoothstep(.0025,.014,dist))*strength*(1.-smoothstep(.0012,.005,span));
    let cell=plane*vec2f(116.,97.)+seed;
    let offset=fract(cell)-.5;
    let bead=1.-smoothstep(.06,.27,length(offset));
    retained=wet*(.38+.62*bead)*(1.-smoothstep(.0011,.006,span));
    let edge=cracks.yz*(.59+.88*dust)+offset*retained;
    tilt=(edge.x*east.xyz+edge.y*up.xyz)*strength*(1.-.71*retained)*(1.-smoothstep(.0017,.006,span));
  }
  return mat3x3f(vec3f(strength,core,retained),tilt,vec3f(lightLoss,haze,0.));
}
fn carFractureNoise(key:vec3f)->vec3f{
  let reduced=fract(key/4096.)*4096.;
  let square=fract((reduced*reduced+349.)/4096.)*4096.;
  return fract(square*(4095.-square)/4096.);
}
fn carCracks(point:vec2f,dist:f32,force:f32,span:f32,seed:f32,radius:f32,fullRadius:f32)->vec3f{
  var angle=seed;
  if(dot(point,point)>1e-12){angle+=atan2(point.y,point.x);}
  let sector=floor(angle*1.7507044+.5);
  let along=dist*63.;
  let joint=floor(along);
  let key=floor(seed*1024.)+(sector-11.*floor(sector/11.))*191.;
  let samples=carFractureNoise(key+vec3f(0.,joint+1.,joint+2.)*131.);
  let noise=samples.x;
  let bias=(noise-.5)*.34;
  let field=angle-sector*.57119866+bias;
  let turns=samples.yz-.5;
  let spread=(.274-abs(bias))*dist;
  let zigzag=clamp((mix(turns.x,turns.y,fract(along))*.0052+sin(along*.69+noise*6.)*.0022)*smoothstep(0.,.017,dist),-spread,spread);
  let radial=dist*sin(field)+zigzag;
  let limit=radius*(.49+noise*.51);
  let direction=point/max(.0001,length(point));
  let across=vec2f(-direction.y,direction.x);
  var edge=across*sign(radial);
  var line=abs(radial);
  let split=dist-floor((.09+.27*noise)*fullRadius*63.+.5)/63.;
  let side=select(-1.,1.,noise>=.5);
  let fork=radial*side-split*(.15+.23*noise)+zigzag*.53*smoothstep(0.,.019,split);
  if(split>0.&&split<limit*(.26+.35*noise)&&abs(fork)+.00027<line){
    line=abs(fork)+.00027;
    edge=(across*side-direction*(.15+.23*noise))*sign(fork);
  }
  let frequency=min(72.,8.9/fullRadius);
  let ring=(dist+radial*(noise-.5)*.7+zigzag*.48)*frequency+noise;
  let ringSeed=carFractureNoise(vec3f(key+(floor(ring)+1.)*457.)).x;
  let ribs=abs(fract(ring)-.5)/frequency;
  if(dist<limit*(.4+ringSeed*.29)&&ringSeed>.24&&abs(radial)<(.076+ringSeed*.192)*dist&&ribs+.00032<line){
    line=ribs+.00032;
    edge=direction*sign(fract(ring)-.5);
  }
  let crater=(1.-smoothstep(.001,.008+noise*.003,dist))*force;
  let feather=max(.00013,span*.53);
  let width=.00037+.00025*noise+.00019*(1.-smoothstep(.012,.087,dist));
  let opacity=(1.-smoothstep(.00012,width+feather,line))*min(1.,.0022/feather);
  let strength=max(crater,opacity*sqrt(force)*(1.-smoothstep(limit*.72,limit,dist)));
  return vec3f(strength,edge*smoothstep(.00004,width*.76,line)*(1.-crater));
}`

function lensDamage(material,state){
  const {kind,car,moisture,cover,front,power}=state
  const mode=kind==='glass'?0:kind==='cover'?1:cover?3:2
  const point=attribute('panelRest','vec3')
  // A dimmed lens and its cover acquire pane labels only once they crack.
  const pane=mode===3?float(0):Fn(builder=>builder.geometry.hasAttribute('glassPane')?attribute('glassPane','float'):float(0),'float')()
  const size=car?vec3(car.width,car.height,car.length):vec3(1)
  const water=moisture?waterFilm(moisture,positionGeometry,moisture.mist):float(0)
  const shader=wgslFn(fracture,[fractureTable(state)])
  const result=shader(point,pane,mode,size,water)
  const crack=result[0].x,core=result[0].y,wet=result[0].z,haze=result[2].y
  if(kind==='lamp'){
    const lamp=uniform(power)
    const loss=mix(lamp.x,lamp.y,point.x.smoothstep(-.12,.12))
    const powerAt=mix(1,loss,point.z.mul(front?-1:1).div(lamp.z).smoothstep(.29,.38))
    const dark=crack.max(haze.mul(.72)).mul(wet.mul(.65).oneMinus()).mul(.82).oneMinus()
    material.colorNode=materialColor.rgb.mul(powerAt).mul(result[2].x.mul(.81).oneMinus()).mul(dark)
    return
  }
  const surface=material.colorNode??materialColor.rgb
  const dry=mix(surface,vec3(.59,.65,.68),haze.mul(.84))
  const frosted=mix(dry,vec3(.56,.67,.72),crack.mul(.86))
  const broken=mix(frosted,vec3(.22,.25,.27),core.mul(.18))
  material.colorNode=mix(broken,vec3(.19,.27,.34),wet.mul(crack).mul(.68))
  const rough=mix(material.roughnessNode??materialRoughness,.73,haze)
  material.roughnessNode=mix(mix(rough,.67,crack),.073,wet.mul(crack))
  material.metalnessNode=mix(material.metalnessNode??materialMetalness,.09,crack.max(haze))
  const alpha=mix(material.opacityNode??materialOpacity,.79,haze)
  material.opacityNode=mix(alpha,1,crack.mul(.72))
  const offset=cameraViewMatrix.mul(vec4(modelNormalMatrix.mul(result[1]),0)).xyz.mul(.43)
  material.normalNode=(material.normalNode??materialNormal).add(offset).normalize()
}

export function applyDamage(material,source,state){
  if(state.kind==='mirror')return mirrorDamage(material,source)
  if(state.panels){
    const {dimensions,damage,locations,motion}=state.panels
    const offset=flutter(positionGeometry,uniform(dimensions),uniform(damage),uniform(locations.centers),
      uniform(locations.secondary),uniform(locations.extra),uniform(motion))
    material.positionNode=positionLocal.add(offset)
  }
  if(state.kind==='motion')return
  if(state.kind==='scuff')return panelDamage(material,state)
  lensDamage(material,state)
}

// Rows 0-11 hold panel dimensions and contact axes. Each wall or paint
// deposit uses a fixed slot for each face and each of the two recent strikes.
const wearTables=new WeakMap()
function wearTable({panels,rubs,donor}){
  // The paint, door film, sill and trim reference the same impact history.
  // Repair can replace the arrays, so bind to the history's lifetime.
  if(wearTables.has(donor))return wearTables.get(donor)
  const {dimensions,damage,locations}=panels
  const {centers,secondary,extra,rise,nextRise,tilt,nextTilt,slide,nextSlide}=locations
  const shape=[dimensions,damage,centers,secondary,extra,rise,nextRise,tilt,nextTilt,slide,nextSlide]
  const table=new VehicleTable('damageEntry',61,data=>{
    for(let i=0;i<shape.length;i++)shape[i].toArray(data,i*4)
    data[44]=rubs.passes.value
    data[45]=donor.passes.value
    data[46]=donor.layers.value
    data[47]=Number(rubs.solid.value)
    for(let i=0;i<8;i++){
      rubs.marks[i].toArray(data,48+i*4)
      rubs.pigments[i].toArray(data,80+i*4)
      donor.streaks[i].toArray(data,112+i*4)
      donor.pigments[i].toArray(data,144+i*4)
      donor.axes[i].toArray(data,176+i*4)
      data[178+i*4]=rubs.rise[i]
    }
    for(let i=0;i<4;i++){
      donor.rubber[i].toArray(data,208+i*4)
      donor.slopes[i].toArray(data,224+i*4)
    }
    donor.depth.toArray(data,240)
  })
  wearTables.set(donor,table)
  return table
}

const wearShader=`fn carScuff(p:vec3f,base:vec3f,rough:f32,metal:f32,water:f32,skin:vec4f,undercoat:vec4f,sill:f32)->mat4x4f{
  let size=damageEntry(0);
  let layers=damageEntry(11);
  let dx=dpdx(p);
  let dy=dpdy(p);
  let span=max(length(dx),length(dy));
  let normal=cross(dx,dy);
  let facing=smoothstep(vec2f(.04),vec2f(.46),abs(normal.zx)/max(length(normal),1e-12));
  let dist=abs(p.zx)/size.yx;
  let side=select(2,3,p.x>=0.);
  let nose=select(0,1,p.z>=0.);
  let faces=vec2i(nose,side);
  let mask=facing*smoothstep(vec2f(.70,.72),vec2f(.95,.92),dist);
  let clean=mat4x4f(vec4f(base,0.),vec4f(rough,metal,0.,0.),vec4f(0.),vec4f(0.));
  if(max(mask.x,mask.y)<=0.){return clean;}
  var zone=1.;
  if(sill>0.){
    let reach=size.w-.4;
    let station=saturate(.5+.5*p.z/reach);
    let cap=sill+select(.027,.107,sill<.2)*pow(station,select(4.,8.,sill<.2));
    zone=smoothstep(.79,.86,dist.y)*(1.-smoothstep(cap,cap+.018,p.y));
    zone*=smoothstep(.054,.074,p.y)*(1.-smoothstep(reach-.016,reach+.012,abs(p.z)));
    if(zone<=0.){return clean;}
  }
  let detail=1.-smoothstep(.62,1.85,span*79./size.z);
  let run=p.z+p.x*smoothstep(.5,.84,dist.x);
  let backing=skin.x;
  let aramid=skin.y;
  let trim=skin.z;
  let corner=smoothstep(.64,.97,dist.y)*(1.-smoothstep(.38,.96,p.y/size.z));
  let plastic=skin.w*(1.-backing)*smoothstep(.852,.925,dist.x+.052*corner)*(1.-smoothstep(.66,.94,p.y/size.z));
  var crease=0.;
  var wear=0.;
  var cut=0.;
  var pressure=0.;
  var stripe=0.;
  let runs=p.xz;
  let radius=size.xw;
  for(var axis=0;axis<2;axis++){
    if(mask[axis]<=0.){continue;}
    let face=faces[axis];
    let extra=damageEntry(4)[face];
    let first=damageEntry(1)[face]-extra;
    for(var i=0;i<2;i++){
      let force=select(first,extra,i==1);
      if(force<=0.){continue;}
      let gap=runs[axis]-damageEntry(2+i)[face];
      let lift=damageEntry(5+i)[face]+clamp(gap*damageEntry(7+i)[face],-.14,.14);
      let slide=damageEntry(9+i)[face];
      let station=gap/radius[axis];
      let weight=mask[axis]*force*(1.-smoothstep(.35,1.1,abs(station)));
      let height=p.y-size.z*.54-lift;
      let offset=height/size.z+.014*runs[axis]+.004*sin(13.*runs[axis]);
      let band=sqrt(weight)*(1.-smoothstep(.026,.264,abs(offset)));
      if(band>pressure){pressure=band;stripe=offset;}
      if(band>0.){
        let scratch=carScratch(vec2f(run*5.6,offset*79.));
        cut=max(cut,band*scratch.y*detail);
        wear=max(wear,band*mix(.31,scratch.x,detail));
      }
      if(weight>.16&&trim==0.&&span<.05){
        let edge=station*(1.-.22*slide*station*(1.-smoothstep(.55,1.36,abs(station))));
        let along=edge*radius[axis];
        let ridge=height+.085*along+.038*abs(along+.068)-.017*sin(along*9.4);
        let buckle=.0057*(1.-smoothstep(.001,.038,abs(ridge-.093)));
        let split=.0039*(1.-smoothstep(.001,.027,abs(ridge+.026+.23*along)))*(1.-smoothstep(-.18,.28,edge));
        crease+=(buckle-split)*(1.-smoothstep(.18,.72,abs(edge)))*smoothstep(.32,.94,force)*smoothstep(.16,.58,weight);
      }
    }
  }
  crease*=(1.-smoothstep(.012,.05,span))*(1.-.79*backing-.64*plastic);
  var residue=vec4f(0.);
  let solid=layers.w>0.;
  let wallEdge=facing*smoothstep(vec2f(.78),vec2f(.95),dist);
  for(var i=0;i<i32(layers.x);i++){
    let axis=i%2;
    let index=faces[axis]+4*(i/2);
    let mark=damageEntry(12+index);
    if(mark.z<=0.||wallEdge[axis]<=0.){continue;}
    let along=runs[axis];
    let rise=p.y+mark.w*along+damageEntry(44+index).z;
    let rib=select(clamp(floor((rise-.001)/.294),0.,2.),1.,solid);
    let seam=rise-select(.148+.294*rib,.469,solid)+.0016*sin(5.*along+rib)+.00065*sin(26.*along);
    let slot=floor(seam*105.)+rib*23.;
    let seed=carScuffHash(vec2f(slot,19.));
    let coat=carScuffHash(vec2f(slot,floor(along*7.+seed)));
    let strand=fract(seam*105.)-.5;
    let jitter=detail*(.143*(seed-.5)+.039*(coat-.5))*(1.-smoothstep(.29,.5,abs(strand)));
    let trail=1.-smoothstep(-.064,.18,max(mark.x-along,along-mark.y)+jitter);
    let band=(1.-smoothstep(.014,select(.088,.137,solid),abs(seam)))*wallEdge[axis]*trail*sqrt(mark.z)*(1.-.33*abs(rib-1.));
    let score=1.-smoothstep(.01,.13+.19*seed,abs(strand+.24*(seed-.5)));
    let groove=score*(.29+.71*coat);
    let pigment=damageEntry(20+index);
    let powder=carScuffHash(floor(vec2f(along*151.,seam*274.)));
    let coating=select(.037+.69*groove+.17*coat*coat+.21*score*seed,.074+.23*groove+.63*powder*(.4+.6*coat),solid);
    let opacity=pigment.w*band*saturate(mix(select(.284,.226,solid),coating,detail));
    if(opacity>residue.w){residue=vec4f(pigment.rgb,opacity);}
    wear=max(wear,band*mix(.53,.27+.74*groove+.15*coat,detail));
    cut=max(cut,band*groove*detail);
    pressure=max(pressure,band);
  }
  var color=base;
  var roughness=rough;
  var metalness=metal;
  var chips=0.;
  if(wear>0.||crease!=0.){
    let pigment=carScuffHash(floor(vec2f(run*115.,stripe*72.)));
    let loss=wear+pressure*detail*(pigment-.5)*.41;
    var flake=vec2f(run*36.,stripe*58.);
    flake.x+=.21*sin(flake.y*3.6)+.23*sin(flake.y*.91);
    flake.y+=.14*sin(flake.x*2.8)+.26*sin(flake.x*.87);
    let rupture=carScuffHash(floor(flake)+vec2f(17.,10.));
    let rim=length((fract(flake)-.5)*vec2f(1.36,1.41))+.13*(pigment-.5);
    let flaking=smoothstep(.49,.94,pressure)*smoothstep(.58,.88,rupture)*detail;
    let exposure=flaking*(1.-smoothstep(.2,.38,rim));
    let torn=flaking*(1.-smoothstep(.012,.064,abs(rim-.295)));
    chips=max(exposure,smoothstep(.44,.83,loss*smoothstep(.25,.63,pressure)));
    cut=max(cut,.89*exposure)-.32*torn;
    if(trim>0.){
      let chalk=min(.92,wear*.46+cut*detail*.72+chips*.28);
      color=mix(color,mix(vec3f(.13,.137,.15),vec3f(.28,.29,.3),cut*detail),chalk);
      roughness=mix(roughness,.86,saturate(chalk*1.5));
      metalness=mix(metalness,.045,saturate(chalk*1.7));
    }else{
      let rubbed=undercoat.a*smoothstep(.068,.224,loss);
      color=mix(color,undercoat.rgb,rubbed);
      color*=1.-.075*smoothstep(.0007,.0042,crease);
      color=mix(color,vec3f(.055,.049,.04),min(.88,wear));
      color=mix(color,vec3f(.26,.23,.19),smoothstep(.24,.61,loss)*(1.-chips)*.73);
      let fibre=sin((run+p.y)*1162.39)*.5+.5;
      let carbon=vec3f(.024,.027,.031)+vec3f(.051,.056,.064)*fibre*(1.-smoothstep(.00038,.0018,span));
      var substrate=mix(vec3f(.43,.45,.47),carbon,backing);
      substrate=mix(substrate,vec3f(.052,.057,.064),plastic);
      substrate=mix(substrate,vec3f(.39,.236,.046),aramid);
      color=mix(color,substrate*(1.+detail*(pigment-.5)*.45),chips);
      color=mix(color,mix(vec3f(.61,.64,.67),vec3f(.16,.18,.2),max(backing,plastic)),torn*.81);
      roughness=mix(roughness,.74,saturate(wear*1.48));
      roughness=mix(roughness,mix(.31,.84,max(backing,plastic)),chips);
      metalness=mix(metalness,.04,saturate(wear*1.32));
      metalness=mix(metalness,mix(.9,.03,max(backing,plastic)),chips);
    }
    color=mix(color,residue.rgb,residue.w);
    roughness=mix(roughness,select(.69,.94,solid),residue.w);
    metalness=mix(metalness,.06,residue.w);
  }
  let contact=facing*smoothstep(vec2f(.69,.74),vec2f(.91,.93),dist);
  var transfer=0.;
  let fine=1.-smoothstep(.54,1.43,span*154.);
  for(var layer=i32(layers.y)-1;layer>=0;layer--){
    let axis=layer%2;
    let index=faces[axis]+4*(layer/2);
    let streak=damageEntry(28+index);
    if(streak.w<=0.||contact[axis]<=0.){continue;}
    let runAlong=runs[axis];
    let along=(runAlong-streak.x)/streak.y;
    let tilt=damageEntry(44+index).xy;
    let lift=clamp((runAlong-tilt.x)*tilt.y,-.14,.14);
    let height=p.y-streak.z-lift+.002*sin((runAlong-tilt.x)*19.+streak.z*37.);
    let envelope=contact[axis]*(1.-smoothstep(.51,1.,abs(along)))*(1.-smoothstep(.016,.069,abs(height)));
    let strand=height*154.;
    let seed=carScuffHash(vec2f(floor(strand),streak.z));
    let grain=carScuffHash(floor(vec2f(runAlong*(3.+seed*5.)+seed,strand)));
    let ridge=1.-smoothstep(.14,.5,abs(fract(strand)-.5));
    let deposit=mix(.49,smoothstep(.09,.82,grain)*(.64+.36*ridge),fine);
    let opacity=streak.w*envelope*deposit*(1.-.8*chips);
    transfer=mix(transfer,1.,opacity);
    color=mix(color,damageEntry(36+index).rgb,opacity);
    roughness=mix(roughness,.67,opacity);
    metalness=mix(metalness,.15,opacity);
  }
  var rubber=0.;
  for(var layer=i32(layers.z)-1;layer>=0;layer--){
    if(contact.y<=0.){break;}
    let slot=side-2+2*layer;
    let imprint=damageEntry(52+slot);
    if(imprint.w<=0.){continue;}
    let slope=damageEntry(56+slot);
    var wheel=p.zy-imprint.xy;
    let stretch=imprint.z/(imprint.z+.5*abs(slope.z));
    wheel.x=(wheel.x-.5*slope.z)*stretch;
    let radial=length(wheel)/imprint.z;
    if(radial<=.58||radial>=1.05){continue;}
    let turns=atan2(wheel.y,wheel.x)*.159154943;
    let normalArc=normalize(wheel)*vec2f(stretch,1.);
    let width=length(vec2f(dot(normalArc,dx.zy),dot(normalArc,dy.zy)))/imprint.z;
    let arc=1.-smoothstep(.38,1.2,width*25.);
    let close=1.-smoothstep(.2,.86,width*67.);
    let band=radial*25.+imprint.x;
    let trail=mix(carRubber(turns,23.,floor(band)),carRubber(turns,23.,floor(band)+1.),smoothstep(.03,.97,fract(band)));
    let strand=radial*67.+.42*(trail-.5);
    let tread=carScuffHash(vec2f(floor(strand),imprint.x));
    let ridge=1.-smoothstep(.24,.5,abs(fract(strand)-.5));
    let bias=dot(wheel,slope.xy);
    let depth=damageEntry(60)[slot]+bias-size.x+abs(p.x);
    let grip=smoothstep(-.011,.023,bias+.018*imprint.w+.015*arc*(trail-.5))*smoothstep(-.018,.031,depth);
    let edge=smoothstep(.59,.8,radial)*(1.-smoothstep(.9,1.04,radial));
    let breaks=carRubber(turns,39.,floor(strand)+imprint.x);
    let grain=clamp(.61+.58*arc*(trail-.5)+close*(ridge*(.46*tread+.56*breaks)-.39),.03,1.);
    let opacity=contact.y*imprint.w*edge*grain*grip*(1.-.32*chips);
    rubber=mix(rubber,1.,opacity);
    let residueColor=mix(vec3f(.012,.011,.01),vec3f(.118,.076,.04),slope.w*(.81+.38*arc*(trail-.5)));
    color=mix(color,residueColor,opacity);
    roughness=mix(roughness,.83,opacity);
    metalness=mix(metalness,.02,opacity);
  }
  let deposit=mix(transfer,1.,rubber);
  let film=water*saturate(.71*wear+.59*cut+.39*chips+.58*deposit);
  let stripped=saturate(max(max(wear*1.8,chips*1.43),deposit));
  let scoring=cut-.49*transfer*fine*(1.-rubber);
  let filled=film*smoothstep(.12,.88,max(cut,chips));
  let worn=mix(base,color*(1.-film*.23),zone);
  let surface=mix(vec2f(rough,metal),vec2f(mix(roughness,.128,film),metalness),zone);
  return mat4x4f(vec4f(worn,0.),vec4f(surface,scoring,detail*(1.-.54*film)),
    vec4f(crease,stripped,film,filled),vec4f(zone,0.,0.,0.));
}
fn carRubber(turns:f32,segments:f32,seed:f32)->f32{
  let phase=turns*segments+seed;
  let joints=fract((floor(phase)+vec2f(0.,1.))/segments)*segments;
  return mix(carScuffHash(vec2f(joints.x,seed)),carScuffHash(vec2f(joints.y,seed)),smoothstep(.03,.97,fract(phase)));
}
fn carScuffHash(cell:vec2f)->f32{
  var v=fract(cell.xyx*vec3f(.1031,.103,.0973));
  v+=vec3f(dot(v,v.yzx+33.33));
  return fract((v.x+v.y)*v.z);
}
fn carScratch(cell:vec2f)->vec2f{
  let y=cell.y+.17*sin(1.18*cell.y+cell.x*.43)+.092*sin(cell.x*1.33+cell.y*.59);
  let seed=carScuffHash(vec2f(floor(y),7.));
  let slot=cell.x*(.7+.9*seed)+seed;
  let id=floor(vec2f(slot,y));
  let coverage=mix(carScuffHash(id),carScuffHash(id+vec2f(1.,0.)),smoothstep(.13,.93,fract(slot)));
  let distance=abs(fract(y)-.5+.48*(seed-.5)+.075*sin(cell.x*2.6+seed*15.));
  let ridge=(1.-smoothstep(.008,.094+.18*seed,distance))*smoothstep(.15,.56,coverage);
  let grazing=mix(.49,1.,seed)*mix(.3,1.,coverage);
  return vec2f(.115+.26*grazing+1.05*ridge*coverage,ridge*coverage);
}`

function panelDamage(material,state){
  const {panels,composite,moisture,trim,sill,film,carbon,aramid}=state
  const shader=wgslFn(wearShader,[wearTable(state)])
  const backing=carbon?attribute('panelCarbon','float').smoothstep(.48,.52):float(composite*(1-panels.roadSkin))
  const mask=vec4(backing,aramid?attribute('panelAramid','float'):0,Number(trim),panels.roadSkin)
  const undercoat=film?vec4(uniform(panels.paint.color),1):vec4(0)
  const result=shader(attribute('panelRest','vec3'),material.colorNode??materialColor.rgb,
    material.roughnessNode??materialRoughness,material.metalnessNode??materialMetalness,
    waterFilm(moisture,positionGeometry),mask,undercoat,sill?panels.sillHeight:0)
  material.colorNode=result[0].rgb
  material.roughnessNode=result[1].x
  material.metalnessNode=result[1].y
  const tilt=panelSlope(result,trim)
  material.normalNode=(material.normalNode??materialNormal).add(tilt).normalize()
  if(material.clearcoat>0){
    const coat=materialClearcoat.mul(result[2].y.oneMinus())
    const water=result[2].z.mul(coat.oneMinus()).mul(.62)
    material.clearcoatNode=coat.add(water)
    // Deposits can be wet without filling a groove. Only smooth the varnish
    // where water actually covers a cut or a chip, as in the WebGL pass.
    const share=water.div(material.clearcoatNode.max(.0001)),filled=result[2].w
    const axis=material.clearcoatNormalNode??materialClearcoatNormal
    material.clearcoatNormalNode=mix(axis,normalView,filled.mul(.83)).add(tilt).normalize()
    const rough=material.clearcoatRoughnessNode??materialClearcoatRoughness
    material.clearcoatRoughnessNode=mix(rough,.067,share.mul(filled))
  }
}
