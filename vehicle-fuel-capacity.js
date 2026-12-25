// Player tank capacities in litres. Names stay stable when catalogue IDs move.
const tanks=new Map([
  ['Koenigsegg|Jesko Absolut',72],
  ['Ferrari|458 Italia',86],
  ['Mazda|MX-5',45],
  ['Volkswagen|Golf GTI',50]
])
export function playerFuelCapacity(car){
  return tanks.get(car.brand+'|'+car.name)??Math.max(35,car.mass*.035)
}
