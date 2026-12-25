// After build: node race-optics-check.cjs [--software] [--all|--isolate] [--webgpu|--webgl2]
// APEX_FILE, APEX_BROWSER, APEX_EXECUTABLE and APEX_OPTICS_OUT are optional.
const {chromium}=require('playwright-core')
const {pathToFileURL}=require('node:url')
const path=require('node:path')
const fs=require('node:fs')
const assert=require('node:assert/strict')
const opts=new Set(process.argv.slice(2))
const env=process.env
const backends=opts.has('--webgpu')?['webgpu']:opts.has('--webgl2')?['webgl2']:['webgl2','webgpu']
const out=env.APEX_OPTICS_OUT
const cases=[
  {mode:'drive',wet:false,aa:'fxaa',ao:'ssao'},
  {mode:'film',wet:true,aa:'taa',ao:'gtao'},
  {mode:'custom',wet:false,aa:'upscale',ao:'gtao'},
  {mode:'custom',wet:true,aa:'msaa',ao:'gtao',actual:'smaa'},
]
if(opts.has('--all'))cases.push(
  {mode:'film',wet:false,aa:'taa',ao:'gtao'},
  {mode:'drive',wet:true,aa:'fxaa',ao:'ssao'},
  {mode:'custom',wet:true,ssr:false,aa:'smaa',ao:'gtao'},
  {mode:'custom',wet:false,aa:'msaa',ao:'gtao'},
  {mode:'custom',wet:false,aa:'ssaa',ao:'gtao'},
  {mode:'custom',wet:false,aa:'off',ao:'gtao'},
  {mode:'off',wet:false,aa:'fxaa',ao:'off'}
)
if(opts.has('--isolate'))cases.length=0
if(opts.has('--all')||opts.has('--isolate'))cases.push(
  {mode:'custom',name:'temporal-only',wet:false,seed:'off',aa:'taa',ao:'off',values:{sharpen:0},effects:''},
  {mode:'custom',name:'motion-only',wet:false,seed:'off',aa:'off',ao:'off',values:{sharpen:0,blur:75},effects:'blur'},
  {mode:'custom',name:'focus',wet:false,seed:'off',aa:'off',ao:'off',values:{sharpen:0,focus:'75',defocus:50},effects:'defocus'},
  {mode:'custom',name:'reduced',wet:true,ssr:false,seed:'off',aa:'off',ao:'off',reduced:true,
    values:{sharpen:0,blur:50,fringe:50,rain:75,defocus:50,heat:50},effects:''},
  {mode:'custom',name:'rain',wet:true,ssr:false,seed:'off',aa:'off',ao:'off',values:{sharpen:0,rain:75},effects:'rain',cabinEffects:''}
)
async function sample(page,label){
  // Read the composited canvas screenshot, avoiding unreliable readPixels
  // on non-preserved WebGL framebuffers and WebGPU swap chain textures.
  const bytes=await page.locator('#render').screenshot({type:'png'})
  if(out)fs.writeFileSync(path.join(out,label+'.png'),bytes)
  const result=await page.evaluate(async b64=>{
    const image=new Image();image.src='data:image/png;base64,'+b64;await image.decode()
    const c=document.createElement('canvas');c.width=96;c.height=54
    const ctx=c.getContext('2d');ctx.drawImage(image,0,0,96,54)
    const pix=ctx.getImageData(10,12,76,23).data
    let sum=0,total=0,clipped=0
    for(let i=0;i<pix.length;i+=4){
      const y=.2126*pix[i]+.7152*pix[i+1]+.0722*pix[i+2]
      sum+=y;total+=y*y;if(y<2||y>253)clipped++
    }
    const n=pix.length/4,mean=sum/n
    return {mean:Math.round(mean),contrast:Math.round(Math.sqrt(Math.max(0,total/n-mean**2))),clipped:clipped/n}
  },bytes.toString('base64'))
  console.log(label,result)
  assert.ok(result.mean>4&&result.mean<250&&result.contrast>3&&result.clipped<.95,label+' is blank or clipped')
}
async function runCase(browser,backend,scenario){
  const {mode,wet,aa,ao,ssr=true,actual=aa,values={},seed='film',effects,cabinEffects=effects}=scenario
  const label=[backend,wet?(ssr?'wet':'wet-no-ssr'):'dry',mode,aa,scenario.name].filter(Boolean).join('-')
  const page=await browser.newPage({viewport:{width:800,height:500},reducedMotion:scenario.reduced?'reduce':'no-preference'})
  const issues=[]
  const issue=text=>{if(issues.length<10){issues.push(text);console.error(label,text.slice(0,2300))}}
  page.on('pageerror',err=>issue(err.stack||err.message))
  page.on('console',msg=>{
    if(msg.type()==='error'||/后处理不可用|WebGPU 初始化失败|GPUValidationError|validation error|invalid shader|error while parsing WGSL|GL_INVALID|context lost/i.test(msg.text()))issue(msg.text())
  })
  page.setDefaultTimeout(Number(env.APEX_TIMEOUT)||180000)
  try{
    await page.addInitScript(()=>{
      localStorage.setItem('apex6.settings',JSON.stringify({cam:0,quality:.8,adaptive:false,bodyShade:false,race:false,sound:false,reflections:true}))
      if(globalThis.GPUAdapter){
        const create=GPUAdapter.prototype.requestDevice
        GPUAdapter.prototype.requestDevice=async function(...args){
          const device=await create.apply(this,args)
          device.addEventListener('uncapturederror',e=>console.error('GPUValidationError',e.error.message))
          return device
        }
      }
    })
    const url=pathToFileURL(env.APEX_FILE||path.join(__dirname,'dist/APEX.html'))
    url.searchParams.set('renderer',backend)
    await page.goto(url.href,{waitUntil:'domcontentloaded'})
    await page.waitForSelector('#loading',{state:'hidden'})
    await page.click('#conditions')
    const canvas=page.locator('#render')
    assert.equal(await canvas.getAttribute('data-renderer'),backend,label+' changed renderer')
    await canvas.evaluate(el=>el.dataset.opticsMonitor='0')
    await page.locator('#toggles input').first().setChecked(wet)
    if(wet&&!ssr)await page.locator('#toggles input').nth(1).uncheck()
    await page.click('#raceOptics summary')
    const field=key=>page.locator('#raceOptics [data-optics-field="'+key+'"]')
    const preset=field('mode')
    if(mode==='off')await preset.selectOption('drive')
    await preset.selectOption(mode==='custom'?seed:mode)
    if(mode==='custom'){
      await preset.selectOption('custom')
      await field('aa').selectOption(aa)
      for(const [key,value] of Object.entries(values))await field(key).selectOption(String(value))
    }
    assert.equal(await preset.inputValue(),mode)
    assert.equal(await field('aa').inputValue(),aa)
    assert.equal(await field('ao').inputValue(),ao)
    await page.click('#ok')
    const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('apex6.settings')))
    assert.deepEqual([saved.raceOptics.mode,saved.raceOptics.aa,saved.wet],[mode,aa,wet])
    for(const [key,value] of Object.entries(values))assert.equal(saved.raceOptics[key],value)
    await page.click('#go')
    await page.waitForSelector('#hud:not([hidden]),dialog[open]')
    if(await page.locator('dialog[open]').count())throw Error(await page.locator('dialog[open]').first().innerText())
    async function view(which){
      const expectedAO=backend==='webgpu'&&actual==='msaa'?'off':ao
      const expected=mode==='off'?'off':[mode,actual,expectedAO,which,wet&&ssr?'wet-depth':'scene-depth'].join('/')
      const start=Number(await canvas.getAttribute('data-optics-monitor'))
      await page.waitForFunction(({start,expected})=>{
        const data=document.querySelector('#render').dataset
        return data.optics==='failed'||data.optics===expected&&(expected==='off'||Number(data.opticsMonitor)>=start+3)
      },{start,expected})
      assert.equal(await canvas.getAttribute('data-optics'),expected)
      assert.equal(await canvas.getAttribute('data-renderer'),backend)
      if(effects!==undefined)assert.equal(await canvas.getAttribute('data-optics-effects'),which==='cabin'?cabinEffects:effects)
      await sample(page,label+'-'+which)
      assert.equal(issues.length,0,label+' '+issues[0])
    }
    await view('road')
    await page.keyboard.press('c')
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('apex6.settings')).cam===1)
    await view('cabin')
    await page.keyboard.press('Escape');await page.click('#back')
    await page.click('#conditions');await page.click('#raceOptics summary')
    assert.equal(await preset.inputValue(),mode)
    for(const [key,value] of Object.entries(values))assert.equal(await field(key).inputValue(),String(value))
    await preset.selectOption(mode==='off'?'drive':'off')
    assert.equal(await field('ao').inputValue(),mode==='off'?'ssao':'off')
    await page.click('#ok')
    assert.equal(issues.length,0,label+' '+issues[0])
  }catch(error){
    const state=await page.locator('#render').evaluate(el=>({...el.dataset}),undefined,{timeout:1500}).catch(()=>null)
    console.error(label,state)
    if(out)await page.screenshot({path:path.join(out,label+'-failure.png'),timeout:5000}).catch(()=>{})
    throw error
  }finally{await page.close()}
}
async function check(){
  if(out)fs.mkdirSync(out,{recursive:true})
  const args=['--enable-unsafe-swiftshader','--enable-unsafe-webgpu']
  if(opts.has('--software'))args.push('--use-webgpu-adapter=swiftshader','--use-angle=swiftshader')
  const browser=await chromium.launch({headless:true,args,...(env.APEX_EXECUTABLE?{executablePath:env.APEX_EXECUTABLE}:{channel:env.APEX_BROWSER||'msedge'})})
  const failures=[]
  try{
    for(const backend of backends)for(const scenario of cases){
      try{await runCase(browser,backend,scenario)}catch(error){
        failures.push(error);console.error(error.message)
        if(!opts.has('--keep-going'))break
      }
    }
  }finally{await browser.close()}
  if(failures.length)throw new AggregateError(failures,'Race optics browser checks failed')
  console.log('Race optics passed',backends.length*cases.length,'cases')
}
check().catch(error=>{console.error(error);process.exitCode=1})

