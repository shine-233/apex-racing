'use strict';
// Run after the generators have finished. No network access or edits.
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname,file),'utf8').replace(/\r/g,'');
const data = JSON.parse(read('guide-webgpu.json'));
const spec = read('webgpu-spec.txt');
const issues = [];
const names = new Map();
const anchors = new Set(Array.from(spec.matchAll(/^"#([^"]+)": \{"displayText":/gm), m=>m[1]));
const base = 'https://www.w3.org/TR/2026/CRD-webgpu-20261116/#';
for(const row of data) {
  const {name,group,description,usage,source}=row;
  if(names.has(name)) issues.push('Duplicate name '+name);
  names.set(name,row);
  if(![name,group,description,usage,source].every(v=>typeof v==='string'&&!!v.trim())) issues.push('Missing field '+name);
  if(!source.startsWith(base)||!anchors.has(source.slice(base.length))) issues.push('Broken link '+name+' '+source);
  if(!/[\u4e00-\u9fff]/.test(description)||!/[\u4e00-\u9fff]/.test(usage)) issues.push('Missing Chinese '+name);
  if(/(?:href=|&lt;|\[object Object\]|\bundefined。|\uFFFD)/.test(description+usage)) issues.push('Stray text '+name);
}
// Independent extraction driven by lines in the IDL Index, including partial declarations.
const lines=spec.slice(0,spec.indexOf('/* Boilerplate: script-dom-helper */')).split('\n');
const start=lines.findLastIndex(l=>l.trim()==='IDL Index');
const direct = new Set();
const includes=[];
const enumSizes={};
const methods=new Map();
const aliases=[];
let header='',mode='',obj='',stmt='';
for(const raw of lines.slice(start+1)){
  // Decode &lt; so its ';' is not mistaken for the end of a member such as sequence<...> entries;
  const line=raw.replace(/\/\/.*$/,'').replace(/" href="[^"]*">/g,'').replace(/&lt;/g,'<').replace(/^\s*\[[^\]]+\]/,'').trim();
  if (!line) continue;
  if(!obj){
    header+=' '+line;
    const m=header.match(/(interface mixin|interface|namespace|dictionary|enum) (\w+)[^;]*\{\s*$/);
    const alias=header.match(/typedef .* (\w+);$/);
    const inc=header.match(/(\w+) includes (\w+);$/);
    if(m){ mode=m[1]; obj=m[2]; direct.add(obj); header=''; }
    else if(alias){ aliases.push(alias[1]); direct.add(alias[1]); header=''; }
    else if(inc){ includes.push([inc[1],inc[2]]); header=''; }
    continue;
  }
  if(line==='};'){ obj='';mode='';stmt='';continue; }
  if(mode==='enum'){
    const val=line.match(/"([^"]+)"/);
    if(val){ direct.add(obj+'.'+val[1]);enumSizes[obj]=(enumSizes[obj]||0)+1; }
    continue;
  }
  stmt+=' '+line;
  if(!stmt.endsWith(';'))continue;
  let key;
  if(stmt.includes('setlike')){stmt='';continue;}
  if(mode==='dictionary'||mode==='namespace')key=stmt.split('=')[0].replace(';','').trim().split(' ').at(-1);
  else if(stmt.includes(' attribute '))key=stmt.slice(0,-1).split(' ').at(-1);
  else {
    key=stmt.slice(0,stmt.indexOf('(')).trim().split(' ').at(-1)+'()';
    const mName=obj+'.'+key;
    methods.set(mName,(methods.get(mName)||0)+1);
  }
  direct.add(obj+'.'+key);
  stmt='';
}
for(const k of direct) if(!names.has(k)) issues.push('Missing IDL symbol '+k);
for(const [host,mixin] of includes)for(const k of direct){
  if(!k.startsWith(mixin+'.')) continue;
  const inherited=host+k.slice(mixin.length);
  if(!names.has(inherited))issues.push('Missing mixin '+inherited);
}
for(const [name,n] of methods) if(n>1&&!names.get(name)?.description.includes(' 或 ')) issues.push('Missing overload '+name);
const count=prefix=>[...names.keys()].filter(n=>n.startsWith(prefix+'.')).length;
if(count('GPUFeatureName')!==25||count('GPUSupportedLimits')!==36||!aliases.length)issues.push('Baseline count mismatch');
console.log(JSON.stringify({total:data.length,idl:direct.size,types:[...direct].filter(n=>!n.includes('.')).length,methods:methods.size,aliases:aliases.length,enums:Object.keys(enumSizes).length,enumValues:Object.values(enumSizes).reduce((a,b)=>a+b,0),features:count('GPUFeatureName'),limits:count('GPUSupportedLimits'),textures:count('GPUTextureFormat'),vertices:count('GPUVertexFormat'),issues:issues.length},null,2));
if(issues.length){console.error(issues.slice(0,100).join('\n'));process.exitCode=1;}
