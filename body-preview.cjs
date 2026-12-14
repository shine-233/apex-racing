const {chromium}=require('playwright-core')
const esbuild=require('esbuild')

async function preview(){
  const id=Number(process.argv[2]??34)
  const bundle=esbuild.buildSync({stdin:{resolveDir:process.cwd(),contents:`
    import * as three from 'three'
    import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
    import {cars} from './catalog.js'
    import {vehicle} from './models.js'
    const renderer=new three.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
    renderer.setSize(1280,768)
    renderer.toneMapping=three.ACESFilmicToneMapping
    renderer.toneMappingExposure=1.08
    document.body.style.margin=0
    document.body.appendChild(renderer.domElement)
    const scene=new three.Scene(),camera=new three.PerspectiveCamera(32,1280/768,0.03,55)
    const room=new RoomEnvironment()
    scene.environment=new three.PMREMGenerator(renderer).fromScene(room,0.047).texture
    scene.background=new three.Color(0x92989f)
    const sky=new three.HemisphereLight(0xffeeee,0x665577,0.52)
    const sun=new three.DirectionalLight(0xfff6ea,2.1)
    sun.position.set(-3,4,2)
    const floor=new three.Mesh(new three.PlaneGeometry(40,40),new three.MeshStandardMaterial({color:0x77797d,roughness:0.8}))
    floor.rotation.x=-Math.PI/2
    const car=cars[${id}]
    const rig=vehicle(car,car.color)
    scene.add(sky,sun,floor,rig.root)
    window.pose=(angle,elevation,distance,focus,brake=false,target=0,height=0.61)=>{
      rig.animate(0,0,brake,null,0,0,brake?45:0)
      camera.position.set(distance*Math.sin(angle),elevation,distance*Math.cos(angle))
      camera.lookAt(target,height,focus)
      renderer.render(scene,camera)
      return renderer.info.render.triangles
    }
  `},bundle:true,write:false}).outputFiles[0].text
  const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader']})
  try{
    const page=await browser.newPage({viewport:{width:1280,height:768}})
    page.on('pageerror',error=>{console.error(error);process.exitCode=1})
    page.on('console',message=>{if(message.type()==='error'){console.error(message.text());process.exitCode=1}})
    await page.addScriptTag({content:bundle})
    const views={rear:[0,0.53,4.63,1],chase:[0.19,2.01,5.8,1.17,true],quarter:[-0.59,1.04,5.94,0.72],front:[Math.PI,0.91,4.97,-1.41],top:[Math.PI-0.41,2.69,5.21,-1.3],side:[Math.PI/2,0.85,5.83,0]}
    if(process.argv.includes('door'))views.door=[0.994,0.51,1.63,-0.19,false,0.839,0.236]
    if(process.argv.includes('doorLeft'))views.doorLeft=[-2.1,0.39,1.77,-0.19,false,-0.839,0.236]
    for(const [name,settings] of Object.entries(views)){
      if(process.argv.length>3&&!process.argv.includes(name))continue
      const triangles=await page.evaluate(values=>window.pose(...values),settings)
      await page.screenshot({path:'body-preview-'+id+'-'+name+'.jpg',quality:95})
      console.log(name,triangles)
    }
  }finally{await browser.close()}
}
preview().catch(error=>{console.error(error);process.exitCode=1})
