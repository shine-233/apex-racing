import assert from 'node:assert/strict'
import * as T from 'three'
import {assemblyArchive,channelArchive} from './bpycar_archive.js'

// Same values in different backing arrays and nonzero-offset subarrays
// must share storage, with exact bit patterns including negative zero.
const store=channelArchive()
const values=new Float32Array([42,1,2,3,0,90]).subarray(1,5)
assert.equal(store.put(values),0)
assert.equal(store.put(values.slice()),0)
const distinct=new Float32Array([1,2,3,-0])
assert.equal(store.put(distinct),16)
assert.equal(store.put(values.subarray(0,2)),32)
const packed=new Float32Array(await store.pack().arrayBuffer())
assert.deepEqual(packed,new Float32Array([1,2,3,0,1,2,3,-0,1,2]))

// No canvas is involved in this synthetic test. A separate authored mesh
// with the same vertex coordinates must retain its own Blender edit identity.
globalThis.HTMLCanvasElement=class {}
const archive=assemblyArchive(()=> 'Coachwork',{shiftLight:()=>undefined})
const shape=new T.BoxGeometry(),trim=shape.clone(),paint=new T.MeshStandardMaterial()
trim.attributes.uv.setX(0,.123)
const pair=new T.InstancedMesh(shape,paint,2)
const transform=new T.Matrix4().makeTranslation(0,1,2)
pair.setMatrixAt(0,transform)
pair.setMatrixAt(1,transform.makeTranslation(3,4,5))
archive.walk(pair,null,null,{paint})
archive.walk(new T.Mesh(trim,paint),null,null,{paint})
const [first,second,third]=archive.parts
assert.equal(first.mesh,second.mesh)
assert.notEqual(first.mesh,third.mesh)
for(const field of ['vertices','normals','indices'])assert.equal(first[field],third[field])
assert.notEqual(first.uv,third.uv)
assert.deepEqual(first.matrix.slice(12,15),[0,1,2])
assert.deepEqual(second.matrix.slice(12,15),[3,4,5])
assert.deepEqual(archive.finish(),{images:0,blocks:1})
console.log('Blender assembly channels and instancing OK')
