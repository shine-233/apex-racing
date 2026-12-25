import {venueVisibility} from './venue-visibility.js'
import {instanceTint,luminousPrint,sheetCoordinates,solidFitting} from './venue-materials.js'
import * as T from 'three'
import {registerBridgeMesh} from './ray-drive-bridge.js'
import {generator} from './materials.js'
import {flags} from './flags.js'
import {rahmah} from './waterfront.js'
import {montereyCrossings as lagunaSpans} from './monterey-crossings.js'
import {kerbProfile,kerbDivisions} from './surface.js'
import {addCircuitWorldDetails} from './circuit-world-details.js'
import {kerbZones} from './tyres.js'
import {serraglio,bankingPoint,addMonzaBanking} from './monza-banking.js'
import {addSpaEnduranceDetails} from './spa-endurance-detail.js'

const white=0xe7e8df,steel=0x65727a,rust=0x704834,slate=0x293137,stone=0xb7afa0,red=0xc02722
const italian=[0x00885b,white,red]
const sides=[-1,1]
export const monzaTower={station:-231,offset:8.89,mast:1.42,forward:1.39,socket:14.31,height:7.85,screenBottom:4.48,screenTop:12.87}

export function sakhirTower(track){
  return {station:track.landmarks[0].entry-63,edge:54,mast:39.54}
}

export function* foroSolSections(path,detail){
  const sectors=[[3360,1,3],[3415,1,9],[3529,1,4],[3611,-1,4],[3679,-1,7],[3755,-1,4]]
  const span=8,rows=detail?17:12
  for(const [station,side,units] of sectors){
    const center=path.get(Math.round(station/path.step)),front=(center.width??path.track.width)+12.07
    const occupied=new Uint8Array(units)
    // Project the road once per sector and mark only the bays within the setback.
    for(const road of path.points){
      const across=road.x-center.x,along=road.z-center.z,width=road.width??path.track.width
      const lateral=side*(across*center.rx+along*center.rz)
      if(lateral<front-width-5.5||lateral>front+25+width)continue
      const depth=across*center.rz-along*center.rx,margin=span/2+width+5.5
      const start=Math.max(0,Math.ceil((depth-margin)/span+(units-1)/2))
      const end=Math.min(units-1,Math.floor((depth+margin)/span+(units-1)/2))
      for(let bay=start;bay<=end;bay++)occupied[bay]=1
    }
    for(let index=0;index<units;index++){
      if(occupied[index])continue
      const shift=(index-(units-1)/2)*span
      const first=index===0||occupied[index-1]===1,last=index===units-1||occupied[index+1]===1
      yield {station,side,span,front,index,shift,rows,center,first,last}
    }
  }
}

// Three's default instance color accessors read raw floats, bypassing normalization.
class LandmarkMesh extends T.InstancedMesh{
  getColorAt(index,color){
    color.fromBufferAttribute(this.instanceColor,index)
  }
  setColorAt(index,color){
    this.instanceColor.setXYZ(index,color.r,color.g,color.b)
  }
}

function packNormals(geometry){
  const source=geometry.attributes.normal.array,packed=new Int16Array(source.length)
  for(let index=0;index<packed.length;index++)packed[index]=Math.round(source[index]*32767)
  geometry.setAttribute('normal',new T.BufferAttribute(packed,3,true))
}

function packedColors(colors){
  const packed=new Uint16Array(colors.length)
  for(let index=0;index<packed.length;index++)packed[index]=Math.round(colors[index]*65535)
  return new T.BufferAttribute(packed,3,true)
}

// Keep insertion order for LOD cutoffs, cabin anchors and terrain refits.
const pageSize=256
class LandmarkBatch{
  constructor(){
    this.pages=[]
    this.count=0
    this.palette=new Map()
  }
  append(matrix,tint){
    const slot=this.count%pageSize
    if(this.count===this.pages.length*pageSize){
      this.pages.push({matrices:new Float32Array(pageSize*16),colors:new Uint16Array(pageSize*3)})
    }
    const page=this.pages[this.pages.length-1]
    matrix.toArray(page.matrices,slot*16)
    let color=this.palette.get(tint)
    if(!color){
      // Linear 16-bit channels preserve dark paint and weathered steel tones.
      const {r,g,b}=new T.Color(tint)
      color=[Math.round(r*65535),Math.round(g*65535),Math.round(b*65535)]
      this.palette.set(tint,color)
    }
    page.colors.set(color,slot*3)
    this.count++
  }
  write(mesh,first=0){
    const colors=mesh.instanceColor?null:new Uint16Array(this.count*3)
    for(let index=0;index<this.pages.length;index++){
      const page=this.pages[index],start=index*pageSize,length=Math.min(this.count-start,pageSize)
      mesh.instanceMatrix.array.set(page.matrices.subarray(0,length*16),(first+start)*16)
      if(colors)colors.set(page.colors.subarray(0,length*3),start*3)
    }
    if(colors)mesh.instanceColor=new T.InstancedBufferAttribute(colors,3,true)
    // Terrain fitting rewrites many small ranges. Recycle the first page between them.
    this.pages.length=colors?0:1
    this.count=0
  }
}

export function landmarks(scene,path,settings={}){
  addCircuitWorldDetails(scene,path,settings)
  const {track,get,step}=path
  if(['IT','IT2','DE2'].includes(track.id))courseDetails(scene,path,settings)
  if(!['IT','IT2','JP','BE','DE','DE2','FR','GB','AT','MC','US','BH','BR','AZ','CA','SG','AE','US2','US3','US9','MX','MY','SA'].includes(track.id))return
  const geometry=new T.BoxGeometry(),material=track.id==='US9'&&settings.quality>.8?
    new T.MeshStandardMaterial({metalness:.19,roughness:settings.wet?.39:.73,envMapIntensity:settings.wet?.76:.51}):new T.MeshLambertMaterial()
  const boards=[],batch=new LandmarkBatch()
  const {register}=venueVisibility(scene)
  const levels=new Map([[geometry,{position:geometry.attributes.position,version:geometry.attributes.position.version}]])
  const frame=new T.Matrix4(),transform=new T.Matrix4(),rotation=new T.Quaternion(),scale=new T.Vector3()
  const position=new T.Vector3(),direction=new T.Vector3(),angle=new T.Euler(),axis=new T.Vector3(1,0,0)
  const sample=station=>get(Math.round(station/step))
  function altitude(station){
    const fraction=station/step,index=Math.floor(fraction)
    return T.MathUtils.lerp(get(index).y,get(index+1).y,fraction-index)
  }
  const detail=settings.quality>0.8
  function flush(){
    if(!batch.count)return
    // The batch already has all transforms. Avoid writing an identity
    // matrix for every fixture immediately before replacing the buffer.
    const mesh=new LandmarkMesh(geometry,material,0)
    mesh.count=batch.count
    mesh.instanceMatrix=new T.InstancedBufferAttribute(new Float32Array(batch.count*16),16)
    batch.write(mesh)
    if(material.isMeshStandardMaterial)solidFitting(mesh)
    mesh.receiveShadow=true
    mesh.castShadow=detail
    // The full array stays in insertion order for terrain fitting and LOD
    // prefixes. Animated cabins and gallery panels swap geometry and opt out.
    if(mesh.count>=48)register(mesh,null,true,levels)
    scene.add(mesh)
    return mesh
  }
  function site(station,side=0,turn=0,group=false,interpolate=false){
    if(!group)flush()
    let point=sample(station)
    if(interpolate){
      const fraction=station/step,index=Math.floor(fraction),weight=fraction-index
      const first=get(index),second=get(index+1)
      point=first.clone().lerp(second,weight)
      for(const key of ['rx','rz','width'])point[key]=T.MathUtils.lerp(first[key],second[key],weight)
      point.yaw=Math.atan2(point.rz,point.rx)
    }
    frame.makeRotationY(-point.yaw+turn)
    frame.setPosition(point.x+point.rx*side,point.y,point.z+point.rz*side)
    return (point.width??track.width)+5.52
  }
  function box(edge,up,forward,width,height,depth,tint,roll=0,yaw=0,pitch=0){
    rotation.setFromEuler(angle.set(pitch,yaw,roll,'YXZ'))
    transform.compose(position.set(edge,up,-forward),rotation,scale.set(width,height,depth))
    batch.append(transform.premultiply(frame),tint)
  }
  function beamMatrix(start,end,thick,depth){
    direction.set(end[0]-start[0],end[1]-start[1],start[2]-end[2])
    const length=direction.length()
    position.set(start[0],start[1],-start[2]).addScaledVector(direction,0.5)
    rotation.setFromUnitVectors(axis,direction.normalize())
    transform.compose(position,rotation,scale.set(length+0.018,thick,depth))
    return transform.premultiply(frame)
  }
  function beam(start,end,thick,tint,depth=thick){
    batch.append(beamMatrix(start,end,thick,depth),tint)
  }
  function sign(edge,up,forward,width,height,title,base='#173035',color='#ffffff',yaw=0){
    const matrix=new T.Matrix4().makeRotationY(yaw)
    matrix.setPosition(edge,up,-forward).premultiply(frame)
    boards.push({matrix,width,height,title,base,color})
  }
  function fence(start,end,height,depth,spacing,tint){
    const count=Math.ceil((end-start)/spacing)
    for(let post=0;post<=count;post++)box(start+(end-start)*post/count,height+0.6,depth,0.068,1.35,0.068,tint)
    for(const up of [0.38,0.77,1.22])box((start+end)/2,height+up,depth,end-start,0.058,0.05,tint)
  }
  const masts=[]
  function flag(edge,up,forward){
    box(edge,up+2.4,forward,0.08,4.8,0.08,white)
    masts.push(new T.Vector3(edge,up+4.67,-forward).applyMatrix4(frame))
  }
  function hoistFlags(){
    if(!masts.length)return
    const release=[],cloth=scene.userData.trackFlag??flags(track,release,settings.wet)
    if(!scene.userData.trackFlag)luminousPrint(cloth.material)
    const size=.86,variants=Math.min(masts.length,cloth.shapes.length)
    const bounds=new T.Sphere().setFromPoints(masts)
    const range=(bounds.radius+(detail?320:190))**2
    for(let index=0;index<variants;index++){
      const shape=cloth.shapes[index]
      const mesh=instanceTint(new T.InstancedMesh(shape,cloth.material,Math.ceil((masts.length-index)/variants)))
      const bearing=cloth.bearing+(index-1)*.041
      transform.makeRotationY(bearing).scale(scale.setScalar(size))
      let slot=0
      for(let site=index;site<masts.length;site+=variants){
        position.copy(masts[site])
        position.y-=cloth.height*size*.5
        mesh.setMatrixAt(slot++,transform.setPosition(position))
      }
      // The cloth moves around its pole, outside its initial frame's bounds.
      mesh.boundingSphere=bounds.clone()
      mesh.boundingSphere.radius+=5
      mesh.castShadow=detail
      mesh.receiveShadow=true
      scene.add(mesh)
    }
    const update=scene.userData.update,dispose=scene.userData.dispose
    scene.userData.update=sim=>{
      update?.(sim)
      if((sim.x-bounds.center.x)**2+(sim.z-bounds.center.z)**2<range)cloth.wind(sim.clock,sim)
    }
    if(release.length)scene.userData.dispose=()=>{
      for(const map of release)map.dispose()
      dispose?.()
    }
    masts.length=0
  }
  const monzaCrossings=[],monzaBases=[],bankingPiers=[]
  let bankingFrame,bankingDeck
  function monzaPost(support,level,base,foot){
    const top=level+.665
    box(support,(top+base)*.5,0,.246,top-base,.251,steel)
    box(support,(base+foot)*.5,0,.859,base-foot,.872,stone)
    box(support,base+.0735,0,.596,.147,.609,slate)
    if(detail){
      for(const wing of sides)for(const tip of sides)box(support+wing*.217,base+.183,tip*.219,.074,.127,.079,steel)
    }
  }
  function fitMonzaPanels(surface,mesh){
    for(const {orientation,support,level,first} of monzaBases){
      frame.copy(orientation)
      const heights=[]
      for(const across of [-.4295,0,.4295])for(const along of [-.436,0,.436]){
        position.set(support+across,0,along).applyMatrix4(frame)
        heights.push(surface(position.x,position.z)-position.y)
      }
      monzaPost(support,level,Math.max(...heights)+.172,Math.min(...heights)-.527)
      batch.write(mesh,first)
    }
    mesh.instanceMatrix.needsUpdate=true
    mesh.computeBoundingSphere()
  }
  function monzaStairs(surface){
    const stairMeshes=[]
    for(const crossing of monzaCrossings){
      const {station,span}=crossing,flights=[],ramps=[]
      frame.copy(crossing.frame)
      for(const side of sides){
        const start=span+.82,run=5.91,landing=1.93,middle=start+run,foot=middle+landing+run,top=6.885
        const elevation=(edge,depth)=>{
          position.set(side*edge,0,-depth).applyMatrix4(frame)
          return surface(position.x,position.z)-position.y
        }
        const pad=[]
        for(const across of [foot,foot+.88,foot+1.76])for(const along of [-1.269,0,1.269])pad.push(elevation(across,along))
        const base=Math.max(...pad)+.038,thickness=base-Math.min(...pad)+.44
        box(side*(foot+.88),base-thickness*.5,0,1.76,thickness,2.538,stone)
        const half=(top+base)*.5,count=Math.max(14,Math.round((half-base)/.172)),step=run/count,rise=(half-base)/count
        box(side*(middle+landing*.5),half-.171,0,landing+.024,.342,2.538,steel)
        for(const face of sides){
          const edge=middle+landing*.5,along=face*1.164,bottom=elevation(edge,along)-1.21
          box(side*edge,(half+bottom)*.5,along,.369,half-bottom,.362,stone)
          box(side*edge,half-.381,along,1.934,.306,.341,slate)
          for(const up of [.58,1.128])box(side*edge,half+up,along,landing+.029,.071,.069,white)
          beam([side*span,top+1.128,face*1.22],[side*start,top+1.128,along],.073,white)
        }
        const incline=(half-base)/run,norm=Math.hypot(1,incline),overlap=.095*incline/norm
        for(const [origin,level] of [[start,top],[middle+landing,half]]){
          const ramp=(offset,depth=.095*norm)=>[side*(origin+offset),level-depth-offset*incline,0]
          const distant=beamMatrix(ramp(-overlap),ramp(run+overlap),.19,2.376).clone()
          const near=detail?beamMatrix(ramp(0,.306),ramp(run,.306),.19,2.376).clone():distant
          ramps.push({near,distant})
          if(detail)flights.push({origin,level,side,count,step,rise})
          for(const face of sides){
            const along=face*1.164
            for(const up of [-.327,.58,1.128])beam([side*origin,level+up,along],[side*(origin+run),level+up-count*rise,along],up<0?.254:.073,up<0?slate:white)
            for(let column=0;column<=5;column++)box(side*(origin+run*column/5),level+.351-count*rise*column/5,along,.077,1.613,.077,steel)
          }
        }
      }
      for(const ramp of ramps)batch.append(ramp.near,stone)
      const silhouette=batch.count
      for(const {origin,level,side,count,step,rise} of flights){
        for(let tread=0;tread<count;tread++){
          const edge=origin+(tread+.5)*step,height=level-rise*(tread+1)
          box(side*edge,height-.136,0,step,.272,2.446,tread%4===0?0xb0b5b3:stone)
          box(side*(edge+.31*step),height+.006,0,.059,.012,2.234,tread===0||tread===count-1?0xe9ac31:slate)
        }
      }
      const mesh=flush()
      mesh.name=`monza-stairs-${station}`
      if(detail)stairMeshes.push({mesh,origin:sample(station),silhouette,total:mesh.count,bridge:crossing.mesh,trim:crossing.trim,ramps})
    }
    if(detail){
      const update=scene.userData.update
      scene.userData.update=sim=>{
        update?.(sim)
        for(const {mesh,origin,silhouette,total,bridge,trim,ramps} of stairMeshes){
          const distance=(origin.x-sim.x)**2+(origin.z-sim.z)**2
          const close=distance<138**2
          if(close?mesh.count===total:distance<=153**2||mesh.count===silhouette)continue
          mesh.count=close?total:silhouette
          bridge.count=close?bridge.instanceMatrix.count:trim
          const start=silhouette-ramps.length
          for(const [index,ramp] of ramps.entries())mesh.setMatrixAt(start+index,close?ramp.near:ramp.distant)
          mesh.instanceMatrix.clearUpdateRanges()
          mesh.instanceMatrix.addUpdateRange(start*16,ramps.length*16)
          mesh.instanceMatrix.needsUpdate=true
        }
      }
    }
    delete scene.userData.fitMonzaStairs
  }
  function monzaBridgeFixtures(span){
    for(const face of sides){
      const along=face*1.818
      box(0,9.016,along,2*span+2.17,.051,.218,slate)
      box(0,9.069,face*1.907,2*span+2.17,.154,.042,steel)
      for(const side of sides){
        const edge=side*(span+.404)
        box(edge,8.886,along,.227,.226,.201,slate)
        box(edge,2.881,along,.124,6.062,.128,steel)
        box(edge,7.677,along,.124,2.242,.128,steel)
        box(edge,6.227,along,.161,.711,.167,steel)
        for(const up of [1.31,3.94,6.617,8.89])box(edge,up,face*1.743,.168,.081,.351,slate)
      }
    }
    box(0,6.034,.861,span+1.51,.087,.099,slate)
    for(const index of [-4,-2,0,2,4]){
      const edge=index*span/8
      box(edge,6.004,0,.279,.069,1.549,slate)
      box(edge,5.964,0,.209,.031,1.417,0xf5f6e1)
      for(const end of sides)box(edge,5.957,end*.718,.294,.049,.097,steel)
    }
    const trim=batch.count
    for(const face of sides)for(let bracket=-8;bracket<=8;bracket++){
      const edge=bracket*span/8
      box(edge,8.988,face*1.797,.083,.059,.329,steel)
      box(edge,9.086,face*1.948,.087,.219,.049,slate)
      box(edge,9.132,face*1.972,.047,.049,.026,0xabab9c)
    }
    for(const index of [-4,-2,0,2,4]){
      const edge=index*span/8
      box(edge,6.007,.813,.122,.087,.157,steel)
      for(const end of sides)box(edge+end*.118,5.951,0,.028,.072,1.382,steel)
      for(let bar=-3;bar<=3;bar++)box(edge,5.938,bar*.183,.239,.029,.025,0xb7b9af)
    }
    return trim
  }
  function footbridge(station,title){
    const span=site(station)+2.25
    for(const side of sides){
      box(side*span,2.6,0,1.16,8,3.35,stone)
      box(side*span,6.23,0,2.3,0.68,4.38,steel)
      for(const shift of [-1.22,1.22])beam([side*span,2,shift],[side*(span-3.6),6.1,shift],0.48,steel)
    }
    for(const shift of [-1.22,1.22]){
      box(0,7.56,shift,span*2+2,0.16,0.16,white)
      for(let index=-8;index<=8;index++){
        const edge=index*span/8
        box(edge,7.74,shift,0.11,2.66,0.11,steel)
        if(index<8)beam([edge,index%2?6.54:8.98,shift],[edge+span/8,index%2?8.98:6.54,shift],0.089,white)
      }
    }
    box(0,6.53,0,span*2+1.64,0.71,3.08,slate)
    box(0,9.07,0,span*2+2.24,0.28,3.5,steel)
    box(0,7.81,-1.38,2*span+1.6,1.95,0.18,slate)
    sign(0,7.81,-1.49,2*span+1.48,1.9,title,'#202c37')
    if(track.id==='IT'){
      const crossing={station,span,frame:frame.clone()}
      monzaCrossings.push(crossing)
      bridgeShade(`monza-shade-${station}`,station,6,1.75,1.59,.61,3)
      const stripe=(span*2+1.65)/3
      for(const [index,tint] of italian.entries())box((index-1)*stripe,6.707,-1.594,stripe,.19,.126,tint)
      box(0,8.862,-1.387,2*span+1.7,.182,.351,steel)
      for(const side of sides){
        box(side*(span+.79),7.793,-1.391,.098,2.056,.306,steel)
        for(const face of sides){
          box(side*(span-.589),2.669,face*1.22,.133,1.062,.716,slate)
          box(side*(span-3.536),6.126,face*1.22,1.066,.157,.706,steel)
        }
      }
      if(detail){
        for(let rib=-7;rib<=7;rib++)box(rib*span/8,6.108,0,.133,.184,3.046,steel)
        for(const side of sides){
          box(0,5.986,side*1.197,span*2-.46,.139,.291,slate)
          box(side*span,2.174,0,1.22,.292,3.447,red)
          for(const joint of [-1.035,1.035])box(side*span,5.843,joint,1.47,.218,.738,slate)
        }
        crossing.trim=monzaBridgeFixtures(span)
      }
      crossing.mesh=flush()
      crossing.mesh.name=`monza-bridge-${station}`
    }
  }
  function montereyCrossings(){
    const approaches=[],decks=[]
    function stairs(surface,lane,direction,start,length,deck,count,width){
      const run=length/count,reach=start+length,pad=width+.2
      let base=-Infinity,bottom=Infinity
      for(const edge of [-pad/2,0,pad/2])for(const forward of [0,.79,1.58]){
        position.set(lane+edge,0,-direction*(reach+forward)).applyMatrix4(frame)
        const ground=surface(position.x,position.z)-position.y
        base=Math.max(base,ground+.04)
        bottom=Math.min(bottom,ground-.42)
      }
      const drop=(deck-base)/(count+1)
      bottom=Math.min(bottom,base-1.22)
      box(lane,(base+bottom)/2,direction*(reach+.79),pad,base-bottom,1.58,stone)
      const thickness=Math.max(.27,drop+.035)
      for(let stair=0;stair<count;stair++){
        const height=deck-drop*(stair+1),along=direction*(start+run*(stair+.5))
        box(lane,height-thickness/2,along,width,thickness,run+.02,stone)
        if(detail&&(stair===0||stair===count-1))box(lane,height+.006,along+direction*(run*.5-.052),width-.34,.014,.07,0xe9b543)
      }
      for(const edge of sides){
        const east=lane+edge*(width/2-.096)
        for(const rise of [-.247,.57,1.04])beam([east,deck+rise,direction*start],[east,base+rise,direction*reach],rise<0?.28:.067,steel)
        const posts=Math.ceil(length/1.29)
        for(let post=0;post<=posts;post++){
          const ratio=post/posts
          box(east,T.MathUtils.lerp(deck,base,ratio)+.39,direction*(start+length*ratio),.079,1.32,.073,white)
        }
      }
    }
    for(const {flight,length,top} of scene.userData.lagunaFlights??[]){
      approaches.push((groundAt,surface)=>{
        frame.makeRotationY(-flight.yaw)
        frame.setPosition(flight.x,flight.y,flight.z)
        stairs(surface,0,1,1.46,length-1.46,top,length>20?54:48,3.48)
      })
    }
    delete scene.userData.lagunaFlights
    for(const [station,left,right,turn,width,title] of lagunaSpans){
      site(station,0,turn,false,true)
      const road=width>5,span=left+right,center=(right-left)/2,half=width/2
      const finish=road?0xa7a297:0xb4b9b7,panel=station>1800?'#273e45':'#f2f3eb',ink=road?'#faf7e9':'#272b31'
      box(center,7.22,0,span+.34,.42,width,finish)
      box(center,7.45,0,span,.06,width-.25,slate)
      for(const end of [-left,right]){
        const side=Math.sign(end)
        box(end,.626,0,1.77,10.842,width+.22,stone)
        box(end,6.65,0,2.82,.84,width+.72,finish)
        for(const face of sides){
          const shift=face*(half-.26),row=face*(half-.43)
          beam([end,3.33,shift],[end-side*3.26,6.81,shift],.49,stone)
          box(end,6.174,row,1.62,.123,1.01,slate)
          box(end,6.078,row,1.91,.081,1.12,steel)
        }
        box(end,6.056,0,1.84,.105,width+.26,slate)
        const reference=frame.clone()
        approaches.push((groundAt,surface)=>{
          frame.copy(reference)
          const level=(across,along)=>{
            position.set(across,0,-along).applyMatrix4(frame)
            return (road?groundAt:surface)(position.x,position.z)-position.y
          }
          if(road){
            const start=distance=>end+side*distance
            const toe=distance=>{
              let ground=Infinity
              for(let sample=-4;sample<=4;sample++)ground=Math.min(ground,level(start(distance),sample*half/4))
              return ground-.11
            }
            let length=15
            while(length<48&&Math.abs(toe(length)-7.47)>.19*length)length+=3
            const target=toe(length)
            const elevation=distance=>T.MathUtils.lerp(7.47,target,distance/length)
            for(let distance=0;distance<length;distance+=3){
              const first=start(distance),last=start(distance+3),rise=elevation(distance),next=elevation(distance+3)
              const ground=Math.min(level(first,-half),level(first,half),level(last,-half),level(last,half))-.63
              const body=Math.max(.19,Math.min(rise,next)-ground),pitch=Math.atan2((next-rise)*side,3)
              box((first+last)/2,Math.min(rise,next)-body/2-.18,0,3.01,body,width-.13,stone)
              box((first+last)/2,(rise+next)/2-.18,0,Math.hypot(3,next-rise)+.035,.36,width,slate,pitch)
              for(const shift of [-half+.13,half-.13]){
                beam([first,rise+.33,shift],[last,next+.33,shift],.71,finish,.26)
                beam([first,rise+.86,shift],[last,next+.86,shift],.096,steel)
                box(first,rise+.71,shift,.107,.37,.116,steel)
                if(distance===length-3)box(last,next+.37,shift,.21,1.01,.23,steel)
                if(detail&&distance%6===0){
                  const face=shift+Math.sign(shift)*.139
                  box(first,rise+.39,face,.13,.281,.037,slate)
                  box(first,rise+.402,face+Math.sign(shift)*.026,.082,.203,.026,0xe9b543)
                }
              }
            }
            return
          }
          const lane=end+side*1.43,deck=7.48
          box(lane,deck-.24,0,3.17,.48,width,finish)
          const descent=station<1000?1:-1,outer=lane+side*(2.88/2-.096)
          for(const lift of [.57,1.04]){
            beam([end,deck+lift,-descent*half],[outer,deck+lift,-descent*half],.067,steel)
            box(outer,deck+lift,0,.067,.067,width,steel)
          }
          for(const along of [-descent*half,0])box(outer,deck+.5,along,.079,1.12,.079,white)
          stairs(surface,lane,descent,half,14.45,deck,50,2.88)
        })
      }
      for(const shift of [-half,half]){
        box(center,6.81,shift,span+.52,.54,.25,steel)
        box(center,6.551,shift,span+.59,.078,.42,slate)
        box(center,7.028,shift,span+.59,.074,.39,finish)
        box(center,7.88,shift,span+.13,.87,.24,finish)
        fence(-left,right,8.19,shift,2.06,steel)
        if(road)continue
        box(right,8.67,shift,.11,2.51,.12,steel)
        for(let part=0;part<14;part++){
          const edge=part*span/14-left
          box(edge,8.67,shift,.11,2.51,.12,steel)
          beam([edge,part%2?9.85:7.54,shift],[edge+span/14,part%2?7.54:9.85,shift],.091,white)
        }
        box(center,9.88,shift,span+.19,.16,.22,steel)
      }
      const height=road?1.36:2.16,level=road?7.98:8.45
      box(center,level,-half-.18,span-1,height+.16,.21,slate)
      sign(center,level,-half-.299,span-1.12,height,title,panel,ink)
      const silhouette=batch.count
      if(detail)for(let index=0;index<15;index++){
        const across=(index+.5)*span/15-left
        box(across,6.87,0,.166,.31,width,steel)
        box(across,6.708,0,.252,.045,width-.24,slate)
        for(const side of sides)box(across,6.79,side*(half+.15),.061,.392,.083,finish)
        if(index%3===1)box(across,6.69,-half+.65,.24,.096,.83,white)
      }
      if(detail)for(const end of [-left,right]){
        const side=Math.sign(end),drain=end+side*1.013
        for(const face of sides){
          const row=face*(half-.43)
          box(drain,3.91,row,.141,4.69,.141,steel)
          for(const rise of [1.89,3.68,5.53])box(drain-.029*side,rise,row,.243,.098,.23,slate)
          beam([drain,1.57,row],[drain+side*.38,1.13,row],.14,steel)
        }
        box(end,6.78,-half-.378,1.12,.42,.042,steel)
        for(const shift of [-.39,.39])for(const rise of [6.664,6.888])box(end+shift,rise,-half-.414,.058,.059,.045,white)
      }
      const mesh=flush()
      mesh.name=`monterey-deck-${station}`
      if(detail){
        const origin=new T.Vector3(center,0,0).applyMatrix4(frame)
        decks.push({mesh,origin,silhouette,total:mesh.count})
      }
    }
    if(detail){
      const update=scene.userData.update
      scene.userData.update=sim=>{
        update?.(sim)
        for(const {mesh,origin,silhouette,total} of decks){
          const distance=(origin.x-sim.x)**2+(origin.z-sim.z)**2
          if(distance<146**2)mesh.count=total
          else if(distance>162**2)mesh.count=silhouette
        }
      }
    }
    scene.userData.fitLagunaCrossings=(groundAt,surface=groundAt)=>{
      for(const approach of approaches)approach(groundAt,surface)
      flush().name='monterey-approaches'
      delete scene.userData.fitLagunaCrossings
    }
  }
  function bankingPier(support,foot,level,base){
    const [east,,along]=foot
    beam(support,[east,level-.049,along],.87,0x938f7e)
    box(east,(level+base)*.5,along,1.472,level-base,1.519,0x918e7f)
    box(east,level-.045,along,1.516,.152,1.563,0xaaa897)
  }
  function fitBankingPiers(surface){
    frame.copy(bankingFrame)
    for(const {support,foot,first} of bankingPiers){
      const heights=[]
      for(const across of [-.736,0,.736])for(const along of [-.7595,0,.7595]){
        position.set(foot[0]+across,0,-foot[2]+along).applyMatrix4(frame)
        heights.push(surface(position.x,position.z)-position.y)
      }
      bankingPier(support,foot,Math.max(...heights)+.29,Math.min(...heights)-.42)
      batch.write(bankingDeck,first)
    }
    bankingDeck.instanceMatrix.needsUpdate=true
    bankingDeck.computeBoundingSphere()
    fitOvalPiers(surface)
  }
  let monzaConcrete
  function bankingConcrete(){
    if(monzaConcrete)return monzaConcrete
    const width=512,height=128,buffer=new Uint8Array(width*height*4),noise=generator(1948)
    const film=settings.wet?new Uint8Array(width*height*2):null
    const drips=new Float32Array(width)
    for(let stain=0;stain<86;stain++){
      const center=Math.floor(noise()*width),size=1+Math.floor(noise()*6),opacity=noise()*.41
      for(let offset=-size;offset<=size;offset++)drips[(center+offset+width)%width]+=opacity*(1-Math.abs(offset)/size)
    }
    for(let row=0;row<height;row++)for(let col=0;col<width;col++){
      const start=(row*width+col)*4,drop=1-row/(height-1)
      const phase=2*Math.PI*col/width
      const warp=Math.round(drop*(Math.sin(phase*21+drop*7)*1.27+Math.cos(phase*13-drop*11)))
      const streak=drips[(col+warp+width)%width],run=streak*Math.exp(-drop*3.48)
      const joint=col%128===0?.19:col%128===1?-.049:0
      const moisture=film?Math.min(1,.73*streak*Math.exp(-drop*1.27)+Math.max(0,joint)*1.81+.07*(Math.sin(phase*8)+1)):0
      const stain=run+moisture*.33
      const salt=.026*Math.sin(col*.294+drop*2.47)+.033*Math.cos(col*.049-.73*drop)
      const chip=noise()<.014?.156:0
      const tone=237+noise()*18-217*(stain+joint+chip+salt)
      buffer[start]=T.MathUtils.clamp(tone-21*stain,24,255)
      buffer[start+1]=T.MathUtils.clamp(tone-7*stain,24,255)
      buffer[start+2]=T.MathUtils.clamp(tone-26*stain,24,255)
      buffer[start+3]=255
      if(film){
        film[start/2]=255
        film[start/2+1]=T.MathUtils.clamp(253-157*moisture+chip*81,95,255)
      }
    }
    function coating(data,format){
      const map=new T.DataTexture(data,width,height,format)
      map.wrapS=T.RepeatWrapping;map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter
      map.generateMipmaps=true;map.anisotropy=4;map.needsUpdate=true
      return map
    }
    const map=coating(buffer,T.RGBAFormat),roughnessMap=film?coating(film,T.RGFormat):null
    const cleanup=scene.userData.dispose
    scene.userData.dispose=()=>{map.dispose();roughnessMap?.dispose();cleanup?.()}
    monzaConcrete=new T.MeshStandardMaterial({vertexColors:true,map,roughnessMap,roughness:settings.wet?.62:.93,bumpMap:map,bumpScale:.016,envMapIntensity:settings.wet?.46:.16})
    return monzaConcrete
  }
  let fitOvalPiers
  function bankingWings(span){
    bankingFrame=frame.clone()
    const positions=[],colors=[],indices=[],uv=[],steps=detail?24:12
    const section=(side,portion,across,lift=0)=>bankingPoint(span,side,portion*serraglio.joint,across,lift)
    function panel(first,next,end,last,tone,side,from=0,to=.0625){
      const color=new T.Color(tone),start=positions.length/3
      for(const [east,up,along] of [first,next,end,last]){
        position.set(east,up,-along).applyMatrix4(frame)
        positions.push(position.x,position.y,position.z)
        colors.push(color.r,color.g,color.b)
      }
      if(side<0)indices.push(start,start+1,start+2,start+2,start+3,start)
      else indices.push(start,start+2,start+1,start+2,start,start+3)
      if(detail){
        const bottom=first[1]<next[1]?0:1
        uv.push(from,bottom,from,1-bottom,to,1-bottom,to,bottom)
      }
    }
    const contour=[[-7.25,-.465],[-7.25,1.34],[-6.99,1.34],[-6.99,.465],[6.99,.465],[6.99,1.34],[7.25,1.34],[7.25,-.465]]
    const tones=[stone,0x827f72,0x9c9585,0xa39d8d,0x9c9585,0x827f72,stone,0x918d80]
    const crossSection=(side,portion)=>contour.map(([across,lift])=>section(side,portion,across,lift))
    function join(previous,cross,side,from,to){
      for(let index=0;index<contour.length;index++){
        const next=(index+1)%contour.length
        panel(previous[index],previous[next],cross[next],cross[index],tones[index],side,from,to)
      }
    }
    for(const side of sides){
      let previous
      for(let row=0;row<=steps;row++){
        const portion=row/steps,cross=crossSection(side,portion)
        if(previous)join(previous,cross,side,(row-1)*1.5/steps,row*1.5/steps)
        if(row===steps){
          panel(cross[0],cross[3],cross[4],cross[7],0x8d897e,side)
          panel(cross[0],cross[1],cross[2],cross[3],stone,side)
          panel(cross[4],cross[5],cross[6],cross[7],stone,side)
        }
        previous=cross
        if(!row||row%(steps/6))continue
        for(const wing of sides){
          const support=section(side,portion,wing*6.63,-.375),foot=section(side,portion,wing*4.2)
          bankingPiers.push({support,foot,first:batch.count})
          bankingPier(support,foot,-.38,-3.8)
        }
      }
    }
    join(crossSection(-1,0),crossSection(1,0),1,-Math.round((span+.17)/2.9)*.25,0)
    const surface=new T.BufferGeometry()
    surface.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    surface.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    if(detail)surface.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    surface.setIndex(indices);surface.computeVertexNormals()
    const wings=new T.Mesh(surface,detail?bankingConcrete():new T.MeshLambertMaterial({vertexColors:true}))
    wings.name='serraglio-wings';wings.castShadow=detail;wings.receiveShadow=true
    scene.add(wings)
    return {section,material:wings.material}
  }
  function bridgeShade(name,station,reach,radius,softness,strength,subdivisions=1){
    const start=Math.floor((station-reach)/step),finish=Math.ceil((station+reach)/step),columns=13
    const positions=[],colors=[],indices=[],local=frame.clone().invert(),next=new T.Vector3()
    function road(target,point,ratio){
      const offset=((point.width??track.width)+5.52)*ratio
      target.set(point.x+point.rx*offset,point.y-offset*point.bank+.017,point.z+point.rz*offset)
    }
    for(let row=start;row<=finish;row++){
      const point=get(row),end=get(row+1)
      for(let part=0;part<(row===finish?1:subdivisions);part++)for(let column=0;column<columns;column++){
        const ratio=column/6-1
        road(position,point,ratio)
        if(part){
          road(next,end,ratio)
          position.lerp(next,part/subdivisions)
        }
        positions.push(position.x,position.y,position.z)
        const gap=Math.abs(position.applyMatrix4(local).z)
        const shade=1-T.MathUtils.smoothstep(gap,radius-softness,radius+softness)
        const contact=T.MathUtils.smoothstep(Math.abs(ratio),.61,1)
        const opacity=strength*((detail?.176:.286)+(settings.wet?.046:0)+contact*.138)
        colors.push(.018,.025,.032,shade*opacity)
        if((row===start&&!part)||!column)continue
        const vertex=positions.length/3-1,previous=vertex-columns
        indices.push(previous-1,previous,vertex-1,vertex-1,previous,vertex)
      }
    }
    const shadow=new T.BufferGeometry()
    shadow.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    shadow.setAttribute('color',new T.Float32BufferAttribute(colors,4))
    shadow.setIndex(indices)
    const shade=new T.Mesh(shadow,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,
      blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,
      blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor}))
    shade.name=name;shade.renderOrder=-1
    scene.add(shade)
  }
  function bridgeDrain(span){
    const vertices=[],normals=[],colors=[],indices=[],slices=18,noise=generator(2209)
    const profiles=[[-1.055,.095],[.32,.095],[2.15,.095],[4.61,.095],[6.67,.095],[6.82,.119],[6.98,.119]]
    const color=new T.Color(),normal=new T.Vector3()
    for(const side of sides){
      const drain=side*(span+.39),start=vertices.length/3
      const seams=Array.from({length:slices},()=>noise()*.16)
      for(const [row,[up,radius]] of profiles.entries())for(let slice=0;slice<slices;slice++){
        const angle=slice*2*Math.PI/slices,east=Math.cos(angle),south=Math.sin(angle)
        position.set(drain+radius*east,up,7.42+radius*south).applyMatrix4(frame)
        vertices.push(position.x,position.y,position.z)
        normal.set(east,row===4||row===5?-.083:0,south).transformDirection(frame)
        normals.push(normal.x,normal.y,normal.z)
        color.set(row<2?0x665f55:row>=5?0x736e64:0x817c70)
        color.multiplyScalar(.93+seams[slice]-.11*noise())
        colors.push(color.r,color.g,color.b)
        if(!row)continue
        const first=start+(row-1)*slices+slice,second=start+(row-1)*slices+(slice+1)%slices
        indices.push(first,first+slices,second,second,first+slices,second+slices)
      }
    }
    const pipe=new T.BufferGeometry()
    pipe.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    pipe.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
    pipe.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    pipe.setIndex(indices)
    const mesh=new T.Mesh(pipe,new T.MeshStandardMaterial({vertexColors:true,roughness:settings.wet?.37:.76,metalness:.49}))
    mesh.name='serraglio-drains';mesh.receiveShadow=true
    scene.add(mesh)
  }
  function banking(){
    const span=site(serraglio.station,0,serraglio.turn)+2.65,bank=.046
    bridgeShade('serraglio-shade',3027,18,7.28,3.93,1)
    const {section,material}=bankingWings(span)
    if(detail)bridgeDrain(span)
    const girderAt=index=>(index-4)*1.66
    for(const side of sides){
      const edge=side*span
      box(edge,2.51,0,1.97,8.92,14.27,0x898677)
      box(edge,5.65,0,2.88,0.53,14.91,0xa49f8f)
      for(const row of [0,2,3,5,6,8]){
        const forward=girderAt(row)
        box(edge,2.9,forward,2.38,8.36,0.34,stone)
        beam([edge,3.18,forward],[edge-side*3.66,6.31,forward],0.61,stone)
      }
    }
    for(let index=0;index<9;index++){
      const across=girderAt(index),height=.625+across*Math.tan(bank)
      box(0,6.135+height/2,across,span*2+1.3,height,.67,index%2?0x77766c:0x88877e)
    }
    for(const side of sides){
      const up=7.18+1.34+side*7.12*Math.sin(bank)
      const across=side*7.12,along=across*Math.cos(bank)
      box(0,up+.046,along,span*2+.34,.14,.482,0x817e75)
      fence(-span-.17,span+.17,up+.102,along,1.92,rust)
      for(const wing of sides){
        const bays=detail?18:12
        const at=(station,lift)=>section(wing,station/bays,across,1.34+lift)
        for(let bay=1;bay<=bays;bay++){
          const first=wing===1?bay-1:bay,last=wing===1?bay:bay-1
          beam(at(first,.046),at(last,.046),.14,0x817e75,.482)
          box(...at(bay,.702),.068,1.35,.068,rust)
          for(const lift of [.482,.872,1.322])beam(at(first,lift),at(last,lift),.058,rust,.05)
        }
      }
    }
    for(const side of sides){
      const drain=side*(span+.39)
      if(!detail)box(drain,3.08,-7.42,.189,8.27,.182,0x777367)
      box(drain,7.09,-7.398,.42,.359,.313,0x8e8a7f)
      box(drain,7.277,-7.366,.472,.074,.387,0x615f5a)
      box(side*span,6.17,-7.38,2.62,.158,.229,0x615e57)
      box(side*span,2.48,-7.154,1.99,5.65,.061,0x9c9789)
      box(side*(span-1.09),2.62,-7.08,.19,6.08,.322,stone)
      const start=[side*5.29,7.514,-7.396],end=[drain,7.307,-7.396]
      beam(start,end,.047,0x706e61,.243)
      for(const depth of [-7.504,-7.288])beam([start[0],start[1]+.056,depth],[end[0],end[1]+.056,depth],.103,0x64645d,.036)
      for(const edge of [1.38,4.87])box(side*edge,7.26,-7.277,.144,.92,.126,steel)
      box(side*5.282,7.26,-7.34,.063,1.158,.093,slate)
      box(0,7.26+side*.56,-7.34,10.523,.043,.093,slate)
    }
    box(0,7.26,-7.32,10.51,1.082,.059,0x313b35)
    const silhouette=batch.count
    if(detail)for(const side of sides){
      for(const wing of sides)for(let bay=1;bay<=18;bay++){
        const across=wing*7.12,portion=bay/18
        box(...section(side,portion,across,1.493),.217,.098,.213,0x48453f,0,-side*portion*serraglio.joint/serraglio.radius)
        if(bay%3===0){
          const beginning=section(side,portion,across,2.155)
          const ending=section(side,(bay-1)/18,across,1.484)
          beam(beginning,ending,.036,0x5d4232)
        }
      }
      for(let bay=1;bay<=6;bay++){
        const portion=bay/6
        beam(section(side,portion,-6.947,.473),section(side,portion,6.947,.473),.037,0x726c61)
        for(const wing of sides){
          const across=wing*7.267
          beam(section(side,portion,across,-.452),section(side,portion,across,1.323),.042,0x716f65)
          for(const level of [.39,1.087])box(...section(side,portion,across,level),.092,.091,.094,0x666358)
        }
      }
      const drain=side*(span+.39)
      for(let clamp=0;clamp<6;clamp++){
        const phase=(clamp+.36)/6,east=side*5.29*(1-phase)+drain*phase,up=7.514-.207*phase
        box(east,up-.041,-7.391,.073,.052,.328,steel)
        box(east,up+.019,-7.257,.097,.197,.091,rust)
        box(east,up+.033,-7.535,.069,.181,.046,steel)
      }
      for(const edge of [1.38,4.87])for(const height of [6.849,7.671]){
        box(side*edge,height,-7.373,.093,.093,.043,0x39483e)
        box(side*edge,height,-7.399,.053,.053,.024,0xb7b7ac)
      }
      for(let ring=0;ring<6;ring++){
        const up=.23+ring*1.24
        box(drain,up,-7.42,.275,.076,.254,0x4f534f)
        box(drain,up,-7.192,.439,.137,.153,0x645d51)
        for(const end of sides){
          box(drain+end*.138,up,-7.302,.072,.102,.173,rust)
          box(drain+end*.179,up,-7.278,.043,.052,.055,0xada58c)
        }
      }
      for(let index=0;index<7;index++){
        const up=.26+index*.729
        box(side*span,up,-7.191,1.977,.023,.024,0x69665c)
        for(const end of sides)box(side*span+end*.674,up+.373,-7.191,.066,.063,.023,0x757367)
      }
      for(let strip=0;strip<4;strip++){
        const edge=side*(2.24+strip*2.41)
        box(edge,6.62,0,.085,.24,14.42,0x666458,0,0,bank)
        for(let row=0;row<9;row+=2){
          const depth=girderAt(row),base=6.1415,top=6.53+depth*Math.tan(bank)
          box(edge,(base+top)/2,depth,.357,top-base,.7,0x55574e)
        }
      }
    }
    if(detail)for(let index=0;index<51;index++){
      const edge=span*2*(index/50-0.5),length=0.08+0.67*Math.sin(index*3.78)**2
      box(edge,7.88-length/2,-7.246,0.026+0.1*Math.cos(index*2)**2,length,0.012,0x969184)
    }
    sign(0,7.26,-7.357,10.5,1.08,'MONZA    •    1922','#234137','#efede6')
    const deck=flush()
    bankingDeck=deck
    deck.name='serraglio-banking'
    fitOvalPiers=addMonzaBanking(scene,frame,span,detail,material,{box,beam,flush,refit:mesh=>batch.write(mesh)})
    if(detail){
      const update=scene.userData.update,origin=sample(3027),total=deck.count
      scene.userData.update=sim=>{
        update?.(sim)
        const distance=(origin.x-sim.x)**2+(origin.z-sim.z)**2
        if(distance<172**2)deck.count=total
        else if(distance>189**2)deck.count=silhouette
      }
    }
  }
  function towerCladding(edge){
    const sheet=document.createElement('canvas'),random=generator(75617)
    sheet.width=256;sheet.height=320
    const context=sheet.getContext('2d')
    const falloff=context.createLinearGradient(0,0,0,320)
    for(const [stop,tone] of [[0,113],[.024,202],[.11,233],[.53,245],[.93,238],[.988,214],[1,116]])falloff.addColorStop(stop,`rgb(${tone},${tone},${tone})`)
    context.fillStyle=falloff;context.fillRect(0,0,256,320)
    for(let streak=0;streak<105;streak++){
      const length=24+random()*280,shade=context.createLinearGradient(0,0,0,length)
      shade.addColorStop(0,`rgba(41,35,28,${random()*(settings.wet?.18:.1)})`)
      shade.addColorStop(1,'rgba(41,35,28,0)')
      context.fillStyle=shade
      context.fillRect(random()*256,0,.6+random()*3,length)
    }
    for(const across of [13,243])for(const down of [14,160,306]){
      const run=context.createLinearGradient(0,down,0,down+86)
      run.addColorStop(0,'rgba(19,15,11,.22)');run.addColorStop(1,'rgba(19,15,11,0)')
      context.fillStyle=run;context.fillRect(across-2,down,4,86)
      for(const [radius,shift,color] of [[3.8,1,'#54514c'],[3.1,0,'#b0ac9f'],[2.6,-.5,'#f9f9ee'],[1,0,'#3e413b']]){
        context.fillStyle=color;context.beginPath();context.arc(across,down+shift,radius,0,Math.PI*2);context.fill()
      }
    }
    const coating=new T.CanvasTexture(sheet)
    coating.colorSpace=T.SRGBColorSpace;coating.anisotropy=4
    const panel=new T.BufferGeometry(),vertices=[],uv=[],indices=[]
    for(const [half,height] of [[.5,0],[.49,.017],[.484,.019]]){
      const first=vertices.length/3
      for(const [east,up] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
        vertices.push(east*half,up*half,height);uv.push(.5+east*half,.5+up*half)
      }
      if(first)for(let corner=0;corner<4;corner++){
        const here=first+corner,next=first+(corner+1)%4
        indices.push(here-4,next-4,here,next-4,next,here)
      }
    }
    indices.push(8,9,10,8,10,11)
    panel.setAttribute('position',new T.Float32BufferAttribute(vertices,3));panel.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    panel.setIndex(indices);panel.computeVertexNormals()
    const finish=new T.MeshStandardMaterial({map:coating,bumpMap:coating,bumpScale:.0027,metalness:.21,roughness:settings.wet?.32:.61})
    const panels=new T.InstancedMesh(panel,sheetCoordinates(finish),42)
    panels.name='monza-tower-cladding';panels.receiveShadow=true
    let index=0
    function skin(across,up,forward,yaw,width,height,tint){
      transform.makeRotationY(yaw).scale(scale.set(width,height,1)).setPosition(edge+across,up,-forward).premultiply(frame)
      panels.setMatrixAt(index,transform);panels.setColorAt(index++,new T.Color(tint))
    }
    for(let column=-1;column<=1;column++){
      for(let row=0;row<8;row++)skin(1.909,3.14+(row+.5)*1.227,column*1.015,Math.PI/2,1.009,1.219,italian[column+1])
      for(let row=0;row<2;row++){
        const up=1.06+row*1.15
        skin(1.664,up,column*1.122,Math.PI/2,1.114,1.142,0x64747f)
        for(const side of sides)skin(column*1.098,up,side*1.699,side===1?Math.PI:0,1.09,1.142,0x64747f)
      }
    }
    scene.add(panels)
    const cleanup=scene.userData.dispose
    scene.userData.dispose=()=>{coating.dispose();cleanup?.()}
    return panels
  }
  function towerFooting(edge){
    if(!detail)return box(edge,-.93,0,4.38,2.46,4.45,stone)
    const support=new T.BoxGeometry(4.38,2.46,4.45,1,2,1)
    const {position,normal,uv}=support.attributes,colors=[]
    for(let vertex=0;vertex<position.count;vertex++){
      const top=normal.getY(vertex)>.5,down=uv.getY(vertex)
      uv.setXY(vertex,.125+uv.getX(vertex)*.75,top?.23+down*.52:Math.max(.001,2*down-1))
      const tint=new T.Color(stone).multiplyScalar(top?.83:down>.5?1:.5)
      colors.push(tint.r,tint.g,tint.b)
    }
    support.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    support.translate(edge,-.93,0).applyMatrix4(frame)
    const pedestal=new T.Mesh(support,bankingConcrete())
    pedestal.name='monza-tower-footing';pedestal.castShadow=true;pedestal.receiveShadow=true
    scene.add(pedestal)
  }
  function towerDrains(edge){
    for(const side of sides){
      const ledge=edge+side*2.085
      box(ledge,.306,0,.168,.014,3.747,0x171c21)
      for(const rim of sides)box(ledge+rim*.084,.319,0,.015,.029,3.767,steel)
      for(let bar=-19;bar<=19;bar++)box(ledge,.318,bar*.097,.164,.025,.023,0x849096)
      for(const joint of [-1,0,1]){
        box(edge+joint*1.46,-.19,side*2.227,.016,.972,.008,0x766f64)
        box(edge+side*2.192,-.19,joint*1.48,.008,.972,.016,0x766f64)
      }
      for(const end of sides){
        const across=edge+side*1.77,forward=end*1.74
        box(across,.499,forward,.353,.043,.344,slate)
        for(const pin of sides){
          box(across+pin*.126,.535,forward+pin*.116,.078,.031,.077,steel)
          box(across+pin*.126,.564,forward+pin*.116,.045,.036,.043,0x939693)
        }
        box(edge+side*2.084,.317,end*2.062,.147,.034,.381,0x182026)
        box(edge+side*2.084,-.012,end*2.249,.131,.641,.088,slate)
        for(const up of [.188,-.216])box(edge+side*2.084,up,end*2.252,.176,.041,.111,steel)
      }
    }
  }
  function clock(){
    site(monzaTower.station)
    const edge=-(sample(monzaTower.station).width??track.width)-monzaTower.offset
    box(edge,5.82,0,3.32,15.43,3.39,slate)
    towerFooting(edge)
    box(edge,.39,0,3.96,.18,3.98,steel)
    box(edge-1.68,1.57,0,.17,2.22,1.21,steel)
    box(edge-1.78,2.5,0,.06,.15,1.07,red)
    box(edge-1.83,1.58,.41,.12,.081,.21,white)
    box(edge,2.89,0,5.02,.196,5.23,steel)
    const stanchions=[]
    for(const side of sides){
      const outer=edge+side*2.39
      for(const rail of [3.49,4.08]){
        box(outer,rail,0,.064,.072,4.796,white)
        box(edge,rail,side*2.368,4.837,.072,.062,white)
      }
      for(let post=-2;post<=2;post++)stanchions.push([outer,post*1.184])
      for(let post=-1;post<=1;post++)stanchions.push([edge+post*1.195,side*2.368])
      for(const corner of sides){
        const across=edge+side*1.77,along=corner*1.74
        box(across,1.643,along,.13,2.402,.14,slate)
        beam([across,1.98,along],[outer,2.84,corner*2.33],.128,steel)
      }
    }
    for(const [across,along] of stanchions)box(across,3.53,along,.07,1.16,.07,steel)
    box(edge,13.53,0,4.38,1.04,4.4,steel)
    box(edge,8.05,0,3.64,9.84,3.59,0x101415)
    for(const side of sides){
      for(const up of [3.12,monzaTower.screenBottom-.1,12.97])box(edge,up,side*1.83,3.88,0.19,0.34,steel)
      box(edge,3.75,side*1.818,3.21,1.06,.064,slate)
      for(const end of sides)box(edge+end*1.71,8.05,side*1.79,0.137,9.78,0.147,steel)
      for(let vent=0;vent<8;vent++){
        const height=4.12+vent*1.03
        box(edge-1.85,height,side*.76,.07,.58,1.24,0x303840)
      }
    }
    box(edge+.47,14.37,0,2.06,.71,1.72,white)
    for(const side of sides){
      const mast=edge+.47+side*.77
      box(mast,15.86,side*.667,.093,2.96,.094,steel)
      box(mast,17.47,side*.667,.061,.77,.064,red)
      box(mast,17.939,side*.667,.128,.184,.126,0xf98153)
      for(const height of [15.11,15.85,16.61])box(mast,height,side*.667,.59,.064,.067,white)
    }
    sign(edge,13.5,-2.23,4.25,0.95,'MONZA','#9a261a')
    const pole=edge-monzaTower.mast
    box(pole,14.18,monzaTower.forward,.431,.26,.431,steel)
    box(pole,14.598,monzaTower.forward,.183,.576,.183,slate)
    for(let index=0;index<3;index++)box(edge+1.86,8.048,(index-1)*1.015,.09,9.816,1.015,italian[index])
    const silhouette=batch.count
    if(detail){
      towerDrains(edge)
      for(const [across,along] of stanchions){
        box(across,3.004,along,.177,.032,.168,slate)
        for(const corner of sides)box(across+corner*.059,3.028,along+corner*.054,.029,.019,.03,steel)
      }
      box(edge-2.062,3.004,0,.444,.032,.951,slate)
      box(edge-2.062,3.026,0,.404,.018,.911,steel)
      for(const end of sides)box(edge-2.062,3.046,end*.416,.168,.022,.073,white)
      for(const end of sides)box(edge-2.264,3.043,end*.274,.061,.041,.149,slate)
      for(const side of sides){
        box(edge+side*2.432,3.063,0,.036,.15,4.83,steel)
        box(edge,3.063,side*2.409,4.831,.15,.039,steel)
        for(let vent=0;vent<10;vent++)box(edge,3.306+vent*.099,side*1.874,3.077,.032,.101,steel,0,0,side*.266)
        for(let vent=0;vent<8;vent++){
          const height=4.12+vent*1.03
          for(let slat=-2;slat<=2;slat++)box(edge-1.938,height+slat*.112,side*.76,.136,.031,1.18,steel,-.287)
          for(const flange of sides)box(edge-1.917,height,side*.76+flange*.59,.173,.593,.057,slate)
        }
        const mast=edge+.47+side*.77
        box(mast,14.787,side*.667,.251,.124,.264,slate)
        for(const height of [15.11,15.85,16.61])box(mast,height,side*.667,.137,.138,.143,slate)
        for(const guide of sides){
          box(edge+side*1.665,8.044,guide*1.877,.061,9.691,.049,slate)
          for(let row=0;row<=9;row++)box(edge+side*1.69,3.479+row*1.018,guide*1.903,.076,.065,.052,steel)
        }
      }
      for(const across of sides)for(const along of sides)box(pole+across*.154,14.342,monzaTower.forward+along*.154,.047,.064,.047,slate)
      for(const height of [14.465,14.816])box(pole,height,monzaTower.forward,.222,.056,.22,white)
    }
    const tower=flush()
    tower.name='monza-clock-tower'
    if(detail){
      const cladding=towerCladding(edge)
      const update=scene.userData.update,origin=sample(monzaTower.station),total=tower.count
      scene.userData.update=sim=>{
        update?.(sim)
        const distance=(origin.x-sim.x)**2+(origin.z-sim.z)**2
        if(distance<122**2)tower.count=total
        else if(distance>140**2)tower.count=silhouette
        cladding.visible=tower.count===total
      }
    }
  }
  function chalet(){
    const edge=-site(864)-6.21,woodDoor=0x4e3524
    box(edge,1.83,0,7.76,8.31,11.6,0xb89a7d)
    for(const side of sides){
      box(edge+side*2.2,7.03,0,5.22,0.32,12.92,slate,-side*0.5)
      beam([edge+side*3.9,5.8,-5.78],[edge,8.12,-5.78],0.2,white)
      box(edge+side*4.46,5.74,0,.23,.19,13.11,steel)
      box(edge+side*4.37,5.62,0,.147,.13,13.11,slate)
      box(edge+side*3.93,2.63,-5.52,.126,5.76,.132,steel)
      beam([edge+side*4.41,5.76,-5.52],[edge+side*3.93,5.26,-5.52],.13,steel)
      for(let roofline=0;roofline<12;roofline++){
        const distance=.21+roofline*.372
        box(edge+side*distance,8.39-distance*.546,0,.15,.053,12.96,0x465566,-side*.5)
      }
      for(let tie=-6;tie<=6;tie++)beam([edge+side*3.82,5.06,tie],[edge+side*4.33,5.66,tie],.112,0x734e36)
    }
    box(edge,8.31,0,.42,.24,13.08,steel)
    box(edge-1.71,8.06,3.79,.79,2.91,.98,0x875646)
    box(edge-1.71,9.58,3.79,1.03,.24,1.14,stone)
    box(edge-1.71,9.81,3.79,.62,.27,.77,slate)
    for(let row=0;row<10;row++)box(edge,5.81+row*0.218,0,7.7-row*0.74,0.25,11.59,stone)
    for(const up of [1.64,4.35]){
      for(let col=-1;col<=1;col++){
        const east=edge+col*2.31
        if(up<2&&col===0){
          box(edge,1.273,-5.856,1.427,2.431,.184,0x303f37)
          box(edge,1.29,-5.963,.094,2.426,.089,woodDoor)
          for(const side of sides){
            box(edge+side*.747,1.294,-5.997,.112,2.471,.084,white)
            box(edge+side*.354,1.744,-5.961,.557,1.163,.056,0x607686)
            box(edge+side*.354,.629,-5.961,.531,.793,.066,woodDoor)
            box(edge+side*.354,.639,-6.001,.418,.643,.041,0x32473c)
            box(edge+side*.125,1.048,-6.038,.044,.251,.099,0xd2b381)
          }
          for(const rail of [.116,1.109,2.398])box(edge,rail,-5.996,1.509,.091,.073,woodDoor)
          box(edge,2.543,-5.984,1.775,.145,.27,stone)
          continue
        }
        box(east,up,-5.82,1.42,1.78,.19,slate)
        box(east,up+.46,-5.93,1.37,.69,.05,0x607686)
        for(const post of [-1,0,1])box(east+post*.73,up,-5.997,.083,1.91,.076,white)
        for(const height of [-.92,.071,.92])box(east,up+height,-5.997,1.58,.092,.076,white)
        box(east,up-.97,-5.96,1.75,.124,.42,stone)
      }
      for(let col=-2;col<=2;col++){
        const along=col*2.23
        box(edge+3.88,up,along,.18,1.79,1.43,slate)
        box(edge+3.98,up+.46,along,.046,.69,1.38,0x71828d)
        for(const post of [-1,0,1])box(edge+4.02,up,along+.73*post,.084,1.91,.081,white)
        for(const height of [-.92,.071,.92])box(edge+4.02,up+height,along,.092,.091,1.58,white)
        box(edge+3.98,up-.97,along,.42,.121,1.76,stone)
        if(detail){
          const blossom=col%2?0xe1a945:0xa4212d
          box(edge+4.19,up-.82,along,.31,.29,1.48,0x785340)
          for(let shrub=-3;shrub<=3;shrub++){
            const lift=.08*Math.cos(col+shrub*2.1)
            box(edge+4.19,up-.64+lift,along+shrub*.22,.31,.27,.24,0x546833)
            box(edge+4.26,up-.51+lift,along+shrub*.22,.148,.099,.18,blossom)
          }
        }
      }
    }
    box(edge,3,-6.04,8.5,0.32,1.61,white)
    fence(edge-4.2,edge+4.2,3.09,-6.82,0.52,steel)
    box(edge,5.77,-5.852,7.77,1.122,.153,woodDoor)
    sign(edge,5.77,-5.94,7.64,1.04,'EAU ROUGE','#82231f')
    // Return elevation on the climb is visible when looking back down the valley.
    for(const rise of [1.52,4.24]){
      for(const bay of [-1,0,1]){
        const x=edge+bay*2.32
        box(x,rise,5.846,1.38,1.71,.136,slate)
        box(x,rise+.386,5.93,1.334,.777,.052,0x647d83)
        for(const dx of [-.704,0,.704])box(x+dx,rise,5.963,.069,1.79,.064,white)
        for(const dy of [-.861,0,.861])box(x,rise+dy,5.963,1.47,.071,.064,white)
        box(x,rise-.967,5.963,1.63,.148,.352,stone)
      }
    }
    for(const end of sides){
      beam([edge+4.41*end,5.81,6.43],[edge,8.23,6.43],.225,woodDoor,.155)
      beam([edge+3.46*end,6.01,5.89],[edge+.33*end,7.77,5.89],.123,woodDoor,.116)
    }
    box(edge,6.018,5.91,7.74,.19,.149,woodDoor)
    box(edge+3.958,2.988,0,.103,.514,11.59,0x655040)
    for(const [slot,tone] of [0x1c2123,0xe5b22d,0xb32429].entries()){
      box(edge+4.018,2.992,(slot-1)*3.85,.041,.103,3.85,tone)
    }
    sign(edge+4.053,2.989,-3.343,1.43,.473,'T 02','#2c3834','#f4efde',Math.PI/2)
    for(const end of sides){
      const corner=edge+4.17*end
      for(const up of [3.47,3.86,4.31])box(corner,up,-6.3,.059,.056,1.1,steel)
      box(corner,3.724,-5.96,.071,1.239,.074,steel)
      box(edge+4.063*end,4.31,-5.96,.231,.062,.073,steel)
      beam([corner,3.01,-6.72],[edge+3.77*end,2.15,-5.75],.128,slate)
      box(edge+3.97*end,1.92,-5.96,.149,7.59,.139,steel)
      if(detail)for(const up of [.39,2.14,3.74,5.29])box(edge+3.97*end,up,-5.96,.201,.067,.19,slate)
    }
    const silhouette=batch.count
    if(detail){
      const wood=[0x754a30,0x644331,0x805a40,0x73523e]
      // Mortared brick courses and flue caps remain inside the near LOD.
      for(let row=0;row<12;row++){
        const y=8.223+.102*row
        for(const side of sides){
          box(edge-1.71+side*.398,y,3.79,.012,.016,.987,stone)
          box(edge-1.71,y,3.79+side*.491,.795,.016,.012,stone)
          for(const joint of [-.287,.072]){
            const offset=joint+(row%2)*.146
            box(edge-1.71+offset,y+.051,3.79+side*.492,.013,.091,.012,stone)
            box(edge-1.71+side*.398,y+.051,3.79+offset,.012,.091,.013,stone)
          }
        }
      }
      for(const side of sides){
        const z=3.79+side*.229
        box(edge-1.71,10.047,z,.314,.273,.318,0x9a5843)
        box(edge-1.71,10.184,z,.364,.067,.364,0xac6a55)
        box(edge-1.71,10.221,z,.254,.018,.251,slate)
      }
      for(let index=-19;index<=19;index++){
        const across=index*.18,top=8.16-.55*Math.abs(across)
        box(edge+across,(top+6.19)/2,-5.836,.174,top-6.19,.104,wood[Math.abs(index)%4])
      }
      for(const end of sides){
        beam([edge+end*4.42,5.77,-6.457],[edge,8.22,-6.457],.207,wood[1],.182)
        beam([edge+end*4.42,5.9,-6.495],[edge,8.35,-6.495],.071,0xc7bba2,.181)
        beam([edge+end*2.41,6.29,-5.897],[edge+end*.64,7.62,-5.897],.13,0x422d20,.126)
        box(edge+end*.622,6.896,-5.923,.11,1.19,.124,wood[1])
      }
      box(edge,6.91,-5.911,1.193,1.119,.079,0x291f18)
      for(let slat=0;slat<8;slat++)box(edge,6.41+slat*.137,-5.991,1.161,.069,.183,wood[slat%4],0,0,.37)
      for(const up of [6.332,7.493])box(edge,up,-5.977,1.355,.102,.175,wood[0])
      for(const up of [1.64,4.35]){
        for(let col=-1;col<=1;col++){
          const east=edge+col*2.31
          for(const end of sides){
            const hinge=east+.926*end
            box(hinge,up,-5.854,.273,1.83,.103,0x35554b)
            for(let strip=0;strip<11;strip++)box(hinge,up-.768+strip*.153,-5.932,.251,.122,.086,strip%2?0x406452:0x3b5c4d,0,0,.32)
            for(const height of [-.684,.684])box(hinge,up+height,-5.986,.274,.034,.022,slate)
          }
        }
        for(let col=-2;col<=2;col++){
          const along=col*2.23
          box(edge+3.961,up+.992,along,.193,.11,1.821,wood[2])
          box(edge+4.09,up+.976,along,.184,.042,1.893,slate,0,0,-.155)
          for(const end of sides)box(edge+4.139,up-.813,along+end*.575,.395,.383,.061,steel)
        }
      }
    }
    const house=flush()
    house.name='eau-rouge-chalet'
    if(detail){
      for(const up of [1.64,4.35]){
        for(const row of [-1,1]){
          const center=up+(row<0?-.426:.494),height=row<0?.901:.767
          const tint=row<0?0x2e4140:0x6c7d83
          for(let col=-1;col<=1;col++){
            if(up<2&&col===0)box(edge+row*.354,1.744,-5.99,.557,1.163,.015,0x4d635f)
            else box(edge+col*2.31,center,-5.964,1.402,height,.015,tint)
          }
          for(let col=-2;col<=2;col++)box(edge+4.013,center,col*2.23,.015,height,1.402,tint)
        }
      }
      const panes=flush(),total=house.count,origin=sample(864),update=scene.userData.update
      panes.name='eau-rouge-glazing'
      panes.castShadow=false
      panes.material=new T.MeshStandardMaterial({roughness:settings.wet?.093:.144,metalness:.43,envMapIntensity:1.48})
      scene.userData.update=sim=>{
        update?.(sim)
        const distance=(origin.x-sim.x)**2+(origin.z-sim.z)**2
        if(distance<124**2){house.count=total;panes.visible=true}
        else if(distance>145**2){house.count=silhouette;panes.visible=false}
      }
    }
    scene.userData.fitRaidillonFlags=surface=>{
      const positionAt=sample(864)
      site(864)
      function ground(across,ahead){
        const base=position.set(edge+across,0,ahead).applyMatrix4(frame)
        return surface(base.x,base.z)-positionAt.y
      }
      for(const side of sides){
        const across=side*2.19,along=side*5.81
        const bottom=Math.min(ground(across,5.93),ground(side*3.9,5.93),ground(side*.97,5.93))-.38
        box(edge+across,(bottom+.438)/2,-5.86,3.365,.438-bottom,.182,0x626359)
        box(edge+across,.484,-5.885,3.387,.111,.194,stone)
        const base=Math.min(ground(3.935,along),ground(3.935,0))-.34
        box(edge+3.914,(base+.433)/2,along*.5,.149,.433-base,5.8,0x67685d)
        box(edge+3.937,.491,along*.5,.181,.127,5.8,stone)
      }
      const rise=.086,bottom=ground(0,6.94),steps=Math.max(1,Math.ceil((rise-bottom)/.175))
      const tread=steps===1?0:(rise-bottom)/steps
      for(let step=0;step<steps;step++){
        const along=step?6.69+step*.319:6.327,top=rise-step*tread
        const base=Math.min(top-.22,ground(-.99,along)-.24,ground(.99,along)-.24)
        box(edge,(base+top)/2,-along,2.084,top-base,step?.343:1.038,0x807e71)
        box(edge,top-.041,-along,2.149,.091,step?.358:1.06,stone)
      }
      const baseParts=batch.count
      if(detail){
        const random=generator(73726),masonry=[0x777266,0x807968,0x958d80,0x857e73,0x726e62]
        for(const side of sides){
          const across=edge+side*.965
          const along=6.69+(steps-1)*.319,drop=(steps-1)*tread
          for(const lift of [.468,.911]){
            beam([across,rise+lift,-5.95],[across,rise+lift,-6.69],.048,slate)
            if(steps>1)beam([across,rise+lift,-6.69],[across,rise+lift-drop,-along],.048,slate)
          }
          const upright=(depth,top)=>{
            box(across,top+.467,-depth,.049,.932,.047,slate)
            box(across,top+.027,-depth,.126,.055,.117,steel)
            box(across,top+.916,-depth,.071,.071,.068,steel)
          }
          upright(6.041,rise)
          for(let step=0;step<steps;step++)upright(6.69+step*.319,rise-step*tread)
          for(let row=0;row<8;row++){
            let start=1.024
            const top=.432-.226*row
            while(start<3.854){
              const width=row%2&&start===1.024?.259:.428+random()*.256
              const end=start+width>3.69?3.858:start+width
              const center=(start+end)/2*side
              if(top>ground(center,5.994)-.08)box(edge+center,top-.108,-5.965,end-start,.214,.039+.026*random(),masonry[Math.floor(random()*5)])
              start=end+.013
            }
          }
        }
        for(let row=0;row<7;row++){
          const top=.432-.226*row
          let start=-5.813
          while(start<5.805){
            const end=Math.min(5.806,start+.39+random()*.26)
            const along=(start+end)*.5
            if(top>ground(4.018,along)-.08)box(edge+3.996,top-.108,-along,.038+.028*random(),.214,end-start,masonry[Math.floor(random()*5)])
            start=end+.012
          }
        }
      }
      const foundation=flush()
      foundation.name='eau-rouge-foundation'
      if(detail){
        const update=scene.userData.update
        scene.userData.update=sim=>{
          update?.(sim)
          foundation.count=house.count===silhouette?baseParts:foundation.instanceMatrix.count
        }
      }
      for(let index=0;index<9;index++){
        const edge=site(1009+index*12,0,0,true,true)+1.45
        const anchor=position.set(edge,0,0).applyMatrix4(frame)
        const base=surface(anchor.x,anchor.z)-anchor.y
        box(edge,base-.43,0,.691,1.32,.689,stone)
        box(edge,base+.266,0,.432,.072,.43,slate)
        box(edge,base+.471,0,.145,.356,.144,steel)
        if(detail)for(const side of sides)for(const end of sides)box(edge+side*.154,base+.335,end*.15,.052,.066,.053,steel)
        flag(edge,base+.302,0)
      }
      flush().name='raidillon-flags'
      hoistFlags()
      delete scene.userData.fitRaidillonFlags
    }
  }
  function wheel(){
    site(298,-85,.63)
    frame.elements[13]-=2.43
    const radius=22.5,center=27.5,steps=64,outer=-1.85,inner=-3.66
    const point=(index,depth,offset=0)=>{
      const theta=index/steps*2*Math.PI
      return [Math.cos(theta)*(radius+offset),center+Math.sin(theta)*(radius+offset),depth]
    }
    box(0,-1.12,0,32,2.36,18,stone)
    box(0,1.18,0,12.9,2.29,7.4,steel)
    box(0,2.31,0,13.31,.18,7.6,white)
    for(const side of sides){
      for(const end of sides){
        fence(3.66*end-2.62,3.66*end+2.62,2.36,side*1.58,1.75,steel)
        box(end*3.66,2.404,side*1.71,5.26,.018,.09,0xf5be34)
      }
      box(0,1.12,side*5.19,11.84,2.34,2.74,stone)
      box(0,2.34,side*5.19,12.05,.16,2.84,white)
      box(0,5.89,side*4.61,13.28,.19,4.47,white)
      box(0,5.71,side*6.81,13.28,.39,.21,red)
      for(const height of [2.84,3.24,3.64])box(0,height,side*6.41,11.7,.064,.078,steel)
      for(const lateral of [-5.85,-2.96,0,2.96,5.85]){
        box(lateral,4.14,side*6.41,.146,3.54,.147,steel)
        beam([lateral,4.94,side*6.41],[lateral,5.83,side*4.92],.097,steel)
      }
      for(let row=0;row<13;row++){
        const east=side*(6.18+row*.32),up=2.33-row*.17
        box(east,up*.5,side*5.24,.33,up,1.88,stone)
        box(east+side*.12,up+.017,side*5.24,.047,.028,1.86,0xf5be34)
      }
      for(const end of sides){
        const along=side*5.24+end*.9
        beam([side*6.18,3.334,along],[side*10.02,1.294,along],.075,white)
        for(const row of [0,4,8,12])box(side*(6.18+row*.32),2.84-.17*row,along,.07,1.03,.07,white)
      }
    }
    sign(0,5.76,-6.94,6.62,.75,'CIRCUIT WHEEL','#b71827')
    // Keep the boarding queue outside the cylinder swept by hanging cabins.
    for(const side of sides){
      for(const x of [-4.42,-1.48,1.48,4.42]){
        box(x,2.91,side*3.41,.197,1.031,.316,steel)
        box(x,3.434,side*3.41,.237,.095,.357,white)
        box(x,3.317,side*3.581,.131,.073,.039,0x54b995)
        if(detail)for(const h of [2.79,3.21])box(x,h,side*4.72,.055,.055,2.47,steel)
      }
      for(const leg of sides){
        box(leg*2.95,2.996,side*3.41,2.74,.147,.136,red)
        for(let n=-2;n<=2;n++)box(leg*2.95+n*.531,2.996,side*3.41,.24,.149,.141,white)
      }
    }
    for(const side of sides){
      for(const leg of sides){
        beam([leg*13,-2,side*7.2],[0,center,side*4.2],1.34,red)
        beam([leg*13,-2,side*7.2],[leg*2.74,13.52,side*5.62],.65,red)
      }
      for(const level of [13.52,17.82]){
        const reach=(center-level)/(center+2)
        const extent=4.2+3*reach
        box(0,level,side*extent,26*reach,.32,.32,red)
        if(detail)box(0,level+.71,side*(extent-.072),26*reach-.62,.18,.18,red)
      }
      box(0,center,side*4.32,6.18,6.18,1.45,red)
    }
    box(0,center,0,3.55,3.55,9,red)
    sign(0,center,-5.065,5.12,1.64,'SUZUKA','#bd141c')
    flush()
    const origin=frame.clone(),pivot=origin.clone().multiply(new T.Matrix4().makeTranslation(0,center,0))
    frame.makeTranslation(0,-center,0)
    for(const side of sides){
      for(let index=0;index<steps;index++){
        const depth=side*1.64
        beam(point(index,depth,outer),point(index+1,depth,outer),.28,white)
        beam(point(index,depth,inner),point(index+1,depth,inner),.18,steel)
        if(index%2===0){
          beam([0,center,depth*2],point(index,depth,inner),.135,white)
          beam(point(index,depth,inner),point(index,depth),.165,white)
          beam(point(index,depth),point(index+2,depth),.05,steel)
        }
        if(detail){
          beam(point(index,depth,inner),point(index+1,-depth,inner),.087,white)
          beam(point(index,depth,index%2?outer:inner),point(index+1,depth,index%2?inner:outer),.102,white)
          if(index%2===0){
            const [east,up]=point(index,depth)
            box(east,up,depth,.366,.362,.237,red,Math.PI*index/32)
            box(east,up,depth+side*.129,.166,.165,.053,steel,Math.PI*index/32)
          }
        }
      }
    }
    const rim=flush(),cabins=[]
    rim.matrixAutoUpdate=false
    rim.matrix.copy(pivot)
    rim.matrixWorldNeedsUpdate=true
    const glazing=new T.LatheGeometry([[1.09,-1.78],[1.22,-1.64],[1.32,-1.32],[1.34,-.91],[1.29,-.64],[1.14,-.47]].map(([width,height])=>new T.Vector2(width,height)),detail?24:12)
    const panes=new T.InstancedMesh(glazing,new T.MeshStandardMaterial({color:0x497b94,roughness:settings.wet?.16:.24,metalness:.25,transparent:true,opacity:.56,depthWrite:false}),steps/2)
    panes.receiveShadow=true
    if(detail){
      const lamps=new T.InstancedMesh(geometry,new T.MeshBasicMaterial(),steps*8)
      for(let index=0;index<lamps.count;index++){
        const phase=index*4*Math.PI/lamps.count
        transform.makeRotationZ(phase).scale(scale.set(.123,.259,.122))
        transform.setPosition((radius+outer)*Math.cos(phase),(radius+outer)*Math.sin(phase),index<steps*4?1.8:-1.8)
        lamps.setMatrixAt(index,transform)
        lamps.setColorAt(index,new T.Color(index%16<8?0xfff4c9:0xf44232))
      }
      const lightLevel=scene.userData.sun?.intensity??2
      lamps.material.color.setScalar(T.MathUtils.clamp((settings.wet?2.5:1.94)-.36*lightLevel,.77,2.46))
      rim.add(lamps)
    }
    frame.identity()
    for(let index=0;index<steps;index+=2){
      const [edge,up]=point(index,0)
      const tint=0xce2428
      const start=batch.count
      cabins.push({edge,rise:up-center,start})
      box(edge,up,0,0.28,0.28,3.52,steel)
      box(edge,up-2.37,0,1.94,.27,1.94,tint)
      box(edge,up-.311,0,1.89,.37,1.89,tint)
      const count=detail?12:8
      for(let segment=0;segment<count;segment++){
        const sector=(segment+.5)*Math.PI*2/count,sine=Math.sin(sector),cosine=Math.cos(sector)
        const arc=(offset,height,depth,span,paint)=>box(edge+offset*sine,up+height,-offset*cosine,(2*offset+depth)*Math.tan(Math.PI/count)+.004,span,depth,paint,0,sector)
        arc(1.083,-2.03,.345,.723,tint)
        arc(1.072,-.46,.346,.238,tint)
        if(!detail)continue
        arc(1.232,-1.68,.092,.106,white)
        arc(1.191,-2.29,.168,.055,white)
        if(segment%2===0)box(edge+sine*1.288,up-1.12,-cosine*1.288,.082,1.24,.128,white,0,sector)
      }
      if(detail){
        for(const side of sides){
          box(edge,up-1.83,side*.66,1.49,.173,.47,slate)
          box(edge,up-1.51,side*.84,1.49,.49,.092,slate)
          box(edge,up-1.68,side*1.298,.41,.057,.089,steel)
          beam([edge,up,side*1.36],[edge+side*.74,up-.34,side*.88],.086,steel)
        }
        const occupants=(index*13+4)%7
        for(let rider=0;rider<occupants;rider++){
          const lateral=edge+((rider%3)-1)*.509,side=rider<3?1:-1
          box(lateral,up-1.462,side*.613,.349,.576,.258,[white,red,steel,slate][(rider+index)%4])
          box(lateral,up-1.063,side*.591,.211,.256,.218,0xbd8c6d)
          box(lateral,up-.971,side*.608,.228,.097,.236,slate)
        }
      }
      cabins.at(-1).count=batch.count-start
    }
    animatedCabins(origin,pivot,rim,cabins,center,radius,720,panes)
  }
  function animatedCabins(origin,pivot,rim,cabins,center,radius,period,panes){
    const gondolas=flush(),anchors=new Int16Array(gondolas.count*2)
    for(const {edge,rise,start,count} of cabins){
      const east=Math.round(edge/radius*32767),up=Math.round(rise/radius*32767)
      for(let part=start;part<start+count;part++){
        anchors[2*part]=east
        anchors[2*part+1]=up
      }
    }
    gondolas.geometry=geometry.clone()
    gondolas.geometry.setAttribute('cabinAnchor',new T.InstancedBufferAttribute(anchors,2,true))
    const rotationDelta={value:new T.Vector2()}
    const rotateCabin=shader=>{
      shader.uniforms.rotationDelta=rotationDelta
      shader.vertexShader='attribute vec2 cabinAnchor; uniform vec2 rotationDelta;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        vec2 shift=vec2(dot(cabinAnchor,rotationDelta*vec2(1.,-1.)),dot(cabinAnchor.yx,rotationDelta));
        mat4 shifted=instanceMatrix;
        shifted[3].xy+=shift;
        #define instanceMatrix shifted
      `)
    }
    gondolas.material=material.clone()
    gondolas.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
    const depth=gondolas.customDepthMaterial
    gondolas.material.addEventListener('dispose',function releaseDepth(){
      this.removeEventListener('dispose',releaseDepth)
      depth.dispose()
    })
    gondolas.material.onBeforeCompile=gondolas.customDepthMaterial.onBeforeCompile=rotateCabin
    frame.copy(origin)
    gondolas.matrixAutoUpdate=false
    gondolas.matrix.copy(origin)
    gondolas.matrixWorldNeedsUpdate=true
    gondolas.boundingSphere=new T.Sphere(new T.Vector3(0,center,0),radius+6)
    panes.instanceMatrix.setUsage(T.DynamicDrawUsage)
    panes.boundingSphere=gondolas.boundingSphere.clone()
    cabins.forEach(({edge,rise},index)=>panes.setMatrixAt(index,transform.makeTranslation(edge,center+rise,0)))
    gondolas.add(panes)
    const spin=new T.Matrix4(),part=new T.Matrix4()
    const update=scene.userData.update
    let previous=-1
    scene.userData.update=sim=>{
      update?.(sim)
      const range=(sim.x-pivot.elements[12])**2+(sim.z-pivot.elements[14])**2
      const tick=Math.floor((sim.clock??0)*(detail?24:12))
      if(tick===previous||range>1300**2)return
      previous=tick
      const phase=(sim.clock??0)*Math.PI*2/period,cosine=Math.cos(phase),sine=Math.sin(phase)
      rim.matrix.multiplyMatrices(pivot,spin.makeRotationZ(phase))
      rim.matrixWorldNeedsUpdate=true
      rotationDelta.value.set(radius*(cosine-1),radius*sine)
      for(let index=0;index<cabins.length;index++){
        const {edge,rise}=cabins[index]
        panes.setMatrixAt(index,part.makeTranslation(edge*cosine-rise*sine,center+rise*cosine+edge*sine,0))
      }
      panes.instanceMatrix.needsUpdate=true
    }
  }
  function singaporeFlyer(){
    site(4475,38)
    for(const side of sides){
      for(let post=-4;post<=4;post++)box(post*1.62,.168,side*3.92,.082,1.19,.087,steel)
      for(const level of [-.213,.067,.349,.717])box(0,level,side*3.92,13.17,level>.61?.096:.042,.086,level>.61?white:steel)
    }
    site(4475,92,-.83)
    const origin=frame.clone(),center=88.21,radius=75,segments=112
    const pivot=origin.clone().multiply(new T.Matrix4().makeTranslation(0,center,0))
    const silver=0xbcc9cd,glass=0x426273,teal=0x6797a3
    const collarDepth=2.59,collarWidth=2.02,collarHeight=1.93
    const seat=radius-(collarWidth+collarHeight)*.5+.029
    box(0,-3.1,0,80,6.4,46,stone)
    for(let level=0;level<3;level++){
      const height=level*3.68
      box(0,height+1.78,0,71,3.64,42,glass)
      box(0,height+3.58,0,73,.39,43.4,white)
      for(const side of sides){
        for(let pane=-13;pane<=13;pane++)box(pane*2.69,height+1.79,side*21.05,.174,3.56,.21,silver)
        box(0,height+2.96,side*21.27,71.8,.14,.63,teal)
      }
    }
    for(const side of sides){
      box(0,center,side*9.2,7.19,7.19,1.44,silver,Math.PI/4)
      box(0,center,side*10.1,5.29,5.29,1.46,white)
      for(const leg of sides){
        beam([leg*26,3.8,side*17],[0,center,side*9.2],2.64,white)
        beam([leg*28,2.1,side*19],[0,center,side*10.19],1.06,silver)
        box(leg*23.7,10.98,side*16.45,5.35,1.91,6.46,slate)
      }
    }
    box(0,center,0,5.6,5.6,19,white,Math.PI/4)
    for(const side of sides){
      for(let pane=-7;pane<=7;pane++)box(side*35.62,5.47,pane*2.85,.25,11.04,.23,silver)
      for(let wing=-3;wing<=3;wing++){
        const entry=wing*2.18
        box(entry,1.53,side*21.182,2.08,2.85,.396,0x233d47)
        box(entry,1.53,side*21.42,.098,2.91,.12,white)
        box(entry,1.18,side*21.47,2.04,.071,.093,silver)
      }
      box(0,3.52,side*23.41,25.43,.354,5.72,white)
      for(let column=-2;column<=2;column++){
        const offset=column*5.89
        box(offset,1.56,side*25.34,.231,3.91,.231,silver)
        beam([offset,2.18,side*25.34],[offset,3.46,side*23.01],.11,steel)
        box(offset+1.08,3.322,side*23.66,1.84,.061,.61,0xf7ebc3)
      }
      for(let stair=0;stair<3;stair++){
        const height=.51-.17*stair,along=side*(23.23+.441*stair)
        box(0,-.4+height/2,along,23.15,height,.452,stone)
        box(0,-.391+height,along+side*.172,23.16,.024,.068,white)
      }
      box(0,9.28,side*21.657,21.67,2.61,.179,slate)
      for(const row of [-3,-1,1,3])box(row*2.69,9.28,side*21.347,.155,2.42,.509,silver)
      sign(0,9.28,side*21.76,21.5,2.48,'SINGAPORE  FLYER','#274351','#f4f2e8',side>0?Math.PI:0)
    }
    flush();frame.identity()
    const ring=(index,depth,span)=>{
      const phase=index*Math.PI*2/segments
      return [Math.cos(phase)*span,Math.sin(phase)*span,depth]
    }
    for(let index=0;index<segments;index++){
      const core=ring(index,0,69.81),next=ring(index+1,0,69.81)
      beam(core,next,.51,silver)
      for(const side of sides){
        const outer=ring(index,side*2.18,72.38)
        beam(outer,ring(index+1,side*2.18,72.38),.58,white)
        beam(core,outer,.241,silver)
        if(detail)beam(next,outer,.17,silver)
        if(index%4===0){
          beam([0,0,side*7.3],core,.105,silver)
          beam(ring(index,side*2.33,72.38),ring(index,side*collarDepth,seat),.319,white,.227)
        }
      }
    }
    const rim=flush(),cabins=[]
    rim.matrixAutoUpdate=false;rim.matrix.copy(pivot);rim.matrixWorldNeedsUpdate=true
    const half=[[1.69,.043,white],[1.62,.074,teal],[1.62,1.67,glass],[1.78,1.72,white],[1.79,1.87,white],
      [1.64,1.91,glass],[1.64,3.21,glass],[1.76,3.26,white],[1.76,3.39,white],[1.62,3.43,teal],
      [1.57,3.67,teal],[1.43,3.88,glass],[1.19,4.07,glass],[.71,4.19,glass],[0,4.24,teal]]
    const profile=[...half.slice().reverse().map(([width,along,color])=>[width,-along,color]),...half]
    const shell=new T.LatheGeometry(profile.map(([width,along])=>new T.Vector2(width,along)),detail?32:16)
    shell.rotateX(Math.PI/2)
    const colors=[],tone=new T.Color(),points=shell.attributes.position
    for(let vertex=0;vertex<points.count;vertex++){
      const [,depth,color]=profile[vertex%profile.length],height=points.getY(vertex)
      const stripe=Math.abs(depth)<3.43&&(height>1.42||height<-.99||Math.abs(height+.67)<.055)
      tone.setHex(stripe?white:color)
      colors.push(tone.r,tone.g,tone.b,!stripe&&color===glass?.52:1)
    }
    shell.setAttribute('color',new T.Float32BufferAttribute(colors,4))
    const cabinWidth=2.72,cabinLength=26/cabinWidth
    shell.scale(1.16,1.11,cabinLength/6.62)
    const finish=new T.MeshStandardMaterial({vertexColors:true,roughness:settings.wet?.16:.24,metalness:.36,transparent:true,depthWrite:false})
    const capsules=new T.InstancedMesh(shell,finish,segments/4)
    capsules.castShadow=detail;capsules.receiveShadow=true
    for(let index=0;index<segments;index+=4){
      const [edge,rise]=ring(index,0,radius)
      const start=batch.count,height=rise+center
      box(edge,height-1.11,0,cabinWidth,.16,cabinLength,silver)
      box(edge,height-.79,0,.69,.51,5.56,slate)
      box(edge,height-.504,0,.75,.117,5.66,white)
      for(const side of sides){
        box(edge+side*1.62,height-.184,0,.072,.081,9.02,silver)
        box(edge+side*1.31,height-.076,0,.112,1.97,.132,white)
        box(edge+side*1.47,height-.184,0,.339,.106,.133,white)
        box(edge,height-.068,side*4.64,.14,2.19,.14,white)
        if(!detail)continue
        for(let panel=0;panel<16;panel++){
          const phase=(panel+.5)*Math.PI/8
          box(edge+collarWidth*Math.cos(phase),height+collarHeight*Math.sin(phase),side*collarDepth,.121,.81,.237,silver,phase)
        }
        for(let guest=0;guest<9;guest++){
          if((guest+index+side)%5===0)continue
          const along=(guest-4)*.95,across=edge+side*(1.02+.15*Math.sin(guest*3+index))
          box(across,height-.613,along,.224,.822,.311,slate)
          box(across,height+.083,along,.29,.601,.426,[teal,white,red,slate,silver][(index+guest)%5])
          box(across,height+.548,along,.217,.279,.219,0xb48668)
          box(across,height+.671,along,.242,.116,.244,slate)
        }
      }
      cabins.push({edge,rise,start,count:batch.count-start})
    }
    animatedCabins(origin,pivot,rim,cabins,center,radius,1920,capsules)
  }
  function crossing(){
    const upper=sample(4691),lower=sample(2610)
    const spread=site(4691),drop=upper.y-lower.y,deck=spread+.31
    const green=0x486354,plate=0x667670,concrete=0x9d9b90,coal=0x303536
    const half=28,bays=16,span=half*2/bays
    frame.multiply(new T.Matrix4().makeRotationX(Math.atan(upper.grade)))
    box(0,-.48,0,deck*2,.56,half*2+6,concrete)
    for(let col=-4;col<=4;col++){
      const edge=col*(deck-.48)/4
      box(edge,-1.43,0,.138,1.3,half*2,green)
      for(const height of [-.8,-2.104])box(edge,height,0,.51,.089,half*2,plate)
      for(const side of sides){
        box(edge,-2.25,side*(half-.48),.71,.214,.69,slate)
        box(edge,-2.397,side*(half-.48),.82,.109,.81,steel)
      }
      for(let row=0;row<=bays;row++){
        const along=row*span-half
        if(detail||Math.abs(col)===4)box(edge,-1.435,along,.432,1.22,.044,plate)
        if(detail&&col<4){
          const next=(col+1)*(deck-.48)/4
          beam([edge,-.94,along],[next,-1.914,along],.066,steel)
          beam([edge,-1.914,along],[next,-.94,along],.066,steel)
        }
      }
    }
    for(const side of sides){
      const end=side*(half+.77),edge=side*deck
      box(0,-drop*.5-1.67,end,deck*2+.54,drop-2.25,2.67,concrete)
      box(0,-2.817,side*half,deck*2+.98,.738,3.429,stone)
      box(0,-3.189,side*half,deck*2+1,.083,3.44,slate)
      for(let col=-4;col<=4;col++){
        const lateral=col*(deck-.48)/4
        box(lateral,-drop*.5-1.64,side*(half-.92),.816,drop-2.85,.836,0x86867e)
        box(lateral,-3.46,side*(half-1.11),1.288,.623,1.12,concrete)
      }
      box(edge,-.118,0,.42,.979,half*2+5,stone)
      box(edge,-.52,0,.511,.165,half*2+5,steel)
      for(let row=0;row<=bays;row++){
        const along=row*span-half
        box(edge,.425,along,.32,.128,.42,slate)
        box(edge,2.13,along,.127,3.51,.149,coal)
        if(row%4===2){
          box(edge,4.127,along,.113,.589,.145,slate)
          for(const rise of [4.038,4.291]){
            box(edge-side*.13,rise,along,.186,.219,.582,slate)
            box(edge-side*.223,rise,along,.018,.174,.51,0xc6d3da)
          }
        }
        if(!detail)continue
        for(const shift of [-.119,.119]){
          box(edge,.52,along+shift,.135,.108,.067,steel)
          box(edge+side*.199,-.177,along+shift,.083,.631,.044,0x88877f)
        }
      }
      for(let row=0;row<(detail?10:5);row++)box(edge,.615+row*(detail ? .349 : .763),0,.024,.024,half*2,0x969da0)
      for(const end of sides){
        box(edge+side*.25,-drop*.5-1.64,end*(half+.66),.266,drop-1.9,.268,plate)
        for(const height of [-3.2,-4.8,-6.4,-8.0])box(edge+side*.25,height,end*(half+.66),.315,.104,.323,slate)
        const outward=side===end?6.58:13.4,near=side*(deck-.19),far=near+side*outward
        const station=end*(half-.48),top=-.8,base=-drop-1.43,finish=-drop+.69
        const segments=detail?16:8,slope=(finish-top)/(far-near)
        const rake=new T.Matrix4().makeShear(slope,0,0,0,0,0)
        for(let panel=0;panel<segments;panel++){
          const ratio=(panel+.5)/segments,high=T.MathUtils.lerp(top,finish,ratio)
          const across=T.MathUtils.lerp(near,far,ratio)
          const width=outward/segments+.002
          rake.setPosition(across,(high+base)/2,-station)
          transform.copy(rake).scale(scale.set(width,high-base,1.06)).premultiply(frame)
          batch.append(transform,panel%4===0?0x868980:concrete)
          if(panel%4===1){
            box(across,(high+base)/2,station-end*.56,.084,high-base,.083,steel)
            box(across,high-.49,station-end*.62,.234,.223,.065,slate)
          }
        }
        beam([near,top,station],[far,finish,station],.46,0x939185,1.18)
        beam([near,top-.24,station-end*.571],[far,finish-.24,station-end*.571],.074,steel)
      }
    }
    // Cable runs and luminaires follow the upper deck's grade.
    for(const side of sides){
      const run=side*(deck-.48)*.375
      for(const dx of [-.18,.18])box(run+dx,-1.97,0,.058,.154,half*2,plate)
      box(run,-2.034,0,.416,.056,half*2,coal)
      for(let bay=-7;bay<=7;bay++){
        const along=bay*span
        box(run,-1.966,along,(deck-.48)*.25,.083,.1,steel)
        if(bay%2!==0)continue
        box(run,-2.148,along,.577,.172,1.741,coal)
        box(run,-2.254,along,.461,.062,1.589,0xffedbf)
        if(detail)for(const dz of [-.683,0,.683])box(run,-2.29,along+dz,.534,.026,.041,steel)
      }
      for(const end of sides){
        const x=side*(deck-.48)*.75,z=end*(half-1.39)
        box(x,-4.18,z,.753,1.38,.196,coal)
        for(let band=0;band<4;band++)box(x,-4.608+band*.289,z-end*.108,.672,.133,.039,0xf2bc42,side*.257)
      }
    }
    if(settings.race){
      const panelWidth=17.6,fascia=panelWidth*3
      box(deck+.27,-1.05,0,.134,2.34,fascia,0x5a1831)
      for(const shift of [-panelWidth,0,panelWidth])sign(deck+.35,-1.05,shift,panelWidth,2.34,'SUZUKA CIRCUIT','#5a1831','#fff7eb',Math.PI/2)
      box(deck+.26,-2.272,0,.226,.113,fascia+.08,plate)
      for(let row=0;row<=bays;row+=detail?1:2){
        const along=(row/bays-.5)*(fascia-.6)
        box(deck-.106,-2.212,along,.746,.14,.176,green)
        if(detail)beam([deck-.48,-1.57,along],[deck+.17,-2.17,along],.11,plate)
      }
      for(const side of sides)box(deck+.258,-1.093,side*(fascia/2+.028),.228,2.45,.06,steel)
    }
    registerBridgeMesh(path,flush())
  }
  function arch(){
    const span=site(759)+2.9
    const point=(index,depth,raise=0)=>{
      const theta=Math.PI*(index-12)/35
      return [Math.sin(theta)*(span+raise),Math.cos(theta)*(span+raise)-3.5,depth]
    }
    const profile=[[-3.03,-1.42],[-3.16,-1.13],[-3.21,-.94],[-3.22,.72],[-3.18,.89],[-3.05,1.19],[-2.79,1.47],[-2.56,1.54]]
    for(let ridge=-3;ridge<=3;ridge++){
      const depth=ridge*.72
      profile.push([depth-.124,1.56],[depth-.083,1.43],[depth+.083,1.43],[depth+.124,1.56])
    }
    profile.push([2.56,1.54],[2.79,1.47],[3.05,1.19],[3.18,.89],[3.22,.72],[3.21,-.94],[3.16,-1.13],[3.03,-1.42],[2.72,-1.56],[-2.72,-1.56],[-3.03,-1.42])
    const vertices=[],faces=[],colors=[],color=new T.Color(),count=detail?112:48
    for(let segment=0;segment<=count;segment++){
      for(const [column,[depth,rise]] of profile.entries()){
        const index=vertices.length/3,prior=index-profile.length
        const [across,up,forward]=point(segment*24/count,depth,rise)
        vertices.push(across,up,-forward)
        color.set(Math.abs(depth)<2.5&&rise<1.51?0x191d20:0x33363b)
        color.multiplyScalar(.91+.09*Math.cos(segment*1.62+column*.4))
        colors.push(color.r,color.g,color.b)
        if(segment&&column)faces.push(prior-1,prior,index,index,index-1,prior-1)
      }
    }
    const shell=new T.BufferGeometry()
    shell.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    shell.setAttribute('color',packedColors(colors))
    shell.setIndex(faces);shell.computeVertexNormals()
    packNormals(shell)
    const skin=new T.Mesh(shell,new T.MeshStandardMaterial({vertexColors:true,roughness:.83,side:T.DoubleSide}))
    skin.applyMatrix4(frame);skin.receiveShadow=true;skin.castShadow=detail;scene.add(skin)
    for(let index=0;index<48;index++){
      const first=index/2,last=first+.5
      for(const side of sides){
        const face=side*3.22
        beam(point(first,face,-.99),point(last,face,-.99),.132,0xf0c32a)
        beam(point(first,face,.89),point(last,face,.89),.089,white)
        if(detail&&index%2===0)beam(point(first,side*2.51,-1.62),point(last+.5,side*2.51,-1.62),.075,steel)
      }
      if(index%3===0){
        beam(point(first,-2.68,-1.61),point(first,2.68,-1.61),.12,slate)
        beam(point(first,-1.94,-1.698),point(first,1.94,-1.698),.073,0xe4e6d0)
      }
    }
    for(const side of sides){
      box(side*span*0.9,1.06,0,3.48,7,6.21,slate)
      box(side*span*0.9,0.21,0,3.74,3,6.4,stone)
      box(side*span*.9,1.77,0,3.71,.18,6.39,white)
      for(const end of sides){
        box(side*span*.9,3.12,end*3.14,3.22,2.63,.16,0x244178)
        for(let seam=-1;seam<=1;seam++)box(side*span*.9+seam,3.14,end*3.24,.042,2.56,.069,steel)
      }
      const crown=side<0?21.04:14.79,run=side<0?19.88:22.95
      const pier=span*.9,link=crown-pier,mid=side*(pier+link/2)
      box(mid,4.61,0,link+.04,.52,6.63,steel)
      box(mid,4.89,0,link+.04,.064,6.52,0x929b9d)
      for(const end of sides){
        box(mid,5.38,end*3.25,link,.94,.13,0x213b65)
        box(mid,5.96,end*3.25,link,.077,.074,white)
        box(mid,4.21,end*2.88,link,.47,.27,slate)
        const intervals=Math.ceil(link/1.37)
        for(let index=0;index<=intervals;index++)box(side*(pier+link*index/intervals),5.4,end*3.28,.083,1.23,.094,steel)
        if(link>4){
          box(side*(crown-.29),.88,end*2.87,.47,6.33,.47,steel)
          beam([side*(crown-.29),.7,end*2.87],[side*(pier+1.74),4.16,end*2.87],.24,slate)
        }
      }
      const platform=(run-32*.334)/4
      for(let flight=0;flight<4;flight++){
        const start=side*(crown+flight*(platform+8*.334)),finish=start+side*8*.334
        const top=4.922-flight*1.264,base=top-1.264
        for(let tread=0;tread<8;tread++){
          const across=start+side*(tread+.5)*.334,up=top-(tread+1)*.158
          box(across,up-.084,0,.34,.168,4.19,tread%2?0x8b9599:0x79858d)
          if(detail)box(across+side*.138,up+.007,0,.042,.018,4.15,0xc1ba9c)
        }
        const middle=finish+side*platform/2
        box(middle,base-.118,0,platform,.236,4.23,steel)
        for(const end of sides){
          const rail=end*2.084
          for(const height of [-.29,.59,1.15]){
            const thick=height<0?.29:.075,tint=height<0?slate:white
            beam([start,top+height,rail],[finish,base+height,rail],thick,tint)
            box(middle,base+height,rail,platform+.033,thick,thick,tint)
          }
          for(const shift of [0,.5,1])box(start+(finish-start)*shift,top-1.264*shift+.49,rail,.081,1.39,.082,steel)
          if(flight===3)box(finish+side*platform,base+.49,rail,.081,1.39,.082,steel)
          else box(middle,(base-2.18)/2,rail,.19,base+1.74,.219,slate)
        }
      }
    }
    const title='LE MANS'
    for(let index=0;index<title.length;index++){
      const distance=12+(index-3)*1.076
      const [edge,level]=point(distance,0,-.03)
      const roll=-Math.PI*(distance-12)/35
      box(edge,level,-3.263,1.59,1.72,.13,0xf3ca21,roll)
      if(title[index]===' ')continue
      sign(edge,level,-3.341,1.51,1.68,title[index],'#f3ca21','#171e23')
      boards.at(-1).matrix.multiply(new T.Matrix4().makeRotationZ(roll))
    }
    for(const [edge,forward] of [[-23.2,14.02],[-22.88,20.44]]){
      box(edge,-1.09,forward,6.11,2.27,3.72,stone)
      box(edge,3.06,forward,6.44,.17,4.08,white)
      for(const end of sides){
        const border=forward+end*1.78
        box(edge,2.87,border,6.12,.21,.086,steel)
        box(edge,3.09,forward+end*2.031,6.51,.171,.069,0x1a4586)
        for(const side of sides){
          const support=edge+side*2.93
          box(support,1.51,border,.111,2.96,.108,steel)
          box(support,.54,border,.14,.91,.14,0xff7224)
          beam([support,2.21,border],[support-side*.67,2.86,border],.087,steel)
        }
        box(edge+end*3.159,3.06,forward,.171,.19,4.08,0x1a4586)
      }
      box(edge-2.38,.68,forward,1.02,1.26,3.11,slate)
      for(const end of sides){
        box(edge-1.85,.69,forward+end*.74,.049,1.21,1.42,0x9eaaae)
        box(edge-1.81,.71,forward+end*.17,.046,.27,.071,slate)
      }
      sign(edge+3.26,2.81,forward,2.92,.55,'POSTE   05','#1a4586','#ffffff',Math.PI/2)
    }
  }
  function roadside(station,side,name){
    const interval=Math.round(6/step)
    const spot=[0,-6,6,-12,12,-18,18].map(delta=>station+delta).find(distance=>{
      const serial=Math.round(distance/step)/interval
      const clear=(period,offset)=>Math.abs(serial-offset-period*Math.round((serial-offset)/period))>1.1
      return clear(15,3)&&clear(47,17)
    })??station
    const boundary=site(spot,0,0,true)
    if(track.id==='IT')return monzaPanel(sample(spot),sample(spot-60),side,name)
    const edge=side*(boundary+1.66)
    for(const wing of sides){
      const support=edge+wing*1.12
      box(support,2.66,.134,.108,6.4,.112,steel)
      if(detail){
        box(support,5.868,.134,.134,.044,.139,slate)
        box(support,.053,.134,.38,1.13,.39,stone)
        box(support,.645,.134,.266,.052,.29,slate)
        for(const up of [4.606,5.254])box(support,up,.17,.159,.114,.118,slate)
      }
    }
    if(detail)for(const up of [4.606,5.254])box(edge,up,.11,3.26,.071,.061,steel)
    box(edge,4.93,0,3.51,1.07,0.18,white)
    sign(edge,4.93,-0.106,3.38,0.98,name,'#192d2a')
  }
  function monzaPanel(point,approach,side,name,lesmo=false){
    const center=side*(point.width+(lesmo?5.09:5))
    const east=point.x+point.rx*center,south=point.z+point.rz*center
    frame.makeRotationY(Math.atan2(approach.x-east,approach.z-south))
    frame.setPosition(east,point.y,south)
    const support=side*3.669,level=lesmo?7.65:7.216
    monzaBases.push({orientation:frame.clone(),support,level,first:batch.count})
    monzaPost(support,level,.172,-.527)
    const lower=level-.492,upper=level+.513,tip=-side*2.562
    for(const up of [lower,upper])box(side*.574,up,0,6.388,.167,.198,steel)
    box(tip,(lower+upper)/2,0,.112,upper-lower,.128,slate)
    beam([support,4.43,0],[side*.856,level-.492,0],.158,steel)
    const width=lesmo?5.427:4.924,height=lesmo?1.388:1.367
    box(0,level,-.187,width,height,.198,white)
    sign(0,level,-.301,width-.149,height-.156,name,'#193b31')
    for(const [stripe,tint] of italian.entries())box((stripe-1)*width/3,level-height*.5-.068,-.191,width/3,.136,.167,tint)
    if(detail){
      for(const wing of sides){
        for(const up of [lower,upper])box(wing*2.269,up,-.107,.135,.189,.118,slate)
      }
      for(let section=0;section<7;section++){
        const start=T.MathUtils.lerp(support,tip,section/7),end=T.MathUtils.lerp(support,tip,(section+1)/7)
        beam([start,section%2?upper:lower,0],[end,section%2?lower:upper,0],.081,steel)
      }
    }
  }
  function spaFacilities(){
    const valley=track.landmarks[1].distance
    const spread=site(valley+24)
    box(0,-1.18,0,spread*2+3.2,0.14,2.42,0x536562)
    box(0,-1.04,0,spread*2+3.5,0.12,0.34,0x836c53)
    for(const side of sides){
      box(side*(spread+0.86),-0.16,0,0.72,1.84,3.12,0x858884)
      box(side*(spread+1.24),0.81,0,0.12,0.18,3.34,0xe4e7e2)
      for(const forward of [-1.04,0,1.04])box(side*(spread+1.19),0.21,forward,0.08,0.42,0.08,0xc3322e)
      for(const end of sides){
        const start=side*(spread+1.03),finish=side*(spread+3.74)
        const joint=end*1.41,tip=end*3.27
        beam([start,-.76,joint],[finish,-1.23,tip],1.71,0x828275,.39)
        beam([start,.096,joint],[finish,-.374,tip],.178,stone,.47)
        box(finish,-.94,tip,.53,1.48,.51,stone)
        if(detail)for(const lift of [.23,.51])beam([start,lift,joint],[finish,lift-.47,tip],.054,steel)
        for(const ratio of [0,.5,1])box(T.MathUtils.lerp(start,finish,ratio),.292-.47*ratio,T.MathUtils.lerp(joint,tip,ratio),.071,.61,.071,steel)
      }
    }
    const silhouette=batch.count
    if(detail)for(const side of sides){
      const exterior=side*(spread+1.22)
      for(const end of sides){
        const start=side*(spread+1.03),finish=side*(spread+3.74),forward=end*1.41
        for(const ratio of [0,.5,1]){
          const across=T.MathUtils.lerp(start,finish,ratio),along=T.MathUtils.lerp(forward,end*3.27,ratio)
          const up=.186-.47*ratio
          box(across,up,along,.168,.036,.164,slate)
          for(const corner of sides)box(across+corner*.054,up+.026,along+corner*.051,.026,.022,.031,steel)
          for(const lift of [.23,.51])box(across,lift-.47*ratio,along,.098,.087,.094,0x849294)
        }
        box(finish,-.164,end*3.27,.582,.096,.571,0x8a7961)
        for(const up of [-.34,-.73,-1.12])box(finish+side*.268,up,end*3.27,.011,.014,.499,0x574c3e)
      }
      for(const forward of [-1.04,0,1.04]){
        box(exterior,.209,forward,.045,.473,.132,slate)
        box(exterior+side*.026,.171,forward,.026,.359,.109,0x191e1c)
        for(let slat=0;slat<5;slat++)box(exterior+side*.047,.024+slat*.074,forward,.039,.022,.116,0x848175)
        box(exterior+side*.037,-.035,forward,.125,.042,.164,0x92512c)
      }
      for(let panel=-2;panel<=2;panel++){
        box(exterior,.708,panel*.632,.115,.042,.617,panel%2?0x786a56:0x948873)
        box(exterior+side*.067,.809,panel*.632,.024,.074,.072,steel)
      }
    }
    const culvert=flush()
    culvert.name='eau-rouge-crossing'
    if(detail){
      const origin=sample(valley+24),update=scene.userData.update,total=culvert.count
      scene.userData.update=sim=>{
        update?.(sim)
        const distance=(origin.x-sim.x)**2+(origin.z-sim.z)**2
        if(distance<108**2)culvert.count=total
        else if(distance>126**2)culvert.count=silhouette
      }
    }
  }
  function imola(){
    const edge=site(-38)+33.7
    box(edge,7.5,0,7.4,21,10.32,0xbd4034)
    box(edge,15.8,0,8.8,6.22,10.91,0x363e44)
    for(let level=0;level<4;level++){
      const size=8.95+level*.82,depth=11.04+level*.61,up=12.31+level*3.04
      box(edge,up,0,size,.43,depth,white)
      box(edge,up+1.53,0,size-.82,2.71,depth-.84,0x385567)
      for(const side of sides){
        const front=edge+side*(size*.5-.37)
        for(let post=-3;post<=3;post++)box(front,up+1.49,post*(depth-1)/6,.12,2.87,.12,steel)
        for(let post=-2;post<=2;post++)box(edge+post*(size-1)/4,up+1.49,side*(depth*.5-.37),.11,2.86,.12,steel)
        box(front,up+.37,0,.18,.4,depth-.72,0xbd3426)
      }
    }
    box(edge,24.7,0,12.21,.61,14.16,white)
    box(edge,25.14,0,11.79,.32,13.87,red)
    box(edge,22.76,-6.13,9.96,1.88,.18,red)
    sign(edge,22.76,-6.25,9.81,1.81,'IMOLA','#b21d22')
    flag(edge-3.4,25.22,0)
    for(const side of sides){
      box(edge+side*2.16,28.41,2,.16,6.45,.16,steel)
      for(let arm=0;arm<3;arm++)box(edge+side*2.16,30.15+arm*.44,2,1.69,.09,.08,white)
    }
    const bridge=track.landmarks[1].entry-193
    footbridge(bridge,'IMOLA    /    EMILIA-ROMAGNA')
  }
  function sainteDevote(){
    const first=track.landmarks[0]
    const square=track.landmarks[3]
    for(const [station,side,label] of [[first.entry-43,-1,'BOULEVARD ALBERT Ier'],[first.exit+73,1,'AVENUE D’OSTENDE'],[square.entry+3,1,'PLACE DU CASINO'],[square.exit+34,-1,'AVENUE DES BEAUX-ARTS']]){
      const wall=site(station,0,0,false,true)
      const across=side*(wall+.53),top=5.62
      box(across,2.92,0,.109,6.37,.109,slate)
      box(across,.68,0,.32,1.48,.32,stone)
      box(across,top,0,2.74,.676,.128,white,0,-side*.71)
      sign(across-side*.051,top,-.062,2.66,.607,label,'#193951','#fff9e9',-side*.71)
      for(const level of [top-.21,top+.21])box(across,level,.12,.22,.097,.24,stone)
    }
    site(first.distance,-29,1.19)
    const plaster=0xe6d5b6,trim=0xf8edd2,tiles=0xae6144,door=0x50392c,window=0x364857
    box(0,.18,0,20,3.12,24,stone)
    for(let step=0;step<6;step++)box(0,.44+.21*step,-13.86+step*.38,8.9-.21*step,.24,.41,trim)
    box(0,5.29,0,12.3,7.74,21.13,plaster)
    box(0,9.07,-10.68,12.64,.42,.64,trim)
    for(let course=0;course<14;course++)box(0,9.31+.237*course,-10.21,12.2-.838*course,.25,1.19,plaster)
    for(const side of sides){
      box(side*3.23,10.78,0,7.62,.33,22.58,tiles,-side*.493)
      box(side*3.23,10.71,-11.22,7.57,.46,.42,trim,-side*.493)
      box(side*5.74,5.37,-10.61,.61,7.49,.55,trim)
      box(side*1.54,3.54,-10.63,.32,3.92,.44,trim)
      box(side*.64,3.42,-10.64,1.23,3.54,.18,door)
      for(const height of [2.49,3.43,4.36])box(side*.64,height,-10.76,.94,.69,.08,0x694a36)
      const wall=side*6.24
      for(let bay=0;bay<5;bay++){
        const along=bay*4.01-8.12
        box(wall,5.63,along,.22,4.19,1.37,window)
        box(wall+side*.12,5.63,along,.07,4.19,.092,trim)
        box(wall+side*.12,5.63,along,.07,.086,1.37,trim)
        box(wall,5.16,along-1.67,.56,7.26,.52,stone)
      }
    }
    box(0,7.96,-10.64,1.49,1.49,.17,window)
    for(let rib=0;rib<12;rib++){
      const phase=(rib+.5)*Math.PI/12
      box(1.49*Math.cos(phase),5.43+1.49*Math.sin(phase),-10.67,.48,.32,.47,trim,phase+Math.PI/2)
      box(0,7.96,-10.79,1.54,.064,.08,trim,phase)
    }
    for(let rib=0;rib<24;rib++){
      const phase=rib*Math.PI/12
      box(.76*Math.cos(phase),7.96+.76*Math.sin(phase),-10.83,.23,.17,.31,trim,phase+Math.PI/2)
    }
    box(0,13.37,-10.56,.139,1.91,.14,slate)
    box(0,13.74,-10.56,.98,.132,.14,slate)
    const bell=-7.76
    box(bell,8.49,0,4.61,15.66,4.72,plaster)
    for(const level of [4.6,8.96,11.21,15.79,16.53])box(bell,level,0,5.07,.37,5.15,trim)
    for(const side of sides){
      for(const shift of [-.77,.77]){
        box(bell+shift,13.43,side*2.39,1.07,3.26,.13,slate)
        box(bell+side*2.34,13.43,shift,.13,3.26,1.07,slate)
      }
      box(bell+side*2.12,13.53,-2.37,.26,4.12,.21,trim)
    }
    const spire=new T.Mesh(new T.ConeGeometry(3.66,4.36,4),new T.MeshLambertMaterial({color:tiles}))
    spire.rotation.y=Math.PI/4;spire.position.set(bell,18.85,0)
    spire.applyMatrix4(frame);spire.castShadow=detail;spire.receiveShadow=true;scene.add(spire)
    box(bell,21.54,0,.121,1.77,.12,slate)
    box(bell,21.87,0,.87,.121,.12,slate)
  }
  function hotelIsland(){
    site(track.landmarks[5].distance,-16)
    const count=detail?42:24
    const garden=[0x63753f,0x425d33,0x477342,0x516343,0x436532]
    const flowers=[0xfdf4e1,0xc63637,0xaa2d41,0xee786b,0xffb753]
    const vertices=[],tones=[],faces=[],paint=new T.Color()
    function tip(base,tint,light){
      vertices.push(base[0],base[1],-base[2])
      paint.set(tint).multiplyScalar(light*65535)
      tones.push(Math.round(paint.r),Math.round(paint.g),Math.round(paint.b))
    }
    for(let index=0;index<count;index++){
      const theta=index*2*Math.PI/count
      const east=Math.sin(theta),south=Math.cos(theta),width=9.1*Math.tan(Math.PI/count)
      const ledge=1.62+east*1.15
      const ring=(offset,at,height,depth,tint)=>box(east*offset,at,-south*offset,width,height,depth,tint,0,theta)
      ring(4.02,(ledge-5)*.5,ledge+5,.52,index%3?stone:0xa29784)
      ring(4.07,ledge+.11,.22,.59,0xded8ca)
      ring(2.14,ledge-1.89,3.76,3.89,0x566042)
      ring(3.56,ledge+.26,.52+.17*Math.sin(index*11),.72,garden[index%5])
      ring(2.37,ledge+.24,.71+.27*Math.cos(index*3),.94,garden[(index*3)%5])
      for(let row=0;row<(detail?5:2);row++){
        const radius=3.24+.51*Math.sin(row*1.4+index*5)
        const phase=theta+(row-2)*.031
        box(radius*Math.sin(phase),ledge+.72+.15*Math.sin(row*7.4+index),-radius*Math.cos(phase),.19,.17,.17,flowers[(row+index*3)%5],phase,theta)
      }
    }
    for(let index=0;index<3;index++){
      const theta=index*2*Math.PI/3,east=1.17*Math.sin(theta),south=1.17*Math.cos(theta)
      const height=7.45+index*.96
      const trunk=section=>[east*(1+.062*section),1.21+(height-1.21)*section/8,south*(1+.052*section)]
      const rings=detail?48:16,divisions=detail?12:7
      for(let level=0;level<=rings;level++){
        const ratio=level/rings,base=trunk(8*ratio)
        const radius=.21-.077*ratio+.068*Math.pow(ratio,6)+.015*Math.cos(level*Math.PI)
        const start=vertices.length/3
        for(let radial=0;radial<divisions;radial++){
          const bearing=radial*Math.PI*2/divisions+.08*level
          tip([base[0]+radius*Math.sin(bearing),base[1]+.025*Math.sin(3*bearing+level),base[2]+radius*Math.cos(bearing)],level%2?0x77644e:0x94836a,.85+.18*Math.sin(radial+level))
          if(level===0)continue
          const left=start+radial,right=start+(radial+1)%divisions
          faces.push(left-divisions,left,right,right,right-divisions,left-divisions)
        }
      }
      const crown=trunk(8)
      for(let branch=0;branch<(detail?23:12);branch++){
        const angle=theta+branch*2.39996,reach=2.46+.47*Math.sin(branch*5)
        const rise=2.61+1.72*Math.sin(branch*1.25)
        const leaf=(ratio,across=0,drop=0)=>[crown[0]+Math.sin(angle)*ratio*reach+Math.cos(angle)*across,height+ratio*(rise-3.46*ratio)-drop,crown[2]+Math.cos(angle)*ratio*reach-Math.sin(angle)*across]
        const tint=garden[(branch+index*2)%5]
        for(let part=0;part<6;part++)beam(leaf(part/6),leaf((part+1)/6),.059-.006*part,0x72824b)
        const pairs=detail?23:10
        for(let part=0;part<pairs;part++)for(const side of sides){
          const ratio=.096+(part+(side+1)*.17)*.86/pairs
          const spread=.16+.31*Math.sin(Math.PI*ratio)+.037*Math.cos(part*3.3+branch)
          const start=vertices.length/3,shade=.67+ratio*.52+.12*Math.sin(part+angle)
          tip(leaf(ratio),tint,shade*.69)
          tip(leaf(ratio+.91/pairs),tint,shade*.85)
          tip(leaf(ratio+.061,side*spread*.59,.007),tint,shade*1.37)
          tip(leaf(ratio+.14,side*spread,spread*.54),tint,shade)
          faces.push(start,start+1,start+2,start+2,start+1,start+3)
        }
      }
    }
    const palms=new T.BufferGeometry()
    palms.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    palms.setAttribute('color',new T.Uint16BufferAttribute(tones,3,true))
    palms.setIndex(faces);palms.computeVertexNormals()
    packNormals(palms)
    const mesh=new T.Mesh(palms,new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true}))
    mesh.applyMatrix4(frame);mesh.castShadow=detail;mesh.receiveShadow=true
    scene.add(mesh)
  }
  function galleryLighting(mesh,panels,lamps){
    mesh.name='monaco-tunnel-shell'
    if(!detail)return
    // Keep the panel type exact and pack local distances in 1/512 metre units.
    const centers=new Int16Array(mesh.count*3)
    for(const [index,kind,edge,up] of panels){
      centers[index*3]=kind
      centers[index*3+1]=Math.round(edge*512)
      centers[index*3+2]=Math.round(up*512)
    }
    mesh.geometry=geometry.clone()
    mesh.geometry.setAttribute('galleryCenter',new T.InstancedBufferAttribute(centers,3))
    const finish=mesh.material=material.clone()
    finish.customProgramCacheKey=()=>'monaco-gallery-light-v3'
    finish.onBeforeCompile=shader=>{
      shader.uniforms.galleryLamp={value:new T.Vector3(lamps.edge,lamps.up,lamps.length*.5)}
      shader.vertexShader='attribute vec3 galleryCenter; varying vec4 galleryPanel;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        vec3 extent=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
        float kind=galleryCenter.x;
        if(kind==2.0?normal.y>-.9:normal.x*galleryCenter.y>=0.0)kind=0.0;
        vec2 center=galleryCenter.yz/512.0;
        galleryPanel=vec4(position.z*extent.z,center.y+position.y*extent.y,kind,center.x+position.x*extent.x);`)
      shader.fragmentShader=`varying vec4 galleryPanel;
        uniform vec3 galleryLamp;
        float galleryStrip(float along,float distanceSq,float incidence){
          vec2 end=vec2(along-galleryLamp.z,along+galleryLamp.z);
          vec2 extent=end*inversesqrt(end*end+distanceSq);
          return incidence*(extent.y-extent.x)/distanceSq;
        }
        `+shader.fragmentShader.replace('#include <opaque_fragment>',`
        if(galleryPanel.z>.5){
          float along=abs(galleryPanel.x);
          float offset=galleryPanel.y;
          float seam=abs(along-2.9);
          float lateral=abs(galleryPanel.w)-galleryLamp.x;
          float rise=abs(galleryLamp.y-offset);
          float distanceSq=max(.01,rise*rise+lateral*lateral);
          float incidence=abs(galleryPanel.z-2.0)<.5?rise:abs(lateral);
          float light=galleryStrip(along,distanceSq,incidence);
          float shade;
          if(galleryPanel.z>3.5){
            shade=.54+.48*smoothstep(.94,1.47,offset);
            shade*=.84+.16*smoothstep(.0,.2,seam);
            if(galleryPanel.w<0.0)shade+=.13*smoothstep(.48,1.4,along);
          }else if(galleryPanel.z>2.5){
            shade=(.58+.42*smoothstep(1.48,2.96,offset))*(1.0-.4*smoothstep(4.44,5.55,offset));
            shade*=.78+.22*smoothstep(.04,.31,abs(offset-2.15));
            shade+=.16*smoothstep(.28,.575,along);
          }else if(galleryPanel.z>1.5){
            shade=.68+.32*smoothstep(.13,.85,along);
            shade*=.76+.24*smoothstep(.0,.24,seam);
          }else{
            float joint=abs(fract((offset-2.46)/.69+.5)-.5)*.69;
            shade=(.59+.41*smoothstep(1.48,2.84,offset))*(1.0-.35*smoothstep(4.77,5.59,offset));
            shade*=.73+.27*smoothstep(.02,.15,min(joint,seam));
            shade*=.68+.32*smoothstep(.1,.35,abs(offset-2.15));
          }
          outgoingLight=outgoingLight*shade+diffuseColor.rgb*vec3(1.0,.895,.71)*light*shade*.69;
        }
        #include <opaque_fragment>`)
    }
  }
  function tunnel(){
    hotelIsland()
    const sections=40,tilt=new T.Matrix4(),panels=[],lamps={edge:4.71,up:7.07,length:4.7}
    const luminaires=new T.InstancedMesh(geometry,new T.MeshBasicMaterial({color:0xfff4d7,toneMapped:false}),sections*2)
    let strip=0
    for(let index=0;index<sections;index++){
      const station=1578+index*6,wall=site(station,0,0,index>0,true)-0.92
      const entry=altitude(station-3),exit=altitude(station+3)
      const slope=(exit-entry)/6,pitch=Math.atan(slope),lengthScale=Math.hypot(1,slope)
      frame.elements[13]=(entry+exit)*.5
      tilt.makeRotationX(pitch)
      function span(edge,up,width,height,depth,tint,kind=0){
        if(detail&&kind)panels.push([batch.count,kind,edge,up])
        box(edge,up,0,width,height,depth*lengthScale,tint,0,0,pitch)
      }
      span(0,8.41,wall*2+2.32,1.34,6.45,0x666567,2)
      span(0,9.17,wall*2+2.47,0.21,6.44,stone)
      span(wall,3.31,1.11,9.25,6.48,0x777878,1)
      if(detail)panels.push([batch.count,3,-wall,3.57])
      box(-wall,3.57,0,1.18,9.09,1.15,0xc5c2b9)
      for(const side of sides){
        span(side*wall,1.22,1.29,0.56,6.54,index%3?white:red,4)
        span(side*wall,6.7,1.31,2.23,6.49,0xafafad)
        // Keep the visible faces fixed while bedding the service trunking
        // into the solid wall and the piers along the open gallery.
        span(side*(wall-.655),2.15,.26,.23,6.49,0xd35b3f)
        span(side*lamps.edge,7.29,.46,.198,6.5,slate)
        transform.makeTranslation(side*lamps.edge,lamps.up,0).premultiply(frame)
        transform.multiply(tilt).scale(scale.set(0.37,0.25,lamps.length*lengthScale))
        luminaires.setMatrixAt(strip++,transform)
        if(detail){
          span(side*(wall-.71),6.03,.20,.56,6.5,0x4e5254)
          beam([side*(wall-2),7.67,0],[side*(wall-0.51),5.73,0],0.45,0xbdbdb3)
          const conduit=T.MathUtils.lerp(2,.51,(7.67-7.17)/(7.67-5.73))
          span(side*(wall-conduit),7.17,.17,.19,6.46,steel)
          for(const forward of [-1.74,1.74])box(side*4.71,7.52+forward*slope,forward,.08,.46,.09,stone)
          for(let strip=-2;strip<=2;strip++)box(side*4.71,6.933+strip*.9*slope,strip*.9,.36,.025,.04,steel,0,0,pitch)
          if(index%4===0)box(side*(wall-.71),4.21,0,.18,.81,.18,0xd89c55)
        }
      }
      // The low tier omits the thin hangers. The cross member must still
      // meet the slab and both lamp housings along the curved approach.
      box(0,7.56,0,wall*2,.39,.35,0x393d3e)
      if(detail){
        for(const height of [2.46,3.15,3.84,4.53,5.22])span(wall-0.568,height,0.044,0.045,6.42,0x585b5d)
        box(wall-0.59,3.55-2.9*slope,-2.9,0.081,4.11,0.082,0x555758)
        for(const height of [1.69,5.41])span(-wall+0.09,height,0.71,0.21,6.48,0x969593)
        span(-wall+.43,1.795,.11,.057,6.48,0xc2c6c4)
        span(-wall+.38,5.28,.12,.075,6.48,0x515b60)
        box(-wall+.648,2.15,0,.116,.46,.42,0x596267)
        for(const height of [1.979,2.321])for(const shift of [-.14,.14]){
          box(-wall+.72,height,shift,.048,.054,.054,0xc6c9bd)
        }
        for(const shift of [-1,1]){
          box(-wall+0.16,3.55+shift*.61*slope,shift*0.61,0.74,3.61,0.12,0xa3a4a3)
          box(-wall+.56,3.55+shift*.56*slope,shift*.56,.092,3.58,.059,0x777e7e)
          beam([-wall+0.22,5.51+shift*2.17*slope,shift*2.17],[-wall+0.22,4.33+shift*.6*slope,shift*0.6],0.33,0xb4b5af)
        }
        if(index%6===5){
          box(wall-0.658,2.74,0,0.17,2.54,1.45,slate)
          box(wall-0.769,2.71,0,0.083,2.46,1.32,0x356d65)
          box(wall-0.827,2.47,0,0.09,0.098,1.14,white)
          box(wall-0.826,3.39,0,0.055,0.54,0.61,0x253742)
        }
      }
      if(index===0){
        box(0,8.1,-3.4,2*wall+2.42,2.51,0.57,white)
        sign(0,8.13,-3.71,wall*2+2,2.11,'MONTE CARLO   •   PORTIER','#8f2028')
      }
      if(index%6===5)sign(wall-0.71,4.58,0,2.63,1.15,'SORTIE   ↗','#07724d','#ffffff',-Math.PI/2)
    }
    galleryLighting(flush(),panels,lamps)
    luminaires.name='monaco-tunnel-lamps'
    scene.add(luminaires)
    const first=Math.floor(1568/step),last=Math.ceil(1822/step),divisions=detail?3:2
    const rows=(last-first)*divisions+1,columns=13
    const paving=new Float32Array(rows*columns*3),tones=new Uint16Array(rows*columns*4)
    const faces=new Uint16Array((rows-1)*(columns-1)*6)
    let cursor=0
    for(let row=0;row<rows;row++){
      const sample=first+row/divisions,station=sample*step,index=Math.floor(sample),ratio=sample-index
      const from=get(index),to=get(index+1),mix=(start,end)=>T.MathUtils.lerp(start,end,ratio)
      const width=mix(from.width,to.width),wall=width+4.045
      const lanes=[-wall-.1,-wall+.46,-width-1.56,-width,-4.71,-2.91,0,2.91,4.71,width,width+1.56,wall-.46,wall+.1]
      const shade=T.MathUtils.smoothstep(station,1568,1587)*(1-T.MathUtils.smoothstep(station,1796,1822))
      const lampGap=Math.abs(((station-1575)%6+6)%6-3)
      const rhythm=1-T.MathUtils.smoothstep(lampGap,1.15,3)
      const window=T.MathUtils.smoothstep(lampGap,.36,1.68)
      for(const [column,edge] of lanes.entries()){
        const distance=Math.abs(edge),contact=T.MathUtils.smoothstep(distance,wall-1.15,wall)
        const light=.11*Math.exp(-((distance-4.71)**2)/2.7)*(.56+.44*rhythm)
        const daylight=T.MathUtils.smoothstep(-edge,-1.2,wall)*(.23+.77*window)*(settings.wet?.16:.26)
        const vertex=row*columns+column
        paving[vertex*3]=mix(from.x,to.x)+mix(from.rx,to.rx)*edge
        paving[vertex*3+1]=mix(from.y,to.y)-mix(from.bank,to.bank)*edge+.018
        paving[vertex*3+2]=mix(from.z,to.z)+mix(from.rz,to.rz)*edge
        tones[vertex*4]=Math.round((.018+light*.39+daylight*.025)*65535)
        tones[vertex*4+1]=Math.round((.022+light*.3+daylight*.052)*65535)
        tones[vertex*4+2]=Math.round((.033+light*.19+daylight*.08)*65535)
        tones[vertex*4+3]=Math.round(shade*(.48-light-daylight+.125*contact)*65535)
        if(row&&column){
          const back=vertex-columns
          faces[cursor++]=back-1;faces[cursor++]=back;faces[cursor++]=vertex-1
          faces[cursor++]=vertex-1;faces[cursor++]=back;faces[cursor++]=vertex
        }
      }
    }
    const shadeGeometry=new T.BufferGeometry()
    shadeGeometry.setAttribute('position',new T.BufferAttribute(paving,3))
    shadeGeometry.setAttribute('color',new T.BufferAttribute(tones,4,true))
    shadeGeometry.setIndex(new T.BufferAttribute(faces,1))
    const shadeMaterial=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,depthWrite:false,
      blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,
      blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor})
    const shading=new T.Mesh(shadeGeometry,shadeMaterial)
    shading.name='monaco-tunnel-shade'
    shading.renderOrder=-1
    scene.add(shading)
    roadside(1873,1,'NOUVELLE CHICANE')
    roadside(2690,-1,'PISCINE')
  }
  function wing(){
    const span=site(0),front=span+8.41,back=span+29.75
    const vertices=[],colors=[],shades=[0xa7b6c1,0xd5dde0,0xc4cfd4,0xbccad0].map(value=>new T.Color(value))
    function vertex([edge,up,forward],shade){
        position.set(edge,up,-forward).applyMatrix4(frame)
        vertices.push(position.x,position.y,position.z)
        colors.push(shade.r,shade.g,shade.b)
    }
    function face(first,second,third,shade){
      vertex(first,shade);vertex(second,shade);vertex(third,shade)
    }
    function panel(a,b,c,d,low,high=low){
      vertex(a,low);vertex(b,low);vertex(c,high)
      vertex(c,high);vertex(b,low);vertex(d,high)
    }
    // The local building remains visible while the HD trim is streaming.
    // Set the glass behind that model's reveals and leave its central sign clear.
    const sill=new T.Color(0x253b4b),lintel=new T.Color(0x1e3546),trim=new T.Color(0x8c9da7)
    const reflections=[0x7896a9,0x607f94,0x57768d,0x6d889b].map(tone=>new T.Color(tone))
    function glazing(forward,lift,bay){
      for(let k=0;k<6;k++){
        const station=forward-5+k*2
        if(Math.abs(station)<18)continue
        const shade=reflections[(k+bay*3)%reflections.length]
        const corner=(end,y)=>[front-.018,lift+y,station+end*.998]
        const band=(bottom,top,low,high)=>panel(corner(1,bottom),corner(-1,bottom),corner(1,top),corner(-1,top),low,high)
        band(11.975,13.72,sill,shade)
        band(13.72,13.79,lintel,trim)
        band(13.79,14.91,shade,lintel)
      }
    }
    const base=sample(0)
    const rise=station=>altitude(station)-base.y
    const interpolate=(start,end,ratio)=>start.map((value,index)=>T.MathUtils.lerp(value,end[index],ratio))
    function section(index){
      const forward=index*12-180,phase=index/30
      const lift=rise(forward),fold=Math.max(0,1-phase*2.3)
      const crest=16.75+fold*9.63+Math.sin(phase*3*Math.PI)*1.44
      const lip=16.27+Math.cos(phase*5.62)*.68+fold*2.84
      return [[front-2.62-fold*3.72,lip+lift,forward],[front+4.72+phase*6.8,crest+lift,forward],[back+1.18,15.48+lift,forward]]
    }
    const lower=([east,height,along])=>[east,height-.62,along]
    function roofFrame(profile){
      const forward=profile[0][2],lift=rise(forward)
      for(let panel=0;panel<2;panel++)beam(profile[panel],profile[panel+1],.21,white)
      beam(profile[0],lower(profile[0]),.24,white)
      beam([front,11.84+lift,forward],profile[0],.25,white)
      beam([front,15.12+lift,forward],profile[1],.22,steel)
      beam([back,15.12+lift,forward],profile[1],.18,steel)
      if(Math.abs(forward)!==180)return
      for(let panel=0;panel<2;panel++){
        const start=profile[panel],end=profile[panel+1]
        face(start,lower(start),end,shades[3])
        face(lower(start),lower(end),end,shades[3])
        beam(lower(start),lower(end),.15,white)
      }
      for(const point of [profile[1],profile[2]])beam(point,lower(point),.16,white)
      box(front-.13,13.44+lift,forward,.16,3.04,.118,steel)
      // The end windows follow the folded soffit. At Abbey the shallower
      // pitch runs through the sill, so clip the last pane to a triangle.
      const end=Math.sign(forward),base=15.17+lift,plane=forward-end*.0565
      for(let span=0;span<2;span++){
        const a=profile[span],b=profile[span+1]
        const from=Math.max(a[0],front),to=Math.min(b[0],back)
        const cells=Math.ceil((to-from)/1.44),width=(to-from)/cells
        const fall=(b[1]-a[1])/(b[0]-a[0])
        const soffit=x=>a[1]+(x-a[0])*fall-.67
        for(let cell=0;cell<cells;cell++){
          let x0=from+cell*width,x1=x0+width,left=soffit(x0),right=soffit(x1)
          if(Math.max(left,right)<=base)continue
          if(left<base){x0+=(base-left)/fall;left=base}
          if(right<base){x1+=(base-right)/fall;right=base}
          const shade=reflections[cell%3===0?2:1]
          if(left>base){
            vertex([x0,base,plane],sill);vertex([x1,base,plane],sill);vertex([x0,left,plane],shade)
            box(x0,(base+left)/2,forward,.079,left-base,.141,steel)
          }
          if(right>base){
            vertex([x0,left,plane],shade);vertex([x1,base,plane],sill);vertex([x1,right,plane],shade)
          }
          if(detail)for(let up=base+1.22;up<Math.min(left,right);up+=1.22){
            box((x0+x1)/2,up,forward,x1-x0,.061,.119,steel)
          }
        }
        beam([from,soffit(from),forward],[to,soffit(to),forward],.135,white)
      }
      for(const [i,paint] of [0x203559,white,0xb52b35].entries()){
        box((front+back)/2,lift+11.69-i*.126,forward+end*.132,back-front,.127,.139,paint)
      }
    }
    let first=section(0)
    roofFrame(first)
    for(let bay=0;bay<30;bay++){
      const forward=bay*12-174
      const lift=rise(forward),last=section(bay+1)
      roofFrame(last)
      for(let panel=0;panel<2;panel++){
        face(first[panel],last[panel],first[panel+1],shades[panel*2])
        face(last[panel],last[panel+1],first[panel+1],shades[panel*2+1])
        if(detail)for(let seam=1;seam<6;seam++){
          const weight=seam/6
          const joint=interpolate(last[panel],first[panel+1],weight)
          beam(interpolate(first[panel],first[panel+1],weight),joint,.069,steel)
          beam(joint,interpolate(last[panel],last[panel+1],weight),.069,steel)
        }
      }
      for(let seam=0;seam<3;seam++)beam(first[seam],last[seam],seam===0?.41:.23,white)
      // Fold the leading edge back to the roof, following its varying camber.
      // This closes the long open strip behind the triangular fascia braces.
      const recess=([east,height,along])=>[east+.16,height,along]
      panel(recess(lower(first[0])),recess(lower(last[0])),recess(first[0]),recess(last[0]),sill,trim)
      beam(lower(first[0]),lower(last[0]),.23,0x182e4c,.52)
      for(let brace=0;brace<6;brace++){
        const inner=interpolate(first[0],last[0],brace/6),outer=interpolate(first[0],last[0],(brace+1)/6)
        beam(brace%2?inner:lower(inner),brace%2?lower(outer):outer,.096,white)
      }
      box((front+back)/2,13.42+lift,forward,back-front,3.31,12.03,0x304d5e)
      for(const level of [11.84,15.04])box((front+back)/2,lift+level,forward,back-front+.65,.28,12.04,white)
      for(let mullion=bay===0?-2:-3;mullion<3;mullion++)box(front-.13,13.44+lift,forward+mullion*2,.16,3.04,.118,steel)
      if(detail)glazing(forward,lift,bay)
        if(bay%3===1){
          const lip=interpolate(first[0],last[0],.5)
          const arm=lip[0]+.71
          beam([arm,lip[1]-.36,forward],[arm,lip[1]-1.22,forward],.088,steel)
          beam([arm,lip[1]-1.12,forward],[front,15.11+lift,forward],.069,steel)
          box(arm,lip[1]-1.29,forward,.59,.226,2.24,slate)
          for(const side of sides){
            box(arm-.227,lip[1]-1.395,forward+side*.544,.204,.143,1.008,0xe0edf0,.417)
            if(detail)box(arm,lip[1]-1.294,forward+side*1.131,.627,.259,.076,steel)
          }
        }
      first=last
    }
    const shell=new T.BufferGeometry()
    shell.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    shell.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    shell.computeVertexNormals()
    const roof=new T.Mesh(shell,new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.48,metalness:.32}))
    roof.name='silverstone-wing-shell'
    roof.userData.photoArchitecture=true
    roof.castShadow=roof.receiveShadow=true
    scene.add(roof)
    box(front-.25,13.4,0,.226,2.63,34.85,steel)
    sign(front-.38,13.4,0,34.6,2.45,'SILVERSTONE  WING','#1b2c42','#ffffff',-Math.PI/2)
    const frameMesh=flush()
    frameMesh.name='silverstone-wing-frame'
    frameMesh.userData.photoArchitecture=true
    footbridge(1430,'SILVERSTONE    /    WELLINGTON')
    roadside(2980,-1,'COPSE')
    roadside(3440,1,'MAGGOTTS')
    roadside(3865,1,'BECKETTS')
  }
  function hillside(){
    const lateral=site(895)+43,base=3.7
    frame.multiply(new T.Matrix4().makeTranslation(lateral,base,0)).multiply(new T.Matrix4().makeRotationY(1.18))
    box(0,-6.1,0,18.4,12.2,6.37,stone)
    box(0,-.31,0,18.91,.68,6.86,0xb6b6ae)
    const arch=new T.Mesh(new T.TorusGeometry(9.25,.47,detail?18:8,detail?112:48),new T.MeshStandardMaterial({color:0xbec4c6,metalness:.73,roughness:.32}))
    arch.position.set(0,7.48,0).applyMatrix4(frame);arch.quaternion.setFromRotationMatrix(frame)
    arch.castShadow=detail;arch.receiveShadow=true;scene.add(arch)
    const vertices=[],indices=[],colors=[],tone=new T.Color(),random=generator(7319)
    function shell(sections,radial=detail?20:12,gold=false){
      const first=vertices.length/3,axis=new T.Vector3(),normal=new T.Vector3(),cross=new T.Vector3()
      for(const [index,[east,up,depth,breadth,height]] of sections.entries()){
        const before=sections[Math.max(index-1,0)],after=sections[Math.min(index+1,sections.length-1)]
        axis.set(after[0]-before[0],after[1]-before[1],after[2]-before[2]).normalize()
        normal.set(0,0,1).cross(axis).normalize();cross.crossVectors(axis,normal)
        for(let panel=0;panel<radial;panel++){
          const phase=panel*Math.PI*2/radial,across=Math.cos(phase)*height,along=Math.sin(phase)*breadth
          vertices.push(east+normal.x*across+cross.x*along,up+normal.y*across+cross.y*along,depth+normal.z*across+cross.z*along)
          tone.setHex(gold?0xf2bd58:0x824630).multiplyScalar(.81+.34*random())
          colors.push(tone.r,tone.g,tone.b)
          if(!index)continue
          const from=first+index*radial+panel,to=first+index*radial+(panel+1)%radial
          indices.push(from-radial,from,to,to,to-radial,from-radial)
        }
      }
    }
    shell([[-6.32,8.85,0,.02,.02],[-5.98,8.86,0,.66,.61],[-5.57,9.24,0,.71,.66],[-5.18,9.82,0,.97,1.11],
      [-4.63,10.25,0,1.16,1.24],[-4.15,10.37,0,1.23,1.32],[-3.71,10.26,0,1.13,1.29],[-3.31,10.62,0,1.27,1.74],
      [-2.62,10.83,0,1.52,2.11],[-1.78,10.59,0,1.86,2.35],[-.93,10.18,0,1.71,2.25],[.27,9.76,0,1.66,2.06],
      [1.52,9.18,0,1.31,1.69],[2.47,8.84,0,1.39,1.62],[3.42,8.46,0,1.51,1.69],[4.16,8.23,0,1.14,1.26],[4.72,8.08,0,.03,.03]])
    for(const side of sides){
      shell([[-4.69,10.99,side*.65,.48,.53],[-4.66,11.38,side*1.58,.41,.43],[-4.87,11.73,side*2.37,.31,.34],
        [-5.37,12.42,side*3.1,.25,.25],[-5.97,13.46,side*3.41,.17,.17],[-6.38,14.6,side*3.36,.016,.016]],12,true)
      shell([[-3.88,10.96,side*.89,.37,.42],[-3.51,11.23,side*1.55,.33,.4],[-3.13,11.37,side*2.12,.021,.02]],9)
      const leg=side*1.04,shift=side*.68
      shell([[-1.73,10.1,leg,.82,1],[-1.7,8.69,leg,.68,.84],[-1.91,7.46,leg,.59,.61],[-3.22,6.25+shift,leg,.4,.49],
        [-3.42,5.79+shift,leg,.28,.34],[-2.76,4.47+shift,leg,.25,.23],[-2.77,3.94+shift,leg,.33,.34],[-3.34,3.76+shift,leg,.02,.02]])
      shell([[3.17,9.15,leg,.71,.91],[3.47,7.65,leg,.9,.98],[3.06,6.28,leg,.59,.61],[4.07+shift,4.38,leg,.42,.46],
        [4.23+shift,3.96,leg,.4,.38],[4.53+shift,.92,leg,.22,.27],[4.46+shift,.43,leg,.36,.38],[3.98+shift,.04,leg,.37,.31]])
      box(-4.96,10.54,-side*.995,.36,.133,.16,slate,.31)
    }
    shell([[4.04,8.42,0,.22,.26],[5.17,8.56,0,.13,.16],[5.94,9.4,.23,.122,.133],[6.43,10.83,.4,.115,.132],
      [6.94,11.41,.43,.24,.27],[7.58,11.51,.29,.17,.21],[8.11,11.17,.29,.012,.013]],10)
    const statue=new T.BufferGeometry()
    statue.setAttribute('position',new T.Float32BufferAttribute(vertices,3));statue.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    statue.setIndex(indices);statue.computeVertexNormals()
    const bull=new T.Mesh(statue,new T.MeshStandardMaterial({vertexColors:true,flatShading:true,side:T.DoubleSide,roughness:.61,metalness:.47}))
    bull.applyMatrix4(frame);bull.castShadow=detail;bull.receiveShadow=true;scene.add(bull)
    footbridge(1262,'SPIELBERG    /    STEIERMARK')
    roadside(2026,-1,'SCHLOSSGOLD')
    roadside(3480,-1,'RINDT')
  }
  function observation(){
    site(4470,49)
    const platform=230*.3048,top=251*.3048,rays=18,steps=419,glass=0x78949f,radius=4*.0254
    const origin=sample(4470)
    const clearance=path.points.every(road=>{
      const east=road.x-origin.x,south=road.z-origin.z
      const lateral=east*origin.rx+south*origin.rz-49,station=east*origin.rz-south*origin.rx
      return Math.abs(lateral)>32||station< -7||station>46
    })
    box(0,-3.03,0,24.35,6.28,21.12,stone)
    box(0,platform*.5,0,2.43,platform,2.44,glass)
    for(const side of sides)for(const face of sides){
      box(side*1.25,platform*.5,face*1.25,.13,platform,.13,steel)
      const leg=(level,orientation)=>[side*(3.98-level*.049),level*platform/16,orientation*3.18]
      beam(leg(0,face),leg(16,face),.39,white)
      for(let level=0;level<16;level++){
        beam(leg(level,face),leg(level+1,-face),.183,white)
        if(face===1)beam(leg(level,face),leg(level,-face),.17,white)
      }
    }
    const stride=detail?1:4
    for(const direction of sides){
      const position=(step,radius,offset=0)=>{
        const phase=step*Math.PI/19
        return [direction*radius*Math.sin(phase),step*platform/steps+offset,-direction*radius*Math.cos(phase)]
      }
      for(let tread=0;tread<steps;tread+=stride){
        const next=Math.min(steps,tread+stride)
        if(detail)box(...position(tread,2.306),.459,.14,1.13,tread%3?0x899194:0x798587,0,tread*Math.PI/19)
        else beam(position(tread,2.31),position(next,2.31),.33,steel,1.07)
        if(tread%4===0){
          const end=Math.min(steps,tread+4)
          if(detail)beam(position(tread,2.81),position(tread,2.81,1.08),.071,white)
          beam(position(tread,2.81,1.08),position(end,2.81,1.08),.074,white)
        }
      }
    }
    const tubeSegments=detail?24:12,rings=detail?8:5
    const pointsPerTube=(tubeSegments+1)*(rings+1),indicesPerTube=tubeSegments*rings*6
    const vertices=new Float32Array(rays*pointsPerTube*3),normals=new Int16Array(vertices.length)
    const faces=new Uint16Array(rays*indicesPerTube)
    for(let index=0;index<rays;index++){
      const offset=index/(rays-1)-0.5
      const path=new T.CatmullRomCurve3([
        ...clearance?[
          new T.Vector3(offset*35.1,12.87,-32.6),new T.Vector3(offset*29.2,13.19,-22.81),
          new T.Vector3(offset*21.06,13.84,-12.93),new T.Vector3(offset*14,16.45,-7.13),
          new T.Vector3(offset*12,21.63,-5.44)
        ]:[new T.Vector3(offset*15,0,-6.5)],new T.Vector3(offset*10,34,-4.56),
        new T.Vector3(offset*8,63,-4.55),new T.Vector3(offset*9.4,72,-3.34),
        new T.Vector3(offset*12,top-.17,2.3),new T.Vector3(offset*16,top-.69,10.46)
      ])
      const tube=new T.TubeGeometry(path,tubeSegments,radius,rings,false)
      const first=index*pointsPerTube,start=index*indicesPerTube
      vertices.set(tube.attributes.position.array,first*3)
      // TubeGeometry shares the radial normal across both ends of each ring.
      const radial=tube.attributes.normal.array
      for(let component=0;component<radial.length;component++)normals[first*3+component]=Math.round(radial[component]*32767)
      for(let corner=0;corner<indicesPerTube;corner++)faces[start+corner]=first+tube.index.array[corner]
      tube.dispose()
    }
    const ribbons=new T.BufferGeometry()
    ribbons.setAttribute('position',new T.BufferAttribute(vertices,3))
    ribbons.setAttribute('normal',new T.BufferAttribute(normals,3,true))
    ribbons.setIndex(new T.BufferAttribute(faces,1))
    const canopy=new T.Mesh(ribbons,new T.MeshStandardMaterial({color:0xdf212b,roughness:.38,metalness:.23}))
    canopy.applyMatrix4(frame);canopy.castShadow=detail;canopy.receiveShadow=true;scene.add(canopy)
    if(clearance){
      box(0,-2.31,20.64,33.92,7.59,21.48,slate)
      box(0,1.45,20.64,34.07,.19,21.77,steel)
      box(0,6.68,10.42,24.3,10.59,.41,slate)
      box(0,7.04,10.7,17.9,8.38,.18,0x172028)
      box(0,12.47,22.17,27.72,.34,20.12,slate,0,0,-.029)
      for(const side of sides){
        for(const depth of [12.26,29.9]){
          const edge=side*13.21
          for(const offset of [-.48,.48])box(edge+offset,6.77,depth,.189,11.79,.181,white)
          for(let bay=0;bay<9;bay++){
            const offset=bay%2?.48:-.48
            beam([edge+offset,1.32+bay*1.24,depth],[edge-offset,2.56+bay*1.24,depth],.124,steel)
          }
          box(0,12.31,depth,27.93,.38,.22,steel)
        }
        box(side*13.21,12.06,21.08,.26,.34,17.98,white)
        for(let cabinet=0;cabinet<9;cabinet++)box(side*11.84,11.53-cabinet*.57,29.7+cabinet*.051,1.61,.519,.87,0x1d2429,0,0,-cabinet*.041)
        for(let row=0;row<10;row++)box(side*16.12,1.33-row*.177,31.54+row*.294,1.51,.22,.323,steel)
      }
      for(let light=-6;light<=6;light++){
        box(light*1.68,11.81,29.9,.36,.59,.37,slate)
        box(light*1.68,11.56,30.12,.31,.281,.24,white,0,0,.43)
      }
      sign(0,6.73,10.83,16.74,3.12,'AUSTIN    /    TEXAS','#192730','#f9f6e9',Math.PI)
    }
    box(0,platform-.43,-.38,14.64,.86,7.84,white)
    box(0,platform-.43,-9.4975,14.64,.86,.555,white)
    for(const side of sides)box(side*5.8975,platform-.43,-6.76,2.845,.86,4.92,white)
    const floor=new T.Mesh(new T.BoxGeometry(8.95,.106,4.92),new T.MeshStandardMaterial({color:0x91bbca,roughness:.17,metalness:.13,opacity:.46,transparent:true,depthWrite:false}))
    floor.position.set(0,platform-.053,6.76)
    floor.applyMatrix4(frame);floor.receiveShadow=true;scene.add(floor)
    for(let panel=-2;panel<=2;panel++)box(panel*1.79,platform-.148,-6.76,.111,.18,4.93,steel)
    for(let rib=-1;rib<=1;rib++)box(0,platform-.148,-6.76+rib*1.23,8.95,.18,.095,steel)
    for(const side of sides){
      for(let joint=1;joint<=14;joint++){
        const level=joint*platform/16
        const across=3.98-joint*.049,outer=4.85-.051*joint
        beam([side*across,level,3.18],[side*outer,level,4.57],.132,white)
        beam([side*across,level-platform/16,3.18],[side*outer,level,4.57],.106,white)
      }
    }
    for(const side of sides){
      fence(-7.16,7.16,platform,-3.12+side*6.54,1.45,white)
      for(let rail=0;rail<=10;rail++)box(side*7.16,platform+.61,-9.66+rail*1.308,.085,1.24,.085,white)
      for(const level of [.39,.82,1.24])box(side*7.16,platform+level,-3.12,.076,.079,13.08,white)
      beam([side*3.28,platform-5,-3.12],[side*7.02,platform-.78,-9.33],.34,white)
      if(detail)for(let guest=0;guest<7;guest++){
        const across=side*(.71+guest*.88),along=-8.52-.49*Math.cos(guest*4+side)
        box(across,platform+.47,along,.31,.86,.25,slate)
        box(across,platform+1.19,along,.45,.68,.28,[white,red,steel,0x1c374d][guest%4])
        box(across,platform+1.66,along,.236,.282,.23,0xab795c)
      }
    }
    footbridge(3227,'AUSTIN    /    TEXAS')
  }
  function desertTower(){
    const tower=sakhirTower(track)
    site(tower.station,tower.edge)
    const sides=detail?32:16
    const glazing=new T.MeshStandardMaterial({color:0x527d91,metalness:.38,roughness:settings.wet?.165:.24,envMapIntensity:.94})
    const windows=new T.InstancedMesh(geometry,glazing,sides*8)
    const lights=new T.InstancedMesh(geometry,new T.MeshBasicMaterial({color:0xffe7bd}),sides*8)
    const random=generator(3221),shade=new T.Color(),axisY=new T.Vector3(0,1,0)
    const panelWidth=2*Math.tan(Math.PI/sides)
    for(let floor=0;floor<8;floor++){
      const radius=8.88+floor*0.29,up=4.7*floor
      for(let segment=0;segment<sides;segment++){
        const sector=segment*2*Math.PI/sides,span=radius*panelWidth
        const pane=floor*sides+segment
        const sin=Math.sin(sector),cos=Math.cos(sector)
        // Meet at the outer corners, including the thick balcony slabs.
        const shell=(size,low,high,depth,tint)=>box(sin*size,low,-cos*size,(size+depth*.5)*panelWidth+.008,high,depth,tint,0,sector)
        rotation.setFromAxisAngle(axisY,sector)
        transform.compose(position.set(sin*(radius+.52),up,cos*(radius+.52)),rotation,scale.set(span*(1+.62/radius)+.032,4.78,.128))
        windows.setMatrixAt(pane,transform.premultiply(frame))
        windows.setColorAt(pane,shade.setScalar(.62+.41*random()))
        transform.compose(position.set(sin*(radius+1.29),up+.87,cos*(radius+1.29)),rotation,scale.set(span*.93,.074,.052))
        lights.setMatrixAt(pane,transform.premultiply(frame))
        lights.setColorAt(pane,shade.setScalar(floor===7||floor===0?.92:.42))
        shell(radius+0.43,up+1.58,1.75,1.68,0xe0d9c8)
        shell(radius+0.44,up+2.41,0.18,1.75,red)
        if(detail){
          box(Math.sin(sector)*radius,up,-Math.cos(sector)*radius,0.26,4.21,1.41,white,0,sector)
          shell(radius+0.59,up-0.62,0.078,0.18,steel)
          shell(radius+1.28,up+1.12,0.086,0.16,slate)
          if(floor>0){
            const lateral=(offset,height)=>[sin*(radius+offset),up+height,-cos*(radius+offset)]
            beam(lateral(.48,-2.95),lateral(1.78,-2.27),.109,steel)
            beam(lateral(.52,.59),lateral(1.23,.76),.099,white)
            shell(radius+.75,up+.633,.093,1.11,white)
            shell(radius+1.71,up-2.36,.091,.29,red)
            shell(radius+1.05,up-2.16,.31,1.79,0xccc4b2)
            shell(radius+1.83,up-1.62,.76,.087,0x849baa)
            shell(radius+1.83,up-1.17,.089,.131,white)
            box(Math.sin(sector)*(radius+1.83),up-1.58,-Math.cos(sector)*(radius+1.83),.081,1.01,.117,steel,0,sector)
          }
        }
        if(floor===7){
          const outer=radius+0.97
          beam([Math.sin(sector)*outer,up+2.41,-Math.cos(sector)*outer],[0,up+6.75,0],0.27,white)
          shell(outer,up+2.91,0.09,0.095,steel)
          shell(outer,up+3.49,0.086,0.124,white)
          box(Math.sin(sector)*outer,up+2.97,-Math.cos(sector)*outer,0.113,1.18,0.135,white,0,sector)
        }
      }
    }
    windows.receiveShadow=true
    scene.add(windows,lights)
    const roof=new T.Mesh(new T.ConeGeometry(11.85,4.32,sides,1,false),new T.MeshStandardMaterial({color:0xe4dcc7,metalness:0.19,roughness:0.57,flatShading:true}))
    roof.position.set(0,37.42,0).applyMatrix4(frame)
    roof.quaternion.setFromRotationMatrix(frame)
    roof.receiveShadow=true;roof.castShadow=detail
    scene.add(roof)
    box(0,tower.mast,0,1.33,0.51,1.33,steel)
    footbridge(1152,'SAKHIR    /    BAHRAIN')
  }
  function fortress(){
    const sand=0xc3aa84,cap=0xd7be95,shadow=0x826b4a
    const random=generator(2433),wallCanvas=document.createElement('canvas')
    wallCanvas.width=1024;wallCanvas.height=1024
    const context=wallCanvas.getContext('2d')
    context.fillStyle='#9d896c';context.fillRect(0,0,1024,1024)
    for(let row=0;row<32;row++){
      const offset=random()*61,up=row*32
      for(let start=0;start<1024;){
        const width=Math.min(1024-start,Math.round(43+random()*51))
        const tone=Math.round(183+random()*49),paint=`rgb(${tone},${tone-22},${tone-58})`
        for(const repeat of [0,1024]){
          const left=start-offset+repeat
          if(left>=1024)continue
          context.fillStyle=paint;context.beginPath();context.roundRect(left+.94,up+1,width-1.8,30,2.4);context.fill()
          context.fillStyle='#fff9cc54';context.fillRect(left+2.5,up+1,width-5,1.5)
          context.fillStyle='#41392a40';context.fillRect(left+1,up+28.5,width-2,2.34)
          for(let weather=0;weather<14;weather++){
            context.fillStyle=weather%2?'#543e3020':'#ffebcd33'
            context.fillRect(left+random()*width,up+random()*30,1+random()*6,1+random()*2)
          }
          if(random()<.062){
            context.beginPath();context.moveTo(left+width*.44,up)
            for(let chip=1;chip<=7;chip++)context.lineTo(left+width*.45+random()*7,up+chip*4.6)
            context.strokeStyle='#52453578';context.lineWidth=1;context.stroke()
          }
        }
        start+=width
      }
    }
    const stoneMap=new T.CanvasTexture(wallCanvas)
    stoneMap.wrapS=stoneMap.wrapT=T.RepeatWrapping
    stoneMap.anisotropy=detail?8:2;stoneMap.colorSpace=T.SRGBColorSpace
    const masonry=new T.MeshStandardMaterial({map:stoneMap,bumpMap:detail?stoneMap:null,bumpScale:.055,roughness:.91,side:T.DoubleSide})
    const surface=new T.BufferGeometry(),positions=[],coords=[],faces=[]
    function veneer(bottom,top,offset,join){
      const first=positions.length/3
      positions.push(...bottom,...top)
      coords.push(offset/12.8,bottom.y/12.8,offset/12.8,top.y/12.8)
      if(join)faces.push(first-2,first-1,first,first-1,first+1,first)
    }
    let length=0,last
    for(let index=Math.ceil(2370/step);index*step<2750;index++){
      const road=get(index)
      const edge=site(index*step,0,0,true)+2.96
      const span=Math.max(1.4,step*(1-road.curve*edge))
      const bottom=new T.Vector3(edge-1.69,-4.2,0).applyMatrix4(frame)
      const top=new T.Vector3(edge-1.69,11.18,0).applyMatrix4(frame)
      if(last)length+=last.distanceTo(bottom)
      veneer(bottom,top,length,!!last);last=bottom
      box(edge+.22,3.55,0,2.71,15.4,span+1.3,sand)
      for(const height of [1.45,10.65,11.18])box(edge-0.07,height,0,3.56,0.26,span+0.87,cap)
      const count=Math.max(1,Math.round(span/1.47))
      for(let post=0;post<count;post++)box(edge-1.09,11.74,span*((post+0.5)/count-0.5),0.93,1.11,span/count*0.63,sand)
      if(!detail)continue
      if(index%3===0){
        box(edge-1.71,8.18,0,.108,1.04,.24,0x362c22)
        for(const side of sides){
          box(edge-1.72,8.18,.19*side,.144,1.08,.159,cap)
          box(edge-1.71,8.18+side*.57,0,.143,.104,.559,shadow)
        }
      }
    }
    for(const station of [2418,2478,2595,2650,2725]){
      site(station,sample(station).width+11.65,0,true)
      const radius=5.2,height=station===2478?18.2:15.4
      const count=detail?24:16
      const width=2*radius*Math.tan(Math.PI/count)
      for(let point=0;point<=count;point++){
        const angle=(point-.5)*Math.PI*2/count,reach=radius/Math.cos(Math.PI/count)+.062
        const position=up=>new T.Vector3(reach*Math.sin(angle),up,reach*Math.cos(angle)).applyMatrix4(frame)
        veneer(position(-4),position(height),point*3*12.8/count,point>0)
      }
      for(let sector=0;sector<count;sector++){
        const theta=sector*2*Math.PI/count
        const horizontal=Math.sin(theta),forward=-Math.cos(theta)
        const shell=(offset,up,span,high,depth,tint)=>box(horizontal*offset,up,forward*offset,span,high,depth,tint,0,theta)
        shell(radius/2,height/2-2,width+.07,height+4,radius,sand)
        for(const up of [2.25,height-2.8,height-1.18,height-.24])shell(radius,up,width+.13,.34,.53,cap)
        if(sector%2===0)shell(radius-.3,height+.62,width*1.07,1.29,1.13,cap)
        else{
          shell(radius+.104,height-4.32,.35,1.21,.13,0x423729)
          for(const side of sides)shell(radius+.139,height-4.32+side*.66,.54,.111,.23,cap)
        }
      }
    }
    const maiden=track.landmarks.find(turn=>turn.name==='Maiden Tower')
    if(maiden){
      const setback=(sample(maiden.distance).width??track.width)+23
      site(maiden.distance,-setback)
      const sections=detail?56:28
      const height=29.5,radius=8.25
      const profile=up=>radius-.87*Math.max(0,up)/height
      const ring=(angle,up,reach=0)=>{
        const distance=profile(up)+reach
        return new T.Vector3(distance*Math.cos(angle),up,distance*Math.sin(angle)).applyMatrix4(frame)
      }
      for(let segment=0;segment<=sections;segment++){
        const angle=segment*Math.PI*2/sections
        veneer(ring(angle,-3.56),ring(angle,height),segment*51.2/sections,segment>0)
      }
      for(let segment=0;segment<sections;segment++){
        const angle=(segment+.5)*Math.PI*2/sections
        const radial=(up,reach=0)=>{
          const distance=profile(up)+reach
          return [distance*Math.cos(angle),up,-distance*Math.sin(angle)]
        }
        const width=2*profile(height)*Math.tan(Math.PI/sections)
        box(...radial(height-.29),.54,.61,width+.036,cap,0,-angle)
        box(...radial(height-.76),.42,.13,width+.036,shadow,0,-angle)
        if(detail)for(let ridge=0;ridge<28;ridge++){
          const up=14.16+ridge*.516
          if(Math.abs(angle-Math.PI*.5)<.34||Math.abs(angle-Math.PI*1.5)<.49)continue
          box(...radial(up),.144,.17,2*profile(up)*Math.tan(Math.PI/sections)+.022,sand,0,-angle)
        }
      }
      const terrace=new T.Mesh(new T.CylinderGeometry(7.27,7.27,.76,sections),new T.MeshLambertMaterial({color:shadow}))
      terrace.position.y=height-.77;terrace.applyMatrix4(frame);terrace.receiveShadow=true;scene.add(terrace)
      for(let level=1;level<8;level++){
        const up=1.11+level*3.51,edge=profile(up)
        box(edge+.049,up,0,.163,1.15,.54,0x312826)
        for(const side of sides){
          box(edge+.108,up,side*.308,.167,1.23,.083,cap)
          box(edge+.194,up+.619*side,0,.208,.114,.724,sand)
        }
      }
      for(let segment=0;segment<18;segment++){
        const ratio=segment/17,forward=4.68+12*ratio,depth=10.44-8.98*ratio**1.24
        box(-.41,12.4,forward,depth,32.04,.789,sand)
        box(-.41,28.54,forward,depth+.133,.34,.83,cap)
      }
      for(const side of sides)for(let segment=0;segment<18;segment++){
        const ratio=segment/17,forward=4.68+12*ratio,depth=10.44-8.98*ratio**1.24
        const edge=side*(depth/2+.155)-.41
        const panel=rise=>new T.Vector3(edge,rise,-forward).applyMatrix4(frame)
        veneer(panel(-3.51),panel(28.36),forward,segment>0)
      }
      box(radius+.051,1.41,-.7,.18,2.81,1.62,0x2a2622)
      for(let part=0;part<14;part++){
        const angle=(part+.5)*Math.PI/14
        box(radius+.096,2.71+Math.sin(angle)*.93,-.7+Math.cos(angle)*.93,.26,.256,.223,cap,0,0,angle-Math.PI/2)
      }
      box(radius+.071,3.03,-.7,.12,.66,1.24,0x2a2622)
    }
    surface.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    surface.setAttribute('uv',new T.Float32BufferAttribute(coords,2))
    surface.setIndex(faces);surface.computeVertexNormals()
    const stonework=new T.Mesh(surface,masonry)
    stonework.receiveShadow=true
    scene.add(stonework)
    const dispose=scene.userData.dispose
    scene.userData.dispose=()=>{stoneMap.dispose();dispose?.()}
    roadside(2355,-1,'İÇƏRİŞƏHƏR')
    roadside(4060,1,'NEFTÇİLƏR')
  }
  function ringRacer(){
    const edge=-(site(0)+24.6),pearl=0xe3e7eb,garnet=0xab2535
    const stride=detail?2.1:4.2
    const top=sample(299).y-sample(0).y+37.5
    const pathPoint=(across,up,ahead)=>new T.Vector3(edge-across,up,ahead)
    const loop=new T.CatmullRomCurve3([
      pathPoint(0,8.1,-230),pathPoint(0,7.12,-135),pathPoint(0,6.37,0),pathPoint(0,5.16,148),pathPoint(0,4.94,209),
      pathPoint(.11,8.84,244),pathPoint(1.95,18.31,267),pathPoint(4.17,top-3.96,282),pathPoint(9.37,top,294),
      pathPoint(18.64,top-2.13,299),pathPoint(27.82,top-9.71,293),pathPoint(29.39,top-16.74,281),
      pathPoint(26.84,8.2,270),pathPoint(20.17,5.31,254),pathPoint(10.82,4.11,223),pathPoint(8.24,4.58,175),
      pathPoint(8.24,8.17,90),pathPoint(8.24,9.91,-18),pathPoint(8.24,10.71,-135),pathPoint(8.24,11.03,-230)
    ])
    loop.arcLengthDivisions=720
    const segments=Math.ceil(loop.getLength()/stride),upAxis=new T.Vector3(0,1,0)
    const along=new T.Vector3(),normal=new T.Vector3(),offset=new T.Vector3(),base=new T.Vector3()
    const center=new T.Vector3(),tangent=new T.Vector3(),joint=new T.Vector3()
    const railSection=()=>({from:[0,0,0],to:[0,0,0],spine:[0,0,0]})
    let previous=railSection(),current=railSection()
    for(let section=0;section<=segments;section++){
      const fraction=section/segments
      loop.getPointAt(fraction,center)
      loop.getTangentAt(fraction,tangent)
      along.crossVectors(upAxis,tangent).normalize()
      normal.crossVectors(tangent,along)
      const bank=Math.PI*.39*T.MathUtils.smoothstep(center.z,243,292)
      along.applyAxisAngle(tangent,bank);normal.applyAxisAngle(tangent,bank)
      const {from,to,spine}=current
      joint.copy(center).addScaledVector(along,-.67).toArray(from)
      joint.copy(center).addScaledVector(along,.67).toArray(to)
      joint.copy(center).addScaledVector(normal,-.74).toArray(spine)
      if(section){
        beam(previous.from,from,.114,pearl)
        beam(previous.to,to,.114,pearl)
        beam(previous.spine,spine,.286,garnet)
      }
      if(detail||section%2===0){
        beam(from,to,.132,garnet)
        beam(spine,from,.146,garnet)
        beam(spine,to,.146,garnet)
      }
      if(section%(detail?6:3)===0){
        const low=sample(center.z).y-sample(0).y-2.4
        const reach=joint.y-low
        if(reach>14){
          offset.copy(along).setY(0).normalize().multiplyScalar(reach*.21)
          for(const side of sides){
            base.copy(joint).addScaledVector(offset,side).setY(low)
            beam(base.toArray(),spine,.53,steel)
            box(base.x,low+1.33,base.z,1.69,3.39,1.68,stone)
          }
        }else{
          box(joint.x,low+reach*.5,joint.z,.47,reach,.47,steel)
          box(joint.x,low+1.33,joint.z,1.35,3.27,1.35,stone)
        }
      }
      const reuse=previous
      previous=current
      current=reuse
    }
    box(edge-4,6.11,-236,15.61,16.36,31.25,0x38424c)
    box(edge-4,14.49,-236,16.61,.41,31.95,pearl)
    box(edge-4,13.96,-236,16.54,.52,31.77,garnet)
    box(edge+3.833,10.27,-236,.091,3.72,26.38,steel)
    sign(edge+3.89,10.27,-236,26.14,3.53,'RING°RACER','#303f4a','#f7f8ee',Math.PI/2)
  }
  function nurburg(){
    const station=track.landmarks.find(mark=>mark.name==='Antoniusbuche').distance-380
    site(station,295,.48)
    const random=generator(1180),basalt=0x79756b,limestone=0x9c988c,crest=76
    const points=[],colors=[],faces=[],paint=new T.Color(),segments=detail?52:32
    const contours=[[0,0,0x6c7847],[39,0,0x77824a],[48,-5,0x545a3f],[58,-17,0x585a4a],[66,-22,0x3d4d37],[96,-46,0x344e33],[140,-89,0x395139],[148,-131,0x43542e]]
    for(const [ring,[radius,elevation,color]] of contours.entries()){
      const first=points.length/3
      for(let index=0;index<segments;index++){
        const angle=index*2*Math.PI/segments
        const reach=radius*(1+.061*Math.sin(5*angle)+.072*Math.cos(3*angle)+.106*random())
        const up=crest+elevation+(ring<2?0:(random()-.5)*6)
        points.push(Math.sin(angle)*reach*1.11,up,Math.cos(angle)*reach*.88)
        paint.setHex(color).multiplyScalar(.79+.39*random());colors.push(paint.r,paint.g,paint.b)
        if(!ring)continue
        const from=first+index,to=first+(index+1)%segments
        faces.push(from-segments,from,to,from-segments,to,to-segments)
      }
    }
    const rock=new T.BufferGeometry()
    rock.setAttribute('position',new T.Float32BufferAttribute(points,3));rock.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    rock.setIndex(faces);rock.computeVertexNormals()
    const hill=new T.Mesh(rock,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
    hill.applyMatrix4(frame);hill.receiveShadow=true;scene.add(hill)
    function tower(east,depth,radius,height,broken){
      const panels=detail?27:16,pitch=2*Math.PI/panels,span=2*radius*Math.tan(pitch/2)
      for(let index=0;index<panels;index++){
        const angle=index*pitch,top=crest+height-(broken?height*.16*(1+Math.sin(2*angle))+.72*random():0)
        function course(distance,up,width,rise,thickness,tint){
          box(east+distance*Math.sin(angle),up,depth-distance*Math.cos(angle),width,rise,thickness,tint,0,angle)
        }
        course(radius-.32,(top+crest-1.6)*.5,span+.08,top-crest+1.6,.86,index%3?basalt:0x827d71)
        course(radius-.22,top-.33,span+.23,.61,1.08,limestone)
        if(index%4===2)for(let up=crest+3.1;up<top-1;up+=5.41)course(radius+.13,up,.47,1.41,.096,slate)
        if(!broken){
          course(radius-.1,top+.42,.068,.89,.078,steel)
          course(radius-.1,top+.89,span+.093,.067,.077,steel)
        }
      }
    }
    function enclosure(width,depth,rise){
      for(const side of sides){
        for(let step=-width;step<width;step+=3){
          const top=rise+1.35*Math.sin(step*.42)+random()*1.31
          box(step+1.5,crest+top/2-.87,depth*side,3.17,top+1.74,2.19,step%2?basalt:0x837e75)
          if(detail)box(step+1.5,crest+top-.23,depth*side,3.21,.45,2.3,limestone)
        }
        for(let step=-depth;step<depth;step+=3){
          if(side<0&&Math.abs(step+1.5)<2.4)continue
          const top=rise+1.6*Math.sin(step*.68)+random()
          box(width*side,crest+top/2-.77,step+1.5,1.96,top+1.54,3.19,basalt)
        }
      }
    }
    enclosure(27,18,4.8);enclosure(15,12,9.1)
    for(const side of sides){
      tower(27,side*18,3.62,10.2+side*1.31,true)
      tower(-27,side*18,4.11,13.61-side*2.12,true)
    }
    tower(6,-1.4,5.64,25.4,false)
    const platform=new T.CylinderGeometry(5.51,5.51,.38,detail?27:16)
    platform.translate(6,crest+25.12,1.4)
    const lookout=new T.Mesh(platform,material)
    lookout.applyMatrix4(frame)
    lookout.receiveShadow=true
    scene.add(lookout)
    box(6,crest+25.39,-1.4,.49,.19,.49,slate)
    flag(6,crest+25.1,-1.4)
    flush()
  }
  function sheares(){
    site(track.landmarks[0].entry-68,0,-.159)
    const pier=0xa7a39a,concrete=0xc3beb5,rail=0x859194,width=16.71,deck=20.14
    const length=252,half=length*.5
    for(const side of sides){
      const center=side*8.96,outside=side*17.06
      box(0,deck,center,length,.49,width,concrete)
      box(0,deck+.267,center,length,.067,width-.59,0x474c54)
      box(0,deck-1.38,center,length,2.34,10.53,pier)
      for(const flank of sides){
        box(0,deck-1.33,center+flank*5.65,length,2.42,.88,concrete,0,0,flank*.29)
        box(0,deck+.63,center+flank*8.11,length,.94,.48,concrete)
        box(0,deck+.29,center+flank*7.38,length,.041,.116,white)
        if(detail)box(0,deck-.43,center+flank*7.5,length,.15,.13,steel)
      }
      for(const rise of [1.24,1.57])box(0,deck+rise,outside,length,.069,.064,rail)
      for(let post=-50;post<=50;post++)box(post*half/50,deck+1.29,outside,.09,.68,.071,steel)
      for(let lane=-1;lane<=1;lane++){
        for(let edge=-half+2.7;edge<half;edge+=6)box(edge,deck+.307,center+lane*3.52,2.63,.019,.125,white)
      }
      for(let seam=-half+7;seam<half;seam+=7){
        box(seam,deck-2.56,center,.034,.026,10.24,steel)
        if(Math.abs(seam)%42!==7||Math.abs(seam)<42)continue
        box(seam,deck+.31,center,.102,.018,width-.66,slate)
        box(seam,deck-2.759,center,.66,.57,11.17,concrete)
        position.set(seam,0,-center).applyMatrix4(frame)
        if(path.points.some(point=>(point.x-position.x)**2+(point.z-position.z)**2<((point.width??track.width)+10)**2))continue
        box(seam,deck-3.73,center,3.75,1.71,11.63,pier)
        box(seam,5.71,center,3.05,20.67,4.36,concrete)
        box(seam,-.1,center,5.08,2.31,6.1,pier)
        for(const face of sides){
          box(seam+face*1.54,6.94,center,.079,17.94,1.95,pier)
          beam([seam,10.74,center+face*1.46],[seam,deck-4.03,center+face*4.81],1.35,concrete,2.53)
          box(seam,deck-2.977,center+face*3.51,1.9,.43,1.31,slate)
          if(detail)box(seam+face*1.64,7.3,center+1.88,.18,17.21,.18,rail)
        }
      }
      for(let edge=-117;edge<=117;edge+=26){
        box(edge,deck+5.55,outside,.139,9.11,.14,rail)
        beam([edge,deck+10.1,outside],[edge,deck+10.74,outside-side*2.13],.103,rail)
        box(edge,deck+10.73,outside-side*2.39,.49,.123,1.16,white)
      }
    }
  }
  function anderson(){
    const edge=site(2835)+.64
    const enamel=0xf5f3e6,joint=0x8a917f,arches=detail?24:16,bronze=0x735b3e
    const outline=(side,phase)=>[side*edge,1.35+9.41*(1-phase**2),phase*31]
    function portal(side,end){
      const middle=side*(edge+1.79),pos=end*33.82
      for(const flank of sides){
        const edge=middle+flank*1.514
        box(edge,.27,pos,.93,1.79,1.91,stone)
        box(edge,1.09,pos,.97,.22,1.88,enamel)
        box(edge,2.72,pos,.64,3.26,1.43,0xc4bcaa)
        if(detail)for(let course=0;course<8;course++)box(edge,1.4+course*.395,pos,.716,.378,1.54,course%2?0xcec6b5:0xd7ceba)
        box(edge,4.31,pos,.92,.27,1.79,enamel)
        box(edge,5.14,pos,.42,1.46,1.43,stone)
        box(edge,6.05,pos,.68,.42,1.67,enamel)
        box(edge,6.29,pos,.51,.16,1.49,0xb9b29e)
        box(edge,6.55,pos,.084,.42,.084,bronze)
      }
      for(let index=0;index<15;index++){
        const phase=(index+.5)*Math.PI/15,cap=index===7
        box(middle+1.442*Math.cos(phase),4.39+1.442*Math.sin(phase),pos,.524+(cap?.26:0),.371,cap?1.89:1.64,index%2?0xcdc6b4:0xe0d9c6,phase)
      }
      box(middle,6.081,pos,3.46,.351,1.69,stone)
      box(middle,6.327,pos,3.57,.174,1.86,enamel)
      box(middle,6.57,pos,1.07,.369,1.13,stone)
      box(middle,6.81,pos,.79,.131,1.26,enamel)
      const lamp=middle-side*1.49
      beam([lamp,3.41,pos],[lamp-side*.74,4.02,pos],.083,bronze)
      box(lamp-side*.38,4.01,pos,.84,.073,.083,bronze)
      box(lamp-side*.74,4.26,pos,.093,.491,.095,bronze)
      box(lamp-side*.74,4.51,pos,.367,.102,.367,bronze)
      box(lamp-side*.74,4.84,pos,.296,.58,.296,0xffe7ab)
      box(lamp-side*.74,5.16,pos,.447,.088,.447,bronze)
      for(let ring=0;ring<4;ring++)box(lamp-side*.74,5.22+.065*ring,pos,.39-.1*ring,.073,.39-.1*ring,bronze)
      if(detail)for(const shift of sides)for(const fore of sides)box(lamp-side*.74+shift*.15,4.84,pos+fore*.15,.027,.59,.027,bronze)
    }
    for(const side of sides){
      const offset=edge*side
      box(offset,.46,0,.96,1.86,70,stone)
      box(offset,1.461,0,1.14,.17,70,enamel)
      box(offset+side*1.86,-.19,0,3.56,.57,70,0xb8b3a7)
      for(const level of [.29,.79,1.22])box(offset+side*3.48,level,0,.086,.083,65,enamel)
      for(let post=-16;post<=16;post++){
        const along=post*2
        box(offset+side*3.48,.654,along,.091,1.34,.091,steel)
        beam([offset,-1.72,along],[offset+side*3.38,-.35,along],.173,joint)
        if(post===16||!detail)continue
        for(const sign of sides)beam([offset+side*3.48,.29,along+1+sign],[offset+side*3.48,1.22,along+1-sign],.041,enamel)
      }
      for(let rib=0;rib<arches;rib++){
        const start=2*rib/arches-1,end=2*(rib+1)/arches-1
        const left=outline(side,start),right=outline(side,end)
        beam(left,right,.72,enamel,.94)
        if(detail)for(const shift of sides)beam([offset-side*.435,left[1]+shift*.312,left[2]],[offset-side*.435,right[1]+shift*.312,right[2]],.079,white)
        if(!rib)continue
        const low=[offset,1.52,left[2]]
        beam(low,left,.24,enamel)
        beam(low,right,.115,joint)
        if(detail){
          beam(left,[offset,1.52,right[2]],.116,enamel)
          box(offset,left[1],left[2],.89,.78,.53,joint)
          for(const end of sides)box(offset+end*.47,left[1],left[2],.1,.68,.46,enamel)
          for(const shift of sides)for(const rise of [-.224,0,.224])box(offset-side*.537,left[1]+rise,left[2]+shift*.143,.056,.071,.071,steel)
        }
      }
      for(const end of sides)portal(side,end)
    }
    const spans=detail?8:4
    for(let rib=0;rib<=spans;rib++){
      const phase=1.25*rib/spans-.625
      const [left,up,depth]=outline(-1,phase)
      box(0,up,depth,-2*left,.41,.46,enamel)
      for(const side of sides){
        beam([side*edge,up-2.4,depth],[side*(edge-3.3),up,depth],.21,enamel)
        if(rib!==spans)beam(outline(side,phase),outline(-side,phase+1.25/spans),.116,joint)
      }
    }
    box(0,7.056,-19.552,6.24,1.01,.157,enamel)
    sign(0,7.056,-19.65,6.1,.88,'ANDERSON  BRIDGE','#283835','#fffcde')
    roadside(2944,1,'FULLERTON')
  }
  function marinaHotel(){
    const edge=site(4340)+5.2
    const glass=0x2c4860,glow=0x8497c5,random=generator(5389)
    for(const side of sides){
      const center=side*(edge+23)
      box(center,0,0,46,9.6,40,steel)
      for(let floor=1;floor<12;floor++){
        const height=6.05+(floor-1)*3.12,setback=Math.max(floor-8,0),width=46-setback*3.1,depth=39.6-setback*3.35
        box(center,height,0,width,3.13,depth,glass)
        box(center,height+1.45,0,width+.89,.24,depth+1.05,white)
        for(const face of sides){
          for(let window=-5;window<=5;window++){
            const shade=random()<.117?0xceb897:random()<.49?0x617a96:0x4e6278
            box(center+width*window/11,height,face*depth/2,width/11-.16,2.82,.34,shade)
            box(center+face*width/2,height,depth*window/11,.24,2.84,depth/11-.13,shade)
          }
          box(center,height-.86,face*(depth/2+.47),width,.86,.11,glow)
          box(center+face*(width/2+.39),height-.86,0,.13,.86,depth,glow)
        }
      }
    }
    box(0,11.2,0,edge*2+.54,5.13,12.2,glass)
    for(const side of sides){
      box(0,11.2+side*2.61,0,edge*2+1,.42,13.4,white)
      for(let index=-6;index<=6;index++)box(index*edge/6,11.2,side*6.13,.12,4.96,.21,glow)
    }
    for(let index=-4;index<=4;index++)box(0,8.4,index*1.36,edge*2,.17,.25,steel)
    const segments=detail?148:74,facets=detail?75:39
    const arches=Array.from({length:segments+1},(_,station)=>{
      const local=2*station/segments-1,extent=Math.abs(local)*108.5
      const wing=T.MathUtils.smoothstep(extent,1,25)*(1-T.MathUtils.smoothstep(extent,65,114))
      const flare=1-.31*Math.abs(local)**7
      return {east:local*108.5,rise:flare*(12.5+26.5*wing+3.1*local),depth:flare*(14+21*wing+4*local**2),shift:local*4}
    })
    const ribs=Array.from({length:facets+1},(_,rib)=>{
      const theta=Math.PI*rib/facets
      return {lift:Math.max(0,Math.sin(theta))**.77,along:Math.cos(theta)}
    })
    const shell=(station,rib)=>{
      const arch=arches[station],section=ribs[rib]
      return [arch.east,8+arch.rise*section.lift,arch.depth*section.along+arch.shift]
    }
    // Each alternating row has at most this many full diamonds before clipping.
    const capacity=(segments+1)*Math.ceil((facets+1)/2)
    const vertices=new Float32Array(capacity*12),coords=new Int8Array(capacity*8)
    const indices=new Uint16Array(capacity*6),phases=new Uint16Array(capacity*4)
    let vertexCount=0,indexCount=0
    const diamond=[[-1,0],[0,1],[1,0],[0,-1]],opening=detail?25:12
    function corner(station,rib,along,across,phase){
      const arch=arches[station+along],section=ribs[rib+across]
      vertices[vertexCount*3]=arch.east
      vertices[vertexCount*3+1]=8+arch.rise*section.lift
      vertices[vertexCount*3+2]=-arch.depth*section.along-arch.shift
      coords[vertexCount*2]=along
      coords[vertexCount*2+1]=across
      phases[vertexCount++]=phase
    }
    for(let station=0;station<=segments;station++){
      for(let rib=station%2;rib<=facets;rib+=2){
        if((rib<=1||rib>=facets-1)&&station>=segments/2-opening&&station<segments/2+opening)continue
        const rim=station===0||station===segments||rib===0||rib===facets
        const first=vertexCount,phase=Math.round((station*.106+rib*.055+(rim?.065:random()*.13))*2048)
        // Clip half diamonds against the end frames and quarter diamonds at the corners.
        for(const [along,across] of diamond){
          if(arches[station+along]&&ribs[rib+across])corner(station,rib,along,across,phase)
        }
        if(vertexCount===first+2)corner(station,rib,0,0,phase)
        indices[indexCount++]=first
        indices[indexCount++]=first+1
        indices[indexCount++]=first+2
        if(!rim){
          indices[indexCount++]=first+2
          indices[indexCount++]=first+3
          indices[indexCount++]=first
        }
      }
    }
    for(const rim of [0,segments])for(let rib=0;rib<facets;rib++)beam(shell(rim,rib),shell(rim,rib+1),.45,white)
    for(const rib of [0,facets])for(let station=0;station<segments;station++){
      const anchor=shell(station,rib)
      beam(anchor,shell(station+1,rib),.45,white)
      if(station%(detail?10:5)===0&&Math.abs(anchor[0])>edge+2){
        const foot=[anchor[0],-4.71,anchor[2]*.88]
          position.set(foot[0],foot[1],-foot[2]).applyMatrix4(frame)
          if(path.points.some(point=>(point.x-position.x)**2+(point.z-position.z)**2<((point.width??track.width)+10)**2))continue
        beam(foot,anchor,.63,white)
        beam([foot[0],2,foot[2]],shell(Math.min(segments,station+(detail?3:2)),rib),.39,steel)
      }
    }
    const facade=new T.BufferGeometry()
    facade.setAttribute('position',new T.BufferAttribute(vertices.subarray(0,vertexCount*3),3))
    facade.setAttribute('diamond',new T.BufferAttribute(coords.subarray(0,vertexCount*2),2))
    facade.setAttribute('phase',new T.BufferAttribute(phases.subarray(0,vertexCount),1))
    facade.setIndex(new T.BufferAttribute(indices.subarray(0,indexCount),1))
    facade.computeVertexNormals()
    packNormals(facade)
    const clock={value:0},skin=new T.MeshStandardMaterial({color:0x879aaf,metalness:.54,roughness:.28,transparent:true,depthWrite:false,side:T.DoubleSide})
    skin.forceSinglePass=true
    skin.onBeforeCompile=shader=>{
      shader.uniforms.raceTime=clock
      shader.vertexShader=`attribute vec2 diamond; attribute float phase; varying vec2 panelCoord; varying float tintPhase;
        ${shader.vertexShader}`.replace('#include <begin_vertex>',`#include <begin_vertex>
        panelCoord=diamond; tintPhase=phase/2048.0;`)
      shader.fragmentShader=`uniform float raceTime; varying vec2 panelCoord; varying float tintPhase;
        ${shader.fragmentShader}`.replace('#include <color_fragment>',`#include <color_fragment>
        float border=abs(panelCoord.x)+abs(panelCoord.y);
        float blur=min(0.28,0.5*fwidth(border));
        float frameMask=smoothstep(0.934-blur,0.966+blur,border);
        float tide=0.5+0.5*cos(tintPhase-raceTime*0.61);
        vec3 lamp=mix(vec3(0.013,0.33,0.49),vec3(0.42,0.065,0.48),tide);
        diffuseColor.a=mix(0.43,0.98,frameMask);
        diffuseColor.rgb=mix(diffuseColor.rgb+lamp*0.21,vec3(0.76),frameMask);
        float fastener=smoothstep(0.87-blur,0.98+blur,max(abs(panelCoord.x),abs(panelCoord.y)));
        totalEmissiveRadiance=lamp*((1.0-frameMask)*(0.12+0.37*tide)+fastener*1.33);`)
    }
    const envelope=new T.Mesh(facade,skin)
    envelope.applyMatrix4(frame)
    scene.add(envelope)
    const update=scene.userData.update
    scene.userData.update=sim=>{
      update?.(sim)
      clock.value=sim.clock??0
    }
    box(0,11.5,-6.238,15.23,2.54,.139,steel)
    sign(0,11.5,-6.32,15,2.32,'YAS    •    MARINA','#12556c')
  }
  function floatingMosque(){
    const pearl=0xf8f5e9,gold=0xc49243,turquoise=0x249f9d
    const domes=[],columns=[],shades=[],windows=[],shade=new T.Color()
    frame.makeTranslation(rahmah.east,0,rahmah.south)
    function repeat(shape,locations){
      const batch=new T.InstancedMesh(shape,material,locations.length)
      locations.forEach(([edge,up,forward,tint,yaw=0],index)=>{
        transform.makeRotationY(yaw).setPosition(edge,up,-forward).premultiply(frame)
        batch.setMatrixAt(index,transform);batch.setColorAt(index,shade.setHex(tint))
      })
      batch.castShadow=detail;batch.receiveShadow=true;scene.add(batch)
    }
    function revolve(profile,segments,locations){
      const outline=profile.map(([radius,height])=>new T.Vector2(radius,height))
      repeat(new T.LatheGeometry(outline,segments),locations)
    }
    box(0,-.21,0,54,.9,74,white)
    box(0,4.72,0,40,8.96,60,0xe7dfca)
    box(0,9.42,0,48,.76,68,pearl)
    box(0,9.91,0,48.36,.22,68.36,gold)
    box(0,10.11,0,48.58,.18,68.58,white)
    for(const side of sides){
      for(let pier=-4;pier<=4;pier++)box(24*side,-3.81,pier*8,1.28,6.6,1.28,stone)
      for(let pier=-2;pier<=2;pier++)box(pier*8,-3.81,32*side,1.28,6.6,1.28,stone)
      for(const longFace of [true,false]){
        const point=(offset,height,lateral)=>longFace?[side*offset,height,lateral]:[lateral,height,side*offset]
        const span=longFace?64:44,bays=longFace?16:10,wall=longFace?20:30
        for(let bay=0;bay<bays;bay++){
          const width=span/bays,start=-span/2+bay*width,mid=start+width/2
          domes.push([...point(wall+2,10.2,mid),pearl])
          const pillar=longFace===(side===1)?start:start+width
          columns.push([...point(wall+2,.24,pillar),white])
          if(detail)for(const slope of sides){
            beam(point(wall+2,6.89,mid+slope*width*.5),point(wall+2,8.25,mid+slope*width*.29),.51,white,.55)
            beam(point(wall+2,8.25,mid+slope*width*.29),point(wall+2,9,mid),.44,white,.55)
          }
        }
        const count=longFace?16:12
        for(let bay=0;bay<count;bay++){
          const mid=(bay+.5-count*.5)*(longFace?3.63:3.19)
          const yaw=longFace?side*Math.PI/2:side>0?Math.PI:0
          windows.push([...point(wall+.04,1.6,mid),0x325c60,yaw])
          if(detail)box(...point(wall+.06,4.1,mid),.09,5,.09,gold)
        }
      }
    }
    const arch=new T.Shape()
    arch.moveTo(-.92,0);arch.lineTo(.92,0);arch.lineTo(.92,3.98)
    arch.quadraticCurveTo(.92,4.65,0,5.37);arch.quadraticCurveTo(-.92,4.65,-.92,3.98);arch.closePath()
    repeat(new T.ShapeGeometry(arch,detail?6:3),windows)
    revolve([[.55,0],[.55,.36],[.34,.62],[.29,6.48],[.63,7.27],[.63,8.87]],detail?12:8,columns)
    revolve([[1.65,0],[1.65,.5],[1.49,1.08],[1.03,1.59],[.33,1.92],[0,2.38]],detail?16:8,domes)
    revolve([[14,10.16],[14,11.24],[13.6,11.69],[13.6,14.13],[14,14.43],[14,14.8],[0,14.8]],detail?64:32,[[0,0,0,pearl]])
    revolve([[13,14.8],[13.04,16],[12.66,18.15],[11.83,20.07],[10.59,22.1],[8.63,23.98],[6.49,25.43],[3.9,26.39],[1.18,27.1],[0,27.31]],detail?64:32,[[0,0,0,turquoise]])
    revolve([[.53,0],[.53,.34],[.16,.67],[.31,.94],[.12,1.18],[0,1.96]],12,[[0,27.04,0,gold],[19,44.04,27,gold]])
    revolve([[2.24,9.8],[2.24,17.8],[1.87,18.69],[1.87,24.81],[2.64,26.05],[2.64,26.47],[1.51,26.47],[1.51,33.46],[2.16,34.32],[2.16,34.79],[1.07,34.79],[1.07,39.58],[1.29,39.9],[1.29,40.22],[0,40.22]],12,[[19,0,27,pearl]])
    revolve([[1.23,0],[1.24,.72],[.91,1.94],[0,4.03]],16,[[19,40.22,27,turquoise]])
    for(const [level,radius] of [[26.47,2.56],[34.79,2.08]]){
      for(let post=0;post<24;post++){
        const yaw=post*Math.PI/12
        box(19+Math.sin(yaw)*radius,level+.47,27-Math.cos(yaw)*radius,.12,.94,.12,gold)
      }
      revolve([[radius,.86],[radius,1.03],[radius-.14,1.03]],24,[[19,level,27,gold]])
    }
    box(62,-.12,0,70,.72,7.2,white)
    for(const side of sides){
      for(let pier=0;pier<9;pier++)box(29+pier*8,-3.72,side*2.71,.71,6.69,.71,stone)
      fence(27,97,.24,side*3.49,3.1,white)
    }
    for(let canopy=0;canopy<23;canopy++){
      const edge=29.27+canopy*2.95
      const forward=canopy%2?1.94:-1.94
      shades.push([edge,3.39,forward,pearl])
      box(edge,1.86,forward,.108,3.24,.108,steel)
    }
    revolve([[1.39,0],[1.26,.21],[.48,.51],[0,.86]],8,shades)
  }
  function miamiStadium(){
    flush()
    frame.identity().setPosition(-183,0,25)
    const pearl=0xe6e7e1,teal=0x047985,navy=0x183849,aluminum=0xa1b2b9
    const deck=(across,up,along,width,height,length,color,swap=false)=>{
      if(swap)box(along,up,across,length,height,width,color)
      else box(across,up,along,width,height,length,color)
    }
    box(0,-1.71,0,244,3.57,291,0x979491)
    box(0,.19,0,85,.11,134,0x54704a)
    for(const side of sides){
      for(const swap of [false,true]){
        const width=swap?146:234,extent=swap?143:119,inside=swap?72:42
        const section=(edge,up,shift,depth,rise,span,tint)=>deck(edge*side,up,shift,depth,rise,span,tint,swap)
        const location=(edge,up,shift)=>swap?[shift,up,edge*side]:[edge*side,up,shift]
        section(extent-28,12,0,29,24,width,0x6e787d)
        for(let tier=0;tier<3;tier++){
          const edge=inside+9+tier*12.65,low=.94+tier*10.13
          section(extent-15,low+2.37,0,6.18,6.35,width,navy)
          section(extent-15,low+5.97,0,14.33,.79,width,pearl)
          section(extent-7.71,low+5.57,0,.31,1.31,width,tier===1?teal:aluminum)
          for(let row=0;row<9;row++){
            const rise=low+row*.736
            section(edge+row*1.38,rise*.5,0,1.42,rise,width,0x6a8587)
            section(edge+row*1.38,rise+.24,0,1.36,.48,width,row%3===0?0x367886:teal)
          }
        }
        section(extent-24,31.8,0,9.42,7.44,width,navy)
        section(extent-18.91,35.36,0,2.16,1.12,width,pearl)
        const count=swap?13:19,spacing=width/count
        for(let bay=0;bay<=count;bay++){
          const shift=(bay-count/2)*spacing
          section(extent-10.26,16.44,shift,1.01,35.1,1.16,pearl)
          beam(location(extent-10.3,26.81,shift),location(extent-2.75,43.1,shift),.93,aluminum)
          if(bay===count)continue
          if(detail)for(let rib=1;rib<=3;rib++)section(extent-12.33,13.78,shift+rib*spacing/4,.43,27.36,.33,aluminum)
          beam(location(extent-2.67,43.02,shift),location(extent-2.67,48.49,shift+spacing),.44,pearl)
          beam(location(extent-2.67,48.49,shift),location(extent-2.67,43.02,shift+spacing),.44,pearl)
        }
        const roofWidth=swap?84:286,span=extent-inside,outer=extent-2.67
        section(inside+span/2,48.31,0,span,1.02,roofWidth,pearl)
        for(const edge of [outer,inside+.64]){
          section(edge,43.06,0,1.26,.97,roofWidth,white)
          section(edge,48.11,0,1.52,1.96,roofWidth,white)
        }
        const panels=swap?8:26
        for(let index=0;index<=panels;index++){
          const shift=roofWidth*(index/panels-.5)
          section(inside+span/2,48.94,shift,span,.2,.34,aluminum)
          section(inside+span/2,43.14,shift,span,.53,.47,white)
          if(detail)for(let rib=0;rib<6;rib++){
            const first=inside+rib*span/6
            beam(location(first,rib%2?48.1:43.2,shift),location(first+span/6,rib%2?43.2:48.1,shift),.26,white)
          }
        }
        for(const level of [29.76,31.46,33.12])section(extent-18.77,level,0,.47,.24,width,aluminum)
      }
      for(const end of sides){
        const across=side*116.33,along=end*139.86,apex=[across,81.44,along]
        box(across,3.69,along,8.6,7.84,8.61,stone)
        for(const lateral of sides)for(const length of sides){
          beam([across+lateral*2.37,5.1,along+length*2.37],[across+lateral*.64,81.88,along+length*.64],1.27,white)
        }
        for(let tier=0;tier<11;tier++){
          const breadth=6.07-tier*.332
          box(across,7.3+tier*7.33,along,breadth,.65,breadth,aluminum)
        }
        box(across,81.83,along,3.76,2.42,3.76,pearl)
        box(across,83.25,along,.91,.56,.91,red)
        for(const ratio of [.22,.43,.67,.94]){
          beam(apex,[across,49.17,along*(1-ratio)],.36,white)
          beam(apex,[across*(1-ratio),49.17,along],.36,white)
        }
        beam(apex,[side*43.6,49.17,end*73.1],.44,white)
        const angle=side*end*Math.PI/4
        box(side*72,33.2,end*102,30,13.2,1.53,slate,0,angle)
        box(side*71.4,33.2,end*101.4,28.63,11.88,.24,teal,0,angle)
        for(const tier of [0,1,2]){
          const base=2.81+10.11*tier
          box(side*109,base,end*91,8.27,.7,46.6,pearl,0,0,end*.105)
          box(side*109,base+5.02,end*91,8.27,.7,46.6,pearl,0,0,-end*.105)
          for(const level of [base,base+5.02])box(side*113.19,level+.57,end*91,.21,1.37,46.6,aluminum,0,0,level===base?end*.105:-end*.105)
        }
      }
      box(0,32.35,side*132.62,58.6,6.04,.72,navy)
      sign(0,32.35,side*133.07,58.35,5.71,'MIAMI    •    GARDENS','#123643','#f4efdb',side===1?Math.PI:0)
    }
  }
  function turnpike(){
    const crossing=track.landmarks[11]
    site(crossing.distance,0,.23)
    for(const way of sides){
      const depth=way*10.74
      box(0,8.98,depth,161,1.03,19.72,0xbcb8aa)
      box(0,9.506,depth,161,.064,18.68,0x4b5056)
      for(const shift of [-1,0,1])for(let dash=-8;dash<=8;dash++)box(dash*9.52,9.547,depth+shift*3.73,3.04,.019,.108,white)
      for(const side of sides){
        const end=depth+side*9.62
        box(0,9.547,depth+side*7.46,161,.019,.122,side===way?white:0xe9ba55)
        box(0,9.9,end,161,1.08,.55,stone)
        for(let index=-7;index<=7;index++)box(index*11,9.9,end,.075,1.04,.561,slate)
        if(detail)fence(-79,79,10.42,end,4.6,steel)
      }
      for(let girder=-3;girder<=3;girder++){
        const line=depth+girder*2.87
        box(0,7.92,line,160,1.18,.49,0x797975)
        box(0,7.34,line,160,.28,1.24,0x9c9c91)
        if(detail){
          box(0,8.31,line,160,.28,1.48,stone)
          for(let brace=-8;brace<=8;brace++){
            const span=brace*9.52
            box(span,7.929,line,.086,.947,.903,0x8a8a7e)
            if(girder!==3)beam([span,7.49,line+.231],[span,8.28,line+2.68],.093,steel)
          }
        }
      }
      for(let pole=-3;pole<=3;pole++){
        const east=pole*23.63+4*way,edge=depth+way*9.52
        box(east,14.87,edge,.118,10.82,.128,steel)
        beam([east,20.27,edge],[east,20.82,edge-way*2.26],.106,steel)
        box(east,20.78,edge-way*2.42,.496,.16,1.012,white)
      }
      for(const side of sides)for(const edge of [22,61]){
        const intrudes=offset=>{
          position.set(side*edge,0,-depth-offset).applyMatrix4(frame)
          return path.points.some(point=>(point.x-position.x)**2+(point.z-position.z)**2<((point.width??track.width)+7.23)**2)
        }
        if([-7,0,7].some(intrudes))continue
        box(side*edge,6.62,depth,2.36,1.13,18.69,stone)
        box(side*edge,9.559,depth,.138,.032,18.81,slate)
        for(let pile=-3;pile<=3;pile++)box(side*edge,7.178,depth+2.87*pile,1.49,.22,.97,steel)
        for(const arm of sides){
          box(side*edge,1.86,depth+arm*5.25,1.81,8.79,1.85,stone)
          box(side*edge,.092,depth+arm*5.25,2.31,.638,2.45,0x8c8d85)
          beam([side*edge,4,depth+arm*5.25],[side*edge,6.2,depth+arm*8.67],.87,stone,1.43)
        }
      }
    }
    box(0,9.52,-20.79,29.3,2.39,.37,white)
    sign(0,9.52,-21,28.94,2.24,'MIAMI    •    FLORIDA','#137786')
  }
  function sphere(){
    const canvas=document.createElement('canvas')
    canvas.width=detail?2048:1024;canvas.height=canvas.width/2
    const context=canvas.getContext('2d'),height=canvas.height,width=canvas.width
    context.fillStyle='#112154';context.fillRect(0,0,width,height)
    for(let index=0;index<130;index++){
      const phase=index/130
      context.fillStyle=['#072143','#243481','#297bbb','#87dfe2','#e6fbce','#ff9732','#fd5525','#d92965','#781955','#211442'][Math.floor(phase*10)]
      context.beginPath()
      for(let step=0;step<=384;step++){
        const longitude=step/384*Math.PI*2
        const undulation=.18*Math.sin(3*longitude+phase*5)+.065*Math.cos(6*longitude+phase*6)
        context.lineTo(step*width/384,height*(phase*1.45-.27+undulation))
      }
      context.lineTo(width,height);context.lineTo(0,height);context.fill()
    }
    const map=new T.CanvasTexture(canvas)
    map.colorSpace=T.SRGBColorSpace;map.wrapS=T.RepeatWrapping;map.anisotropy=4
    const radius=258*.3048,center=108*.3048,angle=Math.acos((4-center)/radius)
    const geometry=new T.SphereGeometry(radius,detail?144:72,detail?79:36,0,2*Math.PI,0,angle)
    packNormals(geometry)
    const screen=new T.MeshBasicMaterial({map}),clock={value:0}
    screen.onBeforeCompile=shader=>{
      shader.uniforms.showTime=clock
      shader.fragmentShader=`uniform float showTime;\n${shader.fragmentShader}`.replace('#include <map_fragment>',`
        float theta=(1.0-vMapUv.y)*${angle.toFixed(8)};
        float columnCount=max(1.0,floor(2378.0*sin(theta)+0.5));
        vec2 cell=vec2(vMapUv.x*columnCount,theta*379.0);
        vec2 spread=fwidth(vMapUv)*vec2(columnCount,${(angle*379).toFixed(6)});
        float resolution=1.0-smoothstep(0.14,0.91,max(spread.x,spread.y));
        float intensity=1.0-smoothstep(0.18,0.41,length(fract(cell)-0.5));
        float wave=6.2831853*vMapUv.x;
        vec2 coord=vec2(vMapUv.x+showTime*0.005,vMapUv.y+sin(wave*2.0+showTime*0.35)*0.036);
        vec3 show=texture2D(map,coord).rgb;
        vec3 signal=texture2D(map,vec2(vMapUv.x-showTime*0.008,vMapUv.y)).bgr;
        float fade=smoothstep(0.22,0.78,0.5+0.5*sin(showTime*0.185));
        diffuseColor.rgb=mix(show,signal,fade)*(1.15+resolution*(intensity*1.49-0.4));
        diffuseColor.rgb+=vec3(0.016,0.018,0.027)*(1.0-intensity)*resolution;`)
    }
    const mesh=new T.Mesh(geometry,screen)
    mesh.position.set(-1024,sample(2110).y+center,-773)
    scene.add(mesh)
    const update=scene.userData.update
    scene.userData.update=sim=>{
      update?.(sim)
      clock.value=sim.clock??0
    }
    const cleanup=scene.userData.dispose
    scene.userData.dispose=()=>{map.dispose();cleanup?.()}
    frame.makeTranslation(-1024,mesh.position.y-center,-773)
    const sections=detail?96:48
    for(let segment=0;segment<sections;segment++){
      const theta=segment*2*Math.PI/sections,span=2*73*Math.tan(Math.PI/sections)
      const ring=(offset,up,high,tint)=>box(Math.sin(theta)*offset,up,-Math.cos(theta)*offset,span+.13,high,2,tint,0,theta)
      ring(71.84,0,7.46,slate);ring(72.42,3.6,.87,white)
      ring(72.19,1.45,2.89,segment%4?0x526275:0x1c2935)
      ring(72.47,2.89,.18,segment%4?steel:white)
      if(detail){
        for(let bay=0;bay<3;bay++){
          const post=theta+(bay-1.5)*Math.PI*2/(3*sections)
          box(Math.sin(post)*73.24,1.4,-Math.cos(post)*73.24,.084,2.84,.108,steel,0,post)
        }
        if(segment%4===0){
          ring(74.12,2.67,.23,steel)
          ring(74.09,.043,.089,stone)
          for(const side of sides){
            const post=theta+side*.023
            box(Math.sin(post)*74.78,1.32,-Math.cos(post)*74.78,.122,2.63,.122,slate,0,post)
          }
        }
      }
    }
    roadside(2023,1,'SPHERE')
  }
  function galleryModule({index:phase,side,front,shift:forward,rows,span,first,last}){
    const depth=rows*.89,height=rows*.62+1.55
    box(side*(front+depth-.6),height*.5-1,forward,1.5,height+1.3,span,stone)
    box(side*(front+depth/2),height*.5-.06,forward,depth*1.218,1.43,span,steel,side*.607)
    box(side*(front+.26),.24,forward,.56,3.22,span,slate)
    box(side*(front+depth-.26),height+.21,forward,.22,1.54,span,white)
    for(let row=0;row<rows;row++){
      const edge=side*(front+row*.89+.41),up=1.36+row*.62
      box(edge,up,forward,.99,.64,span,phase%4===3?0x717677:0x95928a)
      box(edge,up+.466,forward+span*.422,.46,.296,span*.14,0xe1d182)
      if(detail&&row%2===0)box(edge,up+.916,forward+span*.344,.057,1.14,.066,steel)
    }
    const lane=forward+span*.344
    beam([side*(front+.12),2.79,lane],[side*(front+depth-.25),height+.84,lane],.071,white)
    for(const rail of [2.12,2.78])box(side*(front-.058),rail,forward,.073,.066,span,white)
    for(let post=-3;post<3;post++)box(side*(front-.058),2.25,forward+span*post/6,.077,1.15,.072,steel)
    if(last)box(side*(front-.058),2.25,forward+span/2,.077,1.15,.072,steel)
    for(const end of sides){
      if((end===-1&&!first)||(end===1&&!last))continue
      const border=forward+end*(span/2-.036)
      for(const level of [.56,1.13])beam([side*(front-.058),1.65+level,border],[side*(front+depth-.25),height+level-.29,border],.068,white)
      for(let row=1;row<rows;row+=2)box(side*(front+row*.89+.41),2.23+row*.62,border,.071,1.22,.071,steel)
    }
    return height
  }
  function foroSol(){
    for(const section of foroSolSections(path,detail)){
        const {station,side,span,front,index,shift,rows}=section
        if(section.first)site(station,0,0,true)
        const height=galleryModule(section)
        const top=height+6.2,edge=side*(front+rows*.89)
        box(edge,top-3.06,shift,.59,6.12,span,0x343a42)
        box(edge,top-.21,shift,.71,.42,span,0xc3232b)
        for(let level=0;level<2;level++)box(edge-side*.38,height+1.34+level*2.58,shift,.28,1.85,span-.38,0x566b75)
        if(index%4===1){
          box(edge,top+4.31,shift,.31,8.62,.31,steel)
          for(let lamp=0;lamp<4;lamp++)box(edge-side*.33,top+8.4,shift+(lamp-1.5)*1.08,.45,1.23,.93,white)
          flag(edge,top,shift+2)
        }
    }
    roadside(3242,1,'FORO SOL')
    roadside(3760,-1,'PERALTADA')
  }
  function sepang(){
    const hairpin=track.landmarks[14],opposite=hairpin.entry+hairpin.exit-track.length
    const span=Math.round(12/step)*step,panels=detail?12:6,arches=detail?8:4
    const vertices=[],faces=[],colors=[],pearl=new T.Color(0xfff8e8)
    function skin(surface,rows,columns){
      for(let row=0;row<=rows;row++)for(let column=0;column<=columns;column++){
        const [across,up,ahead]=surface(row/rows,column/columns),index=vertices.length/3
        position.set(across,up,-ahead).applyMatrix4(frame)
        vertices.push(position.x,position.y,position.z)
        const shade=.79+.18*Math.sin(Math.PI*column/columns)+.022*Math.cos(row*1.43)
        colors.push(pearl.r*shade,pearl.g*shade,pearl.b*shade)
        if(row&&column)faces.push(index-columns-2,index-columns-1,index,index-columns-2,index,index-1)
      }
    }
    site(0,-hairpin.radius)
    const base=sample(0).y,top=station=>16.9+Math.max(altitude(station),altitude(opposite-station))-base
    for(let index=-14;index<=14;index++){
      const station=index*span,level=top(station)
      box(0,level/2-2,station,16.86,level+1,span+.14,stone)
      box(0,level-2.47,station,17.21,3.61,span,0x486171)
      box(0,level-.61,station,17.56,.38,span+.22,white)
      for(const wing of sides){
        const entry=altitude(wing===1?station:opposite-station)+10.34-base
        box(wing*9.02,entry-.14,station,2.15,.28,span+.13,stone)
        box(wing*8.89,entry+.61,station,.085,1.24,span,steel)
        box(wing*8.89,entry+1.27,station,.19,.082,span,white)
        const roof=(reach,phase)=>{
          const along=station+(phase-.5)*span
          const height=top(along)+2.48-4.36*reach+Math.sin(reach*Math.PI)*.78+Math.sin(phase*Math.PI)*reach*3.13
          return [wing*(5.72+reach*19.47),height,along]
        }
        skin(roof,arches,panels)
        for(const phase of index===14?[0,.5,1]:[0,.5]){
          const root=roof(0,phase),foot=[wing*6.75,root[1]-3.61,root[2]]
          beam(foot,root,.35,white)
          beam(foot,roof(.75,phase),.21,steel)
          for(let arc=0;arc<arches;arc++)beam(roof(arc/arches,phase),roof((arc+1)/arches,phase),phase===.5?.12:.2,white)
        }
        for(const phase of [0,.5])beam(roof(0,phase),roof(0,phase+.5),.182,white)
        for(let edge=0;edge<panels;edge++)beam(roof(1,edge/panels),roof(1,(edge+1)/panels),.195,steel)
        for(let pane=-3;pane<=(index===14?3:2);pane++)box(wing*8.65,level-2.47,station+pane*span/6,.15,3.63,.11,white)
        box(wing*8.72,level-4.25,station,.2,.38,span+.05,0x08726f)
      }
    }
    const end=-14.5*span,level=top(end)
    box(0,level-2.45,end-.092,13.64,2.96,.189,steel)
    sign(0,level-2.45,end-.21,13.4,2.73,'SEPANG','#095350')
    const center=end-27
    box(0,level/2,center,3.27,level+5.72,3.27,stone)
    for(let rib=0;rib<16;rib++){
      const roof=(reach,phase)=>{
        const angle=(rib+phase)*Math.PI/8,radius=1.57+23.26*reach
        return [radius*Math.cos(angle),level+6.15-8.31*reach+2.1*reach*Math.sin(phase*Math.PI),center+radius*Math.sin(angle)]
      }
      skin(roof,4,panels)
      beam(roof(0,0),roof(1,0),.3,white)
      beam([0,level-6.48,center],roof(.72,0),.25,steel)
      for(let segment=0;segment<panels;segment++)beam(roof(1,segment/panels),roof(1,(segment+1)/panels),.193,white)
    }
    box(0,level+3.42,center,3.55,5.84,3.55,0x08726f)
    const fabric=new T.BufferGeometry()
    fabric.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    fabric.setAttribute('color',packedColors(colors))
    fabric.setIndex(faces);fabric.computeVertexNormals()
    packNormals(fabric)
    const mesh=new T.Mesh(fabric,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:settings.wet?.47:.77}))
    mesh.castShadow=detail;mesh.receiveShadow=true;scene.add(mesh)
    roadside(hairpin.entry-71,1,'MALAYSIA')
  }
  if(track.id==='IT'){
    clock()
    footbridge(1611,'AUTODROMO   •   MONZA')
    banking()
    footbridge(4389,'MONZA     /     ALBORETO')
    for(const [distance,side,name] of [[894,-1,'BIASSONO'],[2751,1,'SERRAGLIO'],[3287,1,'ASCARI']])roadside(distance,side,name)
    for(const turn of track.landmarks.filter(mark=>mark.turn===6||mark.turn===7)){
      monzaPanel(sample(turn.entry+18),sample(turn.entry-49),-1,`LESMO    ${turn.turn-5}`,true)
    }
    const panels=flush()
    panels.name='monza-cantilevers'
    scene.userData.fitMonzaStairs=surface=>{
      fitMonzaPanels(surface,panels)
      fitBankingPiers(surface)
      monzaStairs(surface)
    }
  }else if(track.id==='IT2'){
    imola()
  }else if(track.id==='DE'){
    ringRacer()
  }else if(track.id==='DE2'){
    nurburg()
    footbridge(18210,'NÜRBURGRING    /    NORDSCHLEIFE')
  }else if(track.id==='BE'){
    chalet()
    footbridge(1387,'KEMMEL    /    SPA')
    spaFacilities()
    addSpaEnduranceDetails(scene,path,settings,{frame,box,beam,sign,flush,batch})
  }else if(track.id==='JP'){
    crossing()
    wheel()
  }else if(track.id==='FR'){
    arch()
    for(const [distance,side,name] of [[3090,-1,'HUNAUDIÈRES'],[6740,-1,'MULSANNE'],[9490,-1,'ARNAGE'],[11630,-1,'PORSCHE']])roadside(distance,side,name)
  }else if(track.id==='MC'){
    sainteDevote()
    tunnel()
  }else if(track.id==='AT'){
    hillside()
  }else if(track.id==='GB'){
    wing()
  }else if(track.id==='US'){
    observation()
  }else if(track.id==='BH'){
    desertTower()
  }else if(track.id==='AZ'){
    fortress()
  }else if(track.id==='SG'){
    sheares()
    anderson()
    singaporeFlyer()
  }else if(track.id==='AE'){
    marinaHotel()
  }else if(track.id==='SA'){
    floatingMosque()
  }else if(track.id==='US2'){
    miamiStadium()
    turnpike()
  }else if(track.id==='US3'){
    sphere()
  }else if(track.id==='US9'){
    montereyCrossings()
  }else if(track.id==='MY'){
    sepang()
  }else if(track.id==='MX'){
    foroSol()
  }else if(track.id==='CA'){
    const edge=site(1740)+4.5
    for(const side of sides){
      box(side*edge,1.12,0,2.4,10.8,14.3,stone)
      box(side*edge,5.66,0,3.6,1.36,15.2,stone)
      for(let index=-6;index<=6;index++)box(side*(edge-1.23),2.8,index*1.12,0.12,5.7,0.087,slate)
      fence(-47,47,7.93,side*7.2,2.7,steel)
    }
    for(let beamIndex=-4;beamIndex<=4;beamIndex++)box(0,6.76,beamIndex*1.71,94,0.91,0.58,steel)
    box(0,7.52,0,94,0.88,14.9,stone)
    box(0,7.27,-7.49,2*edge+1,1.92,0.21,red)
    sign(0,7.27,-7.63,2*edge+1,1.92,'MONTRÉAL   •   CANADA','#c62236')
    const hairpin=track.landmarks[9],final=track.landmarks[13]
    roadside(hairpin.entry-172,-1,'ÉPINGLE')
    roadside(final.entry-94,1,'MUR DES CHAMPIONS')
    for(let index=0;index<7;index++){
      const tint=index%2?'#bc1c33':'#f3f1e9',ink=index%2?'#f3f1e9':'#bc1c33'
      const station=final.exit+21+index*9.34
      boards.push({station,width:9.29,height:.89,title:index%2?'MUR DES CHAMPIONS':'BIENVENUE AU QUÉBEC',base:tint,color:ink})
    }
  }else if(track.id==='BR'){
    footbridge(867,'INTERLAGOS   /   SÃO PAULO')
    for(let index=0;index<12;index++){
      const edge=site(209+index*7,0,0,true)+2.62
      flag(edge,2.15,0)
    }
    roadside(147,1,'S DO SENNA')
    roadside(2960,1,'JUNÇÃO')
  }
  flush()
  hoistFlags()
  if(!boards.length)return
  const atlas=document.createElement('canvas'),rowHeight=96
  const enamel=track.id==='IT'&&detail
  const artwork=new Map()
  for(const [index,board] of boards.entries()){
    const {title,width,height,base,color}=board
    const key=enamel?index:JSON.stringify([title,width,height,base,color])
    if(!artwork.has(key)){
      board.top=artwork.size*rowHeight
      artwork.set(key,board)
    }else board.top=artwork.get(key).top
  }
  atlas.width=1024
  atlas.height=rowHeight*artwork.size
  const context=atlas.getContext('2d'),vertices=[],uv=[],indices=[]
  function enamelTrim(top,width,height,index){
    const random=generator(1922+index*173),panes=Math.max(1,Math.round(width/2.71))
    const horizontal=atlas.width/width,vertical=(rowHeight-8)/height
    const margin=.084*horizontal
    context.save()
    context.translate(0,top+4)
    const sheen=context.createLinearGradient(0,0,0,rowHeight-8)
    sheen.addColorStop(0,'rgba(0,0,0,.21)')
    sheen.addColorStop(.12,'rgba(211,242,255,.083)')
    sheen.addColorStop(.61,'rgba(255,255,255,.012)')
    sheen.addColorStop(.97,'rgba(5,10,21,.12)')
    sheen.addColorStop(1,'rgba(255,255,255,.22)')
    context.fillStyle=sheen
    context.fillRect(0,0,atlas.width,rowHeight-8)
    for(let panel=0;panel<panes;panel++){
      const start=atlas.width*panel/panes,end=atlas.width*(panel+1)/panes
      if(panel){
        context.fillStyle='rgba(0,0,0,.32)'
        context.fillRect(start-.009*horizontal,0,.009*horizontal,rowHeight-8)
        context.fillStyle='rgba(255,255,255,.2)'
        context.fillRect(start,0,.009*horizontal,rowHeight-8)
      }
      for(const across of [start+margin,end-margin]){
        const length=vertical*(.19+random()*.38)
        const drip=context.createLinearGradient(0,0,0,length)
        drip.addColorStop(0,settings.wet?'rgba(0,6,14,.26)':'rgba(16,9,3,.15)')
        drip.addColorStop(1,'rgba(0,0,0,0)')
        context.fillStyle=drip
        context.fillRect(across-.027*horizontal,0,.048*horizontal,length)
        for(const up of [.071*vertical,rowHeight-8-.071*vertical]){
          for(const [shift,radius,color] of [[.009,.028,'#142228'],[-.005,.021,'#a6ada8'],[0,.009,'#394347']]){
            context.fillStyle=color
            context.beginPath()
            context.ellipse(across,up+shift*vertical,radius*horizontal,radius*vertical,0,0,2*Math.PI)
            context.fill()
          }
        }
      }
    }
    context.restore()
  }
  for(const {title,width,height,base,color,top} of artwork.values()){
    context.fillStyle=base
    context.fillRect(0,top,atlas.width,rowHeight)
    context.fillStyle=color
    context.textAlign='center'
    context.textBaseline='middle'
    context.font='900 68px Arial, sans-serif'
    const stretch=Math.min(920/context.measureText(title).width,atlas.width*height/(rowHeight*width)*1.17)
    context.save()
    context.translate(atlas.width/2,top+rowHeight*0.54)
    context.scale(stretch,1)
    context.fillText(title,0,0)
    context.restore()
    if(enamel)enamelTrim(top,width,height,top/rowHeight)
  }
  boards.forEach(({matrix,width,height,station,top})=>{
    const first=vertices.length/3
    if(station!==undefined){
      const start=station-width/2,end=station+width/2,rows=[start]
      for(let row=Math.floor(start/step)+1;row*step<end;row++)rows.push(row*step)
      rows.push(end)
      const face=point=>{
        const lateral=point.width+5.52-point.railInsetRight-.011
        return new T.Vector3(point.x+lateral*point.rx,point.y-lateral*point.bank+.53,point.z+lateral*point.rz)
      }
      for(const [row,distance] of rows.entries()){
        const segment=Math.floor(distance/step)
        const center=face(get(segment)).lerp(face(get(segment+1)),distance/step-segment)
        for(const up of sides){
          vertices.push(center.x,center.y+up*height/2,center.z)
          uv.push((end-distance)/width,1-(top+(up<0?rowHeight-4:4))/atlas.height)
        }
        const baseIndex=first+2*row
        if(row)indices.push(baseIndex,baseIndex-2,baseIndex+1,baseIndex+1,baseIndex-2,baseIndex-1)
      }
      return
    }
    for(const up of sides)for(const edge of sides){
      position.set(edge*width/2,up*height/2,0).applyMatrix4(matrix)
      vertices.push(...position.toArray())
      uv.push(edge<0?0:1,1-(top+(up<0?rowHeight-4:4))/atlas.height)
    }
    indices.push(first,first+1,first+2,first+2,first+1,first+3)
  })
  const map=new T.CanvasTexture(atlas),panels=new T.BufferGeometry()
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  panels.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  panels.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  panels.setIndex(indices)
  const finish=enamel?new T.MeshStandardMaterial({map,roughness:settings.wet?.38:.61,metalness:.045,
    emissive:0xffffff,emissiveMap:map,emissiveIntensity:.27,envMapIntensity:settings.wet?.47:.31}):new T.MeshBasicMaterial({map})
  if(enamel){panels.computeVertexNormals();luminousPrint(finish)}
  const signs=new T.Mesh(panels,finish)
  if(track.id==='IT'){
    signs.name='monza-signs'
    signs.receiveShadow=enamel
  }
  scene.add(signs)
  const cleanup=scene.userData.dispose
  scene.userData.dispose=()=>{map.dispose();cleanup?.()}
}

function eifelSlabs(scene,path,settings){
  const {track,get,step}=path,random=generator(29475),positions=[],uv=[],indices=[]
  const surface=document.createElement('canvas')
  surface.width=1024;surface.height=2048
  const context=surface.getContext('2d'),palette=['#928e85','#8e8c83','#97938a','#99968b','#938d84']
  const stripe=(across,up,width,length,paint)=>{context.fillStyle=paint;context.fillRect(across,up,width,length)}
  for(let section=0;section<8;section++){
    const start=section*256
    stripe(0,start,1024,256,palette[Math.floor(random()*palette.length)])
    for(let band=0;band<256;band++){
      stripe(0,start+band,1024,1,band%2?'#201b1506':'#ffffec07')
      if(random()<.008)stripe(0,start+band,1024,2,'#382e2518')
    }
    stripe(0,start,1024,13,'#443a3645');stripe(0,start,1024,6,'#373430')
    stripe(0,start+7,1024,2,'#eff0df74')
    for(let crack=0;crack<4;crack++){
      const sign=crack%2?1:-1
      let across=sign>0?0:1024,along=start+random()*211
      context.beginPath();context.moveTo(across,along)
      for(let split=0;split<13;split++){
        across+=sign*random()*29;along+=(random()-.49)*26
        context.lineTo(across,along)
      }
      context.strokeStyle='#40382f89';context.lineWidth=.8+random()*2.4;context.stroke()
    }
    const seam=495+random()*7
    stripe(seam,start,12,256,'#20232255');stripe(seam+3,start,5,256,'#3e3937ae')
    stripe(seam+9,start,2,256,'#ffffff4f')
  }
  for(const center of [294,682]){
    const rubber=context.createLinearGradient(center-151,0,center+151,0)
    for(const [stop,shade] of [[0,'#14181b00'],[.33,'#11121733'],[.5,'#11121751'],[.74,'#1112172a'],[1,'#14181b00']])rubber.addColorStop(stop,shade)
    stripe(center-151,0,302,2048,rubber)
    for(let streak=0;streak<170;streak++)stripe(center+(random()-.5)*198,random()*2048,1+random()*5,18+random()*428,'#1817160b')
  }
  for(const edge of [0,1003])stripe(edge,0,21,2048,'#453f356d')
  for(let speck=0;speck<87000;speck++)stripe(random()*1024,random()*2048,random()*5,1+random()*2,speck%2?'#eae3d02b':'#16161626')
  const map=new T.CanvasTexture(surface)
  map.wrapT=T.RepeatWrapping;map.anisotropy=8;map.colorSpace=T.SRGBColorSpace
  function clip(vertices,limit,sign){
    const kept=[]
    let previous=vertices.at(-1)
    for(const next of vertices){
      const entering=sign*(next[3]-limit)>=0
      if(entering!==(sign*(previous[3]-limit)>=0)){
        const phase=(limit-previous[3])/(next[3]-previous[3])
        kept.push(previous.map((value,index)=>value+(next[index]-value)*phase))
      }
      if(entering)kept.push(next)
      previous=next
    }
    return kept
  }
  function tile(triangle){
    const cropped=clip(clip(triangle,0,1),1,-1),first=positions.length/3
    for(const [east,up,south,across,along] of cropped){
      positions.push(east,up,south);uv.push(across,along)
    }
    for(let index=2;index<cropped.length;index++)indices.push(first,first+index-1,first+index)
  }
  for(const [name,length] of [['Karussell',114],['Kleines Karussell',76]]){
    const center=track.landmarks.find(mark=>mark.name===name).distance
    const start=Math.round((center-length/2)/step),end=Math.round((center+length/2)/step)
    let previous
    for(let index=start;index<=end;index++){
      const point=get(index),margin=Math.min(1,(index-start+1)/4,(end-index+1)/4)
      const frame=sides.map(side=>{
        const lateral=side*point.width
        const across=(lateral+point.width-.54)/((point.width+.08)*(.77+.23*margin))
        return [point.x+point.rx*lateral,point.y-point.bank*lateral,point.z+point.rz*lateral,across,(index-start)/8]
      })
      if(previous){
        tile([previous[0],previous[1],frame[0]])
        tile([previous[1],frame[1],frame[0]])
      }
      previous=frame
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices);geometry.computeVertexNormals()
  const material=new T.MeshLambertMaterial({map,transparent:true,opacity:settings.wet?.48:.76,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
  const overlay=new T.Mesh(geometry,material)
  overlay.receiveShadow=true;overlay.renderOrder=-2;scene.add(overlay)
  const cleanup=scene.userData.dispose
  scene.userData.dispose=()=>{map.dispose();cleanup?.()}
}

function courseDetails(scene,path,settings){
  const {track,get,step,count}=path
  const vertices=[],colors=[],indices=[],paint=new T.Color()
  const closeMarks=new Map()
  let detailIndices
  function panel(index,side,from,to,left,right,level,tint,shade=1){
    const first=vertices.length/3,point=get(index),next=get(index+1)
    paint.set(tint).multiplyScalar(shade*65535)
    const red=Math.round(paint.r),green=Math.round(paint.g),blue=Math.round(paint.b)
    const edge=(progress,lateral)=>{
      const firstEdge=side*(point.width+lateral),lastEdge=side*(next.width+lateral)
      const east=T.MathUtils.lerp(point.x+point.rx*firstEdge,next.x+next.rx*lastEdge,progress)
      const up=T.MathUtils.lerp(point.y-point.bank*firstEdge,next.y-next.bank*lastEdge,progress)
      const south=T.MathUtils.lerp(point.z+point.rz*firstEdge,next.z+next.rz*lastEdge,progress)
      const lift=typeof level==='function'?level(progress,lateral===left,east,up,south):level
      vertices.push(east,up+lift,south)
      colors.push(red,green,blue)
    }
    edge(from,left);edge(from,right);edge(to,left);edge(to,right)
    const triangles=detailIndices??indices
    triangles.push(first,first+1,first+2,first+2,first+1,first+3)
  }
  if(track.id==='IT'){
    const turns=new Map(track.landmarks.map(mark=>[mark.turn,mark]))
    const runoff=kerbZones.IT.map(zone=>{
      const bend=turns.get(zone.turn)
      return {side:zone.side,start:bend.distance+zone.start,end:bend.exit+zone.exit,green:zone.green}
    })
    const ray=new T.Ray(new T.Vector3(),new T.Vector3(0,-1,0)),hit=new T.Vector3()
    const start=new T.Vector3(),end=new T.Vector3()
    function edgePoint(target,point,side,delta,height){
      const offset=side*(point.width+delta)
      target.set(point.x+offset*point.rx,point.y-offset*point.bank+height,point.z+offset*point.rz)
    }
    const first=new T.Vector3(),second=new T.Vector3(),third=new T.Vector3(),last=new T.Vector3()
    function wearHeight(index,zone){
      const from=Math.max(0,zone.start/step-index),to=Math.min(1,zone.end/step-index)
      const edge=(delta,near,far)=>{
        edgePoint(start,get(index),zone.side,delta,0)
        edgePoint(end,get(index+1),zone.side,delta,0)
        near.lerpVectors(start,end,from)
        far.lerpVectors(start,end,to)
      }
      edge(1.05,first,third)
      edge(zone.green,second,last)
      return (progress,inside,east,up,south)=>{
        if(progress<from||progress>to)return .006
        ray.origin.set(east,up+1,south)
        if(ray.intersectTriangle(first,second,third,false,hit)||ray.intersectTriangle(second,last,third,false,hit))return hit.y-up+.009
        return .009
      }
    }
    const divisions=kerbDivisions(track,settings.quality),[edge,base]=kerbProfile[1],[crest,peak]=kerbProfile[2]
    const wear=generator(73651),polish=generator(98172)
    const rises=Array.from({length:divisions+1},(_,row)=>Math.sin(row*Math.PI*2/divisions)*.008)
    // Each strip is sampled immediately, so the next strip can reuse both columns.
    const lower=rises.map(()=>new T.Vector3()),upper=rises.map(()=>new T.Vector3())
    function shoulder(index,side){
      const column=(points,delta,height)=>{
        edgePoint(start,get(index),side,delta,height)
        edgePoint(end,get(index+1),side,delta,height)
        for(let row=0;row<=divisions;row++){
          points[row].lerpVectors(start,end,row/divisions)
          points[row].y+=rises[row]
        }
      }
      column(lower,edge,base)
      column(upper,crest,peak)
      return (progress,inside,east,up,south)=>{
        const slot=Math.min(divisions-1,Math.floor(progress*divisions))
        ray.origin.set(east,up+1,south)
        if(ray.intersectTriangle(lower[slot],upper[slot],lower[slot+1],false,hit)||ray.intersectTriangle(upper[slot],upper[slot+1],lower[slot+1],false,hit))return hit.y-up+.003
        return peak+T.MathUtils.lerp(rises[slot],rises[slot+1],progress*divisions-slot)+.003
      }
    }
    const zones=[[1,2,35,56],[4,5,37,62],[6,6,25,37],[7,7,32,49],[8,10,54,62],[11,11,53,39]].map(([start,end,lead,tail])=>[turns.get(start).entry-lead,turns.get(end).exit+tail])
    for(let index=0;index<count;index++){
      const distance=index*step
      if(!zones.some(([from,to])=>distance>=from&&distance<=to))continue
      const curve=get(index).curve,load=T.MathUtils.smoothstep(Math.abs(curve),.0016,.013)
      for(const side of sides){
        const contact=load*(curve*side>0?1:.24)
        const stress=contact*(.78+.22*Math.sin(distance*.22+side))
        panel(index,side,0,1,-.114,-.032,.021,0x1265bc,1-.34*stress)
        if(Math.abs(curve)<.0016)continue
        const raised=runoff.find(zone=>zone.side===side&&distance+step>zone.start&&distance<zone.end)
        const strip=(from,to)=>panel(index,side,from,to,1.1,1.46,.003,0x167841,1-.27*stress)
        if(!raised)strip(0,1)
        else{
          if(raised.start>distance)strip(0,(raised.start-distance)/step)
          if(raised.end<distance+step)strip((raised.end-distance)/step,1)
        }
        if(settings.quality>.8){
          const tile=Math.floor(index/48)
          if(!closeMarks.has(tile))closeMarks.set(tile,[])
          detailIndices=closeMarks.get(tile)
          const grooveHeight=shoulder(index,side)
          for(let ridge=0;ridge<6;ridge++){
            const from=(ridge+.19)/6,to=from+.019
            panel(index,side,from,to,.67,crest,grooveHeight,0x625f52,(.94+.13*wear())*(1-.39*stress))
          }
          if(stress>.238){
            for(let section=0;section<divisions;section++){
              if(polish()>stress*.76)continue
              const start=(section+.06+polish()*.13)/divisions,finish=(section+.76+polish()*.18)/divisions
              const center=.21+polish()*.38,width=.017+polish()*.052
              panel(index,side,start,finish,center-width,center,grooveHeight,0x484848,.9-.39*stress)
            }
            const level=raised?wearHeight(index,raised):.006
            for(const end of sides){
              const center=end<0?.07:.32,span=.026+wear()*.041
              const dark=1-(.5+.37*wear())*stress
              panel(index,side,.07+wear()*.211,.59+wear()*.333,1.1+center-span,1.1+center,level,0x214837,dark)
            }
          }
          detailIndices=null
        }
      }
    }
  }else if(track.id==='IT2'){
    const bands=[0x108456,0xf1f0e8,0xc72935]
    const zones=track.landmarks.filter(mark=>[2,3,4,7,11,12,13,14,15,17,18].includes(mark.turn))
    for(let index=0;index<count;index++){
      const distance=index*step,row=get(index)
      if(Math.abs(row.curve)<.0018||!zones.some(mark=>distance>=mark.entry&&distance<=mark.exit))continue
      const side=-Math.sign(row.curve)
      for(let band=0;band<bands.length;band++)panel(index,side,0,1,1.02+band*.17,1.19+band*.17,.009,bands[band])
      if(settings.quality>.8)for(let groove=0;groove<5;groove++){
        panel(index,side,groove/5,groove/5+.028,1.54,1.74,.009,0x57534c)
      }
    }
  }else if(track.id==='DE2'){
    return eifelSlabs(scene,path,settings)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.setAttribute('color',new T.Uint16BufferAttribute(colors,3,true))
  const distant=indices.length
  for(const parts of closeMarks.values())indices.push(...parts)
  geometry.setIndex(indices);geometry.computeVertexNormals()
  packNormals(geometry)
  const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,opacity:settings.wet?.47:.81,depthWrite:false})
  const mesh=new T.Mesh(geometry,material)
  if(track.id==='IT')mesh.name='monza-course-markings'
  mesh.receiveShadow=true
  scene.add(mesh)
  if(closeMarks.size){
    const tiles=[],update=scene.userData.update,positions=geometry.attributes.position
    const corner=new T.Vector3()
    geometry.setDrawRange(0,distant)
    let offset=distant
    for(const [tile,parts] of closeMarks){
      const bounds=new T.Box3(),strip=new T.BufferGeometry()
      strip.setIndex(geometry.index)
      strip.setDrawRange(offset,parts.length)
      offset+=parts.length
      for(const name of ['position','normal','color'])strip.setAttribute(name,geometry.attributes[name])
      for(const index of parts)bounds.expandByPoint(corner.fromBufferAttribute(positions,index))
      strip.boundingSphere=bounds.getBoundingSphere(new T.Sphere())
      const local=new T.Mesh(strip,material)
      local.name=`monza-kerb-wear-${tile}`;local.receiveShadow=true;local.renderOrder=1
      scene.add(local)
      tiles.push({local,bounds})
    }
    const observer=new T.Vector3(),nearest=new T.Vector3()
    scene.userData.update=sim=>{
      update?.(sim)
      observer.set(sim.x,sim.y??0,sim.z)
      for(const {local,bounds} of tiles){
        bounds.clampPoint(observer,nearest)
        local.visible=nearest.distanceToSquared(observer)<(local.visible?146**2:128**2)
      }
    }
  }
}
