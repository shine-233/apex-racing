# Monza driving-light timing sensors

The driving-light road patch now carries the opaque housings already placed by
`monza-detail.js` at the speed trap and the two split sectors. Each station
uses the existing `speedTrap` and `sectors` distances from the track catalog,
so a lap seam or a route with a different sampling step keeps the same local
placement. The small cable loops remain part of the visible road capture.

Only the four-sided roadside housings and their high-detail caps enter the
driving BVH. The change does not touch the road, fence, runoff, launch, or
checker geometry.
