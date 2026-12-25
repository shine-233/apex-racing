// The projected length of a march interval [t,t+s] is
//   |(R.xy * P.w - P.xy * R.w) * viewport/2| * s / (w(t) * w(t+s)).
// With s = s0 + (t-bias) * growth, this is bounded by the same expression
// using w(t)^2 for receding rays. Its maximum occurs at t = P.w/R.w -
// 2*(s0/growth-bias) or at an endpoint. A stride cap can only reduce it.
// Estimate that maximum once, without a logarithm, per-ray texture loads,
// or changing the four-lane march. Increase sampling only when thin distant
// lights, fence posts and tyres would fit between adjacent projections.
export const driveStrideGLSL=`
    float wetSampling(vec4 p,vec4 r,vec2 dims,float bias,float stride,float pressure){
      if(pressure>=1.||r.w<=.05)return 0.;
      float t=clamp(p.w/r.w-2.*(stride/.184-bias),bias,58.);
      float w=max(.01,p.w+t*r.w);
      vec2 pixels=.5*dims*abs(r.xy*p.w-p.xy*r.w);
      float span=max(pixels.x,pixels.y)*(stride+.184*(t-bias))/(w*w);
      return smoothstep(2.25,10.,span)*smoothstep(.05,.26,r.w)*(1.-pressure);
    }
`

export const driveStrideWGSL=`
fn wetSampling(p:vec4f,r:vec4f,dims:vec2f,bias:f32,stride:f32,pressure:f32)->f32{
  if(pressure>=1. || r.w<=.05){return 0.;}
  let t=clamp(p.w/r.w-2.*(stride/.184-bias),bias,58.);
  let w=max(.01,p.w+t*r.w);
  let pixels=.5*dims*abs(r.xy*p.w-p.xy*r.w);
  let span=max(pixels.x,pixels.y)*(stride+.184*(t-bias))/(w*w);
  return smoothstep(2.25,10.,span)*smoothstep(.05,.26,r.w)*(1.-pressure);
}
`
