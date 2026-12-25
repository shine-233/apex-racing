import assert from 'node:assert/strict'
import {Mesh,Raycaster,Scene,Vector3} from 'three'
import {route,tracks} from '../catalog.js'
import {addEifelDetails} from '../eifel-detail.js'

const path=route(tracks.find(track=>track.id==='DE2'))
const near=(a,b)=>assert.ok(Math.abs(a-b)<.0015, a+' != '+b)
const deck=7.785,edge=24.69,pitch=2*edge/30
for(const quality of [.7,1.25]){
  const scene=new Scene()
  addEifelDetails(scene,path,{quality})
  const bridge=scene.getObjectByName('eifel-aremberg-bridge')
  assert.ok(bridge?.isMesh)
  const component=new Mesh(bridge.geometry,bridge.material)
  const ray=(origin,dir,far)=>new Raycaster(new Vector3(...origin),new Vector3(...dir),0,far).intersectObject(component)[0]?.point
  for(const sign of [-1,1]){
    const fromDeck=(x,y)=>ray([x,y,sign*4.9],[0,0,sign],.6)
    for(let i=0;i<=30;i++){
      const x=-edge+i*pitch
      near(Math.abs(fromDeck(x,deck+.11).z),5.24-.0405)
      near(ray([x+.067,deck+.1,sign*5.24],[0,-1,0],.2).y,deck+.036)
    }
    for(let i=0;i<30;i++){
      const x=-edge+(i+.5)*pitch
      near(Math.abs(fromDeck(x,deck+1.041).z),5.24-.062-.039)
      assert.equal(fromDeck(x,deck+.19),undefined,'clear opening above the kerb')
    }
    if(quality>.8){
      near(ray([.065,deck+.11,sign*5.24+.078],[0,-1,0],.1).y,deck+.054)
      for(const i of [6,12,18,24]){
        near(Math.abs(fromDeck(-edge+i*pitch,deck+1.041).z),5.24-.062-.046)
      }
    }
    assert.equal(fromDeck(edge+.18,deck+1.041),undefined,'rails end at the existing span')
  }
  near(ray([.82,0,0],[0,1,0],8).y,6.005)
  const geometries=new Set(),materials=new Set()
  scene.traverse(node=>{
    if(node.geometry)geometries.add(node.geometry)
    for(const material of [].concat(node.material??[]))materials.add(material)
  })
  for(const geometry of geometries)geometry.dispose()
  for(const material of materials)material.dispose()
}
