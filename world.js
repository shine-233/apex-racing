import * as T from 'three'
import {add,texture} from './models.js'
import {skyDome,pavement,fenceMap,generator} from './materials.js'
import {surroundings} from './scenery.js'
import {terrain,toeMowing} from './terrain.js'
import {foliage} from './foliage.js'
import {landmarks} from './landmarks.js'
import {trackside} from './trackside.js'
import {runningSurface,pitShoulder,pitSide,pitBounds,hasCatchFence,railInset,roadHeight,concreteWall,guardrailPaint,glenPaint,glenPost,glenCrown,glenTies,kerbDivisions,kerbProfile,shoulderLevel,lagunaGravel} from './surface.js'
import {raisedKerb,kerbScale} from './tyres.js'
import {corkscrewPaint,lagunaKerbColor,lagunaGravelEdge,lagunaShoulder,lagunaStripe,yellowLip,lipProfile,lipBands} from './laguna.js'
import {gridPosition} from './grid-position.js'
import {cars} from './catalog.js'
import {roadWater} from './reflections.js'
import {Reflector} from 'three/addons/objects/Reflector.js'

const studioMap=texture(2048,1024,ctx=>{
  const gradient=ctx.createLinearGradient(0,0,0,1024)
  for(const [position,color] of [[0,'#354253'],[0.34,'#8093a7'],[0.465,'#191e2c'],[0.51,'#111622'],[0.56,'#8a8f9c'],[1,'#222432']])gradient.addColorStop(position,color)
  ctx.fillStyle=gradient;ctx.fillRect(0,0,2048,1024)
  ctx.fillStyle='#fff'
  for(let col=0;col<4;col++){
    ctx.fillRect(col*512+17,133,440,120);ctx.fillRect(col*512+17,271,440,16)
    ctx.fillRect(col*512+67,383,382,27);ctx.fillRect(col*512+469,318,24,170)
  }
})
studioMap.mapping=T.EquirectangularReflectionMapping

export function showroom(){
  const scene=new T.Scene();scene.environment=studioMap;scene.environmentIntensity=1.36
  const light=new T.DirectionalLight(0xfff6e9,1.63);light.position.set(3,8,-4);scene.add(light)
  light.castShadow=true;light.shadow.mapSize.set(2048,2048)
  Object.assign(light.shadow.camera,{left:-3.5,right:3.5,top:3.5,bottom:-3.5,near:3,far:16})
  light.shadow.camera.updateProjectionMatrix();light.shadow.normalBias=0.003;light.shadow.bias=-0.00021
  const rim=new T.DirectionalLight(0xb9d7ff,1.72);rim.position.set(-4,4,3);scene.add(rim)
  scene.add(new T.HemisphereLight(0xfafcff,0x777f89,1.1))
  const floor=texture(1024,1024,ctx=>{
    const fade=ctx.createRadialGradient(512,512,20,512,512,510)
    fade.addColorStop(0,'#33405385');fade.addColorStop(0.58,'#4c586833');fade.addColorStop(1,'#63739400')
    ctx.fillStyle=fade;ctx.fillRect(0,0,1024,1024)
  })
  const ground=add(scene,new T.PlaneGeometry(14,13),new T.MeshBasicMaterial({map:floor,transparent:true,depthWrite:false}),0,0,0)
  ground.rotation.x=-Math.PI/2;ground.renderOrder=-4
  const shadow=add(scene,new T.PlaneGeometry(11,11),new T.ShadowMaterial({opacity:0.21,depthWrite:false}),0,0.001,0)
  shadow.rotation.x=-Math.PI/2;shadow.receiveShadow=true;shadow.renderOrder=-2
  const mirror=new Reflector(new T.PlaneGeometry(16,16),{textureWidth:768,textureHeight:512,multisample:0,shader:{
    ...Reflector.ReflectorShader,fragmentShader:`
      uniform sampler2D tDiffuse;
      varying vec4 vUv;
      void main(){
        vec2 coord=vUv.xy/vUv.w;
        vec4 sum=vec4(0.);
        for(int index=0;index<24;index++){
          float angle=float(index)*2.39996;
          vec2 delta=vec2(cos(angle)*0.0027,sin(angle)*0.0055)*sqrt(float(index));
          sum+=texture2D(tDiffuse,coord+delta);
        }
        sum/=24.;
        gl_FragColor=vec4(sum.rgb/max(sum.a,0.001),sum.a*0.175);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }})
  mirror.rotation.x=-Math.PI/2;mirror.position.y=0.002;mirror.renderOrder=-3
  mirror.material.transparent=true;mirror.material.depthWrite=false
  scene.add(mirror);scene.userData.mirror=mirror
  return scene
}

function generateEnvironment(){
  const grid=texture(1024,128,ctx=>{
    for(let row=0;row<4;row++)for(let col=0;col<32;col++){
      ctx.fillStyle=(row+col)%2?'#dadad4':'#37383a';ctx.fillRect(col*32,row*32,32,32)
    }
    for(let line=0;line<5900;line++){
      const across=(line*557.4527)%1024,depth=(line*31.72481)%128
      ctx.fillStyle=line%2?'#433e3c2b':'#ffffff0f';ctx.fillRect(across,depth,1,1+line%4)
    }
    for(const start of [238,455,590,785]){
      for(let line=0;line<44;line++){
        ctx.fillStyle='#292b2d19';ctx.fillRect(start+Math.sin(12.7*line)*18,0,0.6+line%3,128)
      }
    }
  })
  const boardFace=(value,dark=false,italian=false)=>texture(768,480,ctx=>{
    const random=generator(5162+value)
    ctx.scale(2,2)
    const backing=ctx.createLinearGradient(0,0,19,239)
    for(const [stop,shade] of [[0,'#d7dad8'],[0.06,'#f7f8f5'],[0.73,'#edefec'],[1,'#c7c3b7']])backing.addColorStop(stop,shade)
    ctx.fillStyle=dark?'#12191c':backing;ctx.fillRect(0,0,384,240)
    ctx.fillStyle=dark?'#fdfefb':'#14171d';ctx.strokeStyle=dark?'#171c1f':ctx.fillStyle;ctx.lineWidth=7;ctx.strokeRect(8,8,368,224)
    if(italian){
      ctx.strokeStyle='#101419';ctx.lineWidth=32;ctx.lineJoin='round';ctx.lineCap='butt'
      const digits=String(value)
      for(const [index,digit] of [...digits].entries()){
        ctx.save();ctx.translate(192+(index-(digits.length-1)/2)*108,120)
        ctx.beginPath()
        if(digit==='0'){
          ctx.moveTo(-31,-42);ctx.bezierCurveTo(-31,-85,31,-85,31,-42)
          ctx.lineTo(31,42);ctx.bezierCurveTo(31,85,-31,85,-31,42);ctx.closePath()
        }else if(digit==='1'){
          ctx.moveTo(-31,-40);ctx.lineTo(8,-74);ctx.lineTo(8,87)
        }else{
          ctx.moveTo(42,-71);ctx.lineTo(-26,-71);ctx.lineTo(-30,-3)
          ctx.bezierCurveTo(-14,-20,31,-22,31,14);ctx.lineTo(31,44)
          ctx.bezierCurveTo(31,82,-31,86,-31,41)
        }
        ctx.stroke();ctx.restore()
      }
      for(const along of [14,222]){
        ctx.fillStyle='#d2cec5';ctx.fillRect(15,along,354,3)
        ctx.fillStyle='#ffffff';ctx.fillRect(15,along,354,1)
      }
    }else{
      ctx.textAlign='center';ctx.font='900 174px Arial';ctx.fillText(value,192,183,342)
    }
    for(let row=0;row<240;row+=3){
      ctx.fillStyle=row%2?'#6a74790e':'#ffffff18'
      ctx.fillRect(0,row,384,0.61)
    }
    for(const east of [21,363])for(const up of [21,219]){
      const fastener=ctx.createRadialGradient(east-1,up-1,0,east,up,3.7)
      fastener.addColorStop(0,'#f1f3f0');fastener.addColorStop(0.52,'#9fa6a7');fastener.addColorStop(1,'#373f45')
      ctx.fillStyle=fastener;ctx.beginPath();ctx.arc(east,up,3.7,0,Math.PI*2);ctx.fill()
      ctx.fillStyle='#202d34';ctx.fillRect(east-1.7,up-0.42,3.4,0.84)
    }
    for(let speck=0;speck<970;speck++){
      const size=0.31+random()**3*1.64
      ctx.fillStyle=speck%6?'#604a3241':'#19212655'
      ctx.fillRect(random()*384,240-110*random()**3,size,size*0.72)
    }
  })
  return {asphalt:pavement(),grass:pavement(true),chain:fenceMap(),grid,boards:[50,100,150].map(value=>boardFace(value)),boardFace}
}
let environment
const flat=(color,map=null)=>new T.MeshLambertMaterial({color,map,side:T.DoubleSide})

function bakuAsphalt(path){
  const turns=path.track.landmarks
  const repairs=[
    [turns[1].exit+83,-1,51,2.9],[turns[3].entry-35,-1,31,2.1],
    [turns[6].exit+61,-1,41,2.7],[turns[11].distance,1,25,2.3],
    [turns[13].distance,-1,37,2.8],[turns[13].exit+102,-1,59,3.1],
    [turns[17].distance,-1,48,2.4]
  ]
  return repairs.map(([station,side,length,width])=>{
    const span=path.get(Math.round(station/path.step)).width
    const center=side*(span-.44-width/2)
    return `if(abs(repairStation-${station.toFixed(3)})<${(length/2+.36).toFixed(3)}){
      vec2 delta=vec2((trackUV.x*2.-1.)*${span.toFixed(3)}-(${center.toFixed(3)}),repairStation-${station.toFixed(3)});
      vec2 border=abs(delta)-vec2(${(width/2).toFixed(3)},${(length/2).toFixed(3)});
      float aggregate=texture2D(map,vMapUv*2.64).r;
      float edge=max(border.x,border.y)+.013*sin(delta.y*19.)+.026*sin(delta.y*3.6)+.23*(aggregate-.092);
      float blend=max(.009,fwidth(repairStation)*.16);
      newTarmac=1.-smoothstep(-blend,blend,edge);
      float joint=1.-smoothstep(0.,.042+blend,abs(edge+.008));
      diffuseColor.rgb*=mix(vec3(1.),vec3(.70,.72,.76)+.4*aggregate,newTarmac)*(1.-.38*joint);
    }`
  }).join('\n')
}

function bakuWalkway(wet){
  const random=generator(1472)
  const map=texture(768,768,context=>{
    context.fillStyle='#675e53';context.fillRect(0,0,768,768)
    for(let column=0;column<12;column++)for(let row=-1;row<8;row++){
      const left=column*64,top=(row+.5*(column%2))*96,shade=148+random()*29
      context.fillStyle=`rgb(${shade+12},${shade+3},${shade-12})`
      context.fillRect(left+.8,top+.7,62.6,94.5)
      context.fillStyle='#ffeac677';context.fillRect(left+1,top+1,1.8,93)
      context.fillStyle='#755c4545';context.fillRect(left+61,top+2,2,92)
    }
    for(let grain=0;grain<48000;grain++){
      context.fillStyle=grain%3?'#392e2527':'#ffeecb37'
      context.fillRect(random()*768,random()*768,.5+random()*2.8,.8+random()*1.7)
    }
    context.fillStyle='#4e493e';context.fillRect(25,0,28,768)
    for(let slot=0;slot<192;slot++){
      context.fillStyle='#272829';context.fillRect(27,slot*4,24,2)
      context.fillStyle='#998f77';context.fillRect(27,slot*4+2,24,.9)
    }
    for(let row=0;row<8;row++){
      context.fillStyle='#342d21';context.fillRect(25,row*96,28,3)
      context.fillStyle='#b9ab8a';context.fillRect(25,row*96+3,28,1.5)
    }
  })
  map.wrapS=map.wrapT=T.RepeatWrapping
  return new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.016,roughness:wet?.47:.81,side:T.DoubleSide})
}

function glenApron(asphalt,wet){
  const {origin,slope,inner,outer,bands,branch}=glenPaint
  const pigments=['blue','red','red','yellow','yellow']
  const bars=bands.map(([first,last],index)=>`${pigments[index]}Cover+=max(0.,min(exitEdge,${last.toFixed(2)})-max(entryEdge,${first.toFixed(2)}));`).join('\n')
  const material=new T.MeshStandardMaterial({map:asphalt,bumpMap:asphalt,bumpScale:.007,roughness:wet?.37:.81,side:T.DoubleSide,color:wet?0x868997:0xc6c5c1})
  material.customProgramCacheKey=()=>wet?'glen-apron-wet':'glen-apron-dry'
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 apronRoad, apronWorld;\n'+shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
      apronRoad=uv*12.;
      apronWorld=position.xz;`)
    shader.fragmentShader=`varying vec2 apronRoad, apronWorld;
      float glenSpin(vec2 delta,float radius,float trackWidth,vec2 clipAxis,float pixel){
        float separation=abs(length(delta)-radius);
        float tread=abs(separation-trackWidth*.5);
        float mark=clamp((.113-tread)/pixel+.5,0.,min(1.,.226/pixel));
        float feather=smoothstep(-radius*.37,radius*.63,dot(delta,clipAxis));
        return mark*feather;
      }
      float glenScrub(float offset,float width,float pixel){
        float shoulder=abs(abs(offset)-width*.5);
        return clamp((.115-shoulder)/pixel+.5,0.,min(1.,.23/pixel));
      }\n`+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      float across=abs(apronRoad.x);
      float station=apronRoad.y;
      vec2 footprint=fwidth(vec2(across,station));
      vec2 worldPixel=fwidth(apronWorld);
      float bandPixel=max(.04,fwidth(station+across*${slope}));
      float pitchScale=mix(3.22,4.31,smoothstep(1930.,1950.,station)*(1.-smoothstep(2100.,2130.,station)));
      float strip=across/pitchScale+.006*sin(.51*station);
      float outerCut=smoothstep(4.,14.,across)*(1.-smoothstep(387.,447.,station))*smoothstep(317.,344.,station);
      float paver=dot(apronWorld-vec2(11.31,-383.78),vec2(-.222,.975))/3.67;
      float seam=abs(fract(strip+.5)-.5);
      float pixel=max(.002,fwidth(strip));
      float seamWeight=(1.-smoothstep(.002,.007+pixel,seam))*min(1.,.025/pixel);
      float stripTone=.95+.07*sin(floor(strip)*16.21);
      float repair=0.,paintCover=0.,rubberCover=0.;
      if(outerCut>0.){
        float pitch=max(.004,dot(worldPixel,vec2(.222,.975))/3.67);
        float cut=abs(fract(paver+.5)-.5);
        seamWeight=mix(seamWeight,(1.-smoothstep(.002,.006+pitch,cut))*min(1.,.019/pitch),outerCut);
        stripTone=mix(stripTone,.965+.033*sin(floor(paver)*9.53),outerCut);
        vec2 turn=apronWorld-vec2(11.31,-383.78);
        float blur=max(.045,max(worldPixel.x,worldPixel.y));
        rubberCover=.24*glenSpin(turn,7.47,1.56,vec2(.96,-.28),blur);
        rubberCover+=.18*glenSpin(turn-vec2(1.23,.52),8.84,1.61,vec2(-.75,-.66),blur);
        rubberCover+=.19*glenSpin(turn-vec2(4.83,2.14),6.13,1.5,vec2(.84,.54),blur);
        rubberCover+=.16*glenSpin(turn-vec2(22.89,29.96),33.27,1.64,vec2(-.56,-.83),blur);
        rubberCover*=outerCut;
      }
      if(apronRoad.x>0.&&station>1935.&&station<2055.){
        float bend=(station-1997.)*.031;
        float trackout=across-3.34+1.63*bend*bend;
        float blur=max(.053,footprint.x+.102*abs(bend)*footprint.y);
        float fade=smoothstep(1935.,1954.,station)*(1.-smoothstep(2034.,2055.,station));
        float marks=.15*glenScrub(trackout,1.52,blur);
        marks+=.24*glenScrub(trackout+.49-.18*bend,1.65,blur);
        marks+=.18*glenScrub(trackout+.93+.27*bend,1.54,blur);
        marks+=.16*glenScrub(trackout-1.21-.59*bend,1.62,blur);
        marks+=.09*(1.-smoothstep(.42,2.13+blur,abs(trackout+.4)));
        rubberCover=marks*fade;
      }
      if(apronRoad.x<0.&&station>4998.&&station<5088.){
        float run=station-5031.;
        float entry=across-4.13+.0094*run*run;
        float exitLap=run-14.5;
        float drift=across-6.7+.0071*exitLap*exitLap;
        float blur=max(.045,footprint.x+.0188*abs(run)*footprint.y);
        float spread=max(.045,footprint.x+.0142*abs(exitLap)*footprint.y);
        float light=smoothstep(4998.,5010.,station)*(1.-smoothstep(5060.,5088.,station));
        float marks=.14*glenScrub(entry,1.54,blur)+.09*glenScrub(entry+.82-.071*run,1.47,blur);
        marks+=.17*glenScrub(drift,1.59,spread)+.11*glenScrub(drift-.57+.044*exitLap,1.63,spread);
        rubberCover=light*(marks+.069*(1.-smoothstep(.64,2.6+spread,abs(drift+.31))));
        float patchEdge=across-6.4+.075*run;
        float line=max(.018,footprint.x+.075*footprint.y);
        repair=light*smoothstep(-line,line,patchEdge);
        stripTone*=1.-.105*repair;
        seamWeight=max(seamWeight,light*clamp((.021-abs(patchEdge))/line+.5,0.,min(1.,.042/line)));
      }
      diffuseColor.rgb*=stripTone*(1.-rubberCover);
      if(apronRoad.x>0.&&station>1947.&&station<1982.){
        float shift=(across-${inner.toFixed(1)})*${slope};
        float span=min(across-7.5,26.4-across);
        float pass=station-1956.+shift;
        float boundary=min(span,min(pass,21.2-pass));
        float shade=.68+.067*floor(pass/8.5);
        float feather=max(.035,.5*max(footprint.x,bandPixel));
        repair=smoothstep(-feather,feather,boundary);
        diffuseColor.rgb*=mix(1.,shade,repair);
      }
      diffuseColor.rgb*=1.-.42*seamWeight;
      if(apronRoad.x>0.&&station>1968.&&station<2010.){
        float drift=station-${origin.toFixed(1)}+(across-${inner.toFixed(1)})*${slope};
        float feather=max(.022,.5*footprint.x);
        float ends=smoothstep(-feather,feather,min(across-${inner.toFixed(1)},${outer.toFixed(1)}-across));
        float entryEdge=drift-.5*bandPixel,exitEdge=drift+.5*bandPixel;
        float blueCover=0.,redCover=0.,yellowCover=0.;
        ${bars}
        paintCover=(blueCover+redCover+yellowCover)*ends/bandPixel;
        vec3 pigment=blueCover*vec3(.025,.187,.49)+redCover*vec3(.53,.039,.021)+yellowCover*vec3(.84,.611,.184);
        diffuseColor.rgb=diffuseColor.rgb*(1.-.89*paintCover)+pigment*(.68+diffuseColor.r*2.7)*(.89*ends/bandPixel);
      }
      vec2 branchPosition=apronWorld-vec2(${branch.east},${branch.south});
      vec2 stripeSpan=vec2(${branch.eastSpan},${branch.southSpan});
      vec2 stripeAxis=normalize(stripeSpan);
      float stripeAlong=dot(stripeAxis,branchPosition);
      float stripeCross=dot(vec2(-stripeAxis.y,stripeAxis.x),branchPosition);
      float stripePixel=max(.003,fwidth(stripeCross));
      float stripeEnd=max(.003,fwidth(stripeAlong));
      if(apronRoad.x>0.&&station>${branch.start.toFixed(1)}&&station<${branch.end.toFixed(1)}){
        float taper=clamp(min(stripeAlong,length(stripeSpan)-stripeAlong)/stripeEnd+.5,0.,1.);
        paintCover=taper*clamp((${branch.halfWidth}-abs(stripeCross))/stripePixel+.5,0.,min(1.,${2*branch.halfWidth}/stripePixel));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.69,.68,.61)*(.64+diffuseColor.r*3.),paintCover*.86);
      }`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor*(1.-.11*repair-.22*rubberCover),${wet?'.31':'.76'},paintCover);`)
  }
  return material
}

const glenWeave=(glenTies[1]-glenTies[0])*3
function glenWireMap(){
  const map=texture(576,576,context=>{
    for(let across=0;across<576;across+=36){
      context.fillStyle='#34404ac7';context.fillRect(across+11,0,1.38,576)
      context.fillStyle='#838889af';context.fillRect(across+12.38,0,.47,576)
    }
    for(let along=0;along<576;along+=48){
      context.fillStyle='#2f363ebb';context.fillRect(0,along+21,576,1.16)
      context.fillStyle='#8d939797';context.fillRect(0,along+22.16,576,.49)
    }
    for(let cable=0;cable<3;cable++){
      const across=96+cable*192
      context.fillStyle='#28323e';context.fillRect(across-2.45,0,4.9,576)
      context.fillStyle='#768591';context.fillRect(across+.74,0,1.03,576)
      for(let along=21;along<576;along+=48){
        context.fillStyle='#37414a';context.fillRect(across-3.45,along-2,6.9,6)
        context.fillStyle='#9aa5a6';context.fillRect(across-3.23,along,6.46,1.22)
      }
    }
  })
  map.wrapS=map.wrapT=T.RepeatWrapping
  return map
}

export function glenFence(scene,path,side,fence,shadow,quality,rows=barrierRows(path)[side]){
  const arc=quality>.8?glenCrown:glenCrown.filter((_,index)=>index%2===0)
  const profile=[{height:1.02,inset:0,length:-2.73},...arc]
  const positions=[],uv=[],indices=[],ropes=[],links=[]
  for(let index=0;index<=path.count;index++){
    const post=glenPost(path,index,side)
    if(!post)continue
    const across=Math.sin(post.heading),along=Math.cos(post.heading)
    for(const [row,{height,inset,length}] of profile.entries()){
      const vertex=positions.length/3
      positions.push(post.east+across*inset,post.up+height,post.south+along*inset)
      uv.push((length+3.75-glenTies[0])/glenWeave+1/6,rows[index].weave)
      if(!row||!index||!post.before)continue
      const prior=vertex-profile.length
      indices.push(prior-1,prior,vertex-1,prior,vertex,vertex-1)
    }
    for(const point of [arc[0],arc.at(-1)]){
      const vertex=ropes.length/3
      for(const rise of [-.023,.023])ropes.push(post.east+across*point.inset,post.up+point.height+rise,post.south+along*point.inset)
      if(index&&post.before)links.push(vertex-4,vertex-3,vertex,vertex-3,vertex+1,vertex)
    }
  }
  return fenceMeshes(scene,fence,shadow,positions,uv,indices,ropes,links,`glen-fence-mesh-${side}`,`glen-fence-wire-${side}`)
}

function fenceMeshes(scene,fence,shadow,positions,uv,indices,ropes,links,netName,cableName){
  const surface=new T.BufferGeometry(),cables=new T.BufferGeometry()
  surface.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  surface.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  surface.setIndex(indices);surface.computeVertexNormals()
  cables.setAttribute('position',new T.Float32BufferAttribute(ropes,3))
  cables.setIndex(links);cables.computeVertexNormals()
  const mesh=add(scene,surface,fence),wire=add(scene,cables,shadow)
  mesh.name=netName
  wire.name=cableName
  return mesh
}

export function barrierRows(path){
  const walls={}
  const glen=path.track.id==='US5'
  for(const side of [-1,1]){
    const rows=path.points.map(point=>{
      const offset=side*(point.width+5.52-railInset(point,side))
      const top=glen?0:roadHeight(point,offset-.41*side,path.track.width+5.52)+4.52
      return {east:point.x+point.rx*offset,up:roadHeight(point,offset,path.track.width+5.52),south:point.z+point.rz*offset,offset,point,top}
    })
    rows.push({...rows[0]})
    let distance=0
    for(const [serial,row] of rows.entries()){
      if(serial){
        const prior=rows[serial-1]
        distance+=Math.hypot(row.east-prior.east,row.up-prior.up,row.south-prior.south)
      }
      row.distance=distance
    }
    const panels=Math.round(distance/(glen?12:25.6)),weaves=Math.round(distance/(glen?glenWeave:1.55))
    for(const row of rows){
      row.panel=row.distance/distance*panels
      row.weave=row.distance/distance*weaves
    }
    walls[side]=rows
  }
  return walls
}

export function montereyFence(scene,side,rows,fence,shadow){
  const positions=[],uv=[],indices=[],ropes=[],links=[]
  for(const [index,{east,up,south,top,point,weave}] of rows.entries()){
    const topEast=east-.41*side*point.rx,topSouth=south-.41*side*point.rz
    const crown=Math.hypot(.41,top-up-3.75)
    positions.push(east,up+1.02,south,east,up+3.75,south,topEast,top,topSouth)
    uv.push(0,weave,2.73/1.55,weave,(2.73+crown)/1.55,weave)
    ropes.push(east,up+3.71,south,east,up+3.76,south,topEast,top-.03,topSouth,topEast,top+.02,topSouth)
    if(!index)continue
    const base=(index-1)*3,lower=(index-1)*4
    for(const start of [base,base+1])indices.push(start,start+1,start+3,start+1,start+4,start+3)
    for(const start of [lower,lower+2])links.push(start,start+1,start+4,start+1,start+5,start+4)
  }
  return fenceMeshes(scene,fence,shadow,positions,uv,indices,ropes,links,`monterey-net-${side}`,`monterey-cable-${side}`)
}

function steelReflections(geometry){
  const {position,normal}=geometry.attributes
  const start=new T.Vector3(),end=new T.Vector3()
  for(let first=0;first<position.count;first+=4){
    const next=(first+4)%position.count
    for(let side=0;side<2;side++){
      const left=first+2+side,right=next+side
      if(!start.fromBufferAttribute(position,left).equals(end.fromBufferAttribute(position,right)))continue
      start.fromBufferAttribute(normal,left);end.fromBufferAttribute(normal,right)
      if(start.dot(end)<.95)continue
      start.add(end).normalize()
      normal.setXYZ(left,start.x,start.y,start.z)
      normal.setXYZ(right,start.x,start.y,start.z)
    }
  }
}

function glenSteel(wet){
  const random=generator(52819)
  const map=texture(192,2048,context=>{
    const wash=context.createLinearGradient(0,0,192,0)
    for(const [across,tint] of [[0,'#c2c3c1'],[.15,'#e2e1df'],[.42,'#fbfbfb'],[.88,'#f5f5f3'],[1,'#d1d1ce']])wash.addColorStop(across,tint)
    context.fillStyle=wash;context.fillRect(0,0,192,2048)
    for(let fleck=0;fleck<4600;fleck++){
      context.fillStyle=fleck%3?'#5b4c3e19':'#22232715'
      context.fillRect(random()*192,random()*2048,.3+random()**4*2.8,.35+random()*1.4)
    }
    for(let run=0;run<124;run++){
      const width=.31+random()**3*1.7
      context.fillStyle=run%3?'#3e424809':'#2727270e'
      context.fillRect(0,random()*2048,14+random()**2*169,width)
    }
    for(let scrape=0;scrape<16;scrape++){
      const across=6+random()*160,along=random()*2048,span=21+random()**2*374
      const drift=(random()-.5)*28
      for(let streak=0;streak<13;streak++){
        const left=across+(random()-.5)*13,length=span*(.28+.72*random())
        context.strokeStyle=streak%3?'#1c222924':'#77726d15'
        context.lineWidth=.5+random()*2.7
        for(const start of [along,along-2048]){
          context.beginPath();context.moveTo(left,start)
          context.quadraticCurveTo(left+drift*.31,start+length*.58,left+drift,start+length)
          context.stroke()
        }
      }
    }
  })
  map.wrapT=T.RepeatWrapping
  function material(color){
    const paint=new T.MeshStandardMaterial({color,map,metalness:.064,roughness:wet?.26:.51,side:T.DoubleSide})
    paint.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
        attribute float splice;
        varying float spliceDistance;`).replace('#include <begin_vertex>',`#include <begin_vertex>
        spliceDistance=splice;`)
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
        varying float spliceDistance;`).replace('#include <map_fragment>',`#include <map_fragment>
        float footprint=max(.0004,fwidth(spliceDistance));
        float jointShade=1.-smoothstep(.005-footprint,.005+footprint,abs(spliceDistance));
        float jointLip=1.-smoothstep(.002-footprint,.002+footprint,abs(spliceDistance-.008));
        float jointDetail=1.-smoothstep(.008,.045,footprint);
        float steelScuff=clamp(1.-diffuseColor.g/max(.001,diffuse.g),0.,1.);
        diffuseColor.rgb*=1.+(.26*jointLip-.41*jointShade)*jointDetail;`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+.31*steelScuff+jointDetail*(.19*jointShade-.065*jointLip),.15,.97);`)
    }
    return paint
  }
  const face=material(guardrailPaint('US5')),fold=material(0x316398)
  face.addEventListener('dispose',()=>map.dispose())
  return {face,fold}
}

export function corkscrewMaterial(settings){
  const {wet,quality}=settings,random=generator(24652511)
  const width=128,height=2048
  const paint=new Uint8Array(width*height*4)
  const relief=quality>.8?new Uint8Array(width*height*2):null
  const start=corkscrewPaint[0][0],extent=corkscrewPaint.at(-1)[0]-start
  const arcs=[[39,.49,.0017,.087,.28],[54,.89,.0024,.108,.39],[58,.55,.0021,.097,.3],
    [69,1.26,.0036,.109,.56],[71,1.51,.0032,.098,.3],[77,.67,.0026,.13,.28],
    [88,1.18,.0031,.115,.17],[97,.56,.0036,.11,.48],[112,.38,.0029,.105,.21]]
  const centers=new Float32Array(arcs.length)
  let section=1
  for(let row=0;row<height;row++){
    const along=(row+.5)/height*extent
    while(corkscrewPaint[section][0]<start+along)section++
    const [from,inner]=corkscrewPaint[section-1],[to,outer]=corkscrewPaint[section]
    const boundary=inner+(outer-inner)*(start+along-from)/(to-from)-lagunaShoulder
    for(let index=0;index<arcs.length;index++){
      const arc=arcs[index]
      centers[index]=arc[1]-arc[2]*(along-arc[0])**2+.013*Math.sin(along*1.2+index)
    }
    const wash=4*Math.sin(.42*along)+3*Math.sin(.83*along)
    for(let column=0;column<width;column++){
      const across=(column+.5)*2/width,pixel=row*width+column
      const grain=random()-random(),noise=random(),dust=Math.max(0,Math.min(1,1-(boundary-across)*6))
      let rubber=0
      for(let index=0;index<centers.length;index++){
        const distance=Math.abs(across-centers[index]),half=arcs[index][3]
        if(distance>half+.025)continue
        const groove=Math.abs(distance-half*.56)<.011?.42:1
        rubber+=arcs[index][4]*groove*Math.min(1,(half+.025-distance)*20)
      }
      const chipped=noise<.009+.074*dust+.043*Math.max(0,1-across*8)+rubber*.12
      const tone=grain*31+wash,fade=1-Math.min(.73,rubber*(.88+grain*.34))
      paint[pixel*4]=(chipped?145+tone:58+tone+dust*38)*fade
      paint[pixel*4+1]=(chipped?140+tone:161+tone-dust*14)*fade
      paint[pixel*4+2]=(chipped?131+tone:135+tone-dust*19)*fade
      paint[pixel*4+3]=255
      if(relief){
        relief[pixel*2]=(chipped?87:158)+grain*48
        relief[pixel*2+1]=chipped?254:217+grain*17-rubber*19
      }
    }
  }
  function layer(data,format){
    const map=new T.DataTexture(data,width,height,format)
    map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter
    map.generateMipmaps=true;map.anisotropy=8;map.needsUpdate=true
    map.repeat.set(extent*.5,1);map.offset.set(-lagunaShoulder*.5,-start/extent)
    return map
  }
  const map=layer(paint,T.RGBAFormat),detail=relief?layer(relief,T.RGFormat):null
  map.colorSpace=T.SRGBColorSpace
  const material=new T.MeshStandardMaterial({map,bumpMap:detail,bumpScale:wet?.0016:.003,roughnessMap:detail,
    roughness:(wet?.31:.76)*(detail?255/217:1),side:T.DoubleSide,color:wet?0xbac7c6:0xffffff})
  material.addEventListener('dispose',()=>{map.dispose();detail?.dispose()})
  return material
}

function montereyPaving(settings){
  const size=settings.quality>.8?512:256,random=generator(84931)
  const relief=new Uint8Array(size*size)
  for(let pixel=0;pixel<relief.length;pixel++)relief[pixel]=128+73*(random()-random())
  const layer=new T.DataTexture(asphaltAggregate(relief,size),size,size,T.RGFormat)
  layer.wrapS=layer.wrapT=T.RepeatWrapping
  layer.minFilter=T.LinearMipmapLinearFilter;layer.magFilter=T.LinearFilter
  layer.generateMipmaps=true;layer.anisotropy=4;layer.needsUpdate=true
  layer.repeat.setScalar(6.7/2.31)
  const material=new T.MeshStandardMaterial({map:layer,bumpMap:settings.quality>.8?layer:null,bumpScale:settings.wet?.0015:.003,roughness:settings.wet?.45:.86,side:T.DoubleSide})
  material.addEventListener('dispose',()=>layer.dispose())
  return material
}

function finishMontereyPaving(mesh,path,wet){
  const {geometry,material}=mesh,{uv,position}=geometry.attributes
  const profile=new Float32Array(uv.count*3),local=new Float32Array(uv.count*2)
  const hairpin=path.get(Math.round(459/path.step)),last=path.get(Math.round(3290/path.step))
  for(let pair=0;pair<uv.count;pair+=2){
    const extent=(uv.getX(pair+1)-uv.getX(pair))*6.7
    const origin=uv.getY(pair)*6.7>3000?last:hairpin
    for(let index=pair;index<pair+2;index++){
      profile[index*3]=uv.getY(index)*6.7
      profile[index*3+1]=index===pair?0:extent
      profile[index*3+2]=index===pair?extent:0
      const east=position.getX(index)-origin.x,south=position.getZ(index)-origin.z
      local[index*2]=east*origin.rz-south*origin.rx
      local[index*2+1]=east*origin.rx+south*origin.rz-origin.width-lagunaShoulder
      uv.setXY(index,position.getX(index)/6.7,position.getZ(index)/6.7)
    }
  }
  geometry.setAttribute('apronProfile',new T.BufferAttribute(profile,3))
  geometry.setAttribute('apronPlane',new T.BufferAttribute(local,2))
  material.customProgramCacheKey=()=>`monterey-paving-${wet}`
  material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec3 apronProfile; attribute vec2 apronPlane; varying vec3 paving; varying vec2 planeXY;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      paving=apronProfile; planeXY=apronPlane;`)
    shader.fragmentShader='varying vec3 paving; varying vec2 planeXY;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      bool finalTurn=paving.x>3000.;
      float station=paving.x-(finalTurn?3290.:459.);
      float grain=clamp(.5+1.61*(sampledDiffuseColor.g-.5)+.36*(sampledDiffuseColor.r-.5),0.,1.);
      float contour=.12*sin(station*1.04)+.055*sin(station*3.81)+.29*grain;
      float dust=1.-smoothstep(-.18,.54,paving.z-contour);
      float radius=finalTurn?19.2:36.8;
      float depth=length(planeXY+vec2(0.,radius))-radius;
      float tread=abs(abs(depth-(finalTurn?2.17:3.52))-.81);
      float scuff=abs(abs(length(planeXY+vec2(-2.3,radius+2.1))-radius-(finalTurn?6.29:6.72))-.76);
      float width=max(.006,.5*fwidth(depth));
      float grooves=smoothstep(.006,.013+width,abs(tread-.082));
      float print=(1.-smoothstep(.105-width,.162+width,tread))*(.22+.12*grooves)+(1.-smoothstep(.09-width,.149+width,scuff))*.19;
      print*=smoothstep(0.,.54,paving.y)*(1.-dust)*(.39+.61*grain)*(1.-smoothstep(.13,.58,width));
      float mottling=sin(dot(planeXY,vec2(.92,1.72)))*sin(dot(planeXY,vec2(2.53,-.71)));
      vec3 aggregate=vec3(.32,.316,.295)*(.73+.55*grain+.042*mottling);
      vec3 sand=vec3(.46,.356,.229)*(.81+.55*grain);
      diffuseColor.rgb=mix(aggregate,sand,dust)*(1.-print)*${wet?'.51':'1.'};`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+.13*dust-.31*print,.17,.99);`)
  }
}

function montereyGravel(wet){
  const random=generator(1957)
  const map=texture(512,512,context=>{
    const pixels=context.createImageData(512,512)
    for(let row=0;row<512;row++)for(let column=0;column<512;column++){
      const index=(row*512+column)*4
      const along=row*Math.PI/256,across=column*Math.PI/256
      const comb=22*across+Math.sin(along*3)*.58
      const value=156+Math.sin(comb)*12+Math.sin(across*4)*8+(random()-random())*57
      pixels.data[index]=value+20;pixels.data[index+1]=value+3;pixels.data[index+2]=value-25;pixels.data[index+3]=255
    }
    context.putImageData(pixels,0,0)
    for(let pebble=0;pebble<13870;pebble++){
      const left=random()*512,top=random()*512,size=.6+random()**2*3.6
      for(let east=left;east+size>0;east-=512)for(let south=top;south+.9+size*.71>0;south-=512){
        context.fillStyle='#51372683';context.fillRect(east,south+.9,size,size*.71)
        context.fillStyle=pebble%3?'#e9d8b99d':'#817465aa';context.fillRect(east,south,size,size*.64)
      }
    }
  })
  map.userData.owned=true
  map.wrapS=map.wrapT=T.RepeatWrapping
  const material=new T.MeshStandardMaterial({map,color:wet?0xbcb7b3:0xffffff,bumpMap:map,bumpScale:.019,roughness:wet?.73:.97,side:T.DoubleSide})
  material.customProgramCacheKey=()=> 'runoff-gravel'
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
      float rake=.036*sin(uv.y*.774)+.061*sin(uv.y*.317+uv.x*.258);
      vMapUv.x+=rake;
      vBumpMapUv.x+=rake;`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      vec2 rakeUv=vMapUv*2.65;
      float lane=rakeUv.x+.138*sin(.183*rakeUv.y)+.043*sin(.74*rakeUv.y);
      float rolled=abs(fract(lane/2.78+.5)-.5)*2.78;
      float feather=max(.024,.55*fwidth(lane));
      float tread=1.-smoothstep(.068-feather,.068+feather,abs(rolled-.81));
      tread*=min(1.,.073/feather)*smoothstep(.18,.84,sin(.071*rakeUv.y+.183*lane));
      float dust=sin(.734*lane+.116*rakeUv.y)*sin(.241*rakeUv.y-.227*lane);
      diffuseColor.rgb*=1.+.105*dust-.154*tread;`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor*=1.-.082*tread;`)
  }
  return material
}

function concreteShades(context,width){
  const colors=['#7b778022','#797e7209','#78544612','#594c3229']
  for(const [index,color] of colors.entries()){
    context.fillStyle=color
    context.fillRect(0,index*512,width,512)
  }
}

function daytonaWall(length,monterey=false,wet=false,back=false,detail=false){
  const random=generator(1959)
  const scale=back?.5:1
  const map=texture(128*scale,2048*scale,ctx=>{
    ctx.scale(scale,scale)
    ctx.fillStyle='#f3f3f1';ctx.fillRect(0,0,128,2048)
    for(let start=0;start<2048;start+=512){
      ctx.fillStyle='#8f9697';ctx.fillRect(0,start,128,2)
      ctx.fillStyle='#c2c3bc';ctx.fillRect(0,start+2,128,2)
      for(const height of [24,53,81,111])for(const shift of [9,502]){
        ctx.fillStyle='#858985';ctx.fillRect(height,start+shift,3,3)
        ctx.fillStyle='#d4d3c6';ctx.fillRect(height,start+shift,2,2)
      }
    }
    if(!back)for(let rub=0;rub<12;rub++){
      const station=random()*2048,level=23+random()*55,travel=random()*243+61
      const rise=random()*24-12
      for(let streak=0;streak<27;streak++){
        const start=level+random()*12
        ctx.strokeStyle=streak%4?'#221f1f13':'#58535134';ctx.lineWidth=.53+random()*1.6
        ctx.beginPath();ctx.moveTo(start,station+random()*travel*.43)
        ctx.quadraticCurveTo(start+rise*.29,station+travel*.58,start+rise,station+travel*(.7+.3*random()));ctx.stroke()
      }
    }
    for(let speck=0;speck<9300;speck++){
      ctx.fillStyle=speck%2?'#59575034':'#ffffff85'
      ctx.fillRect(random()*128,random()*2048,1,1+random()*3)
    }
    if(monterey){
      concreteShades(ctx,128)
      const dust=ctx.createLinearGradient(0,0,128,0)
      dust.addColorStop(0,wet?'#564e43ac':'#8163458d')
      dust.addColorStop(.21,wet?'#7466554e':'#997f6226')
      dust.addColorStop(.42,'#b28d5e00');dust.addColorStop(.94,'#a6906600')
      dust.addColorStop(1,'#92846040')
      ctx.fillStyle=dust;ctx.fillRect(0,0,128,2048)
      for(let pore=0;pore<3700;pore++){
        const level=2+random()*124,station=random()*2048,radius=.3+random()**4*1.4
        ctx.fillStyle='#6b625631';ctx.beginPath();ctx.arc(level,station,radius,0,2*Math.PI);ctx.fill()
        ctx.fillStyle='#ffffffa3';ctx.fillRect(level-radius,station-.5,radius*.63,1)
      }
      for(let start=0;start<2048;start+=512){
        for(let chip=0;chip<46;chip++){
          const level=random()*128,station=start+(random()-.5)*4
          ctx.fillStyle=chip%2?'#504e465e':'#837e7464'
          ctx.fillRect(level,station,.55+random()*3.8,.76+random()**2*4.2)
        }
        for(const height of [24,53,81,111])for(const shift of [9,502]){
          const station=start+shift+1.5,level=height+1.5
          const drain=ctx.createLinearGradient(level,0,level-21,0)
          drain.addColorStop(0,'#78564248');drain.addColorStop(1,'#83644200')
          ctx.fillStyle=drain;ctx.fillRect(level-21,station-1.4,20,2.8)
          ctx.fillStyle='#4e514e';ctx.beginPath();ctx.arc(level,station,1.9,0,2*Math.PI);ctx.fill()
          ctx.fillStyle='#aeaaa1';ctx.beginPath();ctx.arc(level-.38,station,1.2,0,2*Math.PI);ctx.fill()
        }
      }
    }
  })
  map.wrapT=T.RepeatWrapping;map.repeat.x=length/1.338
  if(back)map.offset.x=(-.15+.09)/1.11
  const material=detail&&!back?new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.0036,roughness:wet?.43:.82,side:T.DoubleSide}):flat(back?0xb3b4b1:0xffffff,map)
  material.vertexColors=!monterey
  material.addEventListener('dispose',()=>map.dispose())
  return material
}

export function montereyCoping(scene,path,walls,wet){
  const random=generator(11973)
  const map=texture(64,2048,context=>{
    const stain=context.createLinearGradient(0,0,64,0)
    for(const [fraction,color] of [[0,'#b0aca2'],[.08,'#ecebe7'],[.32,'#e1dfdb'],[.85,'#d5d2ca'],[1,'#b4b1aa']])stain.addColorStop(fraction,color)
    context.fillStyle=stain;context.fillRect(0,0,64,2048)
    concreteShades(context,64)
    for(let pit=0;pit<4800;pit++){
      context.fillStyle=pit%2?'#504b4134':'#ffffff82'
      context.fillRect(random()*64,random()*2048,.42+random()**2*2,.37+random()**3*3.4)
    }
    for(let start=0;start<2048;start+=512){
      context.fillStyle='#70726d';context.fillRect(0,start,64,2)
      context.fillStyle='#b7b8b2';context.fillRect(0,start+2,64,2)
      for(let flake=0;flake<22;flake++){
        context.fillStyle=flake%2?'#72644152':'#ffffff69'
        context.fillRect(random()*64,start+random()*6-1,.7+random()**2*3.4,1.3)
      }
    }
  })
  map.wrapT=T.RepeatWrapping
  const material=new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.002,roughness:wet?.33:.78,side:T.DoubleSide})
  material.addEventListener('dispose',()=>map.dispose())
  const {points,track}=path
  const section=[[0,1],[.021,1.02],[.318,1.01],[.34,.99]]
  const vertices=[],uv=[],indices=[]
  for(const side of [-1,1])for(const index of points.keys()){
    for(let band=0;band<3;band++){
      const start=vertices.length/3
      for(const serial of [index,index+1]){
        const {point,offset,panel}=walls[side][serial]
        for(const [across,height] of [section[band],section[band+1]]){
          const lateral=offset+side*across
          vertices.push(point.x+point.rx*lateral,roadHeight(point,lateral,track.width+5.52)+height,point.z+point.rz*lateral)
          uv.push(across/.34,panel)
        }
      }
      if(side>0)indices.push(start,start+1,start+2,start+1,start+3,start+2)
      else indices.push(start,start+2,start+1,start+1,start+2,start+3)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices);geometry.computeVertexNormals()
  const mesh=add(scene,geometry,material)
  mesh.name='monterey-coping'
  mesh.receiveShadow=true
  return mesh
}

function eifelRunoff(wet){
  const random=generator(1970)
  const map=texture(512,512,ctx=>{
    ctx.fillStyle='#5b623d';ctx.fillRect(0,0,512,512)
    for(let row=-1;row<=16;row++)for(let column=-1;column<=16;column++){
      const left=column*32,top=row*32
      ctx.beginPath();ctx.moveTo(left+1,top+1)
      for(const [across,along] of [[10,1],[17,6],[24,1],[31,1],[31,9],[38,16],[31,23],[31,31],[24,31],[17,36],[10,31],[1,31],[1,23],[8,16],[1,9]])ctx.lineTo(left+across,top+along)
      ctx.closePath();ctx.fillStyle=`hsl(44 8% ${40+random()*16}%)`;ctx.fill()
      ctx.strokeStyle='#27231991';ctx.lineWidth=1.5;ctx.stroke()
      if(random()<.86){
        ctx.fillStyle=random()<.5?'#474b2d':'#6d7841';ctx.fillRect(left+11,top+10,15,12)
      }
    }
    for(let speck=0;speck<14600;speck++){
      ctx.fillStyle=speck%2?'#1c212144':'#c5c78a62'
      ctx.fillRect(random()*512,random()*512,1+random()*2,1+random()*4)
    }
  })
  map.wrapS=map.wrapT=T.RepeatWrapping
  const pavers=flat(wet?0x8b948c:0xf6f3e6,map)
  pavers.addEventListener('dispose',()=>map.dispose())
  return pavers
}

function sartheRoad(scene,path,asphalt,wet){
  const {track,step,get}=path
  const [,,,,,tertre,first,firstExit,second,secondExit,kink,mulsanne,indianapolis,,arnage,porsche]=track.landmarks
  const sections=[
    [tertre.exit+12,first.entry-18],[firstExit.exit+92,second.entry-18],[secondExit.exit+107,mulsanne.entry-20],
    [mulsanne.exit+31,indianapolis.entry-10],[arnage.exit+56,porsche.entry-140]
  ]
  const vertices=[],indices=[],colors=[],color=new T.Color(),random=generator(338)
  function corner(distance,lateral){
    const sample=distance/step,index=Math.floor(sample),first=get(index),second=get(index+1),ratio=sample-index
    const start=first.width*lateral,end=second.width*lateral
    vertices.push(
      T.MathUtils.lerp(first.x+first.rx*start,second.x+second.rx*end,ratio),
      T.MathUtils.lerp(first.y-first.bank*start,second.y-second.bank*end,ratio)+.012,
      T.MathUtils.lerp(first.z+first.rz*start,second.z+second.rz*end,ratio)
    )
    colors.push(color.r,color.g,color.b)
  }
  function stripe(from,to,offset,span,paint=3,gap=0,shade=0xd4d2ca){
    for(let station=from;station<to;station+=paint+gap){
      const end=Math.min(to,station+paint)
      color.setHex(shade).multiplyScalar((.76+random()*.23)*(wet ? .77 : 1))
      for(let index=Math.floor(station/step);index*step<end;index++){
        const head=Math.max(station,index*step),stop=Math.min(end,(index+1)*step),base=vertices.length/3
        if(head>=stop)continue
        corner(head,offset-span/2);corner(head,offset+span/2)
        corner(stop,offset-span/2);corner(stop,offset+span/2)
        indices.push(base,base+1,base+2,base+1,base+3,base+2)
      }
    }
  }
  function mergeArrow(station,offset){
    color.setHex(0xbbb9b1).multiplyScalar(wet ? .75 : 1)
    const base=vertices.length/3
    for(let section=0;section<=16;section++){
      const progress=section/16,across=offset+.132*progress*progress
      const reach=.009+.014*progress
      corner(station+4.5*progress,across-reach);corner(station+4.5*progress,across+reach)
      if(section===0)continue
      const end=base+section*2
      indices.push(end-2,end-1,end,end-1,end+1,end)
    }
    const tip=vertices.length/3
    corner(station+4.57,offset+.065);corner(station+4.09,offset+.178);corner(station+5.74,offset+.235)
    indices.push(tip,tip+1,tip+2)
  }
  for(const [index,[start,end]] of sections.entries()){
    const split=index===0?start+293:index===2?kink.entry-109:null
    for(const side of [-1,1]){
      if(index===0)stripe(start,split,side*.939,.031,.72,.72)
      const access=start+(end-start)*.73
      stripe(index===0?split:start,access,side*.939,.028,3.02,3.49)
      stripe(access,access+28,side*.939,.041,.64,.64)
      stripe(access+28,end,side*.939,.028,3.02,3.49)
      if(index===0)stripe(start,split,side*.965,.009,5,0,0x764b44)
    }
    if(index===0)stripe(start,split,0,.023)
    if(index===2){
      stripe(start,split,-.023,.021)
      stripe(start,split,.023,.021,3,1.33)
      for(const distance of [196,111,48])mergeArrow(split-distance,.042)
      stripe(split,end,0,.023)
    }else if(index<2){
      const from=index===0?split:start
      stripe(from,end,-.305,.022)
      stripe(from,end,.305,.022,3.02,9.98)
    }else{
      stripe(start,end-146,0,.022,3.02,9.98)
      stripe(end-146,end,0,.022)
    }
  }
  const paint=new T.BufferGeometry()
  paint.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  paint.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  paint.setIndex(indices);paint.computeVertexNormals()
  const enamel=new T.MeshStandardMaterial({vertexColors:true,roughness:wet ? .33 : .82,side:T.DoubleSide})
  const roadLines=add(scene,paint,enamel)
  roadLines.receiveShadow=true
  const shoulder=flat(0x939498,asphalt)
  shoulder.color.multiplyScalar(4.15)
  return {shoulder,contains:(_,index)=>sections.some(([start,end])=>(index+.5)*step>=start&&(index+.5)*step<end)}
}

function suzukaBanks(scene,path,offset,turf){
  const {get,step,track}=path,wall=track.width+5.52
  const middle=Math.round(4691/step),lower=get(Math.round(2610/step))
  const ends=[Math.round((4691-53)/step),Math.round((4691+53)/step)]
  const positions=[],uv=[],indices=[],strips=24
  for(const side of [-1,1])for(const sign of [-1,1]){
    const count=Math.abs(ends[sign>0?1:0]-middle)
    for(let row=9;row<=count;row++){
      const point=get(middle+sign*row)
      for(let column=0;column<=strips;column++){
        const across=column/strips,distance=across*(44-wall)
        const [east,height,south]=offset(point,side*(wall+distance),-.069-across*3.751)
        const separation=sign*((east-lower.x)*lower.rx+(south-lower.z)*lower.rz)
        const bottom=lower.y-1.45
        const fall=T.MathUtils.smoothstep(Math.min(row*step-27,separation-lower.width-5.3),0,15)
        const taper=T.MathUtils.smoothstep(count-row,0,4)
        const shape=1-Math.min(1-fall,taper)*Math.min(1,distance/(side===sign?8.4:13.4))
        const index=positions.length/3
        positions.push(east,T.MathUtils.lerp(bottom,height,shape),south)
        uv.push(distance*.14,row*step*.14)
        if(row>9&&column)indices.push(index-strips-2,index-strips-1,index-1,index-1,index-strips-1,index)
      }
    }
  }
  const slopes=new T.BufferGeometry()
  slopes.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  slopes.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  slopes.setIndex(indices);slopes.computeVertexNormals()
  add(scene,slopes,turf).receiveShadow=true
  return (_,index)=>index<ends[0]||index>=ends[1]
}

function bankLookup(toes){
  return (point,side)=>toes.get(point)?.[side]
}

function fitHillsideBanks(path,banks,groundAt){
  const toes=new WeakMap()
  const spa=path.track.id==='BE',glen=path.track.id==='US5'
  const leftBanks=[[330,442],[2220,2364],[3204,3350],[3960,4080],[4992,5088]]
  const rightBanks=[[1938,2118],[4290,4377],[4704,4908]]
  for(const [side,mesh] of banks){
    mesh.name=`${spa?'spa':glen?'glen':'laguna'}-bank-${side}`
    const {position,uv}=mesh.geometry.attributes
    const {count,get,step}=path
    const intervals=side<0?leftBanks:rightBanks
    for(let index=0;index<count;index++){
      if(glen&&!intervals.some(([start,end])=>index*step>=start&&index*step<=end))continue
      const point=get(index),outer=index*4+1,previous=((index+count-1)%count)*4+3
      const start=outer-1
      let radius=44
      if(path.track.id==='US9'&&side<0&&index*step<390){
        const station=index*step
        const taper=T.MathUtils.smoothstep(station,90,150)*(1-T.MathUtils.smoothstep(station,310,390))
        radius-=22*taper
      }
      for(let offset=-6;offset<=6;offset++){
        const near=index+offset,first=get(near),last=get(near+1)
        const closing=-side*((last.rx-first.rx)*first.rz-(last.rz-first.rz)*first.rx)/step
        if(closing>0)radius=Math.min(radius,.81/closing+Math.abs(offset)*step*.7)
      }
      const inner=Math.hypot(position.getX(start)-point.x,position.getZ(start)-point.z)
      const wide=glen||inner>32
      const span=Math.max(inner+(wide?10:3),radius+(point.width??path.track.width)-path.track.width)
      const east=point.x+point.rx*side*span,south=point.z+point.rz*side*span
      const level=position.getY(outer),ground=groundAt(east,south)
      if(!spa&&radius===44&&level-ground<.35&&(!wide||span-inner>10.01))continue
      const toe=spa?Math.min(position.getY(start)+.27*(span-inner),ground-.23):Math.min(level,ground-.38)
      if(!toes.has(point))toes.set(point,{})
      toes.get(point)[side]={east,south,height:toe,span}
      for(const vertex of [outer,previous]){
        position.setXYZ(vertex,east,toe,south)
        uv.setX(vertex,Math.hypot(span-inner,position.getY(start)-toe)/10)
      }
    }
    mesh.geometry.computeVertexNormals()
    mesh.geometry.computeBoundingSphere()
  }
  return {bankToe:bankLookup(toes),forestFloor:woodlandFloor(banks,groundAt)}
}

function woodlandFloor(banks,groundAt){
  const cells=new Map()
  const cell=(east,south)=>Math.floor(east/16)*65536+Math.floor(south/16)
  for(const [,mesh] of banks){
    const {position}=mesh.geometry.attributes
    const indices=mesh.geometry.index.array
    for(let index=0;index<indices.length;index+=3){
      const first=indices[index],second=indices[index+1],last=indices[index+2]
      const east=position.getX(first),south=position.getZ(first),height=position.getY(first)
      const across=position.getX(second)-east,along=position.getZ(second)-south
      const depth=position.getX(last)-east,run=position.getZ(last)-south
      const area=across*run-along*depth
      if(Math.abs(area)<.00001)continue
      const tile={east,south,height,across,along,depth,run,area,fall:position.getY(second)-height,slope:position.getY(last)-height}
      const west=Math.floor((east+Math.min(0,across,depth))/16),right=Math.floor((east+Math.max(0,across,depth))/16)
      const north=Math.floor((south+Math.min(0,along,run))/16),bottom=Math.floor((south+Math.max(0,along,run))/16)
      for(let col=west;col<=right;col++)for(let row=north;row<=bottom;row++){
        const key=col*65536+row
        if(!cells.has(key))cells.set(key,[])
        cells.get(key).push(tile)
      }
    }
  }
  return (east,south)=>{
    let level=groundAt(east,south)
    const candidates=cells.get(cell(east,south))
    if(candidates)for(const tile of candidates){
      const offset=east-tile.east,shift=south-tile.south
      const width=(offset*tile.run-shift*tile.depth)/tile.area
      if(width<0||width>1)continue
      const length=(shift*tile.across-offset*tile.along)/tile.area
      if(length>=0&&length+width<=1)level=Math.max(level,tile.height+width*tile.fall+length*tile.slope)
    }
    return level
  }
}

const montereyPaintWidth=640

function montereyLipPaint(context,random,wear){
  context.save();context.translate(512,0)
  context.beginPath();context.rect(0,0,128,768);context.clip()
  const crest=context.createLinearGradient(0,0,128,0)
  const bevel=yellowLip.bevel/(yellowLip.outer-yellowLip.inner)
  for(const [from,color] of [[0,'#9e866a'],[bevel-.04,'#e0d7b8'],[bevel,'#fff9e7'],[bevel+.06,'#f4f2e3'],[1-bevel-.04,'#e3ddcf'],[1-bevel,'#f7f2e6'],[1,'#928475']])crest.addColorStop(from,color)
  context.fillStyle=crest;context.fillRect(0,0,128,768)
  for(let grain=0;grain<8600;grain++){
    context.fillStyle=grain%3?'#635f4e48':'#ffffff98'
    const across=128*random(),along=768*random()
    context.fillRect(across,along,.5+random()**4*1.21,.6+random()**4*1.73)
    const pixel=2*((767-Math.floor(along))*montereyPaintWidth+512+Math.floor(across))
    wear[pixel]=grain%3?140:192;wear[pixel+1]=grain%3?218:167
  }
  for(const edge of [bevel,1-bevel])for(let chip=0;chip<235;chip++){
    const start=edge*128+(random()-.5)*13,along=random()*768,width=.7+random()**3*4
    context.fillStyle='#564e3bb3';context.fillRect(start,along,width,width*.63)
    context.fillStyle='#bdb9aacd';context.fillRect(start+.63,along+.49,width*.91,width*.57)
    for(let row=Math.floor(along);row<Math.min(768,along+width*.63);row++){
      for(let column=Math.floor(start);column<start+width;column++){
        const pixel=2*((767-row)*montereyPaintWidth+512+column)
        wear[pixel]=74;wear[pixel+1]=247
      }
    }
  }
  for(let hit=0;hit<14;hit++){
    const start=random()*102,along=random()*768,drift=(random()-.5)*39
    for(let streak=0;streak<28;streak++){
      const across=start+random()*23,span=22+random()*106
      context.strokeStyle=streak%4?'#2e281d1c':'#5e504e12'
      context.lineWidth=.5+random()*2.3
      for(const offset of [along,along-768]){
        context.beginPath();context.moveTo(across,offset)
        context.quadraticCurveTo(across+drift*.38,offset+span*.58,across+drift,offset+span)
        context.stroke()
      }
    }
  }
  context.restore()
}

function montereyFlakes(random){
  const mask=new Uint8Array(512*768)
  for(const stripe of [0,256])for(let count=0;count<260;count++){
    const center=Math.floor(256*random()**2),row=Math.floor(768*random())
    const radius=1+6*random()**3,span=radius*(.82+1.36*random()),drift=random()-.5
    for(let along=-Math.floor(span);along<=span;along++){
      const reach=radius*Math.sqrt(1-(along/span)**2)
      const start=Math.max(0,Math.ceil(center+drift*along-reach)),end=Math.min(255,center+drift*along+reach)
      for(let across=start;across<=end;across++){
        const distance=Math.abs(across-center-drift*along)
        if(distance+random()*1.2<reach)mask[((row+along+768)%768)*512+stripe+across]=1
      }
    }
  }
  return mask
}

function kerbSurface(glen=false,laguna=false){
  const random=generator(64936)
  const pigments=[[242,202,84],[195,54,49],[39,100,166]]
  const width=glen?512:laguna?montereyPaintWidth:256
  const wear=glen||laguna?new Uint8Array(width*768*2):null
  const map=texture(width,768,context=>{
    const span=laguna?512:256,image=context.createImageData(span,768)
    const flakes=laguna?montereyFlakes(random):null
    const red=[203,50,45],white=[243,241,231]
    for(let row=0;row<768;row++)for(let offset=0;offset<span;offset++){
      const column=offset%256,serial=row*span+offset
      const crest=Math.exp(-((column-196)**2)/87)
      const worn=Math.max(0,1-column/86)+.4*crest
      const chip=random()<.019+.085*worn||!!flakes?.[serial]
      const value=244+(random()+random()-1)*27-chip*(72+92*random())-worn*(9+random()*28)
      const pixel=serial*4
      if(glen){
        const pigment=pigments[2-Math.floor(row/256)]
        const exposed=chip?.72:Math.min(.36,worn*.21)
        const dust=1-.17*Math.exp(-((column-60)**2)/750)*(.46+.46*Math.sin(row*.014))
        for(let channel=0;channel<3;channel++)image.data[pixel+channel]=T.MathUtils.lerp(pigment[channel],152,exposed)*value*dust/249
      }else if(laguna){
        const pigment=offset<256?white:red
        const stone=136+random()*42
        for(let channel=0;channel<3;channel++)image.data[pixel+channel]=chip?stone-channel*4:pigment[channel]*value/249
      }else image.data[pixel]=image.data[pixel+1]=image.data[pixel+2]=value
      image.data[pixel+3]=255
      if(wear){
        const index=((767-row)*width+offset)*2
        const seam=row%(glen?256:768)<2
        wear[index]=seam?58:chip?Math.max(48,value*.6):106+value*.29
        wear[index+1]=seam?255:chip?249:219-worn*42+(value-232)*.46
      }
    }
    context.putImageData(image,0,0)
    for(let stripe=0;stripe<span;stripe+=256)for(let count=0;count<58;count++){
      const east=stripe+64+random()*71,along=random()*768,stretch=glen?.221:1
      context.lineWidth=.6+random()*2.5;context.strokeStyle='#292b2e29'
      context.beginPath();context.moveTo(east,along);context.lineTo(east-80,along+(125+random()*109)*stretch);context.stroke()
    }
    if(glen){
      for(let mark=0;mark<17;mark++){
        const east=4+random()*197,along=random()*768
        const span=32+random()*92,angle=(random()-.5)*.62
        const width=21+random()*39
        for(let streak=0;streak<24;streak++){
          const start=east+width*random(),finish=along+span*(.68+.32*random())
          context.strokeStyle=streak%5?'#211e1b18':'#d8d3c013'
          context.lineWidth=.6+random()*2.1
          for(const shift of along+span>768?[-768,0]:[0]){
            context.beginPath();context.moveTo(start,along+shift)
            context.quadraticCurveTo(start+angle*span*.45,along+.5*span+shift,start+angle*span,finish+shift)
            context.stroke()
          }
        }
      }
    }
    for(let row=0;row<768;row+=glen?256:768){
      context.fillStyle='#20242765';context.fillRect(0,row,span,1.5)
      context.fillStyle='#f4f5ec95';context.fillRect(0,row+1.5,span,1.5)
    }
    if(glen){
      context.drawImage(context.canvas,0,256,256,512,256,0,256,768)
      for(let row=0;row<768;row++){
        const begin=Math.floor(row*2/3)*width*2
        wear.copyWithin((row*width+256)*2,begin,begin+512)
      }
    }
    if(laguna){
      for(let row=0;row<768;row++)for(let column=0;column<128;column++){
        const index=(row*width+512+column)*2
        wear[index]=168;wear[index+1]=158+Math.abs(column-64)*.76
      }
      montereyLipPaint(context,random,wear)
    }
  })
  map.wrapT=T.RepeatWrapping
  if(!wear)return {map}
  const detail=new T.DataTexture(wear,width,768,T.RGFormat)
  detail.wrapT=T.RepeatWrapping;detail.magFilter=T.LinearFilter
  detail.minFilter=T.LinearMipmapLinearFilter;detail.generateMipmaps=true
  detail.anisotropy=8;detail.needsUpdate=true
  return {map,detail}
}

export function kerbMaterial(cache,id,settings){
  const glen=id==='US5',laguna=id==='US9',wet=settings.wet
  const key=glen?'glenKerb':laguna?'lagunaKerb':'kerb'
  const {map,detail}=cache[key]??=kerbSurface(glen,laguna)
  const paint=new T.MeshStandardMaterial({map,vertexColors:true,roughness:wet?.37:.82,side:T.DoubleSide})
  if(detail&&settings.quality>.8){
    paint.bumpMap=detail;paint.bumpScale=wet?.0015:.0034
    paint.roughnessMap=detail;paint.roughness=wet?.43:.94
  }
  return paint
}

export function kerbMesh(scene,path,offset,side,material,quality,raised,paint,tiles){
  const {count,get,track}=path,width=track.width
  const vertices=[],colors=[],uv=[],indices=[],color=new T.Color()
  const divisions=kerbDivisions(track,quality)
  const profile=kerbProfile
  const stride=profile.length
  const active=index=>raised(get(index),(index+count)%count)
  const glen=track.id==='US5'
  const laguna=track.id==='US9',ramped=glen||laguna
  const chute=glen?track.landmarks.find(turn=>turn.turn===6):null
  const offCamber=glen?track.landmarks.find(turn=>turn.turn===9):null
  const twoToneEnd=glen?(side<0?offCamber.exit:offCamber.entry):0
  const polish=point=>T.MathUtils.smoothstep(point.curve*side,.002,.017)
  const {inner,outer}=yellowLip
  const panels=[],previous=[null,null]
  const sourceNormal=new T.Vector3(),targetNormal=new T.Vector3()
  let distanceAlong=0
  function joinPanels(normals){
    for(const panel of panels){
      const last=previous[panel.kind]
      if(last&&last.index+1===panel.index){
        for(let column=0;column<panel.columns;column++){
          const from=last.first+column*(divisions+1)+divisions,to=panel.first+column*(divisions+1)
          sourceNormal.fromBufferAttribute(last.normals,from)
          targetNormal.fromBufferAttribute(normals,to)
          sourceNormal.add(targetNormal).normalize()
          last.normals.setXYZ(from,sourceNormal.x,sourceNormal.y,sourceNormal.z)
          normals.setXYZ(to,sourceNormal.x,sourceNormal.y,sourceNormal.z)
        }
      }
      panel.normals=normals
      previous[panel.kind]=panel
    }
    panels.length=0
  }
  function flush(){
    if(!vertices.length)return
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geometry.setIndex(indices);geometry.computeVertexNormals()
    if(ramped)joinPanels(geometry.attributes.normal)
    geometry.computeBoundingSphere()
    const {center,radius}=geometry.boundingSphere
    const mesh=add(scene,geometry,material)
    mesh.receiveShadow=true
    const limit=(scene.fog.density>.003?590:1070)+radius
    tiles.push({mesh,center,limit:limit**2})
    vertices.length=colors.length=uv.length=indices.length=0
  }
  for(let index=0;index<count;index++){
    if(index%128===0)flush()
    if(!active(index)){distanceAlong=0;continue}
    const start=get(index),end=get(index+1)
    const fromWear=ramped?polish(start):0,toWear=ramped?polish(end):0
    if(start.lip*side>0||end.lip*side>0){
      panels.push({index,kind:1,first:vertices.length/3,columns:lipBands.length})
      color.setHex(0xf1bb28)
      for(const [band,margin] of lipBands.entries()){
        const span=lipProfile(margin),lateral=side*(width+margin)
        const from=offset(start,lateral,shoulderLevel+Math.max(0,(start.lip??0)*side)*span)
        const to=offset(end,lateral,shoulderLevel+Math.max(0,(end.lip??0)*side)*span)
        for(let row=0;row<=divisions;row++){
          const ratio=row/divisions,point=vertices.length/3
          const contact=T.MathUtils.lerp(fromWear,toWear,ratio)
          const shade=(.79+.19*span-.049*Math.cos((index+ratio)*6.5))*(1-contact*.17*(1-(margin-inner)/(outer-inner)))
          vertices.push(T.MathUtils.lerp(from[0],to[0],ratio),T.MathUtils.lerp(from[1],to[1],ratio),T.MathUtils.lerp(from[2],to[2],ratio))
          colors.push(color.r*shade,color.g*shade,color.b*shade)
          uv.push((514+124*(margin-inner)/(outer-inner))/montereyPaintWidth,(index+ratio)/3)
          if(!row||!band)continue
          const prior=point-divisions-1
          indices.push(prior-1,point-1,prior,point-1,point,prior)
        }
      }
    }
    const twoTone=glen&&(index+.5)*path.step>=chute.entry&&(index+.5)*path.step<twoToneEnd
    let length=0
    const fromScale=ramped?kerbScale(path,index,0,side,start):1
    const toScale=ramped?kerbScale(path,index,1,side,start):1
    if(glen){
      const first=offset(start,side*(width+.525),0),last=offset(end,side*(width+.525),0)
      length=Math.hypot(last[0]-first[0],last[1]-first[1],last[2]-first[2])
    }
    const fromCut=side>0&&start.rightDrain?start.rightDrain/(2*path.step):0
    const toCut=side>0&&end.rightDrain?end.rightDrain/(2*path.step):0
    const first=vertices.length/3
    if(ramped)panels.push({index,kind:0,first,columns:stride})
    const redPanel=laguna&&paint(index)===0xcb322d
    color.setHex(ramped?0xffffff:paint(index))
    for(let column=0;column<stride;column++){
      const [distance,height]=profile[column],edge=side*(width+distance)
      const across=ramped?((twoTone||redPanel?258:2)+252*distance/1.05)/(glen?512:montereyPaintWidth):distance/1.05
      const from=offset(start,edge,height>0?height*fromScale:height),to=offset(end,edge,height>0?height*toScale:height)
      const shade=column===0||column===stride-1 ? .47 : 1
      for(let row=0;row<=divisions;row++){
        const fraction=T.MathUtils.clamp(row/divisions,fromCut,1-toCut)
        const rise=height<0?0:Math.sin(fraction*Math.PI*2)*.008*T.MathUtils.lerp(fromScale,toScale,fraction)
        const point=vertices.length/3
        vertices.push(T.MathUtils.lerp(from[0],to[0],fraction),T.MathUtils.lerp(from[1],to[1],fraction)+rise,T.MathUtils.lerp(from[2],to[2],fraction))
        uv.push(across,glen?(distanceAlong+fraction*length)/(twoTone?9.12:13.68):fraction)
        const wear=T.MathUtils.lerp(fromWear,toWear,fraction)*(1-distance*.84)
        const level=shade*(1-.33*wear)
        colors.push(color.r*level,color.g*level,color.b*level)
        if(!row||!column)continue
        const prior=point-divisions-1
        indices.push(prior-1,point-1,prior,point-1,point,prior)
      }
    }
    distanceAlong+=length
    for(const endFace of [0,divisions]){
      const drain=endFace?toCut:fromCut
      if(!drain&&active(index+(endFace?1:-1)))continue
      const base=first+endFace,span=divisions+1
      const cap=vertices.length/3
      for(let corner=0;corner<stride;corner++){
        const source=base+corner*span
        vertices.push(vertices[3*source],vertices[3*source+1],vertices[3*source+2])
        uv.push(uv[2*source],uv[2*source+1])
        if(drain)colors.push(.19,.18,.17)
        else colors.push(color.r*.54,color.g*.54,color.b*.54)
      }
      for(let corner=1;corner<stride-1;corner++){
        if(endFace)indices.push(cap,cap+corner,cap+corner+1)
        else indices.push(cap,cap+corner+1,cap+corner)
      }
    }
  }
  flush()
}

function asphaltAggregate(pigment,size){
  const random=generator(76518),data=new Uint8Array(pigment.length*2)
  for(let index=0;index<pigment.length;index++){
    data[index*2]=pigment[index]
    data[index*2+1]=105+43*random()
  }
  for(let count=0;count<size*size*.29;count++){
    const east=random()*size,south=random()*size
    const radius=.56+random()**2*1.35,tilt=random()-.5
    const tone=48+161*random()
    for(let row=Math.ceil(south-radius);row<=south+radius;row++){
      const along=(row-south)/radius,center=east+tilt*along
      for(let column=Math.ceil(center-radius);column<=center+radius;column++){
        const across=(column-center)/radius
        if(across*across+along*along>1)continue
        const index=((row+size)%size*size+(column+size)%size)*2+1
        data[index]=tone+23*along-17*across
      }
    }
  }
  return data
}

function monzaEnamel(path,showGrid){
  const random=generator(312674),size=512
  const pigment=new Uint8Array(size*size)
  for(let index=0;index<pigment.length;index++)pigment[index]=191+random()*64
  for(let mark=0;mark<3700;mark++){
    const start=random()*size,top=random()*size,scuff=mark<240
    const length=scuff?16+random()*120:1+random()*4
    const shift=random()*.16-.08,width=scuff?.6+random()*2.6:.6+random()*3
    const strength=scuff?.22+random()*.62:.29+random()*.71
    for(let along=0;along<length;along++){
      const center=start+shift*along,half=width*(.5+.5*random())
      const row=Math.floor(top+along)%size
      for(let across=Math.ceil(center-half);across<=center+half;across++){
        const weight=1-Math.abs(across-center)/half
        pigment[row*size+(across+size)%size]*=1-weight*strength
      }
    }
  }
  const wear=new T.DataTexture(asphaltAggregate(pigment,size),size,size,T.RGFormat)
  wear.wrapS=wear.wrapT=T.RepeatWrapping
  wear.generateMipmaps=true;wear.minFilter=T.LinearMipmapLinearFilter;wear.magFilter=T.LinearFilter
  wear.anisotropy=4;wear.needsUpdate=true
  const splitIndex=19,slotCount=splitIndex+5
  const positions=[],launches=[]
  if(showGrid){
    const entrants=cars.filter(car=>car.type==='G')
    for(let serial=0;serial<slotCount;serial++){
      const {side,distance}=gridPosition(path,serial-splitIndex)
      const car=entrants[serial%entrants.length]
      const [rearTrack,tyreWidth]=car.wheels[1],rearFromPaint=2.83+car.base*.5
      const length=Math.min(3.4+4.4*random(),rearFromPaint+3.6)
      positions.push(new T.Vector4(side,distance+2.83,rearFromPaint,rearTrack*.5))
      launches.push(new T.Vector4(length,(random()-.5)*.33,tyreWidth*.5,.19+.39*random()))
    }
  }
  const pitch=showGrid?(positions[1].y-positions[0].y).toFixed(4):null
  const declarations=showGrid?`
    uniform vec4 gridSlots[${slotCount}]; uniform vec4 gridLaunch[${slotCount}];
    float gridCoverage(float offset,float halfSpan,float filterRadius){
      float covered=min(offset+filterRadius,halfSpan)-max(offset-filterRadius,-halfSpan);
      return clamp(covered/(2.*filterRadius),0.,1.);
    }`:''
  const geometry=`
    float ratio=trackUV.x*2.-1.;
    vec2 surfaceMetres=vec2(ratio*16./finishScale.y,lineOffset);
    vec2 wearUV=surfaceMetres*vec2(.213,.177);
    vec2 wearDX=dFdx(wearUV),wearDY=dFdy(wearUV);
    vec2 filterSize=max(vec2(.001),.5*fwidth(surfaceMetres));
    float binder=1.;
    float streak=0.;
    bool onFinish=abs(lineOffset)<stripeWidth+.055+edgeWidth;
    ${showGrid?`
    bool onSlot=false;
    float launchSweep=0.;
    int slot=0;
    vec2 delta=vec2(0.);
    vec4 box=vec4(0.);
    if(lineOffset>gridSlots[0].y-4.30&&lineOffset<gridSlots[${slotCount-1}].y+3.61){
      float split=(gridSlots[${splitIndex-1}].y+gridSlots[${splitIndex}].y)*.5;
      float first=mix(gridSlots[0].y,gridSlots[${splitIndex}].y-${splitIndex}.*${pitch},step(split,lineOffset+.35));
      slot=int(clamp(floor((lineOffset+.35-first)/${pitch}+.5),0.,${slotCount-1}.));
      box=gridSlots[slot];
      delta=surfaceMetres-box.xy;
      onSlot=abs(delta.x)<1.33+filterSize.x;
    }`:''}
    float closeUp=1.-smoothstep(.004,.024,max(filterSize.x,filterSize.y));
    float aggregateWeight=closeUp*(1.-smoothstep(102.,144.,abs(lineOffset+48.)));
    vec2 flecks=vec2(0.);
    if(aggregateWeight>0.||onFinish${showGrid?'||onSlot':''}){
      flecks=textureGrad(gridWear,wearUV*2.37,wearDX*2.37,wearDY*2.37).rg;
      diffuseColor.rgb*=1.+(flecks.g-.5)*aggregateWeight*(1.-.6*deposit)*.94;
    }
    if(onFinish${showGrid?'||onSlot':''}){
      float grain=textureGrad(gridWear,wearUV,wearDX,wearDY).r;
      float fleck=flecks.r;
      binder=clamp(.09+.77*grain+.32*fleck,.06,1.);
      if(filterSize.x<.089){
        vec2 tyreScale=vec2(1.17,.027);
        streak=textureGrad(gridWear,wearUV*tyreScale,wearDX*tyreScale,wearDY*tyreScale).r;
        streak=(1.-smoothstep(.34,.95,streak))*(1.-smoothstep(.018,.089,filterSize.x));
      }
      ${showGrid?`if(onSlot){
      vec4 imprint=gridLaunch[slot];
      float phase=clamp((delta.y+box.z)/imprint.x,0.,1.);
      float spin=smoothstep(0.,.09,phase)*(1.-smoothstep(.13,1.,phase));
      float tireOffset=abs(delta.x-imprint.y*phase*phase)-box.w;
      float tread=gridCoverage(tireOffset,imprint.z*.86,filterSize.x)*.71+gridCoverage(tireOffset,imprint.z,filterSize.x)*.29;
      launchSweep=spin*tread*(.38+.58*imprint.w);
      float smear=spin*imprint.w*tread*(.53+.29*streak+.18*grain);
      float shoulder=abs(tireOffset)-imprint.z;
      float crumbs=smoothstep(-.032,.008,shoulder)*(1.-smoothstep(.012,.139,shoulder));
      float specks=1.-smoothstep(.29,.64,grain*.68+fleck*.32);
      smear+=crumbs*specks*closeUp*spin*(.38+.5*imprint.w);
      deposit=mix(deposit,1.,smear);
      float rim=(grain-.79)*.041;
      float front=gridCoverage(delta.y,.07+rim,filterSize.y)*gridCoverage(delta.x,1.32,filterSize.x);
      float leg=gridCoverage(abs(delta.x)-1.25,.07+rim,filterSize.x)*gridCoverage(delta.y+.58,.51,filterSize.y);
      float wheel=1.-smoothstep(imprint.z*.62,imprint.z+.063,abs(tireOffset));
      float faded=wheel*(.25+.38*streak+.15*(1.-grain))*(1.-smoothstep(.04,.22,filterSize.y));
      enamel=min(1.,front+leg);
      enamel*=binder*(1.-faded)*(1.-.39*deposit);
      vec3 coat=vec3(.82,.815,.776)*(.62+.55*sampledDiffuseColor.g);
      diffuseColor.rgb=mix(diffuseColor.rgb,coat,enamel);
      }`:''}
    }`
  return {wear,positions,launches,declarations,geometry}
}

function stripeEnamel(){
  const random=generator(127331),width=80,height=2048
  const map=texture(width,height,context=>{
    const image=context.createImageData(width,height)
    for(let row=0;row<height;row++){
      const roller=Math.sin(row*.071)*2.9+Math.sin(row*.48)*1.2+random()*3
      const fade=Math.sin(row*.007)*3.2
      for(let column=0;column<width;column++){
        const margin=Math.min(column,width-1-column)
        const wear=Math.max(0,1-margin/10)
        const grain=224+roller+fade+(random()+random()-1)*31
        const chip=random()<(wear*.097+.019)
        const value=grain-chip*(random()*77+42)-wear*random()*63
        const offset=(row*width+column)*4
        image.data[offset]=value;image.data[offset+1]=value;image.data[offset+2]=value-1
        image.data[offset+3]=margin<random()*2.5||chip&&random()<.22?0:255
      }
    }
    context.putImageData(image,0,0)
    for(let stroke=0;stroke<85;stroke++){
      const east=random()*width,along=random()*height
      context.strokeStyle='#23232626';context.lineWidth=.42+random()*1.17
      context.beginPath();context.moveTo(east,along);context.lineTo(east+random()*3,along+random()*130);context.stroke()
    }
  })
  map.wrapT=T.RepeatWrapping
  return map
}

function curveBoundary(path,mesh,side){
  const {geometry}=mesh,{uv,sampleRoad}=geometry.attributes
  const vertices=[],textureUV=[],roadUV=[],indices=[]
  const shifts=path.points.map((row,index)=>{
    const neighbor=offset=>{
      const next=path.get(index+offset),width=next.width-.127
      const east=next.x+next.rx*side*width-row.x,south=next.z+next.rz*side*width-row.z
      return side*(east*row.rx+south*row.rz)-(row.width-.127)
    }
    return T.MathUtils.clamp((neighbor(-1)+neighbor(1))*.125,-.128,.026)
  })
  for(let section=0;section<path.count;section++){
    const current=shifts[section],next=shifts[(section+1)%path.count]
    const peak=Math.max(Math.abs(current),Math.abs(next))
    const segments=peak>.032?6:peak>.008?4:peak>.001?2:1
    const from=path.get(section),to=path.get(section+1)
    for(let part=0;part<segments;part++){
      const first=vertices.length/3,phase=part/segments
      const trim=(phase<.5?current:next)*(1-2*phase)**2
      const inner=side*from.width,outer=side*to.width
      const east=T.MathUtils.lerp(from.x+inner*from.rx,to.x+outer*to.rx,phase)
      const south=T.MathUtils.lerp(from.z+inner*from.rz,to.z+outer*to.rz,phase)
      const height=T.MathUtils.lerp(from.y-inner*from.bank,to.y-outer*to.bank,phase)+.012
      const rx=T.MathUtils.lerp(from.rx,to.rx,phase),rz=T.MathUtils.lerp(from.rz,to.rz,phase)
      const width=Math.hypot(rx,rz),bank=T.MathUtils.lerp(from.bank,to.bank,phase)
      for(let lane=0;lane<2;lane++){
        const start=4*section+lane,end=start+2
        const inset=((lane===0?.22:.034)-trim)/width
        const ratio=inset/T.MathUtils.lerp(from.width,to.width,phase)
        vertices.push(east-side*rx*inset,height+side*bank*inset,south-side*rz*inset)
        textureUV.push(lane,T.MathUtils.lerp(uv.getY(start),uv.getY(end),phase))
        roadUV.push((1+side*(1-ratio))*.5,T.MathUtils.lerp(sampleRoad.getY(start),sampleRoad.getY(end),phase))
      }
      indices.push(first,first+1,first+2,first+1,first+3,first+2)
    }
  }
  vertices.push(...vertices.slice(0,6))
  textureUV.push(0,uv.getY(uv.count-1),1,uv.getY(uv.count-1))
  roadUV.push(roadUV[0],sampleRoad.getY(sampleRoad.count-1),roadUV[2],sampleRoad.getY(sampleRoad.count-1))
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(textureUV,2))
  geometry.setAttribute('sampleRoad',new T.Float32BufferAttribute(roadUV,2))
  geometry.deleteAttribute('normal');geometry.setIndex(indices);geometry.computeVertexNormals()
  mesh.name=`apex-boundary-${side}`
}

function trackPaint(map,tint,wet,rubber){
  const enamel=new T.MeshStandardMaterial({map,color:tint,side:T.DoubleSide,alphaTest:.52,roughness:wet ? .31 : .76})
  enamel.customProgramCacheKey=()=> 'boundary-deposit'
  enamel.onBeforeCompile=shader=>{
    shader.uniforms.grooves={value:rubber}
    shader.vertexShader='attribute vec2 sampleRoad; varying vec2 paintRoad;\n'+shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\npaintRoad=sampleRoad;')
    shader.fragmentShader='uniform sampler2D grooves; varying vec2 paintRoad;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      float deposit=texture2D(grooves,paintRoad).r;
      diffuseColor.rgb*=1.0-deposit*.67;`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor*=1.0-.23*deposit;`)
  }
  return enamel
}

function degnerExit(wet,race){
  const random=generator(1682)
  const map=texture(256,512,ctx=>{
    ctx.fillStyle='#169566';ctx.fillRect(0,0,256,512)
    if(race){
      ctx.fillStyle='#fbf6eb';ctx.fillRect(0,0,79,512)
      ctx.beginPath();ctx.moveTo(79,0);ctx.lineTo(243,0);ctx.lineTo(79,140);ctx.fill()
      ctx.fillStyle='#2689cf';ctx.fillRect(79,0,18,512)
      ctx.fillStyle='#d4202c';ctx.fillRect(97,0,41,256)
      ctx.fillStyle='#fbf6eb';ctx.fillRect(97,256,41,256)
    }else{
      ctx.fillStyle='#f6f1e6';ctx.fillRect(0,0,161,512)
      ctx.fillStyle='#da3433';ctx.fillRect(0,0,161,128);ctx.fillRect(0,256,161,128)
    }
    for(let count=0;count<24700;count++){
      ctx.fillStyle=random()<.67?'#2223224d':'#e5e4e367'
      ctx.fillRect(random()*256,random()*512,.5+random()*1.35,.64+random()*2.56)
    }
    for(let count=0;count<63;count++){
      const east=random()*256,along=random()*512
      ctx.strokeStyle='#151b1a22';ctx.lineWidth=.7+random()*2.4
      ctx.beginPath();ctx.moveTo(east,along);ctx.lineTo(east+random()*3,along+random()*62);ctx.stroke()
    }
  })
  map.wrapT=T.RepeatWrapping
  const material=new T.MeshStandardMaterial({map,side:T.DoubleSide,roughness:wet ? .39 : .79})
  material.addEventListener('dispose',()=>map.dispose())
  return material
}

export function racetrack(path,settings){
  environment??=generateEnvironment()
  const {asphalt,grass,chain,grid,boards}=environment
  const enamel=environment.enamel??=stripeEnamel()
  const {get,points,count,step,track}=path,scene=new T.Scene(),width=track.width,wall=width+5.52
  const {wet}=settings
  const lowland=track.id==='US7'
  const skyKey=wet?'rainSky':lowland?'lowland':'sky'
  const sky=environment[skyKey]??=skyDome(lowland&&!wet,wet)
  scene.environment=sky;scene.background=sky;scene.backgroundIntensity=wet?0.43:0.86
  scene.environmentIntensity=wet?0.44:0.69;scene.backgroundBlurriness=wet?0.035:0
  scene.fog=new T.FogExp2(wet?0x899ca9:0x9bb0c2,wet?0.0041:0.00217)
  const sun=new T.DirectionalLight(0xffedcf,wet?0.52:2.54)
  const start=get(0),sunOffset=new T.Vector3(75*start.rx+31*start.rz,51,75*start.rz-31*start.rx)
  sun.position.copy(sunOffset);sun.castShadow=true
  sun.shadow.mapSize.set(2048,2048)
  Object.assign(sun.shadow.camera,{left:-60,right:60,bottom:-60,top:60,near:0.5,far:220})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias=0.026;sun.shadow.bias=-0.00025
  Object.assign(scene.userData,{sun,sunOffset})
  scene.add(sun,sun.target,new T.HemisphereLight(wet?0xdbe6ef:0xd4e3f5,0x919195,wet?1.44:1.24))
  const road=new T.MeshStandardMaterial({map:asphalt,color:wet?0x8b91a0:0xd3d4d6,roughness:wet?0.26:0.78,bumpMap:asphalt,bumpScale:wet?0.016:0.004,side:T.DoubleSide})
  const surface=runningSurface(path)
  path.rubber=surface.rubber;path.deposit=surface.deposit
  const rubberMap=new T.DataTexture(surface.data,surface.columns,surface.rows,T.RedFormat)
  rubberMap.magFilter=rubberMap.minFilter=T.LinearFilter;rubberMap.needsUpdate=true
  road.addEventListener('dispose',()=>rubberMap.dispose())
  const waterLayer=wet?roadWater(path,!!settings.reflections):null
  const shortOval=track.id==='US8'
  const baku=track.id==='AZ',laguna=track.id==='US9'
  const paintedFinish=!['US4','US6','US7'].includes(track.id)
  const startingPaint=track.id==='IT'?monzaEnamel(path,settings.grid!==false):null
  if(startingPaint)road.addEventListener('dispose',()=>startingPaint.wear.dispose())
  road.customProgramCacheKey=()=>`grooves-${wet?'wet-'+!!settings.reflections:'dry'}-${width}-${step}-${surface.rows}-${shortOval}-${baku}-${paintedFinish}-${startingPaint?settings.grid!==false?'slots':'finish':'plain'}`
  road.onBeforeCompile=shader=>{
    shader.uniforms.grooves={value:rubberMap}
    if(startingPaint){
      shader.uniforms.gridWear={value:startingPaint.wear}
      if(startingPaint.positions.length){
        shader.uniforms.gridSlots={value:startingPaint.positions}
        shader.uniforms.gridLaunch={value:startingPaint.launches}
      }
      shader.fragmentShader=`uniform sampler2D gridWear; ${startingPaint.declarations}\n`+shader.fragmentShader
    }
    if(paintedFinish){
      shader.uniforms.finishGrid={value:grid}
      shader.uniforms.finishScale={value:new T.Vector2(track.length,16/(get(0).width??width))}
      shader.fragmentShader='uniform sampler2D finishGrid; uniform vec2 finishScale;\n'+shader.fragmentShader
    }
    shader.vertexShader='varying vec2 trackUV;\n'+shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
      trackUV=vec2(uv.x,(uv.y*${(2*width/step).toFixed(8)}+0.5)/${surface.rows}.0);`)
    shader.fragmentShader='uniform sampler2D grooves; varying vec2 trackUV;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      float deposit=texture2D(grooves,trackUV).r;
      ${baku?`float repairStation=(trackUV.y*${surface.rows}.0-.5)*${step.toFixed(8)};
      float newTarmac=0.;
      ${bakuAsphalt(path)}`:''}
      ${shortOval?`float station=(trackUV.y*${surface.rows}.0-.5)*${step.toFixed(8)};
      float fromStraight=abs(mod(station+${track.length/4},${track.length/2})-${track.length/4})-${track.straight/2};
      float inset=trackUV.x*${width*2};
      float slab=smoothstep(-.06,.06,fromStraight)*(1.-smoothstep(10.35,10.43,inset));
      vec2 cut=abs(fract(vec2(inset/3.46,fromStraight/4.7)+.5)-.5);
      float joint=1.-smoothstep(.001,.005+fwidth(fromStraight)*.12,min(cut.x,cut.y));
      vec3 cement=diffuseColor.rgb*vec3(1.41,1.38,1.33)+vec3(.066,.061,.055);
      diffuseColor.rgb=mix(diffuseColor.rgb,cement*(1.-.24*joint),slab);`:''}
      ${paintedFinish?`float metres=(trackUV.y*${surface.rows}.0-.5)*${step.toFixed(8)};
      float lineOffset=metres-step(.5*finishScale.x,metres)*finishScale.x;
      float edgeWidth=max(.002,.5*fwidth(metres));
      float stripeWidth=1./finishScale.y;
      vec2 squares=vec2(trackUV.x,.5+lineOffset*.25*finishScale.y);
      vec2 pixelX=dFdx(squares),pixelY=dFdy(squares);
      float enamel=0.;
      ${startingPaint?.geometry??''}
      if(abs(lineOffset)<stripeWidth+.055+edgeWidth){
        float border=smoothstep(stripeWidth-edgeWidth,stripeWidth+edgeWidth,abs(lineOffset));
        float checker=textureGrad(finishGrid,squares,pixelX,pixelY).r;
        float coverage=1.-smoothstep(stripeWidth+.055-edgeWidth,stripeWidth+.055+edgeWidth,abs(lineOffset));
        float pigment=mix(checker,.72,border);
        enamel=coverage*clamp(.94-.33*deposit,.0,1.)*min(1.,(stripeWidth+.055)/edgeWidth);
        ${startingPaint?`float groovesWear=abs(abs(surfaceMetres.x)-2.);
        float rubberSweep=1.-smoothstep(.084,.253,abs(groovesWear-.79));
        ${startingPaint.positions.length?'rubberSweep=max(rubberSweep,launchSweep);':''}
        enamel*=binder*(1.-(.22+.47*streak)*rubberSweep);`:''}
        vec3 paint=vec3(1.,.995,.954)*pigment*(.64+.55*sampledDiffuseColor.g);
        diffuseColor.rgb=mix(diffuseColor.rgb,paint,enamel);
      }`:''}
      diffuseColor.rgb*=1.0-deposit*0.44;`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      ${startingPaint?`float exposedAggregate=aggregateWeight*(1.-enamel)*(1.-deposit)${wet?'*(1.-standingWater)':''};
      roughnessFactor*=1.+(.5-flecks.g)*.32*exposedAggregate;`:''}
      ${paintedFinish?'roughnessFactor*=1.-.12*enamel;':''}
      roughnessFactor*=1.0-0.25*deposit;
      ${baku?'roughnessFactor*=1.-.12*newTarmac;':''}`)
    waterLayer?.(shader)
  }
  const turf=track.desert?flat(0xe2ba90):flat(laguna?0xf1c184:0xd8dbd3,grass)
  const white=flat(0xe2e1dc),steel=flat(0x87949a,asphalt),grey=flat(0x686f73),shadow=flat(0x383c42)
  const daytona=track.id==='US7',glen=track.id==='US5',suzuka=track.id==='JP'
  if(glen&&settings.quality>.8)toeMowing(turf)
  const glenRail=glen&&settings.quality>.8?glenSteel(wet):null
  const impactRails=glenRail&&settings.damage!==false?scene.userData.glenRails={}:null
  const walls=laguna||glen?barrierRows(path):null
  const railFace=glenRail?.face??(glen||suzuka?flat(guardrailPaint(track.id)):steel)
  const railFold=glenRail?.fold??(glen?flat(0x316398):suzuka?flat(0xb6bdc3):grey)
  if(glen||suzuka){
    railFace.vertexColors=railFold.vertexColors=true
  }
  const railTint=glen||suzuka?index=>[0xfffdf7,0xedf1fb,0xe5edfb,0xf3f3e9,0xfffefa][Math.floor(index*step/3.8)%5]:null
  steel.color.multiplyScalar(7.2)
  const apron=glen?glenApron(asphalt,wet):flat(track.oval||baku?0x55545a:laguna?0x898070:track.desert?0x9a635d:0x306f5c,asphalt),ground=flat(track.desert?0xe3be8e:0x687e5c)
  if(!glen)apron.color.multiplyScalar(7.7)
  const falloff=new T.MeshBasicMaterial({color:0x141c22,side:T.DoubleSide,transparent:true,opacity:0.61,depthWrite:false,vertexColors:true})
  const pebbles=laguna||glen?montereyGravel(wet):flat(0xffdfae,asphalt)
  const oldTown=baku?bakuWalkway(wet):null
  if(!laguna&&!glen)pebbles.color.multiplyScalar(2.92)
  const pavers=track.id==='DE2'?eifelRunoff(wet):null
  const kerbTiles=[]
  const curb=track.oval?null:kerbMaterial(environment,null,settings)
  const raisedPaint=glen||laguna?kerbMaterial(environment,track.id,settings):curb
  const guide=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,opacity:0.73,depthWrite:false})
  const fence=new T.MeshBasicMaterial({map:glen?(environment.glenWire??=glenWireMap()):chain,side:T.DoubleSide,transparent:true,opacity:0.73,depthWrite:false})
  const offset=(point,side,up)=>{
    const span=point.width??width
    const delta=Math.abs(side)<=width?side*span/width:side+Math.sign(side)*(span-width)
    return [point.x+delta*point.rx,roadHeight(point,delta,wall)+up,point.z+delta*point.rz]
  }
  const whiteBoundary=trackPaint(enamel,0xfffefa,wet,rubberMap)
  const yellowBoundary=daytona?trackPaint(enamel,0xffce23,wet,rubberMap):null
  function ribbon(mat,inside,outside,low,high,repeat=12,filter=null,tint=null,across=1,project=offset,wallRows=null){
    const vertices=[],uv=[],indices=[],colors=[]
    const steelRows=glenRail&&(mat===railFace||mat===railFold)?walls[Math.sign(inside)]:null
    const splices=steelRows?[]:null
    const stripe=mat===whiteBoundary||mat===yellowBoundary
    const sampleRoad=stripe?[]:null
    const span=stripe?1:Math.hypot(outside-inside,high-low)/repeat*across
    const variableWidth=Math.abs(outside)===wall&&(laguna&&mat===pebbles||glen&&(mat===turf||mat===apron))
    const color=new T.Color()
    for(let index=0;index<count;index++){
      const point=get(index),next=get(index+1)
      if(filter&&!filter(point,index))continue
      const start=vertices.length/3,dist=index*step/repeat
      vertices.push(...project(point,inside,low),...project(point,outside,high),...project(next,inside,low),...project(next,outside,high))
      if(wallRows){
        const from=wallRows[index].panel,to=wallRows[index+1].panel
        uv.push(0,from,span,from,0,to,span,to)
      }else if(steelRows){
        const begin=mat===railFold?0:.45,finish=mat===railFold ? .45 : 1
        const phase=(Math.floor(low/.294)%2)*.5
        const from=steelRows[index].panel+phase,to=steelRows[index+1].panel+phase
        const length=steelRows[index+1].distance-steelRows[index].distance
        if(index%2)splices.push(-length,-length,0,0)
        else splices.push(0,0,length,length)
        uv.push(begin,from,finish,from,begin,to,finish,to)
      }else if(glen&&mat===pebbles){
        uv.push(point.gravelEdge/repeat,dist,point.gravelOuter/repeat,dist,next.gravelEdge/repeat,dist+step/repeat,next.gravelOuter/repeat,dist+step/repeat)
      }else if(glen&&mat===turf&&inside>0&&point.gravelSide===1&&next.gravelSide===1){
        uv.push(point.gravelOuter/repeat,dist,(5.52-railInset(point,1))/repeat,dist,next.gravelOuter/repeat,dist+step/repeat,(5.52-railInset(next,1))/repeat,dist+step/repeat)
      }else if(project.margin){
        const {margin}=project
        uv.push(margin(point,inside)/repeat,dist,margin(point,outside)/repeat,dist,margin(next,inside)/repeat,dist+step/repeat,margin(next,outside)/repeat,dist+step/repeat)
      }else if(glen&&mat===apron){
        const side=Math.sign(outside),origin=(inside-side*width)/repeat
        const bound=(outside-side*width)/repeat,scale=variableWidth?side/repeat:0
        const startEdge=variableWidth&&side<0&&point.grassEdge?scale*point.grassEdge:variableWidth&&point.gravelSide===side?scale*point.gravelEdge:bound-scale*railInset(point,side)
        const endEdge=variableWidth&&side<0&&next.grassEdge?scale*next.grassEdge:variableWidth&&next.gravelSide===side?scale*next.gravelEdge:bound-scale*railInset(next,side)
        uv.push(origin,dist,startEdge,dist,origin,dist+step/repeat,endEdge,dist+step/repeat)
      }else if(variableWidth||mat===oldTown){
        const side=Math.sign(outside),scale=mat===oldTown?1/repeat:-1/repeat
        uv.push(0,dist,span+scale*railInset(point,side),dist,0,dist+step/repeat,span+scale*railInset(next,side),dist+step/repeat)
      }else uv.push(0,dist,span,dist,0,dist+step/repeat,span,dist+step/repeat)
      if(stripe){
        const inner=(inside/width+1)*.5,outer=(outside/width+1)*.5
        const first=(index+.5)/surface.rows,last=(index+1.5)/surface.rows
        sampleRoad.push(inner,first,outer,first,inner,last,outer,last)
      }
      indices.push(start,start+1,start+2,start+1,start+3,start+2)
      if(mat===falloff)colors.push(1,1,1,0,1,1,1,1,1,1,1,0,1,1,1,1)
      else if(tint){color.set(tint(index));for(let vertex=0;vertex<4;vertex++)colors.push(color.r,color.g,color.b)}
    }
    if(!indices.length)return
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    if(stripe)geo.setAttribute('sampleRoad',new T.Float32BufferAttribute(sampleRoad,2))
    if(splices)geo.setAttribute('splice',new T.Float32BufferAttribute(splices,1))
    if(mat===falloff)geo.setAttribute('color',new T.Float32BufferAttribute(colors,4))
    else if(tint)geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    geo.setIndex(indices);geo.computeVertexNormals()
    if(splices)steelReflections(geo)
    const mesh=add(scene,geo,mat);mesh.receiveShadow=mat!==fence&&mat!==guide
    return mesh
  }
  const pavementMesh=ribbon(road,-width,width,0,0,2*width)
  if(laguna||startingPaint)pavementMesh.name='apex-pavement'
  const outsideDeck=suzuka?suzukaBanks(scene,path,offset,turf):null
  if(suzuka){
    const upper=get(Math.round(4691/step)),vertices=[],indices=[],colors=[]
    const low=Math.round(2568/step),high=Math.round(2652/step)
    for(let index=low;index<=high;index++){
      const row=get(index)
      for(const side of [-wall,-width,0,width,wall]){
        const [east,up,south]=offset(row,side,.019)
        const gap=Math.abs((east-upper.x)*upper.rx+(south-upper.z)*upper.rz)
        const shade=1-T.MathUtils.smoothstep(gap,upper.width+3,upper.width+8.5)
        vertices.push(east,up,south);colors.push(.039,.053,.071,shade*(settings.quality<=.8 ? .53 : .34))
        if(index>low&&side!==-wall){
          const point=vertices.length/3-1
          indices.push(point-6,point-5,point-1,point-5,point,point-1)
        }
      }
    }
    const shadow=new T.BufferGeometry()
    shadow.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    shadow.setAttribute('color',new T.Float32BufferAttribute(colors,4));shadow.setIndex(indices)
    add(scene,shadow,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,depthWrite:false}))
  }
  waterLayer?.bindRoad?.(pavementMesh.geometry)
  pavementMesh.onBeforeRender=()=>{if(surface.flush())rubberMap.needsUpdate=true}
  if(settings.line)ribbon(guide,-0.14,0.14,0.026,0.026,1,(_,index)=>Math.floor(index*step/2)%3!==0,index=>{
    const speeds=settings.speeds,drop=speeds[index]-speeds[(index+Math.round(12/step))%count]
    return drop>0.85?0xff361e:Math.abs(get(index).curve)>0.008?0xffc126:0x34e7c0
  })
  const panelLength=track.length/Math.round(track.length/25.6)
  const montreal=track.id==='CA'
  const woodlandBanks=[]
  const concrete=concreteWall(track.id)
  const detailedWall=laguna&&settings.quality>.8
  const speedwayWall=daytona||shortOval||concrete?daytonaWall(panelLength,laguna,wet,false,detailedWall):null
  const wallBacking=laguna?daytonaWall(panelLength,true,wet,true):null
  const sarthe=track.id==='FR'?sartheRoad(scene,path,asphalt,wet):null
  const wallTone=laguna?null:index=>[0xf2f3ef,0xf9fbfb,0xfffcf9,0xebece9,0xfafafa][Math.floor(index*step/5.8)%5]
  if(detailedWall)montereyCoping(scene,path,walls,wet)
  for(const side of [-1,1]){
    const edge=delta=>side*(width+delta)
    if(daytona||shortOval){
      if(shortOval){
        ribbon(whiteBoundary,edge(-.185),edge(-.035),.014,.014,3.54)
      }else if(side<0){
        for(const start of [-.325,-.032])ribbon(yellowBoundary,edge(start),edge(start+.153),.014,.014,3.92)
      }else{
        ribbon(whiteBoundary,edge(-.15),edge(-.012),.014,.014,3.54)
        for(const seam of [-1,1])ribbon(shadow,seam*width/3-.012,seam*width/3+.012,.007,.007)
      }
      ribbon(apron,edge(0),wall*side,-.007,-.014,2*width)
      ribbon(falloff,(wall-.89)*side,wall*side,.014,.008)
      ribbon(turf,wall*side,side*44,-.069,-3.82,10)
      const top=side>0?1.244:.921,front=(wall-.075)*side,back=(wall+.42)*side
      ribbon(speedwayWall,front,front,-.094,top,panelLength,null,wallTone)
      ribbon(white,front,back,top,top-.025)
      ribbon(grey,back,back,-.17,top-.025)
      ribbon(shadow,(wall-.081)*side,(wall-.081)*side,-.06,.076)
      if(side>0){
        for(const level of [.31,.605,.902])ribbon(grey,wall-.082,wall-.082,level-.005,level+.005)
        ribbon(fence,wall,wall,top,3.75,1.55)
        ribbon(fence,wall,wall-.41,3.75,4.52,1.55)
        for(const height of [1.65,2.34,3.02,3.72])ribbon(shadow,wall,wall,height,height+.026)
        ribbon(shadow,wall-.41,wall-.41,4.49,4.54)
      }
      continue
    }
    const boundary=ribbon(whiteBoundary,edge(-0.22),edge(-0.034),0.012,0.012,4.76,sarthe?(point,index)=>!sarthe.contains(point,index):null)
    if(laguna||startingPaint)curveBoundary(path,boundary,side)
    const pit=index=>pitShoulder(track,index*step,side)
    const shoulderWidth=laguna?lagunaShoulder:1.56
    ribbon(pavers?grey:apron,edge(0),edge(shoulderWidth),shoulderLevel,shoulderLevel,12,(point,index)=>!pit(index)&&!sarthe?.contains(point,index))
    if(sarthe)ribbon(sarthe.shoulder,edge(0),edge(1.56),-.006,-.006,12,sarthe.contains)
    if(suzuka&&side<0){
      const exit=track.landmarks[8].exit,repeat=3.45
      ribbon(degnerExit(wet,settings.race),edge(0),edge(1.56),.006,.006,repeat,(_,index)=>index*step>exit+8&&index*step<2580,null,repeat/1.56)
    }
    const turn=point=>!track.oval&&Math.abs(point.curve)>0.0016
    const stripes=track.id==='FR'?[0x1765a7,0xf3c51d]:track.id==='BE'?[0xf3c51d,0xd2281e]:track.id==='GB'?[0xf2f2ef,0x252628]:[0xf2f2ef,0xe83125]
    const glenPaint=[0xf2ca54,0xc33631,0x2764a6]
    const paint=index=>glen?glenPaint[Math.floor(index*step/4.56)%3]:laguna?lagunaKerbColor((index+.5)*step,side):track.id==='IT'?[0xe6322d,0xf6f6ef,0x138049][index%3]:stripes[index%2]
    const raised=(point,index)=>raisedKerb(track,point,(index+.5)*step,side)
    if(curb)kerbMesh(scene,path,offset,side,raisedPaint,settings.quality,raised,paint,kerbTiles)
    if(track.id==='MC')ribbon(curb,edge(0),edge(1.05),.003,.003,1,(point,index)=>turn(point)&&!raised(point,index),paint)
    if(laguna||glen)ribbon(curb,edge(0),edge(1.05),.003,.003,step,point=>point.kerbMask&(side<0?4:8),side>0?()=>glen?0xdbcfc2:0x289578:paint)
    if(!glen)ribbon(white,edge(laguna?lagunaStripe.inner:1.49),edge(laguna?lagunaStripe.outer:1.57),0.003,0.003,1,laguna?raised:turn)
    const gravel=(point,index)=>pavers||glen?point.gravelSide===side:laguna?lagunaGravel(path,index,side):!track.oval&&!track.city&&(Math.sign(point.curve)===-side&&Math.abs(point.curve)>0.004||suzuka&&side<0&&index*step>=2474&&index*step<2580)
    const paved=(point,index)=>glen?point.apronMask&(side<0?1:2):montreal&&railInset(point,side)<0&&railInset(get(index+1),side)<0
    const barrier=concrete||glen?(point,across,height)=>offset(point,side*Math.max(width+.04,side*across-railInset(point,side)),height):offset
    const shoulder=laguna||glen?(point,across,height)=>Math.abs(across)===wall?barrier(point,across,height):offset(point,across,height):offset
    if(glen){
      const paving=(point,across,height)=>{
        if(Math.abs(across)===wall){
          if(side<0&&point.grassEdge)return offset(point,edge(point.grassEdge),-.016)
          if(point.gravelSide===side)return offset(point,edge(point.gravelEdge),.006)
        }
        return shoulder(point,across,height)
      }
      ribbon(apron,edge(1.56),wall*side,-.006,-.016,12,paved,null,1,paving).name=`glen-paving-${side}`
      if(side<0){
        const section=(inside,outside)=>{
          const margin=(point,across)=>across===-wall?(outside&&point[outside])??5.52-railInset(point,-1):point[inside]
          const project=(point,across,height)=>offset(point,edge(margin(point,across)),height)
          project.margin=margin
          return project
        }
        const withinAccess=(point,index)=>point.accessEdge&&get(index+1).accessEdge
        const pathSurface=new T.MeshStandardMaterial({map:asphalt,bumpMap:asphalt,bumpScale:.012,roughness:wet?.51:.88,side:T.DoubleSide,color:wet?0x9c9690:0xd7cdbc})
        ribbon(turf,edge(1.56),-wall,-.016,-.016,5.6,(point,index)=>point.grassEdge&&get(index+1).grassEdge,null,1,section('grassEdge','accessEdge')).name='glen-loop-verge'
        ribbon(pathSurface,edge(1.56),-wall,-.016,-.016,5.6,withinAccess,null,1,section('accessEdge','accessOuter')).name='glen-loop-access'
        ribbon(turf,edge(1.56),-wall,-.016,-.016,5.6,withinAccess,null,1,section('accessOuter')).name='glen-loop-strip'
      }
    }
    ribbon(track.city?grey:turf,edge(shoulderWidth),wall*side,-0.008,-0.016,5.6,(point,index)=>!gravel(point,index)&&!pit(index)&&point.paverSide!==side&&!paved(point,index),null,1,glen?shoulder:offset)
    if(pavers)ribbon(pavers,edge(1.56),wall*side,-.008,-.016,4.12,point=>point.paverSide===side)
    if(pitBounds[track.id]&&side===pitSide(track.id))ribbon(flat(0xaeb2b5,asphalt),edge(0),wall*side,-0.006,-0.016,9,(_,index)=>pit(index))
    if(oldTown){
      const footpath=(_,index)=>index*step>2370&&index*step<2750
      const coping=(point,across,height)=>Math.abs(across)<wall+1?barrier(point,across,height):offset(point,across,height)
      ribbon(oldTown,(wall+.339)*side,(wall+1.62)*side,.135,.088,6.48,footpath,null,1,coping)
      ribbon(grey,(wall+.337)*side,(wall+.339)*side,-.02,.135,12,footpath,null,1,barrier)
      ribbon(grey,(wall+1.62)*side,(wall+1.62)*side,-1.92,.088,12,footpath)
    }
    if(glen){
      const withinTrap=(point,index)=>point.gravelSide===side&&get(index+1).gravelSide===side
      const trap=(point,across,height)=>Math.abs(across)===wall?offset(point,edge(point.gravelOuter),point.gravelHeight):offset(point,edge(point.gravelEdge),height)
      ribbon(pebbles,edge(1.56),wall*side,.006,.004,2.65,withinTrap,null,1,trap).name=`glen-gravel-${side}`
      if(side>0){
        const verge=(point,across,height)=>across===wall?barrier(point,across,height):offset(point,edge(point.gravelOuter),point.gravelHeight)
        ribbon(turf,edge(1.56),wall,.004,.006,5.6,withinTrap,null,1,verge).name='glen-trap-verge'
      }
    }else if(laguna&&side>0){
      const paving=montereyPaving(settings)
      const margin=(point,across)=>across===wall?lagunaGravelEdge(point,side):lagunaShoulder
      const apronEdge=(point,across,height)=>offset(point,edge(margin(point,across)),height)
      apronEdge.margin=margin
      const pavedApron=ribbon(paving,edge(shoulderWidth),wall,-.006,-.008,6.7,(point,index)=>point.apronEdge&&!point.greenApron&&get(index+1).apronEdge,null,1,apronEdge)
      pavedApron.name='monterey-paving'
      finishMontereyPaving(pavedApron,path,wet)
      const green=corkscrewMaterial(settings),extent=corkscrewPaint.at(-1)[0]-corkscrewPaint[0][0]
      ribbon(green,edge(shoulderWidth),wall,-.006,-.008,extent,(point,index)=>point.greenApron&&get(index+1).greenApron,null,1,apronEdge).name='monterey-green'
      const trap=(point,across,height)=>across===wall?barrier(point,across,height):offset(point,edge(lagunaGravelEdge(point,side)),height)
      trap.margin=(point,across)=>across===wall?5.52-railInset(point,side):lagunaGravelEdge(point,side)
      ribbon(pebbles,edge(shoulderWidth),wall,-.008,-.016,2.65,gravel,null,1,trap).name='monterey-gravel-right'
    }else{
      const trap=ribbon(pebbles,edge(shoulderWidth),wall*side,-0.008,-0.016,2.65,(point,index)=>gravel(point,index)&&!paved(point,index),null,1,shoulder)
      if(laguna)trap.name='monterey-gravel-left'
    }
    ribbon(falloff,(wall-1.03)*side,wall*side,0.014,0.008,12,null,null,1,barrier)
    const highFence=suzuka||glen?(_,index)=>hasCatchFence(track.id,(index+.5)*step,side):null
    ribbon(falloff,(wall+0.13)*side,(wall+0.13)*side,1.28,0.67,12,highFence,null,1,barrier)
    const bank=ribbon(track.city?grey:turf,wall*side,side*(track.city?wall+3.5:44),-0.069,-3.82,10,outsideDeck,null,1,shoulder)
    if(glen)bank.name=`glen-bank-${side}`
    if(track.id==='IT')bank.name=`monza-bank-${side}`
    if(laguna||glen||track.id==='IT'||track.id==='BE')woodlandBanks.push([side,bank])
    if(concrete){
      const front=wall*side,back=(wall+.34)*side
      ribbon(speedwayWall,front,front,-.09,detailedWall?1:1.02,panelLength,null,wallTone,1.338/1.11,barrier,walls?.[side])
      if(!detailedWall)ribbon(white,front,back,1.02,1.01,12,null,null,1,barrier)
      if(wallBacking)ribbon(wallBacking,back,back,-.15,detailedWall?.99:1.01,panelLength,null,wallTone,1.338/1.11,barrier,walls[side])
      else ribbon(grey,back,back,-.15,1.01,12,null,null,1,barrier)
      if(montreal&&side>0){
        const exit=track.landmarks[13].exit
        ribbon(flat(0x1272dd),edge(1.28),edge(1.47),.018,.018,12,(_,index)=>index*step>exit-8&&index*step<exit+87)
      }
    }else{
      const railColor=suzuka&&side>0?index=>{
        const paint=guardrailPaint(track.id,side,(index+.5)*step)
        return paint===guardrailPaint(track.id)?railTint(index):paint
      }:railTint
      ribbon(shadow,wall*side,wall*side,-0.12,0.94,12,null,null,1,barrier)
      if(impactRails)impactRails[side]=[]
      for(const up of [0.135,0.429,0.723]){
        const fold=ribbon(railFold,wall*side,(wall-0.115)*side,up-0.091,up+0.013,12,null,railColor,1,barrier)
        const face=ribbon(railFace,(wall-0.115)*side,wall*side,up+0.013,up+0.159,12,null,railColor,1,barrier)
        if(impactRails)impactRails[side].push(fold.geometry,face.geometry)
      }
      ribbon(railFace,wall*side,wall*side,0.9,1.02,12,null,railColor,1,barrier)
      if(glen){
        const open=(point,index)=>!highFence(point,index)
        ribbon(railFace,wall*side,(wall+.143)*side,1.02,1.023,12,open,railColor,1,barrier)
        ribbon(railFold,(wall+.143)*side,(wall+.143)*side,1.023,.917,12,open,railColor,1,barrier)
      }
    }
    if(glen){
      glenFence(scene,path,side,fence,shadow,settings.quality,walls[side])
      continue
    }
    if(laguna){
      montereyFence(scene,side,walls[side],fence,shadow)
      continue
    }
    ribbon(fence,wall*side,wall*side,1.02,3.75,1.55,highFence,null,1,barrier)
    ribbon(fence,wall*side,(wall-0.41)*side,3.75,4.52,1.55,highFence,null,1,barrier)
    ribbon(shadow,wall*side,wall*side,3.71,3.76,12,highFence,null,1,barrier)
    ribbon(shadow,(wall-0.41)*side,(wall-0.41)*side,4.49,4.54,12,highFence,null,1,barrier)
  }
  function paintGround(row,lateral,forward,length,depth,material){
    const strip=add(scene,new T.PlaneGeometry(length,depth),material,...offset(row,lateral,0.032))
    strip.rotation.set(-Math.PI/2+row.grade,-row.yaw,-row.bank,'YZX')
    strip.position.x+=forward*row.rz;strip.position.z-=forward*row.rx;strip.position.y+=forward*row.grade
    strip.receiveShadow=true
  }
  if(daytona){
    const point=get(0),slope=Math.hypot(1,point.bank),span=2*point.width*slope
    const finish=add(scene,new T.PlaneGeometry(span,span/8),flat(0xffffff,grid),...offset(point,0,.031))
    finish.rotation.set(-Math.PI/2+point.grade,-point.yaw,-Math.atan(point.bank),'YZX')
    finish.receiveShadow=true
  }else if(track.id==='US6'||track.id==='US4'){
    const bricks=texture(2048,128,ctx=>{
      const random=generator(1909)
      ctx.fillStyle='#483934';ctx.fillRect(0,0,2048,128)
      for(let row=0;row<8;row++)for(let column=-1;column<74;column++){
        const left=column*28+(row%2)*14,top=row*16
        ctx.fillStyle=`hsl(${9+random()*12} ${25+random()*16}% ${34+random()*19}%)`
        ctx.fillRect(left+0.6,top+0.6,26.8,14.8)
        ctx.fillStyle='#fedec34d';ctx.fillRect(left+1,top+1,26,1)
      }
      for(let fleck=0;fleck<24000;fleck++){
        ctx.fillStyle=random()<0.55?'#21161752':'#fcdfbb43';ctx.fillRect(random()*2048,random()*128,1.6,1.3)
      }
    })
    const span=2*(get(0).width??width)
    paintGround(get(0),0,0,span,0.9144,flat(0xffffff,bricks))
    for(const side of [-1,1])paintGround(get(0),0,side*0.52,span,0.105,white)
  }
  if(settings.grid!==false&&!startingPaint){
    const vertices=[],indices=[],wear=[],levels=[],triangles=[]
    const random=generator(15243+track.index)
    function gridEdge(station,lateral,height=0.022){
      const sample=station/step,index=Math.floor(sample),fraction=sample-index
      const anchor=row=>offset(row,lateral*width/(row.width??width),height)
      const before=anchor(get(index)),after=anchor(get(index+1))
      return before.map((value,axis)=>value+(after[axis]-value)*fraction)
    }
    function stripe(station,lateral,span,depth){
      const base=vertices.length/3
      for(const end of [-1,1])for(const side of [-1,1])vertices.push(...gridEdge(station+end*depth/2,lateral+side*span/2))
      indices.push(base,base+1,base+2,base+1,base+3,base+2)
    }
    function launchMarks(station,lateral){
      const length=3.4+random()*5.4,drift=(random()-0.5)*0.33
      const halfTrack=0.75+random()*0.089,intensity=0.07+random()*0.23
      for(const sign of [-1,1]){
        const tire=lateral+sign*halfTrack
        for(let segment=0;segment<=16;segment++){
          const phase=segment/16,center=tire+drift*phase**2
          const distance=station-1.41+length*phase
          const opacity=intensity*Math.min(1,phase*9)*(1-phase)*(0.66+random()*0.34)
          const base=wear.length/3
          for(const across of [-0.19,-0.125,-0.035,0.071,0.13,0.19]){
            wear.push(...gridEdge(distance,center+across,0.013))
            levels.push(1,1,1,Math.abs(across)>0.15?0:opacity*(0.74+random()*0.26))
          }
          if(segment)for(let strip=base;strip<base+5;strip++)triangles.push(strip-6,strip-5,strip,strip-5,strip+1,strip)
        }
      }
    }
    for(let index=-19;index<5;index++){
      const {distance,side}=gridPosition(path,index),front=distance+2.83
      stripe(front,side,2.64,0.14)
      for(const edge of [-1,1])stripe(front-0.58,side+edge*1.25,0.14,1.02)
      launchMarks(distance,side)
    }
    const paint=new T.BufferGeometry()
    paint.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    paint.setIndex(indices);paint.computeVertexNormals()
    add(scene,paint,white).receiveShadow=true
    const traces=new T.BufferGeometry()
    traces.setAttribute('position',new T.Float32BufferAttribute(wear,3))
    traces.setAttribute('color',new T.Float32BufferAttribute(levels,4))
    traces.setIndex(triangles)
    add(scene,traces,falloff)
  }
  const floor=add(scene,new T.PlaneGeometry(12000,12000),ground,0,Math.min(...points.map(point=>point.y))-3.61)
  if(daytona||shortOval){
    ground.map=grass
    ground.color.copy(turf.color)
    const uv=floor.geometry.attributes.uv
    for(let index=0;index<uv.count;index++)uv.setXY(index,uv.getX(index)*680,uv.getY(index)*842)
  }
  floor.rotation.x=-Math.PI/2
  surroundings(scene,path,offset,wall,settings,laguna?walls:null)
  landmarks(scene,path,settings)
  const markers=laguna?(environment.montereyBoards??=[1,2,3,4].map(value=>environment.boardFace(value))):
    track.id==='IT'?(environment.monzaBoards??=[50,100,150].map(value=>environment.boardFace(value,false,true))):
    glen?(environment.glenBoards??=[100,200,300,400,500].map(value=>environment.boardFace(value,true))):boards
  trackside(scene,path,settings,markers)
  const fitBanks=groundAt=>laguna||glen||track.id==='BE'?fitHillsideBanks(path,woodlandBanks,groundAt):{forestFloor:woodlandFloor(woodlandBanks,groundAt)}
  terrain(scene,path,settings,woodlandBanks.length?fitBanks:null)
  foliage(scene,path,settings)
  if(kerbTiles.length){
    const update=scene.userData.update
    let east=Infinity,south=Infinity
    scene.userData.update=sim=>{
      update?.(sim)
      if((east-sim.x)**2+(south-sim.z)**2<9**2)return
      east=sim.x;south=sim.z
      for(const {mesh,center,limit} of kerbTiles)mesh.visible=(east-center.x)**2+(south-center.z)**2<limit
    }
  }
  return scene
}
