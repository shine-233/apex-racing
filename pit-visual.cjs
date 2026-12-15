const {chromium}=require('playwright-core')
const esbuild=require('esbuild')
const fs=require('node:fs')
const assert=require('node:assert/strict')

const entry=fs.readFileSync('main.js','utf8')+`
import {pitSide,railInset,roadHeight,hasCatchFence,glenPost} from './surface.js'
import {innerLoopSite,outerLoopSite} from './woodland.js'
window.pitCamera=async(id,station,sideView)=>{
  if(sim)garage()
  showTrack(tracks.findIndex(item=>item.id===id))
  Object.assign(settings,{cam:0,line:false,sound:false,quality:2,race:false})
  resize();start()
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
  if(!sim)throw Error('Missing race '+id)
  const {step,get:row,count}=sim.path,side=pitSide(id)
  const index=Math.round(station/step)
  sim.index=(index+count)%count;sim.totalIndex=sim.index;sim.progress=sim.index*step
  sim.reset(true);sim.started=true;cameraYaw=sim.yaw;paused=true
  drawRace(.016)
  const point=row(index),wall=track.width+5.52
  const edge=point.width+5.52-railInset(point,side)
  const level=roadHeight(point,side*edge,wall)
  const locate=(across,height,along)=>new T.Vector3(point.x+point.rx*side*(edge+across)+point.rz*along,level+height+point.grade*along,point.z+point.rz*side*(edge+across)-point.rx*along)
  const roof=Math.max(...cars.map(car=>car.height))
  const board=row(Math.round(57/step)),barrier=side*(board.width+5.52-railInset(board,side))
  const matrix=new T.Matrix4(),size=new T.Vector3(),position=new T.Vector3()
  const landmarks=id==='US5'&&sideView==='inner'?{tower:0,screen:0,screenAngle:null,scaffold:0,gateError:0,gates:[0,0]}:null
  const terminals=[]
  if(landmarks)for(let serial=0;serial<count;serial++)for(const side of [-1,1]){
    const station=serial*step
    if(hasCatchFence(id,station-step/2,side)===hasCatchFence(id,station+step/2,side))continue
    const sample=row(serial),lateral=side*(sample.width+5.52-railInset(sample,side))
    terminals.push({station,side,east:sample.x+lateral*sample.rx,south:sample.z+lateral*sample.rz,hits:0})
  }
  const inspect=(station)=>{
    const sample=row(Math.round(station/step))
    const across=(position.x-sample.x)*sample.rx+(position.z-sample.z)*sample.rz
    const along=(position.x-sample.x)*sample.rz-(position.z-sample.z)*sample.rx
    return {sample,across,along}
  }
  let clearance=null,panels=0,rails=0
  scene.traverse(item=>{
    if(landmarks&&item.isInstancedMesh&&(item.name==='glen-fence-ends'||item.name==='glen-fence-posts')){
      for(let serial=0;serial<item.count;serial++){
        item.getMatrixAt(serial,matrix)
        position.setFromMatrixPosition(matrix.premultiply(item.matrixWorld))
        for(const terminal of terminals)if(Math.hypot(position.x-terminal.east,position.z-terminal.south)<.001)terminal.hits++
      }
      return
    }
    if(!item.isInstancedMesh||item.geometry.type!=='BoxGeometry'&&!(landmarks&&item.geometry.type==='CylinderGeometry'))return
    for(let serial=0;serial<item.instanceMatrix.count;serial++){
      item.getMatrixAt(serial,matrix);size.setFromMatrixScale(matrix)
      if(landmarks){
        if(Math.abs(size.x-.12)<.001&&Math.abs(size.y-3.86)<.001&&Math.abs(size.z-.087)<.001){
          position.setFromMatrixPosition(matrix.premultiply(item.matrixWorld))
          for(const terminal of terminals)if(Math.hypot(position.x-terminal.east,position.z-terminal.south)<.065)terminal.hits++
          continue
        }
        const tower=Math.abs(size.x-5.04)<.001&&Math.abs(size.y-11.46)<.001
        const screen=Math.abs(size.x-10.32)<.001&&Math.abs(size.y-5.52)<.001
        const scaffold=Math.abs(size.x-4.81)<.001&&Math.abs(size.z-3.86)<.001
        const latch=Math.abs(size.x-.098)<.001&&Math.abs(size.y-.248)<.001&&Math.abs(size.z-.291)<.001
        if(tower||screen||scaffold||latch){
          position.setFromMatrixPosition(matrix.premultiply(item.matrixWorld))
          if(latch){
            for(const [gate,station] of [1956,2022].entries()){
              const post=glenPost(sim.path,Math.round(station/step)+1,1)
              const east=post.east+.103*Math.sin(post.heading),south=post.south+.103*Math.cos(post.heading)
              const error=Math.hypot(position.x-east,position.y-post.up-1.84,position.z-south)
              if(error>.5)continue
              landmarks.gates[gate]++
              landmarks.gateError=Math.max(landmarks.gateError,error)
            }
          }else{
            const {sample,across,along}=inspect(scaffold?outerLoopSite:innerLoopSite)
            const margin=Math.abs(across)-sample.width-5.52+railInset(sample,across)-size.x/2
            if(Math.abs(along)<1.1&&margin>4)landmarks[tower?'tower':screen?'screen':'scaffold']++
            if(screen){
              const eye=row(Math.round(1764/step))
              const normal=new T.Vector3().setFromMatrixColumn(matrix,2)
              landmarks.screenAngle=normal.angleTo(new T.Vector3(eye.x-position.x,0,eye.z-position.z))*180/Math.PI
            }
          }
          continue
        }
      }
      const panel=Math.abs(size.x-1.44)<.0001&&Math.abs(size.y-1.68)<.0001&&Math.abs(size.z-.06)<.0001
      const rail=Math.abs(size.x-1.49)<.0001&&Math.abs(size.y-.064)<.0001&&Math.abs(size.z-.079)<.0001
      if(!panel&&!rail)continue
      matrix.premultiply(item.matrixWorld)
      position.setFromMatrixPosition(matrix)
      const across=(position.x-board.x)*board.rx+(position.z-board.z)*board.rz
      const along=(position.x-board.x)*board.rz-(position.z-board.z)*board.rx
      if(Math.abs(along)>.05||Math.abs(across-barrier)>2)continue
      if(panel)panels++
      else rails++
      for(const end of [-.5,.5])for(const face of [-.5,.5]){
        position.set(end,-.5,face).applyMatrix4(matrix)
        const lateral=(position.x-board.x)*board.rx+(position.z-board.z)*board.rz
        const forward=(position.x-board.x)*board.rz-(position.z-board.z)*board.rx
        const pavement=roadHeight(board,lateral,wall)+board.grade*forward
        clearance=Math.min(clearance??Infinity,position.y-pavement-roof)
      }
    }
  })
  if(landmarks){
    landmarks.terminals=terminals.length
    landmarks.invalidPosts=terminals.filter(terminal=>terminal.hits!==1)
  }
  const sample=document.createElement('canvas');sample.width=96;sample.height=54
  const context=sample.getContext('2d',{willReadFrequently:true})
  const capture=(where,aim)=>{
    view.position.copy(where);view.lookAt(aim);renderer.render(scene,view)
    context.drawImage(renderer.domElement,0,0,sample.width,sample.height)
    const data=context.getImageData(0,0,sample.width,sample.height).data
    return Array.from({length:sample.width*sample.height},(_,index)=>data[4*index+1])
  }
  const approach=capture(locate(-3,1.36,-7.2),locate(-.8,2.4,.4))
  const frame=landmarks?capture(locate(-edge,1.6,0),locate(29-edge,6,innerLoopSite-station)):
    sideView==='lane'?capture(locate(4.6,1.8,-7),locate(1.7,1.7,4)):capture(locate(-2.2,1.46,-3.2),locate(-1,2.5,0))
  get('hud').hidden=true
  const changed=frame.filter((value,index)=>Math.abs(value-approach[index])>12).length/frame.length
  const expected=!['US7','DE2','US8','US9'].includes(id)&&Math.abs(board.curve)<.002
  return {id,station,expected,panels,rails,roof,clearance,landmarks,contrast:Math.max(...frame)-Math.min(...frame),changed}
}`

async function run(){
  const script=esbuild.buildSync({stdin:{contents:entry,resolveDir:__dirname},bundle:true,write:false}).outputFiles[0].text
  const html=fs.readFileSync('index.html','utf8').replace('STYLES',()=>fs.readFileSync('design.css','utf8')).replace('<script>SCRIPT</script>','')
  const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader']})
  try{
    const mobile=process.argv.includes('--mobile')
    const page=await browser.newPage({viewport:mobile?{width:844,height:390}:{width:1152,height:648},isMobile:mobile,hasTouch:mobile})
    const errors=[]
    page.on('pageerror',error=>errors.push(String(error)))
    page.on('console',message=>{if(message.type()==='error')errors.push(message.text().slice(0,300))})
    await page.setContent(html);await page.addScriptTag({content:script});await page.waitForSelector('#loading',{state:'hidden'})
    const cases=process.argv.slice(2).filter(value=>value!=='--mobile')
    for(const spec of cases.length?cases:['US5:57','US9:-124:lane','GB:57','CA:57']){
      const [id,station,sideView]=spec.split(':')
      const stats=await page.evaluate(args=>window.pitCamera(...args),[id,Number(station),sideView])
      console.log(stats)
      await page.screenshot({path:'pit-'+spec.replaceAll(':','_')+(mobile?'-mobile':'')+'.jpg',quality:94})
      assert.equal(stats.panels,Number(stats.expected))
      assert.equal(stats.rails,stats.panels*2)
      if(stats.expected)assert.ok(stats.clearance>.15)
      if(stats.landmarks){
        const {tower,screen,screenAngle,scaffold,gates,gateError}=stats.landmarks
        assert.deepEqual([tower,screen,scaffold],[1,1,1])
        assert.ok(Number.isFinite(screenAngle)&&screenAngle<.001)
        assert.ok(stats.landmarks.terminals>0)
        assert.deepEqual(stats.landmarks.invalidPosts,[])
        assert.deepEqual(gates,[1,1])
        assert.ok(gateError<.001)
      }
      assert.ok(stats.contrast>60&&stats.changed>.15)
      assert.deepEqual(errors.slice(0,3),[])
    }
  }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
