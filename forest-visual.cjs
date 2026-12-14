const {chromium}=require('playwright-core')
const esbuild=require('esbuild')
const fs=require('node:fs')
const assert=require('node:assert/strict')
async function run(){
  const entry=fs.readFileSync('main.js','utf8')+`
  window.inspection=(location,distance,pan,wet)=>{
    if(photographing)photoMode(false)
    if(sim)garage()
    showCar(34);showTrack(tracks.findIndex(item=>item.id===location));Object.assign(settings,{cam:pan===3?1:0,line:false,sound:false,wet,quality:2,race:false});resize();start()
    return new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
      if(!sim)return resolve(false)
      sim.index=Math.round(distance/sim.path.step);sim.totalIndex=sim.index;sim.progress=distance;sim.reset(true);sim.started=true;cameraYaw=sim.yaw;paused=true
      drawRace(.016)
      if([24,35,55].includes(pan)){
        photoMode(true);get('photoLens').value=String(pan);angle=-2.33;drawPhoto()
        const local=rig.root.worldToLocal(view.position.clone())
        if(local.y<=car.height*.47)throw Error('Photo camera below road plane')
        get('photo').hidden=true
      }
      if(pan===1||pan===2){
        const point=sim.path.get(sim.index),side=pan===2?-1:1,position=pan===2?10:13,aim=pan===2?16:24,reach=pan===2?3:9
        view.position.set(point.x+side*point.rx*position,point.y+3.8,point.z+side*point.rz*position)
        view.lookAt(point.x+side*point.rx*aim+point.rz*reach,point.y+3.9,point.z+side*point.rz*aim-point.rx*reach)
        renderer.render(scene,view)
      }
      resolve({...renderer.info.render})
    })))
  }`
  const script=esbuild.buildSync({stdin:{contents:entry,resolveDir:__dirname},bundle:true,write:false}).outputFiles[0].text
  const html=fs.readFileSync('index.html','utf8').replace('STYLES',()=>fs.readFileSync('design.css','utf8')).replace('<script>SCRIPT</script>','')
  const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader']})
  try{
    const page=await browser.newPage({viewport:{width:1152,height:648}}),errors=[]
    page.on('pageerror',error=>{console.error(error);errors.push(error)})
    page.on('console',message=>{if(message.type()==='error'){console.log(message.text().slice(0,1000));errors.push(message.text())}})
    await page.setContent(html);await page.addScriptTag({content:script});await page.waitForSelector('#loading',{state:'hidden'})
    for(const spec of process.argv.slice(2)){
      const [track,distance,pan,weather]=spec.split('-')
      const info=await page.evaluate(data=>window.inspection(...data),[track,Number(distance),Number(pan),weather==='wet'])
      assert.ok(info)
      await page.screenshot({path:'wood-'+spec+'.jpg',quality:94});console.log(spec,info)
    }
    assert.equal(errors.length,0)
  }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
