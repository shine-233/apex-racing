import assert from 'node:assert/strict'
import {Mesh,Raycaster,Scene,Vector3} from 'three'
import {route,tracks} from './catalog.js'
import {addGbDetails} from './gb-detail.js'

const path=route(tracks.find(track=>track.id==='GB'))
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<.002,'expected '+expected+' received '+actual)
for(const quality of [.7,1.25]){
  const scene=new Scene()
  addGbDetails(scene,path,{quality})
  scene.userData.fitWoodlandRoots((x,z)=>.03*x+.06*z)
  function local(name){
    const source=scene.getObjectByName('silverstone-'+name)
    const mesh=new Mesh(source.geometry,source.material)
    return (p,d,far)=>new Raycaster(new Vector3(...p),new Vector3(...d),0,far).intersectObject(mesh)[0]?.point
  }
  const stand=local('stowe-grandstand'),bridge=local('hangar-bridge')
  for(const height of [7.32,8.97])near(stand([5.05,height,.51],[1,0,0],.5)?.x,5.3)
  for(let block=0;block<3;block++){
    const pits=local('national-pits-'+block)
    for(let k=-4;k<=4;k++){
      const z=k*5.71
      for(const offset of [-7,0,7])near(pits([-8.31,.21,z+offset*.375],[0,-1,0],.19)?.y,quality>.8?.079:.074)
      near(pits([-8.31,.21,z+.1875],[0,-1,0],.19)?.y,.074)
      for(const x of [-8.027,-7.86,-7.693])near(pits([x,.21,z-2.78],[0,-1,0],.1)?.y,quality>.8?.163:.158)
    }
  }
  for(const side of [-1,1]){
    for(const end of [-1,1])near(bridge([end*17.2,9.17,side*2.01],[-end,0,0],.5)?.x,end*(16.92+.063))
    for(let i=0;i<9;i++){
      const x=-4.82+i*1.2,h=1.06+i*.57
      for(const z of [1.22,7.79,14.36]){
        near(stand([x+.38,h+.036,side*z],[-1,0,0],.4)?.x,x+.14)
        near(stand([x+.38,h+.11,side*z],[-1,0,0],.4)?.x,x+.145)
      }
      assert.equal(stand([x,h+.23,0],[0,0,side],.86),undefined,'no seats in the central aisle')
      near(stand([x+.3,h+.012,side*.66],[0,0,side],.24)?.z,side*.774)
    }
    for(let i=0;i<=3;i++){
      const x=-6.6+1.48*i/3,y=.12+.94*i/3
      near(stand([x,y+.028,side*.96],[0,0,-side],.22)?.z,side*(.81*.95+.094))
    }
  }
  for(const mesh of scene.children)mesh.geometry.dispose()
  scene.children[0].material.dispose()
}
console.log('Silverstone bridge frames, Stowe seat rails and aisle supports sampled at both quality levels')
