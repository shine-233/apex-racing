import * as T from 'three'
import {vehicle} from './models.js'
import {createGhostRecorder,ghostContext,ghostEngineRules,maxReplayBytes} from './lap-ghost.ts'
import {encodeVehicleSetup} from './race-tuning.js'
import type {createLapCoach} from './lap-coach.ts'

type Coach = NonNullable<ReturnType<typeof createLapCoach>>
type Replay = ReturnType<typeof createGhostRecorder>
type Simulation = Parameters<Replay['observe']>[0] & Parameters<Coach['observe']>[0] & {car:any,path:{step:number,track:{id:string}},settings:Record<string,unknown>}
type Align = (model:ReturnType<typeof vehicle>,point:{yaw:number,grade:number,bank:number},yaw:number,index:number,car:any)=>void

// The normal scene owns these meshes and releases them with the rest of the
// race. The ghost is visible only within the driving render, never in photos.
export function createLapPacer(sim:Simulation,coach:Coach,scene:T.Scene,align:Align) {
  const recorder=createGhostRecorder(coach.length)
  const engineRules=()=>ghostEngineRules(sim.car.cyl,sim.settings)
  const context=()=>ghostContext([sim.path.track.id,coach.length,sim.car.id,!!sim.settings.wet,sim.settings.wear!==false,
    sim.settings.damage!==false,!!sim.settings.stability,encodeVehicleSetup(sim.settings)],engineRules())
  const replaySettings=['wet','wear','damage','stability','abs','brakeBias','tyreFrontKPa','tyreRearKPa','frontCamber','rearCamber']
  let captured:unknown[]=[]
  let capturedEngineRules=0
  function conditionsMatch(){
    if(engineRules()!==capturedEngineRules)return false
    for(let i=0;i<replaySettings.length;i++)if(sim.settings[replaySettings[i]]!==captured[i])return false
    return true
  }
  let mode='0', model:ReturnType<typeof vehicle>|undefined
  let external:ReturnType<Replay['importTape']>,externalContext='',loadId=0
  let refreshMounted:()=>void=()=>{}
  type Result=NonNullable<ReturnType<Replay['importTape']>>
  const available=new Map<boolean,{reference:Result,context:string,engineRules:number}>()
  function finish(source:Parameters<Replay['finish']>[0],reference:Parameters<Replay['finish']>[1]){
    recorder.finish(source,reference)
    if(reference) {available.set(reference.standing,{reference,context:context(),engineRules:engineRules()});refreshMounted()}
  }
  const palette:T.MeshBasicMaterial[]=[]
  function prepare() {
    if(model)return
    const mesh=vehicle(sim.car,0x38cbe5,true)
    const surface=(color:number)=>{
      const material=new T.MeshBasicMaterial({color,transparent:true,opacity:.22,depthWrite:false,side:T.FrontSide,toneMapped:false})
      palette.push(material)
      return material
    }
    const paint=surface(0x62e6ff),glass=surface(0x207793),dark=surface(0x11516c),stop=surface(0xff5931)
    const convert=(material: T.Material)=>material===mesh.finish[1]?paint:material===mesh.finish[0]?glass:material===mesh.body.userData.stopLens?stop:dark
    mesh.root.traverse((part:T.Object3D)=>{
      if(!(part instanceof T.Mesh))return
      part.castShadow=false;part.receiveShadow=false
      part.material=Array.isArray(part.material)?part.material.map(convert):convert(part.material)
    })
    mesh.root.name='Best lap ghost'
    mesh.root.visible=false
    scene.add(mesh.root)
    model=mesh
  }
  function mount(anchor:HTMLElement) {
    const row=document.createElement('div')
    row.innerHTML='<label class="row" style="flex-wrap:wrap">计时赛幽灵车<select aria-describedby="pacerNote"><option value="0">关闭</option><option value="1">本场最佳圈</option><option value="2">文件幽灵</option></select></label><p id="pacerNote" style="font-size:13px;margin:4px 0"></p><div class="buttons" data-ghost-files style="flex-wrap:wrap"><button type="button" data-load>载入幽灵文件</button><input type="file" accept=".json,application/json" hidden></div><p data-ghost-status role="status" style="font-size:12px;margin:4px 0"></p>'
    const field=row.querySelector('select')!,note=row.querySelector('p')!
    const files=row.querySelector<HTMLElement>('[data-ghost-files]')!,input=row.querySelector('input')!
    const status=row.querySelector<HTMLElement>('[data-ghost-status]')!
    const option=field.querySelector<HTMLOptionElement>('option[value="2"]')!
    const saves=new Map<boolean,HTMLButtonElement>()
    const kind=(standing:boolean)=>standing?'静止起步':'滚动起步'
    field.value=mode
    const refresh=()=>{
      const reference=coach.liveReference(sim)
      for(const [standing] of available){
        if(saves.has(standing))continue
        const save=document.createElement('button')
        save.type='button';save.textContent='保存'+kind(standing)+'最佳圈'
        save.dataset.ghostStanding=String(standing)
        save.onclick=()=>{
          const best=available.get(standing)?.reference,stored=available.get(standing)?.context
          if(!best||stored===undefined){status.textContent='尚无可保存的该类型最佳圈。';return}
          const payload=recorder.exportTape(best,stored)
          if(!payload){status.textContent='该圈录像不完整，无法保存。';return}
          const link=document.createElement('a')
          const url=URL.createObjectURL(new Blob([payload],{type:'application/json'}))
          link.href=url;link.download='APEX-'+sim.path.track.id+'-'+sim.car.id+'-'+(standing?'standing':'rolling')+'-'+best.seconds.toFixed(3)+'.json'
          link.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
          status.textContent='已请求下载本场第 '+best.number+' 圈的幽灵文件。'
        }
        saves.set(standing,save);files.append(save)
      }
      option.disabled=!external
      if(mode==='2'&&external){
        note.textContent=externalContext!==context()?'当前赛况已变化，文件幽灵暂时隐藏。':kind(external.standing)+' · '+external.seconds.toFixed(3)+' s · 仅在同起步类型有效圈显示，不计入本场最佳。'
      } else note.textContent=mode==='0'?'可跟随本场最佳，或载入相同赛道、车型、天气和调校的本地幽灵文件。':reference?'参考第 '+reference.number+' 圈 · '+reference.seconds.toFixed(3)+' s · 靠近时淡出，无碰撞。':'完成同起步类型的有效圈后显示。复位、无效圈或赛况改变时隐藏。'
    }
    field.onchange=()=>{
      loadId++;mode=field.value
      if(mode!=='0')prepare()
      refresh()
    }
    refreshMounted=()=>{if(row.isConnected)refresh()}
    row.querySelector<HTMLButtonElement>('[data-load]')!.onclick=()=>input.click()
    input.onchange=async()=>{
      const file=input.files?.[0];input.value=''
      if(!file)return
      const id=++loadId
      if(file.size>maxReplayBytes){status.textContent='文件超过 16 MB，请选择由游戏保存的幽灵文件。';return}
      try{
        const raw=await file.text()
        if(id!==loadId||!row.isConnected)return
        const current=context(),reference=recorder.importTape(raw,current)
        if(!reference){status.textContent='格式无效或赛况不匹配。请核对赛道、车型、干湿、车辆调校、磨损、损伤、稳定辅助、燃油和发动机冷却设置。';return}
        external=reference;externalContext=current;captured=replaySettings.map(key=>sim.settings[key]);capturedEngineRules=engineRules();mode=field.value='2'
        prepare();refresh();status.textContent='已载入 '+kind(reference.standing)+'录像，返回车库后清除。'
      }catch{if(id===loadId)status.textContent='无法读取该文件，请重新选择。'}
    }
    refresh()
    anchor.after(row)
  }
  function present(suspended:boolean) {
    if(mode==='0'||!model||suspended)return
    const useFile=mode==='2'
    if(useFile&&(!external||coach.liveKind(sim)!==(external.standing?'standing':'rolling')||!conditionsMatch()))return
    const live=useFile?undefined:coach.liveReference(sim)
    if(live&&available.get(live.standing)?.engineRules!==engineRules())return
    const pose=recorder.sample(useFile?external:live,sim.time,useFile)
    if(!pose)return
    const gap=Math.hypot(sim.x-pose.x,sim.y-pose.y,sim.z-pose.z)
    const near=sim.car.length*.65
    if(gap<=near||gap>=185)return
    const fade=T.MathUtils.smoothstep(gap,near,near+5)*(1-T.MathUtils.smoothstep(gap,135,185))
    palette[0].opacity=fade*.31;palette[1].opacity=fade*.24;palette[2].opacity=fade*.14;palette[3].opacity=fade*(pose.brake>.08?.73:.15)
    model.root.position.set(pose.x,pose.y+.008,pose.z)
    align(model,pose.road,pose.yaw,Math.floor(pose.distance/sim.path.step),sim.car)
    model.body.rotation.x=pose.pitch;model.body.rotation.z=pose.roll;model.body.position.y=pose.heave
    model.animate(pose.spin,pose.steer,pose.brake>.08,undefined,pose.trim,pose.airbrake,pose.speed,0,sim.time)
    model.root.visible=true
  }
  function hide(){if(model)model.root.visible=false}
  return {mount,present,hide,observe:recorder.observe,finish}
}
