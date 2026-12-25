import assert from 'node:assert/strict'
import {DoubleSide,Group,MeshStandardMaterial,Raycaster,Vector3} from 'three'
import {cars} from './catalog.js'
import {gt3} from './gt3.js'
import {centreStopCells} from './gt3-centre-stop.js'

// Exercise the real, pre-batch surfaces, including the two different body scales.
const material=()=>new MeshStandardMaterial({side:DoubleSide})
const width=mesh=>mesh.geometry.userData.gridColumns
const point=(mesh,index)=>new Vector3().fromBufferAttribute(mesh.geometry.attributes.position,index).applyMatrix4(mesh.matrixWorld)
const normal=(mesh,index)=>new Vector3().fromBufferAttribute(mesh.geometry.attributes.normal,index)
const close=(a,b)=>assert.ok(a.distanceTo(b)<1e-6,'window joint '+a.toArray()+' / '+b.toArray())
const ray=new Raycaster(new Vector3(),new Vector3(),0,.16)
const totals={models:0,screenJoints:0,postJoints:0,returnJoints:0,views:0,stopViews:0,faces:0,longestArcStepMm:0}

// A shared perimeter can still hide a folded triangle near a very tight turn.
function faceOrientation(mesh){
  const {attributes:{position,normal},index}=mesh.geometry
  const a=new Vector3(),b=new Vector3(),c=new Vector3(),n=new Vector3()
  for(let i=0;i<index.count;i+=3){
    const x=index.array[i],y=index.array[i+1],z=index.array[i+2]
    a.fromBufferAttribute(position,x)
    b.fromBufferAttribute(position,y).sub(a)
    c.fromBufferAttribute(position,z).sub(a)
    b.cross(c)
    n.fromBufferAttribute(normal,x).add(a.fromBufferAttribute(normal,y)).add(c.fromBufferAttribute(normal,z))
    assert.ok(b.lengthSq()>1e-24&&b.dot(n)>0,mesh.name+' folded triangle '+i/3)
    totals.faces++
  }
}

// Look underneath the fixed wings, with the camera above the ducktail.
// Check each near emitter or each segment of the distant light guide.
function rearVisibility(parts,body,red,low){
  const lights=parts(low?'gt3-deck-stop-guide':'gt3-deck-stop-cells')
  assert.equal(lights.length,2)
  const sight=new Raycaster(new Vector3(),new Vector3(),0,1.05)
  for(const light of lights){
    assert.equal(light.material,red)
    const {index}=light.geometry,count=low?width(light)-1:centreStopCells
    const stride=index.count/count
    assert.ok(Number.isInteger(stride)&&stride%3===0)
    for(let i=0;i<count;i++){
      const j=i*stride+3*Math.floor(stride/9)
      const center=point(light,index.array[j]).add(point(light,index.array[j+1])).add(point(light,index.array[j+2])).multiplyScalar(1/3)
      for(const slope of [.15,.35]){
        sight.ray.direction.set(0,-slope,-1).normalize()
        sight.ray.origin.copy(center).addScaledVector(sight.ray.direction,-1)
        const hit=sight.intersectObjects(body,false)[0]
        assert.ok(hit?.object===light,light.name+' blocked by '+hit?.object.name)
        totals.stopViews++
      }
    }
  }
}

for(const id of [33,60,61])for(const low of [false,true]){
  const car=cars.find(car=>car.id===id),parent=new Group()
  const glass=material(),silver=material(),black=material(),red=material()
  gt3({parent,car,paint:material(),black,glass,silver,white:material(),red,low})
  parent.updateMatrixWorld(true)
  const body=parent.children.filter(mesh=>mesh.isMesh&&!mesh.isInstancedMesh)
  const parts=name=>body.filter(mesh=>mesh.name===name)
  const panes=body.filter(mesh=>mesh.material===glass)
  const seals=parts('gt3-window-seal'),returns=parts('gt3-window-return'),trim=parts('gt3-window-moulding')
  assert.equal(panes.length,low?6:8)
  assert.equal(glass.transparent,!low)
  assert.equal(glass.depthWrite,low)
  assert.equal(glass.vertexColors,!low)
  for(const group of [seals,returns,trim])assert.equal(group.length,low?0:4)
  rearVisibility(parts,body,red,low)
  totals.models++
  if(low)continue
  for(const mesh of [...panes,...seals,...returns,...trim,...parts('gt3-a-post'),...parts('gt3-c-post')])faceOrientation(mesh)
  for(const pane of panes){
    const {position,normal,color}=pane.geometry.attributes
    assert.ok(color.normalized&&color.count===position.count&&color.itemSize===3)
    assert.ok(color.getY(0)<.15&&color.getY(Math.floor(position.count/2))>.75)
    assert.ok(normal.array.every(Number.isFinite)&&position.array.every(Number.isFinite))
  }
  for(const name of ['gt3-windscreen','gt3-rear-screen']){
    const [left,right]=parts(name)
    for(let i=0;i<width(left);i++){
      close(point(left,i),point(right,i))
      close(normal(left,i),normal(right,i).negate())
      assert.equal(normal(left,i).x,0)
      assert.equal(left.geometry.attributes.color.getY(i),right.geometry.attributes.color.getY(i))
      totals.screenJoints++
    }
  }
  const sidePanes=panes.filter(mesh=>['gt3-door-glass','gt3-quarter-glass'].includes(mesh.name))
  assert.equal(sidePanes.length,4)
  const triangles=[...sidePanes,...seals,...returns,...trim].reduce((n,mesh)=>n+mesh.geometry.index.count/3,0)
  assert.ok(triangles<=30000,'side glazing budget')
  for(const [index,pane] of sidePanes.entries()){
    const quarter=pane.name==='gt3-quarter-glass',side=Math.sign(point(pane,0).x)
    const onSide=name=>parts(name).find(mesh=>Math.sign(point(mesh,0).x)===side)
    const post=onSide(quarter?'gt3-c-post':'gt3-a-post'),centre=onSide('window-post')
    const cols=width(pane)-1,rows=pane.geometry.attributes.position.count/(cols+1)-1
    const vertex=(x,y)=>point(pane,y*(cols+1)+x)
    let previous
    for(let j=0;j<=rows;j++){
      const edge=vertex(quarter?cols:0,j),station=vertex(quarter?0:cols,j)
      close(edge,point(post,j*width(post)+(quarter?0:width(post)-1)))
      const step=point(centre,j*width(centre)+(quarter?width(centre)-1:0)).sub(station)
      assert.ok(Math.abs(step.y)+Math.abs(step.z)<1e-6&&side*step.x>.0028&&side*step.x<.0032)
      if(previous){
        const length=previous.distanceTo(edge)
        assert.ok(length>0&&length<.05,'arc interval '+length)
        totals.longestArcStepMm=Math.max(totals.longestArcStepMm,Math.round(1e4*length)/10)
      }
      previous=edge
      totals.postJoints+=2
    }
    const seal=seals[index],back=returns[index],strip=trim[index]
    assert.equal(seal.material,black)
    assert.equal(strip.material===silver,id===60)
    const boundary=[]
    for(let i=0;i<=cols;i++)boundary.push(vertex(quarter?i:cols-i,0))
    for(let j=1;j<=rows;j++)boundary.push(vertex(quarter?cols:0,j))
    for(let i=1;i<=cols;i++)boundary.push(vertex(quarter?cols-i:i,rows))
    assert.equal(width(strip),boundary.length)
    for(let j=rows-1;j>=0;j--)boundary.push(vertex(quarter?0:cols,j))
    assert.equal(width(back),boundary.length)
    for(const [i,p] of boundary.entries()){
      close(point(back,i),p)
      totals.returnJoints++
    }
    for(const closed of [seal,back])for(let i=0;i<closed.geometry.attributes.position.count;i+=width(closed)){
      const last=i+width(closed)-1
      close(point(closed,i),point(closed,last))
      close(normal(closed,i),normal(closed,last))
    }
    for(let i=0;i<width(strip);i++){
      close(point(strip,i),point(seal,2*width(seal)+i))
      close(point(strip,3*width(strip)+i),point(seal,3*width(seal)+i))
    }
    // Fire through triangle interiors to avoid shared-edge ambiguities.
    for(const across of [.34,.5,.66])for(const height of [.34,.5,.66]){
      const i=Math.floor(cols*across),j=Math.floor(rows*height)
      ray.ray.origin.copy(vertex(i,j)).add(vertex(i+1,j)).add(vertex(i+1,j+1)).multiplyScalar(1/3)
      ray.ray.direction.set(-side,0,0)
      ray.ray.origin.x+=side*.14
      const hit=ray.intersectObjects(body,false)[0]
      assert.ok(hit?.object===pane,car.name+' '+pane.name+' blocked by '+hit?.object.name)
      totals.views++
    }
  }
}
console.log(JSON.stringify(totals))
