import * as T from 'three'
import {roadJoints} from './road-joints.js'
import {preparePavementMicrotexture} from './pavement-microtexture.js'
import {prepareGrooves} from './surface.js'
import {raisedKerb} from './tyres.js'
export {pavementWearGLSL} from './pavement-finish.js'

// Preserve the Park–Miller sequence used by the road painter without a
// floating-point remainder per tyre texel. Fold the high bits at 2^31-1.
function generator(seed){
  return ()=>{
    const product=seed*16807
    seed=(product&2147483647)+Math.floor(product/2147483648)
    if(seed>=2147483647)seed-=2147483647
    return seed/2147483647
  }
}

// Use a different number of knots at each scale. Every field closes over a
// lap, including courses that widen or change banking at the start line.
function wearField(count,length,spacing,random){
  const knots=Math.max(2,Math.round(length/spacing))
  const values=new Float32Array(knots+1)
  for(let i=0;i<knots;i++)values[i]=random()
  values[knots]=values[0]
  return row=>{
    const phase=row*knots/count,index=Math.floor(phase),u=phase-index
    return T.MathUtils.lerp(values[index],values[index+1],u*u*(3-2*u))
  }
}

// Bake previous sessions into the existing two-channel lap atlas. Leave
// live contact physics untouched. R carries exposed mineral tone and G
// carries the rubber shared by the dry and wet materials.
function* bakePavementWear(path,wear,history,columns){
  const {track,count,step,get}=path
  let seed=Math.round(track.length*1013)
  for(const ch of track.id??'')seed=Math.imul(seed^ch.charCodeAt(0),16777619)
  const random=()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/2147483648-1
  }
  const field=spacing=>wearField(count,track.length,spacing,random)
  const lineDrift=field(64),spread=field(31),heat=field(16),polish=field(8.6)
  const resurfacing=field(174),silt=field(39),brakeBias=field(44)
  const bend=new Float32Array(count),line=new Float32Array(count)
  const reach=Math.max(1,Math.round(6/step))
  for(let row=0;row<count;row++){
    const here=get(row)
    const curve=.5*here.curve+.25*(get(row-reach).curve+get(row+reach).curve)
    // Banking supports a share of the lateral acceleration. A right turn
    // has positive curvature, transferring weight to the left tyres.
    bend[row]=Math.tanh(76*curve)*(1-Math.min(.55,Math.max(0,Math.sign(curve)*(here.bank??0))))
    line[row]=-.5*(wear[8*row]+wear[8*row+2])
  }
  const entry=Math.round(65/step)%count,turnIn=Math.round(26/step)%count,exit=Math.round(34/step)%count
  for(let row=0;row<count;row++){
    if((row&127)===127)yield
    const lateral=bend[row],load=Math.abs(lateral)
    const near=Math.abs(bend[(row+turnIn)%count]),ahead=Math.abs(bend[(row+entry)%count])
    const brake=Math.max(0,Math.max(near,.77*ahead)-load)
    const drive=Math.max(0,Math.abs(bend[(row+count-exit)%count])-load)
    const pressure=.052+.135*load+.155*brake+.066*drive
    const variance=spread(row),temperature=heat(row),streak=polish(row)
    const contact=pressure*(1+.26*temperature+.18*streak)
    const width=wear[8*row+2]-wear[8*row],pitch=width/columns
    const offset=line[row]+lineDrift(row)*(.34-.2*load)-.09*lateral
    // A row spans about three metres along the road. Preserve the mass
    // of a tyre that traverses multiple atlas columns during turn-in.
    const travel=.25*Math.abs(line[(row+1)%count]-line[(row+count-1)%count])
    const halfTrack=.807+.035*temperature
    const scatter=.48+.14*variance+.19*(1-load)+.17*drive
    const radius=scatter+travel,broad=1.41+.23*variance+travel
    const gain=contact*scatter/radius
    const tone=8*resurfacing(row)+3*silt(row)
    // Short lock-ups occur during a braking pressure spike.
    // A few centimetres of drift and unequal loads break up the pair.
    const bias=brakeBias(row),skid=Math.max(0,brake-.26)*Math.max(0,.39-streak)
    const strip=.134+travel+.5*pitch
    const base=row*columns*2
    for(let side=-1;side<=1;side+=2){
      const center=offset+side*halfTrack
      const strength=gain*(1-.36*lateral*side)
      const ink=skid*(.37+side*bias*.21)*.134/strip
      // The edge texels belong to paint, kerbs and the shoulder material.
      const start=Math.max(1,Math.floor((center-broad+width*.5)/pitch))
      const end=Math.min(columns-1,Math.ceil((center+broad+width*.5)/pitch))
      for(let column=start;column<end;column++){
        const delta=(column+.5)*pitch-width*.5-center
        const d=delta/broad,t=delta/radius
        const band=Math.max(0,1-d*d),tyre=Math.max(0,1-t*t)
        let amount=strength*(.62*band*band+.75*tyre*tyre)
        if(ink>0){
          const locked=Math.max(0,1-Math.abs(delta-.18*bias)/strip)
          amount+=(1-amount)*ink*Math.min(1,2.4*locked)
        }
        const at=base+column*2
        history[at+1]+=Math.round((255-history[at+1])*amount)
        history[at]=Math.max(1,Math.min(254,history[at]+Math.round(band*band*tone)))
      }
    }
  }
}

function* bakeHistory(path,wear,columns,passes){
  const {track,count,step}=path
  const random=generator(152923+Math.round(track.length*13))
  const history=new Uint8Array(count*columns*2)
  // Only the packed seal positions survive the bake. Adaptive detail,
  // textures and the live material belong to each new racing session.
  const joints=columns===384?roadJoints(track,count,columns,passes,{quality:1}):null
  const spacing=columns/passes,scale=columns/(2*track.width)
  const weather=distance=>wearField(count,track.length,distance,random)
  const age=weather(88),dust=weather(19)
  const paving=Array.from({length:passes},()=>({tone:weather(61),edge:weather(96),seal:weather(27),grain:weather(14)}))
  const cuts=Array.from({length:passes},()=>Math.round((random()-.5)*spacing*.17))
  const mottling=Array.from({length:31},()=>weather(8+random()*19))
  const grain=new Float32Array(mottling.length)
  const seam=Math.max(.66,scale*.033)
  const knots=new Uint8Array(columns),weights=new Float64Array(columns),margins=new Float64Array(columns)
  for(let column=0;column<columns;column++){
    const phase=column*30/columns
    knots[column]=Math.floor(phase)
    const fraction=phase-knots[column]
    weights[column]=fraction*fraction*(3-2*fraction)
    margins[column]=Math.max(0,1-Math.min(column,columns-1-column)/scale*.93)
  }
  for(let row=0;row<count;row++){
    if((row&63)===63)yield
    const base=row*columns*2
    const exposure=(age(row)-.5)*32,shoulder=4+19*dust(row)
    for(let knot=0;knot<grain.length;knot++)grain[knot]=mottling[knot](row)
    let left=0
    for(let lane=0;lane<passes;lane++){
      const strip=paving[lane],grainOffset=strip.grain(row)-.5
      const right=lane===passes-1?columns:(lane+1)*spacing+cuts[lane]+scale*((strip.edge(row)-.5)*.43+grainOffset*.052+(random()-.5)*.02)
      const value=128+exposure+(strip.tone(row)-.5)*27+grainOffset*9
      const tar=track.oval?0:strip.seal(row)*53+9
      if(joints)joints.record(row,lane,right,tar)
      // Only the final one or two columns can intersect this seal.
      const finish=Math.ceil(right)
      const seal=tar&&lane<passes-1?Math.max(left,Math.ceil(right-seam-.5)):finish
      for(let column=left;column<finish;column++){
        const knot=knots[column]
        const haze=T.MathUtils.lerp(grain[knot],grain[knot+1],weights[column])
        const joint=column<seal?0:Math.max(0,1-Math.abs(column+.5-right)/seam)
        history[base+column*2]=value+margins[column]*shoulder+(haze-.5)*35-tar*joint
      }
      left=finish
    }
  }
  // Long sections of older top coat are resurfaced in passes, with the
  // strongest repairs near braking zones. Lay these sections down once per
  // lap, below the tyre layer. The separate seed leaves tyre paths intact.
  if(!track.oval&&track.id!=='AZ'){
    const patch=generator(39209+Math.round(track.length*71))
    let repairs=0
    for(let mark=Math.floor(patch()*50);mark<count;mark+=Math.ceil((75+patch()*212)/step)){
      if((++repairs&15)===0)yield
      const load=wear[mark*8+1],side=patch()<.5?-1:1
      const start=mark-Math.round((12+load*23)/step)
      const length=Math.ceil((9+patch()*35+load*14)/step)
      const span=spacing*(.35+patch()*.65),slope=(patch()-.5)*.16
      const center=columns*(.5+side*patch()*.35),depth=14+patch()*17+load*6
      for(let i=0;i<length;i++){
        const row=(count+start+i)%count,base=row*columns*2
        const offset=center+span*slope*(i/length-.5)+patch()*1.3
        const left=offset-span*.5,right=offset+span*.5
        const amount=depth*(.90+patch()*.10)
        for(let col=Math.max(0,Math.floor(left));col<Math.min(columns,right);col++){
          const edge=Math.min(col+.5-left,right-col-.5)
          const coverage=Math.max(0,Math.min(1,edge+.5))
          const slot=base+2*col
          history[slot]=Math.max(1,history[slot]-coverage*(amount+Math.max(0,2-edge)*8))
        }
      }
    }
  }
  // Project wear into the same UV space as the paver passes. Use the true
  // width and racing line at each row, including street circuit widenings.
  const tyreScale=new Float32Array(count),line=new Float32Array(count)
  for(let row=0;row<count;row++){
    const offset=row*8
    tyreScale[row]=columns/(wear[offset+2]-wear[offset])
    line[row]=-wear[offset]*tyreScale[row]
  }
  const abrasion=generator(95817+Math.round(track.length*17))
  function trace(start,span,offset,drift,arc,width,opacity,kerbSide=0){
    for(let part=0;part<span;part++){
      const phase=part/span,row=(start+part+count)%count
      const taper=Math.min(1,phase*9,(1-phase)*4)
      const shift=offset+phase*(drift+arc*(1-phase))
      const unit=tyreScale[row],core=width*unit*.5
      const center=kerbSide?(kerbSide>0?columns-unit*shift:unit*shift):line[row]+unit*shift
      // The racing line can shift more than one tyre width in a row at
      // turn-in. Spread the same mass over its projected path to avoid dots.
      const ahead=row+1===count?0:row+1,behind=row===0?count-1:row-1
      const delta=(drift+arc*(1-2*phase))/span*unit
      const travel=kerbSide?Math.abs(delta):Math.abs((line[ahead]-line[behind])*.5+delta)
      const radius=Math.max(core,travel*.5+.5)
      const strength=opacity*taper*(.74+random()*.26)*core/radius
      if(kerbSide&&shift<.32){
        const contact=(row*columns+(kerbSide>0?columns-1:0))*2+1
        history[contact]+=(255-history[contact])*strength*T.MathUtils.smoothstep(.32-shift,0,.29)
      }
      // Keep the two outside texels reserved for paint and kerb transfers.
      const first=Math.max(1,Math.floor(center-radius)),end=Math.min(columns-1,Math.ceil(center+radius))
      for(let column=first;column<end;column++){
        const distance=Math.abs(column+.5-center)/radius
        const edge=Math.min(1,Math.max(0,(1-distance)*4))
        const shoulder=distance>.59?1:.72
        const slot=(row*columns+column)*2+1
        history[slot]+=(255-history[slot])*strength*edge*shoulder*(.71+.29*abrasion())
      }
    }
  }
  let nextStrip=96
  for(let station=0;station<count;station+=3+Math.floor(random()*9)){
    if(station>=nextStrip){nextStrip+=96;yield}
    const stress=wear[station*8+1],ahead=wear[((station+12)%count)*8+1]
    const braking=Math.max(0,ahead-stress)
    const weight=Math.min(1,stress+.93*braking)
    const runs=1+Math.round(5*weight)
    for(let run=0;run<runs;run++){
      const lock=run===0&&braking>.32
      const span=Math.ceil((lock?21+random()*38:33+random()*69)/step)
      const offset=(random()-.5)*(lock?2.7:1.74)
      const drift=(random()-.5)*(lock?.45:1.14),arc=(random()-.5)*1.73
      const intensity=lock?.69:.052+(.09+.22*random())*weight
      const axle=.73+random()*.135,tyre=.185+random()*.127
      const begin=station-Math.floor(random()*span*.6)
      for(const side of [-1,1])trace(begin,span,offset+side*axle,drift,arc,tyre,intensity*(lock&&side<0?.41:1))
    }
  }
  // Named corners include the braking and turn-in zones. Reserve their
  // existing traces before looking for less frequently clipped, unnamed bends.
  const contacts=[]
  for(const bend of track.landmarks??[]){
    if(track.oval||!Number.isFinite(bend.distance))continue
    const apex=Math.round(bend.distance/step),point=path.get(apex),side=Math.sign(point.curve)
    if(Math.abs(point.curve)<.003||!raisedKerb(track,point,bend.distance,side))continue
    contacts.push(apex)
    if((contacts.length&7)===0)yield
    const radius=1/Math.abs(point.curve)
    for(let pass=0;pass<5;pass++){
      const span=Math.ceil((23+Math.sqrt(radius)*3.3+random()*19)/step)
      const start=apex-Math.round(span*(.39+.2*random()))
      const entry=1.59+random()*1.58,drift=(random()-.5)*.93
      const cut=(.71*random()-.26-entry-.5*drift)*4
      const width=.21+random()*.12,pressure=.25+random()*.36
      trace(start,span,entry,drift,cut,width,pressure,side)
      trace(start,span,entry+1.55,drift,cut,width,pressure*.63,side)
    }
  }
  if(!track.oval){
    // Smooth over a short wheel path so a single noisy sample cannot paint
    // a tyre mark. Keep the strongest apex in a bend, including the lap seam.
    const reach=Math.max(1,Math.round(6/step)),spacing=Math.ceil(32/step)
    const turns=new Float32Array(count)
    for(let i=0;i<count;i++)turns[i]=.5*path.get(i).curve+.25*(path.get(i-reach).curve+path.get(i+reach).curve)
    for(let i=0;i<count;i++){
      if((i&255)===255)yield
      const bend=Math.abs(turns[i]),side=Math.sign(turns[i])
      if(bend<.006||turns[(i+count-1)%count]*side>=bend||turns[(i+1)%count]*side>bend)continue
      if(!raisedKerb(track,path.get(i),(i+.5)*step,side))continue
      if(contacts.some(index=>Math.min(Math.abs(i-index),count-Math.abs(i-index))<spacing))continue
      let strongest=true
      for(let j=1;j<spacing;j++){
        if(turns[(i+j)%count]*side>bend||turns[(i+count-j)%count]*side>=bend){strongest=false;break}
      }
      if(!strongest)continue
      contacts.push(i)
      const span=Math.ceil((17+Math.sqrt(1/bend)*2.3)/step)
      const pressure=.16+.19*T.MathUtils.smoothstep(bend,.006,.027)
      for(let pass=0;pass<3;pass++){
        const start=i-Math.round(span*(.42+.16*random()))
        const entry=1.2+random()*.95,drift=(random()-.5)*.75
        const cut=(.39*random()-.14-entry-.5*drift)*4
        trace(start,span,entry,drift,cut,.22+random()*.08,pressure,side)
      }
    }
  }
  yield* bakePavementWear(path,wear,history,columns)
  return {history,seals:joints?.attribute.array}
}

// Retain CPU data for just the latest course. Track layouts are immutable
// catalog objects. Weather, car, and live detail settings do not affect the
// history atlas, so they can reuse it without sharing GPU object lifetimes.
let latest,pending
const historyWidth=settings=>settings.quality>.8?384:192
const paverPasses=track=>Math.max(2,Math.round(track.width*2/4.42))
function matches(path,columns){
  return latest?.track===path.track&&latest.count===path.count&&latest.columns===columns
}

function cancelBake(){
  if(pending?.handle!=null)globalThis.cancelIdleCallback?.(pending.handle)
  pending=null
}

function* prepareHistory(path,columns){
  const {wear}=yield* prepareGrooves(path)
  if(matches(path,columns))return latest
  return {track:path.track,count:path.count,columns,
    ...(yield* bakeHistory(path,wear,columns,paverPasses(path.track)))}
}

export function prewarmPavementHistory(path,settings){
  if(!path){cancelBake();return}
  if(typeof requestIdleCallback!=='function')return
  const columns=historyWidth(settings),high=settings.quality>=2
  if(pending?.path===path&&pending.columns===columns){
    if(pending.high===high)return
    pending.high=high
    pending.chips=high?preparePavementMicrotexture():null
    if(pending.handle==null&&high)pending.handle=requestIdleCallback(pending.advance)
    return
  }
  cancelBake()
  const task=pending={path,columns,high,work:prepareHistory(path,columns),advance,
    chips:high?preparePavementMicrotexture():null}
  function advance(deadline){
    if(pending!==task)return
    task.handle=null
    const until=performance.now()+3
    try{
      while(deadline.timeRemaining()>1&&performance.now()<until){
        if(task.work){
          task.started=true
          const result=task.work.next()
          if(result.done){
            latest=result.value
            task.work=null
          }
        }else if(task.chips){
          if(task.chips.next().done)task.chips=null
        }else{
          return
        }
      }
      task.handle=requestIdleCallback(advance)
    }catch(error){
      pending=null
      console.warn('赛道路面预热失败，将在开赛时重试。',error)
    }
  }
  task.handle=requestIdleCallback(advance)
}

export function pavingHistory(path,wear,settings){
  const {track,count}=path,columns=historyWidth(settings),passes=paverPasses(track)
  // If start was clicked during groove seeding, runningSurface has already
  // finished that seed. Continue an in-flight atlas, or use the supplied
  // roadWear immediately when there has been no idle callback at all.
  const work=pending?.path===path&&pending.columns===columns&&pending.started?pending.work:null
  cancelBake()
  if(!matches(path,columns)){
    const plan=work??bakeHistory(path,wear,columns,passes)
    let result
    do{result=plan.next()}while(!result.done)
    latest={track,count,columns,...result.value}
  }
  const joints=roadJoints(track,count,columns,passes,settings)
  if(joints&&latest.seals)joints.attribute.array.set(latest.seals)
  const map=new T.DataTexture(latest.history,columns,count,T.RGFormat)
  map.wrapT=T.RepeatWrapping;map.magFilter=T.LinearFilter
  map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter
  map.anisotropy=4;map.needsUpdate=true
  return {history:map,joints}
}
