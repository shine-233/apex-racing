import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

function tube(points,radius,segments=8){
  return new T.TubeGeometry(new T.CatmullRomCurve3(points.map(point=>new T.Vector3(...point))),Math.max(4,points.length*4),radius,segments,false)
}

function pad(width,height,depth,bevel=0.004){
  return new RoundedBoxGeometry(width,height,depth,1,bevel)
}

// Driver seat is centred on the vehicle axis. The back leans rearward by
// seven degrees and leaves the forward sightline clear of the console.
export function gt3BucketSeat({rs=false,carbon,lining,strap,hardware}){
  const shell=new T.Group();shell.name='gt3-bucket-seat'
  const shellShape=new T.Shape()
  shellShape.moveTo(-.213,-.38);shellShape.lineTo(-.232,-.21)
  shellShape.quadraticCurveTo(-.224,.07,-.169,.176)
  shellShape.quadraticCurveTo(0,.229,.169,.176)
  shellShape.quadraticCurveTo(.224,.07,.232,-.21)
  shellShape.lineTo(.213,-.38);shellShape.quadraticCurveTo(0,-.424,-.213,-.38)
  // Keep the upholstered face aft of the entire eye travel (+120 mm).
  const body=new T.ExtrudeGeometry(shellShape,{depth:.108,bevelEnabled:true,bevelThickness:.008,bevelSize:.009,bevelSegments:2})
  body.translate(0,0,.116)
  shell.add(new T.Mesh(body,carbon))
  const cushion=new T.Mesh(pad(.34,.073,.38,.009),lining)
  cushion.position.set(0,-.353,-.074);cushion.rotation.x=-.09;shell.add(cushion)
  for(const side of [-1,1]){
    const bolster=new T.Mesh(pad(.095,.24,.32,.013),lining)
    bolster.position.set(side*.177,-.227,-.043);bolster.rotation.z=-side*.16
    shell.add(bolster)
    const edge=new T.Mesh(tube([
      [side*.207,-.37,.105],[side*.225,-.28,.105],[side*.22,-.13,.105],[side*.177,.12,.105]
    ],.006,7),strap)
    shell.add(edge)
  }
  // Two shoulder straps cross towards the buckle. The short reverse run at
  // each shoulder gives the belt a visible fold around the harness aperture.
  for(const side of [-1,1]){
    shell.add(new T.Mesh(tube([
      [side*.106,.116,.104],[side*.124,.064,.088],[side*.074,-.046,.061],[side*.028,-.274,-.166]
    ],.0062,7),strap))
    shell.add(new T.Mesh(tube([
      [side*.166,.087,.105],[side*.171,.039,.104],[side*.13,-.039,.106]
    ],.0042,6),strap))
    const ring=new T.Mesh(new T.TorusGeometry(.014,.0026,6,18),hardware)
    ring.position.set(side*.13,.11,.096);ring.rotation.x=Math.PI/2;shell.add(ring)
  }
  // Lap belts run outboard to the lower shell anchors and meet the central
  // latch above the cushion. The red cover stays distinct on RS.
  for(const side of [-1,1])shell.add(new T.Mesh(tube([
    [side*.203,-.287,-.008],[side*.15,-.301,-.06],[side*.052,-.325,-.129]
  ],.0062,7),strap))
  const buckle=new T.Group();buckle.name='gt3-harness-buckle';shell.add(buckle)
  const housing=new T.Mesh(pad(.044,.056,.023,.005),hardware)
  housing.position.set(0,-.282,-.158);housing.rotation.z=.06;buckle.add(housing)
  const release=new T.Mesh(new T.BoxGeometry(.024,.008,.026,2,1,2),rs?strap:hardware)
  release.position.set(0,-.281,-.174);buckle.add(release)
  const latch=new T.Mesh(new T.TorusGeometry(.0105,.0015,6,16),hardware)
  latch.position.set(0,-.306,-.173);latch.rotation.x=Math.PI/2;buckle.add(latch)
  // A compact head-rest pad and two upper slots anchor the belts visually.
  const headrest=new T.Mesh(pad(.206,.082,.034,.007),lining)
  headrest.position.set(0,.117,.092);headrest.rotation.x=-.08;shell.add(headrest)
  for(const side of [-1,1]){
    const slot=new T.Mesh(new T.BoxGeometry(.026,.062,.004,2,2,1),carbon)
    slot.position.set(side*.112,.109,.106);slot.rotation.z=side*.1;shell.add(slot)
  }
  shell.position.set(0,-.002,.082)
  shell.rotation.x=7*Math.PI/180
  return shell
}
