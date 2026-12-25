// Build-time only. Sample the actual game surfaces in their designer's frame.
// No snapshots, measurements, or copies of the source mesh are needed at runtime.
import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import {readFile, mkdir, writeFile} from 'node:fs/promises'
import {dirname, resolve, join} from 'node:path'
import {fileURLToPath} from 'node:url'
const root=dirname(fileURLToPath(import.meta.url))
const dest=resolve(root,process.argv[2]||'bpycar-cache','7')
const captures=[
  ['grid(carbon,76,10,splitter)', 'splitter', '0',76,10],
  ['grid(carbon,26,36,seat)', 'seat', '0',52,72],
  ['grid(fabric,6,19,belt)', 'slot,belt', 'side',12,38],
  ['grid(glass,36,19,window)', 'window','side',72,38],
  ['grid(lens,34,17,light)', 'light,projectorBase:(u,v)=>light(u,v,.008)', 'side',68,34],
  ["sideDuct(tools,'prototype-vent-'", 'mouth:(u,v)=>mouth(u,v,0),rim:(u,v)=>mouth(u,v,1)', 'side',98,36],
  ['grid(stripe,42,9,arrow)', 'arrow', 'side',42,9],
  ['grid(inlet,27,12,extractor)', 'extractor', 'side',80,24],
  ['const tray=grid(carbon,37,28,diffuser)', 'diffuser', 'side',74,56],
  ["lampHousing(tools,'prototype-tail'", 'lamp', 'side',120,12],
  ['grid(id===7||id===10?carbon:paint,58,12,fin)', 'fin', 'side',58,24],
  ['grid(grate,48,15,shield)', 'shield,exhaust:()=>port', 'side',96,15],
  ['roundGrid(grid,paint,56,26,profile)', 'scoop:profile,duct:(u,v)=>port(u,v)', '0',112,26],
  ["wingEndplate(tools,'prototype'", 'plate', 'side',32,24],
  ["if(!low)wingLettering(tools,pearl,", 'aerofoil','0',102,34],
  ['const shoulder=grid(paint,208,44,(along,ratio)=>crown', 'crown:(u,v)=>crown(side,mix(front,rear,u),v)', 'side',416,88],
]
const entry = [
  "import {vehicle} from './models.js'", "import {cars} from './catalog.js'",
  'globalThis.collectP963=()=>{',
  'const car=cars[7],samples={},data=[]',
  'globalThis.captureP963=(fields,side,nx,ny)=>{',
  'for(const [name,fn] of Object.entries(fields)){',
  'const key=name+side',
  'if(samples[key])throw Error("Multiple surfaces for "+key)',
  'samples[key]={nx,ny,offset:data.length*4}',
  'for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++)data.push(...fn(i/nx,j/ny))',
  '}}',
  'const model=vehicle(car,car.color,false)',
  'const {fixed,forward,rear}=model.body.userData.bonnet',
  'const {id,name,width,height,base,length,wheels}=car',
  'return {spec:{id,stations:[],samples,car:{name,width,height,base,length,wheels},fit:{fixedEnd:fixed,frontScale:forward,rearScale:rear}},data}',
  '}'
].join('\n')
const compiled=await build({stdin:{contents:entry,resolveDir:root,loader:'js'},format:'iife',bundle:true,write:false,
  target:'es2022',platform:'browser',plugins:[{name:'p963-authoring',setup(builder){
    builder.onLoad({filter:/prototypes\.js$/},async args=>{
      let contents=await readFile(args.path,'utf8')
      for(const [needle,fields,side,nx,ny] of captures){
        const offset=contents.indexOf(needle)
        // Inserting inside an assignment would replace the builder's return value.
        const prefix=contents.slice(contents.lastIndexOf('\n',offset)+1,offset)
        if(offset<0||offset!==contents.lastIndexOf(needle)||prefix.trim())throw Error('Ambiguous authoring anchor '+needle)
        const capture='globalThis.captureP963({'+fields+'},'+side+','+nx+','+ny+');'
        contents=contents.slice(0,offset)+capture+contents.slice(offset)
      }
      return {contents,loader:'js'}
    })
  }}]})
const browser=await chromium.launch({channel:process.env.APEX_BROWSER||'msedge',headless:true})
try {
  const page=await browser.newPage()
  await page.addScriptTag({content:compiled.outputFiles[0].text})
  const {spec,data}=await page.evaluate(()=>globalThis.collectP963())
  await mkdir(dest,{recursive:true})
  await writeFile(join(dest,'assembly.json'),JSON.stringify(spec))
  await writeFile(join(dest,'geometry.bin'),Buffer.from(new Float32Array(data).buffer))
} finally {await browser.close()}
