import * as T from 'three'
import {generator} from './materials.js'
import {buildCircuitNormals} from './circuit-normals.js'

// The La Source descent and the upper terraces share one animated crowd
// material. Bake each row as a unit, including unoccupied chairs.
const spaColors=[0x293246,0xc72327,0x368589,0xf0af25,0xd8dbe0,0xcf4128,0x314e8f,0xe2e6dc]
const silverstoneColors=[0xd4d9df,0x29558a,0x1b2632,0xac2d24,0x1b7a79,0xf68a1e,0xfe7f09,0x183c44]
const suzukaColors=[0xd4d9df,0x29558a,0x1b2632,0xac2d24,0x1b7a79,0xb12822,0xedece9,0x263449]
function seatedRow(width,columns,variant,rain,proxy,circuit='BE',balcony=false){
  const random=generator(45101+columns*19+variant*139)
  const choose=palette=>palette[Math.floor(random()*palette.length)]
  const shirts=circuit==='GB'?silverstoneColors:circuit==='JP'?suzukaColors:spaColors
  const shell=circuit==='GB'?0x294156:circuit==='JP'?0x437d86:null
  const skins=[0xcb8959,0xf2b887,0xa56646,0xe7ad7b,0x78482e]
  const colors=[],vertices=[],faces=[],gestures=[],color=new T.Color()
  let phase=0,pivot=0,occupied=0,umbrellas=0
  function vertex(x,y,z,light,turn=0,wave=0){
    vertices.push(x,y,z)
    colors.push(Math.round(color.r*light*65535),Math.round(color.g*light*65535),Math.round(color.b*light*65535))
    gestures.push(phase,wave,pivot,turn)
  }
  // A three-vertex section permits a rolled edge, a rounded torso or a
  // bent knee without a full ring of faces on the hidden side of each row.
  function sweep(paint,profile,turn=0,wave=0,startWave=0){
    color.set(paint)
    for(const [i,[x,y,z,r,bend=0]] of profile.entries()){
      const start=vertices.length/3,t=i/(profile.length-1)
      for(const side of [-1,0,1])vertex(x+side*r,y,z+(side?0:bend),(.65+.35*t)*(side?.83:1),turn,startWave+(wave-startWave)*t)
      if(i)for(const left of [start,start+1])faces.push(left-3,left-2,left,left,left-2,left+1)
    }
  }
  // Flat hardware has no centre fold, unlike the shaped seat and spectator.
  function post(paint,x,z,low,high,bottom,top){
    const a=vertices.length/3
    color.set(paint)
    vertex(x-bottom,low,z,.59);vertex(x+bottom,low,z,.59)
    vertex(x-top,high,z,.9);vertex(x+top,high,z,.9)
    faces.push(a,a+1,a+2,a+2,a+1,a+3)
  }
  function parasol(x,grip,paint){
    const top=1.955,depth=.196
    post(0x354149,x,depth,grip,top,.013,.013)
    const tip=vertices.length/3
    color.set(paint)
    vertex(x,top,depth,1)
    for(let i=0;i<8;i++){
      const angle=i*Math.PI/4,c=Math.cos(angle),s=Math.sin(angle)
      vertex(x+.287*c,top-.065,depth+.245*s,.94)
      vertex(x+.443*c,top-.231,depth+.372*s,i%2?.58:.74)
      const a=tip+1+i*2,b=tip+1+(i+1)%8*2
      faces.push(tip,b,a,a,b,b+1,a,b+1,a+1)
    }
    umbrellas++
  }
  const pitch=width/columns
  for(let i=0;i<columns;i++){
    const x=(i+.5-columns/2)*pitch+(balcony?(random()-.5)*.17:0)
    pivot=x
    phase=random()*Math.PI*2
    if(!balcony){
      const chair=shell??((i+variant)%3?0x677583:0x424e57)
      post(0x425261,x,-.065,0,.41,.065,.06)
      sweep(chair,[[x,.351,.233,.206],[x,.403,.21,.234,.008],[x,.389,-.115,.232,-.017],
        [x,.764,-.205,.226,-.042],[x,.833,-.218,.188,-.036]])
    }
    if(random()<(balcony?.24:.105))continue
    occupied++
    const standing=balcony||random()<.34,hips=balcony?.842+random()*.112:standing?.892:.439,shoulder=hips+.49+random()*.096
    const neck=x+random()*.09-.045,face=choose(skins),shirt=choose(shirts),cap=choose(shirts)
    const wave=random()<.17,shade=rain&&i>0&&i<columns-1&&(i+variant*2)%5===0
    const knee=standing?.101:.348
    if(balcony){
      for(const side of [-1,1]){
        const foot=x+side*.107
        sweep(0x191f29,[[foot,0,.117,.068,.107],[foot,.084,.056,.063,.073]])
        sweep(0x24384f,[[foot,.076,.053,.062,.063],[x+side*.093,.431,.079,.082,.064],[x+side*.081,hips,.034,.084,.075]])
      }
    }else sweep(0x24384f,[[x,.012,knee,.141,.047],[x,.373,knee,.168,.047],[x,hips,.037,.16,.068]])
    sweep(shirt,[[x,hips-.025,.051,.164,.117],[neck,shoulder-.084,.056,.207,.115],[neck,shoulder,.063,.102,.078]],.13)
    sweep(face,[[neck,shoulder-.014,.122,.057,.059],[neck,shoulder+.101,.13,.105,.101],[neck,shoulder+.193,.127,.091,.074]],.79)
    if(rain){
      sweep(shirt,[[neck,shoulder-.041,-.007,.152,.025],[neck,shoulder+.149,.038,.139,.034],[neck,shoulder+.246,.108,.102,.041]],.79)
    }else sweep(cap,[[neck,shoulder+.154,.202,.115,.062],[neck,shoulder+.235,.121,.087,.055]],.79)
    for(const side of [-1,1]){
      const raised=!shade&&wave&&side===1,holding=shade&&side===1
      const elbow=neck+side*.219,hand=holding?x+.176:neck+side*(raised?.25:.144)
      const lift=shoulder+(raised?.095:-.219),grip=shoulder+(raised?.337:holding?-.108:-.344)
      sweep(shirt,[[neck+side*.154,shoulder-.048,.09,.067,.052],[elbow,lift,.152,.06,.038]],.08,raised?.26:0)
      sweep(rain?shirt:face,[[elbow,lift,.152,.051,.03],[hand,grip,.204,.042,.036]],.08,raised?.63:0,raised?.26:0)
      if(holding)parasol(hand,grip,cap)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.name=shell?'terrace-spectators':'spa-descent-row'
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.setAttribute('color',new T.Uint16BufferAttribute(colors,3,true))
  geometry.setAttribute('gesture',new T.Float32BufferAttribute(gestures,4))
  geometry.setIndex(faces)
  buildCircuitNormals(geometry)
  Object.assign(geometry.userData,{seats:true,grounded:true,drawDistance:shell?36:47,columns,occupied,rain,umbrellas,proxy})
  return geometry
}

export function upperTerraceRow(circuit,variant,rain,proxy){
  // Keep the same pitch and column count as firstRow and the shared far plane.
  return seatedRow(11.25,17,variant,rain,proxy,circuit)
}

// Standing clusters use the same clothes, caps and umbrellas as the valley
// crowd. Their matrices include the full gradient of the walking path.
export function spaHillsideGuests(scene,open,covered,settings){
  const groups=[],mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  const tint=new T.Color(),detail=settings.quality>.8
  const blocks=[[],[],[],covered]
  for(const [i,pose] of open.entries())blocks[(i+Math.floor(i/4))%3].push(pose)
  for(const [variant,positions] of blocks.entries()){
    if(!positions.length)continue
    const canopy=positions===covered
    const row=seatedRow(2.69,detail?4:3,variant+7,!canopy&&settings.wet,null,'BE',true)
    row.name='spa-raidillon-standing-row'
    row.deleteAttribute('gesture')
    row.userData={grounded:true,occupied:row.userData.occupied}
    const people=new T.InstancedMesh(row,mat,positions.length)
    people.name=canopy?'spa-raidillon-marquee-guests':'spa-raidillon-hill-guests'
    people.receiveShadow=true
    for(const [i,frame] of positions.entries()){
      people.setMatrixAt(i,frame)
      people.setColorAt(i,tint.setScalar((canopy?.66:.85)+.14*Math.cos(i*1.79)))
    }
    scene.add(people)
    groups.push(people)
  }
  return groups
}

export function hotelBalconyRow(variant,proxy,wingWidth){
  if(wingWidth){
    const columns=9,far=distantRow(wingWidth,columns)
    far.name='silverstone-wing-guests-far'
    const row=seatedRow(wingWidth,columns,variant,false,far,'GB',true)
    row.name='silverstone-wing-guests'
    Object.assign(row.userData,{wingGallery:true,drawDistance:35})
    row.addEventListener('dispose',()=>far.dispose())
    return row
  }
  const row=seatedRow(11.25,14,variant,false,proxy,'GB',true)
  row.name='hamilton-balcony-guests'
  row.userData.drawDistance=78
  return row
}

function distantRow(width,columns){
  // The shared crowd shader uses 1.75 spectators per metre by default.
  // Retain this block's actual column count through the proxy change.
  const proxy=new T.PlaneGeometry(width,1.61,4,1)
  proxy.name='spa-descent-far'
  proxy.translate(0,.82,0)
  proxy.setAttribute('rowSpan',new T.Float32BufferAttribute(new Float32Array(proxy.attributes.position.count).fill(columns/1.75),1))
  return proxy
}

export function spaDescentRows(piece,material,release){
  const rows=new Map(),proxies=new Map(),shade=new T.Color()
  return (point,east,base,side,bay,gap,end,rain,variation)=>{
    // Aisle blocks lose two columns. Keep a clear strip on the outer end
    // of the uncovered terrace. The first row still uses the 17-seat mesh.
    const columns=gap?14:end?15:16,margin=end?.72:0,width=bay-gap-margin-.48
    const variant=variation.index%2,key=(columns*2+variant)*2+(rain?1:0)
    let geometry=rows.get(key)
    if(!geometry){
      if(!proxies.has(columns)){
        const proxy=distantRow(width,columns)
        proxies.set(columns,proxy)
        release.push(proxy)
      }
      geometry=seatedRow(width,columns,variant,!!rain,proxies.get(columns))
      rows.set(key,geometry)
      release.push(geometry)
    }
    shade.setScalar(.48+.78*variation.shade)
    piece(geometry,material,point,east,base,(gap-margin)*.5,1,1,1,shade,-side*Math.PI/2)
  }
}
