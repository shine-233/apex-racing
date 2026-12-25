import assert from 'node:assert/strict'
import {Mesh,Raycaster,Scene,Vector3} from 'three'
import {route,tracks} from './catalog.js'
import {addSpielbergDetails} from './spielberg-detail.js'
const path=route(tracks.find(({id})=>id==='AT'))
const stands=[['niki-lauda-stand',25.8,72.4,11,.49,8.57],['interwetten-terrace',17.8,55.6,8,.435,6.17]]
const previous=new Map()
const near=(value,target)=>assert.ok(Math.abs(value-target)<.025,'expected '+target+' received '+value)
for(const quality of [.7,1.25]){
  const scene=new Scene()
  addSpielbergDetails(scene,path,{quality,wet:false})
  assert.equal(scene.children.length,4)
  for(const [name,road] of [['rauch',-1],['rindt',1]]){
    const source=scene.getObjectByName('spielberg-'+name+'-marshal-shelter')
    const mesh=new Mesh(source.geometry,source.material)
    const cast=(x,y,z,dir)=>new Raycaster(new Vector3(x,y,z),new Vector3(...dir),0,1).intersectObject(mesh)[0]
    for(const z of [-2.75,-.92,.92,2.75]){
      near(cast(road*3,2.62,z,[-road,0,0])?.point.x,road*2.72)
      near(cast(-road*3,2.62,z,[road,0,0])?.point.x,-road*2.6)
    }
    near(cast(road*2.87,5.24,.5,[0,-1,0])?.point.y,5.03)
    near(cast(road*3,5.08,3.875,[-road,0,0])?.point.x,road*2.904)
  }
  for(const [name,width,depth,rows,rise,height] of stands){
    const source=scene.getObjectByName('spielberg-'+name)
    assert.ok(source)
    source.geometry.computeBoundingBox()
    const {min,max}=source.geometry.boundingBox
    assert.ok(min.x>=-width/2-.01&&max.x<=width/2+.01)
    assert.ok(min.z>=-depth/2-.17&&max.z<=depth/2+.17)
    const mesh=new Mesh(source.geometry,source.material)
    const cast=(origin,direction,far)=>new Raycaster(new Vector3(...origin),new Vector3(...direction),0,far).intersectObject(mesh)
    const front=width*.36,tread=width*.74/rows,levels=[]
    for(let row=0;row<rows;row++){
      const top=.22+(row+1)*rise,entry=.22+row*rise,edge=front-row*tread
      const x=edge-tread*.5
      for(const side of [-1,1]){
        const edgeAt=(h,z)=>cast([x+.45,top+h,side*z],[-1,0,0],.4)[0]?.point.x
        near(edgeAt(.11,2.5),x+.20)
        near(edgeAt(.04,1.175+.27+.13),x+.195)
      }
      for(let step=0;step<3;step++){
        const x=edge-tread*(step+.5)/3
        const y=cast([x,top+.7,.65],[0,-1,0],1.27)[0]?.point.y
        near(y,entry+(step+1)*rise/3)
        levels.push(y)
      }
      for(const z of [-1.27,1.27])near(cast([edge-tread*.53,top+.66,z],[0,-1,0],.85)[0]?.point.y,top)
    }
    for(const z of [-.66,.66])assert.equal(cast([front+1,.78,z],[-1,0,0],.92).length,0)
    assert.ok(cast([width*.5+1,height-.23,0],[-1,0,0],2).length)
    const vertices=source.geometry.attributes.position.count
    if(previous.has(name)){
      assert.deepEqual(levels,previous.get(name).levels)
      assert.ok(vertices>previous.get(name).vertices)
    }else previous.set(name,{levels,vertices})
  }
  scene.traverse(({geometry,material})=>{geometry?.dispose();material?.dispose()})
}
console.log('Spielberg stands have the same aisle profile in both render tiers')
