import assert from 'node:assert/strict'
import * as T from 'three'
import {panelGrid} from './coachkit.js'
import {bodyTube} from './body-tube.js'
import {simplifyPanel} from './body-panel-strip.js'

// Cover both grid orders, both diagonals, even/odd spans and mixed removal.
let patches=0,edges=0,tubes=0,stations=0,saved=0,peak=0,peakNormal=0
for(const columns of [10,11,20,21])for(const rows of [8,9,16,17])for(const reverse of [false,true]){
  const material=new T.MeshStandardMaterial()
  const g=panelGrid(columns,rows,(u,v)=>[u*.16,v*.15,.004*Math.max(0,1-Math.abs(v-.5)*6)*Math.exp(-((u-.6)**2)/.07)],reverse)
  const mesh=new T.Mesh(g,material),initial=g.index.count
  const n=g.attributes.position.count,carbon=new Uint8Array(n)
  for(let i=0;i<n;i++)carbon[i]=i%(columns+1)<3+Math.floor(i/(columns+1))%2?255:0
  g.setAttribute('panelCarbon',new T.BufferAttribute(carbon,1,true))
  const old=g.index.array
  simplifyPanel(mesh)
  const packed=g.index.array,links=new Map()
  assert.ok(g.index.count<initial)
  for(let i=0;i<packed.length;i+=3){
    const a=packed[i],b=packed[i+1],c=packed[i+2],w=columns+1
    const cross=(b%w-a%w)*(Math.floor(c/w)-Math.floor(a/w))-(c%w-a%w)*(Math.floor(b/w)-Math.floor(a/w))
    assert.ok(cross>0)
    for(let j=0;j<3;j++){
      const from=packed[i+j],to=packed[i+(j+1)%3],opposite=to*n+from
      assert.ok(from<n&&!links.has(from*n+to))
      if(links.has(opposite))links.delete(opposite)
      else links.set(from*n+to,true)
      edges++
    }
  }
  assert.equal(links.size,(columns+rows)*2)
  // Interpolate the original and compacted carbon tags at every lattice
  // point and diagonal crossing. This catches a texture seam moving despite
  // an unchanged shell outline.
  function field(index){
    const width=columns*2+1,values=new Int16Array(width*(2*rows+1)).fill(-1)
    const east=id=>id%(columns+1)*2,up=id=>Math.floor(id/(columns+1))*2
    for(let k=0;k<index.length;k+=3){
      const a=index[k],b=index[k+1],c=index[k+2]
      const u=east(b)-east(a),v=up(b)-up(a),p=east(c)-east(a),q=up(c)-up(a)
      const area=u*q-v*p
      for(let x=Math.min(0,u,p);x<=Math.max(0,u,p);x++)for(let y=Math.min(0,v,q);y<=Math.max(0,v,q);y++){
        const r=(x*q-y*p)/area,s=(y*u-x*v)/area
        if(r<0||s<0||r+s>1)continue
        values[(up(a)+y)*width+east(a)+x]=4*(carbon[a]*(1-r-s)+carbon[b]*r+carbon[c]*s)
      }
    }
    return values
  }
  assert.deepEqual(field(packed),field(old))
  const onBorder=id=>id<columns+1||id>=n-columns-1||id%(columns+1)===0||id%(columns+1)===columns
  for(const edge of links.keys()){
    const a=Math.floor(edge/n),b=edge%n
    assert.ok(onBorder(a)&&onBorder(b))
    assert.ok(Math.abs(a-b)===1||Math.abs(a-b)===columns+1)
  }
  for(const name of ['pod-floor','fender-mirror-seal']){
    g.setIndex(new T.BufferAttribute(old,1));mesh.name=name;simplifyPanel(mesh)
    assert.equal(g.index.count,initial)
  }
  material.transparent=true;mesh.name='';simplifyPanel(mesh)
  assert.equal(g.index.count,initial)
  patches++;g.dispose();material.dispose()
}
for(const count of [8,11,20,31,41,67,128])for(const shape of [0,1,2,3])for(const radial of [4,5,8]){
  const points=Array.from({length:count+1},(_,j)=>new T.Vector3(.13*Math.sin(shape*j/count),.009*Math.cos(shape*j/count),j*.005))
  if(shape===3)points[2].copy(points[1])
  const path=new T.CatmullRomCurve3(points),copy=path.clone()
  const tube=bodyTube(path,count,.006,radial),reference=new T.TubeGeometry(copy,count,.006,radial)
  assert.deepEqual(Array.from(path.getLengths()),copy.getLengths())
  const stride=radial+1,{position:p,normal:n,uv}=tube.attributes
  const row=i=>Math.round(uv.getX(i*stride)*count)
  assert.equal(row(0),0);assert.equal(row(tube.parameters.tubularSegments),count)
  for(let i=0;i<=tube.parameters.tubularSegments;i++){
    const current=row(i),last=i?row(i-1):current
    for(const [key,field,limit] of [['position',p,.000201],['normal',n,.008001]]){
      const original=reference.attributes[key]
      for(let col=0;col<=radial;col++){
        const truePoint=j=>new T.Vector3().fromBufferAttribute(original,j*stride+col)
        const at=j=>new T.Vector3().fromBufferAttribute(field,j*stride+col)
        assert.deepEqual(at(i),truePoint(current))
        for(let j=last+1;j<current;j++){
          const gap=at(i-1).lerp(at(i),(j-last)/(current-last)).distanceTo(truePoint(j))
          assert.ok(gap<=limit)
          if(key==='position')peak=Math.max(peak,gap)
          else peakNormal=Math.max(peakNormal,gap)
        }
      }
    }
    stations++
  }
  if(radial===4)assert.equal(tube.index.count,reference.index.count)
  saved+=(reference.index.count-tube.index.count)/3
  tubes++;tube.dispose();reference.dispose()
}
assert.ok(saved>0)
console.log({patches,edges,tubes,stations,saved,peakMm:peak*1000,peakNormal})

