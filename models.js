import {wetTyreFlash} from './race-rain-lamp.js'
import * as T from 'three'
import {sculpt,hasSpecialBody} from './sculpt.js'
import {bindGT3Wing} from './gt3.js'
import {simplifyPanel} from './body-panel-strip.js'
import {steeringAngle} from './coachkit.js'
import {forgedWheel,lowWheel,mergeWheel} from './rims.js'
import {jeskoCover} from './jesko.js'
import {slick} from './slick.js'
import {bindRivalFormulaWing,formulaCar} from './formula.js'
import {glassEdge,rivalFinish,vehicleFinish} from './vehicle-finish.js'
import {lampFinish} from './body-lamp-optics.js'
import {underbody} from './underbody.js'
import {sharePanelMap} from './panel-maps.js'
import {gridPanel,sharedPanel} from './rival-panels.js'
import {carbonWeave} from './carbon-weave.js'

export const basic=color=>new T.MeshBasicMaterial({color,side:T.DoubleSide})
export const touringSpoiler=speed=>T.MathUtils.smoothstep(speed*3.6,78,104)
export const metal=(color,metalness=0.34,roughness=0.36)=>new T.MeshStandardMaterial({color,metalness,roughness,side:T.DoubleSide})
// Sample the wheel arch in body space. The hub can steer and compress while
// the shell pitches and rolls independently, including in mirror views.
function shadeWheelWells(body,wheels,width){
  const shell={value:body.matrixWorld}
  const installed=new Set()
  for(const {pivot,rest} of wheels){
    const arch={value:new T.Vector2(width/2,rest)}
    pivot.traverse(({material})=>{
      if(!material?.isMeshStandardMaterial||installed.has(material))return
      if(!material.userData.footprint&&!material.name.startsWith('wheel-'))return
      installed.add(material)
      material.wheelWell={shell,arch}
      const compile=material.onBeforeCompile,key=material.customProgramCacheKey()+'-wheel-well'
      material.customProgramCacheKey=()=>key
      material.onBeforeCompile=function(shader,renderer){
        compile.call(this,shader,renderer)
        if(!shader.fragmentShader.includes('#include <aomap_fragment>'))return
        shader.uniforms.wellBody=shell
        shader.uniforms.wellSize=arch
        shader.vertexShader=`uniform mat4 wellBody;
          uniform vec2 wellSize;
          varying float vWellCover;\n`+shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
          vec3 wellOffset=mat3(modelMatrix)*transformed+(modelMatrix[3].xyz-wellBody[3].xyz);
          float inset=wellSize.x-abs(dot(wellOffset,wellBody[0].xyz));
          float heightRatio=dot(wellOffset,wellBody[1].xyz)/wellSize.y;
          float upper=smoothstep(0.68,2.03,heightRatio);
          float recess=smoothstep(-0.028,0.147,inset);
          vWellCover=upper*(0.18+0.58*recess)*smoothstep(-0.105,0.018,inset);`)
        shader.fragmentShader='varying float vWellCover;\n'+shader.fragmentShader.replace('#include <aomap_fragment>',`#include <aomap_fragment>
          reflectedLight.indirectDiffuse*=1.-vWellCover;
          reflectedLight.indirectSpecular*=1.-0.82*vWellCover;`)
      }
    })
  }
}
export function add(parent,geometry,material,east=0,up=0,south=0){
  const mesh=new T.Mesh(geometry,material)
  mesh.position.set(east,up,south);parent.add(mesh);return mesh
}
const box=(parent,mat,east,up,south,width,height,depth)=>add(parent,new T.BoxGeometry(width,height,depth),mat,east,up,south)
export function texture(width,height,paint){
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height
  paint(canvas.getContext('2d'))
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
  return map
}
// Built on first use so importing this module never touches the DOM.
let contactMaterial
const contact=()=>contactMaterial??=new T.MeshBasicMaterial({map:texture(128,128,ctx=>{
  const fade=ctx.createRadialGradient(64,64,1,64,64,63)
  fade.addColorStop(0,'#000');fade.addColorStop(0.35,'#000e');fade.addColorStop(1,'#0000')
  ctx.fillStyle=fade;ctx.fillRect(0,0,128,128)
}),transparent:true,depthWrite:false})
function expandLocalPositions(values,output,indices,cursor){
  for(let vertex=0;vertex<indices.length;vertex++){
    const start=indices[vertex]*3
    output[cursor++]=values[start]+0
    output[cursor++]=values[start+1]+0
    output[cursor++]=values[start+2]+0
  }
}
// Object3D local transforms are affine. For unpacked positions and normals,
// write directly to the destination instead of copying then editing it in place.
function bakePositions(source,output,indices,matrix){
  for(let cursor=0;cursor<output.length;cursor+=3){
    const start=indices?indices[cursor/3]*3:cursor
    const x=source[start],y=source[start+1],z=source[start+2]
    output[cursor]=matrix[0]*x+matrix[4]*y+matrix[8]*z+matrix[12]
    output[cursor+1]=matrix[1]*x+matrix[5]*y+matrix[9]*z+matrix[13]
    output[cursor+2]=matrix[2]*x+matrix[6]*y+matrix[10]*z+matrix[14]
  }
}
function bakeNormals(source,output,indices,matrix){
  for(let cursor=0;cursor<output.length;cursor+=3){
    const start=indices?indices[cursor/3]*3:cursor
    const x=source[start],y=source[start+1],z=source[start+2]
    const east=matrix[0]*x+matrix[3]*y+matrix[6]*z
    const up=matrix[1]*x+matrix[4]*y+matrix[7]*z
    const south=matrix[2]*x+matrix[5]*y+matrix[8]*z
    const scale=1/(Math.sqrt(east*east+up*up+south*south)||1)
    output[cursor]=east*scale
    output[cursor+1]=up*scale
    output[cursor+2]=south*scale
  }
}
function expandAttribute(source,target,indices,offset=0){
  const size=target.itemSize,values=source.array,output=target.array
  if(!indices&&!source.isInterleavedBufferAttribute){
    output.set(values,offset*size)
    return
  }
  const stride=source.data?.stride??size,base=source.offset??0
  let cursor=offset*size
  if(indices&&size===3&&stride===3&&base===0){
    for(let vertex=0;vertex<indices.length;vertex++){
      const start=indices[vertex]*3
      output[cursor++]=values[start]
      output[cursor++]=values[start+1]
      output[cursor++]=values[start+2]
    }
    return
  }
  const length=indices?.length??source.count
  for(let vertex=0;vertex<length;vertex++){
    const start=base+(indices?indices[vertex]:vertex)*stride
    for(let channel=0;channel<size;channel++)output[cursor++]=values[start+channel]
  }
}
function crewMaterial(material){
  return material.isMeshStandardMaterial&&!material.isMeshPhysicalMaterial&&!material.map&&!material.transparent&&material.emissive.getHex()===0
}

// Only plain, opaque body trim may use the vertex palette. Keep every
// material consulted by the lamp, glass, weather or impact controllers.
function trimPalette(parent){
  const eligible=new Set(),excluded=new Set([parent.userData.glazing])
  for(const {isMesh,isInstancedMesh,material:m,geometry} of parent.children){
    if(!isMesh||isInstancedMesh||excluded.has(m))continue
    if(!eligible.has(m)){
      if(!crewMaterial(m)||m.side!==T.DoubleSide||m.vertexColors||m.flatShading||m.name||m.opacity!==1||m.alphaTest||
        !m.visible||!m.depthTest||!m.depthWrite||m.polygonOffset||m.wireframe||!m.toneMapped||!m.fog||m.envMapIntensity!==1||
        m.onBeforeCompile!==T.Material.prototype.onBeforeCompile||m.onBeforeRender!==T.Material.prototype.onBeforeRender||
        Object.keys(m.userData).length||Object.values(m).some(value=>value?.isTexture)||
        [m.color.r,m.color.g,m.color.b,m.metalness,m.roughness].some(value=>!(value>=0&&value<=1))){
        excluded.add(m)
        continue
      }
      eligible.add(m)
    }
    if(Object.keys(geometry.attributes).some(key=>key!=='position'&&key!=='normal'&&key!=='uv')){
      excluded.add(m);eligible.delete(m)
    }
  }
  return eligible.size>1?eligible:null
}
function fillCrew(geometry,material,offset,count){
  const {color,crewFinish}=geometry.attributes
  color.setXYZ(offset,material.color.r,material.color.g,material.color.b)
  crewFinish.setXY(offset,material.roughness,material.metalness)
  for(let filled=1;filled<count;filled*=2){
    const end=offset+Math.min(filled,count-filled)
    color.array.copyWithin((offset+filled)*3,offset*3,end*3)
    crewFinish.array.copyWithin((offset+filled)*2,offset*2,end*2)
  }
}
function merge(parent,crewSurface,{deform=false,stripPanels=false,grid=false}={}){
  const palette=grid?trimPalette(parent):null
  if(palette)crewSurface=paletteMaterial()
  const groups=new Map()
  const identity=new T.Matrix4()
  const normalMatrix=new T.Matrix3()
  let largestSpill=0
  const inset=parent.children.some(mesh=>mesh.name==='pod-inset')
  for(const mesh of [...parent.children]){
    if(!mesh.isMesh||mesh.isInstancedMesh)continue
    mesh.updateMatrix()
    if(stripPanels)simplifyPanel(mesh)
    const material=crewSurface&&(palette?palette.has(mesh.material):crewMaterial(mesh.material))?crewSurface:mesh.material
    if(!groups.has(material))groups.set(material,{parts:[],count:0,vertices:0})
    const batch=groups.get(material)
    const {index,attributes}=mesh.geometry
    batch.count+=index?.count??attributes.position.count
    batch.vertices+=attributes.position.count
    batch.parts.push(mesh)
    parent.remove(mesh)
  }
  // Keep each original finish contiguous. The ground bake needs separate
  // height intervals even though the GPU only needs a single draw.
  if(palette){
    const batch=groups.get(crewSurface),byFinish=new Map()
    for(const mesh of batch.parts){
      if(!byFinish.has(mesh.material))byFinish.set(mesh.material,[])
      byFinish.get(mesh.material).push(mesh)
    }
    batch.parts=Array.from(byFinish.values()).flat()
  }
  for(const {parts,count,vertices} of groups.values()){
    if(!deform&&vertices<count)continue
    let remaining=0
    for(let part=parts.length-1;part>=0;part--){
      const {index,attributes}=parts[part].geometry
      const count=attributes.position.count
      if(index&&count<index.count&&count>remaining)largestSpill=Math.max(largestSpill,count)
      remaining+=index?.count??count
    }
  }
  const scratch=new ArrayBuffer(largestSpill*3*Float32Array.BYTES_PER_ELEMENT)
  const vectors=new T.BufferAttribute(undefined,3)
  const released=new WeakSet()
  for(const [material,{parts,count:corners,vertices}] of groups){
    const merged=new T.BufferGeometry()
    // The wheel, steering, suspension and wing pivots move rigidly. Only
    // panels that can crumple need independent corners for the CPU solver.
    const indexed=!deform&&vertices<corners
    const count=indexed?vertices:corners
    let indices
    if(indexed||grid&&vertices<corners){
      indices=vertices<65536?new Uint16Array(corners):new Uint32Array(corners)
      let cursor=0,base=0
      for(const {geometry} of parts){
        const {index,attributes}=geometry
        const length=index?.count??attributes.position.count
        for(let corner=0;corner<length;corner++)indices[cursor++]=base+(index?index.array[corner]:corner)
        base+=attributes.position.count
      }
      if(indexed)merged.setIndex(new T.BufferAttribute(indices,1))
    }
    for(const [name,attribute] of Object.entries(parts[0].geometry.attributes)){
      if(name==='uv'||material===crewSurface&&(name==='color'||name==='crewFinish'))continue
      const {array,itemSize,normalized,gpuType}=attribute
      const target=new T.BufferAttribute(new array.constructor(count*itemSize),itemSize,normalized)
      target.gpuType=gpuType
      merged.setAttribute(name,target)
    }
    const channels=Object.entries(merged.attributes)
    if(material===crewSurface){
      merged.setAttribute('color',new T.BufferAttribute(new Uint16Array(count*3),3,true))
      // Two normalized 16-bit channels fit one native WebGPU vertex slot.
      const Surface=palette?Uint16Array:Uint8Array
      merged.setAttribute('crewFinish',new T.BufferAttribute(new Surface(count*2),2,true))
    }
    const sections=palette&&material===crewSurface?[]:null
    let offset=0,priorMaterial
    for(let part=0;part<parts.length;part++){
      const {geometry,matrix,name:partName,material:sourceMaterial}=parts[part]
      if(sections&&priorMaterial!==sourceMaterial){
        if(offset)sections.push(offset)
        priorMaterial=sourceMaterial
      }
      parts[part]=null
      const {attributes}=geometry,index=indexed?null:geometry.index,length=index?.count??attributes.position.count
      if(material===crewSurface&&length)fillCrew(merged,sourceMaterial,offset,length)
      if(partName==='window-post')(merged.userData.windowPosts??=[]).push({offset,count:length})
      if(partName==='pod-floor')(merged.userData.podFloors??=[]).push({offset,count:length})
      const pane=partName==='pod-pane'||partName==='fender-mirror-pane',trim=partName==='pod-trim'
      if(pane||trim||partName==='fender-mirror-seal'||partName===(inset?'pod-inset':'pod-seal')){
        let flex
        if(!pane&&!trim){
          const columns=geometry.userData.gridColumns
          const rows=attributes.position.count/columns-1
          flex=Float32Array.from(index.array,vertex=>Math.floor(vertex/columns)/rows)
        }
        (merged.userData.mirrorParts??=[]).push({offset,count:length,flex,trim})
      }
      for(const [name,target] of channels){
        const source=attributes[name],size=target.itemSize
        if(name==='position'&&index&&size===3&&!source.isInterleavedBufferAttribute&&matrix.equals(identity)&&
          Object.is(matrix.elements[12],0)&&Object.is(matrix.elements[13],0)&&Object.is(matrix.elements[14],0)){
          expandLocalPositions(source.array,target.array,index.array,offset*3)
          continue
        }
        const transform=name==='position'||name==='normal'||name==='tangent'
        if(!transform){
          expandAttribute(source,target,index?.array,offset)
          continue
        }
        const tail=offset+length+source.count<=count
        const bytes=source.count*size*target.array.BYTES_PER_ELEMENT
        const deferred=index&&source.count<length&&(tail||bytes<=scratch.byteLength)
        vectors.itemSize=size
        vectors.normalized=target.normalized
        vectors.count=deferred?source.count:length
        if(!deferred)vectors.array=target.array.subarray(offset*size,(offset+length)*size)
        else if(tail)vectors.array=target.array.subarray(-source.count*size)
        else vectors.array=new target.array.constructor(scratch,0,source.count*size)
        const indices=deferred?null:index?.array
        const unpacked=size===3&&source.itemSize===3&&!source.isInterleavedBufferAttribute&&
          !source.normalized&&!target.normalized&&source.array instanceof Float32Array&&target.array instanceof Float32Array
        if(unpacked&&name==='position')bakePositions(source.array,vectors.array,indices,matrix.elements)
        else if(unpacked&&name==='normal')bakeNormals(source.array,vectors.array,indices,normalMatrix.getNormalMatrix(matrix).elements)
        else{
          expandAttribute(source,vectors,indices)
          if(name==='position')vectors.applyMatrix4(matrix)
          if(name==='normal')vectors.applyNormalMatrix(normalMatrix.getNormalMatrix(matrix))
          if(name==='tangent')vectors.transformDirection(matrix)
        }
        if(deferred)expandAttribute(vectors,target,index.array,offset)
      }
      offset+=length
      if(!released.has(geometry)){
        released.add(geometry)
        geometry.dispose()
      }
    }
    // Part transforms are baked into the vertices. Steering, suspension and
    // aero animation move the parent group, never the merged mesh itself.
    const render=grid?gridPanel(merged,indices,vertices):merged
    if(sections)render.userData.groundSections=[...sections,corners]
    add(parent,render,material).matrixAutoUpdate=false
  }
}
function paletteMaterial(){
  const surface=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide})
  surface.driverFinish=true
  surface.customProgramCacheKey=()=> 'driver-materials'
  surface.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec2 crewFinish; varying vec2 crewSurface;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      crewSurface=crewFinish;`)
    shader.fragmentShader='varying vec2 crewSurface;\n'+shader.fragmentShader.replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
      roughnessFactor=crewSurface.x;
      metalnessFactor=crewSurface.y;`)
  }
  return surface
}
function combineCrew(parts){
  const surface=paletteMaterial()
  for(const group of parts)merge(group,surface)
}
function openWheel(body,car,paint,black,glass,stripe,red){
  const nose=car.length/2
  const shell=(mat,offset,rows)=>{
    const path=new T.CatmullRomCurve3(rows.map(([south,half,level])=>new T.Vector3(half,level,south)))
    const vertices=[],indices=[]
    for(let row=0;row<=68;row++){
      const point=path.getPoint(row/68)
      for(let step=0;step<32;step++){
        const angle=step*Math.PI/16,shape=value=>Math.sign(value)*Math.abs(value)**0.65
        const rise=(shape(Math.sin(angle))+1)*0.5
        vertices.push(offset+point.x*shape(Math.cos(angle))*(1-rise*0.15),0.125+(point.y-0.125)*rise,point.z)
        const here=row*32+step,next=row*32+(step+1)%32
        if(row)indices.push(here-32,next-32,here,here,next-32,next)
      }
    }
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setIndex(indices);geo.computeVertexNormals();add(body,geo,mat)
  }
  shell(paint,0,[[-nose,0.01,0.16],[-nose+0.11,0.115,0.255],[-1.57,0.17,0.412],[-0.6,0.34,0.58],[0.14,0.38,0.56],[0.5,0.278,0.98],[1.47,0.25,0.604],[2.26,0.11,0.41]])
  box(body,black,0,0.12,0.62,1.71,0.045,2.22)
  add(body,new T.SphereGeometry(0.228,24,14),black,0,0.525,-0.085).scale.set(1,0.44,1.59)
  add(body,new T.SphereGeometry(0.155,24,14),stripe,0,0.653,0.005)
  box(body,glass,0,0.678,-0.12,0.26,0.064,0.072)
  add(body,new T.TorusGeometry(0.265,0.023,10,40),black,0,0.741,-0.058).rotation.x=Math.PI/2
  box(body,black,0,0.633,-0.325,0.033,0.234,0.038).rotation.x=0.17
  for(let layer=0;layer<4;layer++)box(body,layer===1?paint:black,0,0.096+layer*0.06,-nose+0.12+layer*0.1,1.96,0.034,0.182).rotation.x=-0.22
  for(const side of [-1,1]){
    shell(paint,side*0.448,[[-0.299,0.16,0.348],[-0.149,0.36,0.49],[0.344,0.362,0.526],[0.896,0.286,0.362],[1.435,0.085,0.194]])
    box(body,paint,0.96*side,0.18,-nose+0.2,0.039,0.23,0.44)
    box(body,black,0.53*side,0.38,-0.255,0.36,0.136,0.061)
    box(body,paint,0.53*side,0.59,-0.45,0.23,0.105,0.137)
    box(body,black,0.408*side,0.54,-0.447,0.21,0.032,0.038).rotation.z=side*0.42
    for(const end of [-1,1])for(const slope of [-1,1])for(const level of [0.224,0.407])box(body,black,side*0.43,level,end*car.base/2+slope*0.16,0.806,0.038,0.072).rotation.y=slope*side*0.46
  }
  box(body,red,0,0.28,2.279,0.105,0.163,0.038)
}
const rivalShapes=new WeakMap(),shapeOwners=new WeakMap(),rivalPanels=new WeakMap()
const raceGrids=new WeakMap()
// Count actual users, including two meshes on the same car. A whole scene
// can be disposed in one traversal or a rival can retire independently.
const gridResources=new WeakMap()
function keepGridResource(resource,mesh){
  let slot=gridResources.get(resource)
  if(!slot)gridResources.set(resource,slot={users:0,owners:new WeakSet()})
  slot.owners.add(mesh)
  slot.users++
}
function releaseGridResource(resource,mesh){
  const slot=gridResources.get(resource)
  if(!slot)return true
  if(!slot.owners.delete(mesh)||--slot.users)return false
  gridResources.delete(resource)
  return true
}

// Isolate each make within a race. The public single-car constructor still
// returns editable panel geometry for inspection, exports and lap ghosts.
function gridKey(rivals,car){
  if(!rivals||rivals.length<2||typeof structuredClone!=='function')return null
  let models=raceGrids.get(rivals)
  if(!models)raceGrids.set(rivals,models=new WeakMap())
  let key=models.get(car)
  if(!key)models.set(car,key={})
  return key
}
const wingHardware=new Set(['rs-wing-bearing','rs-wing-cylinder','rs-wing-rod','rs-wing-sleeve','touring-spoiler-rod','lift-shaft','lift-sleeve'])

function sameValues(left,right){
  if(left.constructor!==right.constructor||left.length!==right.length)return false
  for(let index=0;index<left.length;index++)if(!Object.is(left[index],right[index]))return false
  return true
}

function sameBuffer(first,second){
  if(first===second)return true
  if(!first||!second||first.itemSize!==second.itemSize||first.normalized!==second.normalized)return false
  return sameValues(first.array,second.array)
}

function sameShape(first,second){
  if(first===second)return true
  if(!sameBuffer(first.index,second.index))return false
  const names=Object.keys(first.attributes)
  return names.length===Object.keys(second.attributes).length&&names.every(name=>sameBuffer(first.attributes[name],second.attributes[name]))
}

function shapesFor(car){
  let shapes=rivalShapes.get(car)
  if(!shapes){
    shapes=new Map()
    rivalShapes.set(car,shapes)
  }
  return shapes
}

function copyPanels(children,materials){
  return children.map(child=>{
    const copy=child.clone()
    copy.traverse(mesh=>{
      if(!mesh.isMesh)return
      if(!materials.has(mesh.material)&&!gridResources.has(mesh.material)){
        const source=mesh.material,material=source.clone()
        // Grille programs close over a fixed projection and pitch only.
        if(source.grille||source.driverFinish){
          if(source.grille)material.grille={...source.grille}
          if(source.driverFinish)material.driverFinish=true
          material.onBeforeCompile=source.onBeforeCompile
          material.customProgramCacheKey=source.customProgramCacheKey
        }
        materials.set(source,material)
      }
      mesh.material=materials.get(mesh.material)??mesh.material
      // Grid meshes stay immutable until crumple.js detaches a writable
      // surface. Rigid assemblies are always shared across like models.
      if(mesh!==copy||sharedPanel(mesh.geometry))return
      const geometry=mesh.geometry.clone()
      sharePanelMap(mesh.geometry,geometry)
      geometry.userData=structuredClone(mesh.geometry.userData)
      mesh.geometry=geometry
    })
    return copy
  })
}

// Only the construction task needs the pristine material and rig template.
function copyBonnet(bonnet){
  if(!bonnet)return
  const copy={...bonnet}
  if(bonnet.mirrors)copy.mirrors=structuredClone(bonnet.mirrors)
  return copy
}

function rememberPanels(car,body,paint,head,grid){
  if(typeof structuredClone!=='function')return
  const {bonnet,hasRearWing,glazing,stopLens,gt3RearFit,formulaWing,activeWing,cornerAero}=body.userData
  if(bonnet&&Object.entries(bonnet).some(([key,value])=>!Number.isFinite(value)&&key!=='mirrors'&&!(key==='cap'&&typeof value==='function')))return
  if(activeWing&&!activeWing.bind||cornerAero&&!cornerAero.bind)return
  const wing=body.userData.flap??body.userData.spoiler
  const linkage=wing&&body.children.find(group=>group.name==='GT3 RS wing actuators'||group.name==='touring-spoiler-jacks')
  if(wing&&!linkage)return
  function supported(mesh){
    return mesh.isMesh&&!mesh.isInstancedMesh&&!mesh.material.map&&
      (mesh.material.grille||mesh.material.driverFinish||mesh.material.onBeforeCompile===T.Material.prototype.onBeforeCompile)&&
      mesh.material.onBeforeRender===T.Material.prototype.onBeforeRender
  }
  const moving=new Set([wing,linkage,formulaWing?.hinge,formulaWing?.ram.parent,activeWing?.hinge,activeWing?.supports])
  if(cornerAero)for(const {hinge} of cornerAero.panels)moving.add(hinge)
  for(const part of body.children){
    if(moving.has(part)){
      if(!part.children.every(supported))return
    }else if(!supported(part))return
  }
  const materials=new Map([[paint,paint.clone()],[glazing,glazing.clone()],[stopLens,stopLens.clone()]])
  // Only immutable fittings and vertex-colour trim can be retained. In
  // particular a panel follower installs its own motion shader after a hit.
  if(grid)body.traverse(({material})=>{
    if(!material?.isMeshStandardMaterial||material.isMeshPhysicalMaterial||material===glazing||
      material.transparent||Object.keys(material.userData).length||material.map||
      material.createNativeMaterial||material.carbonWeave||material.bodyShadeStrength||
      material.onBeforeRender!==T.Material.prototype.onBeforeRender)return
    if(material.driverFinish||material.grille||material.onBeforeCompile===T.Material.prototype.onBeforeCompile){
      materials.set(material,material)
    }
  })
  const fittings=grid&&new Set()
  if(grid)for(const [source,copy] of materials)if(source===copy)fittings.add(source)
  const panels=copyPanels(body.children,materials)
  const slot=group=>body.children.indexOf(group)
  const active=activeWing&&{bind:activeWing.bind,hinge:slot(activeWing.hinge),supports:slot(activeWing.supports)}
  const corners=cornerAero&&{bind:cornerAero.bind,panels:cornerAero.panels.map(({hinge,...state})=>({...state,hinge:slot(hinge)}))}
  rivalPanels.set(car,{panels,active,corners,fittings,bonnet:copyBonnet(bonnet),hasRearWing,exhaust:body.userData.exhaustOutlet,paint:materials.get(paint),
    glass:materials.get(glazing),light:materials.get(stopLens),head:materials.get(head),
    gt3RearFit:gt3RearFit&&{...gt3RearFit},wing:wing?.name,linkage:linkage?.name,formula:!!formulaWing})
  queueMicrotask(()=>rivalPanels.delete(car))
  return fittings
}

function installPanels(template,body,paint,glass,light,head,color){
  if(template.exhaust){
    const {point,second,axis}=template.exhaust
    body.userData.exhaustOutlet={point:point.clone(),second:second?.clone(),axis:axis?.clone()}
  }
  if(template.bonnet)body.userData.bonnet=copyBonnet(template.bonnet)
  if(template.gt3RearFit)body.userData.gt3RearFit={...template.gt3RearFit}
  if(template.hasRearWing!==undefined)body.userData.hasRearWing=template.hasRearWing
  const materials=new Map([[template.paint,paint.copy(template.paint)],[template.glass,glass.copy(template.glass)],
    [template.light,light.copy(template.light)]])
  // setHeadlightLevel closes over this car's material, even on a cache hit.
  if(template.head)materials.set(template.head,head.copy(template.head))
  body.add(...copyPanels(template.panels,materials))
  paint.color.set(color)
  if(template.wing)bindGT3Wing(body,body.getObjectByName(template.wing),body.getObjectByName(template.linkage))
  if(template.formula)bindRivalFormulaWing(body)
  if(template.active){
    const {active}=template,hinge=body.children[active.hinge],supports=body.children[active.supports]
    const update=active.bind(hinge,supports)
    body.userData.activeWing={hinge,supports,update}
    update(0,0)
  }
  if(template.corners){
    const panels=template.corners.panels.map(({hinge,axis,...state})=>({...state,hinge:body.children[hinge],axis:axis?.clone()}))
    body.userData.cornerAero={panels,update:template.corners.bind(panels)}
  }
}

function shareRivalShapes(shapes,wheels,body,grid){
  function share(mesh,key,wheel=false){
    let entry=shapes.get(key)
    if(!entry){
      entry={shapes,key,geometry:mesh.geometry,wheel,users:0}
      shapes.set(key,entry)
    }else if(!sameShape(entry.geometry,mesh.geometry))return
    mesh.geometry=entry.geometry
    entry.users++
    shapeOwners.set(mesh,entry)
  }
  if(grid)body.children.forEach((mesh,index)=>{
    if(mesh.isMesh&&sharedPanel(mesh.geometry))share(mesh,'panel:'+index)
  })
  for(const {pivot,front} of wheels){
    pivot.traverse(mesh=>{
      if(!mesh.isMesh)return
      // lowWheel owns a live material per corner. Cloning the caliper here
      // would disconnect its brake heat, dust and water updates.
      share(mesh,(front?'front:':'rear:')+mesh.material.name,true)
    })
  }
  const {flap,spoiler,formulaWing,activeWing,cornerAero}=body.userData
  const hinges=[flap,spoiler,formulaWing?.hinge,activeWing?.hinge]
  if(cornerAero)for(const panel of cornerAero.panels)hinges.push(panel.hinge)
  hinges.forEach((hinge,slot)=>hinge?.children.forEach((mesh,index)=>{
    if(mesh.isMesh&&!mesh.isInstancedMesh)share(mesh,'aero:'+slot+':'+index)
  }))
  if(formulaWing){
    share(formulaWing.ram,'aero:ram')
    share(formulaWing.socket,'aero:socket')
  }
  if(flap||spoiler||activeWing)for(const group of body.children){
    if(!group.isGroup)continue
    for(const mesh of group.children){
      if(mesh.isMesh&&wingHardware.has(mesh.name)&&!shapeOwners.has(mesh))share(mesh,mesh.name)
    }
  }
  if(typeof WeakRef!=='function')return
  for(const {geometry} of body.children){
    if(!geometry)continue
    for(const name of ['panelCarbon','panelAramid']){
      const mask=geometry.attributes[name]
      if(!mask)continue
      const key=name+':'+mask.array.length
      const shared=shapes.get(key)?.deref()
      if(!shared)shapes.set(key,new WeakRef(mask.array))
      else if(sameValues(shared,mask.array))mask.array=shared
    }
  }
}

// Moving GT3 parts have hinge-local coordinates. Keep the body's scuff
// shader and its rest-pose attributes off the flap and hydraulic cylinders.
// Moving parts have no panelRest coordinates. Separate their finishes after
// template cloning, even on cars with a fixed wing and moving controls.
function separateMovingFinish(body,paint,finish){
  const trim=body.children.find(mesh=>mesh.material?.userData.trimScuffs)?.material
  let wingTrim,wingPaint
  for(const group of body.children){
    if(!group.isGroup)continue
    for(const mesh of group.children){
      if(!mesh.isMesh)continue
      if(trim&&mesh.material===trim){
        if(!wingTrim){
          wingTrim=trim.clone()
          delete wingTrim.userData.trimScuffs
          if(trim.carbonWeave)carbonWeave(wingTrim)
        }
        mesh.material=wingTrim
      }else if(mesh.material===paint){
        if(!wingPaint){
          wingPaint=paint.clone()
          wingPaint.color=paint.color
          wingPaint.vehicleFinish=paint.vehicleFinish
          wingPaint.rivalVarnish=paint.rivalVarnish
          wingPaint.onBeforeRender=paint.onBeforeRender
          wingPaint.onBeforeCompile=paint.onBeforeCompile
          wingPaint.customProgramCacheKey=paint.customProgramCacheKey
          finish.push(wingPaint)
        }
        mesh.material=wingPaint
      }
    }
  }
}

export function vehicle(car,color,low=false,rivals=null){
  const root=new T.Group(),wheels=[],body=new T.Group(),deckOffsets=new Float32Array(4)
  root.add(body)
  const {type,length,width,height,base}=car,half=width/2,nose=length/2,formula=type==='F'
  const paint=new T.MeshPhysicalMaterial({color,metalness:0.47,roughness:0.211,clearcoat:1,clearcoatRoughness:0.091,side:T.DoubleSide})
  const grid=low&&gridKey(rivals,car),model=grid||car
  const template=low&&rivalPanels.get(model)
  let fittings=template?.fittings
  const black=template?null:metal(0x11131a,0.22,0.48),glass=metal(0x122133,0.64,0.119),silver=template?null:metal(0xafbac4,0.76,0.231)
  body.userData.glazing=glass
  body.userData.lowDetail=low
  if(!low)vehicleFinish(paint,glass)
  const unlitStopColor=formula?0x39050a:0xb40916
  const red=basic(unlitStopColor),white=basic(0xf3feff)
  white.userData.raceHeadLens=true
  const litHead=new T.Color(0xf3feff),unlitHead=new T.Color(0x88969e)
  let headLevel
  const unlitStop=new T.Color(unlitStopColor),positionLamp=new T.Color(0xe51b22)
  let positionLevel=0,stopOn=false,stopLevel,caliper
  function updateStopLens(){
    const level=stopOn?2:positionLevel
    if(level===stopLevel)return
    if(stopOn)red.color.set(0xff3611)
    else red.color.copy(unlitStop).lerp(positionLamp,positionLevel)
    // Keep the existing caliper animation independent of the position lights.
    if(caliper)caliper.color.copy(stopOn?red.color:unlitStop)
    stopLevel=level
    body.userData.setStopOptics?.(stopOn,positionLevel)
  }
  // lowWheel keys its generated wheel sets on the source rubber. Keep one
  // source per active rival model so the starting grid only builds each axle once.
  const shapes=low?shapesFor(model):null
  const rubber=shapes?.get('wheelSource')??metal(0x171719,0,0.84)
  body.userData.stopLens=red
  const stripe=template?null:basic(car.id%2?0xffc324:0xf2f5fd)
  const radius=car.wheelRadius??(formula?0.36:type==='U'?0.404:type==='B'?0.312:0.35)
  const modern=[1,2,4].includes(car.id)
  for(const side of [-1,1])for(const end of [-1,1]){
    const custom=car.wheels?.[end<0?0:1]
    const depth=custom?.[1]??(formula?(end===1?0.4:0.32):0.262),east=(custom?custom[0]/2:half-depth/2-(formula?0:0.031))*side
    const pivot=new T.Group(),axle=new T.Group()
    const rest=custom?.[2]??radius
    if(!low){
      const patch=add(root,new T.PlaneGeometry(depth*2.45,0.67,6,6),contact().clone(),east,0.018,end*base/2)
      patch.rotation.x=-Math.PI/2
      patch.name='wheel-contact'
      pivot.userData.getContactShadow=()=>patch
    }
    root.add(pivot);pivot.position.set(east,rest,end*base/2);pivot.add(axle)
    wheels.push({pivot,axle,rest,front:end<0,index:(end>0?2:0)+(side>0?1:0)})
    if(low){
      lowWheel(pivot,axle,side,depth,rest,end<0,car.id,{rubber})
      continue
    }
    if(modern){
      slick(pivot,axle,side,depth,rest,end<0,car)
      mergeWheel(axle);continue
    }
    if(custom){
      forgedWheel(pivot,axle,side,depth,rest,end<0,car.id,{silver,black,rubber})
      if(car.id===26&&end>0)jeskoCover(axle,side,depth,rest)
      mergeWheel(axle);continue
    }
    const disc=(mat,size,thick,offset)=>{
      const item=add(axle,new T.CylinderGeometry(size,size,thick,58),mat,side*offset)
      item.rotation.z=Math.PI/2
    }
    disc(rubber,rest,depth,0);disc(black,rest*0.76,0.01,depth/2);disc(silver,rest*0.54,0.015,depth/2+0.003)
    disc(black,radius*0.19,0.038,depth/2+0.008);disc(stripe,0.024,0.016,depth/2+0.025)
    if(!low){
      for(let vent=0;vent<24;vent++){
        const angle=vent*Math.PI/12
        add(axle,new T.SphereGeometry(0.009,6,4),black,side*(depth/2+0.011),Math.cos(angle)*radius*0.469,Math.sin(angle)*radius*0.469)
      }
      for(const groove of [-0.34,-0.14,0.14,0.34])add(axle,new T.TorusGeometry(radius,0.003,5,48),black,groove*depth).rotation.y=Math.PI/2
      box(pivot,caliper??=basic(unlitStopColor),side*(depth/2+0.014),0,-0.126,0.013,0.123,0.057)
      for(const edge of [0.74,0.92])add(axle,new T.TorusGeometry(radius*edge,0.007,6,48),edge===0.74?silver:formula?stripe:black,side*depth/2).rotation.y=Math.PI/2
      const spokes=5+car.id%6
      for(let spoke=0;spoke<spokes;spoke++)for(const split of [-1,1]){
        const angle=spoke*Math.PI*2/spokes+split*0.05
        box(axle,car.id%2?silver:black,side*(depth/2+0.026),Math.cos(angle)*radius*0.412,Math.sin(angle)*radius*0.412,0.012,0.68*radius,0.024).rotation.x=angle+split*0.091
      }
    }
    merge(axle)
  }
  if(template)installPanels(template,body,paint,glass,red,white,color)
  else{
    const genericFormula=formula&&!modern&&!hasSpecialBody(car.id)
    if(!formula||genericFormula)box(body,black,0,0.11,0,width*(formula?0.26:0.77),0.085,length*(formula?0.84:0.94))
    if(modern)formulaCar(body,car,paint,black,glass,stripe,red,low)
    else if(genericFormula)openWheel(body,car,paint,black,glass,stripe,red)
    else sculpt({parent:body,car,paint,black,glass,silver,red,white,radius,low})
    if('FGPR'.includes(type)&&!modern&&!body.userData.hasRearWing){
      const span=formula?1.14:width*0.955,level=height*(formula?0.965:type==='R'?1.02:0.942)
      box(body,black,0,level,nose-0.177,span,0.061,0.327).rotation.x=-0.105
      for(const side of [-1,1]){
        box(body,paint,side*span/2,level-0.042,nose-0.177,0.035,0.217,0.425)
        box(body,black,side*span*0.225,level*0.747,nose-0.21,0.037,level*0.5,0.11).rotation.x=0.22
      }
    }
    const {flap,spoiler,formulaWing,activeWing,cornerAero,steeringWheel,shiftLever,coolingFan,driver,driverTorso,grip,helmet,navigator,suspension}=body.userData
    if(flap){
      if(!low)carbonWeave(flap.children[0].material)
      merge(flap)
    }
    if(spoiler)merge(spoiler)
    if(formulaWing)merge(formulaWing.hinge)
    if(activeWing)merge(activeWing.hinge)
    if(cornerAero)for(const panel of cornerAero.panels)merge(panel.hinge)
    if(steeringWheel)merge(steeringWheel)
    if(shiftLever)merge(shiftLever.lever)
    if(coolingFan)merge(coolingFan.rotor)
    if(driver)combineCrew([driverTorso,grip,helmet,...(shiftLever?[shiftLever.palm]:[]),...(navigator?[navigator.head,navigator.suit,navigator.page]:[])])
    if(suspension)for(const part of suspension.frame.children)if(part.isGroup)merge(part)
    merge(body,null,{deform:true,stripPanels:!low&&!formula,grid:!!grid})
    if(low)fittings=rememberPanels(model,body,paint,white,grid)
    else glassEdge(body)
  }
  const {flap,driver,navigator}=body.userData
  if(!formula){
    // Install after panel caching so cold and warm builds use the same
    // shader and every vehicle keeps its own damage and lamp controls.
    lampFinish(red,1/length)
    lampFinish(white,-1/length)
  }
  if(low)rivalFinish(paint,glass)
  const finish=[glass,paint]
  const {spoiler,steeringWheel,activeWing,cornerAero,formulaWing}=body.userData
  if(flap||spoiler||steeringWheel||activeWing||cornerAero||formulaWing)separateMovingFinish(body,paint,finish)
  if(driver)driver.visible=false
  const ground=underbody(root,body,car,low,grid&&gridResources.has(grid.shadow)?grid.shadow:null)
  if(grid){
    grid.shadow=ground.material.map
    keepGridResource(grid.shadow,ground)
  }
  if(low){
    shareRivalShapes(shapes,wheels,body,grid)
    shapes.set('wheelSource',rubber)
  }
  if(!formula)shadeWheelWells(body,wheels,width)
  let triangles=0
  root.traverse(node=>{
    if(!node.isMesh)return
    if(fittings?.has(node.material))keepGridResource(node.material,node)
    triangles+=(node.geometry.index?.count??node.geometry.attributes.position.count)/3*(node.isInstancedMesh?node.count:1)
    node.castShadow=!node.material.transparent;node.receiveShadow=node.material.isMeshStandardMaterial===true
    if(node.material.userData?.wheelDepth)node.customDepthMaterial=node.material.userData.wheelDepth()
  })
  // Keep every authoring material in one handle table. Runtime callers still use
  // paint(value) as a mutator, while Blender/GLB export can classify meshes once.
  const materials={paint,glass,black,silver,red,white,rubber,stripe}
  return {root,body,wheels,deckOffsets,triangles,finish,materials,paint(value){paint.color.set(value)},setRearPositionLights(level){
    if(formula)return
    positionLevel=level
    updateStopLens()
  },setHeadlightLevel(level){
    if(formula||level===headLevel)return
    white.color.copy(unlitHead).lerp(litHead,level)
    headLevel=level
  },animate(spin,steer,brake,states,trim=0,airbrake=0,speed=0,rev=0,clock=0,sweep=0,sim){
    body.userData.setSteering?.(steeringAngle(car,steer))
    body.userData.shiftLever?.update(sim)
    if(driver)driver.visible=root.visible&&Boolean(states)
    if(driver?.visible){
      body.userData.driverArms.update()
      const turn=T.MathUtils.clamp(steer*speed*0.053,-0.182,0.182)
      body.userData.helmet.rotation.set(0,-turn,-turn*0.271)
      navigator?.update(clock)
    }
    body.userData.updateLights?.(rev,clock)
    body.userData.mp44Panel?.update(rev,speed,sim)
    body.userData.coolingFan?.update(rev,clock)
    body.userData.wipers?.update(sweep)
    body.userData.rearWiper?.update(sweep)
    if(body.userData.pointers)for(const pointer of body.userData.pointers)pointer.update(rev,speed,sim)
    body.userData.formulaWing?.update(trim)
    if(!sim)body.userData.updateSkid?.(null)
    body.userData.activeWing?.update(trim,speed,car.id===31?sim?.brake??Number(brake):brake,steer)
    body.userData.cornerAero?.update(speed,steer,brake,clock)
    body.userData.deploy?.(touringSpoiler(speed))
    if(flap){
      const angle=0.35*trim-0.48*airbrake
      if(flap.rotation.x!==angle){flap.rotation.x=angle;body.userData.updateStrut?.(angle)}
    }
    for(const {pivot,axle,front,index,rest} of wheels){
      const state=states?.[index]
      pivot.userData.updateWheel?.(state)
      const rotation=state?.spin??spin,angle=-(state?.steer??(front?steer:0))
      if(axle.rotation.x!==rotation)axle.rotation.x=rotation
      if(pivot.rotation.y!==angle)pivot.rotation.y=angle
      pivot.position.y=(state?.rollingRadius??rest)+(state?.bump??0)+(state?deckOffsets[index]:0)
    }
    body.userData.suspension?.update(wheels)
    const lit=formula?wetTyreFlash(states,clock):brake
    stopOn=Boolean(lit)
    updateStopLens()
  }}
}
export function dispose(object){
  object.removeFromParent()
  const released=new Set()
  function release(resource){
    if(!resource||released.has(resource)||typeof resource.dispose!=='function')return
    released.add(resource)
    resource.dispose()
  }
  function releaseMaterial(material,mesh){
    if(!material||!releaseGridResource(material,mesh))return
    if(material.map?.userData.owned&&releaseGridResource(material.map,mesh))release(material.map)
    release(material)
  }
  object.traverse(child=>{
    // Track cables, yacht rigging and spray own GPU buffers too. Cockpit
    // droplets have their own cleanup in the cockpit controller.
    if(!child.isMesh&&!child.isLine&&!(object.isScene&&child.isPoints))return
    if(child.isInstancedMesh)child.dispose()
    const shape=shapeOwners.get(child)
    if(shape){
      shapeOwners.set(child,null)
      if(--shape.users===0){
        shape.shapes.delete(shape.key)
        if(shape.wheel)shape.shapes.delete('wheelSource')
        release(shape.geometry)
      }
      if(shape.geometry!==child.geometry)release(child.geometry)
    }else if(shape===undefined)release(child.geometry)
    if(Array.isArray(child.material))child.material.forEach(material=>releaseMaterial(material,child))
    else releaseMaterial(child.material,child)
  })
}
