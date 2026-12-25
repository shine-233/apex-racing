const clamp01=value=>Math.min(1,Math.max(0,value))

export function wheelRubberTransfer(path){
  const {step,count}=path,states=new WeakMap()
  const rowAt=station=>Math.floor(station/step)
  const wrap=row=>((row%count)+count)%count
  return function transfer(driver,station,heading,resetSerial,deposit){
    if(!Number.isFinite(station)||!Number.isFinite(driver.side))return
    let state=states.get(driver)
    if(!state){state={wheels:[]};states.set(driver,state)}
    const restart=state.resetSerial!==resetSerial
    state.resetSerial=resetSerial
    const angle=Number.isFinite(heading)?heading:0
    const cosine=Math.cos(angle),sine=Math.sin(angle),curve=driver.road?.curve??0
    const moving=Math.abs(driver.speed??0)>=4
    for(let index=0;index<driver.wheels.length;index++){
      const wheel=driver.wheels[index],last=state.wheels[index]??={active:false}
      const {arm=0,offset=0}=wheel
      const along=arm*cosine-offset*sine
      const center=driver.side+arm*sine+offset*cosine-.5*curve*along*along
      const radius=Math.min(.29,Math.max(.075,(wheel.treadWidth??.26)*.52))
      // Positive bias loads the inside shoulder on both sides of the car.
      const across=center-(wheel.side??Math.sign(offset))*radius*(wheel.shoulderBias??0)*.33
      const position=station+along,row=rowAt(position)
      const supported=moving&&!wheel.airborne&&wheel.load>0&&wheel.contactArea!==0
      const pavement=1-clamp01((wheel.looseShare??0)+(wheel.runoffShare??0)+(wheel.paverShare??0)+(wheel.curbShare??0))
      const scrub=clamp01(Math.max((Math.abs(wheel.slipRatio??0)-.036)*2.25,(Math.abs(wheel.slipAngle??0)-.018)*3.5))
      const load=supported?Math.min(1.65,wheel.load/Math.max(1,wheel.staticLoad??wheel.load)):0
      const amount=pavement*load*(1-clamp01(wheel.dirt??0)*.68)*(2.4+16*scrub)
      if(amount>=.5){
        const span=row-last.row
        const continuous=!restart&&last.active&&Math.abs(position-last.position)<=Math.max(9,step*3)&&Math.abs(across-last.across)<4
        if(!continuous){
          // A small bounce must not count as another traversal of the same row.
          if(restart||last.stamped!==row||Math.abs(across-last.lateral)>radius*2)deposit(wrap(row),across,radius,amount)
          last.stamped=row;last.lateral=across
        }
        else if(span){
          const direction=Math.sign(span)
          for(let crossed=last.row+direction;crossed!==row+direction;crossed+=direction){
            const boundary=(crossed+(direction<0?1:0))*step
            const phase=clamp01((boundary-last.position)/(position-last.position))
            const lateral=last.across+(across-last.across)*phase
            deposit(wrap(crossed),lateral,radius,last.amount+(amount-last.amount)*phase)
            last.stamped=crossed;last.lateral=lateral
          }
        }
      }
      if(restart&&amount<.5)last.stamped=undefined
      last.active=amount>=.5;last.amount=amount;last.row=row;last.position=position;last.across=across
    }
  }
}
