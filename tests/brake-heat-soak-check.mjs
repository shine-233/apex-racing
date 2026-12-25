import assert from "node:assert/strict"
import {test} from "node:test"
import {brakeCooling,brakeSystem} from "../brakes.js"

const ambient=24
const sim=(speed=0,brakes=brakeSystem({id:37,type:"S"}))=>({
  speed,setup:{brakes,roadTemperature:ambient},settings:{wet:false}
})
const wheel=(brakeTemp=480,extras={})=>({
  front:true,brakeTemp,temperature:ambient,rollingSpeed:0,rimSpeed:0,
  brakeHeat:0,suspensionDamage:0,load:4000,staticLoad:4000,water:0,...extras
})
const advance=(state,corner,seconds)=>{
  for(let i=0;i<seconds*120;i++)brakeCooling(state,1/120,corner)
}

test("a hot disc continues to heat its caliper after stopping",()=>{
  const stopped=sim(),corner=wheel()
  advance(stopped,corner,5)
  const early=corner.caliperTemp
  advance(stopped,corner,20)
  assert.ok(early>ambient)
  assert.ok(corner.caliperTemp>early)
  assert.ok(corner.brakeTemp<480)
  assert.ok(corner.caliperTemp<corner.brakeTemp)
})

test("vehicle airflow cools the caliper with the wheel locked",()=>{
  const stopped=wheel(80,{caliperTemp:100}),moving={...stopped}
  advance(sim(),stopped,10)
  advance(sim(40),moving,10)
  assert.ok(moving.caliperTemp<stopped.caliperTemp)
})

test("a warmer caliper transfers heat back to a cooler disc",()=>{
  const stopped=sim(),cool=wheel(70,{caliperTemp:70}),warm=wheel(70,{caliperTemp:110})
  advance(stopped,cool,1)
  advance(stopped,warm,1)
  assert.ok(warm.brakeTemp>cool.brakeTemp)
  assert.ok(warm.caliperTemp<110)
})

test("ambient is stable and a rear drum does not create a caliper state",()=>{
  const cold=wheel(ambient),drum=wheel(350,{front:false})
  advance(sim(),cold,1)
  advance(sim(0,brakeSystem({id:58,type:"B"})),drum,1)
  assert.equal(cold.caliperTemp,ambient)
  assert.equal(cold.brakeTemp,ambient)
  assert.equal(drum.caliperTemp,undefined)
  assert.ok(drum.brakeTemp<350)
})
