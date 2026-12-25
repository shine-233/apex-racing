/** Retain the control grids and individual parts before the game's renderer merges them.
 * Chromium provides a local canvas for the tyre moulds, instruments and switch legends.
 */
import {collectAssemblies} from './bpycar_collect.mjs'

const hooks={
  'models.js':[
    ['      mergeWheel(axle);continue','      continue'],
    ['    if(!formula||genericFormula)box(body,black,0,0.11,0,width','    if(car.id!==28&&(!formula||genericFormula))box(body,black,0,0.11,0,width'],
    ['    const {flap,spoiler,formulaWing,activeWing,cornerAero,steeringWheel,shiftLever,coolingFan,driver,driverTorso,grip,helmet,navigator,suspension}=body.userData',
     '    if(globalThis.apexAuthoring)return {root,body,wheels,paint,glass,red,white,black,silver};const {flap,spoiler,formulaWing,activeWing,cornerAero,steeringWheel,shiftLever,coolingFan,driver,driverTorso,grip,helmet,navigator,suspension}=body.userData']
  ],
  'sculpt.js':[
    ['if(!low&&parent.userData.steeringWheel&&!parent.userData.helmet)streetDriver(config)','if(!globalThis.apexAuthoring&&!low&&parent.userData.steeringWheel&&!parent.userData.helmet)streetDriver(config)']
  ],
  'laferrari.js':[
    ['  const kit=coachkit(config,{','  globalThis.F150.parent=parent;globalThis.F150.stations=bodySections;const kit=coachkit(config,{'],
    ['    strip(0,a,0,1,57,40)', '    globalThis.F150.cut("Door skin",side);strip(0,a,0,1,57,40)'],
    ['    strip(b,1,0,1,6,40)', '    globalThis.F150.cut("Rear haunch",side);strip(b,1,0,1,6,40)'],
    ['    grid(screen,36,32,', '    globalThis.F150.cut("Side duct",side);globalThis.F150.take({air:(u,v)=>mouth(u,v,0),edge:(u,v)=>mouth(u,v,1)},side);grid(screen,36,32,'],
    ['  const {roof,pillar,doorJoints}=cabin(', '  globalThis.F150.cut("Canopy");const {roof,pillar,doorJoints}=cabin('],
    ['  grid(inlet,44,23,vent)', '  globalThis.F150.cut("Bonnet");globalThis.F150.take({bonnet:vent});grid(inlet,44,23,vent)'],
    ['  grid(lemon,10,12,badge)', '  globalThis.F150.take({badge,vane:bridge});grid(lemon,10,12,badge)'],
    ['    roadDuct(kit,radiator,intake,', '    globalThis.F150.cut("Front radiator",side);const throat=roadDuct(kit,radiator,intake,'],
    ['    const diverter=(u,v)=>intake(', '    globalThis.F150.take({intake:(u,v)=>throat(u,v,0)},side);const diverter=(u,v)=>intake('],
    ['    grid(lens,68,21,lamp)', '    globalThis.F150.cut("Headlamp",side);globalThis.F150.take({head:lamp,splitter,diverter},side);grid(lens,68,21,lamp)'],
    ['    headlamp(projector,white,false,', '    globalThis.F150.take({projector},side);headlamp(projector,white,false,'],
    ['  smokedPane(grid(glass,62,26,pane)', '  globalThis.F150.cut("Door glass",side);globalThis.F150.take({sideglass:pane},side);smokedPane(grid(glass,62,26,pane)'],
    ['  for(const sign of [-1,1])grid(carbon,25,7,', '  globalThis.F150.cut("Mirror",side);globalThis.F150.take({arm:(u,v)=>arm(u,v,1)},side);for(const sign of [-1,1])grid(carbon,25,7,'],
    ['  doorJoints(side,sill,', '  globalThis.F150.cut("Door seals",side);doorJoints(side,sill,'],
    ['  roadHandle(config,kit,wall,', '  globalThis.F150.cut("Door latch",side);roadHandle(config,kit,wall,'],
    ['  grid(carbon,58,9,sillBlade)', '  globalThis.F150.cut("Door seals",side);globalThis.F150.take({sillBlade},side);grid(carbon,58,9,sillBlade)'],
    ['  grid(lemon,16,13,shield)', '  globalThis.F150.cut("Front wing badge",side);globalThis.F150.take({shield},side);grid(lemon,16,13,shield)'],
    ['  grid(carbon,32,13,scoop)', '  globalThis.F150.cut("Canopy");globalThis.F150.take({snorkel:scoop});grid(carbon,32,13,scoop)'],
    ['    grid(carbon,54,12,buttress)', '    globalThis.F150.cut("Rear wing duct",side);globalThis.F150.take({buttress},side);grid(carbon,54,12,buttress)'],
    ['    sideDuct(kit,', '    globalThis.F150.take({shoulder:(u,v)=>rim(u,v,0),rim},side);sideDuct(kit,'],
    ['      grid(carbon,21,6,louvre)', '      globalThis.F150.take({["louvre"+rib]:louvre},side);grid(carbon,21,6,louvre)'],
    ['    grid(inlet,48,16,bay)', '    globalThis.F150.cut("V12 bank",side);globalThis.F150.take({bay},side);grid(inlet,48,16,bay)'],
    ['  grid(paint,24,42,backbone)','  globalThis.F150.cut("Rear spine");grid(paint,24,42,backbone)'],
    ['  grid(inlet,14,12,rainLamp);','  globalThis.F150.cut("Rain lamp");globalThis.F150.take({rainLamp});grid(inlet,14,12,rainLamp);'],
    ['    grid(mesh,46,13,grille);','    globalThis.F150.cut("Rear screen",side);globalThis.F150.take({grille},side);grid(mesh,46,13,grille);'],
    ['    grid(inlet,57,21,diffuser)','    globalThis.F150.cut("Diffuser",side);globalThis.F150.take({diffuser},side);grid(inlet,57,21,diffuser)'],
    ['    grid(inlet,42,11,tunnel)','    globalThis.F150.take({tunnel},side);grid(inlet,42,11,tunnel)'],
    ['    roundGrid(grid,black,64,9,','    globalThis.F150.cut("Stop lamp",side);globalThis.F150.take({ring},side);roundGrid(grid,black,64,9,'],
    ['      outlet(mouth,.052,.052,', '      globalThis.F150.cut(across>.8?"Outer exhaust":"Inner exhaust",side);globalThis.F150.tips.push(mouth);outlet(mouth,.052,.052,'],
    ['  diffuserFlaps(parent,kit,low)', '  globalThis.F150.cut("Rear aero");diffuserFlaps(parent,kit,low)'],
    ['  kit.showPlate(', '  globalThis.F150.cut("Rear plate");kit.showPlate('],
    ['  if(!low)hybridCabin(kit,', '  globalThis.F150.cut("Interior");if(!low)hybridCabin(kit,'],
    ['roof,pillar,black,silver,white,lemon})','roof,pillar,black,silver,white,lemon});globalThis.F150.cut("")']
  ],
  'coachkit.js':[
    ['    roundGrid(grid,finish,40,7,paddle,true)', '    globalThis.F150.take({release:paddle},side);roundGrid(grid,finish,40,7,paddle,true)'],
    ['  grid(cover,39,14,lid)', '  globalThis.F150.take({plenum:lid},side);grid(cover,39,14,lid)'],
    ['    trim(alloy,count===8?0.019:0.022,pipe,16)', '    globalThis.F150.take({["pipe"+port]:(u,v)=>pipe(u,v*.001)},side);trim(alloy,count===8?0.019:0.022,pipe,16)']
  ],
  'hybrids.js':[
    ['    grid(carbon,32,22,inner)','    globalThis.F150.cut("Interior door",side);globalThis.F150.take({inner},side);grid(carbon,32,22,inner)'],
    ['    grid(carbon,26,39,seat);','    globalThis.F150.cut("Seat",side);globalThis.F150.take({seat},side);grid(carbon,46,63,seat);'],
    ['    grid(leather,26,18,base);','    globalThis.F150.take({base},side);grid(leather,39,25,base);'],
    ['  grid(suede,51,16,dash)','  globalThis.F150.cut("Interior dash");grid(suede,51,16,dash)'],
    ['  const hub=[-center,spider?0.639:0.601,-0.267]','  globalThis.F150.cut("Coarse");const hub=[-center,spider?0.639:0.601,-0.267]'],
    ['  line(black,0.008,roof(1,-0.311,0,-0.012),','  globalThis.F150.cut("Interior mirror");line(black,0.008,roof(1,-0.311,0,-0.012),']
  ],
  'rims.js':[
    ['}else wheelBrake({pivot,axle,side,face,barrel:rim-0.017,front,steel,silver,black,accent,dark,profile,...brakes})',
     '}else {const from=axle.children.length;wheelBrake({pivot,axle,side,face,barrel:rim-0.017,front,steel,silver,black,accent,dark,profile,...brakes});for(const m of axle.children.slice(from))m.userData.bpyWheel="Disc and bell"}'],
    ['}else disk(alloy,rs?0.051:senna?', '}else if(!laferrari)disk(alloy,rs?0.051:senna?'],
    ['  disk(black,bolts?0.033:0.043,face-0.021,0.011)','  if(!laferrari)disk(black,bolts?0.033:0.043,face-0.021,0.011)'],
    ['    part(axle,driveNut(side,face+0.001),black,0)\n    profile(alloy,[[0.023,face],[0.023,face+0.003]',
     '    const nutStart=axle.children.length;part(axle,driveNut(side,face+0.001),black,0)\n    profile(alloy,[[0.023,face],[0.023,face+0.003]'],
    ['[0,face+0.0056]],48,1)\n  }else if(senna){','[0,face+0.0056]],48,1);for(const m of axle.children.slice(nutStart))m.userData.bpyWheel="Centre nut"\n  }else if(senna){'],
    ['italia?1:14,face+(italia?-0.0048:0.0058)).rotation.y=side*Math.PI/2','italia?1:14,face+(italia?-0.0048:0.0058)).rotation.y=side*Math.PI/2;if(laferrari)axle.children.at(-1).userData.bpyWheel="Centre nut"']
  ],
  'cockpit.js':[
    ['function batch(group,keepIndices=true,palette){','function batch(group,keepIndices=true,palette){if(globalThis.apexAuthoring)return;'],
    ['      const bridge=new T.Group();root.add(bridge)\n      const panelRail=[[.194,-.204,-.569]', '      const trimStart=root.children.length;const bridge=new T.Group();root.add(bridge);bridge.name="F1 bridge"\n      const panelRail=[[.194,-.204,-.569]'],
    ['        batch(pod)\n      }\n    }else if(avant){','        pod.name=side<0?"Left vent":"Right vent";batch(pod)\n      }\n      for(const node of root.children.slice(trimStart))node.userData.bpyTrim=true\n    }else if(avant){'],
    ['        disc(wheel,red,switchX,y,.027,.0135,.014)\n        pad(wheel,red,switchX-.004,y+.004,.033,.011,.033,.006).rotation.z=.786',
     '        const dial=new T.Group();dial.name="Manettino";wheel.add(dial);dial.position.set(switchX,y,.027);disc(dial,red,0,0,0,.0135,.014)\n        pad(dial,red,-.004,.004,.006,.011,.033,.006).rotation.z=.786'],
    ['  const hands=gloves(root,wheel,','  if(globalThis.apexAuthoring){finishLegends();return {root,wheel,cluster,panel,eye:[eyeOffset,eyeHeight(car),eyeDepth(car)]}}const hands=gloves(root,wheel,']
  ]
}

await collectAssemblies('bpycar_f150_geometry.js',hooks,[28],process.argv[2])



