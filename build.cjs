const fs=require('node:fs')
const path=require('node:path')
const esbuild=require('esbuild')
const {assertHdDestination,publish}=require('./hd-publish.cjs')
const horizonTables=require('./pack-horizons.cjs')
const root=__dirname
const resolve=file=>path.resolve(root,file)
const read=file=>{
  const contents=fs.readFileSync(resolve(file),'utf8')
  if(!contents.trim()||contents.includes('\0'))throw Error(`Empty or corrupted source: ${file}`)
  return contents
}
const args=process.argv.slice(2)
const hd=args.includes('--hd'),raw=args.includes('--raw')
const positional=args.filter(arg=>!['--offline-only','--hd','--raw'].includes(arg))
if(positional.length>1||positional.some(arg=>arg.startsWith('--'))||hd&&args.includes('--offline-only')){
  throw Error('Usage: node build.cjs [output-directory] [--offline-only | --hd] [--raw]')
}
const out=positional.length?path.resolve(process.cwd(),positional[0]):resolve(hd?'dist':raw?'dist-raw':'dist-offline')
assertHdDestination(out)
const template=read('index.html')
for(const marker of ['STYLES','SCRIPT','</body>']){
  if(template.split(marker).length!==2)throw Error('Expected exactly one '+marker+' placeholder in index.html')
}
// esbuild aliases also apply to imports inside addons such as Reflector.
// More specific aliases preserve the subpaths under the bare 'three' alias.
const threeSource=path.dirname(require.resolve('three/src/Three.js'))
const native=resolve('three-native.js')
const plugins=[horizonTables(read)]
if(!hd)plugins.push({name:'standalone-models',setup(build){
  build.onResolve({filter:/^\.\/hd-pack\.ts$/},()=>({path:resolve('offline-models.ts')}))
}})
const options={
  alias:{
    three:path.join(threeSource,'Three.js'),
    'three/src':threeSource,
    'three/addons':path.resolve(threeSource,'../examples/jsm'),
    'three/webgpu':native,
    'three/tsl':native
  },
  plugins,absWorkingDir:root,entryPoints:[resolve('main.ts')],bundle:true,minify:true,
  legalComments:'none',write:false,metafile:true,target:'es2022',charset:'utf8',supported:{'inline-script':true}
}
const licenses=[
  read('CREDITS.md'),
  read('DATA-NOTICES.md'),
  // Keep attribution for the models, maps and elevation data. The rest of
  // docs/notes is authoring history and never needs to run on a player's PC.
  ...['circuit-landmark','landscape-routes','landscape','physics','reference',
      'urban-skyline','track','terrain','ridge-survey','scenery'].map(name=>read('docs/notes/'+name+'-notes.md')),
  read('circuits.LICENSE'),
  // esbuild removes source comments, including the independent notices from
  // EXRLoader and fflate. Keep the same complete texts in raw and gzip HTML.
  read(path.join(path.dirname(require.resolve('three')),'..','LICENSE')),
  read('RENDER-LICENSES.txt'),
  ...(hd?[read('docs/notes/hd-codec-notes.md'),read('HD-LICENSES.txt')]:[]),
  read('hd-apache.LICENSE')
].join('\n\n').replaceAll('&','&amp;').replaceAll('<','&lt;')
async function build(){
  const [bundle,style]=await Promise.all([
    esbuild.build(options),
    esbuild.transform(read('design.css'),{loader:'css',minify:true,charset:'utf8'})
  ])
  // Disallow a second copy of Three, even if a new addon imports a built file
  // instead of going through the source aliases above.
  for(const file of Object.keys(bundle.metafile.inputs)){
    if(/(?:^|\/)three\/build\/three(?:\.|$)/.test(file))throw Error('Unexpected standalone Three runtime: '+file)
    if(!hd&&/(?:^|\/)(?:hd-pack\.ts|hd-codecs\.ts|GLTFLoader\.js|KTX2Loader\.js|DRACOLoader\.js|meshopt_decoder\.module\.js)$/.test(file)){
      throw Error('Unexpected HD dependency in offline build: '+file)
    }
    if(!file.startsWith('..')&&!file.startsWith('node_modules/')&&/\.(?:[cm]?[jt]s|json)$/.test(file))read(file)
  }
  const [prefix,suffix]=template.split('SCRIPT')
  const html=Buffer.concat([
    Buffer.from(prefix.replace('STYLES',()=>style.code)),
    bundle.outputFiles[0].contents,
    Buffer.from(suffix.replace('</body>',()=>'<template id="licenses">'+licenses+'</template></body>'))
  ])
  const output=raw?html:require('./compact-build.cjs').compactHTML(html)
  const destination=path.join(out,'APEX.html'),temp=destination+'.'+process.pid+'.tmp'
  fs.mkdirSync(out,{recursive:true})
  try{
    fs.writeFileSync(temp,output)
    if(hd)publish(out)
    fs.renameSync(temp,destination)
  }finally{fs.rmSync(temp,{force:true})}
  console.log('Built',destination,(output.length/1048576).toFixed(2),'MiB',
    raw?'raw':'compressed from '+(html.length/1048576).toFixed(2)+' MiB')
}
build().catch(error=>{console.error(error);process.exitCode=1})
