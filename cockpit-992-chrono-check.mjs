import assert from 'node:assert/strict'
import {Mesh,MeshBasicMaterial,Raycaster,Vector3} from 'three'
import {chrono992} from './cockpit-992-chrono.js'

const finish=new MeshBasicMaterial()
const parts=Object.values(chrono992()).flat().map(g=>new Mesh(g,finish))
const forward=new Vector3(0,0,-1)
const probe=(x,y)=>new Raycaster(new Vector3(x,y,.1),forward).intersectObjects(parts)[0]
assert.ok(probe(0,.047).point.z>.051)
assert.equal(probe(0,-.047),undefined)
for(const side of [-1,1]){
  assert.ok(probe(side*.055,-.036).point.z>.04)
  assert.ok(probe(side*.043,0).point.z>.043)
  assert.ok(probe(side*.0406,0).point.z>.0445)
  assert.ok(probe(side*.038,0).point.z>.045)
}
// Sweep the entire hand out to the end of its luminous tip from the eye.
const eye=new Vector3(-.399,.043,.647).applyAxisAngle(new Vector3(0,1,0),.19)
for(let second=0;second<60;second++){
  const a=second*Math.PI/30
  const tip=new Vector3(.0325*Math.sin(a),.0325*Math.cos(a),.047).sub(eye)
  const span=tip.length()
  assert.equal(new Raycaster(eye,tip.normalize(),0,span).intersectObjects(parts).length,0)
}
for(const part of parts)part.geometry.dispose()
finish.dispose()
