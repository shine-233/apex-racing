import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {panelGrid} from './coachkit.js'

export const centreStopCells=16
const mix=(a,b,t)=>a+(b-a)*t
const wave=t=>Math.sin(Math.PI*t)

// The two bars follow the grille instead of sharing a flat rear-facing plane.
// Work in metres measured from the centreline, independent of grille taper.
export function centreStopSurface(kind,along,across,cell=0){
  const rounded=(2*across-1)**6
  if(kind==='frame'||kind==='foot'){
    const station=mix(.014+.022*rounded,.988-.020*rounded,along)
    const width=.0210+.0038*wave(along)
    return [.026+(2*across-1)*width,station,kind==='foot'?.0016:.0063+.0016*wave(across)]
  }
  if(kind==='lens'){
    const station=mix(.069+.025*rounded,.932-.021*rounded,along)
    const width=.0142+.0009*wave(along)
    return [.026+(2*across-1)*width,station,.0105+.0031*wave(across)*(.7+.3*wave(along))]
  }
  if(kind==='cells'){
    const zone=(cell+.5+(along-.5)*(.67+.16*wave(across)))/centreStopCells
    const width=.0098+.0008*wave(zone)
    return [.026+(2*across-1)*width,mix(.116,.882,zone),.0144+.0011*wave(across)*wave(along)]
  }
  // Keep the far view luminous without adding dozens of small triangles.
  return [.026+(2*across-1)*.0105,mix(.111,.886,along),.0145]
}

export function centreStop({patch,make,trace,low,graphite,black,lipstick,red}){
  const part=(kind,u,v,cell)=>trace(...centreStopSurface(kind,u,v,cell))
  const outer=(u,v)=>part('frame',u,v)
  const base=(u,v)=>part('foot',u,v)
  const side=(u,v,t)=>{
    const edge=outer(u,v)
    return base(u,v).map((value,axis)=>mix(value,edge[axis],t))
  }
  patch(graphite,32,6,outer).name='gt3-deck-stop-frame'
  if(low){
    patch(red,24,2,(u,v)=>part('low',u,v)).name='gt3-deck-stop-guide'
    return
  }
  for(const edge of [0,1]){
    patch(black,32,2,(u,t)=>side(u,edge,t)).name='gt3-deck-stop-skirt'
    patch(black,2,6,(t,v)=>side(edge,v,t)).name='gt3-deck-stop-skirt'
  }
  patch(lipstick,32,6,(u,v)=>part('lens',u,v)).name='gt3-deck-stop-lens'
  const cells=Array.from({length:centreStopCells},(_,cell)=>panelGrid(4,4,(u,v)=>part('cells',u,v,cell)))
  const emitters=mergeGeometries(cells)
  for(const geometry of cells)geometry.dispose()
  make(emitters,red).name='gt3-deck-stop-cells'
}
