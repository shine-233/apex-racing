import assert from 'node:assert/strict'
import * as T from 'three'
import {wingPin,wingSleeve,wingReturnLine} from '../formula-wing-joints.js'

const titanium=new T.MeshStandardMaterial(),carbon=new T.MeshStandardMaterial()
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,String(a)+' should equal '+String(b))
for(const legacy of [true,false]){
  const body=new T.Group(),hinge=new T.Group()
  const eye=new T.Vector3(0,legacy?.945:.928,2.636)
  const mount=new T.Vector3(0,.924,2.481)
  const length=mount.distanceTo(eye)
  hinge.position.set(0,legacy?.94:.933,2.725)
  wingPin(body,eye,{titanium,carbon})
  for(const part of [...body.children]){
    part.position.sub(hinge.position);hinge.add(part)
  }
  body.add(hinge)
  const sleeve=new T.Mesh(new T.CylinderGeometry(.014,.014,length),carbon)
  wingSleeve(sleeve,length)
  body.add(sleeve)
  sleeve.scale.y=.078/length
  const pin=hinge.getObjectByName('drs-pin')
  const moving=new T.Group()
  body.add(moving)
  const swivel=wingReturnLine(body,moving,mount,{titanium,black:carbon})
  const hose=moving.getObjectByName('drs-hose'),hoseGeometry=hose.geometry
  const fixed=body.getObjectByName('drs-fixed-union'),union=moving.getObjectByName('drs-sleeve-union')
  const originalLength=hoseGeometry.parameters.path.getLength()
  assert.equal(hinge.children.filter(mesh=>mesh.name==='drs-washer').length,2)
  for(const trim of [0,.35,.99,1,.71,0]){
    hinge.rotation.x=trim*(legacy?.316:.309)
    const pivot=eye.clone().sub(hinge.position).applyQuaternion(hinge.quaternion).add(hinge.position)
    const axis=pivot.clone().sub(mount).normalize()
    sleeve.position.copy(mount).addScaledVector(axis,.039)
    sleeve.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),axis)
    swivel(axis)
    body.updateMatrixWorld(true)
    const start=hose.localToWorld(hoseGeometry.parameters.path.getPoint(0))
    const termination=hose.localToWorld(hoseGeometry.parameters.path.getPoint(1))
    near(start.distanceTo(fixed.localToWorld(new T.Vector3(0,.005,0))),0)
    near(termination.distanceTo(union.localToWorld(new T.Vector3(0,.008,0))),0)
    near(termination.distanceTo(mount.clone().addScaledVector(axis,.051).add(new T.Vector3(.02,0,0))),0)
    assert.equal(hose.geometry,hoseGeometry)
    near(hoseGeometry.parameters.path.getLength(),originalLength)
    for(const side of [-1,1]){
      const tip=pin.localToWorld(new T.Vector3(0,side*.021,0))
      near(tip.x,side*.021);near(tip.y,pivot.y);near(tip.z,pivot.z)
    }
    const end=sleeve.localToWorld(new T.Vector3(0,.5*length,0))
    near(end.distanceTo(mount),.078)
    assert.ok(end.distanceTo(pivot)>.02)
    const atBore=new T.Raycaster(end.clone().addScaledVector(axis,.01).add(new T.Vector3(.003,0,0)),axis.clone().negate())
    const bottom=atBore.intersectObject(sleeve)[0]
    assert.ok(bottom&&bottom.distance>.0219,'sleeve must be hollow at rod entry')
  }
}
