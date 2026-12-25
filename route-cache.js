// Reuse one immutable route geometry. Keep per-race deposits, spectator zones
// and WeakMap entries on a fresh wrapper, never on the template itself.
export function routeCache(build){
  let template
  return track=>{
    if(!template||template.track!==track)template=build(track)
    return {...template}
  }
}
