import {Color,MathUtils,Vector4} from 'three'
import {habitatFor} from './terrain-ecology.js'

const smooth=(a,b,v)=>MathUtils.smoothstep(v,a,b)

// Monotone cubic interpolation. The harmonic mean keeps the tangent between
// adjoining grades and sets it to zero at a valley floor or a summit. Survey
// points keep their original heights, even alongside a steep embankment.
function tangent(a,b){return a*b>0?2*a*b/(a+b):0}
function profile(a,b,c,d,t){
  const grade=c-b
  return b+t*t*(3-2*t)*grade+t*(1-t)*((1-t)*tangent(b-a,grade)-t*tangent(grade,d-c))
}

// hillPlan walks a row at a time. Interpolate the sparse survey vertically
// just once for that row, then use four adjacent samples for every x.
export function reliefProfile({pitch,originX,originZ,rows}){
  const lastX=rows[0].length-1,lastZ=rows.length-1
  const line=new Float64Array(lastX+1)
  let previous=NaN
  return (east,south)=>{
    if(previous!==south){
      const z=MathUtils.clamp(south/pitch+originZ,0,lastZ),row=Math.min(lastZ-1,Math.floor(z))
      const a=rows[Math.max(0,row-1)],b=rows[row],c=rows[row+1],d=rows[Math.min(lastZ,row+2)]
      for(let i=0;i<=lastX;i++)line[i]=profile(a[i],b[i],c[i],d[i],z-row)
      previous=south
    }
    const x=MathUtils.clamp(east/pitch+originX,0,lastX),col=Math.min(lastX-1,Math.floor(x))
    return profile(line[Math.max(0,col-1)],line[col],line[col+1],line[Math.min(lastX,col+2)],x-col)
  }
}

// Project a site's local tangent out of the horizon measurement. A planar
// hillside is lit by Lambert already. Only land rising above that plane can
// screen the remaining skylight. Work on the common grid before tiling.
export function surveyLighting({track,wet,box,altitude,width,spacing,distances,sun,reach,landLight,occlude,stress}){
  const dry=track.desert||track.id==='NL',height=Math.max(54,box.max.y-box.min.y+24)
  const rock=new Color(dry?0xb1906c:track.region==='coast'?0xa19582:0x8e8b7d)
  const [heading,latitude]=habitatFor(track)??[0,0]
  const aspect=Math.sign(latitude)*smooth(3,29,Math.abs(latitude))*stress
  const equatorX=aspect*Math.sin(heading),equatorZ=aspect*Math.cos(heading)
  const limit=(reach-spacing)**2,halfStep=.5/spacing
  const probes=[],horizontal=Math.sqrt(sun.x*sun.x+sun.z*sun.z)
  if(occlude&&!wet&&horizontal>.1){
    for(const radius of [2,4,7,12,19,29]){
      const across=Math.round(radius*sun.x/horizontal),along=Math.round(radius*sun.z/horizontal)
      const depth=spacing*Math.sqrt(across*across+along*along)
      probes.push({offset:across+width*along,edge:Math.abs(across),inverse:1/depth})
    }
  }
  const solarSlope=sun.y/Math.max(.1,horizontal)
  // Four pairs of opposing directions share a single distance correction.
  function horizon(site,base,stride,grade){
    const near=site+stride*2,far=site+stride*9
    const local=distances[near]<limit?(altitude[near]-base)*halfStep:0
    const distant=distances[far]<limit?(altitude[far]-base)/(9*spacing):0
    return Math.max(0,Math.max(0,local,distant)+Math.min(0,grade))
  }
  return (color,site,distance,cover,patch,across,along,natural)=>{
    const level=altitude[site],x=across*halfStep,z=along*halfStep,grade=x*x+z*z
    const near=smooth(44,94,distance),fade=near*(1-smooth(reach-118,reach-32,distance))
    const heightDelta=(altitude[site-1]+altitude[site+1]+altitude[site-width]+altitude[site+width])*.25-level
    const drainage=heightDelta/spacing
    const hollow=smooth(.004,.098,drainage),spur=smooth(.004,.089,-drainage)
    const canopy=smooth(.23,.78,cover),open=1-.76*canopy
    const meadow=natural?fade:0
    if(meadow>0){
      const high=smooth(0,height,level-box.min.y)
      const stone=smooth(.13,.68,grade+(patch-.5)*.15+high*.08+.064*spur)
      color.lerp(rock,stone*open*meadow*(dry?.37:.48))
      const equator=MathUtils.clamp((x*equatorX+z*equatorZ)*3.2,-1,1)
      const shelter=.144*hollow-.074*spur+(.45-high)*.089
      const warmth=meadow*open*((patch-.5)*.39+.24*equator-shelter)*(wet?.48:1)
      const value=1+meadow*((patch-.5)*.24-(dry?.39:wet?1.02:.64)*shelter-(wet?.055:0))
      color.r*=value+warmth
      color.g*=value-.09*warmth
      color.b*=value-.49*warmth
    }
    let shadow=0
    if(occlude&&distance<reach-50){
      const column=site%width,edge=Math.min(column,width-1-column),base=level+.45
      const strength=near*(1-smooth(reach-165,reach-50,distance))
      if(edge>=9){
        const screen=horizon(site,base,1,x)+horizon(site,base,-1,-x)
          +horizon(site,base,width,z)+horizon(site,base,-width,-z)
          +Math.SQRT1_2*(horizon(site,base,width+1,x+z)+horizon(site,base,-width-1,-x-z)
            +horizon(site,base,width-1,z-x)+horizon(site,base,1-width,x-z))
        const lost=strength*screen/(8+screen)*(wet?.76:.57)
        color.r*=1-lost*1.04
        color.g*=1-lost
        color.b*=1-lost*.85
      }
      let horizonGrade=0
      for(let i=0;i<probes.length;i++){
        const probe=probes[i],index=site+probe.offset
        if(edge<probe.edge||!(distances[index]<limit))break
        horizonGrade=Math.max(horizonGrade,(altitude[index]-base)*probe.inverse)
        if(horizonGrade>=solarSlope+.073)break
      }
      if(probes.length)shadow=strength*smooth(solarSlope-.042,solarSlope+.073,horizonGrade)
    }
    if(landLight){
      // The four normalized channels are cast shadow, water retention,
      // exposed crest and natural ground. No extra texture or draw pass.
      const i=site*4
      landLight[i]=Math.round(255*shadow)
      landLight[i+1]=Math.round(255*meadow*hollow)
      landLight[i+2]=Math.round(255*meadow*spur*open)
      landLight[i+3]=Math.round(255*meadow*(1-.52*canopy))
    }else if(shadow>0)color.multiplyScalar(1-shadow*.34)
  }
}

// Scene intensity includes the current cloud transmission. The whole tile
// set shares a material, so refresh the unit direction only on actual change.
export function bindLandSun(material){
  const light=new Vector4(0,1,0,0),prior=material.onBeforeRender
  let x=0,y=1,z=0
  material.onBeforeRender=function(renderer,scene,camera,geometry,object,group){
    prior?.call(this,renderer,scene,camera,geometry,object,group)
    const {sunOffset,sun}=scene.userData
    if(!sunOffset||!sun){light.w=0;return}
    if(sunOffset.x!==x||sunOffset.y!==y||sunOffset.z!==z){
      x=sunOffset.x;y=sunOffset.y;z=sunOffset.z
      const scale=1/Math.max(.0001,Math.sqrt(x*x+y*y+z*z))
      light.set(x*scale,y*scale,z*scale,0)
    }
    light.w=MathUtils.clamp((sun.intensity-.41)/2.37,0,1)
  }
  return light
}

// Reuse the two cover readings for metre-scale surface relief. The grid
// supplies sky visibility, curvature and the solar horizon. Only exposed
// slopes need the additional stratified projection, with explicit gradients
// so grazing angles and nonuniform branches remain well filtered.
export function landformShader(native,sand,clouds){
  const f=native?'let':'float',u=native?'vec2f':'vec2',v=native?'vec3f':'vec3'
  const du=native?'let':'vec2',dv=native?'let':'vec3'
  const ddx=native?'dpdx':'dFdx',ddy=native?'dpdy':'dFdy'
  const sample=native?'textureSampleGrad(soil,soilFilter,':'textureGrad(coverSoil,'
  return `{
    ${dv} surface=norm/max(length(norm),.0001);
    ${f} sunlit=max(0.,dot(surface,landSun.xyz));
    ${f} direct=landSun.w*sunlit;
    ${f} shadow=terrainLight.x*direct/(.39+direct);
    ${f} cool=landSun.w*(1.-smoothstep(.02,.51,sunlit));
    ${f} incline2=dot(surface.xz,surface.xz);
    ${f} slopeMask=terrainLight.w*smoothstep(.001,.073,incline2);
    ${f} sheltered=terrainLight.y*(1.18-.41*broad);
    ${f} crest=terrainLight.z*(.81+.38*fine);
    landTint+=crest*${v}(.116,.068,.014)-sheltered*${v}(.105,.068,.031)
      -cool*slopeMask*${v}(.087,.023,-.051);
    landTint*=${v}(1.)-shadow*${v}(1.05,.94,.76);
    ${clouds?`landTint*=1.+(terrainCloud-1.)*terrainLight.w*(1.-terrainLight.x)
      *sunlit/(.29+sunlit)*(1.-smoothstep(.13,.59,incline2));`:''}

    ${f} elevation=1.32*broad+.17*fine;
    ${f} hx=${ddx}(elevation);
    ${f} hy=${ddy}(elevation);
    ${f} pixel2=max(dot(dx,dx),dot(dy,dy));
    ${f} detail=slopeMask*(1.-smoothstep(2.,42.,pixel2));
    if(detail>.001){
      ${dv} tx=cross(dy,surface);
      ${dv} ty=cross(surface,dx);
      ${f} det=dot(dx,tx);
      ${f} inverseArea=det/max(1.e-14,det*det+.018*dot(dx,dx)*dot(dy,dy));
      ${dv} gradient=(tx*hx+ty*hy)*inverseArea;
      landSlope=gradient*(detail*.14/max(.14,length(gradient)));
      ${du} dip=${u}(.46,${sand?'-1.3':'-2.96'});
      ${du} bed=(point.xz+point.y*dip)/711.;
      ${f} stratum=${sample}bed,(dx.xz+dx.y*dip)/711.,(dy.xz+dy.y*dip)/711.).a;
      ${f} crag=smoothstep(.047,.31,incline2);
      ${f} seam=smoothstep(.42,.74,stratum+.24*(broad-.5))-.38;
      ${f} mineral=detail*seam*(.24+.76*crag);
      landTint+=mineral*${v}(${sand?'.23,.16,.082':'.31,.18,.065'});
    }
  }`
}
