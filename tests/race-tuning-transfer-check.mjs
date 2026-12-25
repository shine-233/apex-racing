import assert from 'node:assert/strict'
import {encodeVehicleSetup,decodeVehicleSetup,assessVehicleSetupImport,clampRaceTuningValue} from '../race-tuning.js'

const vehicle={abs:false,brakeBias:1.5,tyreFrontKPa:5,tyreRearKPa:-2,frontCamber:-.6,rearCamber:.1}
const serialized=encodeVehicleSetup({...vehicle,raceLaps:18,rivalsCount:7,wet:true})
assert.deepEqual(decodeVehicleSetup(serialized),vehicle)
const tagged=encodeVehicleSetup(vehicle,47)
assert.deepEqual(decodeVehicleSetup(tagged,47),vehicle)
assert.equal(decodeVehicleSetup(tagged,33),null)
assert.deepEqual(decodeVehicleSetup(tagged),vehicle,'a tagged file remains inspectable without an active vehicle')
assert.deepEqual(assessVehicleSetupImport(tagged,47),{status:'ready',setup:vehicle})
assert.deepEqual(assessVehicleSetupImport(tagged,33),{status:'wrong-car',carId:47})
assert.deepEqual(assessVehicleSetupImport(tagged),{status:'wrong-car',carId:47})
assert.deepEqual(assessVehicleSetupImport(serialized),{status:'ready',setup:vehicle})
assert.deepEqual(assessVehicleSetupImport(JSON.stringify({version:2,carId:47,setup:vehicle}),33),{status:'invalid'})
assert.deepEqual(assessVehicleSetupImport(JSON.stringify({version:1,carId:-1,setup:vehicle}),33),{status:'invalid'})
assert.deepEqual(assessVehicleSetupImport(JSON.stringify({version:1,carId:47,setup:{...vehicle,abs:'off'}}),33),{status:'invalid'})
const stock=decodeVehicleSetup(encodeVehicleSetup({}))
assert.deepEqual(stock,{abs:true,brakeBias:0,tyreFrontKPa:0,tyreRearKPa:0,frontCamber:0,rearCamber:0})
for(const text of ['', 'null','{}','[]','x'.repeat(4097),serialized.replace('"version":1','"version":2')]){
  assert.equal(decodeVehicleSetup(text),null)
}
for(const invalid of [{tyreFrontKPa:-26},{brakeBias:1.25},{abs:'false'},{rearCamber:null},{wet:true},{vehicleId:23}]){
  assert.equal(decodeVehicleSetup(JSON.stringify({version:1,setup:{...vehicle,...invalid}})),null)
}
assert.equal(decodeVehicleSetup(JSON.stringify({version:1,carId:-1,setup:vehicle})),null)
assert.equal(decodeVehicleSetup(JSON.stringify({version:1,carId:47,setup:vehicle,weather:'wet'})),null)
assert.equal(clampRaceTuningValue('raceLaps','  '),3)
assert.equal(clampRaceTuningValue('raceLaps',[]),3)
