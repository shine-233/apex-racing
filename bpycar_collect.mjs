/** Authoring-only. Build from local sources and collect one isolated page per vehicle. */
import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import {readFile, mkdir, writeFile, open, rename, unlink} from 'node:fs/promises'
import {resolve, join, dirname, basename} from 'node:path'
import {fileURLToPath} from 'node:url'

const root=dirname(fileURLToPath(import.meta.url))

async function writeAssembly(page,path,id){
  const data=await page.evaluate(n=>globalThis.produceAssembly(n),id)
  await mkdir(path,{recursive:true})
  // Leave the old binary usable if a builder hook or the browser fails.
  const binary=join(path,'geometry.bin'),pending=binary+'.'+process.pid+'.tmp'
  const handle=await open(pending,'wx')
  try{
    try{
      for(let i=0;i<data.blocks;i++){
        const encoded=await page.evaluate(k=>globalThis.pullAssembly(k),i)
        await handle.writeFile(Buffer.from(encoded,'base64'))
      }
    }finally{await handle.close()}
    for(let i=0;i<data.images;i++){
      const png=await page.evaluate(k=>globalThis.pullImage(k),i)
      await writeFile(join(path,'canvas-'+i+'.png'),Buffer.from(png,'base64'))
    }
    await rename(pending,binary)
  }catch(error){
    await unlink(pending).catch(()=>{})
    throw error
  }
  await writeFile(join(path,'assembly.json'),JSON.stringify(data))
  console.log('Authored original surfaces / '+data.name)
}

export async function collectAssemblies(entry,hooks,ids,folder){
  const target=resolve(folder)
  // Instrument only the in-memory copies of explicitly named game builders.
  const filter=new RegExp('(?:'+Object.keys(hooks).map(name=>name.replaceAll('.','[.]')).join('|')+')$')
  const compiled=await build({entryPoints:[join(root,entry)],bundle:true,
    format:'iife',write:false,target:'es2022',platform:'browser',plugins:[{
      name:'apex-original-parts',setup(builder){
        builder.onLoad({filter},async args=>{
          const name=basename(args.path),swaps=hooks[name]
          if(!swaps)return
          let contents=(await readFile(args.path,'utf8')).replaceAll('\r\n','\n')
          for(const [source,replacement] of swaps){
            if(!contents.includes(source))throw Error('Builder changed in '+name+' near '+source.slice(0,64))
            contents=contents.replaceAll(source,replacement)
          }
          return {contents,loader:'js'}
        })
      }
    }]})
  const browser=await chromium.launch({channel:process.env.APEX_BROWSER||'msedge',headless:true})
  try{
    const script=compiled.outputFiles[0].text
    for(const id of new Set(ids)){
      const page=await browser.newPage()
      try{
        await page.addScriptTag({content:script})
        await writeAssembly(page,join(target,String(id)),id)
      }finally{await page.close()}
    }
  }finally{await browser.close()}
}
