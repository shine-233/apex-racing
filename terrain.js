import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {generator,trackSun} from './materials.js'
import {texture} from './models.js'
import {waterfront,cityscape,waterShadows,rahmah,jiadingPlots,caspianTower,crescentSite,siteSeed,helixRoute,helixPierRatios,outerLoopCamp,harborSignal,linerSite,bayIllumination,bayPower} from './waterfront.js'
import {rainfallWind} from './weather-cover.js'
import {plantWind} from './visual-race-wind.js'
import {plantPhaseAxis} from './terrain-plants.js'
import {marinaStart,marinaEnd,flyerEnd} from './harbor-wave.js'
import {roadHeight} from './surface.js'
import {groveShape,nativeGrove,nativeUnderstory} from './terrain-plants.js'
import {groundCover,groundPosition,nativeGround} from './terrain-ground.js'
import {reliefProfile,surveyLighting} from './terrain-landform.js'
import {localizeGround} from './gpu-track-locality.js'
import {cityRelief} from './landscape-preview.js'
import {routeRelief} from './landscape-routes.js'
import {horizonGrid} from './landscape-horizon-grid.js'
import {ridgeStreams,ridgeLattice} from './landscape-bake.js'
import {valleyMist,shadeRange,rainRange} from './race-horizon.js'
import {projectRidge} from './landscape-projection.js'
import {drySeasonResponse,vegetationLight,mistwoodCover,canopyMixture} from './terrain-ecology.js'

const tau=2*Math.PI
const smooth=(start,end,value)=>T.MathUtils.smoothstep(value,start,end)
const tint=(low,high,ratio)=>new T.Color(low).lerp(new T.Color(high),ratio)
const terrainSeeds=new WeakMap()
function field(seed){
  const random=generator(seed),values=new Float32Array(65536)
  for(let i=0;i<values.length;i++)values[i]=random()
  const sample=(east,south,period,maskEast=255,maskSouth=maskEast)=>{
    const across=east/period,down=south/period,col=Math.floor(across),row=Math.floor(down)
    const left=col&maskEast,right=(col+1)&maskEast,top=(row&maskSouth)*256,bottom=((row+1)&maskSouth)*256
    const horizontal=smooth(0,1,across-col),vertical=smooth(0,1,down-row)
    return (values[top+left]*(1-horizontal)+values[top+right]*horizontal)*(1-vertical)+(values[bottom+left]*(1-horizontal)+values[bottom+right]*horizontal)*vertical
  }
  terrainSeeds.set(sample,seed)
  return sample
}

function* survey(path,spacing,reach){
  const {points}=path,box=new T.Box3().setFromPoints(points)
  const width=Math.ceil((box.max.x-box.min.x+reach*2)/spacing)+1,height=Math.ceil((box.max.z-box.min.z+reach*2)/spacing)+1
  const left=box.min.x-reach,top=box.min.z-reach,total=width*height
  const PointIndex=points.length<=32768?Int16Array:Int32Array
  const near=new PointIndex(total).fill(-1),ceiling=new Float32Array(total).fill(Infinity),distances=new Float32Array(total).fill(Infinity)
  const radius=Math.ceil(48/spacing)+1,wideRails=path.track.id==='US5'||path.track.id==='US9'
  for(let index=0;index<points.length;index++){
    if((index&127)===127)yield
    const point=points[index],col=Math.round((point.x-left)/spacing),row=Math.round((point.z-top)/spacing)
    if(wideRails&&(point.railInsetLeft< -21||point.railInsetRight< -21)){
      const side=point.railInsetLeft< -21?-1:1
      const edge=point.width+5.52-(side<0?point.railInsetLeft:point.railInsetRight)
      const floor=Math.min(point.y,roadHeight(point,side*edge,path.track.width+5.52))-2.2
      for(let offset=30;offset<=edge+spacing;offset+=spacing){
        const across=Math.round((point.x+side*point.rx*offset-left)/spacing)
        const down=Math.round((point.z+side*point.rz*offset-top)/spacing)
        for(let column=across-1;column<=across+1;column++)for(let line=down-1;line<=down+1;line++){
          const site=line*width+column
          ceiling[site]=Math.min(ceiling[site],floor)
        }
      }
    }
    const lowEdge=point.y-Math.abs(point.bank??0)*((point.width??path.track.width)+5.52)-3.5
    for(let down=row-radius;down<=row+radius;down++){
      const base=down*width,dz2=(down*spacing+top-point.z)**2
      for(let across=col-radius;across<=col+radius;across++){
        const site=base+across,delta=(across*spacing+left-point.x)**2+dz2
        if(delta<distances[site]){distances[site]=delta;near[site]=index}
        if(delta<48**2&&lowEdge<ceiling[site])ceiling[site]=lowEdge
      }
    }
  }
  for(const direction of [1,-1]){
    for(let row=direction>0?1:height-2;row>=0&&row<height;row+=direction){
      if((row&15)===0)yield
      const base=row*width,previous=base-direction*width,south=row*spacing+top
      for(let col=direction>0?0:width-1;col>=0&&col<width;col+=direction){
        const site=base+col
        if(distances[site]<1600)continue
        const east=col*spacing+left
        // Neighbouring cells often refer to the same route point. Keep
        // visit order and Float32 writes for ties between distinct points.
        let last=near[site]
        for(let shift=0;shift<4;shift++){
          const across=col+(shift===3?-direction:shift-1)
          if(across<0||across>=width)continue
          const source=near[(shift===3?base:previous)+across]
          if(source<0||source===last)continue
          last=source
          const point=points[source],delta=(east-point.x)**2+(south-point.z)**2
          if(delta<distances[site]){distances[site]=delta;near[site]=source}
        }
      }
    }
  }
  return {near,ceiling,distances,box,width,height,left,top,total}
}

function geometry(positions,colors,indices,uv){
  const result=new T.BufferGeometry()
  const attribute=(values,size)=>new T.BufferAttribute(values instanceof Float32Array?values:new Float32Array(values),size)
  result.setAttribute('position',attribute(positions,3))
  result.setAttribute('color',attribute(colors,3))
  if(uv)result.setAttribute('uv',attribute(uv,2))
  result.setIndex(indices)
  return result
}

// Normals are accumulated while writing each cell. Normalize the shared
// stream before tiles split it, including the wetland transition fans.
function* groundNormals(n){
  for(let i=0;i<n.length;i+=3){
    if((i&8191)===0)yield
    const x=n[i],y=n[i+1],z=n[i+2],length=Math.sqrt(x*x+y*y+z*z)
    if(!length)continue
    const scale=1/length
    n[i]=x*scale;n[i+1]=y*scale;n[i+2]=z*scale
  }
}

class TerrainBatch{
  constructor(colored=true){
    this.colored=colored
    this.count=0
    this.pages=[]
  }
  append(matrix,color){
    const slot=this.count%64
    if(!slot)this.pages.push({matrices:new Float32Array(64*16),colors:this.colored?new Float32Array(64*3):null})
    const page=this.pages[this.pages.length-1]
    matrix.toArray(page.matrices,slot*16)
    if(page.colors)color.toArray(page.colors,slot*3)
    this.count++
  }
  mesh(shape,material){
    const mesh=new T.InstancedMesh(shape,material,this.count)
    if(this.colored)mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(this.count*3),3)
    for(let page=0;page<this.pages.length;page++){
      const {matrices,colors}=this.pages[page],start=page*64,length=Math.min(64,this.count-start)
      mesh.instanceMatrix.array.set(matrices.subarray(0,length*16),start*16)
      if(colors)mesh.instanceColor.array.set(colors.subarray(0,length*3),start*3)
    }
    this.pages.length=0
    return mesh
  }
}

function zones(scene,settings){
  const stride=settings.wet?320:480,reach=settings.wet?540:960
  const advance=16,cutoff=(reach+stride*.71)**2
  const cells=new Map(),key=(east,south)=>Math.floor(east/stride)*65536+Math.floor(south/stride)
  const group=(east,south)=>{
    const id=key(east,south)
    if(!cells.has(id)){
      const root=new T.Group()
      cells.set(id,{root,east:(Math.floor(east/stride)+0.5)*stride,south:(Math.floor(south/stride)+0.5)*stride,cutoff})
      scene.add(root)
    }
    return cells.get(id).root
  }
  group.key=key
  group.include=(east,south,box)=>{
    const cell=cells.get(key(east,south))
    const across=Math.max(cell.east-box.min.x,box.max.x-cell.east)
    const along=Math.max(cell.south-box.min.z,box.max.z-cell.south)
    cell.cutoff=Math.max(cell.cutoff,(reach+advance+Math.hypot(across,along))**2)
  }
  const update=scene.userData.update
  let lastEast=Infinity,lastSouth=Infinity
  scene.userData.update=sim=>{
    update?.(sim)
    if((lastEast-sim.x)**2+(lastSouth-sim.z)**2<advance*advance)return
    lastEast=sim.x;lastSouth=sim.z
    for(const cell of cells.values())cell.root.visible=(sim.x-cell.east)**2+(sim.z-cell.south)**2<cell.cutoff
  }
  return group
}

function pixelMap(data,size,format,colorSpace){
  const map=new T.DataTexture(data,size,size,format)
  map.colorSpace=colorSpace;map.anisotropy=8
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true;map.wrapS=map.wrapT=T.RepeatWrapping
  map.needsUpdate=true
  return map
}

function terrainPixels(size,draw,colorSpace=T.NoColorSpace){
  const stride=size*4,data=new Uint8ClampedArray(stride*size)
  draw({width:size,height:size,data})
  const scratch=new Uint8ClampedArray(stride)
  for(let row=0;row<Math.floor(size/2);row++){
    const top=row*stride,bottom=(size-1-row)*stride
    scratch.set(data.subarray(top,top+stride))
    data.copyWithin(top,bottom,bottom+stride)
    data.set(scratch,bottom)
  }
  return pixelMap(new Uint8Array(data.buffer),size,T.RGBAFormat,colorSpace)
}

const soilMaps=new Map()
function* prepareSoil(desert=false){
  if(soilMaps.has(desert))return soilMaps.get(desert)
  const random=generator(81122),noise=field(15460),data=new Uint8ClampedArray(512*512*4)
  // Fill bottom up, retaining the original random sequence and orientation.
  function rows(first,end){
    for(let row=first;row<end;row++){
      const bend=desert?Math.sin(row*Math.PI/64)*4:0
      for(let col=0;col<512;col++){
        const index=((511-row)*512+col)*4,mottle=noise(col,row,2)
        const patch=noise(col,row,8,63),variety=noise(col,row,16,31)
        const wave=desert?Math.sin((col+bend+row*.5+variety*5+patch*1.4)*Math.PI/4):0
        const value=desert?219+wave*(3+4*patch)+11*variety+8*mottle+random()*9:155+noise(col,row,.5)*18+patch*27+mottle*24+variety*14+random()*23
        data[index]=value+patch*11;data[index+1]=value;data[index+2]=value+9-variety*18
        // Alpha is linear even on an sRGB map. Reuse the periodic lattice
        // samples for the moisture field without another atlas or RNG pass.
        data[index+3]=255*(.55*variety+.31*patch+.14*mottle)
      }
    }
  }
  for(let first=0;first<512;first+=16){
    rows(first,first+16)
    yield
  }
  const map=pixelMap(new Uint8Array(data.buffer),512,T.RGBAFormat,T.SRGBColorSpace)
  soilMaps.set(desert,map)
  return map
}
function soilMap(desert=false){
  if(soilMaps.has(desert))return soilMaps.get(desert)
  const steps=prepareSoil(desert)
  let result
  do{result=steps.next()}while(!result.done)
  return result.value
}

function dressGround(material,track,settings,verge=false,lightScene=null){
  if(!(settings.quality>.8)||track.city)return
  const wet=!!settings.wet,sand=!!track.desert
  const stress=(drySeasonResponse(track)*(wet?.46:1)).toFixed(3)
  const cover={wet,sand,verge,stress,lightScene,soil:soilMap(sand)}
  groundCover(material,cover)
  return cover
}

// The verge is fitted after the forest has shaded the ground. Share this
// sampler only during construction, before the original grid is discarded.
const bankSurfaces=new WeakMap()
function bankSurface(attributes,left,top,width,height,spacing,ponds){
  const {color,normal,position}=attributes
  const rgb=color.array,n=normal.array,p=position.array
  const sample={tone:new T.Color(),normal:new T.Vector3(),height:0}
  return (east,south)=>{
    const wetland=ponds&&east>=ponds.west&&east<=ponds.east&&south>=ponds.north&&south<=ponds.south
    const cols=wetland?ponds.columns:width,rows=wetland?ponds.rows:height
    const x=wetland?(east-ponds.west)/ponds.pitch:T.MathUtils.clamp((east-left)/spacing,0,width-1)
    const z=wetland?(south-ponds.north)/ponds.pitch:T.MathUtils.clamp((south-top)/spacing,0,height-1)
    const col=Math.min(cols-2,Math.floor(x)),row=Math.min(rows-2,Math.floor(z))
    const site=(wetland?width*height:0)+row*cols+col
    const dx=x-col,dz=z-row,upper=dx+dz<=1
    const a=3*(upper?site:site+cols+1),b=3*(site+1),c=3*(site+cols)
    const wa=Math.abs(1-dx-dz),wb=upper?dx:1-dz,wc=upper?dz:1-dx
    sample.height=p[a+1]*wa+p[b+1]*wb+p[c+1]*wc
    sample.tone.setRGB(rgb[a]*wa+rgb[b]*wb+rgb[c]*wc,
      rgb[a+1]*wa+rgb[b+1]*wb+rgb[c+1]*wc,rgb[a+2]*wa+rgb[b+2]*wb+rgb[c+2]*wc)
    sample.normal.set(n[a]*wa+n[b]*wb+n[c]*wc,
      n[a+1]*wa+n[b+1]*wb+n[c+1]*wc,n[a+2]*wa+n[b+2]*wb+n[c+2]*wc)
    return sample
  }
}

// Each edge of a ribbon quad owns a separate inner/outer pair. Measure the
// actual width after fitting so a tapered runoff does not stretch the wear
// band. Embankments and the Suzuka crossing stay outside the wear interval.
export function dressVerge(scene,turf,track,settings){
  const contact=bankSurfaces.get(scene)
  bankSurfaces.delete(scene)
  if(track.city)return
  if(track.desert)turf.map=soilMap(true)
  const cover=dressGround(turf,track,settings,true)
  if(!cover)return
  // Convert the soil base colour to the verge's grass albedo. Both maps
  // are sampled in linear light, with the verge also carrying a turf tint.
  const soil=new T.Color(0xd6d0d0),grass=new T.Color(0x5b7149).multiply(turf.color)
  const sr=soil.r/grass.r,sg=soil.g/grass.g,sb=soil.b/grass.b
  const normal=new T.Vector3(),tone=new T.Color()
  for(const mesh of scene.children){
    if(mesh.material!==turf)continue
    const shape=mesh.geometry,xyz=shape.attributes.position
    const span=new Float32Array(xyz.count)
    if(shape.userData.vergeEdge){
      for(let i=0;i<xyz.count;i+=2){
        const x=xyz.getX(i+1)-xyz.getX(i),z=xyz.getZ(i+1)-xyz.getZ(i)
        span[i+1]=Math.sqrt(x*x+z*z)
      }
    }else{
      span.fill(8)
      const colors=shape.attributes.color,normals=shape.attributes.normal
      if(contact&&normals&&mesh.name!=='suzuka-crossing-banks'&&shape.index?.count*2===xyz.count*3){
        for(let i=1;i<xyz.count;i+=2){
          const x=xyz.getX(i),y=xyz.getY(i),z=xyz.getZ(i)
          if(i>2&&x===xyz.getX(i-2)&&y===xyz.getY(i-2)&&z===xyz.getZ(i-2)){
            normals.copyAt(i,normals,i-2)
            if(colors)colors.copyAt(i,colors,i-2)
            continue
          }
          const edge=contact(x,z)
          const blend=.78-.39*smooth(.5,3.2,Math.abs(y-edge.height))
          normal.fromBufferAttribute(normals,i)
          const sign=normal.y<0?-1:1
          normal.multiplyScalar(1-blend).addScaledVector(edge.normal,sign*blend).normalize()
          normals.setXYZ(i,normal.x,normal.y,normal.z)
          if(colors&&!track.desert){
            tone.setRGB(edge.tone.r*sr,edge.tone.g*sg,edge.tone.b*sb)
            colors.setXYZ(i,T.MathUtils.lerp(colors.getX(i),tone.r,blend),
              T.MathUtils.lerp(colors.getY(i),tone.g,blend),T.MathUtils.lerp(colors.getZ(i),tone.b,blend))
          }
        }
      }
    }
    shape.setAttribute('edgeMeters',new T.BufferAttribute(span,1))
  }
  const mowing=track.id==='US5'&&toeCenter
  turf.createNativeMaterial=params=>nativeGround(params,{wet:settings.wet,cover,mowing})
}
const linearValues=Uint8Array.from({length:256},(_,value)=>Math.round(255*T.ColorManagement.toWorkingColorSpace(new T.Color(value/255,0,0),T.SRGBColorSpace).r))
function packSlopes(image){
  const {data,width,height}=image
  for(let row=0;row<height;row++){
    const above=((row+height-1)%height)*width,below=((row+1)%height)*width
    for(let col=0;col<width;col++){
      const west=(col+width-1)%width,east=(col+1)%width
      const center=row*width,offset=(center+col)*4
      const slopeX=2*(data[(center+east)*4+1]-data[(center+west)*4+1])
      const slopeY=2*(data[(above+col)*4+1]-data[(below+col)*4+1])
      const diagonal=data[(above+east)*4+1]-data[(below+west)*4+1]
      const other=data[(below+east)*4+1]-data[(above+west)*4+1]
      data[offset]=128+(slopeX+diagonal+other)*.4
      data[offset+2]=128+(slopeY+diagonal-other)*.4
    }
  }
  for(let offset=1;offset<data.length;offset+=4)data[offset]=linearValues[data[offset]]
  return image
}

function terrainRelief(material){
  const prior=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>`${key}-terrain-relief`
  material.onBeforeCompile=shader=>{
    prior.call(material,shader)
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      vec3 soilSlope=vec3(0.);`).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      vec3 soilView=mat3(viewMatrix)*soilSlope;
      vec3 incline=soilView-normal*dot(normal,soilView);
      normal=normalize(normal-incline*faceDirection);`)
  }
}

let crags
function escarpment(material,tide,settings){
  crags??=terrainPixels(512,image=>{
    const noise=field(25010),random=generator(6117)
    for(let row=0;row<512;row++)for(let col=0;col<512;col++){
      const coarse=noise(col*4,row*8,8),fine=noise(col*2,row*2,4),warp=noise(col*16,row*8,32,255,127)
      const height=row+col*0.125+coarse*3+warp*6
      const band=Math.abs(Math.sin(height*Math.PI/16)),crack=1-smooth(0,0.44,band)
      const seams=Math.abs(Math.sin((col+warp*8+coarse*4)*Math.PI/32))
      const value=134+71*coarse+19*warp+28*fine+random()*21-crack*72-35*(1-smooth(0,0.24,seams))
      const index=(row*512+col)*4
      // Vertical weathering shares the two rock projections. This field is
      // periodic on both axes, even on cliffs cut across a material seam.
      const runoff=noise(col,row*.25,8,63,15)
      image.data[index+1]=value;image.data[index+3]=255*(.66*runoff+.34*fine)
    }
    packSlopes(image)
  })
  crags.anisotropy=4
  const coastal=tide> -1000
  material.customProgramCacheKey=()=>`escarpment-${coastal}-${settings.quality>.8}`
  material.onBeforeCompile=shader=>{
    shader.uniforms.rockMap={value:crags}
    shader.uniforms.tideHeight={value:tide}
    shader.uniforms.cliffDampness={value:settings.wet?1:0}
    groundPosition(shader)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      uniform sampler2D rockMap;
      uniform float tideHeight;
      uniform float cliffDampness;`).replace('#include <map_fragment>',`#include <map_fragment>
      vec3 weights=abs(normalize(vNormal*mat3(viewMatrix)));
      float cliff=smoothstep(${coastal?'.081,.42':'.12,.53'},1.-weights.y);
      float bandAxis=dot(groundPoint.xz,vec2(.043,-.064));
      float folds=sin(bandAxis*.57)+.47*sin(.081*groundPoint.z);
      float stratum=groundPoint.y*.72+folds*1.68+bandAxis;
      float contrast=1.-smoothstep(.73,3.84,fwidth(stratum));
      vec3 face=groundPoint+vec3(folds*1.67,folds*1.13,folds*2.1);
      vec3 faceDx=dFdx(face)/24.,faceDy=dFdy(face)/24.;
      if(cliff>0.01){
        float amount=weights.x/(weights.x+weights.z+0.001);
        vec4 west=textureGrad(rockMap,face.xy/24.,faceDx.xy,faceDy.xy);
        vec4 north=textureGrad(rockMap,face.zy/24.,faceDx.zy,faceDy.zy);
        vec3 stone=vec3(1.086,1.,.914)*mix(west.g,north.g,amount);
        float beds=sin(stratum+stone.r*.54)+.31*sin(stratum*2.39);
        float ledge=smoothstep(.36,1.12,beds)*contrast;
        stone*=vec3(1.07,.99,.91)*(.96+.12*folds+.12*beds*contrast-.31*ledge);
        ${settings.quality>.8?`
        float cliffRange=length(vViewPosition);
        float detail=1.-smoothstep(94.,276.,cliffRange);
        if(detail>.001){
          vec2 rockX=west.rb-128./255.,rockZ=north.rb-128./255.;
          vec3 erosion=mix(vec3(rockX,0.),vec3(0.,rockZ.yx),amount);
          float grain=1.-smoothstep(23.,74.,cliffRange);
          if(grain>.001){
            vec2 skew=vec2(.737,-.676);
            vec3 mineral=textureGrad(rockMap,vec2(dot(face.xz,skew),face.y)/4.3,
              vec2(dot(faceDx.xz,skew),faceDx.y)*(24./4.3),vec2(dot(faceDy.xz,skew),faceDy.y)*(24./4.3)).rgb;
            vec2 fineSlope=mineral.rb-128./255.;
            erosion+=vec3(fineSlope.x*skew.x,fineSlope.y,fineSlope.x*skew.y)*grain*.46;
            stone*=1.+(mineral.g-.49)*grain*.47;
          }
          soilSlope=cliff*detail*erosion*.83;
          float seep=mix(west.a,north.a,amount);
          float streak=(1.-smoothstep(.18,.409,seep))*detail;
          vec3 iron=mix(vec3(.87,.68,.52),vec3(.52,.55,.58),cliffDampness);
          stone*=mix(vec3(1.),iron,streak);
          stone+=vec3(.07,.063,.054)*detail*smoothstep(.55,.79,seep)*contrast;
        }`:''}
        stone*=mix(vec3(1.),vec3(.71,.74,.79),cliffDampness);
        float scrub=ledge*smoothstep(.23,.68,weights.y)*smoothstep(.08,.31,stone.g);
        stone=mix(stone,vec3(.084,.127,.058),scrub*.7);
        float tide=1.-smoothstep(.26,2.2,groundPoint.y-tideHeight+stone.g*.85);
        stone*=mix(vec3(1.),vec3(.43,.54,.53),tide);
        diffuseColor.rgb=mix(diffuseColor.rgb,stone,cliff);
      }`)
  }
}

function fairways(material,{axis,across,along,greens}){
  material.customProgramCacheKey=()=>'brickyard-crossing'
  material.onBeforeCompile=shader=>{
    shader.uniforms.courseAxis={value:new T.Vector4(axis.x,axis.z,across,along)}
    shader.uniforms.courseGreens={value:greens.map(([width,depth])=>new T.Vector2(width,depth))}
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      uniform vec4 courseAxis;
      varying vec2 coursePoint;`).replace('#include <begin_vertex>',`#include <begin_vertex>
      vec2 courseOffset=position.xz-courseAxis.xy;
      coursePoint=vec2(dot(courseOffset,courseAxis.zw),dot(courseOffset,vec2(-courseAxis.w,courseAxis.z)));`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      uniform vec2 courseGreens[4];
      varying vec2 coursePoint;`).replace('#include <map_fragment>',`#include <map_fragment>
      vec2 park=coursePoint;
      float footprint=clamp(fwidth(park.x)+fwidth(park.y),.25,4.);
      if(park.x>60.&&park.x<285.&&abs(park.y)<365.){
        float blade=cos((park.x+park.y*.43)*.89)*.056*(1.-smoothstep(1.5,4.,footprint));
        float lane=abs(park.x-236.-park.y*.083-10.*sin(park.y*.021));
        float hollow=abs(park.x-175.-park.y*.13-6.*cos(park.y*.026));
        float run=abs(park.x-97.+park.y*.045-5.*cos(park.y*.021));
        float path=max(lane-23.,abs(park.y+23.)-166.);
        path=min(path,max(hollow-18.,abs(park.y-143.)-133.));
        path=min(path,max(run-18.,abs(park.y+91.)-101.));
        vec3 turf=vec3(.135,.268,.073)*(1.+blade);
        diffuseColor.rgb=mix(diffuseColor.rgb,turf,.68*(1.-smoothstep(-1.,3.+footprint,path)));
        for(int index=0;index<4;index++){
          vec2 delta=park-courseGreens[index];
          float green=length(delta*vec2(.92,1.06));
          float bunker=length(vec2(abs(delta.x)-16.,delta.y+5.)*vec2(1.53,.72));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.54,.442,.247),.87*(1.-smoothstep(4.,5.6+footprint,bunker)));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.199,.344,.091)*(1.+blade),.82*(1.-smoothstep(12.,14.+footprint,green)));
        }
      }`)
  }
}

const speedwayLots=[
  [124,-21,52,104,-1.7],[239,49,94,55,11.8],[245,305,119,62,12.5],
  [-30,294,70,43,-4.7],[-95,393,80,98,-7.1],[-61,-292,94,40,2.5],[-89,-406,147,88,6.4]
]
const speedwayAccess=[
  [[184,-477],[145,-321],[168,-131],[168,127],[157,263],[108,354],[11,378],[-36,402]],
  [[-324,-47],[-369,36],[-364,77],[-318,141],[-275,177],[-234,187],[-178,192],[-123,201]],
  [[-24,-479],[-9,-394],[4,-315],[-11,-274],[-117,-269],[-179,-234]],
  [[108,354],[138,311],[188,267],[219,250],[278,228],[312,211],[362,163],[456,94],[506,59]],
  [[-178,192],[-137,296],[-98,299],[-81,318],[-32,330],[45,337],[111,358]]
]
const speedwayRail=[[-447,-497],[-294,-311],[-264,-270],[-243,-232],[-224,-186],[-212,-147],[-204,-109],
  [-200,-76],[-198,-39],[-202,74],[-206,190],[-210,285],[-216,334],[-227,384],[-255,497]]
const railLevels=[18.8,13.1,11.9,11.1,10.3,9.8,9.2,8.9,8.4,7.1,5.4,4,2.9,1.9,.33]
const speedwayCamps=[
  {east:-181,south:-76,angle:.075,lanes:0,pitches:5},
  {east:-181,south:81,angle:-.024,lanes:0,pitches:6},
  {east:-183,south:266,angle:-.123,lanes:0,pitches:4},
  {east:-236,south:253,angle:.12,lanes:0,pitches:3},
  {east:-395,south:377,angle:-.064,lanes:3,pitches:6}
]
const lagunaCamps=[
  {east:-763,south:-99,angle:.24,lanes:1,pitches:3},
  {east:-356,south:493,angle:-.19,lanes:1,pitches:4},
  {east:-220,south:353,angle:1.31,lanes:1,pitches:5},
  {east:-220,south:552,angle:-1.24,lanes:2,pitches:6},
  {east:-494,south:-604,angle:.69,lanes:2,pitches:6},
  {east:-656,south:-518,angle:-.83,lanes:1,pitches:3},
  {east:-902,south:-307,angle:-.56,lanes:2,pitches:4}
]
function gradedTerraces(camps,groundAt,clearance,spacing,left,top,width,height,altitude,mask){
  const pads=camps?camps.map(({east,south,angle,lanes,pitches})=>[east,south,angle,lanes*15+9,pitches*12.9+9]):[]
  pads.push(camps?[334,46,0,113,95]:[186,2,.089,73,70])
  if(!camps)pads.push([outerLoopCamp.east,outerLoopCamp.south,outerLoopCamp.angle,54,22])
  for(const [east,south,angle,acrossRadius,alongRadius] of pads){
    const cosine=Math.cos(angle),sine=Math.sin(angle)
    const radius=Math.hypot(acrossRadius,alongRadius)+23
    const firstColumn=Math.max(0,Math.floor((east-radius-left)/spacing)),lastColumn=Math.min(width-1,Math.ceil((east+radius-left)/spacing))
    const firstRow=Math.max(0,Math.floor((south-radius-top)/spacing)),lastRow=Math.min(height-1,Math.ceil((south+radius-top)/spacing))
    const ground=groundAt(east,south)
    const grade=(axis,depth)=>T.MathUtils.clamp((groundAt(east+axis*33,south+depth*33)-groundAt(east-axis*33,south-depth*33))/66,-.032,.032)
    const crossfall=grade(cosine,-sine),rise=grade(sine,cosine)
    for(let row=firstRow;row<=lastRow;row++)for(let column=firstColumn;column<=lastColumn;column++){
      const site=row*width+column,distance=Math.sqrt(clearance[site])
      const horizontal=column*spacing+left-east,vertical=row*spacing+top-south
      const across=horizontal*cosine-vertical*sine,along=horizontal*sine+vertical*cosine
      const edge=Math.max(Math.abs(across)-acrossRadius,Math.abs(along)-alongRadius)
      const blend=(1-smooth(0,23,edge))*smooth(51,77,distance)
      altitude[site]=T.MathUtils.lerp(altitude[site],ground+crossfall*across+rise*along,blend)
      mask[site]*=1-blend
    }
  }
}
const campAccess=[
  [[-179,-234],[-209,-172],[-193,-143],[-187,-77],[-186,67],[-188,190]],
  [[-169,194],[-158,236],[-178,315]],
  [[-244,186],[-240,269],[-235,303]],
  [[-364,77],[-389,101],[-452,197],[-449,374],[-446,465]]
]
const speedwayEntries=[
  [[148,-38],[168,-38]],[[198,32],[168,32]],[[188,298],[137,298]],
  [[-38,302],[-38,333]],[[-69,390],[-15,395]],[[-22,-277],[-9,-277]],[[-22,-383],[-8,-383]]
]
const speedwayLinks=speedwayAccess.concat(speedwayEntries,campAccess,[speedwayRail])
const wolfHill=[[280,48,109,177],[392,38,103,145]]
const wolfEntries=[[[225,46],[186,46]],[[340,46],[280,46]]]
const watkinsLots=[
  [143,4,43,131,.076],[198,1,45,134,.093],[241,-2,21,133,.093],
  [139,-79,39,6,.117],[137,-96,39,12,.107],[136,-115,39,12,.126],
  [221,-184,15,12,.121],[223,-165,15,12,.121],[224,-146,15,12,.105],
  [226,-127,15,12,.12],[228,-106,15,11,.092],
  [174,-120,19,12,.11],[175,-101,19,12,.109],[176,-84,19,6,.109],
  [185,-141,46,12,.106],[183,-160,46,12,.106],[181,-179,46,12,.106]
]
const watkinsEntries=[[[148,69],[149,79]],[[204,68],[204,72]],[[247,64],[248,68]]]
const watkinsAisles=[
  [[196,278],[176,261],[67,173],[35,136]],
  [[83,-64],[111,-65],[113,43],[115,54],[122,71],[138,98],[144,114],[146,125]],
  [[492,82],[413,93],[361,100],[276,110]],[[376,189],[285,195]],
  [[237,114],[233,70],[219,-73]],[[138,98],[142,85],[150,79],[162,76],[178,74],[233,70]],
  [[178,74],[165,-69]],[[267,24],[351,18]],[[259,-76],[219,-73],[165,-69],[111,-65]],[[233,69],[271,66]],
  [[149,-263],[155,-187],[159,-128],[165,-69]],[[219,-73],[207,-196]],
  [[231,-197],[238,-117],[240,-102],[237,-97]],[[237,-97],[217,-95]],[[238,-117],[215,-115]],
  [[237,-137],[213,-134]],[[235,-156],[211,-154]],[[233,-176],[209,-173]],[[231,-197],[165,-194],[155,-187]],
  [[213,-134],[159,-128],[112,-122]],[[211,-154],[157,-147],[114,-142]],[[209,-173],[156,-167],[115,-163]],
  [[242,-267],[230,-266],[149,-263],[119,-260],[101,-254],[83,-245],[74,-230],[66,-212],[55,-186],[33,-191]],
  [[83,-245],[70,-258],[65,-271],[68,-285],[81,-300],[107,-303],[208,-299],[218,-295],[225,-273],[230,-266]],
  [[83,-64],[85,-159],[88,-186],[91,-195],[91,-198],[66,-212]],
  [[83,-64],[71,-64],[68,50],[99,49],[101,47],[99,-65]],[[185,-92],[162,-89],[119,-84],[113,-87],[112,-122],[115,-163],[108,-168],[86,-168]],
  [[112,-103],[161,-109],[184,-111]],[[353,-67],[260,-59]],[[327,-114],[307,-117],[271,-122],[256,-121]],
  [[181,265],[217,222],[219,217],[216,209],[148,159],[127,145],[120,147],[109,157]]
]
const lagunaLinks=[
  [[224,-324],[207,-346],[180,-362],[-212,-470],[-276,-472],[-347,-492],[-442,-497],[-504,-490],[-599,-494],[-625,-485],[-679,-456],[-708,-435],[-768,-407],[-845,-356],[-854,-335],[-853,-318],[-842,-294],[-824,-277],[-795,-256],[-740,-242],[-616,-250],[-594,-244],[-571,-231],[-543,-201],[-505,-108],[-420,6],[-403,22],[-385,31],[-333,38]],
  [[95,254],[80,237],[75,213],[100,141],[98,92],[77,-4],[51,-40],[40,-64],[36,-88],[40,-106],[63,-142],[216,-308],[224,-324],[263,-324]],
  [[-273,-886],[-275,-850],[-298,-770],[-288,-705],[-306,-559],[-296,-527],[-284,-513],[-273,-507],[-207,-499],[-189,-481],[-187,-464]],
  [[-294,424],[-302,495],[-336,550],[-346,575],[-349,646],[-233,671],[-178,702],[-161,703],[-133,718],[-132,741],[-143,779],[-140,786],[-130,800],[-77,839],[-64,842],[-31,836],[8,799]],
  [[-480,460],[-470,459],[-445,481],[-424,479],[-361,404],[-349,396],[-339,399],[-317,418],[-287,425],[-272,425],[-231,410],[-148,422],[-108,416],[-62,398],[-49,400],[-36,411],[1,379],[64,339],[75,322],[95,254],[151,217],[170,195],[185,161],[189,132],[183,-49],[199,-95],[238,-158],[245,-181],[251,-283],[263,-324]],
  [[-571,-494],[-591,-544],[-596,-585],[-596,-683],[-625,-823],[-618,-855],[-595,-883]]
]
const lagunaTracks=[
  [[-595,-618],[-582,-631],[-563,-688],[-575,-750],[-576,-783],[-560,-811],[-551,-817],[-527,-815],[-509,-790],[-506,-778],[-503,-727],[-507,-675],[-498,-627],[-491,-612],[-482,-605],[-423,-577],[-418,-561],[-426,-553],[-454,-545],[-496,-520],[-519,-519],[-550,-543],[-579,-605],[-595,-618]],
  [[-631,-564],[-617,-563],[-610,-552],[-614,-521],[-623,-508],[-659,-496],[-695,-506],[-700,-516],[-691,-535],[-663,-552],[-631,-564]],
  [[-1023,-331],[-994,-362],[-946,-389],[-920,-430],[-917,-452],[-900,-480],[-871,-497],[-854,-500],[-816,-487]],
  [[549,-168],[509,-193],[468,-207],[436,-210],[350,-199],[293,-234],[249,-250]]
]
const watkinsLinks=[
  [[290,258],[274,109],[267,48],[257,-75],[240,-264],[233,-323],[272,-333]],
  [[20,294],[53,291],[122,284],[195,276],[299,264],[406,254],[526,241],[611,229],[659,225],[676,228]],
  [[11,1473],[-33,1097],[-74,662],[-104,449],[-129,312],[-140,194],[-135,67],[-85,-106],[-67,-195],[-67,-226],[-83,-357],[-61,-419],[-84,-653]],
  [[477,-444],[474,-368],[479,-328],[517,-229],[571,-66],[581,-27],[702,133],[743,192],[750,212],[753,318],[744,381],[799,882],[802,923],[790,981],[809,1166]],
  [[350,31],[489,81],[512,173],[526,241],[622,720],[634,769],[627,846],[640,1095],[628,1099],[614,1097],[595,1079],[561,1018],[541,936],[513,791],[467,652],[474,597],[429,422],[442,410],[336,316],[299,264]],
  [[180,617],[24,492],[-46,434],[-52,418],[-54,304],[-48,287],[-46,117],[-56,104],[-83,101],[-91,91],[-92,24],[-55,-197],[-56,-252],[-73,-356],[-40,-431],[-34,-486],[220,-466]],
  [[274,109],[144,123],[35,134],[35,-156],[31,-217],[37,-284],[46,-305],[66,-325],[96,-331],[233,-323]],
  [[99,1305],[74,1202],[72,1120],[62,1078],[18,958],[24,904],[1,716],[1,654],[18,631],[180,617],[253,641],[270,644],[321,639],[383,623],[419,613],[474,597]],
  [[489,81],[503,74],[541,23],[553,7],[569,-15],[581,-27]],
  [[141,324],[136,330],[129,368],[129,386],[130,427],[135,465],[126,547]]
]
const watkinsTracks=[
  [[343,-459],[325,-396],[343,-358],[414,-270],[450,-237],[476,-198],[507,-128],[540,-76],[571,-66]],
  [[611,229],[628,296],[665,507],[685,696],[655,713],[631,757]],
  [[655,713],[647,704],[633,635],[554,260],[544,252],[527,249]],
  [[582,233],[637,512],[670,704]],
  [[305,640],[300,613],[335,594],[338,564],[305,474],[260,460],[184,455],[135,580]]
]
function roadSegments(links){
  // Adjacent segments share a small bounding box. Skip whole runs when
  // querying whether trees, crops or hedges are clear of service roads.
  const runs=[]
  for(const route of links)for(let index=1;index<route.length;){
    let west=Infinity,north=Infinity,east=-Infinity,south=-Infinity
    const segments=[],stop=Math.min(index+8,route.length)
    for(;index<stop;index++){
      const [start,top]=route[index-1],[end,bottom]=route[index],across=end-start,along=bottom-top
      west=Math.min(west,start,end);east=Math.max(east,start,end)
      north=Math.min(north,top,bottom);south=Math.max(south,top,bottom)
      segments.push({start,top,across,along,inverse:1/(across*across+along*along)})
    }
    runs.push({west,north,east,south,segments})
  }
  return runs
}
const speedwaySegments=roadSegments(speedwayLinks),lagunaSegments=roadSegments(lagunaLinks.concat(lagunaTracks,wolfEntries))
const watkinsSegments=roadSegments(watkinsLinks.concat(watkinsTracks,watkinsEntries,watkinsAisles))
const watkinsUnderpasses=[[547,15,-.927,20],[401,618,-.271,37],[129,406,1.546,41]]
function serviceGrades(routes,{spacing,width,height,left,top,distances,ceiling,altitude,groundAt,waterline,reach}){
  const targets=new Map()
  for(const route of routes){
    const profile=[]
    for(let index=1;index<route.length;index++){
      const [start,north]=route[index-1],[end,south]=route[index]
      const steps=Math.ceil(Math.hypot(end-start,south-north)/5)
      for(let sample=index===1?0:1;sample<=steps;sample++){
        const east=T.MathUtils.lerp(start,end,sample/steps),depth=T.MathUtils.lerp(north,south,sample/steps)
        profile.push({east,depth,level:groundAt(east,depth)})
      }
    }
    for(let index=0;index<profile.length;index++){
      const {east,depth,level}=profile[index]
      const col=Math.round((east-left)/spacing),row=Math.round((depth-top)/spacing)
      let sum=0,weights=0
      for(let shift=-4;shift<=4;shift++){
        const sample=profile[index+shift]
        if(!sample)continue
        const weight=5-Math.abs(shift)
        sum+=sample.level*weight;weights+=weight
      }
      const target=T.MathUtils.clamp(sum/weights,level-1.25,level+1.25)
      for(let down=Math.max(0,row-2);down<=Math.min(height-1,row+2);down++){
        for(let across=Math.max(0,col-2);across<=Math.min(width-1,col+2);across++){
          const site=down*width+across
          if(distances[site]<48**2||distances[site]>(reach-36)**2||waterline[site]>.002)continue
          const gap=Math.hypot(across*spacing+left-east,down*spacing+top-depth)
          if(gap>=15)continue
          const strength=1-smooth(4,15,gap),weight=strength**2
          if(!targets.has(site))targets.set(site,{height:0,weight:0,strength:0})
          const entry=targets.get(site)
          entry.height+=weight*target;entry.weight+=weight;entry.strength=Math.max(entry.strength,strength)
        }
      }
    }
  }
  for(const [site,entry] of targets){
    const weight=entry.strength*smooth(48,67,Math.sqrt(distances[site]))
    altitude[site]=Math.min(ceiling[site],T.MathUtils.lerp(altitude[site],entry.height/entry.weight,weight))
  }
}
const speedwaySites={
  US5:{lots:watkinsLots,entries:watkinsEntries,links:watkinsLinks,tracks:watkinsTracks,camps:[]},
  US8:{lots:speedwayLots.map(lot=>lot.slice(0,4)),entries:speedwayEntries,links:speedwayAccess,tracks:campAccess,camps:speedwayCamps},
  US9:{lots:wolfHill,entries:wolfEntries,links:lagunaLinks,tracks:lagunaTracks,camps:lagunaCamps}
}
function terrainOverlay(material,width,height,paint){
  let map
  function release(){
    material.removeEventListener('dispose',release)
    if(!map)return
    map.dispose()
    map.image.width=0;map.image.height=0
    map=null
  }
  material.addEventListener('dispose',release)
  return ()=>map??=texture(width,height,paint)
}

function watkinsHeelMeadow(context){
  const random=generator(3995)
  context.save()
  context.translate(107.2,738)
  context.rotate(-.06347)
  context.scale(.44,.44)
  context.translate(-360,-360)
  for(const [left,top,width,height,lean] of [[15,118,574,218,-.044],[39,139,189,538,.11],[341,388,290,271,.067],[424,48,298,151,.37]]){
    context.save();context.translate(left,top);context.rotate(lean)
    for(let strip=0;strip<width;strip+=10+random()*5){
      const start=random()*height*.22-7,end=height-random()*height*.21
      const shade=context.createLinearGradient(0,start,0,end)
      const tint=random()<.49?'#bdb787':'#4c6235'
      shade.addColorStop(0,tint+'00');shade.addColorStop(.21,tint+'35')
      shade.addColorStop(.74,tint+'39');shade.addColorStop(1,tint+'00')
      context.fillStyle=shade;context.fillRect(strip,start,8+random()*4,end-start)
    }
    for(let patch=0;patch<42;patch++){
      const across=random()*width,along=random()*height,size=6+random()*26
      const stain=context.createRadialGradient(across,along,0,across,along,size)
      stain.addColorStop(0,patch%3?'#ae9a6659':'#3c593d4c');stain.addColorStop(1,'#9b955d00')
      context.fillStyle=stain;context.fillRect(across-size,along-size,size*2,size*2)
    }
    context.restore()
  }
  for(const [left,top,count,east,south,across,along] of [[195,56,19,17.1,.3,22,-45],[196,95,17,17,.4,20,-42],
    [205,151,7,17.4,-.14,15,-32],[516,122,8,15.2,.89,-3,44],[150,196,10,-.62,16,39,16],
    [117,132,7,.13,15.8,-52,-12],[53,277,9,16.3,-.17,-10,36],[41,195,5,16.8,.26,-8,-39]]){
    for(let mark=0;mark<count;mark++){
      const start=left+mark*east,level=top+mark*south,fade=.72+random()*.28
      context.beginPath();context.moveTo(start,level);context.lineTo(start+across*fade,level+along*fade)
      context.lineWidth=1.2+random()*.6;context.strokeStyle=mark%3?'#e1cf9d78':'#c3b99467';context.stroke()
    }
  }
  for(const displacement of [-2.4,2.4]){
    context.beginPath();context.moveTo(461,125+displacement)
    context.bezierCurveTo(529,135+displacement,557,246+displacement,646,217+displacement)
    context.strokeStyle='#a4977279';context.lineWidth=3.35;context.stroke()
    context.strokeStyle='#70664780';context.lineWidth=1.38;context.stroke()
  }
  context.restore()
}

function speedwayGround(material,id,wet){
  const laguna=id==='US9',watkins=id==='US5'
  const {lots,entries,links,tracks,camps}=speedwaySites[id]
  const speedwayMap=terrainOverlay(material,2048,2048,context=>{
    if(watkins){context.scale(.89,.89);context.translate(680,760)}
    else if(laguna)context.translate(1280,1024)
    else{context.scale(2,2);context.translate(512,512)}
    context.lineJoin='round';context.lineCap='round'
    const wear=generator(watkins?792557:laguna?642703:115240)
    if(watkins)watkinsHeelMeadow(context)
    for(const {east,south,angle,lanes,pitches} of camps){
      context.save();context.translate(east,south);context.rotate(-angle)
      const span=lanes*15+7,run=pitches*12.9+6
      context.fillStyle='#888354b0';context.fillRect(-span,-run,span*2,run*2)
      context.fillStyle='#a79878b9';context.fillRect(-span,-3,span*2,6)
      for(let lane=-lanes;lane<=lanes;lane++)context.fillRect(lane*15-6.25,-run,3.15,run*2)
      context.restore()
    }
    for(const route of links){
      context.beginPath();context.moveTo(...route[0])
      for(const point of route.slice(1))context.lineTo(...point)
      context.strokeStyle='#938975';context.lineWidth=9.1;context.stroke()
      context.strokeStyle='#555653';context.lineWidth=7.5;context.stroke()
      if(laguna||watkins){
        context.strokeStyle='#292b2a44';context.lineWidth=5.8;context.stroke()
        context.strokeStyle='#65645f74';context.lineWidth=3.2;context.stroke()
        for(let index=1;index<route.length;index++){
          const [east,south]=route[index-1],[end,bottom]=route[index]
          const span=Math.hypot(end-east,bottom-south)
          context.save();context.translate(east,south);context.rotate(Math.atan2(bottom-south,end-east))
          for(let station=wear()*23;station<span-6;station+=17+wear()*31){
            const width=1+wear()*2.26,offset=wear()*(7-width)-3.5
            context.fillStyle=wear()<.46?'#77766e66':'#292f2d55'
            context.fillRect(station,offset,1.7+wear()*4.3,width)
          }
          context.restore()
        }
      }
      context.setLineDash([3,5]);context.strokeStyle='#b5ad84';context.lineWidth=.43;context.stroke();context.setLineDash([])
    }
    for(const route of tracks){
      context.beginPath();context.moveTo(...route[0])
      for(const point of route.slice(1))context.lineTo(...point)
      context.strokeStyle='#a99c82';context.lineWidth=4.15;context.stroke()
      if(laguna||watkins){
        context.strokeStyle='#725f4a75';context.lineWidth=2.82;context.stroke()
        context.strokeStyle='#a7a47cbe';context.lineWidth=1.14;context.stroke()
      }
    }
    if(watkins){
      context.beginPath()
      for(const route of watkinsAisles){
        context.moveTo(...route[0]);for(const point of route.slice(1))context.lineTo(...point)
      }
      context.strokeStyle='#87806f';context.lineWidth=6.47;context.stroke()
      context.strokeStyle='#595b58';context.lineWidth=5.62;context.stroke()
      context.strokeStyle='#adab965e';context.lineWidth=.34
      for(const route of watkinsAisles){
        const [first,second]=route
        const length=Math.hypot(first[0]-second[0],first[1]-second[1])
        if(length<12)continue
        context.save();context.translate(...first);context.rotate(Math.atan2(second[1]-first[1],second[0]-first[0]))
        context.beginPath();context.moveTo(5,.09);context.lineTo(5,2.66);context.stroke();context.restore()
      }
    }
    for(const [index,[east,south,width,depth,angle=0]] of lots.entries()){
      context.save();context.translate(east,south);context.rotate(-angle);context.translate(-east,-south)
      const narrow=watkins&&index>=watkinsEntries.length
      const left=east-width/2,top=south-depth/2
      context.fillStyle='#77776e';context.fillRect(left-1,top-1,width+2,depth+2)
      context.fillStyle='#55575a';context.fillRect(left,top,width,depth)
      if(!laguna){
        context.strokeStyle='#afaf9c';context.lineWidth=.36;context.beginPath()
        for(let along=top+(narrow?3:5);along<=top+depth-(narrow?2.5:4);along+=narrow?6:12){
          for(let across=left+(narrow?1.23:3);across<left+width-(narrow?.71:2);across+=3.05){
            context.moveTo(across,along-2.52);context.lineTo(across,along+2.52)
          }
        }
        context.stroke()
      }
      if(narrow){context.restore();continue}
      context.fillStyle='#5f6263';context.fillRect(east-3.4,top,6.8,depth)
      const [entryEast,entrySouth]=entries[index][0]
      if(laguna)context.fillRect(left,entrySouth-3.4,width,6.8)
      else if(!watkins)context.fillRect(Math.min(entryEast,east)-3.4,entrySouth-3.4,Math.abs(entryEast-east)+6.8,6.8)
      context.fillStyle='#bebaa5'
      for(let along=top+9;along<top+depth-5;along+=24){
        if(Math.abs(along-entrySouth)<6)continue
        context.fillRect(east-.23,along,.46,4.6)
        context.beginPath();context.moveTo(east-1.26,along+1.1)
        context.lineTo(east,along-1.24);context.lineTo(east+1.26,along+1.1);context.fill()
      }
      context.restore()
    }
    for(const [[start,top],[end,bottom]] of entries){
      context.save();context.translate(start,top);context.rotate(Math.atan2(bottom-top,end-start))
      context.fillStyle='#555653';context.fillRect(-.5,-3.75,Math.hypot(end-start,bottom-top)-(watkins?0:2.7),7.5)
      context.fillStyle='#c8c7bb'
      if(watkins)context.fillRect(.64,.15,.48,3.22)
      else{
        for(let mark=-3;mark<=3;mark++)context.fillRect(5.5,mark-.26,2.6,.52)
        context.fillRect(8.65,.15,.48,3.22)
      }
      context.restore()
    }
    if(watkins){
      for(const [east,south,angle,span] of watkinsUnderpasses){
        context.save();context.translate(east,south);context.rotate(angle)
        const tunnel=context.createLinearGradient(-span/2-11,0,span/2+11,0)
        tunnel.addColorStop(0,'#15181700');tunnel.addColorStop(.27,'#111411dd')
        tunnel.addColorStop(.73,'#111411dd');tunnel.addColorStop(1,'#15181700')
        context.fillStyle=tunnel;context.fillRect(-span/2-11,-4.7,span+22,9.4)
        for(const side of [-1,1]){
          context.fillStyle='#978f7f';context.fillRect(-span/2-4,side*4.67-.62,span+8,1.24)
          context.fillStyle='#48443e';context.fillRect(-span/2-4,side*4.02-.3,span+8,.6)
        }
        context.restore()
      }
    }
    if(laguna||watkins)return
    context.lineCap='butt';context.beginPath();context.moveTo(...speedwayRail[0])
    for(const point of speedwayRail.slice(1))context.lineTo(...point)
    context.strokeStyle='#77736d';context.lineWidth=5.21;context.stroke()
    context.strokeStyle='#47403a';context.lineWidth=2.83;context.setLineDash([.35,.37]);context.stroke()
  })
  const previous=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>`${key}-speedway-lots-${id}`
  material.onBeforeCompile=shader=>{
    previous.call(material,shader)
    shader.uniforms.speedwayLots={value:speedwayMap()}
    shader.uniforms.accessDamp={value:wet?1:0}
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      varying vec2 speedwayUv;`).replace('#include <begin_vertex>',`#include <begin_vertex>
      speedwayUv=${watkins?'vec2(0.,1.)+(position.xz+vec2(680.,760.))*vec2(.89,-.89)/2048.':laguna?'vec2(.625,.5)+position.xz*vec2(1.,-1.)/2048.':'vec2(.5)+position.xz*vec2(1.,-1.)/1024.'};`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      uniform sampler2D speedwayLots;
      uniform float accessDamp;
      varying vec2 speedwayUv;`).replace('#include <color_fragment>',`#include <color_fragment>
      vec4 accessPaving=texture2D(speedwayLots,speedwayUv);
      vec2 sheetEdge=min(speedwayUv,1.-speedwayUv);
      accessPaving.a*=smoothstep(0.,.0015,min(sheetEdge.x,sheetEdge.y));
      vec3 gravel=texture2D(map,speedwayUv*213.).rgb;
      ${laguna?`
      vec2 lotPoint=(speedwayUv-vec2(.625,.5))*vec2(2048.,-2048.);
      vec2 lotFootprint=max(vec2(.003),fwidth(lotPoint));
      ${wolfHill.map(([east,south,width,depth])=>`{
        vec2 lotLocal=lotPoint-vec2(${east.toFixed(1)},${south.toFixed(1)});
        vec2 lotSpan=vec2(${(width*.5).toFixed(1)},${(depth*.5).toFixed(1)});
        if(all(lessThan(abs(lotLocal),lotSpan-1.5))&&abs(lotLocal.x)>3.4&&abs(lotPoint.y-46.)>3.4){
          vec2 spacing=vec2(3.05,12.);
          vec2 cell=abs(mod(lotLocal+lotSpan-vec2(3.,5.)+.5*spacing,spacing)-.5*spacing);
          vec2 coverage=clamp((vec2(.065,2.52)-cell)/lotFootprint+.5,0.,1.);
          float strength=coverage.x*coverage.y*min(1.,.13/lotFootprint.x);
          accessPaving.rgb=mix(accessPaving.rgb,vec3(.71,.68,.58),strength);
        }
      }`).join('')}`:''}
      accessPaving.rgb*=mix(vec3(.87)+gravel*.36,vec3(.56,.61,.67)+gravel*.21,accessDamp);
      diffuseColor.rgb=mix(diffuseColor.rgb,accessPaving.rgb,accessPaving.a);`)
  }
}

function speedwayDistance(east,south,laguna=false){
  let distance=Infinity
  for(const [center,depth,width,length] of laguna?wolfHill:speedwayLots){
    distance=Math.min(distance,Math.max(Math.abs(center-east)-width/2,Math.abs(depth-south)-length/2))
  }
  if(!laguna)for(const camp of speedwayCamps){
    distance=Math.min(distance,Math.max(Math.abs(east-camp.east)-camp.lanes*15-15,Math.abs(south-camp.south)-camp.pitches*12.9-10))
  }
  if(distance<=0)return distance
  return laneDistance(east,south,laguna?lagunaSegments:speedwaySegments,distance+5)-5
}

function laneDistance(east,south,runs,limit=Infinity){
  let nearest=limit*limit
  for(const run of runs){
    const dx=Math.max(0,run.west-east,east-run.east),dz=Math.max(0,run.north-south,south-run.south)
    if(dx*dx+dz*dz>nearest)continue
    for(const {start,top,across,along,inverse} of run.segments){
      const offset=east-start,shift=south-top
      const ratio=T.MathUtils.clamp((offset*across+shift*along)*inverse,0,1)
      nearest=Math.min(nearest,(offset-ratio*across)**2+(shift-ratio*along)**2)
    }
  }
  return Math.sqrt(nearest)
}

export function serviceClearance(id,east,south){
  if(id==='US9')return speedwayDistance(east,south,true)
  if(id!=='US5')return Infinity
  let distance=laneDistance(east,south,watkinsSegments)-4.9
  for(const [center,depth,width,length,angle] of watkinsLots){
    const across=east-center,along=south-depth,cosine=Math.cos(angle),sine=Math.sin(angle)
    const edge=Math.max(Math.abs(across*cosine-along*sine)-width/2,Math.abs(across*sine+along*cosine)-length/2)
    distance=Math.min(distance,edge-1)
  }
  return distance
}

function speedwayGrade(east,south,elevation,distance){
  if(distance<49||distance>590)return elevation
  let target=elevation
  for(const [center,depth,width,length,level] of speedwayLots){
    const edge=Math.max(Math.abs(east-center)-width/2,Math.abs(south-depth)-length/2)
    if(edge<32)target=T.MathUtils.lerp(target,level+.009*(east-center)-.013*(south-depth),1-smooth(5,32,edge))
  }
  if(east< -130&&Math.abs(south)<548){
    const terrace=Math.max(Math.abs(east+395)-57,Math.abs(south-377)-91)
    if(terrace<36)target=T.MathUtils.lerp(target,2.68-.018*(south-377)-.012*(east+395),1-smooth(3,36,terrace))
    let index=1
    while(index<speedwayRail.length-1&&south>speedwayRail[index][1])index++
    const [start,top]=speedwayRail[index-1],[end,bottom]=speedwayRail[index]
    const fraction=(south-top)/(bottom-top),center=T.MathUtils.lerp(start,end,fraction)
    const grade=T.MathUtils.lerp(railLevels[index-1],railLevels[index],fraction)
    const shelf=13+16*smooth(-196,-156,south)*(1-smooth(325,361,south))
    const edge=Math.abs(east-center)-shelf
    if(edge<32)target=T.MathUtils.lerp(target,grade-.006*Math.abs(east-center),(1-smooth(0,32,edge))*(1-smooth(497,548,Math.abs(south))))
  }
  return T.MathUtils.lerp(elevation,target,smooth(49,65,distance))
}

function speedwayRails(scene,land){
  const positions=[],indices=[]
  for(let section=1;section<speedwayRail.length;section++){
    const [east,south]=speedwayRail[section-1],[end,bottom]=speedwayRail[section]
    const length=Math.hypot(end-east,bottom-south),samples=Math.ceil(length/1.5)
    const cosine=(bottom-south)/length,sine=(end-east)/length
    for(let sample=0;sample<=samples;sample++){
      if(!sample&&section>1)continue
      const across=T.MathUtils.lerp(east,end,sample/samples),along=T.MathUtils.lerp(south,bottom,sample/samples)
      for(const sign of [-1,1]){
        const start=positions.length/3
        for(const [offset,rise] of [[-.061,.025],[-.04,.16],[.04,.16],[.061,.025]]){
          const lateral=sign*(1.435*.5+.04)+offset
          const horizontal=across+cosine*lateral,vertical=along-sine*lateral
          positions.push(horizontal,land.groundAt(horizontal,vertical)+rise,vertical)
        }
        if(start<8)continue
        for(let index=start;index<start+3;index++)indices.push(index-8,index,index-7,index-7,index,index+1)
      }
    }
  }
  const rails=new T.BufferGeometry()
  rails.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  rails.setIndex(indices);rails.computeVertexNormals()
  scene.add(new T.Mesh(rails,new T.MeshStandardMaterial({color:0xb6aba0,metalness:.48,roughness:.39})))
}

function parkingShell(cabin=false){
  const vertices=[],faces=[]
  const sections=cabin?[[-.5,.446,-.44],[-.303,.414,.366],[-.146,.401,.483],[.19,.405,.488],[.327,.419,.37],[.5,.45,-.435]]:
    [[-.5,.41,.26],[-.475,.459,.327],[-.373,.488,.392],[-.234,.5,.5],[.322,.5,.5],[.465,.477,.421],[.5,.421,.364]]
  for(const [along,half,rise] of sections){
    const start=vertices.length/3
    if(cabin){
      vertices.push(-.49,-.5,along,.49,-.5,along,half,rise-.032,along,
        half*.69,rise,along,-half*.69,rise,along,-half,rise-.032,along)
    }else{
      vertices.push(-half*.92,-.5,along,half*.92,-.5,along,half,.126,along,
        half*.93,rise,along,-half*.93,rise,along,-half,.126,along)
    }
    if(!start)continue
    for(let side=0;side<6;side++){
      const first=start+side,next=start+(side+1)%6
      faces.push(first-6,next-6,next,first-6,next,first)
    }
  }
  const tail=vertices.length/3-6
  for(let side=1;side<5;side++)faces.push(0,side+1,side,tail,tail+side,tail+side+1)
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.setIndex(faces)
  const shell=cabin?geometry:geometry.toNonIndexed()
  shell.computeVertexNormals()
  return shell
}

function parkingWheel(){
  function cylinder(thickness,diameter,offset,tint){
    const shape=new T.CylinderGeometry(diameter*.5,diameter*.5,thickness,8).rotateZ(Math.PI/2).translate(offset,0,0)
    shape.deleteAttribute('uv')
    const color=new T.Color(tint),colors=new Float32Array(shape.attributes.position.count*3)
    for(let index=0;index<colors.length;index+=3)color.toArray(colors,index)
    shape.setAttribute('color',new T.BufferAttribute(colors,3))
    return shape
  }
  return mergeGeometries([cylinder(.231,.66,0,0x242526),cylinder(.038,.41,.115,0x858a8f)])
}

function parkingFinish(glass){
  const material=glass?new T.MeshStandardMaterial({roughness:.29,metalness:.37}):new T.MeshLambertMaterial()
  material.customProgramCacheKey=()=>glass?'parking-glazing':'parking-finish'
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      varying vec3 parkingPoint;`).replace('#include <begin_vertex>',`#include <begin_vertex>
      parkingPoint=position;`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 parkingPoint;`).replace('#include <color_fragment>',`#include <color_fragment>
      vec3 panel=abs(parkingPoint);
      vec3 feather=max(vec3(.001),fwidth(parkingPoint)*.55);
      ${glass?`
      vec2 windowBorder=panel.xz/vec2(.89-.18*parkingPoint.y,.78-.44*parkingPoint.y);
      float edge=smoothstep(.41,.472,min(windowBorder.x,windowBorder.y));
      float pillar=1.-smoothstep(.021,.021+feather.z,abs(parkingPoint.z+.013));
      float quarter=1.-smoothstep(.011,.011+feather.z,abs(parkingPoint.z-.252));
      float frame=max(edge,max(pillar,quarter)*smoothstep(.39,.46,windowBorder.x));
      diffuseColor.rgb*=mix(.41,1.56,smoothstep(-.47,.38,parkingPoint.y));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.013,.015,.018),frame);`:`
      float endFace=smoothstep(.465,.499,panel.z);
      float widthAA=min(.084,feather.x),heightAA=min(.09,feather.y);
      float lampX=1.-smoothstep(.093,.093+widthAA,abs(panel.x-.327));
      float lampY=1.-smoothstep(.078,.078+heightAA,abs(parkingPoint.y-.175));
      vec3 lens=parkingPoint.z<0.?vec3(.73,.78,.79):vec3(.42,.012,.006);
      diffuseColor.rgb=mix(diffuseColor.rgb,lens,endFace*lampX*lampY);
      float center=1.-smoothstep(.22,.22+widthAA,panel.x);
      float grille=1.-smoothstep(.102,.102+heightAA,abs(parkingPoint.y+.01));
      float skirt=1.-smoothstep(-.36,-.31+heightAA,parkingPoint.y);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.013,.017,.022),max(skirt*.89,endFace*center*grille));
      float plate=1.-smoothstep(.115,.115+widthAA,panel.x);
      float plateHeight=1.-smoothstep(.063,.063+heightAA,abs(parkingPoint.y+.123));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.65,.66,.55),endFace*plate*plateHeight);`}`)
  }
  return material
}

function speedwayParking(scene,land,settings,id){
  const laguna=id==='US9',watkins=id==='US5'
  const detailed=settings.quality>.8
  const {lots,entries}=speedwaySites[id]
  const groups=Array.from({length:3},()=>({shells:new TerrainBatch(),trim:new TerrainBatch(),glass:new TerrainBatch(),
    shadows:new TerrainBatch(),wheels:new TerrainBatch(false),fittings:new TerrainBatch()}))
  const palette=[0xeeeeec,0x363c48,0xb5bec2,0x263953,0x953626,0xe9e7e1,0x4a4c56,0xd9d5cd,0x2c3842,0x683338]
  const frame=new T.Matrix4(),transform=new T.Matrix4(),rotate=new T.Matrix4(),size=new T.Matrix4()
  const normal=new T.Vector3(),up=new T.Vector3(0,1,0),tilt=new T.Quaternion()
  const contacts=new Float64Array(4),tone=new T.Color()
  function block(batch,east,level,south,width,height,depth,paint,travel=0){
    transform.makeTranslation(east,level,south).multiply(size.makeScale(width,height,depth))
    transform.premultiply(frame)
    transform.elements[13]+=travel
    batch.append(transform,paint===null?null:tone.setHex(paint))
  }
  for(const [index,[center,depth,width,length,angle=0]] of lots.entries()){
    const {shells,trim,glass,shadows,wheels,fittings}=groups[depth< -200?0:depth<200?1:2]
    const narrow=watkins&&index>=watkinsEntries.length
    const [[entryEast,entrySouth],[streetEast,streetSouth]]=entries[index]??[[center,depth],[center,depth]]
    const heading=Math.atan2(streetEast-entryEast,streetSouth-entrySouth)
    if(!narrow)for(const sign of [-1,1]){
      const east=entryEast+Math.sin(heading)*(watkins?-.5:4)+Math.cos(heading)*sign*4.75
      const south=entrySouth+Math.cos(heading)*(watkins?-.5:4)-Math.sin(heading)*sign*4.75
      frame.makeRotationY(heading).setPosition(east,land.groundAt(east,south),south)
      block(trim,0,2.35,0,.125,4.85,.125,0x53565b)
      block(trim,0,4.75,0,.74,.17,.5,0xd8d8cb)
      block(trim,0,.48,0,.34,1,.34,0xdf9d30)
      block(trim,0,2.68,0,1.12,1.12,.15,0x22558b)
      block(trim,-.19,2.68,.081,.132,.77,.024,0xf2f3ea)
      block(trim,.06,3,.081,.39,.13,.024,0xf2f3ea)
      block(trim,.06,2.62,.081,.39,.13,.024,0xf2f3ea)
      block(trim,.19,2.81,.081,.13,.25,.024,0xf2f3ea)
    }
    for(let row=narrow?3:5;row<=length-(narrow?2.5:4);row+=narrow?6:12)for(let column=narrow?2.755:4.525;column<width-(narrow?1.6:3.525);column+=3.05){
      const offset=column-width*.5,station=row-length*.5
      const east=center+offset*Math.cos(angle)+station*Math.sin(angle)
      const south=depth+station*Math.cos(angle)-offset*Math.sin(angle)
      if(!narrow&&Math.abs(offset)<4.45)continue
      if(laguna&&Math.abs(south-entrySouth)<6.1)continue
      if(!laguna&&!watkins&&south>Math.min(entrySouth,streetSouth)-6.1&&south<Math.max(entrySouth,streetSouth)+6.1&&
        east>Math.min(center,entryEast,streetEast)-4.6&&east<Math.max(center,entryEast,streetEast)+4.6)continue
      const random=generator(1+siteSeed(east,south,79101)%2147483646)
      if(random()>(detailed?.73:.48))continue
      const across=(land.groundAt(east+1,south)-land.groundAt(east-1,south))*.5
      const along=(land.groundAt(east,south+2)-land.groundAt(east,south-2))*.25
      const clearance=land.clearance(east,south)
      if(across*across+along*along>.034||clearance<89**2)continue
      tilt.setFromUnitVectors(up,normal.set(-across,1,-along).normalize())
      frame.makeRotationFromQuaternion(tilt).multiply(rotate.makeRotationY(angle+(random()<.48?0:Math.PI)+(random()-.5)*.11))
      const van=random()<.23,paint=palette[Math.floor(random()*palette.length)]
      const span=1.74+random()*.21,run=van?4.78:4.15+random()*.47
      const cabin=van?3.56:2.44,top=van?1.95:1.43+random()*.18
      const wheelTrack=span*.508-.102,wheelbase=run*.32
      let chassisLevel=0
      const axes=frame.elements
      for(let index=0;index<4;index++){
        const localX=index&2?wheelTrack:-wheelTrack,localZ=index&1?wheelbase:-wheelbase
        const wheelEast=east+localX*axes[0]+localZ*axes[8]
        const wheelSouth=south+localX*axes[2]+localZ*axes[10]
        contacts[index]=land.groundAt(wheelEast,wheelSouth)-localX*axes[1]-localZ*axes[9]
        chassisLevel+=contacts[index]*.25
      }
      frame.setPosition(east,chassisLevel,south)
      if(detailed)for(let index=0;index<4;index++){
        const side=index&2?1:-1,station=index&1?wheelbase:-wheelbase,travel=contacts[index]-chassisLevel
        block(wheels,side*wheelTrack,.33,station,side,1,side,null,travel)
      }
      block(shells,0,.63,0,span,.77,run,paint)
      block(glass,0,(.94+top)*.5,.25,span*.94,top-.94,cabin,0x2c3944)
      block(trim,0,top-.024,.28,span*.73,.116,cabin*.595,paint)
      block(trim,0,.28,0,span*.9,.31,run*.86,0x1b1e23)
      if(!detailed)continue
      block(shadows,0,.043,0,span*1.46,1,run*1.21,0x15171a)
      if(clearance>195**2)continue
      const close=clearance<152**2
      if(close){
        block(fittings,0,.63,-run*.499,span*.53,.21,.04,0x282c2e)
        block(fittings,0,.52,run*.498,.44,.15,.042,0xd4d4bf)
        block(fittings,0,.43,run*.48,span*.83,.13,.244,0x2e3032)
        if(van)for(const side of [-1,1])block(fittings,side*span*.29,top+.09,.25,.056,.094,cabin*.67,0x4b4c4a)
      }
      for(const sign of [-1,1]){
        if(close){
          const glassOffset=span*.401
          block(fittings,sign*glassOffset,(top+.94)*.5,.19,span*.144,top-.94,.093,0x1f2529)
          block(fittings,sign*(span*.5+.068),1.047,.25-cabin*.38,.212,.116,.174,paint)
        }
        block(fittings,sign*span*.33,.77,run*.5,.49,.16,.045,0x942520)
        block(fittings,sign*span*.33,.77,-run*.5,.49,.16,.045,0xd5d6cd)
      }
    }
  }
  const body=land.blockShape??=new T.BoxGeometry(),windows=parkingShell(true)
  const painted=land.solidPaint??=new T.MeshLambertMaterial()
  const parts=[['shells',parkingShell(),parkingFinish(false)],['trim',body,painted],['glass',windows,parkingFinish(true)]]
  if(detailed){
    parts.push(['fittings',body,painted])
    parts.push(['wheels',parkingWheel(),new T.MeshLambertMaterial({vertexColors:true})])
    const shadow=new T.MeshBasicMaterial({transparent:true,opacity:settings.wet?.62:.78,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
    shadow.customProgramCacheKey=()=>'parking-contact'
    shadow.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
        varying vec2 parkingFootprint;`).replace('#include <begin_vertex>',`#include <begin_vertex>
        parkingFootprint=uv*2.-1.;`)
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
        varying vec2 parkingFootprint;`).replace('#include <color_fragment>',`#include <color_fragment>
        vec2 local=abs(parkingFootprint);
        vec2 edge=max(vec2(0.),local-vec2(.36,.57));
        float chassis=1.-smoothstep(.18,.62,length(edge*vec2(1.,1.46)));
        float tyre=1.-smoothstep(.025,.19,length((local-vec2(.62,.53))*vec2(1.,1.82)));
        diffuseColor.a*=max(chassis*.74,tyre);`)
    }
    parts.push(['shadows',new T.PlaneGeometry().rotateX(-Math.PI/2),shadow])
  }
  const ranges=[]
  for(const group of groups){
    for(const [part,geometry,material] of parts){
      const batch=group[part]
      if(!batch.count)continue
      const mesh=batch.mesh(geometry,material)
      mesh.name=`parking-${part}`
      if(part==='wheels'||part==='fittings'||part==='shadows'){
        mesh.computeBoundingSphere()
        const {center,radius}=mesh.boundingSphere
        ranges.push({mesh,center,radius,reach:part==='shadows'?375:part==='wheels'?261:226})
      }
      const parent=laguna?land.group(334,46):watkins?land.group(187,0):scene
      parent.add(mesh)
    }
  }
  if(ranges.length){
    const update=scene.userData.update
    scene.userData.update=sim=>{
      update?.(sim)
      for(const {mesh,center,radius,reach} of ranges)mesh.visible=(sim.x-center.x)**2+(sim.z-center.z)**2<(radius+reach)**2
    }
  }
}

function castelletDistance(east,south){
  const lane=Math.max(Math.abs(east-271-.0068*south)-72,Math.abs(south-441)-890)
  const hangars=Math.max(Math.abs(east-413)-91,Math.abs(south-480)-440)
  return Math.min(lane,hangars)
}

function silverstoneDistance(east,south){
  const helipad=Math.hypot(east-218.5,south-110.5)-11
  const service=Math.max(Math.abs(south+223-.358*(east-139))-8,Math.abs(east-306)-171)
  const across=east-978,along=south+83
  const strip=Math.max(Math.abs(.901*across-.434*along)-23,Math.abs(.434*across+.901*along)-122)
  return Math.min(helipad,service,strip)
}

function helicopterShadow(context,east,south,yaw){
  context.save();context.translate(east,south);context.rotate(-yaw)
  context.scale(1.71,3.45)
  const contact=context.createRadialGradient(0,0,0,0,0,1)
  contact.addColorStop(0,'rgba(28,26,29,.68)');contact.addColorStop(.59,'rgba(31,29,36,.42)')
  contact.addColorStop(1,'rgba(37,33,35,0)')
  context.fillStyle=contact;context.fillRect(-1,-1,2,2)
  context.restore()
}

function jiadingGround(material){
  const jiadingMap=terrainOverlay(material,2048,1024,context=>{
    context.scale(2,2);context.translate(688,416)
    context.lineCap='round';context.lineJoin='round'
    const roads=[[[52,-221],[34,-185],[23,-164],[13,-140],[9,-127],[2,-102],[-1,-77]],
      [[-595,-280],[-546,-195],[-537,-181],[-503,-123],[-480,-84],[-470,-67]],
      [[-219,-310],[-214,-251],[-207,-178],[-226,-177],[-246,-178],[-237,-251],[-229,-310]],
      [[110,-212],[48,-115],[12,-58],[-16,-58],[-38,-97],[-74,-159],[-103,-211]],
      [[-56,-129],[-42,-135],[-25,-140],[-7,-141],[13,-140],[31,-136],[50,-129]],
      [[288,-110],[243,-111],[177,-113],[112,-114],[48,-115]],
      [[-226,-177],[-227,-99],[-227,-74]],[[-38,-97],[-227,-99],[-419,-101]],
      [[-347,-216],[-419,-101],[-436,-74],[-442,-68],[-455,-66],[-464,-66],[-470,-67]],
      [[-371,-178],[-395,-189],[-419,-196],[-443,-200],[-464,-200],[-485,-197],[-504,-193],[-537,-181]]]
    for(const [width,color] of [[9.6,'#b2aea2'],[7.6,'#626461'],[6.8,'#757773']]){
      context.lineWidth=width;context.strokeStyle=color
      for(const road of roads){
        context.beginPath();context.moveTo(...road[0]);for(const point of road.slice(1))context.lineTo(...point)
        context.stroke()
      }
    }
    for(const [east,south] of [[-255,-99],[-198,-99],[-362,-100],[-71,-98],[92,-114],[219,-112]]){
      context.fillStyle='#d7d7c9'
      for(let stripe=-3;stripe<=3;stripe++)context.fillRect(east-2.8,south+stripe-.25,5.6,.55)
    }
  })
  airfieldLayer(material,jiadingMap,'jiading','(position.x+688.)/1024.,(96.-position.z)/512.')
}

function silverstoneGround(material){
  const silverstoneMap=terrainOverlay(material,2048,1024,context=>{
    context.scale(2,2);context.translate(-90,300)
    const lane=[[139,-223],[196,-203],[213,-197],[281,-172],[342,-150],[383,-136],[446,-113],[474,-103]]
    context.beginPath();context.moveTo(...lane[0]);context.lineJoin='round'
    for(const point of lane.slice(1))context.lineTo(...point)
    for(const [width,tint] of [[9.8,'#999580'],[8.5,'#64625a'],[7.6,'#74726b']]){
      context.lineWidth=width;context.strokeStyle=tint;context.stroke()
    }
    context.setLineDash([3.5,6.4]);context.lineWidth=.33;context.strokeStyle='#cfcbbd';context.stroke();context.setLineDash([])
    context.save();context.translate(978,-83);context.rotate(-Math.atan2(102,212))
    for(let index=0;index<10;index++){
      context.fillStyle=index%2?'rgba(131,145,70,.59)':'rgba(149,158,81,.59)'
      context.fillRect(index*3.5-17.5,-117.6,3.5,235.2)
    }
    context.fillStyle='#dedcc5'
    for(const side of [-1,1]){
      for(let mark=-109;mark<110;mark+=22)context.fillRect(17*side-.43,mark,.86,4.3)
      for(let mark=-12;mark<=12;mark+=6)context.fillRect(mark-1,117*side-.5,2,1.1)
    }
    context.restore()
    for(const [east,south,radius] of [[218.5,110.5,4.5],[970,-100,5.1]]){
      context.save();context.translate(east,south);context.rotate(Math.atan2(102,212))
      context.fillStyle='#777875'
      if(radius>5)context.fillRect(-radius,-radius,2*radius,2*radius)
      else{context.beginPath();context.arc(0,0,radius,0,tau);context.fill()}
      context.strokeStyle='#f8e486';context.lineWidth=.39
      context.beginPath();context.arc(0,0,radius-.61,0,tau);context.stroke()
      context.fillStyle='#f5f5ec'
      for(const side of [-1,1])context.fillRect(side*1.36-.36,-2.11,.72,4.22)
      context.fillRect(-1.36,-.36,2.72,.72)
      context.restore()
    }
    helicopterShadow(context,218.5,110.5,-.82)
  })
  airfieldLayer(material,silverstoneMap,'silverstone','(position.x-90.)/1024.,(212.-position.z)/512.')
}

function castelletGround(material){
  const airportMap=terrainOverlay(material,512,2048,context=>{
    context.translate(-90,512)
    const line=(points,width,color)=>{
      context.beginPath();context.moveTo(...points[0])
      for(const point of points.slice(1))context.lineTo(...point)
      context.lineWidth=width;context.strokeStyle=color;context.stroke()
    }
    context.lineJoin='round'
    context.fillStyle='#8a897f';context.fillRect(344,75,64,365);context.fillRect(346,434,94,480)
    const service=[[391,99],[393,135],[449,173],[452,334],[482,422],[490,705],[504,763],[505,913],[434,914]]
    line(service,7.4,'#927f6c');line(service,6.3,'#5f605b')
    for(const station of [195,259,319])line([[426,station],[450,station]],4.6,'#5f605b')
    for(const station of [459,582,749])line([[437,station],[491,station]],5.1,'#5f605b')
    context.fillStyle='#65665b';context.fillRect(440,356,26,44)
    for(let slot=0;slot<13;slot++){
      context.fillStyle='#c5c4b7';context.fillRect(440,358+3.1*slot,5.6,.33)
      context.fillRect(460,358+3.1*slot,5.6,.33)
    }
    const routes=[[[257,-224],[291,-224],[298,-211],[305,788],[264,788]],
      [[260,273],[390,273],[390,875]],[[261,362],[390,362]],[[264,751],[390,751]]]
    for(const route of routes)line(route,13.5,'#61625c')
    for(const route of routes)line(route,.8,'#cbb24d')
    for(const [east,south] of [[350,123],[378,123],[387,164]]){
      context.strokeStyle='#dddcc7';context.lineWidth=.69
      context.beginPath();context.arc(east,south,6.3,0,tau);context.stroke()
      context.fillStyle='#e0e2db';context.font='bold 9px sans-serif';context.textAlign='center';context.fillText('H',east,south+3)
    }
    for(let station=483;station<895;station+=41)line([[390,station],[424,station]],.64,'#d2b852')
    helicopterShadow(context,378,123,1.44)
    context.translate(262,441);context.rotate(-.0068)
    context.fillStyle='#505259';context.fillRect(-15,-742.5,30,1485)
    context.fillStyle='#deddd1'
    for(const side of [-1,1])context.fillRect(14*side-.28,-742,.56,1484)
    for(const heading of ['12','30']){
      for(const side of [-1,1]){
        for(const mark of [1.4,4.6,7.8,11])context.fillRect(side*mark-.83,-737,1.66,29)
        context.fillRect(side*8-1.75,-513,3.5,29)
      }
      context.font='bold 13px sans-serif';context.textAlign='center'
      context.fillText(heading,0,-687)
      context.rotate(Math.PI)
    }
    for(let along=-668;along<656;along+=57)context.fillRect(-.42,along,.84,27)
  })
  airfieldLayer(material,airportMap,'castellet','(position.x-90.)/512.,.75-position.z/2048.')
}

function airfieldLayer(material,map,site,coordinates){
  const prior=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>`${key}-${site}`
  material.onBeforeCompile=shader=>{
    prior.call(material,shader)
    shader.uniforms.airfieldMap={value:map()}
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      varying vec2 runwayUv;`).replace('#include <begin_vertex>',`#include <begin_vertex>
      runwayUv=vec2(${coordinates});`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec2 runwayUv;
      uniform sampler2D airfieldMap;`).replace('#include <color_fragment>',`#include <color_fragment>
      vec4 asphalt=texture2D(airfieldMap,runwayUv);
      diffuseColor.rgb=mix(diffuseColor.rgb,asphalt.rgb,asphalt.a);`)
  }
}

function foothillHaze(material){
  const prior=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>`${key}-foothill-haze`
  material.onBeforeCompile=shader=>{
    prior.call(material,shader)
    shader.vertexShader=shader.vertexShader.replace('#include <fog_vertex>',`#include <fog_vertex>
      #ifdef USE_FOG
        float distanceOverHill=max(0.,vFogDepth-168.);
        vFogDepth=min(vFogDepth,168.)+distanceOverHill/(1.+distanceOverHill*.00265);
      #endif`)
  }
}

let clayCells
function driedMud(material,shoreline){
  clayCells??=terrainPixels(256,image=>{
    const seed=generator(137885)
    const noise=field(27486)
    const cells=Array.from({length:256},()=>[seed()*.93+.035,seed()*.93+.035,.89+seed()*.23,.49+seed()*.84])
    for(let row=0;row<256;row++)for(let col=0;col<256;col++){
      const east=col/16+.61*noise(col,row,32,7)+.095*noise(col,row,4,63)
      const south=row/16+.73*noise(row,col,32,7)+.107*noise(row,col,4,63)
      const horizontal=Math.floor(east),vertical=Math.floor(south)
      let first=Infinity,second=Infinity,tone=1,width=1
      for(let depth=vertical-1;depth<=vertical+1;depth++)for(let across=horizontal-1;across<=horizontal+1;across++){
        const sample=cells[(depth&15)*16+(across&15)]
        const delta=(east-across-sample[0])**2+(south-depth-sample[1])**2
        if(delta<first){second=first;first=delta;tone=sample[2];width=sample[3]}
        else if(delta<second)second=delta
      }
      const seam=Math.sqrt(second)-Math.sqrt(first)
      const flake=12*(1-smooth(.056,.157,seam))*smooth(.031,.067,seam)
      const value=tone*(83+93*smooth(.003,.073*width,seam)+seed()*25+flake)
      const offset=4*(row*256+col)
      image.data[offset+1]=value;image.data[offset+3]=255
    }
    packSlopes(image)
  })
  const prior=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>`${key}-dry-lake`
  material.onBeforeCompile=shader=>{
    prior.call(material,shader)
    shader.uniforms.bedTide={value:shoreline};shader.uniforms.mudCells={value:clayCells}
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      attribute float lakeShore;
      varying float lakeBand;`).replace('#include <begin_vertex>',`#include <begin_vertex>
      lakeBand=lakeShore;`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying float lakeBand;
      uniform sampler2D mudCells;
      uniform float bedTide;`).replace('#include <map_fragment>',`#include <map_fragment>
      vec2 crustUv=groundPoint.xz/6.3;
      vec2 crustDx=dFdx(crustUv),crustDy=dFdy(crustUv);
      float clayDetail=lakeBand*(1.-smoothstep(85.,174.,length(vViewPosition)));
      if(clayDetail>.01){
        float heightAbove=groundPoint.y-bedTide;
        vec3 flake=textureGrad(mudCells,crustUv,crustDx,crustDy).rgb;
        float waterMark=heightAbove+.073*(flake.g-.47);
        float drySurface=smoothstep(.025,.25,waterMark);
        float oldShore=1.-smoothstep(.013,.085,abs(waterMark-.8));
        mat2 hairline=mat2(2.82,-1.69,1.69,2.82);
        vec3 split=textureGrad(mudCells,hairline*crustUv,hairline*crustDx,hairline*crustDy).rgb;
        float exposure=smoothstep(.35,.61,flake.g)*drySurface;
        float shade=mix(.58,.48+.93*flake.g,drySurface)+.41*(split.g-.43)*exposure;
        vec3 salt=vec3(1.)+vec3(.21,.23,.25)*oldShore*(.47+split.g);
        diffuseColor.rgb*=mix(vec3(1.),shade*salt,clayDetail);
        vec2 capillary=(split.rb-128./255.)*hairline*.15*exposure;
        soilSlope.xz+=((flake.rb-128./255.)*.86+capillary)*clayDetail*drySurface;
      }`)
  }
}

function packGround(tiles){
  if(!tiles.length)return
  const {attributes}=tiles[0],remap=new Uint32Array(attributes.position.count)
  for(const tile of tiles){
    const indices=tile.index.array
    for(let index=0;index<indices.length;index++)remap[indices[index]]=1
  }
  // A long circuit can leave large unreferenced patches inside its bounds.
  // Copy contiguous rows of referenced vertices once for each attribute.
  const runs=[]
  let vertices=0
  for(let site=0;site<remap.length;){
    if(!remap[site]){site++;continue}
    const first=site
    while(site<remap.length&&remap[site])remap[site++]=++vertices
    runs.push(first,site)
  }
  if(vertices===remap.length)return
  for(const [name,attribute] of Object.entries(attributes)){
    const {array,itemSize}=attribute,packed=new array.constructor(vertices*itemSize)
    let cursor=0
    for(let i=0;i<runs.length;i+=2){
      const start=runs[i]*itemSize,end=runs[i+1]*itemSize
      packed.set(array.subarray(start,end),cursor)
      cursor+=end-start
    }
    const shared=new T.BufferAttribute(packed,itemSize,attribute.normalized)
    for(const tile of tiles)tile.setAttribute(name,shared)
  }
  for(const tile of tiles){
    const indices=tile.index.array
    const target=vertices<=65535&&indices instanceof Uint32Array?new Uint16Array(indices.length):indices
    let high=0
    for(let i=0;i<indices.length;i++){
      const index=remap[indices[i]]-1
      target[i]=index
      high=Math.max(high,index)
    }
    if(target!==indices)tile.setIndex(new T.BufferAttribute(target,1))
    else if(high<65535&&indices instanceof Uint32Array)tile.setIndex(new T.Uint16BufferAttribute(indices,1))
  }
}

// Roots and canopy shadows still address the original grid. Compact only
// after painting, then expose the final shared XYZ stream to WebGPU Hi-Z.
function finishGround(tiles,track){
  if(!tiles.length)return
  const localize=!!speedwaySites[track.id]
  if(localize||track.length>10000)packGround(tiles)
  if(localize)localizeGround(tiles)
  else tiles[0].attributes.position.trackGroundPositions=true
}

const toeCenter={east:230,south:1296}

export function toeMeadow(east,south){
  const across=east-toeCenter.east
  const depth=south-T.MathUtils.clamp(south,toeCenter.south-74,toeCenter.south)
  if(Math.abs(across)>115||Math.abs(depth)>150)return Infinity
  const inside=Math.hypot(across,depth)-65
  if(south<1290||east<194)return inside
  const approach=Math.hypot(east-286,south-T.MathUtils.clamp(south,1311,1362))-24
  const bend=Math.hypot(east-269,south-1379)-38
  return Math.min(inside,approach,bend)
}

export function toeMowing(material){
  const previous=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>`${key}-toe-mowing`
  material.onBeforeCompile=shader=>{
    previous.call(material,shader)
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      varying vec2 toeOffset;`).replace('#include <begin_vertex>',`#include <begin_vertex>
      toeOffset=position.xz-vec2(${toeCenter.east.toFixed(1)},${toeCenter.south.toFixed(1)});`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec2 toeOffset;`).replace('#include <color_fragment>',`#include <color_fragment>
      float toeFootprint=max(fwidth(toeOffset.x),fwidth(toeOffset.y));
      if(abs(toeOffset.x)<72.&&toeOffset.y> -121.&&toeOffset.y<63.){
        float sweep=min(0.,toeOffset.y);
        vec2 radial=vec2(toeOffset.x-.14*sweep,max(0.,toeOffset.y)*.92);
        float arc=length(radial);
        float cut=smoothstep(12.,21.,arc)*(1.-smoothstep(43.,53.,arc))*smoothstep(-121.,-76.,toeOffset.y);
        float phase=arc*1.31+.18*sin(.12*toeOffset.y+.067*toeOffset.x);
        float blade=sin(phase);
        float contrast=(1.-smoothstep(.34,2.1,toeFootprint))*cut;
        diffuseColor.rgb*=1.+contrast*(.087*blade-.031*pow(abs(cos(phase)),12.));
      }`)
  }
}

function tiledGround(land,group,track,shoreline,site,settings,castle,scene){
  const byRegion=new Map(),positions=land.attributes.position.array,triangles=land.index.array
  const stride=track.id==='US5'||track.id==='US9'?3:6
  // Grid order visits long runs in the same tile. Remember run endpoints so
  // filling the index buffers needs no second lookup per triangle.
  const runs=[]
  let previous,section
  for(let start=0;start<triangles.length;start+=stride){
    const corner=triangles[start]*3,east=positions[corner],south=positions[corner+2]
    const key=group.key(east,south)
    if(key!==previous){
      previous=key
      const region=group(east,south)
      section=byRegion.get(region)
      if(!section)byRegion.set(region,section={count:0,high:0,cursor:0,box:new T.Box3()})
      runs.push({start,section})
    }
    section.count+=stride
    const {min,max}=section.box
    if(stride===6){
      // Only the stitched lake boundary uses individual triangles. In a
      // regular cell NW and SE bound both horizontal axes and the index.
      const last=triangles[start+5],end=3*last
      section.high=Math.max(section.high,last)
      min.x=Math.min(min.x,east);min.z=Math.min(min.z,south)
      max.x=Math.max(max.x,positions[end]);max.z=Math.max(max.z,positions[end+2])
      const a=positions[corner+1],b=positions[triangles[start+1]*3+1]
      const c=positions[triangles[start+2]*3+1],d=positions[end+1]
      min.y=Math.min(min.y,a,b,c,d);max.y=Math.max(max.y,a,b,c,d)
      continue
    }
    for(let offset=0;offset<stride;offset++){
      const vertex=triangles[start+offset],i=vertex*3
      const x=positions[i],y=positions[i+1],z=positions[i+2]
      section.high=Math.max(section.high,vertex)
      min.x=Math.min(min.x,x);min.y=Math.min(min.y,y);min.z=Math.min(min.z,z)
      max.x=Math.max(max.x,x);max.y=Math.max(max.y,y);max.z=Math.max(max.z,z)
    }
  }
  for(const section of byRegion.values()){
    const Index=section.high<65535?Uint16Array:Uint32Array
    section.indices=new Index(section.count)
  }
  for(let i=0;i<runs.length;i++){
    const {section,start}=runs[i],end=runs[i+1]?.start??triangles.length
    section.indices.set(triangles.subarray(start,end),section.cursor)
    section.cursor+=end-start
  }
  const material=new T.MeshLambertMaterial({vertexColors:true,map:soilMap(track.desert)})
  if(site?.greens)fairways(material,site)
  const cliffs=track.id==='MC'||track.region==='hill',grass=!track.desert&&!track.city
  if(cliffs)escarpment(material,track.id==='MC'?shoreline:-10000,settings)
  if(land.attributes.crop)cropRows(material)
  if(grass&&settings.quality>.8)roughGrass(material,settings.wet,track.id==='US9',!!land.attributes.lakeShore)
  if(land.attributes.shoreWet)shorelineSediment(material,settings.wet,settings.reflections!==false)
  if(land.attributes.lakeShore)driedMud(material,shoreline)
  if((cliffs||!track.city)&&settings.quality>.8)terrainRelief(material)
  const cover=dressGround(material,track,settings,false,land.attributes.landLight?scene:null)
  if(castle)villageLane(material,castle.point)
  if(speedwaySites[track.id])speedwayGround(material,track.id,settings.wet)
  const foothills=!!foothillSurveys[track.id]&&!settings.wet
  if(foothills)foothillHaze(material)
  if(track.id==='FR2')castelletGround(material)
  if(track.id==='GB')silverstoneGround(material)
  if(track.id==='CN')jiadingGround(material)
  if(land.attributes.valleyHaze)rainHaze(material)
  if(track.id==='US5'&&settings.quality>.8)toeMowing(material)
  if((grass||cliffs||cover)&&settings.quality>.8){
    const layers={cover,wet:settings.wet,foothills,mist:land.attributes.valleyHaze&&scene.fog?.color,grass:grass&&fieldGrass,rocks:cliffs&&crags,coastal:track.id==='MC',
      mud:land.attributes.lakeShore&&clayCells,shoreline,hay:track.id==='US9',bank:!!land.attributes.shoreWet,
      rows:!!land.attributes.crop,mowing:track.id==='US5'&&toeCenter,reflect:settings.reflections!==false}
    material.createNativeMaterial=params=>nativeGround(params,layers)
  }
  const tiles=[]
  for(const [region,{indices,box}] of byRegion){
    const surface=new T.BufferGeometry()
    for(const [name,attribute] of Object.entries(land.attributes))surface.setAttribute(name,attribute)
    group.include(positions[indices[0]*3],positions[indices[0]*3+2],box)
    surface.setIndex(new T.BufferAttribute(indices,1));surface.boundingBox=box;surface.boundingSphere=box.getBoundingSphere(new T.Sphere())
    const mesh=new T.Mesh(surface,material)
    mesh.name='terrain-tile';mesh.renderOrder=1;region.add(mesh)
    tiles.push(surface)
  }
  return tiles
}

function rainHaze(material){
  const prior=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>`${key}-low-rain-mist`
  material.onBeforeCompile=shader=>{
    prior.call(material,shader)
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      attribute float valleyHaze;
      varying float mistFade;`).replace('#include <fog_vertex>',`#include <fog_vertex>
      mistFade=valleyHaze*smoothstep(54.,234.,length(mvPosition.xyz));`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying float mistFade;`).replace('#include <fog_fragment>',`#include <fog_fragment>
      #ifdef USE_FOG
        gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,mistFade);
      #endif`)
  }
}

function cropland(track,noise,borders){
  const region={
    US5:[-.064,108,156,.56,0x84984b,0xb3af67],
    GB:[.41,171,234,.31,0x879452,0xc1af67],
    AT:[-.26,102,163,.56,0x839f4a,0xb3bc68],
    JP:[.67,68,95,.56,0x7e994e,0xb5ac59],
    IT3:[.54,95,139,.51,0x909d5c,0xc5aa68],
    FR3:[-.59,214,312,.25,0x90a15a,0xcbad64]
  }[track.id]
  if(!region)return
  const mappedCrops=landUse(track,'crops')
  const [angle,width,depth,edge,meadow,wheat]=region
  const cosine=Math.cos(angle),sine=Math.sin(angle),hedge=new T.Color(0x4d6438)
  const green=new T.Color(meadow),gold=new T.Color(wheat),fieldColor=new T.Color()
  return (east,south,distance,slope,color,coords,site,clearing)=>{
    const across=east*cosine+south*sine+noise(east,south,244)*24
    const along=south*cosine-east*sine+noise(south,east,197)*19
    coords[site*3]=across
    coords[site*3+1]=along
    if(!clearing||distance<107||distance>640||slope>.25)return false
    const row=Math.floor(along/depth),offset=across+row*width*.367
    const column=Math.floor(offset/width),seed=noise(column,row,1)
    const fraction=mappedCrops?.(east,south,track.id==='US5'||track.id==='JP'?0:.5)
    if(track.id==='JP'&&fraction<.32)return false
    if((track.id==='US5'||track.id==='AT')&&fraction<.14)return false
    const fieldEdge=mappedCrops?T.MathUtils.lerp(.95,.15,fraction):edge
    if(seed<fieldEdge)return false
    const roadside=track.id==='US5'?smooth(6,18,laneDistance(east,south,watkinsSegments,18)):1
    const cover=smooth(107,192,distance)*(1-smooth(.073,.25,slope))*(1-smooth(538,640,distance))*roadside
    const side=offset-column*width,end=along-row*depth
    const margin=Math.min(side,width-side,end,depth-end)
    const blend=smooth(1.2,13,margin),golden=smooth(.52,.84,noise(row+73,column-25,1))
    fieldColor.copy(hedge).lerp(green,blend).lerp(gold,blend*golden)
    fieldColor.multiplyScalar(.77+noise(east,south,46)*.26)
    color.lerp(fieldColor,cover*.92)
    coords[site*3+2]=cover*blend*(seed<.75?1:-1)
    if(borders&&fraction>.31&&cover>.55&&margin<7.5&&distance<440){
      const sideways=Math.min(side,width-side)===margin
      const lateral=sideways?(side<width*.5?-side:width-side):0
      const forward=sideways?0:(end<depth*.5?-end:depth-end)
      const center=east+cosine*lateral-sine*forward,station=south+sine*lateral+cosine*forward
      if(noise(center,station,65)>.35&&(track.id!=='US5'||laneDistance(center,station,watkinsSegments,15)>14))borders.push([center,station,sideways?-angle:Math.PI*.5-angle])
    }
    return cover>.45&&margin>13
  }
}

function fieldHedges(borders,groundAt,group,noise,resources,track){
  const occupied=new Set(),zones=new Map(),shrub=new T.Object3D()
  const profile={GB:[0x364c29,0x77994d,1.08],FR3:[0x475829,0x8b9842,.91],IT3:[0x525623,0x98974e,.84]}[track.id]
  const canopy=profile&&landUse(track,'rows'),crop=profile&&landUse(track,'crops')
  for(const [east,south,heading] of borders){
    const sine=Math.sin(heading),cosine=Math.cos(heading)
    for(const offset of [-5.4,-1.8,1.8,5.4]){
      const center=east+offset*sine,station=south+offset*cosine
      if(profile&&crop(center,station,0)<.21)continue
      if(track.id==='GB'&&silverstoneDistance(center,station)<20)continue
      const parcel=Math.floor(center/3.2)*65536+Math.floor(station/3.2)
      if(occupied.has(parcel))continue
      occupied.add(parcel)
      const random=generator(1+siteSeed(center,station,68414)%2147483646)
      if(random()<.063)continue
      const growth=noise(center,station,18),cover=canopy?.(center,station,0)??0
      const height=(1.35+growth*1.36+random()*.66)*(profile?profile[2]*(.84+.42*cover):1)
      const tone=tint(profile?.[0]??0x3a502b,profile?.[1]??0x73834a,growth*.64+random()*.31)
      const angle=heading+random()*.25-.125
      const across=profile?Math.sin(angle):sine,along=profile?Math.cos(angle):cosine
      const left=groundAt(center-2*across,station-2*along),right=groundAt(center+2*across,station+2*along)
      const middle=(left+right)*.5
      const base=profile?Math.min(groundAt(center,station),middle):middle
      shrub.position.set(center,base+.31*height,station)
      shrub.rotation.set(-Math.atan2(right-left,4),angle,0,'YXZ')
      shrub.scale.set(1.1+random()*.47,.75*height,2.35+random()*.7);shrub.updateMatrix()
      const region=group(center,station)
      if(!zones.has(region))zones.set(region,[])
      zones.get(region).push([shrub.matrix.clone(),tone])
      if(profile&&cover>.17&&random()<.29+.43*cover){
        const shift=(random()<.5?-1:1)*(1.17+random()*.43)
        const edge=center+along*shift,depth=station-across*shift
        const low=groundAt(edge,depth),size=height*(.37+random()*.21)
        shrub.position.set(edge,low+size*.27,depth)
        shrub.scale.set(.77+random()*.33,size*.74,1.08+random()*.83);shrub.updateMatrix()
        zones.get(region).push([shrub.matrix.clone(),tone.clone().multiplyScalar(.69+random()*.23)])
      }
    }
  }
  if(!zones.size)return
  const geometry=resources.stoneShape??=new T.DodecahedronGeometry(1),material=resources.solidPaint??=new T.MeshLambertMaterial()
  for(const [region,patches] of zones){
    const cluster=new T.InstancedMesh(geometry,material,patches.length)
    patches.forEach(([matrix,tone],index)=>{cluster.setMatrixAt(index,matrix);cluster.setColorAt(index,tone)})
    region.add(cluster)
  }
}

function cropRows(material){
  const prior=material.onBeforeCompile
  const key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>`${key}-crop-rows`
  material.onBeforeCompile=shader=>{
    prior.call(material,shader)
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      attribute vec3 crop;
      varying vec3 cropPosition;`).replace('#include <begin_vertex>',`#include <begin_vertex>
      cropPosition=crop;`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 cropPosition;`).replace('#include <map_fragment>',`#include <map_fragment>
      float fieldPosition=cropPosition.z<0.?cropPosition.x:cropPosition.y;
      float rowScale=fwidth(fieldPosition);
      float furrow=sin(fieldPosition*1.94)*.042*(1.-smoothstep(.34,1.55,rowScale));
      float cut=abs(abs(mod(fieldPosition,24.)-12.)-.86);
      float wheels=1.-smoothstep(.17,.35+rowScale,cut);
      float crops=abs(cropPosition.z)*(1.-smoothstep(1.6,4.6,rowScale));
      diffuseColor.rgb*=1.+crops*(furrow-.19*wheels);`)
  }
}

function gridSample(samples,across,down,width,height,stride=1,channel=0){
  const col=Math.min(width-2,Math.floor(across)),row=Math.min(height-2,Math.floor(down))
  const site=(row*width+col)*stride+channel,horizontal=across-col,vertical=down-row
  const northEast=samples[site+stride],southWest=samples[site+width*stride]
  if(horizontal+vertical<=1)return samples[site]*(1-horizontal-vertical)+northEast*horizontal+southWest*vertical
  return samples[site+(width+1)*stride]*(horizontal+vertical-1)+northEast*(1-vertical)+southWest*(1-horizontal)
}

// Reuse the three barycentric weights when several attributes are sampled
// at one coordinate. Local to one pass, never shared with another reader.
function gridCursor(width,height){
  let a=0,b=0,c=0,u=0,v=0,w=0
  function locate(across,down){
    const col=Math.min(width-2,Math.floor(across)),row=Math.min(height-2,Math.floor(down))
    const x=across-col,z=down-row,site=row*width+col
    b=site+1;c=site+width
    if(x+z<=1){a=site;u=1-x-z;v=x;w=z}
    else{a=site+width+1;u=x+z-1;v=1-z;w=1-x}
  }
  function sample(data,stride=1,offset=0){
    return data[a*stride+offset]*u+data[b*stride+offset]*v+data[c*stride+offset]*w
  }
  return {locate,sample}
}

function wetlandGrid({width,height,left,top,total},spacing,[west,north,east,south]){
  const first=Math.floor((west-left)/spacing),last=Math.ceil((east-left)/spacing)
  const start=Math.floor((north-top)/spacing),end=Math.ceil((south-top)/spacing)
  const split=4,columns=(last-first)*split+1,rows=(end-start)*split+1
  return {columns,rows,total:total+columns*rows,pitch:spacing/split,split,first,last,start,end,
    west:left+first*spacing,north:top+start*spacing,east:left+last*spacing,south:top+end*spacing,
    includes:(col,row)=>col>first&&col<=last&&row>start&&row<=end,
    cursor:gridCursor(width,height)}
}

function* groundIndices({width,height,total,distances},reach,ponds,p,n){
  const limit=reach*reach
  const border=new Map()
  if(ponds){
    const {first,last,start,end,columns,split}=ponds
    const bind=(col,row)=>border.set(row*width+col,total+((row-start)*columns+col-first)*split)
    for(let col=first;col<=last;col++){bind(col,start);bind(col,end)}
    for(let row=start+1;row<end;row++){bind(first,row);bind(last,row)}
  }
  let count=ponds?(ponds.rows-1)*(ponds.columns-1):0
  for(let row=1;row<height;row++){
    if((row&63)===0)yield
    for(let col=1;col<width;col++)if(distances[row*width+col]<limit&&!ponds?.includes(col,row))count++
  }
  const Index=(ponds?.total??total)<65536?Uint16Array:Uint32Array
  const indices=new Index(count*6+(ponds?border.size*(ponds.split-1)*3:0))
  let cursor=0
  function quad(site,stride){
    const prior=site-stride
    indices[cursor++]=prior-1;indices[cursor++]=site-1;indices[cursor++]=prior
    indices[cursor++]=prior;indices[cursor++]=site-1;indices[cursor++]=site
    // The two axis-aligned triangles share their diagonal. Combine those
    // two contributions before writing to the normal buffer.
    const a=(prior-1)*3,b=(site-1)*3,c=prior*3,d=site*3
    const dx=p[c]-p[a],dz=p[b+2]-p[a+2],area=dx*dz
    const x0=(p[a+1]-p[c+1])*dz,z0=(p[a+1]-p[b+1])*dx
    const x1=(p[b+1]-p[d+1])*dz,z1=(p[c+1]-p[d+1])*dx
    n[a]+=x0;n[a+1]+=area;n[a+2]+=z0
    n[d]+=x1;n[d+1]+=area;n[d+2]+=z1
    n[b]+=x0+x1;n[b+1]+=2*area;n[b+2]+=z0+z1
    n[c]+=x0+x1;n[c+1]+=2*area;n[c+2]+=z0+z1
  }
  function face(first,second,third){
    indices[cursor++]=first;indices[cursor++]=second;indices[cursor++]=third
    const a=first*3,b=second*3,c=third*3
    const cx=p[c]-p[b],cy=p[c+1]-p[b+1],cz=p[c+2]-p[b+2]
    const ax=p[a]-p[b],ay=p[a+1]-p[b+1],az=p[a+2]-p[b+2]
    const x=cy*az-cz*ay,y=cz*ax-cx*az,z=cx*ay-cy*ax
    n[a]+=x;n[a+1]+=y;n[a+2]+=z
    n[b]+=x;n[b+1]+=y;n[b+2]+=z
    n[c]+=x;n[c+1]+=y;n[c+2]+=z
  }
  function fan(first,last,corner){
    const step=(last-first)/ponds.split
    for(let vertex=first;vertex!==last;vertex+=step){
      face(vertex,vertex+step,corner)
    }
  }
  function joint(first,second,third){
    if(first>=total&&second>=total)fan(first,second,third)
    else if(second>=total&&third>=total)fan(second,third,first)
    else if(third>=total&&first>=total)fan(third,first,second)
    else face(first,second,third)
  }
  for(let row=1;row<height;row++){
    if((row&15)===0)yield
    for(let col=1;col<width;col++){
      const site=row*width+col
      if(distances[site]>=limit||ponds?.includes(col,row))continue
      if(!ponds||col<ponds.first||col>ponds.last+1||row<ponds.start||row>ponds.end+1){quad(site,width);continue}
      const northWest=border.get(site-width-1)??site-width-1,northEast=border.get(site-width)??site-width
      const southWest=border.get(site-1)??site-1,southEast=border.get(site)??site
      joint(northWest,southWest,northEast)
      joint(northEast,southWest,southEast)
    }
  }
  if(ponds)for(let row=1;row<ponds.rows;row++){
    if((row&15)===0)yield
    for(let col=1;col<ponds.columns;col++)quad(total+row*ponds.columns+col,ponds.columns)
  }
  return indices.subarray(0,cursor)
}

function fillWetland(grid,harbor,noise,{positions,colors,uv,mist,waterline,distances,altitude,lakeShore,crop,landLight},first=0,end=grid.rows){
  const {columns,rows,west,north,pitch,cursor:{locate,sample}}=grid
  const dryLake=harbor.site.summerMargin>0
  const mud=new T.Color(dryLake?0x6c553d:0x635542),grass=new T.Color(dryLake?0xb69356:0x797e49),tone=new T.Color()
  const clay=new T.Color(0x998360),strand=new T.Color(0x80623e)
  for(let row=first;row<end;row++)for(let col=0;col<columns;col++){
    const site=altitude.length+row*columns+col,east=west+col*pitch,south=north+row*pitch
    const margin=harbor.bank(east,south)+1.45*(noise(east,south,5)-.5)
    locate(grid.first+col/grid.split,grid.start+row/grid.split)
    const distance=Math.sqrt(sample(distances))
    const blend=smooth(0,grid.split,Math.min(col,row,columns-1-col,rows-1-row))
    const shoreWeight=(1-smooth(dryLake?12:5,dryLake?24:17,margin))*smooth(48,56,distance)
    const weight=shoreWeight*blend
    const shore=harbor.site.levelAt?.(east,south)??harbor.waterHeight
    const level=shore+Math.max(-3.85,margin*(dryLake?.8/harbor.site.summerMargin:.17))
    const base=sample(altitude)
    positions[site*3]=east;positions[site*3+1]=T.MathUtils.lerp(base,level,weight);positions[site*3+2]=south
    waterline[site]=T.MathUtils.lerp(sample(waterline),shoreWeight*T.MathUtils.clamp(.58-margin*.09,0,1),blend)
    if(crop){
      for(let channel=0;channel<3;channel++)crop[site*3+channel]=sample(crop,3,channel)
      crop[site*3+2]*=1-weight
    }
    if(dryLake){
      const previous=margin-harbor.site.summerMargin
      if(lakeShore)lakeShore[site]=weight*(1-smooth(.5,3,previous))
      tone.copy(mud).lerp(clay,smooth(.2,4,margin)).lerp(grass,smooth(0,6,previous))
      tone.lerp(strand,(1-smooth(.2,1.9,Math.abs(previous)))*.81)
    }else tone.copy(mud).lerp(grass,smooth(.2,5,margin))
    tone.multiplyScalar(.78+.43*noise(east,south,3))
    tone.toArray(colors,site*3)
    for(let channel=0;channel<3;channel++)colors[site*3+channel]=T.MathUtils.lerp(sample(colors,3,channel),colors[site*3+channel],weight)
    for(let channel=0;channel<2;channel++)uv[site*2+channel]=sample(uv,2,channel)
    if(landLight)for(let channel=0;channel<4;channel++){
      landLight[site*4+channel]=Math.round(sample(landLight,4,channel)*(1-weight))
    }
    if(mist)mist[site]=sample(mist)
  }
}

function basinSurface(positions,indices,waterline,level,{shoals,river,site},group,detailed){
  const cut=.58,shared=new Int32Array(waterline.length),crossings=new Map()
  const edgeKey=(start,end)=>Math.min(start,end)*waterline.length+Math.max(start,end)
  let vertexCount=0,indexCount=0
  for(let index=0;index<indices.length;index+=3){
    let covered=0
    for(let offset=0;offset<3;offset++){
      const corner=indices[index+offset]
      if(waterline[corner]<cut)continue
      covered++
      if(!shared[corner]){shared[corner]=1;vertexCount++}
    }
    if(!covered)continue
    if(covered<3)for(let offset=0;offset<3;offset++){
      const start=indices[index+offset],end=indices[index+(offset+1)%3]
      if((waterline[start]>=cut)!==(waterline[end]>=cut))crossings.set(edgeKey(start,end),-1)
    }
    indexCount+=covered===2?6:3
  }
  if(!indexCount)return
  vertexCount+=crossings.size
  shared.fill(-1)
  const vertices=new Float32Array(vertexCount*3),uv=new Float32Array(vertexCount*2),colors=new Float32Array(vertexCount*3)
  const surf=shoals?new Float32Array(vertexCount):null
  const triangles=vertexCount<65536?new Uint16Array(indexCount):new Uint32Array(indexCount)
  const polygon=[],banks=new Map(),rim=new Uint32Array(2),shore=new Map()
  let nextVertex=0,nextIndex=0
  function vertex(east,south,weight=cut){
    const index=nextVertex++
    const margin=1-smooth(cut,1,weight)
    const current=0.99+0.046*Math.sin(east*0.061+south*0.031)*Math.cos(south*0.047-east*0.018)
    vertices[index*3]=east;vertices[index*3+1]=site?.levelAt?.(east,south)??level;vertices[index*3+2]=south
    uv[index*2]=(east-(river?.(south)??0))/89;uv[index*2+1]=south/89
    const reef=shoals?.(east,south)??0
    if(surf)surf[index]=margin*margin
    colors[index*3]=current+margin*.18+reef*.54
    colors[index*3+1]=current+margin*.36+reef*.52
    colors[index*3+2]=current-margin*.09+reef*.17
    return index
  }
  function triangle(first,second,third){
    triangles[nextIndex++]=first;triangles[nextIndex++]=second;triangles[nextIndex++]=third
  }
  function corner(site){
    if(shared[site]<0)shared[site]=vertex(positions[site*3],positions[site*3+2],waterline[site])
    return shared[site]
  }
  function edge(start,end){
    const inside=waterline[start]>=cut
    if(inside)polygon.push(corner(start))
    if(inside===(waterline[end]>=cut))return
    const key=edgeKey(start,end)
    let crossing=crossings.get(key)
    if(crossing<0){
      const ratio=(cut-waterline[start])/(waterline[end]-waterline[start])
      const east=T.MathUtils.lerp(positions[start*3],positions[end*3],ratio)
      const south=T.MathUtils.lerp(positions[start*3+2],positions[end*3+2],ratio)
      crossing=vertex(east,south)
      crossings.set(key,crossing)
      shore.set(crossing,{ground:T.MathUtils.lerp(positions[start*3+1],positions[end*3+1],ratio),normal:new T.Vector3()})
    }
    polygon.push(crossing)
    rim[inside?1:0]=crossing
  }
  function embankment(start,end){
    const from=shore.get(start),to=shore.get(end)
    if(from.ground>vertices[start*3+1]-.016&&to.ground>vertices[end*3+1]-.016)return
    const eastward=vertices[end*3]-vertices[start*3],southward=vertices[end*3+2]-vertices[start*3+2]
    const length=Math.hypot(eastward,southward)
    if(!length)return
    const section=group(vertices[start*3]+eastward*.5,vertices[start*3+2]+southward*.5)
    if(!banks.has(section))banks.set(section,{points:[],shades:[],faces:[],coords:[],pairs:new Map()})
    const {points,shades,faces,coords,pairs}=banks.get(section)
    for(const index of [start,end]){
      const {normal,ground}=shore.get(index)
      normal.x-=southward/length;normal.z+=eastward/length
      if(pairs.has(index))continue
      pairs.set(index,points.length/3)
      const east=vertices[index*3],top=vertices[index*3+1],south=vertices[index*3+2]
      const bottom=Math.min(top-.033,ground-.09),shade=.89+.11*Math.sin(east*.38+south*.17)
      points.push(east,top+.014,south,east,bottom,south)
      const across=(east*.68+south*.73)/11
      coords.push(across,.014/11,across,(bottom-top)/11)
      shades.push(.17*shade,.16*shade,.106*shade,.067*shade,.066*shade,.053*shade)
    }
    const first=pairs.get(start),last=pairs.get(end)
    faces.push(first,first+1,last,last,first+1,last+1)
  }
  for(let index=0;index<indices.length;index+=3){
    const first=indices[index],second=indices[index+1],third=indices[index+2]
    if(Math.max(waterline[first],waterline[second],waterline[third])<cut)continue
    if(Math.min(waterline[first],waterline[second],waterline[third])>=cut){
      triangle(corner(first),corner(second),corner(third));continue
    }
    polygon.length=0
    edge(first,second);edge(second,third);edge(third,first)
    embankment(rim[0],rim[1])
    triangle(polygon[0],polygon[1],polygon[2])
    if(polygon.length===4)triangle(polygon[0],polygon[2],polygon[3])
  }
  if(banks.size){
    const stone=new T.MeshLambertMaterial({map:soilMap(false),vertexColors:true,side:T.DoubleSide})
    if(detailed)stone.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        float waterDepth=-11.*vMapUv.y;
        float edgeWidth=min(.14,fwidth(waterDepth));
        float tideBand=1.-smoothstep(.012,.048+edgeWidth,abs(waterDepth-.034+.016*sin(vMapUv.x*17.)));
        float submerged=smoothstep(-.015,.21,waterDepth);
        diffuseColor.rgb*=mix(vec3(1.),vec3(.51,.64,.57),submerged);
        diffuseColor.rgb+=vec3(.035,.048,.041)*tideBand;`)
    }
    for(const {normal} of shore.values())normal.normalize()
    for(const [section,{points,shades,faces,coords,pairs}] of banks){
      const wall=geometry(points,shades,faces,coords),normals=new Float32Array(points.length)
      for(const [index,offset] of pairs){
        const {normal}=shore.get(index)
        normal.toArray(normals,offset*3);normal.toArray(normals,offset*3+3)
      }
      wall.setAttribute('normal',new T.BufferAttribute(normals,3))
      const mesh=new T.Mesh(wall,stone)
      mesh.name='terrain-embankment'
      section.add(mesh)
    }
  }
  const surface=new T.BufferGeometry()
  surface.setAttribute('position',new T.BufferAttribute(vertices,3));surface.setIndex(new T.BufferAttribute(triangles,1))
  surface.setAttribute('color',new T.BufferAttribute(colors,3))
  if(surf)surface.setAttribute('surf',new T.BufferAttribute(surf,1))
  surface.setAttribute('uv',new T.BufferAttribute(uv,2));surface.computeVertexNormals()
  return surface
}

function sepangEstate(path){
  const anchor=path.get(Math.round(path.track.landmarks[5].exit/path.step))
  const blocks=[[-76,258,117,64],[112,294,47,89],[266,344,75,49]]
  const inside=(east,south)=>{
    const deltaEast=east-anchor.x,deltaSouth=south-anchor.z
    const along=deltaEast*anchor.rz-deltaSouth*anchor.rx
    const across=-deltaEast*anchor.rx-deltaSouth*anchor.rz
    return blocks.some(([center,depth,halfWidth,halfDepth])=>Math.abs(along-center)<halfWidth+8&&Math.abs(across-depth)<halfDepth+8)
  }
  return {anchor,blocks,inside}
}

let palmLeaf
function palmBreeze(scene,material,settings){
  palmLeaf??=texture(256,512,context=>{
    const random=generator(8836)
    context.fillStyle='#f9f9f9';context.fillRect(0,0,256,8);context.fillRect(123,0,10,512)
    for(const side of [-1,1])for(let index=0;index<53;index++){
      const depth=510-index*9.54,tip=depth-17-random()*16
      const span=100+random()*27
      context.fillStyle=`hsl(70,8%,${76+random()*23}%)`
      context.beginPath();context.moveTo(128,depth-11)
      context.quadraticCurveTo(128+side*span*.54,depth-18,128+side*span,tip)
      context.quadraticCurveTo(128+side*span*.7,depth-6,128,depth+2)
      context.fill()
    }
  })
  material.map=palmLeaf;material.alphaTest=.32
  const clock={value:0},update=scene.userData.update
  const palmStrength=settings.wet?.43:.22,wind=vegetationWind(new T.Vector2(),palmStrength),palmWindSample={}
  const palmLift={value:1}
  scene.userData.update=sim=>{
    update?.(sim);clock.value=sim.clock??0
    vegetationWind(wind,palmStrength,sim,palmWindSample)
    palmLift.value=sim.settings?.race?wind.length()/palmStrength:1
  }
  material.customProgramCacheKey=()=>`oil-palm-fronds`
  material.onBeforeCompile=shader=>{
    shader.uniforms.palmClock=clock;shader.uniforms.palmWind={value:wind}
    shader.uniforms.palmLift=palmLift
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      uniform float palmClock;
      uniform float palmLift;
      uniform vec2 palmWind;`).replace('#include <begin_vertex>',`#include <begin_vertex>
      float reach=smoothstep(.65,4.4,length(position.xz));
      float gust=1.15*palmClock-dot(instanceMatrix[3].xz,vec2(.064,.031));
      float flex=reach*(.66+.29*sin(gust)+.23*sin(gust*2.4+position.z*1.5));
      vec3 local=vec3(palmWind.x*flex,0.,palmWind.y*flex)*mat3(instanceMatrix);
      transformed+=local;
      transformed.y+=.19*palmLift*reach*cos(gust*2.41+position.x);`)
  }
  return {clock,wind}
}

function palmModel(scene,settings,random,specimen=false){
  const detailed=settings.quality>.8,close=detailed&&specimen
  const positions=[],colors=[],indices=[],uv=[],hue=new T.Color()
  function vertex(east,up,south,shade,across=.5,depth=.996){
    if(detailed)uv.push(across,depth)
    positions.push(east,up,south);colors.push(shade.r,shade.g,shade.b)
  }
  const facets=close?14:detailed?7:5
  const trunk=[[-.7,.44,0x4c4336]]
  if(close){
    const bark=generator(4358)
    for(let ring=0;ring<23;ring++){
      const ratio=ring/23,height=.265*ring
      const radius=.309+.105*(1-ratio)**4+.015*Math.cos(ring*.44)
      trunk.push([height,radius,0x544732],[height+.034,radius+.031,0xb09874],
        [height+.13+.077*bark(),radius+.017,ring%3?0x88755b:0x746249])
    }
    trunk.push([6.17,.36,0x745830],[6.64,.52,0x79633f],[7.09,.61,0x584125])
  }else trunk.push([6.2,.32,0x887050])
  trunk.push([7.5,.62,0x735634])
  for(const [height,radius,shade] of trunk){
    const root=positions.length/3
    for(let index=0;index<facets;index++){
      const angle=index*tau/facets,side=root+index,next=root+(index+1)%facets
      const relief=close?.021*Math.sin(3*angle+height*.48):0
      vertex(Math.cos(angle)*radius,height+relief,Math.sin(angle)*radius,hue.set(shade))
      if(root)indices.push(side,side-facets,next,next,side-facets,next-facets)
    }
  }
  const count=close?23:detailed?17:12,segments=close?8:detailed?4:3
  for(let index=0;index<count;index++){
    const angle=index*2.39996,cosine=Math.cos(angle),sine=Math.sin(angle),age=index/(count-1)
    const span=1.8+3.3*Math.sin(age*2.14),rise=5.4-3.1*age+random()*.9
    const leaf=tint(0xa6b942,0x38532a,age**.67)
    for(let slice=0;slice<=segments;slice++){
      const ratio=slice/segments,reach=ratio*span
      const lift=7.3+ratio*(rise-ratio*(1.2+4.28*age))
      const width=.08+Math.sin(ratio*Math.PI)*(.43+age*.29)
      for(const side of detailed?[-1,0,1]:[-1,1]){
        const tip=positions.length/3,offset=side*width
        hue.copy(leaf).multiplyScalar((side===0?1.17:.89)*(.66+ratio*.44))
        vertex(reach*cosine-offset*sine,lift-Math.abs(offset)*.47,reach*sine+offset*cosine,hue,(side+1)*.5,ratio)
        if(slice&&side!==-1){
          const prior=tip-(detailed?3:2)
          indices.push(tip,prior,tip-1,prior,prior-1,tip-1)
        }
      }
    }
  }
  const trees=geometry(positions,colors,indices,detailed?uv:undefined);trees.computeVertexNormals()
  const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  const breeze=detailed?palmBreeze(scene,material,settings):null
  return {trees,material,breeze}
}

function oilPalms({anchor,blocks},groundAt,clearance,shadeGrove,group,settings,bank,scene){
  const detailed=settings.quality>.8,random=generator(57290),transform=new T.Object3D()
  const {trees,material}=palmModel(scene,settings,random)
  const rows=new Map(),step=detailed?9.3:12.7
  for(const [center,depth,halfWidth,halfDepth] of blocks){
    let row=0
    for(let across=depth-halfDepth;across<=depth+halfDepth;across+=step*.866,row++){
      for(let along=center-halfWidth+row%2*step*.5;along<=center+halfWidth;along+=step){
        const east=anchor.x+along*anchor.rz-across*anchor.rx+(random()-.5)*.94
        const south=anchor.z-along*anchor.rx-across*anchor.rz+(random()-.5)*.94
        if(clearance(east,south)<108**2||bank(east,south)<12||random()<.034)continue
        const region=group(east,south),size=.86+random()*.26
        if(!rows.has(region))rows.set(region,[])
        transform.position.set(east,groundAt(east,south),south)
        transform.rotation.set((random()-.5)*.12,random()*tau,(random()-.5)*.12)
        transform.scale.set(size,size*(.9+random()*.33),size)
        transform.updateMatrix()
        const shade=tint(0xbcdb9e,0xffedb1,random())
        rows.get(region).push([transform.matrix.clone(),shade])
        shadeGrove(east,south,9*size,11*size,shade)
      }
    }
  }
  for(const [region,batch] of rows){
    const palms=new T.InstancedMesh(trees,material,batch.length)
    batch.forEach(([matrix,tone],index)=>{palms.setMatrixAt(index,matrix);palms.setColorAt(index,tone)})
    region.add(palms)
  }
}

function flyerPalms(scene,land,settings){
  const random=generator(198752),transform=new T.Object3D()
  const {trees,material}=palmModel(scene,settings,generator(45187))
  const palms=new T.InstancedMesh(trees,material,44)
  palms.name='flyer-palms'
  let count=0
  for(let south=309;south<601;south+=10+random()*4){
    const east=71+Math.sin(south*.059)*4+random()*6
    if(land.clearance(east,south)<78**2||land.waterAt(east,south)>.21)continue
    const height=.84+random()*.49,span=.81+height*.22
    transform.position.set(east,land.groundAt(east,south),south)
    transform.rotation.set((random()-.5)*.16,random()*tau,(random()-.5)*.27)
    transform.scale.set(span,height,span);transform.updateMatrix()
    const color=tint(0xa9c5a5,0xe4d89c,random())
    palms.setMatrixAt(count,transform.matrix);palms.setColorAt(count++,color)
    land.shadeGrove(east,south,10*span,12*height,color)
  }
  palms.count=count
  scene.add(palms)
}

function hairpinGarden(scene,path,land,settings){
  const turn=path.track.landmarks[5],sample=distance=>path.get(Math.round(distance/path.step))
  const apex=sample(turn.distance),entry=sample(turn.entry),exit=sample(turn.exit)
  const east=apex.x-turn.radius*apex.rx,south=apex.z-turn.radius*apex.rz
  const edge=point=>roadHeight(point,-point.width-5.52,path.track.width+5.52)
  const level=edge(apex)+.64,slope=(edge(exit)-edge(entry))/Math.hypot(entry.x-exit.x,entry.z-exit.z)
  const radius=turn.radius-apex.width-6.46,detail=settings.quality>.8,steps=detail?96:48
  const random=generator(21371),hue=new T.Color()
  const border=[[0,null,0x635f52],[0,-.22,0xb7a386],[.056,-.18,0x847359],[-.04,-.14,0xd0be9e],
    [-.04,.028,0xe6d3ad],[.18,.028,0xfbe6c4],[.2,-.06,0x4a4127],[.43,.08,0x5a6d35],[1.85,.17,0x405424]]
  const profile=[[.006,-.22],[-.05,-.18],[.047,-.141],[.047,.035],[-.174,.035],[-.193,-.052]]
  const seams=detail?24:0,bushes=detail?320:136,leaves=detail?10:6,petals=detail?6:4
  const sites=1+steps*border.length+seams*profile.length*2+bushes*(3*leaves+(detail?5+4*petals:2+2*petals))
  const perBush=3*(2*leaves+(detail?2+4*petals:1+petals))
  const stoneCount=3*(steps*(border.length*2-1)+seams*(profile.length-1)*2)
  const positions=new Float32Array(sites*3),colors=new Uint8Array(sites*3)
  const flex=detail?new Uint8Array(sites):null
  const indices=new Uint16Array(stoneCount+perBush*bushes)
  let active=0,cursor=0
  function triangle(first,second,third){
    indices[cursor++]=first;indices[cursor++]=second;indices[cursor++]=third
  }
  function vertex(across,along,up,tone,brightness=1){
    const index=active++,offset=3*index
    hue.setHex(tone).multiplyScalar(brightness*204)
    positions[offset]=east+across;positions[offset+2]=south+along
    positions[offset+1]=level+up+slope*(across*apex.rz-along*apex.rx)
    colors[offset]=Math.round(hue.r);colors[offset+1]=Math.round(hue.g);colors[offset+2]=Math.round(hue.b)
    return index
  }
  const center=vertex(0,0,.17,0x3c3726)
  for(let section=0;section<steps;section++){
    const angle=tau*section/steps,cosine=Math.cos(angle),sine=Math.sin(angle)
    const grade=slope*radius*(cosine*apex.rz-sine*apex.rx)
    const base=land.groundAt(east+cosine*radius,south+sine*radius)-level-grade-.65
    const tone=detail?.97+.03*Math.cos(section*.54):section%2===0?.82:1
    for(const [row,[inset,rise,color]] of border.entries()){
      const reach=radius-inset
      const site=vertex(cosine*reach,sine*reach,rise??base,color,tone)
      const next=1+((section+1)%steps)*border.length+row
      if(row){triangle(site,next,site-1);triangle(next,next-1,site-1)}
      if(row===border.length-1)triangle(center,next,site)
    }
  }
  for(let seam=0;seam<seams;seam++){
    const angle=tau*seam/seams,cosine=Math.cos(angle),sine=Math.sin(angle)
    for(const [row,[offset,rise]] of profile.entries()){
      const reach=radius+offset
      for(const side of [-.009,.009]){
        const site=vertex(cosine*reach-sine*side,sine*reach+cosine*side,rise,0x796954)
        if(row&&side>0){triangle(site,site-1,site-2);triangle(site-2,site-1,site-3)}
      }
    }
  }
  const blooms=[0xb22335,0xcf2940,0xf8ede1,0xfdcabb]
  const disk=new Uint16Array(detail?petals:0)
  for(let index=0;index<bushes;index++){
    const angle=index*2.39996,reach=Math.sqrt(((index*73)%bushes+.5)/bushes)*(radius-.51)
    const across=reach*Math.cos(angle),along=reach*Math.sin(angle)
    const peak=.36+random()*.29+.12*Math.sin(3*angle+reach*.9)
    const root=vertex(across,along,-.04,0x33491b)
    for(let blade=0;blade<leaves;blade++){
      const yaw=angle+blade*tau/leaves,cosine=Math.cos(yaw),sine=Math.sin(yaw)
      const span=.16+.21*random(),height=peak*(.52+.48*random())
      const tip=vertex(across+span*cosine,along+span*sine,height,blade%2?0x8c9c4a:0x66803e)
      const bladeX=across+.55*span*cosine,bladeZ=along+.55*span*sine
      const left=vertex(bladeX-.09*sine,bladeZ+.09*cosine,height*.83,0x596e30)
      const right=vertex(bladeX+.09*sine,bladeZ-.09*cosine,height*.83,0x496228)
      triangle(root,left,tip);triangle(root,tip,right)
    }
    const flower=blooms[Math.floor(reach*1.62+.26*Math.cos(angle*4)+blooms.length)%blooms.length]
    const bud=vertex(across,along,peak+.018,flower,.83)
    if(detail){
      const neck=vertex(across+.008,along,peak+.012,0x60832d)
      const base=vertex(across+.017,along,-.04,0x415324)
      triangle(root,bud,neck);triangle(root,neck,base)
    }else triangle(root,bud-2,bud)
    const pollen=detail?vertex(across,along,peak+.069,0xffcf57):0
    for(let petal=0;petal<petals;petal++){
      const yaw=angle+petal*tau/petals,cosine=Math.cos(yaw),sine=Math.sin(yaw)
      const reach=.074+.066*random(),rise=peak+.031+.052*random()
      const tipX=across+reach*cosine,tipZ=along+reach*sine
      const left=vertex(tipX+.055*sine,tipZ-.055*cosine,rise,flower)
      const right=vertex(tipX-.055*sine,tipZ+.055*cosine,rise,flower,1.24)
      if(detail){
        const fold=vertex(tipX+.022*cosine,tipZ+.022*sine,rise-.02,flower,.84)
        triangle(bud,right,fold);triangle(bud,fold,left)
        disk[petal]=vertex(across+.031*cosine,along+.031*sine,peak+.04,0xd77618)
      }else triangle(bud,right,left)
    }
    for(let edge=0;edge<disk.length;edge++){
      const next=disk[(edge+1)%disk.length]
      triangle(pollen,next,disk[edge]);triangle(bud,disk[edge],next)
    }
    if(flex){
      const base=positions[3*root+1]
      for(let site=root;site<active;site++){
        const height=positions[3*site+1]-base
        flex[site]=Math.round(255*smooth(.12,.92,height))
      }
    }
  }
  const shape=new T.BufferGeometry()
  shape.setAttribute('position',new T.BufferAttribute(positions,3))
  shape.setIndex(new T.BufferAttribute(indices,1))
  shape.computeVertexNormals()
  const normals=Int16Array.from(shape.attributes.normal.array,value=>Math.round(value*32767))
  shape.setAttribute('normal',new T.BufferAttribute(normals,3,true))
  shape.setAttribute('color',new T.BufferAttribute(colors,3,true))
  const paint=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  paint.color.setScalar(1.25)
  const planter=new T.Mesh(shape,paint)
  planter.onBeforeRender=(_renderer,_scene,camera)=>{
    const view=camera.matrixWorld.elements
    const range=(view[12]-east)**2+(view[14]-south)**2+(view[13]-level)**2
    const coverage=1-smooth(48**2,165**2,range)
    shape.setDrawRange(0,stoneCount+Math.round(coverage*bushes)*perBush)
  }
  planter.name='monaco-hairpin-garden';planter.receiveShadow=true
  const {trees,material,breeze}=palmModel(scene,settings,random,true)
  const palm=new T.InstancedMesh(trees,material,1)
  const matrix=new T.Matrix4().makeScale(.75,.81,.75).setPosition(east,level+.16,south)
  palm.setMatrixAt(0,matrix);palm.name='monaco-hairpin-palm'
  if(detail){
    shape.setAttribute('budFlex',new T.BufferAttribute(flex,1,true))
    paint.customProgramCacheKey=()=>'monaco-garden-wind'
    paint.onBeforeCompile=shader=>{
      shader.uniforms.palmClock=breeze.clock
      shader.uniforms.palmWind={value:breeze.wind}
      shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
        attribute float budFlex;
        uniform float palmClock;
        uniform vec2 palmWind;`).replace('#include <begin_vertex>',`#include <begin_vertex>
        float gust=1.15*palmClock-dot(position.xz,vec2(.064,.031));
        float tremor=sin(4.12*palmClock+dot(position.xz,vec2(.65,.31)));
        float drift=.14+.12*sin(gust)+.067*tremor;
        transformed.xz+=palmWind*(budFlex*drift);
        transformed.y-=budFlex*drift*drift*dot(palmWind,palmWind);`)
    }
    const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map:material.map,alphaTest:material.alphaTest,side:T.DoubleSide})
    depth.customProgramCacheKey=()=>'hairpin-frond-depth'
    depth.onBeforeCompile=material.onBeforeCompile
    material.addEventListener('dispose',()=>depth.dispose())
    palm.customDepthMaterial=depth
    palm.castShadow=true;palm.receiveShadow=true
  }
  scene.add(planter,palm)
}

function monzaPark(east,south,variation){
  const woods=Math.min(
    Math.hypot((east-552)/534,(south+999)/345),
    Math.hypot((east-893)/245,(south+189)/688),
    Math.hypot((east-253)/313,(south-814)/277),
    Math.hypot((east-529)/237,(south-955)/348)
  )
  const forest=1-smooth(.78,1.12,woods+.16*(variation-.5))
  const paddock=1-smooth(1,1.41,Math.max(Math.abs(east-53)/114,Math.abs(south)/265))
  const edge=smooth(14,48,Math.abs(east-688+.016*south))
  const drive=T.MathUtils.lerp(1,edge,smooth(-436,-258,south)*(1-smooth(638,784,south)))
  return (1-paddock)*drive*(.64+.87*forest)
}

const spielbergSlopes=[
  [-4,-3,0,-4,30,60,56,77,111,185,275],
  [-5,-4,-4,-3,39,85,69,74,146,197,262],
  [-7,-6,-2,2,28,42,59,152,166,183,224],
  [-8,-5,-1,11,21,46,78,165,268,267,310],
  [-12,-9,-4,19,50,43,71,178,319,334,371],
  [-14,-11,-5,8,13,36,68,201,260,316,389],
  [-16,-15,-9,0,13,42,91,210,308,390,362],
  [-16,-9,24,3,51,84,122,242,331,304,266],
  [-13,9,40,32,48,61,130,239,203,161,182],
  [4,31,39,43,51,59,75,104,99,86,55],
  [28,35,51,37,51,28,32,33,36,49,101]
]

const spielbergHillside=[
  [19,26,49,66,77,93,84,71,80,65,48,49,49,54,66,73,90,127,167,199],
  [25,40,67,81,88,90,77,62,57,42,39,42,48,58,66,73,95,132,166,199],
  [26,36,64,73,68,62,57,45,38,34,35,42,51,60,68,78,103,139,165,191],
  [38,48,54,47,39,35,30,26,25,29,35,42,51,61,70,81,109,142,165,183],
  [36,37,31,26,22,21,21,22,25,29,35,44,53,61,71,85,112,138,160,178],
  [24,19,16,15,16,18,21,24,27,30,36,43,53,62,72,87,120,141,157,178],
  [15,12,8,10,13,16,20,24,28,32,38,45,55,64,73,86,125,151,171,197],
  [5,6,7,9,11,15,19,24,28,34,40,48,56,65,74,87,123,149,183,213],
  [4,5,6,9,14,19,23,27,30,35,41,49,56,66,77,86,122,154,180,191],
  [3,5,5,10,12,24,26,28,34,39,45,50,57,66,78,89,122,141,152,164],
  [0,4,5,7,12,16,25,28,37,43,47,54,61,69,78,91,117,134,151,173],
  [-1,2,6,8,11,14,24,27,34,41,49,59,67,76,85,100,128,153,175,196],
  [-1,1,4,8,12,14,22,26,31,39,50,63,71,80,91,106,134,170,194,212],
  [-1,3,6,11,15,14,23,27,30,39,50,62,71,81,90,109,135,172,205,231],
  [4,10,17,22,20,21,26,30,32,40,50,61,69,81,88,115,141,171,207,238],
  [7,17,37,24,34,46,37,32,35,42,52,63,72,83,96,120,152,180,208,235],
  [9,29,35,25,39,57,58,41,42,48,59,70,90,98,110,128,159,184,208,234],
  [7,17,26,25,45,61,73,76,72,79,75,92,114,118,115,136,164,185,211,245],
  [7,15,20,24,38,57,77,82,69,74,83,96,113,123,122,140,163,183,217,247],
  [9,15,17,24,30,45,58,56,59,65,73,86,99,107,117,139,160,185,229,257]
]

const ardennesSlopes=[
  [-13,11,57,75,72,60,44,57,83,58],
  [30,55,99,106,100,76,59,72,83,82],
  [77,84,105,106,93,59,12,34,27,18],
  [86,88,108,128,116,73,0,22,-16,30],
  [92,97,102,88,84,60,-12,-32,-15,12],
  [80,91,81,74,36,27,-32,-4,24,6],
  [41,34,25,-2,-26,-16,-37,11,72,67],
  [-33,-23,-58,-63,-51,-48,-17,50,79,84],
  [-54,-67,-27,-10,5,5,28,55,88,67],
  [-75,7,27,22,29,33,38,47,37,38],
  [-98,-21,-2,-3,1,-6,4,5,6,6],
  [-98,-39,-41,-40,-59,-33,-31,-23,-26,-26]
]

const monacoSlopes=[
  [380,340,295,270,270,280,270,220,140,90,80,45,5],
  [260,280,290,275,280,270,240,205,140,80,65,10,0],
  [205,240,270,245,235,200,165,130,95,70,30,10,0],
  [205,175,205,190,185,145,115,95,70,55,15,5,0],
  [190,165,160,160,165,130,105,80,65,50,15,0,0],
  [190,155,125,110,120,105,95,65,50,40,25,0,0],
  [185,145,120,100,70,75,65,65,55,50,20,0,0],
  [180,145,115,95,85,40,30,30,20,5,0,0,0],
  [195,165,125,75,35,10,0,0,0,0,0,0,0],
  [185,155,95,50,25,10,0,0,0,0,0,0,0],
  [185,130,80,50,25,15,0,0,5,5,0,0,0],
  [145,130,50,25,60,55,55,60,50,0,0,0,0]
]

const algarveSlopes=[
  [33,15,26,13,28,12,22,33,21,1],
  [2,19,23,25,7,38,43,47,36,-11],
  [26,30,18,5,14,44,29,28,19,-3],
  [27,20,5,-1,2,17,37,43,0,15],
  [25,9,2,-1,14,25,-5,6,-5,-9],
  [18,7,-8,0,10,23,0,-21,-15,-21],
  [-1,-8,-10,0,3,22,37,17,-19,-27],
  [6,-3,-14,-4,19,14,19,33,26,-28],
  [7,6,-8,9,5,6,-3,25,3,-41],
  [-4,12,-20,2,3,17,11,-15,-9,-44],
  [7,-15,-21,-10,-9,11,0,-16,-11,-46]
]

const algarveRavines=[
  [-1,4,8,9,14,23,28,26,24,28,42,45,25,12,10,5,14],
  [1,1,3,8,11,18,23,16,17,28,37,48,37,21,4,-1,7],
  [-3,-1,0,1,4,16,17,16,24,32,43,36,41,35,13,-3,7],
  [-4,-1,0,2,3,13,18,18,32,29,36,24,25,34,15,-7,4],
  [-4,2,7,11,14,17,19,21,19,12,24,20,10,18,18,-9,-2],
  [0,2,9,14,16,21,26,21,10,2,12,20,2,2,11,-7,-14],
  [1,1,10,15,19,23,23,11,0,-7,2,10,8,-9,-3,-10,-16],
  [2,1,9,15,16,19,14,1,1,-10,-12,-7,-2,-11,-3,-12,-19],
  [2,1,11,14,11,15,19,12,19,2,-10,-19,-15,-15,-10,-15,-23],
  [1,2,7,9,12,16,23,24,12,5,-1,-14,-21,-23,-20,-15,-25],
  [2,1,5,5,16,17,26,26,23,20,8,-5,-11,-22,-26,-22,-27],
  [2,2,2,3,5,15,22,27,37,32,20,14,5,-1,-14,-25,-30],
  [0,2,3,7,8,13,21,24,32,36,36,35,24,25,13,-3,-24],
  [-2,0,7,11,14,18,17,26,24,30,32,26,36,38,16,-5,-15],
  [-4,2,13,17,19,15,16,17,20,28,22,18,37,46,38,24,11],
  [-5,0,16,19,13,11,14,10,17,23,12,11,28,37,32,24,24]
]

const mugelloSlopes=[
  [49,66,85,83,34,27,88,50,47,68,74],
  [45,46,73,72,61,11,52,72,43,49,54],
  [22,40,60,76,66,6,31,74,35,29,27],
  [22,34,60,62,31,14,26,66,66,22,22],
  [28,31,52,57,31,14,11,62,48,17,11],
  [20,29,47,51,30,0,8,54,32,10,5],
  [15,44,39,44,21,-6,2,33,21,4,4],
  [7,37,28,39,16,-8,0,34,0,-4,1],
  [3,37,11,11,7,-11,-6,16,-7,-11,-4],
  [14,26,22,3,18,-14,-23,-6,-12,-17,-9],
  [17,19,22,5,-10,1,-23,-12,-17,-15,-13],
  [11,11,11,12,-6,-9,-17,-30,-24,-20,-25]
]

const bootSlopes=[
  [8,8,6,4,2,0,-1,-2,-2,-3,-3,-2,-1,-2,-2,-1,0,1,3,3,4,4,5,6,7],
  [8,8,7,5,3,1,-1,-2,-3,-4,-4,-3,-2,-3,-3,-2,0,1,2,3,3,4,5,6,7],
  [8,7,7,6,3,1,-1,-2,-3,-4,-5,-4,-3,-4,-4,-2,0,1,2,3,4,4,5,6,7],
  [9,7,6,6,3,0,-2,-3,-4,-4,-5,-5,-6,-6,-4,-2,0,1,2,3,4,5,5,6,7],
  [9,7,6,5,3,0,-3,-3,-4,-6,-6,-6,-6,-6,-4,-2,-1,1,2,3,4,5,6,6,7],
  [9,8,6,5,3,-1,-3,-1,-3,-5,-7,-9,-8,-6,-4,-3,-1,0,1,3,4,6,6,7,8],
  [11,9,6,5,4,-1,-2,-2,-3,-5,-7,-9,-11,-8,-4,-2,0,1,2,3,4,6,7,8,9],
  [11,10,7,6,5,0,-1,-2,-4,-6,-8,-10,-12,-8,-5,-3,-2,1,2,3,4,5,7,8,9],
  [10,10,8,6,5,1,-1,-3,-5,-7,-9,-11,-13,-8,-6,-4,-3,-1,0,2,4,4,7,8,10],
  [10,8,7,5,5,2,0,-3,-4,-6,-10,-12,-14,-9,-7,-5,-4,-2,-1,1,3,4,6,8,9],
  [11,8,7,4,5,2,0,-2,-4,-6,-9,-11,-14,-11,-8,-7,-5,-4,-1,1,3,4,5,7,9],
  [12,10,7,4,4,2,0,-1,-3,-5,-8,-11,-13,-11,-10,-9,-7,-5,-3,0,2,4,4,7,8],
  [13,12,9,6,5,2,-1,-1,-3,-5,-7,-10,-12,-13,-13,-11,-9,-6,-3,-1,1,4,4,6,8],
  [13,12,10,7,5,2,-2,-1,-3,-5,-8,-10,-13,-15,-17,-14,-10,-6,-3,-1,0,3,4,6,7],
  [12,11,10,9,7,3,-2,-1,-5,-6,-7,-10,-14,-16,-21,-16,-11,-8,-5,-2,1,3,4,4,7],
  [10,9,9,8,7,5,0,-2,-8,-9,-10,-11,-15,-17,-22,-19,-14,-9,-7,-4,-1,2,4,3,6],
  [10,9,8,8,7,6,1,-2,-7,-10,-13,-14,-15,-18,-23,-21,-15,-10,-8,-6,-4,2,3,4,5],
  [11,10,7,7,6,6,2,-3,-5,-9,-12,-15,-17,-19,-24,-23,-15,-11,-9,-8,-6,-1,3,4,3],
  [12,11,8,6,5,4,2,-3,-4,-8,-11,-16,-20,-20,-26,-26,-16,-13,-10,-9,-7,-4,1,4,4],
  [12,11,9,5,4,3,1,-4,-5,-7,-10,-15,-20,-21,-26,-27,-18,-15,-13,-10,-8,-6,-4,1,5],
  [11,10,9,6,2,1,0,-4,-5,-7,-10,-14,-17,-22,-26,-28,-19,-17,-15,-10,-8,-7,-6,-3,4],
  [10,10,8,6,3,0,-2,-5,-6,-9,-11,-15,-18,-24,-25,-30,-22,-20,-16,-12,-9,-9,-6,-3,2],
  [9,8,7,5,3,1,-3,-7,-7,-10,-13,-17,-20,-25,-25,-31,-25,-22,-18,-14,-12,-11,-6,-3,2],
  [8,7,6,5,2,0,-2,-6,-8,-13,-15,-18,-21,-26,-26,-30,-29,-24,-19,-18,-12,-10,-7,-2,2],
  [7,6,5,3,1,-1,-2,-5,-10,-11,-14,-17,-21,-27,-27,-30,-31,-27,-24,-15,-12,-9,-6,-2,2],
  [6,5,4,3,0,-2,-3,-4,-11,-13,-14,-17,-21,-27,-28,-31,-33,-28,-21,-16,-13,-9,-6,-1,2],
  [5,4,2,2,0,-2,-3,-4,-12,-14,-15,-17,-21,-28,-28,-33,-34,-29,-22,-18,-14,-9,-6,-2,2],
  [3,3,1,0,-1,-3,-4,-5,-12,-15,-17,-18,-22,-28,-27,-34,-35,-32,-23,-18,-15,-11,-6,-3,1],
  [2,1,0,-1,-3,-4,-5,-7,-10,-16,-19,-21,-24,-26,-26,-34,-37,-34,-23,-19,-16,-13,-7,-3,0],
  [1,0,-1,-2,-4,-6,-7,-9,-10,-14,-18,-21,-22,-24,-26,-34,-38,-36,-26,-21,-17,-13,-8,-4,0],
  [0,-2,-2,-3,-6,-7,-9,-10,-13,-15,-17,-20,-22,-23,-27,-33,-39,-37,-26,-22,-18,-13,-9,-5,-1],
  [-2,-3,-4,-5,-7,-8,-10,-12,-14,-16,-18,-19,-23,-27,-30,-33,-39,-38,-27,-24,-19,-16,-10,-5,-2],
  [-3,-4,-5,-6,-8,-9,-10,-12,-15,-17,-19,-21,-24,-28,-32,-36,-40,-39,-30,-24,-20,-16,-11,-7,-4],
  [-5,-6,-6,-7,-9,-10,-12,-13,-15,-17,-19,-23,-25,-28,-32,-37,-41,-41,-31,-26,-21,-17,-14,-11,-8],
  [-6,-6,-6,-8,-9,-11,-13,-14,-16,-18,-20,-22,-26,-29,-31,-36,-41,-41,-31,-28,-24,-20,-17,-13,-8],
  [-7,-7,-8,-8,-10,-11,-13,-15,-18,-20,-21,-23,-25,-30,-33,-36,-42,-43,-34,-31,-25,-21,-17,-14,-10],
  [-10,-8,-9,-8,-10,-12,-14,-15,-18,-21,-23,-24,-26,-31,-35,-37,-42,-45,-35,-31,-25,-22,-18,-16,-12]
]
const essesSlopes=[
  [-29,-30,-31,-32,-33,-35,-37,-38,-40,-41,-42,-44,-45,-46],
  [-29,-30,-30,-31,-32,-34,-36,-37,-39,-41,-42,-44,-46,-46],
  [-28,-29,-29,-30,-32,-33,-35,-37,-39,-41,-41,-44,-46,-48],
  [-27,-27,-29,-30,-33,-35,-36,-38,-40,-40,-41,-45,-46,-46],
  [-26,-27,-28,-31,-35,-36,-36,-38,-39,-39,-40,-44,-44,-42],
  [-25,-26,-29,-33,-34,-36,-36,-36,-38,-39,-40,-43,-41,-40],
  [-25,-26,-28,-31,-32,-35,-36,-35,-36,-38,-40,-42,-38,-38],
  [-25,-26,-27,-28,-29,-32,-33,-33,-35,-37,-40,-39,-36,-36],
  [-24,-25,-25,-27,-28,-31,-32,-32,-33,-36,-39,-37,-35,-35],
  [-24,-25,-25,-25,-27,-31,-32,-33,-32,-35,-36,-36,-34,-33],
  [-22,-24,-26,-25,-26,-28,-31,-32,-32,-34,-35,-34,-32,-32],
  [-22,-23,-24,-26,-25,-26,-29,-30,-30,-32,-32,-32,-31,-31],
  [-21,-22,-23,-24,-26,-24,-27,-28,-28,-29,-30,-30,-29,-30],
  [-19,-20,-21,-22,-24,-24,-24,-26,-26,-27,-28,-28,-28,-28],
  [-18,-19,-20,-21,-22,-23,-22,-23,-24,-25,-26,-27,-27,-27]
]
const corkscrewSlopes=[
  [27,33,40,45,47,46,45,43,40,37,34,30,25,19,13,7,4,4,3,-1,-4,-4,-5,-5,-6,-6,-5,-5,-5,-6],
  [25,33,40,45,47,46,43,41,38,37,34,29,23,18,13,8,5,4,4,3,-1,-4,-4,-5,-6,-6,-6,-5,-6,-6],
  [24,33,40,45,46,44,40,37,34,32,29,25,20,15,11,8,6,4,3,3,2,-2,-4,-4,-5,-6,-6,-6,-5,-5],
  [23,32,38,43,43,40,36,32,30,27,24,20,17,14,11,9,7,5,4,3,3,-1,-4,-4,-4,-5,-5,-5,-5,-4],
  [26,29,37,40,39,37,33,30,27,25,22,20,17,14,12,10,8,6,5,3,3,1,-2,-4,-4,-4,-4,-4,-4,-4],
  [28,29,35,38,37,35,32,30,28,26,24,21,18,15,13,11,9,8,7,4,3,2,0,-3,-4,-4,-4,-4,-4,-5],
  [30,31,33,37,36,35,33,32,30,28,25,22,19,16,14,12,11,10,8,7,4,2,1,-2,-4,-4,-5,-5,-4,-5],
  [27,34,35,37,38,36,34,33,31,29,26,23,20,18,16,14,13,12,10,9,7,3,2,-1,-3,-4,-5,-5,-5,-4],
  [23,32,36,37,39,38,35,33,31,29,27,24,21,19,18,16,15,14,13,12,10,8,4,0,-2,-4,-4,-5,-5,-5],
  [20,28,37,39,39,40,36,34,32,30,27,25,23,21,20,19,18,17,16,15,14,12,8,4,0,-3,-4,-4,-4,-5],
  [18,25,34,40,41,40,37,35,33,31,28,26,25,24,23,23,23,21,20,18,17,15,11,6,2,0,-3,-4,-4,-4],
  [18,25,32,38,42,43,41,36,34,33,32,31,30,29,29,28,27,25,23,22,20,17,14,9,4,4,1,-3,-3,-3],
  [18,26,33,39,43,44,45,42,38,38,37,36,35,34,34,33,31,30,27,25,23,20,15,11,6,4,4,1,-1,-1],
  [18,26,34,40,46,45,46,47,44,43,41,41,40,39,39,38,36,34,31,28,25,21,16,12,8,5,4,2,0,3],
  [19,26,34,41,47,49,47,48,48,47,46,45,44,44,45,42,40,38,34,31,26,21,16,12,8,5,4,3,3,4],
  [19,26,33,40,47,50,50,49,50,49,48,47,47,48,48,46,44,40,36,32,26,20,16,11,8,6,5,4,4,4],
  [18,25,32,39,45,50,51,50,50,49,48,47,47,48,49,48,46,42,37,32,26,20,16,12,9,7,5,5,4,3],
  [16,23,30,36,42,46,49,50,50,49,47,45,45,45,46,47,46,42,37,31,25,20,16,12,9,7,6,5,4,2],
  [13,20,26,33,38,41,47,50,50,49,48,45,42,41,41,43,44,43,38,32,25,20,15,12,9,7,6,5,4,5],
  [10,17,23,28,32,37,43,49,51,50,48,45,40,38,37,39,41,42,38,32,25,20,15,11,9,7,7,6,6,9],
  [8,13,19,24,28,34,41,48,51,50,49,46,40,36,35,35,37,39,37,32,25,18,13,11,9,8,7,8,10,11],
  [7,12,16,21,26,32,39,46,50,51,50,44,39,35,32,32,35,35,34,30,24,17,13,10,9,9,9,11,12,13],
  [8,11,15,19,24,30,36,43,48,51,50,45,40,35,31,30,30,31,30,27,22,16,12,11,10,10,12,12,13,13],
  [10,12,15,19,23,28,34,41,47,50,50,46,42,37,32,29,26,27,26,23,19,15,13,12,12,13,14,14,13,13],
  [13,15,18,21,24,29,34,40,46,50,50,47,43,38,33,29,26,23,22,19,17,15,14,14,15,16,15,14,13,13],
  [16,19,21,24,27,31,36,41,47,50,49,46,42,37,33,30,26,23,20,18,17,17,17,17,19,19,17,15,14,14],
  [20,23,26,29,32,35,39,44,48,50,49,45,41,37,33,30,27,24,22,20,19,19,19,20,22,22,19,18,17,17],
  [23,26,29,33,36,40,44,49,52,53,50,46,42,38,34,30,27,24,24,22,22,21,21,23,26,24,21,20,19,19],
  [23,28,32,36,41,45,49,54,55,55,54,49,45,40,36,31,27,23,23,25,24,24,25,27,30,29,25,22,22,23],
  [21,28,33,38,43,48,53,56,56,56,55,53,48,43,38,32,27,21,21,25,26,27,28,30,31,30,28,24,25,25]
]
const zandvoortDunes=[
  [17,8,4,7,5,3,4,13,5,4,8,5,3,3,5,4,2,3,4,13,4],
  [17,9,6,9,4,3,4,10,4,4,9,3,3,4,8,5,2,4,5,10,5],
  [17,10,10,11,4,3,3,5,3,4,9,3,4,3,13,8,4,6,6,12,4],
  [16,8,9,9,4,5,10,3,3,4,6,3,2,2,9,4,4,4,6,8,6],
  [17,10,10,9,3,4,5,4,4,5,7,4,5,3,6,3,3,3,10,8,6],
  [16,10,9,13,9,7,10,6,3,4,7,6,9,6,3,3,3,7,8,8,4],
  [15,9,11,8,6,6,7,7,3,2,2,3,7,7,6,4,4,4,6,6,4],
  [18,8,9,7,5,4,6,5,3,3,2,7,10,7,6,9,6,4,11,3,4],
  [18,10,8,7,6,4,7,6,5,6,5,6,5,4,5,8,4,6,12,5,2],
  [18,13,10,7,6,4,5,8,5,4,4,5,4,5,8,6,4,6,12,7,4],
  [18,14,11,5,4,5,7,8,7,5,3,5,4,4,7,8,4,3,8,8,4],
  [17,15,9,5,5,4,3,5,7,7,6,4,4,3,7,5,4,3,9,5,3],
  [15,14,10,5,5,4,3,4,6,2,7,2,4,6,8,4,3,5,7,3,2],
  [16,16,11,5,5,3,3,5,2,2,4,2,3,4,4,4,4,5,3,3,3],
  [16,14,10,5,6,3,3,3,3,4,2,3,4,4,4,6,5,5,3,3,4],
  [15,14,12,5,7,6,6,4,6,3,4,5,4,4,6,7,4,4,4,5,5],
  [15,12,11,4,7,5,4,5,8,4,4,5,2,2,5,7,4,4,5,8,5],
  [14,12,11,10,7,8,8,9,12,4,4,4,2,3,8,11,6,7,6,8,8],
  [13,15,10,8,7,4,5,6,11,5,5,3,2,6,9,10,6,6,6,6,8],
  [12,12,10,8,7,4,3,5,7,5,6,6,9,18,7,8,6,6,6,6,6],
  [11,13,10,7,3,5,4,5,6,9,6,8,11,7,8,7,6,6,8,5,6],
  [11,12,10,5,2,4,4,5,4,6,6,10,6,6,6,7,8,9,5,6,5],
  [10,12,11,5,4,5,4,6,4,6,8,6,6,6,9,9,7,6,6,6,5]
]

const suzukaWest=[
  [4,8,6,2,1,4,12,-5,-5,-5,-8,-14,-13,-13,-14,-13,-11],
  [5,9,7,5,4,6,13,3,-3,-2,-2,-9,-9,-11,-12,-11,-11],
  [6,10,7,7,9,14,9,4,-1,1,-3,-1,-6,-9,-5,-9,-10],
  [10,16,10,12,16,13,9,11,0,1,8,5,-3,3,-3,-7,-8],
  [18,20,16,16,19,16,13,14,14,13,12,9,2,-6,-6,-2,7],
  [21,23,27,26,22,20,19,19,19,17,12,10,-5,5,6,9,8],
  [23,21,22,27,26,27,28,29,26,19,13,6,7,6,6,8,7],
  [23,24,29,32,31,30,29,31,31,18,11,7,6,7,8,8,2],
  [28,29,26,26,31,30,31,33,29,13,7,15,17,17,9,9,-4],
  [27,29,29,26,30,31,33,31,21,18,20,24,22,23,8,6,-5],
  [30,35,34,33,31,31,32,25,23,28,27,25,20,14,10,14,-4],
  [28,33,35,32,32,32,31,33,33,29,27,27,24,17,25,4,2],
  [28,32,29,29,29,31,27,30,29,27,29,30,31,17,11,6,24],
  [30,30,27,27,24,24,23,21,23,31,35,34,30,23,17,7,20],
  [27,24,23,22,23,23,20,19,33,40,36,32,28,24,15,7,19],
  [24,23,17,15,14,15,18,28,38,37,35,33,25,24,20,21,19],
  [12,15,11,10,11,14,17,23,33,36,37,35,26,24,23,27,34],
  [8,8,8,11,21,22,22,22,25,34,39,33,27,27,26,37,34],
  [8,8,8,9,15,25,24,24,22,23,26,22,25,38,37,35,36]
]

const localHills={
  DE:{west:-1100,north:-1700,canopy:8.6,seed:605312,grass:0xc2c581,leaf:0x75964b,base:15,growth:11,rows:[
    [-2,-26,-40,-59,-77,-89,-90,-70,-60,-57,-54,-61,-69,-63,-74,-76,-70,-74,-95,-101,-116,-100,-83],
    [1,-21,-44,-63,-79,-88,-82,-66,-50,-53,-50,-58,-65,-57,-65,-68,-66,-69,-83,-101,-106,-94,-75],
    [-1,-18,-41,-63,-78,-80,-74,-69,-52,-54,-51,-58,-59,-53,-57,-55,-52,-62,-62,-71,-76,-69,-72],
    [-2,-8,-27,-59,-73,-75,-62,-64,-54,-51,-46,-51,-53,-47,-45,-45,-47,-53,-50,-53,-45,-52,-64],
    [-4,-6,-24,-56,-68,-71,-53,-47,-45,-46,-40,-42,-42,-32,-32,-34,-46,-43,-38,-47,-50,-49,-59],
    [-9,-10,-19,-49,-61,-63,-50,-40,-36,-39,-32,-26,-23,-18,-18,-34,-50,-34,-38,-46,-43,-50,-56],
    [-12,-8,-14,-42,-52,-57,-48,-36,-31,-32,-26,-23,-18,1,-18,-32,-37,-37,-44,-43,-39,-44,-50],
    [-15,-11,-10,-35,-40,-47,-42,-34,-27,-24,-19,-19,-18,-16,-20,-28,-35,-38,-39,-41,-37,-41,-48],
    [-25,-20,-10,-32,-33,-37,-38,-27,-22,-19,-14,-17,-19,-23,-23,-28,-32,-34,-41,-42,-39,-43,-47],
    [-29,-20,-13,-15,-23,-27,-34,-31,-24,-17,-14,-16,-15,-13,-17,-20,-31,-37,-40,-44,-45,-46,-49],
    [-21,-11,-4,6,-8,-16,-22,-26,-25,-17,-15,-9,-14,-14,-19,-24,-36,-38,-27,-39,-42,-46,-57],
    [-17,-7,-10,-10,-7,-8,-16,-23,-22,-15,-7,-10,-13,-15,-20,-31,-37,-43,-43,-54,-56,-49,-62],
    [-34,-16,-20,-19,-10,-18,-23,-22,-17,-12,-9,-8,-10,-11,-24,-33,-37,-42,-34,-33,-35,-40,-49],
    [-49,-40,-39,-34,-31,-26,-24,-20,-12,-10,-6,-5,-6,-8,-27,-33,-39,-41,-25,-24,-32,-40,-39],
    [-57,-51,-48,-43,-38,-27,-15,-11,-15,-11,1,-2,-4,-10,-29,-30,-39,-42,-46,-39,-44,-39,-41],
    [-61,-55,-51,-44,-27,-21,-21,-21,-14,-12,-8,0,-3,-17,-28,-28,-36,-39,-31,-38,-40,-34,-38],
    [-68,-65,-49,-32,-28,-16,-7,-6,-10,-11,-4,2,-4,-19,-24,-31,-33,-29,-15,-16,-22,-28,-52],
    [-72,-55,-44,-36,-27,-15,3,3,-2,-4,-1,0,-3,-14,-25,-26,-20,-12,-5,-9,-17,-30,-48],
    [-68,-53,-46,-40,-29,-13,-1,8,0,-3,-3,0,-4,-9,-12,-8,-6,-2,-10,-24,-25,-31,-49],
    [-64,-62,-40,-43,-36,-22,-11,-4,-7,-8,-4,0,-2,-3,1,4,-1,-15,-24,-28,-44,-53,-51],
    [-57,-66,-54,-49,-40,-21,-16,-6,-11,-12,-5,0,2,3,7,-4,-10,-32,-46,-43,-34,-44,-56],
    [-59,-66,-65,-58,-47,-34,-16,-14,-15,-16,-9,-4,0,3,1,-21,-26,-35,-53,-52,-43,-37,-50],
    [-58,-63,-68,-64,-51,-39,-27,-23,-20,-18,-12,-9,-9,-8,-6,-36,-49,-40,-33,-43,-59,-62,-60],
    [-63,-68,-66,-61,-53,-44,-36,-26,-21,-19,-15,-17,-17,-15,-20,-43,-61,-58,-36,-48,-63,-79,-93],
    [-59,-52,-61,-62,-59,-56,-43,-29,-19,-17,-21,-24,-26,-19,-19,-22,-40,-47,-56,-59,-68,-87,-105],
    [-63,-56,-65,-69,-65,-67,-56,-50,-41,-24,-26,-28,-31,-26,-18,-20,-32,-31,-45,-58,-66,-83,-90],
    [-65,-69,-68,-74,-72,-73,-39,-31,-48,-21,-26,-35,-34,-27,-18,-11,-21,-34,-45,-55,-67,-70,-69],
    [-73,-75,-77,-79,-78,-47,-20,-16,-41,-35,-33,-37,-32,-23,-15,-4,2,-13,-29,-47,-61,-66,-64],
    [-78,-77,-86,-77,-55,-33,-25,-18,-12,-27,-39,-36,-29,-19,-12,3,18,16,-16,-41,-53,-58,-59],
    [-81,-91,-84,-62,-50,-36,-27,-17,-3,-12,-30,-31,-25,-19,-9,4,36,35,-5,-33,-45,-59,-61]
  ]},
  IT2:{west:-1400,north:-1700,canopy:4.3,seed:565872,grass:0xd8b878,leaf:0x9eac59,base:9,growth:9,rows:[
    [29,17,2,6,6,6,6,5,5,5,5,5,11,11,11,13,14,16,15,13,12],
    [41,25,15,5,4,6,5,5,5,5,5,5,8,8,9,11,12,13,12,12,11],
    [48,37,27,20,4,1,5,5,5,5,6,5,6,9,9,12,12,12,13,12,12],
    [57,46,38,29,19,1,3,4,4,5,4,5,4,6,6,9,9,14,13,12,11],
    [68,60,49,40,29,16,1,2,3,3,3,4,4,4,6,6,8,12,11,11,12],
    [85,71,62,46,32,19,7,0,1,2,4,4,5,5,4,5,8,9,9,10,11],
    [97,84,62,53,42,20,10,6,-1,-1,4,6,4,3,5,5,6,7,8,10,10],
    [77,99,87,61,47,30,12,5,4,3,-1,-1,5,4,3,3,6,5,5,9,10],
    [53,69,81,66,47,37,16,5,4,4,4,6,-2,-2,1,5,5,6,8,7,9],
    [32,39,45,69,44,37,27,6,5,4,7,8,5,3,-2,2,3,3,4,8,10],
    [27,29,32,45,45,39,32,13,5,6,15,20,16,4,0,0,2,4,4,5,8],
    [39,35,30,33,35,36,32,19,7,9,18,33,13,5,3,-3,2,2,4,6,5],
    [60,49,35,26,19,21,30,28,14,19,11,18,11,3,4,-2,2,5,8,6,6],
    [86,79,69,48,32,17,21,26,29,16,14,19,7,5,6,-1,4,4,6,4,7],
    [96,76,62,60,44,25,17,16,18,16,21,19,5,1,2,-2,3,5,6,6,9],
    [96,83,71,58,47,43,25,17,19,23,25,10,2,0,2,-5,2,4,4,6,5],
    [91,77,73,57,46,42,39,30,29,29,32,11,0,-1,2,-2,3,3,4,4,6],
    [84,74,69,55,43,39,37,36,34,34,33,30,3,-1,0,-2,2,2,3,5,6],
    [82,64,56,52,41,35,35,34,33,33,30,30,3,0,0,-3,0,1,4,5,5],
    [79,62,51,44,38,33,34,34,32,31,28,31,12,-2,0,-2,-1,1,3,3,4],
    [79,67,52,40,35,30,31,35,30,28,28,26,25,4,-1,-3,-2,0,2,4,3],
    [70,70,54,43,33,28,28,32,29,28,27,25,24,23,1,-4,-4,0,0,3,3],
    [57,65,52,43,34,27,25,27,26,25,24,23,24,19,5,-3,-4,-2,-1,1,4],
    [48,62,51,42,33,24,23,24,25,23,20,20,19,12,3,-1,-3,-2,-2,0,5],
    [41,59,50,40,30,23,20,18,15,15,14,9,7,4,1,0,1,3,-1,2,3],
    [28,39,52,40,29,24,23,23,19,16,9,6,6,8,6,0,0,2,-1,-3,-1],
    [22,25,38,41,29,27,27,26,24,13,12,17,18,19,18,1,0,0,-1,-3,-3],
    [29,25,24,36,32,28,27,25,16,11,24,23,21,19,17,3,0,-1,-4,-4,-3],
    [53,37,22,28,33,29,27,21,13,22,26,27,22,19,18,8,-2,-4,-5,-5,-3],
    [50,42,34,22,29,30,24,20,20,25,24,23,20,19,17,13,-1,-4,-5,-5,-3]
  ]}
}

const valleySurveys={
  US9:{pitch:100,originX:17,originZ:13,rows:[
    [-79,-83,-75,-97,-91,-99,-94,-74,-65,-78,-75,-85,-69,-54,-69,-91,-83,-78,-75,-62,-76,-76,-59,-37,-18,-4,-1],
    [-81,-90,-94,-96,-86,-90,-89,-81,-69,-59,-59,-69,-60,-39,-59,-80,-88,-64,-61,-47,-63,-70,-64,-43,-17,-14,2],
    [-84,-88,-87,-80,-68,-81,-76,-82,-67,-54,-38,-52,-48,-33,-54,-78,-79,-70,-54,-35,-48,-55,-65,-49,-35,-16,5],
    [-71,-81,-66,-58,-63,-73,-66,-66,-67,-38,-24,-32,-28,-23,-49,-74,-77,-67,-55,-36,-33,-40,-56,-43,-30,-20,11],
    [-82,-67,-43,-52,-60,-62,-50,-45,-59,-42,-18,-12,-9,-29,-59,-63,-66,-68,-52,-34,-21,-44,-50,-30,-5,-13,2],
    [-77,-56,-39,-25,-37,-53,-46,-22,-37,-43,-21,-2,7,-22,-50,-51,-39,-63,-53,-31,-3,-39,-43,-25,6,-2,16],
    [-70,-60,-37,-17,-38,-50,-35,-18,-8,-24,-24,-9,8,-17,-40,-40,-20,-42,-39,-22,1,-33,-35,-27,9,1,13],
    [-84,-73,-49,-22,-29,-42,-16,-9,7,-2,-6,-4,13,8,-24,-31,-16,-19,-11,-11,12,-2,-22,-20,12,17,25],
    [-81,-68,-50,-38,-22,-31,-14,7,30,21,10,2,4,5,-4,-8,-2,4,6,14,24,19,-5,3,24,24,21],
    [-65,-64,-51,-32,-27,-17,-5,20,28,15,4,-2,-5,-6,-6,-5,6,26,22,19,21,23,23,20,21,12,10],
    [-47,-43,-46,-40,-30,-16,13,25,24,12,7,1,-5,-7,-7,-7,-2,18,23,19,13,6,9,12,6,2,7],
    [-31,-27,-32,-33,-25,-13,3,4,16,23,23,9,-5,-6,-8,-8,-6,9,18,24,13,4,-6,-10,-7,-1,4],
    [-38,-32,-50,-40,-25,-21,-28,-9,14,31,36,17,2,-6,-7,-6,-6,4,18,24,16,15,3,-13,-15,-14,-13],
    [-34,-58,-62,-53,-38,-50,-27,4,17,31,30,16,7,-4,-6,-7,-5,-2,10,23,23,14,9,-10,-23,-13,0],
    [-46,-71,-77,-70,-65,-59,-32,1,6,27,33,26,20,7,-5,-6,-6,-3,6,17,15,14,11,-9,-26,-20,-8],
    [-50,-70,-80,-75,-66,-61,-52,-32,-10,24,48,45,35,12,2,0,-3,-1,6,13,8,14,4,-20,-30,-24,-17],
    [-63,-70,-82,-72,-56,-46,-38,-32,-8,16,38,39,34,11,7,7,0,-2,0,5,6,2,1,-26,-36,-26,-12],
    [-65,-80,-81,-54,-38,-36,-37,-25,7,22,38,40,22,16,16,16,4,-11,-12,-6,-6,-8,-17,-29,-36,-24,-5],
    [-62,-85,-75,-70,-46,-51,-55,-35,-12,26,54,43,20,28,24,11,-1,-4,-9,-8,-15,-20,-28,-33,-39,-23,0],
    [-56,-86,-48,-64,-68,-64,-59,-46,-18,24,49,24,9,26,20,13,9,4,1,6,-2,-16,-18,-19,-36,-38,-18],
    [-72,-91,-62,-49,-45,-49,-60,-40,-6,26,21,0,0,11,32,30,28,14,10,20,6,1,-3,-22,-31,-37,-39],
    [-90,-74,-68,-64,-34,-31,-52,-47,-17,29,19,-13,-12,3,25,42,27,23,25,25,17,12,-1,-19,-15,-27,-38],
    [-94,-64,-42,-59,-44,-19,-35,-45,-18,23,20,-21,-30,-15,12,44,39,31,28,32,23,14,-5,-6,0,-7,-28],
    [-89,-67,-40,-45,-49,-33,-19,-36,-22,18,7,-18,-36,-24,12,30,32,18,7,18,18,10,5,11,14,-1,-18],
    [-62,-53,-49,-33,-37,-32,-14,-5,-12,19,-1,-21,-43,-31,-15,7,27,12,-1,-1,14,20,22,32,11,-5,-12],
    [-76,-52,-32,-22,-21,-12,-10,9,0,19,12,-18,-48,-42,-25,-1,20,16,-5,-8,10,24,37,35,12,3,2]
  ]},
  BR:{pitch:240,originX:6,originZ:4,rows:[
    [-20,-6,-24,-23,4,4,2,-20,-22,-25],
    [-29,-30,-30,-21,3,3,-10,-16,-30,-33],
    [-44,-42,-29,-11,0,0,-5,-11,-20,-10],
    [-46,-33,-36,-17,-15,-20,2,2,5,-5],
    [-54,-49,-33,-21,-31,-21,0,3,7,-5],
    [-50,-53,-50,-33,-38,-31,-10,-3,-2,-9],
    [-16,-60,-52,-43,-34,-18,3,-5,-13,-15],
    [-6,-60,-46,-44,-30,-6,5,3,-4,-22],
    [-33,-42,-54,-42,-19,-2,0,6,-7,-14],
    [-50,-49,-60,-48,-20,-3,-2,3,-13,-26],
    [-52,-52,-60,-39,-18,-6,-8,-6,-25,-33]
  ]},
  MY:{pitch:240,originX:5,originZ:4,rows:[
    [-21,-22,-17,-22,-10,-14,-21,-15,-5,-7,-12],
    [-6,-11,-1,-16,-8,-4,-9,-11,-9,-23,-21],
    [-7,-5,1,-14,-10,2,-2,-16,-14,-12,-4],
    [-2,1,1,-12,-3,-1,-12,-14,-5,6,-10],
    [10,4,-6,-8,-3,0,-6,-13,-4,-2,-10],
    [7,1,6,7,-2,5,-5,-2,0,12,1],
    [22,16,11,19,6,-2,1,0,2,-7,-7],
    [12,18,12,2,2,0,2,-8,-13,-11,-12],
    [34,30,33,-1,0,-10,-10,0,-16,-7,-18],
    [2,-6,-6,-12,-6,-15,-15,-16,-18,-20,-18],
    [-10,-19,-20,-15,-12,-18,-21,-22,-20,-26,-15]
  ]},
  FR2:{pitch:240,originX:5,originZ:8,rows:[
    [46,45,34,24,5,-28,-30,-71,-58,-84],
    [44,35,24,9,-13,-7,-29,-46,-73,-85],
    [43,34,26,18,8,3,-17,-40,-87,-148],
    [34,32,25,16,9,0,-13,-68,-113,-95],
    [30,27,25,16,7,1,-3,-63,-57,-109],
    [27,22,21,13,5,1,-6,-20,-59,-109],
    [28,20,14,9,3,1,-5,-10,-72,-89],
    [31,22,11,7,3,0,-5,-11,-38,-83],
    [35,24,10,12,-1,0,-6,-9,-32,-60],
    [37,21,15,12,-3,-2,-7,-9,-26,-31],
    [36,24,18,8,-5,-5,-8,-9,-10,-24],
    [37,22,12,4,-4,-9,-9,-9,-14,-18],
    [30,20,8,3,-3,-11,-9,-9,-13,-17],
    [25,15,6,3,-3,-15,-10,-10,-11,-13],
    [18,7,3,3,-2,-12,-11,-8,-15,-17],
    [17,5,2,-5,-8,-1,-5,-8,-13,-13],
    [11,6,0,-2,-12,-5,-5,-9,-8,-17]
  ]},
  PT2:{pitch:240,originX:3,originZ:5,rows:[
    [-9,-7,-5,5,-1,-28,-45,-25,-41],
    [-17,-10,-3,-9,-20,-21,-33,-9,-4],
    [-13,-5,-4,-9,-11,-23,-21,-3,0],
    [-9,-2,-5,-8,-12,-34,-15,2,-2],
    [-5,-5,-4,-4,-13,-31,-7,3,-3],
    [1,2,-2,-2,-13,-28,-8,19,13],
    [9,7,1,2,-7,-19,-3,31,40],
    [12,6,6,1,2,0,-10,30,57],
    [8,11,8,8,11,3,-5,52,31],
    [13,13,14,16,24,23,24,14,14],
    [16,20,22,24,34,48,30,16,19],
    [18,26,26,36,44,53,27,31,44]
  ]},
  JP:{pitch:240,originX:3,originZ:5,rows:[
    [-24,-13,-27,-28,-29,-27,-27,-26,-27,-28,-27],
    [-25,-26,-28,-18,-28,-17,-23,-26,-26,-27,-30],
    [-10,-25,-18,-23,-18,-8,-10,-24,-16,-22,-22],
    [-7,-19,-19,-19,-10,-9,-13,-23,-12,-12,-15],
    [-9,-19,-9,-9,-7,-7,-12,-22,-19,-15,-16],
    [-3,-11,-1,1,4,-6,-14,-17,-14,-7,-6],
    [5,10,3,7,6,-2,-7,-12,-12,-6,2],
    [10,15,17,20,18,16,7,-6,-6,-7,2],
    [15,16,21,27,30,29,7,8,-4,9,7],
    [5,19,28,33,31,28,24,12,1,13,-11],
    [18,19,24,25,23,23,33,12,18,-3,-2],
    [1,8,8,10,18,29,31,24,29,18,-3],
    [4,5,15,14,11,15,21,29,22,32,25],
    [5,7,8,12,27,24,27,29,29,21,19],
    [7,7,9,11,14,16,17,20,20,19,30]
  ]},
  IT2:{pitch:240,originX:7,originZ:8,rows:[
    [45,14,7,6,6,7,14,15,15,13,10,12],
    [62,33,1,6,5,5,7,10,14,12,11,13],
    [92,54,34,3,4,5,5,7,11,12,12,14],
    [66,88,59,27,-1,3,4,4,8,10,11,12],
    [29,62,86,43,5,3,-2,2,5,8,10,9],
    [47,28,33,40,10,5,9,-2,2,5,11,11],
    [114,69,37,21,29,14,10,3,3,6,6,10],
    [79,99,65,42,17,21,5,1,4,6,8,14],
    [56,88,63,41,37,33,3,0,2,4,8,11],
    [47,77,49,34,34,29,25,0,-1,3,7,7],
    [64,49,52,30,27,25,24,3,-4,1,5,5],
    [33,29,50,26,18,14,6,2,2,-1,4,4],
    [32,23,26,29,26,12,21,17,0,-4,-2,2],
    [66,50,33,29,21,25,21,17,-4,-5,-2,3],
    [56,49,26,21,27,23,19,14,-2,-6,-5,-2]
  ]},
  GB:{pitch:240,originX:3,originZ:5,rows:[
    [-14,-4,-6,-4,-8,-14,-19,-10,-5,-8,-12,-18,-26,-37,-40],
    [-25,-16,-15,6,-3,-12,-11,-7,-3,-9,-19,-31,-32,-29,-34],
    [-15,-19,-6,5,8,-6,-9,-3,-4,-11,-20,-29,-18,-18,-19],
    [-7,-9,-6,-1,11,1,0,-1,-9,-14,-19,-25,-16,-7,5],
    [-17,-10,-7,1,3,3,2,-1,-4,-8,-12,-19,-12,-6,-7],
    [-21,-16,-5,0,2,2,1,0,-2,-5,-10,-11,-5,-6,-10],
    [-16,-13,-5,-2,0,1,-1,-2,-5,-4,-2,-1,-2,-4,-11],
    [-15,-11,-8,-5,-1,0,-1,-5,-6,-5,2,4,4,6,-3],
    [-18,-16,-12,-6,-1,-5,-5,-7,-7,-3,2,3,0,-2,-3],
    [-16,-11,-15,-11,-2,-5,-10,-9,-6,6,2,-1,-6,-6,-4],
    [-17,-10,-13,-16,-4,-5,-10,5,2,7,3,1,-3,-11,-11],
    [-26,-21,-20,-8,5,-8,0,3,1,7,2,2,-6,-14,-17]
  ]},
  FR3:{pitch:240,originX:4,originZ:5,rows:[
    [-24,-21,-16,-8,3,11,18,21,21,16],
    [-25,-23,-18,-9,0,7,13,17,20,21],
    [-27,-25,-21,-10,-2,0,5,11,17,18],
    [-28,-26,-22,-10,-5,1,5,9,18,19],
    [-29,-27,-21,-14,-5,3,8,13,19,20],
    [-29,-26,-19,-11,-1,6,13,18,22,25],
    [-31,-27,-17,-6,-1,9,17,21,23,20],
    [-28,-27,-14,-8,1,8,15,20,20,18],
    [-31,-27,-17,-7,1,8,14,21,18,10],
    [-32,-28,-20,-8,1,9,17,17,8,8],
    [-32,-28,-18,-8,1,9,14,14,4,7]
  ]},
  US8:{pitch:145,originX:6,originZ:6,rows:[
    [26,30,26,27,26,26,21,22,23,23,24,20],
    [32,31,27,26,27,26,25,23,28,27,28,36],
    [34,31,25,22,28,29,18,18,23,27,38,40],
    [36,31,24,20,19,9,9,17,31,28,26,26],
    [34,35,32,22,14,3,2,16,27,17,29,27],
    [20,26,30,45,19,9,1,11,13,13,23,22],
    [17,20,31,40,14,3,-2,2,11,7,19,21],
    [15,28,23,7,13,4,0,0,3,10,22,21],
    [26,24,10,2,0,2,-1,8,10,7,23,19],
    [29,33,17,5,0,-9,4,18,19,17,18,23],
    [39,31,17,8,0,-10,-4,4,9,15,12,16],
    [16,9,20,2,-3,-9,1,12,11,8,16,15],
    [24,17,13,8,5,-8,11,20,19,17,21,17]
  ]},
  HU:{pitch:240,originX:3,originZ:5,rows:[
    [12,-7,-23,-33,-48,-59,-49,-48,-35,-26,-28],
    [23,1,-20,-28,-33,-52,-56,-40,-33,-12,-24],
    [7,7,1,-16,-27,-46,-51,-35,-22,-2,-9],
    [9,12,10,-17,-28,-42,-41,-28,-8,8,8],
    [8,15,19,-8,-23,-39,-28,-18,11,21,29],
    [7,17,32,0,-26,-24,-21,-10,26,40,66],
    [6,21,33,1,-14,-12,-12,4,40,65,57],
    [7,23,34,0,-8,-9,2,13,42,48,41],
    [10,23,33,20,13,9,21,36,36,30,26],
    [12,22,30,25,23,23,30,26,22,18,16],
    [13,21,26,21,18,19,26,12,9,11,11]
  ]},
  TR:{pitch:240,originX:7,originZ:8,rows:[
    [51,54,34,33,24,32,42,29,21,26,32],
    [22,30,18,14,28,34,41,39,33,34,43],
    [8,13,4,12,17,24,40,45,49,46,39],
    [-3,0,15,14,14,18,24,32,40,43,27],
    [-18,-1,11,4,9,5,25,34,32,33,34],
    [-16,-22,-7,-12,-10,1,15,17,13,15,12],
    [-9,-19,-23,-20,-12,1,1,-1,0,-2,1],
    [0,-1,-16,-22,-16,-15,-9,-4,-3,0,9],
    [6,-3,-6,-14,-19,-7,-1,4,3,6,18],
    [1,3,1,-3,-13,-16,-1,1,7,18,15],
    [1,-12,-2,6,-2,-14,-5,-1,8,22,38],
    [1,-15,-13,0,-6,0,-9,-9,5,22,24],
    [-9,-3,-20,-10,-13,7,4,-6,-7,3,27],
    [-18,-15,-27,-25,-2,7,-1,6,-1,-5,-2]
  ]},
  ZA:{pitch:240,originX:6,originZ:6,rows:[
    [8,17,28,44,56,57,43,27,20,5,-8],
    [18,22,33,46,51,42,34,20,4,-4,-22],
    [31,35,41,48,41,27,20,18,4,-12,-30],
    [35,42,47,43,29,9,1,4,6,-11,-30],
    [28,38,46,45,29,10,-10,-15,-9,-15,-40],
    [14,24,37,35,26,13,-6,-25,-26,-27,-49],
    [2,16,33,27,5,6,-3,-22,-43,-44,-53],
    [11,22,38,29,0,-9,-8,-28,-53,-60,-55],
    [17,24,41,39,8,-20,-38,-46,-60,-51,-43],
    [10,8,26,47,15,-11,-26,-46,-63,-53,-38],
    [-2,-10,4,30,23,-1,-21,-45,-68,-51,-36],
    [-16,-22,-17,11,19,-3,-22,-47,-69,-54,-38],
    [-24,-34,-33,-13,-2,-18,-31,-49,-70,-59,-47]
  ]},
  US:{pitch:240,originX:10,originZ:6,rows:[
    [18,23,22,23,19,23,20,18,16,15,19,21,22,17],
    [23,27,25,24,25,26,23,23,22,20,24,26,26,24],
    [16,27,26,24,27,16,26,26,25,23,27,32,30,29],
    [12,12,15,17,14,10,25,22,28,27,31,33,33,29],
    [4,3,9,7,3,11,13,16,21,22,31,27,28,29],
    [-2,0,4,1,0,6,6,8,10,13,15,12,18,12],
    [-7,-5,3,-3,-2,3,2,4,6,7,-1,8,6,4],
    [-4,-9,-9,-7,-2,4,-3,1,7,0,-1,3,1,10],
    [-5,-10,-10,-3,-4,-1,-4,-3,2,-2,-2,-1,-3,7],
    [-9,-9,-11,-11,-11,-9,-8,-8,-9,-8,-8,-7,-6,0],
    [-14,-14,-12,-12,-9,-10,-9,-10,-9,-8,-8,-7,-7,0],
    [-14,-13,-12,-11,-8,-10,-9,-9,-7,-7,-7,-4,-7,-6]
  ]},
  ES:{pitch:240,originX:3,originZ:7,rows:[
    [-41,-43,-40,-20,-27,-32,-37,-37,-39,-38],
    [-40,-41,-37,-27,-9,-23,-34,-35,-36,-36],
    [-37,-38,-34,-18,0,-16,-29,-35,-34,-37],
    [-35,-38,-34,-18,1,-9,-25,-31,-32,-33],
    [-31,-36,-30,-8,7,-2,-20,-28,-29,-29],
    [-31,-32,-29,-6,12,4,-8,-23,-25,-29],
    [-31,-28,-16,0,9,18,2,-12,-24,-27],
    [-30,-25,-9,1,4,22,8,-7,-22,-26],
    [-28,-23,-14,1,14,29,2,-13,-18,-20],
    [-25,-21,-13,4,9,25,-3,3,-12,-20],
    [-24,-20,-14,7,14,18,3,12,-5,-16],
    [-21,-18,-12,8,24,18,14,29,8,-11],
    [-16,-14,-11,0,13,30,24,36,14,-2]
  ]},
  DE:{pitch:240,originX:5,originZ:9,rows:[
    [5,-54,-73,-97,-111,-114,-112,-119,-103,-138,-96],
    [-2,-29,-64,-103,-88,-86,-84,-98,-96,-128,-84],
    [-3,-37,-78,-88,-52,-62,-64,-71,-97,-113,-74],
    [-13,-19,-75,-69,-53,-55,-48,-49,-61,-59,-75],
    [-13,-11,-61,-50,-39,-28,-21,-48,-41,-48,-64],
    [-26,-11,-38,-40,-25,-18,-22,-34,-40,-41,-51],
    [-36,-14,-8,-27,-21,-13,-15,-35,-34,-44,-66],
    [-61,-22,-26,-23,-13,-8,-12,-37,-33,-38,-45],
    [-67,-53,-39,-19,-14,-1,-25,-38,-42,-41,-53],
    [-63,-53,-29,2,-5,0,-19,-25,-6,-25,-74],
    [-73,-62,-39,-14,-10,0,-1,-5,-38,-49,-84],
    [-65,-68,-56,-25,-19,-8,-5,-44,-38,-62,-60],
    [-57,-53,-61,-49,-20,-26,-19,-38,-57,-84,-113],
    [-62,-73,-75,-23,-42,-36,-23,-9,-43,-66,-91],
    [-82,-90,-54,-26,-8,-32,-16,20,-24,-55,-73]
  ]},
  US5:{pitch:100,originX:7,originZ:11,rows:[
    [-67,-63,-60,-57,-53,-48,-43,-38,-38,-45,-58,-64,-70,-74,-78,-86,-97,-107,-92,-88,-86,-85,-90],
    [-61,-57,-55,-48,-44,-40,-35,-27,-28,-37,-50,-56,-62,-68,-70,-79,-89,-97,-90,-86,-85,-83,-84],
    [-52,-48,-44,-41,-35,-30,-25,-24,-27,-35,-45,-52,-58,-63,-66,-72,-83,-92,-87,-83,-85,-83,-80],
    [-43,-42,-37,-33,-32,-26,-20,-19,-23,-31,-39,-48,-53,-57,-62,-67,-78,-81,-90,-79,-82,-81,-85],
    [-43,-37,-30,-24,-22,-20,-15,-17,-21,-27,-34,-43,-48,-52,-59,-65,-70,-85,-81,-74,-74,-84,-84],
    [-41,-34,-29,-22,-19,-17,-13,-16,-19,-26,-32,-39,-44,-49,-59,-59,-76,-71,-65,-60,-60,-63,-67],
    [-37,-32,-28,-21,-18,-15,-12,-14,-19,-24,-29,-35,-42,-49,-50,-53,-74,-55,-41,-34,-34,-41,-53],
    [-33,-29,-23,-18,-13,-12,-11,-10,-16,-21,-25,-36,-40,-40,-44,-52,-57,-36,-25,-22,-24,-31,-43],
    [-29,-24,-19,-15,-7,-8,-7,-9,-13,-18,-22,-28,-35,-33,-41,-48,-56,-33,-25,-25,-26,-31,-39],
    [-25,-21,-16,-10,-6,-5,-5,-5,-7,-10,-16,-20,-24,-28,-37,-42,-52,-33,-26,-25,-25,-29,-36],
    [-21,-17,-14,-11,-6,-5,-2,-2,-4,-6,-9,-9,-10,-20,-30,-37,-44,-32,-24,-22,-21,-25,-32],
    [-16,-14,-10,-8,-5,-4,1,0,-3,-4,-4,-3,-3,-9,-22,-26,-30,-27,-24,-19,-19,-22,-28],
    [-8,-9,-10,-5,-1,-2,0,1,0,-1,-2,0,-1,-4,-12,-19,-20,-20,-19,-18,-18,-20,-26],
    [-2,-5,-4,0,4,2,1,2,3,2,1,1,3,-1,-5,-9,-11,-15,-17,-17,-16,-19,-26],
    [3,2,1,3,8,7,7,4,4,4,4,3,3,2,-1,-4,-5,-9,-12,-13,-13,-17,-24],
    [14,9,6,7,10,8,8,6,5,5,5,5,6,4,2,1,0,-2,-7,-7,-13,-17,-22],
    [23,16,14,14,14,12,6,2,2,4,3,3,6,6,5,4,4,2,-2,-6,-11,-16,-21],
    [27,20,19,19,20,15,9,5,-2,-2,0,2,6,8,7,6,8,5,4,-2,-8,-16,-20],
    [32,25,23,20,21,17,11,7,-1,-5,-4,2,5,8,10,10,8,6,5,1,-4,-13,-18],
    [36,31,28,22,19,16,13,6,-2,-7,-4,2,7,10,13,12,11,8,6,4,-2,-9,-17],
    [39,37,33,23,22,20,15,7,0,-9,-8,-1,5,12,15,16,14,12,9,5,-1,-7,-17],
    [39,36,32,22,23,23,15,10,-2,-7,-21,-5,4,10,15,16,14,13,10,6,1,-6,-14],
    [40,37,28,23,18,19,15,8,2,-11,-26,-10,1,8,14,17,15,15,11,6,1,-5,-14],
    [43,39,30,22,9,12,11,7,-3,-13,-25,-18,-6,8,14,18,16,15,11,6,0,-8,-16],
    [42,39,33,22,9,6,5,2,-3,-15,-28,-22,-6,7,15,20,17,15,11,6,-1,-7,-15],
    [37,33,29,21,11,-5,0,-2,-9,-17,-27,-26,-9,4,13,17,16,13,9,6,-1,-8,-15],
    [31,28,24,18,9,-5,-7,-6,-13,-20,-31,-31,-17,-1,7,12,11,9,6,3,-2,-8,-14],
    [25,23,17,11,3,-3,-20,-11,-15,-23,-37,-38,-22,-7,2,7,5,3,2,0,-2,-6,-10],
    [18,19,14,5,-4,-10,-27,-22,-21,-28,-37,-45,-28,-11,-3,-1,-1,-2,-4,-3,-2,-8,-10],
    [10,13,10,2,-10,-18,-35,-29,-28,-32,-41,-55,-33,-17,-9,-10,-9,-10,-13,-9,-8,-13,-13],
    [-2,5,3,-4,-13,-24,-40,-37,-36,-39,-44,-61,-39,-28,-19,-20,-18,-17,-22,-18,-17,-21,-17],
    [-17,-8,-8,-13,-23,-30,-40,-42,-43,-48,-55,-58,-41,-32,-28,-29,-28,-28,-31,-29,-28,-29,-24],
    [-31,-27,-21,-24,-36,-42,-49,-53,-54,-57,-65,-58,-46,-38,-39,-42,-40,-39,-39,-40,-36,-37,-36]
  ]},
  AT:{rows:spielbergSlopes,pitch:300,originX:3,originZ:6},
  BE:{rows:ardennesSlopes,pitch:350,originX:6,originZ:3},
  IT3:{rows:mugelloSlopes,pitch:250,originX:5,originZ:5},
  PT:{rows:algarveSlopes,pitch:250,originX:3,originZ:5}
}

const forestSurveys={
  NL:{pitch:80,originX:4,originZ:11,rows:[
    '030124811041000000000','030024711000000001220','000001073220000001000','000052033100000002001',
    '000054007200100000000','010041001662542340100','010000004311459810100','000000501024000640100',
    '000000013000000100000','001010000000000542000','000000000000052997000','022000000171040799200',
    '002000000032233326100','013000001311000122104','011000004102000012535','000001206531000300341',
    '000002205312002113324','000000013005014745235','000000014141288910022','000000022023896430101',
    '000100012657862002604','011000002647700002334','002210182214401102100'
  ],grass:[
    '469874188957877978999','569965288999979987779','489988926779879998999','599947956898689997998',
    '699934982799689999999','489948997337447659899','489522895367530189899','799412498634872258889',
    '585224976977775598998','573212899957867347999','551203653735847002999','531105257602946200799',
    '330210126662745613778','420330364280799854785','464360073711986942263','402284470114876697548',
    '303247541423995886434','344025576854765251020','344012345754201030002','301021114013000000000',
    '201263200002110000001','301122200000100000000','413101001010000000000'
  ]},
  US9:{pitch:70,originX:20,originZ:14,rows:[
    '434807989982002950000000057046','566969496110059800000000282012','124982668560039920000000510026','489750588585168800000000371222',
    '889144696386288100000000130012','338054053486046300000000003000','739476310410031300000000011100','103256202210000100000000005110',
    '140000026400000000000000023020','680000100000000000000000000474','200005502000000000000101389879','100039500000000000000101354599',
    '300596500000000000000001000029','007850330120000000000220000029','000120791000000000000150020016','001003993000000000000052310000',
    '013004990100000000000020000035','000000440610000000000000000001','000000029843473000000071021140','000000012357331000001661000211',
    '300000010037600000003888657985','510100034028920000001986999993','242000000399800000002977999889','000000000398200000040579997789',
    '000000000681000000063049999999','000000000730000000001517999999','000000000000000000001169999995','000000000000000000105899999879'
  ],shrubs:[
    '000062000000100000000000000000','101010503500000000000000000001','675007330100000000000000110000','010007411100000000000000110000',
    '000143203600000200000000041000','000343645510000000000000026001','000101674100000000000000038127','000013300000000000000000003877',
    '000015000000000000000000000000','000000000000000000000000000000','000000000000000000000000000000','000000000000000000000000000000',
    '000000000000000000000000000000','000006410000000000000000000000','000029200000000000000000000000','000036001000000000000000000000',
    '000001008300000000000000000000','000000008200000000000000000000','000000000110000000000000000000','000000010630000000000000000000',
    '000000000410000000000000000000','000000002700000000000000000000','000000008600000000000000000000','000000018600000000000000000000',
    '000000001100000000000000000000','000000003000000000000000000000','000000000000000000000000000000','000000000000000100000000000000'
  ]},
  BR:{pitch:100,originX:11,originZ:8,rows:[
    '00100040000000200','00000000000100100','00230000030010021','00011000100000000',
    '10000031000000000','00005310000000000','00010000400000000','00010003100000001',
    '00010068000121311','01001372000101101','00000510000000001','00000110000012022',
    '00001000000246112','01000000001024005','00100000000111104','00000115310023169',
    '00020100000003274','00010001000024335','10020000300042253','50050000000031011'
  ]},
  MY:{pitch:100,originX:9,originZ:8,rows:[
    '9920152000010029999','9984200000311007999','9987700001242145999','9999711000200145799',
    '9999512000013899699','9998510000000399379','9994500000000033059','9940500000000000189',
    '9315210000000000289','5569810000000000189','1487100000000000199','4756000000000000099',
    '7588200000002540299','9659841000004400199','9973785000001057599','9999540000001699699',
    '9999478100047985699','3699779302836815699','3595976300487305799','8879888685891137999',
    '8999999999930369997'
  ]},
  FR2:{pitch:100,originX:10,originZ:16,rows:[
    '859999899998867921','758999989778979938','735863553299996889','989952440079996999','999962100049773999',
    '996440000003013998','996260000000004884','562140000010004598','640240000000007687','200074000000049877',
    '000084000000005899','333053200000004986','322028510000003999','410075700000002899','112492120000004899',
    '140051304000001999','120000400000000498','143001260110001439','051001000621000355','022103100212000330',
    '011001202001000016','102201403000000359','873001400040000488','884200341220000383','773000034000000390',
    '500000154001000073','100000121000000355','102130140000000243','100373020200000077','023010040221000044',
    '142096211398210174','033221101088540120','023100000499542110','400100031899515953','511200187997789999'
  ],shrubs:[
    '100000100000122047','000000010210020041','000005231300001010','000025310100002000','000034100000124000',
    '000210000001124001','000000000000044115','321000000000073201','310010000000022212','000000000000010022',
    '001001000000010000','001002000000000013','000230000000000000','000010000000000000','000000100000000100',
    '100004000000000000','000013000000000001','000001000000000000','000002010001000000','000000110000000000',
    '000000200000000000','512100300000000000','110201300000000000','100000001000000004','110000110000000001',
    '100000001000000013','100000101000000101','101000001100000000','210010022400000012','310100020100000145',
    '221200121100530215','142310112011412411','145321220000432343','241331331000432014','320322411002210000'
  ]},
  PT2:{pitch:100,originX:5,originZ:10,rows:[
    '0000006113779999','1100304820599997','1300431053899996','0000212799999994','0005589899999930',
    '0006312587899810','0004310145899912','0001720023899930','0003330029899961','0000000039799733',
    '5540000146689803','9970000005679973','2961300021699996','8563800020469996','3661710010458999',
    '2730510001768999','0151400005434999','0164530327526999','0366477107539999','6400436215213989',
    '6230238123326533','9541126027983100','9542011039995340'
  ]},
  JP:{pitch:100,originX:5,originZ:10,rows:[
    '222168910395451010000','003482434897894054000','002512056750131132010','256400147740000150088',
    '200002369930000020047','124232018400120200001','503011104000280232030','100001003000010000030',
    '504000215174100000277','620001215174300000198','714000006413000000164','843100003501100000011',
    '864000001720000000000','211000045632000000020','501200021273140374040','000025100001456555055',
    '468667963102261037300','977898210036731155000','586641010169958265594','598874220133265547899',
    '878202300765366965897','362552255789635489794','770792433598303699884','310881573656310697658',
    '104662264146430397999','100001884601183577799','005864277641068599899','003566122444364149899',
    '000002102014312138599','000012443000003412868','000000241001689523419'
  ],grass:[
    '000000000000200000117','000312100000100010002','000020102114010231012','011121002101010000000',
    '121500000001010000011','021401400000120000002','034530340001000000430','105430160000062002111',
    '233200000000021110001','120000000000001010001','000000010000000100011','000000000000000110000',
    '000000000003524110000','200000001102142401000','200100001012421002200','000010000144101111100',
    '000032004424003620000','023100283202001100100','412100020000030000000','401000002333210100000',
    '000001015223400001000','001030011000120000000','000000000001331000000','200000000013230100000',
    '310000001322300100000','000200004057712100000','000000000143110100000','000000000010002200000',
    '001100001252133760000','001000002563243211000','000010000222000020110'
  ],crops:[
    '677830199503248989862','813202465102006935882','977106620000016400100','830027701100019800000',
    '543187000000039500002','024341100000049400001','230001000000019730038','500000000000007972247',
    '201000000000007738611','000000000000002959800','000000000000178489801','000000000000399716920',
    '000000000001132878930','000000001002000384830','000000000001116621620','000000000000041200430',
    '000000000000000000000','000000000000000011000','000000000000000033000','000000000000000042000',
    '000000221010210032002','000000132010220000004','000000000000320000015','100000111000200000241',
    '100004732000200000000','617102112210000001200','564000001112110000100','585000137544312160000',
    '188200020011111002400','025373010101221067222','000010000003110012120'
  ]},
  IT2:{pitch:100,originX:14,originZ:17,rows:[
    '698601200000632244560','695776733001221233240','644577523411171442343','866597555711042253433',
    '797888634210133278414','999826652343955293456','984973566698948786668','699954614798776872264',
    '699605510069888997705','988913310499848860357','597799570499966831533','068988470599866720655',
    '758954177847727934666','867987455818868763644','655988468528510575758','437403728466000442112',
    '508503467257001775421','138101361154621655640','120200100215850544550','011002541308720270124',
    '210100185033595253011','131100433054773117201','041400200046883003410','041022220103151126831',
    '081002020041010299730','167102501757636338740','613501216972179527650','161140012664016747042',
    '677251224579831622033','669215044024101400036'
  ],grass:[
    '300220000001004000138','304201001001334300046','355300000000100003100','033400330000303225001',
    '102110010000254420460','000172105100033600110','015026422300041001100','200055342301022115300',
    '300394455920010000000','001086689500120137000','302210428500011003000','831010529400022016200',
    '241044312110061021000','132012520020011100000','143011521021473010000','450585141013930000000',
    '200382022541940000010','011210037235220000000','020001696454140020000','000016421381270010000',
    '000369500155400001000','211397320024215111200','846367422020015515400','754435436772746603100',
    '610101059858942000110','621100315242340000131','345000012027810001243','836400031235933002124',
    '212611303310163212002','120241855963677533012'
  ]},
  GB:{pitch:100,originX:5,originZ:8,rows:[
    '0007999961110000000000015200','3019999796100100000000001300','9669787899800210000010234200',
    '9998769999200000245223640000','0000002662000000001000000000','0000000000000000001200000000',
    '0000000000000000000000000000','0000000000000000000000100000','0011000000010000000002310000',
    '1400000000031000000000010000','2761000000021000000000000000','0299300000010000000000000025',
    '1035000000000000000000146399','0022000000000010000000566156','2000000000000000000011899999',
    '2100000000000002100000036554','3202000000011233100100000000','5310020000000000015972001014',
    '5510011100000023589995000000','0110010000000599999997010000','1000000000002999999999100010'
  ],crops:[
    '0000000000000599999999984699','0000000000000399999999997499','0000000000000048999989753499',
    '0000000000000000341565259899','0000000000100000000799999999','0000000000000001000599999999',
    '0000100000000000000089999998','0000000000000000000047665310','0000000000000000000000000000',
    '0000000000000000000000000000','0000000000000000000000000000','0000000000000000000000000000',
    '0000000000000000000000000000','0000000000000000000000000000','0001000000000000000000000000',
    '0001000000000000000000000000','0000017310022000000000300000','0000005540048821001000000000',
    '0000001300046510000000000000','0000000000035100000000000000','0000000100147000000000000000'
  ]},
  FR3:{pitch:100,originX:7,originZ:10,rows:[
    '0000000000000000000','0000000000000000000','0000000000000000000','0000000000000100000',
    '0020532000000410000','0030200000001000000','2030300000000000030','0020010000000000000',
    '0002000000000000000','0310010000000000000','0000001000000000000','0000001000000000000',
    '0000001000000000110','0000100000100000000','0020000000000000000','0032000000000000000',
    '0021000000000000000','0000000000000000000','0000000000000010000','0000000000053230000'
  ],crops:[
    '5520000000029999998','4000000000005999998','0000000000000699998','0000000000003597972',
    '0000000000241479600','0000000000142668700','0000000000012327205','1001000000000688823',
    '4221001010112699925','3101100030000299811','0100000011100258400','0110000001200028411',
    '0010000011011024103','0000000100013103484','0001000001032004898','0000000002443389995',
    '0000002101699999995','0000013002999999773','0000010001999989936','8031100002946769999'
  ]},
  US8:{pitch:60,originX:9,originZ:10,rows:[
    '950499950000000632','996999920000003960','999999500000106980','999999200001859992',
    '189997200006999924','776974000059999600','989995000066289202','999984000020003002',
    '999924000002410002','999703100004300000','999202140000000000','999302120000030000',
    '982503020000042000','710301010000000000','300000161000000000','000001130000000000',
    '000001700001000030','000005300034000080','000007001344100000','000005004999975610',
    '201003004359850233'
  ]},
  HU:{pitch:100,originX:5,originZ:9,rows:[
    '999999999975062002144','698999999997030002118','536599999997000016531','303785341993100038430',
    '267595000880000026000','059972000950172102000','049930000950281025100','049960000870320030100',
    '049960031482000012000','014630041795100014023','000330017999930024799','000320008899920049887',
    '000000006998620218100','000000003422000075000','000000000000000024000','000000000000000001000',
    '000003200022000000120','000022500112200000000','000021100000200000000','000004420112000101000',
    '000001000341332445546'
  ]},
  TR:{pitch:100,originX:15,originZ:16,rows:[
    '999999489999989999999','999888798999998998978','938153356899976899988','858100000135857999999',
    '899401000000046999999','022000000000000898989','775000000000310359989','971000100010011659899',
    '312000200020005679958','870000100000001487948','957400000000000194718','669400000000000012334',
    '923761000000001014507','923997100000000006989','715899430000000101707','746999632000000000968',
    '985468814000000000599','103238814301000000697','435586841351000000893','998538976322100000031',
    '999366422024400000000','997186621575610002000','996119875921321013101','995165876840684007530',
    '998228715922728505920','999913216822301831703','999941228420004754007'
  ]},
  ZA:{pitch:100,originX:11,originZ:11,rows:[
    '638400000002221024','646122000001341000','000300000000102530','000101000000012631',
    '204611342000001430','457610001000000210','377200000000100000','654100000000450000',
    '779302100000255000','269110000000102000','343220000000000310','598340000000000000',
    '898100000000000002','888310003200015314','588320003570079984','698500001121003972',
    '999700001222352398','999610006500042793','796510021000000482','389970310000000275',
    '058994320000000030','189995951015600061','599983988218920032','599998989972781010'
  ]},
  US:{pitch:100,originX:20,originZ:11,rows:[
    '00220035974568301390003100','00000044698157038960002230','00000048569006001210000000','00000025776131000000000000',
    '00000000000020000000000000','20000000000000000002000241','30000000000000000002100895','00000000000000000000000284',
    '00000000000000000000000184','01100000000000000000000052','00003100000000000000000161','00022020000000000000000000',
    '00010010000000000000000000','00000000001600000000000000','00000320002950000000000000','00000561001460000000000000',
    '00000596303431000000000004','01265699700001200000000004','04579999833553620001431000','07959779964558562038953300',
    '39933249889974309893000220','29940001148832007875011010'
  ]},
  ES:{pitch:100,originX:5,originZ:14,rows:[
    '40000001010000000','81120000010000001','50002000000410000','30001000240100100',
    '50024001001000100','60013040000000000','52053310000000000','50073000100002112',
    '40075002411031001','10085002000330001','00485000010110000','00502020000000002',
    '00703100000102001','00743000000003000','00662000000100001','00571000052000001',
    '00352000000100000','00104000000000020','00004000000014000','00305311000003001',
    '00458820002021020','00345300000030254','00482100010030013','02550000000101100',
    '00130000012000001'
  ]},
  PT:{pitch:100,originX:5,originZ:10,rows:[
    '11565500000000000473','16674000301000000213','30012000015100039124','36000000003203683210',
    '71100000000128745404','30000000000216996764','00000000000159977785','00000000000399983752',
    '00000000001698770332','00000000006833343245','00000000008821266600','00000000001213011100',
    '00000000001030131000','00000000000017649620','00000000000063075476','00000000001480699976',
    '51000000000742743456','85000000004825500014','72000000047304310032','37400003182002100000',
    '58812000169984000000'
  ],shrubs:[
    '01223221010000049323','00224011222000065422','14253000223000650333','01100000001001316100',
    '10230000000141254422','00011000000040003234','00000000000110022214','00000000000100016243',
    '00000000000201229310','00000000001155645750','00000000001176533353','00000000000354212400',
    '01000000000564310200','00000000000172340100','00000000000016924520','00000000000019300022',
    '34200000000157145543','13200000002174101163','27400200012695511033','62300400107996342121',
    '41000630630015530100'
  ]},
  IT3:{pitch:100,originX:10,originZ:11,rows:[
    '7202996993479959972051','3731999894328987940012','0303899997305991766026','0110284477006990476017',
    '0650351056009792499405','0261125006104598399462','2651202002000169198026','1732400003100088184202',
    '1730613000000046178500','0250636100000266997300','6311617000000199992000','6104428001200079981005',
    '1152401100100059970047','4170750000000039951016','3164333100000128750018','2389463100000439840105',
    '6489693100000646800634','7773963200000442000454','0475672500000166113451','1003184000112252302300',
    '3000054100126243002610','0011034140006556001660','0211510060002698811750','0120466200000312216320'
  ],crops:[
    '2067000000000000003301','6044000000000000049800','9510000000000000003930','9630000000000000000310',
    '9200000000000000000000','9301100000000000000500','6004300000000000201971','8004300000000000405797',
    '8007300000000000101499','9229300000000000001699','1014100000000000007999','2553000000000000017994',
    '4820000000000000028850','2510000010000000008970','0200340000000000209980','0200010000000000159793',
    '0000000000000000199364','0100000000000000499545','0100000000000000386547','0065300000000000294698',
    '0007400000000001496279','0000003400020003998319','0000019935695201188219','0000023799799687283649'
  ]},
  AT:{pitch:100,originX:6,originZ:14,rows:[
    '0000000026865548746999','0000000200200035028999','0000000100003330006999','0000000012131020018999',
    '0001000111300410049999','1101010100237388789999','0000000027989895599999','0000000589799963199999',
    '0000012179998400299999','0000010574210000599999','0000000000000000588997','0000000000010000499999',
    '0000110100110001299999','0000000000000000699999','0000000000000020599999','0000300015410002699999',
    '0048920177950039999999','0119970076986799999999','1108980051891122789999','4237994107600000699987',
    '7559999999620000799999','0314799999950000799999','0000022346894000148999','1001000000021000000999'
  ],grass:[
    '1003237983134451253000','2023368584699964971000','2002426683776659993000','1100157877867752670000',
    '1110164154589489850000','4211540498762610210000','5322503762010104300000','2262655200200032600000',
    '6884263720001423700000','0233384300255587400000','1011572255322887401002','1131671254674978400000',
    '7176240001437887700000','2166310011328677200000','3245120014237769400000','3756200460244997300000',
    '5821002621011960000000','4780003611002200000000','3790001507104677210000','1352000101391778300012',
    '0010000000362999200000','7684100000045998100000','9968951223106997751000','6377830433447998999000'
  ],crops:[
    '4996762000000000000000','4976631015100000000000','5997560016220000000000','5899540000001200000000',
    '6886321000010000000000','4660330000000000000000','4675494000000000000000','7736344000000000000000',
    '3115720000000000000000','9766600000000000000000','8987400001100100000000','8858200100000000000000',
    '2412000000120000000000','7733630100001000000000','6300400000012000000000','5121000010010000000000',
    '4000000100000000000000','2000001000000000000000','2000000000004200000000','0000000000008201000000',
    '0000000000007000000000','1000000000004001000000','0031036530000001000000','2611169566431001000000'
  ]},
  BE:{pitch:125,originX:12,originZ:5,rows:[
    '99999101067579867999789','99995000099379637999989','98410000029766859999898','72000013786417999999999',
    '99843069879403993275899','99999898799500780696999','99998999999500120742999','98998989999601016757999',
    '89999359999611248799986','99774269899476649999998','98994499999456678999999','87847899999358878999998',
    '44899997997169988869999','98799987853899978988899','99998301774269779999958','98631248812539589999998',
    '22783023279759698999989','69992068799879799899986','98952769999588688997320','99724102896292896513420',
    '99663005961233210112420','98100112310403000030311','98210100226954000353001','95202100138132203442130',
    '61021000231026026140140'
  ]},
  DE3:{pitch:100,originX:6,originZ:10,rows:[
    '44358499999999999999999','53788599999999999999999','87668699999999999999999','16986799999999999999996',
    '00485899999789989999999','00033899941049999999999','00043874000049999999999','11283710000049999999999',
    '23993800000007999799999','68993600000001598989999','38994500000000004555689','79994300000000000000005',
    '79993000000000000012458','78954000000024640049999','68974301026899986799999','42365799999999999999999',
    '54163799999999999999999','24373599999999999999999','16582399999999999999999','17996299999999999999999',
    '23879499999999999999999','29979614968999999999999'
  ]},
  IT:{pitch:100,originX:5,originZ:17,rows:[
    '0123103650006410479346','1323602043317402469576','2512400044638248888883','0131410000236599587301',
    '0564301002788999566403','0346646689999999456501','5299978999999996647500','2269969999999997967500',
    '1218499999999752189500','0156669996389875496200','1247428999888977799100','1348928979988888699200',
    '2326949989998665698302','1356429939998756677224','1789949949999798798691','5989749969998846781985',
    '7999812369999644750772','4899602146676566550351','4699410010137567563773','5239500000138546338432',
    '6129820355559858503333','1879926699997406953344','0769629921146435961557','7979445430037814877312',
    '7768744321058533438646','2245988359997302754998','0058689999999585670797','1089799999996994353987',
    '2155999999995685049874','2377623441399797159344','6766200000066156294054','6399500025270411750260'
  ]},
  DE:{pitch:100,originX:11,originZ:17,rows:[
    '99997798769999959959999','99998984304969759999899','99999883404319689999999','99996555402029899999999',
    '99999867504479999999998','99999897301469999999965','99999875110279796647899','99999927000066340122999',
    '99999999730032532415999','99999849442000056158999','99999999213000045699997','99999996000000044699996',
    '99999993100000146799999','46718998100000041499999','00018999820001032799966','03699999710000038996358',
    '54753899930000288899999','65002899950003579999999','94002899730003899999999','82812579660004189999999',
    '82643869200001399999999','93134895000127899999999','98646410313412999999999','99402026933251899999996',
    '99510299932435699999996','99632699952810369999999','99916699998610139574899','99858998998211016870059',
    '99689841960232026991059','96964200792301038887517'
  ],grass:[
    '00000300000000030040000','00000013000010220000000','00000113000210310000000','00003422101110000000000',
    '00000132001110000000001','00000100001000000000012','00000124030000200001000','00000071132000504110000',
    '00000000043000101350000','00000140023111103720000','00000000012000104300002','00000001010000005300002',
    '00000003010000013200000','53210001100000428500000','84000000000003607200033','32000000000003201003641',
    '44246100000005201100000','34997100000001420000000','05997100210001100000000','17187410200024710000000',
    '17146120840002500000000','06865103930000000000000','01353589670440000000000','00067974062720100000003',
    '00389700065450000000003','00445300045183100000000','00053300000282400425100','00021001001687951129940',
    '00310157039667950008940','03010799207498510012483'
  ]},
  US5:{pitch:60,originX:7,originZ:13,rows:[
    '0021000000000000000000025441','0000000000000000000004997930','0420000010000000000677999911','0000000000000000008999999999',
    '0000000000000000059999999999','9620020000000000599999999999','9936791210000010899999999999','9988980000000003998999999999',
    '4947980300000227998999999644','0887840200000004697999998000','0018700000000000088999999000','2388800000000000077999999210',
    '0000000000000021056999999320','1000000000000000017998986500','6220000000000000003271550400','6991000000000000000013230200',
    '4993100000000000000000000200','2344000140000000000000000700','0001010020000100000001210800','0001021000000000000048600600',
    '0002000000100000000049854636','0006220000000000000139998139','3123200000200000003029991039','1000000000110000003029980025',
    '3000000000000000000009970032','6003420000000000001008410000','5046950000002100000008400210','2069981000002400000006700100',
    '3039694000004550000006810600','3429392000003620000007989700','2819982000004980000009999601','2946870000014994000009999600',
    '4960003000018999610007999600','4880000002104999996204999600','9992000001202999999204999600','8998000000003999999704999800',
    '8399300000224999999904999920','9799700004999999998201542200','9999930004999998886831000000','9799993004999999999995100000',
    '9999996006999999999994767882','9999997028999999999988999991','9999998066999999999949999980','9999998056899999999969999951'
  ],grass:[
    '1863000477400024288788544368','0640001669643696875884001058','0275566778789995996201000057','5776864698989994982000000000',
    '8699988797869993840000000000','0374777849979993400000000000','0062104228959984100000000000','0011012001421795002000000000',
    '5062024079858482002000000445','7131234099969974302000000899','9981297123118889912000000799','7611193000004779823000000589',
    '8999992000007466823000000059','7999960000000272751001003299','2889990000010387886714449699','2008994201220147997972359688',
    '4007898000000089899987898799','6665997110000248598989999389','8998978221000489999898778389','7998967245600049999960197379',
    '6996896158222228999960055263','8993889899999899999860000470','6876689798799999996970002040','8999997889899978996990003043',
    '8899999999968869999991002367','3896689950488999998892352824','4963049984766858999782484766','5910029998898446998364172810',
    '2960204999995248998264082424','4660607999994276999554022156','7280016999994026699870000203','7041029999983006599962000135',
    '5037886998970000268483000247','6029899998773000000335000284','0008999998497000000696000256','0003989986895000000296000088',
    '0400698999965000000086000048','0300399996001000000687234666','0000079894000000002289778899','0100016896000000101003679757',
    '0200004984000000000005344426','0000002981000000000003000006','0000002921000000000030000008','0000001926000000000040000027'
  ],crops:[
    '8005999502699966721000100000','9358998300244200001000000001','9102320000000000002000000020','1021000000000000010000000000',
    '0300000000000000000000000000','0006200010000000000000000000','0000000000000000000000000000','0000000000000000000000000000',
    '0000000000000000000000000000','2000000000000000000000000000','0000000000000000000000000000','0000000000000000000000000000',
    '0000000000000000000000000000','0000000000000000000000000000','0000000000000000000000000000','0000000000000000000000310001',
    '0000000000000000000000000000','0000000000000000000000000000','0000000000000000000000001000','0000000000000000000000002000',
    '0000100000000000000000000000','0000000000000000000000000200','0000000000000000000000004930','0000000000000000000000006940',
    '0000000000000000000000007610','0000000000000000000000026075','0000000000000000000000015023','1000000001100000000000027189',
    '3000000000000000000000006075','2000000000000000000000000034','0000000000000000000000000096','0000000000000000000000000064',
    '0000000000000000000000000052','0000000000120000000000000025','0000000000000000000000000043','0000000000000000000000000011',
    '0000000000000000000000000030','0000000000000000000000000022','0000000000000000000000221000','0000000000000000000000220242',
    '0000000000000000000000120110','0000000000000000000000000000','0000000000000000000000000000','0000000000000000000000000002'
  ]}
}

const woodlandMargins={
  BE:{seed:385421,grass:0x9fba68,leaf:0x688648,base:17,growth:11},
  DE3:{seed:427753,grass:0xc1bd79,leaf:0x859449,base:13,growth:10}
}

const landUseSamplers=new WeakMap()
export function landUse(track,category){
  const survey=forestSurveys[track.id]
  if(!survey?.[category])return
  const source=survey[category],cached=landUseSamplers.get(source)
  if(cached)return cached
  const {pitch,originX,originZ}=survey,rows=source.map(row=>Float32Array.from(row,value=>Number(value)/9))
  const sample=(east,south,natural)=>{
    const across=east/pitch+originX,along=south/pitch+originZ
    const inset=Math.min(across,along,rows[0].length-1-across,rows.length-1-along)
    if(inset<-1.5)return natural
    return T.MathUtils.lerp(natural,meadowHeight(rows,across,along),smooth(-1.5,.45,inset))
  }
  landUseSamplers.set(source,sample)
  return sample
}

function meadowHeight(rows,across,along){
  const lastColumn=rows[0].length-1,lastRow=rows.length-1
  const column=T.MathUtils.clamp(Math.floor(across),0,lastColumn-1)
  const row=T.MathUtils.clamp(Math.floor(along),0,lastRow-1)
  const horizontal=T.MathUtils.clamp(across-column,0,1),vertical=T.MathUtils.clamp(along-row,0,1)
  const near=T.MathUtils.lerp(rows[row][column],rows[row][column+1],horizontal)
  const far=T.MathUtils.lerp(rows[row+1][column],rows[row+1][column+1],horizontal)
  return T.MathUtils.lerp(near,far,vertical)
}

function nurburgSite(path){
  const station=path.track.landmarks.find(mark=>mark.name==='Antoniusbuche').distance-380
  const point=path.get(Math.round(station/path.step))
  const east=point.x+point.rx*295,south=point.z+point.rz*295
  const cosine=Math.cos(.48-point.yaw),sine=Math.sin(.48-point.yaw)
  const radius=(across,along)=>{
    const horizontal=across-east,vertical=along-south
    return Math.hypot((horizontal*cosine-vertical*sine)/1.11,(horizontal*sine+vertical*cosine)/.88)
  }
  const laneDistance=(across,along)=>{
    const horizontal=across-point.x,vertical=along-point.z
    const side=horizontal*point.rx+vertical*point.rz,depth=vertical*point.rx-horizontal*point.rz
    return Math.max(Math.abs(depth)-350,Math.abs(side-villageCurve(depth)))
  }
  return {point,east,south,radius,laneDistance}
}

function villageCurve(depth){
  return 135+Math.sin(depth*.016)*12+Math.max(0,Math.abs(depth)-106)*.49
}

function villageLane(material,point){
  const previous=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>`${key}-village-lane`
  material.onBeforeCompile=shader=>{
    previous.call(material,shader)
    shader.uniforms.villageAxis={value:new T.Vector4(point.x,point.z,point.rx,point.rz)}
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      uniform vec4 villageAxis;
      varying vec2 villagePatch;`).replace('#include <begin_vertex>',`#include <begin_vertex>
      vec2 laneRelative=position.xz-villageAxis.xy;
      villagePatch=vec2(dot(laneRelative,villageAxis.zw),dot(laneRelative,vec2(-villageAxis.w,villageAxis.z)));`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec2 villagePatch;`).replace('#include <color_fragment>',`#include <color_fragment>
      float laneDepth=abs(villagePatch.y);
      float lanePixel=clamp(fwidth(villagePatch.x)+fwidth(villagePatch.y),.16,3.);
      if(laneDepth<350.&&villagePatch.x>87.&&villagePatch.x<315.){
        float laneDistance=abs(villagePatch.x-135.-sin(villagePatch.y*.016)*12.-max(0.,laneDepth-106.)*.49);
        float laneStrength=1.-smoothstep(315.,350.,laneDepth);
        float paving=1.-smoothstep(3.1-lanePixel,3.1+lanePixel,laneDistance);
        float verge=1.-smoothstep(3.8-lanePixel,4.5+lanePixel,laneDistance);
        vec3 laneColor=mix(diffuseColor.rgb,vec3(.19,.172,.139),.78*verge);
        laneColor=mix(laneColor,vec3(.072,.078,.086),paving);
        diffuseColor.rgb=mix(diffuseColor.rgb,laneColor,laneStrength);
      }`)
  }
}

function nurburgVillage(land,settings){
  const {castle,clearance,footing,groundAt,shadeGrove}=land
  const {point}=castle,random=generator(67318),detailed=settings.quality>.8
  const vertices=[],colors=[],indices=[],paint=new T.Color(),houses=[]
  const local=(side,depth)=>[point.x+point.rx*side-point.rz*depth,point.z+point.rz*side+point.rx*depth]
  function face(tone,...corners){
    const first=vertices.length/3
    paint.setHex(tone)
    for(const corner of corners){vertices.push(...corner);colors.push(paint.r,paint.g,paint.b)}
    for(let index=2;index<corners.length;index++)indices.push(first,first+index-1,first+index)
  }
  for(let depth=-335;depth<=327;depth+=16+random()*10){
    const bend=villageCurve(depth),yaw=point.yaw-Math.atan((villageCurve(depth+2)-villageCurve(depth-2))/4)
    for(const side of [-1,1]){
      if(random()<.16)continue
      const [east,south]=local(bend+side*(13+random()*5),depth)
      if(clearance(east,south)<94**2||castle.radius(east,south)<171)continue
      if(houses.some(([otherEast,otherSouth])=>Math.hypot(otherEast-east,otherSouth-south)<18))continue
      const angle=-yaw+(random()-.5)*.31,cosine=Math.cos(angle),sine=Math.sin(angle)
      const width=4.2+random()*1.53,length=5+random()*2.33,level=groundAt(east,south)
      const base=footing(east,south,width*2,length*2,angle)
      if(level-base>4.7)continue
      const floors=random()<.27?1:2,eaves=level+1+floors*2.93,peak=eaves+width*(.56+random()*.36)
      const roof=random()<.27?0x7e4a3d:random()<.6?0x46505c:0x393e44
      const lime=random()<.44?0xd6d0bf:random()<.38?0xccb68c:0xb7b1a7
      const corner=(edge,up,along)=>[east+cosine*edge+sine*along,up,south-sine*edge+cosine*along]
      function wall(edge,start,end,bottom,top,tone){
        face(tone,corner(edge,bottom,start),corner(edge,bottom,end),corner(edge,top,end),corner(edge,top,start))
      }
      for(const sign of [-1,1]){
        const edge=width*sign,end=length*sign
        wall(edge,-length,length,base,level+.44,0x77736b)
        wall(edge,-length,length,level+.44,eaves,lime)
        face(lime,corner(-width,base,end),corner(width,base,end),corner(width,eaves,end),corner(-width,eaves,end))
        face(lime,corner(-width,eaves,end),corner(width,eaves,end),corner(0,peak,end))
        face(roof,corner(edge*1.09,eaves-.26,-length-.46),corner(0,peak,-length-.46),corner(0,peak,length+.46),corner(edge*1.09,eaves-.26,length+.46))
        if(!detailed)continue
        for(let floor=0;floor<floors;floor++){
          const sill=level+1.2+floor*2.93
          for(const bay of [-.63,0,.63]){
            const door=bay===0&&floor===0&&sign===-side
            wall(edge+sign*.045,length*bay-.68,length*bay+.68,door?level-.1:sill,sill+1.49,door?0x554332:0x3a4953)
          }
          const front=end+sign*.055
          for(const offset of [-2,2])face(0x40515e,corner(offset-.65,sill,front),corner(offset+.65,sill,front),corner(offset+.65,sill+1.48,front),corner(offset-.65,sill+1.48,front))
        }
        wall(.84+sign*.42,1.65,2.48,peak-1.7,peak+1.4,0x8b7164)
        const shaft=2.065+sign*.415
        face(0x8b7164,corner(.42,peak-1.7,shaft),corner(1.26,peak-1.7,shaft),corner(1.26,peak+1.4,shaft),corner(.42,peak+1.4,shaft))
      }
      if(detailed)face(0x403835,corner(.42,peak+1.4,1.65),corner(1.26,peak+1.4,1.65),corner(1.26,peak+1.4,2.48),corner(.42,peak+1.4,2.48))
      shadeGrove(east,south,length*2.2,eaves-level)
      houses.push([east,south,cosine,sine,width+2,length+2])
    }
  }
  if(!houses.length)return
  land.footprints=houses
  const village=geometry(vertices,colors,indices)
  village.computeVertexNormals()
  const material=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true})
  land.group(castle.east,castle.south).add(new T.Mesh(village,material))
}

function eifelForest(path){
  const coverage={
    Nordkehre:'00028999',Hatzenbach:'99999999',Hocheichen:'89995799','Quiddelbacher Höhe':'33356768',
    Flugplatz:'73079997',Schwedenkreuz:'34509998',Aremberg:'72009999',Fuchsröhre:'69859999',
    'Adenauer Forst':'99986897',Metzgesfeld:'99840699',Kallenhard:'89999999',Wehrseifen:'11479992',
    Breidscheid:'72421356','Ex-Mühle':'99948688','Lauda-Links':'99969899',Bergwerk:'99879899',
    Kesselchen:'99999999',Mutkurve:'99999999',Klostertal:'99999889',Karussell:'79999999',
    'Hohe Acht':'88999999',Wippermann:'99999999',Brünnchen:'11158999',Eiskurve:'99989999',
    'Pflanzgarten I':'31029999','Pflanzgarten II':'44799998',Schwalbenschwanz:'98119999','Kleines Karussell':'33128999',
    Galgenkopf:'99999999','Döttinger Höhe':'00000359',Antoniusbuche:'04933021',Tiergarten:'99851137',Hohenrain:'82001379'
  }
  const anchors=path.track.landmarks.filter(mark=>coverage[mark.name])
  const straight=anchors.findIndex(mark=>mark.name==='Antoniusbuche')
  if(straight>0){
    const distance=T.MathUtils.lerp(anchors[straight-1].distance,anchors[straight].distance,.52)
    anchors.splice(straight,0,{distance,name:'Döttinger Höhe'})
  }
  anchors.unshift({...anchors.at(-1),distance:anchors.at(-1).distance-path.track.length})
  anchors.push({...anchors[1],distance:anchors[1].distance+path.track.length})
  const profiles=new Float32Array(path.points.length*8)
  let upper=1
  for(let index=0;index<path.points.length;index++){
    const station=index*path.step
    while(station>=anchors[upper].distance)upper++
    const start=anchors[upper-1],end=anchors[upper],blend=smooth(start.distance,end.distance,station)
    for(let zone=0;zone<8;zone++){
      profiles[index*8+zone]=T.MathUtils.lerp(Number(coverage[start.name][zone]),Number(coverage[end.name][zone]),blend)/9
    }
  }
  return (index,side,distance,rough,natural)=>{
    if(distance>545)return natural
    const lateral=T.MathUtils.clamp(Math.abs(side)/100-1,0,3)
    const inner=Math.min(2,Math.floor(lateral)),direction=side<0?-1:1
    const cell=index*8+(side<0?3:4)+direction*inner
    const density=T.MathUtils.lerp(profiles[cell],profiles[cell+direction],lateral-inner)
    const weight=.78*(1-smooth(365,545,distance))*smooth(.3,.77,Math.abs(side)/Math.max(1,distance))
    return T.MathUtils.lerp(natural,.061+.69*density+(rough-.5)*.19,weight)
  }
}

function eifelSlopes(path,box){
  const sections={
    Nordkehre:[-16,-6,-8,0,-30,-66,-40],
    Hatzenbach:[-15,-5,-24,0,7,-23,-25],
    Flugplatz:[-27,8,17,0,-30,-81,-106],
    Schwedenkreuz:[-24,-12,1,0,7,-1,-52],
    Fuchsröhre:[-43,-23,14,0,-5,-29,32],
    'Adenauer Forst':[-78,-15,10,0,-10,-32,-78],
    Kallenhard:[-21,-48,-6,0,13,-30,-85],
    Breidscheid:[12,67,0,0,26,43,49],
    Bergwerk:[62,17,-32,0,-30,-66,-64],
    Klostertal:[13,30,27,0,-7,20,-44],
    Karussell:[54,-4,-6,0,1,-11,-21],
    'Hohe Acht':[-21,-7,-1,0,-18,-41,-38],
    Brünnchen:[-12,5,1,0,-16,-21,38],
    'Pflanzgarten I':[-28,-11,1,0,0,-28,-58],
    Schwalbenschwanz:[16,24,-6,0,-36,-71,-108],
    Galgenkopf:[-25,-15,-10,0,5,-26,-53],
    Antoniusbuche:[-17,11,5,0,4,20,7],
    Tiergarten:[1,-8,11,0,13,15,2]
  }
  const anchors=path.track.landmarks.filter(mark=>sections[mark.name])
  const length=path.track.length
  anchors.unshift({...anchors.at(-1),distance:anchors.at(-1).distance-length})
  anchors.push({...anchors[1],distance:anchors[1].distance+length})
  const left=Math.floor(box.min.x/400),top=Math.floor(box.min.z/400)
  const right=Math.floor(box.max.x/400),bottom=Math.floor(box.max.z/400)
  const width=right-left+1,bins=new Array(width*(bottom-top+1))
  let upper=1
  for(let index=0;index<path.points.length;index+=16){
    const station=index*path.step
    while(anchors[upper].distance<=station)upper++
    const from=anchors[upper-1],to=anchors[upper]
    const weight=smooth(from.distance,to.distance,station)
    const profile=sections[from.name].map((rise,section)=>T.MathUtils.lerp(rise,sections[to.name][section],weight))
    const point=path.points[index],column=Math.floor(point.x/400),row=Math.floor(point.z/400)
    const cell=(row-top)*width+column-left
    // Store each cross section consecutively in the same station order as
    // the survey. Tight bounds cull bends that only clip a corner of a bin.
    const bin=bins[cell]??={west:Infinity,north:Infinity,east:-Infinity,south:-Infinity,data:[]}
    bin.west=Math.min(bin.west,point.x);bin.east=Math.max(bin.east,point.x)
    bin.north=Math.min(bin.north,point.z);bin.south=Math.max(bin.south,point.z)
    bin.data.push(point.x,point.z,point.rx,point.rz,point.y,...profile)
  }
  for(const bin of bins)if(bin)bin.data=new Float64Array(bin.data)
  return (east,south,distance,level)=>{
    if(distance<=44)return level
    const reach=distance+205,limit=reach*reach
    const first=Math.max(left,Math.floor((east-reach)/400)),last=Math.min(right,Math.floor((east+reach)/400))
    const north=Math.max(top,Math.floor((south-reach)/400)),end=Math.min(bottom,Math.floor((south+reach)/400))
    let sum=0,coverage=0
    for(let row=north;row<=end;row++)for(let column=first;column<=last;column++){
      const bin=bins[(row-top)*width+column-left]
      if(!bin)continue
      const deltaEast=Math.max(0,bin.west-east,east-bin.east)
      const deltaSouth=Math.max(0,bin.north-south,south-bin.south)
      if(deltaEast*deltaEast+deltaSouth*deltaSouth>=limit)continue
      const data=bin.data
      for(let offset=0;offset<data.length;offset+=12){
        const across=east-data[offset],along=south-data[offset+1],squared=across*across+along*along
        if(squared>=limit)continue
        const lateral=across*data[offset+2]+along*data[offset+3]
        const sign=lateral<0?-1:1,radius=Math.abs(lateral)
        const step=radius<160?0:radius<360?1:2
        const amount=step===0?radius/160:step===1?(radius-160)/200:Math.min(1,(radius-360)/280)
        const index=offset+8+sign*step
        const height=T.MathUtils.lerp(data[index],data[index+sign],amount)
        const influence=((limit-squared)/(squared+7200))**2
        sum+=influence*(data[offset+4]+height);coverage+=influence
      }
    }
    return coverage?sum/coverage:level
  }
}

const paulistaBlocks=[
  [0,60,76,8,74,87,88,38,32],
  [66,53,48,32,70,87,88,38,32],
  [66,20,54,36,78,49,44,61,27],
  [59,54,0,0,0,0,87,11,8],
  [30,66,0,0,0,0,63,34,80],
  [30,4,0,0,0,0,62,80,79],
  [0,0,0,0,0,0,17,65,65],
  [0,0,0,0,0,62,3,48,48],
  [0,0,58,47,61,84,5,79,79],
  [0,0,58,59,51,52,4,40,40]
]

function paulistaStreet(east,south){
  const row=Math.round(south/200)+4,col=Math.round(east/200)+5
  return paulistaBlocks[row]?.[col]??0
}

function surveyGrid(track,settings){
  const spacing=track.length>10000?16:(track.id==='MC'||track.id==='US9'||track.id==='US5')&&settings.quality>0.8?8:12
  const wetTrim=track.id==='MC'?160:236
  const reach=settings.wet?700-Math.floor(wetTrim/spacing)*spacing:700
  return {spacing,reach}
}

// Use the very same light vector during garage preparation and live shading.
export function terrainSun(start){
  const sun=trackSun.clone()
  sun.x=trackSun.x*start.rx-trackSun.z*start.rz
  sun.z=trackSun.x*start.rz+trackSun.z*start.rx
  return sun
}

// Only the selected route may own a grid. If the driver starts mid-pass,
// continue from the exact next row instead of waiting or starting over.
let warmSurvey=null
function takeSurvey(){
  const task=warmSurvey
  warmSurvey=null
  if(task?.id!=null)cancelIdleCallback(task.id)
  return task
}
function surveyMatches(task,path,settings){
  return task?.path===path&&(task.quality>.8)===(settings.quality>.8)&&task.wet===settings.wet
}
export function prewarmSurvey(path,settings){
  if(!path){takeSurvey();return}
  if(surveyMatches(warmSurvey,path,settings))return
  takeSurvey()
  if(typeof requestIdleCallback!=='function')return
  const {quality,wet}=settings
  const task=warmSurvey={path,quality,wet}
  function advance(deadline){
    if(warmSurvey!==task)return
    task.id=null
    const until=performance.now()+4
    try{
      while(deadline.timeRemaining()>1&&performance.now()<until){
        if(!task.plan){
          task.noise=field(13349+path.track.index*713)
          // Match racetrack's setLength before normalizing. Reversing the
          // operations can change a component by one ULP and discard a bake.
          task.sun=terrainSun(path.get(0)).setLength(160).normalize()
          task.plan=hillPlan(path,{quality,wet},task.noise,task.sun)
        }
        task.ready=task.plan.next().value
        if(task.ready)return
      }
      task.id=requestIdleCallback(advance)
    }catch(error){
      warmSurvey=null
      console.warn('地形预热失败，将在开赛时重试。',error)
    }
  }
  task.id=requestIdleCallback(advance)
}

function hills(scene,path,settings,noise,group){
  const task=takeSurvey()
  const exposure=scene.userData.sunOffset?.clone().normalize()??new T.Vector3(0,1,0)
  const match=surveyMatches(task,path,settings)
  // Once a pass has run its height limits have been edited in place. Never
  // reuse those buffers for a different sun direction or noise function.
  const resume=match&&task.plan&&task.noise===noise&&task.sun.equals(exposure)
  const plan=resume?task.plan:hillPlan(path,settings,noise,exposure)
  let ready=resume&&task.ready
  while(!ready)ready=plan.next().value
  return plan.next({scene,group,live:settings}).value
}

// A fresh route() returns fresh Vector3s. Compare the values consumed by
// survey(), the slope profiles and the shoreline instead of retaining a
// path or accepting a track ID as a substitute for its actual road shape.
const profileStride=10
function roadProfile(points,prior){
  const profile=prior??new Float64Array(points.length*profileStride)
  if(profile.length!==points.length*profileStride)return null
  let cursor=0
  for(const p of points){
    const left=p.railInsetLeft??Infinity,right=p.railInsetRight??Infinity
    if(prior){
      if(profile[cursor++]!==p.x||profile[cursor++]!==p.y||profile[cursor++]!==p.z||
         profile[cursor++]!==p.rx||profile[cursor++]!==p.rz||profile[cursor++]!==p.yaw||
         profile[cursor++]!==p.width||profile[cursor++]!==p.bank||
         profile[cursor++]!==left||profile[cursor++]!==right)return null
    }else{
      profile[cursor++]=p.x;profile[cursor++]=p.y;profile[cursor++]=p.z
      profile[cursor++]=p.rx;profile[cursor++]=p.rz;profile[cursor++]=p.yaw
      profile[cursor++]=p.width;profile[cursor++]=p.bank
      profile[cursor++]=left;profile[cursor++]=right
    }
  }
  return profile
}

// One CPU snapshot at most. No mesh, material, scene callback, path or
// mutable shadow buffer is stored. Evict the previous route before baking
// a replacement so that loading a long circuit cannot accumulate grids.
let lastTerrain=null
function reuseTerrain(path,settings,noise,exposure){
  const entry=lastTerrain,track=path.track
  if(entry&&entry.track===track&&entry.width===track.width&&entry.step===path.step&&
      entry.seed===terrainSeeds.get(noise)&&entry.wet===!!settings.wet&&
      entry.high===(settings.quality>.8)&&entry.sun.equals(exposure)&&
      roadProfile(path.points,entry.profile))return entry.grid
  lastTerrain=null
  return null
}
function storeTerrain(path,settings,noise,exposure,grid){
  const seed=terrainSeeds.get(noise)
  if(seed===undefined)return
  let bytes=path.points.length*profileStride*8
  for(const value of Object.values(grid)){
    if(ArrayBuffer.isView(value))bytes+=value.buffer.byteLength
    else if(Array.isArray(value))bytes+=value.length*144
  }
  if(bytes>24*1024*1024)return
  lastTerrain={track:path.track,width:path.track.width,step:path.step,seed,
    profile:roadProfile(path.points),wet:!!settings.wet,high:settings.quality>.8,
    sun:exposure.clone(),grid,bytes}
}

function gridReader({width,height,left,top,altitude,waterline,pondHeight},spacing,ponds){
  const pondWater=pondHeight?waterline.subarray(altitude.length):null
  function groundAt(east,south,samples=altitude){
    if(pondHeight&&(samples===altitude||samples===waterline)&&east>=ponds.west&&east<=ponds.east&&south>=ponds.north&&south<=ponds.south){
      const local=samples===altitude?pondHeight:pondWater
      return gridSample(local,(east-ponds.west)/ponds.pitch,(south-ponds.north)/ponds.pitch,ponds.columns,ponds.rows)
    }
    const across=T.MathUtils.clamp((east-left)/spacing,0,width-1),down=T.MathUtils.clamp((south-top)/spacing,0,height-1)
    return gridSample(samples,across,down,width,height)
  }
  // The height minus the root line is affine inside every triangle.
  // Only grid edges, the shared diagonal and the endpoints can be minima.
  // Use numeric axes so a panel creates no closures or temporary points.
  function groundMinimum(east,south,across,along,rise=0,shore=false,from,to){
    const endEast=east+across,endSouth=south+along
    const fine=ponds&&Math.max(east,endEast)>=ponds.west&&Math.min(east,endEast)<=ponds.east&&
      Math.max(south,endSouth)>=ponds.north&&Math.min(south,endSouth)<=ponds.south
    const pitch=fine?ponds.pitch:spacing
    let low=shore?Math.min(.39-groundAt(east,south,waterline),.39-groundAt(endEast,endSouth,waterline)-rise):
      Math.min(from??groundAt(east,south),(to??groundAt(endEast,endSouth))-rise)
    for(let axis=0;axis<3;axis++){
      const start=axis===0?east-left:axis===1?south-top:east-left+south-top
      const delta=axis===0?across:axis===1?along:across+along
      const end=start+delta,stop=Math.max(start,end)
      for(let edge=Math.floor(Math.min(start,end)/pitch)+1;edge*pitch<stop;edge++){
        const t=(edge*pitch-start)/delta,x=east+across*t,z=south+along*t
        const level=shore?.39-groundAt(x,z,waterline):groundAt(x,z)
        low=Math.min(low,level-rise*t)
      }
    }
    return low
  }
  function drySpan(east,south,span,rotation){
    const across=Math.cos(rotation)*.5,along=-Math.sin(rotation)*.5
    let dry=0,wet=span,length=span
    for(let sample=0;sample<8;sample++){
      if(groundMinimum(east-across*length,south-along*length,2*across*length,2*along*length,0,true)>=0){
        if(!sample)return span
        dry=length
      }else wet=length
      length=(dry+wet)*.5
    }
    return dry
  }
  function settleRoots(matrix,from,to){
    const axes=matrix.elements
    const east=axes[12]-axes[0]*.5,south=axes[14]-axes[2]*.5
    const base=axes[13]-(axes[5]+axes[1])*.5
    const gap=Math.max(0,base-groundMinimum(east,south,axes[0],axes[2],axes[1],false,from,to)+.025)
    axes[13]-=gap*.5
    axes[5]+=gap
  }
  function footing(east,south,span,length,angle){
    const cosine=Math.cos(angle),sine=Math.sin(angle)
    const widthEast=span*cosine,widthSouth=-span*sine,depthEast=length*sine,depthSouth=length*cosine
    let low=groundAt(east,south)
    for(const sign of [-.5,.5]){
      low=Math.min(low,
        groundMinimum(east+sign*depthEast-widthEast*.5,south+sign*depthSouth-widthSouth*.5,widthEast,widthSouth),
        groundMinimum(east+sign*widthEast-depthEast*.5,south+sign*widthSouth-depthSouth*.5,depthEast,depthSouth))
    }
    return low-1.3
  }
  return {groundAt,groundMinimum,drySpan,settleRoots,footing}
}

function* bakeGrid(path,settings,noise,exposure,harborSite,estate,castle){
  const {points,track}=path,{spacing,reach}=surveyGrid(track,settings)
  const surveyed=yield* survey(path,spacing,reach)
  const {near,distances,box,width,height,left,top,total,ceiling}=surveyed
  const upland=track.region==='hill',coast=track.region==='coast',flat=track.city||track.id==='CN'
  const monaco=track.id==='MC',baku=track.id==='AZ'
  const mistwood=track.id==='A04',forest=mistwood||['BE','DE2','DE','AT','A02'].includes(track.id)
  const forestDepth=!settings.wet&&settings.quality>.8&&(mistwood||track.id==='A02')?618:395
  const rolling=mistwood||track.id==='A02'||track.id==='A03'
  const datum=(box.min.y+box.max.y)*.5
  const park=track.id==='IT',mixed=track.id==='DE3'||track.id==='US5'||track.id==='US8'||track.id==='JP'||track.id==='IT2'||park
  const valleySurvey=valleySurveys[track.id],localSurvey=localHills[track.id]
  const terrainProfile=valleySurvey&&reliefProfile(valleySurvey)
  const margin=woodlandMargins[track.id]
  const mappedForest=landUse(track,'rows'),mappedShrubs=landUse(track,'shrubs')
  const mappedGrass=landUse(track,'grass')
  const slopes=track.id==='DE2'?eifelSlopes(path,box):null
  const eifel=slopes?eifelForest(path):null
  const daytona=track.id==='US7'
  const dunes={
    BH:{relief:24,wind:0.35,period:136,shade:0xae875f,crest:0xedce9c},
    QA:{relief:11,wind:1.26,period:195,shade:0xba9f81,crest:0xf0dcb7},
    AE:{relief:14,wind:0.65,period:164,shade:0xb99673,crest:0xf1d7ad},
    A03:{relief:49,wind:0.18,period:117,shade:0x9f5736,crest:0xeead71},
    NL:{relief:28,wind:-0.53,period:101,shade:0x897a58,crest:0xe4d197}
  }[track.id]
  const windEast=dunes?Math.cos(dunes.wind)*tau/dunes.period:0,windSouth=dunes?Math.sin(dunes.wind)*tau/dunes.period:0
  const floodplain=track.id==='AR'||track.id==='BR2',algarve=track.id==='PT',monterey=track.id==='US9'
  const relief=dunes?.relief??(mistwood?41:forest?94:upland?63:track.desert?36:flat?4:track.id==='SA'?6:coast?19:track.id==='IT'?11:track.id==='AU'||track.id==='DE3'||floodplain?5:24)
  const low=new T.Color(dunes?.shade??(track.desert?0xb08253:flat?0x6e7772:forest?0x263e32:0x435535))
  const high=new T.Color(dunes?.crest??(track.desert?0xe8c691:flat?0x969c88:forest?0x618055:0x8c985b))
  if(algarve){low.setHex(0x776038);high.setHex(0xc4af76)}
  if(monterey){low.setHex(0x896739);high.setHex(0xd8b779)}
  const meadow=new T.Color(track.id==='AT'?0x96a357:0x73864c),beachGrass=new T.Color(0x737640),gravelBank=new T.Color(0xaaa08c)
  const litter=new T.Color(mixed?0x766749:0x5a5439),fern=new T.Color(mixed?0x588147:0x456336)
  const ponds=track.id==='US5'||monterey?wetlandGrid(surveyed,spacing,harborSite.site.bounds):null
  const vertices=ponds?.total??total
  const shoreline=harborSite?.waterHeight??box.min.y-2.9,colors=new Float32Array(vertices*3)
  const waterline=new Float32Array(vertices)
  const positions=new Float32Array(vertices*3),uv=new Float32Array(vertices*2)
  const borders=settings.quality>.8&&(track.id==='GB'||track.id==='FR3'||track.id==='IT3'||track.id==='US5'||track.id==='AT')?[]:null
  const farmland=cropland(track,noise,borders),crop=farmland?new Float32Array(3*vertices):null
  const altitude=new Float32Array(total),color=new T.Color()
  const landLight=settings.quality>.8&&!flat&&!track.city?new Uint8Array(vertices*4):null
  const mask=new Float32Array(total)
  const mist=settings.wet&&settings.quality>.8&&(forest||upland||valleySurvey)?new Float32Array(vertices):null
  const groves=[],plots=[],berths=[]
  const forestSeed=47226+track.index*137
  function scatter(east,south,channel){
    let seed=forestSeed^Math.imul(Math.round(east*4),73856093)^Math.imul(Math.round(south*4),19349663)^Math.imul(channel,83492791)
    seed=Math.imul(seed^(seed>>>16),0x7feb352d)
    seed=Math.imul(seed^(seed>>>15),0x846ca68b)
    return ((seed^(seed>>>16))>>>0)/4294967296
  }
  const reg=track.id==='BH'||track.id==='QA'||track.id==='A03'
  const gravel=reg?new T.Color(track.id==='QA'?0xbcb39b:track.id==='BH'?0xae9070:0x9e6545):null
  const stones=[]
  let pondHeight
  const {groundAt}=gridReader({width,height,left,top,altitude,waterline},spacing)
  const berthHeading=({AE:0.36,SG:1.46})[track.id]
  function mooring(east,south){
    const axis=harborSite.heading?harborSite.heading(east,south):berthHeading
    if(axis===null)return
    const turn=scatter(east,south,6),size=scatter(east,south,7)
    const direction=axis===undefined?0.52+turn*1.63:axis+(turn-0.5)*0.33
    const scale=harborSite.marina?0.53+size*0.73:0.66+size*0.78
    const cos=Math.cos(direction),sin=Math.sin(direction)
    const beam=harborSite.marina?4.4:2.2,length=harborSite.marina?15.5:6.9
    for(const side of [-1,1])for(const station of [-1,0,1]){
      const across=east+(side*beam*cos+station*length*sin)*scale
      const along=south+(station*length*cos-side*beam*sin)*scale
      if(groundAt(across,along,waterline)<0.61||groundAt(across,along)>shoreline-0.6||harborSite.reserved?.(across,along))return
    }
    if(vacant(east,south,39))berths.push([east,shoreline,south,direction,scale])
  }
  const structureSpacing=new Map(),supportCity=flat||daytona||['BR','AU','MX','US2','SA','AE','CA','BR2'].includes(track.id)
  const spacingKey=(col,row)=>col*65536+row
  function vacant(east,south,size){
    const col=Math.floor(east/size),row=Math.floor(south/size)
    for(let horizontal=-1;horizontal<=1;horizontal++)for(let vertical=-1;vertical<=1;vertical++){
      const occupants=structureSpacing.get(spacingKey(col+horizontal,row+vertical))
      if(!occupants)continue
      for(const [otherEast,otherSouth] of occupants){
        if((east-otherEast)**2+(south-otherSouth)**2<size*size)return false
      }
    }
    const key=spacingKey(col,row)
    if(!structureSpacing.has(key))structureSpacing.set(key,[])
    structureSpacing.get(key).push([east,south]);return true
  }
  function elevate(first,end){
    for(let row=first;row<end;row++)for(let col=0;col<width;col++){
      const site=row*width+col,east=col*spacing+left,south=row*spacing+top,point=points[near[site]]
      positions[site*3]=east;positions[site*3+2]=south
      if(!point||distances[site]>(reach+spacing*2)**2){altitude[site]=box.min.y-12;continue}
      const distance=Math.sqrt(distances[site]),rough=noise(east,south,37)
      const wide=noise(east,south,263),hill=noise(east,south,117),detail=noise(east,south,16)
      const treeCover=mistwood?mistwoodCover(east,south):1
      // Carry large-scale landforms through elevation smoothing without a
      // second noise pass. The paint loop replaces these values with UVs.
      uv[site*2]=wide;uv[site*2+1]=hill
      const rise=smooth(27,154,distance),depth=smooth(110,500,distance)
      const form=wide*0.48+hill*0.32+rough*0.15+detail*0.05
      let ridge=form
      if(dunes){
        const along=south*windEast-east*windSouth
        const phase=east*windEast+south*windSouth+hill*3.7+rough*0.56
          +.68*Math.sin(.39*along+wide*2.2)
        const drift=Math.sin(phase)+0.34*Math.sin(phase*2-0.64)
        ridge=form+drift*(0.11+wide*0.12)
      }else if(!valleySurvey&&!slopes){
        ridge+=.13*(1-Math.abs(2*hill-1))
        if(!flat&&relief>=18&&distance>84){
          // Connected spurs and stream heads follow the same watershed as
          // the open strips in the forest. Vary their width downstream.
          const drainage=Math.abs(wide+rough*.14-.56)
          const valley=1-smooth(.018,.094+hill*.128,drainage)
          const divide=smooth(.118,.39,drainage)
          const folded=divide*(.1+.17*hill)-valley*(forest?.28:.23)-(1-treeCover)*.19
          ridge+=smooth(84,311,distance)*folded
        }
      }
      const side=(east-point.x)*point.rx+(south-point.z)*point.rz
      const bay=harborSite?.basin(east,south,side,rough)??0
      const station=near[site]*path.step
      const marinaWalk=track.id==='SG'&&station>=marinaStart-2&&station<=marinaEnd+2
      const yasWalk=track.id==='AE'&&side>0&&near[site]*path.step>=3685&&near[site]*path.step<=4245
      const rowing=harborSite?.rowing?.(east,south)
      let coverage=marinaWalk||yasWalk||rowing?smooth(19,35,distance):smooth(monaco?6:34,monaco?18:harborSite?.shelf??92,distance)
      if(track.id==='SG'&&side>0&&station>marinaEnd+2&&station<flyerEnd+60){
        coverage=T.MathUtils.lerp(smooth(19,35,distance),coverage,smooth(flyerEnd-10,flyerEnd+60,station))
      }
      const water=bay*coverage
      const pondLevel=harborSite?.site?.levelAt?.(east,south)??shoreline
      waterline[site]=water
      const bluff=monaco?smooth(188,299,south+rough*19)*smooth(134,276,east)*smooth(-652,-450,-east)*(42+hill*25):0
      const mountains=monaco?bluff:baku?smooth(1800,2770,south-east*0.6)*88:0
      // Outside the engineered apron, neighbouring bends need a common
      // datum. Otherwise their nearest-station boundary becomes a cliff.
      const reference=rolling?T.MathUtils.lerp(point.y,datum,smooth(78,224,distance)):point.y
      let elevation=reference-3.2+rise*(relief*(ridge-0.25+depth*0.32)+3.1+mountains)
      if(monaco&&distance>44&&water<.1){
        const inland=smooth(-46,105,-east-south*.68)*(1-smooth(203,363,south))
        const ground=meadowHeight(monacoSlopes,east/150+5,south/150+9)
        const city=Math.max(0,ground-8+(form-.5)*(13+20*smooth(147,340,distance)))
        const shoulder=point.y-3.53-Math.abs(point.bank)*(track.width+5.52)
        const blend=T.MathUtils.clamp(Math.abs(city-shoulder)*2.15,84,310)
        elevation=T.MathUtils.lerp(elevation,T.MathUtils.lerp(shoulder,city,smooth(44,44+blend,distance)),inland)
      }
      if(valleySurvey||slopes){
        const ground=slopes?slopes(east,south,distance,point.y):terrainProfile(east,south)
        const texture=(form-.5)*(slopes?18+depth*28:11+smooth(48,170,ground)*33)
        const shoulder=point.y-Math.abs(point.bank)*(track.width+5.52)-3.53
        const corkscrew=monterey?smooth(0,81,Math.min(east+840,-260-east,south+120,460-south)):0
        const boot=track.id==='US5'?smooth(0,55,Math.min(east+50,550-east,south-650,1550-south)):0
        const esses=track.id==='US5'?smooth(0,38,Math.min(east-300,560-east,south+500,-220-south)):0
        const spielberg=track.id==='AT'?smooth(0,132,Math.min(east-120,1260-east,south+720,420-south)):0
        const ravine=algarve?smooth(0,145,Math.min(east,1280-east,600-Math.abs(south))):0
        const suzuka=track.id==='JP'?smooth(0,150,Math.min(east+160,1120-east,south-120,1560-south)):0
        let localBlend=0
        let target=ground+texture
        if(localSurvey){
          const {west,north,rows,canopy}=localSurvey,across=east-west,down=south-north
          localBlend=smooth(0,180,Math.min(across,down,(rows[0].length-1)*100-across,(rows.length-1)*100-down))
          if(track.id==='IT2')localBlend*=smooth(20,74,harborSite.bank(east,south))
          const level=meadowHeight(rows,across/100,down/100)
          target=T.MathUtils.lerp(target,level-canopy*mappedForest(east,south,0)+(detail-.5)*1.5,localBlend)
        }else if(suzuka){
          const level=meadowHeight(suzukaWest,east/80+2,(south-120)/80)
          target=T.MathUtils.lerp(target,level-5.4*mappedForest(east,south,0)+(detail-.5)*1.4,suzuka)
        }else if(spielberg){
          const level=meadowHeight(spielbergHillside,east/60-2,south/60+12)
          const cover=mappedForest(east,south,0)
          target=T.MathUtils.lerp(target,level-cover*9+(detail-.5)*1.1,spielberg)
        }else if(ravine){
          const level=meadowHeight(algarveRavines,east/80,(south+600)/80)
          const scrub=mappedShrubs(east,south,0),cover=mappedForest(east,south,0)
          target=T.MathUtils.lerp(target,level-cover*4.1-scrub*1.2+(detail-.5)*1.3,ravine)
        }else if(corkscrew){
          const level=meadowHeight(corkscrewSlopes,east/20+42,south/20+6)
          target=T.MathUtils.lerp(target,level+(detail-.5)*.78,corkscrew)
        }else if(boot){
          const level=meadowHeight(bootSlopes,east/25+2,south/25-26)
          target=T.MathUtils.lerp(target,level+(detail-.5)*.64,boot)
        }else if(esses){
          const level=meadowHeight(essesSlopes,east/20-15,south/20+25)
          target=T.MathUtils.lerp(target,level+(detail-.5)*.46,esses)
        }
        const blendWidth=T.MathUtils.clamp(Math.abs(target-shoulder)*2.6,77-42*Math.max(corkscrew,boot,esses,spielberg*.67,ravine*.59,suzuka*.59,localBlend*.48),210)
        elevation=T.MathUtils.lerp(shoulder,target,smooth(44,44+blendWidth,distance))
      }
      const foothill=castle&&Math.abs(east-castle.east)<300&&Math.abs(south-castle.south)<300?castle.radius(east,south):Infinity
      if(foothill<235){
        const blend=(1-smooth(149,235,foothill))*smooth(54,116,distance)
        const base=castle.point.y+25-smooth(70,178,foothill)*40+(rough-.5)*6
        elevation=T.MathUtils.lerp(elevation,base,blend)
      }
      if(daytona){
        const flatland=side<0?-2.15+hill*.43+rough*.13:-1.73+ridge*2.1
        elevation=T.MathUtils.lerp(point.y-Math.abs(point.bank)*(track.width+5.52)-3.53,flatland,smooth(44,75,distance))
        const {along,across,apron}=harborSite.site
        if(Math.abs(along(east,south)-apron.station)<apron.span/2+35&&Math.abs(across(east,south)+apron.depth)<apron.width/2+35)elevation=T.MathUtils.clamp(elevation,-1.58,.12)
      }
      if(harborSite?.park){
        const lawn=harborSite.park(east,south)*smooth(37,72,distance)
        elevation=T.MathUtils.lerp(elevation,-1.31+hill*1.57+rough*.43,lawn)
      }
      if(harborSite?.camp){
        const lawn=harborSite.camp(east,south)*smooth(41,64,distance)
        elevation=T.MathUtils.lerp(elevation,shoreline+2.8+hill*2.8+wide*.47,lawn)
      }
      let heightLimit=ceiling[site]
      if(track.id==='US8'){
        const apron=side<0?1:1-smooth(76,130,distance)
        elevation=T.MathUtils.lerp(elevation,-3.6,apron)
      }
      if(daytona&&distance<105&&Math.min(near[site]*path.step,track.length-near[site]*path.step)<641){
        heightLimit=Math.min(heightLimit,side<0?-2.19:-.24)
      }
      if(harborSite?.valley&&distance>37){
        const creek=harborSite.valley(east,south)
        if(creek){
          const margin=Math.max(0,creek.bank-10)
          const bank=creek.height-1.37+margin*(.21+.15*hill)+rough*.27
          const weight=(1-smooth(18,93,creek.bank))*smooth(37,52,distance)
          heightLimit=Math.min(heightLimit,T.MathUtils.lerp(elevation,bank,weight))
        }
      }
      if(harborSite?.bank&&distance>44){
        const margin=harborSite.bank(east,south)
        const bank=pondLevel+.37+Math.max(0,margin)*(floodplain?.067:.13)+.52*rough
        const weight=(1-smooth(7,track.id==='US5'?26:46,margin))*smooth(44,63,distance)
        if(track.id==='US'||monterey||track.id==='US5'||track.id==='JP'||track.id==='IT2'||track.id==='BR'||track.id==='MY'||track.id==='CN')elevation=T.MathUtils.lerp(elevation,bank,weight)
        heightLimit=Math.min(heightLimit,T.MathUtils.lerp(elevation,bank,weight))
      }
      if(rowing)heightLimit=Math.min(heightLimit,shoreline-1.9)
      if((track.id==='BR'||track.id==='FR')&&water>0){
        const bank=shoreline+3.9-7.5*water
        heightLimit=Math.min(heightLimit,T.MathUtils.lerp(elevation,bank,smooth(0,.55,water)))
      }
      if(track.id==='NL'){
        const inland=east-harborSite.edge(south)
        const sand=shoreline+inland*.041+(rough-.5)*.56
        const survey=smooth(0,122,Math.min(1280-east,880-Math.abs(south)))*smooth(61,122,inland)
        const dune=meadowHeight(zandvoortDunes,east/80+4,south/80+11)-5
        const shoulder=point.y-Math.abs(point.bank)*(track.width+5.52)-3.53
        const target=dune+(ridge-.5)*5.4-2.3*mappedForest(east,south,0)
        elevation=T.MathUtils.lerp(elevation,T.MathUtils.lerp(shoulder,target,smooth(44,113,distance)),survey)
        heightLimit=Math.min(heightLimit,T.MathUtils.lerp(sand,elevation,smooth(74,154,inland)))
      }
      if(baku&&south>36&&south<2064){
        const offset=east-harborSite.edge(south)
        if(offset>-39&&offset<36)heightLimit=Math.min(heightLimit,-.03-(3.67*smooth(-13,2,offset)))
      }
      if(track.id==='US3'&&Math.hypot(east+1024,south+773)<107)heightLimit=Math.min(heightLimit,-3.5)
      if(track.id==='US2'&&Math.abs(east-922)<65&&Math.abs(south+586)<72)heightLimit=Math.min(heightLimit,-1.86)
      if(track.id==='US2'&&Math.abs(east+183)<137&&Math.abs(south-25)<161)heightLimit=Math.min(heightLimit,-.37)
      if(track.id==='AE'&&Math.hypot(east+429,south-546)<97)heightLimit=Math.min(heightLimit,-3.5)
      if(yasWalk&&distance>17&&distance<79)heightLimit=Math.min(heightLimit,shoreline-1.46)
      if(track.id==='SA'&&Math.abs(east-rahmah.east-100)<31&&Math.abs(south-rahmah.south)<23){
        heightLimit=Math.min(heightLimit,-0.43)
      }
      if(track.id==='SG'&&east>-810&&east<50&&south>525&&south<712){
        heightLimit=Math.min(heightLimit,shoreline-1.95+smooth(570,589,south)*4.3)
      }
      if(track.id==='AU'&&Math.abs(east-808)<38&&south>-751&&south<-679){
        heightLimit=Math.min(heightLimit,shoreline+2.6-4.6*smooth(-754,-730,south))
      }
      if(track.id==='RU'){
        const plaza=harborSite.site,distanceToPlaza=Math.hypot(east-plaza.east,south-plaza.south)
        if(distanceToPlaza<136)heightLimit=Math.min(heightLimit,plaza.base-0.33+smooth(118,136,distanceToPlaza)*3.6)
        const arena=plaza.arena,distanceToArena=Math.hypot(east-arena.east,south-arena.south)
        if(distanceToArena<104)heightLimit=Math.min(heightLimit,arena.base-0.28)
        const stadium=plaza.stadium
        if(Math.hypot(east-stadium.east,south-stadium.south)<156)heightLimit=Math.min(heightLimit,stadium.base-.2)
      }
      ceiling[site]=heightLimit
      altitude[site]=Math.min(heightLimit,elevation*(1-water)+(pondLevel-4)*water)
      if(forest||mixed){
        const clearing=smooth(0.025,0.113,Math.abs(wide+rough*0.14-0.56))
        mask[site]=(0.3+hill*0.46+rough*0.24)*(0.28+clearing*0.72)*treeCover
        if(track.id==='AT')mask[site]=T.MathUtils.lerp(mask[site]*.75,.62+rough*.26,smooth(59,140,elevation))
        if(eifel)mask[site]=eifel(near[site],side,distance,rough,mask[site])
        if(foothill<163)mask[site]*=smooth(100,163,foothill)
        if(castle&&Math.abs(east-castle.east)<560&&Math.abs(south-castle.south)<560)mask[site]*=smooth(18,57,castle.laneDistance(east,south))
      }else mask[site]=0.15+wide*0.35+rough*0.26
      if(mappedForest){
        const cover=mappedForest(east,south,mask[site])+(mappedShrubs?.(east,south,0)??0)*.79
        const density=.04+cover*.72+(rough-.5)*.18
        mask[site]=T.MathUtils.lerp(mask[site],density,margin?.91:.8)
      }
      if(park)mask[site]=Math.min(.96,(.13+.88*mask[site])*monzaPark(east,south,wide))
    }
  }
  for(let row=0;row<height;row+=2){
    elevate(row,Math.min(height,row+2))
    yield
  }
  let scratch=altitude.slice()
  const rangeSquared=reach*reach
  function smoothRows(source,target,first,end){
    for(let row=first;row<end;row++)for(let site=row*width+1;site<(row+1)*width-1;site++){
      if(distances[site]<26**2||distances[site]>rangeSquared)continue
      const neighbors=source[site+1]+source[site-1]+source[site+width]+source[site-width]
      target[site]=Math.min(ceiling[site],source[site]*0.42+neighbors*0.145)
    }
  }
  for(let pass=0;pass<4;pass++){
    const source=pass%2?scratch:altitude,target=pass%2?altitude:scratch
    for(let row=1;row<height-1;row+=32){
      smoothRows(source,target,row,Math.min(height-1,row+32))
      yield
    }
  }
  scratch=null
  yield
  if(track.id==='SG')for(let site=0;site<total;site++){
    const east=positions[site*3],south=positions[site*3+2]
    if(east<0||east>141||south<204||south>524)continue
    const blend=smooth(0,26,Math.min(east,141-east,south-204,524-south,Math.sqrt(distances[site])-30))
    const bank=shoreline+2.66-4.31*waterline[site]
    altitude[site]+=blend*Math.max(0,bank-altitude[site])
  }
  if(track.id==='US8')for(let site=0;site<total;site++){
    altitude[site]=speedwayGrade(positions[site*3],positions[site*3+2],altitude[site],Math.sqrt(distances[site]))
  }
  if(ponds)serviceGrades(monterey?lagunaLinks:watkinsLinks.concat(watkinsEntries,watkinsAisles),{spacing,width,height,left,top,distances,ceiling,altitude,groundAt,waterline,reach})
  const camps=track.id==='US8'?speedwayCamps:monterey?lagunaCamps.filter(camp=>groundAt(camp.east,camp.south,distances)<(reach-114)**2):null
  if(ponds)gradedTerraces(camps,groundAt,distances,spacing,left,top,width,height,altitude,mask)
  if(track.id==='FR2'){
    const firstColumn=Math.max(0,Math.floor((105-left)/spacing)),lastColumn=Math.min(width-1,Math.ceil((590-left)/spacing))
    const firstRow=Math.max(0,Math.floor((-533-top)/spacing)),lastRow=Math.min(height-1,Math.ceil((1418-top)/spacing))
    for(let row=firstRow;row<=lastRow;row++)for(let column=firstColumn;column<=lastColumn;column++){
      const site=row*width+column
      const east=positions[site*3],south=positions[site*3+2],margin=castelletDistance(east,south)
      if(margin>79||distances[site]<55**2)continue
      const blend=(1-smooth(0,79,margin))*smooth(55,94,Math.sqrt(distances[site]))
      altitude[site]=T.MathUtils.lerp(altitude[site],-3.9-.0051*south,blend)
      mask[site]*=1-blend
    }
  }
  const lighting=!flat||monaco?surveyLighting({track,wet:settings.wet,box,altitude,width,spacing,distances,
    sun:exposure,reach,landLight,occlude:settings.quality>.8&&(valleySurvey||slopes||monaco||relief>=18),
    stress:drySeasonResponse(track)}):null
  if(track.id==='BR')for(const [east,south] of [[-278,888],[-318,931]]){
    const distance=Math.sqrt(groundAt(east,south,distances))
    if(distance>76&&distance<reach-38&&vacant(east,south,29))plots.push([east,groundAt(east,south),south,distance,1,18])
  }
  const groveSite=gridCursor(width,height)
  function paint(first,end){
    for(let site=first;site<end;site++){
      const east=positions[site*3],south=positions[site*3+2],level=altitude[site],distance=Math.sqrt(distances[site])
      positions[site*3+1]=level
      if(distance>reach+spacing*2)continue
      const wide=uv[site*2],hill=uv[site*2+1]
      const across=altitude[site-1]-altitude[site+1],along=altitude[site-width]-altitude[site+width]
      const slope=Math.max(Math.abs(altitude[site+1]-level),Math.abs(altitude[site+width]-level))/spacing
      const shiftEast=(noise(east,south,79)-.5)*23,shiftSouth=(noise(south,-east,113)-.5)*32
      // Break up the 89 m soil repeat with two independent wavelengths. Keep
      // this continuous across tile edges and leave the track apron alone.
      const warp=smooth(44,138,distance)
      uv[site*2]=(east+shiftEast+(wide-.5)*51*warp)/89
      uv[site*2+1]=(south+shiftSouth+(hill-.5)*21*warp)/89
      const variation=noise(east,south,86)*0.6+scatter(east,south,0)*0.21+0.11
      if(mist&&distance>52){
        const height=level-points[near[site]].y
        const veil=smooth(.26,.72,noise(east,south,169))
        mist[site]=smooth(52,115,distance)*(.036+.128*veil)*(1-smooth(1,46,height))
      }
      const beach=waterline[site]>0.12&&level<(harborSite.site?.levelAt?.(east,south)??shoreline)+2
      color.copy(low).lerp(high,variation)
      if(forest||mixed){
        const canopy=smooth(.22,.54,mask[site])
        const lawn=mappedGrass?.(east,south,.53)??.53
        color.lerp(meadow,(.84+(lawn-.53)*.26)*(1-canopy))
        if(mappedGrass)color.multiplyScalar(.94+(.08+.15*noise(east,south,33))*lawn)
        if(canopy>0&&distance>56&&distance<reach-20){
          const planar=across*across+along*along
          const sunlit=(across*exposure.x+along*exposure.z+2*spacing*exposure.y)/Math.sqrt(planar+4*spacing*spacing)
          const gradient=Math.sqrt(planar)/(2*spacing)
          const light=smooth(.19,.73,sunlit),patch=noise(east,south,21)
          const understory=smooth(56,99,distance)*(1-smooth(.34,.89,gradient))*canopy
          color.lerp(litter,understory*smooth(.31,.79,patch)*.72)
          color.lerp(fern,understory*(1-.63*light)*(1-smooth(.24,.59,patch))*.84)
          if((localSurvey||margin)&&understory>.01&&waterline[site]<.03){
            const canopyDepth=smooth(.27,.82,mask[site])
            const daylight=light*(settings.wet?.26:1)
            const opening=smooth(.01,.18,understory)*smooth(.08,.63,lawn)*(1-canopyDepth)*daylight
            const shade=understory*canopyDepth*(.16-.055*daylight)
            color.r*=1-shade+opening*.12
            color.g*=1-shade*.76+opening*.086
            color.b*=1-shade*.39
          }
        }
      }
      if(track.id==='NL'){
        const inland=east-harborSite.edge(south)
        const grass=mappedGrass(east,south,mask[site])
        const cover=Math.max(mask[site],grass*(.57+.36*variation))
        color.lerp(beachGrass,smooth(.22,.72,cover)*.87*smooth(58,117,inland))
        color.multiplyScalar(.69+.31*smooth(2,29,inland+variation*4))
      }
      if(algarve||monterey){
        const scrub=smooth(.31,.68,mask[site])*(.36+.64*noise(east,south,52))
        color.lerp(fern,scrub*smooth(46,98,distance))
      }
      if(beach)color.set(monaco?0xa6a7a2:track.id==='US'?0x8b8058:track.id==='MY'?0x82765a:track.id==='AU'||track.id==='BR'||track.id==='FR'||track.id==='JP'||floodplain||daytona?0x8b906b:track.id==='SG'?0x566e70:0xd5bd91)
      if(track.id==='IT2'){
        const gravel=1-smooth(4,24,harborSite.bank(east,south)+5*variation)
        color.lerp(gravelBank,gravel*smooth(38,58,distance))
      }
      if(monaco&&level>24){
        color.set(slope>0.66?0xc9bca8:0x577052).multiplyScalar(0.52+variation*0.86)
        const vegetation=noise(east,south,33)
        if(distance>52&&distance<395&&vegetation>0.34&&scatter(east,south,1)<0.39&&slope<1.75)groves.push([east,level,south,slope])
      }
      if(track.desert)color.multiplyScalar(0.75+variation*0.5)
      else if(mask[site]>0.59)color.multiplyScalar(0.76)
      if(reg&&distance>103&&distance<423){
        const field=noise(east+level*7,south,76),scatter=noise(east,south,18)
        const patch=smooth(.32,.76,field+.15*(scatter-.5))*(1-smooth(.12,.33,slope))
        const weight=patch*smooth(103,147,distance)*(1-smooth(324,423,distance))
        color.lerp(gravel,weight*.73)
        if(settings.quality>.8&&weight>.68&&scatter>.61)stones.push([east,south,scatter])
      }
      if(track.id==='SG'&&east>46&&east<213&&south>263&&south<658){
        const margin=Math.min(east-46,213-east,south-263,658-south,distance-84)
        const lawn=smooth(0,34,margin)*(1-smooth(.12,.57,waterline[site]))
        color.lerp(fern,lawn*(.47+.33*variation))
        if(east>91&&lawn>.38&&scatter(east,south,1)<.39*lawn&&slope<.35){
          const across=east+(scatter(east,south,2)-.5)*spacing
          const along=south+(scatter(east,south,3)-.5)*spacing
          if(groundAt(across,along,waterline)<.15)groves.push([across,groundAt(across,along),along,slope])
        }
      }
      const infield=track.id==='GB'&&silverstoneDistance(east,south)<17
      const cultivated=!infield&&farmland?.(east,south,distance,slope,color,crop,site,(!mappedForest||mask[site]<.39)&&(track.id!=='JP'||waterline[site]<.03))
      if(lighting&&distance>44&&distance<reach-32&&waterline[site]<.015){
        lighting(color,site,distance,mask[site],wide*.76+hill*.24,across,along,!cultivated&&!infield&&!flat)
      }
      color.toArray(colors,site*3)
      if(distance<(monaco?54:80)||distance>reach-40||cultivated||infield)continue
      if(track.id==='US8'&&(distance<108||speedwayDistance(east,south)<27))continue
      if(track.id==='FR2'&&castelletDistance(east,south)<21)continue
      if(beach){
        const marina=harborSite.marina
        if(!monaco&&!harborSite.reserved?.(east,south)&&level<shoreline-2.3&&distance>(marina?72:142)&&distance<(marina?280:410)&&scatter(east,south,5)<(marina?0.145:0.027)&&berths.length<90)mooring(east,south)
        continue
      }
      if(waterline[site]>0.01||harborSite?.reserved?.(east,south))continue
      if(daytona){
        const reference=points[near[site]],side=(east-reference.x)*reference.rx+(south-reference.z)*reference.rz
        if(side<0||distance<123)continue
      }
      if(estate?.inside(east,south))continue
      if(track.id==='NL'&&east<harborSite.edge(south)+92)continue
      if(monaco){
        if(distance<490&&slope<0.95&&scatter(east,south,4)<0.51&&vacant(east,south,27)){
          plots.push([east,level,south,distance,noise(east,south,220)])
        }
      }else if(track.id==='BR'){
        if(distance>146&&slope<.21&&mask[site]<.45&&paulistaStreet(east,south)&&scatter(east,south,4)<.29&&vacant(east,south,29)){
          plots.push([east,level,south,distance,noise(east,south,220)])
        }
      }else if(supportCity&&distance>(flat?135:265)&&slope<(baku?0.35:0.14)&&scatter(east,south,4)<0.21){
        const district=noise(east,south,220)
        const inPark=track.id==='AU'&&((east-points[near[site]].x)*points[near[site]].rx+(south-points[near[site]].z)*points[near[site]].rz>0)
        if(district>(flat?0.38:0.56)&&!inPark&&vacant(east,south,39))plots.push([east,level,south,distance,district])
      }
      const distant=forestDepth>395?smooth(298,forestDepth,distance):0
      if(!track.desert&&!track.city&&distance<forestDepth&&mask[site]>0.36&&scatter(east,south,1)<mask[site]*(flat?0.16:forest?0.89:mixed?.78:0.47)*(1-.86*distant)){
        if(slope<.58){
          if(forest||mixed||mappedForest){
            const across=east+(scatter(east,south,2)-.5)*spacing*1.43
            const along=south+(scatter(east,south,3)-.5)*spacing*1.43
            groveSite.locate(T.MathUtils.clamp((across-left)/spacing,0,width-1),T.MathUtils.clamp((along-top)/spacing,0,height-1))
            if(groveSite.sample(distances)<72**2||harborSite&&(groveSite.sample(waterline)>.015||harborSite.reserved?.(across,along)))continue
            const shrub=mappedShrubs&&mappedShrubs(across,along,.25)>.7*mappedForest(across,along,.25)
            const density=groveSite.sample(mask)
            if(mappedForest&&density<.29)continue
            groves.push([across,groveSite.sample(altitude),along,slope,shrub,density,distant])
          }else groves.push([east,level,south,slope])
        }
      }
    }
  }
  for(let site=0;site<total;site+=512){
    paint(site,Math.min(total,site+512))
    yield
  }
  // The scene's reader is created separately after this pass. Its closures
  // retain none of the road ceilings, vegetation masks or profile maps.
  const lakeShore=monterey&&settings.quality>.8&&!settings.wet?new Float32Array(vertices):null
  if(ponds){
    const wetland={positions,colors,uv,mist,waterline,distances,altitude,lakeShore,crop,landLight}
    for(let row=0;row<ponds.rows;row+=4){
      fillWetland(ponds,harborSite,noise,wetland,row,Math.min(row+4,ponds.rows))
      yield
    }
    pondHeight=new Float32Array(ponds.columns*ponds.rows)
    for(let index=0;index<pondHeight.length;index++)pondHeight[index]=positions[(total+index)*3+1]
  }
  yield
  const drawReach=monaco&&settings.wet?490+18+Math.SQRT2*spacing:reach
  const normals=new Float32Array(positions.length)
  const indices=yield* groundIndices(surveyed,drawReach,ponds,positions,normals)
  yield
  yield* groundNormals(normals)
  // A foothill cache can refer to this token without retaining the grid.
  return {surveyToken:{},near,distances,width,height,left,top,total,forest,shoreline,
    altitude,waterline,pondHeight,positions,colors,uv,indices,normals,
    landLight,crop,mist,lakeShore,borders,stones,groves,plots,berths,camps}
}

function* hillPlan(path,settings,noise,exposure){
  const {points,track}=path,{spacing}=surveyGrid(track,settings)
  const harborSite=waterfront(track,path,settings.wet),monaco=track.id==='MC',monterey=track.id==='US9'
  const estate=track.id==='MY'?sepangEstate(path):null,castle=track.id==='DE2'?nurburgSite(path):null
  let grid=reuseTerrain(path,settings,noise,exposure)
  if(!grid){
    grid=yield* bakeGrid(path,settings,noise,exposure,harborSite,estate,castle)
    storeTerrain(path,settings,noise,exposure,grid)
  }
  const {surveyToken,near,distances,width,height,left,top,total,forest,shoreline,altitude,waterline,borders,stones,camps}=grid
  const ponds=grid.pondHeight?wetlandGrid(grid,spacing,harborSite.site.bounds):null
  const vertices=waterline.length
  const sampler=gridReader(grid,spacing,ponds)
  const {groundAt,groundMinimum,settleRoots,footing}=sampler
  const drySpan=harborSite?sampler.drySpan:(_east,_south,span)=>span
  // The scene can localize tiles, paint canopy shadows and append new
  // moorings. Give each race its own draw streams and mutable lists.
  let positions=grid.positions.slice(),uv=grid.uv.slice(),crop=grid.crop?.slice(),mist=grid.mist?.slice()
  // The full triangle list stays private. Only tile-owned indices are
  // exposed to the scene or rewritten by packGround().
  const indices=grid.indices,landLight=grid.landLight?.slice(),lakeShore=grid.lakeShore?.slice()
  const land=geometry(positions,grid.colors.slice(),new T.BufferAttribute(indices,1),uv)
  land.setAttribute('normal',new T.BufferAttribute(grid.normals.slice(),3))
  const groves=grid.groves,plots=grid.plots,berths=grid.berths.map(row=>row.slice())
  grid=null
  yield
  yield* prepareSoil(track.desert)
  // No materials, callbacks or scene objects are published until
  // the route has been consumed. Reflection controls come from the live settings.
  const {scene,group,live}=yield true
  settings=live
  const surface=harborSite?.tint&&basinSurface(positions,indices,waterline,shoreline,harborSite,group,settings.quality>.8)
  if(surface&&settings.quality>.8){
    const shoreWet=new Int16Array(vertices*2)
    for(let index=0;index<vertices;index++){
      const datum=harborSite.site?.levelAt?.(positions[index*3],positions[index*3+2])??shoreline
      shoreWet[index*2]=Math.round(32767*waterline[index])
      shoreWet[index*2+1]=T.MathUtils.clamp(Math.round((positions[index*3+1]-datum)*512),-32767,32767)
    }
    land.setAttribute('shoreWet',new T.BufferAttribute(shoreWet,2,true))
  }
  const resources={}
  if(borders?.length)fieldHedges(borders,groundAt,group,noise,resources,track)
  if(stones.length)stoneFields(stones,groundAt,group,new T.Color(track.id==='QA'?0xbcb39b:track.id==='BH'?0xae9070:0x9e6545))
  if(crop)land.setAttribute('crop',new T.BufferAttribute(crop,3))
  if(landLight)land.setAttribute('landLight',new T.BufferAttribute(landLight,4,true))
  if(mist)land.setAttribute('valleyHaze',new T.BufferAttribute(mist,1))
  if(lakeShore)land.setAttribute('lakeShore',new T.BufferAttribute(lakeShore,1))
  resources.tiles=tiledGround(land,group,track,shoreline,harborSite?.site,settings,castle,scene)
  if(settings.quality>.8&&!track.city){
    resources.contact=bankSurface(land.attributes,left,top,width,height,spacing,ponds)
    bankSurfaces.set(scene,resources.contact)
  }
  const groundPaint=land.attributes.color.array,sun=scene.userData.sunOffset
  const canopyShade=new Uint8Array(vertices)
  const shadeGain=settings.wet?.185:.355
  const daylight=settings.wet||!sun?0:0.24/Math.max(1,sun.y)
  const reflect=settings.reflections!==false&&settings.quality>.8
  const inland=reflect&&['AR','BR2','BR','FR','IT2','US','US4','US5','US6','US7','US9','AU','CA','CN','JP','MY','SG'].includes(track.id)
  const reachSteps=ponds?Math.ceil(192/ponds.pitch):0
  const basin=ponds?{left:ponds.west-ponds.pitch*reachSteps,top:ponds.north-ponds.pitch*reachSteps,
    width:ponds.columns+2*reachSteps,height:ponds.rows+2*reachSteps,spacing:ponds.pitch}:{left,top,width,height,spacing}
  const heights=inland?new Uint8Array(basin.width*basin.height*4):null
  // Overlapping crowns visit the same texels repeatedly. Record whether
  // each texel can receive foliage during the existing height pass.
  const flooded=heights&&ponds?new Uint8Array(basin.width*basin.height):null
  const encodeHeight=height=>T.MathUtils.clamp(Math.round((height-shoreline)*3+21),0,255)
  function storeBasinColor(site,red,green,blue){
    const light=.21*red+.72*green+.07*blue
    heights[site*4+2]=T.MathUtils.clamp(Math.round(255*Math.sqrt(light)),0,255)
    heights[site*4+3]=T.MathUtils.clamp(Math.round(128+127*(red-blue)/Math.max(.08,red+blue)),0,255)
  }
  if(heights)for(let index=0;index<heights.length/4;index++){
    let source=index,level=altitude[index]
    if(ponds){
      const column=index%basin.width-reachSteps,row=Math.floor(index/basin.width)-reachSteps
      const east=ponds.west+column*ponds.pitch,south=ponds.north+row*ponds.pitch
      if(column>=0&&column<ponds.columns&&row>=0&&row<ponds.rows){
        source=total+row*ponds.columns+column
        level=positions[source*3+1]
        flooded[index]=waterline[source]>.4?1:0
      }else{
        source=Math.round((east-left)/spacing)+Math.round((south-top)/spacing)*width
        level=groundAt(east,south)
        flooded[index]=groundAt(east,south,waterline)>.4?1:0
      }
    }
    heights[4*index]=heights[4*index+1]=encodeHeight(level)
    storeBasinColor(index,groundPaint[source*3],groundPaint[source*3+1],groundPaint[source*3+2])
  }
  positions=uv=mist=crop=noise=null
  function shadeGrove(east,south,span,treeHeight,leaves){
    const radius=Math.max(spacing*1.25,span*.54)
    const across=(east-(sun?.x??0)*treeHeight*daylight-left)/spacing
    const along=(south-(sun?.z??0)*treeHeight*daylight-top)/spacing
    if(heights){
      const middle=(east-basin.left)/basin.spacing,depth=(south-basin.top)/basin.spacing
      const cells=Math.ceil(radius/basin.spacing)
      const west=Math.max(0,Math.ceil(middle-cells)),eastEdge=Math.min(basin.width-1,middle+cells)
      const north=Math.max(0,Math.ceil(depth-cells)),southEdge=Math.min(basin.height-1,depth+cells)
      const crown=west<=eastEdge&&north<=southEdge?groundAt(east,south)+treeHeight*.79:0
      const scale=(basin.spacing/radius)**2
      if(west<=eastEdge)for(let row=north;row<=southEdge;row++){
        const dz=(row-depth)**2
        for(let column=west;column<=eastEdge;column++){
          const squared=((column-middle)**2+dz)*scale
          const site=row*basin.width+column
          if(squared>1)continue
          if(flooded?flooded[site]:waterline[site]>.4)continue
          const canopy=encodeHeight(crown-treeHeight*squared*.48)
          if(canopy<=heights[4*site+1])continue
          heights[4*site+1]=canopy
          if(leaves)storeBasinColor(site,leaves.r*.16,leaves.g*.23,leaves.b*.12)
        }
      }
    }
    function shadePatch(center,depth,count,rows,pitch,offset){
      const cells=radius/pitch,scale=1/(cells*cells)
      for(let row=Math.max(0,Math.ceil(depth-cells));row<=Math.min(rows-1,depth+cells);row++){
        const dz=(row-depth)**2
        for(let column=Math.max(0,Math.ceil(center-cells));column<=Math.min(count-1,center+cells);column++){
          const squared=((column-center)**2+dz)*scale
          if(squared>=1)continue
          const site=offset+row*count+column
          // Track cumulative occlusion in one byte. Dividing out the earlier
          // tint preserves skylight under overlapping crowns without a second
          // copy of the full RGB grid or a separate resolve pass.
          const prior=canopyShade[site]
          if(prior===157)continue
          const amount=shadeGain*(1-squared)**2
          const next=Math.min(157,prior+Math.round((255-prior)*amount))
          if(next===prior)continue
          canopyShade[site]=next
          const lost=next-prior,base=site*3
          groundPaint[base]*=1-lost/(249-prior)
          groundPaint[base+1]*=1-lost/(262-prior)
          groundPaint[base+2]*=1-lost/(306-prior)
        }
      }
    }
    shadePatch(across,along,width,height,spacing,0)
    if(ponds){
      const horizontal=left+across*spacing-ponds.west,vertical=top+along*spacing-ponds.north
      shadePatch(horizontal/ponds.pitch,vertical/ponds.pitch,ponds.columns,ponds.rows,ponds.pitch,total)
    }
  }
  let coastMask
  if(surface){
    const sea=new T.Mesh(surface,new T.MeshStandardMaterial({color:harborSite.tint,vertexColors:true,metalness:0.18,roughness:settings.wet?0.42:0.33,bumpMap:ripples(),bumpScale:settings.wet?0.054:0.036}))
    sea.name='terrain-water'
    if(monaco){
      sea.renderOrder=3
      if(settings.quality<=.8){
        sea.material.customProgramCacheKey=()=>`monaco-water-light`
        sea.material.onBeforeCompile=shader=>{
          shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`
            float waveHeight=texture2D(bumpMap,vBumpMapUv).r*bumpScale;
            float nearWave=1.-smoothstep(115.,365.,length(vViewPosition));
            vec2 waveSlope=vec2(dFdx(waveHeight),dFdy(waveHeight));
            normal=perturbNormalArb(-vViewPosition,normal,waveSlope*nearWave,faceDirection);`)
        }
      }
    }
    if(harborSite.marina||berths.length){
      const mask=new T.DataTexture(Uint8Array.from(waterline,weight=>Math.round(weight*255)),width,height,T.RedFormat)
      mask.needsUpdate=true
      sea.material.addEventListener('dispose',()=>mask.dispose())
      coastMask={mask,bounds:new T.Vector3(left,top,1/spacing),monaco}
    }
    const district=reflect&&['SG','SA','MC','CN','AU','AE','AZ','CA','RU','US7'].includes(track.id)?track.id:inland?'inland':null
    let landmark=null
    if(monaco)harborSite.site.liner=linerSite(harborSite.docks,shoreline,groundAt,(east,south)=>groundAt(east,south,waterline),settings)
    if(district==='MC')landmark={docks:harborSite.docks,club:harborSite.site.club,liner:harborSite.site.liner}
    if(district==='SG'||track.id==='SG'&&settings.wet&&settings.quality>.8){
      const anchor=path.get(Math.round(4475/path.step))
      const frame=(offset,turn)=>new T.Matrix4().makeRotationY(turn-anchor.yaw)
        .setPosition(anchor.x+offset*anchor.rx,anchor.y,anchor.z+offset*anchor.rz).invert()
      const slope=new T.Vector2(exposure.x,exposure.z).multiplyScalar(1/Math.max(.23,exposure.y))
      const curve=helixRoute(path),bridge=frame(38,0)
      landmark={helix:curve.getSpacedPoints(10),slope,bridge,wheel:frame(92,-.83)}
      if(settings.wet)landmark.rain=marinaRainCover(curve,bridge,sea.material,shoreline)
    }
    if(district==='AU')landmark=Math.max(shoreline+1.15,groundAt(808,-761)+.36)
    if(district==='AE')landmark=path.get(Math.round(4340/path.step))
    if(district==='RU')landmark=blackSea(track,harborSite.site,sea.material,settings.wet)
    if(district==='US7')landmark=lloydCamps(harborSite.site,sea.material,shoreline)
    let terrainField
    if(inland){
      const field=new T.DataTexture(heights,basin.width,basin.height,T.RGBAFormat)
      field.magFilter=field.minFilter=T.LinearFilter
      field.needsUpdate=true
      sea.material.addEventListener('dispose',()=>field.dispose())
      terrainField={field,shoreline,wetland:!!ponds,projection:new T.Vector4(basin.left-basin.spacing*.5,basin.top-basin.spacing*.5,1/(basin.spacing*basin.width),1/(basin.spacing*basin.height))}
    }
    const swell=monaco||track.id==='SG'||track.id==='AE'
    const crossFlow=settings.quality>0.8?crossRipples(sea.material,district,!!harborSite.shoals,settings.wet,landmark,terrainField,swell):null
    scene.add(sea)
    const wind=Math.max(.01,Math.hypot(rainfallWind.east,rainfallWind.south))
    const windEast=rainfallWind.east/wind,windSouth=rainfallWind.south/wind
    const transfer=(settings.wet?.38:.24)*(harborSite.marina||harborSite.shoals?1:.73)
    const across=-windSouth*.43+windEast*.71,along=windEast*.43+windSouth*.71
    const update=scene.userData.update
    scene.userData.update=sim=>{
      update?.(sim)
      const time=sim.clock??0
      landmark?.rain?.update()
      if(harborSite.river){
        sea.material.bumpMap.offset.set(0,(-time*.024)%1)
        crossFlow?.set((time*.011)%1,(-time*.016)%1,time)
      }else{
        const phase=time+.19*Math.sin(.55*time)+.39*Math.sin(.17*time)
        const travel=phase*wind*transfer/89
        sea.material.bumpMap.offset.set((-2.7*travel*windEast)%1,(-2.7*travel*windSouth)%1)
        crossFlow?.set((travel*(-1.63*across+1.28*along))%1,(travel*(-1.28*across-1.63*along))%1,time)
      }
    }
  }
  const waterAt=harborSite?(east,south)=>groundAt(east,south,waterline):()=>0
  const clearance=(east,south)=>groundAt(east,south,distances)
  const nearestRoad=(east,south)=>points[near[Math.round((south-top)/spacing)*width+Math.round((east-left)/spacing)]]
  if(monterey)harborSite.site.onRoad=(east,south)=>speedwayDistance(east,south,true)<5.5
  if(estate)oilPalms(estate,groundAt,clearance,shadeGrove,group,settings,harborSite.bank,scene)
  return {...resources,surveyToken,groves,plots,forest,berths,marina:harborSite?.marina,docks:harborSite?.docks,lakeside:!!surface,shoreline,groundAt,groundMinimum,drySpan,settleRoots,waterAt,clearance,nearestRoad,coastMask,footing,shadeGrove,site:harborSite?.site,valley:harborSite?.valley,group,castle,camps}
}

function stoneFields(stones,groundAt,group,gravel){
  const random=generator(329088),matrix=new T.Object3D(),clusters=new Map()
  const geometry=new T.DodecahedronGeometry(),material=new T.MeshLambertMaterial()
  for(const [east,south,scatter] of stones){
    const section=group(east,south)
    if(!clusters.has(section))clusters.set(section,[])
    const count=Math.floor(2+scatter*4)
    for(let index=0;index<count;index++){
      const across=east+random()*13-6.5,along=south+random()*9-4.5
      const width=.27+random()**2*1.17
      matrix.position.set(across,groundAt(across,along)-width*.047,along)
      matrix.rotation.set(.13*random(),Math.PI*random(),random()*.24-.12)
      matrix.scale.set(width,width*(.22+.37*random()),width*(.57+.31*random()))
      matrix.updateMatrix()
      clusters.get(section).push([matrix.matrix.clone(),gravel.clone().multiplyScalar(.37+random()*.54)])
    }
  }
  for(const [section,batch] of clusters){
    const mesh=new T.InstancedMesh(geometry,material,batch.length)
    batch.forEach(([transform,shade],index)=>{mesh.setMatrixAt(index,transform);mesh.setColorAt(index,shade)})
    section.add(mesh)
  }
}

function creekPortal(land,sample,station,side,settings){
  const water=land.site.level(station)
  const positions=[],indices=[],colors=[],texture=[],tone=new T.Color()
  const detail=settings.quality>.8,steps=detail?23:11
  const vertex=(offset,up,depth)=>{
    const [east,south]=sample(station+depth*side,offset)
    return [east,water+up,south,offset+depth*.69,up+depth*.31]
  }
  function quad(paint,...corners){
    const first=positions.length/3
    tone.setHex(paint)
    if(detail)tone.multiplyScalar(1.27)
    for(const [east,up,south,across,along] of corners){
      positions.push(east,up,south);colors.push(tone.r,tone.g,tone.b)
      if(detail)texture.push(across*.18,along*.18)
    }
    indices.push(first,first+1,first+2,first+2,first+3,first)
  }
  function arch(index,depth,outer=0){
    const angle=index*Math.PI/steps
    return vertex((2.48+outer)*Math.cos(angle),.42+(1.83+outer)*Math.sin(angle),depth)
  }
  for(let index=0;index<steps;index++){
    const left=2.88*Math.cos(index*Math.PI/steps),right=2.88*Math.cos((index+1)*Math.PI/steps)
    quad(0x343634,arch(index,0),arch(index+1,0),arch(index+1,-4),arch(index,-4))
    quad(0x141d1c,arch(index,-4),arch(index+1,-4),vertex(right,-.36,-4),vertex(left,-.36,-4))
    quad(detail?0x453e36:index%3?0x887e70:0x756e64,arch(index,0),arch(index+1,0),arch(index+1,0,.4),arch(index,0,.4))
    quad(0x787872,arch(index,0,.4),arch(index+1,0,.4),vertex(right,2.97,0),vertex(left,2.97,0))
  }
  for(const direction of [-1,1]){
    const corner=(span,up,depth)=>vertex(direction*span,up,depth)
    quad(0x51554d,corner(2.48,-.74,0),corner(2.48,.42,0),corner(2.48,.42,-4),corner(2.48,-.74,-4))
    quad(0x6a6a60,corner(2.48,-.74,0),corner(2.88,-.74,0),corner(2.88,.42,0),corner(2.48,.42,0))
    quad(0x75746b,corner(2.88,-1.38,0),corner(8,-1.38,0),corner(8,2.97,0),corner(2.88,2.97,0))
    quad(0x68675b,corner(3,-.77,0),corner(4.75,-.77,8),corner(4.75,.54,8),corner(3,2.89,0))
    quad(0x929287,corner(3,2.89,0),corner(4.75,.54,8),corner(5.18,.54,8),corner(3.43,2.89,0))
    quad(0x474b43,corner(3.43,-.77,0),corner(5.18,-.77,8),corner(5.18,.54,8),corner(3.43,2.89,0))
    quad(0x655e53,corner(4.75,-.77,8),corner(5.18,-.77,8),corner(5.18,.54,8),corner(4.75,.54,8))
    quad(0x43483e,corner(8,-1.38,0),corner(8,2.97,0),corner(8,2.97,-4),corner(8,-1.38,-4))
  }
  quad(0x616558,vertex(-8,-2,-4.03),vertex(-8,2.97,-4.03),vertex(8,2.97,-4.03),vertex(8,-2,-4.03))
  quad(0x8d8d82,vertex(-8,2.97,0),vertex(8,2.97,0),vertex(8,2.97,-4),vertex(-8,2.97,-4))
  const silhouette=indices.length
  if(detail){
    const random=generator(21435+station),stone=new T.Color(),oxidized=new T.Color(0x99502b),damp=new T.Color(0x364230)
    function facing(outline,depth,paint){
      const rim=outline.map(([offset,up])=>vertex(offset,up,depth))
      const base=outline.map(([offset,up])=>vertex(offset,up,-.005))
      quad(paint,...rim)
      for(let edge=0;edge<4;edge++){
        const next=(edge+1)%4
        quad(edge===2?0x8b8477:0x554c42,base[edge],base[next],rim[next],rim[edge])
      }
    }
    function stoneTint(up){
      const stain=(1-smooth(.1,1.44,up))*(.23+.67*random())
      return stone.setHex(random()<.42?0x928777:0x756e66).lerp(random()<.34?damp:oxidized,stain).multiplyScalar(.69+.54*random()).getHex()
    }
    const rimPoint=(position,span)=>[span*Math.cos(position*Math.PI/steps),.42+(span-.65)*Math.sin(position*Math.PI/steps)]
    for(let block=0;block<steps;block++){
      const key=block===(steps-1)/2,start=block+.019,end=block+.981
      const outer=key?2.982:2.88,inner=key?2.402:2.48
      facing([rimPoint(start,inner),rimPoint(end,inner),rimPoint(end,outer),rimPoint(start,outer)],key?.183:.096+.021*random(),key?0xb9a995:stoneTint(rimPoint(start,inner)[1]))
    }
    for(const side of [-1,1]){
      const wing=(distance,lift,offset)=>vertex(side*(3+distance*1.75/8+offset),2.89-distance*2.35/8+lift,distance)
      for(let section=0;section<10;section++){
        const start=section*.8+.007,finish=start+.786
        const paint=stoneTint(3)
        quad(paint,wing(start,.08,-.05),wing(start,.08,.48),wing(finish,.08,.48),wing(finish,.08,-.05))
        for(const offset of [-.05,.48])quad(paint,wing(start,-.048,offset),wing(finish,-.048,offset),wing(finish,.08,offset),wing(start,.08,offset))
        for(const depth of [start,finish])quad(0x514937,wing(depth,-.048,-.05),wing(depth,.08,-.05),wing(depth,.08,.48),wing(depth,-.048,.48))
        for(let row=0;row<9;row++){
          const top=-.04-.303*row,bottom=top-.29
          if(2.89-start*2.35/8+top<.1)break
          const inset=-.012-.025*random()
          quad(stoneTint(2.89-start*2.35/8+bottom),wing(start,top,inset),wing(finish,top,inset),wing(finish,bottom,inset),wing(start,bottom,inset))
        }
      }
      for(let row=0;row<3;row++){
        const bottom=.42-(row+1)*.32,top=bottom+.309
        facing([[side*2.48,bottom],[side*2.88,bottom],[side*2.88,top],[side*2.48,top]],.103,stoneTint(top))
      }
      for(let row=0;row<11;row++){
        const bottom=-.33+.3*row,top=bottom+.287
        let left=2.893
        while(left<7.98){
          const width=(row%2&&left===2.893?.39:.64)+random()*.39
          const right=left+width>7.62?7.993:left+width
          facing([[side*left,bottom],[side*right,bottom],[side*right,top],[side*left,top]],.027+random()*.036,stoneTint(top))
          left=right+.014
        }
      }
    }
    for(let index=-10;index<10;index++){
      const left=index*.8+.006,right=left+.788
      facing([[left,2.954],[right,2.954],[right,3.096],[left,3.096]],.126,stoneTint(3))
      quad(0x9a9181,vertex(left,3.096,-.005),vertex(right,3.096,-.005),vertex(right,3.096,-.39),vertex(left,3.096,-.39))
    }
  }
  const bridge=geometry(positions,colors,indices,detail?texture:null)
  bridge.computeVertexNormals()
  const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,map:detail?soilMap(false):null})
  const portal=new T.Mesh(bridge,material)
  portal.name=`eau-rouge-portal-${side}`
  portal.receiveShadow=detail
  const [east,south]=sample(station,0)
  land.group(east,south).add(portal)
  return {side,station,bridge,silhouette,east,south}
}

function streamBed(scene,land,settings){
  const {apex,across,along,course,level,width,start,end}=land.site
  const banks={points:[],uv:[],colors:[],indices:[]},water={points:[],uv:[],colors:[],indices:[]},shoals=[]
  const rouge=!!land.site.culvert
  const gravel=new T.Color(rouge?0x9e876c:0x95846a),weathered=new T.Color(rouge?0x72513a:0x655948),moss=new T.Color(0x5c6b39)
  const shallow=new T.Color(rouge?0x8b7653:0x7c856b),deep=new T.Color(rouge?0x485b50:0x3f625c),tone=new T.Color()
  const oxide=rouge?new T.Color(0xad592c):null
  const random=generator(70496),stones=[],matrix=new T.Object3D()
  const riverDetail=rouge&&settings.quality>.8
  const pebble=riverDetail?generator(92547):null,riverGravel=[]
  const sample=(distance,offset)=>{
    const side=course(distance)+offset
    return [apex.x+across*distance+along*side,apex.z+along*distance-across*side]
  }
  function strip(batch,distance,values,connect,light){
    const count=values.length
    for(let index=0;index<count;index++){
      const [offset,height,color]=values[index],current=batch.points.length/3
      const [east,south]=sample(distance,offset)
      batch.points.push(east,height,south);batch.uv.push(offset/11,distance/11)
      tone.copy(color)
      if(rouge&&(color===weathered||color===gravel||color===shallow)){
        const vein=.5+.28*Math.sin(.219*distance+offset)+.22*Math.cos(distance*.573-offset*.83)
        tone.lerp(oxide,vein*(color===weathered?.86:color===shallow?.32:.51))
      }
      tone.multiplyScalar(light*(.95+.11*Math.cos(distance*.69+offset*.18)))
      batch.colors.push(tone.r,tone.g,tone.b)
      if(connect&&index)batch.indices.push(current-count-1,current-1,current,current-count-1,current,current-count)
    }
  }
  const pending=[]
  function bedrock(batch,side,shift,travel){
    pending.push({batch,side,shift,travel,pose:matrix.matrix.clone(),paint:tone.clone()})
  }
  function settleRocks(row,connected){
    const count=row.length,first=banks.points.length/3-count
    if(connected)for(const {batch,side,shift,travel,pose,paint} of pending){
      const target=row[side<0?4:5][0]+side*shift
      let column=0
      while(column<count-2&&target>row[column+1][0])column++
      const lateral=(target-row[column][0])/(row[column+1][0]-row[column][0])
      const corner=(first+column)*3,previous=corner-count*3
      const lower=Math.min(lateral,travel),upper=Math.max(lateral,travel)
      const middle=travel>lateral?corner:previous+3
      for(let axis=0;axis<3;axis++){
        pose.elements[12+axis]=banks.points[previous+axis]*(1-upper)+banks.points[middle+axis]*(upper-lower)+banks.points[corner+3+axis]*lower
      }
      pose.elements[13]-=pose.elements[5]*.18
      batch.push([pose,paint])
    }
    pending.length=0
  }
  const portals=[]
  const stations=new Set()
  for(let distance=start;distance<end;distance+=settings.quality>.8?2:4)stations.add(distance)
  if(land.site.culvert){
    for(const side of [-1,1]){
      for(let distance=54;distance<121;distance+=2){
        const station=distance*side,[east,south]=sample(station,0)
        if(land.clearance(east,south)<64**2||land.groundAt(east,south)>level(station)-.14)continue
        portals.push(creekPortal(land,sample,station,side,settings))
        for(const offset of [-4,-2,0,1,2,4,6,8,12])stations.add(station+side*offset)
        if(riverDetail)for(let offset=1;offset<=22;offset+=.5)stations.add(station+side*offset)
        break
      }
    }
  }
  function joinGround(first,second){
    const points=banks.points
    const east=points[first],south=points[first+2],height=points[first+1]
    const low=land.groundMinimum(east,south,points[second]-east,points[second+2]-south,points[second+1]-height)
    const gap=Math.max(0,height-low+.08)
    points[first+1]-=gap;points[second+1]-=gap
  }
  function bankRow(distance,row,connect,light,bury=false){
    strip(banks,distance,row,connect,light)
    const stride=row.length*3,last=banks.points.length-3,first=banks.points.length-stride
    if(connect){
      joinGround(first-stride,first)
      joinGround(last-stride,last)
    }
    if(bury)for(let index=first;index<last;index+=3)joinGround(index,index+3)
  }
  function taper(distance,row,connect,light){
    const next=distance+(connect?1.5:-1.5)
    const edge=row.map(([offset])=>{
      const [east,south]=sample(next,offset)
      return [offset,land.groundAt(east,south)-.18,moss]
    })
    bankRow(next,edge,connect,light,true)
  }
  const sections=[...stations].sort((first,second)=>first-second).map(distance=>{
    const [east,south]=sample(distance,0)
    const clearance=Math.sqrt(land.clearance(east,south)),surface=level(distance)
    const portal=portals.find(mouth=>mouth.side*distance>0)
    const exit=portal?(distance-portal.station)*portal.side:Infinity
    if(exit< -4||clearance<53||land.groundAt(east,south)>surface+.7)return
    return {distance,clearance,surface,portal,exit}
  })
  for(const [index,section] of sections.entries()){
    if(!section||(!sections[index-1]&&!sections[index+1]))continue
    const {distance,clearance,surface,portal,exit}=section
    const adjacent=!!sections[index-1],opening=!adjacent&&exit!==-4,closing=!sections[index+1]&&exit!==-4
    const inlet=Math.min(1,smooth(53,83,clearance),smooth(start,start+23,distance),1-smooth(end-24,end,distance))
    const span=T.MathUtils.lerp(2.19,width(distance)*inlet+.1,smooth(1,15,exit))
    const light=.11+.89*smooth(-3.8,4.7,exit)
    const bankside=[],edges=[]
    const shallows=[]
    for(const side of [-1,1]){
      const edge=riverDetail?Math.max(.09,span+smooth(0,4,exit)*(.14*Math.cos(distance*1.64+side)+.062*Math.sin(distance*4.3+side*2))):span
      edges.push(edge+.3)
      const lip=edge+1.2+.55*Math.sin(distance*.32+side)
      const [landEast,landSouth]=sample(distance,18*side)
      const ground=land.groundAt(landEast,landSouth)
      const shore=[[edge*side,surface+(opening||closing?.09:-.18),weathered],[(edge+.36)*side,surface+.13,gravel],
        [lip*side,surface+.4+.09*Math.cos(distance+side),gravel],[side*Math.max(9,lip+2.4),surface+.93,moss],[side*18,ground-.67,moss]]
      bankside.push(...(side<0?shore.reverse():shore))
      if(riverDetail&&exit>0&&exit<=22)for(let index=0;index<6;index++){
        const shift=.055+pebble()*.69,travel=pebble(),size=.056+pebble()**2*.19
        matrix.rotation.set(pebble()*.29,Math.PI*pebble(),pebble()*.39-.21)
        matrix.scale.set(size,size*(.27+pebble()*.33),size*.72)
        matrix.updateMatrix()
        tone.setHex(index%2?0x545450:0x89837a).lerp(oxide,pebble()*.55).multiplyScalar(light)
        bedrock(riverGravel,side,shift,travel)
      }
      const outcrop=settings.quality>.8&&inlet>.61&&exit>5&&random()<(riverDetail&&exit<=22?.16:.56)
      const churn=portal?.side===1?smooth(0,3,exit)*(1-smooth(4,14,exit)):0
      shallows.push(Math.max(outcrop?.98:.11,.89*churn)*light*(riverDetail?.64+pebble()*.17:1))
      if(outcrop){
        const count=2+Math.floor(random()*4)
        for(let index=0;index<count;index++){
          const travel=random(),offset=random()*.91-.14
          const size=.14+random()**2*.73
          matrix.scale.set(size*(1+random()*.47),size*((rouge?.24:.41)+random()*.39),size*.84)
          matrix.rotation.set(.19*random(),Math.PI*random(),random()*.38-.19)
          matrix.updateMatrix()
          tone.copy(gravel).lerp(weathered,random()).multiplyScalar(.59+.52*smooth(0,.65,offset))
          if(rouge&&index%2===0)tone.setHex(index===0?0x565555:0x807d78).lerp(oxide,.21*(1-smooth(.08,.6,offset)))
          bedrock(stones,side,offset,travel)
        }
      }
    }
    if(opening)taper(distance,bankside,false,light)
    bankRow(distance,bankside,adjacent||opening,light)
    settleRocks(bankside,adjacent)
    if(closing)taper(distance,bankside,true,light)
    strip(water,distance,[[-edges[0],surface,shallow],[0,surface+.017,deep],[edges[1],surface,shallow]],adjacent,light)
    shoals.push(shallows[0],0,shallows[1])
  }
  if(!water.indices.length)return
  let rocks
  if(stones.length||riverGravel.length){
    rocks=new T.InstancedMesh(new T.DodecahedronGeometry(),new T.MeshStandardMaterial({roughness:.67}),stones.length+riverGravel.length)
    rocks.name=rouge?'eau-rouge-rocks':'lambro-rocks'
    const fall=(level(start)-level(end))/(end-start)
    const heightPlane=new T.Vector4(across*fall,1,along*fall,-level(0)-fall*(across*apex.x+along*apex.z))
    rocks.material.customProgramCacheKey=()=>`creek-stones-${settings.wet}`
    rocks.material.onBeforeCompile=shader=>{
      shader.uniforms.creekLevel={value:heightPlane}
      shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
        uniform vec4 creekLevel;
        varying float stoneHeight;`).replace('#include <project_vertex>',`#include <project_vertex>
        stoneHeight=dot(creekLevel,instanceMatrix*vec4(transformed,1.));`)
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
        varying float stoneHeight;`).replace('#include <color_fragment>',`#include <color_fragment>
        float tideWet=1.-smoothstep(.025,${settings.wet?'.34':'.165'}+fwidth(stoneHeight),stoneHeight);
        diffuseColor.rgb*=mix(vec3(1.),vec3(.54,.61,.57),tideWet);`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,.23,tideWet);`)
    }
    stones.concat(riverGravel).forEach(([transform,tint],index)=>{rocks.setMatrixAt(index,transform);rocks.setColorAt(index,tint)})
    land.group(apex.x,apex.z).add(rocks)
  }
  const outcrops=stones.length
  for(const batch of [banks,water]){
    const mesh=geometry(batch.points,batch.colors,batch.indices,batch.uv);mesh.computeVertexNormals()
    const material=batch===water?new T.MeshStandardMaterial({vertexColors:true,roughness:riverDetail?.19:.31,metalness:.15,side:T.DoubleSide,bumpMap:ripples(),bumpScale:riverDetail?.087:.041}):
      new T.MeshLambertMaterial({vertexColors:true,map:soilMap(false),side:T.DoubleSide})
    const surface=new T.Mesh(mesh,material)
    surface.name=(rouge?'eau-rouge':'lambro')+(batch===water?'-stream':'-bank')
    land.group(apex.x,apex.z).add(surface)
    if(batch===banks){
      mesh.computeBoundingBox()
      land.group.include(apex.x,apex.z,mesh.boundingBox)
      if(settings.quality>.8){
        const shoreWet=new Int16Array(batch.uv.length)
        for(let index=0;index<shoreWet.length;index+=2){
          const height=batch.points[index*1.5+1]-level(batch.uv[index+1]*11)
          const margin=1-smooth(1.7,8,Math.abs(batch.uv[index]*11)-width(batch.uv[index+1]*11))
          shoreWet[index]=Math.round(32767*margin)
          shoreWet[index+1]=T.MathUtils.clamp(Math.round(height*512),-32767,32767)
        }
        mesh.setAttribute('shoreWet',new T.BufferAttribute(shoreWet,2,true))
        shorelineSediment(material,settings.wet,settings.reflections!==false)
      }
    }
    if(batch===water){
      mesh.setAttribute('surf',new T.Float32BufferAttribute(shoals,1))
      const flow=settings.quality>.8?crossRipples(material,null,true,settings.wet):null
      const previous=scene.userData.update
      scene.userData.update=sim=>{
        previous?.(sim)
        if(riverDetail){
          let nearest=Infinity
          for(const {bridge,silhouette,east,south} of portals){
            const distance=(sim.x-east)**2+(sim.z-south)**2
            nearest=Math.min(nearest,distance)
            if(distance<150**2)bridge.setDrawRange(0,bridge.index.count)
            else if(distance>174**2)bridge.setDrawRange(0,silhouette)
          }
          if(rocks&&nearest<104**2)rocks.count=rocks.instanceMatrix.count
          else if(rocks&&nearest>122**2)rocks.count=outcrops
        }
        const time=sim.clock??0
        material.bumpMap.offset.set(0,(-time*.084)%1)
        flow?.set((time*.071)%1,(-time*.091)%1,time)
      }
    }
  }
}

let fieldGrass
function roughGrass(material,wet,drySlope=false,dryLake=false){
  fieldGrass??=texture(256,256,ctx=>{
    const random=generator(47562),noise=field(46781)
    ctx.fillStyle='#a7a7a7';ctx.fillRect(0,0,256,256)
    for(let patch=0;patch<3200;patch++){
      const east=random()*256,south=random()*256
      const heading=(noise(east,south,32,7,7)-.5)*3.9
      const stem=2.7+random()*5.7,shade=random()
      for(let blade=0;blade<4;blade++){
        const angle=heading+(random()-.5)*2.7
        const start=east+random()*5-2.5,base=south+random()*5-2.5
        const length=stem*(.51+random()*.55)
        const side=Math.sin(angle)*length,run=Math.cos(angle)*length
        ctx.strokeStyle=shade<.073?'#e6c67e9c':blade===0?'#565031a6':blade===3?'#dfedcf9c':'#adbca175'
        ctx.lineWidth=.69+random()*.9
        ctx.beginPath()
        for(const offset of east<13?[0,256]:east>243?[0,-256]:[0]){
          for(const shift of south<13?[0,256]:south>243?[0,-256]:[0]){
            ctx.moveTo(start+offset,base+shift)
            ctx.lineTo(start+side+offset,base+run+shift)
          }
        }
        ctx.stroke()
      }
    }
    ctx.putImageData(packSlopes(ctx.getImageData(0,0,256,256)),0,0)
  })
  fieldGrass.colorSpace=T.NoColorSpace
  fieldGrass.wrapS=fieldGrass.wrapT=T.RepeatWrapping
  const prior=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>`${key}-rough-grass-${drySlope}`
  material.onBeforeCompile=shader=>{
    prior.call(material,shader)
    shader.uniforms.roughGrassMap={value:fieldGrass}
    shader.uniforms.grassMoisture={value:wet?1:0}
    groundPosition(shader)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      uniform sampler2D roughGrassMap;
      uniform float grassMoisture;`).replace('#include <color_fragment>',`#include <color_fragment>
      vec2 grassUv=groundPoint.xz*.337;
      float distanceFade=1.-smoothstep(56.,148.,length(vViewPosition));
      float coverage=smoothstep(.005,.04,diffuseColor.g-diffuseColor.r)*distanceFade;
      ${drySlope?`
      float hay=smoothstep(.014,.064,diffuseColor.g-diffuseColor.b)*smoothstep(.015,.092,diffuseColor.r-diffuseColor.b);
      coverage=max(coverage,hay*distanceFade);`:''}
      ${dryLake?'coverage*=1.-lakeBand;':''}
      vec2 gradX=dFdx(grassUv),gradY=dFdy(grassUv);
      if(coverage>.001){
        vec3 litter=textureGrad(roughGrassMap,grassUv,gradX,gradY).rgb;
        vec3 mottling=textureGrad(map,grassUv*.238,gradX*.238,gradY*.238).rgb;
        vec2 grassSlope=litter.rb-128./255.;
        vec3 growth=vec3(.736,.721,.756)+litter.g*vec3(.645,.68,.604)+(mottling-.41)*.49;
        ${drySlope?`
        mat2 strawBasis=mat2(.71,-.5,.42,.71);
        vec3 straw=textureGrad(roughGrassMap,strawBasis*grassUv,strawBasis*gradX,strawBasis*gradY).rgb;
        float dryMatter=straw.g;
        float exposed=1.-smoothstep(.28,.46,mottling.r+.2*(dryMatter-.4));
        grassSlope=mix(grassSlope,(straw.rb-128./255.)*strawBasis,.67*hay);
        vec3 stalkColor=vec3(.731,.682,.61)+dryMatter*vec3(.83,.86,.97)+(mottling-.41)*.42;
        growth=mix(growth,mix(stalkColor,vec3(.79,.71,.67)+litter.g*.26,exposed),hay);`:''}
        growth*=mix(vec3(1.),vec3(.76,.83,.88),grassMoisture);
        soilSlope.xz+=coverage*grassSlope*(.82-.24*grassMoisture);
        diffuseColor.rgb*=mix(vec3(1.),growth,coverage);
      }`)
  }
}

function shorelineSediment(material,wet,reflect){
  const prior=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>`${key}-shoreline-sediment-${!!wet}-${reflect}`
  material.onBeforeCompile=shader=>{
    prior.call(material,shader)
    groundPosition(shader)
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      attribute vec2 shoreWet;
      varying vec2 vShoreWet;`).replace('#include <begin_vertex>',`#include <begin_vertex>
      vShoreWet=shoreWet;`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec2 vShoreWet;`).replace('#include <color_fragment>',`#include <color_fragment>
      vec3 bankDx=dFdx(groundPoint),bankDy=dFdy(groundPoint);
      float bankHeight=vShoreWet.y*(32767./512.);
      float bankPixel=fwidth(bankHeight);
      float bankMask=smoothstep(.035,.35,vShoreWet.x)*(1.-smoothstep(.22,${wet?'1.04':'.64'},bankHeight));
      float bankFilm=0.;
      if(bankMask>.001){
        float grain=textureGrad(map,groundPoint.xz*.089,bankDx.xz*.089,bankDy.xz*.089).g-.51;
        float mark=bankHeight+.13*grain+.037*sin(dot(groundPoint.xz,vec2(.77,-.39)));
        float tideMark=1.-smoothstep(.015,.071+bankPixel,abs(mark-.135));
        float stain=bankMask*clamp(.72+.84*grain,0.,1.);
        vec3 slope=cross(bankDx,bankDy);
        float level=smoothstep(.976,.999,abs(slope.y)/max(.0000001,length(slope)));
        float hollows=grain+.085*sin(dot(groundPoint.xz,vec2(.61,.37)));
        bankFilm=bankMask*level*(1.-smoothstep(.025,${wet?'.54':'.28'},mark))*(1.-smoothstep(-.13,.11,hollows));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.23,.173,.091),.32*stain);
        diffuseColor.rgb+=vec3(.074,.064,.047)*tideMark*bankMask;
        diffuseColor.rgb*=1.-${wet?'.27':'.15'}*bankFilm;
      }`)
    if(reflect)shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      if(bankFilm>.001){
        float incidence=clamp(abs(cameraPosition.y-groundPoint.y)/max(.01,length(vViewPosition)),0.,1.);
        float filmFresnel=.02+.98*pow(1.-incidence,5.);
        vec3 skyLight=mix(vec3(.38,.42,.44),${wet?'vec3(.21,.26,.31)':'vec3(.17,.32,.53)'},incidence);
        outgoingLight=mix(outgoingLight,skyLight,filmFresnel*bankFilm*${wet?'.58':'.29'});
      }
      #include <opaque_fragment>`)
  }
}

function cuttings(path,land,settings){
  const {track,points,step}=path
  if(track.city||track.oval)return
  const wall=track.width+5.52,sections=new Map(),joins=[]
  const length=points.length*step,repeat=length/Math.round(length/12)
  const frequency=rate=>Math.round(length*rate/tau)*tau/length
  const drainage=frequency(.061),patch=frequency(.135),flecks=frequency(.719)
  const tones=(track.id==='US9'?[0xc9a466,0xb29557,0x826344,0xb19a69,0xc4a568]:track.desert?[0xe8c794,0xc8ac8d,0xb59b7a,0xd0b087,0xd9b580]:[0x809362,0x617247,0x594f39,0x768056,0x788953]).map(value=>new T.Color(value))
  const wetness=settings.wet?.74:1
  const lipTone=new T.Color(),toeTone=new T.Color(),transition=new T.Color()
  function contour(point,side,station){
    if(Math.abs(point.curve)>.016)return
    if(land.bankToe?.(point,side))return
    const span=44+(point.width??track.width)-track.width
    const high=roadHeight(point,side*span,wall)-3.82
    const across=point.rx*side,along=point.rz*side
    const east=point.x+span*across,south=point.z+span*along
    const toeEast=east+9*across,toeSouth=south+9*along
    if(land.clearance(east,south)<35**2||land.clearance(toeEast,toeSouth)<34**2||land.waterAt(toeEast,toeSouth)>.08)return
    const low=land.groundAt(toeEast,toeSouth)
    if(low>high+2.7||low<high-12)return
    const width=1.45+.34*Math.sin(station*drainage+side)
    const lip=high-.14,ditch=Math.min(high-.39,T.MathUtils.lerp(high,low,.29))
    const rise=T.MathUtils.lerp(ditch,low,.38)-.07
    const shape=[[0,high],[.72,lip],[width,ditch],[3.94,rise],[9,low-.42]]
    return {east,south,across,along,shape,station,toeEast,toeSouth}
  }
  function lowerToe(sample,gap){
    sample.shape[4][1]-=gap
    if(sample.section)sample.section.positions[(sample.start+4)*3+1]=sample.shape[4][1]
  }
  function append(section,sample,side,station){
    const {positions,colors,uv}=section,start=positions.length/3
    const {east,south,across,along,shape}=sample
    const variation=1+.084*Math.sin(sample.station*patch+side)+.038*Math.sin(sample.station*flecks)
    if(land.contact){
      lipTone.copy(land.contact(east,south).tone)
      toeTone.copy(land.contact(sample.toeEast,sample.toeSouth).tone)
    }
    for(let strip=0;strip<5;strip++){
      const offset=shape[strip][0],height=shape[strip][1]
      positions.push(east+across*offset,height,south+along*offset)
      uv.push(offset/12,station/repeat)
      transition.copy(tones[strip]).multiplyScalar(variation*(strip===2?wetness:1))
      if(land.contact){
        if(strip<2)transition.lerp(lipTone,strip===0?.77:.46)
        if(strip>2)transition.lerp(toeTone,strip===4?1:.62)
      }
      colors.push(transition.r,transition.g,transition.b)
    }
    if(sample.section)joins.push([sample.section,sample.start,section,start])
    sample.section=section;sample.start=start
    return start
  }
  function connect(from,to,side,station){
    const foot=from.shape[4][1]
    const low=land.groundMinimum(from.toeEast,from.toeSouth,to.toeEast-from.toeEast,to.toeSouth-from.toeSouth,to.shape[4][1]-foot)
    const gap=foot-low+.08
    if(gap>0){lowerToe(from,gap);lowerToe(to,gap)}
    const region=land.group(from.east,from.south)
    if(!sections.has(region))sections.set(region,{positions:[],colors:[],indices:[],uv:[]})
    const section=sections.get(region),{indices}=section
    const start=from.section===section?from.start:append(section,from,side,from.station)
    append(section,to,side,station)
    for(let strip=0;strip<4;strip++){
      const base=start+strip
      if(side>0)indices.push(base,base+1,base+5,base+5,base+1,base+6)
      else indices.push(base,base+5,base+1,base+1,base+5,base+6)
    }
  }
  for(const side of [-1,1]){
    const first=contour(path.get(0),side,0)
    let from=first
    for(let index=1;index<=points.length;index++){
      const to=index===points.length?first:contour(path.get(index),side,index*step)
      if(from&&to)connect(from,to,side,index*step)
      from=to
    }
  }
  const material=new T.MeshLambertMaterial({map:soilMap(track.desert),vertexColors:true,side:T.DoubleSide})
  const cover=dressGround(material,track,settings)
  if(cover){
    if(!track.desert){
      roughGrass(material,settings.wet,track.id==='US9')
      terrainRelief(material)
    }
    material.createNativeMaterial=params=>nativeGround(params,{wet:settings.wet,cover,grass:!track.desert&&fieldGrass,hay:track.id==='US9'})
  }
  for(const [region,section] of sections){
    const {positions,colors,indices,uv}=section
    const surface=geometry(positions,colors,indices,uv)
    const bank=new T.Mesh(surface,material)
    bank.name='terrain-cutting'
    bank.receiveShadow=settings.quality>.8
    surface.computeVertexNormals();section.normal=surface.attributes.normal;region.add(bank)
  }
  const average=new T.Vector3(),neighbor=new T.Vector3()
  for(const [before,last,after,first] of joins){
    for(let strip=0;strip<5;strip++){
      average.fromBufferAttribute(before.normal,last+strip)
      neighbor.fromBufferAttribute(after.normal,first+strip)
      average.add(neighbor).normalize()
      before.normal.setXYZ(last+strip,average.x,average.y,average.z)
      after.normal.setXYZ(first+strip,average.x,average.y,average.z)
    }
  }
}

function cornicheReflection(){
  return `
    vec2 site=vec2(${rahmah.east.toFixed(3)},${rahmah.south.toFixed(3)})-bayWorld.xz;
    if(dot(site,site)<72000.){
      vec2 platformDist=abs(site)-vec2(27.,37.);
      float waterGap=length(max(platformDist,vec2(0.)));
      float crest=sin(dot(bayWorld.xz,vec2(-2.2,1.65))+crossHeight*134.);
      outgoingLight*=.57+.43*smoothstep(.2,7.,waterGap+crest*.46);
      outgoingLight+=vec3(.11,.15,.15)*(1.-smoothstep(.06,.44,abs(waterGap-.71+crest*.29)));
      vec3 ray=normalize(bayRay);
      vec2 inverseRay=sign(ray.xz)/max(abs(ray.xz),vec2(.0001));
      vec2 wallA=(site-vec2(24.,34.))*inverseRay,wallB=(site+vec2(24.,34.))*inverseRay;
      vec2 entry=min(wallA,wallB),exitPoint=max(wallA,wallB);
      float travel=max(entry.x,entry.y),farSide=min(exitPoint.x,exitPoint.y);
      float wallHeight=bayWorld.y+travel*ray.y;
      float front=smoothstep(-.4,.6,farSide-travel)*smoothstep(-.1,.5,travel);
      vec2 strike=ray.xz*travel-site;
      float bay=entry.x>entry.y?strike.y:strike.x;
      float columns=smoothstep(.21,.61,cos(bay*1.57));
      float bands=smoothstep(6.,9.2,wallHeight+2.4*columns);
      vec3 walls=mix(vec3(.12,.17,.18),vec3(.69,.69,.61),max(columns,bands));
      walls=mix(vec3(.06,.12,.13),walls,smoothstep(-.64,.19,wallHeight));
      float top=10.6+1.04*cos(bay*1.42);
      float mask=front*(1.-smoothstep(top-.4,top+.54,wallHeight));
      outgoingLight=mix(outgoingLight,walls,.41*mask);
      vec3 center=vec3(site.x,14.8-bayWorld.y,site.y);
      float projection=dot(center,ray);
      vec3 residual=center-ray*projection;
      float gap=169.-dot(residual,residual);
      float up=bayWorld.y+ray.y*(projection-sqrt(max(0.,gap)));
      float dome=smoothstep(0.,4.,projection)*smoothstep(-8.,12.,gap)*smoothstep(10.,14.,up)*(1.-mask);
      outgoingLight=mix(outgoingLight,vec3(.021,.237,.31),dome*.48);
      vec2 tower=site+vec2(19.,-27.);
      float approach=dot(tower,ray.xz)/max(.001,dot(ray.xz,ray.xz));
      float height=bayWorld.y+approach*ray.y;
      float radius=2.24*(1.-.81*smoothstep(31.,45.,height));
      float minaret=1.-smoothstep(radius-.32,radius+.34,length(tower-ray.xz*approach));
      minaret*=smoothstep(.1,1.,approach)*smoothstep(1.,3.,height)*(1.-smoothstep(44.,46.,height));
      outgoingLight=mix(outgoingLight,vec3(.65,.62,.51),minaret*.39);
    }`
}

function monacoReflection(shader,{docks,club,liner}){
  shader.uniforms.clubCenter={value:club.center}
  shader.uniforms.clubTiers={value:club.tiers}
  shader.uniforms.linerSite={value:liner?.outline??new T.Vector4(0,0,0,0)}
  shader.uniforms.linerRange={value:liner?.range??0}
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
    uniform vec4 clubCenter;
    uniform vec4 clubTiers[5];
    uniform vec4 linerSite;
    uniform float linerRange;
    ${harborSignal}
    float clubWall(vec2 start,vec2 course,float radius,float halfRun,float speedSquared){
      float side=course.x>0.?-radius:radius;
      float reach=(side-start.x)/(abs(course.x)>.0001?course.x:.0001);
      if(abs(course.x)>.0001&&reach>0.&&abs(start.y+reach*course.y)<=halfRun)return reach;
      float hit=158.;
      for(int end=0;end<2;end++){
        vec2 offset=vec2(start.x,start.y+(end==0?halfRun:-halfRun));
        float along=-dot(offset,course);
        float gap=along*along-speedSquared*(dot(offset,offset)-radius*radius);
        if(gap<0.||along<=0.)continue;
        float arrival=(along-sqrt(gap))/speedSquared;
        if(arrival>0.)hit=min(hit,arrival);
      }
      return hit;
    }`)
  const piers=docks.map(({east,south,angle,length,slips})=>{
    const sine=Math.sin(angle).toFixed(6),cosine=Math.cos(angle).toFixed(6)
    return `{
      vec2 axis=vec2(${sine},${cosine});
      vec2 origin=vec2(${east.toFixed(5)},${south.toFixed(5)})-bayWorld.xz;
      vec2 across=vec2(axis.y,-axis.x);
      vec2 halfSize=vec2(${slips?'2.1':'4.5'},${(length/2).toFixed(5)});
      vec2 center=vec2(dot(origin,across),dot(origin,axis)+halfSize.y);
      vec2 delta=abs(center)-halfSize;
      vec2 outside=max(delta,vec2(0.));
      dockSquared=min(dockSquared,dot(outside,outside));
      dockInterior=min(dockInterior,max(delta.x,delta.y));
      vec2 course=vec2(dot(bayRay.xz,across),dot(bayRay.xz,axis));
      vec2 speed=max(abs(course),vec2(.0001));
      if(all(lessThanEqual(delta,speed*min(wallReach,dockDistance)+vec2(.01)))){
        vec2 inverseCourse=(2.*step(vec2(0.),course)-1.)/speed;
        vec2 lower=(center-halfSize)*inverseCourse,upper=(center+halfSize)*inverseCourse;
        vec2 nearFace=min(lower,upper),farFace=max(lower,upper);
        float travel=max(nearFace.x,nearFace.y);
        float rise=bayRay.y*travel;
        if(travel>0.&&travel<dockDistance&&travel<min(farFace.x,farFace.y)&&rise>0.&&rise<1.84){
          float cap=smoothstep(1.43,1.56,rise);
          float stain=smoothstep(.04,.62,rise);
          vec3 wall=mix(vec3(.051,.067,.068),vec3(.17,.18,.21),stain);
          ${slips?`float bumper=min(abs(rise-.64)-.175,abs(rise-1.39)-.11);
          wall=mix(vec3(.046,.063,.071),wall,smoothstep(-.04,.04,bumper));`:''}
          dockColor=mix(wall,vec3(.54,.51,.45),cap);
          dockOpacity=.52*(1.-smoothstep(1.68,1.84,rise));
          dockDistance=travel;
        }
      }
      ${slips?'':`
      vec2 lamp=origin+axis*${(length-3.68).toFixed(2)};
      float approach=dot(lamp,bayRay.xz)/max(.001,dot(bayRay.xz,bayRay.xz));
      float height=approach*bayRay.y;
      float lateral=length(lamp-bayRay.xz*approach);
      float radius=mix(2.87,1.19,smoothstep(1.94,8.2,height));
      radius+=.76*smoothstep(7.68,7.97,height)*(1.-smoothstep(8.19,8.29,height));
      radius*=1.-smoothstep(10.41,11.31,height);
      float silhouette=(1.-smoothstep(radius-.31,radius+.42,lateral))*smoothstep(.1,2.3,approach);
      silhouette*=smoothstep(1.66,1.86,height)*(1.-smoothstep(10.95,11.31,height));
      vec3 paint=${Math.cos(angle)<0?'vec3(.54,.042,.028)':'vec3(.045,.26,.14)'};
      float stripe=smoothstep(5.31,5.55,height)*(1.-smoothstep(6.21,6.45,height))+smoothstep(8.11,8.29,height);
      float glazing=smoothstep(8.76,8.96,height)*(1.-smoothstep(10.06,10.26,height));
      if(approach<dockDistance&&silhouette>.001){
        dockColor=mix(mix(vec3(.67,.71,.67),paint,stripe),vec3(.13,.23,.28),glazing);
        if(glazing>.001){
          float eyeDistance=approach+length(cameraPosition-bayWorld);
          float lensRadius=length(cross(normalize(bayRay),vec3(lamp.x,9.51,lamp.y)));
          float depth=sqrt(max(0.,1.19*1.19-lateral*lateral)/max(.001,dot(course,course)));
          vec2 face=bayRay.xz*(approach-depth)-lamp;
          float angleCos=dot(normalize(face),axis);
          float third=angleCos*(4.*angleCos*angleCos-3.);
          float sixth=abs(2.*third*third-1.);
          float post=smoothstep(.925,.994,sixth)*(1.-smoothstep(12.,53.,eyeDistance));
          dockColor+=glazing*lanternLens(lensRadius,eyeDistance)*harborSignal(harborDrift.z,${Math.cos(angle)<0?'-1.':'1.'});
          dockColor=mix(dockColor,vec3(.033,.051,.060),glazing*post*.85);
        }
        dockDistance=approach;
        dockOpacity=silhouette*.46;
      }`}
    }`
  }).join('')
  return `
    vec2 clubOffset=bayWorld.xz-clubCenter.xy;
    bool byClub=dot(clubOffset,clubOffset)<219.*219.;
    bool byDocks=bayWorld.x>48.&&bayWorld.x<580.&&bayWorld.z>-453.&&bayWorld.z<268.;
    if(byDocks||byClub){
      float dockSquared=9801.,dockInterior=0.,dockDistance=157.,dockOpacity=0.;
      float wallReach=1.84/max(.0001,bayRay.y);
      vec3 dockColor=outgoingLight;
      if(byDocks){${piers}}
      vec2 shipLocal=bayWorld.xz-linerSite.xy;
      vec2 shipBand=max(abs(shipLocal)-linerSite.zw,vec2(0.));
      if(linerSite.z>0.&&dot(shipBand,shipBand)<dockDistance*dockDistance){
        vec2 shipEdge=vec2(shipLocal.x,max(0.,abs(shipLocal.y)-linerSite.w+linerSite.z));
        float shipGap=length(shipEdge)-linerSite.z;
        dockSquared=min(dockSquared,shipGap*shipGap);
        if(shipGap>0.&&bayRay.y>.0001){
          float speedSquared=max(.0001,dot(bayRay.xz,bayRay.xz));
          float travel=clubWall(shipLocal,bayRay.xz,linerSite.z,linerSite.w-linerSite.z,speedSquared);
          float rise=travel*bayRay.y;
          if(rise>7.46){
            float deck=min(4.,floor((rise-7.46)/2.78));
            float beam=deck>3.5?8.89:8.58-deck*.16;
            vec2 cabin=shipLocal-vec2(0.,1.1-deck*1.84);
            travel=clubWall(cabin,bayRay.xz,beam,52.-deck*2.74-beam,speedSquared);
            rise=travel*bayRay.y;
          }
          float tenderWall=(shipLocal.x<0.?-10.04:10.04)-shipLocal.x;
          float tenderRange=tenderWall/(abs(bayRay.x)>.0001?bayRay.x:.0001);
          float tenderRise=tenderRange*bayRay.y;
          float tenderSite=shipLocal.y+tenderRange*bayRay.z+16.;
          bool shipNear=length(cameraPosition.xz-linerSite.xy)<=linerRange;
          bool tender=shipNear&&tenderRange<travel&&tenderRise>8.64&&tenderRise<10.63&&tenderSite> -3.6&&tenderSite<42.88
            &&abs(mod(tenderSite+4.91,9.82)-4.91)<3.6;
          if(tender){travel=tenderRange;rise=tenderRise;}
          if(travel<dockDistance&&rise<21.34){
            float row=mod(max(0.,rise-7.46),2.78);
            float glass=smoothstep(.64,.88,row)*(1.-smoothstep(2.12,2.33,row));
            vec3 ivory=vec3(.73,.7,.61);
            dockColor=mix(vec3(.028,.067,.107),ivory,smoothstep(5.22,5.48,rise));
            dockColor=tender?vec3(.68,.16,.027):mix(dockColor,vec3(.053,.103,.126),glass);
            dockOpacity=.51-.14*smoothstep(17.6,21.34,rise);
            dockDistance=travel;
          }else if(rise>=21.34&&dockDistance*bayRay.y>21.34&&shipGap*bayRay.y<29.){
            float bridge=clubWall(shipLocal+vec2(0.,16.),bayRay.xz,6.72,17.86,speedSquared);
            float level=bridge*bayRay.y;
            if(bridge<dockDistance&&level>=21.34&&level<23.94){
              float windows=smoothstep(21.86,22.09,level)*(1.-smoothstep(23.54,23.81,level));
              dockColor=mix(vec3(.66,.65,.57),vec3(.038,.083,.112),windows);
              dockOpacity=.37*(1.-smoothstep(23.78,23.94,level));
              dockDistance=bridge;
            }
            float funnel=clubWall(shipLocal-vec2(0.,15.),bayRay.xz,3.24,2.53,speedSquared);
            level=funnel*bayRay.y;
            if(funnel<dockDistance&&level>=21.34&&level<28.67){
              float stripe=smoothstep(25.77,26.,level)*(1.-smoothstep(26.23,26.46,level));
              dockColor=mix(vec3(.039,.092,.118),vec3(.71,.68,.61),stripe);
              dockOpacity=.37*(1.-smoothstep(28.18,28.67,level));
              dockDistance=funnel;
            }
            if(shipNear&&dockDistance*bayRay.y>25.84){
              float raySquared=dot(bayRay,bayRay);
              for(int cap=0;cap<2;cap++){
                vec3 radar=vec3(-shipLocal.x,27.4,-shipLocal.y+(cap==0?-31.:-19.));
                float nearest=dot(radar,bayRay)/raySquared;
                vec3 residual=radar-bayRay*nearest;
                float chord=1.55*1.55-dot(residual,residual);
                if(chord<=0.)continue;
                float dome=nearest-sqrt(chord/raySquared);
                if(dome>0.&&dome<dockDistance){
                  dockColor=vec3(.74,.73,.66);
                  dockOpacity=.32*smoothstep(0.,.66,chord);
                  dockDistance=dome;
                }
              }
            }
          }
        }
      }
      vec2 forward=vec2(clubCenter.w,-clubCenter.z);
      vec2 clubLocal=vec2(-dot(clubOffset,clubCenter.zw),dot(clubOffset,forward));
      vec2 baseDelta=vec2(clubLocal.x,max(0.,abs(clubLocal.y)-clubTiers[0].w));
      float shoreGap=length(baseDelta)-clubTiers[0].z+.3;
      dockSquared=min(dockSquared,shoreGap*shoreGap);
      bool clubHit=false;
      if(byClub&&shoreGap>0.&&shoreGap<dockDistance&&bayRay.y>.0001){
        vec2 course=vec2(-dot(bayRay.xz,clubCenter.zw),dot(bayRay.xz,forward));
        float speedSquared=max(.0001,dot(course,course));
        for(int layer=0;layer<5;layer++){
          float bottom=layer==0?0.:1.824+float(layer-1)*4.1;
          float top=layer==0?1.824:bottom+4.1;
          if(bottom>=dockDistance*bayRay.y)break;
          if(shoreGap*bayRay.y>top)continue;
          vec4 tier=clubTiers[layer];
          vec2 start=clubLocal-tier.xy;
          float inset=layer==0?.3:1.77;
          float run=tier.w-(layer==0?0.:2.55);
          float travel=clubWall(start,course,tier.z-inset,run,speedSquared);
          float rise=travel*bayRay.y;
          if(layer>0&&rise>top-.55){
            float slab=clubWall(start,course,tier.z,tier.w,speedSquared);
            float entry=max(slab,(top-.55)/bayRay.y);
            vec2 edge=start+course*entry;
            edge.y=max(0.,abs(edge.y)-tier.w);
            if(dot(edge,edge)>(tier.z+.01)*(tier.z+.01))continue;
            travel=entry;
            rise=entry*bayRay.y;
          }
          if(travel>=dockDistance||rise<bottom||rise>top)continue;
          if(layer==0){
            dockColor=mix(vec3(.045,.073,.081),vec3(.29,.3,.26),smoothstep(.05,.57,rise));
            dockColor=mix(dockColor,vec3(.65,.61,.53),smoothstep(1.37,1.6,rise));
          }else{
            float along=start.y+travel*course.y;
            float strip=smoothstep(.89,.99,cos(along*2.55));
            float trim=1.-smoothstep(.28,.47,rise-bottom)+smoothstep(3.45,3.77,rise-bottom);
            vec3 windowColor=mix(vec3(.039,.076,.11),vec3(.13,.19,.2),.5+.5*sin(along*1.38));
            dockColor=mix(windowColor,vec3(.64,.68,.67),max(trim,.34*strip));
          }
          dockDistance=travel;
          clubHit=true;
          dockOpacity=.46*(1.-smoothstep(12.,18.224,rise));
        }
      }
      vec2 margin=min(bayWorld.xz-vec2(48.,-453.),vec2(580.,268.)-bayWorld.xz);
      float coverage=(clubHit?1.:smoothstep(0.,26.,min(margin.x,margin.y)))*(1.-smoothstep(78.,157.,dockDistance));
      outgoingLight=mix(outgoingLight,dockColor,dockOpacity*coverage);
      float crest=sin(dot(bayWorld.xz,vec2(1.11,1.42))+crossHeight*192.);
      float edgeGap=sqrt(dockSquared)+dockInterior;
      float waterGap=edgeGap+.23*crest;
      outgoingLight*=.47+.53*smoothstep(.23,5.9,waterGap);
      float dockSheen=1.-smoothstep(.03,.32,abs(waterGap-.5));
      float nearDock=1.-smoothstep(55.,132.,length(bayWorld-cameraPosition));
      float undercut=1.-smoothstep(.04,.54,edgeGap+.056*crest);
      outgoingLight*=1.-.32*undercut*nearDock;
      outgoingLight+=vec3(.031,.044,.043)*dockSheen*nearDock;
    }`
}

function jiadingReflection(){
  const facades=jiadingPlots.map(({east,south,width})=>`vec3(${east}.,${south.toFixed(3)},${width/2}.)`).join(',')
  return `if(bayWorld.z>0.){
    const vec3 lodges[${jiadingPlots.length}]=vec3[${jiadingPlots.length}](${facades});
    float gap=abs(bayWorld.z-140.)-2.68;
    vec2 direction=sign(bayRay.xz)/max(abs(bayRay.xz),vec2(.0001));
    float nearest=132.;
    vec3 facade=outgoingLight;
    int wing=int(clamp(floor((bayWorld.x+210.)/80.),1.,3.));
    for(int index=0;index<6;index++){
    vec3 site=lodges[2*wing-2+index];
    vec2 offset=site.xy-bayWorld.xz;
    vec2 apron=abs(offset)-vec2(site.z+2.5,12.65);
    gap=min(gap,length(max(apron,vec2(0.))));
    vec2 size=vec2(site.z,9.35);
    vec2 first=(offset-size)*direction,last=(offset+size)*direction;
    vec2 lower=min(first,last),upper=max(first,last);
    float nearFace=max(lower.x,lower.y),farFace=min(upper.x,upper.y);
    float altitude=bayWorld.y+nearFace*bayRay.y;
    if(nearFace>0.&&nearFace<nearest&&nearFace<farFace&&altitude<12.8&&altitude>-.99){
      nearest=nearFace;
      vec2 hit=bayRay.xz*nearFace-offset;
      float mullion=lower.x>lower.y?hit.y:hit.x;
      float band=smoothstep(.83,.97,cos(altitude*1.34));
      float frame=smoothstep(.79,.99,cos(mullion*1.71));
      facade=mix(vec3(.046,.119,.145),vec3(.64,.61,.54),max(band,frame));
      facade=mix(facade,vec3(.086,.103,.112),smoothstep(9.2,9.7,altitude));
    }
    }
    outgoingLight=mix(outgoingLight,facade,.39*(1.-smoothstep(57.,91.,nearest)));
    outgoingLight*=.45+.55*smoothstep(.15,5.5,gap+crossHeight*21.);
  }`
}

function albertReflection(shader,boathouse){
  shader.uniforms.lodgeFloor={value:boathouse}
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
    uniform float lodgeFloor;`)
  return `{
    if(bayWorld.z<-334.){
      float tide=sin(dot(bayWorld.xz,vec2(.87,1.73))+crossHeight*311.);
      for(int island=0;island<2;island++){
        vec2 center=island==0?vec2(669.,-536.):vec2(389.,-634.);
        vec2 ellipse=island==0?vec2(.74,1.):vec2(1.,.77);
        float radius=island==0?53.:28.;
        vec2 offset=(center-bayWorld.xz)*ellipse;
        vec2 course=bayRay.xz*ellipse;
        float scale=1./max(.001,dot(course,course));
        float nearest=dot(offset,course)*scale;
        vec2 delta=offset-nearest*course;
        float gap=radius*radius-dot(delta,delta);
        float travel=nearest-sqrt(max(0.,gap)*scale);
        float altitude=travel*bayRay.y;
        vec2 hit=bayWorld.xz+travel*bayRay.xz;
        float canopy=10.5+sin(hit.x*.43+hit.y*.56)*1.72+cos(hit.x*.18-hit.y*.29)*2.15;
        float coast=length(offset)-radius;
        float screen=smoothstep(-49.,84.,gap)*smoothstep(0.,1.5,travel);
        screen*=1.-smoothstep(canopy-2.,canopy+1.,altitude+tide);
        screen*=1.-smoothstep(46.,145.,travel);
        outgoingLight=mix(outgoingLight,vec3(.029,.071,.039),screen*.43);
        outgoingLight*=.71+.29*smoothstep(-.94,7.,coast+.18*tide);
      }
      if(bayWorld.x>677.&&bayWorld.z<-571.){
        float across=abs(bayWorld.x-808.);
        float beam=min(across,abs(across-19.));
        float finger=length(max(vec2(beam-1.52,abs(bayWorld.z+707.)-23.),vec2(0.)));
        float berth=length(max(vec2(beam-6.2,abs(bayWorld.z+684.)-1.27),vec2(0.)));
        outgoingLight*=.46+.54*smoothstep(.05,3.3,min(finger,berth)+.13*tide);
        if(bayRay.z<-.04){
          float reach=(-752.5-bayWorld.z)/bayRay.z;
          vec2 hit=bayWorld.xy+reach*bayRay.xy-vec2(808.,lodgeFloor);
          float top=4.93+3.57*(1.-smoothstep(17.2,19.1,abs(hit.x+9.)));
          float mask=(1.-smoothstep(28.7,31.1,abs(hit.x)))*(1.-smoothstep(top-.4,top+.48,hit.y));
          float shutters=smoothstep(-.83,-.35,cos((hit.x-3.5)*.8976))*(1.-smoothstep(3.45,3.69,hit.y));
          vec3 paint=mix(vec3(.54,.55,.46),vec3(.082,.163,.168),max(shutters,smoothstep(5.,5.36,hit.y)));
          outgoingLight=mix(outgoingLight,paint,mask*smoothstep(0.,4.,reach)*.45);
        }
      }
    }
  }`
}

function yasReflection(shader,anchor){
  shader.uniforms.yasOrigin={value:new T.Vector3(anchor.x,anchor.y,anchor.z)}
  shader.uniforms.yasRight={value:new T.Vector2(anchor.rx,anchor.rz)}
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
    uniform vec3 yasOrigin;
    uniform vec2 yasRight;`)
  return `{
    vec2 offset=yasOrigin.xz-bayWorld.xz;
    vec2 tangent=vec2(-yasRight.y,yasRight.x);
    float depth=dot(offset,tangent);
    float direction=dot(bayRay.xz,tangent);
    if(direction*depth>0.&&abs(direction)>.1){
      float travel=max(0.,abs(depth)-26.)/abs(direction);
      float across=dot(travel*bayRay.xz-offset,yasRight);
      float local=across/108.5,extent=abs(across);
      float flare=1.-.31*pow(abs(local),7.);
      float wing=smoothstep(1.,25.,extent)*(1.-smoothstep(65.,114.,extent));
      float height=8.+flare*(12.5+26.5*wing+3.1*local);
      float up=bayWorld.y+travel*bayRay.y-yasOrigin.y;
      float mask=smoothstep(0.,5.,travel)*(1.-smoothstep(178.,310.,travel));
      mask*=1.-smoothstep(height-1.4,height+1.4,up);
      mask*=1.-smoothstep(106.,109.,extent);
      float phase=(local+1.)*7.84+1.49*(up-8.)/max(1.,height-8.);
      float band=.5+.5*cos(phase-harborDrift.z*.61);
      vec3 glow=mix(vec3(.013,.33,.49),vec3(.42,.065,.48),band);
      vec3 walls=mix(vec3(.054,.118,.182),vec3(.32,.41,.47),smoothstep(.57,.92,cos(up*2.014)));
      vec3 canopy=vec3(.173,.201,.25)+glow*(.32+.41*band);
      outgoingLight=mix(outgoingLight,mix(walls,canopy,smoothstep(7.,10.,up)),.46*mask);
    }
    if(bayWorld.x< -560.&&bayWorld.z>562.){
      float edge=length(max(vec2(abs(bayWorld.x+795.)-2.15,abs(bayWorld.z-691.)-76.),vec2(0.)));
      for(int row=0;row<3;row++){
        float span=row==0?172.:row==1?213.:154.;
        vec2 distanceToFinger=abs(bayWorld.xz-vec2(-795.+span*.5,617.+float(row)*74.));
        edge=min(edge,length(max(distanceToFinger-vec2(span*.5,1.63),vec2(0.))));
      }
      outgoingLight*=.55+.45*smoothstep(.16,4.9,edge+.21*sin(bayWorld.x*1.3+crossHeight*212.));
    }
  }`
}

function caspianReflection(){
  const {east,south,angle}=crescentSite
  return `{
    if(bayWorld.z<40.){
      vec2 across=vec2(${Math.cos(angle).toFixed(6)},${(-Math.sin(angle)).toFixed(6)});
      vec2 along=vec2(-across.y,across.x);
      vec2 center=vec2(${east.toFixed(1)},${south.toFixed(1)})-bayWorld.xz;
      vec2 site=vec2(dot(center,across),dot(center,along));
      float island=length(site*vec2(1.,.47))-64.;
      float waterline=sin(dot(site,vec2(.64,.9))+crossHeight*226.);
      float bridge=length(max(abs(center-vec2(128.,0.))-vec2(69.5,6.7),vec2(0.)));
      outgoingLight*=.49+.51*smoothstep(.08,6.2,min(bridge,island)+.17*waterline);
      float slope=dot(bayRay.xz,across);
      if(slope*site.x>0.&&abs(slope)>.14){
        float travel=(abs(site.x)-24.)/abs(slope);
        float span=abs(dot(bayRay.xz,along)*travel-site.y),up=travel*bayRay.y-3.3;
        float shell=length(vec2(span/89.,up/166.));
        float opening=length(vec2(span/45.,up/111.));
        float arch=(1.-smoothstep(.992,1.01,shell))*smoothstep(.98,1.02,opening);
        float support=(1.-smoothstep(13.8,15.2,abs(span-68.)))*(1.-smoothstep(101.,103.,up));
        float base=(1.-smoothstep(31.,33.,abs(span-64.)))*(1.-smoothstep(16.,17.,up));
        float facade=max(arch,max(base,support))*smoothstep(-.45,.44,up);
        float glass=.5+.5*cos(up*1.36);
        vec3 finish=mix(vec3(.052,.12,.176),vec3(.19,.26,.29),glass);
        finish=mix(finish,vec3(.44,.49,.53),smoothstep(.93,1.,shell));
        float fade=smoothstep(.1,2.,travel)*(1.-smoothstep(210.,382.,travel));
        outgoingLight=mix(outgoingLight,finish,fade*facade*.49);
      }
    }
    float shore=85.5+64.*smoothstep(432.,1460.,bayWorld.z);
    float offshore=bayWorld.x-shore;
    if(offshore<330.&&bayWorld.z>0.&&bayWorld.z<2100.){
      float wave=sin(dot(bayWorld.xz,vec2(.92,2.14))+crossHeight*217.);
      float extent=smoothstep(43.,56.,bayWorld.z)*(1.-smoothstep(2045.,2059.,bayWorld.z));
      outgoingLight*=1.-extent*.39*(1.-smoothstep(5.2,14.,offshore+wave*.26));
      if(bayRay.x<-.12){
        float travel=(shore+5.48-bayWorld.x)/bayRay.x;
        float depth=bayWorld.z+bayRay.z*travel;
        float coast=85.5+64.*smoothstep(432.,1460.,depth);
        travel=(coast+5.48-bayWorld.x)/bayRay.x;
        vec2 hit=bayWorld.yz+bayRay.yz*travel;
        float lamp=abs(mod(hit.y+10.,20.)-10.);
        float pole=1.-smoothstep(.04,.31,lamp);
        float rail=1.-smoothstep(.04,.17,abs(hit.x-1.51));
        float light=(1.-smoothstep(.17,.52,lamp))*(1.-smoothstep(.14,.41,abs(hit.x-6.12)));
        float parapet=1.-smoothstep(.49,.76,hit.x);
        float ballast=max(rail,max(pole,parapet));
        vec3 tone=mix(vec3(.065,.074,.065),vec3(.31,.282,.225),parapet);
        tone=mix(tone,vec3(.74,.61,.32),light);
        float fade=smoothstep(0.,3.,travel)*(1.-smoothstep(60.,157.,travel));
        fade*=smoothstep(48.,52.,hit.y)*(1.-smoothstep(2049.,2052.,hit.y));
        fade*=1.-smoothstep(6.28,6.65,hit.x);
        outgoingLight=mix(outgoingLight,tone,.4*fade*max(light,ballast));
      }
      vec2 tower=vec2(${caspianTower.east.toFixed(2)},${caspianTower.south.toFixed(2)})-bayWorld.xz;
      float approach=dot(tower,bayRay.xz)/max(.001,dot(bayRay.xz,bayRay.xz));
      float altitude=bayWorld.y+approach*bayRay.y-${caspianTower.base.toFixed(2)};
      float offset=length(tower-approach*bayRay.xz);
      float radius=2.+4.7*exp(-.062*max(0.,altitude));
      float screen=smoothstep(59.7,60.3,altitude)*(1.-smoothstep(64.7,65.3,altitude));
      radius=mix(radius,3.9,screen)*(1.-smoothstep(65.,75.,altitude));
      float mask=1.-smoothstep(radius-.29,radius+.36,offset);
      mask*=smoothstep(0.,2.,approach)*(1.-smoothstep(145.,296.,approach));
      mask*=smoothstep(.1,.86,altitude)*(1.-smoothstep(74.,75.,altitude));
      float lattice=smoothstep(.63,.97,cos(altitude*1.047+offset*1.7));
      vec3 paint=mix(vec3(.35,.38,.39),vec3(.031,.051,.064),screen);
      outgoingLight=mix(outgoingLight,paint,mask*(.13+.31*max(lattice,screen)));
    }
  }`
}

function rowingReflection(){
  return `{
    vec2 lane=vec2(bayWorld.x+184.+bayWorld.z*.066,bayWorld.z);
    if(abs(lane.x)<62.&&abs(lane.y-628.)<1104.){
      float swash=.13*sin(dot(lane,vec2(1.61,2.34))+crossHeight*236.);
      float bank=58.9-abs(lane.x);
      float end=abs(abs(lane.y-628.-lane.x*.066)-1006.);
      float bridge=length(max(vec2(abs(lane.x)-49.,end-1.22),vec2(0.)));
      float pontoon=length(max(vec2(abs(mod(lane.x,14.)-7.)-.82,abs(end-3.)-3.22),vec2(0.)));
      if(abs(lane.x)<41.&&abs(lane.y-628.-lane.x*.066)<1006.)bridge=min(bridge,pontoon);
      float platform=length(max(vec2(abs(abs(lane.x)-54.)-1.35,abs(mod(lane.y+497.,250.)-125.)-2.05),vec2(0.)));
      float shade=min(bank,min(bridge,platform));
      outgoingLight*=.46+.54*smoothstep(.06,3.34,shade+swash);
      float course=bayRay.x+.066*bayRay.z;
      if(course<-.12&&lane.y>1320.){
        float travel=(-66.-lane.x)/course;
        float up=travel*bayRay.y;
        float station=lane.y+travel*bayRay.z;
        float crowd=smoothstep(1497.,1500.,station)*(1.-smoothstep(1632.,1634.,station));
        float seats=1.-smoothstep(6.1,6.63,up);
        float roof=1.-smoothstep(.16,.58,abs(up-12.37));
        float slats=smoothstep(-.19,.73,cos(up*11.22));
        vec3 paint=mix(vec3(.073,.12,.157),vec3(.34,.34,.291),slats);
        paint=mix(paint,vec3(.62,.67,.64),roof);
        float tower=(1.-smoothstep(4.46,5.49,abs(station-1645.)))*(1.-smoothstep(18.3,18.83,up));
        vec3 glazing=mix(vec3(.42,.42,.38),vec3(.057,.127,.157),smoothstep(14.,14.39,up));
        float fade=1.-smoothstep(81.,171.,travel);
        outgoingLight=mix(outgoingLight,mix(paint,glazing,tower),.43*fade*max(tower,crowd*max(seats,roof)));
      }
    }
  }`
}

function inlandReflection(shader,{field,projection,shoreline,wetland}){
  shader.uniforms.basinHeights={value:field}
  shader.uniforms.basinProjection={value:projection}
  shader.uniforms.basinDatum={value:shoreline}
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
    uniform sampler2D basinHeights;
    uniform float basinDatum;
    uniform vec4 basinProjection;`)
  return `{
    float coverage=0.;
    vec3 foliage=vec3(0.);
    float swell=sin(dot(bayWorld.xz,vec2(1.74,1.31))+crossHeight*203.);
    float lastTravel=0.;
    float lastDepth=0.;
    float ascent=max(.006,bayRay.y);
    float basinOffset=7.+bayWorld.y-basinDatum;
    vec2 nearShore=texture2D(basinHeights,(bayWorld.xz-basinProjection.xy)*basinProjection.zw).rg*85.-basinOffset;
    float shallow=1.-smoothstep(.12,3.8,-nearShore.x);
    float turbulence=.5+.5*cos(crossHeight*172.+swell*2.9);
    vec3 silt=mix(vec3(.068,.105,.04),vec3(.164,.151,.081),turbulence);
    outgoingLight=mix(outgoingLight,silt,shallow*.26*smoothstep(.07,.65,abs(sight.y)));
    ${wetland?`
    float columnDepth=max(0.,-nearShore.x);
    vec2 shallowCoords=(bayWorld.xz+sight.xz*columnDepth*.54+waveNormal.xz*.21-basinProjection.xy)*basinProjection.zw;
    vec2 shallows=texture2D(basinHeights,shallowCoords).ba;
    vec3 transmission=exp(-vec3(1.88,1.21,2.12)*columnDepth/max(.42,abs(sight.y)));
    vec3 bedColor=shallows.x*shallows.x*vec3(.69+shallows.y,.97,1.41-shallows.y);
    float swash=(1.-smoothstep(.03,.43,columnDepth))*(.7+.3*swell);
    outgoingLight=mix(outgoingLight,bedColor,transmission*.42*smoothstep(.02,.67,abs(sight.y)));
    outgoingLight*=1.-swash*.19;
    outgoingLight+=vec3(.058,.063,.037)*swash*turbulence*turbulence;`:''}
    for(int sampleIndex=0;sampleIndex<12;sampleIndex++){
      float stepIndex=float(sampleIndex);
      float travel=3.+5.*stepIndex+1.08*stepIndex*stepIndex;
      vec2 site=bayWorld.xz+bayRay.xz*travel;
      vec2 coords=(site-basinProjection.xy)*basinProjection.zw;
      if(any(lessThan(coords,vec2(0.)))||any(greaterThan(coords,vec2(1.))))break;
      vec4 terrainHit=texture2D(basinHeights,coords);
      vec2 horizon=terrainHit.rg*85.-basinOffset;
      float height=travel*ascent+swell*.28;
      float depth=horizon.y-height;
      if(depth>.55&&lastDepth<-.55&&coverage<.03){
        float fraction=clamp((.48-lastDepth)/(depth-lastDepth),.12,1.);
        float arrival=mix(lastTravel,travel,fraction);
        vec2 location=bayWorld.xz+bayRay.xz*arrival;
        vec4 shoreHit=texture2D(basinHeights,(location-basinProjection.xy)*basinProjection.zw);
        vec2 soil=shoreHit.rg*85.-basinOffset;
        float rise=ascent*arrival+swell*.28;
        if(soil.y>rise){
          terrainHit=shoreHit;
          horizon=soil;
          site=location;
          height=rise;
        }
      }
      lastDepth=depth;
      lastTravel=travel;
      float treetop=horizon.y-horizon.x;
      float leaves=smoothstep(.4,2.7,treetop);
      float crown=sin(site.x*1.45)*cos(site.y*.89)*leaves;
      float hit=smoothstep(-.55,.7,horizon.y-height+crown);
      if(hit>.03){
        float shade=.68+.26*smoothstep(-1.,9.,height)+.06*crown;
        vec3 color=mix(vec3(.139,.152,.082),vec3(.052,.104,.053),leaves);
        float liveLight=terrainHit.b*terrainHit.b;
        float warmth=2.*terrainHit.a-1.;
        vec3 reflectedTint=liveLight*vec3(1.+warmth*.78,1.03,.94-warmth*.75);
        color=mix(color,reflectedTint,.36);
        color=mix(color,vec3(.238,.284,.298),.18*smoothstep(55.,183.,travel));
        float opacity=hit*(1.-coverage);
        foliage+=opacity*shade*color;
        coverage+=opacity;
        if(coverage>.97)break;
      }
    }
    float fresnel=.24+.48*pow(1.-clamp(abs(sight.y),0.,1.),3.);
    outgoingLight=outgoingLight*(1.-coverage*fresnel)+foliage*fresnel;
  }`
}

function lloydCamps(site,material,shoreline){
  const pixels=new Uint8Array(1024*3*4),color=new T.Color()
  const map=new T.DataTexture(pixels,1024,3,T.RGBAFormat)
  map.magFilter=map.minFilter=T.LinearFilter;map.needsUpdate=true
  material.addEventListener('dispose',()=>map.dispose())
  site.camper=(east,south,base,shade)=>{
    const row=Math.round((site.across(east,south)-287)/15)
    const station=site.along(east,south)+512
    color.setHex(shade)
    for(let offset=Math.ceil(station-3.26);offset<=station+3.26;offset++){
      const start=(row*1024+offset)*4
      pixels[start]=color.r*255;pixels[start+1]=color.g*255;pixels[start+2]=color.b*255
      pixels[start+3]=T.MathUtils.clamp(Math.round((base-shoreline+2.86)*28),1,255)
    }
  }
  const {axis}=site
  return {map,axis:new T.Vector4(axis.x,axis.z,axis.rx,axis.rz),shoreline}
}

function lloydReflection(shader,{map,axis,shoreline}){
  shader.uniforms.lloydRows={value:map}
  shader.uniforms.lloydAxis={value:axis}
  shader.uniforms.lloydLevel={value:shoreline}
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
    uniform sampler2D lloydRows;
    uniform vec4 lloydAxis;
    uniform float lloydLevel;`)
  return `{
    vec2 inland=-lloydAxis.zw;
    vec2 forward=vec2(-inland.y,inland.x);
    vec2 origin=bayWorld.xz-lloydAxis.xy;
    float approach=dot(bayRay.xz,inland);
    if(approach>.07){
      float start=dot(origin,inland);
      float station=dot(origin,forward);
      float lateral=dot(bayRay.xz,forward);
      float fade=smoothstep(.07,.33,approach);
      float rise=bayWorld.y-lloydLevel;
      for(int lane=2;lane>=0;lane--){
        float travel=(287.+15.*float(lane)-start)/approach;
        float along=station+lateral*travel;
        vec4 camper=texture2D(lloydRows,vec2((along+512.5)/1024.,(float(lane)+.5)/3.));
        float below=camper.a*(255./28.)-(rise+travel*bayRay.y);
        float activeRoof=smoothstep(-.09,.21,below)*(1.-smoothstep(2.29,2.67,below));
        float sideGlass=smoothstep(.31,.58,below)*(1.-smoothstep(1.23,1.51,below));
        vec3 coach=mix(vec3(.63,.65,.58),vec3(.053,.091,.12),sideGlass);
        coach=mix(coach,camper.rgb,smoothstep(1.46,1.6,below)*(1.-smoothstep(1.77,1.93,below)));
        outgoingLight=mix(outgoingLight,coach,.33*fade*activeRoof*smoothstep(.13,.38,camper.a));
      }
      float walk=(258.-start)/approach;
      float top=rise+walk*bayRay.y;
      float support=abs(fract((station+lateral*walk+466.)/3.+.5)-.5);
      float rail=1.-smoothstep(.045,.19,abs(top-3.14));
      float wall=1.-smoothstep(2.22,2.41,top);
      float post=(1.-smoothstep(.011,.062,support))*(1.-smoothstep(3.13,3.29,top));
      float span=1.-smoothstep(424.,429.,abs(station+lateral*walk+40.));
      outgoingLight=mix(outgoingLight,vec3(.26,.27,.23),.31*fade*span*max(wall,max(rail,post)));
    }
  }`
}

function blackSea(track,site,material,wet){
  const mountain=mountainSurvey(track),samples=new Uint8Array(512)
  if(!wet)for(let index=0;index<samples.length;index++){
    const angle=(index+.5)*tau/samples.length
    const height=mountain(Math.sin(angle),-Math.cos(angle)).height
    samples[index]=Math.min(255,Math.round(height*2550))
  }
  const profile=new T.DataTexture(samples,samples.length,1,T.RedFormat)
  profile.magFilter=profile.minFilter=T.LinearFilter
  profile.wrapS=T.RepeatWrapping;profile.needsUpdate=true
  material.addEventListener('dispose',()=>profile.dispose())
  return {profile,...site}
}

function olympicReflection(shader,{profile,stadium,arena}){
  const footprint=site=>new T.Vector4(site.east,site.base,site.south,site.angle)
  shader.uniforms.blackSeaMountains={value:profile}
  shader.uniforms.fishtSite={value:footprint(stadium)}
  shader.uniforms.iceSite={value:footprint(arena)}
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
    uniform sampler2D blackSeaMountains;
    uniform vec4 fishtSite;
    uniform vec4 iceSite;
    vec3 shoreEllipse(vec3 origin,vec3 ray,vec4 site,vec2 radius){
      float angle=site.w;
      mat2 basis=mat2(cos(angle),sin(angle),-sin(angle),cos(angle));
      vec2 start=(basis*(origin.xz-site.xz))/radius;
      vec2 direct=(basis*ray.xz)/radius;
      float travel=-dot(start,direct)/max(1e-8,dot(direct,direct));
      float gap=length(start+travel*direct);
      float front=travel-sqrt(max(0.,1.-gap*gap)/max(1e-8,dot(direct,direct)));
      return vec3(gap,origin.y-site.y+front*ray.y,front);
    }`)
  return `{
    float heading=atan(bayRay.x,-bayRay.z)*.159154943;
    float skyline=texture2D(blackSeaMountains,vec2(heading,.5)).r*.1;
    float incline=max(0.,bayRay.y)/max(.001,length(bayRay.xz));
    float mountain=smoothstep(.009,.026,skyline)*(1.-smoothstep(skyline-.007,skyline+.004,incline));
    outgoingLight=mix(outgoingLight,vec3(.23,.31,.38),mountain*.25);
    vec3 roof=shoreEllipse(bayWorld,bayRay,iceSite,vec2(71.,86.));
    float domeTop=13.1+26.3*sqrt(max(0.,1.-roof.x*roof.x));
    float dome=smoothstep(0.,5.,roof.z)*(1.-smoothstep(.93,1.04,roof.x))*(1.-smoothstep(domeTop-1.,domeTop+2.,roof.y));
    vec3 domeColor=mix(vec3(.083,.134,.17),vec3(.51,.56,.62),smoothstep(11.,15.,roof.y));
    outgoingLight=mix(outgoingLight,domeColor,dome*.32);
    vec3 bowl=shoreEllipse(bayWorld,bayRay,fishtSite,vec2(119.,137.));
    float arch=sqrt(max(0.,1.-bowl.x*bowl.x));
    float rim=17.6+42.7*arch;
    float cover=smoothstep(0.,6.,bowl.z)*(1.-smoothstep(.96,1.03,bowl.x))*(1.-smoothstep(rim-2.,rim+2.,bowl.y));
    float rib=.9+.1*cos(174.*bowl.x);
    vec3 stadiumColor=mix(vec3(.078,.142,.208),vec3(.62,.69,.71)*rib,smoothstep(18.,25.,bowl.y));
    outgoingLight=mix(outgoingLight,stadiumColor,.34*cover);
  }`
}

function flyerReflection(shader,landmark,wet){
  shader.uniforms.bayPower={value:bayPower(wet)}
  shader.uniforms.helixNodes={value:landmark.helix}
  shader.uniforms.helixPiers={value:new T.Vector4(...helixPierRatios)}
  shader.uniforms.helixSun={value:landmark.slope}
  shader.uniforms.flyerBridge={value:landmark.bridge}
  shader.uniforms.flyerWheel={value:landmark.wheel}
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
    ${bayIllumination}
    uniform vec3 helixNodes[11];
    uniform vec4 helixPiers;
    uniform vec2 helixSun;
    uniform mat4 flyerBridge;
    uniform mat4 flyerWheel;`)
  return `{
    vec3 deckSite=(flyerBridge*vec4(bayWorld,1.)).xyz;
    if(dot(deckSite.xz,deckSite.xz)<400.){
      vec2 edge=abs(deckSite.xz)-vec2(6.7,4.07);
      float shade=1.-smoothstep(-.76,2.13,length(max(edge,vec2(0.)))+min(0.,max(edge.x,edge.y)));
      outgoingLight*=1.-shade*${wet?'.37':'.57'};
      vec3 direction=mat3(flyerBridge)*bayRay;
      vec2 ceiling=deckSite.xz+direction.xz*((-.865-deckSite.y)/max(.01,direction.y));
      vec2 margin=abs(ceiling)-vec2(6.7,4.07);
      float under=(1.-smoothstep(-.06,.08,max(margin.x,margin.y)))*smoothstep(.01,.06,direction.y);
      float girder=1.-smoothstep(.12,.18,abs(abs(ceiling.y)-3.59));
      outgoingLight=mix(outgoingLight,vec3(.029,.046,.055)*(1.-.44*girder),.73*under);
      if(abs(direction.z)>.04){
        float travel=(sign(deckSite.z)*3.92-deckSite.z)/direction.z;
        vec2 hit=deckSite.xy+travel*direction.xy;
        float width=.017+max(0.,travel)*.0018;
        float top=1.-smoothstep(.046,.057+width,abs(hit.y-.717));
        float bars=1.-smoothstep(.019,.035+width,abs(mod(hit.y+.353,.281)-.14));
        float post=1.-smoothstep(.04,.051+width,abs(mod(hit.x+.81,1.62)-.81));
        float fascia=1.-smoothstep(.204,.245,abs(hit.y+.64));
        float rail=max(top,max(post,bars*(1.-smoothstep(.36,.41,hit.y))))*smoothstep(-.46,-.39,hit.y)*(1.-smoothstep(.74,.79,hit.y));
        float weight=smoothstep(0.,.3,travel)*(1.-smoothstep(6.5,6.69,abs(hit.x)))*(1.-under);
        outgoingLight=mix(outgoingLight,mix(vec3(.058,.083,.094),vec3(.42,.43,.41),max(top,fascia)),weight*max(fascia,rail)*.58);
      }
    }
    vec3 site=(flyerWheel*vec4(bayWorld,1.)).xyz;
    vec3 ray=mat3(flyerWheel)*bayRay;
    if(abs(ray.z)>.047&&site.z*ray.z<0.){
      float flight=-site.z/ray.z;
      vec2 point=site.xy+flight*ray.xy-vec2(0.,88.21);
      float radius=length(point);
      if(radius<79.&&flight<364.){
        float angle=atan(point.y,point.x)-harborDrift.z*(6.283185307/1920.);
        float spacing=abs(fract(angle*(28./6.283185307)+.5)-.5)*.224399475;
        float pitch=radius*spacing;
        float rim=1.-smoothstep(.29,.82,min(abs(radius-69.81),abs(radius-72.38)));
        float spoke=(1.-smoothstep(.05,.33,pitch))*(1.-smoothstep(69.6,70.2,radius));
        float hub=1.-smoothstep(3.61,4.34,radius);
        float window=length(vec2(pitch*.94,radius-75.));
        float cabin=1.-smoothstep(1.8,2.34,window);
        float pillar=1.-smoothstep(1.27,1.74,abs(abs(point.x)+point.y*.309));
        pillar*=smoothstep(-84.,-83.,point.y)*(1.-smoothstep(-1.,1.,point.y));
        float support=max(max(rim,spoke*.62),max(hub,pillar));
        float fade=(1.-smoothstep(207.,364.,flight))*smoothstep(.047,.12,abs(ray.z));
        vec3 glass=mix(vec3(.04,.114,.153),vec3(.53,.55,.52),smoothstep(1.39,1.87,window));
        float visible=1.-helixBlocking*smoothstep(helixTravel-.4,helixTravel+.4,flight);
        outgoingLight=mix(outgoingLight,mix(vec3(.41,.47,.51),glass,cabin),.54*fade*max(cabin,support)*visible);
      }
    }
  }`
}

function shoreReflection(shader,district,landmark,terrainField,wet){
  const flyer=district==='SG'?flyerReflection(shader,landmark,wet):''
  const reflection=({SA:cornicheReflection,MC:monacoReflection,CN:jiadingReflection,AU:albertReflection,AE:yasReflection,AZ:caspianReflection,CA:rowingReflection,RU:olympicReflection,US7:lloydReflection})[district]
  const shoreline=district==='inland'?'':reflection?.(shader,landmark)
  const canopy=terrainField?inlandReflection(shader,terrainField):''
  shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
    varying vec3 bayWorld;`).replace('#include <project_vertex>',`#include <project_vertex>
    bayWorld=(modelMatrix*vec4(transformed,1.)).xyz;`)
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
    varying vec3 bayWorld;`).replace('#include <opaque_fragment>',`
    vec3 sight=normalize(bayWorld-cameraPosition);
    vec3 flatMirrored=vec3(sight.x,-sight.y,sight.z);
    vec3 waveNormal=inverseTransformDirection(normal,viewMatrix);
    vec3 bayRay=mix(flatMirrored,reflect(sight,waveNormal),.42);
    ${wet?'vec3 rainBase=outgoingLight;':''}
    ${district==='SG'?`if(bayWorld.x> -151.&&bayWorld.z>143.&&bayRay.x>.04)${canopy}`:canopy}
    ${shoreline??`
    float helixBlocking=0.,helixTravel=320.;
    if(bayRay.z>.16&&bayWorld.z>434.&&bayWorld.z<568.){
      vec3 hit=bayWorld+bayRay*((619.-bayWorld.z)/bayRay.z);
      float bayOffset=hit.x+532.;
      float span=min(abs(bayOffset),min(abs(bayOffset-94.),abs(bayOffset+94.)));
      float tower=(1.-smoothstep(28.,34.,span))*(1.-smoothstep(184.,192.,hit.y));
      float platform=(1.-smoothstep(164.,172.,abs(hit.x+510.)))*smoothstep(184.,190.,hit.y)*(1.-smoothstep(199.,203.,hit.y));
      float footing=(1.-smoothstep(258.,271.,abs(hit.x+430.)))*(1.-smoothstep(11.,14.,hit.y));
      float stripe=.5+.5*cos(hit.y*1.79);
      vec3 facade=mix(vec3(.036,.098,.13),vec3(.15,.245,.266),stripe);
      facade=mix(facade,vec3(.37,.39,.34),platform);
      facade=mix(facade,vec3(.041,.079,.059),footing);
      float visibility=max(tower,max(platform,footing))*smoothstep(.16,.35,bayRay.z)*smoothstep(435.,454.,bayWorld.z);
      outgoingLight=mix(outgoingLight,facade,visibility*.38);
    }
    if(bayWorld.z>420.&&bayWorld.z<582.){
      vec2 museumDelta=vec2(-422.,534.)-bayWorld.xz;
      float museumRadius=length(museumDelta);
      vec2 domeDelta=vec2(-678.,532.)-bayWorld.xz;
      vec2 prismDelta=vec2(-531.,532.)-bayWorld.xz;
      float quayGap=min(min(museumRadius-23.1,564.4-bayWorld.z),min(length(domeDelta)-15.6,length(prismDelta)-21.4));
      float tide=sin(bayWorld.x*1.4+bayWorld.z*2.+crossHeight*163.);
      float edgeFade=1.-smoothstep(.1,5.6,quayGap+.2*tide);
      float seam=1.-smoothstep(.09,.39,abs(quayGap-.34+.16*tide));
      outgoingLight*=1.-.48*edgeFade;
      outgoingLight+=vec3(.086,.12,.11)*seam;
      float travel=dot(museumDelta,bayRay.xz)/max(.001,dot(bayRay.xz,bayRay.xz));
      vec2 residual=museumDelta-bayRay.xz*travel;
      float lateral=length(residual);
      float elevation=bayWorld.y+travel*bayRay.y;
      float flare=sin(residual.x*.34+residual.y*.42)*2.6;
      float wing=10.+26.*smoothstep(3.,22.,elevation)+flare;
      float petal=(1.-smoothstep(wing-3.,wing+1.,lateral))*smoothstep(4.,8.,elevation)*(1.-smoothstep(22.+flare,35.+flare,elevation));
      float plinth=(1.-smoothstep(20.,24.,lateral))*(1.-smoothstep(1.,3.,elevation));
      float occlusion=smoothstep(0.,4.,travel)*smoothstep(-4.8,-2.,elevation);
      outgoingLight=mix(outgoingLight,vec3(.04,.095,.112),plinth*occlusion*.38);
      outgoingLight=mix(outgoingLight,vec3(.66,.75,.78),petal*occlusion*.24);
      vec3 towardDome=vec3(domeDelta.x,3.57-bayWorld.y,domeDelta.y);
      float approach=dot(towardDome,bayRay)/max(.001,dot(bayRay,bayRay));
      vec3 separation=towardDome-bayRay*approach;
      float radiusGap=225.-dot(separation,separation);
      float domeHeight=bayWorld.y+bayRay.y*(approach-sqrt(max(0.,radiusGap)));
      float domeMask=smoothstep(-12.,18.,radiusGap)*smoothstep(0.,2.,approach)*smoothstep(-1.,.2,domeHeight);
      vec3 domeColor=mix(vec3(.035,.11,.157),vec3(.42,.61,.74),smoothstep(.1,17.,domeHeight));
      if(domeMask>.001&&approach<298.){
        float haze=1.-smoothstep(84.,298.,approach);
        domeColor+=domeLight(domeHeight,.006*approach)*haze;
      }
      outgoingLight=mix(outgoingLight,domeColor,.43*domeMask);
      float toPrism=dot(prismDelta,bayRay.xz)/max(.001,dot(bayRay.xz,bayRay.xz));
      float prismSide=length(prismDelta-bayRay.xz*toPrism);
      float prismHeight=bayWorld.y+toPrism*bayRay.y;
      float wall=(1.-smoothstep(13.8,16.7,prismSide))*smoothstep(0.,3.,toPrism);
      float roof=1.-smoothstep(20.,24.,prismHeight+.52*prismSide);
      vec3 glazing=mix(vec3(.062,.13,.18),vec3(.28,.43,.54),smoothstep(12.,16.,prismHeight));
      if(wall*roof>.001&&toPrism<298.){
        float haze=1.-smoothstep(84.,298.,toPrism);
        float front=prismHeight-bayRay.y*sqrt(max(0.,225.-prismSide*prismSide))/max(.08,length(bayRay.xz));
        glazing+=prismLight(front,.011*toPrism)*haze*smoothstep(-.3,.12,front);
      }
      outgoingLight=mix(outgoingLight,glazing,.38*wall*roof);
      if(bayWorld.x> -528.&&bayWorld.x< -49.){
        vec3 steel=vec3(0.);
        float shade=0.;
        for(int segment=0;segment<10;segment++){
          vec3 origin=helixNodes[segment];
          vec3 axis=helixNodes[segment+1]-origin;
          vec3 delta=origin-bayWorld;
          if(segment%2==1&&segment<8&&dot(delta.xz,delta.xz)<32400.){
            vec2 alongDeck=normalize(helixNodes[segment+1].xz-helixNodes[segment-1].xz);
            vec2 acrossDeck=vec2(alongDeck.y,-alongDeck.x);
            mat2 toLocal=mat2(acrossDeck.x,alongDeck.x,acrossDeck.y,alongDeck.y);
            vec2 base=toLocal*(-delta.xz)-vec2(2.96,0.);
            vec2 axisScale=vec2(7.6,4.38);
            vec2 footprint=base+toLocal*helixSun*(delta.y-.26);
            float edge=max(-footprint.x,(length(footprint/axisScale)-1.)*5.9);
            float softness=${wet?'2.45':'.73'}+.049*delta.y;
            shade=max(shade,1.-smoothstep(-softness,softness,edge));
            vec2 reflected=toLocal*bayRay.xz;
            float travel=(delta.y-.52)/max(.001,bayRay.y);
            if(travel>0.&&travel<helixTravel){
              vec2 bottom=base+travel*reflected;
              float separation=max(-bottom.x,(length(bottom/axisScale)-1.)*5.9);
              float amount=1.-smoothstep(-.03,.13,separation);
              if(amount>.015){
                helixTravel=travel;helixBlocking=amount;
                steel=vec3(.029,.05,.059);
              }
            }
            vec2 eye=base/axisScale,beam=reflected/axisScale;
            float coefficient=dot(beam,beam);
            float offset=dot(eye,beam);
            float chord=offset*offset-coefficient*(dot(eye,eye)-1.);
            if(chord>0.&&coefficient>.000001){
              float reach=(-offset+(dot(eye,eye)<1.?1.:-1.)*sqrt(chord))/coefficient;
              vec2 impact=base+reflected*reach;
              float height=bayRay.y*reach-delta.y;
              if(reach>0.&&reach<helixTravel&&impact.x>0.&&height>-.52&&height<1.31){
                float rail=smoothstep(1.07,1.2,height);
                float vertical=1.-smoothstep(.015,.057,abs(height-.06));
                steel=mix(vec3(.058,.107,.132),vec3(.38,.43,.46),max(rail,vertical));
                helixBlocking=height>.15?.7+.3*rail:1.;helixTravel=reach;
              }
            }
          }
          if(dot(delta.xz,delta.xz)<3600.){
            vec2 toDeck=delta.xz-helixSun*(delta.y-.4);
            vec2 projected=axis.xz-helixSun*axis.y;
            float inverseSpan=1./dot(projected,projected);
            float atDeck=clamp(-dot(toDeck,projected)*inverseSpan,0.,1.);
            float margin=length(toDeck+atDeck*projected);
            float penumbra=${wet?'2.41':'.68'}+.049*delta.y;
            float floorShade=1.-smoothstep(3.03-penumbra,3.03+penumbra,margin);
            vec2 toCanopy=toDeck-helixSun*5.5;
            float atRoof=clamp(-dot(toCanopy,projected)*inverseSpan,0.,1.);
            float lateral=length(toCanopy+atRoof*projected);
            float roofPhase=(float(segment)+atRoof)*3.14159265;
            float shadePanel=1.-smoothstep(2.7-penumbra,2.7+penumbra,lateral);
            float sheltered=shadePanel*(1.-smoothstep(.14,.5,cos(roofPhase)));
            shade=max(shade,max(floorShade,.54*sheltered));
          }
          vec2 faceNormal=normalize(vec2(axis.z,-axis.x));
          float heading=dot(faceNormal,bayRay.xz);
          if(abs(heading)<.025)continue;
          float reach=dot(delta.xz,faceNormal)/heading;
          if(reach<=0.||reach>=helixTravel)continue;
          vec3 hit=bayRay*reach-delta;
          float along=dot(hit.xz,axis.xz)/dot(axis.xz,axis.xz);
          if(along<0.||along>1.)continue;
          float rise=hit.y-axis.y*along;
          float phase=(float(segment)+along)*3.14159265;
          vec4 gap=abs(helixPiers-.1*(float(segment)+along))*285.;
          float footing=1.-smoothstep(1.1,2.1,min(min(gap.x,gap.y),min(gap.z,gap.w)));
          float pillar=footing*step(rise,-.35);
          float deck=1.-smoothstep(.51,1.17,abs(rise-.24));
          float coil=1.-smoothstep(.14,.71,abs(abs(rise-2.12)-abs(4.13*cos(phase))));
          float canopy=(1.-smoothstep(.36,.97,abs(rise-5.1)))*smoothstep(.09,.67,-cos(phase));
          float coverage=max(max(deck,pillar),max(coil,canopy));
          if(coverage<.015)continue;
          steel=mix(vec3(.045,.076,.089),vec3(.42,.47,.49),max(coil,.62*canopy));
          steel+=helixLight(phase)*coil*.91;
          helixTravel=reach;helixBlocking=coverage;
        }
        outgoingLight*=1.-shade*${wet?'.23':'.44'};
        outgoingLight=mix(outgoingLight,steel,.49*helixBlocking*(1.-smoothstep(92.,320.,helixTravel)));
      }
    }`}
    ${flyer}
    ${wet?`float rainDistance=length(vViewPosition);
    float wetClarity=(1.-smoothstep(112.,475.,rainDistance))*(.82-.17*smoothstep(.006,.026,crossHeight));
    outgoingLight=mix(rainBase,outgoingLight,wetClarity);`:''}
    #include <opaque_fragment>`)
}

function shoreBreak(shader){
  shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
    attribute float surf;
    varying float foamWidth;`).replace('#include <begin_vertex>',`#include <begin_vertex>
    foamWidth=surf;`)
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
    varying float foamWidth;`).replace('#include <opaque_fragment>',`
    float breakers=crossHeight*176.+foamWidth*15.3+dot(crossFlowUv,vec2(11.5,-27.7));
    float wash=.04*sin(breakers)+.07*sin(breakers*.28+2.68);
    float crest=foamWidth+wash;
    float spray=smoothstep(.48,.94,crest)*(.43+.24*cos(breakers*1.61));
    float lace=1.-smoothstep(.012,.052,abs(crest-.58));
    float foam=(spray+lace*.25)*(1.-smoothstep(.9,3.35,fwidth(breakers)));
    outgoingLight=mix(outgoingLight,vec3(.61,.78,.75),foam);
    #include <opaque_fragment>`)
}

function marinaRainCover(curve,bridge,material,level){
  const samples=curve.getSpacedPoints(95),local=bridge.clone().invert()
  const decks=[{points:samples,radius:3.03}]
  for(let span=0;span<5;span++){
    const points=[]
    for(let station=9;station<=44;station+=3.5){
      const point=curve.getPointAt((span*56+station)/280)
      point.y+=5.05
      points.push(point)
    }
    decks.push({points,radius:2.7,perforated:true})
  }
  for(const station of [28,84,140,196]){
    const center=curve.getPointAt(station/280),axis=curve.getTangentAt(station/280)
    const reach=new T.Vector3(axis.z,0,-axis.x)
    const edge=center.clone().addScaledVector(reach,2.96)
    decks.push({points:[edge,center.clone().addScaledVector(reach,10.56)],radius:4.3,platform:true})
  }
  decks.push({points:[-6.7,6.7].map(offset=>new T.Vector3(offset,-.415,0).applyMatrix4(local)),radius:4.07})
  const bounds=new T.Box3().setFromPoints(decks.flatMap(deck=>deck.points)).expandByScalar(15)
  const pitch=.25,west=bounds.min.x,north=bounds.min.z
  const width=Math.ceil((bounds.max.x-west)/pitch),height=Math.ceil((bounds.max.z-north)/pitch)
  const projection=new T.Vector4(west,north,1/(pitch*width),1/(pitch*height))
  const pixels=new Uint8Array(width*height)
  const mask=new T.DataTexture(pixels,width,height,T.RedFormat)
  mask.minFilter=mask.magFilter=T.LinearFilter
  material.addEventListener('dispose',()=>mask.dispose())
  const wind=new T.Vector2(NaN,NaN)
  function update(){
    if(wind.x===rainfallWind.east&&wind.y===rainfallWind.south)return
    wind.set(rainfallWind.east,rainfallWind.south)
    pixels.fill(0)
    const project=point=>{
      const time=(point.y-level)/7.655
      return new T.Vector2((point.x+wind.x*time-west)/pitch-.5,(point.z+wind.y*time-north)/pitch-.5)
    }
    for(const {points,radius,platform,perforated} of decks){
      const span=radius/pitch,reach=span+2,opacity=perforated?188:255
      let start=project(points[0])
      for(let index=1;index<points.length;index++){
        const end=project(points[index]),across=end.x-start.x,along=end.y-start.y
        const inverse=1/Math.max(.001,Math.hypot(across,along))
        const first=Math.max(0,Math.floor(Math.min(start.x,end.x)-reach))
        const last=Math.min(width-1,Math.ceil(Math.max(start.x,end.x)+reach))
        const top=Math.max(0,Math.floor(Math.min(start.y,end.y)-reach))
        const bottom=Math.min(height-1,Math.ceil(Math.max(start.y,end.y)+reach))
        for(let row=top;row<=bottom;row++)for(let column=first;column<=last;column++){
          const site=row*width+column
          if(pixels[site]>=opacity)continue
          const east=column-start.x,south=row-start.y
          const fraction=(east*across+south*along)*inverse*inverse
          const side=Math.abs(east*along-south*across)*inverse
          const before=-fraction/inverse-(index===1?0:2.5)
          const after=(fraction-1)/inverse-(index===points.length-1?0:2.5)
          const gap=platform?Math.max(before-2.5,Math.sqrt(side*side+(fraction*span)**2)-span):Math.max(side-span,before,after)
          pixels[site]=Math.max(pixels[site],Math.round(opacity*(1-smooth(-1.8,1.8,gap))))
        }
        start=end
      }
    }
    mask.needsUpdate=true
  }
  update()
  return {mask,projection,update,wind}
}

function waterDrops(swell,cover){
  const drops=coords=>`{
    vec2 rainCoords=${coords};
    ${swell?'rainCoords+=.23*sin(rainCoords.yx*vec2(.54,.81)+vec2(.47,-.22));':''}
    vec2 rainDx=dFdx(rainCoords),rainDy=dFdy(rainCoords);
    vec2 rainFootprint=abs(rainDx)+abs(rainDy);
    float detail=1.-smoothstep(${swell?'.018,.096':'.061,.36'},max(rainFootprint.x,rainFootprint.y));
    if(detail>.002){
      vec2 cell=floor(rainCoords);
      vec3 seed=fract(cell.xyx*vec3(.1031,.11369,.13787));
      seed+=dot(seed,seed.yzx+19.19);
      vec3 phase=fract((seed.xxy+seed.yzz)*seed.zyx);
      float cycle=harborDrift.z*(1.32+.68*phase.x)+phase.z;
      float age=fract(cycle);
      vec2 center=${swell?'.245+.51':'.34+.32'}*fract(phase.xy+floor(cycle)*vec2(.61803,.41421));
      vec2 offset=fract(rainCoords)-center;
      vec2 windDrift=${cover?'inletWind':`vec2(${rainfallWind.east.toFixed(5)},${rainfallWind.south.toFixed(5)})`}*age*.029;
      float radius=length(offset-windDrift);
      float shift=radius-age*${swell?'(.139+.074*phase.y)':'.285'};
      float strength=smoothstep(0.,.12,age)*(1.-smoothstep(.44,1.,age));
      float envelope=1.-smoothstep(.013,.079,abs(shift));
      float inner=1.-smoothstep(.014,.052,abs(shift+.078));
      float ring=cos(shift*94.)*envelope+cos((shift+.078)*86.)*inner*.43*smoothstep(.27,.48,age);
      float drop=ring*strength*.0031*detail;
      ${swell?`float intensity=fract(phase.y*11.63+.618*floor(cycle));
      vec2 radialDir=(offset-windDrift)/max(.001,radius);
      float radialPixel=length(vec2(dot(radialDir,rainDx),dot(radialDir,rainDy)));
      float resolved=1.-smoothstep(.012,.044,radialPixel);
      drop*=resolved*smoothstep(.42,.91,intensity)*(1.-smoothstep(.21,.24,radius));`:''}
      ringHeight+=drop;
    }
  }`
  return `
    float ringHeight=0.;
    ${swell?drops('mat2(1.39,.94,-.94,1.39)*harborPosition')+drops('mat2(.39,-1.23,1.23,.39)*harborPosition+vec2(37.36,-17.12)'):drops('harborPosition*1.63')}
    ${cover?`vec2 rainSite=(harborPosition-rainBounds.xy)*rainBounds.zw;
    float blocked=texture2D(rainScreen,rainSite).r;
    float drip=1.-smoothstep(.03,.28,abs(blocked-.33));
    ringHeight*=1.-blocked+.94*drip;`:''}
    crossHeight+=ringHeight;`
}

function harborSwell(shader,wet){
  shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_fragment>',`
    float harborRange=length(vViewPosition);
    float waveClarity=1.-smoothstep(52.,226.,harborRange);
    vec2 shearPhase=harborPosition*vec2(.28,.65)+harborDrift.z*vec2(.14,-.31);
    vec2 shear=sin(shearPhase);
    vec2 patchFlow=harborPosition+shear.yx*.38;
    vec2 gustSite=mat2(.009,.031,-.012,.018)*harborPosition+shear*.023;
    float gust=texture2D(bumpMap,gustSite+harborDrift.z*vec2(-.002,.0026)).r-.5;
    float textureWave=texture2D(bumpMap,crossFlowUv*3.+shear*.021).r-.5;
    vec2 swellAxis=vec2(.74,-.81),crestAxis=vec2(2.17,4.13);
    float swellPhase=dot(patchFlow,swellAxis)-harborDrift.z*.92+gust*3.3;
    float crestPhase=dot(patchFlow,crestAxis)+harborDrift.z*1.1+textureWave*4.3;
    float crestVisibility=1.-smoothstep(1.2,4.7,fwidth(crestPhase));
    float swellVisibility=1.-smoothstep(1.2,4.7,fwidth(swellPhase));
    float windWave=sin(crestPhase)*crestVisibility;
    float swell=sin(swellPhase+windWave*.62)*swellVisibility;
    vec2 crestSlope=crestAxis*cos(crestPhase)*crestVisibility;
    vec2 swellSlope=(swellAxis+crestSlope*.62)*cos(swellPhase+windWave*.62)*swellVisibility;
    vec2 harborSlope=swellSlope*.021+crestSlope*.008;
    harborSlope+=harborSlope.yx*vec2(.28,.65)*cos(shearPhase)*.38;
    harborSlope*=waveClarity*${wet?'1.16':'.86'};
    normal=normalize(normal-mat3(viewMatrix)*vec3(harborSlope.x,0.,harborSlope.y));
    #include <lights_physical_fragment>`).replace('#include <opaque_fragment>',`
    vec3 inletView=inverseTransformDirection(vViewPosition,viewMatrix);
    vec3 inletNormal=inverseTransformDirection(normal,viewMatrix);
    float incidence=clamp(dot(inletView,inletNormal),0.,1.);
    float horizon=pow(1.-incidence,4.);
    float slope=dot(inletNormal.xz,inletView.xz);
    float facet=smoothstep(.043,.177,abs(slope));
    vec3 skyTint=${wet?'vec3(.23,.292,.346)':'vec3(.34,.49,.61)'};
    float skyWeight=${wet?'.127+.21*horizon':'.037+.106*horizon'};
    float glimmer=smoothstep(.04,.22,slope+.032*swell+.018*windWave+.39*textureWave);
    outgoingLight*=1.+waveClarity*(.026*swell+.017*windWave-.19*facet+.14*textureWave+.051*gust);
    outgoingLight=mix(outgoingLight,skyTint,skyWeight+.087*waveClarity*glimmer);
    ${wet?`float ringGlint=smoothstep(.00026,.0022,abs(ringHeight));
    outgoingLight+=vec3(.041,.048,.052)*ringGlint*waveClarity;`:''}
    #include <opaque_fragment>`)
}

function crossRipples(material,district,surf,wet,landmark,terrainField,swell){
  const drift=new T.Vector3(),cover=landmark?.rain
  material.customProgramCacheKey=()=>`harbor-cross-flow-${district}-${surf}-${!!wet}-${!!terrainField?.wetland}-${swell}-${!!cover}`
  material.onBeforeCompile=shader=>{
    shader.uniforms.harborDrift={value:drift}
    if(cover){
      shader.uniforms.rainScreen={value:cover.mask}
      shader.uniforms.rainBounds={value:cover.projection}
      shader.uniforms.inletWind={value:cover.wind}
    }
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      varying vec2 crossFlowUv;
      uniform vec3 harborDrift;
      ${wet||swell?'varying vec2 harborPosition;':''}`).replace('#include <uv_vertex>',`#include <uv_vertex>
      ${wet||swell?'harborPosition=position.xz;':''}
      crossFlowUv=mat2(1.63,1.28,-1.28,1.63)*uv+harborDrift.xy;`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      uniform vec3 harborDrift;
      ${cover?'uniform sampler2D rainScreen; uniform vec4 rainBounds; uniform vec2 inletWind;':''}
      ${wet||swell?'varying vec2 harborPosition;':''}
      varying vec2 crossFlowUv;`).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      float crossHeight=texture2D(bumpMap,crossFlowUv).r*bumpScale*.56;
      ${wet?waterDrops(swell,cover):''}
      vec2 crossSlope=vec2(dFdx(crossHeight),dFdy(crossHeight));
      normal=perturbNormalArb(-vViewPosition,normal,crossSlope,faceDirection);`)
    if(swell)harborSwell(shader,wet)
    if(district)shoreReflection(shader,district,landmark,terrainField,wet)
    if(surf)shoreBreak(shader)
  }
  return drift
}

let waves
function ripples(){
  if(waves)return waves
  const size=512,rows=64,pixels=new Uint8Array(size*size)
  const canvas=document.createElement('canvas')
  canvas.width=size;canvas.height=rows
  const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true})
  for(let top=0;top<size;top+=rows){
    const random=generator(82572)
    ctx.fillStyle='#808080';ctx.fillRect(0,0,size,rows)
    for(let wave=0;wave<5500;wave++){
      const east=random()*512,south=random()*512,span=5+random()*34
      const stroke=random()<0.5?'#d0d0d07b':'#56565687',width=random()*2.9
      let depth=south-top
      if(south<3&&top===size-rows)depth+=size
      if(south>508&&top===0)depth-=size
      if(depth< -4||depth>rows+4)continue
      ctx.strokeStyle=stroke;ctx.lineWidth=width
      const repeat=east<2?size:east+span>510?-size:0
      for(let copy=0;copy<=(repeat?1:0);copy++){
        const start=copy*repeat+east
        ctx.beginPath();ctx.moveTo(start,depth);ctx.quadraticCurveTo(start+span*.36,depth+1.7,start+span,depth-.9);ctx.stroke()
      }
    }
    const {data}=ctx.getImageData(0,0,size,rows)
    for(let row=0;row<rows;row++){
      const target=(size-1-top-row)*size,source=row*size*4
      for(let col=0;col<size;col++)pixels[target+col]=data[source+col*4]
    }
  }
  canvas.width=0;canvas.height=0
  waves=pixelMap(pixels,size,T.RedFormat,T.NoColorSpace)
  waves.repeat.set(2.7,2.7)
  return waves
}

function harbor(scene,{berths,coastMask},settings){
  if(!berths.length)return
  const positions=[],indices=[],colors=[],shadows=[],stays=[],gusts=[]
  const detailed=settings.quality>0.8
  const breeze=Math.atan2(rainfallWind.east,rainfallWind.south),windEast=Math.sin(breeze),windSouth=Math.cos(breeze)
  const stations=[[-6.4,0,1.65],[-5.98,0.27,1.59],[-5.1,0.72,1.51],[-3.8,1.19,1.45],[-2.7,1.43,1.42],[-0.45,1.62,1.4],[1.9,1.59,1.4],[3.62,1.37,1.43],[4.6,1.18,1.49]]
  const windows=new T.Color(0x273e4d),boot=new T.Color(0x32495a)
  for(const [east,level,south,angle,scale] of berths){
    const seed=siteSeed(east,south)
    const random=generator(1+seed%2147483646),rig=generator(1+(seed+190293)%2147483646)
    const cos=Math.cos(angle),sin=Math.sin(angle)
    const sides=tint(0xd1d7d9,0xf7fafb,random()),canvas=tint(0xd9e1df,0xfffffb,random())
    const accent=new T.Color([0xc85838,0x137697,0x344866,0xe3b755][Math.floor(random()*4)])
    const pressure=windEast*cos-windSouth*sin,wind=pressure<0?-1:1
    const bow=(0.61+rig()*0.47)*(0.44+0.56*Math.abs(pressure))
    const phase=(east*windEast+south*windSouth)*0.031
    shadows.push([east-0.42*sin*scale,level+0.042,south-0.42*cos*scale,angle,scale*0.43])
    function vertex(target,across,up,back){
      target.push(east+scale*(across*cos+back*sin),level+scale*up,south+scale*(back*cos-across*sin))
    }
    function panel(shade,...points){
      const start=positions.length/3
      for(const [across,up,back] of points){
        vertex(positions,across,up,back)
        if(detailed)gusts.push(0,0,0)
        colors.push(shade.r,shade.g,shade.b)
      }
      for(let index=2;index<points.length;index++)indices.push(start,start+index-1,start+index)
    }
    function sail(fore){
      const rows=detailed?10:5,columns=detailed?7:4
      for(let row=0;row<rows;row++){
        const shade=fore||row?canvas:accent
        for(let col=0;col<=columns;col++){
          const fraction=col/columns
          for(let edge=row;edge<=row+1;edge++){
            const height=edge/rows,span=(1-height)*(fore?4.71:4.77)+0.08
            const camber=bow*span*(0.15+0.04*Math.sin(Math.PI*height))*Math.sin(Math.PI*fraction)
            const twist=span*fraction*(0.081+height*0.17)
            const along=fore?-0.91-fraction*span:-0.51+fraction*span
            vertex(positions,wind*(twist+camber),3.1+height*(fore?10.78:12.76),along)
            if(detailed){
              const strength=camber*pressure*scale*(settings.wet?0.22:0.13)*Math.sin(Math.PI*height)
              gusts.push(cos*strength,-sin*strength,phase+height*1.77-fraction*1.28)
            }
            colors.push(shade.r,shade.g,shade.b)
          }
          if(col){
            const last=positions.length/3-1
            indices.push(last-3,last-2,last-1,last-1,last-2,last)
          }
        }
      }
    }
    for(const sign of [-1,1]){
      let previous
      for(const [along,breadth,top] of stations){
        const width=breadth*sign
        const profile=[[width*0.73,-0.45,along],[width*0.87,0.19,along],[width,top-0.2,along],[width,top,along],[0,top,along]]
        if(previous)for(let row=1;row<profile.length;row++){
          panel(row===1?boot:row===3?accent:sides,previous[row-1],profile[row-1],profile[row],previous[row])
        }
        previous=profile
      }
      panel(sides,[1.12*sign,1.38,2],[0.94*sign,2.3,2],[0.94*sign,2.3,-1.9],[1.12*sign,1.38,-1.9])
      for(const start of [-1.74,-0.53,0.68]){
        panel(windows,[1.055*sign,1.78,start],[0.985*sign,2.14,start],[0.985*sign,2.14,start+1.1],[1.055*sign,1.78,start+1.1])
      }
    }
    for(const along of [-1.9,2])panel(sides,[-1.12,1.38,along],[1.12,1.38,along],[0.94,2.3,along],[-0.94,2.3,along])
    panel(sides,[-0.94,2.3,-1.9],[0.94,2.3,-1.9],[0.94,2.3,2],[-0.94,2.3,2])
    panel(sides,[-1.18,1.49,4.6],[1.18,1.49,4.6],[1.18,1.29,4.6],[1.0266,0.19,4.6],[0.8614,-0.45,4.6],[-0.8614,-0.45,4.6],[-1.0266,0.19,4.6],[-1.18,1.29,4.6])
    panel(sides,[0,1.4,-0.7],[0,16.1,-0.7],[0,16.1,-0.55],[0,1.4,-0.55])
    panel(sides,[-0.073,2.3,-0.61],[0.073,2.3,-0.61],[0.073,16.1,-0.61],[-0.073,16.1,-0.61])
    panel(sides,[0,2.95,-0.5],[0,3.1,-0.5],[0.39*wind,3.1,4.34],[0.39*wind,2.95,4.34])
    sail(false);sail(true)
    if(detailed){
      for(const stay of [[1.5,1.4,-0.12],[-1.5,1.4,-0.12],[0,1.65,-6.39],[0,1.4,4.55]]){
        vertex(stays,...stay);vertex(stays,0,stay[2]<-5?13.88:16.1,-0.63)
      }
    }
  }
  const hull=geometry(positions,colors,indices);hull.computeVertexNormals()
  const paint=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  if(detailed){
    hull.setAttribute('sailGust',new T.Float32BufferAttribute(gusts,3))
    const time={value:0},update=scene.userData.update
    scene.userData.update=sim=>{update?.(sim);time.value=sim.clock??0}
    paint.onBeforeCompile=shader=>{
      shader.uniforms.gustTime=time
      shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
        attribute vec3 sailGust;
        uniform float gustTime;`).replace('#include <begin_vertex>',`#include <begin_vertex>
        float pulse=sin(sailGust.z+gustTime*1.73)+.29*sin(sailGust.z*3.7+gustTime*4.24);
        transformed.xz+=sailGust.xy*pulse;`)
    }
  }
  scene.add(new T.Mesh(hull,paint))
  if(stays.length){
    const lines=new T.BufferGeometry()
    lines.setAttribute('position',new T.Float32BufferAttribute(stays,3))
    scene.add(new T.LineSegments(lines,new T.LineBasicMaterial({color:0x3e4850,opacity:0.33,transparent:true,depthWrite:false})))
  }
  waterShadows(scene,shadows,coastMask)
}

const canopyMaps=new Map()
let canopyTask=null
export function prewarmCanopy(track,background=false){
  // Only Monaco and Singapore add groves outside the rural planting pass.
  // Null cancels pending work even when the previous atlas key was false.
  const groves=track&&(!track.city&&!track.desert||track.id==='MC'||track.id==='SG')
  const pines=groves?canopyMixture(track):null
  if(canopyTask&&canopyTask.pines!==pines)canopyTask.cancel()
  if(pines===null||canopyMaps.has(pines))return
  if(canopyTask&&background)return canopyTask.promise
  if(canopyTask)canopyTask.cancel()
  const idle=background&&typeof requestIdleCallback==='function'
  let resolveTask
  const promise=new Promise(resolve=>{resolveTask=resolve})
  const build=()=>{
    if(canopyTask?.promise!==promise)return
    canopyTask=null
    try{canopyMap(pines)}finally{resolveTask()}
  }
  const id=idle?requestIdleCallback(build,{timeout:1600}):setTimeout(build,background?300:0)
  canopyTask={pines,promise,cancel(){
    if(idle)cancelIdleCallback(id);else clearTimeout(id)
    canopyTask=null;resolveTask()
  }}
  return promise
}
function coniferCrown(ctx,random,center,tip,base,span,tilt,palette){
  const height=base-tip,tiers=Math.max(4,Math.round(height/(10+random()*5)))
  for(let tier=tiers;tier>=0;tier--){
    const fraction=(tier+.17)/(tiers+.45)
    const east=center+tilt*(1-fraction),level=tip+height*fraction
    const radius=span*fraction**.74
    for(const side of [-1,1]){
      const length=radius*(.71+.41*random())
      const drop=length*(.14+.36*random()),fork=level-random()*4
      const light=Math.round((1-fraction)*15+side*3+random()*6)
      ctx.fillStyle=palette[Math.round((1-fraction)*8)]
      ctx.beginPath();ctx.moveTo(east,fork-height/tiers)
      ctx.lineTo(east+length*side*.76,fork+drop);ctx.lineTo(east,fork+height/tiers*.79);ctx.fill()
      ctx.strokeStyle=palette[light+4];ctx.lineWidth=2.1
      ctx.beginPath();ctx.moveTo(east,fork)
      ctx.quadraticCurveTo(east+length*side*.52,fork+drop,east+length*side,fork+drop*.77);ctx.stroke()
      for(let sprig=0;sprig<6;sprig++){
        const distance=(sprig+random()*.67)/6
        const point=east+side*length*distance,down=fork+drop*distance*(1.89-1.1*distance)
        const reach=2+random()*4+length*(1-distance)*.28
        ctx.fillStyle=palette[light+Math.floor(random()*6)+4]
        ctx.beginPath();ctx.moveTo(point-side*2,down-2)
        ctx.lineTo(point+side*reach,down+reach*(.74*random()-.16))
        ctx.lineTo(point+side*reach*.44,down+reach*.22)
        ctx.lineTo(point+side*reach*.8,down+reach*.74)
        ctx.lineTo(point,down+4);ctx.closePath();ctx.fill()
      }
    }
  }
}

function understoryCrown(ctx,random,sparse){
  const palette=['#202f25','#2b3e30','#345235','#436638','#5d723c','#78864d']
  for(let group=0;group<(sparse?5:10);group++){
    const center=85+random()*854,height=18+random()*51
    const width=height*(.89+random()*.98)
    for(let stem=0;stem<15;stem++){
      const across=random()*2-1,top=256-height*(.62+random()*.46)*(1-.77*across*across)
      const tip=center+width*across
      ctx.lineWidth=1.8;ctx.strokeStyle=palette[0]
      ctx.beginPath();ctx.moveTo(center+width*across*.45,256);ctx.lineTo(tip,top);ctx.stroke()
      for(let layer=0;layer<6;layer++){
        const ratio=layer/6,light=Math.floor(1+random()*2.6+1.7*ratio+.59*across)
        const east=tip+(random()-.5)*9-(1-ratio)*across*12,level=top+(1-ratio)*19
        ctx.fillStyle=palette[light]
        ctx.beginPath();ctx.ellipse(east,level,4+random()*8,3+random()*5,-across*.38,0,tau);ctx.fill()
      }
    }
  }
}

function canopyMap(pines){
  if(canopyMaps.has(pines))return canopyMaps.get(pines)
  const random=generator(551)
  const mixed=typeof pines==='number',variants=mixed?4:2
  const map=texture(1024,256*variants,ctx=>{
    for(let row=0;row<variants;row++){
      ctx.save();ctx.translate(0,row*256+8);ctx.scale(1,240/256)
      ctx.beginPath();ctx.rect(0,0,1024,256);ctx.clip()
      const sparse=row%2===1,count=sparse?(mixed?13:pines?16:10):(mixed?19:pines?24:15)
      for(let layer=0;layer<3;layer++)for(let index=0;index<count;index++){
        const needle=mixed?random()<pines+(sparse?.24:-.24):pines
        const center=64+random()*896,edge=Math.abs(center/512-1)
        const notch=row>=2?37*Math.sin(center*.013+row*2)+22*Math.cos(center*.024+.56):0
        const tip=Math.max(5,8+random()*67+layer*31+148*edge**2.4+(mixed&&!needle?19:0)+notch)
        if(tip>224)continue
        const span=Math.max(10,(248-tip)*(needle?0.11+random()*0.11:0.29+random()*0.2))
        const hue=(needle?121:96)+random()*16-8,brightness=random()*7
        const crownBase=Math.max(tip+16,248-(sparse?random()*57:0)),tilt=(random()-.5)*span*.35
        const palette=Array.from({length:36},(_,value)=>`hsl(${hue},${needle?21:29}%,${Math.round(8+value-layer*1.2+brightness)}%)`)
        ctx.strokeStyle='#3c4037';ctx.lineWidth=2.7+span*.027
        ctx.beginPath();ctx.moveTo(center,256);ctx.lineTo(center+tilt,tip);ctx.stroke()
        if(needle){coniferCrown(ctx,random,center,tip,crownBase,span,tilt,palette);continue}
        for(let limb=0;limb<11;limb++){
          const step=(limb+random())/11,reach=span*Math.sin(Math.PI*step)**.64
          const side=limb%2?1:-1,across=reach*side*(.14+.68*random())
          const joint=tip+step*(crownBase-tip),branch=center+tilt*(1-step)+across
          const junction=Math.min(250,joint+.31*(crownBase-tip))
          ctx.lineWidth=1.2+2.8*step
          ctx.beginPath();ctx.moveTo(center+tilt*(256-junction)/(256-tip),junction)
          ctx.quadraticCurveTo(branch-across*.33,junction-12,branch,joint);ctx.stroke()
          const breadth=span*(.14+random()*.27),depth=Math.min(joint*.56,(crownBase-tip)*(.08+random()*.13))
          for(let leaf=0;leaf<18;leaf++){
            const angle=random()*tau,radius=Math.sqrt(random()),raise=radius*Math.sin(angle)
            const light=Math.round(5+(1-step)*13+random()*6+across/span*3-raise*5)
            ctx.fillStyle=palette[Math.max(0,light)]
            ctx.beginPath();ctx.ellipse(branch+breadth*radius*Math.cos(angle),joint+depth*raise,4+breadth*.38,Math.min(joint*.36,3+random()*7),across*.009,0,tau);ctx.fill()
          }
        }
      }
      if(mixed||pines)understoryCrown(ctx,random,sparse)
      const shade=ctx.createLinearGradient(0,84,0,248);shade.addColorStop(0,'#141d2100');shade.addColorStop(0.77,'#15251faa');shade.addColorStop(1,'#0c1b1deb')
      ctx.globalCompositeOperation='source-atop';ctx.fillStyle=shade;ctx.fillRect(0,0,1024,256)
      ctx.restore()
    }
  })
  canopyMaps.set(pines,map);return map
}
function vegetationWind(vector,strength,sim,sample={}){
  const {east,south}=plantWind(sample,sim,rainfallWind,strength,strength*1.18)
  return vector.set(east,south)
}

function crownBreeze(scene,material,settings,mixed,layered){
  const update=scene.userData.update,time={value:0}
  const strength=settings.wet?.036:.019,breeze={value:vegetationWind(new T.Vector2(),strength)},groveWindSample={}
  const moving=settings.quality>.8
  const sun=(scene.userData.sunOffset?.clone()??new T.Vector3(75,51,-31)).normalize()
  const motion=new T.Vector3(breeze.value.x,breeze.value.y,0)
  const sunStrength=()=>smooth(.41,2.78,scene.userData.sun?.intensity??(settings.wet?.41:2.78))
  const sunlight=new T.Vector4(sun.x,sun.y,sun.z,.17+.83*sunStrength())
  const contrast={value:settings.wet?.51:1}
  // zones() refreshes every 16 metres. Finish the staggered fade before a
  // cell can retire, even if the driver is heading towards its far corner.
  const reach=(settings.wet?540:960)-18
  const viewer=new T.Vector4(0,0,1e10,2e10)
  material.createNativeMaterial=params=>nativeGrove(params,{mixed,layered,moving,sun:sunlight,motion,viewer,contrast})
  const atlasRows=layered?`
      float ridgeVariant=step(.5,fract(dot(groveCenter,vec2(.0321,.0749))));
      float acrossRidge=step(abs(instanceMatrix[0].x),abs(instanceMatrix[0].z));
      groveRow+=2.*abs(ridgeVariant-acrossRidge);`:
      'groveRow+=2.*step(.5,fract(groveSeed*3.71));'
  scene.userData.update=sim=>{
    update?.(sim)
    viewer.set(sim.x,sim.z,(reach-84)**2,reach*reach)
    if(!moving)return
    time.value=sim.clock??0
    sunlight.w=.17+.83*sunStrength()
    vegetationWind(breeze.value,strength,sim,groveWindSample)
    motion.set(breeze.value.x,breeze.value.y,time.value)
  }
  material.customProgramCacheKey=()=>`grove-wind-${moving}-${mixed}-${layered}`
  material.onBeforeCompile=shader=>{
    shader.uniforms.forestViewer={value:viewer}
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      uniform vec4 forestViewer;
      varying float groveFade;`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying float groveFade;`).replace('#include <alphatest_fragment>',`#include <alphatest_fragment>
      if(groveFade>0.&&fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))<groveFade)discard;`)
    if(mixed){
      shader.uniforms.forestSlope={value:new T.Vector2(sun.x,sun.z)}
      shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
        uniform vec2 forestSlope;`)
    }
    shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
      vec2 fromDriver=instanceMatrix[3].xz-forestViewer.xy;
      groveFade=smoothstep(forestViewer.z,forestViewer.w,dot(fromDriver,fromDriver));
      if(groveFade>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
      float groveSeed=fract(dot(instanceMatrix[3].xz,vec2(.0731,.0577))+instanceMatrix[0].x*.297);
      vMapUv.x=mix(vMapUv.x,1.-vMapUv.x,step(.5,groveSeed));
      float groveRow=step(.5,fract(groveSeed*2.));
      ${mixed?`
      vec2 groveCenter=instanceMatrix[3].xz;
      float patchSeed=.22*sin(dot(groveCenter,vec2(.016,.021)))+.21*cos(dot(groveCenter,vec2(.029,-.009)));
      float elevation=.22*smoothstep(-15.,78.,instanceMatrix[3].y);
      float aspect=normalize(instanceMatrix[0].xyz).y*dot(normalize(instanceMatrix[0].xz),forestSlope.xy);
      float broadleaf=clamp(.41+patchSeed+.35*aspect-elevation,.09,.93);
      groveRow=1.-step(broadleaf,fract(dot(groveCenter,vec2(.01374,.07635))));
      ${atlasRows}`:''}
      float crownCurve=vMapUv.x*(1.-vMapUv.x);
      float crownShift=fract(groveSeed*7.17)-.5;
      vMapUv.x+=crownCurve*(crownShift*.55+(vMapUv.x-.5)*(groveSeed-.5)*.72);
      vMapUv.y=(vMapUv.y*240.+8.+groveRow*256.)/${mixed?'1024.':'512.'};`)
    if(!moving)return
    shader.uniforms.crownTime=time
    shader.uniforms.crownBreeze=breeze
    shader.uniforms.crownSun={value:sunlight}
    shader.uniforms.leafContrast=contrast
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      uniform float crownTime;
      uniform vec4 crownSun;
      varying vec2 canopyLight;
      uniform vec2 crownBreeze;`).replace('#include <project_vertex>',`
      vec4 grovePoint=instanceMatrix*vec4(transformed,1.);
      float delay=dot(instanceMatrix[3].xz,vec2(${plantPhaseAxis}))*.087;
      float swell=.53+.39*sin(crownTime*.83-delay)+.17*sin(crownTime*1.43-delay*1.66);
      float flutter=sin(dot(grovePoint.xz,vec2(.76,.32))-crownTime*3.25);
      grovePoint.xz+=crownBreeze*instanceMatrix[1].y*uv.y*uv.y*(swell+.11*flutter);
      vec3 viewToTree=normalize(instanceMatrix[3].xyz-cameraPosition);
      vec3 groveSide=normalize(instanceMatrix[0].xyz);
      vec3 groveFront=instanceMatrix[2].xyz;
      float lateral=uv.x*2.-1.;
      float crownArch=(1.-lateral*lateral)*(.64+.36*uv.y);
      vec2 profile=sin(vec2(11.69,4.77)*uv.x+vec2(24.,-8.3)*groveSeed);
      // Lower the secondary crowns along an irregular opening in each
      // stand. Both crossed panels use their own profile and share roots.
      float opening=smoothstep(.16,.87,-dot(profile,vec2(.61,.39)))*(.34+.66*fract(groveSeed*5.83));
      float tipOffset=dot(profile,vec2(.105,.071))-.237*opening;
      grovePoint.y+=tipOffset*uv.y*instanceMatrix[1].y;
      float crownDepth=(groveSeed-.5)*.35+dot(profile,vec2(.094,-.062));
      grovePoint.xyz+=groveFront*crownArch*instanceMatrix[1].y*crownDepth*min(1.,uv.y*2.);
      float facing=-dot(groveFront,viewToTree);
      float towards=facing*(1.5-.5*facing*facing);
      float roll=lateral+crownArch*dot(profile,vec2(.47,-.26));
      vec3 crownNormal=normalize(groveSide*roll+groveFront*crownArch*towards+vec3(0.,uv.y-.23+.12*profile.x,0.));
      float direct=max(0.,dot(crownNormal,crownSun.xyz));
      float glow=pow(max(0.,dot(crownSun.xyz,viewToTree)),4.);
      canopyLight=vec2((direct-.37)*crownSun.w-opening*(.09+.25*crownSun.w),glow*crownSun.w*uv.y*(1.-.74*opening));
      ${layered?`
      float canopyTop=smoothstep(.32,.94,uv.y);
      float sunward=dot(groveSide,crownSun.xyz)*lateral;
      canopyLight.x+=(canopyTop-.53)*(.09+.19*crownSun.w);
      canopyLight.x+=sunward*(.07+.16*canopyTop)*crownSun.w;
      canopyLight.y*=.36+.64*canopyTop;`:''}
      vec4 mvPosition=modelViewMatrix*grovePoint;
      gl_Position=projectionMatrix*mvPosition;`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      uniform float leafContrast;
      varying vec2 canopyLight;`).replace('#include <map_fragment>',`#include <map_fragment>
      float scatter=.32+.68*(1.-diffuseColor.a);
      float sunwardLeaf=smoothstep(.026,.224,diffuseColor.g);
      float relief=(sunwardLeaf-.31)*leafContrast;
      vec3 leafTint=relief*(vec3(.36,.24,.067)+canopyLight.x*vec3(.17,.12,.045));
      diffuseColor.rgb*=vec3(.96,.98,1.02)+canopyLight.x*vec3(.62,.47,.29)+leafTint;
      diffuseColor.rgb+=canopyLight.y*scatter*vec3(.097,.122,.036);`)
  }
}

function hillsidePlots(track,step){
  const {originX,originZ,pitch,rows}=forestSurveys[track.id]
  return [-originX*pitch,-originZ*pitch,(rows[0].length-1-originX)*pitch,(rows.length-1-originZ)*pitch,step]
}

function forestLight(scene,land,settings,canopy,track){
  const sunlight=scene.userData.sunOffset
  const zone=vegetationLight(track,land)
  if(!zone&&(!sunlight||!canopy))return
  const aspect=sunlight&&canopy?new T.Vector2(sunlight.x,sunlight.z).normalize():null
  return (color,east,south,level,cover,understory=false)=>{
    const height=zone?.(color,east,south,cover,settings.wet)??1
    if(!aspect)return height
    const facing=canopy(east+aspect.x*48,south+aspect.y*48,cover)
    const shaded=smooth(.22,.91,cover*.4+facing*.6)
    let opening=smooth(.04,.55,cover-facing)
    if(opening>0){
      const rise=land.groundAt(east+aspect.x*18,south+aspect.y*18)-(level??land.groundAt(east,south))
      opening*=(1-smooth(-3,5,rise))*(settings.wet?.25:1)
    }
    color.r*=1-.15*shaded+.17*opening
    color.g*=1-.09*shaded+.096*opening
    color.b*=1-.028*shaded-.043*opening
    if(understory)color.multiplyScalar(1-.21*shaded+.09*opening)
    return height
  }
}

function patchSector(track,limit){
  const {originX,originZ,pitch,rows:coverage}=forestSurveys[track.id]
  const columns=coverage[0].length-1,rows=coverage.length-1
  return (east,south)=>{
    const across=east/pitch+originX,down=south/pitch+originZ
    const col=Math.floor(across),row=Math.floor(down)
    if(col<0||col>=columns||row<0||row>=rows)return -1
    const index=col+row*columns
    const angle=Math.atan2(down-row-.5,across-col-.5)/tau+.5
    const sector=Math.floor(((angle+index*.381966)%1)*limit)
    return index*limit+sector
  }
}

function patchBudget(track,limit){
  const sector=patchSector(track,limit),{rows}=forestSurveys[track.id]
  const occupied=new Uint8Array((rows[0].length-1)*(rows.length-1)*limit)
  return (east,south)=>{
    const index=sector(east,south)
    if(index<0||occupied[index])return false
    occupied[index]=1
    return true
  }
}

// Yaw-only panels share a single scratch matrix per batch. Preserve Three's
// quaternion arithmetic; only the first axis picks up the slope of the roots.
function rootPanel(matrix,angle,span,height,east,level,south,rise){
  const y=Math.sin(angle*.5),w=Math.cos(angle*.5),c=1-y*(2*y),s=w*(2*y)
  matrix.set(c*span,0,s,east,rise,height,0,level,-s*span,0,c,south,0,0,0,1)
}

let brambleLeaves
function forestUnderstory(scene,land,settings,noise,track){
  const alpine=track.id==='AT',watkins=track.id==='US5',dry=track.id==='PT'
  const margin=woodlandMargins[track.id],local=localHills[track.id]??margin
  const suzuka=track.id==='JP',grass=alpine||suzuka||local?landUse(track,'grass'):null,shrubs=dry?landUse(track,'shrubs'):null
  const clearing=track.id==='BE'?scene.userData.woodlandClearance?.meadow:null
  const canopy=landUse(track,'rows'),sections=new Map(),frame=new T.Matrix4()
  const illumination=forestLight(scene,land,settings,canopy,track)
  const sector=(margin||track.id==='DE')&&patchSector(track,3),choices=sector&&new Map()
  const available=local&&!sector&&patchBudget(track,3)
  const random=generator(local?.seed??(alpine?495328:dry?148726:417280)),tone=new T.Color()
  const moss=new T.Color(alpine?0x657b45:dry?0x9a894e:0x788750),fern=new T.Color(alpine?0xbccf86:dry?0xccc38c:0xb5cb8d)
  const patches=local?[hillsidePlots(track,margin?11.4:8.2)]:alpine?[[120,-720,1260,420,5.1]]:dry?[[0,-600,1280,600,4.5]]:suzuka?[[-160,120,1120,1560,6.7]]:[[-28,692,538,1521,4.1],[309,-476,533,-238,3.4]]
  if(local){moss.setHex(local.leaf).multiplyScalar(.72);fern.setHex(local.grass).lerp(moss,.31)}
  function place(across,along,level,heading,height,color){
    const mown=watkins&&toeMeadow(across,along)<3
    const region=land.group(across,along)
    let section=sections.get(region)
    for(let panel=0;panel<3;panel++){
      const rotation=heading+panel*1.047,span=height*(1.53+.61*random())
      if(mown||(suzuka||track.id==='IT2')&&land.drySpan(across,along,span,rotation)<span)continue
      const deltaEast=Math.cos(rotation)*span*.5,deltaSouth=-Math.sin(rotation)*span*.5
      const left=land.groundAt(across-deltaEast,along-deltaSouth),right=land.groundAt(across+deltaEast,along+deltaSouth)
      rootPanel(frame,rotation,span,height,across,Math.min(level,(left+right)*.5)+height*.38,along,right-left)
      land.settleRoots(frame,left,right)
      if(!section)sections.set(region,section=new TerrainBatch())
      section.append(frame,color)
    }
  }
  for(const [west,north,limit,bottom,step] of patches){
    for(let south=north;south<bottom;south+=step)for(let east=west;east<limit;east+=step){
      const across=east+random()*step,along=south+random()*step,distance=land.clearance(across,along)
      if(distance<55**2||distance>133**2||land.waterAt(across,along)>.03)continue
      const cover=canopy(across,along,0)
      if(margin&&(cover<.15||cover>.84||clearing?.(across,along)<3))continue
      if(land.valley&&land.valley(across,along)?.bank<land.site.clearance+4)continue
      if(grass&&(cover<.12||grass(across,along,0)<.07))continue
      const scrub=shrubs?.(across,along,0)??0
      if(dry&&scrub<.11)continue
      const cluster=noise(across,along,21)*.71+noise(across,along,6)*.29
      const edge=dry?smooth(.07,.53,scrub):smooth(.05,.57,cover)*(1-.69*smooth(.68,1,cover))
      const level=land.groundAt(across,along)
      const uphill=land.groundAt(across,along+4)-land.groundAt(across,along-4)
      const incline=land.groundAt(across+4,along)-land.groundAt(across-4,along)
      const slope=Math.hypot(uphill,incline)/8,bank=smooth(.11,.28,slope)*(1-smooth(.39,.68,slope))
      if(random()>smooth(.24,.77,cluster)*(.73*edge+.44*bank)||watkins&&laneDistance(across,along,watkinsSegments,8.1)<8.1)continue
      const heading=Math.atan2(incline,uphill)+random()*.9-.45,shade=1-.29*cover
      const height=(.68+.67*random()+edge*.83+cluster*.32)*(dry?.62:1)
      tone.copy(moss).lerp(fern,cluster).multiplyScalar(shade*(settings.wet?.72:.97)*(.83+.28*random()))
      if(!sector){
        if(available&&!available(across,along))continue
        const growth=illumination?.(tone,across,along,level,cover,true)??1
        place(across,along,level,heading,height*growth,tone)
        continue
      }
      const index=sector(across,along)
      if(index<0)continue
      const road=land.nearestRoad(across,along),offset=Math.sqrt(distance)
      const facing=((across-road.x)*incline+(along-road.z)*uphill)/(8*offset)
      const score=height+2.4*smooth(-3,5,level-road.y+height)+smooth(-.05,.22,facing)-offset*.012
      const previous=choices.get(index)
      if(previous&&previous.score>=score)continue
      choices.set(index,{score,across,along,level,heading,height,cover,color:tone.clone()})
    }
  }
  if(choices)for(const {across,along,level,heading,height,cover,color} of choices.values()){
    const growth=illumination?.(color,across,along,level,cover,true)??1
    place(across,along,level,heading,height*growth,color)
  }
  if(!sections.size)return
  brambleLeaves??=texture(512,256,context=>{
    const seed=generator(932721)
    for(let branch=0;branch<104;branch++){
      const root=133+seed()*226,offset=seed()*414-207,tip=256+offset
      const high=24+Math.abs(offset)*.44+seed()*93
      context.strokeStyle='#755f47';context.lineWidth=1.5+seed()*2.5
      context.beginPath();context.moveTo(root,256);context.quadraticCurveTo(root,high+28,tip,high);context.stroke()
      for(let leaf=0;leaf<23;leaf++){
        const ratio=.16+.84*seed(),side=seed()<.5?-1:1
        const center=root+(tip-root)*ratio*ratio+side*(4+seed()*16)
        const up=high+(256-high)*(1-ratio)**2+56*(1-ratio)*ratio
        const light=22+seed()*19+38*(1-up/256)
        context.fillStyle=`hsl(${68+seed()*26},${14+seed()*19}%,${light}%)`
        context.beginPath();context.ellipse(center,up,8+seed()*12,4+seed()*4,-side*(.07+seed()*.81),0,tau);context.fill()
      }
    }
  })
  hillsideFoliage(scene,land,settings,sections,brambleLeaves,dry?.33:.57,watkins?0:settings.wet?206:293)
}

let wildOats
function meadowGrass(scene,land,settings,noise,track){
  const local=localHills[track.id],alpine=track.id==='AT',coastal=track.id==='NL',suzuka=track.id==='JP',pasture=alpine||coastal||suzuka||!!local
  const random=generator(local?local.seed+27:alpine?810497:coastal?542876:419615),sections=new Map(),frame=new T.Matrix4()
  const cover=landUse(track,pasture?'grass':'shrubs')
  const available=local&&patchBudget(track,4)
  const canopy=landUse(track,'rows'),illumination=forestLight(scene,land,settings,local&&canopy,track)
  const waterside=suzuka||track.id==='IT2'
  const golden=new T.Color(alpine||suzuka?0xd7ca72:coastal?0xd7bd79:0xe4c17b),sage=new T.Color(alpine||suzuka?0x88b653:coastal?0xa1ae6a:0x82915a),tone=new T.Color()
  const [west,north,limit,bottom,step]=local?hillsidePlots(track,7.6):alpine?[120,-720,1260,420,5.3]:coastal?[-320,-880,1280,880,5.6]:suzuka?[-160,120,1120,1560,5.7]:[-793,90,-472,386,3.1]
  if(local){golden.setHex(local.grass);sage.setHex(local.leaf)}
  for(let south=north;south<bottom;south+=step)for(let east=west;east<limit;east+=step){
    const across=east+(random()-.5)*step,along=south+(random()-.5)*step
    const offset=land.clearance(across,along)
    if(offset<54**2||offset>148**2||!pasture&&speedwayDistance(across,along,true)<3)continue
    if((coastal||waterside)&&land.waterAt(across,along)>.01)continue
    const density=cover(across,along,0)
    if(pasture&&density<(local?.32:suzuka?.24:.46))continue
    const cluster=noise(across,along,16)*.65+noise(across,along,4)*.35
    if(cluster<.32||random()>smooth(.29,.8,cluster)*.8)continue
    if(available&&!available(across,along))continue
    const shade=smooth(.41,.89,cluster+density*.42)*(.35+.63*random())
    const region=land.group(across,along),heading=random()*Math.PI
    let batch=sections.get(region)
    tone.copy(golden).lerp(sage,shade).multiplyScalar((settings.wet?.63:.91)*(.81+.39*random()))
    const growth=illumination?.(tone,across,along,null,canopy?.(across,along,0)??0,true)??1
    const height=(pasture?.27+cluster*.48+shade*.21:.42+cluster*.77+shade*.51)*growth
    for(let panel=0;panel<2;panel++){
      const angle=heading+panel*1.53,width=1.7+random()*1.9
      const span=waterside?land.drySpan(across,along,width,angle):width
      if(span<1)continue
      const segment=Math.cos(angle)*span*.5,depth=-Math.sin(angle)*span*.5
      const left=land.groundAt(across-segment,along-depth),right=land.groundAt(across+segment,along+depth)
      rootPanel(frame,angle,span,height,across,(left+right)*.5+height*.32,along,right-left)
      land.settleRoots(frame,left,right)
      if(!batch)sections.set(region,batch=new TerrainBatch())
      batch.append(frame,tone)
    }
  }
  if(!sections.size)return
  wildOats??=texture(512,192,context=>{
    const seed=generator(8731)
    const straw=context.createLinearGradient(0,192,0,14)
    straw.addColorStop(0,'#695942');straw.addColorStop(.36,'#a59977');straw.addColorStop(1,'#fff3d3')
    context.strokeStyle=straw
    for(let stem=0;stem<780;stem++){
      const base=50+seed()*385,span=base/512,reach=Math.sin(Math.PI*span)**2
      const top=189-(.19+reach*.81)*(.4+seed()*.6)*(141+34*Math.sin(span*37))
      const bend=(seed()-.41)*76,lean=base+bend
      context.lineWidth=1.3+seed()*3.1
      context.beginPath();context.moveTo(base,192);context.quadraticCurveTo(base+bend*.2,top+29,lean,top);context.stroke()
      if(top>114||seed()>.39)continue
      context.fillStyle=seed()<.43?'#eee2c6':'#c6b68c'
      context.beginPath();context.ellipse(lean,top,1.9,8,-Math.atan2(bend*.79,-29),0,tau);context.fill()
    }
  })
  hillsideFoliage(scene,land,settings,sections,wildOats,alpine?.63:1,pasture?(settings.wet?147:203):0)
}

function hillsideFoliage(scene,land,settings,sections,map,flex,reach){
  const blade=land.leafShape??=new T.PlaneGeometry(1,1,2,2)
  const straw=new T.MeshBasicMaterial({map,alphaTest:.39,side:T.DoubleSide})
  const time={value:0},update=scene.userData.update
  const strength=flex*(settings.wet?.21:.115),wind=vegetationWind(new T.Vector2(),strength),slopeWindSample={}
  const motion=new T.Vector3(wind.x,wind.y,0)
  straw.createNativeMaterial=params=>nativeUnderstory(params,motion,reach)
  const patches=[]
  scene.userData.update=sim=>{
    update?.(sim);time.value=sim.clock??0
    vegetationWind(wind,strength,sim,slopeWindSample)
    motion.set(wind.x,wind.y,time.value)
    if(reach)for(const {mesh,bounds} of patches){
      const east=Math.max(0,bounds.min.x-sim.x,sim.x-bounds.max.x)
      const south=Math.max(0,bounds.min.z-sim.z,sim.z-bounds.max.z)
      mesh.visible=east*east+south*south<(reach+32)**2
    }
  }
  straw.customProgramCacheKey=()=>`meadow-grass-${reach}`
  straw.onBeforeCompile=shader=>{
    shader.uniforms.oatTime=time
    shader.uniforms.oatWind={value:wind}
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      uniform float oatTime;
      uniform vec2 oatWind;`).replace('#include <project_vertex>',`
      vec4 stalk=instanceMatrix*vec4(transformed,1.);
      ${reach?`float oatVisibility=1.-smoothstep(${(reach*.7).toFixed(1)},${reach}.,distance(instanceMatrix[3].xz,cameraPosition.xz));
      stalk.y-=instanceMatrix[1].y*uv.y*(1.-oatVisibility);`:''}
      vec2 root=instanceMatrix[3].xz;
      float phase=dot(root,vec2(${plantPhaseAxis}))*.64-oatTime*2.66;
      float seed=fract(dot(root,vec2(.1347,.2583)));
      float gust=.67+.4*sin(phase)+.17*cos(phase*2.71+seed*4.9);
      float quiver=sin(phase*3.1+seed*12.4+dot(stalk.xz-root,vec2(1.3,.8)));
      float flexion=uv.y*uv.y*min(1.,instanceMatrix[1].y*1.2)${reach?'*oatVisibility':''};
      vec2 bend=(oatWind*gust+vec2(-oatWind.y,oatWind.x)*(.15*quiver))*flexion;
      float stem=max(.001,instanceMatrix[1].y*uv.y);
      stalk.xz+=bend;
      stalk.y-=stem-sqrt(max(0.,stem*stem-dot(bend,bend)));
      vec4 mvPosition=modelViewMatrix*stalk;
      gl_Position=projectionMatrix*mvPosition;`)
  }
  for(const [region,batch] of sections){
    const meadow=batch.mesh(blade,straw)
    meadow.name='terrain-understory'
    if(reach){
      meadow.computeBoundingBox()
      patches.push({mesh:meadow,bounds:meadow.boundingBox})
    }
    region.add(meadow)
  }
}

let oakLeaves
function coastOaks(scene,settings,group,land){
  oakLeaves??=texture(512,512,context=>{
    const random=generator(62571)
    const tones=['#526145','#626e51','#859059','#91975c','#a6ac70','#b5b774']
    for(let branch=0;branch<54;branch++){
      const angle=branch*2.39996,radius=Math.sqrt(random())
      const east=256+radius*Math.cos(angle)*185,up=238+radius*Math.sin(angle)*157
      context.beginPath();context.moveTo(251,418)
      context.quadraticCurveTo(226+random()*59,297,east,up)
      context.strokeStyle='#655b44';context.lineWidth=2+random()*4;context.stroke()
      for(let tuft=0;tuft<15;tuft++){
        const center=east+random()*91-45,high=up+random()*82-41
        for(let index=0;index<15;index++){
          const stem=random()*tau,reach=random()*28,tilt=random()-.5
          const leafEast=center+Math.cos(stem)*reach,leafUp=high+Math.sin(stem)*reach
          const light=T.MathUtils.clamp(Math.floor((430-leafUp)/121+random()*3-1),0,5)
          context.fillStyle=tones[light];context.beginPath()
          context.ellipse(leafEast,leafUp,6+random()*6,2.7+random()*3,tilt*2,0,tau);context.fill()
        }
      }
    }
  })
  const sectors=new Map(),up=new T.Vector3(0,1,0),frame=new T.Object3D(),vector=new T.Vector3()
  function limb(branches,base,end,radius,shade){
    vector.subVectors(end,base)
    frame.position.lerpVectors(base,end,.5)
    frame.scale.set(radius,vector.length()+radius*.15,radius)
    frame.quaternion.setFromUnitVectors(up,vector.normalize());frame.updateMatrix()
    branches.append(frame.matrix,shade)
  }
  function grow(east,level,south,height,span,angle,random){
    const sector=group(east,south)
    if(!sectors.has(sector))sectors.set(sector,{branches:new TerrainBatch(),crowns:new TerrainBatch()})
    const {branches,crowns}=sectors.get(sector)
    const base=new T.Vector3(east,level-.68,south),radius=Math.min(height*.79,span*.45)
    const bark=tint(0x62533d,0x948363,random())
    const fork=new T.Vector3(east+Math.cos(angle)*.43,level+height*.24,south+Math.sin(angle)*.43)
    limb(branches,base,fork,height*.045,bark)
    for(let arm=0;arm<7;arm++){
      const heading=angle+arm*2.39996,spread=arm?.41+random()*.39:.12
      const center=new T.Vector3(east+Math.cos(heading)*spread*radius,level+height*(.81+.15*random()-.34*spread),south+Math.sin(heading)*spread*radius)
      const joint=fork.clone().lerp(center,.55)
      joint.y-=.94*spread;joint.x+=random()-.5;joint.z+=random()-.5
      limb(branches,fork,joint,height*.026,bark);limb(branches,joint,center,height*.018,bark)
      for(let plate=0;plate<3;plate++){
        const size=radius*(.69+random()*.56)
        frame.scale.set(size,height*(.36+random()*.21),1)
        frame.position.copy(center);frame.position.y+=random()*.55
        frame.rotation.set(plate===2?-1.25:random()*.97-.45,heading+plate*1.58,random()*.56-.28,'YXZ')
        frame.updateMatrix();crowns.append(frame.matrix,tint(0x8a947c,0xd4d190,random()))
      }
    }
  }
  function draw(){
    if(!sectors.size)return
    const foliage=new T.MeshLambertMaterial({map:oakLeaves,alphaTest:.46,side:T.DoubleSide})
    const wood=land.solidPaint??=new T.MeshLambertMaterial()
    const trunk=new T.CylinderGeometry(.61,1,1,6),leaves=land.leafShape??=new T.PlaneGeometry(1,1,2,2)
    const update=scene.userData.update,time={value:0}
    const strength=settings.wet?.145:.073,wind=vegetationWind(new T.Vector2(),strength),oakWindSample={}
    const motion=new T.Vector3(wind.x,wind.y,0)
    scene.userData.update=sim=>{
      update?.(sim);time.value=sim.clock??0
      vegetationWind(wind,strength,sim,oakWindSample)
      motion.set(wind.x,wind.y,time.value)
    }
    foliage.createNativeMaterial=params=>nativeUnderstory(params,motion,0,true)
    foliage.customProgramCacheKey=()=>'monterey-oak-wind'
    foliage.onBeforeCompile=shader=>{
      shader.uniforms.oakTime=time
      shader.uniforms.oakWind={value:wind}
      shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
        uniform float oakTime;
        uniform vec2 oakWind;`).replace('#include <project_vertex>',`
        vec4 oakVertex=instanceMatrix*vec4(transformed,1.);
        float phase=dot(oakVertex.xz,vec2(.11,.13))-oakTime*2.42;
        float wave=.52+.32*sin(phase)+.16*sin(phase*3.+oakTime*1.3);
        oakVertex.xz+=oakWind*wave*uv.y*uv.y;
        vec4 mvPosition=modelViewMatrix*oakVertex;
        gl_Position=projectionMatrix*mvPosition;`)
    }
    for(const [sector,{branches,crowns}] of sectors){
      for(const [batch,shape,paint] of [[branches,trunk,wood],[crowns,leaves,foliage]]){
        const mesh=batch.mesh(shape,paint)
        mesh.receiveShadow=true;sector.add(mesh)
      }
    }
  }
  return {grow,draw}
}

function woodland(scene,group,land,settings,track){
  const {groves,forest,plots,groundAt,waterAt,lakeside,footprints,shadeGrove,castle,clearance}=land
  if(!groves.length)return
  const riviera=track.id==='MC',dunes=track.id==='NL',tropical=['MY','BR','BR2','SG'].includes(track.id)
  const dry=['PT','PT2','ES','FR2','IT3','US','US9','TR'].includes(track.id)
  const heightRange=riviera?[5,12]:dunes?[2,6]:dry?[5,13]:track.id==='SG'?[6,21]:tropical?[13,27]:forest||track.id==='IT'?[14,28]:[10,24]
  const tones=riviera?[0xabc3a3,0xffe9bf]:dunes||dry?[0xcbc390,0xffdb9b]:tropical?[0x88b69a,0xdbeeae]:[0xa9cbd8,0xf7efdb]
  const built=new Map(),lot=(east,south)=>Math.floor(east/32)*65536+Math.floor(south/32)
  const cultivated=track.id==='US5'?landUse(track,'crops'):null
  const park=track.id==='IT'||track.id==='BE'||track.id==='US9'?scene.userData.woodlandClearance:null
  function reserve(footprint){
    const [east,south]=footprint
    for(let across=-32;across<=32;across+=32)for(let along=-32;along<=32;along+=32){
      const key=lot(east+across,south+along)
      let neighbors=built.get(key)
      if(!neighbors)built.set(key,neighbors=[])
      neighbors.push(footprint)
    }
  }
  if(footprints)for(const footprint of footprints)reserve(footprint)
  else for(const [east,,south] of plots)reserve([east,south,1,0,19,19])
  // Programmable circuit structures register their rotated sub-footprints
  // before terrain runs. Include them in the same local-cell index used for
  // existing village plots, which keeps tree crowns and understory clear of
  // the Suzuka coaster and bridge approaches at every quality level.
  for(const footprint of scene.userData.circuitFootprints??[])reserve(footprint)
  function canopyWidth(east,south,width){
    if(park)width=Math.min(width,1.72*park.meadow(east,south))
    if(track.id==='BE'){
      const stream=land.valley(east,south)
      if(stream)width=Math.min(width,1.4*(stream.bank-land.site.clearance))
    }
    if(cultivated){
      const farm=cultivated(east,south,0)
      const meadow=scene.userData.woodlandClearance?.meadow
      if(meadow)width=Math.min(width,1.72*meadow(east,south))
      width=Math.min(width*(1-smooth(.13,.53,farm)),1.72*serviceClearance(track.id,east,south))
      width=Math.min(width,1.72*Math.max(Math.abs(east-186)-74,Math.abs(south-3)-70))
    }
    if(track.id==='US8'||track.id==='US9')width=Math.min(width,1.72*speedwayDistance(east,south,track.id==='US9'))
    if(track.id==='GB')width=Math.min(width,1.72*silverstoneDistance(east,south))
    if(castle&&Math.abs(east-castle.east)<560&&Math.abs(south-castle.south)<560)width=Math.min(width,1.74*(castle.laneDistance(east,south)-4.6))
    const neighbors=built.get(lot(east,south))
    if(!neighbors)return width
    let available=width
    for(const [center,depth,cosine,sine,halfWidth,halfDepth] of neighbors){
      const across=Math.abs((east-center)*cosine-(south-depth)*sine)-halfWidth
      const along=Math.abs((east-center)*sine+(south-depth)*cosine)-halfDepth
      const gap=Math.hypot(Math.max(0,across),Math.max(0,along))
      available=Math.min(available,2*(gap-0.55))
    }
    return available
  }
  const pines=canopyMixture(track)
  const temperate=forest||typeof pines==='number'||track.id==='IT'
  const geometry=settings.quality>.8?groveShape(temperate):new T.PlaneGeometry(1,1,temperate?2:1,1)
  const material=new T.MeshBasicMaterial({map:canopyMap(pines),alphaTest:0.41,side:T.DoubleSide})
  const local=localHills[track.id]??woodlandMargins[track.id],foothills=foothillSurveys[track.id]
  const layered=!!local||track.id==='AT'||track.id==='JP'||track.id==='A04'
  const coverMap=track.id==='A04'?mistwoodCover:layered?landUse(track,'rows'):null
  const woodlandLight=forestLight(scene,land,settings,coverMap,track)
  crownBreeze(scene,material,settings,typeof pines==='number',layered)
  if(foothills&&!settings.wet)foothillHaze(material)
  const picker=generator(16482+track.index*61),slots=Math.min(groves.length,settings.quality>.8?4700:2100)
  const oaks=track.id==='US9'&&settings.quality>.8?coastOaks(scene,settings,group,land):null
  const sections=new Map(),transform=new T.Matrix4()
  const dark=new T.Color(tones[0]),light=new T.Color(tones[1]),color=new T.Color()
  if((foothills||local)&&!settings.wet&&settings.quality>.8){
    const mapped=coverMap??landUse(track,'rows'),random=generator(412635+track.index*87)
    const [west,north,east,south]=local?hillsidePlots(track,22):foothills.bounds
    const restrict=!!local||foothills.restrict,stature=local??foothills
    const fieldCover=restrict?landUse(track,'crops'):null
    const pasture=restrict?landUse(track,'grass'):null
    const room=local&&patchBudget(track,3)
    const patch=field(9847+track.index*39)
    for(let row=north;row<south;row+=22)for(let col=west;col<east;col+=22){
      const center=col+random()*22,depth=row+random()*22
      const distance=clearance(center,depth)
      if(distance<375**2||distance>632**2||waterAt(center,depth)>.04)continue
      const cover=mapped(center,depth,restrict?0:smooth(.31,.75,patch(center,depth,138)))
      if(restrict&&(cover<.24||fieldCover?.(center,depth,0)>.24||pasture?.(center,depth,0)>.57))continue
      if(random()>.87*smooth(.16,.73,cover))continue
      const available=canopyWidth(center,depth,37+random()*38)
      if(available<26)continue
      const heading=random()*Math.PI,lateral=Math.cos(heading),forward=-Math.sin(heading)
      let span=land.drySpan(center,depth,available,heading)
      if(restrict){
        for(const side of [-1,1])for(let length=7;length<span*.5;length+=5){
          const sampleEast=center+side*lateral*length,sampleSouth=depth+side*forward*length
          if(mapped(sampleEast,sampleSouth,0)<.12||fieldCover?.(sampleEast,sampleSouth,0)>.32){span=2*(length-2.5);break}
        }
      }
      const across=lateral*span*.5,along=forward*span*.5
      const from=groundAt(center-across,depth-along),to=groundAt(center+across,depth+along)
      const level=groundAt(center,depth),rise=to-from
      if(Math.abs(rise)>span*.44)continue
      const height=(stature.base+random()*stature.growth)*(.69+.31*cover)
      const tintSeed=random()
      if(span<10||room&&!room(center,depth))continue
      rootPanel(transform,heading,span,height,center,Math.min(level,(from+to)/2)+height*.34,depth,rise)
      land.settleRoots(transform,from,to)
      const region=group(center,depth)
      color.copy(dark).lerp(light,tintSeed)
      woodlandLight?.(color,center,depth,level,cover)
      if(!sections.has(region))sections.set(region,new TerrainBatch())
      sections.get(region).append(transform,color)
    }
  }
  for(let slot=0;slot<slots;slot++){
    const start=Math.floor(slot*groves.length/slots),end=Math.floor((slot+1)*groves.length/slots)
    const index=start+Math.floor(picker()*(end-start))
    const [east,level,south,slope,shrub,density=.58,distant=0]=groves[index]
    const random=generator(1+siteSeed(east,south,track.index)%2147483646)
    const scrub=(track.id==='PT'||track.id==='FR2'||track.id==='US9')&&(shrub||slope>.31)
    const fringe=1-smooth(.29,.59,density)
    const habitat=track.id==='IT'?monzaPark(east,south,density):1
    const stature=track.id==='IT'?.65+.33*smooth(.38,1.52,habitat)+.12*smooth(.5,.91,density):1
    const height=T.MathUtils.lerp(...(scrub?[1.45,3.89]:heightRange),random())*(1-fringe*.19)*stature/(1+slope*0.42)
    const spread=height*((scrub?3.52:forest?1.55:riviera?0.88:1.9)+random()*1.08)*(1-fringe*.18)*(1+distant*.36)/(1+slope*1.4)
    const width=canopyWidth(east,south,spread)
    color.copy(dark).lerp(light,random())
    const bearing=random()
    let angle=bearing*Math.PI
    color.multiplyScalar(1+.081*fringe-.11*smooth(.66,.94,density))
    if(width<spread*0.53)continue
    const cover=coverMap?.(east,south,density)??density
    woodlandLight?.(color,east,south,level,cover)
    const single=distant>0&&bearing<Math.min(1,distant*3)
    if(single||layered&&clearance(east,south)<210**2){
      const road=land.nearestRoad(east,south)
      const approach=Math.atan2(east-road.x+road.rz*86,south-road.z-road.rx*86)
      angle=approach+(bearing-.5)*(single?.54:1.18)
    }
    const region=group(east,south)
    const upper=layered?height*(.91+.14*smooth(.22,.84,cover)):height
    shadeGrove(east,south,width,upper,color)
    if(oaks&&!scrub&&clearance(east,south)<174**2){
      oaks.grow(east,level,south,height,width,angle,random)
      continue
    }
    for(let panel=0;panel<(single?1:2);panel++){
      const rotation=angle+panel*(Math.PI/2+(random()-.5)*.83)
      const panelHeight=upper*(panel?(layered?.56+.17*cover:.74)+random()*.29:1)
      const available=width*(panel?.71+random()*.29:1)
      const span=lakeside?land.drySpan(east,south,available,rotation):available
      if(span<available*.18)continue
      const across=Math.cos(rotation)*span*.42,along=-Math.sin(rotation)*span*.42
      const left=groundAt(east-across,south-along),right=groundAt(east+across,south+along)
      const shrink=Math.min(1,panelHeight*0.65/Math.max(0.01,Math.abs(right-left)))
      const center=Math.min(level,(left+right)*0.5)
      const rise=(right-left)*shrink/0.84
      rootPanel(transform,rotation,span*shrink,panelHeight,east,Math.max(center,level-panelHeight*0.17)+panelHeight*0.37,south,rise)
      // Here the samples are at 42% of the unscaled width, not the final
      // edges. Resolve those edges after shrinking to fit steep slopes.
      land.settleRoots(transform)
      if(!sections.has(region))sections.set(region,new TerrainBatch())
      sections.get(region).append(transform,color)
    }
  }
  oaks?.draw()
  for(const [region,section] of sections){
    const woods=section.mesh(geometry,material)
    woods.name='terrain-woodland';woods.renderOrder=2;region.add(woods)
  }
}

let citySkin
function skyline(scene,{plots,footing},track){
  if(!plots.length)return
  citySkin??=texture(256,512,ctx=>{
    const seed=generator(608),glass=ctx.createLinearGradient(0,0,0,512)
    glass.addColorStop(0,'#ecf5ff');glass.addColorStop(0.35,'#aacbdb');glass.addColorStop(1,'#526776')
    ctx.fillStyle=glass;ctx.fillRect(0,0,256,512)
    for(let row=0;row<32;row++){
      ctx.fillStyle='#d6dadb';ctx.fillRect(0,row*16,256,3)
      ctx.fillStyle='#31394480';ctx.fillRect(0,row*16+3,256,2)
      for(let col=0;col<16;col++){
        ctx.fillStyle=seed()<0.74?'#182b4480':'#e0e9f326'
        ctx.fillRect(col*16+1,row*16+4,14,11)
        if(seed()<0.19){ctx.fillStyle='#ecede8a0';ctx.fillRect(col*16+1,row*16+4,14,5)}
      }
    }
  })
  citySkin.wrapS=citySkin.wrapT=T.RepeatWrapping
  const budget=640,parts=[],roof=[],oval=[],crown=[]
  const districts={
    CN:[3,17,0.16,0xa8b0be,0xe5e6e6],SG:[9,45,0.31,0x7499a6,0xd4e3e8],
    AZ:[4,21,0.12,0xbbab96,0xf6e4cc],US3:[5,27,0.13,0xb5a190,0xf5dcad],
    US2:[4,18,0.08,0xbdd6df,0xfff4df],SA:[5,24,0.19,0xbeb7a9,0xffefd8],
    AE:[3,15,0.15,0xbab8ad,0xffead2],AU:[3,23,0.13,0x97aaba,0xe5e3de],
    CA:[4,26,0.11,0x939da8,0xded3c7],BR:[2,4,0,0xb7ad9e,0xf8f3e3],
    MX:[3,16,0.07,0xb3a897,0xf7e2c9],BR2:[3,18,0.07,0xa7c0c1,0xf7f1e9],
    RU:[2,9,0.05,0xbfc5c8,0xf1eade],US7:[2,4,0,0xdec2aa,0xf3f4e7]
  }
  const [baseFloors,scale,roundChance,shadeLow,shadeHigh]=districts[track.id]??[5,36,0.28,0x9da6b3,0xf5ece0]
  const orientation=generator(13415+track.index*4527)()*Math.PI/2
  const paulista=track.id==='BR'
  const visible=plots.length>budget?plots.slice().sort((first,second)=>(second[5]??0)-(first[5]??0)||first[3]-second[3]).slice(0,budget):plots
  for(const [east,level,south,distance,district,fixed] of visible){
    const seed=siteSeed(east,south,track.index)
    const random=generator(1+seed%2147483646),roofline=generator(1+(seed+923647)%2147483646)
    const floors=fixed??(baseFloors+Math.round((0.4+random()**2)*scale*smooth(98,342,distance)*smooth(0.26,0.89,district)))
    const thickness=fixed?14:paulista?9+random()*6:14+random()*12
    const span=fixed?18:paulista?11+random()*8:14+random()*14,height=floors*3.2
    const shade=tint(shadeLow,shadeHigh,random())
    const angle=paulista?paulistaStreet(east,south)*Math.PI/180:orientation+(random()<0.27?0.38:0)
    const rounded=floors>13&&random()<roundChance,radius=(thickness+span)*0.265
    const base=level-(paulista?.85:4),foot=Math.min(base,footing(east,south,rounded?radius*2:thickness,rounded?radius*2.26:span,angle))
    const shellHeight=height+base-foot
    if(rounded){
      const glass=tint(0x7597ac,0xb0bfc4,random())
      oval.push([east,foot+shellHeight/2,south,radius,shellHeight,radius*1.13,angle,glass])
      crown.push([east,base+height,south,radius*0.93,2.2,radius*1.04,angle,shade])
      const tiers=1+Math.floor(roofline()*3),lift=0.021+roofline()*0.026
      for(let section=0;section<tiers;section++){
        const offset=section*height*lift
        crown.push([east,base+height+offset,south,radius*(0.73-section*0.18),height*lift*1.17,radius*(0.78-section*0.18),angle,shade])
      }
      if(floors>24&&roofline()<0.48){
        const antenna=height*(0.08+roofline()*0.17)
        crown.push([east,base+height+(tiers-1)*height*lift+antenna/2,south,0.36,antenna,0.36,angle,shade])
      }
      continue
    }
    parts.push([east,foot+shellHeight/2,south,thickness,shellHeight,span,angle,shade])
    if(paulista){
      const tiles=fixed?shade:tint(0x8f5439,0xbfb3a7,roofline())
      roof.push([east,base+height,south,thickness+.61,.57,span+.61,angle,tiles])
      if(fixed){
        for(let floor=1;floor<fixed;floor++)roof.push([east,base+floor*3.2,south,thickness+1.48,.32,span+.84,angle,shade])
        roof.push([east,base+height+1.94,south,7.12,3.88,7.92,angle,shade])
      }else if(roofline()<.47){
        crown.push([east,base+height+.82,south,1.04,1.22,1.04,angle,tint(0x4b6980,0x879c9f,roofline())])
      }
      continue
    }
    roof.push([east,base+height,south,thickness+0.6,0.94,span+0.6,angle,shade])
    if(random()<0.58){
      const second=3.1+height*random()*0.28,scale=0.49+roofline()*0.36
      const shift=(roofline()-0.5)*(1-scale)*thickness*0.86
      const upperEast=east+Math.cos(angle)*shift,upperSouth=south-Math.sin(angle)*shift
      parts.push([upperEast,base+height+second/2,upperSouth,thickness*scale,second,span*0.66,angle,shade])
      roof.push([upperEast,base+height+second,upperSouth,thickness*scale+0.48,1.3,span*0.66+0.52,angle,shade])
      if(floors>18&&roofline()<0.53)roof.push([upperEast,base+height+second+6,upperSouth,0.7,12,0.7,angle,shade])
    }
    if(floors>12&&random()<0.36){
      const shift=thickness*0.47
      roof.push([east+Math.cos(angle)*shift,base+height*0.55,south-Math.sin(angle)*shift,thickness*0.23,height*1.1,span*0.41,angle,shade])
    }
    if(floors>9&&random()<0.28){
      for(const sign of [-1,1]){
        const offset=thickness*0.49*sign
        roof.push([east+Math.cos(angle)*offset,base+height*0.52,south-Math.sin(angle)*offset,0.88,height*1.04,span+0.86,angle,shade])
      }
      for(let floor=4;floor<floors;floor+=5)roof.push([east,base+floor*3.2,south,thickness+1.6,0.87,span+1.52,angle,shade])
    }
  }
  const matrix=new T.Object3D()
  for(const batch of [parts,roof,oval,crown]){
    if(!batch.length)continue
    const round=batch===oval||batch===crown,skin=batch===parts||batch===oval
    const shell=round?new T.CylinderGeometry(0.91,1,1,14):new T.BoxGeometry()
    const material=skin?new T.MeshStandardMaterial({map:citySkin,roughness:0.36,metalness:0.32}):new T.MeshLambertMaterial()
    if(skin){
      const facadeWidth=round?'3.14159*(length(instanceMatrix[0].xyz)+length(instanceMatrix[2].xyz))':'abs(normal.x)>.5?length(instanceMatrix[2].xyz):length(instanceMatrix[0].xyz)'
      material.customProgramCacheKey=()=>`skyline-windows-${round}`
      material.onBeforeCompile=shader=>{
        shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
          float frontage=${facadeWidth};
          float columnCount=max(1.,floor(frontage/2.6+.5));
          float rowCount=max(1.,floor(length(instanceMatrix[1].xyz)/3.2+.5));
          float firstColumn=floor(fract(dot(instanceMatrix[3].xz,vec2(.017,.023)))*16.);
          vMapUv=(vMapUv*vec2(columnCount,rowCount)+vec2(firstColumn,0.))/vec2(16.,32.);`)
      }
    }
    const mesh=new T.InstancedMesh(shell,material,batch.length)
    batch.forEach(([east,up,south,across,height,depth,angle,shade],index)=>{
      matrix.position.set(east,up,south);matrix.rotation.y=angle;matrix.scale.set(across,height,depth);matrix.updateMatrix()
      mesh.setMatrixAt(index,matrix.matrix);mesh.setColorAt(index,shade)
    })
    scene.add(mesh)
  }
}

const iztaccihuatl=[[-.071,.79,.048],[-.026,.92,.041],[.002,1,.037],[.035,.85,.026],[.068,.74,.042]]
function volcanoHeight(offset,cone){
  if(cone){
    const rim=Math.abs(offset),flank=Math.max(0,rim-.004)
    const shoulder=smooth(.013,.053,rim)*(1-smooth(.053,.144,rim))
    const profile=flank*(1+.061*Math.tanh(offset*27)-.09*shoulder)
    const notch=1-smooth(0,.002,Math.abs(offset-.002))
    return (1-.009*notch)/(1+profile*6.5+profile*profile*24)
  }
  let height=0,weight=0
  for(const [center,fraction,radius] of iztaccihuatl){
    const distance=Math.abs(offset-center)/radius
    const shoulder=fraction/(1+.29*(Math.hypot(.11,distance)-.11)+.24*distance*distance)
    const influence=shoulder**14
    height+=shoulder*influence;weight+=influence
  }
  return T.MathUtils.lerp(1,height/weight,smooth(0,.007,Math.abs(offset)))
}

function mountainSurvey(track){
  const origin={
    AT:[47.2245,14.7644,705,75700,Math.atan2(-594,-164)],
    MX:[19.40611,-99.09250,2238,105050,Math.atan2(411,-57),110680,4900],
    IT:[45.62056,9.28944,175,78000,Math.atan2(88,917)],
    JP:[34.8417,136.5389,45,91400,Math.atan2(390,-473)],
    RU:[43.41028,39.9682722,6,80900,Math.atan2(-108,-168)]
  }[track.id]
  const [latitude0,longitude0,elevation,metres,azimuth,meridian=111100,snowLine=3000]=origin
  const summits=track.id==='MX'?[
    [19.02222,-98.62778,5393,0,0,'cone'],
    [19.17889,-98.64167,5230,0,0,'ridge']
  ]:track.id==='AT'?[
    [47.06333,14.56722,2396,.26,36],
    [47.37472,14.63583,2417,.18,58],
    [47.36345,14.68189,2416,.15,56],
    [47.33928,14.73610,2397,.19,48],
    [47.22723,15.04911,1988,.30,43],
    [47.16327,14.90502,1670,.32,29]
  ]:track.id==='RU'?[
    [43.55056,39.84333,663,.21,27],
    [43.94111,39.90194,2850,.19,47],
    [43.80139,40.2025,3238,.26,55],
    [43.54833,40.48056,3357,.32,43]
  ]:track.id==='IT'?[
    [45.93694,7.86667,4634,.091,62],
    [45.91667,9.20889,1682,.169,62],
    [45.95333,9.38750,2410,.124,62],
    [45.83250,9.37917,922,.074,62],
    [45.85833,9.46889,1875,.143,158]
  ]:[
    [35.15861,136.45278,1144,.158,34],
    [35.11944,136.44528,1099,.124,43],
    [35.02056,136.41778,1212,.105,52],
    [35.00139,136.42111,1161,.081,39],
    [34.97389,136.43389,906,.193,37],
    [34.7665,136.374444,819,.29,33]
  ]
  const erosion=field(42623)
  const peaks=summits.map(([latitude,longitude,altitude,width,frequency,volcano])=>{
    const east=(longitude-longitude0)*metres,north=(latitude-latitude0)*meridian
    const range=Math.hypot(east,north),base=elevation+range*range/12742000
    return {bearing:Math.atan2(east,north)-azimuth,height:(altitude-base)/range,snow:(snowLine-base)/range,width,frequency,range,volcano}
  })
  return (east,south)=>{
    const heading=Math.atan2(east,-south)
    const spur=erosion(east,south,.043)-.5
    const rib=erosion(east,south,.013)-.5
    let height=0,snowSum=0,distanceSum=0,weightSum=0
    for(const peak of peaks){
      const offset=T.MathUtils.euclideanModulo(heading-peak.bearing+Math.PI,tau)-Math.PI
      let rise
      if(peak.volcano){
        const flank=volcanoHeight(offset,peak.volcano==='cone')
        rise=peak.height*flank*(1+(.043*spur+.025*rib)*smooth(.006,.085,Math.abs(offset)))
      }else{
        const distance=Math.abs(offset)/peak.width
        const shelf=erosion(east,south,peak.width*.57)-.5
        const bend=.018*spur+.025*shelf
        const outcrop=erosion(east-south*bend,south+east*bend,1.37/peak.frequency)
        const ledge=smooth(0,.18,distance)*(.23*shelf+.099*spur)
        const incision=Math.abs(outcrop-.5)*(peak.frequency>100?.19:.115)-.036*rib
        const profile=distance*(1-ledge)
        rise=peak.height*(1-incision*smooth(0,.032,distance))/(1+.24*profile+.51*profile*profile)
      }
      const weight=rise**7
      distanceSum+=peak.range*weight;snowSum+=peak.snow*weight;weightSum+=weight
      height=Math.max(height,rise)
    }
    return {height,snow:snowSum/weightSum,distance:distanceSum/weightSum}
  }
}

const ridgeSurveys={
  MC:{origin:[300,-350,7],ranges:[3600,2700,1600],contours:[
    [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,
      19,59,65,125,253,396,602,646,696,867,910,1064,1116,1016,845,766,723,570,513,480,424,430,411,366,
      383,352,394,427,467,551,535,384,228,144,126,0,0,0,0,0,0,0,0,0,0,0,0,0],
    [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,37,37,38,
      38,70,145,234,305,442,401,485,653,701,711,720,768,802,784,806,775,684,620,534,518,501,574,552,
      551,511,444,466,473,414,382,281,264,313,340,231,130,95,56,0,0,0,0,0,0,0,0,0],
    [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,
      0,0,9,26,72,131,136,203,255,264,335,390,392,427,463,462,470,475,459,430,410,387,346,373,
      369,363,358,361,351,411,437,461,461,414,400,317,232,178,130,77,35,4,0,5,0,0,0,0]
  ]},
  US9:{origin:[-355,-25,234.5],ranges:[12400,4600,1950],contours:[
    [8,4,0,1,0,0,4,31,39,45,40,29,30,33,20,-9,-9,-9,-9,-9,-9,-9,31,114,
      143,160,234,254,316,214,204,257,306,329,352,425,499,604,629,636,661,608,618,634,470,369,322,506,
      590,677,702,569,587,753,880,998,1051,916,681,532,362,268,81,35,11,12,13,7,14,9,8,12],
    [109,156,168,171,163,147,158,175,182,180,157,159,151,154,156,165,161,175,185,171,174,164,151,159,
      157,156,170,165,171,153,231,269,271,292,355,371,379,359,353,398,416,411,410,406,368,337,292,241,
      220,209,239,240,289,308,304,257,203,215,276,285,272,252,190,146,103,98,146,143,157,153,164,150],
    [172,203,207,220,210,235,256,276,256,252,236,214,199,239,242,248,252,266,267,251,264,283,284,280,
      275,256,254,242,232,214,194,167,143,163,149,142,146,164,191,197,215,208,199,162,197,201,201,196,
      200,191,188,187,180,156,164,155,150,161,163,188,199,191,203,205,214,188,201,221,240,232,235,216]
  ]},
  BR:{origin:[-350,140,780],ranges:[11900,6100,3100],contours:[
    [797,843,825,803,816,807,805,815,810,810,827,821,834,835,855,838,827,811,827,839,835,833,806,788,
      781,806,842,832,843,819,802,853,855,821,850,794,805,797,793,805,799,735,773,792,792,802,819,823,
      833,808,799,811,815,801,797,798,795,801,827,826,807,792,800,812,794,771,758,752,731,767,794,809],
    [756,740,734,770,801,801,810,810,805,817,812,818,807,815,796,818,794,782,755,788,793,803,787,771,
      794,777,792,789,788,783,794,797,816,824,813,803,790,795,807,787,785,792,779,754,781,790,791,803,
      822,830,845,821,837,834,843,826,835,830,824,817,818,808,799,795,784,794,798,814,807,793,780,766],
    [732,740,753,756,749,750,748,743,735,735,735,735,735,735,735,771,785,775,773,735,735,735,735,737,
      742,751,760,775,790,795,798,804,804,779,799,801,807,808,809,791,789,783,791,790,789,767,757,769,
      778,742,759,759,762,775,788,796,763,779,792,795,796,796,789,778,794,775,764,750,744,734,742,734]
  ]},
  MY:{origin:[0,250,38],ranges:[11900,6100,3100],contours:[
    [289,574,612,551,477,360,162,106,110,101,104,72,91,102,88,191,266,183,114,153,75,64,36,45,
      35,50,13,10,8,8,16,8,8,9,5,-2,0,15,14,17,19,19,5,2,3,5,4,12,
      7,9,7,7,8,8,16,19,49,56,59,84,58,150,205,171,84,74,81,79,164,100,63,134],
    [85,79,86,71,54,40,32,60,59,55,66,86,132,79,121,116,129,84,60,70,58,77,36,21,
      18,18,10,16,12,12,14,24,48,41,28,14,15,12,12,12,15,11,18,22,20,13,21,12,
      19,56,64,68,88,56,51,56,60,58,53,58,60,60,55,51,70,73,68,65,54,69,78,91],
    [68,44,42,43,48,44,36,64,65,75,60,47,46,33,33,41,48,20,22,36,32,23,49,53,
      50,28,26,18,18,15,27,30,25,18,38,35,31,24,22,17,23,36,22,19,28,28,25,32,
      33,41,56,55,71,75,67,57,68,88,97,79,76,45,44,50,49,49,54,66,72,56,57,54]
  ]},
  FR2:{origin:[-150,95,426],ranges:[14100,6300,3400],contours:[
    [897,755,699,485,412,328,465,355,536,513,329,314,220,171,116,72,27,-5,156,147,110,175,140,125,
      41,121,166,109,204,270,321,443,503,539,583,718,771,539,677,763,667,687,766,765,614,409,458,645,
      746,775,760,746,848,663,705,736,716,669,687,680,616,441,424,630,611,628,532,619,802,819,774,730],
    [529,490,412,353,302,371,410,495,475,461,436,418,375,315,242,251,230,201,170,179,184,141,152,252,
      278,291,283,320,192,207,224,258,307,405,563,587,518,488,520,589,619,604,666,698,792,748,757,726,
      678,520,459,487,565,580,670,735,647,659,650,644,692,717,694,693,692,674,640,622,608,604,594,565],
    [435,409,411,411,410,411,411,408,410,402,397,379,348,309,293,258,241,211,192,201,209,218,204,208,
      205,204,211,223,241,270,297,320,315,357,376,400,438,461,459,485,504,532,548,576,622,650,671,682,
      692,646,650,592,555,504,478,460,490,548,536,543,542,523,518,511,502,500,505,522,523,476,492,509]
  ]},
  PT2:{origin:[225,130,132],ranges:[10800,5100,2400],contours:[
    [150,141,158,169,188,199,190,173,162,141,114,96,57,44,111,100,86,110,143,127,-6,-6,-6,-6,
      -6,-6,-6,-6,-6,5,-6,-6,-6,-6,-6,-6,-6,-6,-6,-6,-6,-6,-6,-6,-6,-6,-6,5,
      22,28,30,65,85,86,94,124,143,170,153,159,204,217,201,233,271,258,294,313,212,216,176,137],
    [297,325,391,432,454,408,400,328,298,315,331,366,363,392,383,431,492,490,487,462,385,303,205,171,
      140,126,109,108,102,109,113,95,94,95,87,81,79,65,83,84,72,69,68,72,67,71,74,73,
      103,99,95,102,111,112,115,127,142,148,148,139,127,146,138,159,168,180,184,181,184,195,235,295],
    [218,257,270,299,314,311,325,350,373,377,372,380,357,305,279,220,179,164,247,239,181,166,171,164,
      144,140,130,126,124,132,128,110,125,125,128,127,126,148,147,138,127,127,116,118,125,120,120,103,
      108,116,110,113,106,127,148,151,175,186,190,171,150,149,152,158,157,159,163,168,172,187,209,213]
  ]},
  IT2:{origin:[-365,-230,39],ranges:[12000,5500,3100],contours:[
    [27,23,23,21,14,14,19,21,13,10,7,10,10,11,10,13,15,15,32,21,23,29,29,30,
      34,36,43,48,55,68,93,148,204,315,217,268,281,318,318,298,372,399,309,209,342,443,434,461,
      457,310,384,475,466,463,369,412,454,311,238,262,247,240,204,199,154,99,58,42,32,29,37,30],
    [43,39,34,33,28,32,33,31,32,29,35,30,28,33,38,38,37,34,37,40,42,45,50,53,
      61,61,67,74,87,93,112,129,151,185,194,220,223,261,257,229,181,160,97,67,63,130,217,202,
      251,263,205,228,249,222,224,248,226,189,161,223,219,191,175,145,116,101,67,58,54,56,50,44],
    [59,50,51,46,36,35,36,39,37,40,37,44,43,47,41,43,45,44,44,46,49,57,58,57,
      58,65,76,72,77,88,92,97,109,114,115,95,111,78,70,71,69,62,61,72,101,144,204,187,
      178,203,146,153,217,205,197,197,199,193,205,175,143,147,140,128,115,106,98,88,76,73,60,59]
  ]},
  GB:{origin:[850,180,152],ranges:[13400,6300,3000],contours:[
    [143,155,148,142,136,131,125,143,143,131,121,133,116,103,105,97,100,99,101,97,86,97,98,107,
      106,109,127,142,128,124,112,103,86,87,80,83,80,81,100,103,108,109,124,130,113,123,117,122,
      114,125,133,131,134,134,147,144,169,156,158,170,155,162,167,168,158,153,169,160,160,170,158,147],
    [161,143,134,127,142,149,149,146,136,129,130,124,120,142,115,119,110,116,123,125,117,126,132,127,
      129,121,109,104,103,114,121,124,126,116,123,133,125,124,131,138,124,126,121,126,115,122,131,140,
      123,123,121,100,108,118,126,139,120,125,137,144,135,115,134,143,142,143,150,154,155,153,158,167],
    [152,160,158,158,157,157,148,158,151,158,156,137,142,139,138,139,142,146,160,163,146,151,145,150,
      130,123,119,115,110,124,122,116,126,130,140,146,137,158,159,145,150,151,157,162,163,164,159,153,
      147,141,124,128,131,138,132,125,116,119,141,144,143,148,150,146,160,165,167,165,164,145,142,151]
  ]},
  FR3:{origin:[160,-90,219],ranges:[11800,5200,2500],contours:[
    [190,187,199,234,244,272,266,232,239,255,254,254,263,259,248,256,261,264,265,262,271,265,250,254,
      246,234,214,202,228,249,267,276,271,270,256,258,249,243,235,238,234,218,212,195,208,179,184,184,
      229,218,202,198,239,201,228,207,214,220,218,220,222,224,223,223,224,218,218,218,209,208,210,200],
    [193,203,218,228,246,248,244,245,242,255,256,245,239,222,221,218,227,228,248,243,232,223,217,221,
      236,244,232,230,219,217,218,227,220,199,210,237,246,252,250,246,223,229,235,253,247,284,284,264,
      276,279,250,275,234,208,202,190,188,187,187,194,195,196,193,181,191,184,182,182,188,191,189,190],
    [221,229,236,235,235,247,236,253,246,258,262,256,255,256,260,261,251,239,249,240,226,221,227,209,
      208,207,210,215,236,224,232,237,238,239,231,221,226,236,238,239,234,228,220,213,206,200,201,207,
      212,218,205,207,211,209,209,211,213,213,213,203,191,189,190,187,186,192,189,193,197,207,216,219]
  ]},
  US8:{origin:[-57,0,220],ranges:[10800,4700,2050],contours:[
    [352,396,381,328,323,307,276,274,309,353,305,353,324,310,332,316,326,309,328,316,320,340,339,341,
      357,369,340,322,346,328,330,324,355,313,317,315,319,313,305,288,255,253,263,263,267,263,257,270,
      240,232,229,240,246,269,270,265,282,296,307,301,302,306,311,301,293,287,259,288,283,267,297,290],
    [275,288,292,294,295,311,328,322,310,300,283,282,264,267,267,297,318,316,340,327,367,338,350,381,
      359,353,374,333,324,321,281,271,260,258,259,254,255,261,279,301,281,294,295,300,305,305,298,300,
      285,268,271,261,238,265,269,266,282,279,270,265,270,258,253,230,248,243,268,252,259,269,271,278],
    [257,259,263,254,250,266,259,256,254,259,232,231,219,232,244,248,242,245,250,244,250,260,258,262,
      258,268,270,259,252,257,251,241,250,242,247,238,247,247,243,243,250,241,240,239,250,262,259,259,
      255,260,256,242,248,249,252,237,252,260,250,251,246,223,243,240,243,241,254,249,228,232,253,259]
  ]},
  ZA:{origin:[-290,50,1466],ranges:[12700,5400,2900],contours:[
    [1528,1575,1591,1614,1575,1604,1638,1672,1631,1609,1628,1596,1560,1574,1615,1591,1570,1617,1652,1681,1665,1643,1626,1614,
      1614,1599,1586,1551,1580,1594,1581,1553,1545,1565,1582,1578,1550,1529,1497,1473,1506,1515,1535,1530,1504,1490,1467,1455,
      1472,1473,1431,1431,1423,1388,1405,1391,1386,1345,1357,1376,1406,1413,1457,1456,1429,1473,1514,1526,1555,1559,1528,1530],
    [1508,1519,1526,1488,1463,1455,1472,1488,1470,1473,1505,1530,1554,1543,1521,1515,1508,1489,1466,1494,1514,1530,1552,1573,
      1582,1600,1582,1566,1569,1592,1608,1604,1589,1584,1571,1564,1546,1537,1549,1551,1528,1515,1526,1516,1489,1499,1475,1474,
      1474,1471,1439,1428,1430,1426,1446,1446,1434,1429,1416,1395,1386,1406,1422,1438,1448,1468,1482,1484,1486,1494,1512,1511],
    [1476,1453,1440,1434,1428,1434,1442,1448,1457,1467,1476,1474,1485,1493,1491,1477,1462,1446,1441,1460,1467,1463,1462,1480,
      1494,1503,1512,1519,1516,1505,1493,1505,1531,1546,1563,1562,1547,1535,1530,1528,1528,1545,1533,1515,1504,1496,1489,1481,
      1475,1475,1471,1471,1458,1457,1450,1445,1432,1426,1436,1447,1457,1453,1445,1451,1447,1441,1436,1427,1416,1408,1418,1431]
  ]},
  US:{origin:[-680,-120,155],ranges:[13800,6900,2900],contours:[
    [194,191,196,205,202,198,180,199,197,208,213,229,221,209,200,222,216,210,207,192,182,174,175,172,
      169,176,173,178,172,169,170,168,171,164,164,157,152,144,136,148,149,148,152,164,167,167,158,143,
      132,119,120,122,131,136,119,125,121,143,146,157,155,149,154,129,153,150,136,139,144,175,186,190],
    [160,170,174,208,212,187,181,183,186,179,178,191,191,190,189,190,189,187,179,186,189,189,187,179,
      173,176,182,183,186,184,184,182,181,181,187,187,180,184,186,185,183,177,166,163,170,175,181,161,
      151,143,135,135,139,146,148,154,155,161,165,137,138,141,140,146,146,147,165,148,151,155,155,157],
    [168,169,169,162,157,159,159,167,169,163,160,163,164,170,174,175,167,172,175,176,175,172,176,186,
      181,178,178,176,172,169,171,176,178,177,176,179,179,173,172,171,178,173,164,166,167,173,178,181,
      184,189,183,176,172,170,164,158,155,156,150,144,145,150,153,154,155,156,159,162,161,160,164,170]
  ]},
  ES:{origin:[340,-285,120],ranges:[15200,6500,3100],contours:[
    [539,680,874,949,745,615,650,762,915,816,712,645,653,686,673,704,787,717,614,649,481,503,427,346,
      314,276,238,279,287,272,219,152,115,173,239,380,276,282,157,80,68,54,23,-8,-13,-13,-13,-13,
      -13,-13,-13,-13,-6,6,35,43,115,147,120,192,332,411,390,401,499,452,379,210,253,270,304,367],
    [219,188,170,185,214,234,215,203,168,162,198,221,224,240,222,220,219,221,200,195,188,169,160,153,
      157,153,137,128,130,123,113,107,98,94,68,57,58,143,157,167,197,278,357,446,471,466,437,387,
      353,353,361,325,351,317,396,310,370,502,517,478,409,383,282,287,185,164,166,192,209,223,234,245],
    [132,169,188,173,190,191,157,139,122,122,125,186,181,171,139,164,188,192,176,164,163,158,147,135,
      128,118,113,116,113,103,101,92,89,77,77,76,82,77,74,96,149,224,216,211,140,140,117,115,
      123,131,127,106,105,117,124,128,107,148,155,161,157,176,168,167,166,170,167,156,131,140,130,135]
  ]},
  HU:{origin:[490,30,237],ranges:[12100,5700,2700],contours:[
    [275,306,210,205,234,247,262,293,309,288,274,279,240,256,267,303,286,260,261,266,279,254,251,219,
      210,216,164,176,181,174,165,181,177,176,168,139,122,125,117,111,115,113,111,119,113,110,113,111,
      111,124,115,116,116,129,133,136,141,146,142,146,140,147,150,155,175,194,227,216,203,268,253,246],
    [277,290,286,298,315,296,302,262,249,245,267,279,284,277,265,252,244,233,211,194,190,183,187,183,
      189,191,193,202,204,248,199,278,288,210,199,172,156,151,161,149,143,154,149,149,150,153,152,148,
      154,152,158,159,158,165,164,172,183,195,224,224,222,216,223,217,207,198,190,207,227,268,275,254],
    [255,263,273,286,297,305,318,332,323,304,306,314,310,299,288,283,278,268,260,260,262,264,267,266,
      270,270,253,246,236,238,236,239,236,228,215,200,175,178,183,191,218,228,248,252,235,253,260,248,
      234,240,251,250,245,245,243,240,238,236,231,237,244,236,235,242,240,234,241,238,229,231,233,254]
  ]},
  TR:{origin:[-570,-240,129],ranges:[11100,5900,2800],contours:[
    [488,296,220,173,110,113,92,105,105,120,194,124,119,127,166,194,228,264,246,222,242,342,318,298,
      301,262,225,280,254,307,320,296,315,328,342,309,342,395,338,318,307,249,217,217,226,242,219,149,
      200,212,227,196,177,124,100,99,104,117,178,223,311,355,225,187,164,191,254,330,272,190,306,442],
    [173,130,107,124,159,136,119,123,136,156,164,197,211,219,208,211,241,247,244,255,255,235,228,223,
      199,205,207,251,219,189,185,190,164,263,296,275,246,232,267,237,209,189,169,176,176,170,160,147,
      150,145,135,134,108,114,112,139,141,145,112,120,128,123,122,126,111,117,94,95,139,163,197,221],
    [129,136,137,146,144,148,155,155,164,168,165,178,175,184,198,209,209,222,224,208,216,212,219,202,
      195,186,200,225,208,191,190,156,167,177,178,168,196,224,256,294,292,307,289,279,231,183,176,185,
      190,139,139,123,101,126,130,133,141,141,152,148,127,133,126,119,110,106,108,98,106,106,100,125]
  ]},
  PT:{origin:[300,0,100],ranges:[13100,5900,2800],contours:[
    [29,36,44,50,43,38,47,32,66,81,82,77,78,110,148,184,216,231,187,160,196,273,462,663,
      742,548,524,717,714,812,784,569,433,402,417,415,410,385,401,350,309,291,315,284,329,309,261,231,
      258,252,248,230,238,228,190,179,156,126,104,99,71,62,46,85,78,39,52,58,50,-2,6,11],
    [56,57,73,74,73,62,58,49,71,76,87,83,87,95,98,113,105,126,161,205,202,219,220,218,
      246,294,324,350,384,364,413,521,544,482,451,398,391,349,308,271,261,269,239,278,255,255,233,221,
      226,190,173,189,163,151,193,163,165,158,157,151,146,142,137,124,116,95,81,99,91,100,93,58],
    [113,108,99,65,88,112,104,88,76,77,97,103,111,116,108,107,124,123,129,146,151,153,182,170,
      183,163,177,157,174,195,183,201,186,188,207,215,177,213,182,191,166,147,198,185,189,191,190,180,
      202,189,159,159,202,192,134,151,157,149,141,138,111,121,134,111,119,111,105,117,114,113,111,106]
  ]},
  IT3:{origin:[0,0,265],ranges:[13300,6100,3400],contours:[
    [688,788,792,770,711,897,869,761,700,919,967,762,649,425,393,444,402,569,673,729,582,842,1005,1102,
      1112,1047,990,826,1135,1148,1162,1171,1135,1091,1040,1033,817,856,798,813,644,591,639,689,730,935,1049,1095,
      984,887,940,895,756,697,663,541,647,664,639,751,679,533,512,624,532,607,569,635,667,541,503,605],
    [342,348,308,384,387,324,351,255,202,195,213,249,263,252,264,270,301,311,309,337,383,410,505,560,
      748,780,816,690,801,901,965,930,844,1024,1019,967,965,927,914,1033,1028,1005,856,845,851,749,643,802,
      805,785,721,561,497,426,354,322,325,312,323,300,289,280,285,288,294,283,244,325,275,332,323,311],
    [247,228,222,242,233,226,231,248,250,251,268,253,258,270,273,280,288,292,297,307,318,327,346,364,
      383,411,427,479,479,541,512,469,534,555,585,589,500,569,500,578,616,565,529,561,467,481,450,420,
      397,377,367,339,329,334,324,324,320,306,300,286,279,273,267,257,252,242,243,239,248,257,255,239]
  ]},
  US5:{origin:[700,120,480],ranges:[11800,6200,3100],contours:[
    [586,559,525,509,528,530,476,461,392,374,416,507,495,519,510,512,400,344,362,413,453,526,564,554,
      570,559,537,483,413,428,389,423,378,238,175,255,315,366,393,449,500,509,501,537,547,549,566,561,
      535,512,540,545,548,581,573,578,605,602,573,549,546,587,619,603,578,612,614,589,561,528,553,575],
    [504,509,551,555,532,420,479,480,510,444,386,442,445,365,404,400,383,356,307,289,281,242,229,214,
      232,234,214,228,247,285,280,293,297,317,327,354,370,405,418,454,464,498,489,473,467,498,511,533,
      557,596,525,598,607,581,605,602,623,604,546,586,610,606,604,611,562,499,475,425,496,511,514,520],
    [447,427,404,392,381,363,403,399,384,374,354,359,351,343,355,344,361,357,368,353,350,365,365,365,
      371,374,380,386,404,401,389,391,390,368,356,360,373,386,394,398,406,409,398,399,403,415,426,422,
      416,409,413,424,450,463,474,499,523,532,535,529,527,534,533,523,513,485,445,421,418,427,432,431]
  ]},
  DE3:{origin:[620,0,100],ranges:[17900,10200,4900],contours:[
    [227,220,254,255,257,225,274,255,222,240,234,230,202,224,244,223,300,353,421,486,427,493,505,538,
      471,418,442,190,88,89,90,89,86,85,84,87,85,95,95,102,100,82,95,95,88,95,104,106,
      108,108,109,105,106,101,105,105,101,98,111,103,110,113,108,112,105,111,109,112,112,123,168,217],
    [125,121,158,234,202,168,159,163,160,175,220,254,300,315,341,342,402,453,460,372,317,233,115,111,
      111,108,110,102,101,104,111,119,117,111,104,99,100,117,113,113,104,109,103,103,96,96,104,105,
      106,103,111,105,100,124,124,125,109,119,105,105,103,110,117,119,111,111,119,122,124,123,122,125],
    [125,123,121,108,120,123,125,111,118,121,123,119,120,126,122,119,121,126,126,127,122,113,105,107,
      102,106,105,103,107,107,106,109,114,122,122,118,117,105,109,104,108,110,105,101,96,96,103,96,
      108,106,95,97,108,114,117,104,116,104,105,105,105,104,121,121,125,124,122,123,121,105,104,118]
  ]},
  BE:{origin:[0,880,422],ranges:[6900,4600,3100],contours:[
    [373,436,439,459,510,552,542,499,498,544,521,513,550,585,542,517,523,535,560,587,619,623,634,645,
      626,609,598,594,585,564,564,555,525,515,489,494,484,492,506,511,508,520,536,552,565,572,582,575,
      570,539,493,413,323,396,457,495,513,506,494,496,399,348,456,496,507,528,538,534,559,559,468,499],
    [420,432,461,466,478,498,508,479,456,394,455,476,492,496,490,503,521,530,538,542,545,581,599,598,
      595,606,597,578,552,545,550,556,557,576,573,571,578,578,576,570,580,578,588,588,577,587,565,506,
      441,430,470,472,542,551,537,527,516,509,479,460,415,384,331,328,375,391,454,462,455,449,442,432],
    [421,397,379,380,389,421,433,456,479,486,502,500,507,519,511,503,493,478,515,533,527,554,572,587,
      574,557,539,519,502,487,496,500,504,511,511,516,522,523,523,546,552,519,472,468,454,446,462,490,
      506,513,526,532,538,537,530,513,496,490,472,444,429,404,389,388,369,350,353,365,372,395,433,435]
  ]},
  DE:{origin:[0,-300,619],ranges:[6600,4100,2600],contours:[
    [648,728,674,636,620,583,538,521,551,501,495,448,390,415,462,483,490,476,491,428,492,512,494,468,
      459,465,494,504,486,472,486,498,538,547,566,573,584,596,625,623,596,585,617,574,586,630,668,579,
      554,578,564,555,541,535,558,534,512,509,498,499,546,561,560,497,469,506,540,537,622,660,625,636],
    [580,543,542,566,532,514,531,452,432,461,472,472,495,514,532,545,523,516,494,494,534,559,528,531,
      538,541,528,509,501,490,482,442,445,451,464,496,499,510,519,561,574,570,568,578,571,591,614,632,
      613,601,585,577,583,578,587,590,539,528,526,529,495,510,527,520,487,512,539,548,535,553,565,596],
    [578,578,590,599,571,573,547,532,524,493,505,535,564,568,575,585,604,609,603,603,600,597,569,553,
      566,606,611,589,564,559,536,501,503,504,481,486,530,550,571,611,612,620,628,641,640,621,612,599,
      560,542,543,526,514,513,506,500,514,522,526,535,531,510,532,532,529,526,534,549,557,569,556,565]
  ]},
  DE2:{origin:[2100,-1750,623],ranges:[12000,9000,6600],contours:[
    [467,505,560,462,473,477,491,493,539,576,573,498,581,553,558,523,567,595,622,629,667,621,609,583,
      559,477,507,492,474,477,442,425,420,419,429,413,453,482,466,456,490,601,541,499,483,419,491,458,
      449,460,516,543,521,528,534,555,603,610,580,612,614,596,599,586,637,587,574,564,525,495,510,494],
    [508,516,493,503,512,520,528,536,542,572,564,579,598,577,609,644,659,583,595,596,653,621,604,529,
      582,551,575,581,515,517,514,464,420,405,426,482,528,528,515,564,536,511,513,490,449,404,477,433,
      461,451,516,537,507,484,494,539,549,565,586,621,614,553,577,586,642,622,602,582,555,553,552,528],
    [548,563,569,552,557,527,471,482,541,535,561,597,651,611,609,625,658,612,620,631,596,550,559,523,
      605,608,629,628,603,529,530,492,452,425,480,504,531,547,531,564,501,474,481,475,458,437,496,496,
      510,506,508,535,532,519,517,520,467,482,480,550,608,624,639,617,615,612,601,588,575,590,552,546]
  ]}
}

function ridgeBlend(left,from,to,right,weight){
  const rise=to-from,before=from-left,after=right-to
  const start=before*rise>0?2*before*rise/(before+rise):0
  const end=rise*after>0?2*rise*after/(rise+after):0
  return T.MathUtils.lerp(from,to,weight*weight*(3-2*weight))+weight*(1-weight)*((1-weight)*start-weight*end)
}

function ridgeHeight(samples,fraction){
  const phase=fraction*samples.length,index=Math.floor(phase),count=samples.length
  return ridgeBlend(samples[(index+count-1)%count],samples[index%count],samples[(index+1)%count],samples[(index+2)%count],phase-index)
}

let ridgeMap
function ridgeTexture(){
  if(ridgeMap)return ridgeMap
  const noise=field(83163)
  ridgeMap=terrainPixels(256,({data})=>{
    const height=new Float32Array(256*256)
    for(let row=0;row<256;row++)for(let column=0;column<256;column++){
      const warp=noise(column,row,32,7)-.5,drift=noise(column+124,row+76,16,15)-.5
      const across=column+warp*17+drift*4,along=row+drift*9
      const patch=noise(across,along,32,7),fringe=noise(across,along,8,31)
      const shrub=noise(across,along,4,63),twig=noise(across,along,1),gully=noise(across,along,16,15)
      const index=(row*256+column)*4
      data[index]=255*(.59*patch+.24*fringe+.12*shrub+.05*twig)
      data[index+1]=255*(.23*fringe+.42*shrub+.35*twig)
      height[index>>2]=Math.abs(gully-.5)+.34*Math.abs(fringe-.5)+.065*shrub
    }
    // Wrapped central differences of the same erosion field. terrainPixels
    // reverses the rows, so the second normal component changes sign.
    for(let i=0;i<height.length;i++){
      const base=i&65280
      data[4*i+2]=128+590*(height[base+((i-1)&255)]-height[base+((i+1)&255)])
      data[4*i+3]=128+590*(height[(i+256)&65535]-height[(i-256)&65535])
    }
  })
  ridgeMap.anisotropy=2
  return ridgeMap
}

const montereyFoothills=[
  [2,32,53,39,28,23,21,20,20,7,-8,-23,-13,-1,7,7,8,6,4,-2,-9,4,13,25,25,30,19,12,-4,-31,-50,-65,-64,-52,-60,-61,-43,-18,-10,-8,-3,-14,-51,-24,2,-12,-11,-9,-20,-8,-12,-14,-13,-19,-38,-53,-65,-52,-42,-38,-38,-53,-46,-35,-7,15,35,36,15,-18,-20,-11],
  [-8,23,33,34,24,20,35,27,18,8,-1,-17,-30,-26,-32,-29,-27,-26,-22,-16,-5,10,22,9,-15,-23,-34,-29,-16,-9,-39,-50,-64,-77,-77,-51,-24,-37,-41,-39,-20,-40,-62,-36,-27,-41,-43,-47,-35,-19,-27,-39,-29,-38,-42,-54,-73,-61,-47,-32,-41,-64,-60,-57,-47,-27,2,29,26,-2,-26,-33],
  [-27,-12,17,29,5,3,22,18,16,5,-10,-23,-36,-32,-25,-22,-22,-11,-1,-14,2,6,19,26,8,-17,-33,-47,-46,-29,-41,-38,-47,-69,-87,-62,-36,-45,-70,-52,-44,-53,-76,-56,-57,-62,-27,-25,-16,-43,-43,-51,-31,-33,-46,-74,-79,-81,-78,-78,-70,-44,-24,-19,-29,-30,-30,1,31,-2,-26,-48],
  [-46,-20,12,15,-9,-1,24,20,13,5,-4,-23,-41,-2,6,-5,-6,12,-5,2,13,12,20,24,0,4,6,-27,-60,-61,-61,-48,-70,-77,-76,-86,-67,-56,-89,-77,-79,-56,-86,-75,-77,-64,-48,-28,-37,-65,-67,-53,-30,-34,-28,-45,-45,-69,-68,-83,-47,-68,-57,-42,-34,-16,11,2,21,26,-8,-54],
  [-65,-41,-15,-1,-27,-14,16,43,40,19,5,-29,-36,-1,9,5,10,12,-9,3,23,29,31,38,22,2,-20,-36,-29,-62,-75,-81,-88,-80,-77,-106,-82,-77,-97,-93,-91,-83,-90,-95,-80,-72,-56,-54,-61,-77,-88,-55,-51,-66,-54,-39,-63,-50,-52,-49,-97,-50,-35,-30,-28,-9,-14,-3,9,10,-9,-44],
  [-77,-67,-29,-15,-40,-28,8,40,16,-2,-16,-30,-46,0,1,2,15,19,9,-1,23,42,43,41,39,19,10,-12,-18,-31,-60,-88,-92,-76,-89,-107,-88,-108,-107,-110,-108,-107,-104,-103,-94,-96,-82,-69,-82,-91,-97,-86,-75,-86,-75,-83,-91,-81,-73,-58,-38,-96,-65,-36,-19,-52,-48,-18,-4,-7,0,-35],
  [-74,-75,-41,-37,-53,-18,23,13,12,10,-11,-30,-49,-7,8,8,11,23,25,9,21,41,48,43,33,13,22,6,-19,-46,-68,-87,-97,-91,-91,-113,-116,-114,-110,-81,-64,-75,-102,-81,-57,-86,-86,-71,-72,-73,-94,-103,-105,-100,-88,-104,-107,-107,-83,-81,-40,-80,-64,-60,-35,-74,-60,-22,4,-9,-32,-52],
  [-87,-77,-55,-57,-45,-8,12,-18,-9,-1,-24,-40,-52,-7,1,-9,-6,18,25,10,19,24,33,31,23,8,10,-3,-17,-48,-60,-97,-101,-104,-113,-117,-110,-80,-95,-93,-56,-48,-96,-80,-37,-75,-75,-64,-54,-69,-68,-88,-79,-109,-112,-116,-121,-120,-115,-84,-62,-114,-91,-75,-53,-79,-60,-53,-14,-41,-66,-64]
]

const watkinsFoothills=[
  [-37,-18,-3,6,14,18,20,17,16,15,11,9,7,5,3,0,-3,-6,-9,-10,-11,-13,-17,-17,-19,-24,-24,-31,-41,-54,-49,-44,-41,-39,-40,-37,-33,-25,-22,-17,-14,-9,-6,-5,-5,-5,-7,-8,-7,-7,-1,1,4,8,14,19,21,25,26,26,23,19,18,16,12,11,6,2,-4,-10,-19,-27],
  [-47,-25,-12,0,9,12,13,12,10,9,5,0,0,-4,-8,-11,-16,-19,-20,-20,-21,-21,-20,-20,-21,-22,-25,-25,-24,-34,-58,-55,-51,-52,-46,-43,-36,-30,-25,-20,-14,-12,-13,-12,-11,-14,-14,-17,-14,-12,-6,-2,5,17,26,29,32,35,38,38,33,31,29,22,14,3,-9,-7,-8,-13,-21,-33],
  [-54,-35,-16,-7,-3,0,2,2,3,-1,-6,-11,-14,-19,-25,-28,-28,-29,-30,-32,-33,-35,-34,-35,-34,-32,-28,-24,-31,-56,-74,-69,-67,-61,-56,-52,-46,-35,-27,-18,-15,-17,-18,-19,-24,-27,-27,-27,-19,-19,-11,2,17,32,35,38,42,44,42,42,43,43,38,30,21,12,-1,-11,-30,-25,-28,-37],
  [-67,-40,-31,-24,-20,-14,-13,-4,-4,-8,-17,-24,-31,-33,-37,-36,-34,-32,-31,-35,-42,-49,-51,-46,-48,-49,-51,-56,-70,-75,-88,-91,-82,-71,-68,-62,-54,-42,-28,-26,-28,-32,-31,-30,-34,-37,-34,-35,-33,-27,-15,0,10,19,26,26,32,37,39,39,41,34,32,26,21,12,-1,-15,-33,-41,-43,-48],
  [-63,-51,-50,-49,-39,-34,-26,-19,-15,-12,-27,-35,-42,-48,-54,-42,-36,-33,-37,-47,-50,-55,-64,-63,-64,-67,-73,-84,-84,-85,-86,-90,-101,-92,-87,-85,-73,-64,-48,-44,-47,-49,-52,-47,-42,-48,-42,-42,-42,-31,-22,-15,-4,1,8,14,21,25,30,28,25,20,10,6,8,6,-6,-21,-42,-59,-65,-67],
  [-82,-72,-75,-71,-66,-59,-42,-31,-25,-29,-39,-53,-58,-67,-50,-46,-42,-45,-53,-63,-72,-78,-81,-75,-70,-75,-88,-92,-86,-85,-87,-91,-107,-108,-108,-103,-97,-95,-78,-65,-65,-65,-64,-65,-57,-45,-57,-47,-45,-42,-32,-24,-18,-8,-3,4,12,18,26,30,27,15,-6,-13,-22,-27,-31,-49,-60,-70,-75,-88],
  [-98,-107,-106,-103,-93,-86,-72,-62,-56,-53,-63,-75,-81,-65,-46,-49,-55,-66,-79,-88,-95,-91,-89,-82,-77,-87,-99,-97,-93,-88,-88,-91,-99,-123,-121,-116,-112,-110,-99,-82,-79,-74,-71,-74,-66,-55,-56,-58,-54,-45,-42,-35,-26,-20,-16,3,13,22,30,34,28,19,10,-1,-19,-43,-62,-66,-75,-83,-84,-101],
  [-116,-120,-124,-127,-124,-116,-108,-95,-83,-79,-85,-99,-90,-78,-72,-72,-85,-107,-113,-105,-104,-109,-103,-99,-102,-104,-111,-107,-100,-92,-87,-88,-96,-110,-123,-132,-129,-114,-106,-88,-79,-79,-78,-86,-74,-68,-68,-69,-66,-55,-45,-44,-29,-18,-1,21,30,36,39,40,39,33,29,16,0,-22,-58,-82,-89,-105,-111,-113]
]

const suzukaFoothills=[
  [32,36,34,26,17,9,4,0,0,3,-4,-8,-10,-11,-11,-12,-15,-18,-21,-22,-22,-22,-11,-10,-9,-9,-9,-16,-16,-11,-9,-5,-5,-7,0,10,14,16,20,19,26,27,29,31,26,23,20,19],
  [21,24,25,27,31,16,15,7,-1,0,14,2,2,-3,-2,-5,-14,-15,-10,-12,-22,-24,-11,-12,-10,-14,-23,-23,-21,-21,-21,-19,-18,-10,2,5,6,11,14,11,13,23,20,16,8,8,14,22],
  [22,25,24,26,24,13,6,-2,-4,-10,-13,-9,4,5,-6,-12,-17,-15,-19,-24,-25,-26,-25,-26,-27,-29,-28,-25,-26,-25,-20,-8,-6,-2,-6,-1,6,9,9,6,10,13,2,5,7,15,19,23],
  [13,15,22,22,21,31,18,10,4,2,-5,-14,-19,-17,-19,-21,-21,-25,-28,-28,-27,-27,-27,-28,-28,-29,-29,-30,-19,-26,-18,-12,-12,-4,-9,-4,0,0,4,3,-3,-1,3,6,7,9,11,12],
  [7,6,11,16,21,38,11,11,0,-7,-8,-7,-19,-19,-23,-22,-26,-26,-26,-27,-27,-29,-28,-29,-29,-29,-30,-30,-25,-24,-22,-18,-15,-9,-10,-10,-5,-7,-7,-5,-3,-1,0,4,8,8,8,9],
  [-1,6,8,10,14,38,17,18,20,16,3,1,1,-18,-23,-27,-25,-25,-26,-27,-27,-29,-29,-29,-30,-30,-30,-28,-25,-20,-17,-17,-15,-16,-13,-9,-11,-10,-7,-7,-4,-3,-2,1,11,16,8,7]
]

const spielbergFoothills=[
  [49,50,65,88,101,135,173,205,233,252,237,205,195,217,212,205,190,152,101,72,55,42,32,28,24,21,17,13,9,4,0,-3,-5,-7,-9,-10,-10,-11,-11,-9,4,31,23,12,15,26,46,51],
  [50,54,67,76,102,158,196,249,307,337,359,331,287,306,334,273,244,198,170,102,63,53,50,62,62,32,5,-4,-4,-3,-5,-6,-7,-10,-11,-13,-14,-14,-15,-14,-10,5,29,45,43,44,46,47],
  [19,23,29,35,66,82,101,159,204,285,340,380,411,362,339,278,232,170,134,107,72,78,85,73,61,12,-2,-3,-4,-5,-6,-8,-8,-10,-13,-14,-15,-16,-17,-17,-16,-2,26,34,50,39,39,16],
  [17,22,24,27,31,35,38,74,136,213,214,289,312,401,357,296,221,172,164,104,94,62,42,24,12,6,1,-1,-3,-4,-5,-7,-9,-10,-12,-14,-16,-17,-18,-19,-18,-13,21,36,47,9,11,13],
  [22,31,43,85,117,106,68,45,51,110,153,221,287,390,419,312,231,248,231,136,109,105,64,31,15,11,2,1,0,-3,-5,-6,-8,-10,-12,-14,-16,-18,-19,-20,-18,-14,5,33,3,4,8,13],
  [19,63,163,194,226,195,215,171,70,56,181,313,401,448,497,390,295,371,250,197,199,131,98,34,24,18,5,3,1,-2,-4,-6,-8,-10,-13,-14,-16,-18,-20,-21,-19,-13,-9,-3,0,1,3,7]
]

const foothillSurveys={
  JP:{origin:[465,385],pitch:300,source:suzukaFoothills,bounds:[-500,-1000,1500,2000],base:11,growth:9,restrict:true,forest:[
    '563057756322210100011420264110011354116887343454','414468788503478852102022773011224684303666344266',
    '011188989969898412622143304521622514211377104222','345159978804443000000000000074514213060520000001',
    '023639409812410000000100000000301123010000012111','311017509968910000003100000200021100200000000001'
  ]},
  AT:{origin:[500,-225],pitch:300,source:spielbergFoothills,bounds:[-600,-1400,1500,900],base:16,growth:11,restrict:true,forest:[
    '410037999999999999951122111100000000000279866798','000039989999999999971455772100000000000012642000',
    '349669999989979999883389740000000000000013027444','121102597896899999815344231000000000000001567740',
    '898999845999979989934994200000000000000000795013','699999997599999879999982100000000000000001354202'
  ]},
  US5:{origin:[375,505],pitch:200,source:watkinsFoothills,bounds:[-649,-1001,1418,2030],base:16,growth:10},
  US9:{origin:ridgeSurveys.US9.origin,pitch:150,source:montereyFoothills,bounds:[-1493,-1186,920,1162],base:9,growth:6}
}

// Every column visits the same neighbours. Fold the range limits and row
// offsets into a small stencil once instead of walking eight rays per point.
function foothillLighting(positions,rows,sun){
  const horizontalSun=Math.sqrt(Math.max(.0001,1-sun.y*sun.y))
  const sunLimit=(.76*horizontalSun)**2,stride=rows+1
  const directions=[[2,0],[-2,0],[0,1],[0,-1],[2,1],[-2,1],[2,-1],[-2,-1]]
  const probes=Array.from({length:stride},(_,row)=>{
    const offsets=[]
    for(const [across,along] of directions){
      const delta=3*(across*stride+along)
      for(let step=1;step<=7;step=step*2+1){
        if(row+along*step<0||row+along*step>rows)break
        offsets.push(delta*step,1-.032*step)
      }
      offsets.push(0)
    }
    return new Float64Array(offsets)
  })
  return (index,normal)=>{
    const center=index*3,samples=probes[index%stride]
    const x=positions[center],y=positions[center+1],z=positions[center+2]
    let cover=0,shadow=0,horizon=0
    for(let i=0;i<samples.length;){
      const offset=samples[i++]
      if(!offset){cover+=Math.min(.46,horizon);horizon=0;continue}
      const weight=samples[i++]
      let neighbor=center+offset
      if(neighbor<0)neighbor+=positions.length
      else if(neighbor>=positions.length)neighbor-=positions.length
      const east=positions[neighbor]-x,up=positions[neighbor+1]-y,south=positions[neighbor+2]-z
      const planar=east*east+south*south
      if(planar<1)continue
      const inverse=1/Math.sqrt(planar+up*up)
      const elevation=(east*normal.x+up*normal.y+south*normal.z)*inverse
      horizon=Math.max(horizon,elevation*weight)
      const light=east*sun.x+south*sun.z
      if(light<=0||light*light<=sunLimit*planar)continue
      const horizontal=Math.sqrt(planar),facing=light/(horizontal*horizontalSun)
      shadow=Math.max(shadow,smooth(.76,.98,facing)*smooth(-.085,.11,(up*horizontalSun-horizontal*sun.y)*inverse))
    }
    return Math.min(.44,cover*.143+shadow*.21)
  }
}

// Reach the same 14 m sample grid in fewer probes. Distance to the road
// increases by at most the distance travelled. Allow two cells for the
// interpolated grid and refine the last crossing to avoid terraced seams.
function foothillInset(land,x,z,east,south,limit){
  let radius=630,previous=0,advance=0
  while(radius<limit){
    const squared=land.clearance(x+east*radius,z+south*radius)
    if(squared>=606**2){
      if(radius===630)return radius
      return radius-advance*(squared-606**2)/(squared-previous)
    }
    previous=squared
    const steps=Math.max(1,Math.floor((606-Math.sqrt(squared)-28)/14))
    advance=14*Math.min(steps,Math.ceil((limit-radius)/14))
    radius+=advance
  }
  return radius
}

// These area normals are consumed once by the light bake. Keep the raw sums
// in a temporary stream and normalize when shading each vertex.
function foothillNormals(p,indices){
  const sums=new Float32Array(p.length)
  for(let i=0;i<indices.length;i+=3){
    const a=3*indices[i],b=3*indices[i+1],c=3*indices[i+2]
    const vx=p[c]-p[b],vy=p[c+1]-p[b+1],vz=p[c+2]-p[b+2]
    const ux=p[a]-p[b],uy=p[a+1]-p[b+1],uz=p[a+2]-p[b+2]
    const x=vy*uz-vz*uy,y=vz*ux-vx*uz,z=vx*uy-vy*ux
    sums[a]+=x;sums[a+1]+=y;sums[a+2]+=z
    sums[b]+=x;sums[b+1]+=y;sums[b+2]+=z
    sums[c]+=x;sums[c+1]+=y;sums[c+2]+=z
  }
  return sums
}

// Cache only CPU streams. route(track) creates fresh path objects each start,
// while the track and its dry survey are stable. Each scene owns its material,
// fog uniforms and GPU attributes independently.
const bakedFoothills=new WeakMap()

function bakeFoothills(land,dense,noise,survey,sun,track){
  const columns=dense?576:288,rows=dense?28:15
  const {source,pitch,forest,origin:[centerEast,centerSouth,datum]}=foothillSurveys[track.id]
  const canopy=forest?.map(row=>Float32Array.from(row,value=>Number(value)/9))
  const monterey=track.id==='US9',distance=900+(source.length-1)*pitch
  const positions=new Float32Array(columns*(rows+1)*3),colors=new Float32Array(positions.length)
  const indices=new Uint16Array(columns*rows*6),ground=valleySurveys[track.id]
  const tones={US9:[0xb99b63,0x515a37,0xb4a189],US5:[0x879c56,0x34523d,0x949185],
    AT:[0x93a65a,0x31493a,0x9c9a8e],JP:[0x809957,0x385638,0x8e8979]}[track.id]
  const [grass,scrub,rock]=tones.map(value=>new T.Color(value)),color=new T.Color()
  const trees=landUse(track,'rows')
  const radial=new Float64Array(source.length),growth=canopy&&new Float64Array(canopy.length)
  const summit=Float64Array.from({length:rows+1},(_,row)=>smooth(.1,1,row/rows))
  let cursor=0
  for(let column=0;column<columns;column++){
    const phase=column/columns,east=Math.sin(phase*tau),south=Math.cos(phase*tau)
    for(let i=0;i<source.length;i++)radial[i]=ridgeHeight(source[i],phase)
    if(growth)for(let i=0;i<canopy.length;i++)growth[i]=T.MathUtils.clamp(ridgeHeight(canopy[i],phase),0,1)
    const crest=monterey?ridgeHeight(survey.contours[2],phase)-datum:0
    const inset=foothillInset(land,centerEast,centerSouth,east,south,distance-184)
    const anchor=land.groundAt(centerEast+east*inset,centerSouth+south*inset)
    const first=column*(rows+1),previousColumn=column?first-rows-1:(columns-1)*(rows+1)
    for(let row=0;row<=rows;row++){
      const ratio=row/rows,radius=T.MathUtils.lerp(inset,distance,ratio)
      const worldEast=centerEast+east*radius,worldSouth=centerSouth+south*radius
      const wide=noise(worldEast,worldSouth,171),detail=noise(worldEast,worldSouth,53)
      const offset=radius-inset,departure=smooth(0,129,offset)
      const sample=Math.max(0,(radius-900)/pitch),start=Math.min(radial.length-2,Math.floor(sample))
      const woodland=growth?T.MathUtils.lerp(growth[start],growth[start+1],smooth(0,1,sample-start)):smooth(.26,.68,wide)
      const cover=trees(worldEast,worldSouth,woodland)
      const channel=noise(worldEast+33*wide,worldSouth+17*detail,89)
      let level=anchor-.78
      if(row){
        let slope=ridgeBlend(radial[Math.max(0,start-1)],radial[start],radial[start+1],radial[Math.min(radial.length-1,start+2)],sample-start)
        if(radius<980){
          const local=meadowHeight(ground.rows,worldEast/ground.pitch+ground.originX,worldSouth/ground.pitch+ground.originZ)
          slope=T.MathUtils.lerp(local,slope,smooth(780,980,radius))
        }
        if(monterey&&ratio>.79)slope=T.MathUtils.lerp(slope,Math.max(crest,slope),smooth(.79,1,ratio))
        const fold=((wide-.5)*8+(detail-.5)*5-4*smooth(.68,.98,channel))*departure*(1-summit[row])
        const base=offset<73?T.MathUtils.lerp(land.groundAt(worldEast,worldSouth)-.78,anchor,smooth(0,73,offset)):anchor
        level=T.MathUtils.lerp(base,slope,departure)+fold
      }
      const site=first+row
      positions[site*3]=worldEast;positions[site*3+1]=level;positions[site*3+2]=worldSouth
      const thicket=smooth(.19,.84,cover+(detail-.5)*.34+(channel-.5)*.21)
      color.copy(grass).lerp(scrub,thicket)
      color.multiplyScalar(.79+detail*.23+wide*.16).toArray(colors,site*3)
      if(row){
        const previous=previousColumn+row
        indices[cursor++]=site;indices[cursor++]=site-1;indices[cursor++]=previous
        indices[cursor++]=site-1;indices[cursor++]=previous-1;indices[cursor++]=previous
      }
    }
  }
  // Both edges incident on a vertex see the same unmodified seam, including
  // the edge crossing north. Lower it once by the larger of the two gaps.
  const gaps=new Float64Array(columns)
  for(let column=0;column<columns;column++){
    const first=column*(rows+1)*3,last=(column+1)%columns*(rows+1)*3
    const east=positions[first],south=positions[first+2],height=positions[first+1]
    const low=land.groundMinimum(east,south,positions[last]-east,positions[last+2]-south,positions[last+1]-height)
    gaps[column]=Math.max(0,height-low+.18)
  }
  for(let column=0;column<columns;column++){
    positions[column*(rows+1)*3+1]-=Math.max(gaps[column],gaps[column?column-1:columns-1])
  }
  const normals=foothillNormals(positions,indices),normal=new T.Vector3()
  const occlusion=dense?foothillLighting(positions,rows,sun):null
  for(let index=0;index<positions.length/3;index++){
    normal.fromArray(normals,3*index).normalize()
    if(normal.y<0)normal.negate()
    const light=Math.max(0,normal.dot(sun))
    const cover=occlusion?occlusion(index,normal):0
    const outcrop=smooth(.138,.47,1-normal.y),sunlit=light*(1-cover)
    color.fromArray(colors,index*3).lerp(rock,outcrop*.77)
    colors[index*3]=color.r*(.375+.99*sunlit)*(1-cover*1.1)
    colors[index*3+1]=color.g*(.416+.87*sunlit)*(1-cover)
    colors[index*3+2]=color.b*(.552+.71*sunlit)*(1-cover*.64)
  }
  return {positions,colors,indices,sun:sun.clone(),openSlope:new T.Vector4(grass.r,grass.g,grass.b,monterey?.24:.16)}
}

function surveyedHills(scene,land,settings,noise,survey,sun,track){
  const dense=settings.quality>.8,tier=dense?1:0
  // The inner edge was fitted to this ground survey. Repeating a track ID
  // after an alignment change must not reuse the old seam. The token holds
  // no grid or scene, and leaves the weak map with the last terrain owner.
  const key=land.surveyToken??track
  let cache=bakedFoothills.get(key)
  if(!cache)bakedFoothills.set(key,cache=[])
  let baked=cache[tier]
  if(!baked?.sun.equals(sun))cache[tier]=baked=bakeFoothills(land,dense,noise,survey,sun,track)
  const {positions,colors,indices,openSlope}=baked
  const meshGeometry=geometry(positions,colors,new T.BufferAttribute(indices,1))
  const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,fog:false,toneMapped:false})
  valleyMist(material,{id:track.id,scale:1,sun,horizon:scene.fog.color,foothill:true,detail:dense?ridgeTexture():null,openSlope})
  const mesh=new T.Mesh(meshGeometry,material)
  mesh.name='terrain-foothills'
  mesh.renderOrder=-17
  scene.add(mesh)
}

function surveyedCrest(survey,layer,noise,woodland,wet){
  const samples=survey.contours[layer],distance=survey.ranges[layer],datum=survey.origin[2]
  const count=samples.length
  const weathering=(east,south)=>{
    const across=east*distance+layer*1845,along=south*distance-layer*785
    const warp=noise(across,along,distance*.042)-.5
    const bend=warp*distance*.019
    return 1.29*noise(across+bend*south,along-bend*east,distance*.024)+
      .68*noise(across,along,distance*.011)+.27*noise(across,along,distance*.0046)
  }
  const anchors=Float32Array.from(samples,(_,index)=>weathering(Math.sin(index*tau/count),Math.cos(index*tau/count)))
  return (phase,east,south)=>{
    let crest=ridgeHeight(samples,phase)
    if(wet)for(let ring=1;ring<survey.ranges.length;ring++){
      const rise=ridgeHeight(survey.contours[ring],phase)-datum
      crest=Math.max(crest,datum+rise*distance/survey.ranges[ring])
    }
    const index=Math.floor(phase*count),weight=phase*count-index
    const left=samples[(index+count-1)%count],right=samples[(index+1)%count]
    const relief=T.MathUtils.lerp(Math.abs(right-left),Math.abs(samples[(index+2)%count]-samples[index]),weight)
    const amplitude=Math.min(distance*.0039,(woodland?4.6:2.6)+relief*.071)*smooth(0,17,crest)
    const variation=weathering(east,south)-ridgeHeight(anchors,phase)
    return (crest-datum+variation*amplitude)/distance
  }
}

// The four fictional courses have no DEM. Each set of angular anchors runs
// from +Z towards +X, in 22.5-degree sectors. Distances are metres and the
// elevations below are tangents. Both weather modes use the same landforms.
const originalRanges={
  A01:{ranges:[14400,7100,3850],colors:[0x436858,0x92a063,0xb7ac92],
    crest:[0,0,0,.52,.88,.57,.82,1,.89,.47,.74,.31,.38,0,0,0],height:.072},
  A02:{ranges:[12800,6850,3420],colors:[0x304f41,0x8e9954,0x948e88],
    crest:[.56,.45,.64,.85,1,.91,.58,.62,.42,.3,.56,.94,.65,.54,.73,.67],height:.293,snow:true},
  A03:{ranges:[11400,5900,2740],colors:[0xa3593a,0xe4ab72,0xb27752],
    crest:[.57,.79,.68,.35,.29,.51,.73,.82,.65,.86,1,.62,.45,.33,.42,.59],height:.087},
  A04:{ranges:[9600,4460,2030],colors:[0x395948,0x889c62,0x928d80],
    crest:[.46,.62,.43,.69,.82,.64,.38,.54,.96,.83,.6,.77,.66,.71,.4,.32],height:.124}
}

function originalCrest(profile,layer,noise,east,south,phase){
  // Break up the nested silhouettes with differently placed saddles, while
  // keeping the tidal inlet open along the southern shore at all distances.
  const shore=profile===originalRanges.A01,dunes=profile===originalRanges.A03
  const headland=ridgeHeight(profile.crest,(phase+(shore?.009:.076)*layer)%1)
  if(shore&&!headland)return 0
  const x=east*1540+layer*1987,z=south*1540-layer*1067
  const mass=noise(x,z,427),flank=noise(x,z,153)
  if(dunes){
    // The same .18 radian sand transport direction as the trackside dunes.
    const along=x*.98384+z*.17903,across=z*.98384-x*.17903
    const wave=noise(along+116*(mass-.5),across*.27,64)
    return profile.height*(1-layer*.23)*headland*(.51+.28*mass+.32*wave+.08*flank)
  }
  const fold=noise(x+south*97*(mass-.5),z-east*97*(mass-.5),59)
  const chute=Math.abs(2*fold-1),fine=noise(x,z,19)-.5
  const rough=profile.snow&&layer===0?.29*(1-chute)+.084*fine:.13*fold+.026*fine
  const spine=.43+.29*mass+.24*flank+rough
  return profile.height*(1-layer*.276)*headland*spine
}

function ridgeProfile(noise,east,south,layer,profile,exposure,woodland,sandy){
  const across=east*1240+layer*1671,along=south*1240-layer*493
  const mass=noise(across,along,578),foundation=noise(across,along,176)
  const bend=(foundation-.5)*87+(mass-.5)*109
  const fold=noise(across+bend*south,along-bend*east,61)
  const spur=noise(across,along,23)
  const highland=profile.snow?.265:sandy?.033:.106
  const crest=1-Math.abs(2*noise(across+bend,along,119)-1)
  const fine=(noise(across,along,9)-.5)*(woodland?.035:sandy?.009:.025)
  const rise=.195+.325*mass+.236*foundation+.124*fold+.067*spur+crest*highland+fine
  return profile.height*rise*(1-layer*.22)*exposure
}

function ridgeShadow(elevations,column,elevation,descent,wall,front,lateral,sunHeight){
  if(front>=-.06||descent<=0)return 0
  const travel=descent/(wall*-front)
  if(travel>.34)return 0
  const phase=column/elevations.length+travel*lateral/tau
  const horizon=ridgeHeight(elevations,phase-Math.floor(phase))
  const gap=horizon-elevation-sunHeight*travel
  const spread=.0016+travel*.069
  return smooth(.06,.29,-front)*(1-smooth(.22,.34,travel))*smooth(-spread,spread,gap)
}

function wetRidgeline(material,horizon){
  const gain=new T.Vector3(1/Math.max(.001,horizon.r),1/Math.max(.001,horizon.g),1/Math.max(.001,horizon.b))
  material.transparent=true;material.depthWrite=false;material.forceSinglePass=true
  material.customProgramCacheKey=()=>'wet-ridgeline'
  material.onBeforeCompile=shader=>{
    shader.uniforms.ridgeHorizon={value:horizon}
    shader.uniforms.ridgeGain={value:gain}
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      uniform vec3 ridgeHorizon;
      uniform vec3 ridgeGain;`).replace('#include <color_fragment>',`#include <color_fragment>
      diffuseColor.rgb*=ridgeHorizon*ridgeGain;`)
  }
  material.createNativeMaterial=({MeshBasicNodeMaterial,tsl})=>{
    const wet=new MeshBasicNodeMaterial({side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,fog:false,toneMapped:false})
    const color=tsl.attribute('color','vec4')
    wet.fragmentNode=tsl.vec4(color.rgb.mul(tsl.uniform(horizon)).mul(tsl.uniform(gain)),color.a)
    return wet
  }
}

// Reuse the surveyed coordinate frame for the offline and HD terrain.
function demHorizon(scene,path,settings,[scale,encoded]){
  const sun=(scene.userData.sunOffset?.clone()??new T.Vector3(75,51,-31)).normalize()
  const dense=settings.quality>.8,fog=scene.fog.color
  const lighting={sun:dense?sun:null,fog,scale,source:encoded}
  const {positions,colors,indices,peak}=ridgeStreams(path.track,dense?'dem':'dem-low',lighting,()=>{
    const grid=horizonGrid(scale,encoded,!dense,fog)
    if(dense&&grid.peak>.012)shadeRange(grid.positions,grid.colors,sun,path.track.id)
    return grid
  })
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.BufferAttribute(colors,3))
  geometry.setIndex(new T.BufferAttribute(indices,1))
  const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,fog:false,toneMapped:false,depthWrite:false})
  const detail=dense&&peak>.012?ridgeTexture():null
  valleyMist(material,{id:path.track.id,scale:1/scale,sun,horizon:scene.fog.color,detail})
  const mesh=new T.Mesh(geometry,material)
  const center=new T.Box3().setFromPoints(path.points).getCenter(new T.Vector3())
  const origin=ridgeSurveys[path.track.id]?.origin
  if(origin)center.set(origin[0],0,origin[1])
  mesh.name='terrain-ridgeline';mesh.renderOrder=-20;mesh.frustumCulled=false
  // The shrunken ring only has a world placement during its own draw, and it
  // never writes depth. Outside that pass it sits at the origin, so it must not
  // take part in sight-line or picking rays against the circuit.
  mesh.raycast=()=>{}
  mesh.userData.ridgeOrigin=center
  mesh.userData.ridgeSite=path.track.id
  projectRidge(mesh,scale,scale,true)
  scene.add(mesh)
}

function ridges(scene,path,settings,noise,land){
  const {track,points}=path
  const relief=cityRelief[track.id]??routeRelief[track.id]
  if(!settings.wet&&relief){
    const survey=ridgeSurveys[track.id]
    if(survey&&foothillSurveys[track.id]){
      const sun=(scene.userData.sunOffset?.clone()??new T.Vector3(75,51,-31)).normalize()
      surveyedHills(scene,land,settings,noise,survey,sun,track)
    }
    return demHorizon(scene,path,settings,relief)
  }
  const original=originalRanges[track.id]
  if(settings.wet&&original){
    if(settings.quality<=.8)return
    const peaks=()=>{
      const levels=new Float32Array(288)
      for(let i=0;i<levels.length;i++){
        const phase=(1.5-i/levels.length)%1,east=Math.sin(phase*tau),south=Math.cos(phase*tau)
        levels[i]=originalCrest(original,2,noise,east,south,phase)
      }
      return levels
    }
    rainRange(scene,path,[null,null,original.ranges[2],peaks],original)
    return
  }
  if((track.city&&track.id!=='MC'&&track.id!=='RU')||track.id==='CN'||(settings.wet&&track.id!=='MC'))return
  const alpine=['AT','A02','IT'].includes(track.id),hilly=track.region==='hill'
  const profile=original??{
    MC:{height:0.278,direction:-2.38,exposure:0.88,snow:false},
    AT:{height:0.068,direction:1.30,exposure:0.78,snow:false},
    IT:{height:0.018,direction:-1.57,exposure:0.64,snow:false},
    JP:{height:0.023,direction:.18,exposure:0.68,snow:false},
    RU:{height:.05,direction:.19,exposure:.85,snow:false},
    MX:{height:0.019,direction:-1.13,exposure:0.48,snow:false},
    US5:{height:.094,direction:-.34,exposure:.57,snow:false}
  }[track.id]??{
    height:alpine?0.21:hilly?0.162:track.desert?0.073:track.region==='coast'?0.064:0.087,
    direction:track.index*0.436,exposure:track.region==='coast'?0.48:0.71,snow:alpine
  }
  const altitude=profile.height,monaco=track.id==='MC',sandy=track.desert||track.id==='NL'
  const woodland=['A02','A04','JP','US5','AT'].includes(track.id)
  const range=({MX:59400,IT:33800,JP:20200,RU:43700,AT:16600})[track.id]
  const coastal=track.region==='coast'||track.id==='JP'||track.id==='RU'
  const terrainColors=original?.colors??(track.id==='US9'?[0x6a7046,0xb79962,0xb6a58d]:null)
  const tone=new T.Color(terrainColors?.[0]??(sandy?0xb29a76:woodland?0x405c48:monaco?0x5c6855:0x637560))
  const grassland=new T.Color(terrainColors?.[1]??(sandy?0xb6a583:monaco?0x939166:0x8e995e))
  const exposedRock=new T.Color(terrainColors?.[2]??(sandy?0xae9478:monaco?0xb6afa0:0x8f8f89))
  const snow=new T.Color(0xe4e9ea),color=new T.Color(),bottom=scene.fog.color
  const openSlope=new T.Vector4(grassland.r,grassland.g,grassland.b,sandy?.05:monaco?.1:woodland?.19:.31)
  const across=Math.cos(profile.direction??0),along=Math.sin(profile.direction??0)
  const layers=[],columns=settings.quality<=.8?384:768,rows=settings.quality<=.8?4:6
  const panoramaShift=range?new T.Vector3():null
  const bounds=new T.Box3().setFromPoints(points),center=bounds.getCenter(new T.Vector3())
  const survey=ridgeSurveys[track.id]
  if(survey)center.set(survey.origin[0],0,survey.origin[1])
  const stretch=Math.max(1,Math.hypot(bounds.max.x-center.x,bounds.max.z-center.z))
  const sun=(scene.userData.sunOffset?.clone()??new T.Vector3(75,51,-31)).normalize()
  const terrainDetail=settings.quality>.8&&(alpine||woodland||hilly||monaco||range||survey||original)
  const detail=terrainDetail&&!settings.wet?ridgeTexture():null
  for(let layer=0;layer<(settings.wet?1:3);layer++){
    if(foothillSurveys[track.id]&&layer===2){
      surveyedHills(scene,land,settings,noise,survey,sun,track)
      if(track.id!=='US5')continue
    }
    const radius=(survey?1770:1890)-410*layer
    const distance=(survey??original)?.ranges[layer]
    const distant=range&&layer===0
    const parallax=distance?radius/distance:distant?radius/range:Math.min(.043+.069*layer,radius*(.038+layer*.044)/stretch)
    const steps=distant||survey&&terrainDetail&&layer===2&&!monaco?columns*2:columns
    const channels=settings.wet?4:3
    const slot=(settings.wet?'wet':'dry')+steps+'/'+rows+'/'+layer
    const bake={sun,fog:bottom,scale:parallax,source:terrainSeeds.get(noise)}
    const {positions,colors,indices,offsets}=ridgeStreams(track,slot,bake,()=>{
      const count=steps*(rows+1),grid=ridgeLattice(steps,rows)
      const panorama=distant?mountainSurvey(track):null
      const positions=new Float32Array(count*3),colors=new Float32Array(count*channels)
      const offsets=distant?new Float32Array(count):null
      const elevations=new Float32Array(steps),snowLine=distant?new Float32Array(steps):null
      const contour=survey?surveyedCrest(survey,layer,noise,woodland,settings.wet):null
      for(let column=0;column<steps;column++){
        const east=grid.east[column],south=grid.south[column]
        if(original){
          elevations[column]=originalCrest(original,layer,noise,east,south,column/steps)
          continue
        }
        if(contour){
          const level=contour(column/steps,east,south)
          elevations[column]=settings.wet?Math.max(level,.009):level
          continue
        }
        const facing=east*across+south*along
        const exposure=coastal?.1+profile.exposure*smooth(-.66,.38,facing):alpine?.55+profile.exposure*.53*smooth(-.76,.76,facing):.58+profile.exposure*.42
        const base=ridgeProfile(noise,east,south,layer,profile,exposure,woodland,sandy)
        if(!distant){elevations[column]=base;continue}
        const skyline=panorama(east,south)
        const prominence=smooth(.009,.025,skyline.height)*smooth(-.005,.002,skyline.height-base)
        const shoulder=Math.max(0,.002-Math.abs(skyline.height-base))
        elevations[column]=Math.max(base,skyline.height)+shoulder*shoulder/.008
        snowLine[column]=skyline.snow+(1-prominence)*.037
        const shift=(radius/skyline.distance-parallax)*prominence
        offsets.fill(shift,column*(rows+1),(column+1)*(rows+1))
      }
      for(let column=0;column<steps;column++){
        const east=grid.east[column],south=grid.south[column]
        const level=elevations[column],left=elevations[(column+steps-3)%steps],right=elevations[(column+3)%steps]
        const gradient=T.MathUtils.clamp((right-left)*steps/(6*tau),-1.34,1.34)
        const basin=smooth(0,.18,(left+right-2*level)*steps/(6*tau))
        const lateral=south*sun.x-east*sun.z,front=-east*sun.x-south*sun.z
        const massEast=east*1536+layer*1465,massSouth=south*1536-layer*673
        const broad=noise(massEast,massSouth,163),bend=noise(massEast,massSouth,79)-.5
        const rugged=smooth(.014,.126,level)*.42+Math.min(.83,Math.abs(gradient))*.48
        const wall=(sandy?.23:.31)+rugged+(broad-.5)*.22
        const foot=Math.min(level-.025,survey?-.14:-.049)
        const depth=Math.min((level-foot)*.84,Math.max(.021,1.17*level+.019))
        const snowBand=distant?T.MathUtils.clamp(164*(parallax+offsets[column*(rows+1)])/radius,.00155,.0062):altitude*.105
        for(let row=0;row<=rows;row++){
          const ratio=row/rows
          const elevation=row?level-depth*grid.erosion[row]:foot
          const descent=Math.min(.26,level-elevation)
          const drift=descent*(bend*.83-gradient*.64)*1160
          const bankEast=massEast+south*drift+east*descent*341,bankSouth=massSouth-east*drift+south*descent*341
          const basinNoise=noise(bankEast,bankSouth,48),crag=noise(bankEast,bankSouth,14)
          const ravine=1-Math.abs(2*basinNoise-1)
          const watershed=noise(bankEast+south*8,bankSouth-east*8,48)-noise(bankEast-south*8,bankSouth+east*8,48)
          const flank=T.MathUtils.clamp((.5-basinNoise)*11,-1,1)
          const face=-gradient+watershed*flank*(.85+rugged)+(crag-.5)*(.26+.36*rugged)
          const light=Math.max(0,(sun.y+front*wall+lateral*face)/Math.sqrt(1+face*face+wall*wall))
          const cove=basin*.125+ravine*.105+smooth(.5,1,1-ratio)*.12
          const site=column*(rows+1)+row
          if(settings.wet){
            const mist=smooth(.041,.174,elevation)*(.47+.17*ravine+.11*basin)
            color.copy(bottom).lerp(tone,mist*.1).multiplyScalar(1-mist*(.13+.084*(1-light)))
            colors[site*channels+3]=1-smooth(Math.min(.098,level*.48),level,elevation)
          }else{
            const shadow=terrainDetail?ridgeShadow(elevations,column,elevation,descent,wall,front,lateral,sun.y):0
            const meadow=smooth(.38,.78,.47*broad+.38*basinNoise+.15*crag-.28*rugged)
            const exposed=smooth(.22,.81,rugged+.35*Math.abs(face)+.26*(crag-.5))
            const stone=distant?smooth(.016,.057,elevation)*.52:0
            color.copy(tone).lerp(grassland,meadow*(woodland?.45:.74)).lerp(exposedRock,Math.max(exposed*.83,stone))
            if(distant||profile.snow&&layer===0){
              const line=distant?snowLine[column]:altitude*.54
              const retention=1-smooth(.39,1.29,Math.abs(face)+.26*wall-.21*ravine)
              const melt=light*(1-shadow)*.64+.48*(1-retention)
              const drifted=elevation+snowBand*((crag-.5)*1.17+ravine*.93-melt)
              const cap=smooth(line-snowBand,line+snowBand,drifted)
              color.lerp(snow,cap*(.19+.81*retention))
            }
            const direct=light*(1-cove)*(1-.91*shadow),sky=1-cove*1.36-.086*shadow
            color.r*=.401*sky+1.08*direct
            color.g*=.453*sky+.955*direct
            color.b*=.594*sky+.747*direct
            color.lerp(bottom,1-smooth(.01,.58,ratio))
          }
          positions[site*3]=east*radius
          positions[site*3+1]=elevation*radius
          positions[site*3+2]=south*radius
          color.toArray(colors,site*channels)
        }
      }
      if(!settings.wet&&settings.quality>.8)shadeRange(positions,colors,sun,track.id,rows+1)
      return {positions,colors,indices:grid.indices,offsets}
    })
    const ring=new T.BufferGeometry()
    ring.setAttribute('position',new T.BufferAttribute(positions,3))
    ring.setAttribute('color',new T.BufferAttribute(colors,channels))
    if(offsets)ring.setAttribute('mountainParallax',new T.BufferAttribute(offsets,1))
    ring.setIndex(new T.BufferAttribute(indices,1))
    const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,fog:false,toneMapped:false,depthWrite:false})
    if(settings.wet)wetRidgeline(material,bottom)
    else{
      const scale=distance?distance/radius:1/parallax
      valleyMist(material,{id:track.id,scale,sun,horizon:bottom,shift:offsets?panoramaShift:null,detail,openSlope})
    }
    const mesh=new T.Mesh(ring,material)
    mesh.name='terrain-ridgeline'
    mesh.frustumCulled=false
    mesh.raycast=()=>{}
    mesh.userData.ridgeOrigin=center
    if(distant)mesh.userData.ridgeShift=panoramaShift
    projectRidge(mesh,parallax,distance||distant?parallax:.12+.14*layer)
    mesh.renderOrder=-20+layer;scene.add(mesh)
    if(survey)layers.push({mesh,parallax})
  }
  // Keep the car-relative survey anchors for the course's world transforms.
  // Unsurveyed layers have no consumers outside the individual camera pass.
  if(!layers.length)return
  const update=scene.userData.update
  let lastX=NaN,lastY=NaN,lastZ=NaN
  scene.userData.update=sim=>{
    update?.(sim)
    const x=Number.isFinite(sim?.x)?sim.x:center.x
    const eyeHeight=Number.isFinite(sim?.y)?sim.y:center.y
    const z=Number.isFinite(sim?.z)?sim.z:center.z
    if(x===lastX&&eyeHeight===lastY&&z===lastZ)return
    lastX=x;lastY=eyeHeight;lastZ=z
    for(const {mesh,parallax} of layers){
      mesh.position.set(x+(center.x-x)*parallax,eyeHeight+(center.y-eyeHeight)*parallax,z+(center.z-z)*parallax)
    }
  }
}

export function terrain(scene,path,settings,fitBanks){
  const noise=(warmSurvey?.path===path&&warmSurvey.noise)||field(13349+path.track.index*713)
  const group=zones(scene,settings),land=hills(scene,path,settings,noise,group)
  let surface=land.groundAt
  if(fitBanks){
    const banks=fitBanks(land.groundAt)
    land.bankToe=scene.userData.bankToe=banks.bankToe
    surface=banks.forestFloor
  }
  scene.userData.fitWoodlandRoots?.(surface,land.shadeGrove,land.lakeside?land.waterAt:null)
  scene.userData.fitRaidillonFlags?.(surface)
  scene.userData.fitMonzaStairs?.(surface)
  if(path.track.id==='US9')scene.userData.fitLagunaCrossings?.(land.groundAt,surface)
  scene.userData.fitTerraceSupports?.(land.groundAt)
  if(path.track.id==='BE'||path.track.id==='IT')streamBed(scene,land,settings)
  cityscape(scene,land,path,settings)
  if(path.track.id==='SG')flyerPalms(scene,land,settings)
  if(path.track.id==='MC')hairpinGarden(scene,path,land,settings)
  if(speedwaySites[path.track.id])speedwayParking(scene,land,settings,path.track.id)
  if(settings.quality>.8){
    if(localHills[path.track.id]||['US9','AT','NL','JP'].includes(path.track.id))meadowGrass(scene,land,settings,noise,path.track)
    if(localHills[path.track.id]||woodlandMargins[path.track.id]||['US5','AT','PT','JP'].includes(path.track.id))forestUnderstory(scene,land,settings,noise,path.track)
  }
  if(path.track.id==='US8')speedwayRails(scene,land)
  if(land.castle)nurburgVillage(land,settings)
  woodland(scene,group,land,settings,path.track)
  // Sample the toes after every tree shadow has reached the shared grid.
  cuttings(path,land,settings)
  if(path.track.id!=='MC')skyline(scene,land,path.track)
  if(!land.marina)harbor(scene,land,settings)
  ridges(scene,path,settings,noise,land)
  delete land.contact
  finishGround(land.tiles,path.track)
  Object.defineProperty(scene,'driveTerrain',{value:land.tiles,configurable:true})
}
