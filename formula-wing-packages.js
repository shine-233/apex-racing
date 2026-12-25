// Car coordinates in metres. Keep the SF-24's stations in sync with the
// leading-edge tape, fasteners and outer vane in sf24-blender.py.
export function frontEndplates(id,nose,{panel,grid,tube,low,shell,accent,carbon}){
  const w11=id===4,sf24=id===2
  const crown=w11?[[.517,.291],[.423,.292],[.34,.286],[.235,.222]]:
    sf24?[[.529,.246],[.429,.242],[.247,.195]]:
    [[.543,.265],[.469,.266],[.383,.254],[.303,.224],[.221,.183]]
  const [length,height]=crown[0],heel=w11?.556:length
  // The W11's tall leading corner rolls away behind the last element.
  const trailing=w11?[[.556,.15],[.554,.173],[.549,.191],[.535,.221],[.522,.25],[.518,.269]]:[]
  const at=([z,y])=>[z-nose,y]
  const contour=[[.102,.102],[.119,.074],[.162,.07],[heel-.013,.071],[heel,.086],
    ...trailing,...crown,[.131,.153],[.11,.132]].map(at)
  const trim=[...crown,[.14,.155]]
  const stripe=[...trim.map(([z,y])=>[z-.005,y-.009]),
    ...trim.reverse().map(([z,y])=>[z-.005,y-.023])].map(at)
  for(const side of [-1,1]){
    panel(shell,side*.981,contour).name='front-endplate'
    panel(accent,side*.988,stripe,.003)
    tube(carbon,.009,[[side*.991,.083,.124-nose],[side*.989,.074,.289-nose],[side*.987,.076,heel-.012-nose]])
    if(low)continue
    // The footplate on the W11 curls up from the skid. On the newer
    // endplates the diveplane sits higher, leaving the heel exposed.
    grid(carbon,8,16,(across,along)=>{
      const flare=Math.sin(Math.PI*along)**.55
      const x=.985+.014*across*flare
      const y=w11?.089+.021*along+.013*flare*across**2:
        .123+(height-.198)*along+.017*flare*across
      return [side*x,y,.165+(heel-.2)*along-nose]
    }).name=w11?'w11-footplate':'front-diveplane'
    if(id===1){
      // A second, short surface projects from the lower aft corner.
      grid(carbon,3,10,(across,along)=>[side*(.985+.014*across),
        .099+.034*along**2+.006*across,.396+.14*along+.019*across*(1-along)-nose]
      ).name='rb19-heel-winglet'
    }
  }
}

export function rearWingSections(car){
  const w11=car.id===4,sf24=car.id===2
  const rearSpan=w11?.523:.607,rearHeight=w11?.747:.73
  const flapSpan=rearSpan-(w11?.01:.007)
  // Both spoons end at the same 42 mm shoulder to preserve the bearing
  // position, but reach it at different rates across the span.
  const shoulder=w11?e=>.012*e**2:sf24?e=>-.034+.076*e**2*(2-e**2):e=>-.009+.051*e**3
  const sweep=w11?0:sf24?-.012:.013
  function mainFoil(e){
    const up=shoulder(e),offset=sweep*(1-e*e)
    return [2.243+.081*e**2+offset,rearHeight+up,.321-.045*e-offset,.098-.56*up,.024,.042]
  }
  function flap(e){
    const chord=.224-.025*e+(car.length/2-2.746)*(1-e**2)
    return [2.522+.019*e,rearHeight+.126+shoulder(e)*.44,chord,.102-.028*e**3,.014,.025]
  }
  // The lower stations carry the beam tips and rain lights. Above them
  // the RB19 has a recessed shoulder, the SF-24 a continuous swept edge.
  const outline=w11?null:[
    [2.108,2.357,.493,.273],[2.142,2.414,.517,.441],[2.214,2.512,.577,.621],
    [2.272,2.612,rearSpan,.717],[2.302,2.663,rearSpan,.789],
    ...(sf24?[[2.375,2.722,rearSpan,.856],[2.447,2.749,rearSpan,.932],[2.509,2.745,rearSpan,.962]]:
      [[2.401,2.722,rearSpan,.856],[2.475,2.735,rearSpan,.874],[2.515,2.743,rearSpan,.894],
        [2.493,2.749,rearSpan,.932],[2.534,2.745,rearSpan,.962]])
  ]
  return {rearSpan,rearHeight,flapSpan,mainFoil,flap,outline}
}

// The saw cuts lie above the swept volume of the DRS end caps. The three
// vanes below the plate are separate surfaces with overlapping side views.
export function w11Endplate(side,span,{panel,grid,carbon,low}){
  const serrations=[]
  for(let i=0;i<4;i++){
    const z=2.734-.036*i
    serrations.push([z,.979],[z-.025,.96],[z-.029,.979])
  }
  panel(carbon,side*span,[[2.145,.321],[2.341,.321],[2.555,.653],[2.747,.678],
    [2.747,.979],...serrations,[2.279,.979],[2.219,.769]]).name='rear-endplate'
  for(let i=0;i<3;i++){
    const start=2.515+.049*i
    grid(carbon,low?3:8,low?3:7,(along,drop)=>{
      const overhang=i===0?.127:.021
      const x=span+drop*(.032-.011*i)+.004*Math.sin(Math.PI*along)
      const y=.687-drop*(.163-.028*i-.022*along-(i?.019*Math.sin(Math.PI*along):0))
      const z=start+.077*along+drop*(.039+overhang*along**2)
      return [side*x,y,z]
    }).name='w11-hanging-vane'
  }
  if(low)return
  for(let i=0;i<4;i++){
    grid(carbon,2,8,(across,along)=>[side*(span+.004+.014*across),
      .704+.034*i+.039*along**2+.005*across,2.56+.176*along+.008*across]
    ).name='w11-upwash-strake'
  }
}

export function rearWingSupports(id,centreSection,{panel,grid,wingSkin,carbon,black,low}){
  if(id===4){
    for(const side of [-1,1]){
      panel(black,side*.113,[[1.973,.36],[2.11,.351],[2.398,.616],[2.456,.759],
        [2.491,.783],[2.484,.802],[2.416,.79],[2.382,.763],[2.332,.65]],.022).name='w11-wing-pillar'
    }
    return
  }
  // One curved bridge between the beam-wing feet, clear of the inclined
  // exhaust. The feet sit at x = +/-113 mm on both modern chassis.
  const centreY=z=>.418+.052*(z-2.108)/.281
  const arch=(angle,depth,wall=0)=>{
    const rise=Math.cos(angle),r=.113-.011*rise+wall
    return [r*Math.sin(angle),centreY(depth)+r*rise-.055*Math.sin(angle)**2,depth]
  }
  grid(black,low?8:18,low?8:20,(around,across)=>{
    const a=around*2*Math.PI
    return arch((across-.5)*Math.PI,2.28+.072*Math.cos(a),.009*Math.sin(a))
  },true).name='rear-pylon-arch'
  const sf24=id===2
  const foot=depth=>arch(0,depth).slice(1).reverse()
  const seat=f=>wingSkin(centreSection,f,0)
  panel(black,0,[foot(2.224),foot(2.339),[2.384,.622],seat(sf24?.61:.56),
    seat(.4),seat(sf24?.21:.14),[2.267,.623]],sf24?.028:.022).name='rear-centre-pillar'
  if(!sf24)return
  for(const side of [-1,1]){
    // Root each short vane on the curved surround, not the exhaust shell.
    const vane=(around,span)=>{
      const a=around*2*Math.PI,f=(1-Math.cos(a))*.5
      const z=2.238+.092*f+.013*span*(1-f)
      const [x,y]=arch(.79,z)
      return [side*(x+span*(.093-.012*f)),y+.017*span**2-.007*Math.sin(Math.PI*f)+.003*Math.sin(a),z]
    }
    const columns=low?8:16
    grid(carbon,columns,low?3:7,vane,true).name='sf24-pylon-winglet'
    grid(carbon,columns/2,1,(along,face)=>vane((face?-.5:.5)*along,1)).name='sf24-pylon-cap'
  }
}
