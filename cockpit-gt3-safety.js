import * as T from 'three'

function band(material,radius){
  const ring=new T.TorusGeometry(radius,.0021,6,18)
  ring.rotateX(Math.PI/2)
  return new T.Mesh(ring,material)
}

export function gt3FireBottle({red,hardware,black,lettering}){
  const bottle=new T.Group();bottle.name='gt3-fire-bottle'
  bottle.position.set(.437,-.293,-.122);bottle.rotation.z=-.12
  const cylinder=new T.Mesh(new T.CylinderGeometry(.032,.036,.238,16,3),red)
  cylinder.position.y=-.007;bottle.add(cylinder)
  const neck=new T.Mesh(new T.CylinderGeometry(.015,.018,.025,12),hardware)
  neck.position.y=.125;bottle.add(neck)
  const cap=new T.Mesh(new T.CylinderGeometry(.018,.018,.008,12),black)
  cap.position.y=.142;bottle.add(cap)
  for(const y of [-.083,.07]){
    const clamp=band(hardware,.038)
    clamp.position.y=y;bottle.add(clamp)
  }
  const release=new T.Mesh(new T.BoxGeometry(.015,.025,.006,2,2,1),hardware)
  release.position.set(0,.143,.015);release.rotation.z=.22;bottle.add(release)
  const tag=new T.Mesh(new T.BoxGeometry(.044,.068,.0016,2,2,1),lettering)
  tag.position.set(0,-.004,.034);tag.rotation.z=.12;bottle.add(tag)
  const strap=new T.Mesh(new T.BoxGeometry(.006,.187,.004),black)
  strap.position.set(0,-.007,.038);strap.rotation.z=.12;bottle.add(strap)
  const foot=new T.Mesh(new T.BoxGeometry(.08,.008,.052,2,1,2),black)
  foot.position.set(0,-.131,0);bottle.add(foot)
  return bottle
}
