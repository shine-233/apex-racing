import * as T from 'three'

// Dimensions follow the existing rear crash structure in metres. The seals,
// retaining lips and lens sections are estimated, not manufacturer CAD.
const centre=.237,plate=2.424

// Batch each material before the main body merge. The lens and the stepped
// retaining ring are open at the rear where they meet the opaque backing.
function batch(parent,material,name){
  const positions=[],indices=[]
  function ring(x,y,sections,count=16,depth=plate,aspect=.9,slope=0){
    const start=positions.length/3
    for(let row=0;row<sections.length;row++){
      const [radius,z,hex]=sections[row]
      const offset=start+row*count
      if(radius===0){
        positions.push(x,y,depth+z)
        for(let i=0;i<count;i++)indices.push(offset-count+i,offset-count+(i+1)%count,offset)
        break
      }
      for(let i=0;i<count;i++){
        const angle=2*Math.PI*i/count
        const r=hex&&i%2?radius*Math.sqrt(.75):radius
        const dy=r*aspect*Math.sin(angle)
        positions.push(x+r*Math.cos(angle),y+dy,depth+z+slope*dy)
        if(!row)continue
        const a=offset-count+i,b=offset-count+(i+1)%count
        indices.push(a,b,a+count,b,b+count,a+count)
      }
    }
  }
  function finish(){
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    const mesh=new T.Mesh(geometry,material)
    mesh.name=name;parent.add(mesh)
    return mesh
  }
  return {ring,finish}
}

function fastener(seat,metal,x,y,z,slope=0){
  // The shank meets the underlying rail. The bottom and walls of the
  // socket are dark, so they retain their shape under direct sun.
  seat.ring(x,y,[[.00425,-.003],[.00425,.00045],[.0034,.00065]],12,z,1,slope)
  metal.ring(x,y,[[.0037,.0004],[.0037,.0023],[.00305,.003],
    [.0017,.003,true],[.00145,.00275,true]],12,z,1,slope)
  seat.ring(x,y,[[.00145,.00275,true],[.00145,.0012,true],[0,.0012]],12,z,1,slope)
}

// The two endplates lean by different amounts on the W11 and the newer
// cars. Keep the lens seats parallel to their mounting rail, even at the
// top and bottom of each lens. Centre coordinates match the original rig.
export function wingRainLamp(body,{carbon,red,titanium,black},light,face,low){
  const seats=low?null:batch(body,carbon,'wing-lamp-seats')
  const lenses=batch(body,red,'wing-lamp-lenses')
  const start=light(0),end=light(1),slope=(end[2]-start[2])/(end[1]-start[1])
  // The low-detail rail is a pentagonal cylinder. Sink the first ring into
  // that rail so the separate LED caps cannot float above it in side view.
  const lens=low?[[.006,-.013],[.0084,.003],[0,.0092]]:
    [[.0084,.0007],[.0084,.003],[.0073,.006],[.0042,.0084],[0,.0092]]
  const seat=[[.0095,-.010],[.0095,.0015],[.0091,.0023],[.0082,.0023],[.0082,.0006]]
  for(let i=0;i<9;i++){
    const [x,y,z]=light(.108+.098*i,face)
    seats?.ring(x,y,seat,12,z,.795,slope)
    lenses.ring(x,y,lens,low?6:16,z,.88,slope)
  }
  seats?.finish();lenses.finish()
  if(!low){
    const washers=batch(body,black,'wing-lamp-washers')
    const bolts=batch(body,titanium,'wing-lamp-bolts')
    for(const s of [.024,.976]){
      const [x,y,z]=light(s,face)
      fastener(washers,bolts,x,y,z,slope)
    }
    washers.finish();bolts.finish()
  }
}

export function formulaRainLamp(body,{black,carbon,titanium,red},low=false){
  const backing=new T.Mesh(low?new T.BoxGeometry(.104,.172,.006):lampPlate(),carbon)
  backing.name='rain-lamp-backplate'
  backing.position.set(0,centre,plate-.003)
  body.add(backing)
  const lenses=batch(body,red,'rain-lamp-lenses')
  const lens=low?[[.0101,0],[0,.011]]:
    [[.0101,.0034],[.0101,.0056],[.0093,.0075],[.0072,.00935],[.004,.01055],[0,.011]]
  const seal=[[.0126,-.0003],[.0126,.0027],[.0117,.004],[.0097,.004],[.0097,.001]]
  const lip=[[.01165,.00385],[.0113,.00445],[.0107,.00445],[.01045,.00385]]
  const seals=low?null:batch(body,black,'rain-lamp-seals')
  const lips=low?null:batch(body,titanium,'rain-lamp-retainers')
  for(let row=0;row<6;row++)for(let column=-1;column<=1;column++){
    const x=column*.029,y=.177+row*.024
    seals?.ring(x,y,seal)
    lips?.ring(x,y,lip)
    lenses.ring(x,y,lens,low?8:16)
  }
  lenses.finish()
  if(low)return
  // A continuous perimeter bead except for two drain slots at the bottom.
  // Keep the corner screw heads (x = 45 mm, y = +/-79 mm) accessible.
  function strip(name,x,y,z,width,height,depth,material=black){
    const part=new T.Mesh(new T.BoxGeometry(width,height,depth),material)
    part.name=name
    part.position.set(x,centre+y,plate+z)
    body.add(part)
  }
  strip('rain-lamp-seal-top',0,.0845,.001,.099,.002,.0024)
  strip('rain-lamp-seal-bottom',0,-.0845,.001,.048,.002,.0024)
  for(const side of [-1,1]){
    strip('rain-lamp-seal-side',side*.0505,0,.001,.002,.167,.0024)
    strip('rain-lamp-seal-bottom',side*.04075,-.0845,.001,.0175,.002,.0024)
    for(const edge of [-1,1]){
      const corner=new T.Mesh(new T.CylinderGeometry(.001,.001,.0024,8),black)
      corner.name='rain-lamp-seal-corner'
      corner.rotation.x=Math.PI/2
      corner.position.set(side*.0495,centre+edge*.0835,plate+.001)
      body.add(corner)
    }
  }
  // The shallow eyebrow shades the upper row from the overhead sun. Its
  // short returns are outside the LED columns and below the screw heads.
  strip('rain-lamp-visor',0,.073,.0055,.086,.0018,.0114,carbon)
  for(const side of [-1,1])strip('rain-lamp-visor-end',side*.0425,.068,.004,.001,.0082,.0084,carbon)
  for(const side of [-1,1])for(const edge of [-1,1]){
    fastener(seals,lips,side*.045,centre+edge*.079,plate)
  }
  seals.finish();lips.finish()
}

function lampPlate(){
  const x=.0515,y=.0855,r=.003
  const shape=new T.Shape()
  shape.moveTo(-x+r,-y)
  shape.lineTo(x-r,-y);shape.quadraticCurveTo(x,-y,x,-y+r)
  shape.lineTo(x,y-r);shape.quadraticCurveTo(x,y,x-r,y)
  shape.lineTo(-x+r,y);shape.quadraticCurveTo(-x,y,-x,y-r)
  shape.lineTo(-x,-y+r);shape.quadraticCurveTo(-x,-y,-x+r,-y)
  const geometry=new T.ExtrudeGeometry(shape,{depth:.005,bevelThickness:.0005,
    bevelSize:.0005,bevelSegments:2,curveSegments:4})
  return geometry.translate(0,0,-.0025)
}
