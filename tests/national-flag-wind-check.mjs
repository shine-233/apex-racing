import assert from 'node:assert/strict'
import test from 'node:test'
import {PlaneGeometry,Vector3} from 'three'
import {shapeNationalFlag} from '../national-flag-wind.js'
import {visualWind as flagWindSample} from '../visual-race-wind.js'
import {createRaceWind,windVector} from '../race-wind.js'
import {flags} from '../flags.js'

const cloth={columns:31,rows:7,width:2.88,height:1.92,bearing:.79,variation:1,wet:false}
const sceneWind=(id,yaw=.3)=>createRaceWind({get:()=>({yaw})},{race:true,raceWind:id})

test('each row stays at its original cleat and keeps its cloth length',()=>{
  const geometry=new PlaneGeometry(cloth.width,cloth.height,cloth.columns,cloth.rows)
  const position=geometry.attributes.position
  const end=new Vector3(),prior=new Vector3(),local=new Vector3()
  const downwind=new Vector3(),y=new Vector3(0,1,0)
  for(const wet of [false,true])for(const id of ['calm','head','tail','left','right','gust']){
    const clock=3.1,vector=windVector(sceneWind(id),clock)
    for(const bearing of [.75,.79,.83]){
      shapeNationalFlag(position,{...cloth,bearing,wet},clock,vector)
      for(let row=0;row<=cloth.rows;row++){
        const first=row*(cloth.columns+1)
        end.fromBufferAttribute(position,first)
        assert.ok(Math.abs(end.y-(.5-row/cloth.rows)*cloth.height)<1e-6)
        assert.equal(end.x,0);assert.equal(end.z,0)
        prior.copy(end)
        let distance=0
        for(let i=1;i<=cloth.columns;i++){
          end.fromBufferAttribute(position,first+i)
          distance+=end.distanceTo(prior)
          prior.copy(end)
        }
        assert.ok(Math.abs(distance-cloth.width)<1e-5)
        local.copy(end).applyAxisAngle(y,bearing);local.y=0
        if(vector){
          downwind.set(vector.x,0,vector.z)
          assert.ok(local.normalize().dot(downwind.normalize())>.9)
        }else assert.ok(end.y-(.5-row/cloth.rows)*cloth.height<-2)
      }
    }
  }
  geometry.dispose()
})

test('a changed direction at the same clock invalidates the private sample',()=>{
  const current=sceneWind('gust'),clock=6.2,sample={}
  windVector(current,10)
  const original={...current}
  const first={...flagWindSample(sample,current,clock)}
  assert.deepEqual(current,original)
  flagWindSample(sample,sceneWind('gust',.3+Math.PI),clock)
  assert.ok(Math.abs(sample.x+first.x)<1e-6)
  assert.ok(Math.abs(sample.z+first.z)<1e-6)
  assert.deepEqual(current,original)
  assert.equal(flagWindSample(sample,null,clock),null)
})

test('late race gusts displace fabric continuously without integrating display history',()=>{
  const geometry=new PlaneGeometry(cloth.width,cloth.height,cloth.columns,cloth.rows)
  const position=geometry.attributes.position,wind=sceneWind('gust')
  for(const clock of [3600,7200,10800,14400,18000,21600,86400]){
    shapeNationalFlag(position,cloth,clock,windVector(wind,clock))
    const original=position.array.slice()
    const next=clock+.001
    shapeNationalFlag(position,cloth,next,windVector(wind,next))
    for(let i=0;i<original.length;i++)assert.ok(Math.abs(original[i]-position.array[i])<.035)
    shapeNationalFlag(position,cloth,clock,windVector(wind,clock))
    assert.deepEqual(position.array,original)
  }
  geometry.dispose()
})

test('paddock and posts share only the active print until both release it',()=>{
  const previous=globalThis.document,track={id:'IT'},owners=[]
  const noop=()=>{},ctx=new Proxy({},{get:(obj,key)=>obj[key]??noop})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  function acquire(wet=false,venue=track){
    const release=[],cloth=flags(venue,release,wet)
    const owner={...cloth,release:()=>release.forEach(item=>item.dispose())}
    owners.push(owner)
    return owner
  }
  try{
    const first=acquire(),second=acquire(true),map=first.material.map
    assert.equal(second.material.map,map)
    assert.equal(second.material.emissiveMap,map)
    assert.notEqual(acquire(false,{id:'JP'}).material.map,map)
    assert.notEqual(first.material,second.material)
    const other=second.shapes[0].attributes.position,saved=other.array.slice()
    first.wind(1)
    assert.deepEqual(other.array,saved)
    let disposed=0
    map.addEventListener('dispose',()=>disposed++)
    first.release();first.release()
    assert.equal(disposed,0)
    second.release()
    assert.equal(disposed,1)
    assert.notEqual(acquire().material.map,map)
  }finally{
    for(const owner of owners){
      owner.release();owner.material.dispose()
      for(const shape of owner.shapes)shape.dispose()
    }
    if(previous===undefined)delete globalThis.document
    else globalThis.document=previous
  }
})

test('shared flag meshes stay in bounds through reversal, calm and practice reset',()=>{
  const previous=globalThis.document,release=[]
  const noop=()=>{},ctx=new Proxy({},{get:(obj,key)=>obj[key]??noop})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  let cloth
  try{
    cloth=flags({id:'IT'},release)
    const saved=cloth.shapes.map(shape=>shape.attributes.position.array.slice())
    const sim={settings:{race:true},clock:0,wind:sceneWind('left')}
    const vertex=new Vector3()
    for(const mode of ['left','right','gust','calm']){
      sim.wind=sceneWind(mode)
      const snapshot=sim.wind?{...sim.wind}:null
      cloth.wind(0,sim)
      assert.deepEqual(sim.wind,snapshot)
      for(const shape of cloth.shapes){
        const {position}=shape.attributes
        for(let i=0;i<position.count;i++){
          vertex.fromBufferAttribute(position,i)
          assert.ok(shape.boundingBox.containsPoint(vertex))
          assert.ok(shape.boundingSphere.containsPoint(vertex))
        }
      }
    }
    const version=cloth.shapes[0].attributes.position.version
    cloth.wind(10,sim)
    assert.equal(cloth.shapes[0].attributes.position.version,version)
    sim.settings.race=false;cloth.wind(0,sim)
    cloth.shapes.forEach((shape,index)=>assert.deepEqual(shape.attributes.position.array,saved[index]))
  }finally{
    if(previous===undefined)delete globalThis.document
    else globalThis.document=previous
    cloth?.shapes.forEach(shape=>shape.dispose());cloth?.material.dispose()
    release.forEach(texture=>texture.dispose())
  }
})
