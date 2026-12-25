import {BufferAttribute,Matrix4} from 'three'
const identity=new Matrix4()

// Pair adjacent cells across a strip. Only its interior middle vertices B,E
// can be removed. Keep every perimeter vertex and the original diagonal on
// unchanged cells. For the other cases the only new error maxima are at the
// removed vertex and the midpoint where the old and new diagonals cross.
// A--B--C      A-----C      A--B--C      A-----C
// |  |  |  ->  |  /  |  or  | / \ |  or  | / \ |
// D--E--F      D-----F      D-----F      D--E--F
function closePair(buffer,a,b,c,d,error){
  a*=3;b*=3;c*=3;d*=3
  return Math.abs(buffer[a]+buffer[b]-buffer[c]-buffer[d])<=error&&
    Math.abs(buffer[a+1]+buffer[b+1]-buffer[c+1]-buffer[d+1])<=error&&
    Math.abs(buffer[a+2]+buffer[b+2]-buffer[c+2]-buffer[d+2])<=error
}
function flat(p,n,carbon,a,b,c,d){
  return (!carbon||carbon[a]+carbon[b]===carbon[c]+carbon[d])&&
    closePair(p,a,b,c,d,.00021)&&closePair(n,a,b,c,d,.009)
}
function midpoint(p,n,carbon,a,b,c){
  if(!flat(p,n,carbon,a,c,b,b))return false
  const x=p[3*a]-p[3*c],y=p[3*a+1]-p[3*c+1],z=p[3*a+2]-p[3*c+2]
  return x*x+y*y+z*z<=.045**2
}
function triangle(output,index,a,b,c,vertical){
  output[index]=a
  output[index+1]=vertical?c:b
  output[index+2]=vertical?b:c
  return index+3
}

export function simplifyPanel(mesh){
  const {geometry,material}=mesh
  const columns=geometry.userData.gridColumns
  if(!columns||!geometry.index||material.transparent||!material.isMeshStandardMaterial||
    !mesh.matrix.equals(identity)||mesh.name.startsWith('pod-')||mesh.name.startsWith('fender-mirror'))return
  const {position,normal,panelCarbon}=geometry.attributes
  const p=position.array,n=normal.array,carbon=panelCarbon?.array
  const rows=position.count/columns,source=geometry.index.array
  if(columns<3||rows<3||source.length<144||source.length!==(columns-1)*(rows-1)*6||
    Object.keys(geometry.attributes).length!==(carbon?3:2))return
  const vertical=rows>columns,step=vertical?columns:1,next=vertical?1:columns
  const width=vertical?rows:columns,height=vertical?columns:rows
  const reverse=source[2]===columns
  const remove=new Uint8Array(position.count)
  let saved=0
  for(let x=0;x<width-2;x+=2){
    for(let y=1;y<height-1;y++){
      const a=x*step+y*next,b=a+step,c=b+step
      if(!midpoint(p,n,carbon,a,b,c))continue
      // If only one vertex drops out, exactly one cell flips its diagonal.
      const first=reverse?b:a,last=reverse?a:b
      if(!flat(p,n,carbon,first,first+step-next,first+step,first-next)||
        !flat(p,n,carbon,last,last+step+next,last+step,last+next))continue
      if(remove[b-next]){
        const left=reverse?c-next:a-next,right=reverse?a:c
        if(!flat(p,n,carbon,left,right,b,b-next))continue
      }
      remove[b]=1;saved++
    }
  }
  if(!saved)return
  const output=new source.constructor(source.length-saved*6)
  let cursor=0
  for(let y=0;y<height-1;y++)for(let x=0;x<width-1;x+=2){
    const a=x*step+y*next,b=a+step,c=b+step,d=a+next,e=b+next,f=c+next
    if(x+2>=width||!remove[b]&&!remove[e]){
      for(let cell=0;cell<(x+2>=width?1:2);cell++){
        const offset=(vertical?(x+cell)*(columns-1)+y:y*(columns-1)+x+cell)*6
        for(let i=offset;i<offset+6;i++)output[cursor++]=source[i]
      }
    }else if(remove[b]&&remove[e]){
      cursor=triangle(output,cursor,a,c,reverse?d:f,vertical)
      cursor=triangle(output,cursor,reverse?d:f,reverse?c:d,reverse?f:a,vertical)
    }else if(remove[b]){
      cursor=triangle(output,cursor,a,c,e,vertical)
      cursor=triangle(output,cursor,a,e,d,vertical)
      cursor=triangle(output,cursor,c,f,e,vertical)
    }else{
      cursor=triangle(output,cursor,a,b,d,vertical)
      cursor=triangle(output,cursor,b,f,d,vertical)
      cursor=triangle(output,cursor,b,c,f,vertical)
    }
  }
  geometry.setIndex(new BufferAttribute(output,1))
}

