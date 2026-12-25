import {roadQuad} from './ray-drive-batch.js'
import {spielbergFacilities} from './spielberg-detail.js'

// The visible Spielberg facilities are generated in spielberg-detail.js.
// This companion keeps only the opaque pieces that matter to a nearby
// driving-light ray. Windows and thin railings stay in the regular scene
// capture, which keeps the worker payload bounded.
const concrete=0x9a9e99,white=0xf0eee6,steel=0x56646e,red=0xc82430,navy=0x202d54,glass=0x517a82
const standKinds=new Set(['stand','terrace'])

function interpolate(path,station){
  const {step,count}=path
  if(!(step>0&&count>1&&Number.isFinite(station)))return null
  const phase=station/step,index=Math.floor(phase),f=phase-index
  const a=path.get((index%count+count)%count),b=path.get(((index+1)%count+count)%count)
  if(!a||!b)return null
  const value=key=>a[key]+(b[key]-a[key])*f
  const yaw=Math.atan2(value('rz'),value('rx'))
  return {x:value('x'),y:value('y'),z:value('z'),width:value('width'),yaw}
}

function pose(path,facility){
  const row=interpolate(path,facility.station)
  if(!row)return null
  const halfSpan=.5*(facility.width*Math.cos(facility.turn)+facility.depth*Math.abs(Math.sin(facility.turn)))
  const setback=facility.side*(row.width+5.52+3.9+halfSpan)
  const along=Math.cos(row.yaw)*setback,across=Math.sin(row.yaw)*setback
  const yaw=-row.yaw-facility.side*facility.turn
  return {x:row.x+along,y:row.y,z:row.z+across,yaw}
}

function wrappedDistance(a,b,length){
  const delta=Math.abs(a-b)%length
  return Math.min(delta,length-delta)
}

export function traceSpielbergFacilities(path,progress,detailed,project,batch){
  if(path.track?.id!=='AT'||!Number.isFinite(progress)||!(path.track.length>0))return
  const maxRange=52
  for(const facility of spielbergFacilities){
    if(wrappedDistance(progress,facility.station,path.track.length)>maxRange+facility.depth*.5)continue
    const center=pose(path,facility)
    if(!center)continue
    const cosine=Math.cos(center.yaw),sine=Math.sin(center.yaw)
    const point=(x,y,z)=>{
      const worldX=center.x+cosine*x+sine*z
      const worldZ=center.z-sine*x+cosine*z
      return project(worldX,center.y+y,worldZ)
    }
    const box=(x,y,z,width,height,depth,color)=>{
      if(!(width>0&&height>0&&depth>0))return
      const x0=x-width*.5,x1=x+width*.5,y0=y-height*.5,y1=y+height*.5,z0=z-depth*.5,z1=z+depth*.5
      const vertices=[point(x0,y0,z0),point(x1,y0,z0),point(x0,y1,z0),point(x1,y1,z0),
        point(x0,y0,z1),point(x1,y0,z1),point(x0,y1,z1),point(x1,y1,z1)]
      const list=batch(color)
      for(const [a,b,c,d] of [[0,1,2,3],[1,5,3,7],[5,4,7,6],[4,0,6,2],[2,3,6,7],[4,5,0,1]])
        roadQuad(list,vertices[a],vertices[b],vertices[c],vertices[d])
    }
    const beam=(x0,y0,z0,x1,y1,z1,size,color)=>{
      const dx=x1-x0,dy=y1-y0,dz=z1-z0,length=Math.hypot(dx,dy,dz)
      if(!(length>1e-4))return
      // A small axis-aligned box is sufficient for the distant structural
      // members. The opaque roof and wall volumes carry the main occlusion.
      box((x0+x1)*.5,(y0+y1)*.5,(z0+z1)*.5,size,Math.max(size,Math.abs(dy)+size),Math.max(size,Math.hypot(dx,dz)+size),color)
    }
    if(standKinds.has(facility.kind)){
      const rows=facility.kind==='stand'?11:8,rise=facility.kind==='stand'?.49:.435
      const width=facility.width,depth=facility.depth,front=width*.36,back=-width*.38
      const floor=.22,aisle=2.35,block=(depth-2.2-aisle)*.5,middle=(aisle+block)*.5,tread=(front-back)/rows
      for(let row=0;row<rows;row++){
        const edge=front-row*tread,top=floor+(row+1)*rise
        for(const side of [-1,1]){
          box(edge-tread*.5,(floor+top)*.5,side*middle,tread,top-floor,block,concrete)
          if(detailed)box(edge-tread*.5,top+.2,side*(aisle*.5+.27+block*.5),tread*.55,.11,block-.54,facility.kind==='stand'?[navy,0x315a88,0x315a88,red][row%4]:[0x315a88,navy,0x315a88,0xf1bd26][row%4])
        }
      }
      box(0,facility.kind==='stand'?4.4:3.3,0,width*.82,.3,depth+.64,navy)
      box(-width*.41,facility.kind==='stand'?4.2:3.1,0,.2,facility.kind==='stand'?8.1:5.8,depth-.9,steel)
      box(width*.41,facility.kind==='stand'?4.2:3.1,0,.2,facility.kind==='stand'?8.1:5.8,depth-.9,steel)
      box(0,facility.kind==='stand'?8.58:6.18,0,width-.72,.18,depth-.92,navy)
      if(detailed){
        for(const side of [-1,1]){
          const z=side*(depth*.5-1.1)
          beam(front+.3,floor+.96,z,back,floor+rows*rise+.96,z,.065,steel)
          for(const y of [floor+1.05,floor+1.53])beam(front+.3,y,z,back,y+rows*rise,z,.045,white)
        }
      }
    }else{
      // Marshal shelters have solid side piers, a shallow roof and a rear
      // service cabinet. The front opening remains clear for visible windows.
      box(0,.16,0,facility.width,.32,facility.depth,concrete)
      box(-facility.width*.42,2.48,0,.3,4.3,facility.depth-.7,white)
      box(facility.width*.42,2.48,0,.3,4.3,facility.depth-.7,white)
      box(0,4.7,0,facility.width-.42,.18,facility.depth-.48,red)
      box(0,2.05,-facility.depth*.42,facility.width-.65,3.4,.22,white)
      box(0,5.12,facility.depth*.48,facility.width-.95,.25,.16,navy)
      if(detailed){
        box(-1.79,1.36,-facility.depth*.49,1.24,2.18,.2,navy)
        box(-1.79,2.15,-facility.depth*.5,.94,.19,.08,0xf1bd26)
        for(const z of [-facility.depth*.36,facility.depth*.36])box(0,2.62,z,facility.width-.52,2.31,.06,glass)
      }
    }
  }
}
