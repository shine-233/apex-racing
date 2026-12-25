import {test} from 'node:test'
import assert from 'node:assert/strict'
import {marshalSectors,marshalRange} from '../marshal-sector-map.js'

const make=position=>({position,clear:60,caution:true,blockedUntil:0})
test('adjacent flags merge across the line and split when the severity changes',()=>{
  const first=make(900),second=make(50),clear={position:200,clear:-1}
  const sectors=marshalSectors([second,clear,first],1000)
  const at=(progress,flag='yellow',remaining)=>marshalRange(sectors,1000,progress,50,5,flag,remaining)
  assert.equal(at(850),'距区间 50 m')
  assert.equal(at(900),'区内余 300 m')
  assert.equal(at(970,'yellow',30),'至终点')
  assert.equal(at(1099.5),'区内余 101 m')
  assert.equal(at(1200),'')
  second.blockedUntil=25
  assert.equal(at(970),'区内余 80 m')
  assert.equal(at(970,'doubleYellow'),'距区间 80 m')
  assert.equal(at(970,'doubleYellow',30),'')
  assert.equal(at(1050,'doubleYellow'),'区内余 150 m')
  second.clear=5.2
  assert.equal(at(970,'doubleYellow'),'')
})
test('unlit posts have a bounded reach and identical panel sites collapse',()=>{
  const post=make(50)
  const plain=marshalSectors([post,make(50)],1000)
  assert.equal(plain.length,1)
  assert.equal(marshalRange(plain,1000,790,30,5,'yellow'),'区内余 10 m')
  assert.equal(marshalRange(plain,1000,800,30,5,'yellow'),'')
  post.lenses=[]
  const full=marshalSectors([post],1000)
  assert.equal(marshalRange(full,1000,100,30,5,'yellow'),'全圈警戒')
  assert.equal(marshalRange(full,1000,100,-3,5,'yellow'),'')
})

test('an adjacent flag clearing before arrival no longer extends the range across the timing line',()=>{
  const a=make(900),b=make(50),c=make(200),clear={position:350,clear:0}
  const sectors=marshalSectors([a,b,c,clear],1000)
  const range=(speed,remaining=Infinity,flag='yellow')=>marshalRange(sectors,1000,970,speed,5,flag,remaining)
  b.clear=7
  assert.equal(range(40),'区内余 80 m')
  assert.equal(range(80),'区内余 380 m')
  assert.equal(range(0),'区内余 80 m')
  assert.equal(range(40,30),'至终点')
  b.clear=60;b.blockedUntil=7
  assert.equal(range(40),'区内余 380 m')
  assert.equal(range(80),'区内余 80 m')
  a.blockedUntil=20
  assert.equal(range(80,Infinity,'doubleYellow'),'区内余 230 m')
  assert.equal(range(40,Infinity,'doubleYellow'),'区内余 80 m')
  assert.equal(range(80,100,'doubleYellow'),'至终点')
})

test('on the last lap the finish overrides an otherwise continuous loop',()=>{
  const all=marshalSectors([{...make(50),lenses:[]}],1000)
  assert.equal(marshalRange(all,1000,975,50,5,'yellow',25),'至终点')
  assert.equal(marshalRange(all,1000,975,50,5,'yellow',1025),'全圈警戒')
  const next=marshalSectors([make(0),{position:200,clear:0}],1000)
  assert.equal(marshalRange(next,1000,975,50,5,'yellow',25+1e-13),'')
  assert.equal(marshalRange(next,1000,975,50,5,'yellow',26),'距区间 25 m')
})
