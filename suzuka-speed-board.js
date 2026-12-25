import {BufferGeometry,Color,Float32BufferAttribute,Uint16BufferAttribute,Mesh,MeshBasicMaterial} from 'three'
import {displayedTrackSignal} from './race-caution.js'

// Five-row LED glyphs. Consecutive illuminated pixels form a single strip.
const glyphs={
  '0':[7,5,5,5,7],'1':[2,6,2,2,7],'2':[7,1,7,4,7],'3':[7,1,7,1,7],
  '4':[5,5,7,1,1],'5':[7,4,7,1,7],'6':[7,4,7,5,7],'7':[7,1,1,1,1],
  '8':[7,5,7,5,7],'9':[7,5,7,1,7],'-':[0,0,7,0,0],
  K:[5,5,6,5,5],M:[17,27,21,17,17],'/':[1,1,2,4,4],H:[5,5,7,5,5],
  F:[7,4,6,4,4],C:[7,4,4,4,7],Y:[5,5,2,2,2],S:[7,4,7,1,7],
  L:[4,4,4,4,7],O:[7,5,5,5,7],W:[17,17,21,27,17],
  R:[6,5,6,5,5],E:[7,4,6,4,7],N:[17,25,21,19,17],G:[7,4,5,5,7],
  X:[5,5,2,5,5],T:[7,2,2,2,2],
  B:[6,5,6,5,6],U:[5,5,5,5,7],D:[6,5,5,5,6]
}
const warnings={yellow:'YELLOW',doubleYellow:'2 YELLOW',fullCourse:'FCY',slow80:'SLOW 80',nextSlow:'NEXT 80',green:'GREEN',blue:'BLUE',chequered:'finish'}
const amber=0xffc227,white=0xf0f7f6

// Bake all glyphs once. A single small index buffer selects the active
// strips, so frame updates never rasterise a canvas or rebuild the vertices.
function buildDisplay(){
  const positions=[],colors=[],indices=[]
  function strip(x,y,w,h,color){
    const i=positions.length/3
    positions.push(x,y,0,x+w,y,0,x+w,y+h,0,x,y+h,0)
    for(let k=0;k<4;k++)colors.push(...color)
    indices.push(i,i+1,i+2,i,i+2,i+3)
  }
  const width=c=>c===' '?1:(c==='W'||c==='M'||c==='N'?5:3)
  function label(text,cx,cy,pitch,height,tint){
    const start=indices.length,color=new Color(tint).toArray()
    const n=Array.from(text).reduce((sum,c)=>sum+width(c)+1,-1)
    let x=cx-n*pitch*.5
    for(const c of text){
      const columns=width(c),rows=glyphs[c]
      if(rows)for(let j=0;j<5;j++){
        let from=-1
        for(let i=0;i<=columns;i++){
          if(i<columns&&(rows[j]&(1<<(columns-1-i)))){
            if(from<0)from=i
          }else if(from>=0){
            strip(x+from*pitch,cy+(1.52-j)*height,(i-from-.065)*pitch,height*.94,color)
            from=-1
          }
        }
      }
      x+=(columns+1)*pitch
    }
    return indices.slice(start)
  }
  const digits=[-2.89,0,2.89].map(x=>{
    const table=new Map([[' ',[]]])
    for(const c of '0123456789-')table.set(c,label(c,x,4.87,.71,.669,white))
    return table
  })
  const captions=new Map()
  for(const text of ['KM/H',...Object.values(warnings)]){
    if(text==='finish')continue
    const tint=text==='GREEN'?0x5ef692:text==='BLUE'?0x69b9ff:text==='KM/H'?0x85cee7:amber
    captions.set(text,label(text,0,7.46,.296,.25,tint))
  }
  const first=indices.length
  for(let row=0;row<2;row++)for(let i=row;i<14;i+=2){
    strip((i-7)*.642,7.46+(row-1)*.64,.642,.64,[1,1,1])
  }
  captions.set('finish',indices.slice(first))
  // At a distance letters have too few pixels to distinguish yellow from
  // double yellow. Match the count of the flag panels, without flashing.
  const flags=new Map()
  for(const [text,tint,count] of [['YELLOW',amber,1],['2 YELLOW',amber,2],
      ['FCY',amber,1],['GREEN',0x5ef692,1],['BLUE',0x69b9ff,1]]){
    const start=indices.length,color=new Color(tint).toArray()
    for(let i=0;i<count;i++)strip(i*4.8-4.55,3.28,count===2?4.3:9.1,3.19,color)
    flags.set(text,indices.slice(start))
  }
  const limit=label('80',0,4.87,.76,.669,amber)
  flags.set('SLOW 80',limit)
  flags.set('NEXT 80',limit)
  // Retain a single unambiguous limit on approach and inside the zone.
  // Two inward chevrons appear only above the limit inside the zone.
  const overspeedStart=indices.length
  const orange=new Color(0xff6e25).toArray()
  for(const side of [-1,1])for(let row=-2;row<=2;row++){
    strip(side*(3.29+.38*Math.abs(row))-.255,4.62+.54*row,.51,.50,orange)
  }
  flags.set('over80',limit.concat(indices.slice(overspeedStart)))
  const start=indices.length
  for(let row=0;row<4;row++)for(let i=row%2;i<10;i+=2){
    strip((i-5)*.89,3.2+row*.84,.89,.84,[1,1,1])
  }
  flags.set('finish',indices.slice(start))
  const maxSize=table=>Math.max(...Array.from(table.values(),a=>a.length))
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new Float32BufferAttribute(colors,3))
  const capacity=maxSize(captions)+Math.max(maxSize(flags),digits.length*maxSize(digits[0]))
  geometry.setIndex(new Uint16BufferAttribute(capacity,1))
  return {geometry,digits,captions,flags}
}

// At Suzuka the S bends double back alongside one another. A screen can
// be in the frustum from a completely different sector of the lap. Use
// the shortest signed distance along the route for driver-specific data.
export function screenInSector(station,length,progress){
  if(!Number.isFinite(progress)||!Number.isFinite(station)||!Number.isFinite(length)||length<=0)return true
  const distance=station-progress
  const ahead=distance-length*Math.round(distance/length)
  return ahead>=-32&&ahead<=330
}

export function attachSpeedBoard(parent,station,length){
  const {geometry,digits,captions,flags}=buildDisplay()
  const material=new MeshBasicMaterial({vertexColors:true,toneMapped:false})
  const mesh=new Mesh(geometry,material)
  mesh.name=parent.name+'-display'
  mesh.position.z=.439;mesh.matrixAutoUpdate=false;mesh.updateMatrix()
  parent.add(mesh)
  let lastTick,lastValue,lastSignal,lastGraphic,lastClock,lastReset,near=false
  function update(sim,d2){
    if(!screenInSector(station,length,sim.progress)){
      mesh.visible=false
      near=false
      lastValue=lastTick=undefined
      mesh.userData.speed='';mesh.userData.signal='';mesh.userData.overLimit=false
      return
    }
    near=d2<(near?250*250:230*230)
    const signal=sim.finished?'finish':warnings[displayedTrackSignal(sim)]||'KM/H'
    const tick=Number.isFinite(sim.clock)?Math.floor(sim.clock*10):null
    const valid=Number.isFinite(sim.speed)
    const hold=near&&valid&&tick!==null&&tick===lastTick&&lastValue>=0&&sim.clock>=lastClock&&sim.resetSerial===lastReset
    lastTick=tick;lastClock=sim.clock;lastReset=sim.resetSerial
    const value=hold?lastValue:near&&valid?Math.min(999,Math.round(Math.abs(sim.speed)*3.6)):near?-1:-2
    const slow=signal==='SLOW 80'||signal==='NEXT 80'
    const over=signal==='SLOW 80'&&valid&&Math.abs(sim.speed)>80/3.6
    const graphic=over?flags.get('over80'):slow||!near?flags.get(signal):null
    const shown=slow?-2:value
    if(lastValue===shown&&lastSignal===signal&&lastGraphic===graphic)return
    lastValue=shown;lastSignal=signal;lastGraphic=graphic
    const text=shown===-2?'   ':value===-1?'---':String(value).padStart(3,' ')
    const index=geometry.index,caption=captions.get(signal)
    let count=caption.length
    index.array.set(caption)
    if(graphic){
      index.array.set(graphic,count);count+=graphic.length
    }else for(let i=0;i<3;i++){
      const digit=digits[i].get(text[i])
      index.array.set(digit,count);count+=digit.length
    }
    // All faces are quads (6 indices), so the update is 4-byte aligned.
    index.clearUpdateRanges();index.addUpdateRange(0,count);index.needsUpdate=true
    geometry.setDrawRange(0,count)
    mesh.visible=near||!!graphic
    mesh.userData.speed=text.trim();mesh.userData.signal=signal;mesh.userData.overLimit=over
  }
  update({},0)
  return update
}
