import {BufferAttribute} from 'three'
import {pavementMicroShader,pavementMicrotexture} from './pavement-microtexture.js'

// Ovals have no bitumen seals. Use their scalar attribute for the signed
// distance into Martinsville's concrete turns, shared at ribbon endpoints.
// Other ovals stay on the asphalt side of the transition for the whole lap.
function ovalSubstrate(track,count){
  const distance=new Float32Array(count*4)
  if(track.id!=='US8'||!Number.isFinite(track.straight))distance.fill(-1)
  else for(let row=0;row<count;row++){
    const phase=row*2/count
    const turn=Math.abs(phase-Math.round(phase))*track.length*.5-track.straight*.5
    const start=row*4,end=start?start-2:distance.length-2
    distance[start]=distance[start+1]=distance[end]=distance[end+1]=turn
  }
  return new BufferAttribute(distance,1)
}

// The history map already bakes the colour of the paver passes. Retain the
// exact centres of two interior seals so their narrow glossy portions can be
// filtered in metres even when the history texture has dropped a mip level.
// Four normalized shorts add eight bytes per road vertex. Only the high
// preset allocates the shared microtexture and its additional sampler.
export function roadJoints(track,count,columns,passes,settings){
  if(!(settings.quality>.8)||passes<2||track.oval&&settings.quality<2)return null
  // Dynamic scaling is a uniform, never a new shader or a new attribute.
  // The photo mode raises detailScale to one before drawing its first frame.
  const gain={get value(){
    const level=Math.max(0,Math.min(1,((settings.detailScale??1)-.52)/.41))
    return settings.quality>.8?(settings.quality>=2?level:level*.76):0
  }}
  const micro=settings.quality>=2?pavementMicrotexture(track,count):null
  // The detail tag also selects the program cache entry in world.js.
  if(track.oval)return {attribute:ovalSubstrate(track,count),record(){},gain,detail:3,span:2*track.width,micro,oval:true}
  const left=Math.floor((passes-2)*.5),right=Math.min(passes-2,left+1)
  const packed=new Uint16Array(count*4*4)
  const attribute=new BufferAttribute(packed,4,true)
  const detail=settings.quality>=2?2:1
  // A ribbon row is ABCD, where CD duplicates the following AB, including
  // the final segment at the lap boundary. Populate both in the same write.
  function record(row,lane,edge,tar){
    if(lane!==left&&lane!==right)return
    const x=Math.round(edge*(65535/columns))
    const amount=Math.round((tar-9)*(65535/53))
    const here=row*16,prior=here===0?packed.length-8:here-8
    const start=lane===left?0:2,end=lane===right?2:0
    for(let slot=start;slot<=end;slot+=2){
      packed[here+slot]=packed[here+4+slot]=packed[prior+slot]=packed[prior+4+slot]=x
      packed[here+slot+1]=packed[here+5+slot]=packed[prior+slot+1]=packed[prior+5+slot]=amount
    }
  }
  return {attribute,record,gain,detail,span:2*track.width,micro}
}

// The ground-shadow wrapper owns onBeforeCompile. Supply its existing road
// hook with snippets, keeping the finish enamel, repairs and water on top.
export function roadJointShader(shader,joints,wet){
  if(!joints)return null
  const {span,gain,detail,micro,oval}=joints
  const type=oval?'float':'vec4'
  shader.uniforms.jointDetail=gain
  shader.vertexShader=`attribute ${type} pavingSeals; varying ${type} vPavingSeals;\n`+shader.vertexShader
    .replace('#include <uv_vertex>','#include <uv_vertex>\n vPavingSeals=pavingSeals;')
  shader.fragmentShader=`uniform float jointDetail; varying ${type} vPavingSeals;\n`+shader.fragmentShader
  let chipColor=''
  if(micro){
    shader.uniforms.chipField={value:micro.tile}
    shader.uniforms.chipTransform={value:micro.transform}
    shader.uniforms.chipOrigin={value:micro.origin}
    shader.fragmentShader=pavementMicroShader(wet,false)+'\n'+shader.fragmentShader
    const asphalt=oval?`1.-smoothstep(-.06,.06,vPavingSeals)*(1.-smoothstep(10.35,10.43,trackUV.x*${span.toFixed(6)}))`:'1.'
    // Base colour is already applied. Its red sample now feeds the existing
    // dry/wet height gradient without another bump-map lookup.
    chipColor=`vec3 chipResponse=pavementChips(vec2(trackUV.x,historyRow),vMapUv.x-trackUV.x,
      wheelPath,edgeDust,age,deposit,${wet?'roadGradient.z':'0.'},${asphalt},jointDetail,chipTransform,chipOrigin);
    diffuseColor.rgb*=1.+chipResponse.x;
    sampledDiffuseColor.r+=chipResponse.z;`
  }
  const substrate=wet?'*(1.-standingWater)':''
  if(oval)return {color:chipColor,roughness:`roughnessFactor+=chipResponse.y${substrate};`}
  // Widen only by the projected footprint across the seal. Perspective can
  // cover metres along it while retaining several pixels across its width.
  // Coarse mips fall back to the low-frequency tone baked in pavingHistory.
  const high=detail===2
  const color=[
    'vec2 sealDistance=(trackUV.xx-vPavingSeals.xz)*'+span.toFixed(6)+';',
    'float sealFirst=step(abs(sealDistance.x),abs(sealDistance.y));',
    'float sealDelta=mix(sealDistance.y,sealDistance.x,sealFirst);',
    'float sealWidth=max(.0005,fwidth(sealDelta));',
    'float sealLife=mix(vPavingSeals.w,vPavingSeals.y,sealFirst);',
    'float sealGrain=clamp(.5+grainTone*6.25,0.,1.);',
    'float sealWear=clamp(1.-deposit*.71-.13*wheelPath.y,0.,1.);',
    'float sealCoverage=smoothstep(.14,.61,sealLife)*jointDetail*sealWear*(1.-smoothstep(.09,.37,sealWidth));',
    'float sealRadius=.014+.025*sealLife;',
    high?'sealRadius+=(sealGrain-.5)*.014;':'',
    'float sealFill=clamp((sealRadius-abs(sealDelta))/sealWidth+.5,0.,min(1.,2.*sealRadius/sealWidth));',
    'float sealGloss=sealFill*sealCoverage*(1.-.42*sealGrain);',
    high?'float sealLip=max(0.,clamp((sealRadius+.013-abs(sealDelta))/sealWidth+.5,0.,min(1.,2.*(sealRadius+.013)/sealWidth))-sealFill)*sealCoverage*sealGrain;':'',
    high?'diffuseColor.rgb*=1.-.37*sealGloss+.21*sealLip;':'diffuseColor.rgb*=1.-.37*sealGloss;',
    chipColor
  ].join('\n')
  const adjustment=high?'(.046*sealLip-'+(wet?'.061':'.192')+'*sealGloss)':'(-'+(wet?'.061':'.192')+'*sealGloss)'
  // Water has already blended the base roughness at the GL hook. Preserve
  // its smooth top layer above both the aggregate and the joint sealant.
  const roughness=`roughnessFactor+=(${adjustment}${micro?'+chipResponse.y':''})${substrate};`
  return {color,roughness}
}
