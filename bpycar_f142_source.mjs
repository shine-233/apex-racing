/** Retain the control grids and individual parts before the game's renderer merges them.
 * Chromium provides a local canvas for the tyre moulds, instruments and switch legends.
 */
import {collectAssemblies} from './bpycar_collect.mjs'

const hooks={
  'models.js':[
    ['      mergeWheel(axle);continue','      continue'],
    ['    if(!formula||genericFormula)box(body,black,0,0.11,0,width','    if(car.id!==34&&(!formula||genericFormula))box(body,black,0,0.11,0,width'],
    ['    const {flap,spoiler,formulaWing,activeWing,cornerAero,steeringWheel,shiftLever,coolingFan,driver,driverTorso,grip,helmet,navigator,suspension}=body.userData',
     '    if(globalThis.apexAuthoring)return {root,body,wheels,paint,glass,red,white,black,silver};const {flap,spoiler,formulaWing,activeWing,cornerAero,steeringWheel,shiftLever,coolingFan,driver,driverTorso,grip,helmet,navigator,suspension}=body.userData']
  ],
  'sculpt.js':[
    ['if(!low&&parent.userData.steeringWheel&&!parent.userData.helmet)streetDriver(config)','if(!globalThis.apexAuthoring&&!low&&parent.userData.steeringWheel&&!parent.userData.helmet)streetDriver(config)']
  ],
  'ferrari458.js':[
    ['  const tools=coachTools({parent,silver,low})','  globalThis.F142.parent=parent;const tools=coachTools({parent,silver,low})'],
    ['  frames.frame(tools,pillar)','  globalThis.F142.cut("Canopy");frames.frame(tools,pillar)'],
    ['      const deck=loft(paint,','      globalThis.F142.cut("Deck",side);const deck=loft(paint,'],
    ['      const wall=loft(paint,','      globalThis.F142.cut(start===doorStart?"Door skin":start===nose?"Front wing":"Rear quarter",side);const wall=loft(paint,'],
    ['    sillTray(tools,','    globalThis.F142.cut("Wheel wells",side);sillTray(tools,'],
    ['      loft(cavity,88,18,','      globalThis.F142.take(end<0?{frontLiner:liner}:{rearLiner:liner},side);loft(cavity,88,18,'],
    ['    for(const [start,end,material] of','    globalThis.F142.cut("Roof",side);for(const [start,end,material] of'],
    ['    const sideGlass=loft(glass,66,30,pane)','    globalThis.F142.cut("Door glass",side);globalThis.F142.take({pane},side);const sideGlass=loft(glass,66,30,pane)'],
    ['    loft(paint,68,17,sill)','    globalThis.F142.cut("Sill",side);globalThis.F142.take({sill},side);loft(paint,68,17,sill)'],
    ['    italiaButtress(kit,','    globalThis.F142.cut("Shoulder inlet",side);italiaButtress(kit,'],
    ['    if(!low)italiaDoor(kit,side)','    globalThis.F142.cut("Door seals",side);if(!low)italiaDoor(kit,side)'],
    ['    const stalk=[pillar','    globalThis.F142.cut("Mirror",side);const stalk=[pillar'],
    ['  const cover=loft(glass,59,54,hatch)','  globalThis.F142.cut("Engine glass");globalThis.F142.take({hatch});const cover=loft(glass,59,54,hatch)'],
    ['  loft(cavity,43,40,bay)','  globalThis.F142.cut("Engine bay");loft(cavity,43,40,bay)'],
    ['    loft(carbon,26,14,shield)','    globalThis.F142.take({shield});loft(carbon,26,14,shield)'],
    ['    const casting=(along,across,rise=0)=>','    globalThis.F142.cut("V8 bank",side);const casting=(along,across,rise=0)=>'],
    ['    loft(enamel,48,19,','    globalThis.F142.take({casting:(u,v)=>casting(u,2*v-1)},side);loft(enamel,48,19,'],
    ['    const pod=(along,ratio,rise=0)=>','    globalThis.F142.cut("Headlamp",side);clear.userData.lampCover=true;const pod=(along,ratio,rise=0)=>'],
    ['    coveredProjector(parent,','    globalThis.F142.take({pod,projector},side);coveredProjector(parent,'],
    ['    loft(screen,27,8,duct)','    globalThis.F142.take({duct},side);loft(screen,27,8,duct)'],
    ['      loft(silver,13,6,vane)','      globalThis.F142.take({["diode"+diode]:vane},side);loft(silver,13,6,vane)'],
    ['    loft(screen,32,9,slot)','    globalThis.F142.take({slot},side);loft(screen,32,9,slot)'],
    ['  const face=(east,amount,project=0)=>','  globalThis.F142.cut("Front bumper");const face=(east,amount,project=0)=>'],
    ['  loft(meshwork,104,24,','  globalThis.F142.cut("Front screen");globalThis.F142.take({grille:(u,v)=>grille(2*u-1,v)});loft(meshwork,104,24,'],
    ['    loft(carbon,44,11,vane)','    globalThis.F142.cut("Aero blade",side);globalThis.F142.take({vane},side);loft(carbon,44,11,vane)'],
    ['  italiaBadge(kit,0,','  globalThis.F142.cut("Nose badge");italiaBadge(kit,0,'],
    ['  const contour=table([','  globalThis.F142.cut("Rear apron");const contour=table(['],
    ['  loft(carbon,120,23,','  globalThis.F142.cut("Diffuser");globalThis.F142.take({ramp:(u,v)=>ramp((u*2-1)*.696,v)});loft(carbon,120,23,'],
    ['    loft(meshwork,48,16,exit)','    globalThis.F142.cut("Rear screen",side);globalThis.F142.take({exit},side);loft(meshwork,48,16,exit)'],
    ['    loft(meshwork,63,18,surround)','    globalThis.F142.cut("Rear duct",side);globalThis.F142.take({surround},side);loft(meshwork,63,18,surround)'],
    ['    loft(ruby,23,11,reflector)','    globalThis.F142.take({reflector},side);loft(ruby,23,11,reflector)'],
    ['    italiaLight({loft,strip,side,','    globalThis.F142.cut("Stop lamp",side);pane.userData.lampCover=true;italiaLight({loft,strip,side,'],
    ['  const ring=(material,outer,inner,','  globalThis.F142.take({lens:(u,v)=>lens(u,.1*v)},side);const ring=(material,outer,inner,'],
    ['  roundGrid(loft,meshwork,72,15,housing,true)','  globalThis.F142.cut("Exhaust");roundGrid(loft,meshwork,72,15,housing,true)'],
    ['    tools.outlet([index*.11,.249,depth]', '    globalThis.F142.tips.push([index*.11,.249,depth]);tools.outlet([index*.11,.249,depth]'],
    ['  block(black,[0,0.477,2.115]', '  globalThis.F142.cut("Rear plate");block(black,[0,0.477,2.115]'],
    ['    windscreenArms(parent,car,roof,','    globalThis.F142.cut("Windscreen");windscreenArms(parent,car,roof,'],
    ['    italiaCabin(tools,','    globalThis.F142.cut("Interior");italiaCabin(tools,'],
    ['    grid(leather,36,22,door)','    globalThis.F142.cut("Interior door",side);globalThis.F142.take({inner:door},side);grid(leather,36,22,door)'],
    ['    grid(carbon,32,42,seat)','    globalThis.F142.cut("Seat",side);globalThis.F142.take({seat},side);grid(carbon,48,68,seat)'],
    ['    grid(leather,24,14,base)','    globalThis.F142.take({base},side);grid(leather,36,24,base)'],
    ['  grid(suede,52,16,dash)','  globalThis.F142.cut("Coarse");grid(suede,52,16,dash)'],
    ['  line(black,0.008,roof(1,-0.21,','  globalThis.F142.cut("Interior mirror");line(black,0.008,roof(1,-0.21,'],
    ['oval(silver,[0,1.034,-0.371],[0.111,0.029,0.009])','oval(silver,[0,1.034,-0.371],[0.111,0.029,0.009]);globalThis.F142.cut("")']
  ],
  'ferrari458-detail.js':[
    ['  loft(cavity,19,12,handle)','  globalThis.F142.cut("Door latch",side);globalThis.F142.take({handle},side);loft(cavity,19,12,handle)'],
    ['  italiaBadge(kit,side,','  globalThis.F142.cut("Front wing",side);italiaBadge(kit,side,'],
    ['  loft(screen,20,28,well)','  globalThis.F142.take({shoulderVent:well},side);loft(screen,20,28,well)']
  ],
  'rims.js':[
    ['}else wheelBrake({pivot,axle,side,face,barrel:rim-0.017,front,steel,silver,black,accent,dark,profile,...brakes})',
     '}else {const from=axle.children.length;wheelBrake({pivot,axle,side,face,barrel:rim-0.017,front,steel,silver,black,accent,dark,profile,...brakes});for(const m of axle.children.slice(from))m.userData.bpyWheel="Disc and bell"}'],
    ['      head.rotation.set(angle,-Math.PI/2,-side*Math.PI/2,','      head.userData.bpyWheel="Wheel bolt "+(bolt+1);head.rotation.set(angle,-Math.PI/2,-side*Math.PI/2,']
  ],
  'cockpit.js':[
    ['function batch(group,keepIndices=true,palette){','function batch(group,keepIndices=true,palette){if(globalThis.apexAuthoring)return;'],
    ["  lamps.name='shift-lights';wheel.add(lamps);wheel.userData.revLights=lamps",
     "  wheel.userData.shiftSteps=steps;lamps.name='shift-lights';wheel.add(lamps);wheel.userData.revLights=lamps"],
    ['    }else if(car.id===34){\n      // The passenger-side branch','    }else if(car.id===34){\n      const trimStart=root.children.length; // The passenger-side branch'],
    ['      batch(bridge)\n    }else if(laFerrari){','      bridge.name="F1 bridge";batch(bridge);for(const node of root.children.slice(trimStart))node.userData.bpyTrim=true\n    }else if(laFerrari){'],
    ['        disc(wheel,red,switchX,y,.027,.0135,.014)\n        pad(wheel,red,switchX-.004,y+.004,.033,.011,.033,.006).rotation.z=.786',
     '        const dial=new T.Group();dial.name="Manettino";wheel.add(dial);dial.position.set(switchX,y,.027);disc(dial,red,0,0,0,.0135,.014)\n        pad(dial,red,-.004,.004,.006,.011,.033,.006).rotation.z=.786'],
    ['  const hands=gloves(root,wheel,','  if(globalThis.apexAuthoring){finishLegends();return {root,wheel,cluster,panel,eye:[eyeOffset,eyeHeight(car),eyeDepth(car)]}}const hands=gloves(root,wheel,']
  ]
}

await collectAssemblies('bpycar_f142_geometry.js',hooks,[34],process.argv[2])
