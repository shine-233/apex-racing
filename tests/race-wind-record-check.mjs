import assert from 'node:assert/strict'
import {raceWindRecordParts} from '../race-wind.js'

const key=settings=>['track','car','fuel',...raceWindRecordParts(settings)].join('.')
for(const settings of [{},{race:true},{race:true,raceWind:'calm'},{race:true,raceWind:'invalid'},{race:false,raceWind:'gust'}]){
  assert.equal(key(settings),'track.car.fuel')
}
for(const raceWind of ['head','tail','left','right','gust']){
  assert.equal(key({race:true,raceWind}),'track.car.fuel.wind-'+raceWind)
}
