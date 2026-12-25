// Associate generated PMREM and cubemap targets with the original sky,
// without pulling the renderer or weather pipeline into CPU-only tools.
export const skySources=new WeakMap()
// Keep the derived hemisphere outside Texture.userData. Three serializes
// that object on every clone made for a PMREM or a background view.
export const skyHemispheres=new WeakMap()
export function environmentSource(texture){
  return skySources.get(texture)??texture
}

// Serialized into the standalone panorama worker too. Integrate the original
// sRGB bytes in linear light before canvas/PMREM upload. One sample per 16²
// texel stratum keeps even the larger hemisphere below ten thousand taps.
// In equirectangular coordinates dω = cos(elevation) dλ d(elevation).
export function projectSky(pixels,options){
  const {width,height,horizonColor,sunElevation}=options
  const half=height/2
  const east=Math.cos(sunElevation),up=Math.sin(sunElevation)
  const decode=x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4
  const linear=new Float32Array(256),azimuth=new Float32Array(width/16)
  for(let i=0;i<256;i++)linear[i]=decode(i/255)
  for(let i=0;i<azimuth.length;i++)azimuth[i]=Math.cos(((i+.5)/azimuth.length-.5)*2*Math.PI)
  const zenith=[0,0,0],circumsolar=[0,0,0],diffuse=[0,0,0]
  const horizon=[horizonColor.r,horizonColor.g,horizonColor.b].map(v=>decode(v/255))
  let dw=0,zw=0,sw=0
  for(let row=8;row<half;row+=16){
    const theta=Math.PI*(row+.5)/height
    const y=Math.cos(theta),flat=Math.sin(theta),weight=y*flat
    let index=(row*width+8)*4
    for(let i=0;i<azimuth.length;i++,index+=64){
      const sunDot=up*y+east*flat*azimuth[i]
      // Direct light is accounted for separately. Omit the solar core and
      // integrate the surrounding aureole over the 1.4° to 12° annulus.
      if(sunDot>.9997)continue
      const r=linear[pixels[index]],g=linear[pixels[index+1]],b=linear[pixels[index+2]]
      diffuse[0]+=weight*r;diffuse[1]+=weight*g;diffuse[2]+=weight*b;dw+=weight
      if(y>.9659){
        zenith[0]+=flat*r;zenith[1]+=flat*g;zenith[2]+=flat*b;zw+=flat
      }
      if(sunDot>.9781){
        circumsolar[0]+=flat*r;circumsolar[1]+=flat*g;circumsolar[2]+=flat*b;sw+=flat
      }
    }
  }
  for(let c=0;c<3;c++){
    // At night the whole solar annulus can fall below the horizon. A tiny
    // proxy map can also miss the zenith cap or contain no stratum centres.
    diffuse[c]=dw>0?diffuse[c]/dw:horizon[c]
    zenith[c]=zw>0?zenith[c]/zw:diffuse[c]
    circumsolar[c]=sw>0?circumsolar[c]/sw:up<=0?horizon[c]:diffuse[c]
  }
  if(options.wet){
    // Preserve linear energy in small bright edges on the wet road. Reduce
    // the final horizon-corrected hemisphere while its bytes are resident,
    // before the worker transfers its bitmap to a GPU-backed canvas.
    const cols=256,rows=64,span=width/cols
    const reduced=new Uint8Array(cols*rows*4),encode=new Uint8Array(4097)
    for(let i=0;i<=4096;i++){
      const v=i/4096
      encode[i]=Math.round(255*(v<=.0031308?v*12.92:1.055*v**(1/2.4)-.055))
    }
    const scale=4096/(span*span)
    for(let y=0,n=0;y<rows;y++)for(let x=0;x<cols;x++){
      let sr=0,sg=0,sb=0
      for(let v=0;v<span;v++){
        let p=((y*span+v)*width+x*span)*4
        for(let u=0;u<span;u++,p+=4){
          sr+=linear[pixels[p]];sg+=linear[pixels[p+1]];sb+=linear[pixels[p+2]]
        }
      }
      reduced[n++]=encode[Math.round(sr*scale)]
      reduced[n++]=encode[Math.round(sg*scale)]
      reduced[n++]=encode[Math.round(sb*scale)]
      reduced[n++]=255
    }
    options.roadHemisphere=reduced
  }
  // The horizontal cosine integral is normalized by π. All four colours
  // are source radiance, before environmentIntensity or camera exposure.
  return {zenith,horizon,circumsolar,diffuse}
}

// A prewarmed texture is shared between races. Give each scene its own
// arrays so its moving clouds can shade the reflected light independently.
export function installDriveSky(scene,sky){
  const source=environmentSource(sky)?.userData?.driveSky
  if(!source)return
  const live=scene.userData.driveSky??={zenith:[],horizon:[],circumsolar:[],diffuse:[]}
  for(const name of ['zenith','horizon','circumsolar','diffuse']){
    for(let i=0;i<3;i++)live[name][i]=source[name][i]
  }
  return live
}
