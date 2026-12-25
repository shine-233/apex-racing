import * as T from 'three'
import {headLamps} from './reflection-hulls.js'
import {dippedHeadlightAim} from './race-headlight-aim.js'
import {headlightFlux} from './race-light-state.js'
import {weatherInputs} from './weather-volume-inputs.js'
import {densityFields,solarOffset,roofOffset} from './weather-density.ts'
import {weatherRoofs} from './weather-roofs.ts'
import {weatherDraw} from './weather-integrate.ts'
import {cloudBank,bankShader} from './weather-cells.ts'
import {directDayFog} from './daylight.js'

type WeatherOptions={
  coverage?:number
  density?:number
  altitude?:number
  thickness?:number
  wind?:T.Vector2
  visibility?:number
}
export interface WeatherHandle{
  update(sim?:any):void
  dispose():void
  enabled:boolean
}
const installations=new WeakMap<object,WeatherHandle>()
const disabled:WeatherHandle={enabled:false,update(){},dispose(){}}
const clamp=T.MathUtils.clamp

// The circuit already supplies a rainy baseline. Use the same extinction on
// both backends so the 150 m braking boards stay legible on a wet straight.
function aerialPerspective(scene:T.Scene,input:any,options:WeatherOptions){
  const fog=scene.fog
  if(!fog?.isFogExp2)return {update(){},dispose(){}}
  const color=fog.color.clone(),base=fog.density,before=scene.onBeforeRender
  const track=input.path.track
  const coast=track?.region==='coast'||['MC','SG','US2','US7'].includes(track?.id)
  const fair=coast ? .94 : track?.desert ? .91 : track?.region==='hill' ? .84 : .89
  let density=base,lastClock=0
  const prepare=(renderer:any,world:any,camera:any,target:any)=>{
    // The circuit hook adjusts for camera elevation and selects the wet
    // display colour. Never accumulate haze from a previous mirror or probe.
    fog.density=base;fog.color.copy(color)
    before.call(scene,renderer,world,camera,target)
    fog.density=base>0?fog.density*(density/base):density
    if(renderer.isWebGLRenderer)directDayFog(scene,renderer,target,fog.color)
  }
  scene.onBeforeRender=prepare
  return {update(sim:any,clock:number,rain:number,haze:number,reset:boolean){
    const visibility=clamp(Number(sim?.visibility??input.settings?.visibility??options.visibility??(1-haze*.72-rain*.12)),.12,1)
    const scale=input.settings?.wet ? .82+rain*(coast ? .13 : .095) : fair
    const target=Math.max(base*scale*(1+1.1*haze),(1-visibility)*.012)
    density=reset?target:target+(density-target)*Math.exp(-6*(clock-lastClock))
    lastClock=clock
  },dispose(){
    if(scene.onBeforeRender===prepare)scene.onBeforeRender=before
    fog.density=base;fog.color.copy(color)
  }}
}

// WebGL2 shares the moving bank, cirrus and sun transmission with WebGPU.
// It needs no volume textures, additional render targets or compute pipeline.
function webGLWeather(scene:T.Scene,bank:ReturnType<typeof cloudBank>,iceBase:number){
  const {low,ice}=bankShader(false)
  const detail={value:1},density={value:bank.deck.z}
  const material=new T.ShaderMaterial({
    uniforms:{waterMap:{value:bank.texture},deck:{value:bank.deck},drift:{value:bank.drift},
      detail,density,lightDir:{value:bank.direction},sky:{value:bank.horizon},iceBase:{value:iceBase},
      warm:{value:bank.sunlight},cool:{value:bank.ambient}},
    vertexShader:`
      varying vec3 world;
      uniform float density;
      void main(){
        world=position;
        vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=density>.0001?clip.xyww:vec4(0.,0.,1.,1.);
      }
    `,
    fragmentShader:`
      uniform sampler2D waterMap;
      uniform float detail,iceBase;
      uniform vec4 deck;
      uniform vec2 drift;
      uniform vec3 lightDir,sky,warm,cool;
      varying vec3 world;
      void main(){
        vec3 ray=normalize(world);
        if(ray.y<=.032){gl_FragColor=vec4(0.);return;}
        vec3 eye=cameraPosition,sun=lightDir,radiance=vec3(0.);
        float facing=clamp(dot(ray,sun),0.,1.),transmission=1.;
        ${low}
        ${ice}
        float alpha=1.-transmission;
        gl_FragColor=vec4(radiance/max(.0001,alpha),alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent:true,depthWrite:false,depthTest:true,side:T.BackSide,
    blending:T.NormalBlending
  })
  const geometry=new T.BoxGeometry()
  const mesh=new T.Mesh(geometry,material)
  mesh.name='WebGL2 volumetric weather fallback'
  mesh.userData.volumetricWeather=true
  mesh.frustumCulled=false
  mesh.renderOrder=-30
  scene.add(mesh)
  return {update(_sim:any,_clock:number,q:number){detail.value=q;density.value=bank.deck.z},dispose(){
    mesh.removeFromParent();geometry.dispose();material.dispose()
  }}
}

// The strip projections and stand frames come from the actual circuit builder.
// Bin once in world coordinates, including adjacent sections of tight hairpins.
function trackObstacles(input:any){
  const bins=new Map<string,number[][]>()
  function add(x:number,z:number,bottom:number,top:number,rx:number,rz:number,w:number,d:number){
    const key=Math.floor(x/32)+','+Math.floor(z/32)
    let list=bins.get(key)
    if(!list)bins.set(key,list=[])
    list.push([x,z,bottom,top,rx,rz,w,d])
  }
  const {count,step,get}=input.path
  const span=Math.max(1,Math.round(6/step))
  for(const project of input.rails){
    for(let i=0;i<count;i+=span){
      const a=project(get(i)),b=project(get(Math.min(count,i+span)))
      const dx=b[0]-a[0],dz=b[2]-a[2],length=Math.hypot(dx,dz)
      if(length<.01)continue
      add((a[0]+b[0])*.5,(a[2]+b[2])*.5,Math.min(a[1],b[1])-.1,
        Math.max(a[1],b[1])+1.08,dz/length,-dx/length,.23,length*.5+.12)
    }
  }
  for(const stand of input.stands){
    const {point:p,offset,halfDepth,halfSpan,height}=stand
    add(p.x+p.rx*offset,p.z+p.rz*offset,p.y-.5,p.y+height,p.rx,p.rz,halfDepth,halfSpan)
  }
  const nearby:number[][]=[]
  return (x:number,z:number)=>{
    nearby.length=0
    const distance=(a:number[])=>(a[0]-x)**2+(a[1]-z)**2
    for(let i=Math.floor((x-66)/32);i<=Math.floor((x+66)/32);i++){
      for(let j=Math.floor((z-66)/32);j<=Math.floor((z+66)/32);j++){
        const list=bins.get(i+','+j)
        if(list)for(const item of list)if(distance(item)<66**2)nearby.push(item)
      }
    }
    if(nearby.length>55)nearby.sort((a,b)=>distance(a)-distance(b))
    return nearby
  }
}

function weatherActors(input:any,data:Float32Array){
  const query=trackObstacles(input)
  const origin=new T.Vector3(),direction=new T.Vector3(),point=new T.Vector3(),lateral=new T.Vector3()
  const aim=new T.Vector2(),forward=new T.Vector3()
  return (sim:any,lights:boolean)=>{
    let blocks=0,lamps=0
    const fleet=input.vehicles??[]
    for(let index=0;index<fleet.length;index++){
      const model=fleet[index],driver=index?sim?.rivals?.[index-1]:sim
      if(!model?.root||!model.body||!driver||(index&&!model.root.visible))continue
      const body=model.body
      body.updateWorldMatrix(true,false)
      origin.setFromMatrixPosition(body.matrixWorld)
      if((origin.x-data[4])**2+(origin.z-data[6])**2>65**2)continue
      lateral.set(1,0,0).transformDirection(body.matrixWorld).setY(0).normalize()
      const car=driver.car??sim.car
      const height=car?.height??1.42
      const bottom=model.root.matrixWorld.elements[13]
      if(blocks<64)data.set([origin.x,origin.z,bottom-.08,bottom+height,lateral.x,lateral.z,
        (car?.width??1.86)*.47,(car?.length??4.42)*.47],16+8*blocks++)
      if(!lights||lamps>=12)continue
      const station=index?(driver.distance??driver.progress):sim.progress
      const flux=headlightFlux(input.path.track,input.settings,driver,station,sim)/285
      if(!(flux>0))continue
      const {lens,lamps:head}=headLamps(body)
      if(!lens?.visible||!lens.material.visible)continue
      const {userData}=lens.material,damage=input.settings.damage!==false
      const tilt=damage?userData.beamTilt:undefined,power=damage?userData.headLight:undefined
      forward.set(0,0,-1).transformDirection(model.root.matrixWorld)
      dippedHeadlightAim(aim,input.path,station,forward,driver,body.rotation.x)
      for(let i=0;i<2&&lamps<12;i++){
        const source=head[i],gain=flux*(i?power?.y??1:power?.x??1)
        if(!(source?.w>0&&gain>.001))continue
        point.set(source.x,source.y,source.z).applyMatrix4(body.matrixWorld)
        const yaw=(i?tilt?.z:tilt?.x)??0,pitch=(i?tilt?.w:tilt?.y)??0
        direction.set(aim.x+(i?.045:-.045)+yaw,aim.y+pitch,-1).transformDirection(model.root.matrixWorld)
        data.set([point.x,point.y,point.z,gain,direction.x,direction.y,direction.z,0],16+64*8+8*lamps++)
      }
    }
    for(const item of query(data[4],data[6])){
      if(blocks>=64)break
      data.set(item,16+8*blocks++)
    }
    data[12]=blocks;data[13]=lamps
  }
}

function nativeWeather(renderer:any,scene:T.Scene,input:any,bank:ReturnType<typeof cloudBank>,
  layerBase:number,thickness:number,preset:number){
  // Track weather is fixed when building the scene. Dry daytime races need
  // only sky integration, without local light grids and an obstacle index.
  const {settings,sim}=input
  const darkSun=Number(scene.userData.sun?.intensity??1)<.7
  const withMist=!!(settings.wet||settings.fog||settings.fogDensity||settings.night||settings.lowLight||
    sim?.settings?.wet||sim?.fogDensity||sim?.night||sim?.lowLight||darkSun)
  const fields=densityFields(renderer,withMist,preset),{data}=fields
  const start=input.path.get(0),previousSun=new T.Vector3()
  const roofs=withMist?weatherRoofs(input.path):null
  let draw:ReturnType<typeof weatherDraw>,actors:ReturnType<typeof weatherActors>|undefined
  try{
    if(withMist)actors=weatherActors(input,data)
    draw=weatherDraw(fields,scene,bank)
  }catch(error){fields.dispose();throw error}
  let lastClock=-Infinity,lastGrid=0,lastCut=-1,lastLights=false
  let pending:(()=>void)|undefined
  function update(sim:any,clock:number,q:number,rain:number,fog:number,reset:boolean,initial=false){
    // The full race attaches its vehicles after environment preparation.
    // Don't submit a throwaway empty grid at the starting line (often far
    // from a practice start). A scene drawn without a driver still works.
    if(initial&&withMist&&!sim){
      pending=()=>update(input.sim,clock,q,rain,fog,true)
      return
    }
    pending=undefined
    const lowLight=!!(sim?.night||sim?.lowLight||settings.night||settings.lowLight||darkSun)
    const lights=withMist&&q>.62&&(lowLight||rain>.035||fog>.035)
    const grid=q>.84?112:q>.62?80:56
    // Keep the same 3D cloud texels for this whole race. Adaptive pressure
    // changes the marching budget and near grid, never the shape of the sky.
    const [cloudWidth,cloudHeight]=fields.cloudSize
    // Each pair contains the two adjacent states. Common dry (.52) and wet
    // (.28) cuts lie exactly on knots. At a boundary the old and new fields
    // share one endpoint, preserving density and solar depth continuously.
    const knot=Math.ceil((bank.deck.y-.04)/.12-1e-6)
    const threshold=.04+.12*(knot-1)
    draw.blend.value=clamp((bank.deck.y-threshold)/.12,0,1)
    const sun=bank.direction
    const rebuild=knot!==lastCut||previousSun.distanceToSquared(sun)>.0001
    draw.cloudBox.value.set(layerBase,thickness,5+q*13,scene.userData.cloudTransmission??1)
    draw.weather.value.set(rain,lights?1:0,q>.84?4:q>.62?3:2,16)
    if(!rebuild&&(!withMist||!reset&&grid===lastGrid&&lights===lastLights&&clock-lastClock<(lights?1/45:1/18)))return
    lastClock=clock;lastGrid=grid;lastCut=knot;lastLights=lights
    if(rebuild){
      previousSun.copy(sun)
      // Horizontal coordinates repeat every 1130 m in the volume shader.
      const shift=thickness/(1130*Math.max(.05,sun.y))
      data.set([sun.x*shift,1,sun.z*shift,threshold+.12],solarOffset)
    }
    const road=sim?.road??start
    const x=sim?.x??road.x??start.x,y=sim?.y??road.y??start.y,z=sim?.z??road.z??start.z
    const slopeX=(road.grade??0)*road.rz-(road.bank??0)*road.rx
    const slopeZ=-(road.grade??0)*road.rx-(road.bank??0)*road.rz
    data.set([cloudWidth,cloudHeight,cloudWidth,grid,x,y,z,96,
      threshold,clamp(.075+.68*rain+.87*fog+(lowLight?.08:0),0,1),slopeX,slopeZ,
      0,0,grid===112?24:grid===80?16:12,16])
    actors?.(sim,lights)
    roofs?.(data,roofOffset,sim?.progress,rain)
    fields.dispatch(rebuild)
    draw.update(data)
  }
  draw.prepare(()=>pending?.())
  return {update,dispose(){pending=undefined;draw.dispose();fields.dispose()}}
}

export function installVolumetricWeather(renderer:any,scene:T.Scene,options:WeatherOptions={}):WeatherHandle{
  const previous=installations.get(scene)
  if(previous)return previous
  const input=weatherInputs.get(scene)
  if(!input)return disabled
  const {path,settings}=input,meta=scene.userData,start=path.get(0)
  const native=!!(renderer?.isWebGPURenderer&&renderer.backend?.device)
  const preset=native?clamp(Number(settings.quality??1),.2,1):1
  let highest=start.y
  for(const p of path.points)highest=Math.max(highest,p.y)
  const layerBase=options.altitude??meta.weatherAltitude??highest+96
  const thickness=Math.max(8,options.thickness??meta.weatherThickness??123)
  const bank=cloudBank(scene,layerBase-Math.min(12,thickness*.1),start,options.wind)
  let pass:ReturnType<typeof nativeWeather>|ReturnType<typeof webGLWeather>
  try{
    pass=native?nativeWeather(renderer,scene,input,bank,layerBase,thickness,preset)
      :webGLWeather(scene,bank,layerBase+thickness+44)
  }catch(error){bank.dispose();throw error}
  const air=aerialPerspective(scene,input,options)
  const originalUpdate=meta.update,originalDispose=meta.dispose,originalFlag=meta.volumetricWeather
  let lastSim:any,lastReset:number|undefined,lastClock=-Infinity
  function update(sim=input.sim,initial=false){
    if(!handle.enabled)return
    const clock=Number.isFinite(sim?.clock)?sim.clock:0
    const reset=sim!==lastSim||sim?.resetSerial!==lastReset||clock<lastClock||!Number.isFinite(lastClock)
    const wet=!!(sim?.settings?.wet??settings.wet)
    const rain=wet?clamp(Number(sim?.rainfall??settings.rainfall??1),0,1):0
    const fog=clamp(Number(sim?.fogDensity??settings.fogDensity??(settings.fog?1:0)),0,1)
    const q=Math.min(preset,clamp(Number(settings.quality??1),.2,1),clamp(Number(settings.detailScale??1),.35,1))
    const threshold=clamp(1-(options.coverage??meta.weatherCoverage??(.48+.24*rain+.06*fog)),.08,.96)
    const density=options.density??meta.weatherDensity??(.64+.36*rain)
    air.update(sim,clock,rain,fog,reset)
    // The CPU updates only the wind integral and five bilinear samples of
    // the bank. This stays smooth even when the local mist grid runs slower.
    bank.update(sim,clock,threshold,density,rain)
    pass.update(sim,clock,q,rain,fog,reset,initial)
    lastSim=sim;lastReset=sim?.resetSerial;lastClock=clock
  }
  const wrappedUpdate=(sim:any)=>{update(sim);originalUpdate?.(sim)}
  const wrappedDispose=()=>{try{originalDispose?.()}finally{handle.dispose()}}
  const handle:WeatherHandle={enabled:true,update,dispose(){
    if(!handle.enabled)return
    handle.enabled=false
    if(meta.update===wrappedUpdate)meta.update=originalUpdate
    if(meta.dispose===wrappedDispose)meta.dispose=originalDispose
    if(originalFlag===undefined)delete meta.volumetricWeather
    else meta.volumetricWeather=originalFlag
    installations.delete(scene)
    air.dispose();pass.dispose();bank.dispose()
  }}
  // Both backends already apply distance fog to the world, mirrors and
  // probes. Suppress the extra race-optics haze for exactly this lifetime.
  meta.volumetricWeather=true
  meta.update=wrappedUpdate
  meta.dispose=wrappedDispose
  installations.set(scene,handle)
  try{update(input.sim,true)}catch(error){handle.dispose();throw error}
  return handle
}

export function releaseVolumetricWeather(scene?:T.Scene){
  if(scene)installations.get(scene)?.dispose()
}


