import * as T from 'three'
import {clamp} from './catalog.js'
import {abrasiveContact,brakeSteam,coveredSection,damagedFlow,deckPlanes,gravelContact,kerbContact,paverContact,rainfallWind,releaseWater,sampleKerb,sampleSpray,unpaved,wakeSpread,waterFlux,wheelspin} from './weather-cover.js'
import {lampPower,plankContact,scrapeContact} from './scrape.js'
import {headLamps,tailLamps} from './reflection-hulls.js'

function dynamic(geometry,name,size,count){
  const buffer=new T.BufferAttribute(new Float32Array(count*size),size)
  geometry.setAttribute(name,buffer.setUsage(T.DynamicDrawUsage))
  return buffer
}

function upload(buffer,cursor,written,capacity){
  const elements=buffer.array.length/capacity
  const count=Math.min(written,capacity),start=(cursor-count+capacity)%capacity
  const first=Math.min(count,capacity-start)
  if(count===capacity||buffer.updateRanges.length>=4){
    buffer.clearUpdateRanges()
    buffer.addUpdateRange(0,buffer.array.length)
  }else{
    buffer.addUpdateRange(start*elements,first*elements)
    if(first<count)buffer.addUpdateRange(0,(count-first)*elements)
  }
  buffer.needsUpdate=true
}

function roadContact(path){
  const edges=path.points.map(point=>{
    const width=point.width??path.track.width
    return [-width,width].map(side=>({x:point.x+side*point.rx,y:point.y-side*point.bank,z:point.z+side*point.rz}))
  })
  function sample(east,south,start,middle,end){
    const alongX=middle.x-start.x,alongZ=middle.z-start.z,crossX=end.x-start.x,crossZ=end.z-start.z
    const area=alongX*crossZ-alongZ*crossX
    if(Math.abs(area)<0.0001)return
    const offsetX=east-start.x,offsetZ=south-start.z
    const along=(offsetX*crossZ-offsetZ*crossX)/area
    const across=(offsetZ*alongX-offsetX*alongZ)/area
    if(along>=-0.001&&across>=-0.001&&along+across<=1.001)return start.y+(middle.y-start.y)*along+(end.y-start.y)*across+0.009
  }
  return (index,east,south,fallback)=>{
    for(let search=0;search<=4;search++){
      const shift=search%2?(search+1)/2:-search/2
      const segment=((index+shift)%edges.length+edges.length)%edges.length
      const front=edges[segment],rear=edges[(segment+1)%edges.length]
      const height=sample(east,south,front[0],front[1],rear[0])??sample(east,south,front[1],rear[1],rear[0])
      if(height!==undefined)return height
    }
    return fallback
  }
}

function tread(){
  const pixels=new Uint8Array(64*128*4)
  for(let row=0;row<128;row++)for(let column=0;column<64;column++){
    const across=column/63,edge=clamp((0.5-Math.abs(across-0.5))*12)
    const groove=Math.min(Math.abs(across-0.225),Math.abs(across-0.415),Math.abs(across-0.59),Math.abs(across-0.785))
    const shoulder=clamp((Math.abs(across-0.5)-0.19)*11)
    const sipe=clamp(Math.abs(Math.sin((row+shoulder**2*6.2)*Math.PI/8))*3)
    const rib=clamp(groove*32,0.26,1)*(1-shoulder*(1-sipe)*0.54)
    const grain=0.62+Math.random()*0.38
    pixels.set([255*rib,255,255,255*edge*grain*(0.89+0.11*Math.sin(column*7.8))],4*(row*64+column))
  }
  const texture=new T.DataTexture(pixels,64,128)
  texture.wrapT=T.RepeatWrapping;texture.generateMipmaps=true
  texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter
  texture.needsUpdate=true
  return texture
}

function rubber(scene,capacity){
  const geometry=new T.BufferGeometry(),count=capacity*4
  const position=dynamic(geometry,'position',3,count),uv=dynamic(geometry,'uv',2,count)
  const marks=dynamic(geometry,'treadMark',4,count)
  const residue=dynamic(geometry,'treadDirt',1,count)
  const flat=dynamic(geometry,'treadFlat',2,count)
  const clock={value:0},lifetime={value:25}
  const triangles=[]
  for(let offset=0;offset<count;offset+=4)triangles.push(offset,offset+1,offset+2,offset+2,offset+1,offset+3)
  geometry.setIndex(triangles);geometry.setDrawRange(0,0)
  const map=tread()
  const material=new T.MeshBasicMaterial({color:0x242320,map,transparent:true,depthWrite:false,
    side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
  material.forceSinglePass=true
  material.onBeforeCompile=shader=>{
    shader.uniforms.treadClock=clock;shader.uniforms.treadLife=lifetime
    shader.vertexShader='attribute vec4 treadMark; attribute float treadDirt; attribute vec2 treadFlat; varying vec2 spot; varying float deposit; uniform float treadClock,treadLife; varying vec2 tread;\n'+shader.vertexShader.replace('#include <color_vertex>',`#include <color_vertex>
      deposit=treadDirt;
      spot=treadFlat;
      tread=vec2(treadMark.y*clamp(2.6*(1.0-(treadClock-treadMark.x)/(treadLife*max(.1,treadMark.w))),0.0,1.0),treadMark.z);`)
    shader.fragmentShader='varying vec2 spot; varying float deposit; varying vec2 tread;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      vec4 impression=texture2D(map,vMapUv);
      float flatten=spot.y*mix(pow(.5+.5*cos(spot.x),6.),.22558594,smoothstep(.81,3.14,fwidth(spot.x)));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.19,.108,.047),deposit);
      diffuseColor.a*=min(1.,tread.x*impression.a*(1.+.29*flatten))*mix(1.,impression.r,tread.y*(1.-.84*flatten));`)
  }
  const mesh=new T.Mesh(geometry,material)
  mesh.visible=false;mesh.frustumCulled=false;mesh.renderOrder=1;scene.add(mesh)
  let cursor=0,used=0,written=0,last=0
  function mark(previous,next,time){
    const offset=cursor*4
    for(let corner=0;corner<4;corner++){
      const sample=corner<2?previous:next
      const shoulder=corner%2?1-2*Math.max(0,sample.trim):-1-2*Math.min(0,sample.trim)
      position.setXYZ(offset+corner,sample.x+sample.dx*shoulder,sample.y+sample.dy*shoulder,sample.z+sample.dz*shoulder)
      uv.setXY(offset+corner,(shoulder+1)*.5,sample.run)
      const pressure=1+shoulder*sample.pressureBias
      const grooves=clamp(sample.grooves+shoulder*sample.grooveBias)
      marks.setXYZW(offset+corner,time,clamp(sample.intensity*pressure),grooves,sample.persistence)
      residue.setX(offset+corner,sample.dirt)
      flat.setXY(offset+corner,sample.phase,sample.flat)
    }
    used=Math.min(used+1,capacity);cursor=(cursor+1)%capacity;written++;last=time
  }
  function update(time,life){
    if(!used)return
    clock.value=time;lifetime.value=life
    if(written){
      mesh.visible=true;geometry.setDrawRange(0,used*6)
      for(const buffer of [position,uv,marks,residue,flat])upload(buffer,cursor,written,capacity)
      written=0
    }
    if(time-last>life)reset()
  }
  function reset(){mesh.visible=false;cursor=0;used=0;written=0;geometry.setDrawRange(0,0)}
  function dispose(){mesh.removeFromParent();geometry.dispose();material.dispose();map.dispose()}
  return {mark,update,reset,dispose}
}

const vehicleMask=`
  uniform vec4 vehicles[6];
  uniform vec3 carSize;
  uniform vec4 roofline[17];
  uniform vec4 endCompression[6];
  uniform vec4 openFront;
  uniform vec4 openRear;
  uniform vec4 roadPlane[6];
  uniform vec4 suspension[6];
  uniform vec3 wheelState[24];
  uniform int carCount;
  #ifdef WET_SPRAY
    uniform vec4 rotorLight[24];
    uniform vec4 rotorGain[6];
    uniform vec2 brakeGlow[6];
    uniform vec4 lampShape[18];
    uniform vec3 lampHeight[6];
    uniform vec4 headlights[12];
    uniform vec4 beamShape[6];
    uniform vec4 beamAxis[6];
    uniform vec4 headTilt[6];
    uniform vec4 tailTilt[6];
  #endif
  float openWheel(int index,float across,float behind,float height){
    bool front=behind<0.;
    vec4 axle=front?openFront:openRear;
    int corner=(front?0:2)+(across<0.?0:1);
    vec3 state=wheelState[4*index+corner];
    vec2 hub=vec2(across+(across<0.?axle.y:-axle.y),behind+(front?axle.x:-axle.x));
    float lateral=dot(hub,state.xy);
    float depth=dot(hub,vec2(-state.y,state.x));
    float radial=length(vec2(depth,height-state.z))-axle.z;
    return max(abs(lateral)-axle.w,radial);
  }
  float singleSeater(vec2 local,float behind,float height){
    vec4 axle=behind<0.?openFront:openRear;
    float nose=smoothstep(.16,.94,-behind/carSize.y);
    float spine=max(local.x-mix(.28,.12,nose),height-carSize.z*mix(.71,.23,nose));
    float pods=max(local.x-carSize.x*.79,max(local.y-axle.x*.65,height-carSize.z*.49));
    float cockpit=max(local.x-.19,max(local.y-axle.x*.35,height-carSize.z*.94));
    float width=behind<0.?carSize.x:carSize.x*.58;
    float altitude=behind<0.?.16:carSize.z*.84;
    float wing=max(max(local.x-width,abs(height-altitude)-.082),carSize.y-local.y-.48);
    float body=min(min(spine,pods),min(cockpit,wing));
    return max(local.y-carSize.y,body);
  }
  vec3 chassisPoint(int index,vec3 point){
    vec4 pose=suspension[index];
    vec2 profile=mat2(pose.x,-pose.y,pose.y,pose.x)*vec2(point.y-roadPlane[index].w,point.z);
    vec2 crossSection=mat2(pose.z,-pose.w,pose.w,pose.z)*vec2(point.x,profile.x);
    return vec3(crossSection,profile.y);
  }
  float bodyShell(int index,vec3 chassis){
    vec4 crush=endCompression[index];
    vec2 face=chassis.z<0.?crush.xy:crush.zw;
    float shift=mix(face.x,face.y,smoothstep(-.5,.5,chassis.x/carSize.x));
    float correction=shift*smoothstep(.66,1.,abs(chassis.z)/carSize.y)*(1.-smoothstep(.36,.69,chassis.y/carSize.z));
    float station=chassis.z+sign(chassis.z)*correction;
    float depth=abs(station)-carSize.y;
    if(depth>.06)return depth;
    float phase=clamp(8.+8.*station/carSize.y,0.,16.);
    int section=min(15,int(phase));
    vec4 shape=mix(roofline[section],roofline[section+1],phase-float(section));
    float edge=smoothstep(shape.z,shape.w,abs(chassis.x));
    float roof=mix(shape.x,shape.y,edge);
    return max(max(abs(chassis.x)-shape.w,depth),chassis.y-roof);
  }
  #ifdef WET_SPRAY
    vec3 beamPoint(int index,vec3 world){
      vec4 vehicle=vehicles[index];
      vec2 delta=world.xz-vehicle.xy;
      float height=world.y-dot(roadPlane[index].xyz,vec3(delta,1.));
      return chassisPoint(index,vec3(dot(delta,vehicle.zw),height,dot(delta,vec2(-vehicle.w,vehicle.z))));
    }
    float boxShadow(vec3 origin,vec3 reciprocal,vec3 extent){
      vec3 start=(-extent-origin)*reciprocal,finish=(extent-origin)*reciprocal;
      vec3 nearSide=min(start,finish),farSide=max(start,finish);
      return min(1.,min(min(farSide.x,farSide.y),farSide.z))-max(0.,max(max(nearSide.x,nearSide.y),nearSide.z));
    }
    float beamVisibility(int emitter,vec3 lamp,vec3 point,float gap){
      if(carCount<=1||gap<.46)return 1.;
      vec4 axis=vehicles[emitter];
      vec2 offset=axis.zw*lamp.x+vec2(-axis.w,axis.z)*lamp.z;
      vec3 start=vec3(axis.x+offset.x,lamp.y+dot(roadPlane[emitter].xyz,vec3(offset,1.)),axis.y+offset.y);
      float shade=0.;
      for(int index=0;index<6;index++){
        if(index>=carCount)break;
        if(index==emitter)continue;
        vec2 relative=vehicles[index].xy-point.xz;
        float reach=gap*1.16+carSize.y+.68;
        if(dot(relative,relative)>reach*reach)continue;
        vec3 local=beamPoint(index,start),delta=beamPoint(index,point)-local;
        vec3 reciprocal=mix(vec3(-1.),vec3(1.),step(vec3(0.),delta))/max(abs(delta),vec3(.00001));
        vec3 extent=carSize.xzy;
        vec3 floorSize=extent*(openFront.x>0.?vec3(.72,.19,.58):vec3(.96,.215,.90));
        float lower=boxShadow(local-vec3(0.,floorSize.y+.07,0.),reciprocal,floorSize);
        vec3 roofSize=extent*(openFront.x>0.?vec3(.18,.22,.21):vec3(.72,.215,.405));
        float upper=boxShadow(local-vec3(0.,extent.y*.688,0.),reciprocal,roofSize);
        shade=max(shade,max(lower,upper)*gap);
      }
      return 1.-smoothstep(0.,.28,shade);
    }
  #endif
  float vehicleExposure(vec3 point,bool lit,bool drop,out vec2 glow){
    glow=vec2(0.);
    float visibility=1.;
    for(int index=0;index<6;index++){
      if(index>=carCount)break;
      vec4 vehicle=vehicles[index];
      vec2 relative=point.xz-vehicle.xy;
      float distanceSq=dot(relative,relative);
      bool closeToCar=distanceSq<dot(carSize.xy,carSize.xy)+1.;
      #ifdef WET_SPRAY
        if(!closeToCar&&(!lit||distanceSq>124.))continue;
      #else
        if(!closeToCar)continue;
      #endif
      float behind=dot(relative,vec2(-vehicle.w,vehicle.z));
      float across=dot(relative,vehicle.zw);
      float height=point.y-dot(roadPlane[index].xyz,vec3(relative,1.));
      if(closeToCar){
        vec3 chassis=chassisPoint(index,vec3(across,height,behind));
        float clearance;
        if(openFront.x>0.)clearance=min(singleSeater(abs(chassis.xz),chassis.z,chassis.y),openWheel(index,across,behind,height));
        else clearance=bodyShell(index,chassis);
        if(clearance<=-.09)return 0.;
        visibility*=smoothstep(-.09,.06,clearance);
      }
      #ifdef WET_SPRAY
        if(!lit)continue;
        if(closeToCar&&height<1.24){
          int corner=(behind<0.?0:2)+(across<0.?0:1);
          float heat=rotorGain[index][corner];
          if(heat>0.){
            vec4 hub=rotorLight[4*index+corner];
            vec3 gap=vec3(across,height,behind)-hub.xyz;
            vec2 axis=wheelState[4*index+corner].xy*sign(hub.x);
            float facing=dot(axis,gap.xz);
            float radial=length(vec2(gap.y,dot(gap.xz,vec2(-axis.y,axis.x))))-hub.w;
            float distanceToDisc=length(vec2(facing,max(0.,radial)));
            glow.x+=heat*smoothstep(.01,.15,facing)*(1.-smoothstep(.13,.63,distanceToDisc));
          }
        }
        bool rear=behind>0.&&distanceSq<56.&&max(brakeGlow[index].x,brakeGlow[index].y)>0.;
        bool front=behind<0.&&max(beamShape[index].z,beamShape[index].w)>0.;
        if(!front&&!rear)continue;
        float scatter=1.;
        if(drop){
          vec3 incoming=vec3(relative.x,height-.45*carSize.z,relative.y);
          vec3 outgoing=cameraPosition-point;
          float facing=dot(incoming,outgoing)/max(.001,length(incoming)*length(outgoing));
          scatter=.54+1.32*smoothstep(.26,.98,facing);
        }
        if(rear){
          float reflected=0.;
          vec4 axis=beamAxis[index];
          for(int slot=0;slot<3;slot++){
            vec4 lamp=lampShape[3*index+slot];
            float gap=behind-lamp.z;
            if(lamp.w<=0.||gap<=0.||gap>=4.)continue;
            vec2 source=vec2(lamp.w,lampHeight[index][slot]);
            vec2 delta=vec2(across,height)-lamp.xy-axis.xy*gap;
            delta=mat2(axis.z,-axis.w,axis.w,axis.z)*delta;
            if(slot!=1)delta-=(slot==0?tailTilt[index].xy:tailTilt[index].zw)*gap;
            vec2 offset=max(abs(delta)-source,vec2(0.))/(vec2(.26,.28)+gap*vec2(.42,.25));
            float beam=1.-smoothstep(.06,1.,dot(offset,offset));
            if(beam>0.)beam*=beamVisibility(index,lamp.xyz,point,gap);
            float localX=clamp(across,lamp.x-lamp.w,lamp.x+lamp.w);
            float power=mix(brakeGlow[index].x,brakeGlow[index].y,smoothstep(-.12,.12,localX));
            reflected=max(reflected,power*beam*(1.-smoothstep(2.,4.,gap))/(1.+gap*gap*.72));
          }
          glow.x+=reflected*scatter;
        }else{
          vec4 axis=beamAxis[index];
          for(int side=0;side<2;side++){
            vec4 lamp=headlights[2*index+side];
            float gap=lamp.z-behind;
            if(lamp.w<=0.||gap<=0.||gap>=8.)continue;
            vec2 source=vec2(lamp.w,beamShape[index][side]);
            vec2 delta=vec2(across,height)-lamp.xy+axis.xy*gap;
            delta=mat2(axis.z,-axis.w,axis.w,axis.z)*delta;
            delta-=(side==0?headTilt[index].xy:headTilt[index].zw)*gap;
            delta.y+=.025*gap;
            vec2 offset=max(abs(delta)-source,vec2(0.))/(vec2(.21,.17)+gap*vec2(.32,.15));
            float beam=1.-smoothstep(.08,1.,dot(offset,offset));
            if(beam>0.)beam*=beamVisibility(index,lamp.xyz,point,gap);
            glow.y+=beamShape[index][2+side]*beam*scatter*(1.-smoothstep(4.5,8.,gap))/(1.+gap*gap*.19);
          }
        }
      #endif
    }
    return visibility;
  }
  float vehicleExposure(vec3 point){
    vec2 unused;
    return vehicleExposure(point,false,false,unused);
  }`

const portalMask=`
  uniform vec4 entrance,exitPlane;
  float portalDistance(vec2 point){
    if(dot(entrance.zw,entrance.zw)<.5)return 100.;
    float intoCover=dot(point-entrance.xy,entrance.zw);
    float outOfCover=dot(point-exitPlane.xy,exitPlane.zw);
    return max(-intoCover,outOfCover);
  }
  float rainExposure(vec2 point){
    return smoothstep(-.85,.85,portalDistance(point));
  }`

const frustumMask=`
  bool outsideView(vec3 eye,float extent){
    vec4 projected=projectionMatrix*vec4(eye,1.);
    vec2 limit=vec2(projected.w)+extent*abs(vec2(projectionMatrix[0][0],projectionMatrix[1][1]));
    return any(greaterThan(abs(projected.xy),limit));
  }`

const sprayVertex=`
  ${vehicleMask}
  ${frustumMask}
  ${portalMask}
  uniform vec3 sunlight,ambientSpray;
  uniform vec3 cameraSpeed,angularVelocity;
  attribute vec3 origin;
  attribute vec4 speed;
  attribute vec4 timing;
  attribute vec4 tint;
  attribute float radiant;
  attribute vec3 surface;
  uniform float clock;
  varying vec4 shade;
  varying vec2 local;
  varying float solid;
  varying vec2 eddy;
  varying float floorFade;
  varying float burst;
  void main(){
    float age=max(0.0,clock-timing.x);
    float life=age/timing.y;
    burst=0.;
    if(life>=1.){
      if(surface.z>=0.||age>=timing.y-surface.z){gl_Position=vec4(2.,2.,2.,1.);return;}
      burst=max(.001,(age-timing.y)/-surface.z);
      age=timing.y;life=burst;
    }
    float size=abs(timing.z);
    solid=step(size,0.05);
    float travel=mix(age*(1.0-0.41*life),age,solid);
    vec3 center=origin+speed.xyz*travel;
    float wind=.16+.84*smoothstep(-4.,4.,portalDistance(center.xz));
    center.xz+=vec2(${rainfallWind.east},${rainfallWind.south})*age*life*(1.-solid)*.67*wind;
    center.y-=4.905*age*age*solid;
    vec3 velocity=speed.xyz-vec3(0.,9.81*age,0.);
    if(burst>0.){
      float elapsed=-burst*surface.z;
      vec2 drift=velocity.xz*.08;
      center.xz+=drift*elapsed;
      center.y+=elapsed*(dot(drift,surface.xy)-4.905*surface.z*(1.-burst));
    }
    if(speed.w<0.&&age>-speed.w){
      float contact=-speed.w,elapsed=age-contact;
      vec3 bounce=origin+speed.xyz*contact;
      bounce.y-=4.905*contact*contact;
      float rebound=4.905*(timing.y-contact);
      velocity=vec3(surface.x,rebound+timing.w,surface.y);
      center=bounce+velocity*elapsed;
      center.y-=4.905*elapsed*elapsed;
      velocity.y-=9.81*elapsed;
    }
    vec4 eye=modelViewMatrix*vec4(center,1.0);
    float radius=size*mix(0.26+1.37*sqrt(life),1.0,solid);
    if(burst>0.)radius*=1.+2.75*sqrt(burst);
    float reach=mix(radius*2.43,radius*1.42+.09,solid);
    if(eye.z>=-1.5||eye.z<=-90.||outsideView(eye.xyz,reach)){
      gl_Position=vec4(2.,2.,2.,1.);return;
    }
    float rotation=timing.w+age*mix(0.34,13.0,solid);
    float sine=sin(rotation),cosine=cos(rotation);
    eddy=vec2(sine,cosine)*(1.7+life*3.8);
    local=mat2(cosine,-sine,sine,cosine)*position.xy;
    vec2 offset=position.xy*radius;
    float streak=timing.z<0. ? .013 : speed.w;
    float dilution=1.;
    if(solid<.5){
      velocity=speed.xyz*(1.-.82*life);
      velocity.xz+=vec2(${rainfallWind.east},${rainfallWind.south})*life*1.34*wind;
      vec3 motion=mat3(modelViewMatrix)*velocity;
      vec2 projected=motion.xy+eye.xy*motion.z/max(-eye.z,.01);
      float rate=length(projected);
      vec2 axis=projected/max(.001,rate);
      float stretch=min(.71,rate*.13)*(1.-life);
      offset+=axis*dot(axis,offset)*stretch;
      dilution=1./sqrt(1.+stretch);
    }else if(burst>0.){
      dilution=.82*(1.-burst);
    }else if(streak>0.0){
      velocity=mat3(modelViewMatrix)*(velocity-cameraSpeed-cross(angularVelocity,center-cameraPosition));
      vec2 projected=velocity.xy+eye.xy*velocity.z/max(-eye.z,0.01);
      float lengthXY=length(projected);
      vec2 axis=lengthXY>0.001?projected/lengthXY:vec2(0.,1.);
      float exposure=min(.09,lengthXY*streak);
      offset=vec2(axis.y,-axis.x)*offset.x+axis*position.y*(radius+exposure);
      dilution=inversesqrt(1.+exposure/max(.02,radius));
      local=position.xy;
    }
    floorFade=1.;
    if(surface.z>0.){
      vec3 worldOffset=vec3(offset,0.)*mat3(viewMatrix);
      vec3 shift=center-origin+worldOffset;
      floorFade=(surface.z+shift.y-dot(surface.xy,shift.xz))/max(.036,radius*.26);
    }
    eye.xy+=offset;
    float visible=smoothstep(1.5,4.6,-eye.z)*(1.0-smoothstep(58.0,90.0,-eye.z));
    vec3 pigment=tint.rgb;
    if(visible>0.){
      #ifdef WET_SPRAY
        vec2 glow;
        bool droplet=solid>.5&&speed.w>0.;
        visible*=vehicleExposure(center,solid<.5||droplet,droplet,glow);
        if(droplet)glow*=.69+.31*cos(timing.w+age*24.);
      #else
        if(solid<.5)visible*=vehicleExposure(center);
      #endif
      if(radiant<.5){
        float daylight=rainExposure(center.xz);
        float facing=dot(normalize(center-cameraPosition),sunlight);
        float scatter=pow(max(0.,facing),5.);
        pigment*=mix(ambientSpray,vec3(.87,.89,.91)+vec3(.57,.52,.44)*scatter,daylight);
        #ifdef WET_SPRAY
          pigment+=vec3(.87,.027,.008)*glow.x+vec3(.63,.76,.83)*glow.y;
        #endif
      }else{
        float cooling=clamp(life*mix(1.29,.84,smoothstep(.012,.04,size)),0.,1.);
        pigment*=mix(vec3(1.35,1.14,.94),vec3(.74,.27,.08),cooling*cooling);
        visible*=1.-smoothstep(.79,1.,cooling);
      }
    }
    float alpha=mix(smoothstep(0.0,0.11,life)*(1.0-life)*(1.0-life),1.0-smoothstep(0.66,1.0,life),solid);
    shade=vec4(pigment,tint.a*visible*alpha*dilution);
    gl_Position=projectionMatrix*eye;
  }`

const sprayFragment=`
  varying vec4 shade;
  varying vec2 local;
  varying float solid;
  varying vec2 eddy;
  varying float floorFade;
  varying float burst;
  void main(){
    vec2 point=local*mix(vec2(1.0),vec2(1.68,1.02),solid);
    vec2 flow=eddy*(1.-solid);
    float grain=sin(7.0*point.x+cos(8.0*point.y+flow.x)+flow.y)*cos(5.0*point.y+sin(6.0*point.x+flow.y)+flow.x);
    float radius=length(point)*(1.0+grain*0.13);
    float mask=mix((1.0-smoothstep(0.0,0.96,radius))*(0.83+0.17*grain),1.0-smoothstep(0.42,0.78,radius),solid);
    if(burst>0.){
      vec2 first=abs(local)-vec2(.48,.31);
      vec2 second=local-vec2(.08,.61);
      mask=1.-smoothstep(.08,.31,min(length(first),length(second)));
    }
    mask*=1.-smoothstep(.84,1.,length(local));
    gl_FragColor=vec4(shade.rgb,shade.a*mask*smoothstep(0.,1.,floorFade));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`

function screenSamples(wipers){
  if(!wipers?.sample)return null
  const points=[],{sample}=wipers,side=new T.Vector3(),up=new T.Vector3()
  let left=0,right=0,low=Infinity,high=-Infinity,near=Infinity,far=-Infinity
  for(const level of [.48,.16,.84])for(const across of [-.68,.68]){
    const center=sample(new T.Vector3(),across,level)
    sample(side,across+.01,level).sub(center)
    sample(up,across,level+.01).sub(center)
    const normal=new T.Vector3().crossVectors(up,side).normalize()
    if(normal.z>0)normal.negate()
    if(!(normal.z<-.05&&Number.isFinite(center.lengthSq())))return null
    points.push({center,normal})
    left=Math.min(left,center.x);right=Math.max(right,center.x)
    low=Math.min(low,center.y);high=Math.max(high,center.y)
    near=Math.min(near,-center.z);far=Math.max(far,-center.z)
  }
  return {points,left,right,low,high,near,far}
}

function particles(scene,capacity,wet,weather,rig){
  const screen=wet?screenSamples(rig?.body?.userData?.wipers):null
  const geometry=new T.InstancedBufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3))
  geometry.setIndex([0,1,2,2,1,3]);geometry.instanceCount=0
  function attribute(name,size){
    const buffer=new T.InstancedBufferAttribute(new Float32Array(capacity*size),size)
    geometry.setAttribute(name,buffer.setUsage(T.DynamicDrawUsage))
    return buffer
  }
  const origin=attribute('origin',3),speed=attribute('speed',4),timing=attribute('timing',4),tint=attribute('tint',4)
  const radiant=attribute('radiant',1),surface=attribute('surface',3)
  const volume=wet?new Float32Array(capacity):null
  const clock={value:0}
  const material=new T.ShaderMaterial({vertexShader:sprayVertex,fragmentShader:sprayFragment,uniforms:{...weather,clock},
    defines:wet?{WET_SPRAY:1}:{},transparent:true,depthWrite:false})
  const mesh=new T.Mesh(geometry,material)
  mesh.visible=false;mesh.frustumCulled=false;mesh.renderOrder=2;scene.add(mesh)
  let cursor=0,written=0,end=0
  function emit(position,time,east,rise,south,duration,radius,color,opacity,streak=0,slope=0,water=0,glowing=false,road,height=.067){
    origin.setXYZ(cursor,position.x,position.y+0.058,position.z)
    speed.setXYZW(cursor,east,rise,south,streak)
    timing.setXYZW(cursor,time,duration,radius,streak<0?slope:Math.random()*6.28)
    tint.setXYZW(cursor,color.r,color.g,color.b,opacity)
    radiant.setX(cursor,Number(glowing))
    if(streak<0)surface.setXYZ(cursor,road.x,road.z,0)
    else if(road)surface.setXYZ(cursor,road.grade*road.rz-road.bank*road.rx,-road.grade*road.rx-road.bank*road.rz,height)
    else surface.setXYZ(cursor,0,0,0)
    if(volume)volume[cursor]=water
    geometry.instanceCount=Math.min(capacity,geometry.instanceCount+1)
    cursor=(cursor+1)%capacity;written++;end=Math.max(end,time+duration+Math.max(0,-height))
  }
  function update(time,sim){
    clock.value=time
    if(written){
      mesh.visible=true
      for(const buffer of [origin,speed,timing,tint,radiant,surface])upload(buffer,cursor,written,capacity)
      written=0
    }
    if(mesh.visible&&time>end)reset()
    if(volume&&sim.rivals.length)sampleSpray(sim,geometry,volume,time,weather.entrance.value,weather.exitPlane.value,screen)
  }
  function reset(){mesh.visible=false;geometry.instanceCount=0;cursor=0;written=0;end=0}
  function dispose(){mesh.removeFromParent();geometry.dispose();material.dispose()}
  return {emit,update,reset,dispose}
}

const exposureShader=`
  ${portalMask}
  ${vehicleMask}
  uniform vec3 edges[34];
  bool onRoad(vec2 point,vec3 first,vec3 second,vec3 third,out float height){
    vec2 along=second.xz-first.xz,across=third.xz-first.xz,offset=point-first.xz;
    float area=along.x*across.y-along.y*across.x;
    if(abs(area)<.0001)return false;
    vec2 weights=vec2(offset.x*across.y-offset.y*across.x,along.x*offset.y-along.y*offset.x)/area;
    if(min(weights.x,weights.y)<0.||weights.x+weights.y>1.)return false;
    height=first.y+dot(weights,vec2(second.y,third.y)-first.y);
    return true;
  }
  bool surfaceAt(vec2 point,out float height){
    for(int edge=0;edge<32;edge+=2){
      if(onRoad(point,edges[edge],edges[edge+1],edges[edge+2],height)||onRoad(point,edges[edge+1],edges[edge+3],edges[edge+2],height))return true;
    }
    return false;
  }`

const splashVertex=`
  ${exposureShader}
  uniform float clock;
  uniform vec2 roadLimits;
  varying float opacity;
  varying vec3 splashColor;
  float hash(vec2 pos){
    vec3 key=fract(pos.xyx*vec3(.1031,.1030,.0973));
    key+=dot(key,key.yzx+33.33);
    return fract((key.x+key.y)*key.z);
  }
  void main(){
    gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;
    vec2 cell=floor(cameraPosition.xz*2.7)+vec2(gl_VertexID%48,gl_VertexID/48)-24.;
    vec2 offset=(cell+.5)/2.7-cameraPosition.xz;
    if(dot(offset,offset)>8.56*8.56)return;
    vec2 heightDepth=(cameraPosition.y-roadLimits)*viewMatrix[1].z;
    float depth=-dot(offset,vec2(viewMatrix[0].z,viewMatrix[2].z))+max(heightDepth.x,heightDepth.y);
    if(depth<.39)return;
    float cycle=clock*1.85+hash(cell);
    float age=fract(cycle);
    if(age>.28)return;
    vec2 seed=cell+mod(floor(cycle),256.)*vec2(1.31,3.73);
    float strength=hash(seed-6.);
    float launch=.44+.30*strength;
    float seconds=age/1.85,life=seconds*4.905/launch;
    if(life>=1.)return;
    vec2 center=.30+.40*vec2(hash(seed+9.),hash(seed.yx-13.));
    vec2 point=(cell+center)/2.7;
    float visibility=rainExposure(point)*(1.-smoothstep(4.,8.5,distance(point,cameraPosition.xz)));
    if(visibility<=0.)return;
    float height=0.;
    if(!surfaceAt(point,height))return;
    vec3 contact=vec3(point.x,height,point.y);
    float angle=strength*31.;
    point+=vec2(cos(angle),sin(angle))*seconds*.23;
    height+=.004+seconds*(launch-4.905*seconds);
    vec4 eye=viewMatrix*vec4(point.x,height,point.y,1.);
    if(eye.z>-.55)return;
    vec4 projected=projectionMatrix*eye;
    if(any(greaterThan(abs(projected.xy),vec2(projected.w))))return;
    vec2 glow;
    visibility*=vehicleExposure(contact,true,true,glow);
    if(visibility<=0.)return;
    glow*=.78+.22*cos(angle+life*4.7);
    splashColor=vec3(.80,.89,1.)+vec3(.88,.037,.016)*glow.x+vec3(.62,.76,.87)*glow.y;
    visibility*=1.+min(1.12,.81*glow.x+glow.y);
    gl_PointSize=clamp(8./-eye.z,1.4,4.5);
    opacity=visibility*(.12+.25*strength)*(1.-smoothstep(.45,1.,life));
    gl_Position=projected;
  }`

function rainSplashes(scene,uniforms){
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(48*48*3),3))
  const material=new T.ShaderMaterial({uniforms,defines:{WET_SPRAY:1},transparent:true,depthWrite:false,vertexShader:splashVertex,fragmentShader:`
    varying float opacity;
    varying vec3 splashColor;
    void main(){
      vec2 local=gl_PointCoord*2.-1.;
      gl_FragColor=vec4(splashColor,opacity*(1.-smoothstep(.15,1.,dot(local,local))));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`})
  const mesh=new T.Points(geometry,material)
  mesh.frustumCulled=false;mesh.renderOrder=2;scene.add(mesh)
  return {dispose(){mesh.removeFromParent();geometry.dispose();material.dispose()}}
}

function bodySections(rig,car,sections){
  const radius=car.width*.5,depth=car.length*.49
  for(const section of sections)section.set(0,0,0,0)
  for(const mesh of rig?.body?.children??[]){
    if(!mesh.isMesh||!rig.finish?.includes(mesh.material))continue
    const vertices=mesh.geometry.attributes.position.array
    for(let index=0;index<vertices.length;index+=3){
      const across=Math.abs(vertices[index]),height=vertices[index+1],south=vertices[index+2]
      if(across>radius*1.014||height<.14||height>car.height*1.036||Math.abs(south)>depth*1.05)continue
      const section=sections[Math.round(clamp(8+south*8/depth,0,16))]
      section.w=Math.max(section.w,across)
      if(across>radius*.83)section.y=Math.max(section.y,height)
      if(across>radius*.81)continue
      if(height>section.x+.026)section.z=across
      else if(height>section.x-.026)section.z=Math.max(section.z,across)
      section.x=Math.max(section.x,height)
    }
  }
  for(let index=0;index<sections.length;index++){
    const section=sections[index]
    const fallback=car.height*(1-.58*T.MathUtils.smoothstep(Math.abs(index-8)/8,.33,.86))
    if(section.x<car.height*.27)section.x=fallback
    if(section.w<radius*.55)section.w=radius*.96
    if(section.y<.15)section.y=Math.min(section.x,car.height*.49)
    section.y=Math.min(section.x,section.y)
    section.z=clamp(section.z,section.w*.36,section.w*.78)
  }
}

function atmosphere(scene,path,rig,opponents){
  const vehicles={value:Array.from({length:6},()=>new T.Vector4())},roadPlane={value:Array.from({length:6},()=>new T.Vector4())}
  const suspension={value:Array.from({length:6},()=>new T.Vector4(1,0,1,0))}
  const wheelState={value:Array.from({length:24},()=>new T.Vector3())}
  const rotorLight={value:Array.from({length:24},()=>new T.Vector4(0,0,0,0))}
  const rotorGain={value:Array.from({length:6},()=>new T.Vector4(0,0,0,0))}
  const discCache=new WeakMap()
  function brakeDiscs(model){
    if(!model?.root)return null
    if(discCache.has(model))return discCache.get(model)
    const discs=[]
    for(const pivot of model.root.children){
      const fit=pivot.userData.brakeFit
      if(!fit?.spokes||fit.drum)continue
      const corner=(pivot.position.z<0?0:2)+(pivot.position.x<0?0:1)
      pivot.traverse(node=>{
        if(node.material?.name==='wheel-brake')discs[corner]={position:pivot.position,emission:node.material.emissive,radius:fit.rotor}
      })
    }
    discCache.set(model,discs)
    return discs
  }
  const roofline={value:Array.from({length:17},()=>new T.Vector4())}
  const endCompression={value:Array.from({length:6},()=>new T.Vector4(0,0,0,0))}
  let fittedCar
  const carSize={value:new T.Vector3()},carCount={value:0},brakeGlow={value:Array.from({length:6},()=>new T.Vector2())}
  const openFront={value:new T.Vector4(0,0,0,0)},openRear={value:new T.Vector4(0,0,0,0)}
  const lampShape={value:Array.from({length:18},()=>new T.Vector4(0,0,0,0))}
  const lampHeight={value:Array.from({length:6},()=>new T.Vector3())},center=new T.Vector3()
  const headlights={value:Array.from({length:12},()=>new T.Vector4(0,0,0,0))}
  const beamShape={value:Array.from({length:6},()=>new T.Vector4(0,0,0,0))}
  const beamAxis={value:Array.from({length:6},()=>new T.Vector4(0,0,1,0))}
  const headTilt={value:Array.from({length:6},()=>new T.Vector4(0,0,0,0))}
  const tailTilt={value:Array.from({length:6},()=>new T.Vector4(0,0,0,0))}
  const level=new T.Vector4(0,0,0,0)
  const entrance={value:new T.Vector4(0,0,0,0)},exitPlane={value:new T.Vector4(0,0,0,0)}
  const sunlight={value:scene.userData.sunOffset?.clone().normalize()??new T.Vector3(0,1,0)}
  const ambientSpray={value:path.track.id==='MC'?new T.Vector3(.38,.34,.28):new T.Vector3(.59,.64,.71)}
  let cover=null
  function transformLamps(body,lamps,buffer,offset){
    for(let slot=0;slot<lamps.length;slot++){
      const source=lamps[slot]
      center.copy(source).applyMatrix4(body.matrix)
      buffer.value[offset+slot].set(center.x,center.y+.008,center.z,source.w)
    }
  }
  function lamps(index,model,braking,damage){
    const glow=brakeGlow.value[index],offset=index*3,heights=lampHeight.value[index]
    if(!model){
      beamShape.value[index].copy(level)
      beamAxis.value[index].set(0,0,1,0)
      headTilt.value[index].copy(level);tailTilt.value[index].copy(level)
    }
    if(model){
      if(openFront.value.x>0&&!(model.body.userData.stopLens?.color.r>.9)){
        glow.set(0,0);beamShape.value[index].copy(level)
        return
      }
      model.body.updateMatrix()
      const frame=model.body.matrix.elements
      const lateral=Math.max(.001,Math.hypot(frame[0],frame[1])),depth=Math.max(.001,frame[10])
      beamAxis.value[index].set(frame[8]/depth,frame[9]/depth,frame[0]/lateral,frame[1]/lateral)
      const head=headLamps(model.body)
      const output=!openFront.value.x&&head.lens?.visible&&head.lens.material.visible?head.lens.material.color.b:0
      const beam=head.lens?.material.userData.headLight
      headTilt.value[index].copy(head.lens?.material.userData.beamTilt??level)
      beamShape.value[index].set(head.heights.x,head.heights.y,output*(beam?.x??1),output*(beam?.y??1))
      transformLamps(model.body,head.lamps,headlights,index*2)
      const {lens,lamps,heights:extent}=tailLamps(model.body)
      tailTilt.value[index].copy(lens?.material.userData.beamTilt??level)
      if(!lens?.visible||!lens.material.visible){glow.set(0,0);return}
      const loss=lens.material.userData.tailLight,power=lens.material.color.r
      glow.set(power*(loss?.x??1),power*(loss?.y??1))
      heights.copy(extent)
      transformLamps(model.body,lamps,lampShape,offset)
    }else if(braking&&!openFront.value.x){
      glow.set(lampPower(damage,-1),lampPower(damage,1))
      const {x:width,y:length,z:height}=carSize.value
      heights.set(.04,0,.04)
      lampShape.value[offset].set(-width*.72,height*.43,length,.13)
      lampShape.value[offset+1].set(0,0,0,0)
      lampShape.value[offset+2].set(width*.72,height*.43,length,.13)
    }else glow.set(0,0)
  }
  function update(sim){
    carSize.value.set(sim.car.width*.48,sim.car.length*.49,sim.car.height)
    if(sim.car.type==='F'){
      const front=sim.wheels[1],rear=sim.wheels[3],axle=sim.car.base*.5
      openFront.value.set(axle,front.offset,front.radius,front.tyreWidth*.5)
      openRear.value.set(axle,rear.offset,rear.radius,rear.tyreWidth*.5)
    }else{
      openFront.value.x=0
      if(fittedCar!==sim.car){
        fittedCar=sim.car
        bodySections(rig,sim.car,roofline.value)
      }
    }
    let count=0
    for(let slot=0;slot<=sim.rivals.length;slot++){
      const body=slot?sim.rivals[slot-1]:sim,road=body.road
      const east=slot?road.x+body.side*road.rx:sim.x,south=slot?road.z+body.side*road.rz:sim.z
      if((east-sim.x)**2+(south-sim.z)**2>36**2)continue
      const yaw=slot?road.yaw+body.heading:sim.yaw
      vehicles.value[count].set(east,south,Math.cos(yaw),Math.sin(yaw))
      roadPlane.value[count].set(road.grade*road.rz-road.bank*road.rx,-road.grade*road.rx-road.bank*road.rz,slot?road.y-road.bank*body.side:sim.y,(body.heave||0)+.008)
      const pitch=body.pitch||0,roll=body.roll||0
      suspension.value[count].set(Math.cos(pitch),Math.sin(pitch),Math.cos(roll),Math.sin(roll))
      const model=slot?opponents?.[slot-1]:rig
      const rotors=sim.settings.wet?brakeDiscs(model):null
      const heat=rotorGain.value[count]
      heat.set(0,0,0,0)
      if(openFront.value.x>0||rotors?.length)for(const wheel of body.wheels){
        const steer=wheel.steer||0
        wheelState.value[4*count+wheel.corner].set(Math.cos(steer),Math.sin(steer),wheel.radius+.008+(wheel.bump||0))
        const disc=rotors?.[wheel.corner]
        if(disc?.emission?.r>0){
          const hub=disc.position
          rotorLight.value[4*count+wheel.corner].set(hub.x,hub.y+.008,hub.z,disc.radius)
          heat.setComponent(wheel.corner,disc.emission.r*.23)
        }
      }
      const damage=sim.settings.damage===false?null:body.damage
      endCompression.value[count].copy(damage?.total?model?.body?.userData?.endCompression??level:level)
      if(sim.settings.wet)lamps(count,model,slot?body.braking:sim.brake>.08,damage)
      else{
        brakeGlow.value[count].set(0,0)
        beamShape.value[count].set(0,0,0,0)
      }
      count++
      if(count===vehicles.value.length)break
    }
    carCount.value=count
    const span=coveredSection(path.track,sim.progress)
    if(span===cover)return
    cover=span
    if(span){
      deckPlanes(path,span,entrance.value,exitPlane.value)
    }else{
      entrance.value.set(0,0,0,0);exitPlane.value.set(0,0,0,0)
    }
  }
  return {update,uniforms:{entrance,exitPlane,sunlight,ambientSpray,vehicles,roadPlane,suspension,wheelState,rotorLight,rotorGain,carSize,roofline,endCompression,openFront,openRear,carCount,brakeGlow,lampShape,lampHeight,headlights,beamShape,beamAxis,headTilt,tailTilt}}
}

function rainfall(scene,path,low,weather){
  const geometry=new T.InstancedBufferGeometry()
  const count=low?1024:3072,seeds=new Float32Array(count*4)
  for(let index=0;index<seeds.length;index++)seeds[index]=Math.random()
  geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3))
  geometry.setAttribute('shower',new T.InstancedBufferAttribute(seeds,4))
  geometry.setIndex([0,1,2,2,1,3]);geometry.instanceCount=count
  const uniforms={...weather,clock:{value:0},velocity:weather.cameraSpeed,roadLimits:{value:new T.Vector2()},
    edges:{value:Array.from({length:34},()=>new T.Vector3())}}
  const splashes=low?null:rainSplashes(scene,uniforms)
  const material=new T.ShaderMaterial({uniforms,defines:low?{}:{WET_SPRAY:1},transparent:true,depthWrite:false,vertexShader:`
    ${exposureShader}
    ${frustumMask}
    attribute vec4 shower;
    uniform float clock;
    uniform vec3 velocity;
    uniform vec3 angularVelocity;
    varying float opacity;
    varying vec3 rainColor;
    varying vec2 local;
    void main(){
      vec3 extent=vec3(40.,22.,40.);
      vec3 wind=vec3(${rainfallWind.east}+.63*(shower.w-.5),-6.5-2.31*shower.w,${rainfallWind.south});
      vec3 relative=mod(shower.xyz*extent+wind*clock-cameraPosition,extent)-extent*.5;
      vec3 eye=mat3(viewMatrix)*relative;
      float distanceToEye=length(relative);
      float visibility=smoothstep(1.8,3.6,distanceToEye)*(1.-smoothstep(12.5,19.7,distanceToEye));
      visibility*=1.-smoothstep(8.5,10.9,abs(relative.y));
      visibility*=rainExposure(cameraPosition.xz+relative.xz);
      if(eye.z>-.5||visibility<=0.||outsideView(eye,.31)){gl_Position=vec4(2.,2.,2.,1.);return;}
      rainColor=vec3(.74,.84,.95);
      #ifdef WET_SPRAY
        vec2 glow;
        visibility*=vehicleExposure(cameraPosition+relative,relative.y<2.,true,glow);
        rainColor+=vec3(.78,.036,.018)*glow.x+vec3(.51,.62,.74)*glow.y;
        visibility*=1.+min(1.34,.84*glow.x+glow.y);
      #else
        visibility*=vehicleExposure(cameraPosition+relative);
      #endif
      float height;
      if(relative.y<3.5&&surfaceAt(cameraPosition.xz+relative.xz,height)){
        visibility*=smoothstep(.015,.15,cameraPosition.y+relative.y-height);
      }
      if(visibility<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
      vec3 motion=mat3(viewMatrix)*(wind-velocity-cross(angularVelocity,relative));
      vec2 projected=motion.xy+eye.xy*motion.z/max(.5,-eye.z);
      float speed=length(projected);
      vec2 axis=speed>.001?projected/speed:vec2(0.,-1.);
      float radius=max(.004,-eye.z*.0011);
      float trail=radius+min(.27,speed*(.004+.002*shower.w));
      eye.xy+=axis*trail*position.y+vec2(axis.y,-axis.x)*radius*position.x;
      local=position.xy;
      opacity=visibility*(.10+.13*shower.w)*min(1.,.007/radius)*min(1.,.105/trail);
      gl_Position=projectionMatrix*vec4(eye,1.);
    }`,fragmentShader:`
    varying float opacity;
    varying vec3 rainColor;
    varying vec2 local;
    void main(){
      float alpha=opacity*(1.-local.x*local.x)*(1.-local.y*local.y);
      gl_FragColor=vec4(rainColor,alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`})
  const mesh=new T.Mesh(geometry,material)
  mesh.frustumCulled=false;mesh.renderOrder=3;scene.add(mesh)
  let anchor
  function update(sim){
    if(anchor!==sim.index){
      anchor=sim.index
      const edges=uniforms.edges.value
      let lowY=Infinity,highY=-Infinity
      for(let slot=0;slot<edges.length;slot+=2){
        const segment=path.get(anchor+slot/2-8),width=segment.width??path.track.width
        edges[slot].set(segment.x-width*segment.rx,segment.y+width*segment.bank,segment.z-width*segment.rz)
        edges[slot+1].set(segment.x+width*segment.rx,segment.y-width*segment.bank,segment.z+width*segment.rz)
        lowY=Math.min(lowY,edges[slot].y,edges[slot+1].y)
        highY=Math.max(highY,edges[slot].y,edges[slot+1].y)
      }
      uniforms.roadLimits.value.set(lowY,highY+.064)
    }
    uniforms.clock.value=sim.clock
  }
  return {update,dispose(){splashes?.dispose();mesh.removeFromParent();geometry.dispose();material.dispose()}}
}

function cameraMotion(path,uniforms){
  const previous=new T.Vector3(),orientation=new T.Quaternion(),rotation=new T.Quaternion()
  const velocity=new T.Vector3(),angular=new T.Vector3()
  uniforms.cameraSpeed={value:velocity};uniforms.angularVelocity={value:angular}
  let mode
  return function update(sim,view,elapsed){
    const east=Math.sin(sim.yaw),west=Math.cos(sim.yaw),point=path.get(sim.index)
    const velocityX=sim.speed*east+sim.lat*west,velocityZ=sim.lat*east-sim.speed*west
    const climb=point.grade*(velocityX*point.rz-velocityZ*point.rx)-point.bank*(velocityX*point.rx+velocityZ*point.rz)
    velocity.set(velocityX,climb,velocityZ);angular.set(0,0,0)
    if(!view?.quaternion){mode=undefined;return}
    if(mode===sim.settings.cam&&elapsed>.001&&elapsed<=.15){
      rotation.copy(orientation).invert().premultiply(view.quaternion)
      const sine=Math.hypot(rotation.x,rotation.y,rotation.z)
      const angle=2*Math.atan2(sine,Math.abs(rotation.w))
      const distance=view.position.distanceTo(previous)
      if(angle<elapsed*6&&distance<elapsed*(velocity.length()+55)){
        velocity.subVectors(view.position,previous).multiplyScalar(1/elapsed)
        if(sine>.000001)angular.set(rotation.x,rotation.y,rotation.z).multiplyScalar(Math.sign(rotation.w)*angle/(sine*elapsed))
      }
    }
    mode=sim.settings.cam;previous.copy(view.position);orientation.copy(view.quaternion)
  }
}

export function effects(scene,path,settings,rig,opponents){
  if(scene.userData.spectatorZones)path.spectatorZones=scene.userData.spectatorZones
  const low=settings.quality<1,scale=low?0.62:1
  const weather=atmosphere(scene,path,rig,opponents)
  const motion=cameraMotion(path,weather.uniforms)
  const rain=settings.wet?rainfall(scene,path,low,weather.uniforms):null
  const capacity=rain&&settings.race?(low?512:960):(low?288:576)
  const trails=rubber(scene,low?1024:2048),spray=particles(scene,capacity,settings.wet,weather.uniforms,rig)
  const roadHeight=roadContact(path)
  const ricochet=new T.Vector3()
  function debris(index,position,birth,east,lift,south,gradient,radius,color,opacity,streak,bouncing,height=0.067,lifetime=Infinity){
    const glowing=color===sparkHot||color===sparkCool
    const launch=lift+gradient,altitude=position.y+0.058
    const point=path.get(index)
    const start=(position.x-point.x)*point.rz-(position.z-point.z)*point.rx
    const travel=east*point.rz-south*point.rx
    let duration=(lift+Math.sqrt(lift*lift+19.62*height))/9.81
    if(duration>lifetime+0.1){
      spray.emit(position,birth,east,launch,south,lifetime,radius,color,opacity,streak,0,0,glowing)
      return
    }
    for(let pass=0;pass<2;pass++){
      const segment=index+Math.round((start+travel*duration)/path.step)
      const floor=roadHeight(segment,position.x+east*duration,position.z+south*duration,altitude-height+gradient*duration)
      const residual=altitude+duration*(launch-4.905*duration)-floor
      if(Math.abs(residual)<0.003)break
      duration=clamp(duration+residual/Math.max(0.4,9.81*duration-lift),0.05,1.08)
    }
    if(color===drop&&!low&&duration<lifetime){
      const road=path.get(index+Math.round((start+travel*duration)/path.step))
      const arrival=9.81*duration-launch+road.grade*(east*road.rz-south*road.rx)-road.bank*(east*road.rx+south*road.rz)
      const scatter=clamp(.031+arrival*.017,.035,.113)
      spray.emit(position,birth,east,launch,south,duration,radius,color,opacity,streak,0,0,false,road,-scatter)
      return
    }
    let bounce=0,rise=0
    if(bouncing&&duration<lifetime){
      const grain=clamp((radius-.012)/.029),retained=glowing?.49:.35+.29*grain
      const restitution=glowing?.30:.19+.14*grain
      const deflection=glowing?0:(Math.random()-.5)*(.62-.38*grain)
      const along=retained*Math.cos(deflection),across=retained*Math.sin(deflection)
      ricochet.set(east*along-south*across,0,south*along+east*across)
      bounce=Math.min(lifetime-duration,clamp((9.81*duration-lift)*restitution/4.905,.035,.19))
      const travelAfter=ricochet.x*point.rz-ricochet.z*point.rx
      const segment=index+Math.round((start+travel*duration+travelAfter*bounce)/path.step)
      const slope=path.get(segment)
      const gradientAfter=slope.grade*(ricochet.x*slope.rz-ricochet.z*slope.rx)-slope.bank*(ricochet.x*slope.rx+ricochet.z*slope.rz)
      const impact=altitude+duration*(launch-4.905*duration)
      const landing=roadHeight(segment,position.x+east*duration+ricochet.x*bounce,position.z+south*duration+ricochet.z*bounce,impact+gradientAfter*bounce)
      rise=clamp((landing-impact)/bounce,gradientAfter-.4,gradientAfter+.4)
    }
    spray.emit(position,birth,east,launch,south,Math.min(lifetime,duration+bounce),bounce&&streak?-radius:radius,color,opacity,bounce?-duration:streak,rise,0,glowing,bounce?ricochet:null)
  }
  const samples=[{},{}]
  function contactHeight(point){
    const left=roadHeight(point.index,point.x-point.dx,point.z-point.dz,point.y-point.dy)
    const right=roadHeight(point.index,point.x+point.dx,point.z+point.dz,point.y+point.dy)
    point.y=(left+right)*0.5;point.dy=(right-left)*0.5
  }
  function burnPatch(position,wheel,index,time){
    const extent=clamp(wheel.load/(wheel.treadWidth*430000),.046,.134)
    const length=Math.hypot(position.dx,position.dz)
    for(let end=0;end<2;end++){
      const sample=samples[end],sign=end?1:-1
      Object.assign(sample,position)
      sample.index=index;sample.x+=sign*extent*position.dz/length;sample.z-=sign*extent*position.dx/length
      sample.run=end*extent*2/(Math.PI*wheel.radius)
      sample.flat=0
      sample.grooves*=.28;sample.grooveBias*=.28;sample.intensity*=.57
      contactHeight(sample)
    }
    trails.mark(samples[0],samples[1],time)
  }
  function treadPath(previous,current,distance,time,dt){
    const steps=Math.ceil(distance/1.75)
    let from=previous
    for(let step=1;step<steps;step++){
      const point=samples[step%2],phase=step/steps
      point.x=previous.x+(current.x-previous.x)*phase
      point.y=previous.y+(current.y-previous.y)*phase
      point.z=previous.z+(current.z-previous.z)*phase
      point.dx=previous.dx+(current.dx-previous.dx)*phase
      point.dy=previous.dy+(current.dy-previous.dy)*phase
      point.dz=previous.dz+(current.dz-previous.dz)*phase
      point.run=previous.run+(current.run-previous.run)*phase
      point.intensity=previous.intensity+(current.intensity-previous.intensity)*phase
      point.grooves=previous.grooves+(current.grooves-previous.grooves)*phase
      point.grooveBias=previous.grooveBias+(current.grooveBias-previous.grooveBias)*phase
      point.pressureBias=previous.pressureBias+(current.pressureBias-previous.pressureBias)*phase
      point.persistence=previous.persistence+(current.persistence-previous.persistence)*phase
      point.dirt=previous.dirt+(current.dirt-previous.dirt)*phase
      point.trim=previous.trim+(current.trim-previous.trim)*phase
      point.phase=previous.phase+(current.phase-previous.phase)*phase
      point.flat=previous.flat+(current.flat-previous.flat)*phase
      point.index=Math.floor((previous.station+(current.station-previous.station)*phase)/path.step)
      contactHeight(point)
      trails.mark(from,point,time-(1-phase)*dt)
      from=point
    }
    trails.mark(from,current,time)
  }
  const smoke=new T.Color(0xc5c8ca),water=new T.Color(0xd4dfe7),dust=new T.Color(0xbea47d),soil=new T.Color(0x997e55)
  const mud=new T.Color(0x745436),stone=new T.Color(0x978571),grass=new T.Color(0x797739)
  const sparkHot=new T.Color(0xffefae),sparkCool=new T.Color(0xff671a),spark=new T.Vector3()
  const source=new T.Vector3(),drop=new T.Color(0xdce9f1),steam=new T.Color(0xe7eef4)
  const collisions=Array.from({length:6},()=>({}))
  function change(state,damage,face){
    const previous=state[face]
    state[face]=damage[face]
    return Math.sqrt(clamp((damage[face]-previous)/Math.max(0.00001,1-previous)))
  }
  const wheels=Array.from({length:24},()=>({previous:{},next:{},contact:new T.Vector3(),rolling:false,active:false,vapor:Math.random(),drops:Math.random(),grit:Math.random(),dirt:0,steam:0}))
  let time=0,session,lastClock=0
  function update(sim,view,elapsed){
    const restart=sim!==session||sim?.clock<lastClock||(!sim?.started&&time>0)
    if(restart){
      session=sim;time=0
      trails.reset();spray.reset()
      for(let index=0;index<collisions.length;index++){
        const body=index?sim?.rivals[index-1]:sim
        Object.assign(collisions[index],body?.damage,{body,lastImpact:0,lastBurst:-Infinity,grind:0,plank:0,serial:body?.damage.contact?.serial})
      }
      for(const state of wheels){state.active=false;state.rolling=false;state.dirt=0;state.steam=0;state.burns=0}
    }
    const advance=restart?elapsed:sim?.clock-lastClock
    lastClock=sim?.clock??0
    if(sim){weather.update(sim);motion(sim,view,restart||elapsed<=0?0:advance);rain?.update(sim)}
    if(!sim?.started||elapsed<=0||advance<=0)return
    const dt=Math.min(advance,0.15),{car,rivals}=sim,wet=settings.wet
    const slick=!wet&&'FPG'.includes(car.type)
    time+=dt
    for(let driver=0;driver<=rivals.length;driver++){
      const rival=rivals[driver-1],body=rival||sim
      const speed=Math.hypot(body.speed,rival?rival.sideSpeed:sim.lat)
      const station=rival?rival.distance:sim.progress,index=Math.floor(station/path.step)
      const here=body.road,side=body.side
      const centerX=rival?here.x+here.rx*side:sim.x
      const centerZ=rival?here.z+here.rz*side:sim.z
      const centerY=rival?here.y-here.bank*side:sim.y
      const range=Math.hypot(centerX-view.position.x,centerZ-view.position.z)
      const near=range<84
      const detail=rival&&wet?1-T.MathUtils.smoothstep(range,13,44):1
      const mistDetail=rival&&wet?1-.67*T.MathUtils.smoothstep(range,23,80):1
      const yaw=rival?here.yaw+rival.heading:sim.yaw
      const east=Math.sin(yaw),west=Math.cos(yaw)
      const forwardCos=east*here.rz+west*here.rx,forwardSin=east*here.rx-west*here.rz
      const forwardSlope=here.grade*forwardCos-here.bank*forwardSin
      const sideSlope=-here.grade*forwardSin-here.bank*forwardCos
      const state=collisions[driver]
      if(state.body!==body)Object.assign(state,body.damage,{body,lastImpact:0,lastBurst:-Infinity,grind:0,plank:0,serial:body.damage.contact?.serial})
      const collision=body.damage.contact?.serial!==state.serial?body.damage.contact:null
      state.serial=body.damage.contact?.serial
      const forwardHit=change(state,body.damage,'front')-change(state,body.damage,'rear')
      const acrossHit=change(state,body.damage,'right')-change(state,body.damage,'left')
      const magnitude=Math.max(Math.abs(forwardHit),Math.abs(acrossHit))
      const impact=collision?clamp(collision.speed/12):rival?clamp(Math.hypot(forwardHit,acrossHit)*1.6):sim.impact||0
      const since=time-state.lastBurst
      const rub=!wet&&near&&(speed>6||impact>0.2)&&scrapeContact(sim,rival)
      if(!wet&&near&&impact>0.2&&since>0.09&&(state.lastImpact<0.14||impact>state.lastImpact+0.12||since>0.72)){
        const direction=collision?collision.forward*2/car.length:magnitude>0?forwardHit/magnitude:Math.sign(side)*forwardSin
        const flank=collision?collision.right*2/car.width:magnitude>0?acrossHit/magnitude:Math.sign(side)*forwardCos
        const reach=collision?.forward??(rub?rub.station*forwardCos+rub.projection*forwardSin:direction*car.length*0.48)
        const lateral=collision?.right??(rub?rub.projection*forwardCos-rub.station*forwardSin:flank*car.width*0.495)
        const ground=reach*forwardSlope+lateral*sideSlope
        spark.set(centerX+east*reach+west*lateral,centerY+ground+car.height*0.19,centerZ-west*reach+east*lateral)
        const wall=collision?.wall||(!collision&&rub)
        const normalRight=wall?Math.sign(side)/(rub?.normal??1):0
        const normalAlong=normalRight*(rub?.slope??0)
        const normalFront=normalAlong*forwardCos+normalRight*forwardSin
        const normalSide=normalRight*forwardCos-normalAlong*forwardSin
        const count=Math.round(scale*(5+impact*15)*(rival?0.68:1))
        for(let particle=0;particle<count;particle++){
          const angle=Math.random()*Math.PI*2,velocity=(1.3+Math.random()*5.1)*Math.sqrt(impact)
          let longitudinal=(direction*0.63+Math.cos(angle))*velocity+body.speed*(0.13+Math.random()*0.38)
          let across=(flank*0.63+Math.sin(angle))*velocity
          const intoWall=longitudinal*normalFront+across*normalSide
          if(intoWall>0){
            longitudinal-=1.38*intoWall*normalFront
            across-=1.38*intoWall*normalSide
          }
          const rise=particle%3?1.25+Math.random()*4.8:-0.94-Math.random()*1.8
          debris(index,spark,time,across*west+longitudinal*east,rise,across*east-longitudinal*west,longitudinal*forwardSlope+across*sideSlope,
            0.013+Math.random()*0.027,particle%4?sparkCool:sparkHot,0.86+Math.random()*0.14,0.013,true,car.height*0.19+0.058,0.24+Math.random()*0.24)
        }
        state.lastBurst=time
      }
      state.lastImpact=impact
      if(rub&&Math.abs(rub.sliding)>6){
        const {sign,projection,station:offset,normal,slope,sliding,pressure}=rub
        const rate=clamp((Math.abs(sliding)-6)/38)*pressure*scale*(rival?26:53)
        state.grind+=rate*dt
        while(state.grind>=1){
          state.grind--
          const age=state.grind/rate
          const along=offset-age*sliding/normal,across=projection+age*sliding*slope/normal-sign*0.025
          spark.set(centerX+here.rz*along+here.rx*across,centerY+here.grade*along-here.bank*across+car.height*0.17,centerZ-here.rx*along+here.rz*across)
          const tangent=sliding*(0.13+Math.random()*0.33)/normal,inward=-sign*(0.32+Math.random()*1.75)/normal
          const longitudinal=tangent+slope*inward,lateral=inward-slope*tangent
          const rise=Math.random()*4.9-1.75
          debris(index,spark,time-age,here.rz*longitudinal+here.rx*lateral,rise,-here.rx*longitudinal+here.rz*lateral,here.grade*longitudinal-here.bank*lateral,
            0.012+Math.random()*0.019,Math.random()<0.18?sparkHot:sparkCool,0.93,0.014,true,car.height*0.17+0.058,0.145+Math.random()*0.22)
        }
      }else state.grind=0
      const flow=near&&wet?damagedFlow(sim,rival):0
      const yawRate=rival?Math.tan(rival.steer)*speed/car.base:sim.yawRate
      const centerSpeed=rival?body.speed*forwardCos+rival.sideSpeed*forwardSin:sim.speed
      const centerSlide=rival?rival.sideSpeed*forwardCos-body.speed*forwardSin:sim.lat
      const contact=near&&!wet?plankContact(sim,rival):0
      if(contact){
        const rate=scale*contact*(rival?66:124)
        state.plank+=rate*dt
        while(state.plank>=1){
          state.plank--
          const age=state.plank/rate,along=-car.base*.41-centerSpeed*age,across=(Math.random()-.5)*.27-centerSlide*age
          spark.set(centerX+along*east+across*west,centerY+along*forwardSlope+across*sideSlope,centerZ-along*west+across*east)
          spark.y=roadHeight(index+Math.round(along/path.step),spark.x,spark.z,spark.y)-.045
          const travel=centerSpeed*(.16+Math.random()*.39),spread=(Math.random()-.5)*6.4,rise=.57+Math.random()*2.7
          debris(index,spark,time-age,travel*east+spread*west,rise,-travel*west+spread*east,travel*forwardSlope+spread*sideSlope,
            .012+Math.random()*.018,Math.random()<.53?sparkHot:sparkCool,.96,.009,true,.013,.17+Math.random()*.23)
        }
      }else state.plank=0
      for(let indexWheel=0;indexWheel<4;indexWheel++){
        const state=wheels[driver*4+indexWheel],wheel=body.wheels[indexWheel]
        if(!rival)sampleKerb(wheel,sim.clock)
        const spin=wheelspin(wheel)
        if(!near||speed<1.9&&!spin){state.active=false;state.rolling=false;state.dirt=0;continue}
        if(wheel.load<=0){state.active=false;state.rolling=false;continue}
        const contact=Math.sqrt(clamp(wheel.load/wheel.staticLoad,0,1.44))
        const {offset,treadWidth:width}=wheel,sideSign=Math.sign(offset)
        const forward=(wheel.front?1:-1)*car.base/2
        const position=state.next,previous=state.previous
        const deltaX=forward*east+offset*west,deltaZ=-forward*west+offset*east
        const across=forward*forwardSin+offset*forwardCos
        position.x=centerX+deltaX;position.z=centerZ+deltaZ
        position.y=centerY+forward*forwardSlope+offset*sideSlope+0.013
        const loose=path.track.city?0:unpaved(wheel),curb=kerbContact(wheel),paver=paverContact(wheel)
        const gravel=loose&&gravelContact(path,here,station,side,wheel,forwardSin,forwardCos)
        if(loose||paver)state.gravel=gravel
        state.dirt=Math.max(loose,paver*.19,wheel.dirt||0)
        const motion=Math.max(clamp((speed-2)/20),spin*(wet?.32:1))
        const brake=rival?(rival.braking?0.12:0):sim.brake*(wheel.abs?0.46:0.21)
        const crossSpeed=centerSlide+wheel.arm*yawRate
        const forwardSpeed=centerSpeed-offset*yawRate
        const sideways=clamp((Math.abs(crossSpeed)-Math.abs(forwardSpeed)*0.34-1.6)/8)
        const skid=clamp((Math.max(wheel.slip,sideways,spin)-0.12)*1.45)
        const locked=clamp((-wheel.slipRatio-0.28)/0.62)
        const heat=clamp((wheel.temperature-sim.setup.optimum+12)/55)
        const work=clamp((wheel.tyreHeat||0)/(wheel.staticLoad*6))
        const intensity=motion*clamp(brake+skid*(0.78+heat*0.11+locked*0.16))*Math.min(1,contact)*(1-wheel.hydro)
        const asphalt=clamp(1-loose-curb-paver-(wheel.paintShare||0)-(path.track.city?wheel.looseShare||0:0))
        position.dirt=clamp(wheel.dirt||0)
        position.flat=settings.wear===false?0:wheel.flatSpot||0
        position.phase=position.flat?wheel.spin-wheel.flatAngle:0
        const transfer=position.dirt*motion*contact*(wet?.46:.37)
        position.intensity=Math.sqrt(asphalt)*Math.max(intensity*(wet?0.21:0.68),transfer)
        const pattern=slick?0:1-0.85*sideways
        const wearGap=settings.wear===false?0:((wheel.innerWear??wheel.wear)-(wheel.outerWear??wheel.wear))*.5
        position.grooves=pattern*(1-(settings.wear===false?0:wheel.wear)*0.73)
        position.persistence=wet?1-0.65*clamp((wheel.water-0.4)/1.75):1
        const steer=yaw+(sideways?Math.atan2(crossSpeed,forwardSpeed):wheel.steer)
        const shoulder=sideSign*Math.cos(steer-yaw-wheel.steer)
        position.pressureBias=-shoulder*(wheel.shoulderBias||0)*.75
        position.grooveBias=shoulder*pattern*wearGap*.73
        const treadWidth=width*(0.46-0.13*sideways)
        position.dx=Math.cos(steer)*treadWidth;position.dz=Math.sin(steer)*treadWidth
        position.dy=here.grade*(position.dx*here.rz-position.dz*here.rx)-here.bank*(position.dx*here.rx+position.dz*here.rz)
        const edgeProjection=(position.dx*here.rx+position.dz*here.rz)/treadWidth
        position.trim=Math.sign(side+across)*edgeProjection*(1-asphalt)*(wheel.runoffShare?-1:1)
        const distance=state.active?Math.hypot(previous.x-position.x,previous.z-position.z):0
        const record=position.intensity>0.028&&(!rival||!wheel.front)
        if(record&&!wet&&speed<1.9&&spin>.3){
          if(!state.burns||Math.hypot(position.x-state.burnX,position.z-state.burnZ)>.135){
            state.burnX=position.x;state.burnZ=position.z;state.burns=0
          }
          if(!state.burns||time-state.lastBurn>(state.burns<3?.21:8)){
            burnPatch(position,wheel,index,time)
            state.lastBurn=time;state.burns++
          }
        }else state.burns=0
        if(record&&(!state.active||distance>0.24)){
          position.index=index;position.station=station
          contactHeight(position)
          if(state.active&&previous.dx*position.dx+previous.dz*position.dz<0){
            position.dx*=-1;position.dy*=-1;position.dz*=-1
            position.pressureBias*=-1;position.grooveBias*=-1
            position.trim*=-1
          }
          const limit=Math.min(26,speed*dt*1.7+0.69)
          const linked=state.active&&distance<limit&&Math.abs(previous.station-station)<limit*1.6
          position.spin=wheel.spin
          if(linked&&position.flat)previous.phase=previous.spin-wheel.flatAngle
          const measured=wheel.hubSpeed||wheel.rimSpeed
          const turns=linked&&measured?(previous.spin-position.spin)/Math.PI:distance*Math.max(0,1+wheel.slipRatio)*(1-locked)/(Math.PI*wheel.radius)
          position.run=linked?previous.run+turns:0
          if(linked)treadPath(previous,position,distance,time,dt)
          state.previous=position;state.next=previous;state.active=true
        }else{
          if(!record)state.active=false
          if(wet||skid||state.dirt||curb)position.y=roadHeight(index,position.x,position.z,position.y)
        }
        const waterFilm=wet&&loose<1
        const steerSin=Math.sin(wheel.steer),steerCos=Math.cos(wheel.steer)
        const headingEast=east*steerCos+west*steerSin,headingWest=west*steerCos-east*steerSin
        const rollingSlope=forwardSlope*steerCos+sideSlope*steerSin
        const crossSlope=sideSlope*steerCos-forwardSlope*steerSin
        const rollingSpeed=forwardSpeed*steerCos+crossSpeed*steerSin
        const slidingSpeed=crossSpeed*steerCos-forwardSpeed*steerSin
        const releaseSpeed=rollingSpeed+spin*((wheel.rimSpeed||0)-(wheel.hubSpeed||0))
        const outside=Math.sign((side+across)*(position.dx*here.rx+position.dz*here.rz))||sideSign
        const margin=loose>0?outside*(1-loose):0
        const drainage=waterFilm?-outside*loose:margin
        const linked=state.rolling&&state.contact.distanceToSquared(position)<(speed*dt*1.7+0.69)**2
        const film=waterFilm?releaseWater(wheel,sim.clock,speed,settings.wear,linked):0
        const displaced=waterFilm?clamp(Math.sqrt(film/0.52)+wheel.hydro,0,1.65):1
        const pool=waterFilm?clamp((wheel.water-0.84)/1.45):0
        const crest=waterFilm?Math.max(curb*clamp((wheel.curb||0)*.66+Math.max(0,wheel.bumpVelocity||0)*.33),wheel.curbPeak||0):0
        const rate=scale*dt*motion*(rival?0.58:1)*contact,density=rate*displaced,pace=clamp((speed-8)/57)
        const burn=skid*(0.43*heat+0.32*work+0.25*locked)*(1+.26*abrasiveContact(wheel))
        const churn=clamp(Math.abs(slidingSpeed)*.086+spin*.64+locked*.37)
        const mist=waterFilm?(wheel.front?9:24)*(0.68+pace*0.87):loose?loose*((gravel?28:16)+churn*14):paver?paver*(5+churn*12):skid*31+burn*27+state.dirt*12
        const vapor=density*mist*(waterFilm?mistDetail:1)
        const wake=waterFilm&&!wheel.front?wakeSpread(sim,rival,flow,sideSign):0
        state.vapor+=vapor
        while(state.vapor>=1){
          state.vapor--
          const lag=linked?state.vapor/vapor:0
          source.lerpVectors(position,state.contact,lag)
          if(drainage){
            source.x+=drainage*position.dx;source.y+=drainage*position.dy;source.z+=drainage*position.dz
          }
          const spread=sideSign*(0.32+Math.random()*(1.37+pool*2.1))*(1+0.66*wake)-slidingSpeed*.047
          const drag=(0.012+Math.random()*0.073)*releaseSpeed*(1+0.31*wake)
          const dusty=loose||paver||state.dirt>0.38
          const gravelDust=dusty&&state.gravel
          const smokeHeat=wet||dusty?0:burn
          const dustAlpha=(gravelDust?.21:.145)+churn*.076
          const alpha=(waterFilm?(0.093+pace*0.056+pool*0.073)/Math.sqrt(mistDetail):wet?0.08:dusty?dustAlpha:0.128+smokeHeat*0.147)*(rival?0.75:1)
          const dustLift=(gravelDust?.29:-.14)+churn*.72
          const lift=0.48+Math.random()*0.87+(waterFilm?pace*0.98+wake*0.47:dusty?dustLift:smokeHeat*0.62)
          const duration=wet?.47:dusty?gravelDust?1.03:.57:.78+smokeHeat*.37
          const color=waterFilm?water:wet?mud:gravelDust?dust:dusty?soil:smoke
          const volume=rival&&waterFilm?alpha*2.42*clamp((speed-15)/25)/(scale*Math.sqrt(mistDetail)):0
          spray.emit(source,time-lag*dt,spread*headingWest-drag*headingEast,lift-drag*rollingSlope+spread*crossSlope,spread*headingEast+drag*headingWest,
            duration+Math.random()*0.39,0.46+Math.random()*0.44,color,alpha,0,0,volume,false,here)
        }
        if(waterFilm){
          const boiling=brakeSteam(wheel,sim.clock)
          const evaporation=Math.max(density,rate*.65)*boiling*14*detail
          state.steam+=evaporation
          while(state.steam>=1){
            state.steam--
            const lag=linked?state.steam/evaporation:0
            source.lerpVectors(position,state.contact,lag)
            const arc=Math.random()*Math.PI,disc=wheel.radius*(wheel.front?.49:.42)
            const across=sideSign*((wheel.tyreWidth??width)*.5+.016),along=Math.cos(arc)*disc
            source.x+=across*headingWest+along*headingEast;source.z+=across*headingEast-along*headingWest
            const height=wheel.radius+Math.sin(arc)*disc
            source.y+=height-.058+across*crossSlope+along*rollingSlope
            const spread=sideSign*(0.51+Math.random()*0.74)-slidingSpeed*.037,drag=rollingSpeed*(0.02+0.046*Math.random())
            const rise=0.68+0.84*boiling+Math.random()*0.48
            spray.emit(source,time-lag*dt,spread*headingWest-drag*headingEast,rise-drag*rollingSlope+spread*crossSlope,spread*headingEast+drag*headingWest,
              0.38+Math.random()*0.31,0.22+Math.random()*0.16,steam,0.11+boiling*0.12,0,0,0,false,here,height)
          }
          const flux=waterFlux(wheel,Math.hypot(forwardSpeed,crossSpeed),contact)
          const drops=density*(wheel.front?15:26)*(0.6+pace)*(rival?0.6:1)*(1+pool*0.86+crest*.48)*(.73+.54*clamp(flux/32))*detail
          const treadRate=car.type==='F'?Math.abs(wheel.rimSpeed||0):0
          const shedding=clamp((treadRate-5)/23)*(.33+.12*pool)
          state.drops+=drops
          while(state.drops>=1){
            state.drops--
            const lag=linked?state.drops/drops:0
            source.lerpVectors(position,state.contact,lag)
            const edge=drainage+sideSign*Math.random()*(1-loose)
            source.x+=position.dx*edge;source.y+=position.dy*edge;source.z+=position.dz*edge
            if(shedding&&Math.random()<shedding){
              const angle=.88+Math.random()*1.12,sine=Math.sin(angle),cosine=Math.cos(angle)
              const height=wheel.radius*(1-cosine),back=wheel.radius*sine*Math.sign(wheel.rimSpeed)
              source.x-=back*headingEast;source.z+=back*headingWest
              source.y+=height-.058-back*rollingSlope
              const throwSpeed=Math.min(4.25,treadRate*(.055+Math.random()*.06))
              const along=(rollingSpeed-wheel.rimSpeed*cosine)*.076
              const spread=sideSign*(.33+Math.random()*1.31)-slidingSpeed*.11
              debris(index,source,time-lag*dt,along*headingEast+spread*headingWest,throwSpeed*sine,spread*headingEast-along*headingWest,
                along*rollingSlope+spread*crossSlope,.008+Math.random()*.007,drop,.38+Math.random()*.21,.011,false,height+.013)
              continue
            }
            const spread=sideSign*(0.55+Math.random()*(1.4+pace*2+pool*3.2)+crest*.95)-slidingSpeed*.11,drag=releaseSpeed*(0.04+Math.random()*0.13)
            const rise=0.52+Math.random()*(1.22+pace*1.16+pool*0.95+spin*.61)+crest*.94
            source.y+=crest*.052
            debris(index,source,time-lag*dt,spread*headingWest-drag*headingEast,rise,spread*headingEast+drag*headingWest,spread*crossSlope-drag*rollingSlope,
              0.009+Math.random()*0.012,drop,0.28+Math.random()*0.26,0.008,false)
          }
        }
        const grit=rate*(loose?loose*(gravel?49:28):curb?curb*11:paver?paver*(3+churn*4):state.dirt*18)
        state.grit+=grit
        while(state.grit>=1){
          state.grit--
          const lag=linked?state.grit/grit:0
          source.lerpVectors(position,state.contact,lag)
          const edge=margin+(Math.random()*2-1)*(loose||1)
          source.x+=edge*position.dx;source.y+=edge*position.dy;source.z+=edge*position.dz
          const spread=(Math.random()-0.36)*sideSign*2.65-slidingSpeed*.13,drag=releaseSpeed*(0.05+Math.random()*0.15)
          const rise=0.85+Math.random()*(loose?(gravel?2.62:1.89)+churn*.88:1.54)
          const color=wet?mud:state.gravel||curb?stone:Math.random()<0.57?grass:mud
          debris(index,source,time-lag*dt,spread*headingWest-drag*headingEast,rise,spread*headingEast+drag*headingWest,spread*crossSlope-drag*rollingSlope,
            0.012+Math.random()*0.029,color,0.78,0,!wet&&color===stone)
        }
        state.contact.copy(position);state.rolling=true
      }
    }
    trails.update(time,wet?4.4:25);spray.update(time,sim)
  }
  return {update,dispose(){trails.dispose();spray.dispose();rain?.dispose()}}
}
