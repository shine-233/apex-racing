import * as T from 'three'
import {texture} from './models.js'
import {rainfallWind} from './weather-cover.js'
import {shapeNationalFlag} from './national-flag-wind.js'
import {visualWind} from './visual-race-wind.js'

const red='#ce2334',white='#f9f8ec',blue='#12367c',green='#01815c',gold='#ffca2b',black='#11151d'
const patterns={
  IT:[green,white,red],BE:[black,gold,red],FR:[blue,white,red],DE:[black,red,gold],
  NL:[red,white,blue],AT:[red,white,red],HU:[red,white,green],RU:[white,blue,red],
  MC:[red,white],AR:['#75aadb',white,'#75aadb'],AZ:['#00a3dc','#e4002b','#00a44b']
}
const proportions={MC:1.25,BE:15/13,US:1.9,GB:2,AU:2,MY:2,CA:2,BH:5/3,AE:2,QA:28/11,AR:1.6,BR:10/7,AZ:2,MX:7/4,DE:5/3,HU:2}

function artwork(track){
  const code=track.id.replace(/\d+$/,'')
  const aspect=proportions[code]??1.5
  const map=texture(768,512,ctx=>{
    const width=300*aspect
    ctx.scale(768/width,512/300)
    function block(paint,east=0,down=0,across=width,depth=300){
      ctx.fillStyle=paint;ctx.fillRect(east,down,across,depth)
    }
    function polygon(paint,points){
      ctx.beginPath()
      points.forEach(([east,down],index)=>index?ctx.lineTo(east,down):ctx.moveTo(east,down))
      ctx.closePath();ctx.fillStyle=paint;ctx.fill()
    }
    function disc(paint,east,down,radius){
      ctx.fillStyle=paint;ctx.beginPath();ctx.arc(east,down,radius,0,Math.PI*2);ctx.fill()
    }
    function oval(paint,east,down,across,depth,rotation=0){
      ctx.fillStyle=paint;ctx.beginPath();ctx.ellipse(east,down,across,depth,rotation,0,Math.PI*2);ctx.fill()
    }
    function line(paint,weight,points){
      ctx.strokeStyle=paint;ctx.lineWidth=weight;ctx.beginPath()
      points.forEach(([east,down],index)=>index?ctx.lineTo(east,down):ctx.moveTo(east,down))
      ctx.stroke()
    }
    function star(paint,east,down,radius,tips=5,rotation=0,inner=0.382){
      const vertices=Array.from({length:tips*2},(_,index)=>{
        const angle=index*Math.PI/tips+rotation,reach=index%2?radius*inner:radius
        return [east+Math.sin(angle)*reach,down-Math.cos(angle)*reach]
      })
      polygon(paint,vertices)
    }
    function crescent(paint,ground,east,down,radius){
      disc(paint,east,down,radius);disc(ground,east+radius*0.37,down,radius*0.863)
    }
    function union(){
      block('#082665',0,0,600,300)
      polygon(white,[[0,0],[67,0],[600,267],[600,300],[533,300],[0,33]])
      polygon(white,[[0,300],[67,300],[600,33],[600,0],[533,0],[0,267]])
      for(let rotation=0;rotation<2;rotation++){
        polygon(red,[[0,0],[300,150],[300,172],[0,22]])
        polygon(red,[[0,300],[300,150],[300,128],[0,278]])
        ctx.translate(600,300);ctx.rotate(Math.PI)
      }
      block(white,250,0,100,300);block(white,0,100,600,100)
      block(red,270,0,60,300);block(red,0,120,600,60)
    }
    if(patterns[code]){
      const stripes=patterns[code],vertical=['IT','BE','FR'].includes(code)
      stripes.forEach((paint,index)=>{
        if(vertical)block(paint,index*width/stripes.length,0,width/stripes.length+0.5)
        else block(paint,0,index*300/stripes.length,width,300/stripes.length+0.5)
      })
      if(code==='AR'){star(gold,width/2,150,41,32,0,0.59);disc('#e7a02c',width/2,150,19)}
      if(code==='AZ'){crescent(white,'#e4002b',283,150,46);star(white,331,150,25,8,0,0.47)}
    }else if(code==='BR'){
      const center=width/2,unit=300/14,inset=unit*1.7,field='#009739',sphere='#012169'
      block(field);polygon('#ffdf00',[[inset,150],[center,inset],[width-inset,150],[center,300-inset]])
      ctx.save();ctx.translate(center,150);ctx.scale(unit,unit)
      disc(sphere,0,0,3.5);ctx.clip()
      ctx.beginPath();ctx.arc(-2,7,8.25,-Math.PI,0);ctx.lineWidth=.5;ctx.strokeStyle=white;ctx.stroke()
      ctx.fillStyle=field;ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 29px Arial'
      for(const [index,letter] of [...'ORDEM E PROGRESSO'].entries()){
        const angle=(index-8)*.042+.254
        ctx.save();ctx.translate(-2+8.25*Math.sin(angle),7-8.25*Math.cos(angle));ctx.rotate(angle);ctx.scale(.01,.01)
        ctx.fillText(letter,0,1);ctx.restore()
      }
      for(const [east,down,radius] of [[1.03,-1.71,.13],[-2.83,-.49,.15],[-1.81,.16,.13],[-2.31,.77,.11],[-2.57,1.15,.1],[-2.84,1.42,.13],[-1.93,1.45,.15],[-1.67,1.16,.09],[-1.28,1.97,.15],[-.45,1.1,.12],[0,.7,.11],[.4,1.12,.12],[-.21,1.31,.064],[0,1.8,.15],[0,2.82,.055],[.78,-.2,.1],[.81,2.2,.1],[1.09,2.49,.11],[1.45,2.68,.1],[1.7,2.35,.09],[1.72,1.97,.12],[2.03,1.82,.1],[2.29,1.69,.1],[2.45,1.43,.12],[2.59,1.17,.12],[2.85,.93,.15],[1.34,1.7,.12]])star(white,east,down,radius)
      ctx.restore()
    }else if(code==='PT'){
      const brass='#ffce00',edge='#452e14'
      block('#ff0000');block('#006600',0,0,width*.4)
      ctx.save();ctx.translate(width*.4,150)
      for(const [across,depth,rotation] of [[74,23,-.45],[72,20,.33],[26,73,0],[73,72,0],[72,9,0]]){
        ctx.beginPath();ctx.ellipse(0,0,across,depth,rotation,0,Math.PI*2)
        ctx.lineWidth=7;ctx.strokeStyle=edge;ctx.stroke();ctx.lineWidth=5;ctx.strokeStyle=brass;ctx.stroke()
      }
      function shield(paint,east,down,size,tall){
        ctx.beginPath();ctx.moveTo(east-size,down);ctx.lineTo(east+size,down)
        ctx.arc(east,down+tall-size,size,0,Math.PI);ctx.closePath();ctx.fillStyle=paint;ctx.fill()
      }
      shield(white,0,-49,45,102);shield('#cf1226',0,-46,42,96);shield(white,0,-28,26,62)
      for(const [east,down] of [[0,-16],[0,1],[0,18],[16,1],[-16,1]]){
        shield('#073379',east,down-7,6.1,14)
        for(const [offset,drop] of [[0,0],[-3,-4],[3,-4],[3,3],[-3,3]])disc(white,east+offset,down+drop,1.17)
      }
      for(const [east,down] of [[-33,-37],[0,-37],[33,-37],[33,0],[-33,0],[-20,32],[20,32]]){
        block(brass,east-6,down-2,12,8)
        for(const offset of [-4.5,0,4.5])block(brass,east+offset-1.5,down-5,3,4)
        oval(edge,east,down+4,1.5,2)
      }
      ctx.restore()
    }else if(code==='MX'){
      const field='#006847',wing='#64381f',feather='#ac6932',leaf='#648a35'
      block(field);block(white,width/3,0,width/3);block('#ce1126',2*width/3,0,width/3)
      ctx.save();ctx.translate(width/2,150)
      for(const side of [-1,1]){
        for(let index=0;index<17;index++){
          const angle=.1+index*.092
          oval(index%2?leaf:field,side*Math.sin(angle)*59,Math.cos(angle)*60,7.4,2.7,side*(-angle+(index%2?.5:-.35)))
        }
        line(side===1?red:field,5,[[0,59],[13*side,62],[18*side,58]])
      }
      oval('#59a0ad',0,47,21,4);oval('#a1472b',0,41,15,6)
      for(const [east,down,rotation] of [[0,31,0],[-12,28,-1],[-25,22,-.6],[-31,12,0],[11,30,1],[23,24,.6]])oval(field,east,down,4,8,rotation)
      line(leaf,3,[[-25,-23],[-39,-34],[-46,-26],[-41,-12],[-32,-11],[-35,1],[-45,2],[-49,-9]])
      polygon(wing,[[-20,-25],[5,-44],[22,-50],[38,-39],[49,-17],[43,11],[36,-8],[28,-12],[28,14],[38,26],[11,18],[0,9],[-17,8]])
      for(let index=0;index<8;index++)oval(index%2?wing:feather,18+index*3.9,-25+index*3,3,20,-.58+index*.047)
      oval(feather,-9,-8,13,19,-.52);oval(wing,-16,-24,10,11)
      polygon(gold,[[-22,-30],[-34,-24],[-33,-17],[-30,-21],[-19,-23]])
      disc(white,-20,-27,1.5);disc(black,-20,-27,.9)
      line(gold,3,[[-12,4],[-18,14],[-26,13]]);line(gold,3,[[0,6],[1,21],[-6,23]])
      ctx.restore()
    }else if(code==='ZA'){
      block('#de3831');block('#002395',0,150,width,150)
      for(const [paint,span] of [[white,80],['#007a4d',50]]){
        polygon(paint,[[0,-span*1.2],[225,150-span],[width,150-span],[width,150+span],[225,150+span],[0,300+span*1.2]])
      }
      polygon('#ffb612',[[0,60],[135,150],[0,240]]);polygon('#080808',[[0,90],[90,150],[0,210]])
    }else if(code==='SA'){
      block('#006c35');ctx.save();ctx.direction='rtl';ctx.textAlign='center';ctx.fillStyle=white
      ctx.font='bold 58px "Traditional Arabic", "Segoe UI", serif';ctx.fillText('لَا إِلٰهَ إِلَّا اللَّٰهُ مُحَمَّدٌ رَسُولُ اللَّٰهِ',216,153,316)
      polygon(white,[[88,198],[312,198],[312,205],[133,205],[105,203]])
      block(white,307,188,5,23);block(white,310,196,39,6);oval(white,349,200,5,7);ctx.restore()
    }else if(code==='JP'){
      block(white);disc('#b8173d',225,150,90)
    }else if(code==='CN'){
      block('#de2910');star('#ffde00',75,75,45)
      for(const [east,down] of [[150,30],[180,60],[180,105],[150,135]])star('#ffde00',east,down,15,5,Math.atan2(75-east,down-75))
    }else if(code==='ES'){
      block('#aa151b');block('#f1bf00',0,75,width,150)
    }else if(code==='TR'){
      block('#e30a17');crescent(white,'#e30a17',150,150,75);star(white,244,150,37.5,5,-Math.PI/2)
    }else if(code==='SG'){
      block(white);block('#ef3340',0,0,width,150);crescent(white,'#ef3340',84,75,55)
      for(let index=0;index<5;index++)star(white,121+Math.sin(index*1.257)*31,75-Math.cos(index*1.257)*31,11)
    }else if(code==='GB'||code==='AU'){
      if(code==='AU'){
        block('#082665');ctx.save();ctx.scale(0.5,0.5);union();ctx.restore()
        for(const [east,down,size] of [[150,225,44],[450,250,21],[375,131,21],[450,50,21],[517,111,21],[480,168,12]])star(white,east,down,size,size===12?5:7,0,0.46)
      }else union()
    }else if(code==='US'||code==='MY'){
      const count=code==='US'?13:14,band=300/count,canton=code==='US'?228:300
      block(white)
      for(let row=0;row<count;row+=2)block(red,0,row*band,width,band)
      block('#163069',0,0,canton,band*(code==='US'?7:8))
      if(code==='US')for(let row=0;row<9;row++)for(let col=0;col<6-row%2;col++)star(white,19*(1+row%2)+38*col,16.16*(row+1),9.1)
      else{crescent(gold,'#163069',121,86,65);star(gold,192,86,53,14,0,0.41)}
    }else if(code==='AE'){
      block('#00843d');block(white,0,100,width,100);block(black,0,200,width,100);block(red,0,0,width/4)
    }else if(code==='QA'||code==='BH'){
      const count=code==='QA'?9:5,base=width*(code==='QA'?0.31:0.25)
      block(code==='QA'?'#8a1538':'#da291c');block(white,0,0,base)
      for(let index=0;index<count;index++)polygon(white,[[base-1,index*300/count],[base+width*0.076,(index+0.5)*300/count],[base-1,(index+1)*300/count]])
    }else if(code==='CA'){
      block('#df001e');block(white,150,0,300)
      const half=[[0,24],[19,63],[38,53],[31,120],[55,90],[63,101],[96,94],[86,130],[106,136],[52,181],[58,206],[5,198],[7,255]]
      polygon('#df001e',[...half.map(([east,down])=>[300+east,down]),...half.reverse().map(([east,down])=>[300-east,down])])
    }else{
      block('#17293b');block('#ee542f',0,245,width,55)
      for(let row=0;row<4;row++)for(let col=0;col<6;col++)if((row+col)%2===0)block(white,22+col*29,17+row*29,29,29)
      ctx.fillStyle=white;ctx.font='italic 900 73px Arial';ctx.fillText(track.name.toUpperCase(),18,213,width-36)
    }
    ctx.fillStyle='#2420181a'
    for(let row=0;row<300;row+=2.1)ctx.fillRect(0,row,width,0.42)
    ctx.fillStyle='#ffffff0c'
    for(let column=0;column<width;column+=1.9)ctx.fillRect(column,0,0.6,300)
    ctx.strokeStyle='#32271740';ctx.lineWidth=2.8;ctx.strokeRect(5,5,width-10,290)
    ctx.strokeStyle='#ffffff94';ctx.lineWidth=1.7;ctx.setLineDash([3,2]);ctx.strokeRect(4,4,width-8,292)
    block('#ebebe3',0,0,9.8)
    for(const down of [9,291]){
      disc('#705329',5.2,down,4.1);disc('#c3a670',5.2,down,3.4);disc('#292c31',5.2,down,2)
    }
  })
  return {map,aspect}
}

// The paddock and marshal posts share the print, but animate separate cloth.
const activePrints=new WeakMap()
function acquirePrint(track,release){
  let print=activePrints.get(track)
  if(!print){
    print={...artwork(track),users:0}
    activePrints.set(track,print)
  }
  print.users++
  let released=false
  release.push({dispose(){
    if(released)return
    released=true
    if(--print.users)return
    activePrints.delete(track)
    print.map.dispose()
  }})
  return print
}

export function flags(track,release,wet=false){
  const {map,aspect}=acquirePrint(track,release)
  const bearing=-Math.atan2(rainfallWind.south,rainfallWind.east)
  const material=new T.MeshLambertMaterial({map,side:T.DoubleSide,emissiveMap:map,emissive:wet?0x535353:0x777777})
  const width=2.88,height=width/aspect,columns=31,rows=7,step=width/columns
  const shapes=[0,1,2].map(()=>{
    const geometry=new T.PlaneGeometry(width,height,columns,rows)
    geometry.attributes.position.setUsage(T.DynamicDrawUsage)
    geometry.attributes.normal.setUsage(T.DynamicDrawUsage)
    geometry.userData.drawDistance=320
    // Include all possible downwind bearings, including a reversal from the
    // original fixed instance transform, and the low tip in still air.
    geometry.boundingSphere=new T.Sphere(new T.Vector3(),width+height*.5)
    geometry.boundingBox=new T.Box3(new T.Vector3(-width,-width-height*.5,-width),new T.Vector3(width,width+height*.5,width))
    return geometry
  })
  const sample={},phaseByShape=shapes.map((_,variation)=>({columns,rows,height,width,bearing:bearing+(variation-1)*.041,variation,wet}))
  let previous=-1,wasRace=false,windId,windBase,windYaw
  function wind(clock=0,sim){
    if(!Number.isFinite(clock))clock=0
    const race=!!sim?.settings?.race,air=race?sim.wind:null
    if(race===wasRace&&windId===air?.id&&windBase===air?.base&&windYaw===air?.yaw&&(race&&!air||clock>=previous&&clock-previous<1/24))return
    previous=clock
    wasRace=race;windId=air?.id;windBase=air?.base;windYaw=air?.yaw
    const vector=race?visualWind(sample,air,clock):null
    for(const [index,shape] of shapes.entries()){
      const {position}=shape.attributes
      if(race){
        shapeNationalFlag(position,phaseByShape[index],clock,vector)
        position.needsUpdate=true;shape.computeVertexNormals()
        continue
      }
      const phase=clock-index*0.64,gust=0.59+0.22*Math.sin(phase*1.75)+0.19*Math.sin(phase*0.64)
      const yaw=Math.sin(phase*2.34)*0.083,sag=(wet?.71:.57)-.5*gust,travel=phase*(wet?5.56:6.7)-.58*Math.cos(phase*1.75)
      const amplitude=(.48+.46*gust)*(wet?.81:1)
      for(let row=0;row<=rows;row++){
        const origin=(.5-row/rows)*height,start=row*(columns+1)
        let east=0,up=origin,depth=0
        position.setXYZ(start,east,up,depth)
        for(let column=1;column<=columns;column++){
          const ratio=(column-.5)/columns,fold=ratio*11.75-travel+origin*.61
          const ripple=Math.sin(fold*1.62+phase*.8-origin*.98)
          const sideways=yaw+(.25+.75*ratio)*amplitude*(Math.cos(fold)+.44*ripple)
          const lift=-sag*(.63+.74*ratio)+ratio*(.12*Math.sin(fold)+.16*Math.sin(phase*2.84-ratio*5.5))
          const advance=step/Math.sqrt(1+lift*lift+sideways*sideways)
          east+=advance;up+=advance*lift;depth+=advance*sideways
          position.setXYZ(start+column,east,up,depth)
        }
      }
      position.needsUpdate=true;shape.computeVertexNormals()
    }
  }
  wind()
  return {material,shapes,height,aspect,wind,bearing}
}
