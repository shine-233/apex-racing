import {nativeFrontSeats} from './native-venue.js'
import {luminousPrint,panelCoordinates,sheetCoordinates} from './venue-materials.js'
import * as T from 'three'
import {texture} from './models.js'
import {flags} from './flags.js'
import {generator} from './materials.js'
import {rainfallWind} from './weather-cover.js'
import {visualWind} from './visual-race-wind.js'
import {updateBannerGroups} from './terrace-banner-wind.js'
import {hotelBalconyRow,spaDescentRows,upperTerraceRow} from './spa-descent.js'
import {buildCircuitNormals} from './circuit-normals.js'
import {wheelAlerts} from './dashboard.js'
import {completeLapRecord,formatRaceTime,raceFinishPosition,raceFinishTime} from './lap-results.js'

const nickel=0xb0b6b9,ivory=0xe0e3e4,slate=0x435161,black=0x111922,stone=0x878b8b,rosso=0xb9212b
const paints=[0x841e32,0xc64717,0x294a7c,0x108b7c,0xa92317,0x23305b,0x565b74,0xb48322,0x0d4353,0xb21924]
const teamIndex=section=>Math.floor((section+32)/2)%paints.length
const teams=['CALDERA','ARDENZA','AQUILA','VETTORE','ROSSO 19','NORDWIND','PULSAR','ORBITAL','ATLANTIC','CORSA 24']
const monzaSections={6:'ABC',8:'AB',21:'ABCDE',23:'AB'}
const umbrellaReach=.263
const seatBack=[[-.236,.879,.214],[-.195,.86,.218],[-.142,.727,.224],[-.096,.526,.23],[-.085,.422,.226],[-.146,.411,.223],[-.207,.696,.221],[-.236,.879,.214]]
const seatCushion=[[-.069,.477,.228],[.13,.463,.235],[.271,.467,.229],[.31,.431,.202],[.276,.398,.203],[-.066,.389,.213],[-.069,.477,.228]]
const hoodProfile=[
  [-.028,.16,.183,.073,.61,.93],[.042,.152,.171,.79,.8,.8],
  [.147,.145,.167,.83,1,.89],[.219,.128,.165,.73,1,.99],
  [.269,.087,.122,.34,1,1.07],[.286,.025,.047,0,1,1.12]
]
const faceProfile=[
  [.021,.043,.163,.063,.47],[.045,.068,.159,.081,.73],
  [.091,.094,.147,.103,.96],[.129,.098,.142,.108,.87],
  [.168,.098,.139,.109,1.04],[.183,.104,.136,.111,.91],
  [.223,.088,.131,.093,1.03],[.247,.053,.129,.055,1.12]
]
const shirtDirections=Array.from({length:10},(_,index)=>{
  const angle=index*Math.PI*.2
  return {angle,front:Math.cos(angle),side:Math.sin(angle)}
})
const faceDirections=Array.from({length:10},(_,index)=>{
  const angle=index*Math.PI*2/10
  return {front:Math.cos(angle),side:Math.sin(angle)}
})
// Every limb has a different axis, but the half angles depend only on its facet count.
const limbRings=[]
function limbRing(sides){
  const turns=[],indices=[],middle=[]
  function connect(target,count){
    const corner=index=>Math.round(index%count*sides/count)*2
    for(let index=0;index<count;index++){
      const here=corner(index),next=corner(index+1)
      target.push(here,next,here+1,next,next+1,here+1)
      if(index>0&&index<count-1)target.push(1,here+1,next+1)
    }
  }
  connect(indices,sides)
  connect(middle,sides>6?4:3)
  for(let index=0;index<sides;index++){
    const angle=(index+.5)*Math.PI*2/sides/2
    turns.push({sin:Math.sin(angle),cos:Math.cos(angle)})
  }
  return {turns,indices,middle}
}

function distantSeats(balcony){
  const positions=[],colors=[],indices=[]
  const tint=new T.Color()
  function strip(paint,depth,rows,roundness=.78){
    tint.set(paint)
    for(const [index,[east,height,radius]] of rows.entries()){
      const start=positions.length/3,shade=.59+.41*index/(rows.length-1)
      for(const side of [-1,0,1]){
        positions.push(east+side*radius,height,depth+radius*roundness*(.5-side*side))
        const value=shade*(side===0?1:side<0?.76:.91)
        colors.push(tint.r*value,tint.g*value,tint.b*value)
      }
      if(index)for(const edge of [start,start+1])indices.push(edge-3,edge-2,edge,edge,edge-2,edge+1)
    }
  }
  function viewer(east,shoulder,face,level,high,denim,cloth,skin,hair,shade,waving){
    strip(denim,.073,[[east,.017,.134],[east,level,.176]])
    if(balcony)strip(cloth,.104,[[east,level-.05,.171],[shoulder,high+.008,.226]])
    else strip(cloth,.104,[[east,level-.05,.171],[shoulder,high-.067,.244],[shoulder,high+.018,.109]])
    strip(skin,.126,[[face,high,.065],[face,high+.161,.112]])
    strip(hair,.127,[[face,high+.152,.114],[face,high+.251,.088]])
    if(waving)strip(skin,.129,[[shoulder+.194,high-.089,.053],[shoulder+.251,high+.423,.044]])
    if(shade)strip(shade,.18,[[face+umbrellaReach,high+.388,.481],[face+umbrellaReach,high+.562,.324],[face+umbrellaReach,high+.64,.064]],1)
  }
  function geometry(){
    const mesh=new T.BufferGeometry()
    mesh.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    mesh.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    mesh.setIndex(indices);mesh.computeVertexNormals()
    mesh.name='monza-spectators-far'
    return mesh
  }
  return {strip,viewer,geometry}
}

class RowIndices {
  constructor(){
    this.data=new Uint32Array(24576)
    this.length=0
  }
  reserve(count){
    if(this.length+count<=this.data.length)return
    const expanded=new Uint32Array(this.data.length*2)
    expanded.set(this.data)
    this.data=expanded
  }
  push(a,b,c,d,e,f){
    this.reserve(6)
    this.data[this.length++]=a
    this.data[this.length++]=b
    this.data[this.length++]=c
    if(d!==undefined){
      this.data[this.length++]=d
      this.data[this.length++]=e
      this.data[this.length++]=f
    }
  }
  contour(base,pattern){
    this.reserve(pattern.length)
    for(let index=0;index<pattern.length;index++)this.data[this.length++]=base+pattern[index]
  }
  attribute(vertexCount){
    // WebGL reserves index 65535 for primitive restart in 16-bit draws.
    const Attribute=vertexCount>65535?T.Uint32BufferAttribute:T.Uint16BufferAttribute
    const result=new Attribute(this.data.subarray(0,this.length),1)
    this.length=0
    return result
  }
}

class RowAttribute {
  constructor(size){
    this.size=size
    this.data=new Float32Array(4096*size)
    this.length=0
  }
  push(first,second,third,fourth){
    if(this.length===this.data.length){
      const expanded=new Float32Array(this.data.length*2)
      expanded.set(this.data)
      this.data=expanded
    }
    this.data[this.length++]=first
    this.data[this.length++]=second
    this.data[this.length++]=third
    if(this.size===4)this.data[this.length++]=fourth
  }
  attribute(appearance=false){
    const {size,data,length}=this
    this.length=0
    if(appearance){
      // Keep HDR trim in float. Normalized 16-bit linear colour preserves
      // the details in dark jackets that an 8-bit conversion would crush.
      const packed=new Uint16Array(length)
      for(let i=0;i<length;i++){
        if(data[i]<0||data[i]>1)return new T.BufferAttribute(data.slice(0,length),size)
        packed[i]=Math.round(data[i]*65535)
      }
      return new T.BufferAttribute(packed,size,true)
    }
    return new T.BufferAttribute(data.slice(0,length),size)
  }
}

const steppedFrontRows=new Set(['AT','BE','DE2','FR','GB','JP','MC','NL','PT'])

function firstRow(buffers,variant,track,rain=false,boxSeats=false,balcony=false,ridgeColumns=0){
  const monza=track.id==='IT'
  const random=generator(7511+variant*7351+track.index*53)
  const {vertices,colors,motion,indices}=buffers
  // The special Raidillon blocks and terraces already have their own short
  // viewing distances. Only the three standard front row variants use this LOD.
  const middle=monza||variant<3&&!ridgeColumns&&!boxSeats&&!balcony?buffers.middle:null
  const distant=monza?distantSeats(balcony):null
  const shirts=monza?[0xb92723,0xce3821,0xbf1619,0xdedfd9,0x242a36,0xc72218,0xe5b443,0x084580]:[0xd4d9df,0x29558a,0x1b2632,0xac2d24,0x1b7a79,0xea8526,0xc3cad5,0x263449]
  if(track.id==='NL')shirts.push(0xf68516,0xe96219,0xf47616,0xf28a30,0xff991c,0xe3660d)
  const country=track.id.replace(/\d+$/,'')
  if(country==='BR')shirts.push(0x36724d,0xf6d028,0xf6e248,0x275e39)
  if(country==='IT'&&!monza)shirts.push(0xb72421,0xd83a28,0x28362c,0xc82f24,0xe3c842)
  if(country==='AR')shirts.push(0x88b8db,0xc8e0ec,0xf1ede3,0x225185)
  if(country==='ES')shirts.push(0x027a82,0x194eaf,0xd4b638,0xc43127)
  if(country==='MX')shirts.push(0x0a6340,0xefebe1,0xa12724,0x162547)
  if(country==='CN'||country==='JP')shirts.push(0xb12822,0xedeee9,0x911720,0x253765)
  if(country==='AU')shirts.push(0xe48223,0x19634a,0xeeb823,0xe97617)
  if(country==='QA'||country==='BH'||country==='AE'||country==='SA')shirts.push(0xf4efea,0xe5ded3,0xb2a895,0xe9e5dc,0x1f303e)
  if(track.id==='GB')shirts.push(0xf68a1e,0xfe7f09,0x183c44,0x183c44)
  const seatPaint=({IT:0x912023,JP:0x437d86,CA:0x9d2834,AT:0x214d8c,NL:0x34578d,HU:0x9c3e38,BE:0x59606a,US5:0x748b99,US6:0xa4a8a7,DE:0x575e69,DE3:0x3b6599,ES:0xab382e,MC:0xab2531,QA:0x78273f,IT3:0xb43b28})[track.id]??0x294156
  const skins=[0xc8875d,0xd6a681,0xe1ab7a,0x895740,0xc58969,0x965932]
  const choose=list=>list[Math.floor(random()*list.length)]
  let phase=0,pivot=0,attention=0
  const bottom=new T.Vector3(),upper=new T.Vector3(),axis=new T.Vector3()
  const normal=new T.Vector3(),radial=new T.Vector3(),tone=new T.Color()
  const rotation=new T.Quaternion()
  function limb(start,end,waist,radius,shade,sides=4,weight=0,reach=0,lowerTurn=attention){
    bottom.fromArray(start)
    upper.fromArray(end)
    axis.subVectors(upper,bottom).normalize()
    if(Math.abs(axis.z)>.967)normal.set(0,1,0)
    else normal.set(0,0,1)
    normal.cross(axis).normalize()
    const base=vertices.length/3
    tone.set(shade).multiplyScalar(0.75+random()*0.45)
    const ring=limbRings[sides]??=limbRing(sides)
    for(const {sin,cos} of ring.turns){
      rotation.set(axis.x*sin,axis.y*sin,axis.z*sin,cos)
      radial.copy(normal).applyQuaternion(rotation)
      vertices.push(bottom.x+radial.x*waist,bottom.y+radial.y*waist,bottom.z+radial.z*waist)
      vertices.push(upper.x+radial.x*radius,upper.y+radial.y*radius,upper.z+radial.z*radius)
      colors.push(tone.r*.68,tone.g*.68,tone.b*.68)
      colors.push(tone.r,tone.g,tone.b)
      motion.push(phase,weight,pivot,lowerTurn)
      motion.push(phase,reach,pivot,attention)
    }
    indices.contour(base,ring.indices)
    if(middle&&(Math.max(waist,radius)>=.051||weight||reach))middle.contour(base,ring.middle)
  }
  const seatTint=new T.Color(seatPaint)
  function bucket(east,folded){
    const tone=seatTint
    for(const shape of [seatBack,seatCushion]){
      const first=vertices.length/3
      for(const [index,[depth,height,half]] of shape.entries()){
      for(let side=-1;side<=1;side++){
          const lip=side*side*.037,seat=shape===seatCushion
          const rise=folded&&seat?.45+depth+.069:height
          const reach=folded&&seat?.417-height:depth
          vertices.push(east+half*side,rise+(seat&&!folded?lip:0),reach+(!seat||folded?lip:0))
          const shade=(index>3?.61:1)*(side===0?.78:1.11)
          colors.push(tone.r*shade,tone.g*shade,tone.b*shade);motion.push(0,0,0,0)
        }
        if(index===0)continue
        const row=first+index*3
      for(let col=row;col<=row+1;col++)indices.push(col-3,col-2,col,col-2,col+1,col)
      }
      const rim=shape.length-1
      if(middle){
        const last=first+(shape===seatBack?4:3)*3
        middle.push(first,first+2,last,first+2,last+2,last)
      }
      for(const side of [0,2]){
        const cap=vertices.length/3
        for(let index=0;index<rim;index++){
          const source=(first+index*3+side)*3
          vertices.push(vertices.data[source],vertices.data[source+1],vertices.data[source+2])
          colors.push(tone.r*.74,tone.g*.74,tone.b*.74)
          motion.push(0,0,0,0)
        }
        for(let index=1;index<rim-1;index++){
          if(side===0)indices.push(cap,cap+index,cap+index+1)
          else indices.push(cap,cap+index+1,cap+index)
        }
      }
    }
    for(const side of [-1,1]){
      const shift=east+side*.201
      limb([shift,.401,-.042],[shift,.431,.043],.054,.048,slate)
      limb([east,.31,-.097],[shift,.417,-.017],.027,.023,nickel)
    }
    limb([east,.002,-.097],[east,.031,-.097],.154,.143,slate,6)
  }
  function umbrella(shaft,height,cloth){
    const top=monza?height+.64:Math.max(height+.64,2.11),depth=.18
    const firstShaft=vertices.length/3
    limb([shaft,height-.18,depth],[shaft,top+.038,depth],.013,.011,nickel)
    const pivotData=monza?[phase,shaft,height-.11,-4]:[0,0,0,0]
    if(monza)for(let index=firstShaft;index<vertices.length/3;index++){
      for(let slot=0;slot<4;slot++)motion.data[index*4+slot]=pivotData[slot]
    }
    if(middle){
      for(let edge=0;edge<4;edge++){
        const current=firstShaft+edge*2,next=firstShaft+(edge+1)%4*2
        middle.push(current,next,current+1,next,next+1,current+1)
      }
    }
    const shade=new T.Color(cloth),trim=new T.Color(ivory).lerp(shade,.33)
    const sky=new T.Color(0xc4d8e4)
    for(let section=0;section<8;section++){
      const first=vertices.length/3
      if(middle)middle.push(first,first+9,first+7)
      vertices.push(shaft,top,depth)
      colors.push(shade.r,shade.g,shade.b)
      motion.push(...pivotData)
      for(let band=1;band<=4;band++)for(let fold=0;fold<3;fold++){
        const angle=(section+fold*.5)*Math.PI/4,progress=Math.min(band/3,1)
        const radius=progress*(fold===1?.453:.489),up=top-.221*progress**1.72-.042*progress*(fold%2)-(band===4?.028:0)
        vertices.push(shaft+radius*Math.cos(angle),up,depth+radius*Math.sin(angle))
        const value=(fold===1?.81:1.09)*(1-progress*.37),dye=band===4?trim:shade
        const sheen=(band===1?.067:band===2?.023:0)*(fold===1?.29:1)
        colors.push(dye.r*value+sky.r*sheen,dye.g*value+sky.g*sheen,dye.b*value+sky.b*sheen)
        motion.push(...pivotData)
        if(fold){
          const vertex=first+1+(band-1)*3+fold
          if(band===1)indices.push(first,vertex,vertex-1)
          else indices.push(vertex-4,vertex-3,vertex,vertex-4,vertex,vertex-1)
        }
      }
    }
    if(monza){
      const steel=new T.Color(0x727b83)
      function rib(start,end,across,along){
        const bottom=vertices.length/3
        for(const anchor of [start,end]){
          for(const [spread,lift] of [[-.004,0],[0,-.006],[.004,0]]){
            vertices.push(anchor[0]+spread*across,anchor[1]+lift,anchor[2]+spread*along)
            colors.push(steel.r,steel.g,steel.b)
            motion.push(...pivotData)
          }
        }
        for(let side=0;side<3;side++){
          const from=bottom+side,to=bottom+(side+1)%3
          indices.push(from,to,from+3,from+3,to,to+3)
        }
      }
      for(let section=0;section<8;section++){
        const angle=section*Math.PI/4,across=-Math.sin(angle),along=Math.cos(angle)
        let last=[shaft,top-.004,depth]
        for(let band=1;band<=3;band++){
          const progress=band/3
          const anchor=[shaft+along*progress*.489,top-.221*progress**1.72-.004,depth-across*progress*.489]
          rib(last,anchor,across,along)
          if(band===2)rib([shaft,top-.247,depth],anchor,across,along)
          last=anchor
        }
      }
    }
  }
  function handFlag(hand,paint){
    const tip=[hand[0]+.032,hand[1]+.41,hand[2]+.021]
    limb(hand,tip,.008,.006,ivory,5,1,1)
    const stripes=monza?[0x00754b,ivory,rosso]:[paint,ivory,paint]
    for(let stripe=0;stripe<3;stripe++){
      const tint=new T.Color(stripes[stripe])
      const start=vertices.length/3
      if(middle)middle.push(start,start+1,start+8,start+8,start+1,start+9)
      for(let thread=0;thread<=4;thread++){
        const along=(stripe+thread/4)/3,first=vertices.length/3
        const fold=Math.sin(along*10.5+phase),shade=.84+.14*fold
        for(const edge of [0,1]){
          const drop=edge*.196/.41
          vertices.push(tip[0]+along*.327-.032*drop,tip[1]-.196*edge-.032*along,tip[2]-.021*drop+along*(.036+fold*.051))
          colors.push(tint.r*shade,tint.g*shade,tint.b*shade)
          motion.push(phase,1,edge,monza?-2-along:-along)
        }
        if(thread)indices.push(first-2,first-1,first,first,first-1,first+1)
      }
    }
  }
  function umbrellaHold(shaft,high,skin){
    const shade=new T.Color(skin).multiplyScalar(.78+.26*random())
    const crease=shade.clone().multiplyScalar(.72)
    const palm=vertices.length/3
    accessory(shaft+.018,high-.105,.163,.025,.042,.044,crease,shade,true)
    for(let finger=0;finger<4;finger++){
      const height=high-.132+finger*.018,curl=Math.abs(finger-1.5)
      accessory(shaft+.016,height,.199,.021-curl*.002,.009,.027,crease,shade)
      accessory(shaft-.009,height,.197,.012,.009,.023,crease,shade,false,0,-.004)
    }
    accessory(shaft-.019,high-.089,.177,.012,.024,.032,crease,shade,false,0,.006)
    for(let index=palm;index<vertices.length/3;index++){
      motion.data[index*4+1]=shaft
      motion.data[index*4+2]=high-.11
      motion.data[index*4+3]=-5
    }
  }
  const faceSectors=monza?[0,1,2,3,4,5,6,7,8,9]:[0,1,2,4,6,8,9]
  const shirtSectors=monza?faceSectors:[0,2,3,5,7,8]
  const faceRings=monza?[0,1,2,3,4,5,6,7]:[0,2,4,5,7]
  const shirtRings=monza?[0,1,2,3,4,5,6]:rain?[0,1,3,4,6]:[0,4,6]
  const hoodRings=monza?[0,1,2,3,4,5]:[0,1,3,4,5]
  const hoodSteps=monza?10:6
  const hoodLevels=monza?[0,1,3,5]:[0,2,4]
  function sequence(steps){
    return Array.from({length:steps},(_,index)=>index)
  }
  function contour(steps,rows,sectors){
    const target=[]
    for(let column=0;column<sectors.length;column++){
      const left=sectors[column],right=sectors[(column+1)%sectors.length]
      for(let row=1;row<rows.length;row++){
        const below=rows[row-1]*steps,above=rows[row]*steps
        target.push(below+left,below+right,above+left,above+left,below+right,above+right)
      }
      if(column>0&&column<sectors.length-1){
        const top=rows.at(-1)*steps
        target.push(top,top+left,top+right)
      }
    }
    return target
  }
  const bodyIndex=contour(shirtSectors.length,sequence(shirtRings.length),sequence(shirtSectors.length))
  const headIndex=contour(faceSectors.length,sequence(faceRings.length),sequence(faceSectors.length))
  const middleBody=middle&&contour(shirtSectors.length,[0,shirtRings.indexOf(4),shirtRings.length-1],monza?[0,2,5,8]:[0,1,3,5])
  const middleHead=middle&&contour(faceSectors.length,monza?[0,3,5,7]:[0,2,3,4],monza?[0,2,5,8]:[0,2,4,5])
  function shirt(east,shoulder,level,high,jacket,cloth){
    const first=vertices.length/3
    const body=new T.Color(jacket).multiplyScalar(.79+.33*random())
    const shoulderTone=new T.Color(rain?jacket:cloth).multiplyScalar(.81+.24*random())
    const profile=rain?[
      [level-.078,.267,.04,.217,.77],[level+.1,.239,.039,.207,.9],
      [high-.217,.223,.072,.191,.96],[high-.137,.234,.08,.174,1.01],
      [high-.079,.252,.085,.168,.94],[high-.024,.199,.09,.152,1.09],
      [high+.026,.141,.098,.131,.81]
    ]:[
      [level-.035,.176,.042,.153,.72],[level+.075,.165,.052,.145,.81],
      [high-.205,.191,.084,.153,.92],[high-.122,.212,.09,.15,.97],
      [high-.067,.227,.09,.124,.95],[high-.019,.187,.098,.104,1.08],
      [high+.012,.09,.119,.089,.78]
    ]
    for(const ring of shirtRings){
      const [height,width,offset,depth,light]=profile[ring]
      const center=east+(shoulder-east)*(height-level)/(high-level)
      for(const sector of shirtSectors){
        const {angle,front,side}=shirtDirections[sector]
        const shade=light*(.92+.08*front)*(.95+.05*Math.sin(angle*4+phase+ring*.5))
        const tint=ring>=5?shoulderTone:body
        vertices.push(center+width*side,height-(ring>=4?.022*side*side:0),offset+depth*front)
        colors.push(tint.r*shade,tint.g*shade,tint.b*shade)
        motion.push(phase,0,0,0)
      }
    }
    indices.contour(first,bodyIndex)
    if(middle)middle.contour(first,middleBody)
  }
  function hood(face,high,colorsByBand){
    const first=vertices.length/3
    const stride=hoodSteps+1
    for(const [row,ring] of hoodRings.entries()){
      const [height,width,depth,opening,turn,value]=hoodProfile[ring]
      const tone=colorsByBand[ring<2?0:ring<4?1:2]
      for(let step=0;step<=hoodSteps;step++){
        const angle=opening+(Math.PI-opening)*step/(hoodSteps/2),edge=step===0||step===hoodSteps
        const fold=step%2?.94:1.03,shade=value*fold*(edge?.53:1)
        vertices.push(face+Math.sin(angle)*width*fold,high+height,.104+Math.cos(angle)*depth*fold)
        colors.push(tone.r*shade,tone.g*shade,tone.b*shade)
        motion.push(phase,0,pivot,attention*turn)
        const here=first+row*stride+step
        if(row&&step)indices.push(here-stride-1,here-stride,here-1,here-1,here-stride,here)
      }
    }
    const top=first+(hoodRings.length-1)*stride
    for(let point=1;point<hoodSteps-1;point++)indices.push(top,top+point,top+point+1)
    if(!middle)return
    for(let i=1;i<hoodLevels.length;i++)for(let step=2;step<=hoodSteps;step+=2){
      const here=first+hoodLevels[i]*stride+step,below=first+hoodLevels[i-1]*stride+step
      middle.push(below-2,below,here-2,here-2,below,here)
    }
    for(let point=2;point<hoodSteps;point+=2)middle.push(top,top+point,top+point+2)
  }
  function portrait(east,high,skin,cover){
    const first=vertices.length/3
    const complexion=new T.Color(skin).multiplyScalar(.83+.29*random())
    const breadth=.94+.12*random(),crown=new T.Color(cover).multiplyScalar(.86+.26*random())
    for(const ring of faceRings){
      const [level,width,depth,extent,light]=faceProfile[ring]
      for(const sector of faceSectors){
        const {front,side}=faceDirections[sector]
        const shadow=ring===3&&front>.6?.81:1
        const tint=ring>=5||front<-.4&&ring>1?crown:complexion
        const shade=light*shadow*(.88+.12*front)
        vertices.push(east+breadth*width*side,high+level,depth+extent*front)
        colors.push(tint.r*shade,tint.g*shade,tint.b*shade)
        motion.push(phase,0,pivot,attention)
      }
    }
    indices.contour(first,headIndex)
    if(middle)middle.contour(first,middleHead)
  }
  function accessory(east,high,depth,width,height,thickness,frame,face,simplify=false,slope=0,offset=0){
    const base=vertices.length/3,corner=Math.min(width,height)*.26
    const inset=height<=.012&&(slope!==0||thickness===0)
    const profile=inset||height<=.012&&(width>.01||offset!==0)?
      [[-width,-height],[width,-height],[width,height],[-width,height]]:
      [[-width+corner,-height],[width-corner,-height],[width,-height+corner],[width,height-corner],[width-corner,height],[-width+corner,height],[-width,height-corner],[-width,-height+corner]]
    for(let edge=inset?1:-1;edge<=1;edge+=2){
      const scale=edge<0?1:.9,tint=tone.set(edge<0?frame:face)
      for(const [across,lift] of profile){
        vertices.push(east+across*scale+edge*offset,high+lift*scale,depth+edge*thickness*.5+across*scale*slope)
        const shade=edge>0?.93+.07*lift/height:.8
        colors.push(tint.r*shade,tint.g*shade,tint.b*shade)
        motion.push(phase,0,pivot,attention)
      }
    }
    if(inset){
      indices.push(base,base+1,base+2,base,base+2,base+3)
      return
    }
    const count=profile.length,front=base+count
    for(let index=0;index<count;index++){
      const left=base+index,right=base+(index+1)%count
      indices.push(left,right,left+count,right,right+count,left+count)
      if(index>0&&index<count-1)indices.push(front,left+count,right+count,base,right,left)
    }
    if(simplify&&middle){
      const quarter=count/4
      middle.push(front,front+quarter,front+quarter*2,front,front+quarter*2,front+quarter*3)
    }
  }
  const seats=ridgeColumns||(balcony?14:boxSeats?23:17)
  let occupied=0
  for(let seat=0;seat<seats;seat++){
    const east=(seat+0.5-seats/2)*(ridgeColumns?11.25/seats:balcony?.786:boxSeats?.96:.659)+(balcony?(random()-.5)*.119:0)
    const chair=!boxSeats&&!balcony&&!ridgeColumns
    if(chair)limb([east,0,-0.097],[east,0.462,-0.098],0.088,0.084,0x46535d)
    const empty=random()<(balcony?.23:boxSeats?.194:.096)
    if(chair)bucket(east,empty)
    if(empty){
      if(chair)distant?.strip(seatPaint,-.082,[[east,.39,.222],[east,.874,.215]],.29)
      continue
    }
    occupied++
    phase=random()*Math.PI*2
    const hair=choose([0x48342b,0x322526,0x232128,0x855445,0xd6ae73]),skin=choose(skins),cloth=choose(shirts)
    const pose=random(),standing=balcony||!boxSeats&&pose>0.54,level=balcony?.83+.16*random():standing?0.91:boxSeats?.57:0.54,high=level+0.51+random()*0.093
    const lean=random()*0.09-0.045,shoulder=east+lean,cap=random()<0.47
    const jacket=random()<0.11?0x1d2228:cloth,denim=choose([0x232c37,0x1e3858,0x444f57,0x525865])
    const covered=rain&&seat%5===2
    const face=shoulder+random()*0.06-0.03
    const shaft=face+umbrellaReach
    let canopy,hoodTones
    if(rain){
      hoodTones=Array.from({length:3},()=>new T.Color(jacket).multiplyScalar(.84+.26*random()))
      if(covered){
        canopy=choose([0x304669,0x324a4e,0xd1c1aa,0x9e3534,0xecc745])
        umbrella(shaft,high,canopy)
      }
    }
    distant?.viewer(east,shoulder,face,level,high,denim,rain?jacket:cloth,skin,cap?cloth:hair,canopy,!covered&&pose>.81)
    const torso=vertices.length/3
    shirt(east,shoulder,level,high,jacket,cloth)
    if(random()<0.29){
      const scarf=monza?choose([rosso,ivory,0x047849]):choose(shirts)
      const hanging=monza&&!rain?.23:.288
      limb([shoulder,high-0.026,0.111],[shoulder,high+0.016,0.131],0.144,0.107,scarf,7)
      limb([shoulder+0.061,high-0.035,0.239],[shoulder+0.051,high-0.247,hanging],0.049,0.043,scarf)
      limb([shoulder+0.051,high-0.231,hanging],[shoulder+0.051,high-0.261,hanging],0.047,0.047,ivory)
    }
    pivot=face;attention=0.36+random()*0.64
    if(hoodTones)hood(face,high,hoodTones)
    limb([face,high-0.029,0.119],[face,high+0.062,0.128],0.073,0.069,skin,6)
    portrait(face,high,skin,cap?cloth:hair)
    limb([face,high+0.082,0.256],[face,high+0.133,0.247],0.019,0.012,skin)
    limb([face-0.024,high+0.063,0.243],[face+0.024,high+0.063,0.243],0.006,0.008,0x622e29)
    if(cap)limb([face,high+0.168,0.218],[face,high+0.185,0.223],0.107,0.11,cloth,monza?8:6)
    if(random()<0.52){
      if(monza){
        const tint=random()<.33?0x334958:0x202c35
        for(const side of [-1,1]){
          accessory(face+side*.046,high+.132,.246,.035,.022,.012,black,tint,true,-side*.45)
          accessory(face+side*.091,high+.139,.182,.005,.005,.1,black,0x394047,false,0,-side*.014)
        }
        accessory(face,high+.142,.258,.014,.004,.011,black,0x49515b)
      }else{
        const tint=random()<.33?0x344b5a:0x192637
        for(const sign of [-1,1]){
          const center=face+sign*.045
          accessory(center,high+.132,.248,.042,.011,.007,black,tint,false,-sign*.45)
          accessory(center,high+.116,.247,.034,.008,.007,black,black,false,-sign*.45)
        }
        accessory(face,high+.137,.268,.014,.004,0,black,0x444d52)
      }
    }else for(const sign of [-1,1]){
      const color=new T.Color(hair).multiplyScalar(.73+.35*random())
      const depth=monza?.234:.239
      accessory(face+sign*.041,high+.142,depth,.021,.004,.008,skin,color,false,-sign*.4)
      accessory(face+sign*.039,high+.125,depth+.002,.013,.005,.007,skin,0x302523,false,-sign*.4)
    }
    const earProtection=random()<0.27,guard=choose([0xc93529,0xe3a717,0x232323])
    for(const sign of [-1,1]){
      if(earProtection){
        limb([face+0.095*sign,high+0.104,0.134],[face+0.079*sign,high+0.236,0.124],0.017,0.014,black)
        const shell=monza&&rain?.025:.045
        limb([face+0.103*sign,high+0.061,0.127],[face+0.104*sign,high+0.157,0.128],shell,shell+.002,guard,6)
      }else limb([face+0.094*sign,high+0.086,0.136],[face+0.093*sign,high+0.134,0.132],0.019,0.023,skin)
    }
    if(covered){
      for(let vertex=torso;vertex<vertices.length/3;vertex++){
        const distance=Math.hypot(vertices.data[vertex*3]-shaft,vertices.data[vertex*3+2]-.18)
        const shadow=(1-T.MathUtils.smoothstep(distance,.21,.53))*T.MathUtils.smoothstep(vertices.data[vertex*3+1]-high,-.44,.19)
        for(let channel=0;channel<3;channel++)colors.data[vertex*3+channel]*=1-.28*shadow
      }
    }
    const looking=attention
    attention=0
    for(const sign of [-1,1]){
      const shoe=east+sign*0.112,knee=[shoe,0.475,standing?0.075:0.396]
      if(balcony){
        limb([shoe,0,.22],[shoe,.052,.22],.101,.096,black,6)
        limb([shoe,.052,.242],[shoe,.112,.196],.097,.083,0x384150,6)
      }else limb([shoe,0.045,0.279],[shoe,0.107,0.221],0.114,0.091,0x31313a)
      limb([shoe,0.084,0.226],knee,0.079,0.096,denim)
      limb(knee,[east+sign*0.087,level,0.036],0.097,0.114,denim)
      const waving=!covered&&pose>0.81&&sign===1,filming=!covered&&pose>0.34&&pose<0.62
      const arm=[shoulder+sign*0.169,high-(monza?.067:.095),0.085]
      const elbow=[shoulder+sign*(waving?0.278:0.217),high+(waving?0.113:-0.231),filming?0.316:0.229]
      const grip=filming
      const holding=covered&&sign===1
      const wrist=holding?[shaft,high-.138,.18]:[grip?face+sign*.108:shoulder+sign*(waving?0.226:0.097),high+(waving?0.339:filming?0.071:-0.327),filming?0.412:0.353]
      const end=grip?[wrist[0]+sign*.007,high+.128,.427]:[wrist[0],wrist[1]+0.103,wrist[2]+0.011]
      const armSides=monza?6:4
      limb(arm,elbow,0.086,0.072,jacket,armSides,0,waving?0.46:0)
      if(seat%3===variant){
        const cuff=arm.map((source,dimension)=>source*.17+elbow[dimension]*.83)
        limb(cuff,elbow,.076,.074,ivory,armSides,waving?.382:0,waving?.46:0)
      }
      if(filming)attention=looking*.82
      limb(elbow,wrist,rain?.074:.057,rain?.047:.038,rain?jacket:skin,armSides,waving?0.46:0,waving?0.92:0,0)
      if(monza&&holding)umbrellaHold(shaft,high,skin)
      else limb(wrist,end,grip?.026:.047,grip?.023:.044,skin,armSides,waving?0.92:0,waving?1:0)
      if(monza&&grip){
        const crease=new T.Color(skin).multiplyScalar(.86)
        const joint=new T.Color(skin).multiplyScalar(1.07)
        for(let finger=0;finger<4;finger++){
          const curl=Math.abs(finger-1.5),span=.022-curl*.001
          accessory(face+sign*(.097+curl*.002),high+.096+finger*.013,.444,span,.007,.019,crease,joint)
        }
        accessory(face+sign*.084,high+.099,.408,.021,.012,.023,crease,skin)
      }
      if(waving&&!rain&&!balcony&&(seat+variant)%3===1)handFlag(end,track.id==='NL'?0xf78013:cloth)
      if(filming&&sign===1){
        if(monza){
          const body=random()<.43?0x3b4456:0x20282e
          const lens=random()<.5?0x293e4b:0x2a3548
          accessory(face,high+.121,.429,.087,.046,.019,nickel,body,true)
          accessory(face+.057,high+.139,.441,.019,.019,.009,black,lens)
          accessory(face+.063,high+.145,.447,.006,.006,.003,black,0x7aa6be)
        }else{
          limb([face-.09,high+.112,.427],[face+.09,high+.112,.427],.061,.061,black)
          limb([face+.031,high+.126,.472],[face+.069,high+.126,.472],.014,.014,0x647b8f)
        }
      }
      attention=0
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',vertices.attribute())
  geometry.setAttribute('color',colors.attribute(true))
  geometry.setAttribute('gesture',motion.attribute())
  const vertexCount=geometry.attributes.position.count
  geometry.setIndex(indices.attribute(vertexCount))
  buildCircuitNormals(geometry)
  geometry.userData.drawDistance=103;geometry.userData.seats=true;geometry.userData.rain=rain
  if(ridgeColumns){
    geometry.name='raidillon-audience'
    Object.assign(geometry.userData,{drawDistance:46,columns:ridgeColumns,occupied,close:true,front:true})
  }
  if(middle){
    const simpler=new T.BufferGeometry()
    for(const [key,attribute] of Object.entries(geometry.attributes))simpler.setAttribute(key,attribute)
    simpler.setIndex(middle.attribute(vertexCount))
    simpler.name=monza?'monza-spectators-mid':'grandstand-spectators-mid'
    geometry.userData.middle=simpler
    geometry.userData.seatNear=monza?49:46
    if(!monza)geometry.userData.seatMid=geometry.userData.drawDistance
    const silhouette=distant?.geometry()
    if(silhouette)geometry.userData.silhouette=silhouette
    geometry.addEventListener('dispose',()=>{simpler.dispose();silhouette?.dispose()})
  }
  return geometry
}

function frontSeats(piece,track,wet){
  let buffers
  function buildRow(...args){
    buffers??={vertices:new RowAttribute(3),colors:new RowAttribute(3),motion:new RowAttribute(4),
      indices:new RowIndices(),middle:track.id==='IT'||steppedFrontRows.has(track.id)?new RowIndices():null}
    return firstRow(buffers,...args)
  }
  function finish(){
    buffers=null
  }
  const rows=new Array(3),rainRows=new Array(3)
  const proxy=new T.PlaneGeometry(11.25,1.61,4,1)
  proxy.setAttribute('rowSpan',new T.Float32BufferAttribute(new Float32Array(proxy.attributes.position.count).fill(11.25),1))
  proxy.translate(0,0.82,0)
  const boxRows=[]
  const balconyRows=[]
  const ridgeRows=new Map()
  function hotelGuests(point,edge,up,width,variation,wing=false){
    const key=wing?4010+variation.index%2:4000+variation.index
    let audience=ridgeRows.get(key)
    if(!audience){
      audience=hotelBalconyRow(key,proxy,wing?width:undefined)
      ridgeRows.set(key,audience)
    }
    const tint=new T.Color().setScalar(.35+variation.shade*.92)
    piece(audience,material,point,edge+variation.shift,up,variation.shift,wing?1:width/11.25,1,1,tint,wing?-Math.PI/2:Math.PI/2)
  }
  function terraceAudience(point,east,height,forward,width,side,row,rain,variation){
    // Keep the two rows nearest the track fully sculpted. Higher rows retain
    // the same aisle offsets and motion controls on a much lighter seat mesh.
    const upper=row>=2,key=3000+variation.index+(upper?0:3)+(rain?6:0)
    let audience=ridgeRows.get(key)
    if(!audience){
      audience=upper?upperTerraceRow(track.id,key,rain,proxy):buildRow(key,track,rain)
      audience.name='terrace-spectators'
      Object.assign(audience.userData,{drawDistance:36,grounded:true})
      ridgeRows.set(key,audience)
    }
    const tint=new T.Color(0xffffff).multiplyScalar(.44+variation.shade*.84)
    piece(audience,material,point,east,height,forward+variation.shift,width/11.25,1,1,tint,-side*Math.PI/2)
  }
  function ridgeAudience(point,east,height,forward,width,side,columns,index,row){
    const front=row<=2,close=row<6,variant=(row*7+index*3+Math.floor(row/3))%(front?3:5),key=columns*10+variant+(front?2000:close?1000:0)
    let audience=ridgeRows.get(key)
    if(front&&!audience){
      audience=buildRow(key,track,false,false,false,columns)
      ridgeRows.set(key,audience)
    }
    if(!audience){
      const random=generator(82743+key),shape=distantSeats(false)
      const shirts=[0x223345,0xe6e4dc,0xc53528,0x315d93,0xcd8b32,0x485759,0x263045,0x93211c,0x318176]
      const skin=[0xc98253,0xd6a17a,0x90593d,0xedbf98,0xce9768,0x774537]
      const caps=[0x42281b,0x191612,0xbd2c29,0x252b37,0xaba079,0x19385e,0xffb324]
      const choose=palette=>palette[Math.floor(random()*palette.length)]
      const gestures=[]
      let occupied=0
      for(let column=0;column<columns;column++){
        if(random()<.091)continue
        const center=(column+.5-columns/2)*11.25/columns
        const standing=random()<.31,hips=standing?.9:.508,shoulder=hips+.454+random()*.137
        const lean=random()*.066-.033,wave=random()<.108,phase=random()*Math.PI*2
        const shirt=choose(shirts),face=choose(skin),hair=choose(caps),neck=center+lean,head=center+lean*1.23
        function strip(color,depth,rows,turn=0,arm=0){
          shape.strip(color,depth,rows)
          for(const [index] of rows.entries())for(let vertex=0;vertex<3;vertex++){
            gestures.push(phase,arm*index/(rows.length-1),center,turn)
          }
        }
        const rise=shoulder+.046
        if(close){
          for(const flank of [-1,1]){
            const ankle=center+.122*flank,knee=center+.096*flank
            strip(0x273847,standing?.081:.266,[[ankle,.03,.052],[knee,.421,.087],[center+.084*flank,hips,.084]])
            strip(0x182129,standing?.134:.311,[[ankle,.002,.064],[ankle,.084,.052]])
          }
        }else strip(0x273847,.073,[[center,.017,.134],[center,hips,.168]])
        strip(shirt,.104,[[center,hips-.05,.166],[neck,shoulder-.103,.183],[neck,shoulder-.033,.204],[neck,shoulder+.01,.104]],.12)
        strip(face,.135,[[head,shoulder,.063],[head,rise,.074],[head,rise+.087,.106],[head,rise+.166,.094]],.81)
        strip(hair,.138,[[head,rise+.133,.117],[head,rise+.196,.096],[head,rise+.219,.047]],.81)
        if(close){
          if(column%3!==1)strip(hair,.229,[[head,rise+.14,.106],[head,rise+.159,.086]],.81)
          if(column%5===2)strip(0x141e27,.193,[[head,rise+.079,.082],[head,rise+.113,.089]],.81)
          for(const flank of [-1,1]){
            const arm=wave&&flank===1,elbow=neck+flank*.219,end=shoulder+(arm?.116:-.276)
            strip(shirt,.117,[[neck+.148*flank,shoulder-.03,.056],[elbow,end,.057]],.16)
            strip(face,.157,[[elbow,end,.045],[center+flank*(arm?.237:.123),end+(arm?.236:-.178),.042]],.16,arm?.56:0)
          }
        }else if(wave){
          strip(face,.129,[[neck+.167,shoulder-.089,.053],[neck+.214,shoulder+.423,.044]],.16,.56)
        }
        occupied++
      }
      audience=shape.geometry()
      audience.name='raidillon-audience'
      audience.setAttribute('gesture',new T.Float32BufferAttribute(gestures,4))
      Object.assign(audience.userData,{seats:true,drawDistance:69,columns,occupied,close})
      ridgeRows.set(key,audience)
    }
    piece(audience,material,point,east,height,forward,width/11.25,1,1,0xffffff,-side*Math.PI/2)
  }
  function guests(point,edge,up,section,upper){
    const variant=(section+8+Number(upper)*2)%5
    const row=balconyRows[variant]??=buildRow(variant+9,track,false,false,true)
    row.name='monza-balcony'
    const phase=(section+8)*7+Number(upper)*11
    piece(row,material,point,edge+.105*Math.sin(phase),up,.21*Math.cos(phase),1,.99+.043*Math.sin(phase*.67),1,0xffffff,-Math.PI/2)
  }
  let boxProxy
  function boxRow(point,edge,up,side,shift,index){
    const row=buildRow(index+3,track,false,true)
    if(!boxProxy){
      boxProxy=proxy.clone()
      boxProxy.scale(22.08/11.25,.84,1)
      boxProxy.attributes.rowSpan.array.fill(22.08)
    }
    row.userData.proxy=boxProxy
    boxRows.push(row)
    piece(row,material,point,edge,up,shift,1,1,1,0xffffff,-side*Math.PI/2)
  }
  const material=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true})
  const distant=track.id==='IT'?new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true}):null
  const clock={value:0},target={value:new T.Vector4()},field={value:Array.from({length:5},()=>new T.Vector4())},entries={value:0}
  const wind={value:new T.Vector2(rainfallWind.east,rainfallWind.south).normalize()}
  const audience={clock,target,field,entries}
  material.createNativeMaterial=params=>nativeFrontSeats(params,audience,wind.value)
  if(track.id==='IT'&&wet)material.defines={MONZA_UMBRELLAS:1}
  material.onBeforeCompile=shader=>{
    shader.uniforms.raceTime=clock
    shader.uniforms.raceDriver=target
    shader.uniforms.raceField=field
    shader.uniforms.raceEntries=entries
    shader.uniforms.raceWind=wind
    shader.vertexShader=`attribute vec4 gesture;uniform float raceTime;uniform vec4 raceDriver;uniform vec4 raceField[5];uniform int raceEntries;uniform vec2 raceWind;\n`+shader.vertexShader.replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
      mat2 gaze=mat2(1.0);
      float offset=instanceMatrix[3].x*0.8+instanceMatrix[3].z*0.91;
      float phase=fract(gesture.x*0.718+offset*0.267);
      mat2 flagDirection=mat2(1.0);
      #ifdef MONZA_UMBRELLAS
      vec3 awningAxis=vec3(0.0);
      float awningSine=0.0,awningCosine=1.0;
      if(gesture.w< -3.5){
        vec2 localWind=vec2(dot(normalize(instanceMatrix[0].xz),raceWind),dot(instanceMatrix[2].xz,raceWind));
        awningAxis=vec3(localWind.y,0.0,-localWind.x);
        float gust=0.057+0.033*sin(1.75*raceTime+offset*.24)+0.013*sin(3.97*raceTime+gesture.x);
        awningSine=sin(gust);
        awningCosine=cos(gust);
        objectNormal=objectNormal*awningCosine+cross(awningAxis,objectNormal)*awningSine+awningAxis*dot(awningAxis,objectNormal)*(1.0-awningCosine);
      }else
      #endif
      if(gesture.w< -1.5){
        vec2 localWind=vec2(dot(normalize(instanceMatrix[0].xz),raceWind),dot(instanceMatrix[2].xz,raceWind));
        flagDirection=mat2(localWind,vec2(-localWind.y,localWind.x));
        objectNormal.xz=flagDirection*objectNormal.xz;
      }else if(gesture.w>0.0){
        vec2 seat=instanceMatrix[3].xz+instanceMatrix[0].xz*gesture.z;
        float lag=0.036+phase*0.144;
        vec2 toCar=raceDriver.xy-seat-raceDriver.zw*lag;
        if(raceEntries>0&&phase>0.4){
          int index=min(raceEntries-1,int((phase-0.4)*1.6666*float(raceEntries)));
          vec4 rival=raceField[index];
          vec2 toRival=rival.xy-seat-rival.zw*lag;
          float distanceToRival=length(toRival);
          float interest=(1.0-smoothstep(42.0,73.0,distanceToRival))*smoothstep(-46.0,-9.0,length(toCar)-distanceToRival);
          toCar=mix(toCar,toRival,interest);
        }
        float along=dot(toCar,normalize(instanceMatrix[0].xz));
        float across=dot(toCar,instanceMatrix[2].xz);
        float focus=(1.0-smoothstep(40.0,92.0,length(toCar)))*smoothstep(-1.0,6.0,across);
        float turn=gesture.w*focus*clamp(atan(along,max(across,6.0)),-1.1,1.1);
        turn+=(0.124-0.093*focus)*sin(gesture.x+offset+raceTime*(1.12+phase));
        gaze=mat2(cos(turn),-sin(turn),sin(turn),cos(turn));
        objectNormal.xz=gaze*objectNormal.xz;
      }`).replace('#include <begin_vertex>',`#include <begin_vertex>
      #ifdef MONZA_UMBRELLAS
      if(gesture.w< -3.5){
        vec3 grip=vec3(gesture.y,gesture.z,0.18);
        vec3 local=transformed-grip;
        transformed=grip+local*awningCosine+cross(awningAxis,local)*awningSine+awningAxis*dot(awningAxis,local)*(1.0-awningCosine);
      }else{
      #endif
      vec2 pivot=vec2(gesture.z,0.127);
      transformed.xz=pivot+gaze*(transformed.xz-pivot);
      if(gesture.y!=0.0){
        float support=1.0-smoothstep(23.0,86.0,length(raceDriver.xy-instanceMatrix[3].xz-raceDriver.zw*phase*0.3));
        transformed.x+=gesture.y*(0.071+support*0.066)*sin(gesture.x+offset+raceTime*(2.83+gesture.x*0.35));
        transformed.y+=gesture.y*(0.018+support*0.024)*sin(offset+raceTime*(5.1+phase*2.5));
      }
      if(gesture.w< -1.5){
        float along=-gesture.w-2.0;
        float flutter=gesture.x-along*8.5+offset+raceTime*8.4;
        vec2 rest=along*vec2(.327,.036+.051*sin(along*10.5+gesture.x));
        vec2 cloth=rest+along*vec2(-.009,.044*sin(flutter+gesture.z*.47));
        vec2 shift=flagDirection*cloth;
        transformed.xz+=vec2(shift.x/length(instanceMatrix[0].xz),shift.y)-rest;
        transformed.y+=along*.021*cos(flutter*.7);
      }else if(gesture.w<0.0){
        float flutter=gesture.x+gesture.w*8.5+offset+raceTime*8.4;
        transformed.z-=gesture.w*0.044*sin(flutter+gesture.z*0.47);
        transformed.y-=gesture.w*0.021*cos(flutter*0.7);
      }
      #ifdef MONZA_UMBRELLAS
      }
      #endif`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
      reflectedLight.indirectDiffuse+=diffuseColor.rgb*0.12;`)
  }
  const random=generator(4471)
  function place(point,edge,up,width,side,ahead=0,rain=false){
    const variants=rain?rainRows:rows
    const draw=random()
    const variant=Math.floor(draw*variants.length)
    const row=variants[variant]??=buildRow(variant,track,rain)
    const tint=track.id==='IT'?new T.Color().setRGB(.82+.18*draw,1.04-.15*draw,1.12-.23*draw):0xffffff
    if(track.id==='IT'&&rain){
      const variation=draw*variants.length-variant
      tint.setRGB(.74+.42*variation,1.08-.26*variation,1.21-.53*variation)
    }
    piece(row,material,point,edge,up,ahead,width/11.25,0.99+random()*0.074,1,tint,-side*Math.PI/2)
  }
  function dispose(){
    for(const row of rows)row?.dispose()
    for(const row of rainRows)row?.dispose()
    for(const row of balconyRows)row?.dispose()
    for(const row of boxRows)row.dispose()
    for(const row of ridgeRows.values())row.dispose()
    boxProxy?.dispose()
    material.dispose();distant?.dispose();proxy.dispose()
  }
  function animate(sim){
    clock.value=sim.clock??0
    const east=Math.sin(sim.yaw??0),south=Math.cos(sim.yaw??0),speed=sim.speed??0,lateral=sim.lat??0
    target.value.set(sim.x,sim.z,speed*east+lateral*south,lateral*east-speed*south)
    entries.value=0
    if(!sim.rivals?.length)return
    for(const rival of sim.rivals){
      const road=rival.road
      if(!road||!Number.isFinite(road.x)||!Number.isFinite(road.z)||!Number.isFinite(road.rx)||!Number.isFinite(road.rz))continue
      const offset=rival.side??0,forward=rival.speed??0,across=rival.sideSpeed??0
      const position=field.value[entries.value++]
      position.set(road.x+road.rx*offset,road.z+road.rz*offset,road.rz*forward+road.rx*across,road.rz*across-road.rx*forward)
      if(entries.value===field.value.length)break
    }
  }
  return {place,boxRow,guests,hotelGuests,ridgeAudience,terraceAudience,animate,material,distant,proxy,dispose,finish,field,entries,target,clock}
}

function pitWallData(release){
  const panel=name=>{
    const map=texture(320,132,()=>{})
    map.generateMipmaps=false;map.minFilter=T.LinearFilter;map.anisotropy=1
    const material=new T.MeshBasicMaterial({map,toneMapped:false})
    material.name='monza-monitor-'+name
    release.push(map)
    return material
  }
  const positions=panel('positions'),tyres=panel('tyres')
  const circuit=positions.map.image.getContext('2d'),readings=tyres.map.image.getContext('2d')
  const tones=['#6cc3fb','#ab9aff','#f4ce71']
  const tyreRows=[]
  const markers=[]
  const display=value=>Number.isFinite(value)?String(Math.round(value)):'–'
  let displayedWheels=-1
  let displayedMarkers=0,lastSector=-1,lastPlace,lastStation
  let layout,last=-1,lastLap=0
  function project(path){
    const samples=[[],[],[]]
    let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity
    const gates=path.track.sectors??[0,path.track.length/3,path.track.length*2/3,path.track.length]
    for(const [sector,section] of samples.entries()){
      const span=(gates[sector+1]-gates[sector])/path.step
      const steps=Math.ceil(span/8)
      for(let sample=0;sample<=steps;sample++){
        const station=gates[sector]/path.step+sample/steps*span,index=Math.floor(station),fraction=station-index
        const start=path.get(index),end=path.get(index+1)
        const east=start.x+(end.x-start.x)*fraction,south=start.z+(end.z-start.z)*fraction
        section.push([east,south]);left=Math.min(east,left);right=Math.max(east,right);top=Math.min(south,top);bottom=Math.max(south,bottom)
      }
    }
    const scale=Math.min(179/(right-left),95/(bottom-top))
    const centerX=(left+right)/2,centerZ=(top+bottom)/2
    const angles=[]
    for(const section of samples){
      for(const point of section){
        point[0]=102+(point[0]-centerX)*scale
        point[1]=66+(point[1]-centerZ)*scale
      }
      const [[east,south],[nextEast,nextSouth]]=section
      angles.push(Math.atan2(nextSouth-south,nextEast-east))
    }
    return {path,samples,angles,scale,centerX,centerZ,gates}
  }
  function drawCircuit(ink){
    ink.fillStyle='#0b1621';ink.fillRect(0,0,205,132)
    ink.lineWidth=4;ink.lineJoin='round'
    for(const [sector,section] of layout.samples.entries()){
      ink.strokeStyle=tones[sector];ink.beginPath()
      ink.moveTo(section[0][0],section[0][1])
      for(let i=1;i<section.length;i++)ink.lineTo(section[i][0],section[i][1])
      ink.stroke()
    }
    for(const [sector,section] of layout.samples.entries()){
      ink.save();ink.translate(section[0][0],section[0][1]);ink.rotate(layout.angles[sector])
      if(sector===0){
        for(let row=0;row<4;row++)for(let column=0;column<2;column++){
          ink.fillStyle=(row+column)%2?'#ffffff':'#12171f'
          ink.fillRect(column*3-3,row*3-6,3,3)
        }
      }else{
        ink.fillStyle='#f2fcff';ink.fillRect(-1,-5,2,10)
      }
      ink.restore()
    }
  }
  function moveMarker(index,point,side=0){
    const east=102+(point.x+(point.rx??0)*side-layout.centerX)*layout.scale
    const south=66+(point.z+(point.rz??0)*side-layout.centerZ)*layout.scale
    const marker=markers[index]??={}
    if(marker.east===east&&marker.south===south)return false
    marker.east=east;marker.south=south
    return true
  }
  function update(sim){
    const frame=sim.finished?Infinity:Math.floor((sim.clock??0)*4)
    if(!sim.path||frame===last&&lastLap===sim.lap&&layout?.path===sim.path)return
    let changed=lastLap!==sim.lap||layout?.path!==sim.path
    last=frame;lastLap=sim.lap
    if(updateTyres(sim))changed=true
    if(layout?.path!==sim.path)layout=project(sim.path)
    let count=0
    for(const rival of sim.rivals??[]){
      if(rival.road&&moveMarker(count++,rival.road,rival.side))changed=true
    }
    if(moveMarker(count++,sim))changed=true
    const length=sim.path.track.length
    const station=Number.isFinite(sim.progress)?(sim.progress%length+length)%length:(sim.index??0)*sim.path.step
    const active=sim.finished?2:Number(station>=layout.gates[1])+Number(station>=layout.gates[2])
    const place=sim.settings.race?'P'+(raceFinishPosition(sim)??'–'):'TT'
    if(!changed&&count===displayedMarkers&&active===lastSector&&place===lastPlace&&station===lastStation)return
    displayedMarkers=count;lastSector=active;lastPlace=place;lastStation=station
    drawCircuit(circuit)
    for(let index=0;index<count;index++){
      const {east,south}=markers[index],driver=index===count-1
      circuit.fillStyle=driver?'#61ffe5':'#ffab46'
      circuit.beginPath();circuit.arc(east,south,driver?6:4,0,Math.PI*2);circuit.fill()
    }
    circuit.fillStyle='#204463';circuit.fillRect(205,0,115,132)
    for(const [sector,tone] of tones.entries()){
      circuit.fillStyle=tone;circuit.fillRect(213+sector*34,sector===active?114:118,28,sector===active?9:5)
    }
    circuit.fillStyle='#f2fcff';circuit.font='bold 20px Consolas';circuit.fillText('MONZA',223,28)
    circuit.fillText('LAP '+sim.lap,223,105)
    circuit.fillStyle='#61ffe5';circuit.font='bold 33px Consolas';circuit.fillText(place,230,70)
    positions.map.needsUpdate=true
    tyres.map.needsUpdate=true
  }
  function updateTyres(sim){
    const warnings=wheelAlerts(sim,true),wearEnabled=sim.settings.wear!==false
    let count=0,changed=false
    for(const wheel of sim.wheels??[]){
      const left=wheel.side<0,row=37+(wheel.front?0:48)+(left?0:24)
      const pressure=wheel.pressureKPa,temperature=wheel.temperature
      const corner=wheel.corner??((wheel.front?0:2)+(left?0:1))
      const warning=warnings.find(item=>item.corners[corner])
      const worn=wearEnabled&&wheel.wear>=.8
      const hot=temperature>sim.setup.optimum+18,cold=temperature<sim.setup.optimum-18
      const status=warning?.word??(worn?'WEAR':hot?'HOT':cold?'COLD':'OK')
      const marker=warning?.corners[corner]
      const background=marker==='#ff453d'?'#aa3527':warning||worn||hot?'#96561b':cold?'#23547a':'#125b53'
      const percent=wearEnabled?Number.isFinite(wheel.wear)?display(wheel.wear*100)+'%':'–':'OFF'
      const heat=display(temperature),air=display(pressure)
      const shown=tyreRows[count++]??={}
      if(shown.row===row&&shown.heat===heat&&shown.air===air&&shown.percent===percent&&
        shown.status===status&&shown.background===background&&shown.marker===marker)continue
      shown.row=row;shown.heat=heat;shown.air=air;shown.percent=percent
      shown.label=(wheel.front?'F':'R')+(left?'L':'R')
      shown.status=status;shown.background=background;shown.marker=marker
      changed=true
    }
    if(!changed&&count===displayedWheels)return false
    displayedWheels=count
    readings.fillStyle='#111e29';readings.fillRect(0,0,320,132)
    readings.font='bold 17px Consolas';readings.fillStyle='#e2f4ff';readings.fillText('TYRES  °C   kPa  WEAR  STATUS',10,20,298)
    for(let index=0;index<count;index++){
      const {row,label,heat,air,percent,status,background,marker}=tyreRows[index]
      readings.fillStyle=background
      readings.fillRect(8,row-11,303,21)
      readings.fillStyle='#f1ffff'
      readings.fillText(label,17,row+6)
      readings.fillText(heat,76,row+6,44)
      readings.fillText(air,125,row+6,44)
      readings.fillText(percent,173,row+6,46)
      readings.fillText(status,232,row+6,70)
      if(marker){
        readings.fillStyle=marker;readings.fillRect(8,row-11,5,21)
      }
    }
    return true
  }
  return {positions,tyres,update}
}

function timingFeed(release){
  const map=texture(512,256,()=>{}),ctx=map.image.getContext('2d')
  const material=new T.MeshBasicMaterial({map,toneMapped:false})
  material.name='garage-telemetry'
  release.push(map)
  map.generateMipmaps=false;map.minFilter=T.LinearFilter;map.anisotropy=1
  let last=-1,finished=false,lastLap=0
  const channels=['THROTTLE','BRAKE','SPEED'],tones=['#41ff9c','#ff4951','#1ad2ff']
  const capacity=79,history=new Float64Array(capacity*3)
  let newest=-1,count=0,steady=0
  const shown={}
  function update(sim){
    const frame=Math.floor((sim.clock??0)*9)
    if(frame===last&&finished===sim.finished&&lastLap===sim.lap)return
    if(frame<last||frame-last>9)count=0
    const speed=Math.round(Math.abs(sim.speed??0)*3.6)
    const rev=Math.max(0,Math.min(1,sim.rev??0))
    const throttle=sim.throttle||0,brake=sim.brake||0,pace=Math.min(1,speed/420)
    const append=frame!==last||count===0
    const index=newest*3
    if(!count||throttle!==history[index]||brake!==history[index+1]||pace!==history[index+2])steady=1
    else if(append)steady++
    if(append){
      newest=(newest+1)%capacity
      count=Math.min(capacity,count+1)
    }
    last=frame;finished=sim.finished;lastLap=sim.lap
    history[newest*3]=throttle
    history[newest*3+1]=brake
    history[newest*3+2]=pace
    const showLast=!finished&&completeLapRecord(sim)&&sim.time<9
    const valid=finished||(showLast?sim.lastValid:sim.valid)
    const clock=!finished&&!showLast&&sim.time===0?'0:00.000':formatRaceTime(finished?raceFinishTime(sim,-1):showLast?sim.last:sim.time)
    const label=finished?'TOTAL ':!valid?'VOID ':showLast?'LAST ':'TIME '
    const raceLabel=sim.settings.race?(finished?'FIN  P':'P')+(raceFinishPosition(sim)??'–'):'PIT   /   LIVE'
    const rpm=Math.round(rev*(sim.car?.rpm??0)),gear=sim.reversing?'R':sim.gear
    const lights=Math.round(rev*14),redline=rev>.91
    // Growing and scrolling traces keep drawing until both windows are flat.
    if(steady>capacity&&shown.lap===sim.lap&&shown.raceLabel===raceLabel&&shown.clock===clock&&shown.label===label&&
      shown.speed===speed&&shown.rpm===rpm&&shown.gear===gear&&shown.lights===lights&&shown.redline===redline)return
    shown.lap=sim.lap;shown.raceLabel=raceLabel;shown.clock=clock;shown.label=label
    shown.speed=speed;shown.rpm=rpm;shown.gear=gear;shown.lights=lights;shown.redline=redline
    ctx.fillStyle='#0c1c2e';ctx.fillRect(0,0,512,256)
    ctx.fillStyle='#267299';ctx.fillRect(0,0,512,37)
    ctx.fillStyle='#f1faff';ctx.font='bold 24px Arial';ctx.fillText(raceLabel,15,27,148);ctx.fillText('LAP  '+String(sim.lap).padStart(2,'0'),371,27)
    ctx.fillStyle=valid?'#ecf8ff':'#ff9c85';ctx.font='bold 22px Consolas';ctx.fillText(label+clock,176,27,175)
    ctx.fillStyle='#f1faff';ctx.font='bold 42px Consolas';ctx.fillText(String(speed).padStart(3,'0')+' KM/H',17,88,195)
    for(let light=0;light<14;light++){
      ctx.fillStyle=light>=lights?'#274555':light>=12?'#ff5159':light>=9?'#ffbf49':'#61edb5'
      ctx.fillRect(228+light*11,52,8,12)
    }
    ctx.font='bold 23px Consolas';ctx.fillStyle=redline?'#ff6462':'#b7e9fc'
    ctx.fillText(rpm+' RPM',228,90,150)
    ctx.font='bold 42px Consolas';ctx.fillStyle='#efb236';ctx.fillText('G '+gear,400,88,96)
    ctx.fillStyle='#2d4554'
    for(let line=0;line<5;line++)ctx.fillRect(13,105+line*26,484,2)
    for(let line=0;line<13;line++)ctx.fillRect(13+line*40,105,2,106)
    for(let channel=0;channel<channels.length;channel++){
      const tone=tones[channel],latest=history[newest*3+channel]
      ctx.strokeStyle=tone;ctx.lineWidth=3;ctx.lineJoin='round';ctx.beginPath()
      for(let age=count-1;age>=0;age--){
        const sample=(newest+capacity-age)%capacity
        ctx.lineTo(493-age*6.13,207-98*history[sample*3+channel])
      }
      ctx.stroke()
      const left=16+channel*163
      ctx.fillStyle='#213956';ctx.fillRect(left,220,145,12)
      ctx.fillStyle=tone;ctx.fillRect(left,220,145*latest,12)
      ctx.font='bold 15px Arial';ctx.fillText(channels[channel],left,249)
      ctx.font='bold 16px Consolas';ctx.fillText(channel===2?String(speed):Math.round(latest*100)+'%',left+99,249)
    }
    map.needsUpdate=true
  }
  return {material,update}
}

function doorDrop(section,opening,serial){
  const number=serial===undefined?section+32+opening*3:serial+7
  return number%9===0?3.41:.17+(number*7+opening)%6*.121
}
function garageUse(office){
  if(!office)return 'MOTORSPORT'
  if(office==='TYRES'||office==='GOMME')return 'TYRES'
  if(['STORAGE','RESERVE','SERVICE','SERVIZI'].includes(office))return 'SERVICE'
  if(office.includes('VIP'))return 'HOSPITALITY'
  return 'OFFICIALS'
}

function monzaUnit(number){
  const office=number<=2?'SERVIZI':number<=6?'FIA':number===7?'GOMME':number===28?'PASSAGGIO':number>=58?'VIP':null
  const team=[12,17,22,27,33,38,43,47,53,57].findIndex(end=>number<=end)
  return {office,name:office??teams[team],paint:office?0x244575:paints[team]}
}

export function garageFacade(scene,sites,offset,bay,release,quality=1){
  if(!sites.length)return
  const columns=4,rows=Math.ceil(sites.length/columns),cellWidth=512,cellHeight=192
  const monza=sites.some(site=>site.pitWall),sharp=monza&&quality>.8
  const scale=sharp?1.5:quality>.8?1:.625,wide=sharp&&quality>=2?2:scale
  const atlasWidth=columns*cellWidth*wide,signHeight=sharp?64:cellHeight
  const wallHeight=cellHeight-62,signArea=rows*signHeight*scale
  const atlasHeight=signArea+(sharp?Math.ceil(sites.length/(columns*2))*wallHeight:0)
  function region(index,wall=false){
    const packed=sharp&&wall,across=packed?columns*2:columns
    const width=atlasWidth/across,height=packed?wallHeight:signHeight*scale
    const left=index%across*width,top=Math.floor(index/across)*height+(packed?signArea:0)
    return {left,top,width,height,offset:packed?62:0,vertical:packed?1:scale}
  }
  const map=texture(atlasWidth,atlasHeight,ctx=>{
    function select({left,top,width,height,offset,vertical}){
      ctx.save();ctx.translate(left,top)
      ctx.beginPath();ctx.rect(0,0,width,height);ctx.clip()
      ctx.scale(width/cellWidth,vertical);ctx.translate(0,-offset)
    }
    sites.forEach(({section,doors=2,numberDoors=false,office,label},index)=>{
      const team=teamIndex(section),name=office??teams[team]
      const paint=office?office==='FOM'?'#ab2e35':'#244575':'#'+paints[team].toString(16).padStart(6,'0')
      const sign=region(index)
      select(sign)
      ctx.fillStyle='#bfc6cb';ctx.fillRect(0,0,512,192)
      if(doors===3&&!label){
        for(let door=0;door<3;door++){
          const unit=index*3+3-door,box=monzaUnit(unit),left=door*512/3
          ctx.fillStyle='#'+box.paint.toString(16).padStart(6,'0');ctx.fillRect(left+2,3,167,36)
          if(sharp){
            const trim=ctx.createLinearGradient(0,3,0,39)
            trim.addColorStop(0,'#0f18244b');trim.addColorStop(.28,'#ffffff0c');trim.addColorStop(1,'#070f2232')
            ctx.fillStyle=trim;ctx.fillRect(left+2,3,167,36)
            for(const shift of [5,166])for(const level of [6,36]){
              ctx.fillStyle='#111922';ctx.fillRect(left+shift-.65,level-.55,1.52,1.62)
              ctx.fillStyle='#b8c4c9';ctx.fillRect(left+shift-.48,level-.51,1.19,1.01)
            }
            for(const [part,tint] of ['#03844a','#f6f7f5','#ce3526'].entries()){
              ctx.fillStyle=tint;ctx.fillRect(left+135+part*8,31,8,2.7)
            }
          }
          ctx.fillStyle='#f3f4f7';ctx.font='bold 18px Arial';ctx.fillText(box.name,left+8,26,151)
        }
      }else{
        ctx.fillStyle=paint;ctx.fillRect(6,3,500,36)
        ctx.fillStyle='#f5f5f5';ctx.font='italic 900 24px Arial';ctx.fillText(name,21,30)
        ctx.font='bold 12px Arial';ctx.fillText(garageUse(office).split('').join(' '),317,26,121)
        if(label!==''){ctx.fillStyle='#172431';ctx.fillRect(446,3,60,36)}
        const number=numberDoors?[index*2+1,index*2+2].map(value=>String(value).padStart(2,'0')).join(' / '):String(index+1).padStart(2,'0')
        ctx.fillStyle='#efefea';ctx.font='bold 26px Arial';ctx.fillText(label??number,numberDoors||label?449:460,30,54)
      }
      if(sharp){
        ctx.restore();select(region(index,true))
        ctx.fillStyle='#151c23';ctx.fillRect(0,62,cellWidth,wallHeight)
      }
      for(let door=0;door<doors;door++){
        ctx.save();ctx.scale(2/doors,1)
        const east=6+door*256,depth=ctx.createLinearGradient(0,42,0,192)
        depth.addColorStop(0,'#080d12');depth.addColorStop(0.77,'#253039');depth.addColorStop(1,'#6f7478')
        ctx.fillStyle=depth;ctx.fillRect(east,42,244,150)
        ctx.fillStyle='#292f37';ctx.fillRect(east+25,82,194,85)
        const unit=doors===3&&!label?monzaUnit(index*3+3-door):null
        const doorPaint=unit?'#'+unit.paint.toString(16).padStart(6,'0'):paint
        ctx.fillStyle=doorPaint;ctx.fillRect(east+27,89,190,22)
        ctx.fillStyle='#b9bec4';ctx.font='italic bold 13px Arial';ctx.fillText(unit?.name??name,east+52,105)
        for(const row of [0,1,2]){
          ctx.fillStyle='#d2e9f6';ctx.fillRect(east+14+row*14,55+row*10,214-row*28,2)
          ctx.fillStyle='#e3edff17';ctx.fillRect(east+14+row*14,53+row*10,214-row*28,6)
        }
        const use=garageUse(office??unit?.office)
        if(use==='TYRES'){
          for(let group=0;group<5;group++)for(let layer=0;layer<4;layer++){
            ctx.fillStyle='#080e15';ctx.fillRect(east+22+group*43,116+layer*13,38,12)
            ctx.fillStyle=['#cc4548','#f0d65e','#f3f1ed'][group%3];ctx.fillRect(east+24+group*43,121+layer*13,34,1)
          }
        }else if(office||unit?.office){
          ctx.fillStyle='#52616b';ctx.fillRect(east+24,119,196,48)
          for(let pane=0;pane<4;pane++){
            const left=east+27+pane*49
            ctx.fillStyle='#1b2834';ctx.fillRect(left,121,43,44)
            ctx.fillStyle='#abcad33a';ctx.fillRect(left,124,42,9)
            ctx.fillStyle='#c3ced8';ctx.fillRect(left+2,143,39,2)
          }
        }else for(let cabinet=0;cabinet<4;cabinet++){
          if((door+cabinet+index)%5===0)continue
          const left=east+26+cabinet*49
          ctx.fillStyle=doorPaint;ctx.fillRect(left,129,46,38)
          ctx.fillStyle='#a7b5ba';ctx.fillRect(left,126,45,3)
          ctx.fillStyle='#0b1425';ctx.fillRect(left+4,131,38,33)
          for(let drawer=0;drawer<5;drawer++){
            ctx.fillStyle='#6a7681';ctx.fillRect(left+8,133+drawer*6,30,2)
          }
        }
        const coating=ctx.createLinearGradient(east,0,east+244,0)
        coating.addColorStop(0,'#010508c9');coating.addColorStop(0.5,'#111a201c');coating.addColorStop(1,'#000410bf')
        ctx.fillStyle=coating;ctx.fillRect(east,42,244,150)
        ctx.restore()
      }
      if(sharp){ctx.restore();select(sign)}
      if(doors===3)for(let door=0;door<doors;door++){
        const left=6+door*512/doors
        const number=index*doors+(label?door+1:doors-door),closed=label?doorDrop(section,doors-1-door)>1:(number-1)%11===0
        ctx.fillStyle='#1c2229';ctx.fillRect(left,42,159,20)
        ctx.fillStyle='#eef1f4';ctx.font='bold 17px Arial';ctx.fillText(String(number).padStart(2,'0'),left+8,58)
        ctx.fillStyle=closed?'#ffb43d':'#7deed8';ctx.fillRect(left+33,45,2,14)
        const status=label?(closed?'FERMÉ':'OUVERT'):number===28?'PEDONALE':closed?'CHIUSO':'BOX  APERTO'
        ctx.font='bold 12px Arial';ctx.fillText(status,left+42,56)
        ctx.fillStyle='#75808b';ctx.fillRect(left+134,48,17,2);ctx.fillRect(left+134,53,17,2)
      }
      ctx.restore()
    })
  })
  release.push(map)
  const positions=[],coords=[],faces=[]
  sites.forEach(({point,front,pitch=bay,doors,label,loadingDepth,pitWall},index)=>{
    const sign=region(index)
    function uv(area,horizontal,vertical){
      coords.push((area.left+horizontal*area.width)/atlasWidth,1-(area.top+(vertical-area.offset)*area.vertical)/atlasHeight)
    }
    function panel(depth,bottom,upper,start,end,extent=1,rear=false){
      const base=positions.length/3,area=region(index,start>=63/cellHeight)
      for(const [height,texel] of [[bottom,end],[upper,start]])for(const fraction of [0,extent]){
        const shift=pitch*(.5-fraction)*(rear?-1:1)
        const [east,up,south]=offset(point,front+depth,height)
        positions.push(east+point.rz*shift,up+point.grade*shift,south-point.rx*shift)
        uv(area,.002+.996*fraction,texel*cellHeight)
      }
      faces.push(base,base+1,base+2,base+2,base+1,base+3)
    }
    if(doors===3){
      panel(-0.31,3.27,4.484,0.005,62/192)
      panel(5.96,.015,3.31,63/192,.995,!label&&index===9?2/3:1)
      if(pitWall){
        const base=positions.length/3
        for(const [height,texel] of [[1.067,61],[1.768,4]])for(const end of [-1,1]){
          const shift=-end*1.038
          const [east,up,south]=offset(point,pitWall,height)
          positions.push(east+point.rz*shift,up+point.grade*shift,south-point.rx*shift)
          uv(sign,.5+end*.154,texel)
        }
        faces.push(base,base+1,base+2,base+2,base+1,base+3)
      }
    }else{
      panel(-.216,3.51,4.484,.005,42/192)
      panel(5.94,.015,3.53,43/192,.995)
      if(loadingDepth)panel(loadingDepth+.155,3.56,4.31,.005,42/192,1,true)
    }
  })
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(coords,2))
  geo.setIndex(faces);geo.computeVertexNormals()
  const mesh=new T.Mesh(geo,luminousPrint(new T.MeshLambertMaterial({map,side:T.DoubleSide,emissiveMap:map,emissive:0x565656})))
  if(monza)mesh.name='monza-garage-fascia'
  mesh.receiveShadow=true;scene.add(mesh)
}

const entryLamp={inset:.37,height:3.235,depth:.14,trim:.24,thickness:.047}
const apronSpan=5.86,apronLevel=.011

function garageApron(release,doors,wet,reflectLamps,monza){
  const random=generator(72161)
  const water=wet?texture(512,256,context=>{
    const noise=generator(1984)
    context.fillStyle='#c2c2c2';context.fillRect(0,0,512,256)
    for(let patch=0;patch<47;patch++){
      const center=noise()*512,top=noise()*256,size=6+noise()*52
      context.save();context.translate(center,top);context.rotate(noise()*.78-.39);context.scale(1,.31+noise()*.61)
      const gradient=context.createRadialGradient(0,0,0,0,0,size)
      gradient.addColorStop(0,'#232323e0');gradient.addColorStop(.66,'#3c3c3c9f');gradient.addColorStop(1,'#62626200')
      context.fillStyle=gradient;context.fillRect(-size,-size,size*2,size*2);context.restore()
    }
    const drainage=context.createLinearGradient(0,16,0,73)
    drainage.addColorStop(0,'#a6a6a600');drainage.addColorStop(.24,'#737373d4')
    drainage.addColorStop(.54,'#404040d9');drainage.addColorStop(1,'#a8a8a800')
    context.fillStyle=drainage;context.fillRect(0,16,512,57)
    for(let channel=0;channel<18;channel++){
      const across=noise()*512,reach=36+noise()*107
      context.strokeStyle='#4c4c4c98';context.lineWidth=1.4+noise()*2.2
      context.beginPath();context.moveTo(across,43)
      context.bezierCurveTo(across+9,50,across-10,48+reach*.53,across+noise()*15,43+reach);context.stroke()
    }
    context.fillStyle='#dddddd';context.fillRect(0,31,512,12)
    for(let spot=0;spot<6800;spot++){
      context.fillStyle=spot%2?'#e3e3e326':'#1b1b1b1f'
      context.fillRect(noise()*512,noise()*256,.62+noise(),.4+noise())
    }
  }):null
  if(water){water.colorSpace=T.NoColorSpace;release.push(water)}
  function paving(context,crossing){
    context.fillStyle=wet?'#626769':'#85898b';context.fillRect(0,0,1024,512)
    for(let index=0;index<doors;index++){
      const span=1024/doors,seam=index*span
      context.fillStyle='#424952';context.fillRect(seam,0,2,512)
      context.fillStyle='#b4b6b7';context.fillRect(seam+2,0,1,512)
      if(crossing&&index===doors-1){
        const scale=512/apronSpan,margin=.74*1024/(196.3/16)
        context.save();context.translate(seam,0)
        for(let stripe=0;stripe<7;stripe++){
          const center=(4.56-.68*stripe)*scale
          context.fillStyle=wet?'#abb3b8':'#dadbda'
          context.fillRect(margin,center-.155*scale,span-margin*2,.31*scale)
          for(let chip=0;chip<222;chip++){
            const left=margin+random()*(span-margin*2)
            context.fillStyle=random()>.5?'#343e4847':'#151f2135'
            context.fillRect(left,center+(random()-.5)*.31*scale,.6+random()*2.5,1+random()*3)
          }
        }
        for(let trace=0;trace<86;trace++){
          const left=span*(.27+random()*.46),top=random()*512
          context.save();context.translate(left,top);context.rotate(random()*.42-.21)
          context.fillStyle='#18202b1c';context.fillRect(-4,-9,8,12);context.fillRect(-3,6,6,5)
          context.restore()
        }
        context.restore()
        continue
      }
      for(const side of [-1,1]){
        const mark=seam+span*(.5+side*.182)
        const fade=context.createLinearGradient(mark-21,0,mark+21,0)
        fade.addColorStop(0,'#19202700');fade.addColorStop(0.5,'#19202748');fade.addColorStop(1,'#19202700')
        context.fillStyle=fade;context.fillRect(mark-21,0,42,512)
        for(let streak=0;streak<6;streak++){
          const origin=mark+random()*29-14,curve=side*(8+random()*62)
          context.lineWidth=.7+random()*4;context.strokeStyle='#151c2419'
          context.beginPath();context.moveTo(origin,0);context.bezierCurveTo(origin,115,origin+curve*.19,383,origin+curve,512);context.stroke()
        }
      }
    }
    context.fillStyle='#4a5057';context.fillRect(0,63,1024,23)
    for(let slot=0;slot<256;slot++){
      context.fillStyle=slot%16?'#282c32':'#b0b3b5';context.fillRect(slot*4,65,2,19)
      context.fillStyle='#999fa4';context.fillRect(slot*4+2,65,1,19)
    }
    for(let sample=0;sample<11700;sample++){
      context.fillStyle=sample%3?'#eff5f614':'#181c2326'
      context.fillRect(random()*1024,random()*512,0.6+random()*1.7,0.5+random()*1.4)
    }
  }
  const map=texture(1024,monza?1024:512,context=>{
    paving(context,false)
    if(monza){context.translate(0,512);paving(context,true)}
  })
  release.push(map)
  const material=new T.MeshStandardMaterial({map,roughness:wet?.58:.83,roughnessMap:water,bumpMap:map,bumpScale:wet?.011:.018,envMapIntensity:wet?.66:.23})
  material.userData.apron=true
  material.userData.staticPositions=true
  if(wet){
    const clock={value:0}
    material.userData.rainClock=clock
    const windLength=Math.hypot(rainfallWind.east,rainfallWind.south)||1
    const wind={value:new T.Vector2(rainfallWind.east/windLength,rainfallWind.south/windLength)}
    if(reflectLamps)material.userData.entryRun=new T.Vector4(0,0,0,0)
    material.customProgramCacheKey=()=>reflectLamps?'apron-entry-lamp-v2':'apron-rain-v1'
    material.onBeforeCompile=shader=>{
      shader.uniforms.apronClock=clock
      shader.uniforms.apronWind=wind
      shader.vertexShader='varying vec2 apronWorld;\n'+shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
        apronWorld=vec2(0.0);
        #ifdef USE_INSTANCING
          apronWorld=(modelMatrix*instanceMatrix*vec4(transformed,1.0)).xz;
        #endif`)
      shader.fragmentShader='varying vec2 apronWorld; uniform float apronClock; uniform vec2 apronWind;\n'+shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        vec2 tile=apronWorld*2.65;
        vec2 seed=fract(floor(tile)*vec2(0.17451,0.85931));
        seed=fract(seed.yx*(seed.xy+vec2(43.7,19.83)));
        float life=fract(apronClock*(1.42+seed.y)+seed.x);
        vec2 delta=fract(tile)-0.5-(seed-0.5)*0.28-apronWind*life*0.065;
        float radius=length(delta);
        float crest=radius-life*0.245;
        float pond=1.0-smoothstep(0.19,0.39,roughnessFactor);
        diffuseColor.rgb*=1.0-0.19*pond;
        float distanceFade=1.0-smoothstep(9.0,35.0,length(vViewPosition));
        float ring=sin(crest*103.0)*exp(-crest*crest*657.0)*smoothstep(0.0,0.14,life)*(1.0-life);
        vec2 slope=delta/max(0.01,radius)*(0.14*ring*pond*distanceFade);
        normal=normalize(normal+mat3(viewMatrix)*vec3(slope.x,0.0,slope.y));`)
      if(reflectLamps){
        shader.uniforms.entryStrip={value:new T.Vector4(entryLamp.inset,entryLamp.height-entryLamp.thickness*.5-apronLevel,entryLamp.depth*.5,entryLamp.trim*.5)}
        shader.uniforms.entryRun={value:material.userData.entryRun}
        const basis='uniform vec4 entryRun; varying vec4 apronAlong; varying vec3 apronAcross; varying float entryOrigin;\n'
        shader.vertexShader=basis+shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
          apronAlong=vec4(0.0,0.0,1.0,1.0);
          apronAcross=vec3(1.0,0.0,0.0);
          entryOrigin=0.0;
          #ifdef USE_INSTANCING
            mat3 apronFrame=mat3(modelViewMatrix)*mat3(instanceMatrix);
            apronAlong=vec4(normalize(apronFrame[0]),length(apronFrame[0]));
            apronAcross=normalize(apronFrame[1]);
            float entryCount=round(entryRun.x/(entryRun.z*3.0));
            float panelEnd=float(gl_InstanceID+1);
            entryOrigin=3.0*(min(panelEnd,entryCount)*entryRun.z+max(0.0,panelEnd-entryCount)*entryRun.w);
          #endif`)
        shader.fragmentShader=basis+'uniform vec4 entryStrip;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
          vec3 apronUp=normalize(cross(apronAlong.xyz,apronAcross));
          vec3 apronEye=normalize(vViewPosition);
          vec3 filmNormal=normalize(mix(apronUp,normal,0.27));
          vec3 lampRay=reflect(-apronEye,filmNormal);
          float rise=dot(apronUp,lampRay);
          float rayLength=entryStrip.y/max(0.12,rise);
          float nearestEdge=(vRoughnessMapUv.y-1.0)*${apronSpan}+entryStrip.x+rayLength*dot(apronAcross,lampRay);
          float station=entryOrigin-vMapUv.x*apronAlong.w-rayLength*dot(apronAlong.xyz,lampRay);
          float baySpan=station<entryRun.x?entryRun.z:entryRun.w;
          float lampEnd=abs(mod(station-entryRun.x,baySpan)-baySpan*0.5);
          float blur=0.023+rayLength*roughnessFactor*0.13;
          float strip=1.0-smoothstep(max(0.0,entryStrip.z-blur),entryStrip.z+blur,abs(nearestEdge));
          float gap=baySpan*0.5-entryStrip.w;
          strip*=step(0.0,station)*step(station,entryRun.x+entryRun.y)*(1.0-smoothstep(gap-0.12,gap+0.09,lampEnd));
          strip*=smoothstep(0.12,0.25,rise)*distanceFade*pond/(1.0+blur*4.5);
          float waterFresnel=0.02+0.98*pow(1.0-clamp(dot(apronEye,filmNormal),0.0,1.0),5.0);
          totalEmissiveRadiance+=vec3(0.72,0.87,1.0)*strip*(0.24+2.1*waterFresnel);`)
      }
    }
  }
  return sheetCoordinates(material,monza)
}

function garageDivider(release,monza){
  const map=texture(768,416,context=>{
    const wall=context.createLinearGradient(0,0,0,416)
    wall.addColorStop(0,'#587180');wall.addColorStop(.22,'#a8b9c4')
    wall.addColorStop(.74,'#87949c');wall.addColorStop(1,'#33404c')
    context.fillStyle=wall;context.fillRect(0,0,768,416)
    for(const center of [128,384,640]){
      context.save();context.translate(center,18);context.scale(.67,1.85)
      const spill=context.createRadialGradient(0,0,5,0,0,219)
      spill.addColorStop(0,'#ffffffed');spill.addColorStop(.39,'#e2f7ff86');spill.addColorStop(1,'#c0dbff00')
      context.fillStyle=spill;context.fillRect(-220,-20,440,240);context.restore()
    }
    for(let joint=0;joint<=768;joint+=128){
      context.fillStyle='#1d324967';context.fillRect(joint-1,0,2,416)
      context.fillStyle='#f4ffff68';context.fillRect(joint+1,0,1,416)
      for(const height of [42,158,284,363])for(const shift of [-7,7]){
        context.fillStyle='#53636e';context.fillRect(joint+shift-1,height,2,3)
      }
    }
    context.fillStyle='#344654';context.fillRect(0,379,768,37)
    context.fillStyle='#b3c6cf';context.fillRect(0,380,768,3)
    context.fillStyle='#17222e';context.fillRect(0,406,768,10)
  })
  const finish=luminousPrint(new T.MeshLambertMaterial({map,emissiveMap:map,emissive:0x616671}))
  finish.name=monza?'monza-garage-divider':'pit-garage-divider'
  release.push(map)
  return finish
}

function toolDrawers(release){
  const map=texture(288,384,context=>{
    context.fillStyle='#0c141e';context.fillRect(0,0,288,384)
    let top=5
    for(const [index,label] of ['01  CHIAVI','02  BUSSOLE','03  PINZE','04  MISURA','05  ELETTRICO','06  RICAMBI'].entries()){
      const height=42+Math.floor(index/2)*18
      const steel=context.createLinearGradient(0,top,0,top+height)
      steel.addColorStop(0,'#6d7e8f');steel.addColorStop(.13,'#182331')
      steel.addColorStop(.65,'#3c4956');steel.addColorStop(1,'#2a3440')
      context.fillStyle=steel;context.fillRect(4,top,280,height-3)
      context.fillStyle='#111822';context.fillRect(13,top+3,262,11)
      context.fillStyle='#81909a';context.fillRect(16,top+2,256,7)
      context.fillStyle='#e2ebed';context.fillRect(16,top+2,256,2)
      context.fillStyle='#c9ced0';context.fillRect(16,top+18,74,14)
      context.fillStyle='#172332';context.font='bold 10px Arial';context.fillText(label,20,top+29,66)
      context.fillStyle=index%2?'#ebaa52':'#88cebc';context.fillRect(258,top+19,12,4)
      top+=height
    }
    for(let slot=0;slot<19;slot++){
      context.fillStyle='#455668';context.fillRect(13+slot*14,368,9,12)
      context.fillStyle='#060c13';context.fillRect(13+slot*14,368,9,9)
    }
  })
  const material=luminousPrint(new T.MeshLambertMaterial({map,emissiveMap:map,emissive:0x6e7174}))
  material.name='monza-tool-drawers'
  release.push(map)
  return material
}

function telemetryKeyboard(release){
  const map=texture(512,192,context=>{
    context.fillStyle='#101820';context.fillRect(0,0,512,192)
    const labels=['1234567890','QWERTYUIOP','ASDFGHJKL','ZXCVBNM']
    for(const [row,keys] of labels.entries()){
      const top=12+row*35,start=13+row*9
      for(let index=0;index<keys.length;index++){
        const left=start+index*33
        context.fillStyle='#8391a1';context.fillRect(left,top,30,30)
        context.fillStyle='#344052';context.fillRect(left,top+2,30,28)
        context.fillStyle='#eef1f4';context.font='bold 14px Arial';context.fillText(keys[index],left+5,top+17)
      }
    }
    context.fillStyle='#566273';context.fillRect(88,152,219,26)
    context.fillStyle='#b2bcc0';context.fillRect(89,152,218,2)
    for(const [index,label] of ['PIT','LAP','RADIO','RESET'].entries()){
      const top=12+index*43
      context.fillStyle=['#327363','#1e5178','#435265','#a12b35'][index];context.fillRect(389,top,109,36)
      context.fillStyle='#ffffff';context.font='bold 19px Arial';context.fillText(label,398,top+25)
    }
  })
  const material=new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.001,roughness:.63})
  material.name='monza-telemetry-keys'
  release.push(map,material)
  return sheetCoordinates(material)
}

function floorPool(release){
  const map=texture(256,512,context=>{
    for(const center of [72,245,426]){
      context.save()
      context.translate(128,center)
      context.scale(1.3,1)
      const fade=context.createRadialGradient(0,0,8,0,0,106)
      fade.addColorStop(0,'#c7ecff5c')
      fade.addColorStop(0.48,'#c6edff33')
      fade.addColorStop(1,'#b6daff00')
      context.fillStyle=fade
      context.fillRect(-104,-106,208,212)
      context.restore()
    }
    const random=generator(2914)
    for(let grain=0;grain<2304;grain++){
      context.fillStyle='#c2ddf01f'
      context.fillRect(random()*251,random()*511,0.45+random()*3.1,0.89)
    }
  })
  release.push(map)
  const pool=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,blending:T.AdditiveBlending})
  pool.userData.staticPositions=true
  pool.onBeforeCompile=shader=>{
    shader.vertexShader='varying float floorFade;\n'+shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
      floorFade=1.0-smoothstep(82.0,122.0,length(mvPosition.xyz));`)
    shader.fragmentShader='varying float floorFade;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      diffuseColor.a*=floorFade;`)
  }
  return pool
}

function paintPanel(ctx,letters,subline,flag){
  ctx.fillStyle='#182532';ctx.fillRect(0,0,1536,192)
  const height=Math.min(153,214/flag.aspect),width=height*flag.aspect
  ctx.save();ctx.transform(1,0,-0.12,1,149-width/2,96-height/2)
  ctx.drawImage(flag.material.map.image,0,0,width,height)
  ctx.restore();ctx.fillStyle='#e6e9ef';ctx.font='italic 900 98px Arial';ctx.fillText(letters,281,103,1210)
  ctx.fillStyle='#a4bac9';ctx.font='600 39px Arial';ctx.fillText(subline,289,162,1180)
}

function panel(letters,subline,flag){
  return texture(1536,192,ctx=>paintPanel(ctx,letters,subline,flag))
}

function sectionAtlas(number,title,count,flag,release){
  const sections=monzaSections[number],labels=[]
  const map=texture(1536,192*count,context=>{
    for(let row=0;row<count;row++){
      const start=sections?Math.floor(row*sections.length/count):0
      const end=sections?Math.floor((row+1)*sections.length/count):0
      const code=sections?sections.slice(start,Math.max(start+1,end)):''
      const label=sections?String(number).padStart(2,'0')+code:String(number+row)
      labels.push(label)
      paintPanel(context,label+'   '+title,'A U T O D R O M O    /    M O N Z A',flag)
      context.translate(0,192)
    }
  })
  const material=new T.MeshLambertMaterial({map})
  material.name='monza-stand-'+number
  material.userData.sections=labels
  release.push(map)
  return panelCoordinates(material,count)
}

function tentSurface(bay,detail){
  const coords=[],faces=[],colors=[],uv=[],subdivisions=detail?40:16,rowWidth=subdivisions+1
  const fabric=new T.Color(0xf5efe2),seam=new T.Color(0xdad4c6)
  for(let row=0;row<=subdivisions;row++)for(let col=0;col<=subdivisions;col++){
    const across=2*col/subdivisions-1,forward=2*row/subdivisions-1
    const reach=Math.max(Math.abs(across),Math.abs(forward))
    const gap=Math.abs(Math.abs(across)-Math.abs(forward))
    const tension=reach?gap/reach:0
    const sag=Math.sin(Math.PI*reach)**.83*(.21+1.41*Math.sqrt(tension))
    const wrinkle=detail?.023*Math.sin(gap*51)*Math.sin(Math.PI*reach):0
    const drape=5.14-4.66*reach-sag+wrinkle-.19*gap
    coords.push(across*8.07,drape,(bay+0.01)*forward*0.5)
    uv.push(col/subdivisions,row/subdivisions)
    const color=gap<.001||reach===1?seam:fabric
    colors.push(color.r,color.g,color.b)
    if(row&&col){
      const last=row*rowWidth+col
      faces.push(last,last-rowWidth,last-1,last-1,last-rowWidth,last-rowWidth-1)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('position',new T.Float32BufferAttribute(coords,3));geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setIndex(faces);geo.computeVertexNormals();return geo
}

function canopyFabric(release){
  const map=texture(1024,1024,ctx=>{
    const random=generator(1125)
    ctx.fillStyle='#fcfaf4';ctx.fillRect(0,0,1024,1024)
    for(let thread=0;thread<1024;thread+=2){
      ctx.fillStyle=random()>.4?'#7f796c09':'#88755c12'
      ctx.fillRect(thread,0,1,1024);ctx.fillRect(0,thread,1024,1)
    }
    ctx.translate(512,512)
    for(let side=0;side<4;side++){
      ctx.rotate(Math.PI/2)
      ctx.fillStyle='#998d735e';ctx.fillRect(-512,502,1024,10)
      for(let unit=-4;unit<4;unit++){
        ctx.save();ctx.rotate(-Math.atan(unit/4))
        ctx.fillStyle='#9f907b38';ctx.fillRect(-3,0,6,730)
        ctx.fillStyle='#ffffffcf';ctx.fillRect(-1,0,1.7,730)
        for(let stitch=0;stitch<730;stitch+=4){
          ctx.fillStyle='#5d503d54';ctx.fillRect(-2,stitch,.8,2.1);ctx.fillRect(2,stitch,.8,2.1)
        }
        ctx.restore()
      }
    }
  })
  release.push(map)
  return map
}

function broadcasterAim(material,driver,axle){
  material.onBeforeCompile=shader=>{
    shader.uniforms.aimCar=driver
    shader.uniforms.cameraAxle={value:axle}
    shader.vertexShader=`uniform vec3 aimCar;uniform float cameraAxle;\n${shader.vertexShader}`
      .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
        mat4 anchor=modelMatrix*instanceMatrix;
        vec3 delta=aimCar-anchor[3].xyz+anchor[1].xyz*cameraAxle;
        float ahead=dot(anchor[0].xyz,delta);
        float lateral=dot(anchor[2].xyz,delta);
        float reach=length(delta.xz);
        float focus=smoothstep(-1.0,4.0,ahead)*(1.0-smoothstep(56.0,133.0,reach));
        float pan=focus*clamp(atan(lateral,max(ahead,2.0)),-1.26,1.26);
        float sightline=atan(delta.y,max(reach,3.0))-asin(cameraAxle/max(3.0,length(delta)));
        float tilt=mix(-.083,clamp(sightline,cameraAxle>0.0?-.51:-.48,.19),focus);
        mat2 pitchLens=mat2(cos(tilt),sin(tilt),-sin(tilt),cos(tilt));
        mat2 panLens=mat2(cos(pan),sin(pan),-sin(pan),cos(pan));
        objectNormal.xy=pitchLens*objectNormal.xy;
        objectNormal.xz=panLens*objectNormal.xz;`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        transformed.y+=cameraAxle;
        transformed.xy=pitchLens*transformed.xy;
        transformed.y-=cameraAxle;
        transformed.xz=panLens*transformed.xz;`)
  }
}

function coolingRotor(){
  const positions=[],indices=[],colors=[]
  const tint=new T.Color()
  for(let blade=0;blade<6;blade++){
    const start=positions.length/3
    for(let ring=0;ring<=8;ring++)for(let rib=0;rib<=4;rib++){
      const span=ring/8,chord=rib/4-.5,tip=Math.max(0,span-.875)*8
      const radius=.049+.315*span-.009*tip*tip*chord*chord*4
      const angle=blade*Math.PI/3+.237*span*span+(.754-.342*span)*chord
      const twist=(.038-.015*span)*chord+.0056*(1-4*chord*chord)
      positions.push(twist,radius*Math.cos(angle),radius*Math.sin(angle))
      tint.set(ring===8?0xe9b55d:rib===4?0x71818d:0xb9c3c7)
      colors.push(tint.r,tint.g,tint.b)
      if(ring&&rib){
        const corner=start+ring*5+rib
        indices.push(corner-6,corner-1,corner,corner-6,corner,corner-5)
      }
    }
  }
  const rotor=new T.BufferGeometry()
  rotor.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  rotor.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  rotor.setIndex(indices);rotor.computeVertexNormals()
  rotor.name='monza-cooling-rotor'
  rotor.boundingSphere=new T.Sphere(new T.Vector3(),.368)
  return rotor
}

function broadcastRig(driver,monza){
  const vertices=[],indices=[],normals=[],colors=[]
  const cube=new T.BoxGeometry(),ring=new T.CylinderGeometry(.5,.5,1,24),vertex=new T.Vector3()
  function part(shape,east,up,along,width,height,depth,paint){
    const col=new T.Color(paint),start=vertices.length/3
    for(let index=0;index<shape.attributes.position.count;index++){
      vertex.fromBufferAttribute(shape.attributes.position,index)
      vertices.push(east+width*vertex.x,up+height*vertex.y,along+depth*vertex.z)
      colors.push(col.r,col.g,col.b)
      vertex.fromBufferAttribute(shape.attributes.normal,index)
      normals.push(vertex.x,vertex.y,vertex.z)
    }
    for(const index of shape.index.array)indices.push(start+index)
  }
  ring.rotateZ(Math.PI/2)
  part(cube,-.061,0,0,.76,.354,.361,ivory)
  part(cube,-.044,-.187,0,.59,.066,.273,slate)
  part(cube,-.417,.023,0,.116,.361,.343,slate)
  part(cube,-.256,.251,0,.107,.162,.144,nickel)
  part(cube,-.345,.336,0,.109,.248,.353,black)
  part(cube,-.407,.336,0,.032,.199,.311,0x456372)
  part(cube,.148,.192,0,.081,.031,.124,rosso)
  for(const side of [-1,1]){
    part(cube,.069,.039,.182*side,.397,.102,.016,0x193255)
    part(cube,.069,.026,.193*side,.231,.018,.012,ivory)
    part(cube,-.214,-.004,.188*side,.12,.174,.016,slate)
    for(let groove=0;groove<6;groove++)part(cube,-.266+groove*.019,-.006,.198*side,.008,.137,.01,black)
  }
  for(const [east,width,diameter,paint] of [[.35,.142,.295,slate],[.46,.143,.263,black],[.55,.058,.328,nickel],[.615,.082,.349,black],[.663,.044,.28,0x1c3554],[.69,.018,.186,0x132336],[.702,.013,.091,0x4b6472]]){
    part(ring,east,0,0,width,diameter,diameter,paint)
  }
  for(const side of [-1,1]){
    part(cube,.668,side*.189,0,.271,.018,.426,black)
    part(cube,.668,0,side*.205,.271,.361,.016,black)
  }
  const axle=monza?.183:0
  if(monza){
    ring.rotateY(Math.PI/2)
    part(ring,0,-axle,0,.152,.152,.375,slate)
    for(const side of [-1,1]){
      part(ring,0,-axle,side*.191,.122,.122,.024,nickel)
      part(ring,0,-axle,side*.205,.073,.073,.018,black)
      part(cube,0,-axle,side*.216,.053,.009,.008,stone)
    }
  }
  cube.dispose();ring.dispose()
  const geometry=new T.BufferGeometry(),material=new T.MeshLambertMaterial({vertexColors:true})
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setIndex(indices)
  geometry.userData.drawDistance=251
  geometry.userData.broadcastCamera=true
  geometry.userData.axle=axle
  const pivot=new T.Vector3(0,-axle,0)
  let extent=0
  for(let index=0;index<geometry.attributes.position.count;index++){
    vertex.fromBufferAttribute(geometry.attributes.position,index)
    extent=Math.max(extent,vertex.distanceToSquared(pivot))
  }
  geometry.boundingSphere=new T.Sphere(pivot,Math.sqrt(extent)+.001)
  broadcasterAim(material,driver,axle)
  return {geometry,material}
}

function crewSurface(segments,rings,point){
  const positions=[],colors=[],indices=[]
  for(const [row,index] of rings.entries()){
    for(let corner=0;corner<segments;corner++){
      const angle=2*Math.PI*corner/segments
      point(index,angle,Math.cos(angle),Math.sin(angle),positions,colors)
      if(!row)continue
      const edge=row*segments+corner,next=row*segments+(corner+1)%segments
      indices.push(edge-segments,edge,next,next,next-segments,edge-segments)
    }
  }
  const last=(rings.length-1)*segments
  for(let corner=1;corner<segments-1;corner++)indices.push(0,corner,corner+1,last,last+corner+1,last+corner)
  const mesh=new T.BufferGeometry()
  mesh.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  mesh.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  mesh.setIndex(indices);mesh.computeVertexNormals()
  return mesh
}

function crewBoot(release){
  const profile=[
    [0,-.109,.178,.064,0x10131b],[.014,-.114,.197,.07,0x111824],
    [.025,-.114,.199,.071,0x536573],[.032,-.11,.198,.071,0x768491],
    [.039,-.109,.194,.068,0x17212a],[.068,-.111,.178,.067,0x202733],
    [.082,-.106,.128,.063,0x1f2732],[.119,-.091,.078,.062,0x384452],
    [.137,-.088,.071,.065,0x192638]
  ]
  const color=new T.Color()
  function upper(index,angle,front,side,positions,colors){
    const [height,heel,toe,width,paint]=profile[index]
    const along=Math.sign(front)*Math.pow(Math.abs(front),.69)
    const span=Math.sign(side)*Math.pow(Math.abs(side),.74)
    positions.push((toe+heel+(toe-heel)*along)*.5,height,width*span*(1+.12*front))
    color.setHex(paint);colors.push(color.r,color.g,color.b)
  }
  const near=crewSurface(12,[0,1,2,3,4,5,6,7,8],upper),far=crewSurface(6,[0,5,8],upper)
  near.name='monza-work-boot';far.name='monza-work-boot-far'
  near.userData.distant=far;near.userData.detailDistance=49;near.userData.drawDistance=295;near.userData.grounded=true
  release.push(near,far)
  return near
}

function crewJacket(release,wet){
  const profile=[
    [-.5,.35,.32,.61],[-.424,.462,.412,.92],[-.294,.476,.426,.69],[-.214,.419,.399,.96],
    [-.105,.46,.403,.79],[-.067,.438,.393,.6],[.036,.475,.422,.91],[.069,.469,.417,.82],
    [.198,.499,.454,.97],[.255,.502,.488,1],[.344,.478,.501,.94],[.415,.416,.441,.87],
    [.472,.335,.282,.91],[.5,.303,.228,.74]
  ]
  function tailor(index,angle,front,side,positions,colors){
    const [height,depth,span,tone]=profile[index]
    const pleat=Math.sin(angle*4+height*9)*(.5-Math.abs(height))*.05
    const shade=tone*(1+pleat*5)*(Math.abs(side)>.85?.66:front<-.6?.91:1)
    positions.push(depth*front*(1+pleat),height,span*side*(1-pleat))
    colors.push(shade,shade,shade)
  }
  const near=crewSurface(14,profile.map((_,index)=>index),tailor),far=crewSurface(7,[0,4,10,13],tailor)
  const fabric=new T.MeshLambertMaterial({vertexColors:true,color:wet?0xe0e7ec:0xffffff})
  near.name='monza-crew-jacket';far.name='monza-crew-jacket-far'
  near.userData.distant=far;near.userData.detailDistance=72;near.userData.drawDistance=295
  release.push(near,far,fabric)
  return {geometry:near,material:fabric}
}

function headsetCrew(field){
  const vertices=[],colors=[],indices=[],tints=[]
  const sphere=new T.SphereGeometry(.5,8,6),tube=new T.CylinderGeometry(.5,.5,1,6)
  const rotation=new T.Quaternion(),position=new T.Vector3(),scale=new T.Vector3(),transform=new T.Matrix4(),vertex=new T.Vector3()
  function part(shape,east,up,along,width,height,depth,paint,yaw=0,roll=0){
    rotation.setFromEuler(new T.Euler(0,yaw,roll,'YXZ'))
    transform.compose(position.set(east,up,along),rotation,scale.set(width,height,depth))
    const tint=new T.Color(paint??0xffffff),start=vertices.length/3
    for(let index=0;index<shape.attributes.position.count;index++){
      vertex.fromBufferAttribute(shape.attributes.position,index).applyMatrix4(transform)
      vertices.push(vertex.x,vertex.y,vertex.z);colors.push(tint.r,tint.g,tint.b)
      tints.push(paint===null?1:0)
    }
    for(const index of shape.index.array)indices.push(start+index)
  }
  function rod(start,end,thickness,paint){
    const [east,up,along]=start,dx=end[0]-east,dy=end[1]-up,dz=end[2]-along
    part(tube,east+dx/2,up+dy/2,along+dz/2,thickness,Math.hypot(dx,dy,dz),thickness,paint,-Math.atan2(dz,dx),-Math.atan2(Math.hypot(dx,dz),dy))
  }
  const skin=0xad7957,graphite=0x192126
  part(sphere,.009,.003,0,.246,.287,.213,skin)
  part(sphere,.046,-.056,0,.183,.16,.174,skin)
  part(sphere,.122,-.022,0,.058,.066,.041,skin)
  part(sphere,.126,-.074,0,.015,.013,.058,0x885444)
  part(sphere,.001,.101,0,.263,.183,.243,null)
  part(sphere,.15,.086,0,.162,.026,.217,null,0,-.063)
  part(sphere,.152,.076,0,.158,.011,.213,graphite,0,-.063)
  part(tube,0,.193,0,.029,.018,.029,black)
  part(sphere,.135,.028,0,.023,.018,.057,graphite)
  for(const side of [-1,1]){
    part(sphere,.109,.024,side*.052,.059,.069,.106,0x21313e,-side*.38)
    part(sphere,.13,.036,side*.046,.021,.008,.059,0x8499a4,-side*.38)
    part(sphere,-.021,.015,side*.117,.147,.174,.066,black)
    part(sphere,-.022,.017,side*.147,.119,.151,.048,graphite)
    part(sphere,-.019,.014,side*.165,.081,.081,.018,null)
    rod([-.016,.039,side*.15],[-.027,.161,side*.114],.021,graphite)
    rod([-.027,.161,side*.114],[-.018,.202,0],.022,graphite)
    rod([-.021,.068,side*.159],[-.043,.134,side*.144],.011,nickel)
  }
  rod([.018,-.014,.147],[.127,-.065,.102],.011,graphite)
  rod([.127,-.065,.102],[.167,-.078,.033],.012,graphite)
  part(sphere,.167,-.078,.024,.033,.037,.059,black)
  function assemble(){
    const shape=new T.BufferGeometry()
    shape.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    shape.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    shape.setAttribute('uniformTint',new T.Float32BufferAttribute(tints,1))
    shape.setIndex(indices);shape.computeVertexNormals()
    vertices.length=colors.length=indices.length=tints.length=0
    return shape
  }
  const geometry=assemble()
  geometry.userData.crew=true
  sphere.dispose();tube.dispose()
  const material=new T.MeshLambertMaterial({vertexColors:true}),driver={value:new T.Vector3()}
  if(field)material.defines={MONZA_CREW:1}
  material.onBeforeCompile=shader=>{
    shader.uniforms.crewDriver=driver
    if(field){
      shader.uniforms.raceEntries=field.entries
      shader.uniforms.raceField=field.field
    }
    shader.vertexShader=`attribute float uniformTint;uniform vec3 crewDriver;
      #ifdef MONZA_CREW
        uniform int raceEntries;
        uniform vec4 raceField[5];
      #endif
      ${shader.vertexShader}`
      .replace('#include <color_vertex>',`vColor=color*mix(vec3(1.),instanceColor,uniformTint);`)
      .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
        mat4 crewFrame=modelMatrix*instanceMatrix;
        vec2 trackDelta=crewDriver.xy-crewFrame[3].xz;
        float phase=dot(crewFrame[3].xz,vec2(.73,.31));
        float ahead=dot(crewFrame[0].xz,trackDelta);
        float interest=(1.-smoothstep(9.,45.,length(trackDelta)))*smoothstep(-1.,6.,ahead);
        float attention=clamp(dot(crewFrame[2].xz,trackDelta)*.04,-.71,.71)*interest;
        #ifdef MONZA_CREW
          if(raceEntries>0){
            float preference=fract(phase*.371);
            int chosen=min(raceEntries-1,int(preference*float(raceEntries)));
            vec4 rival=raceField[chosen];
            vec2 approach=rival.xy-crewFrame[3].xz-rival.zw*(.06+.07*preference);
            float front=dot(approach,crewFrame[0].xz);
            float response=smoothstep(1.,9.,front);
            float passing=smoothstep(2.,15.,length(trackDelta)-length(approach));
            float focus=(1.-smoothstep(9.,45.,length(approach)))*smoothstep(-1.,6.,front);
            float turn=clamp(dot(crewFrame[2].xz,approach)*.04,-.71,.71)*focus;
            attention=mix(attention,turn,passing*response);
            interest=mix(interest,focus,passing*response);
          }
        #endif
        float checks=smoothstep(.38,.92,sin(phase+crewDriver.z*.68));
        float raise=max(interest,checks*.63);
        float tablet=smoothstep(.15,.29,-crewFrame[0].y);
        float pitch=tablet*(.48*raise-.126)+.019*sin(phase+crewDriver.z*2.86);
        mat2 headLift=mat2(cos(pitch),sin(pitch),-sin(pitch),cos(pitch));
        float crewTurn=attention+.11*sin(crewDriver.z*1.38+phase);
        mat2 crewLook=mat2(cos(crewTurn),sin(crewTurn),-sin(crewTurn),cos(crewTurn));
        objectNormal.xy=headLift*objectNormal.xy;
        objectNormal.xz=crewLook*objectNormal.xz;`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        transformed.xy=headLift*(transformed.xy+vec2(0.,.095))-vec2(0.,.095);
        transformed.xz=crewLook*transformed.xz;`)
  }
  let proxy
  if(field){
    const shell=new T.SphereGeometry(.5,6,3),trim=new T.SphereGeometry(.5,4,2)
    part(shell,.014,-.011,0,.289,.259,.266,skin)
    part(shell,.001,.11,0,.296,.17,.301,null)
    part(trim,.127,.085,0,.207,.034,.216,null,0,-.063)
    part(trim,.112,.023,0,.077,.08,.233,0x21313e)
    for(const side of [-1,1])part(trim,-.02,.015,side*.126,.164,.188,.096,graphite)
    proxy=assemble()
    shell.dispose();trim.dispose()
  }else{
    proxy=new T.SphereGeometry(.133,6,4)
    proxy.scale(1,1.23,.98)
  }
  geometry.userData.proxy=proxy
  const pivot=new T.Vector3(0,-.095,0),envelope=new T.Sphere(pivot,0)
  for(const shape of [geometry,proxy])for(let index=0;index<shape.attributes.position.count;index++){
    vertex.fromBufferAttribute(shape.attributes.position,index)
    envelope.radius=Math.max(envelope.radius,vertex.distanceTo(pivot)+.001)
  }
  geometry.boundingSphere=envelope
  if(field)proxy.boundingSphere=envelope
  return {geometry,material,driver}
}

function terraceBanner(cloth,wet){
  const columns=28,rows=6,geometry=new T.PlaneGeometry(1,1.21,columns,rows)
  const {position,normal}=geometry.attributes
  const groups=[]
  const speed=Math.hypot(rainfallWind.east,rainfallWind.south)||1
  const windEast=rainfallWind.east/speed,windSouth=rainfallWind.south/speed
  const drape=new Float64Array(position.count*3),gusts=new Float64Array(columns+1)
  for(let row=0;row<=rows;row++)for(let column=0;column<=columns;column++){
    const across=column/columns,drop=row/rows,index=row*(columns+1)+column
    const bow=Math.sin(Math.PI*across),fold=Math.sin(across*38.7-drop*1.68+.54*Math.sin(across*21))
    const sag=bow*(wet?.107:.082)+.016*drop*fold
    position.setX(index,across-.5)
    drape[index*3]=across*21.3+drop*.94
    drape[index*3+1]=.605-1.21*drop-sag
    drape[index*3+2]=.036*drop*(1+fold)
  }
  position.setUsage(T.DynamicDrawUsage);normal.setUsage(T.DynamicDrawUsage)
  geometry.userData.terraceBanner=true
  geometry.userData.drawDistance=246
  geometry.userData.bindBanners=mesh=>{
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    const current=mesh.instanceMatrix.array,rest=new Float64Array(mesh.count*8)
    for(let index=0;index<mesh.count;index++){
      const start=index*16,slot=index*8,east=current[start+8],south=current[start+10]
      const depth=Math.hypot(east,south),exposure=(east*windEast+south*windSouth)/depth
      rest[slot]=east;rest[slot+1]=south;rest[slot+2]=depth
      rest[slot+3]=Math.fround(.75+.29*exposure+.09*exposure**2)
      rest[slot+4]=(current[start+12]*windEast+current[start+14]*windSouth)*.237
      rest[slot+5]=current[start+12];rest[slot+6]=current[start+13];rest[slot+7]=current[start+14]
    }
    groups.push({mesh,rest})
  }
  const updateFlags=cloth.wind
  const windSample={}
  let previous=-1,lastRace,lastId,lastBase,lastYaw
  cloth.wind=(clock=0,sim)=>{
    updateFlags(clock,sim)
    const race=!!sim?.settings?.race,air=race?sim.wind:null
    if(race===lastRace&&lastId===air?.id&&lastBase===air?.base&&lastYaw===air?.yaw&&(race&&!air||clock>=previous&&clock-previous<1/18))return
    previous=clock
    lastRace=race;lastId=air?.id;lastBase=air?.base;lastYaw=air?.yaw
    const flow=visualWind(windSample,air,clock)
    const breeze=(wet?.51:1)*(.79+.21*Math.sin(clock*1.75))
    const force=race?flow?Math.min(1.2,Math.hypot(flow.x,flow.z)/7):0:1
    for(let column=0;column<=columns;column++)gusts[column]=.42*Math.sin(column/columns*39.7-clock*2.76)
    for(let row=0;row<=rows;row++)for(let column=0;column<=columns;column++){
      const drop=row/rows,index=row*(columns+1)+column
      const ripple=Math.sin(drape[index*3]-clock*4.16)+gusts[column]
      const billow=force*breeze*drop*((race?0:.069)+.046*ripple)
      position.setY(index,drape[index*3+1]+billow*.24)
      position.setZ(index,drape[index*3+2]+billow)
    }
    position.needsUpdate=true;geometry.computeVertexNormals()
    updateBannerGroups(groups,breeze,clock,race,flow)
  }
  cloth.wind()
  return geometry
}

function foldedBench(wet,release){
  const outline=[[-.5,-.5],[-.5,.27],[-.456,.473],[-.39,.5],[-.14,.5],[-.125,.424],[-.11,.5],[.11,.5],[.125,.424],[.14,.5],[.39,.5],[.456,.473],[.5,.27],[.5,-.5],[.42,-.5],[.42,-.32],[.461,-.32],[.461,.27],[-.461,.27],[-.461,-.32],[-.42,-.32],[-.42,-.5]]
  const contour=outline.map(corner=>new T.Vector2(...corner)),caps=T.ShapeUtils.triangulateShape(contour,[])
  const vertices=[],colors=[],indices=[]
  function corner(index,along,tone){
    vertices.push(...outline[index],along)
    colors.push(tone,tone,tone)
  }
  for(let index=0;index<outline.length;index++){
    const next=(index+1)%outline.length,base=vertices.length/3
    const shade=vertex=>index>12?.39:vertex===5||vertex===8?.62:outline[vertex][1]<0?.54:1
    for(const vertex of [index,next])for(const end of [-.5,.5])corner(vertex,end,shade(vertex))
    indices.push(base,base+1,base+2,base+2,base+1,base+3)
  }
  for(const end of [-.5,.5]){
    const base=vertices.length/3
    for(let index=0;index<outline.length;index++)corner(index,end,.77)
    for(const [first,second,third] of caps)indices.push(base+first,base+(end<0?third:second),base+(end<0?second:third))
  }
  const geometry=new T.BufferGeometry(),proxy=new T.BoxGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setIndex(indices);geometry.computeVertexNormals()
  const metal=new T.MeshStandardMaterial({vertexColors:true,metalness:.61,roughness:wet?.29:.54,envMapIntensity:wet?.86:.57})
  geometry.userData.bleacher=proxy
  geometry.name='folded-bleacher';proxy.name='distant-bleacher'
  release.push(geometry,metal,proxy)
  return {geometry,metal}
}

function spareTyreFinish(wheel,proxy,release,wet,monza){
  for(const geometry of [wheel,proxy]){
    const {position,uv}=geometry.attributes
    const profileSize=geometry.parameters.points.length
    for(let index=0;index<position.count;index++){
      if(index%profileSize===profileSize-1){
        uv.setY(index,uv.getY(index-1))
        continue
      }
      const radius=Math.hypot(position.getX(index),position.getZ(index)),level=position.getY(index)
      const shoulder=.486-.128*Math.min(1,(radius-.225)/.121)
      const lateral=radius<.3461?Math.sign(level)*shoulder:level*2.45
      uv.setY(index,.5+lateral)
    }
  }
  const random=generator(33109)
  const map=texture(1024,256,context=>{
    const shoulder=context.createLinearGradient(0,0,0,256)
    for(const [offset,tint] of [[0,'#505050'],[.13,'#cfcfcf'],[.23,'#e5e5e5'],[.5,'#bbbbbb'],[.77,'#e5e5e5'],[.87,'#cfcfcf'],[1,'#505050']])shoulder.addColorStop(offset,tint)
    context.fillStyle=shoulder;context.fillRect(0,0,1024,256)
    for(let mark=0;mark<1730;mark++){
      context.fillStyle=random()<.4?'#ffffff36':'#12121242'
      context.fillRect(random()*1024,46+random()*164,1+random()*15,.4+random()*1.1)
    }
    for(const side of [-1,1]){
      context.save();context.translate(512,128);context.rotate(side<0?Math.PI:0)
      context.fillStyle='#969696';context.fillRect(-512,84,1024,2)
      context.fillStyle='#626262';context.fillRect(-512,110,1024,3)
      for(let stripe=-504;stripe<512;stripe+=128){
        context.fillStyle='#f6f6f6';context.font='bold 15px Arial';context.fillText(wet?'RAIN':'SLICK',stripe,101,55)
        context.fillStyle='#838383';context.fillRect(stripe+61,89,46,11)
        context.fillStyle='#e6e6e6';context.fillRect(stripe+66,92,29,3)
      }
      if(wet){
        context.strokeStyle='#363636';context.lineWidth=4;context.lineCap='round'
        for(let cut=-564;cut<=540;cut+=32){
          context.beginPath();context.moveTo(cut,8);context.bezierCurveTo(cut+21,24,cut+25,56,cut+34,76);context.stroke()
        }
        context.fillStyle='#2a2a2a';context.fillRect(-512,16,1024,5);context.fillRect(-512,45,1024,4)
      }
      context.restore()
    }
  })
  map.wrapS=T.RepeatWrapping
  const finish=new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:wet?.0031:.0008,roughness:wet?.52:.86,metalness:.013})
  finish.name=monza?'monza-pit-rubber':'pit-rubber'
  release.push(map,finish)
  return sheetCoordinates(finish)
}

// Estimate the visible sky under the actual pitched roofs and garage
// slabs once, in world space. Tinting the existing linear instance palette
// carries the same enclosed-bay lighting into mirrors and ray diffuse hits.
export function bakeVenueShelter(batches,box,structure,concrete,roof,glass,crowds){
  const grid=new Map(),cell=12,margin=2.5
  const key=(x,z)=>x*65536+z
  for(const {mesh,geo,mat,coarse} of batches){
    if(geo!==box||mat!==structure&&mat!==concrete&&mat!==roof)continue
    const data=mesh.instanceMatrix.array
    for(let i=0;i<coarse*16;i+=16){
      const thick=data[i+5]
      if(thick<.055||thick>1.6)continue
      const ax=data[i],az=data[i+2],bx=data[i+8],bz=data[i+10]
      const area=ax*bz-az*bx
      if(Math.abs(area)<9||ax*ax+az*az<1.44||bx*bx+bz*bz<1.44)continue
      const x=data[i+12]-data[i+4]*.5,y=data[i+13]-thick*.5,z=data[i+14]-data[i+6]*.5
      const dx=(Math.abs(ax)+Math.abs(bx))*.5+margin,dz=(Math.abs(az)+Math.abs(bz))*.5+margin
      const slab={x,y,z,ux:bz/area,uz:-bx/area,vx:-az/area,vz:ax/area,
        riseU:data[i+1],riseV:data[i+9],width:Math.hypot(ax,az),depth:Math.hypot(bx,bz)}
      for(let h=Math.floor((x-dx)/cell);h<=Math.floor((x+dx)/cell);h++){
        for(let k=Math.floor((z-dz)/cell);k<=Math.floor((z+dz)/cell);k++){
          const id=key(h,k)
          let list=grid.get(id)
          if(!list)grid.set(id,list=[])
          list.push(slab)
        }
      }
    }
  }
  if(!grid.size)return
  function cover(x,y,z){
    const overhead=grid.get(key(Math.floor(x/cell),Math.floor(z/cell)))
    if(!overhead)return 0
    let shade=0
    for(const panel of overhead){
      const dx=x-panel.x,dz=z-panel.z
      const u=dx*panel.ux+dz*panel.uz,v=dx*panel.vx+dz*panel.vz
      const gap=panel.y+u*panel.riseU+v*panel.riseV-y
      if(gap<.055||gap>=15)continue
      const penumbra=Math.min(margin,.36+.24*gap)
      const edge=Math.min((.5-Math.abs(u))*panel.width,(.5-Math.abs(v))*panel.depth)
      if(edge<=-penumbra)continue
      // Adjacent modules meet along their edges. Add partial contributions
      // up to the sky attenuation of a single continuous ceiling.
      const fraction=T.MathUtils.smoothstep(edge,-penumbra,penumbra)
      shade+=fraction*(1-T.MathUtils.smoothstep(gap,1.1,15))
      if(shade>=1)return 1
    }
    return shade
  }
  for(const {mesh,geo,mat,coarse} of batches){
    const people=geo.userData.seats||crowds.has(mat)
    if(!people&&(geo!==box||mat!==structure&&mat!==concrete&&mat!==glass))continue
    const data=mesh.instanceMatrix.array,colors=mesh.instanceColor.array
    const strength=people?.22:mat===glass?.16:.25
    for(let index=0;index<coarse;index++){
      const i=index*16
      if(!people&&Math.max(Math.abs(data[i]),Math.abs(data[i+2]),Math.abs(data[i+5]),Math.abs(data[i+8]),Math.abs(data[i+10]))<.72)continue
      const x=data[i+12],y=data[i+13]+(geo.userData.seats?.97:0),z=data[i+14]
      let shade=cover(x,y,z)
      if(!shade)continue
      // Average along the long axis so the middle of a large facade cannot
      // darken both ends when only one section has an overhang.
      const xx=data[i]**2+data[i+2]**2,zz=data[i+8]**2+data[i+10]**2
      if(!people&&Math.max(xx,zz)>16){
        const axis=xx>=zz?i:i+8
        const dx=data[axis]*.37,dy=data[axis+1]*.37,dz=data[axis+2]*.37
        shade=.5*shade+.25*(cover(x-dx,y-dy,z-dz)+cover(x+dx,y+dy,z+dz))
      }
      const occlusion=strength*shade,channel=index*3
      colors[channel]*=1-occlusion
      colors[channel+1]*=1-occlusion*.97
      colors[channel+2]*=1-occlusion*.89
    }
  }
}

export function paddock({block,box,piece,decal,crowdVariation,structure,glass,roofMetal,crowd,rainy,release,wall,bay,monza,track,wet,detail,singleBay}){
  const bleacher=detail&&(track.id==='US5'||track.id==='US9')?foldedBench(wet,release):null
  const aimCar={value:new T.Vector3()}
  let broadcast
  const post=new T.CylinderGeometry(0.5,0.5,1,12)
  const wheel=new T.LatheGeometry([[.225,-.136],[.236,-.154],[.281,-.167],[.319,-.161],[.346,-.148],[.358,-.131],[.36,-.101],[.36,.101],[.358,.131],[.346,.148],[.319,.161],[.281,.167],[.236,.154],[.225,.136],[.225,-.136]].map(([radius,level])=>new T.Vector2(radius,level)),28)
  const sidewall=new T.RingGeometry(.282,.303,32),tread=new T.CylinderGeometry(.3606,.3606,1,28,1,true)
  const rubber=new T.MeshStandardMaterial({roughness:.83,metalness:.013})
  let tyreFinish=rubber
  const detailedTyres=monza||['GB','JP','BE','CN'].includes(track.id)
  const wetRubber=detailedTyres&&detail&&wet?0x339af0:null
  {
    const profile=[[.225,-.136],[.299,-.167],[.36,-.101],[.36,.101],[.299,.167],[.225,.136],[.225,-.136]]
    const proxy=new T.LatheGeometry(profile.map(([radius,level])=>new T.Vector2(radius,level)),14)
    proxy.name=monza?'monza-tyre-mid':'pit-tyre-mid'
    wheel.name=monza?'monza-tyre-near':'pit-tyre-near'
    wheel.userData.pitTyre=proxy
    // Preserve the 28-sided bead and shoulder when inspecting a stack. On
    // the straight the radius projects to 14 px at 22 m (1080p, 64 degrees).
    if(!monza)wheel.userData.detailDistance=detail?16:11
    if(detail&&detailedTyres)tyreFinish=spareTyreFinish(wheel,proxy,release,wet,monza)
    release.push(proxy,wheel)
  }
  sidewall.userData.drawDistance=157
  tread.userData.drawDistance=126
  const cable=new T.CylinderGeometry(0.5,0.5,1,5),fan=new T.CircleGeometry(0.5,14)
  const uniform=new T.CylinderGeometry(0.5,0.39,1,8),head=new T.SphereGeometry(0.5,8,6)
  wheel.userData.drawDistance=196
  head.userData.drawDistance=295
  fan.userData.drawDistance=231
  const cloth=flags(track,release,wet),canvas=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true})
  luminousPrint(cloth.material)
  const banner=monza&&detail?terraceBanner(cloth,wet):null
  let flagCount=0
  let tent
  function board(title,caption){
    const map=panel(title,caption,cloth);release.push(map)
    return new T.MeshLambertMaterial({map})
  }
  const nameplate=monza?board('AUTODROMO NAZIONALE','M O N Z A     /     I T A L I A      •      1 9 2 2'):null
  const timer=monza?board('DIREZIONE GARA','R A C E   C O N T R O L     /     M O N Z A'):null
  const press=monza?board('SALA STAMPA','T A Z I O     N U V O L A R I'):null
  const badges=monza?['01   CENTRALE','04   LATERALE','26   LATERALE','02   TRAGUARDO','03   TRAGUARDO'].map(title=>board(title,'A U T O D R O M O    /    M O N Z A')):null
  const display=new T.MeshBasicMaterial({color:0xc2d7df})
  display.userData.district=track.id==='SG'
  function deckLights(point,side,distance,height,tilt){
    const edge=side*(wall+distance),angle=side*Math.atan(tilt)
    const length=Math.min(bay*.38,3.88)
    for(const along of [-bay/4,bay/4]){
      block(point,edge,height-.92,along,.41,.19,length+.12,slate,angle)
      block(point,edge,height-1.035,along,.34,.068,length,ivory,angle,0,false,display)
      if(!detail)continue
      for(const shift of [-.38,.38]){
        block(point,edge,height-.49,along+shift*length,.065,.71,.065,nickel)
        block(point,edge,height-.233,along+shift*length,.29,.094,.19,slate,angle)
      }
    }
  }
  const feed=timingFeed(release)
  const pitMonitors=monza&&detail?pitWallData(release):null
  let floorLight,apron
  function lightPool(){
    return floorLight??=floorPool(release)
  }
  const divider=detail&&(monza||['GB','CN','BE','JP'].includes(track.id))?garageDivider(release,monza):null
  const drawers=monza&&detail?toolDrawers(release):null
  const keyboard=monza&&detail?telemetryKeyboard(release):null
  function apronMaterial(){
    return apron??=garageApron(release,monza||track.id==='MC'?3:singleBay?1:2,wet,monza&&detail,monza)
  }
  const lampPlane=new T.PlaneGeometry()
  lampPlane.userData.drawDistance=124
  const contactMap=texture(128,128,context=>{
    const fade=context.createRadialGradient(64,64,0,64,64,64)
    fade.addColorStop(0,'#050709c2')
    fade.addColorStop(.49,'#0b101791')
    fade.addColorStop(.72,'#0e172534')
    fade.addColorStop(1,'#131b2100')
    context.fillStyle=fade;context.fillRect(0,0,128,128)
  })
  release.push(contactMap)
  const contactMaterial=new T.MeshBasicMaterial({map:contactMap,transparent:true,depthWrite:false})
  function contact(point,east,base,ahead,width,length){
    piece(lampPlane,contactMaterial,point,east,base+.015,ahead,width,length,1,0xffffff,0,0,-Math.PI/2)
  }
  const fans=frontSeats(piece,track,wet)
  const descentRows=track.id==='BE'&&detail?spaDescentRows(piece,fans.material,release):null
  const crew=detail?headsetCrew(monza?fans:null):null
  const jacket=monza&&detail?crewJacket(release,wet):null
  const boot=jacket?crewBoot(release):null
  function walkway(point,front,width,depth,center=0){
    const places={
      JP:['27','通路    WALKWAY','#173957','#e2b44a'],
      QA:['43','WALKWAY    ممر','#761d45','#c2986c'],
      CA:['21','PASSAGE PIÉTON','#29363f','#b43235'],
      US2:['19','PIT WALKWAY','#036879','#e85a85']
    }
    if(!monza){
      const [number,title,base,accent]=places[track.id]
      const sign=texture(768,128,context=>{
        context.fillStyle=base;context.fillRect(0,0,768,128)
        context.fillStyle=accent;context.fillRect(0,0,142,128)
        context.fillStyle='#fff';context.font='bold 86px Arial';context.fillText(number,22,94)
        context.font='bold 63px "Yu Gothic", Arial';context.fillText(title,171,86,565)
      })
      release.push(sign)
      block(point,front-.21,4.09,center,.23,.9,width-.08,slate)
      decal(point,front-.34,4.09,center,width-.2,.81,new T.MeshLambertMaterial({map:sign}),1)
    }
    const level=monza?3.19:4.37,reach=width-1.48
    function direction(label){
      const guide=texture(512,128,context=>{
        context.fillStyle='#087050';context.fillRect(0,0,512,128)
        context.fillStyle=context.strokeStyle='#f4fff3';context.lineWidth=5
        context.strokeRect(5,5,502,118)
        context.font='bold 53px Arial';context.fillText(label,32,82,317)
        context.lineWidth=15;context.lineJoin='round'
        context.beginPath();context.moveTo(387,66);context.lineTo(428,27);context.lineTo(469,66)
        context.moveTo(428,27);context.lineTo(428,105);context.stroke()
      })
      release.push(guide)
      return new T.MeshBasicMaterial({map:guide})
    }
    const toPaddock=direction('PADDOCK'),toPit=direction('PIT LANE'),boardHeight=level-.48
    for(const end of [-1,1]){
      const across=front+(end===-1?.53:depth-.53)
      block(point,across,boardHeight,center,.14,.52,1.96,slate)
      decal(point,across-.077,boardHeight,center,1.88,.47,toPaddock,1)
      decal(point,across+.077,boardHeight,center,1.88,.47,toPit,-1)
      for(const side of [-1,1]){
        const along=center+side*(width/2-.332)
        block(point,across,level-.04,center+side*.73,.044,.48,.044,nickel)
        block(point,across+end*.53,1.49,along,.23,2.87,.174,slate)
        if(monza){
          const floor=end<0?.02:.0185
          block(point,across+end*.53,(.055+floor)/2,along,.286,.055-floor,.209,black)
          block(point,across+end*.53,3.085,along,.23,.338,.174,slate)
        }
        block(point,across+end*.658,2.14,along,.036,1.31,.085,ivory,0,0,false,display)
        if(!detail)continue
        for(const up of [.28,.49,.7])block(point,across+end*.53,up,along,.251,.082,.187,0xe2ba52)
        block(point,across+end*.662,.94,along,.051,.16,.117,ivory,0,0,false,display)
        piece(lampPlane,lightPool(),point,across+end*.61,.073,along-side*.19,1.08,2.28,1,new T.Color().setScalar(wet?.64:.39),Math.PI/2,0,-Math.PI/2)
      }
    }
    if(!monza)for(let stripe=0;stripe<7;stripe++)block(point,front-4.56+.68*stripe,.057,center,.31,.019,reach,ivory)
    for(const side of [-1,1]){
      const sideEdge=center+side*(width/2-.63)
      for(const postAt of [.62,depth-.62]){
        const across=front+postAt
        piece(post,structure,point,across,.58,sideEdge,.14,1.08,.14,nickel)
        for(const rise of [.71,.97])piece(post,structure,point,across,rise,sideEdge,.16,.13,.16,rosso)
        const floor=monza?(postAt<6?.02:.0185):.038
        piece(post,structure,point,across,(.148+floor)/2,sideEdge,.36,.148-floor,.36,slate)
      }
      if(detail){
        const rail=center+side*(width/2-.46)
        for(const height of [.55,1.03])block(point,front+depth*.5,height,rail,depth-1.64,.068,.061,nickel)
        if(monza){
          const gaps=Math.ceil((depth-1.72)/1.75)
          for(let index=0;index<=gaps;index++){
            const station=.86+(depth-1.72)*index/gaps,floor=station<6?.02:.0185
            block(point,front+station,(floor+.065)/2,rail,.146,.065-floor,.141,slate)
            block(point,front+station,.57,rail,.067,1.01,.069,ivory)
          }
        }else for(let station=1;station<depth;station+=1.75)block(point,front+station,.57,rail,.067,1.01,.069,ivory)
      }
    }
    const count=Math.ceil(depth/4),pitch=depth/count
    for(let index=0;index<count;index++){
      const across=front+(index+.5)*pitch
      block(point,across,level,center,.29,.12,reach,slate)
      block(point,across,level-(monza?.0855:.078),center,.227,.051,reach-.14,ivory,0,0,false,display)
      if(detail)piece(lampPlane,lightPool(),point,across,.061,center,reach,pitch,1,new T.Color().setScalar(.31),Math.PI/2,0,-Math.PI/2)
    }
  }
  const terraces=new Map()
  function beam(point,first,last,diameter,color=nickel){
    const [east,up,ahead]=first,dx=last[0]-east,dz=last[2]-ahead
    const dy=last[1]-up+(monza&&point.ramp?point.grade*dz:0)
    const span=Math.hypot(dx,dz)
    piece(cable,structure,point,east+dx/2,(up+last[1])/2,ahead+dz/2,diameter,Math.hypot(span,dy),diameter,color,Math.atan2(dz,dx),-Math.atan2(span,dy))
  }
  function sakhirSuites(point,section,side,floor){
    const edge=distance=>side*(wall+distance),half=bay/2,claret=0xa42232
    block(point,edge(18.86),floor/2-.79,0,6.24,floor+1.42,bay+.08,stone,0,0,true)
    block(point,edge(17.18),floor-.12,0,9.83,.32,bay+.07,ivory,0,0,true)
    block(point,edge(12.24),floor-.13,0,.11,.24,bay+.03,claret)
    block(point,edge(19.26),floor+1.79,0,5.62,3.51,bay-.13,0xb2cddd,0,0,true,glass)
    block(point,edge(18.46),floor+3.58,0,7.84,.31,bay+.06,ivory,0,0,true)
    block(point,edge(14.48),floor+3.58,0,.14,.32,bay+.03,claret)
    for(const shift of [-half,0,half]){
      block(point,edge(19.25),floor+1.78,shift,5.88,3.46,.21,ivory)
      block(point,edge(14.42),floor+.64,shift,3.75,1.21,.127,stone)
    }
    for(const shift of [-half/2,half/2]){
      block(point,edge(12.54),floor+.59,shift,.082,1.12,half-.14,0x87a6ad,0,0,false,glass)
      block(point,edge(12.52),floor+1.19,shift,.091,.084,half,nickel)
      if(detail){
        for(const post of [-1,0,1]){
          block(point,edge(16.39),floor+1.78,shift+post*half/4,.15,3.37,.095,nickel)
          block(point,edge(12.52),floor+.62,shift+post*half/4,.092,1.2,.054,ivory)
        }
        if((section+(shift>0?1:0))%3!==0)decal(point,edge(13.39),floor+.84,shift,half-1.06,1.56,crowd,side)
      }
    }
    canopy(point,section,'BH',side,floor+4.17,5.62)
  }
  function canopy(point,section,id,side=-1,base=11.97,setback=0){
    if(!tent){
      tent=tentSurface(bay,detail)
      if(detail)canvas.map=canopyFabric(release)
    }
    const center=side*(wall+8.84+setback),level=base+(id==='AE'?1.42:0)
    const accent=id==='QA'?0x822347:id==='AE'?0x147c89:0xaa2832
    piece(tent,canvas,point,center,level,0,1,1,1,0xffffff,0,0,0,true)
    block(point,center-side*8.06,level+0.12,0,0.23,0.42,bay+0.08,accent)
    if(!setback)block(point,center+side*8.13,4.19,0,0.47,10.26,bay+0.02,stone)
    const peak=[center,level+5.34,0]
    for(const direction of [-1,1]){
      const ahead=direction*bay/2
      const post=center+side*7.85
      beam(point,[post,0,ahead],[post,level+0.49,ahead],0.33,ivory)
      beam(point,[post,level-(setback?.46:4.2),ahead],[center-side*6.96,level+0.29,ahead],0.31,ivory)
      beam(point,[post,level-4.2,ahead],peak,0.26,nickel)
      for(const edge of [-1,1])beam(point,[center+edge*8.05,level+0.41,ahead],peak,0.077,nickel)
      if(detail)for(const edge of [-1,1]){
        const across=center+edge*8.05
        block(point,across,level+.42,ahead,.34,.091,.35,slate)
        block(point,across,level+.52,ahead,.163,.14,.17,nickel)
        beam(point,[across,level+.48,ahead],[center+edge*7.67,level+.72,ahead*.953],.14,nickel)
      }
    }
    piece(post,structure,point,center,level+5.82,0,0.19,1.72,0.19,ivory)
    if(section%2===0)block(point,center,level+6.68,0,0.24,0.17,0.24,accent)
  }
  function floodlights(point,side,height,lateral=side*(wall+1.49),base=-.92){
    const stadium=track.id==='US8'
    piece(uniform,structure,point,lateral,(height+base)/2,0,stadium?.56:.34,height-base,stadium?.56:.34,nickel,0,Math.PI)
    block(point,lateral,height,0,0.31,1.94,4.72,slate)
    for(const shift of [-2.08,2.08])beam(point,[lateral,height-3.5,0],[lateral,height-0.6,shift],0.114,nickel)
    for(let row=0;row<2;row++)for(let col=0;col<5;col++){
      const up=height+row*0.92-0.4,ahead=col*0.91-1.82
      block(point,lateral-side*0.24,up,ahead,0.42,0.77,0.83,stone,side*0.37)
      block(point,lateral-side*0.44,up-0.08,ahead,0.062,0.68,0.74,0xe0e5dc,side*0.37,0,false,stadium?display:structure)
      if(stadium&&detail)block(point,lateral-side*.51,up+.28,ahead,.56,.042,.82,slate,side*.22)
    }
    if(stadium){
      block(point,lateral+side*.24,height-1.08,0,1.74,.12,4.85,nickel)
      for(const lift of [-.58,.03])block(point,lateral+side*1.06,height+lift,0,.058,.058,4.89,ivory)
      for(const along of [-2.39,0,2.39])block(point,lateral+side*1.06,height-.52,along,.061,1.16,.061,ivory)
      for(const along of [-1.95,1.95])beam(point,[lateral,height-3.54,0],[lateral+side,height-1.12,along],.11,nickel)
    }
    block(point,lateral,height+1.21,0,0.11,0.47,0.13,rosso)
  }
  function enduranceStand(point,section){
    const sectors=['SIKO','WIMILLE','BENOIST','SINGHER','BARNATO','CHINETTI','SOMMER','DURAND','ACO','LAGACHE','LÉONARD','TAVANO','WOLLEK']
    const last=Math.floor(176.7/bay),lot=Math.min(12,Math.max(0,Math.floor((last-section)*13/(2*last+1)))),number=10+lot
    const edge=dist=>-wall-dist,members=number===17||number===18,open=number===22
    const navy=0x1f3966,accent=members?0xdcb950:navy,roof=members?16.31:13.44+(number%3)*.41
    const slab=(across,up,width,height,color,roll=0,casts=false,mat=structure)=>block(point,edge(across),up,0,width,height,bay+.025,color,roll,0,casts,mat)
    slab(15.91,2.81,1.19,11.32,stone,0,true)
    slab(15.77,8.07,2.02,.33,ivory)
    for(const bar of [8.53,9.12])slab(15.48,bar,.083,.081,nickel)
    if(open){
      for(const shift of [-bay/2,0])block(point,edge(15.49),8.61,shift,.097,1.13,.088,nickel)
    }else{
      slab(16.47,(roof+7.49)/2,.61,roof-7.49,slate,0,true)
      slab(8.85,roof,16.61,.27,ivory,.082,true,roofMetal)
      slab(.63,roof+.29,.38,.88,navy)
      slab(.43,roof+.48,.079,.13,members?accent:ivory)
      for(const shift of [-bay/2,0]){
        beam(point,[edge(16.33),roof-2.71,shift],[edge(1.16),roof+.41,shift],.17,nickel)
        beam(point,[edge(16.33),roof-.91,shift],[edge(1.16),roof+.41,shift],.23,slate)
        for(let rib=1;rib<7;rib++){
          const across=16.33-rib*2.13
          beam(point,[edge(across),roof-2.71+rib*.438,shift],[edge(across),roof-.91+rib*.185,shift],.097,ivory)
        }
        block(point,edge(2.31),roof+.034,shift+bay*.25,.42,.109,bay*.39,ivory,0,0,false,display)
      }
      if(members){
        slab(16.46,9.76,8.34,.32,ivory,0,true)
        slab(17.13,11.51,6.95,3.31,0x809cad,0,false,glass)
        slab(16.41,13.31,8.61,.23,ivory,0,true)
        slab(12.33,9.76,.21,.44,accent)
        for(let pane=-3;pane<3;pane++)block(point,edge(13.57),11.48,pane*bay/6,.17,3.48,.108,navy)
      }
    }
    const key='T'+number
    if(!terraces.has(key))terraces.set(key,board(key+'   '+sectors[lot],members?'M E M B R E S    /    A C O':'L E   M A N S    /    S A R T H E'))
    slab(2.88,1.44,.22,1.29,accent)
    decal(point,edge(2.739),1.44,0,bay-.72,1.16,terraces.get(key),-1)
  }
  function enduranceSeats(point,section,front,span){
    const edge=front-3.96,navy=0x213c66,tint=0xd8bf51,aisle=Math.abs(section)%3===0
    const band=(cross,up,width,height,color,roll=0,casts=false,material=structure)=>block(point,edge+cross,up,0,width,height,span+.026,color,roll,0,casts,material)
    band(5.56,13.71,11.73,.34,stone,.415,true)
    band(11.05,13.99,.31,4.43,slate)
    band(.17,12.44,.17,1.05,navy)
    band(.13,13.01,.194,.12,tint)
    for(let row=0;row<12;row++){
      const rise=11.98+row*.39,cross=1.05+row*.87
      band(cross,rise,.88,.412,row%3?navy:0x5585a2)
      const width=span-(aisle?1.87:.51),shift=aisle?.78:0
      if(!row)fans.place(point,edge+cross,rise+.209,width,1,shift,false)
      else decal(point,edge+cross,rise+1.014,shift,width,1.54,crowd,1)
      if(aisle)block(point,edge+cross+.216,rise+.312,.85-span/2,.429,.205,1.46,stone)
    }
    band(5.28,19.77,13.56,.25,ivory,-.072,true,roofMetal)
    band(-1.45,20.09,.18,.82,navy)
    band(-1.58,19.74,.084,.11,tint)
    for(const along of [-span*.5,0]){
      block(point,edge+11.38,15.58,along,.29,7.82,.25,nickel)
      beam(point,[edge+11.38,17.43,along],[edge+1.09,19.74,along],.17,nickel)
      beam(point,[edge+11.38,19.09,along],[edge-1.35,20.02,along],.16,slate)
      for(let brace=1;brace<=5;brace++){
        const cross=11.38-brace*1.73
        beam(point,[edge+cross,17.43+brace*.387,along],[edge+cross,19.09+brace*.128,along],.088,slate)
      }
      block(point,edge-.38,19.69,along+span*.25,.41,.093,span*.39,ivory,0,0,false,display)
    }
    if(aisle){
      if(!terraces.has('stands'))terraces.set('stands',board('T52   TRIBUNE DES STANDS','L E   M A N S    /    S A R T H E'))
      decal(point,edge-.019,12.48,0,span-1.61,1.06,terraces.get('stands'),1)
    }
  }
  function eifelStand(stationAt,before,after){
    const sections=15,pitch=(after+before)/sections,front=wall+10.81,green=0x224538
    const titles=['RENNLEITUNG','ZEITNAHME','STRECKENSICHERUNG'].map(label=>board(label,'T 1 3     /     N O R D S C H L E I F E'))
    const banner=board('TRIBÜNE 13','N Ü R B U R G R I N G    /    E I F E L')
    for(let unit=0;unit<sections;unit++){
      const point=stationAt((unit+.5)*pitch-before,pitch)
      const strip=(edge,rise,width,height,color,casts=false,material=structure)=>block(point,edge,rise,0,width,height,pitch+.016,color,0,0,casts,material)
      strip(wall+5.43,-3.67,10.91,7.31,0x797c79)
      for(const lane of [1.23,5.21,5.59])strip(wall+lane,.012,.14,.033,ivory)
      if(unit===0||unit===sections-1){
        for(let stripe=-4;stripe<=4;stripe++)block(point,wall+7.52,.012,stripe*1.21,3.93,.029,.25,ivory)
        continue
      }
      const stair=unit===4||unit===10,office=unit>=6&&unit<=8
      strip(front+5.42,-1.51,10.89,11.28,stone,true)
      strip(front+4.82,4.24,12.02,.46,ivory,true)
      strip(front-.08,.43,.18,.87,green)
      strip(front-1.21,4.17,.22,.66,green)
      if(office){
        strip(front-.129,2.21,.21,2.49,0x8ba4ae,false,glass)
        for(let pane=-4;pane<4;pane++)block(point,front-.28,2.21,pane*pitch/8,.14,2.53,.156,slate)
        decal(point,front-1.34,4.24,0,pitch-.77,1.11,titles[unit-6],1)
        for(const shift of [-2.91,2.91]){
          block(point,front-.62,2.14,shift,.33,1.36,2.39,black)
          decal(point,front-.811,2.14,shift,2.22,1.19,feed.material,1)
          person(point,front-2.06,0,shift+.85,1,unit===8?0xe76522:0x264368,1)
        }
      }else{
        for(const side of [-1,1]){
          const shift=side*pitch/4
          block(point,front-.16,1.76,shift,.18,3.53,4.95,slate)
          block(point,front-.271,1.67,shift,.094,3.31,4.61,0x798685)
          for(let rib=0;rib<11;rib++)block(point,front-.337,.18+.293*rib,shift,.068,.046,4.62,detail?nickel:stone)
          block(point,front-.376,2.35,shift,.056,.46,4.47,0x496071,0,0,false,glass)
          for(const mark of [-1,1])block(point,front-2.63,.003,shift+mark*2.14,4.81,.027,.109,ivory)
        }
        if(unit%3===1)decal(point,front-1.34,4.21,0,pitch-1.06,1.17,banner,1)
      }
      block(point,front+4.93,6.18,0,11.61,.41,pitch+.02,stone,.436,0,true)
      strip(front+10.31,6.82,.39,4.94,stone,true)
      for(let row=0;row<12;row++){
        const rise=4.71+row*.389,edge=front+.09+row*.836,lane=stair?1.58:.18
        strip(edge,rise,.84,.412,row%3===1?0x788589:stone)
        const span=pitch-lane-.24
        if(!row)fans.place(point,edge,rise+.214,span,1,lane*.49,wet)
        else decal(point,edge,rise+1.014,lane*.49,span,1.53,wet?rainy:crowd,1)
        if(stair)block(point,edge+.208,rise+.301,.81-pitch/2,.413,.196,1.51,nickel)
      }
      for(const edge of [front-.79,front+10.31]){
        const rise=edge<front?4.49:9.28
        for(const height of [.45,.97])strip(edge,rise+height,.082,.078,ivory)
        for(let upright=-3;upright<3;upright++)block(point,edge,rise+.48,upright*pitch/6,.077,1.12,.072,nickel)
      }
      if(unit%2)flag(point,front+10.31,9.28,0,4.66)
      if(unit===7)camera(point,front-.71,4.49,4.81,-1)
    }
  }
  function harbourPits(stationAt,sites,before,after){
    const gaps=new Map([[1,4.5],[9,6.1]]),pitch=(before+after-10.6)/13
    const front=wall+14.55,rear=wall+2.85,depth=front-rear,axis=(front+rear)/2
    const glassBlue=0x8ba5b7,sunshade=new T.ConeGeometry(1.54,.52,10)
    const title=board('CIRCUIT DE MONACO','B O U L E V A R D    /    A L B E R T   I E R')
    const controlSign=board('DIRECTION DE COURSE','P R I N C I P A U T É    /    M O N A C O')
    let start=-before
    function base(span){
      const point=stationAt(start+span/2,span)
      start+=span
      block(point,wall+12.87,-2.12,0,25.83,4.21,span+.029,0x7e8284)
      for(const lane of [6.1,6.42,10.34])block(point,front+lane,.002,0,.152,.024,span,ivory)
      block(point,front+11.03,.443,0,.364,.928,span,ivory)
      block(point,front+10.83,.713,0,.049,.268,span,rosso)
      return point
    }
    for(let unit=0;unit<13;unit++){
      if(gaps.has(unit)){
        const span=gaps.get(unit),passage=base(span)
        for(let mark=-2;mark<=2;mark++)block(passage,axis,.013,mark*.682,depth,.029,.36,ivory)
        for(const end of [-1,1])block(passage,rear,1.49,end*(span/2-.21),.26,3.04,.24,rosso)
        block(passage,rear,3.11,0,.34,.28,span,ivory)
      }
      const point=base(pitch),section=2*(unit-2)-8
      const face={...point,rx:-point.rx,rz:-point.rz,yaw:point.yaw+Math.PI,grade:-point.grade}
      const office=({0:'FIA / FOM',1:'FIA',12:'FOM'})[unit],paint=office?rosso:paints[teamIndex(section)]
      sites.push({point:face,section,front:-front,pitch,doors:3,label:String(unit+1).padStart(2,'0'),office})
      serviceBay(face,section,-front,pitch,3,depth,4.71,office)
      block(point,rear-.082,1.97,0,.19,4.16,pitch,ivory)
      block(point,rear-.217,.38,0,.116,.76,pitch,slate)
      block(point,rear-.25,2.33,-1.51,.21,1.91,pitch-4.21,glassBlue,0,0,false,glass)
      for(let mullion=-3;mullion<=3;mullion++){
        const along=-1.51+(pitch-4.21)*mullion/6
        block(point,rear-.396,2.33,along,.114,2.09,.108,slate)
      }
      block(point,rear-.35,1.4,5.51,.097,2.83,1.86,slate)
      block(point,rear-.43,1.87,5.51,.041,1.35,1.59,glassBlue,0,0,false,glass)
      block(point,rear-.49,1.03,5.51,.089,.094,1.53,nickel)
      block(point,rear-.8,3.6,0,1.67,.147,pitch,rosso,0,0,true)
      block(point,rear-.81,1.16,-1.51,1.31,.139,pitch-4.02,slate)
      for(const shift of [-5.07,-1.51,2.05]){
        block(point,rear-.89,1.72,shift,.168,.986,1.72,black)
        decal(point,rear-.985,1.72,shift,1.62,.89,feed.material,1)
        if(detail)person(point,rear-1.84,0,shift+.71,1,paint,1)
      }
      for(const floor of [4.71,8.19]){
        block(point,axis,floor,0,depth+2.18,.28,pitch+.031,ivory,0,0,true,roofMetal)
        for(const side of [-1,1]){
          const rail=axis+side*(depth/2+1.02)
          block(point,rail,floor-.048,0,.238,.62,pitch,rosso)
          for(const bar of [.68,1.22])block(point,rail,floor+bar,0,.071,.072,pitch,nickel)
          for(let post=-4;post<4;post++)block(point,rail,floor+.82,post*pitch/8,.074,1.14,.076,ivory)
          decal(point,rail-side*.82,floor+1.02,0,pitch-1.01,1.69,wet?rainy:crowd,-side)
          if(unit%3===1&&side===-1&&floor>8)decal(point,rail-.15,floor-.01,0,9.71,1.13,unit===1?controlSign:title,1)
        }
      }
      block(point,axis,6.45,0,depth-2.43,3.21,pitch,glassBlue,0,0,true,glass)
      for(const side of [-1,1]){
        for(let pane=-4;pane<4;pane++)block(point,axis+side*(depth/2-1.18),6.45,pane*pitch/8,.137,3.33,.112,ivory)
        block(point,axis+side*(depth/2+.54),6.45,-pitch/2,.19,3.34,.19,ivory)
        for(const along of [-3.77,3.77]){
          const cross=axis+side*3.76
          piece(sunshade,structure,point,cross,10.74,along,1,1,1,(unit+side)%3?ivory:rosso)
          block(point,cross,9.49,along,.076,2.37,.071,nickel)
        }
      }
      if(unit%2===0)flag(point,rear-.69,8.34,0,4.39)
      if(unit===1||unit===7)camera(point,rear-.47,8.35,2.41,-1)
    }
  }
  function trioval(scene,path,sign){
    const navy=0x12386a,cyan=0x2488ab,sand=0xefbd3a,base=path.points.reduce((level,row)=>Math.min(level,row.y),0)-18
    const rows=[ivory,navy,rosso,cyan,sand,0x7fa2b4],colors=[navy,rosso,cyan,sand,navy]
    function foundation(distance,side){
      const station=distance/path.step,index=Math.floor(station),weight=station-index
      const first=path.get(index),next=path.get(index+1),between=key=>first[key]+(next[key]-first[key])*weight
      const yaw=Math.atan2(between('rz'),between('rx'))
      return {x:between('x'),z:between('z'),y:between('y')-side*wall*between('bank'),yaw,rx:Math.cos(yaw),rz:Math.sin(yaw),curve:between('curve'),grade:0,bank:0,width:track.width}
    }
    function aligned(distance,side,pitch){
      const first=foundation(distance-pitch/2,side),last=foundation(distance+pitch/2,side)
      const center=foundation(distance,side)
      center.y=(first.y+last.y)/2
      center.grade=(last.y-first.y)/pitch
      center.ramp=true
      return center
    }
    const pitch=1190/85
    const vertices=[],shades=[],triangles=[],tone=new T.Color()
    function surface(first,second,third,fourth,color){
      const index=vertices.length/3
      tone.set(color)
      for(const corner of [first,second,third,fourth]){
        vertices.push(...corner)
        shades.push(tone.r,tone.g,tone.b)
      }
      triangles.push(index,index+1,index+2,index+2,index+1,index+3)
    }
    for(const side of [-1,1]){
      const border=path.points.map(point=>{
        const cross=side*(wall+.21),east=point.x+point.rx*cross,south=point.z+point.rz*cross
        return [[east,point.y-point.bank*side*wall-.14,south],[east,base,south]]
      })
      border.forEach(([cap,foot],index)=>{
        const [nextCap,nextFoot]=border[(index+1)%border.length]
        surface(cap,foot,nextCap,nextFoot,side<0?0x445331:0x52585e)
      })
    }
    const corner=(point,edge,rise)=>[point.x+point.rx*(wall+edge),rise===null?base:point.y+rise,point.z+point.rz*(wall+edge)]
    const profile=[[5.74,null],[5.74,1.58],[25.1,11.89],[25.1,14.03],[38.71,21.26],[40.64,21.26],[40.64,27.39],[59.5,37.32],[61.11,37.32],[61.11,null]]
    const facing=[0x656971,0x264364,0x384757,0x284563,0x303a49,0x50697a,0x263d56,0x182f4b,0x394453]
    for(let unit=-42;unit<=42;unit++){
      const first=foundation((unit-.5)*pitch,1),last=foundation((unit+.5)*pitch,1)
      const color=colors[Math.floor((unit+42)/17)]
      const edges=[first,last].map(point=>profile.map(([edge,rise])=>corner(point,edge,rise)))
      for(let row=0;row<facing.length;row++){
        const paint=row===1||row===3||row===6?new T.Color(facing[row]).lerp(new T.Color(color),.24):facing[row]
        surface(edges[0][row],edges[0][row+1],edges[1][row],edges[1][row+1],paint)
      }
      if(Math.abs(unit)===42){
        const end=unit<0?first:last,edge=unit<0?edges[0]:edges[1]
        for(let row=1;row<profile.length-2;row++){
          if(profile[row][0]===profile[row+1][0])continue
          surface(edge[row],corner(end,profile[row][0],null),edge[row+1],corner(end,profile[row+1][0],null),slate)
        }
      }
      if(Math.abs(unit)<=6){
        const front=rise=>[corner(first,55.13,rise),corner(last,55.13,rise)]
        surface(...front(34.1),...front(39.72),navy)
        surface(...front(39.72),...front(44.16),0x567187)
        surface(...front(44.16),...front(44.49),ivory)
      }
    }
    const shell=new T.BufferGeometry()
    shell.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    shell.setAttribute('color',new T.Float32BufferAttribute(shades,3))
    shell.setIndex(triangles)
    shell.computeVertexNormals()
    const backing=new T.Mesh(shell,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
    backing.receiveShadow=true
    scene.add(backing)
    for(let unit=-42;unit<=42;unit++){
      const point=aligned(unit*pitch,1,pitch),foot=base-point.y,injector=unit%17===0
      const wing=Math.floor((unit+42)/17),tint=colors[wing],span=edge=>pitch*(1-(wall+edge)*point.curve)+.16
      point.grandstand=wing
      const slab=(edge,up,width,height,color,casts=false,mat=structure)=>block(point,wall+edge,up,0,width,height,span(edge),color,0,0,casts,mat)
      slab(5.42,(foot+2.83)/2,3.28,2.83-foot,stone)
      slab(40.1,(foot+19.19)/2,5.13,19.19-foot,slate,true)
      slab(61.3,(foot+33.81)/2,4.12,33.81-foot,slate,true)
      for(const [tier,across,rise,count] of [[0,5.13,2.86,23],[1,24.87,15.58,15],[2,39.67,28.62,22]]){
        const length=count*.89,ascent=count*.474
        block(point,wall+across+length/2,rise+ascent/2-.86,0,Math.hypot(length,ascent),.83,span(across+length/2),stone,.489,0,true)
        slab(across-.54,rise-.09,.31,1.63,tier===1?tint:navy)
        slab(across-.71,rise+.64,.087,.12,ivory)
        if(unit%6===0)decal(point,wall+across-.76,rise-.13,0,span(across)-.52,1.22,sign,1)
        for(let row=0;row<count;row++){
          const edge=across+row*.89,level=rise+row*.474,length=span(edge)
          const gate=injector&&row<5,passage=gate?4.36:unit%3===0?1.53:.17
          slab(edge,level,.916,.51,rows[Math.abs(unit*13+tier*7+Math.floor(row/5))%rows.length])
          if(gate)block(point,wall+edge-.46,level+.44,-length/2+2.15,.13,1.54,4.15,slate)
          if(!row&&tier===0&&detail)fans.place(point,wall+edge,level+.26,length-passage-.37,1,passage*.5,wet)
          else decal(point,wall+edge,level+1.03,passage*.5,length-passage-.4,1.54,wet?rainy:crowd,1,0xdce4e6)
          if(passage>1&&!gate&&detail)block(point,wall+edge+.22,level+.38,-length/2+.77,.45,.236,1.47,stone)
        }
        for(const post of [across+length-1.21,across+length/2]){
          const high=rise+(post-across)*.53-1.22
          block(point,wall+post,(foot+high)/2,-pitch*.46,.67,high-foot,.62,nickel,0,0,true)
        }
      }
      slab(45.12,22.67,15.52,.63,ivory,true)
      slab(46.4,25.11,13.37,4.31,0x7291a8,false,glass)
      slab(45.61,27.62,16.72,.58,navy,true)
      for(let post=-3;post<3;post++)block(point,wall+39.62,25.16,post*span(39.62)/6,.16,4.26,.12,ivory)
      if(injector){
        slab(67.43,(foot+44)/2,9.13,44-foot,tint,true)
        slab(66.17,44.26,13.42,.53,ivory,true)
        slab(61.55,41.42,.24,4.21,tint)
        decal(point,wall+61.35,41.49,0,span(61.4)-.33,3.34,sign,1)
      }
      if(Math.abs(unit)<=6){
        slab(60.11,39.5,11.71,.52,navy,true)
        slab(61.14,42.03,12.97,4.44,0x82a2b7,false,glass)
        slab(58.43,44.51,20.66,.51,ivory,true,roofMetal)
        for(let pane=-3;pane<3;pane++)block(point,wall+54.55,42.02,pane*span(54.55)/6,.18,4.66,.135,slate)
        slab(48.09,44.14,.33,1.19,navy)
        if(unit%2===0)decal(point,wall+47.85,44.14,0,span(48)-.21,1.14,sign,1)
      }
      if(unit%3===0){
        const pole=wall+(injector?66.72:61.36)
        if(!injector&&Math.abs(unit)>6)block(point,pole,36.34,0,.38,5.31,.41,slate)
        flag(point,pole,Math.abs(unit)<=6?44.76:injector?44.55:38.83,0,6.32)
      }
      if(unit%4===0){
        block(point,wall+1.49,foot/2,0,.69,-foot+.41,.71,stone)
        floodlights(point,1,20.3)
      }
    }
    speedwayStalls((station,span)=>aligned(station,-1,span),40,12.9,base)
  }
  function paperclip(path,limit,sign){
    const half=track.straight/2,arc=track.length/2-2*half,radius=arc/Math.PI,navy=0x214570,blue=0x3764a0
    function stationAt(distance,side){
      const station=distance/path.step,index=Math.floor(station),weight=station-index
      const first=path.get(index),next=path.get(index+1),mix=key=>first[key]+(next[key]-first[key])*weight
      const yaw=Math.atan2(mix('rz'),mix('rx'))
      return {x:mix('x'),z:mix('z'),y:mix('y')-side*wall*mix('bank'),yaw,rx:Math.cos(yaw),rz:Math.sin(yaw),grade:0,bank:0,width:track.width}
    }
    const stall=(limit-half)/10
    const pitPoint=offset=>{
      const index=offset+19.5,straight=index>=10&&index<30
      const distance=straight?offset*half/10:Math.sign(offset)*(half+(Math.abs(offset)-10)*stall)
      const point=stationAt(distance,-1)
      point.stallSpan=straight?half/10:stall
      point.turn=straight?0:radius
      const near=stationAt(distance-point.stallSpan/2,-1),far=stationAt(distance+point.stallSpan/2,-1)
      point.y=(near.y+far.y)/2
      point.grade=(far.y-near.y)/(point.turn?point.stallSpan*(1-(wall+8)/radius):point.stallSpan)
      point.ramp=true
      return point
    }
    speedwayStalls(pitPoint,40,1,-9)
    for(let index=0;index<path.count;index++)for(const side of [-1,1]){
      const distance=(index+.5)*path.step,outer=side>0,pit=!outer&&Math.min(distance,track.length-distance)<limit
      const point=stationAt(distance,side),near=stationAt(index*path.step,side),far=stationAt((index+1)*path.step,side)
      const length=Math.hypot(far.x-near.x+side*wall*(far.rx-near.rx),far.z-near.z+side*wall*(far.rz-near.rz))
      point.y=(near.y+far.y)/2
      point.grade=(far.y-near.y)/length
      point.ramp=true
      const floor=-8-point.y
      block(point,side*(wall+.39),floor*.5-.048,0,.82,-floor,length+.15,stone)
      if(pit)continue
      const depth=outer?3.34:25.96
      const overlap=outer?depth*Math.hypot(far.rx-near.rx,far.rz-near.rz):0
      block(point,side*(wall+depth/2+.27),floor*.5-.091,0,depth,-floor,length+overlap+.11,outer?0x7d807f:0x5b793b)
    }
    const center=stationAt(0,-1)
    center.y=-1.34
    block(center,-radius,-3.17,0,37.28,6.32,250.24,0x757a79)
    for(const side of [-1,1]){
      const edge=-radius+side*7.64
      block(center,edge,.024,0,.14,.046,track.straight,ivory)
      for(let index=-11;index<=11;index++)block(center,edge+side*4.28,.024,index*10.6,7.62,.042,.11,ivory)
    }
    for(const wing of [-1,1])for(let bayIndex=0;bayIndex<10;bayIndex++){
      const along=wing*(14.4+bayIndex*10.6),paint=paints[bayIndex%paints.length]
      block(center,-radius,1.94,along,11.12,4.36,10.61,0xb2b2ac,0,0,true)
      for(const side of [-1,1]){
        const edge=-radius+side*5.63
        block(center,edge,3.8,along,.18,.59,10.63,navy)
        block(center,edge+side*.133,3.57,along,.07,.12,10.63,rosso)
        block(center,-radius+side*3.41,4.58,along,6.97,.22,10.68,ivory,-side*.12,0,true,roofMetal)
        for(const shift of [-2.65,2.65]){
          const ahead=along+shift
          block(center,edge,1.68,ahead,.19,3.33,4.81,slate)
          block(center,edge+side*.12,2.88,ahead,.11,.26,4.77,paint)
          if(detail)for(let row=0;row<10;row++)block(center,edge+side*.114,.24+row*.234,ahead,.069,.065,4.72,nickel)
          if(detail&&bayIndex%3===0)person(center,edge+side*.86,.05,ahead,side,paint,2)
        }
        for(const shift of [-5.28,0]){
          block(center,edge+side*1.04,2.13,along+shift,.137,4.13,.147,ivory)
          beam(center,[edge,3.43,along+shift],[edge+side*1.17,4.06,along+shift],.117,nickel)
        }
      }
      if(bayIndex%2===0)block(center,-radius,5.38,along,1.54,.93,2.61,stone,0,0,true)
    }
    const towerSign=board('BILL FRANCE TOWER','M A R T I N S V I L L E    /    V I R G I N I A')
    for(const side of [-1,1])for(let index=-2;index<=2;index++){
      const point=stationAt(index*48,-1)
      floodlights(point,-side,16.9,-radius+side*7.64,center.y)
    }
    const depth=31,up=2.12+depth*.46,back=wall+2.97+depth*.83
    for(let section=-10;section<10;section++){
      const point=stationAt((section+.5)*bay,1)
      terrace(point,1,section+10,20,'F','FRONTSTRETCH',depth)
      if((section+10)%4===2)floodlights(point,1,up+11.6,back+8.72,-7)
      if(Math.abs(section+.5)>4)continue
      block(point,back+2.69,up/2-1.13,0,4.82,up+2.38,bay+.11,stone,0,0,true)
      block(point,back+2.41,up,0,8.42,.42,bay+.05,ivory,0,0,true)
      block(point,back+2.68,up+2.24,0,6.63,4.39,bay-.05,0x89b1c2,.044,0,true,glass)
      block(point,back+2.52,up+4.49,0,10.42,.44,bay+.11,ivory,-.041,0,true,roofMetal)
      block(point,back-2.74,up+4.42,0,.17,.92,bay+.06,navy)
      block(point,back-2.84,up+4.23,0,.063,.18,bay+.06,rosso)
      for(let pane=-4;pane<4;pane++){
        block(point,back-.69,up+2.27,pane*bay/8,.137,4.19,.091,slate,.044)
        block(point,back-1.71,up+.77,pane*bay/8,.061,1.14,.071,ivory)
      }
      for(const lift of [.67,1.32])block(point,back-1.71,up+lift,0,.056,.067,bay,ivory)
      if(section===-1){
        block(point,back-2.89,up+4.64,bay/2,.26,2.4,2*bay,navy)
        decal(point,back-3.06,up+4.64,bay/2,2*bay-.44,2.26,sign,1)
      }
      if(section%3===0)flag(point,back+2.53,up+4.71,0,5.86)
    }
    for(let unit=0;unit<18;unit++){
      const point=stationAt(track.length/2+(unit-8.5)*bay,1)
      terrace(point,1,unit,18,'B','BACKSTRETCH',17)
      if(unit%4===1)floodlights(point,1,22.2,wall+23.92,-7)
    }
    const count=24,pitch=arc/count,spacing=2*Math.tan(Math.PI/(2*count)),length=edge=>spacing*(radius+edge)
    for(const turn of [-1,1])for(let index=0;index<count;index++){
      const point=stationAt(turn*(half+(index+.5)*pitch),1)
      if(turn===1){
        const tilt=Math.atan2(.62,2.18),walk=index%6===3
        const near=stationAt(half+index*pitch,1),far=stationAt(half+(index+1)*pitch,1)
        point.y=(near.y+far.y)/2
        point.ramp=true
        for(let row=0;row<11;row++){
          const edge=wall+3.66+row*2.18,span=length(edge+1.13)+.06,level=row*.62
          point.grade=(far.y-near.y)/length(edge)
          block(point,edge,level*.5-5.37,0,2.19,10+level,span,0x52793b)
          block(point,edge,level-.217,0,2.31,.44,span,row%3?0x5f863c:0x6d9047,tilt)
          if(walk)block(point,edge,level+.035,0,2.29,.053,1.88,stone,tilt)
        }
        const crest=wall+26.62
        point.grade=(far.y-near.y)/length(crest)
        block(point,crest,0,0,.55,12.88,length(crest)+.15,stone)
        for(const lift of [6.96,7.52])block(point,crest,lift,0,.065,.069,length(crest)+.11,ivory)
        for(const offset of [-.5,-.25,0,.25])block(point,crest,6.96,length(crest)*offset,.067,1.24,.082,nickel)
        if(index%4===1)floodlights(point,1,18.95,wall+29.74,-9)
        if(index%5===1)flag(point,wall+23.34,5.68,0,6.09)
        continue
      }
      const rows=index<14?31:24,tone=[navy,ivory,blue,rosso][Math.floor(index/3)%4],aisle=index%3===0
      for(let row=0;row<rows;row++){
        const edge=wall+2.91+row*.83,level=2.12+row*.46,span=length(edge),lane=aisle?1.51:0
        block(point,edge,level,0,.856,.47,span+.09,row%4?tone:stone)
        if(!row)fans.place(point,edge,level+.236,span-lane-.41,1,lane/2,wet)
        else decal(point,edge,level+1.02,lane/2,span-lane-.59,1.56,wet?rainy:crowd,1)
        if(aisle)block(point,edge+.21,level+.355,(lane-span)/2,.42,.233,lane,stone)
      }
      const rear=wall+2.97+rows*.83,top=2.12+rows*.46
      if(index%4===2)floodlights(point,1,top+10.31,rear+7.29,-9)
      block(point,rear,top/2-2.31,0,.73,top+4.77,length(rear)+.18,stone,0,0,true)
      block(point,wall+2.7,-3.72,0,.67,11.24,length(wall+3)+.07,blue)
      for(const lift of [2.43,3.24])block(point,wall+2.41,lift,0,.063,.075,length(wall+2.41),ivory)
      for(const side of [-1,1]){
        const along=side*length(rear)*.231
        block(point,rear-6.11,top/2-3.31,along,.46,top+2.31,.48,nickel)
        beam(point,[wall+2.81,1.62,along],[rear,top-.91,along],.39,stone)
      }
      if(index<7){
        block(point,rear+2.31,top+1.84,0,4.91,3.66,length(rear)-.11,0x789daf,0,0,true,glass)
        block(point,rear+2.19,top+3.82,0,7.72,.43,length(rear+6.07),ivory,0,0,true,roofMetal)
        for(let pane=-3;pane<3;pane++)block(point,rear-.21,top+1.91,pane*length(rear)/6,.16,3.61,.11,navy)
      }
      if(index===16||index===21){
        block(point,rear,top+1.11,0,.41,2.34,length(rear),navy)
        decal(point,rear-.23,top+1.11,0,length(rear)-.26,2.19,towerSign,1)
      }
      if(index%3===0)flag(point,rear,top+(index<7?4.03:0),0,5.39)
    }
  }
  function speedwayStalls(stationAt,count,stall,base){
    const sand=0xefbd3a,digits=[63,6,91,79,102,109,125,7,127,111]
    const strokes=[[0,.51],[.245,.256],[.245,-.256],[0,-.51],[-.245,-.256],[-.245,.256],[0,0]]
    for(let unit=0;unit<count;unit++){
      const point=stationAt((unit-(count-1)*.5)*stall,stall),floor=base-point.y,paint=paints[unit%paints.length]
      const length=point.stallSpan??stall*(1+(point.curve??0)*(wall+8))+.14
      const extent=lane=>point.turn?2*Math.tan(length/(2*point.turn))*(point.turn-wall-lane)+.11:length
      if(point.turn){
        for(let row=0;row<4;row++)block(point,-wall-1.97-row*3.97,floor/2-.02,0,4.04,-floor,extent(row*3.97),0x787b7e)
      }else block(point,-wall-7.92,floor/2-.02,0,15.96,-floor,length,0x787b7e)
      if(track.id==='US9'){
        block(point,-wall-20.45,floor/2-.055,0,9.27,-floor,extent(15.8),0x888883)
        for(const stripe of [17.58,23.76])block(point,-wall-stripe,-.047,0,.123,.024,length,0xd5bc65)
        block(point,-wall-20.67,-.048,0,.15,.026,length*.56,ivory)
        if(detail){
          block(point,-wall-18.28,-.042,0,.28,.038,1.67,slate)
          for(let drain=0;drain<13;drain++)block(point,-wall-18.28,-.014,(drain-6)*.127,.24,.021,.037,nickel)
        }
      }else block(point,-wall-20.45,floor/2-.09,0,9.27,-floor,extent(15.8),0x317244)
      for(const lane of [1.17,7.52,7.87])block(point,-wall-lane,.017,0,.14,.035,extent(lane),ivory)
      for(const edge of [-1,1])block(point,-wall-4.42,.018,edge*(extent(4.42)/2-.19),6.19,.032,.102,ivory)
      block(point,-wall-14.3,.43,0,.31,.94,extent(14.3),ivory)
      block(point,-wall-16.05,1.06,0,2.27,2.31,5.38,slate,0,0,true)
      block(point,-wall-15.32,2.44,0,4.12,.24,6.31,paint,0,0,true)
      for(const end of [-1,1]){
        block(point,-wall-14.62,1.07,end*2.85,.117,2.61,.126,ivory)
        beam(point,[-wall-14.62,1.64,end*2.85],[-wall-13.47,2.33,end*2.85],.092,nickel)
      }
      block(point,-wall-13.27,2.32,0,.15,.43,6.31,ivory)
      decal(point,-wall-14.85,1.39,0,2.61,1.29,feed.material,-1)
      block(point,-wall-14.91,3.25,0,.18,1.47,2.42,paint)
      for(const [place,digit] of [Math.floor((unit+1)/10),(unit+1)%10].entries()){
        for(const [stroke,[along,rise]] of strokes.entries()){
          if(!(digits[digit]&(1<<stroke)))continue
          const flat=along===0
          block(point,-wall-14.79,3.25+rise,(place-.5)*.853+along,.063,flat?.124:.457,flat?.495:.116,ivory,0,0,false,display)
        }
      }
      person(point,-wall-13.72,0,-2.31,1,paint,1)
      if(detail)person(point,-wall-13.72,0,1.72,1,paint,2)
      const cart=point.turn?3.22:3.63
      block(point,-wall-13.33,.62,cart,.94,1.12,1.68,paint,0,0,true)
      block(point,-wall-13.33,1.23,cart,1.02,.11,1.73,slate)
      if(detail&&!point.turn){
        for(let tray=0;tray<5;tray++)block(point,-wall-12.84,.28+.18*tray,3.63,.051,.034,1.37,nickel)
        for(const shift of [-.63,.63])block(point,-wall-13.22,.098,3.63+shift,.72,.17,.11,black)
        for(let tyre=0;tyre<4;tyre++){
          piece(wheel,rubber,point,-wall-13.36,.507,-3.5-tyre*.36,1,1,1,0x252627,0,0,Math.PI/2)
          piece(sidewall,rubber,point,-wall-13.36,.507,-3.33-tyre*.36,1,1,1,sand)
        }
        for(const edge of [-1,1])block(point,-wall-13.36+edge*.31,.189,-4.03,.057,.073,1.81,nickel)
        block(point,-wall-13.36,.081,-4.03,.84,.13,1.75,slate)
      }
      if(unit%5===2)flag(point,-wall-15.49,2.56,0,5.31)
      if(unit%4===1){
        block(point,-wall-17.14,4.68,0,.12,9.69,.12,ivory)
        block(point,-wall-17.14,8.47,0,.31,1.93,3.22,paint)
        decal(point,-wall-16.93,8.47,0,3.14,1.84,feed.material,-1)
      }
    }
  }
  function motodrom(point,side,section){
    const edge=distance=>side*(wall+distance),navy=0x244369,cream=0xd3c8ae,steelBlue=0x74859b
    const wing=Math.abs(section)<=2,front=16.74,back=29.32,center=(front+back)/2
    const slab=(across,rise,depth,height,color,mat=structure,casts=false)=>block(point,edge(across),rise,0,depth,height,bay+.046,color,0,0,casts,mat)
    for(const along of [-bay/2,0]){
      block(point,edge(15.74),5.97,along,.29,15.27,.32,navy,0,0,true)
      beam(point,[edge(15.74),10.74,along],[edge(7.69),13.43,along],.183,nickel)
      beam(point,[edge(15.74),12.87,along],[edge(1.46),14.05,along],.231,navy)
      for(let rib=0;rib<10;rib++){
        const across=1.81+rib*1.34
        block(point,edge(across),14.21-across*.079,along,.127,.419,.12,nickel)
      }
    }
    block(point,edge(8.58),13.93,0,15.59,.27,bay+.16,ivory,-side*.079,0,true,roofMetal)
    slab(.83,14.49,.22,.91,navy)
    slab(.68,14.24,.067,.082,ivory)
    deckLights(point,side,6.19,14.12,-.079)
    if(!wing){
      slab(15.81,8.71,.42,1.66,navy)
      if(section%2===0)flag(point,edge(15.79),13.53,0,4.56)
      return
    }
    slab(center,3.19,back-front,10.36,cream,structure,true)
    slab(center,8.49,back-front+.91,.39,ivory,structure,true)
    for(let floor=0;floor<3;floor++){
      const level=floor*2.87+.11,spacing=bay/3
      for(let room=0;room<3;room++){
        const apartment=floor===2&&Math.abs(section)===2&&room===1,ahead=spacing*(room-1)
        const windowWidth=spacing*(apartment?.84:.68)
        for(const across of [front,back]){
          const facing=across===front?-1:1
          block(point,edge(across+.083*facing),level+1.51,ahead,.18,1.81,windowWidth+.22,navy)
          block(point,edge(across+.194*facing),level+1.51,ahead,.083,1.57,windowWidth,0x90a2b1,0,0,false,glass)
          block(point,edge(across+.264*facing),level+1.51,ahead,.062,1.62,.084,ivory)
          block(point,edge(across+.196*facing),level+.632,ahead,.439,.16,windowWidth+.32,ivory)
        }
      }
    }
    const salons=[['MONZA',71],['IMOLA',35],['HOCKENHEIM',35],['SILVERSTONE',30]]
    if(section!==0){
      const [name,area]=salons[section<0?section+2:section+1],width=bay-.51,depth=area/width
      const rear=front+depth
      block(point,edge(front+depth/2),10.51,0,depth,3.65,width,0x9ec2d1,0,0,true,glass)
      block(point,edge((rear+back)/2),10.51,0,back-rear,3.65,bay+.05,cream,0,0,true)
      slab(front-1.51,8.79,.19,.86,navy)
      const caption=board(name,'R A C E    S A L O N    /    M O T O D R O M')
      decal(point,edge(front-1.63),8.79,0,bay-.42,.83,caption,side)
      for(const direction of [-1,1])block(point,edge(front+depth/2),10.51,direction*(bay/2-.123),depth,3.65,.27,ivory)
    }else{
      slab(center,10.53,back-front,3.74,0xa2bdc9,glass,true)
      slab(front-1.51,8.79,.19,.86,navy)
      decal(point,edge(front-1.63),8.79,0,bay-.42,.83,board('DRIVERS LOUNGE','H O C K E N H E I M R I N G'),side)
      flag(point,edge(back-1.07),13.23,0,6.21)
    }
    slab(center-.57,12.65,back-front+2.61,.39,ivory,roofMetal,true)
    slab(center-.57,8.47,back-front+2.61,.29,ivory,structure,true)
    slab(front-.16,12.33,.32,.41,navy)
    for(let pane=-4;pane<=4;pane++){
      const along=pane*bay/8
      block(point,edge(front-.04),10.52,along,.147,3.77,.098,ivory)
      block(point,edge(front-1.37),9.21,along,.064,1.19,.069,nickel)
    }
    for(const rise of [9.34,9.77])slab(front-1.37,rise,.071,.062,ivory)
    if(detail)for(const along of [-3.09,-1.71,1.57,3.45])person(point,edge(front-.79),8.64,along,-side,along>0?navy:steelBlue,1)
  }
  function lagunaBridge(outside,sign){
    const point=outside(27.9,4),deck=7.53,blue=0x425968,flights=[]
    point.grade=0
    block(point,-2.1,deck-.24,0,35.64,.48,3.92,stone,0,0,true)
    for(const side of [-1,1]){
      const edge=side*1.88
      block(point,-2.1,deck+1.07,edge,35.66,2.29,.19,blue,0,0,true)
      block(point,-2.1,deck+2.28,edge,35.79,.165,.243,ivory)
      block(point,-2.1,deck-.47,edge,35.79,.18,.243,ivory)
      for(let index=0;index<=18;index++){
        const across=-19.8+index*35.4/18
        block(point,across,deck+1.19,edge-side*.152,.116,2.45,.126,ivory)
        if(index<18)beam(point,[across,deck+.07,edge-side*.149],[across+1.967,deck+2.16,edge-side*.149],.127,nickel)
      }
    }
    decal(point,-1.32,deck+1.07,-1.984,26.14,2.23,sign,0)
    for(const across of [-19.8,15.6]){
      block(point,across,deck-1.09,0,1.36,1.39,4.06,stone,0,0,true)
      for(const along of [-1.31,1.31]){
        block(point,across,1.47,along,.89,9.13,.88,stone,0,0,true)
        block(point,across,5.73,along,1.16,.79,1.14,ivory)
      }
    }
    for(let index=-4;index<=3;index++){
      const across=4.09*index
      block(point,across,deck-.62,0,.28,.315,3.81,slate)
      block(point,across,deck-.791,0,.387,.058,3.89,blue)
      if(detail)block(point,across+.24,deck-.532,-1.27,.19,.117,.79,ivory,0,0,false,display)
    }
    for(const edge of [-1.79,1.79]){
      block(point,-2.1,deck-.632,edge,35.41,.267,.087,blue)
      block(point,-2.1,deck-.792,edge,35.41,.064,.306,nickel)
    }
    for(const nodes of [[[27.9,-19.8,deck],[35.9,-31.2,deck],[56.8,-38.4,0]],[[27.9,15.6,deck],[42.9,21.4,0]]]){
      for(let index=1;index<nodes.length;index++){
        const [start,left,top]=nodes[index-1],[end,right]=nodes[index]
        const length=Math.hypot(end-start,right-left),flight=outside(start,length),yaw=flight.yaw+Math.atan2(right-left,end-start)
        flight.x+=flight.rx*left
        flight.z+=flight.rz*left
        Object.assign(flight,{yaw,rx:Math.cos(yaw),rz:Math.sin(yaw),grade:0,y:point.y})
        block(flight,0,(top-4)/2,0,3.52,top+4,2.92,stone,0,0,true)
        if(index===nodes.length-1){
          flights.push({flight,length,top})
          continue
        }
        block(flight,0,top-.175,length/2,3.48,.35,length+.041,stone,0,0,true)
        for(const side of [-1,1]){
          const east=side*1.64,count=Math.ceil(length/1.53)
          for(let part=0;part<=count;part++)block(flight,east,top+.46,length*part/count,.081,1.31,.081,blue)
          for(const height of [.39,.76,1.12])beam(flight,[east,top+height,0],[east,top+height,length],.067,nickel)
          beam(flight,[east,top-.32,0],[east,top-.32,length],.29,blue)
        }
      }
    }
    return flights
  }
  function teamHauler(point,center,team){
    const paint=paints[team],white=0xeae8de
    const part=(east,rise,along,width,height,length,shade,casts=false,mat=structure)=>block(point,center+east,rise-.069,along,width,height,length,shade,0,0,casts,mat)
    contact(point,center,-.067,0,3.71,18.29)
    part(0,.754,0,2.29,.394,16.37,black,true)
    part(0,2.57,-1.76,2.52,2.97,13.35,paint,true)
    part(0,4.097,-1.76,2.56,.111,13.42,white,true,roofMetal)
    part(0,1.45,6.98,2.47,1.47,3.02,white,true)
    part(0,2.71,6.81,2.39,1.13,2.61,0x61869d,true,glass)
    part(0,3.51,6.63,2.48,.58,2.75,paint,true)
    block(point,center,3.49,7.73,2.43,.46,1.28,paint,0,.324,true)
    part(0,1.36,8.513,1.76,.88,.084,black)
    part(0,.64,8.47,2.46,.41,.29,paint)
    part(0,2.41,-8.462,2.27,2.54,.116,slate)
    for(const side of [-1,1]){
      part(side*1.265,1.72,-1.76,.04,.27,13.26,white)
      part(side*1.267,1.44,-1.76,.046,.091,13.22,black)
      part(side*1.261,3.92,-1.76,.074,.107,13.31,nickel)
      part(side*1.149,2.67,7.962,.137,1.31,.17,white)
      part(side*1.137,2.68,5.93,.13,1.29,.147,white)
      part(side*.937,.754,8.642,.423,.148,.07,white,false,display)
      part(side*1.135,.67,-8.404,.23,.26,.176,rosso)
      part(side*.652,2.37,-8.557,.068,2.31,.062,nickel)
      for(const along of [-6.93,-5.77,-4.61,3.44,4.61,7.57]){
        piece(post,rubber,point,center+side*1.039,.445,along,1.024,.381,1.024,0x1e2327,0,Math.PI/2)
        piece(post,structure,point,center+side*1.242,.445,along,.607,.068,.607,nickel,0,Math.PI/2)
        piece(post,structure,point,center+side*1.286,.445,along,.312,.058,.312,slate,0,Math.PI/2)
        if(detail)for(let bolt=0;bolt<8;bolt++){
          const phase=bolt*Math.PI/4
          part(side*1.281,.514+.216*Math.cos(phase),along+.216*Math.sin(phase),.057,.047,.048,black)
        }
      }
      part(side*1.291,2.91,7.91,.44,.071,.092,black)
      part(side*1.458,2.67,7.96,.194,.494,.146,black)
      if(!detail)continue
      for(let seam=0;seam<9;seam++)part(side*1.268,2.82,-8.31+seam*1.64,.017,2.84,.031,nickel)
      for(let clip=0;clip<24;clip++)part(side*1.283,1.244,-8.15+clip*.55,.044,.092,.046,nickel)
      for(let stripe=-2;stripe<=2;stripe++)block(point,center+side*1.297,2.71,2.33+.39*stripe,.034,1.85,.174,white,0,-.425)
    }
    const teamSign=board(teams[team],'M O T O R S P O R T    /    R A C I N G')
    for(const side of [-1,1])decal(point,center+side*1.301,2.71,-3.48,6.69,1.47,teamSign,-side)
    if(detail){
      for(let bar=-3;bar<=3;bar++)part(0,1.36+bar*.103,8.562,1.68,.032,.022,nickel)
      for(const along of [-5.82,2.03]){
        part(0,4.221,along,1.21,.17,1.6,stone)
        for(let grille=-4;grille<=4;grille++)part(0,4.31,along+.129*grille,1.06,.024,.069,slate)
      }
    }
  }
  function lagunaServices(pitStation,teal){
    const directionSign=board('PIT ROW','P A D D O C K    /    M O N T E R E Y')
    const lots=[[-130.3,35.25,20.2,10.1],[-32,51.4,15,7.4],[-15.4,51.4,12.2,4],[.85,51.8,14.9,7.4],[8.25,34.1,18.7,6.2]]
    for(const [index,[station,front,length,depth]] of lots.entries()){
      const point=pitStation(station,length),center=front+depth/2
      const height=index===4?6.94:3.74,trim=index===0?0x863a33:teal
      point.grade=0
      block(point,center,-1.91,0,depth+2.17,3.77,length+.98,stone,0,0,true)
      block(point,center,height/2,0,depth,height,length,0xc3b39a,0,0,true)
      block(point,center,height+.11,0,depth+.96,.28,length+.64,trim,0,0,true,roofMetal)
      block(point,front-.46,height-.03,0,.153,.29,length+.69,ivory)
      const panes=Math.floor(length/1.47),pitch=length/panes
      for(let level=0;level<(index===4?2:1);level++){
        const up=level*3.31
        for(let pane=0;pane<panes;pane++){
          const along=length/2-pitch*(pane+.5),door=level===0&&pane===2
          const y=door?up+1.17:up+1.83,span=door?2.32:1.47
          block(point,front-.06,y,along,.174,span+.19,pitch-.11,trim)
          block(point,front-.154,y,along,.055,span,pitch-.27,0x8dabb4,0,0,false,glass)
          block(point,front-.19,y+.29,along,.063,.071,pitch-.17,ivory)
          if(door)block(point,front-.247,y,along+.41,.14,.58,.073,nickel)
        }
        block(point,front-.99,up+3.04,0,2.08,.174,length+.18,trim,.128,0,true)
        for(const shift of [-.48,0,.48]){
          const along=shift*length
          block(point,front-1.91,up+1.43,along,.121,3.05,.144,ivory)
          beam(point,[front-1.91,up+2.19,along],[front-.96,up+2.98,along],.093,nickel)
        }
        if(index===4&&level===0){
          block(point,front-1,3.29,0,2.11,.18,length+.21,stone)
          for(const rail of [3.82,4.38])block(point,front-1.89,rail,0,.067,.067,length,ivory)
          for(let rail=0;rail<=panes;rail++)block(point,front-1.89,3.89,length*.5-rail*pitch,.07,1.08,.07,ivory)
        }
      }
      if(detail){
        for(const shift of [-.21,.21]){
          const along=shift*length
          block(point,center,height+.63,along,1.93,.82,1.41,nickel,0,0,true)
          piece(fan,structure,point,center-.99,height+.62,along,.71,.71,1,slate,-Math.PI/2)
          for(let rib=0;rib<6;rib++)block(point,center-1.01,height+.36+.102*rib,along,.043,.029,.72,nickel)
        }
        for(const shift of [-.49,.49]){
          block(point,front-.25,height/2,shift*length,.11,height,.123,nickel)
          block(point,front-.39,.179,shift*length,.37,.14,.14,nickel)
        }
      }
    }
    for(let index=0;index<14;index++){
      const length=165/14,point=pitStation(-145+(index+.5)*length,length)
      block(point,43.01,-1.56,0,15.73,2.98,length+.048,0x89877f)
      block(point,48.07,-.043,0,.176,.029,length*.53,ivory)
      if(index>2&&index<11){
          const base=38.44
        for(const side of [-1,1])block(point,base+side*1.56,-.041,0,.091,.031,length+.052,side===1?ivory:0xc9a651)
        if(index%3===0){
          block(point,base-2.03,1.37,0,.11,2.9,.11,nickel)
          block(point,base-2.03,2.47,0,.13,.67,2.94,teal)
          decal(point,base-2.108,2.47,-.432,1.97,.56,directionSign,1)
          block(point,base-2.11,2.47,1.01,.036,.086,.66,ivory)
          for(const sign of [-1,1])block(point,base-2.11,2.47+sign*.084,1.22,.036,.074,.29,ivory,0,sign*.61)
        }
      }
    }
    for(const [team,station] of [-108.4,-87.3,-65.4,-44.1].entries())teamHauler(pitStation(station,17.2),44.18,team)
  }
  function lagunaSuites(pitStation,count,teal){
    const pitch=117.7/count,depth=650*.3048**2/pitch
    const placard=board('CHAMPIONS CLUB','S U I T E    1 2    /    L A G U N A   S E C A')
    for(let suite=0;suite<count;suite++){
      const station=-266+(suite+.5)*pitch,point=pitStation(station,pitch)
      const front=37.6-(suite+.5)/count,center=front+5.42,edge=center-depth/2
      block(point,center,4.65,0,11.24,.24,pitch+.04,ivory,0,0,true)
      block(point,center,6.32,0,depth,3.11,pitch-.12,0x88a6ac,0,0,true,glass)
      for(const half of [-1,1]){
        const plane=center+half*depth/2
        block(point,plane,5.13,0,.23,.77,pitch,teal)
        block(point,plane,7.64,0,.24,.49,pitch,ivory)
        for(let mullion=-3;mullion<=3;mullion++)block(point,plane,6.38,mullion*pitch/6,.22,3.14,.106,ivory)
        const rail=center+half*5.56
        for(const rise of [4.94,5.36,5.82])block(point,rail,rise,0,.071,.068,pitch+.065,teal)
        for(let bar=-4;bar<4;bar++)block(point,rail,5.27,bar*pitch/8,.065,1.14,.073,ivory)
        block(point,center+half*3.18,8.38,0,6.54,.184,pitch+.066,teal,-half*.145,0,true,roofMetal)
        block(point,center+half*6.38,7.86,0,.13,.32,pitch+.041,ivory)
        if(detail)for(let seam=0;seam<12;seam++)block(point,center+half*3.18,8.49,(seam-6)*pitch/12,6.54,.061,.039,0x496d69,-half*.145)
      }
      block(point,center,8.86,0,.43,.154,pitch+.074,ivory)
      for(const end of [-1,1]){
        block(point,center,6.3,end*(pitch/2-.064),depth+.22,3.16,.13,ivory)
        block(point,edge-1.84,6.29,end*(pitch/2-.15),.172,3.27,.163,teal)
      }
      if(suite===11){
        block(point,front-.17,5.28,0,.16,1.04,pitch-.15,slate)
        decal(point,front-.27,5.28,0,pitch-.32,.97,placard,1)
      }
      if(!detail)continue
      for(const along of [-2.97,.37,2.89]){
        if(suite===11&&along<0)camera(point,edge-1.16,4.77,along,-1)
        else person(point,edge-1.38,4.77,along,1,paints[(suite+(along<0?1:3))%paints.length],suite%3)
        piece(post,structure,point,edge-.77,5.24,along+.44,.074,.94,.074,slate)
        piece(post,structure,point,edge-.77,5.73,along+.44,.66,.052,.66,ivory)
      }
    }
  }
  function turnThreeClub(row){
    const point={...row,grade:0,bank:0,width:track.width}
    const span=32.4,unit=.3048**2/span,patio=3200*unit,hall=6500*unit,kitchen=2500*unit
    const edge=wall+9.42,front=edge+patio,back=front+hall,end=back+kitchen,center=(edge+end)*.5
    const teal=0x2a525a,wood=0xa5754c,cream=0xd2c9b5
    const title=board('TURN 3','V I P   C L U B    /    M O N T E R E Y')
    block(point,center,-2.92,0,end-edge+2.64,6.72,span+2,stone,0,0,true)
    block(point,center,.52,0,end-edge+.62,.21,span+.75,cream)
    block(point,front+hall*.5,3.09,0,hall,5.01,span,0x8ca1a9,0,0,true,glass)
    block(point,back+kitchen*.5,3.04,0,kitchen,4.94,span,cream,0,0,true)
    block(point,center,5.74,0,end-edge+1.32,.43,span+1.91,teal,0,0,true,roofMetal)
    block(point,edge-.66,5.55,0,.23,.82,span+2.04,teal)
    block(point,edge-.81,5.17,0,.09,.083,span+2.09,ivory)
    block(point,edge-.79,5.54,0,.16,1.29,9.62,slate)
    decal(point,edge-.89,5.54,0,9.48,1.21,title,1)
    for(let rib=0;rib<=24;rib++){
      const along=(rib/24-.5)*span
      block(point,front-.08,3.08,along,.17,4.93,.112,teal)
      block(point,edge,1.17,along,.063,1.16,.068,nickel)
      if(rib%4)continue
      block(point,edge+.31,3.12,along,.224,5.21,.232,teal)
      beam(point,[edge+.31,4.07,along],[edge+2.26,5.48,along],.148,nickel)
      block(point,edge+patio/2,5.46,along,patio+.71,.19,.164,wood)
      if(rib===24)continue
      const aisle=along+span/12
      block(point,front-.19,3.31,aisle,.17,.86,1.49,black)
      decal(point,front-.29,3.31,aisle,1.41,.786,feed.material,1)
      block(point,edge+4.41,5.32,aisle,.34,.086,2.72,ivory,0,0,false,display)
      if(detail){
        for(const side of [-1,1]){
          const location=aisle+side*1.22
          piece(post,structure,point,edge+4.72,.99,location,.13,.74,.13,nickel)
          piece(post,structure,point,edge+4.72,1.387,location,1.524,.081,1.524,ivory)
          person(point,edge+1.28,.626,location,-1,paints[(rib+(side>0?3:1))%paints.length],rib%3)
          if(side<0)continue
          for(let chair=0;chair<4;chair++){
            const angle=chair*Math.PI/2,across=edge+4.72+Math.cos(angle)*1.027,ahead=location+Math.sin(angle)*1.027
            block(point,across,1.033,ahead,.43,.076,.44,ivory)
            block(point,across,.83,ahead,.086,.41,.093,nickel)
            block(point,across+.214*Math.cos(angle),1.272,ahead+.214*Math.sin(angle),chair%2?.43:.066,.41,chair%2?.066:.43,ivory)
          }
        }
      }
    }
    for(const level of [.89,1.28,1.72])block(point,edge,level,0,.068,.062,span,teal)
    for(const along of [-9.4,0,9.4]){
      block(point,back+3.32,6.56,along,3.78,1.26,3.28,nickel,0,0,true)
      for(let slat=0;slat<8;slat++)block(point,back+1.41,6.08+.137*slat,along,.075,.062,2.86,slate)
    }
  }
  function lagunaPits(pitStation,sites,sign,club){
    const sand=0xc5b89e,teal=0x335958
    const outside=(station,length)=>{
      const point=pitStation(station,length)
      return {...point,rx:-point.rx,rz:-point.rz,yaw:point.yaw+Math.PI,grade:-point.grade,curve:0}
    }
    const lane=(station,length)=>outside(station-124,length)
    speedwayStalls(lane,27,10.7,Math.min(outside(-269,8).y,outside(21,8).y)-9)
    const count=26,pitch=117.7/count,depth=10.7
    for(let index=0;index<count;index++){
      const station=-266+pitch*(index+.5),point=pitStation(station,pitch),front=37.6-(index+.5)/count
      const section=index-count/2,center=front+depth/2
      sites.push({point,section,front,pitch,doors:1,loadingDepth:depth})
      const apronStart=wall+24.83,apronEnd=front+depth+8.31
      block(point,(apronStart+apronEnd)/2,-3.09,0,apronEnd-apronStart,6.07,pitch+.016,stone,0,0,true)
      block(point,front+depth+4.13,-.036,pitch/2-.049,8.26,.054,.096,ivory)
      if(index%4===0){
        block(point,front+depth+7.48,2.83,0,.145,6.51,.131,nickel)
        block(point,front+depth+6.77,6.08,0,1.56,.107,.143,teal)
        block(point,front+depth+6.16,5.99,0,.41,.106,.83,ivory,0,0,false,display)
      }
      serviceBay(point,section,front,pitch,1,depth,4.56,undefined,index)
      loadingBay(point,front+depth,pitch,teal,true)
    }
    lagunaSuites(pitStation,count/2,teal)
    lagunaServices(pitStation,teal)
    turnThreeClub(club)
    for(const [start,end,near,far,count,rows,code] of [[-200.6,-166,17.8,16.5,3,14,'A'],[-161.5,-95.8,16.2,19,6,14,'B'],[-92.8,-67.1,19,20.1,2,14,'C'],[-64,-46.1,20,20.9,2,18,'D']]){
      const span=Math.hypot(end-start,far-near)/count
      for(let index=0;index<count;index++){
        const ratio=(index+.5)/count,point=outside(start+(end-start)*ratio,span)
        const shift=near+(far-near)*ratio,yaw=point.yaw+Math.atan2(far-near,end-start)
        point.x+=point.rx*shift-Math.cos(yaw)*(wall+2.61)
        point.z+=point.rz*shift-Math.sin(yaw)*(wall+2.61)
        Object.assign(point,{yaw,rx:Math.cos(yaw),rz:Math.sin(yaw)})
        terrace(point,1,index,count,code,'FRONT STRAIGHT',rows,span)
      }
    }
    const tower=outside(-10.5,10.8),hex=new T.CylinderGeometry(.5,.5,1,6,1,false,.81)
    tower.grade=0
    const tier=(height,width,rise,shade,material=structure)=>piece(hex,material,tower,29.9,height,0,width,rise,width,shade,0,0,0,true)
    tier(2.04,9.24,10.61,sand)
    for(const level of [7.41,10.72,14.03]){
      tier(level,11.15,.52,ivory)
      tier(level+.41,10.85,.36,teal)
      tier(level+1.82,10.4,2.48,0x8aa4a8,glass)
      for(let side=0;side<6;side++){
        const angle=.81+side*Math.PI/3
        block(tower,29.9+5.21*Math.sin(angle),level+1.68,-5.21*Math.cos(angle),.214,3.16,.214,ivory)
      }
    }
    tier(17.29,12.13,.47,ivory)
    tier(17.66,11.81,.31,teal)
    flag(tower,29.9,17.82,0,6.25)
    const press=outside(6.3,16.4),heading=press.yaw-.252
    press.x+=press.rx*22.15
    press.z+=press.rz*22.15
    Object.assign(press,{yaw:heading,rx:Math.cos(heading),rz:Math.sin(heading),grade:0})
    block(press,0,-.34,0,9.11,8.12,16.46,sand,0,0,true)
    block(press,0,5.43,0,9.12,3.61,16.46,0x829ca7,0,0,true,glass)
    for(const level of [3.69,7.16]){
      block(press,0,level,0,10.78,.41,17.49,ivory,0,0,true)
      block(press,-5.47,level,0,.22,.53,17.51,teal)
    }
    for(const side of [-1,1]){
      for(let rib=-5;rib<=5;rib++)block(press,side*4.58,5.41,rib*1.64,.16,3.16,.14,ivory)
      for(let rib=-2;rib<=2;rib++)block(press,rib*1.81,5.41,side*8.24,.14,3.16,.16,ivory)
      for(const end of [-1,1])block(press,side*4.76,1.28,end*7.99,.27,4.64,.27,teal)
    }
    block(press,-4.79,2.25,0,.35,2.49,5.34,slate)
    decal(press,-4.982,2.25,0,5.16,2.38,feed.material,1)
    for(const along of [-4.7,4.7]){
      camera(press,-3.91,7.37,along,-1)
      person(press,-2.94,7.37,along+.14,-1,slate,1)
      piece(post,structure,press,3.04,10.06,along,.105,5.37,.105,nickel)
      for(let arm=0;arm<4;arm++)block(press,3.04,12.56-arm*.31,along,.092,.071,1.22+arm*.28,nickel)
    }
    for(let postIndex=-6;postIndex<=6;postIndex++)block(press,-5.29,7.96,postIndex*1.41,.072,1.24,.069,teal)
    for(const level of [7.88,8.53])block(press,-5.29,level,0,.068,.068,17.13,ivory)
    return lagunaBridge(outside,sign)
  }
  function glenPits(pitStation,before,after){
    const count=43,span=(before+after)/count,blue=0x4676a6,navy=0x1b3556
    const reverse=(distance,length)=>{
      const point=pitStation(distance,length)
      return {...point,yaw:point.yaw+Math.PI,grade:-point.grade,rx:-point.rx,rz:-point.rz}
    }
    speedwayStalls(reverse,count,span,Math.min(pitStation(-before,span).y,pitStation(after,span).y)-8)
    for(let index=0;index<12;index++){
      const berth=-202+index*14,point=pitStation(berth,14)
      block(point,52.6,-2.61,0,30.4,5.06,14.03,stone)
      for(const edge of [40.27,47.02,57.31,65.27])block(point,edge,-.061,0,.127,.038,14.03,ivory)
      for(const shift of [-5.5,1.5])block(point,52.21,-.064,shift,.11,.039,3.86,ivory)
      for(const stripe of [43.67,61.29])block(point,stripe,-.061,-6.89,6.73,.042,.127,ivory)
    }
    for(const [index,station] of [-189,-167,-117,-85,-62].entries())teamHauler(pitStation(station,18),index%2?61.29:43.67,index%4)
    for(let section=-3;section<=3;section++){
      const point=pitStation(-30.4+section*12.26,12.26),depth=Math.abs(section)<2?12.5:6.6
      const center=-65.95-depth/2
      block(point,center,8.62,0,depth,23.41,12.28,stone,0,0,true)
      block(point,center,20.51,0,depth+1.39,.49,12.34,navy,0,0,true)
      block(point,center,22.48,0,depth,3.58,12.28,0x738eaa,0,0,true,glass)
      block(point,center,24.43,0,depth+2.38,.43,12.37,ivory,0,0,true,roofMetal)
      block(point,-64.83,24.31,0,.14,.54,12.34,blue)
      for(const lamp of [-3.1,3.1]){
        block(point,-65.39,24.157,lamp,.392,.157,5.8,slate)
        block(point,-65.39,24.066,lamp,.324,.053,5.61,ivory,0,0,false,display)
      }
      if(section===0){
        block(point,-65.61,22.49,0,.44,3.87,7.59,navy,0,0,true)
        decal(point,-65.37,22.49,0,7.23,3.58,feed.material,-1)
      }
      for(let post=-3;post<3;post++){
        const along=post*12.26/6
        block(point,-65.89,22.48,along,.161,3.54,.096,ivory)
        block(point,-65.76,12.53,along,.51,15.48,.22,nickel)
      }
      if(Math.abs(section)!==2)continue
      block(point,center,24.76,0,4.19,.31,4.74,slate)
      camera(point,center+.84,24.92,0,1)
      person(point,center-.21,24.92,-.34,1,blue,1)
      for(const side of [-1,1]){
        block(point,center,26.01,side*2.26,4.15,.071,.067,ivory)
        for(const edge of [-1.96,0,1.96])block(point,center+edge,25.45,side*2.26,.067,1.16,.072,nickel)
      }
    }
    const sign=board('MEDIA CENTER','W A T K I N S    G L E N    /    N E W    Y O R K')
    for(let unit=-2;unit<=2;unit++){
      const span=7.32,point=pitStation(-90.5+unit*span,span),center=unit===2?84.92:75.83
      const slab=(east,rise,width,height,color,casts=false,mat=structure)=>block(point,center+east,rise,0,width,height,span+.04,color,0,0,casts,mat)
      const rear=100.35-center-6.8
      slab(6.8+rear/2,-.73,rear,8.96,ivory,true)
      slab(6.8+rear/2,3.83,rear+.81,.34,nickel,true,roofMetal)
      slab(6.8+rear/2,-.41,rear+.34,.32,blue)
      if(unit!==2){
        for(const offset of [-1.72,1.72]){
          block(point,91.27,4.67,offset,2.42,1.51,2.37,nickel,0,0,true)
          block(point,91.27,5.41,offset,2.04,.081,2.03,slate)
          if(detail)for(let grille=-6;grille<=6;grille++)block(point,91.27+grille*.165,5.48,offset,.055,.057,2.12,ivory)
        }
        beam(point,[center+5.33,4.43,0],[88.18,4.43,0],.65,slate)
      }
      block(point,100.39,1.41,0,.115,3.33,5.96,navy)
      for(let panel=0;panel<9;panel++)block(point,100.48,.12+panel*.315,0,.104,.293,5.61,nickel)
      slab(0,.29,13.61,7.12,ivory,true)
      slab(-6.81,1.76,.089,3.19,navy)
      slab(0,3.98,15.53,.41,blue,true)
      slab(0,5.91,13.71,3.46,0x92adbd,true,glass)
      slab(0,7.71,15.76,.49,navy,true)
      slab(-7.92,7.98,.17,.27,ivory)
      for(let index=-3;index<3;index++){
        const shift=index*span/6
        block(point,center-6.88,5.82,shift,.16,3.56,.112,ivory)
        block(point,center-6.88,1.92,shift,.17,3.64,.204,blue)
      }
      for(const level of [4.87,6.94])slab(-6.91,level,.11,.096,ivory)
      if(Math.abs(unit)<2){
        slab(0,9.54,9.31,3.26,0x628598,true,glass)
        slab(0,11.31,11.82,.297,blue,true,roofMetal)
        slab(-5.93,11.16,.11,.43,ivory)
        for(let post=-3;post<=3;post++)block(point,center-4.74,9.54,post*span/6,.147,3.34,.121,navy)
        if(unit)flag(point,center+2.76,11.41,0,5.21)
        else{
          block(point,center-7.87,7.99,0,.33,1.74,span-.21,blue)
          decal(point,center-8.06,7.99,0,span-.47,1.57,sign,1)
        }
      }
    }
    for(let light=-7;light<=7;light++){
      const point=pitStation(light*30,4)
      block(point,wall+20.36,2.16,0,.17,9.43,.19,nickel)
      block(point,wall+19.4,6.79,0,2.13,.14,.14,nickel)
      block(point,wall+18.57,6.68,0,.78,.11,1.17,ivory,0,0,false,display)
    }
  }
  function cornicheStand(point,side,section){
    const edge=distance=>side*(wall+distance),half=bay/2
    const gold=0xc69c5c,teal=0x176464,overlook=Math.abs(section)<=2
    const top=overlook?18.42:12.84,foot=overlook?9.9:8.93
    for(const station of [-half,0]){
      block(point,edge(15.65),top/2-.55,station,.29,top+1.2,.29,slate,0,0,true)
      beam(point,[edge(15.65),foot,station],[edge(2.94),top-.13,station],.212,ivory)
      beam(point,[edge(15.65),foot,station],[edge(17.22),top-.41,station],.17,nickel)
      if(detail){
        for(const tilt of [-1,1])beam(point,[edge(15.65),.13,station+half*(.5-.5*tilt)],[edge(15.65),foot,station+half*(.5+.5*tilt)],.083,nickel)
      }
    }
    if(overlook){
      block(point,edge(20.67),4.65,0,8.46,11.68,bay+.133,stone,0,0,true)
      for(const level of [10.4,14.44]){
        block(point,edge(16.97),level,0,15.81,.42,bay+.12,ivory,0,0,true)
        block(point,edge(8.98),level,0,.26,.46,bay+.08,teal)
        block(point,edge(8.81),level+.16,0,.074,.072,bay+.08,gold,0,0,false,display)
        for(const face of [13.98,20.82]){
          block(point,edge(face),level+2,0,4.69,3.71,bay-.14,0x81a5b1,0,0,true,glass)
          for(let pane=-3;pane<=3;pane++)block(point,edge(face-2.36),level+2,pane*bay/6,.119,3.67,.101,slate)
        }
        block(point,edge(9.3),level+.81,0,.076,1.21,bay-.09,0x709eac,0,0,false,glass)
        block(point,edge(9.3),level+1.44,0,.094,.083,bay,ivory)
        decal(point,edge(10.35),level+1.04,0,bay-.77,1.72,crowd,side)
      }
      for(const station of [-half,0]){
        block(point,edge(10.62),14.38,station,.42,8.11,.28,gold)
        if(detail)for(let level=0;level<4;level++)for(const tilt of [-1,1]){
          beam(point,[edge(10.5),10.62+level*1.94,station-tilt*.51],[edge(10.5),12.56+level*1.94,station+tilt*.51],.082,ivory)
        }
      }
      block(point,edge(20.26),top,0,10.94,.31,bay+.08,ivory,0,0,true,roofMetal)
      if(section%2===0)flag(point,edge(18.07),top+.16,0,5.51)
    }
    for(let panel=0;panel<6;panel++){
      const phase=(panel+.5)/6,along=(phase-.5)*bay,arch=Math.sin(phase*Math.PI)
      const rise=arch*.96,tilt=-Math.cos(phase*Math.PI)*Math.PI*.96/bay
      block(point,edge(9.26),top+rise,along,16.08,.174,bay/6+.11,ivory,-side*.046,tilt,true,roofMetal)
      block(point,edge(1.23),top+.27+rise,along,.143,.466,bay/6+.1,teal,0,tilt)
      block(point,edge(1.12),top+.16+rise,along,.089,.073,bay/6+.09,gold,0,tilt,false,display)
      if(detail)block(point,edge(9.26),top-.16+rise,along,15.98,.141,.145,slate,-side*.046)
    }
  }
  function plazaSuite(point,front,pitch,unit){
    const edge=front-5.27,navy=0x192638,champagne=0xd8be9d,floor=11.97,cap=16.51
    block(point,front+6.83,floor,0,24.21,.32,pitch+.07,slate,0,0,true)
    block(point,front+9.27,14.15,0,18.67,4.14,pitch+.02,0x6e8fa4,0,0,true,glass)
    block(point,front+6.26,cap,0,25.23,.38,pitch+.05,navy,0,0,true,roofMetal)
    for(const level of [4.72,8.12,floor,cap]){
      const face=edge-(level===cap?1.35:.03)
      block(point,face,level,0,.39,.5,pitch+.06,navy)
      block(point,face-.227,level-.19,0,.096,.062,pitch+.05,level>10?0xff4184:champagne,0,0,false,display)
      block(point,face-.222,level+.21,0,.062,.04,pitch+.05,nickel)
    }
    for(let pane=-2;pane<2;pane++){
      const shift=pane*pitch/4
      block(point,front-.081,14.18,shift,.12,4.21,.105,navy)
      block(point,edge+.34,floor+.76,shift,.093,1.36,.089,nickel)
    }
    block(point,edge+.34,floor+.83,0,.078,1.13,pitch-.07,0x9ebdc5,0,0,false,glass)
    block(point,edge+.34,floor+1.44,0,.087,.074,pitch,nickel)
    block(point,edge+.61,10.65,-pitch/2,.31,11.64,.232,ivory,0,0,true)
    if(unit%7===3){
      block(point,edge+.23,14.37,0,.39,3.09,pitch-.46,navy)
      decal(point,edge,14.37,0,pitch-.71,2.93,feed.material,1)
    }else decal(point,edge+1.77,13.05,0,pitch-.53,1.74,crowd,1)
    if(detail)for(const shift of [-1,1]){
      block(point,edge+2.71,cap-.37,shift*pitch/4,4.48,.16,.164,slate)
      block(point,edge+2.71,cap-.47,shift*pitch/4,4.11,.057,.097,champagne,0,0,false,display)
      block(point,front+1.73,cap+.84,shift*pitch/4,2.43,1.31,.17,slate)
    }
    block(point,front+1.6,cap+1.22,0,.54,2.13,pitch+.016,navy)
    for(let line=0;line<5;line++){
      const offset=unit*5+line,glow=Math.sin(offset*.131)*.5+.5
      const tint=new T.Color(0x27a5ef).lerp(new T.Color(0xff296c),glow)
      block(point,front+1.29,cap+1.22,(line-2)*pitch/5,.11,1.91,pitch/5-.041,tint,0,0,false,display)
    }
  }
  function marinaSuite(point,front,pitch,unit){
    const edge=front-5.14,navy=0x223351
    for(const height of [4.72,8.12,11.81]){
      block(point,edge,height,0,.61,.29,pitch+.07,navy)
      block(point,edge-.32,height+.05,0,.049,.109,pitch-.09,ivory,0,0,false,display)
      if(detail)for(const shift of [-1.6,1.6]){
        block(point,edge+.91,height-.222,shift,.55,.132,2.11,slate)
        block(point,edge+.91,height-.305,shift,.43,.047,1.96,ivory,0,0,false,display)
      }
    }
    if(unit%10===5){
      block(point,front+2.12,13.26,0,12.26,3.12,pitch-.16,0x7391a6,0,0,true,glass)
      block(point,front+2.12,15.01,0,13.02,.34,pitch+.16,ivory,0,0,true,roofMetal)
      for(let rib=-2;rib<=2;rib++)block(point,front-4.05,13.39,rib*pitch/5,.13,2.93,.092,navy)
      for(const shift of [-3,3])block(point,front-4.55,13.19,shift,.16,3.62,.15,ivory)
    }else{
      block(point,front-4.28,12.59,0,.11,1.13,pitch,0x83a2bc,0,0,false,glass)
      block(point,front-4.32,13.16,0,.096,.098,pitch,ivory)
      decal(point,front-3.16,12.84,0,pitch-.65,1.68,crowd,1)
      if(unit%5===0)flag(point,front-.47,11.97,0,5.7)
    }
  }
  function marinaLights(point,side,length){
    const edge=side*(wall+0.93),rail=edge-side*2.56,height=10.46
    piece(uniform,structure,point,edge,4.81,0,0.29,11.79,0.29,nickel,0,Math.PI)
    block(point,edge,1.17,0,0.57,2.78,0.54,slate)
    block(point,edge-side*1.31,height,0,2.85,0.17,0.28,nickel)
    beam(point,[edge,height-2.32,0],[rail,height,0],0.107,ivory)
    for(const sign of [-1,1])beam(point,[edge,height-1.38,0],[rail,height,sign*length*0.46],0.085,nickel)
    for(const level of [height,height+0.51])block(point,rail,level,0,0.17,0.094,length+0.061,nickel)
    for(let section=0;section<6;section++){
      const shift=length*(section-2.5)/6
      block(point,rail,height+0.26,shift,0.084,0.073,Math.hypot(length/6,0.51),nickel,0,(section%2?1:-1)*Math.atan2(0.51,length/6))
      if(section%2)continue
      const center=shift+length/12
      block(point,rail,height-0.13,center,0.23,0.38,0.42,slate)
      block(point,rail,height-0.59,center,0.39,0.89,1.16,stone,side*0.76)
      block(point,rail-side*0.17,height-0.75,center,0.06,0.76,1.03,0xf4fcff,side*0.76,0,false,display)
      block(point,rail-side*0.19,height-0.78,center,0.06,0.77,0.048,slate,side*0.76)
    }
  }
  function flag(point,east,base,ahead,height){
    piece(post,structure,point,east,base+height/2,ahead,0.095,height,0.095,ivory)
    const variation=flagCount++%cloth.shapes.length
    piece(cloth.shapes[variation],cloth.material,point,east,base+height-cloth.height*0.5-0.14,ahead,1,1,1,0xffffff,point.yaw+(cloth.bearing??.89)+(variation-1)*.041)
    piece(post,structure,point,east,base+height+0.03,ahead,0.16,0.12,0.16,0xc3a161)
  }
  function person(point,east,base,ahead,facing,paint,pose){
    const marshal=paint===0xe86126,operator=pose===3,lean=pose===1?0.135:operator?.09:0.017,shoulder=0.186
    const position=(depth,height,side)=>[east+depth*facing,base+height,ahead+side]
    const limb=(from,to,diameter,color)=>beam(point,position(...from),position(...to),diameter,color)
    const oval=(depth,height,side,width,tall,span,color)=>piece(head,structure,point,...position(depth,height,side),width,tall,span,color)
    for(const side of [-1,1]){
      const foot=side*0.147,toe=pose===2?0.126*side:0.052*side
      if(!marshal)contact(point,east+(toe+.038)*facing,base,ahead+foot,.54,.36)
      limb([toe,0.08,foot],[0.048,0.49,foot],0.145,marshal?paint:slate)
      limb([0.048,0.49,foot],[0,0.92,side*0.093],0.175,marshal?paint:slate)
      if(boot)piece(boot,jacket.material,point,...position(toe,0,foot),1,1,1,0xffffff,facing<0?Math.PI:0)
      else oval(toe+0.038,0.072,foot,0.31,0.151,0.164,black)
      if(marshal)limb([toe,0.22,foot],[toe,0.281,foot],0.153,ivory)
      const elbow=[0.116+lean,1.123,side*0.243]
      const wrist=operator?[.49,1.046,side*.184]:pose===2&&side===1?[0.114,1.632,side*0.143]:pose===1?[0.502,1.131,side*0.124]:[0.251,1.064,side*0.154]
      limb([lean,1.36,side*shoulder],elbow,0.132,paint)
      limb(elbow,wrist,0.111,paint)
      oval(...wrist,0.113,0.121,0.119,black)
      if(operator){
        limb([.49,1.046,side*.184],[.946,1.143,side*.132],.026,nickel)
        limb([.391,1.025,side*.195],[.579,1.065,side*.174],.047,black)
        oval(.544,1.09,side*.181,.031,.026,.035,side<0?rosso:ivory)
      }
      if(!crew)oval(lean+0.037,1.594,side*0.125,0.091,0.131,0.065,black)
      else{
        oval(lean,1.36,side*shoulder,.138,.14,.141,paint)
        oval(...elbow,.125,.131,.124,paint)
        limb([lean*.76+.029,1.305,side*.2],[lean*.69+.037,1.282,side*.206],.142,ivory)
        limb([toe,.093,foot],[toe+.01,.128,foot],.147,slate)
      }
    }
    piece(jacket?.geometry??uniform,jacket?.material??structure,point,...position(lean/2,1.15,0),0.292,0.578,0.474,paint,0,-lean*facing*1.47)
    if(jacket){
      const trim={...point,closeTrim:true}
      const tilt=lean*1.47,cosine=Math.cos(tilt),sine=Math.sin(tilt)
      const patch=(depth,rise,width,height,length,tint)=>{
        const chest=lean/2+depth*cosine+rise*sine
        const level=1.15+rise*cosine-depth*sine
        block(trim,...position(chest,level,0),width,height,length,tint,-tilt*facing)
      }
      patch(.142,.098,.016,.193,.014,slate)
      patch(.152,.156,.02,.034,.019,nickel)
      patch(-.14,.143,.027,.079,.183,marshal?ivory:slate)
      for(const rise of [.134,.157])patch(-.156,rise,.008,.009,.151,marshal?slate:ivory)
    }
    piece(post,structure,point,...position(lean/2,1.126,0),0.303,0.075,0.462,marshal?ivory:black)
    if(crew){
      piece(post,structure,point,...position(lean,1.458,0),.13,.183,.15,0x9b674d)
      piece(post,structure,point,...position(lean,1.415,0),.212,.055,.243,paint)
      piece(crew.geometry,crew.material,point,...position(lean+.012,1.591,0),1,1,1,marshal?ivory:paint,facing<0?Math.PI:0,pose===1&&!marshal?-.36:0)
      block(point,...position(lean+.149,1.313,-.086),.016,.042,.078,ivory)
      block(point,...position(lean/2-.145,1.102,-.094),.061,.153,.097,black)
      limb([lean/2-.149,1.173,-.094],[lean/2-.17,1.289,-.094],.013,slate)
      if(pose===1&&!marshal){
        block(point,...position(.501,1.134,0),.175,.029,.271,black,facing*.42)
        piece(lampPlane,feed.material,point,...position(.494,1.151,0),.242,.143,1,0xffffff,-facing*Math.PI/2,0,.42-Math.PI/2)
        block(point,...position(.568,1.181,0),.006,.005,.018,nickel,facing*.42)
        for(const side of [-1,1]){
          const grip=side*.105
          oval(.491,1.155,grip,.066,.055,.062,black)
          limb([.455,1.153,grip],[.484,1.169,grip*.86],.023,slate)
        }
      }
      return
    }
    oval(lean+0.033,1.568,0,0.246,0.294,0.217,0x9e725a)
    oval(lean+0.032,1.664,0,0.261,0.194,0.263,marshal?ivory:paint)
    oval(lean+0.122,1.612,0,0.121,0.068,0.213,black)
    block(point,...position(lean+0.135,1.651,0),0.177,0.021,0.211,marshal?ivory:paint)
  }
  function camera(point,east,level,ahead,side){
    for(let leg=0;leg<3;leg++){
      const phase=leg*Math.PI*2/3
      beam(point,[east+Math.cos(phase)*0.46,level,ahead+Math.sin(phase)*0.46],[east,level+1.14,ahead],0.064,slate)
      if(detail){
        const across=Math.cos(phase),forward=Math.sin(phase)
        beam(point,[east+across*.29,level+.413,ahead+forward*.29],[east,level+.311,ahead],.022,nickel)
        piece(post,structure,point,east+across*.46,level+.031,ahead+forward*.46,.117,.062,.117,black)
      }
    }
    if(detail){
      broadcast??=broadcastRig(aimCar,monza)
      piece(post,structure,point,east,level+1.147,ahead,.224,.169,.224,black)
      piece(post,structure,point,east,level+1.239,ahead,.192,.052,.192,nickel)
      piece(head,structure,point,east,level+1.268,ahead,.16,.18,.16,slate)
      for(const end of [-1,1]){
        const shift=ahead+end*.119
        piece(post,structure,point,east,level+1.143,shift,.087,.049,.087,slate,0,0,Math.PI/2)
        piece(post,structure,point,east,level+1.143,shift+.028*end,.045,.022,.045,nickel,0,0,Math.PI/2)
      }
      const wire=portion=>[east-side*(.073+.126*Math.sin(portion*Math.PI)),level+.065+portion*1.11,ahead+.082*Math.sin(portion*5.53)]
      for(let segment=0;segment<8;segment++)beam(point,wire(segment/8),wire((segment+1)/8),.015,black)
      piece(broadcast.geometry,broadcast.material,point,east,level+1.451,ahead,1,1,1,0xffffff,side<0?Math.PI:0)
      return
    }
    block(point,east,level+1.39,ahead,0.81,0.49,0.59,ivory)
    block(point,east+side*0.52,level+1.39,ahead,0.29,0.46,0.54,black)
    piece(post,structure,point,east+side*0.69,level+1.39,ahead,0.35,0.091,0.35,0x263b53,0,Math.PI/2)
    block(point,east-side*0.31,level+1.72,ahead,0.31,0.21,0.36,slate)
    block(point,east,level+1.68,ahead,0.11,0.078,0.18,rosso)
  }
  function stairs(point,section){
    const edge=-wall-3.26
    const stairRun=.465,stairRise=.235
    for(let rise=0;rise<26;rise++){
      const height=2.148+rise*stairRise,distance=rise*stairRun
      block(point,edge-distance,height,0,0.483,0.254,2.71,stone)
      block(point,edge-distance+0.21,height+0.13,0,0.068,0.012,2.71,0xddbf71)
      if(rise%4===0||rise===25)for(const side of [-1,1])block(point,edge-distance,height+0.68,1.21*side,0.061,1.16,0.061,nickel)
    }
    for(const side of [-1,1])for(const height of [2.878,3.328])beam(point,[edge,height,1.21*side],[edge-25*stairRun,height+25*stairRise,1.21*side],0.076,ivory)
    block(point,edge-2.18,1.02,0,4.58,2.07,3.22,stone)
    block(point,edge+0.15,0.96,0,0.14,1.93,2.31,black)
    const depth=bay/2-1.355,shift=1.355+depth/2,landing=3.685
    const rear=edge-12.49
    block(point,rear,3.78,0,.373,8.871,bay,stone)
    for(const height of [8.61,9.17])block(point,rear,height,0,.059,.068,bay,ivory)
    for(const along of [-.45,-.24,0,.24,.45])block(point,rear,8.71,along*bay,.062,1.09,.062,nickel)
    for(const side of [-1,1]){
      const lateral=edge-7.76,along=side*shift,front=edge+.325
      block(point,lateral,5.41,along,10.257,.481,depth,stone,-Math.atan2(stairRise,stairRun),0,true)
      block(point,edge-1.53,1.373,along,3.697,3.918,depth,stone,0,0,true)
      block(point,edge-1.53,landing-.19,along,3.717,.38,depth,slate)
      for(const level of [.31,.92])block(point,front,landing+level,along,.062,.057,depth,ivory)
      for(const offset of [-.48,0,.48])block(point,front,landing+.455,along+offset*depth,.074,.992,.068,nickel)
      if(section===4&&side===1){
        const platform=landing+2.19,center=edge-.77
        block(point,center,platform-.109,along,1.966,.218,2.768,slate)
        for(const across of [-.864,.864])for(const end of [-1,1]){
          const support=center+across,forward=along+1.272*end
          block(point,support,landing+1.039,forward,.134,2.078,.139,nickel)
          block(point,support,platform+.391,forward,.062,.879,.067,ivory)
          if(detail)beam(point,[support,landing+.11,forward],[support,platform-.25,along-1.272*end],.065,slate)
        }
        for(const level of [.4,.804]){
          block(point,center+.864,platform+level,along,.058,.054,2.573,ivory)
          for(const end of [-1,1])block(point,center,platform+level,along+1.272*end,1.738,.054,.058,ivory)
          for(const end of [-1,1])block(point,center-.864,platform+level,along+.833*end,.059,.051,.906,ivory)
        }
        for(const end of [-1,1]){
          const sideRail=along+.356*end
          block(point,center-1.083,landing+1.489,sideRail,.068,3.006,.072,nickel)
          for(const rise of [.19,2.074,2.994])block(point,center-.968,landing+rise,sideRail,.289,.049,.071,nickel)
        }
        for(let step=1;step<=7;step++)block(point,center-1.097,landing+.284*step,along,.088,.043,.762,ivory)
        block(point,center,platform+.074,along,1.262,.148,1.318,nickel)
        camera(point,center,platform+.148,along,1)
      }
      for(let tier=4;tier<13;tier++){
        const across=edge-.14-tier*.93,level=2.275+tier*.47
        block(point,across,level-.265,along,.942,.53,depth,stone)
        if(detail)block(point,across+.031,level+.036,along,.363,.072,depth-.17,0x597289)
        decal(point,across,level+.705+(detail?.072:0),along,depth-.243,1.41,wet?rainy:crowd,-1,0xc5c3b9)
      }
    }
  }
  function commentaryDesk(point,east,ahead,span,serial){
    const shirt=[0xcdd8df,0x283851,0xb7c3c7,0x1b3058][serial%4]
    const skin=[0xc08053,0xa36e4d,0xcfa885,0xd3a37b,0x8d573d][serial%5]
    const seat=ahead+Math.sin(serial*3.41)*0.26
    const face=seat+Math.sin(serial*1.7)*0.06,level=11.01+0.071*Math.cos(serial*2.72)
    block(point,east+.716,10.41,ahead,.529,.107,span-.08,slate)
    block(point,east+0.91,10.16,ahead,0.14,0.41,span-0.07,[0x178557,ivory,rosso][serial%3])
    for(const sign of [-1,1]){
      const upright=ahead+sign*(span*.5-.132)
      block(point,east+.718,9.816,upright,.182,1.082,.096,nickel)
      if(detail){
        block(point,east+.718,9.303,upright,.467,.056,.173,black)
        block(point,east+.66,12.91,ahead+sign*span*.31,.029,.337,.027,nickel)
      }
    }
    const trim={...point,closeTrim:true,terraceGroup:'monza-press-chairs'}
    block(trim,east+.295,9.297,seat,.478,.044,.488,slate)
    block(trim,east+.295,9.695,seat,.113,.752,.112,nickel)
    block(trim,east+.338,10.126,seat,.469,.11,.503,black)
    block(trim,east+.132,10.392,seat,.095,.547,.511,slate,.058)
    block(point,east+.343,10.321,seat,.264,.291,.407,shirt,-.08)
    if(detail){
      block(trim,east+.531,9.711,seat,.514,.049,.464,slate)
      block(trim,east+.592,10.481,seat,.211,.035,.417,black)
      for(const end of [-1,1])block(trim,east+.591,10.504,seat+end*.155,.153,.019,.084,nickel)
      for(const sign of [-1,1]){
        const knee=seat+sign*.123
        beam(trim,[east+.336,10.238,knee],[east+.669,10.193,knee],.149,slate)
        beam(trim,[east+.669,10.193,knee],[east+.595,9.788,knee],.121,slate)
        block(trim,east+.659,9.779,knee,.204,.087,.136,black)
      }
    }
    piece(uniform,structure,point,east+0.35,10.68,seat,0.297,0.52,0.46,shirt,0,-0.09)
    piece(head,structure,point,east+0.41,level,face,0.23,0.293,0.211,skin)
    piece(head,structure,point,east+0.36,level+0.1,face,0.236,0.164,0.23,serial%3?black:0x574333)
    for(const side of [-1,1]){
      const ear=face+side*0.108
      piece(head,structure,point,east+0.38,level,ear,0.112,0.133,0.059,black)
      beam(point,[east+0.38,level,ear],[east+0.38,level+0.176,face+side*0.062],0.027,black)
      beam(point,[east+0.39,10.78,seat+side*0.19],[east+0.79,10.47,seat+side*0.28],0.104,shirt)
    }
    beam(point,[east+0.43,level-0.016,face+0.117],[east+0.59,level-0.054,face+0.021],0.018,black)
    piece(head,structure,point,east+0.57,level-0.056,face+0.02,0.046,0.035,0.045,black)
    const screen=ahead+(serial%2?-0.46:0.46)
    block(point,east+0.85,10.73,screen,0.096,0.437,0.748,black)
    block(point,east+0.85,10.49,screen,0.086,0.11,0.105,nickel)
    decal(point,east+0.904,10.73,screen,0.694,0.372,feed.material,-1)
    block(point,east+0.66,12.73,ahead,0.17,0.064,span*0.72,ivory,0,0,false,display)
  }
  function tribune(point,section){
    const center=section>=-4&&section<4,wing=section>4&&section<11,open=section>=12||section<-9
    const back=-wall-15.72
    block(point,back,3.8,0,0.38,8.94,bay,stone)
    const seat=-wall-3.19
    if(banner&&[-8,-4,-1,1,5,8,10,13].includes(section)){
      const width=2.26+.62*Math.cos(section*3.781),along=bay*.245*Math.sin(section*1.337)
      const rail={...point,grade:0},up=3.18+point.grade*along
      const front=-wall-2.854,tension=.62+.31*Math.abs(Math.cos(section*1.61))
      piece(banner,cloth.material,{...rail,terraceGroup:'monza-start-flags'},front,up-.605,along,width,1,tension,ivory,Math.PI/2)
      for(const sign of [-1,1])block(rail,front-.034,up,along+sign*width*.5,.128,.091,.067,black)
    }
    if([-12,-7,-2,2,7,14].includes(section)){
      const marker=center?0:wing?1:section<-9?4:section<0?2:3
      block(point,seat+0.35,1.56,0,0.16,1.13,5.47,slate)
      decal(point,seat+0.44,1.56,0,5.39,1.07,badges[marker],-1)
    }
    if(open){
      for(const height of [8.61,9.17])block(point,back,height,0,0.059,0.068,bay,ivory)
      for(let postIndex=-2;postIndex<2;postIndex++)block(point,back,8.71,postIndex*bay/4,0.062,1.09,0.062,nickel)
      if(section%3===0)flag(point,back,8.28,0,6.7)
      return
    }
    const ridge=center?17.2:wing?12.52:13.71,front=center?-wall+0.57:wing?-wall-2.51:-wall-1.6
    const roofBack=back-(center?5.9:1.58),span=front-roofBack
    const roofHeight=across=>ridge+0.094*(across-front)+0.004*(across-front)**2
    if(center){
      block(point,back-0.7,11.25,0,6.27,4.72,bay,0xb3c7cf,0,0,true,glass)
      for(const floor of [9.03,13.32])block(point,back+0.47,floor,0,10.72,0.49,bay+0.09,ivory,0,0,true)
      block(point,back+5.81,9.11,0,0.24,0.91,bay,0x203344)
      block(point,back+5.97,8.71,0,0.11,0.13,bay,rosso)
      block(point,back+5.52,8.613,0,.328,.063,bay,slate)
      block(point,back+5.52,8.712,0,.093,.157,bay,nickel)
      if(detail)for(const along of [-bay/2,0]){
        block(point,back+2.818,8.674,along,5.65,.209,.093,slate)
        block(point,back+2.818,8.548,along,5.65,.058,.228,nickel)
        block(point,back+5.717,8.655,along,.089,.32,.391,slate)
        for(const shift of [-.108,.108])block(point,back+5.777,8.552,along+shift,.047,.055,.055,ivory)
      }
      const boothWidth=bay/6
      if(detail){
        for(const height of [9.306,10.232,11.764,12.976])block(point,back+2.488,height,0,.119,.078,bay,nickel)
        for(let pane=-3;pane<3;pane++){
          const along=(pane+.5)*boothWidth
          block(point,back+2.514,11.879,along,.119,.146,boothWidth-.083,slate)
          block(point,back+2.587,11.865,along,.049,.077,boothWidth-.173,ivory)
        }
      }
      for(let pane=-3;pane<3;pane++){
        const along=pane*boothWidth
        block(point,back+2.56,11.19,along,0.18,4.04,0.083,slate)
        if(section===-4||section===3)continue
        commentaryDesk(point,back+2.53,along+boothWidth/2,boothWidth,(section+3)*6+pane+3)
      }
      for(const level of [9.91,10.37])block(point,back+5.6,level,0,0.081,0.079,bay,ivory)
      for(let postIndex=-2;postIndex<2;postIndex++)block(point,back+5.6,9.91,postIndex*bay/4,0.076,1.11,0.084,nickel)
      if(section===0||section===2){
        block(point,back+4.74,9.463,0,1.314,.376,1.452,slate)
        block(point,back+4.74,9.686,0,1.375,.07,1.511,nickel)
        camera(point,back+4.74,9.721,0,1)
      }
      else if(section===-4||section===3)decal(point,back+3.84,10.14,0,bay-1.51,1.68,crowd,-1,0x939da5)
      if(section===1||section===-3)decal(point,back+5.99,9.12,0,10.89,1.21,nameplate,-1)
    }
    const chord=span/5
    const panel=segment=>{
      const start=roofBack+segment*chord,low=roofHeight(start),rise=roofHeight(start+chord)-low
      return {start,low,rise,angle:Math.atan2(rise,chord)}
    }
    const panels=Array.from({length:5},(_,segment)=>panel(segment))
    const roofAt=across=>{
      const plate=panels[Math.min(4,Math.floor((across-roofBack)/chord))]
      return plate.low+(across-plate.start)*plate.rise/chord
    }
    for(let segment=0;segment<panels.length;segment++){
      const {start,low,rise,angle}=panels[segment],across=start+chord/2,level=low+rise/2
      block(point,across,level,0,Math.hypot(chord,rise)+.012,.21,bay,0xe0e1da,angle,0,true,roofMetal)
      block(point,across,level-.19,0,.12,.19,bay,slate)
      if(detail&&segment)block(point,start,low+.109,0,.137,.063,bay,slate,angle)
    }
    block(point,front,ridge-0.36,0,0.27,0.89,bay+0.07,center?0x294357:0xb6bebe)
    block(point,front+0.12,ridge-0.75,0,0.17,0.14,bay,center?rosso:slate)
    const valley=Math.max(roofBack,front-11.75),level=roofHeight(valley)
    block(point,valley,level-.314,0,.388,.128,bay,slate)
    block(point,front+.163,ridge+.047,0,.082,.092,bay+.041,ivory)
    if(detail){
      block(point,front-.327,ridge-.673,0,.528,.061,bay,nickel)
      block(point,front-.546,ridge-.559,0,.063,.198,bay,slate)
      for(const along of [-bay/2,0]){
        block(point,front-.311,ridge-.42,along,.078,.74,.092,slate,.664)
        block(point,front+.147,ridge-.402,along,.043,.528,.242,nickel)
        for(const rise of [-.571,-.228])block(point,front+.178,ridge+rise,along,.041,.055,.061,slate)
        block(point,valley,level-.412,along,.413,.084,.273,nickel)
        for(const shift of [-.178,.178])block(point,valley+shift,level-.231,along,.043,.307,.084,nickel)
      }
      if(center){
        for(const offset of [1.39,3.91]){
          const across=front-offset,up=roofHeight(across)-.35
          block(point,across,up,0,.118,.116,bay,slate)
          for(const along of [-bay*.25,bay*.25]){
            block(point,across,up-.117,along,.261,.126,1.71,black)
            block(point,across,up-.193,along,.196,.036,1.58,ivory)
          }
        }
      }
    }
    const lowerBack=roofHeight(roofBack)-1.19,lowerFront=ridge-.69
    const chordAt=across=>lowerBack+(lowerFront-lowerBack)*(across-roofBack)/span
    const joints=Array.from({length:13},(_,index)=>{
      const across=roofBack+index*span/12
      return {across,height:index%2?roofAt(across)-.085:chordAt(across)}
    })
    for(const along of [-bay/2,0]){
      const high=roofHeight(back),base=along===0?0.39:0.27
      block(point,back,high/2-0.48,along,base,high+1.02,base,ivory,0,0,true)
      beam(point,[back,high-5.1,along],[front-3.52,chordAt(front-3.52),along],0.29,nickel)
      beam(point,[roofBack,lowerBack,along],[front,lowerFront,along],0.19,slate)
      for(let index=1;index<joints.length;index++){
        const start=joints[index-1],end=joints[index]
        beam(point,[start.across,start.height,along],[end.across,end.height,along],.095,nickel)
      }
    }
    if(section%2===0){
      const apex=[back-1.6,ridge+6.1,0]
      beam(point,[back,6.83,0],apex,0.38,ivory)
      block(point,apex[0],apex[1],0,.522,.389,.517,slate)
      for(const shift of [-4.93,4.93]){
        for(const anchor of [front-1.27,roofBack+.38]){
          const {angle}=panels[Math.floor((anchor-roofBack)/chord)]
          const height=roofAt(anchor)+.1495/Math.cos(angle)
          const target=[anchor,height+.173,shift]
          beam(point,apex,target,.075,slate)
          block(point,anchor,height,shift,.47,.089,.394,slate,angle)
          block(point,anchor,height+.156,shift,.198,.263,.089,nickel)
          if(detail)for(const face of [-1,1])block(point,anchor,target[1],shift+face*.066,.091,.093,.052,slate)
        }
      }
    }
  }
  const accessibleSections=new Set()
  let accessPlate
  function accessibleMark(){
    if(accessPlate)return accessPlate
    const map=texture(256,256,context=>{
      context.fillStyle='#225188';context.fillRect(0,0,256,256)
      context.fillStyle=context.strokeStyle='#fcffff';context.lineWidth=15;context.lineCap='round';context.lineJoin='round'
      context.beginPath();context.arc(98,43,21,0,Math.PI*2);context.fill()
      context.beginPath();context.moveTo(102,78);context.lineTo(109,136);context.lineTo(164,136);context.lineTo(192,190);context.lineTo(213,181)
      context.moveTo(105,102);context.lineTo(155,102);context.stroke()
      context.beginPath();context.arc(99,166,55,.03,4.39);context.stroke()
    })
    release.push(map)
    accessPlate=new T.MeshLambertMaterial({map})
    return accessPlate
  }
  function viewingDeck(point,shift,back,highest,span){
    const near=back-2.963,rear=back-.28,mid=(near+rear)/2
    const center=.85,base=highest+.068,side=Math.sign(shift(near))
    block(point,shift(mid),highest-.086,center,rear-near,.308,span*2-1.7,stone,0,0,true)
    block(point,shift(near),highest-.81,center,.12,1.69,span*2-1.7,0x245397)
    decal(point,shift(near-.071),highest-.81,center,1.31,1.31,accessibleMark(),side)
    for(const rise of [.48,.94])block(point,shift(near),base+rise,center,.052,.052,span*2-1.7,ivory)
    for(let postIndex=0;postIndex<=6;postIndex++){
      const forward=1.72-span+postIndex*(span*2-1.76)/6
      block(point,shift(near),base+.47,forward,.06,.99,.06,nickel)
      block(point,shift(near+.22),base-.76,forward,.098,1.48,.092,slate)
    }
    for(const seat of [-2.73,.04,2.75]){
      const park=near+.94
      block(point,shift(park),base+.003,seat,1.4,.005,1.21,0x225188)
      for(const along of [-.57,.57])block(point,shift(park),base+.009,seat+along,1.39,.008,.054,ivory)
      if(seat<0){
        piece(lampPlane,accessibleMark(),point,shift(park),base+.016,seat,.82,.82,1,0xffffff,-side*Math.PI/2,0,-Math.PI/2)
        continue
      }
      block(point,shift(park),base+.51,seat,.46,.078,.48,black)
      block(point,shift(park+.23),base+.77,seat,.06,.53,.48,0x263546)
      for(const direction of [-1,1]){
        const along=seat+direction*.292
        piece(sidewall,rubber,point,shift(park+.08),base+.309,along,1,1,1,black,direction<0?Math.PI:0)
        piece(post,structure,point,shift(park+.08),base+.309,along,.075,.111,.075,nickel,0,0,Math.PI/2)
        for(let spoke=0;spoke<5;spoke++){
          const angle=Math.PI*spoke/5,across=.29*Math.cos(angle),rise=.29*Math.sin(angle)
          beam(point,[shift(park+.08-across),base+.309-rise,along],[shift(park+.08+across),base+.309+rise,along],.014,ivory)
        }
        const arm=seat+direction*.199
        piece(post,structure,point,shift(park-.32),base+.082,arm,.143,.051,.143,black,0,0,Math.PI/2)
        beam(point,[shift(park-.32),base+.08,arm],[shift(park+.21),base+1.12,arm],.04,nickel)
        block(point,shift(park+.29),base+1.12,arm,.18,.038,.038,black)
        block(point,shift(park-.34),base+.157,arm,.21,.033,.148,slate)
        beam(point,[shift(park+.132),base+.5,arm],[shift(park-.25),base+.5,arm],.14,slate)
        beam(point,[shift(park-.25),base+.5,arm],[shift(park-.31),base+.2,arm],.116,slate)
      }
      const shirt=seat>1?0xb23c35:0x8fb3c7
      piece(uniform,structure,point,shift(park+.04),base+.823,seat,.27,.55,.465,shirt)
      piece(head,structure,point,shift(park-.027),base+1.219,seat,.229,.29,.218,0xbc825b)
      piece(head,structure,point,shift(park-.021),base+1.321,seat,.255,.147,.237,ivory)
      for(const direction of [-1,1]){
        const shoulder=seat+direction*.208
        beam(point,[shift(park+.017),base+1.016,shoulder],[shift(park-.1),base+.725,shoulder],.103,shirt)
        beam(point,[shift(park-.1),base+.725,shoulder],[shift(park-.298),base+.662,seat+direction*.107],.082,0xbc825b)
      }
    }
    block(point,shift(rear+1.19),(base+.22)/2,center,2.42,base+5.32,2.52,slate,0,0,true)
    for(const direction of [-1,1])block(point,shift(rear-.041),base+1.093,center+direction*.335,.056,2.186,.653,nickel)
    block(point,shift(rear-.053),base+2.357,center,.076,.135,.924,ivory,0,0,false,display)
    decal(point,shift(rear-.036),base+1.59,center+.917,.412,.412,accessibleMark(),side)
    for(const height of [.94,1.11])piece(post,structure,point,shift(rear-.066),base+height,center+.898,.078,.059,.078,ivory,0,Math.PI/2)
  }
  function bleacherLanding(point,side,back,highest,span){
    const edge=offset=>side*(wall+back+offset),top=highest-.39,half=span/2
    const levels=Math.max(3,Math.ceil((top/3.7-1)/2)*2+1),risers=Math.ceil(top/(levels*.17)),run=Math.min(.292,(span-3.51)/risers)
    const flight=run*risers,landing=(span-flight)*.5
    block(point,edge(.73),top-.105,0,1.86,.21,span,stone,0,0,true)
    for(const end of [-1,1]){
      for(const sideEdge of [.07,3.12])block(point,edge(sideEdge),top*.5-.067,end*(half-.27),.177,top+.184,.17,slate)
      for(const level of [.43,1.08])block(point,edge(1.61),top+level,end*(half-.18),3.17,.063,.064,nickel)
    }
    for(let floor=0;floor<levels;floor++){
      const direction=floor%2?-1:1,up=floor*top/levels,rise=top/levels/risers
      const start=-direction*flight/2
      const landingWidth=floor<levels-1?3.27:1.78,midpoint=floor<levels-1?1.55:2.38
      block(point,edge(midpoint),up+top/levels-.112,-start+direction*landing*.5,landingWidth,.215,landing+.029,stone,0,0,true)
      for(const outside of [.08,3.11]){
        const foot=direction*(half-.27),joint=-start+direction*.17
        beam(point,[edge(outside),up+.19,foot],[edge(outside),up+top/levels-.16,joint],.114,nickel)
      }
      for(let tread=0;tread<risers;tread++){
        const along=start+direction*run*(tread+.5),height=up+rise*(tread+1)
        block(point,edge(2.38),height-.071,along,1.58,.142,run+.022,nickel)
        if(detail)block(point,edge(2.38),height+.008,along-direction*run*.39,1.47,.018,.061,0xe4ad43)
        if(tread%4===0)for(const edgeOffset of [1.64,3.12])block(point,edge(edgeOffset),height+.428,along,.057,1.14,.063,slate)
      }
      for(const edgeOffset of [1.64,3.12]){
        const across=edge(edgeOffset)
        for(const level of [-.157,.99])beam(point,[across,up+level,start],[across,up+top/levels+level,-start],level<0?.147:.073,slate)
      }
    }
    for(const height of [.52,1.13])block(point,edge(1.57),top+height,-landing*.5,.074,.068,span-landing,nickel)
    for(let postIndex=0;postIndex<=6;postIndex++)block(point,edge(1.57),top+.57,-half+(span-landing)*postIndex/6,.066,1.18,.069,slate)
    if(detail)person(point,edge(.83),top,.96,-side,0xd6af4b,1)
  }
  const terraceSpan=bay
  let support,raidillonSeat,raidillonTints
  function upperSeats(point,index,row,side,east,height,bay,gap,paint){
    if(!raidillonSeat){
      const profile=new T.Shape()
      profile.moveTo(-.242,.404)
      profile.lineTo(-.237,.461)
      profile.lineTo(.108,.463)
      profile.lineTo(.157,.513)
      profile.lineTo(.225,.906)
      profile.lineTo(.282,.914)
      profile.lineTo(.21,.432)
      profile.lineTo(.151,.398)
      profile.closePath()
      raidillonSeat=new T.ExtrudeGeometry(profile,{depth:.456,bevelEnabled:false})
      raidillonSeat.translate(0,0,-.228)
      raidillonSeat.name='raidillon-seat'
      raidillonSeat.userData.drawDistance=96
      raidillonTints=new Map()
      release.push(raidillonSeat)
    }
    const columns=gap?18:index===1||index===9&&row%4===0?22:21
    const pitch=(bay-gap-.317)/columns
    fans.ridgeAudience(point,east,height+.067,gap*.5,pitch*columns,side,columns,index,row)
    const trim={...point,closeTrim:true}
    for(let column=1;column<columns;column+=4){
      const forward=gap*.5+(column+.5-columns*.5)*pitch
      block(trim,east+side*.162,height+.193,forward,.091,.271,.084,slate)
      block(trim,east+side*.162,height+.095,forward,.228,.062,.165,nickel)
    }
    let tints=raidillonTints.get(paint)
    if(!tints){
      tints=Array.from({length:5},(_,i)=>new T.Color(paint).multiplyScalar(.88+.053*i))
      raidillonTints.set(paint,tints)
    }
    for(let column=0;column<columns;column++){
      const forward=gap*.5+(column+.5-columns*.5)*pitch
      const tint=tints[(row*7+column*3+index)%5]
      piece(raidillonSeat,structure,point,east,height,forward,side,1,side,tint)
    }
  }
  function mediaCamera(point,stage,shift,back,platform,side){
    const rise=platform+.554
    block(stage,shift(back+1.692),platform+.326,0,2.232,.456,2.208,slate,0,0,true)
    block(stage,shift(back+2.973),platform+.221,0,.332,.212,1.94,nickel)
    if(detail){
      block(stage,shift(back+2.768),rise+.007,0,.072,.014,2.186,0xe3aa3d)
      block(stage,shift(back+3.091),platform+.334,0,.072,.014,1.923,0xe3aa3d)
      person(point,shift(back+2.132),rise,0,-side,0x364942,3)
    }
    camera(point,shift(back+1.186),rise,0,-side)
  }
  function observationDesk(point,stage,shift,back,platform,side){
    const floor=platform+.1165
    const fixture=(depth,rise,along,width,height,span,tone)=>block(stage,shift(back+depth),floor+rise,along,width,height,span,tone)
    fixture(.842,1.031,.116,.631,.079,2.827,stone)
    for(const end of [-1,1]){
      const along=.116+end*1.315
      fixture(.842,.496,along,.529,.992,.074,slate)
      fixture(.842,.034,along,.592,.068,.159,nickel)
      fixture(.912,1.168,along-end*.167,.284,.195,.328,black)
      fixture(.912,1.246,along-end*.167,.298,.018,.34,nickel)
      fixture(.785,1.456,along-end*.263,.022,.397,.023,slate)
    }
    fixture(.609,.692,.116,.087,.512,2.597,slate)
    fixture(.554,.843,.116,.041,.078,2.592,ivory)
    fixture(2.867,.413,1.388,.673,.826,.893,black)
    for(const height of [.043,.638,.794])fixture(2.867,height,1.388,.692,.052,.915,nickel)
    for(const end of [-1,1])fixture(2.515,.631,1.388+end*.291,.052,.148,.081,ivory)
    person(point,shift(back+1.652),floor,-.521,-side,0xd2ac56,2)
    person(point,shift(back+1.775),floor,.663,-side,0x365377,0)
  }
  function mediaRails(point,shift,platform,inner,outer,half){
    const center=(inner+outer)*.5,width=outer-inner,entry=-half-.417,amber=0xe3aa3d
    for(const across of [inner,outer])for(const rise of [.65,1.22]){
      block(point,shift(across),platform+rise,0,.069,.067,half*2+.064,ivory)
    }
    for(const end of [-1,1]){
      const along=end*half
      for(const across of [inner,outer])block(point,shift(across),platform+.594,along,.069,1.264,.071,ivory)
      for(const rise of [.65,1.22]){
        if(!detail||end>0)block(point,shift(center),platform+rise,along,width+.065,.066,.059,ivory)
        else for(const flank of [-1,1])block(point,shift(center+flank*(width*.25+.096)),platform+rise,along,width*.5-.384,.066,.059,ivory)
      }
      beam(point,[shift(inner),platform-3.28,along],[shift(outer),platform-.15,along],.101,nickel)
      if(!detail)continue
      block(point,shift(center),platform-.186,along,width+.173,.161,.224,slate)
      const rail=shift(center+end*.384)
      piece(support,structure,point,rail,(platform-1.36)*.5,entry,.073,platform+3.86,.081,amber)
      block(point,rail,platform+.598,-half,.079,1.264,.071,ivory)
      for(const rise of [-.186,1.22])block(point,rail,platform+rise,-half-.209,.079,.069,.464,amber)
    }
    if(detail)for(let rung=0;rung*.305<platform+1.54;rung++){
      block(point,shift(center),platform+.087-rung*.305,entry,.787,.046,.089,rung?nickel:amber)
    }
  }
  function terraceSupport(){
    if(!support){
      support=new T.BoxGeometry()
      support.userData.terraceSupport=true
    }
  }
  function terrace(point,side,index,count,number,title,rows,bay=terraceSpan,cover=null){
    terraceSupport()
    const stepped=!point.ramp&&Math.abs(point.grade)*bay>0.19
    if(stepped)point=Object.assign(point.clone(),point,{grade:0})
    const shift=dist=>side*(wall+dist),back=2.97+rows*0.83,highest=2.12+rows*0.46
    const spa=track.id==='BE',suzuka=track.id==='JP',silverstone=track.id==='GB',lemans=track.id==='FR',imola=track.id==='IT2',austin=track.id==='US'
    const raidillon=spa&&number===3
    const covered=spa&&number!==2||silverstone||lemans&&number==='T9'||track.id==='HU'&&number===1||track.id==='BR'&&number==='M'||track.id==='US6'&&number==='E'
    const deck=austin&&(number===12||number===15)&&!accessibleSections.has(number)
    const access=(track.id==='US9'||track.id==='US5'&&number!=='I')&&index===count-1
    const aisle=deck||access||index%4===3&&track.id!=='US9',beamSpan=bay/2
    const railStart=2.407,railEnd=back-.281
    const handHeight=across=>3.12+(across-railStart)*(highest+1.02-3.12)/(railEnd-railStart)
    if(deck){
      accessibleSections.add(number)
      viewingDeck(point,shift,back,highest,beamSpan)
    }
    const exposed=wet&&!covered&&!['CN','BH','AE','QA','MY'].includes(track.id)
    const italianEnd=monza&&[6,8,18,21,23,24].includes(number)
    const exitStand=monza&&(number===18||number===23)
    const standSignLevel=11.62,standSignDepth=5.26
    const mediaDeck=exitStand&&(index===1||index===count-2)||monza&&number===10&&index===2
    const groupNumber=number===8?6:number===24?23:number
    const stage=italianEnd&&index===0||mediaDeck?{...point,grade:0,terraceGroup:`monza-terrace-${groupNumber}`}:null
    const floorPoint=mediaDeck?{...point,grade:0}:null
    const railing=monza?{...point,grade:0}:null
    if(railing){
      block(railing,shift(railStart),3.12,0,.078,.085,bay+.013,nickel)
      block(railing,shift(railStart),2.62,0,.058,.052,bay+.013,nickel)
      const posts=detail?6:3
      for(let index=0;index<posts;index++){
        const along=bay*((index+.5)/posts-.5)
        block(railing,shift(2.46),2.486,along,.093,1.334,.092,slate)
        if(detail)block(railing,shift(2.478),1.944,along,.151,.128,.189,nickel)
      }
    }
    if(italianEnd){
      const green=0x16483b,scarlet=0xb72a23,face=number===18?0x242f32:number===23?0x9e3028:green
      block(point,shift(2.559),.33,0,.253,3.317,bay+.02,green)
      for(const [band,tint] of [green,ivory,scarlet].entries())block(point,shift(2.411),1.754,.333*bay*(band-1),.066,.247,bay/3,tint)
      if(index===0){
        const along=.133-beamSpan
        for(let row=0;row<rows;row++){
          const across=2.91+row*.83,level=2.06+row*.46
          block(point,shift(across),level*.5-1.563,along,.836,level+3.126,.162,row%2?0x414a4c:0x475255)
          if(detail)block(point,shift(across-.354),level*.5-1.563,along-.108,.065,level+3.126,.088,nickel)
        }
        const middle=standSignDepth,height=standSignLevel
        for(const end of [-1,1]){
          const depth=shift(middle+end*3.29)
          piece(support,structure,stage,depth,(height-1.738)*.5,along-.167,.217,height+3.482,.237,nickel)
          for(const level of [1.65,3.04,height-1.46])block(stage,depth,level,along-.167,.356,.207,.372,slate)
          beam(stage,[depth,height-3.43,along-.167],[shift(middle+end*.945),height-.956,along-.167],.139,nickel)
        }
        block(stage,shift(middle),height,along-.463,8.529,2.141,.263,face)
        for(const lift of [-1.04,1.04])block(stage,shift(middle),height+lift,along-.613,8.594,.083,.075,ivory)
        for(const lift of [-.852,.852])block(stage,shift(middle),height+lift,along-.267,8.357,.152,.161,slate)
        if(detail)for(const end of [-1,1])for(const lift of [-.79,.79]){
          block(stage,shift(middle+4.07*end),height+lift,along-.619,.089,.094,.077,nickel)
        }
      }
      if(exitStand){
        const edge=shift(back+.31),shade=number===18?0x2e5e49:0xa7342f
        block(point,edge,highest+.461,0,.161,1.127,bay+.014,shade)
        block(point,edge-side*.098,highest+.941,0,.066,.117,bay,ivory)
        if(mediaDeck){
          const platform=highest+(index===1?1.92:1.14),outer=back+3.55
          block(stage,shift(back+1.917),platform,0,3.764,.233,4.418,slate,0,0,true)
          mediaRails(stage,shift,platform,back+.27,outer,2.071)
          for(const end of [-1,1]){
            const along=end*2.071
            for(const depth of [back+.27,outer]){
              piece(support,structure,stage,shift(depth),(platform-2.61)*.5,along,.183,platform+2.61,.185,nickel)
            }
            if(detail)beam(stage,[shift(outer),platform-.31,along],[shift(outer),1.75,-along],.087,nickel)
          }
          if(index===1){
            mediaCamera(floorPoint,stage,shift,back,platform,side)
          }else{
            for(const [serial,tint] of [green,ivory,scarlet].entries())block(stage,shift(back+1.91),platform+2.994,(serial-1)*1.598,4.054,.168,1.598,tint,0,0,true,roofMetal)
            for(const along of [-2.071,2.071])for(const depth of [back+.27,outer])block(stage,shift(depth),platform+1.483,along,.114,2.856,.094,nickel)
            if(detail)observationDesk(floorPoint,stage,shift,back,platform,side)
          }
        }
      }
    }
    if(mediaDeck&&number===10){
      const platform=highest+2.42
      block(stage,shift(back+1.91),platform,0,3.652,.236,4.786,slate,0,0,true)
      mediaRails(stage,shift,platform,back+.24,back+3.58,2.27)
      for(const end of [-1,1]){
        const along=2.27*end
        for(const row of [.24,3.58]){
          const edge=shift(back+row)
          piece(support,structure,stage,edge,(platform-3.85)*.5,along,.157,platform+3.85,.156,nickel)
          if(detail)beam(stage,[edge,1.31,along],[edge,platform-.27,-along],.089,nickel)
        }
      }
      mediaCamera(floorPoint,stage,shift,back,platform,side)
    }
    if(track.id==='US5'){
      const depth=back+(access?3.72:1.18)
      block(point,shift(depth*.5+.74),-2.39,0,depth-1.48,4.62,bay+.026,stone)
      if(access)bleacherLanding(point,side,back,highest,bay)
      block(point,shift(1.59),-.139,0,.23,.36,bay+.04,nickel)
      block(point,shift(1.98),-.061,0,.37,.059,bay,slate)
      block(point,shift(depth-.35),.015,0,.26,.23,bay+.04,stone)
      for(const post of [-beamSpan,0]){
        for(const row of [2.74,back]){
          block(point,shift(row),.11,post,.77,.42,.76,stone)
          block(point,shift(row),.339,post,.57,.073,.57,slate)
          if(detail)for(const sideBolt of [-.215,.215])for(const depthBolt of [-.215,.215])block(point,shift(row+sideBolt),.405,post+depthBolt,.057,.074,.057,nickel)
        }
        if(detail)for(let bar=0;bar<16;bar++)block(point,shift(1.98),-.024,post+bar*bay/32,.35,.036,.051,nickel)
      }
    }
    if(track.id==='US9'){
      const rear=back+(access?3.73:2.49),span=rear-1.68
      block(point,shift(1.68+span/2),-3.13,0,span,6.14,bay+.04,stone,0,0,true)
      block(point,shift(1.75),.046,0,.19,.22,bay+.046,nickel)
      block(point,shift(rear-.18),.21,0,.25,.59,bay+.04,stone)
      for(const height of [.91,1.48])block(point,shift(rear-.17),height,0,.067,.066,bay+.048,nickel)
      for(let rail=0;rail<6;rail++)block(point,shift(rear-.17),.96,(rail/6-.5)*bay,.062,1.08,.057,slate)
      if(access)bleacherLanding(point,side,back,highest,bay)
      if(detail)for(const shiftAlong of [-bay*.5,0]){
        for(const across of [2.74,back]){
          block(point,shift(across),.084,shiftAlong,.64,.28,.64,stone)
          block(point,shift(across),.227,shiftAlong,.43,.051,.43,slate)
        }
      }
    }
    let seat=index%2?0x4474aa:0x223f65
    if(monza)seat=(number+index)%3!==0?0xa3372b:0x5b6977
    if(spa)seat=index%3===0?0x4f5458:0x808994
    if(suzuka)seat=index%3===1?0x93b9bd:0x498897
    if(silverstone)seat=index%3===0?0x1b355d:0x6a8298
    if(lemans)seat=index%3===0?0x202a3a:0x71818e
    if(imola)seat=index%3===0?0x1262a0:0xd5d9dc
    if(austin)seat=index%3===0?0x314c73:0x9b2c35
    if(track.id==='NL')seat=index%3===0?0xf48823:0x52616d
    if(track.id==='BR')seat=index%3===0?0xb2ae41:0x2d7766
    if(track.id==='SA')seat=index%3===0?0x33757a:0x20455c
    if(track.id==='MY')seat=[0x247779,0x214368,0xe1cb52,0xaf4554,0x608478][Math.floor(index/2)%5]
    if(track.id==='MC')seat=index%3===0?0xb3263a:0xe7ddcf
    if(track.id==='BR2')seat=[0x22735b,0xd8b63a,0x38639a][Math.floor(index/5)%3]
    if(track.id==='AR')seat=({'4':0x31619b,'7':0xa63729,'15':0x355283,'16':0xbf9b44,P:index%5===2?0xebeee9:0x73a7cf})[number]??0x7ea5cb
    if(track.id==='ES')seat=index%3===0?0xd49225:0xaf372d
    if(track.id==='ES2')seat=Math.floor(index/3)%3===1?0xe3a932:0x922b39
    if(track.id==='RU')seat=[0x2572aa,0xd3d7db,0x9a3335][Math.floor(index/4)%3]
    if(track.id==='FR2')seat=[0x294880,0x295686,0xab313c][Math.floor(index/3)%3]
    if(track.id==='PT2')seat=index%3===0?0xbd473e:0x254780
    if(track.id==='US2')seat=index%4===0?0xe36a94:0x217980
    if(track.id==='US3')seat=index%4===0?0xbc376e:0x222c4c
    if(track.id==='AZ')seat=index%3===0?0x198aae:0x2a4c6e
    if(track.id==='MX')seat=[0x177456,0xddd9cc,0xa53847][Math.floor(index/3)%3]
    if(track.id==='AE'){
      seat=[0x29828a,0x367c95,0xc6d8d6,0x1b5664][Math.floor(index/2)%4]
      canopy(point,index,track.id,side,highest+3.31,.42)
      block(point,shift(back+.13),highest*.5-.85,0,.52,highest+1.63,bay+.03,stone,0,0,true)
      block(point,shift(2.39),1.52,0,.34,.92,bay+.046,seat)
      block(point,shift(2.18),1.34,0,.084,.137,bay+.052,ivory)
      for(const along of [-beamSpan+.13,0]){
        const post=shift(17.11)
        beam(point,[post,highest+4.47,along],[shift(6.14),highest+4.01,along],.19,nickel)
        beam(point,[post,highest+3.96,along],[shift(back+.17),highest+.11,along],.18,slate)
        for(const edge of [3.34,6.78,10.22]){
          block(point,shift(edge),highest+3.89,along,.37,.31,1.61,slate)
          block(point,shift(edge),highest+3.72,along,.33,.078,1.44,ivory,0,0,false,display)
        }
      }
    }
    if(track.id==='PT')seat=index%3===0?0xa64739:0x21608b
    if(track.id==='TR')seat=index%3===0?0xd6d7d3:0xb1393b
    if(track.id==='ZA')seat=index%4===0?0xe3b433:0x236646
    if(track.id==='HU')seat=index%3===0?0xad3030:0xc7c5be
    if(track.id==='CA')seat=index%3===0?0xbd2537:0x9bafb9
    if(track.id==='AU')seat=index%4===0?0xa8b9ad:0x28675d
    if(track.id==='SG')seat=index%4===0?0x9a4565:0x333b6d
    if(track.id==='QA')seat=index%3===0?0xe9e0cf:0x78273f
    if(track.id==='US6')seat=index%3===0?0xb7b5ab:0x87929c
    if(track.id==='US5')seat=index%3===0?0x507ba1:0x99a7ae
    if(track.id==='US9')seat=index%3===0?0x7a838a:0xadb5b8
    if(track.id==='DE')seat=index%3===0?0x952333:0x596678
    if(track.id==='DE3')seat=[0x38639b,0x459d85,0xd5b74b,0xbf4a34][Math.floor(index/3)%4]
    if(track.id==='IT3')seat=index%3===0?0xaa2922:0xdc5b24
    if(track.id==='BH'){
      seat=index%3===0?0xa51e30:0x7e929f
      if(title==='OASIS'&&index>=4&&index<10)sakhirSuites(point,index,side,highest+2.15)
      else canopy(point,index,track.id,side,highest+4.26)
    }
    const inclinedLength=Math.hypot(back-2.61,highest-2.01)
    block(point,shift((back+2.61)/2),highest/2+0.556,0,inclinedLength,0.17,bay,0x536373,side*Math.atan2(highest-2.01,back-2.61),0,true)
    for(const forward of [-beamSpan,0]){
      beam(point,[shift(2.61),1.49,forward],[shift(back),highest-0.52,forward],0.315,slate)
      for(let leg=0;leg<=3;leg++){
        const ratio=leg/3,across=shift(2.74+ratio*(back-2.74)),rise=1.64+ratio*(highest-2.16)
        piece(support,structure,point,across,(rise-2.61)/2,forward,.26,rise+2.61,.26,nickel)
        if(leg===0)continue
        const previous=shift(2.74+(ratio-1/3)*(back-2.74))
        beam(point,[previous,-0.46,forward],[across,rise-0.23,forward],0.083,stone)
        beam(point,[previous,rise-highest/3,forward],[across,-0.64,forward],0.083,stone)
      }
      beam(point,[shift(back),highest-0.59,forward],[shift(back),-2.51,forward+beamSpan],0.124,slate)
    }
    for(let row=0;row<rows;row++){
      const east=shift(2.91+row*0.83),height=2.12+row*0.46
      const landing=deck&&row>=rows-3,span=landing?1.7:bay
      block(point,east,height,(span-bay)/2,0.839,0.136,span,stone)
      const central=aisle?1.65:0
      const gap=monza||spa?central:0
      block(point,east+side*0.36,height+0.23,(span-bay+gap)/2,0.091,0.46,span-gap,seat)
      if(raidillon&&detail&&row>0){
        block(point,east+side*.201,height+.366,gap*.5,.246,.096,bay-gap-.25,slate)
        upperSeats(point,index,row,side,east,height,bay,gap,seat)
      }
      if(aisle){
        const lane=.85-beamSpan
        block(point,east+side*.177,height+.181,lane,.398,.231,1.43,0xb3b2ab)
        for(const step of [0,1])block(point,east+side*(step*.394-.371),height+.076+step*.23,lane,.067,.014,1.42,0xf4c352)
        if(spa&&detail){
          for(const step of [0,1])block(point,east+side*(step*.394-.281),height+.074+step*.23,lane,.049,.013,1.407,black)
          block(point,east+side*.393,height+.377,lane,.053,.203,1.434,0xa5a9a7)
        }
        if(row%3===0||row===rows-1)for(const edge of [.143,1.57]){
          const lane=edge-beamSpan
          if(railing){
            const base=height+.046,top=handHeight(2.91+row*.83)-point.grade*lane
            block(point,east,(base+top)/2,lane,.059,top-base,.057,nickel)
          }else block(point,east,height+.638,lane,.059,1.14,.057,nickel)
        }
      }
      if(landing)continue
      if(row===0)fans.place(point,east,height+0.062,bay-central-0.38,side,central/2,exposed)
      else if(descentRows&&(number===1||number===2)){
        descentRows(point,east,height+.068,side,bay,central,number===2&&index===count-1,exposed,crowdVariation())
      }else if(detail&&(suzuka||silverstone)){
        fans.terraceAudience(point,east,height+.068,central/2,bay-central-.48,side,row,exposed,crowdVariation())
      }else if(!raidillon||!detail)decal(point,east,height+0.784,central/2,bay-central-0.48,1.54,exposed?rainy:crowd,side,new T.Color().setScalar(0.87+row*0.014))
    }
    if(aisle)for(const edge of [.143,1.57]){
      const lane=edge-beamSpan
      if(railing)beam(railing,[shift(railStart),3.12,lane],[shift(railEnd),highest+1.02,lane],.066,ivory)
      else beam(point,[shift(2.73),3.18,lane],[shift(back-.38),highest+1.012,lane],.066,ivory)
    }
      if(track.id==='US5'||track.id==='US6'||track.id==='US4'||track.id==='US8'||track.id==='US9'){
        const blue=track.id==='US5'?0x346b9a:0x374965
        block(point,shift(2.43),1.74,0,.23,.612,bay+.04,blue)
        block(point,shift(2.29),1.94,0,.076,.051,bay,ivory)
        for(let row=1;row<rows;row++){
          const across=shift(2.91+row*.83),rise=2.12+row*.46
          const span=aisle?bay-1.63:bay,along=(bay-span)/2
          if(bleacher)piece(bleacher.geometry,bleacher.metal,point,across,rise+.392,along,.348,.086,span,nickel)
          else block(point,across,rise+.392,along,.348,.086,span,nickel)
          if(detail)for(const offset of [-.37,.37])block(point,across,rise+.195,along+span*offset,.112,.392,.099,slate)
        }
        if(!covered&&!access&&index%6===2&&(track.id!=='US8'||number==='B')){
          const height=highest+1.42
          block(point,shift(back+1.97),height,0,4.72,.253,5.98,blue,0,0,true)
          for(const end of [-1,1]){
            const along=end*2.81
            block(point,shift(back+3.72),height/2-.81,along,.212,height+1.68,.228,slate)
            beam(point,[shift(back+3.72),height-3.12,along],[shift(back-.18),height-.11,along],.18,nickel)
            for(const post of [0,1.96,3.92])block(point,shift(back+post),height+.67,along,.073,1.23,.071,ivory)
          }
          for(const rail of [.68,1.24])for(const edge of [0,3.92])block(point,shift(back+edge),height+rail,0,.068,.064,5.69,ivory)
          camera(point,shift(back+1.13),height+.129,0,-side)
          if(detail)person(point,shift(back+1.98),height+.13,.41,-side,blue,1)
        }
      }
    if(track.id==='AR'||track.id==='BR2'){
      const paint=track.id==='AR'?0x73a7cf:0xe3c344
      block(point,shift(back+.17),highest-.42,0,.53,1.1,bay+.11,stone)
      block(point,shift(back+.21),highest+.044,0,.62,.18,bay+.082,seat)
      block(point,shift(2.48),.94,0,.54,2.18,bay+.047,stone)
      block(point,shift(2.21),1.64,0,.086,.29,bay+.036,paint)
      if(number==='P'&&track.id==='AR'){
        for(let tier=0;tier<2;tier++){
          const front=back-2.06+tier*6.57,up=highest+3.72+tier*5.22
          for(let row=0;row<9;row++){
            const east=shift(front+row*.811),level=up+row*.48,span=aisle?bay-1.65:bay,along=(bay-span)/2
            block(point,east,level,0,.84,.49,bay+.061,row===0?seat:stone)
            decal(point,east,level+.994,along,span-.45,1.51,wet?rainy:crowd,side)
            if(aisle)block(point,east+side*.19,level+.362,.85-beamSpan,.418,.238,1.44,ivory)
          }
          block(point,shift(front-.39),up-.38,0,.41,1.17,bay+.05,seat)
          block(point,shift(front-.62),up-.63,0,.07,.17,bay+.045,ivory)
          for(const shiftUp of [.78,1.39])block(point,shift(front-.49),up+shiftUp,0,.066,.073,bay,ivory)
          for(let rail=-3;rail<3;rail++)block(point,shift(front-.49),up+.78,rail*bay/6,.061,1.27,.063,nickel)
          for(const along of [-beamSpan,0]){
            const post=shift(front+5.64)
            block(point,post,up/2+.81,along,.45,up+5.27,.46,stone,0,0,true)
            beam(point,[post,up-1.98,along],[shift(front-.23),up-.64,along],.34,stone)
            beam(point,[shift(front-.37),up-.56,along],[shift(front+6.77),up+3.68,along],.57,stone)
          }
          if(tier===1&&index%4===2)flag(point,shift(front+6.63),up+4.06,0,4.92)
        }
      }else if(index%4===2){
        for(const end of [-1,1])block(point,shift(back+.26),highest+1.31,end*bay*.421,.073,2.67,.074,nickel)
        block(point,shift(back+.26),highest+2.06,0,.081,1.18,bay*.84,seat)
        for(const end of [-1,1])block(point,shift(back+.21),highest+2.06+end*.41,0,.035,.15,bay*.83,paint)
      }
    }
    if(railing){
      block(railing,shift(back-.047),highest-.465,0,.869,.136,bay,stone)
      block(railing,shift(back+.327),highest-.288,0,.122,.209,bay,slate)
      if(index%4===1){
        const along=.284-beamSpan
        block(railing,shift(back-.28),highest-.33,along,.361,.134,.424,slate)
        piece(post,structure,railing,shift(back-.28),highest-.057,along,.163,.431,.163,nickel)
        if(detail)for(const cross of [-.137,.137])for(const end of [-.16,.16]){
          block(railing,shift(back-.28+cross),highest-.236,along+end,.047,.059,.046,nickel)
        }
      }
    }
    for(const height of [0,0.52,1.02]){
      if(!railing)block(point,shift(2.37),height+2.1,0,0.061,0.059,bay,ivory)
      if(deck){
        for(const end of [-1,1]){
          const span=beamSpan-.96-end*.85
          block(point,shift(back-.281),height+highest,end*(beamSpan-span/2),.053,.071,span,ivory)
        }
      }else block(railing??point,shift(back-0.281),height+highest,0,0.053,0.071,bay,ivory)
    }
    for(let upright=-2;upright<2;upright++){
      if(railing)block(railing,shift(back-.281),highest+.343,upright*bay/4,.067,1.497,.054,ivory)
      else{
        block(point,shift(2.37),2.61,upright*bay/4,0.064,1.17,0.064,ivory)
        if(!deck||upright!==0)block(point,shift(back-0.281),highest+0.51,upright*bay/4,0.067,1.21,0.054,ivory)
      }
    }
    for(const end of [-1,1]){
      if(!stepped&&index!==(end===-1?0:count-1))continue
      const along=end*(beamSpan-0.062)
      if(railing){
        for(const rise of [0,.5])beam(railing,[shift(railStart),3.12-rise,along],[shift(railEnd),highest+1.02-rise,along],.071,nickel)
        const span=railEnd-railStart,drop=highest-2.1,length=Math.hypot(span,drop),pitch=side*Math.atan2(drop,span)
        const center=shift((railStart+railEnd)*.5),level=handHeight((railStart+railEnd)*.5)
        const facing=along-end*.053,trim=exitStand?number===18?0x2b5348:0x922c2a:slate
        block(railing,center,level-.787,facing,length,.298,.054,trim,pitch)
        if(detail){
          block(railing,center,level-.915,facing,length,.051,.061,nickel,pitch)
          for(const flank of [-1,1]){
            const across=(railStart+railEnd)*.5+flank*(span*.5-.124)
            block(railing,shift(across),handHeight(across)-.513,along,.068,1.035,.063,ivory)
          }
        }
        for(let row=0;row<rows;row+=2){
          const across=2.71+row*.83,base=2.166+.46*row,top=handHeight(across)-point.grade*along
          block(point,shift(across),(base+top)/2,along,.068,top-base,.063,ivory)
          if(detail)block(railing,shift(across),handHeight(across)-.787,along,.102,.109,.217,nickel,pitch)
        }
      }else{
        for(const rise of [0.54,1.04])beam(point,[shift(2.37),rise+2.14,along],[shift(back-0.28),rise+highest,along],0.071,nickel)
        for(let row=0;row<rows;row+=2)block(point,shift(2.71+row*0.83),2.77+0.46*row,along,0.068,1.23,0.063,ivory)
      }
      if(stepped){
        block(point,shift((back+2.61)/2),highest/2+0.16,along,inclinedLength,1.32,0.093,slate,side*Math.atan2(highest-2.01,back-2.61))
        for(const offset of [2.74,back]){
          const top=offset===back?highest-0.52:1.64
          block(point,shift(offset),(top-2.61)/2,along,0.19,top+2.61,0.12,slate)
        }
      }
    }
    if(raidillon){
      const front=1.49,rear=back+1.31,span=rear-front,roof=highest+4.34
      const slope=1.72/span,level=distance=>roof+(rear-distance)*slope
      const charcoal=0x333f45,trim=0x969f9e
      block(point,shift(2.48),-2.38,0,.319,8.67,bay+.012,stone)
      block(point,shift(2.29),1.632,0,.083,.247,bay,charcoal)
      block(point,shift(rear),highest*.5-1.67,0,.473,highest+11.54,bay+.043,charcoal,0,0,true)
      block(point,shift((rear+front)/2),roof+.86,0,Math.hypot(span,1.72)+.18,.321,bay+.017,trim,-side*Math.atan(slope),0,true,roofMetal)
      block(point,shift(front),level(front)-.439,0,.394,1.171,bay,charcoal)
      block(point,shift(front-.218),level(front)+.098,0,.092,.167,bay,ivory)
      block(point,shift(rear+.23),roof-.293,0,.396,.278,bay,slate)
      if(detail){
        const trimPoint={...point,closeTrim:true}
        for(let panel=0;panel<4;panel++){
          const along=(panel+.5)*bay/4-beamSpan
          block(point,shift(2.314),-2.327,along,.041,7.428,bay/4-.046,panel%2?0x898b8c:0x828689)
          block(point,shift(2.293),-2.326,along-bay/8,.052,7.427,.036,charcoal)
          for(const end of [-1,1])for(const height of [.951,-1.21,-3.27,-5.44]){
            block(trimPoint,shift(2.275),height,along+end*(bay/8-.177),.051,.079,.078,trim)
          }
        }
        for(const height of [.297,-1.893,-4.126])block(point,shift(2.273),height,0,.064,.053,bay-.013,charcoal)
        for(const offset of [1.34,4.81,8.33,11.83,15.31]){
          block(point,shift(front+offset),level(front+offset)-.239,0,.112,.166,bay-.017,slate)
        }
      }
      for(const along of [-beamSpan+.18,0]){
        beam(point,[shift(front),level(front)-.89,along],[shift(rear),roof-2.17,along],.276,charcoal)
        for(let rib=0;rib<10;rib++){
          const start=front+span*rib/10,end=start+span/10
          const bottom=distance=>level(distance)-.89-1.28*(distance-front)/span
          beam(point,[shift(start),rib%2?bottom(start):level(start)-.157,along],[shift(end),rib%2?level(end)-.157:bottom(end),along],.135,trim)
        }
        if(detail){
          block(point,shift(front+.58),level(front)-.82,along+bay*.25,.331,.183,3.72,slate)
          block(point,shift(front+.58),level(front)-.933,along+bay*.25,.254,.049,3.47,ivory,0,0,false,display)
          for(const end of [-1,1]){
            const depth=along+bay*.25+end*1.507
            block(point,shift(front+.58),level(front)-.482,depth,.052,.533,.041,trim)
            for(const drop of [.241,.71])block(point,shift(front+.58),level(front)-drop,depth,.204,.079,.118,nickel)
          }
        }
      }
      if(index===0||index===count-1){
        const end=index?1:-1,along=end*(beamSpan-.11)
        block(point,shift((rear+front)/2),roof+.341,along,Math.hypot(span,1.72),1.38,.211,charcoal,-side*Math.atan(slope))
        for(const [order,shade] of [black,0xe4be36,rosso].entries()){
          const across=front+span*(order+.5)/3
          block(point,shift(across),level(across)-.74,along+end*.125,Math.hypot(span,1.72)/3,.247,.047,shade,-side*Math.atan(slope))
        }
        for(let row=0;row<rows;row++){
          const across=2.91+row*.83,top=2.08+row*.46
          block(point,shift(across),(top-6.49)*.5,along,.831,top+6.49,.168,row%2?slate:charcoal)
          if(detail)block(point,shift(across-.33),(top-6.49)*.5,along+end*.113,.066,top+6.49,.063,trim)
        }
      }
    }else if(covered){
      const rear=back+0.52,front=1.89,span=rear-front,roof=highest+3.96
      const end=roof+1.42,canopy=cover??point,length=cover?.span??bay
      const backing=spa?roof-.14:highest+2.235
      block(canopy,shift(rear),(backing-2.675)/2,0,0.42,backing+2.675,length+0.08,slate,0,0,true)
      block(canopy,shift((rear+front)/2),roof+0.71,0,Math.hypot(span,1.42)+0.66,0.29,length+0.09,0xb4bebb,-side*Math.atan2(1.42,span),0,true,roofMetal)
      for(const along of [-length/2+0.14,0]){
        const peak=[shift(rear),roof-0.18,along]
        beam(canopy,[shift(rear),-2.52,along],peak,0.32,nickel)
        beam(canopy,peak,[shift(front),end-0.16,along],0.25,slate)
        beam(canopy,[shift(rear),highest+1.55,along],[shift(front+1.47),end-0.32,along],0.19,slate)
        for(let brace=1;brace<5;brace++){
          const ratio=brace/5,across=shift(rear-(span-1.47)*ratio)
          beam(canopy,[across,highest+1.55+ratio*3.51,along],[across,roof-0.18+ratio*1.31,along],0.113,nickel)
        }
      }
      block(canopy,shift(front),end-0.27,0,0.28,0.84,length+0.16,slate)
      block(canopy,shift(front-0.16),end-0.54,0,0.055,0.147,length+0.11,rosso)
      for(let lamp=-1;lamp<=1;lamp++){
        const center=lamp*length/3
        block(canopy,shift(front+0.73),end-0.58,center,0.45,0.15,2.81,ivory,0,0,false,display)
        if(spa&&detail){
          block(canopy,shift(front+.73),end-.472,center,.479,.097,2.963,slate)
          for(const edge of [-1,1]){
            const along=center+edge*1.147
            block(canopy,shift(front+.73),end-.314,along,.058,.278,.057,nickel)
            block(canopy,shift(front+.73),end-.214,along,.217,.087,.167,slate)
          }
        }
      }
    }
    if(index%4===0){
      const panelKey=number||title
      if(!terraces.has(panelKey)&&monza&&(number===18||monzaSections[number])){
        terraces.set(panelKey,sectionAtlas(number,title,Math.ceil(count/4),cloth,release))
      }
      if(!terraces.has(panelKey)){
        const label=monza?String(panelKey).padStart(2,'0'):typeof number==='string'?number:track.id==='AT'?'T'+number:''
        const subtitle=({
          IT:'A U T O D R O M O    /    M O N Z A',BE:'S P A   /   F R A N C O R C H A M P S',JP:'S U Z U K A    /    J A P A N',
          GB:'S I L V E R S T O N E    /    G B',FR:'L E   M A N S    /    S A R T H E',IT2:'I M O L A    /    E M I L I A - R O M A G N A',
          CA:'G I L L E S   V I L L E N E U V E    /    M O N T R É A L',
          AU:'A L B E R T   P A R K    /    M E L B O U R N E',SG:'M A R I N A   B A Y    /    S I N G A P O R E',
          QA:'L U S A I L    /    Q A T A R',US6:'I N D I A N A P O L I S    /    U S A',
          US8:'M A R T I N S V I L L E    /    V I R G I N I A',
          US9:'L A G U N A    S E C A    /    M O N T E R E Y',
          US5:'W A T K I N S    G L E N    /    N E W    Y O R K',DE:'N Ü R B U R G R I N G    /    E I F E L',
          ES2:'M A D R I D    /    E S P A Ñ A',
          RU:'С О Ч И    /    О Л И М П И Й С К И Й    П А Р К',
          FR2:'P A U L    R I C A R D    /    L E    C A S T E L L E T',
          FR3:'M A G N Y - C O U R S    /    N E V E R S',
          PT2:'E S T O R I L    /    P O R T U G A L',PT:'P O R T I M Ã O    /    A L G A R V E',
          US2:'M I A M I    G A R D E N S    /    F L O R I D A',US4:'I N D I A N A P O L I S    /    U S A',
          US3:'L A S    V E G A S    /    N E V A D A',AZ:'B A K I    /    A Z Ə R B A Y C A N',
          MX:'H E R M A N O S    R O D R Í G U E Z    /    M É X I C O',
          AE:'Y A S    M A R I N A    /    A B U    D H A B I',
          TR:'İ S T A N B U L    /    T Ü R K İ Y E',ZA:'K Y A L A M I    /    S O U T H    A F R I C A',
          MY:'S E P A N G    /    M A L A Y S I A',SA:'J E D D A H    /    C O R N I C H E',
          MC:'P R I N C I P A U T É    /    M O N A C O',
          DE3:'H O C K E N H E I M R I N G    /    G E R M A N Y',
          IT3:'M U G E L L O    /    T O S C A N A',
          BH:'S A K H I R    /    B A H R A I N',
          AR:'A U T Ó D R O M O    /    B U E N O S   A I R E S',
          BR2:'J A C A R E P A G U Á    /    R I O   D E   J A N E I R O',
          US:'C O T A    /    T E X A S',AT:'S T E I E R M A R K    /    A U S T R I A',NL:'Z A N D V O O R T    /    N E D E R L A N D',
          ES:'B A R C E L O N A    /    C A T A L U N Y A',BR:'I N T E R L A G O S    /    S Ã O   P A U L O',HU:'H U N G A R O R I N G    /    M O G Y O R Ó D'
        })[track.id]??track.name
        terraces.set(panelKey,board(label?label+'   '+title:title,subtitle))
      }
      const panelWidth=Math.min(9.44,bay-.21)
      block(railing??point,shift(monza?2.33:2.28),2.51,0,monza?.214:.127,1.11,panelWidth,slate)
      decal(point,shift(2.19),2.51,0,panelWidth-.08,1.04,terraces.get(panelKey),side)
      if(italianEnd&&index===0)piece(lampPlane,terraces.get(panelKey),stage,shift(standSignDepth),standSignLevel,-beamSpan-.486,7.97,1.94,1,ivory)
      if(spa&&number===3)decal(point,shift(1.276),highest+5.572,0,panelWidth-.08,.899,terraces.get(panelKey),side)
    }else{
      const width=index%3===0?5.47:3.69
      if(monza){
        if(banner){
          const tension=.65+.35*Math.abs(Math.sin(number*1.618+index*2.38))
          piece(banner,cloth.material,railing,shift(2.295),2.515,0,width,1,tension,ivory,-side*Math.PI/2)
        }else{
          for(const [part,tint] of [0x008553,ivory,rosso].entries())block(railing,shift(2.295),2.515,(part-1)*width/3,.075,1.21,width/3,tint)
        }
        for(const end of [-1,1])block(railing,shift(2.334),3.12,end*width*.5,.128,.091,.067,black)
      }else if(imola||spa||lemans||track.id==='IT3'){
        const stripes=spa?[black,0xfcca27,rosso]:[lemans?0x203c82:0x008553,ivory,rosso]
        for(const [part,shade] of stripes.entries())block(point,shift(2.29),2.39,(part-1)*width/3,0.075,1.21,width/3,shade)
      }else if(suzuka){
        block(point,shift(2.29),2.39,0,0.075,1.21,1.815,ivory)
        piece(fan,structure,point,shift(2.238),2.39,0,0.727,0.727,1,rosso,-side*Math.PI/2)
      }else if(track.id==='AT'){
        for(const [part,shade] of [rosso,ivory,rosso].entries())block(point,shift(2.29),2.39+(part-1)*0.404,0,0.075,0.404,width,shade)
      }else{
        decal(point,shift(2.29),2.39,0,2.88*1.21/cloth.height,1.21,cloth.material,side)
      }
    }
    if(index%4===1)flag(railing??point,shift(back-0.28),highest+(covered?4.09:0),(railing?.284:0)-beamSpan,5.63)
  }
  function auxiliaryRoom(point,front,center,width,office){
    const purpose=garageUse(office)
    if(purpose==='HOSPITALITY'){
      const seating=Math.min(3.32,width-1.08)
      block(point,front+5.14,.431,center,.76,.424,seating,0x2a3646)
      block(point,front+5.47,.847,center,.19,.694,seating,0x435269,-.12)
      for(const direction of [-1,1]){
        const along=center+direction*(seating/2-.073)
        block(point,front+5.13,.617,along,.82,.616,.145,0x3f5065)
        block(point,front+5.02,.081,along,.55,.17,.084,nickel)
        piece(post,structure,point,front+3.58,.076,along,.386,.117,.386,nickel)
        piece(post,structure,point,front+3.58,.574,along,.073,.934,.073,slate)
        piece(post,structure,point,front+3.58,1.034,along,.628,.049,.628,ivory)
      }
      block(point,front+5.81,2.03,center,.164,1.35,2.16,black)
      decal(point,front+5.719,2.03,center,2.02,1.21,feed.material,1)
      return true
    }
    if(purpose!=='SERVICE'&&purpose!=='TYRES')return false
    if(purpose==='TYRES'){
      const incline=monza?Math.atan(point.grade):0
      for(const offset of [-1,0,1]){
        const along=center+offset*Math.min(1.11,width*.29),across=front+3.42+.38*offset
        const count=offset===-1?3:4
        block(point,across,.152,along,.87,.094,.87,slate)
        if(detail)for(const corner of [-1,1])for(const edge of [-1,1]){
          piece(post,structure,point,across+.33*corner,.069,along+.33*edge,.137,.064,.137,black,0,0,Math.PI/2)
        }
        for(let index=0;index<count;index++){
          const level=monza?.199+(.167+index*.334)/Math.cos(incline):.37+index*.334
          piece(wheel,tyreFinish,point,across,level,along,1,1,1,monza&&detail?0x393d42:0x232629,0,0,incline)
          if(index===count-1)piece(sidewall,rubber,point,across,level+.168/Math.cos(incline),along-.168*Math.sin(incline),1,1,1,wetRubber??[ivory,0xe3c64b,rosso][offset+1],0,0,incline-Math.PI/2)
        }
      }
    }else{
      for(const edge of [-1,1]){
        const along=center+edge*(width/2-.68)
        for(const end of [-1,1])block(point,front+3.63+1.27*end,1.25,along,.082,2.5,.88,slate)
        for(let row=0;row<3;row++){
          const height=.18+row*.774
          block(point,front+3.63,height,along,2.53,.099,.89,nickel)
          for(const station of [-.63,.63]){
            const across=front+3.63+station
            block(point,across,height+.326,along,1.07,.548,.757,row===1?0x405668:0x29363e)
            block(point,across,height+.517,along,1.087,.043,.773,nickel)
            block(point,across-.544,height+.282,along,.019,.148,.268,ivory)
          }
        }
      }
    }
    return true
  }
  const pressSections=[-7,1,5]
  const canopyTilt=.064
  function pitEndWall(point,front,end,side,roof){
    const face=end+side*.134
    block(point,front+6.45,roof/2,end+side*.052,12.926,roof,.154,stone,0,0,true)
    for(const height of [4.64,8.08,roof])block(point,front+4.48,height,face,17.27,.327,.15,ivory)
    for(const height of [6.36,9.94]){
      block(point,front+6.38,height,face,11.676,2.687,.163,0x9eb5c3,0,0,false,glass)
      for(let frame=-4;frame<=4;frame++)block(point,front+6.38+frame*1.46,height,face+side*.076,.109,2.864,.133,slate)
      block(point,front+6.38,height-1.327,face+side*.091,11.815,.147,.184,nickel)
    }
    for(const across of [front+1.206,front+11.7]){
      block(point,across,roof*.5,face,.306,roof,.192,slate)
      block(point,across,roof*.5,face+side*.128,.151,roof,.066,rosso)
    }
    const center=front+6.38
    block(point,center,1.537,face,3.826,3.074,.179,slate)
    block(point,center,3.189,face+side*.875,5.134,.236,1.971,nickel,0,0,true)
    block(point,center,3.172,face+side*1.851,5.183,.299,.089,rosso)
    block(point,center,3.897,face+side*.063,5.812,1.151,.185,slate)
    piece(lampPlane,nameplate,point,center,3.897,face+side*.162,5.714,1.084,1,ivory,side>0?Math.PI:0)
    for(const leaf of [-1,1]){
      const across=center+leaf*.913
      block(point,across,1.46,face+side*.112,1.757,2.857,.115,0x96b0bf,0,0,false,glass)
      if(!detail)continue
      const trim={...point,closeTrim:true}
      block(trim,center+leaf*.223,1.216,face+side*.229,.044,.672,.069,nickel)
      for(const level of [.917,1.514])block(trim,center+leaf*.223,level,face+side*.19,.061,.056,.128,nickel)
      block(trim,across,1.482,face+side*.182,1.72,.087,.016,ivory)
      block(trim,center+leaf*1.844,3.027,face+side*.877,.138,.116,1.819,slate)
      for(const shift of [1.749,3.365]){
        const vent=center+leaf*(shift+1.418)
        block(trim,vent,1.659,face,1.517,1.483,.179,slate)
        for(let row=0;row<10;row++)block(trim,vent,1.028+row*.139,face+side*.126,1.473,.079,.159,nickel,0,side*.3)
      }
    }
  }
  function monzaBox(point,section,front,pitch){
    const depth=12.9,expansion=section>=8,roof=expansion?12.33:11.77
    const entryRun=apronMaterial().userData.entryRun
    if(entryRun){
      if(expansion){entryRun.y+=pitch;entryRun.w=pitch/3}
      else{entryRun.x+=pitch;entryRun.z=pitch/3}
    }
    const glassAngle=0.201,edge=front-1.72,passage=section===1
    const trim=detail?{...point,closeTrim:true,terraceGroup:section<2?'monza-pit-entry':'monza-pit-exit'}:null
    const spares=detail?{...point,closeTrim:true,terraceGroup:'monza-spares-'+Math.floor((section+8)/5)}:null
    piece(lampPlane,apron,point,front-apronSpan/2,apronLevel,0,pitch,apronSpan,1,0xffffff,-Math.PI/2,0,-Math.PI/2)
    if(detail){
      const channel=front-5.86*74.5/512
      for(const side of [-1,1])block(trim,channel+side*.133,.013,0,.021,.009,pitch,nickel)
      for(let strip=-8;strip<8;strip++)block(trim,channel,.014,-strip*pitch/16,.275,.009,.022,stone)
    }
    if(section===-8||section===11)pitEndWall(point,front,Math.sign(section)*pitch/2,Math.sign(section),roof)
    block(point,front+depth/2,(roof+3.15)/2,0,depth,roof-3.43,pitch,0xbac1c4,0,0,true)
    if(expansion){
      block(point,front-2.037,11.885,0,4.1,.583,pitch,slate)
      if(detail)for(let ridge=0;ridge<4;ridge++)block(point,front-4.097,11.677+ridge*.133,0,.092,.055,pitch,nickel)
    }
    block(point,front+(depth+6)/2,1.37,passage?pitch/6:0,depth-6,4.03,passage?pitch*2/3:pitch,0x2c3540,0,0,true)
    block(point,front+3,-0.04,0,6.05,0.12,pitch,0x687581)
    block(point,front+2.84,3.29,0,6.32,0.1,pitch,black)
    for(let opening=0;opening<3;opening++){
      const seam=(opening-1.5)*pitch/3,center=seam+pitch/6
      const ordinal=(section+8)*3+opening,{office,paint:shade}=monzaUnit(ordinal+1)
      block(point,front-0.12,0.024,center,0.26,0.035,pitch/3-0.18,nickel)
      block(point,front-0.23,0.045,center,0.043,0.014,pitch/3-0.24,slate)
      block(point,front+2.97,1.61,seam,6.12,3.31,0.152,divider?0xffffff:0x515a64,0,0,false,divider??structure)
      block(point,front+2.97,2.48,seam,6.14,0.32,0.18,shade)
      block(point,front-0.13,2.21,seam,0.27,4.57,0.185,ivory)
      block(point,front-0.284,0.47,seam,0.074,0.94,0.192,slate)
      block(point,front-0.295,1.14,seam,0.079,0.122,0.205,rosso)
      block(point,front-.35,3.283,center,.215,.049,pitch/3-.206,slate)
      block(point,front-entryLamp.inset,entryLamp.height,center,entryLamp.depth,entryLamp.thickness,pitch/3-entryLamp.trim,ivory,0,0,false,display)
      if(ordinal===27){
        block(point,front+9.42,-.042,center,6.93,.121,pitch/3,0x727c81)
        block(point,front+9.45,3.29,center,6.9,.1,pitch/3,black)
        for(const side of [-1,1]){
          const along=center+side*pitch/6
          block(point,front+9.42,1.59,along,6.94,3.41,.17,stone)
          block(point,front+6.41,1.36,along-side*.101,12.81,.23,.079,rosso)
          block(point,front+4.14,.043,center+side*1.32,17.27,.032,.095,ivory)
        }
        walkway(point,front,pitch/3,depth,center)
        person(point,front+6.58,.0185,center+.46,1,rosso,1)
        continue
      }
      const shutter=ordinal%11===0?3.184:0.12+ordinal%5*0.107
      for(const distance of [1.21,3.26,5.24]){
        const span=pitch/3-.52
        if(detail){
          block(point,front+distance,3.226,center,.226,.048,span+.092,slate)
          block(point,front+distance,3.178,center,.18,.048,span,shutter>1?0x797c81:ivory,0,0,false,display)
        }else block(point,front+distance,3.2,center,.18,.08,span,ivory,0,0,false,display)
      }
      block(point,front+0.03,3.26-shutter/2,center,0.109,shutter,pitch/3-0.16,0x7f8c96)
      for(let stripe=.061;stripe<shutter-.036;stripe+=.131)block(point,front-.037,3.26-stripe,center,.029,.023,pitch/3-.16,slate)
      block(point,front-0.012,3.26-shutter,center,0.134,0.068,pitch/3-0.16,black)
      if(detail){
        for(const side of [-1,1]){
          const rail=center+side*(pitch/6-.122)
          block(trim,front-.075,1.655,rail,.114,3.227,.112,slate)
          block(trim,front-.139,1.655,rail,.044,3.227,.033,nickel)
          if(shutter<1)continue
          const grip=center+side*.813
          for(const end of [-1,1])block(trim,front-.081,.821,grip+end*.193,.136,.076,.059,black)
          block(trim,front-.144,.821,grip,.048,.057,.433,nickel)
        }
        if(shutter>1)for(let pane=-2;pane<=2;pane++){
          block(trim,front-.062,1.753,center+pane*.637,.103,.394,.571,black)
          block(trim,front-.106,1.753,center+pane*.637,.039,.314,.494,0x8399af,0,0,false,glass)
        }
      }
      if(shutter<1){
        const rack=seam+0.53
        const attenuation=0.58-shutter*0.45
        piece(lampPlane,lightPool(),point,front+2.94,0.034,center,pitch/3-0.21,5.76,1,new T.Color().setScalar(attenuation),Math.PI/2,0,-Math.PI/2)
        if(office&&!auxiliaryRoom(point,front,center,pitch/3-.17,office)){
          block(point,front+3.92,.54,center,.78,1.04,2.52,shade)
          block(point,front+3.92,1.09,center,.86,.067,2.61,ivory)
          block(point,front+3.84,1.35,center-.52,.075,.45,.72,black)
          if(ordinal%2)person(point,front+4.74,.02,center,1,ivory,1)
        }else if(!office){
          for(const side of [-1,1])block(point,front+1.26,0.041,center+side*1.23,2.46,0.018,0.068,ivory)
          block(point,front+3.54,.5895,rack,2.22,1.139,.87,shade)
          block(point,front+3.54,1.19,rack,2.27,0.062,0.91,nickel)
          block(point,front+3.89,1.676,rack-0.22,1.46,0.91,0.12,black)
          if(detail){
            diagnosticStation(point,front,rack,shade,-1)
            const shelf=center+1.48
            piece(lampPlane,drawers,point,front+2.425,.5895,rack,.798,1.062,1,0xffffff,-Math.PI/2)
            contact(point,front+3.54,.026,rack,3.18,1.54)
            contact(point,front+4.64,.026,shelf,2.8,1.48)
            for(const level of [.17,1.08,2.01])block(point,front+4.64,level,shelf,1.82,.089,.862,nickel)
            for(const edge of [-1,1])for(const end of [-1,1]){
              const east=front+4.64+edge*.86,along=shelf+end*.382
              block(point,east,1.111,along,.076,2.108,.069,slate)
              block(point,east,.0385,along,.123,.037,.116,black)
            }
            for(let tyre=0;tyre<4;tyre++){
              const east=front+4.062+tyre*.385,level=(ordinal%2?.17:1.08)+.4045
              piece(wheel,tyreFinish,spares,east,level,shelf,1,1,1,0x373a3e,0,Math.PI/2)
              piece(sidewall,rubber,spares,east-.169,level,shelf,1,1,1,wetRubber??[ivory,0xe3c64b,rosso][ordinal%3],-Math.PI/2)
              piece(tread,rubber,spares,east,level,shelf,1,.009,1,slate,0,Math.PI/2)
            }
            for(const shift of [-.38,.38]){
              const level=(ordinal%2?1.08:.17)+.33
              block(point,front+4.64+shift,level,shelf,.711,.571,.64,shade)
              block(point,front+4.64+shift,level+.228,shelf,.716,.049,.65,nickel)
              block(point,front+4.27+shift,level+.073,shelf,.036,.079,.232,slate)
            }
          }
          if(ordinal%3===1)person(point,front+2.15,0.02,center,-1,shade,1)
        }
      }
      block(point,front-.351,3.51,seam+.17,.114,.33,.12,slate)
      block(point,front-0.414,3.51,seam+0.17,0.034,0.205,0.076,shutter>1?0xf79e21:0x45dbc3,0,0,false,display)
    }
    if(section===11)block(point,front+2.97,1.61,pitch/2,6.12,3.31,0.152,stone)
    for(const [level,shade] of [[4.64,0x98a6ab],[8.08,0xc9cfd0],[roof,ivory]]){
      block(point,front+4.48,level,0,17.27,0.32,pitch,shade,0,0,true)
      block(point,front-4.17,level-0.09,0,0.146,0.25,pitch,slate)
      block(point,front-4.22,level+0.058,0,0.083,0.084,pitch,level===roof?rosso:nickel)
    }
    for(const level of [6.36,9.94]){
      const tilt=level<8?glassAngle:glassAngle*0.69
      const panel=edge+.59
      const glazingAt=rise=>panel-.555/Math.cos(tilt)-rise*Math.tan(tilt)
      block(point,panel,level,0,1.11,3.19,pitch-.015,0x99b6bf,tilt,0,true,glass)
      for(let seam=-4;seam<(section===11?5:4);seam++){
        const shift=seam*pitch/8
        block(point,glazingAt(0)-.065,level,shift,.144,3.33,.086,0xb2c0c0,tilt)
        block(point,glazingAt(.28)-.172,level+.28,shift,.081,2.24,.047,slate,tilt)
      }
      block(point,glazingAt(.42)-.087,level+.42,0,.184,.079,pitch,slate,tilt)
      block(point,front-2.85,level-.98,0,2.58,.14,pitch,stone)
      for(const height of [-.457,.116])block(point,front-3.93,level+height,0,.074,.064,pitch,nickel)
      for(let railing=-3;railing<3;railing++){
        const shift=(railing+.5)*pitch/6
        block(point,front-3.93,level-.397,shift,.059,1.026,.064,ivory)
        if(detail)block(point,front-3.93,level-.89,shift,.147,.04,.162,slate)
      }
      if(section===-8||section===11){
        const shift=Math.sign(section)*(pitch/2-.026),outer=front-3.93
        for(const rise of [-.457,.116]){
          const inner=glazingAt(rise)-.065
          block(point,(outer+inner)/2,level+rise,shift,inner-outer,.064,.061,nickel)
        }
        for(const across of [outer,outer+1.073]){
          block(point,across,level-.397,shift,.069,1.026,.053,ivory)
          if(detail)block(point,across,level-.89,shift,.158,.04,.113,slate)
        }
      }
      if(section%4!==0){
        if(detail)fans.guests(point,front-3.02,level-.91,section,level>8)
        else decal(point,front-3.12,level-0.146,0,pitch-1.06,1.64,crowd,1,0xe8e5d9)
      }
    }
    for(const shift of [-pitch/2,-pitch/6,pitch/6]){
      beam(point,[front-.319,3.53,shift],[front-3.7,4.52,shift],.146,nickel)
      block(point,front-.281,3.53,shift,.181,.251,.166,slate)
      block(point,front-3.7,4.549,shift,.273,.134,.191,nickel)
    }
    for(const shift of [-pitch/2,0]){
      beam(point,[front-3.7,4.64,shift],[front-3.7,roof,shift],0.15,ivory)
      if(pressSections.includes(section))continue
      beam(point,[front-3.81,roof-0.26,shift],[front-2.16,roof+0.91,shift],0.078,nickel)
      block(point,front-2.44,roof+0.83,shift,3.14,0.143,0.153,stone)
    }
    if(!pressSections.includes(section))block(point,front-2.44,roof+0.99,0,3.46,0.162,pitch,ivory,canopyTilt,0,true)
    if([0,4,9].includes(section))decal(point,front-4.32,8.07,0,pitch-0.25,1.28,expansion?timer:press,1)
    if(section===7){
      block(point,edge-0.96,7.93,pitch*0.5,3.47,6.14,0.55,slate)
      block(point,front-4.21,8.14,pitch*0.5,0.18,6.74,0.41,rosso)
    }
    const middle=monzaUnit((section+8)*3+2)
    if(passage||middle.office)pitRoof(point,section,front,roof+.16)
    else return pit(point,section,front,roof+.16,true,middle.paint,pitch)
  }
  function classicPits(station,sites,before,after){
    const argentina=track.id==='AR',count=argentina?24:28,pitch=(before+after)/count
    const front=wall+11.73,depth=argentina?14.7:11.9,trim=argentina?0x3276a2:0x205d49,lip=argentina?0xb7d6e5:0xe6bf3e
    const caption=argentina?'B U E N O S    A I R E S':'J A C A R E P A G U Á'
    const pressSign=board(argentina?'SALA DE PRENSA':'IMPRENSA',caption)
    const controlSign=board(argentina?'DIRECCIÓN DE CARRERA':'DIREÇÃO DE PROVA',caption)
    for(let index=0;index<count;index++){
      const point=station((index+.5)*pitch-before,pitch),section=index-count/2
      const tower=section===0,media=section===-1||section===1,canopy=argentina||media||tower||index%5<3
      block(point,wall+5.86,-.27,0,11.76,.53,pitch+.06,stone)
      for(const offset of [1.87,5.62])block(point,wall+offset,.021,0,.124,.027,pitch,ivory)
      sites.push({point,section,front,pitch,numberDoors:true})
      serviceBay(point,section,front,pitch,2,depth,4.63)
      block(point,front+(depth-3.4)/2,4.63,0,depth+3.4,.31,pitch+.058,ivory,0,0,true)
      block(point,front-3.43,4.47,0,.27,.55,pitch+.07,trim)
      block(point,front-3.58,4.34,0,.067,.118,pitch+.07,lip)
      for(const shift of [-pitch/2,0]){
        beam(point,[front-.24,3.47,shift],[front-2.96,4.48,shift],.192,nickel)
        if(canopy)block(point,front-2.91,6.59,shift,.19,3.81,.184,ivory)
      }
      if(section%2===0)pit(point,section,front,4.63)
      if(canopy){
        const roof=argentina?8.73:8.26
        block(point,front+3.1,roof,0,14.2,.23,pitch+.059,ivory,argentina?-.041:0,0,true,roofMetal)
        block(point,front-3.98,roof+(argentina?.23:-.09),0,.17,.52,pitch+.071,trim)
        for(const shift of [-pitch/2,0]){
          block(point,front+8.1,6.46,shift,.32,3.82,.33,stone)
          beam(point,[front-2.91,7.26,shift],[front+.18,roof-.19,shift],.144,nickel)
        }
      }
      if(media||tower||argentina&&index%4<3){
        block(point,front+3.66,6.44,0,9.13,3.37,pitch-.04,0x7290a1,0,0,true,glass)
        for(let pane=-3;pane<3;pane++)block(point,front-.99,6.61,pane*pitch/6,.17,3.67,.109,slate)
        for(const up of [5.42,7.66])block(point,front-.99,up,0,.24,.101,pitch,ivory)
        if(tower||media){
          block(point,front-3.67,4.79,0,.11,1.18,pitch-.23,slate)
          decal(point,front-3.75,4.79,0,pitch-.28,1.13,tower?controlSign:pressSign,1)
          camera(point,front-2.25,4.79,2.11,-1)
        }
      }else{
        for(let row=0;row<4;row++){
          const edge=front-.62+row*.88,level=4.82+row*.395
          block(point,edge,level,0,.91,.43,pitch+.05,row%2?trim:lip)
          decal(point,edge,level+.93,0,pitch-.58,1.52,wet&&!canopy?rainy:crowd,1)
        }
      }
      for(const up of [5.07,5.48,5.99])block(point,front-3.2,up,0,.06,.072,pitch,ivory)
      for(let rail=-3;rail<3;rail++)block(point,front-3.19,5.38,rail*pitch/6,.073,1.26,.073,nickel)
      if(!tower)continue
      const floors=argentina?3:2
      for(let floor=0;floor<floors;floor++){
        const level=(argentina?8.76:8.31)+floor*3.44
        block(point,front+2.27,level,0,12.37,.36,pitch+.89,ivory,0,0,true)
        block(point,front+2.91,level+1.74,0,10.56,3.21,pitch-.44,0x6793aa,.066,0,true,glass)
        for(let mullion=-3;mullion<=3;mullion++)block(point,front-2.46,level+1.74,mullion*1.71,.147,3.33,.113,slate,.066)
        block(point,front-3.98,level+.13,0,.17,.49,pitch+.9,trim)
        for(const side of [-1,1])for(let pane=0;pane<6;pane++)block(point,front-2.28+pane*2.07,level+1.74,side*(pitch/2-.18),.118,3.22,.144,slate,.066)
      }
      const up=(argentina?8.76:8.31)+floors*3.44
      block(point,front+2.27,up,0,13.42,.41,pitch+1.33,ivory,0,0,true)
      block(point,front-4.46,up,0,.12,.48,pitch+1.34,lip)
      for(const shift of [-3,3])flag(point,front-.82,up+.21,shift,4.58)
      block(point,front+5.57,up+3.21,0,.117,6.34,.118,slate)
      for(const extra of [4.31,5.47])block(point,front+5.57,up+extra,0,.076,.094,1.97,nickel)
    }
  }
  let loadingDoor
  function shutterFinish(){
    if(loadingDoor)return loadingDoor
    const map=texture(384,384,context=>{
      const random=generator(4921)
      for(let row=0;row<24;row++){
        const top=row*16,metal=context.createLinearGradient(0,top,0,top+16)
        metal.addColorStop(0,'#36434f');metal.addColorStop(.16,'#96a4ae')
        metal.addColorStop(.29,'#78868f');metal.addColorStop(.9,'#5d6b76');metal.addColorStop(1,'#303e47')
        context.fillStyle=metal;context.fillRect(0,top,384,16)
        context.fillStyle='#384451';for(const across of [11,371])context.fillRect(across,top+6,2,3)
      }
      for(let streak=0;streak<192;streak++){
        context.fillStyle=`rgba(9,17,22,${random()*.11})`
        context.fillRect(random()*384,384,random()*2.1,-random()*157)
      }
    })
    release.push(map)
    loadingDoor=new T.MeshLambertMaterial({map})
    return loadingDoor
  }
  function estorilTechnical(point,front,index){
    const navy=0x183967,gold=0xe4b533
    const labels=['VERIFICAÇÕES TÉCNICAS','PESAGEM','EQUIPAMENTO']
    const name=board(labels[index],'E S T O R I L     /     T 0 '+(index+1))
    block(point,front+8.5,-.47,0,17,.94,6.71,stone,0,0,true)
    block(point,front+8.5,4.36,0,17,.78,6.71,slate,0,0,true)
    block(point,front+12.8,1.99,0,8.4,4,6.71,slate,0,0,true)
    block(point,front+8.59,2.47,0,.063,.46,6.66,navy)
    block(point,front-.49,4.38,0,.09,.69,6.7,navy)
    decal(point,front-.55,4.38,0,5.12,.63,name,1)
    for(const side of [-1,1]){
      block(point,front+4.31,1.99,side*3.194,8.64,3.99,.31,stone)
      block(point,front-.128,2.01,side*3.18,.33,4.02,.33,ivory)
      block(point,front+4.29,1.27,side*3.033,8.59,.16,.034,navy)
      block(point,front+3.06,.021,side*1.68,10.17,.042,.09,gold)
    }
    const shutter=[.32,.63,3.91][index]
    block(point,front-.065,3.98-shutter/2,0,.14,shutter,6.07,0x89959a)
    for(let slat=.11;slat<shutter;slat+=.216)block(point,front-.156,3.98-slat,0,.047,.041,6.09,nickel)
    block(point,front-.064,3.96-shutter,0,.174,.092,6.11,black)
    if(index===2)return
    for(const lamp of [1.46,3.98,6.51]){
      block(point,front+lamp,3.89,0,.251,.13,5.68,nickel)
      block(point,front+lamp,3.81,0,.19,.036,5.62,ivory,0,0,false,display)
    }
    piece(lampPlane,lightPool(),point,front+4.21,.059,0,5.96,8.37,1,new T.Color().setScalar(.53),Math.PI/2,0,-Math.PI/2)
    for(const side of [-1,1]){
      const lane=side*.83
      block(point,front+4.19,.096,lane,5.54,.187,.69,slate)
      block(point,front+4.19,.205,lane,5.47,.042,.63,nickel)
      block(point,front+.96,.112,lane,.94,.044,.64,nickel,.209)
      if(index===0){
        block(point,front+4.18,1.45,side*1.43,.46,2.89,.32,navy)
        block(point,front+4.18,1.61,side*1.27,.23,2.39,.081,nickel)
        for(const arm of [-1,1])block(point,front+4.18+arm*.63,.27,side*1.12,1.43,.091,.21,gold)
      }else{
        for(const offset of [-1.31,1.31]){
          block(point,front+4.19+offset,.25,lane,.86,.064,.58,black)
          block(point,front+4.19+offset,.292,lane,.78,.033,.51,nickel)
          for(const mark of [-1,1])block(point,front+4.19+offset+mark*.36,.321,lane,.063,.035,.52,gold)
        }
      }
    }
    block(point,front+5.82,.53,2.36,.82,1.04,1.17,navy)
    block(point,front+5.82,1.1,2.36,.93,.088,1.32,ivory)
    block(point,front+5.88,1.44,2.36,.079,.71,.084,nickel)
    block(point,front+5.82,1.66,2.36,.11,.641,1.16,black)
    decal(point,front+5.751,1.66,2.36,1.07,.58,feed.material,1)
    if(detail)person(point,front+4.38,0,2.34,1,ivory,1)
  }
  function castelletAnnex(station,front){
    const blue=0x163d72,depth=13.6,span=12.5
    const sign=board('PADDOCK II','C A S T E L L E T    /    P A U L   R I C A R D')
    for(let unit=-2;unit<=2;unit++){
      const point=station(unit*span,span)
      block(point,front+depth/2,1.62,0,depth,5.89,span,stone,0,0,true)
      block(point,front+depth/2,4.61,0,depth+1.89,.23,span+.024,ivory,0,0,true,roofMetal)
      block(point,front-6.06,-.37,0,12.61,.72,span+.031,slate)
      block(point,front-1.29,4.33,0,2.74,.19,span+.027,nickel,-.054,0,true)
      block(point,front-2.63,4.61,0,.14,.58,span+.023,blue)
      block(point,front-2.74,4.39,0,.083,.091,span+.024,rosso)
      block(point,front+depth+.25,4.24,0,.56,.49,span,blue)
      for(const side of [-1,1]){
        const shift=side*span/4
        block(point,front-.03,1.74,shift,.16,3.48,5.71,slate)
        decal(point,front-.121,1.74,shift,5.71,3.48,shutterFinish(),1)
        block(point,front-.17,3.82,shift,.39,.4,5.78,blue)
        block(point,front-.22,.98,shift,.16,.1,.69,black)
        block(point,front-1.5,4.21,shift,.24,.037,3.65,ivory,0,0,false,display)
        block(point,front-1.54,.029,shift,3.14,.049,5.71,stone)
        block(point,front-5.51,.011,shift,5.13,.022,.085,ivory)
        block(point,front-.14,1.93,shift+.25*span,.314,3.86,.291,ivory)
        block(point,front-1.09,.51,shift+.25*span,.19,1.02,.19,0xebac28)
        if(detail)for(const stripe of [.237,.741])block(point,front-1.09,stripe,shift+.25*span,.207,.142,.207,black)
      }
      if(!unit){
        block(point,front-2.81,4.85,0,.17,1.46,10.88,blue)
        decal(point,front-2.919,4.85,0,10.73,1.36,sign,1)
      }
    }
  }
  function neversSuites(station,front){
    const blue=0x15396d,crimson=0xba2639
    const wing=(distance,length,area,base,name,caption)=>{
      const point=station(distance,length),depth=area/length,center=front+4.61
      const top=base+3.6,level=base+1.82,panes=Math.ceil(length/1.68)
      const sign=board(name,caption)
      block(point,center,base,0,depth+2.67,.29,length-.01,stone,0,0,true)
      block(point,center,level,0,depth,3.39,length,0xb1ceda,0,0,true,glass)
      block(point,center,top,0,depth+2.31,.32,length-.01,ivory,0,0,true,roofMetal)
      for(const side of [-1,1]){
        const edge=center+side*depth*.5
        block(point,edge+side*1.14,top-.07,0,.142,.39,length,blue)
        block(point,edge+side*1.22,top+.052,0,.054,.081,length,crimson)
        block(point,edge+side*.093,base+.88,0,.17,.088,length,nickel)
        for(let pane=0;pane<=panes;pane++){
          const shift=length*(pane/panes-.5)
          block(point,edge+side*.05,level,shift,.137,3.54,.091,slate)
          if(pane%3===0)block(point,edge+side*.51,top-.31,shift,1.2,.122,.116,nickel)
        }
        const frame=center+side*(depth*.5+1.33)
        block(point,frame,base+.226,0,.19,1.31,9.67,slate)
        decal(point,frame+side*.112,base+.226,0,9.49,1.18,sign,-side)
        for(const offset of [-depth/3,0,depth/3])block(point,center+offset,level,side*(length*.5+.042),.121,3.41,.122,ivory)
        if(distance*side>0||base>15)block(point,center,top,side*(length*.5+.057),depth+2.34,.39,.114,blue)
      }
      for(const end of [-1,1]){
        const shift=end*(length/2-2.74)
        block(point,front+7.42,top+.66,shift,1.81,.96,2.74,nickel,0,0,true)
        for(const offset of [-.61,.61]){
          piece(fan,structure,point,front+6.496,top+.66,shift+offset,.73,.73,1,slate,-Math.PI/2)
          if(detail)for(let blade=0;blade<4;blade++)block(point,front+6.469,top+.66,shift+offset,.043,.71,.036,nickel,0,blade*Math.PI/4)
        }
      }
    }
    wing(-28.8,28.8,285,11.83,'SALLE DE BRIEFING','N I V E A U    3     /     N E V E R S')
    wing(0,28.8,300,11.83,'ESPACES RÉCEPTION','N I V E A U    3     /     M A G N Y - C O U R S')
    wing(28.8,28.8,250,11.83,'ESPACES RÉCEPTION','N I V E A U    3     /     N E V E R S')
    wing(0,18,180,15.59,'SALON PANORAMIQUE','N I V E A U    4     /     M A G N Y - C O U R S')
  }
  function highveldDeck(terrace,center,floor,roof,station){
    const title=board('SAREL VAN DER MERWE','R O O F    T E R R A C E     /     K Y A L A M I')
    for(const [location,name,caption] of [[-52.5,'NORTH','P I T    G A R A G E S     /     0 1  —  1 9'],[47.5,'SOUTH','P I T    G A R A G E S     /     2 0  —  4 0']]){
      const point=station(location,10),sign=board(name,caption)
      for(const side of [-1,1]){
        const edge=center+(side<0?-13.95:10.13)
        block(point,edge,8.12,0,.21,1.33,9.47,slate,0,0,true)
        decal(point,edge+side*.117,8.12,0,9.34,1.21,sign,-side)
      }
    }
    for(const side of [-1,1]){
      const entry=center+4.3*side
      block(terrace,entry,floor+.42,-41.51,3.91,7.47,6.88,stone,0,0,true)
      const face=entry-side*1.98
      block(terrace,face,floor+1.18,-41.51,.13,2.36,2.38,slate)
      for(const wing of [-1,1]){
        block(terrace,face-side*.082,floor+1.12,-41.51+wing*.55,.068,2.24,1.08,nickel)
        block(terrace,face-side*.141,floor+1.45,-41.51+wing*.55,.06,1.05,.83,0x98adbc,0,0,false,glass)
      }
      block(terrace,face-side*.09,floor+2.59,-41.51,.11,.19,.69,ivory,0,0,false,display)
      const rim=center+side*10.56
      block(terrace,rim,roof-.16,0,.18,1.51,11.79,slate)
      decal(terrace,rim+side*.105,roof-.16,0,11.68,1.43,title,-side)
      for(let section=-5;section<7;section++){
        const shift=(section+.5)*7
        block(terrace,center+side*4.91,roof-.074,shift,.34,.14,3.48,slate)
        block(terrace,center+side*4.91,roof-.15,shift,.23,.048,3.38,ivory,0,0,false,display)
        if(section%3===0){
          const mount=center+side*3.22
          block(terrace,mount,roof-.56,shift,.091,1.17,.091,nickel)
          block(terrace,mount,roof-1.26,shift,.17,1.19,2.13,black)
          decal(terrace,mount+side*.098,roof-1.26,shift,2.041,1.097,feed.material,-side)
        }
        if(!detail)continue
        piece(post,structure,terrace,center+side*6.25,floor+.55,shift,.081,1.1,.081,nickel)
        piece(post,structure,terrace,center+side*6.25,floor+1.11,shift,.883,.053,.883,ivory)
        piece(post,structure,terrace,center+side*6.25,floor+.039,shift,.47,.073,.47,slate)
      }
    }
  }
  function loadingBay(point,rear,span,accent,low=false){
    const width=span-.61
    block(point,rear+.041,1.74,0,.132,3.48,width,0x67747d)
    block(point,rear+.092,3.93,0,.109,.83,span,slate)
    block(point,rear+.684,4.41,0,1.56,.164,span+.03,ivory,.049,0,true)
    block(point,rear+1.46,4.49,0,.105,.27,span+.03,accent)
    block(point,rear+1.13,4.302,0,.26,.051,width*.7,ivory,0,0,false,display)
    block(point,rear+1.26,-.23,0,2.57,.46,span+.036,stone)
    for(const side of [-1,1]){
      const edge=side*(span/2-.21)
      block(point,rear+.092,1.74,edge,.29,3.53,.181,ivory)
      block(point,rear+.64,.518,edge,.19,1.036,.19,0xfbbc33)
      if(detail){
        for(const stripe of [.46,.79])block(point,rear+.64,stripe,edge,.206,.16,.206,slate)
        block(point,rear+1.23,.012,edge,2.36,.019,.095,ivory)
      }
    }
    if(detail){
      piece(lampPlane,shutterFinish(),point,rear+.125,1.74,0,width,3.48,1,0xffffff,Math.PI/2)
      block(point,rear+.142,.87,0,.079,.067,.61,black)
    }
    if(low)return
    for(const floor of [6.51,9.99]){
      block(point,rear+.037,floor,0,.119,2.78,width,0x91adbd,0,0,false,glass)
      block(point,rear+.081,floor-1.38,0,.36,.14,width+.21,ivory)
      for(const pane of [-.25,0,.25])block(point,rear+.115,floor,width*pane,.067,2.78,.066,nickel)
    }
  }
  function diagnosticStation(point,front,cabinet,paint,side){
    const edge=cabinet+side*.39
    const seat=monza?1.221:1.2065
    if(monza){
      block(point,front+3.88,seat+.5755,cabinet+side*.337,.078,1.151,.159,slate)
      block(point,front+3.895,1.982,cabinet+side*.13,1.178,.075,.081,nickel)
    }
    block(point,front+2.93,1.33,cabinet,.097,.33,.105,nickel)
    block(point,front+2.95,seat+.0315,cabinet,.36,.063,.48,slate)
    block(point,front+2.87,1.69,cabinet,.108,.493,.832,black)
    decal(point,front+2.808,1.69,cabinet,.784,.426,feed.material,1)
    const keyboard=seat+.0185
    block(point,front+2.631,keyboard,cabinet,.172,.037,.436,black)
    for(let key=0;key<4;key++)block(point,front+2.578+key*.034,keyboard+.026,cabinet,.021,.018,.378,slate)
    if(!monza){
      block(point,front+3.88,(seat+2.381)/2,edge,.064,2.381-seat,.066,slate)
      block(point,front+3.88,1.978,cabinet+side*.231,.086,.079,.335,nickel)
      block(point,front+3.894,1.982,cabinet-side*.095,1.072,.079,.047,nickel)
    }
    block(point,front+3.88,2.381,edge,.091,.117,.123,paint)
    beam(point,[front+3.88,2.381,edge],[front+3.106,2.551,edge],.042,nickel)
    beam(point,[front+3.106,2.551,edge],[front+2.79,monza?2.501:2.52,cabinet],.044,nickel)
    block(point,front+2.79,2.47,cabinet,.163,.077,.61,slate)
    block(point,front+2.79,2.424,cabinet,.118,.022,.56,ivory,0,0,false,display)
    for(let socket=0;socket<5;socket++){
      const east=front+3.42+socket*.237,reach=.29+socket*.063
      const mount=monza?cabinet+side*.065:cabinet-side*.127
      block(point,east,1.973-reach*.5,mount,.044,reach,.051,nickel)
      block(point,east,1.982,monza?mount:cabinet-side*.118,.082,.104,.061,paint)
      piece(post,structure,point,east,1.96-reach,monza?mount:cabinet-side*.129,.091,.038,.091,ivory,0,0,Math.PI/2)
    }
    const sag=portion=>[front+2.916+portion*.86,1.59-.292*Math.sin(portion*Math.PI),cabinet+side*(monza?.018+.15*portion:.246-.176*portion)]
    for(let step=0;step<7;step++)beam(point,sag(step/7),sag((step+1)/7),.021,black)
  }
  function serviceBay(point,section,front,span,openings=2,customDepth,top=track.id==='CA'?4.7:11.7,office,serial){
    const paint=office?office==='FOM'?0xab2e35:0x244575:paints[teamIndex(section)]
    if(track.id==='FR'){
      for(const half of [-1,1]){
        const along=half*span/4
        for(const cross of [-3.18,-1.54]){
          block(point,front+cross,4.532,along,.22,.099,4.03,slate)
          block(point,front+cross,4.468,along,.139,.046,3.87,ivory,0,0,false,display)
        }
        if(detail)piece(lampPlane,lightPool(),point,front-2.87,.048,along,span/2-.11,5.69,1,new T.Color().setScalar(wet?.71:.32),Math.PI/2,0,-Math.PI/2)
      }
      if(section===5){
        person(point,wall+.69,0,-.37,-1,paint,1)
        block(point,wall+.139,1.16,-.37,.106,.109,.51,nickel)
      }
    }
    if(monza||detail)piece(lampPlane,apronMaterial(),point,front-2.93,.009,0,span,5.86,1,0xffffff,-Math.PI/2,0,-Math.PI/2)
    const depth=customDepth??(track.id==='PT'?270/span:track.id==='ZA'?19:track.id==='FR3'?11.5:track.id==='FR2'?170/span:track.id==='PT2'?17:track.id==='US2'?20:track.id==='QA'?15:track.id==='CA'?17:12)
    if(track.id==='PT'){
      const rear=front+depth
      block(point,front+depth*.5,-2.21,0,depth+.48,4.31,span+.12,stone,0,0,true)
      block(point,front+depth*.5,11.72,0,depth+1.64,.31,span+.11,ivory,0,0,true,roofMetal)
      for(const height of [4.71,8.1,11.49]){
        block(point,rear+.17,height,0,.76,.34,span+.05,nickel)
        if(height<11){
          block(point,rear+.046,height+1.68,0,.124,2.61,span-.43,0xabc1d1,0,0,false,glass)
          for(let rib=-3;rib<=3;rib++)block(point,rear+.137,height+1.69,rib*span/7,.174,2.68,.121,ivory)
        }
      }
      for(const gate of [-1,1]){
        const shift=gate*span*.25
        block(point,rear+.064,1.76,shift,.142,3.52,span*.46,0x647183)
        block(point,rear+.15,3.71,shift,.41,.33,span*.48,0x28568f)
        if(detail)for(let rib=1;rib<=9;rib++)block(point,rear+.15,rib*.34,shift,.035,.029,span*.46,nickel)
      }
    }
    block(point,front+depth/2,(top+3.54)/2,0,depth,top-3.54,span,stone,0,0,true)
    block(point,front+3+depth/2,1.37,0,depth-6,4.08,span,slate,0,0,true)
    block(point,front+3,-.047,0,6.05,.14,span,0x667380)
    block(point,front+2.92,3.58,0,6.23,.14,span,black)
    block(point,front-.17,3.49,0,.26,.08,span,ivory,0,0,false,display)
    for(let dividerIndex=0;dividerIndex<=openings;dividerIndex++){
      const along=(dividerIndex/openings-.5)*span
      block(point,front+2.97,1.76,along,6.11,3.51,.147,divider?0xa6b5c1:slate,0,0,false,divider??structure)
      block(point,front+2.97,2.42,along,6.12,.29,.167,paint)
      block(point,front-.107,1.78,along,.23,3.61,.228,ivory)
      block(point,front-.22,.42,along,.064,.84,.251,slate)
      block(point,front-.22,1.11,along,.064,.092,.251,rosso)
    }
    for(let opening=0;opening<openings;opening++){
      const along=((opening+.5)/openings-.5)*span,shutter=doorDrop(section,opening,serial)
      const width=span/openings-.23
      if(detail&&shutter<1&&wet&&track.id!=='FR'){
        const intensity=.27*(1-shutter/1.21)
        piece(lampPlane,lightPool(),point,front-1.76,.04,along,width-.12,3.41,1,new T.Color().setScalar(intensity),Math.PI/2,0,-Math.PI/2)
      }
      block(point,front+.088,3.49-shutter/2,along,.092,shutter,width,0x89959a)
      for(let rib=.098;rib<shutter;rib+=.151)block(point,front+.034,3.49-rib,along,.024,.027,width,0x4b5a62)
      block(point,front+.047,3.49-shutter,along,.142,.076,width,black)
      block(point,front-.151,.031,along,.326,.047,width,nickel)
      if(shutter>1)continue
      if(detail&&track.id==='FR3'){
        const edge=along+(opening?1:-1)*(width*.5-.135)
        block(point,front+.948,1.51,edge,.654,.726,.161,slate)
        block(point,front+.943,2.62,edge,.088,1.51,.07,nickel)
        block(point,front+.619,1.5,edge,.066,.53,.133,ivory)
        for(const [port,paint] of [0x235b9a,rosso,rosso].entries()){
          piece(post,structure,point,front+.582,1.329+.166*port,edge,.098,.085,.098,paint,0,Math.PI/2)
        }
        const reel=edge-(opening?1:-1)*.11
        piece(post,structure,point,front+1.811,1.655,edge,.52,.17,.52,0xdb9139,0,0,Math.PI/2)
        piece(post,structure,point,front+1.811,1.655,reel,.241,.074,.241,nickel,0,0,Math.PI/2)
        beam(point,[front+1.574,1.62,edge],[front+1.489,.68,edge],.036,black)
        block(point,front+1.489,.655,edge,.063,.122,.064,nickel)
      }
      for(const ahead of [-1,1]){
        const channel=along+ahead*(width/2-.053)
        block(point,front+2.94,3.34,channel,5.87,.13,.091,nickel)
        if(!office)block(point,front+1.76,.037,along+ahead*Math.min(1.62,width/2-.2),3.39,.021,.081,ivory)
      }
      for(const lamp of [1.14,3.19,5.18]){
        block(point,front+lamp,3.394,along,.29,.145,width-.48,slate)
        block(point,front+lamp,3.31,along,.201,.039,width-.61,ivory,0,0,false,display)
      }
      piece(lampPlane,lightPool(),point,front+2.96,.054,along,width,5.79,1,new T.Color().setScalar(.56-shutter*.29),Math.PI/2,0,-Math.PI/2)
      if(office){
        if(auxiliaryRoom(point,front,along,width,office))continue
        const counter=Math.min(3.19,width-.84)
        block(point,front+3.63,.52,along,.71,.99,counter,paint)
        block(point,front+3.63,1.05,along,.84,.077,counter+.091,ivory)
        block(point,front+3.58,1.19,along-.33,.087,.21,.073,slate)
        block(point,front+3.58,1.435,along-.33,.072,.413,.68,black,-.093)
        if(detail){
          block(point,front+3.54,1.112,along+.47,.29,.053,.43,ivory)
          block(point,front+3.37,1.18,along+.47,.043,.19,.46,slate)
          person(point,front+4.43,.035,along,-1,ivory,1)
        }
        continue
      }
      const cabinet=along+(opening?1:-1)*(width/2-.65)
      if(track.id==='FR2'&&opening===0){
        const desk=along+1.68
        block(point,front+4.22,.48,desk,1.11,.96,2.34,slate,0,0,true)
        block(point,front+4.22,.99,desk,1.16,.061,2.39,ivory)
        block(point,front+3.73,.78,desk,.32,.169,2.32,paint)
        for(const side of [-1,1]){
          const shift=desk+side*.564
          block(point,front+4.37,1.27,shift,.095,.5,.112,nickel)
          block(point,front+4.29,1.54,shift,.147,.65,1.1,black)
          decal(point,front+4.199,1.54,shift,1.038,.577,feed.material,1)
          block(point,front+3.943,1.055,shift,.236,.051,.52,black)
        }
        if(detail)person(point,front+3.22,.034,desk+.71,1,paint,1)
      }
      block(point,front+3.96,.58,cabinet,2.73,1.12,.972,paint)
      block(point,front+3.96,1.16,cabinet,2.81,.093,1.054,nickel)
      block(point,front+2.58,.63,cabinet,.078,.82,.79,black)
      const trim={...point,closeTrim:true}
      for(let row=0;row<5;row++){
        const handle=.324+.153*row
        block(point,front+(detail?2.503:2.515),handle,cabinet,.052,.039,.67,nickel)
        if(detail)block(trim,front+2.535,handle-.024,cabinet,.012,.143,.768,slate)
      }
      if(detail){
        block(trim,front+2.583,1.071,cabinet,.024,.062,.862,black)
        block(trim,front+2.565,1.071,cabinet,.012,.038,.044,nickel)
        block(trim,front+2.556,1.071,cabinet,.006,.019,.006,black)
      }
      block(point,front+3.95,1.73,cabinet,1.63,.97,.16,slate)
      if(detail&&(section+opening)%2===0)diagnosticStation(point,front,cabinet,paint,opening?1:-1)
      block(point,front+4.02,2.916,cabinet,3.66,.43,.49,0x8c9397)
      for(let blade=-2;blade<=2;blade++)block(point,front+2.173,2.916+.069*blade,cabinet,.048,.034,.417,black)
      if((section+opening)%3===0)person(point,front+2.21,.033,along,1,paint,1)
    }
  }
  const fanClock={value:0}
  const curved=monza&&detail
  const propeller=new T.MeshLambertMaterial({vertexColors:curved,side:curved?T.DoubleSide:T.FrontSide})
  const vane=curved?coolingRotor():new T.BoxGeometry(.022,.731,.081)
  const lip=curved?new T.LatheGeometry([[.196,-.032],[.205,-.012],[.206,.006],[.211,.011],[.222,.011],[.227,.006],[.227,-.042],[.196,-.032]].map(([radius,height])=>new T.Vector2(radius,height)),32):null
  if(lip){lip.name='monza-trolley-rim';lip.userData.drawDistance=104}
  const duct=curved?new T.LatheGeometry([[.376,-.009],[.418,-.009],[.418,.062],[.412,.078],[.395,.086],[.376,.086],[.376,-.009]].map(([radius,height])=>new T.Vector2(radius,height)),36):null
  if(duct){duct.name='monza-cooling-duct';duct.userData.drawDistance=231}
  vane.userData.drawDistance=119
  propeller.onBeforeCompile=shader=>{
    shader.uniforms.fanClock=fanClock
    shader.vertexShader=`uniform float fanClock;\n${shader.vertexShader}`.replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
      float spin=fanClock*19.6;
      mat2 rotor=mat2(cos(spin),sin(spin),-sin(spin),cos(spin));
      objectNormal.yz=rotor*objectNormal.yz;`).replace('#include <begin_vertex>',`#include <begin_vertex>
      transformed.yz=rotor*transformed.yz;`)
  }
  function pitEquipment(point,front,paint,index,span){
    const east=front-1.25,ahead=index%2?-2.45:2.45,level=monza?.597:.603
    const color=wet?0x529bc8:[ivory,0xe3c64b,rosso][index%4%3]
    const trim=curved?{...point,closeTrim:true,terraceGroup:index<34?'monza-trolley-entry':'monza-trolley-exit'}:null
    const pitch=monza?Math.atan(point.grade):0
    contact(point,east,0,ahead,1.67,2.76)
    block(point,east,.195,ahead,.84,.084,1.77,slate)
    for(const along of [-1,1]){
      const edge=ahead+along*.859
      for(const side of [-1,1]){
        const corner=east+.31*side
        piece(post,structure,point,corner,.077,ahead+.719*along,.15,.074,.15,black,0,Math.PI/2)
        block(point,corner,.133,ahead+.719*along,.107,.102,.06,nickel)
        block(point,corner,.687,edge,.05,1.01,.052,paint)
        if(trim){
          piece(post,structure,trim,corner+.039*side,.077,ahead+.719*along,.064,.021,.064,nickel,0,Math.PI/2)
          piece(post,structure,trim,corner+.051*side,.077,ahead+.719*along,.031,.023,.031,slate,0,Math.PI/2)
          block(trim,corner,.264,edge,.091,.126,.092,nickel)
          block(trim,corner,1.14,edge,.083,.102,.087,slate)
        }
      }
      block(point,east,1.19,edge,.689,.059,.062,black)
      block(point,east+along*.271,.389,ahead,.058,.063,1.71,nickel)
      const face=ahead+along*(monza?.722:.719)
      piece(sidewall,rubber,point,east,level,face,1,1,1,wetRubber??color,along<0?Math.PI:0,0,pitch*along)
      piece(post,structure,point,east,level,face-.054*along,.448,.075,.448,black,0,0,Math.PI/2+pitch)
      for(let spoke=0;spoke<5;spoke++)block(point,east,level,face-.014*along,.446,.029,.03,nickel,spoke*Math.PI/5)
      piece(post,structure,point,east,level,face,.111,.091,.111,paint,0,0,Math.PI/2+pitch)
      if(trim){
        const fitting=(angle,radius,offset,width,depth,tint)=>{
          const rise=radius*Math.sin(angle),shift=offset*along*Math.cos(pitch)-rise*Math.sin(pitch)
          piece(post,structure,trim,east+radius*Math.cos(angle),level+rise/Math.cos(pitch),face+shift,width,depth,width,tint,0,0,Math.PI/2+pitch)
        }
        piece(lip,structure,trim,east,level,face,1,1,1,nickel,0,0,-along*Math.PI/2+pitch)
        fitting(0,0,.046,.078,.019,slate)
        for(let bolt=0;bolt<5;bolt++){
          const angle=bolt*Math.PI*.4
          fitting(angle,.043,.046,.014,.021,ivory)
        }
        const stem=index*1.64+along*1.49
        fitting(stem,.213,.013,.016,.047,black)
      }
    }
    for(let tyre=0;tyre<4;tyre++){
      const center=ahead+(tyre-1.5)*.369
      piece(wheel,tyreFinish,point,east,level,center,1,1,1,detailedTyres&&detail?0x393d42:0x1c2021,0,0,Math.PI/2+pitch)
      for(const strip of [-.045,.045])piece(tread,rubber,point,east,level,center+strip,1,.009,1,0x404347,0,0,Math.PI/2+pitch)
    }
    person(point,east-1.46,monza?.011:0,ahead,1,paint,2)
    const blower=-ahead,center=east-.45,hub=.501
    contact(point,center,0,blower,1.24,1.58)
    piece(post,structure,point,center,hub,blower,.834,.493,.834,paint,0,Math.PI/2)
    piece(fan,structure,point,center-.248,hub,blower,.756,.756,1,black,-Math.PI/2)
    if(curved){
      piece(vane,propeller,point,center-.276,hub,blower,1,1,1,0xffffff,0,0,index*.53)
      piece(duct,structure,point,center-.246,hub,blower,1,1,1,paint,0,Math.PI/2)
    }
    else for(let blade=0;blade<3;blade++)piece(vane,propeller,point,center-.266,hub,blower,1,1,1,nickel,0,0,blade*Math.PI/3)
    piece(post,structure,point,center-.291,hub,blower,.126,.103,.126,nickel,0,Math.PI/2)
    for(let wire=-5;wire<=5;wire++){
      const shift=.071*wire
      block(point,center-.317,hub,blower+shift,.014,2*Math.sqrt(.393**2-shift**2),.012,nickel)
    }
    for(const side of [-1,1]){
      const along=blower+side*.417
      block(point,center,monza?.0505:.046,along,.593,.079,.063,slate)
      block(point,center,.294,along,.075,.512,.062,nickel)
      piece(post,structure,point,center,hub,along,.129,.125,.129,black,0,0,Math.PI/2)
    }
    block(point,center,.933,blower,.098,.066,.316,slate)
    if(detail){
      const tower=blower-Math.sign(blower)*.84,base=center+.41
      contact(point,base,0,tower,1.04,1.06)
      for(let foot=0;foot<3;foot++){
        const angle=foot*Math.PI*2/3
        const lateral=base+.419*Math.cos(angle),along=tower+.419*Math.sin(angle)
        beam(point,[lateral,.063,along],[base,.462,tower],.053,nickel)
        piece(post,structure,point,lateral,monza?.0445:.039,along,.102,.067,.102,black)
      }
      piece(post,structure,point,base,1.047,tower,.07,monza?1.94:1.847,.07,nickel)
      piece(post,structure,point,base,1.782,tower,.084,.139,.084,black)
      block(point,base,2.017,tower,.071,.062,.857,black)
      for(const side of [-1,1]){
        const shift=tower+side*.234
        block(point,base,2.173,shift,.152,.263,.39,slate,.41)
        block(point,base-.081,2.137,shift,.038,.203,.334,ivory,.41,0,false,display)
      }
      piece(lampPlane,lightPool(),point,base-2.07,.043,tower,2.42,3.7,1,new T.Color().setScalar(wet?.56:.27),Math.PI/2,0,-Math.PI/2)
    }
    if(monza){
      const jamb=Math.sign(blower)*span/6
      block(point,center+.274,.373,blower,.094,.083,.098,black)
      block(point,front-.293,.321,jamb,.091,.182,.143,slate)
      block(point,front-.368,.321,jamb,.091,.078,.081,0xd4952b)
      const wire=step=>{
        const fraction=step/16,drop=Math.max(0,1-step/5),lift=Math.max(0,(step-11)/5)
        const across=center+.316+fraction*1.003,channel=front-5.86*74.5/512
        const drain=curved?.0075*Math.max(0,Math.min(1,(.272-Math.abs(across-channel))/.058)):0
        const height=.0205+.3525*drop*drop+.3005*lift*lift+drain
        const curve=.177*Math.sin(fraction*2*Math.PI)*Math.sign(blower)
        return [across,height,blower+(jamb-blower)*fraction+curve]
      }
      for(let segment=0;segment<16;segment++)beam(point,wire(segment),wire(segment+1),.019,black)
    }else{
      const cablePoint=phase=>[center+.18+phase*1.81,.049+.324*(1-phase)**11,blower+.38*Math.sin(phase*7.7)]
      for(let segment=0;segment<14;segment++)beam(point,cablePoint(segment/14),cablePoint((segment+1)/14),.018,black)
    }
  }
  function montrealPaddock(point,section,front,pitch){
    const length=15*pitch,edge=front-4.56,deep=5075/length,deck=3217/length
    const timber=0xcb985d,fascia=0x27323a,roof=13.24
    if(Math.abs(section)===7){
      block(point,front+8.5,1.54,0,17,6.27,pitch,stone,0,0,true)
      for(const base of [0,4.73]){
        block(point,front+6.3,base+2.04,0,14.42,3.76,pitch-.1,0x8eb5c2,0,0,false,glass)
        for(let frame=-4;frame<=4;frame++)block(point,front-.99,base+2.04,frame*pitch/8,.17,3.78,.14,fascia)
        for(const up of [.35,3.85])block(point,front-1.06,base+up,0,.42,.19,pitch,ivory)
      }
      flag(point,front-3.51,roof+.21,0,4.93)
    }
    for(const [floor,depth] of [[4.72,deck],[8.76,deep]]){
      block(point,edge+deep/2,floor,0,deep,.32,pitch+.06,stone,0,0,true)
      block(point,edge-.06,floor-.07,0,.19,.44,pitch+.07,fascia)
      block(point,edge-.187,floor+.12,0,.081,.07,pitch+.07,ivory)
      if(floor<6&&Math.abs(section)<7){
        const hall=15000*.3048**2/(13*pitch)
        block(point,edge+depth+hall/2,floor+2.02,0,hall,3.76,pitch,0x9bb9c4,0,0,false,glass)
        for(let frame=-4;frame<4;frame++)block(point,edge+depth-.07,floor+2.02,frame*pitch/8,.14,3.78,.084,nickel)
      }
      for(let post=-5;post<5;post++)block(point,edge+.21,floor+.75,post*pitch/10,.067,1.19,.065,nickel)
      for(const rise of [.42,.81,1.32])block(point,edge+.19,floor+rise,0,.07,.062,pitch,nickel)
      for(let row=0;row<3;row++){
        const rise=floor+.17+row*.246,across=edge+1.28+row*.91
        block(point,across,rise-.18,0,.96,.36,pitch,slate)
        decal(point,across,rise+.81,0,pitch-.66,1.62,crowd,1,0xd0cbbe)
      }
    }
    if(Math.abs(section)<=2){
      const garden=485/(5*pitch),rear=edge+deep+garden
      block(point,rear-garden/2,8.76,0,garden,.34,pitch+.06,stone,0,0,true)
      block(point,rear-garden/2,8.96,0,garden-.18,.11,pitch,0x769150)
      block(point,rear-.43,9.24,0,.86,.64,pitch,nickel)
      for(let planter=-5;planter<5;planter++){
        const bush=.86+.19*Math.sin(planter*23+section)
        block(point,rear-.41,9.57+bush/2,planter*pitch/10+.8,.91,bush,1.59,planter%2?0x546f41:0x496339)
      }
      for(const side of [-1,1]){
        block(point,rear-2.94,9.27,side*3.69,.72,.56,4.17,timber)
        block(point,rear-3.24,9.66,side*3.69,.12,.44,4.17,timber)
      }
    }
    block(point,edge+deep/2,roof,0,deep+2.2,.31,pitch+.06,ivory,0,0,true,roofMetal)
    block(point,edge-1.13,roof-.08,0,.19,.47,pitch+.05,fascia)
    for(const shift of [-pitch/4,pitch/4]){
      for(const across of [edge+4.34,edge+deep-2.08]){
        block(point,across,8.03,shift,.32,6.64,.32,ivory)
        for(const side of [-1,1])beam(point,[across,10.48,shift],[across,12.95,shift+side*3.8],.25,ivory)
      }
      block(point,edge+deep/2,roof-.42,shift,deep+1.92,.62,.34,timber)
    }
    for(let rib=-6;rib<6;rib++)block(point,edge+deep/2,roof-.23,rib*pitch/12,deep+1.79,.19,.103,timber)
    if([2,5].includes(Math.abs(section))){
      for(const shift of [-2.12,2.12])block(point,edge-.48,7.58,shift,1.39,2.23,.18,slate)
      block(point,edge-1.09,7.41,0,.58,3.73,6.69,black)
      decal(point,edge-1.4,7.41,0,6.41,3.47,feed.material,1)
    }
  }
  function pitHose(point,from,ahead,sign){
    const color=sign===1?black:rosso
    const inner=.075,outer=.53,half=(outer-inner)/2,tension=.07
    const arcLength=tension*Math.sinh(half/tension)
    const rise=Math.hypot(tension,arcLength)
    const position=step=>{
      const distance=(step/6-1)*arcLength
      const drop=rise-Math.hypot(tension,distance)
      return [from+drop*.18,3.536-drop,ahead+sign*(inner+half+tension*Math.asinh(distance/tension))]
    }
    let first=position(0)
    for(let segment=1;segment<=12;segment++){
      const last=position(segment)
      beam(point,first,last,.034,color)
      first=last
    }
    for(const shift of [inner,outer]){
      block(point,from,3.602,ahead+sign*shift,.094,.21,.11,slate)
      if(curved)piece(post,structure,point,from,3.498,ahead+sign*shift,.077,.073,.077,nickel)
    }
  }
  function pit(point,section,front,top,roofClear=true,paint=paints[teamIndex(section)],span){
    const index=section+32
    const lane=wall+1.31
    if(track.id==='FR3'&&section%2!==0)return
    if(index%3===1)pitEquipment(point,front,paint,index,span)
    else{
      const ahead=monza&&section===0?0:index%2?-3.32:2.17
      const slope=monza?Math.atan(point.grade):0
      const apronHeight=monza?.011:0
      person(point,front-2.32,apronHeight,ahead,1,paint,1)
      if(index%2)person(point,front-3.72,apronHeight,ahead+1.34,-1,paint,2)
      block(point,front-1.09,monza?.8075:.74,ahead,.94,monza?1.205:1.34,1.73,paint,0,0,true)
      contact(point,front-1.09,0,ahead,1.86,2.82)
      for(let drawer=0;drawer<5;drawer++){
        const height=.48+drawer*.19
        if(curved){
          block(point,front-1.568,height-.039,ahead,.024,.174,1.611,paint)
          block(point,front-1.587,height-.006,ahead,.017,.069,1.532,slate)
        }
        block(point,front-(curved?1.602:1.57),height,ahead,.038,.05,1.49,nickel)
      }
      block(point,front-1.11,1.46,ahead,1.05,0.13,1.86,black)
      block(point,front-0.83,2.23,ahead,0.12,1.47,1.74,paint)
      block(point,front-0.93,2.29,ahead,0.12,0.74,1.14,black)
      decal(point,front-1.001,2.29,ahead,1.06,0.63,feed.material,1)
      if(keyboard){
        const consolePoint={...point,closeTrim:true}
        block(consolePoint,front-.949,1.725,ahead,.122,.415,.117,slate)
        block(consolePoint,front-.973,1.552,ahead,.249,.054,.391,black)
        block(consolePoint,front-1.314,1.544,ahead,.216,.038,.568,black)
        piece(lampPlane,keyboard,consolePoint,front-1.314,1.565,ahead,.544,.194,1,0xffffff,-Math.PI/2,0,-Math.PI/2)
        block(consolePoint,front-1.042,2.677,ahead,.308,.035,1.207,slate)
        block(consolePoint,front-1.192,2.671,ahead,.026,.049,1.209,black)
        for(const sign of [-1,1]){
          const edge=ahead+sign*.582
          block(consolePoint,front-1.034,2.403,edge,.286,.514,.026,black)
          block(consolePoint,front-.902,2.216,ahead+sign*.741,.035,1.32,.114,slate)
          for(let slot=0;slot<9;slot++)block(consolePoint,front-.923,1.731+slot*.119,ahead+sign*.741,.019,.027,.081,black)
          block(consolePoint,front-1.494,1.548,ahead+sign*.641,.053,.052,.504,slate)
          block(consolePoint,front-1.279,1.548,ahead+sign*.888,.474,.052,.048,slate)
        }
        for(let light=0;light<3;light++)block(consolePoint,front-.996,1.951,ahead+.418+light*.043,.016,.012,.025,light===0?0x77e8b6:slate,0,0,false,light===0?display:structure)
      }
      for(const fore of [-1,1])for(const end of [-1,1]){
        const wheelAhead=ahead+fore*.727,axle=front-1.09+end*.36
        const level=monza?apronHeight+.0845/Math.cos(slope):.094
        piece(post,structure,point,axle,level,wheelAhead,.169,.078,.169,black,0,0,Math.PI/2+slope)
        if(curved){
          block(point,axle,.195,wheelAhead,.118,.024,.126,nickel)
          for(const side of [-1,1]){
            block(point,axle,.137,wheelAhead+side*.052,.067,.134,.016,nickel)
            piece(post,structure,point,axle,level,wheelAhead+side*.06,.038,.026,.038,slate,0,0,Math.PI/2+slope)
          }
        }else block(point,axle,.183,wheelAhead,.089,.147,.071,nickel)
      }
      for(const shift of [-1,1]){
        const stack=ahead+shift*1.42,rows=shift===1?3:4
        const compound=wetRubber??[ivory,0xe3c64b,rosso][(index+shift+3)%3]
        contact(point,front-1.29,0,stack,1.29,1.29)
        for(let row=0;row<rows;row++){
          const level=monza?apronHeight+(.167+row*.334)/Math.cos(slope):.168+row*.334,lateral=front-1.29+.018*Math.cos(row*21+index)
          const center=stack+.023*Math.sin(12*row+index)
          piece(wheel,tyreFinish,point,lateral,level,center,1,1,1,detailedTyres&&detail?0x393d42:0x232629,0,0,slope)
          for(const across of [-.037,.033])piece(tread,rubber,point,lateral,level+across/Math.cos(slope),center-across*Math.sin(slope),1,.004,1,0x3a3b3b,0,0,slope)
          if(row===rows-1)piece(sidewall,rubber,point,lateral,level+.168/Math.cos(slope),center-.168*Math.sin(slope),1,1,1,compound,0,0,slope-Math.PI/2)
        }
      }
      block(point,front-2.74,3.75,ahead,5.49,0.19,0.51,paint,0,0,true)
      beam(point,[front-0.21,4.44,ahead],[front-5.08,3.8,ahead],0.048,slate)
      block(point,front-5.42,3.53,ahead,0.15,0.42,0.55,black)
      block(point,front-3.71,3.64,ahead,3.18,0.033,0.135,ivory,0,0,false,display)
      if(monza){
        block(point,front-.21,4.098,ahead,.192,.86,.285,slate)
        block(point,front-.21,4.456,ahead,.49,.072,.536,nickel)
        block(point,front-4.84,3.714,ahead,.141,.106,1.235,nickel)
        if(curved)for(const side of [-1,1]){
          const pivot=ahead+side*.207
          for(const end of [-1,1])piece(post,structure,point,front-.21+end*.177,4.415,pivot,.046,.043,.046,slate)
          beam(point,[front-4.39,3.756,pivot],[front-4.84,3.714,ahead+side*.558],.044,slate)
        }
      }
      for(const sign of [-1,1]){
        const from=front-4.84,across=0.53*sign
        if(monza){pitHose(point,from,ahead,sign);continue}
        for(let segment=0;segment<12;segment++){
          const arc=step=>[from+Math.sin(Math.PI*step/12)*0.166,3.64-0.84*Math.sin(Math.PI*step/12),ahead+across*step/12]
          beam(point,arc(segment),arc(segment+1),0.034,sign===1?black:rosso)
        }
        block(point,from,3.58,ahead+across,0.094,0.21,0.11,slate)
      }
      for(const shift of [-1,1]){
        block(point,front-3.75,0.033,ahead+shift*1.98,4.82,0.03,0.081,0xdeca6d)
        block(point,front-4.54,0.033,ahead+shift*1.34,0.093,0.03,1.1,ivory)
      }
    }
    if(index%3===0){
      person(point,lane+1.06,0,-2.15,-1,paint,2)
      block(point,lane,0.88,0,1.42,1.86,6.31,slate)
      if(monza){
        block(point,lane-.745,1.4175,0,.08,.763,2.155,black)
        for(const sign of [-1,1]){
          block(point,lane-.735,1.4175,sign*2.101,.069,.763,2.032,paint)
          if(detail)for(const height of [1.112,1.714]){
            for(const end of [-1,1])piece(post,structure,point,lane-.776,height,sign*2.101+end*.911,.044,.029,.044,nickel,0,Math.PI/2)
          }
        }
      }
      block(point,lane,2.94,0,2.24,0.26,6.92,paint,0,0,true)
      for(const shift of [-2.92,-0.97,0.97,2.92])block(point,lane-0.63,2.31,shift,0.083,1.28,0.093,nickel)
      if(monza){
        block(point,lane-.457,2.232,0,.112,.097,6.021,slate)
        for(const shift of [-2.92,-.97,.97,2.92])block(point,lane-.524,2.232,shift,.304,.172,.121,black)
      }
      for(const shift of [-2,0,2]){
        block(point,lane-0.6,2.22,shift,0.21,0.73,1.71,black)
        const panel=pitMonitors&&shift?(shift<0?pitMonitors.positions:pitMonitors.tyres):feed.material
        decal(point,lane-(monza?.709:.733),2.23,shift,1.52,0.627,panel,1)
        if(curved){
          block(point,lane-.754,2.579,shift,.231,.055,1.779,slate)
          for(const side of [-1,1])block(point,lane-.733,2.229,shift+side*.848,.188,.718,.046,slate)
          block(point,lane-.712,1.893,shift-.74,.021,.013,.049,0x63eba3,0,0,false,display)
          block(point,lane-.415,2.181,shift,.131,.264,.223,nickel)
        }
      }
      block(point,lane-1.14,2.87,0,0.092,0.18,6.81,ivory)
      if(index%2===0){
        if(monza){
          const center=lane-.252,along=1.87
          for(const edge of [-1,1])for(const end of [-1,1]){
            const mount=center+edge*.521,station=along+end*.504
            block(point,mount,3.094,station,.192,.048,.201,slate)
            block(point,mount,3.619,station,.091,1.028,.093,nickel)
            if(detail)beam(point,[mount,3.143,station],[mount,4.075,along-end*.504],.041,slate)
          }
          block(point,center,4.166,along,1.279,.105,1.251,slate)
          camera(point,center,4.2185,along,-1)
        }else camera(point,lane,3.08,1.87,-1)
      }
    }
    if(roofClear)pitRoof(point,section,front,top)
    if(monza&&index%3===0)return lane-.789
  }
  function pitRoof(point,section,front,top){
    const index=section+32
    if(track.id==='FR3'&&Math.abs(section+.5)<6.5)return
    if(['AR','BR2','GB','US4','US6','US2','US3','ZA','PT2','CA','AT','SG','MY','FR'].includes(track.id)||track.id==='FR2'&&Math.abs(section+.5)<1||track.id==='NL'&&top<5)return
    const pressBox=monza&&pressSections.includes(section)
    if(!pressBox&&(index%4===1||index%5===2)){
      const center=monza?front+1.32:front-1.64
      block(point,center,top+0.88,2,2.31,1.74,4.43,0x909ca4,0,0,true)
      for(const shift of [0.97,3.04]){
        piece(fan,structure,point,center-1.18,top+0.96,shift,1.29,1.29,1,slate,-Math.PI/2)
        for(let blade=0;blade<4;blade++)block(point,center-1.24,top+0.96,shift,0.05,1.22,0.087,nickel,0,blade*Math.PI/4)
        if(monza){
          block(point,center,top+.022,shift,2.475,.044,.384,slate)
          if(detail){
            piece(post,structure,point,center-1.273,top+.96,shift,.188,.049,.188,ivory,0,Math.PI/2)
            for(let rib=-4;rib<=4;rib++)block(point,center-1.31,top+.96+rib*.13,shift,.026,.028,1.31,nickel)
          }
        }
      }
      block(point,center+2.61,top+0.52,2,3.03,1.04,1.48,nickel)
    }
    if(monza&&section%3===0){
      const pole=front-3.51,base=top+.83-1.07*Math.tan(canopyTilt)+.161/Math.cos(canopyTilt)
      const socket=base+.08/Math.cos(canopyTilt)
      block(point,pole,base,-4.24,.482,.16,.468,slate,canopyTilt)
      piece(post,structure,point,pole,socket+.254,-4.24,.194,.536,.194,nickel)
      flag(point,pole,socket,-4.24,5.71)
    }else if(!monza&&section%2===0)flag(point,front-3.51,top,-4.24,5.71)
    if(!monza)return
    if(pressBox){
      const height=top+1.72
      block(point,front-1.02,height,0,6.22,3.44,bay+0.05,0xb6cecd,0,0,true,glass)
      block(point,front-1.74,height+1.96,0,8.66,0.31,bay+0.32,ivory,0.081,0,true)
      for(let pane=-3;pane<=3;pane++)block(point,front-4.18,height,pane*bay/6,0.17,3.44,0.13,slate,-0.02)
      block(point,front-1.02,top+3.44,0,6.29,.66,bay+.092,slate,.081)
      const platform=height+2.038
      block(point,front-4.78,platform-.138,2.82,1.657,.276,1.602,nickel)
      camera(point,front-4.78,platform,2.82,-1)
      decal(point,front-4.66,top-0.17,0,11.77,1.43,section===1?timer:nameplate,1)
    }
  }
  function podium(point){
    const front=wall+8.17,balcony=wall-1.87,floor=8.12,radius=2.81
    const curve=new T.CylinderGeometry(2.86,2.86,1,40,1,false,Math.PI,Math.PI)
    const deck=new T.CylinderGeometry(2.9,2.86,1,40,1,true,Math.PI,Math.PI)
    const windscreen=new T.MeshPhysicalMaterial({color:0xb6d5dc,roughness:wet?.165:.115,metalness:.096,transparent:true,opacity:wet?.31:.24,side:T.DoubleSide,depthWrite:false})
    windscreen.name='monza-podium-glass'
    windscreen.forceSinglePass=true
    block(point,(front+balcony)/2,floor,0,front-balcony,0.42,5.73,ivory,0,0,true)
    piece(curve,structure,point,balcony,floor,0,1,.42,1,ivory,0,0,0,true)
    piece(deck,structure,point,balcony,floor-0.32,0,1,0.31,1,rosso)
    for(const offset of [-2.28,-.76,.76,2.28]){
      const span=front-balcony+Math.sqrt(2.8**2-offset**2),center=front-span/2
      block(point,center,floor-.353,offset,span,.362,.092,nickel)
      block(point,center,floor-.538,offset,span,.057,.26,ivory)
    }
    for(let cross=0;cross<7;cross++){
      const beamCenter=front-cross*1.61
      block(point,beamCenter,floor-.364,0,.086,.296,5.583,nickel)
      block(point,beamCenter,floor-.521,0,.165,.066,5.583,ivory)
      block(point,beamCenter-.17,floor-.237,0,.134,.066,3.31,ivory,0,0,false,display)
    }
    for(const side of [-1,1]){
      const rail=side*radius
      block(point,(front+balcony)/2,floor-0.3,rail,front-balcony,0.31,0.13,rosso)
      block(point,(front+balcony)/2,floor+0.78,rail,front-balcony,1.08,0.036,0xb2d4df,0,0,false,windscreen)
      block(point,(front+balcony)/2,floor+1.34,rail,front-balcony,0.081,0.1,ivory)
      for(let rung=0;rung<8;rung++){
        const across=balcony+rung*(front-balcony)/7
        block(point,across,floor+.777,rail,.074,1.147,.081,slate)
        block(point,across,floor+.251,rail,.169,.087,.136,nickel)
        if(detail)for(const level of [.339,1.193])block(point,across,floor+level,rail,.167,.072,.099,ivory)
      }
      const tie=[front+1.47,floor+6.66,rail]
      beam(point,[front+1.47,floor+0.17,rail],tie,0.29,ivory)
      for(const anchor of [balcony+0.61,balcony+4.1]){
        const foot=[anchor,floor+.11,rail]
        beam(point,foot,tie,.073,nickel)
        beam(point,foot,[anchor+(tie[0]-anchor)*.084,floor+.66,rail],.119,slate)
        block(point,anchor,floor+.094,rail,.236,.35,.143,ivory)
        piece(post,structure,point,anchor,floor+.126,rail,.124,.196,.124,nickel,0,0,Math.PI/2)
      }
      beam(point,[front+1.47,floor+1.67,rail],[balcony+2.2,floor+0.12,rail],0.123,ivory)
    }
    const rim=(angle,level,reach=radius)=>[balcony-reach*Math.cos(angle),floor+level,reach*Math.sin(angle)]
    const interval=Math.PI/18,reach=radius*Math.cos(interval/2),chord=2*radius*Math.sin(interval/2)
    for(let section=0;section<18;section++){
      const angle=(section-9)*interval,next=angle+interval
      const center=(angle+next)/2
      piece(lampPlane,windscreen,point,...rim(center,.78,reach),chord-.006,1.08,1,0xb6dce4,-Math.PI/2-center)
      if(section&&section%2===0){
        beam(point,rim(angle,0.15),rim(angle,1.34),0.054,nickel)
        block(point,...rim(angle,.273),.098,.221,.097,ivory)
      }
      if(detail&&section)for(const level of [.32,1.222]){
        piece(box,structure,point,...rim(angle,level),.127,.057,.048,slate,-Math.PI/2-angle)
        for(const shift of [-.014,.014])piece(post,structure,point,...rim(angle+shift,level,radius+.029),.032,.021,.032,nickel,-Math.PI/2-angle,0,Math.PI/2)
      }
      beam(point,rim(angle,.242),rim(next,.242),.062,slate)
      for(const height of [0.72,1.34])beam(point,rim(angle,height),rim(next,height),0.059,ivory)
    }
    block(point,balcony+3.78,floor+1.64,0,0.144,2.93,5.21,slate)
    decal(point,balcony+3.69,floor+2.08,0,5.18,1.11,nameplate,1)
    for(const [step,height] of [[-1.4,0.43],[0,0.72],[1.4,0.28]]){
      block(point,balcony+2.54,floor+.21+height/2,step,1.27,height,1.352,slate)
      block(point,balcony+2.54,floor+0.232+height,step,1.27,0.084,1.352,rosso)
    }
    for(const sign of [-1,1]){
      const depth=sign*1.52
      block(point,balcony-.37,floor+.318,depth,1.247,.216,1.255,slate)
      camera(point,balcony-.37,floor+.426,depth,sign)
    }
  }
  function control(point){
    const center=wall+8.44
    const radial=(radius,phase,level)=>[center+radius*Math.cos(phase),level,radius*Math.sin(phase)]
    piece(post,structure,point,center,9.47,0,7.05,20.8,7.05,stone,0,0,0,true)
    for(let flute=0;flute<12;flute++){
      const phase=flute*Math.PI/6
      block(point,center+3.52*Math.cos(phase),8.61,3.52*Math.sin(phase),0.43,17.69,0.43,ivory)
      beam(point,radial(3.51,phase,11.89),radial(5.81,phase,14.82),.28,slate)
      if(flute%2===0){
        for(const side of [-1,1])beam(point,radial(3.51,phase,12.08),radial(5.81,phase+side*Math.PI/6,14.82),.12,nickel)
      }
      block(point,...radial(5.81,phase,14.729),.373,.116,.372,slate)
    }
    for(let floor=0;floor<3;floor++){
      const width=11.33+floor*1.56,up=16.63+floor*3.51
      piece(post,structure,point,center,up,0,width,3.28,width,0xc3d5dc,0,0,0,true,glass)
      piece(post,structure,point,center,up-1.64,0,width+1.27,0.44,width+1.27,ivory,0,0,0,true)
      for(let pane=0;pane<12;pane++){
        const phase=pane*Math.PI/6
        block(point,center+width*0.5*Math.cos(phase),up,width*0.5*Math.sin(phase),0.129,3.29,0.129,slate)
        if(!detail)continue
        const end=phase+Math.PI/6,mid=phase+Math.PI/12
        const edge=width*.5+.491
        block(point,...radial((width*.5+.052)*Math.cos(Math.PI/12),mid,up),.087,3.26,.089,nickel)
        for(const level of [-.91,.78])beam(point,radial(width*.5+.052,phase,up+level),radial(width*.5+.052,end,up+level),.075,ivory)
        beam(point,radial(edge,phase,up-1.42),radial(edge,end,up-1.42),.093,rosso)
        beam(point,radial(edge,phase,up-1.26),radial(edge,end,up-1.26),.062,ivory)
        block(point,...radial(edge,phase,up-1.333),.094,.218,.092,nickel)
      }
    }
    piece(post,structure,point,center,25.47,0,16.12,0.62,16.12,ivory,0,0,0,true)
    piece(post,structure,point,center,25.16,0,16.25,0.16,16.25,rosso)
    for(let rail=0;rail<24;rail++){
      const phase=rail*Math.PI/12,next=phase+Math.PI/12
      block(point,...radial(7.48,phase,26.38),.083,1.23,.083,slate)
      for(const level of [26.31,26.95])beam(point,radial(7.48,phase,level),radial(7.48,next,level),.072,ivory)
    }
    for(const offset of [-1.36,1.36]){
      for(const end of [-1,1])block(point,center+offset,25.841,3.18+end*.764,2.258,.122,.139,slate)
      block(point,center+offset,26.497,3.18,2.17,1.19,1.91,nickel,0,0,true)
      block(point,center+offset,27.135,3.18,1.87,.097,1.68,slate)
      if(detail)for(let vent=-5;vent<=5;vent++)block(point,center+offset+vent*.164,27.204,3.18,.074,.061,1.72,ivory)
    }
    block(point,center,14.78,-6.52,10.11,1.35,0.55,slate)
    decal(point,center,14.78,-6.82,10.11,1.35,timer,0)
    for(const shift of [-2.5,0,2.5]){
      const mast=shift===0?11:6.3
      const axis=center+shift
      piece(post,structure,point,axis,25.75+mast/2,0,0.182,mast,0.182,ivory)
      block(point,axis,25.872,0,.659,.184,.653,slate)
      piece(post,structure,point,axis,26.106,0,.293,.31,.293,nickel)
      piece(post,structure,point,axis,25.45+mast,0,.268,.157,.268,nickel)
      for(const direction of [-1,1]){
        const shift=5.87*direction
        block(point,axis,25.846,shift,.391,.132,.389,slate)
        block(point,axis,25.978,shift,.112,.192,.177,nickel)
        const first=[axis,25.45+mast,0],last=[axis,25.996,shift]
        beam(point,first,last,.051,slate)
        if(detail){
          const position=ratio=>[axis,last[1]+(first[1]-last[1])*ratio,shift*(1-ratio)]
          beam(point,position(.054),position(.098),.085,nickel)
          for(const fraction of [.054,.098])beam(point,position(fraction-.003),position(fraction+.003),.107,slate)
        }
      }
      block(point,center+shift,25.75+mast,0,0.28,0.35,0.28,rosso)
    }
    block(point,center-4.53,25.873,2.61,.457,.186,.452,nickel)
    flag(point,center-4.53,25.966,2.61,5.23)
    block(point,center-3.65,25.872,-4.02,1.27,.184,1.317,nickel)
    camera(point,center-3.65,25.964,-4.02,-1)
  }
  function parkLamp(point,side){
    const mast=side*(wall+.78),lamp=side*(wall-.52),pitch=side*.29
    const trim={...point,closeTrim:true}
    terraceSupport()
    piece(support,structure,point,mast,4.31,0,.169,11.891,.171,nickel)
    block(point,mast,.052,0,.391,1.978,.413,stone)
    block(point,mast,10.077,0,.258,.381,.262,slate)
    beam(point,[mast,10.045,0],[lamp,10.309,0],.147,nickel)
    block(point,lamp,10.218,0,.71,.217,1.388,slate,pitch)
    const inset=(across,level,along,width,height,span,paint)=>{
      const edge=lamp+across*Math.cos(pitch)-level*Math.sin(pitch),up=10.218+across*Math.sin(pitch)+level*Math.cos(pitch)
      block(height<.03?trim:point,edge,up,along,width,height,span,paint,pitch)
    }
    inset(0,-.124,0,.582,.036,1.238,wet?0x9cabb5:0xe6e5d9)
    if(!detail)return
    for(const end of [-1,1]){
      inset(end*.317,-.135,0,.051,.082,1.328,nickel)
      inset(0,-.137,end*.643,.676,.084,.048,nickel)
      beam(trim,[mast,9.39,0],[lamp+side*.413,10.212,end*.06],.068,slate)
    }
    for(let row=-3;row<=3;row++)inset(0,-.15,row*.156,.579,.021,.013,slate)
    block(trim,mast+side*.136,1.481,0,.142,.478,.291,slate)
    block(trim,mast+side*.214,1.478,0,.023,.424,.247,nickel)
    block(trim,mast+side*.238,1.531,0,.026,.149,.038,black)
    for(const height of [1.214,1.768,5.213,8.562])block(trim,mast,height,0,.204,.044,.204,slate)
    block(trim,mast+side*.098,5.804,0,.019,8.208,.022,black)
  }
  let marshalNumber=0
  function stationNumber(point,side){
    const trim={...point,closeTrim:true}
    const edge=side*(wall+3.91),level=4.192,along=-1.628
    block(trim,edge,level,along,.779,.593,.079,ivory)
    block(trim,edge,level+.257,along-.045,.771,.061,.021,rosso)
    const segments=[119,36,93,109,46,107,123,37,127,111]
    const label=String(++marshalNumber).padStart(2,'0')
    for(let digit=0;digit<2;digit++){
      const pattern=segments[Number(label[digit])],center=edge+(digit-.5)*.286
      for(let bit=0;bit<7;bit++){
        if(!(pattern&(1<<bit)))continue
        const vertical=bit%3!==0,across=vertical?bit%3===1?-.095:.095:0
        const rise=vertical?bit<3?.092:-.092:(1-bit/3)*.184
        block(trim,center+across,level-.023+rise,along-.048,vertical?.043:.197,vertical?.177:.037,.019,black)
      }
    }
  }
  function marshals(point,side){
    if(monza){
      terraceSupport()
      const edge=distance=>side*(wall+distance)
      const fixture=(distance,level,along,width,height,span,color,casts=false)=>block(point,edge(distance),level,along,width,height,span,color,0,0,casts)
      fixture(3.31,2.196,0,2.996,.228,3.324,stone,true)
      fixture(3.31,4.552,0,3.29,.164,3.659,rosso,true)
      if(detail)stationNumber(point,side)
      for(const end of [-1,1])fixture(4.52,3.39,end*1.005,.091,2.16,1.11,slate)
      fixture(4.52,4.381,0,.091,.178,.908,slate)
      fixture(1.968,2.796,0,.069,.966,3.122,slate)
      fixture(1.942,3.31,0,.114,.076,3.218,ivory)
      for(const end of [-1,1]){
        const along=end*1.531
        for(const distance of [1.968,4.52]){
          piece(support,structure,point,edge(distance),1.231,along,.204,6.478,.209,nickel)
          fixture(distance,2.008,along,.323,.152,.326,slate)
        }
        fixture(3.251,2.61,along,2.546,.59,.07,slate)
        for(const height of [3.31,4.442])fixture(3.251,height,along,2.547,.091,.123,ivory)
        if(detail){
          beam(point,[edge(1.968),.73,along],[edge(4.52),1.998,along],.067,slate)
          beam(point,[edge(4.52),.73,along],[edge(1.968),1.998,along],.067,slate)
          fixture(3.251,3.098,along,2.54,.055,.061,nickel)
          fixture(3.251,2.728,along+end*.051,2.454,.09,.036,rosso)
        }
      }
      for(const [band,paint] of [0x097353,ivory,rosso].entries())fixture(1.923,2.984,(band-1)*.976,.028,.193,.976,paint)
      if(detail){
        const trim={...point,closeTrim:true}
        const fitting=(distance,level,along,width,height,span,color)=>block(trim,edge(distance),level,along,width,height,span,color)
        fitting(3.989,2.729,.819,.752,.838,.902,black)
        for(const height of [2.35,3.12])fitting(3.989,height,.819,.788,.056,.921,nickel)
        fitting(4.252,4.986,1.283,.057,.884,.058,slate)
        fitting(4.252,4.654,1.283,.183,.116,.191,nickel)
        for(let row=0;row<10;row++)fitting(4.973,2.196-row*.289,0,.103,.042,.619,nickel)
        for(const end of [-1,1]){
          fitting(4.973,1.223,.308*end,.061,4.228,.061,ivory)
          fitting(4.881,2.196,.308*end,.264,.071,.071,slate)
          fitting(4.741,3.291,.348*end,.533,.071,.224,slate)
        }
      }
      for(const shift of [-.65,.67])person(point,edge(2.576),2.314,shift,-side,0xe86126,shift<0?0:2)
      return
    }
    for(const shift of [-0.65,0.67])person(point,side*(wall+2.22),2.31,shift,-side,0xe86126,shift<0?0:2)
  }
  function screen(sim){
    fanClock.value=sim.clock??0
    if(apron?.userData.rainClock)apron.userData.rainClock.value=fanClock.value
    feed.update(sim)
    pitMonitors?.update(sim)
  }
  return {tribune,terrace,stairs,pit,loadingBay,serviceBay,estorilTechnical,castelletAnnex,neversSuites,highveldDeck,walkway,control,marshals,parkLamp,canopy,sakhirSuites,trioval,paperclip,glenPits,lagunaPits,motodrom,classicPits,harbourPits,eifelStand,enduranceSeats,enduranceStand,cornicheStand,floodlights,marinaLights,marinaSuite,plazaSuite,monzaBox,montrealPaddock,podium,flag,contact,person,camera,deckLights,cloth,wind:cloth.wind,screen,screenFace:feed.material,fans,crew,aimCar}
}
