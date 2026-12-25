const {chromium}=require('playwright-core')
const previewPath=require('./qa/preview-path.cjs')
const {pathToFileURL}=require('url')
async function inspect(){
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader']})
 try{
 const page=await browser.newPage({viewport:{width:1366,height:768}})
 page.on('pageerror',error=>{console.error('error',error.stack.slice(0,700));process.exitCode=1})
 page.on('console',message=>{if(message.type()==='error')process.exitCode=1;if(message.type()!=='log')console.log(message.text().slice(0,600))})
 page.setDefaultTimeout(60000)
 await page.goto(pathToFileURL(process.env.APEX_FILE||'dist/APEX.html').href)
 const snap=async name=>{await page.waitForTimeout(850);await page.screenshot({path:previewPath(name),quality:92})}
 await page.locator('#loading').waitFor({state:'hidden'})
 const variant=['touring','gt3'].find(name=>process.argv.includes(name))
 if(variant){
   await page.click('#pickCar');await page.fill('#search',variant==='gt3'?'GT3 PDK':'GT3 Touring');await page.click('.choice');await snap(variant+'-garage')
   await page.click('#inspect');await snap(variant+'-front');await page.getByText('侧面',{exact:true}).click();await snap(variant+'-side')
   await page.getByText('尾部',{exact:true}).click();await snap(variant+'-rear')
   if(await page.isVisible('#wing'))throw Error('Unexpected DRS control')
   await page.click('#leave');await page.click('#go');await page.waitForSelector('#hud:not([hidden])');await snap(variant+'-road')
   await page.keyboard.press('c');await snap(variant+'-cockpit')
   return
 }
 await snap('showroom')
 if(process.argv.includes('mobile')){
 await page.setViewportSize({width:390,height:844});await snap('phone');await page.setViewportSize({width:1366,height:768})
 }
 await page.click('#inspect');await snap('gt3');await page.getByText('侧面',{exact:true}).click();await snap('side')
 await page.click('#wing');await snap('hinge');await page.click('[data-trim="1"]');await snap('drs');await page.click('[data-trim="-1"]');await page.waitForTimeout(700);await snap('airbrake')
 if(process.argv.includes('mobile')){
   await page.setViewportSize({width:390,height:844});await page.click('[data-trim="0"]');await snap('mobileWing');await page.setViewportSize({width:1366,height:768})
 }
 await page.click('#leave')
 await page.click('#go');await page.waitForSelector('#hud:not([hidden])');await snap('race')
 await page.keyboard.press('c');await snap('cockpit');await page.keyboard.press('t');await page.waitForSelector('#heat b')
 const pressures=await page.locator('#heat strong').allTextContents()
 if(pressures.length!==4||pressures.some(value=>!(Number(value)>0)))throw Error('Missing tyre pressure: '+pressures)
 await snap('pressure');await page.keyboard.press('t')
 for(let count=0;count<4;count++)await page.keyboard.press('c')
 await page.keyboard.down('w');await page.waitForFunction(()=>Number(document.querySelector('#velocity').textContent)>8);await page.keyboard.up('w');console.log('moving')
 await page.keyboard.press('Escape');await page.click('#back');await page.click('#next');await snap('italia')
 await page.click('#pickCar');await page.locator('.choice').nth(1).click();await snap('formula')
 await page.click('#inspect');await page.click('#wing');await page.click('[data-trim="1"]');await snap('formula-drs')
 if(await page.isVisible('[data-trim="-1"]'))throw Error('Unexpected airbrake control')
 await page.click('#leave')
 await page.click('#pickTrack');await page.locator('.choice').nth(4).click();await page.click('#mode');await page.click('#go');await page.waitForSelector('#hud:not([hidden])');await snap('china')
 await page.keyboard.press('c');await snap('cabin');await page.keyboard.press('r');await page.keyboard.press('Escape');await page.click('#back');await page.click('#control');await page.waitForTimeout(200);console.log(await page.innerText('#live'))
 await page.evaluate(()=>{
   window.simPad={id:'Test Pad',index:0,axes:[0.5,-1,0,0],buttons:Array.from({length:17},()=>({value:0}))}
   Object.defineProperty(navigator,'getGamepads',{value:()=>window.simPad?[window.simPad]:[]})
 })
 await page.waitForSelector('#deviceList option[value="0"]',{state:'attached'})
 await page.locator('[aria-label="油门"]').selectOption('f1');await page.evaluate(()=>window.simPad.axes[1]=0.5)
 await page.waitForFunction(()=>document.querySelector('#outthrottle').textContent==='75%');console.log('Remapped axis',await page.innerText('#outthrottle'))
 await page.click('#close');await page.click('#pickCar');await page.fill('#search','SU7');await page.click('.choice');await snap('sedan');await page.click('#go')
 await page.waitForSelector('#hud:not([hidden])')
 await page.evaluate(async()=>{
   const nextFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
   for(let frame=0;frame<6;frame++)await nextFrame()
   if(parseFloat(document.querySelector('#gas').style.width)!==0||Number(document.querySelector('#velocity').textContent)>1)throw Error('Throttle applied before release')
   window.simPad.axes[1]=-1
   await nextFrame();await nextFrame()
   window.simPad.axes[1]=0.5
 })
 await page.waitForFunction(()=>document.querySelector('#loading').hidden&&Number(document.querySelector('#velocity').textContent)>5)
 await page.evaluate(()=>window.simPad=null);await page.waitForSelector('dialog[open]');console.log(await page.innerText('#title'))
 }finally{await browser.close()}
}
inspect().catch(error=>{console.error(error);process.exitCode=1})
