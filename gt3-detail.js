import {roundGrid} from './coachkit.js'
import {BufferGeometry,Float32BufferAttribute} from 'three'
import {archInset,clamp,ease,mix,quarterPoint} from './gt3-profile.js'

const tau=2*Math.PI

// Compact outlines in the coordinate system used by the cut door film.
// Quantised heights keep the number of horizontal cut bands small.
const g=[[7.26,6],[4.93,6],[3.35,5.8],[2.04,5.4],[1.15,4.8],[.49,4.1],[.1,3.3],[0,2.4],[.21,1.5],[.66,.8],[1.56,.3],[2.89,0],[4.39,0],[5.56,.3],[6.34,.8],[6.9,1.5],[7.18,2.4],[7.25,3.3],[3.81,3.3],[3.44,2.4],[5.55,2.4],[5.25,1.8],[4.63,1.4],[3.76,1.2],[2.84,1.2],[2.14,1.5],[1.78,2.1],[1.8,2.7],[2.13,3.3],[2.91,4.1],[4.15,4.6],[5.19,4.8],[7.17,4.8]]
const t=[[7.63,6],[13.56,6],[13.45,4.8],[11.32,4.8],[11.13,0],[9.54,0],[9.7,4.8],[7.55,4.8]]
const three=[[13.97,6],[17.58,6],[18.73,5.8],[19.36,5.4],[19.55,4.8],[19.45,4.1],[19.08,3.6],[18.43,3.1],[19.02,2.7],[19.32,2.1],[19.21,1.4],[18.72,.8],[17.78,.3],[16.6,0],[13.32,0],[13.46,1.2],[16.45,1.2],[17.3,1.4],[17.66,1.8],[17.56,2.1],[16.86,2.4],[14.51,2.4],[14.6,3.6],[16.97,3.6],[17.57,3.8],[17.83,4.1],[17.73,4.6],[17.27,4.8],[13.79,4.8]]
const r=[[20.32,6],[24.59,6],[25.4,5.8],[25.98,5.4],[26.2,4.8],[26.15,4.1],[25.92,3.6],[25.45,3.1],[24.68,2.7],[24.05,2.7],[26.28,0],[24.03,0],[22.05,2.4],[22.05,3.6],[24.22,3.6],[24.59,3.8],[24.71,4.1],[24.58,4.6],[24.16,4.8],[21.76,4.8],[21.64,0],[20.17,0]]
r.hole=[[20.65,5.6],[24.57,5.6],[25.27,5.4],[25.66,5.1],[25.81,4.6],[25.63,3.8],[25.04,3.3],[24.42,3.1],[23.22,3.1],[25.47,.4],[24.22,.4],[22.42,2.5],[22.42,3.2],[24.29,3.2],[24.9,3.6],[25.07,4.1],[24.83,4.8],[24.18,5.2],[21.42,5.2],[21.3,.4],[20.55,.4]]
const s=[[32.32,6],[29.12,6],[27.91,5.8],[27.08,5.4],[26.57,4.8],[26.41,4.1],[26.53,3.3],[26.94,2.7],[27.79,2.4],[30.48,2.4],[30.76,2.1],[30.77,1.8],[30.58,1.5],[29.95,1.2],[26.3,1.2],[26.39,0],[29.75,0],[30.91,.3],[31.71,.8],[32.12,1.5],[32.27,2.4],[32.04,3.1],[31.58,3.6],[30.81,3.8],[28.48,3.8],[28.04,4.1],[28.19,4.6],[28.81,4.8],[32.17,4.8]]
s.hole=[[31.91,5.6],[29.13,5.6],[28.11,5.4],[27.41,5.1],[26.95,4.6],[26.81,4.1],[26.9,3.6],[27.28,3.1],[27.89,2.8],[30.58,2.8],[31.12,2.4],[31.18,1.8],[30.96,1.4],[30.08,.8],[26.72,.8],[26.76,.4],[29.68,.4],[30.66,.6],[31.39,1.2],[31.75,1.8],[31.86,2.4],[31.67,2.9],[31.32,3.2],[30.72,3.4],[28.36,3.4],[27.63,3.8],[27.63,4.6],[28.03,5.1],[28.73,5.2],[31.86,5.2]]
export const rsMark=[g,t,three,r,s]
export const rsCuts=[g,t,three,r,r.hole,s,s.hole]

// Draft the small raised tail lettering and the number plate as two meshes.
// One quad per printed stroke. The raised lettering also has a bevel and a
// dark return that fits against the curved black strip under the light bar.
const strokes={
  P:['0004444202'],O:['0004444000'],R:['0004444202','2240'],S:['004042020444'],
  C:['44040040'],H:['0004','4044','0242'],E:['44040040','0242'],
  9:['004044040242'],2:['044442020040']
}
function typeGeometry(chars,width,height,weight,surface,depth=0){
  const points=[],indices=[]
  const quad=(a,b,c,d)=>{
    const start=points.length/3
    points.push(...a,...b,...c,...d)
    indices.push(start,start+1,start+2,start,start+2,start+3)
  }
  for(const [letter,center] of chars){
    for(const path of strokes[letter])for(let i=2;i<path.length;i+=2){
      const x=(Number(path[i-2])-2)*width/4+center,y=(Number(path[i-1])-2)*height/4
      const dx=(Number(path[i])-Number(path[i-2]))*width/4,dy=(Number(path[i+1])-Number(path[i-1]))*height/4
      const k=weight*.5/Math.hypot(dx,dy),nx=-dy*k,ny=dx*k
      const rectangle=(spread,z)=>[[x+spread*(nx-ny),y+spread*(ny+nx)],[x-spread*(nx+ny),y-spread*(ny-nx)],
        [x+dx+spread*(ny-nx),y+dy-spread*(ny+nx)],[x+dx+spread*(ny+nx),y+dy+spread*(ny-nx)]]
        .map(([px,py])=>surface(px,py,z))
      const face=rectangle(depth?.82:1,depth)
      quad(...face)
      if(!depth)continue
      const bevel=rectangle(1,depth-.00091),base=rectangle(1,0)
      for(let edge=0;edge<4;edge++){
        const next=(edge+1)%4
        quad(face[edge],face[next],bevel[next],bevel[edge])
        quad(bevel[edge],bevel[next],base[next],base[edge])
      }
    }
  }
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(points,3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

export function rsTailLetters({make},aluminum,face){
  const letters=[...'PORSCHE'].map((letter,i)=>[letter,(i-3)*.089])
  const surface=(x,y,z)=>face(1,x/.817,.704+y,.021+z)
  make(typeGeometry(letters,.046,.019,.0057,surface,.010),aluminum).name='rs-tail-type'
}

export function rsPlate({patch,make,black,graphite,low},silver,lens,apron){
  // Fictional registration. Sit the carrier in the recess, ahead of the
  // central exhaust openings and below the painted rear cross member.
  const plate=(u,v,spread=1,rise=0)=>{
    const x=2*u-1,y=2*v-1,corner=.006*y**10
    return [x*(.246-corner)*spread,.405+.059*y*spread,2.299+rise]
  }
  patch(graphite,30,10,(u,v)=>plate(u,v,1.043)).name='rs-registration-frame'
  patch(silver,30,10,(u,v)=>plate(u,v,1,.0031)).name='rs-registration'
  for(const edge of [0,1]){
    const wall=(u,v,t)=>{
      const tip=plate(u,v,1.043),root=apron(.5+.326*(u-.5),.199+.59*v)
      return tip.map((value,i)=>mix(value,root[i],t))
    }
    patch(black,30,2,(u,t)=>wall(u,edge,t))
    patch(black,2,10,(t,v)=>wall(edge,v,t))
    patch(black,30,1,(u,t)=>plate(u,edge,1,.0031*t))
    patch(black,1,10,(t,v)=>plate(edge,v,1,.0031*t))
  }
  if(low)return
  patch(lens,4,10,(u,v)=>plate(.009+.081*u,v,.983,.0037))
  const chars=[['S',-.173],['R',-.074],['S',-.013],['9',.065],['9',.125],['2',.181]]
  const surface=(x,y)=>[x,.405+y,2.3031]
  make(typeGeometry(chars,.038,.067,.0096,surface),black).name='rs-registration-type'
  for(const y of [-.019,.019])roundGrid(patch,graphite,18,3,(around,radius)=>{
    const theta=tau*around
    return surface(-.124+.014*radius*Math.cos(theta),y+.014*radius*Math.sin(theta))
  },true)
}

// Keep the original cut vinyl and place it in the same coordinates as the
// door pressing. Both sides read left to right. Only the glyph rake mirrors.
export const rsStripe=(side,flank)=>(_,station,height,stand)=>{
  const row=(height-.19)/.0185
  const depth=station+.026-side*.0019*(row-3)
  const lower=.267+.008*depth-.004*depth*depth
  return flank(side,depth,lower+.0212*(row+.22),stand)
}

export function rsInlet({patch,black,graphite,low},face){
  // A single dark moulding joins the centre inlet to the two guide faces.
  // Keep its backing behind the mesh, including when viewed from below.
  const backing=(along,up,push=0)=>{
    const across=2*along-1,span=mix(.971,.903,up**2)
    const outer=ease((Math.abs(across)-.598)/.392)
    const upper=.309+.056*outer
    return face(-1,span*across,mix(.107,upper,up),.0025+push)
  }
  patch(black,80,12,backing).name='rs-nose-plinth'
  if(low)return
  patch(graphite,80,4,(along,t)=>backing(along,1-.037*t,.002+.002*Math.sin(Math.PI*t))).name='rs-nose-return'
  for(const end of [0,1]){
    patch(black,80,1,(along,t)=>backing(along,end,-.009*t))
    patch(black,1,12,(t,up)=>backing(end,up,-.009*t))
  }
}

// The lower part of the round lamp is a fan of optical flutes. A single
// corrugated surface replaces the individual wire cylinders. The paired
// upper lenses sit below the common cover and behind the four DRL points.
export function rsReflector({patch,graphite,black},headlight,aluminum,lens){
  const fan=(across,t,extra=0)=>{
    const angle=(2*across-1)*(.562+.174*t)
    const radius=.392+.338*t
    const groove=.00172*Math.cos(tau*23*across)*Math.sin(Math.PI*t)
    return headlight(Math.sin(angle)*radius,-Math.cos(angle)*radius,-.009+.004*t+groove+extra)
  }
  patch(aluminum,92,7,fan).name='rs-lamp-flutes'
  for(const edge of [0,1]){
    patch(graphite,32,3,(across,t)=>fan(across,edge+(2*edge-1)*.035*t,.0018*Math.sin(Math.PI*t))).name='rs-lamp-sill'
  }
  const rounded=value=>Math.sign(value)*Math.abs(value)**.615
  const socket=(around,radius,height)=>{
    const angle=tau*around
    return headlight(.288*radius*rounded(Math.cos(angle)),.492+.176*radius*rounded(Math.sin(angle)),height)
  }
  roundGrid(patch,black,36,4,(around,t)=>socket(around,t,-.011),true).name='rs-lamp-cassette'
  roundGrid(patch,graphite,36,4,(around,t)=>socket(around,.889+.111*t,-.006+.003*Math.sin(Math.PI*t))).name='rs-lamp-lip'
  for(const side of [-1,1]){
    const optic=(around,radius,height)=>{
      const angle=tau*around
      const x=rounded(Math.cos(angle)),y=rounded(Math.sin(angle))
      return headlight(.119*side+.102*radius*x,.492+.099*radius*y,-.005+height)
    }
    roundGrid(patch,aluminum,24,3,(around,t)=>optic(around,.826+.174*t,.0018*Math.sin(Math.PI*t))).name='rs-lamp-holder'
    roundGrid(patch,lens,24,5,(around,t)=>optic(around,.826*t,.008*(1-t*t)),true).name='rs-lamp-optic'
  }
}

// A small stamped escutcheon, built on the compound curve of the bonnet.
// All four enamel fields and the beaded rim use existing materials.
export function rsCrest({patch,low,amber,black},cap,red,metal){
  const width=t=>.0257*(1-.035*t-.086*t**3-.77*t**6)
  const stamp=(x,y,rise)=>{
    const depth=-2.054-.067*y-.003*x*x*(1-y)
    return cap(x<0?-1:1,depth,Math.abs(x)*width(y),.0021+.002*(1-x*x)+rise)
  }
  patch(metal,12,12,(u,t)=>stamp(2*u-1,t,0)).name='rs-crest-base'
  patch(amber,12,12,(u,t)=>stamp((2*u-1)*.933,.036+.931*t,.00068)).name='rs-crest-field'
  if(low)return
  for(const side of [-1,1]){
    const y=side<0?.501:.162
    for(let band=0;band<4;band++){
      patch(band%2?red:black,4,2,(u,t)=>stamp(side*(.034+.804*u),y+.082*(band+t),.00106))
    }
    const branch=side<0?.178:.516
    for(const row of [0,1,2]){
      patch(black,4,1,(u,t)=>stamp(side*(.123+.659*u),branch+.094*row+.031*t+.028*Math.sin(Math.PI*u),.00109))
    }
  }
  patch(black,9,6,(u,t)=>stamp((2*u-1)*(.315-.207*t**4),.341+.353*t,.00155))
  patch(amber,9,6,(u,t)=>stamp((2*u-1)*(.258-.195*t**4),.362+.296*t,.00187))
  patch(black,6,4,(u,t)=>stamp(-.123+.246*u,.48+.084*t-.057*u,.00216))
}

export function rsQuarterPort({patch,flank,paint,black,graphite,voidMat,low},side){
  const port=(around,radius,push)=>{
    const [depth,height]=quarterPoint(around*tau,radius)
    return flank(side,depth,height,push)
  }
  if(low){
    roundGrid(patch,voidMat,46,8,(around,radius)=>port(around,radius,.007),true).name='rs-quarter-duct'
    roundGrid(patch,graphite,46,5,(around,t)=>port(around,.8+.2*t,.007+.009*Math.sin(Math.PI*t)))
    return
  }
  // The inside surface sits in a depression in the wing. Slant the rear
  // wall further out than the leading wall, leaving a shadow on the floor.
  const floor=(around,radius)=>port(around,.666*radius,-.013+.003*radius**2)
  const rim=(around,t)=>{
    const sweep=.5+.5*Math.cos(tau*around)
    const height=mix(-.010,.004+.006*sweep,t)+.0027*Math.sin(Math.PI*t)
    return port(around,mix(.666,.943,t),height)
  }
  roundGrid(patch,voidMat,48,5,floor,true).name='rs-quarter-duct'
  roundGrid(patch,black,48,5,rim).name='quarter-outlet-wall'
  roundGrid(patch,graphite,48,4,(around,t)=>{
    const height=.007+.003*Math.cos(tau*around)
    return port(around,mix(.943,1.015,t),mix(height,.004,t)+.0015*Math.sin(Math.PI*t))
  }).name='rs-quarter-bezel'
  roundGrid(patch,paint,48,5,(around,t)=>{
    const lift=.004+.0012*Math.cos(tau*around)
    return port(around,mix(1.015,1.17,t),mix(.004,-.005,t*t)+lift*Math.sin(Math.PI*t))
  }).name='rs-quarter-return'
}

// A narrow lip runs out of each arch and over a vertical pressure relief.
// The rear blade is wider, slopes toward the wheel and runs into the sill.
export function rsSideBlade({patch,flank,black,graphite,voidMat,low,amber},side,start,rear){
  const aperture=(along,up,push=0)=>{
    const round=.024*(1-up)**6+.033*up**7
    const top=rear?.584:.601
    const leading=start+.004-(rear?.043:.055)*up**5
    const trailing=start+(rear?.214:.167)-(rear?.041:.024)*up**2-round
    const height=mix(rear?.145:.167,top,up)+.012*along*up-.021*along**6*up**5
    const depth=mix(leading,trailing,along)
    const recess=low?0:archInset(depth-start,height,rear)
    return flank(side,depth,height,.006+push-.687*recess)
  }
  patch(voidMat,12,23,aperture).name=rear?'rs-rear-exit':'rs-front-exit'
  if(!low)for(const end of [0,1]){
    patch(graphite,12,3,(along,t)=>aperture(along,end,mix(-.015,0,t)+.002*Math.sin(Math.PI*t))).name='quarter-outlet-wall'
    patch(black,3,23,(t,up)=>aperture(end,up,mix(-.015,0,t)+.002*Math.sin(Math.PI*t))).name='quarter-outlet-wall'
  }
  const blade=(along,up,wall=1)=>{
    const depth=start+.013+(rear?.174:.134)*along-(rear?.054:.031)*up**2-.012*up**8*along
    const level=mix(rear?.111:.106,rear?.515:.521,up)-.023*up**9*(2*along-1)**4
    const reach=(rear?.048:.054)-.014*up+.009*Math.sin(Math.PI*up)
    const crown=.008*Math.sin(Math.PI*along)
    // Roll the leading edge towards the wheel and taper the trailing lip.
    const thickness=.009+.009*(1-along)**2
    const push=reach+crown-.009*along**3+wall*thickness
    return flank(side,depth,level,push)
  }
  patch(graphite,10,22,blade).name=rear?'rs-rear-sideblade':'rs-front-sideblade'
  if(!low)patch(black,10,22,(along,up)=>blade(along,up,0)).name='quarter-outlet-root'
  for(const end of [0,1]){
    patch(black,3,22,(wall,up)=>blade(end,up,wall)).name='quarter-outlet-end'
    patch(graphite,10,3,(along,wall)=>blade(along,end,wall)).name='quarter-outlet-cap'
  }
  // A continuous shoe joins the full lower blade edge to the floor. The
  // swept heel disappears into the sill, clear of the wheel opening.
  const shoe=(along,across,under=0)=>{
    const tip=blade(along,0,1)
    const depth=start+.008+(rear?.218:.193)*along
    const heel=flank(side,depth,rear?.124:.134,-.031)
    const rise=.0055*Math.sin(Math.PI*across)
    return [mix(tip[0],heel[0],across),
      mix(tip[1],heel[1],across**2)-rise-.008*under,
      mix(tip[2],heel[2],across)]
  }
  patch(graphite,10,7,shoe).name='rs-sideblade-foot'
  patch(black,10,2,(along,t)=>shoe(along,0,t)).name='rs-sideblade-edge'
  if(!low){
    patch(black,10,7,(along,t)=>shoe(along,t,1)).name='rs-sideblade-base'
    for(const end of [0,1])patch(graphite,7,2,(across,t)=>shoe(end,across,t)).name='rs-sideblade-end'
  }
  // Two mounting webs span the gap. The front arch carries the side marker
  // in the upper web, clear of the front bumper on the European RS.
  for(const up of [.179,.735]){
    const web=(along,t)=>{
      const u=up+.049*t
      const outer=blade(.68,u,0),inner=aperture(.968,clamp((outer[1]-(rear?.145:.167))/(rear?.439:.434)),.001)
      return [mix(inner[0],outer[0],along),mix(inner[1],outer[1],along),mix(inner[2],outer[2],along)]
    }
    patch(black,5,3,web).name='rs-sideblade-web'
    if(!rear&&!low&&up>.5){
      patch(amber,12,3,(along,t)=>{
        const point=web(.072+.851*along,.33+.321*t)
        point[2]+=.0015+.001*Math.sin(Math.PI*t)+.00027*Math.cos(tau*6*along)
        return point
      }).name='rs-side-repeater'
    }
  }
}
