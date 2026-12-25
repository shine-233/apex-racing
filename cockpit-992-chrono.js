import {ExtrudeGeometry,LatheGeometry,Shape,Vector2} from 'three'

// The lathe starts at six o'clock after rotating its axis towards the driver.
// Leave the underside open and tuck each surface under its Blender counterpart.
function shell(profile,hood=false){
  const arc=hood?Math.PI+.30:Math.PI*2
  const section=profile.map(([r,z])=>new Vector2(r*.001,z*.001))
  section.push(section[0].clone())
  return new LatheGeometry(section,hood?40:64,hood?Math.PI-arc/2:0,arc).rotateX(Math.PI/2)
}

export function chrono992(){
  const visor=shell([[47.8,-32],[48.8,-20],[49.2,28],[49.2,47],[48.7,50.3],
    [47.1,52],[46.3,51.8],[45.9,49.6],[46.1,41],[46.1,-32]],true)
  const shadow=shell([[46.3,40],[46.3,50.4],[45.4,51.3],[45.1,50.6],[45.1,42]],true)
  const ring=shell([[44.8,39.5],[44.8,41.5],[44.4,42.7],[43,43.8],[41,43.9],[40.9,40]])
  const lip=shell([[41.5,43.2],[41.3,44.2],[40.6,44.9],[39.9,44.8],[39.6,44.2],[39.6,43.2]])
  const gasket=shell([[39.5,44.1],[39.4,45.3],[38.8,45.8],[37.6,45.95],[37.4,45.7],[37.4,44.1]])
  // Brace the flanks below the overhang. The feet meet the curved plinth
  // without extending above the upper edge of the visor or into the dial.
  const supports=[-1,1].map(side=>{
    const points=[[47.4,-6],[49.3,-11],[53.1,-26],[60.7,-36],[63.8,-39],
      [52.7,-39],[46.4,-21],[45,-8]].map(([x,y])=>new Vector2(side*x*.001,y*.001))
    const support=new ExtrudeGeometry(new Shape(points),{depth:.077,bevelEnabled:true,
      bevelThickness:.001,bevelSize:.00044,bevelSegments:2})
    support.translate(0,0,-.036)
    const {position,uv}=support.attributes
    for(let i=0;i<position.count;i++)uv.setXY(i,uv.getX(i)*9,uv.getY(i)*9)
    return support
  })
  return {visor,shadow,ring,lip,gasket,supports}
}
