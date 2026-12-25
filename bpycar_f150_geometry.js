/** Browser portion of bpycar_f150_source.mjs. The generated binary is private to bpycar.py. */
import * as T from 'three'
import {vehicle} from './models.js'
import {cars,route,tracks} from './catalog.js'
import {Drive} from './drive.js'
import {cockpit} from './cockpit.js'
import {assemblyArchive} from './bpycar_archive.js'
const {parts,groups,resources,put,walk,makeGroup,finish,pullAssembly,pullImage}=assemblyArchive(collection,{
  tyre:'Pirelli / road compound',
  shiftLight:(name,k)=>name==='shift-lights'?k:undefined
})
Object.assign(globalThis,{pullAssembly,pullImage})

const samples={},tips=[]
const sections={
  '01 Coachwork': ['Front wing return','Rear haunch','Door skin','Bonnet','Rear spine'],
  '02 Trim': ['Mirror','Door latch','Door seals','Rear plate','Front wing badge'],
  '03 Ducts and exhaust': ['Side duct','Front radiator','Rear wing duct','Rear screen','Diffuser','Outer exhaust','Inner exhaust'],
  '04 Glazing and canopy': ['Door glass','Canopy'],
  '05 Lighting': ['Stop lamp','Rain lamp','Headlamp'],
  '06 Rear aero': ['Rear aero'],
  '07 Cockpit tub': ['Interior','Seat','Interior door','Interior mirror','Interior dash'],
  '20 V12 and hybrid': ['V12 bank']
}
const section=(name)=>Object.keys(sections).find(key=>sections[key].includes(name))
globalThis.F150={
  tips, start:0, category:'', side:0,
  cut(name,side=0){
    if(this.category)for(const m of this.parent.children.slice(this.start)){
      m.userData.bpySection=this.category;m.userData.bpySide=this.side
    }
    this.start=this.parent.children.length;this.category=name;this.side=side
  },
  take(fields,side=0){
    for(const [name,fn] of Object.entries(fields)){
      const nx=/ring|projector/.test(name)?128:/intake|scoop|grille|air|head|bay|snorkel|tunnel/.test(name)?112:56
      const ny=/intake|scoop|air|grille|head|bay|shield/.test(name)?52:28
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
  const eye=[-.326,.869,.173]
  const path=route(tracks.find(t=>t.id==='IT')??tracks[0])
  const sim=new Drive(path,car,{assist:true,stability:true,wet:false,race:false,laps:3})
  panel.update(sim)
  root.updateMatrixWorld(true)
  const dashboard=makeGroup('Driver / eye point','08 Dashboard',eye)
  cluster.name='TFT display'
  for(const node of root.children){
    if(node===wheel||node.name==='steering-column')walk(node,dashboard,'09 Steering and paddles',model)
    else if(node===cluster||node.userData.bpyTrim)walk(node,dashboard,'08 Dashboard',model)
  }
  return eye
}
function wing(body){
  const {hinge,update}=body.userData.activeWing
  hinge.name='Retractable rear plane';hinge.userData.bpySection='Rear aero'
  const jacks=body.getObjectByName('lift-shaft').parent
  jacks.name='Actuators';jacks.userData.bpySection='Rear aero'
  const members=[hinge,...jacks.children]
  for(const m of members)m.userData.bpyAero=[]
  for(let i=0;i<=36;i++){
    update(0,(97+41*i/36)/3.6)
    for(const m of members){m.updateMatrix();m.userData.bpyAero.push([i/36,...m.matrix.toArray()])}
  }
  update(0,0)
}
globalThis.produceAssembly=id=>{
  globalThis.apexAuthoring=true
  let state=0xf150000+id
  Math.random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}
  const car=cars[id],model=vehicle(car,car.color,false)
  wing(model.body)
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
        weight[i]=Math.round(255*Math.max(lower,name==='Rear haunch'?.82:name==='Rear wing duct'?.96:0))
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
    fit:{fixedEnd:fixed,frontScale:forward,rearScale:rear},stations:globalThis.F150.stations,parts,groups,resources,hardware,
    seats:[],tips,samples,...finish()}
}



