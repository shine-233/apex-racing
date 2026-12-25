// The live job consumes only the latest pose. No image readback or camera
// reprojection is needed because the receiver samples ride with the chassis.
export function driveLightWorker(build,host,makePavement){
  const trees=new Map(),prior=new Float32Array(18*6),temp=new Float32Array(18*6)
  const exposure=new Float32Array(18),lastExposure=new Float32Array(18)
  const sunNoise=new Float32Array(18),lastSunNoise=new Float32Array(18)
  const rgbNoise=new Float32Array(18),lastRgbNoise=new Float32Array(18)
  const direct=new Float32Array(18*3),incident=new Float32Array(3)
  const hit={},local={},secondary={},architectureHit={},roadHit={}
  const integrate=makePavement?.(),ambientRGB=new Float64Array(3)
  const factors=new Float64Array(9),lighting=new Float64Array(15)
  const projected=new Float32Array(18*6),oldExposure=new Float32Array(18)
  const roadWorkspace={road:true},sceneryWorkspace={scenery:true}
  let frame=0,reservoirs=null,structures=null,facadeTints=null,pattern=null
  let track,roadTints,pavementVertices,terrainTriangles=0
  host.onmessage=({data})=>{
    const started=typeof performance==='undefined'?0:performance.now()
    const {cars,road,light,span,samples,reset,retention=1,emitters=[],player}=data
    const groups=[],byCar=new Map(),roadBasis=data.roadBasis
    if(road){
      roadWorkspace.pavementUV=!!data.pavement
      track=build(road,roadWorkspace)
      roadTints=road.map(piece=>piece.tint)
      pavementVertices=road[0]?.vertices
    }
    let paving=false
    if(data.structures){
      terrainTriangles=data.terrainTriangles??0
      const pieces=[]
      for(const piece of data.structures){
        const {matrices:m,vertices,indices,tints}=piece
        if(!m){pieces.push(piece);continue}
        for(let j=0;j<m.length;j+=12){
          const transform=[m[j],m[j+1],m[j+2],0,m[j+3],m[j+4],m[j+5],0,m[j+6],m[j+7],m[j+8],0,m[j+9],m[j+10],m[j+11],1]
          const k=j/4
          pieces.push({vertices,indices,transform,tint:tints&&[tints[k],tints[k+1],tints[k+2]]})
        }
      }
      structures=pieces.length?build(pieces,sceneryWorkspace):null
      // Keep colours in the same part order as the cached triangles. A
      // shadow-only snapshot may predate the optional diffuse attributes.
      facadeTints=pieces.some(p=>p.tint)?pieces.map(p=>p.tint):null
    }
    const basis=structures&&data.structureBasis,structureTriangles=basis?structures.count:0
    let structureBlocked=0,structureHits=0,structureBounces=0,terrainHits=0
    // Lower bound from the chassis origin to the world-aligned BVH. Subtract
    // the largest possible probe offset once per job, not for every ray.
    let structureNear=0
    if(basis&&structures.box){
      const b=structures.box
      const x=Math.max(0,b[0]-basis[12],basis[12]-b[3])
      const y=Math.max(0,b[1]-basis[13],basis[13]-b[4])
      const z=Math.max(0,b[2]-basis[14],basis[14]-b[5])
      structureNear=Math.max(0,Math.hypot(x,y,z)-Math.hypot(span[0],span[1],span[2]))
    }
    let secondaryRays=0,secondaryHits=0,playerBlocked=0
    let triangles=track.count+structureTriangles,rays=0,contacts=0,wheelContacts=0,shadows=0,emitterRays=0,emitterBlocked=0
    // Inactive cached parts are never inserted in a ray group.
    const keys=new Set(data.inactive)
    for(const car of cars){
      const key=car.key??car.id
      keys.add(key)
      if(car.parts)trees.set(key,build(car.parts))
      const tree=trees.get(key)
      if(!tree?.count)continue
      const {box}=tree,{m}=car
      // Bound each part in the player frame once per pose. Most rays miss
      // individual wheels, so those rays need no inverse transform or tree walk.
      const x=(box[0]+box[3])*.5,y=(box[1]+box[4])*.5,z=(box[2]+box[5])*.5
      const w=(box[3]-box[0])*.5,h=(box[4]-box[1])*.5,l=(box[5]-box[2])*.5
      const bounds=[]
      for(let i=0;i<3;i++){
        const center=m[i]*x+m[i+4]*y+m[i+8]*z+m[i+12]
        const radius=Math.abs(m[i])*w+Math.abs(m[i+4])*h+Math.abs(m[i+8])*l+.00001
        bounds[i]=center-radius;bounds[i+3]=center+radius
      }
      // A full rival has a body plus up to eight moving wheel/caliper
      // trees. Reject all of them with a single slab test on most rays.
      let group=byCar.get(car.id)
      if(!group){
        group={bounds:bounds.slice(),parts:[]};groups.push(group);byCar.set(car.id,group)
      }else for(let i=0;i<3;i++){
        group.bounds[i]=Math.min(group.bounds[i],bounds[i])
        group.bounds[i+3]=Math.max(group.bounds[i+3],bounds[i+3])
      }
      group.parts.push({tree,bounds,m,id:car.id,wheel:car.wheel,colors:car.colors});triangles+=tree.count
    }
    for(const key of trees.keys())if(!keys.has(key))trees.delete(key)
    // Clip a finite shadow segment against each convex part. A parallel
    // segment outside any slab is a miss, including a light directly above
    // the car. No divisions or allocations are needed for parallel planes.
    function blockedByPlayer(x,y,z,dx,dy,dz,minimum,limit){
      parts:for(let i=0;i<player.length;i++){
        const planes=player[i]
        let enter=minimum,leave=limit
        for(let j=0;j<planes.length;j+=5){
          const a=planes[j],b=planes[j+1],c=planes[j+2]
          const origin=x*a+y*b+z*c,rate=dx*a+dy*b+dz*c
          const lo=planes[j+3]-origin,hi=planes[j+4]-origin
          if(Math.abs(rate)<1e-10){
            if(lo>0||hi<0)continue parts
            continue
          }
          const inv=1/rate
          enter=Math.max(enter,(rate>0?lo:hi)*inv)
          leave=Math.min(leave,(rate>0?hi:lo)*inv)
          if(!(enter<leave))continue parts
        }
        return true
      }
      return false
    }
    // Keep the near-field falloff along the streamed road, but let bridges,
    // gallery ceilings and canopies replace the sky above it. A vertical
    // fade avoids a seam through a banked road at the local horizon.
    function coverage(q,dy,primary){
      const near=Math.max(0,Math.min(1,primary?(12-q.t)/4:(6-q.t)*.5))
      if(near===1)return 1
      const sky=primary&&q.tree===structures?1:Math.max(0,Math.min(1,(dy*q.t-1.5)*.5))
      return Math.max(near,sky*Math.min(1,(24-q.t)/16))
    }
    function cast(x,y,z,dx,dy,dz,limit,result,surface=null,playerMounted=false){
      rays++
      const minimum=surface ? .00035 : .002
      // Primary probes start inside the body. Only occlude paths from a
      // receiver to an external light, without adding any visibility rays.
      if(!result&&!paving&&player&&!playerMounted&&blockedByPlayer(x,y,z,dx,dy,dz,minimum,limit)){
        playerBlocked++;return true
      }
      // A directional light has no endpoint. The captured trees themselves
      // bound those queries. Point and spot lamps retain finite segments.
      const primary=result===hit,overhead=result&&24*dy>1.5
      const trackLimit=overhead&&(roadBasis||track.box?.[4]>y+1.5)?24:limit
      const ignore=surface?.tree===track?surface.triangle:-1
      let found
      if(roadBasis){
        // A stationary or slowly moving vehicle can reuse the entire
        // pavement tree. Only transform new rays and successful normals.
        const m=roadBasis,q=roadHit
        found=track.trace(x*m[0]+y*m[4]+z*m[8]+m[12],x*m[1]+y*m[5]+z*m[9]+m[13],x*m[2]+y*m[6]+z*m[10]+m[14],
          dx*m[0]+dy*m[4]+dz*m[8],dx*m[1]+dy*m[5]+dz*m[9],dx*m[2]+dy*m[6]+dz*m[10],trackLimit,result?q:null,ignore,minimum)
        if(found&&result){
          result.x=m[0]*q.x+m[1]*q.y+m[2]*q.z
          result.y=m[4]*q.x+m[5]*q.y+m[6]*q.z
          result.z=m[8]*q.x+m[9]*q.y+m[10]*q.z
          result.sx=result.x;result.sy=result.y;result.sz=result.z
          result.material=q.material;result.t=q.t;result.triangle=q.triangle
          result.stripU=q.stripU;result.stripV=q.stripV
        }
      }else found=track.trace(x,y,z,dx,dy,dz,trackLimit,result,ignore,minimum)
      if(found){
        if(!result)return true
        result.tint=roadTints[result.material];result.id=0;result.wheel=false;result.tree=track;limit=Math.min(limit,result.t)
      }
      if(!paving&&groups.length){
        const ix=dx?1/dx:0,iy=dy?1/dy:0,iz=dz?1/dz:0
        const ax=dx<0?3:0,ay=dy<0?4:1,az=dz<0?5:2
        for(let g=0;g<groups.length;g++){
          const {bounds:box,parts}=groups[g]
          if(!dx&&(x<box[0]||x>box[3])||!dy&&(y<box[1]||y>box[4])||!dz&&(z<box[2]||z>box[5]))continue
          const enter=Math.max(minimum,(box[ax]-x)*ix,(box[ay]-y)*iy,(box[az]-z)*iz)
          const leave=Math.min(limit,dx?(box[3-ax]-x)*ix:Infinity,dy?(box[5-ay]-y)*iy:Infinity,dz?(box[7-az]-z)*iz:Infinity)
          if(enter>leave)continue
          for(let i=0;i<parts.length;i++){
            const {tree,m,id,wheel,colors,bounds}=parts[i]
            if(parts.length>1){
              if(!dx&&(x<bounds[0]||x>bounds[3])||!dy&&(y<bounds[1]||y>bounds[4])||!dz&&(z<bounds[2]||z>bounds[5]))continue
              const near=Math.max(enter,(bounds[ax]-x)*ix,(bounds[ay]-y)*iy,(bounds[az]-z)*iz)
              const far=Math.min(limit,leave,dx?(bounds[3-ax]-x)*ix:Infinity,dy?(bounds[5-ay]-y)*iy:Infinity,dz?(bounds[7-az]-z)*iz:Infinity)
              if(near>far)continue
            }
            // Rigid transforms keep distances in metres in both frames.
            const u=x-m[12],v=y-m[13],w=z-m[14]
            if(!tree.trace(u*m[0]+v*m[1]+w*m[2],u*m[4]+v*m[5]+w*m[6],u*m[8]+v*m[9]+w*m[10],
              dx*m[0]+dy*m[1]+dz*m[2],dx*m[4]+dy*m[5]+dz*m[6],dx*m[8]+dy*m[9]+dz*m[10],limit,result?local:null,
              surface?.tree===tree?surface.triangle:-1,minimum))continue
            if(!result)return true
            result.x=m[0]*local.x+m[4]*local.y+m[8]*local.z
            result.y=m[1]*local.x+m[5]*local.y+m[9]*local.z
            result.z=m[2]*local.x+m[6]*local.y+m[10]*local.z
            const nx=local.sx??local.x,ny=local.sy??local.y,nz=local.sz??local.z
            result.sx=m[0]*nx+m[4]*ny+m[8]*nz
            result.sy=m[1]*nx+m[5]*ny+m[9]*nz
            result.sz=m[2]*nx+m[6]*ny+m[10]*nz
            result.material=local.material;result.tint=colors[local.material];result.id=id;result.wheel=wheel;result.tree=tree;result.triangle=local.triangle
            found=true;limit=result.t=local.t
          }
        }
      }
      // Reuse the shadow BVH for directional sky occlusion and colour bleed.
      // On an open path a tall canopy or grandstand can be farther away than
      // the streamed road patch. A closer road/rival hit caps the search;
      // prefer the detailed local surface on a coincident facade proxy.
      if(!basis||result&&!facadeTints)return found
      const m=basis
      const far=found?result.t-.001:primary||overhead?24:limit
      if(far<=minimum||!paving&&result&&far+(surface?.t??0)+.001<=structureNear)return found
      const q=architectureHit
      q.painted=false
      if(!structures.trace(x*m[0]+y*m[4]+z*m[8]+m[12],x*m[1]+y*m[5]+z*m[9]+m[13],x*m[2]+y*m[6]+z*m[10]+m[14],
        dx*m[0]+dy*m[4]+dz*m[8],dx*m[1]+dy*m[5]+dz*m[9],dx*m[2]+dy*m[6]+dz*m[10],far,result?q:null,
        surface?.tree===structures?surface.triangle:-1,surface?.tree===structures?minimum:.002))return found
      if(!result){structureBlocked++;return true}
      const tint=facadeTints[q.material]
      if(!tint)return found
      if(q.painted&&found&&result.tree===track&&result.t-q.t<.04)return found
      // The geometry was transformed at capture time. Rotate its geometric
      // normal back into the probe frame with the inverse rigid basis.
      result.x=m[0]*q.x+m[1]*q.y+m[2]*q.z
      result.y=m[4]*q.x+m[5]*q.y+m[6]*q.z
      result.z=m[8]*q.x+m[9]*q.y+m[10]*q.z
      result.sx=result.x;result.sy=result.y;result.sz=result.z
      result.t=q.t;result.tint=tint;result.tree=structures;result.triangle=q.triangle
      if(q.painted){
        const color=result.pigment??=new Float32Array(3)
        color[0]=q.red;color[1]=q.green;color[2]=q.blue
        result.tint=color;terrainHits++
      }
      result.id=0;result.wheel=false;result.material=-1-q.material
      if(primary)structureHits++;else structureBounces++
      return true
    }
    function random(seed){
      seed=Math.imul(seed^(seed>>>16),0x7feb352d)
      seed=Math.imul(seed^(seed>>>15),0x846ca68b)
      return ((seed^(seed>>>16))>>>0)/4294967296
    }
    // Direct illumination reservoir for the first diffuse hit of each path.
    // Condition on previous winners: those lights have inclusion probability
    // one. Uniformly sample the rest without replacement, compensating for
    // their inclusion probability. This avoids double counting a headlamp
    // selected by both neighbours, and works when a beam moves across a kerb.
    const budget=5, slots=new Map()
    if(emitters.length>budget)for(let i=0;i<emitters.length;i++)slots.set(emitters[i].key,i)
    const dense=slots.size===emitters.length&&slots.size>budget&&!slots.has(undefined)&&!slots.has(null)
    const previous=dense&&!reset&&retention>.5?reservoirs:null
    reservoirs=dense?new Map():null
    let emitterCandidates=0,temporalReuse=0,spatialReuse=0
    const picks=new Int32Array(budget)
    function reuse(pool,key,x,y,z,nx,ny,nz){
      const r=pool?.get(key)
      if(!r||r.id!==hit.id||r.wheel!==hit.wheel||r.material!==hit.material||
         r.nx*nx+r.ny*ny+r.nz*nz<.92||(x-r.x)**2+(y-r.y)**2+(z-r.z)**2>1.44)return -1
      return slots.get(r.key)??-1
    }
    function lampSample(x,y,z,nx,ny,nz,seed){
      let total=0,choice=null,dx=0,dy=0,dz=0,distance=0,peak=0
      let cell=0,carried=0,temporal=-1,spatial=-1
      const count=emitters.length
      if(dense){
        // All hits lie inside the car-centred 24 m probe radius plus its
        // origin offset. Pack one-metre bins without allocating string keys.
        cell=Math.floor(x+.5)+64*Math.floor(y+.5)+4096*Math.floor(z+.5)
        temporal=reuse(previous,cell,x,y,z,nx,ny,nz)
        spatial=reuse(reservoirs,cell,x,y,z,nx,ny,nz)
        if(temporal>=0){picks[carried++]=temporal;temporalReuse++}
        if(spatial>=0&&spatial!==temporal){
          if(carried&&spatial<temporal){picks[1]=temporal;picks[0]=spatial;carried++}
          else picks[carried++]=spatial
          spatialReuse++
        }
        // Draw a random rank from the unselected slots. The sorted list has
        // at most four entries, so this never scans an entire grid of lamps.
        for(let j=carried;j<budget;j++){
          let rank=Math.floor(random(seed^Math.imul(j+1,0x345678ad))*(count-j)),k=0
          while(k<j&&picks[k]<=rank){rank++;k++}
          for(let m=j;m>k;m--)picks[m]=picks[m-1]
          picks[k]=rank
        }
      }
      const inverseProbability=dense?(count-carried)/(budget-carried):1
      for(let j=0;j<(dense?budget:count);j++){
        const i=dense?picks[j]:j,lamp=emitters[i],{position,axis,rgb,range}=lamp
        emitterCandidates++
        const u=position[0]-x,v=position[1]-y,w=position[2]-z,d2=u*u+v*v+w*w
        if(d2<.0016||d2>=range*range)continue
        const d=Math.sqrt(d2),a=u/d,b=v/d,c=w/d
        const cosine=nx*a+ny*b+nz*c
        // The BVH supplies both a geometric and a smooth receiver normal.
        if(cosine<=0||hit.x*a+hit.y*b+hit.z*c<=0)continue
        let cone=1
        if(axis){
          const aim=-(axis[0]*a+axis[1]*b+axis[2]*c)
          if(aim<=lamp.outer)continue
          const t=Math.min(1,(aim-lamp.outer)/Math.max(.001,lamp.inner-lamp.outer))
          cone=t*t*(3-2*t)
        }
        const spectrum=Math.max(rgb[0],rgb[1],rgb[2]),edge=d2/(range*range)
        const importance=spectrum*cosine*cone*(1-edge*edge)**2/Math.max(.28,d2)
        // A per-lamp cutoff loses energy when one source is split into many
        // dim fixtures. Keep positive weights within the bounded sample set.
        if(!(importance>0&&Number.isFinite(importance)))continue
        const weight=importance*(i===temporal||i===spatial?1:inverseProbability)
        total+=weight
        if(random(seed+Math.imul(i+1,0x9e3779b1))*total<weight){
          choice=lamp;dx=a;dy=b;dz=c;distance=d;peak=spectrum
        }
      }
      if(!choice)return false
      // Re-evaluate visibility for this point and pose. A reservoir contains
      // only a light identity and receiver data, never stale colour or depth.
      emitterRays++
      if(cast(x,y,z,dx,dy,dz,distance-.025,null,hit,choice.playerMounted)){emitterBlocked++;return false}
      if(dense){
        const r=reservoirs.get(cell)??{}
        r.key=choice.key;r.id=hit.id;r.wheel=hit.wheel;r.material=hit.material
        r.x=x;r.y=y;r.z=z;r.nx=nx;r.ny=ny;r.nz=nz
        reservoirs.set(cell,r)
      }
      const factor=Math.min(1.35,total)/peak
      incident[0]=choice.rgb[0]*factor;incident[1]=choice.rgb[1]*factor;incident[2]=choice.rgb[2]*factor
      return true
    }

    if(reset){prior.fill(0);frame=0}
    const [sx,sy,sz,sr,sg,sb,ambient,sunRadius=0]=light,sunGain=sr+sg+sb
    // A horizontal receiver sees the measured sky integral. On a banked
    // road, resolve the world-up cosine in the current vehicle frame.
    // Horizon and circumsolar terms shape vertical surfaces only so there
    // is no second solar disk or cloud attenuation in the diffuse integral.
    const sky=data.sky
    if(sky){
      lighting.set(sky.diffuse,0);lighting.set(sky.ground,3)
      lighting.set(sky.horizon,6);lighting.set(sky.circumsolar,9)
    }else{
      lighting.fill(ambient,0,3);lighting.fill(0,3,12)
    }
    lighting[12]=sr;lighting[13]=sg;lighting[14]=sb
    function skyWeights(nx,ny,nz,out){
      if(!sky){
        out[4]=.55+.45*ny;out[5]=out[6]=out[7]=0
        return
      }
      const {up}=sky
      const vertical=Math.min(1,Math.max(-1,up[0]*nx+up[1]*ny+up[2]*nz))
      const reach=1-vertical*vertical,facing=Math.max(0,sx*nx+sy*ny+sz*nz)
      const skyWeight=.5+.5*vertical,rim=.22*reach,halo=.12*reach*facing*facing
      out[4]=skyWeight*(1-rim-halo);out[5]=1-skyWeight
      out[6]=skyWeight*rim;out[7]=skyWeight*halo
    }
    function illuminate(nx,ny,nz){
      skyWeights(nx,ny,nz,factors)
      for(let c=0;c<3;c++)ambientRGB[c]=factors[4]*lighting[c]+factors[5]*lighting[c+3]+
        factors[6]*lighting[c+6]+factors[7]*lighting[c+9]
    }
    // The road map contains static light only. Car occlusion belongs to
    // current-frame shadows and contact shading. Caching it in world-space
    // irradiance would leave dark trails when a car overtakes the player.
    function shadeRoad(x,y,z,dx,dy,dz,out){
      if(!cast(x,y,z,dx,dy,dz,24,hit))return 0
      const amount=Math.min(1,(24-hit.t)/15)
      if(!(amount>0))return 0
      const nx=hit.x,ny=hit.y,nz=hit.z
      let sun=sunGain>0?Math.max(0,sx*nx+sy*ny+sz*nz):0
      if(sun>0&&cast(x+dx*hit.t+nx*.00035,y+dy*hit.t+ny*.00035,z+dz*hit.t+nz*.00035,sx,sy,sz,Infinity,null,hit)){
        shadows++;sun=0
      }
      skyWeights(nx,ny,nz,out)
      out[0]=hit.tint[0];out[1]=hit.tint[1];out[2]=hit.tint[2]
      out[3]=hit.t;out[8]=sun
      return amount
    }
    const startRays=rays
    let pavement,pavementLookups=0
    if(integrate&&data.pavement&&pavementVertices){
      paving=true
      pavement=integrate(data.pavement,pavementVertices,roadBasis,data.pavement.reset,random,shadeRoad,lighting)
      paving=false
    }
    const pavementRays=rays-startRays
    // A windshield ray hitting asphalt sees exactly the same hemisphere as
    // its pavement texel. Reuse those filtered samples in place of tracing
    // it again. Keep dynamic paths whenever a rival can block this bounce.
    function pavementBounce(){
      const {columns,rows,step,start,pitch}=data.pavement
      const y=(hit.stripV*step-start)/pitch+.5*(rows-1)
      if(!(y>=0&&y<=rows-1))return -1
      const x=hit.stripU*(columns-1),row=Math.min(rows-2,Math.floor(y)),col=Math.min(columns-2,Math.max(0,Math.floor(x)))
      const a=x-col,b=y-row,f=(1-a)*(1-b),g=a*(1-b),h=(1-a)*b,j=a*b
      const k=4*(row*columns+col),l=k+4*columns,v=pavement.output
      const weight=f*v[k+3]+g*v[k+7]+h*v[l+3]+j*v[l+7]
      pavementLookups++
      if(!weight)return 0
      secondary.r=(f*v[k]+g*v[k+4]+h*v[l]+j*v[l+4])/weight
      secondary.g=(f*v[k+1]+g*v[k+5]+h*v[l+1]+j*v[l+5])/weight
      secondary.b=(f*v[k+2]+g*v[k+6]+h*v[l+2]+j*v[l+6])/weight
      return weight/255
    }
    // Build an orthonormal basis spanning the sun's visible disc. Each hit
    // takes one shadow sample, so a soft penumbra uses the same ray budget.
    const length=Math.abs(sy)<.9?Math.hypot(sx,sz):Math.hypot(sy,sz)
    const ux=Math.abs(sy)<.9?sz/(length||1):0,uy=Math.abs(sy)<.9?0:-sz/(length||1)
    const uz=Math.abs(sy)<.9?-sx/(length||1):sy/(length||1)
    const vx=sy*uz-sz*uy,vy=sz*ux-sx*uz,vz=sx*uy-sy*ux
    // Equal-area disks are shared by all probes. Move both the radial
    // stratum and the angle between jobs, so a thin roof cannot stay in
    // the gap between two fixed rings. Only the frame reset uses midpoints.
    if(pattern?.size!==samples)pattern={size:samples,
      primary:new Float64Array(3*samples),scatter:new Float64Array(3*samples),disc:new Float64Array(3*samples),
      bounceOrder:new Uint32Array(samples),sunOrder:new Uint32Array(samples)}
    const {primary,scatter,disc,bounceOrder,sunOrder}=pattern
    const soft=sunGain>0&&sunRadius>0,tau=2*Math.PI
    const radial=(.5+frame*.7548776662466927)%1,turn=tau*((frame*.5698402909980532)%1)
    const diffuseShift=(.5+frame*.414213562373095)%1,solarShift=(.5+frame*.618033988749895)%1
    for(let i=0;i<samples;i++){
      const k=3*i,t=(i+radial)/samples,r=Math.sqrt(t),angle=i*2.39996322973+turn
      primary[k]=r*Math.cos(angle);primary[k+1]=r*Math.sin(angle);primary[k+2]=Math.sqrt(1-t)
      if(!data.indirect&&!soft)continue
      // Opposite azimuths on consecutive strata give equal coverage on
      // either side of a straight shadow edge through the solar centre.
      const phi=(i>>1)*1.19998161486+(i&1)*Math.PI,u=Math.cos(phi),v=Math.sin(phi)
      if(data.indirect){
        const a=(i+diffuseShift)/samples,s=Math.sqrt(a)
        scatter[k]=s*u;scatter[k+1]=s*v;scatter[k+2]=Math.sqrt(1-a)
      }
      if(soft){
        const radius=Math.sqrt((i+solarShift)/samples)*sunRadius,scale=1/Math.sqrt(1+radius*radius)
        disc[k]=u*radius*scale;disc[k+1]=v*radius*scale;disc[k+2]=scale
      }
    }
    // Independent inside-out shuffles pair primary, indirect and solar
    // strata. Index by the original sample even if a previous ray missed.
    function permute(order,seed){
      for(let i=0;i<samples;i++){
        const j=Math.floor(random(seed^Math.imul(i+1,0x27d4eb2d))*(i+1))
        order[i]=order[j];order[j]=3*i
      }
    }
    let bounceCos,bounceSin,sunCos,sunSin
    // One cosine-weighted sample at a first hit estimates the occluded
    // share of ambient light and the radiance returned in its place.
    // Use a separate hit record to preserve the current lamp receiver.
    function bounce(px,py,pz,nx,ny,nz,i,lx,ly,lz){
      const k=bounceOrder[i],w=scatter[k+2]
      const u=bounceCos*scatter[k]-bounceSin*scatter[k+1],v=bounceSin*scatter[k]+bounceCos*scatter[k+1]
      // Orthonormal basis around the smooth normal, stable at both poles.
      const sign=nz<0?-1:1,a=-1/(sign+nz),b=nx*ny*a
      const dx=u*(1+sign*nx*nx*a)+v*b+w*nx
      const dy=u*sign*b+v*(sign+ny*ny*a)+w*ny
      const dz=-u*sign*nx-v*ny+w*nz
      if(hit.x*dx+hit.y*dy+hit.z*dz<=0)return 0
      secondary.sx=secondary.sy=secondary.sz=undefined
      secondaryRays++
      if(!cast(px,py,pz,dx,dy,dz,6,secondary,hit))return 0
      secondaryHits++
      const amount=coverage(secondary,dy,false)
      if(!amount)return 0
      const q=secondary,tx=q.sx??q.x,ty=q.sy??q.y,tz=q.sz??q.z
      let sun=0
      if(sunGain>0&&q.x*lx+q.y*ly+q.z*lz>0){
        sun=Math.max(0,tx*lx+ty*ly+tz*lz)
        if(sun>0&&cast(px+q.t*dx+q.x*.00035,py+q.t*dy+q.y*.00035,pz+q.t*dz+q.z*.00035,lx,ly,lz,Infinity,null,q)){
          shadows++;sun=0
        }
      }
      illuminate(tx,ty,tz)
      q.r=q.tint[0]*(ambientRGB[0]+sr*sun)
      q.g=q.tint[1]*(ambientRGB[1]+sg*sun)
      q.b=q.tint[2]*(ambientRGB[2]+sb*sun)
      return amount
    }
    // Stratified cosine-weighted hemisphere integration. Each sample stores
    // replacement radiance and the fraction of distant IBL that it occludes.
    for(let cell=0;cell<18;cell++){
      const face=cell%6,axis=face>>1,sign=face%2?-1:1,index=cell*6,station=Math.floor(cell/6)-1
      const x=axis===0?sign*span[0]:0,y=axis===1?(sign>0?span[1]:.12):span[1]*.5
      // Only the outer station looking away from the car moves to the
      // bumper. The other lobes stay at their longitudinal probe positions.
      const z=axis===2&&station===sign?sign*span[2]:station*span[2]*.72
      let r=0,g=0,b=0,er=0,eg=0,eb=0,alpha=0,near=0,depth=0
      let red2=0,green2=0,blue2=0,lit=0,lit2=0
      const rotation=tau*((cell*.38196601125)%1),cos=Math.cos(rotation),sin=Math.sin(rotation)
      const scramble=Math.imul(frame+1,0x85ebca77)^Math.imul(cell+1,0xc2b2ae3d)
      if(data.indirect){
        permute(bounceOrder,scramble^0x6d2b79f5)
        const angle=random(scramble^0x1b873593)*tau
        bounceCos=Math.cos(angle);bounceSin=Math.sin(angle)
      }
      if(soft){
        permute(sunOrder,scramble^0x9e3779b9)
        const angle=random(scramble^0x7f4a7c15)*tau
        sunCos=Math.cos(angle);sunSin=Math.sin(angle)
      }
      for(let i=0;i<samples;i++){
        const j=3*i,w=sign*primary[j+2]
        const u=cos*primary[j]-sin*primary[j+1],v=sin*primary[j]+cos*primary[j+1]
        const dx=axis===0?w:u,dy=axis===1?w:axis===0?u:v,dz=axis===2?w:v
        hit.sx=hit.sy=hit.sz=undefined
        if(!cast(x,y,z,dx,dy,dz,12,hit))continue
        const nx=hit.sx??hit.x,ny=hit.sy??hit.y,nz=hit.sz??hit.z
        const weight=coverage(hit,dy,true)
        if(!weight)continue
        if(hit.id){contacts++;near+=weight}
        if(hit.wheel)wheelContacts++
        const px=x+hit.t*dx+hit.x*.00035,py=y+hit.t*dy+hit.y*.00035,pz=z+hit.t*dz+hit.z*.00035
        const seed=Math.imul(frame+1,0x85ebca77)+Math.imul(cell*samples+i,0xc2b2ae3d)
        let sun=0,lx=sx,ly=sy,lz=sz
        if(sunGain>0){
          if(soft){
            const k=sunOrder[i],scale=disc[k+2]
            const u=sunCos*disc[k]-sunSin*disc[k+1],v=sunSin*disc[k]+sunCos*disc[k+1]
            lx=sx*scale+u*ux+v*vx;ly=sy*scale+u*uy+v*vy;lz=sz*scale+u*uz+v*vz
          }
          if(hit.x*lx+hit.y*ly+hit.z*lz>0)sun=Math.max(0,nx*lx+ny*ly+nz*lz)
          if(sun>0&&cast(px,py,pz,lx,ly,lz,Infinity,null,hit)){shadows++;sun=0}
          const visible=weight*sun
          lit+=visible;lit2+=visible*visible
        }
        // Distant surfaces replace the sky, but only near receivers launch
        // an indirect ray. Both hits use the sampled solar direction.
        let fraction=pavement&&!groups.length&&hit.tree===track&&hit.material===0?pavementBounce():-1
        if(fraction<0)fraction=data.indirect&&hit.t<12?bounce(px,py,pz,nx,ny,nz,i,lx,ly,lz):0
        illuminate(nx,ny,nz)
        const red=weight*hit.tint[0]*(ambientRGB[0]*(1-fraction)+sr*sun+(fraction?fraction*secondary.r:0))
        const green=weight*hit.tint[1]*(ambientRGB[1]*(1-fraction)+sg*sun+(fraction?fraction*secondary.g:0))
        const blue=weight*hit.tint[2]*(ambientRGB[2]*(1-fraction)+sb*sun+(fraction?fraction*secondary.b:0))
        r+=red;g+=green;b+=blue;red2+=red*red;green2+=green*green;blue2+=blue*blue
        if(emitters.length&&lampSample(px,py,pz,nx,ny,nz,seed)){
          er+=weight*hit.tint[0]*incident[0];eg+=weight*hit.tint[1]*incident[1];eb+=weight*hit.tint[2]*incident[2]
        }
        alpha+=weight;depth+=weight/(.35+hit.t)
      }
      temp[index]=r/samples;temp[index+1]=g/samples;temp[index+2]=b/samples
      temp[index+3]=alpha/samples;temp[index+4]=near/samples;temp[index+5]=depth/samples
      direct[3*cell]=er/samples;direct[3*cell+1]=eg/samples;direct[3*cell+2]=eb/samples
      // Misses contribute zeros. Estimate variance of the mean, retaining
      // visibility separately so dark asphalt still records a sun cut.
      const den=samples*Math.max(1,samples-1)
      exposure[cell]=lit/samples
      sunNoise[cell]=Math.max(0,lit2-lit*lit/samples)/den
      rgbNoise[cell]=Math.max(0,red2-r*r/samples,green2-g*g/samples,blue2-b*b/samples)/den
    }
    const output=new Float32Array(18*4)
    // Shadow visibility must never change the apparent area of the sky.
    // Use geometry alone for spatial weights and coverage history.
    function edge(a,b){
      const i=6*a,j=6*b
      return Math.abs(temp[j+4]-temp[i+4])*6+Math.abs(temp[j+5]-temp[i+5])*4+
        Math.abs(temp[j+3]-temp[i+3])*3
    }
    // Limit how much an adjacent sunlit station spills across a shadow
    // boundary. This response is monotone: darkening a neighbour cannot
    // brighten the receiver by making that neighbour's weight vanish.
    function correction(delta,range){
      return delta*range/(range+Math.abs(delta))
    }
    // Reproject static radiance and visibility to the current chassis
    // stations before comparing temporal moments. Do not slide a rival or
    // headlamp along the track. Fill exposed ends with a shorter history.
    const motion=frame&&data.motion
    if(motion){
      for(let cell=0;cell<18;cell++){
        const face=cell%6,row=Math.floor(cell/6)-1
        const nose=face===5?span[2]:span[2]*.72,tail=face===4?span[2]:span[2]*.72
        const z=motion[2]+(row<0?-nose:row>0?tail:0)
        const t=Math.min(1,Math.abs(z)/Math.max(.1,z<0?nose:tail))
        const center=face+6,end=z<0?face:face+12
        for(let j=0;j<6;j++)projected[6*cell+j]=(1-t)*prior[6*center+j]+t*prior[6*end+j]
        oldExposure[cell]=(1-t)*lastExposure[center]+t*lastExposure[end]
      }
      prior.set(projected);lastExposure.set(oldExposure)
    }
    for(let cell=0;cell<18;cell++){
      const i=cell*6
      const left=cell>=6 ? .24*Math.exp(-edge(cell,cell-6)) : 0,right=cell<12 ? .24*Math.exp(-edge(cell,cell+6)) : 0
      const rgbStep=Math.max(Math.abs(prior[i]-temp[i]),Math.abs(prior[i+1]-temp[i+1]),Math.abs(prior[i+2]-temp[i+2]))
      const lightStep=Math.abs(exposure[cell]-lastExposure[cell])
      // A bridge can cut direct light without changing receiver geometry.
      // Ignore temporal changes within one estimated standard error.
      const shapeChange=Math.abs(prior[i+4]-temp[i+4])*4+Math.abs(prior[i+5]-temp[i+5])*2+
        Math.abs(prior[i+3]-temp[i+3])*2
      const sigma=Math.sqrt(rgbNoise[cell]+lastRgbNoise[cell])
      const change=shapeChange+4*Math.max(0,rgbStep-sigma,
        lightStep-Math.sqrt(sunNoise[cell]+lastSunNoise[cell]))
      let keep=frame?retention*Math.min(frame/(frame+1),.84):0
      if(motion){
        const exposed=Math.max(0,Math.abs(motion[2]+(Math.floor(cell/6)-1)*span[2]*.72)-span[2]*.72)
        keep/=1+.38*exposed+.63*Math.abs(motion[0])+1.6*Math.abs(motion[1])
      }
      const inv=1/(1+left+right)
      for(let c=0;c<4;c++){
        const j=i+c,history=keep*Math.max(0,1-(c<3?change:shapeChange))
        let lamp=0,estimate
        if(c<3){
          const range=.01+.25*temp[j]
          estimate=temp[j]+inv*((left?left*correction(temp[j-36]-temp[j],range):0)+
            (right?right*correction(temp[j+36]-temp[j],range):0))
          const slot=3*cell+c
          // Tail and rain lights switch abruptly. Keep their diffuse term
          // spatially filtered and let it drop on the first unlit update.
          lamp=inv*(direct[slot]+(left?left*direct[slot-18]:0)+(right?right*direct[slot+18]:0))
        }else estimate=inv*(temp[j]+(left?left*temp[j-36]:0)+(right?right*temp[j+36]:0))
        // Clip only the historical contribution to a variance-dependent
        // range. New exposure is always admitted, including a black cut.
        const delta=prior[j]-estimate
        const radius=c<3&&motion ? .004+2.5*sigma:Infinity
        prior[j]=estimate+Math.min(radius,Math.max(-radius,delta))*history
        output[4*cell+c]=prior[j]+lamp
      }
      prior[i+4]=temp[i+4];prior[i+5]=temp[i+5]
      lastExposure[cell]=exposure[cell];lastSunNoise[cell]=sunNoise[cell];lastRgbNoise[cell]=rgbNoise[cell]
    }
    const transfers=[output.buffer]
    let sunStrip
    if(data.cabin&&sunGain>0){
      const {station,step,samples:count}=data.cabin
      const moving=step[0]**2+step[1]**2+step[2]**2>.0001
      const visibility=new Float32Array(moving?6:1)
      // Trace from opposite sides of the dash through the same solar disc
      // as the car. The glass aperture and roof are resolved in the cabin.
      for(let j=0;j<visibility.length;j++){
        const x=station[0]+j*step[0],y=station[1]+j*step[1],z=station[2]+j*step[2]
        let visible=0
        for(let s=0;s<count;s++){
          const r=sunRadius*Math.sqrt((s+.5)/count),angle=s*2.39996322973
          const u=r*Math.cos(angle),v=r*Math.sin(angle),k=1/Math.sqrt(1+r*r)
          const left=(s+.5)/count-.5
          const dx=k*(sx+u*ux+v*vx),dy=k*(sy+u*uy+v*vy),dz=k*(sz+u*uz+v*vz)
          if(!cast(x+left*.52,y+(s%2?.09:-.04),z+left*.19,dx,dy,dz,Infinity,null,null,true))visible++
          else shadows++
        }
        visibility[j]=visible/count
      }
      sunStrip={step,samples:visibility};transfers.push(visibility.buffer)
    }
    if(pavement)transfers.push(pavement.output.buffer)
    frame++
    const workerMs=started?performance.now()-started:0
    host.postMessage({output,rays,secondaryRays,secondaryHits,contacts,wheelContacts,triangles,shadows,playerBlocked,
      structureBlocked,structureTriangles,structureHits,structureBounces,terrainTriangles,terrainHits,roadRefit:!!road&&!!track.refitted,
      roadReuse:!road,workerMs,sunStrip,pavement,pavementRays,pavementLookups,emitters:emitters.length,emitterRays,emitterBlocked,
      emitterCandidates,temporalReuse,spatialReuse,frame},transfers)
  }
}
