// Publish only locally generated, self-contained Blender geometry. A game build
// can still be distributed as APEX.html without any of these files.
const fs = require('node:fs')
const path = require('node:path')
const {createHash} = require('node:crypto')
const {inspectGlb, assetLimit, manifestLimit} = require('./hd-contract.cjs')

const source = path.join(__dirname, 'hd')
const known = {
  'gt3-rs-body.glb': 'body:33',
  'suzuka-wheel.glb': 'landmark:JP',
  'spa-chalet.glb': 'landmark:BE',
  'silverstone-wing.glb': 'landmark:GB',
  'gt3-rs-rear.glb': 'body:33',
  'gt3rs-cockpit.glb': 'cockpit:33',
  'shanghai-wing.glb': 'landmark:CN',
  'monza-wing.glb': 'landmark:IT',
  'monaco-sainte-devote.glb': 'landmark:MC',
  'austin-observation.glb': 'landmark:US',
  'sakhir-tower.glb': 'landmark:BH',
  'baku-old-town.glb': 'landmark:AZ',
  'sarthe-arch.glb': 'landmark:FR',
  'anderson-bridge.glb': 'landmark:SG',
  'yas-marina-hotel.glb': 'landmark:AE',
  'miami-gardens.glb': 'landmark:US2',
  'sepang-grandstand.glb': 'landmark:MY',
  'indy-road-pagoda.glb': 'landmark:US4',
  'indy-oval-pagoda.glb': 'landmark:US6',
}
function keyFor(filename) {
  const car = /^(body|cockpit)-(0|[1-9][0-9]{0,7})\.glb$/.exec(filename)
  if (car) return car[1] + ':' + car[2]
  const track = /^(venue|landscape)-([A-Z0-9]{2,8})\.glb$/.exec(filename)
  if (track) return (track[1]==='venue' ? 'landmark:' : 'landscape:') + track[2]
  return Object.hasOwn(known, filename) ? known[filename] : undefined
}
function sourceFiles(directory) {
  const entries=fs.readdirSync(directory).filter(file=>keyFor(file)).sort()
  if (entries.includes('gt3-rs-body.glb') && entries.includes('gt3-rs-rear.glb')) {
    entries.splice(entries.indexOf('gt3-rs-rear.glb'),1)
  }
  const keys=new Set()
  for (const file of entries) {
    const key=keyFor(file)
    if (keys.has(key)) throw Error('Duplicate APEX HD asset '+key)
    keys.add(key)
  }
  return entries
}

// Resolve existing junctions even when the release directory has not yet been
// created. A first build of the offline game also works with no source GLBs.
function physicalPath(directory) {
  let current=path.resolve(directory)
  const missing=[]
  while (!fs.lstatSync(current,{throwIfNoEntry:false})) {
    const parent=path.dirname(current)
    if (parent===current) throw Error('Cannot resolve directory '+directory)
    missing.unshift(path.basename(current))
    current=parent
  }
  return path.join(fs.realpathSync.native(current),...missing)
}
function assertHdDestination(directory, sourceDirectory=source) {
  const destination=path.resolve(directory)
  const assetsRoot=physicalPath(sourceDirectory)
  for (const target of [destination,path.join(destination,'hd')]) {
    const rel=path.relative(assetsRoot,physicalPath(target))
    if (!rel || !path.isAbsolute(rel) && rel!=='..' && !rel.startsWith('..'+path.sep)) {
      throw Error('Choose a separate HD release directory outside '+assetsRoot)
    }
  }
  return destination
}

// A view is valid until the next read from this reader. The GLB size limit
// applies before allocating memory, and a large catalog needs only one slab.
function modelReader() {
  let data=Buffer.alloc(0)
  return file=>{
    const fd=fs.openSync(file,'r')
    try {
      const stat=fs.fstatSync(fd)
      if (!stat.isFile() || stat.size<32 || stat.size>assetLimit) throw Error('Invalid HD asset size '+file)
      if (data.length<stat.size) data=Buffer.allocUnsafe(Math.min(assetLimit,Math.max(stat.size,data.length*2)))
      for (let offset=0;offset<stat.size;) {
        const n=fs.readSync(fd,data,offset,stat.size-offset,null)
        if (!n) throw Error('Incomplete HD asset '+file)
        offset+=n
      }
      return data.subarray(0,stat.size)
    } finally {fs.closeSync(fd)}
  }
}
function describe(bytes, file) {
  let triangles,bounds
  const info={}, key=keyFor(file)
  try {
    triangles=inspectGlb(bytes,key,info,(doc,offset)=>{
      if (key.startsWith('landmark:') && !info.codecs.length) {
        // Check the uncompressed, full-precision geometry once. Every packed
        // alternative shares its parent entry's local spatial bounds.
        const {landmarkBounds}=require('./hd-landmark-bounds.cjs')
        const measured=landmarkBounds(bytes,doc,offset)
        // Instanced scenes with unknown bounds keep eager loading.
        if (!measured) return
        const {center,radius}=measured
        if (!Array.isArray(center) || center.length!==3 || !center.every(Number.isFinite) ||
            !Number.isFinite(radius) || radius<0) throw Error('Invalid HD landmark bounds')
        bounds={center,radius:Math.max(1,Math.ceil(radius))}
      }
    })
  }
  catch (error) { throw Error(file + ' • ' + error.message, {cause:error}) }
  const asset={file, bytes:bytes.length, sha256:createHash('sha256').update(bytes).digest('hex'), triangles,...bounds}
  if (info.codecs.length) Object.assign(asset,{codecs:info.codecs,source:info.source})
  return asset
}
// Verify existing bytes, including the full payload of fingerprinted GLBs.
// Equal length, timestamps and a matching filename alone cannot detect damage.
const scratch=Buffer.allocUnsafe(128*1024)
function unchanged(target, bytes) {
  const info=fs.lstatSync(target,{throwIfNoEntry:false})
  if (!info?.isFile() || info.size!==bytes.length) return false
  const fd=fs.openSync(target,'r')
  try {
    for (let offset=0;offset<bytes.length;) {
      const n=fs.readSync(fd,scratch,0,Math.min(scratch.length,bytes.length-offset),null)
      if (!n || !scratch.subarray(0,n).equals(bytes.subarray(offset,offset+n))) return false
      offset+=n
    }
    return true
  } finally {fs.closeSync(fd)}
}
function write(target, bytes) {
  if (typeof bytes==='string') bytes=Buffer.from(bytes)
  if (unchanged(target,bytes)) return
  const temporary = target + '.' + process.pid + '.tmp'
  try {
    fs.writeFileSync(temporary, bytes)
    fs.renameSync(temporary, target)
  } finally { fs.rmSync(temporary, {force:true}) }
}
function manifest(assets) {
  const text = JSON.stringify({version:1, assets}) + '\n'
  if (Buffer.byteLength(text) > manifestLimit) throw Error('APEX HD manifest exceeds '+manifestLimit/1024+' KiB')
  return text
}
function coverage(assets, totalBytes) {
  // Read just the existing display-name tables. Keep publishing usable from
  // a standalone set of exporter sources with no game or Three installed.
  function rows(file, marker) {
    const location = path.join(__dirname, file)
    if (!fs.existsSync(location)) return []
    const data = fs.readFileSync(location, 'utf8').split(marker + '\x60')[1]?.split('\x60')[0]
    return data ? data.split(/\r?\n/).map(line => line.split('|')) : []
  }
  const tracks = new Map(rows('layouts.js','const layouts=').map(([id,name]) => [id,name]))
  const cars = rows('catalog.js','const data=').map(([brand,name]) => brand+' '+name)
  const alternatives=Object.values(assets).flatMap(asset=>[asset.variant,asset.geometry].filter(Boolean))
  const variants=[...new Map(alternatives.map(asset=>[asset.sha256,asset])).values()]
  const size=variants.reduce((sum,asset)=>sum+asset.bytes,0)
  const output = ['## 本包高清资源', '',
    '本包共有 '+Object.keys(assets).length+' 个基础高清模型，合计 '+(totalBytes/1048576).toFixed(1)+' MiB。游戏按当前选择加载其中一部分。', '']
  if (variants.length) {
    const counts=[['meshopt','Meshopt'],['draco','Draco'],['ktx2','KTX2']].map(([code,name])=>{
      const count=variants.filter(asset=>asset.codecs.includes(code)).length
      return count ? name+' '+count+' 个' : ''
    }).filter(Boolean)
    output.push('另附 '+variants.length+' 个压缩版本，合计 '+(size/1048576).toFixed(1)+' MiB。其中包含 '+counts.join('、')+'，同一文件可以同时使用网格与材质压缩。','')
  }
  for (const [type,label] of [['body','车身'],['cockpit','座舱'],['landmark','地标'],['landscape','远景']]) {
    const ids = Object.keys(assets).filter(key=>key.startsWith(type+':')).map(key=>key.split(':')[1])
    if (!ids.length) continue
    const vehicle = type==='body' || type==='cockpit'
    if (vehicle) ids.sort((a,b)=>Number(a)-Number(b))
    const names = ids.map(id=>(vehicle ? cars[Number(id)] : tracks.get(id)) || id)
    output.push('- **'+label+'（'+names.length+'）**　'+names.join('、'))
  }
  return output.join('\n')
}
function variants(sourceDirectory,out,local,assets,read,emitFile) {
  const codecs=new Set()
  let libs
  function decoderPath(file) {
    libs??=path.resolve(path.dirname(require.resolve('three')),'../examples/jsm/libs')
    return path.join(libs,file)
  }
  const decoders={
    draco:['draco/gltf/draco_wasm_wrapper.js','draco/gltf/draco_decoder.wasm'],
    ktx2:['basis/basis_transcoder.js','basis/basis_transcoder.wasm']
  }
  for (const [id,entry] of Object.entries(assets)) {
    // A shared release URL may have another model's original basename.
    const base=local[id].file
    function emit(geometry=false) {
      const sourceFile=path.join(sourceDirectory,'variants',geometry?'geometry':'',base)
      if (!fs.existsSync(sourceFile)) return
      let packed,data
      try {
        data=read(sourceFile)
        packed=describe(data,base)
        if (!packed.codecs || packed.source!==entry.sha256 || packed.triangles!==entry.triangles || packed.bytes>=entry.bytes ||
            (geometry && packed.codecs.join()!=='meshopt') ||
            (packed.codecs.includes('ktx2') && !id.startsWith('cockpit:'))) {
          console.warn('Ignoring stale HD variant',id)
          return
        }
        if (packed.codecs.some(code=>decoders[code]?.some(file=>!fs.existsSync(decoderPath(file))))) return
      } catch (error) { console.warn('Ignoring optional HD variant',id,error.message);return }
      for (const code of packed.codecs) codecs.add(code)
      delete packed.source
      return emitFile(packed,data,geometry?'-mesh':'-packed')
    }
    const primary=emit()
    if (primary) entry.variant=primary
    if (id.startsWith('cockpit:') && (!primary || primary.codecs.includes('ktx2'))) {
      const geometry=emit(true)
      if (geometry) entry[primary?'geometry':'variant']=geometry
    }
  }
  for (const code of codecs) {
    for (const file of decoders[code]||[]) write(path.join(out,path.basename(file)),fs.readFileSync(decoderPath(file)))
  }
  if (codecs.size) {
    const notices=fs.readFileSync(path.join(__dirname,'HD-LICENSES.txt'),'utf8')
    const license=fs.readFileSync(path.join(__dirname,'hd-apache.LICENSE'),'utf8')
    write(path.join(out,'CODECS.txt'),notices+'\n'+license)
  }
}
function sourceCatalog(sourceDirectory,read,visit) {
  const entries=sourceFiles(sourceDirectory)
  if (!entries.length) throw Error('No APEX GLBs found under ' + sourceDirectory)
  const local={}
  for (const filename of entries) {
    const id = keyFor(filename)
    const bytes = read(path.join(sourceDirectory, filename))
    const asset = describe(bytes, filename)
    if (asset.codecs) throw Error('Expected an uncompressed HD source: '+filename)
    local[id] = asset
    visit?.(id,asset,bytes)
  }
  return local
}
// Explicit authoring operation. Normal release builds never modify hd/.
function refreshSource(sourceDirectory=source) {
  const local=sourceCatalog(sourceDirectory,modelReader())
  write(path.join(sourceDirectory, 'manifest.json'), manifest(local))
  return local
}
function launchers(root,assets,totalBytes) {
    // Windows PowerShell 5.1 interprets BOM-less .ps1 files in the local
    // ANSI code page. The generated batch file itself is strictly ASCII.
    const windowsText = file => '\uFEFF' + fs.readFileSync(path.join(__dirname,file),'utf8')
      .replace(/^\uFEFF/, '').replace('<!-- HD_COVERAGE -->',()=>coverage(assets,totalBytes)).replace(/\r?\n/g, '\r\n')
    write(path.join(root,'hd-launch.ps1'), windowsText('hd-launch.ps1'))
    write(path.join(root,'高清版说明.md'), windowsText('hd-guide.md'))
    write(path.join(root,'hd-serve.cjs'),fs.readFileSync(path.join(__dirname,'hd-serve.cjs')))
    write(path.join(root,'启动高清版.cmd'), [
      '@echo off', 'setlocal DisableDelayedExpansion', 'title APEX HD',
      'where.exe node.exe >nul 2>nul || goto powershell',
      'node.exe "%~dp0hd-serve.cjs" --launch %*',
      'exit /b %errorlevel%',
      ':powershell',
      '"%SystemRoot%\\System32\\WindowsPowerShell\\v1.0\\powershell.exe" -NoLogo -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0hd-launch.ps1" %*',
      'if not errorlevel 1 exit /b 0',
      'echo Extract all files first. If PowerShell is restricted, use Node.js or open APEX.html.',
      'pause', 'exit /b 1', ''
    ].join('\r\n'))
}
function publish(directory, sourceDirectory=source) {
  const destination=assertHdDestination(directory,sourceDirectory)
  const out=path.join(destination,'hd')
  fs.mkdirSync(out,{recursive:true})
  const assets={}, read=modelReader(), files=new Map()
  let totalBytes=0
  function emitFile(asset,bytes,suffix='') {
    let file=files.get(asset.sha256)
    if (!file) {
      file=asset.file.slice(0,-4)+suffix+'.'+asset.sha256.slice(0,16)+'.glb'
      write(path.join(out,file),bytes)
      files.set(asset.sha256,file)
      if (!suffix) totalBytes+=asset.bytes
    }
    return {...asset,file}
  }
  const local=sourceCatalog(sourceDirectory,read,(id,asset,bytes)=>{assets[id]=emitFile(asset,bytes)})
  variants(sourceDirectory,out,local,assets,read,emitFile)
  const catalog=manifest(assets)
  launchers(destination,assets,totalBytes)
  // Update the manifest last. The previous version's immutable URLs keep
  // working during a live upgrade, even if an optional codec is unavailable.
  write(path.join(out,'manifest.json'),catalog)
  console.log('APEX HD',Object.keys(assets).length,'models,',files.size,'unique GLBs,',
    (totalBytes/1048576).toFixed(2),'MiB of source models',out)
  return assets
}
module.exports={publish,keyFor,sourceFiles,modelReader,write,refreshSource,assertHdDestination}
if (require.main===module) {
  const args=process.argv.slice(2)
  if (args.length>1 || args[0]?.startsWith('--') && args[0]!=='--refresh-source') {
    throw Error('Usage: node hd-publish.cjs [output-directory | --refresh-source]')
  }
  if (args[0]==='--refresh-source') console.log('APEX HD source catalog:',Object.keys(refreshSource()).length,'models')
  else publish(args[0]||path.join(__dirname,'dist'))
}
