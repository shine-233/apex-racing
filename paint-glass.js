import {waterIOR} from './paint-optics.js'

// A window is one double-sided sheet in the model. Resolve both interfaces
// analytically so each pane still needs only one draw and one reflection ray.
export const glassIOR=1.52
export const glassF0=((glassIOR-1)/(glassIOR+1))**2
const pass0=(1-glassF0)**2

function windowOptics(native){
  const f=native?'let':'float',v=native?'let':'vec2'
  const xy=native?'vec2f':'vec2',xyz=native?'vec3f':'vec3',rgba=native?'vec4f':'vec4'
  const face=native?'fn paneBoundary(a:f32,b:f32,eta:f32)->vec2f':'vec2 paneBoundary(float a,float b,float eta)'
  const header=native?'fn carLaminate(cosine:f32,alpha0:f32,mist:f32,wet:f32,axis:vec3f,point:vec3f)->vec4f':
    'vec4 carLaminate(float cosine,float alpha0,float mist,float wet,vec3 axis,vec3 point)'
  return `
  ${face}{
    ${v} ray=${xy}(a,b);
    ${v} other=eta*ray.yx;
    ${v} amplitude=(ray-other)/(ray+other);
    return amplitude*amplitude;
  }
  ${header}{
    // Invert normal-incidence slab transmission to recover one pass
    // through the laminate. Preserve the artist's original head-on tint.
    ${f} head=clamp(1.-alpha0,0.,${(1-glassF0)/(1+glassF0)});
    ${f} attenuation=min(1.,2.*head/(${pass0}+sqrt(${pass0*pass0}+${4*glassF0*glassF0}*head*head)));
    ${f} sinSq=1.-cosine*cosine;
    ${f} path=${native?'inverseSqrt':'inversesqrt'}(1.-sinSq*${1/(glassIOR*glassIOR)});
    ${f} medium=pow(attenuation,path)*exp(-.225*mist*path);
    // Opposite grid halves may have opposite winding. Orient the eye-facing
    // normal relative to a point inside the cabin to identify the far pane.
    ${f} facing=dot(axis,point-${xyz}(0.,.48,.14));
    ${f} outside=smoothstep(-.09,.11,facing);
    ${f} exposure=mix(.105,1.,outside);
    ${v} dry=paneBoundary(cosine*path,1.,${glassIOR});
    ${native?'var':'vec2'} outer=dry;
    if(wet>0.){
      // Only the face exposed to rain acquires a water layer. Resolve its
      // two boundaries before summing the longer paths inside the window.
      ${f} waterCos=sqrt(1.-sinSq*${1/(waterIOR*waterIOR)});
      ${v} air=paneBoundary(cosine,waterCos,${waterIOR});
      ${v} lower=paneBoundary(waterCos*path,1.,${glassIOR/waterIOR});
      ${v} openAir=${xy}(1.)-air;
      ${v} coated=air+openAir*openAir*lower/(${xy}(1.)-air*lower);
      outer=mix(dry,coated,wet);
    }
    // Sum the incoherent round trips of each polarization independently.
    // At grazing incidence the numerator goes to zero before the denominator.
    ${v} first=mix(dry,outer,outside);
    ${v} last=mix(outer,dry,outside);
    ${v} leg=(${xy}(1.)-first)*medium;
    ${v} trips=leg/max(${xy}(.00001),${xy}(1.)-first*last*(medium*medium));
    ${v} panePass=trips*(${xy}(1.)-last);
    ${v} returned=first+leg*last*trips;
    ${f} transmitted=.5*(panePass.x+panePass.y);
    ${f} reflected=.5*(returned.x+returned.y);
    // Transfer the slab return into Three's existing GGX lobe, which uses
    // the Epic Schlick fit. Keep the reflection probe's HDR scale unchanged.
    ${f} single=mix(${glassF0},1.,exp2((-5.55473*cosine-6.98316)*cosine));
    return ${rgba}(1.-transmitted,reflected/single,exposure,path);
  }`
}

export const glassGLSL=windowOptics(false),glassWGSL=windowOptics(true)
