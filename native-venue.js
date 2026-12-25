import {plantMatrix as instanceBasis} from './terrain-plants.js'

// Three r170 queues its instance transform after positionNode. Return
// local positions and normals; use world space only for sight lines.
// Use the same in-place vectors as the WebGL uniforms. The five slots are
// the ordered field already selected by frontSeats, including in mirrors.
function audienceInputs({uniform,mat4},fans){
  const clock=uniform(0).onRenderUpdate(()=>fans.clock.value)
  const entries=uniform(0).onRenderUpdate(()=>fans.entries.value)
  const [a,b,c,d,e]=fans.field.value.map(car=>uniform(car))
  return [clock,uniform(fans.target.value),entries,mat4(a,b,c,d),e]
}

export function nativeTerrace({source,renderer,tsl},fans,supporters,rain,relief){
  const {Fn,attribute,positionGeometry,positionLocal,texture,uniform,uv,varyingProperty,vec4,wgslFn}=tsl
  const material=renderer.library.fromMaterial(source)
  const atlas=varyingProperty('vec2','venueRowUV'),tint=varyingProperty('vec3','venueRowColor')
  const motion=audienceInputs(tsl,fans)
  const row=wgslFn(`fn venueRow(m:mat4x4f,p:vec3f,coord:vec2f,width:f32,team:vec3f,
      clock:f32,driver:vec4f,count:f32,cars:mat4x4f,fifth:vec4f)->mat3x3f{
    let origin=m[3].xyz;
    let seed=fract(dot(origin,vec3f(.5517,.727,.1742)));
    let seats=max(1.,floor(length(m[0].xyz)*width*1.75+.5));
    let column=coord.x*seats;
    let cell=(floor(fract(seed*7.391)*20.)+column)*.05;
    let pulse=fract(sin(seed*147.37+coord.x*1892.2)*378.13);
    let here=origin.xz+m[0].xz*p.x;
    let distanceToCar=distance(driver.xy,here);
    let fade=1.-smoothstep(70.,94.,distanceToCar);
    var color=mix(vec3f(1.),team,step(.61,seed)*mix(.52,smoothstep(.25,.72,pulse),fade)*.47);
    var local=p;
    let closeWeight=1.-smoothstep(42.,60.,distanceToCar);
    if(distanceToCar<128.){
      let delay=.095+.29*pulse+.18*seed;
      let delta=here-driver.xy+delay*driver.zw;
      let speed=length(driver.zw);
      var interest=1.-smoothstep(16.,98.,length(delta));
      var rise=(1.-smoothstep(2.,24.,abs(dot(delta,driver.zw))/max(5.,speed)))*smoothstep(4.,31.,speed)*interest;
      if(count>0.&&seed>.3){
        let slot=u32(min(count-1.,floor(fract(seed*17.31)*count)));
        let other=select(cars[min(3u,slot)],fifth,slot==4u);
        let gap=here-other.xy+other.zw*delay;
        let pace=length(other.zw);
        let attention=(1.-smoothstep(85.,128.,distanceToCar))*smoothstep(4.,31.,pace)*(1.-smoothstep(16.,79.,length(gap)));
        interest=max(interest,attention);
        rise=max(rise,attention*(1.-smoothstep(2.,24.,abs(dot(gap,other.zw))/max(5.,pace))));
      }
      ${relief?`let stagger=sin(1.83*column+seed*53.7);
      let crown=.5-.5*cos(6.2831853*column);
      let chest=.097*crown+.046*stagger+.042*(1.-abs(coord.y*2.-1.));
      local.z+=closeWeight*(chest+coord.y*(.031*sin(clock*1.77+column*2.34+seed*17.7)+.065*rise));
      color*=1.-closeWeight*(.16*(1.-crown)+.21*(1.-coord.y));`:`local.y+=closeWeight*coord.y*.085*(pulse-.5);
      local.z+=closeWeight*coord.y*(.08+.19*(pulse-.5)+.056*rise);`}
      local.y+=coord.y*((fade*.018+interest*.059)*sin(clock*(3.2+pulse*2.3)+coord.x*56.8+seed*6.28)+rise*(.036+.056*pulse));
      local.z+=coord.y*interest*(.063*sin(coord.x*26.52+clock*2.6)+rise*.041);
      ${rain?`let sway=sin(clock*1.8+seed*17.7+coord.x*4.2);
      local=mix(local,p+vec3f(0.,.018*sway+rise*.068,.035*sway+rise*.063)*interest,.77*coord.y*coord.y);`:''}
    }
    ${relief?'':'color*=mix(.76,1.04,coord.y)*(1.+.18*(pulse-.5));'}
    return mat3x3f(local,color,vec3f(cell,coord.y,seed));
  }`)
  material.positionNode=Fn(builder=>{
    if(builder.material.isShadowNodeMaterial)return positionLocal
    const pose=row(instanceBasis(builder),positionGeometry,uv(),attribute('rowSpan','float'),uniform(supporters),...motion).toVar()
    atlas.assign(pose[2].xy);tint.assign(pose[1])
    return pose[0]
  })()
  material.colorNode=texture(source.map,atlas).mul(vec4(tint,1))
  return material
}


export function nativeFrontSeats({source,renderer,tsl},fans,wind){
  const {Fn,attribute,diffuseColor,normalGeometry,normalLocal,positionGeometry,positionLocal,uniform,wgslFn}=tsl
  const material=renderer.library.fromMaterial(source)
  const motion=audienceInputs(tsl,fans)
  const gesture=wgslFn(`fn venueGesture(m:mat4x4f,p:vec3f,n:vec3f,g:vec4f,wind:vec2f,
      clock:f32,driver:vec4f,count:f32,cars:mat4x4f,fifth:vec4f)->mat3x3f{
    var pt=p;
    var norm=n;
    let origin=m[3].xz;
    let offset=dot(origin,vec2f(.8,.91));
    let phase=fract(g.x*.718+offset*.267);
    let axis=normalize(m[0].xz);
    let front=m[2].xz;
    if(g.w< -3.5){
      let tilt=vec3f(dot(front,wind),0.,-dot(axis,wind));
      let gust=.057+.033*sin(1.75*clock+offset*.24)+.013*sin(3.97*clock+g.x);
      let c=cos(gust);
      let s=sin(gust);
      let grip=vec3f(g.y,g.z,.18);
      let v=p-grip;
      pt=grip+v*c+cross(tilt,v)*s+tilt*dot(tilt,v)*(1.-c);
      norm=n*c+cross(tilt,n)*s+tilt*dot(tilt,n)*(1.-c);
    }else{
      if(g.w>0.){
        let seat=origin+m[0].xz*g.z;
        let delay=.036+phase*.144;
        var delta=driver.xy-seat-driver.zw*delay;
        if(count>0.&&phase>.4){
          let slot=u32(min(count-1.,floor((phase-.4)*1.6666*count)));
          let other=select(cars[min(3u,slot)],fifth,slot==4u);
          let gap=other.xy-seat-other.zw*delay;
          let distanceToRival=length(gap);
          delta=mix(delta,gap,(1.-smoothstep(42.,73.,distanceToRival))*smoothstep(-46.,-9.,length(delta)-distanceToRival));
        }
        let across=dot(delta,front);
        let attention=(1.-smoothstep(40.,92.,length(delta)))*smoothstep(-1.,6.,across);
        let angle=g.w*attention*clamp(atan2(dot(delta,axis),max(across,6.)),-1.1,1.1)
          +(.124-.093*attention)*sin(g.x+offset+clock*(1.12+phase));
        let gaze=mat2x2f(cos(angle),-sin(angle),sin(angle),cos(angle));
        let grip=vec2f(g.z,.127);
        let v=grip+gaze*(p.xz-grip);
        let t=gaze*n.xz;
        pt=vec3f(v.x,p.y,v.y);
        norm=vec3f(t.x,n.y,t.y);
      }
      if(g.y!=0.){
        let cheer=1.-smoothstep(23.,86.,length(driver.xy-origin-driver.zw*phase*.3));
        pt.x+=g.y*(.071+cheer*.066)*sin(g.x+offset+clock*(2.83+g.x*.35));
        pt.y+=g.y*(.018+cheer*.024)*sin(offset+clock*(5.1+phase*2.5));
      }
      if(g.w< -1.5){
        let flow=vec2f(dot(axis,wind),dot(front,wind));
        let turn=mat2x2f(flow,vec2f(-flow.y,flow.x));
        let span=-g.w-2.;
        let wave=g.x-span*8.5+offset+clock*8.4;
        let rest=span*vec2f(.327,.036+.051*sin(span*10.5+g.x));
        let shift=turn*(rest+span*vec2f(-.009,.044*sin(wave+g.z*.47)));
        pt+=vec3f(shift.x/length(m[0].xz)-rest.x,span*.021*cos(wave*.7),shift.y-rest.y);
        let t=turn*n.xz;
        norm=vec3f(t.x,n.y,t.y);
      }else if(g.w<0.){
        let wave=g.x+g.w*8.5+offset+clock*8.4;
        pt.z-=g.w*.044*sin(wave+g.z*.47);
        pt.y-=g.w*.021*cos(wave*.7);
      }
    }
    return mat3x3f(pt,norm,vec3f(0.));
  }`)
  material.positionNode=Fn(builder=>{
    if(builder.material.isShadowNodeMaterial)return positionLocal
    const m=instanceBasis(builder)
    const pose=gesture(m,positionGeometry,normalGeometry,attribute('gesture','vec4'),uniform(wind),...motion).toVar()
    normalLocal.assign(pose[1])
    return pose[0]
  })()
  material.emissiveNode=diffuseColor.rgb.mul(.12)
  return material
}

export function nativePanels({source,renderer,tsl}){
  const material=renderer.library.fromMaterial(source)
  const {Fn,positionLocal,normalGeometry,texture,uv,varyingProperty,vec2,vec3}=tsl
  const coord=varyingProperty('vec2','venuePanelUV')
  material.positionNode=Fn(builder=>{
    if(builder.material.isShadowNodeMaterial)return positionLocal
    const basis=instanceBasis(builder),n=normalGeometry.abs()
    const span=vec3(basis[0].xyz.length(),basis[1].xyz.length(),basis[2].xyz.length()).toVar()
    const face=n.x.greaterThan(.5).select(span.zy,n.y.greaterThan(.5).select(span.xz,span.xy))
    coord.assign(uv().mul(face).div(vec2(3.6,1.8)))
    return positionLocal
  })()
  material.venueStaticPosition=true
  material.colorNode=texture(source.map,coord)
  return material
}


// Project the viewing ray into each window bay. This runs only for the
// glass material, with an early return on narrow panels and distant glass.
export function nativeSuites({source,renderer,tsl},live){
  const material=renderer.library.fromMaterial(source)
  const {Fn,cameraPosition,normalGeometry,positionGeometry,positionLocal,uniform,uv,texture,varyingProperty,vec3,vec4,wgslFn}=tsl
  const ray=varyingProperty('vec3','venueSuiteRay'),layout=varyingProperty('vec3','venueSuiteLayout')
  const panel=wgslFn(`fn venueSuite(m:mat4x4f,n:vec3f,p:vec3f,eye:vec3f)->mat3x3f{
    let along=m[0].xyz*n.z-m[2].xyz*n.x;
    let width=length(along);
    let height=length(m[1].xyz);
    let center=m[3].xyz-eye;
    let reach=155.+.5*(width+height+length(m[0].xyz*n.x+m[2].xyz*n.z));
    if(abs(n.y)>.01||width<=3.1||height<=2.5||dot(center,center)>reach*reach){return mat3x3f();}
    let dir=along/width;
    let up=m[1].xyz/height;
    let view=(m*vec4f(p,1.)).xyz-eye;
    let ray=vec3f(dot(view,dir),dot(view,up),-dot(view,cross(dir,up)));
    let rooms=select(select(select(6.,3.,width<20.5),2.,width<11.2),1.,width<6.7);
    let seed=fract(dot(m[3].xyz,vec3f(.183,.027,.117)));
    return mat3x3f(ray,vec3f(rooms,seed,height*rooms/width),vec3f(0.));
  }`)
  material.positionNode=Fn(builder=>{
    if(builder.material.isShadowNodeMaterial)return positionLocal
    if(builder.object.isInstancedMesh){
      const frame=panel(instanceBasis(builder),normalGeometry,positionGeometry,cameraPosition).toVar()
      ray.assign(frame[0]);layout.assign(frame[1])
    }else{ray.assign(vec3(0));layout.assign(vec3(0))}
    return positionLocal
  })()
  material.venueStaticPosition=true
  const room=wgslFn(`fn venueInterior(ray:vec3f,bay:vec3f,coord:vec2f,paint:vec3f,daylight:f32,
      display:texture_2d<f32>,filtering:sampler)->mat3x3f{
    let dist2=dot(ray,ray);
    if(ray.z<=.01||dist2>=24025.||ray.z*ray.z<=.0256*dist2){return mat3x3f(paint,vec3f(0.),vec3f(0.));}
    let suite=coord*vec2f(bay.x,1.);
    let entry=fract(suite);
    let slope=ray.xy*vec2f(bay.z,1.)/ray.z;
    let end=step(vec2f(0.),slope);
    let travel=select(vec2f(8.),(end-entry)*sign(slope)/max(vec2f(.0001),abs(slope)),abs(slope)>.0001*vec2f(1.));
    let depth=min(1.,min(travel.x,travel.y));
    let hit=entry+slope*depth;
    let seed=fract(bay.y+floor(suite.x)*.413);
    let lamp=mix(vec3f(1.,.77,.51),vec3f(.65,.83,1.),smoothstep(.38,.62,seed));
    let scale=length(ray);
    let pane=fract(coord.x*12.);
    let edge=min(pane,1.-pane);
    let seal=min(entry.y,1.-entry.y);
    let mask=smoothstep(.03,.07,edge)*smoothstep(.05,.12,seal);
    let glass=mask*smoothstep(.16,.83,ray.z/scale)*(1.-smoothstep(72.,155.,scale));
    var wall=vec3f(.069,.086,.102)*(.59+.72*seed);
    var light=vec3f(0.);
    if(depth>=1.){
      let screen=hit-vec2f(.42+.16*seed,.57);
      let border=max(abs(screen.x)/.28,abs(screen.y)/.19);
      if(border<1.&&seed>.21){
        wall=vec3f(.015,.021,.025);
        let bars=1.-smoothstep(.12,.28,abs(fract(hit.y*21.)-.5));
        light=vec3f(.063,.17,.28)*(1.+bars)*(1.-smoothstep(.88,1.,border));
        ${live?.value?`let at=screen/vec2f(.508,.326)+.5;
        let feed=textureSampleLevel(display,filtering,clamp(at,vec2f(.01),vec2f(.99)),0.).rgb;
        light=mix(light,feed*1.35,1.-smoothstep(.47,.5,max(abs(at.x-.5),abs(at.y-.5))));`:''}
      }
      if(hit.y<.3){wall*=.44;}
    }else if(travel.y<travel.x){
      if(slope.y>0.){
        let strip=(1.-smoothstep(.035,.096,abs(fract(depth*3.)-.5)))*(1.-smoothstep(.33,.37,abs(hit.x-.5)));
        light=lamp*(.05+1.1*strip)*select(.19,1.,seed>.12);
      }else{wall*=.49;}
    }else{
      wall*=mix(.49,1.,smoothstep(.29,.31,hit.y))*mix(.5,1.,smoothstep(0.,.045,abs(fract(depth*3.)-.5)));
      light=lamp*smoothstep(.55,1.,hit.y)*.067;
    }
    if(scale<88.){
      let fine=1.-smoothstep(45.,88.,scale);
      wall*=mix(1.,.51+.49*smoothstep(.015,.17,edge)*smoothstep(.02,.15,seal),fine);
      if(depth>.45){
        let desk=entry+slope*.45;
        let outline=abs(desk-vec2f(.5,.247));
        let top=1.-smoothstep(0.,.015,max(outline.x-.423,outline.y-.018));
        let monitor=(1.-smoothstep(.075,.093,abs(fract(desk.x*3.)-.5)*.333))*(1.-smoothstep(.064,.081,abs(desk.y-.345)));
        let occupied=max(top,monitor)*fine;
        wall=mix(wall,mix(vec3f(.021,.026,.038),vec3f(.129,.102,.073),top),occupied);
        light=mix(light,vec3f(.015,.027,.053)*monitor,occupied);
      }
      if(seed<.42){
        let cover=smoothstep(.53+.94*seed,.57+.94*seed,entry.y)*fine;
        let slat=.5+.5*cos(entry.y*114.+slope.y*1.2);
        wall=mix(wall,vec3f(.107,.121,.137)*(.75+.53*slat),cover);
        light*=1.-cover;
      }
    }
    let night=1.-smoothstep(.24,1.75,daylight);
    light=light*.48*glass+night*glass*(lamp*(.012+.031*seed)*smoothstep(.34,.93,entry.y)+.0864*light);
    return mat3x3f(mix(paint,wall,.54*glass),light,vec3f(0.));
  }`)
  const day=uniform(2).onRenderUpdate(({scene})=>scene?.userData?.sun?.intensity??2)
  const map=texture(source.map),feed=live?.value?texture(live.value):map
  const pane=room(ray,layout,uv(),map.rgb.mul(uniform(source.color)),day,feed,feed).toVar()
  material.colorNode=vec4(pane[0],1)
  material.emissiveNode=pane[1]
  return material
}

