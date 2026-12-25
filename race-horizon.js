import {Box3,BufferAttribute,BufferGeometry,Color,DoubleSide,MathUtils,Mesh,MeshBasicMaterial,Vector2,Vector3,Vector4} from 'three'
import {rainProfiles} from './landscape-rain.js'
import {routeRegions} from './landscape-routes.js'
import {projectRidge} from './landscape-projection.js'
import {ridgeStreams} from './landscape-bake.js'

const tau=Math.PI*2
const smooth=MathUtils.smoothstep

// View rays use metres, even on a mesh shrunk to fit the camera. A dense
// boundary layer saturates in the first few kilometres, then the thinner
// free atmosphere accumulates along the whole ray. Keep both in the vertex
// stage so distant silhouettes never pay for per-pixel scattering.
function nativeValley({source,tsl,MeshBasicNodeMaterial},{scale,sun,horizon,shift,foothill,detail,openSlope,air}){
  const {attribute,cameraPosition,cameraProjectionMatrix,modelViewMatrix,modelWorldMatrix,positionGeometry:p,
    uniform,vec2,vec3,vec4,float,varying,texture,mix,smoothstep,exp2}=tsl
  const material=new MeshBasicNodeMaterial({side:source.side,depthWrite:source.depthWrite,fog:false,toneMapped:false})
  const correction=shift?attribute('mountainParallax','float'):float(0)
  const vertex=shift?p.add(uniform(shift).mul(correction)):p
  const view=modelViewMatrix.mul(vec4(vertex,1))
  const excess=view.z.negate().sub(1850).max(0)
  const shrink=excess.mul(excess).div(excess.add(681).mul(excess.add(1850))).oneMinus()
  material.vertexNode=cameraProjectionMatrix.mul(vec4(view.xyz.mul(shrink),1))
  const ratio=uniform(1/scale).add(correction),light=uniform(sun),climate=uniform(air)
  const ray=modelWorldMatrix.mul(vec4(vertex,1)).xyz.sub(cameraPosition).div(ratio)
  const d=ray.length().max(1)
  const high=smoothstep(6,490,cameraPosition.y.add(ray.y.mul(.45)))
  const mu=ray.dot(light).div(d).max(0),mu2=mu.mul(mu),forward=mu2.mul(mu2).mul(mu2)
  const column=d.mul(climate.x.div(d.add(1480)).add(.000034))
  const visibility=exp2(column.mul(high.mul(.76).sub(1.56).sub(forward.mul(.48))))
  const low=vec3(.81,.883,.96),blue=vec3(.68,.81,.985)
  const diffuse=uniform(horizon).mul(mix(low,blue,high))
  const scatter=diffuse.add(vec3(.157,.103,.047).mul(forward).mul(climate.y))
  const sky=mix(scatter,uniform(horizon),smoothstep(4800,34500,d))
  const haze=varying(vec4(sky,visibility))
  let tint=attribute('color','vec3')
  if(detail){
    // An annular projection closes at north. The pattern follows the local
    // bearing and elevation, without stretching across distant depth jumps.
    const radius=p.xz.length().max(.001),slope=p.y.div(radius)
    const phase=slope.max(-.24).mul(9.2).add(6.6).add(radius.div(ratio).mul(.000105).min(1.65))
    const uv=foothill?vec3(p.xz.div(528),1):vec3(p.xz.mul(phase.div(radius)),smoothstep(.001,.024,slope))
    const sample=varying(uv),mask=texture(detail,sample.xy),grass=uniform(openSlope)
    const weight=sample.z.mul(smoothstep(.2,.48,tint.b).oneMinus())
    const clearing=smoothstep(.55,.79,mask.r).mul(grass.w).mul(weight)
    const relief=mask.g.sub(.5).mul(.72).add(mask.ba.sub(vec2(.5)).dot(light.xz).mul(foothill?.38:.86))
    tint=mix(tint,grass.rgb,clearing).mul(relief.mul(weight).add(1))
  }
  material.fragmentNode=vec4(mix(haze.rgb,tint,haze.a),1)
  return material
}

export function valleyMist(material,options){
  const {id,scale,sun,horizon,shift,foothill,detail}=options
  const region=routeRegions[id]?.[2]??({A01:'coast',A02:'alps',A03:'desert',A04:'spruce'})[id]
  const arid=region==='desert'||region==='chaparral'||region==='savanna'
  const wooded=region==='humid'||region==='spruce'||region==='sugi'
  // Air.x controls extinction and air.y the warm forward-scattering lobe.
  const air=new Vector2(region==='humid'?1.83:wooded?1.61:arid?1.48:1.54,arid?1.18:wooded?.81:1)
  const openSlope=options.openSlope??(arid?new Vector4(.35,.254,.133,.19):wooded?
    new Vector4(.131,.207,.104,.15):new Vector4(.235,.245,.129,.23))
  material.createNativeMaterial=params=>nativeValley(params,{...options,air,openSlope})
  material.customProgramCacheKey=()=>`valley-air-${!!shift}-${!!foothill}-${!!detail}`
  material.onBeforeCompile=shader=>{
    shader.uniforms.ridgeScale={value:scale}
    shader.uniforms.ridgeLight={value:sun}
    shader.uniforms.ridgeHorizon={value:horizon}
    shader.uniforms.ridgeClimate={value:air}
    if(shift)shader.uniforms.panoramaShift={value:shift}
    if(detail){
      shader.uniforms.ridgeMap={value:detail}
      shader.uniforms.openSlope={value:openSlope}
    }
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      uniform float ridgeScale;
      uniform vec3 ridgeLight;
      uniform vec3 ridgeHorizon;
      uniform vec2 ridgeClimate;
      varying vec4 ridgeAir;
      ${detail?'varying vec3 ridgeSample;':''}
      ${shift?'attribute float mountainParallax; uniform vec3 panoramaShift;':''}`).replace('#include <begin_vertex>',`#include <begin_vertex>
      ${shift?'transformed+=panoramaShift*mountainParallax;':''}
      float ridgeRatio=1./ridgeScale${shift?'+mountainParallax':''};
      vec3 ridgeRay=((modelMatrix*vec4(transformed,1.)).xyz-cameraPosition)/ridgeRatio;
      float ridgeRange=max(1.,length(ridgeRay));
      float high=smoothstep(6.,490.,cameraPosition.y+.45*ridgeRay.y);
      float mu=max(0.,dot(ridgeRay,ridgeLight)/ridgeRange),mu2=mu*mu,forwardHaze=mu2*mu2*mu2;
      float column=ridgeRange*(ridgeClimate.x/(ridgeRange+1480.)+.000034);
      float visibility=exp2(column*(.76*high-1.56-.48*forwardHaze));
      vec3 scatter=ridgeHorizon*mix(vec3(.81,.883,.96),vec3(.68,.81,.985),high)
        +vec3(.157,.103,.047)*forwardHaze*ridgeClimate.y;
      ridgeAir=vec4(mix(scatter,ridgeHorizon,smoothstep(4800.,34500.,ridgeRange)),visibility);
      ${!detail?'':foothill?'ridgeSample=vec3(position.xz/528.,1.);':`
      float radius=max(.001,length(position.xz)),slope=position.y/radius;
      float phase=6.6+9.2*max(-.24,slope)+min(1.65,.000105*radius/ridgeRatio);
      ridgeSample=vec3(position.xz*(phase/radius),smoothstep(.001,.024,slope));`}`).replace('#include <project_vertex>',`#include <project_vertex>
      float excess=max(0.,-mvPosition.z-1850.);
      mvPosition.xyz*=1.-excess*excess/((excess+681.)*(excess+1850.));
      gl_Position=projectionMatrix*mvPosition;`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec4 ridgeAir;
      ${detail?`uniform vec3 ridgeLight;
      uniform sampler2D ridgeMap;
      uniform vec4 openSlope;
      varying vec3 ridgeSample;`:''}`).replace('#include <color_fragment>',`#include <color_fragment>
      ${detail?`vec4 mask=texture2D(ridgeMap,ridgeSample.xy);
      float weight=ridgeSample.z*(1.-smoothstep(.2,.48,diffuseColor.b));
      float meadow=smoothstep(.55,.79,mask.r)*openSlope.w*weight;
      float relief=(mask.g-.5)*.72+dot(mask.ba-.5,ridgeLight.xz)*${foothill?'.38':'.86'};
      diffuseColor.rgb=mix(diffuseColor.rgb,openSlope.rgb,meadow)*(1.+relief*weight);`:''}
      diffuseColor.rgb=mix(ridgeAir.rgb,diffuseColor.rgb,ridgeAir.a);`)
  }
}

// The reduced survey contains actual hill colours but very few slope samples.
// Read the line of each crest at two angular scales. The horizontal component
// of the sunlight across it separates gullies from spurs. Do this only during
// scene construction, before either renderer has uploaded the colour buffers.
export function shadeRange(p,c,sun,id,stride=1){
  const compact=stride===1,width=p.length/(compact?12:3*stride)
  const dry=id==='A03'||['desert','chaparral','savanna','riviera'].includes(routeRegions[id]?.[2])
  const crest=new Float32Array(width),inverseRadius=new Float32Array(width)
  const alignment=compact?1:-1
  for(let band=1;band<=(compact?3:1);band++){
    const first=compact?band*width:stride-1
    let low=Infinity,high=-Infinity
    for(let i=0;i<width;i++){
      const a=3*(first+i*stride)
      inverseRadius[i]=1/Math.max(.001,Math.sqrt(p[a]*p[a]+p[a+2]*p[a+2]))
      const level=p[a+1]*inverseRadius[i]
      crest[i]=level
      low=Math.min(low,level);high=Math.max(high,level)
    }
    // Broad nearly level coastal horizons should remain level and haze-toned.
    const gain=smooth(high-low,.002,.043)*(compact?.92:.63)
    if(!gain)continue
    const wide=Math.max(2,Math.round(width/95))
    for(let i=0;i<width;i++){
      const a=3*(first+i*stride),x=p[a]*inverseRadius[i],z=p[a+2]*inverseRadius[i]
      const level=crest[i],left=crest[(i+width-wide)%width],right=crest[(i+wide)%width]
      const steep=(crest[(i+1)%width]-crest[(i+width-1)%width])*.5*width/tau
      const grade=(right-left)*.5*width/(tau*wide)
      const lateral=alignment*(-z*sun.x+x*sun.z)
      const face=-(x*sun.x+z*sun.z)
      const cut=smooth((left+right)*.5-level,.0006,.013)
      const shoulder=smooth(level-(left+right)*.5,.0004,.009)
      const slope=MathUtils.clamp((grade*.76+steep*.24)*lateral,-.78,.78)
      const direct=MathUtils.clamp(face*.135-slope*.47+shoulder*.115-cut*.235,-.38,.37)
      const strength=gain*smooth(level,-.009,.025)
      const warm=direct*strength
      const hollows=cut*strength
      for(let row=0;row<(compact?1:stride-1);row++){
        const offset=a-row*3
        const fade=compact?1:smooth((stride-1-row)/(stride-1),.04,.61)
        const weight=fade*(1-.75*smooth(c[offset+2],.32,.75))
        // Open hills reflect warmer light while recesses receive proportionally
        // more skylight. Keep snowy and icy summit colours close to the survey.
        c[offset]=Math.min(1,c[offset]*(1+weight*(warm*(dry?1.25:1.10)-hollows*.09)))
        c[offset+1]=Math.min(1,c[offset+1]*(1+weight*(warm*.89-hollows*.036)))
        c[offset+2]=Math.min(1,c[offset+2]*(1+weight*(warm*.46+hollows*.04)))
      }
    }
  }
}

function rainStrip(range,radius,encoded){
  if(typeof encoded==='function')encoded=encoded()
  const bytes=typeof encoded==='string'?atob(encoded):null,width=bytes?bytes.length/2:encoded.length
  const heights=new Float32Array(width),transmission=new Float32Array(width)
  const constant=bytes?0:Math.exp(-range/13500)
  let sectors=0
  for(let i=0;i<width;i++){
    heights[i]=bytes?bytes.charCodeAt(i*2)/720:encoded[i]
    transmission[i]=bytes?bytes.charCodeAt(i*2+1)/255:constant
  }
  for(let i=0;i<width;i++)if(Math.max(heights[i],heights[(i+1)%width])>.006)sectors++
  const positions=new Float32Array(width*12),colors=new Float32Array(width*16)
  const indices=new Uint16Array(sectors*18),shadow=new Color(0x425b70)
  let cursor=0
  for(let i=0;i<width;i++){
    const previous=(i+width-1)%width,next=(i+1)%width,top=heights[i]
    // Nearby peaks may alternate between survey bands. Scatter a little of
    // their transmission sideways, but never move a summit or fill a notch.
    const near=transmission[i]*.72+(transmission[previous]+transmission[next])*.14
    const opacity=smooth(top,.006,.044)*(.032+.175*near)
    const feather=Math.min(top*.16,.0016+.0028*(1-near))
    const x=Math.sin(tau*i/width)*radius,z=-Math.cos(tau*i/width)*radius
    for(let row=0;row<4;row++){
      const v=i*4+row
      positions[v*3]=x
      positions[v*3+1]=radius*(row===3?top:row===2?top-feather:row===1?top*.62:-.009)
      positions[v*3+2]=z
      shadow.toArray(colors,4*v)
      colors[4*v+3]=row===2?opacity:row===1?opacity*.69:0
    }
    if(Math.max(top,heights[next])<=.006)continue
    for(let row=0;row<3;row++){
      const a=i*4+row,b=next*4+row
      indices[cursor++]=a;indices[cursor++]=b;indices[cursor++]=b+1
      indices[cursor++]=a;indices[cursor++]=b+1;indices[cursor++]=a+1
    }
  }
  return {positions,colors,indices}
}

// One translucent strip for the angular parts that can break through the
// rain. Its depth is compressed only for the camera's 2600 m clip plane.
// Cache the arrays, never the factory closing over the track's noise field.
export function rainRange(scene,path,profile,source=profile[3]){
  const [origin,eyeHeight,range,encoded]=profile
  const bounds=new Box3().setFromPoints(path.points),center=bounds.getCenter(new Vector3())
  if(origin)center.set(origin[0],0,origin[1])
  if(eyeHeight!=null)center.y=eyeHeight
  const extent=Math.max(Math.abs(bounds.min.x-center.x),Math.abs(bounds.max.x-center.x))
  const across=Math.max(Math.abs(bounds.min.z-center.z),Math.abs(bounds.max.z-center.z))
  const scale=2320/(range+Math.hypot(extent,across)),radius=range*scale
  const {positions,colors,indices}=ridgeStreams(path.track,'rain/'+range,{scale,source},()=>rainStrip(range,radius,encoded))
  if(!indices.length)return
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new BufferAttribute(positions,3))
  geometry.setAttribute('color',new BufferAttribute(colors,4))
  geometry.setIndex(new BufferAttribute(indices,1))
  const material=new MeshBasicMaterial({vertexColors:true,side:DoubleSide,forceSinglePass:true,transparent:true,depthWrite:false,toneMapped:false,fog:false})
  // r170's stock NodeMaterial reads only vertex RGB. Preserve the measured
  // transmission in the fourth component on the native WebGPU path too.
  material.createNativeMaterial=({MeshBasicNodeMaterial,tsl})=>{
    const native=new MeshBasicNodeMaterial({side:DoubleSide,forceSinglePass:true,transparent:true,depthWrite:false,toneMapped:false,fog:false})
    native.fragmentNode=tsl.attribute('color','vec4')
    return native
  }
  const mesh=new Mesh(geometry,material)
  mesh.name='rain-mountain-profile'
  mesh.renderOrder=-20
  mesh.frustumCulled=false
  mesh.raycast=()=>{}
  mesh.userData.ridgeOrigin=center
  projectRidge(mesh,scale)
  scene.add(mesh)
}

export function finishRaceHorizon(scene,path,settings){
  if(!settings.wet||settings.quality<=.8)return
  const profile=rainProfiles[path.track.id]
  if(profile)rainRange(scene,path,profile)
}
