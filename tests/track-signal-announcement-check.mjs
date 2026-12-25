import assert from 'node:assert/strict'
import {trackSignalMessages} from '../track-signal-announcement.js'

const sim={progress:95,speed:20,clock:4,slowZoneDistance:progress=>200-progress}
const first=trackSignalMessages(sim,'nextSlow')
const later=trackSignalMessages({...sim,progress:114},'nextSlow')
assert.match(first.label,/110 m/)
assert.match(later.label,/90 m/)
assert.equal(later.announcement,first.announcement)
assert.match(first.announcement,/前方慢行区/)
assert.match(trackSignalMessages(sim,'slow80').announcement,/限速 80 km\/h/)
assert.match(trackSignalMessages({...sim,speed:24},'slow80').announcement,/超速/)
assert.match(trackSignalMessages({...sim,cautionAt:()=>'fullCourse'},'yellow').announcement,/全场黄旗/)
assert.match(trackSignalMessages(sim,'blue',true).announcement,/蓝旗.*逆向行驶/)
assert.equal(trackSignalMessages(sim,'',false,true).announcement,'最后一圈')
assert.deepEqual(trackSignalMessages({...sim,finished:true},'yellow'),{label:'',announcement:''})
