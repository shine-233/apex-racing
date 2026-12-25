/** Browser-side writer for an individual editable 992, F142 or F150 assembly. */
import * as T from 'three'

// Offsets address immutable 32-bit channels. Repeated grid topology, wheel
// normals, UVs and pigment need cross the browser boundary only once. The
// short key only chooses candidates. Compare EVERY word before reusing one.
export function channelArchive(){
  const candidates=new Map(), chunks=[]
  let cursor=0
  function put(view){
    const words=new Uint32Array(view.buffer,view.byteOffset,view.byteLength/4)
    let key=words.length
    for(let i=0;i<words.length;i++)key=Math.imul(key^words[i],16777619)
    const bucket=candidates.get(key)
    if(bucket){
      outer:for(const entry of bucket){
        if(entry.words.length!==words.length)continue
        for(let i=0;i<words.length;i++)if(entry.words[i]!==words[i])continue outer
        return entry.offset
      }
    }
    const entry={words,offset:cursor}
    if(bucket)bucket.push(entry)
    else candidates.set(key,[entry])
    chunks.push(words)
    cursor+=words.byteLength
    return entry.offset
  }
  function pack(){
    const blob=new Blob(chunks)
    candidates.clear()
    chunks.length=0
    return blob
  }
  return {put,pack}
}

const finishes={1:['Blackened fastener',0x181a1e,.64,.34],2:['Diamond cut aluminium',0xc7cbd0,.83,.23],
  3:['Wheel weights',0x8b8f94,.76,.44],4:['Warm alloy',0xa49c8f,.76,.275],
  5:['Black chrome',0x303440,.71,.18],8:['Carbon insert',0x282a30,.32,.41],9:['Warm titanium',0x8b806f,.7,.24],
  10:['Vermilion enamel',0xde2931,.28,.3],11:['Anodised nut',0x464852,.72,.29],
  12:['White enamel',0xeeeef1,.14,.26],14:['Bright fastener',0x989b9f,.72,.3]}

export function assemblyArchive(collection,{tyre,shiftLight,expandedGrille=false}){
  const {put,pack}=channelArchive()
  const textures=[], resources=[], groups=[], parts=[]
  const stored=new Map(), materials=new Map()
  const blockSize=3*1024*1024
  const instance=new T.Matrix4(), transform=new T.Matrix4(), tint=new T.Color()
  let packed
  function attrib(g, name, size){
    const a=g.attributes[name]
    if(!a)return null
    if(a.itemSize===size && a.array instanceof Float32Array && !a.isInterleavedBufferAttribute)return put(a.array)
    const values=new Float32Array(a.count*size)
    for(let i=0;i<a.count;i++){
      values[i*size]=a.getX(i)
      if(size>=2)values[i*size+1]=a.getY(i)
      if(size>=3)values[i*size+2]=a.getZ(i)
    }
    return put(values)
  }
  function storeGeometry(g){
    if(stored.has(g))return stored.get(g)
    if(!g.attributes.normal)g.computeVertexNormals()
    const count=g.attributes.position.count,index=g.index?.array
    // Distinct authored geometries may have equal positions but different
    // UVs, normals, shape keys or edit pivots. Preserve original object identity.
    const data={mesh:stored.size, count, vertices:attrib(g,'position',3), normals:attrib(g,'normal',3), uv:attrib(g,'uv',2),
      colors:attrib(g,'color',3), carbon:attrib(g,'panelCarbon',1), indices:index?put(index instanceof Uint32Array?index:new Uint32Array(index)):null, corners:index?.length??count,
      grid:g.userData.gridColumns??0,type:g.type}
    stored.set(g,data)
    return data
  }
  function surface(mesh,vehicle,instance){
    const m=mesh.material
    const handles=vehicle.materials??{}
    const paint=handles.paint??vehicle.finish?.[1]
    const glass=handles.glass??vehicle.finish?.[0]
    const red=handles.red,white=handles.white,silver=handles.silver,black=handles.black
    const code=mesh.geometry.attributes.fitting?.getX(0)??0
    const key=m.id+'_'+code+'_'+(instance?.getHex()??'')
    if(materials.has(key))return materials.get(key)
    const map=m.map?.image instanceof HTMLCanvasElement?m.map:null
    const tint=m.color.clone()
    if(instance)tint.multiply(instance)
    const tag=m===paint?'Body enamel':m===glass?'Solar glazing':m===red?'Stop / light guide':
      m===white?'Daytime optics':m===silver?'Satin brightwork':m===black?'Satin black':
      m.userData.lampCover?'Optical polycarbonate':m.userData.channels?tyre:
      m.userData.trimScuffs?'Graphite / aerodynamic trim':m.userData.panelFilm?'Door film':m.name||
      (map?m.isMeshBasicMaterial?'Instrument print':'Woven trim':m.isMeshBasicMaterial?'Indicator':'Finish')
    const row={name:expandedGrille&&m.grille?.expanded?'Expanded mesh':tag,color:tint.toArray(),hex:tint.getHexString(),rough:m.roughness??.39,metal:m.metalness??.04,
      coat:m.clearcoat||0,coatRough:m.clearcoatRoughness||.14,opacity:m.transparent?m.opacity:1,
      basic:m.isMeshBasicMaterial===true,glass:m===glass,cover:!!m.userData.lampCover,
      emit:m===white?2.8:m===red?1.25:map&&m.isMeshBasicMaterial?1.55:m.isMeshBasicMaterial?.19:0,
      alpha:!!(map&&m.transparent),bump:!!m.bumpMap,tyre:!!m.userData.channels}
    if(code&&finishes[code]){
      const [name,color,metal,rough]=finishes[code]
      Object.assign(row,{name,color:new T.Color(color).toArray(),metal,rough})
    }
    if(map){
      if(row.tyre){row.tyreLabel=map.name;row.tyreCompound=map.userData.treadCompound}
      if(!textures.includes(map.image))textures.push(map.image)
      row.image=textures.indexOf(map.image)
      map.updateMatrix()
      row.matrix=map.matrix.toArray();row.flip=map.flipY
    }
    materials.set(key,resources.length)
    resources.push(row)
    return resources.length-1
  }
  function walk(node,parent,group,model,forcedName=''){
    if(node.userData.bpySection==='Coarse'||!node.visible)return
    const label=forcedName||node.name
    const bucket=group||(node.isMesh?collection(node,model):/wing|spoiler/.test(label)?'06 Rear aero':
        node.userData.bpySection==='Cabin'?'07 Interior shell and seats':'02 Trim and emblems')
    if(!node.isMesh){
      const index=groups.length
      groups.push({name:label||'Assembly '+index, parent,group:bucket,matrix:node.matrix.toArray(),aero:node.userData.bpyAero})
      for(const child of node.children)walk(child,index,bucket,model)
      return
    }
    const geo=storeGeometry(node.geometry)
    for(let k=0;k<(node.isInstancedMesh?node.count:1);k++){
      let matrix=node.matrix,instanceColor
      if(node.isInstancedMesh){
        node.getMatrixAt(k,instance)
        matrix=transform.multiplyMatrices(node.matrix,instance)
        if(node.instanceColor){instanceColor=tint;node.getColorAt(k,instanceColor)}
      }
      const material=surface(node,model,instanceColor)
      const name=label||resources[material].name+' / '+(geo.grid?'Loft':geo.type.replace('Geometry','')||'Detail')
      const lamp=shiftLight(label,k)
      parts.push({name,parent,group:bucket,material,matrix:matrix.toArray(),aero:node.userData.bpyAero,lamp,
        shoulder:node.userData.bpyShoulder,...geo})
    }
  }
  function makeGroup(name,group,position,parent=null){
    const i=groups.length
    groups.push({name,group,parent,matrix:new T.Matrix4().makeTranslation(...position).toArray()})
    return i
  }
  function finish(){
    packed=pack()
    stored.clear()
    materials.clear()
    return {images:textures.length,blocks:Math.ceil(packed.size/blockSize)}
  }
  const pullAssembly=k=>new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=()=>reject(reader.error)
    reader.readAsDataURL(packed.slice(k*blockSize,(k+1)*blockSize))
  })
  const pullImage=k=>textures[k].toDataURL('image/png').split(',')[1]
  return {parts,groups,resources,put,walk,makeGroup,finish,pullAssembly,pullImage}
}
