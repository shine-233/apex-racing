import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
const entry=fileURLToPath(new URL('./lap-results.js',import.meta.url))
const {outputFiles}=await build({entryPoints:[entry],bundle:true,write:false,format:'esm'})
const module=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))
const cue=module.practiceBrakeCueText
assert.equal(cue(42.1,180,7),' · 上次有效 #7刹车 43 m','rounds remaining route distance up and names its attempt')
assert.equal(cue(42.1,180,undefined),' · 上次有效刹车 43 m','labels the sequential best attempt without a redundant number')
assert.equal(cue(100,180,2),' · 上次有效 #2刹车 100 m','includes the outer edge of the display window')
assert.equal(cue(100.01,180,2),'','hides a reference beyond 100 metres')
assert.equal(cue(42,42,2),'','hides a point at or beyond the corner')
assert.equal(cue(0,180,2),'','hides a point that has already been reached')
assert.equal(cue(Infinity,180,2),'','hides invalid reference data')
assert.equal(cue(25,Infinity,2),'','an unknown turn has no marker')
assert.equal(cue(25,120,2,20),'','wait until the timing line for a later marker')
assert.equal(cue(25,120,2,25),'','the timing line takes priority')
assert.equal(cue(25,120,2,40),cue(25,120,2),'a marker on the near side of the line remains visible')

const conditions={wet:true,assist:false,stability:true,damage:true,wear:false}
assert.equal(module.practiceConditions(conditions),13,'existing practice keys keep their original condition value')
assert.equal(module.practiceConditions({...conditions,fuelSimulation:true},null),13,'electric vehicles keep the existing condition value')
assert.equal(module.practiceConditions(conditions,{enabled:true}),45,'active combustion fuel simulation uses an isolated condition value')
assert.equal(module.practiceConditions(conditions,{enabled:true,litres:0}),45,'fuel level itself does not change the session condition')
const cooling={...conditions,engineThermalSimulation:true}
assert.equal(module.practiceConditions(cooling,null,{cyl:0}),13,'electric cars keep the same condition when engine cooling is enabled')
assert.equal(module.practiceConditions(cooling,null,{cyl:6}),77,'engine cooling gets an independent practice condition')
assert.equal(module.practiceConditions(cooling,{enabled:true},{cyl:6}),109,'fuel and engine cooling can both be enabled')
