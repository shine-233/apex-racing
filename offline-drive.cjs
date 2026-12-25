const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const {chromium}=require('playwright-core')

async function pixels(page){
  // A presentable WebGPU texture expires at the end of the frame. Sampling
  // the canvas in an arbitrary animation callback can read a cleared buffer.
  // Read what was actually presented, excluding the HUD at the edges.
  const {width,height}=page.viewportSize()
  const frame=await page.screenshot({type:'png',scale:'css',clip:{x:Math.round(width*.22),y:Math.round(height*.19),width:Math.round(width*.56),height:Math.round(height*.55)}})
  return page.evaluate(async data=>{
    const image=await createImageBitmap(new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],{type:'image/png'}))
    const probe=document.createElement('canvas')
    probe.width=128;probe.height=72
    const context=probe.getContext('2d')
    context.drawImage(image,0,0,128,72)
    image.close()
    const buffer=context.getImageData(0,0,128,72).data
    return Array.from({length:128*72},(_,index)=>buffer[index*4+1])
  },frame.toString('base64'))
}

async function drive(browser,mobile){
  const viewport=mobile?{width:844,height:390}:{width:1280,height:720}
  const page=await browser.newPage({viewport,hasTouch:mobile,isMobile:mobile,offline:true,serviceWorkers:'block'})
  const errors=[],requests=[],file=pathToFileURL(process.argv[2]||'dist-offline/APEX.html')
  // Test direct launch first and pin compatibility mode for the second run.
  if(mobile)file.searchParams.set('renderer','webgl2')
  const url=file.href
  page.setDefaultTimeout(120000)
  page.on('pageerror',error=>errors.push(error.message))
  page.on('request',request=>requests.push(request.url()))
  const workers=[]
  page.on('worker',worker=>workers.push(worker.url()))
  try{
    await page.goto(url)
    assert.equal(page.url(),url)
    assert.match(await page.title(),/APEX/)
    await page.locator('#loading').waitFor({state:'hidden'})
    assert.ok((await page.locator('#model').innerText()).trim())
    assert.equal(await page.locator('#pack').getAttribute('data-state'),'offline')
    const backend=await page.locator('#render').getAttribute('data-renderer')
    if(mobile)assert.equal(backend,'webgl2')
    else assert.ok(['webgl2','webgpu'].includes(backend))
    await page.locator('#go').click()
    await page.locator('#hud').waitFor()
    await page.locator('#loading').waitFor({state:'hidden'})
    assert.equal(await page.locator('#graphics[open],vite-error-overlay,nextjs-portal').count(),0)
    const parked=await pixels(page)
    let touch
    if(mobile){
      const pedal=await page.locator('[data-key="KeyW"]').boundingBox()
      touch=await page.context().newCDPSession(page)
      await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:pedal.x+pedal.width/2,y:pedal.y+pedal.height/2}]})
    }else await page.keyboard.down('w')
    await page.waitForFunction(()=>Number(document.querySelector('#velocity').textContent)>50)
    const moving=await pixels(page)
    if(touch)await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    else await page.keyboard.up('w')
    const changed=moving.filter((value,index)=>Math.abs(parked[index]-value)>10).length/moving.length
    for(const frame of [parked,moving])assert.ok(Math.max(...frame)-Math.min(...frame)>70,'Low road contrast '+Math.min(...frame)+'..'+Math.max(...frame)+' on '+backend)
    assert.ok(changed>.06,`Insufficient movement ${changed}`)
    await page.waitForFunction(()=>parseFloat(document.querySelector('#gas').style.width)===0)
    if(mobile){
      const cluster=await page.locator('#hud .speed').boundingBox()
      const pedals=await page.locator('[data-key="KeyW"]').boundingBox()
      assert.ok(cluster.x>=viewport.width*.59,'Leave the chase camera view clear of instruments')
      assert.ok(cluster.y+cluster.height<=pedals.y,'Keep the instrument panel above the pedals')
    }
    if(process.env.APEX_PREVIEW_DIR){
      const directory=path.resolve(process.env.APEX_PREVIEW_DIR)
      fs.mkdirSync(directory,{recursive:true})
      for(const quality of [76,52,32]){
        const image=await page.screenshot({type:'jpeg',quality,scale:'css'})
        if(image.length>512*1024)continue
        fs.writeFileSync(path.join(directory,mobile?'drive-touch.jpg':'drive-desktop.jpg'),image)
        break
      }
    }
    // Optional prewarming and ray tracing can spawn additional local workers.
    assert.ok(workers.length>0)
    for(const worker of workers)assert.equal(new URL(worker).protocol,'blob:')
    assert.deepEqual(requests.filter(request=>!request.startsWith('blob:')),[url])
    assert.deepEqual(errors,[])
    console.log({viewport,backend,changed,kmh:await page.textContent('#velocity'),workers:workers.length,externalRequests:0})
  }catch(error){
    console.error({errors,loading:await page.locator('#loading').textContent({timeout:1500}).catch(()=>null),requests:requests.slice(0,10).map(x=>x.slice(0,140))})
    throw error
  }finally{await page.close()}
}

async function run(){
  const browser=await chromium.launch({channel:process.env.APEX_BROWSER||'msedge',headless:true,args:['--enable-unsafe-swiftshader']})
  try{for(const mobile of [false,true])await drive(browser,mobile)}finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
