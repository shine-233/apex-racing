const {chromium}=require('playwright-core')
const esbuild=require('esbuild')
const fs=require('node:fs')
const assert=require('node:assert/strict')
async function run(){
  const entry=fs.readFileSync('main.js','utf8')+`
  window.inspection=(id,location,distance,camera,turn)=>{
    if(sim)garage()
    showCar(id);showTrack(tracks.findIndex(item=>item.id===location));Object.assign(settings,{cam:camera,line:false,sound:false,wet:false,quality:1,race:false});resize();start()
    return new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
      if(!sim)return resolve(false)
      sim.index=Math.round(distance/sim.path.step);sim.totalIndex=sim.index;sim.progress=distance;sim.reset(true);sim.started=true;sim.steer=turn;cameraYaw=sim.yaw;paused=true
      drawRace(.016);resolve(true)
    })))
  }`
  const script=esbuild.buildSync({stdin:{contents:entry,resolveDir:__dirname},bundle:true,write:false}).outputFiles[0].text
  const html=fs.readFileSync('index.html','utf8').replace('STYLES',()=>fs.readFileSync('design.css','utf8')).replace('<script>SCRIPT</script>','')
  const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader']})
  try{
    const page=await browser.newPage({viewport:{width:1152,height:648}}),errors=[]
    page.on('pageerror',error=>{console.error(error);errors.push(error)})
    page.on('console',message=>{if(message.type()==='error'){console.log(message.text().slice(0,600));errors.push(message.text())}})
    await page.setContent(html);await page.addScriptTag({content:script});await page.waitForSelector('#loading',{state:'hidden'})
    for(const [name,...data] of [['curve',33,'IT',575,1,.24],['bridge',34,'IT',2950,0,0],['italiaCabin',34,'JP',2580,1,0],['classic',3,'MC',1520,1,.14],['modern',1,'BE',525,1,0],['nord',47,'DE2',10220,0,0]]){
      assert.ok(await page.evaluate(data=>window.inspection(...data),data))
      await page.screenshot({path:name+'.jpg',quality:94});console.log(name)
    }
    assert.equal(errors.length,0)
  }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
