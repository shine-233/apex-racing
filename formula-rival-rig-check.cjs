const {chromium}=require('playwright-core')
const esbuild=require('esbuild')
async function check(){
  const bundle=esbuild.buildSync({stdin:{resolveDir:process.cwd(),contents:`
    import {cars} from './catalog.js'
    import {vehicle,dispose} from './models.js'
    import {BufferGeometry} from 'three'
    // A second, same-tick rival can reuse all sampled body panels. Count
    // real normal computations, including any hidden reconstruction work.
    const compute=BufferGeometry.prototype.computeVertexNormals
    let samples=0
    BufferGeometry.prototype.computeVertexNormals=function(){
      samples++
      return compute.call(this)
    }
    window.checkRivals=()=>cars.filter(car=>[1,2,3,4,5].includes(car.id)).map(car=>{
      const assert=(ok,message)=>{if(!ok)throw Error(car.name+' '+message)}
      const modern=[1,2,4].includes(car.id)
      const a=vehicle(car,car.color,true)
      const start=samples
      if(modern)a.body.userData.formulaWing.update(.79)
      const b=vehicle(car,0x44aabb,true)
      if(modern)assert(samples===start,'rebuilt rival panels')
      assert(a.triangles===b.triangles,'rival geometry lost detail')
      assert(a.finish[1]!==b.finish[1]&&b.finish[1].color.getHex()===0x44aabb,'shared paint')
      assert(b.body.children.some(panel=>panel.material===b.finish[1]),'detached paint')
      const first=a.body.userData,second=b.body.userData
      const dry=Array.from({length:4},()=>({wetTyre:false}))
      const wet=Array.from({length:4},()=>({wetTyre:true}))
      const unlit=second.stopLens.color.clone()
      const portA=first.exhaustOutlet,portB=second.exhaustOutlet
      assert(portA&&portB&&portA!==portB,'missing or shared outlet')
      for(const key of modern?['point','axis']:['point','axis','second']){
        assert(portA[key]!==portB[key]&&portA[key].equals(portB[key]),'outlet '+key)
      }
      if(!modern){
        assert(portB.second.x===-portB.point.x&&portB.point.x<0,'symmetric outlets')
        assert(Math.abs(portB.point.z-car.base/2-.311)<1e-7,'collector depth')
      }
      assert(first.stopLens!==second.stopLens,'shared rain light')
      a.animate(0,0,false,wet,1,0,24,.7,.11)
      b.animate(0,0,true,dry,0,0,29,.9,.11)
      assert(!first.stopLens.color.equals(unlit)&&second.stopLens.color.equals(unlit),'wet tyre flash')
      if(modern){
        assert(first.formulaWing.hinge.rotation.x>.3&&second.formulaWing.hinge.rotation.x===0,'shared DRS')
        const deployed=first.formulaWing,stationary=second.formulaWing
        assert(deployed.ram.scale.y!==stationary.ram.scale.y,'shared cylinder motion')
        stationary.update(1)
        for(const label of ['hinge','ram','socket']){
          const x=deployed[label],y=stationary[label]
          assert(x!==y&&x.parent!==y.parent,'shared '+label)
          x.updateMatrix();y.updateMatrix()
          assert(x.matrix.equals(y.matrix),'divergent motion '+label)
        }
        assert(!a.body.getObjectByName('drs-hose'),'unexpected detail in rival')
      }
      dispose(a.root)
      b.animate(0,0,false,wet,1,0,30,.92,.52)
      assert(!second.stopLens.color.equals(unlit),'retirement disabled light')
      if(modern)assert(second.formulaWing.hinge.rotation.x>.3,'retirement disabled DRS')
      b.animate(0,0,false,wet,0,0,30,.92,.72)
      assert(second.stopLens.color.equals(unlit),'rain light stayed on')
      dispose(b.root)
      return car.name
    })`
  },bundle:true,write:false}).outputFiles[0].text
  const browser=await chromium.launch({channel:'msedge',headless:true})
  try{
    const page=await browser.newPage()
    await page.addScriptTag({content:bundle})
    const names=await page.evaluate(()=>window.checkRivals())
    if(names.length!==5)throw Error('Expected five formula cars')
    console.log(names)
  }finally{await browser.close()}
}
check().catch(error=>{console.error(error);process.exitCode=1})
