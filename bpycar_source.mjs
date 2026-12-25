/** Retain the control grids and individual parts before the game's renderer merges them.
 * Chromium provides a local canvas for the tyre moulds, instruments and switch legends.
 */
import {collectAssemblies} from './bpycar_collect.mjs'

const hooks = {
  'gt3.js': [
    ['if(car.id===33)parent.userData.gt3RearFit=',
     'parent.userData.bpyFit={fixedEnd,frontScale,rearScale}; if(car.id===33)parent.userData.gt3RearFit='],
    ['    gt3Cabin({parent,patch,oval,line,slab,letterwork,graphite,black,lipstick:',
     '    const cabinStart=parent.children.length; gt3Cabin({parent,patch,oval,line,slab,letterwork,graphite,black,lipstick:'],
    ['    const trim=(material,gauge,project,count)=>',
     '    for(const node of parent.children.slice(cabinStart))node.userData.bpySection??="Cabin"; const trim=(material,gauge,project,count)=>'],
    ['  slab(lens,[0,0.624,-0.431]', '  const coarseControls=parent.children.length; slab(lens,[0,0.624,-0.431]'],
    ['  line(black,[crown(1,-0.156,0)',
     '  for(const node of parent.children.slice(coarseControls))node.userData.bpySection="Coarse"; line(black,[crown(1,-0.156,0)'],
    ['    const center=side*0.362\n    const cushion=', '    const seatParts=parent.children.length; const center=side*0.362\n    const cushion='],
    ['      patch(lipstick,14,4,(along,across)=>interpolate(belt(1,across),[center+flank*(0.061+0.055*across),0.785,0.652],along))',
     '      patch(lipstick,14,4,(along,across)=>interpolate(belt(1,across),[center+flank*(0.061+0.055*across),0.785,0.652],along)).userData.bpyShoulder=side'],
    ['        if(flank===side)line(black,[[side*0.717,0.316,0.293],[side*0.705,0.896,0.386],[side*0.704,0.943,0.404]],0.018)',
     '        if(flank===side){const anchor=parent.children.length;line(black,[[side*0.717,0.316,0.293],[side*0.705,0.896,0.386],[side*0.704,0.943,0.404]],0.018);for(const m of parent.children.slice(anchor))m.userData.bpyPost=true}'],
    ['    }\n  }\n  if(!touring)line(graphite,[[-0.556,0.783,0.652]',
     '    }\n    for(const m of parent.children.slice(seatParts))if(!m.userData.bpyPost&&!m.userData.bpyShoulder)m.userData.bpySeat=side;\n    const seams=[-.843,.843].map(across=>Array.from({length:90},(_,i)=>cushion(.036+i*.932/89,across,-.0012)));(parent.userData.bpySeats??=[]).push({side,center,seams,touring});\n  }\n  if(!touring)line(graphite,[[-0.556,0.783,0.652]'],
  ],
  'models.js': [
    ['      mergeWheel(axle);continue', '      continue'],
    ['    const {flap,spoiler,formulaWing,activeWing,cornerAero,steeringWheel,shiftLever,coolingFan,driver,driverTorso,grip,helmet,navigator,suspension}=body.userData',
     '    if(globalThis.apexAuthoring)return {root,body,wheels,paint,glass,red,white,black,silver}; const {flap,spoiler,formulaWing,activeWing,cornerAero,steeringWheel,shiftLever,coolingFan,driver,driverTorso,grip,helmet,navigator,suspension}=body.userData'],
  ],
  'rims.js': [
    ['}else wheelBrake({pivot,axle,side,face,barrel:rim-0.017,front,steel,silver,black,accent,dark,profile,...brakes})',
     '}else {const from=axle.children.length;wheelBrake({pivot,axle,side,face,barrel:rim-0.017,front,steel,silver,black,accent,dark,profile,...brakes});for(const m of axle.children.slice(from))m.userData.bpyWheel="Disc and bell"}'],
    // The driving mesh closes the centre with two solid cylinders. The service
    // assembly uses a turned, open centre with a matching spindle instead.
    ['}else disk(alloy,rs?0.051:senna?', '}else if(!porscheLock)disk(alloy,rs?0.051:senna?'],
    ['  disk(black,bolts?0.033:0.043,face-0.021,0.011)', '  if(!porscheLock)disk(black,bolts?0.033:0.043,face-0.021,0.011)'],
    ['    part(axle,driveNut(side,face+0.002),black,0)', '    const nutStart=axle.children.length;part(axle,driveNut(side,face+0.002),black,0)'],
    ["    if(rs)fitting(centreInscription(side,'rs'),12,face+0.00328)",
     "    if(rs)fitting(centreInscription(side,'rs'),12,face+0.00328);for(const m of axle.children.slice(nutStart))m.userData.bpyWheel='Centre nut'"],
  ],
  'cockpit.js': [
    ['function batch(group,keepIndices=true,palette){', 'function batch(group,keepIndices=true,palette){ if(globalThis.apexAuthoring)return;'],
    ['    columnStalks(true)', '    const columnStart=root.children.length; columnStalks(true); for(const part of root.children.slice(columnStart))part.userData.bpyColumn=true;'],
    ['const timer=new T.Group();root.add(timer);timer.position.set(0.399', 'const timer=new T.Group();root.add(timer);timer.name="Lap chronograph";timer.position.set(0.399'],
    // The gaiter stays on the bridge. Blender authors the crown, climate
    // controls and seam rows itself, so omit their offline substitutes.
    ['      pdkGrip(bridge,lining,anodized,black,alloy,thread)',
     `      const gripStart=bridge.children.length
      pdkGrip(bridge,lining,anodized,black,alloy,thread)
      const handle=bridge.children.slice(gripStart+1)
      const gripJoint=new T.Group()
      gripJoint.name='PDK lever'
      gripJoint.position.set(0,.049,-.003)
      bridge.add(gripJoint)
      for(const part of handle){
        if(part.userData.offline992){bridge.remove(part);continue}
        gripJoint.add(part)
        part.position.sub(gripJoint.position)
      }`],
    ['pull.position.set(-0.44,-0.219,-0.455)', 'pull.position.set(-0.36,-0.219,-0.455)'],
    ['piping(detail,rubber,seal.map(', 'if(!globalThis.apexAuthoring)piping(detail,rubber,seal.map('],
    ['piping(detail,stitch,seal.map(', 'if(!globalThis.apexAuthoring)piping(detail,stitch,seal.map('],
    ['pad(root,black,vent,-0.241,-0.541,width+0.018', 'const ventStart=root.children.length;pad(root,black,vent,-0.241,-0.541,width+0.018'],
    ['pad(root,alloy,vent+0.014,-0.233,-0.507,0.036,0.007,0.008)', 'pad(root,alloy,vent+0.014,-0.233,-0.507,0.036,0.007,0.008); for(const part of root.children.slice(ventStart))part.userData.bpyTrim=true'],
    ['  const hands=gloves(root,wheel,', '  if(globalThis.apexAuthoring){const detailStart=root.children.length; cabinTrim()(1.7);for(const part of root.children.slice(detailStart))part.userData.bpyTrim=true; finishLegends();return {root,wheel,cluster,panel,eye:[eyeOffset,eyeHeight(car),eyeDepth(car)]}} const hands=gloves(root,wheel,'],
  ]
}

await collectAssemblies('bpycar_geometry.js',hooks,process.argv.slice(3).map(Number),process.argv[2])

