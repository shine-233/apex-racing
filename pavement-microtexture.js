import {DataTexture,LinearFilter,LinearMipmapLinearFilter,RepeatWrapping,Vector3,Vector4} from 'three'

// One small, linear data map for all circuits. Each texel represents 12 mm
// before the mild distortion from the existing paving coordinates. Painting
// segment coverage once avoids hashing, branching and crack walks per pixel.
const width=512,height=512,metres=.012
let tile,painting

function* generate(){
  const bytes=new Uint8Array(width*height*4)
  let seed=0x39b18ea5
  function random(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
  // Alpha carries mineral relief. A short, periodic filter leaves both
  // individual chips and broad facets, with a neutral height in distant mips.
  const mineral=new Uint8Array(width*height)
  for(let start=0;start<mineral.length;start+=width*64){
    for(let p=start;p<start+width*64;p++)mineral[p]=random()*256
    yield
  }
  for(let row=0;row<height;row++){
    const base=row*width,above=((row-1)&(height-1))*width,below=((row+1)&(height-1))*width
    for(let col=0;col<width;col++){
      const across=mineral[base+((col-1)&(width-1))]+mineral[base+((col+1)&(width-1))]
      const along=mineral[above+col]+mineral[below+col]
      bytes[(base+col)*4+3]=Math.round(.5*mineral[base+col]+.125*(across+along))
    }
    if((row&63)===63)yield
  }

  // Red is the fissure itself, green the capillary fringe, blue discarded
  // rubber. Periodic addressing keeps all widths and forks intact at a wrap.
  function stroke(x,y,dx,dy,radius,opacity,wick){
    const extent=radius+(wick?wick+1.35:1)
    const minX=Math.floor(x+Math.min(0,dx)-extent),maxX=Math.ceil(x+Math.max(0,dx)+extent)
    const minY=Math.floor(y+Math.min(0,dy)-extent),maxY=Math.ceil(y+Math.max(0,dy)+extent)
    const inverse=1/Math.max(.0001,dx*dx+dy*dy)
    for(let row=minY;row<=maxY;row++){
      for(let col=minX;col<=maxX;col++){
        const u=col-x,v=row-y,t=Math.max(0,Math.min(1,(u*dx+v*dy)*inverse))
        const a=u-t*dx,b=v-t*dy,squared=a*a+b*b
        if(squared>extent*extent)continue
        const offset=(((row&(height-1))*width)+(col&(width-1)))*4
        const jagged=(bytes[offset+3]-128)*.0035
        const edge=Math.sqrt(squared)-radius+jagged
        const coverage=Math.min(1,2*radius,Math.max(0,.54-edge))*opacity
        if(!wick){
          bytes[offset+2]=Math.max(bytes[offset+2],coverage)
        }else{
          bytes[offset]=Math.max(bytes[offset],coverage)
          // Lower pores hold a wider meniscus. Narrow secondary cracks
          // retain moisture beyond the point where the cut disappears.
          const fringe=Math.max(0,1-Math.max(0,edge+2*jagged)/wick)
          bytes[offset+1]=Math.max(bytes[offset+1],opacity*fringe*fringe)
        }
      }
    }
  }

  function split(x,y,bearing,steps,gauge,depth){
    let heading=bearing,wick=2.8+random()*2.2
    for(let i=0;i<steps;i++){
      // Forks begin at the parent's full contact and feather at the tip.
      const taper=Math.min(1,depth===2?(i+1)*.34:1,(steps-i)*.19)
      const size=1.2+random()*5.3
      heading+=(bearing-heading)*.17+(random()-.5)*.8
      const angle=heading+(random()-.5)*.86
      const dx=Math.cos(angle)*size,dy=Math.sin(angle)*size
      wick=Math.min(6.1,Math.max(2.2,wick+(random()-.5)*1.2))
      stroke(x,y,dx,dy,gauge*(.72+random()*.51)*taper,175+random()*80,wick*(.39+.61*taper))
      x+=dx;y+=dy
      if(depth&&taper===1&&random()<.085){
        const turn=(.49+random()*.75)*(random()<.5?1:-1)
        split(x,y,heading+turn,6+Math.floor(random()*13),gauge*.61,depth-1)
      }
    }
  }
  for(let i=0;i<9;i++){
    const angle=(i%3===0?0:Math.PI*.5)+(random()-.5)*1.24
    split(random()*width,(i+random())*height/9,angle,16+Math.floor(random()*43),.32+random()*.49,2)
    yield
  }
  // Deposits are clustered in short sprays, elongated along the line of
  // travel. Most are below a pixel at speed and disappear into the mips.
  for(let group=0;group<112;group++){
    const cx=random()*width,cy=random()*height,slope=(random()-.5)*.59
    const count=4+Math.floor(random()*17)
    for(let i=0;i<count;i++){
      const along=(random()+random()-1)*49
      const x=cx+slope*along+(random()+random()-1)*21
      const length=.19+random()**3*3.1
      const dx=length*(slope+random()-.5),radius=.23+random()**3*1.09
      stroke(x,cy+along,dx,length,radius,145+random()*110,0)
      // A few larger fragments roll into curled ribbons as the tyre sheds.
      if(length>1.7&&radius>.54){
        stroke(x+dx,cy+along+length,(random()<.5?-1:1)*length*.62,length*.34,radius*.58,178,0)
      }
    }
    if((group&15)===15)yield
  }
  const texture=new DataTexture(bytes,width,height)
  texture.name='APEX / asphalt fractures and rubber pickup'
  texture.wrapS=texture.wrapT=RepeatWrapping
  texture.generateMipmaps=true
  texture.magFilter=LinearFilter
  texture.minFilter=LinearMipmapLinearFilter
  texture.anisotropy=4
  texture.needsUpdate=true
  return texture
}

// The field is track independent. An interrupted garage job can continue
// on the next track or complete synchronously before the first road draw.
export function* preparePavementMicrotexture(){
  if(!tile)painting??=generate()
  while(!tile){
    tile=painting.next().value
    if(!tile)yield
  }
  painting=null
  return tile
}

export function pavementMicrotexture(track,count){
  // A shallow rotation keeps a repeated crack out of the same wheel path.
  // Close both axes independently with whole repeats at the finish line.
  // Venue identity distinguishes tracks of equal length, including the ovals.
  let seed=Math.round(track.length*713)
  for(const ch of track.id??'')seed=Math.imul(seed^ch.charCodeAt(0),16777619)>>>0
  const angle=(.139+.132*(seed&255)/255)*(seed&256?-1:1)
  const pitch=metres*(.96+.08*((seed>>>9)&255)/255)
  const across=2*track.width/pitch
  const cyclesX=Math.round(track.length*Math.sin(angle)/(width*pitch))
  const cyclesY=Math.round(track.length*Math.cos(angle)/(height*pitch))
  if(!tile){
    const work=preparePavementMicrotexture()
    while(!work.next().done){}
  }
  return {
    tile,
    transform:new Vector4(across*Math.cos(angle)/width,-across*Math.sin(angle)/height,cyclesX,cyclesY),
    // historyRow addresses texel centres, so remove the half texel first.
    origin:new Vector3((seed&65535)/65536,(seed>>>16)/65536,.5/count)
  }
}

// The two renderers use the same material response. Return deltas for
// albedo, roughness and the filtered height already used by the road normal.
export function pavementMicroShader(wet,native){
  const scalar=native?'let':'float',pair=native?'let':'vec2'
  const v2=native?'vec2f':'vec2',v3=native?'vec3f':'vec3'
  const signature=native?
    `fn pavementChips(coord:vec2f,warp:f32,line:vec2f,dust:f32,age:f32,rubber:f32,exposure:f32,
      asphalt:f32,quality:f32,layoutUV:vec4f,origin:vec3f,field:texture_2d<f32>,fieldSampler:sampler)->vec3f`:
    `uniform sampler2D chipField;
    uniform vec4 chipTransform;
    uniform vec3 chipOrigin;
    vec3 pavementChips(vec2 coord,float warp,vec2 line,float dust,float age,float rubber,float exposure,
      float asphalt,float quality,vec4 layoutUV,vec3 origin)`
  // Rotate adjacent repeats against the racing direction and share the road's
  // low frequency, world-anchored bend. Never wrap before differentiation.
  // Explicit gradients let distant fragments skip the sole texture read.
  return `${signature}{
    ${pair} point=(coord.x-.5)*layoutUV.xy+(coord.y-origin.z)*layoutUV.zw
      +origin.xy+warp*${v2}(5.3,8.1);
    ${pair} dx=${native?'dpdx':'dFdx'}(point);
    ${pair} dy=${native?'dpdy':'dFdy'}(point);
    ${pair} pixel=(abs(dx)+abs(dy))*${v2}(${width}.,${height}.);
    ${scalar} span=max(pixel.x,pixel.y);
    ${scalar} detail=quality*(1.-smoothstep(2.6,14.,span));
    if(detail<=0.){return ${v3}(0.);}
    ${native?'let chips=textureSampleGrad(field,fieldSampler':'vec4 chips=textureGrad(chipField'},point,dx,dy);
    ${scalar} exposed=1.-.74*rubber;
    ${scalar} damage=asphalt*exposed*(.24+.61*smoothstep(-.061,.082,age)+.15*dust);
    ${scalar} cut=chips.r*damage;
    ${scalar} rim=max(0.,chips.g-chips.r)*damage;
    ${scalar} loose=smoothstep(.98,2.43,abs(line.x))*(.081+.67*line.y+.25*dust);
    ${scalar} debris=chips.b*loose*(1.-.95*rubber);
    // Fade individual facets ahead of larger cracks. Anisotropic sampling
    // alone can preserve one-texel highlights at grazing camera angles.
    ${scalar} fine=1.-smoothstep(.76,3.6,span);
    ${scalar} stone=(chips.a-.5)*fine*exposed*max(0.,1.-cut-debris);
    ${wet?`${scalar} damp=chips.g*damage*exposure;
    ${scalar} shade=.43*stone-.38*cut-.21*damp+.04*rim-.61*debris;
    ${scalar} rough=.078*stone+.013*cut-.079*damp+.042*debris;`:
    `${scalar} shade=.59*stone-.57*cut+.115*rim-.65*debris;
    ${scalar} rough=.21*stone+.048*cut+.058*rim-.14*debris;`}
    ${scalar} relief=.205*stone-.096*cut+.023*rim+.134*debris;
    return detail*${v3}(shade,rough,relief);
  }`
}
