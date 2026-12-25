import {addDetached} from './circuit-structures.js'

// Red Bull Ring additions are deliberately baked per site.  Each builder
// writes one indexed mesh, so a distant circuit keeps the same small draw
// budget as the surrounding trackside set.
const concrete=0x9a9e99,steel=0x56646e,white=0xf0eee6
const red=0xc82430,navy=0x202d54,blue=0x315a88,yellow=0xf1bd26
const glass=0x517a82,graphite=0x27303b,green=0x557343

// Keep the trackside facility locations in one place. The scene builder and
// the driving-light geometry use these same footprints so an occlusion ray
// cannot drift away from the visible Spielberg structures.
export const spielbergFacilities=Object.freeze([
  Object.freeze({name:'niki-lauda-stand',kind:'stand',station:170,side:-1,width:25.8,depth:72.4,turn:0}),
  Object.freeze({name:'interwetten-terrace',kind:'terrace',station:1030,side:-1,width:17.8,depth:55.6,turn:.08}),
  Object.freeze({name:'rauch-marshal-shelter',kind:'shelter',station:1755,side:1,width:5.9,depth:8.6,turn:.08}),
  Object.freeze({name:'rindt-marshal-shelter',kind:'shelter',station:3002,side:-1,width:5.9,depth:8.6,turn:-.12})
])

function word({beam},text,x,y,z,height,color,faceRoad=false){
  const glyphs={
    R:[[0,0,0,1,.67,1,.91,.79,.91,.59,.67,.48,0,.48],[.43,.48,.93,0]],
    B:[[0,0,0,1,.64,1,.9,.84,.9,.62,.64,.5,0,.5],[.64,.5,.9,.4,.9,.15,.64,0,0,0]],
    U:[[0,1,0,.18,.2,0,.7,0,.9,.18,.9,1]],
    L:[[0,1,0,0,.9,0]],
    I:[[.16,1,.76,1],[.46,1,.46,0],[.16,0,.76,0]],
    N:[[0,0,0,1,.9,0,.9,1]],
    G:[[.88,.65,.88,1,.2,1,0,.8,0,.2,.2,0,.88,0,.88,.35,.53,.35]],
    K:[[0,0,0,1],[.9,1,0,.46,.9,0]],
    W:[[0,1,.16,0,.45,.62,.73,0,.9,1]],
    T:[[0,1,.9,1],[.45,1,.45,0]],
    E:[[.9,1,0,1,0,0,0.9,0],[0,.5,.72,.5]],
    D:[[0,0,0,1,.61,1,.9,.77,.9,.23,.61,0,0,0]],
    A:[[0,0,.45,1,.9,0],[.18,.38,.72,.38]],
    U2:[[0,1,0,.16,.2,0,.7,0,.9,.16,.9,1]]
  }
  const glyph=ch=>glyphs[ch]??glyphs.U2,pitch=height*1.19
  const at=(u,v)=>faceRoad?[x,y+height*v,z-u]:[x+u,y+height*v,z]
  for(let i=0;i<text.length;i++){
    if(text[i]===' ')continue
    const ox=(i-(text.length-1)/2)*pitch-height*.45
    for(const line of glyph(text[i]))for(let k=2;k<line.length;k+=2){
      const a=at(ox+height*line[k-2],line[k-1])
      const b=at(ox+height*line[k],line[k+1])
      beam(a,b,Math.max(.032,height*.105),color)
    }
  }
}

function stand({detail,box,beam,railing,roof},{width,depth,rows,rise,height,gable,colors,title}){
  const floor=.22,aisle=2.35,front=width*.36,back=-width*.38
  const tread=(front-back)/rows,block=(depth-2.2-aisle)/2,middle=(aisle+block)/2
  box(0,-.29,0,width,1.02,depth,concrete)
  for(let row=0;row<rows;row++){
    const edge=front-row*tread,x=edge-tread*.5,top=floor+(row+1)*rise
    for(const side of [-1,1]){
      box(x,(floor+top)*.5,side*middle,tread,top-floor,block,concrete)
      const count=Math.floor((block-.54)/(detail?.82:2.2)),spacing=(block-.54)/count
      const span=block-.54,legs=Math.ceil(span/2.45)
      box(x+.12,top+.11,side*middle,.16,.094,span,steel)
      for(let leg=0;leg<=legs;leg++)box(x+.12,top+.044,side*middle+(span-.26)*(leg/legs-.5),.15,.088,.112,graphite)
      for(let i=0;i<count;i++){
        const z=side*(aisle*.5+.27+(i+.5)*spacing),w=detail?.51:1.64,c=colors[row%colors.length]
        box(x+.14,top+.2,z,.46,.11,w,c)
        box(x-.09,top+.41,z,.075,.4,w,c)
      }
    }
    const steps=Math.ceil(rise/.19),d=tread/steps
    for(let i=0;i<steps;i++){
      const h=row*rise+rise*(i+1)/steps,y=floor+h
      box(edge-(i+.5)*d,floor+h*.5,0,d,h,aisle,concrete)
      if(detail)box(edge-i*d-.033,y+.008,0,.06,.016,aisle-.12,white)
    }
    if(row%2===0||row===rows-1){
      const railX=edge-tread*.82,railY=floor+(front-railX)/(front-back)*rise*rows+.96
      beam([railX,top,0],[railX,railY,0],.061,steel)
    }
  }
  beam([front,floor+.96,0],[back,floor+rise*rows+.96,0],.066,steel)
  for(const side of [-1,1]){
    const z=side*(depth*.5-1.1),low=floor+1.04,high=low+rise*rows
    railing(front+.36,floor,side*middle,block,true)
    railing(back,floor+rise*rows,side*middle,block,true)
    for(const y of [0,-.48])beam([front,low+y,z],[back,high+y,z],.068,steel)
    for(let row=0;row<=rows;row++){
      const t=row/rows,x=front+(back-front)*t,y=low+(high-low)*t
      beam([x,y-1.04,z],[x,y,z],.065,steel)
    }
  }
  const rear=-width*.43,face=width*.43,end=depth*.5-.83,roofWidth=width-.72,roofDepth=depth-.92
  for(const z of [-end,end])box(face,(height+floor)*.5,z,.18,height-floor,.19,steel)
  for(const z of [-end,-depth*.34,-depth*.17,0,depth*.17,depth*.34,end]){
    box(rear,(height+floor)*.5,z,.18,height-floor,.19,steel)
    beam([rear,height-.08,z],[face,height-.08,z],.19,graphite)
    if(detail)beam([rear,height-1.08,z],[rear+width*.29,height-.08,z],.095,steel)
  }
  for(const x of [rear,0,face])box(x,height-.08,0,.18,.21,roofDepth,steel)
  if(gable)roof(0,height,0,roofWidth,roofDepth,gable,navy,white,.31)
  else box(0,height+.08,0,roofWidth,.16,roofDepth,navy)
  const fascia=roofWidth*.5
  box(fascia,height-.28,0,.12,.76,roofDepth,navy)
  box(fascia+.066,height-.62,0,.024,.085,roofDepth,colors.at(-1))
  word({beam},title,fascia+.078,height-.475,0,.41,white,true)
}

function nikiLaudaStand(kit){
  stand(kit,{width:25.8,depth:72.4,rows:11,rise:.49,height:8.57,gable:.94,colors:[navy,blue,blue,red],title:'NIKI LAUDA'})
}

function interwettenTerrace(kit){
  stand(kit,{width:17.8,depth:55.6,rows:8,rise:.435,height:6.17,gable:0,colors:[blue,navy,blue,yellow],title:'INTERWETTEN'})
}

function marshalShelter({detail,box,beam,railing},side){
  const road=-side
  box(0,.16,0,5.9,.32,8.6,concrete)
  box(0,2.47,0,5.2,4.3,7.9,white)
  box(0,4.7,0,5.43,.18,8.12,red)
  box(0,4.91,0,5.88,.24,8.12,graphite)
  for(const z of [-2.75,-.92,.92,2.75]){
    box(road*2.64,2.62,z,.10,2.62,1.47,steel)
    box(road*2.7,2.62,z,.04,2.31,1.27,glass)
  }
  box(0,5.12,4.1,4.72,.64,.16,navy)
  word({beam},'RBR',0,4.87,4.201,.5,white)
  railing(road*2.87,5.03,0,7.75,true)
  if(detail){
    for(const z of [-3.35,3.35])beam([road*2.64,.32,z],[road*2.64,4.62,z],.1,steel,true)
    box(-road*1.79,1.36,-4.04,1.24,2.18,.2,navy)
    box(-road*1.79,2.15,-4.16,.94,.19,.08,yellow)
  }
}

export function addSpielbergDetails(scene,path,settings={}){
  if(path.track?.id!=='AT')return
  for(const facility of spielbergFacilities){
    const build=facility.kind==='stand'?nikiLaudaStand:facility.kind==='terrace'?interwettenTerrace:marshalShelter
    addDetached(scene,path,settings,'spielberg',facility.name,facility.station,facility.side,
      facility.width,facility.depth,facility.turn,kit=>build(kit,facility.side))
  }
}
