const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {chromium}=require('playwright-core')

async function pixels(page){
  return page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>{
    const probe=document.createElement('canvas')
    probe.width=128;probe.height=72
    const context=probe.getContext('2d')
    context.drawImage(document.querySelector('#render'),0,0,128,72)
    const buffer=context.getImageData(0,0,128,72).data
    resolve(Array.from({length:128*72},(_,index)=>buffer[index*4+1]))
  })))
}

async function drive(browser,mobile){
  const viewport=mobile?{width:844,height:390}:{width:1280,height:720}
  const page=await browser.newPage({viewport,hasTouch:mobile,isMobile:mobile,offline:true,serviceWorkers:'block'})
  const errors=[],requests=[],url=pathToFileURL(process.argv[2]||'dist/APEX.html').href
  page.setDefaultTimeout(60000)
  page.on('pageerror',error=>errors.push(error.message))
  page.on('request',request=>requests.push(request.url()))
  try{
    await page.goto(url)
    await page.locator('#loading').waitFor({state:'hidden'})
    await page.locator('#go').click()
    await page.locator('#hud').waitFor()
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
    for(const frame of [parked,moving])assert.ok(Math.max(...frame)-Math.min(...frame)>70)
    assert.ok(changed>.06,`Insufficient movement ${changed}`)
    await page.waitForFunction(()=>parseFloat(document.querySelector('#gas').style.width)===0)
    if(mobile){
      const cluster=await page.locator('#hud .speed').boundingBox()
      const pedals=await page.locator('[data-key="KeyW"]').boundingBox()
      assert.ok(cluster.x>=viewport.width*.59,'Leave the chase camera view clear of instruments')
      assert.ok(cluster.y+cluster.height<=pedals.y,'Keep the instrument panel above the pedals')
    }
    await page.screenshot({path:`drive-${mobile?'touch':'desktop'}.jpg`,quality:94})
    assert.deepEqual(requests,[url]);assert.deepEqual(errors,[])
    console.log({viewport,changed,kmh:await page.textContent('#velocity'),requests:requests.length})
  }finally{await page.close()}
}

async function run(){
  const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader']})
  try{for(const mobile of [false,true])await drive(browser,mobile)}finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
