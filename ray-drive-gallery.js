// The visible gallery uses forty pitched six metre sections in landmarks.js.
// Keep the open seaward side and the structural boxes in the driving BVH.
import {roadQuad} from './ray-drive-batch.js'
import {coveredSection} from './weather-cover.js'

const white=0xe7e8df,steel=0x65727a,slate=0x293137,stone=0xb7afa0,red=0xc02722
const faces=[[0,1,2],[4,1,2],[0,1,4],[2,1,4],[0,2,4],[1,2,4]]

export function traceGallery(path,progress,detailed,project,batch,reach=23){
  const {track,step,get}=path,span=coveredSection(track,progress)
  if(!span)return
  const [center,depth]=span,lap=Math.round((progress-center)/track.length)
  const first=center-depth/2+3,count=Math.round(depth/6)
  function elevation(station){
    const t=station/step,index=Math.floor(t),a=get(index).y
    return a+(get(index+1).y-a)*(t-index)
  }
  for(let section=0;section<count;section++){
    const station=first+section*6
    if(Math.abs(station+lap*track.length-progress)>reach)continue
    const t=station/step,index=Math.floor(t),f=t-index,a=get(index),b=get(index+1)
    const blend=(v,w)=>v+(w-v)*f
    const x=blend(a.x,b.x),z=blend(a.z,b.z),east=blend(a.rx,b.rx),south=blend(a.rz,b.rz)
    const length=Math.hypot(east,south)
    if(!(length>1e-6))continue
    const rx=east/length,rz=south/length
    const from=elevation(station-3),to=elevation(station+3),y=(from+to)*.5,pitch=Math.atan((to-from)/6)
    const wall=blend(a.width??track.width,b.width??track.width)+4.6
    function box(color,edge,height,width,thickness,depth,shift=0,angle=0){
      const row=[],cosine=Math.cos(angle),sine=Math.sin(angle)
      for(let i=0;i<8;i++){
        const side=edge+((i&1)-.5)*width,up=((i&2)*.5-.5)*thickness,along=((i&4)*.25-.5)*depth
        const forward=shift+along*cosine-up*sine
        row.push(project(x+side*rx+forward*rz,y+height+up*cosine+along*sine,z+side*rz-forward*rx))
      }
      const list=batch(color)
      for(const [i,j,k] of faces)roadQuad(list,row[i],row[i+j],row[i+k],row[i+j+k])
    }
    function along(color,edge,height,width,thickness,depth){
      box(color,edge,height,width,thickness,depth/Math.cos(pitch),0,pitch)
    }
    if(section===0)box(white,0,8.1,wall*2+2.42,2.51,.57,-3.4)
    along(0x666567,0,8.41,wall*2+2.32,1.34,6.45)
    along(stone,0,9.17,wall*2+2.47,.21,6.44)
    along(0x777878,wall,3.31,1.11,9.25,6.48)
    box(0xc5c2b9,-wall,3.57,1.18,9.09,1.15)
    box(0x393d3e,0,7.53,wall*2,.24,.35)
    for(const side of [-1,1]){
      along(section%3?white:red,side*wall,1.22,1.29,.56,6.54)
      along(0xafafad,side*wall,6.7,1.31,2.23,6.49)
      along(0xd35b3f,side*(wall-.72),2.15,.13,.23,6.49)
      along(slate,side*4.71,7.29,.46,.19,6.5)
      // The glass enclosure can intercept rays. Actual emission remains in
      // the track fixture lights, so the diffuse tint does not add energy.
      along(0xfff4d7,side*4.71,7.07,.37,.25,4.7)
      if(!detailed)continue
      along(0x4e5254,side*(wall-.74),6.03,.14,.56,6.5)
      along(steel,side*(wall-1.09),7.17,.17,.19,6.46)
      if(section%4===0)box(0xd89c55,side*(wall-.71),4.21,.18,.81,.18)
    }
    if(!detailed)continue
    for(const h of [2.46,3.15,3.84,4.53,5.22])along(0x585b5d,wall-.568,h,.044,.045,6.42)
    for(const h of [1.69,5.41])along(0x969593,-wall+.09,h,.71,.21,6.48)
    along(0xc2c6c4,-wall+.43,1.795,.11,.057,6.48)
    along(0x515b60,-wall+.38,5.28,.12,.075,6.48)
    box(0x596267,-wall+.648,2.15,.116,.46,.42)
    if(section%6===5){
      box(slate,wall-.658,2.74,.17,2.54,1.45)
      box(0x356d65,wall-.769,2.71,.083,2.46,1.32)
      box(white,wall-.827,2.47,.09,.098,1.14)
    }
  }
}
