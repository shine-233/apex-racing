const {chromium}=require('playwright-core')
const {pathToFileURL}=require('node:url')
const {join}=require('node:path')
const {readFile}=require('node:fs/promises')
const assert=require('node:assert/strict')

const viewport={width:640,height:380}

async function check(){
  const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader']})
  try{
    const page=await browser.newPage({viewport,acceptDownloads:true})
    page.setDefaultTimeout(90000)
    const errors=[]
    function report(error){errors.push(error);console.error(error)}
    page.on('pageerror',error=>report(error.stack||error.message))
    page.on('crash',()=>report('Browser page crashed'))
    page.on('console',message=>{
      if(message.type()==='error'||/GL_INVALID_|INVALID_FRAMEBUFFER|Shader Error|VALIDATE_STATUS false|context lost|无法初始化赛车音频/i.test(message.text()))report(message.text().slice(0,1800))
    })
    await page.addInitScript(()=>{
      const prototype=WebGL2RenderingContext.prototype,shaderSource=prototype.shaderSource
      prototype.shaderSource=function(shader,source){
        if(/#define\s+VEHICLE_COUNT\s+6\b/.test(source)&&source.includes('missingReflection('))window.sixCarShader=true
        return shaderSource.call(this,shader,source)
      }
      const connect=AudioNode.prototype.connect
      AudioNode.prototype.connect=function(...args){
        if(this instanceof GainNode&&args[0]===this.context.destination)window.masterGain=this.gain
        return connect.apply(this,args)
      }
      document.addEventListener('webglcontextlost',()=>console.error('WebGL context lost'),true)
    })
    await page.goto(pathToFileURL(process.env.APEX_FILE||join(__dirname,'dist','APEX.html')).href)
    await page.locator('#loading').waitFor({state:'hidden'})
    await page.click('#mode')
    assert.match(await page.innerText('#mode b'),/三圈竞速/)
    await page.click('#conditions')
    for(const label of ['潮湿路面','湿地反射','发动机与轮胎声音'])await page.locator('#toggles label').filter({hasText:label}).locator('input').check()
    await page.selectOption('#pixels','2')
    await page.click('#ok')
    const start=async()=>{
      await page.click('#go')
      await page.waitForSelector('#hud:not([hidden]),dialog[open]')
      if(await page.locator('dialog').isVisible())throw Error(errors.join('\n')||await page.innerText('#title'))
      assert.match(await page.textContent('#lap'),/P[1-6]\s*\/\s*6\s+1\/3/)
      assert.match(await page.textContent('#revs'),/湿地/)
      assert.ok(await page.evaluate(()=>window.sixCarShader),'Six-car reflection shader missing')
      assert.equal(errors.length,0)
    }
    const accelerate=async()=>{
      await page.keyboard.down('w')
      try{
        await page.waitForFunction(()=>Number(document.querySelector('#velocity').textContent)>4&&window.masterGain?.value>.1)
      }finally{await page.keyboard.up('w')}
    }
    await start()
    await accelerate()
    console.log('Six cars, wet reflections and engine sound active')
    await page.keyboard.press('c')
    await page.waitForSelector('#hud .speed[hidden]',{state:'attached'})
    await page.keyboard.press('p')
    await page.click('#snapshot')
    await page.locator('#photo').waitFor()
    await page.mouse.move(280,140);await page.mouse.down();await page.mouse.move(352,164);await page.mouse.up()
    const saved=page.waitForEvent('download')
    await page.click('#photoSave')
    const download=await saved
    assert.match(download.suggestedFilename(),/^APEX-.*\.png$/)
    const png=await readFile(await download.path())
    assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a')
    assert.equal(png.readUInt32BE(16),viewport.width*2)
    assert.equal(png.readUInt32BE(20),viewport.height*2)
    await page.click('#photoExit')
    await page.click('#volume')
    assert.equal(await page.innerText('#volume'),'开启声音')
    await page.click('#resume')
    await page.waitForFunction(()=>window.masterGain.value<.01)
    const timer=await page.textContent('#timer')
    await page.waitForFunction(previous=>document.querySelector('#timer').textContent!==previous,timer)
    assert.ok(await page.evaluate(()=>window.masterGain.value<.01),'Audio resumed while muted')
    await page.keyboard.press('p')
    await page.click('#volume')
    assert.equal(await page.innerText('#volume'),'关闭声音')
    await page.click('#resume')
    await page.waitForFunction(()=>window.masterGain.value>.1)
    await page.keyboard.press('p')
    await page.click('#back')
    console.log('Cockpit, full-resolution photo and mute cycle passed')
    await page.click('#pickCar')
    await page.fill('#search','Nevera')
    await page.locator('#list button').filter({hasText:'Rimac Nevera'}).click()
    assert.equal(await page.textContent('#model'),'Nevera')
    await start()
    await accelerate()
    assert.equal(await page.textContent('#gear'),'D')
    assert.match(await page.textContent('#energy'),/EV\s+\d+%.*\d+ kW/)
    await page.keyboard.press('p')
    await page.click('#back')
    await page.locator('#garage').waitFor()
    assert.equal(errors.length,0)
    console.log('Wet race restart with Rimac Nevera passed')
  }finally{await browser.close()}
}
check().catch(error=>{console.error(error);process.exitCode=1})
