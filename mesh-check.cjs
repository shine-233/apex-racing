const {chromium}=require('playwright-core')
const esbuild=require('esbuild')
async function check(){
 const bundle=esbuild.buildSync({stdin:{resolveDir:process.cwd(),contents:`
 import {cars} from './catalog.js'
 import {vehicle,dispose} from './models.js'
 import {Box3,Vector3} from 'three'
 window.validate=()=>cars.map(car=>{
   const rig=vehicle(car,car.color)
   if(car.id===33){
     const {flap,updateStrut}=rig.body.userData
     if(!flap||!updateStrut)throw Error('Missing GT3 RS actuator')
     for(const [trim,airbrake,angle] of [[1,0,0.35],[0,1,-0.48],[0,0,0]]){
       rig.animate(0,0,false,null,trim,airbrake)
       if(Math.abs(flap.rotation.x-angle)>0.001)throw Error('Active wing position')
       rig.root.updateMatrixWorld(true)
       rig.root.traverse(part=>{if(!part.matrixWorld.elements.every(Number.isFinite))throw Error('Invalid actuator matrix')})
     }
   }
   if(car.id===60){
     const {spoiler,flap}=rig.body.userData
     if(!spoiler||flap)throw Error('Touring spoiler configuration')
     const parked=spoiler.position.y
     for(const [speed,amount] of [[0,0],[91,0.5],[110,1],[0,0]]){
       rig.animate(0,0,false,null,1,1,speed/3.6)
       if(Math.abs(spoiler.position.y-parked-0.104*amount)>0.0001)throw Error('Touring spoiler deployment')
     }
   }
   if(car.id===61){
     const {hasRearWing,flap,spoiler}=rig.body.userData
     if(!hasRearWing||flap||spoiler)throw Error('GT3 fixed wing configuration')
     rig.animate(0,0,false,null,1,1,60)
   }
   const size=new Box3().setFromObject(rig.body,true).getSize(new Vector3())
   rig.root.traverse(part=>{
     if(!part.isMesh)return
     for(const attribute of Object.values(part.geometry.attributes))if(!attribute.array.every(Number.isFinite))throw Error(car.name+' invalid vertices')
   })
   dispose(rig.root)
   return [car.name,rig.triangles,...size.toArray().map(value=>value.toFixed(3))]
 })`},bundle:true,write:false}).outputFiles[0].text
 const browser=await chromium.launch({channel:'msedge',headless:true})
 try{
   const page=await browser.newPage()
   page.on('pageerror',error=>console.error(error))
   await page.addScriptTag({content:bundle})
   const results=await page.evaluate(()=>window.validate())
   console.log('Meshes',results.length,'vehicles, dimensions with mirrors, wings and floor')
   console.table(results)
 }finally{await browser.close()}
}
check().catch(error=>{console.error(error);process.exitCode=1})
