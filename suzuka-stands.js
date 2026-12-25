import {addSpectator,setCrowdRange} from './suzuka-spectators.js'
import {addCStandEnd} from './suzuka-c-stand.js'
import {attachSpeedBoard} from './suzuka-speed-board.js'
import {MeshStandardMaterial} from 'three'
import {detachedStructure,reserveFootprint} from './circuit-structures.js'
import {suzukaSites} from './suzuka-sites.js'
import {roadHeight,pitShoulder} from './surface.js'

const white=0xeeeedd,steel=0x757f85,concrete=0x95968f,black=0x20282c,red=0xc33332
const coats=[red,0xcf2527,0xf2eade,0x274a72,0x33363d,0xee9d24,0x202530,0xb92732,0x5f6d73]
const letters={D:['110','101','101','101','110'],E:['111','100','110','100','111'],I:['111','010','010','010','111'],M:['10001','11011','10101','10001','10001'],R:['110','101','110','101','101']}

// The front of each object is local +Z. Rotating around Y by a quarter
// turn makes the front face the road on either side, with X along the rows.
function locate(path,site){
  const f=site.station/path.step,i=Math.floor(f),t=f-i
  const a=path.get(i),b=path.get(i+1),read=k=>a[k]+(b[k]-a[k])*t
  const angle=Math.atan2(read('rz'),read('rx'))
  const across=site.side*(read('width')+5.52+site.extra+site.depth*.5)
  const origin={x:read('x')+Math.cos(angle)*across,z:read('z')+Math.sin(angle)*across,y:read('y'),yaw:-angle-site.side*Math.PI/2}
  if(site.type==='screen'){
    // Aim toward a car 46 m up the road, using the actual bend. Recess
    // the whole footing by its extra projected depth, including the ends.
    const car=path.get(Math.round((site.station-46)/path.step))
    const target=Math.atan2(car.x-origin.x,car.z-origin.z)-origin.yaw
    const turn=Math.max(-.62,Math.min(.62,Math.atan2(Math.sin(target),Math.cos(target))))
    const setback=.5*(site.span*Math.abs(Math.sin(turn))+site.depth*(Math.cos(turn)-1))
    origin.x+=Math.cos(angle)*setback*site.side
    origin.z+=Math.sin(angle)*setback*site.side
    origin.yaw+=turn
  }
  return origin
}

function buildStand({box,beam,face,detail},site,wet){
  const {span,depth,rows,blocks}=site,front=depth*.5,back=-front,top=.88+(rows-1)*.42
  const seat=({C:0x438457,D:0x898c7c,E:white,I:0x398759,M:0x97a6a6,R:0x458786})[site.label[0]]
  const spacing=span/blocks,near=detail?[]:null
  let seed=Math.round(site.station*179)
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  box(0,.32,0,span,.64,depth,concrete)
  for(let row=0;row<rows;row++){
    const z=front-1.4-row*.85,y=.88+row*.42
    box(0,(y+.6)/2,z,span,y-.6,.85,row%2?0xa7a9a0:0xb3b1a6)
    for(let block=0;block<blocks;block++){
      const x=(block+.5)*spacing-span/2
      box(x,y+.22,z,spacing-1.3,.16,.42,seat)
      box(x,y+.116,z,spacing-1.5,.23,.19,steel)
      // Keep seat occupancy deterministic, including at the detail transition.
      const count=Math.floor((spacing-1.6)/(detail?.62:.87))
      for(let n=0;n<count;n++){
        if(random()<.15)continue
        const u=x+(n+.5-count*.5)*(spacing-1.6)/count,v=y+.74+random()*.18,w=.176+.055*random()
        const shirt=coats[Math.floor(random()*coats.length)],skin=random()<.55?0xc59874:0x815f4a
        const cap=detail?(random()<.22?red:black):null
        const pose=((n*23+row*7+block*17)%31)/30
        addSpectator(face,near,u,y,z,v-y,w,shirt,skin,cap,pose,wet)
      }
    }
  }
  box(0,top/2,back+.55,span,top,1.12,concrete)
  for(const [z,h] of [[front-.14,.64],[back+.16,top]]){
    const posts=Math.ceil(span/3)
    for(let i=0;i<=posts;i++)box((i/posts-.5)*span,h+.53,z,.07,1.06,.07,steel)
    for(const level of [.56,1.04])box(0,h+level,z,span,.056,.056,white)
  }
  for(const side of [-1,1]){
    const x=side*(span/2-.06)
    beam([x,1.85,front-.9],[x,top+1.05,back+.85],.082,white)
    for(let i=0;i<rows;i+=2)box(x,1.36+i*.42,front-1.4-i*.85,.064,1.1,.064,steel)
  }
  // C has a return panel facing cars leaving Turn 2, as well as the track-facing sign.
  const glyph=site.label==='D2'?letters.D.map((row,i)=>row+'0'+['111','001','111','100','111'][i]):letters[site.label[0]]
  const pitch=site.label==='D2'?.269:.34
  for(const side of [-1,1]){
    if(site.label==='C'){
      addCStandEnd({box,beam,face,detail,near},side,span/2,back,top)
      continue
    }
    const x=side*(span/2-1.45)
    box(x,top+1.49,back+.18,2.32,2.33,.12,0x183d5f)
    for(const dx of [-.78,.78])box(x+dx,top+.76,back+.086,.085,1.52,.096,steel)
    glyph.forEach((line,j)=>[...line].forEach((cell,k)=>{
      if(cell==='1')box(x+pitch*(k-(line.length-1)/2),top+1.49+.34*(2-j),back+.25,pitch+.003,.343,.04,white)
    }))
  }
  // The benches leave a 1.30 m break between blocks. Centre intermediate
  // risers in it, with the rail on one edge so the passage stays clear.
  if(detail)for(let block=1;block<blocks;block++){
    const x=block*spacing-span/2
    const edge=x-.529
    for(let row=0;row<rows-1;row++){
      const y=.88+row*.42,z=front-1.4-row*.85
      box(x,y+.105,z-.215,1.04,.21,.42,0xc7c5b8)
      box(x,y+.218,z-.028,1.03,.016,.045,0xe6bc43)
    }
    for(let row=0;row<rows;row++){
      const y=.88+row*.42,z=front-1.4-row*.85
      if(row%2===0||row===rows-1)box(edge,y+.5,z,.053,1,.053,steel)
    }
    const start=front-1.4,end=start-(rows-1)*.85
    beam([edge,1.88,start],[edge,top+1,end],.067,white)
    beam([edge,1.4,start],[edge,top+.52,end],.048,steel)
  }
  if(near){
    let extraIndices=0
    for(const [corners,tint] of near){face(corners,tint);extraIndices+=3*(corners.length-2)}
    return extraIndices
  }
  return 0
}
function screen({box,beam,detail}){
  for(const x of [-3.6,3.6]){
    box(x,3.8,0,.28,7.6,.31,steel)
    beam([x,0,-1.18],[x,4.2,0],.2,steel)
  }
  box(0,5.56,0,10.35,5.87,.66,black)
  box(0,5.56,.35,9.99,5.53,.052,0x172833)
  if(detail){
    // Rear service catwalk and stiffeners above the existing concrete pad.
    box(0,2.65,-.83,9.96,.15,.94,steel)
    // Tie the deck into the main uprights. The fixed ladder reaches the
    // open left end of the gallery without crossing the diagonal braces.
    for(const s of [-1,1]){
      const x=3.6*s
      beam([x,2.55,0],[x,2.55,-1.26],.135,steel)
      beam([x,1.54,0],[x,2.55,-1.22],.12,steel)
    }
    for(const z of [-1.18,-.52]){
      box(-5.05,1.86,z,.078,3.72,.078,steel)
      box(-5.05,.085,z,.24,.17,.24,concrete)
      beam([-5.05,2.61,z],[-4.81,2.61,z],.09,steel)
      beam([-5.05,3.72,z],[-4.72,3.72,z],.063,white)
    }
    for(let i=1;i<=9;i++)beam([-5.05,2.725*i/9,-1.18],[-5.05,2.725*i/9,-.52],.048,white)
    for(const y of [3.22,3.72])beam([4.72,y,-1.23],[4.72,y,-.39],.064,white)
    for(const s of [-1,1])beam([s*4.72,2.72,-.39],[s*4.72,3.72,-.39],.064,steel)
    box(0,2.79,-1.264,9.96,.13,.054,steel)
    // An enclosed controller sits between the uprights, with the cable
    // tray routed up the rear face rather than across the display.
    box(2.32,.12,-.43,1.26,.24,.78,concrete)
    box(2.32,.91,-.43,1.07,1.34,.56,0x94a09e)
    box(2.32,1.62,-.43,1.16,.085,.65,white)
    for(const x of [2.07,2.57]){
      box(x,.91,-.722,.48,1.22,.034,0x728386)
      for(let i=0;i<4;i++)box(x,.45+i*.062,-.747,.36,.026,.021,black)
      beam([x,1.65,-.44],[x,2.58,-.44],.057,black)
    }
    for(let i=-2;i<=2;i++){
      const x=2.36*i
      box(x,5.59,-.384,.105,5.8,.12,steel)
      beam([x,2.72,-1.23],[x,3.72,-1.23],.064,steel)
      if(i<2)beam([x,2.78,-.44],[x+2.36,8.37,-.44],.105,steel)
    }
    for(const y of [3.22,3.72])box(0,y,-1.23,9.54,.063,.063,white)
    for(const side of [-1,1]){
      box(side*4.86,5.56,.403,.106,5.48,.13,black)
      box(side*4.83,5.56,-.87,.062,1.32,.56,steel)
      for(let j=0;j<5;j++)box(side*4.79,5.11+j*.22,-.87,.06,.082,.47,black)
      box(side*4.83,5.56,-.56,.11,1.32,.51,steel)
    }
  }
  box(0,8.53,0,10.39,.12,.8,steel)
}
function workshop({box,beam,face,detail}){
  const plaster=0xddd9c8,tiles=0x46525d,shade=0x333d44,paving=0x999a93
  const depth=9.8,wall=4.26,rise=1.19,bay=4.28,doorHeight=3.41,width=15.24
  box(0,.025,0,4.36,.05,10.8,paving)
  for(const center of [-9.1,9.1]){
    const left=center-width/2,right=center+width/2,back=-depth/2,front=depth/2
    box(center,.055,0,width,.11,depth,paving)
    // Steel frames run through the piers between doors. Keep the central
    // entrance clear, including the top of its partly retracted shutter.
    if(detail)for(const offset of [-7.34,-2.47,2.47,7.34]){
      const x=center+offset
      for(const sign of [-1,1]){
        const foot=sign*(front-.35)
        box(x,wall/2,foot,.142,wall,.138,shade)
        beam([x,wall-.19,foot],[x,wall+rise-.188,0],.132,steel)
        beam([x,wall-.88,foot],[x,wall+.095,foot*.76],.098,steel)
        box(x,.17,foot,.34,.13,.34,steel)
      }
      beam([x,wall-.49,back+.35],[x,wall-.49,front-.35],.105,shade)
      for(const sign of [-1,1])beam([x,wall-.49,0],[x,wall+.33,sign*2.54],.082,steel)
    }
    for(const x of [left+.1,right-.1])box(x,wall/2,0,.2,wall,depth,plaster)
    box(center,wall/2,back+.11,width,.999*wall,.22,plaster)
    box(center,(wall+doorHeight)/2,front-.085,width,wall-doorHeight,.17,plaster)
    // The outer piers end exactly at the jambs. Reusing the frame centres
    // here used to cover the last 34 cm of each outer shutter and its trim.
    const pier=width/2-4.94-bay/2
    for(const sign of [-1,1]){
      box(center+sign*(width-pier)/2,doorHeight/2,front-.085,pier,doorHeight,.17,plaster)
      box(center+sign*2.47,doorHeight/2,front-.085,4.94-bay,doorHeight,.17,plaster)
    }
    for(const dx of [-4.94,0,4.94]){
      const x=center+dx,open=center<0&&dx===0
      for(const s of [-1,1])box(x+s*bay/2,doorHeight*.5,front+.024,.07,doorHeight,.16,steel)
      box(x,doorHeight,front+.02,bay+.12,.14,.16,steel)
      if(open){
        box(x,doorHeight-.33,front-.18,bay,.42,.12,steel)
        box(x,doorHeight-.076,front-.19,bay,.16,.22,shade)
        box(x,doorHeight-.553,front-.18,bay,.044,.145,shade)
        if(detail){
          for(const sign of [-1,1]){
            const track=x+sign*(bay/2-.045)
            beam([track,doorHeight-.112,front-.27],[track,doorHeight-.112,.52],.075,steel)
            beam([track,doorHeight-.112,.52],[track,wall-.125,.52],.063,shade)
            // Parallel floor markings delineate the workshop's open bay.
            box(x+sign*1.61,.115,.06,.074,.01,8.92,0xe4c470)
          }
          for(let k=0;k<6;k++)box(x,doorHeight-.164-.064*k,front-.111,bay-.07,.022,.034,concrete)
          for(const v of [-2.48,1.17]){
            box(x,3.76,v,2.43,.128,.23,steel)
            box(x,3.684,v,2.24,.048,.17,white)
            for(const sign of [-1,1])beam([x+sign*.98,3.8,v],[x+sign*.98,wall+rise-.11-rise*Math.abs(v)/(front+.27),v],.055,shade)
          }
        }
        box(x,.11,front+.11,bay,.13,.51,concrete)
        box(x,1.08,back+.7,3.14,2.03,.37,shade)
        if(detail){
          box(x,1.17,back+.79,3.33,.115,.63,red)
          for(const s of [-1,1])box(x+s*1.25,2.39,back+.18,.59,.13,.24,white)
        }
      }else{
        box(x,doorHeight/2,front-.09,bay,doorHeight,.12,steel)
        box(x,2.61,front-.021,bay-.18,.72,.035,0x375663)
        if(detail){
          for(let i=1;i<=5;i++)box(x,i*.39,front-.014,bay-.07,.03,.04,0x9eaaaa)
          for(const s of [-1,1]){
            box(x,2.61+s*.383,front-.004,bay-.16,.048,.064,shade)
            box(x+s*1.36,2.61,front+.005,.054,.715,.053,steel)
            box(x+s*1.75,.52,front+.016,.294,.062,.093,shade)
          }
          box(x,.113,front-.009,bay,.16,.119,shade)
        }
      }
    }
    const xmin=left-.20,xmax=right+.20,zmax=front+.27,yTop=wall+rise
    // Continuous eaves on the long elevations. The gable ends face the alley and the outer verge.
    const a=[xmin,wall,zmax],b=[xmax,wall,zmax],c=[xmax,yTop,0],d=[xmin,yTop,0]
    const e=[xmin,wall,-zmax],f=[xmax,wall,-zmax]
    for(const corners of [[a,b,c,d],[d,c,f,e]]){
      face(corners,tiles)
      const underside=corners.map(([x,y,z])=>[x,y-.09,z])
      face(underside.slice().reverse(),shade)
      // Close fascia and verge edges around both pitched panels. Omit the
      // shared ridge, which is covered by the longitudinal ridge cap.
      for(let j=0;j<4;j++){
        const k=(j+1)%4
        if(corners[j][2]===0&&corners[k][2]===0)continue
        face([corners[j],underside[j],underside[k],corners[k]],tiles)
      }
    }
    face([[left,wall,-depth/2],[left,wall,depth/2],[left,yTop,0]],plaster)
    face([[right,wall,depth/2],[right,wall,-depth/2],[right,yTop,0]],plaster)
    box(center,yTop-.004,0,width+.43,.12,.17,tiles)
    for(const [x,sign] of [[xmin,-1],[xmax,1]]){
      for(const v of [-zmax,zmax])beam([x,wall-.042,v],[x,yTop-.042,0],.105,steel)
      if(!detail)continue
      const outer=x-sign*.2
      // High-level gable louvres, recessed side glazing and a projecting sill.
      box(outer+sign*.028,wall+.433,0,.068,.524,1.426,shade)
      for(let i=0;i<5;i++)box(outer+sign*.071,wall+.229+i*.098,0,.069,.043,1.331,steel)
      for(const v of [-1.95,1.95]){
        box(outer+sign*.027,2.665,v,.063,.887,2.423,steel)
        box(outer+sign*.061,2.665,v,.029,.758,2.301,0x3d6270)
        box(outer+sign*.096,2.195,v,.206,.072,2.52,concrete)
        for(const dv of [-.576,0,.576])box(outer+sign*.086,2.665,v+dv,.04,.775,.052,plaster)
      }
    }
    if(detail)for(const s of [-1,1]){
      const widthStep=(xmax-xmin)/22
      for(let i=1;i<22;i++){
        const x=xmin+i*widthStep
        beam([x,wall+.012,s*zmax],[x,yTop+.012,0],.032,0x58626c)
      }
    }
    for(const s of [-1,1]){
      const z=s*zmax
      beam([xmin,wall-.012,z],[xmax,wall-.012,z],.12,steel,true)
      if(detail)for(const x of [left+.21,right-.21]){
        beam([x,.21,z],[x,wall-.05,z],.083,steel,true)
        beam([x,.21,z],[x,.096,z+s*.15],.087,steel,true)
        box(x,.042,z+s*.138,.298,.084,.269,shade)
        for(const h of [.74,2.31,3.79])box(x,h,z-s*.115,.122,.046,.336,steel)
      }
    }
    box(center,wall-.22,front+.085,width,.22,.15,red)
  }
}

function shoulders(scene,path,settings){
  const t=path.track.landmarks
  const spans=[[t[1].distance-32,t[1].exit+93,-1],[t[6].entry-25,t[6].exit+17,1],
    [t[10].distance+8,t[10].exit+46,1],[t[12].entry-9,t[13].exit+20,1]]
  const material=new MeshStandardMaterial({vertexColors:true,roughness:settings.wet?.42:.82,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
  const mesh=detachedStructure(false,material,({face})=>{
    for(const [start,end,side] of spans){
      const vertex=(i,offset)=>{
        const p=path.get(i),lateral=(p.width+offset)*side
        return [p.x+p.rx*lateral,roadHeight(p,lateral,path.track.width+5.52)+.002,p.z+p.rz*lateral]
      }
      for(let i=Math.ceil(start/path.step);i<Math.floor(end/path.step);i++){
        if(pitShoulder(path.track,i*path.step,side))continue
        const strip=[vertex(i,1.07),vertex(i,1.466),vertex(i+1,1.466),vertex(i+1,1.07)]
        face(side<0?strip.reverse():strip,i%5?0x24916d:0x288c6c)
      }
    }
  })
  mesh.name='suzuka-painted-shoulders';scene.add(mesh)
}

export function addSuzukaSpectatorSites(scene,path,settings={}){
  if(path.track.id!=='JP')return
  shoulders(scene,path,settings)
  const detail=settings.quality>.8,material=new MeshStandardMaterial({vertexColors:true,roughness:settings.wet?.48:.77,metalness:.065})
  const groups=suzukaSites(path.track).map(site=>{
    const {x,y,z,yaw}=locate(path,site),{span,depth}=site
    let extraIndices=0
    const mesh=detachedStructure(detail,material,kit=>{
      kit.box(0,-.5,0,span,1,depth,concrete)
      if(site.type==='stand')extraIndices=buildStand(kit,site,settings.wet)
      else if(site.type==='screen')screen(kit)
      else workshop(kit)
    })
    mesh.name=site.id;mesh.position.set(x,y,z);mesh.rotation.y=yaw
    mesh.matrixAutoUpdate=false;mesh.updateMatrix();scene.add(mesh)
    reserveFootprint(scene,x,z,yaw,span,depth)
    const farCount=extraIndices?mesh.geometry.index.count-extraIndices:0
    if(farCount)mesh.geometry.setDrawRange(0,farCount)
    const board=site.type==='screen'?attachSpeedBoard(mesh,site.station,path.track.length):null
    return {mesh,site,farCount,board,limit:(site.range*(detail?1:.65))**2}
  })
  const previous=scene.userData.fitWoodlandRoots
  scene.userData.fitWoodlandRoots=(surface,shade,water)=>{
    delete scene.userData.fitWoodlandRoots
    previous?.(surface,shade,water)
    for(const {mesh,site:{span,depth}} of groups){
      const {x,z}=mesh.position,c=Math.cos(mesh.rotation.y),s=Math.sin(mesh.rotation.y)
      let high=-Infinity,low=Infinity
      for(let i=0;i<=Math.ceil(span/3);i++)for(const v of [-depth*.5,0,depth*.5]){
        const u=span*(i/Math.ceil(span/3)-.5),y=surface(x+c*u+s*v,z-s*u+c*v)
        if(Number.isFinite(y)){high=Math.max(high,y);low=Math.min(low,y)}
      }
      if(!Number.isFinite(high))continue
      mesh.position.y=high+.08
      const pos=mesh.geometry.attributes.position
      for(let i=0;i<24;i++)if(pos.getY(i)<0)pos.setY(i,low-.25-mesh.position.y)
      pos.needsUpdate=true;mesh.geometry.computeBoundingSphere();mesh.updateMatrix()
    }
  }
  const update=scene.userData.update
  scene.userData.update=sim=>{
    update?.(sim)
    if(!Number.isFinite(sim?.x)||!Number.isFinite(sim?.z))return
    for(const {mesh,limit,farCount,board} of groups){
      const d2=(sim.x-mesh.position.x)**2+(sim.z-mesh.position.z)**2
      mesh.visible=d2<limit
      if(board&&mesh.visible)board(sim,d2)
      setCrowdRange(mesh,farCount,d2)
    }
  }
}
