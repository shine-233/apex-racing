// node native-warmup-check.mjs [--gpu [--fallback]]. Set APEX_FILE for a custom offline build.
import assert from 'node:assert/strict'
import {Group,Mesh,Scene,PerspectiveCamera,RenderTarget,HalfFloatType} from 'three'
import {radianceFormat,rgbRadiance} from './native-radiance.js'
globalThis.self??=globalThis
const {compileWorld,warmLinearView}=await import('./shader-warmup.js')
const scene=new Scene(),camera=new PerspectiveCamera(),player=new Group(),opponent=new Group()
const body=new Group(),door=new Mesh(),rivalDoor=new Mesh()
body.add(door);player.add(body);opponent.add(rivalDoor);scene.add(player,opponent)
const extra=new Group(),dent=new Mesh(),crack=new Mesh(),rivalDent=new Mesh(),wall=new Mesh(),hidden=new Mesh()
dent.damageSource=crack.damageSource=hidden.damageSource=door
hidden.visible=false;rivalDent.damageSource=rivalDoor
extra.add(dent,crack,rivalDent,wall,hidden)
const defaults={player,extra,hdr:{samples:4}}
function verify(show){
  assert.equal(player.visible,show)
  assert.equal(dent.visible,show);assert.equal(crack.visible,show)
  assert.equal(hidden.visible,false)
  assert.ok(wall.visible&&opponent.visible&&rivalDent.visible)
}
const renderer={isWebGPURenderer:true,shadowMap:{enabled:true},compileWorld(world,eye,options){
  assert.equal(world,scene);assert.equal(eye,camera);assert.equal(options.player,player)
  assert.ok(options.screen&&options.damage)
  verify(true)
  warmLinearView({...options,...defaults},rear=>{assert.ok(rear);verify(false)})
  verify(true)
}}
compileWorld(renderer,scene,camera,true,null,true,player)
assert.ok(door.frustumCulled)
for(const opts of [{hdr:null},{hdr:{samples:0}},{mirror:{}},{player:null},{optics:'film'},{optics:'custom'}]){
  warmLinearView({...defaults,...opts},rear=>{assert.equal(rear,false);verify(true)})
}
assert.throws(()=>warmLinearView({...defaults,optics:'off'},()=>{verify(false);throw Error('build failed')}),/build failed/)
verify(true)
player.visible=false
assert.equal(warmLinearView({...defaults,extra:null},()=>player.visible),false)
assert.equal(player.visible,false)
const features=new Set(['rg11b10ufloat-renderable']),gpu={backend:{device:{features}}}
const target=new RenderTarget(24,12,{type:HalfFloatType,internalFormat:radianceFormat(gpu)})
target.setSize(60,30)
assert.equal(target.texture.internalFormat,'rg11b10ufloat')
features.clear()
assert.equal(rgbRadiance(gpu,target),target)
assert.equal(target.texture.internalFormat,null)
assert.equal(target.texture.type,HalfFloatType)
target.dispose()
console.log('Rear-view warmup excludes only player layouts and restores visibility on success and failure.')

// --gpu runs against a built offline page. Count the real attachments and
// pipeline descriptors without timing thresholds or framebuffer readback.
if(process.argv.includes('--gpu')){
  const {chromium}=await import('playwright-core')
  const {pathToFileURL}=await import('node:url')
  const env=process.env
  const browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader'],
    ...(env.APEX_EXECUTABLE?{executablePath:env.APEX_EXECUTABLE}:{channel:env.APEX_BROWSER||'msedge'})})
  try{
    const page=await browser.newPage({viewport:{width:1280,height:720},offline:true})
    page.setDefaultTimeout(Number(env.APEX_TIMEOUT)||120000)
    const errors=[]
    page.on('pageerror',error=>errors.push(String(error)))
    page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())})
    await page.addInitScript(fallback=>{
      localStorage.setItem('apex6.settings',JSON.stringify({cam:0,quality:2,sound:false,spotterAudio:false}))
      const stats=window.captureStats={active:false,errors:[],async:0,sync:0,linear:{},targets:[]}
      const request=GPUAdapter.prototype.requestDevice
      GPUAdapter.prototype.requestDevice=async function(options={}){
        // Texture format tiers also grant RG11B10 renderability implicitly.
        if(fallback)options={...options,requiredFeatures:[...(options.requiredFeatures??[])].filter(f=>
          f!=='rg11b10ufloat-renderable'&&!f.startsWith('texture-formats-tier'))}
        const device=await request.call(this,options)
        device.addEventListener('uncapturederror',e=>stats.errors.push(e.error.message))
        return device
      }
      const api=GPUDevice.prototype,texture=api.createTexture
      api.createTexture=function(options){
        const {size,format,usage}=options
        if(stats.active&&(usage&GPUTextureUsage.RENDER_ATTACHMENT)&&['rg11b10ufloat','rgba16float'].includes(format)){
          const w=size.width??size[0],h=size.height??size[1],layers=size.depthOrArrayLayers??size[2]??1
          if(layers===6||w>3*h&&h>64)stats.targets.push({w,h,layers,format})
        }
        return texture.call(this,options)
      }
      for(const key of ['createRenderPipeline','createRenderPipelineAsync']){
        const create=api[key]
        api[key]=function(d){
          if(stats.active){
            const mode=key.endsWith('Async')?'async':'sync'
            stats[mode]++
            if((d.multisample?.count??1)===1&&d.depthStencil?.format==='depth24plus'){
              const tag=d.fragment.targets[0].format+'/'+mode
              stats.linear[tag]=(stats.linear[tag]??0)+1
            }
          }
          return create.call(this,d)
        }
      }
    },process.argv.includes('--fallback'))
    const url=env.APEX_FILE?pathToFileURL(env.APEX_FILE):new URL('./dist/APEX.html',import.meta.url)
    url.searchParams.set('renderer','webgpu')
    await page.goto(url.href)
    await page.locator('#loading').waitFor({state:'hidden'})
    assert.equal(await page.locator('#render').getAttribute('data-renderer'),'webgpu')
    await page.evaluate(()=>{window.captureStats.active=true})
    const start=Date.now()
    await page.click('#go')
    await page.waitForFunction(()=>document.querySelector('dialog[open]')||document.querySelector('#loading').hidden&&!document.querySelector('#hud').hidden)
    const elapsed=Date.now()-start
    const stats=await page.evaluate(()=>{window.captureStats.active=false;return window.captureStats})
    console.log(JSON.stringify({elapsed,...stats}))
    assert.deepEqual(errors.concat(stats.errors,await page.locator('dialog[open]').allTextContents()),[])
    const probe=stats.targets.find(t=>t.layers===6),rear=stats.targets.find(t=>t.layers===1)
    assert.ok(probe&&rear)
    assert.equal(probe.format,rear.format)
    assert.ok(stats.linear[probe.format+'/async']>0)
    if(process.argv.includes('--fallback'))assert.equal(probe.format,'rgba16float')
    await page.keyboard.press('c')
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('apex6.settings')).cam===1)
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
    assert.deepEqual(errors.concat(await page.evaluate(()=>window.captureStats.errors),await page.locator('dialog[open]').allTextContents()),[])
  }finally{await browser.close()}
}
