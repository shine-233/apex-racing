import {bindDrivePavement} from './ray-drive-irradiance.js'
import {installDriveSky} from './sky-sources.js'
import {montereyCopingProfile,montereyCableProfile} from './monterey-barrier-profile.js'
import {indexSarthePaint} from './sarthe-paint-rays.js'
import {launchLayout} from './ray-drive-launch.js'
import {runoffIndex} from './ray-drive-runoff.js'
import {indexFencePanels} from './ray-drive-fence.js'
import {indexCurvePaint} from './curve-paint-rays.js'
import {RibbonIndex,ribbonBlock} from './track-ribbon-index.js'
import * as T from 'three'
import {add,texture} from './models.js'
import {skyDome,preparePanorama,preparePavement,pavement,fenceMap,generator,surfaceRelief} from './materials.js'
import {surroundings} from './scenery.js'
import {weatherInputs} from './weather-volume-inputs.js'
import {finishRaceHorizon} from './race-horizon.js'
import {dressVerge,terrain,terrainSun,toeMowing} from './terrain.js'
import {foliage,prewarmVegetation,vergeCanopy} from './foliage.js'
import {landmarks} from './landmarks.js'
import {trackside,maxRailCrush} from './trackside.js'
import {runningSurface,pitShoulder,pitSide,pitBounds,hasCatchFence,railInset,roadHeight,concreteWall,guardrailPaint,glenPaint,glenPost,glenCrown,glenTies,kerbDivisions,kerbProfile,shoulderLevel,lagunaGravel} from './surface.js'
import {raisedKerb,kerbScale} from './tyres.js'
import {corkscrewPaint,lagunaKerbColor,lagunaGravelEdge,lagunaShoulder,lagunaStripe,yellowLip,lipProfile,lipBands} from './laguna.js'
import {gridPosition} from './grid-position.js'
import {cars} from './catalog.js'
import {roadWater} from './reflections.js'
import {roadJointShader} from './road-joints.js'
import {pavingHistory,pavementWearGLSL} from './pavement-wear.js'
import {brakingGuide} from './pavement-guide.js'
import {Reflector} from 'three/addons/objects/Reflector.js'
import {cacheSunShadow,fitSunBias,receiveGroundShadow} from './sun-shadow.js'
import {installRaceCascade} from './race-cascade.js'
import {installRaceLights} from './race-lights.js'
import {installUrbanSkyline} from './urban-skyline.js'
import {addSuzukaDetails} from './suzuka-detail.js'
import {addEifelDetails} from './eifel-detail.js'
import {addGbDetails} from './gb-detail.js'
import {addSpielbergDetails} from './spielberg-detail.js'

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

// Keep the sampling pattern fixed as the camera orbits.
function discSamples(count,scaleX=1,scaleY=1,rotation=0){
  const offsets=new Float32Array(2*count)
  for(let index=0;index<count;index++){
    const angle=index*2.39996323+rotation,radius=Math.sqrt((index+.5)/count)
    offsets[2*index]=Math.cos(angle)*radius*scaleX
    offsets[2*index+1]=Math.sin(angle)*radius*scaleY
  }
  return offsets
}

function showroomShadow(light,shadowZoom){
  const material=new T.ShadowMaterial({opacity:.21,depthWrite:false})
  const camera=light.shadow.camera
  const span=camera.top-camera.bottom,range=camera.far-camera.near
  const horizontal=Math.hypot(light.position.x,light.position.z)
  const slope=horizontal/light.position.y
  const rise=light.position.y/light.position.length()
  // Both passes cover the entire disc. At full softness the final filter
  // reuses all detected blockers, including isolated thin struts.
  const samples=new Float32Array(55*2)
  samples.set(discSamples(22,1,rise))
  samples.set(discSamples(33,1,rise,Math.PI),22*2)
  material.onBeforeCompile=shader=>{
    shader.uniforms.floorDisc={value:samples}
    shader.uniforms.shadowZoom=shadowZoom
    shader.uniforms.floorSlope={value:slope*span/range}
    shader.uniforms.penumbraScale={value:.055*range/span}
    shader.fragmentShader=shader.fragmentShader.replace('#include <shadowmask_pars_fragment>',`
      #include <shadowmask_pars_fragment>
      uniform vec2 floorDisc[55];
      uniform float floorSlope,penumbraScale,shadowZoom;
      #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0 && !defined(SHADOWMAP_TYPE_VSM)
      float floorGap(vec3 point,vec2 offset){
        // Avoid implicit derivatives inside the non-uniform penumbra branches.
        float depth=unpackRGBAToDepth(textureLod(directionalShadowMap[0],point.xy+offset,0.));
        return max(0.,point.z+offset.y*(floorSlope/shadowZoom)-depth);
      }
      float floorVisibility(){
        if(!receiveShadow)return 1.;
        vec3 point=vDirectionalShadowCoord[0].xyz/vDirectionalShadowCoord[0].w;
        if(any(lessThan(point,vec3(0.)))||any(greaterThan(point,vec3(1.))))return 1.;
        point.z+=directionalLightShadows[0].shadowBias;
        // Resolve the four nearest texels first, including subpixel tyre and wing edges.
        vec2 size=directionalLightShadows[0].shadowMapSize;
        vec2 phase=fract(point.xy*size-.5);
        vec2 lo=-phase/size,hi=(1.-phase)/size;
        vec4 gaps=vec4(floorGap(point,lo),floorGap(point,vec2(hi.x,lo.y)),
                       floorGap(point,vec2(lo.x,hi.y)),floorGap(point,hi));
        vec4 weights=vec4(1.-phase.x,phase.x,1.-phase.x,phase.x)*vec4(1.-phase.yy,phase.yy);
        float contact=dot(weights,sign(gaps));
        float intensity=directionalLightShadows[0].shadowIntensity;
        float maxRadius=.0105*shadowZoom;
        // Nearby blockers carry more weight where wing and wheel projections overlap.
        float separation=dot(weights,gaps)*6.,blocked=contact*6.,outerHits=0.;
        for(int sampleIndex=0;sampleIndex<22;sampleIndex++){
          vec2 offset=floorDisc[sampleIndex];
          float gap=floorGap(point,offset*maxRadius);
          float weight=1.-.75*dot(offset,offset);
          separation+=gap*weight;
          blocked+=sign(gap)*weight;
          outerHits+=sign(gap);
        }
        if(blocked<=0.)return 1.;
        float radius=min(maxRadius,separation/blocked*penumbraScale*.9*shadowZoom);
        float softness=smoothstep(.65,2.8,radius*size.y);
        if(softness<=0.)return 1.-intensity*contact;
        float coverage=radius>=maxRadius?outerHits:0.;
        if(radius<maxRadius){
          for(int sampleIndex=0;sampleIndex<22;sampleIndex++){
            coverage+=sign(floorGap(point,floorDisc[sampleIndex]*radius));
          }
        }
        for(int sampleIndex=22;sampleIndex<55;sampleIndex++){
          coverage+=sign(floorGap(point,floorDisc[sampleIndex]*radius));
        }
        return 1.-intensity*mix(contact,coverage/55.,softness);
      }
      #else
      float floorVisibility(){return getShadowMask();}
      #endif
      `).replace('1.0 - getShadowMask()', '1.0 - floorVisibility()')
  }
  return material
}

function fitShowroomFloor(scene,light,shadow,shadowZoom){
  const footprint=new T.Box3(),part=new T.Box3(),frame=new T.Box3()
  const project=new T.Matrix4(),transform=new T.Matrix4()
  const lightAxes=new T.Matrix4().lookAt(light.position,light.target.position,light.shadow.camera.up).transpose()
  let halfSpan=0
  scene.addEventListener('childadded',({child})=>{
    if(child.isGroup)halfSpan=0
  })
  const expand=mesh=>{
    if(!mesh.castShadow||!mesh.isMesh||mesh.material.visible===false)return
    const source=mesh.isInstancedMesh?mesh:mesh.geometry
    if(!source.boundingBox)source.computeBoundingBox()
    transform.multiplyMatrices(project,mesh.matrixWorld)
    footprint.union(part.copy(source.boundingBox).applyMatrix4(transform))
    transform.multiplyMatrices(lightAxes,mesh.matrixWorld)
    frame.union(part.copy(source.boundingBox).applyMatrix4(transform))
  }
  const prepare=scene.onBeforeRender
  scene.onBeforeRender=function(renderer,world,camera,target){
    prepare.call(this,renderer,world,camera,target)
    // The same showroom persists across quality changes. Drop its offscreen
    // mirror once when low quality hides both the reflection and the shadow.
    if(shadow.visible&&!light.castShadow&&!scene.userData.mirror.visible){
      scene.userData.mirror.getRenderTarget().dispose()
    }
    shadow.visible=light.castShadow
    if(!shadow.visible||!renderer.shadowMap.autoUpdate||!light.shadow.needsUpdate)return
    const {x,y,z}=light.position
    const height=shadow.position.y
    project.set(1,-x/y,0,height*x/y, 0,0,0,height, 0,-z/y,1,height*z/y, 0,0,0,1)
    footprint.makeEmpty()
    frame.makeEmpty()
    scene.traverseVisible(expand)
    if(footprint.isEmpty())return
    // Fit once per vehicle and only grow if a moving wing needs more room.
    const edge=Math.max(-frame.min.x,-frame.min.y,frame.max.x,frame.max.y)
    if(edge+.1>halfSpan){
      halfSpan=Math.ceil((edge+.18)*8)/8
      const camera=light.shadow.camera
      camera.zoom=shadowZoom.value=camera.top/halfSpan
      camera.updateProjectionMatrix()
      fitSunBias(light.shadow)
    }
    // Allow for the largest penumbra and GPU-only tyre deformation.
    footprint.expandByScalar(.13)
    footprint.getCenter(shadow.position)
    shadow.scale.set(footprint.max.x-footprint.min.x,footprint.max.z-footprint.min.z,1)
    shadow.updateMatrixWorld()
  }
}

export function showroom(wet=false){
  // Let the car selection screen overlap track texture generation.
  prewarmSky(wet)
  const scene=new T.Scene();scene.environment=studioMap;scene.environmentIntensity=1.36
  const light=new T.DirectionalLight(0xfff6e9,1.63);light.position.set(3,8,-4);scene.add(light)
  light.castShadow=true;light.shadow.mapSize.set(2048,2048)
  Object.assign(light.shadow.camera,{left:-3.5,right:3.5,top:3.5,bottom:-3.5,near:3,far:16})
  light.shadow.camera.updateProjectionMatrix()
  fitSunBias(light.shadow)
  light.shadow.autoUpdate=false
  cacheSunShadow(scene,light)
  const rim=new T.DirectionalLight(0xb9d7ff,1.72);rim.position.set(-4,4,3);scene.add(rim)
  scene.add(new T.HemisphereLight(0xfafcff,0x777f89,1.1))
  const floor=texture(1024,1024,ctx=>{
    const fade=ctx.createRadialGradient(512,512,20,512,512,510)
    fade.addColorStop(0,'#33405385');fade.addColorStop(0.58,'#4c586833');fade.addColorStop(1,'#63739400')
    ctx.fillStyle=fade;ctx.fillRect(0,0,1024,1024)
  })
  const ground=add(scene,new T.PlaneGeometry(14,13),new T.MeshBasicMaterial({map:floor,transparent:true,depthWrite:false}),0,0,0)
  ground.rotation.x=-Math.PI/2;ground.renderOrder=-4
  const shadowZoom={value:1}
  const shadow=add(scene,new T.PlaneGeometry(1,1),showroomShadow(light,shadowZoom),0,0.001,0)
  shadow.rotation.x=-Math.PI/2;shadow.receiveShadow=true;shadow.renderOrder=-2
  fitShowroomFloor(scene,light,shadow,shadowZoom)
  const mirror=new Reflector(new T.PlaneGeometry(16,16),{textureWidth:768,textureHeight:512,multisample:0,shader:{
    ...Reflector.ReflectorShader,
    vertexShader:Reflector.ReflectorShader.vertexShader.replace('void main() {',
      'varying vec2 floorPoint; void main() { floorPoint=position.xy;'),
    fragmentShader:`
      uniform sampler2D tDiffuse;
      uniform vec2 contactExtent;
      uniform vec4 tyrePatches[4];
      uniform vec2 mirrorDisc[24];
      varying vec4 vUv;
      varying vec2 floorPoint;
      void main(){
        vec2 gap=max(abs(floorPoint)-contactExtent,vec2(0.));
        float distanceToCar=length(gap);
        if(distanceToCar>=5.8||vUv.w<=0.)discard;
        vec2 coord=vUv.xy/vUv.w;
        float distanceToTyre=1.;
        for(int wheel=0;wheel<4;wheel++){
          vec4 patchBounds=tyrePatches[wheel];
          vec2 clearance=max(abs(floorPoint-patchBounds.xy)-patchBounds.zw,vec2(0.));
          distanceToTyre=min(distanceToTyre,dot(clearance,clearance));
        }
        float blur=mix(.26,.46,smoothstep(.0,.14,distanceToTyre))+.78*smoothstep(.03,1.65,distanceToCar);
        float fade=1.-smoothstep(1.65,5.8,distanceToCar);
        vec3 viewRay=normalize(cameraPosition-vec3(floorPoint.x,.002,-floorPoint.y));
        float grazing=1.-clamp(viewRay.y,0.,1.);
        float reflectance=.15+.07*grazing*grazing*grazing;
        vec4 sum=textureLod(tDiffuse,coord,0.)*2.;
        #pragma unroll_loop_start
        for(int i=0;i<24;i++){
          sum+=textureLod(tDiffuse,coord+mirrorDisc[i]*blur,0.)*(1.-.5*(float(UNROLLED_LOOP_INDEX)+.5)/24.);
        }
        #pragma unroll_loop_end
        sum/=20.;
        gl_FragColor=vec4(sum.rgb/max(sum.a,0.001),sum.a*reflectance*fade);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }})
  mirror.rotation.x=-Math.PI/2;mirror.position.y=0.002;mirror.renderOrder=-3
  mirror.material.transparent=true;mirror.material.depthWrite=false
  const contactExtent=new T.Vector2(.84,1.55)
  const tyrePatches=Array.from({length:4},()=>new T.Vector4())
  mirror.material.uniforms.contactExtent={value:contactExtent}
  mirror.material.uniforms.tyrePatches={value:tyrePatches}
  mirror.material.uniforms.mirrorDisc={value:discSamples(24,.0132,.027)}
  scene.addEventListener('childadded',({child})=>{
    if(!child.isGroup)return
    let halfTrack=0,halfBase=0,wheel=0
    for(const patch of child.children){
      if(patch.name!=='wheel-contact')continue
      const {width,height}=patch.geometry.parameters
      tyrePatches[wheel++].set(patch.position.x,-patch.position.z,width*.2,height*.13)
      halfTrack=Math.max(halfTrack,Math.abs(patch.position.x))
      halfBase=Math.max(halfBase,Math.abs(patch.position.z))
    }
    if(halfBase)contactExtent.set(halfTrack,halfBase)
  })
  scene.add(mirror);scene.userData.mirror=mirror
  return scene
}

function generateEnvironment(){
  pavementTask?.cancel()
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
  const asphalt=groundMaps.asphalt??pavement(),grass=groundMaps.grass??pavement(true)
  return {asphalt,grass,chain:fenceMap(),grid,boards:[50,100,150].map(value=>boardFace(value)),boardFace}
}
let environment
const trackMapUsers=new WeakMap()
const flat=(color,map=null)=>new T.MeshLambertMaterial({color,map,side:T.DoubleSide})

const skies={}
const skyTasks=new Map()
const groundMaps={}
let pavementTask

export function prewarmSky(wet=false,background=false){
  wet=!!wet
  let task=skyTasks.get(wet)
  const ready=wet?skies.rain:skies.hills||skies.lowland
  if(!ready&&!task){
    task=preparePanorama(wet,skies,background)
    if(task){
      skyTasks.set(wet,task)
      task.promise.then(()=>skyTasks.delete(wet))
    }
  }
  if(!background)task?.prioritize()
  // Start the expensive cloud pass first. Retain either finished surface
  // independently when the race starts before the other worker completes.
  const groundReady=!!(environment||groundMaps.asphalt&&groundMaps.grass)
  if(!groundReady&&!pavementTask){
    pavementTask=preparePavement(groundMaps)
    pavementTask?.promise.then(()=>{pavementTask=null})
  }
  const ground=pavementTask?.promise??groundReady
  const vegetation=prewarmVegetation(background)
  return Promise.all([ground,task?.promise??!!ready,vegetation]).then(results=>results.every(Boolean))
}

function bakuRepairs(path){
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
    return {station,span,center,length,width}
  })
}

function bakuAsphalt(repairs,wet){
  return repairs.map(({station,span,center,length,width})=>{
    return `if(abs(repairStation-${station.toFixed(3)})<${(length/2+.36).toFixed(3)}){
      vec2 delta=vec2((trackUV.x*2.-1.)*${span.toFixed(3)}-(${center.toFixed(3)}),repairStation-${station.toFixed(3)});
      vec2 border=abs(delta)-vec2(${(width/2).toFixed(3)},${(length/2).toFixed(3)});
      ${wet?'':`float blend=max(alongBlur,acrossBlur*${span.toFixed(3)});
      if(border.x<blend+.104){`}
      float aggregate=textureGrad(map,repairUV,repairDX,repairDY).r;
      float edge=max(border.x,border.y)+.013*sin(delta.y*19.)${wet?'':'*fine'}+.026*sin(delta.y*3.6)+.23*(aggregate-.092);
      newTarmac=1.-smoothstep(-blend,blend,edge);
      float joint=(1.-smoothstep(0.,.042+blend,abs(edge+.008)))${wet?'':'*(.051/(.042+blend))'};
      diffuseColor.rgb*=mix(vec3(1.),vec3(.70,.72,.76)+.4*aggregate,newTarmac)*(1.-.38*joint);
      ${wet?'':'}'}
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
  map.userData.owned=true
  return surfaceRelief(new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.016,roughness:wet?.47:.81,side:T.DoubleSide}))
}

function glenApron(asphalt,wet){
  const {origin,slope,inner,outer,bands,branch}=glenPaint
  const pigments=['blue','red','red','yellow','yellow']
  const bars=bands.map(([first,last],index)=>`${pigments[index]}Cover+=max(0.,min(exitEdge,${last.toFixed(2)})-max(entryEdge,${first.toFixed(2)}));`).join('\n')
  const material=new T.MeshStandardMaterial({map:asphalt,bumpMap:asphalt,bumpScale:.007,roughness:wet?.37:.81,side:T.DoubleSide,color:wet?0x868997:0xc6c5c1})
  material.nativeRunoff={kind:'glen',wet,layout:glenPaint}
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
  return surfaceRelief(material)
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
  mesh.matrixAutoUpdate=wire.matrixAutoUpdate=false
  trimTrackRibbons([mesh,wire])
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
    const shift=montereyCableProfile[1][0]*side
    const topEast=east+shift*point.rx,topSouth=south+shift*point.rz
    const crown=Math.hypot(.41,top-up-3.75)
    positions.push(east,up+1.02,south,east,up+3.75,south,topEast,top,topSouth)
    uv.push(0,weave,2.73/1.55,weave,(2.73+crown)/1.55,weave)
    const [,low,high]=montereyCableProfile[0],[,outerLow,outerHigh]=montereyCableProfile[1]
    ropes.push(east,up+low,south,east,up+high,south,topEast,top+(outerLow-4.52),topSouth,topEast,top+(outerHigh-4.52),topSouth)
    if(!index)continue
    const base=(index-1)*3,lower=(index-1)*4
    for(const start of [base,base+1])indices.push(start,start+1,start+3,start+1,start+4,start+3)
    for(const start of [lower,lower+2])links.push(start,start+1,start+4,start+1,start+5,start+4)
  }
  return fenceMeshes(scene,fence,shadow,positions,uv,indices,ropes,links,`monterey-net-${side}`,`monterey-cable-${side}`)
}

// Join lighting normals at coincident endpoints, retaining UV seams, open
// ends at pit entries, and sharp corners in the Armco profile.
function smoothRibbon(geometry,share){
  const {position,normal,uv,sampleRoad}=geometry.attributes
  const index=geometry.index.array,p=position.array,n=normal.array
  for(let first=0;first<position.count;first+=4){
    const next=(first+4)%position.count
    for(let side=0;side<2;side++){
      const left=first+2+side,right=next+side
      const a=left*3,b=right*3
      if(p[a]!==p[b]||p[a+1]!==p[b+1]||p[a+2]!==p[b+2])continue
      if(n[a]*n[b]+n[a+1]*n[b+1]+n[a+2]*n[b+2]<.95)continue
      const x=n[a]+n[b],y=n[a+1]+n[b+1],z=n[a+2]+n[b+2]
      const scale=1/Math.sqrt(x*x+y*y+z*z)
      n[a]=n[b]=x*scale;n[a+1]=n[b+1]=y*scale;n[a+2]=n[b+2]=z*scale
      // Keep the four-vertex CPU layout for road queries and the UV lap seam.
      // Only the GPU indices of the next quad (ABC, BDC) reuse the endpoint.
      if(!share||next===0||uv.getX(left)!==uv.getX(right)||uv.getY(left)!==uv.getY(right))continue
      if(sampleRoad&&(sampleRoad.getX(left)!==sampleRoad.getX(right)||sampleRoad.getY(left)!==sampleRoad.getY(right)))continue
      const base=next/4*6
      index[base+side]=left
      if(side===1)index[base+3]=left
    }
  }
}

function steelJoints(paint,coated){
  paint.nativeSteel=true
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
      float steelScuff=${coated?'clamp(1.-diffuseColor.g/max(.001,diffuse.g),0.,1.)':'0.'};
      diffuseColor.rgb*=1.+(.26*jointLip-.41*jointShade)*jointDetail;`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+.31*steelScuff+jointDetail*(.19*jointShade-.065*jointLip),.15,.97);`)
  }
  return paint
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
    return steelJoints(paint,true)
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
  return surfaceRelief(material)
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
  material.nativeRunoff={kind:'monterey',wet}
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
  surfaceRelief(material)
}

function gravelBed(wet,cache,track){
  const random=generator(1957)
  const map=cache.gravel??=texture(512,512,context=>{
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
  map.wrapS=map.wrapT=T.RepeatWrapping
  const color=track.desert?0xffedce:track.id==='BE'||track.id==='JP'?0xe2e8f2:track.id==='IT'?0xe7e5db:0xffffff
  const material=new T.MeshStandardMaterial({map,color,bumpMap:map,bumpScale:.019,roughness:wet?.73:.97,side:T.DoubleSide})
  if(wet)material.color.multiply(new T.Color(0xbcb7b3))
  material.nativeRunoff={kind:'gravel',wet}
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
  return surfaceRelief(material)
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
  return surfaceRelief(material)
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
  surfaceRelief(material)
  material.addEventListener('dispose',()=>map.dispose())
  const {points,track}=path
  const section=montereyCopingProfile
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
  const paintStations=[]
  function corner(distance,lateral){
    paintStations.push(distance)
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
  indexSarthePaint(path,paint,paintStations,sections)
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
  const edges=new Map()
  for(let index=ends[0];index<=ends[1];index++)edges.set(get(index),{})
  scene.userData.crossingBanks=edges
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
        const level=T.MathUtils.lerp(bottom,height,shape)
        positions.push(east,level,south)
        if(column===strips)edges.get(point)[side]=level
        uv.push(distance*.14,row*step*.14)
        if(row>9&&column)indices.push(index-strips-2,index-strips-1,index-1,index-1,index-strips-1,index)
      }
    }
  }
  const slopes=new T.BufferGeometry()
  slopes.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  slopes.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  slopes.setIndex(indices);slopes.computeVertexNormals()
  const banks=add(scene,slopes,turf)
  banks.name='suzuka-crossing-banks'
  banks.receiveShadow=true
  return (_,index)=>index<ends[0]||index>=ends[1]
}

function suzukaDeckShade(scene,path,offset,quality,wet){
  const {step,get,track}=path,upper=get(Math.round(4691/step))
  const halfWidth=upper.width+5.83,wall=track.width+5.52
  const start=Math.floor(2568/step),end=Math.ceil(2652/step)
  const divisions=quality>.8?3:2,columns=17,rows=(end-start)*divisions+1
  // The wet pavement already accounts for the missing sky under the bridge.
  const opacity=wet?(quality<=.8?.16:.10):(quality<=.8?.36:.25)
  const position=new T.BufferAttribute(new Float32Array(rows*columns*3),3)
  const color=new T.BufferAttribute(new Uint16Array(rows*columns*4),4,true)
  const indices=new Uint16Array((rows-1)*(columns-1)*6)
  let cursor=0
  for(let row=0;row<rows;row++){
    const sample=start+row/divisions,index=Math.floor(sample),phase=sample-index
    const from=get(index),to=get(index+1)
    for(let column=0;column<columns;column++){
      const side=wall*(2*column/(columns-1)-1)
      const a=offset(from,side,.019),b=offset(to,side,.019)
      const east=T.MathUtils.lerp(a[0],b[0],phase),height=T.MathUtils.lerp(a[1],b[1],phase)
      const south=T.MathUtils.lerp(a[2],b[2],phase)
      // Project the oblique crossing onto the lower road, including the grade
      // of the deck. The sky is exposed more gradually under the higher end.
      const x=east-upper.x,z=south-upper.z
      const lateral=Math.abs(x*upper.rx+z*upper.rz),along=x*upper.rz-z*upper.rx
      const clearance=upper.y+along*upper.grade-.76-height
      const softness=T.MathUtils.clamp(clearance*.34,2.3,4.2)
      const gap=Math.max(lateral-halfWidth,Math.abs(along)-31)
      const shade=1-T.MathUtils.smoothstep(gap,-softness,softness)
      const vertex=row*columns+column
      position.setXYZ(vertex,east,height,south)
      color.setXYZW(vertex,0,0,0,shade*opacity)
      if(row&&column){
        const back=vertex-columns
        indices[cursor++]=back-1;indices[cursor++]=back;indices[cursor++]=vertex-1
        indices[cursor++]=vertex-1;indices[cursor++]=back;indices[cursor++]=vertex
      }
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',position);geometry.setAttribute('color',color)
  geometry.setIndex(new T.BufferAttribute(indices,1))
  // Attenuate the surface without adding a fixed glow or changing roughness in destination alpha.
  const shade=add(scene,geometry,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,depthWrite:false,fog:false,
    blending:T.CustomBlending,blendSrc:T.ZeroFactor,blendDst:T.OneMinusSrcAlphaFactor,
    blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor}))
  shade.name='suzuka-deck-shade'
  shade.renderOrder=-1
}

function bankLookup(toes){
  return (point,side)=>toes.get(point)?.[side]
}

function fitHillsideBanks(path,banks,groundAt){
  const toes=new WeakMap()
  const {count,get,step}=path
  // Both verges use the same thirteen-segment window. Pad the signed
  // curvature at the lap seam so each segment is evaluated just once.
  const curvature=new Float64Array(count+12)
  for(let index=-6;index<count+6;index++){
    const first=get(index),last=get(index+1)
    curvature[index+6]=((last.rx-first.rx)*first.rz-(last.rz-first.rz)*first.rx)/step
  }
  const spa=path.track.id==='BE',glen=path.track.id==='US5'
  const leftBanks=[[330,442],[2220,2364],[3204,3350],[3960,4080],[4992,5088]]
  const rightBanks=[[1938,2118],[4290,4377],[4704,4908]]
  for(const [side,mesh] of banks){
    mesh.name=`${spa?'spa':glen?'glen':'laguna'}-bank-${side}`
    const {position,uv}=mesh.geometry.attributes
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
        const closing=-side*curvature[index+offset+6]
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
      const depth=Math.hypot(span-inner,position.getY(start)-toe)/10
      position.setXYZ(outer,east,toe,south);position.setXYZ(previous,east,toe,south)
      uv.setX(outer,depth);uv.setX(previous,depth)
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

function kerbFlakes(random,width){
  const mask=new Uint8Array(width*768)
  for(let stripe=0;stripe<width;stripe+=256)for(let count=0;count<260;count++){
    const center=Math.floor(256*random()**2),row=Math.floor(768*random())
    const radius=1+6*random()**3,span=radius*(.82+1.36*random()),drift=random()-.5
    for(let along=-Math.floor(span);along<=span;along++){
      const reach=radius*Math.sqrt(1-(along/span)**2)
      const start=Math.max(0,Math.ceil(center+drift*along-reach)),end=Math.min(255,center+drift*along+reach)
      for(let across=start;across<=end;across++){
        const distance=Math.abs(across-center-drift*along)
        if(distance+random()*1.2<reach)mask[((row+along+768)%768)*width+stripe+across]=1
      }
    }
  }
  return mask
}

const kerbPanels=6

function kerbTransfer(random){
  const rubber=new Uint8Array(256*768)
  for(let pass=0;pass<22;pass++){
    const top=Math.floor(random()*768),span=64+Math.floor(random()*183)
    const reach=22+random()*139,radius=16+random()*21
    const start=-radius+random()*43,drift=(random()-.5)*183
    const pressure=.14+random()*.53
    const ribs=Float32Array.from({length:80},()=>.48+.52*random())
    for(let row=0;row<span;row++){
      const phase=row/span,weight=4*phase*(1-phase)
      const center=start+reach*weight+drift*(phase-.5)
      const base=((top+row)%768)*256
      const first=Math.max(0,Math.floor(center-radius)),end=Math.min(256,Math.ceil(center+radius))
      for(let column=first;column<end;column++){
        const offset=column+.5-center
        const coverage=T.MathUtils.clamp((radius-Math.abs(offset))*.24,0,1)
        const streak=ribs[Math.round(offset)+40]*(.63+random()*.37)
        rubber[base+column]+=(255-rubber[base+column])*coverage*streak*pressure*weight
      }
    }
  }
  return rubber
}

function kerbSurface(glen,laguna){
  const random=generator(64936)
  const pigments=[[242,202,84],[195,54,49],[39,100,166]]
  const width=glen?512:laguna?montereyPaintWidth:256
  const wear=glen||laguna?new Uint8Array(width*768*2):null
  const map=texture(width,768,context=>{
    const span=laguna?512:256,image=context.createImageData(span,768)
    const flakes=glen?null:kerbFlakes(random,span)
    const transfer=glen||laguna?null:kerbTransfer(random)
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
      }else{
        // Filter the two contributions separately so small chips still
        // desaturate the paint when a whole panel fits in a few pixels.
        const seam=row%(768/kerbPanels)===0
        const scuff=transfer[serial]/255
        const tint=(seam?.66:1)*(1-.61*scuff)
        image.data[pixel]=chip?0:value*tint
        image.data[pixel+1]=chip?(150+.23*(value-115))*tint:0
        image.data[pixel+2]=chip||seam?255:225-36*worn+.35*(value-244)-45*scuff
      }
      image.data[pixel+3]=255
      if(wear){
        const index=((767-row)*width+offset)*2
        const seam=row%(glen?256:768)<2
        wear[index]=seam?58:chip?Math.max(48,value*.6):106+value*.29
        wear[index+1]=seam?255:chip?249:219-worn*42+(value-232)*.46
      }
    }
    context.putImageData(image,0,0)
    if(transfer)return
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
  if(!detail){
    paint.nativeKerb=true
    paint.kerbRelief=settings.quality>.8?(wet?.016:.041):0
    paint.customProgramCacheKey=()=> 'kerb-coating-'+paint.kerbRelief
    paint.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        vec3 layers=texture2D(map,vMapUv).rgb;
        diffuseColor.rgb*=layers.r;`)
        .replace('#include <color_fragment>',`#include <color_fragment>
          diffuseColor.rgb+=vec3(1.,.955,.89)*layers.g;`)
        .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
          roughnessFactor*=.58+.58*layers.b;`)
      if(paint.kerbRelief)shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`
        vec3 kerbEast=normalize(dFdx(-vViewPosition));
        vec3 kerbNorth=normalize(dFdy(-vViewPosition));
        vec3 kerbAcross=cross(kerbNorth,normal),kerbAlong=cross(normal,kerbEast);
        float kerbDet=dot(kerbEast,kerbAcross)*faceDirection;
        vec3 kerbSlope=dFdx(layers.r)*kerbAcross+dFdy(layers.r)*kerbAlong;
        normal=normalize(abs(kerbDet)*normal-sign(kerbDet)*${paint.kerbRelief}*kerbSlope);`)
    }
  }else if(settings.quality>.8){
    paint.bumpMap=detail;paint.bumpScale=wet?.0015:.0034
    paint.roughnessMap=detail;paint.roughness=wet?.43:.94
    surfaceRelief(paint)
  }
  return paint
}

export function kerbMesh(scene,path,offset,side,material,quality,raised,paint,tiles,history){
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
  const edgeTransfer=row=>{
    if(!history||ramped)return 0
    const {data,width}=history.image
    return data[((row%count)*width+(side>0?width-1:0))*2+1]/255
  }
  const {inner,outer}=yellowLip
  const panels=[],previous=[null,null]
  const sourceNormal=new T.Vector3(),targetNormal=new T.Vector3()
  let distanceAlong=0
  function joinPanels(normals){
    for(const panel of panels){
      const last=previous[panel.kind]
      if(last&&last.index+1===panel.index&&!panel.cut){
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
    joinPanels(geometry.attributes.normal)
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
    const fromWear=polish(start),toWear=polish(end)
    const fromTransfer=edgeTransfer(index),toTransfer=edgeTransfer(index+1)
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
    panels.push({index,kind:0,first,columns:stride,cut:fromCut})
    const redPanel=laguna&&paint(index)===0xcb322d
    color.setHex(ramped?0xffffff:paint(index))
    const panelTint=ramped?1:.94+.049*Math.sin(index*17.17+side*8.21)+.044*Math.cos(index*1.83)
    const phase=index+(side<0?kerbPanels/2:0)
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
        uv.push(across,glen?(distanceAlong+fraction*length)/(twoTone?9.12:13.68):laguna?fraction:(phase+fraction)/kerbPanels)
        const wear=T.MathUtils.lerp(fromWear,toWear,fraction)*(1-distance*.84)
        const transfer=T.MathUtils.lerp(fromTransfer,toTransfer,fraction)*Math.max(0,1-distance*1.18)
        const level=shade*panelTint*(1-(ramped?.33:.39)*wear)*(1-.61*transfer)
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

// Enamel wear is independent of weather and race mode. Keep the bytes and
// the corresponding launch sequence together. Each road still owns its
// GPU texture, so disposing one scene leaves the next intact.
let monzaPigment
function monzaGridField(size,slotCount){
  const random=generator(312674)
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
  return {bytes:asphaltAggregate(pigment,size),imprints:Float64Array.from({length:slotCount*3},random)}
}

function monzaEnamel(path,showGrid){
  const size=512,splitIndex=19,slotCount=splitIndex+9
  const {bytes,imprints}=monzaPigment??=monzaGridField(size,slotCount)
  const wear=new T.DataTexture(bytes,size,size,T.RGFormat)
  wear.wrapS=wear.wrapT=T.RepeatWrapping
  wear.generateMipmaps=true;wear.minFilter=T.LinearMipmapLinearFilter;wear.magFilter=T.LinearFilter
  wear.anisotropy=4;wear.needsUpdate=true
  const positions=[],launches=[]
  if(showGrid){
    const entrants=cars.filter(car=>car.type==='G')
    for(let serial=0;serial<slotCount;serial++){
      const {side,distance}=gridPosition(path,serial-splitIndex)
      const car=entrants[serial%entrants.length]
      const [rearTrack,tyreWidth]=car.wheels[1],rearFromPaint=2.83+car.base*.5
      const length=Math.min(3.4+4.4*imprints[3*serial],rearFromPaint+3.6)
      positions.push(new T.Vector4(side,distance+2.83,rearFromPaint,rearTrack*.5))
      launches.push(new T.Vector4(length,(imprints[3*serial+1]-.5)*.33,tyreWidth*.5,.19+.39*imprints[3*serial+2]))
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

function curveBoundary(path,side,repeat,rows,wet){
  // These two continuous edge stripes have variable tessellation. Allocate the
  // final strip directly instead of building and discarding a regular ribbon.
  const geometry=new T.BufferGeometry()
  const {step,count,track}=path
  repeat=track.length/Math.round(track.length/repeat)
  const shifts=path.points.map((row,index)=>{
    const neighbor=offset=>{
      const next=path.get(index+offset),width=next.width-.127
      const east=next.x+next.rx*side*width-row.x,south=next.z+next.rz*side*width-row.z
      return side*(east*row.rx+south*row.rz)-(row.width-.127)
    }
    return T.MathUtils.clamp((neighbor(-1)+neighbor(1))*.125,-.128,.026)
  })
  const divisions=new Uint8Array(count)
  let quads=0
  for(let section=0;section<count;section++){
    const peak=Math.max(Math.abs(shifts[section]),Math.abs(shifts[(section+1)%count]))
    divisions[section]=peak>.032?6:peak>.008?4:peak>.001?2:1
    quads+=divisions[section]
  }
  const size=2*(quads+1)
  const vertices=new T.BufferAttribute(new Float32Array(size*3),3)
  const textureUV=new T.BufferAttribute(new Float32Array(size*2),2)
  const roadUV=new T.BufferAttribute(new Float32Array(size*2),2)
  const indices=size>65535?new Uint32Array(quads*6):new Uint16Array(quads*6)
  let first=0
  for(let section=0;section<count;section++){
    const current=shifts[section],next=shifts[(section+1)%count]
    const from=path.get(section),to=path.get(section+1),segments=divisions[section]
    const dist=section*step/repeat
    const startUV=Math.fround(dist),endUV=Math.fround(dist+step/repeat)
    const startRoad=Math.fround((section+.5)/rows),endRoad=Math.fround((section+1.5)/rows)
    for(let part=0;part<segments;part++){
      const phase=part/segments
      const trim=(phase<.5?current:next)*(1-2*phase)**2
      const inner=side*from.width,outer=side*to.width
      const east=T.MathUtils.lerp(from.x+inner*from.rx,to.x+outer*to.rx,phase)
      const south=T.MathUtils.lerp(from.z+inner*from.rz,to.z+outer*to.rz,phase)
      const height=T.MathUtils.lerp(from.y-inner*from.bank,to.y-outer*to.bank,phase)+.012
      const rx=T.MathUtils.lerp(from.rx,to.rx,phase),rz=T.MathUtils.lerp(from.rz,to.rz,phase)
      const width=Math.hypot(rx,rz),bank=T.MathUtils.lerp(from.bank,to.bank,phase)
      const span=T.MathUtils.lerp(from.width,to.width,phase)
      const along=T.MathUtils.lerp(startUV,endUV,phase)
      const road=T.MathUtils.lerp(startRoad,endRoad,phase)
      for(let lane=0;lane<2;lane++){
        const inset=((lane===0?.22:.034)-trim)/width
        vertices.setXYZ(first+lane,east-side*rx*inset,height+side*bank*inset,south-side*rz*inset)
        textureUV.setXY(first+lane,lane,along)
        roadUV.setXY(first+lane,(1+side*(1-inset/span))*.5,road)
      }
      const base=first*3
      indices[base]=first;indices[base+1]=first+1;indices[base+2]=first+2
      indices[base+3]=first+1;indices[base+4]=first+3;indices[base+5]=first+2
      first+=2
    }
  }
  for(let lane=0;lane<2;lane++){
    vertices.copyAt(first+lane,vertices,lane)
    textureUV.setXY(first+lane,lane,(count-1)*step/repeat+step/repeat)
    roadUV.setXY(first+lane,roadUV.getX(lane),(count+.5)/rows)
  }
  geometry.setAttribute('position',vertices)
  geometry.setAttribute('uv',textureUV)
  geometry.setAttribute('sampleRoad',roadUV)
  geometry.setIndex(new T.BufferAttribute(indices,1))
  indexCurvePaint(path,side,geometry,divisions)
  geometry.computeVertexNormals()
  if(!wet){
    // The lap seam needs separate UVs but shares its lighting normal.
    const normal=geometry.attributes.normal
    const start=new T.Vector3(),end=new T.Vector3()
    for(let lane=0;lane<2;lane++){
      start.fromBufferAttribute(normal,lane)
      end.fromBufferAttribute(normal,first+lane)
      start.add(end).normalize().toArray(normal.array,lane*3)
      normal.copyAt(first+lane,normal,lane)
    }
  }
  return geometry
}

function paintCover(geometry,gradient,rows){
  // Match the two pavement triangles at each station, including curved paint
  // strips with extra vertices between the main road samples.
  const {sampleRoad}=geometry.attributes
  // A scalar vertex attribute needs a four-byte stride on WebGPU.
  const cover=new T.BufferAttribute(new Float32Array(sampleRoad.count),1)
  for(let vertex=0;vertex<sampleRoad.count;vertex++){
    const across=T.MathUtils.clamp(sampleRoad.getX(vertex),0,1),station=sampleRoad.getY(vertex)*rows-.5
    const row=T.MathUtils.clamp(Math.floor(station),0,rows-2),phase=T.MathUtils.clamp(station-row,0,1)
    const start=row*4
    const corner=Math.max(0,across+phase-1)
    const amount=gradient.getW(start)*Math.max(0,1-across-phase)+gradient.getW(start+1)*(across-corner)
      +gradient.getW(start+2)*(phase-corner)+gradient.getW(start+3)*corner
    cover.setX(vertex,amount)
  }
  geometry.setAttribute('paintCover',cover)
}

function shoulderPaint(material,rubber,history,wet){
  material.nativeShoulder=rubber
  material.shoulderHistory=history
  material.dryShoulder=!wet
  material.bumpMap=material.map
  material.bumpScale=wet?.011:.065
  material.customProgramCacheKey=()=>wet?'painted-shoulder':'painted-shoulder-dry'
  material.onBeforeCompile=shader=>{
    shader.uniforms.edgeRubber={value:rubber}
    shader.uniforms.vergeHistory={value:history}
    shader.uniforms.historyScale={value:rubber.image.height/history.image.height}
    // The outermost rubber column varies only at the ribbon's vertex rows.
    shader.vertexShader='uniform sampler2D edgeRubber,vergeHistory; uniform float historyScale; attribute vec2 sampleRoad; varying float edgeDeposit,edgeAge;\n'+
      shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
        vec2 edgeHistory=textureLod(vergeHistory,vec2(sampleRoad.x,sampleRoad.y*historyScale),0.).rg;
        vMapUv.y+=.068*sin(dot(position,vec3(.029,-.016,.055)));
        edgeAge=edgeHistory.r-.5;
        edgeDeposit=max(edgeHistory.g,textureLod(edgeRubber,sampleRoad,0.).r);`)
    shader.fragmentShader='varying float edgeDeposit,edgeAge;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      float grain=sampledDiffuseColor.g-.127;
      float offset=vMapUv.x*12.;
      float smear=edgeDeposit*(1.-smoothstep(.015,.34,offset+grain*.28-edgeAge*.36));
      float chips=smoothstep(.028,.085,grain)*(1.-smoothstep(0.,.14,offset));
      float weathering=smoothstep(1.23,1.59,offset+edgeAge*.58-grain*.75);
      float silt=weathering*clamp(.14+.73*edgeAge+1.3*grain,.045,.39);
      diffuseColor.rgb*=1.+edgeAge*.91;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.49,1.26,.94)*sampledDiffuseColor.g,silt);
      ${wet?'':`float pixel=max(.003,.5*fwidth(offset));
      chips+=.47*weathering*smoothstep(.016,.079,grain);
      float seam=clamp((.016-offset)/(2.*pixel)+.5,0.,min(1.,.016/pixel));
      diffuseColor.rgb*=1.-.29*seam;`}
      diffuseColor.rgb=mix(diffuseColor.rgb,sampledDiffuseColor.rgb*.67,.68*chips)*(1.-.44*smear);`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor*(1.-.25*smear)+.12*chips-.56*grain+.24*silt,.17,.98);`)
  }
  surfaceRelief(material)
}

function trackPaint(map,tint,wet,rubber,history,covered=false){
  const enamel=new T.MeshStandardMaterial({map,color:tint,side:T.DoubleSide,alphaTest:.52,roughness:wet ? .31 : .59})
  enamel.nativeBoundary={rubber,history,covered}
  enamel.customProgramCacheKey=()=>covered?'boundary-deposit-cover':'boundary-deposit'
  enamel.onBeforeCompile=shader=>{
    shader.uniforms.grooves={value:rubber}
    shader.uniforms.vergeHistory={value:history}
    shader.uniforms.historyScale={value:rubber.image.height/history.image.height}
    shader.vertexShader='uniform sampler2D vergeHistory; uniform float historyScale; attribute vec2 sampleRoad; varying vec2 paintRoad; varying float kerbTransfer;\n'+shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
      paintRoad=sampleRoad;
      // Reserve the outer texels for kerb transfer. Grid paint lies in the
      // interior and picks up the rubber of the actual starting lane.
      float wearU=abs(sampleRoad.x-.5)>.44?step(.5,sampleRoad.x):sampleRoad.x;
      kerbTransfer=textureLod(vergeHistory,vec2(wearU,sampleRoad.y*historyScale),0.).g;`)
    shader.fragmentShader='uniform sampler2D grooves; varying vec2 paintRoad; varying float kerbTransfer;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      float deposit=max(texture2D(grooves,paintRoad).r,kerbTransfer*clamp(1.14-.59*sampledDiffuseColor.g,.55,1.));
      diffuseColor.rgb*=1.0-deposit*.67;`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor*=1.0-.23*deposit;`)
    if(covered){
      shader.vertexShader='attribute float paintCover; varying float paintShade;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\npaintShade=paintCover;')
      shader.fragmentShader='varying float paintShade;\n'+shader.fragmentShader.replace('#include <aomap_fragment>',`#include <aomap_fragment>
        reflectedLight.indirectDiffuse*=1.-.68*paintShade;
        reflectedLight.indirectSpecular*=1.-.84*paintShade;`)
    }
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

// Bake the transition between the cut verge and the woodland floor into the
// existing ground meshes. Work in metres so adjacent strips and both sides of
// the lap seam agree, including after the terrain fitter adjusts the banks.
function vergeLight(scene,turf,track,wet){
  const canopy=vergeCanopy(scene,wet)
  const straw=track.id==='US9'
  // Patchy moisture at two ground scales. A non-repeating field in world
  // space avoids parallel cut lines on long straights and mirrored shoulders.
  const random=generator(17713),field=Float32Array.from({length:4096},()=>random()*2-1)
  function moisture(x,z){
    const col=Math.floor(x),row=Math.floor(z)
    const u=x-col,v=z-row,s=u*u*(3-2*u),t=v*v*(3-2*v)
    const left=col&63,right=(col+1)&63,top=(row&63)*64,bottom=((row+1)&63)*64
    const near=field[top+left]*(1-s)+field[top+right]*s
    const far=field[bottom+left]*(1-s)+field[bottom+right]*s
    return near+(far-near)*t
  }
  turf.vertexColors=true
  for(const mesh of scene.children){
    if(mesh.material!==turf)continue
    const {position,uv}=mesh.geometry.attributes
    const color=new T.BufferAttribute(new Float32Array(position.count*3),3)
    for(let i=0;i<position.count;i++){
      const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
      // A shared edge has duplicate vertices for the two face normals.
      if(i>=2&&x===position.getX(i-2)&&y===position.getY(i-2)&&z===position.getZ(i-2)){
        color.copyAt(i,color,i-2)
        uv.copyAt(i,uv,i-2)
        continue
      }
      const cover=canopy?.(x,y,z)??0
      const across=x*.86+z*.51,along=z*.86-x*.51
      const broad=moisture(across*.049,along*.049),fine=moisture(z*.137+11,x*.137-7)
      const patch=.61*broad+.39*fine
      // Project the same grain through all ribbons after fitting the banks.
      // Vary its phase slowly without stretching individual blades.
      uv.setXY(i,across*.148+.14*broad,along*.148+.073*fine)
      // Cool ambient light below dense crowns. Dry grass picks up ochre in
      // exposed patches, while wet blades retain a deeper, more even green.
      const dry=(wet?.32:1)*(straw?1.3:1)*(.5+.5*patch)*(1-cover)
      const light=(wet?.84:1)*(1.02+.13*patch)*(1-cover*(wet?.22:.33))
      color.setXYZ(i,light*(.92+.28*dry-.13*cover),light*(1.05-.035*dry),light*(1.015-.18*dry+.11*cover))
    }
    mesh.geometry.setAttribute('color',color)
  }
}

// Each ribbon quad has private vertices. Accumulate the two face normals
// directly, retaining the area weighting and float32 rounding of Three.js.
function ribbonNormals(geometry){
  const p=geometry.attributes.position.array,normals=new Float32Array(p.length)
  function unit(i,x,y,z){
    const scale=1/(Math.sqrt(x*x+y*y+z*z)||1)
    normals[i]=x*scale;normals[i+1]=y*scale;normals[i+2]=z*scale
  }
  for(let i=0;i<p.length;i+=12){
    const bx=p[i+3],by=p[i+4],bz=p[i+5],cx=p[i+6],cy=p[i+7],cz=p[i+8]
    const dx=p[i+9],dy=p[i+10],dz=p[i+11]
    const abx=p[i]-bx,aby=p[i+1]-by,abz=p[i+2]-bz
    const cbx=cx-bx,cby=cy-by,cbz=cz-bz
    const cdx=cx-dx,cdy=cy-dy,cdz=cz-dz,bdx=bx-dx,bdy=by-dy,bdz=bz-dz
    // Attribute accumulation rounds after the first triangle and again
    // after the second. Keep that order for the shared diagonal B-C.
    const x=Math.fround(cby*abz-cbz*aby),y=Math.fround(cbz*abx-cbx*abz),z=Math.fround(cbx*aby-cby*abx)
    const u=cdy*bdz-cdz*bdy,v=cdz*bdx-cdx*bdz,w=cdx*bdy-cdy*bdx
    unit(i,x,y,z)
    unit(i+3,Math.fround(x+u),Math.fround(y+v),Math.fround(z+w))
    normals[i+6]=normals[i+3];normals[i+7]=normals[i+4];normals[i+8]=normals[i+5]
    unit(i+9,Math.fround(u),Math.fround(v),Math.fround(w))
  }
  geometry.setAttribute('normal',new T.BufferAttribute(normals,3))
}

// Keep at most two intervals per camera pass. Use each strip's actual 3D
// extent so the far side of a bend, a bridge or the lap seam can reappear.
function trimTrackRibbons(meshes,impactRails){
  const projection=new T.Matrix4(),frustum=new T.Frustum(),identity=new T.Matrix4()
  const lens=new T.Matrix4(),view=new T.Matrix4()
  let pass=0,coordinateSystem
  const groups=new Map(),block=ribbonBlock
  for(const mesh of meshes){
    const {geometry}=mesh,{index}=geometry,{position}=geometry.attributes
    if(index.count<block*8)continue
    // All strips with matching index counts share one ordered hierarchy.
    // A dent starts from the original rail and moves at most maxRailCrush.
    const crush=impactRails&&(impactRails[-1].includes(geometry)||impactRails[1].includes(geometry))?maxRailCrush:0
    let tree=groups.get(index.count)
    if(!tree){tree=new RibbonIndex(index.count);groups.set(index.count,tree)}
    const bounds=tree.add(mesh,.05+crush),range={start:0,end:0,gap:0,gapEnd:0,hidden:0}
    const transforms=mesh.instanceMatrix,matrixRevision=transforms?.version,instanceCount=mesh.count
    const tail={start:0,count:0}
    const before=mesh.onBeforeRender,after=mesh.onAfterRender
    const revision=position.version,indexRevision=index.version
    let trimmed=false
    function restore(){
      if(trimmed){
        geometry.setDrawRange(0,Infinity)
        geometry.drawRange.ribbonTail=null
        geometry.drawRange.ribbonInside=null
      }
      trimmed=false
    }
    mesh.onBeforeRender=function(renderer,world,camera,shape,material,group){
      // A context loss can interrupt a previous draw before onAfterRender.
      restore()
      before.call(this,renderer,world,camera,shape,material,group)
      if(shape!==geometry||!this.frustumCulled||!camera?.projectionMatrix||!camera.matrixWorldInverse||
        camera.isArrayCamera||material?.displacementMap||!this.matrixWorld.equals(identity)||
        shape.attributes.position!==position||(!crush&&position.version!==revision)||shape.index!==index||index.version!==indexRevision||
        this.instanceMatrix!==transforms||transforms&&(transforms.version!==matrixRevision||this.count!==instanceCount)||
        shape.drawRange.start!==0||shape.drawRange.count!==Infinity)return
      if(!pass||coordinateSystem!==camera.coordinateSystem||!lens.equals(camera.projectionMatrix)||!view.equals(camera.matrixWorldInverse)){
        lens.copy(camera.projectionMatrix)
        view.copy(camera.matrixWorldInverse)
        coordinateSystem=camera.coordinateSystem
        frustum.setFromProjectionMatrix(projection.multiplyMatrices(lens,view),coordinateSystem)
        // In perspective, float32 rounding in clip Z vs W can move the far
        // boundary by metres. Keep borderline blocks for hardware clipping.
        if(camera.isPerspectiveCamera&&camera.near>0){
          frustum.planes[4].constant+=camera.far*camera.far/camera.near*2**-22
        }
        pass++
      }
      tree.select(frustum.planes,pass,bounds,range)
      const {start,end,gap,gapEnd}=range
      shape.setDrawRange(start,Math.min(end,index.count)-start)
      shape.drawRange.ribbonInside=range.hidden===0?camera:null
      trimmed=true
      if(!group&&!material?.wireframe&&(renderer?.backend?.ribbonRanges||renderer?.isWebGLRenderer)){
        // Avoid paying for another draw to save a few hundred triangles.
        const instances=this.isInstancedMesh?this.count:1
        const minimum=(renderer.isWebGLRenderer?64:32)/instances
        if(gap>=minimum){
          tail.start=gapEnd*block
          tail.count=Math.min(end,index.count)-tail.start
          shape.drawRange.ribbonTail=tail
          shape.drawRange.ribbonInside=range.hidden===gap?camera:null
          shape.drawRange.count=(gapEnd-gap)*block-start
        }
      }
    }
    function finish(renderer,world,camera,shape,material,group){
      // WebGPU submits both ranges with the same bindings in native-geometry.
      // WebGL still has the original matrices and material active here.
      try{
        if(trimmed&&geometry.drawRange.ribbonTail&&renderer.isWebGLRenderer){
          shape.setDrawRange(tail.start,tail.count)
          renderer.renderBufferDirect(camera,world,shape,material,mesh,group)
        }
      }finally{restore()}
    }
    mesh.onAfterRender=function(renderer,world,camera,shape,material,group){
      finish(renderer,world,camera,shape,material,group)
      after.call(this,renderer,world,camera,shape,material,group)
    }
    if(mesh.castShadow){
      // The light sees a much shorter section than the driver's camera.
      mesh.onBeforeShadow=function(renderer,object,camera,lightCamera,shape,depth){
        this.onBeforeRender(renderer,null,lightCamera,shape,depth,null)
      }
      mesh.onAfterShadow=function(renderer,object,camera,lightCamera,shape,depth){
        finish(renderer,null,lightCamera,shape,depth,null)
      }
    }
  }
  for(const tree of groups.values())tree.build()
}

function rubberUpdates(surface,map){
  const {columns,data}=surface
  const region=new T.Box2(new T.Vector2(),new T.Vector2(columns,0))
  let current
  function upload(start,end){
    if(current.isWebGLRenderer){
      const state=current.properties.get(map)
      // Initial binding and context restoration upload all rows from data.
      if(state.__version!==map.version)return
      region.min.y=start;region.max.y=end
      current.copyTextureToTexture(map,map,region,region.min)
    }else if(current.backend?.isWebGPUBackend){
      const {backend}=current,texture=backend.get(map).texture
      if(!texture)return
      const changed=data.subarray(start*columns,end*columns)
      backend.device.queue.writeTexture({texture,origin:[0,start]},changed,
        {bytesPerRow:columns},[columns,end-start])
    }
  }
  return renderer=>{
    if(renderer!==current||!renderer){
      const changed=surface.flush()
      if(current||changed)map.needsUpdate=true
      current=renderer
      return
    }
    if(!renderer.isWebGLRenderer&&!renderer.backend?.isWebGPUBackend){
      if(surface.flush())map.needsUpdate=true
      return
    }
    surface.flush(upload)
  }
}

function trackAtmosphere(scene,path,sky,wet,sunOffset){
  const {track,points}=path
  const marine=track.region==='coast'||['MC','SG','US2','US7'].includes(track.id)
  const density=wet?.0041:marine?.00212:track.desert?.00209:.00203
  scene.fog=new T.FogExp2(sky.userData.horizon,density)
  let bottom=Infinity,top=-Infinity
  for(const point of points){
    bottom=Math.min(bottom,point.y)
    top=Math.max(top,point.y)
  }
  const relief=T.MathUtils.smoothstep(top-bottom,12,92)
  if(wet||relief){
    const linearFog=scene.fog.color.clone(),displayFog=new T.Color(0xa1b1bb)
    scene.onBeforeRender=function(renderer,world,camera,target){
      if(relief){
        const altitude=T.MathUtils.smoothstep(camera.matrixWorld.elements[13],bottom,top)
        scene.fog.density=density*(1+relief*(.5-altitude)*(wet?.074:.103))
      }
      if(wet){
        const direct=renderer.isWebGLRenderer&&!target&&renderer.toneMapping===T.ACESFilmicToneMapping
        scene.fog.color.copy(direct?displayFog:linearFog)
      }
    }
  }
  const skylight=wet?0xdbe6ef:track.desert?0xe0e6ef:marine?0xc8e0fb:0xcde0f7
  const ground=wet?0x9dabb6:track.desert?0xc6ac88:marine?0xa8b1ac:track.region==='hill'?0xabb194:0xb7ae9e
  const fill=new T.HemisphereLight(skylight,ground,wet?1.51:1.16)
  fill.position.copy(sunOffset).normalize().multiplyScalar(-.32).setY(1)
  scene.add(fill)
}

export function racetrack(path,settings){
  environment??=generateEnvironment()
  const {asphalt,grass,chain,grid,boards}=environment
  const enamel=environment.enamel??=stripeEnamel()
  const {get,points,count,step,track}=path,scene=new T.Scene(),width=track.width,wall=width+5.52
  const {wet}=settings
  const lowland=track.id==='US7'
  const start=get(0),sunOffset=terrainSun(start).setLength(160)
  skyTasks.get(!!wet)?.cancel()
  const sky=skyDome(lowland,wet,skies)
  installDriveSky(scene,sky)
  scene.environment=sky;scene.background=sky;scene.backgroundIntensity=sky.userData.intensity
  scene.environmentIntensity=wet?0.45:0.80;scene.backgroundBlurriness=wet?0.035:0
  const sun=new T.DirectionalLight(wet?0xf0f5ff:0xffefda,wet?0.41:2.78)
  sun.position.copy(sunOffset);sun.castShadow=true
  sun.shadow.mapSize.set(2048,2048)
  Object.assign(sun.shadow.camera,{left:-60,right:60,bottom:-60,top:60,near:0.5,far:320.5})
  sun.shadow.camera.updateProjectionMatrix()
  fitSunBias(sun.shadow)
  Object.assign(scene.userData,{sun,sunOffset})
  scene.add(sun,sun.target)
  trackAtmosphere(scene,path,sky,wet,sunOffset)
  // Store the two projection functions used for the actual wall strips.
  // Only the native atmosphere builds a spatial index from them.
  const atmosphere={path,settings,rails:[],stands:[]}
  weatherInputs.set(scene,atmosphere)
  const road=new T.MeshStandardMaterial({map:asphalt,color:wet?0x8b91a0:0xd3d4d6,roughness:wet?.26:.675,bumpMap:asphalt,bumpScale:wet?.016:.39,side:T.DoubleSide})
  const surface=runningSurface(path,true)
  const {history,joints}=pavingHistory(path,surface.wear,settings)
  road.addEventListener('dispose',()=>history.dispose())
  path.rubber=surface.rubber;path.deposit=surface.deposit
  const rubberMap=new T.DataTexture(surface.data,surface.columns,surface.rows,T.RedFormat)
  rubberMap.magFilter=rubberMap.minFilter=T.LinearFilter;rubberMap.needsUpdate=true
  road.addEventListener('dispose',()=>rubberMap.dispose())
  const waterLayer=wet?roadWater(path,!!settings.reflections):null
  const shortOval=track.id==='US8'
  const baku=track.id==='AZ',laguna=track.id==='US9'
  const paintedFinish=!['US4','US6','US7'].includes(track.id)
  const startingPaint=track.id==='IT'?monzaEnamel(path,settings.grid!==false):null
  const repairs=baku?bakuRepairs(path):null
  // Close each texture at the lap seam independently. Keep the original UV
  // in metres / road span for the rubber, water and start markings.
  const cycles=track.length/(2*width)
  const aggregateScale=Math.round(cycles)/cycles,binderScale=Math.round(cycles*.327)/cycles
  road.nativeRoadWater=waterLayer
  road.nativePavement={rubberMap,history,joints,width,step,rows:surface.rows,repairs,startingPaint,aggregateScale,binderScale,
    straight:shortOval?track.straight:null,length:track.length,
    finish:paintedFinish?grid:null,finishWidth:get(0).width??width}
  if(startingPaint)road.addEventListener('dispose',()=>startingPaint.wear.dispose())
  road.customProgramCacheKey=()=>`grooves-${wet?'wet-'+!!settings.reflections:'dry'}-${width}-${step}-${surface.rows}-${shortOval}-${baku}-${paintedFinish}-${startingPaint?settings.grid!==false?'slots':'finish':'plain'}-seals-${joints?.detail??0}`
  road.onBeforeCompile=shader=>{
    const joint=roadJointShader(shader,joints,wet)
    const wearResponse=pavementWearGLSL(wet)
    shader.fragmentShader=wearResponse.header+'\n'+shader.fragmentShader
    const dryFraction=wet?'*(1.-standingWater)':''
    shader.uniforms.grooves={value:rubberMap}
    shader.uniforms.pavingHistory={value:history}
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
    const wearVarying='varying vec2 wheelPath;\n'
    shader.vertexShader=wearVarying+'attribute vec2 roadWear; varying vec2 trackUV;\n'+shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
      wheelPath=roadWear;
      // The same position on both sides of the lap seam gets the same
      // phase. Wear, water, paint and tyre data stay in unwarped track UVs.
      vec2 grainPhase=sin(position.xz*vec2(.044,.055)+position.zx*vec2(-.021,.029)+position.y*vec2(.031,-.016));
      vMapUv=vec2(uv.x,uv.y*${aggregateScale.toFixed(10)})+grainPhase*vec2(.028,.068);
      ${wet?'':`vBumpMapUv=uv*vec2(2.73,${binderScale.toFixed(10)})+vec2(.36,.17)+grainPhase.yx*vec2(.053,-.032);`}
      trackUV=vec2(uv.x,(uv.y*${(2*width/step).toFixed(8)}+0.5)/${surface.rows}.0);`)
    shader.fragmentShader=wearVarying+'uniform sampler2D grooves; uniform sampler2D pavingHistory; varying vec2 trackUV;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      float deposit=texture2D(grooves,trackUV).r;
      float historyRow=trackUV.y*${(surface.rows/count).toFixed(10)};
      vec2 paving=texture2D(pavingHistory,vec2(trackUV.x,historyRow)).rg;
      float age=paving.r-.5;
      float rubberTrace=paving.g;
      float grainTone=sampledDiffuseColor.g-.127;
      float edgeDust=smoothstep(.69,.99,abs(trackUV.x*2.-1.));
      float crumbs=edgeDust*wheelPath.y*(1.-smoothstep(-.083,-.054,grainTone));
      float addedRubber=rubberTrace*clamp(.94-3.8*grainTone,.61,1.);
      deposit=mix(deposit,1.,addedRubber*${wet?'.62':'.91'});
      diffuseColor.rgb*=vec3(1.)+age*vec3(1.28,1.16,1.02)+edgeDust*vec3(.057,.035,.018);
      diffuseColor.rgb*=1.-.52*crumbs;
      ${wearResponse.color}
      ${joint?.color??''}
      ${baku?`float repairStation=(trackUV.y*${surface.rows}.0-.5)*${step.toFixed(8)};
      vec2 repairUV=vMapUv*2.64;
      vec2 repairDX=dFdx(repairUV),repairDY=dFdy(repairUV);
      ${wet?'float blend=max(.009,fwidth(repairStation)*.16);':`float alongBlur=max(.009,fwidth(repairStation)*.16);
      float acrossBlur=fwidth(trackUV.x)*.64;
      float fine=1.-smoothstep(.11,.33,fwidth(repairStation));`}
      float newTarmac=0.;
      ${bakuAsphalt(repairs,wet)}`:''}
      ${shortOval?`float station=(trackUV.y*${surface.rows}.0-.5)*${step.toFixed(8)};
      float fromStraight=abs(mod(station+${track.length/4},${track.length/2})-${track.length/4})-${track.straight/2};
      float inset=trackUV.x*${width*2};
      float slab=smoothstep(-.06,.06,fromStraight)*(1.-smoothstep(10.35,10.43,inset));
${wet?`      vec2 cut=abs(fract(vec2(inset/3.46,fromStraight/4.7)+.5)-.5);
      float joint=1.-smoothstep(.001,.005+fwidth(fromStraight)*.12,min(cut.x,cut.y));`:`      vec2 cell=vec2(inset/3.46,fromStraight/4.7);
      vec2 pixel=max(fwidth(vec2(inset/3.46,station/4.7)),vec2(.00001));
      vec2 cut=abs(fract(cell+.5)-.5);
      vec2 close=1.-smoothstep(vec2(.001),vec2(.005),cut);
      vec2 filtered=clamp((.003-cut)/pixel+.5,vec2(0.),min(vec2(1.),.006/pixel));
      vec2 stripe=mix(close,filtered,smoothstep(vec2(.002),vec2(.008),pixel));
      vec2 cover=mix(stripe,vec2(.006),smoothstep(vec2(.45),vec2(1.),pixel));
      float joint=cover.x+cover.y-cover.x*cover.y;`}
      vec3 cement=diffuseColor.rgb*vec3(1.41,1.38,1.33)+vec3(.066,.061,.055);
      diffuseColor.rgb=mix(diffuseColor.rgb,cement*(1.-.24*joint),slab);`:''}
      ${wet?'':`// A second, stretched sample breaks up the lap-wide base texture.
      // Mip filtering attenuates both relief and gloss variation at distance.
      float binderTone=texture2D(map,vBumpMapUv).g;
      float tread=abs(abs(wheelPath.x)-.81);
      float sweep=(1.-smoothstep(.065,.48,tread))*(.22+.78*wheelPath.y);
      float burnish=sweep*clamp(.63+4.*(.127-binderTone),.24,1.);
      diffuseColor.rgb*=1.-.18*burnish;
      float polished=clamp((binderTone-.127)*2.6+grainTone*1.55,-.17,.22);
      float margin=smoothstep(.76,1.,abs(trackUV.x*2.-1.));
      diffuseColor.rgb*=1.+clamp((binderTone-.127)*1.24,-.11,.13);
      vec2 footprint=fwidth(vec2(trackUV.x*${(2*width).toFixed(8)},trackUV.y*${(surface.rows*step).toFixed(8)}));
      float relief=1.-.84*smoothstep(.045,.36,max(footprint.x,footprint.y));
      float reliefHeight=sampledDiffuseColor.r+(.35*binderTone);`}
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
${wet?`        float coverage=1.-smoothstep(stripeWidth+.055-edgeWidth,stripeWidth+.055+edgeWidth,abs(lineOffset));`:`        float covered=min(lineOffset+edgeWidth,stripeWidth+.055)-max(lineOffset-edgeWidth,-stripeWidth-.055);
        float coverage=clamp(covered/(2.*edgeWidth),0.,1.);`}
        float pigment=mix(checker,.72,border);
        enamel=coverage*clamp(.94-.33*deposit,.0,1.)${wet?'*min(1.,(stripeWidth+.055)/edgeWidth)':''};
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
      ${paintedFinish?'roughnessFactor*=1.-.12*enamel'+dryFraction+';':''}
      ${wet?'':'roughnessFactor+=.055*margin+.23*age-polished*(1.-.6*deposit)-.064*burnish;'}
      roughnessFactor*=1.0-0.25*deposit${dryFraction};
      ${baku?'roughnessFactor*=1.-.12*newTarmac'+dryFraction+';':''}
      ${wearResponse.roughness}
      ${joint?.roughness??''}`)
    waterLayer?.(shader)
    // Water wraps the normal calculation with its own smoothing. Both
    // paths already have the filtered height, including the wet substrate.
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`
      ${wet?'float reliefHeight=sampledDiffuseColor.r;':''}
      vec2 reliefGradient=vec2(dFdx(reliefHeight),dFdy(reliefHeight));
      normal=perturbNormalArb(-vViewPosition,normal,bumpScale${wet?'':'*(1.-.58*deposit)*relief'}*reliefGradient,faceDirection);`)
  }
  bindDrivePavement(scene,road,settings)
  const turf=track.desert?flat(0xe2ba90):flat(laguna?0xf1c184:0xd8dbd3,grass)
  const verge=track.city?flat(wet?0xc2c8cb:0xecf2f5,asphalt):turf
  const white=flat(0xe2e1dc),grey=flat(0x686f73),shadow=flat(0x383c42)
  const daytona=track.id==='US7',glen=track.id==='US5',suzuka=track.id==='JP'
  if(glen&&settings.quality>.8)toeMowing(turf)
  const glenRail=glen&&settings.quality>.8?glenSteel(wet):null
  const impactRails=glenRail&&settings.damage!==false?scene.userData.glenRails={}:null
  const walls=laguna||glen?barrierRows(path):null
  if(laguna)indexFencePanels(path,walls)
  function railCoat(color,fold){
    if(settings.quality<=.8)return flat(color)
    return steelJoints(new T.MeshStandardMaterial({color,side:T.DoubleSide,
      metalness:suzuka?.07:.38,roughness:(wet?.31:.47)+(fold?.13:0)}),false)
  }
  const railFace=glenRail?.face??railCoat(guardrailPaint(track.id),false)
  const railFold=glenRail?.fold??railCoat(glen?0x316398:suzuka?0xb6bdc3:0x686f73,true)
  if(glen||suzuka){
    railFace.vertexColors=railFold.vertexColors=true
  }
  const railTint=glen||suzuka?index=>[0xfffdf7,0xedf1fb,0xe5edfb,0xf3f3e9,0xfffefa][Math.floor(index*step/3.8)%5]:null
  const shoulderTint=track.oval||baku?0x55545a:laguna?0x898070:track.desert?0x9a635d:0x306f5c
  const ground=flat(track.desert?0xe3be8e:0x687e5c)
  const apron=glen?glenApron(asphalt,wet):new T.MeshStandardMaterial({map:asphalt,color:shoulderTint,
    roughness:wet?.44:(track.oval||baku)?.76:.63,side:T.DoubleSide})
  if(!glen)apron.color.multiplyScalar(wet?5.5:6.95)
  if(settings.quality>.8&&!glen&&!laguna&&!track.oval&&!baku)shoulderPaint(apron,rubberMap,history,wet)
  const falloff=new T.MeshBasicMaterial({color:0x141c22,side:T.DoubleSide,transparent:true,opacity:0.61,depthWrite:false,vertexColors:true,forceSinglePass:true})
  const pebbles=track.city||track.oval?turf:gravelBed(wet,environment,track)
  const oldTown=baku?bakuWalkway(wet):null
  const pavers=track.id==='DE2'?eifelRunoff(wet):null
  const kerbTiles=[]
  const curb=track.oval?null:kerbMaterial(environment,null,settings)
  const raisedPaint=glen||laguna?kerbMaterial(environment,track.id,settings):curb
  // These are thin sheets. One two-sided draw covers both windings.
  const guide=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,opacity:0.73,depthWrite:false,forceSinglePass:true})
  const fence=new T.MeshBasicMaterial({map:glen?(environment.glenWire??=glenWireMap()):chain,side:T.DoubleSide,transparent:true,opacity:0.73,depthWrite:false,forceSinglePass:true})
  function projectOffset(point,side,up,target,cursor){
    const span=point.width??width
    const delta=Math.abs(side)<=width?side*span/width:side+Math.sign(side)*(span-width)
    target[cursor]=point.x+delta*point.rx
    target[cursor+1]=roadHeight(point,delta,wall)+up
    target[cursor+2]=point.z+delta*point.rz
    return target
  }
  const offset=(point,side,up)=>projectOffset(point,side,up,[0,0,0],0)
  const groundMaterials=new Set([white,raisedPaint,turf])
  const ribbons=[[],[]]
  const stations=new Uint32Array(count)
  function ribbon(mat,inside,outside,low,high,repeat=12,filter=null,tint=null,across=1,project=offset,wallRows=null){
    let length=count
    if(filter){
      length=0
      for(let index=0;index<count;index++)if(filter(get(index),index))stations[length++]=index
      if(!length)return
    }
    const vertices=new Float32Array(length*12)
    const uv=new T.BufferAttribute(new Float32Array(length*8),2)
    const components=mat===falloff?4:tint?3:0
    const colors=components?new T.BufferAttribute(new Float32Array(length*4*components),components):null
    if(mat===falloff)colors.array.fill(1)
    const indices=length*4>65535?new Uint32Array(length*6):new Uint16Array(length*6)
    const steelRows=glenRail&&(mat===railFace||mat===railFold)?walls[Math.sign(inside)]:null
    const splices=mat.nativeSteel?new T.BufferAttribute(new Float32Array(length*4),1):null
    const stripe=mat.map===enamel
    const sampleRoad=stripe||mat.nativeShoulder?new T.BufferAttribute(new Float32Array(length*8),2):null
    const span=stripe||mat.nativeKerb?1:Math.hypot(outside-inside,high-low)/repeat*across
    if(stripe||mat===apron&&!glen)repeat=track.length/Math.round(track.length/repeat)
    const variableWidth=Math.abs(outside)===wall&&(laguna&&mat===pebbles||glen&&(mat===turf||mat===apron))
    const color=new T.Color()
    // Write the common path directly into the final buffers. Custom verge
    // and barrier projections keep their track-specific surface adjustments.
    function pair(point,cursor){
      if(project===offset){
        projectOffset(point,inside,low,vertices,cursor)
        projectOffset(point,outside,high,vertices,cursor+3)
      }else{
        vertices.set(project(point,inside,low),cursor)
        vertices.set(project(point,outside,high),cursor+3)
      }
    }
    let previous=-2
    for(let row=0;row<length;row++){
      const index=filter?stations[row]:row
      const point=get(index),next=get(index+1)
      const start=row*4,dist=index*step/repeat,cursor=row*12
      // Keep duplicate vertices for face normals and UV seams, but only
      // project each pair of endpoints once on consecutive stretches.
      if(index===previous+1){
        for(let i=0;i<6;i++)vertices[cursor+i]=vertices[cursor-6+i]
      }else pair(point,cursor)
      pair(next,cursor+6)
      previous=index
      let fromInner=0,fromOuter=span,toInner=0,toOuter=span
      let from=dist,to=dist+step/repeat
      if(mat.nativeKerb){
        from=(index+(inside<0?kerbPanels/2:0))/kerbPanels
        to=from+1/kerbPanels
      }else if(wallRows){
        from=wallRows[index].panel;to=wallRows[index+1].panel
      }else if(steelRows){
        fromInner=toInner=mat===railFold?0:.45
        fromOuter=toOuter=mat===railFold ? .45 : 1
        const phase=(Math.floor(low/.294)%2)*.5
        from=steelRows[index].panel+phase;to=steelRows[index+1].panel+phase
      }else if(glen&&mat===pebbles){
        fromInner=point.gravelEdge/repeat;fromOuter=point.gravelOuter/repeat
        toInner=next.gravelEdge/repeat;toOuter=next.gravelOuter/repeat
      }else if(glen&&mat===turf&&inside>0&&point.gravelSide===1&&next.gravelSide===1){
        fromInner=point.gravelOuter/repeat;fromOuter=(5.52-railInset(point,1))/repeat
        toInner=next.gravelOuter/repeat;toOuter=(5.52-railInset(next,1))/repeat
      }else if(project.margin){
        const {margin}=project
        fromInner=margin(point,inside)/repeat;fromOuter=margin(point,outside)/repeat
        toInner=margin(next,inside)/repeat;toOuter=margin(next,outside)/repeat
      }else if(glen&&mat===apron){
        const side=Math.sign(outside)
        fromInner=toInner=(inside-side*width)/repeat
        const bound=(outside-side*width)/repeat,scale=variableWidth?side/repeat:0
        fromOuter=variableWidth&&side<0&&point.grassEdge?scale*point.grassEdge:variableWidth&&point.gravelSide===side?scale*point.gravelEdge:bound-scale*railInset(point,side)
        toOuter=variableWidth&&side<0&&next.grassEdge?scale*next.grassEdge:variableWidth&&next.gravelSide===side?scale*next.gravelEdge:bound-scale*railInset(next,side)
      }else if(variableWidth||mat===oldTown){
        const side=Math.sign(outside),scale=mat===oldTown?1/repeat:-1/repeat
        fromOuter=span+scale*railInset(point,side);toOuter=span+scale*railInset(next,side)
      }
      if(splices){
        // Alternate the distance sign at the fasteners shared by all folds.
        const distance=steelRows?steelRows[index+1].distance-steelRows[index].distance:step
        if(index%2)splices.array.fill(-distance,start,start+2)
        else splices.array.fill(distance,start+2,start+4)
      }
      uv.setXY(start,fromInner,from);uv.setXY(start+1,fromOuter,from)
      uv.setXY(start+2,toInner,to);uv.setXY(start+3,toOuter,to)
      if(sampleRoad){
        const inner=(inside/width+1)*.5,outer=stripe?(outside/width+1)*.5:inner
        const first=(index+.5)/surface.rows,last=(index+1.5)/surface.rows
        sampleRoad.setXY(start,inner,first);sampleRoad.setXY(start+1,outer,first)
        sampleRoad.setXY(start+2,inner,last);sampleRoad.setXY(start+3,outer,last)
      }
      const base=row*6
      indices[base]=start;indices[base+1]=start+1;indices[base+2]=start+2
      indices[base+3]=start+1;indices[base+4]=start+3;indices[base+5]=start+2
      if(mat===falloff){colors.setW(start,0);colors.setW(start+2,0)}
      else if(tint){
        color.set(tint(index))
        for(let vertex=start;vertex<start+4;vertex++)colors.setXYZ(vertex,color.r,color.g,color.b)
      }
    }
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(vertices,3));geo.setAttribute('uv',uv)
    if(mat===turf&&Math.abs(outside)===wall)geo.userData.vergeEdge=true
    if(sampleRoad)geo.setAttribute('sampleRoad',sampleRoad)
    if(splices)geo.setAttribute('splice',splices)
    if(colors)geo.setAttribute('color',colors)
    geo.setIndex(new T.BufferAttribute(indices,1));ribbonNormals(geo)
    // Keep wet pavement with its later water-gradient attributes separate.
    // Paint and shoulders use sampleRoad, checked by smoothRibbon before
    // reusing a vertex. The later paintCover is a function of those same
    // coordinates. Keep the CPU layout for all physical queries.
    const share=!colors&&!splices&&(
      mat===road?!wet:stripe||mat.nativeShoulder)
    if(mat===road||mat===apron||stripe||mat===railFace||mat===railFold)smoothRibbon(geo,share)
    // Only the three static corrugations differ by a vertical translation.
    // The top cap and independently deformable Glen rails stay separate.
    const stacked=!glen&&(mat===railFace||mat===railFold)&&low<.2
    const mesh=stacked?new T.InstancedMesh(geo,mat,3):new T.Mesh(geo,mat)
    if(stacked){
      const lift=new T.Matrix4()
      for(let layer=0;layer<3;layer++)mesh.setMatrixAt(layer,lift.makeTranslation(0,.294*layer,0))
    }
    scene.add(mesh)
    mesh.receiveShadow=mat!==fence&&mat!==guide
    mesh.matrixAutoUpdate=false
    ribbons[outside<0?0:1].push(mesh)
    if(mesh.receiveShadow&&Math.abs(high-low)<Math.abs(outside-inside)&&Math.abs(low)<.2)groundMaterials.add(mat)
    return mesh
  }
  const verges=runoffIndex(path)
  const grassKind=track.desert?'sand':laguna?'laguna':'turf'
  function runoff(kind,...args){
    const mesh=ribbon(...args)
    if(mesh)verges.add(kind,mesh.geometry,args[6]?stations:null)
    return mesh
  }
  const pavementMesh=ribbon(road,-width,width,0,0,2*width)
  if(joints)pavementMesh.geometry.setAttribute('pavingSeals',joints.attribute)
  if(surface.wear)pavementMesh.geometry.setAttribute('roadWear',new T.BufferAttribute(surface.wear,2))
  if(laguna||startingPaint)pavementMesh.name='apex-pavement'
  const outsideDeck=suzuka?suzukaBanks(scene,path,offset,turf):null
  if(suzuka)suzukaDeckShade(scene,path,offset,settings.quality,wet)
  waterLayer?.bindRoad?.(pavementMesh.geometry)
  const gradient=pavementMesh.geometry.attributes.pavementGradient
  let coveredPaint=false
  if(gradient){
    for(let i=0;i<gradient.count;i++){
      if(gradient.getW(i)>0){coveredPaint=true;break}
    }
  }
  const whiteBoundary=trackPaint(enamel,0xfffefa,wet,rubberMap,history,coveredPaint)
  const yellowBoundary=daytona?trackPaint(enamel,0xffce23,wet,rubberMap,history,coveredPaint):null
  function boundaryStripe(material,inner,outer,height,repeat,filter){
    let boundary
    if((laguna||startingPaint)&&!filter){
      const side=Math.sign(inner)
      boundary=new T.Mesh(curveBoundary(path,side,repeat,surface.rows,wet),material)
      boundary.name=`apex-boundary-${side}`
      boundary.receiveShadow=true
      boundary.matrixAutoUpdate=false
      scene.add(boundary)
      ribbons[side<0?0:1].push(boundary)
      groundMaterials.add(material)
    }else boundary=ribbon(material,inner,outer,height,height,repeat,filter)
    if(coveredPaint)paintCover(boundary.geometry,gradient,surface.rows)
  }
  pavementMesh.onBeforeRender=rubberUpdates(surface,rubberMap)
  if(settings.line){
    const marks=new T.Mesh(brakingGuide(pavementMesh.geometry,path,surface.wear,settings),guide)
    marks.name='apex-braking-guide'
    marks.matrixAutoUpdate=false
    scene.add(marks)
    ribbons[1].push(marks)
  }
  const panelLength=track.length/Math.round(track.length/25.6)
  const montreal=track.id==='CA'
  const woodlandBanks=[]
  if(suzuka)woodlandBanks.push([0,scene.getObjectByName('suzuka-crossing-banks')])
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
        boundaryStripe(whiteBoundary,edge(-.185),edge(-.035),.014,3.54)
      }else if(side<0){
        for(const start of [-.325,-.032])boundaryStripe(yellowBoundary,edge(start),edge(start+.153),.014,3.92)
      }else{
        boundaryStripe(whiteBoundary,edge(-.15),edge(-.012),.014,3.54)
        for(const seam of [-1,1])ribbon(shadow,seam*width/3-.012,seam*width/3+.012,.007,.007)
      }
      runoff('apron',apron,edge(0),wall*side,-.007,-.014,2*width)
      ribbon(falloff,(wall-.89)*side,wall*side,.014,.008)
      runoff(grassKind,turf,wall*side,side*44,-.069,-3.82,10)
      const top=side>0?1.244:.921,front=(wall-.075)*side,back=(wall+.42)*side
      ribbon(speedwayWall,front,front,-.094,top,panelLength,null,wallTone).castShadow=true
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
    boundaryStripe(whiteBoundary,edge(-0.22),edge(-0.034),.012,4.76,sarthe?(point,index)=>!sarthe.contains(point,index):null)
    const pit=index=>pitShoulder(track,index*step,side)
    const shoulderWidth=laguna?lagunaShoulder:1.56
    runoff(pavers?'grey':'apron',pavers?grey:apron,edge(0),edge(shoulderWidth),shoulderLevel,shoulderLevel,12,(point,index)=>!pit(index)&&!sarthe?.contains(point,index))
    if(sarthe)runoff('apron',sarthe.shoulder,edge(0),edge(1.56),-.006,-.006,12,sarthe.contains)
    if(suzuka&&side<0){
      const exit=track.landmarks[8].exit,repeat=3.45
      runoff('degner',degnerExit(wet,settings.race),edge(0),edge(1.56),.006,.006,repeat,(_,index)=>index*step>exit+8&&index*step<2580,null,repeat/1.56)
    }
    const turn=point=>!track.oval&&Math.abs(point.curve)>0.0016
    const stripes=track.id==='FR'?[0x1765a7,0xf3c51d]:track.id==='BE'?[0xf3c51d,0xd2281e]:track.id==='GB'?[0xf2f2ef,0x252628]:[0xf2f2ef,0xe83125]
    const glenPaint=[0xf2ca54,0xc33631,0x2764a6]
    const paint=index=>glen?glenPaint[Math.floor(index*step/4.56)%3]:laguna?lagunaKerbColor((index+.5)*step,side):track.id==='IT'?[0xe6322d,0xf6f6ef,0x138049][index%3]:stripes[index%2]
    const raised=(point,index)=>raisedKerb(track,point,(index+.5)*step,side)
    if(curb)kerbMesh(scene,path,offset,side,raisedPaint,settings.quality,raised,paint,kerbTiles,history)
    if(track.id==='MC')ribbon(curb,edge(0),edge(1.05),.003,.003,1,(point,index)=>turn(point)&&!raised(point,index),paint)
    if(laguna||glen)ribbon(curb,edge(0),edge(1.05),.003,.003,step,point=>point.kerbMask&(side<0?4:8),side>0?()=>glen?0xdbcfc2:0x289578:paint)
    if(!glen)ribbon(white,edge(laguna?lagunaStripe.inner:1.49),edge(laguna?lagunaStripe.outer:1.57),0.003,0.003,1,laguna?raised:turn)
    const gravel=(point,index)=>pavers||glen||suzuka?point.gravelSide===side:laguna?lagunaGravel(path,index,side):!track.oval&&!track.city&&point.curve*side<-.004
    const paved=(point,index)=>glen?point.apronMask&(side<0?1:2):montreal&&railInset(point,side)<0&&railInset(get(index+1),side)<0
    const barrier=concrete||glen?(point,across,height)=>offset(point,side*Math.max(width+.04,side*across-railInset(point,side)),height):offset
    atmosphere.rails.push(point=>barrier(point,side*wall,0))
    const shoulder=laguna||glen?(point,across,height)=>Math.abs(across)===wall?barrier(point,across,height):offset(point,across,height):offset
    if(glen){
      const paving=(point,across,height)=>{
        if(Math.abs(across)===wall){
          if(side<0&&point.grassEdge)return offset(point,edge(point.grassEdge),-.016)
          if(point.gravelSide===side)return offset(point,edge(point.gravelEdge),.006)
        }
        return shoulder(point,across,height)
      }
      runoff('apron',apron,edge(1.56),wall*side,-.006,-.016,12,paved,null,1,paving).name=`glen-paving-${side}`
      if(side<0){
        const section=(inside,outside)=>{
          const margin=(point,across)=>across===-wall?(outside&&point[outside])??5.52-railInset(point,-1):point[inside]
          const project=(point,across,height)=>offset(point,edge(margin(point,across)),height)
          project.margin=margin
          return project
        }
        const withinAccess=(point,index)=>point.accessEdge&&get(index+1).accessEdge
        const pathSurface=new T.MeshStandardMaterial({map:asphalt,bumpMap:asphalt,bumpScale:.012,roughness:wet?.51:.88,side:T.DoubleSide,color:wet?0x9c9690:0xd7cdbc})
        surfaceRelief(pathSurface)
        runoff(grassKind,turf,edge(1.56),-wall,-.016,-.016,5.6,(point,index)=>point.grassEdge&&get(index+1).grassEdge,null,1,section('grassEdge','accessEdge')).name='glen-loop-verge'
        runoff('apron',pathSurface,edge(1.56),-wall,-.016,-.016,5.6,withinAccess,null,1,section('accessEdge','accessOuter')).name='glen-loop-access'
        runoff(grassKind,turf,edge(1.56),-wall,-.016,-.016,5.6,withinAccess,null,1,section('accessOuter')).name='glen-loop-strip'
      }
    }
    runoff(track.city?'concrete':grassKind,verge,edge(shoulderWidth),wall*side,-0.008,-0.016,5.6,(point,index)=>!gravel(point,index)&&!pit(index)&&point.paverSide!==side&&!paved(point,index),null,1,glen?shoulder:offset)
    if(pavers)runoff('pavers',pavers,edge(1.56),wall*side,-.008,-.016,4.12,point=>point.paverSide===side)
    if(pitBounds[track.id]&&side===pitSide(track.id))runoff('apron',flat(0xaeb2b5,asphalt),edge(0),wall*side,-0.006,-0.016,9,(_,index)=>pit(index))
    if(oldTown){
      const footpath=(_,index)=>index*step>2370&&index*step<2750
      const coping=(point,across,height)=>Math.abs(across)<wall+1?barrier(point,across,height):offset(point,across,height)
      runoff('walkway',oldTown,(wall+.339)*side,(wall+1.62)*side,.135,.088,6.48,footpath,null,1,coping)
      runoff('grey',grey,(wall+.337)*side,(wall+.339)*side,-.02,.135,12,footpath,null,1,barrier)
      runoff('grey',grey,(wall+1.62)*side,(wall+1.62)*side,-1.92,.088,12,footpath)
    }
    if(glen){
      const withinTrap=(point,index)=>point.gravelSide===side&&get(index+1).gravelSide===side
      const trap=(point,across,height)=>Math.abs(across)===wall?offset(point,edge(point.gravelOuter),point.gravelHeight):offset(point,edge(point.gravelEdge),height)
      runoff('gravel',pebbles,edge(1.56),wall*side,.006,.004,2.65,withinTrap,null,1,trap).name=`glen-gravel-${side}`
      if(side>0){
        const verge=(point,across,height)=>across===wall?barrier(point,across,height):offset(point,edge(point.gravelOuter),point.gravelHeight)
        runoff(grassKind,turf,edge(1.56),wall,.004,.006,5.6,withinTrap,null,1,verge).name='glen-trap-verge'
      }
    }else if(laguna&&side>0){
      const paving=montereyPaving(settings)
      const margin=(point,across)=>across===wall?lagunaGravelEdge(point,side):lagunaShoulder
      const apronEdge=(point,across,height)=>offset(point,edge(margin(point,across)),height)
      apronEdge.margin=margin
      const pavedApron=runoff('apron',paving,edge(shoulderWidth),wall,-.006,-.008,6.7,(point,index)=>point.apronEdge&&!point.greenApron&&get(index+1).apronEdge,null,1,apronEdge)
      pavedApron.name='monterey-paving'
      finishMontereyPaving(pavedApron,path,wet)
      const green=corkscrewMaterial(settings),extent=corkscrewPaint.at(-1)[0]-corkscrewPaint[0][0]
      runoff('green',green,edge(shoulderWidth),wall,-.006,-.008,extent,(point,index)=>point.greenApron&&get(index+1).greenApron,null,1,apronEdge).name='monterey-green'
      const trap=(point,across,height)=>across===wall?barrier(point,across,height):offset(point,edge(lagunaGravelEdge(point,side)),height)
      trap.margin=(point,across)=>across===wall?5.52-railInset(point,side):lagunaGravelEdge(point,side)
      runoff('gravel',pebbles,edge(shoulderWidth),wall,-.008,-.016,2.65,gravel,null,1,trap).name='monterey-gravel-right'
    }else{
      const trap=runoff('gravel',pebbles,edge(shoulderWidth),wall*side,-0.008,-0.016,2.65,(point,index)=>gravel(point,index)&&!paved(point,index),null,1,shoulder)
      if(laguna)trap.name='monterey-gravel-left'
    }
    ribbon(falloff,(wall-1.03)*side,wall*side,0.014,0.008,12,null,null,1,barrier)
    const highFence=suzuka||glen?(_,index)=>hasCatchFence(track.id,(index+.5)*step,side):null
    ribbon(falloff,(wall+0.13)*side,(wall+0.13)*side,1.28,0.67,12,highFence,null,1,barrier)
    const bank=runoff(track.city?'grey':grassKind,track.city?grey:turf,wall*side,side*(track.city?wall+3.5:44),-0.069,-3.82,10,outsideDeck,null,1,shoulder)
    if(glen)bank.name=`glen-bank-${side}`
    if(track.id==='IT')bank.name=`monza-bank-${side}`
    if(laguna||glen||suzuka||track.id==='IT'||track.id==='BE')woodlandBanks.push([side,bank])
    if(concrete){
      const front=wall*side,back=(wall+.34)*side
      ribbon(speedwayWall,front,front,-.09,detailedWall?1:1.02,panelLength,null,wallTone,1.338/1.11,barrier,walls?.[side]).castShadow=true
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
      // A single backing sheet casts the silhouette of all three steel folds.
      ribbon(shadow,wall*side,wall*side,-0.12,0.94,12,null,null,1,barrier).castShadow=true
      if(impactRails)impactRails[side]=[]
      for(const up of glen?[0.135,0.429,0.723]:[0.135]){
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
  const launchRays=launchLayout(path)
  if(paintedFinish)launchRays.timing(pavementMesh.geometry,get(0).width??width)
  function paintGround(row,lateral,forward,length,depth,material){
    groundMaterials.add(material)
    const strip=add(scene,new T.PlaneGeometry(length,depth),material,...offset(row,lateral,0.032))
    strip.rotation.set(-Math.PI/2+row.grade,-row.yaw,-row.bank,'YZX')
    strip.position.x+=forward*row.rz;strip.position.z-=forward*row.rx;strip.position.y+=forward*row.grade
    strip.receiveShadow=true
    if(track.id==='US6'||track.id==='US4')launchRays.plane(strip,material===white?0xe2e1dc:wet?0x613a30:0x864e3a)
  }
  if(daytona){
    const point=get(0),slope=Math.hypot(1,point.bank),span=2*point.width*slope
    const finish=add(scene,new T.PlaneGeometry(span,span/8),flat(0xffffff,grid),...offset(point,0,.031))
    groundMaterials.add(finish.material)
    finish.rotation.set(-Math.PI/2+point.grade,-point.yaw,-Math.atan(point.bank),'YZX')
    finish.receiveShadow=true
    launchRays.chequered(finish)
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
    bricks.userData.owned=true
    const span=2*(get(0).width??width)
    paintGround(get(0),0,0,span,0.9144,flat(0xffffff,bricks))
    for(const side of [-1,1])paintGround(get(0),0,side*0.52,span,0.105,white)
  }
  if(settings.grid!==false&&!startingPaint){
    const vertices=[],indices=[],wear=[],levels=[],triangles=[],launchStations=[]
    const stripeUV=[],sampleRoad=[]
    const random=generator(15243+track.index)
    function gridEdge(station,lateral,height=0.022){
      const sample=station/step,index=Math.floor(sample),fraction=sample-index
      const anchor=row=>offset(row,lateral*width/(row.width??width),height)
      const before=anchor(get(index)),after=anchor(get(index+1))
      return before.map((value,axis)=>value+(after[axis]-value)*fraction)
    }
    function stripe(station,lateral,span,depth){
      launchStations.push(station)
      const base=vertices.length/3
      // Turn the roller across the front bar. Each leg follows the track
      // and has its own phase on the same 14 cm wide enamel strip.
      const across=span>depth,phase=station*.217+lateral*.139
      for(const end of [-1,1])for(const side of [-1,1]){
        const at=station+end*depth/2,x=lateral+side*span/2
        vertices.push(...gridEdge(at,x))
        stripeUV.push(.5+.5*(across?end:side),phase+(across?side*span:end*depth)/7.08)
        const row=at/step,index=Math.floor(row)
        const half=T.MathUtils.lerp(get(index).width??width,get(index+1).width??width,row-index)
        sampleRoad.push(.5+.5*x/half,((row<0?row+count:row)+.5)/surface.rows)
      }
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
    for(let index=-19;index<9;index++){
      const {distance,side}=gridPosition(path,index),front=distance+2.83
      stripe(front,side,2.64,0.14)
      for(const edge of [-1,1])stripe(front-0.58,side+edge*1.25,0.14,1.02)
      launchMarks(distance,side)
    }
    const paint=new T.BufferGeometry()
    paint.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    paint.setAttribute('uv',new T.Float32BufferAttribute(stripeUV,2))
    paint.setAttribute('sampleRoad',new T.Float32BufferAttribute(sampleRoad,2))
    if(coveredPaint)paintCover(paint,gradient,surface.rows)
    paint.setIndex(indices);ribbonNormals(paint)
    launchRays.grid(paint,launchStations)
    add(scene,paint,whiteBoundary).receiveShadow=true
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
  if(track.id==='JP')addSuzukaDetails(scene,path,settings)
  if(track.id==='DE2')addEifelDetails(scene,path,settings)
  if(track.id==='GB')addGbDetails(scene,path,settings)
  if(track.id==='AT')addSpielbergDetails(scene,path,settings)
  if(track.id==='FR')addSartheDetails(scene,path,settings)
  const markers=laguna?(environment.montereyBoards??=[1,2,3,4].map(value=>environment.boardFace(value))):
    track.id==='IT'?(environment.monzaBoards??=[50,100,150].map(value=>environment.boardFace(value,false,true))):
    glen?(environment.glenBoards??=[100,200,300,400,500].map(value=>environment.boardFace(value,true))):boards
  trackside(scene,path,settings,markers,surface)
  track.addMonzaDetails?.(scene,path,settings)
  const fitBanks=groundAt=>laguna||glen||track.id==='BE'?fitHillsideBanks(path,woodlandBanks,groundAt):{forestFloor:woodlandFloor(woodlandBanks,groundAt)}
  terrain(scene,path,settings,woodlandBanks.length?fitBanks:null)
  finishRaceHorizon(scene,path,settings)
  if(!track.city&&!track.desert)vergeLight(scene,turf,track,wet)
  dressVerge(scene,turf,track,settings)
  foliage(scene,path,settings)
  installUrbanSkyline(scene,path,settings)
  for(const strips of ribbons)trimTrackRibbons(strips,impactRails)
  const releaseLaunch=launchRays.publish()
  const releaseRunoff=verges.publish(pavementMesh.geometry,suzuka?scene.getObjectByName('suzuka-crossing-banks')?.geometry:null)
  installRaceLights(scene,atmosphere)
  installRaceCascade(scene,sun,settings)
  for(const material of groundMaterials){
    if(material?.isMeshStandardMaterial||material?.isMeshLambertMaterial)receiveGroundShadow(material,wet?sun.shadow:null,sun.shadow)
  }
  cacheSunShadow(scene,sun)
  const maps=new Set([asphalt,grass,grid,enamel,fence.map,...markers])
  if(pebbles.nativeRunoff)maps.add(pebbles.map)
  for(const paint of [curb,raisedPaint]){
    if(paint?.map)maps.add(paint.map)
    if(paint?.bumpMap)maps.add(paint.bumpMap)
  }
  for(const map of maps)trackMapUsers.set(map,(trackMapUsers.get(map)??0)+1)
  const release=scene.userData.dispose
  scene.userData.dispose=()=>{
    if(!maps.size)return
    releaseLaunch()
    releaseRunoff()
    for(const map of maps){
      const remaining=trackMapUsers.get(map)-1
      if(remaining)trackMapUsers.set(map,remaining)
      else{
        trackMapUsers.delete(map)
        map.dispose()
      }
    }
    maps.clear()
    release?.()
  }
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
  // The race scene stays at the world origin. Seed manually positioned
  // meshes on the first traversal, then let moving children propagate their
  // own transforms without forcing every static track batch to multiply.
  scene.matrixAutoUpdate=false
  scene.matrixWorldNeedsUpdate=true
  return scene
}

import {addSartheDetails} from './sarthe-detail.js'
