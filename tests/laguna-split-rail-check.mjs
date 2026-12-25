import test from 'node:test'
import assert from 'node:assert/strict'
import {splitRail} from '../laguna-split-rail.js'
for(const side of [-1,1])for(const detail of [false,true]){
  test('Laguna split rails follow hillside bank '+side+' detail '+detail,()=>{
    const faces=[],beams=[],ground=(x,z)=>.19*x-.31*z
    const stations=[[0,0],[.23,-2.5],[1.01,-4.87],[2.4,-6.91]].map(([x,z])=>[x,ground(x,z),z])
    splitRail({detail,face:p=>faces.push(p),beam:(...args)=>beams.push(args)},stations,side,ground)
    const stride=detail?9:5
    assert.equal(faces.length,stride*stations.length)
    for(let i=0;i<stations.length;i++){
      const [a,b,c]=faces[(i+1)*stride-1]
      assert.ok((b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2])>0)
      const foot=faces[i*stride][0]
      assert.ok(foot[1]<ground(foot[0],foot[2]))
    }
    const rails=beams.filter(beam=>beam[2]===.113)
    assert.equal(rails.length,6)
    for(let i=0;i<3;i++)for(const level of [0,1]){
      const [from,to]=rails[i*2+level],h=level?1.04:.43
      assert.ok(Math.abs(from[1]-stations[i][1]-h)<1e-8)
      assert.ok(Math.abs(to[1]-stations[i+1][1]-h)<1e-8)
    }
    assert.equal(beams.filter(beam=>beam[4]).length,detail?12:0)
  })
}
