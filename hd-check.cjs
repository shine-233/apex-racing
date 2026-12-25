// Run node hd-check.cjs [--browser] [--webgpu] after exporting the Blender assets.
// Or run node hd-check.cjs --dist dist to exercise the published package
// read-only. Browser injection and manifest corruption use a fixture only.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const net = require('node:net')
const {once} = require('node:events')
const {spawn,spawnSync} = require('node:child_process')
const {createHash,webcrypto} = require('node:crypto')
const {setTimeout:delay} = require('node:timers/promises')
const {buildSync} = require('esbuild')
const {publish,refreshSource} = require('./hd-publish.cjs')
const {serve} = require('./hd-serve.cjs')
const {inspectGlb,wheelTrimFor} = require('./hd-contract.cjs')

const nativeFetch = globalThis.fetch
let page = '<!doctype html><meta charset="utf-8"><title>APEX · 高清版</title>'
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const header = bytes => JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)))
function replaceHeader(bytes,json) {
  const data=Buffer.from(JSON.stringify(json))
  const size=Math.ceil(data.length/4)*4
  const binary=bytes.subarray(20+bytes.readUInt32LE(12))
  const result=Buffer.concat([bytes.subarray(0,20),data,Buffer.alloc(size-data.length,32),binary])
  result.writeUInt32LE(result.length,8)
  result.writeUInt32LE(size,12)
  return result
}
const http = port => 'http://127.0.0.1:'+port+'/'
async function until(predicate, describe, timeout=10000) {
  const end = Date.now()+timeout
  while (!await predicate()) {
    if (Date.now() >= end) assert.fail(describe())
    await delay(15)
  }
}
function loadRuntime() {
  const output = buildSync({
    absWorkingDir:__dirname,
    stdin:{resolveDir:__dirname,contents:[
      'export {createHdPack} from "./hd-pack.ts"',
      'export {Group,Mesh,BufferGeometry,BufferAttribute,MeshBasicMaterial} from "three"'
    ].join('\n')},
    format:'cjs', platform:'node', target:'node18', bundle:true, write:false
  })
  const mod = {exports:{}}
  new Function('module','exports','require',output.outputFiles[0].text)(mod,mod.exports,require)
  return mod.exports
}
function fixture(root) {
  const source = path.join(root,'source')
  const out = path.join(root,'APEX 高清包 &!')
  fs.mkdirSync(source)
  fs.mkdirSync(out)
  for (const name of fs.readdirSync(path.join(__dirname,'hd'))) {
    if (name.endsWith('.glb')) fs.copyFileSync(path.join(__dirname,'hd',name),path.join(source,name))
  }
  const packed=path.join(__dirname,'hd','variants')
  if (fs.existsSync(packed)) {
    const copyVariants=(from,to)=>{
      fs.mkdirSync(to,{recursive:true})
      for (const name of fs.readdirSync(from)) {
        const sourceFile=path.join(from,name), targetFile=path.join(to,name)
        if (fs.statSync(sourceFile).isDirectory()) copyVariants(sourceFile,targetFile)
        else if (name.endsWith('.glb')) fs.copyFileSync(sourceFile,targetFile)
      }
    }
    copyVariants(packed,path.join(source,'variants'))
  }
  fs.writeFileSync(path.join(out,'APEX.html'),page)
  const assets = publish(out,source)
  // Publishing must never edit the source tree. Only the explicit authoring
  // command may create the unhashed local catalogue, in this fixture only.
  assert(!fs.existsSync(path.join(source,'manifest.json')))
  refreshSource(source)
  const local = JSON.parse(fs.readFileSync(path.join(source,'manifest.json'),'utf8'))
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(out,'hd','manifest.json'),'utf8')),{version:1,assets})
  const vehicleIds=[28,33,34,60,61]
  for (const id of vehicleIds) {
    assert(assets['body:'+id],'body:'+id)
    assert(assets['cockpit:'+id],'cockpit:'+id)
  }
  for (const required of ['landmark:CN','landmark:IT','landscape:IT','landmark:A04']) assert(assets[required],required)
  const aliases=new Map()
  function immutableName(entry,file,suffix='') {
    const canonical=aliases.get(entry.sha256) ?? file.slice(0,-4)+suffix+'.'+entry.sha256.slice(0,16)+'.glb'
    assert.equal(entry.file,canonical)
    aliases.set(entry.sha256,canonical)
  }
  for (const [id,item] of Object.entries(assets)) {
    const data = fs.readFileSync(path.join(out,'hd',item.file))
    if(id.startsWith('landmark:')){
      assert(item.radius>0&&Number.isFinite(item.radius),id)
      assert(Array.isArray(item.center)&&item.center.length===3&&item.center.every(Number.isFinite),id)
      assert.equal(item.radius,local.assets[id].radius,id)
      assert.deepEqual(item.center,local.assets[id].center,id)
      if(id==='landmark:IT') assert(item.radius<32,'Bridge unexpectedly spans multiple track sectors')
    }else{
      assert.equal(item.radius,undefined,id)
      assert.equal(item.center,undefined,id)
    }
    assert.equal(data.length,item.bytes)
    assert.equal(hash(data),item.sha256)
    const rawInfo={}
    assert.equal(inspectGlb(data,id,rawInfo),item.triangles)
    if (id==='cockpit:28') assert.equal(rawInfo.wheelTrim,'F150WheelTrim')
    if (id==='cockpit:34') assert.equal(rawInfo.wheelTrim,'F142WheelTrim')
    immutableName(item,local.assets[id].file)
    if (item.variant) {
      immutableName(item.variant,local.assets[id].file,item.variant.file.includes('-mesh.')?'-mesh':'-packed')
      const compressed=fs.readFileSync(path.join(out,'hd',item.variant.file)),info={}
      assert.equal(inspectGlb(compressed,id,info),item.triangles)
      assert.equal(info.source,item.sha256)
      assert.equal(info.wheelTrim,rawInfo.wheelTrim)
      assert.deepEqual(item.variant.codecs,info.codecs)
      assert.equal(item.variant.sha256,hash(compressed))
      assert.equal(item.variant.bytes,compressed.length)
      assert(item.variant.bytes<item.bytes)
      if (info.codecs.includes('ktx2')) {
        const raw=header(data),packed=header(compressed)
        const mapped=new Set()
        assert.equal(info.textureCount,packed.images.length)
        for (const mesh of packed.meshes) for (const primitive of mesh.primitives) {
          const material=packed.materials[primitive.material]
          const surface=material.pbrMetallicRoughness
          const textured=!!surface.metallicRoughnessTexture
          if (/\.(Alloy|Titanium|Gunmetal|Silver)$/.test(material.name)) assert(textured,material.name)
          if (/\.(Honeycomb|Lens|Ruby|Rosso|Yellow)$/.test(material.name)) assert(!textured,material.name)
          if (!textured) continue
          const position=packed.accessors[primitive.attributes.POSITION]
          assert.equal(packed.accessors[primitive.attributes.TEXCOORD_0]?.count,position.count)
          const original=raw.materials[primitive.material].pbrMetallicRoughness
          const texture=packed.textures[surface.metallicRoughnessTexture.index]
          const image=packed.images[texture.extensions.KHR_texture_basisu.source]
          const [label,mean]=/\.Carbon$/.test(material.name) ? ['2x2 carbon twill',200]
            : /\.(Alcantara|Suede)$/.test(material.name) ? ['microfibre',230] : ['brushed metal',206]
          assert.equal(image.name,'APEX '+label+' roughness')
          assert.equal(surface.roughnessFactor,Math.min(1,(original.roughnessFactor??1)*255/mean))
          assert.equal(surface.metallicFactor,original.metallicFactor)
          mapped.add(image.name)
        }
        assert.equal(mapped.size,packed.images.length)
        const textured=packed.meshes.flatMap(mesh=>mesh.primitives)
          .find(p=>packed.materials[p.material].pbrMetallicRoughness.metallicRoughnessTexture)
        delete textured.attributes.TEXCOORD_0
        assert.throws(()=>inspectGlb(replaceHeader(compressed,packed),id),/Missing HD texture coordinates/)
      }
    }
    if (item.geometry) {
      const geometry=fs.readFileSync(path.join(out,'hd',item.geometry.file)), info={}
      assert.equal(inspectGlb(geometry,id,info),item.triangles)
      assert.equal(info.source,item.sha256)
      assert.deepEqual(info.codecs,['meshopt'])
      assert.deepEqual(item.geometry.codecs,info.codecs)
      assert.equal(info.wheelTrim,rawInfo.wheelTrim)
      immutableName(item.geometry,local.assets[id].file,'-mesh')
      assert.deepEqual(header(geometry).materials,header(data).materials)
      assert(id.startsWith('cockpit:') && item.variant.codecs.includes('ktx2'))
      assert.equal(item.geometry.sha256,hash(geometry))
      assert.equal(item.geometry.bytes,geometry.length)
      assert(item.geometry.bytes<item.bytes)
    }
  }
  const ps = fs.readFileSync(path.join(out,'hd-launch.ps1'))
  assert.equal(ps.subarray(0,3).toString('hex'),'efbbbf')
  const cmd = fs.readFileSync(path.join(out,'启动高清版.cmd'),'ascii')
  assert(cmd.includes('"%SystemRoot%\\System32\\WindowsPowerShell\\v1.0\\powershell.exe"'))
  assert(cmd.includes('"%~dp0hd-launch.ps1"'))
  assert(!/[^\r\n\x20-\x7e]/.test(cmd))
  assert(!cmd.replaceAll('\r\n','').includes('\n'))
  const guide=fs.readFileSync(path.join(out,'高清版说明.md'),'utf8')
  assert(guide.includes('produced using Copernicus WorldDEM-30'))
  assert(guide.includes('produced using Copernicus WorldDEM-90'))
  assert(guide.includes('本包共有 '+Object.keys(assets).length+' 个基础高清模型'))
  assert(guide.includes('远景（'+Object.keys(assets).filter(key=>key.startsWith('landscape:')).length+'）'))
  return {out,assets}
}
async function endpoints(url,assets) {
  const get = (suffix,options={})=>nativeFetch(url+suffix,{signal:AbortSignal.timeout(8000),...options})
  const index = await get('?renderer=webgl2')
  assert.equal(index.status,200)
  assert.match(index.headers.get('content-type'),/^text\/html/)
  assert.equal(await index.text(),page)
  assert.equal((await get('APEX.html',{method:'HEAD'})).status,200)
  const response = await get('hd/manifest.json')
  assert.equal(response.headers.get('cache-control'),'no-cache')
  assert.deepEqual(await response.json(),{version:1,assets})
  // Exercise concurrent requests while one speculative connection is idle.
  const idle = net.connect(Number(new URL(url).port),'127.0.0.1')
  await once(idle,'connect')
  try {
    const subset = ['body:33','cockpit:33','landmark:IT','landscape:IT']
    await Promise.all(subset.map(async key=>{
      const asset=assets[key]
      const file='hd/'+asset.file
      const head=await get(file,{method:'HEAD'})
      assert.equal(head.status,200,key)
      assert.equal(head.headers.get('content-type'),'model/gltf-binary')
      assert.equal(Number(head.headers.get('content-length')),asset.bytes)
      assert.match(head.headers.get('cache-control'),/immutable/)
      assert.equal((await head.arrayBuffer()).byteLength,0)
      const data=await get(file+'?version=1')
      assert.equal(data.status,200,key)
      assert.equal(hash(new Uint8Array(await data.arrayBuffer())),asset.sha256)
    }))
  } finally {idle.destroy()}
  for (const variant of Object.values(assets).flatMap(asset=>[asset.variant,asset.geometry]).filter(Boolean)) {
    const head=await get('hd/'+variant.file,{method:'HEAD'})
    assert.equal(head.status,200,variant.file)
    assert.equal(Number(head.headers.get('content-length')),variant.bytes)
  }
  const codecs=new Set(Object.values(assets).flatMap(asset=>asset.variant?.codecs||[]))
  for (const [code,files] of Object.entries({ktx2:['basis_transcoder.js','basis_transcoder.wasm'],draco:['draco_wasm_wrapper.js','draco_decoder.wasm']})) {
    if (!codecs.has(code)) continue
    for (const file of files) {
      const head=await get('hd/'+file,{method:'HEAD'})
      assert.equal(head.status,200,file)
      assert.match(head.headers.get('content-type'),file.endsWith('.js')?/javascript/:/application\/wasm/)
    }
  }
  for (const file of ['hd-launch.ps1','hd-serve.cjs','hd/not-present.glb']) {
    const missing=await get(file)
    assert.equal(missing.status,404,file)
    await missing.arrayBuffer()
  }
}
async function closeServer(server) {
  const complete = once(server,'close')
  server.close()
  server.closeAllConnections?.()
  await complete
}
async function windows(out,assets) {
  if (process.platform!=='win32') {
    console.log('Windows launcher integration skipped on',process.platform)
    return
  }
  const reservation=net.createServer()
  reservation.listen(0,'127.0.0.1')
  await once(reservation,'listening')
  const port=reservation.address().port
  await closeServer(reservation)
  const url=http(port)
  const child = spawn(process.env.ComSpec || 'cmd.exe', ['/d','/c','启动高清版.cmd','-NoBrowser','-Port',String(port)],{
    cwd:out,windowsHide:true,env:{...process.env,APEX_TEST_LAUNCH:'1'},stdio:['pipe','pipe','pipe']
  })
  let log=''
  for (const stream of [child.stdout,child.stderr]) stream.on('data',b=>{log+=b.toString()})
  let failed
  child.on('error',error=>{failed=error})
  try {
    await until(async()=>{
      if (failed) throw failed
      assert.equal(child.exitCode,null,'CMD quit early '+log)
      try {
        const page=await nativeFetch(url,{method:'HEAD',signal:AbortSignal.timeout(1000)})
        return page.status===200
      } catch { return false }
    },()=> 'Windows startup timed out '+log,15000)
    await endpoints(url,assets)
  } finally {
    if (child.pid && child.exitCode===null) {
      // Let the local Node launcher close its own server before falling back to tree cleanup.
      const stopped=once(child,'exit')
      child.stdin.end()
      await Promise.race([stopped,delay(2000)])
    }
    if (child.pid && child.exitCode===null) {
      const result=spawnSync('taskkill.exe',['/PID',String(child.pid),'/T','/F'],{windowsHide:true})
      assert.equal(result.status,0,'Could not stop temporary APEX launcher '+child.pid)
    }
  }
}

async function browserCheck(out,url,assets) {
  const {chromium}=require('playwright-core')
  const {pathToFileURL}=require('node:url')
  const three=path.dirname(require.resolve('three/src/Three.js'))
  const native=path.join(__dirname,'three-native.js')
  const script=buildSync({absWorkingDir:__dirname,entryPoints:['hd-browser-check.ts'],bundle:true,minify:true,
    alias:{three:path.join(three,'Three.js'),'three/src':three,'three/addons':path.resolve(three,'../examples/jsm'),
      'three/webgpu':native,'three/tsl':native},
    write:false,target:'es2022',supported:{'inline-script':true}}).outputFiles[0].text
  const html=path.join(out,'APEX.html')
  const browser=await chromium.launch({
    ...(process.env.APEX_BROWSER ? {executablePath:process.env.APEX_BROWSER} : {channel:'msedge'}),
    headless:true,args:['--enable-unsafe-swiftshader']
  })
  try {
    fs.writeFileSync(html,page+'<link rel="icon" href="data:,"><script>'+script+'</script>')
    const tab=await browser.newPage()
    const requests=[],errors=[]
    tab.on('request',request=>{
      const path=new URL(request.url()).pathname
      if (path.includes('/hd/')) requests.push(path.split('/').pop())
    })
    tab.on('pageerror',error=>errors.push(error.message))
    tab.on('console',message=>{if (message.type()==='error') errors.push(message.text())})
    await tab.goto(pathToFileURL(html).href)
    assert.deepEqual(await tab.evaluate(()=>window.exerciseHd()),{offline:'offline'})
    assert.deepEqual(requests,[])
    await tab.goto(url)
    const {baseline,frames,webglError}=await tab.evaluate(()=>window.exerciseHd())
    assert.deepEqual(errors,[])
    assert.equal(webglError,0)
    const selection=['body:33','cockpit:33','landmark:IT','landscape:IT'].map(k=>assets[k].variant||assets[k])
    const expected=['manifest.json',...selection.map(item=>item.file)]
    const compressed=new Set(selection.flatMap(asset=>asset.codecs||[]))
    if (compressed.has('draco')) expected.push('draco_wasm_wrapper.js','draco_decoder.wasm')
    if (compressed.has('ktx2')) expected.push('basis_transcoder.js','basis_transcoder.wasm')
    assert.deepEqual([...new Set(requests)].sort(),expected.sort())
    assert.equal(frames.length,3)
    for (const frame of frames) {
      const {codecs,fallbacks}=frame.decoded
      assert.equal(fallbacks,0)
      assert.equal(codecs.length,compressed.size)
      if (compressed.has('draco')) assert(codecs.includes('Draco'))
      if (compressed.has('meshopt')) assert(codecs.includes('Meshopt'))
      if (compressed.has('ktx2')) assert(codecs.some(name=>/^KTX2 → (ASTC 4×4|BC[137]|ETC2( EAC)?|RGBA8)$/.test(name)))
      assert(frame.garage.triangles>baseline.triangles)
      assert(frame.exterior.triangles>frame.garage.triangles)
      assert(frame.driving.triangles>frame.exterior.triangles)
      assert.deepEqual(frame.left,frame.exterior)
      assert(frame.driving.triangles>frame.garage.triangles)
      assert(frame.reduced.triangles<frame.driving.triangles)
      assert.deepEqual(frame.restored,frame.driving)
      assert.deepEqual(frame.returned,frame.garage)
      assert.deepEqual(frame.cleared,baseline)
    }
    // Also render other cockpit families on the packed path. They must be
    // independently attachable even when the previous wheel was removed.
    for (const [key,entry] of Object.entries(assets)) {
      if (!key.startsWith('cockpit:') || key==='cockpit:33') continue
      const id=Number(key.split(':')[1])
      const hasBody=!!assets['body:'+id]
      const other=await tab.evaluate(({id,hasBody})=>window.exerciseHd(id,1,hasBody),{id,hasBody})
      assert.equal(other.webglError,0)
      const [frame]=other.frames
      const info={}
      inspectGlb(fs.readFileSync(path.join(out,'hd',entry.file)),key,info)
      assert.equal(frame.anchor,info.wheelTrim)
      assert(frame.driving.triangles>frame.exterior.triangles)
      if (!hasBody) assert.deepEqual(frame.garage,other.baseline)
      assert.equal(frame.decoded.fallbacks,0)
      assert(requests.includes((entry.variant||entry).file))
      if (entry.variant?.codecs.includes('ktx2')) assert(frame.decoded.codecs.some(name=>name.startsWith('KTX2')))
      assert.deepEqual(frame.returned,frame.garage)
      assert.deepEqual(frame.cleared,other.baseline)
    }
    assert.deepEqual(errors,[])
    if (process.argv.includes('--webgpu')) {
      const seat=assets['cockpit:34']
      for (const compression of [true,false]) {
        requests.length=0
        const fixture=await tab.evaluate(enabled=>window.exerciseHdGpu(34,enabled),compression)
        const {status,requiredFeatures,uploads,used}=fixture
        const textured=!!requiredFeatures.length && !!seat.variant?.codecs?.includes('ktx2')
        assert.equal(status.fallbacks,0)
        assert.equal(used,textured)
        assert.equal(status.codecs.some(label=>label.startsWith('KTX2')),textured)
        if (textured) {
          const info={}
          inspectGlb(fs.readFileSync(path.join(out,'hd',seat.variant.file)),'cockpit:34',info)
          assert.equal(uploads.length,info.textureCount)
          const formats={
            'bc1-rgba-unorm':['bc','BC1'],'bc3-rgba-unorm':['bc','BC3'],
            'astc-4x4-unorm':['astc','ASTC 4×4'],
            'etc2-rgb8unorm':['etc2','ETC2'],'etc2-rgba8unorm':['etc2','ETC2 EAC']
          }
          for (const {format,mips,expected} of uploads) {
            assert(formats[format],format)
            const [feature,label]=formats[format]
            assert(requiredFeatures.includes('texture-compression-'+feature))
            assert(status.codecs.includes('KTX2 → '+label))
            assert.equal(mips,expected)
            assert(mips>1)
          }
        } else {
          assert.deepEqual(uploads,[])
          assert(!requests.some(file=>file.startsWith('basis_transcoder')))
          if (seat.geometry) assert(requests.includes(seat.geometry.file))
        }
        console.log('APEX HD WebGPU seat',fixture)
      }
      assert.deepEqual(errors,[])
    }
    if (compressed.has('ktx2')) {
      // Simulate a static host without the optional Basis WASM. The untextured
      // authored material must still render. No KTX2 use should be charged.
      await tab.route('**/basis_transcoder.wasm',route=>route.fulfill({status:404,body:''}))
      const selected=assets['cockpit:33']
      requests.length=0
      const recovered=await tab.evaluate(()=>window.exerciseHd(33,1))
      for (const {decoded,cleared} of recovered.frames) {
        assert.equal(decoded.fallbacks,1)
        assert(!decoded.codecs.some(name=>name.startsWith('KTX2')))
        assert.deepEqual(cleared,recovered.baseline)
      }
      assert(requests.includes((selected.geometry||selected).file))
      if (selected.geometry) {
        assert(!requests.includes(selected.file))
        requests.length=0
        await tab.route('**/'+selected.geometry.file,route=>route.fulfill({status:404,body:''}))
        const raw=await tab.evaluate(()=>window.exerciseHd(33,1))
        assert.equal(raw.frames[0].decoded.fallbacks,1)
        assert.deepEqual(raw.frames[0].cleared,raw.baseline)
        const order=requests.filter(file=>[selected.variant.file,selected.geometry.file,selected.file].includes(file))
        assert.deepEqual(order,[selected.variant.file,selected.geometry.file,selected.file])
      }
    }
    console.log('APEX browser offline and WebGL resource release passed',frames[0])
  } finally {
    fs.writeFileSync(html,page)
    await browser.close()
  }
}

function watchResources(...targets) {
  const resources = new Map()
  function track(resource) {
    if (resources.has(resource)) return
    resources.set(resource,0)
    resource.addEventListener('dispose',()=>resources.set(resource,resources.get(resource)+1))
  }
  for (const target of targets) target.traverse(node=>{
    if (!node.userData.apexHD) return
    node.traverse(mesh=>{
      if (!mesh.isMesh) return
      track(mesh.geometry)
      for (const m of [].concat(mesh.material)) track(m)
    })
  })
  assert(resources.size>0)
  return expected=>{
    for (const [resource,count] of resources) assert.equal(count,expected,resource.name || resource.type)
  }
}
async function loader(url,assets) {
  const {createHdPack,Group,Mesh,BufferGeometry,BufferAttribute,MeshBasicMaterial} = loadRuntime()
  const saved = new Map(['location','crypto','fetch'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]))
  function define(key,value) {Object.defineProperty(globalThis,key,{value,writable:true,configurable:true})}
  const calls=[]
  let intercept=()=>undefined
  if (!globalThis.crypto?.subtle) define('crypto',webcrypto)
  define('fetch',async (request,options)=>{
    const file=new URL(request).pathname.split('/').pop()
    calls.push({file,cache:options.cache,signal:options.signal})
    return intercept(file,options) ?? nativeFetch(request,options)
  })
  let hd
  const count=key=>calls.filter(x=>x.file===assets[key].file).length
  async function settle(state='ready') {
    await until(()=>hd.status().state!=='loading',()=>JSON.stringify(hd.status()))
    assert.equal(hd.status().state,state,JSON.stringify(hd.status()))
    if (state==='ready') {
      const {loaded,total,bytes,totalBytes}=hd.status()
      assert.equal(loaded,total)
      assert.equal(bytes,totalBytes)
    }
  }
  try {
    const body=new Group()
    body.userData.gt3RearFit={fixedEnd:1.77,rearScale:1.035}
    // gt3.js bindGT3Wing exposes the DRS pivot; the RS992Flap trim mounts on it.
    body.userData.flap=new Group()
    const garage={carId:33,body}
    define('location',new URL('file:///APEX.html'))
    hd=createHdPack()
    hd.sync(garage)
    hd.retry()
    hd.clear()
    await settle('offline')
    assert.equal(calls.length,0)
    assert.equal(hd.status().catalogAction,null)
    define('location',new URL(url+'APEX.html?renderer=webgpu'))
    if (assets['body:33'].variant) {
      const packed=assets['body:33'].variant
      hd=createHdPack()
      hd.sync(garage)
      await settle()
      assert.deepEqual(hd.status().codecs,['Meshopt'])
      assert.equal(hd.status().fallbacks,0)
      assert.equal(hd.status().bytes,packed.bytes)
      hd.clear()
      intercept=file=>file===packed.file?new Response('gone',{status:404}):undefined
      hd.sync(garage)
      await settle()
      assert.deepEqual(hd.status().codecs,[])
      assert.equal(hd.status().fallbacks,1)
      assert.equal(hd.status().bytes,assets['body:33'].bytes)
      hd.clear()
      calls.length=0
    }
    // An adapter without BC, ETC2 or ASTC should not even request Basis.
    // Keep the body resident while the camera changes and the device recovers.
    const seat=assets['cockpit:34']
    if (seat.geometry) {
      intercept=()=>undefined
      const interior=new Group(), steering=new Group()
      steering.name='steering-wheel'
      interior.add(steering)
      const releases=[]
      const renderer={isWebGPURenderer:true,backend:{device:{features:new Set()}},releaseScene(model){
        if (model.userData.apexHD!=='cockpit:34') return
        releases.push(model)
      }}
      hd=createHdPack()
      hd.sync({carId:34,body,cabin:interior,renderer,inside:false})
      await settle()
      const panel=body.children[0]
      assert(panel)
      const cockpitRequests=()=>calls.filter(call=>[seat.variant.file,seat.geometry.file,seat.file].includes(call.file)).map(call=>call.file)
      assert.deepEqual(cockpitRequests(),[])
      // A cancelled driver-view request can finish after the next view has
      // mounted. Even with identical car and wheel it cannot replace it.
      const staleContents=await (await nativeFetch(url+'hd/'+seat.geometry.file)).arrayBuffer()
      let completeStale,staleSignal
      intercept=(file,options)=>{
        if (file!==seat.geometry.file) return
        staleSignal=options.signal
        return new Promise(resolve=>{completeStale=()=>resolve(new Response(staleContents))})
      }
      hd.cockpit(true,renderer)
      assert(completeStale)
      hd.cockpit(false,renderer)
      assert(staleSignal.aborted)
      assert.equal(steering.children.length,0)
      intercept=()=>undefined
      calls.length=0
      hd.detail(.4)
      hd.cockpit(true,renderer)
      await settle()
      assert.deepEqual(cockpitRequests(),[])
      hd.detail(1)
      await settle()
      assert.equal(hd.status().fallbacks,0)
      assert.deepEqual(cockpitRequests(),[seat.geometry.file])
      assert(steering.getObjectByName('F142WheelTrim'))
      const mountedWheel=steering.getObjectByName('F142WheelTrim')
      completeStale()
      await delay(20)
      assert.equal(steering.getObjectByName('F142WheelTrim'),mountedWheel)
      assert.equal(hd.status().fallbacks,0)
      assert.equal(releases.length,0)
      const observe=watchResources(interior)
      hd.detail(.45)
      hd.detail(1)
      assert.deepEqual(cockpitRequests(),[seat.geometry.file])
      renderer.backend.device={features:new Set()}
      hd.cockpit(true,renderer)
      await settle()
      observe(1)
      assert.equal(releases.length,1)
      assert.equal(releases[0].parent,null)
      assert(releases[0].getObjectByName('F142WheelTrim'))
      assert(!releases[0].getObjectByName('steering-wheel'))
      assert.deepEqual(cockpitRequests(),[seat.geometry.file,seat.geometry.file])
      hd.cockpit(false,renderer)
      hd.cockpit(false,renderer)
      await settle()
      assert.equal(releases.length,2)
      assert.equal(steering.children.length,0)
      assert.equal(body.children[0],panel)
      intercept=file=>file===seat.geometry.file?new Response('missing',{status:404}):undefined
      hd.cockpit(true,renderer)
      await settle()
      assert.equal(hd.status().fallbacks,1)
      assert.deepEqual(cockpitRequests().slice(-2),[seat.geometry.file,seat.file])
      assert(!calls.some(call=>call.file.startsWith('basis_transcoder')))
      hd.clear()
      calls.length=0
    }
    // Run the full uncompressed regression path independently of the optional
    // variants, including retry scenarios where only a raw file is damaged.
    assets=structuredClone(assets)
    for (const item of Object.values(assets)) {delete item.variant;delete item.geometry}
    const rawManifest=()=>Response.json({version:1,assets})
    const intercepted=globalThis.fetch
    define('fetch',async (request,options)=>{
      if (!String(request).endsWith('/manifest.json')) return intercepted(request,options)
      const file='manifest.json'
      calls.push({file,cache:options.cache,signal:options.signal})
      return intercept(file,options)??rawManifest()
    })
    // An online session can discover newly published entries without
    // reloading the game or replacing geometry it is already using.
    const published={}
    intercept=file=>file==='manifest.json'?Response.json({version:1,assets:published}):undefined
    hd=createHdPack()
    hd.sync(garage)
    await settle('idle')
    assert.equal(hd.status().catalogAction,'refresh')
    published['body:33']=assets['body:33']
    hd.retry()
    assert.equal(hd.status().catalogAction,null)
    hd.retry()
    await settle()
    assert.equal(hd.status().catalogAction,null)
    assert.deepEqual(calls.map(({file,cache})=>[file,cache]),[
      ['manifest.json','no-cache'],['manifest.json','reload'],[assets['body:33'].file,'reload']
    ])
    const resident=body.children[0], residentDisposal=watchResources(body)
    const newCabin=new Group(), newWheel=new Group()
    newWheel.name='steering-wheel'
    newCabin.add(newWheel)
    hd.sync({...garage,cabin:newCabin,inside:true})
    assert.equal(hd.status().catalogAction,'refresh')
    intercept=file=>file==='manifest.json'?new Response('gone',{status:404}):undefined
    hd.retry()
    await settle()
    assert.equal(hd.status().catalogAction,'refresh')
    assert.equal(body.children[0],resident)
    residentDisposal(0)
    published['cockpit:33']=assets['cockpit:33']
    intercept=file=>file==='manifest.json'?Response.json({version:1,assets:published}):undefined
    hd.retry()
    await settle()
    assert.equal(hd.status().catalogAction,null)
    assert.equal(hd.status().total,2)
    assert.equal(count('body:33'),1)
    assert.equal(count('cockpit:33'),1)
    assert.equal(body.children[0],resident)
    assert(newWheel.getObjectByName(wheelTrimFor('cockpit:33',newWheel.children)))
    residentDisposal(0)
    hd.clear()
    residentDisposal(1)
    calls.length=0

    const events=[]
    hd=createHdPack(state=>events.push(state))
    intercept=file=>file==='manifest.json'?new Response('missing',{status:404}):undefined
    hd.sync(garage)
    await settle('unavailable')
    assert.equal(hd.status().catalogAction,'retry')
    intercept=()=>undefined
    hd.retry()
    await settle()
    assert.equal(calls[1].cache,'reload')
    assert.equal(calls.length,3)
    assert.equal(hd.status().total,1)
    assert.notEqual(hd.status().state,'unavailable','a recovered manifest must leave the unavailable state')
    assert(body.children.length)
    for (const mesh of body.children) {
      assert(mesh.isMesh && mesh.material.userData.panelFollower)
      assert.equal(mesh.userData.apexHD,'body:33')
      assert.equal(mesh.geometry.getAttribute('position').itemSize,3)
      assert.equal(mesh.geometry.getAttribute('normal').itemSize,3)
      assert.equal(mesh.matrix.determinant(),1)
    }
    const garageDisposal=watchResources(body)
    hd.detail(.4)
    hd.detail(.63)
    assert(body.children.every(node=>!node.visible))
    hd.detail(1)
    assert(body.children.every(node=>node.visible))
    const cabin=new Group(), wheel=new Group(), scene=new Group()
    wheel.name='steering-wheel'
    cabin.add(wheel)
    const rings=[-20,-19,-18].map(order=>{
      const geometry=new BufferGeometry()
      geometry.setAttribute('color',new BufferAttribute(new Float32Array([1,1,1]),3))
      if (order===-20) geometry.setAttribute('mountainParallax',new BufferAttribute(new Float32Array([0]),1))
      const ring=new Mesh(geometry,new MeshBasicMaterial())
      ring.renderOrder=order
      ring.name='terrain-ridgeline'
      scene.add(ring)
      return {ring,geometry}
    })
    // Like route(): circuit anchors (hd-circuit-anchor.ts) fall back to path.track.width.
    const landmarks=Array.from({length:20},(_,i)=>({name:i?'Turn '+i:'Antoniusbuche',
      distance:i*200+145,entry:i*200+100,exit:i*200+190,radius:42}))
    const track={step:1,track:{width:12,glenBridge:456,landmarks},get:i=>({x:i,y:5,z:3,yaw:.1,rx:1,rz:0})}
    const race={...garage,cabin,trackId:'IT',scene,path:track,sim:{damage:{total:0}}}
    hd.sync(race)
    hd.sync({...race})
    await settle()
    assert.equal(count('body:33'),1)
    assert.equal(hd.status().total,4)
    assert(wheel.getObjectByName(wheelTrimFor('cockpit:'+garage.carId,wheel.children)))
    assert.equal(scene.children.find(node=>node.userData.apexHD==='landmark:IT').position.x,3027)
    assert(rings.some(({ring,geometry})=>ring.geometry!==geometry))
    const ridge=rings[0].ring
    const indices=()=>Math.min(ridge.geometry.drawRange.count,ridge.geometry.index?.count || 0)
    const full=indices()
    hd.detail(.42)
    assert(ridge.visible && indices()>0 && indices()<full,'Terrain should retain a reduced ridge')
    hd.detail(.64)
    assert(indices()<full)
    hd.detail(1)
    assert.equal(indices(),full)
    const raceDisposal=watchResources(scene,cabin)
    hd.sync(garage)
    await settle()
    raceDisposal(1)
    garageDisposal(0)
    assert.equal(wheel.children.length,0)
    assert.equal(cabin.children.length,1)
    for (const {ring,geometry} of rings) {
      assert.equal(ring.geometry,geometry)
      assert(ring.visible)
    }
    hd.clear()
    hd.clear()
    garageDisposal(1)
    assert.equal(body.children.length,0)
    assert.equal(hd.status().state,'idle')
    const next={...garage,sim:{damage:{total:.35}}}
    hd.sync(next)
    await settle('partial')
    assert.equal(hd.status().deferred,1)
    assert.equal(body.children.length,0)
    next.sim.damage.total=0
    hd.sync(next)
    await settle()
    assert(body.children.length)
    hd.clear()

    // One invalid catalog entry cannot suppress the other selected files.
    const broken=structuredClone(assets)
    broken['cockpit:33'].file=''
    intercept=file=>file==='manifest.json'?Response.json({version:1,assets:broken}):undefined
    hd=createHdPack()
    const seated={...garage,cabin}
    hd.sync(seated)
    await settle('partial')
    assert.equal(hd.status().failed,1)
    const installed=body.children[0]
    const before=count('body:33')
    intercept=()=>undefined
    hd.retry()
    await settle()
    assert.equal(count('body:33'),before)
    assert.equal(body.children[0],installed)
    assert(wheel.getObjectByName(wheelTrimFor('cockpit:'+garage.carId,wheel.children)))
    hd.clear()

    // Reject both incomplete and wrong-content immutable files, then refetch.
    const asset=assets['body:33']
    const valid=new Uint8Array(await (await nativeFetch(url+'hd/'+asset.file)).arrayBuffer())
    const damaged=valid.slice()
    damaged[damaged.length-1]^=1
    for (const invalid of [valid.slice(0,-4),damaged,new Uint8Array(valid.length+1)]) {
      intercept=file=>file===asset.file?new Response(invalid):undefined
      hd.sync(garage)
      await settle('partial')
      assert.equal(hd.status().failed,1)
      assert.equal(body.children.length,0)
      intercept=()=>undefined
      hd.retry()
      await settle()
      assert.equal(calls.at(-1).cache,'reload')
      hd.clear()
    }

    // A late response cannot mount onto a deselected or disposed car.
    let resume,signal
    intercept=(file,options)=>{
      if (file!==asset.file) return
      signal=options.signal
      return new Promise(resolve=>{resume=()=>resolve(new Response(valid))})
    }
    hd.sync(garage)
    assert(resume)
    hd.sync({carId:999999,body:new Group()})
    assert(signal.aborted)
    resume()
    await delay(20)
    await settle('idle')
    assert.equal(body.children.length,0)
    intercept=()=>undefined
    const landscapes=count('landscape:IT')
    hd.sync({...garage,trackId:'IT',scene:new Group(),path:track})
    await settle()
    assert.equal(count('landscape:IT'),landscapes)
    hd.clear()
    if (assets['landscape:MC']) {
      const wet=new Group(),ridge=new Mesh(new BufferGeometry(),new MeshBasicMaterial())
      ridge.name='terrain-ridgeline'
      ridge.geometry.setAttribute('color',new BufferAttribute(new Float32Array([1,1,1,.5]),4))
      wet.add(ridge)
      const before=count('landscape:MC')
      hd.sync({carId:999999,body,trackId:'MC',scene:wet,path:track})
      await settle(assets['landmark:MC']?'ready':'idle')
      assert.equal(count('landscape:MC'),before)
      hd.clear()
      ridge.geometry.dispose()
      ridge.material.dispose()
    }
    // A soft garage clear followed by yet another selection can reuse the
    // same HTTP body. Only the final rig owns the decoded geometry. A later
    // mount must not inherit damage written into the previous mount either.
    {
      const previous=hd
      const raw=assets['body:34'],seat=assets['cockpit:34']
      const shared={'body:34':raw,'body:28':raw,'cockpit:34':seat,'cockpit:28':seat}
      const bytes=await (await nativeFetch(url+'hd/'+raw.file)).arrayBuffer()
      let complete,transport
      const before=count('body:34')
      intercept=(file,options)=>{
        if (file==='manifest.json') return Response.json({version:1,assets:shared})
        if (file!==raw.file) return
        transport=options.signal
        return new Promise(resolve=>{complete=()=>resolve(new Response(bytes))})
      }
      const old=new Group(),intermediate=new Group(),current=new Group()
      hd=createHdPack()
      hd.sync({carId:34,body:old})
      await until(()=>!!complete,()=>JSON.stringify(hd.status()))
      hd.clear(true)
      hd.sync({carId:28,body:intermediate})
      hd.sync({carId:34,body:current})
      await delay(0)
      assert(!transport.aborted)
      assert.equal(count('body:34')-before,1)
      complete()
      await settle()
      assert.equal(old.children.length+intermediate.children.length,0)
      assert.equal(hd.status().revision,1)
      const original=current.children[0].geometry
      const x=original.attributes.position.getX(0)
      original.attributes.position.setX(0,777)
      const released=watchResources(current)
      hd.clear(true)
      released(1)
      hd.sync({carId:28,body:old})
      await settle()
      assert.equal(hd.status().revision,3)
      assert.notEqual(old.children[0].geometry,original)
      assert.equal(old.children[0].geometry.attributes.position.getX(0),x)
      assert.equal(count('body:34')-before,1)
      assert(old.children.every(mesh=>mesh.userData.apexHD==='body:28'))
      intercept=()=>undefined
      hd.clear()
      released(1)

      // A cold driver view only needs the cockpit. Aliased cockpit data
      // must still satisfy the wheel contract for each vehicle separately.
      const driver={carId:34,body:old,cabin,inside:true,sim:{damage:{total:0}}}
      const bumper={...driver,inside:false,bodyVisible:false}
      const cold=count('body:34')
      hd.sync(bumper)
      await settle('idle')
      hd.detail(.4)
      hd.cockpit(true)
      hd.cockpit(false,undefined,false)
      hd.detail(.75)
      await settle('idle')
      assert.equal(count('body:34'),cold)
      hd.detail(.4)
      hd.cockpit(false)
      hd.detail(.63)
      await settle('idle')
      assert.equal(count('body:34'),cold)
      // Camera remains exterior. The quality threshold alone must wake it.
      hd.detail(.75)
      await settle()
      assert.equal(count('body:34'),cold+1)
      const retained=old.children[0]
      assert(retained)
      hd.sync(bumper)
      hd.cockpit(false)
      await settle()
      assert.equal(old.children[0],retained)
      assert.equal(count('body:34'),cold+1)
      hd.clear()
      const beforeCabin=count('cockpit:34')
      hd.sync(driver)
      await settle()
      assert.equal(old.children.length,0)
      assert.equal(hd.status().total,1)
      const previousWheel=wheel.getObjectByName('F142WheelTrim')
      assert(previousWheel)
      hd.sync({...driver,carId:28})
      await settle('partial')
      assert.equal(hd.status().failed,1)
      assert.equal(wheel.children.length,0)
      hd.sync(driver)
      await settle()
      assert.notEqual(wheel.getObjectByName('F142WheelTrim'),previousWheel)
      assert.equal(count('cockpit:34')-beforeCabin,1)
      hd.cockpit(false,undefined,false)
      await settle('idle')
      assert.equal(old.children.length+wheel.children.length,0)
      assert.equal(count('body:34'),cold+1)
      hd.cockpit(false)
      await settle()
      assert(old.children.length)
      assert.equal(count('body:34'),cold+2)
      assert.equal(wheel.children.length,0)
      hd.clear()
      hd=previous
    }
    // Fog-aware approach and shadow ranges use the mounted bounds, even
    // after a camera cut to a different part of the circuit.
    {
      const previous=hd, venue=new Group(), landmark=assets['landmark:IT']
      const mock={'landmark:IT':{...landmark,radius:17,center:[0,0,0]}}
      venue.fog={isFogExp2:true,density:.0041}
      intercept=file=>file==='manifest.json'?Response.json({version:1,assets:mock}):undefined
      const before=count('landmark:IT')
      hd=createHdPack()
      const start={carId:999999,body,trackId:'IT',scene:venue,path:track,sim:{x:3027-1157,z:3}}
      hd.sync(start)
      await settle('idle')
      assert.equal(count('landmark:IT'),before)
      // A 100 m/s car has about three seconds before the fog edge. The
      // bridge has already arrived, but its mesh and shadows stay hidden.
      hd.scenery({x:3027-1010,y:8,z:3})
      await settle()
      assert.equal(count('landmark:IT'),before+1)
      const mounted=venue.children[0],casters=[]
      assert(!mounted.visible)
      hd.scenery({x:3027-697,y:8,z:3})
      assert(mounted.visible)
      hd.scenery({x:3027-350,y:8,z:3})
      mounted.traverse(node=>{if (node.isMesh&&node.castShadow) casters.push(node)})
      assert(mounted.visible && casters.length>0)
      hd.scenery({x:-3000,y:8,z:3})
      assert(!mounted.visible && casters.every(mesh=>!mesh.castShadow))
      hd.scenery({x:3027,y:8,z:3})
      assert(mounted.visible && casters.every(mesh=>mesh.castShadow))
      assert.equal(count('landmark:IT'),before+1)
      hd.clear()
      // Rotate a large local offset onto -X. Testing against the anchor
      // alone or applying an opposite yaw misses this approach entirely.
      mock['landmark:IT'].center=[0,0,-400]
      const rotated={...track,get:i=>({...track.get(i),yaw:.19-Math.PI/2})}
      hd=createHdPack()
      hd.sync({...start,path:rotated,sim:{x:3027-1350,z:3}})
      await settle()
      assert.equal(count('landmark:IT'),before+2)
      hd.clear()
      // Invalid optional metadata must not strand a valid GLB forever.
      mock['landmark:IT'].center=['bad',0,0]
      hd=createHdPack()
      hd.sync(start)
      await settle()
      assert.equal(count('landmark:IT'),before+3)
      hd.clear()
      intercept=()=>undefined
      hd=previous
    }
    for (const key of Object.keys(assets)) {
      if (key==='body:33'||key==='cockpit:33'||key==='landscape:IT'||key==='landmark:IT') continue
      if (key.startsWith('body:')) hd.sync({carId:Number(key.split(':')[1]),body})
      else if (key.startsWith('cockpit:')) hd.sync({carId:Number(key.split(':')[1]),body,cabin})
      else {
        const trackId=key.split(':')[1]
        for (const {geometry,ring} of rings) {
          if (ring.renderOrder===-20 && ['IT','AT','JP','MX','RU'].includes(trackId)) geometry.setAttribute('mountainParallax',new BufferAttribute(new Float32Array([0]),1))
          else geometry.deleteAttribute('mountainParallax')
        }
        hd.sync({carId:999999,body,scene,path:track,trackId})
      }
      await settle()
      assert(count(key)>0,key)
      if (key.startsWith('cockpit:')) {
        const trim=wheel.getObjectByName(wheelTrimFor(key,wheel.children))
        assert.equal(trim.parent,wheel)
        assert.equal(trim.userData.apexHD,key)
        assert.equal(trim.position.lengthSq(),0)
        assert.deepEqual(trim.scale.toArray(),[1,1,1])
        assert.deepEqual(trim.quaternion.toArray(),[0,0,0,1])
        assert(trim.children.length>0)
      }
      const disposed=watchResources(body,scene,cabin)
      hd.clear()
      disposed(1)
    }
    for (const entry of events) {
      assert(entry.loaded+entry.deferred+entry.failed<=entry.total)
      assert(entry.bytes<=entry.totalBytes)
    }
    for (const {ring,geometry} of rings) {geometry.dispose();ring.material.dispose()}
  } finally {
    hd?.clear()
    for (const [key,value] of saved) {
      if (value) Object.defineProperty(globalThis,key,value)
      else delete globalThis[key]
    }
  }
}
async function main() {
  const existing=process.argv.indexOf('--dist')
  if(existing!==-1){
    assert(process.argv[existing+1] && !process.argv.includes('--browser') && !process.argv.includes('--webgpu'),
      'Usage: node hd-check.cjs --dist <published-directory>')
    const out=fs.realpathSync(process.argv[existing+1])
    const {version,assets}=JSON.parse(fs.readFileSync(path.join(out,'hd','manifest.json'),'utf8'))
    assert.equal(version,1)
    page=fs.readFileSync(path.join(out,'APEX.html'),'utf8')
    const files=new Set()
    for (const [key,item] of Object.entries(assets)) {
      for (const entry of [item,item.variant,item.geometry].filter(Boolean)) {
        assert.equal(path.basename(entry.file),entry.file)
        const bytes=fs.readFileSync(path.join(out,'hd',entry.file))
        assert.equal(bytes.length,entry.bytes,key)
        assert.equal(hash(bytes),entry.sha256,key)
        const info={}
        assert.equal(inspectGlb(bytes,key,info),item.triangles,key)
        assert.deepEqual(info.codecs,entry.codecs||[],key)
        if(entry!==item)assert.equal(info.source,item.sha256,key)
        files.add(entry.file)
      }
    }
    const server=serve(out,0)
    try {
      await once(server,'listening')
      const url=http(server.address().port)
      await endpoints(url,assets)
      await loader(url,assets)
    } finally {await closeServer(server)}
    console.log('Published APEX HD delivery, switching and disposal passed for',Object.keys(assets).length,'models and',files.size,'files')
    return
  }
  const prefix=path.join(fs.realpathSync(__dirname),'.apex-hd-check-')
  const root=fs.mkdtempSync(prefix)
  try {
    const {out,assets}=fixture(root)
    const catalog=path.join(out,'hd','manifest.json')
    const bytes=fs.readFileSync(catalog)
    fs.writeFileSync(catalog,'{')
    const server=serve(out,0)
    try {
      await once(server,'listening')
      const url=http(server.address().port)
      assert.equal(await (await nativeFetch(url)).text(),page)
      fs.writeFileSync(catalog,bytes)
      await endpoints(url,assets)
      await loader(url,assets)
      if (process.argv.includes('--browser') || process.argv.includes('--webgpu')) await browserCheck(out,url,assets)
    } finally {await closeServer(server)}
    await windows(out,assets)
    console.log('APEX HD delivery, switching, disposal and retry passed for',Object.keys(assets).length,'models')
  } finally {
    const resolved=fs.realpathSync(root)
    assert.equal(resolved,root)
    assert.equal(path.dirname(resolved),fs.realpathSync(__dirname))
    assert(resolved.startsWith(prefix))
    fs.rmSync(resolved,{recursive:true,force:true,maxRetries:4})
  }
}
main().catch(error=>{console.error(error);process.exitCode=1})
