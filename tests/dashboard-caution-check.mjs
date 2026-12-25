import assert from 'node:assert/strict'
import {cautionLabel,compactHazard} from '../dashboard.js'

const sim={
  trackSignal:'yellow',progress:100,speed:20,clock:5,settings:{race:false},
  path:{track:{length:1000}},
  cautionAt:(progress,speed,clock)=>progress===100&&speed>0&&clock===5?'fullCourse':'yellow'
}
const fullCourse='FULL COURSE YELLOW'
assert.equal(cautionLabel(sim,''),fullCourse)
assert.equal(sim.trackSignal,'yellow')
assert.equal(cautionLabel({...sim,clock:6},''),'YELLOW')
assert.equal(cautionLabel({...sim,trackSignal:'doubleYellow'},''),'DBL YELLOW')
assert.equal(cautionLabel({...sim,trackSignal:'green'},''),'GREEN')
assert.equal(cautionLabel({...sim,finished:true},''),'')

const inZone={...sim,slowZoneDistance:()=>0}
assert.equal(cautionLabel(inZone,''),`${fullCourse} · LIMIT 80`)
assert.equal(cautionLabel({...inZone,speed:25},''),`${fullCourse} · OVER 80`)
const approaching={...sim,slowZoneDistance:(_progress,preview)=>preview?0:48.2}
assert.equal(cautionLabel(approaching,''),`${fullCourse} · 80 IN 49 m`)
assert.equal(cautionLabel({...approaching,trackSignal:'green'},''),'GREEN')
assert.equal(cautionLabel(approaching,'WRONG WAY'),fullCourse)

assert.equal(compactHazard('',fullCourse,[])[0],'FCY')
assert.equal(compactHazard('',cautionLabel(inZone,''),[])[0],'FCY')
assert.equal(compactHazard('',cautionLabel({...inZone,speed:25},''),[])[0],'>80')
assert.equal(compactHazard('WRONG WAY',fullCourse,[])[0],'WRONG WAY')
assert.equal(compactHazard('','DBL YELLOW',[])[0],'DBL YEL')
assert.equal(compactHazard('','YELLOW',[])[0],'YELLOW')

const blue={...sim,settings:{race:true},trackSignal:'blue',cautionAt:()=>''}
assert.equal(cautionLabel(blue,''),'BLUE FLAG')
assert.equal(cautionLabel({...blue,finished:true},''),'')
assert.equal(cautionLabel(blue,'WRONG WAY'),'')
assert.equal(cautionLabel({...inZone,...blue},''),'LIMIT 80')
assert.equal(cautionLabel({...blue,settings:{race:false},slowZoneDistance:approaching.slowZoneDistance},''),'80 IN 49 m')
assert.equal(compactHazard('','BLUE FLAG',[])[0],'BLUE FLAG')
assert.equal(compactHazard('','BLUE FLAG',[{word:'LOSS'}])[0],'LOSS')

const chequered={...blue,trackSignal:'chequered'}
assert.equal(cautionLabel(chequered,''),'CHEQUERED FLAG')
assert.equal(cautionLabel({...chequered,finished:true},''),'')
assert.equal(cautionLabel(chequered,'WRONG WAY'),'')
assert.equal(cautionLabel({...inZone,...chequered},''),'LIMIT 80')
assert.equal(cautionLabel({...chequered,settings:{race:false},slowZoneDistance:approaching.slowZoneDistance},''),'80 IN 49 m')
assert.equal(compactHazard('','CHEQUERED FLAG',[])[0],'CHEQUERED')
assert.equal(compactHazard('','CHEQUERED FLAG',[{word:'LOSS'}])[0],'LOSS')
