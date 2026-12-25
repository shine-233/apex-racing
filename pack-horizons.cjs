// The 16-bit radius, grade and RGB565 channels of each horizon are smooth
// within a sector strip. Delta-code each plane, retaining the exact bit pattern.
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
function encode(bytes){
  let text='',zeros=0
  function write(value){
    while(value>=32){text+=alphabet[32+(value&31)];value>>>=5}
    text+=alphabet[value]
  }
  function flush(){
    // A non-canonical encoding of zero introduces a run of repeated words.
    if(zeros>4){text+=alphabet[32]+alphabet[0];write(zeros)}
    else text+=alphabet[0].repeat(zeros)
    zeros=0
  }
  for(let channel=0;channel<6;channel+=2){
    let last=0
    for(let p=channel;p<bytes.length;p+=6){
      const word=bytes.readUInt16LE(p),delta=(word-last)<<16>>16
      last=word
      if(delta===0){zeros++;continue}
      if(zeros)flush()
      write((delta<<1)^(delta>>15))
    }
  }
  flush()
  return text
}

// This one function is shared by the build-time round trip and the browser.
// It runs only when a selected track needs its skyline.
function unpackHorizon(text,size){
  const keys='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
  const bytes=new Uint8Array(size)
  let cursor=0,repeat=0
  function read(){
    let value=0,bits=0,digit
    do{
      digit=keys.indexOf(text[cursor++])
      value|=(digit&31)<<bits
      bits+=5
    }while(digit>=32)
    return value
  }
  for(let channel=0;channel<6;channel+=2){
    let last=0
    for(let p=channel;p<size;p+=6){
      if(!repeat){
        const start=cursor,value=read()
        if(!value&&cursor-start>1)repeat=read()
        last+=(value>>>1)^-(value&1)
      }
      if(repeat)repeat--
      bytes[p]=last
      bytes[p+1]=last>>8
    }
  }
  return bytes
}

// Only visit the generated survey tables. A virtual import shares one decoder
// between them without scanning or rewriting the rest of the game bundle.
module.exports=function horizonTables(read){
  return {name:'apex-horizons',setup(build){
    build.onResolve({filter:/^apex:horizon-codec$/},()=>({path:'horizon-codec',namespace:'apex'}))
    build.onLoad({filter:/^horizon-codec$/,namespace:'apex'},()=>({contents:'export '+unpackHorizon}))
    build.onLoad({filter:/[/\\]landscape-(preview|routes)\.js$/},({path})=>{
      const loaders=new Map()
      const table=read(path).replace(/"([A-Za-z0-9+/]{1024,}={0,2})"/g,(_,text)=>{
        if(loaders.has(text))return loaders.get(text).name
        const bytes=Buffer.from(text,'base64')
        if(bytes.length%36||bytes.toString('base64')!==text)throw Error('Invalid horizon sector data in '+path)
        const packed=encode(bytes)
        if(!bytes.equals(unpackHorizon(packed,bytes.length)))throw Error('Lossy horizon encoding in '+path)
        // Grid construction only reads this array, so a race restart or a
        // quality change can reuse it without another pass over the survey.
        const name='survey'+loaders.size,cache='bytes'+loaders.size
        loaders.set(text,{name,source:'let '+cache+';const '+name+'=()=>'+cache+'??=unpackHorizon("'+packed+'",'+bytes.length+')'})
        return name
      })
      if(!loaders.size)throw Error('Missing survey data in '+path)
      const definitions=Array.from(loaders.values(),entry=>entry.source).join('\n')
      return {contents:'import {unpackHorizon} from "apex:horizon-codec"\n'+definitions+'\n'+table}
    })
  }}
}
