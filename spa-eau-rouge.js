import * as T from 'three'
import {buildCircuitNormals} from './circuit-normals.js'
import {kerbDivisions,kerbProfile,roadHeight,shoulderLevel} from './surface.js'
import {raisedKerb} from './tyres.js'

// Keep the channel between the 1.05 m kerb toe and the 1.49 m white edge.
// It follows the apron triangles. The rubber scuffs follow the separate
// corrugated kerb triangles, including the high-detail quarter-panel rises.
export function addEauRougeShoulders(scene,path,settings){
  const {get,step,track}=path,wall=track.width+5.52,detail=settings.quality>.8
  const [,eau,climb,crest]=track.landmarks,divisions=kerbDivisions(track,settings.quality)
  const start=Math.floor((eau.entry-27)/step),end=Math.ceil((crest.exit+12)/step)
  const positions=[],colors=[],base=[],finish=[],color=new T.Color()
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),d=new T.Vector3()
  const p0=new T.Vector3(),p1=new T.Vector3(),hit=new T.Vector3()
  let side=1
  function point(target,p,margin,height){
    const across=side*((p.width??track.width)+margin)
    return target.set(p.x+p.rx*across,roadHeight(p,across,wall)+height,p.z+p.rz*across)
  }
  function vertex(u,v,lift){
    // The common edge connects the outer start to the inner end.
    if(u+v<=1)hit.copy(a).multiplyScalar(1-u-v).addScaledVector(b,u).addScaledVector(c,v)
    else hit.copy(d).multiplyScalar(u+v-1).addScaledVector(b,1-v).addScaledVector(c,1-u)
    positions.push(hit.x,hit.y+lift,hit.z)
    colors.push(Math.round(color.r),Math.round(color.g),Math.round(color.b))
  }
  function strip(indices,inside,outside,from,to,lift,paint,shade=1){
    const i=positions.length/3
    color.setHex(paint).multiplyScalar(65535*shade)
    vertex(inside,from,lift);vertex(outside,from,lift)
    vertex(inside,to,lift);vertex(outside,to,lift)
    if(side>0)indices.push(i,i+1,i+2,i+1,i+3,i+2)
    else indices.push(i,i+2,i+1,i+1,i+2,i+3)
  }
  function apron(indices,inner,outer,from,to,lift,paint,shade){
    strip(indices,inner/1.56,outer/1.56,from,to,lift,paint,shade)
  }
  function channel(index,low){
    const here=get(index),next=get(index+1)
    point(a,here,0,shoulderLevel);point(b,here,1.56,shoulderLevel)
    point(c,next,0,shoulderLevel);point(d,next,1.56,shoulderLevel)
    const tone=.83+.13*Math.sin(index*1.73+side)
    apron(base,1.066,1.47,0,1,.0027,0xb0aa98,tone)
    apron(base,1.202,1.262,0,1,.005,0x343833)
    if(!detail)return
    apron(finish,1.176,1.202,0,1,.005,0x979890)
    apron(finish,1.262,1.288,0,1,.005,0x656f6d)
    for(const span of [[1.066,1.202],[1.262,1.47]])apron(finish,...span,0,.008,.006,0x646258)
    // More frequent inlet covers in the compression, less on the climb.
    if((index-low)%(Math.abs(index-low)<8?3:9))return
    apron(finish,1.091,1.442,.312,.688,.007,0x81847f)
    apron(finish,1.122,1.411,.327,.673,.0085,0x252b2b)
    for(let rib=0;rib<12;rib++){
      const begin=.337+rib*.028
      apron(finish,1.116,1.416,begin,begin+.013,.01,0x777f7b)
    }
    apron(finish,1.249,1.281,.322,.677,.011,0x888e88)
  }
  function wear(index,apex){
    const here=get(index),next=get(index+1)
    if(!raisedKerb(track,here,(index+.5)*step,side))return
    const stress=1-T.MathUtils.smoothstep(Math.abs((index+.5)*step-apex),4,37)
    if(!stress)return
    function column(target,row,band){
      const [margin,height]=kerbProfile[band],v=row/divisions
      point(p0,here,margin,height);point(p1,next,margin,height)
      target.lerpVectors(p0,p1,v)
      target.y+=.008*Math.sin(v*2*Math.PI)
    }
    for(let row=0;row<divisions;row++){
      column(a,row,1);column(b,row,2);column(c,row+1,1);column(d,row+1,2)
      const phase=(index+row/divisions)*step
      const reach=.41+.21*Math.sin(phase*.19+side*.63)
      const shade=.95-.41*stress
      strip(finish,.71,.99,.046,.089,.0022,0x8e7963,shade)
      if(Math.cos(phase*5.34)>stress)continue
      const gap=.021+.043*Math.sin(phase*2.14)**2
      strip(finish,reach-gap,reach,.088,.86,.0026,0x55524b,shade)
      strip(finish,reach+.033,reach+.078,.22,.905,.0026,0x706855,shade)
    }
  }
  for(side of [-1,1]){
    let low=start,min=Infinity
    for(let i=start;i<=end;i++){
      const p=get(i),level=roadHeight(p,side*(p.width+1.232),wall)
      if(level<min){min=level;low=i}
    }
    for(let i=start;i<end;i++){
      channel(i,low)
      if(detail){
        const apex=side>0?climb.distance:i*step<climb.distance?eau.distance:crest.distance
        wear(i,apex)
      }
    }
  }
  const geometry=new T.BufferGeometry(),far=base.length
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Uint16BufferAttribute(colors,3,true))
  geometry.setIndex(base.concat(finish))
  buildCircuitNormals(geometry)
  geometry.computeBoundingSphere()
  const material=new T.MeshLambertMaterial({vertexColors:true,color:settings.wet?0xb9c1c2:0xffffff,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
  const mesh=new T.Mesh(geometry,material)
  mesh.name='spa-eau-rouge-drainage'
  mesh.receiveShadow=true
  scene.add(mesh)
  const {center,radius}=geometry.boundingSphere
  return sim=>{
    const d2=(center.x-sim.x)**2+(center.z-sim.z)**2
    mesh.visible=d2<(radius+345)**2
    if(!detail)return
    if(d2<(radius+79)**2)geometry.setDrawRange(0,geometry.index.count)
    else if(d2>(radius+98)**2)geometry.setDrawRange(0,far)
  }
}
