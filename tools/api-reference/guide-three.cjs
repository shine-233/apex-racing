'use strict';
// Run with Node 20+ next to node_modules/three@0.170.0.
// Public symbol spelling follows the published ES bundles, not private src files.
const fs = require('node:fs');
const path = require('node:path');
const root = path.dirname(path.dirname(require.resolve('three')));
const prefix = 'https://github.com/mrdoob/three.js/blob/r170/';
const read = file => fs.readFileSync(path.join(root,file),'utf8');
const readLocal = file => fs.readFileSync(path.join(__dirname,'guide-three-'+file),'utf8');
const groups = new Map(), rows = [];
function insert(group,name,description,usage,file) {
  if (!groups.has(group)) groups.set(group,[]);
  const punct = s => /[。！？]$/.test(s) ? s : s+'。';
  groups.get(group).push({group,name,description:punct(description),usage:punct(usage),source:prefix+file});
}
function exported(file) {
  const code = read('build/'+file+'.js');
  return code.slice(code.lastIndexOf('export {')+8).split('}')[0].split(',').map(n=>n.trim().split(/\s+as\s+/).pop());
}
const main = new Set(exported('three.module'));
// ./webgpu and ./tsl both point to three.webgpu.js in this release.
const gpu = new Set(exported('three.webgpu').filter(n=>!main.has(n)));
const files = new Map();
function resolveExports(file) {
  if(files.has(file)) return files.get(file);
  const result = new Map();
  files.set(file,result);
  const code = read(file).replace(/\/\*[\s\S]*?\*\//g,'').replace(/^\s*\/\/.*$/gm,'');
  const absolute = target => path.posix.join(path.posix.dirname(file),target);
  const imports = new Map();
  for (const match of code.matchAll(/^import\s+(?:\* as ([\w$]+)|\{([^}]*)\})\s+from\s+['"]([^'"]+)['"]/gm)) {
    for(const part of (match[1]||match[2]).split(',')) imports.set(part.trim().split(/\s+as\s+/).pop(),absolute(match[3]));
  }
  for(const [,target] of code.matchAll(/^export\s+\*\s+from\s+['"]([^'"]+)['"]/gm)) {
    for(const [name,location] of resolveExports(absolute(target))) result.set(name,location);
  }
  for(const [,names,target] of code.matchAll(/^export\s*\{([^}]*)\}(?:\s*from\s*['"]([^'"]+)['"])?/gm)) {
    for(const spec of names.split(',')) {
      const parts = spec.trim().split(/\s+as\s+/), name=parts.at(-1);
      if(!name || name==='default') continue;
      result.set(name,target ? absolute(target) : (imports.get(parts[0])||file));
    }
  }
  for(const [,name] of code.matchAll(/^export\s+(?:const|let|var|function|class)\s+([\w$]+)/gm)) result.set(name,file);
  return result;
}
const mainPaths=resolveExports('src/Three.js'), gpuPaths=resolveExports('src/Three.WebGPU.js');
function source(name,map,entry) {
  let file=map.get(name)||entry;
  const code=read(file);
  const idx=code.search(new RegExp('^(?:export (?:default )?)?(?:const|let|var|function|class) '+name+'\\b','m'));
  if(idx>0) file+='#L'+code.slice(0,idx).split('\n').length;
  return file;
}
const definitions=[new Map(),new Map()];
function define(pool,group,name,description,usage) {definitions[pool].set(name,{group,description,usage});}
const core=(...a)=>define(0,...a), node=(...a)=>define(1,...a);
function words(file,add) {
  let group;
  for (const row of readLocal(file).split(/\r?\n/)) {
    if (!row.trim() || row.startsWith('//')) continue;
    if(row[0]==='#') group=row.slice(1).trim();
    else {const [name,description,usage]=row.split('|');add(group,name,description,usage);}
  }
}
words('core.txt',core);
words('gpu.txt',node);
const pairs = require('./guide-three-families.cjs')({core,node});
for (const [name,fn] of Object.entries(pairs)) {
  const base=definitions[1].get(fn);
  node(base.group,name,'实现 '+fn+' 的节点类。'+base.description,base.usage+'。普通节点图可直接用 '+fn);
}
function build(names,dict,label,paths,entry) {
  const sequence=[...dict.keys(),...[...names].filter(key=>!dict.has(key))];
  for(const name of sequence) {
    if(!names.has(name))continue;
    const row=dict.get(name);
    if(!row) throw new Error('Missing r170 public symbol '+name);
    insert(label+' · '+row.group,name,row.description,row.usage,source(name,paths,entry));
  }
}
build(main,definitions[0],'主入口',mainPaths,'src/Three.js');
build(gpu,definitions[1],'WebGPU / TSL',gpuPaths,'src/Three.WebGPU.js');
const plugins=new Map();
for(const variant of ['','gltf/']) {
  const type=variant?'面向 glTF 约束的 Draco':'通用 Draco';
  const location=variant?'用于带有 Draco 压缩的 glTF 赛车资产':'用于独立 DRC 网格或点云资源';
  for(const [file,desc,use] of [
    ['draco_decoder.js','的 JavaScript 几何解码器','可在选择 JS 解码路径时加载'],
    ['draco_decoder.wasm','的 WebAssembly 几何解码程序','与相同版本的 draco_wasm_wrapper.js 配套部署'],
    ['draco_encoder.js','的网格编码器','可供车辆资产压缩导出使用，加载模型无需编码器'],
    ['draco_wasm_wrapper.js','解码库的 WebAssembly 加载包装','负责连接解码器二进制与 JS 接口']
  ]) plugins.set('libs/draco/'+variant+file,{group:'纹理和网格编解码依赖',description:type+desc,usage:location+'，'+use});
}
words('plugins.txt',(group,name,description,usage)=>{
  const file=name.endsWith('.wasm.bin')?name.slice(0,-4):name+'.js';
  plugins.set(file,{group,description,usage});
});
const addonFiles=fs.readdirSync(path.join(root,'examples/jsm'),{recursive:true}).map(p=>p.split(path.sep).join('/')).filter(p=>/\.(js|wasm)$/.test(p));
for(const file of [...new Set([...plugins.keys(),...addonFiles])]) {
  const row=plugins.get(file);
  if (!row) throw new Error('Missing addon '+file);
  insert('插件 · '+row.group,file,row.description,row.usage,'examples/jsm/'+file);
}
for(const items of groups.values()) rows.push(...items);
fs.writeFileSync(path.join(__dirname,'guide-three.json'),JSON.stringify(rows,null,2)+'\n','utf8');
