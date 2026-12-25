import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {BufferGeometry,Float32BufferAttribute,Group,Mesh,Raycaster,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {fitF142Column} from '../f142-column.js'

// A legacy lip, the wheel end, a lower point and the tachometer hub.
const fixture=new Group(),geometry=new BufferGeometry()
fixture.name='F142Cockpit'
const p=new Float32BufferAttribute([0,-.17689,-.562,0,-.17866,-.516,0,-.30711,-.562,0,-.143,-.583],3)
geometry.setAttribute('position',p)
geometry.setAttribute('normal',new Float32BufferAttribute([0,1,0,0,1,0,0,-1,0,0,0,1],3))
const black=new Mesh(geometry)
black.name='F142Dash_Black';fixture.add(black)
const original=p.array.slice()
fitF142Column(fixture)
assert.ok(p.getY(0)<-.189 && p.getY(0)>-.191)
assert.deepEqual(p.array.slice(3),original.slice(3))
const once=p.array.slice()
fitF142Column(fixture)
assert.deepEqual(p.array,once)

const dist=new URL('../dist/hd/',import.meta.url),manifest=new URL('manifest.json',dist)
const file=existsSync(manifest)&&JSON.parse(readFileSync(manifest,'utf8')).assets['cockpit:34']?.file
const glb=file?new URL(file,dist):new URL('../hd/cockpit-34.glb',import.meta.url)
if(existsSync(glb)){
  const bytes=readFileSync(glb)
  const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
  const column=scene.getObjectByName('F142Dash_Black')
  assert.ok(column?.isMesh)
  const wheel=scene.getObjectByName('F142WheelTrim')
  wheel.removeFromParent()
  const ray=new Raycaster(),eye=new Vector3(),target=new Vector3()
  // Same 20 x 22 mm drive window and nominal eye as cockpit.js.
  function blocked(){
    scene.updateMatrixWorld(true)
    let count=0
    for(let x=-5;x<=5;x++)for(let y=-5;y<=5;y++){
      target.set(x*.002,-.151-99*.000304+y*.0022,-.591+.00337)
      ray.far=target.length()-.00015;ray.set(eye,target.normalize())
      if(ray.intersectObject(scene,true).length)count++
    }
    return count
  }
  const before=blocked()
  fitF142Column(scene)
  const after=blocked()
  assert.equal(after,0,'458 fixed trim obstructs the gear readout')
  console.log('458 gear window blocked samples',before,'->',after,'of 121')
}
