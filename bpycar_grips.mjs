// Authoring-only. Pass an output directory, optionally followed by vehicle IDs.
// Instrument the actual cockpit in an isolated page. No runtime imports or
// extra data are added to the driving build.
import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import {readFile, mkdir} from 'node:fs/promises'
import {dirname, join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {existsSync} from 'node:fs'
import {spawnSync} from 'node:child_process'

const root=dirname(fileURLToPath(import.meta.url))
export const supported=[1,4,8,9,10,15,16,17,18,19,20,21,22]

export async function sampleTrims(ids){
  const hooks=[
    ['const enamel=basic(tint),controlColors=', 'const trims=globalThis.trims={id:car.id,tint,grips:[],buttons:[],dials:[]};'],
    ['handle.setIndex(indices)', 'trims.grips.push({side,vertices:Array.from(position.array)});'],
    ['add(wheel,buttonSeat,black,across,rise,0)', 'trims.buttons.push([across,rise,side]);'],
    ['add(wheel,dialSeat,anodized,east,up,0)', 'trims.dials.push([east,up]);']
  ]
  const compiled=await build({bundle:true,write:false,format:'iife',target:'es2022',platform:'browser',
    stdin:{resolveDir:root,contents:
      "import {cars} from './catalog.js';import {cockpit} from './cockpit.js';"+
      'globalThis.sample=id=>{globalThis.trims=null;const wheel=cockpit(cars[id]).root.getObjectByName("steering-wheel");'+
      'return {...globalThis.trims,scale:wheel.scale.x}}'},
    plugins:[{name:'racing-wheel-fit',setup(builder){
      builder.onLoad({filter:/[\\/]cockpit[.]js$/},async ({path})=>{
        let contents=await readFile(path,'utf8')
        for(const [anchor,injection] of hooks){
          if(contents.split(anchor).length!==2)throw Error('Check steering geometry at '+anchor)
          contents=contents.replace(anchor,injection+anchor)
        }
        return {contents,loader:'js'}
      })
    }}]})
  const browser=await chromium.launch({headless:true,
    ...(process.env.APEX_BROWSER?{executablePath:process.env.APEX_BROWSER}:{channel:'msedge'})})
  const samples=[]
  try{
    const script=compiled.outputFiles[0].text
    for(const id of ids){
      const page=await browser.newPage()
      try{
        await page.addScriptTag({content:script})
        const row=await page.evaluate(id=>globalThis.sample(id),id)
        if(row.id!==id||row.grips.length!==2||!row.grips.every(g=>g.vertices.length===37*15*3)||
            ![6,8].includes(row.buttons.length)||row.dials.length<2||row.dials.length>4||!row.scale)throw Error('Unexpected controls '+id)
        samples.push(row)
      }finally{await page.close()}
    }
  }finally{await browser.close()}
  return samples
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const ids=process.argv.length>3?[...new Set(process.argv.slice(3).map(Number))]:supported
  if (!process.argv[2] || ids.some(id=>!supported.includes(id))) throw Error('Expected output directory and optionally racing-wheel IDs '+supported)
  const directory=resolve(process.argv[2])
  await mkdir(directory,{recursive:true})
  const samples=await sampleTrims(ids)
  const local=join(root,'tools','blender','.py311','python.exe')
  const python=process.env.APEX_BPY_PYTHON||(existsSync(local)?local:'python')
  const result=spawnSync(python,['-B',join(root,'bpycar_grips.py'),directory],{
    cwd:root,input:JSON.stringify(samples),stdio:['pipe','inherit','inherit'],windowsHide:true})
  if(result.error)throw result.error
  if(result.status!==0)throw Error('Blender trim export exited '+result.status)
}
