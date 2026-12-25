import {Box3, Group, Matrix4, Mesh, Vector3} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

export function offlineTrim(parent,key){
  const group=new Group()
  group.name='992-offline-'+key
  group.userData.offline992=key
  parent.add(group)
  return group
}

// Groups supplied by the cockpit factory have already been batched per
// finish. All of them share wheel space and contain static geometry only.
// Keep the material identities, especially the red paint and dark rubber.
const wheelRanges=new WeakMap()
export function batchWheelTrim(wheel){
  const byMaterial=new Map()
  const pieces=wheel.children.filter(child=>child.visible && child.userData.offline992)
  for(const group of pieces){
    group.updateMatrix()
    for(const child of group.children){
      if(!child.isMesh || !child.visible || Array.isArray(child.material))return
      const {geometry,material}=child
      if(!byMaterial.has(material))byMaterial.set(material,[])
      byMaterial.get(material).push({key:group.userData.offline992,geometry,matrix:group.matrix})
    }
  }
  if(!pieces.length)return
  const merged=[]
  for(const [material,parts] of byMaterial){
    const ranges=[],indices=[],surfaces=[]
    let offset=0
    for(const {geometry,matrix,key} of parts){
      const {index}=geometry,start=indices.length,vertices=geometry.attributes.position.count
      for(let i=0;i<(index?.count??vertices);i++)indices.push(offset+(index?index.getX(i):i))
      offset+=vertices
      ranges.push({key,start,count:indices.length-start})
      surfaces.push(geometry.clone().setIndex(null).applyMatrix4(matrix))
    }
    const surface=mergeGeometries(surfaces)
    for(const copy of surfaces)copy.dispose()
    if(!surface){
      for(const mesh of merged)mesh.geometry.dispose()
      return
    }
    surface.setIndex(indices)
    const mesh=new Mesh(surface,material)
    mesh.name='992-wheel-trim'
    mesh.matrixAutoUpdate=false
    wheelRanges.set(mesh,ranges)
    merged.push(mesh)
  }
  for(const piece of pieces){
    piece.removeFromParent()
    for(const child of piece.children)child.geometry.dispose()
  }
  wheel.add(...merged)
}

// Place the remaining offline triangles first once on installation. LOD
// toggles are then just a draw range change. A later GLB can repartition
// these ranges using their updated offsets, without retaining GLB objects.
function applyCoverage(mesh,groups){
  const ranges=wheelRanges.get(mesh)
  const hidden=range=>groups.get(range.key)?.covered===true
  if(!ranges.some(hidden))return null
  const {geometry}=mesh
  const visible=ranges.filter(range=>!hidden(range))
  if(!visible.length)return show=>{mesh.visible=!show}
  const count=visible.reduce((sum,range)=>sum+range.count,0)
  const next=visible.concat(ranges.filter(hidden))
  if(next.some((range,i)=>range!==ranges[i])){
    const data=geometry.index.array,original=data.slice()
    let at=0
    for(const range of next){
      data.set(original.subarray(range.start,range.start+range.count),at)
      range.start=at
      at+=range.count
    }
    geometry.index.needsUpdate=true
    wheelRanges.set(mesh,next)
  }
  const previous=geometry.drawRange.count
  return show=>geometry.setDrawRange(0,show?count:previous)
}

// Sample small regions of the Blender surfaces only when a GLB is installed.
// Web exports merge distant components by finish, so a single mesh's overall
// bounding box (or name) cannot certify that a particular component exists.
// Centres and tolerances use cockpit-blender.py's local millimetres.
const dash=[
  {origin:[386,-159,-545],yaw:-.196,parts:{
    keys:[-64,-32,0,32,64].map(x=>[x,-77,18,14,2,2]),
    leftDial:[[-111,-82,19,11,11,1.5],[-111,-82,12,12,12,2]],
    rightDial:[[111,-82,19,11,11,1.5],[111,-82,12,12,12,2]],
    air:[[-61,-113,23.5,13,4,1],[61,-113,23.5,13,4,1],[0,-113,20,5,21,1.5],
      ...[-1,1].flatMap(side=>[-14,14].map(y=>[side*113,-113+y,18,2,1,1]))]
  }},
  {origin:[332,-329,-404],pitch:.35,parts:{
    crown:[[-14,107,0,3,2,5],[14,107,0,3,2,5],[0,110,0,6,1.5,6]],
    seams:[[-57,10,0,3,1,50],[57,10,0,3,1,50]],
    climate:[-30,0,30].map(x=>[x,15,-99,11,3,6])
  }},
  {origin:[-252,-277,-565],yaw:.118,pitch:-.041,parts:{
    ignition:[[-28,0,6,3,6,2],[28,0,6,3,6,2],[0,0,35,12,17,2]]
  }}
]
function wheelDial(x,y,z=0){
  // Distinct samples of the outer bezel, grip and inner cap. A nearby
  // spoke switch or the next dial should not replace an absent shell.
  return [[x,y+23,z+28,2,2,2],[x,y-21,z+33,2,1.5,2],[x,y+16,z+37,2,1,1.5]]
}
const steering=[{origin:[0,0,0],parts:{
  'dial-PASM':wheelDial(-102,-56),
  'dial-PTV+':wheelDial(-69,-95),
  'dial-ESC TC':wheelDial(69,-95),
  'dial-MODE':wheelDial(102,-56),
  leftRoller:[[-129,0,22,5,6,2],[-129,0,16,9,15,2]],
  rightRoller:[[129,0,22,5,6,2],[129,0,16,9,15,2]],
  guard:[[-156,-56,24,2,5,2],[-124,-56,24,2,5,2],[-140,-37,25,5,2,2]]
}}]

// Precompute a broad phase in eye or wheel space. The final hit still uses
// the exact local frame. Reading each visible position once is important when
// changing view from the chase camera at speed on a lower-end device.
function prepare({origin,yaw=0,pitch=0,parts}){
  const matrix=new Matrix4().makeRotationY(yaw).multiply(new Matrix4().makeRotationX(pitch))
  matrix.setPosition(...origin)
  const bounds=new Box3()
  const pieces=Object.entries(parts).map(([key,regions])=>{
    const boxes=regions.map(([x,y,z,dx,dy,dz])=>{
      const box=new Box3(new Vector3(x-dx,y-dy,z-dz),new Vector3(x+dx,y+dy,z+dz))
      bounds.union(box)
      return box
    })
    return {key,boxes}
  })
  bounds.applyMatrix4(matrix)
  return {bounds,inverse:matrix.invert(),pieces}
}
const fixedFrames=dash.map(prepare),movingFrames=steering.map(prepare)
const {leftRoller,rightRoller}=steering[0].parts
const gtFrames=[prepare({origin:[0,0,0],parts:{leftRoller,rightRoller,'dial-MODE':wheelDial(99,-55,-2.8)}})]

function findTrim(root,frames,skip,groups){
  const vertex=new Vector3(),local=new Vector3(),meshBounds=new Box3()
  const pending=frames.map(({bounds,inverse,pieces})=>({bounds,inverse,
    parts:pieces.filter(({key})=>groups.has(key)).map(({key,boxes})=>({key,boxes:boxes.slice()}))
  })).filter(frame=>frame.parts.length)
  function visit(node,parent){
    if(node===skip||!node.visible||!pending.some(frame=>frame.parts.length))return
    if(node.matrixAutoUpdate)node.updateMatrix()
    const matrix=new Matrix4().multiplyMatrices(parent,node.matrix)
    if(node.isMesh)sample(node,matrix)
    for(const child of node.children)visit(child,matrix)
  }
  function sample({geometry,material},matrix){
    const positions=geometry.getAttribute('position')
    if(!positions || material?.visible===false)return
    const {index,drawRange,boundingBox}=geometry
    if(boundingBox)meshBounds.copy(boundingBox).applyMatrix4(matrix)
    const candidates=pending.filter(frame=>frame.parts.length && (!boundingBox||meshBounds.intersectsBox(frame.bounds)))
    if(!candidates.length)return
    const seen=index?new Uint8Array(positions.count):null
    const count=index?index.count:positions.count
    function draw(start,length){
      const first=Math.max(drawRange.start,start),end=Math.min(count,start+length,drawRange.start+drawRange.count)
      const stop=end-(end-first)%3
      for(let i=first;i<stop && candidates.length;i++){
        const k=index?index.getX(i):i
        if(seen){
          if(seen[k]||k>=positions.count)continue
          seen[k]=1
        }
        vertex.fromBufferAttribute(positions,k).applyMatrix4(matrix)
        for(let f=candidates.length-1;f>=0;f--){
          const {bounds,inverse,parts}=candidates[f]
          if(!bounds.containsPoint(vertex))continue
          local.copy(vertex).applyMatrix4(inverse)
          for(let j=parts.length-1;j>=0;j--){
            const {key,boxes}=parts[j]
            for(let n=boxes.length-1;n>=0;n--)if(boxes[n].containsPoint(local))boxes.splice(n,1)
            if(!boxes.length){groups.get(key).covered=true;parts.splice(j,1)}
          }
          if(!parts.length)candidates.splice(f,1)
        }
      }
    }
    if(Array.isArray(material)){
      for(const {start,count,materialIndex} of geometry.groups)if(material[materialIndex]?.visible)draw(start,count)
    }else draw(0,count)
  }
  visit(root,new Matrix4().makeScale(1000,1000,1000))
}

// The wheel anchor has already been reset to identity for reparenting. Its
// contents use unscaled wheel coordinates, independently of the live steering.
export function match992Trim(cabin,model,wheelTrim,carId){
  if(wheelTrim.name!=='RS992WheelTrim' || ![33,60,61].includes(carId))return ()=>{}
  const groups=new Map(),batches=[]
  cabin.traverse(node=>{
    const ranges=wheelRanges.get(node)
    if(ranges && node.visible){
      batches.push(node)
      for(const {key} of ranges)groups.set(key,{covered:false})
    }
    const key=node.userData.offline992
    if(key && node.visible && (key!=='guard'||carId===33))groups.set(key,{node,covered:false})
  })
  findTrim(model,fixedFrames,wheelTrim,groups)
  findTrim(wheelTrim,carId===33?movingFrames:gtFrames,null,groups)
  const controls=batches.map(mesh=>applyCoverage(mesh,groups)).filter(Boolean)
  const matched=Array.from(groups.values()).filter(part=>part.node && part.covered)
  return show=>{
    for(const {node} of matched)node.visible=!show
    for(const toggle of controls)toggle(show)
  }
}
