import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Matrix4} from 'three'
import {driveHierarchy} from '../ray-drive-bvh.js'
import {driveRoadPatch} from '../ray-drive-road.js'

function patch(id,progress,adjust=()=>({}),lap=0){
  const count=1200,step=3,length=count*step,transfers=[]
  const path={step,count,track:{id,width:5,length,oval:id==='US7'},get(i){
    const index=(i%count+count)%count
    return {x:2000,y:150,z:-index*step,rx:1,rz:0,yaw:0,width:5,bank:0,curve:0,...adjust(index)}
  }}
  const sim={path,progress:progress+length*lap,settings:{quality:2}}
  const parts=driveRoadPatch(sim,new Matrix4().makeTranslation(-2000,-150,progress),transfers)
  assert.equal(parts.length+parts.filter(part=>part.indices).length,transfers.length)
  const tree=driveHierarchy(structuredClone(parts,{transfer:transfers}))
  assert.ok(parts.every(part=>!part.vertices.byteLength&&!part.indices?.byteLength))
  return (x,y,z,dx,dy,dz,limit=12)=>{
    const hit={}
    return tree.trace(x,y,z,dx,dy,dz,limit,hit)?hit.t:Infinity
  }
}

test('Road bounce traces the same diagonal as the deck at a change of bank',()=>{
  const cast=patch('IT',300,i=>({bank:i>100?.1:0,wallInsetLeft:1.2,railInsetRight:.8}))
  // Halfway along, the diagonal connects +5 m at the flat station with
  // -5 m at the banked station, putting the middle of the road at +.25 m.
  assert.ok(Math.abs(cast(0,2,-1.5,0,-1,0)-1.75)<1e-5)
  assert.ok(Math.abs(cast(0,.5,1,-1,0,0)-9.32)<1e-5)
  assert.ok(Math.abs(cast(0,.5,1,1,0,0)-9.72)<1e-5)
})

test('Kerb peak, undulation and side mask follow the racing surface',()=>{
  const cast=patch('IT',300,()=>({kerbMask:2}))
  assert.ok(Math.abs(cast(5.81,1,-.75,0,-1,0)-.914)<1e-5)
  assert.ok(Math.abs(cast(5.81,1,-2.25,0,-1,0)-.93)<1e-5)
  assert.ok(cast(-5.81,1,-.75,0,-1,0)>1)
})

test('Speedway walls have asymmetric heights and sit inside the shoulder',()=>{
  const cast=patch('US7',300)
  assert.equal(cast(0,1,1,-1,0,0),Infinity)
  assert.ok(Math.abs(cast(0,1,1,1,0,0)-10.445)<1e-5)
})

test('Monte Carlo gallery has distinct ceiling, openings, pillars and portals on every lap',()=>{
  for(const lap of [0,2]){
    const cast=patch('MC',1575,undefined,lap)
    assert.equal(cast(0,1,2,0,1,0),Infinity)
    assert.ok(Math.abs(cast(0,1,-3,0,1,0)-6.41)<1e-5)
    assert.equal(cast(0,3,-1,-1,0,0),Infinity)
    assert.ok(Math.abs(cast(0,3,-3,-1,0,0)-9.01)<1e-5)
    assert.ok(Math.abs(cast(0,3,-1,1,0,0)-9.045)<1e-5)
    const exit=patch('MC',1815,undefined,lap)
    assert.ok(Math.abs(exit(0,1,3,0,1,0)-6.41)<1e-5)
    assert.equal(exit(0,1,-2,0,1,0),Infinity)
  }
})

test('Monza bridge shares its soffit and edges with the weather deck on adjacent laps',()=>{
  for(const lap of [-1,0,2]){
    const cast=patch('IT',1611,undefined,lap)
    assert.ok(Math.abs(cast(0,1,0,0,1,0)-5.175)<1e-5)
    assert.ok(Math.abs(cast(0,1,1.53,0,1,0)-5.175)<1e-5)
    assert.ok(Math.abs(cast(0,1,1.6,0,1,0)-7.93)<1e-5)
    assert.equal(cast(0,1,1.76,0,1,0),Infinity)
    assert.equal(cast(13.9,1,0,0,1,0),Infinity)
  }
})

test('French arch has a curved underside and stepped lip on both faces',()=>{
  const cast=patch('FR',759)
  const radius=5+5.52+2.9
  for(const side of [-1,1]){
    assert.ok(Math.abs(cast(0,1,side*2.7,0,1,0)-(radius-1.56-4.5))<1e-5)
    assert.ok(Math.abs(cast(0,1,side*3.2,0,1,0)-(radius-.94-4.5))<1e-5)
    assert.equal(cast(0,1,side*3.22,0,1,0),Infinity)
    assert.ok(cast(side*5,1,0,0,1,0)<cast(0,1,0,0,1,0))
  }
})

test('Monte Carlo entrance beam is lower than the ceiling and both wall conduits intercept lateral rays',()=>{
  const cast=patch('MC',1575)
  assert.ok(Math.abs(cast(0,1,.4,0,1,0)-5.845)<1e-5)
  assert.equal(cast(0,1,.75,0,1,0),Infinity)
  for(const side of [-1,1])assert.ok(Math.abs(cast(0,2.15,-1,side,0,0)-8.815)<1e-5)
})

test('Montreal concrete bridge has discrete low girders and clear gaps',()=>{
  const cast=patch('CA',1740)
  assert.ok(Math.abs(cast(0,1,0,0,1,0)-5.305)<1e-5)
  assert.ok(Math.abs(cast(0,1,.8,0,1,0)-6.08)<1e-5)
  assert.ok(Math.abs(cast(0,1,-1.71,0,1,0)-5.305)<1e-5)
  assert.equal(cast(0,1,7.46,0,1,0),Infinity)
})

test('Monza banked bridge rotates decks and ribs together',()=>{
  const cast=patch('IT',3027)
  const up=d=>cast(-Math.sin(.19)*d,1,-Math.cos(.19)*d,0,1,0)
  assert.ok(Math.abs(up(0)-5.135)<1e-5)
  assert.ok(Math.abs(up(1.66)-5.135)<1e-5)
  assert.ok(Math.abs(up(.8)-(5.715+.8*Math.tan(.046)))<1e-5)
  assert.ok(Math.abs(up(-.8)-(5.715-.8*Math.tan(.046)))<1e-5)
  assert.equal(up(7.4),Infinity)
})

test('French arch reuses connectivity without transferring its source buffer',()=>{
  const path={step:3,count:1200,track:{id:'FR',width:5,length:3600},
    get:i=>({x:0,y:0,z:-3*i,rx:1,rz:0,yaw:0,width:5,bank:0,curve:0})}
  function sample(progress){
    const transfer=[]
    const parts=driveRoadPatch({path,progress,settings:{quality:2}},new Matrix4().makeTranslation(0,0,progress),transfer)
    assert.deepEqual(parts[0].tint,[.104,.108,.112])
    assert.deepEqual(parts[1].tint,[.12,.126,.129])
    return structuredClone(parts,{transfer}).find(part=>part.indices)
  }
  const first=sample(759),second=sample(760)
  assert.ok(first.indices.length>first.vertices.length/3)
  assert.deepEqual(first.indices,second.indices)
  assert.ok(Math.abs(second.vertices[2]-first.vertices[2]-1)<1e-5)
  assert.equal(driveHierarchy([second]).count,second.indices.length/3)
})

test('Singapore elevated carriageways preserve the opening on the lower circuit',()=>{
  const path={step:3,count:1200,track:{id:'SG',width:5,length:3600,landmarks:[{entry:968}]},
    get:i=>({x:0,y:0,z:-3*i,rx:1,rz:0,yaw:0,width:5,bank:0,curve:0})}
  const parts=driveRoadPatch({path,progress:900,settings:{quality:2}},new Matrix4().makeTranslation(0,0,900))
  const tree=driveHierarchy(parts)
  const up=d=>tree.trace(Math.sin(.159)*d,1,-Math.cos(.159)*d,0,1,0,24,{})
  assert.equal(up(0),false)
  assert.equal(up(.6),false)
  assert.equal(up(.61),true)
  assert.equal(up(-.61),true)
  assert.equal(up(17.32),false)
})

test('Speedway wall copings slope toward the rear face and cast shadows from both sides',()=>{
  for(const id of ['US7','US8']){
    const cast=patch(id,300)
    for(const side of [-1,1]){
      const rise=side<0?.921:1.244
      assert.ok(Math.abs(cast(side*(10.445+.495*.5),2,1,0,-1,0)-(2-rise+.0125))<1e-5)
      assert.ok(Math.abs(cast(side*11.5,.5,1,-side,0,0)-.56)<1e-5)
      assert.equal(cast(side*11.5,2,1,0,-1,0),Infinity)
    }
  }
})

test('Laguna yellow lip has a bevel and linear entry ramp on the selected side',()=>{
  for(const side of [-1,1]){
    const cast=patch('US9',900,i=>({kerbMask:side<0?1:2,lip:i>300?side*.098:0}))
    assert.ok(Math.abs(cast(side*6.25,1,-4.5,0,-1,0)-.908)<1e-5)
    assert.ok(Math.abs(cast(side*6.1225,1,-4.5,0,-1,0)-.957)<1e-5)
    assert.ok(Math.abs(cast(side*6.25,1,-1.5,0,-1,0)-.957)<1e-5)
    assert.ok(Math.abs(cast(-side*6.25,1,-4.5,0,-1,0)-1.006)<1e-5)
  }
})

test('Folded steel and concrete barriers have distinct profiles',()=>{
  const steel=patch('JP',600),glen=patch('US5',600),concrete=patch('CA',600)
  for(const side of [-1,1]){
    assert.ok(Math.abs(steel(0,.148,1,side,0,0)-10.405)<1e-5)
    assert.ok(Math.abs(steel(0,.442,1,side,0,0)-10.52)<1e-5)
    assert.ok(Math.abs(glen(0,.442,1,side,0,0)-10.405)<1e-5)
    assert.ok(Math.abs(concrete(0,.148,1,side,0,0)-10.52)<1e-5)
    assert.ok(Math.abs(concrete(side*10.69,2,1,0,-1,0)-.985)<1e-5)
    assert.ok(Math.abs(concrete(side*11.5,.5,1,-side,0,0)-.64)<1e-5)
  }
})

test('Padded barrier retains clearance even at fold height',()=>{
  const cast=patch('IT',600,()=>({wallInsetLeft:1.2}))
  assert.ok(Math.abs(cast(0,.148,1,-1,0,0)-9.32)<1e-5)
})

test('Watkins Glen gravel trap follows the measured widths at both ends of a segment',()=>{
  const cast=patch('US5',600,i=>({apronMask:2,gravelSide:1,gravelEdge:2.2,gravelOuter:4+(i-200)*.1,gravelHeight:.066}))
  assert.ok(Math.abs(cast(7.2,1,0,0,-1,0)-.994)<1e-5)
  assert.ok(Math.abs(cast(9,1,0,0,-1,0)-.934)<1e-5)
  assert.ok(Math.abs(cast(9.1,1,-3,0,-1,0)-.934)<1e-5)
  assert.ok(Math.abs(cast(8.1,1,0,0,-1,0)-.964)<1e-5)
})

test('Watkins Glen access lane and both verges are distinct diffuse receivers',()=>{
  const path={step:3,count:1200,track:{id:'US5',width:5,length:3600},
    get:i=>({x:0,y:0,z:-3*i,rx:1,rz:0,yaw:0,width:5,bank:0,curve:0,apronMask:1,grassEdge:2,accessEdge:2.7,accessOuter:4.4})}
  const parts=driveRoadPatch({path,progress:600,settings:{quality:2}},new Matrix4().makeTranslation(0,0,600))
  const tree=driveHierarchy(parts)
  function material(x){
    const hit={}
    assert.ok(tree.trace(-x,1,0,0,-1,0,2,hit))
    return parts[hit.material].tint
  }
  assert.deepEqual(material(6.8),parts[1].tint)
  assert.deepEqual(material(8.3),parts[1].tint)
  assert.notDeepEqual(material(7.4),parts[1].tint)
  assert.deepEqual(material(7.4),material(9.9))
})

test('Daytona double yellow and short oval white markings preserve their gaps',()=>{
  const daytona=patch('US7',600),short=patch('US8',600)
  for(const x of [-4.75,-5.05,4.93])assert.ok(Math.abs(daytona(x,1,1,0,-1,0)-.986)<1e-5)
  assert.ok(Math.abs(daytona(-4.9,1,1,0,-1,0)-1)<1e-5)
  assert.ok(Math.abs(short(-4.9,1,1,0,-1,0)-.986)<1e-5)
  assert.ok(Math.abs(short(-4.75,1,1,0,-1,0)-1)<1e-5)
})

test('Road boundary scales with lane width while a flat painted shoulder keeps its width',()=>{
  const cast=patch('US9',900,()=>({width:6,kerbMask:8}))
  assert.ok(Math.abs(cast(5.75,1,1,0,-1,0)-.988)<1e-5)
  assert.ok(Math.abs(cast(5.71,1,1,0,-1,0)-1)<1e-5)
  assert.ok(Math.abs(cast(7.04,1,1,0,-1,0)-.997)<1e-5)
  assert.ok(Math.abs(cast(7.06,1,1,0,-1,0)-1.006)<1e-5)
  assert.ok(Math.abs(cast(-6.5,1,1,0,-1,0)-1.006)<1e-5)
})

test('Laguna wall bevels meet both faces and the fence ropes remain separate',()=>{
  const cast=patch('US9',900)
  for(const side of [-1,1]){
    const top=d=>2-cast(side*(10.52+d),2,1,0,-1,0)
    assert.ok(Math.abs(top(.0105)-1.01)<1e-5)
    assert.ok(Math.abs(top(.1695)-1.015)<1e-5)
    assert.ok(Math.abs(top(.329)-1)<1e-5)
    assert.ok(Math.abs(cast(0,3.735,1,side,0,0)-10.52)<1e-5)
    assert.ok(Math.abs(cast(0,4.515,1,side,0,0)-10.11)<1e-5)
    assert.equal(cast(0,4.2,1,side,0,0),Infinity)
  }
})

test('Laguna high and low detail share cable levels and follow the corner bank',()=>{
  const path={step:3,count:1200,track:{id:'US9',width:5,length:3600},get:i=>({x:0,y:0,z:-3*i,rx:1,rz:0,yaw:0,width:5,bank:.07,curve:0})}
  for(const quality of [.5,2]){
    const parts=driveRoadPatch({path,progress:900,settings:{quality}},new Matrix4().makeTranslation(0,0,900))
    const tree=driveHierarchy(parts)
    for(const side of [-1,1]){
      const hit={}
      assert.ok(tree.trace(0,4.515-.07*10.11*side,1,side,0,0,12,hit))
      assert.ok(Math.abs(hit.t-10.11)<1e-5)
    }
  }
})
