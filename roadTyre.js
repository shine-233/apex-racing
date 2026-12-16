import * as T from 'three'
import {contactPatch} from './wheelSurface.js'
import {rallyTreads} from './wheelFitment.js'

const markings=new WeakMap()
const users=new WeakMap()

function attachMap(compound,map){
  const previous=compound.map
  if(previous===map)return
  if(previous){
    const count=users.get(previous)-1
    if(count)users.set(previous,count)
    else{
      users.delete(previous)
      previous.dispose()
    }
  }
  if(map)users.set(map,(users.get(map)??0)+1)
  compound.map=compound.bumpMap=map
}
const width=2048,height=512
const radial={ribs:[-0.55,-0.17,0.18,0.57],depth:0.007}
const sportContact={ribs:[-0.56,-0.21,0.128,0.473],depth:0.007}
const pZero={ribs:[-0.55,-0.143,0.265],depth:0.007,halfGap:0.0045}
const re070={ribs:[-0.525,-0.165,0.184],depth:0.007,halfGap:0.0045}
const s001={ribs:[-0.508,-0.211,0.093,0.394],halfGaps:[0.0015,0.004,0.004,0.0035],depth:0.007}
const s005={ribs:[-0.443,-0.152,0.14,0.445],halfGaps:[0.0045,0.0045,0.004,0.0045],depth:0.007}
const p7={ribs:[-0.515,-0.191,0.155,0.468],halfGaps:[0.0025,0.004,0.0045,0.002],depth:0.007}
const sp5000={ribs:[-0.469,-0.121,0.121,0.469],halfGaps:[0.0025,0.00275,0.00275,0.0025],depth:0.007}
const asphaltRA={ribs:[-0.476,0.041],halfGaps:[0.00275,0.00275],depth:0.0053}
const p7Corsa={ribs:[-0.555,-0.026,0.502],halfGaps:[0.00425,0.00225,0.00175],depth:0.0053}
const rallyLabels={40:'235/40  R18',41:'235/40  R18',42:'255/50  R16  89W',43:'235/40  R17  80W'}
const allSeason4={ribs:[-0.439,-0.133,0.164,0.45],halfGaps:[0.005,0.00475,0.00425,0.00375],depth:0.007}
const fr740={ribs:[-0.473,-0.149,0.149,0.473],halfGaps:[0.00275,0.00225,0.00225,0.00275],depth:0.007144}
const eagleF1={ribs:[-0.39,-0.215,-0.046,0.125,0.495],halfGaps:[0.0035,0.003,0.003,0.00275,0.00225],depth:0.007}
const potenzaSport={ribs:[-0.528,-0.203,0.128,0.436],halfGaps:[0.004,0.0045,0.0045,0.00375],depth:0.007}
const nismoFront={ribs:[-0.54,-0.183,0.158],depth:0.007}
const nismoRear={ribs:[-0.556,-0.228,0.072,0.347],depth:0.007}
const corsa={ribs:[-0.546,-0.164,0.277],depth:0.0053}
const trofeo={ribs:[-0.548,-0.179,0.175],depth:0.0045}
const trofeoR={ribs:[-0.55,-0.195,0.204],depth:0.0045}
const biCompound={ribs:[-0.497,-0.152,0.159,0.448],halfGaps:[0.00375,0.004,0.00275,0.00125],depth:0.007}
const superSport={ribs:[-0.471,-0.153,0.158,0.425],halfGaps:[0.0045,0.005,0.004,0.00125],depth:0.007}
const pz4Elect={ribs:[-0.493,-0.182,0.15,0.449],halfGaps:[0.0048,0.005,0.0045,0.002],depth:0.007}
const trackDay={ribs:[-0.485,-0.157,0.173],halfGaps:[0.00275,0.003,0.0025],depth:0.0053}
const qualifying={ribs:[-0.482,-0.155,0.129],halfGaps:[0.0035,0.0035,0.00125],depth:0.0045}
const rowAt=position=>238+position*215
const wearStations=8
const wearHeight=0.0016
const wearPlateau=0.0037,wearBase=0.006
const floorWidth=(pattern,index)=>(pattern.halfGaps?.[index]??pattern.halfGap??0.003)
const narrowDrains=[47,118],wideDrains=[41,104,140]
const slickLabels={slick:'DRY   GT3',prototype:'ENDURANCE',historic:'RACING   DRY'}
const pilot4s='MICHELIN   PILOT SPORT 4S'
const pilotSlot=index=>(index+0.375+Math.sin(index*Math.PI/4)*0.126)*width/64
const electSlot=index=>(index+0.084*Math.sin(index*Math.PI/4))*width/64
const acousticSlot=index=>(index+Math.sin(index*Math.PI/3)*0.063)*width/72
const slotRings=[[-3.7,0],[-2.45,0.04],[-1.25,1],[1.25,1],[2.45,0.04],[3.7,0]]
const patterns=new Map([
  ['MICHELIN   PILOT SUPER SPORT',superSport],
  ['BRIDGESTONE   POTENZA RE070',re070],
  ['MICHELIN   PILOT SPORT CUP 2 R',qualifying],['MICHELIN   PILOT SPORT CUP 2',trackDay],
  ['CONTINENTAL   SPORTCONTACT 7',sportContact],['PIRELLI   P ZERO',pZero],['PIRELLI   P ZERO CORSA',corsa],
  ['PIRELLI   P ZERO TROFEO RS ELECT',trofeo],['PIRELLI   P ZERO TROFEO RS',trofeo],['PIRELLI   P ZERO TROFEO R',trofeoR],[pilot4s,biCompound],
  ['PIRELLI   P ZERO PZ4 ELECT',pz4Elect],['BRIDGESTONE   POTENZA SPORT',potenzaSport],['BRIDGESTONE   POTENZA S001',s001],
  ['BRIDGESTONE   POTENZA S005',s005],['PIRELLI   CINTURATO P7',p7],['DUNLOP   SP SPORT 5000',sp5000],['PIRELLI   P ZERO RA',asphaltRA],
  ['MICHELIN   PILOT SPORT ALL SEASON 4',allSeason4],['FIRESTONE   FR740',fr740],['PIRELLI   P7 CORSA CLASSIC D5',p7Corsa],
  ['GOODYEAR   EAGLE F1',eagleF1]
])
export const roadPatterns=[radial,nismoFront,nismoRear,...new Set(patterns.values())]
const roadMarkings={
  23:['MICHELIN   PILOT SPORT CUP 2','ZR','(99Y)','(108Y)'],
  24:['MICHELIN   PILOT SPORT CUP 2 R','ZR'],
  25:['PIRELLI   P ZERO TROFEO R','ZR','(93Y)','(104Y)'],
  26:['MICHELIN   PILOT SPORT CUP 2','ZR','(99Y)','(108Y)'],
  27:['MICHELIN   PILOT SPORT CUP 2','ZR','(99Y) BG2','(107Y) BG2'],
  28:['PIRELLI   P ZERO CORSA','ZR','(93Y)','(106Y)'],
  29:['MICHELIN   PILOT SPORT CUP 2','ZR','(95Y)','(104Y)'],
  30:['PIRELLI   P ZERO CORSA','ZR','(92Y)','(107Y)'],
  31:['GOODYEAR   EAGLE F1','ZR'],
  32:[pilot4s,'R'],
  33:['MICHELIN   PILOT SPORT CUP 2 R','ZR','(102Y)','(109Y)'],
  34:['PIRELLI   P ZERO','ZR','(88Y)','(105Y) XL F'],
  35:['BRIDGESTONE   POTENZA SPORT','ZRF','(99Y) XL','(111Y) XL'],
  36:['DUNLOP   SP SPORT MAXX GT600 DSST CTT','ZRF','101Y','104Y'],
  37:['MICHELIN   PILOT SUPER SPORT','ZR','(96Y) ★','(100Y) ★'],
  38:['BRIDGESTONE   POTENZA RE070','R','83Y','94Y'],
  39:['BRIDGESTONE   POTENZA S001','R','84W'],
  40:['PIRELLI   P ZERO RA','R'],
  41:['PIRELLI   P ZERO RA','R'],
  42:['PIRELLI   P7 CORSA CLASSIC D5','R'],
  43:['PIRELLI   P7 CORSA CLASSIC D5','R'],
  44:[pilot4s,'R','(100Y) ★','(99Y) ★'],
  45:['CONTINENTAL   SPORTCONTACT 7','ZR','(101Y) XL AO'],
  46:[pilot4s,'ZR','(100Y) TPC','(102Y) TPC'],
  47:['PIRELLI   P ZERO TROFEO RS','ZR'],
  48:['PIRELLI   P ZERO TROFEO RS ELECT','ZR','(101Y) XL NF0','(104Y) XL NF0'],
  49:[pilot4s,'R','(101Y) T1','(102Y) T1'],
  51:['PIRELLI   P ZERO PZ4 ELECT','ZR','103Y XL HN PNCS'],
  52:['PIRELLI   P ZERO','ZR'],
  53:['PIRELLI   P ZERO CORSA','ZR','XL'],
  54:['MICHELIN   PILOT SPORT ALL SEASON 4','R','111Y XL ACOUSTIC ROV','114Y XL ACOUSTIC ROV'],
  55:[pilot4s,'ZR','(93Y) DT1'],
  56:['BRIDGESTONE   POTENZA S005','R','91Y +'],
  57:['PIRELLI   CINTURATO P7','R','89Y ★'],
  58:['FIRESTONE   FR740','R','83H'],
  59:['DUNLOP   SP SPORT 5000','R','88V M+S'],
  60:['MICHELIN   PILOT SPORT CUP 2','ZR'],
  61:['MICHELIN   PILOT SPORT CUP 2','ZR']
}

function roadPattern(id,end,supplier){
  return id===36?(end?nismoRear:nismoFront):patterns.get(supplier)??radial
}

export function roadChannels(id,front,face,kind){
  if(kind==='prototype'||kind==='slick'){
    const bands=face>=0.16?wideDrains:narrowDrains
    return {centers:bands.map(row=>row/215),halfGap:4/215,depth:0.006,crown:0.0016,reach:face}
  }
  if(kind!=='road')return null
  const pattern=roadPattern(id,!front,roadMarkings[id]?.[0])
  const halfGap=(pattern.halfGap??0.003)/face
  return {pattern:roadPatterns.indexOf(pattern),reach:face,centers:pattern.ribs,halfGap,halfGaps:pattern.halfGaps?.map(value=>value/face),depth:pattern.depth}
}

function mould(maps,label,kind,supplier,pattern,radius,rainSide=0,wide=false){
  const {ribs}=pattern
  const key=[label,kind,supplier,radius,rainSide,rainSide&&wide].join('|')
  if(maps.has(key))return maps.get(key)
  const canvas=document.createElement('canvas')
  canvas.width=width;canvas.height=height
  const brush=canvas.getContext('2d'),pixels=brush.createImageData(width,height)
  const rgba=new Uint32Array(pixels.data.buffer,pixels.data.byteOffset,width*height)
  const palette=new Uint32Array(16),bytes=new Uint8ClampedArray(palette.buffer)
  let seed=718
  for(let row=0;row<height;row++){
    const tread=row>54&&row<422,bias=tread?2*Math.sin(row*2.7):0
    for(let index=0;index<palette.length;index++){
      const grain=index-7,value=tread?36+grain+bias:26+grain*0.42,offset=index*4
      bytes[offset]=value;bytes[offset+1]=value;bytes[offset+2]=value+2;bytes[offset+3]=255
    }
    for(let column=0;column<width;column++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      rgba[row*width+column]=palette[seed>>>28]
    }
  }
  brush.putImageData(pixels,0,0)
  function line(start,control,end,weight){
    brush.beginPath();brush.moveTo(...start);brush.quadraticCurveTo(...control,...end)
    brush.lineCap='round';brush.lineWidth=weight+2;brush.strokeStyle='#39393b';brush.stroke()
    brush.lineWidth=weight;brush.strokeStyle='#09090b';brush.stroke()
  }
  function taper(start,row,control,mid,tip,end,span){
    brush.beginPath();brush.moveTo(start-span,row)
    brush.quadraticCurveTo(control-span,mid,tip,end)
    brush.quadraticCurveTo(control+span,mid,start+span,row)
    brush.closePath()
    brush.lineWidth=1.4;brush.strokeStyle='#444447';brush.stroke()
    brush.fillStyle='#0b0b0e';brush.fill()
  }
  const pitch=width/56
  if(kind==='road'&&pattern===radial)for(let index=-2;index<=56;index++){
    const start=(index+Math.sin(index*Math.PI/2)*0.085)*pitch
    line([start,45],[start+6,83],[start+23,rowAt(ribs[0])],4.3)
    line([start+23,rowAt(ribs[0])],[start+34,146],[start+57,181],2.7)
    line([start+18,423],[start+20,390],[start+44,rowAt(ribs[3])],4.6)
    line([start+44,rowAt(ribs[3])],[start+57,331],[start+73,315],2.7)
    if(!(index%2))line([start,rowAt(ribs[1])],[start+8,218],[start+26,242],1.9)
  }
  if(kind==='road'&&pattern===eagleF1){
    const [inside,inner,center,outer,outside]=ribs.map(rowAt)
    for(let index=-1;index<=52;index++){
      const start=(index+0.065*Math.sin(index*Math.PI/2))*width/52
      line([start,47],[start+1,103],[start+18,inside],4.5)
      line([start+19,61],[start+18,88],[start+25,127],2.3)
      for(const row of [inside,inner,center]){
        line([start+18,row],[start+21,row+8],[start+26,row+14],2.2)
        line([start+4,row+36],[start+1,row+29],[start-1,row+24],2)
      }
      line([start+10,outer],[start+17,303],[start+19,outside],3.5)
      line([start+26,outer+13],[start+31,305],[start+33,outside-12],1.8)
      line([start+20,outside],[start+24,376],[start+15,426],4.4)
      line([start+37,outside+8],[start+43,370],[start+31,418],2.3)
    }
  }
  if(kind==='road'&&pattern===sportContact){
    const [inside,inner,outer,outside]=ribs.map(rowAt)
    for(let index=-2;index<=60;index++){
      const start=(index+Math.sin(2*Math.PI*index/5)*0.09)*width/60
      line([start,45],[start+4,82],[start+18,inside],4.2)
      line([start+18,inside],[start+29,inside+20],[start+46,inner-14],2.1)
      line([start+11,inner],[start+18,inner+19],[start+33,inner+31],1.8)
      line([start+7,outer],[start+14,outer+14],[start+32,outer+25],1.7)
      line([start+17,424],[start+11,392],[start+22,outside+26],3.2)
      line([start+22,outside+26],[start+25,outside+13],[start+34,outside+7],1.35)
    }
  }
  if(kind==='road'&&pattern===pZero){
    const [inside,center,outside]=ribs.map(rowAt)
    for(let index=-2;index<=54;index++){
      const start=(index+Math.sin(2*Math.PI*index/6)*0.064)*width/54
      line([start,44],[start+17,75],[start+15,inside],5.2)
      line([start+15,inside],[start+13,inside+41],[start+37,center-10],2.5)
      line([start+7,center],[start+17,center+7],[start+23,center+30],2.1)
      line([start+23,center+30],[start+26,outside-10],[start+48,outside],1.7)
      line([start+5,423],[start-2,388],[start+26,364],5.3)
      line([start+26,364],[start+40,351],[start+42,331],3.6)
      line([start+42,331],[start+43,313],[start+38,outside],1.8)
    }
  }
  if(kind==='road'&&pattern===potenzaSport){
    const [inside,inner,outer,outside]=ribs.map(rowAt)
    for(let index=-1;index<=60;index++){
      const start=(index+0.087*Math.sin(index*Math.PI/3))*width/60
      line([start+5,48],[start+9,76],[start+7,inside-13],5.9)
      for(const [shift,row,sign] of [[8,inside,1],[20,inner,-1],[7,inner,1],[21,outer,-1],[9,outside,-1]]){
        const origin=start+shift,tip=row+sign*20
        line([origin,row],[origin-1,row+sign*9],[origin-3,tip],1.15)
        line([origin-3,tip],[origin-3,tip+sign*3],[origin-5,tip+sign*7],1.15)
      }
      line([start+9,outside],[start+6,372],[start+12,424],4.7)
      line([start+9,outside+16],[start+6,373],[start+10,411],5.8)
      brush.beginPath();brush.moveTo(start+20,423);brush.lineTo(start+21,411)
      brush.lineTo(start+26,401);brush.lineTo(start+30,401)
      brush.lineTo(start+25,412);brush.lineTo(start+25,423);brush.closePath()
      brush.strokeStyle='#49494b';brush.lineWidth=1.1;brush.stroke()
      brush.fillStyle='#101114';brush.fill()
    }
  }
  if(kind==='road'&&pattern===s001){
    const [inside,inner,outer,outside]=ribs.map(rowAt)
    for(let index=-2;index<=60;index++){
      const start=(index+Math.sin(index*Math.PI/3)*0.09)*width/60
      line([start,45],[start+1,78],[start+9,inside-14],4.2)
      taper(start+17,inner,start+14,inner-12,start+10,inner-22,1.3)
      line([start+18,426],[start+17,388],[start+12,outside+39],4.6)
      if(index%2===0){
        line([start+7,inside-4],[start+10,inner-19],[start+43,inner],4.1)
        taper(start+51,inner,start+48,inner+5,start+42,inner+11,1.25)
        taper(start+44,outside,start+16,outside-34,start+4,outer+4,3)
      }
    }
    line([-2,outside+35],[width/2,outside+35],[width+2,outside+35],1.3)
  }
  if(kind==='road'&&pattern===s005){
    const [inside,inner,outer,outside]=ribs.map(rowAt)
    for(let index=-1;index<=60;index++){
      const start=(index+Math.sin(index*Math.PI/3)*0.072)*width/60
      line([start,47],[start+5,88],[start+9,inside],4.7)
      line([start+8,inside],[start+3,inside-9],[start+4,inside-16],1.9)
      line([start+17,inside],[start+12,inside+32],[start+7,inner],1.8)
      line([start+24,inner],[start+17,inner+37],[start+12,outer],1.8)
      line([start+16,outer],[start+11,outer+26],[start+5,outside],1.8)
      line([start+21,outside],[start+19,outside+43],[start+24,423],5.3)
      brush.fillStyle='#2b2b2d';brush.fillRect(start+19,outside+5,4,11)
    }
  }
  if(kind==='road'&&pattern===p7){
    const [inside,inner,outer,outside]=ribs.map(rowAt)
    for(let index=-2;index<=68;index++){
      const start=(index+Math.sin(index*Math.PI/2)*0.047)*width/68
      line([start,47],[start-1,80],[start+4,inside],4.4)
      line([start+4,inside-11],[start-11,inside-18],[start-11,inside-26],2)
      line([start-11,inside-26],[start-12,81],[start-13,56],2)
      line([start+5,inside],[start+8,inside+26],[start+10,inner],4.6)
      line([start+6,inside+18],[start-6,inside+19],[start-6,inside+28],2)
      line([start-6,inside+28],[start-4,inner-13],[start-4,inner],2)
      line([start+10,inner],[start+12,inner+24],[start+8,inner+32],1.8)
      line([start+8,inner+32],[start+6,inner+39],[start-9,outer],1.8)
      line([start+15,outer],[start+7,outer+20],[start-2,outside-26],1.8)
      line([start-2,outside-26],[start-6,outside-22],[start-5,outside],1.8)
      line([start+5,outside+15],[start+8,387],[start+23,422],4.8)
      line([start+5,outside+15],[start+18,outside+25],[start+19,outside+31],2)
      line([start+19,outside+31],[start+23,396],[start+37,422],2)
    }
  }
  if(kind==='road'&&pattern===sp5000){
    for(let index=-2;index<=66;index++){
      const start=(index+0.043*Math.sin(index*Math.PI/2))*width/64
      for(const sign of [-1,1]){
        const outer=rowAt(sign*ribs[3]),inner=rowAt(sign*ribs[2])
        const origin=start+(sign<0?9:0),cut=index%2===0
        line([origin,outer],[origin+sign*8,outer+sign*44],[origin+sign*18,outer+sign*83],3.9)
        line([origin+sign*18,outer+sign*83],[origin+sign*24,outer+sign*42],[origin+sign*32,outer],1.6)
        line([origin,outer],[origin-sign*9,outer-sign*28],[origin-sign*(cut?29:20),inner+sign*(cut?12:25)],cut?4.1:2.6)
        for(const shift of [1,16]){
          line([origin+shift,inner],[origin+shift-sign*12,inner+sign*41],[origin+shift-sign*20,outer],1.55)
        }
      }
      for(const shift of [0,16])line([start+shift,rowAt(ribs[1])],[start+shift-6,238],[start+shift-13,rowAt(ribs[2])],1.65)
    }
  }
  if(kind==='road'&&pattern===fr740){
    const [inside,inner,outer,outside]=ribs.map(rowAt)
    for(let index=-2;index<=72;index++){
      const start=(index+Math.sin(index*Math.PI/3)*0.082)*width/72
      for(const sign of [-1,1]){
        const edge=sign<0?inside:outside,shoulder=edge+sign*23
        const offset=start+(sign<0?0:14)
        line([offset,edge],[offset+2,shoulder],[offset+3,shoulder],2.55)
        line([offset+3,shoulder],[offset-1,shoulder+sign*28],[offset+2,shoulder+sign*68],3.55)
        line([offset+14,edge],[offset+16,shoulder],[offset+17,shoulder],1.85)
        line([offset+17,shoulder],[offset+13,shoulder+sign*28],[offset+15,shoulder+sign*68],2.25)
        line([offset+8,shoulder+sign*32],[offset+16,shoulder+sign*32],[offset+22,shoulder+sign*32],1.25)
        const innerEdge=sign<0?inner:outer
        for(const shift of [0,14]){
          line([offset+shift+9,edge],[offset+shift+4,edge-sign*33],[offset+shift-3,innerEdge],shift?1.95:3.25)
        }
        line([offset+1,edge-sign*11],[offset+4,edge-sign*21],[offset+9,edge-sign*33],1.45)
        line([offset+3,edge-sign*34],[offset+17,edge-sign*34],[offset+31,edge-sign*34],1.35)
      }
      line([start,inner],[start+6,238],[start+15,outer],3.05)
      line([start+14,inner],[start+20,238],[start+29,outer],1.9)
      line([start+13,238],[start+21,238],[start+30,238],1.3)
    }
    for(const row of [inside-23,outside+23])line([-2,row],[width/2,row],[width+2,row],1.8)
  }
  if(kind==='road'&&pattern===allSeason4){
    const [inside,inner,outer,outside]=ribs.map(rowAt)
    function lock(start,row,end){
      const center=row+22
      brush.beginPath();brush.moveTo(start,row);brush.lineTo(start+3,center-6)
      brush.bezierCurveTo(start+10,center-6,start+10,center+5,start+6,center+6)
      brush.lineTo(start+11,end)
      brush.moveTo(start+3,center-6);brush.bezierCurveTo(start-1,center-4,start,center+5,start+6,center+6)
      brush.lineWidth=1.15;brush.strokeStyle='#0a0a0b';brush.stroke()
    }
    for(let index=-2;index<=72;index++){
      const start=acousticSlot(index)
      line([start,47],[start-1,85],[start+6,inside],4.7)
      for(const offset of [10,18])line([start+offset,65],[start+offset,93],[start+offset+6,inside],2.5)
      line([start+5,inside-28],[start+18,inside-28],[start+27,inside-28],1.55)
      taper(start+5,inside,start+9,inside+14,start+15,inside+25,2.45)
      taper(start+6,inner,start+9,inner-8,start+14,inner-21,2.4)
      for(const offset of [14,22]){
        line([start+offset,inside],[start+offset+4,inside+17],[start+offset+10,inside+35],1.4)
        line([start+offset+10,inside+35],[start+offset+5,inner-13],[start+offset,inner],1.4)
      }
      line([start+3,inner],[start-2,inner+19],[start-11,outer-17],3.9)
      for(const offset of [12,21])line([start+offset,inner],[start+offset-6,inner+31],[start+offset-18,outer],2.5)
      taper(start+8,outside,start+4,outside-27,start-5,outer+17,2.6)
      taper(start+17,outside,start+11,outside-23,start+5,outer+18,1.75)
      lock(start+11,outer+3,outside)
      line([start+3,outside],[start+10,377],[start+12,428],4.5)
      taper(start+13,outside,start+17,371,start+21,411,2.25)
      lock(start+20,outside,411)
    }
  }
  if(kind==='road'&&pattern===p7Corsa){
    const [inside,center,outside]=ribs.map(rowAt)
    for(let index=-2;index<=48;index++){
      const start=(index+Math.sin(index*Math.PI/3)*0.065)*width/48
      line([start+12,44],[start+15,65],[start+12,76],4.1)
      line([start+12,76],[start+9,91],[start,inside],4.1)
      line([start,inside],[start-4,inside+19],[start-18,inside+41],4.5)
      line([start+15,center],[start+6,center-25],[start-4,center-38],4.1)
      for(const [row,offset] of [[center+29,0],[outside-29,25],[outside+33,18]]){
        const cut=start+offset
        line([cut,row-9],[cut+1.6,row],[cut+3.3,row+9],4.65)
        brush.fillStyle='#101114';brush.fillRect(cut+1,row-6,1.1,12)
      }
      for(const row of [92,165,204,248,291,387]){
        brush.fillStyle='#121215';brush.fillRect(start+17,row,1.7,1.7)
      }
    }
  }
  if(kind==='road'&&pattern===asphaltRA){
    for(let index=-1;index<=56;index++){
      const start=(index+0.5)*width/56,phase=index%2?1:-1
      for(const [row,half,shift] of [[86,15,0],[190,20,6],[301,phase>0?19:26,3],[377,16,9]]){
        const center=start+shift,lean=phase*3
        line([center-lean,row-half],[center,row],[center+lean,row+half],6.2)
        if((phase>0)===(row===377)){
          brush.strokeStyle='#333437';brush.lineWidth=2.3;brush.stroke()
        }
        brush.fillStyle='#121214'
        for(const side of [-1,1]){
          brush.fillRect(center+side*5,row-1,3,2)
          brush.fillRect(center+side*lean,row+side*(half+9),2,3)
        }
      }
    }
  }
  if(kind==='road'&&pattern===re070){
    const [inside,center,outside]=ribs.map(rowAt)
    for(let index=-1;index<=48;index++){
      const start=(index+0.063*Math.sin(index*Math.PI/3))*width/48
      line([start,46],[start+4,74],[start+15,inside],4.8)
      line([start+15,inside],[start+19,inside+16],[start+31,center-16],2.3)
      line([start+19,center],[start+27,center+12],[start+31,center+23],1.6)
      if(index%2===0){
        line([start+5,outside],[start+13,328],[start+26,363],3.6)
        line([start+26,363],[start+28,371],[start+29,380],1.5)
        line([start+42,424],[start+41,384],[start+37,357],3.9)
        line([start+37,357],[start+36,347],[start+32,340],1.6)
      }
    }
  }
  if(kind==='road'&&(pattern===nismoFront||pattern===nismoRear)){
    const front=pattern===nismoFront
    const [inside,inner,outer]=ribs.map(rowAt),outside=rowAt(ribs.at(-1))
    const blocks=front?32:52
    for(let index=-1;index<=blocks;index++){
      const start=(index+0.048*Math.sin(index*Math.PI/2))*width/blocks
      line([start,46],[start+5,76],[start+14,inside],front?2.7:3.8)
      line([start+10,inside],[start+12,inside+14],[start+(front?14:24),inner-(front?33:8)],front?1.6:2.4)
      line([start+16,inner],[start+17,inner+5],[start+16,inner+13],1.65)
      line([start+29,outer],[start+28,outer-7],[start+27,outer-14],1.65)
      if(!front)line([start+28,outer],[start+30,outer+13],[start+38,outside-16],1.8)
      line([start+5,424],[start-5,393],[start+4,368],3.1)
      line([start+4,368],[start+12,348],[start+14,outside+8],front?2.25:3.35)
      if(!front)line([start+21,379],[start+23,361],[start+29,353],1.6)
    }
  }
  if(kind==='road'&&pattern===corsa){
    const [inside,center,outside]=ribs.map(rowAt)
    brush.fillStyle='#11111331';brush.fillRect(0,outside,width,422-outside)
    for(let index=-1;index<=40;index++){
      const start=(index+Math.sin(2*Math.PI*index/5)*0.06)*width/40
      line([start+10,48],[start+7,78],[start+29,inside],4.8)
      line([start+29,inside],[start+37,inside+13],[start+65,center-11],2.3)
      line([start+10,421],[start+13,395],[start+29,376],3.4)
      line([start+29,376],[start+41,366],[start+44,352],2.1)
    }
  }
  if(kind==='road'&&(pattern===trofeo||pattern===trofeoR)){
    const [inside,center,outside]=ribs.map(rowAt)
    const short=pattern===trofeoR
    brush.fillStyle='#10101231';brush.fillRect(0,outside,width,422-outside)
    for(let index=-2;index<=48;index++){
      const start=(index+Math.sin(index*Math.PI/3)*0.07)*width/48
      line([start,48],[start+6,78],[start+29,inside],4.4)
      line([start+29,inside],[start+43,inside+15],[start+66,center-15],2.3)
      if(index%2===0){
        line([start+5,center],[start+29,center+34],[start+57,outside-16],1.8)
        line([start+3,422],[start+4,403],[start+25,375],3.1)
        if(!short)line([start+25,375],[start+37,358],[start+53,349],1.4)
      }
    }
  }
  if(kind==='road'&&pattern===biCompound){
    const [inside,inner,outer,outside]=ribs.map(rowAt)
    brush.fillStyle='#09091027';brush.fillRect(0,outside,width,422-outside)
    for(let index=-1;index<=64;index++){
      const start=pilotSlot(index)
      taper(start+11,50,start+3,86,start,inside-14,3.7)
      taper(start,inside+5,start-5,inside+16,start-10,inside+27,2.2)
      taper(start+10,inner-4,start+16,inner-17,start+21,inner-28,2.3)
      taper(start,inner+4,start-7,inner+19,start-13,inner+34,2.4)
      taper(start+15,outer-2,start+14,outer-8,start-9,outer-5,2.7)
      taper(start+3,outside-3,start+4,outside-19,start+8,outside-35,2.4)
      line([start+3,outside],[start-1,370],[start-1,387],4.6)
      line([start-2,368],[start-5,401],[start-2,423],5.1)
    }
  }
  if(kind==='road'&&pattern===pz4Elect){
    const [inside,inner,outer,outside]=ribs.map(rowAt)
    brush.fillStyle='#15151827';brush.fillRect(0,outside,width,422-outside)
    brush.fillStyle='#0b0c0d';brush.fillRect(0,rowAt(0.638)-1,width,2)
    for(let index=-2;index<=64;index++){
      const start=electSlot(index)
      line([start,45],[start+8,78],[start+9,inside-20],4.6)
      line([start+9,inside-20],[start+8,inside-10],[start+6,inside],1.5)
      line([start+7,inside],[start+6,inside+14],[start+12,inner],1.65)
      if(index%2===0){
        line([start+10,inner],[start+11,inner+11],[start+5,outer],1.5)
        line([start+8,outer],[start+7,outer+14],[start+12,outside],1.7)
        line([start+12,outside],[start+9,380],[start+4,423],5.3)
      }else{
        line([start+7,inner],[start+8,inner+12],[start+5,inner+24],1.65)
        line([start+10,outer],[start+12,outer+10],[start+10,outer+24],1.65)
        line([start+11,outside],[start+12,outside+18],[start+11,outside+33],1.7)
        line([start+7,388],[start+6,404],[start+2,423],2.8)
      }
    }
  }
  if(kind==='road'&&pattern===superSport){
    const [inside,inner,outer,outside]=ribs.map(rowAt)
    brush.fillStyle='#0f0f1328';brush.fillRect(0,outside,width,422-outside)
    for(let index=-1;index<=56;index++){
      const start=(index+0.075*Math.sin(index*Math.PI/4))*width/56
      line([start,46],[start+1,77],[start+6,inside-18],4.4)
      line([start+7,inside],[start+12,inside+27],[start+16,inner],2.4)
      line([start+16,inner],[start+19,inner+11],[start+22,inner+28],1.9)
      line([start+17,outer],[start+20,outer+11],[start+22,outer+21],1.8)
      line([start+3,outside-10],[start,outside],[start-2,outside+10],2.1)
      line([start+17,outside+15],[start+20,383],[start+15,423],4.5)
    }
  }
  if(kind==='road'&&pattern===qualifying){
    const [inside,inner,outside]=ribs.map(rowAt)
    brush.fillStyle='#16151739';brush.fillRect(0,outside,width,422-outside)
    for(let index=-1;index<=72;index++){
      const start=(index+0.072*Math.sin(index*Math.PI/3))*width/72
      line([start,47],[start+5,84],[start+11,inside-23],3.6)
      line([start+11,inside-23],[start+12,inside-19],[start+12,inside-15],1.4)
      line([start+10,inside],[start+6,inside+15],[start,inside+29],1.8)
      line([start-2,inner-29],[start-7,inner-13],[start-10,inner],1.9)
      line([start-10,inner],[start-14,inner+17],[start-16,inner+30],1.6)
      if(index%2===0){
        line([start+5,423],[start+6,402],[start+14,374],4.2)
        line([start+14,374],[start+19,358],[start+20,342],2.4)
        line([start+20,342],[start+22,330],[start+22,320],1.25)
      }
    }
  }
  if(kind==='road'&&pattern===trackDay){
    const [inside,inner,outside]=ribs.map(rowAt)
    brush.fillStyle='#17161632';brush.fillRect(0,outside,width,422-outside)
    for(let index=-1;index<=72;index++){
      const start=(index+0.095*Math.sin(index*Math.PI/3))*width/72
      taper(start,46,start+3,81,start+14,inside-18,2.9)
      taper(start+14,inside+3,start+11,inside+19,start+4,inner-36,1.7)
      taper(start+8,inner-3,start+13,inner-16,start+19,inside+35,1.8)
      taper(start+14,inner+3,start+10,inner+17,start+4,inner+33,1.7)
    }
    for(let index=-1;index<=44;index++){
      const start=(index+0.08*Math.sin(index*Math.PI/2))*width/44
      taper(start+21,422,start+16,369,start,327,3.5)
      line([start+15,384],[start+15,380],[start+12,374],1.5)
    }
  }
  if(kind==='road')for(const [index,band] of ribs.entries()){
    const half=floorWidth(pattern,index)*1000+1
    brush.fillStyle='#0b0c0d';brush.fillRect(0,rowAt(band)-half,width,2*half)
  }
  if(kind==='road')for(let station=0;station<wearStations;station++){
    const center=width*(station+0.5)/wearStations
    const halfLength=wearPlateau*width/(Math.PI*2*radius)
    for(const [index,band] of ribs.entries()){
      const halfWidth=floorWidth(pattern,index)*1000
      brush.fillStyle='#242426';brush.fillRect(center-halfLength,rowAt(band)-halfWidth,2*halfLength,2*halfWidth)
    }
    for(const edge of [39,435]){
      const sign=edge===39?1:-1
      brush.beginPath();brush.moveTo(center-5,edge);brush.lineTo(center,edge+7*sign);brush.lineTo(center+5,edge)
      brush.closePath();brush.fillStyle='#424245';brush.fill()
    }
  }
  if(kind==='classic'){
    for(let index=-1;index<=48;index++){
      const start=index*width/48
      for(const sign of [-1,1]){
        line([start,238+sign*19],[start+6,238+sign*87],[start+37,238+sign*181],5)
        line([start+14,238+sign*96],[start+27,238+sign*133],[start+47,238+sign*164],2.5)
      }
    }
    for(const row of [128,218,258,348]){
      brush.fillStyle='#101011';brush.fillRect(0,row-3,width,6)
    }
  }
  if(rainSide){
    const count=kind==='prototype'?48:52
    const bands=wide?wideDrains:narrowDrains
    for(const sign of [-1,1]){
      for(const band of bands){
        const center=238+sign*band
        brush.fillStyle='#47474a';brush.fillRect(0,center-6,width,12)
        brush.fillStyle='#0e0e10';brush.fillRect(0,center-5,width,10)
      }
      for(let station=-2;station<=count+2;station++){
        const start=width*(station+0.2*sign)/count
        line([start,238+sign*8],[start+rainSide*14,238+sign*49],[start+rainSide*39,238+sign*100],6)
        line([start+rainSide*39,238+sign*100],[start+rainSide*55,238+sign*139],[start+rainSide*59,238+sign*187],7)
        line([start+rainSide*60,238+sign*104],[start+rainSide*73,238+sign*128],[start+rainSide*75,238+sign*158],2.8)
      }
    }
  }else if(slickLabels[kind]){
    for(let index=0;index<1750;index++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      const column=seed%width,row=55+(seed>>>13)%366
      brush.fillStyle=index%4?'#14141470':'#41414060'
      brush.fillRect(column,row,2+(seed>>>26)*0.36,0.6+(seed>>>30)*0.4)
    }
  }
  for(const row of [437,441,489,495]){
    brush.fillStyle='#353538';brush.fillRect(0,row,width,1.4)
    brush.fillStyle='#101113';brush.fillRect(0,row+1.4,width,1)
  }
  brush.textAlign='center';brush.textBaseline='middle'
  const embossedRace=supplier==='EP9   SLICK'
  function stamp(text,center,size,limit=228){
    brush.font=`italic 900 ${size}px Arial, sans-serif`
    brush.fillStyle='#0b0b0d';brush.fillText(text,center+1,467,limit)
    if(kind==='road'||embossedRace){
      brush.lineWidth=1.1;brush.strokeStyle='#48484b'
      brush.strokeText(text,center-0.33,464.5,limit)
    }
    brush.fillStyle=slickLabels[kind]&&!embossedRace?'#dbd8bf':kind==='classic'?'#c9c3ac':pattern===asphaltRA&&text!==label?'#f6ce53':'#38383b';brush.fillText(text,center,465,limit)
  }
  function checker(center,interval){
    brush.fillStyle='#0b0b0c'
    for(let row=0;row<3;row++)for(let column=row%2;column<5;column+=2){
      const left=interval+center+(column-2.5)*10-row*2.8,top=452+row*8.5
      brush.beginPath();brush.moveTo(left,top);brush.lineTo(left+10,top)
      brush.lineTo(left+7.2,top+8.5);brush.lineTo(left-2.8,top+8.5);brush.closePath();brush.fill()
    }
  }
  function pilotWall(interval){
    const cup=pattern===trackDay||pattern===qualifying
    const center=interval+736
    brush.beginPath();brush.roundRect(center-105,451,210,27,5)
    brush.fillStyle='#0a0a0c';brush.fill()
    brush.strokeStyle='#414144';brush.lineWidth=1;brush.stroke()
    brush.save();brush.translate(center,0);brush.scale(1.53,1)
    stamp('MICHELIN',0,24,121)
    brush.restore()
    if(cup){
      checker(580,interval);checker(896,interval)
      if(interval)stamp(label,223+interval,20,288)
      else stamp(pattern===trackDay?'Pilot Sport Cup 2':'Pilot Sport Cup 2 R',223,25,282)
    }else{
      stamp(label,246+interval,20,263)
      checker(83,interval)
      stamp(pattern===biCompound?'PILOT SPORT 4 S':pattern===allSeason4?'PILOT SPORT ALL SEASON 4':'PILOT SUPER SPORT',930+interval,16,159)
    }
    brush.font='bold 9px Arial, sans-serif';brush.fillStyle='#343437'
    brush.fillText('RADIAL       TUBELESS',center,484,190)
    if(!interval&&label.endsWith(' T1')){
      brush.beginPath();brush.arc(1019,465,4.1,0,Math.PI*2)
      brush.fillStyle='#98372e';brush.fill()
    }
  }
  for(const interval of [0,width/2]){
    if(kind==='road'&&pattern===eagleF1){
      brush.save();brush.translate(interval+483,0);brush.scale(1.85,1)
      stamp(interval?'EAGLE F1':'GOODYEAR',0,42,295)
      brush.restore()
      stamp(interval?'RADIAL   TUBELESS':label,interval+873,22,207)
      continue
    }
    if(kind==='historic'&&supplier){
      const [maker,compound=maker]=supplier.split('   ')
      brush.save()
      brush.translate(interval+512,0)
      brush.scale(1.75,1)
      stamp(interval?compound:maker,0,48,306)
      brush.restore()
      brush.font='bold 13px Arial, sans-serif'
      brush.fillStyle='#525153';brush.fillText(label,interval+97,465,143)
      continue
    }
    const legend=rainSide?(kind==='prototype'?'WET   ENDURANCE':supplier==='EP9   SLICK'?'EP9   WET':'WET   GT3'):supplier??slickLabels[kind]??(kind==='classic'?'COMPETITION':'RADIAL    TUBELESS')
    const [maker,model]=kind==='road'?legend.split('   '):[]
    const pilot=maker==='MICHELIN'&&model?.startsWith('PILOT')
    if(pilot)pilotWall(interval)
    else{
      stamp(label,interval+265,kind==='road'&&label.length>20?20:25)
      if(model&&maker!=='RADIAL'){
        stamp(maker,interval+646,21,135)
        stamp(model,interval+804,15,172)
      }else stamp(legend,interval+778,kind==='road'?16:23)
    }
    if(kind==='road'){
      brush.font='bold 10px Arial, sans-serif'
      const side=interval===0?'OUTSIDE':'RADIAL'
      brush.fillStyle='#0e0e10';brush.fillText(side,interval+433.6,465.6,75)
      brush.fillStyle='#38383b';brush.fillText(side,interval+433,465,75)
      brush.lineWidth=1.5;brush.strokeStyle='#303033'
      brush.beginPath();brush.roundRect(interval+391,455,84,20,5);brush.stroke()
    }
    const tagged=kind==='prototype'||kind==='slick'
    const flutes=pilot?[493]:tagged?[35,900]:[35,488,900]
    for(const section of flutes)for(let index=0;index<(pilot?11:20);index++){
      const start=interval+section+index*4
      brush.fillStyle='#29292c';brush.fillRect(start,449,1.5,32)
    }
  }
  const map=new T.CanvasTexture(canvas)
  map.name=label
  map.userData.treadCompound=supplier??kind
  map.colorSpace=T.SRGBColorSpace;map.wrapS=T.RepeatWrapping;map.anisotropy=4
  maps.set(key,map)
  return map
}

function wetCrown(face,radius,wide){
  const half=[]
  for(const band of wide?wideDrains:narrowDrains){
    for(const [shift,cut] of [[-9,0],[-7,0],[-6.2,0.00055],[-4.8,0.00542],[-4,0.006],[4,0.006],[4.8,0.00542],[6.2,0.00055],[7,0],[9,0]]){
      const ratio=(band+shift)/215
      half.push([radius-0.0016*ratio**2-cut,face*ratio,238+band+shift])
    }
  }
  const inside=half.map(([size,offset,row])=>[size,-offset,476-row]).reverse()
  return [...inside,[radius,0,238],...half]
}

function historicSection(face,radius,rim,bead,tread){
  const bulge=face-bead,rounding=tread?face-tread*0.0127:0.027+bulge*0.45
  const wall=[
    [rim-0.004,bead,512],[rim+0.009,bead+bulge*0.23,505],[rim+0.02,bead+bulge*0.58,497],
    [rim+0.04,bead+bulge*0.86,487],[(radius+rim)/2,face,465],
    [radius-0.048,face-rounding*0.055,447],[radius-0.034,face-rounding*0.16,438],[radius-0.019,face-rounding*0.35,430],
    [radius-0.008,face-rounding*0.67,422],[radius-0.002,face-rounding,414],[radius-0.0006,(face-rounding)*0.63,345]
  ]
  const inner=wall.map(([size,offset,row])=>[size,-offset,row>=465?(512-row)*11/47:476-row])
  return [...inner,[radius,0,238],...wall.reverse()]
}

function letteringIntegral(canvas){
  const rows=48,columns=width/4+1
  const pixels=canvas.getContext('2d').getImageData?.(0,441,width,rows)?.data
  if(!pixels)return null
  const data=new Uint16Array(columns*rows*2)
  const rubber=new T.Color(0x1a1a1c).r,ink=new T.Color(0xdbd8bf).r
  const coverage=Float32Array.from({length:256},(_,value)=>{
    const linear=T.ColorManagement.toWorkingColorSpace(new T.Color(value/255,0,0),T.SRGBColorSpace)
    return T.MathUtils.clamp((linear.r-rubber)/(ink-rubber),0,1)
  })
  for(let half=0;half<2;half++)for(let row=2;row<rows-2;row++){
    const start=4*(row*width+half*width/2),offset=(half*rows+row)*columns
    let integral=0
    for(let column=1;column<columns;column++){
      const pixel=start+(column-1)*8
      integral+=coverage[pixels[pixel]]+coverage[pixels[pixel+4]]
      data[offset+column]=T.DataUtils.toHalfFloat(integral)
    }
  }
  const table=new T.DataTexture(data,columns,rows*2,T.RedFormat,T.HalfFloatType)
  table.minFilter=table.magFilter=T.LinearFilter
  table.needsUpdate=true
  return table
}

export function roadTyre(axle,rubber,side,radius,rim,face,inches,kind='road',bead=face-0.01,id,end,raceSupplier){
  const widthMM=Math.round(face*2000),aspect=Math.round((radius-rim)*1000/widthMM*20)*5
  const scale=kind==='prototype'?10:1
  const [supplier=raceSupplier,speed='R',primary,rear=primary]=roadMarkings[id]??[]
  const rating=end?rear:primary
  const pattern=roadPattern(id,end,supplier)
  const service=rating?`  ${rating}`:''
  const nominalTread=id===3?(end?16.3:11.75):0
  const racingSize=`${widthMM/scale}/${Math.round(radius*2000/scale)}${id===50?' R':'-'}${inches}`
  const label=nominalTread?`${nominalTread} - ${inches}`:kind==='classic'?`RACING   ${inches} IN`:slickLabels[kind]?racingSize:rallyLabels[id]??`${pattern===eagleF1?'P':''}${widthMM}/${aspect}  ${speed}${inches}${service}`
  if(!markings.has(rubber))markings.set(rubber,{maps:new Map(),profiles:new Map(),count:0})
  const set=markings.get(rubber)
  const map=mould(set.maps,label,kind,supplier,pattern,radius)
  const compound=new T.MeshStandardMaterial({roughness:0.76,bumpScale:0.008,side:T.DoubleSide})
  compound.userData.channels=roadChannels(id,!end,face,kind)
  attachMap(compound,map)
  if(kind==='historic'){
    set.lettering??=letteringIntegral(map.image)
    if(set.lettering)compound.userData.periodInk={value:set.lettering}
  }
  set.count++
  compound.addEventListener('dispose',function release(){
    compound.removeEventListener('dispose',release)
    attachMap(compound,null)
    delete compound.userData.setRain
    delete compound.userData.periodInk
    if(--set.count)return
    if(set.lettering){
      set.lettering.dispose()
      set.lettering.image.data=null
    }
    for(const texture of set.maps.values()){
      texture.image.width=0
      texture.image.height=0
    }
    set.maps.clear()
    set.profiles.clear()
    markings.delete(rubber)
  })
  contactPatch(compound,radius,rim,face,side,rim,kind==='road'?pattern.depth:0,speed==='ZRF'?0.58:1)
  compound.userData.wearPits=!!slickLabels[kind]
  const mount=new T.Group()
  axle.add(mount)
  function install(geometry){
    const mesh=new T.Mesh(geometry,compound)
    mesh.rotation.z=-side*Math.PI/2
    mount.add(mesh)
    return mesh
  }
  const swappable=kind==='prototype'||kind==='slick'
  const plaid=id===49
  const profileKey=[kind,radius,rim,bead,face,supplier,plaid].join('|')
  if(!swappable&&set.profiles.has(profileKey)){
    install(set.profiles.get(profileKey))
    return compound
  }
  if(kind==='historic'){
    const geometry=shapeTyre(historicSection(face,radius,rim,bead,nominalTread),kind,radius,pattern)
    set.profiles.set(profileKey,geometry)
    install(geometry)
    return compound
  }
  const flare=Math.max(0,bead-face),middle=(radius+rim)/2
  const section=[[rim-0.004,-bead,0],[rim+0.018,-face-flare*0.85,15]]
  if(kind==='road'){
    const bulge=face-bead
    section[1]=[rim+0.009,-bead-bulge*0.51,8]
    section.push([rim+0.017,-bead-bulge*0.77,15],[rim+(middle-rim)*0.72,-face+bulge*0.066,20],[middle,-face,26])
  }else if(flare)section.push([rim+0.033,-face-flare*0.47,19],[middle,-face,26])
  const tread=rallyTreads[id]
  const shoulderInset=tread?face-tread/2:0.026
  const bend=tread?shoulderInset*0.75:0.014
  const raceShoulder=id===50?[[0.036,0,33],[0.025,0.0008,40],[0.018,0.002,44],[0.012,0.0041,48],
    [0.007,0.0074,52],[0.0036,0.012,55],[0.0018,0.0175,58],[0.001,0.026,62]]:null
  if(raceShoulder)for(const [drop,inset,row] of raceShoulder)section.push([radius-drop,-face+inset,row])
  else if(plaid)section.push([radius-0.035,-face+0.0004,33],[radius-0.025,-face+0.002,40],
    [radius-0.016,-face+0.005,46],[radius-0.009,-face+0.009,50],[radius-0.0045,-face+0.015,54],
    [radius-0.002,-face+0.021,58],[radius-0.001,-face+0.029,62])
  else section.push([radius-0.036,-face,33],
    [radius-0.021,-face+0.004,44],[radius-0.006,-face+bend,52],[radius-0.001,-face+shoulderInset,62])
  if(kind==='road')for(const [index,band] of pattern.ribs.entries()){
    const center=face*band,row=rowAt(band),gap=floorWidth(pattern,index)
    const floor=gap*1000,shoulder=floor+3,edge=shoulder+2
    section.push([radius,center-gap-0.005,row-edge],[radius,center-gap-0.003,row-shoulder],[radius-pattern.depth,center-gap,row-floor],
      [radius-pattern.depth,center+gap,row+floor],[radius,center+gap+0.003,row+shoulder],[radius,center+gap+0.005,row+edge])
  }
  const crown=section.length
  if(slickLabels[kind])section.push([radius-0.0005,-face*0.5,132],[radius,0,238],[radius-0.0005,face*0.5,344])
  if(kind==='classic'){
    const shoulder=face-0.029
    section.splice(0,section.length,[rim-0.004,-bead,0],[rim+0.018,-(bead+face)/2,15],[(radius+rim)/2,-face,27],
      [radius-0.033,-face+0.005,42],[radius-0.013,-face+0.017,55],[radius-0.004,-shoulder,68],
      [radius-0.001,-shoulder*0.6,132],[radius,0,238],[radius-0.001,shoulder*0.6,344],[radius-0.004,shoulder,408])
  }
  if(kind==='classic')section.push([radius-0.013,face-0.017,421],[radius-0.033,face-0.005,434],[radius-0.045,face-0.002,445],
    [(radius+rim)/2,face,465],[rim+0.032,face-(face-bead)*0.25,486],[rim+0.018,(bead+face)/2,497],[rim-0.004,bead,512])
  else{
    if(raceShoulder){
      for(const [drop,inset,row] of raceShoulder.reverse())section.push([radius-drop,face-inset,476-row])
      section.push([middle,face,469])
    }else if(pattern===allSeason4){
      const [size,start,row]=section.at(-1)
      const shoulder=face-(end?0.025:0.027)
      section.at(-1).push(4.45,0)
      for(const [band,shift,drop] of [[348,5,0.0031],[357,6,0.005],[373,7.9,0.0053],[388,9.3,0.0053],[404,10.6,0.0045]]){
        const ratio=(band-row)/(414-row)
        section.push([size-0.001*ratio**2,start+ratio*(shoulder-start),band,shift,drop])
      }
      section.push([radius-0.001,shoulder,414,11.3,0.0035],[radius-0.0024,shoulder+0.006,418,11.5,0.003],
        [radius-0.005,face-0.013,422,11.7,0.0023],[radius-0.009,face-0.008,426,11.9,0.0012],
        [radius-0.014,face-0.0048,429,12,0],[radius-0.023,face-0.002,437],[radius-0.034,face-0.0006,448],[middle,face,469])
    }else if(pattern===pz4Elect){
      const [size,start,row]=section.at(-1)
      section.at(-1).push(11.6,0,11,0)
      for(const [band,shift,depth,shortShift,shortDepth] of [[347,11.2,0.003,11.4,0],[356,10.5,0.0048,11.6,0],
        [371,9.3,0.0051,10.8,0],[382,8.4,0.0051,8,0],[388,7.9,0.0051,7,0.0003],[393,7.4,0.0051,6.6,0.0035],
        [403,6.4,0.0046,5.5,0.0031],[411,5.5,0.004,4.3,0.0027]]){
        const ratio=(band-row)/(414-row)
        section.push([size-0.001*ratio**2,start+ratio*(face-0.023-start),band,shift,depth,shortShift,shortDepth])
      }
      section.push([radius-0.001,face-0.023,414,5.2,0.0036,3.8,0.0024],[radius-0.0023,face-0.016,417,4.8,0.003,3.2,0.0018],
        [radius-0.005,face-0.01,420,4.4,0.002,2.6,0.001],[radius-0.009,face-0.006,423,4,0.0006,2,0.0004],
        [radius-0.013,face-0.0041,428,4,0,2,0],[radius-0.019,face-0.0024,433],[radius-0.028,face-0.0008,446],[middle,face,469])
    }else if(plaid){
      const shoulder=face-(end?0.022:0.024)
      const [size,start,row]=section.at(-1)
      section.at(-1).push(2.4,0)
      for(const [band,shift,drop] of [[344,2,0.0028],[351,1.3,0.004],[363,0.2,0.0048],[370,-0.3,0.0048],[378,-1.9,0.0048],
        [390,-3.2,0.0045],[403,-3.5,0.004]]){
        const ratio=(band-row)/(414-row)
        section.push([size-0.001*ratio**2,start+ratio*(shoulder-start),band,shift,drop])
      }
      section.push([radius-0.001,shoulder,414,-2.9,0.0034],[radius-0.002,shoulder+0.006,417,-2.6,0.0028],[radius-0.004,face-0.012,420,-2.3,0.0017],
        [radius-0.008,face-0.007,423,-2,0.0005],[radius-0.012,face-0.0048,427,-2,0],[radius-0.017,face-0.003,431],
        [radius-0.023,face-0.0019,436],[radius-0.024,face-0.0024,438],[radius-0.025,face-0.0016,440],
        [radius-0.032,face-0.0006,448],[middle,face,469])
    }else section.push([radius-0.001,face-shoulderInset,414],[radius-0.006,face-bend,422],[radius-0.02,face-0.003,433],
      [radius-0.03,face-0.0005,447],[middle,face,469])
    if(kind==='road'){
      const bulge=face-bead
      if(plaid)section.push([rim+0.031,face-0.0008,482],[rim+0.022,face-0.002,488],
        [rim+0.019,face-0.0022,490],[rim+0.017,face-0.0006,493],[rim+0.015,face-0.0003,496],
        [rim+0.013,face-0.001,499],[rim+0.011,bead+0.008,502],[rim+0.009,bead+0.006,504])
      else section.push([rim+(middle-rim)*0.72,face-bulge*0.066,483],[rim+0.019,bead+bulge*0.8,490],
        [rim+0.017,face-Math.min(bulge*0.09,0.001),494],[rim+0.014,face-Math.min(bulge*0.11,0.0014),498],
        [rim+0.011,bead+bulge*0.67,502],[rim+0.009,bead+bulge*0.51,504])
    }else if(flare)section.push([rim+0.033,face+flare*0.47,483],[rim+0.018,face+flare*0.85,491])
    else section.push([rim+0.015,face-0.002,491])
    section.push([rim-0.004,bead,512])
  }
  const slot=plaid?pilotSlot:pattern===pz4Elect?electSlot:pattern===allSeason4?acousticSlot:null
  const mesh=install(slot?tyreShell(section,(slot===acousticSlot?72:64)*slotRings.length,{radius,grooveDepth:pattern.depth,slot}):shapeTyre(section,kind,radius,pattern))
  if(!swappable)set.profiles.set(profileKey,mesh.geometry)
  else{
    const wide=widthMM>=320
    compound.userData.raceSlot={value:end*2+(side>0?1:0)}
    compound.userData.setRain=wet=>{
      if(wet===(compound.map!==map))return
      const profile=wet?[...section.slice(0,crown),...wetCrown(face,radius,wide),...section.slice(crown+3)]:section
      mesh.geometry.dispose()
      mesh.geometry=shapeTyre(profile,kind,radius,pattern)
      if(wet)compound.userData.drainage.value.set(0.006,0.0016,face)
      else compound.userData.drainage.value.setScalar(0)
      attachMap(compound,wet?mould(set.maps,label,kind,supplier,pattern,radius,side,wide):map)
    }
  }
  return compound
}

function shapeTyre(section,kind,radius,pattern){
  return kind==='road'?tyreShell(section,wearStations*20,{radius,grooveDepth:pattern.depth}):tyreShell(section,128)
}

export function tyreShell(section,segments,{radius=0,grooveDepth=0,treadWidth=0,slot}={}){
  const stride=section.length,count=(segments+1)*stride
  const tyre=new T.BufferGeometry()
  const position=new T.BufferAttribute(new Float32Array(count*3),3)
  const normals=new T.BufferAttribute(new Int16Array(count*3),3,true)
  const uv=new T.BufferAttribute(new Uint16Array(count*2),2,true)
  const IndexArray=count>65535?Uint32Array:Uint16Array
  const indices=new IndexArray(segments*(stride-1)*6)
  const profile=section.map(([size,offset,row],point)=>{
    const before=section[Math.max(0,point-1)],after=section[Math.min(stride-1,point+1)]
    const outward=after[1]-before[1],axial=before[0]-after[0]
    const length=Math.hypot(outward,axial)
    const channel=radius>0&&Math.abs(size-(radius-grooveDepth))<1e-6
    const wall=radius>0&&Math.abs(Math.abs(axial)-grooveDepth)<1e-6
    const across=treadWidth?0.5+offset/treadWidth:1-row/height
    return {radial:outward/length,axial:axial/length,channel,wall,across}
  })
  tyre.parameters={segments,points:section.map(([size,offset])=>new T.Vector2(size,offset))}
  const direction=new T.Vector3()
  const pitch=segments/wearStations
  let cursor=0
  for(let ring=0;ring<=segments;ring++){
    const station=ring%pitch-pitch/2
    let fraction=ring/segments
    if(radius>0&&Math.abs(station)<=2){
      const offset=Math.abs(station)===2?wearBase:wearPlateau
      fraction=(ring-station)/segments+Math.sign(station)*offset/(Math.PI*2*radius)
    }
    const angle=fraction*Math.PI*2,sine=Math.sin(angle),cosine=Math.cos(angle)
    const lift=Math.abs(station)<=1?wearHeight:0
    const incline=Math.abs(station)<=2?Math.sign(station)*wearHeight/(2*(wearBase-wearPlateau)):0
    for(let point=0;point<stride;point++){
      const index=ring*stride+point,[size,offset,,shift,drop,shortShift,shortDepth]=section[point]
      const {radial,axial,channel,wall,across}=profile[point]
      const slope=channel?incline:0,distance=channel?size+lift:size
      direction.set(radial*(sine+slope*cosine),axial,radial*(cosine-slope*sine))
      if(lift&&wall)direction.y*=1-lift/grooveDepth
      if(slope||lift&&wall)direction.normalize()
      position.setXYZ(index,distance*sine,offset,distance*cosine)
      normals.setXYZ(index,direction.x,direction.y,direction.z)
      uv.setXY(index,treadWidth?fraction:1-fraction,across)
      if(shift!==undefined&&ring>0&&ring<segments){
        const [tangent,recess]=slotRings[(ring-1)%slotRings.length]
        const groove=segments/slotRings.length-1-Math.floor((ring-1)/slotRings.length)
        const short=shortShift!==undefined&&groove%2===1
        const column=slot(groove)+(short?shortShift-0.53*tangent:shift-tangent)
        const phase=(1-column/width)*Math.PI*2,reach=size-(short?shortDepth:drop)*recess
        position.setXYZ(index,reach*Math.sin(phase),offset,reach*Math.cos(phase))
        uv.setX(index,column/width)
      }
      if(ring===segments||point===stride-1)continue
      indices[cursor++]=index;indices[cursor++]=index+stride;indices[cursor++]=index+1
      indices[cursor++]=index+stride+1;indices[cursor++]=index+1;indices[cursor++]=index+stride
    }
  }
  const slotStart=section.findIndex(point=>point.length>3)
  if(slotStart!==-1){
    const around=new T.Vector3(),lateral=new T.Vector3()
    for(let point=slotStart+1;section[point][4]>0;point++)for(let ring=1;ring<segments;ring++){
      const index=ring*stride+point
      around.fromBufferAttribute(position,index+stride).sub(direction.fromBufferAttribute(position,index-stride))
      lateral.fromBufferAttribute(position,index+1).sub(direction.fromBufferAttribute(position,index-1))
      direction.crossVectors(around,lateral).normalize()
      normals.setXYZ(index,direction.x,direction.y,direction.z)
    }
  }
  tyre.setIndex(new T.BufferAttribute(indices,1))
  tyre.setAttribute('position',position)
  tyre.setAttribute('normal',normals)
  tyre.setAttribute('uv',uv)
  return tyre
}
