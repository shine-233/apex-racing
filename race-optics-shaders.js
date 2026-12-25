import {meterSamples,meterResolve} from './race-optics-exposure.js'
import {gradeLookup} from './race-optics-grade.js'

// Kernels use the shared expression subset of GLSL ES 3 and WGSL. Keep the
// sampling rules here: hardware depth is never bilinearly filtered. The
// WebGPU render target has a top-left origin and a zero-to-one clip range.
export function translateKernel(body,native){
  if(native)return body.replace(/READ\((\w+),/g,'textureSampleLevel($1,$1Filter,')
    .replace(/DEPTH\(([^;]+?)\);/g,'textureLoad(zBuf,vec2i(clamp($1,vec2f(0.),vec2f(.999999))*vec2f(textureDimensions(zBuf))),0);')
    .replace(/\bvar (\w+):(\w+)\s*=/g,'var $1:$2 =')
  return body.replace(/READ\(/g,'textureLod(').replace(/DEPTH\(([^;]+?)\);/g,'textureLod(zBuf,$1,0.).r;')
    .replace(/\bvar (\w+):(\w+)/g,'$2 $1').replace(/\bvec([234])f\b/g,'vec$1')
    .replace(/\bf32\b/g,'float').replace(/\bi32\b/g,'int')
}
const lum='vec3f(.2126,.7152,.0722)'
const clip=(uv,d,native)=>native?'vec4f(('+uv+')*vec2f(2.,-2.)+vec2f(-1.,1.),'+d+',1.)':'vec4f(('+uv+')*2.-vec2f(1.),'+d+'*2.-1.,1.)'
function point(label,uv,native){
  return `var d${label}:f32=DEPTH(${uv});var h${label}:vec4f=invProj*${clip(uv,"d"+label,native)};var v${label}:vec3f=h${label}.xyz/max(h${label}.w,.000001);`
}

// Integrate visibility over paired horizons in the slice tangent frame.
// The cheaper SSAO variant weights nearby samples by their projected angle.
export function ambient(native,gtao){
  const axes=['vec2f(pixel.x,0.)','vec2f(0.,pixel.y)']
  const normal=axes.map((axis,i)=>point('a'+i,'p+'+axis,native)+point('b'+i,'p-'+axis,native)+
    'var t'+i+':vec3f=va'+i+'-vC;if(abs(vb'+i+'.z-vC.z)<abs(t'+i+'.z)){t'+i+'=vC-vb'+i+';}').join('')
  return point('C','p',native)+
    'if(dC>=.999999 || vC.z < -96.){return vec4f(1.,-vC.z,0.,1.);}'+normal+
    'var norm:vec3f=cross(t0,t1);norm=norm/max(length(norm),.0000001);if(norm.z<0.){norm=-norm;}'+
    'var eye:vec3f=normalize(-vC);var sum:f32=0.;var radius:f32=clamp(.53/(-vC.z*invProj[1].y),pixel.y*3.,pixel.y*36.);'+
    'var phase:f32=fract(dot(floor(p/pixel),vec2f(.754877,.56984)))*3.141593;'+
    'for(var i:i32=0;i<'+(gtao?3:4)+';i++){var angle:f32=phase+f32(i)*'+(gtao?'1.047198':'.785398')+';'+
    'var axis:vec2f=vec2f(cos(angle),sin(angle));var dir:vec2f=axis*vec2f(pixel.x/pixel.y,1.);'+
    (gtao?'var ortho:vec3f=normalize(cross(eye,vec3f(axis.x,'+(native?'-':'')+'axis.y,0.)));var tangent:vec3f=cross(ortho,eye);var proj:vec3f=norm-ortho*dot(norm,ortho);var span:f32=max(length(proj),.0001);var tilt:f32=acos(clamp(dot(proj,eye)/span,0.,1.))*sign(dot(tangent,proj));':'')+
    'for(var k:i32=0;k<2;k++){var side:f32=1.-2.*f32(k);var horizon:f32=-1.;'+
    'for(var j:i32=0;j<'+(gtao?3:1)+';j++){var stepSize:f32='+(gtao?'(.10+.21*f32(j)*f32(j))':'(.22+.21*f32(i))')+';var q:vec2f=p+side*dir*radius*stepSize;'+point('S','q',native)+
    'var ray:vec3f=vS-vC;var dist:f32=max(length(ray),.00001);var fade:f32=1.-smoothstep(.16,1.35,dist);'+
    (gtao?'horizon=max(horizon,mix(-1.,dot(eye,ray)/dist,fade));}var arc:f32=min(acos(clamp(horizon,-1.,1.)),1.570796+side*tilt)*side;sum+=span*.25*(cos(tilt)+2.*arc*sin(tilt)-cos(2.*arc-tilt));':'sum+=max(0.,dot(norm,ray)/dist-.085)*fade;}')+
    '}}var ao:f32='+(gtao?'clamp(1.-sum/3.,0.,1.)':'clamp(sum*.24,0.,1.)')+';return vec4f(1.-ao*.47*(1.-smoothstep(45.,96.,-vC.z)),-vC.z,0.,1.);'
}

// Half-resolution RGB irradiance multiplier with linear eye distance in A.
// Snap taps to depth texel centres before unprojection. A subpixel difference
// here turns a level road into alternating ridges when the car is moving.
export function contactLight(native){
  const axes=['vec2f(pixel.x,0.)','vec2f(0.,pixel.y)']
  const normal=axes.map((axis,i)=>point('a'+i,'originUV+'+axis,native)+point('b'+i,'originUV-'+axis,native)+
    'var slope'+i+':vec3f=va'+i+'-vC;if(abs(vb'+i+'.z-vC.z)<abs(slope'+i+'.z)){slope'+i+'=vC-vb'+i+';}').join('')
  const screenY=native?'-.5':'.5'
  return 'var originUV:vec2f=(floor(p/pixel)+vec2f(.5))*pixel;'+point('C','originUV',native)+
    'var zEye:f32=-vC.z;if(dC>=.999999||zEye>90.||zEye<.08){return vec4f(vec3f(1.),min(60000.,zEye));}'+normal+
    'var nEye:vec3f=cross(slope0,slope1);nEye=nEye/max(length(nEye),.00000001);if(dot(nEye,vC)>0.){nEye=-nEye;}'+
    // Eight nearby reflectors, two staggered rings. Only accept surfaces
    // above the receiver's tangent plane and within the world-space radius.
    'var occ:f32=0.;var indirect:vec3f=vec3f(0.);var spread:f32=clamp(.54/(invProj[1].y*zEye),pixel.y*3.,pixel.y*46.);'+
    'for(var i:i32=0;i<8;i++){var angle:f32=f32(i)*.78539816+.231;'+
    'var axis:vec2f=vec2f(cos(angle)*pixel.x/pixel.y,sin(angle));var r:f32=.29+.64*f32(i%2);'+
    'var tapUV:vec2f=originUV+floor(axis*r*spread/pixel+vec2f(.5))*pixel;'+
    'if(min(tapUV.x,tapUV.y)<=0.||max(tapUV.x,tapUV.y)>=1.){continue;}'+point('Reflector','tapUV',native)+
    'var diff:vec3f=vReflector-vC;var dist:f32=max(.001,length(diff));var cosIn:f32=max(0.,(dot(nEye,diff)-.004)/dist-.052);'+
    'var accept:f32=cosIn*(1.-smoothstep(.25,1.65,dist));occ+=accept;'+
    'if(accept>.001){var bounceRGB:vec3f=max(vec3f(0.),READ(frameTex,tapUV,0.).rgb);'+
    'indirect+=accept*bounceRGB/(.52+max(bounceRGB.r,max(bounceRGB.g,bounceRGB.b)));}}'+
    // Follow a short view-space ray towards the actual track sun. Compare
    // in metres, rejecting deep silhouettes, sky and back-facing receivers.
    'var blocked:f32=0.;var ndl:f32=dot(nEye,solarRay.xyz);'+
    'if(ndl>.035&&solarRay.w>.02&&zEye<54.){var bias:f32=.009+zEye*.00063;'+
    'var uvScale:vec2f=vec2f(.5,'+screenY+')/vec2f(invProj[0].x,invProj[1].y);'+
    'for(var j:i32=1;j<=8;j++){var t:f32=f32(j)*(.019+.011*f32(j));var probe:vec3f=vC+nEye*bias+solarRay.xyz*t;'+
    'if(probe.z>-.08){break;}var q:vec2f=originUV+uvScale*(probe.xy/(-probe.z)-vC.xy/zEye);'+
    'if(min(q.x,q.y)<=0.||max(q.x,q.y)>=1.){break;}'+point('Hit','q',native)+
    'var gap:f32=vHit.z-probe.z;var thick:f32=.043+t*.17+bias;'+
    'var hit:f32=smoothstep(bias,bias+.024,gap)*(1.-smoothstep(thick,thick*1.6,gap));blocked=max(blocked,hit*(1.-.42*t));}}'+
    'var solarLoss:f32=blocked*.28*solarRay.w*smoothstep(.035,.36,ndl)*(1.-smoothstep(30.,54.,zEye));'+
    'var gain:vec3f=vec3f(1.-min(.38,.118*occ)-solarLoss)+.096*indirect;'+
    'return vec4f(mix(gain,vec3f(1.),smoothstep(48.,90.,zEye)),zEye);'
}

// Store previous minus current UV, expected history view depth and current
// depth. Vehicle transforms use local bounds so the tracked car stays crisp.
export function motion(native,count){
  let code=point('C','p',native)+'var pos:vec4f=vec4f(vC,1.);var old:vec4f=prevClip*pos;'
  for(let i=0;i<count;i++)code+='var obj'+i+':vec3f=abs((local'+i+'*pos).xyz);if(max(max(obj'+i+'.x,obj'+i+'.y),obj'+i+'.z)<1.){old=move'+i+'*pos;}'
  return code+'var delta:vec2f=old.xy/max(.0001,old.w)*vec2f(.5,'+(native?'-.5':'.5')+')+vec2f(.5)-p-jitterDelta;return vec4f(clamp(delta,vec2f(-2.),vec2f(2.)),old.w,-vC.z);'
}
export const temporal=
  // Nearest source velocity keeps foreground and background depths separate
  // when the history target is larger than the source image.
  'var mv:vec2f=(floor(p/pixel)+vec2f(.5))*pixel;var v:vec4f=READ(speedMap,mv,0.);'+
  'var q:vec2f=p+v.xy;var rgb:vec3f=READ(frameTex,p,0.).rgb;'+
  'if(timing.x<.001 || min(q.x,q.y)<0. || max(q.x,q.y)>1. || v.z<.1){return vec4f(rgb,v.w);}'+
  // Resolve history interpolation only after checking depth at the four
  // texel centers. Exclude a rear car revealed by the departing front car.
  'var cell:vec2f=q/historyPixel-vec2f(.5);var anchor:vec2f=(floor(cell)+vec2f(.5))*historyPixel;var blend:vec2f=fract(cell);'+
  'var stable:vec3f=vec3f(0.);var confidence:f32=0.;'+
  'for(var j:i32=0;j<4;j++){var corner:vec2f=vec2f(f32(j%2),f32(j/2));var hUV:vec2f=anchor+corner*historyPixel;var old:vec4f=READ(history,hUV,0.);'+
  'var w:vec2f=mix(vec2f(1.)-blend,blend,corner);var matchDepth:f32=1.-smoothstep(max(.04,.012*v.z),max(.11,.042*v.z),abs(old.a-v.z));'+
  'var weight:f32=w.x*w.y*matchDepth;stable+=old.rgb*weight;confidence+=weight;}'+
  'if(confidence<.03){return vec4f(rgb,v.w);}'+
  'var lo:vec3f=rgb;var hi:vec3f=rgb;'+
  'for(var i:i32=0;i<4;i++){var axis:vec2f=vec2f(1.,0.);if(i>=2){axis=axis.yx;}var signum:f32=1.-2.*f32(i%2);var tap:vec3f=READ(frameTex,p+pixel*axis*signum,0.).rgb;lo=min(lo,tap);hi=max(hi,tap);}'+
  // Clip the history along the line to the current sample. Independent
  // channel clamps can leave a false hue behind a red car or a yellow kerb.
  'var rawHistory:vec3f=stable/max(.001,confidence);var travel:vec3f=rawHistory-rgb;'+
  'var room:vec3f=mix(rgb-lo,hi-rgb,step(vec3f(0.),travel));'+
  'var fraction:vec3f=(room+vec3f(.0001))/(abs(travel)+vec3f(.0001));'+
  'var rgbHistory:vec3f=clamp(rgb+travel*min(1.,min(fraction.x,min(fraction.y,fraction.z))),lo,hi);'+
  // A glint moves with the view vector, not the rigid body motion. Look
  // at its *unclipped* radiance so a fading glint cannot trail either.
  'var yNow:f32=max(0.,dot(rgb,'+lum+'));var yBefore:f32=max(0.,dot(rawHistory,'+lum+'));'+
  'var relative:f32=abs(dot(rgbHistory-rgb,'+lum+'))/max(.06,yNow);'+
  'var brightest:f32=max(yNow,yBefore);var reactive:f32=smoothstep(.75,2.5,brightest)*smoothstep(.28,.85,abs(yNow-yBefore)/max(.1,brightest));'+
  'var feedback:f32=timing.x*(.88-.34*smoothstep(1.,20.,length(v.xy/pixel)))*smoothstep(.12,.86,confidence)*(1.-.60*smoothstep(.19,.85,relative))*(1.-.91*reactive);'+
  'return vec4f(mix(rgb,rgbHistory,feedback),v.w);'

export const meterGrid=native=>meterSamples(native,lum)
export const meter=meterResolve

export function downsample(first){
  return 'var rgb:vec3f=vec3f(0.);for(var i:i32=0;i<4;i++){var st:vec2f=p+(vec2f(f32(i%2),f32(i/2))-vec2f(.5))*pixel;var tap:vec3f=READ(frameTex,st,0.).rgb;'+
    (first?'var l:f32=max(.001,dot(tap,'+lum+'));var e:f32=max(0.,l-.88);tap=tap*(e*e/(l*(e+.42)));':'')+'rgb+=tap;}return vec4f(rgb*.25,1.);'
}
export function blurAxis(horizontal){
  return 'var dir:vec2f='+(horizontal?'vec2f(pixel.x,0.)':'vec2f(0.,pixel.y)')+';var rgb:vec3f=READ(frameTex,p,0.).rgb*.227027;'+
    'for(var i:i32=0;i<2;i++){var st:vec2f=dir*(1.-2.*f32(i));rgb+=READ(frameTex,p+st*1.384615,0.).rgb*.316216+READ(frameTex,p+st*3.230769,0.).rgb*.070270;}return vec4f(rgb,1.);'
}
// Subpixel morphological AA: local-contrast edge detection, bidirectional
// searches and analytic coverage of the line between edge crossings.
export const edges=
  'var center:vec3f=READ(frameTex,p,0.).rgb;var c:f32=dot(center,'+lum+');var diff:vec4f=vec4f(0.);'+
  'for(var i:i32=0;i<4;i++){var axis:vec2f=vec2f(1.,0.);if(i%2==1){axis=axis.yx;}var s:f32=-1.;if(i>1){s=1.;}var tap:vec3f=READ(frameTex,p+axis*pixel*s,0.).rgb;var chroma:vec3f=abs(tap-center);var colorEdge:f32=max(max(chroma.r,chroma.g),chroma.b);diff[i]=max(abs(dot(tap,'+lum+')-c),.42*colorEdge);}'+
  'var threshold:f32=max(.035+.085*c,.5*max(max(diff.x,diff.y),max(diff.z,diff.w)));return vec4f(step(vec2f(threshold),diff.xy),0.,1.);'
export const areas=
  'var edge:vec2f=READ(edgeTex,p,0.).rg;var weights:vec4f=vec4f(0.);'+
  'for(var k:i32=0;k<2;k++){if(edge[k]>.5){var along:vec2f=vec2f(0.,pixel.y);var across:vec2f=vec2f(pixel.x,0.);if(k==1){along=vec2f(pixel.x,0.);across=vec2f(0.,pixel.y);}'+
  // Forward crossings use the current sample. Backward crossings use the
  // preceding sample, starting at the center; only the far side needs a tap.
  'var ext:vec2f=vec2f(0.);var corner:vec2f=vec2f(0.);for(var j:i32=0;j<2;j++){var dir:f32=1.-2.*f32(j);var prior:vec2f=edge;'+
  'for(var i:i32=1;i<=10;i++){var q:vec2f=p+along*dir*f32(i);var nextEdge:vec2f=READ(edgeTex,q,0.).rg;var at:vec2f=q-along*f32(j)*dir;'+
  'var crossing:vec2f=nextEdge;if(j==1){crossing=prior;prior=nextEdge;}corner[j]=crossing[1-k]-READ(edgeTex,at-across,0.)[1-k];if(nextEdge[k]<.5 || abs(corner[j])>.5){break;}ext[j]+=1.;}}'+
  'var h:f32=.5*(corner.x*(ext.y+.5)+corner.y*(ext.x+.5))/(ext.x+ext.y+1.);weights[k]=max(h,0.);weights[k+2]=max(-h,0.);}}return weights;'
const morphological=
  'var w:vec4f=READ(weightsTex,uv0,0.);var a:vec2f=vec2f(READ(weightsTex,uv0+dx,0.).z,READ(weightsTex,uv0+dy,0.).w);var shift:vec2f=a-w.xy;if(abs(shift.x)>abs(shift.y)){shift.y=0.;}else{shift.x=0.;}rgb=READ(frameTex,uv0+shift*pixel,0.).rgb;'
// Sample along a coherent edge. A symmetric luminance ridge, such as a
// one-pixel white line, has high contrast but gives no reliable direction.
const fxaa=
  'var l:f32=dot(rgb,'+lum+');var lN:f32=dot(n,'+lum+');var lS:f32=dot(s,'+lum+');var lE:f32=dot(e,'+lum+');var lW:f32=dot(west,'+lum+');'+
  'var peak:f32=max(l,max(max(lN,lS),max(lE,lW)));var low:f32=min(l,min(min(lN,lS),min(lE,lW)));var contrast:f32=peak-low;'+
  'var tangent:vec2f=vec2f(lS-lN,lE-lW);var edge:f32=max(abs(tangent.x),abs(tangent.y));'+
  'if(contrast>max(.04,peak*.12) && edge>max(.025,contrast*.17)){tangent=tangent*pixel/edge;'+
  'var pairA:vec3f=.5*(READ(frameTex,uv0-.45*tangent,0.).rgb+READ(frameTex,uv0+.45*tangent,0.).rgb);var pairB:vec3f=pairA*.5+.25*(READ(frameTex,uv0-tangent*1.3,0.).rgb+READ(frameTex,uv0+tangent*1.3,0.).rgb);'+
  'var alt:f32=dot(pairB,'+lum+');if(alt>peak || alt<low){pairB=pairA;}rgb=mix(rgb,pairB,.73*smoothstep(.17,.55,edge/contrast));}'

// Locate the tangent in bounded luminance space, but blend the original
// linear samples. A sun glint cannot dominate the direction at the top of
// a dark windscreen. Symmetric thin lines and low-contrast tarmac survive.
function naturalEdges(short){
  return 'var yCentre:f32=max(0.,dot(rgb,'+lum+'));var centre:f32=yCentre/(.36+yCentre);'+
    'var ring:vec4f=max(vec4f(0.),vec4f(dot(n,'+lum+'),dot(s,'+lum+'),dot(e,'+lum+'),dot(west,'+lum+')));'+
    'ring=ring/(vec4f(.36)+ring);var peak:f32=max(centre,max(max(ring.x,ring.y),max(ring.z,ring.w)));'+
    'var low:f32=min(centre,min(min(ring.x,ring.y),min(ring.z,ring.w)));var span:f32=peak-low;'+
    'var axis:vec2f=vec2f(ring.y-ring.x,ring.z-ring.w);var power:f32=max(abs(axis.x),abs(axis.y));'+
    'if(span>max(.045,.105*peak) && power>.19*span){axis=axis*pixel/power;'+
    'var along:vec3f=.5*(READ(frameTex,uv0-.48*axis,0.).rgb+READ(frameTex,uv0+.48*axis,0.).rgb);'+
    (short?'':'if(power>.5*span){var farPair:vec3f=.5*(READ(frameTex,uv0-1.25*axis,0.).rgb+READ(frameTex,uv0+1.25*axis,0.).rgb);'+
      'var farY:f32=max(0.,dot(farPair,'+lum+'));var farPerceptual:f32=farY/(.36+farY);'+
      'if(farPerceptual>=low && farPerceptual<=peak){along=mix(along,farPair,.32);}}')+
    'var spread:f32=max(0.,dot(along,'+lum+')-yCentre-.65);'+
    'rgb=mix(rgb,along,.79*smoothstep(.19,.55,power/span)/(1.+spread));}'
}

// Keep black anchored and apply a common gain to all three channels. The
// shoulder is monotonic with a nonzero asymptotic slope: white bodywork,
// chrome and lamp reflections retain their ordering before the ACES fit.
function naturalRange(exposure){
  return 'var signal:f32=max(0.,dot(rgb,'+lum+'));'+
    (exposure?'var ev:f32=READ(meterTex,vec2f(.5),0.).r*grade.z;'+
      'var protect:f32=mix(.42,1.,smoothstep(.018,.16,signal));'+
      'var headroom:f32=.24+.76/(1.+signal*signal);'+
      'rgb*=exp2(min(0.,ev)*protect+max(0.,ev)*headroom);':'')+
    'var topLight:f32=max(rgb.r,max(rgb.g,rgb.b));var over:f32=max(0.,topLight-.68);'+
    'rgb*=1.+.075*(1.-smoothstep(.015,.17,signal))-.36*over/(1.2+over);'
}

// Use the original high-pass signal and reduce gain at strong luminance or
// color boundaries. Do not introduce an overshoot beyond the sampled colors.
const sharpenDetail=
  'var sampleMin:vec3f=min(baseColor,min(min(n,s),min(e,west)));var sampleMax:vec3f=max(baseColor,max(max(n,s),max(e,west)));'+
  'var spanColor:vec3f=(sampleMax-sampleMin)/max(sampleMax,vec3f(.12));var edgeContrast:f32=max(max(spanColor.r,spanColor.g),spanColor.b);'+
  'var high:vec3f=baseColor-(n+s+e+west)*.25;var ceiling:vec3f=.16*max(rgb,vec3f(.12));'+
  'var detail:vec3f=clamp(high*grade.x*(1.-smoothstep(.16,.62,edgeContrast)),-ceiling,ceiling);'+
  'rgb+=clamp(detail,min(sampleMin,rgb)-rgb,max(sampleMax,rgb)-rgb);'

export function finish(native,o){
  const needCross=o.sharpen||o.aa==='fxaa'
  const depth=o.ao!=='off'||o.heat||o.air||o.defocus
  return (depth?point('C','p',native):'')+
    'var uv0:vec2f=p;var dc:vec2f=p-vec2f(.5);var rim:f32=smoothstep(.045,.42,dot(dc,dc));var dx:vec2f=vec2f(pixel.x,0.);var dy:vec2f=vec2f(0.,pixel.y);'+
    (o.heat?heatDistortion(native):'')+
    (o.rain?lensWater(native):'')+
    'var rgb:vec3f=READ(frameTex,uv0,0.).rgb;'+
    (needCross?'var n:vec3f=READ(frameTex,uv0+dy,0.).rgb;var s:vec3f=READ(frameTex,uv0-dy,0.).rgb;var e:vec3f=READ(frameTex,uv0+dx,0.).rgb;var west:vec3f=READ(frameTex,uv0-dx,0.).rgb;':'')+
    (o.sharpen||o.fringe?'var baseColor:vec3f=rgb;':'')+
    (o.aa==='smaa'?morphological:o.aa==='fxaa'?(o.tone==='natural'?naturalEdges(o.shortEdge):fxaa):'')+
    (o.sharpen?sharpenDetail:'')+
    (o.blur?'var speed:vec4f=READ(speedMap,p,0.);var streak:vec2f=speed.xy*min(timing.y,8./max(.01,length(speed.xy/pixel)))*lens.x*rim;if(length(streak/pixel)>.3){var acc:vec3f=rgb;var norm:f32=1.;for(var i:i32=1;i<5;i++){var q:vec2f=uv0+streak*f32(i)*.25;var weight:f32=1.-smoothstep(.04,.19,abs(READ(speedMap,q,0.).w-speed.w)/max(speed.w,.1));acc+=READ(frameTex,q,0.).rgb*weight;norm+=weight;}rgb=acc/norm;}':'')+
    (o.defocus?depthOfField(native):'')+
    (o.fringe?'var offset:vec2f=dc*pixel*rim*lens.w*2.6;rgb.r+=READ(frameTex,uv0+offset,0.).r-baseColor.r;rgb.b+=READ(frameTex,uv0-offset,0.).b-baseColor.b;':'')+
    (o.ao==='bounce'?resolveContact:o.ao!=='off'?upsampleAO:'')+
    (o.bloom?'var haloSafe:f32=mix(.58,1.,rim);rgb+=grade.y*haloSafe*(.57*READ(glow0,p,0.).rgb+.29*READ(glow1,p,0.).rgb+.14*READ(glow2,p,0.).rgb);':'')+
    (o.air?atmosphere(native):'')+
    (o.tone==='natural'?naturalRange(o.exposure):o.exposure?'rgb*=exp2(READ(meterTex,vec2f(.5),0.).r*grade.z);':'')+
    (o.lut!=='neutral'?gradeLookup:'')+
    (o.grain?'var noise:f32=fract(fract(dot(floor(p/pixel),vec2f(.06711056,.00583715)))*52.982)-.5;rgb*=1.+noise*timing.w;':'')+
    'return vec4f(max(rgb*(1.-rim*grade.w),vec3f(0.)),1.);'
}
const upsampleAO='var cell:vec2f=p/aoPixel-vec2f(.5);var anchor:vec2f=(floor(cell)+vec2f(.5))*aoPixel;var fracCell:vec2f=fract(cell);'+
  'var sumAO:f32=0.;var sumW:f32=0.;for(var j:i32=0;j<4;j++){var corner:vec2f=vec2f(f32(j%2),f32(j/2));var q:vec2f=anchor+corner*aoPixel;var pair:vec2f=READ(aoTex,q,0.).rg;'+
  'var fracW:vec2f=mix(vec2f(1.)-fracCell,fracCell,corner);var d:f32=abs(pair.y+vC.z)/max(.18,-vC.z);var tapW:f32=fracW.x*fracW.y*(1.-smoothstep(.018,.08,d));sumAO+=pair.x*tapW;sumW+=tapW;}'+
  'rgb*=mix(1.,sumAO/max(.0001,sumW),smoothstep(.03,.17,sumW));'
// Use the same bilateral footprint as SSAO. History colors and depth remain
// separate, so reversing the camera cannot smear a preceding shadow.
const resolveContact=upsampleAO.replace('sumAO:f32=0.','sumAO:vec3f=vec3f(0.)')
  .replace('pair:vec2f','pair:vec4f').replace('.rg;',';').replace('pair.y','pair.a')
  .replace('pair.x','pair.rgb').replace('mix(1.,sumAO','mix(vec3f(1.),sumAO')
function heatDistortion(native){
  const fields=[0,1].map(i=>'if(wake'+i+'.w>0.){var from'+i+':vec2f=(p-vent'+i+'.xy)*normPixel;var wakeAxis'+i+':vec2f=(wake'+i+'.xy-vent'+i+'.xy)*normPixel;'+
    'var span'+i+':f32=clamp(dot(from'+i+',wakeAxis'+i+')/max(.0000001,dot(wakeAxis'+i+',wakeAxis'+i+')),0.,1.);var gap'+i+':f32=length(from'+i+'-span'+i+'*wakeAxis'+i+');'+
    // Screen-space distance is linear after perspective division. Recover
    // the physical fraction before interpolating depth and diffusion.
    'var rate'+i+':f32=span'+i+'*vent'+i+'.z/max(.0001,mix(wake'+i+'.z,vent'+i+'.z,span'+i+'));'+
    'var dz'+i+':f32=mix(vent'+i+'.z,wake'+i+'.z,rate'+i+');var width'+i+':f32=(vent'+i+'.w+rate'+i+'*.42)/max(1.,2.*dz'+i+'*tan(heat.z*.5));'+
    'var inFront'+i+':f32=smoothstep(dz'+i+'-.16,dz'+i+'+.55,-vC.z);amount+=(1.-smoothstep(.22,1.,gap'+i+'/max(width'+i+',.0001)))*inFront'+i+'*wake'+i+'.w*(1.-rate'+i+'*.67);}').join('')
  return 'var normPixel:vec2f=vec2f(pixel.y/pixel.x,1.);var altitude:f32=heat.y+dot(vC,upAxis.xyz);var amount:f32=0.;'+fields+
    'var road:f32=heat.x*rim*smoothstep(10.,40.,-vC.z)*(1.-smoothstep(85.,215.,-vC.z))*(1.-smoothstep(.16,1.4,abs(altitude)));'+
    'if(road>0.||amount>0.){var curl:f32=sin(p.x*151.+timing.z*3.9+sin(p.y*148.+timing.z*1.7));var tilt:f32=sin(p.y*212.-timing.z*4.1+curl*.55);'+
    'uv0+=vec2f(.45*tilt,'+(native?'-':'')+'curl)*pixel*lens.y*min(road*2.+amount*4.,5.);}'
}
function lensWater(native){
  return 'if(water.x>.002){var st:vec2f=vec2f(p.x,'+(native?'p.y':'1.-p.y')+');var glass:vec2f=st*vec2f(37.,22.)-water.zy;'+
    'var cell:vec2f=floor(glass);var seed:f32=fract(sin(dot(cell,vec2f(42.73,12.87)))*7543.32);var seedY:f32=fract(seed*91.33);'+
    'var bead:vec2f=fract(glass)-vec2f(.21+.59*seed,.27+.47*seedY);var radius:f32=length(bead*vec2f(1.,mix(1.5,.75,water.w)));'+
    'var mask:f32=(1.-smoothstep(.06,.17,radius))*smoothstep(1.-water.x*.26,1.,seed)*rim;'+
    'var physical:vec2f=bead*(.250)/sqrt(max(.25,1.-radius*radius*28.));uv0+=physical*vec2f(.45,'+(native?'1.':'-1.')+')*pixel*10.*lens.z*mask;}'
}
function depthOfField(native){
  // Pull focal blur back as speed rises so the racing line stays defined.
  const radius='clamp(abs(1.-focus.x/max(.25,-vC.z))*.84,0.,1.)*(.17+.83*rim)*(1.-.58*focus.z)*focus.y*6.2'
  return 'var circle:f32='+radius+';if(circle>.55){var gather:vec3f=rgb;var weights:f32=1.;'+
    'for(var j:i32=0;j<12;j++){var a:f32=f32(j%6)*1.0471976+f32(j/6)*.5235988;var uv1:vec2f=uv0+vec2f(cos(a),sin(a))*pixel*circle*(.54+.46*f32(j/6));'+point('DOF','uv1',native)+
    'var dz:f32=abs(vDOF.z-vC.z)/max(.2,-vC.z);var w:f32=1.-smoothstep(.035,.28,dz);'+
    'var highlight:vec3f=READ(frameTex,uv1,0.).rgb;w=w*(1.+.23*smoothstep(.66,1.6,max(max(highlight.r,highlight.g),highlight.b)));gather+=highlight*w;weights+=w;}rgb=gather/weights;}'
}
function atmosphere(native){
  return 'var sunDir:vec2f=sun.xy-p;var metric:vec2f=vec2f(pixel.y/pixel.x,1.);var distanceSun:f32=length(sunDir*metric);var light:f32=0.;var pathLen:f32=min(-vC.z,360.);'+
    'if(sun.z>0.){for(var j:i32=0;j<8;j++){var f:f32=(f32(j)+.5)*.125;var rayUV:vec2f=p+sunDir*f;var blocker:f32=DEPTH(rayUV);light+=smoothstep(.999995,1.,blocker)*(.5+f)*.125;}var hole:f32=DEPTH(sun.xy);'+
    'var source:vec2f=(sun.xy-vec2f(.5))*metric;var axis:vec2f=source/max(length(source),.045);var side:vec2f=vec2f(-axis.y,axis.x);var pupil:vec2f=dc*metric;var axial:f32=dot(pupil,axis);var lateral:f32=dot(pupil,side);'+
    'var ghostA:f32=length(pupil+source*.62);var ghostB:f32=length(pupil-source*.18);var ghostC:f32=length(pupil+source*1.08);'+
    'var disc:f32=exp(-4200.*distanceSun*distanceSun);var halo:f32=.018*exp(-74.*distanceSun*distanceSun);var streak:f32=.012*exp(-1450.*lateral*lateral)*exp(-1.65*abs(axial));'+
    'var red:f32=.052*exp(-215.*ghostA*ghostA)+.021*exp(-390.*ghostB*ghostB)+.009*exp(-abs(ghostC-.072)*105.);'+
    'var green:f32=.034*exp(-245.*ghostA*ghostA)+.027*exp(-360.*ghostB*ghostB)+.012*exp(-abs(ghostC-.083)*95.);'+
    'var blue:f32=.022*exp(-285.*ghostA*ghostA)+.039*exp(-330.*ghostB*ghostB)+.018*exp(-abs(ghostC-.095)*82.);'+
    'var flareSafe:f32=mix(.32,1.,rim);var visibleSun:f32=smoothstep(.999995,1.,hole);rgb+=sun.z*(vec3f(1.,.82,.61)*(disc+halo*flareSafe)+(vec3f(.72,.82,1.)*streak+vec3f(red,green,blue))*flareSafe)*visibleSun;}' +
    'var density:f32=0.;for(var i:i32=0;i<5;i++){var q:f32=(f32(i)+.5)*.2*pathLen;var alt:f32=q*dot(vC/max(-vC.z,.001),upAxis.xyz);density+=.2*exp(-max(0.,alt)*.095)*(1.+.18*sin(q*.12+timing.z*.08));}'+
    'var fog:f32=1.-exp(-density*pathLen*.00052*sun.w);var fogSafe:f32=fog*mix(.74,1.,rim);var mie:f32=1./(1.+distanceSun*distanceSun*14.);rgb=mix(rgb,vec3f(.66,.77,.92),fogSafe)+vec3f(1.,.84,.61)*(fogSafe*.54+light*.065)*sun.z*mie;'
}
