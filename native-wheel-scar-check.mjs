import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {test} from 'node:test'

test('distant tyre flat-scar derivatives are gated by positive scar strength',async()=>{
  const source=await readFile(new URL('./native-wheel.js',import.meta.url),'utf8')
  const shader=source.match(/const farRubber=wgslFn\(`([\s\S]*?)`\)/)?.[1]
  assert.ok(shader,'missing distant tyre material shader')
  const guard=shader.match(/if\(flatScar\.z>0\.\)\{([\s\S]*?)\n  \}/)?.[1]
  assert.ok(guard,'flat-scar work must be guarded by scar strength')
  assert.match(guard,/fwidth\(scarFacing\)/,'scar derivatives should run only for active scars')
  assert.match(guard,/flatMark=flatScar\.z\*tread/,'active scars should preserve their coverage calculation')
  assert.match(shader,/var flatMark=0\.;/,'inactive scars should contribute zero')
  assert.match(shader,/let finish=rough-[^\n]*\+\.14\*flatMark/,'roughness should retain the flat-scar contribution')
})
