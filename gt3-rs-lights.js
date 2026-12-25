import {BufferAttribute} from 'three'
import {mix} from './gt3-profile.js'

const wave=t=>Math.sin(Math.PI*t)

// The return at the rear corner is short enough that pushing both surfaces
// out along Z exposes the side of the guide. Use a quarter ellipse with the
// same X and Z tangents as the side window and the rear light respectively.
export function rsLampTurn(start,end,t){
  const angle=t*Math.PI*.5
  return [mix(end[0],start[0],Math.cos(angle)),mix(start[1],end[1],t),mix(start[2],end[2],Math.sin(angle))]
}

export function rsSideOptics({patch,graphite,lipstick,black},side,sideLamp,sideGuide){
  // The first few millimetres disappear into the transverse end stop. Both
  // cheeks follow the guide around the tapered side of the cassette.
  for(const edge of [0,1]){
    const sign=edge*2-1
    const cheek=(u,v,stand)=>{
      const point=sideLamp(.287+.713*u,.769+sign*(.079+.046*v))
      point[0]+=side*stand
      return point
    }
    patch(lipstick,24,3,(u,v)=>cheek(u,v,.003-.0016*v+.0017*wave(v))).name='rs-tail-side-channel'
    patch(graphite,24,1,(u,v)=>cheek(u,1,.0014-.003*v)).name='rs-tail-side-seat'
  }
  patch(black,2,6,(u,v)=>{
    const p=sideGuide(0,v)
    p[0]-=side*u*(.004+.003*wave(v))
    return p
  }).name='rs-tail-side-stop'
}

// Each step in the mirrored reflector bank exposes a thin dark land between
// two emitters. The pitch and the lean are shared with the live cells.
export function rsLampBank({patch,graphite},bank,count){
  // One folded sheet across the entire array. The crests reach through
  // the underlying reflector only in the gaps between neighbouring cells.
  patch(graphite,4*(count-1),4,(u,v)=>{
    const shift=(.5+.09*(v-.5))/count
    const station=mix(shift,1-1/count+shift,u)
    const depth=.0064+.0026*wave((count-1)*u)**8
    return bank(station,mix(-.078,.103,v),depth)
  }).name='rs-tail-cell-partitions'
}

// The four-point headlamps, rear light bar and all stop cells share the
// existing lamp shader. Give the rear emitters different transmission
// profiles without creating a second stop material or a damage bypass.
function transmission(mesh,braking){
  const {geometry,name}=mesh
  const high=name==='gt3-deck-stop-cells',bank=name==='gt3-tail-emitter'
  const stop=high||bank
  const columns=geometry.userData.gridColumns??5
  // Both the deck and the cassette use a 4 x 4 lens per cell. The deck
  // geometry already contains all sixteen cells in row-major order.
  const rows=stop?4:geometry.attributes.position.count/columns-1
  const values=new Uint8Array(geometry.attributes.position.count*3)
  for(let i=0,j=0;i<values.length;i+=3,j++){
    const u=(j%columns)/(columns-1),v=(Math.floor(j/columns)%(rows+1))/rows
    let red,green,blue
    if(stop){
      const core=wave(u)*wave(v)
      const focus=.44+.56*Math.sqrt(core)
      red=focus*(braking?1:high?.058:.104)
      green=red*(braking?.62+.38*core:.36)
      blue=red*(braking?.74:.61)
    }else{
      const crown=wave(v)
      const edge=.39+.61*crown**.73
      // Keep the light pipe legible under braking, with the much brighter
      // lower bank and the high-mounted stop lamps taking the full drive.
      red=edge*(braking?.63:1)
      green=red*(braking?.38:.81)*(.54+.46*crown)
      blue=red*(.76+.24*crown)
    }
    values[i]=Math.round(255*red)
    values[i+1]=Math.round(255*green)
    values[i+2]=Math.round(255*blue)
  }
  return values
}

export function bindRSStopOptics(body,red){
  const lamps=body.children.filter(mesh=>mesh.material===red)
  const corners=lamps.reduce((n,{geometry})=>n+geometry.index.count,0)
  const brake=new Uint8Array(3*corners)
  red.vertexColors=true
  let cursor=0
  for(const mesh of lamps){
    const {geometry}=mesh
    geometry.setAttribute('color',new BufferAttribute(transmission(mesh,false),3,true))
    const bright=transmission(mesh,true)
    // The damage system expands indexed panels in insertion order. Prepare
    // the brake buffer in precisely that order, before releasing the panels.
    for(const vertex of geometry.index.array){
      brake[cursor++]=bright[3*vertex]
      brake[cursor++]=bright[3*vertex+1]
      brake[cursor++]=bright[3*vertex+2]
    }
  }
  let running,active=false
  body.userData.setStopOptics=enabled=>{
    if(active===enabled)return
    active=enabled
    // Binding lazily keeps the expanded, deformable mesh as the only live
    // owner. Changes to running-light intensity still use the lamp uniform.
    for(const mesh of body.children){
      if(mesh.material!==red)continue
      const color=mesh.geometry.attributes.color
      if(color.count===corners){
        running??=color.array.slice()
        color.array.set(enabled?brake:running)
      }else{
        // The authoring scene keeps individual indexed components.
        color.array.set(transmission(mesh,enabled))
      }
      color.needsUpdate=true
    }
  }
}
