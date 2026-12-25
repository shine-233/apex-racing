import assert from 'node:assert/strict'
import {pedalPlotMarkers,pedalPlotPoint,pedalSensor} from '../pad-linearity.js'
for(const [rest,full] of [[.2,.8],[.9,.1],[.4,.5],[.6,.5]]){
  const range={rest,full,points:[null,rest+.3*(full-rest),null]}
  assert.deepEqual(pedalPlotPoint(range,rest),[30,108])
  assert.deepEqual(pedalPlotPoint(range,full),[255,8])
  for(const [index,target] of [.25,.5,.75].entries()){
    const mean=pedalSensor(target,range),pair={target,press:{mean},release:{mean}}
    const fields=pedalPlotMarkers(range,index,pair)
    assert.equal(fields.marks[0],null);assert.equal(fields.marks[2],null)
    assert.ok(Math.abs(fields.marks[1][0]-97.5)<1e-8)
    assert.equal(fields.marks[1][1],58)
    assert.equal(fields.guide,'M30 '+(108-target*100)+'H255')
    assert.equal(fields.press.split('l')[0],fields.release.split('l')[0])
    assert.ok(fields.press.endsWith('l-3.6 -6h7.2Z'))
    assert.ok(fields.release.endsWith('l-3.6 6h7.2Z'))
    assert.equal(pedalPlotMarkers(range,(index+1)%3,pair).press,'')
  }
}
assert.deepEqual(pedalPlotMarkers(null,1),{marks:[null,null,null],guide:'',press:'',release:''})
assert.equal(pedalPlotPoint({rest:.35,full:.35},.3),null)