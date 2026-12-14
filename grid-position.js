export function gridPosition(path,index){
  const lane=index===-1?0:index%2?1:-1
  const distance=index<0?(index+1)*8:9+index*8
  const width=path.get(Math.floor(distance/path.step)).width??path.track.width
  return {lane,distance,width,side:lane*Math.min(2,width*0.48)}
}
