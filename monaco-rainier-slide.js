import {BufferAttribute,BufferGeometry,Color,ShapeUtils,Vector2} from 'three'

// Monaco's municipality publishes the 45 m length. The grade, cross-section,
// location and mount spacing here are inferred to fit the existing pool deck.
export const rainierFlumeLength=45
export const rainierFlumeStart=6.23
export const rainierFlumeEnd=.446
export const rainierFlumeAcross=-11.63
const drop=rainierFlumeStart-rainierFlumeEnd
const grade=t=>.18+.82*6*t*(1-t)

function arcLength(run){
  const n=64
  let sum=0
  for(let i=0;i<=n;i++)sum+=(i===0||i===n?1:i%2?4:2)*Math.hypot(run,drop*grade(i/n))
  return sum/(3*n)
}
function solveRun(){
  let min=0,max=rainierFlumeLength
  for(let i=0;i<38;i++){
    const mid=(min+max)/2
    if(arcLength(mid)>rainierFlumeLength)max=mid
    else min=mid
  }
  return (min+max)/2
}
const run=solveRun()

export function rainierFlumePoint(t){
  const blend=.18*t+.82*t*t*(3-2*t)
  return {ahead:run*(t-.5),floor:rainierFlumeStart-drop*blend}
}

// A closed fibreglass cross-section with an open top, rounded returns and
// a central floor. The inner faces and exterior share a single draw.
const profile=[
  [-.66,.52,0x5ab3c9],[-.61,.568,0xd3f7f7],[-.55,.54,0xc5eff0],[-.506,.35,0x94dce6],
  [-.431,.139,0x8cd6e2],[-.323,.031,0x95dfeb],[-.199,0,0xa3e4ec],[0,0,0xa3e4ec],
  [.199,0,0xa3e4ec],[.323,.031,0x95dfeb],[.431,.139,0x8cd6e2],[.506,.35,0x94dce6],
  [.55,.54,0xc5eff0],[.61,.568,0xd3f7f7],[.66,.52,0x5ab3c9],[.599,.30,0x4c9eba],
  [.504,.075,0x4999b4],[.373,-.046,0x3289a8],[.218,-.079,0x3184a3],[0,-.079,0x3084a0],
  [-.218,-.079,0x3184a3],[-.373,-.046,0x3289a8],[-.504,.075,0x4999b4],[-.599,.30,0x4c9eba]
]
const outline=profile.map(([x,y])=>new Vector2(x,y))
const capTriangles=ShapeUtils.triangulateShape(outline,[])

export function rainierFlumeGeometry(detail){
  const sections=detail?96:28,stride=profile.length
  const position=[],color=[],index=[]
  const palette=profile.map(([, ,tint])=>new Color(tint))
  const capColor=new Color(0x4999b4)
  function appendRing(t,cap){
    const {ahead,floor}=rainierFlumePoint(t)
    const taper=t>.83?1+.082*((t-.83)/.17)**2:1
    for(let k=0;k<stride;k++){
      const [x,y]=profile[k],shade=cap?capColor:palette[k]
      // The scenery batch uses +ahead for placement and -Z for local forward.
      position.push(x*taper,floor+y,-ahead)
      color.push(shade.r,shade.g,shade.b)
    }
  }
  for(let i=0;i<=sections;i++)appendRing(i/sections,false)
  for(let i=0;i<sections;i++)for(let k=0;k<stride;k++){
    const a=i*stride+k,b=i*stride+(k+1)%stride
    index.push(a,b,b+stride,a,b+stride,a+stride)
  }
  for(const t of [0,1]){
    const base=position.length/3
    appendRing(t,true)
    for(const [a,b,c] of capTriangles){
      const u=outline[a],v=outline[b],w=outline[c]
      const ccw=(v.x-u.x)*(w.y-u.y)>(v.y-u.y)*(w.x-u.x)
      if(ccw===(t===0))index.push(base+a,base+b,base+c)
      else index.push(base+a,base+c,base+b)
    }
  }
  const geometry=new BufferGeometry()
  geometry.name='monaco-rainier-flume'
  geometry.setAttribute('position',new BufferAttribute(new Float32Array(position),3))
  geometry.setAttribute('color',new BufferAttribute(new Float32Array(color),3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

export function rainierFlumeSupports(detail){
  // A saddle across each pair of steel posts reaches the flume's underside.
  const stations=detail?[.095,.195,.295,.395,.495,.595,.695,.795,.895]:[.095,.295,.495,.695,.895]
  return stations.map(t=>({...rainierFlumePoint(t),t}))
}
