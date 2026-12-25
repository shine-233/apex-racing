const base={aa:'fxaa',ao:'off',tone:'aces',lut:'neutral',sharpen:18,bloom:0,exposure:0,blur:0,fringe:0,vignette:0,grain:0,air:0,heat:0,rain:0,defocus:0,focus:'35'}
const presets={
  off:base,
  natural:{...base,tone:'natural',sharpen:15,exposure:20},
  realism:{...base,tone:'natural',aa:'taa',ao:'bounce',sharpen:20,exposure:35,bloom:10},
  drive:{...base,ao:'ssao',exposure:35,bloom:12},
  film:{...base,aa:'taa',ao:'gtao',tone:'agx',lut:'warm',exposure:50,bloom:38,air:40,blur:18,heat:26,rain:24,vignette:12,grain:6,fringe:8}
}
const options={
  aa:['抗锯齿',{off:'关',fxaa:'FXAA · 快速',smaa:'SMAA · 轮廓',taa:'TAA · 时间累积',upscale:'时间超分 · 最高 75%',msaa:'MSAA · 4×',ssaa:'SSAA · 2×2'}],
  ao:['接触阴影',{off:'关',ssao:'SSAO · 低开销',gtao:'GTAO · 地平线积分',bounce:'屏幕空间光追 · 接触阴影与反射色'}],
  tone:['色调映射',{natural:'自然 · ACES 高光保护',aces:'ACES Filmic',agx:'AgX',neutral:'Neutral'}],
  lut:['调色 LUT',{neutral:'原色',warm:'暖阳',cool:'冷调',contrast:'高反差'}],
  focus:['景深对焦距离',{'16':'16 米 · 近处','35':'35 米 · 赛道','75':'75 米 · 中远处'}]
}
const amounts={sharpen:'细节锐化',exposure:'自动曝光',bloom:'多尺度辉光',air:'空气散射与光束',heat:'沥青与排气热扰动',rain:'外部镜头雨滴折射',defocus:'柔化焦外 · 景深',blur:'运动模糊',fringe:'镜头色差',vignette:'暗角',grain:'胶片颗粒'}
export function readOptics(settings){
  const saved=settings.raceOptics,mode=saved?.mode
  if(Object.hasOwn(presets,mode))return {mode,...presets[mode]}
  if(mode!=='custom')return {mode:'off',...base}
  const values={mode,...base}
  for(const key in options)if(Object.hasOwn(options[key][1],saved[key]))values[key]=saved[key]
  for(const key in amounts)if(Number.isFinite(saved[key]))values[key]=Math.max(0,Math.min(100,saved[key]))
  return values
}
export function bindOptics(parent,settings,persist){
  const panel=document.createElement('details')
  panel.id='raceOptics'
  panel.innerHTML='<summary style="cursor:pointer;padding:10px 0">赛道后处理</summary>'
  const fields={},values=readOptics(settings)
  function row(label,field){
    const line=document.createElement('label')
    line.className='row';line.append(label,field);panel.append(line)
    return field
  }
  function menu(key,label,choices){
    const select=row(label,document.createElement('select'))
    for(const [value,text] of Object.entries(choices))select.add(new Option(text,value))
    fields[key]=select
    select.dataset.opticsField=key
    select.onchange=()=>change(key,select.value)
  }
  menu('mode','预设',{off:'原生直出',natural:'自然驾驶',realism:'写实驾驶 · 光追',drive:'清晰驾驶',film:'电影镜头',custom:'自定义'})
  for(const [key,args] of Object.entries(options))menu(key,...args)
  for(const [key,label] of Object.entries(amounts)){
    const field=fields[key]=row(label,document.createElement('select'))
    field.dataset.opticsField=key
    for(const value of [...new Set([0,10,20,35,50,75,100,values[key],...Object.values(presets).map(preset=>preset[key])])].sort((a,b)=>a-b))field.add(new Option(value?value+'%':'关',value))
    field.onchange=()=>change(key,Number(field.value))
  }
  const note=document.createElement('small')
  note.textContent='只处理赛道画面，仪表保持清晰。湿地倒影启用时复用其采样，雨天会抑制高光测光、运动拖影与时间历史，MSAA / SSAA 自动切换至 SMAA。动态画质会按负载降低特效，高分辨率限制历史缓冲尺寸。车内保留原有雨滴折射和雨刷。减少动态效果时停用模糊、色差、外部镜头折射与热扰动。'
  panel.append(note);parent.append(panel)
  function sync(){
    for(const key in fields)fields[key].value=String(values[key])
    panel.firstElementChild.textContent='赛道后处理 · '+fields.mode.selectedOptions[0].textContent
  }
  function change(key,value){
    if(key==='mode')Object.assign(values,presets[value],{mode:value})
    else Object.assign(values,{mode:'custom',[key]:value})
    settings.raceOptics={...values};sync();persist()
  }
  sync()
}
