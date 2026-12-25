import {routeRegions} from './landscape-routes.js'
import {standClimate} from './canopy-habitat.js'

const byTerrain=new WeakMap()
const step=26
const blend=(a,b,x)=>a+(b-a)*x
function smooth(a,b,x){
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return t*t*(3-2*t)
}

// Climate sets how strongly dry slopes differ from sheltered ground. The
// site's existing planting survey still controls where vegetation is placed.
const response={chaparral:.98,riviera:.84,orchard:.78,desert:.70,dunes:.62,savanna:.81,
  pasture:.57,humid:.43,sugi:.49,spruce:.45,alps:.66,basalt:.67,caucasus:.55}

// The original hill circuits have no geographic elevation survey. Only the
// vegetation model uses this local frame and temperate growing season.
const localHabitat={A01:[0,39,'riviera'],A02:[0,46,'alps'],A04:[0,47,'mixed']}
export const habitatFor=track=>routeRegions[track.id]??localHabitat[track.id]

// A number selects a mixed hillside atlas. Booleans select either of the
// two simple atlases, leaving the finer roadside mixture to the local biome.
const surveyedMix={DE3:.61,DE2:.58,BE:.58,AT:.66,US5:.3,US8:.3,GB:.3,FR3:.3,A04:.3,JP:.58,IT2:.3,IT:.07}
export const canopyMixture=track=>surveyedMix[track.id]??(track.id==='DE'||track.id==='A02')

// The procedural tree generator starts from either park or alpine heights.
// Match its mature trees to the habitat of the surrounding terrain. Drier
// sites lose more height than spread, leaving stockier exposed crowns.
export function treeForm(track){
  const region=habitatFor(track)?.[2],hill=track.region==='hill'
  const height=region==='dunes'?.48:region==='chaparral'?(hill?.62:.85):
    region==='savanna'?.71:region==='orchard'?(hill?.75:.89):region==='riviera'?.86:
    track.id==='BR2'||track.id==='MY'?1.16:1
  return {height,spread:Math.min(1,Math.sqrt(height))}
}

// Preserve a few glimpses from the road through young trees. The keep,
// wheel hub and tower use the same local frames as landmarks.js. Compute
// this at planting time so cameras, shadows and reflections see one stand.
export function landmarkGrowth(path){
  const id=path?.track.id
  if(id!=='DE2'&&id!=='JP'&&id!=='US')return null
  const castle=id==='DE2',wheel=id==='JP'
  const station=castle?path.track.landmarks.find(mark=>mark.name==='Antoniusbuche').distance-380:wheel?298:4470
  const anchor=path.get(Math.round(station/path.step)),offset=castle?295:wheel?-85:49
  const x=anchor.x+anchor.rx*offset,z=anchor.z+anchor.rz*offset
  const level=anchor.y+(castle?85:wheel?27.5-2.43:38)
  const views=(castle?[18900,18945,18960]:wheel?[207]:[612]).map(distance=>{
    const eye=path.get(Math.round(distance/path.step)),dx=x-eye.x,dz=z-eye.z
    const span=Math.hypot(dx,dz),y=eye.y+1.1
    return {x:eye.x,z:eye.z,y,east:dx/span,south:dz/span,grade:(level-y)/span}
  })
  return (east,y,south,height,width)=>{
    let factor=1
    for(const eye of views){
      const dx=east-eye.x,dz=south-eye.z,along=dx*eye.east+dz*eye.south
      if(along<12||along>100)continue
      const clear=eye.y+along*eye.grade-y
      if(clear>height*1.1)continue
      const side=Math.abs(dx*eye.south-dz*eye.east)
      const radius=.28*width+(castle?.065:.028)*along
      if(side>=radius+2)continue
      // Feather the edges, retain individual height variation and let the
      // lower wall or foot of the tower disappear behind the foreground.
      const young=Math.max(3.2,clear*(.8+.07*Math.sin(.61*east+.37*south)))
      factor=Math.min(factor,blend(young/height,1,smooth(radius-1,radius+2,side)))
    }
    return factor
  }
}

// Keep an opening on either side of the road open all the way to the slope.
// The long axes are oblique to the starting straight. A shorter ripple breaks
// up the boundary between meadow, fringe growth and mature trees.
export function mistwoodCover(east,south){
  const valley=.56*Math.sin(.018*east-.013*south+.46*Math.sin(.009*east+.027*south))
    +.44*Math.cos(.015*east+.023*south)
  const edge=.18*Math.sin(.044*east+.031*south)+.09*Math.cos(.084*east-.05*south)
  return 1-smooth(.07,.59,valley+edge)
}

export function drySeasonResponse(track){
  return response[habitatFor(track)?.[2]]??(track.id==='US9'?.98:track.id==='PT'?.84:.5)
}

// Moisture pockets span the trackside trees, streamed verge and hillside
// panels. The coordinates follow the survey, never the viewer or a tile.
// Use a broad irregular field to break up the shorter bands of local soil.
const fields=new WeakMap()
function moistureField(track){
  if(fields.has(track))return fields.get(track)
  const heading=habitatFor(track)?.[0]??0
  const east=Math.cos(heading),north=Math.sin(heading)
  const seed=Math.imul((track.index??0)+23,1299709)
  const strength=track.id==='IT'?.15:.24+.32*drySeasonResponse(track)
  function cell(x,z){
    let key=Math.imul(x,73856093)^Math.imul(z,19349663)^seed
    key=Math.imul(key^(key>>>16),0x7feb352d)
    key=Math.imul(key^(key>>>15),0x846ca68b)
    return (key^(key>>>16))/2147483648
  }
  function patch(u,v){
    const x=Math.floor(u),z=Math.floor(v),a=u-x,b=v-z
    const s=a*a*(3-2*a),t=b*b*(3-2*b)
    return blend(blend(cell(x,z),cell(x+1,z),s),blend(cell(x,z+1),cell(x+1,z+1),s),t)
  }
  const sample=gridCache((x,z)=>{
    const u=(x*east-z*north)*step,v=(x*north+z*east)*step
    return strength*(patch(u/173,v/122)+.53*patch((u+v)/96+7,(v-u)/114-11))
  })
  fields.set(track,sample)
  return sample
}

export function groveClimate(track,wet){
  const local=standClimate(track,wet),regional=moistureField(track)
  const gain=wet?.68:1
  const bias=track.id==='A04'?-.21:track.id==='A02'?-.17:track.id==='A01'?.42:0
  return (x,z)=>local(x,z)+gain*(bias+interpolate(regional,x/step,z/step))
}

// These are plant communities, not species surveys. Keep measured canopies
// independent of this field. A watered verge at Monza has little in common
// with the alpine vegetation in its distant relief.
export function vergeHabitat(track,wet){
  const [heading,latitude,region]=habitatFor(track)??[0,45,'pasture']
  const park=track.id==='IT'
  const dry=!park&&['chaparral','riviera','orchard','savanna','basalt','dunes'].includes(region)
  const conifers=!park&&['spruce','sugi','alps','mixed'].includes(region)
  const humid=region==='humid'||region==='sugi'
  const exposure=(latitude<0?-1:1)*smooth(4,28,Math.abs(latitude))
  const east=exposure*Math.sin(heading),south=exposure*Math.cos(heading)
  const moisture=wet?.63:1
  const form=dry?'awn':humid?'sedge':conifers?'heath':'clover'
  // Pair the folded leaves and seed heads with a second, offset silhouette.
  // The generated geometry is shared for each form across all track chunks.
  function variation(point){
    return Math.sin(.065*point.x-.094*point.z)+.52*Math.sin(.173*point.x+.058*point.z)>0?1:0
  }
  // slope is the rotation taking +Y onto the supporting verge triangle. Only
  // the projection of its normal onto the local equator direction is needed.
  // Return signed water stress. Keep the same patches in rain and in mirrors.
  function stress(position,slope,shade,soil){
    const {x,y,z,w}=slope
    const facing=2*((x*y-z*w)*east+(y*z+x*w)*south)
    const {x:u,z:v}=position
    const patch=.29*Math.sin(u*.92+v*.63)+.17*Math.sin(v*1.69-u*.84)
    const sun=Math.max(-.44,Math.min(.44,1.59*facing))
    const climate=soil*.73+(dry?.17:humid?-.12:0)*moisture
    return Math.min(1,Math.max(-1,climate+moisture*(sun+patch)-shade*.68))
  }
  return {form,conifers,variation,stress}
}

// Patchiness in a natural stand is stronger than on a landscaped avenue.
// Redistribute the existing random draw rather than sampling again, so that
// the sequence of surveyed trees, heights and bank offsets does not drift.
export function standMixture(track,base){
  const region=habitatFor(track)?.[2]
  const rate=track.id==='IT'?base:surveyedMix[track.id]??({spruce:.67,sugi:.48,alps:.62,humid:.035,orchard:.11,
    chaparral:.085,riviera:.24,savanna:.04,dunes:.17,pasture:.159})[region]??base
  const width=Math.min(rate,1-rate)*(track.id==='IT'?.27:.78)
  return (x,z,roll,shape)=>{
    const stand=.61*Math.sin(.036*x+.067*z)+.39*Math.sin(.086*x-.029*z)
    const density=rate+width*stand
    if(roll<density)return 2
    const upright=.44+.22*Math.sin(.024*x+.057*z+2.12*stand)
    // When conifers are less common than the original planting pass, the
    // interval [density, base) becomes broadleaf. Remap just that interval
    // to avoid selecting only spreading crowns, without extra random draws.
    const outline=shape===undefined?(roll-density)/(1-density):roll<base?(roll-density)/(base-density):shape
    return outline<upright?1:0
  }
}

// Keep recent grid samples in a fixed-size table. A collision replaces
// one entry, and both coordinates must match before a value can be reused.
function gridCache(sample){
  const size=4096,columns=new Int32Array(size),rows=new Int32Array(size)
  const values=new Float64Array(size).fill(NaN)
  return (east,south)=>{
    const slot=(Math.imul(east,73856093)^Math.imul(south,19349663))&(size-1)
    if(columns[slot]===east&&rows[slot]===south&&!Number.isNaN(values[slot]))return values[slot]
    const value=sample(east,south)
    columns[slot]=east;rows[slot]=south;values[slot]=value
    return value
  }
}

function interpolate(sample,u,v){
  const x=Math.floor(u),z=Math.floor(v)
  const top=blend(sample(x,z),sample(x+1,z),u-x)
  const bottom=blend(sample(x,z+1),sample(x+1,z+1),u-x)
  return blend(top,bottom,v-z)
}

export function vegetationLight(track,land){
  const region=habitatFor(track)
  if(!region)return
  let tint=byTerrain.get(land)
  if(tint)return tint
  const [heading,latitude]=region,gain=drySeasonResponse(track)
  const climate=moistureField(track)
  const facing=latitude>=0?1:-1
  const equatorX=facing*Math.sin(heading),equatorZ=facing*Math.cos(heading)
  const aspectStrength=smooth(3,29,Math.abs(latitude))
  const altitude=gridCache((east,south)=>land.groundAt(east*step,south*step))
  const zone=gridCache((east,south)=>{
    const x0=altitude(east-1,south),x1=altitude(east+1,south)
    const z0=altitude(east,south-1),z1=altitude(east,south+1)
    const here=altitude(east,south)
    const dx=(x1-x0)/(2*step),dz=(z1-z0)/(2*step)
    const recess=(x0+x1+z0+z1)*.25-here
    const towardEquator=-(equatorX*dx+equatorZ*dz)
    const stress=smooth(.09,.46,Math.hypot(dx,dz))*.26
      +(smooth(-.28,.28,towardEquator)-.5)*1.12*aspectStrength
      -(smooth(-3,4,recess)-smooth(-3,4,0))*.74
    // Regional moisture modulates the response to slope and drainage.
    // Level ground keeps its base height and colour, and a wet patch can
    // soften exposure without reversing which side faces the equator.
    return stress===0?0:gain*(stress+.86*Math.abs(stress)*climate(east,south))
  })
  tint=(color,east,south,cover,wet)=>{
    const dry=interpolate(zone,east/step,south/step)*(1-.57*cover)*(wet?.64:1)
    color.r*=1+.24*dry
    color.g*=1-.095*dry
    color.b*=1-.3*dry
    return 1-.21*dry
  }
  byTerrain.set(land,tint)
  return tint
}
