import * as T from 'three'

// A scene, its mirrors and reflection cameras share immutable instance
// arrays. Only the submitted window changes, never the CPU collision IDs.
const views=new WeakMap()

// Bounds follow instance order so each LOD can test just its active prefix.
const probeBlockSize=16
function instanceBounds(target,local,transforms,start){
  // Instance matrices are affine. Along each axis the sign of each matrix
  // coefficient selects the corners with minimum and maximum projection.
  const {min,max}=local
  for(let axis=0;axis<3;axis++){
    const slot=start+axis
    const x=transforms[slot],y=transforms[slot+4],z=transforms[slot+8],offset=transforms[slot+12]
    const low=x*(x<0?max.x:min.x)+y*(y<0?max.y:min.y)+z*(z<0?max.z:min.z)
    const high=x*(x<0?min.x:max.x)+y*(y<0?min.y:max.y)+z*(z<0?min.z:max.z)
    target.min.setComponent(axis,low+offset-.05)
    target.max.setComponent(axis,high+offset+.05)
  }
}

// Test the batch once. Interior batches can use the complete active LOD,
// and only planes slicing its extent can trim a block or an instance.
function clippingMask(planes,extent){
  const {min,max}=extent
  let mask=0
  for(let index=0;index<24;index+=4){
    const x=planes[index],y=planes[index+1],z=planes[index+2],w=planes[index+3]
    if(x*(x>0?max.x:min.x)+y*(y>0?max.y:min.y)+z*(z>0?max.z:min.z)+w<0)return -1
    // Match the precision of the stored instance and block bounds.
    if(x*Math.fround(x>0?min.x:max.x)+y*Math.fround(y>0?min.y:max.y)+z*Math.fround(z>0?min.z:max.z)+w<0)mask|=1<<index
  }
  return mask
}

function intersectsRegion(planes,regions,slot,mask){
  for(;mask;mask&=mask-1){
    const index=31-Math.clz32(mask&-mask)
    const normalX=planes[index],normalY=planes[index+1],normalZ=planes[index+2]
    const x=regions[slot+(normalX>0?3:0)]
    const y=regions[slot+(normalY>0?4:1)]
    const z=regions[slot+(normalZ>0?5:2)]
    if(normalX*x+normalY*y+normalZ*z+planes[index+3]<0)return false
  }
  return true
}

class ProbeLayers extends T.Layers{
  constructor(mesh,probe,envelope,offsets,levels){
    super()
    this.mask=mesh.layers.mask
    this.mesh=mesh
    this.probe=probe
    this.envelope=envelope
    this.offsets=offsets
    this.levels=levels
    this.insideView=null
    this.version=-1
    this.extent=new T.Box3()
    this.regions=null
    this.blocks=null
    this.pass=-1
    this.activeCount=0
    this.visibleCount=0
    this.clipMask=0
    this.firstInstance=0
    this.tailStart=0
    this.tailCount=0
    this.prepared=0
    this.buildFrame=-1
    this.preparingMatrix=null
    this.preparingVersion=-1
    this.preparingGeometry=null
  }
  prepare(budget=Infinity){
    const {mesh,probe,envelope}=this
    const {box,block}=probe
    const {geometry,instanceMatrix}=mesh
    if(this.preparingMatrix!==instanceMatrix||this.preparingVersion!==instanceMatrix.version||!envelope&&this.preparingGeometry!==geometry){
      this.version=-1
      this.preparingMatrix=instanceMatrix
      this.preparingVersion=instanceMatrix.version
      this.preparingGeometry=geometry
      this.prepared=0
      this.extent.makeEmpty()
      if(!envelope&&!geometry.boundingBox)geometry.computeBoundingBox()
      if(!this.regions||this.regions.length<instanceMatrix.count*6)this.regions=new Float32Array(instanceMatrix.count*6)
      if(instanceMatrix.count>=probeBlockSize*2){
        const length=Math.ceil(instanceMatrix.count/probeBlockSize)*6
        if(!this.blocks||this.blocks.length<length)this.blocks=new Float32Array(length)
      }
    }
    const local=envelope??geometry.boundingBox,regions=this.regions
    // Only the final slice may end inside a block. Charge the actual work so
    // a short tail leaves the rest of this frame's budget for the next mesh.
    const remaining=instanceMatrix.count-this.prepared
    const amount=remaining<=budget?remaining:Math.floor(budget/probeBlockSize)*probeBlockSize
    const stop=this.prepared+amount
    if(Number.isFinite(budget))probe.budget-=amount
    block.makeEmpty()
    for(let index=this.prepared;index<stop;index++){
      instanceBounds(box,local,instanceMatrix.array,index*16)
      this.extent.union(box)
      box.min.toArray(regions,index*6);box.max.toArray(regions,index*6+3)
      if(this.blocks){
        block.union(box)
        if((index+1)%probeBlockSize===0||index+1===instanceMatrix.count){
          const slot=Math.floor(index/probeBlockSize)*6
          block.min.toArray(this.blocks,slot);block.max.toArray(this.blocks,slot+3)
          block.makeEmpty()
        }
      }
    }
    this.prepared=stop
    if(stop<instanceMatrix.count)return false
    this.geometry=geometry
    this.version=instanceMatrix.version
    this.pending=false
    return true
  }
  test(layers){
    if(!super.test(layers))return false
    const {probe,mesh}=this
    if(layers!==probe.layers||!this.eligible())return true
    // The shadow renderer and the sun cache test the viewing camera's layers
    // even when the caster is outside the camera frustum.
    if(this.shadowParticipant())return true
    // Three checks layers both during projection and again at draw submission.
    // Only reuse a result for the same camera pass and the same active LOD.
    if(this.current())return this.visibleCount>0
    if(!mesh.matrixWorld.equals(probe.identity))return true
    this.visibleCount=this.visiblePrefix()
    this.pass=probe.pass
    this.activeCount=mesh.count
    return this.visibleCount>0
  }
  eligible(){
    const {mesh,levels}=this
    if(!mesh.frustumCulled||mesh.material?.displacementMap||mesh.count>mesh.instanceMatrix.count)return false
    if(!levels)return true
    // Trackside LODs share a padded envelope. Fall back to the full draw if
    // an add-on swaps the position stream or edits any of its vertices.
    const source=levels.get(mesh.geometry)
    return !!source&&source.position===mesh.geometry.attributes.position&&source.position.version===source.version
  }
  current(){
    const {mesh,probe}=this
    return this.pass===probe.pass&&this.activeCount===mesh.count&&this.preparingMatrix===mesh.instanceMatrix&&
      this.version===mesh.instanceMatrix.version&&this.geometry===mesh.geometry
  }
  shadowParticipant(){
    const {probe,mesh}=this
    return probe.shadows&&(mesh.castShadow||probe.variance&&mesh.receiveShadow)
  }
  visibleWindow(end,vertices,split){
    // During a budgeted rebuild the prefix may still be the full LOD.
    const {mesh,probe,regions,blocks,clipMask}=this
    if(!end||!clipMask||this.preparingMatrix!==mesh.instanceMatrix||this.version!==mesh.instanceMatrix.version||this.geometry!==mesh.geometry)return end
    const planes=probe.clipPlanes
    let first=0
    if(blocks){
      while(first<end&&!intersectsRegion(planes,blocks,first/probeBlockSize*6,clipMask))first+=probeBlockSize
    }
    while(first<end&&!intersectsRegion(planes,regions,first*6,clipMask))first++
    if(first>=end)return 0
    this.firstInstance=first
    // One hidden row of spectators can cost tens of thousands of vertices.
    // Probe for a better gap than the best already found. A hit rules out
    // all candidate starts from the cursor to the hit in one operation.
    if(split&&(end-first)*vertices>=12288){
      let longest=0,tail=0
      const stride=vertices>=384?1:probeBlockSize
      const data=stride===1?regions:blocks
      if(!data)return end-first
      const minimum=Math.ceil(6144/(vertices*stride)),last=Math.floor((end-1)/stride)
      let cursor=Math.floor(first/stride)+1
      while(cursor<last){
        const sample=cursor+Math.max(minimum,longest+1)-1
        if(sample>=last)break
        if(intersectsRegion(planes,data,sample*6,clipMask)){
          cursor=sample+1
          continue
        }
        let left=sample,right=sample+1
        while(left>cursor&&!intersectsRegion(planes,data,(left-1)*6,clipMask))left--
        while(right<last&&!intersectsRegion(planes,data,right*6,clipMask))right++
        if(right-left>longest){longest=right-left;tail=right*stride}
        cursor=right+1
      }
      if(longest>=minimum){
        this.tailStart=tail
        this.tailCount=end-tail
        return tail-longest*stride-first
      }
    }
    return end-first
  }
  visiblePrefix(){
    const {mesh,probe}=this
    const {frustum}=probe
    this.clipMask=0
    if(!mesh.boundingSphere)mesh.computeBoundingSphere()
    if(!frustum.intersectsSphere(mesh.boundingSphere))return 0
    if(this.preparingMatrix!==mesh.instanceMatrix||this.version!==mesh.instanceMatrix.version||!this.envelope&&this.geometry!==mesh.geometry){
      // During a rebuild defer to Three's usual sphere test. Never reject a
      // batch using an incomplete extent or stale instance bounds.
      if(this.buildFrame===probe.frame||probe.budget<probeBlockSize)return mesh.count
      this.buildFrame=probe.frame
      const amount=Math.min(probe.budget,probeBlockSize*32)
      if(!this.prepare(amount))return mesh.count
    }
    this.geometry=mesh.geometry
    const planes=probe.clipPlanes,clipMask=this.clipMask=clippingMask(planes,this.extent)
    if(clipMask<0)return 0
    if(!clipMask)return mesh.count
    // The last visible instance determines both visibility and the draw count.
    // Keeping the prefix preserves IDs, atlas coordinates and instance order.
    const {regions,blocks}=this
    let end=mesh.count
    if(end>0&&intersectsRegion(planes,regions,(end-1)*6,clipMask))return end
    end--
    while(end>0){
      const group=Math.floor((end-1)/probeBlockSize),start=group*probeBlockSize
      if(blocks&&!intersectsRegion(planes,blocks,group*6,clipMask)){
        end=start
        continue
      }
      for(;end>start;end--){
        if(intersectsRegion(planes,regions,(end-1)*6,clipMask))return end
      }
    }
    return 0
  }
}

// WebGL2 has no firstInstance. During the draw, point an interleaved
// view at the very same attribute Three uploaded at projection time. The
// stride is in elements. A fresh offset object invalidates Three's VAO
// binding cache without ever allocating or uploading another GPU buffer.
export function offsetView(attribute,first,previous){
  if(!attribute)return null
  const {itemSize,normalized}=attribute,offset=first*itemSize
  if(previous?.data===attribute&&previous.offset===offset)return previous
  attribute.stride=itemSize
  attribute.isInstancedInterleavedBuffer=true
  return new T.InterleavedBufferAttribute(attribute,itemSize,offset,normalized)
}

export function venueVisibility(scene){
  if(views.has(scene))return views.get(scene)
  const before=scene.onBeforeRender,after=scene.onAfterRender
  const probe={layers:null,camera:null,pass:0,frame:0,budget:probeBlockSize*128,shadows:false,variance:false,frustum:new T.Frustum(),clipPlanes:new Float64Array(24),
    matrix:new T.Matrix4(),identity:new T.Matrix4(),box:new T.Box3(),block:new T.Box3()}
  let drawing=null,fullCount=0,matrix=null,palette=null
  function restoreCount(){
    if(probe.interrupt){probe.interrupt();probe.interrupt=null}
    if(!drawing)return
    drawing.count=fullCount
    const {layers}=drawing
    if(matrix){
      drawing.instanceMatrix=matrix
      drawing.instanceColor=palette
      matrix=palette=null
    }
    layers.insideView=null
    layers.firstInstance=layers.tailStart=layers.tailCount=0
    drawing=null
  }
  function trimCount(renderer,world,camera,geometry,material){
    restoreCount()
    const layers=this.layers
    if(world!==scene||probe.camera!==camera||!probe.layers||camera?.layers!==probe.layers||this.count<2||
      !(layers instanceof ProbeLayers)||!layers.eligible()||material?.displacementMap||this.geometry!==geometry)return
    const vertices=geometry.index?.count??geometry.attributes.position.count
    if(vertices*this.count<1536)return
    // Only change the camera draw after the shadow renderer has seen the
    // complete LOD. A partially prepared batch must always draw in full.
    let amount=layers.visibleCount
    if(layers.shadowParticipant()||!layers.current()){
      if(!this.matrixWorld.equals(probe.identity))return
      amount=layers.visiblePrefix()
    }
    const native=renderer.backend?.instanceRanges
    if(!layers.clipMask&&amount===this.count){
      if(!native||layers.preparingMatrix!==this.instanceMatrix||layers.version!==this.instanceMatrix.version)return
      layers.insideView=camera
    }else if(amount>1&&(native||layers.offsets&&renderer.isWebGLRenderer)){
      amount=layers.visibleWindow(amount,vertices,native)
      if(layers.firstInstance&&!native){
        matrix=this.instanceMatrix;palette=this.instanceColor
        this.instanceMatrix=layers.matrixView=offsetView(matrix,layers.firstInstance,layers.matrixView)
        this.instanceColor=layers.colorView=offsetView(palette,layers.firstInstance,layers.colorView)
        layers.firstInstance=0
      }
    }
    if(amount===this.count&&!layers.insideView)return
    drawing=this;fullCount=this.count;this.count=amount
  }
  function register(mesh,envelope,offsets=false,levels=null){
    if(mesh.layers instanceof ProbeLayers||mesh.instanceMatrix.isInterleavedBufferAttribute)return
    if(!mesh.boundingSphere)mesh.computeBoundingSphere()
    const layers=mesh.layers=new ProbeLayers(mesh,probe,envelope,offsets,levels)
    if(mesh.count>1&&mesh.onBeforeRender===T.Object3D.prototype.onBeforeRender&&mesh.onAfterRender===T.Object3D.prototype.onAfterRender){
      mesh.onBeforeRender=trimCount
      mesh.onAfterRender=restoreCount
    }
    return layers
  }
  scene.onBeforeRender=function(renderer,world,camera,target){
    restoreCount()
    probe.layers=probe.camera=null
    before.call(this,renderer,world,camera,target)
    if(world!==scene||!camera?.isPerspectiveCamera||camera.isArrayCamera||!camera.matrixWorldInverse||renderer?.xr?.isPresenting)return
    const shadow=renderer?.shadowMap??{}
    probe.shadows=shadow.enabled&&(shadow.autoUpdate||shadow.needsUpdate)
    probe.variance=shadow.type===T.VSMShadowMap
    probe.frustum.setFromProjectionMatrix(probe.matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),camera.coordinateSystem)
    // Allow for float32 cancellation at the far plane on long straights.
    if(camera.near>0&&Number.isFinite(camera.far))probe.frustum.planes[4].constant+=camera.far*camera.far/camera.near*2**-22
    for(let index=0;index<6;index++){
      const plane=probe.frustum.planes[index],slot=index*4
      probe.clipPlanes[slot]=plane.normal.x
      probe.clipPlanes[slot+1]=plane.normal.y
      probe.clipPlanes[slot+2]=plane.normal.z
      probe.clipPlanes[slot+3]=plane.constant
    }
    probe.pass++
    probe.camera=camera
    probe.layers=camera.layers
  }
  scene.onAfterRender=function(renderer,world,camera){
    restoreCount()
    probe.layers=probe.camera=null
    after.call(this,renderer,world,camera)
  }
  function beginFrame(){
    // Recover the LOD prefix even if a previous draw threw before onAfterRender.
    restoreCount()
    probe.layers=probe.camera=null
    probe.frame++
    probe.budget=probeBlockSize*128
  }
  const context={register,beginFrame,probe}
  views.set(scene,context)
  return context
}

// Group LOD exit circles into coarse map cells. Visit each cell once on
// departure: meshes must finish their last transition before going dormant.
// A teleport or replay seek can reactivate any cell on the next update.
class VenueCell{
  constructor(x,z){
    this.x=x;this.z=z
    this.limit=0
    this.active=true
    this.items=[]
  }
  visit(x,z){
    const previous=this.active
    this.active=(x-this.x)**2+(z-this.z)**2<=this.limit
    return previous||this.active
  }
}

export function venueCells(items,location,radius){
  const span=224,cells=new Map()
  for(const item of items){
    const {x,z}=location(item),u=Math.floor(x/span),v=Math.floor(z/span)
    const reach=radius(item),key=Number.isFinite(reach)?u*65536+v:Infinity
    let cell=cells.get(key)
    if(!cell)cells.set(key,cell=new VenueCell((u+.5)*span,(v+.5)*span))
    const limit=reach+Math.hypot(x-cell.x,z-cell.z)+.1
    cell.limit=Math.max(cell.limit,limit*limit)
    cell.items.push(item)
  }
  return Array.from(cells.values())
}
