import * as T from 'three'

const columns=80,rows=160,footprints=new WeakMap()

function rasterize(root,width,length){
  const floor=new Float32Array(columns*rows).fill(Infinity)
  const ceiling=new Float32Array(floor.length)
  const projection=new T.Matrix4().makeScale(columns/width,1,-rows/length)
  projection.setPosition(columns/2-.5,0,rows/2-.5)
  const transform=new T.Matrix4(),first=new T.Vector3(),second=new T.Vector3(),third=new T.Vector3()
  root.updateMatrixWorld(true)
  root.traverseVisible(mesh=>{
    if(!mesh.isMesh||mesh.material.transparent||mesh.isInstancedMesh)return
    transform.multiplyMatrices(projection,mesh.matrixWorld)
    const {index,attributes:{position}}=mesh.geometry
    const count=index?.count??position.count,indices=index?.array
    for(let offset=0;offset<count;offset+=3){
      first.fromBufferAttribute(position,indices?indices[offset]:offset).applyMatrix4(transform)
      second.fromBufferAttribute(position,indices?indices[offset+1]:offset+1).applyMatrix4(transform)
      third.fromBufferAttribute(position,indices?indices[offset+2]:offset+2).applyMatrix4(transform)
      const left=Math.max(0,Math.ceil(Math.min(first.x,second.x,third.x)))
      const right=Math.min(columns-1,Math.floor(Math.max(first.x,second.x,third.x)))
      if(left>right)continue
      const top=Math.max(0,Math.ceil(Math.min(first.z,second.z,third.z)))
      const bottom=Math.min(rows-1,Math.floor(Math.max(first.z,second.z,third.z)))
      if(top>bottom)continue
      second.sub(first);third.sub(first)
      const area=second.x*third.z-second.z*third.x
      if(Math.abs(area)<1e-8)continue
      for(let row=top;row<=bottom;row++)for(let column=left;column<=right;column++){
        const across=column-first.x,along=row-first.z
        const weightB=(across*third.z-along*third.x)/area
        const weightC=(along*second.x-across*second.z)/area
        if(weightB<0||weightC<0||weightB+weightC>1)continue
        const level=first.y+weightB*second.y+weightC*third.y,cell=row*columns+column
        floor[cell]=Math.min(floor[cell],level)
        ceiling[cell]=Math.max(ceiling[cell],level)
      }
    }
  })
  return {floor,ceiling}
}

function traceGround(root,width,length){
  const {floor,ceiling}=rasterize(root,width,length)
  const occlusion=new Float32Array(floor.length),samples=48
  for(let ray=0;ray<samples;ray++){
    const angle=ray*2.399963229728653,vertical=Math.sqrt((ray+.5)/samples)
    const horizontal=Math.sqrt(1-vertical*vertical)
    const across=horizontal*Math.cos(angle)*columns/width,along=horizontal*Math.sin(angle)*rows/length
    const steps=[]
    for(let range=.025;range<1.6;range=range*1.25+.027){
      const east=Math.round(across*range),south=Math.round(along*range)
      steps.push({east,south,offset:south*columns+east,height:vertical*range,weight:1/(1+range*range*2.6)})
    }
    for(let row=0;row<rows;row++)for(let column=0;column<columns;column++){
      const cell=row*columns+column
      for(let index=0;index<steps.length;index++){
        const step=steps[index],next=cell+step.offset
        if(column+step.east<0||column+step.east>=columns||next<0||next>=floor.length)break
        if(step.height<floor[next]||step.height>ceiling[next]+.045)continue
        occlusion[cell]+=step.weight
        break
      }
    }
  }
  const pixels=new Uint8Array(floor.length)
  for(let row=1;row<rows-1;row++)for(let column=1;column<columns-1;column++){
    const cell=row*columns+column
    let total=0
    for(const delta of [-columns,0,columns]){
      const line=cell+delta
      total+=(delta?1:2)*(occlusion[line-1]+2*occlusion[line]+occlusion[line+1])
    }
    const border=Math.min(1,column/6,(columns-1-column)/6,row/6,(rows-1-row)/6)
    pixels[cell]=Math.round(255*border*total/(samples*16))
  }
  return pixels
}

export function groundProjection(root,roadHeight){
  const patches=root.children.filter(mesh=>mesh.name==='underbody-occlusion'||mesh.name==='wheel-contact')
  const matrix=new T.Matrix4(),gradient=new T.Vector2()
  for(const mesh of patches)mesh.geometry.attributes.position.setUsage(T.DynamicDrawUsage)
  function project(index){
    if(!root.visible)return
    root.updateMatrix()
    for(const mesh of patches){
      if(!mesh.visible)continue
      mesh.updateMatrix()
      const transform=matrix.multiplyMatrices(root.matrix,mesh.matrix).elements
      const vertices=mesh.geometry.attributes.position
      const bias=mesh.name==='wheel-contact'?.006:.004
      let changed=false
      for(let offset=0;offset<vertices.count;offset++){
        const across=vertices.getX(offset),along=vertices.getY(offset)
        const east=transform[12]+across*transform[0]+along*transform[4]
        const south=transform[14]+across*transform[2]+along*transform[6]
        const level=transform[13]+across*transform[1]+along*transform[5]
        gradient.set(0,0)
        const surface=roadHeight(index,east,south,level-bias,gradient)
        const rate=transform[9]-gradient.x*transform[8]-gradient.y*transform[10]
        const height=rate>.5?T.MathUtils.clamp((surface+bias-level)/rate,-.35,.35):0
        if(Math.abs(vertices.getZ(offset)-height)<.0001)continue
        vertices.setZ(offset,height)
        changed=true
      }
      if(changed)vertices.needsUpdate=true
    }
  }
  function restore(){
    for(const mesh of patches){
      const vertices=mesh.geometry.attributes.position
      for(let offset=0;offset<vertices.count;offset++)vertices.setZ(offset,0)
      vertices.needsUpdate=true
    }
  }
  return {project,restore}
}

export function underbody(root,body,car,low=false){
  const width=car.width+1.6,length=car.length+1.6
  let pixels=footprints.get(car)
  if(!pixels){pixels=traceGround(root,width,length);footprints.set(car,pixels)}
  const map=new T.DataTexture(pixels,columns,rows,T.RedFormat)
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;map.generateMipmaps=true
  map.userData.owned=true;map.needsUpdate=true
  const material=new T.MeshBasicMaterial({map,color:0x030509,transparent:true,depthWrite:false,opacity:.87})
  const lift=new T.Vector3()
  material.customProgramCacheKey=()=> 'vehicle-ground-visibility-conforming'
  material.onBeforeCompile=shader=>{
    shader.uniforms.contactLift={value:lift}
    const varying='varying float groundRise;\n'
    shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      groundRise=position.z;`)
    shader.fragmentShader=varying+'uniform vec3 contactLift;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      float rise=dot(contactLift,vec3(vMapUv-.5,1.))-groundRise;
      diffuseColor.a*=texture2D(map,vMapUv).r*clamp(1.-rise*2.8,.14,1.13);`)
  }
  const mesh=new T.Mesh(new T.PlaneGeometry(width,length,low?4:14,low?8:24),material)
  mesh.name='underbody-occlusion';mesh.rotation.x=-Math.PI/2;mesh.position.y=.016
  mesh.onBeforeRender=()=>lift.set(width*Math.sin(body.rotation.z),length*Math.sin(body.rotation.x),body.position.y)
  root.add(mesh)
}
