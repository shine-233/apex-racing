const fs=require('node:fs')
const path=require('node:path')
const {gzipSync,gunzipSync}=require('node:zlib')

async function unpackGame(loader){
  const label=document.querySelector('#loading span')
  try{
    label.textContent='正在解压游戏…'
    const payload=document.getElementById('game-gzip')
    const binary=atob(payload.textContent)
    payload.remove()
    const bytes=new Uint8Array(binary.length)
    for(let index=0;index<binary.length;index++)bytes[index]=binary.charCodeAt(index)
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
    const game=document.createElement('script')
    game.textContent=await new Response(stream).text()
    label.textContent='正在装载车库…'
    loader.replaceWith(game)
    game.remove()
  }catch(error){
    label.textContent='游戏解压失败，请使用新版 Edge 或 Chrome，或打开标准版 APEX.html。'
    console.error(error)
  }
}

const input=process.argv[2]||'dist/APEX.html'
const target=path.join(path.dirname(input),'APEX-compact.html')
const html=fs.readFileSync(input,'utf8')
const start=html.indexOf('<script>'),end=html.indexOf('</script>',start)
if(start<0||end<=start+8||html.includes('id="game-gzip"')||html.indexOf('<script>',end)!==-1)throw Error('Expected a standard APEX build')
const script=html.slice(start+8,end)
const payload=gzipSync(script,{level:9}).toString('base64')
if(gunzipSync(Buffer.from(payload,'base64')).toString('utf8')!==script)throw Error('Compression mismatch')
const compact=html.slice(0,start)+`<script type="application/octet-stream" id="game-gzip">${payload}</script><script>(${unpackGame})(document.currentScript)`+html.slice(end)
fs.writeFileSync(target,compact)
console.log(target,Buffer.byteLength(compact),'bytes, saved',((1-Buffer.byteLength(compact)/Buffer.byteLength(html))*100).toFixed(1)+'%')
