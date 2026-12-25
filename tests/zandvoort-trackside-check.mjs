import assert from 'node:assert/strict'
import {Matrix4,Scene,Texture,Vector3} from 'three'
import {cars,route,tracks} from '../catalog.js'
import {roadHeight} from '../surface.js'
import {roadProfile,wheelRoad} from '../tyres.js'

const noop=()=>{},gradient=()=>({addColorStop:noop})
const blank=(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)})
const context=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,createImageData:blank,measureText:()=>({width:21}),
  getImageData:(east,south,width,height)=>blank(width,height)}, {get:(target,key)=>target[key]??noop})
globalThis.document={createElement:()=>({getContext:()=>context})}
const {trackside}=await import('../trackside.js')
const full=process.argv.includes('--full')
const {racetrack}=full?await import('../world.js'):{}
const point=new Vector3(),matrix=new Matrix4()
for(const quality of [.8,1,2])for(const wet of [false,true]){
  const path=route(tracks.find(track=>track.id==='NL'))
  const {track,step,get}=path,wall=track.width+5.52
  const settings={quality,wet,race:false}
  const scene=full?racetrack(path,settings):new Scene()
  if(!full)trackside(scene,path,settings,Array.from({length:3},()=>new Texture()))
  function locate(point){
    let index=0,nearest=Infinity
    for(const [sample,row] of path.points.entries()){
      const squared=(point.x-row.x)**2+(point.z-row.z)**2
      if(squared<nearest){index=sample;nearest=squared}
    }
    const row=get(index),across=(point.x-row.x)*row.rx+(point.z-row.z)*row.rz
    return {station:index*step,side:Math.sign(across),margin:Math.abs(across)-row.width,rise:point.y-roadHeight(row,across,wall)}
  }
  const apron=scene.getObjectByName('zandvoort-runoff')
  const {position,normal}=apron.geometry.attributes
  const [tarzan,gerlach,hugenholtz,,slotemaker,,,masters,ninth,tenth,hans,,kumho,arie]=track.landmarks
  const zones=[
    {turn:1,begin:tarzan.entry-58,end:tarzan.exit+20,side:-1,count:0},
    {turn:2,begin:gerlach.entry-10,end:gerlach.exit+15,side:-1,curb:true,count:0},
    {turn:3,begin:hugenholtz.entry-22,end:hugenholtz.exit+18,side:1,count:0},
    {turn:5,begin:slotemaker.distance+12,end:slotemaker.distance+60,side:1,count:0},
    {turn:8,begin:masters.exit-28,end:ninth.entry+12,side:-1,count:0},
    {turn:8,begin:masters.exit-28,end:ninth.entry-6,side:-1,curb:true,count:0},
    {turn:10,begin:tenth.exit-25,end:tenth.exit+30,side:1,curb:true,count:0},
    {turn:11,begin:hans.entry-18,end:hans.distance+12,side:-1,count:0},
    {turn:13,begin:kumho.exit-24,end:kumho.exit+28,side:-1,curb:true,count:0},
    {turn:14,begin:arie.entry,end:arie.exit,side:-1,count:0}
  ]
  for(let index=0;index<position.count;index++){
    const {station,side,margin,rise}=locate(point.fromBufferAttribute(position,index))
    const section=zones.find(({begin,end,curb})=>!!curb===(margin<1.5)&&station>=begin-step/2&&station<=end+step/2)
    assert.ok(section,`Orphan apron at ${station}`)
    assert.equal(side,section.side)
    assert.ok(Math.abs(margin-(index%2?(section.curb?1.45:5.52):(section.curb?1.09:1.56)))<.001)
    assert.ok(Math.abs(rise-(section.curb?-.002:index%2?-.013:-.005))<.001)
    assert.ok(normal.getY(index)>.8,`Inverted normal in T${section.turn}`)
    section.count++
  }
  for(const zone of zones)assert.equal(zone.count,4*(Math.round(zone.end/step)-Math.round(zone.begin/step)))
  for(const [index,row] of path.points.entries())for(const side of [-1,1]){
    const station=step*(index+.5),wheel={treadWidth:.295,side}
    const paved=zones.some(zone=>!zone.curb&&zone.side===side&&station>=zone.begin&&station<zone.end)
    const surface=wheelRoad(path,row,station,wheel)
    roadProfile(wheel,path,surface,2.5,station,35,side*(surface.width+2.5))
    assert.equal(wheel.road==='runoff',paved,`Runoff mismatch at ${station}, side ${side}`)
    assert.equal(wheel.looseShare,paved?0:1)
  }
  const tires=[0,0,0],stones=[0,0,0]
  let steel=0
  for(const mesh of scene.children){
    if(mesh.name==='zandvoort-steel-wall'){
      for(let slot=0;slot<mesh.count;slot++){
        mesh.getMatrixAt(slot,matrix)
        const {station,side,margin,rise}=locate(point.setFromMatrixPosition(matrix))
        assert.equal(side,-1)
        assert.ok(Math.abs(station-arie.distance)<80)
        assert.ok(Math.abs(margin-4.948)<.04)
        assert.ok(Math.abs(rise)<.17)
        steel++
      }
    }
    if(!['zandvoort-tire-wall','runoff-gravel'].includes(mesh.name))continue
    const gravel=mesh.name==='runoff-gravel'
    const marks=[track.landmarks[gravel?1:0],track.landmarks[6],kumho]
    for(let slot=0;slot<mesh.count;slot++){
      mesh.getMatrixAt(slot,matrix)
      const {station,side,margin}=locate(point.setFromMatrixPosition(matrix))
      const zone=marks.findIndex(mark=>station>=mark.entry-22&&station<=mark.exit+16)
      if(!gravel&&zone<0)continue
      assert.ok(zone>=0)
      assert.equal(side,-1)
      if(gravel){assert.ok(margin>1.65&&margin<2.3);stones[zone]++}
      else{
        assert.ok(margin>4.8&&margin<5.1)
        tires[zone]++
      }
    }
  }
  assert.ok(tires[0]>80&&tires[1]>80&&tires[2]>35)
  assert.ok(steel>60)
  assert.ok(stones.every(count=>count>20))
  assert.equal(!!apron.material.bumpMap,quality>.8)
  assert.equal(apron.material.roughness,wet?.51:.93)
  assert.equal(!!apron.geometry.attributes.wearUv,quality>.8)
  if(quality>.8){
    const wear=apron.geometry.attributes.wearUv
    assert.equal(wear.count,position.count)
    const columns=new Set()
    for(let index=0;index<wear.count;index++){
      assert.ok(wear.getX(index)>=0&&wear.getX(index)<=1&&wear.getY(index)>=0&&wear.getY(index)<=1)
      if(wear.getX(index)>0)columns.add(Math.floor(wear.getX(index)*6))
    }
    assert.equal(columns.size,6)
  }
  if(quality>.8)for(const turn of [1,7,14]){
    const progress=track.landmarks[turn-1].distance
    const index=Math.round(progress/step),road=get(index)
    const sim={path,settings,car:cars[15],road,index,progress,x:road.x,y:road.y,z:road.z,yaw:road.yaw,
      damage:{total:0},side:-road.width-3.67,speed:42,lat:-7,clock:0,impact:0}
    const name=turn===14?'zandvoort-steel-wall':'zandvoort-tire-wall'
    const walls=scene.children.filter(mesh=>mesh.name===name)
    const original=walls.map(mesh=>mesh.instanceMatrix.array.slice())
    const changed=()=>walls.some((wall,slot)=>wall.instanceMatrix.array.some((value,index)=>value!==original[slot][index]))
    scene.userData.resetTrackSignal(sim)
    scene.userData.update(sim)
    const before=new Set(scene.children)
    sim.clock=.16;sim.impact=.78
    sim.damage.contact={wall:true,serial:1,clock:.16,speed:7,forward:0,right:-1,pose:{wallStation:progress,side:-1}}
    scene.userData.update(sim)
    const marks=scene.children.filter(mesh=>!before.has(mesh)&&mesh.geometry?.attributes.position?.count&&mesh.material?.transparent)
    assert.ok(marks.length,`Missing impact decal in T${turn}`)
    sim.clock=.21
    scene.userData.update(sim)
    assert.ok(changed(),`Barrier did not compress in T${turn}`)
    sim.clock=1.03;sim.x=road.x+1400
    scene.userData.update(sim)
    assert.ok(!changed(),`Barrier did not recover in T${turn}`)
    assert.ok(marks.every(mark=>!mark.visible))
    sim.clock=1.22;sim.x=road.x
    scene.userData.update(sim)
    assert.ok(marks.some(mark=>mark.visible))
    scene.userData.resetTrackSignal(sim)
    scene.userData.update(sim)
    assert.ok(marks.every(mark=>!mark.parent))
  }
  scene.userData.dispose()
  console.log({quality,wet,vertices:position.count,tires,stones,steel})
}
