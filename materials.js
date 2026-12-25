import * as T from 'three'
import {texture} from './models.js'
import {scheduleWorkers} from './worker-budget.js'
import {projectSky,skyHemispheres} from './sky-sources.js'

export function generator(seed){
  return ()=>{seed=seed*16807%2147483647;return seed/2147483647}
}

function smooth(value){
  return value*value*(3-2*value)
}

export const trackSun=new T.Vector3(75,51,-31)
const sunElevation=Math.atan2(trackSun.y,Math.hypot(trackSun.x,trackSun.z))


// The worker is embedded in the standalone build. Keep the entire painter
// independent of module bindings so the minified and file:// builds use it too.
function paintPanorama(ctx,options,cache,lowland,source,generator,smooth,math,integrate,work){
  const {width,height,wet,sunElevation,horizonColor}=options,horizon=height/2
  const groundStops=wet?[0xacbbc4,0x7a868d,0x545d64,0x30363b]:[0xa7c0d1,0x697872,0x69695e,0x323338]
  const bottomRows=source?0:Math.ceil(height*.058)
  const fieldValues=seed=>Float32Array.from({length:65536},generator(seed))
  function field(values){
    return (horizontal,vertical,period)=>{
      const east=horizontal*period,south=vertical*period,base=Math.floor(east),row=Math.floor(south)
      const width=smooth(east-base),height=smooth(south-row)
      // Domain warping can push the last few samples past the tile edge.
      const left=base>=period?base-period:base,right=left+1===period?0:left+1
      const top=row>=period?row-period:row,bottom=(top+1===period?0:top+1)*256
      return (values[top*256+left]*(1-width)+values[top*256+right]*width)*(1-height)+(values[bottom+left]*(1-width)+values[bottom+right]*width)*height
    }
  }

  function cloudField(values,first,rows){
    const noise=field(values),size=512
    // Three upstream rows provide every sample along the light ray. The
    // halo wraps around the same periodic field on both serial and worker paths.
    const bank=new Float32Array(size*(rows+3))
    for(let row=0;row<rows+3;row++)for(let col=0;col<size;col++){
      const across=col/size,along=((first+row-3)&511)/size
      const east=across+(wet?.064:.034)*noise(across,along,wet?5:19)
      const south=along+(wet?.051:.027)*noise(across,along,wet?7:23)
      bank[row*size+col]=wet?
        .46*noise(east,south,6)+.25*noise(east,south,13)+.145*noise(east,south,27)+
        .085*noise(east,south,57)+.04*noise(east,south,113)+.02*noise(east,south,231):
        .42*noise(east,south,15)+.25*noise(east,south,31)+.16*noise(east,south,59)+
        .095*noise(east,south,113)+.05*noise(east,south,173)+.025*noise(east,south,239)
    }
    // Integrate optical depth toward the sun once per cloud cell. The three
    // taps trace the same light ray at progressively higher cloud layers.
    const shade=new Float32Array(size*rows),threshold=wet?.36:.48
    for(let row=0;row<rows;row++){
      const near=(row+2)*size,mid=(row+1)*size,far=row*size
      for(let col=0;col<size;col++){
        const depth=.51*Math.max(0,bank[near+((col+4)&511)]-threshold)+
          .32*Math.max(0,bank[mid+((col+9)&511)]-threshold)+.17*Math.max(0,bank[far+((col+16)&511)]-threshold)
        shade[row*size+col]=1-Math.exp(-depth*(wet?1.85:8.6))
      }
    }
    return {bank:bank.subarray(3*size),shade}
  }

  function prepareClouds(){
    const values=fieldValues(wet?5207:829),channels=work?.channels??[]
    if(!channels.length)return paintSky(cloudField(values,0,512))
    // Reuse the same channels for both optical depth and panorama strips.
    const bank=new Float32Array(512*512),shade=new Float32Array(bank.length)
    let pending=channels.length+1
    function gather(data,first,rows){
      if(data?.bank?.length!==rows*512||data.shade?.length!==rows*512)return work.fail()
      bank.set(data.bank,first*512)
      shade.set(data.shade,first*512)
      if(!--pending)paintSky({bank,shade})
    }
    let end=512
    for(let i=channels.length;i>0;i--){
      const first=Math.floor(512*i/(channels.length+1)),port=channels[i-1]
      const rows=end-first
      port.onmessage=({data})=>gather(data,first,rows)
      port.onmessageerror=work.fail
      port.postMessage({first,rows,cloudValues:values})
      end=first
    }
    gather(cloudField(values,0,end),0,end)
  }

  function sample(values,col,row,horizontal,vertical){
    const left=col&511,right=(col+1)&511,top=(row&511)*512,bottom=((row+1)&511)*512
    const upper=values[top+left],lower=values[bottom+left]
    const start=upper+(values[top+right]-upper)*horizontal
    return start+(lower+(values[bottom+right]-lower)*horizontal-start)*vertical
  }

  function lookup(values,east,south){
    const col=Math.floor(east),row=Math.floor(south)
    return sample(values,col,row,east-col,south-row)
  }

  function rainClouds(image,first,rows,{bank,shade},east,south,grain){
    const sunHeight=Math.sin(sunElevation),sunEast=Math.cos(sunElevation)
    const pixels=image.data
    for(let row=first;row<first+rows;row++){
      const zenith=Math.PI*(row+.5)/height,up=Math.cos(zenith),flat=Math.sin(zenith)
      const reach=flat/Math.sqrt(up*up+.0028),haze=Math.exp(-up*9.8)
      const detailReach=flat/Math.sqrt(up*up+.119)
      const extinction=.87/(up+.26)
      const sunBase=sunHeight*up,sunScale=sunEast*flat
      const offset=(row*1493)&8191
      for(let col=0;col<width;col++){
        const across=reach*east[col],along=reach*south[col]
        const driftEast=detailReach*east[col],driftSouth=detailReach*south[col]
        const billows=lookup(bank,256+driftEast*94,256+driftSouth*81)-.5
        const scud=lookup(bank,48+driftEast*263,153+driftSouth*371+billows*24)-.5
        const alignment=Math.max(0,sunBase+sunScale*east[col])
        const squared=alignment*alignment,fourth=squared*squared,glow=fourth*squared
        const eighth=fourth*fourth,sixteenth=eighth*eighth
        const power23=sixteenth*glow*alignment,power46=power23*power23
        const sunCore=power46*power46
        const eastStep=across*1.65+.93,southStep=along*1.287-.75
        let cloudEast=188+across*18+billows*7,cloudSouth=281+along*14.04+scud*3
        let transmission=1,light=0
        for(let layer=0;layer<7;layer++,cloudEast+=eastStep,cloudSouth+=southStep){
          const left=Math.floor(cloudEast),top=Math.floor(cloudSouth)
          const horizontal=cloudEast-left,vertical=cloudSouth-top
          const density=sample(bank,left,top,horizontal,vertical)-.341-.013*(layer-3)**2+
            (.15*billows+.068*scud)*(1-layer/6)
          if(density<=0)continue
          const occlusion=sample(shade,left,top,horizontal,vertical)
          const illumination=113+layer*11+glow*37-(105-layer*4)*occlusion
          const absorbed=transmission*(1-Math.exp(-density*extinction))
          light+=absorbed*illumination
          transmission-=absorbed
        }
        const veil=lookup(bank,112+across*7,25+along*6)
        const mist=12*glow-49*Math.max(0,veil-.51)
        const luminance=light+transmission*(197+27*glow+40*sunCore)
        const cloudCover=(1-transmission)*(1-haze)
        const underside=cloudCover*(1-glow*.77)
        const value=luminance-(billows*24+scud*14)*cloudCover
        const red=value-10+glow*9-underside*7
        const green=value+1-underside*3
        const blue=value+12-glow*8+underside*4
        const index=((row-first)*width+col)*4,dither=grain[(offset+col)&8191]-.5
        pixels[index]=red+(horizonColor.r+mist-red)*haze+dither
        pixels[index+1]=green+(horizonColor.g+mist-green)*haze+dither
        pixels[index+2]=blue+(horizonColor.b+mist-blue)*haze+dither
        pixels[index+3]=255
      }
    }
  }

  function paintSky(field){
    const sky=ctx.createLinearGradient(0,0,0,height)
    for(const [index,position] of [.5,.53,.74,1].entries())sky.addColorStop(position,'#'+groundStops[index].toString(16))
    ctx.fillStyle=sky;ctx.fillRect(0,horizon+bottomRows,width,height-horizon-bottomRows)
    // Keep the narrow horizon transition in the same CPU allocation. Reading
    // it back after putImageData would force the entire canvas to synchronize.
    const image=ctx.createImageData(width,horizon+bottomRows)
    const channels=work?.channels??[]
    let pending=channels.length
    // All strips share the same full-size gradient and noise lattice. Keep
    // the global pixel coordinates so the boundaries introduce no seams.
    // Lower rows also resolve the two cloud banks. Share their extra work
    // over the last strips rather than putting it all on the final helper.
    const bankRows=Math.ceil(height*.302/Math.PI),plainRows=horizon-bankRows
    const bankCost=wet?1.52:1.41
    let end=horizon
    for(let i=pending;i>0;i--){
      const cost=(plainRows+bankRows*bankCost)*i/(channels.length+1)
      const first=Math.floor(cost<plainRows?cost:plainRows+(cost-plainRows)/bankCost),port=channels[i-1]
      const rows=end-first
      port.onmessage=({data})=>{
        if(data?.length!==rows*width*4)return work.fail()
        image.data.set(data,first*width*4)
        port.close()
        work.release(i-1)
        if(!--pending)finishSky(image)
      }
      port.onmessageerror=work.fail
      port.postMessage({first,rows,field})
      end=first
    }
    paintStrip(image,0,end,field)
    if(!pending)finishSky(image)
  }

  function paintStrip(image,first,rows,field){
    const east=new Float32Array(width),south=new Float32Array(width)
    for(let col=0;col<width;col++){
      const yaw=((col+.5)/width-.5)*Math.PI*2
      east[col]=Math.cos(yaw);south[col]=Math.sin(yaw)
    }
    const grain=Float32Array.from({length:8192},generator(1727))
    if(wet)rainClouds(image,first,rows,field,east,south,grain)
    else fairClouds(image,first,rows,field,east,south,grain)
    cloudBanks(image.data,first,rows,field,east,south)
  }

  function finishSky(image){
    finishHorizon(image)
    options.driveSky=integrate(image.data,options)
    ctx.putImageData(image,0,0)
    work?.finish()
  }

  function fairClouds(image,first,rows,{bank,shade},east,south,grain){
    const pixels=image.data,sunHeight=Math.sin(sunElevation),sunEast=Math.cos(sunElevation)
    const threshold=[.543,.508,.519,.542,.576,.62,.676]
    const radius=.266*Math.PI/180,footprint=.5*Math.PI/height
    const discOuter=Math.cos(radius+footprint),discInner=Math.cos(radius-footprint)
    for(let row=first;row<first+rows;row++){
      const elevation=(horizon-row-.5)*Math.PI/height,up=Math.sin(elevation),flat=Math.cos(elevation)
      const airMass=1/(up+.50572*(6.07995+elevation*180/Math.PI)**-1.6364)
      const path=Math.max(0,airMass-1),lateral=flat*flat
      const red=25+(horizonColor.r-25)*(.73*(1-Math.exp(-.337*path))+.27*lateral)
      const green=77+(horizonColor.g-77)*(.72*(1-Math.exp(-.436*path))+.28*lateral)
      const blue=134+(horizonColor.b-134)*(.65*(1-Math.exp(-.58*path))+.35*lateral)
      const reach=flat/Math.sqrt(up*up+.0025),fine=flat/Math.sqrt(up*up+.067)
      const visibility=1-Math.exp(-up*12),contrast=math.smoothstep(up,.024,.245)
      // Spectral Rayleigh path lengths for red, green and blue. Compute the
      // three transmittances once per latitude. The angular term below has
      // zero spherical mean, retaining the calibrated ground and zenith.
      const air=math.smoothstep(up,.02,.17)
      const rayR=air*28*(1-Math.exp(-.046*airMass))
      const rayG=air*52*(1-Math.exp(-.104*airMass))
      const rayB=air*70*(1-Math.exp(-.246*airMass))
      const dust=.0101*visibility*(1+.27*(1-Math.exp(-.32*path)))
      const extinction=3.45/(up+.37),sunBase=sunHeight*up,sunScale=sunEast*flat
      const offset=(row*1493)&8191
      for(let col=0;col<width;col++){
        const index=((row-first)*width+col)*4,dither=grain[(offset+col)&8191]-.5
        const alignment=sunBase+sunScale*east[col],forward=Math.max(0,alignment)
        // Henyey-Greenstein aerosol lobe (g=.68) and molecular scattering.
        const gap=1.4624-1.36*alignment,scatter=dust/(gap*Math.sqrt(gap))
        const phase=.75*alignment*alignment-.25
        const glow=forward*forward*forward*forward,side=(1-alignment*alignment)*visibility
        const across=east[col]*reach,along=south[col]*reach
        const driftEast=east[col]*fine,driftSouth=south[col]*fine
        const curl=lookup(bank,127+driftEast*137,314+driftSouth*137)-.5
        const wisps=lookup(bank,37+driftEast*39,114+driftSouth*169+driftEast*47+curl*12)
        const cirrus=math.smoothstep(wisps+.18*curl,.515,.825)*(.185+.08*glow)*contrast
        const skyRed=red+phase*rayR+(251-red)*scatter-6*side+(231-red)*cirrus
        const skyGreen=green+phase*rayG+(240-green)*scatter-2*side+(237-green)*cirrus
        const skyBlue=blue+phase*rayB+(225-blue)*scatter+5*side+(248-blue)*cirrus
        let transmission=1,light=0,shadow=0
        const feather=contrast>0?lookup(bank,13+driftEast*356,417+driftSouth*356)-.5:0
        if(contrast>0){
          const erosion=curl*.114+feather*.066-.17*math.smoothstep(alignment,.966,.999)
          const eastStep=across*1.85+.63,southStep=along*1.85-.41
          let cloudEast=214+across*27+curl*2.4,cloudSouth=121+along*27+feather*1.8
          for(let layer=0;layer<7&&transmission>.017;layer++,cloudEast+=eastStep,cloudSouth+=southStep){
            const left=Math.floor(cloudEast),top=Math.floor(cloudSouth)
            const horizontal=cloudEast-left,vertical=cloudSouth-top
            const density=sample(bank,left,top,horizontal,vertical)+erosion-threshold[layer]
            if(density<=0)continue
            const occlusion=sample(shade,left,top,horizontal,vertical)*(1-layer*.095)
            const optical=density*extinction,absorbed=transmission*optical/(1+optical)
            const rim=Math.max(0,1-density*6)*(1-occlusion)
            light+=absorbed*(203+layer*6.8+glow*16-occlusion*59+rim*(19+glow*18))
            shadow+=absorbed*occlusion
            transmission-=absorbed
          }
        }
        const cover=1-transmission,opacity=cover*contrast
        const cloud=(light+cover*(curl*45+feather*23))*contrast
        let sunlight=0,disc=0
        if(alignment>.865){
          const separation=1-alignment
          disc=math.smoothstep(alignment,discOuter,discInner)
          const halo=(.61/(1+separation*2350)+.27/(1+separation*119))*math.smoothstep(alignment,.865,.946)
          sunlight=(halo+disc*(1-halo))*(1-.86*opacity)
        }
        const clear=1-sunlight
        pixels[index]=(skyRed*(1-opacity)+cloud+(glow*cover*8-shadow*14)*contrast)*clear+255*sunlight+dither
        pixels[index+1]=(skyGreen*(1-opacity)+cloud+opacity*4)*clear+(240+15*disc)*sunlight+dither
        pixels[index+2]=(skyBlue*(1-opacity)+cloud+((10-7*glow)*cover+shadow*17)*contrast)*clear+(220+30*disc)*sunlight+dither
        pixels[index+3]=255
      }
    }
  }

  // Near the horizon the upper cloud slab is seen almost edge-on. Resolve
  // two lower decks in angular space, back to front. Keep a one-pixel halo
  // for depth gradients so splitting the panorama cannot change its light.
  function cloudBanks(pixels,first,count,{bank},east,south){
    const scale=height/Math.PI,top=horizon-Math.ceil(scale*.302)
    const start=Math.max(first,top),end=Math.min(first+count,horizon)
    if(start>=end)return
    const depth=new Float32Array((end-start+2)*width)
    const horizontalSun=Math.cos(sunElevation),verticalSun=Math.sin(sunElevation)
    const shower=wet?new Float32Array(width):null

    // A common, low condensation level joins irregular, taller thermals.
    // Use the forward envelope, not a stack of translucent circles. Depth
    // and all noise coordinates wrap at the back of the equirectangular sky.
    function billow(x,base,rx,rise,lean){
      const centre=horizon-base-.24*rise,up=.76*rise,down=.24*rise
      const above=Math.max(start-1,Math.floor(centre-up))
      const below=Math.min(end,Math.ceil(centre+down))
      const halfDepth=Math.min(rx,.67*rise)
      if(shower){
        const last=Math.floor(x+rx-.5)
        for(let col=Math.ceil(x-rx-.5);col<=last;col++){
          const u=(col+.5-x)/rx,i=(col+width)%width
          shower[i]=Math.max(shower[i],(1-u*u)*rise)
        }
      }
      for(let row=above;row<=below;row++){
        const dy=centre-row-.5,v=dy/(dy>0?up:down),area=1-v*v
        if(area<=0)continue
        const centreX=x+lean*dy,extent=rx*Math.sqrt(area)
        const offset=(row-start+1)*width,last=Math.floor(centreX+extent-.5)
        for(let col=Math.ceil(centreX-extent-.5);col<=last;col++){
          const u=(col+.5-centreX)/rx,index=offset+(col+width)%width
          const front=(area-u*u)*halfDepth,old=depth[index]
          // Smooth the intersection while keeping distinct sun-facing folds.
          const overlap=Math.max(0,Math.min(front,old,2.5-Math.abs(old-front)))
          depth[index]=Math.max(front,old)+.1*overlap*overlap
        }
      }
    }
    for(let near=0;near<2;near++){
      depth.fill(0)
      if(shower)shower.fill(0)
      const random=generator((wet?4711:713)+near*1973)
      const banks=near?9:17,span=width/banks
      for(let n=0;n<banks;n++){
        const x=(n+.15+.7*random())*span
        const length=span*(.23+.61*random())*(wet?1.22:1)
        const base=scale*((near?.065:.032)+random()*(near?.035:.024))
        const rise=scale*(near?.069+.111*random():.034+.067*random())
        const cells=4+Math.floor(random()*5),stride=length/cells
        const lean=.32*random()-.08
        for(let k=0;k<cells;k++){
          const u=(k+.3+.4*random())/cells-.5
          const cx=x+u*length,cy=base+rise*(random()-.5)*.1
          const r=rise*(1-2.3*u*u)*(.49+.51*random())
          const radius=stride*(.68+.61*random())
          billow(cx,cy,radius,r,lean)
          for(let lobe=0;lobe<4;lobe++){
            const offset=(random()-.5)*1.62
            billow(cx+radius*offset,cy+r*(.37+.26*random()-.39*offset*offset),
              radius*(.23+.46*random()),r*(.28+.29*random()),lean)
          }
        }
      }
      // Source rain only under the thicker columns. Every worker integrates
      // the full column profile even when it draws just a strip of the sky.
      if(wet){
        const layer=near?131:227
        for(let col=0;col<width;col++){
          const turn=(col+.5)/width
          const front=lookup(bank,512*turn,layer)
          const bands=lookup(bank,4096*turn,layer*2)
          const water=math.smoothstep(shower[col],0,scale*(near?.082:.049))
          shower[col]=water*math.smoothstep(.72*front+.28*bands,.36,.638)
        }
      }
      const fade=near?.81:.54,seed=near?257:35
      for(let row=start;row<end;row++){
        const altitude=(horizon-row-.5)/scale,flat=Math.cos(altitude),up=Math.sin(altitude)
        const haze=math.smoothstep(altitude,.018,.102)
        const air=fade*haze*(1-math.smoothstep(altitude,.255,.302))
        const curtain=wet?air*(1-math.smoothstep(altitude,near?.081:.045,near?.16:.093)):0
        const offset=(row-start+1)*width,pixel=(row-first)*width
        const angle=altitude*512/(2*Math.PI),drift=Math.floor(altitude*.31*scale)
        for(let col=0;col<width;col++){
          const at=offset+col,z=depth[at],i=(pixel+col)*4
          const turn=(col+.5)/width
          if(curtain>0){
            const moisture=shower[(col+drift)%width]
            if(moisture>0){
              const streak=lookup(bank,turn*8192+angle*5,angle*1.3+seed)
              const rain=moisture*curtain*(.37+streak)*(1-.32*east[col])
              pixels[i]-=rain*41;pixels[i+1]-=rain*36;pixels[i+2]-=rain*29
            }
          }
          if(z<=0)continue
          const fold=lookup(bank,turn*2560,angle*6+seed)-.5
          const detail=lookup(bank,turn*9728+fold*13,angle*21+seed)-.5
          const density=z+scale*(fold*.028+detail*.014)
          const opacity=air*math.smoothstep(density,0,scale*(wet?.021:.009))
          if(opacity<=0)continue
          const nx=(depth[at+(col?-1:width-1)]-depth[at+(col+1<width?1:1-width)])*.5
          const ny=(depth[at+width]-depth[at-width])*.5
          // Sun in the tangent frame of this pixel. A backlit bank has a
          // narrow bright rim. The same bank across the sky shows lit faces.
          const alongSun=horizontalSun*east[col]
          const facing=alongSun*flat+verticalSun*up
          const diffuse=(ny*(verticalSun*flat-alongSun*up)-nx*horizontalSun*south[col]-facing)/Math.sqrt(1+nx*nx+ny*ny)
          const rim=(1-math.smoothstep(density,0,scale*.026))*Math.max(0,facing)*Math.max(0,ny+.24)
          const light=math.smoothstep(diffuse,-.44,.91)
          const topLight=math.smoothstep(ny,-.7,.48)
          const body=wet?104+29*topLight+24*light+11*rim:138+41*topLight+53*light+46*rim
          const value=body+fold*54+detail*27
          const cool=1-light
          pixels[i]+=(value-10*cool-pixels[i])*opacity
          pixels[i+1]+=(value+3+4*cool-pixels[i+1])*opacity
          pixels[i+2]+=(value+6+21*cool-10*rim-pixels[i+2])*opacity
        }
      }
    }
  }

  if(work?.cloudValues)return cloudField(work.cloudValues,work.first,work.rows)
  if(work?.pixels){
    const {pixels,first,rows,field}=work
    paintStrip({data:pixels},first,rows,field)
    return
  }
  if(!source)return prepareClouds()
  ctx.drawImage(source.image,0,0)
  finishHorizon()
  // The lowland variant changes only the fringe at grazing incidence.
  options.driveSky=source.userData.driveSky

  function finishHorizon(image){
    const values=fieldValues(829),noise=field(values)
    const crestRows=Math.ceil(height*.048)
    const pixels=source?cache.crest.data:image.data.subarray((horizon-crestRows)*width*4)
    if(!wet&&!source&&cache){
      cache.crest=ctx.createImageData(width,crestRows)
      cache.crest.data.set(pixels.subarray(0,crestRows*width*4))
    }
    const crests=new Float32Array(width)
    for(let col=0;col<width;col++){
      const across=(col+.5)/width
      const profile=.66*noise(across,.34,9)+.24*noise(across,.19,31)+.1*noise(across,.41,93)
      const angle=wet?.092+.053*profile:lowland?.042+.013*profile:.062+.034*profile
      crests[col]=angle*height/Math.PI
    }
    const {r:red,g:green,b:blue}=horizonColor
    for(let level=-crestRows;level<bottomRows;level++){
      const ground=1-math.smoothstep(level+.5,1,bottomRows)
      let gr,gg,gb
      if(level>=0){
        const t=(level+.5)/height,step=t<.03?0:1
        const u=step?(t-.03)/.21:t/.03,a=groundStops[step],b=groundStops[step+1]
        gr=math.lerp(a>>>16,b>>>16,u)
        gg=math.lerp((a>>8)&255,(b>>8)&255,u)
        gb=math.lerp(a&255,b&255,u)
      }
      for(let col=0;col<width;col++){
        const opacity=level>=0?ground:1-math.smoothstep(-level-.5,1,crests[col])
        const index=((crestRows+level)*width+col)*4
        if(level>=0){pixels[index]=gr;pixels[index+1]=gg;pixels[index+2]=gb;pixels[index+3]=255}
        if(!opacity)continue
        const dither=values[(level*1493+col)&65535]-.5
        pixels[index]+=(red+dither-pixels[index])*opacity
        pixels[index+1]+=(green+dither-pixels[index+1])*opacity
        pixels[index+2]+=(blue+dither-pixels[index+2])*opacity
      }
    }
    if(source)ctx.putImageData(cache.crest,0,horizon-crestRows)
  }
}

function skyOptions(wet){
  const intensity=wet?.46:.91,fog=wet?0x899ca9:0x9cb4c6
  const horizonColor=new T.Color(fog).multiplyScalar(1/intensity).convertLinearToSRGB().multiplyScalar(255)
  const width=wet?2048:3072
  return {wet,width,height:width/2,intensity,fog,horizonColor,sunElevation}
}

function skyTexture(options,paint,bitmap){
  const {width,height,intensity,fog}=options
  let map
  if(bitmap&&typeof ImageBitmapRenderingContext==='function'){
    // Transfer ownership instead of redrawing a full 18 MiB panorama on
    // the main thread. Keep a CanvasTexture so WebGL and WebGPU agree on Y.
    const canvas=document.createElement('canvas')
    canvas.width=width;canvas.height=height
    try{
      const target=canvas.getContext('bitmaprenderer')
      if(target){
        target.transferFromImageBitmap(bitmap)
        map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
      }
    }catch(error){
      // Some browsers expose the interface but reject the context or import.
      // Only an intact bitmap can be drawn by the 2D fallback. A detached
      // source must fail this prewarm so the synchronous painter can recover.
      if(!bitmap.width||!bitmap.height)throw error
    }
  }
  map??=texture(width,height,paint)
  map.mapping=T.EquirectangularReflectionMapping
  map.userData.horizon=fog
  map.userData.intensity=intensity
  map.userData.driveSky=options.driveSky
  if(options.roadHemisphere){
    skyHemispheres.set(map,{version:map.version,image:map.image,pixels:options.roadHemisphere})
  }
  if(!options.wet)map.userData.sunElevation=options.sunElevation
  return map
}

export function skyDome(lowland=false,wet=false,cache){
  const key=wet?'rain':lowland?'lowland':'hills'
  if(cache?.[key])return cache[key]
  const source=wet?null:cache?.hills??cache?.lowland
  const options=skyOptions(wet)
  const map=skyTexture(options,ctx=>paintPanorama(ctx,options,cache,lowland,source,generator,smooth,T.MathUtils,projectSky))
  if(cache){
    cache[key]=map
    if(source)cache.crest=null
  }
  return map
}

export function preparePanorama(wet,cache,background=false){
  if(typeof Worker!=='function'||typeof OffscreenCanvas!=='function')return null
  const options=skyOptions(wet)
  const script=`self.onmessage=({data:{options,port,channels}})=>{
    const render=(context,cache,work)=>(${paintPanorama.toString()})(context,options,cache,false,null,
      ${generator.toString()},${smooth.toString()},
      {lerp:${T.MathUtils.lerp.toString()},smoothstep:${T.MathUtils.smoothstep.toString()}},${projectSky.toString()},work)
    const fail=()=>self.postMessage(null)
    if(port){
      port.onmessageerror=fail
      port.onmessage=({data})=>{
        if(data.cloudValues){
          const field=render(null,null,data)
          port.postMessage(field,[field.bank.buffer,field.shade.buffer])
          return
        }
        data.pixels=new Uint8ClampedArray(options.width*data.rows*4)
        render(null,null,data)
        port.postMessage(data.pixels,[data.pixels.buffer])
        port.close()
      }
      return
    }
    const canvas=new OffscreenCanvas(options.width,options.height),cache={}
    const context=canvas.getContext('2d')
    function finish(){
      const bitmap=canvas.transferToImageBitmap()
      const transfers=[bitmap]
      if(cache.crest)transfers.push(cache.crest.data.buffer)
      const {driveSky,roadHemisphere}=options
      if(roadHemisphere)transfers.push(roadHemisphere.buffer)
      self.postMessage({bitmap,crest:cache.crest,driveSky,roadHemisphere},transfers)
    }
    render(context,cache,{channels,finish,fail,release:index=>self.postMessage({releaseHelper:index})})
  }`
  return prepareTexture(script,options,({bitmap,crest,driveSky,roadHemisphere})=>{
    if(bitmap.width!==options.width||bitmap.height!==options.height||!wet&&!crest)return false
    options.driveSky=driveSky
    options.roadHemisphere=roadHemisphere
    const map=skyTexture(options,ctx=>ctx.drawImage(bitmap,0,0),bitmap)
    if(!wet)cache.crest=crest
    cache[wet?'rain':'hills']=map
    return true
  },background,background?1:5)
}

export function prepareTexture(script,options,store,background=false,maxHelpers=0){
  if(typeof Worker!=='function'||typeof OffscreenCanvas!=='function')return null
  let worker,url,timeout,resolve,done=false
  const helpers=[]
  const promise=new Promise(done=>{resolve=done})
  const job=scheduleWorkers(start,background?0:2)
  function finish(success){
    if(done)return
    done=true
    clearTimeout(timeout)
    worker?.terminate()
    for(const helper of helpers)helper?.terminate()
    helpers.length=0
    if(url)URL.revokeObjectURL(url)
    worker=null;url=null
    job.release()
    resolve(success)
  }
  const cancel=()=>finish(false)
  function createWorker(){
    const thread=new Worker(url)
    thread.onerror=event=>{event.preventDefault();cancel()}
    thread.onmessageerror=cancel
    return thread
  }
  function start(){
    try{
      url=URL.createObjectURL(new Blob([script],{type:'text/javascript'}))
      worker=createWorker()
      worker.onmessage=({data})=>{
        if(Number.isInteger(data?.releaseHelper)){
          const index=data.releaseHelper
          if(helpers[index]){
            helpers[index].terminate()
            helpers[index]=null
            job.releaseHelper()
          }
          return
        }
        try{finish(!!worker&&store(data))}
        catch{cancel()}
        finally{
          data?.bitmap?.close()
        }
      }
      const channels=[]
      while(channels.length<maxHelpers&&typeof MessageChannel==='function'&&job.addHelper()){
        let helper,channel
        try{
          channel=new MessageChannel()
          helper=createWorker()
          helper.onmessage=cancel
          helper.postMessage({options,port:channel.port2},[channel.port2])
          helpers.push(helper)
          channels.push(channel.port1)
        }catch{
          channel?.port1.close()
          channel?.port2.close()
          helper?.terminate()
          job.releaseHelper()
          break
        }
      }
      timeout=setTimeout(cancel,15000)
      worker.postMessage({options,channels},channels)
    }catch{cancel()}
  }
  return {promise,cancel,prioritize:job.prioritize}
}

function repeat(map){
  map.wrapS=map.wrapT=T.RepeatWrapping
  return map
}

// Roadside materials pack height in the red channel of either their albedo
// or roughness map. Differentiate the filtered sample the material already has.
export function surfaceRelief(material){
  if(!material.bumpMap)return material
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey()
  const height=material.bumpMap===material.map?'sampledDiffuseColor.r':'texelRoughness.r'
  material.nativeRelief=true
  material.customProgramCacheKey=()=>key+'-relief-'+height
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer)
    if(shader.fragmentShader)shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`
      vec2 reliefGradient=vec2(dFdx(${height}),dFdy(${height}));
      normal=perturbNormalArb(-vViewPosition,normal,bumpScale*reliefGradient,faceDirection);`)
  }
  return material
}

function paintPavement(ctx,grass,generator,smooth){
  function pavementBand(values,period){
    let top=new Float64Array(1024),bottom=new Float64Array(1024)
    const line=new Float64Array(1024)
    function interpolate(target,row){
      const offset=row*256
      for(let col=0;col<1024;col++){
        const across=col*period/1024,left=Math.floor(across),blend=smooth(across-left)
        const right=left+1===period?0:left+1
        target[col]=values[offset+left]*(1-blend)+values[offset+right]*blend
      }
    }
    let active=-1
    interpolate(bottom,0)
    return row=>{
      const along=row*period/1024,base=Math.floor(along),blend=smooth(along-base)
      if(base!==active){
        const previous=top
        top=bottom;bottom=previous
        interpolate(bottom,(base+1)%period)
        active=base
      }
      for(let col=0;col<1024;col++)line[col]=top[col]*(1-blend)+bottom[col]*blend
      return line
    }
  }

  const pavementModulus=2147483647

  function pavementSeed(seed){
    const product=seed*16807
    const folded=(product&pavementModulus)+Math.floor(product/2147483648)
    return folded>=pavementModulus?folded-pavementModulus:folded
  }

  let seed=grass?779:121
  const values=Float32Array.from({length:65536},generator(grass?169:907))
  const fineBand=pavementBand(values,168),detailBand=pavementBand(values,58)
  // The road's lap atlas carries the low frequencies. Baking them into
  // this tile too repeated the same dark patches every road width.
  const coarseBand=grass&&pavementBand(values,9),baseBand=grass&&pavementBand(values,4)
  const stripRows=64,image=ctx.createImageData(1024,stripRows),pixels=image.data
  for(let row=0;row<1024;row++){
    const small=fineBand(row),detail=detailBand(row),large=grass&&coarseBand(row),base=grass&&baseBand(row)
    const localRow=row%stripRows
    for(let col=0;col<1024;col++){
      const index=(localRow*1024+col)*4
      const first=pavementSeed(seed),second=pavementSeed(first)
      seed=pavementSeed(second)
      // Clusters of exposed stone have a wider distribution than binder.
      // Move some contrast from isolated bright texels into coherent grain
      // so it survives lower mip levels without scintillating at speed.
      const grain=(first/pavementModulus+second/pavementModulus-1)*(grass?42:17+small[col]*10)+Math.max(seed/pavementModulus-0.977,0)*(grass?735:650)
      const fine=(small[col]-0.5)*(grass?29:18)+(detail[col]-0.5)*(grass?7:10)
      const coarse=grass?(large[col]-0.5)*15+(base[col]-0.5)*10:0
      const value=grain+fine+coarse
      // Mineral colour varies independently of the dark bitumen between stones.
      const warmth=grass?(large[col]-.5)*9+(detail[col]-.5)*11:(small[col]-.5)*5+(detail[col]-.5)*4
      pixels[index]=(grass?91:98)+value+warmth
      pixels[index+1]=(grass?113:99)+value
      pixels[index+2]=(grass?73:100)+value-warmth
      pixels[index+3]=255
    }
    if(localRow===stripRows-1)ctx.putImageData(image,0,row-localRow)
  }
  const random=generator(seed)
  if(grass){
    for(let blade=0;blade<27000;blade++){
      const east=random()*1024,up=random()*1024
      ctx.strokeStyle=blade%2?'#d4d1a04f':'#374c2f54';ctx.lineWidth=0.6+random()
      ctx.beginPath();ctx.moveTo(east,up);ctx.lineTo(east+random()*5-2,up-1-random()*6);ctx.stroke()
    }
    return
  }
  // Keep only fine longitudinal paver marks here. The racing line and wheel
  // tracks come from runningSurface and follow each circuit's actual corners.
  for(let line=0;line<112;line++){
    const start=random()*1024,top=random()*1024,length=32+random()*392
    ctx.strokeStyle=line%3?'#15171608':'#c4bdb007'
    ctx.lineWidth=.5+random()*2.6
    const drift=random()*3-1.5
    for(let row=top;row+length>0;row-=1024){
      ctx.beginPath();ctx.moveTo(start,row)
      ctx.lineTo(start+drift,row+length);ctx.stroke()
    }
  }
}

export function pavement(grass=false){
  return repeat(texture(1024,1024,ctx=>paintPavement(ctx,grass,generator,smooth)))
}

export function preparePavement(cache){
  if(typeof Worker!=='function'||typeof OffscreenCanvas!=='function')return null
  const script=`self.onmessage=({data:{options:grass}})=>{
    const canvas=new OffscreenCanvas(1024,1024)
    const context=canvas.getContext('2d')
    const paint=${paintPavement.toString()}
    const generator=${generator.toString()},smooth=${smooth.toString()}
    paint(context,grass,generator,smooth)
    const bitmap=canvas.transferToImageBitmap()
    self.postMessage({bitmap},[bitmap])
  }`
  const jobs=[]
  for(const key of ['asphalt','grass']){
    if(cache[key])continue
    jobs.push(prepareTexture(script,key==='grass',({bitmap})=>{
      if(bitmap.width!==1024||bitmap.height!==1024)return false
      cache[key]=repeat(texture(1024,1024,ctx=>ctx.drawImage(bitmap,0,0)))
      return true
    }))
  }
  return {
    promise:Promise.all(jobs.map(job=>job.promise)).then(results=>results.every(Boolean)),
    cancel(){for(const job of jobs)job.cancel()}
  }
}

export function fenceMap(){
  return repeat(texture(256,256,ctx=>{
    ctx.strokeStyle='#303b47';ctx.lineWidth=1.35
    for(let index=-256;index<=512;index+=32){
      ctx.beginPath();ctx.moveTo(index,0);ctx.lineTo(index+256,256);ctx.moveTo(index,0);ctx.lineTo(index-256,256);ctx.stroke()
    }
    ctx.fillStyle='#666f79';ctx.fillRect(0,0,256,3)
  }))
}

export function spectators(seed=45107){
  const random=generator(seed),shirts=['#273c5a','#151821','#dfddd6','#b0231a','#922023','#983727','#ce9635','#434957','#708d9d','#b1bdc9','#cbced2','#8c1f1f']
  const skin=['#b77b52','#f0b186','#a56d4c','#e9af88','#cb8964','#8b5733','#723f23']
  return repeat(texture(2048,256,ctx=>{
    for(let seat=0;seat<20;seat++){
      if(random()<0.155)continue
      const east=seat*102+47+random()*12,up=34+random()*44,face=skin[Math.floor(random()*skin.length)]
      const jersey=shirts[Math.floor(random()*shirts.length)],pose=random(),hair=random(),hat=random()<0.57
      const head=east+random()*10-5,lean=random()*0.184-0.092
      ctx.save();ctx.translate(east,up+82);ctx.rotate(lean);ctx.translate(-east,-up-82)
      ctx.fillStyle=random()>0.58?'#262e3c':'#293447'
      for(const side of [-1,1]){
        ctx.beginPath();ctx.roundRect(east+side*17-14,up+115,28,119,13);ctx.fill()
      }
      const fabric=ctx.createLinearGradient(east-37,0,east+37,0)
      fabric.addColorStop(0,'#30323a');fabric.addColorStop(0.28,jersey);fabric.addColorStop(0.86,jersey);fabric.addColorStop(1,'#777981')
      ctx.fillStyle=fabric;ctx.beginPath();ctx.roundRect(east-34,up+28,69,106,19);ctx.fill()
      ctx.fillStyle='#ffffff35';ctx.fillRect(east-24,up+32,49,3)
      ctx.fillStyle='#1214214f';ctx.fillRect(east-30,up+76,7,50)
      if(random()<0.47){
        ctx.font='900 23px Arial';ctx.fillStyle='#f6f3e0c4';ctx.fillText(String(1+Math.floor(random()*98)),east-12,up+81)
      }
      const tone=ctx.createRadialGradient(head+8,up+4,3,head,up+7,25)
      tone.addColorStop(0,face);tone.addColorStop(0.55,face);tone.addColorStop(1,'#492d27')
      const hairColor=hair<0.47?'#241b16':hair<0.9?'#5a3924':'#b68752'
      if(random()<0.25){ctx.fillStyle=hairColor;ctx.beginPath();ctx.roundRect(head-22,up-7,44,59,18);ctx.fill()}
      ctx.fillStyle=tone;ctx.beginPath();ctx.ellipse(head,up+9,17,23,random()*0.2,0,Math.PI*2);ctx.fill()
      ctx.fillStyle=hat?jersey:hairColor;ctx.beginPath();ctx.ellipse(head,up-3,19,14,lean,Math.PI,Math.PI*2);ctx.fill()
      if(hat)ctx.fillRect(head-19,up-6,43,5)
      if(random()<0.58){ctx.fillStyle='#151620';ctx.fillRect(head-15,up+2,31,7)}
      else{ctx.fillStyle='#49291c';ctx.fillRect(head-9,up+5,5,2);ctx.fillRect(head+5,up+5,5,2)}
      ctx.fillStyle='#713f33';ctx.fillRect(head-4,up+19,10,2)
      for(const side of [-1,1]){
        const cheering=pose<0.17&&(side===1||pose<0.09),camera=pose>0.78
        const elbow=east+side*(camera?34:42),level=up+(cheering?19:camera?64:82)
        ctx.strokeStyle=jersey;ctx.lineWidth=17;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(east+side*22,up+42)
        ctx.lineTo(elbow,level);ctx.stroke()
        ctx.strokeStyle=face;ctx.lineWidth=10;ctx.beginPath();ctx.moveTo(elbow,level)
        ctx.lineTo(east+side*(cheering?37:camera?14:random()*24),up+(cheering?-21:camera?18:111));ctx.stroke()
      }
      if(pose>0.78){
        ctx.fillStyle='#151821';ctx.fillRect(east-16,up+11,32,16);ctx.fillStyle='#526379';ctx.fillRect(east-12,up+14,6,5)
      }
      ctx.restore()
    }
    ctx.globalCompositeOperation='source-atop'
    const shade=ctx.createLinearGradient(0,0,0,256)
    shade.addColorStop(0,'#2432460c');shade.addColorStop(0.59,'#0a1d3138');shade.addColorStop(1,'#061527c9')
    ctx.fillStyle=shade;ctx.fillRect(0,0,2048,256)
  }))
}

export function facade(){
  const random=generator(10371)
  return texture(1024,256,ctx=>{
    const sky=ctx.createLinearGradient(0,0,0,256)
    for(const [stop,color] of [[0,'#384654'],[0.17,'#718693'],[0.53,'#aec1c8'],[0.67,'#85989e'],[0.68,'#4c585f'],[1,'#192733']])sky.addColorStop(stop,color)
    ctx.fillStyle=sky;ctx.fillRect(0,0,1024,256)
    for(let col=0;col<12;col++){
      const east=col*1024/12
      ctx.globalAlpha=0.16+random()*0.35;ctx.fillStyle=col%3?'#20394a':'#9db1be';ctx.fillRect(east,0,86,256)
      ctx.globalAlpha=0.93;ctx.fillStyle='#253643';ctx.fillRect(east,0,3,256);ctx.fillStyle='#617a89';ctx.fillRect(east+3,0,1,256)
      ctx.fillStyle='#ffffff8f';ctx.fillRect(east+18,57+random()*4,45,2)
      ctx.fillStyle='#18273385';ctx.fillRect(east+random()*35,153+random()*22,17,94)
    }
    ctx.globalAlpha=0.31;ctx.fillStyle='#0c1928';ctx.fillRect(0,0,1024,25);ctx.fillRect(0,220,1024,36)
  })
}

export function cityFacade(residential){
  const random=generator(residential?517:761)
  return texture(768,1024,ctx=>{
    if(residential)ctx.fillStyle='#e4ded1'
    else {
      const sky=ctx.createLinearGradient(0,0,0,1024)
      sky.addColorStop(0,'#c2d1dc');sky.addColorStop(0.48,'#829cae');sky.addColorStop(1,'#354754')
      ctx.fillStyle=sky
    }
    ctx.fillRect(0,0,768,1024)
    for(let floor=0;floor<8;floor++){
      const top=floor*128
      for(let unit=0;unit<8;unit++){
        const east=unit*96,left=east+(residential?14:3),width=residential?68:90
        ctx.fillStyle=residential?'#546575':'#192838';ctx.globalAlpha=residential?1:0.1+random()*0.3
        ctx.fillRect(left,top+12,width,101);ctx.globalAlpha=1
        ctx.fillStyle='#0f1b2486';ctx.fillRect(left,top+12,width,8)
        ctx.fillStyle='#d7e1e580';ctx.fillRect(left+width/2-1,top+12,2,101)
        if(random()<0.44){
          ctx.fillStyle=random()<0.65?'#ddd8c9a6':'#efe6c979'
          ctx.fillRect(left,top+12,width,12+Math.floor(78*random()))
        }
        if(residential){
          ctx.fillStyle='#cec9c0';ctx.fillRect(left-3,top+9,width+6,4)
          ctx.fillStyle='#00000024';ctx.fillRect(left-5,top+13,4,100)
          if(random()<0.23){
            ctx.fillStyle=random()<0.5?'#8a584d':'#9c937a';ctx.fillRect(left-6,top+10,width+12,18)
            ctx.fillStyle='#eae7dfb6';for(let panel=0;panel<6;panel++)ctx.fillRect(left-3+panel*13,top+10,5,18)
          }
        }
      }
      ctx.fillStyle=residential?'#594b3c36':'#22374580';ctx.fillRect(0,top+117,768,11)
      ctx.fillStyle='#080c1038';ctx.fillRect(0,top,768,7)
    }
  })
}

const signColors={
    IT:['#152e39','#0e9855','#f6f6f0','#d92932'],BE:['#192733','#171c20','#f9ce30','#d52e39'],
    DE:['#222835','#12171e','#dd263e','#fac02e'],AT:['#243454','#dc1531','#fff','#dc1531'],
    GB:['#113565','#ef3648','#fff','#2841a9'],FR:['#243c71','#1c53b5','#fafbff','#e31443'],
    MC:['#912438','#fff','#e62445','#fff'],JP:['#193956','#fff','#e1122d','#fff'],
    BH:['#9f2842','#fe5462','#fff','#d51f38'],QA:['#791539','#fbfaf3','#bb4965','#fff'],
    AE:['#004e5c','#22ddca','#f5f7f6','#e71b38'],AZ:['#153a64','#10acdd','#fa2c34','#16af4d'],
    TR:['#a9132b','#dd2739','#fff','#dd2739'],HU:['#263433','#cc1835','#fff','#17a976'],
    NL:['#282e3b','#f07d23','#fff','#e0541d'],BR:['#066348','#f8e542','#175dc4','#fff'],
    CA:['#253c50','#eb3043','#fff','#eb3043'],ES:['#772130','#ef3034','#ffd332','#ef3034'],
    US:['#142d5c','#e53944','#fff','#285cc4'],PT:['#166549','#59b66a','#f3d573','#e1423c'],
    AU:['#084638','#3bb78d','#f4cf2a','#fff'],SG:['#242056','#ed2643','#fff','#45a3de'],
    MX:['#113a41','#12aa6c','#fff','#d6213e'],ZA:['#144435','#ffca37','#fff','#27ad70']
}
const defaultSignColors=['#153c66','#41cbd7','#fff','#fa6d3c']

export function signMap(track){
  const code=track.id.replace(/\d+$/,'')
  const colors=signColors[code]??defaultSignColors
  const random=generator(83+track.index*29)
  const extent=new T.Box3().setFromPoints(track.points),size=extent.getSize(new T.Vector3()),mid=extent.getCenter(new T.Vector3())
  const scale=Math.min(280/Math.max(0.1,size.x),152/Math.max(0.1,size.z))
  return texture(2048,192,ctx=>{
    ctx.fillStyle=colors[0];ctx.fillRect(0,0,2048,192)
    const paint=ctx.createLinearGradient(0,0,0,192)
    for(const [level,tint] of [[0,'#070e1ba6'],[0.08,'#fcfdff21'],[0.61,'#fcfdff08'],[1,'#09101877']])paint.addColorStop(level,tint)
    ctx.fillStyle=paint;ctx.fillRect(0,0,2048,192)
    ctx.lineWidth=3;ctx.strokeStyle='#adc0cf';ctx.strokeRect(0,0,2048,192)
    for(const offset of [0,1968]){
      ctx.save();ctx.translate(offset,0);ctx.transform(1,0,-0.46,1,41,0)
      for(let index=0;index<3;index++){ctx.fillStyle=colors[index+1];ctx.fillRect(27*index,0,26,192)}
      ctx.restore()
    }
    ctx.save();ctx.translate(276,96);ctx.beginPath()
    for(const point of track.points)ctx.lineTo((point.x-mid.x)*scale,(point.z-mid.z)*scale)
    ctx.closePath();ctx.lineJoin='round';ctx.lineWidth=14;ctx.strokeStyle='#00000052';ctx.stroke()
    ctx.strokeStyle='#f5faff';ctx.lineWidth=8;ctx.stroke()
    ctx.fillStyle=colors[3];ctx.beginPath();ctx.arc((track.points[0].x-mid.x)*scale,(track.points[0].z-mid.z)*scale,11,0,Math.PI*2);ctx.fill();ctx.restore()
    ctx.fillStyle='#fff';ctx.textAlign='center';ctx.font='italic 900 139px Arial'
    ctx.shadowColor='#00000084';ctx.shadowOffsetY=7;ctx.shadowBlur=8
    ctx.fillText(track.name.toUpperCase(),1024,145,1120)
    ctx.shadowOffsetY=0;ctx.shadowBlur=0
    ctx.font='italic 900 74px Arial';ctx.fillText((track.length/1000).toFixed(3),1777,98,264)
    ctx.fillStyle='#dde4eb';ctx.font='bold 39px Arial';ctx.fillText('L A P   /   K M',1778,152,258)
    for(let item=0;item<33;item++){
      for(const row of [5,187]){
        ctx.fillStyle='#0007';ctx.fillRect(item*64,row,5,6);ctx.fillStyle='#fff7';ctx.fillRect(item*64,row,4,3)
      }
      if(item%4===0){ctx.fillStyle='#0001';ctx.fillRect(item*64,0,2,192);ctx.fillStyle='#fff1';ctx.fillRect(item*64+2,0,2,192)}
    }
    for(let grain=0;grain<4800;grain++){
      ctx.fillStyle=grain%2?'#00000017':'#ffffff13';ctx.fillRect(random()*2048,random()*192,1+random()*2,1)
    }
  })
}
