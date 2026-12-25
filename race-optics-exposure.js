import {opticsLowLight,opticsWetness,opticsWiperPhase} from './race-optics-weather.js'

export const exposureMeter=Object.freeze({
  columns:15,rows:9,
  minLog:-6.8,maxLog:2.5,referenceLog:-1.88,
  lowEv:-.82,highEv:2.2,
  highlightThreshold:.75,shadowThreshold:2.2,
  brighten:1.28,darken:3.6,deadband:.035
})

// Wet roads and an active windshield film create short lived highlights.
// Return a stable visibility weight so the reducer can discount those glints
// without coupling exposure to the cockpit rain implementation.
export function exposureVisibility(settings,sim){
  if(!settings?.wet)return 1
  return 1-.48*opticsWetness(sim)-.08*opticsWiperPhase(sim)
}

export function exposureContext(settings,sim){
  return {visibility:exposureVisibility(settings,sim),adaptation:opticsLowLight(settings,sim)?1.35:1}
}

const {columns,rows,minLog,maxLog,referenceLog,lowEv,highEv,highlightThreshold,shadowThreshold,brighten,darken,deadband}=exposureMeter
const f=x=>Number.isInteger(x)?x+'.':String(x)

// The meter samples a broad horizontal region centered just below the
// horizon. Suppress the sky and extreme foreground on both backends.
export function meterSamples(native,luminance){
  const y=native?'p.y':'1.-p.y'
  return 'var top:f32='+y+';var q:vec2f=vec2f(.035,.10)+vec2f(p.x,top)*vec2f(.93,.83);'+
    (native?'':'q.y=1.-q.y;')+
    'var cell:vec2f=vec2f('+f(.93/columns)+','+f(.83/rows)+');var e:f32=0.;'+
    'for(var i:i32=0;i<4;i++){var tap:vec2f=q+(vec2f(f32(i%2),f32(i/2))-vec2f(.5))*cell*.54;'+
    'var yTap:f32=dot(READ(frameTex,tap,0.).rgb,'+luminance+');e+=log2(clamp(yTap,exp2('+f(minLog)+'),exp2('+f(maxLog)+')));}' +
    'var xWeight:f32=1.-.73*smoothstep(.10,.50,abs(q.x-.5));'+
    'var yWeight:f32=.17+.83*(1.-smoothstep(.12,.46,abs(top-.58)));return vec4f(.25*e,xWeight*yWeight,0.,1.);'
}

// Two reductions use the same tiny texture. The first finds the weighted
// log average. The second discounts small regions of intense glare and very
// deep shadows. A scene-wide brightness shift still moves both estimates.
export const meterResolve=
  'var visibility:f32=1.;var adaptation:f32=1.;if(timing.z>.001){visibility=clamp(timing.z,.38,1.);}if(timing.w>.001){adaptation=clamp(timing.w,.72,1.5);}var sum:f32=0.;var area:f32=0.;'+windowLoop('sum+=s.x*s.y;area+=s.y;')+
  'var first:f32=sum/max(.001,area);sum=0.;area=0.;'+windowLoop(
    'var evDelta:f32=s.x-first;var guard:f32=1./(1.+pow(max(0.,evDelta-'+f(highlightThreshold)+'),2.)*(4.8+2.4*(1.-visibility))+pow(max(0.,-evDelta-'+f(shadowThreshold)+'),2.)*.68);'+
    'sum+=s.x*s.y*guard;area+=s.y*guard;')+
  'var targetEv:f32=clamp('+f(referenceLog)+'-sum/max(.001,area),'+f(lowEv)+','+f(highEv)+');'+
  'if(timing.x<.5){return vec4f(targetEv,targetEv,0.,1.);}'+
  'var lastEv:f32=READ(lastMeter,p,0.).r;var d:f32=targetEv-lastEv;var rate:f32='+f(brighten)+'*(.72+.28*visibility)*adaptation;'+
  'if(d<0.){rate='+f(darken)+'*(.9+.1*visibility);}var change:f32=sign(d)*max(0.,abs(d)-'+f(deadband)+');'+
  'return vec4f(lastEv+change*(1.-exp(-rate*timing.y)),targetEv,0.,1.);'

function windowLoop(body){
  return 'for(var y:i32=0;y<'+rows+';y++){for(var x:i32=0;x<'+columns+';x++){'+
    'var spot:vec2f=(vec2f(f32(x),f32(y))+vec2f(.5))/vec2f('+f(columns)+','+f(rows)+');'+
    'var s:vec2f=READ(meterTex,spot,0.).xy;'+body+'}}'
}
