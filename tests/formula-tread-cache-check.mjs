import assert from 'node:assert/strict'
import {BoxGeometry,Group} from 'three'
import {raceTread} from '../roadTyre.js'

const owner=new Group(),other=new Group()
let dryBuilds=0,wetBuilds=0
const dry=car=>raceTread(car,'dry',()=>{dryBuilds++;return new BoxGeometry(1,1,1)})
const wet=car=>raceTread(car,'wet',()=>{wetBuilds++;return new BoxGeometry(1,1,.7)})
let frontLeft=dry(owner),frontRight=dry(owner)
const dryPositions=frontLeft.attributes.position.array
assert.notEqual(frontLeft,frontRight)
assert.notEqual(frontLeft.attributes.position,frontRight.attributes.position)
assert.equal(frontRight.attributes.position.array,dryPositions)
assert.equal(dryBuilds,1)

function change(old,next){old.dispose();return next}
frontLeft=change(frontLeft,wet(owner))
frontRight=change(frontRight,wet(owner))
assert.equal(wetBuilds,1)
const wetPositions=frontRight.attributes.position.array
frontLeft=change(frontLeft,dry(owner))
frontRight=change(frontRight,dry(owner))
assert.equal(dryBuilds,1)
assert.equal(frontRight.attributes.position.array,dryPositions)
frontLeft=change(frontLeft,wet(owner))
frontRight=change(frontRight,wet(owner))
assert.equal(wetBuilds,1)
assert.equal(frontLeft.attributes.position.array,wetPositions)

const rival=wet(other)
assert.equal(wetBuilds,2)
assert.notEqual(rival.attributes.position.array,wetPositions)
frontLeft.dispose()
frontLeft.dispose()
frontRight.dispose()
frontLeft=wet(owner)
assert.equal(wetBuilds,3)
assert.notEqual(frontLeft.attributes.position.array,wetPositions)
frontLeft.dispose()
rival.dispose()
console.log('Formula tyres reuse compound templates through swaps and clear them after disposal.')
