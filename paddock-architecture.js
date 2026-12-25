import * as Three from 'three'

const porcelain=0xe1e1da,graphite=0x293339,zinc=0x9aa6aa,concrete=0xb7b8b6

function inclinedWall(fall){
  const shell=new Three.BoxGeometry()
  const corners=shell.attributes.position
  for(let index=0;index<corners.count;index++){
    if(corners.getY(index)>0)corners.setY(index,.5-fall*corners.getX(index))
  }
  shell.computeVertexNormals()
  return shell
}

function spaTower(point,front,wall,{block,box,piece,structure,glass,roofMetal,detail}){
  const landing={...point,bank:0,grade:0,ramp:false}
  const center=front+6.4,slab=new Three.CylinderGeometry(.5,.5,1,detail?28:16)
  const ivory=0xf3f1e5,window=0x71909c
  block(landing,center+1.96,5.57,0,9.8,22.66,13.6,porcelain,0,0,true)
  block(landing,center-4.4,1.96,0,4.62,8.58,13.4,concrete,0,0,true)
  for(const [floor,base] of [6.06,9.48,12.9,16.32].entries()){
    const depth=floor===3?13.5:18.4
    const width=floor===3?15.4:19.7
    piece(slab,structure,landing,center,base,0,width,.85,depth,ivory,0,0,0,true)
    piece(slab,structure,landing,center,base-.46,0,width-.48,.14,depth-.42,0x465054)
    if(floor<3){
      piece(slab,glass,landing,center,base+1.62,0,13.9,2.7,13.12,window)
      block(landing,center+2.35,base+1.64,-6.9,7.62,2.54,.41,window,0,0,false,glass)
    }
    if(!detail)continue
    const segments=16
    for(let panel=0;panel<=segments;panel++){
      const angle=panel*Math.PI/segments
      const edge=center-(width*.5-.22)*Math.sin(angle),along=(depth*.5-.24)*Math.cos(angle)
      block(landing,edge,base+.95,along,.072,1.14,.072,zinc)
      if(panel===segments)continue
      const next=angle+Math.PI/segments
      const across=(width*.5-.22)*(Math.sin(angle)-Math.sin(next))
      const shift=(depth*.5-.24)*(Math.cos(next)-Math.cos(angle))
      for(const lift of [.96,1.51])piece(box,structure,landing,edge+across/2,base+lift,along+shift/2,Math.hypot(across,shift)+.04,.062,.067,zinc,Math.atan2(shift,across))
    }
  }
  piece(inclinedWall(.4),structure,landing,center+1.04,19.74,0,12.62,6.22,13.38,ivory,0,0,0,true)
  block(landing,center+1.04,22.92,0,13.16,.19,13.8,porcelain,-.195,0,true,roofMetal)
  const face=-6.744,axis=center-1.55
  block(landing,center+3.02,17.55,face,5.42,1.64,.18,window,0,0,false,glass)
  block(landing,center-2.06,17.68,face,1.48,2.04,.16,graphite)
  for(let tick=0;tick<12;tick++){
    const angle=tick*Math.PI/6
    block(landing,axis+1.68*Math.sin(angle),20.63+1.68*Math.cos(angle),face,.127,tick%3?.31:.48,.081,graphite,-angle)
  }
  block(landing,axis+.38,20.94,face-.047,.144,1.14,.083,graphite,-.88)
  block(landing,axis-.23,21.29,face-.106,.11,1.53,.075,graphite,.34)
  const left=-wall-19.6,right=center-5.21,run=right-left
  const middle=(left+right)/2,level=9.41
  block(landing,middle,level,0,run,.76,3.12,porcelain,0,0,true)
  for(const edge of [-1,1]){
    block(landing,middle,level+.42,edge*1.52,run,.51,.158,ivory)
    block(landing,middle,level-.46,edge*1.29,run,.27,.31,0x59656a)
    for(const height of [1.1,1.64])block(landing,middle,level+height,edge*1.51,run,.085,.085,zinc)
    const posts=Math.ceil(run/(detail?2.04:4.2))
    for(let index=0;index<=posts;index++)block(landing,left+index*run/posts,level+1.16,edge*1.5,.077,1.08,.083,zinc)
  }
  for(const edge of [left+.69,-wall-2.06,wall+2.06]){
    block(landing,edge,1.83,0,.77,14.6,1.68,concrete,0,0,true)
    block(landing,edge,8.87,0,1.24,.38,2.91,porcelain)
  }
  block(landing,left-1.81,2.22,0,4.76,13.75,4.71,0x696f72,0,0,true)
  block(landing,left-1.81,9.41,0,4.92,.78,4.9,porcelain)
  for(const edge of [-1,1])block(landing,left-1.81,10.47,edge*2.32,4.81,1.38,.11,zinc)
}

export function spaEndurance(path,wall,offset,bay,reserved,architecture){
  const {get,step,track}=path,{block,piece,structure,glass,roofMetal,detail}=architecture
  const bridge=track.landmarks[0].exit+(76+16.5*bay+293-.5*bay)/2
  const front=wall+12.8
  const edge=station=>{
    const position=station/step,index=Math.floor(position),amount=position-index
    const start=offset(get(index),wall,0),end=offset(get(index+1),wall,0)
    return start.map((value,axis)=>value+(end[axis]-value)*amount)
  }
  function frame(station,span){
    const [first,base,near]=edge(station-span*.5),[last,top,far]=edge(station+span*.5)
    const length=Math.hypot(last-first,near-far),rx=(near-far)/length,rz=(last-first)/length
    reserved.push([station,1])
    return {x:(first+last)*.5-wall*rx,y:(base+top)*.5,z:(near+far)*.5-wall*rz,
      width:track.width,bank:0,rx,rz,yaw:Math.atan2(rz,rx),grade:(top-base)/length,ramp:true}
  }
  const pitch=10.8
  const skylight=new Three.BoxGeometry()
  skylight.userData.grounded=true
  const corners=skylight.attributes.position
  for(let index=0;index<corners.count;index++)if(corners.getY(index)>0)corners.setY(index,-corners.getZ(index))
  skylight.computeVertexNormals()
  for(let section=-10;section<=18;section++){
    const point=frame(bridge+section*pitch,pitch)
    block(point,wall+6.49,-1.86,0,12.84,3.91,pitch+.018,0x686d70)
    block(point,wall+2.1,.113,0,.135,.028,pitch,porcelain)
    if(!section){
      spaTower(point,front,wall,architecture)
      continue
    }
    if(Math.abs(section)===1||section===8){
      block(point,front+6.24,-2.12,0,12.51,4.41,pitch+.01,0x575d5f)
      continue
    }
    const canopy=section< -6,clerestory=section<0&&!canopy,loft=section>0&&section<8
    const rise=clerestory?8.21:canopy?7.51:loft?7.1:4.49
    const tint=section<0?0xa5987e:0x989c98
    block(point,front+6.81,(rise-5.32)/2,0,12.82,rise+5.32,pitch-.028,tint,0,0,true)
    block(point,front+.12,2.09,0,.64,4.1,pitch-.015,graphite)
    for(const side of [-1,1]){
      const along=side*pitch*.25,open=(section+side*3)%5===0
      const height=open?.85:section%3?3.18:2.84
      block(point,front-.221,3.37-height*.5,along,.133,height,4.92,open?zinc:section%3?0x687578:0x86928f)
      block(point,front-.331,1.91,along-pitch*.25,.37,3.87,.32,0x484b49)
      if(detail)for(const lift of [.11,.22,.53])block(point,front-.298,3.37-height+lift,along,.051,.054,4.89,0x454b4d)
    }
    block(point,front-.59,3.96,0,2.22,.33,pitch+.012,concrete,0,0,true)
    block(point,front-1.72,3.82,0,.13,.27,pitch,0x242c2f)
    if(section<8){
      block(point,front+.03,5.77,0,.83,2.86,pitch-.146,loft?0x92a8aa:0x687e87,0,0,false,glass)
      for(let column=0;column<5;column++)block(point,front-.44,5.78,(column/5-.5)*pitch,.23,3.26,.16,0x282d2f)
      block(point,front-.49,6.57,0,.18,.113,pitch,graphite)
      block(point,front-.67,rise-.16,0,2.29,.43,pitch,clerestory?0x504f46:0xabb0ad,0,0,true)
    }
    if(canopy){
      for(let rib=0;rib<7;rib++){
        const angle=-.62+(rib+.5)*1.24/7
        block(point,front+5.84+13.18*Math.sin(angle),rise+13.18*(Math.cos(angle)-.814),0,2.37,.21,pitch,0x859096,-angle,0,true,roofMetal)
      }
      if(section===-10||section===-7){
        const shift=section===-10?-pitch*.5:pitch*.5
        for(let rib=-5;rib<=5;rib++){
          const height=13.18*(Math.sqrt(1-(rib*1.25/13.18)**2)-.814)
          block(point,front+5.84+rib*1.25,rise+height*.5,shift,1.25,height,.21,0x495963)
        }
      }
    }else if(clerestory){
      for(const side of [-1,1]){
        const shift=side*pitch*.25
        block(point,front+5.91,rise+.94,shift,14.83,.19,5.76,0x6f7775,0,.352,true,roofMetal)
        block(point,front+5.91,rise+.917,shift+2.58,14.64,1.87,.16,0x71848d,0,0,false,glass)
        piece(skylight,structure,point,front-1.17,rise+.95,shift,.27,1.94,5.39,0x49565e)
        block(point,front-1.46,rise+.93,shift,.122,.181,5.78,zinc,0,.352)
      }
    }else{
      block(point,front+5.88,rise+.032,0,14.98,.188,pitch+.018,0x9dabae,0,0,true,roofMetal)
      for(const height of [.6,1.24])block(point,front-1.36,rise+height,0,.079,.079,pitch,zinc)
      for(let post=0;post<4;post++)block(point,front-1.36,rise+.64,(post/4-.5)*pitch,.071,1.28,.071,zinc)
    }
  }
  return [bridge+4*pitch,1,14.5*pitch,33]
}

export function hamiltonHotel(pitStation,wall,bay,pitPlan,{block,glass,roofMetal,decal,crowd,hotelGuests,crowdVariation,detail}){
  const facade=-wall-9.03,navy=0x22334a,pewter=0x5e6c78,ivory=0xdad9ce
  const pitch=bay/3,levels=[6.77,10.04,13.31,16.58]
  const shades=[0xa4b7bc,0x8298a4,0x95abb3,0x647d8d,0x9eacaf]
  for(let unit=1;unit<=9;unit++){
    const point=pitStation(unit*bay,bay),half=bay/2
    const stair=unit===5||unit===9,cladding=stair?pewter:unit<5?porcelain:ivory
    block(point,facade-8.24,6.47,0,14.39,23.67,bay,cladding,0,0,true)
    block(point,facade-.57,.55,0,1.21,9.14,bay,navy)
    block(point,facade-7.26,18.42,0,17.19,.35,bay,porcelain,0,0,true)
    block(point,facade+1.38,18.49,0,.158,.59,bay,navy)
    if(stair){
      block(point,facade-.12,11.71,0,2.14,13.18,bay-.17,0x688494,0,0,false,glass)
      for(const lift of [5.16,8.44,11.73,15,18.27])block(point,facade+.986,lift,0,.26,.19,bay,zinc)
      for(let rib=-3;rib<=3;rib++)block(point,facade+1.04,11.68,rib*bay/7,.268,13.11,.109,pewter)
      block(point,facade-8.43,19.42,0,9.08,1.69,bay*.84,pewter,0,0,true)
      block(point,facade-8.43,20.34,0,9.38,.21,bay*.86,porcelain)
    }else{
      for(const [floor,level] of levels.entries()){
        const shade=shades[(unit*3+floor*floor)%shades.length]
        block(point,facade-.75,level,0,.69,2.81,bay-.06,shade,0,0,false,glass)
        block(point,facade-.07,level-1.5,0,2.27,.36,bay,cladding,0,0,true)
        block(point,facade+.76,level-.81,0,.068,.88,bay-.12,0x8ca1ad,0,0,false,glass)
        block(point,facade+.77,level-.34,0,.088,.078,bay,zinc)
        for(let room=-1;room<=1;room++){
          const along=room*pitch
          block(point,facade-.35,level,along+.34,.147,2.91,.1,navy)
          if(!detail)continue
          const drawn=((floor+unit*3+room)**2+unit)%7
          if(drawn<3){
            const width=.42+.27*drawn
            block(point,facade-.386,level,along+pitch*.5-width*.5-.16,.069,2.71,width,drawn===1?zinc:0xb9b3a4)
          }
          block(point,facade+.83,level-.83,along,.085,1.04,.07,pewter)
        }
      }
      for(const offset of [-half,-pitch/2,pitch/2]){
        block(point,facade+.17,11.73,offset,1.68,13.1,.19,cladding,0,0,true)
        block(point,facade+1.04,11.73,offset,.09,13.14,.22,porcelain)
      }
    }
    if(unit===1||unit===9){
      const end=unit===1?-1:1
      block(point,facade-7.13,11.62,end*half,16.41,13.61,.31,ivory,0,0,true)
      for(const lift of levels){
        block(point,facade-6.27,lift,end*(half+.19),9.38,2.14,.18,0x879eab,0,0,false,glass)
        block(point,facade-6.27,lift-1.14,end*(half+.29),9.76,.143,.43,pewter)
        for(const pane of [-3,-1,1,3])block(point,facade-6.27+pane,lift,end*(half+.31),.131,2.16,.096,zinc)
      }
    }
    const front=-wall-(unit>7?5.83:2.68),depth=front-facade
    block(point,front-depth*.5,-1.92,0,depth,7.06,bay,concrete,0,0,true)
    block(point,facade+.19,3.37,0,.55,3.52,bay,0x9daebb,0,0,false,glass)
    for(const level of [1.72,5.11]){
      block(point,front-depth*.5,level,0,depth+.29,.29,bay,pewter,0,0,true,roofMetal)
      block(point,front+.156,level,0,.155,.73,bay,navy)
      block(point,front+.237,level+.245,0,.032,.063,bay,0xb0513e)
      for(const lift of [.69,1.31])block(point,front-.1,level+lift,0,.074,.058,bay,zinc)
      // Seat each post inside the 290 mm slab and overlap both handrails.
      for(let post=0;post<5;post++)block(point,front-.1,level+.723,(post/5-.5)*bay,.071,1.206,.072,zinc)
      if(unit!==5||level<5){
        if(detail&&hotelGuests)hotelGuests(point,front-1.22,level+.145,bay-1.2,crowdVariation())
        else decal(point,front-1.22,level+.953,0,bay-1.2,1.61,crowd,-1,0xe3e3d9)
      }
    }
    for(const along of [-half+.14,0,half-.14])block(point,front-.45,3.41,along,.195,3.45,.198,graphite)
  }
  const station=(pitPlan.gaps.at(-1)+pitPlan.gaps.length-.5)*pitPlan.pitch+pitPlan.center-pitPlan.half+5
  const bridge=pitStation(station,3.99),left=facade+.89,right=wall+7.05
  const center=(right+left)*.5,length=right-left
  block(bridge,center,8.19,0,length,.438,3.97,porcelain,0,0,true)
  block(bridge,center,9.91,0,length,3.02,3.65,0x7994a4,0,0,false,glass)
  block(bridge,center,11.54,0,length,.267,4.01,porcelain,0,0,true,roofMetal)
  for(const side of [-1,1]){
    block(bridge,center,8.43,side*1.94,length,.69,.156,navy)
    block(bridge,center,11.47,side*1.94,length,.318,.168,pewter)
    const sections=18,pitch=length/sections
    for(let panel=0;panel<sections;panel++){
      const across=left+(panel+.5)*pitch,diagonal=panel%2?1:-1
      block(bridge,across,10.04,side*1.855,Math.hypot(pitch,2.61),.118,.11,zinc,diagonal*Math.atan2(2.61,pitch))
      if(detail)block(bridge,across-pitch*.5,10.04,side*1.85,.071,2.72,.083,pewter)
    }
    const axis=side*(wall+2.26)
    block(bridge,axis,-1.31,0,.89,5.19,3.28,concrete,0,0,true)
    for(const arm of [-1,1])block(bridge,axis,4.59,arm*.98,.36,7.31,.38,porcelain,0,arm*.215,true)
  }
}
