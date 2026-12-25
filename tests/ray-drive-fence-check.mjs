import {test} from 'node:test'
import assert from 'node:assert/strict'
import {driveHierarchy} from '../ray-drive-bvh.js'
import {indexFencePanels,traceFence} from '../ray-drive-fence.js'

function fixture(id,station,{lap=0,bank=0,detailed=true,panel,adjust=()=>({})}={}){
  const count=1800,step=3,length=count*step,track={id,width:5,length}
  const get=i=>({x:0,y:0,z:-i*step,width:5,rx:1,rz:0,bank,...adjust(i)})
  const path={track,count,step,get},parts=[],transfers=[]
  if(panel)indexFencePanels(path,{'-1':panel(-1),'1':panel(1)})
  traceFence(path,station/step+lap*count,6,detailed,(x,y,z)=>[x,y,z+station],parts,transfers)
  assert.equal(parts.length*2,transfers.length)
  const tree=driveHierarchy(structuredClone(parts,{transfer:transfers}))
  return (side,y,z=1)=>{
    const hit={}
    return tree.trace(0,y,z,side,0,0,20,hit)?hit.t:Infinity
  }
}
function close(a,b){assert.ok(Math.abs(a-b)<1e-4,a+' differs from '+b)}

test('Speedway retains four outer cables and one inward return on either quality setting',()=>{
  for(const id of ['US7','US8'])for(const detailed of [true,false]){
    const cast=fixture(id,630,{detailed})
    for(const y of [1.663,2.353,3.033,3.733,4.515]){
      close(cast(1,y),y>4?10.11:10.52)
      assert.equal(cast(-1,y),Infinity)
    }
    assert.equal(cast(1,2),Infinity)
    assert.equal(Number.isFinite(cast(1,2,0)),detailed)
  }
})
test('Suzuka removes ropes at different stations on the two approaches',()=>{
  for(const lap of [-2,0,2]){
    const cast=fixture('JP',2502,{lap})
    close(cast(1,3.73,1),10.52)
    assert.equal(cast(1,3.73,-1),Infinity)
    close(cast(-1,3.73,-1),10.52)
    assert.equal(fixture('JP',2580,{lap})(-1,2,0),Infinity)
  }
})
test('Watkins Glen end supports and curved crowns stop at the start of the opening',()=>{
  const cast=fixture('US5',294)
  close(cast(1,3.75,1),10.52)
  close(cast(1,4.52,1),10.11)
  assert.equal(cast(1,4.52,-1),Infinity)
  assert.equal(cast(1,2,-1),Infinity)
  assert.ok(Number.isFinite(cast(1,2,.09)))
  assert.equal(cast(1,2,.11),Infinity)
  close(cast(-1,4.52,-1),10.11)
})
test('Glen crown follows the local wall heading and uses its base elevation on a bank',()=>{
  const cast=fixture('US5',600,{bank:.1,detailed:false,adjust:()=>({railInsetLeft:1.3})})
  close(cast(-1,4.52+.922),8.81)
  close(cast(1,4.52-1.052),10.11)
})
test('Laguna retains independent post pitch on either side and follows changing track width',()=>{
  const panel=side=>Array.from({length:1801},(_,i)=>({panel:i/(side<0?12:24)}))
  const cast=fixture('US9',720,{panel,adjust:i=>({width:5+.03*(i-240)})})
  close(cast(-1,2,-4.5),10.565)
  assert.equal(cast(1,2,-4.5),Infinity)
  close(cast(1,2,-9),10.61)
  assert.equal(cast(-1,2,-9),Infinity)
  assert.equal(cast(1,2,0),Infinity)
})
