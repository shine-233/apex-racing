const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {once}=require('node:events'),{chromium}=require('playwright-core'),{serve}=require('./hd-serve.cjs')
async function verify(){
 const server=serve(path.resolve('dist'),0); await once(server,'listening'); let browser
 try{
  browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader']})
  const page=await browser.newPage({viewport:{width:800,height:480}}),errors=[],assets=[]
  page.setDefaultTimeout(150000)
  page.on('pageerror',err=>{console.log('pageerror',err.message);errors.push(err.message)})
  page.on('response',r=>{if(r.url().includes('/hd/'))assets.push([r.url().split('/').pop(),r.status()])})
  await page.addInitScript(()=>{
   localStorage.setItem('apex6.settings',JSON.stringify({quality:.8,sound:false,reflections:false,adaptive:false,race:false,cam:0,assist:true,stability:true}))
   localStorage.setItem('apex6.car','33');localStorage.setItem('apex6.track',JSON.stringify('US8'))
   const pad={id:'QA Standard Gamepad',index:0,connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))}
   let vehicle,drive=false,peak=0,offset=0,frames=0,axis=0
   // Observe the player object passed to the built-in lap coach. Never write to simulation state.
   const get=WeakMap.prototype.get
   WeakMap.prototype.get=function(key){if(!vehicle&&key?.path?.track?.id==='US8'&&typeof key.tick==='function'&&key.car?.id===33)vehicle=key;return get.call(this,key)}
   window.startDriver=()=>{drive=true}
   window.reportDrive=()=>({frames,peak,offset,axis,progress:vehicle?.progress,lap:vehicle?.lap,speed:vehicle?.speed,last:vehicle?.last,valid:vehicle?.lastValid,clock:vehicle?.clock,hud:document.querySelector('#lap')?.textContent,timer:document.querySelector('#timer')?.textContent,best:document.querySelector('#best')?.textContent,hd:{...document.querySelector('#pack')?.dataset}})
   Object.defineProperty(navigator,'getGamepads',{value:()=>{
     const sim=vehicle
     if(drive&&sim&&sim.lap===1){
       const target=sim.path.get(sim.index+Math.round(1+Math.abs(sim.speed)*.16))
       const angle=Math.atan2(target.x-sim.x,sim.z-target.z)-sim.yaw
       const steer=Math.min(1,Math.max(-1,Math.sin(angle)*Math.max(1.6,sim.speed*.34)))
       pad.axes[0]=Math.sign(steer)*(.07+.93*Math.abs(steer)**(1/1.35))
       pad.buttons[7].value=sim.speed>13?0:.24
       frames++;peak=Math.max(peak,sim.speed);axis=Math.max(axis,Math.abs(pad.axes[0]));offset=Math.max(offset,Math.abs(sim.side))
     }else{pad.axes[0]=0;pad.buttons[7].value=0}
     return [pad]
   }})
  })
  await page.goto('http://127.0.0.1:'+server.address().port+'/APEX.html')
  await page.waitForSelector('#loading',{state:'hidden'}); console.log('garage',await page.textContent('#circuit'),await page.textContent('#pack'))
  await page.waitForFunction(()=>document.querySelector('#pack').dataset.state==='ready')
  for(const q of ['1.35','0.8']){
   await page.click('#conditions');await page.selectOption('#pixels',q);await page.click('#ok');await page.waitForSelector('#loading',{state:'hidden'})
   const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('apex6.settings')).quality);console.log('graphics',saved);assert.equal(saved,+q)
  }
  await page.click('#go');await page.waitForSelector('#hud:not([hidden])');await page.evaluate(()=>window.startDriver())
  let outcome
  for(let i=0;i<180;i++){
    await page.waitForTimeout(3000);outcome=await page.evaluate(()=>window.reportDrive());if(i%5===0)console.log(JSON.stringify(outcome))
    if(outcome.lap>=2&&outcome.hud.includes('2'))break
    if(i>8&&(!outcome.frames||outcome.offset>9||outcome.progress<1))throw Error('Driver stalled')
  }
  console.log('lap',JSON.stringify(outcome),'assets',JSON.stringify(assets));assert.ok(outcome.last>0&&outcome.lap===2&&outcome.valid&&outcome.hud.includes('2'));assert.ok(outcome.peak>8&&outcome.axis>.1&&outcome.progress>=846);assert.deepEqual(errors,[]);assert.ok(assets.some(([f,s])=>f.endsWith('.glb')&&s===200));assert.equal(outcome.hd.state,'ready');console.log('Edge gamepad lap passed')
 }finally{await browser?.close();server.close();server.closeAllConnections?.()}
}
verify().catch(e=>{console.error(e);process.exitCode=1})
