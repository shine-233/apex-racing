import {bindLandSun,landformShader} from './terrain-landform.js'
import {cloudShadeGLSL,cloudShadeUniforms,cloudShadeNode} from './rain-sky-field.js'

// All these layers use the survey frame. Emit a single varying regardless
// of which layer is installed first, including stand-alone cutting meshes.
export function groundPosition(shader){
  const declaration='varying vec3 groundPoint;'
  if(shader.vertexShader.includes(declaration))return
  shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
    ${declaration}`).replace('#include <begin_vertex>',`#include <begin_vertex>
    groundPoint=position;`)
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
    ${declaration}`)
}

// The verge, cutting and terrain tile read the same moisture field in world
// metres, independent of their albedo UVs. Explicit gradients keep the fine
// breakup stable at grazing angles, including inside the shoulder branch.
function coverShader(native,{sand,wet,stress,verge,landSun,clouds}){
  const f=native?'let':'float',v=native?'vec3f':'vec3',m=native?'mat2x2f':'mat2'
  const sample=native?'textureSampleGrad(soil,soilFilter,':'textureGrad(coverSoil,'
  const clay=wet?'.54,.37,.26':'.93,.68,.43'
  return `{
    ${native?'let':'mat2'} turn=${m}(.84,-.543,.543,.84);
    ${f} broad=${sample}point.xz/483.,dx.xz/483.,dy.xz/483.).a;
    ${f} fine=${sample}turn*point.xz/71.,turn*dx.xz/71.,turn*dy.xz/71.).a;
    ${f} exposure=.61*broad+.39*fine;
    ${f} zone=smoothstep(.28,.72,exposure)-.5;
    ${sand?`
    color*=${v}(1.)+zone*${v}(.17,.25,.34);`:`
    ${f} greens=smoothstep(.004,.044,color.g-color.b);
    ${f} parched=smoothstep(.52,.78,exposure)*${stress}*greens;
    color*=${v}(1.)+greens*zone*${v}(.31,.115,-.09);
    color=mix(color,color.g*${v}(1.24,.96,.49),.69*parched);`}
    ${landSun?landformShader(native,sand,clouds):''}
    ${verge?`
    ${f} pixel=fwidth(vergeSpan);
    if(vergeSpan<1.6){
      ${f} grit=${sample}point.xz*.227,dx.xz*.227,dy.xz*.227).a;
      ${f} cut=.046+.28*fine*fine+.16*(grit-.5)+.13*(broad-.42);
      ${f} erosion=1.-smoothstep(-.041-.5*pixel,.117+.5*pixel,vergeSpan-cut);
      ${f} wear=1.-smoothstep(.025,.55+.37*fine+.5*pixel,vergeSpan);
      ${f} tone=dot(color,${v}(.29,.59,.12))*(.72+.59*grit);
      color=mix(color,tone*${v}(${clay}),.31*wear+.59*erosion);
    }`:''}
  }`
}

export function groundCover(material,options){
  const {verge,soil,sand,wet,stress,lightScene}=options
  const landSun=lightScene?bindLandSun(material):null
  const clouds=options.clouds=!!lightScene&&!wet
  if(landSun)options.landSun=landSun
  const previous=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>`${key}-cover-${verge}-${sand}-${wet}-${stress}-${!!landSun}`
  material.onBeforeCompile=function(shader,renderer){
    previous.call(this,shader,renderer)
    groundPosition(shader)
    shader.uniforms.coverSoil={value:soil}
    if(landSun)shader.uniforms.landSun={value:landSun}
    if(clouds)Object.assign(shader.uniforms,cloudShadeUniforms(lightScene))
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      ${clouds?`varying float terrainCloud;
      ${cloudShadeGLSL}`:''}
      ${landSun?'attribute vec4 landLight; varying vec4 terrainLight;':''}
      ${verge?'attribute float edgeMeters; varying float vergeSpan;':''}`).replace('#include <begin_vertex>',`#include <begin_vertex>
      ${clouds?'terrainCloud=cloudShade(position);':''}
      ${landSun?'terrainLight=landLight;':''}
      ${verge?'vergeSpan=edgeMeters;':''}`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      uniform sampler2D coverSoil;
      ${clouds?'varying float terrainCloud;':''}
      ${landSun?'uniform vec4 landSun; varying vec4 terrainLight;':''}
      ${verge?'varying float vergeSpan;':''}`).replace('#include <color_fragment>',`#include <color_fragment>
      ${landSun?'vec3 landSlope=vec3(0.),landTint=vec3(1.);':''}
      {
        vec3 point=groundPoint,dx=dFdx(point),dy=dFdy(point),color=diffuseColor.rgb;
        ${landSun?'vec3 norm=vNormal*mat3(viewMatrix);':''}
        ${coverShader(false,options)}
        diffuseColor.rgb=color${landSun?'*landTint':''};
        ${landSun?'soilSlope+=landSlope;':''}
      }`)
  }
}

// The terrain tiles and the narrow bank meshes share the same slope packing.
// Sample derivatives before branching so detail on a nearby blade or outcrop
// cannot force an entire distant hillside to use the finest mip.
export function nativeGround({source,renderer,tsl},{wet,grass,rocks,mud,shoreline,coastal,hay,bank,rows,mowing,reflect,mist,foothills,cover}){
  const {attribute,cameraPosition,cameraViewMatrix,float,normalView,normalGeometry,positionGeometry,
    texture,sampler,uv,vec2,vec4,wgslFn}=tsl
  const material=renderer.library.fromMaterial(source)
  const base=texture(source.map,uv())
  const terrainMap=cover&&cover.soil!==source.map?texture(cover.soil):base
  let albedo=source.vertexColors?base.rgb.mul(attribute('color','vec3')):base.rgb
  if(cover?.verge)albedo=albedo.mul(tsl.vec3(source.color.r,source.color.g,source.color.b))
  const args=[positionGeometry,normalGeometry,cameraPosition,albedo,terrainMap,sampler(terrainMap)]
  let parameters=''
  const landSun=cover?.landSun
  if(landSun){
    parameters+=',landSun:vec4f,terrainLight:vec4f'
    args.push(tsl.uniform(landSun),attribute('landLight','vec4'))
    if(cover.clouds){
      parameters+=',terrainCloud:f32'
      args.push(tsl.varying(cloudShadeNode(cover.lightScene,tsl,positionGeometry)))
    }
  }
  if(cover?.verge){parameters+=',vergeSpan:f32';args.push(attribute('edgeMeters','float'))}
  for(const [map,name] of [[grass,'blades'],[rocks,'stone'],[mud,'clay']]){
    if(!map)continue
    const node=texture(map)
    args.push(node,sampler(node))
    parameters+=`,${name}:texture_2d<f32>,${name}Filter:sampler`
  }
  if(rows){parameters+=',crop:vec3f';args.push(attribute('crop','vec3'))}
  if(mud){parameters+=',lake:f32,datum:f32';args.push(attribute('lakeShore','float'),float(shoreline))}
  if(bank){parameters+=',bank:vec2f';args.push(attribute('shoreWet','vec2'))}
  if(coastal){parameters+=',tide:f32';args.push(float(shoreline))}
  if(mowing){parameters+=',toe:vec2f';args.push(vec2(mowing.east,mowing.south))}
  const relief=renderer.gpuDrivenRacing?.terrainRelief?.()
  if(relief){
    const field=texture(relief)
    args.push(field,sampler(field))
    parameters+=',reliefField:texture_2d<f32>,reliefFilter:sampler'
  }
  const shader=wgslFn(`fn groundSample(point:vec3f,norm:vec3f,eye:vec3f,base:vec3f,
    soil:texture_2d<f32>,soilFilter:sampler${parameters})->mat3x3f{
    let range=distance(point,eye);
    let dx=dpdx(point);
    let dy=dpdy(point);
    var color=base;
    var slope=vec3f(0.);
    var reflected=vec3f(0.);
    ${landSun?'var landSlope=vec3f(0.); var landTint=vec3f(1.);':''}
    ${cover?coverShader(true,cover):''}
    ${relief?`{
      let footprint=max(length(dx.xz),length(dy.xz));
      let strength=(1.-smoothstep(.024,.092,footprint))*(1.-smoothstep(36.,93.,range))*smoothstep(.35,.89,norm.y);
      if(strength>.001){
        // The two world-space bases both tile at region edges. Rotate the
        // smaller field and bring its tangent normal back to world axes.
        let turn=mat2x2f(.8,-.6,.6,.8);
        let coarse=textureSampleLevel(reliefField,reliefFilter,point.xz/6.4,0.);
        let grain=textureSampleLevel(reliefField,reliefFilter,turn*point.xz/2.9,0.);
        let amount=strength*smoothstep(.01,.2,coarse.a);
        let small=.44*(1.-smoothstep(.01,.039,footprint));
        let perturb=coarse.xy-.5+(grain.xy-.5)*turn*small;
        slope-=vec3f(perturb.x,0.,perturb.y)*amount*${wet?'1.32':'1.06'};
        let pores=(1.-coarse.a)+small*(1.-grain.a);
        color*=1.+amount*((coarse.z-.46)*.105-pores*.49);
        ${wet?'color*=1.-amount*(1.-smoothstep(.14,.45,coarse.z))*.096;':''}
      }
    }`:''}
    ${rows?`{
      let pos=select(crop.y,crop.x,crop.z<0.);
      let size=fwidth(pos);
      let cut=abs(abs(fract(pos/24.)*24.-12.)-.86);
      let furrow=sin(pos*1.94)*.042*(1.-smoothstep(.34,1.55,size));
      let wheels=1.-smoothstep(.17,.35+size,cut);
      color*=1.+abs(crop.z)*(1.-smoothstep(1.6,4.6,size))*(furrow-.19*wheels);
    }`:''}
    ${mowing?`{
      let delta=point.xz-toe;
      let footprint=max(fwidth(delta.x),fwidth(delta.y));
      if(abs(delta.x)<72.&&delta.y> -121.&&delta.y<63.){
        let arc=length(vec2f(delta.x-.14*min(0.,delta.y),max(0.,delta.y)*.92));
        let cut=smoothstep(12.,21.,arc)*(1.-smoothstep(43.,53.,arc))*smoothstep(-121.,-76.,delta.y);
        let phase=arc*1.31+.18*sin(.12*delta.y+.067*delta.x);
        color*=1.+(1.-smoothstep(.34,2.1,footprint))*cut*(.087*sin(phase)-.031*pow(abs(cos(phase)),12.));
      }
    }`:''}
    ${rocks?`{
      let weights=abs(normalize(norm));
      let cliff=smoothstep(${coastal?'.081,.42':'.12,.53'},1.-weights.y);
      let band=dot(point.xz,vec2f(.043,-.064));
      let folds=sin(band*.57)+.47*sin(.081*point.z);
      let stratum=point.y*.72+folds*1.68+band;
      let contrast=1.-smoothstep(.73,3.84,fwidth(stratum));
      let face=point+folds*vec3f(1.67,1.13,2.1);
      let sx=dpdx(face)/24.;
      let sy=dpdy(face)/24.;
      if(cliff>.01){
        let amount=weights.x/(weights.x+weights.z+.001);
        let west=textureSampleGrad(stone,stoneFilter,face.xy/24.,sx.xy,sy.xy);
        let north=textureSampleGrad(stone,stoneFilter,face.zy/24.,sx.zy,sy.zy);
        var rock=vec3f(1.086,1.,.914)*mix(west.g,north.g,amount);
        let beds=sin(stratum+rock.r*.54)+.31*sin(stratum*2.39);
        let ledge=smoothstep(.36,1.12,beds)*contrast;
        rock*=vec3f(1.07,.99,.91)*(.96+.12*folds+.12*beds*contrast-.31*ledge);
        let relief=1.-smoothstep(94.,276.,range);
        if(relief>.001){
          let a=west.rb-128./255.;
          let b=north.rb-128./255.;
          var erosion=mix(vec3f(a,0.),vec3f(0.,b.yx),amount);
          let grain=1.-smoothstep(23.,74.,range);
          if(grain>.001){
            let axis=vec2f(.737,-.676);
            let uv=vec2f(dot(face.xz,axis),face.y)/4.3;
            let mineral=textureSampleGrad(stone,stoneFilter,uv,
              vec2f(dot(sx.xz,axis),sx.y)*(24./4.3),vec2f(dot(sy.xz,axis),sy.y)*(24./4.3)).rgb;
            let fine=mineral.rb-128./255.;
            erosion+=vec3f(fine.x*axis.x,fine.y,fine.x*axis.y)*grain*.46;
            rock*=1.+(mineral.g-.49)*grain*.47;
          }
          slope=cliff*relief*erosion*.83;
          let seep=mix(west.a,north.a,amount);
          let stain=(1.-smoothstep(.18,.409,seep))*relief;
          rock*=mix(vec3f(1.),vec3f(${wet?'.52,.55,.58':'.87,.68,.52'}),stain);
          rock+=vec3f(.07,.063,.054)*relief*smoothstep(.55,.79,seep)*contrast;
        }
        ${wet?'rock*=vec3f(.71,.74,.79);':''}
        let scrub=ledge*smoothstep(.23,.68,weights.y)*smoothstep(.08,.31,rock.g);
        rock=mix(rock,vec3f(.084,.127,.058),scrub*.7);
        ${coastal?'rock*=mix(vec3f(1.),vec3f(.43,.54,.53),1.-smoothstep(.26,2.2,point.y-tide+rock.g*.85));':''}
        color=mix(color,rock,cliff);
      }
    }`:''}
    ${grass?`{
      let fade=1.-smoothstep(56.,148.,range);
      var coverage=smoothstep(.005,.04,color.g-color.r)*fade;
      ${hay?`let dry=smoothstep(.014,.064,color.g-color.b)*smoothstep(.015,.092,color.r-color.b);
      coverage=max(coverage,dry*fade);`:''}
      ${mud?'coverage*=1.-lake;':''}
      if(coverage>.001){
        let uv=point.xz*.337;
        let tx=dx.xz*.337;
        let ty=dy.xz*.337;
        let tuft=textureSampleGrad(blades,bladesFilter,uv,tx,ty).rgb;
        let mottle=textureSampleGrad(soil,soilFilter,uv*.238,tx*.238,ty*.238).rgb;
        var lean=tuft.rb-128./255.;
        var growth=vec3f(.736,.721,.756)+tuft.g*vec3f(.645,.68,.604)+(mottle-.41)*.49;
        ${hay?`let basis=mat2x2f(.71,-.5,.42,.71);
        let straw=textureSampleGrad(blades,bladesFilter,basis*uv,basis*tx,basis*ty).rgb;
        let exposed=1.-smoothstep(.28,.46,mottle.r+.2*(straw.g-.4));
        lean=mix(lean,(straw.rb-128./255.)*basis,.67*dry);
        let stalk=vec3f(.731,.682,.61)+straw.g*vec3f(.83,.86,.97)+(mottle-.41)*.42;
        growth=mix(growth,mix(stalk,vec3f(.79,.71,.67)+tuft.g*.26,exposed),dry);`:''}
        ${wet?'growth*=vec3f(.76,.83,.88);':''}
        slope+=coverage*vec3f(lean.x,0.,lean.y)*${wet?'.58':'.82'};
        color*=mix(vec3f(1.),growth,coverage);
      }
    }`:''}
    ${mud?`{
      let exposure=lake*(1.-smoothstep(85.,174.,range));
      if(exposure>.01){
        let uv=point.xz/6.3;
        let tx=dx.xz/6.3;
        let ty=dy.xz/6.3;
        let flake=textureSampleGrad(clay,clayFilter,uv,tx,ty).rgb;
        let mark=point.y-datum+.073*(flake.g-.47);
        let dry=smoothstep(.025,.25,mark);
        let ring=1.-smoothstep(.013,.085,abs(mark-.8));
        let twist=mat2x2f(2.82,-1.69,1.69,2.82);
        let cracks=textureSampleGrad(clay,clayFilter,twist*uv,twist*tx,twist*ty).rgb;
        let dust=smoothstep(.35,.61,flake.g)*dry;
        let tone=mix(.58,.48+.93*flake.g,dry)+.41*(cracks.g-.43)*dust;
        let salt=vec3f(1.)+vec3f(.21,.23,.25)*ring*(.47+cracks.g);
        color*=mix(vec3f(1.),tone*salt,exposure);
        let hairline=(cracks.rb-128./255.)*twist*.15*dust;
        let tilt=((flake.rb-128./255.)*.86+hairline)*exposure*dry;
        slope+=vec3f(tilt.x,0.,tilt.y);
      }
    }`:''}
    ${bank?`{
      let height=bank.y*(32767./512.);
      let width=fwidth(height);
      let shore=smoothstep(.035,.35,bank.x)*(1.-smoothstep(.22,${wet?'1.04':'.64'},height));
      if(shore>.001){
        let grain=textureSampleGrad(soil,soilFilter,point.xz*.089,dx.xz*.089,dy.xz*.089).g-.51;
        let mark=height+.13*grain+.037*sin(dot(point.xz,vec2f(.77,-.39)));
        let tideLine=1.-smoothstep(.015,.071+width,abs(mark-.135));
        let stain=shore*clamp(.72+.84*grain,0.,1.);
        let plane=cross(dx,dy);
        let level=smoothstep(.976,.999,abs(plane.y)/max(.0000001,length(plane)));
        let hollows=grain+.085*sin(dot(point.xz,vec2f(.61,.37)));
        let film=shore*level*(1.-smoothstep(.025,${wet?'.54':'.28'},mark))*(1.-smoothstep(-.13,.11,hollows));
        color=mix(color,vec3f(.23,.173,.091),.32*stain);
        color+=vec3f(.074,.064,.047)*tideLine*shore;
        color*=1.-${wet?'.27':'.15'}*film;
        ${reflect?`let cosine=clamp(abs(eye.y-point.y)/max(.01,range),0.,1.);
        let fresnel=.02+.98*pow(1.-cosine,5.);
        let sky=mix(vec3f(.38,.42,.44),vec3f(${wet?'.21,.26,.31':'.17,.32,.53'}),cosine);
        let gain=fresnel*film*${wet?'.58':'.29'};
        reflected=sky*gain;
        color*=1.-gain;`:''}
      }
    }`:''}
    return mat3x3f(${landSun?'color*landTint,slope+landSlope':'color,slope'},reflected);
  }`)
  const sample=shader(...args)
  material.vertexColors=false
  material.colorNode=sample[0]
  const slope=cameraViewMatrix.mul(vec4(sample[1],0)).xyz
  const across=slope.sub(normalView.mul(normalView.dot(slope)))
  material.normalNode=normalView.sub(across).normalize()
  if(bank&&reflect)material.emissiveNode=sample[2]
  if(foothills){
    // Use the same projected depth as foothillHaze, leaving colour and
    // density to Three's active fog node (including weather transitions).
    const depth=tsl.positionView.z.negate(),excess=depth.sub(168).max(0)
    const projected=tsl.varying(depth.min(168).add(excess.div(excess.mul(.00265).add(1))))
    const setupOutput=material.setupOutput
    material.setupOutput=function(builder,color){
      const fog=builder.fogNode
      if(!this.fog||!fog?.isFogNode)return setupOutput.call(this,builder,color)
      const amount=fog.context({getViewZ:()=>projected.negate()})
      return vec4(tsl.mix(color.rgb,fog.colorNode,amount),color.a)
    }
  }
  if(mist){
    // Match rainHaze after scene fog. The live fog colour follows weather
    // transitions, while the per-vertex mask stays fixed to low ground.
    const {output,positionView,varying,smoothstep,mix,uniform}=tsl
    const veil=varying(attribute('valleyHaze','float').mul(smoothstep(54,234,positionView.length())))
    material.outputNode=vec4(mix(output.rgb,uniform(mist),veil),output.a)
  }
  return material
}
