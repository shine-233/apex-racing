import {ACESFilmicToneMapping,BackSide,BoxGeometry,LinearFilter,Matrix3,Matrix4,Mesh,NoBlending,RepeatWrapping,ShaderMaterial,UVMapping,Vector3} from 'three'

// The 8-bit panorama already contains the sun and its cloud mask. Recover
// highlight headroom only in the visible sky. Adding this to the PMREM would
// count the directional light twice, especially on glossy body panels.
export function daylight(native){
  const f=native?'let':'float',v=native?'vec3f':'vec3',rgb=native?'let':'vec3'
  // The same disc is seen through the race camera, narrow mirrors and coarse
  // cube probes. Measure the footprint before any non-uniform control flow.
  // Broadening a subpixel disc also reduces its peak to conserve its energy.
  return `${native?'fn dayRadiance(c:vec3f,ray:vec3f,sun:vec3f)->vec3f':'vec3 dayRadiance(vec3 c,vec3 ray,vec3 sun)'}{
    ${rgb} footprint=fwidth(ray);
    ${f} white=min(c.r,c.g);
    ${f} pale=smoothstep(.41,.81,white/max(.04,c.b));
    ${f} cloud=pale*smoothstep(.20,.70,white)*smoothstep(.083,.235,ray.y);
    ${f} gap=max(0.,1.-dot(ray,sun));
    ${f} forward=1./(1.+9.*gap);
    ${rgb} sky=c*(1.+(.61+.16*forward)*cloud);
    if(gap>=.049){return sky;}
    // Chord length avoids cancellation at the 0.266 degree photosphere.
    ${rgb} delta=ray-sun;
    ${f} angle2=dot(delta,delta);
    ${f} pixel2=clamp(.36*dot(footprint,footprint),.00000001,.0144);
    ${f} radius2=.00002156+.20*pixel2;
    ${f} edge=.54*sqrt(pixel2);
    ${f} radius=sqrt(radius2);
    ${f} disc=(1.-smoothstep(radius-edge,radius+edge,sqrt(angle2)))*(.00002156/radius2);
    ${f} limb=sqrt(max(0.,1.-angle2/radius2));
    ${f} visibility=smoothstep(.29,.86,white);
    ${f} halo=(1.-smoothstep(.006,.049,gap))*(.76/(1.+1580.*gap)+.14/(1.+142.*gap));
    ${rgb} solar=${v}(1.,.925,.805)*(halo+disc*(2.6+2.4*limb));
    return sky+solar*visibility;
  }`
}

// The painter puts the disc on the local +X meridian. Both backends rotate
// the outgoing ray into that same frame before looking up the panorama.
export function localSun(angle){return new Vector3(Math.cos(angle),Math.sin(angle),0)}

const domes=new WeakMap()
// Share the exact same view (not just an image) between PMREM input and the
// daylight dome. Cloning after upload increments Three's shared Source
// version and forces a second full panorama transfer even for equal images.
export function daylightPanorama(source){
  const panorama=source.clone()
  panorama.mapping=UVMapping;panorama.wrapS=RepeatWrapping
  panorama.minFilter=LinearFilter;panorama.generateMipmaps=false;panorama.anisotropy=1
  return panorama
}
export function installDaylight(scene,source,prepared){
  if(domes.has(scene))return false
  const panorama=prepared??daylightPanorama(source)
  const frame=new Matrix3(),rotation=new Matrix4()
  const uniforms={panorama:{value:panorama},intensity:{value:scene.backgroundIntensity},
    sun:{value:localSun(source.userData.sunElevation)},frame:{value:frame}}
  // Sample level zero directly. The usual sRGB cubemap conversion disables
  // direct ACES on r170 and allocates six 1536-square faces just for the sky.
  const material=new ShaderMaterial({name:'Daylight',side:BackSide,depthWrite:false,
    depthTest:false,blending:NoBlending,uniforms,
    vertexShader:`
      uniform mat3 frame;
      varying vec3 worldRay;
      void main(){
        worldRay=frame*position;
        vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=clip.xyww;
      }`,
    fragmentShader:`
      #include <common>
      uniform sampler2D panorama;
      uniform float intensity;
      uniform vec3 sun;
      varying vec3 worldRay;
      ${daylight(false)}
      void main(){
        vec3 ray=normalize(worldRay);
        vec3 sampleSky=texture2D(panorama,equirectUv(ray)).rgb;
        gl_FragColor=vec4(dayRadiance(sampleSky,ray,sun)*intensity,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const mesh=new Mesh(new BoxGeometry(),material)
  mesh.name='Daylight';mesh.renderOrder=-1e6;mesh.layers.enableAll();mesh.frustumCulled=false
  mesh.onBeforeRender=()=>{
    frame.setFromMatrix4(rotation.makeRotationFromEuler(scene.backgroundRotation)).transpose()
    uniforms.intensity.value=scene.backgroundIntensity
  }
  domes.set(scene,mesh)
  scene.background=null;scene.add(mesh)
  function release(){
    source.removeEventListener('dispose',release)
    mesh.removeFromParent();mesh.geometry.dispose();material.dispose();panorama.dispose()
    if(scene.background===null)scene.background=source
    domes.delete(scene)
  }
  source.addEventListener('dispose',release)
  return true
}

// Standard WebGL materials blend fog after tone mapping on the default
// framebuffer. Match r170's ACES fit there. Offscreen HDR passes blend in
// linear light and get the shared output transform later.
function fit(v){return (v*(v+.0245786)-.000090537)/(v*(.983729*v+.432951)+.238081)}
export function directDayFog(scene,renderer,target,color){
  if(target||renderer.toneMapping!==ACESFilmicToneMapping||!domes.has(scene))return
  const {r,g,b}=color,k=renderer.toneMappingExposure/.6
  const x=fit(k*(.59719*r+.35458*g+.04823*b))
  const y=fit(k*(.076*r+.90834*g+.01566*b))
  const z=fit(k*(.0284*r+.13383*g+.83777*b))
  color.setRGB(1.60475*x-.53108*y-.07367*z,-.10208*x+1.10813*y-.00605*z,-.00327*x-.07276*y+1.07602*z)
}
