const assert=require('node:assert/strict')

const pixel=0.003,width=840,height=648

function inspect(parent,car,material,pitch,end){
  const surface=new Float32Array(width*height).fill(-Infinity)
  const lamp=new Float32Array(surface.length).fill(-Infinity)
  const cosine=Math.cos(pitch),sine=Math.sin(pitch)
  const half=car.length/2,limit=half-0.803
  for(const mesh of parent.children){
    if(!mesh.isMesh||mesh.material.transparent||mesh.isInstancedMesh)continue
    const geometry=mesh.geometry
    if(!geometry.boundingBox)geometry.computeBoundingBox()
    const matrix=mesh.matrixWorld.elements
    const {min,max}=geometry.boundingBox
    const extent=end*matrix[14]+Math.max(end*min.x*matrix[2],end*max.x*matrix[2])+Math.max(end*min.y*matrix[6],end*max.y*matrix[6])+Math.max(end*min.z*matrix[10],end*max.z*matrix[10])
    if(extent<limit)continue
    const {index,attributes:{position}}=geometry
    const buffer=mesh.material===material?lamp:surface
    const vertices=new Float32Array(position.count*3)
    for(let vertex=0;vertex<position.count;vertex++){
      const across=position.getX(vertex),up=position.getY(vertex),depth=position.getZ(vertex)
      const east=matrix[0]*across+matrix[4]*up+matrix[8]*depth+matrix[12]
      const vertical=matrix[1]*across+matrix[5]*up+matrix[9]*depth+matrix[13]
      const distance=end*(matrix[2]*across+matrix[6]*up+matrix[10]*depth+matrix[14])-half
      vertices[3*vertex]=east/pixel+width*0.5-0.5
      vertices[3*vertex+1]=(vertical*cosine-distance*sine)/pixel-0.5
      vertices[3*vertex+2]=distance*cosine+vertical*sine
    }
    const count=index?.count??position.count,indices=index?.array
    for(let offset=0;offset<count;offset+=3){
      const first=indices?indices[offset]*3:offset*3
      const second=indices?indices[offset+1]*3:first+3
      const third=indices?indices[offset+2]*3:first+6
      const ax=vertices[first],ay=vertices[first+1],az=vertices[first+2]
      const bx=vertices[second],by=vertices[second+1],bz=vertices[second+2]
      const cx=vertices[third],cy=vertices[third+1],cz=vertices[third+2]
      if(Math.max(az,bz,cz)<-0.803)continue
      const left=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),right=Math.min(width-1,Math.floor(Math.max(ax,bx,cx)))
      const bottom=Math.max(0,Math.ceil(Math.min(ay,by,cy))),top=Math.min(height-1,Math.floor(Math.max(ay,by,cy)))
      const area=(bx-ax)*(cy-ay)-(cx-ax)*(by-ay)
      if(Math.abs(area)<1e-8||left>right||bottom>top)continue
      for(let row=bottom;row<=top;row++)for(let column=left;column<=right;column++){
        const weightB=((column-ax)*(cy-ay)-(row-ay)*(cx-ax))/area
        const weightC=((row-ay)*(bx-ax)-(column-ax)*(by-ay))/area
        if(weightB<0||weightC<0||weightB+weightC>1)continue
        const cell=row*width+column
        buffer[cell]=Math.max(buffer[cell],az+weightB*(bz-az)+weightC*(cz-az))
      }
    }
  }
  const formula=car.type==='F',modern=[1,2,4].includes(car.id)
  const sides=Array.from({length:formula?modern?3:1:2},()=>({total:0,visible:0}))
  for(let cell=0;cell<lamp.length;cell++){
    if(lamp[cell]===-Infinity)continue
    const column=cell%width
    const central=Math.abs(column-width/2)*pixel<0.18
    if(!formula&&central)continue
    const side=sides[formula&&central?sides.length-1:Number(column>=width/2)]
    side.total++
    if(lamp[cell]>surface[cell])side.visible++
  }
  return sides.map(({total,visible})=>({total,visible,share:Math.round(1000*visible/Math.max(1,total))/10}))
}

async function check(){
  const {DoubleSide,Group,MeshStandardMaterial}=await import('three')
  const {cars}=await import('../catalog.js')
  const {sculpt}=await import('../sculpt.js')
  const {formulaCar}=await import('../formula.js')
  const material=()=>new MeshStandardMaterial({side:DoubleSide})
  const low=process.argv.includes('--low')
  const front=process.argv.includes('--front')
  const formula=process.argv.includes('--formula')
  assert.ok(!(formula&&front),'Formula cars have rear lights only')
  const minimum=formula?110:front?175:350
  const filters=process.argv.slice(2).filter(value=>!value.startsWith('--')).map(Number)
  const report={low,front,formula,cars:0,views:0,reflectors:0,minVisible:Infinity,minShare:100,total:0,visible:0}
  for(const car of cars){
    if((car.type==='F')!==formula||filters.length&&!filters.includes(car.id))continue
    const parent=new Group(),red=material(),white=material()
    if([1,2,4].includes(car.id))formulaCar(parent,car,material(),material(),material(),material(),red,low)
    else sculpt({car,parent,red,paint:material(),glass:material(),black:material(),silver:material(),white,radius:car.wheelRadius??0.35,low})
    parent.updateMatrixWorld(true)
    if(!front&&[12,13,14].includes(car.id)){
      const guides=parent.children.filter(mesh=>mesh.name==='classic-lamp-guide')
      const cores=parent.children.filter(mesh=>mesh.name==='classic-lamp-core')
      assert.equal(guides.length,2)
      assert.equal(cores.length,2)
      for(const guide of guides)assert.equal(guide.material,red)
      for(const core of cores)assert.equal(core.material===red,car.id===14)
      report.classicGuides=(report.classicGuides??0)+guides.length
    }
    if(['P','R','G'].includes(car.type)&&!front){
      const [family,perSide]={P:['prototype',[1,2,3,3,4,2][car.id-6]],R:['rally',[3,4,2,2][car.id-40]],G:['gt',[1,3,3,1,6,2,12,3][car.id-15]]}[car.type]
      const guides=parent.children.filter(mesh=>mesh.name===family+'-lamp-guide')
      const counts=[0,0]
      for(const guide of guides){
        assert.equal(guide.material,red,`${car.name} unlit tail segment`)
        guide.geometry.computeBoundingBox()
        const {min,max}=guide.geometry.boundingBox
        counts[Number(min.x+max.x>0)]++
        assert.ok(min.z>car.length*.5-.39,`${car.name} light outside rear panel`)
      }
      assert.deepEqual(counts,[perSide,perSide],`${car.name} tail layout`)
      report[family+'Guides']=(report[family+'Guides']??0)+guides.length
    }
    if([44,45,48,49,51,52,53,54,55,56,57,58,59].includes(car.id)){
      const panels=parent.children.filter(mesh=>mesh.name==='bumper-reflector')
      assert.equal(panels.length,2,`${car.name} reflector count`)
      for(const panel of panels){
        assert.notEqual(panel.material,red,`${car.name} brake and reflector material`)
        assert.ok(panel.material.color.r>panel.material.color.g*2,`${car.name} reflector tint`)
        report.reflectors++
      }
    }
    for(const degrees of [0,12]){
      const lamps=inspect(parent,car,front?white:red,degrees*Math.PI/180,front?-1:1)
      if(formula)assert.ok(lamps.at(-1).visible>=450,`${car.name} central rain light`)
      for(const lamp of lamps){
        report.minVisible=Math.min(report.minVisible,lamp.visible)
        report.minShare=Math.min(report.minShare,lamp.share)
        report.total+=lamp.total
        report.visible+=lamp.visible
      }
      if(filters.length||lamps.some(lamp=>lamp.share<80||lamp.visible<minimum))console.log(car.id,car.name,degrees,JSON.stringify(lamps))
      report.views++
    }
    report.cars++
  }
  console.log(JSON.stringify(report))
  assert.ok(report.cars&&report.minVisible>=minimum,'lamp projected area')
  assert.ok(report.minShare>=80,'lamp obscured')
}

check().catch(error=>{console.error(error);process.exitCode=1})
