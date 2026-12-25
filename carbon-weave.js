// Project in body coordinates so merged geometry can discard its UVs.
// The native renderer uses the same material flag for its WGSL implementation.
export function carbonWeave(material){
  material.carbonWeave=true
  material.customProgramCacheKey=()=> 'diagonal-twill'
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 fiberUV;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vec2 sheet=vec2(position.x+position.y*0.67,position.z+position.y*0.72);
      fiberUV=mat2(0.866,-0.5,0.5,0.866)*sheet*330.;`)
    shader.fragmentShader='varying vec2 fiberUV;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      vec2 footprint=fwidth(fiberUV);
      float proximity=1.-smoothstep(.23,.85,max(footprint.x,footprint.y));
      vec2 strand=fract(fiberUV);
      float wrapDir=step(2.,mod(floor(fiberUV.x)-floor(fiberUV.y),4.));
      float across=mix(strand.x,strand.y,wrapDir);
      float twill=sin(3.14159*across)*(.56+.33*wrapDir)-.44;
      diffuseColor.rgb*=1.+twill*proximity;`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor-=twill*proximity*.133;`)
  }
}
