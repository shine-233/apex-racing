// The slots hold the same versioned six-field packets as the garage share box.
// Store them separately so a write to A cannot clobber B from another window.
export const setupSlots=Object.freeze(['A','B'])
const keyOf=slot=>'apex.vehicle-setup.v1.'+slot
const browserStorage=()=>globalThis.localStorage

export function createSetupBank(encode,decode,storage=browserStorage){
  const pending=new Map(),observed=new Map()
  function stored(slot){
    try{return storage()?.getItem(keyOf(slot))??null}catch{return undefined}
  }
  function load(slot){
    if(!setupSlots.includes(slot))return null
    if(pending.has(slot))return decode(pending.get(slot))
    const text=stored(slot)
    if(text!==undefined)observed.set(slot,text)
    return decode(observed.get(slot))
  }
  function save(slot,values){
    if(!setupSlots.includes(slot))throw new RangeError('Unknown vehicle setup slot')
    const packet=encode(values),latest=stored(slot)
    if(latest===undefined){
      pending.set(slot,packet)
      return 'session'
    }
    // A temporary write made before the first successful read has no
    // on-disk baseline. Give an existing packet the same conflict handling
    // as a concurrent edit, even when the slot has never been loaded.
    if(!observed.has(slot))observed.set(slot,pending.has(slot)?null:latest)
    if(latest!==observed.get(slot)){
      observed.set(slot,latest)
      pending.delete(slot)
      return 'conflict'
    }
    try{
      storage().setItem(keyOf(slot),packet)
      observed.set(slot,packet)
      pending.delete(slot)
      return 'saved'
    }catch{
      pending.set(slot,packet)
      return 'session'
    }
  }
  return {load,save,temporary:slot=>pending.has(slot)}
}

export function setupDifferences(current,snapshot){
  if(!snapshot)return []
  return Object.keys(snapshot).filter(key=>snapshot[key]!==current?.[key])
}

export function setupBankPanel(bank,values,keys,labels,format,apply){
  const panel=document.createElement('details')
  panel.className='tuning-comparison'
  panel.innerHTML='<summary>保存与比较调校 A / B</summary><p class="race-tuning-help">两套调校均相对所选车辆的原厂值，所有车辆共用。只保存六项调校，不改变天气、对手或圈数。</p>'
  const actions=document.createElement('div'),notice=document.createElement('p')
  actions.className='buttons tuning-presets'
  notice.className='race-tuning-help'
  notice.setAttribute('role','status')
  const table=document.createElement('table')
  table.setAttribute('aria-label','当前调校与本地保存的两套调校')
  table.style.cssText='width:100%;table-layout:fixed;font-variant-numeric:tabular-nums;font-size:.84rem;text-align:right;overflow-wrap:anywhere'
  table.innerHTML='<thead><tr><th scope="col" style="text-align:left;width:37%">调整项</th><th scope="col">当前</th><th scope="col">A</th><th scope="col">B</th></tr></thead>'
  const cells=new Map(),snapshots={},buttons={}
  function compact(key,value){
    if(key==='abs')return format(key,value)
    return format(key,value).replace(' 个百分点','').replace(' kPa','')
  }
  const body=document.createElement('tbody')
  for(const key of keys){
    const row=document.createElement('tr'),label=document.createElement('th')
    label.scope='row'
    label.style.cssText='text-align:left;font-weight:500;padding:4px 0'
    label.textContent=key==='abs'?'ABS':key==='brakeBias'?'前制动偏置（百分点）':labels[key]+(key.endsWith('KPa')?'（kPa）':'')
    row.append(label)
    const columns=[values,...setupSlots].map(()=>document.createElement('td'))
    row.append(...columns)
    cells.set(key,columns)
    body.append(row)
  }
  table.append(body)
  const comparisons=document.createElement('p')
  comparisons.className='race-tuning-help'
  let armed=null
  function disarm(){
    armed=null
    for(const slot of setupSlots)buttons[slot].save.textContent='保存 '+slot
  }
  function refresh(){
    disarm()
    notice.textContent=''
    const summaries=[]
    for(const slot of setupSlots){
      const snapshot=snapshots[slot]=bank.load(slot)
      const changes=setupDifferences(values,snapshot)
      buttons[slot].restore.disabled=!snapshot||changes.length===0
      const state=!snapshot?'空':changes.length?'相差 '+changes.length+' 项':'与当前相同'
      summaries.push(slot+' '+state+(bank.temporary(slot)?'（仅本次）':''))
    }
    comparisons.textContent=summaries.join('　·　')
    for(const [key,columns] of cells){
      columns[0].textContent=compact(key,values[key])
      for(const [index,slot] of setupSlots.entries()){
        const cell=columns[index+1],snapshot=snapshots[slot]
        const different=!!snapshot&&snapshot[key]!==values[key]
        cell.textContent=snapshot?compact(key,snapshot[key]):'—'
        cell.style.fontWeight=different?'750':'400'
        cell.style.textDecoration=different?'underline':'none'
        cell.title=snapshot?labels[key]+' '+format(key,snapshot[key])+(different?'，与当前不同':''):'尚未保存'
      }
    }
  }
  for(const slot of setupSlots){
    const save=document.createElement('button'),restore=document.createElement('button')
    buttons[slot]={save,restore}
    save.type=restore.type='button'
    restore.textContent='应用 '+slot
    restore.onclick=()=>{
      const snapshot=bank.load(slot)
      if(!snapshot||!snapshots[slot]||setupDifferences(snapshots[slot],snapshot).length){
        refresh()
        notice.textContent='调校 '+slot+' 已有变化，请核对表格后再应用。'
        return
      }
      apply(snapshot,slot)
      notice.textContent='已应用调校 '+slot+'。'
    }
    save.onclick=()=>{
      const previous=snapshots[slot]
      if(previous&&setupDifferences(values,previous).length&&armed!==slot){
        disarm()
        armed=slot
        save.textContent='确认覆盖 '+slot
        notice.textContent='再次点击以覆盖调校 '+slot+'，原先保存的数值将被替换。'
        return
      }
      const result=bank.save(slot,values)
      refresh()
      notice.textContent=result==='conflict'?'其他窗口更改了调校 '+slot+'。请核对后重新保存。':
        result==='session'?'无法写入浏览器存储，调校 '+slot+' 只保留至本页关闭或重新加载。':'已在此浏览器保存调校 '+slot+'。'
    }
    actions.append(save,restore)
  }
  const onStorage=event=>{
    if(event.key===null||setupSlots.some(slot=>event.key===keyOf(slot)))refresh()
  }
  if(typeof window!=='undefined')window.addEventListener('storage',onStorage)
  panel.append(actions,table,comparisons,notice)
  panel.ontoggle=refresh
  refresh()
  return {panel,refresh,destroy(){
    panel.ontoggle=null
    if(typeof window!=='undefined')window.removeEventListener('storage',onStorage)
    for(const {save,restore} of Object.values(buttons))save.onclick=restore.onclick=null
  }}
}
