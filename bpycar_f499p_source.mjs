// Sample the original prototype surface functions prior to the runtime mesh merge.
import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import {readFile, mkdir, writeFile} from 'node:fs/promises'
import {resolve, join, dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
const root=dirname(fileURLToPath(import.meta.url)),out=resolve(process.argv[2]||'bpycar-cache','6')
const samples=[
  ['grid(carbon,26,36,seat)','seat,buckle:()=>buckle',false],
  ['grid(cloth,27,11,cradle)','cradle',false],
  ['grid(fabric,6,19,belt)','slot,belt'],
  ["sideDuct(tools,'prototype-vent-'",'air:(u,v)=>mouth(u,v,0)'],
  ['grid(inlet,18,9,fog)','fog,light'],
  ['const tray=grid(carbon,37,28,diffuser)','diffuser'],
  ["lampHousing(tools,'prototype-tail'",'lamp'],
  ['grid(id===7||id===10?carbon:paint,58,12,fin)','fin'],
  ['grid(grate,48,15,shield)','shield,port:()=>port'],
  ["wingEndplate(tools,'prototype'",'plate']
]
const compiled=await build({stdin:{resolveDir:root,loader:'js',contents:
  "import {vehicle} from './models.js';import {cars} from './catalog.js';" +
  "globalThis.produce=()=>{const car=cars[6],data=[],samples={};"+
  "globalThis.take499=(fields,side=0)=>{for(const [name,f] of Object.entries(fields)){"+
  "const pt=name==='port'||name==='buckle',nx=pt?1:name==='shield'?96:56,ny=pt?1:name==='shield'?10:40;"+
  "samples[name+side]={nx,ny,offset:data.length*4};"+
  "for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++)data.push(...f(i/nx,j/ny))}};"+
  "const model=vehicle(car,car.color,false),{fixed,forward,rear}=model.body.userData.bonnet;"+
  "return {spec:{id:6,stations:[],samples,car:{width:car.width,height:car.height},fit:{fixedEnd:fixed,frontScale:forward,rearScale:rear}},data}}"},
  format:'iife',bundle:true,write:false,target:'es2022',platform:'browser',plugins:[{
    name:'prototype-authoring',setup(builder){builder.onLoad({filter:/prototypes\.js$/},async args=>{
      let contents=await readFile(args.path,'utf8')
      for(const [token,fields,both=true] of samples){
        if(!contents.includes(token))throw Error('Prototype authoring point moved '+token)
        contents=contents.replace(token,'globalThis.take499({'+fields+'}'+(both?',side':'')+');'+token)
      }
      return {contents,loader:'js'}
    })}
  }]})
const browser=await chromium.launch({channel:process.env.APEX_BROWSER||'msedge',headless:true})
try {
  const page=await browser.newPage()
  await page.addScriptTag({content:compiled.outputFiles[0].text})
  const {spec,data}=await page.evaluate(()=>globalThis.produce())
  await mkdir(out,{recursive:true})
  await writeFile(join(out,'assembly.json'),JSON.stringify(spec))
  await writeFile(join(out,'geometry.bin'),Buffer.from(new Float32Array(data).buffer))
} finally { await browser.close() }

