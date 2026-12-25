import * as T from 'three'
import {at,blend,coachTools,ease,hump,marking,mix,ovalMirror,steel,wave,wingLettering,manualLever} from './coachkit.js'
import {articulatedSuspension,driverHead,drivingSuit} from './formula.js'

const mclaren={
  tub:[
    [-2.197,.034,.106,.144],[-2.156,.082,.091,.171],[-2.083,.139,.087,.196],[-1.913,.156,.084,.266],
    [-1.553,.191,.077,.394],[-1.138,.222,.072,.508],[-.779,.267,.068,.58],[-.546,.295,.068,.612],
    [-.211,.312,.068,.61],[.107,.311,.069,.622],[.296,.289,.073,.638],[.524,.276,.081,.641],
    [.804,.258,.093,.576],[1.044,.228,.108,.495],[1.26,.183,.124,.422],[1.413,.142,.136,.365]
  ],
  pod:[[-.718,.572,.412],[-.661,.649,.448],[-.534,.702,.478],[-.287,.711,.481],[.211,.712,.466],[.557,.685,.447],[.83,.552,.409],[1.091,.336,.329],[1.184,.277,.274]],
  cover:[[.097,.187,.625],[.168,.178,.762],[.243,.141,.819],[.446,.161,.791],[.646,.18,.724],[.882,.191,.623],[1.138,.158,.496],[1.273,.128,.402]],
  aperture:[-.67,.108,.206],head:.689,bar:.918
}

const lotus={
  tub:[
    [-2.21,.041,.093,.131],[-2.16,.139,.083,.161],[-2.018,.191,.074,.213],[-1.765,.222,.073,.301],
    [-1.371,.243,.068,.446],[-1.095,.256,.069,.517],[-.815,.285,.066,.612],[-.624,.311,.068,.667],
    [-.246,.334,.069,.662],[.085,.332,.072,.679],[.221,.318,.076,.696],[.573,.294,.081,.655],
    [.852,.268,.092,.58],[1.081,.211,.105,.511],[1.262,.165,.129,.401]
  ],
  pod:[[-.958,.558,.235],[-.853,.706,.331],[-.704,.773,.409],[-.436,.786,.434],[.124,.788,.452],[.654,.785,.461],[.894,.726,.459],[1.04,.531,.448],[1.262,.503,.417],[1.561,.479,.403]],
  cover:[[.067,.197,.657],[.154,.189,.761],[.246,.144,.801],[.407,.165,.786],[.69,.201,.711],[.898,.218,.619],[1.119,.178,.537],[1.287,.101,.37]],
  aperture:[-.733,.087,.224],head:.732,bar:.862
}

export function racingNumber(tools,material,groundEffect,project){
  const strokes=groundEffect?[
    [0,.18,0,.765,0,1],[.18,.42,.765,1],[.42,.61,0,1,0,.79],
    [.61,.818,0,.252],[.818,1,0,1]
  ]:[
    [0,.68,.141,.292],[.68,.826,.021,.292],[.826,1,.021,.292,.141,.292],
    [0,.178,.399,.984],[.178,.341,.399,.572,.399,.774],[.341,.573,.399,.774,.678,.984],
    [.573,.823,.678,.984,.824,.984],[.66,.823,.399,.566],[.823,1,.399,.984,.503,.877]
  ]
  for(const [bottom,top,left,right,upperLeft=left,upperRight=right] of strokes){
    tools.grid(material,7,6,(across,along)=>project(
      mix(mix(left,right,across),mix(upperLeft,upperRight,across),along),mix(bottom,top,along)
    ))
  }
}

export function historicFormula(config){
  const {parent,car,paint,black,silver,red,glass,low}=config
  parent.userData.hasRearWing=true
  const groundEffect=car.id===5,profile=groundEffect?lotus:mclaren
  const tools=coachTools(config),{grid,trim,line,oval,block,path,carbon,grate,inlet}=tools
  const ivory=steel(0xf9faf7,.15,.224),brass=steel(0xd9b677,.618,.238),seat=steel(0x1b1919,.061,.789)
  const shell=groundEffect?paint:ivory,accent=groundEffect?brass:paint
  const {tub,cover,aperture,head,bar}=profile
  const [wind,rest,span]=aperture,nose=tub[0][0],back=tub.at(-1)[0]
  const opening=depth=>depth<=wind||depth>=rest?0:span*wave((depth-wind)/(rest-wind))**.347
  const roof=(side,depth,ratio,lift=0)=>{
    const width=at(tub,depth,1),height=at(tub,depth,3)
    const across=mix(opening(depth),width,ratio)
    const bevel=(groundEffect?.078:.041)*(1-Math.sqrt(Math.max(0,1-(across/width)**4)))
    return [side*across,height-bevel+lift,depth]
  }
  const flank=(side,depth,ratio,push=0)=>{
    const point=roof(side,depth,1)
    point[0]+=side*(push-.031*ratio**3)
    point[1]=mix(point[1],at(tub,depth,2),ratio)
    return point
  }
  const engine=(side,depth,ratio,lift=0)=>{
    const wide=at(cover,depth,1),height=at(cover,depth,2)
    const crest=1-Math.sqrt(Math.max(0,1-ratio**(groundEffect?2.27:3.441)))
    return [side*wide*ratio,mix(height,at(tub,depth,3)-.034,crest)+lift,depth]
  }
  const numberAt=(across,along)=>{
    const depth=(groundEffect?-1.923:-1.849)+.299*along
    const lateral=(.5-across-.069*(along-.5))*(groundEffect?.171:.233)
    return roof(Math.sign(lateral),depth,Math.abs(lateral)/at(tub,depth,1),.005)
  }
  if(!low)parent.userData.bonnet={nose,wind,roof,flank,numberAt,visor:{}}
  racingNumber(tools,steel(groundEffect?0xdfbd7a:0x191c22,.111,.533),groundEffect,numberAt)
  for(const side of [-1,1]){
    for(const [start,end] of [[nose,wind],[wind,rest],[rest,back]]){
      const segments=Math.ceil(47*(end-start))
      grid(shell,segments,22,(along,ratio)=>roof(side,mix(start,end,along),1-(1-ratio)**2))
      grid(shell,segments,13,(along,ratio)=>flank(side,mix(start,end,along),ratio))
      grid(carbon,segments,5,(along,ratio)=>{
        const point=flank(side,mix(start,end,along),1)
        point[0]*=ratio
        return point
      })
    }
    for(const edge of [nose,back])grid(shell,19,9,(along,ratio)=>{
      const point=roof(side,edge,along)
      return blend(point,[side*along*(at(tub,edge,1)-.031),at(tub,edge,2),edge],ratio)
    })
    if(groundEffect){
      trim(brass,.005,along=>roof(side,mix(nose+.064,wind-.04,along),.796,.004),53)
      trim(brass,.004,along=>flank(side,mix(nose+.097,back-.228,along),.18,.005),62)
    }else{
      grid(paint,42,14,(along,ratio)=>roof(side,mix(-1.047-.374*ratio,-.711,along),ratio,.004))
      grid(paint,43,17,(along,ratio)=>flank(side,mix(-1.421+.207*ratio,-.634,along),ratio,.004))
      grid(carbon,25,8,(along,ratio)=>flank(side,mix(-1.811,-1.242,along),.616+.384*ratio,.006))
    }
    const skin=(along,ratio)=>engine(side,mix(cover[0][0],cover.at(-1)[0],along),1-(1-ratio)**2)
    grid(shell,63,24,skin)
    trim(groundEffect?accent:grate,.004,along=>engine(side,mix(.231,1.17,along),.697,.005),42)
    for(const edge of [0,1])grid(shell,17,7,(across,ratio)=>{
      const point=skin(edge,across)
      point[1]=mix(point[1],at(tub,point[2],3)-.04,ratio)
      return point
    })
    const pocket=(along,ratio)=>{
      const point=roof(side,mix(wind,rest,along),0)
      point[0]*=1-.19*ratio
      point[1]=mix(point[1],.208,ratio)
      return point
    }
    grid(inlet,47,14,pocket);trim(black,.012,along=>pocket(along,0),42)
    grid(seat,46,9,(along,ratio)=>{const point=pocket(along,1);point[0]*=ratio;return point})
    const visor=(along,ratio)=>{
      const depth=wind-.104+.427*along+.076*ratio*(1-along)
      return [side*.241*Math.sin(Math.PI*.5*along),at(tub,depth,3)-.009+.087*ratio*(1-along**2),depth]
    }
    if(!low)parent.userData.bonnet.visor[side]=visor
    grid(glass,39,9,visor);trim(black,.002,along=>visor(along,1),33)
    trim(black,.0034,along=>visor(along,0),39)
    if(!low)for(const station of [.43,.62,.81])oval(silver,visor(station,.034),[.004,.0045,.0052])
    const glassCenter=[side*(groundEffect?.397:.345),groundEffect?.681:.632,wind+.147]
    const anchor=flank(side,wind+.175,.054)
    ovalMirror(tools,config,side,groundEffect?paint:accent,anchor,glassCenter,[glassCenter[0],glassCenter[1],glassCenter[2]+.052],[.063,.032,.045],[.054,.027],{sweep:.144,exponent:groundEffect?1:.38})
    if(groundEffect)line(silver,.009,anchor,glassCenter)
    else{
      const joint=[glassCenter[0]-side*.013,glassCenter[1]-.028,glassCenter[2]+.013]
      path(black,.0054,[anchor,[side*.316,.592,wind+.155],joint],22)
      oval(black,joint,[.011,.009,.013]);oval(black,anchor,[.018,.01,.024])
    }
    path(groundEffect?silver:shell,.016,[[side*.084,.655,rest+.086],[side*.076,bar-.047,rest+.133],[side*.046,bar-.013,rest+.143],[0,bar,rest+.143]],16)
    line(groundEffect?silver:shell,.012,[side*.058,bar-.025,rest+.143],[side*.123,.622,.707])
    if(!low){
      for(const depth of [.306,.361])oval(inlet,engine(side,depth,.917,.002),[.009,.021,.013])
      for(let stud=0;stud<9;stud++)oval(silver,flank(side,-1.42+.147*stud,.084,.004),[.004,.004,.004])
    }
  }
  const shared={parent,car,tools,groundEffect,profile,paint,shell,accent,silver,black,red,low}
  cockpit(shared,seat)
  periodHelmet(shared)
  drivingSuit(parent,{shoulder:[head-.151,-.116],reach:.139,tilt:.031/.123,fabric:groundEffect?0x2c323f:0xb22d23,stitch:ivory,low})
  const firstPod=parent.children.length
  sidePods(shared)
  for(const mesh of parent.children.slice(firstPod))mesh.name||='formula-pod'
  runningGear(shared,flank)
  const firstWing=parent.children.length
  aerofoils(shared)
  for(const mesh of parent.children.slice(firstWing))mesh.name||='formula-wing'
}

function periodHelmet({parent,tools,groundEffect,profile,silver,black,accent,low}){
  const {grid,trim,oval,grate,inlet}=tools
  const base=profile.head-.146,depth=profile.aperture[1]-.212
  const finish=driverHead(parent,[0,profile.head,depth],low)
  const ivory=steel(0xf6f1e6,.152,.254),navy=steel(0x183460,.337,.236)
  const lens=steel(groundEffect?0x36414a:0x233244,.717,.108)
  const stations=[
    [0,.076,.134,.069],[.059,.097,.173,.09],[.163,.113,.184,.11],[.296,.124,.167,.127],
    [.49,.131,.147,.143],[.616,.13,.143,.144],[.763,.114,.123,.127],
    [.886,.087,.096,.092],[.958,.057,.061,.063],[.993,.023,.022,.024],[1,.001,.001,.001]
  ]
  const shell=(angle,ratio,lift=0)=>{
    const cosine=Math.cos(angle)
    const length=at(stations,ratio,cosine>0?2:3)+lift
    const radius=at(stations,ratio,1)+lift
    return [radius*Math.sin(angle),base+.276*ratio+lift*ratio**3,depth-cosine*length]
  }
  const mask=(along,ratio,lift=0)=>{
    const span=2*along-1
    return shell(1.449*span,.361+.251*ratio+.056*span**4*(1-1.41*ratio),.004+lift)
  }
  grid(groundEffect?navy:ivory,76,49,(along,ratio)=>shell(along*2*Math.PI,ratio))
  grid(lens,54,11,mask)
  const ring=(material,start,span,bend)=>grid(material,69,6,(along,ratio)=>{
    const angle=2*Math.PI*along
    return shell(angle,start+ratio*span+bend*Math.cos(angle*2),.002)
  })
  ring(accent,.675,.076,.044)
  if(!low){
    ring(groundEffect?ivory:navy,.777,.021,.044)
    ring(black,.021,.051,.013)
    for(const edge of [0,1]){
      trim(black,.004,along=>mask(along,edge),39)
      trim(grate,.004,ratio=>mask(edge,ratio),8)
      const side=edge?1:-1
      const pin=mask(edge,.493)
      oval(black,pin,[.009,.018,.018])
      oval(silver,[pin[0]+side*.006,pin[1],pin[2]],[.006,.011,.011])
      oval(grate,[pin[0]+side*.011,pin[1],pin[2]],[.002,.005,.005])
      grid(groundEffect?ivory:navy,31,6,(along,ratio)=>shell(side*(.575+2.57*along),.143+.053*ratio+.3*along**1.47,.002))
      for(let slot=0;slot<4;slot++)grid(inlet,4,6,(along,ratio)=>shell(side*(.061+.062*slot+.025*along),.149+.079*ratio,.002))
    }
    grid(black,41,3,(along,ratio)=>mask(along,.851+.149*ratio,.001))
  }
  finish()
}

function mp44Panel(parent,car,tools,silver,black,level,depth){
  const {block,grid,oval,line,grate,carbon,inlet}=tools
  const atPanel=(east,up,lift=0)=>[east,level+up,depth+lift]
  block(carbon,atPanel(0,.068,-.017),[.255,.063,.041])
  for(const upper of [true,false]){
    const rise=upper?.117:.006,width=upper?.237:.124,height=upper?.034:.03
    block(grate,atPanel(0,rise,-.023),[width+.021,height+.018,.055])
    block(black,atPanel(0,rise,.007),[width+.009,height+.006,.006])
  }
  const lcd=new T.MeshBasicMaterial({color:0xc4b68e})
  block(lcd,atPanel(0,.006,.01),[.124,.03,.001])
  block(inlet,atPanel(-.041,.006,.011),[.0009,.025,.0005])
  marking(grid,inlet,'KMH',(along,ratio)=>atPanel(.006+.013*along,.008-.005*ratio,.011))
  for(const [east,up] of [[.037,.008],[.037,.004],[.051,.001]])block(inlet,atPanel(east,up,.011),[.0014,.0014,.0005])
  for(const side of [-1,1]){
    for(const rise of [.032,-.021]){
      oval(silver,atPanel(side*.097,rise),[.0035,.0035,.002])
      oval(inlet,atPanel(side*.097,rise,.002),[.0016,.0016,.001])
    }
    oval(grate,atPanel(side*.118,.001),[.009,.009,.005])
    line(silver,.0018,atPanel(side*.118,.001),atPanel(side*.118,.009,.024))
  }
  const button=steel(0xe54437,.2,.21)
  for(const [east,tint,word] of [[-.059,steel(0x294bbd)],[-.035,black],[.057,steel(0x008d69),'FUEL'],[.081,button,'OIL'],[-.118,button,'FIRE']]){
    const rise=word==='FIRE'?-.026:-.041
    oval(grate,atPanel(east,rise),[.0097,.0097,.003])
    oval(tint,atPanel(east,rise,.003),[.0073,.0073,.005])
    if(word)marking(grid,silver,word,(along,ratio)=>atPanel(east+.022*(along-.5),(word==='FIRE'?-.042:-.023)-.007*ratio,.001))
  }
  const digits=[-.051,-.032,-.019,-.006,.027,.033,.041,.047,.055]
  const strips=new T.InstancedMesh(new T.PlaneGeometry(),new T.MeshBasicMaterial(),41+7*digits.length)
  const matrix=new T.Matrix4(),color=new T.Color()
  function rectangle(index,east,up,width,height){
    matrix.makeScale(width,height,1).setPosition(...atPanel(east,up,.0112))
    strips.setMatrixAt(index,matrix)
  }
  for(let index=0;index<=40;index++){
    const east=(index-20)*.00525,major=index%5===0
    rectangle(index,east,.109,.004,.0114)
    block(silver,atPanel(east,major?.119:.1175,.011),[major?.0012:.0006,major?.006:.003,.0004])
    if(major){
      const text=String(6+index/5)
      marking(grid,silver,text,(along,ratio)=>atPanel(east+(along-.5)*.005*text.length,.131-.006*ratio,.011))
    }
  }
  const strokes=[[0,1],[1,.5],[1,-.5],[0,-1],[-1,-.5],[-1,.5],[0,0]]
  const masks=[63,6,91,79,102,109,125,7,127,111]
  for(const [digit,east] of digits.entries()){
    const size=digit<4?.0046:.0021
    for(const [index,[across,up]] of strokes.entries()){
      rectangle(41+digit*7+index,east+size*across,.006+size*2*up,size*(across?.33:1.72),size*(across?1.72:.33))
    }
  }
  const panel=new T.Group()
  panel.add(strips);parent.add(panel)
  let previousBars,previousDigits
  const update=(rev=0,speed=0,sim)=>{
    const bars=Math.max(0,Math.min(41,Math.floor((rev*car.rpm-6000)/200)+1))
    const tenths=Math.round((sim?.time??0)*10)
    const gear=sim?.reversing?'R':sim?.gear??' '
    const velocity=String(Math.round(Math.abs(speed)*3.6)).padStart(3,' ').slice(-3)
    const text=gear+velocity+String(Math.floor(tenths/600)%100).padStart(2,' ')+String(tenths%600).padStart(3,'0')
    if(previousBars===bars&&previousDigits===text)return
    if(previousBars!==bars)for(let index=0;index<=40;index++){
      strips.setColorAt(index,color.set(index>=bars?0x252727:6000+index*200>=car.rpm*.96?0xff4730:0xf6b564))
    }
    for(const [digit,value] of [...text].entries()){
      if(previousDigits?.[digit]===value)continue
      const bits=value==='R'?80:masks[value]??0
      for(let index=0;index<7;index++)strips.setColorAt(41+digit*7+index,color.set(bits&(1<<index)?0x28291e:0xb6a980))
    }
    previousBars=bars;previousDigits=text
    strips.instanceColor.needsUpdate=true
  }
  parent.userData.mp44Panel={strips,update}
  update()
}

function cockpit({parent,car,tools,profile,groundEffect,silver,black,accent,low},seat){
  const {grid,trim,oval,line,block,grate,carbon,inlet}=tools
  const {aperture,head}=profile,[wind,rest]=aperture
  const webbing=steel(groundEffect?0x384076:0xbd3024,.073,.729)
  oval(seat,[0,.416,-.077],[.197,.269,.068]).rotation.x=.312
  oval(seat,[0,head-.019,rest-.022],[.126,.094,.057])
  oval(seat,[0,.245,-.261],[.174,.057,.184])
  const clasp=[0,.301,-.262]
  for(const side of [-1,1]){
    const belt=(along,ratio)=>[
      side*(.057+.043*ratio+.007*wave(along)-.045*(1-along)**4),
      .299+.321*along+.013*wave(along),
      -.26+.213*along-.014*wave(along)-.018*hump((along-.337)/.297)
    ]
    grid(webbing,22,6,belt)
    grid(webbing,12,3,(along,ratio)=>blend(clasp,[side*.18,.295+.066*ratio,-.233],along))
    if(!low){
      for(const station of [.552,.611])line(silver,.003,belt(station,-.08),belt(station,1.08))
      for(const edge of [-.08,1.08])line(silver,.003,belt(.552,edge),belt(.611,edge))
      for(const station of [.072,.928])trim(grate,.0011,along=>belt(along,station),19)
    }
  }
  oval(grate,clasp,[.039,.014,.039]);oval(silver,[0,.314,-.262],[.021,.006,.021])
  const wheel=(angle,scale=1)=>[.139*scale*Math.cos(2*Math.PI*angle),head-.149+.123*scale*Math.sin(2*Math.PI*angle),wind+.221-.031*scale*Math.sin(2*Math.PI*angle)]
  line(carbon,.019,wheel(0,0),[0,.442,wind-.094])
  const finishWheel=tools.steering(wheel(0,0),.031/.123)
  trim(seat,.014,angle=>wheel(angle),41)
  for(const spoke of [0,.5,.75])line(grate,.014,wheel(spoke,0),wheel(spoke))
  oval(black,wheel(0,0),[.035,.035,.022])
  if(!low&&!groundEffect){
    const blue=steel(0x11baca),scarlet=steel(0xe54437)
    const plate=(east,up,lift=0)=>[east,head-.149+up,wind+.221+lift-.031/.123*up]
    trim(silver,.0007,angle=>wheel(angle,.914),72)
    for(let stud=0;stud<3;stud++){
      const angle=stud*2*Math.PI/3
      const point=plate(.021*Math.sin(angle),.021*Math.cos(angle),.019)
      oval(silver,point,[.004,.004,.003])
    }
    for(const side of [-1,1]){
      grid(black,12,4,(along,ratio)=>plate(side*(.023+.109*along),(.5-ratio)*(.032+.011*along),.013))
      oval(silver,plate(side*.063,0,.014),[.009,.009,.004])
      oval(side<0?blue:scarlet,plate(side*.063,0,.018),[.007,.007,.004])
      marking(grid,silver,side<0?'RADIO':'BOOST',(along,ratio)=>plate(side*.062+.029*(along-.5),-.009-.006*ratio,.0143))
    }
  }
  finishWheel()
  const level=head-.166
  block(black,[0,level,wind+.101],[.351,.149,.063])
  if(low)return
  if(!groundEffect)mp44Panel(parent,car,tools,silver,black,level,wind+.1325)
  else for(const offset of [-.118,0,.118]){
    const size=offset?.032:.049
    oval(silver,[offset,level,wind+.134],[size,size,.009])
    oval(inlet,[offset,level,wind+.139],[size*.911,size*.911,.009])
    const dial=(angle,scale)=>[offset+size*scale*Math.cos(angle),level+size*scale*Math.sin(angle),wind+.149]
    for(let tick=0;tick<=20;tick++){
      const angle=(1.3-.08*tick)*Math.PI
      line(tick<17?silver:accent,.0011,dial(angle,tick%2?.747:.616),dial(angle,.857))
    }
    if(offset)line(accent,.002,dial(0,0),dial(1.53,.693))
    else tools.pointer(accent,dial(0,0),size*.791,.8)
  }
  const base=new T.Vector3(groundEffect?.148:.131,.373,-.324)
  block(grate,[base.x,.332,base.z],[.091,.076,.115])
  block(black,[base.x,.371,base.z],[.076,.004,.099])
  for(const side of [-1,1])for(const end of [-1,1])oval(silver,[base.x+.033*side,.373,base.z+.043*end],[.0032,.002,.0032])
  const lever=new T.Group(),first=parent.children.length
  line(silver,.0056,[0,0,0],[0,.096,0])
  oval(grate,[0,.003,0],[.013,.012,.013])
  oval(groundEffect?steel(0x75452b,.14,.256):silver,[0,.103,0],[.017,.023,.017])
  trim(black,.0015,around=>[.013*Math.cos(2*Math.PI*around),.089,.013*Math.sin(2*Math.PI*around)],24)
  lever.add(...parent.children.slice(first));parent.add(lever)
  manualLever(parent,car,lever,base)
}

function rainLamp({tools,groundEffect,silver,black,red,low},axle){
  const {grid,trim,line,oval,path,grate}=tools
  const halfWidth=groundEffect?.043:.047,halfHeight=groundEffect?.043:.039
  const shape=groundEffect?1:.291,level=groundEffect?.341:.361
  const edge=value=>Math.sign(value)*Math.abs(value)**shape
  const contour=(around,radius,push)=>{
    const angle=around*Math.PI*2
    return [halfWidth*edge(Math.cos(angle))*radius,level+halfHeight*edge(Math.sin(angle))*radius,axle+.373+push]
  }
  const section=(finish,start,end)=>grid(finish,64,3,(around,along)=>contour(around,mix(start[0],end[0],along),mix(start[1],end[1],along)))
  section(black,[0,-.095],[.81,-.095])
  section(black,[.81,-.095],[1.24,-.029])
  section(grate,[1.24,-.029],[1.24,-.009])
  section(black,[1.24,-.009],[1.08,.001])
  section(grate,[1.08,.001],[.98,.001])
  section(red,[1,0],[1,.008])
  const lens=(around,radius)=>contour(around,radius,.008+.008*(1-radius**2))
  grid(red,64,16,lens)
  if(low)return
  const ruby=steel(0x80111a,.316,.188)
  for(const radius of [1,.81,.619,.424,.235])trim(ruby,radius===1?.00065:.00026,around=>lens(around,radius),64)
  for(let index=0;index<24;index++){
    const around=(index+.5)/24
    trim(ruby,.00021,along=>lens(around,.424+.566*along),8)
  }
  for(const side of [-1,1]){
    const point=contour(side<0?.5:0,1.138,0)
    oval(silver,point,[.0035,.0035,.003])
    line(black,.0007,[point[0]-.002,level,point[2]+.0025],[point[0]+.002,level,point[2]+.0025])
    line(grate,.006,[side*.036,level-.016,axle+.331],[side*.067,.324,axle+.231])
    oval(silver,[side*.067,.324,axle+.231],[.007,.007,.006])
  }
  path(black,.004,[[.034,level-.007,axle+.313],[.065,.28,axle+.294],[.093,.262,axle+.222],[.089,.289,axle+.151]],15)
}

function coilover(parent,tools,from,to,first,last,radius,gauge,turns,coil,collar,bore){
  const start=new T.Vector3(...from),end=new T.Vector3(...to)
  const axis=end.clone().sub(start).normalize()
  const orientation=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),axis)
  const center=new T.Vector3(),offset=new T.Vector3()
  const spring=tools.trim(coil,gauge,ratio=>{
    const angle=ratio*turns*2*Math.PI
    offset.set(radius*Math.sin(angle),0,radius*Math.cos(angle)).applyQuaternion(orientation)
    return center.lerpVectors(start,end,mix(first,last,ratio)).add(offset).toArray()
  },Math.ceil(turns*13))
  spring.name='damper-spring'
  for(const [station,sign] of [[first,-1],[last,1]]){
    const profile=[
      [bore,0],[radius+gauge,0],[radius+gauge+.001,.002],
      [radius+gauge,.006],[radius*.86,.008],[radius*.86,.013],[bore,.013]
    ]
    const seat=new T.Mesh(new T.LatheGeometry(profile.map(([size,level])=>new T.Vector2(size,level)),18),collar)
    seat.position.lerpVectors(start,end,station)
    seat.quaternion.copy(orientation)
    if(sign<0)seat.rotateX(Math.PI)
    seat.name='damper-spring-seat'
    parent.add(seat)
  }
}

function axleBoot(parent,center,axis,rubber,clamp){
  const orientation=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),axis)
  function turn(material,section,name){
    const profile=section.map(([distance,radius])=>new T.Vector2(radius,distance))
    const part=new T.Mesh(new T.LatheGeometry(profile,16),material)
    part.position.set(...center)
    part.quaternion.copy(orientation)
    part.name=name
    parent.add(part)
  }
  turn(rubber,[
    [-.059,.022],[-.056,.039],[-.049,.043],[-.034,.043],[-.03,.036],
    [-.023,.045],[-.018,.045],[-.012,.035],[-.005,.042],[0,.042],
    [.006,.032],[.013,.039],[.018,.039],[.025,.029],[.032,.035],
    [.036,.035],[.043,.027],[.055,.027],[.058,.022]
  ],'driveshaft-boot')
  turn(clamp,[[-.047,.043],[-.046,.044],[-.038,.044],[-.037,.043]],'driveshaft-band')
  turn(clamp,[[.045,.027],[.046,.028],[.052,.028],[.053,.027]],'driveshaft-band')
}

function runningGear(config,flank){
  const {parent,car,tools,groundEffect,silver,black,low}=config
  const {block,grid,oval,line,path,trim,outlet,grate,carbon}=tools
  const axle=car.base/2,alloy=steel(0x78726c,.699,.362),pipe=steel(0x887565,.721,.241)
  const wishbone=groundEffect?grate:carbon
  const corner=low?null:articulatedSuspension(parent,car,{carbon:wishbone,black,titanium:alloy})
  const casting=[[-.271,.095,.069],[-.198,.132,.132],[-.037,.147,.163],[.073,.142,.159],[.204,.133,.129],[.287,.118,.124],[.326,.099,.111],[.342,.077,.092],[.352,.005,.006]]
  const casePoint=(along,around,rib=0)=>{
    const depth=mix(casting[0][0],casting.at(-1)[0],along),angle=2*Math.PI*around
    const section=value=>Math.sign(value)*Math.abs(value)**.694
    return [(at(casting,depth,1)+rib)*section(Math.cos(angle)),.289+(at(casting,depth,2)+rib)*section(Math.sin(angle)),axle+depth]
  }
  grid(groundEffect?alloy:grate,46,44,casePoint).name='gearbox-casing'
  if(!low){
    for(const station of [.421,.568,.747,.882,.948])trim(grate,.005,around=>casePoint(station,around,.002),49)
    for(let edge=0;edge<12;edge++){
      trim(alloy,.004,ratio=>casePoint(.398+.542*ratio,edge/12,.002),22)
      oval(silver,casePoint(.953,edge/12,.003),[.007,.007,.006])
    }
  }
  rainLamp(config,axle)
  const outlets=[]
  for(const side of [-1,1]){
    let rearUpright,armStart
    for(const end of [-1,1]){
      const front=end<0,depth=end*axle
      const [track,width,radius]=car.wheels[front?0:1]
      const rim=side*((track-width)*.5+.029)
      const joint=[rim,radius,depth]
      const mounts=[]
      function hardpoint(offset,ratio,joint){
        const surface=front?flank(side,depth+offset,ratio):casePoint((offset-casting[0][0])/(casting.at(-1)[0]-casting[0][0]),ratio)
        const start=[side*(Math.abs(surface[0])-.009),surface[1],surface[2]]
        if(!low)mounts.push(blend(start,joint,.024/Math.abs(joint[0]-start[0])))
        return start
      }
      const upright=corner?.(side,end)
      upright?.bearing(Math.abs(rim),true)
      const attach=upright?.attach??((material,from,to,gauge)=>line(material,gauge,from,to))
      for(const upper of [false,true]){
        const knuckle=[rim-side*.019,radius+(upper?.093:-.106),depth]
        for(const arm of [-1,1]){
          const offset=groundEffect&&upper&&arm>0?.153:arm*.23
          const inside=front?hardpoint(arm*.281,upper?.093:.757,knuckle):hardpoint(offset,upper?.104:-.134,knuckle)
          if(!front&&!upper&&arm>0)armStart=inside
          attach(wishbone,inside,knuckle,upper?.012:.015,groundEffect?.018:.027)
        }
        line(alloy,.019,joint,knuckle)
        if(!low)oval(silver,knuckle,[.023,.019,.023])
      }
      if(front){
        const ball=[rim,.275,depth-.085]
        attach(black,hardpoint(-.107,.417,ball),ball,.011)
        if(!low){
          const pin=[rim,.257,ball[2]]
          const heel=[rim-side*.009,radius-.048,depth]
          const brace=[rim-side*.015,radius-.088,depth]
          line(alloy,.012,heel,pin).name='steering-knuckle'
          line(alloy,.007,brace,[rim,.255,depth-.069]).name='steering-gusset'
          const boss=new T.Mesh(new T.CylinderGeometry(.016,.019,.016,12),alloy)
          boss.position.set(...pin);boss.name='steering-boss';parent.add(boss)
          line(silver,.006,[rim,.242,ball[2]],[rim,.288,ball[2]]).name='steering-pin'
          const nut=new T.Mesh(new T.CylinderGeometry(.01,.01,.008,6),silver)
          nut.position.set(rim,.291,ball[2]);nut.name='steering-locknut';parent.add(nut)
          const eye=new T.Mesh(new T.TorusGeometry(.012,.005,6,14),alloy)
          eye.position.set(...ball);eye.rotation.x=Math.PI/2;eye.name='steering-eye';parent.add(eye)
        }
        const link=groundEffect?[rim,.191,depth]:[rim-side*.019,radius+.093,depth]
        if(groundEffect)attach(black,hardpoint(.107,.071,link),link,.012)
        else attach(black,hardpoint(.081,.821,link),link,.011,.019)
        upright?.finish()
      }else{
        const differential=[side*.073,.292,depth]
        attach(alloy,differential,joint,.023)
        upright?.finish()
        rearUpright=upright
        const bearings=()=>{
          const axis=new T.Vector3(...joint).sub(new T.Vector3(...differential)).normalize()
          for(const ratio of [.143,.893]){
            const bearing=blend(differential,joint,ratio)
            if(low)oval(black,bearing,[.063,.045,.045])
            else axleBoot(parent,bearing,ratio<.5?axis:axis.clone().negate(),black,grate)
          }
        }
        if(low)bearings()
        else upright.flex(differential,joint,differential,1,bearings)
      }
      for(const [center,height,station] of mounts){
        for(const offset of [-.017,.017]){
          const seat=block(grate,[center-side*.018,height+offset,station],[.062,.008,.051])
          seat.name='suspension-clevis'
        }
        line(alloy,.009,[center,height-.025,station],[center,height+.025,station]).name='suspension-pin'
        const nut=new T.Mesh(new T.CylinderGeometry(.011,.011,.006,6),silver)
        nut.position.set(center,height+.024,station);nut.name='suspension-nut';parent.add(nut)
      }
    }
    const [track,width,radius]=car.wheels[1]
    const lowerJoint=[side*((track-width)*.5+.01),radius-.106,axle]
    const seat=groundEffect?.775:.812
    const mountLower=blend(armStart,lowerJoint,seat)
    const mountUpper=[side*(groundEffect?.292:.207),groundEffect?.532:.494,axle+(groundEffect?.242:.079)]
    const shock=ratio=>blend(mountLower,mountUpper,ratio)
    const damper=()=>{
      if(!groundEffect){
        line(black,.012,shock(0),shock(1))
        for(const joint of [mountLower,mountUpper])oval(alloy,joint,[.021,.022,.019])
        if(!low)for(const offset of [.073,.872])line(silver,.014,shock(offset),shock(offset+.052))
        return
      }
      line(silver,.017,shock(0),shock(1));line(grate,.029,shock(.037),shock(.523))
      for(const mount of [0,1])oval(alloy,shock(mount),[.047,.021,.046])
      if(low)return
      coilover(parent,tools,mountLower,mountUpper,.152,.915,.041,.006,9,black,alloy,.015)
      for(const joint of [mountLower,mountUpper]){
        const [across,height,depth]=joint
        line(silver,.011,[across,height,depth-.039],[across,height,depth+.039])
        oval(silver,[across,height,depth+.039],[.014,.014,.007])
      }
    }
    if(low)damper()
    else{
      rearUpright.flex(mountUpper,lowerJoint,armStart,seat,damper)
      line(alloy,.013,mountUpper,[side*.096,groundEffect?.365:.396,axle+.189])
      line(grate,.011,mountUpper,[side*.091,groundEffect?.368:.419,axle-.141])
      if(!groundEffect){
        const rocker=[side*.154,.494,axle+.033],base=[side*.154,.494,axle-.196]
        line(alloy,.017,rocker,mountUpper)
        line(silver,.012,rocker,base)
        line(grate,.023,base,blend(base,rocker,.56))
        coilover(parent,tools,base,rocker,.089,.907,.031,.0047,8.5,silver,alloy,.0105)
        for(const center of [base,rocker]){
          oval(alloy,center,[.019,.019,.016])
          line(silver,.007,[center[0],center[1]-.023,center[2]],[center[0],center[1]+.023,center[2]])
        }
        line(grate,.013,base,[side*.112,.366,axle-.174])
      }
    }
    line(carbon,.018,shock(1),[side*.093,.351,axle-.072])
    const outletCenter=[side*(groundEffect?.176:.32),groundEffect?.534:.524,axle+.311]
    const collector=[outletCenter[0],outletCenter[1],axle+.069]
    const ring=(around,radius,depth)=>[
      collector[0]+side*radius*Math.cos(2*Math.PI*around),collector[1]+radius*Math.sin(2*Math.PI*around),collector[2]+depth
    ]
    const count=groundEffect?4:3,portOffset=groundEffect?.027:.024
    const gauge=low?.042*1.06:.042*1.054
    const sleeve=low?.16:.242-.069-.042*.082*1.9
    const span=along=>mix(groundEffect?.053:.051,gauge,ease(along*1.3))
    grid(pipe,48,16,(around,along)=>ring(around,span(along),along*sleeve)).name='formula-collector'
    grid(alloy,48,5,(around,ratio)=>ring(around,span(0)*ratio,0))
    outlet(outletCenter,.042,.042,alloy,[pipe,grate,alloy])
    outlets.push(new T.Vector3(...outletCenter))
    if(low)path(pipe,.041,[[side*.17,.455,1.071],[collector[0],collector[1],1.229],collector],21)
    if(!low){
      for(let cylinder=0;cylinder<count;cylinder++){
        const lead=.929+.073*cylinder,angle=((groundEffect?1.125:.125)-cylinder)/count
        const start=[side*.126,groundEffect?.47:.45,lead]
        const elbow=[side*((groundEffect?.243:.31)+(groundEffect?.06:.023)*(count-1-cylinder)),.524+(groundEffect?.053:.027)*Math.sin(2*Math.PI*angle),lead+.027]
        const port=ring(angle,portOffset,.003)
        const run=ring(angle,.052,-.178)
        const runner=path(pipe,.017,[start,elbow,run,ring(angle,portOffset,-.041),port],36)
        runner.name='formula-runner'
        trim(alloy,.0024,around=>[port[0]+.017*Math.cos(2*Math.PI*around),port[1]+.017*Math.sin(2*Math.PI*around),collector[2]-.001],23)
      }
      for(const distance of [.011,.107,.159]){
        const gaugeAt=span(distance/sleeve)
        grid(distance===.107?alloy:grate,48,5,(around,ratio)=>ring(around,gaugeAt+.0018*wave(ratio),distance+.005*ratio))
      }
      grid(silver,48,5,(around,ratio)=>ring(around,gauge+.0017,.122+.018*ratio))
      for(const rise of [-1,1]){
        const base=ring(0,gauge+.005,.131)
        block(alloy,[base[0],base[1]+.0038*rise,base[2]],[.016,.004,.018])
        oval(silver,[base[0],base[1]+.007*rise,base[2]],[.004,.003,.004])
      }
      for(let stud=0;stud<6;stud++)oval(silver,[side*.134,.311+.059*Math.cos(stud*Math.PI/3),axle+.177+.074*Math.sin(stud*Math.PI/3)],[.007,.008,.008])
    }
  }
  parent.userData.exhaustOutlet={point:outlets[0],second:outlets[1],axis:new T.Vector3(0,0,1)}
  parent.userData.suspension?.update([])
}

function aerofoils({car,groundEffect,tools,shell,accent,silver,low}){
  const {grid,line,trim,border,oval,block,carbon,grate}=tools
  const tip=car.length/2,axis=car.base/2
  const frontSpan=groundEffect?.782:.896,rearSpan=groundEffect?.552:.491
  const frontEdge=-tip+(groundEffect?.137:.068),rearEdge=tip-.008
  const [,frontWidth,frontRadius]=car.wheels[0]
  const frontLimit=-axis-Math.hypot(frontWidth/2,frontRadius)-.016
  const height=groundEffect?car.height-.102:car.height-.113
  function airfoil(material,surface,size,part){
    const skin=(along,ratio,underside=0)=>{
      const point=surface(along,ratio)
      point[1]+=(.5-underside)*size*Math.max(0,wave(ratio))**.631*(1.23-.58*ratio)
      return point
    }
    for(const underside of [0,1]){
      const mesh=grid(material,58,18,(along,ratio)=>skin(along,ratio,underside))
      mesh.userData.wingSection=part+(underside?'-lower':'-upper')
    }
    for(const edge of [0,1])trim(material,edge?.0015:.003,along=>surface(along,edge),53)
    if(part==='front-flap')grid(material,18,3,(ratio,across)=>skin(0,ratio,across))
    return skin
  }
  const rear=(along,ratio)=>{
    const across=along*2-1
    return [across*rearSpan,height-.009-.023*wave(ratio)+.057*ratio,rearEdge-(groundEffect?.417:.381)+ratio*(groundEffect?.283:.251)]
  }
  const flap=(along,ratio)=>[(along*2-1)*rearSpan,height+.062+.028*ratio-.009*wave(ratio),rearEdge-.144+.14*ratio]
  const mainWing=airfoil(groundEffect?shell:carbon,rear,.034,'rear-main')
  if(!low)wingLettering(tools,groundEffect?accent:shell,groundEffect?'LOTUS':'MCLAREN',mainWing,rearSpan,groundEffect?.004:.005).userData.wingSection='rear-lip'
  airfoil(groundEffect?shell:accent,flap,.017,'rear-flap')
  const front=(along,ratio)=>{
    const across=along*2-1
    const chord=groundEffect?.211-.036*across**2:.302-.031*across**4
    return [across*frontSpan,.097+.041*ratio-.019*wave(ratio)+.013*across**2,frontEdge+.02*across**2+chord*ratio]
  }
  airfoil(shell,front,.029,'front-main')
  if(groundEffect){
    const pylon=(along,ratio)=>blend([0,.383,axis+.114+.151*along],rear(.5,.112+.761*along),ratio)
    grid(grate,16,19,pylon);border(silver,.011,pylon,16,19)
    block(grate,[0,.406,axis+.188],[.117,.042,.189])
    for(const station of [.046,.956])line(grate,.015,pylon(station,0),pylon(station,1))
  }
  for(const side of [-1,1]){
    const rearPlate=(along,ratio)=>{
      const lower=groundEffect?.736+.059*along:.473+.039*along
      return [side*rearSpan,mix(lower,car.height-.008,ratio),rearEdge-(groundEffect?.454:.418)*(1-along)+.056*(1-ratio)*(1-along)]
    }
    grid(groundEffect?shell:accent,22,13,rearPlate).userData.wingSection='rear-plate'
    border(groundEffect?accent:carbon,.008,rearPlate,21,12)
    racingNumber(tools,groundEffect?accent:shell,groundEffect,(across,along)=>{
      const point=rearPlate(.504-side*(across-.5+.058*(along-.5))*(groundEffect?.298:.438),.463+(along-.5)*(groundEffect?.588:.483))
      point[0]+=side*.004
      return point
    })
    const blade=(along,ratio)=>{
      const point=front(.5+side*(.117+.383*along),1)
      point[1]+=.016+.048*ratio+.026*along**6
      point[2]=mix(point[2]-.037,Math.min(point[2]+.052,frontLimit-.004),ratio)
      return point
    }
    if(!groundEffect){
      airfoil(shell,blade,.012,'front-flap')
      if(!low)for(const station of [.067,.541,.942]){
        const bridge=(along,ratio)=>blend(front(.5+side*(.117+.383*station),.892+.088*along),blade(station,.087+.37*along),ratio)
        grid(grate,7,4,bridge).userData.wingSection='front-link'
        for(const edge of [0,1])trim(silver,.0014,ratio=>bridge(edge,ratio),7)
        for(const edge of [0,1])oval(silver,bridge(.478,edge),[.0031,.0036,.0036])
      }
    }
    const endplate=(along,ratio)=>{
      const up=groundEffect?.109+.066*along:.111+.187*along**2
      const aft=groundEffect?frontEdge+.205:frontLimit
      return [side*frontSpan,.063+up*ratio,mix(frontEdge+.014,aft,along)]
    }
    grid(shell,22,9,endplate).userData.wingSection='front-plate'
    border(groundEffect?accent:shell,.006,endplate,19,9)
    if(groundEffect){
      line(silver,.007,[side*.041,.404,axis+.217],rear(.5+side*.241,.677))
      line(grate,.011,[side*.039,.401,axis+.188],rear(.5+side*.073,.211))
    }else{
      const support=(along,ratio)=>{
        const foot=[side*.113,.295,axis+.116+.139*along]
        return blend(foot,rear(.5+side*.137,.178+.594*along),ratio)
      }
      grid(carbon,12,18,support);border(grate,.009,support,11,17)
      line(carbon,.009,support(.941,.074),rearPlate(.741,.17))
      line(silver,.007,rearPlate(.741,.17),rear(.5+side*.238,.343))
      if(!low)for(const station of [.134,.886]){
        oval(silver,support(station,.041),[.015,.009,.009])
        oval(silver,support(station,.951),[.015,.009,.009])
      }
    }
    if(!low)for(const along of [.121,.424,.734,.93]){
      oval(silver,endplate(along,.278),[.008,.005,.005])
      oval(silver,rearPlate(along,.816),[.008,.005,.005])
    }
  }
}

function sidePods({profile,groundEffect,tools,shell,accent,low,silver}){
  const {grid,trim,border,duct,inlet,carbon,oval,grate}=tools
  const {pod,tub}=profile,lead=pod[0][0],trail=pod.at(-1)[0]
  const shoulder=groundEffect?1.087:trail
  const stations=Math.ceil(103*(shoulder-lead)/(trail-lead))
  for(const side of [-1,1]){
    const surface=(depth,ratio,lift=0)=>{
      const width=at(pod,depth,1),inner=at(tub,depth,1)-.034
      return [side*mix(inner,width,ratio),at(pod,depth,2)-.032*ratio**8+lift,depth]
    }
    const sidewall=(depth,ratio,push=0)=>{
      const point=surface(depth,1)
      point[0]+=side*(push-.018*ratio**4)
      point[1]=mix(point[1],groundEffect?.054:.083,ratio)
      return point
    }
    const bottom=(depth,ratio)=>{
      const point=sidewall(depth,1),tunnel=groundEffect?.089*ease((depth-.124)/1.441)+.073*hump((depth+.829)/.37):0
      point[0]=mix(side*(at(tub,depth,1)-.03),point[0],ratio)
      point[1]+=tunnel*Math.max(0,wave(ratio))**.233
      return point
    }
    grid(shell,stations,24,(along,ratio)=>surface(mix(lead,shoulder,along),ratio))
    grid(shell,stations,18,(along,ratio)=>sidewall(mix(lead,shoulder,along),ratio))
    grid(carbon,104,27,(along,ratio)=>bottom(mix(lead,trail,along),ratio)).name='pod-floor'
    grid(carbon,71,8,(along,ratio)=>{
      const depth=mix(lead,shoulder,along)
      return blend(surface(depth,0),bottom(depth,0),ratio)
    })
    for(const edge of [lead,shoulder]){
      const panel=(along,ratio,push=0)=>{
        const point=blend(bottom(edge,along),surface(edge,along),ratio)
        point[2]+=edge===lead?-push:push
        return point
      }
      grid(inlet,26,10,panel);border(shell,.009,panel)
      if(!groundEffect&&edge===lead)duct((along,ratio,push=0)=>panel(.111+.817*along,.053+.864*ratio,.008+push),13,13,carbon,.007)
    }
    if(groundEffect){
      const fence=(along,rise)=>{
        const depth=mix(shoulder,trail,along),point=bottom(depth,1)
        point[1]+=(.028+.059*(1-along)**2)*rise
        point[0]+=side*.006*rise
        return point
      }
      grid(shell,27,4,fence).name='pod-tunnel-fence'
      if(!low){
        trim(grate,.004,along=>fence(along,1),25)
        trim(grate,.004,ratio=>bottom(trail,ratio),31)
      }
      const skirt=(along,ratio)=>{
        const point=sidewall(mix(lead+.124,.971,along),1,.004)
        point[1]=.037+.063*ratio
        return point
      }
      grid(carbon,69,6,skirt);trim(grate,.005,along=>skirt(along,0),54)
      for(const offset of [.062,.809])trim(accent,.004,along=>sidewall(mix(-.778,.898,along),offset,.006),62)
      const outline=(along,ratio)=>sidewall(mix(-.621+.056*ratio,.451-.046*ratio,along),.161+.558*ratio,.006)
      border(accent,.004,outline,42,18)
      trim(accent,.005,along=>surface(mix(lead+.097,1.074,along),.823,.005),61)
    }else{
      grid(accent,37,15,(along,ratio)=>sidewall(mix(.569-.32*ratio,.839-.047*ratio,along),ratio,.004))
      grid(accent,33,13,(along,ratio)=>surface(mix(.783-.214*ratio,.992-.153*ratio,along),ratio,.004))
      const snorkel=(around,ratio)=>{
        const angle=around*2*Math.PI
        return [side*(.517+Math.cos(angle)*(.042+.012*ratio)),.438+.169*ratio,.217+.027*Math.sin(angle)+.064*ratio]
      }
      grid(shell,29,11,snorkel);trim(carbon,.004,around=>snorkel(around,1),29)
      grid(inlet,29,5,(around,ratio)=>blend([side*.517,.572,.281],snorkel(around,1),ratio))
    }
    if(!low){
      const join=groundEffect?.669:.388
      trim(grate,.0016,ratio=>surface(join,ratio,.002),32)
      trim(grate,.0016,ratio=>sidewall(join,ratio,.003),16)
      for(const station of [.138,.803]){
        const catchPlate=surface(join,station,.004)
        oval(grate,catchPlate,[.012,.003,.022])
        oval(silver,surface(join,station,.007),[.007,.002,.017])
      }
      if(!groundEffect){
        const slot=(along,ratio)=>surface(mix(.461,.685,along),.213+.438*ratio,.005)
        grid(inlet,22,12,slot);border(carbon,.003,slot,19,13)
        for(let slat=1;slat<8;slat++)trim(shell,.008,ratio=>slot(slat/8,ratio),12)
      }
    }
    const vent=(along,ratio)=>surface(mix(groundEffect?-.521:-.399,groundEffect?-.124:-.173,along),.209+.526*ratio,.005)
    grid(inlet,27,14,vent);border(carbon,.005,vent,25,11)
    for(let slat=1;slat<7;slat++)trim(shell,.008,ratio=>vent(slat/7,ratio),16)
    if(!low)for(let pin=0;pin<12;pin++)oval(silver,sidewall(mix(lead+.087,.901,pin/11),.912,.004),[.005,.005,.005])
  }
}
