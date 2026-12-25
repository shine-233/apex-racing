// The Drive constructor freezes the race length. Recorded results and race maps
// may also be opened with snapshots made before custom-length events existed.
export function eventLaps(sim) {
  const laps = sim?.raceLaps ?? sim?.settings?.raceLaps
  return Number.isInteger(laps) && laps >= 1 && laps <= 30 ? laps : 3
}
export const gridColors = Object.freeze([
  '#ffaf17','#2672df','#c72a19','#dedfed','#39ad82','#9a65e8','#17b8dd','#f15f9f','#98c339'
])
