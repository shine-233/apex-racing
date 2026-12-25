// Run from any directory. Resolve files here instead of relying on shell globs.
'use strict'
const {spawnSync}=require('node:child_process')
const {readdirSync,readFileSync}=require('node:fs')
const {resolve}=require('node:path')
const root=resolve(__dirname,'..')
const areas={
  pad:/^(pad-|menu-pad-|pedal-|steer(?:ing)?-|wheel-kerb-feedback)/,
  ray:/^(ray-|curve-paint-rays|sarthe-paint-rays)/,
  graphics:/^(adaptive-|gpu-|native-|paint-|reflection|renderer-|volumetric-|webgpu-|race-(cascade-|headlight-|light|local-light-|optics-|rain-output|rear-lights|texture-))/,
  assets:/^(bpycar-|guide-|hd-)/,
  cars:/^(body|chase-|coachkit-|cockpit-|driver-|formula-|glazing-|gt3-|heel-|lampfit-|models-|pdk-|underbody-|wheelwell-|wheel-floating-caliper)/,
  physics:/^(auto-|brake-|clutch-|distant-tyre-|drain-grate-|drive-|dynamics-|energy-|engine-|fuel-|handling-|manual-|performance\.|rubber-|scrape-|service-|shift-|simulate\.|surface-|transmission-|tyre-|vehicle-|water-lift-|wet-line-|wheel-)/,
  race:/^(corner-|dashboard-|drs-|grid-|lap-|lapping-|marshal-|practice-|race-|rival-|slow-|timed-|track-signal-|wrong-way-)/,
  tracks:/^(algarve-|circuit-|eifel-|europe-|flugplatz-|foliage-|glen-|laguna-|landmark_|landscape-|monaco-|monza-|national-|plant-|road|route_|sarthe-|silverstone-|spa-|spielberg-|suzuka-|terrace-|trackside-|urban-|waterfront-|weather-|windsock-|zandvoort-)/,
  other:/.*/
}
// These only enter Playwright with explicit command-line switches.
const optInBrowser=new Set(['gpu-lab-check.cjs','native-warmup-check.mjs','paint-runoff-check.mjs'])
const standalone=new Set(['simulate.cjs','performance.cjs'])
function discover(){
  const files=new Map()
  for(const dir of ['','tests/','tools/api-reference/']){
    for(const entry of readdirSync(resolve(root,dir),{withFileTypes:true})){
      const name=entry.name
      if(!entry.isFile()||!(/[-_]check\.[cm]js$/.test(name)||standalone.has(name)))continue
      // A shared helper, exercised by europe-stands-check.mjs.
      if(name==='paddock-gallery-check.mjs')continue
      if(files.has(name))throw Error('Duplicate check '+name+' in '+dir+' and '+files.get(name).path)
      const path=dir+name,source=readFileSync(resolve(root,path),'utf8')
      // sampleTrims launches Chromium indirectly. HD delivery also starts the Windows launcher.
      const external=name==='bpycar-grips-check.mjs'||name==='hd-check.cjs'||
        (!optInBrowser.has(name)&&/playwright-core|puppeteer/.test(source))
      const area=external?'external':Object.keys(areas).find(key=>areas[key].test(name))
      files.set(name,{name,path,area})
    }
  }
  return [...files.values()].sort((a,b)=>a.name<b.name?-1:1)
}
function main(args){
  const selected=new Set()
  let jobs=4,list=false,groups=false
  for(const arg of args){
    if(arg==='--list')list=true
    else if(arg==='--groups')groups=true
    else if(arg==='--help'||arg==='-h'){
      console.log('node tools/check-suite.cjs [all | baseline | added | AREA ...] [--list] [--concurrency=N]')
      console.log('Use --groups for counts and --list external for browser or platform checks.')
      return
    }else if(/^--concurrency=[1-9]\d*$/.test(arg)&&Number.isSafeInteger(Number(arg.slice(14))))jobs=Number(arg.slice(14))
    else if(['all','baseline','added','external',...Object.keys(areas)].includes(arg))selected.add(arg)
    else throw Error('Unknown argument '+arg+'. Use --help or --groups.')
  }
  if(!selected.size)selected.add('all')
  if(selected.has('external')&&(!list||selected.size!==1))throw Error('Use --list external to see checks requiring separate runs.')
  const files=discover()
  // The original TAP report ran 254 files. A test file can define several cases.
  const baseline=new Set(readFileSync(resolve(__dirname,'check-baseline.txt'),'utf8').trim().split(/\r?\n/))
  const nodeFiles=new Set(files.filter(f=>f.area!=='external').map(f=>f.name))
  const missing=[...baseline,...standalone].filter(name=>!nodeFiles.has(name))
  if(baseline.size!==254||missing.length)throw Error('Incomplete Node suite. Baseline size '+baseline.size+'. Missing or external '+missing.join(', '))
  const matches=(file,group)=>{
    if(file.area==='external')return group==='external'
    if(group==='baseline')return baseline.has(file.name)
    if(group==='added')return !baseline.has(file.name)
    return group==='all'||group===file.area
  }
  if(groups){
    for(const key of ['all','baseline','added',...Object.keys(areas),'external']){
      console.log(key,files.filter(f=>matches(f,key)).length)
    }
    return
  }
  const paths=files.filter(f=>[...selected].some(key=>matches(f,key))).map(f=>f.path)
  if(!paths.length)throw Error('No checks selected')
  if(list){console.log(paths.join('\n'));return}
  const env={...process.env,APEX_FILE:resolve(root,process.env.APEX_FILE||'dist-offline/APEX.html')}
  const result=spawnSync(process.execPath,['--test','--test-concurrency='+jobs,'--test-reporter=tap',...paths],
    {cwd:root,env,stdio:'inherit',windowsHide:true})
  if(result.error)throw result.error
  if(result.signal)console.error('Node runner stopped by '+result.signal)
  process.exitCode=result.status??1
}
try{main(process.argv.slice(2))}catch(error){console.error(error.message);process.exitCode=2}
