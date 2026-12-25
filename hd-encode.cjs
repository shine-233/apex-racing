// Optional authoring pass. Source GLBs remain untouched and independently usable.
// Use APEX_HD_ENCODERS for an isolated npm prefix containing meshoptimizer,
// draco3dgltf, pngjs and basisu. Pass vehicle IDs (28 34), asset keys
// (cockpit:28), or --venues. Use --force only when changing encoding settings.
const fs=require('node:fs')
const path=require('node:path')
const {createHash}=require('node:crypto')
const {createRequire}=require('node:module')
const {spawnSync}=require('node:child_process')
const {inspectGlb}=require('./hd-contract.cjs')
const {keyFor,sourceFiles,modelReader,write}=require('./hd-publish.cjs')
const prefix=process.env.APEX_HD_ENCODERS || path.join(__dirname,'.hd-encoders')
const encoder=createRequire(path.resolve(prefix,'package.json'))
const source=process.env.APEX_HD_SOURCE?path.resolve(process.env.APEX_HD_SOURCE):path.join(__dirname,'hd')
const output=path.join(source,'variants')
const geometryOnly=path.join(output,'geometry')
const align=n=>Math.ceil(n/4)*4
const componentSize={5120:1,5121:1,5122:2,5123:2,5125:4,5126:4}
const components={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}
const digest=data=>createHash('sha256').update(data).digest('hex')
function chunks() {
  let length=0
  const parts=[]
  return {
    push(data) {
      const view={buffer:0,byteOffset:length,byteLength:data.byteLength}
      parts.push(data,Buffer.alloc(align(data.byteLength)-data.byteLength))
      length+=align(data.byteLength)
      return view
    },
    finish(json) {
      json.buffers[0]={byteLength:length}
      const text=Buffer.from(JSON.stringify(json))
      const size=align(text.length)
      const header=Buffer.alloc(20)
      header.write('glTF')
      header.writeUInt32LE(2,4)
      header.writeUInt32LE(28+size+length,8)
      header.writeUInt32LE(size,12)
      header.write('JSON',16)
      const bin=Buffer.alloc(8)
      bin.writeUInt32LE(length)
      bin.write('BIN',4)
      return Buffer.concat([header,text,Buffer.alloc(size-text.length,32),bin,...parts])
    }
  }
}
function requireExtension(json,name) {
  for (const list of ['extensionsUsed','extensionsRequired']) {
    json[list]??=[]
    if (!json[list].includes(name)) json[list].push(name)
  }
}
function rawData(json,binary,accessor) {
  const view=json.bufferViews[accessor.bufferView]
  const stride=components[accessor.type]*componentSize[accessor.componentType]
  if (!stride || (view.byteStride && view.byteStride!==stride) || accessor.sparse) throw Error('Expected tightly packed attributes')
  const start=accessor.byteOffset??0
  if (!Number.isSafeInteger(start) || start<0 || !Number.isSafeInteger(accessor.count) || accessor.count<1 ||
      start+stride*accessor.count>view.byteLength) throw Error('Invalid GLB attribute range')
  const offset=(view.byteOffset||0)+start
  return binary.subarray(offset,offset+stride*accessor.count)
}

// Separate linear data maps keep brushed aluminium, woven carbon and suede
// from inheriting each other's grain. Only green modulates roughness. White
// blue preserves the source metalness even for fabric with a small sheen.
const finishes={
  metal:{label:'brushed metal',side:256,mean:206,period:.056,
    match:/(?:^|[. _-])(?:Gunmetal|Silver|Alloy|Titanium|Alumini?um|Steel|BrushedMetal)(?:\.\d{3})?$/i},
  carbon:{label:'2x2 carbon twill',side:128,mean:200,period:16/330,
    match:/(?:^|[. _-])Carbon(?:\.\d{3})?$/i},
  suede:{label:'microfibre',side:128,mean:230,period:.042,
    match:/(?:^|[. _-])(?:Suede|Alcantara)(?:\.\d{3})?$/i}
}
function roughnessTexture(kind) {
  const {PNG}=encoder('pngjs')
  const {side,mean}=finishes[kind],image=new PNG({width:side,height:side})
  let state=2050411
  const random=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296)
  const tau=2*Math.PI
  for (let y=0;y<side;y++) {
    const streak=2*random()-1,phase=tau*random()
    for (let x=0;x<side;x++) {
      const i=(x+y*side)*4
      const u=(x+.5)/side,v=(y+.5)/side
      const noise=2*random()-1
      let value
      if (kind==='carbon') {
        // A 2-over, 2-under weave. The crossover shifts by one bundle on
        // every row. Sixteen bundles make the tile seamless after mipmapping.
        const warp=((Math.floor(u*16)-Math.floor(v*16))&3)<2
        const across=(warp?u:v)*16
        const crown=Math.sin(Math.PI*(across%1))
        value=mean+47*(.64-crown)+(warp?19:-19)+5*noise
      } else if (kind==='suede') {
        // Microfibre nap is softer and less glossy. A low-frequency pattern
        // remains when the driver's eye is too far to resolve each fibre.
        const nap=.55*Math.sin(tau*(3*u+2*v))+.45*Math.cos(tau*(u-5*v))
        value=mean+8*nap+12*noise+3*streak
      } else {
        const mod=.7+.3*Math.cos(tau*x/side*3+phase)
        value=mean+31*streak*mod+10*noise
      }
      image.data[i]=255
      image.data[i+1]=Math.max(0,Math.min(255,Math.round(value)))
      image.data[i+2]=255
      image.data[i+3]=255
    }
  }
  const platform=process.platform==='win32'?'win':process.platform
  const exe=process.env.APEX_BASISU || path.join(path.dirname(encoder.resolve('basisu/package.json')),'bin',platform,
    process.arch,platform==='win'?'basisu.exe':'basisu')
  const file='apex-'+kind+'-'+process.pid
  const png=path.join(output,file+'.png'),ktx=path.join(output,file+'.ktx2')
  try {
    fs.writeFileSync(png,PNG.sync.write(image))
    const result=spawnSync(exe,['-ktx2','-uastc','-uastc_level','2','-linear','-mipmap','-mip_linear',
      '-file',file+'.png','-output_file',file+'.ktx2'],{cwd:output,encoding:'utf8',windowsHide:true,timeout:60000})
    if (result.status!==0) throw result.error || Error(result.stderr || result.stdout || 'BasisU exited '+result.status)
    return fs.readFileSync(ktx)
  } finally {
    fs.rmSync(png,{force:true})
    fs.rmSync(ktx,{force:true})
  }
}
function finishUVs(json,binary,textures) {
  const maps=[]
  for (const mesh of json.meshes) for (const p of mesh.primitives) {
    const material=json.materials?.[p.material]
    if (!material?.pbrMetallicRoughness || material.pbrMetallicRoughness.metallicRoughnessTexture) continue
    const kind=Object.keys(textures).find(name=>finishes[name].match.test(material.name))
    if (!kind) continue
    if (p.attributes.TEXCOORD_0!==undefined) {
      // sf24-blender.py authors a Grain layer on the dominant plane of each
      // polygon. Preserve the seams and skip a second projected UV buffer.
      if (material.name.startsWith('SF24.')) maps.push({p,material,kind})
      continue
    }
    const {period}=finishes[kind]
    const accessor=json.accessors[p.attributes.POSITION]
    const data=rawData(json,binary,accessor)
    const xyz=new Float32Array(data.buffer,data.byteOffset,accessor.count*3)
    const uv=new Float32Array(accessor.count*2)
    for (let i=0;i<accessor.count;i++) {
      // Project depth into both axes so even the edge returns have grain.
      const u=(xyz[i*3]+.32*xyz[i*3+2])/period
      const v=(xyz[i*3+1]-.45*xyz[i*3+2])/period
      // Match the direction and bundle pitch of the built-in carbon shell.
      uv[i*2]=kind==='carbon'?.8660254*u+.5*v:u
      uv[i*2+1]=kind==='carbon'?.8660254*v-.5*u:v
    }
    maps.push({p,material,kind,uv})
  }
  return maps
}
function meshopt(json,binary,codec,ktx,encoded) {
  const ext='EXT_meshopt_compression',bin=chunks()
  const views=[], shared=new Map()
  const maps=ktx?finishUVs(json,binary,ktx):[]
  let size=0
  function pack(data,count,stride,mode,target,privateChannel=false) {
    // Identical attributes can share a decoded bufferView. Keep every original
    // accessor and index in place, including separate moving wheel/wing parts.
    const key=mode+':'+stride+':'+digest(data)
    if (!privateChannel && shared.has(key)) return shared.get(key)
    let compressed=encoded.get(key)
    if (!compressed) {
      compressed=codec.encodeGltfBuffer(data,count,stride,mode)
      // The geometry fallback uses exactly the same authored attributes.
      if (ktx) encoded.set(key,compressed)
    }
    const info={...bin.push(compressed),count,byteStride:stride,mode}
    const view={buffer:1,byteOffset:size,byteLength:data.byteLength,extensions:{[ext]:info},target}
    if (mode==='ATTRIBUTES') view.byteStride=stride
    size+=align(data.byteLength)
    const id=views.push(view)-1
    if (!privateChannel) shared.set(key,id)
    return id
  }
  const indices=new Set(),mutable=new Set()
  for (const mesh of json.meshes) for (const p of mesh.primitives) {
    indices.add(p.indices)
    // Damage and active aero bake transforms into these buffers at runtime.
    // Give each authored accessor private storage even for identical parts.
    for (const name of ['POSITION','NORMAL','TANGENT']) {
      if (p.attributes[name]!==undefined) mutable.add(p.attributes[name])
    }
  }
  for (const [id,accessor] of json.accessors.entries()) {
    const data=rawData(json,binary,accessor)
    const stride=data.byteLength/accessor.count
    const index=indices.has(id)
    if (index ? stride!==2 && stride!==4 : stride%4) throw Error('Unsupported GLB padding')
    accessor.bufferView=pack(data,accessor.count,stride,index?'TRIANGLES':'ATTRIBUTES',index?34963:34962,mutable.has(id))
    delete accessor.byteOffset
  }
  if (maps.length) {
    const painted=new Set()
    const kinds=[...new Set(maps.map(map=>map.kind))]
    for (const {p,material,kind,uv} of maps) {
      if (uv) {
        const count=uv.length/2
        const view=pack(new Uint8Array(uv.buffer),count,8,'ATTRIBUTES',34962)
        p.attributes.TEXCOORD_0=json.accessors.push({componentType:5126,type:'VEC2',count,bufferView:view})-1
      }
      // Fixed controls and rotating wheel parts can share the same material.
      // Compensate for mean texture roughness exactly once per material.
      if (painted.has(material)) continue
      painted.add(material)
      const surface=material.pbrMetallicRoughness
      surface.metallicRoughnessTexture={index:kinds.indexOf(kind)}
      surface.roughnessFactor=Math.min(1,(surface.roughnessFactor??1)*255/finishes[kind].mean)
    }
    json.images=kinds.map(kind=>({bufferView:views.push(bin.push(ktx[kind]))-1,
      mimeType:'image/ktx2',name:'APEX '+finishes[kind].label+' roughness'}))
    json.samplers=[{magFilter:9729,minFilter:9987,wrapS:10497,wrapT:10497}]
    json.textures=kinds.map((kind,source)=>({name:json.images[source].name,sampler:0,extensions:{KHR_texture_basisu:{source}}}))
    requireExtension(json,'KHR_texture_basisu')
  }
  json.bufferViews=views
  json.buffers=[{}, {byteLength:size,extensions:{[ext]:{fallback:true}}}]
  requireExtension(json,ext)
  return bin.finish(json)
}
function draco(json,binary,codec) {
  const ext='KHR_draco_mesh_compression',bin=chunks()
  const views=[], shared=new Map()
  for (const mesh of json.meshes) for (const p of mesh.primitives) {
    const encoder=new codec.Encoder(),builder=new codec.MeshBuilder(),model=new codec.Mesh(),out=new codec.DracoInt8Array()
    try {
      const idx=json.accessors[p.indices]
      if (!idx || ![5123,5125].includes(idx.componentType)) throw Error('Expected indexed landmarks')
      const data=rawData(json,binary,idx)
      const values=idx.componentType===5123 ? new Uint16Array(data.buffer,data.byteOffset,idx.count)
        : new Uint32Array(data.buffer,data.byteOffset,idx.count)
      builder.AddFacesToMesh(model,idx.count/3,values instanceof Uint32Array?values:Uint32Array.from(values))
      const attributes={}
      for (const [name,id] of Object.entries(p.attributes)) {
        const attr=json.accessors[id],raw=rawData(json,binary,attr)
        const type={POSITION:codec.POSITION,NORMAL:codec.NORMAL,TEXCOORD_0:codec.TEX_COORD}[name]
        if (type===undefined || attr.componentType!==5126) throw Error('Unsupported landmark attribute '+name)
        const array=new Float32Array(raw.buffer,raw.byteOffset,raw.byteLength/4)
        attributes[name]=builder.AddFloatAttributeToMesh(model,type,attr.count,components[attr.type],array)
      }
      // Local trim meshes need fewer bits than a stadium. World-sized
      // landmarks need more. Target a 0.2 mm position step without changing
      // normal precision, winding, material boundaries or the triangle budget.
      const position=json.accessors[p.attributes.POSITION]
      const extent=position.max && position.min ? Math.max(...position.max.map((v,i)=>v-position.min[i])) : 0
      const bits=extent>0 ? Math.max(16,Math.min(23,Math.ceil(Math.log2(1+extent/.0002)))) : 19
      encoder.SetSpeedOptions(2,5)
      encoder.SetAttributeQuantization(codec.POSITION,bits)
      encoder.SetAttributeQuantization(codec.NORMAL,12)
      encoder.SetEncodingMethod(codec.MESH_EDGEBREAKER_ENCODING)
      const length=encoder.EncodeMeshToDracoBuffer(model,out)
      if (length<=0) throw Error('Draco encoding failed')
      const compressed=Buffer.allocUnsafe(length)
      for (let i=0;i<length;i++) compressed[i]=out.GetValue(i)
      const hash=JSON.stringify(attributes)+':'+digest(compressed)
      if (!shared.has(hash)) shared.set(hash,views.push(bin.push(compressed))-1)
      const bufferView=shared.get(hash)
      p.extensions={...p.extensions,[ext]:{bufferView,attributes}}
    } finally {
      for (const object of [out,model,builder,encoder]) codec.destroy(object)
    }
  }
  for (const attr of json.accessors) {delete attr.bufferView;delete attr.byteOffset}
  json.bufferViews=views
  requireExtension(json,ext)
  return bin.finish(json)
}
async function main() {
  const selected=new Set(process.argv.slice(2))
  const force=selected.delete('--force'), venues=selected.delete('--venues')
  for (const key of selected) if (key.startsWith('-')) throw Error('Unknown encoding option '+key)
  const files=sourceFiles(source).filter(file=>{
    const key=keyFor(file)
    return (!venues && !selected.size) || (venues && file.startsWith('venue-')) || selected.has(key) ||
      (/^(body|cockpit):/.test(key) && selected.has(key.split(':')[1]))
  })
  if (!files.length) throw Error('No matching HD source files')
  fs.mkdirSync(output,{recursive:true})
  const readSource=modelReader(), readVariant=modelReader()
  let reused=0,written=0,skipped=0
  let mesh,landmarks,textures
  function materialMaps() {
    if (textures) return textures
    textures={}
    for (const kind of Object.keys(finishes)) {
      try {textures[kind]=roughnessTexture(kind)}
      catch (error) {console.warn('Retaining authored '+kind+' materials:',error.message)}
    }
    return textures
  }
  for (const file of files) {
    const key=keyFor(file),landmark=key.startsWith('landmark:'),cockpit=key.startsWith('cockpit:')
    const target=path.join(output,file)
    try {
      const bytes=readSource(path.join(source,file))
      const triangles=inspectGlb(bytes,key),apexSource=digest(bytes)
      function current(filename,plain=false) {
        if (force || !fs.existsSync(filename)) return
        try {
          const packed=readVariant(filename), info={}
          if (packed.length>=bytes.length || inspectGlb(packed,key,info)!==triangles || info.source!==apexSource) return
          const codecs=info.codecs.join()
          if (landmark ? codecs==='draco' : codecs==='meshopt' || cockpit && !plain && codecs==='ktx2,meshopt') return info
        } catch {} // Missing or damaged optional data is rebuilt below.
      }
      const prior=current(target)
      if (prior && (!prior.codecs.includes('ktx2') || current(path.join(geometryOnly,file),true))) {reused++;continue}
      // Unchanged models need neither a WebAssembly heap nor a texture bake.
      if (landmark) landmarks??=await encoder('draco3dgltf').createEncoderModule()
      else if (!mesh) {
        const candidate=encoder('meshoptimizer').MeshoptEncoder
        await candidate.ready
        if (!candidate.supported) throw Error('Meshopt unavailable')
        mesh=candidate
      }
      const end=20+bytes.readUInt32LE(12)
      const header=bytes.toString('utf8',20,end)
      const binary=bytes.subarray(end+8)
      const encoded=new Map()
      function encode(texture) {
        const json=JSON.parse(header)
        json.asset.extras={...json.asset.extras,apexSource}
        const packed=landmark?draco(json,binary,landmarks):meshopt(json,binary,mesh,texture,encoded)
        const info={}
        if (inspectGlb(packed,key,info)!==triangles || info.source!==apexSource) throw Error('HD encoding changed the model')
        return {packed,info}
      }
      function writePacked(target,{packed,info}) {
        fs.mkdirSync(path.dirname(target),{recursive:true})
        write(target,packed)
        written++
        console.log(key,info.codecs.join('+'),bytes.length,'->',packed.length)
      }
      if (prior) {
        const geometry=encode(null)
        if (geometry.packed.length<bytes.length) writePacked(path.join(geometryOnly,file),geometry)
        reused++
        continue
      }
      let result
      if (cockpit) {
        try {
          result=encode(materialMaps())
          if (result.packed.length>=bytes.length && textures.metal) result=encode({metal:textures.metal})
          if (result.packed.length>=bytes.length && result.info.codecs.includes('ktx2')) result=undefined
        } catch (error) {console.warn(key,'retaining original materials:',error.message)}
      }
      result??=encode(null)
      if (result.packed.length>=bytes.length) {skipped++;console.log(key,'kept smaller original');continue}
      writePacked(target,result)
      // Keep the same authored materials and geometry when a device cannot
      // transcode KTX2. It should not have to download an uncompressed GLB.
      if (result.info.codecs.includes('ktx2')) {
        try {
          const plain=encode(null)
          if (plain.packed.length<bytes.length) writePacked(path.join(geometryOnly,file),plain)
        } catch (error) {console.warn(key,'skipping geometry-only variant:',error.message)}
      }
    } catch (error) {skipped++;console.warn(key,'using original:',error.message)}
  }
  console.log('APEX HD',files.length,'models,',reused,'reused,',written,'variants written,',skipped,'kept original')
}
main().catch(error=>{console.error(error);process.exitCode=1})
