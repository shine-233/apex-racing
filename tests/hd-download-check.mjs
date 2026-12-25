import assert from 'node:assert/strict'
import {hdDownloadBuffer} from '../hd-download.js'

const length=48
function fixture(magic=0x46546c67,version=2,bytes=length){
  const data=Uint8Array.from({length},(_,index)=>index+1)
  const header=new DataView(data.buffer)
  header.setUint32(0,magic,true)
  header.setUint32(4,version,true)
  header.setUint32(8,bytes,true)
  return data
}

const valid=fixture()
for(let split=0;split<=length;split++){
  const response=hdDownloadBuffer(length,true)
  assert.equal(response.append(valid.subarray(0,split)),split)
  assert.equal(response.append(valid.subarray(split)),length)
  assert.deepEqual(new Uint8Array(response.finish()),valid)
}

for(const invalid of [fixture(0),fixture(0x46546c67,1),fixture(0x46546c67,2,length+1),new TextEncoder().encode('<html>Not found</html>')]){
  const response=hdDownloadBuffer(length,true)
  response.append(invalid.subarray(0,6))
  assert.throws(()=>response.append(invalid.subarray(6,12)),/Invalid HD GLB header/)
}

for(const truncated of [valid.subarray(0,10),valid.subarray(0,length-1)]){
  const response=hdDownloadBuffer(length,true)
  response.append(truncated)
  assert.throws(()=>response.finish(),/Truncated GLB/)
}
const oversized=hdDownloadBuffer(length,true)
oversized.append(valid)
assert.throws(()=>oversized.append(Uint8Array.of(0)),/Oversized HD response/)

const manifest=hdDownloadBuffer(32,false)
manifest.append(Uint8Array.of(123))
manifest.append(Uint8Array.of(125))
assert.equal(new TextDecoder().decode(manifest.finish()),'{}')
assert.throws(()=>manifest.append(new Uint8Array(31)),/Oversized HD response/)

// Reject mismatches before the first chunk arrives, even on a stalled link.
for(const size of ['0','47','49','48.0','4.8e1','9007199254740992']){
  assert.throws(()=>hdDownloadBuffer(length,true,new Headers({'Content-Length':size})),/response length/)
}
assert.throws(()=>hdDownloadBuffer(32,false,new Headers({'Content-Length':'33'})),/response length/)
for(const headers of [
  {}, {'Content-Length':'0048'}, {'Content-Encoding':'Identity','Content-Length':'48'},
  {'Content-Encoding':'br','Content-Length':'39'}, {'Content-Encoding':'gzip','Content-Length':'64'}
]){
  const response=hdDownloadBuffer(length,true,new Headers(headers))
  response.append(valid)
  assert.deepEqual(new Uint8Array(response.finish()),valid)
}
const encodedManifest=hdDownloadBuffer(32,false,new Headers({'Content-Encoding':'gzip','Content-Length':'16'}))
assert.throws(()=>encodedManifest.append(new Uint8Array(33)),/Oversized HD response/)
