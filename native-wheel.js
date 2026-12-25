import {Vector3,Vector4} from 'three/webgpu'
import {
  attribute, cameraViewMatrix, materialColor, materialEmissive, materialMetalness, materialNormal,
  materialReference, materialRoughness, modelNormalMatrix, modelWorldMatrix, normalGeometry, normalView,
  positionGeometry, positionView, sampler, texture, uniform, uv, varying, vec2, vec3, vec4, wgsl, wgslFn
} from 'three/tsl'

const live=field=>uniform(field.value).onObjectUpdate(()=>field.value)

// The ground is stored in world coordinates so kerbs, banking and camber feed
// the same contact plane in the view, mirror and shadow passes.
function groundAxis(road){
  const ground=uniform(road)
  return vec3(modelWorldMatrix[0].xyz.dot(ground),modelWorldMatrix[1].xyz.dot(ground),modelWorldMatrix[2].xyz.dot(ground)).normalize()
}

function deform(material,result,applyMap=true){
  material.positionNode=result[0].xyz
  const n=varying(cameraViewMatrix.mul(vec4(modelNormalMatrix.mul(result[1].xyz),0)).xyz).normalize()
  material.normalNode=applyMap&&(material.bumpMap||material.normalMap)?n.add(materialNormal.sub(normalView)).normalize():n
}

const rubber=wgsl(`
fn bentLip(radial:vec2f,axis:vec2f,impact:f32)->vec3f{
  let radius=max(.001,length(radial));
  let phase=saturate((radius-.087)/.067);
  let envelope=phase*phase*(3.-2.*phase);
  let direction=radial/radius;
  let alignment=dot(axis,direction);
  let gradient=direction*alignment*6.*phase*(1.-phase)/.067+(axis-alignment*direction)*envelope/radius;
  return -.00135*smoothstep(.48,1.,impact)*vec3f(alignment*envelope,gradient);
}
fn dentRubber(radial:vec2f,outward:f32,seat:vec4f,damage:f32)->f32{
  if(damage<=.24||outward<=0.){return 0.;}
  let r=length(radial);
  let fade=1.-smoothstep(.003,.032,r-seat.z);
  return fade*smoothstep(-.019,-.003,dot(radial,seat.xy)-r)*smoothstep(.24,1.,damage);
}
fn shoulderLift(gap:f32)->vec2f{
  let t=saturate((gap-.003)/.033);
  return .62*vec2f(1.-t*t*(3.-2.*t),-6.*t*(1.-t)/.033);
}
fn rubberFold(gap:f32,collapse:f32)->vec2f{
  let t=clamp((gap-.018)/.042,-1.,1.);
  let fade=1.-t*t;
  let ripple=cos(t*6.2831853);
  let slope=-4.*t*ripple-6.2831853*fade*sin(t*6.2831853);
  return -collapse*collapse*fade*vec2f(fade*ripple,slope/.042);
}
fn shearNormal(n:vec3f,shear:vec3f,slope:vec3f)->vec3f{
  return normalize(n-slope*dot(n,shear)/max(.1,1.+dot(slope,shear)));
}
fn rubberShade(gap:f32,load:f32)->f32{
  return (1.-smoothstep(0.,.06,gap))*smoothstep(0.,.61,load);
}`)

const flatten=wgsl(`
fn flattenRubber(p:vec3f,vertical:vec3f,ground:vec3f,flex:f32,press:f32,profile:vec4f,foot:vec4f,force:vec4f)->vec3f{
  let radial=length(p.xz);
  let gap=max(0.,radial+dot(vertical,p));
  let tread=smoothstep(profile.w,profile.x-.005,radial);
  let rounding=clamp(flex*.38,.000001,.004);
  let beyond=max(0.,gap-flex);
  let transition=max(0.,1.-beyond/rounding);
  let depth=min(flex,gap)+beyond*transition*transition;
  let blend=1.-smoothstep(flex,flex+.036,gap);
  var transfer=blend*tread;
  if(profile.w>profile.y){transfer+=shoulderLift(gap).x*(1.-tread);}
  var q=p+vec3f(-vertical.z*force.z,force.y,vertical.x*force.z)*transfer;
  let shoulder=smoothstep(.58,.98,abs(p.y)/profile.z);
  let height=profile.x-profile.y;
  let spread=min(.014,height*.136)*force.x*foot.y;
  q.y+=blend*tread*spread*.56*shoulder*p.y/profile.z*mix(force.w,1.,tread);
  if(foot.z>0.&&profile.w==profile.y){
    let rise=(radial-profile.y)/height;
    let belt=smoothstep(.12,.48,rise)*(1.-smoothstep(.56,.93,rise));
    let bulge=min(.021,.18*height)*foot.z*(1.-smoothstep(.003,.071,gap));
    let fold=rubberFold(gap,foot.z).x*min(.004,.036*height);
    q.y+=sign(q.y)*(bulge+fold*force.w)*belt*force.w;
  }
  let tilt=dot(ground-vertical,q)*smoothstep(0.,.45,force.x);
  q-=ground*(depth+press+tilt-foot.w)*blend*tread;
  return q-ground*min(0.,profile.x-foot.w+dot(ground,q));
}`,[rubber])

// The bead is batched in axle coordinates. Rotate just its rubber ring into
// tread coordinates and leave the shared hub hardware untouched.
const contact=wgslFn(`fn wheelContact(pos:vec3f,axis:vec3f,up:vec3f,profile:vec4f,foot:vec4f,force:vec4f,seat:vec4f,
  damage:f32,lock:vec3f,grooveDepth:f32,rain:vec3f,shoulders:vec4f,bead:bool,shoulderCut:vec2f,exposure:f32,station:f32)->mat4x4f{
  let side=seat.w;
  let p=select(pos,vec3f(-side*pos.y,side*pos.x,pos.z),bead);
  let radius=max(.00001,length(p.xz));
  if(bead&&(radius<=profile.y+.004||p.y<=0.)){
    return mat4x4f(vec4f(pos,0.),vec4f(axis,0.),vec4f(0.),vec4f(0.));
  }
  let ground=select(up,vec3f(-side*up.y,side*up.x,up.z),bead);
  let vertical=vec3f(ground.x,0.,ground.z)/max(.00001,length(ground.xz));
  var n=select(axis,vec3f(-side*axis.y,side*axis.x,axis.z),bead);
  var q=p-dentRubber(p.xz,p.y,seat,damage)*vec3f(.003*seat.x,.002,.003*seat.y);
  if(damage>.48){
    let drift=bentLip(p.xz,seat.xy,damage);
    q.y+=drift.x;
    n=normalize(n-vec3f(drift.y,0.,drift.z)*n.y);
  }
  let width=p.y/profile.z;
  let depth=profile.x-radius;
  var groove=0.;
  var crown=0.;
  var skid=0.;
  if(!bead){
    let error=min(abs(depth-grooveDepth),abs(depth-grooveDepth+.0016));
    groove=step(.001,grooveDepth)*(1.-smoothstep(.0001,.0005,error))*(1.-smoothstep(.63,.75,abs(width)));
    if(rain.x>0.&&abs(width)<.8){
      let lateral=p.y/rain.z;
      groove=saturate((depth-rain.y*lateral*lateral)/rain.x);
    }
    let wear=mix(shoulders.x,shoulders.y,smoothstep(-.85,.85,width));
    let channel=max(grooveDepth,rain.x);
    let worn=max(0.,channel-.0016)*saturate(wear);
    var lift=groove*worn;
    if(shoulderCut.y>0.){
      groove=0.;
      let original=shoulderCut.x*.000025;
      lift=min(original,worn);
      let slope=(shoulderCut.y-1.)/254.;
      let direction=p.xz/radius*sqrt(max(0.,1.-slope*slope));
      let smoothNormal=vec3f(direction.x,slope,direction.y);
      let erosion=saturate(worn/max(original,grooveDepth*.5));
      let swept=smoothstep(.001,.015,exposure);
      n=normalize(mix(n,smoothNormal,max(erosion,swept)));
    }else if(worn>0.&&abs(width)<select(.67,.79,rain.x>0.)&&depth<channel+.002){
      var slope=0.;
      var clearance=channel;
      if(rain.x>0.){slope=2.*rain.y*p.y/(rain.z*rain.z);}
      else if(abs(fract(8.*station)-.5)*profile.x*.78539816<.0048){clearance-=.0016;}
      n.y=mix(n.y,dot(p.xz,n.xz)/radius*slope,saturate(worn/clearance));
      n=normalize(n);
    }
    let recess=select(groove*channel,shoulderCut.x*.000025,shoulderCut.y>0.);
    crown=clamp(depth-recess,0.,.002);
    let facing=dot(p.xz,lock.xy)/radius;
    let flat=max(0.,.0036*lock.z-(1.-facing)*profile.x);
    let blend=1.-smoothstep(.72,.94,abs(width));
    skid=lock.z*blend*smoothstep(.963,.998,facing);
    let cut=max(0.,flat*blend-depth+lift);
    q+=vec3f(q.x,0.,q.z)*(lift-cut)/radius;
    if(cut>.000001&&lock.z>0.){n=normalize(mix(n,vec3f(lock.x,0.,lock.y),blend));}
  }
  let flex=select(min(.014,(profile.x-profile.y)*.136)*force.x,foot.x,foot.x>=0.);
  let reach=max(select(flex+.037,.071,foot.z>0.),foot.w+abs(ground.y)*profile.z+.004);
  let lift=radius+dot(vertical,p);
  if(flex>0.&&profile.w>profile.y&&abs(radius-profile.w)<.0001){
    let shoulder=shoulderLift(lift);
    let shear=vec3f(-vertical.z*force.z,force.y,vertical.x*force.z);
    let slope=shoulder.y*(vertical+vec3f(p.x,0.,p.z)/radius);
    q+=shear*shoulder.x;
    n=shearNormal(n,shear,slope);
    let gap=profile.x-foot.w+dot(ground,q);
    q-=ground*min(0.,gap);
    if(gap<.0015){n=normalize(mix(-ground,n,smoothstep(-.0002,.0015,gap)));}
  }else if(flex>0.&&radius>=profile.w-.0001&&lift<reach){
    let along=vec3f(-p.z,0.,p.x)*(.0003/radius);
    let across=cross(n,along);
    let edge=select(.84,.74,profile.w>profile.y);
    let shoulder=smoothstep(edge-.19,edge+.08,abs(width));
    let chord=flex*(1.-.28*shoulder);
    let press=min(crown,chord)*(1.-smoothstep(edge,edge+.1,abs(width)));
    let center=flattenRubber(q,vertical,ground,chord,press,profile,foot,force);
    let a=flattenRubber(q+along,vertical,ground,chord,press,profile,foot,force)-center;
    let b=flattenRubber(q+across,vertical,ground,chord,press,profile,foot,force)-center;
    let oriented=cross(a,b)*1.e7;
    if(dot(oriented,oriented)>.000001){n=normalize(oriented);}
    q=center;
  }
  let shade=rubberShade(profile.x-foot.w+dot(ground,q),force.x);
  if(bead){
    q=vec3f(side*q.y,-side*q.x,q.z);
    n=vec3f(side*n.y,-side*n.x,n.z);
  }
  return mat4x4f(vec4f(q,shade),vec4f(n,1.),vec4f(width,depth,groove,skid),vec4f(0.));
}`,[flatten])

const sidewall=wgslFn(`fn tyreWall(pos:vec3f,axis:vec3f,ground:vec3f,foot:vec4f,force:vec4f,seat:vec4f,damage:f32,edge:f32)->mat4x4f{
  var q=pos-dentRubber(pos.yz,pos.x*seat.w,seat,damage)*vec3f(.002*seat.w,.003*seat.xy);
  var n=axis;
  if(damage>.48){
    let drift=seat.w*bentLip(pos.yz,seat.xy,damage);
    q.x+=drift.x;
    n=normalize(n-vec3f(0.,drift.yz)*n.x);
  }
  let vertical=ground.yz/max(.00001,length(ground.yz));
  let radius=max(.00001,length(pos.yz));
  let radial=pos.yz/radius;
  let angle=dot(radial,vertical);
  let height=edge+.029-foot.w;
  if(force.x>0.&&angle<-.64){
    if(radius>seat.z+.003){
      let span=edge-seat.z;
      let rolloff=mix(.018,.34*span,foot.z);
      let t=saturate(vec3f((radius-seat.z-.003)/rolloff,(edge-radius)/rolloff,(-angle-.64)/.36));
      let shape=t*t*(3.-2.*t);
      let rate=6.*t*(1.-t)*shape.yzx*shape.zxy;
      let envelope=shape.x*shape.y*shape.z;
      let outward=min(.006,.05*span)*force.x*foot.y;
      let collapse=min(.021,.23*span)*foot.z;
      let gap=radius*(1.+angle);
      var fold=vec2f(0.);
      if(collapse>0.){fold=rubberFold(gap,foot.z)*min(.004,.044*span);}
      let offset=sign(pos.x)*(outward+collapse+fold.x);
      q.x+=offset*envelope;
      let gradient=radial*((rate.x-rate.y)/rolloff)-rate.z*(vertical-angle*radial)/(.36*radius);
      n-=vec3f(0.,offset*gradient+sign(pos.x)*envelope*fold.y*(vertical+radial))*n.x;
      let shoulder=shoulderLift(gap);
      let transfer=.62*envelope+shoulder.x*(1.-shape.y);
      let slope=.62*gradient+shoulder.y*(1.-shape.y)*(vertical+radial)+shoulder.x*radial*6.*t.y*(1.-t.y)/rolloff;
      let shear=seat.w*vec3f(force.y,vec2f(vertical.y,-vertical.x)*force.z);
      q+=shear*transfer;
      n=shearNormal(n,shear,vec3f(0.,slope));
    }
    let gap=height+dot(ground,q);
    q-=ground*min(0.,gap);
    if(gap<.0015){n=normalize(mix(-ground,n,smoothstep(-.0002,.0015,gap)));}
  }
  let shade=rubberShade(height+dot(ground,q),force.x);
  return mat4x4f(vec4f(q,shade),vec4f(n,1.),vec4f(dot(radial,seat.xy),radius-seat.z,pos.x*seat.w,0.),vec4f(0.));
}`,[rubber])

// The entire circumference occupies one texture repeat. Preserve the narrow
// tread grooves by widening only the longitudinal gradient during exposure.
const treadSample=wgslFn(`fn treadSample(image:texture_2d<f32>,imageSampler:sampler,point:vec2f,exposure:f32)->vec3f{
  let dx=dpdx(point);
  let dy=dpdy(point);
  let span=max(length(vec2f(dx.x,dy.x)),1./2048.);
  let blend=smoothstep(span,2.*span,exposure);
  var sharp=vec3f(0.);
  if(blend<1.){sharp=textureSampleGrad(image,imageSampler,point,dx,dy).rgb;}
  if(blend<=0.){return sharp;}
  let stride=vec2f(exposure*.25,0.);
  let along=vec2f(max(span,stride.x),0.);
  let across=vec2f(0.,length(vec2f(dx.y,dy.y)));
  var blurred=textureSampleGrad(image,imageSampler,point-stride*1.5,along,across).rgb;
  blurred+=textureSampleGrad(image,imageSampler,point-stride*.5,along,across).rgb;
  blurred+=textureSampleGrad(image,imageSampler,point+stride*.5,along,across).rgb;
  blurred+=textureSampleGrad(image,imageSampler,point+stride*1.5,along,across).rgb;
  return mix(sharp,blurred*.25,blend);
}`)

// Use the same shutter-filtered sample for pigment and height. A second,
// unfiltered bump lookup would leave rotating highlights on blurred rubber.
const treadNormal=wgslFn(`fn treadNormal(n:vec3f,p:vec3f,texel:f32,scale:f32,sweep:f32)->vec3f{
  let along=dpdx(p);
  let across=dpdy(p);
  let u=cross(across,n);
  let v=cross(n,along);
  let det=dot(along,u);
  let gain=scale*(1.-smoothstep(.0005,.013,sweep));
  let grad=(u*dpdx(texel)+v*dpdy(texel))*gain*sign(det)/max(abs(det),1.e-10);
  return normalize(n-grad/max(1.,length(grad)*1.3));
}`)

const tyreSurface=wgslFn(`fn tyreSurface(color:vec3f,rough:f32,point:vec4f,condition:vec3f,shoulders:vec4f,
  water:vec2f,channel:f32,dirt:f32,shade:f32)->vec4f{
  let side=smoothstep(.46,.9,abs(point.x));
  let face=1.-smoothstep(.009,.03,point.y);
  let state=mix(shoulders.xz,shoulders.yw,smoothstep(-.85,.85,point.x));
  let grain=smoothstep(.008,.03,color.r);
  let pocket=point.z*(channel-max(0.,channel-.0016)*saturate(state.x))/max(.001,channel);
  let retention=mix(1.-grain*.28,1.,pocket);
  let moisture=condition.x*face*retention;
  let squeeze=water.y*smoothstep(.77,1.,shade)*(1.-pocket);
  let shed=moisture*water.x*(1.-pocket)*(.16+.15*side+.09*grain);
  let wet=(moisture-shed)*(1.-.49*squeeze);
  let wear=state.x*face*(1.-point.z);
  let heat=wear*state.y*(.35+.65*side);
  let polish=wear*(1.-.7*side);
  let flatSpot=point.w*face*(1.-.88*point.z);
  let deposits=dirt*mix(.58,mix(.53,.95,pocket)*.69*(1.-.36*wet*(1.-pocket)),face);
  let soil=mix(vec3f(.172,.117,.068),vec3f(.064,.039,.021),mix(condition.x,wet,face));
  var rubberColor=color*(1.+wear*(grain-.5)*.68-wet*(.08+.25*pocket));
  rubberColor*=1.+flatSpot*(.24+.59*grain);
  rubberColor*=mix(vec3f(1.),vec3f(.78,.84,1.1),heat);
  let finish=rough+heat*grain*.19+.27*shed-.145*polish-wet*(.075+.096*pocket)+deposits*.16+flatSpot*.14;
  return vec4f(mix(rubberColor,soil,deposits),clamp(finish,.14,.91));
}`)

// The strip stores the integral of the letter shapes. Two bilinear reads
// cover the entire shutter arc, including the wet tyre's alternate label.
const sidewallInk=wgslFn(`fn sidewallInk(color:vec3f,p:vec3f,label:vec4f,sweep:f32,groove:f32,
  rubber:vec3f,ink:vec3f,strip:texture_2d<f32>,filtering:sampler)->vec3f{
  if(sweep<=.026||p.x*label.z<0.){return color;}
  let rowHeight=(length(p.yz)-label.x)/label.y;
  if(abs(rowHeight)>.515){return color;}
  let axis=p.yz*label.zw;
  let lower=axis.x<0.;
  let direction=select(axis,-axis,lower);
  let scale=label.x/label.y;
  let along=atan2(-label.z*direction.y,direction.x)*scale;
  let span=sweep*scale;
  var coverage=0.;
  if(abs(along)<6.+.5*span){
    let line=select(0.,select(1.,2.,groove>0.),lower);
    let row=(line*26.+13.+24.*rowHeight)/78.;
    let edges=.5+(along+vec2f(-.5,.5)*span)/12.;
    let first=textureSampleLevel(strip,filtering,vec2f(edges.x,row),0.).r;
    let last=textureSampleLevel(strip,filtering,vec2f(edges.y,row),0.).r;
    coverage=saturate((last-first)/span);
  }
  return mix(color,mix(rubber,ink,coverage),smoothstep(.026,.106,sweep));
}`)

const wallSurface=wgslFn(`fn wallSurface(color:vec3f,rough:f32,point:vec4f,wet:f32,dirt:f32,damage:f32,rubberPart:f32)->vec4f{
  let scuff=smoothstep(.96-.78*damage,1.-.35*damage,point.x)*smoothstep(.04,.51,damage)*step(0.,point.z);
  let soil=mix(vec3f(.172,.117,.068),vec3f(.064,.039,.021),wet);
  let deposits=dirt*(.42+.32*smoothstep(0.,.051,point.y))*(1.-.68*wet);
  let wall=mix(color,vec3f(.057,.054,.049),scuff)*(1.-.17*wet);
  let finish=clamp(rough+deposits*.19-.26*wet+.17*scuff,.16,.94);
  return mix(vec4f(color,rough),vec4f(mix(wall,soil,deposits),finish),rubberPart);
}`)

// The slotted profiles keep depth and slope together. The cut profiles
// encode depth plus one and share two slopes between all shoulder blocks.
function shoulderData(state){
  if(!state.shoulderSlopes)return attribute('shoulderCut','vec2')
  const code=attribute('shoulderCode','float'),slopes=uniform(state.shoulderSlopes)
  const slope=uv().y.lessThan(.2).select(slopes.y,slopes.x)
  return code.greaterThan(0).select(vec2(code.sub(1),slope),vec2(0))
}

function closeTyre(material,wheel,shadeCar){
  const {state,kind}=wheel,bead=kind==='bead',wall=kind==='wall'
  const force=vec4(live(state.deformation),uniform(state.deflection.value).x,live(state.shear),live(state.wallFlex))
  const ground=groundAxis(state.roadNormal.value),foot=uniform(state.footprint.value)
  const seat=uniform(wall?wheel.seat:state.seat.value),damage=live(wall?wheel.damage:state.beadDamage)
  const shoulders=uniform(state.shoulders.value),rain=uniform(state.drainage.value)
  const groove=uniform(wheel.grooveDepth??0),condition=uniform(state.condition.value),dirt=live(state.dirt)
  const cuts=kind==='tread'&&state.shoulderCuts
  const exposure=kind==='tread'?live(state.exposure):0
  const vertex=wall?sidewall(positionGeometry,normalGeometry,ground,foot,force,seat,damage,uniform(wheel.edge)):
    contact(positionGeometry,normalGeometry,ground,uniform(state.profile.value),foot,force,seat,damage,
      uniform(state.lockWear.value),groove,rain,shoulders,bead,cuts?shoulderData(state):vec2(0),
      cuts?exposure:0,bead?0:uv().x)
  deform(material,vertex,kind!=='tread')
  const shade=varying(vertex[0].w)
  shadeCar(material,shade.mul(.66),.81/.66)
  let surface
  if(wall||bead){
    const active=varying(vertex[1].w)
    const roughness=bead?active.mix(materialRoughness,.76):materialRoughness
    let color=materialColor.rgb
    if(wall&&state.lettering){
      const label=state.lettering,strip=texture(label.map)
      color=sidewallInk(color,positionGeometry,uniform(label.layout),live(state.spokeSweep),rain.x,
        uniform(label.rubber),uniform(label.color),strip,sampler(strip))
    }
    surface=wallSurface(color,roughness,varying(vertex[2]),condition.x,dirt,damage,active)
    material.metalnessNode=materialMetalness.mul(bead?active.oneMinus():dirt.mul(.6).oneMinus())
  }else{
    const map=materialReference('map','texture')
    const profile=varying(vertex[2])
    // Sidewall lettering traverses a wider shutter arc than the small
    // tread details. A separate arc keeps the longitudinal grooves sharp.
    const wallArc=live(state.spokeSweep).mul(1/(2*Math.PI)).min(.1)
    const sweep=profile.y.smoothstep(.016,.031).mix(exposure,wallArc.max(exposure))
    const texel=treadSample(map,sampler(map),uv(),sweep)
    if(material.bumpMap)material.normalNode=treadNormal(material.normalNode,positionView,texel.r,materialReference('bumpScale','float'),sweep)
    const tint=wheel.singleChannel?vec3(.1,.1,.109).mul(texel.r):texel
    const color=uniform(material.color).mul(tint)
    surface=tyreSurface(color,materialRoughness,profile,condition,shoulders,uniform(state.film.value),groove.max(rain.x),dirt,shade)
  }
  material.colorNode=surface.rgb
  material.roughnessNode=surface.w
}

export function applyNativeWheel(material,wheel,shadeCar){
  if(wheel.kind==='lock')return hubLock(material,wheel)
  if(wheel.kind==='bell')return brakeBell(material,wheel)
  if(wheel.kind==='caliper')return brakeCaliper(material,wheel)
  if(wheel.kind==='alloy')return alloyWheel(material,wheel,shadeCar)
  if(wheel.kind==='distant')return farTyre(material,wheel)
  if(wheel.kind==='disc')return brakeDisc(material,wheel)
  if(wheel.kind==='track')return farBrake(material,wheel)
  closeTyre(material,wheel,shadeCar)
}

const rimPosition=wgslFn(`fn rimPosition(p:vec3f,axis:vec3f,hit:vec2f,rim:vec4f,damage:f32)->mat4x4f{
  var q=p;
  var n=axis;
  let depth=p.x*rim.y-rim.z;
  if(damage>.48){
    let drift=rim.y*bentLip(p.yz,hit,damage);
    q.x+=drift.x;
    n=normalize(n-vec3f(0.,drift.yz)*n.x);
  }
  if(damage>.24&&depth>-.028){
    let reach=dot(p.yz,hit)-rim.x;
    let t=saturate((vec2f(depth,reach)+vec2f(.028,.019))/.016);
    let shape=t*t*(3.-2.*t);
    let slope=6.*t*(1.-t)*shape.yx/.016;
    let gradient=vec3f(slope.x*rim.y,slope.y*hit);
    let dent=vec3f(.002*rim.y,hit*.003)*smoothstep(.24,1.,damage);
    q-=dent*shape.x*shape.y;
    n=normalize(n+gradient*dot(n,dent)/(1.-dot(gradient,dent)));
  }
  return mat4x4f(vec4f(q,0.),vec4f(n,0.),vec4f(p.yz,n.x*rim.y,depth),vec4f(0.));
}`,[rubber])

// Compact fittings share a draw with the alloy. Resolve their integer IDs in
// the fragment stage, after the common position and shadow deformation.
const rimParts=wgsl(`
fn fittingFinish(id:i32,alloy:vec4f)->vec4f{
  switch id {
    case 1: {return vec4f(.005,.006,.008,.72);}
    case 2: {return vec4f(.429,.491,.552,.23);}
    case 3: {return vec4f(.256,.275,.295,.44);}
    case 4: {return vec4f(.371,.337,.275,.275);}
    case 5,6: {return vec4f(.016,.019,.023,.32);}
    case 7: {return vec4f(.946,.583,.009,.32);}
    case 8: {return vec4f(.047,.052,.057,.32);}
    case 9: {return vec4f(.982,.203,.005,.32);}
    case 10: {return vec4f(.77,.012,.018,.32);}
    case 11: {return vec4f(.009,.16,.52,.32);}
    case 12: {return vec4f(.89,.9,.92,.32);}
    case 13: {return vec4f(0.,.464,.603,.32);}
    case 14: {return vec4f(.31,.333,.352,.44);}
    default: {return alloy;}
  }
}
fn rimWeave(p:vec4f,r:f32,carbon:f32)->vec2f{
  if(carbon<.5){return vec2f(p.x+p.y,p.x-p.y)*1060.;}
  let angle=atan2(p.y,p.x+.0000001);
  let sector=floor(angle*.795775+.5)*1.256637;
  let bearing=sector+.29*sign(sin(angle-sector))*smoothstep(.073,.136,r);
  let axis=vec2f(cos(bearing),sin(bearing));
  let sheet=vec2f(dot(p.xy,axis),dot(p.xy,vec2f(-axis.y,axis.x)));
  return vec2f(sheet.x+sheet.y,sheet.x-sheet.y)*475.+p.w*vec2f(223.,-179.);
}
fn valveMark(p:vec4f,valve:vec3f,rim:f32,sweep:f32)->f32{
  let across=dot(p.xy,vec2f(-valve.y,valve.x));
  let reach=dot(p.xy,valve.xy)-rim;
  let blur=clamp(.52*fwidth(across),.00006,.004);
  let bend=.00032*sin(310.*reach)+.00012*cos(1260.*reach);
  let brush=abs(across+bend)-.00225;
  let ends=max(-.012-reach,reach-.025);
  let ink=(1.-smoothstep(-blur,blur,max(brush,ends)))*(1.-smoothstep(.0008,.0036,blur));
  return ink*(1.-smoothstep(0.,.042,sweep))*smoothstep(-.016,-.009,p.w);
}`)

const rimWeather=wgsl(`
fn lipScrape(p:vec4f,r:f32,rim:f32,sector:f32,damage:f32,stroke:f32)->f32{
  let arc=smoothstep(.96-1.22*damage,1.-.69*damage,sector+.045*stroke);
  let face=smoothstep(rim-.009-.033*damage,rim-.004,r+.002*stroke);
  let lip=smoothstep(-.014-.022*damage,-.006,p.w);
  return arc*face*lip*smoothstep(0.,.25,damage);
}
fn rimDeposits(color:vec3f,soot:f32,mud:f32,wet:f32)->vec3f{
  let dust=mix(vec3f(.027,.023,.02),vec3f(.013,.011,.01),wet);
  let soil=mix(vec3f(.172,.117,.068),vec3f(.064,.039,.021),wet);
  return mix(mix(color,dust,soot),soil,mud);
}
fn spokeBlur(r:f32,pixel:f32,spin:vec2f)->f32{
  return smoothstep(.025,.94,max(spin.x,1.7*pixel/max(r,.001))*spin.y);
}`)

const farAlloy=wgslFn(`fn farAlloy(p:vec4f,rim:f32,axis:vec2f,alloy:vec4f,metal:f32,condition:vec4f,spin:vec2f)->mat3x3f{
  let r=length(p.xy);
  let reach=r/rim;
  let sector=dot(p.xy,axis)/max(r,.001);
  let scrape=.79*lipScrape(p,r,rim,sector,condition.w,0.);
  let color=mix(alloy.rgb,vec3f(.55,.52,.47),scrape);
  let mud=condition.y*.29*smoothstep(.32,.94,reach);
  let soot=condition.z*(.065+.29*smoothstep(.031,.085,r)*(1.-.55*smoothstep(.88,.96,reach)));
  let spokes=smoothstep(.048,.082,r)*(1.-smoothstep(rim-.037,rim-.014,r));
  let blur=spokes*spokeBlur(r,length(fwidth(p.xy)),spin);
  let rough=mix(alloy.w,.54,blur)+.23*scrape+.44*mud+.36*soot*(1.-mud)-.045*condition.x;
  let base=rimDeposits(color,soot,mud,condition.x);
  return mat3x3f(base,vec3f(clamp(rough,.14,.79),metal*(1.-soot)*(1.-mud),.31*blur),vec3f(0.));
}`,[rimWeather])

const rimSurface=wgslFn(`fn rimSurface(p:vec4f,rim:vec4f,axis:vec2f,alloy:vec4f,metal:f32,condition:vec4f,spin:vec2f,
  fitting:f32,carbon:f32,valve:vec3f,rotor:vec3f,caliper:vec3f,lugs:vec4f)->mat3x3f{
  let r=length(p.xy);
  let radial=p.xy/max(.0001,r);
  let pixel=length(fwidth(p.xy));
  let fine=1.-smoothstep(.00021,.00115,fwidth(r));
  let lip=smoothstep(rim.x-.024,rim.x-.009,r);
  let exposed=smoothstep(.62,.98,abs(p.z));
  let recess=(1.-exposed)*(1.-lip);
  let behind=1.-smoothstep(-.052,-.006,p.w);
  let drum=(1.-exposed)*(1.-smoothstep(.0007,.0032,abs(r-rim.x+.017)))*(1.-smoothstep(-.043,-.021,p.w));
  let well=(1.-smoothstep(-.135,-.016,p.w))*drum;
  let id=i32(round(fitting));
  let finish=fittingFinish(id,alloy);
  var base=finish.rgb;
  var rough=finish.w;
  var metallic=metal;
  let fiber=id==5||id==6||id==8;
  if(id!=0){metallic=select(0.,.76,(id>=2&&id<=4)||id==14);}
  if(fiber){
    let detail=(1.-smoothstep(.0002,.00115,pixel))*(1.-smoothstep(0.,.026,spin.x));
    var weave=0.;
    if(detail>0.){
      let yarn=cos(rimWeave(p,r,carbon)*3.141593);
      weave=detail*yarn.x*yarn.y;
    }
    base=mix(base*(1.+.34*weave),vec3f(.031,.034,.041)*(1.+.62*weave),carbon);
    rough+=.064*weave;
  }
  let cut=select(0.,exposed*mix(rim.w*.8,1.,lip),id==0);
  let tooling=fine*(.051*sin(3825.*r)+.034*sin(5910.*r));
  let crown=select(0.,smoothstep(.044,.092,r)*(1.-lip)*smoothstep(-.035,-.009,p.w),id==0);
  base*=(1.-.22*recess+cut*(.11+tooling)-.12*crown*(1.-exposed))*(1.-.44*well);
  let ink=valveMark(p,valve,rim.x,spin.x);
  base=mix(base,vec3f(.85,.57,.125),ink);
  var scrape=0.;
  if(condition.w>0.&&id!=1){
    let sector=dot(radial,axis);
    let across=dot(radial,vec2f(-axis.y,axis.x));
    let stroke=sin(83.*across)*(1.-smoothstep(.013,.082,spin.x))+.49*sin(134.*sector+25.*across)*(1.-smoothstep(.008,.048,spin.x));
    let abrasion=.79+.14*stroke+fine*.17*sin(r*3812.+across*2.3);
    scrape=saturate(abrasion*lipScrape(p,r,rim.x,sector,condition.w,stroke));
    base=mix(base,select(vec3f(.55,.52,.47),vec3f(.082,.087,.094),fiber),scrape);
  }
  let band=smoothstep(.031,.085,r)*(1.-.55*lip);
  let retention=.065+.29*band+.49*(.62*recess+.38*behind)+.13*behind;
  let soot=condition.z*min(retention,.94)*(1.-scrape);
  let mud=condition.y*.29*smoothstep(.32,.94,r/rim.x)*(.63+.31*lip+.18*recess)*(1.-.47*scrape);
  base=rimDeposits(base,soot,mud,condition.x);
  let visible=(1.-soot)*(1.-mud);
  metallic*=visible*(1.-ink*(1.-scrape));
  rough=clamp(rough+.067*recess-cut*(.059+tooling*.48)-.038*drum*visible+.23*scrape+.44*mud+.36*soot*(1.-mud)-.045*condition.x,.14,.79);
  rough=mix(rough,max(.155,rough-.043),crown*exposed*(1.-scrape)*visible)+.048*well;
  let spokes=smoothstep(.039,.082,r)*(1.-lip)*(1.-drum);
  let tilt=max(0.,1.-p.z*p.z);
  let blur=spokeBlur(r,pixel,spin);
  let travel=r*spin.x;
  let facets=smoothstep(.06,.65,fwidth(p.z));
  let sparkle=smoothstep(.0005,.0045,pixel)*smoothstep(.001,.022,travel);
  let variance=tilt*spin.x*spin.x/12.+.019*smoothstep(.002,.043,travel)*exposed+.032*blur;
  let alpha=rough*rough;
  rough=sqrt(sqrt(alpha*alpha+spokes*variance+sparkle*(.012+.036*facets)*(1.-drum)));
  var shade=.37*well;
  if(lugs.x>0.&&abs(r-lugs.y)<.021){
    let pitch=6.2831853/lugs.x;
    let angle=(floor(atan2(p.y,p.x)/pitch)+.5)*pitch;
    let dist=length(p.xy-lugs.y*vec2f(cos(angle),sin(angle)));
    shade+=.71*(1.-smoothstep(lugs.z-.001,lugs.z+.003,dist))*smoothstep(.0132,.019,lugs.w-rim.z-p.w);
  }
  var bounce=0.;
  if(rotor.x>0.){
    let local=p.xy/rotor.x;
    let along=dot(local,caliper.xy);
    let lateral=abs(dot(local,vec2f(-caliper.y,caliper.x)));
    let edge=1.-smoothstep(caliper.z-.13,caliper.z+.16,lateral);
    let cap=smoothstep(.55,.76,along)*(1.-smoothstep(1.06,1.31,along));
    shade+=.59*edge*cap*(1.-smoothstep(-.056,-.011,p.w))*(.27+.73*recess);
    let gap=max(abs(p.w+rim.z-rotor.y*rim.y)-rotor.z,0.);
    let barrel=r-rotor.x;
    let reach=1.-smoothstep(.012,.137,length(vec2f(gap,max(barrel,0.))));
    let wall=smoothstep(-.006,.009,barrel)*(1.-exposed);
    let shield=1.-.84*smoothstep(.76,.96,dot(radial,caliper.xy));
    bounce=wall*(1.-smoothstep(-.046,-.014,p.w))*reach*shield*(1.-.71*mud)*(1.-.61*soot);
  }
  return mat3x3f(base,vec3f(rough,metallic,min(shade,.89)),bounce*(.085+.16*base));
}`,[rimWeather,rimParts])

function alloyWheel(material,wheel,shadeCar){
  const axis=uniform(wheel.axis.value),damage=live(wheel.damage)
  const rim=uniform(new Vector4(wheel.rim,wheel.side,wheel.face,Number(wheel.polished)))
  const vertex=rimPosition(positionGeometry,normalGeometry,axis,rim,damage)
  deform(material,vertex)
  const {state,disc}=wheel
  const point=varying(vertex[2])
  const condition=vec4(uniform(state.condition.value).x,live(state.dirt),live(state.brakeDust),damage)
  const frequency=wheel.frequency??(material.name==='wheel-alloy'?state.spokeFrequency:0)
  const spin=vec2(live(state.spokeSweep),uniform(frequency))
  let tint=materialColor.rgb
  if(material.name==='wheel-cover'){
    const blur=point.xy.length().mul(spin.x).smoothstep(.0007,.0063)
    tint=blur.mix(tint,vec3(.021,.023,.027))
    material.normalNode=blur.mix(material.normalNode,material.normalNode.sub(materialNormal.sub(normalView))).normalize()
  }
  const color=vec4(tint,materialRoughness)
  let result
  if(wheel.remote){
    result=farAlloy(point,rim.x,axis,color,materialMetalness,condition,spin)
  }else{
    const {fittings,carbonWheel,lugLayout}=material.userData
    const id=fittings?attribute('fitting','float'):0
    const {rotorSpan,caliperShade}=disc.userData
    result=rimSurface(point,rim,axis,color,materialMetalness,condition,spin,id,uniform(Number(!!carbonWheel)),
      uniform(state.witness?.value??new Vector3()),uniform(rotorSpan?.value??new Vector3()),
      uniform(caliperShade?.value??new Vector3()),uniform(lugLayout?.value??new Vector4(0,0,0,0)))
    if(rotorSpan)material.emissiveNode=materialEmissive.add(uniform(disc.emissive).mul(result[2]))
  }
  material.colorNode=result[0]
  material.roughnessNode=result[1].x
  material.metalnessNode=result[1].y
  shadeCar(material,result[1].z,1)
}

const farContact=wgslFn(`fn farContact(p:vec3f,axis:vec3f,up:vec3f,profile:vec3f,shape:vec3f,shift:vec2f,
  damage:f32,strike:vec2f,limits:vec4f,third:f32)->mat4x4f{
  let radius=max(.00001,length(p.yz));
  let vertical=up.yz/max(.0001,length(up.yz));
  let road=mat2x2f(vertical,vec2f(-vertical.y,vertical.x));
  var section=p.yz/radius;
  var radial=axis.yz;
  let facing=-section.x;
  if(shape.x>0.&&facing>limits.z&&facing<limits.x){
    let cosine=1.-shape.x/profile.x;
    var edge=vec2f(-cosine,sign(section.y)*sqrt(max(0.,1.-cosine*cosine)));
    if(facing<limits.y){edge=normalize(edge+vec2f(-limits.w,sign(section.y)*third));}
    let turn=section.x*edge.y-section.y*edge.x;
    let alignment=dot(section,edge);
    radial=mat2x2f(alignment,turn,-turn,alignment)*radial;
    section=edge;
  }
  var q=vec3f(p.x,road*(section*radius));
  let casingAngle=q.yz/radius;
  var n=vec3f(axis.x,road*radial);
  let height=(radius-profile.y)/(profile.x-profile.y);
  let gap=max(0.,radius*(1.+section.x));
  let sector=dot(q.yz,strike)/radius;
  if(damage>.24){
    let dent=dentRubber(q.yz,p.x,vec4f(strike,profile.y,1.),damage);
    if(damage>.48){q.x+=bentLip(q.yz,strike,damage).x;}
    q-=dent*vec3f(.002,.003*strike);
  }
  var blend=0.;
  if(shape.x>0.){
    blend=1.-smoothstep(shape.x,shape.x+.046,gap);
    let tread=smoothstep(0.,.95,height);
    let shoulder=smoothstep(0.,.37,height)*(1.-smoothstep(.59,1.,height));
    q+=blend*vec3f(sign(p.x)*shape.z*shoulder+shift.x*tread,vec2f(vertical.y,-vertical.x)*shift.y*tread);
    let tilt=dot(q,up)-dot(q.yz,vertical);
    q+=up*(shape.y-tilt)*blend*tread;
    let clearance=dot(q,up)+profile.x-shape.y;
    let crown=clamp(profile.x-radius,0.,.00102);
    q-=up*mix(min(clearance,0.),min(clearance,blend*(shape.x+min(crown,shape.x))),tread);
    let contact=1.-smoothstep(.75*shape.x,1.35*shape.x,gap);
    n=normalize(mix(n,-up,smoothstep(.85,.99,height)*contact));
  }
  return mat4x4f(vec4f(q,0.),vec4f(n,0.),vec4f(p.x/profile.z,height,blend,sector),vec4f(casingAngle,0.,0.));
}`,[rubber])

const farRubber=wgslFn(`fn farRubber(color:vec3f,rough:f32,p:vec4f,condition:vec3f,shoulders:vec4f,film:vec2f,
  mud:f32,damage:f32,rain:f32,grooves:vec4f,spans:vec4f,channels:vec4f,ink:vec3f,band:f32,wall:f32,
  casingAngle:vec2f,flatScar:vec3f)->vec4f{
  let tread=smoothstep(.71,.94,p.y);
  let shoulder=mix(shoulders.xz,shoulders.yw,smoothstep(-.85,.85,p.x));
  let wear=mix(condition.y,shoulder.x,tread);
  let heat=shoulder.y*wear*tread;
  var wet=condition.x;
  var dirt=mud*(1.-.7*tread)*(1.-wet*.68);
  var base=color;
  var pocket=0.;
  let width=max(fwidth(p.x),.001);
  let radial=(p.y-.5)*wall+.003;
  let pitch=max(.0001,fwidth(radial));
  if(damage>.04&&p.x>0.){
    let sector=smoothstep(.96-.78*damage,1.-.35*damage,p.w);
    let scuff=sector*smoothstep(0.,.13,p.y)*(1.-smoothstep(.61,.86,p.y))*smoothstep(.04,.51,damage);
    base=mix(base,vec3f(.057,.054,.049),.61*scuff);
  }
  if(band>0.){
    let edge=abs(radial+vec2f(band,-band));
    let cover=clamp((.0017+pitch*.5-edge)/pitch,vec2f(0.),vec2f(min(1.,.0034/pitch)));
    base=mix(base,ink,(cover.x+cover.y)*smoothstep(.85,.96,p.x));
  }
  if(channels.x>0.&&(channels.y<.5||rain>0.)){
    let gap=abs(mix(p.x,abs(p.x),channels.y)-grooves);
    let cover=clamp((spans+width*.5-gap)/width,vec4f(0.),min(vec4f(1.),2.*spans/width));
    let lastGap=abs(p.x-channels.z);
    let last=clamp((channels.w+width*.5-lastGap)/width,0.,min(1.,2.*channels.w/width));
    let depth=channels.x-max(0.,channels.x-.0016)*saturate(wear);
    let coverage=min(1.,dot(cover,vec4f(1.))+last)*tread;
    pocket=coverage*depth/channels.x;
    base*=1.-coverage*(.19+.54*smoothstep(.001,.006,depth));
    dirt*=1.+.79*pocket;
    wet*=1.+.18*pocket;
  }
  wet*=1.-tread*(1.-pocket)*dot(film,vec2f(.23,.49*p.z));
  var flatMark=0.;
  if(flatScar.z>0.){
    let scarFacing=dot(casingAngle,flatScar.xy);
    let scarPixel=clamp(fwidth(scarFacing),.001,.04);
    flatMark=flatScar.z*tread*(1.-.88*pocket)*smoothstep(.983-scarPixel,.998,scarFacing);
  }
  base*=1.-wet*.2+wear*.23;
  base*=1.+.27*flatMark;
  base*=mix(vec3f(1.),vec3f(.78,.84,1.1),heat);
  base=mix(base,vec3f(.118,.076,.04),dirt)*(1.-.56*p.z);
  let finish=rough-wet*(.23+tread*.22)+dirt*.11+heat*.095-wear*tread*.11+.14*flatMark;
  return vec4f(base,clamp(finish,.25,.95));
}`)

function farTyre(material,wheel){
  const {state,profile,sectionStep}=wheel
  const limits=new Vector4(...[.5,1.5,2.5,3].map(i=>Math.cos(i*sectionStep)))
  const damage=live(state.rimDamage)
  const vertex=farContact(positionGeometry,normalGeometry,groundAxis(wheel.ground),uniform(profile),uniform(wheel.patch),
    uniform(wheel.shift),damage,uniform(state.strikeAxis.value),uniform(limits),Math.sin(3*sectionStep))
  deform(material,vertex)
  const surface=farRubber(materialColor.rgb,materialRoughness,varying(vertex[2]),uniform(state.condition.value),
    uniform(state.shoulders.value),uniform(wheel.film),live(state.dirt),damage,uniform(state.drainage.value).x,
    uniform(wheel.grooves),uniform(wheel.spans),uniform(wheel.layout),uniform(wheel.ink),uniform(wheel.band),uniform(profile.x-profile.y),
    varying(vertex[3].xy),uniform(state.flatScar.value))
  material.colorNode=surface.rgb
  material.roughnessNode=surface.w
}

const lockSurface=wgslFn(`fn lockSurface(p:vec3f,seat:vec2f,soot:f32,sweep:f32,color:vec3f)->mat3x3f{
  let r=length(p.yz);
  let pixel=max(fwidth(r),.00003);
  let depth=p.x*seat.x-seat.y;
  let face=smoothstep(.0016,.00255,depth);
  let groove=face*(1.-smoothstep(.00257,.00297,depth))*(1.-smoothstep(.0004,.00095,abs(r-.029225)));
  let fine=face*(1.-smoothstep(.00018,.00082,pixel));
  let tool=fine*(.053*sin(r*7610.)+.042*sin(r*4180.));
  let edge=clamp(pixel*.5,.00003,.0008);
  let mark=length(p.yz-vec2f(.0261,0.));
  let stamp=face*(1.-smoothstep(.00118-edge,.00118+edge,mark))*(1.-smoothstep(.0008,.002,pixel))*(1.-smoothstep(.006,.082,sweep));
  let oxide=soot*(.072+.42*groove+.23*(1.-face));
  let base=mix(color*(1.+tool),vec3f(.96,.74,.24),stamp);
  let finish=mix(base,vec3f(.021,.018,.016),oxide)*(1.-.55*groove);
  return mat3x3f(finish,vec3f(.23*oxide+.115*groove-.43*tool+.17*stamp,(1.-stamp)*(1.-oxide),0.),vec3f(0.));
}`)

function hubLock(material,{state,seat}){
  const lock=lockSurface(positionGeometry,uniform(seat),live(state.brakeDust),live(state.spokeSweep),materialColor.rgb)
  material.colorNode=lock[0]
  material.roughnessNode=materialRoughness.add(lock[1].x)
  material.metalnessNode=materialMetalness.mul(lock[1].y)
}

const bellSurface=wgslFn(`fn bellSurface(p:vec3f,seat:vec4f,pitch:f32,sweep:f32)->vec3f{
  let r=length(p.yz);
  let height=p.x*seat.z-seat.w;
  let lip=seat.x-r;
  let span=max(length(fwidth(p.yz)),sweep*r);
  let hardware=1.-smoothstep(.0047,.009,abs(r-seat.y));
  var shade=0.;
  if(hardware>0.){
    let angle=round(atan2(p.z,p.y)/pitch)*pitch;
    let offset=length(p.yz-seat.y*vec2f(cos(angle),sin(angle)));
    let pin=1.-smoothstep(.0048,.0082,offset);
    let reach=r-seat.y;
    let track=2.*sqrt(max(0.,.0065*.0065-reach*reach))/(seat.y*pitch);
    shade=mix(pin,track,smoothstep(.004,.73*seat.y*pitch,span))*(1.-smoothstep(.0004,.0015,height));
  }
  let edge=1.-smoothstep(.012,.023,lip);
  let fine=1.-smoothstep(.00022,.0012,fwidth(r));
  let tooling=fine*edge*sin(4510.*r)*(1.-smoothstep(.0004,.001,height));
  let rough=.26*shade-.073*edge+.035*tooling+.16*hardware*smoothstep(.002,.017,span);
  let reach=1.-smoothstep(0.,.024,length(max(vec2f(0.),vec2f(lip,height))));
  return vec3f((1.+.104*tooling)*(1.-.62*shade),rough,reach*(1.-.72*shade));
}`)

function brakeBell(material,{disc,seat,pitch}){
  const bell=bellSurface(positionGeometry,uniform(seat),uniform(pitch),live(disc.userData.spokeSweep))
  material.colorNode=materialColor.rgb.mul(bell.x)
  material.roughnessNode=materialRoughness.add(bell.y)
  material.emissiveNode=materialEmissive.add(uniform(disc.emissive).mul(bell.z).mul(material.colorNode.mul(.19).add(.015)))
}

// The disc rotates with the spokes and the caliper stays fixed. Use the same
// angular exposure for both while offsetting only the stationary casting.
const spokeShadow=wgsl(`
fn spokeShadow(r:f32,angle:f32,fork:vec4f,blur:f32)->f32{
  if(fork.x<=0.||r<=.06){return 0.;}
  let pitch=r*fork.x;
  let offset=r*(angle-fork.x*round(angle/fork.x));
  let spread=r*asin(saturate(fork.y-fork.z/r));
  let arm=1.-smoothstep(.003,.021,abs(abs(offset)-spread));
  return mix(arm,saturate((.024+min(.024,2.*spread))/pitch),smoothstep(.002,pitch,blur));
}`)

const caliperSurface=wgslFn(`fn caliperSurface(p:vec3f,n:vec3f,rotor:vec3f,casting:vec4f,fork:vec4f,sweep:f32,
  dust:f32,water:f32,glow:vec3f,color:vec3f,rough:f32,metal:f32)->mat4x4f{
  let radius=length(p.yz);
  let axial=p.x-rotor.y;
  let shoulder=abs(axial)-rotor.z;
  let proximity=1.-smoothstep(.002,.042,length(max(vec2f(0.),vec2f(radius-rotor.x,shoulder))));
  let toward=vec3f(-axial,p.yz*(min(1.,rotor.x*.84/max(radius,.001))-1.));
  let facing=max(0.,dot(n,toward)/max(.00001,length(toward)));
  let occlusion=proximity*(.17+.57*facing);
  let pixel=length(fwidth(p));
  var cell=fract(floor(p*890.)*vec3f(.1031,.103,.0973));
  cell+=vec3f(dot(cell,cell.yzx+33.33));
  let grain=(fract((cell.x+cell.y)*cell.z)-.5)*(1.-smoothstep(.00045,.0026,pixel));
  let housing=abs(p.yz)*(.205/rotor.x);
  let face=smoothstep(.012,.032,shoulder)*smoothstep(.28,.93,abs(n.x));
  let ridge=length(housing);
  let cove=1.-smoothstep(.001,.008,abs(ridge-.151));
  let edge=smoothstep(.18,.215,ridge);
  let enamel=face*(1.-smoothstep(.088,.12,housing.x));
  let bolt=length(housing-vec2f(casting.w,.163));
  var crevice=0.;
  if(casting.w>0.&&shoulder>.028){
    crevice=1.-smoothstep(.0056,.0102,bolt);
    if(casting.x>0.){
      let count=casting.x-1.;
      let pitch=2.*casting.y/max(1.,count);
      let level=clamp(pitch*(floor(housing.x/pitch+.5*count+.5)-.5*count),0.,.5*count*pitch);
      let gap=length(housing-vec2f(level,.179-2.3*level*level))/casting.z;
      let seal=1.-smoothstep(.014,.129,abs(gap-.83));
      let root=1.-smoothstep(0.,.19,abs(gap-.96));
      crevice=max(crevice,.75*seal+.43*root);
    }
    crevice*=smoothstep(.028,.033,shoulder)*(1.-smoothstep(.035,.0375,shoulder))*(1.-.73*smoothstep(.0014,.006,pixel));
  }
  let wet=water*(1.-smoothstep(0.,.46,glow.r));
  let soot=dust*clamp((.18+.25*proximity+.46*crevice+.24*facing)*(1.+.32*grain),0.,.88);
  let bridge=select(0.,face,casting.w>0.&&casting.x==0.);
  let ledge=smoothstep(.147,.16,ridge)*(1.-smoothstep(.19,.201,ridge));
  let fillet=1.-smoothstep(.003,.014,abs(housing.x-.078));
  let socket=1.-smoothstep(.005,.018,bolt);
  let web=bridge*(1.-smoothstep(.034,.04,shoulder))*(.2*ledge+.21*fillet+.23*socket);
  let shadow=spokeShadow(radius,atan2(p.z,p.y)-fork.w,fork,max(pixel,radius*sweep));
  let recess=.18*edge+.24*cove*enamel+.16*(1.-face)+web;
  let base=color*(1.-.38*shadow*face)*(1.-occlusion)*(1.-.54*crevice)*(1.-recess)*(1.+.14*grain);
  let finish=mix(base,mix(vec3f(.026,.022,.018),vec3f(.012,.011,.01),wet),soot);
  let metallic=mix(metal,.36,.72*face)*(1.-soot);
  let coating=clamp(rough+.105*grain+.25*occlusion+.24*crevice+.41*soot-.11*wet+.08*recess-.037*enamel,.16,.92);
  let camber=vec3f(0.,.15*p.y/rotor.x,sign(p.z)*(ridge-.176)*4.6);
  let relief=enamel*camber+.041*grain*(fract(cell)-.5);
  let emission=glow*proximity*(.018+.29*facing)*(.34+.66*finish);
  return mat4x4f(vec4f(finish,coating),vec4f(emission,metallic),vec4f(relief,0.),vec4f(0.));
}`,[spokeShadow])

function brakeCaliper(material,{disc,span,layout}){
  const {spokeSweep,brakeDust,rubberCondition}=disc.userData
  const fork=uniform(material.userData.forkShade?.value??new Vector4(0,0,0,0))
  const result=caliperSurface(positionGeometry,normalGeometry,uniform(span),uniform(layout),fork,live(spokeSweep),
    live(brakeDust),uniform(rubberCondition.value).x,uniform(disc.emissive),materialColor.rgb,materialRoughness,materialMetalness)
  material.colorNode=result[0].rgb
  material.roughnessNode=result[0].w
  material.emissiveNode=materialEmissive.add(result[1].rgb)
  material.metalnessNode=result[1].w
  const slope=cameraViewMatrix.mul(vec4(modelNormalMatrix.mul(result[2].xyz),0)).xyz
  material.normalNode=materialNormal.add(slope).sub(materialNormal.mul(materialNormal.dot(slope))).normalize()
}

const rotorSurface=wgslFn(`fn rotorSurface(p:vec3f,color:vec3f,rough:f32,emission:vec3f,band:vec4f,caliper:vec3f,
  heat:vec2f,water:f32,sweep:f32,cut:f32,drill:vec4f,vent:vec4f,center:f32,fork:vec4f)->mat3x3f{
  let radius=length(p.yz);
  let width=max(fwidth(radius),.00001);
  let span=length(fwidth(p.yz));
  let blur=max(span,sweep*radius);
  let lateral=p.x-center;
  let ventPixels=length(vec2f(span,fwidth(lateral)));
  let friction=smoothstep(band.x,band.x+.013,radius)*(1.-smoothstep(band.y-.004,band.y,radius));
  let angle=atan2(p.z,p.y);
  let coarse=1.-smoothstep(.00063,.0023,width);
  let fine=1.-smoothstep(.00029,.00124,width);
  let phase=radius*1420.+.83*sin(radius*273.);
  let focus=1.-smoothstep(.0008,.004,width);
  let broad=sin(radius*388.+.65*cos(radius*177.))*(1.-smoothstep(.003,.009,width));
  let rings=.093*sin(radius*610.)+.065*sin(radius*960.)*(1.-smoothstep(.0021,.0053,width));
  let scratches=.18*sin(radius*2060.)*coarse+.074*cos(radius*3870.)*fine;
  let polish=((rings+scratches)*(1.-smoothstep(.0025,.006,width))+.075*sin(phase)*focus+.082*broad)*band.z;
  let grain=(fract(52.982*fract(dot(floor(p.yz*890.),vec2f(.06711,.005837))))-.5)*band.w*(1.-smoothstep(.00044,.0032,blur));
  let wear=sin(260.*radius+.08*sin(30.*p.y)*(1.-smoothstep(.08,.52,sweep)));
  let projection=dot(p.yz,caliper.xy)/band.y;
  let across=abs(dot(p.yz,vec2f(-caliper.y,caliper.x)))/band.y;
  let mask=(1.-smoothstep(caliper.z-.08,caliper.z+.13,across))*smoothstep(.48,.73,projection+.27*across);
  let shade=spokeShadow(radius,angle,fork,blur);
  var base=color*mix(.42,.89+.086*wear+polish+.62*grain,friction)*(1.-.71*mask)*(1.-.27*shade);
  let streak=sin(angle*302.+radius*58.)*(1.-smoothstep(.0008,.014,blur));
  let cutBlur=smoothstep(.0028,.032,blur);
  var cavity=smoothstep(0.,.96,cut)*friction*(1.-.91*cutBlur);
  if(drill.y>0.&&cutBlur>0.){
    let row=clamp(round((drill.x-radius)/drill.y),0.,3.);
    let ring=drill.x-row*drill.y;
    let reach=max(drill.z,.58*width);
    let y=(radius-ring)/reach;
    let chord=2.*drill.z*sqrt(max(0.,1.-y*y));
    cavity+=cutBlur*friction*chord*drill.w/ring*(drill.z/reach)*.77;
  }
  let film=water*friction*(1.-mask)*(1.-cavity)*saturate(.89+.15*wear-.23*polish+.14*streak);
  base*=1.-film*(.16+.18*band.w);
  base*=mix(vec3f(1.),vec3f(.11,.094,.081),cavity);
  if(vent.x>0.&&radius>band.y-.00025&&abs(lateral)<.5*vent.z*vent.y){
    let pitch=6.2831853/vent.x;
    let halfRows=.5*(vent.y-1.);
    let row=clamp(floor(lateral/vent.z+.5),-halfRows,halfRows);
    let cell=vec2f((fract(angle/pitch+row*.5)-.5)*pitch*band.y,lateral-row*vent.z);
    let bore=length(cell)/vent.w;
    let detail=1.-smoothstep(.43,1.41,max(ventPixels,blur)/vent.w);
    let bevel=.49*(1.-smoothstep(0.,.17,abs(bore-1.08)));
    base*=mix(.76,.12+.88*smoothstep(.66,1.05,bore)+bevel,detail);
  }
  let surface=rough+.19*mask-friction*(.156+.054*broad+.072*wear+polish*.26+grain*.24)+.32*cavity;
  let finish=mix(clamp(surface,.19,.82),.125-.026*streak,film);
  let slope=(.046*cos(phase)+.022*coarse*cos(radius*2060.))*band.z*(1.-.6*film);
  var glow=emission;
  if(emission.r>0.){
    let t=(radius-band.x)/(band.y-band.x);
    let hot=smoothstep(.04,.66,t)*(1.-smoothstep(.76,1.,t));
    let ripple=.56*sin(angle*11.-t*2.1)*(1.-smoothstep(.04,.36,sweep));
    let sector=(sin(angle*7.+t*1.6)+ripple)*(1.-heat.y)*(.094+.156*heat.x);
    let intensity=.26+.79*hot+.086*wear+.08*grain+.071*sin(24.*t+.34*wear);
    let local=clamp(intensity+hot*(sector+heat.x*(.19+.26*mask)),0.,1.62);
    glow*=friction*vec3f(local,local*local,local*local*local)*(1.-.74*cavity);
  }
  return mat3x3f(base,glow,vec3f(finish,p.yz/max(.001,radius)*friction*focus*slope));
}`,[spokeShadow])

const boreDepth=wgslFn(`fn boreDepth(x:f32,cut:vec4f)->f32{
  var offset=cut.y-x*cut.x;
  if(cut.w<0.){offset=min(offset,-cut.w-offset);}
  if(cut.w>0.){return saturate(min(offset,cut.w-offset)/cut.z);}
  return select(saturate(offset/cut.z),0.,offset>1.01*cut.z);
}`)

// Average the changing bevel of a drilled or slotted rotor towards the
// friction plane once a bore has crossed the pixel during this exposure.
const rotatingDiscNormal=wgslFn(`fn rotatingDiscNormal(n:vec3f,axis:vec3f,point:vec2f,band:vec2f,cut:f32,sweep:f32)->vec3f{
  let radius=length(point);
  let span=max(length(fwidth(point)),radius*sweep);
  let blur=smoothstep(.0028,.032,span);
  let track=smoothstep(band.x,band.x+.013,radius)*(1.-smoothstep(band.y-.004,band.y,radius));
  let facing=dot(n,axis);
  let bevel=cut>.0001&&cut<.9999;
  let coverage=select(0.,blur*track,bevel||abs(facing)>.001);
  return normalize(mix(n,select(-axis,axis,facing>=0.),coverage));
}`)

function brakeDisc(material,{state,band,vents}){
  const cut=state.cavity?varying(boreDepth(positionGeometry.x,uniform(state.cavity.value))):0
  const vent=vents?new Vector4(vents.columns,vents.rows,vents.spacing,vents.opening):new Vector4(0,0,0,0)
  const span=uniform(band),sweep=live(state.spokeSweep)
  const disc=rotorSurface(positionGeometry,materialColor.rgb,materialRoughness,materialEmissive,span,
    uniform(state.caliperShade.value),uniform(state.heating.value),live(state.rotorFilm),sweep,cut,
    uniform(state.drillLayout?.value??new Vector4(0,0,0,0)),uniform(vent),uniform(vents?.center??0),
    uniform(state.forkShade?.value??new Vector4(0,0,0,0)))
  material.colorNode=disc[0]
  material.emissiveNode=disc[1]
  material.roughnessNode=disc[2].x
  const slope=cameraViewMatrix.mul(vec4(modelNormalMatrix.mul(vec3(0,disc[2].yz)),0)).xyz
  let face=materialNormal
  if(state.cavity){
    const axis=cameraViewMatrix.mul(vec4(modelNormalMatrix.mul(vec3(1,0,0)),0)).xyz.normalize()
    face=rotatingDiscNormal(face,axis,positionGeometry.yz,span.xy,cut,sweep)
  }
  material.normalNode=face.add(slope).sub(face.mul(face.dot(slope))).normalize()
}

const farDisc=wgslFn(`fn farDisc(p:vec2f,band:vec2f)->vec3f{
  let r=length(p);
  let width=max(.0002,fwidth(r));
  let edge=max(.005,width);
  let track=smoothstep(.47*band.x-edge,.47*band.x+edge,r)*(1.-smoothstep(band.x-edge,band.x+edge,r));
  let rings=sin(260.*r)*(1.-smoothstep(.004,.016,width))*band.y;
  return vec3f(mix(.47,.89+.096*rings,track),track*(.106+.047*rings),track*(.92+.073*rings));
}`)

function farBrake(material,wheel){
  const track=farDisc(positionGeometry.yz,uniform(wheel.layout))
  material.colorNode=materialColor.rgb.mul(track.x)
  material.roughnessNode=materialRoughness.sub(track.y).clamp(.13,.82)
  material.emissiveNode=materialEmissive.mul(track.z)
}
