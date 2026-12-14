'use strict'

const fs=require('node:fs')
const {createHash}=require('node:crypto')
const {parseArgs}=require('node:util')

const exit={success:0,artifact:1,input:2}
const help=`APEX 交付文件核对 · 只读 · Node.js 内置模块

从项目 work 目录运行，两个文件都要指定。示例：
  node verify-delivery.cjs --receipt --html ../outputs/APEX.html --zip ../outputs/APEX-source.zip > receipt.json
  node verify-delivery.cjs --report receipt.json --html "D:/交付目录/APEX.html" --zip "D:/交付目录/APEX-source.zip"

--receipt       将两个文件的字节数、SHA-256 和配对标识 pairId 输出为 JSON。
--report FILE   按可信凭据复核文件。可将 FILE 换成 - 从标准输入读取。
--html FILE     游戏 HTML 文件。相对路径从当前命令行目录解释。
--zip FILE      源码压缩包。复制或改名不会改变指纹，重新压缩会。
-h, --help      显示此帮助。

凭据使用 UTF-8，可带 BOM。也支持带 BOM 的 UTF-16LE。请保留独立可信副本。
复核只比较原始字节，不构建、不解压，也不证明作者身份或游戏可用性。
不要将输出重定向到输入文件。生成或复核后可用 PowerShell 的 $LASTEXITCODE 判断：
  ${exit.success}  成功生成凭据、两份文件均匹配，或显示帮助。
  ${exit.artifact}  文件不匹配、为空、不可读、读取时发生变化，或两个输入内容相同。
  ${exit.input}  参数冲突或缺少参数，凭据不可读、格式错误或配对标识不一致。
失败时请查看 JSON 中的 issues。只有退出码为 0 的凭据可以用于后续复核。`

function unchanged(first,last){
  return ['dev','ino','mtimeNs','ctimeNs','size'].every(field=>first[field]===last[field])
}

function fingerprint(filename){
  const handle=fs.openSync(filename,'r')
  try{
    const original=fs.fstatSync(handle,{bigint:true})
    if(!original.isFile())throw new Error('expected-file')
    if(!original.size)throw new Error('empty-file')
    const digest=createHash('sha256'),block=Buffer.allocUnsafe(128*1024)
    let bytes=0
    for(;;){
      const length=fs.readSync(handle,block,0,block.length,null)
      if(!length)break
      digest.update(block.subarray(0,length))
      bytes+=length
    }
    const final=fs.statSync(filename,{bigint:true})
    if(BigInt(bytes)!==original.size||!unchanged(original,final))throw new Error('changed-while-reading')
    return {bytes,sha256:digest.digest('hex')}
  }finally{
    fs.closeSync(handle)
  }
}

function pairId({html,zip}){
  const rows=`APEX.html\t${html.bytes}\t${html.sha256}\nAPEX-source.zip\t${zip.bytes}\t${zip.sha256}\n`
  return createHash('sha256').update(rows).digest('hex')
}

function same(first,second){
  return first.bytes===second.bytes&&first.sha256===second.sha256
}

function validate(report){
  if(report?.schema!==1||report.ok!==true||!Array.isArray(report.issues)||report.issues.length)throw new Error('Expected a successful schema 1 receipt')
  for(const name of ['html','zip']){
    const entry=report.artifacts?.[name]
    if(!Number.isSafeInteger(entry?.bytes)||entry.bytes<=0||typeof entry.sha256!=='string'||!/^[a-f0-9]{64}$/.test(entry.sha256))throw new Error(`Invalid fingerprint for ${name}`)
  }
  if(same(report.artifacts.html,report.artifacts.zip))throw new Error('Receipt contains two identical file fingerprints')
  if(report.artifacts.rebuilt!==undefined&&(!report.artifacts.rebuilt||!same(report.artifacts.html,report.artifacts.rebuilt)))throw new Error('HTML differs from the reported rebuild')
  if(report.pairId!==pairId(report.artifacts))throw new Error('Receipt pair ID mismatch')
  return report
}

function delivery(files,expected,measure=fingerprint,stat=filename=>fs.statSync(filename,{bigint:true})){
  if(expected!==undefined)validate(expected)
  const result={schema:1,ok:false,issues:[],artifacts:{}}
  const initial=new Map()
  for(const name of ['html','zip']){
    try{
      initial.set(name,stat(files[name]))
    }catch(error){
      result.issues.push({code:'artifact-read',name,reason:error.code??error.message})
    }
  }
  for(const name of initial.keys()){
    try{
      const actual=measure(files[name])
      result.artifacts[name]=actual
      if(!expected)continue
      const wanted=expected.artifacts[name]
      if(!same(actual,wanted)){
        const reason=actual.bytes===wanted.bytes?'content-changed':actual.bytes<wanted.bytes?'shorter':'longer'
        result.issues.push({code:'artifact-mismatch',name,reason,expected:{bytes:wanted.bytes,sha256:wanted.sha256}})
      }
    }catch(error){
      result.issues.push({code:'artifact-read',name,reason:error.code??error.message})
    }
  }
  for(const [name,state] of initial){
    if(!result.artifacts[name])continue
    try{
      if(!unchanged(state,stat(files[name])))throw new Error('changed-during-pair')
    }catch(error){
      result.issues.push({code:'artifact-changed',name,reason:error.code??error.message})
      delete result.artifacts[name]
    }
  }
  if(result.artifacts.html&&result.artifacts.zip){
    if(same(result.artifacts.html,result.artifacts.zip))result.issues.push({code:'identical-inputs'})
    result.pairId=pairId(result.artifacts)
  }
  if(expected)result.expectedPairId=expected.pairId
  result.ok=result.issues.length===0
  return result
}

function main(args){
  const {values}=parseArgs({args,options:{
    html:{type:'string'},zip:{type:'string'},receipt:{type:'boolean'},report:{type:'string'},help:{type:'boolean',short:'h'}
  }})
  if(values.help)return help
  if(!values.html||!values.zip||Boolean(values.receipt)===(values.report!==undefined)||values.report==='')throw new Error('请提供 --html 和 --zip，并且仅选择 --receipt 或 --report FILE。示例见 --help。')
  let report
  if(values.report){
    const data=fs.readFileSync(values.report==='-'?0:values.report)
    const encoding=data[0]===255&&data[1]===254?'utf16le':'utf8'
    report=JSON.parse(data.toString(encoding).replace(/^\uFEFF/,''))
  }
  return delivery(values,report)
}

if(require.main===module){
  try{
    const result=main(process.argv.slice(2))
    if(typeof result==='string')console.log(result)
    else{
      console.log(JSON.stringify(result,null,2))
      process.exitCode=result.ok?exit.success:exit.artifact
    }
  }catch(error){
    console.log(JSON.stringify({schema:1,ok:false,issues:[{code:'invalid-input',message:error.message,hint:'node verify-delivery.cjs --help'}]}))
    process.exitCode=exit.input
  }
}

module.exports={delivery,fingerprint,main,pairId,validate}
