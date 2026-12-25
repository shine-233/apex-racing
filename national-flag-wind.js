// These parameters describe the visible fabric, with lengths in metres.
// The 8.3 m/s extension threshold is an estimate for this display cloth.
export function shapeNationalFlag(position,{columns,rows,height,width,bearing,variation,wet},clock,wind){
  const speed=Math.hypot(wind?.x??0,wind?.z??0)
  const lift=Math.min(1,speed/8.3)
  const phase=clock-variation*.64,step=width/columns
  // Keep angular speed independent of instantaneous gust strength. Scaling
  // elapsed race time by that strength made a late gust skip entire folds.
  const travel=phase*(wet?5.56:6.7)+.58*Math.sin(phase*1.75)
  const angle=speed>1e-6?Math.atan2(-wind.z,wind.x)-bearing:0
  const cos=Math.cos(angle),sin=Math.sin(angle)
  for(let row=0;row<=rows;row++){
    const origin=(.5-row/rows)*height,start=row*(columns+1)
    let along=0,y=origin,across=0
    position.setXYZ(start,0,y,0)
    for(let column=1;column<=columns;column++){
      const t=(column-.5)/columns,fold=12.3*t-travel+origin*.62
      const tilt=(1-lift)*1.47*(1-Math.exp(-9.5*t))+.15*lift*t
      const ruffle=lift*(wet?.44:.61)*(.18+.82*t)*(Math.cos(fold)+.28*Math.sin(fold*1.63-origin))
      const slope=-Math.sin(tilt)+.1*lift*t*Math.sin(fold+phase*.19)
      const advance=Math.cos(tilt),distance=step/Math.hypot(advance,slope,ruffle)
      along+=distance*advance;y+=distance*slope;across+=distance*ruffle
      position.setXYZ(start+column,cos*along+sin*across,y,-sin*along+cos*across)
    }
  }
}

