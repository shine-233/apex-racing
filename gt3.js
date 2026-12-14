import * as T from 'three'
import {beginSteering,carbonPanels,coachTools,honeycomb,mirrorMount,roadScreen,sillTray,socketScrew,windscreenArms} from './coachkit.js'
import {bell,cabinDepth,clamp,ease,hood,mix,rearJoint,rearPost,section,stations,widthAt} from './gt3-profile.js'

const tau=2*Math.PI
const vec=point=>new T.Vector3(...point)
const offset=([east,up,south],right=0,rise=0,back=0)=>[east+right,up+rise,south+back]
const interpolate=(start,end,ratio)=>start.map((value,index)=>mix(value,end[index],ratio))
const steps=(count,fn)=>Array.from({length:count+1},(_,index)=>fn(index/count))

const cabinStations=[
  [-1.041,0.727,0.721],[-0.862,0.841,0.695],[-0.647,0.988,0.661],
  [-0.388,1.149,0.612],[-0.190,1.238,0.574],[0.062,1.281,0.554],
  [0.360,1.293,0.549],[0.634,1.272,0.551],[0.886,1.222,0.558],
  [1.182,1.124,0.573],[1.459,1.003,0.584],[1.732,0.894,0.572],
  [1.956,0.826,0.540]
]
const bumperSweep=(depth,ratio)=>{
  const nose=ease((-depth-1.68)/0.542),tail=ease((depth-1.715)/0.553)
  return (0.112*nose-0.103*tail)*ratio**2+(0.066*nose-0.046*tail)*ratio**8
}
const top=(side,depth,ratio,rise=0)=>[side*widthAt(depth)*ratio,hood(depth,ratio)+rise,depth+bumperSweep(depth,ratio)]

const cap=(side,depth,east,rise=0)=>top(side,depth,east/widthAt(depth),rise)
export {top as gt3Top,cap as gt3Cap}

export function gt3Outlets({side,touring,low,patch,line,black,voidMat,graphite}){
  if(touring){
    const outlet=(along,across,rise=0)=>cap(side,-1.867+0.154*along+0.024*across**2,0.036+0.351*across-0.022*along,rise+0.005)
    patch(voidMat,14,30,outlet)
    for(const edge of [0,1]){
      line(graphite,steps(24,across=>outlet(edge,across,0.005)),0.007,26)
      line(graphite,steps(12,along=>outlet(along,edge,0.005)),0.007,14)
    }
    if(!low)for(let rib=1;rib<14;rib++)line(graphite,steps(9,along=>outlet(along,rib/14,0.004)),0.003,11)
    return
  }
  const bonnet=(along,across,rise=0)=>{
    const depth=mix(-1.858,-1.304,along)+0.041*across
    const lateral=mix(0.061+0.034*along,0.326+0.118*along,across)
    return cap(side,depth,lateral,rise+0.003)
  }
  patch(black,21,12,bonnet)
  patch(voidMat,12,7,(along,across)=>bonnet(0.053+along*0.664,0.07+across*0.839,0.004))
  for(const edge of [0,1]){
    line(graphite,steps(13,along=>bonnet(along,edge,0.012+0.016*along)),0.011,19)
    line(graphite,steps(9,across=>bonnet(edge,across,0.011)),0.01,13)
  }
  patch(graphite,11,5,(across,ratio)=>bonnet(mix(0.641,0.927,ratio),across,0.006+0.046*Math.sin(Math.PI*ratio*0.76)))
  patch(graphite,20,7,(along,ratio)=>bonnet(0.042+0.92*along,0.032+ratio*0.064,0.016+0.081*ratio*Math.sin(Math.PI*along)**0.79))
  line(black,steps(13,across=>bonnet(0.675,across,0.021)),0.012,15)
  if(!low)for(let rib=0;rib<8;rib++)line(graphite,steps(8,along=>bonnet(mix(0.08,0.651,along),0.1+rib*0.116,0.007)),0.002,9)
  const extract=(along,ratio,height=0)=>cap(side,mix(-1.423,-1.034,along)+0.031*ratio,mix(0.687,0.858,ratio)+0.012*Math.sin(along*Math.PI),0.005+height)
  patch(voidMat,15,8,extract)
  for(let slot=0;slot<3;slot++)patch(graphite,13,6,(across,rise)=>extract(0.036+slot*0.319+0.196*rise,across,0.009+rise*0.036))
}

export function gt3({parent,car,paint,black,glass,silver,red,white,radius=0.353,low}){
  const fixedWing=car.id===61,touring=car.id===60||fixedWing
  const chassis=parent.children.find(mesh=>mesh.geometry?.type==='BoxGeometry'&&mesh.geometry.parameters.depth>4)
  const frontInside=0.465
  if(chassis){chassis.scale.z=0.906;chassis.scale.x=2*frontInside*(touring?car.width/1.90:1)/chassis.geometry.parameters.width;chassis.position.y=0.127}
  const startIndex=parent.children.length
  const floor=0.108,front=stations[0][0],rear=stations.at(-1)[0],axle=car.base/2
  const frontRadius=car.wheels?.[0]?.[2]??radius,rearRadius=car.wheels?.[1]?.[2]??0.36
  const arch=frontRadius+0.034,rearArch=rearRadius+0.034
  const doorStart=-axle+arch,doorEnd=axle-rearArch
  const steel=(color,metalness,roughness)=>new T.MeshStandardMaterial({color,metalness,roughness,side:T.DoubleSide})
  const graphite=steel(0x22252c,0.39,0.29),voidMat=steel(0x05070a,0.05,0.86),lens=steel(0x152029,0.52,0.105)
  graphite.userData.trimScuffs=true
  voidMat.userData.panelFollower=true
  const lipstick=steel(0xc8091d,0.22,0.265),aluminum=steel(0x69717a,0.74,0.24)
  const doorFilm=touring?null:lipstick.clone()
  if(doorFilm)doorFilm.userData.panelFilm=true
  const amber=new T.MeshBasicMaterial({color:0xf79f23,side:T.DoubleSide})
  const clearLens=steel(0xc0d3e0,0.46,0.094)
  clearLens.userData.lampCover=low?'front':'both'
  clearLens.transparent=true;clearLens.opacity=0.275;clearLens.depthWrite=false;clearLens.forceSinglePass=true
  if(!low){
    glass.color.set(0x233443)
    glass.metalness=0.42;glass.roughness=0.089
    glass.transparent=true;glass.opacity=0.43;glass.depthWrite=false;glass.forceSinglePass=true
  }
  const make=(geometry,material)=>{
    const mesh=new T.Mesh(geometry,material);parent.add(mesh);return mesh
  }
  function patch(material,cols,rows,point){
    const wide=low?Math.max(1,Math.round(cols*0.36)):cols,tall=low?Math.max(1,Math.round(rows*0.36)):rows
    const vertices=new Float32Array((wide+1)*(tall+1)*3),indices=[]
    for(let row=0;row<=tall;row++)for(let col=0;col<=wide;col++){
      const index=row*(wide+1)+col
      vertices.set(point(col/wide,row/tall),3*index)
      if(!row||!col)continue
      const prev=index-wide-1
      indices.push(prev-1,prev,index,index,index-1,prev-1)
    }
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.BufferAttribute(vertices,3));geometry.setIndex(indices);geometry.computeVertexNormals()
    return make(geometry,material)
  }
  function line(material,coords,size,resolution=16){
    const path=coords.length===2?new T.LineCurve3(vec(coords[0]),vec(coords[1])):new T.CatmullRomCurve3(coords.map(vec))
    const count=coords.length===2?1:low?Math.max(3,Math.ceil(resolution/3)):resolution
    return make(new T.TubeGeometry(path,count,size,low?4:size<0.005?5:8,false),material)
  }
  const oval=(material,position,size)=>{
    const small=Math.max(...size)<=.008
    const ball=make(new T.SphereGeometry(1,low?10:small?16:24,low?6:small?8:14),material)
    ball.position.set(...position);ball.scale.set(...size);return ball
  }
  const fastener=socketScrew(patch,aluminum,graphite,black)
  function slab(material,position,size){
    const mesh=make(new T.BoxGeometry(...size),material);mesh.position.set(...position);return mesh
  }
  function letterwork(material,origin,scale,along,vertical,normal,conform=false){
    const outlines=[
      [[6,6],[1.1,6],[0.35,5.75],[0,5.08],[0,0.95],[0.27,0.31],[1.04,0],[5.93,0],[5.93,3.52],[2.92,3.52],[2.92,2.46],[4.41,2.46],[4.41,1.15],[1.55,1.15],[1.55,4.84],[6,4.84]],
      [[6.48,6],[12.17,6],[12.17,4.84],[10.05,4.84],[10.05,0],[8.51,0],[8.51,4.84],[6.48,4.84]],
      [[12.64,6],[17.41,6],[18.1,5.7],[18.34,5.06],[18.34,3.66],[17.79,3.06],[18.34,2.49],[18.34,0.96],[18.1,0.34],[17.43,0],[12.41,0],[12.41,1.15],[16.86,1.15],[16.86,2.46],[13.48,2.46],[13.48,3.55],[16.86,3.55],[16.86,4.84],[12.64,4.84]],
      [[19.84,0],[19.84,6],[24.97,6],[25.6,5.7],[25.85,5.04],[25.85,3.33],[25.55,2.73],[24.89,2.44],[24.11,2.44],[26.1,0],[24.23,0],[22.3,2.44],[21.78,2.44],[21.78,3.5],[24.33,3.5],[24.33,4.84],[21.33,4.84],[21.33,0]],
      [[32.29,6],[27.51,6],[26.8,5.69],[26.5,5.02],[26.5,3.48],[26.77,2.82],[27.43,2.46],[30.82,2.46],[30.82,1.15],[26.47,1.15],[26.47,0],[31.37,0],[32.02,0.31],[32.32,1.01],[32.32,2.49],[32.06,3.16],[31.37,3.52],[27.97,3.52],[27.97,4.84],[32.29,4.84]]
    ]
    for(const outline of touring?outlines.slice(0,3):outlines){
      const shape=new T.Shape(outline.map(([across,up])=>new T.Vector2(across-(touring?9.17:16.14)+(up-3)*0.296,up-3)))
      const geometry=new T.ShapeGeometry(shape)
      if(conform){
        const points=Array.from(geometry.attributes.position.array),indices=[],splits=new Map()
        const edgeLength=(first,second)=>Math.hypot(points[first*3]-points[second*3],points[first*3+1]-points[second*3+1])*scale
        const divide=(first,second,third)=>{
          const lengths=[edgeLength(first,second),edgeLength(second,third),edgeLength(third,first)]
          const longest=Math.max(...lengths)
          if(longest<=0.014){indices.push(first,second,third);return}
          if(longest===lengths[1])[first,second,third]=[second,third,first]
          else if(longest===lengths[2])[first,second,third]=[third,first,second]
          const key=Math.min(first,second)+'/'+Math.max(first,second)
          if(!splits.has(key)){
            splits.set(key,points.length/3)
            points.push((points[first*3]+points[second*3])/2,(points[first*3+1]+points[second*3+1])/2,0)
          }
          const midpoint=splits.get(key)
          divide(first,midpoint,third);divide(midpoint,second,third)
        }
        const triangles=geometry.index.array
        for(let offset=0;offset<triangles.length;offset+=3)divide(triangles[offset],triangles[offset+1],triangles[offset+2])
        geometry.setIndex(indices)
        geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
        geometry.deleteAttribute('uv');geometry.deleteAttribute('normal')
      }
      const positions=geometry.attributes.position
      for(let index=0;index<positions.count;index++){
        const point=origin.map((value,axis)=>value+scale*(positions.getX(index)*along[axis]+positions.getY(index)*vertical[axis])+0.001*normal[axis])
        positions.setXYZ(index,...(conform?flank(normal[0],point[2],point[1],0.004):point))
      }
      geometry.computeVertexNormals();make(geometry,material)
    }
  }
  const flank=(side,depth,level,push=0)=>{
    const upper=hood(depth,1),ratio=clamp((upper-level)/(upper-floor)),axis=Math.abs(depth)-axle
    const swelling=bell(axis/0.397),under=ease((ratio-0.337)/0.61)
    const waist=0.041*under*bell(depth/0.96)+0.031*bell((ratio-0.63)*4.5)*bell((depth-0.565)*5)
    const doors=bell(depth/0.814)*ease(ratio*5.3)
    const recess=0.037*bell((level-0.344-0.061*depth)/0.103)+0.021*bell((level-0.611-0.047*depth)/0.081)
    const muscle=0.014*bell((level-0.496-0.054*depth)/0.088)+0.028*bell((level-0.191)/0.062)+0.014*bell((level-0.603-0.065*depth)/0.029)*ease((0.2-depth)*1.66)
    const rocker=0.028*ease((ratio-0.814)*5.59)*(1-swelling)
    const edge=widthAt(depth)-0.041*ratio**2-waist+0.025*swelling*ratio+0.003*Math.sin(5*ratio)+doors*(muscle-recess)-rocker
    return [side*(edge+push),level,depth+bumperSweep(depth,1)]
  }
  const edgeHeight=depth=>hood(depth,1)
  const crown=(side,depth,ratio,rise=0)=>{
    const level=section(cabinStations,depth,1),reach=section(cabinStations,depth,2)
    const taper=ease((depth+1.042)*3.8)*ease((1.957-depth)*3.8)
    const rounded=0.041*ratio**2+0.022*ratio**7
    return [side*reach*ratio,level-taper*rounded+rise,cabinDepth(depth,ratio)]
  }
  const beltWidth=depth=>0.789-0.144*ease((depth-0.65)/1.19)
  const windowPoint=(side,depth,amount,push=0)=>{
    const roof=crown(side,depth,1),edge=cap(side,roof[2],beltWidth(roof[2]))
    const point=interpolate(roof,edge,amount)
    return offset(point,side*(push+0.018*Math.sin(amount*Math.PI)),0.015*Math.sin(amount*Math.PI))
  }
  const cowl=-0.737,shelf=1.411
  if(!low){
    gt3Cabin({parent,patch,oval,line,slab,letterwork,graphite,black,lipstick:touring?graphite:lipstick,aluminum,silver,lens,cowl,shelf,cap,crown,beltWidth,touring})
    const trim=(material,gauge,project,count)=>line(material,steps(count,project),gauge,count)
    const frame={grid:patch,trim,grate:aluminum,inlet:voidMat,carbon:graphite,lens}
    roadScreen(frame,crown,-0.965,-0.213,false,false)
    roadScreen(frame,crown,1.546,0.741,true)
  }
  for(const side of [-1,1]){
    if(low)patch(paint,206,58,(along,across)=>top(side,mix(front,rear,along),1-(1-across)**1.82)).name='gt3-deck'
    else for(const [start,end,inside] of [[front,cowl,false],[cowl,shelf,true],[shelf,rear,false]]){
      const panel=patch(paint,Math.ceil(52*(end-start)),inside?28:58,(along,across)=>{
        const depth=mix(start,end,along),inner=inside?beltWidth(depth)/widthAt(depth):0
        return top(side,depth,mix(inner,1,1-(1-across)**1.82))
      })
      if(end===rear)panel.name='gt3-deck'
    }
    for(const [start,end] of [[front,-axle-arch],[doorStart,doorEnd],[axle+rearArch,rear]]){
      patch(paint,Math.round((end-start)*48),39,(along,ratio)=>{
        const depth=mix(start,end,along)
        return flank(side,depth,mix(edgeHeight(depth),floor,ratio))
      })
    }
    const trayTools={grid:patch,trim:(material,gauge,project,count)=>line(material,steps(count,project),gauge,count)}
    sillTray(trayTools,graphite,aluminum,side,flank,floor,doorStart,doorEnd,low)
    for(const end of [-1,1]){
      const centerHeight=end<0?frontRadius:rearRadius,opening=end<0?arch:rearArch
      const inside=end<0?frontInside:0.536
      const height=(phase,extra=0)=>centerHeight+Math.sin(phase)*(opening+extra)+(end<0?(touring?0.022:0.005)*ease(Math.sin(phase)/0.66):0)
      const spread=phase=>end<0&&touring?0.019*ease(Math.sin(phase)/0.55)*ease((1-Math.sin(phase))/0.16):0
      const wheel=(phase,push=0,extra=0)=>{
        const depth=end*axle-Math.cos(phase)*(opening+extra)
        return flank(side,depth,height(phase,extra),push+spread(phase))
      }
      patch(paint,82,16,(along,ratio)=>{
        const phase=along*Math.PI,depth=end*axle-opening*Math.cos(phase)
        return flank(side,depth,mix(edgeHeight(depth),height(phase),ratio),spread(phase)*ease(ratio))
      }).name='wheel-fender'
      const lip=(along,ratio)=>{
        const angle=along*Math.PI,breadth=0.014+0.009*(1-Math.sin(angle))
        return wheel(angle,0.001+0.011*(1-ratio)**2+0.004*Math.sin(Math.PI*ratio),ratio*breadth)
      }
      patch(paint,82,8,lip).name='wheel-lip'
      line(black,steps(69,along=>lip(along,0)),0.0038,77)
      const liner=(along,ratio)=>{
        const point=lip(along,0)
        const inset=(Math.abs(point[0])-inside)*ratio**2.2
        point[0]-=side*inset
        const rise=(touring?0.059:0.039)*ease(inset/0.017)*Math.sin(Math.PI*along)**0.7
        const ceiling=hood(point[2],Math.abs(point[0])/widthAt(point[2]))-0.008
        point[1]+=Math.max(0,Math.min(rise,ceiling-point[1]))
        return point
      }
      patch(voidMat,82,16,liner).name='wheel-liner'
      patch(voidMat,82,3,(along,ratio)=>{
        const point=liner(along,1)
        point[1]=mix(0.101,point[1],ratio)
        return point
      }).name='wheel-back'
      for(const sign of [-1,1]){
        const depth=end*axle+sign*opening
        patch(voidMat,16,8,(along,ratio)=>{
          const point=flank(side,depth,mix(floor,centerHeight,ratio),0.012)
          point[0]=mix(point[0],side*inside,along**2.2)
          return point
        }).name='wheel-throat'
        const edge=(along,ratio)=>flank(side,depth+sign*ratio*0.023,mix(floor,centerHeight,along),0.001+0.011*(1-ratio)**2+0.004*Math.sin(Math.PI*ratio))
        patch(end===sign||sign>0?graphite:paint,21,7,edge)
        line(black,steps(19,along=>edge(along,0)),0.004,21)
      }
    }
    const roofAreas=[[-1.041,-0.965,black],[-0.965,-0.213,glass],[-0.213,-0.148,black],[-0.148,0.662,touring?paint:graphite],[0.662,0.741,paint],[0.741,1.546,glass],[1.546,1.956,paint]]
    for(const [start,end,material] of roofAreas){
      const panel=patch(material,Math.max(4,Math.round((end-start)*42)),20,(along,ratio)=>crown(side,mix(start,end,along),ratio))
      if(end===1.956)panel.name='gt3-backlight-base'
    }
    const post=rearPost
    const openingRatio=(depth,ratio)=>{
      const lower=0.816-0.097*ease((depth-0.434)/0.776)-0.239*ease((-depth-0.19)*1.95)
      const upper=0.084+0.059*ease((depth-0.484)*1.64)+0.195*ease((-depth-0.016)*2.05)
      return mix(upper,lower,ratio)
    }
    const sash=(depth,ratio,push=0)=>windowPoint(side,depth,openingRatio(depth,ratio),(low?0.007:0)+push)
    const frontEdge=ratio=>-0.017-0.659*Math.sqrt(1-(1-ratio)**2)+0.015*ratio**14
    const rearEdge=ratio=>0.721+0.505*Math.sqrt(1-(1-ratio)**2)-0.142*ratio**6
    if(low)patch(paint,94,14,(along,ratio)=>windowPoint(side,mix(-1.041,1.956,along),ratio))
    else for(const edge of [0,1]){
      patch(paint,144,9,(along,ratio)=>{
        const depth=mix(-1.041,1.956,along)
        return windowPoint(side,depth,mix(edge,openingRatio(depth,edge),ratio))
      })
      patch(paint,47,36,(along,ratio)=>sash(edge?mix(rearEdge(ratio),1.956,along):mix(-1.041,frontEdge(ratio),along),ratio))
    }
    const pillar=(along,ratio)=>sash(post(ratio)+0.083*along,ratio,0.003+0.003*Math.sin(along*Math.PI))
    patch(black,9,28,pillar).name='window-post'
    if(!low){
      const backing=(along,ratio)=>sash(post(ratio)+0.083*along,ratio,-0.034-0.006*Math.sin(along*Math.PI))
      patch(graphite,9,28,backing).name='window-liner'
      for(const edge of [0,1]){
        patch(voidMat,28,4,(along,ratio)=>interpolate(backing(edge,along),pillar(edge,along),ratio))
        patch(graphite,9,4,(along,ratio)=>interpolate(backing(along,edge),pillar(along,edge),ratio))
        line(black,steps(24,along=>backing(edge,along)),0.004,25)
      }
    }
    for(const quarter of [false,true]){
      const pane=(along,ratio,push=0)=>{
        const start=quarter?post(ratio)+0.083:frontEdge(ratio)
        const end=quarter?rearEdge(ratio):post(ratio)
        return sash(mix(start,end,along),ratio,push)
      }
      patch(quarter&&low?lens:glass,54,36,pane)
      for(const edge of [0,1]){
        line(black,steps(37,along=>pane(along,edge)),0.012,43)
        line(black,steps(38,ratio=>pane(edge,ratio)),0.011,44)
        if(!low){
          line(car.id===60?silver:graphite,steps(36,along=>pane(along,edge,0.011)),touring?0.005:0.0026,39)
          patch(voidMat,54,4,(along,ratio)=>pane(along,edge,-0.019*ratio))
          patch(voidMat,36,4,(along,ratio)=>pane(edge,along,-0.019*ratio))
          line(black,steps(36,along=>pane(along,edge,-0.019)),0.0048,38)
        }
        if(touring&&quarter===Boolean(edge))line(fixedWing?graphite:silver,steps(32,ratio=>pane(edge,ratio,0.011)),0.005,36)
      }
    }
    if(!low)line(graphite,steps(19,ratio=>pillar(0.37,ratio)),0.003,24)
    line(paint,steps(24,ratio=>crown(side,mix(-0.973,1.526,ratio),1,0.004)),0.017,45)
    line(black,steps(19,ratio=>crown(side,0.744,ratio,0.004)),0.008,20)
    line(black,steps(17,ratio=>crown(side,-0.216,ratio,0.005)),0.009,21)
    const roofFin=(along,ratio)=>{
      const depth=mix(-0.027,0.677,along),height=0.04*Math.sin(Math.PI*along)**0.44+0.005
      return crown(side,depth,0.929-0.036*along+0.022*ratio,0.003+ratio*height)
    }
    if(!touring){
      patch(graphite,34,6,roofFin)
      line(black,steps(23,along=>roofFin(along,1)),0.004,28)
    }
    const skirt=(along,ratio)=>{
      const depth=mix(doorStart,doorEnd,along)
      const tip=0.032*(2*along-1)**4,level=0.127+0.051*along**7+tip*0.52
      return [side*(0.726+0.179*ratio+tip),level-0.03*ratio-0.022*Math.sin(ratio*Math.PI),depth]
    }
    patch(graphite,48,13,skirt)
    patch(black,48,6,(along,ratio)=>interpolate(skirt(along,1),flank(side,mix(doorStart,doorEnd,along),0.156+0.062*along**7),ratio))
    line(black,steps(33,along=>skirt(along,1)),0.011,36)
    if(!touring)for(const [start,end] of [[-0.814,-0.574],[0.156,0.781]]){
      patch(doorFilm,37,8,(along,ratio)=>flank(side,mix(start,end,along)+0.037*ratio,0.19+0.095*ratio,0.005))
    }
    const quarterIntake=(along,ratio,rise=0)=>{
      const depth=0.699+0.101*along+0.143*ratio-0.029*Math.sin(ratio*Math.PI)*(1-along)
      const level=0.469+0.226*ratio+0.023*Math.sin(along*Math.PI)*(2*ratio-1)
      return flank(side,depth,level,0.011+rise)
    }
    if(!touring){
      patch(voidMat,17,24,quarterIntake)
      for(const boundary of [0,1]){
        line(graphite,steps(18,ratio=>quarterIntake(boundary,ratio,0.002)),0.008,19)
        line(graphite,steps(13,along=>quarterIntake(along,boundary,0.002)),0.009,15)
      }
      patch(graphite,7,24,(along,ratio)=>quarterIntake(0.792+0.206*along,ratio,0.022*Math.sin(Math.PI*along)))
      if(!low)for(let bar=1;bar<5;bar++)line(black,steps(14,ratio=>quarterIntake(bar*0.158,ratio,0.003)),0.0026,17)
    }
    if(!low){
      const feet=[]
      for(const seam of [frontEdge(1),post(1)]){
        const joint=windowPoint(side,seam,1,0.002)
        const depth=joint[2]+(seam>0?0.042:-0.046)
        const frame=along=>windowPoint(side,seam,mix(1,openingRatio(seam,1),along),0.002*(1-along))
        line(black,steps(10,frame),0.0028,11).name='door-frame'
        const shoulder=along=>{
          const point=top(side,mix(depth,joint[2],ease(along)),mix(1,beltWidth(joint[2])/widthAt(joint[2]),along**1.72))
          point[0]+=side*(0.003-0.001*along)
          return point
        }
        line(black,steps(22,shoulder),0.0028,24).name='door-shoulder'
        const upright=along=>{
          const ratio=1-along
          const position=seam>0?rearJoint(depth,ratio):depth-0.025*Math.sin(Math.PI*ratio)+0.055*ratio**4
          return flank(side,position,mix(edgeHeight(position),0.177,ratio),0.003+0.0016*ease((ratio-0.711)/0.123))
        }
        line(black,steps(42,upright),0.0028,44).name='door-edge'
        feet.push(upright(0)[2])
      }
      line(black,steps(37,along=>flank(side,mix(...feet,along),0.177,0.0046)),0.0028,39).name='door-sill'
      const handle=(around,ratio,push=0)=>{
        const depth=0.356+0.113*ratio*Math.cos(tau*around)
        return flank(side,depth,0.691+0.025*ratio*Math.sin(tau*around)+0.047*(depth-0.356),0.005+push)
      }
      patch(voidMat,36,4,handle)
      patch(paint,36,9,(around,ratio)=>handle(around,ratio*0.886,0.003+0.016*(1-ratio**2))).name='door-handle'
      line(aluminum,steps(21,along=>handle(0.5+0.5*along,0.806,0.009)),0.0018,22)
      line(black,steps(24,ratio=>cap(side,mix(-2.175,-0.955,ratio),0.397+0.176*ratio,0.003)),0.003,31)
      line(black,steps(12,ratio=>cap(side,-2.175,0.397*ratio,0.002)),0.003,15)
      if(!touring)letterwork(doorFilm,flank(side,-0.19,0.238,0.009),0.0203,[0,0,-side],[0,1,0],[side,0,0],true)
    }
    const stalk=(around,ratio)=>{
      const angle=around*tau
      return [side*(0.781+0.153*ratio+0.017*Math.sin(angle)),0.792+0.077*ratio+0.022*Math.sin(angle),-0.471-0.009*ratio+(0.049-0.023*ratio)*Math.cos(angle)]
    }
    patch(black,25,7,stalk)
    const mirror=(around,ratio)=>{
      const angle=around*tau,width=0.112*Math.cos(angle),rise=0.057*Math.sin(angle)
      const scale=Math.sqrt(1-(1-ratio)**2)*(1+0.073*Math.sin(ratio*Math.PI))
      return [side*(0.976+width*scale-0.019*ratio),0.895+(rise+width*0.11)*scale,-0.576+ratio*(0.157-0.239*width)]
    }
    patch(paint,44,17,mirror).name='pod-shell'
    patch(graphite,24,16,(around,ratio)=>offset(mirror(0.49+0.552*around,ratio),0,-0.002,0))
    const mirrorLens=[side*0.957,0.895,-0.416]
    const pane=(around,ratio)=>{
      const angle=around*tau,width=0.104*ratio*Math.cos(angle)
      return [mirrorLens[0]+side*width,mirrorLens[1]+0.05*ratio*Math.sin(angle)+0.11*width,mirrorLens[2]-0.239*width-0.003*ratio**2]
    }
    patch(black,44,6,(around,ratio)=>offset(interpolate(mirror(around,1),pane(around,1),ratio),0,0,0.003*Math.sin(Math.PI*ratio))).name='pod-seal'
    patch(silver,44,8,pane).name='pod-pane'
    line(black,steps(43,around=>mirror(around,1)),0.002,43)
    if(!low){
      parent.userData.bonnet??={}
      mirrorMount(parent,side,[side*0.781,0.792,-0.471],[side*0.967,0.895,-0.501],mirrorLens,0.104,0.05,{lean:0.11,support:[side*0.934,0.869,-0.48]})
    }
    if(!low)line(white,steps(19,ratio=>offset(mirror(0.035,0.354+0.462*ratio),side*0.002)),0.003,21)
  }
  const face=(end,ratio,level,extension=0)=>{
    const depth=end<0?front:rear,upper=hood(depth,Math.abs(ratio))
    const reach=flank(1,depth,level)[0]
    const shape=end<0?0.041*bell((level-0.34)*8):0.026*bell((level-0.568)*17)-0.023*bell((level-0.338)*13)
    const bend=shape*ease((upper-level)/0.081)*(1-ratio**4)
    return [reach*ratio,level,depth+bumperSweep(depth,ratio)+end*(extension+bend)]
  }
  for(const end of [-1,1]){
    const depth=end<0?front:rear
    patch(paint,66,26,(along,ratio)=>{
      const across=2*along-1
      const lower=end<0?floor:0.266-0.049*ease((Math.abs(across)-0.727)/0.188)
      return face(end,across,mix(hood(depth,Math.abs(across)),lower,ratio))
    })
  }
  const splitter=(along,ratio)=>{
    const across=2*along-1,edge=face(-1,across,floor,0.002)
    return offset(edge,0.055*across*ratio,ratio*(-0.026+0.028*across**8),-ratio*(0.061-0.019*across**4))
  }
  patch(graphite,80,9,splitter)
  line(black,steps(54,along=>splitter(along,1)),0.012,58)
  function vent(end,left,right,bottom,upper,relief,outline){
    const vertex=(along,ratio,push=0)=>{
      const across=mix(left(ratio),right(ratio),along)
      const height=mix(bottom(along),upper(along),ratio)
      return face(end,across,height,relief+push)
    }
    for(const edge of [0,1]){
      line(outline,steps(13,along=>vertex(along,edge,0.002)),0.012,19)
      line(outline,steps(6,ratio=>vertex(edge,ratio,0.002)),0.011,9)
    }
    return vertex
  }
  const central=vent(-1,ratio=>-0.659+ratio*0.047,ratio=>0.659-ratio*0.047,along=>0.137+0.008*Math.sin(Math.PI*along),along=>0.286+0.011*Math.sin(Math.PI*along),0.013,black)
  patch(voidMat,21,8,central)
  for(const station of [0.341,0.659])line(graphite,steps(12,ratio=>central(station,ratio,0.006)),0.004,14)
  if(!low){
    const columns=64,rows=9,vertices=[],indices=[]
    const wire=(start,end)=>{
      const offset=vertices.length/3
      const direction=vec(end).sub(vec(start)).normalize()
      const horizontal=new T.Vector3(-direction.y,direction.x,0).normalize()
      const vertical=new T.Vector3().crossVectors(horizontal,direction)
      for(let corner=0;corner<4;corner++){
        const angle=tau*corner/4,first=offset+2*corner,second=offset+2*((corner+1)%4)
        const normal=horizontal.clone().multiplyScalar(0.0011*Math.cos(angle)).addScaledVector(vertical,0.0011*Math.sin(angle))
        for(const point of [start,end])vertices.push(point[0]+normal.x,point[1]+normal.y,point[2]+normal.z)
        indices.push(first,first+1,second,second,first+1,second+1)
      }
    }
    for(let row=0;row<=rows;row++){
      const start=row===0?1:0,end=row===rows?columns-1:columns
      for(let column=start;column<end;column++){
        const rib=(lateral,vertical)=>central((column+lateral)/columns,(row+vertical)/rows,0.003)
        const direction=(column+row)%2?1:-1
        if(row>0&&row<rows)wire(rib(0,-0.163*direction),rib(1,0.163*direction))
        if(direction>0&&row<rows)wire(rib(1,0.163),rib(1,0.837))
      }
    }
    const grille=new T.BufferGeometry()
    grille.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    grille.setIndex(indices);grille.computeVertexNormals();make(grille,graphite)
  }
  oval(aluminum,cap(1,-2.089,0,0.009),[0.025,0.008,0.033]).rotation.x=-0.377
  oval(amber,cap(1,-2.089,0,0.013),[0.021,0.007,0.027]).rotation.x=-0.377
  if(!low)for(const offsetX of [-0.01,0.01])for(const depth of [-2.098,-2.078])oval(lipstick,cap(Math.sign(offsetX),depth,Math.abs(offsetX),0.02),[0.006,0.003,0.006])
  const intakeMesh=low?voidMat:honeycomb(touring?56:71)
  intakeMesh.userData.panelFollower=true
  for(const side of [-1,1]){
    const mouth=vent(-1,ratio=>side*(0.669-0.051*ratio),ratio=>side*(0.969-0.074*ratio**2),along=>0.128+0.008*along,along=>0.315+0.061*along,0.017,black)
    const scoop=(along,ratio,reach)=>{
      const inset=.059*(1-reach)**1.32
      const curve=.013+.024*(1-along)**4+.013*(1-ratio)**5-.005*ratio**5
      return mouth(mix(inset,1-inset,along),mix(inset,1-inset,ratio),mix(-.006,curve,reach))
    }
    patch(intakeMesh,25,19,(along,ratio)=>scoop(along,ratio,0)).name='gt-radiator'
    for(const edge of [0,1]){
      patch(black,25,6,(along,reach)=>scoop(along,edge,reach)).name='gt-duct-wall'
      patch(black,6,19,(reach,ratio)=>scoop(edge,ratio,reach)).name='gt-duct-wall'
      line(graphite,steps(25,along=>scoop(along,edge,1)),.005,26)
      line(graphite,steps(19,ratio=>scoop(edge,ratio,1)),edge?.005:.008,20)
      if(!low){
        patch(black,25,4,(along,reach)=>interpolate(mouth(along,edge),scoop(along,edge,1),reach))
        patch(black,4,19,(reach,ratio)=>interpolate(mouth(edge,ratio),scoop(edge,ratio,1),reach))
        for(const row of [.093,.892])fastener(offset(scoop(edge,row,1),0,0,edge?-.005:-.008),[side*.44,0,-1],.0036)
      }
    }
    const blinker=(along,ratio,push=0)=>face(-1,side*(0.572+0.322*along+0.024*ratio),0.342+0.027*along+0.025*ratio,0.033+0.008*Math.sin(Math.PI*along)+push)
    patch(lens,25,7,blinker)
    line(black,steps(19,along=>blinker(along,0.854)),0.011,22)
    line(white,steps(19,along=>blinker(mix(0.107,0.862,along),0.344,0.004)),0.005,20)
    line(graphite,steps(24,along=>cap(side,mix(-2.175,-2.149,along),mix(0.397,0.798,along),0.002)),0.0017,28)
    const winglet=(along,ratio)=>{
      const depth=mix(front,-axle-arch,along),point=flank(side,depth,floor)
      return offset(point,side*ratio*(0.055+0.016*Math.sin(Math.PI*along)),ratio*(0.002+0.085*along**2),-0.042*ratio*(1-along)**5)
    }
    if(!touring){
    patch(graphite,36,11,winglet)
    line(black,steps(24,along=>winglet(along,1)),0.012,26)
    patch(black,33,10,(along,ratio)=>{
      const depth=mix(front,-axle-arch,along)
      return interpolate(winglet(along,1),flank(side,depth,0.189+0.113*along**2,0.002),ratio)
    })
    patch(graphite,32,13,(along,ratio)=>{
      const depth=mix(-2.207+ratio*0.094,-axle-arch-0.004,along)
      return flank(side,depth,0.129+0.087*along**2+ratio*(0.126+0.128*along**2),0.006+0.007*ratio)
    })
    }
    const headlight=(right,vertical,elevation=0)=>{
      const depth=-1.946+0.166*vertical+0.037*right
      const position=0.687+0.134*right+0.021*vertical
      const distance=Math.hypot(right,vertical)
      const correction=0.027*ease((1.036-distance)*4.8)-0.007*bell((distance-1.139)*7)
      return cap(side,depth,position,correction+elevation)
    }
    const radial=(angle,distance,extra=0)=>headlight(Math.cos(angle)*distance,Math.sin(angle)*distance,0.005-0.024*ease((1-distance)*4.6)+extra)
    patch(lens,62,21,(along,ratio)=>radial(tau*along,ratio)).name='gt3-lamp-bed'
    patch(clearLens,60,18,(along,ratio)=>headlight(Math.cos(tau*along)*ratio,Math.sin(tau*along)*ratio,0.008+0.013*(1-ratio**2))).name='gt3-lamp-cover'
    for(const [ring,material,gauge] of [[1.026,paint,0.006],[0.989,black,0.004],[0.922,aluminum,0.003],[0.758,silver,0.0025]]){
      if(low&&ring<1)continue
      line(material,steps(42,along=>radial(tau*along,ring,0.003)),gauge,51)
    }
    for(const across of [-1,1])for(const level of [-1,1]){
      const diode=(around,ratio,lift=0)=>{
        const angle=around*tau
        const east=across*(0.504+0.222*ratio*Math.cos(angle))
        const rise=level*(0.301+0.102*ratio*Math.sin(angle)+0.079*ratio*Math.cos(angle))
        return headlight(east,rise,-0.008+lift)
      }
      patch(aluminum,29,5,diode)
      patch(white,29,5,(around,ratio)=>diode(around,ratio*0.723,0.0085)).name='gt3-lamp-led'
      line(black,steps(27,around=>diode(around,1)),0.004,29)
      if(!low){
        line(silver,steps(19,around=>diode(around,0.847,0.004)),0.0017,23)
        for(const split of [-0.066,0.066])line(silver,[diode(0.25+split,0.706,0.007),diode(0.75-split,0.706,0.007)],0.0011)
      }
    }
    const projector=(around,radius,lift)=>{
      const angle=around*tau,east=radius*Math.cos(angle),rise=radius*Math.sin(angle)
      return headlight(.352*east-.054*rise,.262*rise-.078*east,lift)
    }
    const projectorRing=(material,inner,outer,start,finish,fillet=0)=>{
      patch(material,48,6,(around,ratio)=>projector(around,mix(inner,outer,ratio),mix(start,finish,ratio)+fillet*Math.sin(Math.PI*ratio))).name='gt3-projector-ring'
    }
    projectorRing(black,.923,1,.002,-.018,.002)
    projectorRing(aluminum,.77,.923,.003,.002,.003)
    projectorRing(graphite,.648,.77,-.003,.003,-.001)
    patch(lens,48,15,(around,ratio)=>projector(around,.648*ratio,-.003+.016*(1-ratio**2))).name='gt3-projector-glass'
    if(!low){
      for(const slope of [-1,1]){
        const reflector=(across,level)=>headlight((across-0.5)*(0.551+0.384*level),slope*(0.419+0.261*level),-0.009+0.008*level)
        patch(graphite,22,9,reflector)
        line(aluminum,steps(18,across=>reflector(across,0.866)),0.0028,20)
        for(let rib=1;rib<14;rib++)line(aluminum,steps(8,level=>reflector(rib/14,level)),0.0012,8)
      }
      for(const [radius,lift] of [[.65,-.003],[.811,.005],[.919,.002]])line(silver,steps(48,along=>projector(along,radius,lift)),.0009,48)
      for(let tooth=0;tooth<24;tooth++){
        const angle=tooth/24
        patch(black,2,3,(along,ratio)=>projector(angle+.014*along,.834+.053*ratio,.0057-.00073*ratio))
      }
      for(const quadrant of [-1,1]){
        const rib=(along,ratio)=>{
          const radius=.41+.285*ratio,angle=quadrant*.103*(2*along-1)+(quadrant===1?0:Math.PI)
          return radial(angle,radius,.008+.003*Math.sin(Math.PI*along))
        }
        patch(graphite,10,9,rib)
        line(aluminum,steps(12,along=>rib(along,.613)),.0013,13)
      }
    }
    gt3Outlets({side,touring,low,patch,line,black,voidMat,graphite})
    line(black,steps(39,along=>{
      const angle=along*tau
      return top(side,-0.934+0.088*Math.cos(angle),0.853+0.062*Math.sin(angle),0.002)
    }),0.0023,43)
    if(!touring)for(const [start,end] of [[doorStart,-0.701],[axle+rearArch,1.859]]){
      const duct=(along,ratio,push=0)=>{
        const leading=start-0.023*ratio**5,trailing=end-0.032*ratio**2-0.033*ratio**6
        return flank(side,mix(leading,trailing,along),0.125+0.419*ratio+0.006*along*ratio,0.007+push)
      }
      patch(voidMat,12,28,duct)
      patch(graphite,10,22,(along,ratio)=>duct(1-along*0.314,ratio,0.005+along*0.045*(1-ratio**5)))
      line(black,steps(22,ratio=>duct(1,ratio,0.006)),0.007,23)
      patch(graphite,12,24,(along,ratio)=>duct(0.051+0.628*along,ratio*0.798,0.002+0.042*Math.sin(along*Math.PI)))
      line(black,steps(19,ratio=>duct(0.683,ratio*0.812,0.005)),0.006,21)
    }
    if(!low)line(amber,steps(10,along=>flank(side,mix(-1.85,-1.69,along),0.421+along*0.016,0.006)),0.009,12)
  }
  const tail=(along,ratio,push=0)=>{
    const across=2*along-1
    const bottom=0.691-0.041*ease((Math.abs(across)-0.567)/0.073)+0.033*across**6
    return face(1,across,mix(bottom,0.768+0.013*across**2,ratio),0.011+push)
  }
  const strip=(along,ratio,push=0)=>{
    const across=2*along-1
    return face(1,across,0.733+0.019*across**4+0.016*ratio,0.021+push)
  }
  patch(lens,132,13,tail)
  patch(paint,114,8,(along,ratio)=>{
    const span=2*along-1
    const point=interpolate(tail(along,1),top(Math.sign(span),rear,Math.abs(span)*0.933),ratio)
    point[1]+=0.009*Math.sin(ratio*Math.PI)
    return point
  })
  patch(red,100,4,strip)
  line(lipstick,steps(73,along=>strip(along,-0.082,0.001)),0.0026,81)
  line(black,steps(108,along=>tail(along,0,0.001)),0.005,113)
  line(black,steps(74,along=>tail(along,1,0.003)),0.005,86)
  if(!low)patch(clearLens,128,11,(along,ratio)=>tail(along,ratio,0.004+0.013*Math.sin(Math.PI*ratio)**0.439))
  if(car.id!==60){
    const lip=(along,chord,edge)=>{
      const across=2*along-1,fade=Math.sqrt(Math.max(0,1-across**8))
      const depth=mix(2.124,2.252,chord)
      const height=fade*((fixedWing?0.029:0.038)*chord**2+0.003)*edge
      return cap(across<0?-1:1,depth,Math.abs(across)*(0.736+0.029*chord),height-0.001)
    }
    patch(paint,76,14,(along,chord)=>lip(along,chord,1))
    patch(paint,76,6,(along,edge)=>lip(along,1,edge))
    line(graphite,steps(76,along=>lip(along,1,1)),0.0026,78)
  }
  const valance=(along,ratio)=>{
    const across=2*along-1
    const shoulder=ease((Math.abs(across)-0.706)/0.182)
    const height=mix(0.227-0.113*shoulder,0.298-0.059*shoulder,ratio)
    const point=face(1,across,height,0.011+0.014*ratio**5)
    point[2]-=0.018*(1-ratio)**2*(1-shoulder)
    return point
  }
  patch(graphite,68,13,valance)
  line(black,steps(61,along=>valance(along,1)),0.011,65)
  const apron=(along,ratio)=>{
    const across=(2*along-1)*(0.974-0.037*ratio**3)
    const shoulder=ease((Math.abs(across)-0.706)/0.182)
    const depth=0.014+0.038*ease((Math.abs(across)-0.349)/0.074)*Math.sin(ratio*Math.PI)**0.57
    const height=mix(0.289-0.069*shoulder,0.515+0.011*across**2,ratio)
    return face(1,across,height,depth)
  }
  patch(graphite,106,25,apron)
  line(black,steps(71,along=>apron(along,1)),0.006,74)
  slab(graphite,[0,0.405,2.29],[0.512,0.144,0.015])
  slab(black,[0,0.405,2.299],[0.498,0.131,0.007])
  letterwork(white,[0,0.405,2.304],0.0093,[1,0,0],[0,1,0],[0,0,1])
  if(car.id!==60)letterwork(fixedWing?graphite:lipstick,[0,0.637,2.297],0.0067,[1,0,0],[0,1,0],[0,0,1])
  const surround=(around,span)=>{
    const angle=tau*around,shape=value=>Math.sign(value)*Math.abs(value)**0.464
    return [shape(Math.cos(angle))*0.159*span,0.19+shape(Math.sin(angle))*0.081*span,2.289]
  }
  patch(voidMat,56,8,surround)
  line(black,steps(54,around=>surround(around,1)),0.007,57)
  if(!low){
    const glyphs=[['0004444202'],['0004444000'],['00044442022240'],['004042020444'],['44040040'],['0004','4044','0242'],['40000444','0242']]
    for(const [index,strokes] of glyphs.entries())for(const stroke of strokes){
      const points=stroke.match(/../g).map(pair=>face(1,(index-3)*0.088+(Number(pair[0])-2)*0.015,0.682+Number(pair[1])*0.008,0.029))
      for(let part=1;part<points.length;part++)line(aluminum,[points[part-1],points[part]],0.0037)
    }
  }
  const screen=low?voidMat:honeycomb(93,'xz')
  screen.userData.panelFollower=true
  const liner=low?graphite:steel(0xffffff,.66,.34)
  const oxidation=[0x8d8881,0x795942,0x463540,0x2c3748,0x202123,0x131417,0x08090b].map(color=>new T.Color(color))
  if(!low)liner.vertexColors=true
  for(const side of [-1,1]){
    const pipeX=side*0.069
    const pipe=(around,radius,depth)=>[pipeX+Math.cos(tau*around)*radius,0.19+Math.sin(tau*around)*radius,depth]
    const coating=car.id===60?silver:graphite
    patch(coating,48,6,(around,ratio)=>pipe(around,0.056+0.0018*Math.sin(Math.PI*ratio),2.315-0.061*ratio))
    patch(car.id===60?silver:aluminum,48,8,(around,ratio)=>pipe(around,0.054+0.002*Math.cos(Math.PI*ratio),2.315+0.0023*Math.sin(Math.PI*ratio))).name='outlet-rim'
    const throat=(around,ratio)=>pipe(around,0.052-0.006*ratio-0.0014*Math.sin(Math.PI*ratio),2.315-0.024*ratio)
    const wall=patch(liner,48,12,throat)
    wall.name='gt3-outlet-wall'
    patch(voidMat,48,4,(around,ratio)=>pipe(around,0.046*ratio,2.2898+0.0012*ratio)).name='outlet-bore'
    if(!low){
      const colors=new T.BufferAttribute(new Float32Array(wall.geometry.attributes.position.count*3),3)
      const tint=new T.Color()
      for(let row=0;row<=12;row++)for(let column=0;column<=48;column++){
        const phase=tau*column/48,variation=.027*Math.sin(phase*3)+.015*Math.cos(phase*5)
        const stage=clamp(row/12+variation)*(oxidation.length-1),index=Math.min(Math.floor(stage),oxidation.length-2)
        tint.copy(oxidation[index]).lerp(oxidation[index+1],stage-index)
        colors.setXYZ(row*49+column,tint.r,tint.g,tint.b)
      }
      wall.geometry.setAttribute('color',colors)
      line(aluminum,steps(48,around=>pipe(around,0.0578,2.301)),0.0012,48)
      line(graphite,steps(48,around=>throat(around,.46)),0.0009,48)
      line(graphite,steps(6,ratio=>throat(.69,ratio)),.00062,8)
    }
    const floorPanel=(along,ratio)=>{
      const distance=mix(0.176,0.682,ratio)
      return [side*distance,0.097+0.147*along**1.73-0.043*ratio**6,1.782+along*(0.519-0.089*ratio**2)]
    }
    patch(black,22,23,floorPanel)
    line(black,steps(20,ratio=>floorPanel(1,ratio)),0.009,23)
    const diffuserEdge=(along,ratio)=>{
      const start=floorPanel(along,1),end=valance(0.5+side*0.496,0)
      return interpolate(start,[end[0],end[1],end[2]-0.424*(1-along)],ratio)
    }
    patch(black,19,9,diffuserEdge)
    patch(graphite,13,12,(along,ratio)=>interpolate(diffuserEdge(1,along),valance(0.5+side*mix(0.409,0.496,along),0.926),ratio))
    patch(black,19,7,(along,ratio)=>interpolate(floorPanel(1,along),valance(0.5+side*mix(0.107,0.409,along),0.424),ratio))
    patch(black,11,7,(along,ratio)=>interpolate(floorPanel(along,0),[side*0.156,0.118,1.782+0.505*along],ratio))
    for(const station of [0,0.319,0.638]){
      const fin=(along,ratio,push=0)=>{
        const point=floorPanel(along*(1-0.075*(1-ratio)),station)
        point[0]+=side*(push+0.013*(1-ratio)*along)
        point[1]=mix(0.085+0.012*station,point[1],ratio)
        return point
      }
      for(const edge of [-1,1])patch(black,19,5,(along,ratio)=>fin(along,ratio,edge*0.004))
      patch(graphite,6,11,(along,ratio)=>fin(1,ratio,0.008*along-0.004))
      line(graphite,steps(20,along=>fin(along,0)),0.004,21)
    }
    const lowerSide=(along,ratio)=>{
      const depth=mix(1.634,rear,along),height=0.093+ratio*(0.104+0.183*along**2)
      return flank(side,depth,height,0.017+0.023*(1-ratio)**3)
    }
    patch(graphite,33,10,lowerSide)
    line(black,steps(24,along=>lowerSide(along,0)),0.012,24)
    patch(black,8,10,(along,ratio)=>interpolate(lowerSide(1,ratio),valance(side===1?1:0,ratio),along))
    patch(black,9,7,(along,ratio)=>interpolate(lowerSide(1,0),diffuserEdge(1,along),ratio))
    const sideLamp=(along,ratio)=>{
      const depth=mix(1.878+0.137*(1-ratio)**2,rear,along)
      const level=mix(0.698-0.013*along,0.778+0.003*along,ratio)
      return flank(side,depth,level,0.004+0.009*along)
    }
    patch(lens,31,11,sideLamp)
    patch(paint,32,9,(along,ratio)=>{
      const start=sideLamp(along,1),end=top(side,mix(1.878,rear,along),mix(0.976,0.933,along))
      const point=interpolate(start,end,ratio)
      point[1]+=0.009*Math.sin(ratio*Math.PI)*along
      return point
    })
    patch(paint,6,8,(along,ratio)=>{
      const point=interpolate(interpolate(sideLamp(1,1),tail(side>0?1:0,1),along),top(side,rear,0.933),ratio)
      point[1]+=0.009*Math.sin(ratio*Math.PI)
      return point
    })
    line(black,steps(27,along=>sideLamp(along,1)),0.004,31)
    patch(lens,5,9,(along,ratio)=>interpolate(sideLamp(1,ratio),tail(side>0?1:0,ratio),along))
    line(red,steps(18,along=>sideLamp(0.287+0.713*along,0.769)),0.007,20)
    line(red,[sideLamp(1,0.769),strip(side>0?1:0,0.5)],0.007)
    const tailEnd=(along,level,push=0)=>tail(0.5+side*(0.316+0.173*along),level,0.012+push)
    line(lipstick,steps(17,along=>tailEnd(along,0.292+0.113*along)),0.008,21)
    line(aluminum,steps(17,along=>tailEnd(along,0.163+0.067*along)),0.003,21)
    if(!low){
      for(let diode=0;diode<19;diode++){
        const along=(diode+0.5)/19,level=0.292+0.113*along
        line(red,[tailEnd(along,level-0.068,0.008),tailEnd(along,level+0.068,0.008)],0.002)
      }
      for(let optic=0;optic<4;optic++)line(aluminum,steps(11,ratio=>sideLamp(0.065+optic*0.055,0.141+ratio*0.711)),0.0025,13)
      for(const distance of [0.426,0.587]){
        const sensor=apron(0.5+side*distance*0.5,0.525)
        oval(black,sensor,[0.019,0.019,0.005])
        oval(graphite,offset(sensor,0,0,0.005),[0.016,0.016,0.003])
      }
    }
    const reflector=(along,ratio)=>{
      const point=apron(0.5+side*(0.341+along*0.139),0.353+0.068*ratio)
      point[1]=0.338+0.005*along+0.023*ratio+0.009*along**4
      point[2]+=0.013
      return point
    }
    patch(lipstick,17,5,reflector)
    line(black,steps(12,along=>reflector(along,0)),0.005,15)
    const grilleWidth=along=>.504-.039*along-.04*along**7
    const exhaustGrille=(across,along,lift=0)=>{
      const depth=mix(1.686,1.956,along),lateral=grilleWidth(along)*across
      const point=crown(side,depth,lateral/section(cabinStations,depth,2))
      const deck=cap(side,point[2],lateral)
      const height=cap(side,2*point[2]-deck[2],lateral)[1]
      point[1]=.5*(height+point[1]+Math.hypot(height-point[1],.009))+.005+lift
      return point
    }
    patch(screen,26,17,exhaustGrille).name='gt3-deck-screen'
    for(const edge of [0,1])line(graphite,steps(24,across=>exhaustGrille(across,edge,0.004)),0.005,27)
    line(graphite,steps(18,along=>exhaustGrille(1,along,0.004)),0.005,19)
    patch(lens,5,12,(across,along)=>exhaustGrille(0.102*across,along,0.012))
    line(red,steps(15,along=>exhaustGrille(0.043,0.081+0.842*along,0.023)),0.007,17)
    for(let slat=0;slat<9;slat++){
      const clipped=car.id!==60&&slat>=5&&slat<=7
      const vane=(ratio,span)=>{
        const along=mix(clipped?.894:.015,.982,span)
        const taper=.68+.32*Math.sin(Math.PI*span)
        const center=.073+.048*slat+.003*slat/8-.012*along-.049*along**7*slat/8
        const angle=mix(-Math.PI/2,Math.PI/2,ratio)
        const shift=.011*taper*Math.sin(angle)
        const lift=(clipped?.014:.024)*taper*Math.cos(angle)-.0018
        return exhaustGrille((center+shift)/grilleWidth(along),along,lift)
      }
      patch(graphite,10,clipped?6:18,vane).name='gt3-deck-vane'
      if(!low)for(const end of [0,1])patch(black,10,2,(ratio,height)=>interpolate(interpolate(vane(0,end),vane(1,end),ratio),vane(ratio,end),height))
    }
    if(!low){
      for(let strip=0;strip<9;strip++)line(graphite,steps(12,ratio=>crown(side,0.869+strip*0.067,ratio*0.951,0.002)),0.001,15)
    }
  }
  let wingSeat
  const wing=(level,chord,slope,base,span,moving=false)=>{
    const sectionPoint=(along,around)=>{
      const across=along*2-1,angle=around*tau,depth=0.5-0.5*Math.cos(angle)
      const camber=-0.017*Math.sin(Math.PI*depth)+0.012*across**2
      const inset=moving?.053*(1-ease((Math.abs(Math.abs(across*span)-.358)-.038)/.036)):0
      return [across*span,level+slope*depth+camber+0.017*Math.sin(angle)*(1-depth*0.74),base+chord*depth+0.035*across**2+inset*(1-depth)]
    }
    if(moving){
      const stops=[-span,-.432,-.396,-.32,-.284,.284,.32,.396,.432,span]
      for(const [index,left] of stops.slice(0,-1).entries()){
        const right=stops[index+1]
        const width=right-left,divisions=width<.1?6:Math.ceil(width/.043)
        patch(graphite,divisions,28,(along,around)=>sectionPoint(.5+.5*mix(left,right,along)/span,around)).name='rs-flap'
      }
      for(const side of [-1,1]){
        const sidePlate=(along,rise,push)=>{
          const root=[side*(.358+push),1.203+.004*rise,2.035]
          const tip=sectionPoint(.5+.5*root[0]/span,.098+.05*rise)
          tip[1]-=.002
          return interpolate(root,tip,along)
        }
        for(const edge of [-1,1]){
          patch(graphite,11,4,(along,rise)=>sidePlate(along,rise,.007*edge)).name='rs-flap-yoke'
          patch(graphite,11,4,(along,ratio)=>sidePlate(along,(edge+1)/2,.014*(ratio-.5))).name='rs-flap-yoke'
        }
      }
    }else patch(graphite,40,28,sectionPoint).name='gt3-main-wing'
    if(!moving)wingSeat=(east,depth,lift=0)=>{
      const lateral=east/span
      const station=clamp((depth-base-.035*lateral**2)/chord)
      const around=Math.acos(1-2*station)/tau
      return offset(sectionPoint((1+lateral)/2,around),0,lift)
    }
    if(moving)for(const edge of [0,1]){
      patch(graphite,14,3,(along,ratio)=>interpolate(sectionPoint(edge,.5*along),sectionPoint(edge,1-.5*along),ratio)).name='rs-wing-cap'
    }
    line(black,steps(24,along=>sectionPoint(along,0.5)),0.006,27)
  }
  let upperWing
  if(fixedWing){
    wing(1.071,0.266,0.041,1.919,0.795)
    for(const side of [-1,1]){
      const tip=(along,ratio,push=0)=>{
        const edge=1.922+0.022*(1-ratio)**2+0.015*ratio**3
        const height=1.047+0.008*(1-along)**3+0.029*along
        return [side*(0.795+push),height+ratio*(0.055+0.048*along),mix(edge,2.22+0.015*ratio,along)]
      }
      for(const edge of [0,1]){
        patch(graphite,26,8,(along,ratio)=>tip(along,ratio,(edge-.5)*.012)).name='gt3-wing-plate'
        patch(black,26,2,(along,ratio)=>tip(along,edge,(ratio-.5)*.012))
        patch(black,12,2,(along,ratio)=>tip(edge,along,(ratio-.5)*.012))
      }
      if(!low)for(const along of [.18,.8])fastener(tip(along,.37,.006),[side,0,0],.004)
    }
    parent.userData.hasRearWing=true
  }else if(touring){
    const deck=(along,chord,rise=0)=>{
      const span=along*2-1,depth=1.983+0.262*chord
      return cap(span<0?-1:1,depth,Math.abs(span)*(0.655+0.039*chord),rise+0.008+chord**4*0.023)
    }
    patch(voidMat,72,10,(along,chord)=>deck(along,chord,-0.004-0.023*chord**4)).name='touring-recess'
    const start=parent.children.length
    patch(paint,72,15,(along,chord)=>deck(along,chord,0.011))
    patch(graphite,72,10,deck).name='touring-underwing'
    for(const edge of [0,1]){
      patch(paint,72,3,(along,amount)=>deck(along,edge,amount*0.011))
      patch(paint,15,3,(chord,amount)=>deck(edge,chord,amount*0.011))
      line(black,steps(24,chord=>deck(edge,chord)),0.003,25)
    }
    line(graphite,steps(56,along=>deck(along,1,0.012)),0.005,58)
    upperWing=parent.children.slice(start)
  }else{
    wing(1.157,0.233,0.043,1.795,0.892)
    const upperStart=parent.children.length
    wing(1.203,0.165,0.073,2.035,0.878,true)
    upperWing=parent.children.slice(upperStart)
  }
  if(car.id!==60)for(const side of [-1,1]){
    const seatDepth=fixedWing?2.043:1.968
    const seatPoint=wingSeat(.358*side,seatDepth,.011)
    const support=fixedWing?[
      [0.334*side,0.826,1.757],[0.342*side,0.955,1.824],[0.353*side,1.076,1.868],
      [0.358*side,1.125,1.912],[0.358*side,1.13,1.974],[0.358*side,1.124,seatDepth-.008],seatPoint
    ]:[
      [0.334*side,0.844,1.757],[0.344*side,1.047,1.803],[0.357*side,1.138,1.767],
      [0.358*side,1.19,1.786],[0.358*side,1.21,1.844],[0.358*side,1.222,seatDepth-.006],seatPoint
    ]
    const profileLine=new T.CatmullRomCurve3(support.map(vec))
    const wingMount=(along,edge,face)=>{
      const point=profileLine.getPoint(along),direction=profileLine.getTangent(along)
      const width=(edge-0.5)*(0.043+0.096*(1-along)**5)
      const depth=point.z+direction.y*width
      const lower=wingSeat(point.x+face*.013,depth,.008)
      return [point.x+face*0.013,mix(point.y-direction.z*width,lower[1],ease((along-.934)/.066)),depth]
    }
    for(const face of [-1,1]){
      patch(graphite,45,2,(along,ratio)=>wingMount(along,ratio,face)).name='gt3-swan-neck'
      patch(black,45,2,(along,ratio)=>wingMount(along,face===1?1:0,2*ratio-1))
    }
    const foot=(around,scale,rise)=>{
      const signed=value=>Math.sign(value)*Math.abs(value)**.54
      const angle=tau*around,east=side*(.358+.031*scale*signed(Math.cos(angle)))
      const depth=seatDepth+(fixedWing?.069:.052)*scale*signed(Math.sin(angle))
      return wingSeat(east,depth,rise)
    }
    patch(graphite,40,6,(around,height)=>foot(around,1-.073*height,mix(-.003,.012,height))).name='gt3-swan-pad'
    patch(graphite,40,9,(around,ratio)=>foot(around,.927*ratio,.012+.002*(1-ratio**2))).name='gt3-swan-top'
    if(!low)for(const along of [-1,1])for(const across of [-1,1]){
      const anchor=wingSeat(side*(.358+.019*across),seatDepth+.035*along,.013)
      fastener(anchor,[0,1,-.17],.0045)
    }
    oval(black,[0.335*side,0.898,1.761],[0.06,0.043,0.146]).name='gt3-wing-foot'
    if(fixedWing){
      if(!low){
        for(const along of [.17,.39,.61,.83])oval(black,wingMount(.78+along*.15,.45,side),[.003,.0036,.0036])
        for(const along of [.28,.78])fastener(wingMount(along,.5,side),[side,0,0],.005)
      }
      continue
    }
    const brace=(along,ratio,push=0)=>{
      const height=1.261+0.024*Math.sin(Math.PI*along)-0.011*along
      const seat=.032*bell((along-.25)/.15)*(1-ratio)
      return [side*(0.358+push),height+ratio*(0.026+0.013*along)-0.058*(1-along)**4-seat,1.832+along*0.184]
    }
    for(const center of [-.022,.022]){
      for(const edge of [-1,1]){
        patch(graphite,27,3,(along,ratio)=>brace(along,ratio,center+edge*.004)).name='rs-fixed-brace'
        patch(black,27,3,(along,ratio)=>brace(along,edge>0?1:0,center+.008*(ratio-.5))).name='rs-fixed-brace'
        patch(black,3,3,(rise,span)=>brace(edge>0?1:0,rise,center+.008*(span-.5))).name='rs-fixed-brace'
      }
      if(!low)for(const along of [.081,.282,.513,.836])fastener(brace(along,.562,center+Math.sign(center)*.004),[side*Math.sign(center),0,0],.004)
      line(graphite,[brace(.9,.25,center),[side*(.358+center),1.203,2.035]],.0055).name='rs-fixed-brace'
    }
    line(graphite,[brace(.045,.37,-.024),brace(.045,.37,.024)],.008)
    line(aluminum,[[0.327*side,1.203,2.035],[0.389*side,1.203,2.035]],0.008).name='rs-wing-pivot'
    for(const offset of [-.021,.021]){
      const east=side*(.358+offset)
      oval(graphite,[east,1.203,2.035],[.008,.014,.014])
      if(!low){
        fastener([east+side*.008,1.203,2.035],[side,0,0],.007)
      }
    }
    line(graphite,[[0.358*side,1.206,1.89],brace(.045,.37)],.012)
    const plate=(along,ratio,push=0)=>{
      const forward=1.795+0.037*ratio**2+0.031*(1-ratio)**3
      return [side*(0.891+push),1.068+0.063*(1-along)**2+(0.219-0.083*(1-along)**2)*ratio+0.035*along, mix(forward,2.252+0.029*ratio,along)]
    }
    patch(paint,16,9,(along,ratio)=>plate(along,ratio,0.008)).name='gt3-wing-plate'
    patch(black,16,9,(along,ratio)=>plate(along,ratio,-0.008)).name='gt3-wing-plate'
    for(const boundary of [0,1]){
      patch(graphite,16,2,(along,ratio)=>plate(along,boundary,(ratio-0.5)*0.016))
      patch(graphite,12,2,(along,ratio)=>plate(boundary,along,(ratio-0.5)*0.016))
    }
    if(!low){
      letterwork(lipstick,plate(0.57,0.55,0.012),0.008,[0,0,-side],[0,1,0],[side,0,0])
      for(const along of [0.157,0.884])for(const ratio of [0.236,0.817])fastener(plate(along,ratio,0.008),[side,0,0],.006)
    }
  }
  const fixedEnd=axle+arch+0.05,ends=[],bounds=new T.Box3()
  const carbonPoint=new T.Vector3()
  for(const mesh of parent.children.slice(startIndex)){
    if(!mesh.isMesh)continue
    if(touring){
      const widthScale=car.width/1.90,heightScale=car.height/1.2934
      mesh.position.x*=widthScale;mesh.position.y*=heightScale
      mesh.scale.x*=widthScale;mesh.scale.y*=heightScale
    }
    mesh.updateMatrix()
    if(mesh.material===paint||mesh.material===doorFilm)carbonPanels(mesh,carbonPoint,car.id)
    const geometry=mesh.geometry
    geometry.computeBoundingBox()
    const box=geometry.boundingBox.clone().applyMatrix4(mesh.matrix)
    if(box.min.z>=-fixedEnd&&box.max.z<=fixedEnd)continue
    geometry.applyMatrix4(mesh.matrix)
    mesh.position.set(0,0,0);mesh.rotation.set(0,0,0);mesh.scale.setScalar(1);mesh.updateMatrix()
    ends.push(geometry);bounds.union(geometry.boundingBox)
  }
  const overhang=car.length/2-fixedEnd
  const frontScale=overhang/(-bounds.min.z-fixedEnd),rearScale=overhang/(bounds.max.z-fixedEnd)
  const normal=new T.Vector3()
  for(const geometry of ends){
    const {position,normal:normals}=geometry.attributes
    for(let index=0;index<position.count;index++){
      const depth=position.getZ(index)
      if(Math.abs(depth)<=fixedEnd)continue
      const scale=depth<0?frontScale:rearScale
      position.setZ(index,Math.sign(depth)*(fixedEnd+(Math.abs(depth)-fixedEnd)*scale))
      normal.fromBufferAttribute(normals,index);normal.z/=scale;normal.normalize()
      normals.setXYZ(index,normal.x,normal.y,normal.z)
    }
    geometry.computeBoundingBox()
  }
  if(!low)windscreenArms(parent,car,(side,depth,ratio)=>{
    const point=crown(side,depth,ratio)
    if(touring){point[0]*=car.width/1.90;point[1]*=car.height/1.2934}
    return point
  },-0.965,-0.213)
  if(fixedWing)return
  const flap=new T.Group()
  if(touring){
    flap.name='Touring retractable spoiler'
    const pivot=0.822
    flap.position.set(0,pivot,fixedEnd+(1.983-fixedEnd)*rearScale)
    for(const mesh of upperWing){
      mesh.geometry.translate(0,-pivot,-flap.position.z)
      flap.add(mesh)
    }
    parent.add(flap)
    const bottom=flap.getObjectByName('touring-underwing')
    const columns=bottom.geometry.index.array[2]-2,rows=bottom.geometry.attributes.position.count/(columns+1)-1
    const linkage=new T.Group(),jacks=[]
    linkage.name='touring-spoiler-jacks'
    parent.add(linkage)
    const travel=new T.Vector3(),vertical=new T.Vector3(0,1,0)
    for(const side of [-1,1]){
      const station=columns/2+side*Math.round(.276*columns)
      const joint=new T.Vector3().fromBufferAttribute(bottom.geometry.attributes.position,rows/2*(columns+1)+station)
      const base=joint.clone().add(flap.position)
      const seat=base.clone()
      seat.y-=.013
      base.y-=.168
      const barrel=new T.Mesh(new T.CylinderGeometry(.025,.028,.149,low?8:24),graphite)
      barrel.position.copy(base);barrel.position.y+=.0745
      const guide=new T.Mesh(new T.CylinderGeometry(.031,.031,.009,low?8:24),black)
      guide.position.copy(seat)
      parent.add(barrel,guide)
      if(!low){
        const foot=new T.Mesh(new T.BoxGeometry(.092,.01,.066),graphite)
        foot.position.copy(seat);foot.position.y-=.006
        parent.add(foot)
        for(const sign of [-1,1]){
          oval(aluminum,[seat.x+sign*.038,seat.y,seat.z],[.004,.003,.004])
          const bracket=new T.Mesh(new T.BoxGeometry(.009,.018,.036),black)
          bracket.position.copy(joint);bracket.position.x+=sign*.022
          bracket.position.y-=.006
          flap.add(bracket)
        }
      }
      const pin=new T.Mesh(new T.CylinderGeometry(.007,.007,.059,low?8:18),aluminum)
      pin.rotation.z=Math.PI/2;pin.position.copy(joint);pin.position.y-=.007
      pin.name='touring-spoiler-pin'
      flap.add(pin)
      const post=new T.Mesh(new T.CylinderGeometry(.016,.019,1,low?8:24),graphite)
      post.name='touring-spoiler-rod'
      linkage.add(post)
      jacks.push({seat,post,pin:pin.position})
    }
    parent.userData.spoiler=flap
    parent.userData.deploy=amount=>{
      flap.rotation.x=-0.172*amount
      flap.position.y=pivot+0.104*amount
      for(const {seat,post,pin} of jacks){
        travel.copy(pin).applyQuaternion(flap.quaternion).add(flap.position).sub(seat)
        post.position.copy(seat).addScaledVector(travel,.5)
        post.scale.y=travel.length()
        post.quaternion.setFromUnitVectors(vertical,travel.normalize())
      }
    }
    parent.userData.deploy(0)
    return
  }
  flap.name='GT3 RS upper wing'
  flap.position.set(0,1.203,fixedEnd+(2.035-fixedEnd)*rearScale)
  for(const mesh of upperWing){
    mesh.geometry.translate(0,-flap.position.y,-flap.position.z)
    flap.add(mesh)
  }
  parent.add(flap)
  parent.userData.flap=flap
  const actuators=new T.Group()
  actuators.name='GT3 RS wing actuators'
  parent.add(actuators)
  const axis=new T.Vector3(0,1,0),rotationAxis=new T.Vector3(1,0,0)
  const tube=(material,diameter,group=actuators)=>{
    const mesh=new T.Mesh(new T.CylinderGeometry(diameter/2,diameter/2,1,low?7:16),material)
    group.add(mesh);return mesh
  }
  const mount=(material,point,group)=>{
    const pin=tube(material,0.017,group)
    pin.position.copy(point);pin.rotation.z=Math.PI/2;pin.scale.y=group===actuators?.055:.03
    pin.name=group===actuators?'rs-wing-bearing':'rs-wing-axle'
  }
  const controls=[]
  for(const side of [-1,1]){
    const hinge=new T.Vector3(0.358*side,1.243,flap.position.z-0.149)
    const lever=new T.Vector3(hinge.x,0.044,0.031)
    const stem=new T.Vector3(hinge.x,0,0)
    const link=tube(graphite,0.019,flap),leverAxis=lever.clone().sub(stem)
    link.position.lerpVectors(stem,lever,0.5);link.scale.y=leverAxis.length()
    link.quaternion.setFromUnitVectors(axis,leverAxis.normalize())
    mount(aluminum,hinge,actuators);mount(aluminum,lever,flap)
    const barrel=tube(lipstick,0.029),sleeve=tube(graphite,0.031),rod=tube(silver,0.011)
    link.name='rs-wing-link';barrel.name='rs-wing-cylinder';rod.name='rs-wing-rod';sleeve.name='rs-wing-sleeve'
    const span=new T.Vector3(),length=0.132
    barrel.scale.y=length;sleeve.scale.y=0.008
    controls.push(angle=>{
      span.copy(lever).applyAxisAngle(rotationAxis,angle).add(flap.position).sub(hinge)
      const stroke=span.length()-length
      span.normalize()
      barrel.position.copy(hinge).addScaledVector(span,length*0.5)
      sleeve.position.copy(hinge).addScaledVector(span,length-0.004)
      rod.position.copy(hinge).addScaledVector(span,length+stroke*0.5)
      rod.scale.y=stroke
      barrel.quaternion.setFromUnitVectors(axis,span)
      rod.quaternion.copy(barrel.quaternion);sleeve.quaternion.copy(barrel.quaternion)
    })
  }
  parent.userData.updateStrut=angle=>{for(const update of controls)update(angle)}
  parent.userData.updateStrut(0)
}

function gt3Cabin({parent,patch,oval,line,slab,letterwork,graphite,black,lipstick,aluminum,silver,lens,cowl,shelf,cap,crown,beltWidth,touring}){
  const fabric=new T.MeshStandardMaterial({color:0x28282b,roughness:0.84,side:T.DoubleSide})
  const seatSections=[[0,0.201,0.163,0.144],[0.22,0.193,0.202,0.098],[0.47,0.222,0.245,0.117],[0.643,0.233,0.288,0.105],[0.769,0.153,0.304,0.038],[0.928,0.133,0.333,0.046],[1,0.113,0.361,0.041]]
  slab(black,[0,0.236,0.323],[1.423,0.044,2.147])
  for(const side of [-1,1]){
    const edge=(depth,ratio)=>{
      const point=cap(side,depth,beltWidth(depth))
      return interpolate(point,[side*(beltWidth(depth)-0.064),0.246,depth],ratio)
    }
    patch(fabric,44,9,(along,ratio)=>edge(mix(cowl,shelf,along),ratio))
    line(black,steps(39,along=>edge(mix(cowl,shelf,along),0.036)),0.019,40)
    const armrest=(along,ratio)=>{
      const depth=mix(-0.357,0.415,along),width=Math.sin(along*Math.PI)**0.49
      const point=edge(depth,0.458+ratio*0.189+0.036*along)
      return offset(point,-side*width*(0.027+0.045*Math.sin(ratio*Math.PI)),0,0)
    }
    patch(graphite,27,12,armrest)
    line(lipstick,steps(24,along=>armrest(along,0.192)),0.0025,28)
    const loop=(along,ratio)=>offset(edge(-0.242+0.132*along,0.217+0.038*ratio),-side*0.073*Math.sin(Math.PI*along),-0.031*Math.sin(Math.PI*along))
    patch(lipstick,16,4,loop)
    for(const along of [0,1])oval(black,loop(along,0.5),[0.014,0.021,0.012])
    for(const depth of [cowl,shelf])patch(black,16,5,(across,ratio)=>{
      const point=cap(side,depth,beltWidth(depth)*across)
      return interpolate(point,[side*(beltWidth(depth)-0.064)*across,0.236,depth],ratio)
    })
    patch(fabric,26,9,(along,ratio)=>{
      const depth=mix(0.749,shelf,along)
      return [side*ratio*(beltWidth(depth)-0.022),0.695+0.113*along,depth]
    })
    line(graphite,[[side*0.56,0.338,0.64],[side*0.564,0.952,0.647],[side*0.489,1.142,0.683],[side*0.368,1.176,0.694],[0,1.181,0.694]],0.022,29)
    line(graphite,[[side*0.498,1.131,0.679],[-side*0.554,0.608,0.644]],0.021)
    line(graphite,[[side*0.499,1.111,0.69],[side*0.593,0.72,1.265]],0.022)
    const center=side*0.362
    const cushion=(along,across,push=0)=>{
      const breadth=section(seatSections,along,1),depth=section(seatSections,along,2),bolster=section(seatSections,along,3)
      return [center+across*breadth,0.323+along*0.794-0.031*along**13*across**4,depth-bolster*across**4+push]
    }
    const panel=(bottom,top,left,right)=>{
      const width=Math.ceil((right-left)*15),height=Math.ceil((top-bottom)*41)
      for(const layer of [0,0.039])patch(layer?graphite:fabric,width,height,(across,along)=>cushion(mix(bottom,top,along),mix(left,right,across),layer))
    }
    for(const [bottom,top] of [[0,0.653],[0.726,1]])panel(bottom,top,-1,1)
    for(const [left,right] of [[-1,-0.736],[-0.191,0.191],[0.736,1]])panel(0.653,0.726,left,right)
    const rim=(bottom,top,left,right)=>{
      for(const position of [left,right])patch(black,Math.ceil((top-bottom)*39),3,(along,ratio)=>cushion(mix(bottom,top,along),position,0.039*ratio))
      for(const height of [bottom,top])patch(black,Math.ceil(Math.abs(right-left)*15),3,(along,ratio)=>cushion(height,mix(left,right,along),0.039*ratio))
    }
    rim(0,1,-1,1)
    oval(fabric,[center,0.332,-0.012],[0.201,0.071,0.243])
    letterwork(lipstick,[center,1.034,0.321],0.0047,[-1,0,0],[0,1,0.243],[0,0,-1])
    for(const flank of [-1,1]){
      rim(0.653,0.726,flank*0.191,flank*0.736)
      line(lipstick,steps(36,along=>cushion(along,flank*0.871,-0.003)),0.0022,43)
      if(touring){
        if(flank===side)line(black,[[side*0.717,0.316,0.293],[side*0.705,0.896,0.386],[side*0.704,0.943,0.404]],0.018)
        continue
      }
      const belt=(along,across)=>{
        const point=cushion(0.11+along*0.572,flank*(0.241+across*0.262),-0.016)
        point[0]-=flank*0.046*(1-along)**4
        point[2]-=0.186*(1-along)**4
        return point
      }
      patch(lipstick,24,4,belt)
      patch(lipstick,14,4,(along,across)=>interpolate(belt(1,across),[center+flank*(0.061+0.055*across),0.785,0.652],along))
      for(const level of [0.704,0.761])line(aluminum,[belt(level,0),belt(level,1)],0.005)
      line(black,steps(15,along=>cushion(mix(0.763,0.968,along),flank*0.723,-0.002)),0.002,17)
    }
  }
  if(!touring)line(graphite,[[-0.556,0.783,0.652],[0.556,0.783,0.652]],0.023)
  const dash=(along,ratio)=>{
    const depth=mix(cowl,-0.435,ratio),across=2*along-1
    const raised=0.081*bell((across+0.473)/0.246)*Math.sin(Math.PI*ratio)**0.73
    return [across*(beltWidth(depth)-0.008),0.754+raised-0.033*ratio+0.028*across**2,depth]
  }
  patch(fabric,61,26,dash)
  for(const side of [-1,1]){
    patch(fabric,33,5,(across,ratio)=>interpolate(dash(0.5+side*0.5*across,0),cap(side,cowl,beltWidth(cowl)*across),ratio))
    patch(fabric,28,7,(across,ratio)=>interpolate([side*across*(beltWidth(shelf)-0.022),0.808,shelf],cap(side,shelf,beltWidth(shelf)*across),ratio))
    patch(fabric,26,8,(along,ratio)=>{
      const depth=mix(0.749,shelf,along)
      return interpolate([side*(beltWidth(depth)-0.022),0.695+0.113*along,depth],cap(side,depth,beltWidth(depth)),ratio)
    })
  }
  patch(graphite,61,9,(along,ratio)=>interpolate(dash(along,1),[(2*along-1)*0.731,0.441,-0.478],ratio))
  slab(lens,[0,0.624,-0.431],[0.284,0.136,0.048])
  for(const lateral of [-2,-1,0,1,2]){
    const center=-0.362+lateral*0.084,size=lateral===0?0.056:0.037
    const level=0.711-0.003*lateral**2
    const bezel=(angle,ratio,push=0)=>[center+size*ratio*Math.cos(angle),level+size*ratio*Math.sin(angle),-0.408+push]
    patch(black,31,5,(around,ratio)=>bezel(tau*around,ratio))
    line(aluminum,steps(31,around=>bezel(tau*around,1,0.002)),0.0035,35)
    if(!lateral){
      for(let tick=0;tick<=24;tick++){
        const angle=(1.232-0.061*tick)*Math.PI
        line(tick>20?lipstick:silver,[bezel(angle,tick%3?0.779:0.661,0.002),bezel(angle,0.901,0.002)],0.0012)
      }
      coachTools({parent}).pointer(lipstick,bezel(0,0,0.004),0.773*size,0.732)
    }
  }
  slab(black,[0,0.431,-0.084],[0.184,0.093,0.76])
  line(aluminum,[[0,0.482,-0.201],[0,0.542,-0.165]],0.015)
  oval(fabric,[0,0.546,-0.162],[0.031,0.038,0.043])
  const wheel=(angle,radius=1)=>[-0.362+0.177*radius*Math.cos(tau*angle),0.738+0.173*radius*Math.sin(tau*angle),-0.271-0.031*radius*Math.sin(tau*angle)]
  const finishWheel=beginSteering(parent,wheel(0,0),0.031/0.173)
  line(fabric,steps(55,angle=>wheel(angle)),0.019,62)
  line(lipstick,steps(7,ratio=>wheel(0.239+0.022*ratio)),0.0198,8)
  for(const angle of [0,0.5,0.75])line(graphite,[wheel(angle,0),wheel(angle)],0.021)
  for(const side of [-1,1]){
    const paddle=(across,ratio)=>offset(wheel((side<0?0.5:0)+side*(ratio-0.426)*0.195,0.606+across*0.139),0,0,-0.046)
    patch(aluminum,6,16,paddle)
    line(graphite,[paddle(0,0.416),offset(wheel(0,0),0,0,-0.046)],0.008)
    for(const level of [0,1]){
      const knob=offset(wheel(side<0?0.5:0,0.616),0,-0.017-0.042*level,0.018)
      line(graphite,[knob,wheel(side<0?0.5:0,0.471)],0.013)
      oval(black,knob,[0.022,0.022,0.009])
      line(level?lipstick:silver,steps(19,around=>offset(knob,0.017*Math.cos(tau*around),0.017*Math.sin(tau*around),0.006)),0.002,21)
    }
  }
  oval(black,wheel(0,0),[0.073,0.059,0.046])
  finishWheel()
  line(black,[wheel(0,0),[-0.362,0.639,-0.469]],0.039)
  line(black,[crown(1,-0.156,0),[0,1.081,-0.304]],0.014)
  oval(black,[0,1.075,-0.317],[0.124,0.041,0.026])
  oval(silver,[0,1.075,-0.306],[0.117,0.035,0.018])
}
