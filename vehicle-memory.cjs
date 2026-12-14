const {chromium}=require('playwright-core')
const {buildSync}=require('esbuild')
const assert=require('node:assert/strict')
const {resolve}=require('node:path')

function measure(id){
  const {cars,vehicle,dispose}=window.garageModels
  const car=cars[id],buffers=new Set()
  const rows=[]
  for(const low of [false,true]){
    const model=vehicle(car,car.color,low)
    const unique=new Set()
    function record(attribute){
      if(attribute)unique.add(attribute.array.buffer)
    }
    model.root.traverse(part=>{
      if(!part.geometry)return
      record(part.geometry.index)
      for(const attribute of Object.values(part.geometry.attributes))record(attribute)
      for(const attributes of Object.values(part.geometry.morphAttributes))for(const attribute of attributes)record(attribute)
      record(part.instanceMatrix)
      record(part.instanceColor)
    })
    let bytes=0,shared=0
    for(const buffer of unique){
      bytes+=buffer.byteLength
      if(buffers.has(buffer))shared+=buffer.byteLength
      buffers.add(buffer)
    }
    rows.push({id,name:car.name,low,triangles:model.triangles,bytes,shared})
    dispose(model.root)
  }
  return rows
}

async function report(){
  const directory=resolve(process.argv[2]||__dirname)
  const bundle=buildSync({stdin:{resolveDir:directory,contents:`export {cars} from './catalog.js';export {vehicle,dispose} from './models.js'`},bundle:true,globalName:'garageModels',write:false})
  const browser=await chromium.launch({channel:'msedge',headless:true})
  try{
    const page=await browser.newPage()
    await page.addScriptTag({content:bundle.outputFiles[0].text})
    const count=await page.evaluate(()=>window.garageModels.cars.length)
    const rows=[]
    for(let index=0;index<count;index++){
      const pair=await page.evaluate(measure,index)
      assert.ok(pair.every(row=>Number.isSafeInteger(row.bytes)&&row.bytes>0&&row.triangles>0))
      rows.push(...pair)
    }
    for(const low of [false,true]){
      const sorted=rows.filter(row=>row.low===low).sort((first,second)=>first.bytes-second.bytes)
      const total=sorted.reduce((sum,row)=>sum+row.bytes,0)
      console.log({count,low,total,min:sorted[0],median:sorted[Math.floor(count/2)],max:sorted.at(-1),porsche:sorted.find(row=>row.id===33),ferrari:sorted.find(row=>row.id===34)})
    }
    if(process.argv.includes('--all'))console.table(rows)
  }finally{await browser.close()}
}
report().catch(error=>{console.error(error);process.exitCode=1})
