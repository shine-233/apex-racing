import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {route,tracks} from '../catalog.js'
import {addLagunaDetails} from '../laguna-detail.js'
import {standingFan,finishCrowd} from '../laguna-spectators.js'

test('standing spectators plant both shoes on sloping ground and retain the same pose at range',()=>{
  for(const slope of [-.36,.24])for(const side of [-1,1])for(let seed=0;seed<40;seed++){
    const ground=(x,z)=>2+slope*x-.07*z
    const near=[],faces=[],low=[]
    const save=(points,color)=>faces.push([points,color])
    const params=[ground,3,-7,side,0,1.72,0x334455,seed]
    standingFan(save,near,...params)
    standingFan((points,color)=>low.push([points,color]),null,...params)
    assert.deepEqual(faces,low)
    const boundary=faces.length
    const suffix=finishCrowd(save,near)
    assert.equal(suffix,(faces.length-boundary)*6)
    const contact=[]
    for(const [quad] of faces){
      for(const [x,y,z] of quad){
        assert.ok(Number.isFinite(x+y+z))
        assert.ok(y>=ground(x,z)-.01201)
      }
      if(quad.every(([x,y,z])=>Math.abs(y-ground(x,z)+.012)<1e-6))contact.push(quad)
    }
    assert.equal(contact.length,2)
    const centre=sole=>sole.reduce((sum,p)=>sum+p[2],0)*.25
    assert.ok((centre(contact[0])-centre(contact[1]))*side>.11)
  }
})

test('Laguna hillside batches retain their silhouettes and restore detail with hysteresis',()=>{
  const path=route(tracks.find(track=>track.id==='US9'))
  for(const quality of [.7,1.25]){
    const scene=new Scene()
    addLagunaDetails(scene,path,{quality})
    scene.userData.fitWoodlandRoots((x,z)=>.08*x-.12*z)
    const hills=scene.children.filter(mesh=>mesh.name.endsWith('-hillside'))
    assert.equal(hills.length,4)
    for(const mesh of hills){
      const {x,z}=mesh.position,full=mesh.geometry.index.count
      const frame=distance=>{scene.userData.update({x:x+distance,z});return mesh.geometry.drawRange.count}
      frame(0)
      if(quality>.8){
        const far=frame(200)
        assert.ok(far>0&&far<full)
        assert.equal(frame(155),far)
        assert.equal(frame(125),full)
        assert.equal(frame(155),full)
      }else assert.ok(!mesh.userData.crowdDetailIndices)
      frame(800);assert.equal(mesh.visible,false)
      frame(10);assert.equal(mesh.visible,true)
    }
    for(const mesh of scene.children)mesh.geometry.dispose()
    hills[0].material.dispose()
  }
})
