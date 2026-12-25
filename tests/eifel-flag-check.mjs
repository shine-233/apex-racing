import assert from 'node:assert/strict'
import {Scene,Vector3} from 'three'
import {route,tracks} from '../catalog.js'
import {addEifelDetails} from '../eifel-detail.js'
import {flagStations} from '../eifel-flag.js'

for(const segments of [6,12])for(const wet of [true,false])for(const lift of [0,.5,1]){
  const stations=Array.from({length:segments+1},()=>({}))
  flagStations(stations,{x:.6,z:.8,lift},.82,1.4,wet)
  let run=0
  for(let i=1;i<=segments;i++){
    const a=stations[i-1],b=stations[i]
    run+=Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z)
    assert.ok(Math.abs(Math.hypot(b.nx,b.nz)-1)<1e-6)
  }
  assert.ok(Math.abs(run-2.43)<1e-6,'constant fabric length')
  if(!lift)assert.ok(stations.at(-1).y< -1.9,'slack flag hangs')
  if(lift===1)assert.ok(stations.at(-1).x*.6+stations.at(-1).z*.8>2.2,'extends downwind')
}
const path=route(tracks.find(t=>t.id==='DE2'))
for(const quality of [.7,1.25]){
  const scene=new Scene();addEifelDetails(scene,path,{quality})
  for(const name of ['brunnchen-camp','brunnchen-terrace']){
    const mesh=scene.getObjectByName('eifel-'+name),{position,normal}=mesh.geometry.attributes
    const first=position.count-(quality>.8?12:6)*24
    const sim={x:mesh.position.x,z:mesh.position.z,clock:1,settings:{race:false}}
    scene.userData.update(sim)
    const saved=position.array.slice(),savedNormal=normal.array.slice()
    sim.settings.race=true;scene.userData.update(sim)
    assert.deepEqual(position.array.subarray(0,first*3),saved.subarray(0,first*3))
    assert.notDeepEqual(position.array.subarray(first*3),saved.subarray(first*3))
    const version=position.version
    scene.userData.update(sim);assert.equal(position.version,version)
    for(let i=first;i<position.count;i+=8){
      for(let j=0;j<4;j++){
        const a=i+j,b=i+7-j,p=new Vector3().fromBufferAttribute(position,a)
        assert.ok(mesh.geometry.boundingSphere.containsPoint(p))
        assert.ok(p.equals(new Vector3().fromBufferAttribute(position,b)))
        assert.ok(new Vector3().fromBufferAttribute(normal,a).dot(new Vector3().fromBufferAttribute(normal,b))<-.999)
      }
    }
    sim.settings.race=false;scene.userData.update(sim)
    assert.deepEqual(position.array,saved);assert.deepEqual(normal.array,savedNormal)
  }
  const geometries=new Set(),materials=new Set()
  scene.traverse(node=>{if(node.geometry)geometries.add(node.geometry);for(const m of [].concat(node.material??[]))materials.add(m)})
  for(const g of geometries)g.dispose()
  for(const m of materials)m.dispose()
}
// Approach either flag from beyond its culling radius. Compare with the
// starting-straight wind in world space, independent of the local site yaw.
{
  const {createRaceWind,windVector}=await import('../race-wind.js')
  const settings={race:true,quality:1.25,detailScale:1,wet:false}
  const scene=new Scene();addEifelDetails(scene,path,settings)
  const mesh=scene.getObjectByName('eifel-brunnchen-camp')
  const {position}=mesh.geometry.attributes,first=position.count-12*24
  const sim={x:mesh.position.x,z:mesh.position.z,clock:3,settings}
  for(const raceWind of ['left','right','head','tail','gust']){
    sim.wind=createRaceWind(path,{...settings,raceWind})
    scene.userData.update(sim)
    const root=new Vector3().fromBufferAttribute(position,first)
    const vector=new Vector3().fromBufferAttribute(position,first+11*24+1).sub(root).applyQuaternion(mesh.quaternion)
    const wind=windVector(sim.wind,sim.clock)
    const aligned=(vector.x*wind.x+vector.z*wind.z)/(Math.hypot(vector.x,vector.z)*Math.hypot(wind.x,wind.z))
    assert.ok(aligned>.9,raceWind+' flag follows the race wind')
  }
  const atTime=clock=>{sim.clock=clock;scene.userData.update(sim);return position.version}
  const windSample=windVector(sim.wind,3.997)
  const savedWind={...windSample}
  const start=atTime(4)
  assert.deepEqual(windSample,savedWind,'visual sampling leaves the physics wind cache untouched')
  assert.equal(atTime(4.01),start)
  assert.ok(atTime(4.06)>start)
  const previous=position.version
  sim.wind.yaw+=Math.PI
  assert.ok(atTime(4.06)>previous,'new wind direction applies even on the same animation frame')
  settings.detailScale=.4
  const reduced=atTime(4.07)
  assert.equal(atTime(4.21),reduced)
  assert.ok(atTime(4.26)>reduced)
  settings.detailScale=1;sim.x+=300
  const distant=atTime(5)
  assert.equal(atTime(5.23),distant)
  sim.x+=1000;assert.equal(atTime(5.7),distant)
  sim.x=mesh.position.x;assert.ok(atTime(5.72)>distant)
  sim.wind=null;atTime(6)
  const slack=position.array.slice(first*3)
  const calmFrame=atTime(6.1)
  settings.detailScale=.4
  assert.equal(atTime(6.3),calmFrame,'no uploads when only calm update rate changes')
  sim.wind={id:'left',base:0,yaw:0}
  const zeroFrame=atTime(6.4)
  assert.equal(atTime(6.8),zeroFrame,'no uploads with explicit zero wind speed')
  sim.wind.base=5
  assert.ok(atTime(6.8)>zeroFrame,'wind resumes within the same frame')
  sim.wind=null;settings.detailScale=1
  settings.race=false;atTime(7)
  settings.race=true;atTime(9)
  assert.deepEqual(position.array.slice(first*3),slack,'consistent slack folds after practice')
  settings.wet=true;atTime(9)
  assert.notDeepEqual(position.array.slice(first*3),slack,'rain weighs the cloth down')
  const geometries=new Set(),materials=new Set()
  scene.traverse(node=>{if(node.geometry)geometries.add(node.geometry);for(const m of [].concat(node.material??[]))materials.add(m)})
  for(const g of geometries)g.dispose()
  for(const m of materials)m.dispose()
}

// A tiny gust cannot introduce a phase jump, even at the end of a 24h race.
for(const wet of [false,true])for(const segments of [6,12]){
  function snapshot(time,lift){
    const samples=Array.from({length:segments+1},()=>({}))
    flagStations(samples,{x:.6,z:.8,lift},time,1.4,wet)
    return samples
  }
  const initial=snapshot(0,0)
  for(const clock of [0,3600,43200,86400]){
    assert.deepEqual(snapshot(clock,0),initial,'calm cloth remains stationary')
    const frame=snapshot(clock,.6),gust=snapshot(clock,.60001),next=snapshot(clock+1/240,.6)
    for(let i=0;i<=segments;i++){
      const a=frame[i],b=gust[i],c=next[i]
      assert.ok(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<.0001,'small lift change')
      assert.ok(Math.hypot(a.x-c.x,a.y-c.y,a.z-c.z)<.04,'continuous travel')
    }
  }
}
