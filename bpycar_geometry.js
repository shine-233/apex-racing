/** Browser portion of bpycar_source.mjs. The generated binary is private to bpycar.py. */
import * as T from 'three'
import {vehicle} from './models.js'
import {cars,route,tracks} from './catalog.js'
import {Drive} from './drive.js'
import {cockpit} from './cockpit.js'
import {stations} from './gt3-profile.js'
import {assemblyArchive} from './bpycar_archive.js'
const {parts,groups,resources,walk,makeGroup,finish,pullAssembly,pullImage}=assemblyArchive(collection,{
  tyre:'Michelin / road compound',
  shiftLight:(name,k)=>name==='tach-shift-strips'?k%7:undefined
})
Object.assign(globalThis,{pullAssembly,pullImage})

function collection(mesh,model){
  const handles=model.materials??{}
  if(mesh.userData.bpySection==='Cabin')return '07 Interior shell and seats'
  if(mesh.material===handles.glass)return '04 Glazing and seals'
  if(mesh.material===handles.paint)return '01 Coachwork'
  if(mesh.material===handles.white||mesh.material===handles.red||mesh.material.userData.lampCover||/lamp|led-|projector|tail-|marker-|reflector/.test(mesh.name))return '05 Lighting'
  if(/rs-wing|swan-neck|rs-fixed|wing-plate|main-wing|spoiler|gt3-wing/.test(mesh.name))return '06 Rear aero'
  if(/diffuser|outlet|splitter|radiator|inlet|duct|mesh|deck-screen/.test(mesh.name))return '03 Ducts and undertray'
  return '02 Trim and emblems'
}
function instruments(model,car){
  const rig=cockpit(car,model.body.userData.bonnet)
  const {root,cluster,wheel,panel,eye}=rig
  const path=route(tracks.find(t=>t.id==='IT')??tracks[0])
  const sim=new Drive(path,car,{assist:true,stability:true,wet:false,race:false,laps:3})
  panel.update(sim);panel.stopwatch.update(sim);panel.console.update(sim)
  panel.tach(sim);panel.sweep(sim)
  root.updateMatrixWorld(true)
  const dashboard=makeGroup('Driver / eye point','08 Cockpit',eye)
  cluster.name='Five instruments'
  for(const node of root.children){
    if(node===wheel)walk(node,dashboard,'09 Steering and paddles',model)
    else if(node===cluster||node.userData.bpyTrim||node.userData.bpyColumn||['Lap chronograph','center-console','pdk-selector'].includes(node.name))
      walk(node,dashboard,'08 Cockpit',model)
  }
  return eye
}
function articulateWing(body){
  // Retain the original unbatched mechanism. Positions and strut lengths come from
  // the same joint solver as the drive camera, including independent jack travel.
  const {flap,spoiler,deploy,updateStrut}=body.userData
  if(!flap&&!spoiler)return
  const links=body.getObjectByName(flap?'GT3 RS wing actuators':'touring-spoiler-jacks')
  const members=[flap||spoiler,...links.children.filter(n=>n.name!=='rs-wing-bearing')]
  for(const obj of members)obj.userData.bpyAero=[]
  const pose=value=>{
    if(flap){flap.rotation.x=value<0?.48*value:.35*value;updateStrut(flap.rotation.x)}
    else deploy(value)
    for(const obj of members)obj.updateMatrix()
  }
  for(let i=flap?-24:0;i<=24;i++){
    const value=i/24
    pose(value)
    for(const obj of members)obj.userData.bpyAero.push([value,...obj.matrix.toArray()])
  }
  pose(0)
}
globalThis.produceAssembly=id=>{
  globalThis.apexAuthoring=true
  // Procedural grain is deterministic across rebuilds, including the canvas textures.
  let state=0x9920000+id
  Math.random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}
  const car=cars[id],model=vehicle(car,car.color,false)
  articulateWing(model.body)
  model.root.updateMatrixWorld(true)
  const frame=makeGroup('Sprung mass','01 Coachwork',[0,0,0])
  const seats=model.body.userData.bpySeats
  const buckets={}
  for(const seat of seats){
    seat.name=seat.side<0?'Driver seat':'Passenger seat'
    buckets[seat.side]=makeGroup(seat.name,'07 Interior shell and seats',[0,0,0],frame)
  }
  for(const node of model.body.children)walk(node,buckets[node.userData.bpySeat]??frame,null,model)
  const hardware=[]
  for(const {index,pivot,axle} of model.wheels){
    const corner=['FL','FR','RL','RR'][index]
    axle.name=corner+' / axle'
    const {rotor,thickness,plane,rim,spokes,pistons}=pivot.userData.brakeFit
    hardware.push({corner,rotor,thickness,plane,rim,spokes,pistons})
    const parts=[...axle.children]
    for(const name of ['Disc and bell','Removable wheel','Centre nut']){
      const owner=new T.Group()
      owner.name=corner+' / '+name
      axle.add(owner)
      for(const child of parts)if((child.userData.bpyWheel??'Removable wheel')===name)owner.add(child)
    }
    walk(pivot,null,'1'+index+' Wheel '+corner,model,corner+' / suspension')
  }
  const eye=instruments(model,car)
  return {id,eye,name:car.brand+' '+car.name,car:{width:car.width,length:car.length,height:car.height,base:car.base,wheels:car.wheels},
    fit:model.body.userData.bpyFit,stations,parts,groups,resources,hardware,seats,...finish()}
}

