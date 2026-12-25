import {BufferGeometry,Float32BufferAttribute,Vector3,Vector4} from 'three'
import {NURBSSurface} from 'three/addons/curves/NURBSSurface.js'

// Coordinates relative to the post roof centre. The two end posts carry a
// bowed sheet with a swept front eave and a rolled drip edge. The position
// at the rear is pinned to the old wall so the antennas still pass through.
function shelter(){
  const stations=[[-1.835,0,1],[-1.81,.086,.82],[-1.54,.106,1],[0,.263,1.12],
    [1.54,.106,1],[1.81,.086,.82],[1.835,0,1]]
  const sections=[[-1.448,.007,.34,1],[-1.214,.015,.56,.98],[-.147,.044,.94,1],
    [.919,.089,1,1],[1.424,.105,.91,.94],[1.568,.071,.79,.83],[1.575,-.029,.72,1]]
  const controls=stations.map(([x,arch,wx])=>sections.map(([z,y,rise,wz])=>
    new Vector4(x,y+rise*arch,z+Math.max(z,0)*arch*.235,wx*wz)))
  return new NURBSSurface(3,3,[0,0,0,0,.13,.5,.87,1,1,1,1],
    [0,0,0,0,.31,.7,.94,1,1,1,1],controls)
}

function patch(parts,shade,across,along,sample,reverse=false){
  const positions=[],indices=[],stride=across+1
  for(let j=0;j<=along;j++)for(let i=0;i<=across;i++){
    const point=sample(i/across,j/along)
    positions.push(point.x,point.y,point.z)
    if(!i||!j)continue
    const d=j*stride+i,b=d-stride,a=b-1,c=d-1
    if(reverse)indices.push(a,b,c,b,d,c)
    else indices.push(a,c,b,b,c,d)
  }
  const panel=new BufferGeometry()
  panel.setAttribute('position',new Float32BufferAttribute(positions,3))
  panel.setIndex(indices)
  panel.computeVertexNormals()
  parts.piece(panel,shade,0,3.364,.011,1,1,1)
  panel.dispose()
}

// Bake into the existing instanced post geometry. No new material, draw
// call, texture or per-frame work in either the WebGL or WebGPU renderer.
export function marshalCanopy(parts,quality,ink,orange,white){
  const sheet=shelter(),fine=quality>=2
  const n=fine?20:12,m=fine?12:8
  const point=new Vector3(),thickness=.125
  const sample=(u,v,down=0)=>{
    sheet.getPoint(u,v,point)
    point.y-=down
    return point
  }
  patch(parts,0xd2d6d6,n,m,(u,v)=>sample(u,v))
  patch(parts,ink,n,m,(u,v)=>sample(u,v,thickness),true)
  for(const side of [0,1]){
    patch(parts,0x929da3,m,1,(v,h)=>sample(side,v,h*thickness),side===1)
    patch(parts,side?orange:ink,n,1,(u,h)=>sample(u,side,h*thickness),side===0)
  }
  if(!fine)return
  // Folded standing seams follow the actual skin all the way to the lip.
  // Their outer points sit below the sheet to close the seam at any angle.
  for(let rib=1;rib<14;rib++){
    const centre=.13+.74*rib/14
    patch(parts,white,2,m,(u,v)=>sample(centre+(u-.5)*.006,v,u===.5?-.024:.003))
  }
}
