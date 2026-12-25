import assert from 'node:assert/strict'
import {createSetupBank,setupDifferences} from '../race-setup-bank.js'
import {encodeVehicleSetup,decodeVehicleSetup} from '../race-tuning.js'

const data=new Map()
const storage={getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)}
const open=()=>createSetupBank(encodeVehicleSetup,decodeVehicleSetup,()=>storage)
const bank=open(),other=open()
const dry={abs:false,brakeBias:-.5,frontCamber:-.6,rearCamber:-.1,tyreFrontKPa:-2,tyreRearKPa:-4}
const wet={...dry,abs:true,tyreRearKPa:3}
assert.equal(bank.load('A'),null)
assert.equal(other.load('A'),null)
assert.equal(bank.save('A',{...dry,raceLaps:8,wet:false}),'saved')
assert.equal(bank.save('B',wet),'saved')
assert.deepEqual(bank.load('A'),dry)
assert.deepEqual(bank.load('B'),wet)
assert.equal(bank.temporary('A'),false)
assert.equal(other.save('A',wet),'conflict')
assert.deepEqual(other.load('A'),dry)
assert.deepEqual(setupDifferences(dry,other.load('B')),['abs','tyreRearKPa'])
assert.equal(other.save('A',wet),'saved')
assert.equal(bank.save('A',dry),'conflict')
assert.deepEqual(bank.load('A'),wet)
assert.deepEqual(open().load('B'),wet)
assert.equal(data.size,2)
assert.throws(()=>bank.save('C',wet),RangeError)
data.set('apex.vehicle-setup.v1.A','{')
assert.equal(bank.load('A'),null)
assert.deepEqual(bank.load('B'),wet)

let blocked=true
const temporary=createSetupBank(encodeVehicleSetup,decodeVehicleSetup,()=>{
  if(blocked)throw new Error('Storage disabled')
  return storage
})
assert.equal(temporary.save('A',dry),'session')
assert.equal(temporary.temporary('A'),true)
assert.deepEqual(temporary.load('A'),dry)
data.set('apex.vehicle-setup.v1.A',encodeVehicleSetup(wet))
blocked=false
assert.deepEqual(temporary.load('A'),dry)
assert.equal(temporary.save('A',dry),'conflict','a failed local write must not overwrite another tab when storage returns')
assert.deepEqual(temporary.load('A'),wet)
assert.equal(temporary.temporary('A'),false)

assert.equal(setupDifferences(null,dry).length,6,'an empty displayed slot differs from all fields of a newly saved packet')
assert.deepEqual(setupDifferences(dry,null),[])

let readBlocked=true,writes=0
const splitStorage={
  getItem(key){if(readBlocked)throw new Error('Cannot read');return storage.getItem(key)},
  setItem(key,value){writes++;storage.setItem(key,value)}
}
const recover=createSetupBank(encodeVehicleSetup,decodeVehicleSetup,()=>splitStorage)
assert.equal(recover.save('B',dry),'session')
assert.equal(writes,0,'an unreadable slot is never overwritten')
assert.deepEqual(recover.load('B'),dry)
readBlocked=false
assert.equal(recover.save('B',dry),'conflict')
assert.equal(writes,0)
assert.deepEqual(recover.load('B'),wet)
assert.equal(recover.save('B',dry),'saved','an explicit retry can overwrite after observing the stored packet')
assert.equal(writes,1)

readBlocked=true
const empty=createSetupBank(encodeVehicleSetup,decodeVehicleSetup,()=>splitStorage)
data.delete('apex.vehicle-setup.v1.A')
assert.equal(empty.save('A',dry),'session')
readBlocked=false
assert.equal(empty.save('A',dry),'saved','a temporary packet can be saved when the recovered slot is empty')
assert.deepEqual(empty.load('A'),dry)
