import {BufferAttribute,BufferGeometry} from 'three'

// A grid uses two views of each intact surface. The renderer sees the
// original shared vertices. Collision, pane islands and reflection sections
// address independent triangle corners, in their original order.
const restPanels=new WeakMap()
export const restPanelGeometry=geometry=>restPanels.get(geometry)??geometry
export const sharedPanel=geometry=>restPanels.get(geometry)

// The renderer owns attribute lifetimes, so each writable panel gets its
// own attributes. Position and normal arrays detach on the first write.
// Tint, carbon and finish masks remain immutable even during a dent.
export function collisionPanel(rest){
  const geometry=new BufferGeometry()
  geometry.userData={...rest.userData}
  const mirrors=rest.userData.mirrorParts
  if(mirrors)geometry.userData.mirrorParts=mirrors.map(part=>({...part}))
  for(const [name,source] of Object.entries(rest.attributes)){
    const {array,itemSize,normalized}=source
    const attribute=new BufferAttribute(array,itemSize,normalized)
    attribute.gpuType=source.gpuType
    geometry.setAttribute(name,attribute)
  }
  return geometry
}

export function gridPanel(rest,indices,vertices){
  if(!indices){
    restPanels.set(rest,rest)
    return rest
  }
  // A trimmed grid can contain vertices no longer used by any face. Compact
  // by source index, never by proximity, so cuts, seams and hard edges survive.
  const remap=new Uint32Array(vertices),first=new Uint32Array(vertices)
  let count=0
  for(let corner=0;corner<indices.length;corner++){
    const vertex=indices[corner]
    if(!remap[vertex]){
      first[count]=corner
      remap[vertex]=++count
    }
    indices[corner]=remap[vertex]-1
  }
  const render=new BufferGeometry()
  render.setIndex(new BufferAttribute(indices,1))
  for(const [name,source] of Object.entries(rest.attributes)){
    const {array,itemSize,normalized}=source
    const data=new array.constructor(count*itemSize)
    let cursor=0
    for(let vertex=0;vertex<count;vertex++){
      const start=first[vertex]*itemSize
      for(let lane=0;lane<itemSize;lane++)data[cursor++]=array[start+lane]
    }
    const attribute=new BufferAttribute(data,itemSize,normalized)
    attribute.gpuType=source.gpuType
    render.setAttribute(name,attribute)
  }
  restPanels.set(render,rest)
  return render
}
