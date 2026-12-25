// Slope and edge bevels of the concrete wall cap. Distances start on the
// vertical road-facing surface, with positive lateral offsets going outwards.
export const montereyCopingProfile=[[0,1],[.021,1.02],[.318,1.01],[.34,.99]]

// The mesh and the driving ray patch use identical steel rope edges. Leave
// the net itself permeable to light rather than shadowing it as a solid wall.
export const montereyCableProfile=[[0,3.71,3.76],[-.41,4.49,4.54]]
