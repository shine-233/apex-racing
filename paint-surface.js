// A single surface model for GLSL and WGSL. Only the scalar declarations,
// constructors and function signatures differ. All dimensions are in metres
// and positions stay on the panel even when the camera or suspension moves.
function surfaceFunctions(native,detailed=true){
  const f=native?'let':'float',t=native?'let':'vec2',v=native?'let':'vec3',q=native?'let':'vec4'
  const xyz=native?'vec3f':'vec3',rgba=native?'vec4f':'vec4',xy=native?'vec2f':'vec2'
  const grain=native?'carGrain':'finishGrain'
  const splat=native?'fn paintSplat(point:vec3f,span:f32)->f32':'float paintSplat(vec3 point,float span)'
  const rill=native?'fn paintRill(across:f32,along:f32,span:f32,salt:f32)->vec3f':
    'vec3 paintRill(float across,float along,float span,float salt)'
  const runoff=native?'fn paintRunoff(p:vec3f,axis:vec3f,span:f32,moisture:f32,studio:f32)->vec4f':
    'vec4 paintRunoff(vec3 p,vec3 axis,float span,float moisture,float studio)'
  const flecks=native?'fn paintSediment(p:vec3f,span:f32,size:vec4f,earth:vec4f,dust:vec4f,rubber:vec4f,studio:f32,wash:f32)->vec4f':
    'vec4 paintSediment(vec3 p,float span,vec4 size,vec4 earth,vec4 dust,vec4 rubber,float studio,float wash)'
  const scratch=native?'fn paintHairlines(p:vec3f,span:f32)->vec4f':'vec4 paintHairlines(vec3 p,float span)'
  const kernel=native?'fn paintDimple(p:vec3f,salt:f32)->vec3f':'vec3 paintDimple(vec3 p,float salt)'
  const peel=native?'fn paintPeel(p:vec3f,span:f32)->vec4f':'vec4 paintPeel(vec3 p,float span)'
  const spatter=native?'fn paintSpatter(p:vec3f,span:f32)->vec2f':'vec2 paintSpatter(vec3 p,float span)'
  // The reduced WebGPU tier has no scratch, flowing-water or peel samples.
  // Leave the unused definitions out of every material sent to the driver.
  const relief=detailed?`
  ${kernel}{
    // Derivative of a compact cubic height kernel in panel coordinates.
    // With an 8% centre jitter and a 41% radius, the height and its first
    // two derivatives vanish at each cell face, even across curved panels.
    ${v} seed=${grain}(floor(p)+salt);
    ${v} delta=(fract(p)-.5-.16*seed)/.41;
    ${f} weight=max(0.,1.-dot(delta,delta));
    return delta*(7.*seed.z*weight*weight);
  }
  ${peel}{
    // Two offset lattices per band. Long waves bend a reflected gantry,
    // the short band only resolves on close-ups. A reflection matrix is
    // its own inverse so slopes transform back into local axes without
    // UV seams, including on the bonnet and wheel arch shoulders.
    ${f} broad=1.-smoothstep(.0039,.014,span);
    ${f} fine=1.-smoothstep(.00019,.00094,span);
    ${native?'var':'vec3'} slope=${xyz}(0.);
    if(broad>0.){
      ${v} axis=${xyz}(2.,-2.,1.)/3.;
      ${v} cell=reflect(p,axis)*17.+.39;
      slope=reflect(paintDimple(cell,22.)+paintDimple(cell+.5,137.),axis)*(.009*broad);
    }
    if(fine>0.){
      ${v} axis=${xyz}(1.,2.,-2.)/3.;
      ${v} cell=reflect(p,axis)*317.+.13;
      slope+=reflect(paintDimple(cell,94.)+paintDimple(cell+.5,41.),axis)*(.022*fine);
    }
    // Per-axis slope variance of the two shifted kernels is about .0201:
    // 2 * 49/12 * .41^3 * 4pi/3 * integral_0^1 r^4 (1-r^2)^4 dr.
    // Put unresolved variance into GGX alpha squared instead of letting
    // detail pop in and out when the camera or render resolution changes.
    ${f} variance=.0201*(.009*.009*(1.-broad*broad)+.022*.022*(1.-fine*fine));
    return ${rgba}(slope,variance);
  }
  ${rill}{
    // A pinned rivulet with a quartic cross section. The cubic meander and
    // its derivative agree across periods. Even the widest crest stays inside
    // the cell (.18 offset + .056 meander + .171 radius < .5).
    ${f} column=14.*across;
    ${v} seed=${grain}(${xyz}(floor(column),salt,98.));
    ${f} frequency=2.1+seed.x;
    ${f} phase=fract(along*frequency+4.9*seed.z)-.5;
    ${f} bend=1.15*phase*(.25-phase*phase);
    ${f} radius=.139+.064*seed.y;
    ${f} d=(fract(column)-.5-.36*seed.x-bend)/radius;
    if(abs(d)>=1.){return ${xyz}(0.);}
    ${f} gap=abs(fract(along*(1.24+seed.z)+8.*seed.y)-.5);
    ${f} fade=1.-smoothstep(.32,1.24,14.*span/radius);
    ${f} rim=1.-d*d;
    // Height is 1.2% of the half width. Fade the steeper normal signal
    // before the wider core where water smooths the coat and lifts dirt.
    ${f} slope=.048*d*rim*fade;
    ${f} drift=(1.15/14.)*frequency*(.25-3.*phase*phase);
    return ${xyz}(slope,-drift*slope,rim*rim)*(fade*(1.-smoothstep(.12,.46,gap)));
  }
  ${runoff}{
    if(moisture<=0.||studio>.5||span>=.016){return ${rgba}(0.);}
    // Blend the slopes, never the coordinates. On the deck, water runs
    // aft and down over the tail. On a door it leans into the slipstream.
    ${f} flank=smoothstep(.4,.86,abs(axis.x));
    ${native?'var':'vec4'} stream=${rgba}(0.);
    if(flank<1.){
      ${v} top=paintRill(p.x,p.z-.82*p.y,span,39.);
      stream=${rgba}(top.x,-.82*top.y,top.y,top.z)*(1.-flank);
    }
    if(flank>0.){
      ${v} side=paintRill(p.z+.37*p.y+.056*p.x,-p.y,span,61.);
      stream+=${rgba}(.056*side.x,.37*side.x-side.y,side.x,side.z)*flank;
    }
    return stream*moisture;
  }`:''
  const sediment=`
  ${splat}{
    // Bound each fleck inside its cell, then fade towards the mean in the
    // distance. The centre, radius and falloff differ for every fleck.
    if(span>=.76){return .067;}
    ${v} seed=${grain}(floor(point));
    ${v} local=fract(point)-.5;
    ${v} d=local-.22*seed;
    ${f} radius=.229+.24*seed.y;
    ${f} aa=min(.21,.029+.61*span);
    ${f} rim=1.-smoothstep(.37,.495,max(abs(local.x),max(abs(local.y),abs(local.z))));
    // The smooth edge integrates to a larger volume as the footprint grows.
    // Correct its second moment before fading to the cell average.
    ${f} energy=radius*radius/(radius*radius+.6*aa*aa);
    ${f} spot=(1.-smoothstep(radius-aa,radius+aa,length(d)))*rim*energy;
    return mix(spot,.067,smoothstep(.12,.76,span));
  }
  ${spatter}{
    // A single field for the leading drop and its streak. Rotate across the
    // flow and skew each row along it so a flat panel cannot lie entirely
    // on a cell boundary. The caller supplies coordinates along the wake.
    ${v} field=${xyz}(.8*p.x-.6*p.y,.6*p.x+.8*p.y,p.z+.13*p.x-.22*p.y);
    ${v} cell=field*${xyz}(47.,55.,14.)+.731;
    ${v} seed=${grain}(floor(cell)+71.);
    ${v} local=fract(cell)-.5;
    ${f} along=local.z+.176+.116*seed.z;
    ${t} section=local.xy-.29*seed.xy-along*.24*seed.yz;
    ${f} radius=.16+.17*seed.y;
    ${f} aa=.016+min(.23,span*32.);
    ${f} rim=1.-smoothstep(.405,.499,max(abs(local.x),max(abs(local.y),abs(local.z))));
    ${f} delta=length(section);
    ${f} head=length(${xy}(delta,along*2.45));
    ${f} tip=radius*(1.-smoothstep(-.08,.49,along));
    ${f} trail=1.-smoothstep(tip-aa,tip+aa,delta);
    ${f} taper=trail*smoothstep(-.06,.03,along)*(1.-smoothstep(.22,.49,along));
    ${f} core=1.-smoothstep(radius-aa,radius+aa,head);
    ${f} energy=radius*radius/(radius*radius+.2*aa*aa);
    ${t} footprint=${xy}(max(core,.72*taper),max(core,.21*taper));
    return footprint*(rim*energy);
  }
  ${flecks}{
    if(studio>.5||dot(earth+dust+rubber,${rgba}(1.))<.0001){return ${rgba}(0.);}
    // Distances to both axles and the two wheel openings, plus the wake
    // that curls inward behind the rear wheels. Keep upper bodywork clean.
    ${f} front=p.z+size.x;
    ${f} rear=p.z-size.x;
    ${f} radius=max(size.z,size.w);
    if(p.y>=3.1*radius||front<=-size.z-.27){return ${rgba}(0.);}
    ${f} across=abs(p.x)/size.y;
    if(across<=.56&&rear<=.52*size.w){return ${rgba}(0.);}
    ${f} flank=smoothstep(.56,.94,across);
    ${f} lower=1.-smoothstep(.39*radius,2.17*radius,p.y);
    // Two jets meet in the low-pressure region behind the bumper. The
    // narrow cores climb towards the lamps, the diffuse centre stays low.
    ${f} curl=smoothstep(.52*size.w,2.49*size.w,rear);
    ${f} jet=1.-smoothstep(.069,.42,abs(across-(.94-.31*curl)));
    ${f} plume=1.-smoothstep(.92*size.w,(2.34+.76*jet)*size.w,p.y);
    ${f} wake=curl*plume*(.31+.54*jet);
    ${f} frontLip=abs(length(${xy}(front,p.y-size.z))-size.z);
    ${f} rearLip=abs(length(${xy}(rear,p.y-size.w))-size.w);
    ${f} archF=(1.-smoothstep(.018,.27,frontLip))*smoothstep(-.62,.29,front);
    ${f} archR=(1.-smoothstep(.018,.27,rearLip))*smoothstep(-.62,.29,rear);
    ${f} sill=smoothstep(.16,.53,front)*(1.-smoothstep(.48,2.73,front))*lower;
    ${f} forward=flank*(.89*archF+.71*sill);
    ${f} aft=flank*(.86*archR+.48*lower*smoothstep(.17,.49,rear))+wake;
    ${f} side=smoothstep(-.34,.34,p.x);
    ${q} reach=${rgba}(forward*(1.-side),forward*side,aft*(1.-side),aft*side);
    // Brake dust has a longer, more diffuse wake than wet clods. The
    // relatively sheltered seam along each rocker retains extra powder.
    ${f} silt=flank*sill*(1.-smoothstep(.028,.17,abs(p.y-.188)));
    ${v} mass=${xyz}(dot(reach,earth),dot(reach,dust)*(1.+.57*silt),dot(reach,rubber));
    if(dot(mass,${xyz}(1.))<.0001){return ${rgba}(0.);}
    // Use an orthogonal change of frame to break up aligned rows across the
    // rear valance. Dirt, dust and rubber need different spatial frequencies.
    ${v} grainPoint=reflect(p,${xyz}(2.,1.,-2.)/3.);
    ${f} grit=${detailed?`paintSplat(grainPoint*${xyz}(126.,137.,93.)+12.7,span*137.)`:'.067'};
    ${native?'var':'float'} spat=0.;
    ${native?'var':'float'} salt=0.;
    // A spheroidal head occupies about .009 of a cell. The taper adds
    // more area to the dilute streak than to the dark suspended core.
    ${t} meanTracks=${xy}(.016,.011);
    ${native?'var':'vec2'} tracks=meanTracks;
    if(mass.x>.0001){spat=paintSplat(grainPoint*${xyz}(41.,38.,21.),span*41.);}
    if(mass.z>.0001){salt=${detailed?`paintSplat(grainPoint*${xyz}(94.,112.,55.)+37.1,span*112.)`:'.067'};}
    if(span<.011&&mass.x+mass.z>.0001){
      // At the wheel the jet runs aft and upwards. On the tail it drains
      // down the panel. Blend coverages over the haunch instead of twisting
      // the lattice, which could stretch a fleck across an entire corner.
      ${native?'var':'vec2'} resolved=${xy}(0.);
      if(curl<1.){resolved=paintSpatter(${xyz}(p.x,p.y-.17*p.z,p.z),span)*(1.-curl);}
      if(curl>0.){resolved+=paintSpatter(${xyz}(p.x,p.z,-p.y),span)*curl;}
      tracks=mix(resolved,meanTracks,smoothstep(.0023,.011,span));
    }
    // Local clearing complements the race-wide wash integral. Water lifts
    // brake dust first, then earth. Embedded rubber mostly stays put.
    ${v} retained=${xyz}(1.)-${xyz}(.48,.76,.09)*wash;
    ${v} amount=mass*retained*${xyz}(.17+.63*spat+.44*grit+1.42*tracks.x,.24+.14*grit,.023+.83*salt+.74*tracks.y);
    ${f} total=dot(amount,${xyz}(1.));
    // A dilute mineral film is grey. Thick pickup on loose ground leaves
    // brown clods with dark centres. Use the incoming concentration here
    // so a clean rivulet changes opacity without recolouring its edges.
    ${f} concentration=mass.x/max(.0001,forward+aft);
    ${v} mineral=mix(${xyz}(.083,.077,.064),${xyz}(.174,.096,.046),smoothstep(.16,.62,concentration));
    ${v} crust=mineral*(1.-.46*tracks.y);
    ${v} pigment=crust*amount.x+${xyz}(.058,.047,.039)*amount.y+${xyz}(.009,.008,.007)*amount.z;
    return ${rgba}(pigment/max(.00001,total),min(.93,total));
  }`
  const scratches=detailed?`
  ${scratch}{
    // Short curved wash marks, individually clipped and oriented. A 71 um
    // groove loses contrast as its footprint widens, with no binary sparkle.
    if(span>=.00145){return ${rgba}(0.);}
    ${v} point=p*24.+.317;
    ${v} seed=${grain}(floor(point)+81.);
    ${v} local=fract(point)-.5;
    ${v} axis=normalize(seed+${xyz}(.12,.49,-.52));
    ${f} d=dot(axis,local)+.24*dot(local,local)+.29*seed.x;
    ${f} width=max(.0017,span*17.);
    ${f} rim=1.-smoothstep(.17,.485,length(local));
    ${f} mask=rim*(1.-smoothstep(.00042,.00145,span))*(1.-smoothstep(.23,1.34,abs(d)/width));
    ${f} strength=mask*(.0017/width)*(.74+.51*seed.y);
    // A polishing pad can carry a second grit particle. The companion
    // groove is shallower, slightly divergent and disappears before the
    // spacing of the pair becomes smaller than the pixel footprint.
    ${f} gap=.021+.018*seed.z;
    ${f} side=(d+gap+.003*dot(local,axis.yzx))/width;
    ${f} close=1.-smoothstep(.19,.76,span*24./gap);
    ${f} second=rim*close*(.34+.53*seed.x)*(.0017/width)*(1.-smoothstep(.08,1.14,abs(side)));
    ${v} gradient=axis+.48*local;
    ${v} slope=gradient*(strength*d/width)+(gradient+.003*axis.yzx)*(second*side);
    return ${rgba}(.032*slope,min(1.,strength+second));
  }`:''
  return relief+sediment+scratches
}

export const paintGLSL=surfaceFunctions(false)
export const paintWGSL=surfaceFunctions(true)
export const depositWGSL=surfaceFunctions(true,false)
