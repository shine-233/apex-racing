// Optical finish for the existing headlight and stop-lamp emitters. Keep
// the base colour available to light pools, off-screen rays and replays.
// The signed inverse length also excludes cabin lights and painted badges
// which some models batch with the same unlit material.
export function lampShader(native=false){
  const scalar=native?'let':'float',vector=native?'let':'vec3',rgb=native?'vec3f':'vec3'
  const signature=native?
    'fn roadLampLens(light:vec3f, drive:f32, depth:f32, span:f32, eye:vec3f, axis:vec3f, up:vec3f) -> vec3f':
    'vec3 roadLampLens(vec3 light, float drive, float depth, float span, vec3 eye, vec3 axis, vec3 up)'
  return `${signature} {
  // Both sides of a curved reflector use the same optical axis. A few
  // degenerate end caps carry zero normals, so guard the normalization.
  ${vector} n=axis/sqrt(max(0.00001,dot(axis,axis)));
  ${scalar} facing=clamp(abs(dot(eye,n)),0.0,1.0);
  ${scalar} horizon=dot(reflect(-eye,n),up);
  ${scalar} sky=smoothstep(-0.18,0.45,horizon);
  ${scalar} band=1.0-smoothstep(0.02,0.24,abs(horizon-0.28));
  ${scalar} edge=1.0-facing;
  ${scalar} fresnel=0.042+0.26*edge*edge*edge*edge*edge;
  // Recover the optical state from the unattenuated linear red channel.
  // Running lights and brakes have separate ranges. Damage is already in
  // light and must attenuate both the emission and the outer lens.
  ${scalar} rear=step(0.0,span);
  ${scalar} dim=mix(0.246201,0.456411,rear);
  ${scalar} bright=mix(0.896269,0.783538,rear);
  ${scalar} power=clamp((drive-dim)/(bright-dim),0.0,1.0);
  ${scalar} brake=rear*smoothstep(0.79,1.0,drive);
  ${scalar} focus=facing*facing;
  ${scalar} cavity=mix(0.26,0.135,rear)+0.145*focus+0.12*sky;
  ${scalar} beam=mix(0.76,0.68,rear)+0.45*focus+brake*(0.49+0.25*focus);
  ${scalar} transmission=mix(cavity,beam,power);
  ${scalar} intact=clamp(light.r/max(0.001,drive),0.0,1.0);
  ${scalar} coat=fresnel*(0.045+0.62*sky+1.23*band)*intact;
  ${vector} lit=light*transmission+${rgb}(0.73,0.84,1.0)*coat;
  return mix(light,lit,smoothstep(0.29,0.36,depth*span));
}`
}

const optics=lampShader()
function lensProgram(){return 'road-lamp-lens-1'}
function compileLens(shader){
  shader.uniforms.lampSpan={value:this.userData.lampOptics}
  const inputs='varying vec4 lampAxis; varying vec3 lampEye;\n'
  shader.vertexShader=inputs+shader.vertexShader.replace('#include <project_vertex>',
    '#include <project_vertex>\n lampAxis=vec4(normalMatrix*normal,position.z); lampEye=-mvPosition.xyz;')
  // Damage layers insert their attenuation immediately after color_fragment.
  shader.fragmentShader=inputs+'uniform float lampSpan;\n'+optics+'\n'+shader.fragmentShader.replace('#include <color_fragment>',
    '#include <color_fragment>\n diffuseColor.rgb=roadLampLens(diffuseColor.rgb,diffuse.r,lampAxis.w,lampSpan,normalize(lampEye),lampAxis.xyz,viewMatrix[1].xyz);')
}

export function lampFinish(material,span){
  material.userData.lampOptics=span
  material.customProgramCacheKey=lensProgram
  material.onBeforeCompile=compileLens
}
