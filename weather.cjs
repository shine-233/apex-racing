const {chromium}=require('playwright-core')
const previewPath=require('./qa/preview-path.cjs')
const {pathToFileURL}=require('url')
const assert=require('node:assert/strict')
async function check(){
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1366,height:768}})
  const errors=[]
  page.on('pageerror',error=>{errors.push(error);console.error(error)})
  page.on('console',message=>{if(message.type()==='error'){errors.push(message.text());console.log(message.text().slice(0,1200))}})
  page.setDefaultTimeout(75000)
  await page.goto(pathToFileURL(process.env.APEX_FILE||'dist/APEX.html').href)
  const snap=async name=>{await page.waitForTimeout(1500);await page.screenshot({path:previewPath(name),quality:94})}
  await page.click('#conditions');await page.locator('#toggles input').first().check();await page.click('#ok')
  const drive=async()=>{
   await page.click('#go');await page.waitForSelector('#hud:not([hidden]),dialog[open]')
   if(await page.locator('dialog').isVisible())throw Error(errors.join('\n')||await page.innerText('#title'))
  }
  await drive();await snap('rain')
  await page.keyboard.press('c');await snap('rainCabin')
  for(let count=0;count<4;count++)await page.keyboard.press('c')
  await page.keyboard.down('w');await page.waitForFunction(()=>Number(document.getElementById('velocity').textContent)>85)
  await page.keyboard.down('d');await page.waitForFunction(()=>document.getElementById('damage').textContent.length>0)
  await page.keyboard.up('d');await page.keyboard.up('w');await snap('crash')
  await page.keyboard.press('r');await snap('afterReset');const notice=await page.innerText('#damage')
  console.log('after reset',notice);assert.ok(notice.length)
  await page.keyboard.press('Escape');await page.click('#snapshot');await snap('bodyDamage')
  const saved=page.waitForEvent('download');await page.click('#photoSave');assert.match((await saved).suggestedFilename(),/\.png$/)
  await page.click('#photoExit');await page.click('#back');await snap('restored')
  await page.click('#conditions');await page.locator('#toggles input').nth(1).uncheck();await page.click('#ok')
  await drive();await snap('noSSR');assert.equal(await page.innerText('#damage'),'')
  assert.equal(errors.length,0);console.log('wet driving, damage and restart passed')
 }finally{await browser.close()}
}
check().catch(error=>{console.error(error);process.exitCode=1})
