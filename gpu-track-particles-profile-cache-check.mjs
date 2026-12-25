import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {test} from 'node:test'

test('spray profile texture is shared by particle variants for one renderer',async()=>{
  const source=await readFile(new URL('./gpu-track-particles.ts',import.meta.url),'utf8')
  const build=source.match(/async function build\([\s\S]*?\ntype Variant=/)?.[0]
  const attach=source.match(/function attach\([\s\S]*?\n\/\*\* Install after native geometry/)?.[0]
  assert.ok(build,'missing particle variant builder')
  assert.ok(attach,'missing particle renderer owner')
  assert.match(build,/kind==='spray'\?await getProfiles\(\):undefined/,'spray variants should receive the cached texture')
  assert.doesNotMatch(build,/createDropletProfiles\(/,'variants should not generate or upload their own profile texture')
  assert.match(attach,/profilePromise\?\?=checked\(device,\(\)=>createDropletProfiles\(device\)\)/,'renderer should create the profiles once')
  assert.match(attach,/profilePromise\.then\(profiles=>profiles\.texture\.destroy\(\)\)/,'renderer disposal should release the shared texture')
  assert.match(source,/catch\(error\)\{texture\.destroy\(\);throw error\}/,'failed profile creation should release its texture')
})
