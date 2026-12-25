import assert from 'node:assert/strict'
import {Box3,MeshBasicMaterial} from 'three'
import {gt3FireBottle} from './cockpit-gt3-safety.js'

const material=new MeshBasicMaterial(),bottle=gt3FireBottle({red:material,hardware:material,black:material,lettering:material})
bottle.updateMatrixWorld(true)
const bounds=new Box3().setFromObject(bottle)
assert.ok(bounds.min.x>.38&&bounds.max.x<.49)
assert.ok(bounds.min.y<-.42&&bounds.max.y<-.13)
assert.ok(bounds.min.z<-.1&&bounds.max.z<-.07)
assert.equal(bottle.getObjectByName('gt3-fire-bottle'),bottle)
bottle.traverse(node=>{if(node.isMesh)node.geometry.dispose()})
material.dispose()
