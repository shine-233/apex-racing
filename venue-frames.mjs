// Blender export input only. Bake fixed foundations directly from the course
// so that the add-on surfaces have no per-frame deformation cost in the game.
import {tracks,route} from './catalog.js'
import {roadHeight,pitBounds} from './surface.js'

async function frames(track){
  const path=route(track),{get,step}=path,id=track.id
  const at=s=>get(Math.round(s/step)),origin=at(id==='MX'?3415:0)
  const wall=track.width+5.52,bay=Math.max(1,Math.round(12/step))*step
  function point(s){
    const index=Math.floor(s/step),r=s/step-index,a=get(index),b=get(index+1)
    const mix=key=>a[key]+(b[key]-a[key])*r
    const yaw=Math.atan2(mix('rz'),mix('rx'))
    return {x:mix('x'),y:mix('y'),z:mix('z'),bank:mix('bank'),yaw,rx:Math.cos(yaw),rz:Math.sin(yaw)}
  }
  function local(p,edge,height=p.y,slope=0){
    const dx=p.x+edge*p.rx-origin.x,dz=p.z+edge*p.rz-origin.z
    return [dx*origin.rx+dz*origin.rz,dx*origin.rz-dz*origin.rx,height-origin.y,p.yaw-origin.yaw,slope]
  }
  const profile=Array.from({length:161},(_,i)=>get(i-80).y-origin.y)
  const info={id,wall,bay,step,profile}
  // The generic garages are separate freestanding blocks. Filter by the
  // same curve and wall clearance as the basic building in scenery.js.
  if(track.original||id==='ES2'){
    const [before,after]=pitBounds[id]??[78,116]
    info.garages=[]
    for(let i=-Math.floor(before/bay);i<=Math.floor(after/bay);i++){
      const p=at(i*bay),edge=p.width+5.52+12.02
      const x=p.x+(edge+5.98)*p.rx,z=p.z+(edge+5.98)*p.rz
      if(Math.abs(p.curve)>.0026||path.points.some(q=>(x-q.x)**2+(z-q.z)**2<(wall+9)**2))continue
      info.garages.push({section:i,frame:local(p,edge,roadHeight(p,edge,wall))})
    }
  }
  if(track.original){
    const tower=at((pitBounds[id]?.[1]??116)+18),edge=tower.width+5.52+8
    info.tower=local(tower,edge,roadHeight(tower,edge,wall),tower.grade)
  }
  if(id==='BR')info.span=at(867).width+5.52+2.25
  if(id==='CA')info.span=at(1740).width+5.52+4.5
  if(id==='DE')info.depth=track.landmarks[0].radius+wall+18.4
  if(id==='TR')info.towers=[-1,1].map(side=>local(at(side*(Math.floor(169/bay)*bay+23.53)),wall+18.19))
  if(id==='MX'){
    // Use the actual occupied sectors, leaving the same gaps as foroSol().
    const {foroSolSections}=await import('./landmarks.js')
    info.suites=Array.from(foroSolSections(path,true),({center,front,rows,side,shift,index,span})=>({
      frame:local(center,side*(front+rows*.89)),side,shift,index,span,top:rows*.62+7.75
    }))
  }
  if(id==='US7'||id==='US8'){
    const base=s=>{const p=point(s);return p.y-wall*p.bank}
    if(id==='US7')info.boxes=Array.from({length:13},(_,i)=>{
      const s=(i-6)*14,a=base(s-7),b=base(s+7)
      return local(point(s),wall+54.55,(a+b)/2,(b-a)/14)
    })
    else info.boxes=Array.from({length:8},(_,i)=>{
      const s=(i-3.5)*bay
      return local(point(s),wall+2.97+31*.83,base(s))
    })
  }
  return info
}
const selected=process.argv.slice(2)
const data={}
for(const track of tracks)if(selected.includes(track.id))data[track.id]=await frames(track)
process.stdout.write(JSON.stringify(data))
