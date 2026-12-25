import {DataTexture,LinearFilter,RGBAFormat,Vector4} from 'three'

// Each station holds six directional irradiance samples, in local +/-XYZ
// order. Squared normal components form a normalized ambient-cube blend.
// The outward longitudinal lobe is sampled at the bumper. The other five
// lobes sit at 72% of that distance. Interpolate each along its own baseline
// before blending the normal components. RGB and sky coverage travel together.
export const driveIrradianceGLSL=`
#ifdef DRIVE_BOUNCE
  uniform vec4 bounceSamples[18],bounceRotation,bounceExtent;
  vec3 driveIrradiance(vec3 sky,vec3 direction){
    if(bounceExtent.w<=0.)return sky;
    vec3 offset=(cameraPosition-roadCenter)-vViewPosition*mat3(viewMatrix);
    vec3 n=turnVector(bounceRotation,direction);
    float z=turnVector(bounceRotation,offset).z+bounceExtent.y;
    int outer=z<0.?0:12;
    int x=n.x<0.?1:0,y=n.y<0.?3:2,k=n.z<0.?5:4;
    float side=min(1.,abs(z)/max(.1,.72*bounceExtent.z));
    float endWeight=z*n.z>0.?min(1.,abs(z)/max(.1,bounceExtent.z)):side;
    vec3 w=n*n;
    vec4 bounce=w.x*mix(bounceSamples[6+x],bounceSamples[outer+x],side)
               +w.y*mix(bounceSamples[6+y],bounceSamples[outer+y],side)
               +w.z*mix(bounceSamples[6+k],bounceSamples[outer+k],endWeight);
    return sky+.83*bounceExtent.w*(bounce.rgb/max(.05,envMapIntensity)-sky*bounce.a);
  }
#endif
`

export const driveIrradianceWGSL=`
fn driveIrradiance(sky:vec3f,direction:vec3f,offset:vec3f,rotation:vec4f,extent:vec4f,intensity:f32)->vec3f{
  if(extent.w<=0.){return sky;}
  let n=direction+2.*cross(rotation.xyz,cross(rotation.xyz,direction)+rotation.w*direction);
  let p=offset+2.*cross(rotation.xyz,cross(rotation.xyz,offset)+rotation.w*offset);
  let z=p.z+extent.y;
  let outer=select(12,0,z<0.);
  let x=select(0,1,n.x<0.);
  let y=select(2,3,n.y<0.);
  let k=select(4,5,n.z<0.);
  let side=min(1.,abs(z)/max(.1,.72*extent.z));
  let endWeight=select(side,min(1.,abs(z)/max(.1,extent.z)),z*n.z>0.);
  let w=n*n;
  let bounce=w.x*mix(driveBounce(6+x),driveBounce(outer+x),side)
            +w.y*mix(driveBounce(6+y),driveBounce(outer+y),side)
            +w.z*mix(driveBounce(6+k),driveBounce(outer+k),endWeight);
  return sky+.83*extent.w*(bounce.rgb/max(.05,intensity)-sky*bounce.a);
}
`

// One small, linear texture in track coordinates. Half-texel insets make
// a texel centre coincide with its trace origin, including at the lap seam.
// RGB is the local diffuse return and A is the displaced sky fraction.
const columns=11,rows=17
export function bindDrivePavement(scene,road,settings){
  const surface=road.nativePavement
  if(!surface||settings.quality<1)return
  const texture=new DataTexture(new Uint8Array(columns*rows*4),columns,rows,RGBAFormat)
  texture.name='drive-pavement-irradiance'
  texture.magFilter=texture.minFilter=LinearFilter
  texture.generateMipmaps=false;texture.needsUpdate=true
  const wet=!!road.nativeRoadWater,frame=new Vector4(surface.length,0,0,0)
  const field={texture,frame,columns,rows,wet}
  // Do not serialize the texture with scene.userData or hold a disposed
  // road alive through a renderer rebuild.
  surface.irradiance=scene.drivePavement=field
  road.addEventListener('dispose',()=>{
    if(scene.drivePavement===field)delete scene.drivePavement
    texture.dispose()
  })
  const compile=road.onBeforeCompile,key=road.customProgramCacheKey
  road.customProgramCacheKey=function(){return key.call(this)+'-drive-irradiance'}
  road.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer)
    shader.uniforms.driveGround={value:texture}
    shader.uniforms.driveWindow={value:frame}
    shader.fragmentShader='uniform sampler2D driveGround;uniform vec4 driveWindow;\n'+
      shader.fragmentShader.replace('#include <aomap_fragment>',`#include <aomap_fragment>
        float driveGap=(trackUV.y*${surface.rows.toFixed(1)}-.5)*${surface.step.toFixed(10)}-driveWindow.y;
        driveGap=(driveGap-driveWindow.x*floor(driveGap/driveWindow.x+.5))*driveWindow.z;
        if(driveWindow.w>0.&&abs(driveGap)<.5){
          vec2 driveUV=.5+vec2(trackUV.x-.5,driveGap)*vec2(${columns-1}./${columns}.,${rows-1}./${rows}.);
          vec4 patchGI=textureLod(driveGround,driveUV,0.);
          float driveGain=driveWindow.w*(1.-smoothstep(.27,.5,abs(driveGap)))${wet?'*(1.-.84*roadGradient.w)':''};
          float driveAO=1.-driveGain*patchGI.a;
          reflectedLight.indirectDiffuse*=driveAO;
          #ifdef USE_ENVMAP
            reflectedLight.indirectSpecular*=computeSpecularOcclusion(saturate(dot(geometryNormal,geometryViewDir)),driveAO,material.roughness);
          #endif
          totalEmissiveRadiance+=diffuseColor.rgb*patchGI.rgb*driveGain;
        }`)
  }
}
