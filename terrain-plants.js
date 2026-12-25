import {BufferGeometry,Float32BufferAttribute,BufferAttribute} from 'three'

// A template holds only immutable CPU arrays. Build fresh Three attributes
// for every race so retiring a previous race cannot release its successor's
// GPU storage. Each level within a race shares the vertex streams as before.
export function plantTemplate(levels){
  const attributes=Object.entries(levels[0].attributes).map(([key,{array,itemSize}])=>({key,array,itemSize}))
  const bounds=levels[0].boundingSphere.clone()
  const indices=levels.map(level=>level.index.array)
  return ()=>{
    const buffers={}
    for(const {key,array,itemSize} of attributes)buffers[key]=new BufferAttribute(array,itemSize)
    const shapes=[]
    for(let i=0;i<indices.length;i++){
      if(i&&indices[i]===indices[i-1]){shapes.push(shapes[i-1]);continue}
      const geometry=new BufferGeometry()
      Object.assign(geometry.attributes,buffers)
      geometry.setIndex(new BufferAttribute(indices[i],1))
      geometry.boundingSphere=bounds.clone()
      shapes.push(geometry)
    }
    return shapes
  }
}

// Three r170 prepares the instance node before evaluating the custom local
// position. Return offsets in that same basis so Three only applies it once.
export function plantMatrix(builder){
  return builder.context.vertex.nodes.find(node=>node.instanceMesh===builder.object).instanceMatrixNode
}

// One low-frequency gust crosses near, intermediate and background stands.
// Woody stems respond much less than the verge grass. Deformation depends on
// world position, not sprite UVs, so a twig and its leaf stay attached.
// Keep the phase axis at the original rain bearing. Rotating this projection
// with a gust multiplies its angular velocity by the distance to world zero,
// causing foliage several kilometres down the course to strobe. Only the
// displacement follows the changing wind. Use this same field at all LODs.
export const plantPhaseAxis='.95351,.30134'
export function canopyFlex(tsl){
  return tsl.wgslFn(`fn canopyOffset(basis:mat4x4f,point:vec3f,wind:vec2f,time:f32,range:f32)->vec3f{
    if(dot(wind,wind)<.000001||range>=141.||point.y<.015||basis[1].y<.92){return vec3f(0.);}
    let root=basis[3].xz;
    let delay=dot(root,vec2f(${plantPhaseAxis}))*.087;
    let swell=.53+.39*sin(time*.83-delay)+.17*sin(time*1.43-delay*1.66);
    let local=(basis*vec4f(point,0.)).xz;
    let flutter=sin(dot(local+root,vec2f(.76,.32))-time*3.25);
    let motion=wind*(swell+.11*flutter)+vec2f(-wind.y,wind.x)*(.086*flutter);
    let strength=.146*min(1.,point.y*point.y)*(1.-smoothstep(67.,141.,range));
    let axis=vec2f(dot(basis[0].xz,motion),dot(basis[2].xz,motion));
    let scale=vec2f(dot(basis[0].xyz,basis[0].xyz),dot(basis[2].xyz,basis[2].xyz));
    let shift=axis*(strength*basis[1].y)/max(scale,vec2f(.0001));
    return vec3f(shift.x,0.,shift.y);
  }`)
}

export const canopyFlexGLSL=`
  vec3 canopyOffset(mat4 basis,vec3 point,vec2 wind,float time,float range){
    if(dot(wind,wind)<.000001||range>=141.||point.y<.015||basis[1].y<.92)return vec3(0.);
    vec2 root=basis[3].xz;
    float delay=dot(root,vec2(${plantPhaseAxis}))*.087;
    float swell=.53+.39*sin(time*.83-delay)+.17*sin(time*1.43-delay*1.66);
    vec2 local=(basis*vec4(point,0.)).xz;
    float flutter=sin(dot(local+root,vec2(.76,.32))-time*3.25);
    vec2 motion=wind*(swell+.11*flutter)+vec2(-wind.y,wind.x)*(.086*flutter);
    float strength=.146*min(1.,point.y*point.y)*(1.-smoothstep(67.,141.,range));
    vec2 axis=vec2(dot(basis[0].xz,motion),dot(basis[2].xz,motion));
    vec2 scale=vec2(dot(basis[0].xyz,basis[0].xyz),dot(basis[2].xyz,basis[2].xyz));
    vec2 shift=axis*(strength*basis[1].y)/max(scale,vec2(.0001));
    return vec3(shift.x,0.,shift.y);
  }
`

// Each grove card is an inclined parallelogram. Its long edge has a vertical
// component to follow the terrain, so projecting the wind onto normalized
// columns would also move a stem uphill. Use the reciprocal basis instead.
function localOffset(tsl){
  return tsl.wgslFn(`fn canopyDelta(basis:mat4x4f,delta:vec3f)->vec3f{
    let x=basis[0].xyz;
    let y=basis[1].xyz;
    let z=basis[2].xyz;
    let yz=cross(y,z);
    let determinant3=dot(x,yz);
    let offset=vec3f(dot(yz,delta),dot(cross(z,x),delta),dot(cross(x,y),delta));
    return offset*sign(determinant3)/max(.000001,abs(determinant3));
  }`)
}

// The straight, buried edge needs fewer samples than the skyline. Reassign
// its vertices to the crest without adding any triangles or extra panels.
export function groveShape(temperate){
  const geometry=new BufferGeometry(),positions=[],coords=[],normals=[],indices=[]
  const rows=temperate?[3,5,7]:[2,3,4]
  for(let row=0;row<3;row++){
    const count=rows[row],start=positions.length/3
    for(let i=0;i<count;i++){
      const u=i/(count-1)
      // The atlas painter lowers the outer crowns. Trim only the upper
      // corners, retaining the full width and slope of the buried edge.
      const edge=i===0||i===count-1
      const v=row===0?0:row===1?.44:edge?(temperate?.68:.83):1
      positions.push(u-.5,v-.5,0);coords.push(u,v);normals.push(0,0,1)
    }
    if(!row)continue
    const last=rows[row-1],base=start-last
    let a=0,b=0
    while(a<last-1||b<count-1){
      // Advance the edge with the next closest column in texture space.
      if(b===count-1||a<last-1&&(a+1)*(count-1)<=(b+1)*(last-1)){
        indices.push(base+a,base+a+1,start+b);a++
      }else{
        indices.push(base+a,start+b+1,start+b);b++
      }
    }
  }
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
  geometry.setAttribute('normal',new Float32BufferAttribute(normals,3))
  geometry.setAttribute('uv',new Float32BufferAttribute(coords,2))
  geometry.setIndex(indices)
  geometry.computeBoundingSphere()
  // The normal column is unit length on the CPU. Include the shader's
  // depth, wind and tip displacements in the scaled instance sphere.
  geometry.boundingSphere.radius=.92
  return geometry
}

// Select a single atlas row per instance before interpolation. Using the full
// texture here would stack four forests vertically on each hillside.
export function nativeGrove({source,renderer,tsl},{mixed,layered,moving,sun,motion,viewer,contrast}){
  const material=renderer.library.fromMaterial(source)
  const {Fn,cameraPosition,positionGeometry,positionLocal,screenCoordinate,texture,uniform,uv,varyingProperty,vec4,wgslFn}=tsl
  const local=localOffset(tsl),wind=uniform(motion),light=uniform(sun),coord=uv()
  const patch=varyingProperty('vec4','groveUVLight')
  const fade=varyingProperty('float','groveFade')
  const range=uniform(viewer),strength=uniform(contrast.value)
  const tile=wgslFn(`fn forestTile(basis:mat4x4f,coord:vec2f,sun:vec4f)->vec3f{
    let center=basis[3].xz;
    let seed=fract(dot(center,vec2f(.0731,.0577))+basis[0].x*.297);
    var u=select(coord.x,1.-coord.x,seed>=.5);
    var row=step(.5,fract(seed*2.));
    ${mixed?`
    let grouping=.22*sin(dot(center,vec2f(.016,.021)))+.21*cos(dot(center,vec2f(.029,-.009)));
    let altitude=.22*smoothstep(-15.,78.,basis[3].y);
    let aspect=normalize(basis[0].xyz).y*dot(normalize(basis[0].xz),sun.xz);
    let broadleaf=clamp(.41+grouping+.35*aspect-altitude,.09,.93);
    row=1.-step(broadleaf,fract(dot(center,vec2f(.01374,.07635))));
    ${layered?`
    let ridge=step(.5,fract(dot(center,vec2f(.0321,.0749))));
    let across=step(abs(basis[0].x),abs(basis[0].z));
    row+=2.*abs(ridge-across);`:
    'row+=2.*step(.5,fract(seed*3.71));'}`:''}
    u+=u*(1.-u)*((fract(seed*7.17)-.5)*.55+(u-.5)*(seed-.5)*.72);
    return vec3f(u,(coord.y*240.+8.+row*256.)/${mixed?'1024.':'512.'},seed);
  }`)
  const visibility=wgslFn(`fn forestFade(root:vec2f,viewer:vec4f)->f32{
    let delta=root-viewer.xy;
    return smoothstep(viewer.z,viewer.w,dot(delta,delta));
  }`)
  const shape=wgslFn(`fn forestProfile(u:f32,seed:f32)->vec3f{
    let lobes=sin(vec2f(11.69,4.77)*u+vec2f(24.,-8.3)*seed);
    let opening=smoothstep(.16,.87,-dot(lobes,vec2f(.61,.39)));
    return vec3f(lobes,opening*(.34+.66*fract(seed*5.83)));
  }`)
  const movement=wgslFn(`fn forestMotion(basis:mat4x4f,point:vec3f,coord:vec2f,wind:vec3f,seed:f32,profile:vec3f)->vec3f{
    let field=(basis*vec4f(point,1.)).xyz;
    let delay=dot(basis[3].xz,vec2f(${plantPhaseAxis}))*.087;
    let swell=.53+.39*sin(wind.z*.83-delay)+.17*sin(wind.z*1.43-delay*1.66);
    let flutter=sin(dot(field.xz,vec2f(.76,.32))-wind.z*3.25);
    let air=wind.xy*basis[1].y*coord.y*coord.y*(swell+.11*flutter);
    let lateral=coord.x*2.-1.;
    let arch=(1.-lateral*lateral)*(.64+.36*coord.y);
    let tip=dot(profile.xy,vec2f(.105,.071))-.237*profile.z;
    let depth=(seed-.5)*.35+dot(profile.xy,vec2f(.094,-.062));
    let bulge=basis[2].xyz*arch*basis[1].y*depth*min(1.,coord.y*2.);
    return bulge+vec3f(air.x,tip*coord.y*basis[1].y,air.y);
  }`)
  const shade=wgslFn(`fn forestLight(basis:mat4x4f,coord:vec2f,eye:vec3f,sun:vec4f,profile:vec3f)->vec2f{
    let ray=normalize(basis[3].xyz-eye);
    let side=normalize(basis[0].xyz);
    let front=basis[2].xyz;
    let lateral=coord.x*2.-1.;
    let arch=(1.-lateral*lateral)*(.64+.36*coord.y);
    let view=-dot(front,ray);
    let facing=view*(1.5-.5*view*view);
    let roll=lateral+arch*dot(profile.xy,vec2f(.47,-.26));
    let n=normalize(side*roll+front*arch*facing+vec3f(0.,coord.y-.23+.12*profile.x,0.));
    var direct=(max(0.,dot(n,sun.xyz))-.37)*sun.w-profile.z*(.09+.25*sun.w);
    var glow=pow(max(0.,dot(sun.xyz,ray)),4.)*sun.w*coord.y*(1.-.74*profile.z);
    ${layered?`
    let top=smoothstep(.32,.94,coord.y);
    direct+=(top-.53)*(.09+.19*sun.w)+dot(side,sun.xyz)*lateral*(.07+.16*top)*sun.w;
    glow*=.36+.64*top;`:''}
    return vec2f(direct,glow);
  }`)
  material.positionNode=Fn(builder=>{
    if(builder.material.isShadowNodeMaterial)return positionLocal
    const basis=plantMatrix(builder),cell=tile(basis,coord,light).toVar()
    const distanceFade=visibility(basis[3].xz,range).toVar()
    fade.assign(distanceFade)
    const visible=distanceFade.lessThan(1)
    if(!moving){patch.assign(vec4(cell.xy,0,0));return positionLocal.mul(visible.select(1,0))}
    const profile=shape(coord.x,cell.z).toVar()
    patch.assign(vec4(cell.xy,shade(basis,coord,cameraPosition,light,profile)))
    const delta=movement(basis,positionGeometry,coord,wind,cell.z,profile)
    return positionLocal.add(local(basis,delta)).mul(visible.select(1,0))
  })()
  const texel=texture(source.map,patch.xy)
  const lighting=wgslFn(`fn forestTint(pixel:vec4f,light:vec2f,strength:f32,fade:f32,screen:vec2f)->vec4f{
    var alpha=pixel.a;
    if(fade>0.&&fract(52.982*fract(dot(screen,vec2f(.06711056,.00583715))))<fade){alpha=0.;}
    ${moving?`
    let scatter=.32+.68*(1.-pixel.a);
    let tint=vec3f(.96,.98,1.02)+light.x*vec3f(.62,.47,.29);
    let sunwardLeaf=smoothstep(.026,.224,pixel.g);
    let relief=(sunwardLeaf-.31)*strength;
    let leafTint=relief*(vec3f(.36,.24,.067)+light.x*vec3f(.17,.12,.045));
    return vec4f(pixel.rgb*(tint+leafTint)+light.y*scatter*vec3f(.097,.122,.036),alpha);`:
    'return vec4f(pixel.rgb,alpha);'}
  }`)
  material.colorNode=lighting(texel,patch.zw,strength,fade,screenCoordinate.xy)
  return material
}

export function nativeUnderstory({source,renderer,tsl},motion,reach,oak=false){
  const material=renderer.library.fromMaterial(source)
  const {Fn,cameraPosition,positionGeometry,positionLocal,uniform,uv,wgslFn}=tsl
  const local=localOffset(tsl),wind=uniform(motion),coord=uv()
  const bend=wgslFn(`fn meadowMotion(basis:mat4x4f,point:vec3f,v:f32,wind:vec3f,eye:vec3f)->vec3f{
    let field=(basis*vec4f(point,1.)).xyz;
    ${oak?`
    let phase=dot(field.xz,vec2f(.11,.13))-wind.z*2.42;
    let wave=.52+.32*sin(phase)+.16*sin(phase*3.+wind.z*1.3);
    let offset=wind.xy*wave*v*v;
    return vec3f(offset.x,0.,offset.y);`:`
    let root=basis[3].xz;
    let visibility=${reach?`1.-smoothstep(${(reach*.7).toFixed(1)},${reach.toFixed(1)},distance(root,eye.xz))`:'1.'};
    let phase=dot(root,vec2f(${plantPhaseAxis}))*.64-wind.z*2.66;
    let seed=fract(dot(root,vec2f(.1347,.2583)));
    let gust=.67+.4*sin(phase)+.17*cos(phase*2.71+seed*4.9);
    let quiver=sin(phase*3.1+seed*12.4+dot(field.xz-root,vec2f(1.3,.8)));
    let flexion=v*v*min(1.,basis[1].y*1.2)*visibility;
    let offset=(wind.xy*gust+vec2f(-wind.y,wind.x)*(.15*quiver))*flexion;
    let stem=max(.001,basis[1].y*v);
    let droop=stem-sqrt(max(0.,stem*stem-dot(offset,offset)));
    return vec3f(offset.x,-basis[1].y*v*(1.-visibility)-droop,offset.y);`}
  }`)
  material.positionNode=Fn(builder=>{
    if(builder.material.isShadowNodeMaterial)return positionLocal
    const basis=plantMatrix(builder)
    return positionLocal.add(local(basis,bend(basis,positionGeometry,coord.y,wind,cameraPosition)))
  })()
  return material
}
