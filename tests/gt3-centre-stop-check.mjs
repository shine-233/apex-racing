import assert from 'node:assert/strict'
import {panelGrid} from '../coachkit.js'
import {centreStop,centreStopCells,centreStopSurface} from '../gt3-centre-stop.js'

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7)
const material={graphite:{},black:{},lipstick:{},red:{}}
for(const side of [-1,1])for(const low of [false,true]){
  const meshes=[]
  const make=(geometry,material)=>{
    const mesh={geometry,material}
    meshes.push(mesh)
    return mesh
  }
  const trace=(x,station,lift)=>[side*x,.9-.14*station+.03*x*x+lift,1.686+.27*station]
  const patch=(material,columns,rows,project)=>make(panelGrid(columns,rows,project),material)
  centreStop({patch,make,trace,low,...material})
  assert.equal(meshes.length,low?2:7)
  assert.equal(meshes.filter(mesh=>mesh.material===material.red).length,1)
  for(const mesh of meshes){
    mesh.geometry.computeBoundingBox()
    const {min,max}=mesh.geometry.boundingBox
    assert.ok(side>0?min.x>0:max.x<0)
    assert.ok(max.z>min.z&&max.y>min.y)
    assert.ok([...mesh.geometry.attributes.normal.array].every(Number.isFinite))
  }
  const emitters=meshes.find(mesh=>mesh.material===material.red)
  assert.equal(emitters.name,low?'gt3-deck-stop-guide':'gt3-deck-stop-cells')
  if(!low){
    assert.equal(emitters.geometry.attributes.position.count,centreStopCells*25)
    assert.equal(emitters.geometry.index.count,centreStopCells*4*4*6)
    const skirt=meshes.find(mesh=>mesh.name==='gt3-deck-stop-skirt')
    const foot=trace(...centreStopSurface('foot',0,0))
    for(let axis=0;axis<3;axis++)near(skirt.geometry.attributes.position.array[axis],foot[axis])
  }
}

for(let index=0;index<=32;index++){
  const t=index/32
  const firstVaneInner=.073-.012*t-.011*(.68+.32*Math.sin(Math.PI*t))
  assert.ok(centreStopSurface('frame',t,1)[0]+.003<firstVaneInner)
  const left=centreStopSurface('frame',t,0)[0]
  const right=centreStopSurface('frame',t,1)[0]
  assert.ok(left>0)
  near((left+right)/2,.026)
}
for(let cell=0;cell<centreStopCells-1;cell++){
  const end=centreStopSurface('cells',1,.5,cell)[1]
  const start=centreStopSurface('cells',0,.5,cell+1)[1]
  assert.ok(start>end)
}
console.log('992 centre stop lamp geometry passed')
