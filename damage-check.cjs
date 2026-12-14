const assert=require('node:assert/strict')
const {chromium}=require('playwright-core')
const {build}=require('esbuild')

async function check(){
  const bundle=await build({stdin:{resolveDir:__dirname,contents:`
    import {cars,route,tracks} from './catalog.js'
    import {Drive} from './drive.js'
    import {vehicle,dispose} from './models.js'
    import {deformation} from './crumple.js'
    import {wetFinish,updateWetFinish} from './vehicle-finish.js'
    import {Color,Vector3,Quaternion,WebGLRenderer,Scene,PerspectiveCamera,HemisphereLight,DirectionalLight,Mesh,MeshPhysicalMaterial,MeshStandardMaterial,BufferGeometry,Float32BufferAttribute,Group} from 'three'
    const path=route(tracks.find(track=>track.id==='IT'))
    const scene=new Scene(),camera=new PerspectiveCamera(38,1.6,0.1,30)
    const sun=new DirectionalLight(0xfff4ed,3.4)
    sun.position.set(3,5,-3)
    scene.add(sun,new HemisphereLight(0xf6faff,0x747476,1.7))
    camera.position.set(4,1.6,-4.4);camera.lookAt(0,0.64,0)
    const renderer=new WebGLRenderer({preserveDrawingBuffer:true})
    renderer.setSize(384,240,false)
    const graphics=renderer.getContext(),allocated=new WeakMap()
    const allocate=graphics.bufferData.bind(graphics)
    graphics.bufferData=(target,data,...args)=>{
      allocate(target,data,...args)
      if(target===graphics.ARRAY_BUFFER&&data instanceof Float32Array)allocated.set(data,graphics.getParameter(graphics.ARRAY_BUFFER_BINDING))
    }
    function readBack(car,uploads,phase){
      const previous=graphics.getParameter(graphics.COPY_READ_BUFFER_BINDING)
      try{
        for(const [index,{buffer}] of uploads.entries()){
          const handle=allocated.get(buffer.array)
          if(!handle)throw Error(car.name+' unallocated attribute '+index)
          const actual=new Float32Array(buffer.array.length)
          graphics.bindBuffer(graphics.COPY_READ_BUFFER,handle)
          graphics.getBufferSubData(graphics.COPY_READ_BUFFER,0,actual)
          if(graphics.getError()!==graphics.NO_ERROR)throw Error(car.name+' WebGL readback failed')
          for(let offset=0;offset<actual.length;offset++)if(actual[offset]!==buffer.array[offset]){
            throw Error(car.name+' stale WebGL buffer '+index+' at '+offset+' after '+phase)
          }
        }
      }finally{graphics.bindBuffer(graphics.COPY_READ_BUFFER,previous)}
    }
    function render(root){
      const context=renderer.getContext(),data=new Uint8Array(384*240*4)
      scene.add(root);renderer.render(scene,camera);scene.remove(root)
      context.readPixels(0,0,384,240,context.RGBA,context.UNSIGNED_BYTE,data)
      if(context.getError()!==context.NO_ERROR||context.isContextLost())throw Error('Damage rendering failed')
      return data
    }
    function changedPixels(before,after){
      let count=0
      for(let channel=0;channel<before.length;channel+=4){
        if(Math.abs(before[channel]-after[channel])+Math.abs(before[channel+1]-after[channel+1])+Math.abs(before[channel+2]-after[channel+2])>12)count++
      }
      return count
    }
    function impacts(car){
      const sim=new Drive(path,car,{damage:true,wet:false,race:false})
      const states=[]
      for(const [speed,side,yaw] of [[14,1,0.48],[38,-1,-0.83],[29,1,2.12]]){
        const previous=sim.damage.total
        sim.reset()
        if(sim.damage.total!==previous)throw Error(car.name+' reset erased damage')
        const road=sim.road,across=side*(road.width+5.46)
        Object.assign(sim,{x:road.x+road.rx*across,z:road.z+road.rz*across,yaw:road.yaw+yaw,speed})
        sim.locate()
        if(!(sim.damage.total>previous&&sim.impact>0))throw Error(car.name+' no contact impulse')
        if(!sim.damage.contact?.wall||sim.damage.contact.serial!==states.length+1)throw Error(car.name+' missing wall contact')
        states.push({...sim.damage,contact:sim.damage.contact})
      }
      return states
    }
    function splitContact(car){
      const panel=new BufferGeometry(),body=new Group(),paint=new MeshPhysicalMaterial()
      const height=car.height*0.30,depth=-car.length/2,offset=car.width*0.38
      const points=[]
      for(const point of [-offset,0,offset])points.push(point,height,depth,point+0.025,height,depth,point,height+0.025,depth)
      panel.setAttribute('position',new Float32BufferAttribute(points,3));panel.computeVertexNormals()
      body.add(new Mesh(panel,paint))
      const rig=deformation(body,car),position=panel.attributes.position
      const dent=(front,right)=>rig.dent({front,total:front,contact:{right,forward:-depth}})
      dent(0.4,-offset)
      const first=position.getZ(0)
      if(first<=position.getZ(6))throw Error(car.name+' first contact missed the left side')
      dent(0.8,offset)
      if(position.getZ(0)<=first||position.getZ(6)<=first)throw Error(car.name+' prior dent moved across nose')
      const middle=position.getZ(3)
      const shader={uniforms:{},vertexShader:'',fragmentShader:''}
      paint.onBeforeCompile(shader,renderer)
      const uniforms=shader.uniforms
      if(Math.abs(uniforms.panelCenters.value.x+offset)>1e-6||Math.abs(uniforms.secondaryCenters.value.x-offset)>1e-6||uniforms.secondaryDamage.value.x!==0.4)throw Error(car.name+' paint did not retain both contacts')
      rig.restore();dent(0.8,0)
      if(position.getZ(3)-middle<0.01)throw Error(car.name+' two separate contacts collapsed to one')
      function rub(speed,count){
        rig.restore()
        const road=path.get(0),damage={front:.4,right:.6,total:.8}
        const driver={car,road,damage,settings:{damage:true},speed,clock:0,yaw:road.yaw,progress:0,side:road.width+5.48-car.width*.5,path,lat:0,yawRate:0}
        rig.dent(damage,driver)
        const shader={uniforms:{},vertexShader:'',fragmentShader:''}
        paint.onBeforeCompile(shader,renderer)
        const [front,rear,left,right]=shader.uniforms.wallScrapes.value
        const version=position.version
        for(let frame=1;frame<=count;frame++){
          driver.clock=.2*frame/count;rig.dent(damage,driver)
        }
        const mark=right.clone()
        driver.side=0;driver.clock+=.025;rig.dent(damage,driver)
        if(front.z||rear.z||left.z||!mark.equals(right)||position.version!==version)throw Error('Wall rub changed side, faded or uploaded a mesh')
        rig.restore()
        if(right.z)throw Error('Repair left wall rub in place')
        return mark
      }
      const forward=rub(26,6),fast=rub(26,24),reverse=rub(-26,6)
      if(forward.z<=0||Math.abs(forward.z-fast.z)>1e-6||forward.x<=reverse.x)throw Error('Wall rub direction or frame-rate dependence')
      function bounce(normalForward,normalRight,slide,opponent,site){
        const contact={wall:true,right:Math.sign(normalRight)*car.width*.5,forward:Math.sign(normalForward)*car.length*.5,speed:9,normalForward,normalRight,
          slideForward:-9*normalForward+slide*normalRight,slideRight:-9*normalRight-slide*normalForward}
        const damage={front:.5,total:.5,contact}
        const driver={damage,speed:0,roll:.02,pitch:-.02,side:site?.side??0,road:path.get(0),heading:0,distance:site?.station}
        const sim={clock:0,path,settings:{damage:true,wet:site?.wet},...opponent?{}:driver}
        if(site)sim.path={...path,step:1,track:{...path.track,id:site.id,length:5807}}
        const draw=()=>rig.dent(damage,sim,opponent?driver:null)
        draw()
        const shader={uniforms:{},vertexShader:'',fragmentShader:''}
        paint.onBeforeCompile(shader,renderer)
        const rubs=shader.uniforms.wallScrapes.value,first=rubs.map(mark=>mark.clone()),version=position.version
        const pigments=shader.uniforms.wallPigments.value
        if(site){
          const mark=pigments[normalRight>0?3:2]
          const paint=new Color(mark.x,mark.y,mark.z).getHex()
          if(paint!==site.color||shader.uniforms.solidWall.value!==site.solid||mark.w!==site.adhesion)throw Error('Wall pigment mismatch at '+site.id)
        }
        if(!slide&&pigments.some(mark=>mark.w))throw Error('Normal impact transferred wall pigment')
        draw();sim.clock=.03;draw()
        if(position.version!==version||rubs.some((mark,index)=>!mark.equals(first[index])))throw Error('Repeated or paused wall impact')
        rig.restore()
        if(rubs.some(mark=>mark.lengthSq()))throw Error('Repair left wall impact marks')
        if(pigments.some(mark=>mark.lengthSq()))throw Error('Repair left wall pigment')
        return first
      }
      const rightHit=bounce(0,1,-28,false),leftHit=bounce(0,-1,28,true)
      if(!(rightHit[3].z>0&&rightHit[3].w>0&&rightHit[3].equals(leftHit[2]))||rightHit[2].z||leftHit[3].z)throw Error('Lost isolated wall scrape')
      const frontHit=bounce(1,0,-19,false),backHit=bounce(-1,0,-19,true)
      if(!(frontHit[0].z>0&&frontHit[0].w>0&&frontHit[0].z===backHit[1].z&&frontHit[0].x>backHit[1].x)||frontHit[1].z||backHit[0].z)throw Error('Bumper scrape reversed or missing')
      if(bounce(.8,.6,0,false).some(mark=>mark.z))throw Error('A normal impact created sliding damage')
      const corner=bounce(.8,.6,23,true)
      if(!(corner[0].z>corner[3].z&&corner[3].z>0)||corner[1].z||corner[2].z)throw Error('Oblique wall scrape missed its corner')
      for(const id of ['CA','AZ','US9','US7','US8'])bounce(0,1,-28,false,{id,color:0xf2f3ef,solid:true,adhesion:1})
      bounce(0,1,-28,false,{id:'CA',color:0xf2f3ef,solid:true,wet:true,adhesion:.36})
      bounce(0,1,-28,false,{id:'US5',color:0x669fd1,solid:false,wet:true,adhesion:.64})
      for(const side of [-1,1])bounce(0,side,-28,true,{id:'JP',station:5807+2568,side,color:side>0?0xff6d0e:0xe6e8e5,solid:false,adhesion:1})
      function wash(id,wet,speed,frames,station=0){
        const contact={wall:true,right:car.width*.5,forward:0,speed:9,normalForward:0,normalRight:1,slideRight:-9,slideForward:-28}
        const state={right:.46,total:.46,contact}
        const sim={clock:0,speed,progress:station,path:{track:tracks.find(track=>track.id===id)},settings:{damage:true,wet},damage:state}
        rig.dent(state,sim)
        const shader={uniforms:{},vertexShader:'',fragmentShader:''}
        paint.onBeforeCompile(shader,renderer)
        const pigment=shader.uniforms.wallPigments.value[3],rub=shader.uniforms.wallScrapes.value[3]
        const start=pigment.w,scar=rub.clone(),version=position.version
        for(let frame=0;frame<=frames;frame++){
          sim.clock=frame*48/frames;rig.dent(state,sim)
          if(!frame&&pigment.w!==start)throw Error('Wash advanced during pause')
        }
        if(!scar.equals(rub)||version!==position.version)throw Error('Rain washed out permanent abrasion')
        const fraction=pigment.w/start
        rig.restore()
        return fraction
      }
      const slow=wash('CA',true,0,10),fastWash=wash('CA',true,52,10),fine=wash('CA',true,52,480)
      if(!(fastWash>0&&fastWash<slow&&slow<1&&Math.abs(fastWash-fine)<1e-6))throw Error('Water erosion rate mismatch')
      if(wash('CA',false,52,10)!==1||wash('CA',true,52,10,1740)!==1||wash('US5',true,52,10)<=fastWash)throw Error('Shelter or wall material ignored during wash')
      rig.restore();panel.dispose();paint.dispose()
    }
    function sparseImpacts(car){
      const panel=new BufferGeometry(),body=new Group(),paint=new MeshPhysicalMaterial()
      const points=[],block=9*512
      for(const depth of [-car.length*.5,0,car.length*.5])for(let index=0;index<512;index++){
        points.push(0,.4,depth,.03,.4,depth,0,.43,depth)
      }
      panel.setAttribute('position',new Float32BufferAttribute(points,3));panel.computeVertexNormals()
      body.add(new Mesh(panel,paint))
      const rig=deformation(body,car),position=panel.attributes.position
      rig.dent({front:.32,total:.32})
      if(position.updateRanges.length!==1||position.updateRanges[0].start!==0||position.updateRanges[0].count!==block)throw Error('Forward collision modified unrelated faces')
      for(const attribute of [position,panel.attributes.normal])attribute.clearUpdateRanges()
      rig.dent({rear:.28,total:.28})
      if(position.updateRanges.length!==2||position.updateRanges[1].start!==block*2)throw Error('Missing rear impact or front repair')
      if(position.getZ(0)!==Math.fround(points[2])||position.array[block*2+2]>=Math.fround(points[block*2+2]))throw Error('Disjoint damage did not follow changed face')
      for(const depth of [-1,1]){
        const start=depth===1?block*2:0
        rig.dent(depth===1?{rear:.47,total:.47}:{front:.47,total:.47})
        if(position.array[start+2]===Math.fround(points[start+2]))throw Error('Revisited collision missed cached face')
        for(let item=start+9;item<start+block;item++)if(position.array[item]!==position.array[start+item%9])throw Error('Repeated vertex separated from its source')
      }
      rig.restore();panel.dispose();paint.dispose()
    }
    function slicedUploads(car){
      const panel=new BufferGeometry(),body=new Group(),paint=new MeshPhysicalMaterial()
      const points=[],slice=64*9
      for(let vertex=0;vertex<512;vertex++){
        const depth=vertex===177?-car.length*.5:vertex===408?car.length*.5:0
        points.push(0,.4,depth,.03,.4,depth,0,.43,depth)
      }
      panel.setAttribute('position',new Float32BufferAttribute(points,3));panel.computeVertexNormals()
      body.add(new Mesh(panel,paint))
      const rig=deformation(body,car)
      function range(first,last){
        for(const attribute of [panel.attributes.position,panel.attributes.normal]){
          const ranges=attribute.updateRanges
          if(ranges.length!==1||ranges[0].start!==first*slice||ranges[0].count!==(last-first)*slice)throw Error('Incorrect partial upload '+JSON.stringify(ranges))
        }
      }
      rig.dent({front:.32,total:.32});range(2,3)
      rig.dent({rear:.47,total:.47});range(2,7)
      rig.dent({rear:.54,total:.54});range(2,7)
      for(const attribute of [panel.attributes.position,panel.attributes.normal])attribute.clearUpdateRanges()
      rig.restore();range(6,7)
      panel.dispose();paint.dispose()
    }
    function splitGlazing(car){
      const geometry=new BufferGeometry(),body=new Group(),glass=new MeshStandardMaterial()
      const across=car.width*.26,height=car.height*.72,along=-car.length*.18
      const points=[]
      for(const side of [-1,1])points.push(side*across,height,along,side*across+.032,height,along,side*across,height+.032,along+.057)
      geometry.setAttribute('position',new Float32BufferAttribute(points,3));geometry.computeVertexNormals()
      body.userData.glazing=glass;body.add(new Mesh(geometry,glass))
      const rig=deformation(body,car),compile=glass.onBeforeCompile
      const dent=(front,side)=>rig.dent({front,total:front,contact:{right:side*across,forward:car.length*.5}})
      dent(.59,-1)
      const shader={uniforms:{},vertexShader:'',fragmentShader:''}
      glass.onBeforeCompile(shader,renderer)
      const cracks=shader.uniforms.glassBreaks.value,first=cracks[0].clone()
      const span=shader.uniforms.glassAcross.value[0],rise=shader.uniforms.glassRise.value[0]
      const surfaceNormal=new Vector3().fromBufferAttribute(geometry.attributes.normal,0)
      if(Math.abs(span.dot(rise))+Math.abs(span.dot(surfaceNormal))+Math.abs(rise.dot(surfaceNormal))+Math.abs(span.length()-1)+Math.abs(rise.length()-1)>1e-6)throw Error('Crack plane does not follow the windshield')
      if(first.x>=0||!first.w||cracks[4].w)throw Error('Unexpected first windshield impact')
      dent(.92,1)
      if(cracks[0].x!==first.x||cracks[0].w<=first.w||cracks[4].x<=0||!cracks[4].w)throw Error('Windshield lost the initial or second crack')
      rig.restore()
      if(glass.onBeforeCompile!==compile)throw Error('Windshield material not restored')
      geometry.dispose();glass.dispose()
    }
    function transferPaint(rig,damage,car){
      const contact={wall:false,speed:8,right:car.width*.5,forward:0,paintColor:0x23fa00,slideRight:-8,slideForward:12}
      const state={front:0,rear:0,left:0,right:.43,total:.43,contact}
      const sim={clock:1,settings:{damage:true,wet:false},speed:0,damage:state}
      damage.dent(state,sim)
      const shader={uniforms:{},vertexShader:'',fragmentShader:''}
      rig.finish[1].onBeforeCompile(shader,renderer)
      const marks=shader.uniforms.transferStreaks.value,colors=shader.uniforms.transferPigments.value
      const streak=marks[3],amount=streak.w
      if(!(amount>0&&streak.x<0)||marks.slice(0,3).some(mark=>mark.w)||colors[3].getHex()!==contact.paintColor)throw Error('Incorrect paint transfer')
      const start=streak.clone()
      damage.dent(state,sim)
      if(!start.equals(streak))throw Error('Paint transfer advanced during pause')
      sim.clock+=.015;damage.dent(state,sim)
      const intermediate=streak.clone()
      sim.clock+=.2;damage.dent(state,sim)
      if(!(start.y<intermediate.y&&intermediate.y<streak.y&&streak.x<intermediate.x&&intermediate.x<start.x))throw Error('Paint transfer did not spread in slide direction')
      const first=render(rig.root)
      state.contact={...contact,paintColor:0x2244ff}
      damage.dent(state,sim)
      sim.clock+=.215;damage.dent(state,sim)
      const second=render(rig.root)
      if(colors[3].getHex()!==state.contact.paintColor||changedPixels(first,second)<4)throw Error('No visible impact from donor paint')
      const prior=streak.clone()
      state.contact={...state.contact,forward:.43}
      damage.dent(state,sim)
      if(!prior.equals(streak))throw Error('Continuing scrape shrank on contact')
      sim.clock+=.2;damage.dent(state,sim)
      if(streak.x-streak.y>=prior.x-prior.y||streak.x+streak.y<prior.x+prior.y-1e-6)throw Error('Continuing scrape did not retain older paint')
      const extended=render(rig.root)
      state.contact={...contact,wall:true}
      damage.dent(state,sim)
      if(changedPixels(extended,render(rig.root)))throw Error('Wall contact added vehicle paint')
      damage.restore()
      if(marks.some(mark=>mark.w))throw Error('Paint transfer survived repair')
      sim.settings.wet=true;state.contact={...contact,slideForward:-12}
      damage.dent(state,sim)
      if(!(streak.x>0&&streak.w>0&&streak.w<amount))throw Error('Wet or reversed paint transfer incorrect')
      damage.restore()
    }
    function checkWindshield(rig,damage,car){
      const hit={front:.6,total:.6,contact:{right:-.46,forward:car.length*.5}}
      damage.dent(hit)
      if(hit.windshieldHits?.length!==1||hit.windshieldHits[0].across>=0||Object.keys(hit).includes('windshieldHits'))throw Error('Missing left glass impact')
      hit.contact.right=.52;hit.front=hit.total=.93
      damage.dent(hit)
      if(hit.windshieldHits?.length!==2||hit.windshieldHits[1].across<=0)throw Error('Missing second glass impact')
      const shader={uniforms:{},vertexShader:'',fragmentShader:''}
      rig.body.userData.glazing.onBeforeCompile(shader,renderer)
      const anchors=shader.uniforms.glassBreaks.value
      for(const [index,point] of hit.windshieldHits.entries()){
        const position=rig.body.userData.wipers.sample(new Vector3(),point.across,point.height)
        if(position.distanceTo(anchors[index*4])>.004||point.strain!==anchors[index*4].w)throw Error('Windshield projection mismatch')
      }
      const moisture=shader.uniforms.crackMoisture
      if(!moisture||moisture.value!==0)throw Error('Dry windshield retained moisture')
      const film=material=>{
        const shader={uniforms:{},vertexShader:'',fragmentShader:''}
        material.onBeforeCompile(shader,renderer)
        return shader.uniforms.scuffMoisture
      }
      const paint=film(rig.finish[1]),trim=film(rig.body.children.find(mesh=>mesh.material?.userData.trimScuffs).material)
      if(!paint||paint!==trim||paint.value!==0)throw Error('Damaged trim and body do not share water film')
      wetFinish([rig],true)
      updateWetFinish(rig,0,0,20)
      if(moisture.value!==1||paint.value!==1)throw Error('Damage did not receive rain')
      rig.body.userData.wipers.update(.72)
      updateWetFinish(rig,.24,0,20)
      if(moisture.value!==1)throw Error('Wiper incorrectly emptied fractures')
      updateWetFinish(rig,4.24,1,20)
      if(!(moisture.value>0&&moisture.value<.3&&paint.value>moisture.value&&paint.value<.8))throw Error('Tunnel drying failed')
      wetFinish([rig],false)
      rig.body.userData.wipers.update(0)
      if(moisture.value!==0||paint.value!==0)throw Error('Dry restart retained drops')
      damage.restore()
      if(hit.windshieldHits)throw Error('Windshield impacts survived repair')
    }
    function rearLights(rig,damage,car){
      const lens=rig.body.userData.stopLens
      if(!lens)throw Error(car.name+' missing brake light material')
      const originalPosition=camera.position.clone(),originalAim=camera.quaternion.clone()
      const compile=lens.onBeforeCompile,key=lens.customProgramCacheKey
      camera.position.set(0,.73,car.length*.5+2.73);camera.lookAt(0,.73,0)
      damage.dent({rear:.92,right:1,total:.98})
      const masked=render(rig.root)
      const shader={uniforms:{},vertexShader:'',fragmentShader:''}
      lens.onBeforeCompile(shader,renderer)
      const hits=shader.uniforms.lampHits.value
      if(hits[0].x>=0||hits[1].x<=0||!hits[1].w)throw Error(car.name+' brake lens crack misplaced')
      hits[1].w=0
      const noCrack=render(rig.root)
      if(!changedPixels(masked,noCrack))throw Error(car.name+' missing brake lens cracks')
      lens.onBeforeCompile=compile;lens.customProgramCacheKey=key;lens.needsUpdate=true
      const clear=render(rig.root)
      let left=0,right=0
      for(let index=0;index<clear.length;index+=4){
        const change=Math.max(0,clear[index]-masked[index])
        if((index/4)%384<192)left+=change
        else right+=change
      }
      damage.restore();camera.position.copy(originalPosition);camera.quaternion.copy(originalAim)
      if(!(right>left&&left>0))throw Error(car.name+' brake light damage missing or reversed '+left+'/'+right)
      const state={front:.71,rear:.71,left:.41,right:.41,total:.98,corners:[.96,0,0,.96]}
      damage.dent(state)
      const frontLens=rig.body.children.find(mesh=>mesh.material?.userData.headLight).material
      const head=frontLens.userData.headLight
      const tail=lens.userData.tailLight
      if(head.x>=1||head.y!==1||tail.x!==1||tail.y!==head.x)throw Error(car.name+' corner light damage leaked across axles')
      const version=rig.body.children.find(mesh=>mesh.isMesh).geometry.attributes.position.version
      const tilt=frontLens.userData.beamTilt,rest=tilt.clone()
      const moving={settings:{damage:true},clock:1.053,speed:49,airDamageDrag:291,damage:state}
      damage.dent(state,moving)
      if(tilt.equals(rest)||tilt.z!==rest.z||tilt.w!==rest.w)throw Error('Vibration affected wrong headlight')
      const shaking=tilt.clone()
      damage.dent(state,moving)
      if(!tilt.equals(shaking))throw Error('Lamp drifted while paused')
      moving.speed=0;moving.clock+=.37;damage.dent(state,moving)
      if(!tilt.equals(rest))throw Error('Lamp did not settle')
      state.corners[2]=.74;damage.dent(state)
      if(!(tail.y<tail.x&&tail.x<1)||head.y!==1)throw Error(car.name+' second corner light damage missing')
      const moisture=material=>{
        const shader={uniforms:{},vertexShader:'',fragmentShader:''}
        material.onBeforeCompile(shader,renderer)
        return shader.uniforms.lampMoisture
      }
      const nose=moisture(frontLens),rear=moisture(lens)
      moving.settings.wet=true
      moving.path={track:{id:'MC',length:3337}};moving.progress=1400
      damage.dent(state,moving)
      if(nose.value!==1||rear.value!==1)throw Error('Broken lenses failed to collect rain')
      moving.progress=1575;moving.clock+=1;damage.dent(state,moving)
      if(!(nose.value<rear.value&&nose.value>0))throw Error('Tunnel portal did not separate front and rear lights')
      const held=nose.value
      damage.dent(state,moving)
      if(held!==nose.value)throw Error('Lamp dried while paused')
      moving.progress=1695;moving.clock+=6;damage.dent(state,moving)
      if(!(nose.value<.3&&rear.value<.3))throw Error('Lamp water stayed in tunnel')
      moving.settings.wet=false;damage.dent(state,moving)
      if(nose.value||rear.value)throw Error('Lamp moisture survived dry restart')
      if(version!==rig.body.children.find(mesh=>mesh.isMesh).geometry.attributes.position.version)throw Error('Corner light damage uploaded geometry')
      moving.settings.damage=false;damage.dent(state,moving)
      if(frontLens.userData.beamTilt||lens.userData.beamTilt)throw Error('Disabling damage did not restore lenses')
      damage.restore()
    }
    window.fleetCount=cars.length
    window.windshieldCheck=ids=>cars.filter(car=>ids.includes(car.id)).map(car=>{
      const rig=vehicle(car,car.color),wipers=rig.body.userData.wipers
      try{
        if(!wipers?.sample)return {id:car.id,name:car.name,available:false}
        const damage=deformation(rig.body,car)
        const hit={front:.6,total:.6,contact:{right:-.46,forward:car.length*.5}}
        damage.dent(hit)
        const first=hit.windshieldHits?.[0]
        hit.contact.right=.52;hit.front=hit.total=.93
        damage.dent(hit)
        const shader={uniforms:{},vertexShader:'',fragmentShader:''}
        rig.body.userData.glazing.onBeforeCompile(shader,renderer)
        const anchors=shader.uniforms.glassBreaks.value
        const points=hit.windshieldHits??[]
        const error=points.map((point,index)=>wipers.sample(new Vector3(),point.across,point.height).distanceTo(anchors[index*4]))
        const correct=first?.across<0&&points.length===2&&points[1].across>0&&error.every(distance=>distance<=.004)
        const detail=correct?null:{points,anchors:[anchors[0].toArray(),anchors[4].toArray()]}
        damage.restore()
        if(hit.windshieldHits)throw Error(car.name+' retained points')
        return {id:car.id,name:car.name,available:true,correct,error:Math.max(0,...error),detail}
      }finally{dispose(rig.root)}
    })
    window.captureGlass=()=>{
      const car=cars[33],rig=vehicle(car,'#f5f3ec'),damage=deformation(rig.body,car)
      renderer.setSize(1280,800,false)
      renderer.setClearColor(0x394451)
      camera.position.set(-.86,2.06,-2.11);camera.lookAt(0,1.014,-.65)
      scene.add(rig.root)
      const dent=(front,right)=>damage.dent({front,total:front,contact:{right,forward:car.length*.5}})
      dent(.6,-.46);dent(.93,.52)
      renderer.render(scene,camera)
      const image=renderer.domElement.toDataURL('image/jpeg',.97).split(',')[1]
      scene.remove(rig.root);damage.restore();dispose(rig.root)
      return image
    }
    window.captureWall=(wet=false,barrier=false)=>{
      const car=cars[33],rig=vehicle(car,'#f5f3ec'),damage=deformation(rig.body,car)
      const image=document.createElement('canvas'),context=image.getContext('2d')
      const width=640,height=400,counts=[]
      image.width=width*2;image.height=height*3
      renderer.setSize(width,height,false)
      renderer.setClearColor(0x394451)
      scene.add(rig.root)
      if(wet){wetFinish([rig],true);updateWetFinish(rig,1,0,0)}
      for(const [row,face] of ['right','front','rear'].entries()){
        const normalForward=[0,1,-1][row],normalRight=row?0:1
        const contact={wall:true,right:row?.29:car.width*.5,forward:row?normalForward*car.length*.5:.22,speed:9,normalForward,normalRight}
        const severity=wet?.72:.25
        const state={[face]:severity,total:severity}
        const sim={clock:1,settings:{damage:true,wet},speed:0,damage:state}
        if(row){camera.position.set(.44,.54,-normalForward*(car.length*.5+1.22));camera.lookAt(.16,.39,-normalForward*car.length*.47)}
        else{camera.position.set(2.18,.46,-.32);camera.lookAt(.84,.39,.03)}
        const override={value:0}
        for(const [column,slide] of [wet||barrier?-38:0,-38].entries()){
          if(barrier){
            damage.restore()
            sim.path={track:{id:column?'AZ':'US5'}}
          }
          if(!wet||!column){
            state.contact={...contact,slideForward:-9*normalForward+slide*normalRight,slideRight:-9*normalRight-slide*normalForward}
            damage.dent(state,sim)
          }
          if(wet&&!column)for(const mesh of rig.body.children){
            const material=mesh.material
            if(!material?.userData.trimScuffs&&!material?.isMeshPhysicalMaterial)continue
            const compile=material.onBeforeCompile
            material.onBeforeCompile=function(shader,renderer){
              compile.call(this,shader,renderer)
              shader.uniforms.scuffMoisture=override
            }
          }
          override.value=column
          renderer.render(scene,camera)
          context.drawImage(renderer.domElement,column*width,row*height)
        }
        const pixels=column=>context.getImageData(column*width,row*height,width,height).data
        counts.push(changedPixels(pixels(0),pixels(1)))
        damage.restore()
      }
      if(wet)wetFinish([rig],false)
      scene.remove(rig.root);dispose(rig.root)
      return {counts,image:image.toDataURL('image/jpeg',.96).split(',')[1]}
    }
    window.captureSubstrate=()=>{
      const car=cars[33],rig=vehicle(car,'#f5f3ec'),damage=deformation(rig.body,car)
      damage.dent({front:.99,total:.99,contact:{right:.37,forward:car.length*.5}})
      const image=document.createElement('canvas'),context=image.getContext('2d')
      const width=720,height=450
      image.width=width*2;image.height=height
      renderer.setSize(width,height,false)
      camera.position.set(.39,.459,-2.404);camera.lookAt(.33,.437,-2.06)
      scene.add(rig.root)
      const material=rig.finish[1],compile=material.onBeforeCompile,composite={value:0}
      material.onBeforeCompile=function(shader,renderer){
        compile.call(this,shader,renderer)
        shader.uniforms.panelComposite=composite
      }
      for(let column=0;column<2;column++){
        composite.value=column
        renderer.render(scene,camera)
        context.drawImage(renderer.domElement,column*width,0)
      }
      const pixels=column=>context.getImageData(column*width,0,width,height).data
      const count=changedPixels(pixels(0),pixels(1))
      scene.remove(rig.root);damage.restore();dispose(rig.root)
      return {count,image:image.toDataURL('image/jpeg',.97).split(',')[1]}
    }
    window.captureTransfer=(heavy=false)=>{
      const car=cars[33],rig=vehicle(car,'#f5f3ec'),damage=deformation(rig.body,car)
      const contact={wall:false,speed:9,right:car.width*.5,forward:-.38,paintColor:0x174dda,slideRight:-9,slideForward:22}
      const state={front:0,rear:0,left:0,right:heavy?.99:.59,total:heavy?.99:.59,contact}
      const sim={clock:1,settings:{damage:true,wet:false},speed:0,damage:state}
      const image=document.createElement('canvas'),context=image.getContext('2d')
      image.width=1440;image.height=900
      renderer.setSize(720,450,false)
      renderer.setClearColor(0x394451)
      camera.position.set(3,.69,-.5);camera.lookAt(0,.6,0)
      if(heavy){camera.position.set(1.91,.51,-.28);camera.lookAt(.84,.4,.07)}
      scene.add(rig.root)
      for(let index=0;index<4;index++){
        if(index){sim.clock=[0,1,1.012,1.2][index];damage.dent(state,sim)}
        renderer.render(scene,camera)
        context.drawImage(renderer.domElement,index%2*720,Math.floor(index/2)*450)
      }
      scene.remove(rig.root);damage.restore();dispose(rig.root)
      return image.toDataURL('image/jpeg',.94).split(',')[1]
    }
    window.damageCheck=(ids,oblique)=>cars.filter(car=>!ids.length||ids.includes(car.id)).map(car=>{
      if(car.id===33){splitContact(car);sparseImpacts(car);slicedUploads(car);splitGlazing(car)}
      const rig=vehicle(car,car.color),damage=deformation(rig.body,car)
      if(car.id===33){rearLights(rig,damage,car);transferPaint(rig,damage,car);checkWindshield(rig,damage,car)}
      const preview=render(rig.root)
      const rival=[12,14,23,31,32].includes(car.id)?vehicle(car,'#2672df',true):null
      const rivalPreview=rival&&render(rival.root)
      const meshes=rig.body.children.filter(mesh=>mesh.isMesh)
      const geometries=()=>meshes.map(mesh=>mesh.geometry)
      const finishes=meshes.map(({material,geometry})=>({
        compile:material.onBeforeCompile,cache:material.customProgramCacheKey,box:geometry.boundingBox,sphere:geometry.boundingSphere
      }))
      const capture=()=>geometries().map(geometry=>({
        positions:geometry.attributes.position.array.slice(),
        normals:geometry.attributes.normal.array.slice()
      }))
      const original=capture(),reference=[]
      for(const [group,geometry] of geometries().entries()){
        const positions=geometry.attributes.position.array
        for(let index=0;index<positions.length;index+=9){
          const middle=index+3,end=index+6
          const ab=[positions[middle]-positions[index],positions[middle+1]-positions[index+1],positions[middle+2]-positions[index+2]]
          const ac=[positions[end]-positions[index],positions[end+1]-positions[index+1],positions[end+2]-positions[index+2]]
          const cross=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]]
          const area=Math.hypot(...cross)
          if(!Number.isFinite(area))throw Error(car.name+' non-finite initial triangle')
          if(area>1e-9)reference.push({group,index,area,normal:cross.map(value=>value/area)})
        }
      }
      let flips=0,minRatio=1,degenerate=0,invalid=0,maxNormalError=0
      const examples=[],repairIssues=[]
      const before=new Vector3(),after=new Vector3(),rotation=new Quaternion(),expected=new Vector3(),actual=new Vector3()
      let firstHit=0,slowestHit=0
      const steps=[
        {front:0.91,rear:0.43,left:0.38,right:0.12,total:0.994},
        {front:0.24,rear:0.97,left:0.22,right:0.94,total:0.997},
        {front:1,rear:0.88,left:0.96,right:0.91,total:1},
        {front:0.72,rear:1,left:1,right:0.76,total:1},
        {front:0.98,rear:0.31,left:0.67,right:1,total:1}
      ]
      const angled=[]
      if(oblique)for(const end of [-1,1])for(const side of [-1,1])for(const strike of [.33,.96]){
        const impact={front:0,rear:0,left:0,right:0,total:1,contact:{right:side*car.width*.5,forward:end*car.length*.5}}
        impact[end>0?'front':'rear']=1
        impact[side>0?'right':'left']=strike
        angled.push(impact)
      }
      const cases=[...impacts(car),...angled,...steps,...steps]
      const verifyGpu=car.id===41||car.id===42
      const versions=()=>meshes.map(({geometry})=>geometry.attributes.position.version+geometry.attributes.normal.version)
      const uploads=meshes.flatMap(({geometry})=>[geometry.attributes.position,geometry.attributes.normal]).map(buffer=>({buffer,previous:buffer.array.slice()}))
      let fullBytes=0,dirtyBytes=0
      function syncBuffers(measure=false){
        for(const [index,{buffer,previous}] of uploads.entries()){
          const {array,updateRanges}=buffer
          if(measure)fullBytes+=array.byteLength
          let bound=-1
          for(const {start,count} of updateRanges){
            if(start<=bound)throw Error(car.name+' overlapping upload ranges')
            bound=start+count
            if(start<0||count<=0||start+count>array.length)throw Error(car.name+' invalid upload range')
            if(measure)dirtyBytes+=count*array.BYTES_PER_ELEMENT
            previous.set(array.subarray(start,start+count),start)
          }
          for(let offset=0;offset<array.length;offset++)if(previous[offset]!==array[offset]){
            const attribute=index%2?'normal':'position'
            throw Error(car.name+' missed vertex upload in mesh '+Math.floor(index/2)+' '+attribute+'['+offset+'] '+previous[offset]+' vs '+array[offset]+' ranges '+JSON.stringify(updateRanges))
          }
        }
      }
      const unchanged=(state,phase)=>{
        const baseline=versions()
        damage.dent(state)
        if(versions().some((version,index)=>version!==baseline[index]))throw Error(car.name+' redundant buffer upload during '+phase)
      }
      unchanged({front:0.001,total:0.001},'minor contact')
      for(const state of cases){
        const start=performance.now()
        damage.dent(state)
        const delay=performance.now()-start
        unchanged(state,'duplicate contact')
        if(state===cases[0])firstHit=delay
        else slowestHit=Math.max(slowestHit,delay)
        syncBuffers(state===cases[0])
        if(verifyGpu&&(state===cases[0]||state===cases[2])){
          render(rig.root)
          readBack(car,uploads,state===cases[0]?'single impact':'two impacts before render')
        }
        const live=geometries()
        for(const {group,index,area,normal} of reference){
          const geometry=live[group]
          const positions=geometry.attributes.position.array,normals=geometry.attributes.normal.array
          const middle=index+3,end=index+6
          const ab=[positions[middle]-positions[index],positions[middle+1]-positions[index+1],positions[middle+2]-positions[index+2]]
          const ac=[positions[end]-positions[index],positions[end+1]-positions[index+1],positions[end+2]-positions[index+2]]
          const cross=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]]
          const current=Math.hypot(...cross),projection=cross[0]*normal[0]+cross[1]*normal[1]+cross[2]*normal[2]
          const ratio=projection/area
          if(current<area*1e-5)degenerate++
          if(ratio<0)flips++
          if(ratio<0&&examples.length<4){
            examples.push({group,index,area,ratio,step:cases.indexOf(state),vertices:Array.from(original[group].positions.slice(index,index+9)),deformed:Array.from(positions.slice(index,index+9))})
          }
          minRatio=Math.min(minRatio,ratio)
          if(!Number.isFinite(ratio))invalid++
          before.fromArray(normal);after.fromArray(cross).normalize()
          rotation.setFromUnitVectors(before,after)
          for(let vertex=index;vertex<index+9;vertex+=3){
            expected.fromArray(original[group].normals,vertex).applyQuaternion(rotation)
            actual.fromArray(normals,vertex)
            const error=expected.distanceToSquared(actual)
            if(!Number.isFinite(error)||actual.lengthSq()<1e-10)invalid++
            else maxNormalError=Math.max(maxNormalError,error)
          }
        }
      }
      if(!geometries().some((geometry,index)=>geometry.attributes.position.array.some((component,item)=>component!==original[index].positions[item])))throw Error(car.name+' unchanged by collisions')
      let restoreErrors=0
      function verifyRepair(){
        function issue(group,field,item,actual,expected){
          restoreErrors++
          if(repairIssues.length<4)repairIssues.push({group,field,item,actual,expected})
        }
        meshes.forEach(({geometry,material},index)=>{
          const position=geometry.attributes.position.array,normal=geometry.attributes.normal.array
          const finish=finishes[index]
          if(material.onBeforeCompile!==finish.compile||material.customProgramCacheKey!==finish.cache)issue(index,'material')
          if(geometry.boundingBox!==finish.box||geometry.boundingSphere!==finish.sphere)issue(index,'bounds')
          for(let item=0;item<position.length;item++)if(position[item]!==original[index].positions[item])issue(index,'position',item,position[item],original[index].positions[item])
          for(let item=0;item<normal.length;item++)if(normal[item]!==original[index].normals[item])issue(index,'normal',item,normal[item],original[index].normals[item])
        })
      }
      const damaged=render(rig.root),pixels=changedPixels(preview,damaged)
      if(verifyGpu)readBack(car,uploads,'repeated impacts')
      if(pixels<100)throw Error(car.name+' no visible impact')
      let scuffPixels=0,crackPixels=0
      if([15,33,44].includes(car.id)){
        const state=cases.at(-1),baseline=versions()
        const moving={damage:state,settings:{damage:true},clock:0.22,speed:77,airDamageDrag:655}
        damage.dent(state,moving)
        const active=render(rig.root)
        moving.clock+=.042;damage.dent(state,moving)
        if(!changedPixels(active,render(rig.root)))throw Error(car.name+' damaged panels not responding to airflow')
        moving.speed=0;damage.dent(state,moving)
        if(changedPixels(damaged,render(rig.root)))throw Error(car.name+' stationary panels vibrating')
        moving.speed=26;moving.airDamageDrag=0;moving.clock=.451
        moving.wheels=Array.from({length:4},()=>({bumpVelocity:1.46,velocity:0,load:0,staticLoad:3200}))
        damage.dent(state,moving)
        if(changedPixels(damaged,render(rig.root)))throw Error(car.name+' airborne wheel shook panels')
        moving.wheels[1].load=3480;moving.clock=.468;damage.dent(state,moving)
        if(!changedPixels(damaged,render(rig.root)))throw Error(car.name+' missing right front panel response')
        moving.speed=0;moving.clock=1.18;damage.dent(state,moving)
        if(changedPixels(damaged,render(rig.root)))throw Error(car.name+' panel rebound did not settle')
        if(versions().some((version,index)=>version!==baseline[index]))throw Error(car.name+' panel motion uploaded geometry')
        function isolate(material){
          const index=meshes.findIndex(mesh=>mesh.material===material)
          const {onBeforeCompile,customProgramCacheKey}=material
          material.onBeforeCompile=finishes[index].compile
          material.customProgramCacheKey=finishes[index].cache
          material.needsUpdate=true
          const difference=changedPixels(damaged,render(rig.root))
          material.onBeforeCompile=onBeforeCompile
          material.customProgramCacheKey=customProgramCacheKey
          material.needsUpdate=true
          return difference
        }
        scuffPixels=isolate(rig.finish[1]);crackPixels=isolate(rig.finish[0])
        if(scuffPixels<8)throw Error(car.name+' missing paint scuffs')
        if(crackPixels<4)throw Error(car.name+' missing glass cracks')
        if(car.id===33){
          const trim=meshes.find(mesh=>mesh.material.userData.trimScuffs)?.material
          if(!trim||isolate(trim)<8)throw Error(car.name+' missing graphite damage')
        }
      }
      let rivalAfter
      if(rival){
        if(changedPixels(rivalPreview,render(rival.root)))throw Error(car.name+' impact leaked into rival')
        const rivalDamage=deformation(rival.body,car)
        rivalDamage.dent(steps[0])
        rivalAfter=render(rival.root)
        if(changedPixels(rivalPreview,rivalAfter)<100)throw Error(car.name+' no visible rival damage')
      }
      damage.restore();verifyRepair();syncBuffers()
      if(changedPixels(preview,render(rig.root)))throw Error(car.name+' visible damage persisted after restoration')
      if(verifyGpu)readBack(car,uploads,'repair')
      if(rival){
        if(changedPixels(rivalAfter,render(rival.root)))throw Error(car.name+' restoring player affected rival')
        dispose(rival.root)
      }
      damage.dent(cases[0]);damage.dent({total:0});verifyRepair()
      if(verifyGpu){
        for(const state of steps){
          damage.dent(state)
          damage.dent(cases[1])
          damage.restore()
          verifyRepair();syncBuffers()
          if(changedPixels(preview,render(rig.root)))throw Error(car.name+' paint failed repeated repair')
          readBack(car,uploads,'repeated repair')
        }
      }
      dispose(rig.root)
      return {id:car.id,name:car.name,faces:reference.length,flips,degenerate,invalid,restoreErrors,minRatio,maxNormalError,examples,repairIssues,firstHit,slowestHit,pixels,scuffPixels,crackPixels,dirtyBytes,fullBytes}
    })
  `},bundle:true,write:false,target:'es2022'})
  const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader']})
  try{
    const windshields=process.argv.includes('--windshields')
    const oblique=process.argv.includes('--oblique')
    const ids=process.argv.slice(2).filter(arg=>arg!=='--windshields'&&arg!=='--oblique').map(Number),rows=[]
    let total=ids.length
    do{
      const page=await browser.newPage(),errors=[]
      page.on('pageerror',error=>errors.push(error.stack||error.message))
      page.on('console',message=>{if(message.type()==='error')errors.push(message.text())})
      await page.addScriptTag({content:bundle.outputFiles[0].text})
      if(process.argv.includes('--glass')){
        const image=await page.evaluate(()=>window.captureGlass())
        assert.deepEqual(errors,[])
        require('node:fs').writeFileSync('damage-glass.jpg',Buffer.from(image,'base64'))
        return
      }
      if(process.argv.includes('--wall')||process.argv.includes('--film')||process.argv.includes('--barrier')){
        const wet=process.argv.includes('--film'),barrier=process.argv.includes('--barrier')
        const {image,counts}=await page.evaluate(options=>window.captureWall(...options),[wet,barrier])
        assert.deepEqual(errors,[])
        require('node:fs').writeFileSync(wet?'damage-film.jpg':barrier?'damage-barrier.jpg':'damage-wall.jpg',Buffer.from(image,'base64'))
        console.log(wet?'Water film':barrier?'Barrier coating':'Wall scrape','pixels on right, front, rear',counts)
        assert(counts.every(count=>count>=80))
        return
      }
      if(process.argv.includes('--substrate')){
        const {image,count}=await page.evaluate(()=>window.captureSubstrate())
        assert.deepEqual(errors,[])
        require('node:fs').writeFileSync('damage-substrate.jpg',Buffer.from(image,'base64'))
        console.log('Metal vs composite pixels',count)
        assert(count>=100)
        return
      }
      if(process.argv.includes('--transfer')||process.argv.includes('--chips')){
        const heavy=process.argv.includes('--chips')
        const image=await page.evaluate(heavy=>window.captureTransfer(heavy),heavy)
        assert.deepEqual(errors,[])
        require('node:fs').writeFileSync(heavy?'damage-chips.jpg':'damage-transfer.jpg',Buffer.from(image,'base64'))
        return
      }
      if(!total){
        total=await page.evaluate(()=>window.fleetCount)
        for(let index=0;index<total;index++)ids.push(index)
      }
      const batch=ids.slice(rows.length,rows.length+8)
      const result=await page.evaluate(({subset,windshields,oblique})=>windshields?window.windshieldCheck(subset):window.damageCheck(subset,oblique),{subset:batch,windshields,oblique})
      assert.equal(result.length,batch.length)
      assert.deepEqual(errors,[])
      rows.push(...result)
      await page.close()
      console.log(rows.length+' / '+total+' complete')
    }while(rows.length<total)
    if(windshields){
      const windows=rows.filter(row=>row.available)
      const failures=windows.filter(row=>!row.correct)
      for(const row of failures)console.log(row.id,row.name,JSON.stringify(row.detail))
      console.log(windows.length,'windshields,',failures.length,'mismatches, peak projected error (mm)',Math.max(...windows.map(row=>row.error))*1000)
      assert(windows.length>0)
      assert.equal(failures.length,0)
      return
    }
    console.log(`Visible pixel changes per model: ${Math.min(...rows.map(row=>row.pixels))} to ${Math.max(...rows.map(row=>row.pixels))}`)
    for(const row of rows)if(row.scuffPixels)console.log(`${row.name} paint-only pixel changes: ${row.scuffPixels}`)
    const ratio=rows.reduce((sum,row)=>sum+row.dirtyBytes,0)/rows.reduce((sum,row)=>sum+row.fullBytes,0)
    console.log(`First hit upload vs all vertices and normals: ${(ratio*100).toFixed(1)}%`)
    const output=rows.map(({id,name,faces,flips,degenerate,invalid,restoreErrors,minRatio,maxNormalError,firstHit,slowestHit})=>({id,name,faces,flips,degenerate,invalid,restoreErrors,minRatio:+minRatio.toFixed(4),normalError:+maxNormalError.toFixed(7),firstMs:Math.round(firstHit),repeatMs:Math.round(slowestHit)}))
    console.table(output.filter(row=>process.argv.length>2||[12,14,23,31,32].includes(row.id)||row.flips||row.degenerate||row.invalid||row.restoreErrors||row.normalError>0.00001))
    const failures=rows.filter(row=>row.flips||row.degenerate||row.invalid||row.restoreErrors||row.maxNormalError>0.00001)
    console.log(`Checked ${rows.length} vehicle models; ${failures.length} failures`)
    for(const failure of failures)console.error(failure.id,JSON.stringify({triangles:failure.examples,repaired:failure.repairIssues}))
    assert.equal(rows.length,total)
    assert.equal(failures.length,0)
  }finally{await browser.close()}
}

check().catch(error=>{console.error(error);process.exitCode=1})
