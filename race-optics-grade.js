import {DataTexture,DataUtils,HalfFloatType,LinearFilter,RGBAFormat} from 'three'

export const gradeSize=16
export const gradeSpan=5
const tint={warm:[.62,.025,-.42],cool:[-.24,.085,.27],contrast:[0,0,0]}

export function gradeGain(style,r,g,b){
  const values=[r,g,b],l=.2126*r+.7152*g+.0722*b
  const profile=tint[style]
  const strength=4*l*(1-l)
  return values.map((u,i)=>{
    const curve=style==='contrast'?(l-.52)*.72+(u-l)*.42:(profile?.[i]??0)*(.5+.5*l)
    return 2**(strength*curve)
  })
}

export function colourTable(style){
  const n=gradeSize,edge=n-1,data=new Uint16Array(n**3*4)
  for(let z=0;z<n;z++)for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const gain=gradeGain(style,x/edge,y/edge,z/edge)
    const index=(x+z*n+y*n*n)*4
    for(let i=0;i<3;i++)data[index+i]=DataUtils.toHalfFloat(gain[i])
    data[index+3]=DataUtils.toHalfFloat(1)
  }
  const lut=new DataTexture(data,n*n,n,RGBAFormat,HalfFloatType)
  lut.minFilter=lut.magFilter=LinearFilter;lut.needsUpdate=true
  return lut
}

// Logarithmic coordinates cover the dark road and cover highlights up to
// 31 linear units. A gain is applied to the original value so wider HDR
// values retain their order instead of flattening against the LUT boundary.
export const gradeLookup=
  'var c:vec3f=max(rgb,vec3f(0.));var coord:vec3f=clamp(log2(vec3f(1.)+c)/'+gradeSpan+'.,vec3f(0.),vec3f(1.))*'+(gradeSize-1)+'.;'+
  'var base:vec2f=(coord.xy+vec2f(.5))/vec2f('+(gradeSize*gradeSize)+'.,'+gradeSize+'.);'+
  'var floorSlice:f32=floor(coord.z);var ceilSlice:f32=min(floorSlice+1.,'+(gradeSize-1)+'.);'+
  'var uvA:vec2f=base+vec2f(floorSlice/'+gradeSize+'.,0.);var uvB:vec2f=base+vec2f(ceilSlice/'+gradeSize+'.,0.);'+
  'var gain:vec3f=mix(READ(lutTex,uvA,0.).rgb,READ(lutTex,uvB,0.).rgb,fract(coord.z));'+
  'var protection:f32=1.-smoothstep(3.5,24.,max(max(c.r,c.g),c.b));rgb=c*mix(vec3f(1.),gain,protection);'
