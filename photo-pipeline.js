import * as T from 'three'
import {NodeMaterial} from 'three/webgpu'
import {positionGeometry,renderOutput,screenUV,texture,uniform,vec2,vec3,vec4} from 'three/tsl'
import {CopyShader} from 'three/addons/shaders/CopyShader.js'

// Both backends receive the same linear HDR scene, including the wet road
// resolve. All passes share one fullscreen triangle and one screen camera.
const luminance=[.2126,.7152,.0722]
const blurTaps=[[0,.227027],[1.384615,.316216],[-1.384615,.316216],[3.230769,.070270],[-3.230769,.070270]]
const sizes=[1,2,4,8]
const jitter={
  1:[[0,0]],2:[[4,4],[-4,-4]],4:[[-2,-6],[6,-2],[-6,2],[2,6]],
  8:[[1,-3],[-1,3],[5,1],[-3,-5],[-5,5],[-7,-1],[3,7],[7,-7]]
}

function screen(){
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,2)
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute([0,0,2,0,0,2],2))
  const triangle=new T.Mesh(geometry,null)
  triangle.frustumCulled=false
  scene.add(triangle)
  return {scene,camera,geometry,triangle}
}

function shaders(renderer,source,accumulated,bright,horizontal,vertical){
  const native=renderer.isWebGPURenderer
  const materials=new Map()
  const grade=new T.Vector4(),lens=new T.Vector4(),imageSize=new T.Vector2(),balance=new T.Vector3()
  const weight=uniform(1)
  const uGrade=uniform(grade),uLens=uniform(lens),uSize=uniform(imageSize),uBalance=uniform(balance)
  const uniforms={weight,grade:{value:grade},lens:{value:lens},imageSize:{value:imageSize},balance:{value:balance}}
  function shader(key,create){
    let material=materials.get(key)
    if(!material){
      material=create()
      material.name='Photo '+key
      material.depthTest=material.depthWrite=material.fog=false
      material.toneMapped=false
      materials.set(key,material)
    }
    return material
  }
  function gpu(fragment){
    const material=new NodeMaterial()
    material.vertexNode=vec4(positionGeometry,1)
    material.fragmentNode=fragment
    return material
  }
  function gl(input,fragment,extras={}){
    return new T.ShaderMaterial({
      uniforms:{...uniforms,tDiffuse:{value:input},...extras},
      vertexShader:CopyShader.vertexShader,
      fragmentShader:'varying vec2 vUv; uniform sampler2D tDiffuse; uniform vec4 grade,lens; uniform vec2 imageSize; uniform vec3 balance;\n'+fragment
    })
  }
  const accumulate=shader('accumulate',()=>{
    const material=native?gpu(vec4(texture(source.texture,screenUV).rgb.mul(weight),1)):
      gl(source.texture,'uniform float weight; void main(){gl_FragColor=vec4(texture2D(tDiffuse,vUv).rgb*weight,1.);}')
    material.transparent=true
    material.blending=T.CustomBlending
    material.blendSrc=T.OneFactor
    material.blendDst=T.OneFactor
    material.blendSrcAlpha=T.OneFactor
    material.blendDstAlpha=T.ZeroFactor
    return material
  })
  function threshold(input){
    return shader('highlight-'+input.texture.id,()=>{
      if(native){
        const rgb=texture(input.texture,screenUV).rgb.max(0)
        const intensity=rgb.dot(vec3(...luminance))
        const excess=intensity.sub(uLens.x).add(.24).max(0)
        const knee=excess.mul(excess).div(excess.add(.48))
        return gpu(vec4(rgb.mul(knee.div(intensity.max(.001)).saturate()),1))
      }
      return gl(input.texture,[
        'void main(){vec3 rgb=max(texture2D(tDiffuse,vUv).rgb,vec3(0.));',
        'float intensity=dot(rgb,vec3(.2126,.7152,.0722));',
        'float excess=max(0.,intensity-lens.x+.24);',
        'float knee=excess*excess/(excess+.48);',
        'gl_FragColor=vec4(rgb*clamp(knee/max(.001,intensity),0.,1.),1.);}'
      ].join('\n'))
    })
  }
  function blur(input,axis){
    return shader('blur-'+axis,()=>{
      if(native){
        const step=axis==='x'?vec2(uLens.y,0):vec2(0,uLens.z)
        let sum=vec3(0)
        for(const [offset,w] of blurTaps)sum=sum.add(texture(input.texture,screenUV.add(step.mul(offset))).rgb.mul(w))
        return gpu(vec4(sum,1))
      }
      const step=axis==='x'?'vec2(lens.y,0.)':'vec2(0.,lens.z)'
      const terms=blurTaps.map(([offset,w])=>'texture2D(tDiffuse,vUv+delta*('+offset.toFixed(6)+')).rgb*'+w.toFixed(6))
      return gl(input.texture,'void main(){vec2 delta='+step+';gl_FragColor=vec4('+terms.join('+')+',1.);}')
    })
  }
  function finish(input,mapping,bloom){
    return shader('output-'+input.texture.id+'-'+mapping+'-'+Number(bloom),()=>{
      if(native){
        let rgb=texture(input.texture,screenUV).rgb
        if(bloom)rgb=rgb.add(texture(vertical.texture,screenUV).rgb.mul(uGrade.y))
        const point=screenUV.mul(2).sub(1)
        const falloff=point.dot(point).smoothstep(.25,1.98).mul(uGrade.w).oneMinus()
        const linear=rgb.max(0).mul(uBalance).mul(uGrade.x).mul(falloff)
        const output=renderOutput(vec4(linear,1),mapping,renderer.outputColorSpace)
        // Interleaved gradient noise, fixed to the recorded pixel grid. This
        // keeps grain stable during ray accumulation, compare and PNG capture.
        const pixel=screenUV.mul(uSize).floor()
        const n=pixel.dot(vec2(.06711056,.00583715)).fract().mul(52.982).fract()
        const m=pixel.yx.dot(vec2(.0618034,.01421356)).fract().mul(41.017).fract()
        const noise=n.add(m).sub(1).mul(uGrade.z)
        const light=output.rgb.dot(vec3(...luminance))
        const veil=light.mul(light.oneMinus()).mul(3.2).add(.2)
        return gpu(vec4(output.rgb.add(noise.mul(veil)).saturate(),1))
      }
      const material=gl(input.texture,[
        bloom?'uniform sampler2D glow;':'',
        'void main(){vec3 rgb=texture2D(tDiffuse,vUv).rgb;',
        bloom?'rgb+=texture2D(glow,vUv).rgb*grade.y;':'',
        'vec2 p=vUv*2.-1.;float edge=1.-smoothstep(.25,1.98,dot(p,p))*grade.w;',
        'gl_FragColor=vec4(max(rgb,vec3(0.))*balance*grade.x*edge,1.);',
        '#include <tonemapping_fragment>',
        '#include <colorspace_fragment>',
        'vec2 pixel=floor(vec2(vUv.x,1.-vUv.y)*imageSize);',
        'float n=fract(fract(dot(pixel,vec2(.06711056,.00583715)))*52.982);',
        'float m=fract(fract(dot(pixel.yx,vec2(.0618034,.01421356)))*41.017);',
        'float luma=dot(gl_FragColor.rgb,vec3(.2126,.7152,.0722));',
        'gl_FragColor.rgb=clamp(gl_FragColor.rgb+(n+m-1.)*grade.z*(.2+3.2*luma*(1.-luma)),0.,1.);}'
      ].join('\n'),bloom?{glow:{value:vertical.texture}}:{})
      return material
    })
  }
  function update(options,width,height,count){
    const {ev,bloom,grain,vignette,warmth,threshold,radius}=options
    grade.set(2**ev,bloom,grain*.112,vignette*.88)
    lens.set(threshold,radius/bright.width,radius/bright.height,0)
    balance.set(1+warmth*.22,1-warmth*.027,1-warmth*.24)
    imageSize.set(width,height)
    weight.value=1/count
  }
  return {update,accumulate,threshold,finish,horizontal:blur(bright,'x'),vertical:blur(horizontal,'y'),
    dispose(){for(const material of materials.values())material.dispose();materials.clear()}}
}

// The lens samples move the entrance pupil and offset the projection so all
// rays still meet at the chosen focus plane. This works with reflections,
// transparent glass and foreground occluders, including without a depth map.
function sampleCamera(camera,pose,options,width,height,index,count){
  const pattern=jitter[options.ssaa]
  const [jx,jy]=pattern[index%pattern.length]
  let dx=0,dy=0
  if(options.aperture){
    // Opposed pairs cancel the centroid exactly even with a small sample set.
    const pair=Math.floor(index/2),theta=pair*2.399963229728653
    const radius=options.focal/(2000*options.aperture)*Math.sqrt((pair+.5)/(count*.5))*(index%2?-1:1)
    dx=Math.cos(theta)*radius
    dy=Math.sin(theta)*radius
  }
  camera.position.copy(pose.position).addScaledVector(pose.right,dx).addScaledVector(pose.up,dy)
  camera.projectionMatrix.copy(pose.projection)
  const e=camera.projectionMatrix.elements
  e[8]+=jx/(8*width)-dx*e[0]/options.focus
  e[9]+=jy/(8*height)-dy*e[5]/options.focus
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  camera.updateMatrixWorld(true)
}

export function createPhotoPipeline(renderer){
  const native=renderer.isWebGPURenderer
  const half=native||renderer.extensions.has('EXT_color_buffer_float')||renderer.extensions.has('EXT_color_buffer_half_float')
  const type=half?T.HalfFloatType:T.UnsignedByteType
  const Target=native?T.RenderTarget:T.WebGLRenderTarget
  const target=depthBuffer=>new Target(1,1,{type,depthBuffer,stencilBuffer:false,generateMipmaps:false})
  const source=target(true),accumulated=target(false),bright=target(false),horizontal=target(false),vertical=target(false)
  const resources=[source,accumulated,bright,horizontal,vertical]
  const quad=screen()
  const fx=shaders(renderer,source,accumulated,bright,horizontal,vertical)
  const size=new T.Vector2()
  const pose={position:new T.Vector3(),right:new T.Vector3(),up:new T.Vector3(),projection:new T.Matrix4(),inverse:new T.Matrix4()}
  let sampled=null,glow=null
  function pass(material,destination,clear=true){
    renderer.autoClear=clear
    renderer.setRenderTarget(destination)
    quad.scene.userData.nativePresentation=native&&!destination
    quad.triangle.material=material
    renderer.render(quad.scene,quad.camera)
  }
  function render({camera,draw},options){
    renderer.getDrawingBufferSize(size)
    const width=size.x,height=size.y
    if(!width||!height)throw new Error('Photo frame is empty')
    const samples=sizes.includes(options.ssaa)?options.ssaa:1
    // Keep whole jitter cycles so no screen sample is overweighted. During
    // a drag use one centred pinhole preview, then restore the full lens.
    const count=options.draft?1:options.aperture?(options.aperture<=2?16:8):samples
    const reuse=options.reuse&&sampled&&sampled.width===width&&sampled.height===height&&
      sampled.count===count&&sampled.draft===options.draft&&sampled.samples===samples&&
      sampled.aperture===options.aperture&&sampled.focus===options.focus&&sampled.focal===options.focal
    const previous=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel()
    const {autoClear,toneMapping}=renderer
    const clearColor=renderer.getClearColor(new T.Color()).clone(),clearAlpha=renderer.getClearAlpha()
    const autoShadow=renderer.shadowMap.autoUpdate,pendingShadow=renderer.shadowMap.needsUpdate
    pose.position.copy(camera.position)
    pose.right.set(1,0,0).applyQuaternion(camera.quaternion)
    pose.up.set(0,1,0).applyQuaternion(camera.quaternion)
    pose.projection.copy(camera.projectionMatrix)
    pose.inverse.copy(camera.projectionMatrixInverse)
    try{
      source.setSize(width,height)
      if(count>1)accumulated.setSize(width,height)
      else if(!options.draft&&accumulated.width>1)accumulated.setSize(1,1)
      const glowWidth=options.bloom?Math.max(1,Math.ceil(width/4)):1,glowHeight=options.bloom?Math.max(1,Math.ceil(height/4)):1
      for(const item of [bright,horizontal,vertical])item.setSize(glowWidth,glowHeight)
      fx.update(options,width,height,count)
      // The linear frame stays resident while colour and print controls are
      // edited. Only publish a new frame after all lens samples have landed.
      if(!reuse){
        sampled=glow=null
        if(count>1){
          renderer.setRenderTarget(accumulated)
          renderer.setClearColor(0x000000,0)
          renderer.clear(true,false,false)
          renderer.setClearColor(clearColor,clearAlpha)
        }
        for(let i=0;i<count;i++){
          if(count>1)sampleCamera(camera,pose,options,width,height,i,count)
          renderer.autoClear=autoClear
          renderer.setRenderTarget(source)
          draw()
          if(count>1){
            renderer.shadowMap.autoUpdate=renderer.shadowMap.needsUpdate=false
            pass(fx.accumulate,accumulated,false)
          }
        }
        const {draft,aperture,focus,focal}=options
        sampled={width,height,count,samples,draft,aperture,focus,focal}
      }
      const input=count>1?accumulated:source
      if(!options.bloom)glow=null
      else if(!glow||glow.threshold!==options.threshold||glow.radius!==options.radius){
        glow=null
        pass(fx.threshold(input),bright)
        pass(fx.horizontal,horizontal)
        pass(fx.vertical,vertical)
        glow={threshold:options.threshold,radius:options.radius}
      }
      const finish=fx.finish(input,options.mapping,!!options.bloom)
      if(!native){renderer.toneMapping=options.mapping;finish.toneMapped=true}
      pass(finish,previous)
      return count
    }finally{
      camera.position.copy(pose.position)
      camera.projectionMatrix.copy(pose.projection)
      camera.projectionMatrixInverse.copy(pose.inverse)
      camera.updateMatrixWorld(true)
      renderer.toneMapping=toneMapping
      renderer.autoClear=autoClear
      renderer.shadowMap.autoUpdate=autoShadow
      renderer.shadowMap.needsUpdate=pendingShadow
      renderer.setClearColor(clearColor,clearAlpha)
      renderer.setRenderTarget(previous,face,level)
    }
  }
  return {renderer,render,dispose(){
    sampled=glow=null
    for(const item of resources)item.dispose()
    fx.dispose()
    quad.geometry.dispose()
    quad.scene.clear()
  }}
}
