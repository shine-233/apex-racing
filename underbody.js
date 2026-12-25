import * as T from 'three'
import {plankWidth,plankLength,plankBevel,plankContactDepth} from './formula-skid-dimensions.js'

const columns=80,rows=160
// A rival can be created before the player selects that same car. The two
// levels have different body and wheel meshes, so keep their bakes separate.
const playerFootprints=new WeakMap(),rivalFootprints=new WeakMap()

function rasterize(root,width,length){
  const floor=new Float32Array(columns*rows).fill(Infinity)
  const ceiling=new Float32Array(floor.length).fill(-Infinity)
  // Keep the lowest interval in the hot arrays. Only columns where separate
  // draws leave an actual gap need a sorted list of upper intervals. This
  // avoids treating an elevated wing and the floor below as one tall wall.
  const upper=new Array(floor.length)
  const base=new Float32Array(floor.length).fill(Infinity)
  const crown=new Float32Array(floor.length).fill(-Infinity)
  const touched=new Uint16Array(floor.length)
  function insert(cell,low,high){
    if(floor[cell]===Infinity){floor[cell]=low;ceiling[cell]=high;return}
    if(high<floor[cell]){
      const layers=upper[cell]??=[]
      layers.unshift(floor[cell],ceiling[cell])
      floor[cell]=low;ceiling[cell]=high
      return
    }
    if(low<=ceiling[cell]){
      floor[cell]=Math.min(low,floor[cell])
      ceiling[cell]=Math.max(high,ceiling[cell])
      const layers=upper[cell]
      if(!layers)return
      let count=0
      while(count<layers.length&&layers[count]<=ceiling[cell]){
        ceiling[cell]=Math.max(ceiling[cell],layers[count+1]);count+=2
      }
      if(count)layers.splice(0,count)
      if(!layers.length)upper[cell]=undefined
      return
    }
    const layers=upper[cell]??=[]
    let start=0
    while(start<layers.length&&layers[start+1]<low)start+=2
    let end=start
    while(end<layers.length&&layers[end]<=high){
      low=Math.min(low,layers[end]);high=Math.max(high,layers[end+1]);end+=2
    }
    layers.splice(start,end-start,low,high)
  }
  const projection=new T.Matrix4().makeScale(columns/width,1,-rows/length)
  projection.setPosition(columns/2-.5,0,rows/2-.5)
  const transform=new T.Matrix4(),first=new T.Vector3(),second=new T.Vector3(),third=new T.Vector3()
  const instance=new T.Matrix4(),local=new T.Matrix4()
  root.updateWorldMatrix(true,true)
  // Bake in vehicle space even when the rig is already parked on a banked grid.
  projection.multiply(new T.Matrix4().copy(root.matrixWorld).invert())
  function draw(position,indices,startIndex,endIndex){
    let used=0
    const matrix=transform.elements
    const aligned=position.itemSize===3&&!position.normalized&&!position.isInterleavedBufferAttribute&&
      matrix[3]===0&&matrix[7]===0&&matrix[11]===0&&matrix[15]===1&&
      position.array instanceof Float32Array&&matrix[1]===0&&matrix[2]===0&&matrix[4]===0&&matrix[6]===0&&matrix[8]===0&&matrix[9]===0
    const values=position.array
    for(let offset=startIndex;offset+2<endIndex;offset+=3){
      const start=indices?indices[offset]*3:offset*3
      const middle=indices?indices[offset+1]*3:start+3
      const end=indices?indices[offset+2]*3:start+6
      if(aligned){
        first.x=matrix[0]*values[start]+matrix[12]
        second.x=matrix[0]*values[middle]+matrix[12]
        third.x=matrix[0]*values[end]+matrix[12]
      }else{
        first.fromBufferAttribute(position,indices?indices[offset]:offset).applyMatrix4(transform)
        second.fromBufferAttribute(position,indices?indices[offset+1]:offset+1).applyMatrix4(transform)
        third.fromBufferAttribute(position,indices?indices[offset+2]:offset+2).applyMatrix4(transform)
      }
      const left=Math.max(0,Math.ceil(Math.min(first.x,second.x,third.x)))
      const right=Math.min(columns-1,Math.floor(Math.max(first.x,second.x,third.x)))
      if(left>right)continue
      if(aligned){
        first.z=matrix[10]*values[start+2]+matrix[14]
        second.z=matrix[10]*values[middle+2]+matrix[14]
        third.z=matrix[10]*values[end+2]+matrix[14]
      }
      const top=Math.max(0,Math.ceil(Math.min(first.z,second.z,third.z)))
      const bottom=Math.min(rows-1,Math.floor(Math.max(first.z,second.z,third.z)))
      if(top>bottom)continue
      if(aligned){
        first.y=matrix[5]*values[start+1]+matrix[13]
        second.y=matrix[5]*values[middle+1]+matrix[13]
        third.y=matrix[5]*values[end+1]+matrix[13]
      }
      second.sub(first);third.sub(first)
      const area=second.x*third.z-second.z*third.x
      if(Math.abs(area)<1e-8)continue
      for(let row=top;row<=bottom;row++)for(let column=left;column<=right;column++){
        const across=column-first.x,along=row-first.z
        const weightB=(across*third.z-along*third.x)/area
        const weightC=(along*second.x-across*second.z)/area
        // Shared edges on a tessellated sheet can land one floating-point
        // rounding step outside both triangles. Overlap is harmless because
        // each draw uses extrema, so retain that narrow boundary on both.
        if(weightB< -1e-9||weightC< -1e-9||weightB+weightC>1+1e-9)continue
        const level=first.y+weightB*second.y+weightC*third.y,cell=row*columns+column
        if(base[cell]===Infinity)touched[used++]=cell
        base[cell]=Math.min(base[cell],level)
        crown[cell]=Math.max(crown[cell],level)
      }
    }
    for(let i=0;i<used;i++){
      const cell=touched[i]
      if(crown[cell]>=0&&base[cell]<=1.6)insert(cell,Math.max(0,base[cell]),crown[cell])
      base[cell]=Infinity;crown[cell]=-Infinity
    }
  }
  function opaque(material){return material&&material.visible!==false&&!material.transparent}
  root.traverseVisible(mesh=>{
    if(!mesh.isMesh)return
    const {material,geometry}=mesh
    const grouped=Array.isArray(material)
    if(!grouped&&!opaque(material))return
    const {index,attributes:{position},drawRange,groups}=geometry
    if(!position)return
    const firstIndex=Math.max(0,drawRange.start)
    const endIndex=Math.min(index?.count??position.count,drawRange.start+drawRange.count)
    if(firstIndex>=endIndex)return
    local.multiplyMatrices(projection,mesh.matrixWorld)
    const instances=mesh.isInstancedMesh?mesh.count:1
    for(let i=0;i<instances;i++){
      if(mesh.isInstancedMesh){
        mesh.getMatrixAt(i,instance)
        transform.multiplyMatrices(local,instance)
      }else transform.copy(local)
      if(grouped){
        for(const group of groups){
          if(!opaque(material[group.materialIndex]))continue
          draw(position,index?.array,Math.max(firstIndex,group.start),Math.min(endIndex,group.start+group.count))
        }
      }else if(geometry.userData.groundSections){
        // Separate the old trim draws when measuring clearances. Combining
        // their extrema would fill gaps between a wing and the chassis.
        let start=firstIndex
        for(const end of geometry.userData.groundSections){
          if(end>start)draw(position,index?.array,start,Math.min(endIndex,end))
          if(end>=endIndex)break
          start=Math.max(start,end)
        }
      }else draw(position,index?.array,firstIndex,endIndex)
    }
  })
  return {floor,ceiling,upper}
}

// All rays start at texel centres. Traverse the grid once per direction,
// then share the exact cell intervals across every origin in the bake.
function groundRay(steps,across,along,vertical){
  const stepX=1/Math.abs(across),stepZ=1/Math.abs(along)
  const signX=Math.sign(across),signZ=Math.sign(along)
  let nextX=stepX*.5,nextZ=stepZ*.5,east=0,south=0,enter=0
  let count=0
  while(enter<1.6&&Math.abs(east)<columns&&Math.abs(south)<rows){
    const exit=Math.min(1.6,nextX,nextZ)
    const step=steps[count++]??={}
    step.east=east;step.south=south;step.offset=south*columns+east
    step.bottom=enter*vertical;step.top=exit*vertical
    if(exit===nextX){east+=signX;nextX+=stepX}
    if(exit===nextZ){south+=signZ;nextZ+=stepZ}
    enter=exit
  }
  return count
}

// For a given origin on one axis, the cells inside the car's projected
// bounds are a contiguous interval in traversal order. Clip the two axes
// independently so the inner loop need not visit the empty border or test
// for wrapping at every cell. Each entry stores an exclusive upper bound.
function clipAxis(steps,count,axis,low,high,starts,ends){
  // Increasing distance moves monotonically on either axis. Visit origins
  // in the opposite direction so each boundary advances at most count times.
  const sign=steps[count-1][axis]<0?-1:1
  const near=sign>0?low:-high,far=sign>0?high:-low
  let first=0,end=0
  for(let origin=sign>0?starts.length-1:0;origin>=0&&origin<starts.length;origin-=sign){
    const from=near-sign*origin,to=far-sign*origin
    while(first<count&&sign*steps[first][axis]<from)first++
    if(end<first)end=first
    while(end<count&&sign*steps[end][axis]<=to)end++
    starts[origin]=first;ends[origin]=end
  }
}

function traceGround(root,width,length){
  const {floor,ceiling,upper}=rasterize(root,width,length)
  const pixels=new Uint8Array(floor.length)
  let left=columns,right=-1,top=rows,bottom=-1
  for(let cell=0;cell<floor.length;cell++){
    if(floor[cell]===Infinity)continue
    const x=cell%columns,z=Math.floor(cell/columns)
    left=Math.min(left,x);right=Math.max(right,x)
    top=Math.min(top,z);bottom=Math.max(bottom,z)
  }
  if(right<left)return pixels
  const startX=new Uint16Array(columns),endX=new Uint16Array(columns)
  const startZ=new Uint16Array(rows),endZ=new Uint16Array(rows)
  const occlusion=new Float32Array(floor.length),samples=48,steps=[]
  for(let ray=0;ray<samples;ray++){
    const angle=ray*2.399963229728653,vertical=Math.sqrt((ray+.5)/samples)
    const horizontal=Math.sqrt(1-vertical*vertical)
    const across=horizontal*Math.cos(angle)*columns/width,along=horizontal*Math.sin(angle)*rows/length
    const count=groundRay(steps,across,along,vertical),falloff=2.6/(vertical*vertical)
    clipAxis(steps,count,'east',left,right,startX,endX)
    clipAxis(steps,count,'south',top,bottom,startZ,endZ)
    for(let row=0;row<rows;row++){
      if(startZ[row]===endZ[row])continue
      for(let column=0;column<columns;column++){
        const cell=row*columns+column
        const first=Math.max(startX[column],startZ[row]),limit=Math.min(endX[column],endZ[row])
        for(let index=first;index<limit;index++){
          const step=steps[index],next=cell+step.offset
          let low=floor[next]
          if(step.top<low)continue
          if(step.bottom>ceiling[next]){
            const layers=upper[next]
            if(!layers)continue
            let i=0
            while(i<layers.length&&step.bottom>layers[i+1])i+=2
            if(i===layers.length||step.top<layers[i])continue
            low=layers[i]
          }
          const hit=Math.max(step.bottom,low)
          occlusion[cell]+=1/(1+hit*hit*falloff)
          break
        }
      }
    }
  }
  for(let row=1;row<rows-1;row++)for(let column=1;column<columns-1;column++){
    const cell=row*columns+column
    let total=0
    for(const delta of [-columns,0,columns]){
      const line=cell+delta
      total+=(delta?1:2)*(occlusion[line-1]+2*occlusion[line]+occlusion[line+1])
    }
    const border=Math.min(1,column/6,(columns-1-column)/6,row/6,(rows-1-row)/6)
    pixels[cell]=Math.round(255*border*total/(samples*16))
  }
  return pixels
}

export function groundProjection(root,roadHeight,staticSurface=false){
  const patches=root.children.filter(mesh=>mesh.name==='underbody-occlusion'||mesh.name==='wheel-contact')
  // A stopped chassis may still steer, compress or be moved by its parent.
  // Cache each patch's complete transform independently on fixed race decks.
  const previous=staticSurface?patches.map(()=>({world:new T.Matrix4(),vertices:null})):null
  const matrix=new T.Matrix4(),gradient=new T.Vector2()
  for(const mesh of patches)mesh.geometry.attributes.position.setUsage(T.DynamicDrawUsage)
  function publish(vertices,first,last){
    if(last<first)return
    const start=first*vertices.itemSize+2,end=last*vertices.itemSize+3
    const pending=vertices.updateRanges[0]
    if(pending){
      const limit=Math.max(end,pending.start+pending.count)
      pending.start=Math.min(start,pending.start)
      pending.count=limit-pending.start
    }else vertices.addUpdateRange(start,end-start)
    vertices.needsUpdate=true
  }
  function project(index){
    if(!root.visible)return
    root.updateWorldMatrix(true,false)
    for(let slot=0;slot<patches.length;slot++){
      const mesh=patches[slot]
      if(!mesh.visible)continue
      if(mesh.matrixAutoUpdate)mesh.updateMatrix()
      const transform=matrix.multiplyMatrices(root.matrixWorld,mesh.matrix).elements
      const vertices=mesh.geometry.attributes.position
      const prior=previous?.[slot]
      if(prior?.vertices===vertices&&prior.version===vertices.version&&prior.index===index&&prior.world.equals(matrix))continue
      const bias=mesh.name==='wheel-contact'?.006:.004
      const horizontalSq=transform[8]*transform[8]+transform[10]*transform[10]
      let first=vertices.count,last=-1
      for(let offset=0;offset<vertices.count;offset++){
        const across=vertices.getX(offset),along=vertices.getY(offset)
        const east=transform[12]+across*transform[0]+along*transform[4]
        const south=transform[14]+across*transform[2]+along*transform[6]
        const level=transform[13]+across*transform[1]+along*transform[5]
        gradient.set(0,0)
        const surface=roadHeight(index,east,south,level-bias,gradient)
        const rate=transform[9]-gradient.x*transform[8]-gradient.y*transform[10]
        let height=rate>.5?T.MathUtils.clamp((surface+bias-level)/rate,-.35,.35):0
        // On a tilted chassis, raising a contact vertex moves it horizontally
        // as well. Near a kerb crest the new point can lie on another face.
        // Refine only for a lateral displacement exceeding two millimetres.
        if(height*height*horizontalSq>.002*.002&&Math.abs(height)<.35){
          const x=east+height*transform[8],z=south+height*transform[10]
          const y=level+height*transform[9]
          gradient.set(0,0)
          const road=roadHeight(index,x,z,y-bias,gradient)
          const slope=transform[9]-gradient.x*transform[8]-gradient.y*transform[10]
          if(slope>.5)height=T.MathUtils.clamp(height+(road+bias-y)/slope,-.35,.35)
        }
        if(Math.abs(vertices.getZ(offset)-height)<.0001)continue
        vertices.setZ(offset,height)
        if(last<0)first=offset
        last=offset
      }
      publish(vertices,first,last)
      if(prior){prior.world.copy(matrix);prior.index=index;prior.vertices=vertices;prior.version=vertices.version}
    }
  }
  function restore(){
    if(previous)for(const prior of previous)prior.vertices=null
    for(const mesh of patches){
      const vertices=mesh.geometry.attributes.position
      let first=vertices.count,last=-1
      for(let offset=0;offset<vertices.count;offset++){
        if(vertices.getZ(offset)===0)continue
        vertices.setZ(offset,0)
        if(last<0)first=offset
        last=offset
      }
      publish(vertices,first,last)
    }
  }
  return {project,restore}
}

// Visual wear only. Integrate pressure over simulation time and use the
// existing spark distribution to locate the actual strip touching the road.
function skidFinish(attribute,start,bands){
  const stride=18 // two triangles, three vertices, three colour bytes
  const data=attribute.array,original=data.slice(start,start+bands*stride)
  const wear=new Float32Array(bands),pressures=new Float32Array(bands)
  let session,reset,previous,dirty=false
  function publish(){
    if(!attribute.updateRanges.length)attribute.addUpdateRange(start,original.length)
    attribute.needsUpdate=true
  }
  return (sim,pressure=0,cooling=0,samplePressure,sample)=>{
    const now=sim?.clock
    if(!Number.isFinite(now)||session!==sim||now<previous){
      if(dirty){
        data.set(original,start);publish();dirty=false
      }
      if(session)wear.fill(0)
      session=sim;reset=sim?.resetSerial;previous=now
      return
    }
    const dt=now-previous
    previous=now
    // Recovering to the track interrupts the stroke but keeps prior wear.
    if(reset!==sim.resetSerial){reset=sim.resetSerial;return}
    if(!(dt>0&&dt<=.125&&pressure>0)||!samplePressure||!Number.isFinite(cooling))return
    samplePressure(sample,pressures)
    const dose=dt*(1-.67*T.MathUtils.clamp(cooling,0,1))
    let changed=false
    for(let i=0;i<bands;i++){
      if(!(pressures[i]>0)||wear[i]>=1)continue
      // Uneven polishing leaves longitudinal streaks in the skid block.
      const grain=.68+.32*Math.sin(i*4.73+.93)**2
      wear[i]=Math.min(1,wear[i]+dose*grain*Math.min(1,pressures[i]))
      const tint=wear[i]*grain,from=i*stride
      const r=Math.round(original[from]+93*tint)
      const g=Math.round(original[from+1]+86*tint)
      const b=Math.round(original[from+2]+78*tint)
      if(data[start+from]===r&&data[start+from+1]===g&&data[start+from+2]===b)continue
      for(let j=start+from;j<start+from+stride;j+=3){data[j]=r;data[j+1]=g;data[j+2]=b}
      changed=dirty=true
    }
    if(changed)publish()
  }
}

function formulaPlank(body,base){
  const contact=plankContactDepth(base),halfWidth=plankWidth/2,sole=.0295,skid=sole-.001
  const sections=[
    [-.824,.058,.092,.104],[-.714,.035,.064,halfWidth],[-.677,sole,.041,halfWidth],
    [1.329,sole,.041,halfWidth],[contact-plankLength/2,skid,.088,halfWidth],
    [contact+plankLength/2,skid,.108,halfWidth],[contact+plankLength/2+.021,.052,.111,.112]
  ]
  const fittings=[-.61,.015,.64,1.256],sides=12
  const bands=24
  const faces=(sections.length-1)*12+8+fittings.length*2*sides*7+(bands-1)*2
  const positions=new Float32Array(faces*9),colors=new Uint8Array(positions.length)
  let cursor=0
  const resin=new T.Color(0x73624f),edge=new T.Color(0x39332e),mount=new T.Color(0x21232a)
  const titanium=new T.Color(0x94928c),recess=new T.Color(0x33353a)
  function triangle(first,second,third,tint){
    positions.set(first,cursor)
    positions.set(second,cursor+3)
    positions.set(third,cursor+6)
    for(let point=0;point<3;point++){
      colors[cursor++]=Math.round(tint.r*255)
      colors[cursor++]=Math.round(tint.g*255)
      colors[cursor++]=Math.round(tint.b*255)
    }
  }
  function quad(first,second,third,last,tint){
    triangle(first,second,third,tint)
    triangle(first,third,last,tint)
  }
  const rings=sections.map(([depth,bottom,top,width])=>[
    [-width,bottom+.003,depth],[-width+plankBevel,bottom,depth],
    [width-plankBevel,bottom,depth],[width,bottom+.003,depth],
    [width,top,depth],[-width,top,depth]
  ])
  let skidStart
  for(let index=1;index<rings.length;index++){
    const front=rings[index-1],back=rings[index]
    const plate=index===5?titanium:resin
    const finish=[edge,plate,edge,mount,mount,mount]
    for(let side=0;side<front.length;side++){
      const next=(side+1)%front.length
      if(index===5&&side===1){
        skidStart=cursor
        const extent=halfWidth-plankBevel
        for(let i=0;i<bands;i++){
          const x0=extent*(2*i/bands-1),x1=extent*(2*(i+1)/bands-1)
          quad([x0,skid,front[1][2]],[x1,skid,front[1][2]],
            [x1,skid,back[1][2]],[x0,skid,back[1][2]],titanium)
        }
        continue
      }
      quad(front[side],front[next],back[next],back[side],finish[side])
    }
  }
  for(const ring of [rings[0].slice().reverse(),rings.at(-1)]){
    for(let point=2;point<ring.length;point++)triangle(ring[0],ring[point-1],ring[point],mount)
  }
  for(const depth of fittings)for(const side of [-1,1]){
    const center=[side*.094,sole-.00015,depth]
    function rim(step,radius,height){
      const angle=step*2*Math.PI/sides
      return [center[0]+radius*Math.cos(angle),height,depth+radius*Math.sin(angle)]
    }
    // Alternate corner and edge-midpoint radii for a hexagonal tool socket
    // while retaining twelve segments around the circular outer seat.
    function socket(step,height){return rim(step,.0038*(step%2?Math.sqrt(.75):1),height)}
    for(let step=0;step<sides;step++){
      const first=rim(step,.008,sole-.0008),next=rim(step+1,.008,sole-.0008)
      const a=socket(step,center[1]),b=socket(step+1,center[1])
      const c=socket(step,sole-.0008),d=socket(step+1,sole-.0008)
      triangle(center,a,b,mount)
      quad(a,c,d,b,recess)
      quad(c,first,next,d,titanium)
      quad(first,rim(step,.012,sole+.0001),rim(step+1,.012,sole+.0001),next,recess)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(positions,3))
  const finish=new T.BufferAttribute(colors,3,true).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('color',finish)
  body.userData.updateSkid=skidFinish(finish,skidStart,bands)
  geometry.computeVertexNormals()
  const material=new T.MeshStandardMaterial({vertexColors:true,metalness:.34,roughness:.53,side:T.DoubleSide})
  const plank=new T.Mesh(geometry,material)
  plank.name='formula-skid-plank'
  body.add(plank)
}

export function underbody(root,body,car,low=false,sharedMap=null){
  const width=car.width+1.6,length=car.length+1.6
  if(!low&&car.type==='F'&&[1,2,4].includes(car.id))formulaPlank(body,car.base)
  const footprints=low?rivalFootprints:playerFootprints
  let footprint=footprints.get(car)
  if(!footprint){
    footprint=new T.DataTexture(traceGround(root,width,length),columns,rows,T.RedFormat)
    footprint.magFilter=T.LinearFilter
    footprint.minFilter=T.LinearMipmapLinearFilter
    footprint.generateMipmaps=true
    footprint.userData.owned=true
    footprints.set(car,footprint)
  }
  // A rival grid shares only the immutable mip chain. Its conforming road
  // vertices, sprung height and pitch/roll uniforms stay per vehicle.
  const map=sharedMap??footprint.clone()
  const material=new T.MeshBasicMaterial({map,color:0x030509,transparent:true,depthWrite:false,opacity:.87})
  const lift=new T.Vector3()
  material.contactLift=lift
  material.customProgramCacheKey=()=> 'vehicle-ground-visibility-conforming'
  material.onBeforeCompile=shader=>{
    shader.uniforms.contactLift={value:lift}
    const varying='varying float groundRise;\n'
    if(shader.vertexShader)shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      groundRise=position.z;`)
    shader.fragmentShader=varying+'uniform vec3 contactLift;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      float rise=dot(contactLift,vec3(vMapUv-.5,1.))-groundRise;
      // Widen the penumbra as the sprung mass rises, using existing mipmaps.
      float penumbra=clamp((rise-.012)*9.,0.,2.4);
      diffuseColor.a*=texture2D(map,vMapUv,penumbra).r*clamp(1.-rise*2.8,.14,1.13);`)
  }
  const mesh=new T.Mesh(new T.PlaneGeometry(width,length,low?4:14,low?8:24),material)
  mesh.name='underbody-occlusion';mesh.rotation.x=-Math.PI/2;mesh.position.y=.016
  material.updateContactLift=()=>lift.set(width*Math.sin(body.rotation.z),length*Math.sin(body.rotation.x),body.position.y)
  mesh.onBeforeRender=material.updateContactLift
  root.add(mesh)
  return mesh
}
