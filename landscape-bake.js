// Keep only immutable CPU arrays between races. Material, GPU attributes,
// fog bindings, camera callbacks and HD replacements stay owned by the scene.
// The limit includes index bytes even when several bands share the same grid.
const ridges=new Map(),limit=4*1024*1024
let resident=0

export function ridgeStreams(track,slot,{sun,fog,scale,source},build){
  const key=track.id+'/'+slot
  const previous=ridges.get(key)
  if(previous){
    ridges.delete(key)
    if(previous.index===track.index&&previous.scale===scale&&previous.source===source&&
        (!sun?!previous.sun:previous.sun?.equals(sun))&&(!fog?!previous.fog:previous.fog?.equals(fog))){
      ridges.set(key,previous)
      return previous.data
    }
    resident-=previous.bytes
  }
  const data=build()
  const bytes=data.positions.byteLength+data.colors.byteLength+data.indices.byteLength+(data.offsets?.byteLength??0)
  if(bytes<=limit){
    while(resident+bytes>limit){
      const oldest=ridges.keys().next().value
      resident-=ridges.get(oldest).bytes
      ridges.delete(oldest)
    }
    ridges.set(key,{data,bytes,index:track.index,sun:sun?.clone(),fog:fog?.clone(),scale,source})
    resident+=bytes
  }
  return data
}

// The regular rings use just four lattices, irrespective of the number of
// courses or weather modes. Keep exact double-precision angles for the bake.
const lattices=new Map()
export function ridgeLattice(columns,rows){
  const key=columns*16+rows
  let grid=lattices.get(key)
  if(grid)return grid
  const east=new Float64Array(columns),south=new Float64Array(columns)
  const erosion=new Float64Array(rows+1),indices=new Uint16Array(columns*rows*6)
  for(let row=1;row<=rows;row++)erosion[row]=((rows-row)/(rows-1))**1.28
  let cursor=0
  for(let column=0;column<columns;column++){
    const angle=column*(2*Math.PI)/columns
    east[column]=Math.sin(angle);south[column]=Math.cos(angle)
    const current=column*(rows+1),next=(column+1)%columns*(rows+1)
    for(let row=1;row<=rows;row++){
      const a=current+row,b=next+row
      indices[cursor++]=b;indices[cursor++]=b-1;indices[cursor++]=a
      indices[cursor++]=b-1;indices[cursor++]=a-1;indices[cursor++]=a
    }
  }
  grid={east,south,erosion,indices}
  lattices.set(key,grid)
  return grid
}

