import {testFeatures,type FeatureReporter,type LabInfo,type LabIssue} from './feature-lab.ts'
import {catalog,names,type Feature} from './gpu-catalog.ts'

type Result={state:Parameters<FeatureReporter>[1],description:string}
type Snapshot=()=>Record<string,unknown>
const stateLabel={'等待执行':'等待','未提供':'未提供','执行中':'检测中','已执行':'已通过','失败':'失败'}

function download(report:object){
  const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}))
  try{
    const anchor=document.createElement('a')
    anchor.href=url;anchor.download='APEX-WebGPU.json';anchor.hidden=true
    document.body.append(anchor)
    try{anchor.click()}finally{anchor.remove()}
  }finally{setTimeout(()=>URL.revokeObjectURL(url),5000)}
}

// The panel never starts a request before an explicit user action. Its own
// readbacks and error scopes do not change the live renderer usage counts.
export function attachLab(parent:HTMLElement,snapshot:Snapshot){
  const lab=document.createElement('section'),actions=document.createElement('div')
  const run=document.createElement('button'),save=document.createElement('button')
  const status=document.createElement('p'),results=document.createElement('ol')
  const history=document.createElement('details'),historyLabel=document.createElement('summary'),events=document.createElement('ol')
  history.hidden=true;history.append(historyLabel,events)
  events.style.cssText='padding-inline-start:2em;line-height:1.55;font-size:12px'
  const title='检测 '+names.length+' 项 WebGPU 功能'
  lab.className='gpu-lab';lab.style.overflowWrap='anywhere';actions.className='buttons'
  run.type=save.type='button';run.dataset.gpuRun='';save.dataset.gpuSave=''
  run.textContent=title;save.textContent='保存 JSON 报告';save.hidden=true
  status.setAttribute('role','status');status.setAttribute('aria-live','polite')
  status.style.margin='6px 0 10px';status.style.fontSize='inherit'
  results.style.cssText='padding-inline-start:2.3em;margin:0;font-variant-numeric:tabular-nums'
  results.hidden=true
  if(!globalThis.navigator?.gpu?.requestAdapter){
    run.hidden=true;actions.hidden=true
    status.textContent=globalThis.isSecureContext===false?'需使用 HTTPS 或 localhost 才可检测 WebGPU。':'浏览器未提供 WebGPU。可继续使用 WebGL 2 驾驶。'
  }else status.textContent='单独检测可用功能并核对计算结果，不改变游戏画质。'
  actions.append(run,save);lab.append(actions,status,history,results);parent.append(lab)
  let session:AbortController|undefined,closed=false,started='',completion=''
  const rows=new Map<Feature,HTMLLIElement>(),readings=new Map<Feature,Result>(),devices:LabInfo[]=[]
  const issues:LabIssue[]=[]
  const stages={adapter:'选择适配器',device:'请求设备',exercise:'执行检测',deadline:'检测时限'}
  function onIssue(issue:LabIssue){
    if(closed)return
    issues.push(issue)
    const item=document.createElement('li')
    const scope=issue.work.length===1?catalog[issue.work[0]]:issue.work.length+' 项'
    item.textContent=stages[issue.stage]+' · '+scope+' · '+issue.reason+(issue.retry?' · 将重试':'')
    events.append(item);history.hidden=false;historyLabel.textContent='异常与重试记录（'+issues.length+'）'
    if(issue.retry)status.textContent=item.textContent
  }
  const count=(state:Result['state'])=>Array.from(readings.values()).filter(v=>v.state===state).length
  function totals(){
    return {passed:count('已执行'),failed:count('失败'),unavailable:count('未提供'),untested:names.length-readings.size}
  }
  function report(key:Feature,state:Result['state'],description:string){
    if(closed)return
    readings.set(key,{state,description})
    let row=rows.get(key)
    if(!row){
      row=document.createElement('li');row.style.cssText='padding:5px 0;border-block-end:1px solid var(--line);line-height:1.55'
      rows.set(key,row);results.append(row)
    }
    const name=document.createElement('b'),quality=document.createElement('strong'),note=document.createElement('small')
    name.textContent=catalog[key];quality.textContent=stateLabel[state]
    row.dataset.result=state==='已执行'?'ok':state==='失败'?'error':state==='未提供'?'na':'pending'
    quality.style.color=state==='失败'?'#ae2d17':state==='已执行'?'#076344':state==='执行中'?'var(--accent)':'var(--muted)'
    note.style.cssText='display:block;font:12px/1.5 Consolas,monospace;color:var(--muted);overflow-wrap:anywhere'
    note.textContent=key
    row.replaceChildren(name,' · ',quality,description?' · '+description:'',note)
    if(state==='执行中'){
      const done=Array.from(readings.values()).filter(v=>v.state==='已执行'||v.state==='失败').length
      const supported=Array.from(readings.values()).filter(v=>v.state!=='未提供').length
      status.textContent='正在核对 '+(done+1)+' / '+supported+' · '+catalog[key]
    }
  }
  run.onclick=async()=>{
    if(session){session.abort();return}
    const controller=session=new AbortController()
    window.addEventListener('pagehide',stop)
    started=new Date().toISOString();devices.length=0;rows.clear();readings.clear();results.replaceChildren()
    issues.length=0;history.hidden=true;history.open=false;events.replaceChildren()
    save.hidden=true;results.hidden=false;run.textContent='停止检测';status.textContent='正在请求独立检测设备…'
    try{
      await testFeatures(report,{signal:controller.signal,onDevice:data=>devices.push(data),onIssue})
      const type=devices.some(d=>d.software)?'含软件适配器 · ':''
      completion=type+'通过 '+count('已执行')+' · 失败 '+count('失败')+' · 未提供 '+count('未提供')
    }catch(error){
      completion=controller.signal.aborted?'已停止，未测试项目不计入结果。':'检测未完成 · '+String((error as Error)?.message??error).slice(0,220)
      for(const [key,value] of readings)if(value.state==='执行中'||value.state==='等待执行'){
        const row=rows.get(key)
        if(row){row.textContent=catalog[key]+' · 未检测';row.dataset.result='na'}
        readings.delete(key)
      }
    }finally{
      window.removeEventListener('pagehide',stop)
      session=undefined
      if(!closed){
        status.textContent=completion;run.textContent='重新检测';save.hidden=!readings.size&&!issues.length
      }
    }
  }
  save.onclick=()=>{
    if(session||closed||(!readings.size&&!issues.length))return
    try{
      download({format:'APEX-WebGPU',version:1,started,summary:completion,game:snapshot(),lab:{devices,issues,counts:totals(),
        results:names.map(name=>({name,title:catalog[name],...(readings.get(name)??{state:'未检测',description:''})}))}})
    }catch{status.textContent='浏览器无法保存文件。检测结果仍显示在下方。'}
  }
  const stop=()=>session?.abort()
  return ()=>{
    if(closed)return
    closed=true;stop();window.removeEventListener('pagehide',stop);run.onclick=null;save.onclick=null
  }
}
