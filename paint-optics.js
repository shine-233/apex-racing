// The binder, oxide-coated mica and water indices are shared by both renderers.
export const binderIOR=1.51,plateletIOR=1.91,waterIOR=1.333
export const interfaceF0=((plateletIOR-binderIOR)/(plateletIOR+binderIOR))**2
export const waterF0=((waterIOR-1)/(waterIOR+1))**2
export const submergedF0=((binderIOR-waterIOR)/(binderIOR+waterIOR))**2
export const wetF0=waterF0+(1-waterF0)**2*submergedF0/(1-waterF0*submergedF0)
// Projected mean square slope of a random field of unresolved beads.
export const beadVariance=.00015
// A flowing core fills microgrooves, without sharpening the geometric AA term.
export const runoffSmoothing=.48

// Representative RGB wavelengths and phase sensitivity of a mica platelet
// per nanometre of titanium oxide. Both backends integrate a distribution
// of film thicknesses instead of picking one colour for every platelet.
export const oxidePhase=[635,535,460].map(wavelength=>4*Math.PI*plateletIOR/wavelength)
export const oxideStdNm=14
export const peelWetFill=.62
// A wet particle only carries a partial top film. Exposed grains reflect
// against air, submerged grains against water below that same film.
export const wetGrainShare=.43,wetGrainRoughness=.184
export const grainF0Loss=wetGrainShare*(.04-submergedF0)

// Keep the flake distribution when individual flakes fall below a pixel.
// This slope fit broadens the tinted lobe by at most .060 at the factory
// metal fraction. The narrow, colourless outer reflection is independent.
export const flakeSpread=.127

// Three's final clearcoat mix accounts for energy lost on the way out.
// The diffuse base and metal flakes also see the incoming light through
// the lacquer. The cosine-weighted integral of (1 - N.L)^5 is 1/21.
export const hemisphereTail=1/21
const varnishDirect=`
  #include <lights_physical_pars_fragment>
  #ifdef USE_CLEARCOAT
    // The existing wet shader expresses outgoing Fresnel through a change
    // of coat strength. Undo that ratio on entry before evaluating the sun
    // or the sky. Otherwise a moving camera changes the incident energy.
    vec2 varnishEntry=vec2(.04,.96);
    void wetVarnishEntry(float moisture,float ratio){
      float head=mix(.04,${wetF0},moisture);
      varnishEntry=vec2(head,1.-head)/ratio;
    }
    float varnishTransmission(float cosine,float strength){
      float g=1.-cosine,g2=g*g;
      return clamp(1.-strength*(varnishEntry.x+varnishEntry.y*g2*g2*g),0.,1.);
    }
    void lightThroughVarnish(const in IncidentLight lamp,const in vec3 point,const in vec3 n,
        const in vec3 viewDir,const in vec3 coatAxis,const in PhysicalMaterial surface,
        inout ReflectedLight result){
      // The built-in function accumulates the outer highlight separately.
      // Isolate this lamp so its incidence cannot attenuate earlier lights.
      ReflectedLight base=ReflectedLight(vec3(0.),vec3(0.),vec3(0.),vec3(0.));
      RE_Direct_Physical(lamp,point,n,viewDir,coatAxis,surface,base);
      float admitted=varnishTransmission(clamp(dot(coatAxis,lamp.direction),0.,1.),surface.clearcoat);
      result.directDiffuse+=base.directDiffuse*admitted;
      result.directSpecular+=base.directSpecular*admitted;
    }
    #undef RE_Direct
    #define RE_Direct lightThroughVarnish
  #endif`
const varnishIndirect=`
  #include <aomap_fragment>
  #ifdef USE_CLEARCOAT
    // A broad substrate integrates more of the hemisphere. At low roughness
    // the incoming angle tends to the reflection angle about the base normal.
    vec3 coatRay=reflect(-geometryViewDir,geometryNormal);
    float coatIncidence=clamp(dot(geometryClearcoatNormal,coatRay),0.,1.);
    float coatMean=1.-(varnishEntry.x+varnishEntry.y*${hemisphereTail})*material.clearcoat;
    float coatBeam=varnishTransmission(coatIncidence,material.clearcoat);
    reflectedLight.indirectDiffuse*=coatMean;
    reflectedLight.indirectSpecular*=mix(coatBeam,coatMean,material.roughness*material.roughness);
  #endif`

export function lightVarnish(shader){
  shader.fragmentShader=shader.fragmentShader
    .replace('#include <lights_physical_pars_fragment>',varnishDirect)
    .replace('#include <aomap_fragment>',varnishIndirect)
}

// Evaluate both polarizations through air, water and binder. The film is
// thick on an optical scale, so internal bounces add in intensity. Reuse
// the cosine in the binder already needed for the pigment path length.
function filmReturn(native){
  const f=native?'let':'float',v=native?'let':'vec2',xy=native?'vec2f':'vec2'
  const signature=native?'fn paintFilmReturn(cosine:f32,inside:f32,dry:f32,amount:f32)->f32':
    'float paintFilmReturn(float cosine,float inside,float dry,float amount)'
  return `${signature}{
    if(amount<=0.){return dry;}
    ${f} waterCos=sqrt(1.-(1.-cosine*cosine)*${1/(waterIOR*waterIOR)});
    ${v} upper=${xy}(cosine,waterCos);
    ${v} first=${waterIOR}*upper.yx;
    ${v} lower=${xy}(waterCos,inside);
    ${v} second=${binderIOR/waterIOR}*lower.yx;
    ${v} a=(upper-first)/(upper+first);
    ${v} b=(lower-second)/(lower+second);
    ${v} surface=a*a;
    ${v} base=b*b;
    ${v} through=1.-surface;
    ${v} total=surface+through*through*base/(1.-surface*base);
    // Three caps clearcoat at one. Use the same cap for light reaching
    // the pigment, including angles where Schlick undershoots the film.
    return mix(dry,min(dry,.5*(total.x+total.y)),amount);
  }`
}

function micaReturn(native){
  const f=native?'let':'float',v=native?'let':'vec3',xyz=native?'vec3f':'vec3'
  const signature=native?'fn paintMica(cosine:f32,swatch:vec3f,metal:f32,rough:f32,strength:f32)->vec3f':
    'vec3 paintMica(float cosine,vec3 swatch,float metal,float rough,float strength)'
  return `${signature}{
    if(strength<=.00001||rough>=.48){return ${xyz}(strength);}
    // Keep the coating thickness tied to factory pigment, independent of
    // local scuffs, flake normals, and the camera-facing base tint.
    ${f} thicknessNm=242.+17.*(swatch.r-swatch.b)+24.*metal;
    ${f} sineSq=(1.-cosine*cosine)*${1/(plateletIOR*plateletIOR)};
    ${f} beam=sqrt(1.-sineSq);
    ${v} wave=${xyz}(${oxidePhase.join(',')});
    // Average cos(k*t*cos(theta)) over thickness and projected tilt.
    // The GGX slope scale rough^2 adds phase spread at oblique incidence.
    ${f} tilt=thicknessNm*rough*rough;
    ${f} variance=${(oxideStdNm**2).toFixed(1)}*(1.-sineSq)+.5*tilt*tilt*sineSq;
    ${v} spectrum=cos(wave*(thicknessNm*beam))*exp((-.5*variance)*wave*wave);
    ${v} chroma=spectrum-dot(spectrum,${xyz}(.2126,.7152,.0722));
    ${f} coherence=.64*(1.-smoothstep(.16,.48,rough));
    return max(${xyz}(0.),1.+chroma*coherence)*strength;
  }`
}

export const filmReturnWGSL=filmReturn(true),micaReturnWGSL=micaReturn(true)

export const varnishUniforms=`
  uniform vec4 paintSize,paintEarth,paintDust,paintRubber;
  ${filmReturn(false)}
  ${micaReturn(false)}
  float paintFresnel(float cosine,float f0){
    float g=1.-cosine,g2=g*g;
    return f0+(1.-f0)*g2*g2*g;
  }
  float paintRefracted(float cosine,float indexOfRefraction){
    return sqrt(1.-(1.-cosine*cosine)/(indexOfRefraction*indexOfRefraction));
  }
`

// The scuff pass runs immediately after lights_physical_fragment. Compare
// remaining clearcoat to the factory setting. A sound .64 solid lacquer
// must retain its optics while a bare chip can carry up to .62 in water.
export const varnishLayers=`
  {
    float covered=smoothstep(.63,.97,material.clearcoat);
    if(clearcoat<.97){
      float limit=max(.63*clearcoat,.62*finishWet);
      covered=smoothstep(limit,max(limit+.015,.97*clearcoat),material.clearcoat);
    }
    covered*=1.-smoothstep(.34,.66,roughnessFactor);
    float polished=1.-smoothstep(.17,.43,material.clearcoatRoughness-geometryRoughness);
    vec3 coatView=isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition);
    float cosine=clamp(abs(dot(clearcoatNormal,coatView)),0.,1.);
    float inside=paintRefracted(cosine,${binderIOR});
    float dry=paintFresnel(cosine,.04);
    float reflection=dry;
    float moisture=0.;
    vec4 runoff=vec4(0.);
    if(finishWet>0.){
      moisture=clamp(mix(finishWet,1.,panelWash),0.,1.)*smoothstep(-.6,.23,panelAxis.y);
      runoff=paintRunoff(finishPoint,panelAxis,finishSpan,moisture,studioPaint);
      reflection=paintFilmReturn(cosine,inside,dry,moisture*covered);
      material.clearcoat*=reflection/dry;
      wetVarnishEntry(moisture*covered,reflection/dry);
    }
    // Keep film thickness fixed as the viewing direction and sunlight change.
    vec3 swatch=clamp(diffuse,0.,1.);
    // Beer-Lambert attenuation relative to the calibrated head-on pigment.
    // The constant term keeps the optical depth finite on black paint.
    float density=covered*(1./inside-1.);
    vec3 absorption=pow(.56+.44*swatch,vec3(density));
    float bright=max(swatch.r,max(swatch.g,swatch.b));
    float neutral=min(swatch.r,min(swatch.g,swatch.b));
    float retention=.31+.46*smoothstep(.006,.46,bright)+.23*smoothstep(.33,.82,neutral);
    float fraction=covered*polished*smoothstep(.08,.53,metalnessFactor)*(1.-reflection)*retention;
    vec3 pearl=vec3(paintFresnel(inside,${interfaceF0})*fraction*(1.-.21*moisture*covered));
    #ifndef USE_IRIDESCENCE
      pearl=paintMica(cosine,swatch,metalness,roughnessFactor,pearl.x);
    #endif
    // Mica intercepts both components of the underlying BRDF. Only the
    // metallic share of F0 is coloured by the absorbing binder.
    material.diffuseColor*=absorption*(1.-pearl);
    vec3 substrate=material.specularColor+metalnessFactor*diffuseColor.rgb*(absorption-1.);
    material.specularColor=clamp(substrate*(1.-pearl)+pearl,0.,1.);
    vec4 sediment=paintSediment(finishPoint,finishSpan,paintSize,paintEarth,paintDust,paintRubber,studioPaint,runoff.w);
    if(sediment.a>0.){
      // Dirt sits above the coating. Mix dielectric F0 and the diffuse return
      // separately to avoid adding a metallic highlight to dark rubber.
      material.diffuseColor=mix(material.diffuseColor,sediment.rgb*(1.-.33*moisture),sediment.a);
      material.specularColor=mix(material.specularColor,vec3(.04-${grainF0Loss}*moisture),sediment.a);
      material.roughness=mix(material.roughness,min(1.,.74-.37*moisture+geometryRoughness),sediment.a);
      material.clearcoat*=1.-sediment.a*(1.-${wetGrainShare}*moisture);
      float granular=min(1.,${wetGrainRoughness}+geometryRoughness);
      material.clearcoatRoughness=mix(material.clearcoatRoughness,max(granular,material.clearcoatRoughness),sediment.a*moisture);
    }
    float relief=covered*polished*(1.-${peelWetFill}*moisture)*(1.-sediment.a);
    vec4 peel=paintPeel(finishPoint,finishSpan);
    float microRoughness=max(.0525,material.clearcoatRoughness-geometryRoughness);
    material.clearcoatRoughness=min(1.,filteredFinish(microRoughness,peel.w*relief*relief)+geometryRoughness);
    if(finishSpan<.014||runoff.w>0.){
      vec4 marks=paintHairlines(finishPoint,finishSpan)*(covered*(1.-.86*moisture)*(1.-sediment.a));
      clearcoatNormal=finishNormal(clearcoatNormal,peel.xyz*relief+marks.xyz+runoff.xyz*covered);
      material.clearcoatRoughness-=max(0.,material.clearcoatRoughness-.0525-geometryRoughness)*(${runoffSmoothing}*covered*runoff.w);
      float scored=min(1.,.34+geometryRoughness);
      material.clearcoatRoughness=mix(material.clearcoatRoughness,max(scored,material.clearcoatRoughness),marks.w);
    }
  }`
