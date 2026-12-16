const {chromium}=require('playwright-core')
const esbuild=require('esbuild')

async function preview(){
  const id=Number(process.argv[2]??34)
  const mobile=process.argv.includes('--mobile')
  const low=process.argv.includes('--low')
  const viewport=mobile?{width:844,height:390}:{width:1280,height:768}
  const viewsRequested=process.argv.slice(3).filter(option=>!['--mobile','--low'].includes(option))
  const bundle=esbuild.buildSync({stdin:{resolveDir:process.cwd(),contents:`
    import * as three from 'three'
    import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
    import {cars} from './catalog.js'
    import {vehicle} from './models.js'
    const renderer=new three.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
    renderer.setSize(innerWidth,innerHeight)
    renderer.toneMapping=three.ACESFilmicToneMapping
    renderer.toneMappingExposure=1.08
    document.body.style.margin=0
    document.body.appendChild(renderer.domElement)
    const scene=new three.Scene(),camera=new three.PerspectiveCamera(32,innerWidth/innerHeight,0.03,55)
    const room=new RoomEnvironment()
    scene.environment=new three.PMREMGenerator(renderer).fromScene(room,0.047).texture
    scene.background=new three.Color(0x92989f)
    const sky=new three.HemisphereLight(0xffeeee,0x665577,0.52)
    const sun=new three.DirectionalLight(0xfff6ea,2.1)
    sun.position.set(-3,4,2)
    const floor=new three.Mesh(new three.PlaneGeometry(40,40),new three.MeshStandardMaterial({color:0x77797d,roughness:0.8}))
    floor.rotation.x=-Math.PI/2
    const car=cars[${id}]
    window.noseDistance=car.length/2
    const rig=vehicle(car,car.color,${low})
    scene.add(sky,sun,floor,rig.root)
    window.pose=(angle,elevation,distance,focus,brake=false,target=0,height=0.61,speed=brake?45:0)=>{
      const trim=[23,24,25].includes(car.id)&&speed>0&&!brake?1:0
      rig.animate(0,0,brake,null,trim,0,speed)
      camera.position.set(distance*Math.sin(angle),elevation,distance*Math.cos(angle))
      camera.lookAt(target,height,focus)
      renderer.render(scene,camera)
      return renderer.info.render.triangles
    }
    window.checkWing=()=>{
      const buffer=renderer.getContext()
      const frame=speed=>{
        window.pose(-0.59,1.04,5.94,0.72,false,0,0.61,speed)
        const pixels=new Uint8Array(innerWidth*innerHeight*4)
        buffer.readPixels(0,0,innerWidth,innerHeight,buffer.RGBA,buffer.UNSIGNED_BYTE,pixels)
        return pixels
      }
      const rest=frame(0),open=frame(55),reset=frame(0)
      let changed=0,drift=0,minimum=255,maximum=0
      for(let index=0;index<rest.length;index+=4){
        minimum=Math.min(minimum,rest[index]);maximum=Math.max(maximum,rest[index])
        if(Math.abs(rest[index]-open[index])>15)changed++
        if(Math.abs(rest[index]-reset[index])>15)drift++
      }
      if(maximum-minimum<65||changed<150||drift>10)throw Error('Wing motion: '+JSON.stringify({minimum,maximum,changed,drift}))
      return {minimum,maximum,changed,drift}
    }
  `},bundle:true,write:false}).outputFiles[0].text
  const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader']})
  try{
    const page=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile})
    await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1">')
    page.on('pageerror',error=>{console.error(error);process.exitCode=1})
    page.on('console',message=>{if(message.type()==='error'){console.error(message.text());process.exitCode=1}})
    await page.addScriptTag({content:bundle})
    const views={rear:[0,0.53,4.63,1],chase:[0.19,2.01,5.8,1.17,true],quarter:[-0.59,1.04,5.94,0.72],front:[Math.PI,0.91,4.97,-1.41],top:[Math.PI-0.41,2.69,5.21,-1.3],side:[Math.PI/2,0.85,5.83,0]}
    if(process.argv.includes('door'))views.door=[0.994,0.51,1.63,-0.19,false,0.839,0.236]
    if(process.argv.includes('doorLeft'))views.doorLeft=[-2.1,0.39,1.77,-0.19,false,-0.839,0.236]
    if(viewsRequested.includes('intake'))views.intake=[1.536,.56,1.86,.5,false,.84,.379]
    if(viewsRequested.includes('fender'))views.fender=[2.389,1.51,2.06,-1.423,false,.81,.87]
    if(viewsRequested.includes('valance'))views.valance=[-.073,.371,4.19,1.93,false,0,.413]
    if(viewsRequested.includes('outlet'))views.outlet=[.798,.612,3.41,2.211,false,.816,.461]
    if(viewsRequested.includes('engine'))views.engine=[.147,2.694,2.276,1.269,false,0,.921]
    if(viewsRequested.includes('bumper')){
      const nose=await page.evaluate(()=>window.noseDistance)
      views.bumper=[Math.PI-.12,.45,nose+1.13,-nose,false,.445,.368]
    }
    if(viewsRequested.includes('wing')){
      console.log('Wing pixels',await page.evaluate(()=>window.checkWing()))
      views.wing=[-0.59,1.04,5.94,0.72,false,0,0.61,55]
    }
    if(viewsRequested.includes('braking'))views.braking=[-0.59,1.04,5.94,0.72,true,0,0.61,55]
    for(const [name,settings] of Object.entries(views)){
      if(viewsRequested.length&&!viewsRequested.includes(name))continue
      const triangles=await page.evaluate(values=>window.pose(...values),settings)
      await page.screenshot({path:'body-preview-'+id+'-'+name+(mobile?'-mobile':'')+(low?'-low':'')+'.jpg',quality:95})
      console.log(name,triangles)
    }
  }finally{await browser.close()}
}
preview().catch(error=>{console.error(error);process.exitCode=1})
