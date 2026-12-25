// Minimal local APEX server. For public deployment use a static HTTPS host.
const {createServer} = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const {pipeline} = require('node:stream')

function serve(root = __dirname, port) {
  const fallback = port === undefined
  port ??= 18932
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw Error('Invalid APEX port')
  const game = path.join(root, 'APEX.html')
  const manifest = path.join(root, 'hd', 'manifest.json')
  if (!fs.existsSync(game)) throw Error('Missing APEX.html')
  const routes = new Map([['/',game],['/APEX.html',game],['/hd/manifest.json',manifest]])
  for (const decoder of ['basis_transcoder.js','basis_transcoder.wasm','draco_wasm_wrapper.js','draco_decoder.wasm']) {
    routes.set('/hd/'+decoder,path.join(root,'hd',decoder))
  }
  let assetRoutes = new Map(), catalog
  function refreshCatalog() {
    // An incomplete download must not prevent APEX.html from opening.
    let fd,data
    try {
      fd=fs.openSync(manifest,'r')
      const stat=fs.fstatSync(fd)
      if (!stat.isFile() || stat.size>256*1024) return
      data=fs.readFileSync(fd)
      if (catalog?.equals(data)) return data
      const {assets,version} = JSON.parse(data.toString('utf8').replace(/^\uFEFF/, ''))
      if (version!==1 || !assets || typeof assets !== 'object' || Array.isArray(assets)) return data
      const next = new Map()
      for (const entry of Object.values(assets)) {
        for (const file of [entry?.file,entry?.variant?.file,entry?.geometry?.file]) {
          if (typeof file === 'string' && /^[\w-]{1,64}(?:\.[a-f0-9]{16})?\.glb$/.test(file)) {
            next.set('/hd/'+file, path.join(root,'hd',file))
          }
        }
      }
      assetRoutes = next
      catalog=data
    } catch {} finally {if (fd!==undefined) fs.closeSync(fd)}
    return data
  }
  refreshCatalog()
  const server = createServer((req, res)=>{
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Cross-Origin-Resource-Policy','same-origin')
    res.setHeader('Cache-Control','no-store')
    const route = req.url.split('?')[0]
    const file = routes.get(route) ?? assetRoutes.get(route)
    if (req.headers.host !== '127.0.0.1:'+req.socket.localPort || !['GET','HEAD'].includes(req.method) || !file) {
      res.writeHead(404).end()
      return
    }
    if (file === manifest) {
      // Send the same snapshot we used to resolve the model URLs.
      const data=refreshCatalog()
      if (!data) {res.writeHead(404).end();return}
      res.writeHead(200,{'Content-Type':'application/json','Content-Length':data.length,'Cache-Control':'no-cache'})
      res.end(req.method==='HEAD'?undefined:data)
      return
    }
    fs.open(file,'r',(error,fd)=>{
      if (error) {res.writeHead(404).end(); return}
      let stat
      try { stat = fs.fstatSync(fd) } catch {}
      if (!stat?.isFile() || res.destroyed) {
        fs.close(fd,()=>{})
        if (!res.destroyed) res.writeHead(404).end()
        return
      }
      const mime = file === game ? 'text/html; charset=utf-8' :
        file.endsWith('.js') ? 'text/javascript; charset=utf-8' : file.endsWith('.wasm') ? 'application/wasm' : 'model/gltf-binary'
      res.writeHead(200, {'Content-Type':mime, 'Content-Length':stat.size,
        'Cache-Control':/\.[0-9a-f]{16}\.glb$/.test(file) ? 'public, max-age=31536000, immutable' : 'no-cache'})
      if (req.method === 'HEAD') {fs.close(fd,()=>{});res.end()}
      else pipeline(fs.createReadStream(file,{fd}),res,()=>{})
    })
  })
  server.on('listening',()=>console.log('APEX HD  http://127.0.0.1:'+server.address().port+'/   Ctrl+C to exit'))
  server.on('error',error=>{
    if (fallback && error.code==='EADDRINUSE' && port < 18941) {
      server.listen(++port,'127.0.0.1')
      return
    }
    console.error('APEX: '+error.message)
    if (require.main === module) process.exitCode=1
  })
  server.listen(port, '127.0.0.1')
  return server
}
module.exports = {serve}
if (require.main===module) {
  const args=process.argv.slice(2)
  let open=false,port
  for(let i=0;i<args.length;i++){
    const option=args[i].toLowerCase()
    if(option==='--launch')open=true
    else if(option==='-nobrowser')open=false
    else if(option==='-port')port=Number(args[++i])
    else if(/^\d+$/.test(option)&&port===undefined)port=Number(option)
    else throw Error('Unexpected APEX option '+args[i])
  }
  const server=serve(__dirname,port)
  if(process.env.APEX_TEST_LAUNCH==='1'){
    process.stdin.once('end',()=>{server.close();server.closeAllConnections?.()})
    process.stdin.resume()
  }
  if(open&&process.platform==='win32')server.once('listening',()=>{
    const url='http://127.0.0.1:'+server.address().port+'/'
    require('node:child_process').spawn('explorer.exe',[url],{windowsHide:true,stdio:'ignore'})
      .on('error',()=>console.warn('Open '+url+' in a browser'))
  })
}
