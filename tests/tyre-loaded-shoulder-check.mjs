import assert from 'node:assert/strict'
import {test} from 'node:test'
import {advanceShear,slidingShear,relaxationLength,tyreCondition} from '../tyres.js'
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,a+' vs '+b)
const setup={competition:true,optimum:90}
const tyre={temperature:100,load:3200,staticLoad:3200,carcassPressureKPa:210,pressureKPa:210,
  treadWidth:.29,contactLength:.14,shearRetention:.86,wear:.5,hydro:0,pressureLoss:0,dirt:0,looseShare:0}
const hot={...tyre,innerTemp:130,outerTemp:70,innerWear:.9,outerWear:.1,shoulderBias:.6}
const cold={...hot,shoulderBias:-.6}
const mirrored={...cold,innerTemp:70,outerTemp:130,innerWear:.1,outerWear:.9}
const slide=(wheel,settings={})=>slidingShear(wheel,setup,settings,.55,10,8)
const relax=wheel=>relaxationLength(wheel,setup)
test('temperature curves resolve individual loaded shoulders across the optimum',()=>{
  near(relax(hot),.29*1.21*(1+.8*.26*(40/50)**2+.2*.16*(20/48)**2))
  near(relax(hot),relax(mirrored))
  near(slide(hot),1-.104-.025*.74-.035*.8*30/55)
  near(slide(hot),slide(mirrored))
  assert.ok(slide(hot)<slide(cold))
  const recover=w=>advanceShear(w,1,26,0,relax(w),1/120)
  assert.ok(recover(hot)<recover(cold))
  near(recover(hot),recover(mirrored))
})
test('wear toggle and low slip leave their respective terms inactive',()=>{
  near(slide(hot,{wear:false}),1-.104-.035*.8*30/55)
  near(slide({...hot,looseShare:1}),1)
  near(slidingShear(hot,setup,{},.12,10,8),1)
  near(slidingShear(hot,setup,{},-.55,10,-8),slide(hot))
})
test('uniform and incomplete samples use the single temperature and wear baselines',()=>{
  const uniform={...tyre,innerTemp:100,outerTemp:100,shoulderBias:.65,innerWear:.5,outerWear:.5}
  const partial={...tyre,innerTemp:120,innerWear:1,shoulderBias:.65}
  for(const w of [tyre,uniform,partial]){
    near(relax(w),.29*1.21*(1+.26*(10/50)**2))
    near(slide(w),1-.104-.025*.5)
    near(tyreCondition(w,90,{}),tyreCondition(tyre,90,{}))
  }
})
