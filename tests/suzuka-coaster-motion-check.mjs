import assert from 'node:assert/strict'
import {CatmullRomCurve3,Vector3} from 'three'
import {coasterMotion} from '../suzuka-coaster-motion.js'

const curve=new CatmullRomCurve3([[0,0,-34],[15,0,-34],[29,8,-15],[30,16,2],[16,9,27],
  [0,5,32],[-20,6,29],[-30,2,0],[-27,1,-22],[-15,0,-34]].map(a=>new Vector3(...a)),true)
const {distance,period}=coasterMotion(curve,4,2.34),length=curve.getLength()
assert(Number.isFinite(period)&&period>length/17&&period<length/3.4)
assert.equal(distance(0),0)
assert.equal(distance(NaN),0)
assert(Math.abs(distance(.1)-.34)<1e-7)
assert(Math.abs(length-distance(-.1)-.34)<1e-7)
let previous=0,high=0,low=Infinity,lastSpeed=3.4
const dt=period/4096
for(let i=1;i<4096;i++){
  const arc=distance(dt*i),speed=(arc-previous)/dt
  assert(arc>previous&&arc<length)
  assert(speed>=3.4-1e-6&&speed<=17+1e-6)
  assert(Math.abs(distance(dt*i+17*period)-arc)<1e-7,'clock jumps preserve the ride phase')
  assert(speed-lastSpeed<=4.901*dt&&lastSpeed-speed<=3.901*dt,'bounded acceleration')
  high=Math.max(high,speed);low=Math.min(low,speed)
  lastSpeed=speed;previous=arc
}
assert(high>12&&low<3.41)
