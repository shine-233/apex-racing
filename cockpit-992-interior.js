import {BufferGeometry,Float32BufferAttribute,Mesh,PlaneGeometry,Vector3} from 'three'
import {rsCrest} from './gt3-detail.js'

// Work in cockpit-blender.py's local millimetres. A surface is a sequence of
// cross sections, counterclockwise as seen from the driver. Accumulate the
// repeating slats, thread and knurling directly in the parent finish batches.
function trim(parent,name){
  const parts=new Map()
  function skin(finish,sections,{open=false,caps=false,flip=false}={}){
    if(!parts.has(finish))parts.set(finish,{xyz:[],uv:[],faces:[]})
    const {xyz,uv,faces}=parts.get(finish)
    const start=xyz.length/3,n=sections[0].length
    const triangle=(a,b,c)=>flip?faces.push(a,c,b):faces.push(a,b,c)
    for(let j=0;j<sections.length;j++){
      for(let i=0;i<n;i++){
        const [x,y,z]=sections[j][i]
        xyz.push(.001*x,.001*y,.001*z)
        uv.push(i/(open?n-1:n),j/(sections.length-1))
        if(!j||open&&i===n-1)continue
        const a=start+j*n+i,b=start+j*n+(i+1)%n
        triangle(a-n,b-n,b);triangle(a-n,b,a)
      }
    }
    if(caps){
      const last=xyz.length/3-n
      for(let i=1;i<n-1;i++){
        triangle(start,start+i+1,start+i)
        triangle(last,last+i,last+i+1)
      }
    }
  }
  function border(finish,point,width,height,radius,profile,steps=4,caps=false){
    const sections=profile.map(([inset,z])=>{
      const r=Math.max(.1,radius-inset),x=width/2-inset-r,y=height/2-inset-r
      const row=[]
      for(let q=0;q<4;q++)for(let i=0;i<=steps;i++){
        const a=(q+i/steps)*Math.PI/2
        row.push(point((q===0||q===3?x:-x)+r*Math.cos(a),(q<2?y:-y)+r*Math.sin(a),z))
      }
      return row
    })
    skin(finish,sections,{caps})
  }
  function key(finish,point,w,h,r,back,front,bevel,steps=2){
    border(finish,point,w,h,r,[[0,back],[0,front-bevel],[.3*bevel,front-.3*bevel],[bevel,front]],steps,true)
  }
  function pipe(finish,points,radius,segments=6,normal=[0,0,1]){
    const path=points.map(p=>new Vector3(...p)),up=new Vector3(...normal)
    const direction=new Vector3(),across=new Vector3(),rise=new Vector3()
    skin(finish,path.map((p,i)=>{
      direction.subVectors(path[Math.min(i+1,path.length-1)],path[Math.max(0,i-1)]).normalize()
      across.crossVectors(up,direction).normalize()
      rise.crossVectors(direction,across)
      return Array.from({length:segments},(_,step)=>{
        const a=step*Math.PI*2/segments
        return p.clone().addScaledVector(across,radius*Math.cos(a)).addScaledVector(rise,radius*Math.sin(a)).toArray()
      })
    }),{caps:true})
  }
  function seam(finish,count,path,radius,normal){
    for(let i=0;i<count;i++){
      const points=[.12,.5,.88].map(t=>path((i+t)/count,t===.5?.16:-.43))
      pipe(finish,points,radius,4,normal)
    }
  }
  function mount(){
    for(const [finish,{xyz,uv,faces}] of parts){
      const surface=new BufferGeometry()
      surface.setAttribute('position',new Float32BufferAttribute(xyz,3))
      surface.setAttribute('uv',new Float32BufferAttribute(uv,2))
      surface.setIndex(faces);surface.computeVertexNormals()
      const mesh=new Mesh(surface,finish)
      mesh.name=name
      parent.add(mesh)
    }
  }
  return {skin,border,key,pipe,seam,mount}
}

function at(x,y,z,roll=0){
  const c=Math.cos(roll),s=Math.sin(roll)
  return (u,v,w)=>[x+c*u-s*v,y+s*u+c*v,z+w]
}

// The deck rolls under the PCM face. Fit both demister apertures around the
// stopwatch feet. The HD deck is 78.7 mm above the centre of the display.
export function media992(center,{lining,black,anodized,thread}){
  const {key,border,seam,pipe,mount}=trim(center,'992-media-surround')
  const deck=(x,y,z)=>[x-7,78.19+z,-86-y]
  key(lining,deck,277.6,162.8,21.4,-19.5,0,3.8,6)
  for(const side of [-1,1]){
    const duct=at(side*97,11,0,side*.071)
    const point=(x,y,z)=>deck(...duct(x,y,z))
    key(black,point,53,99,7,-1,.69,.62,4)
    border(anodized,point,54.6,100.6,7.3,[[0,-.8],[.4,.78],[1,1.32],[1.75,.71],[1.8,-.7]])
    for(let i=-6;i<=6;i++){
      const width=47.2-.18*i-1.6*(i/6)**6
      const blade=(x,y,z)=>point(x,i*7+.964*y+.267*z,.964*z-.267*y)
      key(lining,blade,width,3.14,1.01,.08,2.32,.5,1)
    }
    for(const x of [-10,10])key(anodized,(u,v,w)=>point(x+u,v,w),.92,89,.34,.51,1.16,.22,1)
  }
  seam(thread,43,(t,rise)=>deck(248*t-124,-73+2*(2*t-1)**8,.21+rise),.48,[0,1,0])
  pipe(black,[deck(-121,-77.7,-.22),deck(121,-77.7,-.22)],.61,5,[0,1,0])

  // Keep the inner lip outside the 10.9 inch live image. Leave the piano
  // keys and their individual HD visibility groups independent of this rim.
  border(black,at(0,0,0),268.3,147.6,6.2,[[0,-10],[0,2.95],[1.46,4.93],[4.2,5.41],[5.6,4.75],[5.7,.8]],6)
  border(anodized,at(0,0,0),267.5,147,5.55,[[0,3],[.14,4.78],[.8,5.33],[1.43,4.81],[1.49,3]],6)
  border(black,at(0,-82,0),172.3,19,4,[[0,-4],[.41,11.6],[1.39,12.7],[2.85,12.6],[3.01,2]])
  border(anodized,at(0,-113,0),244.4,42.9,6.7,[[0,0],[.6,14.7],[1.55,19.5],[2.92,20.25],[4.2,17.5],[4.34,5]])
  for(const side of [-1,1])for(let i=-3;i<=3;i++){
    // Black backing ends at 16 mm and the adjustment bar begins at 18 mm.
    key(black,at(side*61+i*14,-113,0),1.22,34,.52,15.5,16.92,.25,1)
  }
  mount()
}

// A long driver outlet and a shorter, reversed passenger outlet. The
// back wall is recessed, with upright jet guides behind the horizontal fins.
export function outlet992(root,side,{black,anodized,alloy,rubber}){
  const {pipe,key,border,mount}=trim(root,side<0?'992-driver-duct':'992-passenger-duct')
  const passenger=side>0,w=passenger?36:79
  const duct=at(passenger?638:-411,-241,-541)
  const place=(x,y,roll=0)=>{
    const local=at(x,y,0,roll)
    return (u,v,z)=>duct(...local(u,v,z))
  }
  const rail=[[-w+3,-24],[-w*.54,-27],[w-21,-27],[w-9,-26.8],[w-2,-24],
    [w+2,-20],[w+6,-9],[w+8,7],[w+9,23]]
  for(const [finish,radius,depth] of [[black,3.44,30.86],[anodized,.99,33.81]]){
    pipe(finish,rail.map(([x,y])=>duct(-side*x,y,depth)),radius,7)
  }
  const axis=passenger?-2:8,span=passenger?66:143
  for(let x=axis-span/2+8;x<axis+span/2-4;x+=12){
    key(rubber,place(x,4),1.62,51,.74,23.8,28.8,.62,1)
  }
  for(let i=0;i<6;i++){
    const y=35-i*10
    const fin=(x,h,z)=>duct(axis+x,y+.975*h+.22*(z-33),33-.22*h+.975*(z-33))
    key(anodized,fin,span+(i<4?2:0),2.46,1,24,33.81,.86,2)
    key(rubber,fin,span-.65,1.4,.58,33.45,34,.24,1)
  }
  const handle=place(14,8)
  key(black,handle,36.96,8.15,1.88,31.6,38.33,.84,3)
  border(anodized,handle,37,8.27,1.9,[[0,34],[0,38.13],[.89,39.06],[1.46,38.93],[1.61,35.6]],3)
  for(let i=-7;i<=7;i++)key(rubber,place(14+i*2,8,-.29),.87,5.19,.41,37.3,38.7,.29,1)
  key(alloy,place(14,11.38),29.7,.59,.25,38.13,38.92,.21,1)
  mount()
}

// Wrap the instrument hood around the two seven-inch panels and drop the
// lower edge beneath the tach. The 3.7 mm LCD covers and the domed crystal
// are still drawn by the live instrument pass in both renderers.
export function binnacle992(cluster,{lining,black,anodized,alloy}){
  const {pipe,skin,mount}=trim(cluster,'992-instrument-recess')
  const lip=[[70,54.7],[121,54.7],[178,54.7],[204,54.5],[210,54],[214,51],[215,44],
    [215,-46],[213,-52.5],[208,-54.2],[167,-54.9],[104,-55.8],[72,-57],[62,-59],
    [54,-63.5],[43,-67.3],[26,-67.8],[0,-68]]
  const shoulder=[[15,67.1],[28,63.2],[37,58.7],[45,55.8],[56,54.8],[70,54.7]]
  const arc=[...shoulder.map(([x,y])=>[-x,y]).reverse(),[0,68.7],...shoulder]
  pipe(black,arc.map(([x,y])=>[x,y,.91]),2.72,8)
  skin(lining,[[0,0],[1,-7],[5.6,-23],[9.3,-48.7]].map(([flare,z])=>
    arc.map(([x,y])=>[x*(1+flare/70),y+flare*.6,z])),{open:true,flip:true})
  for(const side of [-1,1]){
    const rows=[[.22,0],[.95,-6.9],[5.64,-23],[9.33,-48.7]].map(([flare,z])=>
      lip.slice(0,15).map(([x,y])=>[side*(x+flare),y+Math.sign(y)*flare*.6,z]))
    skin(lining,rows,{open:true,flip:side>0})
    pipe(black,lip.map(([x,y])=>[side*x,y,.91]),2.95,8)
    pipe(anodized,lip.slice(8).map(([x,y])=>[side*x,y-.86,3.7]),.74)
    // A swept fillet closes the gap between each flat panel and the central
    // round gauge, stopping just behind the plane of the illuminated faces.
    const boundary=[[74,54],[64.4,50.6],[60.1,43.7],[58.8,33.4],[58.7,17],
      [58.7,-17],[58.8,-33.4],[60.1,-43.7],[64.4,-51.6],[73,-55.8]]
    skin(black,[[0,1.46],[2,.84],[8,-3.6],[11,-11]].map(([inset,z])=>
      boundary.map(([x,y])=>[side*(x-inset),y,z])),{open:true,flip:side>0})
  }
  const ring=[[4.44,8.51],[4.34,9.19],[3.75,9.63],[3.54,9.65],[3.4,9.29]]
  skin(alloy,ring.map(([r,z])=>Array.from({length:32},(_,i)=>[r*Math.cos(i*Math.PI/16),r*Math.sin(i*Math.PI/16),z])))
  mount()
}

// Reuse the car's stamped enamel pattern. Reproject its curved bonnet
// coordinates onto a smaller badge, with its point facing the lower spoke.
function hornBadge(wheel,{alloy,amber,red,black}){
  const cap=(side,depth,across,height)=>[side*across*.57,.021+.57*(depth+2.054),.03137+.57*height]
  function patch(material,columns,rows,sample){
    const surface=new PlaneGeometry(1,1,columns,rows)
    const {position,uv}=surface.attributes
    const reverse=sample(1,.5)[0]<sample(0,.5)[0]
    for(let i=0;i<position.count;i++){
      const x=uv.getX(i),y=uv.getY(i)
      position.setXYZ(i,...sample(reverse?1-x:x,1-y))
    }
    surface.computeVertexNormals()
    const mesh=new Mesh(surface,material)
    wheel.add(mesh)
    return mesh
  }
  rsCrest({patch,amber,black},cap,red,alloy)
}

export function wheel992(wheel,materials){
  const {skin,key,border,pipe,seam,mount}=trim(wheel,'992-steering-trim')
  const {lining,black,anodized,alloy,rubber}=materials
  const turn=(finish,profile)=>skin(finish,profile.map(([r,z])=>
    Array.from({length:72},(_,i)=>[r*Math.cos(i*Math.PI/36),r*Math.sin(i*Math.PI/36),z])))
  // The centre pad and the moulded return share the edge of the existing
  // 45 mm rubber cap. The optional HD sleeve slips over this bevel.
  turn(lining,[[49.74,7],[50.97,13.3],[50.5,18.5],[48.85,24.55],[47.28,28.92],
    [45.95,31.06],[44.1,32.02],[43,31.38],[42.97,30.22],[47.85,20.6],[48.71,8.3]])
  turn(anodized,[[47.4,28.02],[46.99,29.93],[45.96,31.6],[45.61,31.8],[45.52,31.27]])
  turn(black,[[43.52,31.4],[43.15,32.03],[42.85,32.12],[42.59,31.58],[42.56,30.82]])
  seam(anodized,15,(t,rise)=>[37*Math.cos(.51+2.12*t),37*Math.sin(.51+2.12*t),31.63+rise],.39)
  hornBadge(wheel,materials)
  for(const side of [-1,1]){
    const horn=at(side*28.8,-9.6,31.68)
    pipe(anodized,[[-2.61,-1.24],[-1.2,-1.24],[2.96,-2.79],[2.96,2.79],[-1.2,1.24],[-2.61,1.24],[-2.61,-1.24]]
      .map(([x,y])=>horn(x,y,0)),.34,5)
    const spar=at(27*side,-104,0,side*.15)
    pipe(anodized,[[12.5,49],[14.9,38],[15.5,6],[14.64,-44.8],[8,-57.14]].map(([x,y])=>spar(side*x,y,.04)),1.16)
    pipe(black,[[13,49.33],[12.62,36.29],[12.1,-33.51],[7,-56.17]].map(([x,y])=>spar(-side*x,y,.06)),1.77)

    // Taper the arms towards the boss. The raised buttons and rotating
    // barrels mount independently on the upper shelf at either thumb.
    const rim=[[54.3,18,2.3],[63.63,24.8,5.9],[69.8,26.7,7.4],[81,27.4,8],
      [133.7,24.81,8.4],[141,23.11,8.7],[145.43,19.36,8.9],[149,13.5,9.1],
      [154,-10.08,9.1],[153.1,-17.12,9.1],[148,-21.8,8.65],[141.1,-24.7,8.22],
      [79.4,-30,6.8],[67,-28.43,5.8],[54,-21,2.6]]
    const perimeter=height=>rim.map(([x,y,z])=>[side*x,y,z+height])
    skin(anodized,[[1.2,.93,-22],[1.27,1.09,-17],[1.25,1.13,-10],[1.07,1.08,-3],[1,1,0]]
      .map(([sx,sy,dz])=>rim.map(([x,y,z])=>[side*(104+(x-104)*sx),y*sy,z+dz])),{caps:true,flip:side>0})
    pipe(black,perimeter(-.12),3.08,7)
    pipe(anodized,perimeter(2.98),.83)
    const housing=at(102.4*side,-2,0)
    key(black,housing,83.3,53.5,10.04,3.62,12.5,2.46,4)
    border(anodized,housing,83.63,53.6,10.2,[[0,8.39],[.24,11.8],[1,13.3],[2.37,14.06],[3.43,13.9],[4.36,12.1],[4.53,8.46]])
    for(const level of [-1,1]){
      border(anodized,at(side*101,level*14,0),28,17.32,4.01,[[0,13.2],[0,16.3],[.71,18.48],
        [1.46,19.32],[2.33,19.09],[2.4,15.45]],3)
    }
    const icon=at(side*74.8,-.5,14.4)
    key(rubber,icon,16.55,27.1,3.9,-2.4,.81,.71,3)
    const stroke=path=>pipe(alloy,path.map(([x,y])=>icon(x,y,1.07)),.48,5)
    if(side>0){
      for(const y of [-3.15,0,3.15])stroke([[-4,y],[4,y]])
    }else{
      stroke([[-4.65,1.67],[-4.28,-1.32],[-2.54,-3.75],[0,-4.57],[2.54,-3.75],[4.28,-1.32],[4.65,1.67]])
      key(alloy,(u,v,h)=>icon(u,v+1.95,h),4.35,8.58,2.08,.76,1.34,.16,3)
      stroke([[0,-4.57],[0,-7.63]])
      stroke([[-2.81,-7.63],[2.81,-7.63]])
    }
  }
  mount()
}

// The PDK gate sits on its own pitched carrier. Keep the suede opening
// below the moving folds and the two existing pairs of thread rows.
export function selector992(bridge,{lining,anodized,black}){
  const {border,pipe,key,mount}=trim(bridge,'992-selector-plinth')
  const gate=(x,y,z)=>[x,z,-y]
  border(anodized,gate,134.4,173.4,16.7,[[0,1.3],[.44,5.16],[2.18,7.23],[4.65,7.69],[6.25,6.61],[6.56,1.32]],5)
  border(lining,gate,124.3,164.4,13,[[0,2.8],[.46,6.48],[2.24,7.16],[5.54,7.23],[9.14,6.78],[10.32,3.01]],5)
  for(const side of [-1,1]){
    key(lining,(x,y,z)=>gate(side*74.6+x,y,z),9,202,4,-12,1.11,1.48,3)
    const rail=[[-93,1.12],[-47,1.56],[62,1.56],[98,1.06]]
    pipe(black,rail.map(([y,z])=>gate(side*75,y,z)),.72,6,[0,1,0])
  }
  mount()
}

// The RS release has a perforated fabric insert in place of the window
// switch bank. Form the faces between the holes so the backing shows through
// at an oblique angle. The latch and bolster stay in release-local space.
export function release992(pull,rs,{lining,anodized,alloy,black,thread,red}){
  const {border,key,pipe,seam,skin,mount}=trim(pull,'992-release-trim')
  border(anodized,at(0,0,0),145.6,53.6,7.4,[[0,3.9],[.55,7.25],[1.78,8.32],[3.08,7.98],[3.22,4]],5)
  const bolster=at(0,36.5,0)
  key(lining,bolster,168.3,15.56,5.3,-6,7.39,2.11,4)
  pipe(black,[bolster(-81,0,7.34),bolster(81,0,7.34)],.85)
  for(const side of [-1,1])seam(thread,26,(t,rise)=>bolster(152*t-76,3.9*side,7.63+rise),.48)
  if(rs){
    const lock=(x,y,z)=>[80.8+.99*x-.14*z,y,4.25+.14*x+.99*z]
    key(black,lock,19,48.6,4.33,-4.76,1.78,1.01,3)
    for(const side of [-1,1]){
      const button=(x,y,z)=>lock(x,y+11.13*side,z)
      key(lining,button,16.01,20.52,2.03,1.22,3.49,.65,3)
      const socket=(x,y,z)=>button(x,y-1.85,z)
      key(anodized,socket,6.75,4.86,1.09,3.3,3.98,.18)
      border(alloy,socket,6.8,4.92,1,[[0,3.81],[0,4.19],[.75,4.16],[.77,3.8]],2)
      pipe(alloy,[[-2.45,0],[-2.45,2.45],[-1.63,3.87],[0,4.35],[1.63,3.87],[2.45,2.45],[2.45,side<0?2:0]]
        .map(([x,y])=>button(x,y,3.96)),.44,5)
    }
    const panel=(x,y,z)=>[x-3,-50.7+.995*y+.1*z,5.1-.1*y+.995*z]
    key(black,panel,143.5,26.1,4.47,-8,-1.34,1.13,4)
    border(anodized,panel,141.3,24.5,3.82,[[0,-1.6],[0,-.22],[.78,.38],[1.76,.07],[2.32,-1.36]])
    key(red,panel,136,20.6,1,-1.75,-1.07,.28)
    const outer=[[2.95,0],[2.95,2.51],[0,2.51],[-2.95,2.51],[-2.95,0],[-2.95,-2.51],[0,-2.51],[2.95,-2.51]]
    for(let row=0;row<4;row++)for(let col=0;col<23;col++){
      const hole=(x,y,z)=>panel((col-11)*5.9+x,(row-1.5)*5.02+y,z)
      const lattice=[outer.map(([x,y])=>hole(x,y,.2))]
      for(const [r,z] of [[1.68,.24],[1.29,-.1],[1.15,-1.26]]){
        lattice.push(outer.map((_,i)=>hole(r*Math.cos(i*Math.PI/4),r*Math.sin(i*Math.PI/4),z)))
      }
      skin(lining,lattice)
    }
  }
  mount()
}
