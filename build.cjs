const fs=require('node:fs')
const path=require('node:path')
const esbuild=require('esbuild')
const root=__dirname
const resolve=file=>path.resolve(root,file)
const read=file=>{
  const contents=fs.readFileSync(resolve(file),'utf8')
  if(!contents.trim()||contents.includes('\0'))throw Error(`Empty or corrupted source: ${file}`)
  return contents
}
const inject=(html,placeholder,value)=>{
  const index=html.indexOf(placeholder)
  if(index<0||html.indexOf(placeholder,index+placeholder.length)>=0)throw Error(`Expected exactly one ${placeholder} placeholder in index.html`)
  return html.slice(0,index)+value+html.slice(index+placeholder.length)
}
for(const name of fs.readdirSync(root))if(/\.(?:[cm]?js|json)$/.test(name))read(name)
const out=process.argv[2]?path.resolve(process.cwd(),process.argv[2]):resolve('../outputs')
fs.mkdirSync(out,{recursive:true})
const style=read('design.css')
const script=esbuild.buildSync({absWorkingDir:root,entryPoints:[resolve('main.js')],bundle:true,minify:true,legalComments:'none',write:false,target:'es2022'}).outputFiles[0].text
const licenses=['CREDITS.md',...fs.readdirSync(root).filter(name=>name.endsWith('-notes.md')).sort(),'circuits.LICENSE',path.join(path.dirname(require.resolve('three')),'..','LICENSE')].map(read).join('\n\n')
const html=inject(inject(read('index.html'),'STYLES',style),'SCRIPT',script.replace(/<\/script/gi,'<\\/script')).replace('</body>',()=>'<template id="licenses">'+licenses.replaceAll('&','&amp;').replaceAll('<','&lt;')+'</template></body>')
fs.writeFileSync(path.join(out,'APEX.html'),html)
console.log('Built APEX.html',(Buffer.byteLength(html)/1048576).toFixed(2),'MiB')
