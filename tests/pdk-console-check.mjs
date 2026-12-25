import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {dialSurfaces,mountConsoleControls,mountConsoleAir,mountIgnition,drsGuard,mountThumbRoller} from '../pdk-console.js'

test('A fluted grip, thin bezel and domed control face share a dial axis',()=>{
  const {mount,band,bead,face}=dialSurfaces()
  const parts=[mount,band,bead,face].map(g=>new T.Mesh(g))
  const ray=(x,y)=>new T.Raycaster(new T.Vector3(x,y,.03),new T.Vector3(0,0,-1))
  assert.equal(ray(.002,0).intersectObjects(parts)[0].object.geometry,face)
  assert.equal(ray(.00983,0).intersectObjects(parts)[0].object.geometry,bead)
  assert.equal(ray(.0118,0).intersectObjects(parts)[0].object.geometry,mount)
  assert.equal(ray(.0124,0).intersectObjects(parts).length,0)
  const distance=angle=>new T.Raycaster(new T.Vector3(.03*Math.sin(angle),-.03*Math.cos(angle),.013),new T.Vector3(-Math.sin(angle),Math.cos(angle),0)).intersectObject(parts[1])[0].distance
  for(let i=0;i<30;i++){
    const peak=distance((2*i+.97)*Math.PI/30),valley=distance((2*i+.03)*Math.PI/30)
    assert.ok(valley-peak>.00045)
  }
  for(const {geometry} of parts)geometry.dispose()
})

test('The central hazard inscription remains clear of the rocker bank',()=>{
  const root=new T.Group()
  const add=(parent,g,material,x,y,z)=>{
    const mesh=new T.Mesh(g,material);mesh.position.set(x,y,z);parent.add(mesh);return mesh
  }
  const pad=(parent,m,x,y,z,w,h,d)=>add(parent,new T.BoxGeometry(w,h,d),m,x,y,z)
  const materials=[0,1,2].map(()=>new T.MeshBasicMaterial())
  mountConsoleControls(root,pad,add,...materials)
  root.updateMatrixWorld(true)
  const hit=(x,y)=>new T.Raycaster(new T.Vector3(x,y,.03),new T.Vector3(0,0,-1)).intersectObjects(root.children)[0]
  for(const x of [-.008,0,.008])assert.ok(hit(x,-.082).point.z<.017)
  for(const x of [-.111,.111])assert.ok(hit(x,-.07665).point.z>.0185)
  for(const mesh of root.children)mesh.geometry.dispose()
  for(const material of materials)material.dispose()
})

test('The 992 switch retains its mounting centre, start mark and inset dial',()=>{
  const root=new T.Group(),materials=[0,1,2,3].map(()=>new T.MeshBasicMaterial())
  const add=(parent,g,m,x=0,y=0,z=0)=>{
    const part=new T.Mesh(g,m);part.position.set(x,y,z);parent.add(part);return part
  }
  const pad=(parent,m,x,y,z,w,h,d)=>add(parent,new T.BoxGeometry(w,h,d),m,x,y,z)
  const mount=mountIgnition(root,pad,add,...materials)
  assert.deepEqual(mount.position.toArray(),[-.252,-.277,-.565])
  root.updateMatrixWorld(true)
  const hit=(x,y)=>{
    const origin=mount.localToWorld(new T.Vector3(x,y,.06))
    const direction=new T.Vector3(0,0,-1).transformDirection(mount.matrixWorld)
    return new T.Raycaster(origin,direction).intersectObjects(mount.children)[0]
  }
  assert.ok(hit(0,0).distance<.026)
  assert.equal(hit(.0272,.00001).object.material,materials[2])
  assert.equal(hit(.02438*Math.sin(1.52),.02438*Math.cos(1.52)).object.material,materials[3])
  assert.equal(hit(.034,0),undefined)
  for(const part of mount.children)part.geometry.dispose()
  for(const material of materials)material.dispose()
})



test('The DRS guard leaves room for the moving key and its indicator',()=>{
  const {rim,hood}=drsGuard(),parts=[new T.Mesh(rim),new T.Mesh(hood)]
  const hit=(x,y)=>new T.Raycaster(new T.Vector3(x*.001,y*.001,.035),new T.Vector3(0,0,-1)).intersectObjects(parts)[0]
  for(let angle=0;angle<2*Math.PI;angle+=.05){
    assert.equal(hit(6.4*Math.cos(angle),11.5+6.4*Math.sin(angle)),undefined)
  }
  for(const side of [-1,1]){
    assert.equal(hit(16*side,.1).object.geometry,rim)
    assert.equal(hit(14.5*side,0),undefined)
    assert.equal(hit(8*side,8.2).object.geometry,rim)
    assert.equal(hit(9*side,-8.2).object.geometry,rim)
    assert.equal(hit(10*side,7),undefined)
  }
  assert.equal(hit(.1,18.75).object.geometry,hood)
  rim.dispose();hood.dispose()
})



test('Left and right thumb rollers follow the same circular knurl and have dual bearing supports',()=>{
  const wheel=new T.Group(),materials=[0,1,2].map(()=>new T.MeshBasicMaterial())
  const add=(parent,g,m,x,y,z)=>{
    const part=new T.Mesh(g,m);part.position.set(x,y,z);parent.add(part);return part
  }
  const pad=(parent,m,x,y,z,w,h,d)=>add(parent,new T.BoxGeometry(w,h,d),m,x,y,z)
  for(const side of [-1,1])mountThumbRoller(wheel,side,pad,add,...materials)
  wheel.updateMatrixWorld(true)
  for(const side of [-1,1]){
    function hit(angle,offset=0){
      const dir=new T.Vector3(0,Math.sin(angle),Math.cos(angle))
      const origin=new T.Vector3(.129*side+offset,0,.0136).addScaledVector(dir,.03)
      return new T.Raycaster(origin,dir.negate()).intersectObjects(wheel.children)[0]
    }
    for(let i=-5;i<=5;i++){
      assert.equal(hit(i*Math.PI/14).object.material,materials[1])
      if(i<5)assert.equal(hit((i+.5)*Math.PI/14).object.material,materials[0])
    }
    for(const offset of [-.00541,.00541])assert.equal(hit(0,offset).object.material,materials[2])
  }
  for(const part of wheel.children)part.geometry.dispose()
  for(const material of materials)material.dispose()
})

test('The dashboard outlets have a continuous divider, visible grip ribs and open slat spacing',()=>{
  const root=new T.Group(),materials=[0,1,2].map(()=>new T.MeshBasicMaterial())
  const pad=(parent,m,x,y,z,w,h,d)=>{
    const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),m)
    mesh.position.set(x,y,z);parent.add(mesh);return mesh
  }
  mountConsoleAir(root,pad,...materials)
  root.updateMatrixWorld(true)
  const hit=(x,y)=>new T.Raycaster(new T.Vector3(x,-.113+y,.03),new T.Vector3(0,0,-1)).intersectObjects(root.children)[0]
  assert.ok(hit(0,.012).point.z>.019)
  for(const x of [-.061,.061]){
    for(let i=-5;i<=5;i++)assert.equal(hit(x+i*.00194,0).object.material,materials[2])
    assert.equal(hit(x+.00097,0).object.material,materials[1])
    assert.equal(hit(x+.025,.0105).object.material,materials[0])
    assert.equal(hit(x+.025,.014).object.material,materials[2])
  }
  for(const mesh of root.children)mesh.geometry.dispose()
  for(const material of materials)material.dispose()
})


import {mountWheelDial} from '../pdk-console.js'

test('Each 992 dial has eleven detents, a clear button aperture and a fluted rim',()=>{
  const materials=[0,1,2].map(()=>new T.MeshBasicMaterial())
  const add=(parent,g,m,x=0,y=0,z=0)=>{
    const part=new T.Mesh(g,m);part.position.set(x,y,z);parent.add(part);return part
  }
  const pad=(parent,m,x,y,z,w,h,d)=>add(parent,new T.BoxGeometry(w,h,d),m,x,y,z)
  for(const redFace of [true,false]){
    const dial=new T.Group()
    mountWheelDial(dial,add,pad,...materials,redFace)
    dial.updateMatrixWorld(true)
    const hit=(x,y)=>new T.Raycaster(new T.Vector3(x,y,.044),new T.Vector3(0,0,-1)).intersectObjects(dial.children)[0]
    assert.equal(hit(0,0),undefined)
    assert.equal(hit(.01355,.00553),undefined)
    assert.equal(hit(.0163,0).object.material,materials[redFace?2:0])
    for(let i=-5;i<=5;i++){
      const a=i*Math.PI/7
      const tick=hit(-.02255*Math.sin(a),.02255*Math.cos(a))
      assert.equal(tick.object.material,materials[i?1:2])
      assert.ok(tick.point.z>.029)
    }
    const grip=dial.children[1].geometry.getAttribute('position')
    const peaks=new Set()
    for(let i=0;i<grip.count;i++){
      const x=grip.getX(i),y=grip.getY(i)
      if(Math.hypot(x,y)>.021)peaks.add(Math.round(Math.atan2(x,y)*34/Math.PI))
    }
    assert.equal(peaks.size,34)
    for(const part of dial.children)part.geometry.dispose()
  }
  for(const material of materials)material.dispose()
})
