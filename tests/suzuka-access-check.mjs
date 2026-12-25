import assert from 'node:assert/strict'
import {Mesh,Raycaster,Scene,Vector3} from 'three'
import {route,tracks} from '../catalog.js'
import {addSuzukaDetails} from '../suzuka-detail.js'
const path=route(tracks.find(track=>track.id==='JP'))
const equal=(actual,expected)=>assert.ok(Math.abs(actual-expected)<.001,actual+' versus '+expected)
for(const quality of [.7,1.25]){
  const scene=new Scene()
  addSuzukaDetails(scene,path,{quality})
  const local=name=>{const m=scene.getObjectByName('suzuka-'+name);return new Mesh(m.geometry,m.material)}
  const down=(object,x,z,h=4.4)=>new Raycaster(new Vector3(x,h,z),new Vector3(0,-1,0),0,5).intersectObject(object)[0]?.point.y
  const stairs=local('s-curves-deck'),shelter=local('130r-shelter')
  for(let i=0;i<17;i++)for(const x of [1.99,2.36,2.7]){
    const z=2.22-3.9*(i+.5)/17
    equal(down(stairs,x,z),3.15*(i+1)/18)
  }
  for(const x of [1.37,1.72,2.36])equal(down(stairs,x,-2.2),3.15)
  equal(down(shelter,-2.545,0),.16)
  for(let step=0;step<=9;step++)for(const z of [-.42,0,.42]){
    const x=-2.325+.39*(step+.5)
    equal(down(shelter,x,z),.32+step*.53/3)
  }
  for(let row=0;row<4;row++)for(const side of [-1,1])for(let i=0;i<10;i++){
    const x=-1.74+1.17*row,z=side*(.6+.651*(i+.5))
    equal(down(shelter,x,z,3.47),.32+.53*row+.305)
  }
  const material=new Set()
  scene.traverse(o=>{o.geometry?.dispose();if(o.material)material.add(o.material)})
  for(const m of material)m.dispose()
}
