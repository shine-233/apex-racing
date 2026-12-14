const fs=require('node:fs')
const path=require('node:path')
const esbuild=require('esbuild')
const read=file=>{
  const contents=fs.readFileSync(file,'utf8')
  if(!contents.trim()||contents.includes('\0'))throw Error(`Empty or corrupted source: ${file}`)
  return contents
}
for(const name of fs.readdirSync('.'))if(/\.(?:[cm]?js|json)$/.test(name))read(name)
const out=process.argv[2]||'../outputs'
fs.mkdirSync(out,{recursive:true})
const style=read('design.css')
const script=esbuild.buildSync({entryPoints:['main.js'],bundle:true,minify:true,legalComments:'none',write:false,target:'es2022'}).outputFiles[0].text
const licenses=['CREDITS.md',...fs.readdirSync('.').filter(name=>name.endsWith('-notes.md')).sort(),'circuits.LICENSE',path.join(path.dirname(require.resolve('three')),'..','LICENSE')].map(read).join('\n\n')
const html=read('index.html').replace('STYLES',()=>style).replace('SCRIPT',()=>script.replace(/<\/script/gi,'<\\/script')).replace('</body>',()=>'<template id="licenses">'+licenses.replaceAll('&','&amp;').replaceAll('<','&lt;')+'</template></body>')
fs.writeFileSync(path.join(out,'APEX.html'),html)
console.log('Built APEX.html',(Buffer.byteLength(html)/1048576).toFixed(2),'MiB')
