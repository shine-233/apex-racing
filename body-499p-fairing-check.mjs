import assert from 'node:assert/strict'
import {sculpt} from './sculpt.js'
import {prototypeBody} from './prototypes.js'
import {vehicle,dispose} from './models.js'
import {cars} from './catalog.js'
import * as T from 'three'
const context=new Proxy({createImageData:(width,height)=>({data:new Uint8ClampedArray(width*height*4)}),createRadialGradient:()=>({addColorStop(){}})},{get:(target,name)=>target[name]??(()=>{})})
globalThis.document={createElement:()=>({getContext:()=>context})}

const car=cars[6]
const {center,crown,rear}=prototypeBody(car)
const {wheels:[,[track,breadth,radius]]}=car
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7, a+' vs '+b)
let stations=0,seams=0
for(let row=0;row<=150;row++){
  const depth=1.16+(rear-1.16)*row/150
  const edge=center(1,depth,1)
  assert.deepEqual(edge,crown(1,depth,0))
  // The lid should rise towards the dorsal fin, not remain a flat plate.
  if(depth>=1.45&&depth<=2.2)assert.ok(center(1,depth,0)[1]-center(1,depth,.57)[1]>.046)
  for(let column=0;column<=80;column++){
    const point=side=>column<=40?center(side,depth,column/40):crown(side,depth,(column-40)/40)
    const [x,y,z]=point(1),other=point(-1)
    close(x,-other[0]);close(y,other[1]);close(z,other[2])
    if(x>=(track-breadth)/2&&Math.abs(depth-car.base/2)<radius+.073){
      assert.ok(y>=radius+Math.sqrt((radius+.073)**2-(depth-car.base/2)**2)-1e-7)
    }
    stations++
  }
}
for(const low of [false,true]){
  const material=()=>new T.MeshStandardMaterial({side:T.DoubleSide})
  const parent=new T.Group()
  sculpt({parent,car,low,paint:material(),black:material(),glass:material(),
    silver:material(),red:material(),white:material(),radius:car.wheelRadius??.35})
  const deck=parent.children.filter(m=>m.name==='coach-deck')
  assert.equal(deck.length,4)
  for(const side of [0,2]){
    const [inner,outer]=deck.slice(side,side+2).map(m=>m.geometry)
    const {normal:a,position:p}=inner.attributes,{normal:b,position:q}=outer.attributes
    const stride=inner.userData.gridColumns,base=a.count-stride
    assert.equal(stride,outer.userData.gridColumns)
    for(let i=0;i<stride;i++){
      if(p.getZ(base+i)<1.16)continue
      const from=(attribute,id)=>new T.Vector3().fromBufferAttribute(attribute,id)
      assert.ok(from(p,base+i).equals(from(q,i)))
      assert.ok(from(a,base+i).equals(from(b,i)))
      close(from(a,base+i).length(),1)
      seams++
    }
  }
  dispose(parent)
}
assert.ok(seams>120)
console.log({stations,seams})

// Optional numeric visibility audit for the four cars. Project visible
// triangle normals at a common scale. No browser or image files required.
const width=1240,height=710,size=width*height
function raster(items,cam,target,focal){
  const w=target.clone().sub(cam).normalize(),u=w.clone().cross(new T.Vector3(0,1,0)).normalize(),v=u.clone().cross(w).normalize()
  const axes=new Float32Array(size*3),inverse=new Float32Array(size),stamp=new Int16Array(size).fill(-1)
  const list=[]
  const point=new T.Vector3(),normal=new T.Vector3(),normalMatrix=new T.Matrix3(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
  for(const mesh of items){
    const {index,attributes:{position,normal:norm}}=mesh.geometry
    const two=mesh.material.side===T.DoubleSide
    const m=mesh.matrixWorld
    normalMatrix.getNormalMatrix(m)
    const tag=list.push(mesh)-1
    const xy=new Float64Array(position.count*3)
    for(let k=0;k<position.count;k++){
      point.fromBufferAttribute(position,k).applyMatrix4(m).sub(cam)
      const r=1/point.dot(w)
      xy[3*k]=width/2+focal*point.dot(u)*r
      xy[3*k+1]=height/2-focal*point.dot(v)*r
      xy[3*k+2]=r
    }
    const count=index?.count??position.count
    for(let f=0;f<count;f+=3){
      const i=index?.getX(f)??f,j=index?.getX(f+1)??f+1,k=index?.getX(f+2)??f+2
      const x=xy[3*i],y=xy[3*i+1],dx=xy[3*j]-x,dy=xy[3*j+1]-y,ex=xy[3*k]-x,ey=xy[3*k+1]-y
      const det=dx*ey-dy*ex
      if(Math.abs(det)<1e-8||!two&&det>=0)continue
      const minX=Math.max(0,Math.ceil(x+Math.min(0,dx,ex))),maxX=Math.min(width-1,Math.floor(x+Math.max(0,dx,ex)))
      const minY=Math.max(0,Math.ceil(y+Math.min(0,dy,ey))),maxY=Math.min(height-1,Math.floor(y+Math.max(0,dy,ey)))
      if(maxX<minX||maxY<minY)continue
      a.fromBufferAttribute(norm,i).applyNormalMatrix(normalMatrix);b.fromBufferAttribute(norm,j).applyNormalMatrix(normalMatrix);c.fromBufferAttribute(norm,k).applyNormalMatrix(normalMatrix)
      for(let row=minY;row<=maxY;row++)for(let col=minX;col<=maxX;col++){
        const p=(ey*(col-x)-ex*(row-y))/det,q=(dx*(row-y)-dy*(col-x))/det,t=1-p-q
        if(p<0||q<0||t<0)continue
        const id=row*width+col
        const z=t*xy[3*i+2]+p*xy[3*j+2]+q*xy[3*k+2]
        if(z<=inverse[id])continue
        inverse[id]=z;stamp[id]=tag
        normal.set(t*a.x+p*b.x+q*c.x,t*a.y+p*b.y+q*c.y,t*a.z+p*b.z+q*c.z).normalize()
        if(det>0)normal.negate()
        normal.toArray(axes,3*id)
      }
    }
  }
  return {stamp,axes,inverse,list}
}
function inspect(pass,rig){
  const cam=pass==='garage'?new T.Vector3(Math.sin(-.94)*Math.cos(.23),Math.sin(.23),-Math.cos(.94)*Math.cos(.23)).multiplyScalar(7.6).add(new T.Vector3(0,.64,0)):new T.Vector3(0,2.42,6.85)
  const target=new T.Vector3(0,.64,0)
  const items=[]
  rig.root.updateMatrixWorld(true)
  rig.root.traverseVisible(m=>{if(m.isMesh&&m.name!=='underbody-occlusion'&&!m.isInstancedMesh&&m.material.visible&&m.name!=='wheel-contact'&&m.material.opacity>.08&&m.geometry.attributes.normal)items.push(m)})
  const {stamp,axes,inverse,list}=raster(items,cam,target,pass==='garage'?1510:1890)

  let maxFlatPaint=0,visible=0,paint=0,glass=0
  const visited=new Uint8Array(size),queue=new Int32Array(size),n=new T.Vector3()
  for(let id=0;id<size;id++){
    const src=stamp[id]
    if(src<0)continue
    visible++
    if(list[src].material===rig.finish[0])glass++
    if(list[src].material!==rig.finish[1])continue
    paint++
    if(visited[id])continue
    n.fromArray(axes,3*id)
    // Flood a connected patch whose normals are within 2 degrees of the
    // first sample. A depth discontinuity or another material ends it.
    let tail=1
    queue[0]=id;visited[id]=1
    for(let head=0;head<tail;head++){
      const at=queue[head]
      for(const next of [at-1,at+1,at-width,at+width]){
        if(visited[next]||stamp[next]!==src||Math.abs(inverse[next]-inverse[at])>.0016)continue
        const offset=3*next
        if(axes[offset]*n.x+axes[offset+1]*n.y+axes[offset+2]*n.z<.99939)continue
        visited[next]=1;queue[tail++]=next
      }
    }
    maxFlatPaint=Math.max(maxFlatPaint,tail)
  }
  assert.ok(visible>150000&&glass>2000&&paint>75000)
  if(rig.id===6&&pass==='chase')assert.ok(maxFlatPaint<3600)
  console.log(rig.id,pass,{visible,paint,glass,maxFlatPaint})
}
if(process.argv.includes('--views'))for(const id of [33,15,34,6]){
  const rig=vehicle(cars[id],0x413231,false)
  rig.id=id
  inspect('garage',rig);inspect('chase',rig)
  dispose(rig.root)
}
