import {pedalReturnSession,readPedalReturn} from './pedal-return.js'

export const pedalReturnMarks=Object.freeze([.25,.5,.75])

// A new input or calibration invalidates all observations. Switching marks
// disarms the previous approach without discarding its confirmed readings.
export function pedalReturnReview(fraction){
  const sessions=pedalReturnMarks.map(()=>pedalReturnSession(fraction))
  const records=pedalReturnMarks.map(()=>null)
  let field,range,index=-1
  const selected=()=>sessions[index]
  return {
    reset(){
      for(const session of sessions)session.clear()
      records.fill(null);field=range=undefined;index=-1
    },
    select(nextField,nextRange,nextIndex){
      if(nextField!==field||nextRange!==range)this.reset()
      else if(nextIndex===index)return false
      else selected()?.disarm()
      field=nextField;range=nextRange;index=nextIndex
      return true
    },
    disarm(){selected()?.disarm()},
    clear(){
      selected()?.clear()
      if(selected())records[index]=null
    },
    current(){return records[index]??null},
    summary(){return selected()?.summary()??''},
    update(reading,now,record){
      const next=selected()?.update(field,range,pedalReturnMarks[index],reading,now,record)
      if(next?.saved)records[index]=selected().pair()
      return next??{prompt:''}
    },
    comparisons(){
      return records.map((record,i)=>({position:pedalReturnMarks[i],measurement:record&&readPedalReturn(range,record,fraction)}))
    }
  }
}

