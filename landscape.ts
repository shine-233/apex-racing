import {BufferAttribute, type BufferGeometry, type Mesh, type Object3D} from 'three'
import {projectRidge} from './landscape-projection.js'

type Density = {geometry:BufferGeometry, full:number, reduced:number}
const densities=new WeakMap<Object3D,Density[]>()

// Select shared azimuths by their worst error across all radial bands. A
// summit near the course can sit at a different bearing from a far ridge.
// Keeping one peak for an entire column aliases those layers into one wedge.
export function reduceLandscapeAzimuths(columns:number,rows:number,slopes:Float32Array,slots:Uint16Array,colors?:Float32Array):number[] {
  if(!Number.isSafeInteger(columns)||columns<6||columns%3||!Number.isSafeInteger(rows)||rows<2||slots.length!==columns*rows||
      (colors!==undefined&&colors.length!==slots.length*3))
    throw new RangeError('Expected a complete polar terrain grid with one-third angular reduction')
  const target=columns/3,reach=4
  // A bearing's salience is its largest departure, in any depth band, from the
  // line through its two source neighbours. Colour changes count at .15.
  const salience=new Float64Array(columns+reach-1)
  for(let i=0;i<columns;i++) {
    const a=(i+columns-1)%columns,b=(i+1)%columns
    let error=0
    for(let row=1;row<rows;row++) {
      const base=row*columns,mid=slots[base+i],left=slots[base+a],right=slots[base+b]
      error=Math.max(error,Math.abs(slopes[mid]-(slopes[left]+slopes[right])/2))
      if(colors)for(let channel=0;channel<3;channel++)
        error=Math.max(error,Math.abs(colors[3*mid+channel]-(colors[3*left+channel]+colors[3*right+channel])/2)*.15)
    }
    salience[i]=error
  }
  // For n steps of one to four sectors the bearing is 4*n minus the
  // accumulated shortfall. A closed ring can spend only 4*target-columns
  // (= target) sectors on shortfall. Store just that range, plus three
  // unreachable entries on the left for the four gap choices. The lower
  // bound advances by three once active, so no row clearing is needed.
  salience.copyWithin(columns,0,reach-1)
  let best=-Infinity,chosen:number[]=[]
  let score=new Float64Array(target+4),following=new Float64Array(target+4)
  const from=new Uint8Array(target*(target+1))
  for(let start=0;start<reach;start++) {
    score.fill(-Infinity);following.fill(-Infinity);score[3]=salience[start]
    for(let count=1;count<target;count++) {
      const low=Math.max(0,3*count-2*target),high=Math.min(target,3*count)
      const row=count*(target+1),bearing=start+4*count
      for(let n=low;n<=high;n++) {
        // A small gap² penalty keeps level coastlines evenly sampled. Strict
        // comparisons preserve the first (shortest) gap when scores tie.
        let value=score[n]-1e-6,step=1
        const two=score[n+1]-4e-6,three=score[n+2]-9e-6,four=score[n+3]-16e-6
        if(two>value){value=two;step=2}
        if(three>value){value=three;step=3}
        if(four>value){value=four;step=4}
        following[n+3]=value+salience[bearing-n];from[row+n]=step
      }
      const swap=score;score=following;following=swap
    }
    for(let gap=1;gap<=reach;gap++) {
      let n=target-reach+gap
      const value=score[n+3]-gap*gap*1e-6
      if(!(value>best))continue
      best=value;chosen=[]
      for(let count=target-1;count>=0;count--){
        chosen.push((start+4*count-n)%columns)
        n+=from[count*(target+1)+n]-reach
      }
    }
  }
  return chosen.sort((a,b)=>a-b)
}

// Keep both draw ranges in a single immutable index stream. Switching quality
// never allocates a GL buffer and disposal follows the existing GLB owner.
function detailRanges(mesh:Mesh):Density|undefined {
  const geometry=mesh.geometry, index=geometry.index
  const {position,uv,color}=geometry.attributes
  if(!index || !uv || uv.itemSize!==2 || uv.count!==position.count)return
  const cols=Number(mesh.userData.columns) || position.count-index.count/6
  const rows=position.count/cols
  if(!Number.isInteger(rows) || rows<3 || rows>128 || !Number.isInteger(cols) || cols<18 || cols%3 ||
      (mesh.userData.rows!=null && mesh.userData.rows!==rows) ||
      position.count>65535 || index.count!==(rows-1)*cols*6)return
  // The glTF exporter may reorder vertices. Recover their polar grid location
  // from each angular heading and row coordinate, without assuming index order.
  const slots=new Uint16Array(position.count).fill(65535)
  const slopes=new Float32Array(position.count)
  const turns=cols/(2*Math.PI)
  let inward=0
  for(let i=0;i<position.count;i++) {
    const row=Math.round(uv.getY(i)*(rows-1))
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    const radius=Math.sqrt(x*x+z*z),scale=uv.getX(i)
    if(!(radius>0) || !(scale>0 && scale<1) ||
        !Number.isFinite(radius+y+color.getX(i)+color.getY(i)+color.getZ(i)))return
    const col=(Math.round(Math.atan2(x,-z)*turns)+cols)%cols
    const offset=row*cols+col
    if(slots[offset]!==65535)return
    slots[offset]=i
    slopes[i]=y/radius
    if(row===0)inward+=radius
    if(row===rows-1)inward-=radius
  }
  // Some exporters invert texture V. Row zero must be the inner skirt.
  if(inward>0)for(let row=0;row<Math.floor(rows/2);row++)for(let col=0;col<cols;col++) {
    const a=row*cols+col,b=(rows-row-1)*cols+col,temp=slots[a]
    slots[a]=slots[b];slots[b]=temp
  }
  // One selected azimuth per three-source-sector budget preserves localized
  // silhouettes independently at every depth band, including the skirt.
  const selected=reduceLandscapeAzimuths(cols,rows,slopes,slots,color.array as Float32Array)
  const full=index.count, reduced=selected.length*(rows-1)*6
  const combined=new Uint16Array(full+reduced)
  // Export and compression are free to reorder triangles. Restore the
  // painter's order for both levels and split each quad across the smaller
  // change in viewing angle to avoid a long crease across a narrow valley.
  let n=0
  function triangulate(columns:number[]) {
    const width=columns.length
    for(let row=rows-2;row>=0;row--)for(let col=0;col<width;col++) {
      const left=columns[col],right=columns[(col+1)%width]
      const a=slots[row*cols+left],b=slots[row*cols+right]
      const c=slots[(row+1)*cols+right],d=slots[(row+1)*cols+left]
      if(Math.abs(slopes[a]-slopes[c])<=Math.abs(slopes[b]-slopes[d])) {
        combined[n++]=a;combined[n++]=b;combined[n++]=c
        combined[n++]=a;combined[n++]=c;combined[n++]=d
      } else {
        combined[n++]=a;combined[n++]=b;combined[n++]=d
        combined[n++]=b;combined[n++]=c;combined[n++]=d
      }
    }
  }
  triangulate(Array.from({length:cols},(_,i)=>i))
  triangulate(selected)
  geometry.setIndex(new BufferAttribute(combined,1))
  geometry.setDrawRange(0,full)
  return {geometry,full,reduced}
}

export function setLandscapeDetail(model:Object3D,full:boolean) {
  const levels=densities.get(model)
  if(levels)for(const level of levels)
    level.geometry.setDrawRange(full?0:level.full,full?level.full:level.reduced)
}

// Keep the existing game-side atmosphere, depth compression and the camera
// transform the course has already registered. GLB only supplies the relief.
// UV.x is the projected/metre ratio. Its difference from the default ratio
// makes the shader move each summit according to its actual distance.
export function attachLandscape(scene:Object3D, model:Object3D):()=>void {
  const rings=scene.children.filter(m=>m.name==='terrain-ridgeline' && (m as Mesh).isMesh) as Mesh[]
  model.visible=false
  // Wet Monaco keeps a translucent RGBA silhouette even when other courses
  // suppress the background. Leave that weather-specific shader unchanged.
  if(!rings.length || rings.some(ring=>ring.geometry.getAttribute('color')?.itemSize===4))return ()=>{}
  const layers:Mesh[]=[]
  model.traverse(node=>{ if((node as Mesh).isMesh) layers.push(node as Mesh) })
  const levels:Density[]=[]
  const used=new Set<number>()
  const replacements=layers.map(mesh=>{
    const match=/^Horizon_([A-Z0-9]+)_([0-2])$/.exec(mesh.name)
    if(!match)throw Error('Unrecognized terrain mesh')
    const order=Number(match[2])-20
    if(used.has(order))throw Error('Duplicate terrain layer')
    used.add(order)
    const ring=rings.find(item=>item.renderOrder===order)
    if(ring?.userData.ridgeSite && ring.userData.ridgeSite!==match[1])throw Error('Mismatched terrain origin')
    const geometry=mesh.geometry
    const {position,color,uv}=geometry.attributes
    if(!ring||!position||!color||position.itemSize!==3||color.itemSize<3||color.itemSize>4||!position.count||position.count!==color.count)
      throw Error('Invalid terrain layer')
    if(model.userData.apexHD && model.userData.apexHD!=='landscape:'+match[1])throw Error('Wrong terrain site')
    // Blender exports opaque vertex colours in a four-channel accessor on
    // some versions. Both the TSL and GLSL paths expect linear RGB triples.
    if(color.itemSize!==3 || color.normalized || !(color.array instanceof Float32Array) || 'isInterleavedBufferAttribute' in color) {
      const rgb=new Float32Array(position.count*3)
      for(let i=0;i<position.count;i++) {
        rgb[i*3]=color.getX(i); rgb[i*3+1]=color.getY(i); rgb[i*3+2]=color.getZ(i)
      }
      geometry.setAttribute('color',new BufferAttribute(rgb,3))
    }
    if(ring.geometry.hasAttribute('mountainParallax')) {
      const range:Record<string,number>={IT:33800,AT:16600,JP:20200,RU:43700,MX:59400}
      const base=Number(mesh.userData.baseScale??(1890/range[match[1]]))
      if(!uv || !Number.isFinite(base) || uv.count!==position.count)throw Error('Invalid terrain distances')
      const shifts=new Float32Array(position.count)
      for(let i=0;i<position.count;i++) shifts[i]=uv.getX(i)-base
      geometry.setAttribute('mountainParallax',new BufferAttribute(shifts,1))
    }
    const lod=detailRanges(mesh)
    if(!lod && (mesh.userData.columns!=null || mesh.userData.rows!=null))throw Error('Invalid terrain grid')
    if(lod)levels.push(lod)
    geometry.deleteAttribute('uv')
    const {routeCenterY,baseScale}=mesh.userData
    const materials=Array.isArray(ring.material) ? ring.material : [ring.material]
    const depths=materials.map(material=>material.depthWrite)
    return {ring,original:ring.geometry,geometry,routeCenterY,baseScale,materials,depths}
  })
  if(!replacements.length) throw Error('No terrain data')
  densities.set(model,levels)
  const visibility=rings.map(ring=>ring.visible)
  for(const ring of rings)ring.visible=false
  const restoreHeight:Array<()=>void>=[]
  for(const {ring,geometry,routeCenterY,baseScale,materials} of replacements) {
    ring.geometry=geometry
    ring.visible=visibility[rings.indexOf(ring)]
    // Draw in authored far-to-near order. A projected foreground vertex can
    // be much closer than its physical location and must not hide the track.
    for(const material of materials)if(material.depthWrite) {
      material.depthWrite=false
      material.needsUpdate=true // refresh the cached WebGPU node material
    }
    if(baseScale>0 && baseScale<1)
      restoreHeight.push(projectRidge(ring,baseScale,baseScale,Number.isFinite(routeCenterY)))
  }
  return ()=>{
    densities.delete(model)
    for(const restore of restoreHeight.reverse())restore()
    for(const {ring,original,materials,depths} of replacements) {
      ring.geometry=original
      materials.forEach((material,i)=>{
        if(material.depthWrite!==depths[i]) {
          material.depthWrite=depths[i]
          material.needsUpdate=true
        }
      })
    }
    rings.forEach((ring,i)=>{ring.visible=visibility[i]})
  }
}
