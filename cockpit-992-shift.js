import * as T from 'three'

// The 408 px centre crop spans 124.8 mm. Fit the light guides between
// the printed tick ends (181 px from the centre) and the 59.2 mm rim.
const radius=57.3,spacing=.136
const onset=[.69,.732,.774,.816,.858,.9,.942]
const off=0x273039,green=0x26e070,amber=0xffc93c,red=0xff453d

function shiftLens(){
  const positions=[],colors=[],indices=[]
  // Concentric sections in mm, from the dark foot to the convex diffuser.
  // Linear intensities multiply each instance colour, even with the lamps off.
  for(const [halfWidth,halfArc,corner,z,light] of [
    [1.60,3.60,.41,3.52,.04],
    [1.57,3.56,.40,4.05,.16],
    [1.43,3.42,.37,4.19,.45],
    [1.37,3.36,.34,4.08,.22],
    [1.31,3.30,.32,4.31,.93],
    [1.06,3.02,.28,4.49,1.25]
  ]){
    const w=halfWidth,h=halfArc,c=corner,start=positions.length/3
    // Split the long sides at their midpoint to follow the dial curvature.
    const loop=[[w,0],[w,h-c],[w-c,h],[c-w,h],[-w,h-c],[-w,0],
      [-w,c-h],[c-w,-h],[w-c,-h],[w,c-h]]
    for(const [i,[offset,arc]] of loop.entries()){
      const angle=arc/radius,r=radius+offset
      positions.push((r*Math.cos(angle)-radius)*.001,r*Math.sin(angle)*.001,z*.001)
      colors.push(light,light,light)
      if(!start)continue
      const a=start+i,b=start+(i+1)%loop.length
      indices.push(a-loop.length,b-loop.length,a,a,b-loop.length,b)
    }
  }
  const crown=positions.length/3
  positions.push(0,0,.00456);colors.push(1.37,1.37,1.37)
  for(let i=0;i<10;i++)indices.push(crown-10+i,crown-10+(i+1)%10,crown)
  const lens=new T.BufferGeometry()
  lens.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  lens.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  lens.setIndex(indices)
  lens.computeVertexNormals()
  return lens
}

export function tachShiftStrips(){
  const material=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
  const lamps=new T.InstancedMesh(shiftLens(),material,14)
  lamps.name='tach-shift-strips'
  const pose=new T.Matrix4(),tint=new T.Color()
  for(const side of [-1,1])for(let i=0;i<7;i++){
    const angle=(3-i)*spacing
    pose.makeRotationZ(side>0?angle:Math.PI-angle)
    pose.setPosition(side*Math.cos(angle)*radius*.001,Math.sin(angle)*radius*.001,0)
    lamps.setMatrixAt(i+(side>0?7:0),pose)
  }
  // Both banks rise from the bottom. Leave the LCD and its refresh rate alone.
  let previous=7
  function update(rev){
    let count=0
    while(count<onset.length&&rev>=onset[count])count++
    if(count===previous)return
    for(let rank=Math.min(previous,count);rank<Math.max(previous,count);rank++){
      const index=6-rank
      tint.setHex(rank>=count?off:rank<3?green:rank<5?amber:red)
      lamps.setColorAt(index,tint);lamps.setColorAt(index+7,tint)
    }
    previous=count
    lamps.instanceColor.needsUpdate=true
  }
  update(0)
  return {lamps,update}
}
