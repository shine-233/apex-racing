const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {transformSync}=require('esbuild')
const source=readFileSync(join(__dirname,'runtime.ts'),'utf8')
const {code}=transformSync(source,{loader:'ts',format:'cjs',target:'node18'})
const runtime={exports:{}}
const elements={pack:{dataset:{}},hdStatus:{},hdRetry:{}}
const document={getElementById:id=>elements[id]}
const base={loaded:0,total:0,failed:0,bytes:0,totalBytes:0,deferred:0,codecs:[],fallbacks:0,catalogAction:null}
const progress=state=>({...base,state})
const retry=()=>{}
let notify,redraws=0
new Function('module','exports','require','document',code)(runtime,runtime.exports,name=>{
  if(name==='./hd-pack.ts')return {createHdPack(callback){
    notify=callback
    return {status:()=>progress('idle'),retry}
  }}
  if(name==='./adaptive-quality.ts'||name==='./sun-shadow.js')return {}
  throw Error('Unexpected import '+name)
},document)

runtime.exports.delivery(()=>redraws++).options()
const {pack,hdStatus,hdRetry}=elements
assert.equal(pack.textContent,'内置模型')
assert.equal(hdRetry.onclick,retry)
assert.equal(hdRetry.hidden,true)
notify({...progress('idle'),catalogAction:'refresh'})
assert.equal(hdRetry.hidden,false)
assert.equal(hdRetry.textContent,'刷新高清清单')
notify(progress('loading'))
assert.equal(pack.textContent,'HD　加载中')
assert.equal(hdRetry.hidden,true)
notify({...progress('loading'),loaded:1,total:3})
assert.equal(pack.textContent,'HD　1/3')
notify({...progress('partial'),loaded:1,total:3,failed:1,deferred:1,bytes:1048576,totalBytes:2097152,codecs:['Meshopt'],fallbacks:1,catalogAction:'retry'})
assert.equal(pack.textContent,'HD　1/3')
assert.equal(pack.dataset.loaded,'1')
assert.equal(pack.dataset.total,'3')
for(const text of ['已载入 1/3','1 项加载失败','1 项待车辆修复或回车库后应用','1.0 / 2.0 MB','Meshopt','1 项改用备用高清模型']){
  assert.ok(hdStatus.textContent.includes(text),text)
}
assert.equal(hdRetry.hidden,false)
assert.equal(hdRetry.textContent,'重试高清资源')
notify({...progress('partial'),total:1,deferred:1})
assert.equal(pack.textContent,'HD　0/1')
assert.equal(hdRetry.hidden,true)
assert.ok(!hdStatus.textContent.includes('加载失败'))
notify({...progress('ready'),loaded:3,total:3})
assert.equal(pack.textContent,'HD　3/3')
assert.equal(hdRetry.hidden,true)
notify({...progress('ready'),loaded:1,total:1,catalogAction:'refresh'})
assert.equal(hdRetry.hidden,false)
assert.equal(hdRetry.textContent,'刷新高清清单')
notify(progress('offline'))
assert.equal(pack.textContent,'离线版')
assert.equal(hdRetry.hidden,true)
assert.equal(redraws,8)
console.log('HD progress UI states passed')
