import * as T from 'three'
import {groundProjection} from './underbody.js'
import {plankWidth,plankLength,plankContactDepth,plankRoadSide} from './formula-skid-dimensions.js'
import {lagunaShoulder,lagunaStripe,lipBands,lipProfile} from './laguna.js'
import {clamp} from './catalog.js'
import {sampleRoad} from './drive.js'
import {abrasiveContact,brakeSteam,coveredSection,damagedFlow,deckPlanes,gravelContact,kerbContact,paverContact,rainfallWind,releaseWater,sampleKerb,sampleSpray,shelter,unpaved,wakeSpread,waterFlux,wheelspin} from './weather-cover.js'
import {collisionComposite,contactWater,exposedTyre,frictionSpeed,grazeStrength,impactBody,impactMark,impactRise,lampPower,oppositeContact,parallelTyre,plankEffects,sampleSparkOffset,poolDepth,poolExitDepth,scrapeContact,scrapePulse,shoulderShare,tyreShoulder,vehicleImpactPoint,wallStrikeRise,wallStrikeSpeed} from './scrape.js'
import {headLamps,tailLamps} from './reflection-hulls.js'
import {dippedHeadlightAim} from './race-headlight-aim.js'
import {headlightFlux} from './race-light-state.js'
import {weatherInputs} from './weather-volume-inputs.js'
import {sampleCloudLight} from './rain-sky-field.js'
import {kerbScale,raisedKerb,roadProfile,wheelRoad,worldFootprint} from './tyres.js'
import {roadHeight as surfaceHeight,kerbDivisions,kerbProfile,shoulderLevel,railInset,paddedSpan,pitShoulder,concreteWall,speedwayWall} from './surface.js'

export function effectProfile(probe,path,road,edge,station,across,east,south,axisX,axisZ){
  let share
  if(edge>0&&(path.track.id==='US5'||path.track.id==='US9')){
    const length=Math.hypot(axisX,axisZ)
    if(length>.0001)share=worldFootprint(path,probe,station,across,road.width,east,south,axisX/length,axisZ/length)
  }
  roadProfile(probe,path,road,edge,station,0,across,0,share)
}

function dynamic(geometry,name,size,count){
  const Attribute=geometry.isInstancedBufferGeometry?T.InstancedBufferAttribute:T.BufferAttribute
  const buffer=new Attribute(new Float32Array(count*size),size)
  buffer.onUpload(()=>buffer.clearUpdateRanges())
  geometry.setAttribute(name,buffer.setUsage(T.DynamicDrawUsage))
  return buffer
}

function upload(buffer,cursor,written,capacity){
  const elements=buffer.array.length/capacity
  const count=Math.min(written,capacity),start=(cursor-count+capacity)%capacity
  const first=Math.min(count,capacity-start)
  if(count===capacity||buffer.updateRanges.length>=4){
    buffer.clearUpdateRanges()
    buffer.addUpdateRange(0,buffer.array.length)
  }else{
    buffer.addUpdateRange(start*elements,first*elements)
    if(first<count)buffer.addUpdateRange(0,(count-first)*elements)
  }
  buffer.needsUpdate=true
}

function shiftBirths(buffer,count,seconds){
  if(!count)return
  for(let index=0;index<count;index++)buffer.array[index*buffer.itemSize]-=seconds
  buffer.clearUpdateRanges()
  buffer.addUpdateRange(0,count*buffer.itemSize)
  buffer.needsUpdate=true
}

export function roadContact(path,quality){
  const wall=path.track.width+5.52
  const glen=path.track.id==='US5',laguna=path.track.id==='US9',ramped=glen||laguna
  const shoulderWidth=laguna?lagunaShoulder:1.56
  const divisions=kerbDivisions(path.track,quality)
  const edges=new Array(path.points.length)
  const deckFaces=new Array(edges.length*2)
  function edgeAt(index){
    if(edges[index])return edges[index]
    const point=path.points[index]
    const width=point.width??path.track.width
    return edges[index]=[-width,width].map(side=>({x:point.x+side*point.rx,y:surfaceHeight(point,side,wall),z:point.z+side*point.rz}))
  }
  function shoulder(point,edge,side,pit){
    const outside=side*((point.width??path.track.width)+(ramped&&!pit?shoulderWidth:5.52))
    return edge[pit?'pit':'shoulder']??={x:point.x+outside*point.rx,y:surfaceHeight(point,outside,wall),z:point.z+outside*point.rz}
  }
  function runoff(point,edge,side){
    if(edge.runoff)return edge.runoff
    function vertex(margin,rise){
      const across=side*((point.width??path.track.width)+margin)
      return {x:point.x+across*point.rx,y:surfaceHeight(point,across,wall)+rise,z:point.z+across*point.rz}
    }
    const margin=5.52-railInset(point,side)
    const contacts={grass:vertex(shoulderWidth,-.008),outer:vertex(margin,-.016)}
    if(laguna&&side>0&&point.apronEdge){
      contacts.apron=vertex(shoulderWidth,-.006)
      contacts.trap=vertex(point.apronEdge,-.008)
      contacts.stones=contacts.outer
    }
    if(glen){
      contacts.apron=vertex(1.56,-.006)
      if(side<0&&point.grassEdge)contacts.lawn=vertex(point.grassEdge,-.016)
      if(side<0&&point.accessEdge){
        contacts.access=vertex(point.accessEdge,-.016)
        contacts.strip=vertex(point.accessOuter,-.016)
      }
      if(point.gravelSide===side){
        contacts.trap=vertex(point.gravelEdge,.006)
        contacts.stones=vertex(point.gravelOuter,point.gravelHeight)
        if(side>0)contacts.verge=vertex(margin,.006)
      }
    }
    return edge.runoff=contacts
  }
  function paintEdges(point,side,flat){
    return (flat?[0,1.05]:[lagunaStripe.inner,lagunaStripe.outer]).map(margin=>{
      const across=side*(point.width+margin)
      return {x:point.x+across*point.rx,y:surfaceHeight(point,across,wall)+.003,z:point.z+across*point.rz}
    })
  }
  function paintHeight(east,south,normal,first,last,point,next,side,flat){
    const key=flat?'flushPaint':'stripe'
    const start=first[key]??=paintEdges(point,side,flat)
    const end=last[key]??=paintEdges(next,side,flat)
    return sample(east,south,start[0],start[1],end[0],normal)??sample(east,south,start[1],end[1],end[0],normal)
  }
  function raisedMesh(point,next,side,segment,lip){
    const faces=[]
    const first=lip?(point.lip??0)*side:kerbScale(path,segment,0,side,point)
    const last=lip?(next.lip??0)*side:kerbScale(path,segment,1,side,point)
    function vertex(row,margin,rise){
      const across=side*(row.width+margin)
      return {x:row.x+across*row.rx,y:surfaceHeight(row,across,wall)+rise,z:row.z+across*row.rz}
    }
    const count=lip?lipBands.length:kerbProfile.length-2
    for(let column=0;column<count;column++){
      const margin=lip?lipBands[column]:kerbProfile[column+1][0]
      const height=lip?lipProfile(margin):kerbProfile[column+1][1]
      const base=lip?shoulderLevel:0
      const from=vertex(point,margin,base+height*first),to=vertex(next,margin,base+height*last)
      for(let index=0;index<=divisions;index++){
        const ratio=index/divisions
        const wave=lip?0:.008*Math.sin(ratio*Math.PI*2)*(first+(last-first)*ratio)
        faces.push({x:from.x+ratio*(to.x-from.x),y:from.y+ratio*(to.y-from.y)+wave,z:from.z+ratio*(to.z-from.z)})
      }
    }
    return faces
  }
  function raisedHeight(nodes,east,south,normal){
    const stride=divisions+1
    for(let band=0;band<nodes.length-stride;band+=stride)for(let row=0;row<divisions;row++){
      const first=band+row,second=first+stride
      const height=sample(east,south,nodes[first],nodes[second],nodes[first+1],normal)??sample(east,south,nodes[second],nodes[second+1],nodes[first+1],normal)
      if(height!==undefined)return height
    }
  }
  function sample(east,south,start,middle,end,normal,tolerance=.001){
    const alongX=middle.x-start.x,alongZ=middle.z-start.z,crossX=end.x-start.x,crossZ=end.z-start.z
    const area=alongX*crossZ-alongZ*crossX
    if(Math.abs(area)<0.0001)return
    const offsetX=east-start.x,offsetZ=south-start.z
    const along=(offsetX*crossZ-offsetZ*crossX)/area
    const across=(offsetZ*alongX-offsetX*alongZ)/area
    if(along< -tolerance||across< -tolerance||along+across>1+tolerance)return
    const alongY=middle.y-start.y,crossY=end.y-start.y
    if(normal)normal.set((alongY*crossZ-crossY*alongZ)/area,(crossY*alongX-alongY*crossX)/area)
    return start.y+alongY*along+crossY*across+.009
  }
  // The contact patches and spray share hundreds of queries on the same
  // two asphalt triangles. Compute their planes once per visited segment.
  function deckFace(start,middle,end){
    const alongX=middle.x-start.x,alongZ=middle.z-start.z,crossX=end.x-start.x,crossZ=end.z-start.z
    const alongY=middle.y-start.y,crossY=end.y-start.y
    const area=alongX*crossZ-alongZ*crossX
    if(Math.abs(area)<.0001)return null
    const slopeX=(alongY*crossZ-crossY*alongZ)/area,slopeZ=(crossY*alongX-alongY*crossX)/area
    return {start,alongX,alongZ,crossX,crossZ,alongY,crossY,area,slopeX,slopeZ}
  }
  function deckHeight(face,east,south,normal){
    if(!face)return
    const offsetX=east-face.start.x,offsetZ=south-face.start.z
    const along=(offsetX*face.crossZ-offsetZ*face.crossX)/face.area
    if(along<-.001)return
    const across=(offsetZ*face.alongX-offsetX*face.alongZ)/face.area
    if(across<-.001||along+across>1.001)return
    if(normal)normal.set(face.slopeX,face.slopeZ)
    return face.start.y+face.alongY*along+face.crossY*across+.009
  }
  function roadHeight(index,east,south,fallback,normal,deckOnly=false){
    const base=index>=0&&index<edges.length?index:((index%edges.length)+edges.length)%edges.length
    for(let search=0;search<=4;search++){
      const shift=search%2?(search+1)/2:-search/2
      const nearby=base+shift
      const segment=nearby>=0&&nearby<edges.length?nearby:(nearby+edges.length)%edges.length
      const slot=segment*2
      if(deckFaces[slot]===undefined){
        const front=edgeAt(segment),rear=edgeAt((segment+1)%edges.length)
        deckFaces[slot]=deckFace(front[0],front[1],rear[0])
        deckFaces[slot+1]=deckFace(front[1],rear[1],rear[0])
      }
      const height=deckHeight(deckFaces[slot],east,south,normal)??deckHeight(deckFaces[slot+1],east,south,normal)
      if(height!==undefined)return height
    }
    for(let search=0;search<=4;search++){
      const shift=search%2?(search+1)/2:-search/2
      const segment=(base+shift+edges.length)%edges.length
      const point=path.points[segment],next=path.points[(segment+1)%edges.length]
      const across=(east-point.x)*point.rx+(south-point.z)*point.rz
      if(Math.abs(across)<(point.width??path.track.width)-1)continue
      const side=across>0?1:-1,slot=side>0?1:0
      const inner=edgeAt(segment)[slot],end=edgeAt((segment+1)%edges.length)[slot]
      const pit=ramped&&pitShoulder(path.track,segment*path.step,side)
      const outer=shoulder(point,inner,side,pit),finish=shoulder(next,end,side,pit)
      const tolerance=laguna&&side>0&&point.apronEdge&&next.apronEdge?1e-6:.001
      const bankHeight=sample(east,south,inner,outer,end,normal,tolerance)??sample(east,south,outer,finish,end,normal,tolerance)
      if(bankHeight===undefined){
        if(!ramped||pit)continue
        const first=runoff(point,inner,side),last=runoff(next,end,side)
        if(first.lawn&&last.lawn){
          const near=first.access??first.outer,far=last.access??last.outer
          const lawn=sample(east,south,first.lawn,near,last.lawn,normal,1e-6)??sample(east,south,near,far,last.lawn,normal,1e-6)
          if(lawn!==undefined)return lawn
          if(first.access&&last.access){
            const pathHeight=sample(east,south,near,first.strip,far,normal,1e-6)??sample(east,south,first.strip,last.strip,far,normal,1e-6)
            if(pathHeight!==undefined)return pathHeight
            const strip=sample(east,south,first.strip,first.outer,last.strip,normal,1e-6)??sample(east,south,first.outer,last.outer,last.strip,normal,1e-6)
            if(strip!==undefined)return strip
          }
        }
        if(first.trap&&last.trap){
          const tolerance=laguna?1e-6:.001
          const gravel=sample(east,south,first.trap,first.stones,last.trap,normal,tolerance)??sample(east,south,first.stones,last.stones,last.trap,normal,tolerance)
          if(gravel!==undefined)return gravel
          if(first.verge&&last.verge){
            const grass=sample(east,south,first.stones,first.verge,last.stones,normal)??sample(east,south,first.verge,last.verge,last.stones,normal)
            if(grass!==undefined)return grass
          }
        }
        const field=glen&&(point.apronMask&(side<0?1:2))||laguna&&first.trap&&last.trap?'apron':'grass'
        const startEdge=field==='apron'&&(first.trap||first.lawn)||first.outer,endEdge=field==='apron'&&(last.trap||last.lawn)||last.outer
        const height=sample(east,south,first[field],startEdge,last[field],normal,1e-6)??sample(east,south,startEdge,endEdge,last[field],normal,1e-6)
        if(height!==undefined)return height
        continue
      }
      if(deckOnly)return bankHeight
      if(ramped){
        const mask=side<0?1:2
        if(point.kerbMask&mask){
          if(point.lip*side>0||next.lip*side>0){
            const nodes=inner.lipMesh??=raisedMesh(point,next,side,segment,true)
            const height=raisedHeight(nodes,east,south,normal)
            if(height!==undefined)return height
          }
          const nodes=inner.kerbMesh??=raisedMesh(point,next,side,segment,false)
          const height=raisedHeight(nodes,east,south,normal)
          if(height!==undefined)return height
          if(laguna)return paintHeight(east,south,normal,inner,end,point,next,side,false)??bankHeight+shoulderLevel
        }else if(point.kerbMask&(mask<<2)){
          return paintHeight(east,south,normal,inner,end,point,next,side,true)??bankHeight+shoulderLevel
        }
        return bankHeight+shoulderLevel
      }
      const alongX=end.x-inner.x,alongZ=end.z-inner.z
      const lengthSq=alongX*alongX+alongZ*alongZ||1
      const fraction=clamp(((east-inner.x)*alongX+(south-inner.z)*alongZ)/lengthSq)
      const margin=side*((east-inner.x-fraction*alongX)*point.rx+(south-inner.z-fraction*alongZ)*point.rz)
      if(margin>shoulderWidth)return bankHeight-.008-.008*clamp((margin-shoulderWidth)/(5.52-shoulderWidth))
      if(margin>1.05||!raisedKerb(path.track,point,(segment+.5)*path.step,side))return bankHeight+shoulderLevel
      if(side>0&&(fraction*2*path.step<point.rightDrain||(1-fraction)*2*path.step<next.rightDrain))return bankHeight-.006
      const slope=margin<.81?.066/.81:-.064/.24
      const profile=.078+(margin-.81)*slope
      const row=Math.min(divisions-1,Math.floor(fraction*divisions))
      const startRise=row===1?.008:row===3?-.008:0
      const endRise=divisions>1?(row===0?.008:row===2?-.008:0):0
      const ripple=startRise+(endRise-startRise)*(fraction*divisions-row)
      if(normal){
        const gradient=divisions*(endRise-startRise)/lengthSq
        normal.x+=side*point.rx*slope+alongX*gradient
        normal.y+=side*point.rz*slope+alongZ*gradient
      }
      return bankHeight+profile+ripple
    }
    return fallback
  }
  return {roadHeight,edgeAt}
}

let treadPixels
function treadPattern(){
  const pixels=new Uint8Array(64*128*4)
  for(let row=0;row<128;row++)for(let column=0;column<64;column++){
    const across=column/63,edge=clamp((0.5-Math.abs(across-0.5))*12)
    const groove=Math.min(Math.abs(across-0.225),Math.abs(across-0.415),Math.abs(across-0.59),Math.abs(across-0.785))
    const shoulder=clamp((Math.abs(across-0.5)-0.19)*11)
    const sipe=clamp(Math.abs(Math.sin((row+shoulder**2*6.2)*Math.PI/8))*3)
    const rib=clamp(groove*32,0.26,1)*(1-shoulder*(1-sipe)*0.54)
    const grain=0.62+Math.random()*0.38
    pixels.set([255*rib,255,255,255*edge*grain*(0.89+0.11*Math.sin(column*7.8))],4*(row*64+column))
  }
  return pixels
}

function tread(layer){
  treadPixels??=treadPattern()
  const texture=layer.own(new T.DataTexture(treadPixels,64,128))
  texture.wrapT=T.RepeatWrapping;texture.generateMipmaps=true
  texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter
  texture.needsUpdate=true
  return texture
}

export function hubHeight(wheel){
  return (wheel.rollingRadius??wheel.radius)+(wheel.bump??0)
}

export function barrierContactHeight(car,pose,forward,right,barrierHeight){
  const belt=car.height*('PCGH'.includes(car.type)?.509:.574)
  const lift=.008+(pose.heave||0)+forward*(pose.pitch||0)+right*(pose.roll||0)
  return Math.max(.05,lift+clamp(barrierHeight-lift,.018,belt))
}

function shoulderOffset(trim,right){
  return right?1-2*Math.max(0,trim):-1-2*Math.min(0,trim)
}

const wetTreadLife=4.4,dryTreadLife=25
// One ownership bit per driver, including the player and up to nine rivals.
const driverCount=10

function rubber(layer,capacity,tyres,wet){
  const geometry=layer.own(new T.BufferGeometry()),count=capacity*4
  const owners=new Uint16Array(capacity)
  const position=dynamic(geometry,'position',3,count),uv=dynamic(geometry,'uv',2,count)
  const marks=dynamic(geometry,'treadMark',4,count)
  const residue=dynamic(geometry,'treadDirt',1,count)
  const flat=dynamic(geometry,'treadFlat',2,count)
  const attributes=[position,uv,marks,residue,flat]
  const water=wet?dynamic(geometry,'treadWater',2,count):null
  if(water)attributes.push(water)
  const clock={value:0},lifetime={value:wet?wetTreadLife:dryTreadLife}
  const expiry=wet?new Float64Array(capacity):null
  // Duplicate the index sequence in-place so a wrapped trail uses one draw.
  const triangles=new Uint16Array(capacity*12)
  for(let slot=0;slot<capacity;slot++){
    const index=slot*6,offset=slot*4
    triangles[index]=offset
    triangles[index+1]=triangles[index+4]=offset+1
    triangles[index+2]=triangles[index+3]=offset+2
    triangles[index+5]=offset+3
  }
  triangles.copyWithin(capacity*6,0,capacity*6)
  geometry.setIndex(new T.BufferAttribute(triangles,1));geometry.setDrawRange(0,0)
  const map=tread(layer)
  const material=layer.own(new T.MeshBasicMaterial({color:0x242320,map,transparent:true,depthWrite:false,
    side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}))
  material.forceSinglePass=true
  material.treadUniforms={clock,lifetime}
  if(wet)material.defines={...material.defines,WET_TREAD:1}
  material.onBeforeCompile=shader=>{
    shader.uniforms.treadClock=clock;shader.uniforms.treadLife=lifetime
    shader.vertexShader=`attribute vec4 treadMark; attribute float treadDirt; attribute vec2 treadFlat;
      #ifdef WET_TREAD
        attribute vec2 treadWater;
      #endif
      varying vec2 spot; varying float deposit; uniform float treadClock,treadLife; varying vec2 tread;
    `+shader.vertexShader.replace('#include <color_vertex>',`#include <color_vertex>
      deposit=treadDirt;
      spot=treadFlat;
      float treadDistance=distance((modelMatrix*vec4(position,1.)).xz,cameraPosition.xz);
      float treadVisibility=1.-smoothstep(58.,84.,treadDistance);
      float age=(treadClock-treadMark.x)/treadLife;
      float rubber=treadMark.y*clamp(2.6*(1.-age/max(.1,treadMark.w)),0.,1.);
      #ifdef WET_TREAD
        float water=treadWater.x*clamp(2.6*(1.-age/max(.1,treadWater.y)),0.,1.);
        rubber=max(rubber,water);
      #endif
      tread=vec2(treadVisibility*rubber,treadMark.z);`)
    shader.fragmentShader='varying vec2 spot; varying float deposit; varying vec2 tread;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      vec4 impression=texture2D(map,vMapUv);
      float flatten=spot.y*mix(pow(.5+.5*cos(spot.x),6.),.22558594,smoothstep(.81,3.14,fwidth(spot.x)));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.19,.108,.047),deposit);
      diffuseColor.a*=min(1.,tread.x*impression.a*(1.+.29*flatten))*mix(1.,impression.r,tread.y*(1.-.84*flatten));`)
  }
  const mesh=new T.Mesh(geometry,material)
  mesh.visible=false;mesh.frustumCulled=false;mesh.renderOrder=1;layer.add(mesh)
  let cursor=0,used=0,written=0,reclaimAt=0,nextExpiry=Infinity
  function mark(previous,next){
    const travelX=next.x-previous.x,travelZ=next.z-previous.z
    const twist=previous.dx*next.dz-previous.dz*next.dx
    const first=previous.dx*travelZ-previous.dz*travelX+shoulderOffset(next.trim,false)*twist
    const second=next.dx*travelZ-next.dz*travelX+shoulderOffset(previous.trim,true)*twist
    if(first*second<0)return
    owners[cursor]=tyres.owner
    const offset=cursor*4
    let death=-Infinity
    for(let corner=0;corner<4;corner++){
      const sample=corner<2?previous:next
      const shoulder=shoulderOffset(sample.trim,corner%2)
      position.setXYZ(offset+corner,sample.x+sample.dx*shoulder,corner%2?sample.rightY:sample.leftY,sample.z+sample.dz*shoulder)
      uv.setXY(offset+corner,(shoulder+1)*.5,sample.run)
      const pressure=1+shoulder*sample.pressureBias
      const grooves=clamp(sample.grooves+shoulder*sample.grooveBias)
      const strength=sample.intensity*pressure
      const coverage=water&&sample.strength>0?strength/sample.strength:0
      const rubber=water?coverage*sample.deposit:strength
      marks.setXYZW(offset+corner,sample.time,clamp(rubber),grooves,sample.persistence)
      if(water){
        const imprint=coverage*sample.imprint
        water.setXY(offset+corner,clamp(imprint),sample.waterLife)
        const life=Math.max(rubber>1/255?marks.getW(offset+corner):0,imprint>1/255?water.getY(offset+corner):0)
        if(life)death=Math.max(death,marks.getX(offset+corner)+lifetime.value*Math.max(.1,life))
      }
      residue.setX(offset+corner,sample.treadDirt)
      flat.setXY(offset+corner,sample.phase,sample.flat)
    }
    if(expiry){
      expiry[cursor]=death
      nextExpiry=Math.min(nextExpiry,death)
    }
    used=Math.min(used+1,capacity);cursor=(cursor+1)%capacity;written++
  }
  function moveMarks(target,source,count){
    owners.copyWithin(target,source,source+count)
    if(expiry)expiry.copyWithin(target,source,source+count)
    for(const buffer of attributes){
      const size=buffer.itemSize*4
      buffer.array.copyWithin(target*size,source*size,(source+count)*size)
    }
  }
  function remove(mask,time=clock.value){
    const first=(cursor-used+capacity)%capacity
    let live=0,unchanged=used,sourceStart=0,targetStart=0,count=0
    nextExpiry=Infinity
    for(let slot=0;slot<used;slot++){
      const source=(first+slot)%capacity
      if(owners[source]&mask||expiry&&expiry[source]<=time)continue
      if(expiry)nextExpiry=Math.min(nextExpiry,expiry[source])
      const target=(first+live++)%capacity
      if(source===target)continue
      if(source!==sourceStart+count||target!==targetStart+count){
        if(count)moveMarks(targetStart,sourceStart,count)
        else unchanged=live-1
        sourceStart=source;targetStart=target;count=0
      }
      count++
    }
    if(count)moveMarks(targetStart,sourceStart,count)
    if(live===used)return
    if(!live)return reset()
    written=live-Math.min(live,unchanged,Math.max(0,used-written))
    used=live;cursor=(first+live)%capacity
  }
  function update(time){
    if(!used)return
    clock.value=time
    let first=(cursor-used+capacity)%capacity
    while(used&&(expiry?expiry[first]<=time:time-marks.getX(first*4+2)>lifetime.value)){
      first=(first+1)%capacity
      used--
    }
    if(!used){reset();return}
    if(expiry&&time>=nextExpiry&&time>=reclaimAt){
      reclaimAt=time+lifetime.value*.1
      remove(0,time)
      if(!used)return
    }
    geometry.setDrawRange(first*6,used*6)
    if(written){
      mesh.visible=true
      for(const buffer of attributes)upload(buffer,cursor,written,capacity)
      written=0
    }
  }
  function shiftTime(seconds){
    if(!used)return
    const count=cursor<used?capacity:cursor
    shiftBirths(marks,count*4,seconds)
    if(expiry){
      for(let slot=0;slot<count;slot++)expiry[slot]-=seconds
      nextExpiry-=seconds;reclaimAt-=seconds
    }
  }
  function reset(){
    mesh.visible=false;cursor=0;used=0;written=0;geometry.setDrawRange(0,0)
    clock.value=0;reclaimAt=0;nextExpiry=Infinity
    for(const buffer of attributes)buffer.clearUpdateRanges()
  }
  function pressure(time){
    if(used<capacity*.65)return 0
    const first=(cursor-used+capacity)%capacity
    const oldest=marks.getX(first*4+2)
    return T.MathUtils.smoothstep(used/capacity,.65,.96)*(1-T.MathUtils.smoothstep(time-oldest,1.25,4))
  }
  return {mark,update,reset,shiftTime,remove,pressure}
}

const shellMask=`
  uniform vec3 carSize;
  uniform vec4 roofline[17];
  uniform vec4 endCompression[6];
  float bodyShell(int index,vec3 chassis){
    vec4 crush=endCompression[index];
    vec2 face=chassis.z<0.?crush.xy:crush.zw;
    float shift=mix(face.x,face.y,smoothstep(-.5,.5,chassis.x/carSize.x));
    float correction=shift*smoothstep(.66,1.,abs(chassis.z)/carSize.y)*(1.-smoothstep(.36,.69,chassis.y/carSize.z));
    float station=chassis.z+sign(chassis.z)*correction;
    float depth=abs(station)-carSize.y;
    if(depth>.06)return depth;
    float phase=clamp(8.+8.*station/carSize.y,0.,16.);
    int section=min(15,int(phase));
    vec4 shape=mix(roofline[section],roofline[section+1],phase-float(section));
    float edge=smoothstep(shape.z,shape.w,abs(chassis.x));
    float roof=mix(shape.x,shape.y,edge);
    return max(max(abs(chassis.x)-shape.w,depth),chassis.y-roof);
  }`

const vehicleMask=`
  ${shellMask}
  uniform vec4 vehicles[6];
  uniform vec4 openFront;
  uniform vec4 openRear;
  uniform vec4 roadPlane[6];
  uniform vec4 suspension[6];
  uniform vec3 wheelState[24];
  uniform int carCount;
  #ifdef WET_SPRAY
    uniform vec4 rotorLight[24];
    uniform vec4 rotorGain[6];
    uniform vec2 brakeGlow[6];
    uniform vec4 lampShape[18];
    uniform vec3 lampHeight[6];
    uniform vec4 headlights[12];
    uniform vec4 beamShape[6];
    uniform vec4 beamAxis[6];
    uniform vec4 headTilt[6];
    uniform vec4 tailTilt[6];
  #endif
  float openWheel(int index,float across,float behind,float height){
    bool front=behind<0.;
    vec4 axle=front?openFront:openRear;
    int corner=(front?0:2)+(across<0.?0:1);
    vec3 state=wheelState[4*index+corner];
    vec2 hub=vec2(across+(across<0.?axle.y:-axle.y),behind+(front?axle.x:-axle.x));
    float lateral=dot(hub,state.xy);
    float depth=dot(hub,vec2(-state.y,state.x));
    float radial=length(vec2(depth,height-state.z))-axle.z;
    return max(abs(lateral)-axle.w,radial);
  }
  float singleSeater(vec2 local,float behind,float height){
    vec4 axle=behind<0.?openFront:openRear;
    float nose=smoothstep(.16,.94,-behind/carSize.y);
    float spine=max(local.x-mix(.28,.12,nose),height-carSize.z*mix(.71,.23,nose));
    float pods=max(local.x-carSize.x*.79,max(local.y-axle.x*.65,height-carSize.z*.49));
    float cockpit=max(local.x-.19,max(local.y-axle.x*.35,height-carSize.z*.94));
    float width=behind<0.?carSize.x:carSize.x*.58;
    float altitude=behind<0.?.16:carSize.z*.84;
    float wing=max(max(local.x-width,abs(height-altitude)-.082),carSize.y-local.y-.48);
    float body=min(min(spine,pods),min(cockpit,wing));
    return max(local.y-carSize.y,body);
  }
  vec3 chassisPoint(int index,vec3 point){
    vec4 pose=suspension[index];
    vec2 profile=mat2(pose.x,-pose.y,pose.y,pose.x)*vec2(point.y-roadPlane[index].w,point.z);
    vec2 crossSection=mat2(pose.z,-pose.w,pose.w,pose.z)*vec2(point.x,profile.x);
    return vec3(crossSection,profile.y);
  }
  #ifdef WET_SPRAY
    vec3 beamPoint(int index,vec3 world){
      vec4 vehicle=vehicles[index];
      vec2 delta=world.xz-vehicle.xy;
      float height=world.y-dot(roadPlane[index].xyz,vec3(delta,1.));
      return chassisPoint(index,vec3(dot(delta,vehicle.zw),height,dot(delta,vec2(-vehicle.w,vehicle.z))));
    }
    float boxShadow(vec3 origin,vec3 reciprocal,vec3 extent){
      vec3 start=(-extent-origin)*reciprocal,finish=(extent-origin)*reciprocal;
      vec3 nearSide=min(start,finish),farSide=max(start,finish);
      return min(1.,min(min(farSide.x,farSide.y),farSide.z))-max(0.,max(max(nearSide.x,nearSide.y),nearSide.z));
    }
    float beamScatter(int emitter,vec3 lamp,vec3 point,float gap,bool drop){
      bool shadow=carCount>1&&gap>=.46;
      if(!shadow&&!drop)return 1.;
      vec4 axis=vehicles[emitter];
      vec2 offset=axis.zw*lamp.x+vec2(-axis.w,axis.z)*lamp.z;
      vec3 start=vec3(axis.x+offset.x,lamp.y+dot(roadPlane[emitter].xyz,vec3(offset,1.)),axis.y+offset.y);
      float phase=1.;
      if(drop){
        vec3 incoming=point-start,outgoing=cameraPosition-point;
        float facing=dot(incoming,outgoing)*inversesqrt(max(.000001,dot(incoming,incoming)*dot(outgoing,outgoing)));
        phase=.54+1.32*smoothstep(.26,.98,facing);
      }
      if(!shadow)return phase;
      vec2 ray=start.xz-point.xz;
      float lengthSq=max(dot(ray,ray),.0001);
      float reachSq=dot(carSize.xy,carSize.xy)+1.;
      float shade=0.;
      for(int index=0;index<6;index++){
        if(index>=carCount)break;
        if(index==emitter)continue;
        vec2 relative=vehicles[index].xy-point.xz;
        vec2 separation=relative-ray*clamp(dot(relative,ray)/lengthSq,0.,1.);
        if(dot(separation,separation)>reachSq)continue;
        vec3 local=beamPoint(index,start),delta=beamPoint(index,point)-local;
        vec3 reciprocal=mix(vec3(-1.),vec3(1.),step(vec3(0.),delta))/max(abs(delta),vec3(.00001));
        vec3 extent=carSize.xzy;
        vec3 floorSize=extent*(openFront.x>0.?vec3(.72,.19,.58):vec3(.96,.215,.90));
        float lower=boxShadow(local-vec3(0.,floorSize.y+.07,0.),reciprocal,floorSize);
        vec3 roofSize=extent*(openFront.x>0.?vec3(.18,.22,.21):vec3(.72,.215,.405));
        float upper=boxShadow(local-vec3(0.,extent.y*.688,0.),reciprocal,roofSize);
        shade=max(shade,max(lower,upper)*gap);
        if(shade>=.28)return 0.;
      }
      return phase*(1.-smoothstep(0.,.28,shade));
    }
  #endif
  float vehicleExposure(vec3 point,bool lit,bool drop,out vec2 glow,bool clipPlayer){
    glow=vec2(0.);
    float visibility=1.;
    for(int index=0;index<6;index++){
      if(index>=carCount)break;
      vec4 vehicle=vehicles[index];
      vec2 relative=point.xz-vehicle.xy;
      float distanceSq=dot(relative,relative);
      bool closeToCar=distanceSq<dot(carSize.xy,carSize.xy)+1.;
      #ifdef WET_SPRAY
        if(!closeToCar&&(!lit||distanceSq>124.))continue;
      #else
        if(!closeToCar)continue;
      #endif
      float behind=dot(relative,vec2(-vehicle.w,vehicle.z));
      float across=dot(relative,vehicle.zw);
      float height=point.y-dot(roadPlane[index].xyz,vec3(relative,1.));
      if(closeToCar&&!(clipPlayer&&index==0)){
        vec3 chassis=chassisPoint(index,vec3(across,height,behind));
        float clearance;
        if(openFront.x>0.)clearance=min(singleSeater(abs(chassis.xz),chassis.z,chassis.y),openWheel(index,across,behind,height));
        else clearance=bodyShell(index,chassis);
        if(clearance<=-.09)return 0.;
        visibility*=smoothstep(-.09,.06,clearance);
      }
      #ifdef WET_SPRAY
        if(!lit)continue;
        if(closeToCar&&height<1.24){
          int corner=(behind<0.?0:2)+(across<0.?0:1);
          float heat=rotorGain[index][corner];
          if(heat>0.){
            vec4 hub=rotorLight[4*index+corner];
            vec3 gap=vec3(across,height,behind)-hub.xyz;
            vec2 axis=wheelState[4*index+corner].xy*sign(hub.x);
            float facing=dot(axis,gap.xz);
            float radial=length(vec2(gap.y,dot(gap.xz,vec2(-axis.y,axis.x))))-hub.w;
            float distanceToDisc=length(vec2(facing,max(0.,radial)));
            glow.x+=heat*smoothstep(.01,.15,facing)*(1.-smoothstep(.13,.63,distanceToDisc));
          }
        }
        bool rear=behind>0.&&distanceSq<56.&&max(brakeGlow[index].x,brakeGlow[index].y)>0.;
        bool front=behind<0.&&max(beamShape[index].z,beamShape[index].w)>0.;
        if(!front&&!rear)continue;
        float reflected=0.;
        if(rear){
          vec4 axis=beamAxis[index];
          float peak=0.;
          for(int slot=0;slot<3;slot++){
            vec4 lamp=lampShape[3*index+slot];
            float gap=behind-lamp.z;
            if(lamp.w<=0.||gap<=0.||gap>=4.)continue;
            vec2 source=vec2(lamp.w,lampHeight[index][slot]);
            vec2 delta=vec2(across,height)-lamp.xy-axis.xy*gap;
            delta=mat2(axis.z,-axis.w,axis.w,axis.z)*delta;
            if(slot!=1)delta-=(slot==0?tailTilt[index].xy:tailTilt[index].zw)*gap;
            vec2 offset=max(abs(delta)-source,vec2(0.))/(vec2(.26,.28)+gap*vec2(.42,.25));
            float beam=1.-smoothstep(.06,1.,dot(offset,offset));
            if(beam<=0.)continue;
            float localX=clamp(across,lamp.x-lamp.w,lamp.x+lamp.w);
            float power=mix(brakeGlow[index].x,brakeGlow[index].y,smoothstep(-.12,.12,localX));
            float contribution=power*beam*(1.-smoothstep(2.,4.,gap))/(1.+gap*gap*.72);
            float energy=contribution*beamScatter(index,lamp.xyz,point,gap,drop);
            reflected+=energy;
            peak=max(peak,energy);
          }
          reflected=mix(peak,reflected,.18);
        }else{
          vec4 axis=beamAxis[index];
          for(int side=0;side<2;side++){
            vec4 lamp=headlights[2*index+side];
            float gap=lamp.z-behind;
            if(lamp.w<=0.||gap<=0.||gap>=8.||beamShape[index][2+side]<=0.)continue;
            vec2 source=vec2(lamp.w,beamShape[index][side]);
            vec2 delta=vec2(across,height)-lamp.xy;
            delta=mat2(axis.z,-axis.w,axis.w,axis.z)*delta;
            delta-=(side==0?headTilt[index].xy:headTilt[index].zw)*gap;
            vec2 spread=source+vec2(.21,.17)+gap*vec2(.32,.15);
            vec2 footprint=delta/spread;
            float radial=dot(footprint,footprint);
            float beam=(1.-smoothstep(.62,1.18,radial))*(.76+.24*exp(-3.2*radial));
            if(beam<=0.)continue;
            reflected+=beamShape[index][2+side]*beam*beamScatter(index,lamp.xyz,point,gap,drop)*(1.-smoothstep(4.5,8.,gap))/(1.+gap*gap*.19);
          }
        }
        if(reflected<=0.)continue;
        if(rear)glow.x+=reflected;
        else glow.y+=reflected;
      #endif
    }
    return visibility;
  }
  float vehicleExposure(vec3 point,bool lit,bool drop,out vec2 glow){
    return vehicleExposure(point,lit,drop,glow,false);
  }
  float vehicleExposure(vec3 point){
    vec2 unused;
    return vehicleExposure(point,false,false,unused);
  }`

const portalMask=`
  uniform vec4 entrance,exitPlane;
  float portalDistance(vec2 point){
    if(dot(entrance.zw,entrance.zw)<.5)return 100.;
    float intoCover=dot(point-entrance.xy,entrance.zw);
    float outOfCover=dot(point-exitPlane.xy,exitPlane.zw);
    return max(-intoCover,outOfCover);
  }
  float rainExposure(vec2 point){
    return smoothstep(-.85,.85,portalDistance(point));
  }`

const frustumMask=`
  bool outsideView(vec3 eye,float extent){
    vec4 projected=projectionMatrix*vec4(eye,1.);
    // Camera-facing quads have a single eye-space depth, even for offset lenses.
    if(abs(projected.z)>projected.w)return true;
    vec2 limit=vec2(projected.w)+extent*abs(vec2(projectionMatrix[0][0],projectionMatrix[1][1]));
    return any(greaterThan(abs(projected.xy),limit));
  }`

const rainLighting=`
  uniform vec4 rainLight[1],rainPatch[1];
  vec3 waterLight(vec2 point){
    vec2 uv=clamp((point-vehicles[0].xy)/56.+.5,0.,1.);
    vec2 row=mix(rainPatch[0].xz,rainPatch[0].yw,uv.x);
    return rainLight[0].rgb*mix(row.x,row.y,uv.y);
  }`

const sprayVertex=`
  ${vehicleMask}
  ${frustumMask}
  ${portalMask}
  uniform vec3 sunlight,ambientSpray;
  #ifdef WET_SPRAY
    ${rainLighting}
  #endif
  uniform vec3 cameraSpeed,angularVelocity;
  attribute vec4 origin;
  attribute vec4 speed;
  attribute vec4 timing;
  attribute vec4 tint;
  attribute float radiant;
  attribute vec3 surface;
  uniform float clock;
  uniform mat4 worldToChassis;
  #ifdef RAIN_GLASS
    varying vec4 mistChassis;
  #endif
  uniform bool mountedView;
  varying vec4 tyreClearance;
  varying vec4 shade;
  varying vec2 local;
  varying float solid;
  varying vec2 eddy;
  varying float floorFade;
  varying float burst;
  #ifdef WET_SPRAY
    float rainFraction(vec2 start,vec2 finish){
      if(dot(entrance.zw,entrance.zw)<.5)return 1.;
      vec2 initial=vec2(dot(start-entrance.xy,entrance.zw),dot(exitPlane.xy-start,exitPlane.zw));
      vec2 delta=vec2(dot(finish-start,entrance.zw),dot(start-finish,exitPlane.zw));
      float first=0.,last=1.;
      for(int plane=0;plane<2;plane++){
        if(abs(delta[plane])<.0001){
          if(initial[plane]<0.)return 1.;
        }else if(delta[plane]>0.)first=max(first,-initial[plane]/delta[plane]);
        else last=min(last,-initial[plane]/delta[plane]);
      }
      return 1.-max(0.,last-first);
    }
  #endif
  void main(){
    float age=max(0.0,clock-timing.x);
    float life=age/timing.y;
    burst=0.;
    if(life>=1.){
      if(surface.z>=0.||age>=timing.y-surface.z){gl_Position=vec4(2.,2.,2.,1.);return;}
      burst=max(.001,(age-timing.y)/-surface.z);
      age=timing.y;life=burst;
    }
    float size=abs(timing.z);
    solid=step(size,0.05);
    float travel=mix(age*(1.0-0.41*life),age,solid);
    vec3 center=origin.xyz+speed.xyz*travel;
    float wind=.16+.84*smoothstep(-4.,4.,portalDistance(center.xz));
    center.xz+=vec2(${rainfallWind.east},${rainfallWind.south})*age*life*(1.-solid)*.67*wind;
    center.y-=4.905*age*age*solid;
    vec3 velocity=speed.xyz-vec3(0.,9.81*age,0.);
    if(burst>0.){
      float elapsed=-burst*surface.z;
      vec2 drift=velocity.xz*.08;
      center.xz+=drift*elapsed;
      center.y+=elapsed*(dot(drift,surface.xy)-4.905*surface.z*(1.-burst));
    }
    if(speed.w<0.&&age>-speed.w){
      float contact=-speed.w,elapsed=age-contact;
      vec3 bounce=origin.xyz+speed.xyz*contact;
      bounce.y-=4.905*contact*contact;
      float rebound=4.905*(timing.y-contact);
      velocity=vec3(surface.x,rebound+timing.w,surface.y);
      center=bounce+velocity*elapsed;
      center.y-=4.905*elapsed*elapsed;
      velocity.y-=9.81*elapsed;
    }
    vec4 eye=modelViewMatrix*vec4(center,1.0);
    float radius=size*mix(0.26+1.37*sqrt(life),1.0,solid);
    if(burst>0.)radius*=1.+2.75*sqrt(burst);
    float reach=mix(radius*2.43,radius*1.42+.09,solid);
    vec2 fade=vec2(1.5,4.6);
    bool ownTyre=mountedView&&origin.w<-.5;
    if(ownTyre)fade+=vec2(radius,reach);
    #ifdef RIVAL_SPRAY
      bool rivalMist=origin.w>.5;
      if(rivalMist&&mountedView){
        vec2 back=vec2(-vehicles[0].w,vehicles[0].z);
        float behind=dot(cameraPosition.xz-vehicles[0].xy,back);
        float bonnet=clamp((carSize.y+behind)/2.7,0.,1.);
        fade=mix(vec2(.52,2.1),fade,bonnet);
      }
    #endif
    if(eye.z>=-fade.x||eye.z<=-90.||outsideView(eye.xyz,reach)){
      gl_Position=vec4(2.,2.,2.,1.);return;
    }
    // A nearly transparent quad can still cover half of a chase camera.
    // Cull before trigonometry, lamp iteration and glass clipping. Keep the
    // particle alive in the simulation for wake sampling and other cameras.
    float alpha=mix(smoothstep(0.,.11,life)*(1.-life)*(1.-life),1.-smoothstep(.66,1.,life),solid);
    float visible=smoothstep(fade.x,fade.y,-eye.z)*(1.-smoothstep(58.,90.,-eye.z));
    if(solid<.5&&alpha*tint.a*visible<.0007){gl_Position=vec4(2.,2.,2.,1.);return;}
    vec2 offset=position.xy*radius;
    float streak=speed.w<0. ? radiant : speed.w;
    bool trailing=solid>.5&&burst<=0.&&streak>0.;
    eddy=vec2(0.);
    if(trailing){
      // The solid mask reaches zero at .78 / (1.68, 1.02). Leave a
      // small guard band around that ellipse and skip the transparent rim.
      local=position.xy*vec2(.47,.77);
    }else{
      float rotation=timing.w+age*mix(0.34,13.0,solid);
      float sine=sin(rotation),cosine=cos(rotation);
      eddy=vec2(sine,cosine)*(1.7+life*3.8);
      local=mat2(cosine,-sine,sine,cosine)*position.xy;
    }
    float dilution=1.;
    float spread=radius;
    if(solid<.5){
      velocity=speed.xyz*(1.-.82*life);
      velocity.xz+=vec2(${rainfallWind.east},${rainfallWind.south})*life*1.34*wind;
      vec3 motion=mat3(modelViewMatrix)*velocity;
      vec2 projected=motion.xy+eye.xy*motion.z/max(-eye.z,.01);
      float rate=length(projected);
      vec2 axis=projected/max(.001,rate);
      float stretch=min(.71,rate*.13)*(1.-life);
      offset+=axis*dot(axis,offset)*stretch;
      dilution=1./sqrt(1.+stretch);
      spread*=1.+stretch;
    }else if(burst>0.){
      dilution=.82*(1.-burst);
    }else if(trailing){
      velocity=mat3(modelViewMatrix)*(velocity-cameraSpeed-cross(angularVelocity,center-cameraPosition));
      vec2 projected=velocity.xy+eye.xy*velocity.z/max(-eye.z,0.01);
      float lengthXY=length(projected);
      vec2 axis=lengthXY>0.001?projected/lengthXY:vec2(0.,1.);
      float exposure=min(.09,lengthXY*streak);
      offset=vec2(axis.y,-axis.x)*(local.x*radius)+axis*local.y*(radius+exposure);
      dilution=inversesqrt(1.+exposure/max(.02,radius));
    }
    floorFade=1.;
    vec3 worldOffset=vec3(offset,0.)*mat3(viewMatrix);
    tyreClearance=vec4(1.);
    if(ownTyre){
      vec3 chassis=(worldToChassis*vec4(center+worldOffset,1.)).xyz;
      tyreClearance=vec4(chassis.x-carSize.x,-chassis.x-carSize.x,-chassis.z-carSize.y,chassis.y-carSize.z)/max(.09,radius);
      float coverage=spread*abs(projectionMatrix[1][1])/-eye.z;
      dilution*=inversesqrt(1.+coverage*coverage);
    }
    if(surface.z>0.){
      vec3 shift=center-origin.xyz+worldOffset;
      floorFade=(surface.z+shift.y-dot(surface.xy,shift.xz))/max(.036,radius*.26);
    }
    eye.xy+=offset;
    vec3 pigment=tint.rgb;
    if(visible>0.){
      #ifdef WET_SPRAY
        bool droplet=solid>.5&&speed.w>0.&&radiant==0.;
        vec2 glow=vec2(0.);
        float vehicleRange=dot(center.xz-vehicles[0].xy,center.xz-vehicles[0].xy);
        bool clipPlayer=false;
        #ifdef RAIN_GLASS
          mistChassis=vec4(0.);
          bool clipWater=droplet;
          #ifdef RIVAL_SPRAY
          clipWater=clipWater||rivalMist;
          if(rivalMist&&mountedView){
            float coverage=spread*abs(projectionMatrix[1][1])/-eye.z;
            // Once the eye passes into a wake, one billboard can blanket
            // the entire glass. Hand its near-field contribution to the
            // sampled windshield wash without hiding the more distant mist.
            if(coverage>=2.){gl_Position=vec4(2.,2.,2.,1.);return;}
            dilution*=1.-smoothstep(.55,2.,coverage);
          }
          #endif
          if(droplet)spread=reach;
          float range=length(carSize)+spread+.2;
          if(clipWater&&openFront.x<=0.&&vehicleRange<range*range){
            vec3 originLocal=(worldToChassis*vec4(center,1.)).xyz;
            vec3 normal=mat3(worldToChassis)*(vec3(0.,0.,1.)*mat3(viewMatrix));
            vec3 bounds=carSize.xzy+spread*sqrt(max(vec3(0.),1.-normal*normal))+.1;
            clipPlayer=all(lessThan(abs(originLocal),bounds));
            if(clipPlayer)mistChassis=vec4(originLocal+mat3(worldToChassis)*worldOffset,1.);
          }
        #endif
        if(vehicleRange<48.*48.){
          float exposure=vehicleExposure(center,solid<.5||droplet,droplet,glow,clipPlayer);
          visible*=mix(exposure,1.,smoothstep(44.*44.,48.*48.,vehicleRange));
          glow*=1.-smoothstep(40.*40.,48.*48.,vehicleRange);
          if(droplet)glow*=.69+.31*cos(timing.w+age*24.);
        }
      #else
        if(solid<.5&&dot(center.xz-vehicles[0].xy,center.xz-vehicles[0].xy)<40.*40.)visible*=vehicleExposure(center);
      #endif
      if(visible<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
      if(radiant==0.){
        float daylight=rainExposure(center.xz);
        float facing=dot(normalize(center-cameraPosition),sunlight);
        float scatter=pow(max(0.,facing),5.);
        vec3 sunlit=vec3(.87,.89,.91)+vec3(.57,.52,.44)*scatter;
        #ifdef WET_SPRAY
          sunlit*=waterLight(center.xz);
          visible/=1.+rainLight[0].w*max(0.,-eye.z-3.);
        #endif
        pigment*=mix(ambientSpray,sunlit,daylight);
        #ifdef WET_SPRAY
          pigment+=vec3(.87,.027,.008)*glow.x+vec3(.63,.76,.83)*glow.y;
        #endif
      }else{
        float thermalAge=life;
        #ifdef WET_SPRAY
          float exposed;
          if(speed.w<0.&&age>-speed.w){
            vec2 impact=origin.xz-speed.xz*speed.w;
            exposed=-speed.w*rainFraction(origin.xz,impact)+(age+speed.w)*rainFraction(impact,center.xz);
          }else exposed=age*rainFraction(origin.xz,center.xz);
          thermalAge+=.44*exposed/timing.y;
        #endif
        float cooling=clamp(thermalAge*mix(1.29,.84,smoothstep(.012,.04,size)),0.,1.);
        pigment*=mix(vec3(1.35,1.14,.94),vec3(.74,.27,.08),cooling*cooling);
        visible*=1.-smoothstep(.79,1.,cooling);
      }
    }
    float opacity=tint.a*visible*alpha*dilution;
    #ifdef WET_SPRAY
      if(solid<.5)opacity/=1.+.5*opacity;
    #endif
    shade=vec4(pigment,opacity);
    gl_Position=projectionMatrix*eye;
  }`

const glassMask=`
    ${shellMask}
    uniform vec4 windscreen[5];
    uniform float screenCamber[5];
    float glassHeight(int row,float acrossSq){
      return windscreen[row].x+screenCamber[row]*acrossSq;
    }
    float glassClearance(vec3 chassis){
      float clearance=bodyShell(0,chassis);
      if(clearance<=0.||windscreen[4].x<=0.||chassis.z>.1||abs(chassis.x)>carSize.x+.1)return clearance;
      float acrossSq=chassis.x*chassis.x;
      int strip=chassis.y<glassHeight(2,acrossSq)?0:2;
      if(chassis.y>=glassHeight(strip+1,acrossSq))strip++;
      vec4 lower=windscreen[strip],upper=windscreen[strip+1];
      float bottom=glassHeight(strip,acrossSq);
      float rise=max(.001,glassHeight(strip+1,acrossSq)-bottom);
      vec4 section=mix(lower,upper,clamp((chassis.y-bottom)/rise,0.,1.));
      float across=chassis.x/section.z;
      float depth=section.y+section.w*across*across-chassis.z;
      float edge=max(abs(chassis.x)-section.z,chassis.z);
      float height=max(glassHeight(0,acrossSq)-chassis.y,chassis.y-glassHeight(4,acrossSq));
      return min(clearance,max(depth,max(edge,height)));
    }`

const sprayFragment=`
  #ifdef RAIN_GLASS
    ${glassMask}
    varying vec4 mistChassis;
  #endif
  varying vec4 shade;
  varying vec2 local;
  varying float solid;
  varying vec2 eddy;
  varying float floorFade;
  varying float burst;
  varying vec4 tyreClearance;
  void main(){
    float distanceSq=dot(local,local);
    if(floorFade<=0.||shade.a<=0.||distanceSq>=1.)discard;
    vec2 sides=max(tyreClearance.xy,tyreClearance.zw);
    float visibility=smoothstep(0.,1.,floorFade)*smoothstep(0.,1.,max(sides.x,sides.y));
    if(visibility<=0.)discard;
    // Grain lies in [-1, 1]. Even its widest possible eddy cannot exceed
    // this profile. Reject faint edges before the glass and turbulence work.
    float radial=0.,edge=1.;
    if(solid<.5||burst>0.){
      radial=sqrt(distanceSq);
      edge=1.-smoothstep(.84,1.,radial);
      if(solid<.5&&shade.a*visibility*edge*(1.-smoothstep(0.,.96,radial*.87))<.0007)discard;
    }
    #ifdef RAIN_GLASS
      if(mistChassis.w>.5){
        visibility*=smoothstep(0.,mix(.085,.014,solid),glassClearance(mistChassis.xyz));
        if(visibility<=0.)discard;
      }
    #endif
    float mask;
    if(burst>0.){
      vec2 first=abs(local)-vec2(.48,.31);
      vec2 second=local-vec2(.08,.61);
      mask=1.-smoothstep(.08,.31,min(length(first),length(second)));
    }else if(solid>.5){
      mask=1.-smoothstep(.42,.78,length(local*vec2(1.68,1.02)));
    }else{
      float grain=sin(7.*local.x+cos(8.*local.y+eddy.x)+eddy.y)*cos(5.*local.y+sin(6.*local.x+eddy.y)+eddy.x);
      float radius=radial*(1.+grain*.13);
      mask=(1.-smoothstep(0.,.96,radius))*(.83+.17*grain);
    }
    if(mask<=0.)discard;
    gl_FragColor=vec4(shade.rgb,shade.a*mask*visibility*edge);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`

function screenSamples(wipers){
  if(!wipers?.sample)return null
  const points=[],{sample}=wipers,side=new T.Vector3(),up=new T.Vector3()
  let left=0,right=0,low=Infinity,high=-Infinity,near=Infinity,far=-Infinity
  for(const level of [.48,.16,.84])for(const across of [-.68,.68]){
    const center=sample(new T.Vector3(),across,level)
    sample(side,across+.01,level).sub(center)
    sample(up,across,level+.01).sub(center)
    const normal=new T.Vector3().crossVectors(up,side).normalize()
    if(normal.z>0)normal.negate()
    if(!(normal.z<-.05&&Number.isFinite(center.lengthSq())))return null
    points.push({center,normal})
    left=Math.min(left,center.x);right=Math.max(right,center.x)
    low=Math.min(low,center.y);high=Math.max(high,center.y)
    near=Math.min(near,-center.z);far=Math.max(far,-center.z)
  }
  const profile=[],camber=new Float32Array(5)
  for(const level of [0,.25,.5,.75,1]){
    const middle=sample(up,0,level),edge=sample(side,1,level)
    if(!(middle.y>(profile.at(-1)?.x??0)+.001&&edge.x>.1&&Number.isFinite(edge.z-middle.z+edge.y-middle.y))){profile.length=0;break}
    camber[profile.length]=(edge.y-middle.y)/(edge.x*edge.x)
    profile.push(new T.Vector4(middle.y,middle.z,edge.x,edge.z-middle.z))
  }
  return {points,left,right,low,high,near,far,profile,camber}
}

function rainGlass(rig,uniforms){
  if(!rig?.root||!rig.body)return null
  let screen=null,screenSource,screenSampler
  uniforms.windscreen={value:Array.from({length:5},()=>new T.Vector4(0,0,0,0))}
  uniforms.screenCamber={value:new Float32Array(5)}
  function update(){
    if(uniforms.openFront.value.x>0.)return
    const wipers=rig.body.userData.wipers
    if(screenSource===wipers&&screenSampler===wipers?.sample)return
    screenSource=wipers;screenSampler=wipers?.sample
    screen=screenSamples(wipers)
    const profile=uniforms.windscreen.value
    if(screen?.profile.length){
      for(let slot=0;slot<profile.length;slot++)profile[slot].copy(screen.profile[slot])
      uniforms.screenCamber.value.set(screen.camber)
    }else{
      for(const level of profile)level.set(0,0,0,0)
      uniforms.screenCamber.value.fill(0)
    }
  }
  return {update,get screen(){return uniforms.openFront.value.x>0?null:screen}}
}

function particles(layer,capacity,settings,weather,glass,motion,path,tyres){
  const wet=settings.wet
  const owners=new Uint16Array(capacity)
  const volume=wet&&settings.race?new Float32Array(capacity):null
  const priority=settings.race?new Uint8Array(capacity):null
  const geometry=layer.own(new T.InstancedBufferGeometry())
  geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3))
  geometry.setIndex([0,1,2,2,1,3]);geometry.instanceCount=0
  const empty={instanceCount:0,attributes:geometry.attributes}
  const attribute=(name,size)=>dynamic(geometry,name,size,capacity)
  const origin=attribute('origin',4),speed=attribute('speed',4),timing=attribute('timing',4),tint=attribute('tint',4)
  const radiant=attribute('radiant',1),surface=attribute('surface',3)
  const attributes=[origin,speed,timing,tint,radiant,surface]
  // The native particle pass reads these exact streaming buffers. Keep the
  // three-float surface packed so hit tests and WebGL see the original data.
  for(const buffer of attributes)buffer.trackParticleStream=true
  const retained=new Uint16Array(capacity)
  let scratch
  const clock={value:0}
  const uniforms={...weather,clock},defines=wet?{WET_SPRAY:1}:{}
  let sprayCover=null
  if(volume){
    uniforms.entrance={value:new T.Vector4(0,0,0,0)}
    uniforms.exitPlane={value:new T.Vector4(0,0,0,0)}
  }
  function coverSpray(progress){
    const span=coveredSection(path.track,progress)??coveredSection(path.track,progress+46)??coveredSection(path.track,progress-46)
    if(span===sprayCover)return
    sprayCover=span
    if(span)deckPlanes(path,span,uniforms.entrance.value,uniforms.exitPlane.value)
    else{
      uniforms.entrance.value.set(0,0,0,0)
      uniforms.exitPlane.value.set(0,0,0,0)
    }
  }
  if(glass){
    defines.RAIN_GLASS=1
    if(volume)defines.RIVAL_SPRAY=1
  }
  const material=layer.own(new T.ShaderMaterial({vertexShader:sprayVertex,fragmentShader:sprayFragment,uniforms,defines,transparent:true,depthWrite:false}))
  material.rainEffect='spray'
  const mesh=new T.Mesh(geometry,material)
  motion.bind(mesh)
  mesh.visible=false;mesh.frustumCulled=false;mesh.renderOrder=2;layer.add(mesh)
  let cursor=0,written=0,end=0,mistEnd=0,reclaimAt=0,nextExpiry=Infinity,expired=0
  const order=priority?new Uint16Array(capacity):null
  const scores=priority?new Float32Array(capacity):null
  let ranked=false,focusX=0,focusZ=0,firstChange=capacity,lastChange=-1,pressure=0
  const look=new T.Vector3()
  let cameraX=0,cameraZ=0,forwardX=0,forwardZ=0,washReach=0
  const ordinaryWeight=2
  const washWeight=3
  function proximity(east,south,weight){
    const deltaX=east-focusX,deltaZ=south-focusZ
    const distanceSq=deltaX*deltaX+deltaZ*deltaZ
    if(weight===washWeight&&distanceSq<225){
      const ahead=deltaX*forwardX+deltaZ*forwardZ
      const lateral=Math.abs(deltaX*forwardZ-deltaZ*forwardX)
      const crossing=T.MathUtils.smoothstep(ahead,-washReach-2,-washReach)*(1-T.MathUtils.smoothstep(ahead,4,7))
      weight+=5*crossing*(1-T.MathUtils.smoothstep(lateral,1.2,3.6))
    }
    const eyeX=cameraX-east,eyeZ=cameraZ-south
    const behind=eyeX*look.x+eyeZ*look.z
    const nearest=volume?Math.min(distanceSq,eyeX*eyeX+eyeZ*eyeZ):distanceSq
    const obscured=T.MathUtils.smoothstep(behind,2,16)*T.MathUtils.smoothstep(nearest,36,324)
    return weight*(1-.65*obscured)/(1+nearest/(23*23))
  }
  function valueAt(east,south,birth,duration,death,weight,velocityX,velocityZ,radius,streak,bounceX,bounceZ){
    if(death<=clock.value)return 0
    const age=Math.max(0,clock.value-birth),air=Math.min(duration,age)
    if(streak<0&&air>-streak){
      east+=bounceX*(air+streak)-velocityX*streak
      south+=bounceZ*(air+streak)-velocityZ*streak
    }else if(Math.abs(radius)<=.05){
      const travel=air+(age-air)*.08
      east+=velocityX*travel;south+=velocityZ*travel
    }else{
      const drift=air*air/duration,travel=air-.41*drift
      east+=velocityX*travel;south+=velocityZ*travel
      const entrance=uniforms.entrance?.value,exit=uniforms.exitPlane?.value
      let wind=drift*.67
      if(entrance&&exit&&entrance.z*entrance.z+entrance.w*entrance.w>=.5){
        const before=(entrance.x-east)*entrance.z+(entrance.y-south)*entrance.w
        const after=(east-exit.x)*exit.z+(south-exit.y)*exit.w
        wind*=.16+.84*T.MathUtils.smoothstep(Math.max(before,after),-4,4)
      }
      east+=rainfallWind.east*wind;south+=rainfallWind.south*wind
    }
    return proximity(east,south,weight)*(death-clock.value)/(death-birth)
  }
  function acceptsDrop(position,birth,east,south){
    const age=Math.max(0,clock.value-birth)
    return !ranked||proximity(position.x+age*east,position.z+age*south,ordinaryWeight)>scores[order[0]]
  }
  function sink(slot){
    const index=order[slot]
    for(let child=slot*2+1;child<capacity;child=slot*2+1){
      if(child+1<capacity&&scores[order[child+1]]<scores[order[child]])child++
      if(scores[index]<=scores[order[child]])break
      order[slot]=order[child];slot=child
    }
    order[slot]=index
  }
  function replace(east,south,birth,duration,death,weight,velocityX,velocityZ,radius,streak,road){
    if(!ranked){
      expired=0
      for(let index=0;index<capacity;index++){
        const start=timing.getX(index),life=timing.getY(index),finish=start+life-Math.min(0,surface.getZ(index))
        if(finish<=clock.value)expired++
        scores[index]=valueAt(origin.getX(index),origin.getZ(index),start,life,finish,priority[index],
          speed.getX(index),speed.getZ(index),timing.getZ(index),speed.getW(index),surface.getX(index),surface.getY(index))
        order[index]=index
      }
      for(let slot=(capacity>>1)-1;slot>=0;slot--)sink(slot)
      ranked=true
    }
    const index=order[0],score=valueAt(east,south,birth,duration,death,weight,velocityX,velocityZ,radius,streak,road?.x,road?.z)
    if(score<=scores[index])return -1
    if(expired&&scores[index]===0)expired--
    scores[index]=score;sink(0)
    firstChange=Math.min(firstChange,index);lastChange=Math.max(lastChange,index)
    return index
  }
  function compact(array,size,live,wrapped,start){
    let source=array
    if(wrapped){
      scratch??=new Float32Array(capacity*4)
      scratch.set(array);source=scratch
    }
    for(let slot=start;slot<live;slot++){
      const index=retained[slot]
      if(index===slot)continue
      for(let field=0;field<size;field++)array[slot*size+field]=source[index*size+field]
    }
  }
  function reclaim(time,removed=0){
    const count=geometry.instanceCount
    const first=count===capacity?cursor:0
    const crowded=priority&&count>=capacity*.82
    reclaimAt=time+(crowded?.12:wet?.24:.48)
    let live=0
    nextExpiry=Infinity;end=0;mistEnd=0
    for(let slot=0;slot<count;slot++){
      const index=(first+slot)%capacity
      if(owners[index]&removed)continue
      const death=timing.getX(index)+timing.getY(index)-Math.min(0,surface.getZ(index))
      if(death<=time)continue
      retained[live++]=index
      nextExpiry=Math.min(nextExpiry,death);end=Math.max(end,death)
      if(volume&&origin.getW(index)>.5)mistEnd=Math.max(mistEnd,death)
    }
    if(!live)return reset()
    expired=0
    if(live===count)return
    if(!removed&&live>count*(crowded?.84:.6)){
      expired=count-live
      nextExpiry=time
      return
    }
    let start=0
    if(!first)while(start<live&&retained[start]===start)start++
    for(const buffer of attributes)compact(buffer.array,buffer.itemSize,live,first,start)
    if(volume)compact(volume,1,live,first,start)
    if(priority)compact(priority,1,live,first,start)
    compact(owners,1,live,first,start)
    written=live-Math.min(start,Math.max(0,count-written))
    cursor=live;geometry.instanceCount=live
  }
  function emit(position,time,east,rise,south,duration,radius,color,opacity,streak=0,slope=0,water=0,glowStreak=0,road,height=.067,rivalMist=false,transient=false){
    time=Math.fround(time);duration=Math.fround(duration)
    const death=time+duration+Math.max(0,-Math.fround(height))
    if(death<=clock.value)return
    const weight=!tyres.owner?(transient?9:4):transient?6:rivalMist&&water>0?washWeight:ordinaryWeight
    let index=cursor
    if(priority&&geometry.instanceCount===capacity){
      index=replace(position.x,position.z,time,duration,death,weight,east,south,radius,streak,road)
      if(index<0)return
    }else{
      geometry.instanceCount=Math.min(capacity,geometry.instanceCount+1)
      cursor=(cursor+1)%capacity;written++
    }
    nextExpiry=Math.min(nextExpiry,death)
    owners[index]=tyres.owner||tyres.debris
    origin.setXYZW(index,position.x,position.y+0.058,position.z,tyres.owner===1?-1:Number(rivalMist))
    speed.setXYZW(index,east,rise,south,streak)
    timing.setXYZW(index,time,duration,radius,streak<0?slope:Math.random()*6.28)
    tint.setXYZW(index,color.r,color.g,color.b,opacity)
    radiant.setX(index,Number(glowStreak))
    if(streak<0)surface.setXYZ(index,road.x,road.z,0)
    else if(height<0)surface.setXYZ(index,road.x,road.y,height)
    else if(road)surface.setXYZ(index,road.grade*road.rz-road.bank*road.rx,-road.grade*road.rx-road.bank*road.rz,height)
    else surface.setXYZ(index,0,0,0)
    if(priority)priority[index]=weight
    if(volume){
      if(rivalMist)mistEnd=Math.max(mistEnd,time+duration)
      volume[index]=water
    }
    end=Math.max(end,death)
  }
  function expire(time,focus,view){
    const elapsed=Math.max(0,time-clock.value)
    clock.value=time=Math.fround(time)
    ranked=false;focusX=focus.x;focusZ=focus.z
    cameraX=view.position.x;cameraZ=view.position.z
    if(view.quaternion)look.set(0,0,-1).applyQuaternion(view.quaternion)
    else look.set(0,0,0)
    if(volume){
      forwardX=Math.sin(focus.yaw);forwardZ=-Math.cos(focus.yaw)
      washReach=Math.min(12,Math.max(0,focus.speed)*elapsed)
      coverSpray(focus.progress)
    }
    if(geometry.instanceCount&&time>=end)reset()
    else if(time>=reclaimAt&&time>=nextExpiry&&(wet||geometry.instanceCount>=capacity*.5))reclaim(time)
    if(volume){
      const target=T.MathUtils.smoothstep((geometry.instanceCount-expired)/capacity,.72,1)
      pressure=target>=pressure?target:target+(pressure-target)*Math.exp(-elapsed/.24)
    }
  }
  function update(time,sim){
    clock.value=time=Math.fround(time)
    if(lastChange>=firstChange){
      firstChange=Math.min(firstChange,capacity-written)
      if(written)lastChange=capacity-1
      for(const buffer of attributes)upload(buffer,lastChange+1,lastChange+1-firstChange,capacity)
      firstChange=capacity;lastChange=-1;written=0;mesh.visible=true
    }else if(written){
      mesh.visible=true
      for(const buffer of attributes)upload(buffer,cursor,written,capacity)
      written=0
    }
    if(volume&&mesh.visible)coverSpray(sim.progress)
    if(volume)sampleSpray(sim,sim.rivals.length&&time<mistEnd?geometry:empty,volume,time,uniforms.entrance.value,uniforms.exitPlane.value,glass?.screen)
  }
  function shiftTime(seconds){clock.value-=seconds;end-=seconds;mistEnd-=seconds;reclaimAt-=seconds;nextExpiry-=seconds;shiftBirths(timing,geometry.instanceCount,seconds)}
  function reset(){
    mesh.visible=false;geometry.instanceCount=0;cursor=0;written=0;end=0;mistEnd=0;reclaimAt=0;nextExpiry=Infinity
    ranked=false;firstChange=capacity;lastChange=-1;pressure=0;expired=0
    for(const buffer of attributes)buffer.clearUpdateRanges()
  }
  return {emit,expire,update,reset,shiftTime,acceptsDrop,remove(mask){if(geometry.instanceCount)reclaim(clock.value,mask)},
    get active(){return mesh.visible},get pressure(){return pressure}}
}

const exposureShader=`
  uniform vec4 rainSun[1];
  ${portalMask}
  ${vehicleMask}
  ${rainLighting}
  uniform vec2 deckLimits;
  float deckDistance(vec2 point){
    float portal=portalDistance(point);
    if(deckLimits.x<=0.)return portal;
    float edge=abs(dot(point-entrance.xy,vec2(-entrance.w,entrance.z)))-deckLimits.x;
    return max(portal,edge);
  }
  uniform vec3 edges[34];
  uniform vec4 roadBounds[4];
  bool onRoad(vec2 point,vec3 first,vec3 second,vec3 third,out vec3 plane){
    vec2 along=second.xz-first.xz,across=third.xz-first.xz,offset=point-first.xz;
    float area=along.x*across.y-along.y*across.x;
    if(abs(area)<.0001)return false;
    vec2 weights=vec2(offset.x*across.y-offset.y*across.x,along.x*offset.y-along.y*offset.x)/area;
    if(min(weights.x,weights.y)<0.||weights.x+weights.y>1.)return false;
    vec2 rise=vec2(second.y,third.y)-first.y;
    plane=vec3((across.yx*rise.x-along.yx*rise.y)*vec2(1.,-1.)/area,first.y+dot(weights,rise));
    return true;
  }
  bool surfaceAt(vec2 point,out vec3 plane){
    for(int group=0;group<4;group++){
      vec4 bounds=roadBounds[group];
      if(any(lessThan(point,bounds.xy))||any(greaterThan(point,bounds.zw)))continue;
      for(int slot=0;slot<8;slot+=2){
        int edge=group*8+slot;
        if(onRoad(point,edges[edge],edges[edge+1],edges[edge+2],plane)||onRoad(point,edges[edge+1],edges[edge+3],edges[edge+2],plane))return true;
      }
    }
    return false;
  }`

const splashVertex=`
  ${exposureShader}
  uniform float clock;
  uniform float splashScale;
  uniform vec3 velocity,angularVelocity;
  uniform vec2 roadLimits;
  varying float opacity;
  varying vec3 splashColor;
  varying vec2 streakAxis;
  float hash(vec2 pos){
    vec3 key=fract(pos.xyx*vec3(.1031,.1030,.0973));
    key+=dot(key,key.yzx+33.33);
    return fract((key.x+key.y)*key.z);
  }
  void main(){
    gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;
    // Each 144-point prefix adds one world-locked cell in every 4x4 tile.
    // Cropping the draw range must not remove one side of the road.
    int tier=gl_VertexID/144;
    vec2 block=vec2(gl_VertexID%12,(gl_VertexID/12)%12)*4.;
    vec2 phase=vec2((tier%2)*2+(tier/4)%2,((tier/2)%2)*2+tier/8);
    vec2 base=floor(cameraPosition.xz*2.7)-24.;
    vec2 cell=base+block+mod(phase-base,4.);
    vec2 offset=(cell+.5)/2.7-cameraPosition.xz;
    if(dot(offset,offset)>8.56*8.56)return;
    vec2 heightDepth=(cameraPosition.y-roadLimits)*viewMatrix[1].z;
    float depth=-dot(offset,vec2(viewMatrix[0].z,viewMatrix[2].z))+max(heightDepth.x,heightDepth.y);
    if(depth<.39)return;
    float cycle=clock+hash(cell);
    float age=fract(cycle);
    if(age>.28)return;
    vec2 seed=cell+mod(floor(cycle),256.)*vec2(1.31,3.73);
    float strength=hash(seed-6.);
    float launch=.44+.30*strength;
    float seconds=age/1.85,life=seconds*4.905/launch;
    if(life>=1.)return;
    vec2 center=.30+.40*vec2(hash(seed+9.),hash(seed.yx-13.));
    vec2 point=(cell+center)/2.7;
    float visibility=1.-smoothstep(4.,8.5,distance(point,cameraPosition.xz));
    if(visibility<=0.)return;
    // Only a bounded height range can contribute a splash. Clip the entire
    // column before the road triangle search, including the arc's lateral drift.
    float halfHeight=(roadLimits.y-roadLimits.x)*.5;
    vec3 midpoint=vec3(point.x,roadLimits.x+halfHeight,point.y)-cameraPosition;
    vec3 eyeCenter=mat3(viewMatrix)*midpoint;
    vec3 extent=abs(viewMatrix[1].xyz)*(halfHeight+.08)+.036;
    vec4 clip=projectionMatrix*vec4(eyeCenter,1.);
    vec2 allowance=extent.xy*abs(vec2(projectionMatrix[0][0],projectionMatrix[1][1]))
      +extent.z*(1.+abs(projectionMatrix[2].xy));
    if(any(greaterThan(abs(clip.xy),vec2(clip.w)+allowance)))return;
    vec3 plane;
    if(!surfaceAt(point,plane))return;
    float daylight=smoothstep(-.85,.85,deckDistance(point));
    if(deckLimits.x>0.)daylight=max(daylight,smoothstep(0.,.12,plane.z-deckLimits.y));
    visibility*=daylight;
    if(visibility<=0.)return;
    vec3 contact=vec3(point.x,plane.z,point.y);
    float angle=strength*31.;
    vec2 lateral=vec2(cos(angle),sin(angle))*.23;
    vec2 drift=lateral*seconds;
    point+=drift;
    float height=plane.z+dot(drift,plane.xy)+.004+seconds*(launch-4.905*seconds);
    vec4 eye=viewMatrix*vec4(point.x,height,point.y,1.);
    if(eye.z>-.55)return;
    vec4 projected=projectionMatrix*eye;
    if(any(greaterThan(abs(projected.xy),vec2(projected.w))))return;
    vec2 glow;
    visibility*=vehicleExposure(contact,true,true,glow);
    if(visibility<=0.)return;
    glow*=.78+.22*cos(angle+life*4.7);
    splashColor=vec3(.80,.89,1.)*waterLight(point)+vec3(.88,.037,.016)*glow.x+vec3(.62,.76,.87)*glow.y;
    visibility*=rainSun[0].w;
    visibility*=1.+min(1.12,.81*glow.x+glow.y);
    // Project the short ballistic arc in the moving camera's frame. The
    // motion exposure stays constant as the refresh rate changes.
    vec3 relative=vec3(point.x,height,point.y)-cameraPosition;
    vec3 drop=vec3(lateral.x,launch-9.81*seconds+dot(plane.xy,lateral),lateral.y);
    vec3 motion=mat3(viewMatrix)*(drop-velocity-cross(angularVelocity,relative));
    vec2 projectedSpeed=motion.xy+eye.xy*motion.z/-eye.z;
    float rate=length(projectedSpeed);
    float stretch=1.+min(1.35,rate*.035);
    streakAxis=projectedSpeed/max(.001,rate)*sqrt(stretch*stretch-1.);
    gl_PointSize=clamp(8./-eye.z,1.4,4.5)*splashScale*stretch;
    opacity=visibility*(.12+.25*strength)*(1.-smoothstep(.45,1.,life))/stretch;
    gl_Position=projected;
  }`

// Rain moves in front of the road. Its opacity must not rewrite the water
// depth stored in the reflection pass's alpha channel. Mirror, cubemap and
// canvas renders still use the usual source-over equation for all channels.
function preserveWetRoad(material){
  material.blendSrcAlpha=T.ZeroFactor
  material.blendDstAlpha=T.OneFactor
  material.onBeforeRender=renderer=>{
    const masked=renderer?.getRenderTarget?.()?.texture?.userData?.wetRoadMask
    material.blending=masked?T.CustomBlending:T.NormalBlending
  }
}
function rainSplashes(layer,uniforms,native){
  const geometry=layer.own(native?new T.InstancedBufferGeometry():new T.BufferGeometry())
  if(native){
    // WebGPU points cover one pixel. Expand the same ballistic impacts in clip space.
    geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3))
    geometry.setIndex([0,1,2,2,1,3])
    geometry.instanceCount=48*48
    uniforms.splashViewport={value:new T.Vector2(1,1)}
  }else geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(48*48*3),3))
  const material=layer.own(new T.ShaderMaterial({uniforms,defines:{WET_SPRAY:1},transparent:true,depthWrite:false,vertexShader:splashVertex,fragmentShader:`
    varying float opacity;
    varying vec3 splashColor;
    varying vec2 streakAxis;
    void main(){
      vec2 local=(gl_PointCoord-.5)*vec2(2.,-2.);
      float side=dot(local,vec2(-streakAxis.y,streakAxis.x));
      float radiusSq=dot(local,local)+side*side;
      gl_FragColor=vec4(splashColor,opacity*(1.-smoothstep(.15,1.,radiusSq)));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`}))
  preserveWetRoad(material)
  material.rainEffect='splash'
  const mesh=native?new T.Mesh(geometry,material):new T.Points(geometry,material)
  // Road impacts lie behind airborne spray. Keep them ordered regardless
  // of the stale local bounds of these shader-positioned geometries.
  mesh.frustumCulled=false;mesh.renderOrder=1.5;layer.add(mesh)
  return mesh
}

function bodySections(rig,car,sections){
  const radius=car.width*.5,depth=car.length*.49
  for(const section of sections)section.set(0,0,0,0)
  for(const mesh of rig?.body?.children??[]){
    if(!mesh.isMesh||!rig.finish?.includes(mesh.material))continue
    const vertices=mesh.geometry.attributes.position.array
    for(let index=0;index<vertices.length;index+=3){
      const across=Math.abs(vertices[index]),height=vertices[index+1],south=vertices[index+2]
      if(across>radius*1.014||height<.14||height>car.height*1.036||Math.abs(south)>depth*1.05)continue
      const section=sections[Math.round(clamp(8+south*8/depth,0,16))]
      section.w=Math.max(section.w,across)
      if(across>radius*.83)section.y=Math.max(section.y,height)
      if(across>radius*.81)continue
      if(height>section.x+.026)section.z=across
      else if(height>section.x-.026)section.z=Math.max(section.z,across)
      section.x=Math.max(section.x,height)
    }
  }
  for(let index=0;index<sections.length;index++){
    const section=sections[index]
    const fallback=car.height*(1-.58*T.MathUtils.smoothstep(Math.abs(index-8)/8,.33,.86))
    if(section.x<car.height*.27)section.x=fallback
    if(section.w<radius*.55)section.w=radius*.96
    if(section.y<.15)section.y=Math.min(section.x,car.height*.49)
    section.y=Math.min(section.x,section.y)
    section.z=clamp(section.z,section.w*.36,section.w*.78)
  }
}

function atmosphere(scene,path,rig,opponents,native){
  // WebGPU's vehicle mask covers the full grid. WebGL has a fixed six-car
  // vertex uniform budget, so prioritise the closest spray occluders there.
  const slots=native?driverCount:6
  const vectors=(count=slots)=>({value:Array.from({length:count},()=>new T.Vector4(0,0,0,0))})
  const vehicles=vectors(),roadPlane=vectors()
  const suspension={value:Array.from({length:slots},()=>new T.Vector4(1,0,1,0))}
  const wheelState={value:Array.from({length:slots*4},()=>new T.Vector3())}
  const rotorLight=vectors(slots*4),rotorGain=vectors()
  const discCache=new WeakMap()
  function brakeDiscs(model){
    if(!model?.root)return null
    if(discCache.has(model))return discCache.get(model)
    const discs=[]
    for(const pivot of model.root.children){
      const fit=pivot.userData.brakeFit
      if(!fit?.spokes||fit.drum)continue
      const corner=(pivot.position.z<0?0:2)+(pivot.position.x<0?0:1)
      pivot.traverse(node=>{
        if(node.material?.name==='wheel-brake')discs[corner]={position:pivot.position,emission:node.material.emissive,radius:fit.rotor}
      })
    }
    discCache.set(model,discs)
    return discs
  }
  const roofline={value:Array.from({length:17},()=>new T.Vector4())}
  const endCompression=vectors()
  let fittedCar
  const carSize={value:new T.Vector3()},carCount={value:0},brakeGlow={value:Array.from({length:slots},()=>new T.Vector2())}
  const openFront={value:new T.Vector4(0,0,0,0)},openRear={value:new T.Vector4(0,0,0,0)}
  const lampShape=vectors(slots*3)
  const lampHeight={value:Array.from({length:slots},()=>new T.Vector3())},center=new T.Vector3()
  const headlights=vectors(slots*2),beamShape=vectors()
  const beamAxis={value:Array.from({length:slots},()=>new T.Vector4(0,0,1,0))}
  const headTilt=vectors(),tailTilt=vectors()
  const level=new T.Vector4(0,0,0,0)
  const entrance={value:new T.Vector4(0,0,0,0)},exitPlane={value:new T.Vector4(0,0,0,0)}
  const deckLimits={value:new T.Vector2()}
  const sunlight={value:scene.userData.sunOffset?.clone().normalize()??new T.Vector3(0,1,0)}
  const ambientSpray={value:path.track.id==='MC'?new T.Vector3(.38,.34,.28):new T.Vector3(.59,.64,.71)}
  // Single-row columns use the same weather table in the node material and
  // native compute path. The fourth components hold extinction and exposure.
  const rainLight={value:[new T.Vector4(1,1,1,0)]},rainSun={value:[new T.Vector4(0,1,0,1)]}
  const rainPatch={value:[new T.Vector4(1,1,1,1)]}
  function illuminateWater(sim){
    const sky=scene.userData.driveSky,light=rainLight.value[0],sun=rainSun.value[0]
    const fog=clamp(sim.fogDensity??sim.settings.fogDensity??(sim.settings.fog?1:0))
    const rain=clamp(sim.rainfall??sim.settings.rainfall??1)
    light.w=fog*.017+rain*.0025
    if(sky?.diffuse?.length>=3&&sky.horizon?.length>=3){
      const diffuse=.64*(scene.environmentIntensity??1),horizon=.36*(scene.backgroundIntensity??1)
      for(let i=0;i<3;i++){
        const energy=Math.max(0,sky.diffuse[i]*diffuse+sky.horizon[i]*horizon)
        light.setComponent(i,.13+1.45*energy/(.48+energy))
      }
    }else light.set(1,1,1,light.w)
    // The sky already includes the mean cloud cover. Apply only the local
    // contrast, sharing four samples across rain, impacts and spray.
    const patch=rainPatch.value[0]
    for(let i=0;i<4;i++){
      const x=sim.x+(i&1?28:-28),z=sim.z+(i&2?28:-28)
      patch.setComponent(i,sampleCloudLight(scene,x,z,sim.y))
    }
    const mean=(patch.x+patch.y+patch.z+patch.w)*.25
    patch.multiplyScalar(1.8).addScalar(1-1.8*mean)
    if(scene.userData.sunOffset)sunlight.value.copy(scene.userData.sunOffset).normalize()
    sun.set(sunlight.value.x,sunlight.value.y,sunlight.value.z,sun.w)
  }
  let cover=null
  function transformLamps(body,lamps,buffer,offset){
    for(let slot=0;slot<lamps.length;slot++){
      const source=lamps[slot]
      center.copy(source).applyMatrix4(body.matrix)
      buffer.value[offset+slot].set(center.x,center.y+.008,center.z,source.w)
    }
  }
  const beamForward=new T.Vector3(),beamAim=new T.Vector2(),beamDirection=new T.Vector3()
  function setHeadSlope(target,slot,model,yaw,pitch,vehicle,plane,cosine,sine){
    beamDirection.set(yaw,pitch,-1).applyQuaternion(model.root.quaternion)
    const {x,y,z}=beamDirection
    const ahead=Math.max(.001,x*vehicle.w-z*vehicle.z)
    const across=(x*vehicle.z+z*vehicle.w)/ahead
    const height=(y-plane.x*x-plane.y*z)/ahead
    target.setComponent(slot,across*cosine+height*sine)
    target.setComponent(slot+1,-across*sine+height*cosine)
  }
  function lamps(index,model,braking,damage,driver,station,sim){
    const glow=brakeGlow.value[index],offset=index*3,heights=lampHeight.value[index]
    if(!model){
      beamShape.value[index].copy(level)
      beamAxis.value[index].set(0,0,1,0)
      headTilt.value[index].copy(level);tailTilt.value[index].copy(level)
    }
    if(model){
      if(openFront.value.x>0&&!(model.body.userData.stopLens?.color.r>.9)){
        glow.set(0,0);beamShape.value[index].copy(level)
        return
      }
      model.body.updateMatrix()
      const frame=model.body.matrix.elements
      const lateral=Math.max(.001,Math.hypot(frame[0],frame[1])),depth=Math.max(.001,frame[10])
      beamAxis.value[index].set(frame[8]/depth,frame[9]/depth,frame[0]/lateral,frame[1]/lateral)
      const head=headLamps(model.body)
      const output=head.lens?.visible&&head.lens.material.visible?
        clamp(headlightFlux(path.track,sim.settings,driver,station,sim)/116,0,2):0
      const beam=head.lens?.material.userData.headLight
      beamForward.set(0,0,-1).applyQuaternion(model.root.quaternion)
      dippedHeadlightAim(beamAim,path,station,beamForward,driver,model.body.rotation.x)
      const tilt=head.lens?.material.userData.beamTilt??level
      const cosine=frame[0]/lateral,sine=frame[1]/lateral
      const slopes=headTilt.value[index],vehicle=vehicles.value[index],plane=roadPlane.value[index]
      setHeadSlope(slopes,0,model,beamAim.x-.045+tilt.x,beamAim.y+tilt.y,vehicle,plane,cosine,sine)
      setHeadSlope(slopes,2,model,beamAim.x+.045+tilt.z,beamAim.y+tilt.w,vehicle,plane,cosine,sine)
      beamShape.value[index].set(head.heights.x,head.heights.y,output*(beam?.x??1),output*(beam?.y??1))
      transformLamps(model.body,head.lamps,headlights,index*2)
      const {lens,lamps,heights:extent}=tailLamps(model.body)
      tailTilt.value[index].copy(lens?.material.userData.beamTilt??level)
      if(!lens?.visible||!lens.material.visible){glow.set(0,0);return}
      const loss=lens.material.userData.tailLight,power=lens.material.color.r
      glow.set(power*(loss?.x??1),power*(loss?.y??1))
      heights.copy(extent)
      transformLamps(model.body,lamps,lampShape,offset)
    }else if(braking&&!openFront.value.x){
      glow.set(lampPower(damage,-1),lampPower(damage,1))
      const {x:width,y:length,z:height}=carSize.value
      heights.set(.04,0,.04)
      lampShape.value[offset].set(-width*.72,height*.43,length,.13)
      lampShape.value[offset+1].set(0,0,0,0)
      lampShape.value[offset+2].set(width*.72,height*.43,length,.13)
    }else glow.set(0,0)
  }
  const worldToChassis={value:new T.Matrix4()}
  const fallbackTranslation=rig?.root?null:new T.Matrix4()
  const nearest=new Uint8Array(slots),distances=new Float64Array(slots)
  function selectRivals(sim){
    let count=0
    for(let i=0;i<sim.rivals.length;i++){
      const {road,side}=sim.rivals[i]
      const distance=(road.x+side*road.rx-sim.x)**2+(road.z+side*road.rz-sim.z)**2
      if(distance>36**2)continue
      let rank=count+1
      while(rank>1&&distance<distances[rank-1]){
        if(rank<slots){distances[rank]=distances[rank-1];nearest[rank]=nearest[rank-1]}
        rank--
      }
      if(rank<slots){
        distances[rank]=distance;nearest[rank]=i+1
        if(count<slots-1)count++
      }
    }
    return count
  }
  function update(sim){
    const chassis=rig?.body??rig?.root
    if(sim.settings.wet)illuminateWater(sim)
    if(chassis){
      chassis.updateWorldMatrix(true,false)
      worldToChassis.value.copy(chassis.matrixWorld).invert()
    }else worldToChassis.value.makeRotationY(sim.yaw).multiply(fallbackTranslation.makeTranslation(-sim.x,-sim.y,-sim.z))
    carSize.value.set(sim.car.width*.48,sim.car.length*.49,sim.car.height)
    if(sim.car.type==='F'){
      const front=sim.wheels[1],rear=sim.wheels[3],axle=sim.car.base*.5
      openFront.value.set(axle,front.offset,front.radius,front.tyreWidth*.5)
      openRear.value.set(axle,rear.offset,rear.radius,rear.tyreWidth*.5)
    }else{
      openFront.value.x=0
      if(fittedCar!==sim.car){
        fittedCar=sim.car
        bodySections(rig,sim.car,roofline.value)
      }
    }
    let count=0
    const crowded=sim.rivals.length>=slots
    const limit=crowded?selectRivals(sim):sim.rivals.length
    for(let i=0;i<=limit;i++){
      const slot=crowded?nearest[i]:i
      const body=slot?sim.rivals[slot-1]:sim,road=body.road
      const east=slot?road.x+body.side*road.rx:sim.x,south=slot?road.z+body.side*road.rz:sim.z
      if(!crowded&&(east-sim.x)**2+(south-sim.z)**2>36**2)continue
      const yaw=slot?road.yaw+body.heading:sim.yaw
      vehicles.value[count].set(east,south,Math.cos(yaw),Math.sin(yaw))
      roadPlane.value[count].set(road.grade*road.rz-road.bank*road.rx,-road.grade*road.rx-road.bank*road.rz,slot?road.y-road.bank*body.side:sim.y,(body.heave||0)+.008)
      const pitch=body.pitch||0,roll=body.roll||0
      suspension.value[count].set(Math.cos(pitch),Math.sin(pitch),Math.cos(roll),Math.sin(roll))
      const model=slot?opponents?.[slot-1]:rig
      const rotors=sim.settings.wet?brakeDiscs(model):null
      const heat=rotorGain.value[count]
      heat.set(0,0,0,0)
      if(openFront.value.x>0||rotors?.length)for(const wheel of body.wheels){
        const disc=rotors?.[wheel.corner]
        const glowing=disc?.emission?.r>0
        if(!glowing&&openFront.value.x<=0)continue
        const steer=wheel.steer||0
        wheelState.value[4*count+wheel.corner].set(Math.cos(steer),Math.sin(steer),hubHeight(wheel)+.008)
        if(glowing){
          const hub=disc.position
          rotorLight.value[4*count+wheel.corner].set(hub.x,hub.y+.008,hub.z,disc.radius)
          heat.setComponent(wheel.corner,disc.emission.r*.23)
        }
      }
      const damage=sim.settings.damage===false?null:body.damage
      endCompression.value[count].copy(damage?.total?model?.body?.userData?.endCompression??level:level)
      if(sim.settings.wet)lamps(count,model,slot?body.braking:sim.brake>.08,damage,
        body,slot?(body.distance??body.progress):sim.progress,sim)
      count++
    }
    carCount.value=count
    const span=coveredSection(path.track,sim.progress)
    if(span===cover)return
    cover=span
    deckLimits.value.set(0,0)
    if(span){
      const height=deckPlanes(path,span,entrance.value,exitPlane.value)
      if(Number.isFinite(height))deckLimits.value.set((span[3]+span[4])*.5,height)
    }else{
      entrance.value.set(0,0,0,0);exitPlane.value.set(0,0,0,0)
    }
  }
  return {update,uniforms:{entrance,exitPlane,deckLimits,sunlight,ambientSpray,rainLight,rainSun,rainPatch,vehicles,roadPlane,suspension,wheelState,rotorLight,rotorGain,carSize,roofline,endCompression,openFront,openRear,carCount,brakeGlow,lampShape,lampHeight,headlights,beamShape,beamAxis,headTilt,tailTilt,worldToChassis}}
}

// The native sort works in 1024-entry runs. A tier adds 192 streaks and
// 144 impacts. Stop one tier earlier when it alone would open another run.
// At the lowest adaptive setting both passes then avoid the merge entirely.
const nativeRainTiers=[0,1,2,3,4,5,5,7,7,9,10,10,12,13,14,14,16]

function rainfall(layer,path,low,weather,edgeAt,motion,native,settings){
  const geometry=layer.own(new T.InstancedBufferGeometry())
  const count=low?1024:3072,seeds=new Float32Array(count*4)
  // Every fourth full-detail layer fills a second, more distant shell.
  // Its X seed carries a whole extra tile so no new attribute is needed.
  // The larger tile is exactly twice as wide. Wrapping motion at 80 m
  // then keeps both shells in world space, including in reflected views.
  const across=low?4:8,vertical=low?4:3
  for(let i=0;i<count;i++){
    const distant=!low&&Math.floor(i/192)%4===3
    seeds[i*4]=(distant?1:0)+(i%across+Math.random())/across
    seeds[i*4+1]=(Math.floor(i/across)%vertical+Math.random())/vertical
    seeds[i*4+2]=(Math.floor(i/(across*vertical))%across+Math.random())/across
    seeds[i*4+3]=Math.random()
  }
  // The streak's two parabolic falloffs have support only within [-1, 1].
  geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3))
  geometry.setIndex([0,1,2,2,1,3])
  geometry.setAttribute('shower',new T.InstancedBufferAttribute(seeds,4))
  geometry.attributes.shower.trackParticleStream=true
  geometry.instanceCount=count
  const uniforms={...weather,clock:{value:0},velocity:weather.cameraSpeed,roadLimits:{value:new T.Vector2()},splashScale:{value:1},
    drift:{value:new T.Vector3()},variation:{value:new T.Vector2()},cameraCell:{value:new T.Vector3()},nearFade:{value:1.8},
    roadBounds:{value:Array.from({length:4},()=>new T.Vector4())},
    edges:{value:Array.from({length:34},()=>new T.Vector3())}}
  const splashes=low?null:rainSplashes(layer,uniforms,native)
  const defines=low?{}:{WET_SPRAY:1}
  if(weather.windscreen)defines.RAIN_GLASS=1
  const material=layer.own(new T.ShaderMaterial({uniforms,defines,transparent:true,depthWrite:false,vertexShader:`
    ${exposureShader}
    ${frustumMask}
    attribute vec4 shower;
    uniform vec3 drift;
    uniform vec3 cameraCell;
    uniform vec2 variation;
    uniform vec2 roadLimits;
    uniform vec3 velocity;
    uniform vec3 angularVelocity;
    uniform float nearFade;
    #ifdef RAIN_GLASS
      uniform mat4 worldToChassis;
      varying vec4 rainChassis;
    #endif
    varying vec2 exposureProfile;
    varying vec3 rainColor;
    varying float clearance;
    varying vec2 portalGap;
    varying vec2 local;
    void main(){
      bool distant=shower.x>=1.;
      vec3 extent=distant?vec3(80.,22.,80.):vec3(40.,22.,40.);
      float reach=distant?38.4:19.7;
      float minimum=distant?14.:nearFade;
      float band=floor(shower.w*128.);
      vec3 wind=vec3(${rainfallWind.east}+.63*(band/127.-.5),-6.5-2.31*band/127.,${rainfallWind.south});
      vec3 travel=drift+vec3(mod(variation*band,extent.xy),0.);
      vec3 relative=mod(shower.xyz*extent+travel-cameraCell,extent)-extent*.5;
      vec3 eye=mat3(viewMatrix)*relative;
      float distanceSq=dot(relative,relative);
      if(eye.z>=-.5||abs(relative.y)>=10.9||distanceSq>=reach*reach||distanceSq<=minimum*minimum||outsideView(eye,.32)){
        gl_Position=vec4(2.,2.,2.,1.);return;
      }
      float distanceToEye=sqrt(distanceSq);
      float visibility=distant?smoothstep(14.,21.,distanceToEye)*(1.-smoothstep(27.,38.4,distanceToEye)):
        smoothstep(nearFade,nearFade+1.8,distanceToEye)*(1.-smoothstep(12.5,19.7,distanceToEye));
      visibility*=1.-smoothstep(8.5,10.9,abs(relative.y));
      visibility*=smoothstep(.5,1.12,-eye.z);
      vec3 center=cameraPosition+relative;
      float portal=deckDistance(center.xz);
      bool finiteDeck=deckLimits.x>0.;
      if(portal<-.85-.32&&(!finiteDeck||center.y<deckLimits.y-.32)){gl_Position=vec4(2.,2.,2.,1.);return;}
      vec3 plane;
      bool onTrack=center.y<roadLimits.y+.42&&surfaceAt(center.xz,plane);
      if(onTrack&&center.y-plane.z<-.32*length(vec3(plane.xy,1.))){
        gl_Position=vec4(2.,2.,2.,1.);return;
      }
      float facing=max(0.,dot(relative,rainSun[0].xyz)/distanceToEye);
      float halo=facing*facing;
      rainColor=(vec3(.74,.84,.95)+vec3(.52,.47,.39)*halo*halo*facing)*waterLight(center.xz);
      visibility*=rainSun[0].w/(1.+rainLight[0].w*distanceToEye);
      bool clipPlayer=false;
      #ifdef RAIN_GLASS
        rainChassis=vec4(0.);
        vec2 distanceToCar=center.xz-vehicles[0].xy;
        float range=length(carSize)+.42;
        if(openFront.x<=0.&&dot(distanceToCar,distanceToCar)<range*range){
          vec3 chassis=(worldToChassis*vec4(center,1.)).xyz;
          clipPlayer=all(lessThan(abs(chassis),carSize.xzy+.42));
          if(clipPlayer)rainChassis=vec4(chassis,1.);
        }
      #endif
      vec2 glow;
      #ifdef WET_SPRAY
        visibility*=vehicleExposure(center,center.y<roadLimits.y+2.,true,glow,clipPlayer);
        rainColor+=vec3(.78,.036,.018)*glow.x+vec3(.51,.62,.74)*glow.y;
        visibility*=1.+min(1.34,.84*glow.x+glow.y);
      #else
        visibility*=vehicleExposure(center,false,false,glow,clipPlayer);
      #endif
      if(visibility<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
      vec3 motion=mat3(viewMatrix)*(wind-velocity-cross(angularVelocity,relative));
      vec2 projected=motion.xy+eye.xy*motion.z/max(.5,-eye.z);
      float speed=length(projected);
      vec2 axis=speed>.001?projected/speed:vec2(0.,-1.);
      float radius=max(.004,-eye.z*.0011);
      float trail=radius+min(min(.27,-eye.z*.15),speed*(.004+.002*shower.w));
      vec2 offset=axis*trail*position.y+vec2(axis.y,-axis.x)*radius*position.x;
      vec3 shift=vec3(offset,0.)*mat3(viewMatrix);
      #ifdef RAIN_GLASS
        if(clipPlayer)rainChassis.xyz+=mat3(worldToChassis)*shift;
      #endif
      portalGap=vec2(portal,-1.);
      if(portal<=.85+.32){
        portalGap.x=deckDistance(center.xz+shift.xz);
        if(finiteDeck)portalGap.y=center.y+shift.y-deckLimits.y;
      }
      clearance=1.;
      if(onTrack){
        clearance=center.y-plane.z+shift.y-dot(shift.xz,plane.xy);
      }
      eye.xy+=offset;
      local=position.xy;
      float opacity=visibility*(.10+.13*shower.w)*min(1.,(distant?.014:.007)/radius)*min(1.,.105/trail);
      // Bias a fast streak toward its moving tip without changing the
      // integrated alpha of the symmetric falloff along its length.
      exposureProfile=vec2(opacity,opacity*.34*smoothstep(1.,9.,trail/radius));
      gl_Position=projectionMatrix*vec4(eye,1.);
    }`,fragmentShader:`
    #ifdef RAIN_GLASS
      ${glassMask}
      varying vec4 rainChassis;
    #endif
    varying vec2 exposureProfile;
    varying vec3 rainColor;
    varying float clearance;
    varying vec2 portalGap;
    varying vec2 local;
    void main(){
      vec2 shape=max(vec2(0.),1.-local*local);
      float opacity=exposureProfile.x+local.y*exposureProfile.y;
      float alpha=opacity*shape.x*shape.y*smoothstep(.015,.15,clearance);
      alpha*=max(smoothstep(-.85,.85,portalGap.x),smoothstep(0.,.12,portalGap.y));
      #ifdef RAIN_GLASS
        if(rainChassis.w>.5)alpha*=smoothstep(0.,.014,glassClearance(rainChassis.xyz));
      #endif
      gl_FragColor=vec4(rainColor,alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`}))
  preserveWetRoad(material)
  material.rainEffect='rain'
  const mesh=new T.Mesh(geometry,material)
  motion.bind(mesh)
  mesh.frustumCulled=false;mesh.renderOrder=3;layer.add(mesh)
  const applyMotion=mesh.onBeforeRender,seat=new T.Vector3()
  let anchor,rainClock,vehicleIndex,lastTiers
  // Skip an entire weather draw only if both portal planes enclose the
  // camera's whole cloud, including the feather and maximum streak length.
  // A finite bridge can have rain beside it or on its upper deck. Keep its
  // per-particle tests. Mirrors and cube faces have independent draw ranges.
  function coverCull(object){
    const buffer=object.geometry,restoreMotion=object.onAfterRender
    let previousCount,previousInstances
    object.onAfterRender=()=>{
      if(previousCount!==undefined){
        buffer.drawRange.count=previousCount
        if(buffer.isInstancedBufferGeometry)buffer.instanceCount=previousInstances
        previousCount=undefined
      }
      restoreMotion()
    }
    return (camera,reach)=>{
      const start=uniforms.entrance.value,finish=uniforms.exitPlane.value
      if(uniforms.deckLimits.value.x>0||start.z*start.z+start.w*start.w<.5)return false
      const position=camera.matrixWorld.elements,x=position[12],z=position[14]
      if((x-start.x)*start.z+(z-start.y)*start.w<=reach||
         (finish.x-x)*finish.z+(finish.y-z)*finish.w<=reach)return false
      previousCount=buffer.drawRange.count
      previousInstances=buffer.instanceCount
      buffer.drawRange.count=0
      if(buffer.isInstancedBufferGeometry)buffer.instanceCount=0
      return true
    }
  }
  const shelteredRain=coverCull(mesh)
  function centerRain(renderer,scene,camera){
    if(vehicleIndex===undefined)return
    const position=camera.matrixWorld.elements,point=path.get(vehicleIndex)
    const offset=(position[12]-point.x)*point.rz-(position[14]-point.z)*point.rx
    const station=(vehicleIndex+Math.round(offset/path.step)+path.count)%path.count
    if(anchor!==station){
      anchor=station
      const edges=uniforms.edges.value
      let lowY=Infinity,highY=-Infinity
      for(let slot=0;slot<edges.length;slot+=2){
        const pair=edgeAt((anchor+slot/2-8+path.count)%path.count)
        edges[slot].copy(pair[0]);edges[slot+1].copy(pair[1])
        lowY=Math.min(lowY,edges[slot].y,edges[slot+1].y)
        highY=Math.max(highY,edges[slot].y,edges[slot+1].y)
      }
      for(let group=0;group<4;group++){
        const bounds=uniforms.roadBounds.value[group]
        bounds.set(Infinity,Infinity,-Infinity,-Infinity)
        for(let slot=group*8;slot<group*8+10;slot++){
          const point=edges[slot]
          bounds.x=Math.min(bounds.x,point.x);bounds.y=Math.min(bounds.y,point.z)
          bounds.z=Math.max(bounds.z,point.x);bounds.w=Math.max(bounds.w,point.z)
        }
      }
      uniforms.roadLimits.value.set(lowY,highY+.064)
    }
  }
  if(splashes){
    motion.bind(splashes)
    const shelteredSplashes=coverCull(splashes)
    const viewport=new T.Vector4()
    splashes.onBeforeRender=(renderer,scene,camera)=>{
      if(shelteredSplashes(camera,9.5))return
      applyMotion(renderer,scene,camera)
      centerRain(renderer,scene,camera)
      if(native){
        const target=renderer.getRenderTarget()
        if(target)viewport.copy(target.viewport)
        else renderer.getViewport(viewport).multiplyScalar(renderer.getPixelRatio())
        uniforms.splashViewport.value.set(Math.max(1,viewport.z),Math.max(1,viewport.w))
      }else renderer.getCurrentViewport(viewport)
      const height=viewport.w
      // Match the original sprite diameter at 1080p with a 64-degree lens.
      uniforms.splashScale.value=clamp(height*Math.abs(camera.projectionMatrix.elements[5])/1728,1,3)
    }
  }
  mesh.onBeforeRender=(renderer,scene,camera)=>{
    if(shelteredRain(camera,!low&&lastTiers>=4?40:21))return
    applyMotion(renderer,scene,camera)
    centerRain(renderer,scene,camera)
    // Each cube face and mirror has its own world origin. Wrap once per draw
    // using the same precision as the cameraPosition uniform in the shader.
    const position=camera.matrixWorld.elements
    const x=Math.fround(position[12]),y=Math.fround(position[13]),z=Math.fround(position[14])
    uniforms.cameraCell.value.set(x-80*Math.floor(x/80),y-22*Math.floor(y/22),z-80*Math.floor(z/80))
    uniforms.nearFade.value=1.8
    if(uniforms.mountedView.value&&uniforms.openFront.value.x<=0&&uniforms.windscreen?.value[4].x>0){
      seat.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(uniforms.worldToChassis.value)
      const middle=uniforms.windscreen.value[2],across=clamp(seat.x/middle.z,-1,1)
      uniforms.nearFade.value=clamp(seat.z-middle.y-middle.w*across*across,.52,1.8)
    }
    // The cabin already has moving droplets on the glass. Let the first
    // outdoor streak fade in beyond the windscreen. A 27 cm half-streak
    // projects to 30% of the view at 0.9 times the focal scale. Measured
    // driver displays have a narrower view than the normal road camera.
    if(motion.inCabin&&uniforms.mountedView.value){
      const focal=Math.abs(camera.projectionMatrix.elements[5])
      uniforms.nearFade.value=Math.max(uniforms.nearFade.value,Math.min(3.6,.9*focal))
    }
  }
  function reset(){
    vehicleIndex=anchor=rainClock=lastTiers=undefined
    mesh.visible=false
    if(splashes)splashes.visible=false
  }
  function update(sim){
    // Keep a stable prefix of the same 3D rain field when the frame budget
    // changes. Compensate exposure without turning sparse drops into lines.
    const amount=clamp(sim.rainfall??settings.rainfall??1)
    const target=Math.ceil(16*Math.sqrt(amount)*clamp(settings.reflectionScale??1,.35,1))
    const tiers=native&&!low?nativeRainTiers[target]:target
    uniforms.rainSun.value[0].w=tiers?Math.min(1.7,amount*16/tiers):0
    if(tiers!==lastTiers){
      lastTiers=tiers
      mesh.visible=tiers>0
      geometry.instanceCount=tiers*(count/16)
      if(splashes){
        splashes.visible=tiers>0
        if(native)splashes.geometry.instanceCount=tiers*144
        else splashes.geometry.setDrawRange(0,tiers*144)
      }
    }
    vehicleIndex=sim.index
    const seconds=sim.clock
    if(seconds===rainClock)return
    rainClock=seconds
    uniforms.clock.value=seconds*1.85%256
    uniforms.drift.value.set((rainfallWind.east-.315)*seconds%80,-6.5*seconds%22,rainfallWind.south*seconds%80)
    uniforms.variation.value.set(.63*seconds/127%80,-2.31*seconds/127%22)
  }
  reset()
  return {update,reset,layers:splashes?[mesh,splashes]:[mesh]}
}

const motionInterval=.15+1e-8
function cameraMotion(path,uniforms){
  const previous=new T.Vector3(),orientation=new T.Quaternion(),rotation=new T.Quaternion()
  const displayed=new T.Vector3(),facing=new T.Quaternion()
  const velocity=new T.Vector3(),angular=new T.Vector3()
  const vehicleSpeed=new T.Vector3(),vehicleTurn=new T.Vector3(),offset=new T.Vector3()
  const vehicleCenter=new T.Vector3()
  const speed=new T.Vector3(),turn=new T.Vector3()
  uniforms.cameraSpeed={value:velocity};uniforms.angularVelocity={value:angular}
  uniforms.mountedView={value:false}
  let mode,primary,serial
  function mounted(mode){return mode===1||mode===3||mode===4}
  function mountedSpeed(speed,turn){
    offset.sub(vehicleCenter)
    speed.crossVectors(vehicleTurn,offset).add(vehicleSpeed)
    turn.copy(vehicleTurn)
  }
  function restore(){
    uniforms.cameraSpeed.value=velocity;uniforms.angularVelocity.value=angular
    uniforms.mountedView.value=mounted(mode)
  }
  function beforeRender(renderer,scene,camera){
    const main=camera===primary&&displayed.equals(camera.position)&&facing.equals(camera.quaternion)
    if(main)return restore()
    uniforms.cameraSpeed.value=speed;uniforms.angularVelocity.value=turn
    uniforms.mountedView.value=false
    if(camera===primary){
      speed.set(0,0,0);turn.set(0,0,0)
    }else if(renderer.getRenderTarget()?.isWebGLCubeRenderTarget||renderer.getRenderTarget()?.isCubeRenderTarget){
      speed.copy(vehicleSpeed);turn.set(0,0,0)
    }else{
      offset.setFromMatrixPosition(camera.matrixWorld)
      mountedSpeed(speed,turn)
    }
  }
  function update(sim,view,elapsed,rolling=false){
    const continuous=view===primary&&view?.quaternion&&mode===sim.settings.cam&&serial===sim.cameraSerial
    if(continuous&&elapsed===0){
      if(displayed.equals(view.position)&&facing.equals(view.quaternion))return
      if(rolling){
        displayed.copy(view.position);facing.copy(view.quaternion)
        return
      }
    }
    const east=Math.sin(sim.yaw),west=Math.cos(sim.yaw),point=path.get(sim.index)
    const velocityX=sim.speed*east+sim.lat*west,velocityZ=sim.lat*east-sim.speed*west
    const climb=point.grade*(velocityX*point.rz-velocityZ*point.rx)-point.bank*(velocityX*point.rx+velocityZ*point.rz)
    vehicleSpeed.set(velocityX,climb,velocityZ);vehicleTurn.set(0,-(sim.yawRate||0),0)
    vehicleCenter.set(sim.x,sim.y,sim.z)
    velocity.copy(vehicleSpeed);angular.set(0,0,0)
    if(!view?.quaternion){mode=primary=undefined;return restore()}
    if(mounted(sim.settings.cam)){
      offset.copy(view.position)
      mountedSpeed(velocity,angular)
    }
    if(continuous&&elapsed>.001&&elapsed<=motionInterval){
      rotation.copy(orientation).invert().premultiply(view.quaternion)
      const sine=Math.hypot(rotation.x,rotation.y,rotation.z)
      const angle=2*Math.atan2(sine,Math.abs(rotation.w))
      const distance=view.position.distanceTo(previous)
      if(angle<elapsed*6&&distance<elapsed*(velocity.length()+55)){
        velocity.subVectors(view.position,previous).multiplyScalar(1/elapsed)
        angular.set(0,0,0)
        if(sine>.000001)angular.set(rotation.x,rotation.y,rotation.z).multiplyScalar(Math.sign(rotation.w)*angle/(sine*elapsed))
      }
    }
    primary=view;mode=sim.settings.cam;serial=sim.cameraSerial
    displayed.copy(view.position);facing.copy(view.quaternion)
    previous.copy(displayed);orientation.copy(facing)
    restore()
  }
  function bind(mesh){
    mesh.onBeforeRender=beforeRender;mesh.onAfterRender=restore
  }
  return {update,bind,get inCabin(){return mode===1}}
}

function effectLayer(){
  const meshes=[],resources=[]
  return {
    own(resource){resources.push(resource);return resource},
    add(mesh){meshes.push(mesh)},
    mount(scene){for(const mesh of meshes)scene.add(mesh)},
    dispose(){
      for(const mesh of meshes)mesh.removeFromParent()
      meshes.length=0
      while(resources.length)resources.pop().dispose()
    }
  }
}

export function effects(scene,path,settings,rig,opponents=[],renderer){
  const layer=effectLayer()
  try{
    const system=createEffects(layer,scene,path,settings,rig,opponents,renderer?.isWebGPURenderer)
    layer.mount(scene)
    const volume=weatherInputs.get(scene)
    if(volume){
      volume.vehicles=[rig,...opponents]
      volume.roadHeight=system.roadHeight
      layer.own({dispose(){delete volume.vehicles;delete volume.sim;delete volume.roadHeight}})
    }
    return effectController(layer,system,volume)
  }catch(error){
    layer.dispose()
    throw error
  }
}

function effectController(layer,system,volume){
  return {
    update(sim,view,elapsed){
      if(volume)volume.sim=sim
      system?.update(sim,view,elapsed)
    },
    deckHeight(index,east,south,fallback){return system.roadHeight(index,east,south,fallback+.009,null,true)-.009},
    surfaceHeight(index,east,south,fallback){return system.roadHeight(index,east,south,fallback+.009,null,false)-.009},
    reset(sim){system?.reset(sim)},
    dispose(){
      if(!system)return
      system.restoreGround()
      system=null
      layer.dispose()
    }
  }
}

function createEffects(layer,scene,path,settings,rig,opponents,native){
  if(scene.userData.spectatorZones)path.spectatorZones=scene.userData.spectatorZones
  const low=settings.quality<1,scale=low?0.62:1
  const weather=atmosphere(scene,path,rig,opponents,native)
  const glass=settings.wet?rainGlass(rig,weather.uniforms):null
  const motion=cameraMotion(path,weather.uniforms)
  const {roadHeight,edgeAt}=roadContact(path,settings.quality)
  const ground=rig?.root?groundProjection(rig.root,roadHeight,true):null
  const rivalGround=opponents.map(model=>groundProjection(model.root,roadHeight,true))
  const rain=settings.wet?rainfall(layer,path,low,weather.uniforms,edgeAt,motion,native,settings):null
  if(rain){
    // Auxiliary reflection passes can omit airborne rain and road impacts
    // without walking the scene or suppressing the physical tyre spray.
    const data=scene.userData,previous=Object.getOwnPropertyDescriptor(data,'rainLayers')
    Object.defineProperty(data,'rainLayers',{value:rain.layers,writable:true,configurable:true})
    layer.own({dispose(){
      if(data.rainLayers!==rain.layers)return
      if(previous)Object.defineProperty(data,'rainLayers',previous)
      else delete data.rainLayers
    }})
  }
  const capacity=rain&&settings.race?(low?512:960):(low?288:576)
  const tyres={owner:0,debris:0}
  const trails=rubber(layer,low?1024:2048,tyres,settings.wet),spray=particles(layer,capacity,settings,weather.uniforms,glass,motion,path,tyres)
  const ricochet=new T.Vector3(),landingSlope=new T.Vector2()
  function debris(index,position,birth,east,lift,south,gradient,radius,color,opacity,streak,bouncing,height=0.067,lifetime=Infinity,quench=0,transient=false){
    if(color===drop&&!transient&&!spray.acceptsDrop(position,birth,east,south))return
    const glowing=color===sparkHot||color===sparkCool
    if(glowing&&quench>0){
      lifetime*=1-.63*quench
      opacity*=1-.49*quench
      if(quench>=.54)bouncing=false
    }
    const launch=lift+gradient,altitude=position.y+0.058
    const point=path.get(index)
    const start=(position.x-point.x)*point.rz-(position.z-point.z)*point.rx
    const travel=east*point.rz-south*point.rx
    let duration=(lift+Math.sqrt(lift*lift+19.62*height))/9.81
    if(duration>lifetime+0.1){
      spray.emit(position,birth,east,launch,south,lifetime,radius,color,opacity,streak,0,0,glowing?streak:0,null,.067,false,transient)
      return
    }
    let arrival=9.81*duration-lift
    for(let pass=0;pass<3;pass++){
      const segment=index+Math.round((start+travel*duration)/path.step)
      const road=path.get(segment)
      landingSlope.set(road.grade*road.rz-road.bank*road.rx,-road.grade*road.rx-road.bank*road.rz)
      const floor=roadHeight(segment,position.x+east*duration,position.z+south*duration,altitude-height+gradient*duration,landingSlope)
      arrival=9.81*duration-launch+landingSlope.x*east+landingSlope.y*south
      const residual=altitude+duration*(launch-4.905*duration)-floor
      if(Math.abs(residual)<.003||pass===2)break
      duration=clamp(duration+residual/Math.max(.4,arrival),.015,1.08)
    }
    if(color===drop&&!low&&duration<lifetime){
      const scatter=clamp(.031+arrival*.017,.035,.113)
      spray.emit(position,birth,east,launch,south,duration,radius,color,opacity,streak,0,0,false,landingSlope,-scatter,false,transient)
      return
    }
    let bounce=0,rise=0
    if(bouncing&&duration<lifetime){
      const grain=clamp((radius-.012)/.029),retained=glowing?.49:.35+.29*grain
      const restitution=glowing?.30:.19+.14*grain
      const deflection=glowing?0:(Math.random()-.5)*(.62-.38*grain)
      const along=retained*Math.cos(deflection),across=retained*Math.sin(deflection)
      ricochet.set(east*along-south*across,0,south*along+east*across)
      bounce=Math.min(lifetime-duration,clamp(arrival*restitution/4.905,.035,.19))
      const travelAfter=ricochet.x*point.rz-ricochet.z*point.rx
      const segment=index+Math.round((start+travel*duration+travelAfter*bounce)/path.step)
      const slope=path.get(segment)
      const gradientAfter=slope.grade*(ricochet.x*slope.rz-ricochet.z*slope.rx)-slope.bank*(ricochet.x*slope.rx+ricochet.z*slope.rz)
      const impact=altitude+duration*(launch-4.905*duration)
      const landing=roadHeight(segment,position.x+east*duration+ricochet.x*bounce,position.z+south*duration+ricochet.z*bounce,impact+gradientAfter*bounce)
      rise=clamp((landing-impact)/bounce,gradientAfter-.4,gradientAfter+.4)
    }
    spray.emit(position,birth,east,launch,south,Math.min(lifetime,duration+bounce),radius,color,opacity,bounce?-duration:streak,rise,0,glowing?streak:0,bounce?ricochet:null,.067,false,transient)
  }
  const samples=[{},{}]
  function contactHeight(point){
    const left=shoulderOffset(point.trim,false),right=shoulderOffset(point.trim,true)
    point.leftY=roadHeight(point.index,point.x+left*point.dx,point.z+left*point.dz,point.y+left*point.dy)
    point.rightY=roadHeight(point.index,point.x+right*point.dx,point.z+right*point.dz,point.y+right*point.dy)
    if(right-left>.15)point.dy=(point.rightY-point.leftY)/(right-left)
    point.y=(point.leftY+point.rightY-(left+right)*point.dy)*.5
  }
  function burnPatch(position,wheel,station,time,amount){
    const extent=clamp((wheel.contactLength??wheel.load/(wheel.treadWidth*215000))*.5,.012,.134)
    const length=Math.hypot(position.dx,position.dz)
    const road=path.get(position.index)
    const along=(position.dx*road.rx+position.dz*road.rz)/length
    for(let end=0;end<2;end++){
      const sample=samples[end],sign=end?1:-1
      Object.assign(sample,position)
      let reach=sign*extent
      for(;;){
        sample.station=station+reach*along
        sample.index=Math.floor(sample.station/path.step)
        sample.x=position.x+reach*position.dz/length;sample.z=position.z-reach*position.dx/length
        if(treadSurface(sample,sample.station,wheel,position.band))break
        if(Math.abs(reach)<.01)return
        reach*=.5
      }
      const angle=reach/(wheel.rollingRadius??wheel.radius)
      sample.run=(-wheel.spin/Math.PI)%1+angle/Math.PI
      sample.time=time
      sample.phase=position.phase-angle
      sample.grooves*=.28;sample.grooveBias*=.28
      sample.intensity=amount*sample.strength*Math.sqrt(sample.coverage)
      contactHeight(sample)
    }
    trails.mark(samples[0],samples[1])
  }
  const treadProbe={}
  function treadCoverage(wheel){
    return clamp(1-(wheel.looseShare||0)-kerbContact(wheel)-paverContact(wheel)-(wheel.paintShare||0))
  }
  function treadBand(wheel){
    if(wheel.runoffShare)return wheel.redZoneShare>.5?'red':'blue'
    return wheel.road==='runoff'?'apron':'road'
  }
  function treadTrim(wheel,coverage,across,halfSpan){
    if(coverage>=1)return 0
    const outside=wheel.runoffShare||wheel.road==='runoff'&&wheel.paintShare>0
    const limit=(.5-coverage)*wheel.treadWidth
    const fraction=clamp(.5+.5*limit/Math.max(.001,Math.abs(halfSpan)))
    return Math.sign(across)*(halfSpan<0?-1:1)*(outside?-1:1)*fraction
  }
  function treadPersistence(point){
    const cover=point.deposit?shelter(path.track,point.station,point.across):0
    point.persistence=point.wash/(1-cover*(1-wetTreadLife/dryTreadLife))
  }
  function treadSurface(point,station,wheel,band){
    const first=path.get(point.index),next=path.get(point.index+1),phase=station/path.step-point.index
    const east=point.x-first.x-(next.x-first.x)*phase,south=point.z-first.z-(next.z-first.z)*phase
    const normalX=first.rx+(next.rx-first.rx)*phase,normalZ=first.rz+(next.rz-first.rz)*phase
    const across=east*normalX+south*normalZ
    point.across=across
    const road=wheelRoad(path,first,station,treadProbe)
    const edge=Math.abs(across)-(road.width??path.track.width)
    if(edge<-wheel.treadWidth*.5){point.trim=0;point.coverage=1;return band==='road'}
    treadProbe.treadWidth=wheel.treadWidth;treadProbe.contactLength=wheel.contactLength
    effectProfile(treadProbe,path,road,edge,station,across,point.x,point.z,point.axisX,point.axisZ)
    const coverage=treadCoverage(treadProbe)
    if(!coverage||treadBand(treadProbe)!==band)return false
    point.coverage=coverage
    point.trim=treadTrim(treadProbe,coverage,across,point.dx*normalX+point.dz*normalZ)
    return Math.abs(point.trim)<1
  }
  const treadMiddle={},treadCut={},boundary={}
  function treadPoint(point,previous,current,phase,wheel,band){
    point.x=previous.x+(current.x-previous.x)*phase
    point.z=previous.z+(current.z-previous.z)*phase
    point.dx=previous.dx+(current.dx-previous.dx)*phase
    point.dz=previous.dz+(current.dz-previous.dz)*phase
    point.axisX=previous.axisX+(current.axisX-previous.axisX)*phase
    point.axisZ=previous.axisZ+(current.axisZ-previous.axisZ)*phase
    point.station=previous.station+(current.station-previous.station)*phase
    point.index=Math.floor(point.station/path.step)
    return treadSurface(point,point.station,wheel,band)
  }
  function rollingTiming(start,end,distance,elapsed){
    if(!elapsed||Math.abs(end-start)<.4)return 0
    const progress=(distance/elapsed-start)/(end-start)
    return clamp(1-2*progress,-.99,.99)
  }
  function rollingSpeedAt(start,end,phase,timing){
    return start+(end-start)*rollingProgress(phase,timing)
  }
  function rollingProgress(phase,timing){
    return clamp((phase-Math.max(0,timing))/(1-Math.abs(timing)))
  }
  function rollingDistance(start,end,phase,timing){
    const elapsed=Math.max(0,phase-Math.max(0,timing))
    const duration=1-Math.abs(timing)
    const time=elapsed<duration?elapsed*elapsed/(2*duration):elapsed-duration*.5
    return start*phase+(end-start)*time
  }
  function dryDeposit(point,rubber,transfer){
    const mud=transfer*(1-rubber)
    point.strength=rubber+mud
    point.treadDirt=point.strength?Math.sqrt(point.dirt)*mud/point.strength:0
  }
  function treadRotation(point,previous,current,phase){
    const start=previous.rim,end=current.rim,interval=current.time-previous.time
    const timing=current.spinTiming
    const distance=rollingDistance(start,end,phase,timing)
    const total=start+(end-start)*(.5-.5*timing)
    if(start*end<0){
      const corrected=interval*(distance-phase*total)/current.radius+phase*(previous.spin-current.spin)
      point.run=previous.run+corrected/Math.PI
      if(point.flat)point.phase=previous.phase-corrected+phase*(current.phase-previous.phase+previous.spin-current.spin)
    }else if(start||end){
      const rotation=total?distance/total:phase
      point.run=previous.run+(current.run-previous.run)*rotation
      point.phase=previous.phase+(current.phase-previous.phase)*rotation
    }
    if(timing&&!current.crossingSlip&&Math.max(previous.dragged,current.dragged,previous.driveSlip,current.driveSlip)>.25){
      const progress=rollingProgress(phase,timing)
      const travel=progress+(phase-progress)*Math.max(previous.drift,current.drift)
      point.grooves=previous.grooves+(current.grooves-previous.grooves)*travel
      point.grooveBias=previous.grooveBias+(current.grooveBias-previous.grooveBias)*travel
      const transfer=previous.transfer+(current.transfer-previous.transfer)*phase
      const rubber=previous.rubber+(current.rubber-previous.rubber)*travel
      dryDeposit(point,rubber,transfer)
    }else if(current.crossingSlip){
      const first=previous.rim-previous.hub,last=current.rim-current.hub
      const along=rollingSpeedAt(start,end,phase,timing)-previous.hub-(current.hub-previous.hub)*phase
      const across=previous.slide+(current.slide-previous.slide)*phase
      const expected=Math.hypot(first,previous.slide)*(1-phase)+Math.hypot(last,current.slide)*phase
      const contact=expected?clamp(Math.hypot(along,across)/expected):1
      const transfer=previous.transfer+(current.transfer-previous.transfer)*phase
      const rubber=contact*(previous.rubber+(current.rubber-previous.rubber)*phase)
      dryDeposit(point,rubber,transfer)
      point.grooves+=(point.rollingGrooves-point.grooves)*(1-contact)
      const bias=previous.rollingBias+(current.rollingBias-previous.rollingBias)*phase
      point.grooveBias+=(bias-point.grooveBias)*(1-contact)
    }
  }
  function treadSample(point,previous,current,phase,paved=true,motion=false){
    point.y=previous.y+(current.y-previous.y)*phase
    point.dy=previous.dy+(current.dy-previous.dy)*phase
    point.run=previous.run+(current.run-previous.run)*phase
    point.strength=previous.strength+(current.strength-previous.strength)*phase
    point.grooves=previous.grooves+(current.grooves-previous.grooves)*phase
    point.grooveBias=previous.grooveBias+(current.grooveBias-previous.grooveBias)*phase
    point.pressureBias=previous.pressureBias+(current.pressureBias-previous.pressureBias)*phase
    if(settings.wet){
      point.deposit=previous.deposit+(current.deposit-previous.deposit)*phase
      point.imprint=previous.imprint+(current.imprint-previous.imprint)*phase
      point.waterLife=previous.waterLife+(current.waterLife-previous.waterLife)*phase
      point.wash=previous.wash+(current.wash-previous.wash)*phase
      if(paved)treadPersistence(point)
    }else point.persistence=1
    point.dirt=previous.dirt+(current.dirt-previous.dirt)*phase
    point.treadDirt=previous.treadDirt+(current.treadDirt-previous.treadDirt)*phase
    point.phase=previous.phase+(current.phase-previous.phase)*phase
    point.flat=previous.flat+(current.flat-previous.flat)*phase
    point.time=previous.time+(current.time-previous.time)*phase
    if(motion){
      point.rollingGrooves=previous.rollingGrooves+(current.rollingGrooves-previous.rollingGrooves)*phase
      treadRotation(point,previous,current,phase)
    }
    if(!paved)return
    point.intensity=point.strength*Math.sqrt(point.coverage)
    contactHeight(point)
  }
  function treadEnd(inside,outside,wheel,band){
    const distance=Math.hypot(outside.x-inside.x,outside.z-inside.z)
    let low=0,high=1
    while((high-low)*distance>.01){
      const phase=(low+high)*.5
      if(treadPoint(treadCut,inside,outside,phase,wheel,band))low=phase
      else high=phase
    }
    if(low*distance<.015||!treadPoint(treadCut,inside,outside,low,wheel,band))return
    treadSample(treadCut,inside,outside,low)
    if(inside.time<outside.time)trails.mark(inside,treadCut)
    else trails.mark(treadCut,inside)
  }
  function leastSlip(previous,current){
    const timing=current.spinTiming
    let start=0,along=previous.rim-previous.hub,across=previous.slide
    let end=timing>0?timing:1+timing
    let minimum=Infinity,phase=0
    for(;;){
      const longitudinal=rollingSpeedAt(previous.rim,current.rim,end,timing)-previous.hub-(current.hub-previous.hub)*end
      const lateral=previous.slide+(current.slide-previous.slide)*end
      const delta=longitudinal-along,side=lateral-across
      const change=delta*delta+side*side
      const part=change?clamp(-(along*delta+across*side)/change):0
      const slip=(along+delta*part)**2+(across+side*part)**2
      if(slip<minimum){minimum=slip;phase=start+(end-start)*part}
      if(end===1)return phase
      start=end;end=1;along=longitudinal;across=lateral
    }
  }
  function treadPath(previous,current,distance,wheel,pavedBoundary=false){
    const nearEdge=previous.nearEdge||current.nearEdge,band=current.band
    const motion=current.motionSample&&previous!==boundary&&current!==boundary
    const steps=Math.max(Math.ceil(distance/(nearEdge?.48:1.75)),motion?Math.min(current.motionLimit,Math.ceil(distance/current.motionStep)):1)
    let peakStep=0,peakPhase=0
    if(motion&&steps>1&&(current.crossingSlip||current.spinTiming||previous.rim*current.rim<0)){
      const timing=current.spinTiming
      if(current.crossingSlip)peakPhase=leastSlip(previous,current)
      else if(previous.rim*current.rim<0)peakPhase=Math.max(0,timing)+(1-Math.abs(timing))*previous.rim/(previous.rim-current.rim)
      else peakPhase=timing>0?timing:1+timing
      peakStep=Math.round(peakPhase*steps)
      if(peakPhase*distance>.015&&(1-peakPhase)*distance>.015)peakStep=clamp(peakStep,1,steps-1)
    }
    let from=previous,paved=previous!==boundary||pavedBoundary,fromPhase=0
    for(let step=1;step<=steps;step++){
      const point=step===steps?current:samples[step%2],phase=step===peakStep&&step<steps?peakPhase:step/steps
      const valid=step===steps?current!==boundary||pavedBoundary:treadPoint(point,previous,current,phase,wheel,band)
      if(step!==steps&&(paved||valid))treadSample(point,previous,current,phase,valid,motion)
      if(paved&&valid){
        if(!nearEdge||treadPoint(treadMiddle,from,point,.5,wheel,band))trails.mark(from,point)
        else{
          treadSample(treadMiddle,from,point,.5,false)
          treadEnd(from,treadMiddle,wheel,band)
          treadEnd(point,treadMiddle,wheel,band)
        }
      }else if(paved)treadEnd(from,point,wheel,band)
      else if(valid){
        if(from!==previous)treadSample(from,previous,current,fromPhase,false,motion)
        treadEnd(point,from,wheel,band)
      }
      from=point;paved=valid;fromPhase=phase
    }
  }
  function treadBoundary(inside,outside,station,spin,time,wheel,speed,fade=false,pending=0,recovery=false,impact=0){
    const travelX=outside.x-inside.x,travelZ=outside.z-inside.z
    const distance=Math.hypot(travelX,travelZ),interval=Math.abs(time-inside.time)
    const limit=Math.min(26,speed*Math.min(interval,.15)*1.7+.69)
    if(distance<.015||distance>=limit||Math.abs(station-inside.station)>=limit*1.6||!Number.isFinite(spin))return
    let reach=.24+speed*.025
    if(recovery){
      const slip=Math.hypot(inside.rim-inside.hub,inside.slide)
      const work=clamp((slip-1.4)/Math.max(1.4,slip))
      reach=Math.min(reach,(wheel.contactLength??.15)*.5+speed*Math.min(.025,interval)*work)
    }
    const amount=fade&&!impact?Math.min(1,(pending+reach)/distance):1
    boundary.x=inside.x+travelX*amount;boundary.z=inside.z+travelZ*amount
    boundary.y=inside.y+(outside.y-inside.y)*amount
    boundary.dx=inside.dx;boundary.dy=inside.dy;boundary.dz=inside.dz
    boundary.axisX=inside.axisX;boundary.axisZ=inside.axisZ
    boundary.grooves=recovery?inside.rollingGrooves:inside.grooves;boundary.grooveBias=recovery?inside.rollingBias:inside.grooveBias
    boundary.pressureBias=inside.pressureBias;boundary.strength=fade?0:inside.strength
    boundary.persistence=inside.persistence;boundary.dirt=inside.dirt;boundary.treadDirt=inside.treadDirt
    if(impact){
      boundary.strength=Math.max(impact,inside.strength)
      boundary.treadDirt*=inside.strength/boundary.strength
      boundary.grooves=Math.min(inside.grooves,inside.rollingGrooves*(1-clamp(impact/.68)))
      if(inside.grooves)boundary.grooveBias*=boundary.grooves/inside.grooves
    }
    if(settings.wet){
      boundary.deposit=fade?0:inside.deposit;boundary.imprint=fade?0:inside.imprint
      boundary.waterLife=inside.waterLife;boundary.wash=inside.wash
    }
    boundary.flat=inside.flat;boundary.band=inside.band
    boundary.station=inside.station+(station-inside.station)*amount
    boundary.index=Math.floor(boundary.station/path.step)
    boundary.nearEdge=!fade||inside.nearEdge
    boundary.time=inside.time+(time-inside.time)*amount
    const rotation=(spin-inside.spin)*amount
    boundary.run=inside.run-rotation/Math.PI
    boundary.phase=inside.phase+rotation
    const paved=fade&&treadSurface(boundary,boundary.station,wheel,inside.band)
    if(paved){
      boundary.intensity=boundary.strength*Math.sqrt(boundary.coverage)
      if(boundary.trim)boundary.nearEdge=true
      contactHeight(boundary)
    }else boundary.nearEdge=true
    if(time>inside.time)treadPath(inside,boundary,distance*amount,wheel,paved)
    else treadPath(boundary,inside,distance*amount,wheel,paved)
  }
  function liftTread(state,wheel,time){
    if(!state.active||!state.rolling||state.burns||state.previous.time>=time)return
    const speed=Math.hypot(state.jet.rollingSpeed,state.jet.slide)
    const pending=Math.hypot(state.previous.x-state.contact.x,state.previous.z-state.contact.z)
    treadBoundary(state.previous,state.contact,state.station,state.contactSpin,time,wheel,speed,true,pending)
  }
  const landingPatch={},onsetPatch={}
  function rememberRoll(state,position,wheel,station,rolling,slide,slope){
    state.cleanRoll=treadCoverage(wheel)>0
    if(!state.cleanRoll)return
    state.contact.copy(position);state.contactSpin=wheel.spin
    state.cleanRim=wheel.rimSpeed??rolling
    state.cleanAxisX=position.axisX;state.cleanAxisZ=position.axisZ
    state.cleanRolling=rolling;state.cleanSlide=slide
    state.cleanPressure=-Math.sign(wheel.offset)*(wheel.shoulderBias||0)*.75
    state.station=station;state.band=treadBand(wheel)
    state.contactIndex=position.index;state.heightReady=!!position.heightReady
    state.patch.set(position.axisX,slope,position.axisZ).multiplyScalar(wheel.treadWidth*.46)
  }
  function onsetTread(position,state,wheel,elapsed,speed,timing){
    const distance=Math.hypot(position.x-state.contact.x,position.z-state.contact.z)
    if(distance<.015||distance>=Math.min(26,speed*Math.min(elapsed,.15)*1.7+.69))return
    Object.assign(onsetPatch,position)
    onsetPatch.x=state.contact.x;onsetPatch.y=state.contact.y;onsetPatch.z=state.contact.z
    onsetPatch.axisX=state.patch.x;onsetPatch.axisZ=state.patch.z
    const width=Math.hypot(onsetPatch.axisX,onsetPatch.axisZ)
    if(!width)return
    onsetPatch.axisX/=width;onsetPatch.axisZ/=width
    const sign=onsetPatch.axisX*position.dx+onsetPatch.axisZ*position.dz<0?-1:1
    const radius=sign*Math.hypot(position.dx,position.dz)
    onsetPatch.dx=radius*onsetPatch.axisX;onsetPatch.dz=radius*onsetPatch.axisZ
    onsetPatch.dy=radius*state.patch.y/width
    onsetPatch.pressureBias=sign*state.cleanPressure
    onsetPatch.station=state.station;onsetPatch.index=state.contactIndex
    const paved=treadSurface(onsetPatch,state.station,wheel,position.band)
    if(!paved){
      treadBoundary(position,state.contact,state.station,state.contactSpin,position.time-elapsed,wheel,speed)
      return
    }
    onsetPatch.nearEdge=position.nearEdge||onsetPatch.coverage<1
    onsetPatch.intensity=onsetPatch.strength=onsetPatch.rubber=onsetPatch.transfer=0
    onsetPatch.grooves=position.rollingGrooves;onsetPatch.grooveBias=position.rollingBias
    onsetPatch.time=position.time-elapsed;onsetPatch.spin=state.contactSpin
    onsetPatch.rim=state.cleanRim;onsetPatch.drift=onsetPatch.dragged=onsetPatch.driveSlip=0
    onsetPatch.run=position.run+(position.spin-state.contactSpin)/Math.PI
    onsetPatch.phase=position.phase+state.contactSpin-position.spin
    contactHeight(onsetPatch)
    position.motionSample=true;position.spinTiming=timing
    treadPath(onsetPatch,position,distance,wheel)
  }
  function landingTread(position,wheel,speed,elapsed,rolling,slide,impact){
    if(speed*elapsed<.015)return
    const east=rolling*position.axisZ+slide*position.axisX
    const south=slide*position.axisZ-rolling*position.axisX
    const road=path.get(position.index)
    const along=east*road.rz-south*road.rx
    landingPatch.x=position.x-elapsed*east
    landingPatch.z=position.z-elapsed*south
    landingPatch.y=position.y-elapsed*(along*road.grade-road.bank*(east*road.rx+south*road.rz))
    const spin=position.spin+elapsed*(wheel.rotationRate||0)
    treadBoundary(position,landingPatch,position.station-elapsed*along,spin,position.time-elapsed,wheel,speed,true,0,false,impact)
  }
  const smoke=new T.Color(0xc5c8ca),water=new T.Color(0xd4dfe7),dust=new T.Color(0xbea47d),soil=new T.Color(0x997e55)
  const mud=new T.Color(0x745436),stone=new T.Color(0x978571),grass=new T.Color(0x797739)
  const muddyWater=new T.Color()
  const sparkHot=new T.Color(0xffefae),sparkCool=new T.Color(0xff671a),spark=new T.Vector3()
  const source=new T.Vector3(),drop=new T.Color(0xdce9f1),steam=new T.Color(0xe7eef4)
  const rubberChip=new T.Color(0x333337),carbonChip=new T.Color(0x4b5056),panelChip=new T.Color(),donorPaint=new T.Color()
  const barrierHeight=(concreteWall(path.track.id)||speedwayWall(path.track.id))?.469:.442
  const plankProbe={treadWidth:plankWidth,contactLength:plankLength}
  function hardSurface(here,station,side,speed){
    if(path.track.city)return true
    const road=wheelRoad(path,here,station,plankProbe)
    const edge=Math.abs(side)-(road.width??path.track.width)
    if(edge<1.4)return true
    roadProfile(plankProbe,path,road,edge,station,speed,side)
    return plankProbe.looseShare<.5
  }
  const burstSlots=(driverCount+3)*9
  const collisions=Array.from({length:driverCount},()=>({bursts:new Float64Array(burstSlots*3),strength:new Float32Array(burstSlots*3),grazes:new Float64Array(burstSlots)}))
  const sparkPairs=new Set()
  function clearForBurst(state,slot,birth,impact){
    return birth-state.bursts[slot]>=.09||impact>state.strength[slot]+.12
  }
  function collisionSlot(car,hit,side){
    const row=Math.round(hit.forward*2/car.length)+1,column=Math.round(hit.right*2/car.width)+1
    const identified=Number.isInteger(hit.otherId)&&hit.otherId>=0&&hit.otherId<driverCount
    const group=hit.wall?((hit.pose?.side??side)<0?1:2):identified?3+hit.otherId:0
    return group*9+3*row+column
  }
  function panelChanged(snapshot,recent,back,state){
    if(!snapshot.total)return false
    const previous=recent?.[recent.length-back-1]
    if(!previous||previous.contact.serial!==snapshot.contact.serial-1){
      return snapshot.contact.serial===1||state.damageSerial===snapshot.contact.serial-1&&snapshot.total>state.panelDamage
    }
    return snapshot.front>previous.front||snapshot.rear>previous.rear||snapshot.left>previous.left||snapshot.right>previous.right
  }
  function paintFragment(car,hit,ownColor,quench,rubberContact){
    if(!Number.isInteger(ownColor))return stone
    panelChip.setHex(ownColor)
    if(rubberContact)return panelChip
    const {paintColor,slideForward,slideRight}=hit
    if(!Number.isInteger(paintColor)||!Number.isFinite(slideForward+slideRight))return panelChip
    const flank=Math.abs(hit.right)>=car.width*.5-.002&&(Math.abs(hit.forward)<car.length*.5-.002||Math.abs(slideForward)>Math.abs(slideRight))
    const slide=Math.abs(flank?slideForward:slideRight)
    const transfer=T.MathUtils.smoothstep(hit.speed,.8,6)*T.MathUtils.smoothstep(slide,.35,3.6)*(.94-.38*quench)
    return panelChip.lerp(donorPaint.setHex(paintColor),transfer)
  }
  function superseded(car,damage,hit,slot,back,side,paintState,brushStrength=0){
    while(back>0){
      back--
      const snapshot=back?damage.priorContacts[damage.priorContacts.length-back]:damage
      const next=snapshot.contact
      if(next.clock!==hit.clock)break
      if(collisionSlot(car,next,side)!==slot)continue
      if(brushStrength&&next.speed<=2.4){
        const slide=frictionSpeed(next)
        if(slide>6&&grazeStrength(next.speed,slide)>brushStrength)return true
        continue
      }
      if(next.speed<=hit.speed)continue
      if(!paintState||panelChanged(snapshot,damage.priorContacts,back,paintState))return true
    }
    return false
  }
  function resetContact(state,body){
    state.body=body;state.serial=body?.damage.contact?.serial??0
    state.damageSerial=state.serial;state.panelDamage=body?.damage.total??0
    state.resetSerial=body?.resetSerial;state.distance=body?.distance;state.side=body?.side;state.inRange=null
    state.travelRate=body?Math.abs(body.speed/(body.scale||1)):0
    state.sideRate=Math.abs(body?.sideSpeed||0)
    state.grind=state.plank=0;state.wallSide=state.rubSide=0;state.plankActive=false
    state.bursts.fill(-Infinity)
    state.grazes.fill(-Infinity)
  }
  const wallTangent=new T.Vector2()
  function wallSegment(station,slide){
    const phase=station/path.step,knot=Math.round(phase)
    if(Math.abs(phase-knot)*path.step<1e-8)return slide<0?knot-1:knot
    return Math.floor(phase)
  }
  function continuousSlide(previous,current){
    return previous*current>0||Math.abs(previous)<1.2&&Math.abs(current)<1.2
  }
  function wallGrindRate(speed,station){
    if(!(speed>6))return 0
    const pulse=scrapePulse(station,path.track.length)
    return clamp((speed-6)/38)*pulse**2/(.82**2+(.11**2+.07**2)*.5)
  }
  function wallSource(station,side,height,index=Math.floor(station/path.step)){
    const ratio=clamp(station/path.step-index)
    const start=path.get(index),end=path.get(index+1)
    const field=side<0?'wallInsetLeft':'wallInsetRight'
    const inset=start[field]??0,nextInset=end[field]??0
    const first=side*((start.width??path.track.width)+5.45-inset)
    const last=side*((end.width??path.track.width)+5.45-nextInset)
    const startX=start.x+first*start.rx,startZ=start.z+first*start.rz
    const deltaX=end.x+last*end.rx-startX,deltaZ=end.z+last*end.rz-startZ
    wallTangent.set(deltaX,deltaZ).normalize()
    spark.set(startX+deltaX*ratio,
      (start.y-start.bank*first)*(1-ratio)+(end.y-end.bank*last)*ratio+height-.058,
      startZ+deltaZ*ratio)
    return paddedSpan(start,end,ratio,side)
  }
  const impactAxis=new T.Vector2(),impactRoad={}
  function vehicleSource(car,pose,reach,lateral){
    const sample=pose.station/path.step,index=Math.floor(sample)
    const point=sampleRoad(path,index,sample-index,impactRoad)
    const yaw=pose.yaw??point.yaw+pose.heading
    const cosine=Math.cos(pose.heading),sine=Math.sin(pose.heading)
    const along=reach*cosine-lateral*sine,across=reach*sine+lateral*cosine
    impactAxis.set(Math.sin(yaw),Math.cos(yaw))
    return vehicleImpactPoint(path,car,pose,point,along,across,spark)
  }
  function panelHeight(car,pose,forward,right,wall,paintRise){
    if(wall)return barrierContactHeight(car,pose,forward,right,barrierHeight)
    const belt=car.height*('PCGH'.includes(car.type)?.509:.574)
    const lift=.008+(pose.heave||0)+forward*(pose.pitch||0)+right*(pose.roll||0)
    const level=belt*.54+clamp(paintRise||0,-belt*.24,belt*.24)
    return Math.max(.05,lift+level)
  }
  function panelMaterial(car,pose,forward,right,height){
    const lift=.008+(pose.heave||0)+forward*(pose.pitch||0)+right*(pose.roll||0)
    return collisionComposite(car,forward,right,height-lift)
  }
  const patch=new T.Vector3()
  let outlet={}
  const jet={}
  function spinAt(start,end,progress,spinning){
    if(!spinning)return 0
    if(!start&&spinning<1)return progress<=1-spinning?0:end*(progress-(1-spinning))/spinning
    if(progress>=spinning)return end
    return start+(end-start)*progress/spinning
  }
  function slipAt(previous,progress){
    const tread=outlet.spinTiming==null?spinAt(previous.discharge,outlet.discharge,progress,outlet.spinning):
      rollingSpeedAt(previous.discharge,outlet.discharge,progress,outlet.spinTiming)
    const along=previous.hubSpeed+(outlet.hubSpeed-previous.hubSpeed)*progress
    const across=previous.slide+(outlet.slide-previous.slide)*progress
    return Math.hypot(along-tread,across)
  }
  function smokeProgress(previous,phase){
    if(!outlet.spinTiming)return phase
    const spin=rollingProgress(phase,outlet.spinTiming)
    const weight=Math.max(previous.locked,outlet.locked,previous.driveSmoke,outlet.driveSmoke)
    const sideways=Math.max(previous.sideSmoke,outlet.sideSmoke)
    return phase+(spin-phase)*weight*(1-sideways)
  }
  function waterEjection(rolling,sliding,squeeze,spin){
    return Math.max(rolling,squeeze*sliding,spin*.32)
  }
  function sampleJet(previous,lag){
    if(!lag)return outlet
    jet.axisX=outlet.axisX+(previous.axisX-outlet.axisX)*lag
    jet.axisZ=outlet.axisZ+(previous.axisZ-outlet.axisZ)*lag
    const axisLength=jet.axisX*jet.axisX+jet.axisZ*jet.axisZ
    if(axisLength<.99999){
      if(axisLength<.0001){
        const nearest=lag<.5?outlet:previous
        jet.axisX=nearest.axisX;jet.axisZ=nearest.axisZ
      }else{
        const inverse=1/Math.sqrt(axisLength)
        jet.axisX*=inverse;jet.axisZ*=inverse
      }
    }
    jet.grade=outlet.grade+(previous.grade-outlet.grade)*lag
    jet.bank=outlet.bank+(previous.bank-outlet.bank)*lag
    jet.discharge=spinAt(previous.discharge,outlet.discharge,1-lag,outlet.spinning)
    jet.release=outlet.release+(previous.release-outlet.release)*lag
    jet.locked=outlet.locked+(previous.locked-outlet.locked)*lag
    jet.driveSmoke=outlet.driveSmoke+(previous.driveSmoke-outlet.driveSmoke)*lag
    jet.sideSmoke=outlet.sideSmoke+(previous.sideSmoke-outlet.sideSmoke)*lag
    jet.quench=outlet.quench+(previous.quench-outlet.quench)*lag
    jet.churn=outlet.churn+(previous.churn-outlet.churn)*lag
    jet.silt=outlet.silt+(previous.silt-outlet.silt)*lag
    jet.soilLoad=outlet.soilLoad+(previous.soilLoad-outlet.soilLoad)*lag
    jet.slide=outlet.slide+(previous.slide-outlet.slide)*lag
    jet.rollingSpeed=outlet.rollingSpeed+(previous.rollingSpeed-outlet.rollingSpeed)*lag
    jet.tread=spinAt(previous.tread,outlet.tread,1-lag,outlet.spinning)
    const rolling=jet.rollingSpeed*jet.discharge<0?0:Math.abs(jet.rollingSpeed)
    jet.spin=clamp((Math.abs(jet.discharge)-rolling-1.4)/10)
    const speed=Math.hypot(jet.rollingSpeed,jet.slide)
    jet.squeeze=clamp(1-Math.abs(jet.discharge)/Math.max(speed,1.9))
    jet.contactLength=outlet.contactLength+(previous.contactLength-outlet.contactLength)*lag
    jet.rollingRadius=outlet.rollingRadius+(previous.rollingRadius-outlet.rollingRadius)*lag
    jet.crest=outlet.crest+(previous.crest-outlet.crest)*lag
    jet.pace=outlet.pace+(previous.pace-outlet.pace)*lag
    const discharge=waterEjection(clamp((speed-2)/20),clamp((speed-1.9)/6),jet.squeeze,jet.spin)
    jet.throwStrength=Math.min(outlet.throwStrength+(previous.throwStrength-outlet.throwStrength)*lag,discharge/.32)
    jet.wake=outlet.wake+(previous.wake-outlet.wake)*lag
    jet.rollup=outlet.rollup+(previous.rollup-outlet.rollup)*lag
    jet.mistGain=outlet.mistGain+(previous.mistGain-outlet.mistGain)*lag
    jet.washGain=outlet.washGain+(previous.washGain-outlet.washGain)*lag
    return jet
  }
  const wheels=Array.from({length:driverCount*4},()=>({previous:{},next:{},disc:{active:false},contact:new T.Vector3(),patch:new T.Vector3(),margin:0,drainage:0,dustyShare:0,rolling:false,surfaceKind:null,active:false,vapor:0,mud:0,drops:0,grit:0,dirt:0,braking:0,depth:0,mistRate:0,dropRate:0,airTime:0}))
  function waterLag(fraction,start,end){
    fraction=clamp(fraction)
    if(!fraction||start===end)return fraction
    const local=Math.sqrt((1-fraction)*end*end+fraction*start*start)
    return fraction*(start+end)/(end+local)
  }
  function emissionLag(remaining,total,first,last,profile,steps,elapsed){
    if(!total)return 0
    if(!steps)return waterLag(remaining/total,first,last)
    let pending=Math.min(total,remaining)*steps/elapsed
    for(let index=steps;index>0;index--){
      const start=profile[index-1],end=profile[index],amount=(start+end)*.5
      if(amount>0&&pending<=amount+1e-8)return (steps-index+waterLag(pending/amount,start,end))/steps
      pending-=amount
    }
    return 1
  }
  function spinDuration(turns,radius,dt,start,end){
    if(!dt)return 0
    if(!!start===!!end)return 1
    return clamp(turns*4*Math.PI*radius/(dt*(start+end)))
  }
  function reversalAngle(start,end,split,dt,radius){
    return (Math.abs(start)*split+Math.abs(end)*(1-split))*dt/(2*radius)
  }
  function reversalLag(fraction,split){
    if(fraction<=0||fraction>=1)return clamp(fraction)
    const last=1-split
    const share=last*last/(split*split+last*last)
    if(fraction<share)return last*(1-Math.sqrt(1-fraction/share))
    return last+split*Math.sqrt((fraction-share)/(1-share))
  }
  function lossLag(fraction,decay,loss){
    return decay>1e-6?clamp(1+Math.log1p(-(1-fraction)*loss)/decay):fraction
  }
  const waterProfile=new Float64Array(17),waterExposure=new Float64Array(17)
  function tunnelProfile(start,end,acrossSteps,before,after){
    if(!acrossSteps&&before===after)return 0
    const boundary=(before===1)!==(after===1)||(before===0)!==(after===0)
    if(!acrossSteps&&!boundary)return 0
    const count=acrossSteps||Math.min(16,Math.max(2,Math.ceil(Math.abs(end-start)/.5)))
    const first=(1-before)*(acrossSteps?carryProfile[0]:1)
    const last=(1-after)*(acrossSteps?carryProfile[count]:1)
    waterProfile[0]=0;waterProfile[count]=1
    waterExposure[0]=waterExposure[count]=1
    for(let index=1;index<count;index++){
      const cover=shelter(path.track,start+(end-start)*index/count)
      const exposed=(1-cover)*(acrossSteps?carryProfile[index]:1)
      waterProfile[index]=first===last?index/count:clamp((exposed-first)/(last-first))
      waterExposure[index]=1
    }
    return count
  }
  function meanFlow(start,end,count){
    if(!count)return (start+end)*.5
    let total=(start+end)*.5
    for(let index=1;index<count;index++)total+=(start+(end-start)*waterProfile[index])*waterExposure[index]
    return total/count
  }
  function flowLag(fraction,start,end,count,mean=meanFlow(start,end,count)){
    if(!count)return waterLag(fraction,start,end)
    let remaining=clamp(fraction)*mean*count,last=end
    for(let index=count-1;index>=0;index--){
      const first=(start+(end-start)*waterProfile[index])*waterExposure[index],amount=(first+last)*.5
      if(amount>0&&remaining<=amount)return (count-index-1+waterLag(remaining/amount,first,last))/count
      remaining-=amount;last=first
    }
    return 1
  }
  function depthAt(previous,depth,progress,count){
    if(progress>=1)return depth
    if(progress<=0)return previous
    if(count){
      const phase=progress*count,index=Math.min(count-1,Math.floor(phase))
      const first=(previous+(depth-previous)*waterProfile[index])*waterExposure[index]
      const last=(previous+(depth-previous)*waterProfile[index+1])*waterExposure[index+1]
      return first+(last-first)*(phase-index)
    }
    return previous+(depth-previous)*progress
  }
  function poolAt(state,depth,lag,count=0){
    return clamp((depthAt(state.depth,depth,1-lag,count)-poolDepth)/1.45)
  }
  function poolEntry(state,depth,count,linked){
    if(!linked){state.inPool=depth>=poolDepth;return -1}
    let entry=-1,previous=state.depth
    const steps=count||1
    for(let step=1;step<=steps;step++){
      const current=depthAt(state.depth,depth,step/steps,count)
      if(current<=poolExitDepth)state.inPool=false
      else if(current>=poolDepth&&!state.inPool){
        state.inPool=true
        if(previous<poolDepth)entry=1-(step-1+(poolDepth-previous)/(current-previous))/steps
      }
      previous=current
    }
    return entry
  }
  const carryProbe={},carryProfile=new Float64Array(17),carryGravel=new Float64Array(17),carryWater=new Float64Array(17)
  const smokeProfile=new Float64Array(17),smokeFlow=new Float64Array(17)
  function surfaceSample(position,state,station,progress){
    const along=state.station+(station-state.station)*progress
    const phase=along/path.step,index=Math.floor(phase),part=phase-index
    const first=path.get(index),next=path.get(index+1)
    const east=state.contact.x+(position.x-state.contact.x)*progress
    const south=state.contact.z+(position.z-state.contact.z)*progress
    const across=(east-first.x-(next.x-first.x)*part)*(first.rx+(next.rx-first.rx)*part)
      +(south-first.z-(next.z-first.z)*part)*(first.rz+(next.rz-first.rz)*part)
    const road=wheelRoad(path,first,along,carryProbe)
    const edge=Math.abs(across)-(road.width??path.track.width)
    if(edge<-carryProbe.treadWidth*.5){carryProbe.paverShare=carryProbe.gravelShare=0;return 1}
    const axisX=state.patch.x+(patch.x-state.patch.x)*progress,axisZ=state.patch.z+(patch.z-state.patch.z)*progress
    effectProfile(carryProbe,path,road,edge,along,across,east,south,axisX,axisZ)
    return clamp(1-(carryProbe.looseShare||0))
  }
  function carrySurface(position,state,station,wheel,hardShare,gravelShare){
    const distance=Math.hypot(position.x-state.contact.x,position.z-state.contact.z)
    const count=Math.min(16,Math.max(2,Math.ceil(distance/.36)))
    carryProfile[0]=state.hardShare;carryProfile[count]=hardShare
    carryGravel[0]=state.contactGravel;carryGravel[count]=gravelShare
    carryProbe.treadWidth=wheel.treadWidth;carryProbe.contactLength=wheel.contactLength
    for(let sample=1;sample<count;sample++){
      carryProfile[sample]=surfaceSample(position,state,station,sample/count)
      carryGravel[sample]=clamp(carryProbe.gravelShare||0,0,1-carryProfile[sample])
      carryWater[sample]=clamp(carryProfile[sample]-.65*carryProbe.paverShare)
      smokeProfile[sample]=clamp(carryProfile[sample]-carryProbe.paverShare)
    }
    return count
  }
  function particleSource(position,state,lag){
    if(!position.heightReady){
      position.y=roadHeight(position.index,position.x,position.z,position.y)
      position.heightReady=true
    }
    if(lag&&!state.heightReady){
      const point=state.contact
      point.y=roadHeight(state.contactIndex,point.x,point.z,point.y)
      state.heightReady=true
    }
    source.lerpVectors(position,state.contact,lag)
  }
  function patchSource(position,state,lag,edge,previousEdge){
    particleSource(position,state,lag)
    if(edge)source.addScaledVector(patch,edge*(1-lag))
    if(lag&&previousEdge)source.addScaledVector(state.patch,previousEdge*lag)
  }
  function jetSegment(state,station,index,lag,offsetSource=false){
    const crossing=lag&&index!==state.contactIndex
    if(!crossing&&!offsetSource)return index
    const segment=crossing?Math.floor((station+(state.station-station)*lag)/path.step):index
    source.y=roadHeight(segment,source.x,source.z,source.y)
    return segment
  }
  function groundDischarge(sample){
    const slide=clamp((Math.abs(sample.rollingSpeed)-Math.abs(sample.discharge))/Math.max(1,Math.abs(sample.rollingSpeed)))
    return sample.discharge+(sample.rollingSpeed-sample.discharge)*slide*.42
  }
  function waterFace(sample,sideSign){
    const drift=clamp((Math.abs(sample.slide)-.8)/(5+.18*Math.abs(sample.rollingSpeed)))
    if(drift&&Math.random()<drift*.82)return -Math.sign(sample.slide)
    return sample.squeeze&&Math.random()<sample.squeeze*.5?-sideSign:sideSign
  }
  function shoulderSide(state,outside,lag){
    if(!lag||state.outside===outside||!state.outside)return outside
    return lag>1-outlet.shoulderChange?state.outside:outside
  }
  function waterSource(position,state,sample,lag,drainage,span,face,rotating,acrossSteps,outside,station){
    const edge=face*(.36+.64*Math.random())
    if(acrossSteps){
      const width=lag?surfaceSample(position,state,station,1-lag):span
      if(!width)return false
      const at=edge*width-shoulderSide(state,outside,lag)*(1-width)
      patchSource(position,state,lag,at,at)
    }else patchSource(position,state,lag,drainage+edge*span,state.drainage+edge*(1-state.dustyShare))
    const wetStation=outlet.tunnelEdge?outlet.waterStation+(outlet.previousStation-outlet.waterStation)*lag:0
    if(!rotating){
      const direction=clamp(groundDischarge(sample)/2,-1,1)
      const along=sample.contactLength*direction*(sample.squeeze-.5)*(.6+.4*Math.random())
      source.x+=along*sample.axisZ;source.z-=along*sample.axisX
      source.y+=along*sample.grade
    }
    const nearShoulder=!path.track.city&&(acrossSteps||span<1||lag&&state.hardShare<1)
    if(nearShoulder||outlet.tunnelEdge){
      const location=lag?station+(state.station-station)*lag:station
      const centerEast=lag?position.x+(state.contact.x-position.x)*lag:position.x
      const centerSouth=lag?position.z+(state.contact.z-position.z)*lag:position.z
      const segment=Math.floor(location/path.step),point=path.get(segment),end=path.get(segment+1)
      const blend=location/path.step-segment
      const nextStation=location+(source.x-centerEast)*(point.rz+(end.rz-point.rz)*blend)
        -(source.z-centerSouth)*(point.rx+(end.rx-point.rx)*blend)
      const phase=nextStation/path.step,index=Math.floor(phase),part=phase-index
      const first=path.get(index),next=path.get(index+1)
      const across=(source.x-first.x-(next.x-first.x)*part)*(first.rx+(next.rx-first.rx)*part)
        +(source.z-first.z-(next.z-first.z)*part)*(first.rz+(next.rz-first.rz)*part)
      if(outlet.tunnelEdge){
        if(shelter(path.track,wetStation+(nextStation-location),across)>=1)return false
        if(!nearShoulder)return true
      }
      const road=wheelRoad(path,first,nextStation,carryProbe)
      const distance=Math.abs(across)-(road.width??path.track.width)
      if(distance>0){
        effectProfile(carryProbe,path,road,distance,nextStation,across,source.x,source.z,sample.axisX,sample.axisZ)
        if(carryProbe.looseShare>=.5)return false
      }
    }
    return true
  }
  function treadDrop(segment,birth,sample,face,angle,height,hubLift){
    const airborne=hubLift!==undefined
    const along=(sample.rollingSpeed-sample.discharge*Math.cos(angle))*(airborne?.15:.076)
    const spread=face*(.33+Math.random()*1.31)+sample.slide*(airborne?.15:-.11)
    const rise=Math.min(4.25,Math.abs(sample.discharge)*(.055+Math.random()*.06))*Math.sin(angle)+(hubLift??0)
    debris(segment,source,birth,along*sample.axisZ+spread*sample.axisX,rise,spread*sample.axisZ-along*sample.axisX,
      along*sample.grade+spread*sample.bank,.008+Math.random()*.007,drop,.38+Math.random()*.21,.011,false,height)
  }
  function treadSource(position,state,station,index,lag,sample,angle,discharge,flushed=false){
    const back=sample.rollingRadius*Math.sin(angle)*Math.sign(discharge)
    const hub=position.hubY+(lag?(state.hubY-position.hubY)*lag:0)
    const bankOffset=(source.x-position.x-(lag?(state.contact.x-position.x)*lag:0))*sample.axisX+
      (source.z-position.z-(lag?(state.contact.z-position.z)*lag:0))*sample.axisZ
    source.x-=back*sample.axisZ;source.z+=back*sample.axisX
    const segment=jetSegment(state,station,index,lag,true)
    const absoluteHeight=hub-sample.rollingRadius*Math.cos(angle)-back*sample.grade+bankOffset*sample.bank
    const floor=roadHeight(segment,source.x,source.z,source.y-back*sample.grade+bankOffset*sample.bank)
    const height=flushed?Math.max(.026,absoluteHeight-floor):absoluteHeight-floor
    if(height<=.02)return 0
    source.y=floor+height-.058
    source.segment=segment
    return height
  }
  function rotatingDrop(position,state,station,index,lag,sample,face,birth){
    const angle=.88+Math.random()*1.12
    const height=treadSource(position,state,station,index,lag,sample,angle,sample.discharge)
    if(height)treadDrop(source.segment,birth,sample,face,angle,height)
  }
  function collectSoil(state,pickup,stoneShare,span,outside){
    const stoneMass=pickup*stoneShare,grassMass=pickup*(1-stoneShare)
    state.stoneCarry=state.stoneCarry*(1-pickup)+stoneMass
    state.grassCarry=state.grassCarry*(1-pickup)+grassMass
    const margin=outside*(1-span)
    if(stoneMass){
      const ratio=stoneMass/state.stoneCarry
      state.stoneMargin=(state.stoneMargin??0)*(1-ratio)+margin*ratio
      state.stoneSpan=(state.stoneSpan??0)*(1-ratio)+span*ratio
    }
    if(grassMass){
      const ratio=grassMass/state.grassCarry
      state.grassMargin=(state.grassMargin??0)*(1-ratio)+margin*ratio
      state.grassSpan=(state.grassSpan??0)*(1-ratio)+span*ratio
    }
  }
  function wetContact(margin,span,paved,outside){
    if(!span||!paved||paved>=1)return paved
    return clamp((2*paved-1-margin*outside+span)/(2*span))
  }
  function carriedEdge(state,stoneChip,paved=1,outside=1){
    const margin=stoneChip?state.stoneMargin:state.grassMargin
    const span=stoneChip?state.stoneSpan:state.grassSpan
    const overlap=wetContact(margin,span,paved,outside)
    return (margin??0)+(Math.random()*2*overlap-1)*(span??1)*outside
  }
  function carriedChip(segment,birth,sample,sideSign,angle,height,stoneChip,moisture,flushed,hubLift){
    const clumped=!stoneChip&&Math.random()<moisture
    const looseBlade=!stoneChip&&!clumped
    const discharge=flushed?sample.rollingSpeed:sample.discharge
    const inheritance=looseBlade?.09:stoneChip?.28:.16
    const tangential=discharge*Math.cos(angle)
    const drag=hubLift===undefined?tangential*(.04+.09*Math.random())*(looseBlade?.58:1):(tangential-sample.rollingSpeed)*inheritance
    const spread=(Math.random()-.38)*sideSign*(looseBlade?3.2:2.3)+sample.slide*(hubLift===undefined?-.1:inheritance)
    const rise=((flushed?.16:.42)+Math.min(1.85,Math.abs(discharge)*.064)*Math.sin(angle))*(looseBlade?1.22:clumped?.74:1)+(hubLift??0)
    const color=stoneChip?stone:clumped?mud:grass
    const size=stoneChip?.009+Math.random()*.016:.014+Math.random()*.018
    debris(segment,source,birth,spread*sample.axisX-drag*sample.axisZ,rise,spread*sample.axisZ+drag*sample.axisX,
      spread*sample.bank-drag*sample.grade,size,color,looseBlade?.64:.78,0,stoneChip&&(!moisture||Math.random()>moisture),height)
  }
  function groundChip(state,station,index,lag,sideSign,time,dt,wet,ground,looseStone,shedding){
    const sample=sampleJet(state.jet,lag)
    const speedScale=clamp(Math.hypot(sample.slide,sample.discharge,sample.rollingSpeed*.55)/20)
    const spread=(Math.random()-.36)*sideSign*2.65*(.36+.64*speedScale)-sample.slide*.13
    const drag=groundDischarge(sample)*(.05+Math.random()*.15)
    const rise=(.85+Math.random()*(ground?(looseStone?2.62:1.89)+sample.churn*.88:1.54))*(.32+.68*speedScale)
    const color=shedding?mud:!ground||looseStone?stone:wet?mud:Math.random()<0.57?grass:mud
    const segment=jetSegment(state,station,index,lag,true)
    debris(segment,source,time-lag*dt,spread*sample.axisX-drag*sample.axisZ,rise,spread*sample.axisZ+drag*sample.axisX,spread*sample.bank-drag*sample.grade,
      0.012+Math.random()*0.029,color,0.78,0,!wet&&color===stone)
  }
  const smokeProbe={}
  function smokeSource(state,station,wheel,sample,lag,landing,age,sourceShoulder){
    const span=sample.contactLength*.5
    const travel=clamp(sample.rollingSpeed/Math.max(1,Math.abs(sample.slide)),-1,1)
    const direction=travel+(Math.sign(sample.discharge)-travel)*sample.driveSmoke
    const seed=Math.random()
    const trail=-direction*(1-(1-seed)*(1-.55*sample.driveSmoke))
    const reach=span*(trail+(2*seed-1-trail)*landing)
    source.x+=reach*sample.axisZ;source.z-=reach*sample.axisX
    const location=lag?station+(state.station-station)*lag:station
    const road=path.get(Math.floor(location/path.step))
    const along=road.rz*sample.axisZ+road.rx*sample.axisX
    const lateral=road.rz*sample.axisX-road.rx*sample.axisZ
    const local=location+(reach-age*sample.rollingSpeed)*along+(sourceShoulder-age*sample.slide)*lateral
    const phase=local/path.step,index=Math.floor(phase),first=path.get(index),next=path.get(index+1)
    const part=phase-index
    const across=(source.x-first.x-(next.x-first.x)*part)*(first.rx+(next.rx-first.rx)*part)
      +(source.z-first.z-(next.z-first.z)*part)*(first.rz+(next.rz-first.rz)*part)
    if(Math.abs(across)>Math.min(first.width??path.track.width,next.width??path.track.width)){
      const surface=wheelRoad(path,first,local,smokeProbe)
      const distance=Math.abs(across)-(surface.width??path.track.width)
      smokeProbe.treadWidth=wheel.treadWidth;smokeProbe.contactLength=sample.contactLength
      effectProfile(smokeProbe,path,surface,distance,local,across,source.x,source.z,sample.axisX,sample.axisZ)
      if(smokeProbe.looseShare+smokeProbe.paverShare>=.5)return null
    }
    source.y=roadHeight(index,source.x,source.z,source.y+reach*sample.grade)
    return first
  }
  function tyreSmoke(state,position,wheel,station,linked,dt,rate,burn,rival,landing,span,outside,steps,cleanStart,contactTime){
    const center=-outside*(1-span)
    const bias=clamp(-Math.sign(wheel.offset)*(wheel.shoulderBias||0)-Math.sign(outlet.slide)*outlet.sideSmoke*.42,-.95,.95)
    const pressure=-Math.sign(wheel.offset)*(wheel.shoulderBias||0)*.75
    const previousRate=linked?state.smokeRate*state.smokeSpan*(1+state.smokePressure*state.smokeCenter):0
    const shoulderLoad=1+pressure*center
    const currentRate=rate*span*shoulderLoad
    landing=clamp(landing*shoulderLoad)
    if(!linked)state.smokeCount=0
    if(currentRate||previousRate||landing||steps&&rate){
      const onsetTiming=cleanStart?state.onsetTiming:0
      const onsetSpan=onsetTiming?dt:Math.min(dt,.05)
      const onsetTail=cleanStart&&onsetTiming<0?-onsetTiming*onsetSpan:0
      const onsetTime=landing?contactTime:cleanStart?onsetSpan*(.5-.5*onsetTiming):Math.min(dt,Math.max(1/120,Math.min(.025,dt*.5)))
      let amount=linked?dt*(previousRate+currentRate)*.5:onsetTime*currentRate
      const previous=state.jet
      const turning=linked&&(outlet.sideSmoke||previous.sideSmoke)&&previous.slide*outlet.slide<0
      const reversing=linked&&outlet.spinTiming!=null&&previous.discharge*outlet.discharge<0
      const braking=linked&&(previous.locked||outlet.locked||previous.driveSmoke||outlet.driveSmoke)&&
        (outlet.spinning<1||Math.abs(outlet.spinTiming)>.12||(previous.discharge-previous.hubSpeed)*(outlet.discharge-outlet.hubSpeed)<0)
      const stopping=linked&&previousRate&&!currentRate&&Math.hypot(outlet.rollingSpeed,outlet.slide)<1.9
      const resample=turning||braking||stopping||reversing
      const flowSteps=steps||(resample?8:0)
      if(flowSteps){
        const initial=linked&&resample?slipAt(previous,0):0
        const final=linked&&resample?slipAt(previous,1):0
        if(steps){smokeProfile[0]=state.smokeSpan;smokeProfile[steps]=span}
        smokeFlow[0]=previousRate;smokeFlow[flowSteps]=currentRate
        let sum=(previousRate+currentRate)*.5
        for(let sample=1;sample<flowSteps;sample++){
          const phase=sample/flowSteps
          const width=steps?smokeProfile[sample]:state.smokeSpan+(span-state.smokeSpan)*phase
          const midpoint=width<1?-shoulderSide(state,outside,1-phase)*(1-width):0
          const weight=1+midpoint*(state.smokePressure+(pressure-state.smokePressure)*phase)
          const progress=braking||reversing?smokeProgress(previous,phase):phase
          const expected=initial+(final-initial)*progress
          const measured=resample?slipAt(previous,phase):0
          const recovery=resample&&expected>0?clamp(measured/expected):1
          smokeFlow[sample]=(state.smokeRate+(rate-state.smokeRate)*progress)*width*weight*recovery
          if(stopping&&initial>1.4)smokeFlow[sample]*=clamp((measured-1.4)/Math.min(2.4,initial-1.4))
          else if(reversing&&measured<2.4)smokeFlow[sample]*=clamp((measured-.6)/1.8)
          sum+=smokeFlow[sample]
        }
        amount=sum*dt/flowSteps
      }
      const burst=landing*(rival?2:4)*scale
      state.smokeCount+=amount+burst
      const ending=amount>0&&!currentRate
      const flush=ending||burst||cleanStart&&state.slipOnset
      while(state.smokeCount>=1||flush&&state.smokeCount>.12){
        const fraction=Math.min(1,state.smokeCount)
        state.smokeCount-=fraction
        const impact=burst?clamp((state.smokeCount+fraction-amount)/fraction):0
        const currentShare=Math.min(fraction*(1-impact),Math.max(0,amount-state.smokeCount))
        const remaining=burst?Math.min(amount,state.smokeCount+currentShare*.5):
          fraction<1?currentShare*(1-.5*currentShare/fraction):state.smokeCount
        const lag=linked?emissionLag(remaining,amount,previousRate,currentRate,smokeFlow,flowSteps,dt):0
        let localSpan=span
        if(steps&&amount){
          const phase=(1-lag)*steps,index=Math.min(steps-1,Math.floor(phase))
          localSpan=smokeProfile[index]+(smokeProfile[index+1]-smokeProfile[index])*(phase-index)
          if(!localSpan)continue
        }
        const trailAge=linked?lag*dt:!currentRate?0:cleanStart&&remaining>onsetTail*currentRate?
          onsetTail+2*(onsetTime-onsetTail)*waterLag((remaining-onsetTail*currentRate)/(amount-onsetTail*currentRate),0,currentRate):Math.min(onsetTime,remaining/currentRate)
        const age=trailAge+(onsetTime-trailAge)*impact
        const offset=cleanStart?age/dt:lag
        const sequence=lag&&(braking||reversing)?1-smokeProgress(previous,1-lag):lag
        const heat=sequence?burn+(state.smokeHeat-burn)*sequence:burn
        const energy=heat+Math.max(0,landing-heat)*impact
        const lateral=Math.random()*2-1
        const localBias=lag?bias+(state.smokeBias-bias)*lag:bias
        const weighted=lateral+.5*(steps?localBias*localSpan:bias*span)*(1-lateral*lateral)
        const edge=steps?localSpan*weighted-shoulderSide(state,outside,lag)*(1-localSpan):center+span*weighted
        const previousEdge=lag&&!steps?state.smokeCenter+state.smokeSpan*(lateral+.5*state.smokeBias*state.smokeSpan*(1-lateral*lateral)):edge
        patchSource(position,state,offset,edge,previousEdge)
        let sample=sampleJet(state.jet,lag)
        if(cleanStart&&offset&&state.slipOnset){
          sample=Object.assign(jet,outlet)
          const progress=rollingProgress(1-offset,onsetTiming)
          const axisX=outlet.axisX+(state.cleanAxisX-outlet.axisX)*offset
          const axisZ=outlet.axisZ+(state.cleanAxisZ-outlet.axisZ)*offset
          const length=Math.hypot(axisX,axisZ)
          if(length>.01){sample.axisX=axisX/length;sample.axisZ=axisZ/length}
          sample.rollingSpeed+=(state.cleanRolling-sample.rollingSpeed)*offset
          sample.slide+=(state.cleanSlide-sample.slide)*offset
          sample.discharge=state.cleanRim+(outlet.discharge-state.cleanRim)*progress
          sample.locked*=progress;sample.driveSmoke*=progress
          sample.release=sample.rollingSpeed+(outlet.release-outlet.rollingSpeed)*progress
        }else if(lag&&outlet.spinTiming!=null){
          const discharge=rollingSpeedAt(previous.discharge,outlet.discharge,1-lag,outlet.spinTiming)
          sample.locked=outlet.locked+(previous.locked-outlet.locked)*sequence
          sample.driveSmoke=outlet.driveSmoke+(previous.driveSmoke-outlet.driveSmoke)*sequence
          const released=outlet.release+(previous.release-outlet.release)*sequence
          const interpolated=outlet.discharge+(previous.discharge-outlet.discharge)*sequence
          sample.release=released+(discharge-interpolated)*Math.max(sample.locked,sample.driveSmoke)
          sample.discharge=discharge
        }
        if(landing&&age){
          source.x-=age*(sample.rollingSpeed*sample.axisZ+sample.slide*sample.axisX)
          source.z-=age*(sample.slide*sample.axisZ-sample.rollingSpeed*sample.axisX)
          source.y-=age*(sample.rollingSpeed*sample.grade+sample.slide*sample.bank)
        }
        const sourceShoulder=(edge+(previousEdge-edge)*offset)*wheel.treadWidth*.46
        const road=smokeSource(state,station,wheel,sample,offset,impact,landing?age:0,sourceShoulder)
        if(!road)continue
        const drive=sample.driveSmoke,drift=sample.sideSmoke
        const face=sample.locked&&Math.random()<sample.locked?Math.sign(weighted):Math.sign(wheel.offset)
        const spread=face*(.32+Math.random()*1.37+sample.locked*.39)-sample.slide*(.047+.125*drift)
        const drag=(.012+Math.random()*.073)*sample.release+.048*drive*sample.discharge
        const lift=(.48+Math.random()*.87+energy*.62)*(1+.27*drive-.24*sample.locked)
        const alpha=(.128+energy*.147)*(rival?.75:1)*(1-.53*sample.quench)*fraction*(1+.11*drive-.13*drift)
        const lifetime=(.78+energy*.37+Math.random()*.39+.21*drive-.17*sample.locked)*(1-.55*sample.quench)
        spray.emit(source,time-age,spread*sample.axisX-drag*sample.axisZ,lift-drag*sample.grade+spread*sample.bank,
          spread*sample.axisZ+drag*sample.axisX,lifetime,.46+Math.random()*.44+.14*drift,smoke,alpha,0,0,0,false,road,.067,false,true)
      }
    }
    state.smokeRate=rate;state.smokeHeat=burn
    state.smokeCenter=center;state.smokeSpan=span;state.smokeBias=bias;state.smokePressure=pressure
    if(!currentRate)state.smokeCount=0
  }
  function discEvaporation(state,wheel,linked,elapsed,rinse,groundShare){
    const temperature=wheel.brakeTemp||0
    const film=wheel.rotorFilm>.0001?clamp(wheel.rotorFilm):0
    const previousFilm=linked?state.rotorFilm:0
    state.rotorFilm=film
    const previous=linked?state.discWater:0
    if(temperature<=100||!previous&&!rinse&&previousFilm<=film){
      state.discWater=state.landingSteam=0
      return 0
    }
    const boiling=clamp((temperature-100)/95)
    const drying=clamp((temperature-60)/100)*3.1
    const sweep=clamp((wheel.brakeHeat||0)/(wheel.staticLoad*12))*14
    const speed=Math.abs(wheel.rollingSpeed||0)
    const loss=.08+speed*.019+drying+sweep
    const evaporated=Math.max(0,previousFilm-film)*drying/loss
    const exchange=rinse+loss
    const contact=groundShare<1?previous*Math.exp(-elapsed*(1-groundShare)*loss):previous
    const stored=contact+(rinse/exchange-contact)*-Math.expm1(-elapsed*groundShare*exchange)
    if(groundShare<1)state.landingSteam=Math.min(state.residual,boiling*clamp(contact+3*evaporated/elapsed))
    state.discWater=stored>.002?stored:0
    return boiling*clamp(evaporated*3/elapsed+(contact+stored)*.5)
  }
  const steamFlow=new Float64Array(33),steamTime=new Float64Array(33)
  function steamInterval(index,end,firstSpray,lastSpray,firstFilm,lastFilm){
    const first=firstSpray-firstFilm,last=lastSpray-lastFilm
    if(first*last<0){
      const split=first/(first-last)
      steamTime[index+1]=steamTime[index]+(end-steamTime[index])*split
      steamFlow[++index]=firstFilm+(lastFilm-firstFilm)*split
    }
    steamTime[++index]=end
    steamFlow[index]=Math.max(lastSpray,lastFilm)
    return index
  }
  function steamLag(amount,count){
    for(let index=count;index>0;index--){
      const start=steamFlow[index-1],end=steamFlow[index]
      const duration=steamTime[index]-steamTime[index-1]
      const emitted=(start+end)*.5*duration
      if(emitted&&amount<=emitted+1e-8)return 1-steamTime[index]+duration*waterLag(amount/emitted,start,end)
      amount-=emitted
    }
    return 1
  }
  function rinseDuration(before,depth,segments){
    if(!segments)return (depth-.45)/(depth-before)
    let previous=before
    for(let index=1;index<=segments;index++){
      const current=depthAt(before,depth,index/segments,segments)
      if(current>.45)return (segments-index+(current-.45)/(current-previous))/segments
      previous=current
    }
    return 1
  }
  function discPose(disc,position,hubY,station,sample){
    disc.axisX=sample.axisX;disc.axisZ=sample.axisZ;disc.grade=sample.grade;disc.bank=sample.bank
    disc.discharge=sample.discharge;disc.slide=sample.slide;disc.rollingSpeed=sample.rollingSpeed
    disc.x=position.x;disc.z=position.z;disc.hubY=hubY;disc.station=station
  }
  function discSteam(disc,wheel,position,station,sample,dt,visibility,direct=0,feed=0,flux=0,segments=0,groundShare=1){
    const linked=disc.active
    const elapsed=linked?dt:Math.min(dt*groundShare,1/120)
    const pickup=direct*clamp(flux/3)*6
    const landing=linked&&groundShare<1
    if(linked&&(wheel.airborne||!wheel.load)){
      disc.pickup=disc.direct=disc.rinse=0
      disc.rate=disc.reserve
    }
    const rinseRate=landing?pickup*.5:linked?meanFlow(disc.pickup,pickup,segments):pickup
    const residual=discEvaporation(disc,wheel,linked,elapsed,rinseRate,linked?groundShare:1)
    const boiling=Math.max(direct,residual)
    const rinse=feed*direct*14,reserve=visibility*residual*11
    const rate=Math.max(rinse,reserve),before=linked?disc.rate:rate
    let mean=(before+rate)*.5,count=0
    steamFlow[0]=before
    if(landing){
      const atLanding=visibility*disc.landingSteam*11
      steamFlow[0]=disc.reserve
      steamFlow[1]=atLanding;steamTime[1]=1-groundShare
      count=steamInterval(1,1,0,rinse,atLanding,reserve)
    }else if(linked&&(segments||(disc.rinse-disc.reserve)*(rinse-reserve)<0)){
      let previousSpray=disc.rinse,previousFilm=disc.reserve
      for(let index=1;index<segments;index++){
        const spray=(disc.rinse+(rinse-disc.rinse)*waterProfile[index])*waterExposure[index]
        const stored=disc.reserve+(reserve-disc.reserve)*index/segments
        count=steamInterval(count,index/segments,previousSpray,spray,previousFilm,stored)
        previousSpray=spray;previousFilm=stored
      }
      count=steamInterval(count,1,previousSpray,rinse,previousFilm,reserve)
    }
    if(count){
      mean=0
      for(let index=1;index<=count;index++)mean+=(steamFlow[index-1]+steamFlow[index])*.5*(steamTime[index]-steamTime[index-1])
    }
    const evaporation=elapsed*mean
    disc.pending=(linked?disc.pending:0)+evaporation
    const threshold=rate?clamp(rate*.32,.24,1):before?.08:1
    while(disc.pending>=threshold){
      const fraction=Math.min(1,disc.pending)
      disc.pending-=fraction
      const remaining=fraction<1?Math.min(evaporation,fraction)*.5:disc.pending
      const lag=linked&&evaporation?count?steamLag(Math.min(remaining/elapsed,mean),count):waterLag(remaining/evaporation,before,rate):0
      const contactHeat=landing?direct*clamp(1-lag/groundShare):lag?depthAt(disc.direct,direct,1-lag,segments):direct
      let storedHeat=lag?residual+(disc.residual-residual)*lag:residual
      if(landing)storedHeat=lag<=groundShare?residual+(disc.landingSteam-residual)*lag/groundShare:
        disc.landingSteam+(disc.residual-disc.landingSteam)*(lag-groundShare)/(1-groundShare)
      const heat=lag?Math.max(contactHeat,storedHeat):boiling
      const rolling=lag?sample.rollingSpeed+(disc.rollingSpeed-sample.rollingSpeed)*lag:sample.rollingSpeed
      const slide=lag?sample.slide+(disc.slide-sample.slide)*lag:sample.slide
      const rotation=clamp(Math.abs(lag?sample.discharge+(disc.discharge-sample.discharge)*lag:sample.discharge)/15)
      const grade=lag?sample.grade+(disc.grade-sample.grade)*lag:sample.grade
      const bank=lag?sample.bank+(disc.bank-sample.bank)*lag:sample.bank
      const yaw=lag?Math.atan2(disc.axisZ*sample.axisX-disc.axisX*sample.axisZ,disc.axisX*sample.axisX+disc.axisZ*sample.axisZ)*lag:0
      const cosine=Math.cos(yaw),sine=Math.sin(yaw)
      const axisX=sample.axisX*cosine-sample.axisZ*sine,axisZ=sample.axisZ*cosine+sample.axisX*sine
      const ventilation=clamp(Math.abs(rolling)/48)*(1-.3*clamp(wheel.suspensionDamage||0))
      const arc=(.5+(Math.random()-.5)*(.52+.48*rotation))*Math.PI,radius=wheel.radius*(wheel.front?.49:.42)
      const side=Math.sign(wheel.offset),across=side*((wheel.tyreWidth??wheel.treadWidth)*.5+.016),along=Math.cos(arc)*radius
      source.x=position.x+(lag?(disc.x-position.x)*lag:0)+across*axisX+along*axisZ
      source.z=position.z+(lag?(disc.z-position.z)*lag:0)+across*axisZ-along*axisX
      source.y=position.hubY+(lag?(disc.hubY-position.hubY)*lag:0)+Math.sin(arc)*radius+across*bank+along*grade-.058
      const segment=Math.floor((station+(lag?(disc.station-station)*lag:0))/path.step)
      const road=path.get(segment),height=source.y+.058-roadHeight(segment,source.x,source.z,road.y)
      const spread=side*(.51+Math.random()*.74)*(.26+.74*rotation)-slide*.037,drag=rolling*(.02+.046*Math.random())*(1+.38*ventilation)
      const rise=.68+.84*heat+Math.random()*.48
      const lifetime=(.38+Math.random()*.31+.16*(1-rotation))*(1-.33*ventilation)
      if(height>.02)spray.emit(source,time-lag*dt,spread*axisX-drag*axisZ,rise-drag*grade+spread*bank,spread*axisZ+drag*axisX,
        lifetime,.22+Math.random()*.16,steam,(.11+heat*.12)*fraction,0,0,0,false,road,height,false,true)
    }
    if(!rate)disc.pending=0
    disc.active=!!(rate||disc.rotorFilm||disc.discWater)
    if(!disc.active)return
    disc.rate=rate;disc.reserve=reserve;disc.rinse=rinse;disc.direct=direct;disc.residual=residual;disc.pickup=pickup
    discPose(disc,position,position.hubY,station,sample)
  }
  function disconnect(state,airTurns){
    state.cleanRoll=false
    state.treadFilm=state.treadDrops=0
    state.dryTime=0
    if(airTurns===undefined){state.airFilm=state.airDrops=0;state.airSpin=undefined}
    state.groundCount=state.dustCount=state.gritFlow=state.dustFlow=0
    state.contactSpin=undefined;state.contactGravel=state.contactRinse=0
    state.airTime=0
    if(airTurns!==undefined&&(state.stoneCarry||state.grassCarry)){
      if(airTurns){
        if(state.stoneCarry)state.stoneCarry*=Math.exp(-airTurns*1.12)
        if(state.grassCarry)state.grassCarry*=Math.exp(-airTurns*.76)
      }
      if(state.stoneCarry<.001)state.stoneCarry=state.stoneCount=0
      if(state.grassCarry<.001)state.grassCarry=state.grassCount=0
      state.carryFlight=!!(state.stoneCarry||state.grassCarry)
    }else{
      state.stoneCarry=state.grassCarry=state.stoneCount=state.grassCount=0
      state.carryFlight=false
    }
    if(airTurns===undefined)state.disc.active=false
    state.smokeRate=state.smokeHeat=state.smokeCount=0
    state.mistRate=state.dropRate=state.depth=0
    if(state.rolling){
      state.vapor=state.mud=state.drops=state.grit=0
      state.surfaceKind=null
    }
    state.active=false;state.rolling=false;state.dirt=0;state.burns=0;state.gravel=false;state.braking=0
  }
  function disconnectTyres(driver,body){
    for(let corner=0;corner<4;corner++){
      const state=wheels[driver*4+corner]
      state.wheel=body?.wheels[corner]
      state.landingSerial=undefined
      disconnect(state)
      state.inPool=false;state.cover=0;state.waterStation=undefined
      state.vapor=state.mistPhase;state.drops=state.dropPhase
      state.surfaceKind=null;state.mud=state.grit=0
    }
  }
  function disconnectDriver(driver,body){
    resetContact(collisions[driver],body)
    disconnectTyres(driver,body)
  }
  function disconnectAll(sim,restart=false){
    for(let index=0;index<collisions.length;index++){
      const body=index?sim?.rivals[index-1]:sim
      disconnectDriver(index,body)
      if(restart)collisions[index].lastEast=undefined
      if(rain&&body)for(const wheel of body.wheels)releaseWater(wheel,sim.clock,0,settings.wear,false)
    }
  }
  function syncTyres(sim,advance){
    let removed=0
    for(let driver=0;driver<collisions.length;driver++){
      const body=driver?sim.rivals[driver-1]:sim
      const state=collisions[driver]
      const changed=state.body!==body||state.resetSerial!==body?.resetSerial
      if(!body&&!changed)continue
      let swapped=false
      if(!changed)for(let corner=0;corner<4;corner++){
        if(wheels[driver*4+corner].wheel!==body.wheels[corner]){swapped=true;break}
      }
      if(changed)disconnectDriver(driver,body)
      if(body){
        const east=driver?body.distance:sim.x,south=driver?body.side:sim.z
        const speedSq=driver?(body.speed/(body.scale||1))**2+(body.sideSpeed||0)**2:sim.speed**2+sim.lat**2
        if(!changed&&!swapped&&state.lastEast!==undefined){
          const distanceSq=(east-state.lastEast)**2+(south-state.lastSouth)**2
          if(advance<=0)swapped=distanceSq>.69**2
          else if(distanceSq>sim.car.length**2)swapped=distanceSq>(Math.sqrt(Math.max(speedSq,state.lastSpeedSq))*advance*1.7+.69)**2
        }
        state.lastEast=east;state.lastSouth=south;state.lastSpeedSq=speedSq
        if(swapped){
          if(advance<=0)disconnectDriver(driver,body)
          else{
            disconnectTyres(driver,body)
            state.grind=state.plank=0;state.wallSide=state.rubSide=0;state.plankActive=false
            state.bursts.fill(-Infinity);state.grazes.fill(-Infinity)
          }
        }
        if(rain&&(changed||swapped))for(const wheel of body.wheels)releaseWater(wheel,sim.clock,0,settings.wear,false)
      }
      if(changed||swapped)removed|=1<<driver
    }
    if(!removed)return false
    trails.remove(removed);spray.remove(removed)
    return true
  }
  let time=0,session,resetSerial,lastClock=0,weatherClock,weatherSteer,wasStarted=false
  function updateLayers(sim){
    trails.update(time)
    spray.update(time,sim)
    if(!rain&&spray.active)weather.update(sim)
  }
  function reset(sim){
    session=sim;resetSerial=sim?.resetSerial;time=0;lastClock=sim?.clock??0;wasStarted=!!sim?.started
    weatherClock=undefined;tyres.owner=tyres.debris=0
    trails.reset();spray.reset();rain?.reset()
    if(sim){
      motion.update(sim,null,0)
      if(rain)spray.update(0,sim)
    }
    disconnectAll(sim,true)
    for(const state of wheels){
      state.vapor=Math.random();state.drops=Math.random();state.grit=Math.random();state.mud=0
      state.mistPhase=state.vapor;state.dropPhase=state.drops
    }
  }
  function update(sim,view,elapsed){
    const restart=sim!==session||sim?.resetSerial!==resetSerial||sim?.clock<lastClock||(!sim?.started&&wasStarted)
    if(restart||!sim?.started||elapsed<=0)rig?.body?.userData?.updateSkid?.(sim?.started?sim:null)
    if(restart)reset(sim)
    wasStarted=!!sim?.started
    const advance=restart?elapsed:sim?.clock-lastClock
    lastClock=sim?.clock??0
    if(sim){
      const cleared=syncTyres(sim,advance)
      if(cleared){
        weatherClock=undefined
        if(!sim.started||advance<=0)updateLayers(sim)
      }
      ground?.project(sim.index)
      for(let index=0;index<rivalGround.length;index++){
        const rival=sim.rivals[index]
        if(rival)rivalGround[index].project(Math.floor(rival.distance/path.step))
      }
      motion.update(sim,view,restart||elapsed<=0?0:advance,elapsed>0&&sim.started)
      if(rain){
        if(weatherClock!==sim.clock||weatherSteer!==sim.steer){
          weather.update(sim);weatherClock=sim.clock;weatherSteer=sim.steer
          glass?.update()
        }
        rain.update(sim)
      }
    }
    if(!sim?.started||advance<=0)return
    const dt=Math.min(advance,0.15),{car,rivals}=sim,wet=settings.wet
    const interrupted=advance>motionInterval
    const slick=!wet&&'FPG'.includes(car.type)
    time+=advance
    if(time>=512){
      const shift=Math.floor(time/512)*512
      time-=shift
      trails.shiftTime(shift);spray.shiftTime(shift)
      for(const state of collisions){
        for(let slot=0;slot<state.bursts.length;slot++)state.bursts[slot]-=shift
        for(let slot=0;slot<state.grazes.length;slot++)state.grazes[slot]-=shift
      }
      for(const state of wheels){
        if(state.active)state.previous.time-=shift
        if(state.burns)state.lastBurn-=shift
      }
    }
    spray.expire(time,wet?sim:view.position,view)
    if(elapsed<=0){
      disconnectAll(sim)
      return updateLayers(sim)
    }
    sparkPairs.clear()
    const pressure=spray.pressure,trailPressure=trails.pressure(time)
    const rainPressure=wet?1-clamp(settings.reflectionScale??1,.35,1):0
    for(let driver=0;driver<=rivals.length;driver++){
      const rival=rivals[driver-1],body=rival||sim
      const here=body.road,side=body.side
      const centerX=rival?here.x+here.rx*side:sim.x
      const centerZ=rival?here.z+here.rz*side:sim.z
      const rangeSq=wet&&rival?(centerX-sim.x)**2+(centerZ-sim.z)**2:(centerX-view.position.x)**2+(centerZ-view.position.z)**2
      const state=collisions[driver]
      const previousSerial=state.serial
      let displacedContact=false
      if(rival){
        const travelRate=Math.abs(rival.speed/(rival.scale||1))
        const sideRate=Math.abs(rival.sideSpeed||0)
        const limit=Math.max(travelRate,state.travelRate)*dt*1.7+.69
        const sideLimit=Math.max(sideRate,state.sideRate)*dt*1.7+.69
        if(Math.abs(rival.distance-state.distance)>limit||Math.abs(side-state.side)>sideLimit){
          const {damageSerial,panelDamage}=state
          disconnectDriver(driver,body)
          state.damageSerial=damageSerial;state.panelDamage=panelDamage
          displacedContact=true
        }
        state.travelRate=travelRate;state.distance=rival.distance
        state.sideRate=sideRate;state.side=side
      }
      state.serial=body.damage.contact?.serial??0
      const returning=state.inRange===false
      const radius=rival&&state.inRange?90:84
      state.inRange=rangeSq<radius*radius
      if(!state.inRange){
        state.grind=state.plank=0;state.wallSide=state.rubSide=0;state.plankActive=false
        state.damageSerial=state.serial;state.panelDamage=body.damage.total
        for(let corner=0;corner<4;corner++){
          if(!rival)sampleKerb(body.wheels[corner],sim.clock)
          wheels[driver*4+corner].landingSerial=undefined
          disconnect(wheels[driver*4+corner])
        }
        continue
      }
      const speed=wet?Math.hypot(body.speed,rival?rival.sideSpeed:sim.lat):0
      const station=rival?rival.distance:sim.progress,index=Math.floor(station/path.step)
      const centerY=rival?here.y-here.bank*side:sim.y
      const eyeRangeSq=wet&&rival?(centerX-view.position.x)**2+(centerZ-view.position.z)**2:rangeSq
      const range=rival?Math.sqrt(Math.min(rangeSq,eyeRangeSq)):0
      const smokeDetail=rival?1-.72*T.MathUtils.smoothstep(range,32,84):1
      const spacing=rival?T.MathUtils.smoothstep(range,12,76)*(.52+.86*trailPressure):0
      const motionStep=.16+.44*spacing+.08*trailPressure
      const motionLimit=Math.max(2,8-Math.round(3*spacing+2*trailPressure))
      const detail=rival&&wet?1-T.MathUtils.smoothstep(range,13,44):1
      const dropDetail=detail*(1-pressure*(.25+.5*(1-detail)))*(1-rainPressure*(1-detail))
      // Preserve the nearby spray that reaches the windscreen and mirrors.
      // Distant cars shed fewer, denser puffs as the frame budget tightens.
      const mistDetail=rival&&wet?1-(.67+.23*rainPressure)*T.MathUtils.smoothstep(range,23,80-pressure*36):1
      const mistGain=1/Math.sqrt(mistDetail)
      const washGain=rival&&wet?2.42*clamp((speed-15)/25)*mistGain/scale:0
      const pace=wet?clamp((speed-8)/57):0
      const sprayRate=scale*dt*(rival?.58:1)
      const yaw=rival?here.yaw+rival.heading:sim.yaw
      const east=Math.sin(yaw),west=Math.cos(yaw)
      const forwardCos=east*here.rz+west*here.rx,forwardSin=east*here.rx-west*here.rz
      const forwardSlope=here.grade*forwardCos-here.bank*forwardSin
      const sideSlope=-here.grade*forwardSin-here.bank*forwardCos
      const yawRate=body.yawRate??0
      const centerSpeed=rival?body.speed*forwardCos+rival.sideSpeed*forwardSin:sim.speed
      const centerSlide=rival?rival.sideSpeed*forwardCos-body.speed*forwardSin:sim.lat
      const rub=scrapeContact(sim,rival)
      const previousRub=interrupted?0:state.rubSide
      state.rubSide=rub?.sign??0
      const recent=body.damage.priorContacts
      const earlier=Math.min(recent?.length??0,state.serial-previousSerial-1)
      const vehicleMask=1<<driver
      let sinceImpact=Infinity
      for(let back=earlier;state.serial>previousSerial&&back>=0;back--){
        const snapshot=back?recent[recent.length-back]:body.damage
        const collision=snapshot.contact
        if(collision.serial<=previousSerial)continue
        const damaged=settings.damage!==false&&panelChanged(snapshot,recent,back,state)
        const {wall,pairId,tyreFirst}=collision
        const paired=!wall&&Number.isSafeInteger(pairId)&&pairId>0
        const wallSide=wall?(collision.pose?.side??Math.sign(side)):0
        const light=collision.speed>0&&collision.speed<=2.4
        const brief=wallSide&&light&&wallSide!==state.rubSide&&wallSide!==previousRub
        const slide=paired&&light?frictionSpeed(collision):0
        const brushing=slide>6?grazeStrength(collision.speed,slide):0
        if(collision.speed<=2.4&&!damaged&&!brief&&!brushing)continue
        const timestamped=Number.isFinite(collision.clock)
        if(!timestamped&&(interrupted||returning))continue
        const age=timestamped?Math.max(0,sim.clock-collision.clock):0
        if(displacedContact){
          const recorded=collision.wall?collision.pose?.wallStation:collision.pose?.station
          if(!timestamped||age>dt+1e-8||!Number.isFinite(recorded))continue
          const other=collision.wall?null:sim.traffic?.[collision.otherId]
          const separationScale=other?((body.scale||1)+(other.scale||1))*.5:1
          if(Math.abs(recorded-station)>car.length/separationScale+state.travelRate*age)continue
          if(!collision.wall&&Math.abs(collision.pose.side-side)>car.width+state.sideRate*age)continue
        }
        if((returning||interrupted)&&age>1/120+1e-8)continue
        if(age>=.48)continue
        const birth=time-age
        const impact=clamp(collision.speed/12)
        const slot=collisionSlot(car,collision,side)
        const stronger=timestamped&&back&&superseded(car,body.damage,collision,slot,back,side,null,brushing)
        const striking=!stronger&&collision.speed>2.4
        const paintSlot=slot+burstSlots
        const flaking=damaged&&clearForBurst(state,paintSlot,birth,impact)&&
          !(timestamped&&back&&superseded(car,body.damage,collision,slot,back,side,state))
        if(!striking&&!flaking&&(!(brief||brushing)||stronger))continue
        const driver=paired?sim.traffic?.[collision.otherId]:null
        const other=driver&&driver===sim.player?sim:driver
        const opposite=oppositeContact(other,collision)
        const mark=impactMark(collision,opposite)
        const wheelContact=car.type==='F'&&tyreFirst!==false&&!mark
        const chassis=wheelContact?impactBody(body,collision):body
        const front=wall&&wheelContact?parallelTyre(car,chassis,collision.forward,collision.right,true):null
        const rear=wall&&wheelContact?parallelTyre(car,chassis,collision.forward,collision.right,false):null
        const ownTyre=front||rear||wheelContact&&exposedTyre(car,chassis,collision.forward,collision.right)
        const otherTyre=wheelContact&&!ownTyre&&opposite&&exposedTyre(car,impactBody(other,opposite),opposite.forward,opposite.right)
        const remoteWheel=otherTyre&&tyreFirst&&Number.isFinite(opposite.pose?.station)&&Number.isFinite(opposite.pose.heading)&&Number.isFinite(opposite.pose.side)
        const source=mark?.contact??(remoteWheel?opposite:collision)
        const tyre=remoteWheel?otherTyre:ownTyre
        const {right:lateral,pose}=source
        const reach=mark?.forward??source.forward
        const direction=reach*2/car.length,flank=lateral*2/car.width
        const strikeCos=pose?.heading!=null?Math.cos(pose.heading):forwardCos
        const wallLocation=pose?.wallStation??station+reach*forwardCos-lateral*forwardSin
        let graze=stronger?0:clamp((slide-6)/38)*collision.speed/2.4,frontShare=front&&rear?shoulderShare(car,collision,front,rear):1
        if(brief&&!stronger){
          const first=front||rear?tyreShoulder(car,tyre):reach
          const last=front&&rear?tyreShoulder(car,rear):first
          const firstRate=frontShare>0?wallGrindRate(wallStrikeSpeed(sim,body,collision,tyre,first),wallLocation+(first-reach)*strikeCos):0
          const lastRate=frontShare<1?wallGrindRate(wallStrikeSpeed(sim,body,collision,rear,last),wallLocation+(last-reach)*strikeCos):0
          graze=(firstRate+lastRate)*(frontShare>0&&frontShare<1?.5:1)*collision.speed/2.4
          if(graze>0)frontShare=firstRate/(firstRate+lastRate)
        }
        if(!striking&&!flaking&&!(graze>0))continue
        const height=mark?.height??(tyre?hubHeight(tyre):panelHeight(car,pose??body,reach,lateral,wall,collision.paintRise))
        const recordedPose=!wall&&Number.isFinite(pose?.station)&&Number.isFinite(pose.heading)
        const location=recordedPose?vehicleSource(car,pose,reach,lateral):wallLocation
        const hitIndex=Math.floor(location/path.step)
        const hitSide=pose?.side??Math.sign(side)
        const padded=wall&&wallSource(location,hitSide,height)
        let clearance=height
        if(!wall){
          if(!recordedPose){
            impactAxis.set(east,west)
            spark.set(centerX+east*reach+west*lateral,centerY+reach*forwardSlope+lateral*sideSlope,centerZ-west*reach+east*lateral)
          }
          const floor=roadHeight(hitIndex,spark.x,spark.z,spark.y)
          clearance=Math.max(.013,spark.y+((tyre||mark)?.008:0)+height-floor)
          spark.y=floor+clearance-.058
        }
        const normalFront=wall?collision.normalForward??hitSide*forwardSin:0
        const normalSide=wall?collision.normalRight??hitSide*forwardCos:0
        const recordedVelocity=wall&&Number.isFinite(collision.slideForward)&&Number.isFinite(collision.slideRight)
        const remote=source!==collision
        let pace=pose?.pace,drift=pose?.drift
        if(!Number.isFinite(pace)||!Number.isFinite(drift)){
          const project=remote&&other!==sim
          const cosine=project?Math.cos(other.heading):1,sine=project?Math.sin(other.heading):0
          const speed=remote?other.speed:centerSpeed,slide=remote?(project?other.sideSpeed:sim.lat):centerSlide
          if(!Number.isFinite(pace))pace=speed*cosine+slide*sine
          if(!Number.isFinite(drift))drift=slide*cosine-speed*sine
        }
        const strikeTurn=Number.isFinite(pose?.yawRate)?pose.yawRate:recordedVelocity?0:remote?other.yawRate??0:yawRate
        const contactSpeed=recordedVelocity?-collision.slideForward:pace-strikeTurn*lateral
        const contactSlide=recordedVelocity?-collision.slideRight:drift+strikeTurn*reach
        const soft=padded||(tyreFirst??!!tyre)
        const impactSlot=soft?slot+burstSlots*2:slot
        const burst=(striking||graze>0&&birth-state.grazes[slot]>=.053)&&clearForBurst(state,impactSlot,birth,impact)
        if(burst&&wall&&rub&&pose?.side===rub.sign)sinceImpact=Math.min(sinceImpact,age)
        const chipped=flaking&&!soft
        if(!burst&&!chipped)continue
        let quench=soft?0:contactWater(sim,rival,reach,lateral,height-.008,speed,source.snapshot)
        if(!soft&&opposite){
          const otherHeight=panelHeight(car,opposite.pose??other,opposite.forward,opposite.right,false,opposite.paintRise)
          const otherWater=contactWater(sim,other===sim?null:other,opposite.forward,opposite.right,otherHeight-.008,undefined,opposite.snapshot)
          quench=(quench+otherWater)*.5
        }
        const impactCount=Math.round(scale*(5+impact*15)*(rival?0.68:1)*(soft?.38:1)*(1-.44*quench))
        const paintCount=chipped?Math.ceil(impactCount/3):0
        const grazeCount=burst&&graze>0?Math.floor(Math.random()+scale*graze*.053*(rival?26:53)*(soft?.36:1)*(1-.44*quench)):0
        const count=graze>0?paintCount+grazeCount:impactCount
        const rubberContact=!soft&&tyreFirst==null&&otherTyre
        const paint=chipped?paintFragment(car,collision,(rival||sim.player)?.paintColor,quench,rubberContact):null
        const suppressSparks=paired&&(rubberContact||sparkPairs.has(pairId))
        if(burst&&graze>0)state.grazes[slot]=birth
        else if(burst&&!rubberContact){state.bursts[impactSlot]=birth;state.strength[impactSlot]=impact}
        if(chipped){state.bursts[paintSlot]=birth;state.strength[paintSlot]=impact}
        if(soft&&suppressSparks)continue
        if(burst&&paired&&!suppressSparks)sparkPairs.add(pairId)
        const composite=soft?0:panelMaterial(car,pose??body,reach,lateral,height)
        const firstRise=wall?wallStrikeRise(sim,body,collision,tyre):impactRise(source,tyre,reach)
        const lastRise=front&&rear?wallStrikeRise(sim,body,collision,rear):firstRise
        tyres.debris=vehicleMask|(opposite?other===sim?1:2<<collision.otherId:0)
        let wheelPhase=front&&rear?Math.random():0
        for(let particle=0;particle<count;particle++){
          const chip=soft||(graze>0?particle<paintCount:(!wall||chipped)&&particle%3===0)
          if(chip&&!soft&&!chipped)continue
          if(!chip&&(!burst||suppressSparks))continue
          const angle=Math.random()*Math.PI*2,velocity=(1.3+Math.random()*5.1)*Math.sqrt(impact)
          const carry=0.13+Math.random()*0.38
          const fromFront=front&&rear&&(wheelPhase+=frontShare)>=1
          if(fromFront)wheelPhase--
          const wheel=fromFront?front:rear||front
          const offset=wheel?tyreShoulder(car,wheel)-reach:0
          let longitudinal=((direction+offset*2/car.length)*0.63+Math.cos(angle))*velocity+contactSpeed*carry
          let across=(flank*0.63+Math.sin(angle))*velocity+(contactSlide+strikeTurn*offset)*carry
          const intoWall=longitudinal*normalFront+across*normalSide
          if(intoWall>0){
            longitudinal-=1.38*intoWall*normalFront
            across-=1.38*intoWall*normalSide
          }
          const carbon=!chip&&composite>0&&Math.random()<composite
          const rise=carbon||chip&&!soft?(Math.random()-.5)*velocity:particle%3?1.25+Math.random()*4.8:-0.94-Math.random()*1.8
          const sourceStation=location+offset*strikeCos
          const sourceHeight=wheel?hubHeight(wheel):clearance
          if(wheel)wallSource(sourceStation,hitSide,sourceHeight)
          const segment=wheel?Math.floor(sourceStation/path.step):hitIndex
          const road=path.get(segment)
          const headingEast=wall?hitSide*(normalSide*wallTangent.x-normalFront*wallTangent.y):impactAxis.x
          const headingWest=wall?-hitSide*(normalSide*wallTangent.y+normalFront*wallTangent.x):impactAxis.y
          const travel=across*headingWest+longitudinal*headingEast,drift=across*headingEast-longitudinal*headingWest
          const slope=road.grade*(travel*road.rz-drift*road.rx)-road.bank*(travel*road.rx+drift*road.rz)
          const sourceRise=fromFront?firstRise:lastRise
          const fragment=soft?rubberChip:chip?paint:carbon?carbonChip:particle%4?sparkCool:sparkHot
          debris(segment,spark,birth,travel,sourceRise*carry+(soft?rise*.55:rise),drift,slope,
            0.013+Math.random()*0.027,fragment,0.86+Math.random()*0.14,chip||carbon?0:0.013,true,sourceHeight,0.24+Math.random()*0.24,quench,true)
        }
      }
      tyres.debris=vehicleMask
      state.damageSerial=state.serial;state.panelDamage=body.damage.total
      const wallForward=rub?rub.station*forwardCos+rub.projection*forwardSin:0
      const wallLateral=rub?rub.projection*forwardCos-rub.station*forwardSin:0
      const front=rub?.frontTyre,rear=rub?.rearTyre
      const tyre=front||rear||rub&&exposedTyre(car,body,wallForward,wallLateral)
      const tyreContact=!!tyre
      const location=rub?.wallStation??station+(rub?.station??0)
      const frontStation=front?(rub.frontOffset!==undefined?station+rub.frontOffset:location+(tyreShoulder(car,front)-wallForward)*forwardCos):location
      const rearStation=rear?(rub.rearOffset!==undefined?station+rub.rearOffset:location+(tyreShoulder(car,rear)-wallForward)*forwardCos):location
      const wallSpeed=rub?.surfaceSpeed??Math.abs(rub?.sliding??0)
      const frontRate=wallGrindRate(rub?.frontSurfaceSpeed??wallSpeed,frontStation)
      const rearRate=rear?wallGrindRate(rub.rearSurfaceSpeed??wallSpeed,rearStation):0
      const grindRate=front&&rear?(frontRate+rearRate)*.5:rear?rearRate:frontRate
      if(rub&&grindRate>0){
        const {sign,sliding,pressure}=rub
        const reach=wallForward,lateral=wallLateral
        const height=tyre?hubHeight(tyre):panelHeight(car,body,reach,lateral,true)
        const rearHeight=rear?hubHeight(rear):height
        const wallRise=tyre?.bumpVelocity??rub.rise??0
        const rearRise=rear?.bumpVelocity??wallRise
        const frontSlide=rub.frontSlide??sliding,rearSlide=rub.rearSlide??sliding
        const sameDirection=front&&rear
          ?continuousSlide(state.frontSlide,frontSlide)&&continuousSlide(state.rearSlide,rearSlide)
          :continuousSlide(state.sliding,sliding)
        const sameContact=!interrupted&&state.wallSide===sign&&state.tyre===tyre&&state.rear===rear&&sameDirection&&Math.abs(state.wallReach-reach)<.85&&Math.abs(state.wallStation-location)<Math.max(Math.abs(sliding),Math.abs(state.sliding),Math.abs(centerSpeed))*dt*1.7+.65
        const continuous=sameContact&&sinceImpact>=dt
        const softContact=tyreContact||wallSource(location,sign,height,wallSegment(location,sliding))
        const composite=tyreContact?0:panelMaterial(car,body,reach,lateral,height)
        const quench=wet&&!softContact?contactWater(sim,rival,reach,lateral,height-.008,speed):0
        const rate=grindRate*pressure*scale*(rival?26:53)*(softContact?.36:1)*(1-.44*quench)
        const rearFlow=front&&rear?rate*rearRate/(frontRate+rearRate):0
        const amount=continuous?(state.wallRate+rate)*.5*dt:rate*Math.min(dt,sinceImpact,1/120)
        state.grind=(sameContact?state.grind:Math.random())+amount
        while(state.grind>=1){
          state.grind--
          const lag=continuous?waterLag(state.grind/amount,state.wallRate,rate):0
          const cooling=lag?quench+(state.wallCooling-quench)*lag:quench
          const eventRate=lag?rate+(state.wallRate-rate)*lag:rate
          const eventRear=lag?rearFlow+(state.rearFlow-rearFlow)*lag:rearFlow
          const atRear=rear&&(!front||Math.random()*eventRate<eventRear)
          const currentStation=atRear?rearStation:frontStation,currentHeight=atRear?rearHeight:height
          const contactStation=lag?currentStation+((atRear?state.rearStation:state.frontStation)-currentStation)*lag:currentStation
          const sourceHeight=lag?currentHeight+((atRear?state.rearHeight:state.wallHeight)-currentHeight)*lag:currentHeight
          const currentRise=atRear?rearRise:wallRise
          const sourceRise=lag?currentRise+((atRear?state.rearRise:state.wallRise)-currentRise)*lag:currentRise
          const currentSlide=atRear?rearSlide:frontSlide
          const localSlide=lag?currentSlide+((atRear?state.rearSlide:state.frontSlide)-currentSlide)*lag:currentSlide
          const hitIndex=wallSegment(contactStation,localSlide),road=path.get(hitIndex)
          const padded=wallSource(contactStation,sign,sourceHeight,hitIndex)
          const soft=padded||tyreContact
          const material=lag?composite+(state.composite-composite)*lag:composite
          const carbon=!soft&&material>0&&Math.random()<material
          const carry=0.13+Math.random()*0.33
          const tangent=localSlide*carry,inward=-sign*(0.32+Math.random()*1.75)
          const travel=wallTangent.x*tangent-wallTangent.y*inward,drift=wallTangent.y*tangent+wallTangent.x*inward
          const slope=road.grade*(travel*road.rz-drift*road.rx)-road.bank*(travel*road.rx+drift*road.rz)
          const rise=Math.random()*4.9-1.75
          const fragment=soft?rubberChip:carbon?carbonChip:Math.random()<0.18?sparkHot:sparkCool
          debris(hitIndex,spark,time-lag*dt,travel,sourceRise*carry+(soft||carbon?rise*.48:rise),drift,slope,
            0.012+Math.random()*0.019,fragment,0.93,soft||carbon?0:0.014,true,sourceHeight,0.145+Math.random()*0.22,cooling)
        }
        state.composite=composite
        state.wallCooling=quench;state.wallRate=rate;state.rearFlow=rearFlow;state.sliding=sliding
        state.wallHeight=height;state.rearHeight=rearHeight;state.rear=rear
        state.wallRise=wallRise;state.rearRise=rearRise
        state.frontSlide=frontSlide;state.rearSlide=rearSlide
        state.frontStation=frontStation;state.rearStation=rearStation
        state.wallSide=sign;state.wallReach=reach;state.wallStation=location;state.tyre=tyre
      }else{state.grind=0;state.wallSide=0}
      const flow=wet?damagedFlow(sim,rival):0
      const rearLeft=body.wheels[2],rearRight=body.wheels[3]
      const plankPatch=plankEffects(sim,rival,rival?undefined:rig?.body?.userData?.updateSkid)
      if(plankPatch){
        const tail=-plankContactDepth(car.base),location=station+tail*forwardCos,offset=side+tail*forwardSin
        const curvature=here.curve??0
        const tailX=centerX+tail*east,tailZ=centerZ-tail*west
        const grounded=wheels[driver*4+2].landingSerial===(rearLeft.landingSerial??0)&&wheels[driver*4+3].landingSerial===(rearRight.landingSerial??0)
        const continuous=!interrupted&&grounded&&state.plankActive&&(tailX-state.plankX)**2+(tailZ-state.plankZ)**2<(Math.hypot(centerSpeed,centerSlide)*dt*1.7+.65)**2
        const quench=plankPatch.quench
        const rate=scale*plankPatch.pressure*(rival?66:124)*(1-.67*quench)
        const amount=continuous?(state.plankRate+rate)*.5*dt:rate*Math.min(dt,1/120)
        state.plank=(continuous?state.plank:Math.random())+amount
        while(state.plank>=1){
          state.plank--
          const lag=continuous?waterLag(state.plank/amount,state.plankRate,rate):0,across=sampleSparkOffset(plankPatch,Math.random())
          const cooling=lag?quench+(state.plankCooling-quench)*lag:quench
          // Follow both ends of the moving cross-section. Check paving in
          // the same curved road coordinates that generated the pressure.
          const along=tail*forwardCos-across*forwardSin
          let distance=location-across*forwardSin
          let lateral=plankRoadSide(offset+across*forwardCos,curvature,along)
          let localEast=east,localWest=west
          if(lag){
            const pastAlong=tail*state.plankCos-across*state.plankSin
            const pastSide=plankRoadSide(state.plankSide+across*state.plankCos,state.plankCurve,pastAlong)
            const gap=state.plankStation-across*state.plankSin-distance
            distance+=(gap-Math.round(gap/path.track.length)*path.track.length)*lag
            lateral+=(pastSide-lateral)*lag
            localEast+=(state.plankEast-east)*lag
            localWest+=(state.plankWest-west)*lag
          }
          if(!hardSurface(here,distance,lateral,body.speed))continue
          const hitIndex=Math.floor(distance/path.step),road=path.get(hitIndex)
          spark.set(tailX+across*localWest,centerY+tail*forwardSlope+across*sideSlope,tailZ+across*localEast)
          if(lag){spark.x+=(state.plankX-tailX)*lag;spark.z+=(state.plankZ-tailZ)*lag}
          landingSlope.set(road.grade*road.rz-road.bank*road.rx,-road.grade*road.rx-road.bank*road.rz)
          spark.y=roadHeight(hitIndex,spark.x,spark.z,spark.y,landingSlope)-.045
          const localSpeed=lag?centerSpeed+(state.plankSpeed-centerSpeed)*lag:centerSpeed
          const localSlide=lag?centerSlide+(state.plankSlide-centerSlide)*lag:centerSlide
          const localTurn=lag?yawRate+(state.plankTurn-yawRate)*lag:yawRate
          const scatter=.16+Math.random()*.39,travel=(localSpeed-across*localTurn)*scatter
          const spread=(localSlide+tail*localTurn)*scatter+(Math.random()-.5)*6.4,rise=.57+Math.random()*2.7
          const driftX=travel*localEast+spread*localWest,driftZ=-travel*localWest+spread*localEast
          debris(hitIndex,spark,time-lag*dt,driftX,rise,driftZ,driftX*landingSlope.x+driftZ*landingSlope.y,
            .012+Math.random()*.018,Math.random()<.53?sparkHot:sparkCool,.96,.009,true,.013,.17+Math.random()*.23,cooling)
        }
        state.plankCooling=quench;state.plankRate=rate;state.plankSpeed=centerSpeed
        state.plankSlide=centerSlide;state.plankTurn=yawRate
        state.plankCurve=curvature;state.plankCos=forwardCos;state.plankSin=forwardSin
        state.plankEast=east;state.plankWest=west
        state.plankX=tailX;state.plankZ=tailZ;state.plankStation=location;state.plankSide=offset;state.plankActive=true
      }else{state.plank=0;state.plankActive=false}
      tyres.debris=0;tyres.owner=vehicleMask
      for(let indexWheel=0;indexWheel<4;indexWheel++){
        const state=wheels[driver*4+indexWheel],wheel=body.wheels[indexWheel]
        if(!rival)sampleKerb(wheel,sim.clock)
        const landingSerial=wheel.landingSerial??0
        const touchDown=!interrupted&&!returning&&landingSerial>state.landingSerial
        const shortFlight=touchDown&&state.rolling&&!state.airTime?Math.min(dt*.5,.032):0
        const shortTurns=shortFlight*Math.abs(wheel.rotationRate||0)/(2*Math.PI)
        const shortFilm=wet&&shortFlight?state.treadFilm*Math.exp(-shortFlight*6-shortTurns*1.55):0
        const shortDrops=shortFilm?state.treadDrops:state.dropPhase
        if(!interrupted&&(shortFlight||wheel.airborne||!wheel.load))liftTread(state,wheel,time-dt)
        if(interrupted||landingSerial<state.landingSerial)disconnect(state)
        else if(state.landingSerial!==landingSerial&&!state.airTime)disconnect(state,shortFlight||state.carryFlight?shortTurns:undefined)
        state.landingSerial=landingSerial
        if(!(wheel.load>0)||wheel.airborne){
          const carryingSoil=state.stoneCarry>0||state.grassCarry>0
          const flight=(wet||carryingSoil)&&wheel.airborne&&(state.rolling||state.airTime>0)?state.airTime+dt:0
          const previousSpin=state.rolling?state.contactSpin:state.airSpin
          const turns=wheel.airborne&&Number.isFinite(previousSpin)&&Number.isFinite(wheel.spin)
            ?Math.abs(wheel.spin-previousSpin)/(2*Math.PI):Math.abs(wheel.rotationRate||0)*dt/(2*Math.PI)
          if(flight&&state.rolling){
            state.airFilm=wet?clamp(state.treadFilm/.54):0
            state.airDrops=wet?state.treadDrops:0
            state.airX=state.contact.x;state.airZ=state.contact.z
            state.airHub=state.hubY;state.airStation=state.station
            state.airYaw=Math.atan2(state.jet.axisZ,state.jet.axisX)
            state.airGrade=state.jet.grade;state.airBank=state.jet.bank
            state.airDischarge=state.jet.discharge;state.airSpeed=state.jet.rollingSpeed;state.airSlide=state.jet.slide
          }
          if(flight&&(state.airFilm>0||carryingSoil||state.disc.active)){
            const radius=wheel.rollingRadius??wheel.radius,rim=wheel.rotationRate*radius
            const reversal=state.airDischarge*rim<0?state.airDischarge/(state.airDischarge-rim):0
            const travelTurns=reversal?reversalAngle(state.airDischarge,rim,reversal,dt,radius)/(2*Math.PI):turns
            const initialFilm=state.airFilm
            const decay=travelTurns*1.55+dt*6,filmLoss=initialFilm?-Math.expm1(-decay):0
            const released=decay?initialFilm*filmLoss*travelTurns*1.55/decay:0
            state.airFilm*=1-filmLoss
            if(state.airFilm<.015||flight>.32)state.airFilm=0
            const amount=released*detail*scale*(rival?2:4)
            state.airDrops+=amount
            const visibility=scale*detail*(rival?.58:1)
            const stoneLoss=state.stoneCarry?-Math.expm1(-travelTurns*1.12):0
            const grassLoss=state.grassCarry?-Math.expm1(-travelTurns*.76):0
            const stones=stoneLoss?visibility*state.stoneCarry*stoneLoss*5:0
            const blades=grassLoss?visibility*state.grassCarry*grassLoss*4:0
            if(carryingSoil){
              state.stoneCount+=stones;state.grassCount+=blades
              state.stoneCarry*=1-stoneLoss;state.grassCarry*=1-grassLoss
            }
            const forward=(wheel.front?1:-1)*car.base/2,offset=wheel.offset
            const hub=centerY+forward*forwardSlope+offset*sideSlope+hubHeight(wheel)+.008
            const hubX=centerX+forward*east+offset*west,hubZ=centerZ-forward*west+offset*east
            const location=station+forward*forwardCos-offset*forwardSin
            const steerCos=Math.cos(wheel.steer),steerSin=Math.sin(wheel.steer)
            const wheelYaw=Math.atan2(east,west)+wheel.steer
            const forwardSpeed=centerSpeed-offset*yawRate,crossSpeed=centerSlide+wheel.arm*yawRate
            const rollingSpeed=forwardSpeed*steerCos+crossSpeed*steerSin
            const slide=crossSpeed*steerCos-forwardSpeed*steerSin
            const grade=forwardSlope*steerCos+sideSlope*steerSin
            const bank=sideSlope*steerCos-forwardSlope*steerSin
            if(state.disc.active){
              const position=state.next
              position.x=hubX;position.z=hubZ;position.hubY=hub
              jet.axisX=Math.cos(wheelYaw);jet.axisZ=Math.sin(wheelYaw)
              jet.rollingSpeed=rollingSpeed;jet.slide=slide;jet.discharge=rim
              jet.grade=grade;jet.bank=bank
              discSteam(state.disc,wheel,position,location,jet,dt,visibility)
            }
            if(state.airDrops>=1||state.stoneCount>=1||state.grassCount>=1){
              const yawDelta=Math.atan2(Math.sin(state.airYaw-wheelYaw),Math.cos(state.airYaw-wheelYaw))
              const startSpeed=Math.abs(state.airDischarge),endSpeed=Math.abs(rim)
              const spinning=spinDuration(turns,radius,dt,startSpeed,endSpeed)
              const verticalSpeed=(hub-state.airHub)/dt
              jet.squeeze=0
              while(state.airDrops>=1||state.stoneCount>=1||state.grassCount>=1){
                const liquid=state.airDrops>=1,stoneChip=!liquid&&state.stoneCount>=1
                const fraction=clamp(liquid?--state.airDrops/amount:stoneChip?--state.stoneCount/stones:--state.grassCount/blades)
                const attenuation=liquid?decay:travelTurns*(stoneChip?1.12:.76)
                const pending=lossLag(fraction,attenuation,liquid?filmLoss:stoneChip?stoneLoss:grassLoss)
                const spinLag=reversal?reversalLag(pending,reversal):waterLag(pending,startSpeed,endSpeed)
                const lag=startSpeed?1-spinning*(1-spinLag):spinning*spinLag
                const segment=Math.floor((location+(state.airStation-location)*lag)/path.step)
                const atYaw=wheelYaw+yawDelta*lag,axisX=Math.cos(atYaw),axisZ=Math.sin(atYaw)
                jet.axisX=axisX;jet.axisZ=axisZ
                jet.rollingSpeed=rollingSpeed+(state.airSpeed-rollingSpeed)*lag
                jet.slide=slide+(state.airSlide-slide)*lag
                jet.grade=grade+(state.airGrade-grade)*lag
                jet.bank=bank+(state.airBank-bank)*lag
                const hubLift=clamp(verticalSpeed-jet.rollingSpeed*jet.grade-jet.slide*jet.bank,-7,7)
                jet.discharge=spinAt(state.airDischarge,rim,1-lag,spinning)
                const angle=liquid?.82+Math.random()*1.14:.38+Math.random()*1.12
                const back=radius*Math.sin(angle)*Math.sign(jet.discharge)
                const face=liquid?waterFace(jet,Math.sign(offset)):Math.sign(offset)
                const edge=wheel.treadWidth*.46*(liquid?state.wetMargin+face*(.36+Math.random()*.64)*state.wetSpan:carriedEdge(state,stoneChip))
                source.x=hubX+(state.airX-hubX)*lag-back*axisZ+edge*axisX
                source.z=hubZ+(state.airZ-hubZ)*lag+back*axisX+edge*axisZ
                source.y=hub+(state.airHub-hub)*lag-radius*Math.cos(angle)-back*jet.grade+edge*jet.bank-.058
                const height=source.y+.058-roadHeight(segment,source.x,source.z,centerY)
                if(height<=.02)continue
                if(liquid)treadDrop(segment,time-lag*dt,jet,face,angle,height,hubLift)
                else carriedChip(segment,time-lag*dt,jet,face,angle,height,stoneChip,initialFilm*Math.exp(-decay*(1-lag)),false,hubLift)
              }
            }
            state.airX=hubX;state.airZ=hubZ;state.airHub=hub
            state.airStation=location;state.airYaw=wheelYaw
            state.airGrade=grade;state.airBank=bank
            state.airDischarge=rim;state.airSpeed=rollingSpeed;state.airSlide=slide
          }
          state.airSpin=wheel.airborne?wheel.spin:undefined
          disconnect(state,wheel.airborne?(flight?0:turns):undefined)
          state.airTime=flight
          continue
        }
        const landingGap=touchDown&&(state.airTime||state.carryFlight)?Math.max(0,dt-1/120):0
        if(landingGap>0){
          const landedRate=wheel.rotationRate||0
          const lastRotation=Number.isFinite(state.airSpin)&&Number.isFinite(wheel.spin)
            ?state.airSpin-wheel.spin-landedRate*(dt-landingGap):landedRate*landingGap
          const freeTurns=Math.abs(lastRotation)/(2*Math.PI)
          if(state.airFilm)state.airFilm*=Math.exp(-freeTurns*1.55-landingGap*6)
          if(state.carryFlight){
            state.stoneCarry*=Math.exp(-freeTurns*1.12)
            state.grassCarry*=Math.exp(-freeTurns*.76)
          }
        }
        const flight=state.airTime?state.airTime+landingGap:shortFlight
        const contactTime=shortFlight?dt-shortFlight:Math.min(dt,1/120)
        const landingFilm=state.airTime?state.airFilm*.54:shortFilm
        const landingDrops=state.airTime?state.airDrops:shortDrops
        state.airTime=state.airFilm=state.airDrops=0;state.airSpin=undefined
        const hub=Math.abs(wheel.hubSpeed||0),rim=Math.abs(wheel.rimSpeed||0)
        const spin=rim>hub*1.091?wheelspin(wheel)*clamp((rim-hub*1.091)/Math.max(1,hub*.14)):0
        const treadSpin=clamp((rim-(wheel.rimSpeed*wheel.hubSpeed<0?0:hub)-1.4)/10)
        const {offset,treadWidth:width}=wheel,sideSign=Math.sign(offset)
        const crossSpeed=centerSlide+wheel.arm*yawRate
        const forwardSpeed=centerSpeed-offset*yawRate
        const wheelSpeed=Math.sqrt(forwardSpeed*forwardSpeed+crossSpeed*crossSpeed)
        const landingHeat=touchDown?Math.max(0,wheel.landingHeat||0):0
        const scrubSpeed=Math.abs((wheel.rimSpeed||0)-(wheel.hubSpeed||0))
        const scuff=clamp((scrubSpeed-1.4)/10)*clamp((wheel.tyreHeat||0)/(wheel.staticLoad*3.8))
        const slowing=!wet&&state.active&&state.previous.dragged>0&&hub<=1.9&&hub>.12&&rim<hub*.18&&
          (wheel.handLocked||wheel.brakeSlipPower>0||wheel.brakeHeat>0)
        const resting=wheelSpeed<1.9&&!spin&&!treadSpin&&!landingHeat&&!scuff&&!slowing
        const smokePending=state.smokeRate>0&&state.smokeSpan>0||landingHeat>0
        const carrying=state.stoneCarry>0||state.grassCarry>0||wet&&(state.treadFilm>0||landingFilm>0)
        if(resting&&!wet&&!state.active&&!smokePending&&!carrying){disconnect(state);continue}
        const loose=path.track.city?0:wheel.looseShare??unpaved(wheel),curb=kerbContact(wheel),paver=paverContact(wheel)
        const brakingRim=wheel.landingSlip&&!wheel.releaseDirection?Math.abs(wheel.rimSpeed-wheel.landingSlip):rim
        const brakingSlip=hub>1.9||slowing?clamp(1-brakingRim/hub):0
        const locked=clamp((brakingSlip-.28)/.62)
        const slideWork=wet?0:clamp((wheel.tyreHeat||0)/Math.max(wheel.load,wheel.staticLoad*.25)/3.8)
        const dragged=wet?0:locked*(slowing?.26*clamp((hub-brakingRim-.12)/1.78):clamp((hub-brakingRim-.8)/4.2))
        const reverseSpin=wheel.rimSpeed*wheel.hubSpeed<0
        const driveSlip=wet?0:reverseSpin?treadSpin*Math.sqrt(slideWork):spin
        const brakePower=(wheel.brakeHeat||0)+(wheel.brakeSlipPower||0)-(wheel.rotorLoss||0)
        const effort=brakePower>0&&brakingSlip>0?clamp(brakePower/(wheel.load*hub)):0
        const absRelief=!wet&&wheel.abs?clamp(wheel.absRelease||0)*(1-locked):0
        const braking=effort*clamp((brakingSlip-.023)/.067)
        state.braking=braking>0?Math.max(braking,state.braking*Math.exp(-dt*(17+absRelief*38))):0
        const brake=state.braking*(wheel.abs?.46:.32)*(1-.55*absRelief)
        const steerSin=Math.sin(wheel.steer),steerCos=Math.cos(wheel.steer)
        const rollingSpeed=forwardSpeed*steerCos+crossSpeed*steerSin
        const slidingSpeed=crossSpeed*steerCos-forwardSpeed*steerSin
        const sideSpeed=Math.abs(slidingSpeed),alongSpeed=Math.abs(rollingSpeed)
        const sideways=clamp((sideSpeed-alongSpeed*.34-1.6)/8)
        const drift=wet?0:clamp((sideSpeed-alongSpeed*.084-.6)/5.5)*Math.sqrt(slideWork)
        const scrub=wet||!brake?0:state.braking*clamp(((wheel.tyreHeat||0)/wheel.load-.52)/1.78)*.36
        const tractionRelief=!wet&&wheel.tc?clamp(wheel.tcRelease||0)*(1-treadSpin):0
        const rollingSlip=clamp((scrubSpeed-1.4)/3.2)*(1-Math.max(absRelief,tractionRelief))
        const slipping=wet?wheel.slip:wheel.slip*Math.max(rollingSlip,clamp((sideSpeed-alongSpeed*.084-.6)/3.2))
        const skid=Math.max(wet?locked:dragged,scrub,clamp((Math.max(slipping,drift,driveSlip,sideways,spin)-.12)*1.45))
        const smokeSlip=Math.max(skid,scuff*Math.max(locked,wet?treadSpin:driveSlip),drift)
        state.dirt=Math.max(loose,paver*.19,wheel.dirt||0)
        const idleTread=!wet&&!effort&&!smokeSlip&&!state.dirt&&!curb&&!carrying
        const contact=Math.sqrt(clamp(wheel.load/wheel.staticLoad,0,1.44))
        const forward=(wheel.front?1:-1)*car.base/2
        const position=state.next,previous=state.previous
        const headingEast=east*steerCos+west*steerSin,headingWest=west*steerCos-east*steerSin
        position.axisX=headingWest;position.axisZ=headingEast
        const deltaX=forward*east+offset*west,deltaZ=-forward*west+offset*east
        const across=forward*forwardSin+offset*forwardCos
        const contactStation=station+forward*forwardCos-offset*forwardSin
        const contactIndex=Math.floor(contactStation/path.step)
        position.index=contactIndex;position.heightReady=false
        position.x=centerX+deltaX;position.z=centerZ+deltaZ
        const wheelBaseY=centerY+forward*forwardSlope+offset*sideSlope
        position.y=wheelBaseY+.013
        position.hubY=wheelBaseY+.008+hubHeight(wheel)
        if(idleTread&&!state.active&&!smokePending){
          disconnect(state)
          rememberRoll(state,position,wheel,contactStation,rollingSpeed,slidingSpeed,sideSlope*steerCos-forwardSlope*steerSin)
          continue
        }
        const cleanStart=state.cleanRoll&&!wet&&state.contact.distanceToSquared(position)<(wheelSpeed*dt*1.7+.69)**2
        state.slipOnset=cleanStart&&Math.max(dragged,driveSlip)>.25&&state.cleanRim*wheel.rimSpeed>=0&&Number.isFinite(state.contactSpin)&&Number.isFinite(wheel.spin)
        state.onsetTiming=state.slipOnset?rollingTiming(state.cleanRim,wheel.rimSpeed,(state.contactSpin-wheel.spin)*(wheel.rollingRadius??wheel.radius),dt):0
        state.cleanRoll=false
        const gravel=loose>0&&(wheel.gravelShare!=null?wheel.gravelShare>0:gravelContact(path,here,station,side,wheel,forwardSin,forwardCos))
        const gravelShare=gravel?clamp(wheel.gravelShare??loose,0,loose):0
        const grassShare=loose-gravelShare
        state.gravel=gravel
        const waterFilm=wet&&loose<1
        const surfaceKind=waterFilm?'water':loose?(gravel?'gravel':'soil'):paver?'paver':'road'
        const sameWheel=state.rolling&&state.contact.distanceToSquared(position)<(wheelSpeed*dt*1.7+.69)**2
        const linked=sameWheel&&state.surfaceKind===surfaceKind
        if(!sameWheel&&!flight)state.disc.active=false
        const discCarry=wet&&state.disc.active
        const inactive=!smokePending&&!discCarry&&!carrying&&(resting&&!waterFilm||idleTread)
        if(inactive&&!state.active){disconnect(state);continue}
        if(wet)releaseWater(wheel,sim.clock,wheelSpeed,settings.wear,sameWheel,yaw-here.yaw+wheel.steer,rival)
        const waterLink=wet&&sameWheel&&(waterFilm||state.depth>0)
        if(state.rolling&&!linked){
          state.mud=state.grit=0
          if(!sameWheel){state.vapor=state.drops=0;state.active=false}
          state.burns=0
        }
        const sampleStation=wheel.waterStation??((rival?.previousDistance??station)+wheel.arm*forwardCos-offset*forwardSin)
        const tunnel=wet&&path.track.id==='MC'
        const previousStation=tunnel&&sameWheel?state.waterStation:sampleStation
        const cover=tunnel?shelter(path.track,sampleStation):0
        const exposure=waterFilm?(1-cover)/(1-.9*cover):0
        const roadDepth=waterFilm?wheel.water*exposure:0
        const previousFilm=wet&&sameWheel?state.treadFilm:landingFilm
        const wearGap=settings.wear===false?0:((wheel.innerWear??wheel.wear??0)-(wheel.outerWear??wheel.wear??0))*.5
        const wear=settings.wear===false?0:clamp((wheel.wear||0)+wearGap*(wheel.shoulderBias||0))
        const tread=1-.68*wear
        const filmCapacity=.54*tread
        const measuredSpin=sameWheel&&Number.isFinite(state.contactSpin)&&Number.isFinite(wheel.spin)
        const rotation=measuredSpin?Math.abs(wheel.spin-state.contactSpin):rim*(sameWheel?dt:Math.min(dt,1/120))/(wheel.rollingRadius??wheel.radius)
        const previousRim=sameWheel?Math.abs(state.jet.discharge):0
        const rimSum=previousRim+rim
        const reversal=sameWheel&&state.jet.discharge*wheel.rimSpeed<0?previousRim/rimSum:0
        const travelAngle=reversal?reversalAngle(previousRim,rim,reversal,dt,wheel.rollingRadius??wheel.radius):rotation
        const carriedFilm=sameWheel&&previousFilm?Math.min(filmCapacity,previousFilm)*Math.exp(-travelAngle/(2*Math.PI*1.13*tread)-dt*2.4):Math.min(filmCapacity,previousFilm)
        const residue=waterFilm?Math.max(0,carriedFilm-roadDepth)*(1-loose):0
        const squeeze=waterFilm?clamp(1-rim/Math.max(wheelSpeed,1.9)):0
        const film=waterFilm?roadDepth+residue*(1-squeeze):0
        const rollingFlow=clamp((wheelSpeed-2)/20),slidingFlow=clamp((wheelSpeed-1.9)/6)
        const motion=Math.max(rollingFlow,locked*slidingFlow,spin*(wet?.32:1))
        const heat=clamp((wheel.temperature-sim.setup.optimum+12)/55)
        const treadLoad=clamp(wheel.load/wheel.staticLoad)
        const footprint=wet||!wheel.hotPressureKPa||wheel.contactArea==null?1:
          clamp(wheel.contactArea*wheel.hotPressureKPa*1164/wheel.staticLoad)
        const support=Math.min(contact,treadLoad*2)*(1-clamp(wheel.hydro||0))*(.68+.32*footprint)
        const slidingMotion=Math.max(motion,dragged,driveSlip,drift)
        const rubberStrength=wet?.78+heat*.11+locked*.16:.61+heat*.11+slideWork*.14+dragged*.24+driveSlip*.1
        const landingScuff=wet?0:clamp(landingHeat/(wheel.staticLoad*12))*clamp((wheelSpeed-1.2)/5.8)*.68*support*.68
        const intensity=slidingMotion*clamp(brake+skid*rubberStrength)*support
        const asphalt=treadCoverage(wheel)
        position.band=treadBand(wheel)
        position.dirt=clamp(wheel.dirt||0)
        const transfer=position.dirt*motion*support*(wet?.46:.37)
        const rubberDeposit=intensity*(wet?.21:.68)
        if(wet){position.strength=Math.max(rubberDeposit,transfer);position.treadDirt=position.dirt}
        else dryDeposit(position,rubberDeposit,transfer)
        const deposit=position.strength
        const clearing=waterFilm?clamp((roadDepth-.045)/.34)*.105:0
        const imprint=waterFilm?Math.max(clearing,clamp(residue/.28)*.19)*clamp((wheelSpeed-1.9)/5)*support*detail:0
        position.strength=Math.max(deposit,imprint)
        position.intensity=Math.sqrt(asphalt)*position.strength
        if(state.active&&(!asphalt||position.band!==previous.band)){
          const leavingWater=wet&&sameWheel&&state.depth>0&&previous.strength>.016
          if(position.strength>.016||leavingWater)treadBoundary(previous,position,contactStation,wheel.spin,time,wheel,wheelSpeed)
          state.active=false;state.burns=0
        }
        const record=position.intensity>(state.active?.016:.028)
        const landingMark=landingScuff*Math.sqrt(asphalt)>.028
        const distance=state.active?Math.hypot(previous.x-position.x,previous.z-position.z):0
        const burning=record&&!wet&&wheelSpeed<1.9&&driveSlip>(state.burns?.2:.3)
        const waterShare=imprint>0?imprint/(imprint+deposit):0
        const waterStep=.32+(.43+(1-detail)*.7)*(1-clamp(residue/.06))
        const traceSpacing=spacing&&asphalt===1&&Math.abs(side+across)<(here.width??path.track.width)-.6
          ?spacing*(1-T.MathUtils.smoothstep(Math.abs(here.curve||0),.003,.03)):0
        const traceStep=slowing?clamp(wheel.contactLength??.15,.06,.18):burning||state.burns ? .12 : Math.min(1.7,.24+(waterStep-.24)*waterShare+traceSpacing)
        const recovery=!wet&&!record&&state.active&&sameWheel&&asphalt>0&&rim>1.4&&scrubSpeed<Math.max(1.4,hub*.12)&&sideSpeed<alongSpeed*.14+1.6
        const rollOut=recovery&&!state.burns&&distance>motionStep&&time-previous.time<=.075&&
          Math.max(previous.dragged,previous.driveSlip)>.25&&Math.abs(previous.rim-wheel.rimSpeed)>.28*Math.max(1,rim,Math.abs(previous.rim))
        if(!record&&!rollOut&&state.active&&sameWheel&&asphalt>0&&distance>(state.burns?(wheel.contactLength??.15)*.5:.015)){
          const pending=Math.hypot(previous.x-state.contact.x,previous.z-state.contact.z)
          treadBoundary(previous,position,contactStation,wheel.spin,time,wheel,wheelSpeed,true,pending,recovery)
        }
        const changingSide=!wet&&state.active&&previous.slide*slidingSpeed<0&&Math.max(previous.drift,drift)>.14
        const change=!wet&&state.active&&distance>motionStep*.5&&(changingSide||
          Math.abs(previous.intensity-position.intensity)>.16||Math.abs(previous.drift-drift)>.2||
          Math.abs(previous.dragged-dragged)>.22||Math.abs(previous.driveSlip-driveSlip)>.22)
        const launch=state.burns&&!burning&&distance>.015
        let trace=rollOut||landingMark||record&&(!state.active||distance>traceStep||change||launch)
        if(trace||burning||state.active&&asphalt<1){
          position.drift=drift;position.dragged=dragged;position.driveSlip=driveSlip
          position.transfer=transfer;position.rubber=rubberDeposit
          position.flat=settings.wear===false?0:wheel.flatSpot||0
          position.phase=position.flat?(wheel.spin-wheel.flatAngle)%(2*Math.PI):0
          const dragging=wet?.85*Math.max(sideways,locked,treadSpin):Math.max(.97*dragged,.74*driveSlip,.87*drift,.85*sideways)
          const pattern=slick?0:1-dragging
          position.rollingGrooves=slick?0:1-(settings.wear===false?0:wheel.wear)*.73
          position.grooves=pattern*position.rollingGrooves
          position.persistence=1
          if(wet){
            const wash=1-.65*clamp((roadDepth-.4)/1.75)
            position.deposit=deposit;position.imprint=imprint
            position.wash=wash;position.station=contactStation;position.across=side+across
            treadPersistence(position)
            position.waterLife=wash*(.37+.52*clamp(residue/.19))
          }
          const follow=wet?0:Math.max(drift,sideways,clamp((sideSpeed-alongSpeed*.14)/Math.max(.1,sideSpeed)))
          const slipHeading=wet&&sideways?Math.atan2(crossSpeed,forwardSpeed)-wheel.steer:
            follow?Math.atan2(rollingSpeed<0?-slidingSpeed:slidingSpeed,alongSpeed)*follow:0
          const steer=yaw+wheel.steer+slipHeading
          const aligned=Math.cos(slipHeading),shoulder=sideSign*aligned
          position.pressureBias=-shoulder*(wheel.shoulderBias||0)*.75
          position.rollingBias=slick?0:shoulder*wearGap*.73
          position.grooveBias=position.rollingBias*pattern
          const halfWidth=follow?Math.hypot(width*.46*aligned,(wheel.contactLength??.15)*.5*Math.sin(slipHeading)):width*(.46-.13*sideways)
          const treadWidth=halfWidth*(.75+.25*Math.sqrt(treadLoad))
          position.dx=Math.cos(steer)*treadWidth;position.dz=Math.sin(steer)*treadWidth
          position.dy=here.grade*(position.dx*here.rz-position.dz*here.rx)-here.bank*(position.dx*here.rx+position.dz*here.rz)
          const halfSpan=position.dx*here.rx+position.dz*here.rz
          position.trim=treadTrim(wheel,asphalt,side+across,halfSpan)
          if(Math.abs(position.trim)>=1){trace=false;state.active=false;state.burns=0}
        }
        if(burning&&Math.abs(position.trim)<1){
          if(!trace){
            previous.run=(previous.run+(previous.spin-wheel.spin)/Math.PI)%1
            previous.spin=wheel.spin;previous.time=time
            previous.rim=wheel.rimSpeed||0;previous.hub=wheel.hubSpeed||0;previous.slide=slidingSpeed
            previous.phase=position.phase;previous.flat=position.flat
            previous.grooves=position.grooves;previous.grooveBias=position.grooveBias
          }
          const patchLength=clamp(wheel.contactLength??.15,.05,.24)
          const along=(position.x-state.burnX)*headingEast-(position.z-state.burnZ)*headingWest
          const acrossPatch=(position.x-state.burnX)*headingWest+(position.z-state.burnZ)*headingEast
          if(!state.burns||Math.abs(along)>patchLength*.8||Math.abs(acrossPatch)>width*.6){
            state.burnX=position.x;state.burnZ=position.z;state.burns=0
            state.burnTurns=0
          }
          const radius=wheel.rollingRadius??wheel.radius
          const turns=measuredSpin?travelAngle/(2*Math.PI):rim*Math.min(dt,1/120)/(2*Math.PI*radius)
          const scrubTurns=Math.max(0,turns-hub*dt/(2*Math.PI*radius))
          state.burnTurns+=scrubTurns*driveSlip*support
          const refresh=time-state.lastBurn>dryTreadLife*.5
          if(!state.burns||state.burns<3&&state.burnTurns>=.95||refresh&&state.burnTurns>0){
            burnPatch(position,wheel,contactStation,time,state.burns?.57:.33+.24*clamp(state.burnTurns/.95))
            state.burnTurns=state.burns<2?Math.max(0,state.burnTurns-.95):0
            state.lastBurn=time;state.burns++
          }
        }else state.burns=0
        if(trace){
          position.station=contactStation;position.time=time
          position.nearEdge=asphalt<1||Math.abs(side+across)>(here.width??path.track.width)-.6
          if(state.active&&previous.dx*position.dx+previous.dz*position.dz<0){
            position.dx*=-1;position.dy*=-1;position.dz*=-1
            position.pressureBias*=-1;position.grooveBias*=-1;position.rollingBias*=-1
            position.trim*=-1
          }
          contactHeight(position)
          position.heightReady=true
          const interval=state.active?time-previous.time:0
          const limit=Math.min(26,wheelSpeed*Math.min(interval,.15)*1.7+0.69)
          const linked=state.active&&distance<limit&&Math.abs(previous.station-contactStation)<limit*1.6
          position.spin=wheel.spin
          position.rim=wheel.rimSpeed||0;position.radius=wheel.rollingRadius??wheel.radius
          position.hub=wheel.hubSpeed||0;position.slide=slidingSpeed
          position.crossingSlip=!wet&&linked&&(changingSide||(previous.rim-previous.hub)*(position.rim-position.hub)<0&&
            Math.max(Math.abs(previous.rim-previous.hub),scrubSpeed)>1.4)
          position.motionStep=motionStep;position.motionLimit=motionLimit
          position.motionSample=!wet&&linked&&interval>0&&interval<=.18&&distance>motionStep&&(
            position.crossingSlip||previous.rim*position.rim<0||Math.abs(position.rim-previous.rim)>.28*Math.max(1,rim,Math.abs(previous.rim)))
          if(position.motionSample)position.spinTiming=rollingTiming(previous.rim,position.rim,(previous.spin-position.spin)*position.radius,interval)
          if(linked&&position.flat){
            const expected=position.phase+previous.spin-position.spin
            if(previous.flat)previous.phase+=Math.round((expected-previous.phase)/(2*Math.PI))*2*Math.PI
            else previous.phase=expected
          }
          position.run=linked?previous.run+(previous.spin-position.spin)/Math.PI:wet?0:(-position.spin/Math.PI)%1
          if(linked)treadPath(previous,position,distance,wheel)
          else if(!wet&&touchDown&&landingHeat&&!burning)landingTread(position,wheel,wheelSpeed,contactTime,rollingSpeed,slidingSpeed,landingScuff)
          else if(state.slipOnset&&state.band===position.band&&!burning)onsetTread(position,state,wheel,dt,wheelSpeed,state.onsetTiming)
          else if(record&&(sameWheel||cleanStart)&&!state.active&&!burning){
            const fade=(cleanStart||state.asphalt>0)&&state.band===position.band
            treadBoundary(position,state.contact,state.station,state.contactSpin,time-dt,wheel,wheelSpeed,fade)
          }
          position.run%=1
          state.previous=position;state.next=previous;state.active=record
        }else if(!record)state.active=false
        if(inactive&&!record){
          disconnect(state)
          if(idleTread&&!resting)rememberRoll(state,position,wheel,contactStation,rollingSpeed,slidingSpeed,sideSlope*steerCos-forwardSlope*steerSin)
          continue
        }
        const rollingSlope=forwardSlope*steerCos+sideSlope*steerSin
        const crossSlope=sideSlope*steerCos-forwardSlope*steerSin
        const rimSpeed=wheel.rimSpeed??rollingSpeed,hubSpeed=wheel.hubSpeed??rollingSpeed
        const releaseSpeed=rollingSpeed+Math.max(spin,treadSpin,locked)*(rimSpeed-hubSpeed)
        outlet.axisX=headingWest;outlet.axisZ=headingEast;outlet.grade=rollingSlope;outlet.bank=crossSlope
        outlet.discharge=rimSpeed;outlet.slide=slidingSpeed;outlet.rollingSpeed=rollingSpeed
        outlet.hubSpeed=hubSpeed
        outlet.tread=car.type==='F'?rimSpeed:0
        outlet.spinning=measuredSpin?spinDuration(rotation/(2*Math.PI),wheel.rollingRadius??wheel.radius,dt,Math.abs(state.jet.discharge),rim):1
        outlet.spinTiming=!wet&&measuredSpin?rollingTiming(state.jet.discharge,rimSpeed,(state.contactSpin-wheel.spin)*(wheel.rollingRadius??wheel.radius),dt):null
        outlet.spin=treadSpin
        outlet.squeeze=squeeze
        outlet.contactLength=wheel.contactLength??.15
        outlet.rollingRadius=wheel.rollingRadius??wheel.radius
        outlet.crest=waterFilm?Math.max(curb*clamp((wheel.curb||0)*.66+Math.max(0,wheel.bumpVelocity||0)*.33),wheel.curbPeak||0):0
        const halfPatch=width*.46
        patch.set(headingWest,crossSlope,headingEast).multiplyScalar(halfPatch)
        const along=wheel.arm*forwardCos-offset*forwardSin
        const roadSide=side+wheel.arm*forwardSin+offset*forwardCos-.5*here.curve*along*along
        const shoulderAxis=roadSide*(headingWest*here.rx+headingEast*here.rz)
        const outside=Math.sign(shoulderAxis)||sideSign
        const priorAxis=sameWheel?state.jet.shoulderAxis:shoulderAxis
        outlet.shoulderAxis=shoulderAxis
        outlet.shoulderChange=priorAxis*shoulderAxis<0?priorAxis/(priorAxis-shoulderAxis):0
        const dustyShare=wet?loose:clamp(loose+paver)
        const margin=dustyShare>0?outside*(1-dustyShare):0
        const drainage=-outside*dustyShare
        const reach=halfPatch+.5*outlet.contactLength
        const tunnelEdge=tunnel&&sameWheel&&((cover===1)!==(state.cover===1))
        outlet.tunnelEdge=tunnel&&(tunnelEdge||cover>1-reach/5||sameWheel&&state.cover>1-state.jet.reach/5)
        outlet.reach=reach
        outlet.waterStation=sampleStation;outlet.previousStation=previousStation
        const displaced=roadDepth?clamp(Math.sqrt(roadDepth/.52*clamp(width/.27,.65,1.54))+wheel.hydro,0,1.65)*clamp(roadDepth/.16):0
        const pool=waterFilm?poolAt(state,roadDepth,0):0
        const flowTime=waterLink?dt:Math.min(dt,1/120)
        const rate=sprayRate*motion*contact
        const ejection=waterEjection(rollingFlow,slidingFlow,squeeze,treadSpin)
        outlet.throwStrength=clamp(ejection/.32)
        const density=waterFilm?sprayRate*ejection*contact*displaced:0
        const friction=smokeSlip?clamp(((wheel.tyreHeat||0)/Math.max(wheel.load,wheel.staticLoad*.25)-.45)/5.55):0
        const cooling=waterFilm?clamp(film/.55):0
        const roadRinse=clamp(roadDepth/.55)
        const dryGrip=waterFilm?(1-cooling*treadLoad)*(1-cooling)*(1-wheel.hydro):1
        outlet.locked=locked;outlet.quench=1-dryGrip
        outlet.driveSmoke=driveSlip*(1-locked)
        outlet.sideSmoke=drift*(1-.72*locked)
        const churn=clamp(Math.abs(slidingSpeed)*.086+treadSpin*.64+locked*.37)
        outlet.release=releaseSpeed;outlet.churn=churn
        outlet.soilLoad=clamp(position.dirt+grassShare*.62+gravelShare*.22)
        outlet.silt=waterFilm?clamp((position.dirt+grassShare*.62+gravelShare*.22)/(1+film*.85)):0
        const travelSpeed=Math.max(3,Math.hypot(forwardSpeed,crossSpeed))
        const trailing=clamp(.5-.5*((wheel.front?1:-1)*forwardSpeed+sideSign*crossSpeed)/travelSpeed)
        const mist=(9+15*trailing)*(0.68+pace*0.87)
        const mistRate=waterFilm?density*mist*mistDetail/dt:0
        const hardShare=1-loose,hardMargin=-outside*loose
        if((waterLink||waterFilm)&&hardShare<1){
          carryProbe.treadWidth=width;carryProbe.contactLength=wheel.contactLength
        }
        const shoulder=sameWheel&&!path.track.city&&Math.abs(roadSide)>(wheel.surface?.width??here.width??path.track.width)+.94
        const sweptShoulder=shoulder&&(hardShare>0||state.hardShare>0)&&state.contact.distanceToSquared(position)>.52
        let crossing=sameWheel&&(state.hardShare!==hardShare||state.contactGravel!==gravelShare)
        const smokeCrossing=sameWheel&&(smokePending||friction&&dryGrip)&&state.paver!==paver
        const wetPavers=waterLink&&!path.track.city&&state.paver!==paver
        const surfaceSteps=crossing||sweptShoulder||smokeCrossing||wetPavers?carrySurface(position,state,contactStation,wheel,hardShare,gravelShare):1
        let changedWidth=sameWheel&&state.hardShare!==hardShare
        const firstWater=state.hardShare-.65*state.paver,lastWater=hardShare-.65*paver
        let changedWater=wetPavers
        if(sweptShoulder){
          for(let probe=1;probe<surfaceSteps;probe++){
            if(carryProfile[probe]!==hardShare)changedWidth=true
            if(carryWater[probe]!==lastWater)changedWater=true
            if(changedWidth||carryGravel[probe]!==gravelShare)crossing=true
          }
        }
        const acrossSteps=waterLink&&changedWidth?surfaceSteps:0
        let segments=0
        if(tunnel){
          if(waterLink)segments=tunnelProfile(previousStation,sampleStation,acrossSteps,state.cover,cover)
          state.waterStation=sampleStation
        }else if(waterLink&&(changedWidth||changedWater)){
          segments=surfaceSteps
          const minimum=Math.min(firstWater,lastWater),maximum=Math.max(.35,firstWater,lastWater)
          waterProfile[0]=0;waterProfile[segments]=1
          waterExposure[0]=waterExposure[segments]=1
          for(let sample=1;sample<segments;sample++){
            const paving=carryWater[sample]
            waterProfile[sample]=firstWater===lastWater?sample/segments:clamp((paving-firstWater)/(lastWater-firstWater))
            waterExposure[sample]=paving<minimum?paving/minimum:paving>maximum?paving/maximum:1
          }
        }
        if(wet){
          let dryTime=sameWheel?state.dryTime:0
          if(segments&&(!roadDepth||!state.depth)){
            let drySteps=0
            while(drySteps<segments){
              const index=roadDepth?drySteps+1:segments-drySteps-1
              if(depthAt(state.depth,roadDepth,index/segments,segments)>0)break
              drySteps++
            }
            dryTime+=dt*drySteps/segments
          }else if(!roadDepth&&!state.depth)dryTime+=dt
          if(!sameWheel||dryTime>=.12&&(!state.depth||!waterLink)||!ejection&&!state.mistRate&&!state.dropRate){
            state.vapor=state.mistPhase;state.drops=state.dropPhase
          }
          state.dryTime=roadDepth?0:dryTime
        }
        const mistFlow=waterLink?meanFlow(state.mistRate,mistRate,segments):mistRate
        const vapor=flowTime*mistFlow
        const debrisKind=loose?(gravel?'gravel':'soil'):curb?'curb':paver?'paver':'residue'
        const linkedDebris=linked&&state.debrisKind===debrisKind
        const debrisTime=linkedDebris?dt:Math.min(dt,1/120)
        const lateralScrub=clamp((Math.abs(slidingSpeed)-1.6)/9)
        const debrisRate=sprayRate*Math.max(rollingFlow,locked*slidingFlow,treadSpin,lateralScrub)*contact/dt
        if(!linkedDebris)state.mud=state.grit=0
        const sheddingRate=position.dirt*hardShare*(1+wheel.slip*1.65)*(wet?33/48:1)
        const shedDust=wet?0:debrisRate*sheddingRate*12
        const dustRate=debrisRate*(wet?0:paver*(5+churn*12))+shedDust
        const muddyMist=debrisTime*(linkedDebris?(state.dustRate+dustRate)*.5:dustRate)
        outlet.wake=0
        outlet.rollup=waterFilm?trailing*T.MathUtils.smoothstep(travelSpeed,12,64)*clamp(roadDepth/.58):0
        if(waterFilm&&flow&&(wheel.front?forwardSpeed<0:forwardSpeed>0)){
          const damage=body.damage
          const spread=wheel.front?flow*(.58*damage.front+.32*(sideSign>0?damage.right:damage.left)+.1*damage.rear):wakeSpread(sim,rival,flow,sideSign)
          outlet.wake=spread*Math.abs(forwardSpeed)/travelSpeed
        }
        outlet.pace=pace;outlet.mistGain=mistGain;outlet.washGain=washGain
        if(smokePending||friction&&dryGrip){
          const rubberContact=wet?1:1-position.dirt*(1-.5*slideWork)
          const burn=smokeSlip*(.43*heat+.32*friction+.25*locked)*(1+.26*abrasiveContact(wheel))*dryGrip*rubberContact
          const smokeMotion=Math.max(slidingMotion,scuff,clamp((sideSpeed-1.6)/8))
          const smokeSpan=clamp(1-loose-paver)
          const smokeRate=sprayRate/dt*smokeMotion*(wet?contact:support)*dryGrip*clamp(friction*4)*(smokeSlip*rubberContact*31+burn*27)*smokeDetail
          const landingSmoke=clamp(landingHeat/(wheel.staticLoad*12))*smokeSpan*support*dryGrip
          tyreSmoke(state,position,wheel,contactStation,sameWheel,dt,smokeRate,burn,rival,landingSmoke,smokeSpan,outside,surfaceSteps>1?surfaceSteps:0,cleanStart,contactTime)
        }else{
          state.smokeRate=state.smokeHeat=state.smokeCount=0
          state.smokeSpan=clamp(1-loose-paver);state.smokeCenter=-outside*(1-state.smokeSpan)
          state.smokeBias=-sideSign*(wheel.shoulderBias||0)
          state.smokePressure=state.smokeBias*.75
        }
        state.vapor+=vapor
        state.mud=muddyMist?state.mud+muddyMist:0
        while(state.vapor>=1||state.mud>=1){
          const mixedMud=state.mud>=1
          const age=mixedMud?--state.mud/muddyMist:--state.vapor/vapor
          const liquid=!mixedMud
          const lag=mixedMud?(linkedDebris?waterLag(age,state.dustRate,dustRate):0):waterLink?flowLag(age,state.mistRate,mistRate,segments,mistFlow):0
          const localPool=liquid?poolAt(state,roadDepth,lag,segments):0
          const sample=sampleJet(state.jet,lag)
          if(liquid&&!sample.throwStrength)continue
          const face=liquid?waterFace(sample,sideSign):sideSign
          const localShed=mixedMud&&lag?shedDust+(state.shedDust-shedDust)*lag:shedDust
          const dustSample=mixedMud?Math.random()*(lag?dustRate+(state.dustRate-dustRate)*lag:dustRate):0
          const shedding=mixedMud&&dustSample<localShed
          if(liquid){
            if(!waterSource(position,state,sample,lag,drainage,hardShare,face,false,acrossSteps,outside,contactStation))continue
          }
          else if(shedding)patchSource(position,state,lag,hardMargin,state.hardMargin)
          else patchSource(position,state,lag,margin,state.margin)
          const road=path.get(jetSegment(state,contactStation,contactIndex,lag,true))
          const {axisX,axisZ,grade,bank,slide,discharge}=sample
          const plume=liquid?sample.wake:0
          // Opposite wheel wakes entrain air behind the trailing axle. Use
          // distance along the run to phase the roll-up, not the frame rate.
          const rollup=liquid?sample.rollup*(.78+.22*localPool):0
          const phase=rollup?(contactStation-lag*dt*sample.rollingSpeed)*.53+.85*sideSign+driver*1.71:0
          const outward=rollup?rollup*(.69+.82*Math.cos(phase)):0
          const upward=rollup?rollup*(.61+.48*Math.sin(phase)):0
          const energy=liquid?.45+.55*sample.throwStrength:1
          const spread=(face*(.32+Math.random()*(1.37+localPool*2.1))*(1+.66*plume)+outward*sideSign)*energy-slide*.047
          const drag=(.012+Math.random()*.073)*(liquid?groundDischarge(sample):discharge)*(1+.31*plume+.22*rollup)
          const dustAlpha=.145+sample.churn*.076
          const alpha=(liquid?(.093+sample.pace*.056+localPool*.073)*sample.mistGain*sample.throwStrength:wet?.08:dustAlpha)*(rival?0.75:1)
          const dustLift=-.14+sample.churn*.72
          const lift=(.48+Math.random()*.87+(liquid?sample.pace*.98+plume*.47+upward:dustLift))*energy
          const duration=wet?.47:.57
          const color=liquid?sample.silt>0?muddyWater.copy(water).lerp(mud,sample.silt*.82):water:wet?mud:soil
          const volume=liquid?alpha*sample.washGain:0
          spray.emit(source,time-lag*dt,spread*axisX-drag*axisZ,lift-drag*grade+spread*bank,spread*axisZ+drag*axisX,
            (duration+Math.random()*.39)*energy,(.46+Math.random()*.44)*energy*(1+.18*rollup),color,alpha/(1+.18*rollup),0,0,volume,false,road,.067,liquid&&!!rival)
        }
        if(!wet)state.vapor=0
        state.dustRate=dustRate;state.shedDust=shedDust
        state.mistRate=mistRate
        const flux=roadDepth&&(detail>0||discCarry||state.dropRate)?waterFlux(wheel,wheelSpeed,contact)*exposure:0
        if(waterFilm&&detail>0||discCarry){
          const direct=roadDepth?brakeSteam(wheel,sim.clock)*exposure:0
          const thrown=direct&&treadSpin?treadSpin*waterFlux(wheel,rim,contact)*exposure:0
          const feed=Math.max(density,rate*.65)*detail/dt
          if(direct&&sameWheel&&!discCarry){
            const disc=state.disc
            discPose(disc,state.contact,state.hubY,state.station,state.jet)
            disc.rate=disc.reserve=disc.rinse=disc.direct=disc.residual=0
            disc.discWater=disc.rotorFilm=disc.pending=disc.pickup=0
            disc.active=true
          }
          const enteringWater=direct&&!state.disc.direct&&sameWheel&&state.depth<=.45&&roadDepth>.45
          const rinseShare=enteringWater?rinseDuration(state.depth,roadDepth,segments):1-(shortFlight||landingGap)/dt
          discSteam(state.disc,wheel,position,contactStation,outlet,dt,scale*(rival?.58:1)*detail,direct,feed,Math.max(flux,thrown),segments,rinseShare)
        }
        const entry=wet?poolEntry(state,roadDepth,segments,waterLink):-1
        if(waterFilm&&detail>0||waterLink&&state.dropRate){
          const compression=flight?clamp((wheel.load/wheel.staticLoad-.36)*.76+Math.max(0,wheel.bumpVelocity||0)*.32+Math.max(0,wheel.velocity||0)*.48):0
          const landing=compression*clamp(flight/.075)*clamp((roadDepth-.13)/.82)
          const crossingPool=entry>=0&&!landing?contact*clamp((travelSpeed-6)/32)*(.5+.5*clamp(width/.27)):0
          const splash=Math.round((landing||crossingPool)*scale*detail*(rival?5:9))
          const dropRate=density*(15+11*trailing)*(0.6+pace)*(rival?0.6:1)*(1+pool*0.86+outlet.crest*.48)*(.73+.54*clamp(flux/32))*dropDetail/dt
          const dropFlow=waterLink?meanFlow(state.dropRate,dropRate,segments):dropRate
          const drops=flowTime*dropFlow
          state.drops+=drops
          let impactDrops=splash
          while(impactDrops||state.drops>=1){
            const impact=impactDrops?landing||crossingPool:0
            if(impact)impactDrops--
            else state.drops--
            const lag=impact?(crossingPool?entry:0):waterLink&&drops?flowLag(state.drops/drops,state.dropRate,dropRate,segments,dropFlow):0
            const localPool=poolAt(state,roadDepth,lag,segments)
            const sample=sampleJet(state.jet,lag)
            if(!impact&&!sample.throwStrength)continue
            const {axisX,axisZ,grade,bank,slide,tread,pace:localPace,spin:localSpin,crest}=sample
            const treadRate=Math.abs(tread)
            const shedding=impact?0:clamp((treadRate-5)/23)*(.33+.12*localPool)
            const face=impact?(impactDrops%2?-sideSign:sideSign):waterFace(sample,sideSign)
            const rotating=shedding&&Math.random()<shedding
            if(!waterSource(position,state,sample,lag,drainage,hardShare,face,rotating,acrossSteps,outside,contactStation))continue
            if(rotating){
              rotatingDrop(position,state,contactStation,contactIndex,lag,sample,face,time-lag*dt)
              continue
            }
            const segment=jetSegment(state,contactStation,contactIndex,lag,true)
            const energy=impact?1:.45+.55*sample.throwStrength
            const spread=face*(0.55+Math.random()*(1.4+localPace*2+localPool*3.2)+crest*.95+impact*1.73)*energy-slide*.11,drag=groundDischarge(sample)*(0.04+Math.random()*0.13)
            const rise=(0.52+Math.random()*(1.22+localPace*1.16+localPool*0.95+localSpin*.61)+crest*.94+impact*1.54)*energy
            source.y+=crest*.052
            debris(segment,source,time-lag*dt,spread*axisX-drag*axisZ,rise,spread*axisZ+drag*axisX,spread*bank-drag*grade,
              0.009+Math.random()*0.012,drop,0.28+Math.random()*0.26,0.008,false,.067,Infinity,0,!!impact)
          }
          state.dropRate=dropRate
        }else if(wet)state.dropRate=0
        if(wet){
          const capacity=filmCapacity
          if(!sameWheel){
            state.treadFilm=Math.min(Math.max(landingFilm,roadDepth),capacity)
            state.treadDrops=landingFilm?landingDrops:state.dropPhase
            if(roadDepth>=landingFilm){state.wetMargin=drainage;state.wetSpan=hardShare}
          }else if(state.depth>=capacity&&roadDepth>=capacity&&!segments){
            state.treadFilm=capacity
            state.wetMargin=drainage;state.wetSpan=hardShare
          }else if(!travelAngle&&!segments&&state.depth===roadDepth){
            state.treadFilm=Math.min(capacity,Math.max(roadDepth,carriedFilm))
            if(roadDepth>=carriedFilm){state.wetMargin=drainage;state.wetSpan=hardShare}
          }else if(state.treadFilm||roadDepth){
            const turns=rotation/(2*Math.PI)
            const steps=segments||Math.min(12,Math.max(1,Math.ceil(Math.abs(state.depth-roadDepth)/.12)))
            const spinning=outlet.spinning
            const amount=scale*detail*clamp(width/.27,.65,1.54)*(rival?5:9)
            let start=0,startDepth=state.depth
            for(let step=1;step<=steps;){
              const boundary=reversal||(previousRim?spinning:1-spinning)
              let end=boundary>start&&boundary<step/steps?boundary:step/steps
              let depth=depthAt(state.depth,roadDepth,end,segments)
              if(startDepth>capacity&&depth<capacity){
                end=start+(end-start)*(startDepth-capacity)/(startDepth-depth)
                depth=capacity
              }
              const split=end<step/steps
              const fractionInStep=split?end*steps-step+1:1
              const startRim=Math.abs(spinAt(state.jet.discharge,outlet.discharge,start,spinning))
              const endRim=Math.abs(spinAt(state.jet.discharge,outlet.discharge,end,spinning))
              const stepTurns=reversal||spinning<1?(startRim+endRim)*(end-start)*dt/(4*Math.PI*outlet.rollingRadius)
                :turns*(rimSum?(startRim+endRim)/rimSum:1)*(end-start)
              const rotationLoss=stepTurns/(1.13*tread)
              const decay=rotationLoss+dt*2.4*(end-start)
              const retainedFilm=state.treadFilm*Math.exp(-decay)
              const remaining=Math.min(capacity,Math.max(depth,retainedFilm))
              const released=Math.max(0,state.treadFilm-remaining)
              if(depth>0&&depth>=remaining){
                const wetSpan=acrossSteps?carryProfile[step-1]+(carryProfile[step]-carryProfile[step-1])*fractionInStep:hardShare
                const wetMargin=-shoulderSide(state,outside,1-end)*(1-wetSpan)
                const replenished=state.treadFilm?clamp(1-retainedFilm/remaining):1
                state.wetMargin+=(wetMargin-state.wetMargin)*replenished
                state.wetSpan+=(wetSpan-state.wetSpan)*replenished
              }
              const loss=rotationLoss?released*rotationLoss/decay*amount:0
              state.treadDrops+=loss
              while(state.treadDrops>=1){
                const fraction=clamp(--state.treadDrops/loss)
                const part=lossLag(fraction,decay,released/state.treadFilm)
                const lag=1-end+(end-start)*waterLag(part,startRim,endRim)
                const sample=sampleJet(state.jet,lag)
                const face=wearGap&&Math.random()<Math.abs(wearGap)*state.wetSpan?sideSign*Math.sign(wearGap):waterFace(sample,sideSign)
                const edge=state.wetMargin+face*(.36+Math.random()*.64)*state.wetSpan
                patchSource(position,state,lag,edge,edge)
                rotatingDrop(position,state,contactStation,contactIndex,lag,sample,face,time-lag*dt)
              }
              state.treadFilm=remaining
              start=end;startDepth=depth
              if(!split)step++
            }
          }
          if(state.treadFilm<.002){state.treadFilm=0;state.treadDrops=state.dropPhase}
          else if(resting&&sameWheel)state.treadDrops+=(state.dropPhase-state.treadDrops)*-Math.expm1(-dt*2.4)
        }
        const previousDepth=sameWheel?state.depth:roadDepth
        state.depth=roadDepth;state.cover=cover
        const shedGrit=debrisRate*detail*sheddingRate*18
        if(!sameWheel&&!state.carryFlight)state.stoneCarry=state.grassCarry=state.stoneCount=state.grassCount=0
        state.carryFlight=false
        const gritFlow=debrisRate*detail
        if(!sameWheel)state.groundCount=state.dustCount=0
        if(loose||state.stoneCarry||state.grassCarry||sameWheel&&state.hardShare<1){
          const count=crossing?surfaceSteps:segments||1
          const previousRinse=sameWheel?state.contactRinse:roadRinse
          const radius=wheel.rollingRadius??wheel.radius
          const previousSpeed=sameWheel?state.jet.discharge:rimSpeed
          const rimSum=Math.abs(previousSpeed)+Math.abs(rimSpeed)
          const reversal=previousSpeed*rimSpeed<0?Math.abs(previousSpeed)/rimSum:0
          const spinning=outlet.spinning
          const turnScale=reversal||spinning<1?dt/(2*Math.PI*radius):rimSum?rotation/(Math.PI*rimSum):0
          const flushScale=(previousRinse||roadRinse)?.42*(sameWheel?dt:flowTime)/(2*Math.PI*radius):0
          const lastJet=sameWheel?state.jet:outlet
          const slideChange=flushScale&&lastJet.slide*outlet.slide<0?lastJet.slide/(lastJet.slide-outlet.slide):0
          const startSlip=lastJet.hubSpeed-lastJet.discharge,endSlip=hubSpeed-rimSpeed
          const slipChange=flushScale&&spinning===1&&startSlip*endSlip<0?startSlip/(startSlip-endSlip):0
          let previousFlush=flushScale?slipAt(lastJet,0)*flushScale:0
          const visibility=scale*detail*(rival?.58:1)
          let start=0
          for(let index=1;index<=count;){
            const boundary=reversal||(previousSpeed?spinning:1-spinning)
            const end=Math.min(index/count,boundary>start?boundary:1,slideChange>start?slideChange:1,slipChange>start?slipChange:1,
              outlet.shoulderChange>start?outlet.shoulderChange:1)
            const split=end<index/count,spanTime=end-start
            const before=crossing?carryProfile[index-1]:hardShare,after=crossing?carryProfile[index]:hardShare
            const beforeGravel=crossing?carryGravel[index-1]:gravelShare,afterGravel=crossing?carryGravel[index]:gravelShare
            const firstPart=clamp(start*count-index+1),lastPart=split?end*count-index+1:1
            const first=before+(after-before)*firstPart,last=before+(after-before)*lastPart
            const unpavedShare=1-(first+last)*.5
            const startGravel=beforeGravel+(afterGravel-beforeGravel)*firstPart
            const endGravel=beforeGravel+(afterGravel-beforeGravel)*lastPart
            const gravelPart=(startGravel+endGravel)*.5
            if(unpavedShare>0){
              const previousFlow=sameWheel?state.gritFlow:gritFlow
              const startFlow=previousFlow+(gritFlow-previousFlow)*start
              const endFlow=previousFlow+(gritFlow-previousFlow)*end
              const startGrit=startFlow*((1-first)*28+startGravel*21)
              const endGrit=endFlow*((1-last)*28+endGravel*21)
              const amount=(startGrit+endGrit)*.5*(sameWheel?dt:debrisTime)*spanTime
              state.groundCount+=amount
              while(state.groundCount>=1){
                const part=waterLag(--state.groundCount/amount,startGrit,endGrit)
                const lag=sameWheel?1-end+part*spanTime:0
                const span=1-last+(last-first)*part
                const edge=(Math.random()*2-1)*span+shoulderSide(state,outside,lag)*(1-span)
                patchSource(position,state,lag,edge,edge)
                const stoneRate=49*(endFlow*endGravel*(1-part)+startFlow*startGravel*part)
                const looseStone=Math.random()*(endGrit+(startGrit-endGrit)*part)<stoneRate
                groundChip(state,contactStation,contactIndex,lag,sideSign,time,dt,wet,true,looseStone,false)
              }
              const previousDust=sameWheel?state.dustFlow:debrisRate
              const previousChurn=sameWheel?state.jet.churn:churn
              const startDust=previousDust+(debrisRate-previousDust)*start
              const endDust=previousDust+(debrisRate-previousDust)*end
              const startChurn=14*(previousChurn+(churn-previousChurn)*start)
              const endChurn=14*(previousChurn+(churn-previousChurn)*end)
              const startMist=startDust*((1-first)*(16+startChurn)+startGravel*12)
              const endMist=endDust*((1-last)*(16+endChurn)+endGravel*12)
              const mistAmount=(startMist+endMist)*.5*(sameWheel?dt:debrisTime)*spanTime
              state.dustCount+=mistAmount
              while(state.dustCount>=1){
                const part=waterLag(--state.dustCount/mistAmount,startMist,endMist)
                const lag=sameWheel?1-end+part*spanTime:0
                const margin=shoulderSide(state,outside,lag)*(last+(first-last)*part)
                patchSource(position,state,lag,margin,margin)
                const road=path.get(jetSegment(state,contactStation,contactIndex,lag,true))
                const sample=sampleJet(state.jet,lag)
                const stoneRate=endDust*endGravel*(28+endChurn)*(1-part)+startDust*startGravel*(28+startChurn)*part
                const gravelDust=Math.random()*(endMist+(startMist-endMist)*part)<stoneRate
                const discharge=groundDischarge(sample)
                const motion=clamp(Math.hypot(sample.slide,discharge,sample.rollingSpeed*.55)/15)
                const spread=sideSign*(.32+Math.random()*1.37)*(.28+motion*.72)-sample.slide*.047
                const drag=(.012+Math.random()*.073)*discharge
                const moisture=wet?clamp(depthAt(previousDepth,roadDepth,1-lag,segments)/.55):0
                const mudAlpha=(.062+.069*sample.soilLoad+.027*sample.churn)*(1-.36*moisture)
                const alpha=(wet?mudAlpha:(gravelDust?.21:.145)+sample.churn*.076)*(rival?.75:1)
                const lift=((gravelDust?.77:.34)+Math.random()*.87+sample.churn*.72)*(1-.31*moisture)*(.34+.66*motion)
                const duration=wet?.51-.16*moisture:gravelDust?1.03:.57
                spray.emit(source,time-lag*dt,spread*sample.axisX-drag*sample.axisZ,lift-drag*sample.grade+spread*sample.bank,
                  spread*sample.axisZ+drag*sample.axisX,duration+Math.random()*.39,.46+Math.random()*.44,
                  wet?mud:gravelDust?dust:soil,alpha,0,0,0,false,road,.067,false)
              }
            }
            const firstSpeed=Math.abs(spinAt(previousSpeed,rimSpeed,start,spinning))
            const lastSpeed=Math.abs(spinAt(previousSpeed,rimSpeed,end,spinning))
            const startTurns=rimSum?firstSpeed*turnScale:rotation/(2*Math.PI)
            const endTurns=rimSum?lastSpeed*turnScale:startTurns
            const turns=(startTurns+endTurns)*.5*spanTime
            const pickup=-Math.expm1(-turns*unpavedShare*support)
            const stonePart=unpavedShare?clamp(gravelPart/unpavedShare):0
            const shoulderFace=sameWheel?shoulderSide(state,outside,1-(start+end)*.5):outside
            if(pickup&&last>=first)collectSoil(state,pickup,stonePart,unpavedShare,shoulderFace)
            const startRinse=clamp(depthAt(previousDepth,roadDepth,start,segments)/.55)
            const endRinse=clamp(depthAt(previousDepth,roadDepth,end,segments)/.55)
            const rolling=1+wheel.slip*.65
            const startFlush=previousFlush
            const endFlush=flushScale?slipAt(lastJet,end)*flushScale:0
            previousFlush=endFlush
            const startWash=(startTurns*.55+startFlush)*startRinse
            const endWash=(endTurns*.55+endFlush)*endRinse
            const firstFlow=first*startTurns*rolling,lastFlow=last*endTurns*rolling
            const firstStone=firstFlow+startWash*wetContact(state.stoneMargin,state.stoneSpan,first,shoulderFace)
            const lastStone=lastFlow+endWash*wetContact(state.stoneMargin,state.stoneSpan,last,shoulderFace)
            const firstGrass=firstFlow+startWash*wetContact(state.grassMargin,state.grassSpan,first,shoulderFace)
            const lastGrass=lastFlow+endWash*wetContact(state.grassMargin,state.grassSpan,last,shoulderFace)
            const film=wet?clamp((previousFilm+(state.treadFilm-previousFilm)*(start+end)*.5)/.54):0
            const dampness=Math.max(film,(startRinse+endRinse)*.5)
            const stoneDecay=(firstStone+lastStone)*.5*spanTime*1.12
            const grassDecay=(firstGrass+lastGrass)*.5*spanTime*(.76-.29*dampness)
            const stoneLoss=state.stoneCarry?-Math.expm1(-stoneDecay):0
            const grassLoss=state.grassCarry?-Math.expm1(-grassDecay):0
            const stones=state.stoneCarry*stoneLoss
            const blades=state.grassCarry*grassLoss
            state.stoneCarry-=stones;state.grassCarry-=blades
            const stoneRelease=visibility*stones*5,grassRelease=visibility*blades*4
            state.stoneCount+=stoneRelease;state.grassCount+=grassRelease
            while(state.stoneCount>=1||state.grassCount>=1){
              const stoneChip=state.stoneCount>=1
              const remainder=clamp(stoneChip?--state.stoneCount/stoneRelease:--state.grassCount/grassRelease)
              const decay=stoneChip?stoneDecay:grassDecay
              const distance=lossLag(remainder,decay,stoneChip?stoneLoss:grassLoss)
              const part=stoneChip?waterLag(distance,firstStone,lastStone):waterLag(distance,firstGrass,lastGrass)
              const lag=sameWheel?1-end+part*spanTime:0
              const rinse=clamp(depthAt(previousDepth,roadDepth,1-lag,segments)/.55)
              const moisture=wet?Math.max(rinse,clamp((state.treadFilm+(previousFilm-state.treadFilm)*lag)/.54)):0
              const span=last+(first-last)*part
              const sample=sampleJet(state.jet,lag)
              const overlap=stoneChip?wetContact(state.stoneMargin,state.stoneSpan,span,shoulderFace):wetContact(state.grassMargin,state.grassSpan,span,shoulderFace)
              const flushing=(endFlush+(startFlush-endFlush)*part)*rinse*overlap
              const shedding=(endTurns+(startTurns-endTurns)*part)*(rolling*span+.55*rinse*overlap)
              const flushed=flushing>0&&Math.random()*(shedding+flushing)<flushing
              const edge=carriedEdge(state,stoneChip,flushed?span:1,shoulderFace)
              patchSource(position,state,lag,edge,edge)
              const angle=flushed?.12+.24*Math.random():.38+.67*Math.random()
              const discharge=flushed?sample.rollingSpeed:sample.discharge
              const height=treadSource(position,state,contactStation,contactIndex,lag,sample,angle,discharge,flushed)
              if(!height)continue
              carriedChip(source.segment,time-lag*dt,sample,sideSign,angle,height,stoneChip,moisture,flushed)
            }
            if(pickup&&last<first)collectSoil(state,pickup,stonePart,unpavedShare,shoulderFace)
            start=end
            if(!split)index++
          }
          if(state.stoneCarry<.001)state.stoneCarry=0
          if(state.grassCarry<.001)state.grassCarry=0
          if(!state.stoneCarry)state.stoneCount=0
          if(!state.grassCarry)state.grassCount=0
        }
        if(!loose)state.groundCount=state.dustCount=0
        const gritRate=gritFlow*(curb*11+paver*(3+churn*4))+shedGrit
        const grit=debrisTime*(linkedDebris?(state.gritRate+gritRate)*.5:gritRate)
        const gritShare=curb||paver
        let gritMargin=outside*(1-gritShare)
        if(curb&&curb<1){
          const edge=Math.abs(roadSide)-(wheel.surface?.width??here.width??path.track.width)
          if(Math.abs(edge-1.05)<=width*.5)gritMargin*=-1
          else if(Math.abs(edge)>width*.5)gritMargin=0
        }
        state.grit=grit?state.grit+grit:0
        while(state.grit>=1){
          state.grit--
          const lag=linkedDebris?waterLag(state.grit/grit,state.gritRate,gritRate):0
          const material=Math.random()*(lag?gritRate+(state.gritRate-gritRate)*lag:gritRate)
          const localShed=lag?shedGrit+(state.shedGrit-shedGrit)*lag:shedGrit
          const shedding=material<localShed
          const edge=Math.random()*2-1
          if(shedding)patchSource(position,state,lag,hardMargin+edge*hardShare,state.hardMargin+edge*state.hardShare)
          else patchSource(position,state,lag,gritMargin+edge*gritShare,state.gritMargin+edge*state.gritShare)
          groundChip(state,contactStation,contactIndex,lag,sideSign,time,dt,wet,false,false,shedding)
        }
        state.contact.copy(position);state.rolling=true;state.surfaceKind=surfaceKind;state.station=contactStation
        state.asphalt=asphalt;state.band=position.band;state.paver=paver
        state.contactSpin=wheel.spin;state.contactGravel=gravelShare;state.contactRinse=roadRinse
        state.outside=outside
        const previousJet=state.jet??{}
        state.jet=outlet;outlet=previousJet
        state.heightReady=position.heightReady;state.contactIndex=contactIndex;state.hubY=position.hubY
        state.debrisKind=debrisKind;state.gritMargin=gritMargin;state.gritShare=gritShare
        state.gritRate=gritRate;state.shedGrit=shedGrit;state.gritFlow=gritFlow;state.dustFlow=debrisRate
        state.hardMargin=hardMargin;state.hardShare=hardShare
        state.patch.copy(patch);state.margin=margin;state.drainage=drainage;state.dustyShare=dustyShare
      }
      tyres.owner=0
    }
    updateLayers(sim)
  }
  return {update,reset,restoreGround(){ground?.restore();for(const projection of rivalGround)projection.restore()},roadHeight}
}
