import * as T from 'three'
import {NodeMaterial} from 'three/webgpu'
import {positionGeometry,renderOutput,screenUV,texture,uniform,sampler,vec4,wgslFn} from 'three/tsl'
import {translateKernel} from './race-optics-shaders.js'

export function materialFor(renderer,name,inputs,body,mapping){
  const native=renderer.isWebGPURenderer
  const args=[screenUV],decl=['p:vec2f'],uniforms={}
  for(const [key,value] of Object.entries(inputs)){
    const depth=value.isDepthTexture
    const type=depth?'texture_depth_2d':value.isTexture?'texture_2d<f32>':value.isMatrix4?'mat4x4f':value.isVector4?'vec4f':'vec2f'
    if(native){
      const node=value.isTexture?texture(value,screenUV):uniform(value)
      decl.push(key+':'+type);args.push(node)
      if(value.isTexture&&!depth){decl.push(key+'Filter:sampler');args.push(sampler(node))}
    }else{
      decl.push('uniform '+(value.isTexture?'sampler2D':type==='mat4x4f'?'mat4':type.slice(0,-1))+' '+key+';')
      uniforms[key]={value}
    }
  }
  let material
  if(native){
    const code=translateKernel(body,true)
    const fn=wgslFn('fn race'+name+'('+decl.join(',')+')->vec4f{'+code+'}')
    const result=fn(...args)
    material=new NodeMaterial()
    material.vertexNode=vec4(positionGeometry,1)
    material.fragmentNode=mapping?renderOutput(result,mapping,renderer.outputColorSpace):result
  }else{
    const code=translateKernel(body,false)
    material=new T.ShaderMaterial({uniforms,
      vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position,1.);}',
      fragmentShader:'varying vec2 vUv;\n'+decl.slice(1).join('\n')+'\nvec4 optics(vec2 p){'+code+'}\nvoid main(){gl_FragColor=optics(vUv);\n'+(mapping?'#include <tonemapping_fragment>\n#include <colorspace_fragment>\n':'')+'}'})
  }
  material.name='Race '+name
  material.toneMapped=!!mapping&&!native
  material.fog=material.depthWrite=material.depthTest=false
  return material
}
