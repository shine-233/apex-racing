// CPU geometry regression. Pass --all for every catalog circuit.
import assert from 'node:assert/strict'
import {BufferAttribute,BufferGeometry,Color,Triangle,Vector3} from 'three'
import {cars,route,speeds,tracks} from './catalog.js'
import {roadHeight,runningSurface} from './surface.js'
import {brakingGuide} from './pavement-guide.js'

// Combine an abrupt bank reversal with a widening crest. The odd sample
// count forces a dash endpoint to coincide with the final lap seam.
function crest(){
  const count=81,radius=31,step=2*Math.PI*radius/count
  const points=Array.from({length:count},(_,i)=>{
    const t=i*step/radius,s=Math.sin(t),c=Math.cos(t)
    return {x:-radius*c,z:-radius*s,y:1.8*Math.cos(3*t),rx:c,rz:s,
      width:5.5+1.9*Math.sin(4*t),curve:1/radius,grade:-5.4/radius*Math.sin(3*t),bank:.35*Math.sin(7*t)}
  })
  const track={id:'crest',width:5.5,length:step*count}
  return {count,track,step,points,get:i=>points[(i%count+count)%count]}
}

function roadMesh({count,get,track},shared){
  const position=new Float32Array(12*count),index=[]
  for(let i=0;i<count;i++){
    for(let j=0;j<4;j++){
      const point=get(i+(j>>1)),x=(j%2?1:-1)*(point.width??track.width),p=i*12+j*3
      position[p]=point.x+x*point.rx
      position[p+1]=roadHeight(point,x,track.width+5.52)
      position[p+2]=point.z+x*point.rz
    }
    // The dry ribbon reuses vertices with the preceding pair. Wet quads
    // keep the separate data needed by the local water gradient.
    const a=shared&&i?4*i-2:4*i,c=4*i+2
    index.push(a,a+1,c,a+1,c+1,c)
  }
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new BufferAttribute(position,3))
  geometry.setIndex(index)
  return geometry
}

const lift=.026,tolerance=.001
let worst=0,dashes=0,red=0,curved=0,crests=0,widening=0
const a=new Vector3(),b=new Vector3(),c=new Vector3(),point=new Vector3(),closest=new Vector3()
const left=new Vector3(),right=new Vector3(),face=new Triangle(),tint=new Color()
function examine(path,road,guide,{speeds:limits,carWidth}){
  const {count,get,step,track}=path,{position:roadVertices}=road.attributes
  const {position,color}=guide.attributes
  const marks=guide.index.count/12
  assert.equal(marks,Math.ceil(count/2))
  assert.equal(position.count,marks*6)
  assert.equal(color.count,position.count)
  let displaced=0
  for(let mark=0;mark<marks;mark++){
    const row=Math.floor(mark*count/marks),roadStart=6*row,base=mark*6
    const here=get(row),next=get(row+1),tag=track.id+' at '+row
    if(here.grade>=0&&next.grade<0)crests++
    if(next.width>here.width+.001)widening++
    if(Math.abs(here.curve)>.018)curved++
    const braking=limits&&limits[row]-limits[(row+Math.round(12/step))%count]>.85
    const target=braking?0xff361e:Math.abs(here.curve)>.008?0xffc126:0x34e7c0
    if(braking)red++
    dashes++
    for(let end=0;end<2;end++){
      const sample=end?next:here,vertex=base+end*4
      left.fromBufferAttribute(position,vertex);right.fromBufferAttribute(position,vertex+1)
      const lateral=p=>(p.x-sample.x)*sample.rx+(p.z-sample.z)*sample.rz
      const lo=lateral(left),hi=lateral(right),center=(lo+hi)*.5
      assert.ok(Math.abs(hi-lo-.28)<tolerance,'stripe width '+tag)
      const room=(sample.width??track.width)-carWidth*.5-.38
      assert.ok(Math.abs(center)<=room+tolerance,'vehicle clearance '+tag)
      displaced=Math.max(displaced,Math.abs(center))
    }
    // Check every triangle against its own parent, including the shared
    // diagonal. Testing only the four outer corners misses bridged crests.
    for(let half=0;half<2;half++){
      const start=roadStart+3*half
      a.fromBufferAttribute(roadVertices,road.index.getX(start))
      b.fromBufferAttribute(roadVertices,road.index.getX(start+1))
      c.fromBufferAttribute(roadVertices,road.index.getX(start+2))
      face.set(a,b,c)
      for(let j=0;j<6;j++){
        const index=guide.index.getX(mark*12+6*half+j)
        assert.equal(tint.fromBufferAttribute(color,index).getHex(),target,'brake colour '+tag)
        point.fromBufferAttribute(position,index);point.y-=lift
        face.closestPointToPoint(point,closest)
        const error=point.distanceTo(closest)
        assert.ok(error<tolerance,'road contact '+tag+' off by '+error+' m')
        worst=Math.max(worst,error)
      }
    }
  }
  assert.ok(displaced>.15,'guide never left the centre on '+track.id)
  return displaced
}

const car=cars.reduce((widest,entry)=>entry.width>widest.width?entry:widest)
const routes=process.argv.includes('--all')?tracks.map(track=>route(track)):
  ['US9','PT2','AZ','US7','JP','IT'].map(id=>route(tracks.find(track=>track.id===id)))
for(const path of [...routes,crest()]){
  const {wear}=runningSurface(path,true)
  const baseline=wear.slice()
  for(const wet of [false,true]){
    const settings={wet,carWidth:car.width,speeds:speeds(path,car,wet)}
    const road=roadMesh(path,!wet)
    const guide=brakingGuide(road,path,wear,settings)
    const peak=examine(path,road,guide,settings)
    if(path.track.id==='crest'&&!wet){
      for(const changes of [{wet:true},{carWidth:car.width+.65}]){
        const opts={...settings,...changes},alternate=brakingGuide(road,path,wear,opts)
        assert.ok(examine(path,road,alternate,opts)<peak,'narrower guide expected')
        alternate.dispose()
      }
    }
    guide.dispose();road.dispose()
  }
  assert.deepEqual(wear,baseline,'the guide must not change track grip')
}
assert.ok(red>0&&curved>0&&crests>0&&widening>0,'exercise all handling cases')
console.log(JSON.stringify({routes:routes.length,syntheticCrest:true,dashes,red,curved,crests,widening,maxOffsetErrorMm:1000*worst}))
