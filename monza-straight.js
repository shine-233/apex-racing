import {BufferAttribute,BufferGeometry,CanvasTexture,Color,DataTexture,DoubleSide,Float32BufferAttribute,LinearFilter,LinearMipmapLinearFilter,Mesh,MeshStandardMaterial,SRGBColorSpace,Uint16BufferAttribute} from 'three'

import {buildCircuitNormals} from './circuit-normals.js'

// The pit modules and grandstand use different pitches. Use the same end
// elevations as pitStation() so long, shallow fascia joints stay aligned.
const ice=0xe4e7e2,alloy=0xb0bbbc,slate=0x354249,ink=0x17242a
const white=0xffffff,verde=0x087651,rosso=0xc92a29
const paint=[verde,ice,rosso]
const size=1024
const regions={
  plain:[979,473,24,24],concrete:[5,6,1014,116],ribs:[5,134,1014,84],
  speed:[5,230,502,74],circuit:[517,230,502,74],
  central:[5,316,502,74],pits:[517,316,502,74],
  grille:[5,402,205,102],panels:[221,402,214,102],lane:[447,402,490,102],exit:[953,402,64,48]
}
// Normalized ushort UVs keep the error below 1/64 texel across this atlas.
const corners=Object.fromEntries(Object.entries(regions).map(([key,[x,y,w,h]])=>{
  const u=Math.round(x*65535/size),v=Math.round((1-(y+h)/512)*65535)
  const right=Math.round((x+w)*65535/size),top=Math.round((1-y/512)*65535)
  // Long thin mullions can select the coarsest mip along just one axis.
  // Sample the white swatch at its centre so a green exit sign never bleeds
  // into the plain metal at a distance.
  if(key==='plain'){
    const center=Math.round((u+right)/2),middle=Math.round((v+top)/2)
    return [key,[center,middle,center,middle,center,middle,center,middle]]
  }
  return [key,[u,v,right,v,right,top,u,top]]
}))
// Match the grime and tyre marks at adjoining panel edges while keeping the
// direction of gravity, the lettering and the tricolour bands unchanged.
for(const key of ['concrete','lane']){
  const [u,v,right,,,top]=corners[key]
  corners[key+'Reverse']=[right,v,u,v,u,top,right,top]
}

// All artwork and surface layers are drawn here, once per loaded circuit.
// Leave gutters between samples to keep lettering out of the sheet metal.
function makeAtlas(detail){
  if(typeof document==='undefined')return null
  const canvas=document.createElement('canvas'),scale=detail?1:.5
  canvas.width=size*scale;canvas.height=size*scale/2
  const ctx=canvas.getContext('2d')
  if(!ctx)return null
  if(scale!==1)ctx.scale(scale,scale)
  const rect=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h)}
  let seed=1947
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const fade=(y,height,steps)=>{
    const gradient=ctx.createLinearGradient(0,y,0,y+height)
    for(const [t,c] of steps)gradient.addColorStop(t,c)
    return gradient
  }
  rect(0,0,1024,512,'#ffffff')
  rect(0,0,1024,128,fade(4,119,[[0,'#a2a8ac'],[.12,'#edeae2'],[.68,'#d8d8d2'],[1,'#898e8c']]))
  const streak=fade(6,73,[[0,'#46443c31'],[1,'#77756a00']])
  const mud=fade(68,54,[[0,'#37342800'],[1,'#463b2937']])
  for(let i=0;i<86;i++){
    const x=rand()*1024,width=rand()*9+.6
    rect(x,6,width,73,streak)
    rect(x,68,width*.7,54,mud)
  }
  for(let i=0;i<(detail?6400:1200);i++){
    rect(1024*rand(),5+115*rand(),.8+rand()*2,.7+rand()*1.5,rand()>.4?'#11191325':'#fffffa50')
  }
  for(let x=53;x<1024;x+=229)for(const y of [33,94]){
    rect(x-2,y-2,5,6,'#f2f1e9');rect(x-2,y-2,5,5,'#868c89');rect(x-1,y-1,3,3,'#515958')
  }
  rect(0,128,1024,96,'#b7c0c3')
  for(let y=133;y<220;y+=12){
    rect(0,y,1024,12,fade(y,12,[[0,'#818c93'],[.19,'#e9eae3'],[.68,'#c2cbca'],[1,'#869194']]))
  }
  for(let x=5;x<1024;x+=126.75){
    rect(x-1,132,2,88,'#48515566');rect(x+1,132,1,88,'#ffffffe0')
    for(const y of [143,203])rect(x+6,y,2.6,2.6,'#546168')
  }
  function sign(key,label,number,body,letter,wide=false){
    const [x,y,w,h]=regions[key]
    rect(x-5,y-5,w+10,h+10,body)
    for(let i=0;i<3;i++)rect(x+9+i*10,y+6,10,h-12,['#138356','#f7f3eb','#d5322e'][i])
    ctx.textBaseline='middle';ctx.textAlign='left';ctx.fillStyle=letter
    ctx.font='italic 900 49px Arial, sans-serif';ctx.fillText(label,x+54,y+39,wide?425:331)
    if(number){
      rect(x+390,y+11,1,52,letter)
      ctx.font='bold 41px Arial, sans-serif';ctx.textAlign='center';ctx.fillStyle=letter
      ctx.fillText(number,x+443,y+39,84)
    }
    rect(x,y+2,w,1,'#ffffff48');rect(x,y+h-3,w,2,'#14161940')
    for(const px of [x+3,x+w-5])for(const py of [y+6,y+h-8])rect(px,py,2,2,'#747d78')
  }
  sign('speed','MONZA','1922','#164137','#f7f6ed')
  sign('circuit','AUTODROMO NAZIONALE','','#eeeee9','#143b34',true)
  sign('central','CENTRALE','01','#193442','#f9f9ed')
  sign('pits','RETTIFILO BOX','','#edf0ed','#1a333b',true)
  rect(0,396,216,116,'#202a2c')
  for(let y=401;y<510;y+=8){
    rect(0,y,216,3,'#657279');rect(0,y,216,1,'#9aadae')
  }
  for(let x=4;x<216;x+=51){rect(x,398,3,111,'#515d60');rect(x+1,398,1,111,'#98a2a3')}
  rect(216,396,225,116,fade(399,108,[[0,'#848f95'],[.2,'#c9d1d2'],[.91,'#d1d4d2'],[1,'#899698']]))
  for(let x=221;x<440;x+=35.7){rect(x-1,399,2,109,'#596065');rect(x+1,399,1,109,'#ededed')}
  rect(441,396,504,116,'#87898a')
  for(const center of [431,476]){
    rect(441,center-15,504,30,fade(center-15,30,[[0,'#34323500'],[.5,'#2d2b325c'],[1,'#34323500']]))
    for(let i=0;i<72;i++){
      const start=441+rand()*450,length=Math.min(945-start,8+rand()*101)
      rect(start,center-8+rand()*16,length,.3+rand()*.7,'#121c231f')
    }
  }
  for(let i=0;i<(detail?5200:1300);i++)rect(441+rand()*501,399+rand()*109,.51+rand()*1.28,.64+rand()*.91,rand()>.41?'#14191f29':'#f6f6ee49')
  rect(948,397,76,58,'#11794b')
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 15px Arial, sans-serif'
  ctx.fillStyle='#f6f4e9';ctx.fillText('USCITA',985,412,60)
  rect(982,422,6,20,'#f6f4e9')
  for(let j=0;j<13;j++)for(const side of [-1,1]){
    rect(982+side*(12-j),428+j,6,4,'#f6f4e9')
  }
  const map=new CanvasTexture(canvas)
  map.name='monza-straight-panels';map.colorSpace=SRGBColorSpace;map.anisotropy=detail?8:2
  return map
}

// Red stores relief, green roughness and blue metalness. The data texture
// uses a bottom-left origin, opposite the canvas used for the colour map.
function surfaceAtlas(){
  const w=256,h=128,data=new Uint8Array(w*h*4)
  let seed=1922
  for(let row=0;row<h;row++)for(let col=0;col<w;col++){
    const x=col*4+2,y=row*4+2,at=((h-1-row)*w+col)*4
    const grit=((seed=Math.imul(seed,1664525)+1013904223>>>0)>>>24)/255-.5
    let height=128,rough=159,metal=28
    if(y<128){
      height+=grit*74;rough=232+grit*33;metal=0
    }else if(y<224){
      const flute=Math.sin((y-133)*Math.PI/6)
      height+=flute*79;rough=137+flute*26;metal=126
    }else if(y<396){
      // Avoid embossing the lettering of the painted signs.
      rough=151;metal=12
    }else if(x<216){
      height+=row%2?52:-46;rough=151;metal=103
    }else if(x<441){
      height=Math.abs((x-221)%35.7)<3?71:128;rough=152;metal=116
    }else if(x<945){
      const band=Math.min(Math.abs(y-431),Math.abs(y-476))
      height+=grit*92;rough=217+grit*52-36*Math.max(0,1-band/13);metal=0
    }
    data[at]=height;data[at+1]=rough;data[at+2]=metal;data[at+3]=255
  }
  const map=new DataTexture(data,w,h)
  map.name='monza-straight-surface';map.generateMipmaps=true
  map.magFilter=LinearFilter;map.minFilter=LinearMipmapLinearFilter
  map.needsUpdate=true
  return map
}

function architecture(path){
  const {get,step}=path,origin=get(0)
  const positions=[],indices=[],trim=[],colors=[],uv=[],tint=new Color()
  let target=indices
  // Keep small hardware at the end of the same index buffer. The renderer
  // can omit it in a distant view without another material or draw call.
  function close(draw){
    const previous=target
    target=trim
    draw()
    target=previous
  }
  const level=at=>{
    const i=Math.floor(at/step),t=at/step-i
    return get(i).y*(1-t)+get(i+1).y*t
  }
  let grade=0,base=0
  // Local triples represent right, height above the module and lap station.
  function frame(start,end,horizontal=false){
    const from=level(start)
    const to=level(end)
    grade=horizontal||start===end?0:(to-from)/(end-start)
    base=horizontal?(from+to)*.5:from-grade*start
  }
  function ground(surface,x,s){
    const east=origin.x+x*origin.rx+s*origin.rz,south=origin.z+x*origin.rz-s*origin.rx
    const y=surface(east,south)-base-s*grade
    return Number.isFinite(y)?y:-.3
  }
  function vertex([x,h,s],r,g,b){
    positions.push(origin.x+x*origin.rx+s*origin.rz,base+h+s*grade,origin.z+x*origin.rz-s*origin.rx)
    colors.push(r,g,b)
  }
  function face(a,b,c,d,color,region='plain',shade=1){
    const start=positions.length/3
    tint.setHex(color).multiplyScalar(shade)
    const r=Math.round(tint.r*65535),g=Math.round(tint.g*65535),bl=Math.round(tint.b*65535)
    vertex(a,r,g,bl);vertex(b,r,g,bl);vertex(c,r,g,bl);vertex(d,r,g,bl)
    uv.push(...corners[region])
    target.push(start,start+1,start+2,start,start+2,start+3)
  }
  function fascia(x,lo,hi,first,last,color,region,shade){
    const a=x<0?first:last,b=x<0?last:first
    face([x,lo,a],[x,lo,b],[x,hi,b],[x,hi,a],color,region,shade)
  }
  function end(s,x1,x2,lo,hi,color,region,shade){
    face([x1,lo,s],[x2,lo,s],[x2,hi,s],[x1,hi,s],color,region,shade)
  }
  function lid(x1,x2,h,a,b,color,region,shade){
    face([x1,h,a],[x2,h,a],[x2,h,b],[x1,h,b],color,region,shade)
  }
  // Faces copy positions immediately, so all beams can share both end sections.
  const crossCorners=[[1,1],[-1,1],[-1,-1],[1,-1]]
  const sectionA=crossCorners.map(()=>[0,0,0]),sectionB=crossCorners.map(()=>[0,0,0])
  // A narrow four-sided beam. Adjacent members or a column cap close the ends.
  function beam([a,b,c],[x,y,z],width,color){
    const dx=x-a,dy=y-b,dz=z-c,length=Math.hypot(dx,dy,dz),run=Math.hypot(dx,dz)
    if(length<.0001)return
    const r=width/2,lx=run?-dz*r/run:r,lz=run?dx*r/run:0
    const mx=dy*lz/length,my=(dz*lx-dx*lz)/length,mz=-dy*lx/length
    for(let k=0;k<4;k++){
      const p=crossCorners[k][0],q=crossCorners[k][1],first=sectionA[k],last=sectionB[k]
      first[0]=a+p*lx+q*mx;first[1]=b+q*my;first[2]=c+p*lz+q*mz
      last[0]=x+p*lx+q*mx;last[1]=y+q*my;last[2]=z+p*lz+q*mz
    }
    for(let k=0;k<4;k++){
      const n=(k+1)%4
      face(sectionA[k],sectionA[n],sectionB[n],sectionB[k],color)
    }
  }
  function build(scene,material,name){
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(positions,3))
    g.setAttribute('color',new Uint16BufferAttribute(colors,3,true))
    g.setAttribute('uv',new Uint16BufferAttribute(uv,2,true))
    const Index=positions.length/3<=65535?Uint16Array:Uint32Array
    const order=new Index(indices.length+trim.length)
    order.set(indices);order.set(trim,indices.length)
    g.setIndex(new BufferAttribute(order,1));buildCircuitNormals(g);g.computeBoundingSphere()
    g.userData.coarse=indices.length
    g.setDrawRange(0,g.index.count)
    const mesh=new Mesh(g,material)
    mesh.name='monza-'+name;mesh.receiveShadow=true;mesh.matrixAutoUpdate=false
    positions.length=indices.length=trim.length=colors.length=uv.length=0
    scene.add(mesh)
    return mesh
  }
  return {frame,ground,face,fascia,end,lid,beam,close,build}
}

function pitWall(batch,path,detail){
  const {frame,fascia,lid,end,close}=batch
  // Narrow removable panels clipped to the fence side of the racing straight.
  // The guardrail follows the local road width, unlike the garage foundations.
  const span=path.step,edge=path.get(0).width+5.52,skin=edge-.161
  const start=-Math.floor(118/span),last=Math.floor(173/span)
  for(let i=start;i<last;i++){
    const a=i*span,b=a+span
    frame(a,b)
    const joint=i%2===0
    fascia(skin,-.045,1.011,a,b,white,joint?'concrete':'concreteReverse',.9+.067*Math.sin(i*21))
    lid(skin,edge+.09,1.015,a,b,alloy)
    fascia(skin-.004,.937,1.015,a,b,ice)
    close(()=>fascia(skin-.005,.051,.092,a,b,slate))
    if(joint)fascia(skin-.006,.016,1.012,a,a+.021,ink)
    if(i===start||i===last-1)end(i===start?a:b,skin,edge+.09,-.045,1.015,alloy)
    // Include uncluttered stretches between the repeated painted panels,
    // especially below the bridge uprights and the pit board.
    const group=Math.floor(i/2),k=((group%6)+6)%6
    if((k===0||k===1)&&!(b>57&&a<91)&&i+2<=last){
      const x=skin-.018,begin=group*span*2+.25,finish=begin+span*2-.50
      if(joint){
        frame(begin,finish)
        fascia(x,.14,.895,begin,finish,white,k?'circuit':group%12?'speed':'pits')
        lid(x,skin,.896,begin,finish,alloy)
      }
    }else if(k===3){
      for(let row=0;row<3;row++)fascia(skin-.008,.279+row*.112,.391+row*.112,a,b,paint[row])
    }
    if(!detail||!joint)continue
    frame(a,b)
    close(()=>{
      fascia(skin-.009,.916,1.026,a-.061,a+.065,alloy)
      fascia(skin-.012,.955,1.004,a-.024,a+.024,slate)
      lid(skin-.009,edge+.073,1.026,a-.061,a+.065,ice)
    })
  }
}

function serviceLane(batch,wall,bay,detail){
  const {frame,face,lid,close}=batch
  // The base slab and its three white lines follow the current track width.
  // Garage bays have their own historical pitch and gutter on the other side.
  const left=wall+1.813,right=wall+5.559
  for(let i=-10;i<16;i++){
    const a=(i-.5)*bay,b=a+bay
    frame(a,b)
    const h=.0015,blend=.938+.038*Math.sin(i*2.8)
    face([left,h,a],[left,h,b],[right,h,b],[right,h,a],white,i%2?'laneReverse':'lane',blend)
    // A service strip runs between the two existing white paint lines.
    const x=wall+5.79
    face([x,h,a],[x,h,b],[x+.185,h,b],[x+.185,h,a],alloy,'grille')
    close(()=>{
      for(const edge of [x-.013,x+.185])lid(edge,edge+.014,h+.002,a,b,alloy)
      if(!detail)return
      for(let j=0;j<6;j++){
        const s=a+bay*j/6
        lid(x,x+.185,h+.004,s,s+.032,ice)
      }
      if((i+12)%3!==1)return
      // Flush service covers occupy only the unpainted concrete shoulders.
      const mid=(a+b)*.5
      lid(right-.341,right-.062,h+.003,mid-.32,mid+.32,slate)
      lid(right-.329,right-.071,h+.005,mid-.308,mid+.308,alloy,'grille')
    })
  }
}

function garageRow(batch,wall,detail){
  const {frame,fascia,lid,end,beam,face,close}=batch,front=wall+12.02,lip=front-4.272
  let a=-98.15
  for(let section=-8;section<12;section++){
    const extension=section>=8,pitch=extension?12.5:196.3/16,b=a+pitch
    const roof=extension?12.33:11.77,press=[-7,1,5].includes(section)
    frame(a,b)
    for(const level of [4.64,8.08,roof]){
      // Keep the projecting press-office signs and the podium tiebacks exposed.
      if((level===8.08&&[0,4,6,9].includes(section))||(level===roof&&press))continue
      fascia(lip,level-.209,level+.004,a+.014,b-.014,white,'ribs')
      fascia(lip,level+.005,level+.097,a,b,level===roof?rosso:ice)
      if(!detail)continue
      close(()=>{
        lid(lip,lip+.156,level+.103,a,b,alloy)
        for(let bay=0;bay<3;bay++){
          const s=a+pitch*bay/3
          fascia(lip-.013,level-.217,level+.108,s-.031,s+.031,slate)
        }
      })
    }
    // An open structural spine over the service side leaves the three upper
    // commentary rooms, camera pedestals and mechanical plant unobstructed.
    const high=roof+.16,inner=front+5.85,rear=front+12.38
    const crown=high+2.04,eave=high+1.14
    for(const x of [inner,rear]){
      beam([x,eave,a],[x,eave,b],.126,alloy)
      if(detail)close(()=>beam([x,high+.18,a],[x,high+.18,b],.09,slate))
    }
    const middle=(inner+rear)/2
    beam([middle,crown,a],[middle,crown,b],.152,ice)
    // Partial white canopy above the terrace behind the podium. Most of the
    // service roof stays open, like the uncovered bays in the aerial view.
    if(section>=4&&section<=7){
      for(const x of [inner,rear]){
        const steps=detail?3:1
        for(let j=0;j<steps;j++){
          const s=a+j*pitch/steps,t=a+(j+1)*pitch/steps
          face([x,eave+.077,s],[middle,crown+.077,s],[middle,crown+.077,t],[x,eave+.077,t],ice,'plain',.93+.028*(j%2))
          if(detail)close(()=>beam([x,eave+.085,s],[middle,crown+.085,s],.038,alloy))
        }
        fascia(x,eave-.171,eave+.078,a,b,ice)
      }
    }
    for(let j=0;j<=(section===11?3:2);j++){
      const s=a+pitch*j/3
      for(const x of [inner,rear]){
        beam([x,high-.012,s],[x,eave,s],.146,alloy)
        beam([x,eave,s],[middle,crown,s],.117,ice)
        if(!detail)continue
        close(()=>{
          beam([x,eave,s],[middle,high+.946,s],.092,alloy)
          beam([(x+middle)/2,(eave+crown)/2,s],[middle,high+.946,s],.074,ice)
        })
      }
      if(detail)close(()=>beam([middle,high+.946,s],[middle,crown,s],.077,ice))
    }
    // The ramp across the 1989 block and the extension steps up by 56 cm.
    if(section===8){
      for(const [x,h] of [[inner,eave],[middle,crown],[rear,eave]])beam([x,h-.56,a],[x,h,a],.158,slate)
    }
    if(!press){
      const soffit=roof+.99-1.73*Math.sin(.064),outer=front-2.44-1.73*Math.cos(.064)
      fascia(outer-.015,soffit-.088,soffit+.082,a,b,alloy)
      if(detail)for(let j=0;j<3;j++){
        const s=a+j*pitch/3
        face([outer,soffit-.087,s],[outer,soffit-.087,s+pitch/3],
          [outer+3.445,soffit+.134,s+pitch/3],[outer+3.445,soffit+.134,s],white,'panels',.74)
      }
    }
    if(section===-8||section===11){
      const sign=section===-8?-1:1,s=(sign<0?a:b)+sign*.328,mid=front+6.38
      // Keep the end sign above the heads of the two rows of glazing. Its
      // return and diagonal stays are visible from an elevated rear camera.
      const from=mid-4.86,to=mid+4.86,base=roof-.184,top=base+1.43,back=s-sign*.201
      end(s,from,to,base,top,slate)
      end(s+sign*.026,sign<0?from+.09:to-.09,sign<0?to-.09:from+.09,base+.08,top-.084,white,'speed')
      lid(from,to,top,back,s+sign*.036,ice)
      end(back,from,to,base,top,slate,'panels')
      for(const x of [from,to])fascia(x,base,top,back,s,alloy)
      for(const x of [from+.28,mid,to-.28]){
        beam([x,roof+.064,back],[x,top-.07,back],.129,alloy)
        beam([x,top-.31,back],[x,roof+.125,back-sign*.853],.087,alloy)
      }
    }
    if(detail)close(()=>{
      // Pressed aluminium ceiling cassettes in the recess between the open
      // balcony and the glazing. The matte strips stop at the return walls.
      for(const level of [8.08,roof])for(let j=0;j<3;j++){
        const s=a+j*pitch/3
        lid(front-3.855,front-2.175,level-.171,s+.013,s+pitch/3-.013,white,'panels',.76)
      }
      for(const level of [6.36,9.94]){
        // Narrow dark louvres in the otherwise blank spandrel below the rails.
        const h=level-.98,x=front-4.148
        fascia(x,h-.072,h+.071,a+.02,b-.02,white,'grille')
        // Follow both slopes of the actual wall used by paddock.monzaBox.
        // Keep the blue glass exposed above the sill and keep these returns
        // inside the balcony rails, behind the existing standing spectators.
        const tilt=level<8?.201:.201*.69
        const pane=rise=>front-1.13-.555/Math.cos(tilt)-rise*Math.tan(tilt)
        const strip=(lo,hi,s,t,offset,color,region)=>{
          const lower=pane(lo)-offset,upper=pane(hi)-offset
          face([lower,level+lo,t],[lower,level+lo,s],[upper,level+hi,s],[upper,level+hi,t],color,region)
        }
        for(let i=0;i<8;i++){
          const s=a+pitch*i/8+.046,t=a+pitch*(i+1)/8-.046
          strip(-1.355,-1.057,s,t,.021,alloy,'panels')
          strip(.475,.509,s,t,.034,ice)
          strip(1.324,1.438,s,t,.025,slate)
        }
        const sill=pane(-1.058)
        lid(sill-.144,sill,level-1.056,a,b,ice)
      }
    })
    a=b
  }
}

function grandstand(batch,wall,bay,detail){
  const {frame,fascia,lid,end,beam,close}=batch,back=-wall-15.72
  for(let section=-9;section<=10;section++){
    if(section===-5||section===4)continue // open staircases between roof sections
    const central=section>=-4&&section<=3,wing=section>4
    const a=(section-.5)*bay,b=a+bay,front=central?-wall+.57:wing?-wall-2.51:-wall-1.6
    const ridge=central?17.2:wing?12.52:13.71
    frame(a,b)
    // Curved roof structure and tension stays belong to paddock.js. This
    // skin sits between its metal drip edge and the lower painted channel.
    fascia(front+.145,ridge-.646,ridge-.033,a+.025,b-.025,central?0x567084:white,'ribs')
    if(central){
      const x=back+5.963
      if(section!==-3&&section!==1){
        fascia(x,8.805,9.522,a+.042,b-.042,0x3e5667,'panels')
        for(let slot=0;slot<3;slot++){
          const start=a+bay*slot/3
          fascia(x+.011,8.941,9.343,start+.14,start+bay/3-.14,white,'grille')
        }
      }
      if(section===-4||section===3){
        const side=section===-4?-1:1,cap=(side<0?a:b)+side*.068
        const near=back+4.82,far=back-4.48
        end(cap,far,near,9.14,13.37,white,'panels')
        const first=side<0?far+.124:near-.124,last=side<0?near-.124:far+.124
        end(cap+side*.025,first,last,10.54,11.916,white,'central')
        for(const h of [9.351,12.324])end(cap+side*.014,far+.35,near-.35,h,h+.702,white,'grille')
        for(const x of [far,near])beam([x,9.046,cap],[x,13.52,cap],.137,ice)
        lid(far,near,13.52,cap-.213,cap+.213,alloy)
      }
    }
    if(!detail)continue
    // Finish the interval between the end of the seating and the rear wall.
    fascia(front+.209,ridge-.645,ridge-.014,a-.022,a+.022,alloy)
    const x=-wall-2.927
    // Cast concrete fascia below the first occupied row. Existing section
    // signs and fabric flags are closer to the track and remain visible.
    fascia(x,.027,1.731,a+.018,b-.018,white,section%2?'concreteReverse':'concrete',.87+.066*Math.cos(3.31*section))
    fascia(x+.008,.46,.527,a,b,slate)
    fascia(x+.008,1.699,1.798,a,b,alloy)
  }
  for(const section of [-10,-5,4,11]){
    const mid=section*bay,front=-wall-3.26
    frame(mid-bay*.5,mid+bay*.5)
    // Door leaves sit on the dark recess below the 26 existing stair treads.
    const face=front+.234
    for(const side of [-1,1]){
      const s=mid+side*.547
      fascia(face,.013,1.872,s-.526,s+.526,slate,'panels')
      fascia(face+.014,1.04,1.686,s-.414,s+.414,ink,'grille')
      fascia(face+.017,.819,.91,s-.471,s+.471,ice)
      if(detail)close(()=>{
        beam([face+.043,.857,s-.42],[face+.043,.857,s+.42],.059,alloy)
        for(const h of [.317,1.583])fascia(face+.022,h,h+.144,s+side*.46-.029,s+side*.46+.029,alloy)
      })
      const from=mid+side*1.356,to=mid+side*(bay*.5-.035),base=front+.33
      fascia(base,.012,3.295,Math.min(from,to),Math.max(from,to),white,'concrete')
      fascia(base+.017,3.074,3.118,Math.min(from,to),Math.max(from,to),alloy)
      fascia(base+.017,3.171,3.229,Math.min(from,to),Math.max(from,to),verde)
    }
    fascia(face+.024,1.618,1.931,mid-.211,mid+.211,white,'exit')
  }
}

function podiumTrim(batch,wall,detail){
  const {frame,face,end,beam,lid,close}=batch
  // The podium is a horizontal cantilever with a half-round end. The
  // balcony centre and floor match paddock.podium rather than the wall.
  const station=81,center=wall-1.87,top=8.12,root=wall+8.17,sections=detail?36:18
  frame(station-2.865,station+2.865,true)
  const rim=(theta,r,up)=>[center-r*Math.cos(theta),top+up,station+r*Math.sin(theta)]
  const section=detail?[[2.812,-.59],[2.957,-.539],[3.031,-.412],[3.036,-.264],[2.977,-.159],[2.849,-.096]]:
    [[2.812,-.59],[3.016,-.457],[3.016,-.241],[2.849,-.096]]
  const tone=(k,color)=>k===1?0x8a131c:k===section.length-1?0xe04439:color
  for(let i=0;i<sections;i++){
    const a=(i/sections-.5)*Math.PI,b=((i+1)/sections-.5)*Math.PI
    for(let k=1;k<section.length;k++){
      const p=section[k-1],q=section[k]
      face(rim(a,...p),rim(b,...p),rim(b,...q),rim(a,...q),tone(k,rosso))
    }
    // Flush black face, as seen from the outside stand in the 2010 podium
    // photograph. Keep the glass railing above the deck completely clear.
    const dark=i>=sections/6&&i<5*sections/6
    face(rim(a,2.91,-.124),rim(b,2.91,-.124),rim(b,2.91,.218),rim(a,2.91,.218),dark?ink:ice)
    face(rim(a,2.91,.218),rim(b,2.91,.218),rim(b,2.812,.218),rim(a,2.812,.218),alloy)
    if(detail&&i%3===0){
      const angle=a+.003
      close(()=>face(rim(a,2.914,-.117),rim(angle,2.914,-.117),rim(angle,2.914,.216),rim(a,2.914,.216),slate))
    }
  }
  for(const side of [-1,1]){
    const along=r=>station+side*r
    for(let k=1;k<section.length;k++){
      const [r,h]=section[k-1],[radius,level]=section[k]
      face([center,top+h,along(r)],[root,top+h,along(r)],[root,top+level,along(radius)],[center,top+level,along(radius)],tone(k,rosso))
    }
    const s=along(2.91)
    end(s,center,root,top-.124,top+.218,ink)
    lid(center,root,top+.218,s,s-side*.086,alloy)
    if(!detail)continue
    close(()=>{
      for(let k=0;k<6;k++){
        const x=center+(root-center)*(k+.5)/6
        end(s+side*.009,x-.034,x+.034,top-.12,top+.206,slate)
        for(const h of [top-.057,top+.158])end(s+side*.014,x-.017,x+.017,h-.016,h+.016,alloy)
      }
      // Light-coloured saddles connect the tube to the returning beam.
      for(const x of [root-1.17,root-4.85,center+.76]){
        beam([x,top-.477,along(2.948)],[x,top-.625,along(2.571)],.106,alloy)
        beam([x,top-.625,along(2.571)],[x,top-.51,along(2.273)],.106,slate)
      }
    })
  }
}

function entrancePlatforms(batch,surface,wall,rail,detail){
  const {frame,ground,face,fascia,lid,end,beam,close}=batch
  const front=wall+12.02,center=front+6.38,top=.014
  for(const [side,station] of [[-1,-98.15],[1,148.15]]){
    frame(station,station,true)
    const at=run=>station+side*run
    const sample=(x,run)=>ground(surface,x,at(run))
    // 6.10 + 12.24/2 metres from the local rail is the edge of the deck.
    const first=rail+12.18,last=front+12.981,edge=3.482,half=1.552
    const pad=[]
    for(const x of [first,center-half,center,center+half,last]){
      for(const run of [.113,edge/2,edge])pad.push(sample(x,run))
    }
    const footing=Math.min(...pad,top-.22)-.41
    const light=0xd9b14a
    // End walls already contain the glazed vestibule and the awning. Connect
    // their thresholds with the existing service deck on the track side.
    lid(first,last,top,at(.113),at(edge),white,'concrete')
    end(at(edge),first,last,footing,top,alloy,'concrete')
    for(const x of [first,last])fascia(x,footing,top,at(.113),at(edge),alloy,'concrete')
    for(const sign of [-1,1]){
      const x=center+sign*half,across=sign<0?first:last
      for(const h of [.516,1.048])beam([x,h,at(edge)],[across,h,at(edge)],.067,ice)
      for(let j=0;j<=3;j++){
        const column=x+(across-x)*j/3
        beam([column,top-.015,at(edge)],[column,1.077,at(edge)],.078,alloy)
        if(detail)close(()=>lid(column-.101,column+.101,top+.009,at(edge-.098),at(edge+.098),slate))
      }
      const guard=center+sign*2.47
      for(const [start,stop,tone] of [[top,.146,slate],[.146,.51,rosso],[.51,.68,ice],[.68,.981,rosso]]){
        beam([guard,start,at(2.353)],[guard,stop,at(2.353)],.132,tone)
      }
      lid(guard-.066,guard+.066,.981,at(2.287),at(2.419),alloy)
    }
    for(const h of [.516,1.048])beam([last,h,at(.132)],[last,h,at(edge)],.067,ice)
    for(const run of [.148,1.81])beam([last,top,at(run)],[last,1.071,at(run)],.078,alloy)
    const depth=.326,landing=1.31
    const risers=y=>Math.max(1,Math.min(24,Math.round(Math.abs(top-y)/.172)))
    let count=risers(sample(center,edge)),height,foot,heights
    // Resolve a landing using nine terrain samples. On a slope, the number
    // of risers alters the landing position, so move the pad and resample.
    for(let iteration=0;iteration<4;iteration++){
      foot=edge+count*depth;heights=[]
      for(const dx of [-half,0,half])for(const s of [0,landing*.5,landing])heights.push(sample(center+dx,foot+s))
      height=Math.max(...heights)+.043
      const n=risers(height)
      if(count===n||iteration===3)break
      count=n
    }
    const left=center-half,right=center+half,base=Math.min(...heights,top)-.264
    const rise=(top-height)/count
    lid(left,right,height,at(foot),at(foot+landing),white,'concrete')
    end(at(foot+landing),left,right,base,height,alloy,'concrete')
    for(const x of [left,right]){
      fascia(x,base,height,at(foot),at(foot+landing),alloy)
      for(const h of [.516,1.048])beam([x,top+h,at(edge)],[x,height+h,at(foot)],.063,ice)
      beam([x,top-.136,at(edge)],[x,height-.136,at(foot)],.149,slate)
      const intervals=Math.max(1,Math.ceil(count/4))
      for(let i=0;i<=intervals;i++){
        const fraction=i/intervals,station=at(edge+(foot-edge)*fraction),up=top-(top-height)*fraction
        beam([x,up-.156,station],[x,up+1.078,station],.069,alloy)
      }
    }
    if(detail&&Math.abs(rise)>.078&&Math.abs(rise)<.225){
      for(let i=0;i<count;i++){
        const y=top-(i+1)*rise,s=edge+depth*i
        lid(left,right,y,at(s),at(s+depth),ice)
        end(at(s),left,right,y,y+rise,alloy)
        close(()=>lid(left+.052,right-.052,y+.005,at(s+depth-.084),at(s+depth-.029),i===0||i===count-1?light:slate))
      }
    }else face([left,top,at(edge)],[right,top,at(edge)],[right,height,at(foot)],[left,height,at(foot)],alloy,'ribs')
  }
}

export function addMonzaStraight(scene,path,settings){
  const detail=settings.quality>.8,wall=path.track.width+5.52
  const bay=Math.max(1,Math.round(12/path.step))*path.step
  const map=makeAtlas(detail),surface=detail&&map?surfaceAtlas():null
  const material=new MeshStandardMaterial({map,vertexColors:true,side:DoubleSide,
    roughnessMap:surface,roughness:surface?(settings.wet?.56:.96):(settings.wet?.39:.71),
    metalnessMap:surface,metalness:surface?.73:0,bumpMap:surface,bumpScale:settings.wet?.002:.004,
    envMapIntensity:settings.wet?.48:.24})
  material.name='monza-straight-cladding'
  if(map){
    const dispose=scene.userData.dispose
    let released=false
    function release(){
      if(released)return
      released=true
      material.removeEventListener('dispose',release)
      map.dispose();surface?.dispose()
    }
    material.addEventListener('dispose',release)
    scene.userData.dispose=()=>{release();dispose?.()}
  }
  const structures=architecture(path),trackside=architecture(path),rail=path.get(0).width+5.52
  garageRow(structures,wall,detail)
  grandstand(structures,rail,bay,detail)
  podiumTrim(structures,wall,detail)
  pitWall(trackside,path,detail)
  serviceLane(trackside,rail,bay,detail)
  const skyline=structures.build(scene,material,'straight-roofs')
  let panels
  const fit=scene.userData.fitMonzaStairs
  const finish=()=>{panels=trackside.build(scene,material,'straight-parapet')}
  if(fit){
    // terrain.js supplies the higher of local bank and terrain here. Preserve
    // the original fitting pass for the bridges, signs and historic banking.
    scene.userData.fitMonzaStairs=surface=>{
      fit(surface)
      entrancePlatforms(trackside,surface,wall,rail,detail)
      finish()
    }
  }else finish()
  const origin=path.get(0),update=scene.userData.update
  function show(mesh,distance,limit,near){
    // Use separate approach and departure distances to avoid toggling twice
    // when an exterior camera follows a slow car at the culling boundary.
    mesh.visible=distance<(limit+(mesh.visible?12:0))**2
    if(!mesh.visible)return
    const g=mesh.geometry,full=g.index.count
    const count=distance<(near+(g.drawRange.count===full?8:0))**2?full:g.userData.coarse
    if(count!==g.drawRange.count)g.setDrawRange(0,count)
  }
  scene.userData.update=sim=>{
    update?.(sim)
    const dx=sim.x-origin.x,dz=sim.z-origin.z
    // Distance to the building footprint, including both ends of the pit
    // lane. A sphere centred halfway down the straight drops the end signs
    // too soon when viewed from the last turn.
    const right=dx*origin.rx+dz*origin.rz,station=dx*origin.rz-dz*origin.rx
    const lateral=Math.max(0,-33-right,right-37),longitudinal=Math.max(0,-129-station,station-187)
    const distance=lateral*lateral+longitudinal*longitudinal
    show(skyline,distance,568,detail?128:82)
    if(panels)show(panels,distance,318,detail?94:62)
  }
}
