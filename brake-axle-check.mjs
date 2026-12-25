import assert from 'node:assert/strict'
import {brakeAxleDemand,dynamicBrakeBias,availableBrakeDeceleration} from './brakes.js'

assert.deepEqual(brakeAxleDemand(6000,0.64,6000,5000,1),[3840,2160])
assert.deepEqual(brakeAxleDemand(6000,0.8,3000,5000,1),[3000,3000])
assert.deepEqual(brakeAxleDemand(6000,0.6,1200,1700,1),[1200,1700])
assert.deepEqual(brakeAxleDemand(-2,0.6,1200,1700,1),[0,0])
assert.deepEqual(brakeAxleDemand(6000,0.6,1200,1700,0.5),[600,850])
assert.deepEqual(brakeAxleDemand(1000,2,1000,1000,1),[1000,0])
assert.deepEqual(brakeAxleDemand(1000,-1,1000,1000,1),[0,1000])
const service=[0,0]
assert.equal(brakeAxleDemand(6000,0.3,5200,900,1,service),service)
assert.deepEqual(service,[5100,900])
assert.equal(brakeAxleDemand(0,0.3,5200,900,1,service),service)
assert.deepEqual(service,[0,0])
// Bias and deceleration are sums and square roots of decimals; compare them to 1e-12.
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-12,`${actual} !== ${expected}`)
near(dynamicBrakeBias(6000,4000,0.5,0),0.615)
near(dynamicBrakeBias(4000,6000,0.5,0),0.415)
near(dynamicBrakeBias(0,0,0.52,0),0.535)
assert.equal(dynamicBrakeBias(9500,500,0.5,0.1),0.782)
assert.equal(dynamicBrakeBias(500,9500,0.5,-0.2),0.362)
assert.equal(availableBrakeDeceleration(6,1,0,0),6)
near(availableBrakeDeceleration(6,1,0.8,0),3.6)
assert.ok(Math.abs(availableBrakeDeceleration(6,0.73,0.5,-0.1)-(6*0.73*Math.sqrt(0.75)-0.981))<1e-12)
assert.equal(availableBrakeDeceleration(0,1,1,-0.4),0.1)
console.log('Brake bias, axle support and slope-aware stopping passed')
