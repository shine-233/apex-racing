const assert=require('node:assert/strict')
const path=require('node:path')
const fs=require('node:fs')
const {chromium}=require('playwright-core')
const esbuild=require('esbuild')
const three=path.dirname(require.resolve('three/src/Three.js'))
const native=path.join(__dirname,'three-native.js')
const alias={three:path.join(three,'Three.js'),'three/src':three,'three/addons':path.resolve(three,'../examples/jsm'),'three/webgpu':native,'three/tsl':native}
const contents="export * as T from 'three'; export {racetrack} from './world.js'; export {route,tracks} from './catalog.js'; export {createNativeRenderer} from './native-renderer.js'"
const bundle=esbuild.buildSync({alias,stdin:{resolveDir:__dirname,contents},bundle:true,write:false,globalName:'pavement',target:'es2022'}).outputFiles[0].text

async function render({backend,id,wet,quality,capture}){
  const {T,racetrack,route,tracks,createNativeRenderer}=pavement
  const path=route(tracks.find(track=>track.id===id))
  const settings={quality,wet,reflections:false,grid:true,race:false}
  const canvas=document.createElement('canvas'),width=800,height=450
  const renderer=backend==='gl'?new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true}):await createNativeRenderer({canvas,settings,allowSoftware:true})
  const device=renderer.backend?.device
  if(backend==='gpu'&&!device)throw Error('Missing WebGPU device')
  device?.addEventListener('uncapturederror',event=>console.error(event.error.message))
  renderer.setSize(width,height)
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.toneMappingExposure=1.09
  renderer.shadowMap.enabled=false
  const scene=racetrack(path,settings)
  scene.background=new T.Color(0x283849)
  scene.environment=null
  let road,kerbs=0,shoulders=0,traps=0
  scene.traverse(mesh=>{
    if(!mesh.isMesh)return
    const material=mesh.material
    if(material.nativePavement)road=mesh
    else if(material.nativeKerb)kerbs++
    else if(material.nativeShoulder)shoulders++
    else if(material.nativeRunoff?.kind==='gravel')traps++
    else if(!material.nativeBoundary)mesh.visible=false
  })
  if(!road)throw Error('Missing road')
  if(id==='IT'&&(!kerbs||!traps||quality>.8&&!shoulders))throw Error('Missing Monza surface')
  const {history,rubberMap}=road.material.nativePavement
  const {data,width:columns,height:rows}=history.image
  if(rows!==path.count||data.length!==rows*columns*2||history.wrapT!==T.RepeatWrapping||!history.generateMipmaps)throw Error('Invalid lap texture')
  const {roadWear}=road.geometry.attributes
  if(roadWear.count!==rows*4)throw Error('Invalid contact samples')
  let darkest=255,lightest=0,streaks=0,pressure=0,peak=0,stamp=0
  let centreError=0,lineError=0,cornerMass=0
  for(let row=0;row<rows;row++){
    const left=roadWear.getX(row*4),right=roadWear.getX(row*4+1)
    const centre=(left+right)*.5
    if(!(right>left))throw Error('Invalid road span at '+row)
    if(roadWear.getY(row*4)>pressure){pressure=roadWear.getY(row*4);peak=row}
    for(let edge=0;edge<2;edge++){
      const left=row*4+edge+2,right=(row+1)%rows*4+edge
      if(roadWear.getX(left)!==roadWear.getX(right)||roadWear.getY(left)!==roadWear.getY(right))throw Error('Wear mismatch at '+row)
    }
    for(let column=0;column<columns;column++){
      const pixel=(row*columns+column)*2,tone=data[pixel],rubber=data[pixel+1]
      // Both channels now use the road UV. On bends with a displaced line,
      // accumulated marks should follow the line rather than the road centre.
      // Exclude the edge texels used for independent kerb transfers.
      if(rubber&&column>0&&column<columns-1&&Math.abs(centre)>1.6){
        const lateral=left+(right-left)*(column+.5)/columns
        centreError+=rubber*Math.abs(lateral-centre)
        lineError+=rubber*Math.abs(lateral)
        cornerMass+=rubber
      }
      darkest=Math.min(darkest,tone);lightest=Math.max(lightest,tone)
      if(rubber>12)streaks++
      stamp=(Math.imul(stamp,31)+tone*257+rubber)>>>0
    }
  }
  if(darkest===0||lightest===255||lightest-darkest<30||streaks<rows)throw Error('Unexpected wear '+JSON.stringify({darkest,lightest,streaks}))
  if(cornerMass>10000&&lineError>=centreError)throw Error('Tyre traces drifted off line '+JSON.stringify({lineError,centreError,cornerMass}))
  const sheet=document.createElement('canvas')
  sheet.width=width;sheet.height=height*3
  const context=sheet.getContext('2d',{willReadFrequently:true})
  const camera=new T.PerspectiveCamera(53,width/height,.12,510)
  const results=[]
  for(const [index,station] of [0,peak,peak].entries()){
    const roadPoint=path.get(station),side=Math.sign(roadPoint.curve)||1
    const eye=path.get(station-Math.round((index===2?4:10)/path.step))
    const across=index===2?side*(roadPoint.width-1.8):0
    const target=index===2?side*(roadPoint.width+.22):0
    camera.position.set(eye.x+across*eye.rx,eye.y-across*eye.bank+(index===2?1.75:4.9),eye.z+across*eye.rz)
    camera.lookAt(roadPoint.x+target*roadPoint.rx,roadPoint.y-target*roadPoint.bank,roadPoint.z+target*roadPoint.rz)
    renderer.render(scene,camera)
    context.drawImage(canvas,0,index*height)
    if(device)await device.queue.onSubmittedWorkDone()
    const pixels=context.getImageData(width/4,index*height+height*.6,width/2,height*.35).data
    let total=0,square=0,empty=0
    for(let offset=0;offset<pixels.length;offset+=4){
      const green=pixels[offset+1]
      total+=green;square+=green*green
      if(green===0||green===255)empty++
    }
    const samples=pixels.length/4,mean=total/samples,deviation=Math.sqrt(Math.max(0,square/samples-mean*mean))
    if(index<2&&(mean<12||mean>232||deviation<1||empty>samples*.01))throw Error('Invalid road pixels '+JSON.stringify({mean,deviation,empty}))
    results.push({mean,deviation})
  }
  let released=0
  for(const map of [history,rubberMap])map.addEventListener('dispose',()=>released++)
  renderer.releaseScene?.(scene)
  road.material.dispose()
  scene.userData.dispose?.()
  renderer.dispose()
  if(released!==2)throw Error('Leaked road textures')
  return {stamp,bytes:data.length,streaks,cornerMass,lineError:cornerMass?lineError/cornerMass:null,results,image:capture?sheet.toDataURL('image/jpeg',.96).split(',')[1]:null}
}

async function run(){
  const ids=process.argv.slice(2).filter(value=>!value.startsWith('--'))
  const capture=process.argv.includes('--capture')
  const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--use-angle=swiftshader','--use-webgpu-adapter=swiftshader']})
  try{
    for(const id of ids.length?ids:['IT']){
      const stamps=new Map()
      for(const [wet,quality] of [[false,2],[true,2],[false,.8]]){
        let first
        for(const backend of ['gl','gpu']){
          const page=await browser.newPage(),errors=[]
          page.on('pageerror',error=>errors.push(error.message))
          page.on('console',entry=>{if(entry.type()==='error')errors.push(entry.text())})
          await page.route('http://localhost:38110/**',route=>route.fulfill({body:'<body></body>',contentType:'text/html'}))
          await page.goto('http://localhost:38110/pavement')
          await page.addScriptTag({content:bundle})
          const {image,...report}=await page.evaluate(render,{backend,id,wet,quality,capture})
          await page.close()
          assert.deepEqual(errors,[])
          if(stamps.has(quality))assert.equal(report.stamp,stamps.get(quality))
          stamps.set(quality,report.stamp)
          if(first)for(const [index,row] of report.results.entries())assert.ok(Math.abs(row.mean-first.results[index].mean)<21,'Backend luminance mismatch')
          first=report
          if(image)fs.writeFileSync(path.join(__dirname,['pavement',id,wet?'wet':'dry',quality,backend].join('-')+'.jpg'),Buffer.from(image,'base64'))
          console.log(JSON.stringify({id,backend,wet,quality,...report}))
        }
      }
    }
  }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
