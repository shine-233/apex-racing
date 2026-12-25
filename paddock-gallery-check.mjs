import assert from 'node:assert/strict'
import {Matrix4,Vector3} from 'three'
import {garagePlans} from './surface.js'

// Test against the actual pitched slab transform. Bank, ramp and reversed
// pit plans must place each guest's feet on the local floor in each bay.
export function galleryContacts(scene,id,quality){
  const sarthe=id==='FR'
  if(!garagePlans[id]&&!sarthe)return
  const railX=sarthe?.062:.069,railZ=sarthe?.062:.065,card=sarthe?1.72:1.62
  const slabX=sarthe?15.79:23.52,slabY=sarthe?.29:.31
  const lamps=[],sills=[],heads=[]
  const decks=[],posts=[],crowds=[],matrix=new Matrix4(),local=new Vector3()
  scene.traverse(mesh=>{
    if(!mesh.isInstancedMesh)return
    const geo=mesh.geometry,wing=geo.name==='silverstone-wing-guests'
    if(!wing&&geo.type!=='BoxGeometry'&&geo.type!=='PlaneGeometry')return
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix)
      const e=matrix.elements
      if(wing){
        assert.ok(e[8]<-.99,'Wing gallery must face the track')
        crowds.push(new Vector3(e[12],e[13],e[14]))
      }else if(geo.type==='PlaneGeometry'){
        if(Math.abs(e[5]-card)<.0001)crowds.push(new Vector3(e[12],e[13]-card/2,e[14]))
      }else if(Math.abs(e[5]-slabY)<.0001&&Math.abs(Math.hypot(e[0],e[2])-slabX)<.0001){
        decks.push(matrix.clone().invert())
      }else if(e[5]>1&&e[5]<1.5&&Math.abs(Math.hypot(e[0],e[2])-railX)<.0001&&Math.abs(Math.hypot(e[8],e[10])-railZ)<.0001){
        posts.push(new Vector3(e[12],e[13]-e[5]/2+.026,e[14]))
      }else if(sarthe&&Math.abs(e[5]-.099)<.0001&&Math.abs(Math.hypot(e[0],e[2])-.22)<.0001){
        lamps.push(new Vector3(e[12],e[13]+e[5]/2-.0065,e[14]))
      }else if(sarthe&&e[5]>3&&e[5]<3.3&&Math.abs(Math.hypot(e[0],e[2])-1.21)<.0001){
        sills.push(new Vector3(e[12],e[13]-e[5]/2+.01,e[14]))
        heads.push(new Vector3(e[12],e[13]+e[5]/2-.01,e[14]))
      }
    }
  })
  const onFace=side=>point=>decks.some(deck=>{
    local.copy(point).applyMatrix4(deck)
    return Math.abs(local.x)<.5&&Math.abs(local.z)<.501&&Math.abs(local.y-side*.5)<.003
  })
  const onDeck=onFace(1),underDeck=onFace(-1)
  const supported=posts.filter(onDeck).length,guests=crowds.filter(onDeck).length
  if(sarthe){
    assert.equal(decks.length,31*3,'Sarthe pit decks')
    assert.equal(supported,31*10,'balustrade posts')
    assert.equal(guests,40,'crowd cards')
    assert.equal(lamps.filter(underDeck).length,31*4,'pit lights')
    assert.equal(sills.filter(onDeck).length,31*2,'window base')
    assert.equal(heads.filter(underDeck).length,31*2,'window head')
    return {posts:supported,crowds:guests,lights:31*4,windows:31*2}
  }
  const plan=garagePlans[id]
  // Zandvoort's last six bays use a single-storey service extension.
  const rooms=id==='NL'?28:plan.count
  assert.equal(decks.length,3*(rooms+plan.gaps.length),id+' pit deck count')
  assert.equal(supported,decks.length*8/3,id+' rail posts on both slabs')
  assert.equal(guests,2*rooms,id==='GB'&&quality>.8?'Wing guest feet':id+' crowd cards')
  return {posts:supported,crowds:guests}
}
