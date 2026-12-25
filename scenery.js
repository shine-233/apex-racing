import {nativePanels,nativeSuites,nativeTerrace} from './native-venue.js'
import {panelCoordinates,sheetCoordinates,solidFitting} from './venue-materials.js'
import {VenueSpace,venueZones} from './venue-placement.js'
import {venueVisibility,venueCells} from './venue-visibility.js'
import {eventLaps,gridColors} from './race-format.js'
import {rainierFlumeAcross,rainierFlumeEnd,rainierFlumeGeometry,rainierFlumeSupports,rainierFlumePoint} from './monaco-rainier-slide.js'
import {gridLampCount,gridSignalColumns} from './grid-start.js'
import * as T from 'three'
import {texture} from './models.js'
import {cityFacade,facade,generator,signMap,spectators} from './materials.js'
import {garageFacade,paddock,bakeVenueShelter} from './paddock.js'
import {spaEndurance,hamiltonHotel} from './paddock-architecture.js'
import {woodland,woodlandClearance,groveWindows,parkDensity,innerLoopSite,innerLoopScreen,outerLoopSite,corkscrewOaks,crestOaks,infieldOaks,fifthOaks,sixthOaks,rahalOaks,raineyOaks,tenthOak,eleventhOaks} from './woodland.js'
import {waterfront} from './waterfront.js'
import {marinaStart,marinaEnd,flyerEnd} from './harbor-wave.js'
import {sakhirTower,foroSolSections,monzaTower} from './landmarks.js'
import {reserveMonzaBanking} from './monza-banking.js'
import {garagePlans,pitSide,pitBounds,hasCatchFence,railInset,concreteWall,glenBootClearance,glenCrown,glenPost} from './surface.js'
import {montereyCrossings as lagunaSpans} from './monterey-crossings.js'
import {reserveCircuitSites} from './circuit-sites.js'
import {weatherInputs} from './weather-volume-inputs.js'
import {completeLapRecord,formatRaceTime,raceFinishDistance,raceFinishPosition,raceFinishTime} from './lap-results.js'

const white=0xebeef1,concrete=0xb7b8b6,shadow=0x3d454a,steel=0x9ba2a3,red=0xd42b25,grey=0x68717a
let sharedMaps
function sceneryMaps(){
  if(sharedMaps)return sharedMaps
  const spectatorMaps=[45107,73805,98271].map(spectators),glazing=facade()
  for(const map of spectatorMaps)map.wrapT=T.ClampToEdgeWrapping
  const concreteMap=texture(512,256,ctx=>{
    const random=generator(1841),shade=ctx.createLinearGradient(0,0,0,256)
    for(const [stop,color] of [[0,'#a0a9b7'],[0.13,'#e4e8ef'],[0.51,'#fbfbf8'],[0.92,'#d8dbe2'],[1,'#b0b8c2']])shade.addColorStop(stop,color)
    ctx.fillStyle=shade;ctx.fillRect(0,0,512,256)
    for(let spot=0;spot<12000;spot++){
      ctx.fillStyle=spot%2?'#ffffff2c':'#41444718';ctx.fillRect(random()*512,random()*256,1,1+random()*3)
    }
  })
  const lensMap=signalFace(true),darkLens=signalFace(false)
  const lensBloom=texture(128,128,ctx=>{
    const fade=ctx.createRadialGradient(64,64,0,64,64,64)
    fade.addColorStop(0,'#ff3828ab');fade.addColorStop(0.26,'#ff1d1282');fade.addColorStop(0.49,'#ff1d1237');fade.addColorStop(1,'#ff1d1200')
    ctx.fillStyle=fade;ctx.fillRect(0,0,128,128)
  })
  sharedMaps={users:0,spectatorMaps,glazing,concreteMap,lensMap,darkLens,lensBloom}
  return sharedMaps
}
function architecturalFinish(wet,release){
  const grain=texture(512,256,ctx=>{
    const random=generator(6013)
    ctx.fillStyle='#cfcfce';ctx.fillRect(0,0,512,256)
    for(let line=0;line<512;line++){
      ctx.fillStyle=line%2?'#ffffff14':'#6e727515'
      ctx.fillRect(line,0,1,12+random()*219)
    }
    for(let dot=0;dot<16000;dot++){
      ctx.fillStyle=dot%4?'#55525122':'#fafaf94d'
      ctx.fillRect(random()*512,random()*256,.54+random()*1.31,.7+random()*1.47)
    }
    ctx.fillStyle='#676c6c';ctx.fillRect(0,0,512,1);ctx.fillRect(0,0,1.5,256)
    ctx.fillStyle='#ececdc';ctx.fillRect(0,1,512,1);ctx.fillRect(2,0,1,256)
    for(const east of [38,256,474])for(const up of [38,218]){
      ctx.fillStyle='#efefed';ctx.beginPath();ctx.arc(east,up+.72,3.41,0,Math.PI*2);ctx.fill()
      ctx.fillStyle='#767771';ctx.beginPath();ctx.arc(east,up,3.22,0,Math.PI*2);ctx.fill()
      const trace=ctx.createLinearGradient(0,up,0,up+33)
      trace.addColorStop(0,wet?'#313d4581':'#3a474a2a');trace.addColorStop(1,'#363f4500')
      ctx.fillStyle=trace;ctx.fillRect(east-2.4,up+2.3,4.42,32)
    }
  })
  grain.wrapS=grain.wrapT=T.RepeatWrapping
  release.push(grain)
  const material=new T.MeshLambertMaterial({map:grain})
  material.createNativeMaterial=nativePanels
  return panelCoordinates(material)
}
const lit=(map,alphaTest=0)=>new T.MeshLambertMaterial({map,side:T.DoubleSide,alphaTest})
function canopyMetal(wet,release){
  const map=texture(512,512,context=>{
    const random=generator(4893)
    context.fillStyle='#d1d6d9';context.fillRect(0,0,512,512)
    for(let panel=0;panel<16;panel++){
      const top=panel*32,tone=197+Math.round(random()*23)
      const folded=context.createLinearGradient(0,top,0,top+32)
      folded.addColorStop(0,'#707982');folded.addColorStop(.06,'#949ba3');folded.addColorStop(.11,'#fafaf4')
      folded.addColorStop(.16,`rgb(${tone},${tone+3},${tone+7})`)
      folded.addColorStop(.86,'#d9ded9');folded.addColorStop(.93,'#eeece9');folded.addColorStop(1,'#8b9799')
      context.fillStyle=folded;context.fillRect(0,top,512,32)
      for(let edge=0;edge<512;edge+=128){
        const seam=context.createLinearGradient(edge,0,edge+15,0)
        seam.addColorStop(0,'#14203396');seam.addColorStop(.13,'#343d4e62');seam.addColorStop(.27,'#f3f4e955');seam.addColorStop(1,'#838b9200')
        context.fillStyle=seam;context.fillRect(edge,top,15,32)
        for(const shift of [5,27]){
          context.fillStyle='#26304661';context.beginPath();context.ellipse(edge+5,top+shift+.4,2.31,1.68,0,0,Math.PI*2);context.fill()
          context.fillStyle='#53616c';context.beginPath();context.arc(edge+4,top+shift,1.08,0,Math.PI*2);context.fill()
          context.fillStyle='#fff';context.fillRect(edge+3.55,top+shift-.98,1.2,.75)
        }
        for(let streak=0;streak<8;streak++){
          context.fillStyle=wet?'#334c6124':'#80705913'
          context.fillRect(edge+random()*67,top+random()*29,12+random()*46,.41+random()*1.63)
        }
      }
    }
  })
  release.push(map)
  const metal=new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.009,metalness:.24,roughness:wet?.29:.61,envMapIntensity:wet?.74:.49})
  metal.userData.roof=true
  return sheetCoordinates(metal)
}
function spectatorRows(track,quality){
  const followField=quality>.8,relief=track.id==='IT'&&followField
  const movement={}
  let audience
  function rowGeometry(segments,tiers=1){
    const geometry=new T.PlaneGeometry(1,1,segments,tiers)
    geometry.setAttribute('rowSpan',new T.Float32BufferAttribute(new Float32Array(geometry.attributes.position.count).fill(1),1))
    return geometry
  }
  const terrace=relief?rowGeometry(40,2):rowGeometry(quality>.8?20:5),distant=rowGeometry(2)
  const supporters={value:new T.Color(({IT:0xda3328,NL:0xff8f1f,BR:0xedde48,ES:0xf0ae37,AR:0x83b8df,AU:0xf7bb49,MX:0x68ae83,JP:0xe69d93,CN:0xc86353})[track.id.replace(/\d+$/,'')]??0xb9c6d5)}
  function prepare(map,rain=false){
    const surface=lit(map,.39)
    surface.createNativeMaterial=params=>nativeTerrace(params,audience,supporters.value,rain,relief)
    if(followField)surface.defines={...surface.defines,FOLLOW_FIELD:1}
    if(relief)surface.defines.MONZA_ROWS=1
    if(rain)surface.defines={...surface.defines,RAIN_CROWD:1}
    surface.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{supporters},movement)
      shader.vertexShader=`attribute float rowSpan; uniform float crowdTime; uniform vec4 raceCar; uniform vec3 supporters; varying vec3 rowColor;
        #ifdef FOLLOW_FIELD
          uniform vec4 raceField[5];
          uniform int raceEntries;
        #endif
        #ifdef MONZA_ROWS
          varying float terraceSeed;
        #endif
        `+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        rowColor=vec3(1.0);
        #ifdef MONZA_ROWS
          terraceSeed=0.0;
        #endif
        #ifdef USE_INSTANCING
          vec3 origin=instanceMatrix[3].xyz;
          float rowHash=fract(dot(origin,vec3(0.5517,0.727,0.1742)));
          float group=floor(fract(rowHash*7.391)*20.0);
          float seats=max(1.0,floor(length(instanceMatrix[0].xyz)*rowSpan*1.75+0.5));
          vMapUv.x=(group+uv.x*seats)*0.05;
          float seat=uv.x*20.0;
          float pulse=fract(sin(rowHash*147.37+seat*94.61)*378.13);
          vec2 pos=origin.xz+instanceMatrix[0].xz*position.x;
          vec2 delta=pos-raceCar.xy;
          float distanceToCar=length(delta);
          vec2 velocity=raceCar.zw;
          float reaction=0.095+0.29*pulse+0.18*rowHash;
          vec2 lagged=delta+velocity*reaction;
          float speed=length(velocity);
          float approach=1.0-smoothstep(16.0,98.0,length(lagged));
          float rise=1.0-smoothstep(2.0,24.0,abs(dot(lagged,velocity)/max(5.0,speed)));
          rise*=smoothstep(4.0,31.0,speed)*approach;
          float detailWeight=1.0-smoothstep(70.0,94.0,distanceToCar);
          #ifdef FOLLOW_FIELD
          if(raceEntries>0 && rowHash>0.3 && distanceToCar<128.0){
            int rivalIndex=min(raceEntries-1,int(fract(rowHash*17.31)*float(raceEntries)));
            vec4 rival=raceField[rivalIndex];
            vec2 gap=pos-rival.xy+rival.zw*reaction;
            float pace=length(rival.zw);
            float interest=(1.0-smoothstep(85.0,128.0,distanceToCar))*smoothstep(4.0,31.0,pace);
            interest*=1.0-smoothstep(16.0,79.0,length(gap));
            float response=1.0-smoothstep(2.0,24.0,abs(dot(gap,rival.zw)/max(5.0,pace)));
            rise=max(rise,response*interest);
            approach=max(approach,interest);
          }
          #endif
          float closeWeight=1.0-smoothstep(42.0,60.0,distanceToCar);
          #ifdef MONZA_ROWS
            terraceSeed=rowHash;
            float column=uv.x*seats;
            float stagger=sin(1.83*column+rowHash*53.7);
            float crown=0.5-0.5*cos(6.2831853*column);
            float shoulder=1.0-abs(uv.y*2.0-1.0);
            float movement=sin(crowdTime*1.77+column*2.34+rowHash*17.7);
            float chest=0.097*crown+0.046*stagger+0.042*shoulder;
            transformed.z+=closeWeight*(chest+uv.y*(0.031*movement+rise*0.065));
            transformed.y+=closeWeight*uv.y*(0.032*stagger+0.017*movement);
            rowColor*=1.0-closeWeight*(0.16*(1.0-crown)+0.21*(1.0-uv.y));
          #else
            float stagger=pulse-0.5;
            float posture=closeWeight*uv.y;
            transformed.z+=posture*(0.08+0.19*stagger+0.056*rise);
            transformed.y+=posture*0.085*stagger;
            rowColor*=mix(0.76,1.04,uv.y)*(1.0+0.18*stagger);
          #endif
          float cheer=sin(crowdTime*(3.2+pulse*2.3)+seat*2.84+rowHash*6.28);
          transformed.y+=uv.y*((detailWeight*0.018+approach*0.059)*cheer+rise*(0.036+0.056*pulse));
          transformed.z+=uv.y*approach*(0.063*sin(seat*1.326+crowdTime*2.6)+rise*0.041);
          #ifdef RAIN_CROWD
            float sway=sin(crowdTime*1.8+rowHash*17.7+uv.x*4.2);
            vec2 shelter=vec2(0.018*sway+rise*0.068,0.035*sway+rise*0.063);
            transformed.yz=mix(transformed.yz,position.yz+shelter*approach,0.77*uv.y*uv.y);
          #endif
          float tint=mix(0.52,smoothstep(0.25,0.72,pulse),detailWeight);
          rowColor*=mix(vec3(1.0),supporters,step(0.61,rowHash)*tint*0.47);
        #endif`)
      shader.fragmentShader=`varying vec3 rowColor;
        #ifdef MONZA_ROWS
          varying float terraceSeed;
        #endif
        `+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
        #ifdef MONZA_ROWS
          float ticket=floor(vMapUv.x*20.0)+183.0*terraceSeed;
          float palette=fract(ticket*(ticket*0.0413+0.715));
          vec3 jersey=mix(vec3(0.61,0.79,1.18),vec3(1.24,0.58,0.39),smoothstep(0.19,0.67,palette));
          float shirt=smoothstep(0.23,0.33,vMapUv.y)*(1.0-smoothstep(0.54,0.59,vMapUv.y));
          float printFade=1.0-smoothstep(0.42,0.61,min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b)));
          diffuseColor.rgb*=mix(vec3(1.0),jersey,shirt*printFade);
        #endif
        diffuseColor.rgb*=rowColor;`)
    }
    return surface
  }
  function bind(fans){
    audience=followField?fans:{clock:fans.clock,target:fans.target,field:fans.field,entries:{value:0}}
    movement.crowdTime=fans.clock
    movement.raceCar=fans.target
    if(followField)Object.assign(movement,{raceField:fans.field,raceEntries:fans.entries})
  }
  return {terrace,distant,prepare,bind,range:relief?72:106}
}
function rainyStand(map,seed){
  const rain=texture(2048,256,ctx=>{
    const random=generator(37291+seed*1731)
    const palette=['#6d8391','#9d3734','#243850','#dcb444','#34514f','#bbbdc0']
    ctx.drawImage(map.image,0,22,2048,234)
    ctx.globalCompositeOperation='source-atop'
    for(let seat=0;seat<20;seat++){
      ctx.fillStyle=palette[Math.floor(random()*palette.length)]+'91'
      ctx.fillRect(102*seat,103,102,153)
    }
    ctx.globalCompositeOperation='source-over'
    for(let umbrella=0;umbrella<4;umbrella++){
      const east=202+umbrella*494+random()*73,up=5+random()*27
      ctx.fillStyle='#333d45';ctx.fillRect(east-2,up,4,115)
      const cloth=palette[Math.floor(random()*palette.length)]
      ctx.fillStyle='#212632';ctx.beginPath();ctx.ellipse(east,up+44,81,7,0,0,Math.PI*2);ctx.fill()
      ctx.fillStyle=cloth
      ctx.beginPath();ctx.moveTo(east-82,up+45)
      ctx.bezierCurveTo(east-71,up-9,east+71,up-9,east+82,up+45)
      for(let section=0;section<4;section++)ctx.quadraticCurveTo(east+61.5-section*41,up+34,east+41-section*41,up+45)
      ctx.fill()
      ctx.save();ctx.clip()
      const dome=ctx.createRadialGradient(east-18,up+1,4,east,up+12,79)
      dome.addColorStop(0,'#eaf4ff80');dome.addColorStop(.53,'#c3ddf113');dome.addColorStop(1,'#121d38a3')
      ctx.fillStyle=dome;ctx.fillRect(east-82,up,164,46)
      for(const rib of [-1,0,1]){
        ctx.beginPath();ctx.moveTo(east,up+4);ctx.quadraticCurveTo(east+rib*31,up+10,east+rib*41,up+45)
        ctx.lineWidth=4;ctx.strokeStyle='#101a2a48';ctx.stroke()
        ctx.lineWidth=1.2;ctx.strokeStyle='#dce6ebaa';ctx.stroke()
      }
      const hem=ctx.createLinearGradient(0,up+28,0,up+45)
      hem.addColorStop(0,'#07152900');hem.addColorStop(1,'#07152974')
      ctx.fillStyle=hem;ctx.fillRect(east-82,up+28,164,17);ctx.restore()
      ctx.fillStyle='#172234';ctx.fillRect(east-2,up,4,6)
    }
  })
  rain.wrapS=T.RepeatWrapping
  return rain
}
function signalFace(lit){
  return texture(256,256,ctx=>{
    const plate=ctx.createRadialGradient(130,152,12,128,128,128)
    plate.addColorStop(0,lit?'#e04026':'#221618')
    plate.addColorStop(.84,lit?'#b51a0e':'#1a1316')
    plate.addColorStop(1,'#120e11')
    ctx.fillStyle=plate;ctx.fillRect(0,0,256,256)
    const cup=ctx.createRadialGradient(-2,-2,1,0,0,7.7)
    for(const [radius,on,off] of [[0,'#fff9dc','#7c4840'],[.43,'#ffe8ba','#391c1a'],[.65,'#ff9167','#191014'],[.83,'#ffbc90','#492c30'],[1,'#9a170e','#171113']])cup.addColorStop(radius,lit?on:off)
    for(let row=-7;row<=7;row++)for(let col=-6;col<=6;col++){
      const east=18*col+9*Math.abs(row%2),up=row*15.59
      if(east**2+up**2>112**2)continue
      ctx.save();ctx.translate(128+east,128+up)
      ctx.fillStyle=cup;ctx.beginPath();ctx.arc(0,0,7.7,0,Math.PI*2);ctx.fill()
      ctx.fillStyle=lit?'#fff9eab4':'#e7f4fa47';ctx.beginPath();ctx.ellipse(-2,-3.5,2.3,1.1,-.46,0,Math.PI*2);ctx.fill()
      ctx.restore()
    }
    for(const [radius,tint] of [[122,'#665454'],[124,'#171314'],[126,'#332728']]){
      ctx.strokeStyle=tint;ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(128,128,radius,0,Math.PI*2);ctx.stroke()
    }
  })
}
function signalVisor(){
  const profile=[[.26,-.137],[.26,.124],[.264,.129],[.264,.135],[.259,.138],[.255,.134],[.255,-.137]]
  const shell=new T.LatheGeometry(profile.map(pair=>new T.Vector2(...pair)),24,Math.PI/2,Math.PI)
  const vertices=shell.attributes.position
  for(let index=0;index<vertices.count;index++){
    const offset=vertices.getY(index)
    if(offset>0)vertices.setY(index,offset-.107*(vertices.getX(index)/.264)**4)
  }
  shell.computeVertexNormals()
  return shell
}
function signalBezel(segments){
  const profile=[[.263,-.006],[.263,.002],[.257,.008],[.247,.008],[.245,.005],[.242,.005],[.24,.008],[.23,.008],[.224,.002],[.224,-.002]]
  return new T.LatheGeometry(profile.map(pair=>new T.Vector2(...pair)),segments).rotateX(Math.PI/2)
}
function gantryFace(track,release,fallback){
  const names={
    IT:['AUTODROMO NAZIONALE','MONZA','#f1efe6','#193527','#c02828'],
    IT2:['AUTODROMO INTERNAZIONALE','IMOLA','#f1efe6','#981d24','#16814f'],
    IT3:['TOSCANA','MUGELLO','#e1d6c1','#ba2923','#41444a'],
    JP:['鈴鹿サーキット','SUZUKA CIRCUIT','#f7f6ee','#1b395a','#ca2033'],
    CN:['上海国际赛车场   •   嘉定','SHANGHAI INTERNATIONAL CIRCUIT','#a52329','#f6f2ea','#edbd4f'],
    BE:['CIRCUIT DE','SPA-FRANCORCHAMPS','#1e252c','#f3f2e9','#f0ce3c'],
    AT:['SPIELBERG   •   STEIERMARK','RED BULL RING','#1f385a','#faf8ef','#d93238'],
    MC:['PRINCIPAUTÉ DE MONACO','CIRCUIT DE MONACO','#b82539','#fbf7ee','#e3c382'],
    DE:['EIFEL   •   GRAND PRIX','NÜRBURGRING','#302f31','#faf7f1','#cb2935'],
    DE2:['NÜRBURGRING   •   EIFEL','NORDSCHLEIFE','#182e24','#f3f0df','#e3b244'],
    DE3:['BADEN-WÜRTTEMBERG','HOCKENHEIMRING','#f3f1e9','#20467d','#d5a544'],
    FR:['LE MANS   •   SARTHE','CIRCUIT DES 24 HEURES','#133363','#f4f7ee','#db3d44'],
    BR:['AUTÓDROMO JOSÉ CARLOS PACE','INTERLAGOS','#144179','#eff3ef','#f0d74a'],
    AU:['MELBOURNE   •   AUSTRALIA','ALBERT PARK','#0f4a44','#f8f3e5','#ffcb32'],
    US:['AUSTIN   •   TEXAS','CIRCUIT OF THE AMERICAS','#eceae5','#1c3751','#bd243a'],
    MY:['MALAYSIA','SEPANG INTERNATIONAL CIRCUIT','#192e54','#f3f4e9','#dba930'],
    NL:['NOORD-HOLLAND','CIRCUIT ZANDVOORT','#e96515','#fff7e8','#2b4663'],
    CA:['MONTRÉAL   •   QUÉBEC','CIRCUIT GILLES-VILLENEUVE','#f4f2ee','#b52b3e','#224273'],
    HU:['MOGYORÓD   •   MAGYARORSZÁG','HUNGARORING','#212e37','#f4f1eb','#bf2f31'],
    SG:['SINGAPORE','MARINA BAY STREET CIRCUIT','#17293e','#edf2f2','#d93659'],
    RU:['ОЛИМПИЙСКИЙ ПАРК','СОЧИ АВТОДРОМ','#21568d','#f6f4eb','#e83b41'],
    MX:['CIUDAD DE MÉXICO','AUTÓDROMO HERMANOS RODRÍGUEZ','#f5f2eb','#133d2a','#bf2b3c'],
    AE:['ABU DHABI','YAS MARINA CIRCUIT','#087b88','#eef2e8','#68d4bd'],
    SA:['JEDDAH   •   SAUDI ARABIA','JEDDAH CORNICHE CIRCUIT','#135749','#faf5e9','#dcbd71'],
    ES2:['COMUNIDAD DE MADRID','MADRID','#b5243d','#fff7e6','#f2c05a'],
    AZ:['AZƏRBAYCAN','BAKI ŞƏHƏR HALQASI','#215576','#faf5e6','#da3349'],
    US3:['NEVADA   •   THE STRIP','LAS VEGAS','#1e253a','#f6ece0','#f44f83'],
    GB:['BRITISH MOTOR RACING','SILVERSTONE','#242d3a','#f0f4f5','#ce1921'],
    US4:['INDIANA','INDIANAPOLIS MOTOR SPEEDWAY','#f1eee2','#152d48','#c32432'],
    US6:['INDIANA','INDIANAPOLIS MOTOR SPEEDWAY','#f1eee2','#152d48','#c32432'],
    US8:['VIRGINIA   •   THE PAPERCLIP','MARTINSVILLE SPEEDWAY','#f2eee3','#194879','#c9252f'],
    US7:['DAYTONA BEACH   •   FLORIDA','DAYTONA INTERNATIONAL SPEEDWAY','#143c67','#f9f7f1','#e13733'],
    US5:['FINGER LAKES  •  NEW YORK','WATKINS GLEN','#215d8a','#f4f3ef','#e3b140'],
    US9:['MONTEREY  •  CALIFORNIA','LAGUNA SECA','#f5f4ee','#18222a','#be2530'],
    FR2:['LE CASTELLET','CIRCUIT PAUL RICARD','#19396e','#f7f5ef','#d33142'],
    FR3:['CIRCUIT DE NEVERS','MAGNY-COURS','#213653','#f4f3ef','#c41e32'],
    BH:['SAKHIR','BAHRAIN INTERNATIONAL CIRCUIT','#f2efe8','#1e2937','#bb182c'],
    QA:['QATAR','LUSAIL INTERNATIONAL CIRCUIT','#712047','#f4f0e9','#dfa65e'],
    AR:['AUTÓDROMO OSCAR Y JUAN GÁLVEZ','BUENOS AIRES','#5e9cc7','#ffffff','#e7be42'],
    BR2:['AUTÓDROMO INTERNACIONAL NELSON PIQUET','JACAREPAGUÁ','#174a35','#f8f4e8','#e7c239'],
    US2:['MIAMI GARDENS   •   FLORIDA','MIAMI INTERNATIONAL AUTODROME','#066776','#faf6f2','#f14e91'],
    PT:['AUTÓDROMO INTERNACIONAL','ALGARVE','#eff4f2','#173865','#db6d28'],
    PT2:['AUTÓDROMO FERNANDA PIRES DA SILVA','ESTORIL','#1a375f','#faf8ee','#db3632'],
    ES:['CIRCUIT DE','BARCELONA-CATALUNYA','#e9e7de','#171d24','#a72821'],
    TR:['TÜRKİYE','ISTANBUL PARK','#b72331','#f6efe6','#30394b'],
    ZA:['GRAND PRIX CIRCUIT','KYALAMI','#242f3d','#f4f0e7','#e5392d']
  }
  if(!names[track.id])return fallback
  const [subline,title,base,ink,accent]=names[track.id]
  const image=texture(3072,256,context=>{
    const random=generator(3457+track.index)
    context.fillStyle=base;context.fillRect(0,0,3072,256)
    context.textAlign='center';context.textBaseline='middle'
    context.fillStyle=ink
    context.font='bold 49px "Yu Gothic", Arial, sans-serif'
    context.fillText(subline,1536,44,1140)
    context.font='italic 900 171px Arial, sans-serif'
    context.fillText(title,1536,157,2232)
    for(const end of [-1,1]){
      context.save();context.translate(end<0?0:3072,0);context.scale(-end,1)
      if(track.id==='JP'){
        context.fillStyle=accent;context.beginPath();context.arc(218,127,87,0,Math.PI*2);context.fill()
        context.fillStyle=ink
        for(let tile=0;tile<6;tile++)context.fillRect(0,5+42*tile,28,41)
      }else if(track.id==='CN'){
        context.fillStyle=accent
        for(let layer=0;layer<6;layer++){
          const offset=layer*35+40
          context.beginPath();context.moveTo(47,offset+16);context.bezierCurveTo(157,offset-14,241,offset+7,341,offset-29)
          context.lineTo(319,offset-4);context.bezierCurveTo(219,offset+27,166,offset+5,47,offset+31);context.fill()
        }
      }else if(['AE','QA','BH','SA'].includes(track.id)){
        context.lineWidth=8;context.strokeStyle=accent
        for(let column=0;column<4;column++)for(let row=0;row<3;row++){
          context.save();context.translate(33+column*86,42+row*86)
          for(let step=0;step<2;step++){
            context.strokeRect(-29,-29,58,58);context.rotate(Math.PI/4)
          }
          context.restore()
        }
      }else if(track.id==='GB'){
        context.transform(1,0,-.77,1,192,0)
        for(let band=0;band<3;band++){
          context.fillStyle=[accent,ink,'#365688'][band]
          context.fillRect(-6+band*74,0,64,256)
        }
      }else if(track.id.startsWith('IT')){
        for(let band=0;band<3;band++){
          context.fillStyle=['#087747','#faf9f2','#b11c28'][end<0?band:2-band]
          context.fillRect(0,12+band*78,322,78)
        }
      }else{
        context.fillStyle=accent;context.fillRect(0,0,51,256)
        for(let col=0;col<6;col++)for(let row=0;row<5;row++){
          context.fillStyle=(col+row)%2?ink:base
          context.fillRect(73+col*48,8+row*48,48,48)
        }
      }
      context.restore()
    }
    const gloss=context.createLinearGradient(0,0,0,256)
    for(const [offset,color] of [[0,'#0715297f'],[.08,'#fffff025'],[.55,'#f3f4fd04'],[1,'#19232d4d']])gloss.addColorStop(offset,color)
    context.fillStyle=gloss;context.fillRect(0,0,3072,256)
    for(let anchor=0;anchor<=32;anchor++){
      const across=anchor*96
      for(const row of [7,248]){
        context.fillStyle='#282827b5';context.fillRect(across-3,row,6,5)
        context.fillStyle='#ebf3f9cb';context.fillRect(across-2,row,4,2)
      }
      if(anchor%4===0){
        context.fillStyle='#0b0e1857';context.fillRect(across,0,2,256)
        context.fillStyle='#ffffff26';context.fillRect(across+2,0,1,256)
      }
    }
    for(let speck=0;speck<7900;speck++){
      context.fillStyle=speck%2?'#fff2':'#0001'
      context.fillRect(random()*3072,random()*256,1+random(),1+random())
    }
  })
  release.push(image)
  return lit(image)
}
function lapChronograph(scene,point,wall,block,release,monza=false,detail=false){
  const face=texture(512,512,ctx=>{
    ctx.translate(256,256)
    const steel=ctx.createLinearGradient(-192,-192,192,192)
    for(const [stop,tone] of [[0,'#424d55'],[.24,'#eaf1ed'],[.51,'#6f7980'],[.78,'#d1d4d0'],[1,'#525a5c']])steel.addColorStop(stop,tone)
    function dial(radius,paint){ctx.beginPath();ctx.arc(0,0,radius,0,Math.PI*2);ctx.fillStyle=paint;ctx.fill()}
    dial(256,steel);dial(238,'#19212a');dial(225,'#f0eddc')
    ctx.textAlign='center';ctx.textBaseline='middle'
    for(let tick=0;tick<60;tick++){
      const angle=tick*Math.PI/30
      ctx.save();ctx.rotate(angle)
      ctx.fillStyle=tick===0?'#b32923':'#222b32'
      if(tick%5===0)ctx.fillRect(-4,-219,8,33)
      else ctx.fillRect(-2,-219,4,16)
      ctx.translate(0,-158);ctx.rotate(-angle)
      ctx.font='bold 39px Arial'
      if(tick%5===0)ctx.fillText(String(tick||60),0,0)
      ctx.restore()
    }
    ctx.font='bold 23px Arial';ctx.fillText('LAP TIME',0,65)
    ctx.fillStyle='#ad251b';ctx.fillRect(-57,84,114,4)
  })
  release.push(face)
  const edge=wall-1.61,level=6.02
  const clock=new T.Group()
  clock.position.set(point.x+point.rx*edge,point.y+level-edge*point.bank,point.z+point.rz*edge)
  clock.rotation.y=-point.yaw
  clock.translateZ(.37)
  const plate=new T.Mesh(new T.CircleGeometry(.76,64),new T.MeshBasicMaterial({map:face}))
  clock.add(plate)
  const shell=new T.Mesh(new T.CylinderGeometry(.771,.771,.386,48),new T.MeshStandardMaterial({color:0x69727b,roughness:.32,metalness:.59}))
  shell.rotation.x=Math.PI*.5;shell.position.z=-.201
  clock.add(shell)
  for(const sign of [-1,1])block(point,edge+sign*.337,6.64,-.12,.106,.54,.153,grey)
  if(monza)clock.name='monza-lap-clock'
  if(monza&&detail){
    const bezel=new T.Mesh(new T.TorusGeometry(.742,.041,8,72),shell.material)
    bezel.position.z=.006
    clock.add(bezel)
    const rim=new T.Mesh(new T.TorusGeometry(.717,.014,6,72),new T.MeshStandardMaterial({color:0x242927,roughness:.61}))
    rim.position.z=.039
    clock.add(rim)
    for(const side of [-1,1]){
      const pillar=edge+side*.337
      block(point,pillar,6.751,-.123,.227,.131,.302,steel)
      block(point,pillar,6.661,-.123,.156,.068,.207,0x292f33)
      block(point,pillar,6.754,-.284,.112,.068,.038,white)
    }
    block(point,edge,6.785,-.123,1.031,.059,.324,0x363d46)
    const bolts=new T.InstancedMesh(new T.CylinderGeometry(.019,.023,.039,6),shell.material,12)
    const mounting=new T.Matrix4().makeRotationX(Math.PI/2)
    for(let slot=0;slot<bolts.count;slot++){
      const angle=(slot+.5)*Math.PI/6
      mounting.setPosition(.748*Math.cos(angle),.748*Math.sin(angle),.051)
      bolts.setMatrixAt(slot,mounting)
    }
    clock.add(bolts)
  }
  const hand=(width,length,back,depth,paint)=>{
    const geometry=new T.BoxGeometry(width,length+back,.022)
    geometry.translate(0,(length-back)*.5,0)
    const needle=new T.Mesh(geometry,new T.MeshBasicMaterial({color:paint}))
    needle.position.z=depth;clock.add(needle)
    return needle
  }
  const second=hand(.021,.613,.12,.061,0xcf2319),minute=hand(.045,.39,.067,.023,0x14232f)
  const hub=new T.Mesh(new T.CircleGeometry(.045,16),minute.material)
  hub.position.z=.082;clock.add(hub);scene.add(clock)
  return sim=>{
    clock.visible=(sim.x-point.x)**2+(sim.z-point.z)**2<360**2
    if(!clock.visible)return
    second.rotation.z=-Math.PI*sim.time/30
    minute.rotation.z=second.rotation.z/60
  }
}
function lampPanel(map,columns,rows){
  const panel=new T.MeshBasicMaterial({map,toneMapped:false})
  panel.onBeforeCompile=shader=>{
    shader.uniforms.lampCount={value:new T.Vector2(columns,rows)}
    shader.fragmentShader='uniform vec2 lampCount;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      vec2 raster=vMapUv*lampCount;
      vec2 footprint=fwidth(raster);
      float scale=max(footprint.x,footprint.y);
      float closeUp=1.0-smoothstep(0.26,0.84,scale);
      vec2 led=fract(raster)-0.5;
      float radius=dot(led,led);
      float glow=1.0-smoothstep(0.064,0.218,radius);
      float lens=1.0-smoothstep(0.022,0.049,dot(led-vec2(0.03,0.095),led-vec2(0.03,0.095)));
      diffuseColor.rgb*=mix(1.0,0.21+1.62*glow+0.26*lens,closeUp);`)
  }
  return panel
}
function timingPanels(point,block,piece,release){
  const map=texture(1024,128,()=>{})
  const ctx=map.image.getContext('2d'),led=lampPanel(map,384,48)
  led.name='start-timing-panels'
  release.push(map)
  for(const side of [-1,1]){
    const panel=new T.PlaneGeometry(),uv=panel.attributes.uv
    for(let vertex=0;vertex<uv.count;vertex++)uv.setX(vertex,uv.getX(vertex)*0.5+(side===1?0.5:0))
    block(point,side*6.32,6.07,-0.13,5.44,1.42,0.54,0x16202c,0,0,true)
    block(point,side*6.32,6.76,-0.42,5.61,0.073,0.43,0x3d4957)
    for(const end of [-1,1]){
      const column=side*6.32+end*2.659
      block(point,column,6.07,-.433,.092,1.39,.077,0x4c5662)
      block(point,column,6.06,.189,.094,1.28,.106,grey)
      block(point,side*6.32,6.07+end*.656,-.438,5.25,.051,.076,0x374450)
      for(const level of [5.56,6.07,6.58])block(point,column,level,-.477,.037,.036,.029,steel)
    }
    for(let card=0;card<6;card++){
      const east=side*6.32+(card-2.5)*.842
      block(point,east,6.08,.191,.756,1.073,.099,0x323941)
      for(let vent=0;vent<4;vent++)block(point,east,6.31+vent*.079,.247,.541,.027,.018,0x10171d)
    }
    piece(panel,led,point,side*6.32,6.07,-0.409,5.17,1.24,1,0xffffff)
  }
  let lastTick,lastLap,lastMode,lastLabel,lastValid,lastPrecision
  const digits=value=>String(value).padStart(2,'0')
  return sim=>{
    if((sim.x-point.x)**2+(sim.z-point.z)**2>290**2)return
    const final=sim.finished&&sim.settings.race
    const showLast=!final&&completeLapRecord(sim)&&sim.time<9
    const time=final?raceFinishTime(sim,-1):showLast?sim.last:sim.time
    const rank=final?raceFinishPosition(sim)??'--':sim.lap
    const valid=final||(showLast?sim.lastValid:sim.valid)
    const mode=final?'FINISH':sim.settings.race?'RACE':'TIME TRIAL'
    const label=final?'TOTAL':!valid?'VOID':showLast?'LAST':'TIME'
    const precise=final||showLast,tick=precise?time:Math.floor(time*10)
    if(tick===lastTick&&rank===lastLap&&mode===lastMode&&label===lastLabel&&valid===lastValid&&precise===lastPrecision)return
    lastTick=tick;lastLap=rank;lastMode=mode;lastLabel=label;lastValid=valid;lastPrecision=precise
    const lap=digits(rank)
    const value=precise?formatRaceTime(time).padStart(9,'0'):digits(Math.floor(tick/600))+':'+digits(Math.floor(tick/10)%60)+'.'+tick%10
    ctx.fillStyle='#0c121a';ctx.fillRect(0,0,1024,128)
    ctx.textBaseline='middle';ctx.fillStyle='#c9d5df';ctx.font='bold 35px Arial'
    ctx.fillText(mode,26,42,214);ctx.fillText(final?'POSITION':'LAP',26,91,214)
    ctx.fillText(label,535,65,99)
    ctx.font='bold 97px Consolas,monospace';ctx.fillStyle='#ffbf42';ctx.fillText(lap,300,70,178)
    ctx.font='bold 84px Consolas,monospace';ctx.fillStyle=valid?'#ffbf42':'#ff5636';ctx.fillText(value,649,67,355)
    map.needsUpdate=true
  }
}
function sectionTiming(track){
  const gates=track.sectors?.slice(1,-1)??[track.length/3,track.length*2/3]
  const fastest=[]
  let lap=1,progress=0,elapsed=0,splits=[0],results=[]
  return sim=>{
    if(sim.lap<lap||sim.lap===lap&&sim.time<elapsed){
      lap=sim.lap;progress=0;elapsed=0;splits=[0];results=[];fastest.length=0
    }
    if(sim.lap!==lap){
      splits.push(sim.last)
      results=gates.concat(track.length).map((_,index)=>{
        const time=splits[index+1]-splits[index]
        const complete=splits.length===gates.length+2&&time>0
        const best=complete&&sim.lastValid&&time<(fastest[index]??Infinity)
        if(best)fastest[index]=time
        return {time:complete?time:null,shade:!complete||!sim.lastValid?'#ff644b':best?'#cba0ff':'#ffbf42'}
      })
      lap=sim.lap;progress=0;elapsed=0;splits=[0]
    }
    const distance=sim.progress-(lap-1)*track.length
    while(splits.length<=gates.length&&distance>=gates[splits.length-1]&&distance>progress){
      const fraction=(gates[splits.length-1]-progress)/(distance-progress)
      splits.push(T.MathUtils.lerp(elapsed,sim.time,fraction))
    }
    progress=distance;elapsed=sim.time
    return results
  }
}
function pitBoard(point,side,wall,block,piece,box,structure,quad,release,monza=false){
  const map=texture(384,448,()=>{}),context=map.image.getContext('2d')
  release.push(map)
  const display=lit(map),yaw=-side*.34,edge=side*(wall-1.12),lift=1.04
  if(monza)display.name='monza-pit-board'
  const panel=(across,up,forward,width,height,depth,color,geometry=box,material=structure)=>{
    const east=edge+across*Math.cos(yaw)-forward*Math.sin(yaw)
    const along=across*Math.sin(yaw)+forward*Math.cos(yaw)
    piece(geometry,material,point,east,up+lift,along,width,height,depth,color,yaw)
  }
  const black=0x141a1f
  const bolt=new T.CylinderGeometry(.5,.5,1,6).rotateX(Math.PI/2)
  panel(0,2.125,0,1.44,1.68,.06,black)
  panel(0,2.125,-.038,1.39,1.63,1,0xffffff,quad,display)
  for(const end of [-1,1]){
    panel(end*.726,2.125,0,.059,1.75,.082,steel)
    panel(0,2.125+end*.847,0,1.49,.064,.079,steel)
    for(const up of [1.4,1.88,2.39,2.86]){
      panel(end*.723,up,-.044,.049,.049,.008,shadow,bolt)
      panel(end*.723,up,-.055,.031,.031,.019,0xc0c6c7,bolt)
    }
    panel(side*1.012,2.125+end*.59,.072,.83,.058,.071,grey)
    if(monza){
      panel(side*1.289,2.125+end*.59,.072,.112,.173,.148,steel)
      panel(side*1.289,2.125+end*.59,-.036,.063,.063,.127,shadow,bolt)
      panel(end*.644,2.125,.054,.076,1.63,.071,grey)
      for(const rise of [-.61,.61])panel(end*.644,2.125+rise,.102,.121,.091,.053,steel)
    }
  }
  for(const up of [1.842,2.41])panel(0,up,-.047,1.41,.026,.031,grey)
  const anchor=side*(wall+.135)
  block(point,anchor,1.51+lift/2,-.37,.107,3.19+lift,.091,grey)
  for(const up of [1.53,2.72]){
    block(point,anchor,up+lift,-.37,.25,.129,.22,steel)
    for(const offset of [-.087,.087])piece(bolt,structure,point,anchor+offset,up+lift,-.49,.045,.045,.028,shadow)
  }
  const raceGap=sim=>{
    if(sim.finished)return 'FIN'
    if(!monza||!sim.started||!sim.rivals?.length)return 'RACE'
    let ahead=Infinity,behind=Infinity
    for(const rival of sim.rivals){
      if(rival.finished){
        ahead=Math.min(ahead,Math.max(0,sim.path.track.length*eventLaps(sim)-sim.progress))
        continue
      }
      const gap=rival.distance-sim.progress
      if(!Number.isFinite(gap))return 'RACE'
      if(gap>0)ahead=Math.min(ahead,gap)
      else behind=Math.min(behind,-gap)
    }
    const leading=ahead===Infinity,distance=Math.round(leading?behind:ahead)
    if(!Number.isFinite(distance))return 'RACE'
    if(!distance)return '0M'
    return (leading?'+':'-')+distance+'M'
  }
  let sample=-1,sampleLap=0,samplePosition,previousLap,previousPosition,previousGap
  return sim=>{
    if((sim.x-point.x)**2+(sim.z-point.z)**2>220**2)return
    const position=sim.settings.race?raceFinishPosition(sim):null
    if(monza&&sim.settings.race){
      const frame=sim.finished?Infinity:sim.started?Math.floor(sim.clock*4):-2
      if(frame===sample&&sampleLap===sim.lap&&samplePosition===position)return
      sample=frame;sampleLap=sim.lap;samplePosition=position
    }else sample=-1
    let gap
    if(sim.settings.race)gap=raceGap(sim)
    else gap=sim.last>0?sim.lastValid?Math.floor(sim.last*10):'VOID':'OUT'
    const place=sim.settings.race?position??'–':'TIME'
    if(sim.lap===previousLap&&place===previousPosition&&gap===previousGap)return
    previousLap=sim.lap;previousPosition=place;previousGap=gap
    const lap='L'+String(sim.lap).padStart(2,'0')
    const last=typeof gap==='number'?Math.floor(gap/600)+':'+(gap%600/10).toFixed(1).padStart(4,'0'):gap
    const lines=[sim.settings.race?'P'+place:'TIME',lap,last]
    context.fillStyle='#0f1315';context.fillRect(0,0,384,448)
    context.textAlign='center';context.textBaseline='middle'
    const wear=generator(3614)
    for(const [row,text] of lines.entries()){
      const height=72+row*153,slot=350/text.length
      const plate=context.createLinearGradient(0,height-61,0,height+61)
      plate.addColorStop(0,'#1c2021');plate.addColorStop(.14,'#373d3e')
      plate.addColorStop(.59,'#262c2d');plate.addColorStop(1,'#181c1d')
      for(let letter=0;letter<text.length;letter++){
        const left=17+letter*slot
        context.fillStyle=plate;context.fillRect(left+2,height-61,slot-4,122)
        context.fillStyle='#646e6a';context.fillRect(left+2,height-61,slot-4,1.6)
        context.fillStyle='#ffffff25';context.fillRect(left+2,height-60,1.5,118)
        context.fillStyle=row===1?'#f0f2e9':text==='VOID'?'#f54e29':text[0]==='+'?'#8bf28e':'#f7fa30'
        context.font='900 139px Arial, sans-serif';context.fillText(text[letter],left+slot/2,height+6,slot-10)
        context.fillStyle='#9ea6a4';context.fillRect(left+slot/2-6,height-64,12,8)
        context.fillStyle='#313535';context.fillRect(left+slot/2-3,height-63,6,4)
        for(let scratch=0;scratch<20;scratch++){
          context.fillStyle=scratch%3?'#131a1e42':'#ece9da45'
          context.fillRect(left+3+wear()*(slot-10),height-59+wear()*117,1+wear()*4,1)
        }
      }
    }
    map.needsUpdate=true
  }
}
function glenBridgeBank(path,offset,wall,station,origin){
  const first=Math.round(station/path.step),faces=[]
  for(const side of [-1,1]){
    let inner,outer
    for(let index=first-4;index<=first+Math.ceil(30/path.step);index++){
      const sample=path.get(index)
      const nextInner=new T.Vector3(...offset(sample,side*(wall-railInset(sample,side)),-.069))
      const nextOuter=new T.Vector3(...offset(sample,side*44,-3.82))
      if(inner)faces.push([inner,outer,nextInner],[outer,nextOuter,nextInner])
      inner=nextInner;outer=nextOuter
    }
  }
  const ray=new T.Ray(new T.Vector3(),new T.Vector3(0,-1,0)),hit=new T.Vector3()
  return (across,along,width=0,depth=0)=>{
    let top=-Infinity
    for(const east of width?[across-width/2,across+width/2]:[across])for(const forward of depth?[along-depth/2,along+depth/2]:[along]){
      ray.origin.set(origin.x+origin.rx*east+origin.rz*forward,origin.y+12,origin.z+origin.rz*east-origin.rx*forward)
      for(const [start,end,third] of faces)if(ray.intersectTriangle(start,end,third,false,hit))top=Math.max(top,hit.y-origin.y)
    }
    return Number.isFinite(top)?top:-3.82
  }
}

function innerLoopTower(path,block,piece,decal,structure,screenFace,fine){
  const point={...path.get(Math.round(innerLoopSite/path.step)),grade:0,bank:0},edge=26.2,display=innerLoopScreen(path)
  const enamel=0xe6e4dc,graphite=0x323d44,blue=0x234d73
  const drum=new T.CylinderGeometry(.5,.5,1,fine?32:16)
  const band=(height,width,rise,shade,casts=false)=>piece(drum,structure,point,edge,height,0,width,rise,width,shade,0,0,0,casts)
  band(-.73,5.94,5.6,concrete)
  band(7.54,5.04,11.46,enamel,true)
  for(const height of [2.28,5.73,9.21,12.79])band(height,5.11,.072,0xb8bec0)
  band(2.03,5.22,.45,blue)
  band(13.31,5.39,.24,steel)
  band(13.52,5.18,.21,red)
  band(13.67,4.87,.14,enamel)
  band(13.78,1.12,.22,grey)
  block(display,0,6.12,0,10.32,5.52,.68,graphite,0,0,true)
  decal(display,0,6.14,-.35,9.86,4.93,screenFace,0)
  block(display,0,8.94,-.08,10.56,.16,1.17,steel)
  block(display,0,3.38,-.05,10.36,.26,.81,blue)
  for(const side of [-1,1]){
    const post=side*3.59
    block(display,post,-1.07,.66,1.37,5.08,1.61,concrete)
    block(display,post,5.03,.57,.42,7.44,.55,grey)
    block(display,0,2.4,.57,.16,Math.hypot(7.18,2.03),.17,steel,side*Math.atan2(7.18,2.03))
  }
  if(!fine)return
  for(const side of [-1,1])block(point,edge+side*.31,7.8,2.76,.068,13.21,.069,grey)
  for(let rung=0;rung<41;rung++)block(point,edge,1.53+rung*.31,2.76,.68,.041,.046,steel)
  const radius=2.52,mid=radius*Math.cos(Math.PI/16),chord=2*radius*Math.sin(Math.PI/16)
  for(let index=0;index<16;index++){
    const angle=Math.PI*(index+.5)/8
    const radial=Math.cos(angle),ahead=Math.sin(angle)
    block(point,edge+radial*radius,14.06,ahead*radius,.057,1.27,.057,grey)
    if(index===3)continue
    const half=angle+Math.PI/16
    for(const level of [14.06,14.65])piece(drum,structure,point,edge+mid*Math.cos(half),level,mid*Math.sin(half),.052,chord,.052,steel,half,0,Math.PI/2)
  }
  for(let bar=-4;bar<=4;bar++)block(display,bar*1.14,6.12,.35,.09,5.53,.1,grey)
  block(display,0,3.17,.96,10.43,.14,1.24,steel)
  for(let post=-3;post<=3;post++)block(display,post*1.68,3.71,1.53,.062,1.08,.063,grey)
  for(const level of [3.77,4.25])block(display,0,level,1.53,10.24,.056,.064,steel)
}
function innerLoopGate(path,station,block,fine){
  const first=Math.round(station/path.step),dark=0x46525b
  const crown=fine?glenCrown:glenCrown.filter((_,index)=>index%2===0)
  const center=glenPost(path,first+1,1)
  const leaves=[-1,0,1].map(side=>{
    const end=glenPost(path,first+1+side,1)
    const ratio=side?Math.min(1,3/Math.hypot(end.east-center.east,end.south-center.south)):0
    const toward=field=>center[field]+ratio*(end[field]-center[field])
    const rx=-Math.sin(center.heading),rz=-Math.cos(center.heading)
    return {x:toward('east'),z:toward('south'),y:toward('up'),rx,rz,bank:0,grade:0,yaw:Math.atan2(rz,rx)}
  })
  const node=(index,height,inset=0)=>{
    const post=leaves[index-first],reach=inset+.047
    return [post.x-reach*post.rx,post.y+height,post.z-reach*post.rz]
  }
  const member=(from,to,size,color)=>{
    const across=to[0]-from[0],rise=to[1]-from[1],forward=to[2]-from[2]
    const yaw=Math.atan2(-across,forward)
    const point={x:(from[0]+to[0])/2,y:(from[1]+to[1])/2,z:(from[2]+to[2])/2,
      grade:0,bank:0,rx:Math.cos(yaw),rz:Math.sin(yaw),yaw}
    block(point,0,0,0,size,size,Math.hypot(across,rise,forward)+.035,color,0,-Math.atan2(rise,Math.hypot(across,forward)))
  }
  for(let index=first;index<=first+2;index++){
    const middle=index===first+1,point=leaves[index-first]
    member(node(index,1.02),node(index,3.75),middle?.083:.138,dark)
    for(let step=1;step<crown.length;step++){
      const from=crown[step-1],to=crown[step]
      member(node(index,from.height,from.inset),node(index,to.height,to.inset),middle?.083:.138,dark)
    }
    if(index<first+2)for(const level of [1.08,2.4,3.68,4.52]){
      const inset=level===4.52?.41:0
      member(node(index,level,inset),node(index+1,level,inset),level===2.4?.059:.105,dark)
    }
    if(!fine)continue
    if(middle){
      block(point,-.103,1.84,0,.098,.248,.291,steel)
      block(point,-.168,1.84,0,.058,.063,.382,grey)
    }else for(const level of [1.29,2.4,3.52]){
      block(point,-.096,level,0,.113,.139,.29,steel)
      for(const end of [-1,1])block(point,-.161,level,end*.099,.036,.051,.056,dark)
    }
  }
}
function outerLoopScaffold(sample,block,fine){
  const point={...sample,grade:0,bank:0},edge=-29
  const post=0x5d686f,deck=0x44545c
  for(const side of [-1,1]){
    for(const face of [-1,1]){
      block(point,edge+side*2.15,-1.62,face*1.72,.88,5.63,.88,concrete)
      block(point,edge+side*2.15,5.71,face*1.72,.188,9.64,.188,post)
      block(point,edge+side*1.21,12.14,face*1.25,.148,3.54,.148,post)
      for(const mid of [3.39,7.99]){
        block(point,edge,mid,side*1.72,.122,Math.hypot(4.3,4.6),.122,steel,face*Math.atan2(4.3,4.6))
        block(point,edge+side*2.15,mid,0,.122,Math.hypot(3.44,4.6),.122,steel,0,face*Math.atan2(3.44,4.6))
      }
    }
    for(const level of [1.09,5.69,10.29,11.46]){
      block(point,edge,level,side*1.72,4.49,.117,.127,grey)
      block(point,edge+side*2.15,level,0,.127,.117,3.61,grey)
    }
    block(point,edge,12.16,side*1.25,.098,Math.hypot(2.42,3.45),.098,steel,side*Math.atan2(2.42,3.45))
  }
  block(point,edge,10.27,0,4.81,.32,3.86,deck,0,0,true)
  block(point,edge,13.93,0,2.99,.23,3.01,post,0,0,true)
  if(!fine)return
  for(const side of [-1,1]){
    for(const end of [-1,1])block(point,edge+side*2.15,10.91,end*1.72,.091,1.14,.091,post)
    block(point,edge+side*.37,5.85,1.99,.074,11.21,.074,steel)
    block(point,edge,10.98,side*1.72,4.38,.074,.074,post)
    block(point,edge+side*2.15,10.98,0,.074,.074,3.54,post)
  }
  for(let rung=0;rung<33;rung++)block(point,edge,.49+rung*.307,1.99,.78,.062,.07,steel)
}
function timingPylon(point,edge,block,decal,release,track,second){
  const map=texture(256,768,()=>{}),ctx=map.image.getContext('2d')
  release.push(map)
  const backing=0x263440,trim=0x54636e,indy=['US4','US6'].includes(track.id),lemans=track.id==='FR'
  const face=lampPanel(map,96,indy?672:lemans?516:288)
  face.name='timing-pylon'
  if(lemans){
    const navy=0x173866,brass=0xdcae39
    block(point,edge,-.47,0,4.51,2.76,4.51,concrete,0,0,true)
    block(point,edge,2.29,0,3.72,3.61,3.72,navy,0,0,true)
    block(point,edge,12.91,0,3.82,17.61,3.82,backing,0,0,true)
    for(const height of [1.03,3.91,21.92]){
      block(point,edge,height,0,4.17,.33,4.17,white)
      block(point,edge,height+.19,0,4.22,.114,4.22,brass)
    }
    for(const side of [-1,1]){
      decal(point,edge,12.9,side*1.939,3.51,17.22,face,side<0?0:2)
      decal(point,edge+side*1.939,12.9,0,3.51,17.22,face,-side)
      for(const height of [22.65,23.13]){
        block(point,edge+side*1.99,height,0,.071,.073,4.01,steel)
        block(point,edge,height,side*1.99,4.01,.073,.071,steel)
      }
      for(let post=-2;post<=2;post++){
        block(point,edge+side*1.99,22.62,post*.99,.069,1.11,.069,steel)
        if(Math.abs(post)<2)block(point,edge+post*.99,22.62,side*1.99,.069,1.11,.069,steel)
      }
      for(let rib=0;rib<6;rib++){
        block(point,edge,1.65+rib*.159,side*1.89,2.88,.085,.14,trim)
        block(point,edge+side*1.89,1.65+rib*.159,0,.14,.085,2.88,trim)
      }
      for(const along of [-1,1])block(point,edge+side*1.88,13.29,along*1.88,.161,19.06,.161,steel)
    }
    block(point,edge,22.29,0,1.35,.45,1.35,trim)
    for(const shift of [-1,1])block(point,edge+shift*.49,23.49,0,.067,2.38,.071,steel,shift*.43)
    block(point,edge,24.05,0,.157,4.13,.157,steel)
    block(point,edge,26.25,0,.261,.29,.261,red)
  }else if(indy){
    block(point,edge,1.78,0,3.66,5.56,3.66,concrete,0,0,true)
    block(point,edge,15.58,0,3.12,22.76,3.12,0x12161d,0,0,true)
    block(point,edge,27.13,0,3.42,.35,3.42,grey)
    block(point,edge,27.47,0,3.31,.31,3.31,red)
    block(point,edge,27.82,0,3.42,.41,3.42,white)
    for(const side of [-1,1]){
      decal(point,edge,16.18,side*1.591,2.94,20.67,face,side===-1?0:2)
      decal(point,edge+side*1.591,16.18,0,2.94,20.67,face,-side)
      for(const level of [4.6,5.21,26.72]){
        block(point,edge,level,side*1.61,3.36,.18,.12,steel)
        block(point,edge+side*1.61,level,0,.12,.18,3.36,steel)
      }
      for(const along of [-1,1])block(point,edge+side*1.55,15.67,along*1.55,.142,22.84,.142,grey)
    }
  }else{
    block(point,edge,0.27,0,3.01,1.33,2.51,concrete,0,0,true)
    for(const side of [-1,1]){
      const column=edge+side*1.06
      block(point,column,2.65,0,0.36,4.86,0.67,trim,0,0,true)
      block(point,column,1.02,0,0.78,0.17,1.16,steel)
      block(point,column,4.83,0,0.67,0.24,1.05,steel)
      block(point,edge,2.99,side*0.09,0.17,4.39,0.16,grey,side*0.5)
      block(point,edge+side*2.05,10.84,0,0.109,12.02,1.02,trim)
      for(let panel=0;panel<12;panel++){
        const height=5.35+panel
        block(point,edge+side*2.111,height,0,0.022,0.84,0.86,shadow)
        for(const shift of [-0.31,0.31])block(point,edge+side*2.127,height,shift,0.033,0.762,0.049,steel)
      }
    }
    block(point,edge,10.84,0,4.06,12.05,1.19,backing,0,0,true)
    block(point,edge,16.99,0,4.38,0.21,1.41,steel,0,0,true)
    block(point,edge,16.84,-0.59,4.2,0.14,0.14,red)
    block(point,edge,4.82,0,4.24,0.18,1.22,trim)
    for(const side of [-1,1])decal(point,edge,10.84,side*0.609,3.9,11.7,face,side===-1?0:2)
    if(second){
      const upright=Object.assign(second.clone(),second,{grade:0,bank:0})
      const {screenBottom,screenTop}=monzaTower
      for(const side of [-1,1])decal(upright,-track.width-monzaTower.offset,(screenTop+screenBottom)/2,side*1.829,3.23,screenTop-screenBottom,face,side===-1?0:2)
    }
  }
  const colors=gridColors
  function text(value,up,size,color='#ecf6fa',width=224){
    ctx.fillStyle=color;ctx.font=`bold ${size}px Consolas,monospace`;ctx.fillText(value,128,up,width)
  }
  const digits=value=>String(value).padStart(2,'0')
  const timer=seconds=>`${Math.floor(seconds/60)}:${digits(Math.floor(seconds%60))}.${Math.floor(seconds*10)%10}`
  function gapLabel(entry,leader,total){
    if(entry.finished){
      if(!Number.isFinite(entry.time)||!Number.isFinite(leader.time))return 'CHECK'
      if(entry===leader)return formatRaceTime(entry.time)
      const delay=entry.time-leader.time
      return delay>0&&delay<.001?'<0.001 s':'+'+delay.toFixed(3)+' s'
    }
    if(entry===leader)return 'LEADER'
    if(!Number.isFinite(entry.distance))return '–'
    const gap=(leader.finished?track.length*total:leader.distance)-entry.distance
    return (leader.finished?'LEFT ':'+')+Math.max(0,Math.ceil(gap))+' m'
  }
  const sectors=sectionTiming(track)
  const drivers=[],order=[],shownDrivers=[],shownGaps=[]
  let pending=false,shownPending,shownStage,shownLap
  function compareRank(first,second){
    if(first.finished!==second.finished)return first.finished?-1:1
    if(first.unconfirmed!==second.unconfirmed)return first.unconfirmed?1:-1
    if(first.finished)return first.time-second.time
    if(Number.isFinite(first.distance)!==Number.isFinite(second.distance))return Number.isFinite(first.distance)?-1:1
    return second.distance-first.distance
  }
  function updateOrder(sim,stage){
    const size=sim.rivals.length+1
    pending=sim.finished&&raceFinishPosition(sim)==null
    order.length=size
    for(let driver=0;driver<size;driver++){
      const entry=drivers[driver]??={driver,distance:0,time:0,finished:false,unconfirmed:false}
      const rival=sim.rivals[driver-1]
      entry.time=raceFinishTime(sim,driver-1)
      entry.distance=driver===0?sim.progress:sim.finished?raceFinishDistance(sim,driver-1):rival.distance
      entry.finished=driver===0?sim.finished:Number.isFinite(entry.time)
      entry.unconfirmed=driver!==0&&!!rival.finished&&!entry.finished
      if(!sim.finished&&entry.unconfirmed)pending=true
      order[driver]=entry
    }
    order.sort(compareRank)
    let changed=shownStage!==stage||shownLap!==sim.lap||shownPending!==pending||shownDrivers.length!==size
    shownStage=stage;shownLap=sim.lap;shownPending=pending
    shownDrivers.length=shownGaps.length=size
    for(let index=0;index<size;index++){
      const entry=order[index],gap=pending?'CHECK':gapLabel(entry,order[0],eventLaps(sim))
      if(shownDrivers[index]!==entry.driver||shownGaps[index]!==gap)changed=true
      shownDrivers[index]=entry.driver;shownGaps[index]=gap
    }
    return changed
  }
  let previous=-1,previousStage='',previousLap=0,previousSession,previousState
  const trial={}
  function updateTrial(sim,results,state){
    const sectors=state>=2?results:null
    const speed=sectors?0:Math.round(Math.abs(sim.speed)*3.6)
    const time=sectors?0:Math.floor(sim.time*10)
    if(shownStage==='TIME TRIAL'&&shownLap===sim.lap&&trial.sectors===sectors&&trial.state===state&&
      trial.last===sim.last&&trial.valid===sim.lastValid&&trial.speed===speed&&trial.time===time)return false
    shownStage='TIME TRIAL';shownLap=sim.lap
    trial.sectors=sectors;trial.state=state;trial.last=sim.last;trial.valid=sim.lastValid
    trial.speed=speed;trial.time=time
    return true
  }
  function displayState(sim,results){
    if(!sim.settings.race)return results.length&&sim.time<14?2+Number(!!sim.lastValid):Number(!!sim.valid)
    if(sim.finished)return raceFinishPosition(sim)
    let state=sim.racePosition
    for(let index=0;index<sim.rivals.length;index++)state=state*3+(!sim.rivals[index].finished?0:Number.isFinite(raceFinishTime(sim,index))?1:2)
    return state
  }
  return sim=>{
    const results=sim.settings.race?null:sectors(sim)
    if((sim.x-point.x)**2+(sim.z-point.z)**2>335**2&&(!second||(sim.x-second.x)**2+(sim.z-second.z)**2>335**2))return
    const frame=sim.finished?Infinity:Math.floor(sim.clock*5)
    const stage=sim.finished?'FINISH':sim.settings.race?sim.started?sim.lap===eventLaps(sim)?'FINAL':'RACE':'GRID':'TIME TRIAL'
    const state=displayState(sim,results)
    if(previousSession===sim&&previous===frame&&previousStage===stage&&previousLap===sim.lap&&previousState===state)return
    previous=frame;previousStage=stage;previousLap=sim.lap
    previousSession=sim;previousState=state
    if(sim.settings.race){
      if(!updateOrder(sim,stage))return
    }else if(!updateTrial(sim,results,state))return
    ctx.textBaseline='middle';ctx.textAlign='center'
    ctx.fillStyle='#101924';ctx.fillRect(0,0,256,768)
    ctx.fillStyle=lemans?'#134479':'#b91f2a';ctx.fillRect(0,0,256,61)
    if(track.id==='IT'){
      if(sim.finished)for(const left of [0,213])for(let row=0;row<4;row++)for(let column=0;column<3;column++){
        ctx.fillStyle=(row+column)%2?'#f0f4fb':'#101924'
        ctx.fillRect(left+column*14.5,row*15.25,14.7,15.5)
      }
      text(stage,32,46,'#ecf6fa',sim.finished?156:224)
    }else text(indy?'INDY':lemans?'LE MANS':track.name.toUpperCase(),32,46)
    text((lemans?'TOUR ':'LAP ')+digits(sim.lap),124,60,'#ffc458')
    if(sim.settings.race){
      ctx.save()
      ctx.translate(0,183);ctx.scale(1,Math.min(1,6/order.length));ctx.translate(0,-183)
      for(let index=0;index<order.length;index++){
        const entry=order[index]
        const top=183+index*95
        ctx.fillStyle=!entry.driver?'#125950':index%2?'#131e2d':'#1b2a3b';ctx.fillRect(0,top,256,93)
        ctx.fillStyle=entry.driver?colors[entry.driver-1]:'#59f6d3';ctx.fillRect(90,top+12,10,69)
        ctx.fillStyle='#ffbd43';ctx.font='bold 58px Consolas,monospace';ctx.fillText(pending?'–':index+1,43,top+48)
        ctx.fillStyle='#fff';ctx.font='bold 53px Consolas,monospace';ctx.fillText(entry.driver?digits(entry.driver):'YOU',174,top+34,122)
        ctx.font='bold 22px Consolas,monospace';ctx.fillText(shownGaps[index],174,top+74,131)
      }
      ctx.restore()
    }else if(trial.sectors){
      ctx.fillStyle='#223548';ctx.fillRect(0,183,256,56)
      text(sim.lastValid?'LAST LAP':'INVALID',211,38,sim.lastValid?'#c8d9eb':'#ff644b')
      text(timer(sim.last),294,63,sim.lastValid?'#8ddfc9':'#ff644b')
      const height=414/results.length
      results.forEach(({time,shade},index)=>{
        const top=348+index*height
        ctx.fillStyle=index%2?'#131e2d':'#1b2a3b';ctx.fillRect(0,top,256,height-3)
        text('S'+(index+1),top+height*.21,26,'#93afc6')
        text(time?time.toFixed(2):'––.––',top+height*.64,53,shade)
      })
    }else{
      function row(index,title,value,color){
        const top=183+index*190
        ctx.fillStyle='#223548';ctx.fillRect(0,top,256,51)
        text(title,top+26,34);text(value,top+118,index?70:97,color)
      }
      row(0,'KM/H',trial.speed,'#ffbf42')
      row(1,'CURRENT',timer(sim.time),sim.valid?'#ecf6fa':'#ff644b')
      row(2,'LAST',sim.last?timer(sim.last):'–:––.–',sim.last&&!sim.lastValid?'#ff644b':'#8ddfc9')
    }
    map.needsUpdate=true
  }
}
function enduranceClock(point,edge,block,decal,release){
  const map=texture(512,128,()=>{})
  const context=map.image.getContext('2d'),face=new T.MeshBasicMaterial({map,toneMapped:false})
  release.push(map)
  for(const side of [-1,1]){
    const column=edge+side*3.11
    block(point,column,17.91,0,0.24,3.77,0.28,white)
    block(point,column,17.41,side*0.86,0.12,2.52,0.12,steel,0,side*0.77)
    block(point,edge,20.47,side*0.49,8.61,0.21,0.63,white)
    decal(point,edge,19.24,side*0.547,8.32,2.08,face,side===-1?0:2)
  }
  block(point,edge,19.24,0,8.54,2.34,1.06,shadow,0,0,true)
  block(point,edge,18.05,0,8.71,0.13,1.34,0x21487b)
  const digits=value=>String(Math.floor(value)).padStart(2,'0')
  let previousLabel,previousSecond
  return sim=>{
    if((sim.x-point.x)**2+(sim.z-point.z)**2>470**2)return
    const seconds=Math.floor(sim.clock??0)
    const label=sim.finished?'FINISH':sim.settings.race?'RACE':'SESSION'
    if(label===previousLabel&&seconds===previousSecond)return
    previousLabel=label;previousSecond=seconds
    context.fillStyle='#111a22';context.fillRect(0,0,512,128)
    context.fillStyle=sim.finished?'#23775f':'#124982';context.fillRect(0,0,138,128)
    context.fillStyle='#fff';context.textAlign='center';context.font='900 28px Arial'
    context.fillText('LE MANS',69,54,127);context.fillText(label,69,96,119)
    context.fillStyle='#ffdc72';context.font='bold 77px Consolas,monospace'
    context.fillText(`${digits(seconds/3600)}:${digits(seconds/60%60)}:${digits(seconds%60)}`,324,92,354)
    context.fillStyle='#030d1a41'
    for(let row=0;row<128;row+=4)context.fillRect(0,row,512,1)
    map.needsUpdate=true
  }
}
function shanghaiSign(){
  return texture(2048,192,ctx=>{
    ctx.fillStyle='#e9eef2';ctx.fillRect(0,0,2048,192)
    ctx.fillStyle='#c32130';ctx.fillRect(0,0,624,192)
    ctx.save();ctx.transform(1,0,-0.32,1,36,0)
    for(let col=0;col<4;col++)for(let row=0;row<4;row++){
      ctx.fillStyle=(row+col)%2===0?'#e55259':'#f4f6f7';ctx.fillRect(26+col*36,24+row*36,36,36)
    }
    ctx.restore()
    ctx.font='900 112px "Microsoft YaHei",sans-serif';ctx.fillStyle='#fff';ctx.fillText('上赛场',216,139,375)
    ctx.fillStyle='#15375e';ctx.font='italic 900 78px Arial';ctx.fillText('SHANGHAI INTERNATIONAL CIRCUIT',680,125,1298)
    ctx.fillStyle='#c32130';ctx.fillRect(680,147,1296,7)
  })
}

function facadeRoughness(wet,scale=1){
  const random=generator(96351),paneWidth=32*scale,width=12*paneWidth,height=96*scale
  const data=new Uint8Array(width*height*4)
  function coat(index,film){
    const drop=Math.round(255*film)
    if(drop<=data[index])return
    data[index+1]=Math.max(38,data[index+1]*(1-.51*film)/(1-.51*data[index]/255))
    data[index]=drop
  }
  for(let pane=0;pane<12;pane++){
    const sheen=107+random()*66
    const left=pane*paneWidth
    for(let column=0;column<paneWidth;column++){
      const streak=random()*7
      for(let row=0;row<height;row++){
        const index=4*(row*width+left+column)
        const seal=column<2*scale||row<4*scale||row>=height-5*scale
        const weathering=streak+random()*8+19*Math.exp(-row*.06/scale)
        data[index]=wet?0:255
        data[index+1]=seal?253:(wet?.77:1)*sheen+weathering
        data[index+2]=data[index+3]=255
      }
    }
    if(wet)for(let rivulet=0;rivulet<16;rivulet++){
      const center=left+(3+random()*26)*scale,top=(8+random()*81)*scale,reach=(random()**3*62+2)*scale
      const sway=(random()-.5)*1.72*scale,phase=random()*6.28
      for(let row=Math.floor(top);row>=Math.max(5*scale,top-reach);row--){
        const ratio=(top-row)/reach,line=center+sway*ratio+Math.sin(row*.31/scale+phase)*.29*scale
        const radius=(.41+.53*ratio**6)*scale+.58
        for(let column=Math.ceil(line-radius);column<=line+radius;column++){
          if(column<left+2*scale||column>=left+paneWidth-scale)continue
          coat((row*width+column)*4,(1-Math.abs(column-line)/radius)*(.28+.71*ratio))
        }
      }
    }
    if(wet&&scale>1)for(let drop=0;drop<132;drop++){
      const center=left+(3+random()*27)*scale,level=(6+random()*83)*scale
      const radius=.57+random()**3*scale*.66,elongation=radius*(1+random()*.66)
      for(let row=Math.ceil(level-elongation);row<=level+elongation;row++){
        const rise=(row-level)/elongation
        for(let column=Math.ceil(center-radius);column<=center+radius;column++){
          const across=(column-center)/radius,depth=1-rise*rise-across*across
          if(depth>0)coat((row*width+column)*4,Math.sqrt(depth)*(.71-.17*rise))
        }
      }
    }
  }
  const map=new T.DataTexture(data,width,height)
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}
function pitWindows(glazing,roughnessMap,live){
  const glass=new T.MeshStandardMaterial({map:glazing,color:0xbfd3db,roughness:0.39,roughnessMap,metalness:0.29,envMapIntensity:0.57})
  glass.userData.staticPositions=true
  glass.createNativeMaterial=params=>nativeSuites(params,live)
  if(live)glass.defines.MONZA_TELEMETRY=1
  glass.onBeforeCompile=shader=>{
    if(live)shader.uniforms.suiteMonitor=live
    const inputs='varying vec3 suiteRay; varying vec3 suiteLayout;\n'
    shader.vertexShader=inputs+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      suiteRay=vec3(0.0);
      suiteLayout=vec3(0.0);
      #ifdef USE_INSTANCING
        mat4 suiteFrame=modelMatrix*instanceMatrix;
        vec3 upAxis=suiteFrame[1].xyz;
        vec3 panelAxis=suiteFrame[0].xyz*normal.z-suiteFrame[2].xyz*normal.x;
        float span=length(panelAxis),height=length(upAxis);
        vec3 centerRay=suiteFrame[3].xyz-cameraPosition;
        float range=155.0+0.5*(span+height+length(suiteFrame[0].xyz*normal.x+suiteFrame[2].xyz*normal.z));
        if(abs(normal.y)<0.01 && span>3.1 && height>2.5 && dot(centerRay,centerRay)<range*range){
          vec3 viewRay=centerRay+mat3(suiteFrame)*position;
          vec3 along=panelAxis/span,upDir=upAxis/height;
          suiteRay=vec3(dot(viewRay,along),dot(viewRay,upDir),-dot(viewRay,cross(along,upDir)));
          float rooms=span<6.7?1.0:span<11.2?2.0:span<20.5?3.0:6.0;
          suiteLayout=vec3(rooms,fract(dot(suiteFrame[3].xyz,vec3(0.183,0.027,0.117))),height*rooms/span);
        }
      #endif`)
    shader.fragmentShader=inputs+`#ifdef MONZA_TELEMETRY
      uniform sampler2D suiteMonitor;
      #endif
      `+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      vec3 roomLight=vec3(0.0);
      float windowFilm=0.0;
      float roomDistance=dot(suiteRay,suiteRay);
      if(suiteRay.z>0.01 && roomDistance<24025.0 && suiteRay.z*suiteRay.z>0.0256*roomDistance){
        vec2 suiteUv=vMapUv*vec2(suiteLayout.x,1.0);
        vec2 entry=fract(suiteUv);
        vec2 slope=suiteRay.xy*vec2(suiteLayout.z,1.0)/suiteRay.z;
        vec2 travel=(step(vec2(0.0),slope)-entry)*sign(slope)/max(abs(slope),vec2(0.0001));
        travel=mix(vec2(8.0),travel,step(vec2(0.0001),abs(slope)));
        float depth=min(1.0,min(travel.x,travel.y));
        vec2 wallHit=entry+slope*depth;
        float variant=fract(suiteLayout.y+floor(suiteUv.x)*0.413);
        vec3 lamps=mix(vec3(1.0,0.77,0.51),vec3(0.65,0.83,1.0),smoothstep(0.38,0.62,variant));
        vec3 interior=vec3(0.069,0.086,0.102)*(0.59+0.72*variant);
        if(depth>=1.0){
          vec2 screenDist=abs(wallHit-vec2(0.42+0.16*variant,0.57));
          if(screenDist.x<0.28 && screenDist.y<0.19 && variant>0.21){
            interior=vec3(0.015,0.021,0.025);
            float scan=1.0-smoothstep(0.12,0.28,abs(fract(wallHit.y*21.0)-0.5));
            roomLight=vec3(0.063,0.17,0.28)*(1.0+scan)*(1.0-smoothstep(0.88,1.0,max(screenDist.x/0.28,screenDist.y/0.19)));
            #ifdef MONZA_TELEMETRY
              vec2 dataUV=(wallHit-vec2(0.42+0.16*variant,0.57))/vec2(0.508,0.326)+0.5;
              float screenFade=1.0-smoothstep(0.47,0.5,max(abs(dataUV.x-0.5),abs(dataUV.y-0.5)));
              roomLight=mix(roomLight,texture2D(suiteMonitor,clamp(dataUV,0.01,0.99)).rgb*1.35,screenFade);
            #endif
          }
          if(wallHit.y<0.3)interior*=0.44;
        }else if(travel.y<travel.x){
          float strip=abs(fract(depth*3.0)-0.5);
          if(slope.y>0.0){
            float tube=(1.0-smoothstep(0.035,0.096,strip))*(1.0-smoothstep(0.33,0.37,abs(wallHit.x-0.5)));
            roomLight=lamps*(0.05+1.1*tube)*(variant>0.12?1.0:0.19);
          }else interior*=0.49;
        }else{
          float recess=abs(fract(depth*3.0)-0.5);
          interior*=mix(0.49,1.0,smoothstep(0.29,0.31,wallHit.y))*mix(0.5,1.0,smoothstep(0.0,0.045,recess));
          roomLight=lamps*smoothstep(0.55,1.0,wallHit.y)*0.067;
        }
        float suiteRange=sqrt(roomDistance);
        float glazingWeight=smoothstep(0.16,0.83,suiteRay.z/suiteRange);
        float pane=fract(vMapUv.x*12.0);
        if(suiteRange<88.0){
          float detailFade=1.0-smoothstep(45.0,88.0,suiteRange);
          float frameShade=smoothstep(0.015,0.17,min(pane,1.0-pane))*smoothstep(0.02,0.15,min(entry.y,1.0-entry.y));
          interior*=mix(1.0,0.51+0.49*frameShade,detailFade);
          #ifdef MONZA_TELEMETRY
          if(depth>0.59&&variant>0.14){
            vec2 seat=entry+slope*0.59;
            float column=floor(seat.x*3.0);
            float spectator=fract(variant*17.4+column*0.382);
            if(spectator>0.29){
              vec2 localSeat=vec2((fract(seat.x*3.0)-0.5)/(3.0*suiteLayout.z),seat.y);
              vec2 head=(localSeat-vec2((spectator-0.61)*0.075,0.419+0.054*spectator))/vec2(0.038,0.052);
              vec2 body=(localSeat-vec2(0.0,0.267+0.056*spectator))/vec2(0.091,0.14);
              float silhouette=(1.0-smoothstep(0.74,1.14,min(dot(head,head),dot(body,body))))*detailFade;
              interior=mix(interior,mix(vec3(0.012,0.017,0.029),vec3(0.072,0.051,0.039),smoothstep(0.36,0.423,seat.y)),silhouette);
              roomLight*=1.0-silhouette;
            }
          }
          #endif
          if(depth>0.45){
            vec2 desk=entry+slope*0.45;
            vec2 outline=abs(desk-vec2(0.5,0.247));
            float bench=1.0-smoothstep(0.0,0.015,max(outline.x-0.423,outline.y-0.018));
            float feet=(1.0-smoothstep(0.008,0.021,abs(outline.x-0.371)))*(1.0-step(0.232,desk.y));
            float monitor=(1.0-smoothstep(0.075,0.093,abs(fract(desk.x*3.0)-0.5)*0.333))*(1.0-smoothstep(0.064,0.081,abs(desk.y-0.345)));
            float occupied=max(max(bench,feet),monitor)*detailFade;
            interior=mix(interior,mix(vec3(0.021,0.026,0.038),vec3(0.129,0.102,0.073),bench),occupied);
            roomLight=mix(roomLight,vec3(0.015,0.027,0.053)*monitor,occupied);
          }
          if(variant<0.42){
            float blinds=smoothstep(0.53+0.94*variant,0.57+0.94*variant,entry.y)*detailFade;
            float slat=0.5+0.5*cos(entry.y*114.0+slope.y*1.2);
            float cover=blinds*mix(0.57,0.93,slat);
            interior=mix(interior,vec3(0.107,0.121,0.137)*(0.75+0.53*slat),cover);
            roomLight*=1.0-cover;
          }
        }
        float mask=smoothstep(0.03,0.07,min(pane,1.0-pane))*smoothstep(0.05,0.12,min(entry.y,1.0-entry.y));
        float transmission=glazingWeight*mask*(1.0-smoothstep(72.0,155.0,suiteRange));
        diffuseColor.rgb=mix(diffuseColor.rgb,interior,0.54*transmission);
        roomLight*=0.48*transmission;
        windowFilm=mask*(1.0-smoothstep(34.0,91.0,suiteRange));
        #if NUM_DIR_LIGHTS > 0
          float daylight=dot(directionalLights[0].color,vec3(0.2126,0.7152,0.0722));
          float evening=1.0-smoothstep(0.24,1.75,daylight);
          roomLight+=evening*transmission*(lamps*(0.012+0.031*variant)*smoothstep(0.34,0.93,entry.y)+0.18*roomLight);
        #endif
      }`).replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        #ifdef USE_BUMPMAP
          float bead=texelRoughness.r*windowFilm;
          float rim=1.0-clamp(dot(normal,normalize(vViewPosition)),0.0,1.0);
          float sky=dot(normal-nonPerturbedNormal,viewMatrix[1].xyz);
          diffuseColor.rgb*=1.0-bead*0.32;
          roomLight*=1.0-bead*0.28;
          #if NUM_HEMI_LIGHTS > 0
            vec3 skyLight=hemisphereLights[0].skyColor;
            roomLight+=skyLight*windowFilm*(max(0.0,sky)*1.71+texelRoughness.r*(0.014+0.071*rim*rim));
          #endif
        #endif
        totalEmissiveRadiance+=roomLight;`)
  }
  return glass
}
function lotusRise(radius,phase){
  return Math.sqrt(radius)*0.71+radius*radius*0.29-Math.sin(phase*8)**2*radius*0.067
}
function shanghaiWing(span){
  const positions=[],colors=[],faces=[],ribs=96
  const section=[[-1,-.03],[-.96,.08],[-.78,.22],[-.42,.36],[0,.4],[.42,.36],[.78,.22],[.96,.08],[1,-.03],[1,-.26],[.96,-.32],[.54,-.38],[0,-.41],[-.54,-.38],[-.96,-.32],[-1,-.26],[-1,-.03]]
  const enamel=new T.Color(0xf6f5f0),trim=new T.Color(0xbc1c2c),soffit=new T.Color(0x98a5aa)
  const rise=lateral=>26.18-.00145*lateral*lateral+.49*(lateral/span)**6
  const chord=lateral=>12.95-1.67*(lateral/span)**2
  for(let rib=0;rib<=ribs;rib++){
    const lateral=span*(2*rib/ribs-1)
    section.forEach(([along,up],index)=>{
      const tint=index===0||index===8||index===9||index>=15?trim:index>=10?soffit:enamel
      positions.push(lateral,rise(lateral)+up,along*chord(lateral))
      colors.push(tint.r,tint.g,tint.b)
      if(index&&rib){
        const corner=rib*section.length+index,previous=corner-section.length
        faces.push(previous-1,previous,corner,corner,corner-1,previous-1)
      }
    })
  }
  for(let index=1;index<section.length-2;index++){
    const end=ribs*section.length
    faces.push(0,index,index+1,end,end+index+1,end+index)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setIndex(faces)
  geometry.computeVertexNormals()
  return {geometry,rise,chord,material:new T.MeshStandardMaterial({vertexColors:true,metalness:.29,roughness:.37})}
}
function lotusRoof(){
  const positions=[],indices=[],colors=[]
  const membrane=new T.Color(0xf4f3e9),rib=new T.Color(0x98a0a6)
  const slices=192,rings=8
  for(let row=0;row<=rings;row++)for(let col=0;col<=slices;col++){
    const radius=0.034+row/rings*0.966,phase=col/slices*Math.PI*2
    positions.push(radius*Math.cos(phase),lotusRise(radius,phase),radius*Math.sin(phase))
    const color=col%12===0||row===rings?rib:membrane
    colors.push(color.r,color.g,color.b)
    if(row>0&&col>0){
      const corner=row*(slices+1)+col
      indices.push(corner,corner-1,corner-slices-1,corner-1,corner-slices-2,corner-slices-1)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setIndex(indices);geo.computeVertexNormals()
  return geo
}
function casinoSquare(sample,block,piece,decal,structure,glass,release){
  const point={...sample,bank:0,grade:0},edge=22.4
  const cream=0xf2e5ce,stone=0xdcc8a8,brass=0xc29753,slate=0x516366,glaze=0x87a1ab
  const drum=new T.CylinderGeometry(.49,.5,1,12)
  const roof=new T.LatheGeometry([[.001,0],[4.32,0],[4.29,.34],[3.86,.58],[3.63,1.4],[3.52,2.85],[3.13,4.13],[2.52,5.06],[1.57,5.6],[1.49,6.02],[.001,6.02]].map(([radius,level])=>new T.Vector2(radius,level)),16)
  const clock=texture(512,512,context=>{
    context.translate(256,256)
    context.fillStyle='#f4e7c4';context.beginPath();context.arc(0,0,251,0,Math.PI*2);context.fill()
    context.lineWidth=24;context.strokeStyle='#9e7844';context.stroke()
    context.fillStyle='#253638';context.textAlign='center';context.textBaseline='middle'
    context.font='bold 51px Georgia,serif'
    for(let tick=0;tick<60;tick++){
      context.fillRect(-3,-231,6,tick%5?9:23)
      if(tick%5===0)context.fillText(['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI'][tick/5],0,-171)
      context.rotate(Math.PI/30)
    }
    context.rotate(-Math.PI*.3);context.fillRect(-8,-122,16,147)
    context.rotate(Math.PI*.64);context.fillRect(-5,-165,10,201)
  })
  release.push(clock)
  block(point,edge+9,4.3,0,18,19.8,45.3,stone,0,0,true)
  for(const level of [.36,6.31,12.24,14.23])block(point,edge+9,level,0,19.14,.51,46.41,cream)
  block(point,edge+9,15.21,0,16.68,2.21,44.67,slate,0,0,true)
  block(point,edge+7,8.26,0,15.73,18.23,15.18,cream,0,0,true)
  block(point,edge-1.08,16.75,0,.51,1.14,15.59,stone)
  for(const side of [-1,1]){
    const tower=side*11.32
    block(point,edge+3.42,8.51,tower,9.68,22.18,8.64,stone,0,0,true)
    for(const floor of [6.27,12.41,17.83,19.6])block(point,edge+3.42,floor,tower,10.58,.56,9.24,cream)
    piece(roof,structure,point,edge+3.42,19.83,tower,1,1,1,slate,0,0,0,true)
    piece(drum,structure,point,edge+3.42,26.78,tower,2.16,2.44,2.16,stone)
    piece(drum,structure,point,edge+3.42,28.11,tower,2.75,.35,2.75,slate)
    piece(drum,structure,point,edge+3.42,29.24,tower,.25,2.72,.25,brass)
    for(const shift of [-3.64,-2.93,2.93,3.64]){
      piece(drum,structure,point,edge-1.56,9.23,tower+shift,.51,17.61,.51,cream)
      for(const up of [1.14,5.81,11.98,17.33])block(point,edge-1.56,up,tower+shift,.81,.46,.69,cream)
    }
    for(const shift of [-1.08,1.08]){
      block(point,edge-1.45,9.41,tower+shift,.14,4.38,1.63,glaze,0,0,false,glass)
      block(point,edge-1.45,15.13,tower+shift,.14,3.62,1.67,glaze,0,0,false,glass)
      block(point,edge-1.56,9.41,tower+shift,.13,4.39,.067,brass)
    }
    block(point,edge-1.64,6.76,tower,1.14,.51,5.67,cream)
    block(point,edge-1.52,3.15,tower,.23,5.47,4.07,glaze,0,0,false,glass)
    for(let bay=0;bay<3;bay++){
      const lane=side*(16.96+bay*2.29)
      block(point,edge-.08,8.96,lane,.18,4.43,1.53,glaze,0,0,false,glass)
      block(point,edge-.08,3.32,lane,.18,4.11,1.54,glaze,0,0,false,glass)
      block(point,edge-.37,11.21,lane,.91,.34,1.84,cream)
    }
    block(point,edge-.87,18.16,side*3.82,.64,.54,8.26,cream,0,-side*.26)
  }
  for(let bay=-1;bay<=1;bay++){
    const lane=bay*4.72
    block(point,edge-1.03,5.86,lane,.46,10.8,3.78,glaze,0,0,false,glass)
    for(const side of [-1,1]){
      piece(drum,structure,point,edge-1.56,5.76,lane+side*2.12,.41,10.86,.41,stone)
      block(point,edge-1.33,5.89,lane+side*.56,.12,10.67,.089,brass)
    }
    for(let part=0;part<16;part++){
      const angle=Math.PI*(part+.5)/16
      block(point,edge-1.53,11.12+2.06*Math.sin(angle),lane+2.06*Math.cos(angle),.64,.44,.49,part===7||part===8?brass:stone,0,angle-Math.PI/2)
    }
    block(point,edge-1.36,6.41,lane,.32,.34,3.93,brass)
  }
  decal(point,edge-1.59,15.28,0,3.21,3.21,lit(clock,.39),1)
  block(point,edge-3.57,5.68,0,6.07,.22,14.96,slate,0,0,true)
  for(let rib=-7;rib<=7;rib++)block(point,edge-3.57,5.52,rib,6.21,.18,.13,brass)
  for(const lane of [-6.89,-2.31,2.31,6.89])piece(drum,structure,point,edge-6.14,2.74,lane,.24,5.61,.24,slate)
  for(let stair=0;stair<5;stair++)block(point,edge-3.75,.11+stair*.16,0,8.76-stair*.67,.16,16.26-stair*.31,cream)
}
function hairpinSuites(sample,radius,wall,block,piece,decal,structure,glass,release,details,plots,detail){
  const cream=0xede1ca,navy=0x254459,brass=0xbd9956,glaze=0x88a5af,front=wall+6.4
  const centerX=sample.x-radius*sample.rx,centerZ=sample.z-radius*sample.rz
  const delta=.153,span=edge=>2*(edge+radius)*Math.tan(delta/2)
  const bronze=new T.CylinderGeometry(.49,.5,1,14),lobby=texture(1024,176,ctx=>{
    ctx.fillStyle='#24333d';ctx.fillRect(0,0,1024,176)
    ctx.fillStyle='#ecddad';ctx.textAlign='center';ctx.font='56px Georgia';ctx.fillText('G R A N D   H Ô T E L',512,88)
    ctx.font='27px Arial';ctx.fillText('M O N T E  -  C A R L O',512,143)
    ctx.strokeStyle='#b7915e';ctx.lineWidth=4;ctx.strokeRect(10,10,1004,156)
  })
  release.push(lobby)
  const marque=new T.MeshLambertMaterial({map:lobby})
  for(let index=-4;index<=4;index++){
    const yaw=sample.yaw+index*delta,rx=Math.cos(yaw),rz=Math.sin(yaw)
    const point={...sample,x:centerX+radius*rx,z:centerZ+radius*rz,yaw,rx,rz,grade:0,bank:0}
    plots.push([point,front+2.36,7.12,3.52])
    const band=(edge,level,width,height,tint,casts=false,material=structure)=>block(point,edge,level,0,width,height,span(edge+width/2)+.028,tint,0,0,casts,material)
    band(front+1.78,-3.04,11.48,7.29,index%2?0xc6bcaa:0xc9beac)
    band(front+3.89,10.26,7.87,20.31,cream,true)
    band(front-.12,2.54,.27,3.87,glaze,false,glass)
    for(const end of [-1,1]){
      const shift=end*span(front)*.24
      block(point,front-.31,2.53,shift,.117,3.88,.123,brass)
      block(point,front-.45,1.63,shift,.078,.095,1.69,brass)
    }
    band(front-1.83,4.63,4.37,.32,cream,true)
    band(front-4.06,4.56,.28,.65,navy)
    band(front-4.23,4.29,.074,.094,brass)
    if(index===0)decal(point,front-4.29,4.53,0,span(front-4.29)-.15,.79,marque,1)
    if(index!==0)piece(bronze,structure,point,front-3.29,2.41,0,.27,4.66,.27,brass)
    for(let floor=0;floor<5;floor++){
      const base=4.8+floor*3.11,balcony=front-2.7+floor*.127,width=span(balcony)
      band(front-.22,base+1.54,.42,2.93,glaze,false,glass)
      for(const pane of [-1,0,1])block(point,front-.48,base+1.49,pane*span(front-.44)*.302,.091,2.97,.091,navy)
      band((front+balcony)/2,base,front-balcony,.21,cream,true)
      band(balcony,base+.47,.12,.77,0x718fa3,false,glass)
      band(balcony,base+.96,.14,.077,cream)
      for(const post of [-2,-1,0,1])block(point,balcony,base+.51,post*width/4,.094,.89,.068,floor%2?0xd9d6cc:0xe6dfcc)
      block(point,(front+balcony)/2,base+1.44,width*.494,front-balcony,2.91,.086,cream)
      if((index*3+floor+12)%5===1){
        details.fans.place(point,balcony+.56,base+.118,width-1.06,1,0)
      }else if(detail){
        piece(bronze,structure,point,balcony+.94,base+.72,.71,.69,.065,.69,cream)
        block(point,balcony+.94,base+.407,.71,.087,.61,.083,brass)
        for(const side of [-1,1]){
          const place=.71+side*.77
          block(point,balcony+.94,base+.38,place,.55,.083,.49,navy)
          block(point,balcony+.94,base+.57,place+.27*side,.55,.57,.061,navy,0,side*.14)
          for(const leg of [-1,1])block(point,balcony+.94+leg*.21,base+.23,place,.06,.28,.47,steel)
        }
      }
    }
    band(front+2.7,20.45,10.24,.43,cream,true)
    band(front-2.39,20.64,.19,.67,brass)
    if(index%3===1)details.flag(point,front-1.74,20.71,0,4.41)
  }
}
function rainierPool(sample,wall,block,piece,decal,structure,release,shade,details,detail){
  const point={...sample,bank:0,grade:0},center=wall+13.92,blue=0x1a5686,sand=0xf4e5c8
  const tile=(across,up,ahead,width,height,span,color,roll=0,pitch=0,casts=false)=>block(point,center+across,up,ahead,width,height,span,color,roll,pitch,casts)
  tile(0,-2.94,0,26.46,6.27,60.38,sand)
  tile(0,.21,0,20,.13,50,0x177fa0)
  for(const end of [-1,1]){
    tile(10.17*end,.32,0,.34,.29,50.7,white)
    tile(0,.32,25.17*end,20.02,.29,.34,white)
    tile(10.56*end,.232,0,.19,.086,50.72,grey)
    tile(0,.231,25.56*end,20.93,.082,.19,grey)
    tile(13.11*end,.71,0,.149,1.24,60.21,blue)
    tile(13.11*end,1.39,0,.164,.092,60.21,white)
    for(let rib=-14;rib<=14;rib++)tile(13.11*end,.82,rib*2,.184,1.21,.078,steel)
  }
  const clock={value:0},water=new T.MeshStandardMaterial({color:0x62cfde,roughness:.21,metalness:.094})
  water.customProgramCacheKey=()=>'rainier-pool'
  water.onBeforeCompile=shader=>{
    shader.uniforms.rainierTime=clock
    shader.vertexShader='varying vec2 poolMeters;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      poolMeters=position.xy*vec2(20.,50.);`)
    shader.fragmentShader='varying vec2 poolMeters;\nuniform float rainierTime;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec2 poolWave=vec2(sin(dot(poolMeters,vec2(4.8,3.6))+rainierTime*1.5),cos(dot(poolMeters,vec2(-3.1,4.6))-rainierTime*1.23));
      vec2 floorPoint=poolMeters+.071*poolWave;
      float laneLine=abs(mod(floorPoint.x,2.5)-1.25);
      float stroke=min(max(laneLine-.106,abs(floorPoint.y)-23.01),max(laneLine-.51,abs(abs(floorPoint.y)-23.)-.095));
      float pen=max(.026,fwidth(stroke));
      diffuseColor.rgb*=mix(vec3(.17,.35,.62),vec3(1.),smoothstep(-pen,pen,stroke));
      diffuseColor.rgb+=vec3(.184,.23,.27)*pow(1.-min(1.,abs(poolWave.x+poolWave.y)),10.);`).replace('#include <normal_fragment_begin>',`#include <normal_fragment_begin>
      normal=normalize(normal+mat3(viewMatrix)*vec3(poolWave.x,0.,poolWave.y)*.078);`)
  }
  piece(new T.PlaneGeometry(),water,point,center,.343,0,20,50,1,0xffffff,0,0,-Math.PI/2)
  for(let lane=-3;lane<=3;lane++){
    tile(lane*2.5,.359,0,.079,.077,40,lane%2?0xf9c62a:blue)
    for(const end of [-1,1])tile(lane*2.5,.359,22.5*end,.079,.077,5,red)
  }
  for(let lane=0;lane<8;lane++){
    const edge=(lane-3.5)*2.5
    tile(edge,.56,25.87,.42,.8,.41,steel)
    tile(edge,.97,25.63,.83,.143,.83,blue,0,-.134)
  }
  for(const [across,height] of [[-6,1],[0,5],[6,3]]){
    const high=.343+height
    tile(across,(high+.21)/2,-27.23,.85,high-.21,.88,white,0,0,true)
    tile(across,high-.11,-25.12,1.69,.22,6.29,white,0,0,true)
    tile(across,high-.022,-23.53,1.31,.074,3.69,blue)
    for(const side of [-1,1]){
      const edge=across+side*.72
      tile(edge,high+.98,-26.29,.081,.084,3.78,steel)
      for(const shift of [-28.11,-26.13,-24.48])tile(edge,high+.46,shift,.084,1.09,.087,steel)
      tile(across+side*.369,(high+1.17)/2,-28.44,.078,high+.78,.079,steel)
    }
    for(let step=.44;step<high;step+=.289)tile(across,step,-28.44,.81,.053,.19,steel)
  }
  for(let unit=0;unit<7;unit++){
    const along=(unit-3)*6.61
    piece(shade,structure,point,center+11.71,2.56,along,1,1,1,unit%2?blue:white)
    tile(11.71,1.41,along,.081,2.47,.081,steel)
    for(const side of [-1,1]){
      const place=along+side*1.63
      tile(11.53,.54,place,1.41,.126,.65,white)
      tile(12.37,.78,place,.75,.13,.65,blue,.631)
      for(const leg of [11.12,12.01])tile(leg,.347,place,.083,.35,.58,steel)
    }
  }
  const flume=rainierFlumeGeometry(detail)
  const enamel=structure.clone()
  enamel.vertexColors=true
  const slide=rainierFlumeAcross
  piece(flume,enamel,point,center+slide,0,0,1,1,1,white,0,0,0,true)
  for(const {ahead,floor} of rainierFlumeSupports(detail)){
    const saddle=floor-.142,foot=.195,top=saddle-.059,height=top-foot
    tile(slide,saddle,ahead,1.14,.126,.188,steel)
    for(const side of [-1,1]){
      tile(slide+side*.461,foot+height/2,ahead,.108,height,.107,white)
      tile(slide+side*.461,foot+.023,ahead,.225,.055,.249,steel)
      if(detail){
        const braceRise=Math.min(.45,height*.57),inset=.21
        tile(slide+side*(.461-inset/2),top-braceRise/2,ahead,.064,Math.hypot(braceRise,inset),.072,steel,side*Math.atan2(inset,braceRise))
      }
    }
  }
  const launch=rainierFlumePoint(0),outlet=rainierFlumePoint(1)
  tile(slide,launch.floor-.12,launch.ahead-1.25,2.06,.24,2.52,blue,0,0,true)
  for(const side of [-1,1]){
    tile(-11.63+side*.94,3.31,-24.54,.19,6.21,.21,white)
    tile(-11.63+side*.937,7.24,-23.52,.094,.088,2.56,white)
    for(const offset of [-24.71,-23.42,-22.37])tile(-11.63+side*.937,6.73,offset,.094,1.11,.091,white)
    tile(-11.63+side*.83,4.57,-27.12,.078,7.54,.081,white,0,-.672)
    tile(-11.63+side*.83,.52,25.76,.143,.74,6.97,blue)
    for(let post=0;post<=4;post++)tile(-11.63+side*.83,1.05+.73*post,-29.46+1.17*post,.083,1.17+1.47*post,.076,white)
  }
  for(let stair=0;stair<24;stair++)tile(-11.63,.314+.251*stair,-29.34+.195*stair,1.66,.233,.212,grey)
  const runoutLength=29.255-outlet.ahead+.014
  tile(slide,rainierFlumeEnd-.0945,outlet.ahead-.014+runoutLength/2,1.56,.189,runoutLength,0x5fcae1)
  tile(-11.63,.52,29.22,1.77,.74,.12,blue)
  const sign=texture(1024,128,ctx=>{
    ctx.fillStyle='#17416a';ctx.fillRect(0,0,1024,128)
    ctx.fillStyle='#f6f1e5';ctx.font='bold 58px Arial';ctx.textAlign='center';ctx.fillText('STADE NAUTIQUE RAINIER III',512,79)
    ctx.fillStyle='#cd2038';ctx.fillRect(0,114,1024,14)
  })
  release.push(sign)
  tile(-13.18,1.84,0,.127,1.39,11.14,white)
  decal(point,center-13.26,1.84,0,11.07,1.37,new T.MeshLambertMaterial({map:sign}),1)
  details.flag(point,center-13.14,.21,8.28,5.47)
  return clock
}
function monteCarloPavement(scene,path,offset,release){
  const {track,get,step}=path,random=generator(90991)
  const map=texture(512,512,context=>{
    function ring(radius,shade,width){
      context.beginPath();context.arc(128,128,radius,0,Math.PI*2)
      context.lineWidth=width;context.strokeStyle=shade;context.stroke()
    }
    context.fillStyle='#222729';context.beginPath();context.arc(128,128,119,0,Math.PI*2);context.fill()
    ring(114,'#74716d',4);ring(105,'#090f11',9);ring(98,'#676967',5)
    context.save();context.translate(128,128);context.rotate(Math.PI/4)
    for(let row=-7;row<=7;row++)for(let col=-7;col<=7;col++){
      if(row*row+col*col>48)continue
      context.fillStyle='#151718';context.fillRect(13*col-4,13*row-2,9,9)
      context.fillStyle='#555654';context.fillRect(13*col-4,13*row-4,9,8)
      context.fillStyle='#888784';context.fillRect(13*col-4,13*row-4,9,2)
    }
    context.restore()
    for(const across of [45,191]){
      context.fillStyle='#0e1012';context.fillRect(across,112,18,32)
      context.fillStyle='#777875';context.fillRect(across,144,18,3)
    }
    context.fillStyle='#1c2023';context.fillRect(264,8,240,240)
    context.fillStyle='#5d6061';context.fillRect(270,14,228,228)
    for(let row=0;row<10;row++)for(let col=0;col<2;col++){
      const left=282+col*106,top=25+row*21
      context.fillStyle='#111417';context.fillRect(left,top,96,13)
      context.fillStyle='#91918f';context.fillRect(left,top+13,96,2)
    }
    context.fillStyle='#c7c5bd';context.fillRect(8,264,240,240)
    context.fillStyle='#101417';context.fillRect(264,264,240,240)
    context.fillStyle='#323436';context.fillRect(269,267,229,233)
    context.globalCompositeOperation='source-atop'
    for(let grain=0;grain<32000;grain++){
      context.fillStyle=grain%2?'#080a0e45':'#b6b3aa35'
      context.fillRect(random()*512,random()*512,1+random()*2,1+random()*2)
    }
    context.globalCompositeOperation='destination-out'
    for(let mark=0;mark<4300;mark++){
      const left=random()*256
      context.fillStyle=mark%2?'#0009':'#0006'
      context.fillRect(left,256+random()*256,1+random()*3,1+random()*(left<18||left>238?14:6))
    }
  })
  release.push(map)
  const positions=[],uv=[],colors=[],indices=[]
  function stamp(tile,station,lateral,width,length,opacity){
    const start=(station-length/2)/step,end=(station+length/2)/step
    const left=tile%2/2,base=tile<2?0.5:0
    for(let segment=Math.floor(start);segment<end;segment++){
      const first=get(segment),second=get(segment+1),index=positions.length/3
      const low=Math.max(start-segment,0),high=Math.min(end-segment,1)
      for(const ratio of [low,high])for(const edge of [-1,1]){
        const span=T.MathUtils.lerp(first.width,second.width,ratio)
        const across=(lateral+edge*width/2)*track.width/span
        const near=offset(first,across,0.009),far=offset(second,across,0.009)
        for(let axis=0;axis<3;axis++)positions.push(T.MathUtils.lerp(near[axis],far[axis],ratio))
        uv.push(left+(edge===-1?5:251)/512,base+(5+246*(segment+ratio-start)/(end-start))/512)
        colors.push(1,1,1,opacity)
      }
      indices.push(index,index+1,index+2,index+1,index+3,index+2)
    }
  }
  for(const side of [-1,1])for(let station=146+side*11;station<3160;station+=27+random()*13){
    const sample=get(Math.round(station/step))
    if(Math.abs(sample.curve)>0.032||station>1560&&station<1830)continue
    stamp(1,station,side*(sample.width-0.63),0.48,0.68,0.83)
    if(random()<0.27){
      const lateral=side*(sample.width-1.4-random()*1.2)
      stamp(3,station+4,lateral,1.03+random()*0.44,1.4+random()*1.8,0.39)
      stamp(0,station+4,lateral,0.75,0.75,0.91)
    }
  }
  for(const [start,end,lateral] of [[332,635,-0.94],[724,772,0],[957,1068,0.61],[1136,1197,0],[1508,1560,0.28],[1851,1996,-0.68],[2136,2290,0.48],[2954,3010,0]]){
    for(let station=start;station<=end;station+=9){
      if(random()<0.12)continue
      stamp(2,station,lateral,0.144,2.81,0.13+random()*0.21)
    }
  }
  for(const station of [258,705,939,1101,1484,2365,2921,3110]){
    const sample=get(Math.round(station/step)),extent=Math.floor(sample.width-1.15)
    for(let stripe=-extent;stripe<=extent;stripe++){
      const wear=1-0.59*Math.exp(-((Math.abs(stripe)-1)**2)/1.4)
      stamp(2,station,stripe,0.51,3.16,wear*(0.32+random()*0.28))
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,4))
  geometry.setIndex(indices);geometry.computeVertexNormals()
  const material=new T.MeshLambertMaterial({map,transparent:true,vertexColors:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
  const mesh=new T.Mesh(geometry,material)
  mesh.receiveShadow=true;mesh.renderOrder=-2;scene.add(mesh)
}
function marinaPromenade(scene,path,offset,wall,block,piece,structure,release,details){
  const {get,step,track}=path,random=generator(18519)
  const pavers=texture(512,512,ctx=>{
    ctx.fillStyle='#696865';ctx.fillRect(0,0,512,512)
    for(let row=0;row<16;row++)for(let col=-1;col<8;col++){
      const value=204+Math.floor(28*random())
      ctx.fillStyle=`rgb(${value+3},${value},${value-10})`
      ctx.fillRect(64*col+32*(row%2),32*row,63,31)
      ctx.fillStyle='#fffcf879';ctx.fillRect(64*col+32*(row%2),32*row,63,1)
    }
    for(let spot=0;spot<35000;spot++){
      ctx.fillStyle=spot%2?'#60463324':'#ffffff5a';ctx.fillRect(random()*512,random()*512,1+random(),1+random())
    }
  })
  pavers.wrapS=pavers.wrapT=T.RepeatWrapping;release.push(pavers)
  const positions=[],colors=[],indices=[],uv=[],tint=new T.Color()
  for(const side of [-1,1]){
    let previous
    const end=Math.round((side>0?flyerEnd:marinaEnd)/step)
    for(let index=Math.round(marinaStart/step);index<=end;index++){
      const point=get(index),outer=point.width+5.52
      const start=offset(point,wall*side,-.016)
      const section=[[outer,start[1]-point.y],[17,-.35,0x989997],[17.13,-.35,0x434b51],[17.13,-.26,0x676973],
        [17.62,-.26,0xfff4df],[18.13,-.27,0x767e7f],[22.62,-.36,0xd5d7d2],[23.12,-.37,0x727a7c],
        [26.41,-.44,0xfdf8ed],[27,-.445,0xb9b9b2],[27,-1.2,0x686f70]]
      if(previous)for(let band=1;band<section.length;band++){
        const first=positions.length/3
        tint.setHex(section[band][2])
        for(const row of [previous,{point,section,index}])for(const column of [band-1,band]){
          const [across,rise]=row.section[column],base=row.point
          positions.push(base.x+side*across*base.rx,base.y+rise,base.z+side*across*base.rz)
          colors.push(tint.r,tint.g,tint.b);uv.push((across-17)/4,row.index*step/4)
        }
        indices.push(first,first+1,first+2,first+1,first+3,first+2)
      }
      previous={point,section,index}
    }
  }
  const pavement=new T.BufferGeometry()
  pavement.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  pavement.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  pavement.setAttribute('uv',new T.Float32BufferAttribute(uv,2));pavement.setIndex(indices);pavement.computeVertexNormals()
  const promenade=new T.Mesh(pavement,new T.MeshLambertMaterial({vertexColors:true,map:pavers,side:T.DoubleSide}))
  promenade.receiveShadow=true;scene.add(promenade)
  const stems=new T.CylinderGeometry(.38,.56,1,9),leaves=new T.BufferGeometry(),vertices=[],faces=[],shades=[]
  for(let index=0;index<18;index++){
    const angle=index*2.4,reach=.66+.34*random(),rise=.31+.82*random()
    const blade=(ratio,shift,drop,brightness)=>{
      vertices.push(Math.sin(angle)*ratio*reach+Math.cos(angle)*shift,ratio*(rise-.83*ratio)-drop,Math.cos(angle)*ratio*reach-Math.sin(angle)*shift)
      shades.push(brightness,brightness,brightness*.88)
    }
    for(let pair=0;pair<12;pair++)for(const side of [-1,1]){
      const ratio=.087+pair*.072,span=.043+.123*Math.sin(ratio*Math.PI),base=vertices.length/3
      blade(ratio,0,0,.58);blade(ratio+.077,0,0,.81);blade(ratio+.081,side*span*.73,.016,1.3);blade(ratio+.146,side*span,.092,.83)
      faces.push(base,base+1,base+2,base+2,base+1,base+3)
    }
  }
  leaves.setAttribute('position',new T.Float32BufferAttribute(vertices,3));leaves.setAttribute('color',new T.Float32BufferAttribute(shades,3))
  leaves.setIndex(faces);leaves.computeVertexNormals();leaves.userData.drawDistance=295;leaves.userData.woodland=true
  const foliage=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true})
  const shrub=new T.IcosahedronGeometry(1,1)
  const timber=[0x855339,0xa77151,0x956749,0xb78560]
  for(const side of [-1,1])for(let station=3514+(side===1?0:15),unit=0;station<(side===1?4392:4470);station+=25+random()*9,unit++){
    const point={...get(Math.round(station/step)),width:track.width,bank:0}
    if(side*point.curve>.011)continue
    const edge=side*23.92,span=5.4+random()*2.84,height=5.7+random()*3.2
    details.contact(point,edge,-.381,0,3.46,span*1.49)
    block(point,edge,-.23,0,1.61,.52,span,0x868783)
    block(point,edge,.032,0,1.74,.157,span+.13,0xece8d9)
    block(point,edge,.124,0,1.46,.067,span-.2,0x46392e)
    for(let clump=0;clump<14;clump++){
      const ahead=(clump/13-.5)*(span-.77)
      piece(shrub,structure,point,edge+(random()-.5)*.69,.29,ahead,.51,.22+random()*.37,.48,clump%3?0x5a793e:0x839843,random()*3)
    }
    if(unit%4!==2){
      piece(stems,structure,point,edge,height/2,0,.339,height,.339,0x907b60,0,0,0,true)
      piece(stems,structure,point,edge,height-.37,0,.459,.84,.459,0x60663d)
      const spread=2.69+random()*.93
      piece(leaves,foliage,point,edge,height,0,spread,spread,spread,unit%2?0x527243:0x648148,random()*6)
    }
    const bench=side*24.16,forward=span*.5+2.46
    details.contact(point,bench,-.386,forward,1.61,4.09)
    for(const shift of [-1.06,1.06]){
      block(point,bench,-.17,forward+shift,.52,.43,.116,shadow)
      block(point,bench+side*.26,.198,forward+shift,.058,.82,.071,shadow,-side*.17)
    }
    for(let slat=0;slat<6;slat++)block(point,bench+side*(slat-2.5)*.093,.057,forward,.083,.058,2.68,timber[slat%4])
    for(let slat=0;slat<4;slat++)block(point,bench+side*(.248+slat*.019),.245+slat*.106,forward,.057,.096,2.68,timber[(slat+1)%4],-side*.17)
    if(unit%4===2){
      for(const sign of [-1,1]){
        block(point,bench,1.27,forward+sign*2.21,.145,3.53,.145,shadow)
        block(point,bench,2.85,forward+sign*2.21,3.97,.18,.136,steel,side*.087)
      }
      for(let rib=0;rib<13;rib++)block(point,bench+side*(rib-6)*.293,3.036+(rib-6)*.0255,forward,.241,.132,5.89,timber[rib%4],side*.087,0,true)
    }
    const post=side*26.41
    for(const sign of [-1,1]){
      piece(stems,structure,point,post,1.61,sign*6,.162,4.26,.162,shadow)
      block(point,post-side*.36,3.71,sign*6,.924,.111,.307,shadow)
      block(point,post-side*.55,3.64,sign*6,.468,.064,.245,0xfff7db)
    }
    for(let peg=-3;peg<=3;peg++)block(point,post,.112,peg*1.98,.079,1.14,.079,grey)
    for(const up of [-.196,.076,.345,.61])block(point,post,up,0,.084,up>.53?.079:.032,12.13,up>.53?0xd1cfc1:steel,0,point.grade)
    if(unit%3!==1){
      const clothes=[0xe1ddd2,0x385777,0xa8554b,0xa4bfc0,0x3e3936,0x8c7c66]
      for(let visitor=0;visitor<unit%4+1;visitor++){
        const across=20.75+random()*.65
        details.person(point,side*across,-.316,-3.8+visitor*.92,-side,clothes[(visitor+unit)%clothes.length],visitor%3)
      }
    }
  }
}
// Batches contain affine transforms in world coordinates. Keep Three's sphere
// union order because the resulting center also determines the LOD distances.
function batchSphere(mesh,scratch){
  const {geometry,instanceMatrix}=mesh
  if(!geometry.boundingSphere)geometry.computeBoundingSphere()
  const {center,radius}=geometry.boundingSphere
  const target=mesh.boundingSphere??=new T.Sphere()
  const transforms=instanceMatrix.array
  target.makeEmpty()
  for(let start=0;start<mesh.count*16;start+=16){
    const xx=transforms[start],xy=transforms[start+1],xz=transforms[start+2]
    const yx=transforms[start+4],yy=transforms[start+5],yz=transforms[start+6]
    const zx=transforms[start+8],zy=transforms[start+9],zz=transforms[start+10]
    scratch.center.set(
      xx*center.x+yx*center.y+zx*center.z+transforms[start+12],
      xy*center.x+yy*center.y+zy*center.z+transforms[start+13],
      xz*center.x+yz*center.y+zz*center.z+transforms[start+14]
    )
    scratch.radius=radius*Math.sqrt(Math.max(xx*xx+xy*xy+xz*xz,yx*yx+yy*yy+yz*yz,zx*zx+zy*zy+zz*zz))
    // Skip strictly interior spheres, preserving the normal union near tangency.
    const margin=target.radius-scratch.radius-.00001
    if(margin<=0||target.center.distanceToSquared(scratch.center)>margin*margin)target.union(scratch)
  }
}

// The shader finishes the tree-to-card blend at 105 + [0,10) metres.
// Test actual trunks before selecting a detailed tile. The 128 metre entry
// radius still includes the full 12 metre distance between LOD refreshes.
// Surveyed oaks use their own silhouettes and retain their original ranges.
function groveDetail(mesh,model,x,z){
  const limit=(128+(mesh.receiveShadow?model.userData.exitMargin:0))**2,poses=mesh.instanceMatrix.array
  // Hold every fold, root and twig at least 52 m from the driver even
  // immediately before the next 12 m update. Keep two-way hysteresis.
  const near=model.userData.near,full=(mesh.geometry===near?76:64)**2
  const row=mesh.layers.grove
  let shape=model
  if(row){
    row.x=x;row.z=z;row.revision=mesh.instanceMatrix.version
    row.begin=row.near=mesh.count
    row.end=row.last=0
  }
  for(let i=12,id=0;i<poses.length;i+=16,id++){
    const dx=poses[i]-x,dz=poses[i+2]-z
    const distance=dx*dx+dz*dz
    if(distance>=limit)continue
    if(distance<full){
      if(!row)return near
      shape=near
      if(!row.last)row.near=id
      row.last=id+1
    }else if(shape===model)shape=near.userData.grove
    if(row){
      if(!row.end)row.begin=id
      row.end=id+1
    }
  }
  return shape
}

function probeLayers(scene,batches,start,terraces,fans){
  const {register,beginFrame,probe}=venueVisibility(scene)
  const partition=groveWindows(scene,probe)
  const envelopes=new Map()
  // Each row of a flag is a chain anchored at x=0. In any gust its total
  // travel along all three axes is bounded by the original strip length.
  const flags=scene.userData.trackFlag?.shapes??[]
  for(const flag of flags){
    const {width,height}=flag.parameters
    const rise=height*.5+width
    envelopes.set(flag,new T.Box3(new T.Vector3(-width,-rise,-width),new T.Vector3(width,rise,width)))
  }
  function envelopeFor(geo){
    if(envelopes.has(geo))return envelopes.get(geo)
    const {seats,middle,crew,proxy,silhouette,woodland,near,pitTyre,distant,bleacher,broadcastCamera}=geo.userData
    let bounds
    if(crew||broadcastCamera)bounds=geo.boundingSphere.getBoundingBox(new T.Box3())
    else if(woodland&&near||pitTyre||distant||bleacher){
      const alternate=pitTyre??distant??bleacher??near
      if(!geo.boundingBox)geo.computeBoundingBox()
      if(!alternate.boundingBox)alternate.computeBoundingBox()
      bounds=geo.boundingBox.clone().union(alternate.boundingBox)
    }else if(seats||geo===terraces.terrace){
      if(!geo.boundingBox)geo.computeBoundingBox()
      bounds=geo.boundingBox.clone()
      const variants=seats?[middle,silhouette??proxy??fans.proxy]:[terraces.distant]
      for(const variant of variants){
        if(!variant)continue
        if(!variant.boundingBox)variant.computeBoundingBox()
        bounds.union(variant.boundingBox)
      }
      bounds.expandByVector(seats?new T.Vector3(1.35,.54,1.05):new T.Vector3(0,.43,.54))
    }
    envelopes.set(geo,bounds)
    return bounds
  }
  for(const {mesh,geo,mat} of batches){
    if(mesh.boundingSphere.radius<5||mesh.instanceMatrix.usage!==T.StaticDrawUsage)continue
    if(geo.attributes.position.usage!==T.StaticDrawUsage&&!envelopes.has(geo))continue
    const envelope=envelopeFor(geo)
    if(!envelope&&!geo.userData.woodland&&!mat.userData.staticPositions&&mat.onBeforeCompile!==T.Material.prototype.onBeforeCompile)continue
    // WebGL offset views change gl_InstanceID. Limit them to the known
    // transform-driven materials. The native path retains absolute IDs.
    const grove=geo.userData.near?.userData.grove
    const offsets=!!grove||geo.userData.seats||geo===terraces.terrace||
      geo.type==='BoxGeometry'&&(mat.onBeforeCompile===T.Material.prototype.onBeforeCompile||mat.userData.roof||mat.createNativeMaterial===nativePanels)
    register(mesh,envelope,offsets)
    if(grove&&mesh.count>=2)partition(mesh,geo.userData.near,grove)
    const {center,radius}=mesh.boundingSphere
    if(center.distanceToSquared(start)<(radius+470)**2){
      const deferred=scene.userData.fitWoodlandRoots&&(geo.userData.near||geo.userData.platformSupport)||scene.userData.fitTerraceSupports&&geo.userData.terraceSupport
      if(!deferred)mesh.layers.prepare()
      else mesh.layers.pending=true
    }
  }
  return beginFrame
}

export function surroundings(scene,path,offset,wall,settings={},wallRows=null){
  const {get,count,track,points,step}=path,random=generator(1801+track.index*1259)
  const weatherStands=weatherInputs.get(scene)?.stands
  const {sunOffset}=scene.userData
  if(sunOffset){
    const azimuth=-Math.atan2(sunOffset.z,sunOffset.x)
    scene.backgroundRotation.y=azimuth
    scene.environmentRotation.y=azimuth
  }
  const monza=track.id==='IT',shanghai=track.id==='CN',francorchamps=track.id==='BE',silverstone=track.id==='GB'
  const gulf=['BH','QA','AE'].includes(track.id),indy=['US4','US6'].includes(track.id),miami=track.id==='US2',austin=track.id==='US',singapore=track.id==='SG'
  const pitPlan=garagePlans[track.id],infield=pitSide(track.id)
  const pitCenter=pitPlan?.center,pitHalf=pitPlan?.half
  const maps=sceneryMaps()
  const {spectatorMaps,glazing,concreteMap,lensMap,darkLens,lensBloom}=maps
  const terraces=spectatorRows(track,settings.quality)
  const crowds=spectatorMaps.map(map=>terraces.prepare(map)),garageSites=[],structure=new T.MeshLambertMaterial({map:concreteMap})
  const glassScale=monza&&settings.wet?(settings.quality>=2?3:settings.quality>.8?2:1):1
  const roughnessMap=facadeRoughness(settings.wet,glassScale)
  const liveSuite=monza&&settings.quality>.8?{value:null}:null
  const glass=pitWindows(glazing,roughnessMap,liveSuite)
  if(settings.wet&&settings.quality>.8){
    glass.bumpMap=roughnessMap
    glass.bumpScale=.041
  }
  const crowd=crowds[0]
  const quad=new T.PlaneGeometry(),box=new T.BoxGeometry(),batches=[],materials=new Map()
  const bridgeSign=lit(null)
  const release=[roughnessMap]
  const castStone=settings.quality>.8?architecturalFinish(settings.wet,release):structure
  const roofMetal=settings.quality>.8&&!gulf?canopyMetal(settings.wet,release):structure
  let solar
  if(track.id==='IT3'){
    const cells=texture(384,512,context=>{
      const random=generator(312)
      context.fillStyle='#cfd4dc';context.fillRect(0,0,384,512)
      for(let row=0;row<8;row++)for(let col=0;col<6;col++){
        const left=col*63+4,top=row*63+5
        context.fillStyle=`hsl(${216+random()*11} 45% ${17+random()*8}%)`
        context.beginPath();context.roundRect(left,top,62,62,5);context.fill()
        context.fillStyle='#bcd1ea36'
        for(let contact=1;contact<30;contact++)context.fillRect(left+contact*2,top+2,.72,58)
        for(const lead of [12,32,52])context.fillRect(left,top+lead,62,1.6)
      }
    })
    release.push(cells)
    solar=new T.MeshStandardMaterial({map:cells,metalness:.29,roughness:settings.wet?.16:.28,envMapIntensity:.89})
    solar.userData.roof=true
  }
  const rainy=Symbol('rainy'),rainCrowds=[],crowdMaterials=new Set(crowds)
  function rainMaterial(index){
    if(!rainCrowds[index]){
      const variant=rainyStand(spectatorMaps[index],index)
      release.push(variant)
      rainCrowds[index]=terraces.prepare(variant,true)
      crowdMaterials.add(rainCrowds[index])
    }
    return rainCrowds[index]
  }
  const space=new VenueSpace(points)
  const widestWall=points.reduce((span,point)=>Math.max(span,(point.width??track.width)+5.52),wall)
  function clear(point,side,min){
    const [east,,south]=offset(point,side,0)
    return space.clear(east,south,min)
  }
  // Group procedural trees along the road. A world grid splits the two
  // shoulders at tile boundaries and joins unrelated legs of a hairpin.
  // Keep surveyed oaks and off-route trees on their original map tiles.
  const laguna=track.id==='US9',groves=new WeakMap()
  if(!track.desert&&!track.city&&!laguna){
    for(let i=0;i<points.length;i++)groves.set(points[i],.5+Math.floor(i*step/112))
  }
  const clearance=woodlandClearance(path)
  if(clearance)scene.userData.woodlandClearance=clearance
  const zero=new T.Vector3(),axis=new T.Vector3(0,1,0),scale=new T.Vector3()
  const matrix=new T.Matrix4(),qWorld=new T.Quaternion(),qLocal=new T.Quaternion()
  const rotation=new T.Euler(0,0,0,'YXZ'),palette=new Map()
  function instanceGroup(){
    return {chunks:[],count:0}
  }
  function nextChunk(group){
    const capacity=Math.min(128,Math.max(4,group.count))
    const chunk={data:new Float32Array(capacity*15),capacity,count:0}
    group.chunks.push(chunk)
    return chunk
  }
  // All transforms produced by piece() are affine, including banked ramps.
  // Stage only the four XYZ columns and the tint until the final LOD order is known.
  function stageInstance(chunk,transform,tint){
    const data=chunk.data,start=chunk.count*15
    for(let column=0;column<4;column++){
      const source=column*4,destination=start+column*3
      data[destination]=transform[source]
      data[destination+1]=transform[source+1]
      data[destination+2]=transform[source+2]
    }
    tint.toArray(data,start+12)
    chunk.count++
  }
  function appendInstances(group,transforms,colors,index){
    for(const {data,count} of group.chunks){
      for(let start=0;start<count*15;start+=15){
        const base=index*16
        for(let column=0;column<4;column++){
          const source=start+column*3,destination=base+column*4
          transforms[destination]=data[source]
          transforms[destination+1]=data[source+1]
          transforms[destination+2]=data[source+2]
        }
        transforms[base+15]=1
        colors[index*3]=data[start+12]
        colors[index*3+1]=data[start+13]
        colors[index*3+2]=data[start+14]
        index++
      }
    }
    group.chunks.length=0
    return index
  }
  const heading=new T.Quaternion()
  let canopyShadeCount=0,previousBatch=null,previousYaw=NaN
  function batchFor(geo,mat,casts,grandstand,tile){
    let shapes=materials.get(mat)
    if(!shapes){
      shapes=new Map()
      materials.set(mat,shapes)
    }
    let shapesByShadow=shapes.get(geo)
    if(!shapesByShadow){
      shapesByShadow=new Map()
      shapes.set(geo,shapesByShadow)
    }
    let cells=shapesByShadow.get(casts)
    if(!cells){
      cells=new Map()
      shapesByShadow.set(casts,cells)
    }
    // Named stands and numeric map tiles have disjoint keys. Preserve first-use
    // order separately because some atlas materials depend on gl_InstanceID.
    const cell=grandstand??tile
    let batch=cells.get(cell)
    if(!batch){
      batch={geo,mat,casts,grandstand,tile,items:instanceGroup(),fine:instanceGroup(),fasteners:instanceGroup()}
      cells.set(cell,batch)
      batches.push(batch)
    }
    return batch
  }
  function piece(geo,mat,point,east,height,forward,width,up,depth,color,rotY=0,rotZ=0,rotX=0,casts=false){
    const [worldX,worldY,worldZ]=offset(point,east,height)
    const pos=zero.set(worldX+point.rz*forward,worldY+point.grade*forward,worldZ-point.rx*forward)
    if(clearance&&geo.userData.crownRadius){
      const ratio=clearance(pos.x,pos.z)/(width*geo.userData.crownRadius)
      if(ratio<.63)return
      if(ratio<1){width*=ratio;depth*=ratio;up*=Math.sqrt(ratio)}
    }
    if(previousYaw!==point.yaw){
      previousYaw=point.yaw
      heading.setFromAxisAngle(axis,-previousYaw)
    }
    const orientation=rotY||rotZ||rotX?qWorld.multiplyQuaternions(heading,qLocal.setFromEuler(rotation.set(rotX,rotY,rotZ))):heading
    matrix.compose(pos,orientation,scale.set(width,up,depth))
    if(point.ramp&&(geo===box||geo.type==='PlaneGeometry'||geo.name==='monza-balcony'||geo.userData.grounded)){
      const basis=matrix.elements
      for(let column=0;column<12;column+=4)basis[column+1]+=point.grade*(point.rz*basis[column]-point.rx*basis[column+2])
    }
    const stride=geo.userData.wingGallery?64:geo.userData.pitTyre&&!monza?32:geo.userData.woodland||geo.userData.seats||geo.userData.crew||geo.userData.bleacher||geo.userData.distant||monza&&geo.userData.broadcastCamera?128:mat===structure||mat===castStone||geo.userData.terraceBanner?256:crowdMaterials.has(mat)?(track.id==='US8'?144:288):mat===glass||mat.userData.district||mat.userData.roof?384:0
    const grandstand=point.terraceGroup??(geo===box?point.grandstand??null:null)
    const grove=geo.userData.woodland&&geo.userData.near?.attributes.hasProjection?.array[0]===1?groves.get(point):undefined
    const tile=grove!==undefined?grove:grandstand===null&&stride?Math.floor(worldX/stride)*30000+Math.floor(worldZ/stride):0
    let batch=previousBatch
    if(!batch||batch.mat!==mat||batch.geo!==geo||batch.tile!==tile||batch.casts!==casts||batch.grandstand!==grandstand){
      batch=batchFor(geo,mat,casts,grandstand,tile)
      previousBatch=batch
    }
    const slender=mat===structure&&!casts&&Number(width<0.112)+Number(up<0.112)+Number(depth<0.112)>=2
    const group=point.closeTrim||slender&&Math.max(width,up,depth)<.29?batch.fasteners:slender?batch.fine:batch.items
    let tint=color
    if(!color?.isColor){
      tint=palette.get(color)
      if(!tint){
        tint=new T.Color(color)
        palette.set(color,tint)
      }
    }
    let chunk=group.chunks[group.chunks.length-1]
    if(!chunk||chunk.count===chunk.capacity)chunk=nextChunk(group)
    stageInstance(chunk,matrix.elements,tint)
    if(shanghai&&point.photoWing&&(geo===box||geo===point.photoWing)){
      (group.photoInstances??=[]).push(group.count)
    }
    group.count++
  }
  function block(point,east,up,forward,width,height,depth,color,rotZ=0,rotX=0,casts=false,mat=structure){
    if(mat===structure&&width*height*depth>2.4&&(color===concrete||color===0x878b8b))mat=castStone
    piece(box,mat,point,east,up,forward,width,height,depth,color,0,rotZ,rotX,casts)
  }
  function crowdVariation(){
    return {index:Math.floor(random()*crowds.length),shade:.49+.2*random(),shift:(random()-.5)*.18}
  }
  function decal(point,east,up,forward,width,height,mat,side,shade=0xffffff,tilt=0){
    if(mat===crowd||mat===rainy){
      const variation=crowdVariation()
      mat=mat===rainy?rainMaterial(variation.index):crowds[variation.index]
      shade=new T.Color(shade).multiplyScalar(variation.shade)
      forward+=variation.shift
      if(monza){
        const scale=1+variation.shift*.74
        up+=height*(scale-1)*.5
        height*=scale
      }
    }
    piece(crowdMaterials.has(mat)?terraces.terrace:quad,mat,point,east,up,forward,width,height,1,shade,-side*Math.PI/2,0,tilt)
  }
  const trees=!track.desert&&!track.city?woodland(track,wall,piece,clear,settings.wet,path):null
  const landmarkZone=waterfront(track,path)?.reserved
  const treeline=landmarkZone?(point,side,dist)=>{
    const [east,,south]=offset(point,side*dist,0)
    if(!landmarkZone(east,south))trees.plant(point,side,dist)
  }:trees?.plant
  const daytona=track.id==='US7',glen=track.id==='US5',monaco=track.id==='MC'
  const martinsville=track.id==='US8'
  const nordschleife=track.id==='DE2',lemans=track.id==='FR',hasGantry=!daytona&&!nordschleife&&!martinsville&&!laguna
  const gantryStation=monza?66:36
  const gantry=laguna?{...pitStation(27.9,4),rx:get(0).rx,rz:get(0).rz,yaw:get(0).yaw,grade:0}:get(Math.round(gantryStation/step))
  const lampMount=monza?{...gantry,grade:0,width:track.width}:gantry
  const updateTiming=hasGantry||laguna?timingPanels(lampMount,block,piece,release):null
  const boardPoint=get(Math.round((gantryStation+21)/step))
  const updateBoard=hasGantry&&Math.abs(boardPoint.curve)<.002?pitBoard(boardPoint,infield,wall-railInset(boardPoint,infield),block,piece,box,structure,quad,release,monza):null
  const updateHands=['IT','BE','GB','IT2','FR3','DE','DE3'].includes(track.id)?lapChronograph(scene,gantry,wall,block,release,monza,settings.quality>.8):null
  const updateClock=track.id==='FR'?enduranceClock(get(0),wall+13.56,block,decal,release):null
  const startSign=gantryFace(track,release,bridgeSign)
  let light,halo,unlit
  const startLampBatches=[]
  if(hasGantry||laguna){
  const gantryPipe=new T.CylinderGeometry(0.5,0.5,1,monza?6:7)
  if(laguna){
    for(const side of [-1,1]){
      for(const distance of [2.34,3.68,6.31,8.96]){
        const across=side*distance
        block(gantry,across,6.88,0,.126,.56,.164,steel)
        block(gantry,across,6.95,0,.27,.113,.43,grey)
      }
    }
  }else{
  const walkway=wall+0.41
  const lightStrip=new T.MeshBasicMaterial({color:0xe8f6ff})
  for(const side of [-1,1]){
    block(gantry,side*(wall+0.41),3.89,0,0.52,7.88,1.12,grey,0,0,true)
    for(const shift of [-0.52,0.52])block(gantry,side*(wall+0.41),3.89,shift,0.28,7.92,0.14,white)
    for(let segment=0;segment<9;segment++)block(gantry,side*(wall+0.41),segment*0.78+0.36,0,0.17,1.39,0.089,concrete,0,segment%2?0.93:-0.93)
    for(const axis of [-1,1]){
      const anchor=side*walkway+axis*0.32
      piece(gantryPipe,structure,gantry,anchor,3.51,-0.68,0.117,7.26,0.117,steel)
      for(const level of [0.65,3.59,6.6])block(gantry,anchor,level,-0.69,0.178,0.32,0.19,0x434c58)
    }
    for(const level of [7.01,7.51,7.95,8.39])block(gantry,side*(walkway-0.45),level,-0.574,0.073,0.067,0.084,grey)
    block(gantry,side*(walkway-0.91),6.05,0.23,0.172,2.86,0.17,steel,-side*0.74)
    block(gantry,side*(walkway-1.44),6.33,0.35,0.13,3.44,0.13,grey,-side*1.34)
    for(const along of [-0.44,0.13,0.71,1.26])block(gantry,side*walkway,9.29,along,0.057,1.19,0.052,white)
    block(gantry,side*walkway,9.88,0.35,0.059,0.076,1.88,white)
    for(let segment=0;segment<8;segment++){
      const across=side*(segment+0.5)*walkway/8
      block(gantry,across,7.79,1.04,0.091,Math.hypot(walkway/8,1.88),0.087,steel,(segment%2?1:-1)*Math.atan(walkway/8/1.88))
      block(gantry,across,9.29,1.29,0.056,1.19,0.057,white)
      if(segment%2===1){
        block(gantry,across,6.76,-0.33,1.19,0.169,0.32,shadow)
        block(gantry,across,6.666,-0.35,1.09,0.038,0.241,white,0,0,false,lightStrip)
      }
    }
  }
  for(const line of [-0.55,1.29]){
    block(gantry,0,9.17,line,2*walkway,0.046,0.057,white)
    block(gantry,0,9.88,line,2*walkway,0.063,0.071,white)
  }
  block(gantry,0,7.83,0,wall*2+1.38,2.03,1.07,grey,0,0,true)
  decal(gantry,0,7.83,-0.556,wall*2+1.38,2.03,startSign,0)
  if(indy||track.id==='JP'||track.id==='GB'||monza){
    const trim=indy?0x193455:monza?0x325746:0x252f3a
    const beam=(first,last,width,color)=>{
      const run=last[0]-first[0],rise=last[1]-first[1]
      block(gantry,first[0]+run*.5,first[1]+rise*.5,.46,Math.hypot(run,rise),width,.19,color,Math.atan2(rise,run))
    }
    for(const side of [-1,1]){
      const post=side*walkway
      block(gantry,post,4.53,-.84,.69,4.22,.26,trim,0,0,true)
      block(gantry,post,2.09,-.82,.75,.52,.35,white)
      if(track.id==='GB'){
        beam([post,5.47],[side*(walkway-3.71),8.77],.44,white)
        beam([post,9.02],[side*(walkway-4.51),11.06],.26,red)
        beam([side*(walkway-4.51),11.06],[side*1.05,8.83],.147,steel)
      }else if(indy){
        for(let stripe=0;stripe<5;stripe++)block(gantry,post,3.17+stripe*.52,-.99,.69,.24,.081,stripe===2?red:white)
        block(gantry,post,10.45,.35,.174,3.4,.175,white)
        for(const edge of [-1,1])beam([post,11.79],[side*walkway*.61+edge*1.68,8.97],.057,steel)
      }else if(track.id==='JP'){
        beam([post,5.09],[post-side*2.92,8.9],.36,white)
        block(gantry,post,3.51,-.998,.693,.81,.12,red)
        block(gantry,post,6.18,-.998,.693,.59,.12,white)
      }else{
        for(const [tier,color] of [0x117844,white,red].entries())block(gantry,post,3.34+.52*tier,-.998,.702,.52,.12,color)
        beam([post,6.21],[0,10.67],.084,steel)
      }
    }
    if(monza)block(gantry,0,9.81,.46,.16,1.77,.19,grey)
  }
  for(const height of [6.81,8.85])block(gantry,0,height,0.37,wall*2+1.38,0.074,1.91,steel)
  for(let col=-12;col<=12;col++)block(gantry,col*walkway/12,9.31,-0.551,0.047,1.17,0.044,steel)
  const grating=texture(64,64,context=>{
    context.fillStyle='#434d55';context.fillRect(0,0,64,64)
    for(let line=0;line<64;line+=8){
      context.fillStyle='#75838e';context.fillRect(line,0,3,64)
      context.fillStyle='#afbac1';context.fillRect(line,0,1,64)
      context.fillStyle='#899298';context.fillRect(0,line,64,2)
    }
  })
  grating.wrapS=grating.wrapT=T.RepeatWrapping
  grating.repeat.set(Math.round(walkway*3.6),2)
  release.push(grating)
  const steelDeck=new T.MeshLambertMaterial({map:grating})
  piece(quad,steelDeck,gantry,0,8.896,.36,walkway*2-.33,1.76,1,0xffffff,0,0,-Math.PI/2)
  for(const shift of [-.51,1.23])block(gantry,0,8.97,shift,walkway*2,.14,.058,0x8d989c)
  for(let post=-11;post<=11;post++){
    const lateral=post*walkway/12
    block(gantry,lateral,9.32,1.28,.047,1.17,.047,steel)
    block(gantry,lateral,7.82,.596,.059,1.98,.091,steel)
    block(gantry,lateral,7.38,1.08,.079,1.32,.068,grey,0,.687)
  }
  const ladderGuard=new T.TorusGeometry(.471,.024,5,14,Math.PI)
  for(const side of [-1,1]){
    const across=side*walkway
    for(let step=0;step<8;step++)piece(ladderGuard,structure,gantry,across,2.85+step*.84,-.694,1,1,1,steel,0,0,Math.PI/2)
    for(const angle of [0,Math.PI/4,Math.PI/2,Math.PI*.75,Math.PI]){
      block(gantry,across+Math.cos(angle)*.471,5.79,-.694-Math.sin(angle)*.471,.047,5.92,.039,grey)
    }
    for(const rail of [-1,1])block(gantry,across+rail*.318,9.1,-.68,.081,1.48,.067,steel)
    if(monza){
      block(gantry,across-side*.144,8.849,-.317,.984,.09,.937,grey)
      for(const rail of [-1,1]){
        const edge=across+rail*.318
        block(gantry,edge,8.8,-.296,.098,.151,1.14,steel)
        block(gantry,edge,8.481,-.364,.089,Math.hypot(.67,.61),.083,grey,0,-Math.atan2(.61,.67))
        block(gantry,edge,9.813,.046,.067,.071,1.52,white)
        block(gantry,edge,9.332,.778,.068,1.051,.072,white)
        if(settings.quality>.8)for(const rise of [3.03,4.71,6.39,8.07]){
          block(gantry,edge,rise,-.601,.167,.094,.254,steel)
          block(gantry,edge,rise,-.745,.058,.059,.042,white)
        }
      }
    }
  }
  if(monza&&settings.quality>.8)for(let post=-10;post<=10;post+=2){
    const across=post*walkway/12
    block(gantry,across,8.758,.378,.135,.128,1.838,0x424d56)
    block(gantry,across,8.687,.378,.211,.032,1.836,steel)
    block(gantry,across,9.18,-.591,.191,.089,.042,grey)
  }
  }
  light=new T.MeshBasicMaterial({map:lensMap,color:0xff7f61,toneMapped:false})
  halo=new T.MeshBasicMaterial({map:lensBloom,transparent:true,opacity:settings.wet?.44:.65,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false})
  if(settings.race)unlit=new T.MeshBasicMaterial({map:darkLens,toneMapped:false})
  const closeLamps=settings.quality>.8
  const segments=closeLamps?48:24
  const disc=new T.CircleGeometry(0.225,segments)
  const rim=monza&&closeLamps?signalBezel(segments):new T.RingGeometry(monza?.224:.228,monza?.263:.255,segments)
  const visor=monza&&closeLamps?signalVisor():new T.CylinderGeometry(0.26,0.26,0.27,18,1,true,Math.PI/2,Math.PI)
  const collar=monza?new T.CylinderGeometry(.26,.26,.022,segments,1,true):null
  if(monza){
    disc.name='monza-start-lights';visor.name='monza-start-visors'
    rim.name='monza-start-rims';collar.name='monza-start-collars'
    halo.name='monza-start-glow'
  }
  const housing=monza&&closeLamps?new T.MeshStandardMaterial({side:T.DoubleSide,roughness:settings.wet?.31:.48,metalness:.33}):new T.MeshLambertMaterial({side:T.DoubleSide})
  const optic=closeLamps?new T.SphereGeometry(1,segments,7,0,2*Math.PI,0,Math.PI/2):null
  const polycarbonate=closeLamps?new T.MeshStandardMaterial({transparent:true,opacity:.16,roughness:settings.wet?.13:.22,metalness:.14,envMapIntensity:1.13,depthWrite:false}):null
  const aluminum=closeLamps?new T.MeshStandardMaterial({roughness:.32,metalness:.71,envMapIntensity:.89}):housing
  block(gantry,0,6.19,-0.05,4.91,0.41,0.37,0x20252b)
  for(const side of [-1,1]){
    block(gantry,side*2.34,6.26,-0.024,0.13,1.14,0.35,steel)
    block(gantry,side*2.34,6.48,-0.024,1.12,0.064,0.17,grey,side*0.62)
    if(!laguna)for(let rung=0;rung<(monza?24:17);rung++)block(gantry,side*(wall+0.41),1.13+rung*0.33,-0.643,0.56,0.041,0.08,steel)
  }
  const centerColumn=(gridSignalColumns-1)/2
  for(let col=-centerColumn;col<=centerColumn;col++){
    const east=col*0.814
    block(lampMount,east,6.06,-0.18,0.733,1.46,0.73,0x111a21,0,0,true)
    if(monza&&closeLamps){
      block(lampMount,east,6.08,-.556,.682,1.364,.05,0x39424a,0,0,false,housing)
      for(const side of [-1,1]){
        block(lampMount,east+.336*side,6.08,-.58,.012,1.36,.014,0x748089)
        for(const level of [6.055,6.747,5.413])block(lampMount,east+.163*side,level,-.58,.33,.016,.013,0x616e79)
      }
      for(const level of [5.73,6.38]){
        block(lampMount,east-.333,level,-.582,.053,.171,.016,grey)
        piece(gantryPipe,structure,lampMount,east-.349,level,-.585,.039,.19,.039,0x40474e)
        for(const end of [-1,1])piece(gantryPipe,structure,lampMount,east-.349,level+end*.066,-.585,.044,.051,.044,0x78848a)
        block(lampMount,east+.339,level,-.56,.047,.132,.077,0x57616b)
        block(lampMount,east+.332,level,-.602,.029,.087,.012,0x929da0)
      }
      for(const side of [-1,1]){
        block(lampMount,east+side*.298,6.645,.389,.066,.33,.072,0x666f76)
        block(lampMount,east+side*.298,6.512,.269,.074,.053,.281,steel)
      }
    }else block(lampMount,east,6.08,-0.556,0.682,1.364,0.05,0x20252a)
    for(const level of [5.73,6.38]){
      piece(disc,light,lampMount,east,level,-0.596,1,1,1,0xffffff)
      // Lit instances run left to right. The unlit batch runs in reverse so
      // both can use prefixes and every lens draws only once.
      if(unlit)piece(disc,unlit,lampMount,-east,level,-0.596,1,1,1,0xffffff)
      piece(rim,aluminum,lampMount,east,level,monza?-.597:-.594,1,1,1,0x65717b)
      if(monza){
        piece(collar,housing,lampMount,east,level,-.586,1,1,1,0x121922,0,0,Math.PI/2)
        block(lampMount,east,level,.324,.089,.074,.148,steel)
      }
      if(closeLamps)piece(optic,polycarbonate,lampMount,east,level,-.599,.226,.053,.226,0xd9e4e9,0,0,Math.PI/2)
      piece(visor,housing,lampMount,east,level,monza?-.732:-.723,1,1,1,monza&&closeLamps?0x293039:0x151b22,0,0,Math.PI/2)
      piece(quad,halo,lampMount,east,level,-.678,.94,.94,1,0xffffff)
      for(const side of [-1,1])for(const corner of [-1,1]){
        const across=east+side*.287,height=level+corner*.252
        piece(gantryPipe,structure,lampMount,across,height,-.579,.042,.062,.042,steel,0,0,Math.PI/2)
        if(monza&&closeLamps){
          piece(gantryPipe,structure,lampMount,across,height,-.585,.068,.012,.068,grey,0,0,Math.PI/2)
          piece(gantryPipe,structure,lampMount,across,height,-.61,.021,.003,.021,0x222930,0,0,Math.PI/2)
        }
      }
      block(lampMount,east,level,.224,.53,.45,.105,shadow)
      for(let slot=-3;slot<=3;slot++)block(lampMount,east,level+slot*.051,.288,.38,.025,.046,0x151b22)
    }
    block(lampMount,east,6.09,.405,.081,1.4,.075,shadow)
    if(closeLamps){
      block(lampMount,east,6.72,.446,.221,.172,.132,0x212c34)
      block(lampMount,east,5.78,.442,.18,.114,.122,0x1a2329)
      for(const shift of [-.19,.19]){
        piece(gantryPipe,structure,lampMount,east+shift,6.29,.342,.029,.83,.029,0x191b20)
        for(const clamp of [5.96,6.46])block(lampMount,east+shift,clamp,monza?.298:.337,.06,.047,monza?.102:.11,steel)
      }
    }
    for(const side of [-1,1])block(lampMount,east+side*.286,6.52,.27,.073,.64,.105,grey)
  }
  if(closeLamps){
    const bracket=new T.TorusGeometry(.089,.014,6,12,Math.PI)
    for(const side of [-1,1]){
      const panel=side*3.04
      block(lampMount,panel,6.21,.071,.69,1.11,.49,0x4b555b,0,0,true)
      block(lampMount,panel,6.25,-.187,.58,.79,.05,0x272e33)
      if(monza){
        block(lampMount,panel,6.776,.071,.737,.072,.524,steel)
        block(lampMount,panel,6.609,-.289,.632,.029,.208,0x606f76)
        for(const line of [-.255,.255]){
          const edge=panel+line
          block(lampMount,edge,6.712,.303,.093,.185,.089,grey)
          block(lampMount,edge,6.602,.381,.056,.258,.169,steel)
          for(const height of [5.893,6.562])piece(gantryPipe,structure,lampMount,edge,height,-.217,.031,.026,.031,steel,0,0,Math.PI/2)
        }
        for(let slot=0;slot<6;slot++)block(lampMount,panel,5.946+slot*.032,-.214,.387,.015,.019,0x11191f)
      }
      for(const shift of [-.14,.14]){
        const across=panel+shift
        piece(gantryPipe,aluminum,lampMount,across,6.31,-.245,.179,.22,.178,0x586066,0,0,Math.PI/2)
        if(monza){
          for(const offset of [-.309,-.328])piece(gantryPipe,aluminum,lampMount,across,6.31,offset,.193,.009,.193,0x202c39,0,0,Math.PI/2)
          piece(gantryPipe,aluminum,lampMount,across,6.31,-.359,.157,.014,.157,0x0b1118,0,0,Math.PI/2)
          piece(gantryPipe,aluminum,lampMount,across,6.31,-.368,.108,.013,.108,0x28445b,0,0,Math.PI/2)
          piece(gantryPipe,aluminum,lampMount,across,6.31,-.376,.073,.012,.073,0x090d11,0,0,Math.PI/2)
        }
        piece(optic,polycarbonate,lampMount,across,6.31,-.354,.078,.062,.078,0x779ab2,0,0,Math.PI/2)
        piece(bracket,structure,lampMount,across,monza?5.66:5.85,.22,1,1,1,shadow,0,Math.PI)
      }
      for(const level of [6.63,6.71])block(lampMount,side*(monza?2.526:2.34),level,.453,5.06,.036,.032,0x20282c)
      for(let mount=0;mount<6;mount++)block(lampMount,side*(.42+mount*.81),monza?6.702:6.66,.461,.036,monza?.203:.137,.077,steel)
    }
  }
  }
  const moduleStep=Math.max(1,Math.round(12/step)),bay=moduleStep*step
  const galleries=shanghai?[-9.5*bay,10.5*bay]:[]
  const details=paddock({block,box,piece,decal,crowdVariation,structure,glass,roofMetal,crowd,rainy,release,wall,bay,monza,track,wet:settings.wet,detail:settings.quality>.8,singleBay:miami||laguna||track.id==='CA'||track.id==='ZA'||!!pitPlan})
  if(liveSuite)liveSuite.value=details.screenFace.map
  terraces.bind(details.fans)
  scene.userData.trackFlag=details.cloth
  let exitSign
  const suzuka=track.id==='JP',zandvoort=track.id==='NL'
  const madrid=track.id==='ES2'
  const hungarian=track.id==='HU'
  const hungarianGates=hungarian?pitPlan.gaps.map(last=>{
    const map=texture(768,128,context=>{
      context.fillStyle='#192731';context.fillRect(0,0,768,128)
      context.fillStyle='#a72436';context.fillRect(0,0,768,8)
      context.fillStyle='#2d8762';context.fillRect(0,120,768,8)
      context.fillStyle='#f2f4f2';context.font='bold 57px Arial';context.textAlign='center'
      context.fillText(`${String(last+1).padStart(2,'0')}   ←    BOXUTCA    →   ${String(last).padStart(2,'0')}`,384,85,724)
    })
    release.push(map)
    return lit(map)
  }):null
  function budapestSuite(point,front,pitch,passage){
    const edge=front-4.96,graphite=0x33404b
    block(point,edge+.14,11.91,0,.41,.58,pitch+.067,graphite)
    block(point,edge-.41,12.09,0,1.29,.164,pitch+.042,white,.064,0,true,roofMetal)
    block(point,edge-1.038,12.056,0,.121,.224,pitch+.053,graphite)
    for(const level of [5.59,9.03]){
      block(point,edge+.41,level,0,.094,1.12,pitch-.148,0x89a8b2,0,0,false,glass)
      block(point,edge+.39,level+.574,0,.143,.079,pitch,white)
    }
    if(passage<0){
      for(const direction of [-1,1]){
        const along=direction*(pitch/2-.197)
        block(point,edge+.81,10.06,along,1.71,3.33,.172,graphite,.18)
        block(point,edge+.19,10.1,along,.35,3.39,.117,white,.18)
      }
      return
    }
    block(point,edge+.12,8.15,0,.51,7.32,pitch,graphite,0,0,true)
    for(let slat=0;slat<17;slat++){
      const shift=(slat-8)*pitch/17
      block(point,edge-.21,8.15,shift,.21,7.27,.123,slat%4?steel:white)
    }
    block(point,edge-.34,7.91,0,.21,1.08,pitch,graphite)
    decal(point,edge-.46,7.91,0,pitch-.18,.99,hungarianGates[passage],1)
    for(const direction of [-1,1]){
      const along=direction*(pitch/2-.231)
      block(point,front-.38,2.19,along,.43,4.4,.37,graphite)
      for(const [stripe,color] of [0x2d8762,white,red].entries())block(point,front-.61,1.06+.25*stripe,along,.057,.25,.37,color)
    }
  }
  const madridSigns=madrid?['1A','1B','1C','12A','12B','12C'].map((code,index)=>{
    const map=texture(1024,128,context=>{
      context.fillStyle='#7c192a';context.fillRect(0,0,1024,128)
      context.fillStyle='#e5ac41';context.fillRect(0,109,1024,6)
      context.fillStyle='#faf4da';context.font='900 78px Arial';context.textAlign='center'
      context.fillText(code+'   '+(index<3?'RECTA PRINCIPAL':'LA MONUMENTAL'),512,88,941)
    })
    release.push(map)
    return lit(map)
  }):null
  function madridRoof(point,front,rear,top,span){
    const end=rear+2.3,width=end-front,height=top+4.7,slope=.086,tilt=Math.atan(slope)
    const rise=edge=>height+(end-edge)*slope
    const panels=Math.ceil(width/6),pitch=width/panels
    for(let panel=0;panel<panels;panel++){
      const edge=front+(panel+.5)*pitch,depth=span(edge+pitch/2)
      block(point,-edge,rise(edge),0,pitch/Math.cos(tilt)+.072,.214,depth+.083,white,tilt,0,true,roofMetal)
      block(point,-edge,rise(edge)-.268,0,.13,.33,span(edge)+.077,steel,tilt)
    }
    for(const shift of [-.25,.25]){
      const along=shift*span(front),post=end-.84
      block(point,-post,(height-2.7)/2,along,.44,height+2.7,.41,steel,0,0,true)
      block(point,-(front+end)/2,rise((front+end)/2)-.53,along,width/Math.cos(tilt),.31,.24,steel,tilt)
      const reach=width*.71,lift=reach*slope+2.8
      block(point,-post+reach/2,rise(post)-3.35+lift/2,along,Math.hypot(reach,lift),.193,.178,0x922b39,Math.atan2(lift,reach))
      for(let brace=1;brace<4;brace++){
        const edge=post-brace*reach/4,gap=2.8*(1-brace/4)
        block(point,-edge,rise(edge)-.53-gap/2,along,.117,gap,.116,steel)
      }
    }
    block(point,-front,rise(front)-.31,0,.23,.872,span(front)+.078,0x922b39)
    block(point,-front+.14,rise(front)-.52,0,.067,.189,span(front)+.083,0xe3a932)
    for(const shift of [-1,0,1])block(point,-front-.62,rise(front)-.48,shift*span(front)/3,.37,.24,2.81,white)
    return rise(rear)
  }
  const suzukaSigns=suzuka?[1,2].map(tier=>{
    const map=texture(768,192,context=>{
      context.fillStyle='#182c45';context.fillRect(0,0,768,192)
      context.fillStyle=tier===2?'#15538a':'#bb2331';context.fillRect(0,0,227,192)
      context.fillStyle='#ffffff';context.font='bold 128px Arial';context.fillText(`V${tier}`,28,144)
      context.font='bold 44px Arial';context.fillText('SUZUKA CIRCUIT',265,80,455)
      context.font='bold 39px "Yu Gothic", Arial';context.fillText(tier===2?'上段   UPPER TIER':'下段   LOWER TIER',265,144,454)
    })
    release.push(map)
    return lit(map)
  }):null
  const upperAisleSign=suzuka||austin||indy?texture(512,128,context=>{
    context.fillStyle='#126247';context.fillRect(0,0,512,128)
    context.strokeStyle='#d4fbee';context.lineWidth=4;context.strokeRect(5,5,502,118)
    context.lineWidth=12;context.beginPath();context.moveTo(413,30);context.lineTo(413,96)
    context.moveTo(380,62);context.lineTo(413,96);context.lineTo(446,62);context.stroke()
    context.fillStyle='#ecfef7';context.font='bold 64px "Yu Gothic", Arial'
    context.fillText(suzuka?'出口  EXIT':'EXIT',37,87,313)
  }):null
  const upperExit=upperAisleSign?new T.MeshBasicMaterial({map:upperAisleSign}):null
  const stairLamp=upperAisleSign?new T.MeshBasicMaterial({color:0xf7db91}):null
  if(upperAisleSign)release.push(upperAisleSign)
  function upperStairs(point,side,first,level,stepSize,rise,rows,span,center){
    const axis=distance=>side*(wall+distance),run=(rows-1)*stepSize,height=(rows-1)*rise
    for(const direction of [-1,1]){
      const edge=center+direction*(span/2+.04),light=center+direction*(span/2-.056)
      block(point,axis(first+run/2),level+height/2+1.39,edge,Math.hypot(run,height)+.44,.058,.072,white,side*Math.atan2(rise,stepSize))
      for(let row=0;row<rows;row++){
        const across=first+row*stepSize,up=level+row*rise
        if(row%3===0)block(point,axis(across),up+.831,edge,.065,1.15,.069,steel)
        if(settings.quality>.8){
          block(point,axis(across-.04),up+rise*.81,light,.053,.061,.124,white,0,0,false,stairLamp)
          block(point,axis(across-stepSize*.5),up+rise*.36,light,.053,.061,.124,white,0,0,false,stairLamp)
        }
      }
    }
    const lip=first-.74
    for(const direction of [-1,1])block(point,axis(lip),level+.98,center+direction*(span/2-.08),.084,1.39,.088,steel)
    block(point,axis(lip),level+1.35,center,.118,.41,span,0x22343a)
    decal(point,axis(lip-.068),level+1.35,center,span-.087,.341,upperExit,side)
  }
  if(shanghai){
    const map=texture(384,128,context=>{
      context.fillStyle='#047564';context.fillRect(0,0,384,128)
      context.strokeStyle='#e7ffee';context.lineWidth=5;context.strokeRect(5,5,374,118)
      context.fillStyle='#e7ffee';context.font='bold 63px "Microsoft YaHei",sans-serif'
      context.fillText('出口',21,86)
      context.font='bold 43px Arial';context.fillText('EXIT',160,82)
      context.beginPath();context.moveTo(275,63);context.lineTo(348,63)
      context.moveTo(322,37);context.lineTo(348,63);context.lineTo(322,89);context.stroke()
    })
    exitSign=new T.MeshBasicMaterial({map})
    release.push(map)
  }
  // Suspended loudspeakers use the stand's existing instance batches. The
  // hanging frame follows each bay, including the sloping Spa start straight.
  function speakerArray(point,side,distance,ceiling,along,cabinetCount){
    const east=side*(wall+distance),near={...point,closeTrim:true}
    block(point,east,ceiling-.19,along,.14,.46,.146,steel)
    block(point,east,ceiling-.427,along,.648,.125,.733,grey)
    for(let row=0;row<cabinetCount;row++){
      const tilt=side*(.086+.092*row),up=ceiling-.657-.349*row
      const x=east-side*.036*row*row
      block(point,x,up,along,.603,.319,.657,0x20292d,tilt)
      if(settings.quality>.8){
        block(near,x-side*.31*Math.cos(tilt),up-side*.31*Math.sin(tilt),along,.031,.245,.572,0x435058,tilt)
        for(const end of [-1,1])block(near,x,up,along+end*.349,.268,.094,.059,steel,tilt)
      }
    }
  }
  const spaAisle=francorchamps?[-1,0,1].map(zone=>{
    const map=texture(768,192,context=>{
      context.fillStyle='#243238';context.fillRect(0,0,768,192)
      context.fillStyle='#e9b547';context.fillRect(0,0,181,192)
      context.fillStyle='#1c262b';context.font='bold 119px Arial';context.fillText('G1',13,139,155)
      context.fillStyle='#f5f5ef';context.font='bold 62px Arial';context.fillText('PIT STRAIGHT',207,84,524)
      context.font='bold 45px Arial';context.fillText(['TRIBUNE  A','TRIBUNE  B','TRIBUNE  C'][zone+1],208,151,394)
      context.fillStyle='#e9b547';context.fillRect(625,116,104,8);context.fillRect(625,139,104,8)
    })
    release.push(map)
    return lit(map)
  }):null
  function spaCanopy(point,section){
    const edge=distance=>-wall-distance
    const charcoal=0x343e42,front=1.43,back=16.72
    const height=distance=>12.17+(back-distance)*.105
    const rake=Math.atan(.105)
    const brace=(start,base,end,top,along,girth,paint)=>{
      block(point,edge((start+end)*.5),(base+top)*.5,along,Math.hypot(end-start,top-base),girth,girth,paint,Math.atan2(base-top,end-start))
    }
    block(point,edge((front+back)/2),height((front+back)/2),0,(back-front)/Math.cos(rake),.283,bay+.034,0xd1d2cb,rake,0,true,roofMetal)
    block(point,edge(front),height(front)-.131,0,.219,.664,bay,charcoal)
    block(point,edge(front-.127),height(front)+.113,0,.059,.108,bay,white)
    block(point,edge(back),12.034,0,.374,.275,bay,steel)
    block(point,edge(back+.175),12.183,0,.046,.168,bay,grey)
    block(point,edge(15.64),4.37,0,.472,9.84,bay+.042,concrete)
    block(point,edge(2.64),1.22,0,.222,1.61,bay+.014,white)
    details.deckLights(point,-1,5.67,height(5.67),-.105)
    for(const along of [-bay*.5,0]){
      block(point,edge(16.02),6.031,along,.422,18.71,.367,charcoal,0,0,true)
      block(point,edge(16.02),15.396,along,.517,.144,.492,steel)
      brace(1.64,height(1.64)-.243,16.02,10.47,along,.196,steel)
      for(const anchor of [3.17,10.54]){
        brace(anchor,height(anchor)+.204,16.02,15.299,along,.082,grey)
        block(point,edge(anchor),height(anchor)+.173,along,.418,.194,.228,steel,rake)
      }
      if(settings.quality<=.8)continue
      for(let index=0;index<9;index++){
        const start=1.64+index*1.598,end=start+1.598
        const lower=distance=>height(1.64)-.243+(distance-1.64)*(10.47-height(1.64)+.243)/14.38
        brace(start,index%2?height(start)-.163:lower(start),end,index%2?lower(end):height(end)-.163,along,.078,steel)
      }
    }
    const pipe=-bay/2+.32
    block(point,edge(16.72),5.641,pipe,.174,12.63,.175,grey)
    if(settings.quality>.8)for(const level of [1.23,4.42,7.61,10.8]){
      block(point,edge(16.72),level,pipe,.237,.091,.224,steel)
      block(point,edge(16.39),level,pipe,.68,.061,.072,charcoal)
    }
    if(section%4===0){
      decal(point,edge(front-.123),height(front)-.177,0,bay-.33,.393,startSign,-1)
      speakerArray(point,-1,front+.88,height(front+.88),bay*.247,3)
    }
    if(section%3===0){
      const zone=section< -3?0:section>3?2:1
      block(point,edge(2.48),1.218,0,.122,1.249,4.91,charcoal)
      decal(point,edge(2.403),1.218,0,4.816,1.199,spaAisle[zone],-1)
    }
    for(const [i,tint] of [0x242627,0xe8b42f,0xb62831].entries()){
      block(point,edge(2.495),1.957,(i-1)*bay/3,.094,.119,bay/3,tint)
    }
  }
  function stand(point,side,section,style='cantilever'){
    if(monza&&[-10,-5,4,11].includes(section))return details.stairs(point,section)
    const edge=dist=>side*(wall+dist)
    // Store the actual bay frame before batching the thirteen ranks of seats.
    weatherStands?.push({point,offset:edge(8.91),halfDepth:6.7,halfSpan:bay*.5+.07,height:8.2})
    const stairs=!monza&&section%3===0,clearance=stairs?1.48:0
    const hamiltonNorth=silverstone&&section>9
    const exposed=settings.wet&&(madrid||suzuka||hamiltonNorth||monza&&(section>=12||section< -9))
    block(point,edge(3.55),0.73,0,1.21,2.92,bay+0.14,concrete)
    block(point,edge(8.91),3.78,0,13.39,0.55,bay+0.14,grey,side*0.469,0,true)
    for(let tier=0;tier<13;tier++){
      const height=2.01+tier*0.47,dist=3.4+tier*0.93
      const shade=monza?.89-.028*tier:.83-.044*tier
      const seat=silverstone?0x3c70a3:francorchamps?(tier%4===0?0x547568:0x498471):(section%4===0?0x6c8293:0x828e97)
      block(point,edge(dist),height,0,0.94,0.53,bay,new T.Color(seat).multiplyScalar(shade))
      if(tier===0)details.fans.place(point,edge(dist+.102),height+0.265,bay-0.52-clearance,side,clearance/2,exposed)
      else decal(point,edge(dist),height+0.96,(random()-.5)*.19+clearance/2,bay-0.9-clearance,1.53,exposed&&(!madrid||tier<3)?rainy:crowd,side,new T.Color().setScalar(shade))
      if(stairs){
        const center=(clearance-bay)/2
        block(point,edge(dist+.23),height+.382,center,.465,.235,1.43,concrete)
        for(const shift of [0,1])block(point,edge(dist-.423+.462*shift),height+.272+.235*shift,center,.078,.015,1.42,0xf0c55b)
        if(tier%3===0)for(const end of [-1,1])block(point,edge(dist),height+.817,center+end*.691,.059,1.13,.063,steel)
      }
    }
    if(stairs)for(const end of [-1,1]){
      const line=(clearance-bay)/2+end*.691
      block(point,edge(8.98),6.21,line,12.61,.071,.073,white,side*Math.atan2(.47,.93))
      block(point,edge(14.57),9.31,line,.91,.066,.065,white)
    }
    for(const height of [2.35,2.81,3.18])block(point,edge(2.92),height,0,0.066,0.056,bay,white)
    for(let rail=-2;rail<=2;rail++)block(point,edge(2.92),2.72,rail*bay/5,0.06,1.03,0.06,white)
    if(lemans)return details.enduranceStand(point,section)
    if(track.id==='DE3')return details.motodrom(point,side,section)
    if(madrid){
      const zone=section< -3?0:section>3?2:1
      if(section%3===0)decal(point,edge(2.88),1.35,0,bay-.42,1.18,madridSigns[zone],side)
      block(point,edge(15.43),2.84,0,.61,10.97,bay+.11,concrete,0,0,true)
      const roof=madridRoof(point,wall+6.19,wall+15.43,7.65,()=>bay)
      if(section%3===0)details.flag(point,edge(15.43),roof,0,4.75)
      return
    }
    if(!francorchamps&&section%3===0&&(!suzuka||section%4!==0))decal(point,edge(2.88),1.35,0,bay-0.42,1.18,bridgeSign,side)
    if(monza)return details.tribune(point,section)
    if(francorchamps)return spaCanopy(point,section)
    if(hamiltonNorth){
      for(const rise of [8.22,8.96])block(point,edge(15.23),rise,0,.084,.069,bay,steel)
      for(let support=0;support<4;support++){
        const along=(support/4-.5)*bay
        block(point,edge(15.23),3.71,along,.148,10.55,.139,steel)
        block(point,edge(11.09),3.19,along,10.84,.139,.133,grey,-.706)
      }
      return
    }
    if(track.id==='SA')return details.cornicheStand(point,side,section)
    if(austin){
      const roof=65*.3048,slate=0x283b4f,ember=0xc33f26,aisle=section%3===0
      block(point,edge(19.33),4.46,0,8.63,12.43,bay+.06,concrete,0,0,true)
      block(point,edge(16.17),9.16,0,14.87,.41,bay+.09,slate,0,0,true)
      block(point,edge(8.89),9.71,0,.24,1.14,bay+.07,ember)
      block(point,edge(8.74),10.33,0,.081,.069,bay+.07,white)
      if(aisle)decal(point,edge(8.742),9.76,0,bay-.18,.99,startSign,1)
      for(let row=0;row<7;row++){
        const across=10.13+row*.923,level=9.63+row*.442
        block(point,edge(across),level,0,.947,.48,bay+.04,row%2?slate:0x415469)
        decal(point,edge(across),level+.94,clearance/2,bay-.76-clearance,1.51,crowd,side)
        if(aisle){
          const center=(clearance-bay)/2
          block(point,edge(across+.226),level+.34,center,.462,.231,1.42,concrete)
          block(point,edge(across+.044),level+.464,center,.084,.021,1.42,0xf2be59)
        }
      }
      if(aisle)upperStairs(point,side,10.13,9.63,.923,.442,7,1.42,(clearance-bay)/2)
      block(point,edge(18.24),11.66,0,8.61,.52,bay+.04,concrete,side*.443,0,true)
      block(point,edge(20.68),14.52,0,12.34,.47,bay+.11,white,0,0,true)
      block(point,edge(19.93),16.84,0,6.21,4.24,bay-.09,0x89b1c4,0,0,true,glass)
      block(point,edge(25.12),8.18,0,3.15,21.37,bay+.11,slate,0,0,true)
      for(let pane=-4;pane<4;pane++){
        const along=pane*bay/8
        block(point,edge(16.74),16.81,along,.14,4.12,.102,slate)
        block(point,edge(14.71),15.34,along,.069,1.27,.063,steel)
      }
      for(const level of [15.19,15.97])block(point,edge(14.71),level,0,.076,.077,bay,white)
      decal(point,edge(15.68),15.57,0,bay-.83,1.66,crowd,1)
      block(point,edge(16.44),roof-.54,0,22.68,.32,bay+.13,white,-side*.031,0,true,roofMetal)
      details.deckLights(point,side,10.8,roof-.54+(16.44-10.8)*.031,-.031)
      block(point,edge(5.09),roof-.53,0,.21,.71,bay+.14,ember)
      for(const shift of [-bay/2,0]){
        block(point,edge(16.35),roof-.99,shift,22.71,.32,.24,slate,-side*.031)
        block(point,edge(20.84),roof-2.41,shift,11.79,.26,.27,ember,-side*.244)
        block(point,edge(23.41),14.74,shift,.37,8.23,.38,ember)
        block(point,edge(16.44),roof-1.18,shift,22.63,.11,.47,white,-side*.031)
      }
      return
    }
    if(zandvoort){
      const orange=0xec731a,navy=0x223849
      block(point,edge(15.54),4.31,0,1.66,11.59,bay+.07,concrete,0,0,true)
      block(point,edge(8.88),12.08,0,16.88,.28,bay+.08,0xe5e3df,-side*.062,0,true,roofMetal)
      details.deckLights(point,side,8.88,12.08,-.062)
      block(point,edge(.47),12.34,0,.32,.87,bay+.09,navy)
      block(point,edge(.26),12.73,0,.12,.18,bay+.091,orange)
      for(const shift of [-bay/2,0]){
        block(point,edge(15.6),10.23,shift,.36,4.66,.33,navy)
        block(point,edge(8.81),11.57,shift,16.82,.33,.28,navy,-side*.062)
        block(point,edge(12.1),10.38,shift,7.67,.26,.24,navy,-side*.32)
        block(point,edge(15.41),13.79,shift,.19,4.67,.2,orange,-side*.18)
        block(point,edge(8.54),14.24,shift,13.71,.081,.078,steel,side*.263)
      }
      if(!section)decal(point,edge(.257),12.26,0,bay-.2,.77,startSign,side)
      if(section%3===0)details.flag(point,edge(16.79),11.83,2,5.33)
      return
    }
    if(track.id==='BH')return details.sakhirSuites(point,section,side,9.91)
    if(gulf)return details.canopy(point,section,track.id,side)
    if(suzuka){
      const navy=0x1c4168,claret=0xbb2727,aisle=section%4===0
      block(point,edge(16.42),4.51,0,2.21,11.91,bay+.11,concrete,0,0,true)
      block(point,edge(14.57),9.71,0,6.22,.49,bay+.17,grey,0,0,true)
      block(point,edge(11.62),10.24,0,.31,1.26,bay+.06,navy)
      block(point,edge(11.45),10.83,0,.063,.112,bay,white)
      if(aisle){
        decal(point,edge(11.44),10.21,0,4.53,1.09,suzukaSigns[1],side)
        decal(point,edge(2.87),1.36,3.12,4.22,1.06,suzukaSigns[0],side)
      }
      for(let row=0;row<19;row++){
        const edgeDist=14.66+row*.833,up=10.48+row*.497
        const tone=row%5===0?0x4c7fad:0x365d84
        block(point,edge(edgeDist),up,0,.853,.518,bay+.08,tone)
        if(aisle){
          block(point,edge(edgeDist+.21),up+.374,0,.421,.25,1.65,concrete)
          block(point,edge(edgeDist),up+.503,0,.056,.018,1.65,0xf1ca74)
          for(const direction of [-1,1]){
            decal(point,edge(edgeDist),up+.98,direction*(bay*.25+.516),bay/2-1.33,1.53,crowd,side,0xc9cbd1)
          }
        }else decal(point,edge(edgeDist),up+1.02,0,bay-.57,1.55,crowd,side,0xb9c8d5)
      }
      if(aisle)upperStairs(point,side,14.66,10.48,.833,.497,19,1.65,0)
      block(point,edge(31.21),10.04,0,1.84,23.43,bay+.06,grey,0,0,true)
      block(point,edge(22.31),13.84,0,18.74,.57,bay+.07,concrete,side*.539,0,true)
      const height=distance=>22.76+.0061*(distance-26.41)**2
      for(let rib=0;rib<7;rib++){
        const across=10.21+rib*3.47,up=height(across),slope=.0122*(across-26.41)
        if(rib===1||rib===4)details.deckLights(point,side,across,up,slope)
        block(point,edge(across),up,0,3.61,.31,bay+.17,white,side*slope,0,true,roofMetal)
        block(point,edge(across),up-.56,-bay*.5,3.63,.29,.42,navy,side*slope)
        block(point,edge(across),up-.22,0,.117,.19,bay+.09,grey)
      }
      block(point,edge(8.47),height(8.47)-.15,0,.23,.952,bay+.108,white)
      block(point,edge(8.34),height(8.47)-.45,0,.068,.229,bay+.11,claret)
      if(aisle)speakerArray(point,side,9.91,height(9.91),-bay*.237,4)
      // A continuous parapet and alternating grab rails define the V2 aisle
      // from the driver's low sight line beneath the overhanging roof.
      for(const lift of [11.142,11.53])block(point,edge(11.612),lift,0,.069,.065,bay,steel)
      for(let i=0;i<6;i++){
        const along=bay*(i/6-.5)
        block(point,edge(11.612),11.177,along,.076,.746,.074,grey)
        if(settings.quality>.8)block(point,edge(11.612),10.916,along,.174,.077,.128,steel)
      }
      if(settings.quality>.8){
        const along=-bay/2+.15
        for(let n=0;n<6;n++){
          const a=8.657+3.47*n,b=a+3.47
          const lower=height(a)-1.162-.12*n,upper=height(b)-1.282-.12*n
          const member=(bottom,top,girth,paint)=>block(point,edge((a+b)/2),(bottom+top)/2,along,
            Math.hypot(b-a,top-bottom),girth,girth,paint,side*Math.atan2(top-bottom,b-a))
          member(lower,upper,.151,navy)
          member(n%2?height(a)-.53:lower,n%2?upper:height(b)-.53,.099,grey)
          block(point,edge(a),(height(a)-.53+lower)/2,along,.107,height(a)-.53-lower,.133,steel)
        }
      }
      if(Math.abs(section)<=3){
        block(point,edge(33.53),13.01,0,4.16,27.23,bay,concrete,0,0,true)
        for(const floor of [24.37,28.46]){
          block(point,edge(31.78),floor,0,10.47,.43,bay+.11,white,0,0,true)
          block(point,edge(32.71),floor+2.01,0,7.51,3.71,bay,0x87aec1,-side*.043,0,true,glass)
          block(point,edge(26.48),floor-.08,0,.26,.52,bay+.14,navy)
          for(const rail of [.74,1.35])block(point,edge(26.82),floor+rail,0,.072,.065,bay,white)
          for(let pane=-4;pane<4;pane++){
            const along=pane*bay/8
            block(point,edge(28.88),floor+2.01,along,.183,3.84,.093,steel,-side*.043)
            block(point,edge(26.83),floor+.8,along,.061,1.18,.059,steel)
          }
          decal(point,edge(27.66),floor+1.08,0,bay-.71,1.68,crowd,side,0xb9c0ca)
        }
        block(point,edge(31.46),32.69,0,12.32,.51,bay+.22,white,side*.039,0,true,roofMetal)
        block(point,edge(25.37),32.41,0,.25,.69,bay,navy)
        if(!section)decal(point,edge(25.19),32.44,0,bay-.12,1.26,startSign,side)
      }else if(section%2===0){
        block(point,edge(31.74),13.49,0,.386,30.88,.44,steel,0,0,true)
        block(point,edge(20.39),26.73,0,23.55,.116,.112,white,side*.192)
        block(point,edge(25.56),26.08,0,13.59,.142,.146,white,side*.429)
        details.flag(point,edge(31.74),28.91,0,3.45)
      }
      return
    }
    if(indy){
      const aisle=section%4===0
      block(point,edge(14.73),9.56,-bay/2,.47,21.28,.46,steel,0,0,true)
      block(point,edge(26.34),9.28,-bay/2,.41,21.51,.52,steel,0,0,true)
      block(point,edge(20.64),8.9,-bay/2,20.62,.19,.18,steel,side*.959)
      block(point,edge(17.86),12.68,0,17.54,.79,bay+.04,concrete,side*.506,0,true)
      block(point,edge(9.79),9.61,0,.25,1.55,bay,0x1b3148)
      if(section%4===0)decal(point,edge(9.63),9.64,0,bay-.37,1.25,bridgeSign,side)
      for(let row=0;row<17;row++){
        const across=10.55+.91*row,up=9.51+.51*row
        block(point,edge(across),up,0,.97,.564,bay,0x85909a)
        if(aisle){
          for(const direction of [-1,1])decal(point,edge(across),up+1.03,direction*(bay/4+.49),bay/2-1.43,1.57,crowd,side,0xadada8)
          block(point,edge(across+.22),up+.403,0,.46,.253,1.61,concrete)
          block(point,edge(across+.03),up+.537,0,.077,.022,1.61,0xf2c065)
        }else decal(point,edge(across),up+1.03,0,bay-.45,1.57,crowd,side,0xadada8)
      }
      if(aisle)upperStairs(point,side,10.55,9.51,.91,.51,17,1.61,0)
      block(point,edge(27.24),18.51,0,.33,3.27,bay,0x3b4956)
      block(point,edge(16.19),20.84,0,24.57,.38,bay+.11,white,-side*.069,0,true,roofMetal)
      details.deckLights(point,side,16.19,20.84,-.069)
      block(point,edge(3.96),21.14,0,.23,1.31,bay+.04,0x132c45)
      block(point,edge(3.81),21.55,0,.061,.17,bay,red)
      for(const shift of [-bay/2,0]){
        block(point,edge(16.21),19.55,shift,24.54,.19,.18,white,-side*.067)
        for(let truss=0;truss<16;truss++){
          const across=4.76+truss*1.53
          block(point,edge(across),20.21-(across-16)*.067,shift,1.93,.131,.12,steel,side*(truss%2?.61:-.73))
        }
      }
      return
    }
    if(style==='shanghai'){
      if(galleries.some(distance=>Math.abs(section*bay-distance)<bay)){
        block(point,edge(15.24),3.56,0,1.04,10.38,bay+.09,concrete,0,0,true)
        block(point,edge(16.12),8.01,0,3.74,.42,bay+.06,white)
        for(const lift of [8.59,9.39])block(point,edge(14.42),lift,0,.076,.081,bay,steel)
        for(let railing=-3;railing<3;railing++)block(point,edge(14.42),8.82,railing*bay/6,.076,1.24,.074,white)
        return
      }
      const aisle=section%4===0
      block(point,edge(17),4.62,0,3.61,10.76,bay+0.08,0x9eaaa9)
      block(point,edge(15.14),9.53,0,0.33,2.81,bay,0xb2dbef,0,0,false,glass)
      block(point,edge(22.3),14.95,0,21.82,0.86,bay+0.07,grey,side*0.487,0,true)
      for(let tier=0;tier<19;tier++){
        const dist=14+tier*0.91,height=11.45+tier*0.49
        block(point,edge(dist),height,0,0.934,0.53,bay,0x819cb0)
        const tint=new T.Color().setScalar(0.78-tier*0.026)
        if(!aisle)decal(point,edge(dist),height+0.96,random()*0.32,bay-0.87,1.55,crowd,side,tint)
        else{
          const span=bay/2-1.68
          for(const direction of [-1,1]){
            decal(point,edge(dist),height+0.96,direction*(bay/4+0.54),span,1.55,crowd,side,tint)
            if(tier%3===0)block(point,edge(dist),height+0.83,direction*0.99,0.051,1.12,0.052,white)
          }
          block(point,edge(dist+0.24),height+0.38,0,0.46,0.24,1.91,concrete)
          block(point,edge(dist+0.03),height+0.51,0,0.073,0.027,1.91,0xf2ce75)
        }
      }
      if(aisle){
        for(const direction of [-1,1])block(point,edge(22.19),17.26,direction*0.99,18.67,0.067,0.062,white,side*0.494)
        block(point,edge(14.56),9.24,0,1.44,2.37,3.95,shadow)
        block(point,edge(13.79),9.13,0,0.13,2.06,3.51,0x172330)
        block(point,edge(13.68),10.22,0,0.22,0.67,2.08,steel)
        decal(point,edge(13.55),10.22,0,1.92,0.63,exitSign,side)
      }
      block(point,edge(13.61),11.28,0,0.33,1.65,bay,0xb42029)
      block(point,edge(31.57),13.39,0,0.82,30.1,0.8,white,0,0,true)
      block(point,edge(23.2),21.54,0,20.06,0.54,0.48,concrete,-side*0.41)
      for(let span=0;span<8;span++){
        const dist=3.56+span*4.22,grade=0.013*(dist-19)
        const height=25.33+0.0065*(dist-19)**2
        if(span===2||span===5)details.deckLights(point,side,dist,height,grade)
        block(point,edge(dist),height,0,4.42,0.34,bay+0.24,0xf0f3f5,side*grade,0,true,roofMetal)
        block(point,edge(dist),height-0.83,-bay*0.5,4.44,0.27,0.36,grey,side*grade)
        block(point,edge(dist),height-0.39,-bay*0.5,4.36,0.13,0.12,steel,side*(grade+(span%2?0.19:-0.19)))
      }
      block(point,edge(1.33),27.12,0,0.28,0.57,bay+0.12,red)
      return
    }
    block(point,edge(15.42),5.35,-bay/2,0.45,12.48,0.4,steel,0,0,true)
    block(point,edge(11.19),9.72,-bay/2,10.04,0.22,0.22,concrete,-side*0.399)
    block(point,edge(8.54),11.98,0,15.72,0.31,bay+0.24,0xe1e4e5,-side*0.083,0,true,roofMetal)
    details.deckLights(point,side,7.24,12.088,-.083)
    block(point,edge(16.54),11.27,0,.48,.162,bay+.11,steel)
    block(point,edge(16.75),11.39,0,.064,.241,bay+.11,grey)
    block(point,edge(15.43),7.93,0,.51,.34,bay+.11,concrete)
    if(settings.quality>.8){
      const drain=-bay/2+.28
      block(point,edge(15.76),5.24,drain,.176,10.83,.176,grey)
      block(point,edge(16.153),10.919,drain,1.076,.172,.176,grey,side*.719)
      for(const up of [1.16,4.26,7.35,10.44]){
        block(point,edge(15.76),up,drain,.205,.112,.21,steel)
        block(point,edge(15.59),up,drain,.39,.052,.094,shadow)
      }
      for(let slat=0;slat<6;slat++){
        const depth=16.126+slat*.126
        block(point,edge(depth),9.02+slat*.294,0,.213,.056,bay+.014,grey,-side*.51)
      }
      for(const shift of [-.5,-.25,0,.25])block(point,edge(16.44),9.747,bay*shift,.099,1.83,.094,steel,-side*.404)
      for(const up of [8.91,10.59])block(point,edge(up<10?16.07:16.8),up,0,.148,.123,bay+.034,steel)
      for(const shift of [-bay/2,0]){
        block(point,edge(15.77),8.91,shift,.72,.124,.11,grey)
        block(point,edge(16.6),10.92,shift,.113,.81,.114,grey,side*.54)
      }
    }
    if(solar){
      const height=distance=>12.26-(distance-8.54)*Math.tan(.083)
      for(let row=0;row<9;row++){
        const across=8.54+(row-4)*1.62
        for(let panel=0;panel<10;panel++)block(point,edge(across),height(across),(panel-4.5)*bay/10,1.593,.044,bay/10-.029,0xffffff,-side*.083,0,false,solar)
      }
      for(let rail=-5;rail<=5;rail++)block(point,edge(8.54),12.205,rail*bay/10,14.72,.11,.056,steel,-side*.083)
      block(point,edge(16.04),height(16.04)+.063,0,.38,.34,.73,shadow)
      block(point,edge(16.21),height(16.04)+.063,0,.08,.162,.44,steel)
      for(const end of [-1,1])block(point,edge(16.1),height(16.04)-.045,end*bay*.25,.085,.068,bay*.5,grey)
    }
    block(point,edge(0.8),12.43,0,0.2,0.8,bay+0.14,0x354254)
    block(point,edge(0.66),12.74,0,0.084,0.154,bay+0.14,section%3===0?red:white)
    const pitch=Math.tan(.083)
    for(const start of [-bay/2,0]){
      const roofLevel=11.85-(point.ramp?0:point.grade*start)
      const joint=(across,index)=>index%2?11.02-(across-8.6)*pitch:roofLevel-(across-8.54)*pitch
      block(point,edge(8.6),11.02,start,15.72,0.14,0.12,grey,-side*0.083)
      for(let brace=0;brace<16;brace++){
        const across=.82+brace*.96,low=joint(across,brace),high=joint(across+.96,brace+1)
        block(point,edge(across+.48),(low+high)/2,start,Math.hypot(.96,high-low),.083,.082,steel,side*Math.atan2(high-low,.96))
      }
    }
  }
  function garages(point,section,bay){
    const front=wall+12.02
    block(point,wall+6.1,-0.27,0,12.24,0.53,bay+0.08,grey)
    for(const across of [1.72,5.65,6.02])block(point,wall+across,0.012,0,0.162,0.03,bay,white)
    if(monza)return
    details.serviceBay(point,section,front,bay)
    garageSites.push({point,section,front,pitch:bay,numberDoors:['PT','PT2','FR2','FR3','FR','QA'].includes(track.id),loadingDepth:magny?11.5:ricard?13.6:estoril?17:undefined})
    for(const level of [4.72,8.11,11.63]){
      block(point,front+3.75,level,0,15.79,0.29,bay+0.18,white,0,0,true)
      block(point,front-4.17,level-0.16,0,0.133,0.24,bay+0.18,grey)
      block(point,front-4.22,level+0.11,0,0.131,0.094,bay+0.18,section%5===0?red:0x325586)
    }
    // Different storey heights put the upper terrace 30 mm higher relative
    // to its balustrade. Use the slab faces as the datum for both storeys.
    for(const [lower,upper] of [[4.72,8.11],[8.11,11.63]]){
      const floor=lower+.145,ceiling=upper-.145,level=(floor+ceiling)/2,clearance=ceiling-floor+.02
      block(point,front-.48,level,0,1.21,clearance,bay,0xabc8e2,0,0,false,glass)
      for(let pane=-3;pane<=3;pane++)block(point,front-1.14,level,pane*bay/6,.12,clearance,.08,grey)
      for(const height of [.71,1.16])block(point,front-3.88,floor+height,0,.058,.075,bay,steel)
      for(let post=-2;post<=2;post++)block(point,front-3.88,floor+.602,post*bay/5,.062,1.256,.062,steel)
      block(point,front-3.37,level,-bay/2,.26,clearance,.28,white)
      if(section%3!==0)decal(point,front-2.51,floor+.86,0,bay-1.73,1.72,crowd,1,0xbbc3cd)
    }
    if(lemans&&Math.abs(section)<=3){
      block(point,front+3.6,11.98,0,15.52,0.48,bay+0.03,grey,0,0,true)
      block(point,front+4.33,14.32,0,10.11,4.26,bay,0x8bacc6,0.069,0,true,glass)
      for(let panel=-4;panel<4;panel++){
        const shift=panel*bay/8
        block(point,front-0.81,14.32,shift,0.167,4.42,0.092,steel,0.069)
        block(point,front-3.94,12.81,shift,0.065,1.16,0.067,white)
        if(panel%2===0)block(point,front+1.76,16.13,shift,9.42,0.22,0.14,grey,0.043)
      }
      for(const level of [12.64,13.34])block(point,front-3.94,level,0,0.085,0.07,bay,steel)
      block(point,front+3.81,16.67,0,15.8,0.42,bay+0.041,white,0.037,0,true)
      block(point,front-4.11,16.13,0,0.18,0.63,bay,0x1b396a)
      for(const [part,color] of [0x164495,0xf0eee4,0xc8202b].entries())block(point,front-4.23,15.94,(part-1)*bay/3,0.09,0.2,bay/3,color)
      decal(point,front-2.41,13.05,0,bay-1.2,1.65,crowd,1,0xb5bcd2)
      if(!section)decal(point,front-4.37,16.22,0,bay-0.4,1.17,bridgeSign,1)
    }
    if(lemans&&Math.abs(section)>3)details.enduranceSeats(point,section,front,bay)
    details.pit(point,section,front,11.78)
  }
  function suzukaSuite(point,front,pitch,unit){
      const blue=0x173957
      for(const ledge of [4.62,8.18,11.7]){
        block(point,front-4.64,ledge,0,1.09,.28,pitch+.08,white)
        block(point,front-5.21,ledge-.087,0,.159,.237,pitch+.08,blue)
      }
      block(point,front-4.57,5.62,0,.098,1.11,pitch,0x9cb9c8,0,0,false,glass)
      for(let fin=0;fin<3;fin++){
        const shift=pitch*(fin/3-.5)
        block(point,front-4.95,10.09,shift,.53,3.22,.084,white,-.13)
        block(point,front-4.73,11.53,shift,.17,.19,.14,steel)
      }
      for(const rail of [5.36,6.19])block(point,front-4.69,rail,0,.06,.075,pitch,white)
      for(const across of [-3.94,-4.91])block(point,front+across,7.89,0,.23,.12,pitch,0x455668)
      if(unit%12===6){
        block(point,front-5.37,7.91,0,.148,.87,pitch*3,blue)
        decal(point,front-5.46,7.92,0,pitch*3-.17,.84,startSign,1)
      }
  }
  function shanghaiSuite(point,front,pitch,station){
    const bridge=galleries.some(distance=>Math.abs(distance-station)<8.62+pitch/2)
    block(point,front+3.52,14.17,0,12.27,4.78,pitch,0xa6cbd7,0,0,true,glass)
    block(point,front+5.32,16.87,0,19.54,.61,pitch+.07,white,.035,0,true,roofMetal)
    for(let pane=-2;pane<2;pane++)block(point,front-2.67,14.11,pane*pitch/4,.19,4.86,.089,steel,-.016)
    for(const height of [12.15,14.21,16.19])block(point,front-2.76,height,0,.33,.083,pitch,white)
    for(let fin=0;fin<4;fin++)block(point,front-2.81-fin*.39,15.68+fin*.21,0,.36,.083,pitch,steel,.15)
    block(point,front-4.49,16.58,0,.18,.19,pitch,red)
    if(bridge)block(point,front+8.4,17.34,0,9.12,.87,pitch+.03,concrete,0,0,true)
    else for(const lift of [17.64,18.26])block(point,front-4.23,lift,0,.058,.069,pitch,steel)
    if(!bridge)for(const post of [-.5,-.25,0,.25])block(point,front-4.23,17.67,post*pitch,.078,1.29,.082,white)
  }
  function gallery(station,span,wing){
    // Mark only the load-bearing gallery and its glazing. The crowd decals
    // and the direction sign share this anchor but are not solid surfaces.
    const point={...station,photoWing:wing.geometry}
    piece(wing.geometry,wing.material,point,0,0,0,1,1,1,0xffffff,0,0,0,true)
    for(const side of [-1,1]){
      const edge=span*side
      const base=side<0?-.8:17.68
      block(point,edge,(25.72+base)/2,0,7.61,25.72-base,17.23,concrete,0,0,true)
      block(point,edge-side*4.51,20.81,0,1.56,6.41,10.7,0x74a0b1,0,0,true,glass)
      for(const height of [17.74,18.72,21.24,23.94]){
        block(point,edge-side*5.35,height,0,0.21,0.18,10.93,white)
        block(point,edge-side*6.13,height-0.1,0,1.41,0.1,10.92,steel,side*0.13)
      }
      for(let pane=-3;pane<=3;pane++)block(point,edge-side*5.32,20.81,pane*1.77,.18,6.41,.109,grey)
      for(const shift of [-7.02,7.02]){
        block(point,edge-side*3.87,(25+base)/2,shift,.51,25-base,1.24,white)
        block(point,edge-side*5.56,20.61,shift,1.42,6.66,1.42,white,side*.49,0,true)
      }
    }
    block(point,0,21.62,0,span*2+6,4.82,19.62,0x9dbfd0,0,0,true,glass)
    for(const height of [18.92,24.25])block(point,0,height,0,span*2+7,0.59,21.52,white,0,0,true)
    for(let rib=-15;rib<=15;rib++){
      const lateral=rib*span/14
      const total=span/14+.18,arch=wing.rise(lateral),reach=wing.chord(lateral)
      block(point,lateral,18.43,0,0.162,0.51,20.43,steel)
      for(const edge of [-1,1]){
        block(point,lateral,21.65,edge*9.89,0.134,5.23,0.19,steel)
        const run=reach-9.57,rise=arch-24.61
        block(point,lateral,24.13+rise/2,edge*(9.57+run/2),.14,.14,Math.hypot(run,rise),grey,0,edge*Math.atan2(rise,run))
        for(const level of [20.74,22.53])block(point,lateral,level,edge*9.91,total,0.106,0.094,steel)
      }
    }
    for(const distance of [-8.71,-4.36,0,4.36,8.71]){
      block(point,0,18.13,distance,span*2,.49,.24,grey)
      block(point,0,17.84,distance,span*2,.115,.72,white)
    }
    for(const edge of [-1,1]){
      block(point,0,17.55,edge*9.77,2*span,1.93,0.68,grey)
      for(const side of [-1,1]){
        const center=side*(span-9.21)
        block(point,center,18.67,edge*11.26,15.83,0.32,2.36,white,0,0,true)
        for(const up of [19.26,19.97])block(point,center,up,edge*12.37,15.73,0.082,0.089,steel)
        for(let post=-4;post<=4;post++)block(point,center+post*1.95,19.41,edge*12.37,0.087,1.21,0.092,white)
        decal(point,center,19.65,edge*11.61,15.02,1.76,crowd,edge<0?0:2,0x9ca8b4)
      }
      for(let section=-14;section<=14;section++){
        const lateral=section*span/15
        block(point,lateral,17.64,edge*10.24,2.78,0.28,0.34,white,section%2?0.77:-0.77)
      }
      block(point,0,16.69,edge*10.22,2*span,0.22,0.41,white)
    }
    decal(point,0,18.17,-10.91,29.7,2.8,bridgeSign,0)
    for(let wing=-2;wing<=2;wing++)decal(point,wing*12,20.49,-10.14,11.57,1.87,crowd,0,0x9ca8b4)
  }
  function pagoda(){
    const point={...get(0),grade:0,bank:0},navy=0x153451,terracotta=0x974c37
    const center=wall+26.2,front=wall+15.4
    const slab=(edge,height,forward,width,rise,span,tint,casts=false,mat=structure)=>block(point,infield*edge,height,forward,width,rise,span,tint,0,0,casts,mat)
    slab(center,4.21,0,21.6,10.12,3*bay,terracotta,true)
    slab(center+5.51,18.28,0,9.57,37.21,9.64,0x9a644e,true)
    for(let column=-6;column<=6;column++){
      const shift=column*bay*.226
      slab(front-.11,4.43,shift,.35,8.95,.37,white)
      if(column===6)continue
      slab(front-.12,4.82,shift+bay*.113,.063,6.21,bay*.204,0x7599b2,false,glass)
    }
    for(let level=0;level<8;level++){
      const floor=9.12+level*3.78,depth=21.4-level*1.03,span=34-level*2.41
      const lip=center-depth*.5
      slab(center,floor,0,depth+5.24,.44,span+4.17,white,true)
      slab(center,floor-.33,0,depth+5.39,.26,span+4.31,navy)
      slab(center,floor+1.88,0,depth,3.57,span,0x82aecb,true,glass)
      const panes=15-level
      for(let post=0;post<=panes;post++){
        const shift=(post/panes-.5)*span
        slab(lip-.067,floor+1.95,shift,.18,3.33,.083,navy)
        slab(lip-2.41,floor+.79,shift,.056,1.21,.057,steel)
      }
      for(const up of [.62,1.34])slab(lip-2.43,floor+up,0,.084,.075,span+.3,white)
      for(const side of [-1,1]){
        for(let post=0;post<=7;post++)slab(lip+post*depth/7,floor+1.94,side*(span/2+.026),.092,3.56,.12,navy)
        slab(center,floor+1.34,side*(span*.5+1.82),depth+4.91,.081,.094,white)
        if(level<6)decal(point,infield*(lip-1.26),floor+1.15,side*span*.239,span*.403,1.72,crowd,infield,0x9eacb7)
      }
    }
    for(let cap=0;cap<7;cap++)slab(center,39.46+cap*.29,0,19.2-cap*2.17,.32,23.46-cap*2.59,cap?navy:white,true)
    details.flag(point,center*infield,41.32,0,6.65)
    slab(front-2.1,5.92,0,5.32,.36,16.19,white,true)
    slab(front-4.73,6.58,0,.17,1.51,16.19,navy)
    decal(point,infield*(front-4.86),6.63,0,15.89,1.32,bridgeSign,infield)
    for(const side of [-1,1]){
      slab(front-4.41,2.11,side*7.21,.36,7.55,.36,steel)
      slab(front-2.1,6.97,side*7.77,5.33,.06,.06,white)
      for(let tier=0;tier<7;tier++)slab(front-2.46,2.65+tier*.45,side*(8.43+tier*.86),2.83,.48,1.12,concrete)
    }
  }
  function indySuite(sample,section){
    const point={...sample,bank:0,grade:0},front=wall+15.4,navy=0x14304b
    block(point,infield*(wall+7.76),-.27,0,15.53,.53,bay+.05,grey)
    for(const lane of [1.31,6.9,7.32])block(point,infield*(wall+lane),.018,0,.129,.031,bay+.03,white)
    if(Math.abs(section)<2)return
    block(point,infield*(front+7.42),1.65,0,14.84,4.86,bay,0x934633,0,0,true)
    for(const height of [4.17,7.76,11.35]){
      block(point,infield*(front+5.81),height,0,18.18,.364,bay+.07,white,0,0,true)
      block(point,infield*(front-3.34),height-.12,0,.14,.37,bay+.03,navy)
      if(height>10)continue
      block(point,infield*(front+6.92),height+1.79,0,14.16,3.33,bay,0x93b3c6,0,0,false,glass)
      for(let pane=-3;pane<3;pane++){
        block(point,infield*(front-.28),height+1.84,pane*bay/6,.118,3.41,.09,navy)
        block(point,infield*(front-2.99),height+.74,pane*bay/6,.08,1.18,.08,steel)
      }
      for(const rise of [.58,1.28])block(point,infield*(front-2.99),height+rise,0,.064,.058,bay,white)
      decal(point,infield*(front-1.78),height+1.13,0,bay-.88,1.72,crowd,infield,0xadb8bc)
    }
    for(const side of [-1,1]){
      const shift=side*bay/4
      block(point,infield*(front-.057),1.78,shift,.129,3.56,bay*.435,shadow)
      block(point,infield*(front-.135),3.09,shift,.087,.64,bay*.44,steel)
      block(point,infield*(front-2.98),5.74,shift,.167,11.49,.186,white)
    }
    if(section%2===0&&Math.abs(section*bay-infield*67)>8){
      const service=infield===1?point:{...point,rx:-point.rx,rz:-point.rz,yaw:point.yaw+Math.PI}
      details.pit(service,section,front,11.51)
    }
    if(section%3===0)details.flag(point,infield*(front-2.93),11.52,0,4.69)
  }
  const portimao=track.id==='PT',istanbul=track.id==='TR',kyalami=track.id==='ZA',magny=track.id==='FR3',ricard=track.id==='FR2',estoril=track.id==='PT2'
  const historicSouth=track.id==='AR'||track.id==='BR2'
  const lusail=track.id==='QA',montreal=track.id==='CA',spielberg=track.id==='AT',sepang=track.id==='MY'
  const [before,after]=pitBounds[track.id]??[78,116]
  if(indy)pagoda()
  if(daytona)details.trioval(scene,path,startSign)
  if(martinsville)details.paperclip(path,before,startSign)
  if(glen)details.glenPits(pitStation,before,after)
  if(laguna)scene.userData.lagunaFlights=details.lagunaPits(pitStation,garageSites,startSign,get(Math.round(856/step)))
  if(monaco)details.harbourPits(pitStation,garageSites,before,after)
  if(nordschleife)details.eifelStand(pitStation,before,after)
  if(historicSouth)details.classicPits(pitStation,garageSites,before,after)
  if(silverstone)hamiltonHotel(pitStation,wall,bay,pitPlan,{block,glass,roofMetal,decal,crowd,hotelGuests:details.fans.hotelGuests,crowdVariation,detail:settings.quality>.8})
  if(lemans){
    const span=(before+after)/31
    for(let section=-15;section<=15;section++)garages(pitStation(section*span,span),section,span)
  }
  if(!sepang&&hasGantry&&!monaco&&!glen)for(let section=portimao?-10:-Math.floor(before/bay);section<=(portimao?10:Math.floor(after/bay));section++){
    if(track.id==='BH'&&Math.abs(section)>8)continue
    const point=get(section*moduleStep)
    if(Math.abs(point.curve)>0.0026)continue
    if(historicSouth){
      const half=Math.floor(before/bay),argentina=track.id==='AR'
      if(clear(point,-wall-17,wall+15))details.terrace(point,-1,section+half,2*half+1,'P',argentina?'JUAN MANUEL FANGIO':'RETA PRINCIPAL',argentina?12:20)
      continue
    }
    if(miami||pitPlan?.left){
      if(singapore&&section*bay>75)continue
      if(clear(point,wall+8,wall+6))stand(point,1,section,'cantilever')
      continue
    }
    if(indy){
      if(clear(point,-infield*(wall+8),wall+6))stand(point,-infield,section,'cantilever')
      if(clear(point,infield*(wall+18),wall+9))indySuite(point,section)
      continue
    }
    if(silverstone&&section>=1&&section<=9)continue
    if((!zandvoort||Math.abs(section)<=5)&&clear(point,-wall-8,wall+6)){
      const row=francorchamps||monza?{...pitStation(section*bay,bay),width:get(0).width}:point
      stand(row,-1,section,shanghai?'shanghai':'cantilever')
    }
    if(!historicSouth&&!lemans&&!kyalami&&!magny&&!ricard&&!estoril&&!lusail&&!montreal&&!pitPlan&&clear(point,wall+18,wall+9))garages(portimao?pitStation(section*bay,bay):point,section,bay)
  }
  function pitStation(station,span){
    const start=get(0)
    const elevation=distance=>{
      const index=Math.floor(distance/step),ratio=distance/step-index
      return get(index).y*(1-ratio)+get(index+1).y*ratio
    }
    const near=elevation(station-span/2),far=elevation(station+span/2)
    return {...start,x:start.x+station*start.rz,z:start.z-station*start.rx,y:(near+far)/2,bank:0,width:track.width,
      grade:infield*(far-near)/span,ramp:true,rx:start.rx*infield,rz:start.rz*infield,yaw:start.yaw+(infield===-1?Math.PI:0)}
  }
  if(sepang){
    const front=wall+12.02,span=343/24,navy=0x22394a,teal=0x037072,roof=13.54
    const final=track.landmarks[14],opposite=final.entry-(track.length-final.exit)
    for(let section=-14;section<=14;section++){
      const station=section*bay
      for(const [distance,label,number] of [[station,'MAIN NORTH','N'],[opposite-station,'MAIN SOUTH','S']]){
        const row=get(Math.round(distance/step))
        const point=Object.assign(row.clone(),row,{grade:0,bank:0,width:track.width})
        details.terrace(point,-1,14+section,29,number,label,18)
      }
    }
    for(let unit=0;unit<24;unit++){
      const point=pitStation((unit+.5)*span-before,span),section=unit-12
      block(point,wall+6.08,-.27,0,12.22,.53,span+.03,grey)
      for(const lane of [1.72,5.65,6.02])block(point,wall+lane,.012,0,.162,.03,span,white)
      garageSites.push({point,section,front,pitch:span,numberDoors:true})
      details.serviceBay(point,section,front,span,2,24,4.74)
      if(unit%2===0)details.pit(point,section,front,roof+.18)
      for(const base of [4.74,9.14,roof]){
        block(point,front+9.74,base,0,30,.4,span+.06,white,0,0,true)
        block(point,front-5.24,base,0,.26,.47,span+.03,navy)
        block(point,front-5.41,base+.13,0,.09,.135,span+.03,teal)
        for(const end of [-5.01,24.51]){
          for(const rail of [.69,1.32])block(point,front+end,base+rail,0,.071,.084,span,steel)
          for(let post=-4;post<4;post++)block(point,front+end,base+.72,post*span/8,.072,1.27,.071,white)
        }
        decal(point,front-3.67,base+1.035,0,span-1.13,1.65,crowd,1)
      }
      for(const up of [6.94,11.34]){
        block(point,front+10.5,up,0,21,4,span,unit%2?0x86aab8:0x8aafbb,0,0,true,glass)
        for(let pane=-4;pane<4;pane++)block(point,front-.083,up,pane*span/8,.19,4,.124,navy)
        block(point,front-4.66,up,-span/2,.32,4,.335,white,0,0,true)
        for(const direction of [-1,1])block(point,front-4.66,up+1.36,-span/2+.77*direction,.22,1.94,.18,steel,0,direction*.917)
      }
      if(unit%4===0)details.flag(point,front-4.79,roof+.17,0,5.62)
      if(unit%5===2)decal(point,front-5.58,9.11,0,span-.17,1.06,startSign,1)
    }
    let boundary=-114
    for(const length of [50,32,50,16]){
      const point=pitStation(boundary+length/2,length)
      for(const end of [-1,1]){
        block(point,front+10.53,6.94,end*(length/2-.07),21.46,4,.132,concrete)
        block(point,front-1.12,6.94,end*(length/2-.072),2.56,4,.131,teal)
      }
      boundary+=length
    }
  }
  function spaGallery(point,front,pitch,gap){
    const fascia=front-5.43,aluminium=0xb9c3c5,ink=0x28383b
    for(const level of [8.12,11.81]){
      block(point,front-4.81,level+.128,0,1.287,.138,pitch+.036,aluminium,-.061,0,true,roofMetal)
      block(point,fascia,level+.074,0,.114,.364,pitch,ink)
      if(settings.quality>.8){
        block(point,fascia-.067,level+.183,0,.041,.053,pitch,white)
        for(const shift of [-.25,.25]){
          block(point,front-4.98,level-.073,shift*pitch,.93,.087,.083,grey,-.061)
          block(point,front-3.04,level-.205,shift*pitch,.219,.082,2.57,steel)
          block(point,front-3.04,level-.256,shift*pitch,.163,.029,2.46,white)
        }
      }
    }
    for(const level of [12.53,13.092])block(point,front-4.39,level,0,.065,.055,pitch,steel)
    for(let index=0;index<4;index++)block(point,front-4.39,12.53,pitch*(index/4-.5),.066,1.221,.063,steel)
    if(gap){
      for(const side of [-1,1]){
        const shift=side*(pitch/2-.151)
        block(point,front-2.74,9.984,shift,3.44,3.315,.124,ink)
        block(point,front-4.51,9.984,shift,.129,3.315,.136,aluminium)
      }
      for(let rib=0;rib<7;rib++)block(point,front-4.29,8.71+rib*.413,0,.519,.068,pitch-.34,aluminium,.39)
    }
  }
  if(pitPlan){
    const front=wall+12.02,burgundy=pitPlan.accent,charcoal=spielberg?0x1e3350:0x2a343f
    const {count:doors,offices,rear=[],ends,depth=18.6}=pitPlan,units=doors+pitPlan.gaps.length,gaps=pitPlan.gaps.map((number,index)=>number+index)
    const pitGroup=number=>ends&&number>offices.length?ends.findIndex(last=>number<=last):Math.floor((number-offices.length-1)/3)
    let serial=0,cursor=5-pitHalf
    for(let unit=0;unit<units;unit++){
      const passage=gaps.indexOf(unit),gap=passage!==-1
      const crossing=gap&&(suzuka&&serial===26||lusail&&serial===42)
      const pitch=(gap?pitPlan.passages?.[passage]:pitPlan.widths?.[serial])??pitPlan.pitch
      const station=(cursor+pitch/2)*(pitPlan.reverse?-1:1)+pitCenter
      cursor+=pitch
      const point=pitStation(station,pitch)
      block(point,wall+6.1,-.27,0,12.24,.53,pitch+.08,grey)
      for(const lane of [1.72,5.65,6.02])block(point,wall+lane,.012,0,.162,.03,pitch,white)
      if(zandvoort&&serial>=28&&!gap){
        const pair=serial-28,section=2*pitGroup(serial+1)-8
        const loadingDepth=750/(6.25*6)
        garageSites.push({point,section,front,pitch,doors:1,label:String(serial-1),loadingDepth})
        details.serviceBay(point,section,front,pitch,1,loadingDepth,4.7,undefined,serial)
        details.loadingBay(point,front+loadingDepth,pitch,burgundy,true)
        if(pair%3===0)details.pit(point,section,front,4.89)
        block(point,front+8.54,4.69,0,23.47,.35,pitch+.07,concrete,0,0,true)
        block(point,front-3.3,4.57,0,.21,.53,pitch+.09,0x1d2f3f)
        block(point,front-3.44,4.79,0,.09,.135,pitch+.09,0xf47214)
        for(const lift of [.19,.68,1.11])block(point,front-3.11,4.86+lift,0,.072,.062,pitch,steel)
        for(let rail=-2;rail<2;rail++)block(point,front-3.09,5.46,rail*pitch/4,.074,1.2,.071,steel)
        decal(point,front-2.02,5.72,0,pitch-.44,1.71,settings.wet?rainy:crowd,1)
        if(pair===2)decal(point,front-3.51,4.49,pitch/2,2*pitch-.3,.41,startSign,1)
        serial++
        continue
      }
      if(gap&&track.id==='DE3'){
        block(point,front+8.7,5.04,0,17.4,13.51,pitch,concrete,0,0,true)
        for(const side of [-1,1]){
          const along=side*1.45
          block(point,front-.13,1.58,along,.29,3.16,2.68,charcoal)
          for(let rib=0;rib<15;rib++)block(point,front-.294,.327+rib*.172,along,.095,.062,2.44,steel,-.43)
          block(point,front-.32,3.57,along,.11,.61,2.68,burgundy)
          block(point,front-.45,.062,along,.91,.131,2.81,grey)
        }
      }else if(gap){
        const jamb=pitch/2-.16,middle=front+depth/2
        block(point,middle,-.081,0,depth+.04,.184,pitch,grey)
        block(point,middle,8.08,0,depth+.04,7.36,pitch,charcoal,0,0,true)
        block(point,front+depth-.13,4.21,0,.33,.62,pitch,concrete)
        for(const side of [-1,1]){
          block(point,middle,2.32,side*jamb,depth+.06,4.83,.32,concrete)
          block(point,front-.125,2.32,side*jamb,.21,4.63,.38,burgundy)
          block(point,middle,.023,side*(jamb-.54),depth-.04,.023,.123,white)
          block(point,middle,.92,side*(jamb-.18),depth-.04,.26,.053,burgundy)
          if(!crossing)for(const marker of [1.32,depth-1.32]){
            const along=side*(jamb-.76)
            block(point,front+marker,.096,along,.35,.174,.35,charcoal)
            block(point,front+marker,.64,along,.142,1.04,.142,0xf7a41b)
            for(const stripe of [.51,.88])block(point,front+marker,stripe,along,.163,.16,.163,charcoal)
          }
        }
        if(!crossing)for(let row=0;row<4;row++){
          const lamp=(row+.5)*depth/4
          block(point,front+lamp,4.33,0,.361,.15,2.81,steel)
          block(point,front+lamp,4.24,0,.288,.034,2.68,white)
        }
        block(point,front-.146,4.09,0,.24,.81,pitch,0x27744b)
        for(const side of [-1,1])block(point,front-.28,4.14,side*.36,.075,.088,.858,white,0,side*.49)
      }else{
        const special=pitPlan.special?.[serial+1]
        const section=2*pitGroup(serial+1)-8,office=special??offices[serial]??rear[serial-doors+rear.length]
        let label
        if(suzuka||lusail)label=String(serial+(serial<(suzuka?26:42)?1:2)).padStart(2,'0')
        if(zandvoort)label=serial<2?['00','0'][serial]:String(serial-1).padStart(2,'0')
        if(spielberg&&serial===12)label='12A'
        if(track.id==='BR')label=String(serial).padStart(2,'0')
        if(track.id==='DE3')label=String(serial<13?serial:serial+1).padStart(2,'0')
        if(track.id==='ES')label=String(serial<23?serial:serial+1).padStart(2,'0')
        if(track.id==='BH')label=serial<3?'ABC'[serial]:String(serial-3).padStart(2,'0')
        if(track.id==='IT2'||shanghai)label=serial<3?'ABC'[serial]:String(serial-2).padStart(2,'0')
        const garageDepth=spielberg?(serial<4?97:115)/pitch:track.id==='DE'&&serial<3?18.6:depth
        garageSites.push({point,section,front,pitch,doors:1,office,label,loadingDepth:garageDepth})
        details.serviceBay(point,section,front,pitch,1,garageDepth,11.7,office,serial)
        details.loadingBay(point,front+garageDepth,pitch,burgundy)
        if(!office&&(pitGroup(serial)!==pitGroup(serial+1)||pitPlan.special?.[serial])){
          const roofClear=!galleries.some(center=>Math.abs(station-center)<18)&&(!lusail||Math.abs(station)<48||Math.abs(station)>132)
          details.pit(point,section,front,shanghai?17.16:12.03,roofClear)
        }
        serial++
      }
      for(const level of [4.72,8.12,11.81]){
        block(point,front+7.08,level,0,23.52,.31,pitch+.07,white,0,0,true)
        block(point,front-4.78,level,0,.23,.42,pitch+.07,charcoal)
        block(point,front-4.935,level+.13,0,.09,.099,pitch+.09,burgundy)
      }
      for(const level of [6.4,9.96]){
        block(point,front-.47,level,0,1.38,3.19,pitch+.02,0x92b9c5,0,0,false,glass)
        for(let pane=-2;pane<2;pane++)block(point,front-1.19,level,pane*pitch/4,.137,3.26,.094,steel)
        for(const up of [-1.27,-.53])block(point,front-4.48,level+up,0,.073,.076,pitch,steel)
        // The two window rows do not share a floor-to-sill height.
        const floor=(level===6.4?4.72:8.12)+.155,foot=floor-.026,top=level-.381
        for(let rib=-2;rib<2;rib++)block(point,front-4.49,(foot+top)/2,rib*pitch/4,.069,top-foot,.065,steel)
        if(!gap){
          if(silverstone&&settings.quality>.8)details.fans.hotelGuests(point,front-3.62,floor,pitch-.73,crowdVariation(),true)
          else decal(point,front-3.62,floor+.81,0,pitch-.73,1.62,crowd,1)
        }
      }
      if(!unit||gap||gaps.includes(unit-1)){
        block(point,front-4.01,8.31,0,.37,7.41,.34,white,0,.18)
        block(point,front-4.01,8.31,0,.37,7.41,.34,white,0,-.18)
      }
      if(crossing)details.walkway(point,front,pitch,depth)
      else if(gap&&!suzuka&&!hungarian)decal(point,front-(francorchamps?5.51:singapore||track.id==='US3'?5.56:5.02),8.07,0,Math.min(6.3,pitch-.12),.77,startSign,1)
      if(francorchamps)spaGallery(point,front,pitch,gap)
      if(hungarian)budapestSuite(point,front,pitch,passage)
      if(singapore)details.marinaSuite(point,front,pitch,unit)
      if(shanghai)shanghaiSuite(point,front,pitch,station)
      if(suzuka)suzukaSuite(point,front,pitch,unit)
      if(track.id==='US3')details.plazaSuite(point,front,pitch,unit)
      if(track.id==='BH'&&unit>=4){
        const room=(unit-4)%7,claret=0x962134
        if(!gap){
          block(point,front-4.64,9.97,0,.076,3.29,pitch-.053,0x84a6b5,0,0,false,glass)
          for(const pane of [-.5,0])block(point,front-4.7,9.97,pane*pitch,.137,3.34,.082,white)
          block(point,front-4.79,10.92,0,.065,.079,pitch,steel)
          block(point,front-5.14,11.56,0,1.21,.093,pitch+.03,white,-.088)
          block(point,front-5.73,11.55,0,.134,.28,pitch+.048,claret)
          if(room===0||room===5){
            const along=(room===0?-1:1)*(pitch/2-.148)
            block(point,front-3.09,9.97,along,4.11,3.33,.29,white,0,0,true)
            block(point,front-5.19,9.97,along,.141,3.31,.31,claret)
          }
        }
      }
      if(spielberg&&unit>=7&&unit<27){
        const suiteWidth=5*pitch,depth=187/suiteWidth,floor=11.97,lip=front-3.94,section=(unit-7)%5
        block(point,front+.06+depth/2,floor+1.74,0,depth,3.51,pitch,0x95b6c8,0,0,true,glass)
        block(point,front+3.53,floor+3.61,0,14.36,.28,pitch+.09,white,0,0,true,roofMetal)
        block(point,front-3.69,floor+3.53,0,.21,.47,pitch+.07,charcoal)
        for(const height of [.51,1.16])block(point,lip,floor+height,0,.055,.06,pitch+.02,steel)
        for(let post=-2;post<2;post++){
          const ahead=post*pitch/4
          block(point,lip,floor+.59,ahead,.062,1.19,.059,steel)
          block(point,front-.13,floor+1.78,ahead,.19,3.43,.11,charcoal)
        }
        if(!section||section===4){
          const edge=(section?1:-1)*(pitch/2-.12)
          block(point,front+1.42,floor+1.8,edge,9.8,3.73,.23,white,0,0,true)
          block(point,front-3.56,floor+1.8,edge,.19,3.73,.24,burgundy)
        }
        if(section===2){
          details.flag(point,front-2.92,floor+3.78,0,4.71)
          decal(point,front-3.82,floor+3.44,0,pitch-.12,.71,startSign,1)
        }
        decal(point,lip+1.21,floor+.86,0,pitch-.59,1.73,crowd,1)
      }
    }
  }
  if(track.id==='AU'){
    const {count,width,gap}=pitPlan.annex,front=wall+12.02,end=pitCenter+pitHalf-5
    const crossing=pitStation(end+gap/2,gap)
    block(crossing,wall+15.31,-.16,0,30.65,.32,gap+.08,grey)
    for(const distance of [1.72,5.65,6.02])block(crossing,wall+distance,.012,0,.162,.03,gap,white)
    for(let strip=0;strip<8;strip++)block(crossing,front-4.92+strip*.69,.031,0,.32,.021,gap-1.28,white)
    for(let room=0;room<count;room++){
      const point=pitStation(end+gap+width*(room+.5),width),section=room+11
      block(point,wall+6.1,-.27,0,12.24,.53,width+.08,grey)
      for(const distance of [1.72,5.65,6.02])block(point,wall+distance,.012,0,.162,.03,width,white)
      garageSites.push({point,section,front,pitch:width,doors:1,office:'FOM',label:'',loadingDepth:18.6})
      details.serviceBay(point,section,front,width,1,18.6,8.17,'FOM',room)
      details.loadingBay(point,front+18.6,width,pitPlan.accent,true)
      block(point,front+7.94,4.64,0,21.94,.27,width+.033,white,0,0,true)
      block(point,front+8.39,8.27,0,21.39,.29,width+.047,white,0,0,true,roofMetal)
      block(point,front-.2,6.41,0,.82,3.25,width,0x92c0c8,0,0,false,glass)
      for(let pane=-3;pane<3;pane++)block(point,front-.63,6.43,pane*width/6,.15,3.36,.078,steel)
      for(const level of [4.81,5.72])block(point,front-2.75,level,0,.081,.076,width,steel)
      for(let rail=-3;rail<3;rail++)block(point,front-2.75,5.21,rail*width/6,.074,1.07,.072,steel)
      block(point,front-3.02,4.69,0,.14,.48,width+.064,pitPlan.accent)
      block(point,front-3.09,4.88,0,.052,.068,width+.053,0xefbb37)
      if(room===0)decal(point,front-2.41,8.23,width/2,1.58*width,.72,startSign,1)
    }
  }
  if(zandvoort){
    const front=wall+12.02,point=pitStation(pitHalf-5+11.4,22.8),center=front+5.16,orange=0xe26b19,navy=0x243948
    block(point,wall+6.1,-.27,0,12.24,.53,22.89,grey)
    for(const lane of [1.72,5.65,6.02])block(point,wall+lane,.012,0,.162,.03,22.8,white)
    block(point,center+2.32,1.22,0,9.44,6.87,18.85,concrete,0,0,true)
    block(point,center,6.68,0,12,3.87,21,0x95bcca,0,0,true,glass)
    for(const [height,width,length] of [[4.65,18.82,22.67],[8.72,15.42,22.44]]){
      block(point,center-1.08,height,0,width,.38,length,navy,0,0,true,roofMetal)
      block(point,center-1.11-width/2,height+.09,0,.094,.139,length,orange)
      for(const side of [-1,1])block(point,center-1.08,height+.09,side*length/2,width,.14,.084,orange)
    }
    for(let pane=-7;pane<=7;pane++){
      block(point,center-6.07,6.68,pane*1.5,.15,3.88,.101,navy)
      block(point,center-10.3,5.47,pane*1.5,.073,1.24,.082,steel)
    }
    for(const side of [-1,1]){
      for(let pane=-3;pane<=3;pane++)block(point,center+pane*1.5,6.68,side*10.57,.118,3.88,.15,navy)
      for(const up of [5.15,5.67,6.06])block(point,center-1.05,up,side*11.19,18.4,.076,.074,steel)
      details.flag(point,center+3.31,8.94,side*9.17,4.86)
    }
    for(const up of [5.15,5.67,6.06])block(point,center-10.3,up,0,.076,.074,22.4,steel)
    for(const shift of [-6.8,0,6.8])decal(point,center-9.19,5.67,shift,6.09,1.66,crowd,1)
    decal(point,center-10.57,4.58,0,14,.83,startSign,1)
  }
  if(montreal){
    const front=wall+12.02,pitch=16,slotWidth=13*pitch/43,ends=[10,13,17,20,24,27,31,35,38,42]
    for(let section=-7;section<=7;section++){
      const point=pitStation(section*pitch-18,pitch)
      block(point,wall+6.1,-.27,0,12.24,.53,pitch+.08,grey)
      for(const lane of [1.72,5.65,6.02])block(point,wall+lane,.012,0,.162,.03,pitch,white)
      details.montrealPaddock(point,section,front,pitch)
    }
    for(let number=1;number<=43;number++){
      const point=pitStation((number-22)*slotWidth-18,slotWidth)
      if(number===21){
        details.walkway(point,front,slotWidth,17)
        block(point,front+8.5,-.072,0,17,.173,slotWidth,grey)
        for(const side of [-1,1]){
          const edge=side*(slotWidth/2-.093)
          block(point,front+8.5,2.26,edge,17,4.62,.19,concrete)
          block(point,front+8.5,1.03,edge-.11*side,17,.17,.062,red)
          block(point,front+8.5,.035,edge-.46*side,17,.02,.106,white)
        }
        continue
      }
      const office=number<=5?'FIA':number<=7?'F1 VIP':number===43?'FOM':undefined
      const group=ends.findIndex(end=>number<=end),section=group*2-8
      garageSites.push({point,section,front,pitch:slotWidth,doors:1,office,label:String(number).padStart(2,'0')})
      details.serviceBay(point,section,front,slotWidth,1,17,4.7,office,number)
      if(!office&&number===ends[group]-1)details.pit(point,section,front,13)
    }
  }
  if(lusail){
    const front=wall+12.02,maroon=0x761d45,bronze=0xc2986c
    const at=station=>pitStation(station,12)
    for(let section=-13;section<=13;section++){
      const point=at(section*12),suite=Math.abs(section)>=5&&Math.abs(section)<=10
      const extent=Math.abs(section)===13?9:12,shift=-Math.sign(section)*(12-extent)/2
      for(const level of [4.58,8.01,11.53]){
        block(point,front-4.94,level,shift,.29,.38,extent+.07,maroon)
        block(point,front-5.1,level+.16,shift,.14,.085,extent+.07,bronze)
      }
      for(const side of [-1,1]){
        const along=shift+side*(extent/2-.26)
        block(point,front-4.26,8.05,along,.62,7.42,.34,white)
        block(point,front-4.59,8.05,along,.087,7.4,.086,bronze)
      }
      if(!suite)continue
      block(point,front+5.8,13.81,0,13.23,3.91,12,0x99c2cc,0,0,true,glass)
      block(point,front+4.93,15.86,0,20.18,.41,12.11,white,.023,0,true,roofMetal)
      block(point,front-5.23,15.62,0,.18,.51,12.074,maroon)
      for(let fin=-5;fin<5;fin++){
        const ahead=fin*1.2
        block(point,front-1.03,13.79,ahead,.57,3.92,.15,bronze,-.067)
        block(point,front-3.97,12.44,ahead,.085,1.28,.069,steel)
      }
      for(const up of [12.08,12.6,13.08])block(point,front-4,up,0,.096,.076,12.05,white)
      decal(point,front-2.74,12.75,0,10.55,1.71,crowd,1)
    }
    for(let villa=-7;villa<=7;villa++){
      const point=at(villa*19.2),center=front+32.25
      block(point,center,1.9,0,11.83,10.72,15.81,concrete,0,0,true)
      block(point,center,7.25,0,13.3,.45,16.76,white,0,0,true,roofMetal)
      for(const side of [-1,1]){
        block(point,center+side*5.92,4.91,0,.091,3.31,14.33,0xb1cfd7,0,0,false,glass)
        for(const level of [3.29,6.71])block(point,center+side*6.11,level,0,.52,.22,15.82,maroon)
        for(let bay=-3;bay<=3;bay++)block(point,center+side*6.19,4.93,bay*2,.59,3.71,.18,bronze)
      }
    }
  }
  if(miami){
    const front=wall+12.02,pitch=(before+after)/43,turquoise=0x17858d,coral=0xd64279
    const clubDepth=190000*.3048**2/(3*(before+after)),back=front+clubDepth-3.28
    const aisles=[5,10,17,25,32,39],offices=['FIA','FIA','FIA','FIA','HOT LAPS','F1 VIP']
    let number=0
    for(let section=-21;section<=21;section++){
      const point=pitStation(-section*pitch,pitch)
      block(point,wall+6.1,-.29,0,12.27,.57,pitch+.09,grey)
      for(const stripe of [1.72,5.65,6.02])block(point,wall+stripe,.011,0,.16,.029,pitch,white)
      const gap=aisles.includes(section+21)
      if(!gap)number++
      if(gap||number===19){
        block(point,front+10,-.113,0,20,.24,pitch+.02,grey)
        for(const side of [-1,1]){
          const edge=side*(pitch/2-.16)
          block(point,front+10,2.29,edge,20,4.62,.32,concrete,0,0,true)
          block(point,front-.11,2.29,edge,.27,4.61,.38,turquoise)
          block(point,front+10,1.04,edge-side*.17,20,.17,.063,coral)
          block(point,front+10,.031,edge-side*.48,20,.03,.11,white)
        }
        if(gap)for(let lamp=0;lamp<5;lamp++)block(point,front+1.94+lamp*4,4.47,0,.29,.18,2.61,white)
        else details.walkway(point,front,pitch,20)
      }else{
        const teamSlot=number-(number<19?7:8),paintSection=2*Math.floor(teamSlot/3)-8
        garageSites.push({point,section:paintSection,front,pitch,doors:1,office:offices[number-1],label:String(number).padStart(2,'0')})
        details.serviceBay(point,paintSection,front,pitch,1,20,11.7,offices[number-1],number)
        if(teamSlot>=0&&teamSlot%3===1)details.pit(point,paintSection,front,15.77)
      }
      for(let floor=0;floor<3;floor++){
        const up=4.71+floor*3.64,lip=front-3.28
        block(point,lip+clubDepth/2,up,0,clubDepth,.34,pitch+.08,white,0,0,true)
        block(point,lip-.14,up-.09,0,.29,.25,pitch+.07,turquoise)
        block(point,lip-.23,up+.14,0,.11,.149,pitch+.06,coral)
        block(point,front+.17,up+1.81,0,1.21,3.29,pitch-.012,0xb8dbdd,0,0,false,glass)
        if(floor===2)block(point,front+10.48,up+1.81,0,19.51,3.53,pitch+.045,white)
        block(point,lip+.32,up+1.79,-pitch/2,.31,3.67,.33,white)
        for(const shift of [-2.2,0,2.2])block(point,front-.48,up+1.81,shift,.087,3.39,.083,grey)
        for(const height of [.46,.97,1.23])block(point,lip+.04,up+height,0,.07,.07,pitch,steel)
        if((floor+section)%3!==0)decal(point,lip+1.13,up+.98,0,pitch-.87,1.65,crowd,1)
        if(section===-10||section===9){
          const length=78-back
          block(point,back+length/2,up,0,length+.37,.48,5.7,concrete,0,0,true)
          for(const end of [-1,1]){
            block(point,back+length/2,up+1.83,end*2.64,length,3.26,.12,0xa7c6ca,0,0,false,glass)
            block(point,back+length/2,up+.27,end*2.86,length,.33,.15,turquoise)
            for(let post=0;post<10;post++)block(point,back+post*length/10,up+1.86,end*2.77,.16,3.51,.18,white)
          }
          if(floor===2)block(point,back+length/2,up+3.61,0,length+.42,.49,6.2,white)
        }
      }
      block(point,back-clubDepth/2,15.64,0,clubDepth+.82,.38,pitch+.08,white,0,0,true,roofMetal)
      block(point,front-3.74,15.54,0,.24,.25,pitch+.11,coral)
      for(const level of [16.19,16.94])block(point,front-3.36,level,0,.062,.079,pitch+.08,white)
      for(const shade of [-.5,-1/6,1/6])block(point,front-3.34,16.36,pitch*shade,.077,1.17,.076,steel)
      if(Math.abs(section)<=1){
        block(point,front+2.53,17.69,0,10.57,4.02,pitch+.04,0x98b9c3,0,0,true,glass)
        block(point,front+1.04,19.77,0,14.21,.53,pitch+.071,white,0,0,true,roofMetal)
        block(point,front-5.97,18.75,0,.29,1.84,pitch+.078,turquoise)
        if(!section)decal(point,front-6.16,18.75,0,pitch*3-.31,1.65,startSign,1)
      }else{
        decal(point,front-2.37,16.69,0,pitch-.62,1.63,crowd,1)
        if(section%4===0)details.flag(point,front+1.62,15.84,0,4.74)
      }
    }
  }
  if(estoril){
    const front=wall+12.02,span=13.4,roof=11.86,navy=0x183967
    const position=station=>pitStation(station,span)
    for(let section=-7;section<=7;section++){
      const point=position(span*section)
      garages(point,section,span)
      for(const shift of [-3.35,3.35])details.loadingBay(pitStation(section*span+shift,6.7),front+17,6.7,navy)
      block(point,front+8.61,roof-.19,0,17.68,.38,span+.08,concrete,0,0,true)
      block(point,front-4.27,11.46,0,.18,.41,span+.044,navy)
      for(const edge of [front-3.98,front+17.27]){
        for(const up of [.18,.61,1.12])block(point,edge,roof+up,0,.077,.091,span+.043,steel)
        for(let peg=-4;peg<4;peg++)block(point,edge,roof+.57,peg*span/8,.081,1.24,.072,white)
      }
      if(Math.abs(section)===7){
        const end=Math.sign(section)*span/2
        for(const up of [.21,.61,1.12])block(point,front+6.67,roof+up,end,21.32,.085,.097,steel)
        for(let post=0;post<=12;post++)block(point,front-3.98+post*1.77,roof+.57,end,.076,1.22,.086,white)
      }
      if(section%3===1||section%3===-1)details.flag(point,front-3.8,roof,-span*.31,4.6)
      decal(point,front-2.63,roof+.82,0,span-1.45,1.67,settings.wet?rainy:crowd,1)
      if(section%5===0){
        block(point,front+8.32,roof+1.38,0,5.86,2.78,4.47,white,0,0,true)
        block(point,front+8.32,roof+2.85,0,6.45,.23,5.01,navy,0,0,true)
        block(point,front+5.34,roof+1.16,0,.11,2.32,2.16,shadow)
        for(const side of [-1,1]){
          block(point,front+5.25,roof+1.16,side*.52,.079,2.21,.96,0x8ba8b2,0,0,false,glass)
          block(point,front+5.14,roof+1.12,side*.117,.087,.49,.053,white)
          for(const up of [.62,1.17])block(point,front+3.64,roof+up,side*1.13,3.37,.08,.094,steel)
          for(const distance of [2,3.72,5.26])block(point,front+distance,roof+.61,side*1.13,.094,1.2,.094,steel)
        }
        decal(point,front+5.12,roof+2.52,0,4.22,.39,startSign,1)
      }
    }
    for(let index=0;index<3;index++){
      const point=pitStation(-103.85-index*6.7,6.7)
      details.estorilTechnical(point,front,index)
      details.loadingBay(point,front+17,6.7,navy,true)
      block(point,front+8.21,4.86,0,17.97,.37,6.73,white,0,0,true)
      for(const edge of [-1,1])block(point,front-.47,.58,edge*3.12,.22,1.19,.18,0xe4b533)
      block(point,wall+6.1,-.27,0,12.24,.53,6.72,grey)
    }
  }
  if(magny||ricard){
    const start=get(0),span=ricard?12.5:7.2,half=ricard?6:12
    for(let section=-half;section<half;section++){
      const station=(section+.5)*span,point=pitStation(station,span)
      garages(point,section,span)
      const edge=wall+7.78
      for(const [index,paint] of [0x13529c,white,0xc42b35].entries())block(point,edge,11.27+index*.18,0,.19,.18,span+.029,paint)
      if(section%2===0)block(point,edge+.61,7.88,-span/2,.22,6.94,.21,white)
      if(magny){
        for(const offset of [-1.8,1.8])details.loadingBay(pitStation(station+offset,3.6),wall+23.52,3.6,0x244775,true)
        for(const level of [6.46,9.88]){
          block(point,wall+23.62,level,0,.21,2.71,span-.21,0x99bac9,0,0,false,glass)
          for(const pane of [-2,-1,0,1])block(point,wall+23.77,level,pane*1.8,.16,2.92,.093,steel)
          block(point,wall+23.74,level-1.39,0,.32,.142,span,white)
        }
      }
      if(ricard){
        for(const shift of [-3.125,3.125])details.loadingBay(pitStation(station+shift,6.25),wall+25.62,6.25,0x21477d)
        block(point,edge+10.86,11.7,0,14.19,.29,span+.05,white,0,0,true,roofMetal)
        for(const level of [4.51,7.96]){
          block(point,edge-.04,level,0,.22,.36,span+.09,0x21477d)
          block(point,edge-.184,level+.105,0,.072,.072,span+.09,0x6692bc)
        }
        for(let blade=-5;blade<5;blade++)block(point,edge+.32,10.01,blade*span/10,.67,2.95,.083,white,.122)
      }
    }
    if(magny)details.neversSuites(pitStation,wall+12.02)
    if(ricard){
      const service=wall+39.61
      const space=[-31,-15,0,15,31].every(distance=>clear(pitStation(distance,6.25),service+6,wall+10))
      if(space)details.castelletAnnex(pitStation,service)
      const center=wall+15.44,front=center-5
      block(start,center,13.88,0,10,4.13,25,0xaac3d3,-.042,0,true,glass)
      block(start,center,11.98,0,13.2,.42,26.1,grey,0,0,true)
      block(start,center-.86,16.06,0,14.23,.41,26.53,white,.039,0,true,roofMetal)
      block(start,front-3.03,15.71,0,.19,.46,26.67,0x183769)
      for(let pane=-10;pane<=10;pane++){
        const shift=1.25*pane
        block(start,front-.09,14.02,shift,.171,3.84,.082,steel,-.042)
        if(pane%2===0)block(start,front-.77,15.34,shift,4.35,.18,.19,grey,.13)
      }
      for(const level of [12.56,13.11,15.27])block(start,front-.21,level,0,.192,.085,25,white)
      block(start,front-1.66,12.01,0,.24,1.17,25.87,0x17355e)
      decal(start,front-1.81,12.01,0,13.98,1.1,startSign,1)
      for(const end of [-1,1])for(const [stripe,paint] of [0x4879ba,white,0xd32637].entries()){
        block(start,front-1.81,11.84+stripe*.176,9.96*end,.066,.122,5.52,paint)
      }
    }
  }
  if(kyalami){
    const front=wall+12.02,center=front+9.5,redRoof=0xbe2329,charcoal=0x232f39
    for(let serial=0;serial<40;serial++){
      const station=serial*5-97.5,point=pitStation(station,5),section=2*Math.floor(serial/4)-8
      const north=serial<19,trim=north?redRoof:charcoal
      garageSites.push({point,section,front,pitch:5,doors:1,loadingDepth:19})
      block(point,wall+6.1,-.27,0,12.24,.53,5.06,grey)
      for(const lane of [1.72,5.65,6.02])block(point,wall+lane,.012,0,.162,.03,5,white)
      details.serviceBay(point,section,front,5,1,19,11.7,undefined,serial)
      details.loadingBay(point,front+19,5,trim)
      if(serial%4===1)details.pit(pitStation(station+2.5,10),section,front,11.78)
      for(const level of [4.72,8.11,11.69]){
        block(point,center-1.94,level,0,23.53,.32,5.04,white,0,0,true)
        block(point,front-4.23,level,0,.14,.43,5.04,trim)
        block(point,front-4.31,level+.14,0,.045,.055,5.04,steel)
        block(point,center+9.84,level,0,.44,.39,5.04,concrete)
      }
      for(const level of [6.42,9.92]){
        block(point,front-.46,level,0,1.18,3.2,5,0x96b8c7,0,0,false,glass)
        for(let pane=-1;pane<=1;pane++)block(point,front-1.09,level,pane*5/3-.833,.152,3.29,.088,charcoal)
        for(const up of [-1.27,-.53])block(point,front-3.94,level+up,0,.073,.076,5,steel)
        for(let rib=-2;rib<2;rib++)block(point,front-3.94,level-.96,rib*1.25,.069,1.17,.065,steel)
        if(serial%5!==4)decal(point,front-2.65,level-.7,0,4.36,1.7,settings.wet?rainy:crowd,1)
        else block(point,front-2.15,level-.47,0,.67,2.02,1.43,charcoal)
      }
      if(serial%2===0||serial===19){
        block(point,front-3.62,8.14,-2.5,.33,7.19,.24,white,0,0,true)
        for(const height of [7.54,11.17])block(point,front-2.46,height,-2.5,2.59,.142,.142,steel,.34)
      }
      if(serial===19){
        for(const side of [-1,1]){
          block(point,front-4.42,7.42,-2.5+side*.22,.12,8.93,.43,side<0?redRoof:charcoal)
          block(point,front+19.61,7.82,-2.5+side*.22,.35,6.76,.43,side<0?redRoof:charcoal)
        }
      }
    }
    const terrace=pitStation(45,98),floor=14.46,roof=floor+4.1
    block(terrace,center,floor-.19,0,19,.38,98,concrete,0,0,true)
    block(terrace,center,roof+.21,0,20.85,.42,99.4,white,0,0,true,roofMetal)
    for(const side of [-1,1]){
      const edge=center+9.31*side
      block(terrace,edge+side*1.12,roof+.11,0,.17,.77,99.41,redRoof)
      for(const up of [.55,1.15])block(terrace,edge,floor+up,0,.064,.067,98,steel)
      for(let section=-7;section<=7;section++){
        const along=section*7
        block(terrace,edge,floor+2.05,along,.29,4.2,.286,white)
        const anchor=pitStation(45+along,5).y-terrace.y-terrace.grade*along+11.24
        block(terrace,edge-side*1.07,(floor+anchor)*.5,along,.49,floor-anchor,.48,grey,0,0,true)
        if(section===7)continue
        for(const peg of [1.75,3.5,5.25])block(terrace,edge,floor+.57,along+peg,.062,1.15,.069,steel)
        decal(terrace,edge-side*.89,floor+.91,along+3.48,6.18,1.69,settings.wet?rainy:crowd,-side,0xaebbd0)
      }
    }
    for(const shift of [-48.59,48.59]){
      block(terrace,center,roof+.17,shift,20.57,.66,.49,redRoof)
      block(terrace,center,floor+.58,shift,18.75,1.18,.16,grey)
      details.flag(terrace,center,roof+.41,shift,5.47)
    }
    details.highveldDeck(terrace,center,floor,roof,pitStation)
  }
  if(monza){
    let start=-98.15
    const front=wall+12.02
    for(let section=-8;section<12;section++){
      const pitch=section<8?196.3/16:50/4
      const point=pitStation(start+pitch/2,pitch)
      garageSites.push({point,section,front,pitch,doors:3,pitWall:details.monzaBox(point,section,front,pitch)})
      start+=pitch
    }
    details.podium({...pitStation(81,5.73),grade:0})
  }
  garageFacade(scene,garageSites,offset,bay,release,settings.quality)
  const reserved=[]
  if(track.id==='MX'){
    for(const {side,span,front,shift,rows,center} of foroSolSections(path,settings.quality>.8)){
      const point={...center,bank:0,grade:0,width:track.width}
      for(let row=0;row<rows;row++){
        const edge=side*(front+row*.89+.41),up=1.68+row*.62,along=shift-span*.078
        if(!row)details.fans.place(point,edge,up,span*.821,side,along,settings.wet)
        else decal(point,edge,up+.772,along,span*.774,1.56,settings.wet?rainy:crowd,side)
      }
    }
  }
  if(madrid){
    const arc=track.landmarks[11],modules=52,tiers=40
    const stride=(arc.exit-arc.entry)/modules,spread=Math.tan(.5*stride/arc.radius)*2
    const saffron=0xe3a932,wine=0x922b39,navy=0x1d3148
    for(let unit=0;unit<modules;unit++){
      const zone=Math.floor(unit*3/modules),covered=zone!==1
      const distance=arc.entry+(unit+.5)*stride,index=Math.floor(distance/step),ratio=distance/step-index
      const current=get(index),next=get(index+1),sample=current.clone().lerp(next,ratio)
      const normal=new T.Vector2(current.rx,current.rz).lerp(new T.Vector2(next.rx,next.rz),ratio).normalize()
      const point={...sample,y:sample.y+current.bank*(current.width+5.52),rx:normal.x,rz:normal.y,yaw:Math.atan2(normal.y,normal.x),grade:0,bank:0,width:track.width}
      const base=wall+6.71,aisle=unit%4===3,exit=unit%8===3
      if(!clear(point,-base-18,wall+22))continue
      reserved.push([distance,-1])
      const span=edge=>spread*(arc.radius+edge)
      const across=tier=>base+tier*.816+(tier>=18?2.46:0)
      const rise=tier=>1.82+tier*.464+(tier>=18?.82:0)
      const rear=across(tiers-1),top=rise(tiers-1)
      const tone=[wine,wine,saffron,0xcc3534][Math.floor(unit/4)%4]
      block(point,-base,1.08,0,.34,3.19,span(base)+.14,navy)
      if(unit%4===0)decal(point,-base+.19,1.42,0,span(base)-.5,1.37,madridSigns[zone+3],-1)
      for(let tier=0;tier<tiers;tier++){
        const edge=across(tier),level=rise(tier),length=span(edge),opening=exit&&tier>=13&&tier<18
        const lane=opening?3.2:aisle?1.52:0
        block(point,-edge,level,opening?lane/2:0,.856,.476,length+.088-(opening?lane:0),tone)
        if(opening){
          block(point,-edge,level-1.02,-length/2+1.6,.84,.091,3.22,shadow)
          for(const end of [-1,1])block(point,-edge,level,-length/2+1.6+end*1.57,.85,2.11,.092,grey)
          if(tier===17)block(point,-edge,level+.05,-length/2+1.6,.13,2.14,3.19,shadow)
        }
        else if(aisle){
          block(point,-edge-.19,level+.351,(lane-length)/2,.42,.232,lane,concrete)
          if(tier%3===0)block(point,-edge,level+.84,lane-length*.5,.071,1.26,.068,white)
        }
        if(tier===0)details.fans.place(point,-edge,level+.241,length-lane-.32,-1,lane/2,settings.wet)
        else decal(point,-edge,level+1.02,lane/2,length-lane-.24,1.58,settings.wet&&(!covered||tier<4)?rainy:crowd,-1,0xe4c8a2)
      }
      for(const edge of [base,across(17)+1.61,rear]){
        const level=edge===base?1.82:edge===rear?top:rise(17)
        for(const rail of [.62,1.29])block(point,-edge+.43,level+rail,0,.063,.057,span(edge),white)
        for(let post=-2;post<=2;post++)block(point,-edge+.43,level+.74,post*span(edge)/5,.062,1.17,.071,steel)
      }
      block(point,-across(17)-1.61,rise(17),0,2.6,.41,span(across(17)+1.61),concrete)
      block(point,-rear-.44,top*.5-1.72,0,.55,top+3.54,span(rear)+.29,grey,0,0,true)
      for(const ratio of [.23,.51,.77]){
        const tier=Math.floor(tiers*ratio),edge=across(tier),level=rise(tier)
        for(const shift of [-.47,0])block(point,-edge,level/2-1.53,shift*span(edge),.36,level+2.89,.43,steel,0,0,true)
      }
      const flagBase=covered?madridRoof(point,across(4),rear,top,span):top
      if(unit%3===0)details.flag(point,-rear,flagBase,0,5.06)
    }
  }
  if(track.id==='DE3'){
    function ringStand(turn,side,modules,code,title,depth,central){
      const mid=track.landmarks[turn-1],sample=get(Math.round(mid.distance/step))
      const spacing=bay/(1+Math.abs(sample.curve)*(wall+3.91))
      for(let unit=0;unit<modules;unit++){
        const distance=mid.distance+(unit-(modules-1)/2)*spacing
        const row=get(Math.round(distance/step)),point=Object.assign(row.clone(),row,{grade:0,bank:0,width:track.width})
        if(!clear(point,side*(wall+11.2),wall+9.4))continue
        details.terrace(point,side,unit,modules,code,title,depth)
        reserved.push([distance,side])
        for(let level=0;level<depth;level++){
          const horizontal=2.91+level*.83,extra=(horizontal-3.91)*Math.abs(sample.curve)*spacing
          if(extra<.07)continue
          for(const edge of [-1,1])block(point,side*(wall+horizontal),2.12+level*.46,edge*(bay*.5+extra*.25),.84,.14,extra*.5+.12,concrete)
        }
      }
      if(!central)return
      const point=Object.assign(sample.clone(),sample,{grade:0,bank:0,width:track.width})
      const span=46.2,room=501/span,deck=462/span,front=wall+24.15,suite=20,roof=suite+3.84
      const part=(distance,up,along,width,height,length,paint,mat=structure,casts=false)=>block(point,side*distance,up,along,width,height,length,paint,0,0,casts,mat)
      part(front+room/2,5.33,0,room,13.92,span,0xc4c3bb,structure,true)
      for(const level of [suite-7.72,suite-3.86,suite]){
        part(front+room/2,level+1.9,0,room,3.71,span,0x95b8ca,glass,true)
        part(front+room/2-1.39,level,0,room+3.55,.31,span+.43,white,structure,true)
        part(front-3.17,level-.087,0,.15,.44,span+.51,0x21375b)
        for(let post=-11;post<=11;post++){
          const shift=post*span/22
          part(front-.06,level+1.88,shift,.15,3.69,.132,grey)
          part(front-2.88,level+.63,shift,.08,1.27,.08,steel)
        }
        for(const rail of [.48,1.23])part(front-2.89,level+rail,0,.07,.076,span,white)
        if(level<suite)for(let group=-2;group<=2;group++)decal(point,side*(front-1.82),level+.99,group*9.14,8.79,1.65,crowd,side)
      }
      for(let seat=0;seat<46;seat++)for(let row=0;row<2;row++){
        const shift=(seat-22.5)*.96,across=front-2.21+row*1.14,up=suite+.52+row*.23
        part(across,up,shift,.58,.176,.69,0x1d4669)
        part(across+.29,up+.361,shift,.118,.83,.71,0x235175)
        part(across,up-.268-row*.115,shift,.118,.52+row*.23,.138,shadow)
        if(settings.quality>.8)for(const end of [-1,1]){
          part(across+.09,up+.097,shift+end*.355,.052,.29,.057,steel)
          part(across+.016,up+.249,shift+end*.355,.44,.053,.083,shadow)
        }
      }
      for(let row=0;row<2;row++){
        const across=front-2.21+row*1.14,up=suite+.055+row*.23
        if(row)part(across-.12,up-.119,0,1.12,.25,44.42,concrete)
        for(const end of [-1,1])details.fans.boxRow(point,side*across,up,side,end*11.04,row*2+(end>0?1:0))
      }
      part(front+deck/2-2.12,roof,0,deck+4.24,.41,span,white,roofMetal,true)
      part(front-4.17,roof-.11,0,.22,.58,span+.22,0x21375b)
      part(front-4.31,roof-.27,0,.063,.11,span+.22,red)
      for(let rib=-5;rib<=5;rib++){
        part(front-2.04,roof-.31,rib*span/10,4.18,.21,.13,steel)
        block(point,side*(front-1.43),roof-.79,rib*span/10,3.09,.17,.12,steel,-side*.34)
      }
      for(const edge of [front+.085,front+deck-.085]){
        for(let post=-14;post<=14;post++)part(edge,roof+.81,post*span/28,.071,1.23,.071,steel)
        for(const level of [roof+.63,roof+1.37])part(edge,level,0,.084,.074,span,white)
      }
      for(const end of [-1,1]){
        part(front+deck/2,roof+1.37,end*span*.499,deck,.082,.09,white)
        details.flag(point,side*(front+deck-.4),roof+.19,end*21.74,5.03)
      }
      for(let group=-2;group<=2;group++)decal(point,side*(front+1.14),roof+1.09,group*8.21,7.72,1.74,crowd,side)
    }
    ringStand(13,1,11,'C','SACHSKURVE',16,false)
    ringStand(17,-1,9,'S','SÜDTRIBÜNE',18,true)
  }
  const landmarks=({
    IT:[[894,-1,24],[1611,0,12],[2751,1,24],[3027,0,21],[3287,1,24],[4389,0,12],[track.length+monzaTower.station,-1,18,17]],
    BE:[[864,-1,42],[1063,1,76],[1387,0,12]],JP:[[4691,0,23],[2610,0,23]],
    FR:[[759,0,16],[3090,-1,24],[6740,-1,24],[9490,-1,24],[11630,-1,24]],
    DE2:[[18210,0,14]],GB:[[1430,0,16],[2980,-1,26],[3440,1,26],[3865,1,26]],
    AT:[[1262,0,16],[2026,-1,26],[3480,-1,26]],MC:[[1695,0,132],[1873,1,26],[2690,-1,26]],
    US:[[3227,0,16]],BH:[[1152,0,16]],BR:[[867,0,16],[147,1,26],[2960,1,26]],AZ:[[2565,0,195]],
    SG:[[2835,0,65]],AE:[[4335,0,65]],US3:[[2270,-1,280]],
    US9:[...lagunaSpans.map(([station,,,,width])=>[station,0,width<5?18:14]),[856,1,32],[1134,-1,81]],
    MX:[[3540,0,320]],MY:[[4915,-1,214],[5337,-1,55],[0,-1,184],[track.length,-1,211]]
  })[track.id]??[]
  reserveCircuitSites(track,landmarks)
  if(track.id==='IT2')landmarks.push([track.landmarks[1].entry-193,0,17])
  if(monza)for(const turn of track.landmarks)if(turn.turn===6||turn.turn===7)landmarks.push([turn.entry+18,-1,13])
  if(track.id==='AZ')landmarks.push([track.landmarks[17].distance,-1,33])
  if(track.id==='US2')landmarks.push([track.landmarks[11].distance,0,40])
  if(francorchamps){
    landmarks.push([track.landmarks[1].distance+24,0,5])
    landmarks.push(spaEndurance(path,wall,offset,bay,reserved,{block,box,piece,structure,glass,roofMetal,detail:settings.quality>.8}))
  }
  if(istanbul){
    const stone=0xd9ceba,facing=0x23456b,terracotta=0xa3292d
    const radius=10.53,sides=16,frontage=2*radius*Math.tan(Math.PI/sides)
    const cylinder=new T.CylinderGeometry(radius,radius,1,sides),cap=new T.ConeGeometry(12.06,5.61,sides)
    const shaft=new T.CylinderGeometry(.079,.079,4.05,10)
    for(const end of [-1,1]){
      const station=end*(Math.floor(before/bay)*bay+23.53)
      const point={...get(Math.round(station/step)),bank:0,grade:0,width:track.width}
      const center=wall+18.19
      landmarks.push([station<0?station+track.length:station,1,18])
      piece(cylinder,structure,point,center,-1.01,0,1.11,3.14,1.11,stone,0,0,0,true)
      for(let level=0;level<7;level++){
        const floor=.57+level*3.85
        piece(cylinder,glass,point,center,floor+1.93,0,1,3.61,1,0x81abc1,0,0,0,true)
        piece(cylinder,structure,point,center,floor,0,1.129,.36,1.129,stone,0,0,0,true)
        piece(cylinder,structure,point,center,floor+.17,0,1.14,.13,1.14,level===6?terracotta:facing)
        for(let panel=0;panel<sides;panel++){
          const yaw=(panel+.5)*2*Math.PI/sides
          const radial=(distance,up,length,height,depth,color)=>piece(box,structure,point,center+distance*Math.sin(yaw),floor+up,-distance*Math.cos(yaw),length,height,depth,color,yaw)
          radial(radius-.11,1.98,.139,3.51,.18,grey)
          radial(radius+1.19,1.39,frontage*1.12,.084,.089,white)
          if(settings.quality>.8)radial(radius+1.19,.85,frontage*1.12,.057,.076,steel)
          const angle=panel*2*Math.PI/sides
          piece(box,structure,point,center+radius*Math.sin(angle),floor+1.94,-radius*Math.cos(angle),.34,3.92,.31,stone,angle)
          piece(box,structure,point,center+radius*1.133*Math.sin(angle),floor+.85,-radius*1.133*Math.cos(angle),.088,1.22,.076,white,angle)
        }
      }
      piece(cylinder,structure,point,center,27.63,0,1.18,.69,1.18,stone,0,0,0,true)
      piece(cap,structure,point,center,30.74,0,1,1,1,terracotta,0,0,0,true)
      piece(shaft,structure,point,center,34.73,0,1,1,1,grey)
      details.flag(point,center,36.63,0,3.82)
    }
  }
  if(track.id==='PT'){
    const curve=track.landmarks[4],station=curve.entry-68
    const point={...get(Math.round(station/step)),grade:0,bank:0,width:track.width}
    const center=wall+20.46,span=36,deep=15.16,blue=0x225987
    landmarks.push([station,1,34])
    block(point,center,-2.71,0,deep+4.13,6.21,span+3.7,concrete,0,0,true)
    for(let level=0;level<3;level++){
      const floor=.31+4.06*level
      block(point,center,floor,0,deep+3.18,.37,span+2.16,white,0,0,true)
      block(point,center,floor+2.03,0,deep,3.82,span,0x8ab3cd,0,0,true,glass)
      for(const side of [-1,1]){
        const edge=center+side*deep/2
        block(point,edge+side*1.61,floor+.19,0,.134,.51,span+2.25,blue)
        for(const up of [.84,1.44])block(point,edge+side*1.51,floor+up,0,.083,.077,span+1.78,steel)
        for(let bayIndex=0;bayIndex<=8;bayIndex++){
          const shift=span*(bayIndex/8-.5)
          block(point,edge+side*.25,floor+2.05,shift,.81,3.81,.26,white)
          block(point,edge+side*1.51,floor+.93,shift,.074,1.24,.069,steel)
          if(bayIndex===8)continue
          for(let frame=1;frame<4;frame++)block(point,edge+side*.07,floor+2.08,shift+frame*span/32,.114,3.71,.064,grey)
          if((bayIndex+level)%3!==1)decal(point,edge+side*.96,floor+1.15,shift+span/16,3.88,1.72,crowd,-side,0xccd8de)
        }
      }
    }
    const terrace=149/deep,dining=245/deep
    block(point,center,12.53,0,deep+3.72,.36,2*terrace+dining+1.7,white,0,0,true)
    block(point,center,14.81,0,deep,4.15,dining,0x81a9bf,0,0,true,glass)
    block(point,center,17.02,0,deep+4.13,.51,dining+3.71,white,0,0,true,roofMetal)
    const parasol=new T.ConeGeometry(1.48,.51,10)
    for(const side of [-1,1]){
      const depth=side*(dining+terrace)*.5
      for(let column=-3;column<=3;column++){
        block(point,center+side*(deep*.5+.15),14.78,column*dining/6,.28,4.18,.21,steel)
        block(point,center+column*deep/6,13.32,depth+side*terrace*.5,.086,1.21,.089,white)
      }
      block(point,center,13.91,depth+side*terrace*.5,deep,.093,.092,steel)
      for(const end of [-1,1]){
        block(point,center+end*deep*.5,13.91,depth,.093,.092,terrace,steel)
        for(let pole=0;pole<6;pole++)block(point,center+end*deep*.5,13.32,depth+(pole/5-.5)*terrace,.087,1.21,.091,white)
        for(const shift of [-2.16,2.16]){
          const edge=center+end*3.81
          block(point,edge,14.06,depth+shift,.082,2.72,.082,white)
          piece(parasol,structure,point,edge,15.48,depth+shift,1,1,1,shift<0?blue:white)
          details.person(point,edge-.74,12.71,depth+shift-.28,-1,0x315670,1)
        }
      }
      details.flag(point,center+side*6.92,17.29,side*6.84,5.51)
    }
  }
  if(laguna){
    for(const oak of corkscrewOaks){
      const row=get(Math.round(oak.station/step))
      trees.plant(row,-1,oak.offset+track.width-row.width,oak)
    }
    clearance.reserveOaks()
    for(const oak of [...crestOaks(path),...sixthOaks(path),...rahalOaks(path),...fifthOaks(path),...infieldOaks(path),...eleventhOaks(path)]){
      trees.plant(oak.point,Math.sign(oak.offset),Math.abs(oak.offset)+track.width-oak.point.width,oak)
    }
    clearance.reserveGroves()
    for(const oak of raineyOaks){
      const row=get(Math.round(oak.station/step))
      trees.plant(row,Math.sign(oak.offset),Math.abs(oak.offset)+track.width-row.width,oak)
    }
    const tenth=get(Math.round(tenthOak.station/step))
    trees.plant(tenth,1,tenthOak.offset+track.width-tenth.width,tenthOak)
    clearance.reserveTenth()
  }
  if(track.id==='US5'){
    innerLoopTower(path,block,piece,decal,structure,details.screenFace,settings.quality>.8)
    for(const gate of [1956,2022])innerLoopGate(path,gate,block,settings.quality>.8)
    outerLoopScaffold(get(Math.round(outerLoopSite/step)),block,settings.quality>.8)
    landmarks.push([innerLoopSite,1,16],[outerLoopSite,-1,12])
    for(const [station,setback,kind,height] of [[4287,11,0,15.2],[4302,14,1,16.9],[4326,17,0,11.8],[4341,16,1,10.6],[4353,18,0,12.4]]){
      const sample=get(Math.round(station/step))
      trees.plant(sample,1,wall-railInset(sample,1)+setback,{station,kind,height})
    }
    const station=track.landmarks[0].exit+49
    const point={...get(Math.round(station/step)),bank:0,grade:0,width:track.width}
    const blue=0x336e9e
    const support=side=>{
      let limit=wall
      for(let index=-2;index<=Math.ceil(23/step);index++){
        const sample=get(Math.round(station/step)+index)
        const across=side*(sample.width+5.52-railInset(sample,side))
        const east=sample.x+sample.rx*across-point.x,south=sample.z+sample.rz*across-point.z
        limit=Math.max(limit,side*(east*point.rx+south*point.rz))
      }
      return side*(limit+4.12)
    }
    const leftPier=support(-1),rightPier=support(1),room=(leftPier+rightPier)/2,span=rightPier-leftPier+5.12
    const crossing=track.glenBridge,anchor={...get(Math.round(crossing/step)),bank:0,grade:0,width:track.width}
    const turnBank=glenBridgeBank(path,offset,wall,station,point),straightBank=glenBridgeBank(path,offset,wall,crossing,anchor)
    const center=1.85,length=56.1,bay=length/18
    landmarks.push([station,0,23],[crossing,0,24])
    const lattice=texture(256,256,context=>{
      context.strokeStyle='#435973';context.lineWidth=1.65
      context.beginPath()
      for(let line=-256;line<=512;line+=16){
        context.moveTo(line,0);context.lineTo(line+256,256)
        context.moveTo(line,0);context.lineTo(line-256,256)
      }
      context.stroke()
    })
    release.push(lattice)
    const screen=new T.MeshLambertMaterial({map:lattice,side:T.DoubleSide,alphaTest:.38,alphaToCoverage:true})
    block(anchor,center,7.04,0,length,.27,3.6,concrete,0,0,true)
    for(const edge of [-1.63,0,1.63]){
      block(anchor,center,6.777,edge,length,.21,.106,0x284c6b)
      block(anchor,center,6.654,edge,length,.064,.312,blue)
      if(settings.quality>.8)block(anchor,center,6.883,edge,length,.041,.289,steel)
    }
    for(let column=0;column<=18;column++){
      const edge=center+(column-9)*bay
      for(const level of [6.775,10.04])block(anchor,edge,level,0,.184,.27,3.58,blue)
      if(settings.quality>.8){
        block(anchor,edge,6.632,0,.29,.047,3.56,0x254866)
        if(column%3===0){
          block(anchor,edge,6.558,0,.25,.093,1.12,shadow)
          block(anchor,edge,6.501,0,.197,.027,.99,white)
        }
      }
      for(const side of [-1,1]){
        const row=side*1.69
        block(anchor,edge,8.56,row,.16,3.1,.19,white)
        for(const level of [7.21,9.96])block(anchor,edge,level,row+side*.11,.37,.35,.065,steel)
        if(settings.quality>.8)for(const level of [7.21,9.96])for(const bolt of [-.115,.115]){
          block(anchor,edge+bolt,level+.081,row+side*.159,.057,.057,.042,white)
          block(anchor,edge+bolt,level-.081,row+side*.159,.057,.057,.042,0x363e49)
        }
        if(column===18)continue
        const middle=edge+bay/2
        block(anchor,middle,8.59,row,.155,Math.hypot(2.91,bay),.16,white,(column%2?1:-1)*Math.atan2(bay,2.91))
        decal(anchor,middle,8.59,side*1.56,bay,2.91,screen,side<0?0:2)
      }
      if(column<18)piece(box,structure,anchor,edge+bay/2,10.04,0,.096,.109,Math.hypot(bay,3.43),steel,(column%2?1:-1)*Math.atan2(bay,3.43))
    }
    for(const side of [-1,1]){
      for(const level of [6.83,10.07])block(anchor,center,level,side*1.69,length,.26,.21,blue,0,0,true)
      block(anchor,center,8.21,side*1.48,length,.084,.075,steel)
      block(anchor,center,7.78,side*1.9,bay*10,1.73,.1,blue)
      decal(anchor,center,7.78,side*1.96,bay*10,1.73,bridgeSign,side<0?0:2)
      const end=center+side*length/2,pier=end-side*1.83
      for(const face of [-1,1]){
        block(anchor,pier,2.12,face*1.47,.52,9.2,.49,blue,0,0,true)
        block(anchor,pier,-1.22,face*1.47,1.33,3.1,1.33,concrete)
        block(anchor,pier,3.41,0,.18,6.96,.21,white,0,face*.434)
        block(anchor,pier-side*1.34,5.33,face*1.47,.27,3.74,.28,blue,side*.785)
      }
      block(anchor,pier,6.48,0,.69,.34,3.72,steel)
      const base=straightBank(end+side*2.7,0,2.02,1.88)+.045
      const rise=(7.175-base)/2,run=6.24
      for(const [level,ahead] of [[7.175,0],[7.175-rise,8.04]]){
        const across=end+side*1.8
        block(anchor,across,level-.12,ahead,3.6,.24,1.8,steel,0,0,true)
        for(const rail of [-1,1]){
          const foot=straightBank(across+rail*1.66,ahead)-.36
          block(anchor,across+rail*1.66,(level+foot)/2,ahead,.23,level-foot,.24,grey)
          block(anchor,across+rail*1.66,level+.52,ahead+(ahead?.84:-.84),.082,1.11,.082,white)
        }
        for(const height of [.52,1.09])block(anchor,across,level+height,ahead+(ahead?.84:-.84),3.42,.075,.081,white)
        const lane=across+side*(ahead?.9:-.9),direction=ahead?-1:1,midpoint=level-rise/2
        for(let tread=0;tread<24;tread++){
          const progress=(tread+.5)/24
          block(anchor,lane,level-rise*(tread+1)/25-.049,ahead+direction*(.9+run*progress),1.69,.098,.277,steel)
        }
        for(const rail of [-1,1]){
          const edge=lane+rail*.82,angle=-direction*Math.atan2(rise,run),span=Math.hypot(rise,run)
          block(anchor,edge,midpoint-.115,4.02,.125,.26,span,blue,0,angle)
          block(anchor,edge,midpoint+1.09,4.02,.067,.068,span,white,0,angle)
          for(let post=0;post<=6;post++)block(anchor,edge,level+.52-rise*post/6,ahead+direction*(.9+run*post/6),.076,1.15,.076,steel)
        }
      }
      block(anchor,end+side*2.7,base-.745,0,2.02,1.49,1.88,concrete)
      for(let visitor=0;visitor<4;visitor++)details.person(anchor,center+side*(15.41+visitor*2.17),7.175,visitor%2?.74:-.61,side,[white,red,grey,blue][visitor],visitor%3)
    }
    for(const side of [-1,1]){
      const edge=side<0?leftPier:rightPier
      for(const direction of [-1,1]){
        block(point,edge,2.28,direction*2.44,.54,8.74,.54,steel,0,0,true)
        block(point,edge,-.21,direction*2.44,1.37,2.16,1.39,concrete)
        block(point,edge,3.87,direction*.089,.23,6.63,.21,grey,0,direction*.8)
        block(point,edge-side*1.06,4.99,direction*2.43,.25,3.84,.29,steel,side*.72)
      }
      block(point,edge,6.49,0,1.59,.49,6.92,concrete)
      const lane=edge+side*1.72,floor=8.01,start=7.57,run=13.44,midway=start+run/2
      const pad=start+run+.825,base=turnBank(lane,pad,2.42,1.65)+.045
      block(point,lane,floor-.17,5.37,2.29,.34,4.4,grey)
      block(point,lane,base-.46,pad,2.42,.92,1.65,concrete)
      const drop=floor-base,gradient=-Math.atan2(drop,run),flight=Math.hypot(drop,run)
      const steps=Math.ceil(drop/.19)-1,depth=run/steps
      for(let stepIndex=0;stepIndex<steps;stepIndex++){
        block(point,lane,floor-(stepIndex+1)*drop/(steps+1)-.0915,start+(stepIndex+.5)*depth,2.19,.183,depth+.008,steel)
      }
      block(point,lane,floor+1.115,3.097,1.49,2.23,.121,blue)
      block(point,lane,floor+1.46,3.168,1.26,1.22,.048,0x44667a)
      block(point,lane,floor+.99,3.231,1.19,.069,.097,white)
      for(const rail of [-1,1]){
        const across=lane+rail*1.07,foot=turnBank(across,start-.37)-.36
        block(point,across,floor+1.04,5.37,.073,.078,4.4,white)
        block(point,across,floor+1.04-drop/2,midway,.068,.073,flight+.24,white,0,gradient)
        block(point,across,floor-.17-drop/2,midway,.212,.37,flight+.23,grey,0,gradient)
        for(let peg=0;peg<=10;peg++)block(point,across,floor+.38-peg*drop/10,start+peg*run/10,.071,1.31,.071,steel)
        for(let post=0;post<3;post++)block(point,across,floor+.45,3.17+post*4.4/3,.089,1.26,.089,steel)
        block(point,across,(floor-.26+foot)/2,start-.37,.229,floor-.26-foot,.217,grey)
      }
    }
    block(point,room,7.34,0,span,1.34,6.34,blue,0,0,true)
    block(point,room,9.29,0,span-.31,2.47,6.05,0x93b5cc,0,0,true,glass)
    block(point,room,10.68,0,span+.4,.34,7.35,white,0,0,true,roofMetal)
    const panes=Math.round((span-.46)/2.14),pitch=(span-.46)/panes
    for(let pane=0;pane<=panes;pane++){
      const east=room+(pane-panes/2)*pitch
      for(const side of [-1,1]){
        block(point,east,9.29,side*3.08,.13,2.47,.14,white)
        block(point,east,6.56,side*2.86,.09,.78,.13,grey)
        if(pane<panes)block(point,east+pitch/2,6.51,side*2.85,Math.hypot(pitch,.72),.135,.144,steel,(pane%2?1:-1)*Math.atan2(.72,pitch))
        if(settings.quality>.8){
          block(point,east,10.438,side*3.318,.074,.089,.657,steel)
          block(point,east,6.23,side*2.966,.274,.244,.055,0x424e56)
          for(const shift of [-.082,.082])block(point,east+shift,6.23,side*3.012,.053,.057,.052,white)
        }
      }
    }
    for(const edge of [-2.87,0,2.87]){
      block(point,room,6.11,edge,span,.164,.34,grey)
      block(point,room,6.38,edge,span,.531,.083,0x344653)
      block(point,room,6.636,edge,span,.089,.326,steel)
    }
    if(settings.quality>.8)for(let panel=0;panel<=panes;panel+=2){
      const across=room+(panel-panes/2)*pitch
      block(point,across,6.409,0,.108,.409,5.62,0x3c4f5d)
      block(point,across,6.221,0,.223,.048,5.79,steel)
    }
    for(const side of [-1,1]){
      block(point,room,10.47,side*3.62,span+.39,.157,.129,steel)
      block(point,room,10.379,side*3.589,span+.31,.058,.079,shadow)
      block(point,room,8.042,side*3.17,span,.081,.321,white)
      block(point,room,7.97,side*3.178,span,.065,.243,0x263c4d)
      block(point,room,7.39,side*3.24,span,.085,.08,white)
      decal(point,room,7.31,side*3.32,span-.37,1.23,bridgeSign,side===-1?0:2)
      for(let zone=-1;zone<=1;zone++)decal(point,room+zone*span*.31,8.87,side*3.15,span*.288,1.55,crowd,side===-1?0:2,0x88959f)
    }
  }
  if(track.id==='DE'){
    const turn=track.landmarks[0],station=turn.entry
    const start=get(Math.round(station/step)),point={...start,grade:0,bank:0,width:track.width}
    landmarks.push([turn.distance,-1,65])
    const offset=turn.radius+wall+18.4,fascia=0xb62332
    const top=12.24
    block(point,4.22,1.93,offset,33.16,11.06,11.21,0x54656e,0,0,true)
    block(point,4.22,7.63,offset-1.93,35.12,.42,15.81,concrete,0,0,true)
    block(point,4.22,top,offset-.79,35.56,.53,14.22,white,0,0,true)
    block(point,4.22,top-.23,offset-7.93,35.64,.69,.19,fascia)
    for(const side of [-1,1]){
      const edge=4.22+side*8.32
      block(point,edge,9.87,offset,16.31,4.14,11.76,0x9fbac4,0,0,true,glass)
      for(let mullion=-4;mullion<=4;mullion++){
        const across=edge+mullion*2.03
        block(point,across,9.87,offset-5.94,.091,4.18,.138,grey)
        block(point,across,8.47,offset-9.74,.074,1.28,.084,steel)
        block(point,across,2.63,offset-5.77,.29,9.59,.484,steel)
      }
      for(const height of [8.32,9.03])block(point,edge,height,offset-9.74,16.64,.065,.076,white)
      decal(point,edge,8.74,offset-8.26,15.75,1.8,crowd,0,0xced2c4)
      details.flag(point,edge+side*7.46,top+.265,offset+4.41,5.56)
      for(let slat=0;slat<5;slat++)block(point,edge,11.34+slat*.13,offset-6.18-slat*.33,16.62,.078,.27,grey,0,.176)
    }
    block(point,4.22,6.91,offset-9.81,33.01,1.65,.17,shadow)
    decal(point,4.22,6.91,offset-9.96,32.72,1.61,bridgeSign,0)
  }
  if(track.id==='ES'){
    const station=track.landmarks[8].exit+181
    landmarks.push([station,0,22])
    const point={...get(Math.round(station/step)),grade:0,bank:0,width:track.width}
    const span=60,depth=900/span,ink=0x23333e,carmine=0xb91b2b
    const part=(east,up,along,width,height,length,paint,casts=false,mat=structure)=>block(point,east,up,along,width,height,length,paint,0,0,casts,mat)
    for(const side of [-1,1]){
      const edge=side*(span/2+4.66),height=side>0?30:22.6
      part(edge,height/2-2.52,0,9.32,height+5.04,depth,ink,true)
      part(edge,height-.19,0,9.73,.38,depth+.33,carmine,true)
      for(const end of [-1,1]){
        const shift=end*(depth/2+.04)
        part(edge+side*1.22,height*.5,shift,4.63,height-.86,.12,0x81a4bb,true,glass)
        for(let level=1;level*3.6<height;level++)part(edge+side*1.22,level*3.6,shift+end*.08,4.76,.14,.09,steel)
        for(let rib=0;rib<6;rib++)part(edge+side*(rib*.923-1.09),height*.5,shift+end*.13,.124,height-.77,.18,ink)
        part(edge-side*3.92,height*.5,shift,.93,height,.21,carmine)
      }
      part(edge-side*4.74,8.51,0,.18,18.63,depth-.17,grey)
      for(let slat=0;slat<12;slat++)part(edge-side*4.91,8.51,(slat-5.5)*1.18,.46,18.63,.112,ink)
      for(let wing=0;wing<4;wing++)details.flag(point,edge,height,wing*3.32-5.01,4.94)
    }
    part(0,14.13,0,span,1.34,depth,ink,true)
    part(0,17.54,0,span,5.46,depth-1.11,0x90afbc,true,glass)
    part(0,20.54,0,span,.51,depth+.12,white,true)
    for(let rib=-12;rib<=12;rib++){
      const edge=rib*span/24
      part(edge,13.19,0,.23,.57,depth+.28,steel)
      for(const side of [-1,1]){
        const shift=side*(depth*.5-.42)
        part(edge,17.51,shift,.123,5.6,.29,ink)
        part(edge,21.62,side*7.39,.076,1.63,.071,steel)
        if(rib%2===0&&rib<12)block(point,edge+2.5,17.53,shift+side*.27,7.44,.28,.27,white,rib%4?.83:-.83,0,true)
      }
    }
    for(const side of [-1,1]){
      part(0,20.68,side*7.65,span,.89,.34,carmine)
      part(0,14.21,side*7.59,span,.44,.26,white)
      for(const rail of [21.41,22.31])part(0,rail,side*7.39,span,.087,.079,steel)
      for(let section=0;section<5;section++)decal(point,(section-2)*11.72,21.67,side*6.55,11.48,1.69,crowd,side>0?2:0,0xced0d0)
    }
    for(let beam=-3;beam<=3;beam++){
      part(0,12.82,beam*2.19,span,.91,.196,grey)
      part(0,12.38,beam*2.19,span,.089,.62,ink)
    }
    part(0,13.28,-7.85,28.48,2.22,.46,ink)
    decal(point,0,13.28,-8.12,28.31,2.16,bridgeSign,0)
  }
  if(track.id==='BH'){
    const {station,edge,mast}=sakhirTower(track),base=get(Math.round(station/step))
    details.flag({...base,width:track.width,bank:0},edge,mast,0,6.3)
    landmarks.push([station,1,35])
  }
  if(track.id==='SG')marinaPromenade(scene,path,offset,wall,block,piece,structure,release,details)
  let poolClock
  const harbourPlots=[]
  if(monaco){
    monteCarloPavement(scene,path,offset,release)
    const casino=track.landmarks[3].distance
    const hairpin=track.landmarks[5]
    hairpinSuites(get(Math.round(hairpin.distance/step)),hairpin.radius,wall,block,piece,decal,structure,glass,release,details,harbourPlots,settings.quality>.8)
    landmarks.push([hairpin.distance,1,47])
    landmarks.push([track.landmarks[0].distance,-1,37])
    landmarks.push([casino,1,48])
    casinoSquare(get(Math.round(casino/step)),block,piece,decal,structure,glass,release)
    const deck=get(Math.round(1695/step)).y+10.24
    const umbrella=new T.ConeGeometry(1.37,0.56,10)
    const poolStation=(track.landmarks[13].exit+track.landmarks[14].entry)/2
    const pool=get(Math.round(poolStation/step))
    poolClock=rainierPool(pool,wall,block,piece,decal,structure,release,umbrella,details,settings.quality>.8)
    harbourPlots.push([pool,wall+13.92,13.23,30.19],[pitStation((after-before)/2,after+before),wall+12.87,12.92,(after+before)/2])
    landmarks.push([poolStation,1,47])
    const limestone=0xe9e4d7,sunshade=0xf1ebdc,blue=0x275a7d
    for(let unit=0;unit<10;unit++){
      const sample=get(Math.round((1641+12*unit)/step))
      const point={...sample,y:deck,bank:0,grade:0,width:track.width}
      const rise=deck-(sample.y+8.73)
      block(point,0,-rise/2,0,20.91,rise+0.05,12.76,limestone,0,0,true)
      block(point,0,0,0,22.12,0.41,12.84,limestone)
      for(let level=0;level<5;level++){
        const floor=level*3.23,front=-8.24+level*0.38
        block(point,0,floor+1.72,0,13.94-level*0.57,3.22,12.66,limestone,0,0,true)
        for(const side of [-1,1]){
          block(point,side*(front+0.37),floor+1.72,0,0.44,2.98,12.64,0x8cacc3,0,0,false,glass)
          block(point,side*(front-1.71),floor+0.71,0,0.09,0.91,12.62,blue)
          block(point,side*(front-1.71),floor+1.23,0,0.13,0.086,12.62,limestone)
          for(const shift of [-4,0,4]){
            block(point,side*(front-0.89),floor+1.7,shift-2,2.06,3.17,0.15,limestone)
            if((unit+level+shift)%3===0)block(point,side*(front-0.81),floor+2.63,shift,1.72,0.115,3.77,sunshade,side*0.23)
          }
        }
        block(point,0,floor+3.23,0,2*(1.86-front),0.29,12.77,limestone,0,0,true)
      }
      for(const side of [-1,1]){
        block(point,side*7.95,16.83,0,0.091,1.21,12.76,steel)
        for(const shift of [-3.12,3.12]){
          piece(umbrella,structure,point,side*5.15,18.59,shift,1,1,1,(unit+side)%3?sunshade:blue)
          block(point,side*5.15,17.44,shift,0.086,2.47,0.086,limestone)
        }
      }
      if(unit===4||unit===5)block(point,0,16.37,0,5.91,0.18,12.08,0x459ba7)
    }
  }
  if(track.id==='CA'){
    const hairpin=track.landmarks[9],final=track.landmarks[13]
    landmarks.push([1740,0,24],[hairpin.entry-172,-1,22],[final.entry-94,1,22],[final.exit+49,1,35])
    const center=get(Math.round(hairpin.distance/step))
    for(let index=0;index<6;index++){
      const along=(index-2.5)*bay,point=center.clone()
      Object.assign(point,center,{x:center.x+center.rz*along,z:center.z-center.rx*along,grade:0,bank:0})
      if(clear(point,-wall-10.61,wall+9.2))details.terrace(point,-1,index,6,'15','ÉPINGLE',18)
    }
    reserved.push([hairpin.distance,-1])
  }
  if(track.id==='NL'){
    const corner=track.landmarks[3],station=(corner.entry+corner.exit)/2
    landmarks.push([station,1,26])
    const point={...get(Math.round(station/step)),grade:0},front=wall+7.4
    const amber=0xf37d26,timber=0xb29173,depth=437/32
    block(point,front+4.66,0.43,0,16.27,7.02,38.1,concrete,0,0,true)
    block(point,front+4.21,4.09,0,19.68,0.43,42.1,timber,0,0,true)
    block(point,front+depth/2,6.55,0,depth,4.48,32,0xacc4cd,0,0,true,glass)
    block(point,front+depth/2,9.01,0,depth+2.1,0.48,34,white,0,0,true)
    block(point,front-1.13,8.92,0,0.21,0.64,34,shadow)
    for(let post=-8;post<=8;post++){
      block(point,front-0.074,6.59,post*2,0.16,4.51,0.098,shadow)
      block(point,front-3.61,1.72,post*2,0.29,4.66,0.35,timber)
      if(Math.abs(post)>4)for(let slat=0;slat<3;slat++){
        block(point,front-0.41,6.55,post*2-Math.sign(post)*slat*0.63,0.34,4.44,0.128,timber)
      }
    }
    for(let post=-14;post<=14;post++)block(point,front-5.48,4.91,post*1.49,0.065,1.24,0.065,steel)
    for(const height of [4.61,5.03,5.52])block(point,front-5.48,height,0,0.082,0.075,41.92,white)
    for(const side of [-1,1]){
      for(const height of [4.61,5.03,5.52])block(point,front+4.24,height,side*20.86,19.41,0.077,0.08,white)
      for(let post=1;post<=13;post++)block(point,front-5.48+post*1.49,4.91,side*20.86,0.065,1.24,0.065,steel)
      for(let panel=0;panel<5;panel++)block(point,front+panel*depth/5,6.52,side*16.06,0.11,4.48,0.13,shadow)
      block(point,front-1.26,8.78,side*12.96,0.09,0.22,8.02,amber)
      decal(point,front-2.42,5.19,side*14.91,9.83,1.71,crowd,1,0xe3bf98)
      decal(point,front-4.39,5.19,side*5.81,10.8,1.71,crowd,1,0xe6b38d)
    }
    const lounge=texture(1024,96,context=>{
      context.fillStyle='#17293c';context.fillRect(0,0,1024,96)
      context.fillStyle='#eb7926';context.fillRect(8,9,12,78)
      context.fillStyle='#f8f2ee';context.font='bold 63px Arial';context.fillText('DUTCH GRAND PRIX LOUNGE',37,71,959)
    })
    release.push(lounge)
    decal(point,front-1.28,8.78,0,17.86,1.56,lit(lounge),1)
  }
  function spectatorZones(){
    const turns=track.landmarks
    if(track.id==='AE')return [
      [turns[4].entry-156,1,12,'N','NORTH',16],
      [turns[4].exit+16,1,8,'NE','HAIRPIN EXIT',14],
      [turns[5].entry-213,1,17,'W','WEST',16],
      [turns[8].entry-171,1,13,'S','SOUTH',16],
      [turns[8].exit+21,1,11,'M','MARINA',15]
    ]
    if(track.id==='AZ')return [
      [turns[0].entry-44,1,3,'T1','ABŞERON',16],
      [turns[2].entry-119,1,9,'T3','BULVAR',14],
      [turns[12].entry-104,1,8,'T12','İÇƏRİŞƏHƏR',11]
    ]
    if(track.id==='MX')return [
      [turns[0].entry-214,-1,15,'T1','MOISÉS SOLANA',22],
      [turns[3].entry-185,1,14,'T4','ZONA AZUL',19],
      [turns[6].entry-137,1,11,'T7','ESES',16]
    ]
    if(track.id==='US3')return [
      [turns[4].entry-225,-1,16,'T5','KOVAL',18],
      [turns[5].entry-134,1,9,'T6','SPHERE',16],
      [turns[13].entry-152,1,11,'T14','THE STRIP',17],
      [turns[16].entry-183,1,13,'T17','HARMON',16]
    ]
    if(track.id==='RU')return [
      [turns[1].entry-203,-1,16,'T2','ВИТАЛИЙ ПЕТРОВ',21],
      [turns[3].entry-119,-1,9,'T4','ОЛИМПИЙСКИЙ ПАРК',17],
      [turns[12].entry-142,-1,11,'T13','СТАДИОН',15]
    ]
    if(ricard)return [
      [turns[0].entry-131,1,10,'T1','VERRERIE',14],
      [turns[7].entry-176,1,14,'T8','CHICANE',18],
      [turns[8].exit+15,-1,9,'T9','MISTRAL',16],
      [turns[14].entry-86,-1,7,'T15','VIRAGE DU PONT',19],
      [turns[14].exit+19,-1,9,'P','PONT SORTIE',18]
    ]
    if(estoril)return [
      [turns[0].entry-135,-1,11,'1','CURVA UM',18],
      [turns[5].entry-143,1,11,'6','PARABÓLICA INTERIOR',14],
      [turns[12].exit+19,-1,16,'13','AYRTON SENNA',21]
    ]
    if(miami)return [
      [turns[0].entry-103,-1,8,'1','TURN ONE',19],
      [turns[10].entry-191,1,15,'11','BEACH',17],
      [turns[16].entry-194,1,15,'17','HAIRPIN',19]
    ]
    if(track.id==='US4')return [
      [turns[0].entry-167,-1,13,'T1','FIRST TURN',21],
      [turns[4].entry-112,1,9,'T5','INFIELD',13],
      [turns[7].entry-171,-1,13,'T8','ESSES',14],
      [turns[12].exit+15,-1,8,'T13','BANKING',18]
    ]
    if(madrid)return [
      [turns[2].exit+15,-1,9,'3','IFEMA',17],
      [turns[3].exit+14,1,12,'4A','AVENIDA',19],
      [turns[9].entry-143,1,11,'10','LAS CÁRCAVAS',22],
      [turns[12].entry-146,1,11,'13A','VALDEBEBAS',18],
      [turns[13].entry-58,1,4,'14A','VALDEBEBAS',16],
      [turns[14].exit+16,-1,9,'14B','CURVA 15',19]
    ]
    if(track.id==='AR')return [
      [turns[0].entry-191,-1,13,'4','CURVÓN',18],
      [turns[6].entry-97,-1,7,'7','GRANDE',17],
      [turns[9].entry-162,-1,13,'15','HORQUILLA',23],
      [turns[9].exit+12,-1,4,'16','SALIDA',21]
    ]
    if(track.id==='BR2')return [
      [turns[5].exit+16,-1,Math.floor((turns[6].entry-turns[5].exit-26)/bay),'A','RETA OPOSTA',26],
      [turns[6].exit+19,-1,10,'B','NORTE',22],
      [turns[0].entry-211,-1,15,'C','CURVA UM',16]
    ]
    if(track.id==='US6')return [
      [turns[0].entry-184,1,14,'E','TURN ONE',17],
      [turns[0].exit+24,1,13,'S','SOUTH VISTA',15],
      [turns[1].exit+56,1,8,'SE','TURN TWO',14],
      [turns[2].entry-148,1,10,'NE','TURN THREE',14],
      [turns[2].exit+24,1,13,'N','NORTH VISTA',15],
      [turns[3].exit+22,1,14,'J','TURN FOUR',17]
    ]
    if(track.id==='DE3')return [
      [turns[0].exit+34,-1,12,'N','NORDTRIBÜNE',16],
      [turns[7].entry-158,-1,13,'M','MERCEDES',17],
      [turns[11].entry-135,-1,10,'A','MOTODROM',15]
    ]
    if(track.id==='DE')return [
      [turns[0].entry-147,-1,12,'T3','YOKOHAMA S',14],
      [turns[6].entry-136,-1,11,'T10','DUNLOP',14],
      [turns[12].entry-138,1,11,'T12','VEEDOL',16]
    ]
    if(track.id==='IT3')return [
      [turns[2].exit+18,-1,10,'P','POGGIO SECCO',14],
      [turns[3].entry-124,1,10,'M','MATERASSI',16],
      [turns[13].entry-119,-1,10,'B','BIONDETTI',14]
    ]
    if(track.id==='US5')return [
      [turns[4].entry-158,-1,12,'I','INNER LOOP',14]
    ]
    if(track.id==='PT')return [
      [turns[0].entry-177,-1,14,'1','PRIMEIRA',15],
      [turns[4].entry-155,-1,11,'5','TORRE VIP',16],
      [turns[7].entry-96,-1,8,'8','PORTIMÃO',14],
      [turns[14].exit+15,-1,6,'15','GALP',15]
    ]
    if(istanbul)return [
      [turns[0].entry-104,1,8,'T1','ISTANBUL',15],
      [turns[7].entry-202,1,16,'T8','FOUR APEX',17],
      [turns[11].entry-193,1,15,'T12','STADIUM',15]
    ]
    if(kyalami)return [
      [turns[2].entry-135,1,11,'3','CROWTHORNE',16],
      [turns[5].entry-108,-1,9,'6','SUNSET',14],
      [turns[9].entry-136,-1,10,'10','LEUKOP',15]
    ]
    if(magny)return [
      [turns[4].entry-198,-1,15,'A','ADÉLAÏDE',17],
      [turns[7].exit+12,-1,10,'B','180°',14],
      [turns[14].entry-154,-1,12,'C','LYCÉE',15]
    ]
    if(monza)return [
      [432,1,13,6,'ALTA VELOCITÀ',15],[516,-1,9,8,'PRIMA VARIANTE',17],
      [turns[3].entry-124,-1,8,9,'SECONDA VARIANTE',13],
      [1920,1,7,10,'ROGGIA',14],[3420,1,11,12,'ASCARI TRE',15],
      [3474,-1,7,16,'ASCARI',14],[turns.find(turn=>turn.turn===10).exit+32,1,9,18,'USCITA ASCARI',13],
      [4596,-1,16,21,'PARABOLICA',16],[turns.find(turn=>turn.turn===11).exit+78,1,7,23,'PARABOLICA INTERNA',14],
      [5400,-1,8,24,'VEDANO',13]
    ]
    if(track.id==='AT')return [
      [turns[2].entry-142,-1,11,3,'SPIELBERG',16],
      [turns[9].exit+14,-1,11,10,'SPIELBERG',14]
    ]
    if(track.id==='BE')return [
      [turns[0].exit+76,-1,17,1,'LA SOURCE',16],
      [turns[0].exit+293,-1,15,2,'EAU ROUGE',13],
      [turns[3].exit+32,-1,12,3,'RAIDILLON',19]
    ]
    if(track.id==='JP')return [
      [turns[0].entry-156,-1,12,'A1','FIRST TURN',13],
      [turns[1].exit+12,-1,8,'B1','SECOND TURN',16],
      [turns[15].entry-123,-1,10,'Q1','CHICANE',14]
    ]
    const named=name=>turns.find(mark=>mark.name?.toUpperCase()===name)??{entry:NaN}
    if(track.id==='CA')return [
      [turns[9].entry-125,-1,9,'21','ÉPINGLE',16],
      [turns[9].exit+22,-1,6,'24','ÉPINGLE',16]
    ]
    if(track.id==='AU')return [
      [turns[1].exit+16,1,9,'T2','BRABHAM',17],
      [turns[9].exit+16,-1,10,'T10','WAITE',15]
    ]
    if(track.id==='SG')return [[turns[0].entry-105,1,9,'T1','SHEARES',17]]
    if(track.id==='SA')return [
      [turns[0].entry-77,1,6,'A','CORNICHE',17],
      [turns[12].entry-166,1,13,'B','NORTH HAIRPIN',19],
      [turns[12].exit+12,1,6,'C','NORTH EXIT',16],
      [turns[26].entry-142,1,11,'D','SOUTH HAIRPIN',19],
      [turns[26].exit+16,1,5,'E','SOUTH EXIT',16]
    ]
    if(track.id==='QA')return [[turns[1].entry-131,1,10,'T2','SWEEPER',16]]
    if(track.id==='BH')return [
      [turns[0].entry-163,-1,13,'T1','SCHUMACHER',15],
      [turns[1].entry-57,1,5,'T2','ESSES',14],
      [turns[9].exit+81,1,14,'','OASIS',15]
    ]
    if(shanghai)return [[turns[0].entry-154,-1,10,'B','SPIRAL APPROACH',14]]
    if(track.id==='GB')return [
      [named('LUFFIELD').entry-82,-1,7,1,'LUFFIELD',15],
      [named('COPSE').entry-144,-1,11,2,'COPSE',14],
      [named('MAGGOTTS I').entry-129,1,10,3,'MAGGOTTS',15],
      [named('BECKETTS I').entry-44,-1,5,4,'BECKETTS',17],
      [named('STOWE').entry-145,-1,12,7,'STOWE',16]
    ]
    if(track.id==='FR')return [
      [named('TERTRE ROUGE').entry-105,1,8,'T2','TERTRE ROUGE',14],
      [named('MULSANNE').entry-92,1,10,'','MULSANNE',13],
      [named('PORSCHE').entry-90,-1,10,'','PORSCHE',15],
      [named('FORD I').entry-151,-1,5,'T28','MAISON BLANCHE',13],
      [named('FORD I').entry-79,-1,5,'T29','HILL',13],
      [named('RACCORDEMENT II').exit+12,-1,4,'T23','RACCORDEMENT',14]
    ]
    if(track.id==='IT2')return [
      [named('TAMBURELLO I').entry-86,-1,11,1,'TAMBURELLO',16],
      [named('TOSA').entry-68,1,9,7,'TOSA',15],
      [named('ACQUE MINERALI I').entry-76,-1,11,9,'ACQUE MINERALI',15],
      [named('RIVAZZA I').entry-80,1,9,16,'RIVAZZA',14]
    ]
    if(track.id==='US')return [
      [named('BIG RED').entry-78,1,6,1,'TURN 1',16],
      [named('HAIRPIN').entry-84,1,10,11,'TURN 11',15],
      [named('STADIUM').entry-157,1,12,12,'TURN 12',17],
      [named('INFIELD III').entry-109,1,9,15,'TURN 15',16],
      [named('FINAL CORNER').entry-74,1,9,20,'FINAL CORNER',14]
    ]
    if(track.id==='NL')return [
      [named('TARZANBOCHT').entry-129,-1,11,1,'TARZANBOCHT',17],
      [named('HUGENHOLTZ').entry-94,1,8,3,'HUGENHOLTZ',15],
      [named('ARIE LUYENDYK').entry-78,-1,7,14,'ARIE LUYENDYK',14]
    ]
    if(track.id==='BR')return [
      [named('S DO SENNA I').entry-92,-1,8,'M','S DO SENNA',16],
      [named('CAFÉ').entry-99,1,16,'A','ARQUIBANCADAS',17]
    ]
    if(monaco)return [
      [track.length-67,-1,6,'X1','BOULEVARD ALBERT IER',8],
      [51,-1,6,'X2','BOULEVARD ALBERT IER',8],
      [track.landmarks[3].entry-35,-1,3,'B','PLACE DU CASINO',8],
      [track.landmarks[11].exit+12,1,6,'K','QUAI ALBERT IER',11],
      [track.landmarks[13].exit+13,-1,4,'N','PISCINE',8]
    ]
    if(track.id==='ES')return [
      [named('ELF').entry-162,-1,13,'A','ELF',17],
      [named('CAMPSA').entry-131,-1,11,9,'CAMPSA',13],
      [named('LA CAIXA').entry-143,1,12,10,'LA CAIXA',15]
    ]
    if(track.id==='HU')return [
      [named('HAIRPIN').entry-252,-1,19,1,'HUNGARORING',17],
      [named('STADIUM').entry-122,-1,10,12,'STADIUM',14],
      [named('FINAL CORNER').entry-78,-1,7,14,'FINAL CORNER',15]
    ]
    return []
  }
  function mappedTerrace(station,near,far,length,modules,code,title,rows,projection,side=Math.sign(near),stationLength){
    const center=typeof projection==='number'?pitStation(projection,length):projection??get(Math.round(station/step))
    const yaw=center.yaw+Math.atan2(far-near,length)
    const span=Math.hypot(length,far-near)/modules,rx=Math.cos(yaw),rz=Math.sin(yaw)
    const east=center.x+center.rx*(near+far)/2-rx*side*(wall+2.61)
    const south=center.z+center.rz*(near+far)/2-rz*side*(wall+2.61)
    const stride=stationLength===undefined?span:stationLength/modules
    for(let index=0;index<modules;index++){
      const slot=index-(modules-1)*.5,along=slot*span,distance=station+slot*stride
      const front=get(Math.round((distance+stride/2)/step)),back=get(Math.round((distance-stride/2)/step))
      const point={x:east+rz*along,z:south-rx*along,y:(front.y+back.y)/2,grade:(front.y-back.y)/span,bank:0,width:track.width,rx,rz,yaw,ramp:true}
      details.terrace(point,side,index,modules,code,title,rows,span)
      reserved.push([(distance+track.length)%track.length,side])
    }
  }
  if(lemans){
    const bridge=get(Math.round(759/step))
    function panorama(start,end,near,far,bays,code,title,rows){
      const offset=(start+end)/2
      const center={x:bridge.x+bridge.rz*offset,z:bridge.z-bridge.rx*offset,rx:bridge.rx,rz:bridge.rz,yaw:bridge.yaw}
      mappedTerrace(759+offset,near,far,end-start,bays,code,title,rows,center,-1,end-start)
    }
    panorama(-179.01,-121.65,-35.24,-47.11,5,'T9','GOODYEAR',13)
    panorama(-63.76,-25.61,-57.87,-43.58,4,'T8','PANORAMA',17)
    panorama(55.17,87.49,-45.62,-57.69,3,'T7','RONDEAU',17)
    panorama(88.68,121,-56.82,-68.89,3,'T6','BELL',17)
  }
  if(laguna){
    mappedTerrace(1097.8,-56.9,-40.4,69.5,6,'E','TURN 4',18)
    mappedTerrace(1169.8,-41.1,-33.6,71.1,6,'F','TURN 4',18)
  }
  if(glen){
    mappedTerrace(-162.4,-25.2,-25.5,69.4,6,'11','TURN ELEVEN',16,-162.4)
    mappedTerrace(-13.6,-26.9,-26.3,139.8,12,'F','FRONTSTRETCH',40,-13.6)
    mappedTerrace(84.4,38.6,39.3,171.7,13,'P','PIT STRAIGHT',13,84.4)
    mappedTerrace(264.9,-29.9,-35.6,63.1,6,'90','THE 90',6,264.9)
    mappedTerrace(343,-39.7,-14.7,57.1,5,'1A','THE 90',32,370.55,-1,22.5)
    mappedTerrace(392,17.1,77.5,-14.9,5,'1B','THE 90',33,432.55,-1,37.5)
    mappedTerrace(619,251.7,309,-25.8,5,'2','THE ESSES',24,351.3,-1,58.7)
    mappedTerrace(1008,446,487.1,-45.9,5,'3','THE ESSES',13,12.15,1,55)
    mappedTerrace(4708,370.9,346.9,56.2,5,'10A','TURN TEN',38,-413.7,1,44)
    mappedTerrace(4743,345.9,323.2,33.2,3,'10B','TURN TEN',11,-367.8,1,22)
    mappedTerrace(5034,1,-15.6,13,2,'11A','TURN ELEVEN',20,-420.3,-1,16)
    mappedTerrace(5064,-21.5,-23.9,62.2,5,'11B','TURN ELEVEN',30,-379,-1,42.3)
  }
  function spaTerraceFront(station,side,number){
    const corner=sign=>{
      const site=station+sign*moduleStep*.5,edge=side*(wall+2.466)
      const first=offset(get(Math.floor(site)),edge,1.718)
      if(Number.isInteger(site))return first
      const next=offset(get(Math.ceil(site)),edge,1.718)
      return first.map((value,index)=>(value+next[index])*.5)
    }
    const [east,base,south]=corner(-1),[last,top,end]=corner(1)
    const span=Math.hypot(last-east,end-south),rx=(south-end)/span,rz=(last-east)/span
    const point={x:(east+last)*.5,y:(base+top)*.5,z:(south+end)*.5,rx,rz,yaw:Math.atan2(rz,rx),grade:(top-base)/span,
      ramp:true,bank:0,width:track.width,grandstand:`spa-descent-${number}`}
    block(point,0,-2.452,0,.302,4.904,span+.032,concrete)
    block(point,0,-.052,0,.393,.112,span+.021,steel)
    block(point,-side*.159,-.224,0,.061,.202,span+.016,number===1?0x313e42:0x394852)
    const across=side*(wall+2.466)
    const canopy={...point,x:point.x-rx*across,z:point.z-rz*across,y:point.y-1.718,span}
    if(settings.quality<=.8)return canopy
    const trim={...point,closeTrim:true}
    for(let section=0;section<4;section++){
      const along=(section-1.5)*span/4
      block(point,-side*.163,-1.892,along,.036,3.052,span/4-.032,section%2?0x90928c:0x888b88)
      block(point,-side*.184,-1.888,along-span/8,.044,3.071,.037,grey)
      for(const end of [-1,1])for(const up of [-.573,-1.414,-2.351]){
        block(trim,-side*.193,up,along+end*(span/8-.173),.045,.064,.068,steel)
      }
    }
    for(const up of [-.777,-1.791])block(point,-side*.208,up,0,.062,.036,span+.019,shadow)
    return canopy
  }
  for(const [start,side,modules,number,title,rows] of spectatorZones()){
    if(!Number.isFinite(start))continue
    for(let index=0;index<modules;index++){
      const station=Math.round(start/step)+index*moduleStep,point=get(station)
      const distance=station*step
      if(pitPlan&&Math.abs(distance-pitCenter-Math.round((distance-pitCenter)/track.length)*track.length)<pitHalf+bay*.5)continue
      if(Math.abs(point.curve)>0.0038||!clear(point,side*(wall+10.61),wall+9.2))continue
      if((miami||track.id==='RU'||track.id==='AE')&&landmarkZone){
        const [east,,south]=offset(point,side*(wall+3+rows*.83),0)
        if(landmarkZone(east,south))continue
      }
      if(track.id==='US3'){
        const [east,,south]=offset(point,side*(wall+3+rows*.415),0)
        if(Math.hypot(east+1024,south+773)<99)continue
      }
      if(reserved.some(([center,edge])=>edge===side&&Math.abs(distance-center)<bay*.87))continue
      if(landmarks.some(([center,edge,extent])=>(!edge||edge===side)&&Math.abs(distance-center)<extent+10))continue
      if(francorchamps&&number===3){
        const middle=Math.round(start/step)+Math.floor((modules-1)*moduleStep/2),center=get(middle)
        const last=get(Math.round(start/step)+(modules-1)*moduleStep)
        const shift=(station-middle)*step
        const podium={...center,x:center.x+shift*center.rz,z:center.z-shift*center.rx,
          y:last.y+.24,bank:0,grade:0,grandstand:'raidillon'}
        details.terrace(podium,side,index,modules,number,title,rows)
      }else{
        const cover=francorchamps&&number<=2?spaTerraceFront(station,side,number):null
        details.terrace(point,side,index,modules,number,title,rows,bay,cover)
        if(monza&&!index&&[6,8,18,21,23,24].includes(number)){
          const edge=2.97+rows*.83
          for(let lead=8;lead<=96;lead+=8){
            const sightline=get(station-Math.round(lead/step))
            const setback=number===23?edge+8-lead*.114:edge+5-lead*.221
            clearance.reserve(sightline,side,4.6,Math.max(1,setback))
          }
        }
      }
      reserved.push([distance,side])
    }
  }
  if(shanghai){
    const span=wall+20.4,wing=shanghaiWing(span+4.5)
    for(const distance of galleries)gallery(pitStation(distance,2*bay),span,wing)
    const canopy=lotusRoof(),membrane=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
    const mast=new T.CylinderGeometry(0.44,0.31,1,16)
    const socket=new T.CylinderGeometry(1.53,0.45,1,16)
    function lotus(point,side){
      const lateral=side*(wall+12.15)
      piece(mast,structure,point,lateral,6.94,0,1,15.13,1,white,0,0,0,true)
      piece(socket,structure,point,lateral,14.82,0,1,1.62,1,steel)
      const radius=bay*0.983
      piece(canopy,membrane,point,lateral,14.36,0,radius,4.55,radius,0xffffff,0,0,0,true)
      for(let ray=0;ray<16;ray++){
        const theta=ray*Math.PI/8
        const stations=[0.034,0.157,0.396,0.758,1]
        for(let part=1;part<stations.length;part++){
          const start=stations[part-1],end=stations[part],across=(start+end)*radius/2
          const low=lotusRise(start,theta)*4.55,high=lotusRise(end,theta)*4.55,span=radius*(end-start)
          piece(box,structure,point,lateral+across*Math.cos(theta),14.26+(high+low)/2,across*Math.sin(theta),Math.hypot(span,high-low)+0.067,0.183,0.136,steel,theta,Math.atan2(high-low,span))
        }
        for(let joint=0;joint<4;joint++){
          const low=theta+joint*Math.PI/32,high=low+Math.PI/32,angle=(low+high)/2
          const inner=radius*Math.cos(Math.PI/64),length=2*radius*Math.sin(Math.PI/64)
          const from=lotusRise(1,low)*4.55,to=lotusRise(1,high)*4.55
          piece(box,structure,point,lateral+inner*Math.cos(angle),14.31+(from+to)/2,inner*Math.sin(angle),Math.hypot(length,to-from)+0.027,0.172,0.102,white,angle+Math.PI/2,Math.atan2(to-from,length))
        }
      }
    }
    function lotusStands(center,side,units,code,title){
      const first=Math.round((center-bay*(units-1))/step)
      for(let unit=0;unit<units;unit++){
        const index=first+unit*2*moduleStep,point=get(index)
        if(!clear(point,side*(wall+11.3),wall+8)||Math.abs(point.curve)>0.007)continue
        const back=get(index-Math.round(moduleStep/2)),front=get(index+Math.round(moduleStep/2))
        if(!clear(back,side*(wall+11.3),wall+8)||!clear(front,side*(wall+11.3),wall+8))continue
        details.terrace(back,side,unit*2,units*2,code,title,16)
        details.terrace(front,side,unit*2+1,units*2,code,title,16)
        lotus(point,side);reserved.push([index*step,side])
      }
    }
    const hairpin=track.landmarks[13]
    lotusStands(hairpin.entry-6*bay-15,-1,6,'H','HAIRPIN ENTRY')
    lotusStands(hairpin.exit+6*bay+13,-1,6,'K','HAIRPIN EXIT')
  }
  if(francorchamps){
    const foundations=new T.BoxGeometry()
    foundations.userData.platformSupport=true
    for(const [turn,lead,side] of [[5,56,-1],[10,48,1],[16,51,1]]){
      const distance=track.landmarks.find(mark=>mark.turn===turn).entry-lead
      const row=get(Math.round(distance/step)),point={...row,bank:0,grade:0}
      const edge=across=>side*(wall+across)
      if(!clear(point,edge(7),wall+5))continue
      reserved.push([distance,side])
      if(turn===16){
        for(const along of [-4,0,4]){
          block(point,edge(4.13),-.721,along,.734,2.336,.738,concrete)
          details.flag(point,edge(4.13),.447,along,along?5.79:7.65)
        }
        continue
      }
      const roof=turn===5,level=roof?2.82:3.71,half=roof?3.82:2.56
      block(point,edge(6.37),level,0,4.771,.248,2*half+.33,steel,0,0,true)
      for(const end of [-1,1]){
        const along=end*half
        for(const depth of [4.24,8.5]){
          piece(foundations,structure,point,edge(depth),level,along,.156,1,.161,steel)
          piece(foundations,structure,point,edge(depth),0,along,.679,1,.672,concrete)
          piece(foundations,structure,point,edge(depth),0,along,.426,.064,.419,grey)
          const height=roof?3.02:1.31
          block(point,edge(depth),level+height/2,along,.094,height,.089,grey)
        }
        for(const up of [.68,1.25])block(point,edge(6.37),level+up,along,4.34,.071,.068,white)
        block(point,edge(6.37),level-1.43,along,Math.hypot(4.26,2.74),.144,.122,grey,side*end*.572)
      }
      for(const depth of [4.24,8.5]){
        for(const up of [.68,1.25])block(point,edge(depth),level+up,0,.066,.067,2*half,white)
        for(const along of [-half/2,0,half/2])block(point,edge(depth),level+.69,along,.065,1.17,.068,steel)
      }
      if(roof){
        block(point,edge(6.37),level+3.04,0,5.57,.198,2*half+.94,0x3f4e51,0,0,true,roofMetal)
        block(point,edge(8.52),level+1.55,0,.134,2.81,2*half,0x637578)
        for(const [index,tint] of [shadow,0xe8b427,red].entries())block(point,edge(3.57),level+2.96,(index-1)*2.86,.078,.33,2.86,tint)
      }else details.camera(point,edge(4.91),level+.124,0,-side)
      if(settings.quality>.8)details.person(point,edge(5.83),level+.124,.36,-side,roof?0xef7432:0x373b40,1)
    }
  }
  scene.userData.spectatorZones=reserved
  const standAt=venueZones(reserved),landmarkAt=venueZones(landmarks)
  if(monza||track.id==='BE'){
    for(const [distance,side] of reserved)clearance.reserve(get(Math.round(distance/step)),side,bay*.5+2,25)
    for(const [distance,edge,extent,depth] of landmarks){
      const point=get(Math.round(distance/step))
      for(const side of [-1,1])if(!edge||side===edge)clearance.reserve(point,side,extent+3,depth??(edge?32:47))
    }
    if(monza)reserveMonzaBanking(path,clearance)
    if(pitPlan)for(const side of [-1,1])clearance.reserve(get(Math.round(pitCenter/step)),side,pitHalf+23,side===infield?67:42)
    if(track.id==='BE'){
      const valley=track.landmarks[1].distance
      for(let distance=valley-93;distance<=valley+255;distance+=12){
        const point=get(Math.round(distance/step))
        const climb=T.MathUtils.smoothstep(distance,valley+4,valley+116)
        const summit=T.MathUtils.smoothstep(distance,valley+152,valley+249)
        clearance.reserve(point,-1,7,8+10*climb+14*summit)
        clearance.reserve(point,1,7,6+8*(1-climb)+7*summit)
      }
    }
  }
  const pylonStation=indy?infield*67:istanbul?224:miami?136:zandvoort?159:after+(monza?0:10)
  const pylon=lemans?pitStation(pylonStation,4.51):get(Math.round(pylonStation/step)),pylonEdge=infield*(wall+(indy?9.57:lemans?8.6:3.16))
  const upstream=monza?get(Math.round(monzaTower.station/step)):null
  if(upstream)details.flag({...upstream,bank:0,grade:0},-track.width-monzaTower.offset-monzaTower.mast,monzaTower.socket,monzaTower.forward,monzaTower.height)
  const updatePylon=!martinsville&&!nordschleife&&!laguna&&Math.abs(pylon.curve)<0.004&&clear(pylon,pylonEdge,wall+2.15)?timingPylon(pylon,pylonEdge,block,decal,release,track,upstream):null
  const tower=get(Math.round((after+18)/step))
  if(monza)details.control({...tower,grade:0,bank:0})
  else if(hasGantry&&!historicSouth&&!glen&&!lemans&&!monaco&&!indy&&!miami&&!pitPlan?.left&&!shanghai&&!istanbul&&!montreal&&!zandvoort&&track.id!=='BH'&&clear(tower,wall+8,wall+5)){
    block(tower,wall+8,7.92,0,5.55,16.76,7.5,concrete,0,0,true)
    for(const level of [14.81,18.03,21.25]){
      block(tower,wall+8,level,0,8.56,2.96,10.78,0x97c9ee,0,0,true,glass)
      block(tower,wall+8,level+1.44,0,9.84,0.44,11.88,white)
      for(let post=-3;post<=3;post++)block(tower,wall+3.68,level,post*1.75,0.116,2.93,0.112,grey)
    }
    block(tower,wall+8,25.15,0,0.24,5.21,0.24,steel)
    block(tower,wall+8,27.86,0,0.31,0.39,0.31,red)
  }
  const postStep=Math.max(1,Math.round(6/step)),dune=new T.SphereGeometry(1,12,7)
  const ardennes=track.id==='BE'?generator(27047):null
  const cityStyles=track.city?[true,false].map(residential=>{
    const map=cityFacade(residential)
    release.push(map)
    const windows=new T.MeshLambertMaterial({map})
    windows.userData.district=true
    return windows
  }):[]
  const occupied=[]
  const balconies=generator(19496)
  const awning=track.id==='MC'?new T.MeshLambertMaterial({map:texture(256,128,context=>{
    for(let index=0;index<16;index++){
      context.fillStyle=index%2?'#b55245':'#f9ead4'
      context.fillRect(index*16,0,16,128)
    }
    const shade=context.createLinearGradient(0,0,256,0)
    shade.addColorStop(0,'#421f174f');shade.addColorStop(.5,'#fff8ec17');shade.addColorStop(1,'#4c1e1245')
    context.fillStyle=shade;context.fillRect(0,0,256,128)
  })}):null
  if(awning)release.push(awning.map)
  function district(point,side,straight,distance){
    const edge=side*(wall+(straight?42:16)+random()*12)
    if(!clear(point,edge,wall+13))return
    const [east,,south]=offset(point,edge,0)
    if(landmarkZone?.(east,south))return
    if(monaco&&harbourPlots.some(([site,cross,depth,span])=>{
      const deltaEast=east-site.x,deltaSouth=south-site.z
      const lateral=Math.abs(deltaEast*site.rx+deltaSouth*site.rz-cross)-depth
      const ahead=Math.abs(deltaEast*site.rz-deltaSouth*site.rx)-span
      return Math.max(lateral,0)**2+Math.max(ahead,0)**2<16**2
    }))return
    if(miami&&Math.abs(south)<151&&east> -82&&east<52)return
    if(miami&&[[-14,0],[14,0],[0,-14],[0,14]].some(([dx,dz])=>landmarkZone?.(east+dx,south+dz)))return
    if(occupied.some(other=>(other.east-east)**2+(other.south-south)**2<21**2))return
    occupied.push({east,south})
    const fraction=({MC:0.94,AZ:0.77,ES2:0.69,SG:0.16,US3:0.14})[track.id]??0.48
    const residential=random()<fraction,mat=cityStyles[residential?0:1]
    const palette=residential?[0xdcbc9e,0xeee5d8,0xebd3ba,0xe6e1cf,0xd2cdbe]:[0xb7cdcc,0x93a4b6,0xd2dae3,0xacc5d0]
    const shade=palette[Math.floor(random()*palette.length)],levels=residential?1+Math.floor(random()*1.26):1+Math.floor(random()*3)
    const height=(residential?21:26)+random()*6,span=15.7+random()*4.6,depth=12.3+random()*3.5
    const accent=residential?0xe4d8c6:0x85949f
    block(point,edge,-0.5,0,depth+0.96,7.3,span+0.61,0x686d70,0,0,true)
    block(point,edge-side*(depth*0.5+0.52),1.59,0,0.22,2.91,span-1.2,0xbfd4dc,0,0,false,glass)
    if(awning){
      const front=edge-side*(depth*.5+.72)
      for(let window=-3;window<=3;window++)block(point,front,1.47,window*span/7,.14,3.17,.19,0x534c43)
      for(const door of [-.25,.25]){
        const along=span*door
        block(point,front-side*.61,2.77,along,1.81,.094,span*.46,white,side*.23,0,false,awning)
        block(point,front-side*1.46,2.47,along,.083,.24,span*.46,0x96362e)
        for(const end of [-1,1])block(point,front-side*.73,2.44,along+end*span*.216,1.54,.05,.05,steel,side*.21)
      }
    }
    for(let tier=0;tier<levels;tier++){
      const floor=3.1+tier*height,across=depth-tier*1.4,length=span-tier*1.46
      block(point,edge,floor+height/2,0,across,height,length,shade,0,0,true,mat)
      block(point,edge,floor,0,across+1.4,0.47,length+1.34,accent)
      if(residential){
        for(let row=1;row<8;row++){
          const level=floor+height*row/8
          block(point,edge-side*(across*0.5+0.63),level,0,1.55,0.23,length-0.22,accent)
          block(point,edge-side*(across*0.5+1.37),level+0.47,0,0.15,0.82,length-0.27,0x878f91)
          block(point,edge-side*(across*0.5+1.37),level+0.91,0,0.17,0.07,length-0.26,white)
          if(awning&&tier===0){
            const front=edge-side*across*.5
            const occupied=row<=5&&balconies()<.22
            if(occupied)details.fans.place(point,front-side*.71,level+.117,10.86,side,(length-11.6)*(balconies()-.5))
            for(const unit of [-1,1]){
              const along=unit*length*.246
              if(balconies()<.36){
                const cloth=balconies()<.5?0xe1dbc0:0xc9b49c
                block(point,front-side*.81,level+2.23,along,1.76,.082,length*.44,cloth,side*.29)
                block(point,front-side*1.67,level+1.91,along,.057,.164,length*.44,cloth)
              }
              if(!occupied&&balconies()<.37){
                block(point,front-side*1.24,level+.94,along,.35,.28,1.56,0xaf6954)
                for(const plant of [-.5,0,.5])block(point,front-side*1.25,level+1.13,along+plant,.39,.22+balconies()*.24,.48,0x627344)
              }
            }
          }
        }
      }else{
        for(let rib=-2;rib<=2;rib++)block(point,edge-side*(across*0.5+0.03),floor+height/2,rib*length/4,0.44,height,0.19,steel)
      }
    }
    const roof=3.1+levels*height
    block(point,edge,roof,0,depth-(levels-1)*1.4+1.4,0.56,span-(levels-1)*1.46+1.4,accent)
    block(point,edge,roof+1.58,2.31,5.3,3.19,6.9,grey)
    block(point,edge-side*2.73,roof+1.56,2.31,0.18,1.74,5.96,shadow)
    if(random()>0.64)block(point,edge,roof+6.9,1.9,0.15,8,0.15,steel)
  }
  const concreteRail=concreteWall(track.id)
  function fencePost(point,side,rail){
    const foot=concreteRail?Math.max(track.width+.04,rail):wall
    const tip=concreteRail?Math.max(track.width+.04,rail-.41):wall-.41
    const [,base]=offset(point,side*foot,0),[,top]=offset(point,side*tip,0)
    const reach=foot-tip,rise=.77+top-base,tilt=side*Math.atan2(reach,rise)
    const frame={...point,y:base,bank:0}
    block(frame,side*(foot+.06),1.83,0,.12,3.96,.087,shadow)
    block(frame,side*(foot+.046-reach*.5),3.75+rise*.5,0,monza?.094:.092,Math.hypot(reach,rise),monza?.082:.081,shadow,tilt)
    if(monza&&settings.quality>.8){
      frame.closeTrim=true
      block(frame,side*(foot+.042),3.75,0,.177,.143,.149,grey)
      block(frame,side*(tip+.046),3.75+rise,0,.147,.086,.153,settings.wet?0x53616b:0x9ca7af,tilt)
    }
    return {frame,foot,tip,rise,tilt}
  }
  if(wallRows){
    const mast=new T.BoxGeometry()
    mast.name='monterey-posts'
    for(const side of [-1,1]){
      const rows=wallRows[side]
      let serial=1
      for(let panel=.125;panel<rows.at(-1).panel;panel+=.25){
        while(rows[serial].panel<panel)serial++
        const first=rows[serial-1],last=rows[serial]
        const fraction=(panel-first.panel)/(last.panel-first.panel)
        const mix=(from,to)=>from+(to-from)*fraction
        const lateral=mix(first.point.rx,last.point.rx),longitudinal=mix(first.point.rz,last.point.rz)
        const span=Math.hypot(lateral,longitudinal)
        const tip=mix(first.top,last.top),base=mix(first.up,last.up)
        const frame={x:mix(first.east,last.east),z:mix(first.south,last.south),y:base,rx:lateral/span,rz:longitudinal/span,yaw:Math.atan2(longitudinal,lateral),bank:0,grade:0,width:track.width}
        const run=.41*span,rise=tip-base-3.75,tilt=side*Math.atan2(run,rise)
        piece(mast,structure,frame,side*.06,2.38,0,.12,2.79,.116,shadow)
        piece(mast,structure,frame,side*(.06-run*.5),3.75+rise*.5,0,.116,Math.hypot(run,rise),.113,shadow,0,tilt)
        if(settings.quality<=.8)continue
        block(frame,side*.104,1.06,0,.211,.104,.253,grey)
        block(frame,side*.055,3.745,0,.159,.128,.162,grey)
        block(frame,side*(.054-run),tip-base,0,.164,.082,.146,steel,tilt)
        if(Math.min(first.distance,rows.at(-1).distance-last.distance)>280)continue
        for(const forward of [-.091,.091])block(frame,side*.153,1.12,forward,.038,.04,.038,steel)
        for(const height of [1.29,2.5,3.54]){
          block(frame,0,height,0,.071,.084,.17,steel)
          for(const forward of [-.06,.06])block(frame,-side*.04,height,forward,.023,.038,.038,shadow)
        }
      }
    }
  }
  const climbFence=distance=>francorchamps&&distance>=750&&distance<1260
  function fenceCables(index,point,side,edge,climb){
    const nextIndex=index+postStep>=count?0:index+postStep,next=get(nextIndex)
    const [east,base,south]=offset(point,edge-side*.092,0)
    const [last,end,far]=offset(next,side*(wall-railInset(next,side)-.032),0)
    const forward=(last-east)*point.rz-(far-south)*point.rx
    const lateral=(last-east)*point.rx+(far-south)*point.rz
    const length=Math.hypot(forward,lateral),pitch=Math.atan2(end-base,length)
    const reach=Math.hypot(length,end-base),yaw=-Math.atan2(lateral,forward)
    const frame={...point,x:east,y:base,z:south,bank:0,grade:0,width:track.width}
    function sleeve(height,at,width,depth,span,paint){
      const fraction=at/reach
      piece(box,structure,frame,lateral*fraction,height+(end-base)*fraction,forward*fraction,width,depth,span,paint,yaw,0,pitch)
    }
    for(const height of [1.23,2.51,3.63]){
      sleeve(height,reach*.5,climb?.021:.019,.022,reach,grey)
      if(!climbFence(nextIndex*step)&&nextIndex*step>=after+29&&nextIndex*step<=count*step-before-11){
        const endEdge=side*(wall-railInset(next,side))
        const terminal={...next,terraceGroup:point.terraceGroup}
        block(terminal,endEdge-.032*side,height,0,climb?.076:.068,.112,.232,0x9ca7af)
        for(const shift of [-.076,.076])block(terminal,endEdge-.071*side,height,shift,.031,.048,.047,shadow)
      }
    }
    if(index/postStep%4!==0)return
    block(point,edge-side*.199,3.936,0,.062,Math.hypot(.398,.875),.087,steel,side*Math.atan2(.398,.875))
    block(point,edge,3.498,0,.192,.107,.103,grey)
    frame.closeTrim=true
    for(const height of [1.23,2.51,3.63]){
      sleeve(height,.36,.053,.058,.383,steel)
      for(const tip of [.157,.561])sleeve(height,tip,.076,.081,.057,shadow)
    }
    if(side===1)return
    block(point,edge+side*.391,1.952,0,.078,Math.hypot(1.74,.782),.091,steel,side*Math.atan2(.782,1.74))
    block(point,edge+side*.782,1.064,0,.231,.087,.217,grey)
    block(point,edge+side*.782,.238,0,.163,1.594,.166,steel)
  }
  if(monza)for(let index=17*postStep;index<count;index+=47*postStep){
    const point=get(index),distance=index*step
    if(distance<after+29||distance>count*step-before-11)continue
    for(const side of [-1,1]){
      if(railInset(point,side)<0||!clear(point,side*(wall+3.31),wall+2))continue
      if(standAt(distance,side,21))continue
      if(landmarkAt(distance,side,4))continue
      clearance.reserve(point,side,2.4,7.12)
      details.marshals({...point,grade:0},side)
    }
  }
  for(let index=0;index<count;index+=postStep){
    const point=get(index),distance=index*step,serial=index/postStep
    const straight=distance<after+29||distance>count*step-before-(zandvoort?56:11)
    for(const side of [-1,1]){
      const fenced=hasCatchFence(track.id,distance,side),rail=wall-railInset(point,side)
      const post=fenced&&!glen&&!wallRows?fencePost(point,side,rail):null
      if(martinsville||railInset(point,side)<0)continue
      const climb=climbFence(distance)
      if(fenced&&!daytona&&!wallRows&&(straight||climb)&&settings.quality>.8){
        const edge=side*((post?.foot??rail)+.06),tint=glen?0x6597ca:0x9ca7af
        const module=track.length/32
        const clearance=Math.abs((distance+module/2-14)%module-module/2)
        if(track.id!=='US6'||clearance>1.83){
          const support=monza||francorchamps?{...point,terraceGroup:climb?'catch-fence-hill':'catch-fence-straight'}:point
          if(monza||francorchamps)fenceCables(index,support,side,edge,climb)
          for(const flange of [-1,1])block(support,edge+side*flange*.068,2.33,0,.022,2.72,.154,steel)
          if(!monza){
            const joint=post?{...post.frame,terraceGroup:support.terraceGroup}:support
            block(joint,edge,3.75,0,.186,.22,.204,grey)
            if(post)block(joint,side*(post.tip+.046),3.75+post.rise,0,.145,.091,.171,tint,post.tilt)
            else block(joint,edge-side*.476,4.51,0,.145,.091,.171,tint,side*.52)
          }
          block(support,edge,1.11,0,.245,.173,.266,tint)
          for(const height of [1.23,2.51,3.63]){
            block(support,edge-side*.092,height,0,climb?.076:.068,.112,.232,tint)
            for(const offset of [-.076,.076])block(support,edge-side*.131,height,offset,.031,.048,.047,shadow)
          }
          if(!concreteWall(track.id))for(const height of [.148,.442,.736]){
            block(point,edge-side*.181,height,0,.038,.092,.138,tint)
            block(point,edge-side*.204,height,0,.022,.041,.044,grey)
          }
        }
      }
      if(standAt(distance,side,21))continue
      if(ardennes&&distance>757&&distance<1256){
        const patch=.52+.26*Math.sin(distance*.041+side)+.2*Math.cos(distance*.079-side)
        const edge=side>0?16:25
        for(let tier=0;tier<3;tier++){
          if(ardennes()>.47+.44*patch)continue
          const setback=edge+tier*13+ardennes()*11
          const height=8.6+3.84*tier+5.7*ardennes()+patch*2.76
          const kind=ardennes()<.36+.21*tier?2:ardennes()<.53?1:0
          const row=get(index+Math.round((ardennes()-.5)*6/step))
          const [east,,south]=offset(row,side*(wall+setback),0)
          if(!landmarkZone?.(east,south))trees.plant(row,side,wall+setback,{station:Math.round(distance*381+side*403+tier*1483),kind,height})
        }
      }
      if(landmarkAt(distance,side,4))continue
      if(indy&&straight||nordschleife&&straight&&side===infield||daytona&&Math.min(distance,track.length-distance)<(side===1?623:310))continue
      if(glen&&Math.min(distance,track.length-distance)<(side===1?248:125))continue
      if(laguna&&(distance<84||distance>track.length-(side===1?215:279)))continue
      if(suzuka&&straight&&side<0)continue
      if(portimao&&straight&&side>0)continue
      if(kyalami&&side>0&&(distance<111||distance>track.length-111))continue
      if(track.id==='DE'&&side<0&&(distance<327||distance>track.length-276))continue
      const glenSightline=glen&&(!fenced||glenBootClearance(distance))
      if(track.id==='SG'||track.id==='SA'||track.id==='US3'){
        if((!straight||Math.abs(distance-36)>12)&&serial%2===0&&clear(point,side*(wall+0.93),wall)){
          const length=postStep*step*2*(1-side*point.curve*(point.width+3.89))
          details.marinaLights(point,side,Math.max(5.4,Math.min(length,16.8)))
        }
      }else if(gulf&&!straight&&serial%15===(side===1?3:10)&&clear(point,side*(wall+1.49),wall)){
        details.floodlights(point,side,track.id==='QA'?16.9:14.3)
      }else if(monza&&serial%15===3&&!straight){
        const [,ground]=offset(point,side*(wall+.78),0)
        details.parkLamp({...point,y:ground,bank:0,grade:0},side)
      }else if(!gulf&&!glenSightline&&serial%15===3&&!straight){
        block(point,side*(wall+0.78),4.97,0,0.177,10.22,0.177,steel)
        block(point,side*(wall+0.27),10.14,0,1.32,0.18,0.27,grey,-side*0.21)
        block(point,side*(wall-0.52),10.25,0,0.62,0.44,1.32,white,side*0.29)
      }
      if(!monza&&!glenSightline&&serial%47===17&&!straight&&clear(point,side*(wall+3.31),wall+2)){
        block(point,side*(wall+3.31),1.09,0,2.78,2.46,3.06,concrete)
        for(const shift of [-1.38,1.38])block(point,side*(wall+2.19),3.15,shift,0.142,2.41,0.153,white)
        block(point,side*(wall+3.31),4.31,0,3.29,0.25,3.55,red,0,0,true)
        block(point,side*(wall+3.46),3.17,0,1.94,1.64,2.2,shadow)
        details.marshals(point,side)
      }
      if(track.id==='MC'&&side<0&&distance>=1540&&distance<=3000)continue
      if(track.id==='AZ'&&side>0&&distance>3950)continue
      if(track.id==='SG'&&distance>=(side<0?3180:marinaStart)&&distance<=(side<0?marinaEnd:flyerEnd+27))continue
      if(track.id==='AE'&&side>0&&distance>=3570&&distance<=4670)continue
      if(track.city){
        if(serial%4===0)district(point,side,straight,distance)
      }else if(track.desert){
        if(lusail&&side===1&&(distance<193||distance>track.length-193))continue
        const setback=side*(widestWall+67)
        if(serial%6===0&&clear(point,setback,widestWall+61))piece(dune,structure,point,setback,-3,0,28,6+random()*13,59,0xcea878)
      }else{
        if(daytona)continue
        if(ardennes&&distance>757&&distance<1256)continue
        if(monza){
          const density=parkDensity(distance,side)
          const plant=(margin,jitter)=>trees.plant(get(index+Math.round((random()-.5)*jitter/step)),side,wall+margin,null,density)
          if(!straight&&random()<density)plant(6.5+random()*8.1,4)
          if(!straight&&random()<.48+.48*density)plant(17+random()*13,7)
          if(random()<.36+.23*density)plant(36+random()*20,10)
          continue
        }
        if(shanghai||track.region==='coast'){
          const grove=Math.sin(distance*0.014+side*1.85)+0.41*Math.sin(distance*0.033+side)
          if(!straight&&grove>0.9&&serial%3===0)treeline(point,side,wall+12+random()*5)
          if(grove>0.18&&serial%2===0)treeline(point,side,wall+29+random()*14)
          continue
        }
        if(!straight&&random()<0.79)treeline(point,side,wall+6.9+random()*6.5)
        if(!straight||serial%2===0)treeline(point,side,wall+(straight?34:17)+random()*10)
        if(serial%2===1)treeline(point,side,wall+39+random()*14)
      }
    }
  }
  if(monza){
    const grove=generator(1955231)
    for(const [tier,pitch] of [3.7,8.9,13.4].entries()){
      for(let advance=-51+tier*2;advance<49;advance+=pitch){
        const station=monzaTower.station+advance+(grove()-.5)*pitch*.67
        const row=get(Math.round(station/step)),near=tier===0
        const setback=(near?19:tier===1?25:42)+grove()*(near?6:11)
        const kind=near?3:grove()>.53?1:0
        const height=near?1.5+grove()*2.2:7.7+tier*4.9+grove()*5.6
        const diameter=near?3.7+grove()*3.5:height*(.45+grove()*.3)
        trees.plant(row,-1,wall+setback,{station:Math.round(station*1000),kind,height,diameter})
      }
    }
  }
  details.fans.finish()
  previousBatch=null
  materials.clear()
  space.cells.clear()
  palette.clear()
  const distantBatches=[],grandstands=new Map(),supports=[]
  const instanceSphere=new T.Sphere()
  for(const {geo,mat,casts,grandstand,items,fine,fasteners} of batches){
    if(mat===bridgeSign&&!mat.map){
      mat.map=shanghai?shanghaiSign():signMap(track)
      release.push(mat.map)
    }
    const mesh=new T.InstancedMesh(geo,mat,0)
    mesh.matrixAutoUpdate=false
    mesh.count=items.count+fine.count+fasteners.count
    const transforms=new Float32Array(mesh.count*16),colors=new Float32Array(mesh.count*3)
    let index=appendInstances(items,transforms,colors,0)
    index=appendInstances(fine,transforms,colors,index)
    index=appendInstances(fasteners,transforms,colors,index)
    if(shanghai&&(items.photoInstances||fine.photoInstances||fasteners.photoInstances)){
      const slots=mesh.userData.photoInstances=[]
      mesh.userData.photoArchitecture=true
      let base=0
      for(const group of [items,fine,fasteners]){
        if(group.photoInstances)for(const local of group.photoInstances)slots.push(base+local)
        base+=group.count
      }
    }
    mesh.instanceMatrix=new T.InstancedBufferAttribute(transforms,16)
    mesh.instanceColor=new T.InstancedBufferAttribute(colors,3)
    if(mat.isMeshStandardMaterial&&!mat.map&&!mat.transparent&&mat.onBeforeCompile===T.Material.prototype.onBeforeCompile&&
      (mat.vertexColors||!geo.attributes.color))solidFitting(mesh)
    if(geo.userData.seats)mesh.userData.gpuDrivenPadding=1.5
    else if(geo===terraces.terrace)mesh.userData.gpuDrivenPadding=.78
    mesh.castShadow=casts;mesh.receiveShadow=mat===structure||mat===castStone||mat===glass||mat===roofMetal||crowdMaterials.has(mat)||cityStyles.includes(mat)||!!geo.userData.seats||!!geo.userData.bleacher||!!geo.userData.distant||!!mat.userData.apron
    // Keep the same tree silhouette in the far sun map as the driver
    // crosses the near/mid threshold. The detail geometries share vertices.
    if(casts&&geo.userData.woodland&&geo.userData.near){
      mesh.farShadowGeometry=geo.userData.near.userData.grove??geo.userData.near
      mesh.farShadowMaterial=trees.lit
    }
    if(casts&&fasteners.count&&items.count+fine.count>0)mesh.farShadowCount=items.count+fine.count
    const reach=monza&&geo.userData.broadcastCamera?209:geo.userData.drawDistance??(geo.userData.crew?295:crowdMaterials.has(mat)?425:scene.fog.density>0.003?587:1050)
    batchSphere(mesh,instanceSphere)
    geo.userData.bindBanners?.(mesh)
    if(geo.userData.terraceSupport)supports.push(mesh)
    if(geo.userData.platformSupport)mesh.name='spa-platform-supports'
    if(grandstand!==null){
      if(monza||francorchamps&&grandstand.startsWith('spa-descent-'))mesh.name=grandstand
      if(!grandstands.has(grandstand))grandstands.set(grandstand,new T.Sphere())
      grandstands.get(grandstand).union(mesh.boundingSphere)
    }
    const {center,radius}=mesh.boundingSphere
    const near=geo.userData.middle?geo.userData.seatNear??(settings.quality>.8?82:65):geo.userData.seats?reach:geo.userData.crew?76:geo===terraces.terrace?terraces.range:geo.userData.detailDistance??128
    const middleReach=geo.userData.middle?(radius+(geo.userData.seatMid??(settings.quality>.8?156:123)))**2:0
    const limit=((geo.userData.seats?425:reach)+radius)**2
    if(unlit&&(mat===light||mat===halo||mat===unlit)){
      const dark=mat===unlit
      startLampBatches.push({mesh,dark,east:center.x,south:center.z,limit})
      if(!dark){mesh.count=0;mesh.visible=false}
    }else distantBatches.push({mesh,geo,mat,grandstand,east:center.x,south:center.z,limit,detail:(radius+near)**2,middleReach,
      fineLimit:(radius+229)**2,fastenerLimit:(radius+103)**2,total:index,middle:items.count+fine.count,coarse:items.count})
    scene.add(mesh)
  }
  batches.length=0
  if(settings.quality>.8)bakeVenueShelter(distantBatches,box,structure,castStone,roofMetal,glass,crowdMaterials)
  function groveFootprints(surface,plants){
    const points=[],tones=[],triangles=[]
    for(const [east,south,radius] of plants){
      const start=points.length/3
      points.push(east,surface(east,south)+.014,south)
      tones.push(.013,.019,.016,.59)
      for(const [ring,scale] of [.22,.61,1].entries())for(let bearing=0;bearing<12;bearing++){
        const angle=Math.PI*bearing/6,reach=radius*scale
        const across=east+reach*Math.cos(angle),along=south+reach*Math.sin(angle)
        points.push(across,surface(across,along)+.014,along)
        tones.push(.013,.019,.016,ring===0?.34:ring===1?.13:0)
        const first=start+1+ring*12,here=first+bearing,next=first+(bearing+1)%12
        if(ring===0)triangles.push(start,next,here)
        else triangles.push(here-12,next,here,next,here-12,next-12)
      }
    }
    const patch=new T.BufferGeometry()
    patch.setAttribute('position',new T.Float32BufferAttribute(points,3))
    patch.setAttribute('color',new T.Float32BufferAttribute(tones,4))
    patch.setIndex(triangles)
    const soil=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
    const shade=new T.Mesh(patch,soil)
    shade.name='monza-tower-grove-shade'
    scene.add(shade)
  }
  if(laguna||glen||monza||suzuka||francorchamps)scene.userData.fitWoodlandRoots=(groundAt,shadeGrove)=>{
    const shade=new T.Color()
    const understory=[]
    for(const batch of distantBatches){
      const {geo,mesh}=batch
      const pillars=geo.userData.platformSupport
      if(!pillars&&(!geo.userData.woodland||!geo.userData.near))continue
      let altered=false
      for(let index=0;index<mesh.count;index++){
        if(pillars){
          const plinth=index+1,plate=index+2
          mesh.getMatrixAt(plinth,matrix)
          let minimum=Infinity,maximum=-Infinity
          for(const across of [-.5,.5])for(const depth of [-.5,.5]){
            zero.set(across,0,depth).applyMatrix4(matrix)
            const surface=groundAt(zero.x,zero.z)
            maximum=Math.max(maximum,surface);minimum=Math.min(minimum,surface)
          }
          const top=maximum+.19,bottom=minimum-.31
          matrix.elements[5]=top-bottom
          matrix.elements[13]=(top+bottom)/2
          mesh.setMatrixAt(plinth,matrix)
          mesh.getMatrixAt(plate,matrix)
          matrix.elements[13]=top+.032
          mesh.setMatrixAt(plate,matrix)
          mesh.getMatrixAt(index,matrix)
          const level=matrix.elements[13]
          matrix.elements[5]=level-top-.064
          matrix.elements[13]=(level+top+.064)/2
          mesh.setMatrixAt(index,matrix)
          index=plate;altered=true
          continue
        }
        mesh.getMatrixAt(index,matrix)
        const transform=matrix.elements,ground=groundAt(transform[12],transform[14])
        if(!Number.isFinite(ground))continue
        const towerGrove=upstream&&settings.quality>.8&&Math.abs(transform[12]-upstream.x)<92&&Math.abs(transform[14]-upstream.z)<92&&
          (upstream.x-transform[12])*upstream.rx+(upstream.z-transform[14])*upstream.rz>wall+6
        if((geo.userData.canopyShade||towerGrove)&&shadeGrove){
          mesh.getColorAt(index,shade)
          const span=2*Math.hypot(transform[0],transform[2])*geo.userData.crownRadius
          shadeGrove(transform[12],transform[14],span,transform[5],shade)
          if(towerGrove)understory.push([transform[12],transform[14],Math.min(3.1,.34*span)])
          canopyShadeCount++
        }
        if(Math.abs(transform[13]-ground)<.00005)continue
        transform[13]=ground
        mesh.setMatrixAt(index,matrix)
        altered=true
      }
      if(altered){
        mesh.instanceMatrix.needsUpdate=true
        batchSphere(mesh,instanceSphere)
        const {center,radius}=mesh.boundingSphere
        batch.east=center.x;batch.south=center.z
        batch.limit=((geo.userData.drawDistance??758)+radius)**2
        batch.detail=(radius+(geo.userData.detailDistance??128))**2
        refreshFarLimit(batch)
      }
      if(mesh.layers.pending)mesh.layers.prepare()
    }
    if(understory.length)groveFootprints(groundAt,understory)
    scene.userData.canopyShadeCount=canopyShadeCount
    delete scene.userData.fitWoodlandRoots
  }
  if(supports.length)scene.userData.fitTerraceSupports=groundAt=>{
    for(const mesh of supports){
      let altered=false
      for(let index=0;index<mesh.count;index++){
        mesh.getMatrixAt(index,matrix)
        const frame=matrix.elements
        const base=frame[13]-.5*frame[5]
        const ground=groundAt(frame[12],frame[14])-.34
        if(!Number.isFinite(ground)||ground>=base)continue
        const extension=base-ground
        frame[5]+=extension
        frame[13]-=.5*extension
        mesh.setMatrixAt(index,matrix)
        altered=true
      }
      if(altered){
        mesh.instanceMatrix.needsUpdate=true
        batchSphere(mesh,instanceSphere)
      }
      if(mesh.layers.pending)mesh.layers.prepare()
    }
    delete scene.userData.fitTerraceSupports
  }
  for(const batch of distantBatches)if(batch.grandstand!==null){
    const {center,radius}=grandstands.get(batch.grandstand)
    batch.east=center.x;batch.south=center.z
    const reach=batch.grandstand==='monza-start-flags'?128:monza?scene.fog.density>.003?483:628:scene.fog.density>.003?587:1050
    batch.limit=(reach+radius)**2
    batch.fineLimit=(radius+229)**2
    batch.fastenerLimit=(radius+103)**2
    if(batch.grandstand==='catch-fence-hill'||batch.grandstand==='catch-fence-straight')batch.limit=batch.fineLimit
    if(monza&&batch.grandstand.startsWith('monza-spares-')){
      batch.detail=(radius+27)**2
      batch.fastenerLimit=(radius+76)**2
    }
  }
  // A hidden batch still needs its first transition to the lowest LOD. Only
  // skip later visits outside every exit radius, including nested seat LODs.
  let cells
  function refreshFarLimit(batch){
    cells=null
    const exit=batch.geo.userData.exitMargin??(batch.geo.userData.crew&&monza?12:0)
    batch.farLimit=Math.max(batch.limit,batch.fineLimit,batch.fastenerLimit,batch.detail*1.23,
      batch.middleReach*1.13,(Math.sqrt(batch.detail)+exit)**2)
    batch.distant=false
  }
  for(const batch of distantBatches)refreshFarLimit(batch)
  const beginCulling=probeLayers(scene,distantBatches,get(0),terraces,details.fans)
  let lastEast=Infinity,lastSouth=Infinity
  scene.userData.update=sim=>{
    beginCulling()
    if(light){
      if(unlit){
        const litCount=gridLampCount(sim)
        for(const {mesh,dark,east,south,limit} of startLampBatches){
          mesh.count=2*(dark?gridSignalColumns-litCount:litCount)
          mesh.visible=mesh.count>0&&(sim.x-east)**2+(sim.z-south)**2<limit
        }
      }else{
        const waiting=!sim.started
        if(halo.visible!==waiting){
          light.map=waiting?lensMap:darkLens
          light.color.set(waiting?0xff7f61:0xffffff)
          halo.visible=waiting
        }
      }
      updateTiming(sim)
    }
    updateBoard?.(sim)
    updateHands?.(sim)
    updateClock?.(sim)
    updatePylon?.(sim)
    if(poolClock)poolClock.value=sim.clock
    details.fans.animate(sim)
    details.aimCar.value.set(sim.x,(sim.y??sim.road?.y??0)+.68,sim.z)
    details.crew?.driver.value.set(sim.x,sim.z,sim.clock)
    const startArea=daytona||martinsville||sim.index*step<after+185||sim.index*step>track.length-before-185
    if(reserved.length||startArea)details.wind(sim.clock,sim)
    if(startArea||laguna&&Math.abs(sim.index*step-856)<180||glen&&Math.abs(sim.index*step-innerLoopSite)<330)details.screen(sim)
    if((lastEast-sim.x)**2+(lastSouth-sim.z)**2<12**2)return
    lastEast=sim.x;lastSouth=sim.z
    cells??=venueCells(distantBatches,batch=>({x:batch.east,z:batch.south}),batch=>Math.sqrt(batch.farLimit))
    for(const cell of cells)if(cell.visit(sim.x,sim.z))for(const batch of cell.items){
      const distance=(sim.x-batch.east)**2+(sim.z-batch.south)**2
      if(batch.distant&&!batch.mesh.visible&&distance>batch.farLimit)continue
      batch.distant=distance>batch.farLimit
      batch.mesh.count=distance<batch.fastenerLimit?batch.total:distance<batch.fineLimit?batch.middle:batch.coarse
      batch.mesh.visible=distance<batch.limit&&batch.mesh.count>0
      const distant=batch.geo.userData.pitTyre??batch.geo.userData.distant
      if(distant){
        if(distance<batch.detail)batch.mesh.geometry=batch.geo
        else if(distance>batch.detail*1.23)batch.mesh.geometry=distant
        continue
      }
      if(batch.geo===terraces.terrace){
        if(distance<batch.detail)batch.mesh.geometry=batch.geo
        else if(distance>batch.detail*1.12)batch.mesh.geometry=terraces.distant
        continue
      }
      if(batch.geo.userData.bleacher){
        if(distance<batch.detail){batch.mesh.geometry=batch.geo;batch.mesh.material=batch.mat}
        else if(distance>batch.detail*1.12){batch.mesh.geometry=batch.geo.userData.bleacher;batch.mesh.material=structure}
        continue
      }
      if(batch.geo.userData.crew){
        const near=distance<batch.detail||monza&&batch.mesh.geometry===batch.geo&&distance<(Math.sqrt(batch.detail)+12)**2
        batch.mesh.geometry=near?batch.geo:batch.geo.userData.proxy
        batch.mesh.material=near||monza?details.crew.material:structure
        continue
      }
      if(batch.geo.userData.seats){
        const near=distance<batch.detail||batch.middleReach&&batch.mesh.geometry===batch.geo&&distance<batch.detail*1.13
        const middle=distance<batch.middleReach||batch.middleReach&&batch.mesh.geometry===batch.geo.userData.middle&&distance<batch.middleReach*1.13
        const {silhouette,proxy}=batch.geo.userData
        batch.mesh.geometry=near?batch.geo:middle?batch.geo.userData.middle:silhouette??proxy??details.fans.proxy
        batch.mesh.material=near||middle?details.fans.material:silhouette?details.fans.distant:batch.geo.userData.rain?rainMaterial(0):crowd
        continue
      }
      if(!batch.geo.userData.near)continue
      const extra=batch.geo.userData.exitMargin
      const retained=extra&&batch.mesh.receiveShadow
      const inRange=distance<batch.detail||retained&&distance<(Math.sqrt(batch.detail)+extra)**2
      const near=batch.geo.userData.near
      const shape=!inRange?batch.geo:near.userData.grove?groveDetail(batch.mesh,batch.geo,sim.x,sim.z):near
      if(shape===batch.mesh.geometry)continue
      const detailed=shape!==batch.geo
      batch.mesh.geometry=shape
      batch.mesh.material=detailed?trees.lit:trees.flat
      batch.mesh.receiveShadow=detailed
    }
  }
  const contextTextures=scene.userData.contextTextures??=new Set()
  for(const map of [lensMap,darkLens]){
    if(Array.isArray(contextTextures))contextTextures.push(map)
    else contextTextures.add(map)
  }
  maps.users++
  let disposed=false
  scene.userData.dispose=()=>{
    if(disposed)return
    disposed=true
    delete scene.userData.trackFlag
    if(--maps.users===0){
      sharedMaps=undefined
      for(const map of [...spectatorMaps,glazing,concreteMap,lensMap,darkLens,lensBloom])map.dispose()
    }
    for(const material of crowdMaterials)material.dispose()
    terraces.distant.dispose()
    terraces.terrace.dispose()
    details.fans.dispose()
    if(details.crew){
      details.crew.geometry.userData.proxy.dispose()
      details.crew.geometry.dispose()
      details.crew.material.dispose()
    }
    trees?.dispose()
    for(const resource of release)resource.dispose()
    release.length=0
  }
}
