import assert from 'node:assert/strict'
import {gradeLookup,gradeSize,gradeSpan} from './race-optics-grade.js'
import * as fx from './race-optics-shaders.js'
const {translateKernel}=fx

const source='var rgb:vec3f=READ(frameTex,p,0.).rgb;var depth:f32=DEPTH(p+pixel);if(depth>.5){rgb*=vec3f(1.);}'
const wgsl=translateKernel(source,true)
assert.match(wgsl,/var rgb:vec3f =textureSampleLevel\(frameTex,frameTexFilter,p,0\.\)\.rgb;/)
assert.match(wgsl,/var depth:f32 =textureLoad\(zBuf,vec2i\(clamp\(p\+pixel,vec2f\(0\.\),vec2f\(\.999999\)\)\*vec2f\(textureDimensions\(zBuf\)\)\),0\);/)
assert.match(wgsl,/if\(depth>\.5\)\{rgb\*=vec3f\(1\.\);\}/)

const glsl=translateKernel(source,false)
assert.match(glsl,/vec3 rgb=textureLod\(frameTex,p,0\.\)\.rgb;/)
assert.match(glsl,/float depth=textureLod\(zBuf,p\+pixel,0\.\)\.r;/)
assert.match(glsl,/if\(depth>\.5\)\{rgb\*=vec3\(1\.\);\}/)
assert.doesNotMatch(glsl,/\b(?:var|f32|i32|vec[234]f)\b/)

const channels={ao:'gtao',air:35,heat:35,rain:35,defocus:50,blur:50,fringe:10,sharpen:20,bloom:35,exposure:50,lut:'warm',grain:10}
for(const native of [false,true]){
  const passes={ssao:fx.ambient(native,false),gtao:fx.ambient(native,true),motion:fx.motion(native,8),
    history:fx.temporal,meterGrid:fx.meterGrid(native),exposure:fx.meter,bloom:fx.downsample(true),blurX:fx.blurAxis(true),blurY:fx.blurAxis(false),
    edges:fx.edges,areas:fx.areas}
  for(const aa of ['off','fxaa','smaa','taa','upscale','msaa','ssaa'])passes['finish:'+aa]=fx.finish(native,{...channels,aa})
  passes.grade=gradeLookup
  for(const [name,kernel] of Object.entries(passes)){
    const text=translateKernel(kernel,native),label=(native?'WGSL ':'GLSL ')+name
    assert.doesNotMatch(text,/\b(?:READ|DEPTH)\s*\(/,label)
    // The grade lookup is an in-place rgb fragment spliced into finish(), which supplies the return.
    if(name!=='grade')assert.match(text,/\breturn\s+/,label)
    assert.equal((text.match(/\{/g)||[]).length,(text.match(/\}/g)||[]).length,label)
    assert.equal((text.match(/\(/g)||[]).length,(text.match(/\)/g)||[]).length,label)
    if(!native)assert.doesNotMatch(text,/\b(?:var|f32|i32|vec[234]f)\b/,label)
  }
  const road=passes['finish:fxaa']
  assert.match(road,/edge>max\(\.025,contrast\*\.17\)/,'FXAA skips subpixel ridges with no stable edge direction')
  assert.match(road,/rgb=mix\(rgb,pairB,\.73\*smoothstep/,'FXAA uses samples along the edge')
  assert.doesNotMatch(road,/mix\(pairB,\(n\+s\+e\+west\)/,'FXAA does not blur across the edge')
  assert.match(road,/var high:vec3f=baseColor-\(n\+s\+e\+west\)/,'sharpening does not use the antialiased center as its high-pass input')
  assert.match(road,/1\.-smoothstep\(\.16,\.62,edgeContrast\)/,'strong edges reduce sharpening gain')
  assert.match(road,/clamp\(detail,min\(sampleMin,rgb\)-rgb,max\(sampleMax,rgb\)-rgb\)/,'sharpening does not add new color extrema')
  assert.match(passes.motion,/p-jitterDelta/)
  assert.match(passes['finish:taa'],/min\(timing\.y,8\./)
  assert.match(passes['finish:taa'],/vec2f\(37\.,22\.\)/)
  assert.match(passes['finish:taa'],/ghostA/,'sun ghosts should be generated for both backends')
  assert.match(passes['finish:taa'],/visibleSun/,'flare intensity should follow the depth-tested sun')
  assert.match(passes['finish:taa'],/flareSafe/,'optical ghosts should respect the central driving view')
  assert.match(passes['finish:taa'],/disc\+halo\*flareSafe/,'keep the direct solar disk separate from lens veiling')
  assert.match(passes['finish:taa'],/1\.-\.58\*focus\.z/,'depth of field should recede at racing speed')
  assert.match(passes['finish:taa'],/haloSafe/,'bloom should preserve central road contrast')
  assert.match(passes['finish:taa'],/fogSafe/,'atmospheric haze should preserve distant road contrast')
  // colourTable() packs the LUT as a (size*size) x size strip.
  assert.match(passes.grade,new RegExp('vec2f\\('+gradeSize*gradeSize+'\\.,'+gradeSize+'\\.\\)'))
  assert.match(passes.grade,new RegExp('/'+gradeSpan+'\\.'))
  assert.match(passes.grade,/rgb=c\*mix\(vec3f\(1\.\),gain,protection\)/)
  assert.match(passes['finish:taa'],/f32\(j\/6\)/)
  assert.match(passes.edges,/colorEdge/,'SMAA should retain chromatic boundaries')
  assert.equal(passes.areas.split('READ(edgeTex,').length-1,3,'one center read and two per search step')
  for(const sharpen of [0,20]){
    const finish=fx.finish(native,{...channels,aa:'taa',sharpen})
    assert.equal(finish.split('READ(frameTex,uv0,0.)').length-1,1,'fringe reuses the original center')
    assert.ok(finish.includes('if(wake0.w>0.)')&&finish.includes('if(wake1.w>0.)'))
    assert.ok(finish.includes('if(road>0.||amount>0.)'))
  }
}

console.log('race optics shader translation passed')
