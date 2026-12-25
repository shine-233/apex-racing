import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {test} from 'node:test'

test('particle uniforms skip uploads when the complete frame is unchanged',async()=>{
  const source=await readFile(new URL('./gpu-track-particles.ts',import.meta.url),'utf8')
  assert.match(source,/while\(end>0&&words\[end-1\]===prior\[end-1\]\)end--/,'uniform diff should include the stable frame prefix')
  assert.match(source,/if\(end\)\{prior\.set\(words\.subarray\(0,end\)\);device\.queue\.writeBuffer\(data,0,prior,0,end\)\}/,'unchanged frames should avoid queue.writeBuffer')
  assert.doesNotMatch(source,/while\(end>frameWords&&words\[end-1\]===prior\[end-1\]\)end--/,'uniform diff should not force an upload of frameWords')
})
