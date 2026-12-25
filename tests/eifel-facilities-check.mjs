import assert from 'node:assert/strict'
import {Mesh,Raycaster,Scene,Vector3} from 'three'
import {route,tracks} from '../catalog.js'
import {addEifelDetails} from '../eifel-detail.js'

const path=route(tracks.find(track=>track.id==='DE2'))
const close=(value,expected)=>assert.ok(Math.abs(value-expected)<.002,'got '+value+', expected '+expected)
for(const quality of [.7,1.25]){
  const scene=new Scene()
  addEifelDetails(scene,path,{quality})
  function cast(name){
    const source=scene.getObjectByName('eifel-'+name)
    assert.ok(source,name)
    const mesh=new Mesh(source.geometry,source.material)
    return (origin,direction,far=5)=>new Raycaster(new Vector3(...origin),new Vector3(...direction),0,far).intersectObject(mesh)[0]?.point
  }
  const stairs=cast('brunnchen-terrace')
  for(const z of [-.43,0,.43])assert.equal(stairs([5,1.35,z],[-1,0,0],1.2),undefined,'unobstructed stair entry')
  for(let i=0;i<20;i++){
    const x=4.415-(i+.5)*1.73/4
    const h=i===0?.155:i<4?.31:.31+(i-3)*.145
    close(stairs([x,3,.11],[0,-1,0]).y,h)
  }
  const deck=cast('pflanzgarten-deck')
  for(const x of [-2.97,-2.12,-1.51,-.74,-.22,.42,1.21,1.63]){
    close(deck([x,7,.247],[0,-1,0]).y,5.61+x*.114+.082)
    close(deck([x,5,.247],[0,1,0]).y,5.61+x*.114-.082)
  }
  const camper=cast('brunnchen-camp')
  for(const side of [-1,1]){
    const at=y=>camper([-3.89+side*1.5,y,3.5],[-side,0,0],1)
    close(at(.8).x,-3.89+side*1.26)
    close(at(.923).x,-3.89+side*.9)
    close(at(1.1).x,-3.89+side*1.225)
    if(quality>.8)for(const end of [-1,1]){
      const chock=camper([-3.89+side*1.1,.13+.065,3.5+end*.54],[0,0,-end],.22)
      assert.ok(chock&&Math.abs(chock.z-3.5)>.38,'chock at either side of the axle')
    }
  }
  for(const [name,w,d,n,sign] of [['adenau-workshop',9,15.68,3,-1],['dottinger-halle',14.38,28.3,6,1]]){
    const shop=cast(name),pitch=(d-1)/n
    const depth=z=>sign*shop([sign*(w/2+1),1.332,z],[-sign,0,0],2).x-w/2
    for(let i=0;i<n;i++){
      const centre=(i-(n-1)/2)*pitch
      assert.ok(depth(centre)<-.1,'shutter recessed in bay')
      for(const side of [-1,1])close(depth(centre+side*pitch/2),0)
    }
  }
  const mast=cast('dottinger-mast'),top=9*3.74+.46
  for(const level of [top,top-7.48]){
    assert.ok(!mast([.093,level+.45,-.51],[0,-1,0],.9),'maintenance hatch remains open')
    for(const x of [-.56,.56])close(mast([x,level+.45,-.51],[0,-1,0],.9).y,level+.0005)
  }
  const dish=top-5.39
  assert.ok(mast([.047,dish,2.72],[0,0,-1],.59),'antenna front face')
  assert.ok(mast([.524,dish,.61],[0,0,1],.61),'mast cross member')
  assert.equal(deck([-3.6,4.18,1.66],[1,0,0],1.03),undefined,'open rear viewing slot')
  assert.ok(deck([-3.6,3.28,1.66],[1,0,0],1.03),'lower board wall')
  for(const tx of [-3.08,2.46]){
    const gable=camper([tx+.494,2.93,-2.15],[0,0,-1],.91)
    assert.equal(gable,undefined,'open fabric canopy gable')
    for(const sign of [-1,1]){
      const x=tx+sign*1.2,z=-4.63
      close(camper([x,4,z],[0,-1,0]).y,3.051)
      close(camper([x,2.75,z],[0,1,0]).y,3.038)
    }
  }
  if(quality>.8){
    const hoop=mast([.001,2.25,-1.2],[0,0,1],.525)
    assert.ok(hoop,'lower ladder cage hoop')
    assert.equal(mast([.001,top-7.18,-1.2],[0,0,1],.525),undefined,'platform exit gap')
  }
  const geometries=new Set(),materials=new Set()
  scene.traverse(node=>{
    if(node.geometry)geometries.add(node.geometry)
    for(const material of [].concat(node.material??[]))materials.add(material)
  })
  for(const geometry of geometries)geometry.dispose()
  for(const material of materials)material.dispose()
}
// Only spectators outside the roof receive the rain outfit.
for(const quality of [.7,1.25]){
  const geometry=(wet)=>{
    const scene=new Scene()
    addEifelDetails(scene,path,{quality,wet})
    const positions=name=>scene.getObjectByName('eifel-'+name).geometry.attributes.position.array
    const result=['brunnchen-camp','brunnchen-terrace','pflanzgarten-deck'].map(positions)
    const geometries=new Set(),materials=new Set()
    scene.traverse(node=>{
      if(node.geometry)geometries.add(node.geometry)
      for(const material of [].concat(node.material??[]))materials.add(material)
    })
    for(const item of geometries)item.dispose()
    for(const item of materials)item.dispose()
    return result
  }
  const dry=geometry(false),rain=geometry(true)
  for(const i of [0,1])assert.notDeepEqual(rain[i],dry[i],'outdoor rain hoods')
  assert.deepEqual(rain[2],dry[2],'covered spectators retain open-face caps')
}
