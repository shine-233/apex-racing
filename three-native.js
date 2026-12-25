// The r170 WebGPU distribution embeds a second copy of the Three core. Use
// the same source modules as the WebGL entry and keep its PMREM separate.
export * from 'three'
export * from 'three/src/materials/nodes/NodeMaterials.js'
import Renderer from 'three/src/renderers/common/Renderer.js'
import WebGPUBackend from 'three/src/renderers/webgpu/WebGPUBackend.js'
import StandardNodeLibrary from 'three/src/renderers/webgpu/nodes/StandardNodeLibrary.js'
export {default as PMREMGenerator} from 'three/src/renderers/common/extras/PMREMGenerator.js'
export * from 'three/src/nodes/Nodes.js'
export * from 'three/src/nodes/TSL.js'

// Match r170's native path. APEX recovers on its original canvas using the
// WebGLRenderer from Three.js, so the alternate node-based WebGLBackend and
// GLSL node compiler would never be used by this WebGPU-only candidate.
export class WebGPURenderer extends Renderer{
  constructor(parameters={}){
    super(new WebGPUBackend(parameters),parameters)
    this.library=new StandardNodeLibrary()
    this.isWebGPURenderer=true
  }
}
