// node tools/vehicle-provenance.cjs [--stdout | --output path/to/catalogue.md]
// No network access. The vehicle list and installed HD overlays are read at generation time.
'use strict'
const fs=require('node:fs')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const {keyFor}=require('../hd-publish.cjs')
const {glbName}=require('../hd-contract.cjs')
const root=path.resolve(__dirname,'..')
const defaultFile=path.join(root,'docs','vehicle-provenance.md')

// Use the car's full name so reordering or adding a garage row cannot attach
// an old citation to another car. The original Markdown link text identifies
// the source. Each numerical entry is a documented reference in millimetres,
// never a replacement for the runtime profile. Omitted fields stay estimates.
const body='body-notes',physics='physics-notes',wing='formula-wing-packages'
const refs=new Map()
function cite(name,document,label,scope,values={},remark=''){
  refs.set(name,{document,label,scope,values,remark})
}
function size(length,width,height,base){return {length,width,height,base}}

cite('Red Bull RB19',wing,'Motorsport.com 的 RB19 赛季技术回顾','Motorsport · 翼面')
cite('Ferrari SF-24',wing,'SF-24 首发技术解析','Motorsport · 空气动力部件')
cite('McLaren MP4/4','historic-notes','本田的 MP4/4 车型资料','本田 · 轴距与悬架',{base:2875})
cite('Mercedes-AMG W11',wing,'Racecar Engineering 的 W11 解析','Racecar Engineering · 前翼')
cite('Lotus Type 79','historic-notes','赛道侧视照片','赛道照片 · 侧箱与车底')
cite('Ferrari 499P',body,'499P 赛场照片','赛场照片 · 车身')
cite('Porsche 963',body,'Porsche 963 车型页','保时捷 · 车身')
cite('Toyota GR010 Hybrid','prototype-wheel-notes','丰田 2024 年 WEC 规格','丰田 · 轮组')
cite('Peugeot 9X8',body,'Peugeot 9X8 厂商介绍','标致 · 早期无尾翼版')
cite('Audi R18 e-tron',body,'Audi R18 车型资料','车型资料 · 车身')
cite('Mazda 787B',body,'Mazda 787B 车型资料','车型资料 · 车头与灯组')
cite('Porsche 917 K',body,'Porsche 917 车型资料','短尾版规格',size(4120,1980,940,2300))
cite('Ford GT40 Mk II',body,'1966 年 GT40 Mk II 的车型资料','1966 年款 · 侧风道')
cite('Ferrari 330 P4',body,'1967 年 Ferrari 330 P4 技术资料','1967 年款 · 轴距',{base:2400})
cite('Porsche 911 GT3 R',body,'Porsche 911 GT3 R','保时捷 · 进气与翼架')
cite('Mercedes-AMG GT3 Evo',body,'Mercedes-AMG Motorsport','AMG Motorsport · 前脸')
cite('BMW M4 GT3',body,'BMW M4 GT3 EVO','BMW · EVO 版灯组')
cite('Ferrari 296 GT3',body,'Ferrari 296 GT3','法拉利 · 前翼与进气口')
cite('Lamborghini Huracán GT3',body,'Lamborghini Heritage','兰博基尼 · EVO2 风道')
cite('Nissan GT-R GT3','wheel-notes','NISMO GT-R GT3 2018 年款技术资料第 12 页','NISMO · 2018 年规格',{width:2036,base:2817})
cite('Chevrolet Corvette Z06 GT3',body,'Corvette Racing','Corvette Racing · 灯组')
cite('Ford Mustang GT3',body,'Ford Mustang GT3','福特 · 尾翼支架')
cite('Aston Martin Valkyrie',body,'Aston Martin 量产车型页','阿斯顿·马丁 · 车身与轮胎')
cite('Mercedes-AMG ONE',body,'车型资料','量产车型规格',size(4756,2010,1261,2720))
cite('McLaren Senna',body,'公开规格汇总','车型规格及道路测试',{length:4744,base:2670},
  '两份资料对车宽和车高的测量口径不一致。车库选用道路测试的宽度和公开汇总的高度。')
cite('Koenigsegg Jesko Absolut',body,'官方技术规格','柯尼塞格 · 技术规格',size(4845,2030,1210,2700))
cite('Bugatti Chiron Super Sport',body,'Chiron Super Sport 实车图集','实车图集 · 车身')
cite('Ferrari LaFerrari','laferrari-design-notes','Ferrari model page','法拉利 · 车型规格',size(4702,1992,1116,2650))
cite('Porsche 918 Spyder',physics,'保时捷 918 Spyder 原厂发布资料存档','保时捷 · 轴距与轮距',{base:2730})
cite('Pagani Huayra BC',body,'帕加尼 Huayra BC 官方图集','帕加尼 · 车尾与翼面')
cite('McLaren F1',body,'Supercars.net 的 McLaren F1 图片及参数','Supercars.net · 车长与造型',{length:4288})
cite('Rimac Nevera',physics,'Rimac Nevera 官方规格页','Rimac · 动力与加速')
cite('Porsche 911 GT3 RS',physics,'保时捷国际车型规格','保时捷 · 转向与动力',{},
  '车库沿用 992 的设计尺寸。后肩、鸭尾、灯组和活动翼部件按车身断面及安装位置拟合，细节尺寸为估算。')
cite('Ferrari 458 Italia','ferrari458-design-notes','法拉利原厂车型页','法拉利 · 车型规格',size(4527,1937,1213,2650))
cite('Lamborghini Revuelto',body,'兰博基尼官方车型页','兰博基尼 · 灯组与尾翼')
cite('Nissan GT-R Nismo',physics,'日产日本存档页','日产 · 日规 NISMO',{base:2780})
cite('Toyota GR Supra',body,'Top Gear 的 2022 年款图集','Top Gear · 车身')
cite('Honda NSX-R',body,'三视图','本田 · 2005 年存档',size(4430,1810,1160,2530))
cite('Mazda MX-5',body,'Top Gear 的 2024 年款近照','Top Gear · 敞篷版造型')
cite('Toyota GR Yaris Rally1','rally-notes','车型资料','车型资料 · 混动版',{length:4225,width:1875,base:2630},
  '车长包含空气动力套件。实车车高可调，表中为游戏静态设定。')
cite('Subaru Impreza WRC',body,'2005 Impreza WRC','Ultimatecarpage · 2005 年款',size(4415,1800,1390,2535),
  '车身参数采用 2005 年款资料，铺装轮圈参考了 2001 年规格。')
cite('Audi Quattro S1','rally-notes','Audi Quattro 车型资料','车系资料 · S1 E2 造型')
cite('Lancia Delta Integrale',body,'Delta HF Integrale Evoluzione Group A','Ultimatecarpage · Group A',size(3900,1770,1360,2480))
cite('BMW M3 Competition',body,'2024 BMW M3','Car and Driver · 前脸')
cite('Audi RS 6 Avant',body,'2024 Audi RS 6 Avant','Car and Driver · 前脸')
cite('Cadillac CT5-V Blackwing',body,'Cadillac 官方车型页','凯迪拉克 · 车身')
cite('Xiaomi SU7 Ultra',physics,'小米汽车 SU7 Ultra 官网','小米 · 三电机四驱')
cite('Porsche Taycan Turbo GT',body,'保时捷 2024 年 3 月发布的 Taycan Turbo GT 车型介绍','保时捷 · 标配版')
cite('Tesla Model S Plaid',body,'《Car and Driver》实测规格','Car and Driver · 试车规格',{width:1996},
  '试车资料的宽度由 78.6 英寸折算，具体测量位置与选装状态未统一。')
cite('NIO EP9',body,'蔚来 EP9 车型页','蔚来 · 侧面进气结构')
cite('Hyundai IONIQ 5 N',body,'Hyundai 官方 N 车型资料','现代 · 车身')
cite('Lamborghini Urus',body,'Lamborghini 官方车型页','兰博基尼 · 车身')
cite('Porsche Cayenne Turbo GT',body,'官方技术数据','保时捷 · 车型技术资料')
cite('Range Rover Sport SV',body,'Land Rover 官方车型页','路虎 · 车身')
cite('Honda Civic Type R',body,'思域 Type R 道路测试','道路测试 · FL5 造型')
cite('Volkswagen Golf GTI','vehicle-sources','第 2 页','大众美国 · 2022 年款 DSG',size(4287,1789,1464,2631),
  '美国市场技术表仅供对照。车库未统一采用该年款的高度和轴距。')
cite('MINI Cooper S','compact-wheel-notes','DIXCEL','DIXCEL · 制动盘')
cite('Honda Fit',body,'飞度车型资料','车型资料 · 第四代五门版')
cite('Toyota Corolla',body,'E210 卡罗拉车型资料','车型资料 · E210 三厢版')
cite('Porsche 911 GT3 Touring',body,'保时捷 2021 年发布资料','保时捷 · Touring 外观')
cite('Porsche 911 GT3 PDK',body,'空气动力学说明','保时捷 · 固定尾翼')

const fields={length:'长',width:'宽',height:'高',base:'轴距'}
const trimOnly=new Set([1,4,8,9,10,15,16,17,18,19,20,21,22])
const cell=value=>String(value).replaceAll('|','&#124;').replace(/[\r\n]+/g,' ')
const read=file=>fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'')

// The manifest maps legacy 992 filenames and current names to the same ID.
// Only primary files count. Compressed variants are delivery alternatives.
function hdInventory(){
  const dir=path.join(root,'hd'),file=path.join(dir,'manifest.json')
  const assets=fs.existsSync(file)?JSON.parse(read(file)).assets:null
  const available=new Map()
  if(fs.existsSync(dir))for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
    if(!entry.isFile())continue
    const key=keyFor(entry.name)
    if(key&&!available.has(key))available.set(key,entry.name)
  }
  function lookup(kind,id){
    const key=kind+':'+id,asset=assets?.[key]
    if(!asset)return {label:available.has(key)?'有文件，未登记':'无'}
    if(typeof asset.file!=='string'||!glbName.test(asset.file))return {label:'清单路径无效'}
    const stat=fs.statSync(path.join(dir,asset.file),{throwIfNoEntry:false})
    if(!stat?.isFile())return {label:'清单有，文件缺失'}
    if(!stat.size||stat.size!==asset.bytes)return {label:'文件大小不符'}
    const label=kind==='cockpit'&&trimOnly.has(id)?'方向盘饰件':
      asset.file==='gt3-rs-rear.glb'?'车尾饰件':'有'
    return {label,file:'hd/'+asset.file}
  }
  return {listed:!!assets,lookup}
}

// Find the cited link inside the project's research notes, including URLs
// with balanced parentheses. Keep the notes accessible when a URL changes.
function sourceIndex(link){
  const cache=new Map()
  return function source(name){
    if(name==='Apex VOLT R')return {title:link('原创车身设计','volt.js'),status:'原创设定'}
    const ref=refs.get(name)
    if(!ref)return {title:'未收录外部资料'}
    const relative='docs/notes/'+ref.document+'.md',file=path.join(root,relative)
    if(!cache.has(file))cache.set(file,fs.existsSync(file)?read(file):'')
    const text=cache.get(file)
    if(!text)return {title:'资料记录缺失'}
    const token='['+ref.label+'](',start=text.indexOf(token)
    if(start<0)return {title:link('待补出处',relative)}
    const begin=start+token.length
    let end=begin,depth=1
    for(;end<text.length;end++){
      if(text[end]==='(')depth++
      if(text[end]===')'&&--depth===0)break
      if(text[end]==='\n')break
    }
    const url=text.slice(begin,end)
    if(depth||!/^https?:[/][/][^\s<>]+$/.test(url))return {title:link(ref.scope,relative)}
    const title='['+cell(ref.scope)+'](<'+url.replaceAll('|','%7C')+'>) · '+link('记录',relative)
    return {...ref,title}
  }
}

function dimensionsOf(car,source,remarks){
  const mm={},known=[],different=[]
  for(const [field,label] of Object.entries(fields)){
    const value=car[field]
    mm[field]=Number.isFinite(value)&&value>0?Math.round(value*1000):'未设定'
    const documented=source.values?.[field]
    if(documented==null)continue
    if(mm[field]===documented)known.push(label)
    else different.push((field==='base'?label:'车'+label)+'资料值 '+documented+' mm，车库值 '+mm[field]+' mm')
  }
  let status=source.status??(known.length===4?'四项有据':known.length?known.join('、')+'有据，其余估算':'四项估算')
  const explanation=[different.length?different.join('。')+'。':'',source.remark].filter(Boolean).join('')
  if(explanation){
    remarks.push('- **'+car.id+' · '+cell(car.brand+' '+car.name)+'**　'+explanation)
    status+=' 见注'
  }
  return {size:[mm.length,mm.width,mm.height].join(' × '),base:mm.base,status}
}

async function render(destination=defaultFile){
  const {cars}=await import('../catalog.js')
  const hd=hdInventory(),dir=path.dirname(destination)
  function link(label,file){
    const absolute=path.join(root,file),relative=path.relative(dir,absolute)
    const href=path.isAbsolute(relative)?pathToFileURL(absolute).href:
      relative.split(path.sep).map(part=>encodeURIComponent(part)).join('/')
    return '['+cell(label)+']('+href+')'
  }
  const asset=entry=>entry.file?link(entry.label,entry.file):entry.label
  const source=sourceIndex(link),remarks=[]
  const rows=cars.map(car=>{
    const name=car.brand+' '+car.name,ref=source(name)
    const {size,base,status}=dimensionsOf(car,ref,remarks)
    const body=hd.lookup('body',car.id),cockpit=hd.lookup('cockpit',car.id)
    const values=[car.id,cell(name),cell(car.category),size,base,status,ref.title,asset(body),asset(cockpit)]
    return {body,cockpit,line:'| '+values.join(' | ')+' |'}
  })
  const count=kind=>rows.filter(row=>row[kind].file).length
  const any=rows.filter(row=>row.body.file||row.cockpit.file).length
  const trim=rows.filter(row=>row.cockpit.label==='方向盘饰件').length
  const lines=[
    '# APEX 车型尺寸与资料来源','',
    `车库共有 **${rows.length}** 个配置。${any} 个配置有高清附加件，其中 ${count('body')} 个有车身件，${count('cockpit')} 个有座舱件。座舱件中有 ${trim} 个仅增强方向盘。`,'',
    '车长、名义车宽、静态车高和轴距均以毫米计。表中数值来自 '+link('车库配置','catalog.js')+' 加载 '+link('尺寸表','dimensions.js')+' 后的最终结果。车身宽度不含后视镜。','',
    '“有据”表示项目记录明确列出了对应尺寸，且按毫米取整后与车库一致。“估算”包括类别默认值、未找到逐项依据的设定，以及与参考年款有差异的数值。资料仅涉及造型、轮组或动力时，尺寸仍按估算标注。','',
    '## 车库目录','',
    '| 编号 | 品牌与车型 | 类别 | 长 × 宽 × 高 | 轴距 | 尺寸依据 | 主要资料与用途 | 高清车身 | 高清座舱 |',
    '| ---: | --- | --- | ---: | ---: | --- | --- | --- | --- |',
    ...rows.map(row=>row.line),''
  ]
  if(remarks.length)lines.push('## 车型注释','',...remarks,'')
  lines.push('## 建模与资产范围','',
    '- '+link('车身记录','docs/notes/body-notes.md')+'说明了曲面和附件的拟合方法。'+link('轮组配置','wheelFitment.js')+'还包含名义胎宽、轮胎直径与轮距设定。毫米单位仅用于换算，网格细节未经过实车测绘。',
    '- '+link('车漆光学','paint-optics.js')+'和'+link('表面沉积','paint-weathering.js')+'使用程序化材质。涂层厚度、粗糙度、雨滴和冲刷参数采用视觉估算。',
    '- '+link('911 GT3 RS 后肩与鸭尾','gt3-rs-coachwork.js')+'、'+link('分区尾灯','gt3-rs-lights.js')+'和'+link('992 座舱','cockpit-992-interior.js')+'依据项目中的装配位置拟合。内置座舱的仪表、门板和风口可与高清饰件叠加。',
    '- '+(hd.listed?'高清列按 '+link('高清清单','hd/manifest.json')+' 中的车型编号分别列出车身与座舱。':'未找到高清清单，未登记的本地文件单独标注。')+'统计只计入已登记且本地字节数匹配的主文件，同一车型的压缩版本不重复计数。',
    '- '+link('方向盘饰件','docs/notes/bpycar-grips.md')+'仅增加握套和旋钮等细节。'+link('992 GT3 RS 车身件','docs/notes/gt3-rs-body.md')+'沿用原有安装基准。高清附加件并不替换车辆的物理尺寸。无高清附加件的车型使用游戏内置模型。',
    '', '在项目根目录运行 `node tools/vehicle-provenance.cjs` 可重新生成目录。','')
  return lines.join('\n')
}

async function main(args){
  const stdout=args.length===1&&['-','--stdout'].includes(args[0])
  const target=stdout||!args.length?defaultFile:args.length===2&&args[0]==='--output'?args[1]:args.length===1?args[0]:''
  if(!target||path.extname(target).toLowerCase()!=='.md')throw Error('用法  node tools/vehicle-provenance.cjs [--stdout | --output 目录文件.md]')
  const file=path.resolve(target),text=await render(file)
  if(stdout)return process.stdout.write(text)
  fs.mkdirSync(path.dirname(file),{recursive:true})
  fs.writeFileSync(file,text,'utf8')
  console.log('已生成',file)
}

module.exports={render}
if(require.main===module)main(process.argv.slice(2)).catch(error=>{
  console.error(error.message)
  process.exitCode=1
})
