import {BufferGeometry,Mesh,MeshStandardMaterial} from 'three'
import {detachedStructure,reserveFootprint} from './circuit-structures.js'

const white=0xe8e7df,red=0xd52b32,blue=0x244b72,steel=0x53616a,concrete=0x92958e
const dark=0x28343a,glass=0x63848c,trim=0xadc2c6,charcoal=0x353d3f

function foundation({box},width,depth,low){
  box(0,(.2+low-.22)*.5,0,width,.2-low+.22,depth,concrete)
}

function rearAccess({detail,box,beam,railing},back,landingY,floor,depth){
  const rear=-9.73,front=-10.84,outer=-12.90,centre=(front+outer)*.5
  const upper=18.6,lower=24.9,plateau=16.5,count=21,pitch=(lower-upper)/count
  const rise=(landingY-floor)/count,half=depth/2-1.2
  // The continuous landing joins both stairs. Rear rails break only across
  // the two bridges. Roof columns stand in the gaps beside those bridges.
  box((back+rear)/2,(floor+landingY)/2,0,back-rear,landingY-floor,half*2,concrete)
  railing(rear,landingY,0,plateau*2,true)
  for(const side of [-1,1]){
    const z=(a,b)=>side*(a+b)*.5
    railing(rear,landingY,z(upper,half),half-upper,true)
    box((outer+rear)/2,landingY-.10,z(plateau,upper),rear-outer,.20,upper-plateau,concrete)
    railing(outer,landingY,z(plateau,upper),upper-plateau,true)
    railing((outer+rear)/2,landingY,side*plateau,rear-outer)
    railing((front+rear)/2,landingY,side*upper,rear-front)
    for(const x of [outer+.17,front+.12]){
      for(const station of [plateau+.20,upper-.20]){
        const height=landingY-floor-.20
        box(x,floor+height*.5,side*station,.19,height,.18,steel)
      }
      beam([x,floor+.16,side*(upper-.20)],[x,landingY-.32,side*(plateau+.20)],.09,steel)
    }
    for(let i=0;i<count;i++){
      const s=upper+i*pitch,h=landingY-i*rise
      box(centre,h-.045,side*(s+pitch*.5),front-outer,.09,pitch,charcoal)
      if(detail)box(centre,h+.005,side*(s+pitch-.025),front-outer-.08,.01,.032,white)
    }
    box(centre,floor+.035,z(lower,lower+1.55),front-outer,.07,1.55,concrete)
    for(const x of [outer+.035,front-.035]){
      const first=[x,landingY-.15,side*upper],last=[x,floor-.05,side*lower]
      beam(first,last,.18,steel)
      for(const h of detail?[.42,.72,1.04]:[.54,1.04])beam([x,landingY+h,side*upper],[x,floor+h,side*lower],.057,steel)
      for(let i=0;i<=count;i+=3){
        const y=landingY-i*rise,station=side*(upper+i*pitch)
        beam([x,y-.11,station],[x,y+1.04,station],.062,steel)
      }
      railing(x,floor+.07,side*(lower+.77),1.54,true)
      const middle=side*(upper+pitch*9)
      const midHeight=landingY-rise*9-.15
      box(x,(floor+midHeight)/2,middle,.13,midHeight-floor,.14,steel)
      box(x,floor+.05,middle,.28,.10,.29,steel)
    }
    if(detail){
      const h=landingY+1.29,x=front+.73,z=side*plateau
      box(x,landingY+.57,z,.062,1.18,.062,steel)
      box(x,h,z,.70,.28,.06,0x2a7553)
      for(const face of [-1,1]){
        box(x,h,z+face*.034,.36,.035,.01,white)
        for(const y of [-1,1])beam([x-.18,h,z+face*.038],[x-.06,h+y*.07,z+face*.038],.035,white)
      }
    }
  }
}

function spectatorRow({detail,distant,seats=detail,box,face},x,top,side,row,block,gap){
  const count=Math.floor((block-.5)/(seats ? .88 : 2.3)),pitch=(block-.5)/count
  const span=pitch*(count-1)+(seats ? .35 : 1.38)
  const center=side*(gap+block)/2
  if(distant){
    // Preserve the coloured bands and the open centre aisle in silhouette.
    // Past 300 m a seat projects to about a pixel at 1080p.
    const near=center-span/2,far=center+span/2
    for(let start=0;start<count;){
      const phase=(start+row)%9,redSeats=phase<2
      const next=Math.min(count,start+(redSeats?2:9)-phase)
      const a=near+span*start/count,b=near+span*next/count
      const z0=side>0?a:near+far-b,z1=side>0?b:near+far-a
      const tint=redSeats?red:blue
      const high=top+(seats?.68:.655)
      face([[x+.38,top+.26,z0],[x-.14,high,z0],[x-.14,high,z1],[x+.38,top+.26,z1]],tint)
      face([[x-.14,high,z0],[x-.14,top,z0],[x-.14,top,z1],[x-.14,high,z1]],tint)
      start=next
    }
    return
  }
  // All seat pans rest on the same longitudinal tube. Posts terminate on
  // the concrete tread, slightly inboard of the end seats on either side.
  box(x+.112,top+.145,center,.185,.128,span,steel)
  const posts=Math.ceil(span/2.4)
  for(let i=0;i<=posts;i++)box(x+.112,top+.049,center+(span-.16)*(i/posts-.5),.16,.098,.109,charcoal)
  for(let i=0;i<count;i++){
    const z=side*(gap/2+.25+(i+.5)*pitch),tint=(i+row)%9<2?red:blue
    if(!detail){
      box(x+.15,top+.225,z,.49,.12,1.65,tint)
      box(x-.09,top+.43,z,.082,.45,1.65,tint)
      continue
    }
    // Extrude a continuous, closed bent shell. Separate end caps
    // keep this within the same vertex budget as two hard-edged boxes.
    const outline=[[.395,.249],[.375,.287],[-.039,.26],[-.128,.681],[-.183,.674],[-.098,.205],[.371,.193]]
    const end=sign=>outline.map(([u,v])=>[x+u,top+v,z+sign*.26])
    const left=end(-1),right=end(1)
    for(let j=0;j<outline.length;j++){
      const k=(j+1)%outline.length
      face([left[j],left[k],right[k],right[j]],tint)
    }
    for(const indices of [[5,6,0,1,2],[5,2,3,4]]){
      face(indices.map(i=>right[i]),tint)
      face(indices.map(i=>left[i]).reverse(),tint)
    }
  }
}

function stands(kit,width,depth){
  const {detail,distant,box,beam,railing}=kit
  const front=8.45,rows=9,pitch=1.76,rise=.405,gap=2.2,block=(depth-2.4-gap)/2,center=(gap+block)/2
  const floor=.2,back=front-rows*pitch,roof=6.75
  for(let row=0;row<rows;row++){
    const edge=front-row*pitch,x=edge-pitch*.5,h=(row+1)*rise,top=floor+h
    for(const side of [-1,1]){
      box(x,floor+h*.5,side*center,pitch,h,block,concrete)
      spectatorRow(kit,x,top,side,row,block,gap)
    }
    const steps=distant?1:3,d=pitch/steps
    for(let i=0;i<steps;i++){
      const h0=rise*(row+(i+1)/steps),u=edge-(i+.5)*d
      box(u,floor+h0/2,0,d,h0,gap,concrete)
      if(detail)box(edge-i*d-.035,floor+h0+.007,0,.064,.014,gap-.16,white)
    }
    if(distant&&row%4)continue
    const postX=edge-pitch*.87,postY=floor+rise*(row+.87)+.97
    beam([postX,top,0],[postX,postY,0],.06,steel)
  }
  const rear=-9.73,landingY=floor+rise*rows
  if(distant)box((rear+back)/2,landingY-.12,0,back-rear,.24,depth-2.4,concrete)
  else rearAccess(kit,back,landingY,floor,depth)
  beam([front,floor+.97,0],[back,landingY+.97,0],.065,steel)
  for(const side of [-1,1]){
    const z=side*(depth/2-1.2)
    if(distant){
      box(front+.5,floor+1.04,side*center,.062,.062,block,white)
      for(let i=0;i<=4;i++)box(front+.5,floor+.52,side*center+block*(i/4-.5),.08,1.04,.08,steel)
      continue
    }
    railing(front+.5,floor,side*center,block,true)
    // Bolt the return to the plinth and tie it back to the first side post.
    // Keep the central aisle clear on both quality tiers.
    const corner=front+.5
    box(corner,floor+.034,z,.232,.068,.232,steel)
    if(detail){
      for(const h of [.54,1.04])box(corner,floor+h,z,.117,.119,.117,trim)
      for(const dx of [-.077,.077])for(const dz of [-.077,.077])box(corner+dx,floor+.079,z+dz,.035,.024,.035,trim)
      beam([corner,floor+.12,z],[corner-.66,floor+.67,z],.04,steel)
    }
    for(const h of [.54,1.04])beam([front+.5,floor+h,z],[rear,landingY+h,z],.071,steel)
    for(let i=0;i<=rows;i++){
      const t=i/rows,x=(1-t)*(front+.5)+t*rear,y=(1-t)*floor+t*landingY
      beam([x,y,z],[x,y+1.04,z],.072,steel)
    }
  }
  const support=-10.5,nose=10.5,span=depth-1.0
  for(let i=-4;i<=4;i++){
    const z=(span-1.3)*i/8
    box(support,(floor+roof)*.5,z,.25,roof-floor,.26,steel)
    beam([support,roof-.11,z],[nose,roof-.11,z],.23,steel)
    beam([support,roof-1.22,z],[support+5.3,roof-.11,z],.154,steel)
    if(Math.abs(i)===4)box(nose,(floor+roof)*.5,z,.24,roof-floor,.24,steel)
    if(detail){
      const joint=[support+9.1,roof-.72,z]
      beam([support+5.3,roof-.11,z],joint,.082,steel)
      beam(joint,[joint[0],roof-.11,z],.082,steel)
    }
  }
  standRoof(kit,width,span,roof,[support,support+7.2,support+14.4,nose],support,floor)
}

function standRoof({detail,distant,box,beam,face},width,span,roof,purlins,support,floor){
  const rear=-width/2+.4,front=-rear,half=span/2
  const fall=.34,thickness=.12,low=roof+.10
  const top=x=>low+fall*(x-rear)/(front-rear)
  const point=(x,z,below=0)=>[x,top(x)-below,z]
  const panelCount=detail?Math.ceil(span/1.08):1
  for(let i=0;i<panelCount;i++){
    const a=-half+i*span/panelCount,b=-half+(i+1)*span/panelCount
    const tint=detail?[blue,0x254d75,0x274e74][i%3]:blue
    face([point(rear,b),point(front,b),point(front,a),point(rear,a)],tint)
    if(detail&&i>0)beam([rear+.02,top(rear+.02)+.012,a],[front-.034,top(front-.034)+.012,a],.041,0x42688a)
  }
  // The upper and lower skins share the same slope and all four edges fold closed.
  face([point(rear,-half,thickness),point(front,-half,thickness),point(front,half,thickness),point(rear,half,thickness)],blue)
  face([point(rear,half),point(rear,-half),point(rear,-half,thickness),point(rear,half,thickness)],blue)
  face([point(front,-half),point(front,half),point(front,half,thickness),point(front,-half,thickness)],blue)
  for(const side of [-1,1]){
    const z=side*half
    const cap=[point(rear,z),point(rear,z,thickness),point(front,z,thickness),point(front,z)]
    face(side>0?cap:cap.reverse(),blue)
  }
  for(const x of purlins){
    const bottom=roof-.155,upper=top(x)-thickness+.014
    box(x,(bottom+upper)/2,0,.15,upper-bottom,span,steel)
  }
  const fasciaFront=width/2-.335,fasciaBottom=roof-.385,fasciaTop=top(front)-.047
  box(fasciaFront-.075,(fasciaTop+fasciaBottom)/2,0,.15,fasciaTop-fasciaBottom,span,blue)
  box(fasciaFront+.011,roof-.095,0,.025,.081,span,white)
  box(fasciaFront+.011,roof-.24,0,.025,.085,span,red)
  if(distant)return

  // Fold the rear gutter around two drained openings and tie the pipes to
  // the existing supports, entirely outside the stair and landing lanes.
  const gutter=-width/2+.235,base=roof-.10,opening=.14,outlet=half-.34
  const pipe=-13.03,inside=gutter+.148,outside=gutter-.148
  const floorSegments=[[-half,-outlet-opening/2],[-outlet+opening/2,outlet-opening/2],[outlet+opening/2,half]]
  for(const [a,b] of floorSegments)box(gutter,base,(a+b)/2,.334,.058,b-a,blue)
  box(outside,base+.104,0,.038,.244,span,blue)
  box(inside,base+.083,0,.034,.199,span,blue)
  for(const side of [-1,1]){
    const z=side*outlet
    box(gutter,base+.085,side*(half-.02),.332,.222,.04,blue)
    for(const dx of [-.1185,.1185])box(gutter+dx,base,z,.097,.058,opening,blue)
    for(const dx of [-.076,.076])box(gutter+dx,base-.054,z,.034,.048,.186,steel)
    for(const dz of [-.076,.076])box(gutter,base-.054,z+dz,.118,.048,.034,steel)
    box(pipe,floor+.13,z,.24,.26,.24,steel)
    beam([gutter,base-.29,z],[gutter,base-.078,z],.129,steel,true)
    beam([gutter,base-.28,z],[pipe,roof-.45,z],.129,steel,true)
    beam([pipe,roof-.45,z],[pipe,floor+.29,z],.129,steel,true)
    beam([pipe,floor+.29,z],[pipe-.30,floor+.13,z],.129,steel,true)
    if(detail){
      for(const x of [gutter-.091,gutter+.091])box(x,base+.046,z,.025,.033,.178,trim)
      for(const h of [1.78,3.82,5.62]){
        box(pipe,h,z,.19,.053,.19,blue)
        beam([pipe,h,z],[support,h,side*(span-1.3)/2],.051,steel)
      }
    }
  }
}

function approachCamera({box,beam}){
  // Mount on the solid section beside the observation window. The hood,
  // articulated shoe and cable stay within the existing foundation outline.
  const x=.98,z=3.656
  box(x,2.565,3.464,.208,.316,.043,trim)
  box(x,2.53,3.565,.09,.061,.222,steel)
  beam([x,2.431,3.465],[x,2.52,z],.043,steel)
  beam([x-.061,2.589,z],[x+.061,2.589,z],.047,dark,true)
  box(x,2.695,z,.193,.171,.303,white)
  box(x,2.791,z+.016,.219,.027,.371,trim)
  box(x,2.69,z+.154,.163,.133,.018,charcoal)
  beam([x,2.69,z+.157],[x,2.69,z+.199],.107,dark,true)
  box(x,2.69,z+.201,.063,.063,.009,glass)
  for(const side of [-1,1]){
    box(x+side*.101,2.733,z+.026,.014,.087,.337,trim)
    for(const h of [2.445,2.685])box(x+side*.077,h,3.49,.023,.023,.025,dark)
  }
  beam([x+.052,2.635,z-.091],[x+.17,2.532,z-.101],.017,dark,true)
  beam([x+.17,2.532,z-.101],[x+.17,2.337,3.46],.017,dark,true)
  beam([x+.17,2.337,3.46],[x+.17,1.05,3.46],.021,trim,true)
  for(const h of [1.242,1.802,2.281])box(x+.17,h,3.461,.067,.031,.05,steel)
  box(x+.17,1.015,3.479,.163,.149,.128,steel)
}

function marshal(kit){
  const {detail,box,beam}=kit
  // This site sits to the right of the route, so its road-facing pane is on -X.
  const front=-2.37,back=2.38,low=1.19,roof=3.82,depth=6.84
  box(0,(low+.2)*.5,0,4.75,low-.2,depth,white)
  box(0,roof+.12,0,5.56,.24,7.52,red)
  box(0,roof-.05,0,5.15,.10,7.1,dark)
  box(back,(low+roof)*.5,0,.22,roof-low,depth,white)
  box(0,(low+roof)*.5,-3.35,4.75,roof-low,.19,steel)
  // Frame the actual opening in the approach wall. The single material
  // still uses tinted opaque glazing for both exterior and interior views.
  const left=-2.055,right=.295,sill=1.775,lintel=3.285
  for(const [a,b] of [[front,left],[right,back]])box((a+b)/2,(low+roof)*.5,3.35,b-a,roof-low,.19,steel)
  for(const [a,b] of [[low,sill],[lintel,roof]])box((left+right)/2,(a+b)/2,3.35,right-left,b-a,.19,steel)
  const y=2.43,h=2.17
  for(let i=-2;i<=2;i++)box(front+.036,y,i*1.301,.10,h,1.235,glass)
  for(let i=-3;i<3;i++)box(front-.032,y,(i+.5)*1.301,.122,h+.12,.087,steel)
  for(const y of [1.3,3.57])box(front-.034,y,0,.14,.117,6.68,trim)
  box(front-.1,.7,0,.105,.67,6.65,blue)
  // The approach-facing wall carries a small side pane and visibility stripes.
  box(-.88,2.53,3.467,right-left,lintel-sill,.086,glass)
  for(const x of [left,right])box(x,2.53,3.402,.072,1.64,.258,trim)
  for(const y of [sill,lintel])box(-.88,y,3.402,2.35,.079,.258,trim)
  box(-.88,sill-.052,3.493,2.55,.036,.302,white)
  box(-.88,lintel+.152,3.598,2.67,.067,.514,blue)
  box(-.88,lintel+.106,3.84,2.67,.096,.036,white)
  for(const x of [left+.08,right-.08])beam([x,lintel+.012,3.477],[x,lintel+.13,3.779],.036,steel)
  box(front-.096,1.22,0,.266,.047,6.73,white)
  for(const z of [-3.51,3.51])for(let i=-2;i<=2;i++)box(i*.84,.67,z,.72,.24,.058,i%2?white:red)
  if(detail){
    approachCamera(kit)
    box(1.77,1.26,-3.47,.98,2.11,.12,charcoal)
    box(1.41,1.19,-3.548,.12,.052,.04,trim)
    // Fixed roof plant, air intake and aerial mast stay in the same batch.
    for(const z of [-2.04,-1.20])box(1.23,4.111,z,1.49,.109,.112,steel)
    box(1.23,4.426,-1.62,1.39,.528,.94,white)
    box(1.23,4.71,-1.62,1.436,.055,.992,steel)
    box(.526,4.428,-1.62,.035,.431,.824,charcoal)
    for(let i=0;i<7;i++)box(.501,4.246+i*.060,-1.62,.039,.024,.79,trim)
    for(const z of [-1.83,-1.41]){
      beam([1.92,4.435,z],[2.24,4.435,z],.055,steel,true)
      beam([2.24,4.435,z],[2.24,4.05,z],.055,steel,true)
    }
    box(1.83,4.103,2.7,.312,.09,.312,charcoal)
    beam([1.83,4.129,2.7],[1.83,4.84,2.7],.055,steel,true)
    beam([1.83,4.82,2.7],[1.83,5.48,2.7],.022,dark,true)
    for(const h of [4.48,4.723])beam([1.83,h,2.47],[1.83,h,2.93],.036,trim,true)
    for(const z of [-2.95,-1.58,-.21,1.16,2.53]){
      box(front-.223,3.671,z,.084,.102,.067,steel)
      beam([front-.054,3.584,z],[front-.39,3.749,z],.028,steel)
    }
    box(front-.205,3.763,0,.421,.038,6.82,blue)
    box(front-.411,3.726,0,.022,.083,6.84,white)
  }
}

const sites=[
  ['hunaudieres-spectator-stand',4980,-1,27,66,.08,stands],
  ['hunaudieres-marshal-post',6420,1,5.8,7.8,.1,marshal],
  ['mulsanne-spectator-stand',7830,-1,27,66,-.08,stands]
]

export function addSartheDetails(scene,path,settings={}){
  if(path.track?.id!=='FR'||scene.userData.sartheDetails)return
  scene.userData.sartheDetails=true
  const detail=settings.quality>.8,limit=(detail?1450:850)**2
  const material=new MeshStandardMaterial({vertexColors:true,roughness:settings.wet?.5:.77,metalness:.06})
  material.name='sarthe-detached-trackside'
  const locations=sites.map(([name,station,side,width,depth,turn,build])=>{
    const k=station/path.step,i=Math.floor(k),f=k-i,a=path.get(i),b=path.get(i+1)
    const read=key=>a[key]+f*(b[key]-a[key]),heading=Math.atan2(read('rz'),read('rx'))
    const offset=side*(read('width')+5.52+3.9+.5*(width*Math.cos(turn)+depth*Math.abs(Math.sin(turn))))
    const x=read('x')+Math.cos(heading)*offset,z=read('z')+Math.sin(heading)*offset,yaw=-heading-side*turn
    reserveFootprint(scene,x,z,yaw,width,depth)
    return {name,x,z,yaw,y:read('y'),width,depth,build}
  })
  const prev=scene.userData.fitWoodlandRoots
  scene.userData.fitWoodlandRoots=(surface,shade,water)=>{
    delete scene.userData.fitWoodlandRoots
    prev?.(surface,shade,water)
    // Both spectator sites use the same structure. Their only local
    // difference is the buried depth needed for the concrete footing.
    let standLow=0,shared
    for(const site of locations){
      const {x,z,yaw,y,width,depth,build}=site
      const c=Math.cos(yaw),s=Math.sin(yaw)
      let level=-Infinity,low=Infinity
      for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){
        const u=width*i/8,v=depth*j/8,h=surface(x+c*u+s*v,z-s*u+c*v)
        const ground=Number.isFinite(h)?h:y
        level=Math.max(level,ground);low=Math.min(low,ground)
      }
      site.y=level;site.low=low-level
      if(build===stands)standLow=Math.min(standLow,site.low)
    }
    for(const site of locations){
      const {name,x,z,yaw,y,width,depth,build,low}=site
      let mesh
      if(build===stands&&shared){
        // Keep independent draw ranges for the two sites while reusing all
        // vertex and index buffers in both renderers.
        const geometry=new BufferGeometry().setIndex(shared.index)
        for(const [name,attribute] of Object.entries(shared.attributes))geometry.setAttribute(name,attribute)
        geometry.setDrawRange(shared.drawRange.start,shared.drawRange.count)
        mesh=new Mesh(geometry,material)
        mesh.receiveShadow=true;mesh.castShadow=detail
      }else{
        let first
        mesh=detachedStructure(detail,material,kit=>{
          if(build===stands){
            foundation(kit,width,depth,standLow)
            stands({...kit,detail:false,distant:true,seats:detail},width,depth)
            first=kit.vertexCount()
          }
          foundation(kit,width,depth,build===stands?standLow:low)
          build(kit,width,depth)
        })
        if(build===stands){
          shared=mesh.geometry
          const offset=shared.index.array.findIndex(i=>i>=first)
          shared.setDrawRange(offset,shared.index.count-offset)
        }
      }
      site.mesh=mesh;site.offset=mesh.geometry.drawRange.start
      mesh.name='sarthe-'+name
      mesh.position.set(x,y,z);mesh.rotation.y=yaw;mesh.matrixAutoUpdate=false;mesh.updateMatrix()
      scene.add(mesh)
    }
    const update=scene.userData.update
    scene.userData.update=sim=>{
      update?.(sim)
      if(!Number.isFinite(sim?.x)||!Number.isFinite(sim?.z))return
      for(const {mesh,x,z,offset} of locations){
        const distance=(sim.x-x)**2+(sim.z-z)**2
        mesh.visible=distance<limit
        if(!offset||!mesh.visible)continue
        const geometry=mesh.geometry,near=geometry.drawRange.start>0
        if(near&&distance>340**2)geometry.setDrawRange(0,offset)
        else if(!near&&distance<300**2)geometry.setDrawRange(offset,geometry.index.count-offset)
      }
    }
  }
}
