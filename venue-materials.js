import {BufferAttribute,InstancedBufferAttribute} from 'three'

export function instanceTint(mesh){
  if(!mesh.instanceColor){
    const count=mesh.instanceMatrix.count
    mesh.instanceColor=new InstancedBufferAttribute(new Float32Array(count*3).fill(1),3)
  }
  return mesh
}

// Standard multiplies diffuse, vertex and instance colours. Supply identity
// factors for the missing inputs so a fence, drain or lamp does not require
// four complete PBR programs. Only use this on solid untextured fittings.
export function solidFitting(mesh){
  const {geometry,material}=mesh
  function addWhiteVertices(shape){
    if(!shape||shape.attributes.color)return
    const count=shape.attributes.position.count
    shape.setAttribute('color',new BufferAttribute(new Float32Array(count*3).fill(1),3))
  }
  addWhiteVertices(geometry)
  addWhiteVertices(geometry.userData.pitTyre)
  addWhiteVertices(geometry.userData.bleacher)
  material.vertexColors=true
  return instanceTint(mesh)
}

// A numbered stand uses an atlas, while a precast panel uses its measured
// face dimensions. Both are static Lambert surfaces with the same inputs.
export function panelCoordinates(material,rows=0){
  material.userData.staticPositions=true
  material.customProgramCacheKey=()=> 'venue-panels-v1'
  material.onBeforeCompile=shader=>{
    shader.uniforms.sectionRows={value:rows}
    shader.vertexShader='uniform float sectionRows;\n'+shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
      #ifdef USE_INSTANCING
        if(sectionRows>0.0){
          vMapUv.y=1.0-(float(gl_InstanceID)+mix(0.975,0.025,vMapUv.y))/sectionRows;
        }else{
          vec3 panelSize=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
          vec2 slabFace=abs(normal.x)>.5?panelSize.zy:abs(normal.y)>.5?panelSize.xz:panelSize.xy;
          vMapUv=uv*slabFace/vec2(3.6,1.8);
        }
      #endif`)
  }
  return material
}

// The dry garage apron is the only bumped sheet with two atlas rows. Keep
// the same shader and normal calculation as the canopies and tyre stacks.
// Rain retains its separate roughness texture, ripples and light reflections.
export function sheetCoordinates(material,crosswalk=false){
  material.userData.staticPositions=true
  const previous=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>key+'-venue-sheet-v1'
  material.onBeforeCompile=function(shader,renderer){
    previous.call(this,shader,renderer)
    shader.uniforms.apronCrosswalk={value:crosswalk}
    shader.vertexShader='uniform bool apronCrosswalk;\n'+shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
      #ifdef USE_INSTANCING
        if(apronCrosswalk){
          float panelRow=gl_InstanceID==9?0.0:0.5;
          vMapUv.y=panelRow+0.5*uv.y;
          vBumpMapUv.y=vMapUv.y;
        }
      #endif`)
    // map and bumpMap are the same texture with exactly the same UVs. Keep
    // Three's forward differences and reuse the already filtered centre tap.
    if(shader.fragmentShader)shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`
      vec2 sheetRise=bumpScale*vec2(texture2D(map,vMapUv+dFdx(vMapUv)).r,
                                   texture2D(map,vMapUv+dFdy(vMapUv)).r)-bumpScale*sampledDiffuseColor.rr;
      normal=perturbNormalArb(-vViewPosition,normal,sheetRise,faceDirection);`)
  }
  return material
}

// Lit boards use the very same decal for colour and emitted radiance.
export function luminousPrint(material){
  material.userData.staticPositions=true
  material.customProgramCacheKey=()=> 'venue-print-v1'
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',
      'totalEmissiveRadiance*=sampledDiffuseColor.rgb;')
  }
  return material
}
