// Keep the physics module independent of results, UI and local storage.
// Consumers register lazily, and the car session can be garbage-collected.
const observers=new WeakMap()
export function observeRaceTraffic(sim,observer){
  if(observer)observers.set(sim,observer)
  else observers.delete(sim)
}
export function sampleRaceTraffic(sim){
  observers.get(sim)?.(sim)
}
