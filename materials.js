import * as T from 'three'
import {texture} from './models.js'

export function generator(seed){
  return ()=>{seed=seed*16807%2147483647;return seed/2147483647}
}

function field(seed){
  const random=generator(seed),values=Float32Array.from({length:65536},random)
  const smooth=value=>value*value*(3-2*value)
  return (horizontal,vertical,period)=>{
    const east=horizontal*period,south=vertical*period,base=Math.floor(east),row=Math.floor(south)
    const width=smooth(east-base),height=smooth(south-row)
    const left=period===256?base&255:base,right=left+1===period?0:left+1
    const top=period===256?row&255:row,bottom=(top+1===period?0:top+1)*256
    return (values[top*256+left]*(1-width)+values[top*256+right]*width)*(1-height)+(values[bottom+left]*(1-width)+values[bottom+right]*width)*height
  }
}

function rainClouds(image,width,height,elevation){
  const noise=field(5207),size=512,mask=size-1
  const bank=new Float32Array(size*size)
  for(let row=0;row<size;row++)for(let col=0;col<size;col++){
    const across=col/size,along=row/size
    const east=across+.064*noise(across,along,5)
    const south=along+.051*noise(across,along,7)
    bank[row*size+col]=.46*noise(east,south,6)+.25*noise(east,south,13)+.145*noise(east,south,27)+
      .085*noise(east,south,57)+.04*noise(east,south,113)+.02*noise(east,south,231)
  }
  function sample(east,south){
    const col=Math.floor(east),row=Math.floor(south)
    const left=col&mask,right=(col+1)&mask,top=(row&mask)*size,bottom=((row+1)&mask)*size
    const horizontal=east-col,vertical=south-row
    return (bank[top+left]*(1-horizontal)+bank[top+right]*horizontal)*(1-vertical)+
      (bank[bottom+left]*(1-horizontal)+bank[bottom+right]*horizontal)*vertical
  }
  const sunHeight=Math.sin(elevation),sunEast=Math.cos(elevation)
  const east=new Float32Array(width),south=new Float32Array(width)
  for(let col=0;col<width;col++){
    const yaw=((col+.5)/width-.5)*Math.PI*2
    east[col]=Math.cos(yaw);south[col]=Math.sin(yaw)
  }
  const pixels=image.data
  for(let row=0;row<height/2;row++){
    const zenith=Math.PI*(row+.5)/height,up=Math.cos(zenith),flat=Math.sin(zenith)
    const reach=flat/Math.sqrt(up*up+.0016),haze=Math.exp(-up*12)
    const extinction=.87/(up+.26)
    for(let col=0;col<width;col++){
      const across=reach*east[col],along=reach*south[col]
      const alignment=Math.max(0,sunHeight*up+sunEast*flat*east[col])
      const glow=alignment**6
      let transmission=1,light=0
      for(let layer=0;layer<7;layer++){
        const distance=18+layer*1.65
        const cloudEast=188+across*distance+layer*.93,cloudSouth=281+along*distance*.78-layer*.75
        const density=sample(cloudEast,cloudSouth)-.341-.013*(layer-3)**2
        if(density<=0)continue
        const shade=Math.max(0,sample(cloudEast+9,cloudSouth-1)-.36)
        const illumination=112+layer*12+glow*33-135*shade
        const absorbed=transmission*(1-Math.exp(-density*extinction))
        light+=absorbed*illumination
        transmission-=absorbed
      }
      const veil=sample(112+across*7,25+along*6)
      const horizon=198+13*glow-38*Math.max(0,veil-.51)
      const luminance=light+transmission*(197+27*glow+40*alignment**92)
      const value=luminance+(horizon-luminance)*haze
      const index=(row*width+col)*4
      pixels[index]=value-12+glow*9
      pixels[index+1]=value+1
      pixels[index+2]=value+13-glow*8
    }
  }
}

export function skyDome(lowland=false,wet=false){
  const width=wet?2048:3072,height=width/2
  const noise=field(829)
  const elevation=Math.atan2(51,Math.hypot(75,31)),center=Math.round(height*(0.5-elevation/Math.PI))
  const map=texture(width,height,ctx=>{
    const sky=ctx.createLinearGradient(0,0,0,height)
    for(const [position,color] of [[0,'#1c446a'],[0.25,'#47789f'],[0.403,'#7ea7c6'],[0.5,'#c4d0d6'],[0.53,'#697872'],[0.74,'#69695e'],[1,'#323338']])sky.addColorStop(position,color)
    ctx.fillStyle=sky;ctx.fillRect(0,0,width,height)
    const image=ctx.getImageData(0,0,width,height/2)
    if(wet)rainClouds(image,width,height,elevation)
    else fairClouds(image,width,height,noise)
    ctx.putImageData(image,0,0)
    if(!wet){
      const glow=ctx.createRadialGradient(width/2,center,2,width/2,center,456)
      glow.addColorStop(0,'#fffdf1');glow.addColorStop(0.012,'#fffcee');glow.addColorStop(0.073,'#fff6d69b');glow.addColorStop(0.41,'#ffefcb44');glow.addColorStop(1,'#fff8ee00')
      ctx.fillStyle=glow;ctx.fillRect(width/2-456,center-456,912,912)
    }
    const horizon=height/2,top=horizon-16,veil=ctx.getImageData(0,top,width,80)
    const crests=new Float64Array(width)
    for(let col=0;col<width;col++){
      const across=col/width,profile=noise(across,.34,17)*6+noise(across,.19,61)*3+noise(across,.41,171)*1.5
      crests[col]=horizon-profile*(lowland?.12:1)
    }
    for(let row=0;row<veil.height;row++){
      const level=top+row-horizon,fade=1-T.MathUtils.smoothstep(level,5,60)
      if(!fade)break
      for(let col=0;col<width;col++){
        const index=(row*width+col)*4,crest=crests[col]
        const opacity=T.MathUtils.smoothstep(row+top,crest-4,crest+7)*fade
        veil.data[index]+=(161-veil.data[index])*opacity
        veil.data[index+1]+=(180-veil.data[index+1])*opacity
        veil.data[index+2]+=(192-veil.data[index+2])*opacity
      }
    }
    ctx.putImageData(veil,0,top)
  })
  map.mapping=T.EquirectangularReflectionMapping
  return map
}

function fairClouds(image,width,height,noise){
    const horizontal=new Float32Array(width),vertical=new Float32Array(width)
    for(let col=0;col<width;col++){
      const yaw=(col/width-0.5)*Math.PI*2
      horizontal[col]=Math.cos(yaw);vertical[col]=Math.sin(yaw)
    }
    const skyNoise=(east,south,rate)=>noise(east*rate/256,south*rate/256,256)
    for(let row=0;row<height/2;row++){
      const alt=row/height,reach=0.065*Math.tan(Math.PI*Math.min(alt,0.495)),haze=Math.min(1,(0.5-alt)*14)
      for(let col=0;col<width;col++){
        const east=1.37+horizontal[col]*reach,south=1.43+vertical[col]*reach
        const distortion=skyNoise(east,south,17)*0.028
        const across=east+distortion,along=south+distortion*0.49
        const base=skyNoise(across,along,12)*0.48+skyNoise(across,along,24)*0.226
        if(base<0.196)continue
        const billows=skyNoise(across,along,48)*0.143+skyNoise(across,along,96)*0.082
        if(base+billows<0.421)continue
        const detail=billows+skyNoise(across,along,192)*0.049+skyNoise(across,along,384)*0.02
        const depth=Math.min(1,Math.max(0,(base+detail-0.491)*5.74))
        if(!depth)continue
        const scattered=skyNoise(across+0.021,along,12)*0.48+skyNoise(across+0.014,along,24)*0.226
        const light=Math.min(1,Math.max(0.04,(base-scattered)*4+0.58))
        const opacity=(1-(1-depth)**2)*haze*0.88
        const highlight=213+detail*126-62*depth+43*light
        const index=(row*width+col)*4
        image.data[index]+=(highlight-image.data[index])*opacity
        image.data[index+1]+=(highlight+4-image.data[index+1])*opacity
        image.data[index+2]+=(highlight+9-image.data[index+2])*opacity
      }
    }
}

function repeat(map){
  map.wrapS=map.wrapT=T.RepeatWrapping
  return map
}

export function pavement(grass=false){
  const random=generator(grass?779:121),noise=field(grass?169:907)
  return repeat(texture(1024,1024,ctx=>{
    const image=ctx.createImageData(1024,1024),pixels=image.data
    const wear=new Float64Array(1024)
    for(let column=0;column<wear.length;column++){
      const east=column/1024
      wear[column]=grass?3*Math.sin(Math.PI*4*east):3*Math.sin(Math.PI*8*east)+1.7*Math.sin(Math.PI*28*east)
    }
    for(let row=0;row<1024;row++)for(let col=0;col<1024;col++){
      const east=col/1024,south=row/1024,index=(row*1024+col)*4
      const grain=(random()+random()-1)*(grass?42:20)+Math.max(random()-0.977,0)*735
      const fine=(noise(east,south,168)-0.5)*(grass?29:8)+(noise(east,south,58)-0.5)*7
      const coarse=(noise(east,south,9)-0.5)*(grass?19:7)+(noise(east,south,4)-0.5)*(grass?23:6)
      const value=grain+fine+coarse+wear[col]
      pixels[index]=(grass?91:99)+value;pixels[index+1]=(grass?113:100)+value;pixels[index+2]=(grass?73:100)+value;pixels[index+3]=255
    }
    ctx.putImageData(image,0,0)
    if(grass){
      for(let blade=0;blade<27000;blade++){
        const east=random()*1024,up=random()*1024
        ctx.strokeStyle=blade%2?'#d4d1a04f':'#374c2f54';ctx.lineWidth=0.6+random()
        ctx.beginPath();ctx.moveTo(east,up);ctx.lineTo(east+random()*5-2,up-1-random()*6);ctx.stroke()
      }
      return
    }
    for(const east of [256,431,578,783])for(let line=0;line<76;line++){
      const start=east+random()*42
      ctx.strokeStyle=`rgba(13,15,18,${random()*0.044})`;ctx.lineWidth=random()*3.5
      ctx.beginPath();ctx.moveTo(start,0);ctx.bezierCurveTo(start+17,284,start-17,740,start,1024);ctx.stroke()
    }
    for(const seam of [97,882]){
      ctx.lineWidth=1.17;ctx.strokeStyle='#19181951';ctx.beginPath();ctx.moveTo(seam,0)
      for(let row=1;row<64;row++)ctx.lineTo(seam+random()*1.21,row*16)
      ctx.lineTo(seam,1024);ctx.stroke()
    }
    for(let mark=0;mark<19;mark++){
      let east=120+random()*760,south=70+random()*760
      ctx.beginPath();ctx.moveTo(east,south)
      for(let point=0;point<18;point++){
        east+=random()*14-7;south+=random()*7;ctx.lineTo(east,south)
      }
      ctx.strokeStyle='rgba(36,37,41,0.4)';ctx.lineWidth=0.75;ctx.stroke()
    }
  }))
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
