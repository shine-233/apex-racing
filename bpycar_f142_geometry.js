/** Browser portion of bpycar_f142_source.mjs. The generated binary is private to bpycar.py. */
import * as T from 'three'
import {vehicle} from './models.js'
import {cars,route,tracks} from './catalog.js'
import {Drive} from './drive.js'
import {cockpit} from './cockpit.js'
import {bodySections} from './ferrari458-profile.js'
import {assemblyArchive} from './bpycar_archive.js'
const {parts,groups,resources,put,walk,makeGroup,finish,pullAssembly,pullImage}=assemblyArchive(collection,{
  tyre:'Pirelli / road compound',expandedGrille:true,
  shiftLight:(name,k)=>name==='shift-lights'?k:undefined
})
Object.assign(globalThis,{pullAssembly,pullImage})

const samples={},tips=[]
const sections={
  '01 Coachwork':['Front wing','Rear quarter','Door skin','Sill','Deck','Front bumper','Rear apron','Wheel wells'],
  '02 Trim':['Mirror','Door latch','Door seals','Rear plate','Nose badge'],
  '03 Ducts and exhaust':['Shoulder inlet','Front screen','Aero blade','Rear screen','Rear duct','Exhaust'],
  '04 Glazing and canopy':['Door glass','Roof','Windscreen','Canopy','Engine glass'],
  '05 Lighting':['Stop lamp','Headlamp'],
  '06 Rear aero':['Diffuser'],
  '07 Cockpit tub':['Interior','Seat','Interior door','Interior mirror'],
  '20 F136 V8 and transmission':['V8 bank','Engine bay']
}
const section=(name)=>Object.keys(sections).find(key=>sections[key].includes(name))
globalThis.F142={
  tips, start:0, category:'', side:0,
  cut(name,side=0){
    if(this.category)for(const m of this.parent.children.slice(this.start)){
      m.userData.bpySection=this.category;m.userData.bpySide=this.side
    }
    this.start=this.parent.children.length;this.category=name;this.side=side
  },
  take(fields,side=0){
    for(const [name,fn] of Object.entries(fields)){
      const nx=/lens|projector/.test(name)?128:/surround|casting|ramp|grille|exit|pod|seat|snorkel|tunnel/.test(name)?112:56
      const ny=/surround|casting|ramp|exit|grille|pod|seat|shield/.test(name)?52:28
      const xyz=new Float32Array((nx+1)*(ny+1)*3)
      for(let y=0;y<=ny;y++)for(let x=0;x<=nx;x++)xyz.set(fn(x/nx,y/ny),3*(y*(nx+1)+x))
      samples[name+side]={offset:put(xyz),nx,ny}
    }
  }
}
function collection(mesh,model){
  const handles=model.materials??{}
  return section(mesh.userData.bpySection)||(mesh.material===handles.glass?'04 Glazing and canopy':
    mesh.material===handles.paint?'01 Coachwork':mesh.material===handles.white||mesh.material===handles.red?'05 Lighting':'02 Trim')
}
function instruments(model,car){
  const {root,cluster,wheel,panel}=cockpit(car,model.body.userData.bonnet)
  // The runtime uses a separate camera for the cockpit overlay. In a physical
  // scene the driver's eye belongs just forward of the fixed carbon seat back.
  const eye=[-.343,.952,.15]
  const path=route(tracks.find(t=>t.id==='IT')??tracks[0])
  const sim=new Drive(path,car,{assist:true,stability:true,wet:false,race:false,laps:3})
  panel.update(sim)
  root.updateMatrixWorld(true)
  const dashboard=makeGroup('Driver / eye point','08 Dashboard',eye)
  cluster.name='Tachometer and twin displays'
  for(const node of root.children){
    if(node===wheel||node.name==='steering-column')walk(node,dashboard,'09 Steering and paddles',model)
    else if(node===cluster||node.userData.bpyTrim)walk(node,dashboard,'08 Dashboard',model)
  }
  const {start,range}=panel.roadDials.find(dial=>dial.name==='tach')
  return {eye,tach:{start,range,limit:car.rpm,steps:wheel.userData.shiftSteps}}
}
globalThis.produceAssembly=id=>{
  globalThis.apexAuthoring=true
  let state=0xf142000+id
  Math.random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}
  const car=cars[id],model=vehicle(car,car.color,false)

  model.root.updateMatrixWorld(true)
  const frame=makeGroup('Sprung mass','01 Coachwork',[0,0,0])
  const owners={}
  for(const node of model.body.children){
    const {bpySection:name,bpySide:side}=node.userData
    if(name==='Coarse'||name==='Interior dash')continue
    if(node.material===model.materials?.paint && node.isMesh && !node.geometry.attributes.panelCarbon){
      // A paint mask for the display model follows the doors, skirts and
      // ferrules. It is stored as vertex data so the artist can paint it.
      const pos=node.geometry.attributes.position,weight=new Uint8Array(pos.count),p=new T.Vector3()
      for(let i=0;i<pos.count;i++){
        p.fromBufferAttribute(pos,i).applyMatrix4(node.matrix)
        const lower=1-T.MathUtils.smoothstep(p.y,.21+.054*Math.max(0,p.z),.265+.054*Math.max(0,p.z))
        weight[i]=Math.round(255*Math.max(lower,name==='Sill'?.93:name==='Aero blade'?.8:0))
      }
      node.geometry.setAttribute('panelCarbon',new T.BufferAttribute(weight,1,true))
    }
    let parent=frame
    if(name&&name!=='Rear aero'){
      const label=name+(side?side<0?' L':' R':'')
      parent=owners[label]??=makeGroup(label,section(name),[0,0,0],frame)
    }
    walk(node,parent,section(name),model)
  }
  const {fixed,forward,rear}=model.body.userData.bonnet
  const hardware=[]
  for(const {index,pivot,axle} of model.wheels){
    const corner=['FL','FR','RL','RR'][index]
    axle.name=corner+' / axle'
    const {rotor,thickness,plane,rim,spokes,pistons}=pivot.userData.brakeFit
    hardware.push({corner,rotor,thickness,plane,rim,spokes,pistons})
    const parts=[...axle.children]
    for(const name of ['Disc and bell','Removable wheel',...Array.from({length:5},(_,i)=>'Wheel bolt '+(i+1))]){
      const owner=new T.Group()
      owner.name=corner+' / '+name
      axle.add(owner)
      const matches=parts.filter(child=>(child.userData.bpyWheel??'Removable wheel')===name)
      if(name.startsWith('Wheel bolt'))owner.position.copy(matches[0].position)
      for(const child of matches){child.position.sub(owner.position);owner.add(child)}
    }
    pivot.updateMatrixWorld(true)
    walk(pivot,null,'1'+index+' Wheel '+corner,model,corner+' / suspension')
  }
  const {eye,tach}=instruments(model,car)
  return {id,eye,tach,name:car.brand+' '+car.name,car:{width:car.width,length:car.length,height:car.height,base:car.base,wheels:car.wheels},
    fit:{fixedEnd:fixed,frontScale:forward,rearScale:rear},stations:bodySections,parts,groups,resources,hardware,
    seats:[],tips,samples,...finish()}
}
