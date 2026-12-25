// Sent to a dedicated worker as a complete function in the single-file build.
// Coordinates are relative to the car, so even circuits kilometres from the
// world origin retain sub-millimetre resolution in the triangle hierarchy.
export function photoTraceWorker(buildStructures){
  // Only object-space inputs survive an exposure. No camera-dependent
  // buffer, illumination result, sample count or old view is reprojected.
  let cache=null
  self.onmessage=({data})=>{
    const {pieces=[],count=0,clip,eye,width,height,light,budget,passes,emitters=[]}=data
    const started=performance.now(),end=started+budget
    const done=()=>self.postMessage({done:true,reusable:!!cache})
    if(!data.reuse)cache=null
    const reused=!!cache,stride=15
    const tri=cache?.tri??new Float32Array(count*stride),ids=cache?.ids??new Uint32Array(count)
    const surface=cache?.surface??new Uint32Array(count),palette=cache?.palette??[]
    const shading=cache?.shading??new Int16Array(count*9)
    const tints=cache?cache.tints:pieces.some(piece=>piece.colors)?new Uint8Array(count*9):null
    const pixels=width*height,depth=new Float32Array(pixels).fill(Infinity)
    const cameraNear=Math.max(.001,data.near??.001),blockDepth=new Float32Array(pixels).fill(Infinity)
    const points=new Float32Array(pixels*3),normals=new Float32Array(pixels*3)
    const receivers=new Uint32Array(pixels),sourceIds=new Uint32Array(pixels)
    let total=cache?.total??0

    // Spend the fixed texture budget on the projected car. Transform all
    // painted vertices, including those outside the viewport. Clipping the
    // final bounds (not individual vertices) keeps entering triangles. A
    // near-plane crossing conservatively retains the original projection.
    function cropToPaint(limit){
      if(!(limit>1.01))return null
      let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity
      for(let i=0;i<total;i++){
        if(!palette[surface[i]].receiver)continue
        for(let j=i*stride;j<i*stride+9;j+=3){
          const x=tri[j],y=tri[j+1],z=tri[j+2]
          const w=clip[3]*x+clip[7]*y+clip[11]*z+clip[15]
          if(!(w>cameraNear))return null
          const u=(clip[0]*x+clip[4]*y+clip[8]*z+clip[12])/w
          const v=(clip[1]*x+clip[5]*y+clip[9]*z+clip[13])/w
          left=Math.min(left,u);right=Math.max(right,u)
          bottom=Math.min(bottom,v);top=Math.max(top,v)
        }
      }
      left=Math.max(-1,left);right=Math.min(1,right)
      bottom=Math.max(-1,bottom);top=Math.min(1,top)
      if(!(left<right&&bottom<top))return null
      const scale=Math.min(limit,1.96/Math.max(right-left,top-bottom))
      if(!(scale>1.01))return null
      const dx=Math.max(1-scale,Math.min(scale-1,-.5*scale*(left+right)))
      const dy=Math.max(1-scale,Math.min(scale-1,-.5*scale*(top+bottom)))
      for(let i=0;i<16;i+=4){
        clip[i]=scale*clip[i]+dx*clip[i+3]
        clip[i+1]=scale*clip[i+1]+dy*clip[i+3]
      }
      return [scale,dx,dy]
    }

    // Retain only paint visible through the lens. Opaque panels, tyres and
    // nearby cars can hide a large fraction of the paint in a close-up.
    // They need a depth value, never a shaded camera sample.
    function project(x,y,z,out){
      const w=clip[3]*x+clip[7]*y+clip[11]*z+clip[15]
      if(w<.001)return false
      out[0]=((clip[0]*x+clip[4]*y+clip[8]*z+clip[12])/w+1)*.5*width-.5
      out[1]=((clip[1]*x+clip[5]*y+clip[9]*z+clip[13])/w+1)*.5*height-.5
      out[2]=1/w
      return true
    }
    const a=[],b=[],c=[]
    // A close-up can put just one endpoint behind the eye. Clip the face
    // in homogeneous depth before dividing. Interpolate the original smooth
    // normals too, and retain the original triangle ID for ray offsets.
    const clipped=new Float64Array(12),clippedNormals=new Float64Array(12),facePoints=new Float64Array(9)
    function nearClip(index,material,normal,n,winding){
      let count=0
      const near=cameraNear+.000001
      let prior=6,w0=clip[3]*tri[index+6]+clip[7]*tri[index+7]+clip[11]*tri[index+8]+clip[15]
      for(let next=0;next<9;next+=3){
        const k=index+next,w1=clip[3]*tri[k]+clip[7]*tri[k+1]+clip[11]*tri[k+2]+clip[15]
        if((w0>=near)!==(w1>=near)){
          const t=(near-w0)/(w1-w0)
          for(let axis=0;axis<3;axis++){
            clipped[count+axis]=(1-t)*tri[index+prior+axis]+t*tri[k+axis]
            if(n)clippedNormals[count+axis]=(1-t)*n[normal+prior+axis]+t*n[normal+next+axis]
          }
          count+=3
        }
        if(w1>=near){
          for(let axis=0;axis<3;axis++){
            clipped[count+axis]=tri[k+axis]
            if(n)clippedNormals[count+axis]=n[normal+next+axis]
          }
          count+=3
        }
        prior=next;w0=w1
      }
      for(let j=6;j<count;j+=3){
        for(let axis=0;axis<3;axis++){
          facePoints[axis]=clipped[axis];facePoints[axis+3]=clipped[j-3+axis];facePoints[axis+6]=clipped[j+axis]
        }
        raster(index,material,0,j-3,j,n?clippedNormals:null,winding,facePoints,0)
      }
    }
    function raster(index,material,va,vb,vc,n,winding,source=tri,base=index){
      const x=source[base],y=source[base+1],z=source[base+2]
      // Cull back faces before perspective division. The camera position
      // and the true face normal share the car-relative coordinate frame.
      if(winding&&winding*(tri[index+9]*(eye[0]-x)+tri[index+10]*(eye[1]-y)+tri[index+11]*(eye[2]-z))<=0)return
      const e=source[base+3]-x,f=source[base+4]-y,g=source[base+5]-z
      const h=source[base+6]-x,i=source[base+7]-y,j=source[base+8]-z
      if(!project(x,y,z,a)||!project(source[base+3],source[base+4],source[base+5],b)||
         !project(source[base+6],source[base+7],source[base+8],c)){
        if(source===tri)nearClip(index,material,va,n,winding)
        return
      }
      const first=Math.max(0,Math.ceil(Math.min(a[0],b[0],c[0])))
      const last=Math.min(width-1,Math.floor(Math.max(a[0],b[0],c[0])))
      const bottom=Math.max(0,Math.ceil(Math.min(a[1],b[1],c[1])))
      const top=Math.min(height-1,Math.floor(Math.max(a[1],b[1],c[1])))
      if(first>last||bottom>top)return
      const bx=b[0]-a[0],by=b[1]-a[1],cx=c[0]-a[0],cy=c[1]-a[1]
      const det=bx*cy-by*cx
      if(Math.abs(det)<1e-8||det*winding<0)return
      for(let row=bottom;row<=top;row++)for(let col=first;col<=last;col++){
        const p=col-a[0],q=row-a[1],u=(cy*p-cx*q)/det,v=(bx*q-by*p)/det
        const w=1-u-v
        if(Math.min(u,v,w)<-1e-6)continue
        const pixel=row*width+col,t=1/(a[2]*w+b[2]*u+c[2]*v)
        if(t<cameraNear)continue
        if(material<0){
          if(t<blockDepth[pixel])blockDepth[pixel]=t
          continue
        }
        if(!(t<depth[pixel]))continue
        const ua=t*a[2]*w,ub=t*b[2]*u,uc=t*c[2]*v,k=3*pixel
        const nx=n?ua*n[va]+ub*n[vb]+uc*n[vc]:tri[index+9]
        const ny=n?ua*n[va+1]+ub*n[vb+1]+uc*n[vc+1]:tri[index+10]
        const nz=n?ua*n[va+2]+ub*n[vb+2]+uc*n[vc+2]:tri[index+11]
        const scale=1/Math.sqrt(nx*nx+ny*ny+nz*nz)
        if(!Number.isFinite(scale))continue
        depth[pixel]=t;receivers[pixel]=material;sourceIds[pixel]=index/stride
        points[k]=x+ub*e+uc*h;points[k+1]=y+ub*f+uc*i;points[k+2]=z+ub*g+uc*j
        normals[k]=nx*scale;normals[k+1]=ny*scale;normals[k+2]=nz*scale
      }
    }

    // Collapse short edges in a nested grid. A pair first shares a cell
    // when the highest differing coordinate bit has been shifted out.
    // A single histogram therefore counts surviving faces at every scale,
    // without sorting vertices, repeatedly simplifying or opening holes
    // by deleting individual triangles. Grow one axis at a time to make
    // better use of the available faces between successive octree levels.
    let binsDropped,hashTable,clusterKeys
    function reduce(piece,n,quota){
      const p=piece.positions,indices=piece.indices,tint=piece.colors
      const count=(indices?indices.length:p.length/3)/3
      if(count<=quota)return piece
      let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity
      for(let i=0;i<p.length;i+=3){
        x0=Math.min(x0,p[i]);x1=Math.max(x1,p[i])
        y0=Math.min(y0,p[i+1]);y1=Math.max(y1,p[i+1])
        z0=Math.min(z0,p[i+2]);z1=Math.max(z1,p[i+2])
      }
      const scale=524287/Math.max(1e-10,x1-x0,y1-y0,z1-z0)
      binsDropped??=new Uint32Array(58)
      binsDropped.fill(0)
      // Use the original coordinate precision for material normals, even
      // when triangles on a hard crease share a representative position.
      function level(x,y,z){
        const bit=31-Math.clz32(x|y|z)
        return bit<0?0:bit*3+((z>>>bit)?3:(y>>>bit)?2:1)
      }
      for(let j=0;j<3*count;j+=3){
        const a=indices?3*indices[j]:3*j,b=indices?3*indices[j+1]:a+3,c=indices?3*indices[j+2]:a+6
        const ax=((p[a]-x0)*scale)|0,ay=((p[a+1]-y0)*scale)|0,az=((p[a+2]-z0)*scale)|0
        const bx=((p[b]-x0)*scale)|0,by=((p[b+1]-y0)*scale)|0,bz=((p[b+2]-z0)*scale)|0
        const cx=((p[c]-x0)*scale)|0,cy=((p[c+1]-y0)*scale)|0,cz=((p[c+2]-z0)*scale)|0
        binsDropped[Math.min(level(ax^bx,ay^by,az^bz),level(bx^cx,by^cy,bz^cz),level(cx^ax,cy^ay,cz^az))]++
      }
      let step=0,live=count-binsDropped[0]
      while(live>quota&&step<57)live-=binsDropped[++step]
      const positions=new Float32Array(9*live),normals=n?new Float32Array(9*live):null
      const colors=tint?new Float32Array(9*live):null
      const shiftX=Math.floor((step+2)/3),shiftY=Math.floor((step+1)/3),shiftZ=Math.floor(step/3)
      const capacity=1<<(32-Math.clz32(Math.max(8,4*live)))
      if(!hashTable||hashTable.length<capacity){
        hashTable=new Int32Array(capacity);clusterKeys=new Uint32Array(capacity*3)
      }else hashTable.fill(0,0,capacity)
      const mask=capacity-1
      function representative(x,y,z,i){
        let slot=(Math.imul(x,73856093)^Math.imul(y,19349663)^Math.imul(z,83492791))&mask
        while(hashTable[slot]){
          const j=slot*3
          if(clusterKeys[j]===x&&clusterKeys[j+1]===y&&clusterKeys[j+2]===z)return hashTable[slot]-1
          slot=(slot+1)&mask
        }
        const j=slot*3
        hashTable[slot]=i+1;clusterKeys[j]=x;clusterKeys[j+1]=y;clusterKeys[j+2]=z
        return i
      }
      let k=0
      function append(x,y,z,i){
        const r=representative(x,y,z,i)
        positions[k]=p[r];positions[k+1]=p[r+1];positions[k+2]=p[r+2]
        if(n){
          // A smooth crease borrows the normal at the retained position.
          // Do not pull the opposite side of a sharp lip across the edge.
          const side=n[i]*n[r]+n[i+1]*n[r+1]+n[i+2]*n[r+2]>.94?r:i
          normals[k]=n[side];normals[k+1]=n[side+1];normals[k+2]=n[side+2]
        }
        if(tint){colors[k]=tint[i];colors[k+1]=tint[i+1];colors[k+2]=tint[i+2]}
        k+=3
      }
      for(let j=0;j<3*count;j+=3){
        const a=indices?3*indices[j]:3*j,b=indices?3*indices[j+1]:a+3,c=indices?3*indices[j+2]:a+6
        const ax=((p[a]-x0)*scale)>>>shiftX,ay=((p[a+1]-y0)*scale)>>>shiftY,az=((p[a+2]-z0)*scale)>>>shiftZ
        const bx=((p[b]-x0)*scale)>>>shiftX,by=((p[b+1]-y0)*scale)>>>shiftY,bz=((p[b+2]-z0)*scale)>>>shiftZ
        if(ax===bx&&ay===by&&az===bz)continue
        const cx=((p[c]-x0)*scale)>>>shiftX,cy=((p[c+1]-y0)*scale)>>>shiftY,cz=((p[c+2]-z0)*scale)>>>shiftZ
        if(ax===cx&&ay===cy&&az===cz||bx===cx&&by===cy&&bz===cz)continue
        append(ax,ay,az,a);append(bx,by,bz,b);append(cx,cy,cz,c)
      }
      return {positions,normals,colors,indices:null}
    }
    let positions=null,normalsCopy=null,spare=0,sourceTriangles=cache?.sourceTriangles??0,clusteredParts=cache?.clusteredParts??0
    const reductions=new WeakMap()
    if(!reused)for(const piece of pieces){
      const {matrix:m,normalMatrix:nm,material}=piece
      const available=(piece.indices?.length??piece.positions.length/3)/3
      const quota=piece.quota??available
      sourceTriangles+=available
      let reduced=piece
      const shared=piece.shared&&reductions.get(piece.positions)
      if(shared&&shared.positions.length<=9*(quota+spare)&&shared.positions.length>=9*quota*.48){
        // The same rim can appear four times at different poses. Reuse
        // the choice of retained vertices, not just the input buffers.
        reduced=shared
      }else if(available>quota+spare){
        reduced=reduce(piece,material.flat?null:piece.normals,quota+spare)
        if(piece.shared)reductions.set(piece.positions,reduced)
      }
      if(reduced!==piece)clusteredParts++
      const {positions:source,colors,indices}=reduced
      const original=material.flat?null:reduced.normals
      spare+=quota-(indices?.length??source.length/3)/3
      let p=source,n=original
      if(piece.shared){
        if(!positions||positions.length<source.length)positions=new Float32Array(source.length)
        p=positions
        if(original){
          if(!normalsCopy||normalsCopy.length<source.length)normalsCopy=new Float32Array(source.length)
          n=normalsCopy
        }
      }
      material.smooth=!!n;material.tinted=!!colors
      material.receiver=piece.receiver;material.occluder=piece.occluder;material.winding=piece.winding??0
      material.f0??=.04;material.clearcoat??=0;material.coatRoughness??=.16
      material.slope=material.scatter*material.scatter
      material.alpha=material.slope*material.slope
      material.coatSlope=material.coatRoughness*material.coatRoughness
      material.coatAlpha=material.coatSlope*material.coatSlope
      const slot=palette.push(material)-1
      for(let k=0;k<source.length;k+=3){
        const x=source[k],y=source[k+1],z=source[k+2]
        p[k]=m[0]*x+m[4]*y+m[8]*z+m[12]
        p[k+1]=m[1]*x+m[5]*y+m[9]*z+m[13]
        p[k+2]=m[2]*x+m[6]*y+m[10]*z+m[14]
        if(!n)continue
        const nx=original[k],ny=original[k+1],nz=original[k+2]
        n[k]=nm[0]*nx+nm[3]*ny+nm[6]*nz
        n[k+1]=nm[1]*nx+nm[4]*ny+nm[7]*nz
        n[k+2]=nm[2]*nx+nm[5]*ny+nm[8]*nz
        const inv=1/Math.sqrt(n[k]*n[k]+n[k+1]*n[k+1]+n[k+2]*n[k+2]+1e-24)
        n[k]*=inv;n[k+1]*=inv;n[k+2]*=inv
      }
      const length=indices?indices.length:source.length/3
      for(let v=0;v+2<length;v+=3){
        if(!(v&8191)&&performance.now()>=end)return done()
        const ia=3*(indices?indices[v]:v),ib=indices?3*indices[v+1]:ia+3,ic=indices?3*indices[v+2]:ia+6
        const x=p[ia],y=p[ia+1],z=p[ia+2]
        const ex=p[ib]-x,ey=p[ib+1]-y,ez=p[ib+2]-z
        const fx=p[ic]-x,fy=p[ic+1]-y,fz=p[ic+2]-z
        const nx=ey*fz-ez*fy,ny=ez*fx-ex*fz,nz=ex*fy-ey*fx
        const size=nx*nx+ny*ny+nz*nz
        if(!(size>1e-18)||!Number.isFinite(size))continue
        const k=total*stride,scale=1/Math.sqrt(size)
        tri[k]=x;tri[k+1]=y;tri[k+2]=z
        // Shared endpoints must stay bit-identical even for a long, thin
        // triangle next to a very small panel gap. Never re-add rounded edges.
        tri[k+3]=p[ib];tri[k+4]=p[ib+1];tri[k+5]=p[ib+2]
        tri[k+6]=p[ic];tri[k+7]=p[ic+1];tri[k+8]=p[ic+2]
        tri[k+9]=nx*scale;tri[k+10]=ny*scale;tri[k+11]=nz*scale
        tri[k+12]=x+(ex+fx)/3;tri[k+13]=y+(ey+fy)/3;tri[k+14]=z+(ez+fz)/3
        ids[total]=total;surface[total]=slot
        for(let vertex=0;vertex<3;vertex++){
          const i=vertex===0?ia:vertex===1?ib:ic
          const target=9*total+3*vertex
          if(n)for(let channel=0;channel<3;channel++)shading[target+channel]=Math.round(n[i+channel]*32767)
          if(colors)for(let channel=0;channel<3;channel++)tints[target+channel]=encode(Math.sqrt(colors[i+channel]))
        }
        total++
      }
      piece.positions=piece.normals=piece.colors=piece.indices=null
    }
    positions=normalsCopy=binsDropped=hashTable=clusterKeys=null
    if(!total)return done()
    const crop=cropToPaint(data.maxZoom)
    for(let id=0;id<total;id++){
      const slot=surface[id],mat=palette[slot],v=9*id
      if(mat.receiver||mat.occluder)raster(id*stride,mat.receiver?slot:-1,v,v+3,v+6,mat.smooth?shading:null,mat.winding)
    }

    // Preorder places the low child immediately after its parent. A split
    // axis and a right pointer let rays visit the nearer half first, so a
    // close hit can prune the back of a dense car or a second vehicle.
    // Three triangles minimum per child bound the leaf count even on a
    // disjoint mirror or spoiler. The tree has one fewer branch than leaves.
    const node=cache?.node??new Float32Array(Math.max(8,16*Math.floor(total/3))),stack=new Int32Array(34)
    // Large nodes often span both a long body panel and a cluster of tiny
    // chassis details. Compare binned surface-area costs along the widest
    // centroid axis instead of letting the long panel dictate every split.
    // Reuse the winning boxes and centroid ranges in both subtrees. The
    // right child's range is saved per level while the left is constructed.
    const bins=new Float64Array(8*13),suffix=new Float64Array(7)
    const bounds=new Float64Array(2*13*16),aggregate=new Float64Array(13)
    function resetRange(target,start){
      for(let axis=0;axis<3;axis++){
        target[start+axis]=target[start+axis+6]=Infinity
        target[start+axis+3]=target[start+axis+9]=-Infinity
      }
      target[start+12]=0
    }
    function addRange(start){
      if(!bins[start+12])return Infinity
      for(let i=0;i<12;i+=6){
        for(let axis=i;axis<i+3;axis++){
          aggregate[axis]=Math.min(aggregate[axis],bins[start+axis])
          aggregate[axis+3]=Math.max(aggregate[axis+3],bins[start+axis+3])
        }
      }
      aggregate[12]+=bins[start+12]
      const x=aggregate[3]-aggregate[0],y=aggregate[4]-aggregate[1],z=aggregate[5]-aggregate[2]
      return aggregate[12]*(x*y+y*z+z*x)
    }
    function partition(first,last,axis,low,high,level){
      for(let i=0;i<bins.length;i+=13)resetRange(bins,i)
      const scale=8/(high-low)
      for(let i=first;i<last;i++){
        const k=ids[i]*stride,j=13*Math.min(7,((tri[k+12+axis]-low)*scale)|0)
        for(let a=0;a<3;a++){
          bins[j+a]=Math.min(bins[j+a],tri[k+a],tri[k+a+3],tri[k+a+6])
          bins[j+a+3]=Math.max(bins[j+a+3],tri[k+a],tri[k+a+3],tri[k+a+6])
          bins[j+a+6]=Math.min(bins[j+a+6],tri[k+a+12]);bins[j+a+9]=Math.max(bins[j+a+9],tri[k+a+12])
        }
        bins[j+12]++
      }
      const minSize=Math.max(3,(last-first)>>>5),path=26*level
      resetRange(aggregate,0)
      let score=Infinity
      for(let b=7;b>0;b--){
        if(bins[b*13+12])score=addRange(b*13)
        suffix[b-1]=aggregate[12]>=minSize?score:Infinity
      }
      resetRange(aggregate,0)
      let cut=0,best=Infinity
      for(let b=0;b<7;b++){
        if(!bins[b*13+12])continue
        const cost=addRange(b*13)+suffix[b]
        if(aggregate[12]<minSize||cost>=best)continue
        cut=b+1;best=cost;bounds.set(aggregate,path)
      }
      if(!cut)return first
      resetRange(aggregate,0)
      for(let b=cut;b<8;b++)addRange(b*13)
      bounds.set(aggregate,path+13)
      let middle=first
      for(let i=first;i<last;i++){
        if((tri[ids[i]*stride+12+axis]-low)*scale>=cut)continue
        const temp=ids[i];ids[i]=ids[middle];ids[middle++]=temp
      }
      return middle
    }
    let nodes=0
    function build(first,last,level,range=-1){
      const at=8*nodes++
      let lowX=Infinity,lowY=Infinity,lowZ=Infinity,highX=-Infinity,highY=-Infinity,highZ=-Infinity
      let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity
      if(range>=0){
        lowX=bounds[range];lowY=bounds[range+1];lowZ=bounds[range+2]
        highX=bounds[range+3];highY=bounds[range+4];highZ=bounds[range+5]
        x0=bounds[range+6];y0=bounds[range+7];z0=bounds[range+8]
        x1=bounds[range+9];y1=bounds[range+10];z1=bounds[range+11]
      }else for(let i=first;i<last;i++){
        const k=ids[i]*stride,x=tri[k],y=tri[k+1],z=tri[k+2]
        lowX=Math.min(lowX,x,tri[k+3],tri[k+6]);highX=Math.max(highX,x,tri[k+3],tri[k+6])
        lowY=Math.min(lowY,y,tri[k+4],tri[k+7]);highY=Math.max(highY,y,tri[k+4],tri[k+7])
        lowZ=Math.min(lowZ,z,tri[k+5],tri[k+8]);highZ=Math.max(highZ,z,tri[k+5],tri[k+8])
        x0=Math.min(x0,tri[k+12]);x1=Math.max(x1,tri[k+12])
        y0=Math.min(y0,tri[k+13]);y1=Math.max(y1,tri[k+13])
        z0=Math.min(z0,tri[k+14]);z1=Math.max(z1,tri[k+14])
      }
      node[at]=lowX-1e-5;node[at+1]=lowY-1e-5;node[at+2]=lowZ-1e-5
      node[at+3]=highX+1e-5;node[at+4]=highY+1e-5;node[at+5]=highZ+1e-5
      if(last-first>6&&level<32){
        const axis=x1-x0>y1-y0?(x1-x0>z1-z0?0:2):(y1-y0>z1-z0?1:2)
        const low=axis===0?x0:axis===1?y0:z0,high=axis===0?x1:axis===1?y1:z1
        const middle=.5*(low+high)
        let left=last-first>=96&&level<16&&high>low?partition(first,last,axis,low,high,level):first
        const fitted=left>first
        let right=last
        if(!fitted)while(left<right){
          if(tri[ids[left]*stride+12+axis]<middle)left++
          else{
            const temp=ids[--right];ids[right]=ids[left];ids[left]=temp
          }
        }
        if(left-first<3||last-left<3)left=(first+last)>>>1
        build(first,left,level+1,fitted?26*level:-1)
        node[at+6]=8*nodes;node[at+7]=-1-axis
        build(left,last,level+1,fitted?26*level+13:-1)
      }else{
        node[at+6]=first;node[at+7]=last
      }
    }
    const [upX,upY,upZ]=data.roadNormal??[0,1,0]
    const [sideX,sideZ,gradeX,gradeZ,gradeOffset]=data.pavement??[]
    const curved=gradeX*gradeX+gradeZ*gradeZ+gradeOffset*gradeOffset>1e-10
    let structureBlocked=0,structureHits=0,roadReturns=0,woodlandHits=0,woodlandBlocked=0
    let hitDistance=0,hitU=0,hitV=0,rayCount=0
    const bias=.00016,minimum=.00008
    function intersect(x,y,z,dx,dy,dz,limit,shadow,ignore=-1){
      rayCount++
      const idx=dx===0?Infinity:1/dx,idy=dy===0?Infinity:1/dy,idz=dz===0?Infinity:1/dz
      const ordinary=Number.isFinite(idx)&&Number.isFinite(idy)&&Number.isFinite(idz)
      const ax=dx<0?3:0,ay=dy<0?4:1,az=dz<0?5:2
      // Shear into the plane perpendicular to the dominant ray axis once
      // per ray. Adjacent faces evaluate the same edge with opposite signs.
      const adx=Math.abs(dx),ady=Math.abs(dy),adz=Math.abs(dz)
      const w=adx>ady?(adx>adz?0:2):(ady>adz?1:2),u=(w+1)%3,v=(w+2)%3
      const rw=w===0?idx:w===1?idy:idz
      const su=(u===0?dx:u===1?dy:dz)*rw,sv=(v===0?dx:v===1?dy:dz)*rw
      const ou=u===0?x:u===1?y:z,ov=v===0?x:v===1?y:z,ow=w===0?x:w===1?y:z
      let best=-1,top=1
      stack[0]=0
      while(top){
        const at=stack[--top]
        const x0=(node[at+ax]-x)*idx,x1=(node[at+3-ax]-x)*idx
        const y0=(node[at+ay]-y)*idy,y1=(node[at+5-ay]-y)*idy
        const z0=(node[at+az]-z)*idz,z1=(node[at+7-az]-z)*idz
        if(ordinary){
          if(Math.max(minimum,x0,y0,z0)>Math.min(limit,x1,y1,z1))continue
        }else{
          // Ignore only 0 * Infinity at a parallel slab boundary.
          let near=minimum,far=limit
          if(x0>near)near=x0
          if(x1<far)far=x1
          if(y0>near)near=y0
          if(y1<far)far=y1
          if(z0>near)near=z0
          if(z1<far)far=z1
          if(near>far)continue
        }
        const first=node[at+6],last=node[at+7]
        if(last<0){
          const reverse=(last===-1?dx:last===-2?dy:dz)<0
          stack[top++]=reverse?at+8:first
          stack[top++]=reverse?first:at+8
          continue
        }
        for(let i=first;i<last;i++){
          const id=ids[i],k=id*stride
          if(id===ignore)continue
          const aw=tri[k+w]-ow,bw=tri[k+3+w]-ow,cw=tri[k+6+w]-ow
          const au=tri[k+u]-ou-su*aw,av=tri[k+v]-ov-sv*aw
          const bu=tri[k+3+u]-ou-su*bw,bv=tri[k+3+v]-ov-sv*bw
          const cu=tri[k+6+u]-ou-su*cw,cv=tri[k+6+v]-ov-sv*cw
          const a=bu*cv-bv*cu,b=cu*av-cv*au
          if(a<0&&b>0||a>0&&b<0)continue
          const c=au*bv-av*bu
          if(c<0&&(a>0||b>0)||c>0&&(a<0||b<0))continue
          const area=a+b+c
          if(!area)continue
          const t=(a*aw+b*bw+c*cw)*rw/area
          if(!(t>=minimum&&(t<limit||t===limit&&best>=0&&id<best)))continue
          if(shadow)return id
          limit=t;best=id;hitU=b/area;hitV=c/area
        }
      }
      hitDistance=limit
      return best
    }

    function occluded(x,y,z,dx,dy,dz,limit,sunlight=false,ignore=-1){
      if(intersect(x,y,z,dx,dy,dz,limit,true,ignore)>=0)return true
      const length=sunlight?Infinity:limit
      if(structures?.trace(x,y,z,dx,dy,dz,length,null)){
        structureBlocked++;return true
      }
      if(!woodland?.trace(x,y,z,dx,dy,dz,length,null))return false
      woodlandBlocked++;return true
    }

    const visible=new Uint32Array(pixels),directions=new Float32Array(3*pixels)
    const sums=new Float32Array(4*pixels),meta=new Uint8Array(4*pixels)
    const bounce=new Float32Array(8*pixels)
    // The first material stays a useful edge guide until samples start
    // straddling a silhouette. A miss has its own slot, zero.
    const hitSlots=new Int32Array(pixels),m2=new Float32Array(pixels),coverageM2=new Float32Array(pixels)
    // Keep texture detail and the current illumination from the existing
    // HDR probe. A real triangle supplies the parallax correction, without
    // replacing windows by a flat wall colour or adding a second sunlight.
    // Stop at the road plane so a building cannot erase contact shadows.
    function smooth(low,high,value){
      const s=Math.max(0,Math.min(1,(value-low)/(high-low)))
      return s*s*(3-2*s)
    }
    // Local quadratic patch shared with the paint probe. Solve the stable
    // positive root, then fade to the tangent plane outside its baseline.
    function roadDistance(x,y,z,dx,dy,dz){
      const down=-(dx*upX+dy*upY+dz*upZ)
      if(!data.roadNormal||down<=.02)return Infinity
      const height=x*upX+y*upY+z*upZ
      if(!(height>.001))return Infinity
      const flat=height/down
      if(!curved||flat>=15)return flat
      const s=x*sideZ-z*sideX,t=dx*sideZ-dz*sideX
      const grade=s*gradeX+(x*sideX+z*sideZ)*gradeZ+gradeOffset
      const change=t*gradeX+(dx*sideX+dz*sideZ)*gradeZ
      const clearance=height-s*grade,descent=down+t*grade+s*change
      const discriminant=descent*descent+4*t*change*clearance
      const root=2*clearance/Math.max(.001,descent+Math.sqrt(Math.max(0,discriminant)))
      const distance=18+(Math.max(.001,Math.min(18,root))-18)*smooth(-.002,.001,discriminant)
      return flat+(distance-flat)*smooth(.02,.09,down)*(1-smooth(8,15,flat))
    }
    function probeDirection(x,y,z,dx,dy,dz,t,amount){
      const a=x+dx*t-upX*1.05,b=y+dy*t-upY*1.05,c=z+dz*t-upZ*1.05
      const magnitude=Math.sqrt(a*a+b*b+c*c)
      if(magnitude<.2)return false
      const u=dx+(a/magnitude-dx)*amount,v=dy+(b/magnitude-dy)*amount,w=dz+(c/magnitude-dz)*amount
      const length=Math.sqrt(u*u+v*v+w*w)
      if(length<.01)return false
      wall.a=u/length;wall.b=v/length;wall.c=w/length
      return true
    }
    function facade(x,y,z,dx,dy,dz,limit){
      // A standalone capture without a fitted road still uses the horizon
      // plane when deciding whether a facade can displace the base probe.
      const vertical=dx*upX+dy*upY+dz*upZ,height=x*upX+y*upY+z*upZ
      if(vertical<-.001&&(!data.roadNormal||vertical>=-.02||height<=0))limit=Math.min(limit,-height/vertical)
      if(limit<.1)return false
      const solid=structures?.trace(x,y,z,dx,dy,dz,limit,wall)
      // The sky probe still provides foliage colour and fine leaf detail.
      // Only a nearer tree may move the lookup in front of a wall.
      const tree=woodland?.trace(x,y,z,dx,dy,dz,solid?wall.t:limit,wall)
      if(!(tree||solid)||wall.t<.08)return false
      if(!probeDirection(x,y,z,dx,dy,dz,wall.t,1))return false
      wall.tree=!!tree
      if(tree)woodlandHits++
      else structureHits++
      return true
    }
    function roadReturn(x,y,z,dx,dy,dz,road){
      if(!(road<15))return false
      const amount=smooth(.045,.32,-dx*upX-dy*upY-dz*upZ)*(1-smooth(8,15,road))
      if(amount<=0||!probeDirection(x,y,z,dx,dy,dz,road,amount))return false
      roadReturns++
      return true
    }
    // Visit a nested 4 x 4, then 2 x 2 lattice before the remaining pixels.
    // A slow CPU can return a spatially complete preview without showing a
    // row of sharp samples next to an unfinished part of the image.
    let used=0,coarse=0,preview=0,occludedPixels=0
    function encode(value){return Math.max(0,Math.min(255,Math.round(value*255)))}
    for(let pixel=0;pixel<pixels;pixel++){
      if(!Number.isFinite(depth[pixel]))continue
      if(blockDepth[pixel]+.00012<depth[pixel]){
        occludedPixels++;depth[pixel]=Infinity
        continue
      }
      const k=3*pixel,x=points[k]-eye[0],y=points[k+1]-eye[1],z=points[k+2]-eye[2]
      const inv=1/Math.sqrt(x*x+y*y+z*z)
      const nx=normals[k],ny=normals[k+1],nz=normals[k+2],side=nx*x+ny*y+nz*z
      if(side>0){normals[k]=-nx;normals[k+1]=-ny;normals[k+2]=-nz}
      directions[k]=(x-2*side*nx)*inv;directions[k+1]=(y-2*side*ny)*inv;directions[k+2]=(z-2*side*nz)*inv
      // Offset once along the actual triangle normal, even on a smoothly
      // shaded bevel. A large displacement along the interpolated normal
      // could cross a nearby panel before the ray had even been cast.
      const face=sourceIds[pixel]*stride+9
      const offset=tri[face]*x+tri[face+1]*y+tri[face+2]*z>0?-bias:bias
      points[k]+=offset*tri[face];points[k+1]+=offset*tri[face+1];points[k+2]+=offset*tri[face+2]
      const m=pixel*4
      meta[m]=encode(.5+.5*directions[k]);meta[m+1]=encode(.5+.5*directions[k+1]);meta[m+2]=encode(.5+.5*directions[k+2])
      meta[m+3]=encode(.5+(depth[pixel]-clip[15])/8)
      // Move at most one existing entry at each boundary. The ranges are
      // [0,preview), [preview,coarse) and [coarse,used), without duplicates.
      const parity=(pixel%width)|Math.floor(pixel/width)
      if(parity&1)visible[used]=pixel
      else{
        if(used>coarse)visible[used]=visible[coarse]
        if(parity&2)visible[coarse]=pixel
        else{
          if(coarse>preview)visible[coarse]=visible[preview]
          visible[preview++]=pixel
        }
        coarse++
      }
      used++
    }
    // A valid but fully obscured receiver is a completed zero-ray job.
    // Avoid the BVH build and release any texture from the previous view.
    if(!used)return self.postMessage({done:true,empty:true,occludedPixels,triangles:total})
    if(!reused)build(0,total,0)
    const structures=reused?cache.structures:data.structures?.length?buildStructures(data.structures):null
    // The tree species and atlas meshes are shared by all instances. Expand
    // only their packed affine transforms off the main thread and keep the
    // result separate from opaque facades so a gap remains transmissive.
    function buildWoodland(){
      if(!data.woodland?.length)return null
      const parts=[]
      for(const {vertices,indices,matrices:m} of data.woodland){
        for(let j=0;j+11<m.length;j+=12){
          parts.push({vertices,indices,transform:[m[j],m[j+1],m[j+2],0,m[j+3],m[j+4],m[j+5],0,
            m[j+6],m[j+7],m[j+8],0,m[j+9],m[j+10],m[j+11],1]})
        }
      }
      return parts.length?buildStructures(parts):null
    }
    const woodland=reused?cache.woodland:buildWoodland(),woodlandTriangles=woodland?.count??0
    const surroundings=structures||woodland
    if(data.keep&&!reused)cache={tri,ids,surface,palette,shading,tints,total,node,structures,woodland,sourceTriangles,clusteredParts}
    const structureTriangles=structures?.count??0,wall={}

    const [sunX,sunY,sunZ,lr,lg,lb,ambient]=light,sunActive=lr+lg+lb>0
    const skyChannels=light.length>=16?light.slice(7,16):null,solarLength=Math.hypot(sunX,sunZ)
    if(skyChannels)for(let i=0;i<9;i++){
      if(!Number.isFinite(skyChannels[i]))skyChannels[i]=i<3?ambient:skyChannels[i-3]
    }
    const solarScale=sunActive&&solarLength>1e-5?1/solarLength:0
    let lx=sunX,ly=sunY,lz=sunZ
    const sunDisc=new Float32Array(3*64)
    function sunSample(pass){
      // Scramble a low-discrepancy 0.53-degree solar disc between pixels.
      // A short exposure then has no single repeated shadow staircase.
      if(!pass||!sunActive)return
      const inverse=1/Math.max(1e-8,Math.hypot(sunX,sunZ))
      const tx=Math.abs(sunY)>.9999999?1:sunZ*inverse,tz=Math.abs(sunY)>.9999999?0:-sunX*inverse
      for(let j=0;j<64;j++){
        const radius=.00465*Math.sqrt(((j+.5)/64+pass*.754877666)%1)
        const angle=j*2.39996323+pass*3.554287
        const u=radius*Math.cos(angle),v=radius*Math.sin(angle),scale=1/Math.sqrt(1+radius*radius)
        sunDisc[3*j]=(sunX+tx*u+sunY*tz*v)*scale
        sunDisc[3*j+1]=(sunY+(sunZ*tx-sunX*tz)*v)*scale
        sunDisc[3*j+2]=(sunZ+tz*u-sunY*tx*v)*scale
      }
    }
    function interpolate(field,i,w,u,v){return field[i]*w+field[i+3]*u+field[i+6]*v}
    function tint(i,w,u,v){
      const a=tints[i],b=tints[i+3],c=tints[i+6]
      return (a*a*w+b*b*u+c*c*v)/65025
    }
    // Both the solar disk and the finite lamps use the same GGX response.
    // The two terms multiply the panel colour and the source colour alone.
    let direct=0,highlight=0,lampRays=0,lampBlocked=0,secondaryLampRays=0,secondaryLampBlocked=0
    let primaryRays=0,primaryHits=0,diffuseRays=0,diffuseHits=0,secondaryRays=0,secondaryHits=0,sunRays=0,sunBlocked=0
    let tertiaryRays=0,tertiaryHits=0,convergedPixels=0
    function fifth(x){const square=x*x;return square*square*x}
    function smith(alpha,cosine){return Math.sqrt(alpha+(1-alpha)*cosine*cosine)}
    function ggx(alpha,nh2){const d=1+(alpha-1)*nh2;return alpha/(d*d)}
    function cover(amount,cosine){return amount*(.04+.96*fifth(1-cosine))}
    // Source powers arrive divided by pi, cancelling the NDF's 1/pi.
    // Correlated Smith masking is also used by the continuation sampler.
    function specular(alpha,ndh2,ndl,ndv){
      const visibility=.5*ndl/(ndl*smith(alpha,ndv)+ndv*smith(alpha,ndl))
      return Math.min(12,ggx(alpha,ndh2)*visibility)
    }
    function response(mat,ndl,ndv,ldv){
      const h2=Math.max(.0001,2+2*ldv)
      const ndh2=Math.min(1,(ndl+ndv)*(ndl+ndv)/h2)
      const base=specular(mat.alpha,ndh2,ndl,ndv)
      const edge=fifth(Math.max(0,1-.5*Math.sqrt(h2)))
      direct=(1-edge)*(ndl*(1-mat.metal)*(1-mat.f0)+base*mat.metal)
      highlight=base*(edge+mat.f0*(1-mat.metal)*(1-edge))
      if(mat.clearcoat){
        const through=(1-cover(mat.clearcoat,ndv))*(1-cover(mat.clearcoat,ndl))
        direct*=through
        highlight=highlight*through+mat.clearcoat*(.04+.96*edge)*specular(mat.coatAlpha,ndh2,ndl,ndv)
      }
    }

    // Isotropic GGX visible normals via the spherical-cap construction.
    // Stretch the view in the surface frame, sample the cap above -V.z,
    // then unstretch its half vector. This is view-dependent at grazing
    // angles, unlike adding an isotropic cone to a perfect reflection.
    let rx,ry,rz,ndh2,vdh,ndl
    function reflection(dx,dy,dz,nx,ny,nz,ndv,slope,pixel,pass,salt){
      if(!pass){
        rx=dx+2*ndv*nx;ry=dy+2*ndv*ny;rz=dz+2*ndv*nz
        ndh2=1;vdh=ndl=ndv
        return true
      }
      const seed=Math.imul(pixel+1,salt)>>>0
      const phase=6.28318530718*((seed&65535)/65536+pass*.569840291)
      const radial=((seed>>>16)/65536+pass*.754877666)%1
      const inv=1/smith(slope*slope,ndv),cosine=ndv*inv
      // Bound the tiny grazing tail of the distribution to keep a rare
      // near-horizontal ray from dominating a five-sample photograph.
      const z=1-.995*radial*(1+cosine),radius=Math.sqrt(Math.max(0,1-z*z))
      const a=radius*Math.cos(phase),b=radius*Math.sin(phase)
      const d=Math.abs(ny)<.98?1/Math.sqrt(1-ny*ny):1/Math.sqrt(1-nx*nx)
      const tx=Math.abs(ny)<.98?nz*d:0,ty=Math.abs(ny)<.98?0:-nz*d,tz=Math.abs(ny)<.98?-nx*d:ny*d
      const tangent=slope*slope*inv,along=cosine+z-ndv*tangent
      const x=nx*along-dx*tangent+slope*(tx*a+(ny*tz-nz*ty)*b)
      const y=ny*along-dy*tangent+slope*(ty*a+(nz*tx-nx*tz)*b)
      const w=nz*along-dz*tangent+slope*(tz*a+(nx*ty-ny*tx)*b)
      const scale=1/Math.sqrt(x*x+y*y+w*w)
      vdh=Math.min(1,-(x*dx+y*dy+w*dz)*scale)
      const ndh=Math.min(1,(cosine+z)*scale)
      ndl=2*ndh*vdh-ndv
      if(!(ndl>0))return false
      ndh2=ndh*ndh
      const step=2*vdh*scale
      rx=dx+step*x;ry=dy+step*y;rz=dz+step*w
      return true
    }

    // Sample proportional to unoccluded reflected radiance. Even a full
    // tunnel light pool needs at most one extra visibility ray per sample.
    // Store the cumulative weights and RGB divided by each choice's weight
    // in reusable scratch, so splitting a lamp does not change its energy.
    const choices=new Float64Array(8*emitters.length)
    // Cover the importance CDF exactly once in each stratum. Prefixes at
    // 3 and 6 samples stay separated for early publishes. Offset the strata
    // in image space, avoiding scanline repeats at particular image widths.
    const strata=passes===10?[0,3,7,5,2,8,4,9,1,6]:passes===5?[0,2,4,1,3]:null
    let lampPhase=0
    function illuminate(pixel,sr,sg,sb,mat,red,green,blue,x,y,z,gx,gy,gz,hx,hy,hz,dx,dy,dz,ndv,id,terminal){
      let total=0,used=0
      for(let i=0;i<emitters.length;i++){
        const lamp=emitters[i],u=lamp.x-x,v=lamp.y-y,w=lamp.z-z,d2=u*u+v*v+w*w
        if(d2<=1e-6||d2>=lamp.range2||gx*u+gy*v+gz*w<=0)continue
        const distance=Math.sqrt(d2),a=u/distance,b=v/distance,c=w/distance
        const cosine=hx*a+hy*b+hz*c
        if(cosine<=0)continue
        let cone=1
        if(lamp.outer>=-1){
          const aim=-(lamp.dx*a+lamp.dy*b+lamp.dz*c)
          if(aim<=lamp.outer)continue
          if(aim<lamp.inner){
            const f=(aim-lamp.outer)/(lamp.inner-lamp.outer)
            cone=f*f*(3-2*f)
          }
        }
        const edge=d2/lamp.range2,attenuation=cone*(1-edge*edge)**2/Math.max(.01,lamp.decay===2?d2:distance**lamp.decay)
        response(mat,cosine,ndv,-(dx*a+dy*b+dz*c))
        const r=lamp.r*(red*direct+highlight),g=lamp.g*(green*direct+highlight),bl=lamp.b*(blue*direct+highlight)
        const peak=Math.max(r,g,bl),importance=peak*attenuation
        if(!(importance>0&&Number.isFinite(importance)))continue
        total+=importance
        choices[used++]=total
        choices[used++]=a;choices[used++]=b;choices[used++]=c;choices[used++]=distance
        choices[used++]=r/peak;choices[used++]=g/peak;choices[used++]=bl/peak
      }
      if(!used)return
      let at=0
      if(used>8){
        const seed=52.982*((.06711056*(pixel%width)+.00583715*Math.floor(pixel/width))%1)
        const target=total*((seed+lampPhase+(terminal ? .38196601125 : 0))%1)
        while(at+8<used&&choices[at]<=target)at+=8
      }
      if(terminal)secondaryLampRays++
      else lampRays++
      if(occluded(x,y,z,choices[at+1],choices[at+2],choices[at+3],choices[at+4]-minimum,false,id)){
        if(terminal)secondaryLampBlocked++
        else lampBlocked++
        return
      }
      const m=pixel*4
      sums[m]+=sr*total*choices[at+5];sums[m+1]+=sg*total*choices[at+6];sums[m+2]+=sb*total*choices[at+7]
    }
    // Short paths use the same BSDF, vertex colours and visibility at
    // every vertex. The diffuse branch is terminal. The first two glossy
    // vertices can continue, without allocating a ray or a record per hit.
    const firstHit={},secondHit={},lastHit={}
    function irradiance(axis,up,side,toward){
      const sky=skyChannels[axis],horizon=skyChannels[axis+3],solar=skyChannels[axis+6]
      const ground=light[16+axis]
      return sky*up+(Number.isFinite(ground)?ground:.13*sky)*(1-up)+side*(.35*(horizon-sky)+toward*(solar-horizon))
    }
    function shade(out,pixel,id,x,y,z,dx,dy,dz,sr,sg,sb){
      const t=hitDistance,mat=palette[surface[id]],i=id*stride+9
      const vertex=9*id,u=hitU,v=hitV,w=1-u-v
      const facing=tri[i]*dx+tri[i+1]*dy+tri[i+2]*dz>0?-1:1
      const gx=facing*tri[i],gy=facing*tri[i+1],gz=facing*tri[i+2]
      let hx=gx,hy=gy,hz=gz
      if(mat.smooth){
        const sx=interpolate(shading,vertex,w,u,v),sy=interpolate(shading,vertex+1,w,u,v),sz=interpolate(shading,vertex+2,w,u,v)
        const cosine=sx*gx+sy*gy+sz*gz
        if(Math.abs(cosine)>32){
          const scale=Math.sign(cosine)/Math.sqrt(sx*sx+sy*sy+sz*sz)
          if((sx*dx+sy*dy+sz*dz)*scale<0){hx=sx*scale;hy=sy*scale;hz=sz*scale}
        }
      }
      const red=mat.tinted?mat.red*tint(vertex,w,u,v):mat.red
      const green=mat.tinted?mat.green*tint(vertex+1,w,u,v):mat.green
      const blue=mat.tinted?mat.blue*tint(vertex+2,w,u,v):mat.blue
      const px=x+dx*t+bias*gx,py=y+dy*t+bias*gy,pz=z+dz*t+bias*gz
      let sun=mat.unlit||!sunActive||gx*lx+gy*ly+gz*lz<=0?0:Math.max(0,hx*lx+hy*ly+hz*lz)
      if(sun>0){
        sunRays++
        // The bounds already limit traversal to the captured vehicles.
        // A distant rival within that set can still obscure the sun.
        if(occluded(px,py,pz,lx,ly,lz,Infinity,true,id)){sunBlocked++;sun=0}
      }
      const ndv=Math.min(1,Math.max(.001,-hx*dx-hy*dy-hz*dz))
      if(sun>0)response(mat,sun,ndv,-(lx*dx+ly*dy+lz*dz))
      else direct=highlight=0
      const edge=fifth(1-ndv),coat=cover(mat.clearcoat,ndv)
      const through=(1-coat)*(1-coat)
      // Cosine-weighted Schlick average over an incident hemisphere.
      const kd=mat.unlit?1:(1-mat.metal)*(1-mat.f0)*(1-edge)*(1-coat)*(1-.085714286*mat.clearcoat)
      let skyR=mat.unlit?1:ambient*(.74+.32*hy),skyG=skyR,skyB=skyR
      if(skyChannels&&!mat.unlit){
        const up=.5+.5*hy,side=up*(1-hy*hy)
        const aim=Math.max(0,(hx*sunX+hz*sunZ)*solarScale)
        const toward=.16*aim*aim*aim
        skyR=Math.max(0,irradiance(0,up,side,toward))
        skyG=Math.max(0,irradiance(1,up,side,toward))
        skyB=Math.max(0,irradiance(2,up,side,toward))
      }
      // Direct light and emission never count towards continuation power.
      // Only unresolved lobes use the rough sky estimate here. Misses on
      // traced paths sample the captured HDR cubemap exactly once below.
      const resin=(edge+mat.f0*(1-mat.metal)*(1-edge))*through
      const alloy=mat.metal*(1-edge)*through
      const peak=Math.max(sr,sg,sb),base=resin+alloy*Math.max(red,green,blue)
      const continuing=!mat.unlit&&out!==lastHit&&peak*(coat+base)>.012
      const followBase=continuing&&mat.scatter<=.63&&base*peak>.002
      const followCoat=continuing&&mat.coatRoughness<=.63&&coat*peak>.002
      const residual=mat.unlit||followBase?0:1-.68*mat.scatter
      const white=residual*resin+(mat.unlit||followCoat?0:coat*(1-.68*mat.coatRoughness))
      const albedo=kd+residual*alloy
      const m=pixel*4
      sums[m]+=sr*((red*albedo+white)*skyR+lr*(red*direct+highlight)+mat.glowR)
      sums[m+1]+=sg*((green*albedo+white)*skyG+lg*(green*direct+highlight)+mat.glowG)
      sums[m+2]+=sb*((blue*albedo+white)*skyB+lb*(blue*direct+highlight)+mat.glowB)
      if(emitters.length&&!mat.unlit)illuminate(pixel,sr,sg,sb,mat,red,green,blue,px,py,pz,gx,gy,gz,hx,hy,hz,dx,dy,dz,ndv,id,out!==firstHit)
      if(out!==lastHit){
        out.px=px;out.py=py;out.pz=pz;out.gx=gx;out.gy=gy;out.gz=gz
        out.hx=hx;out.hy=hy;out.hz=hz;out.ndv=ndv;out.kd=kd
        out.skyR=skyR;out.skyG=skyG;out.skyB=skyB
        out.base=followBase?base:0;out.coat=followCoat?coat:0
        out.red=red;out.green=green;out.blue=blue
      }
    }
    // One short cosine-weighted hemisphere sample at a reflected panel.
    // Replace the covered fraction of its ambient term with the incident
    // colour from the actual surface. Preserve sun, lamps and self-emission.
    function indirect(pixel,pass,id,weight){
      const {px,py,pz,gx,gy,gz,hx,hy,hz,red,green,blue,skyR,skyG,skyB}=firstHit
      const seed=Math.imul(pixel+1,0x7f4a7c15)>>>0
      const radial=((seed>>>16)/65536+pass*.569840291)%1
      const angle=6.28318530718*((seed&65535)/65536+pass*.754877666)
      const r=Math.sqrt(radial),a=r*Math.cos(angle),b=r*Math.sin(angle),c=Math.sqrt(1-radial)
      const d=Math.abs(hy)<.98?1/Math.sqrt(1-hy*hy):1/Math.sqrt(1-hx*hx)
      const tx=Math.abs(hy)<.98?hz*d:0,ty=Math.abs(hy)<.98?0:-hz*d,tz=Math.abs(hy)<.98?-hx*d:hy*d
      const rx=tx*a+(hy*tz-hz*ty)*b+hx*c,ry=ty*a+(hz*tx-hx*tz)*b+hy*c,rz=tz*a+(hx*ty-hy*tx)*b+hz*c
      if(gx*rx+gy*ry+gz*rz<=0)return
      diffuseRays++
      const near=intersect(px,py,pz,rx,ry,rz,.36,false,id)
      if(near<0)return
      diffuseHits++
      const fade=hitDistance/.36,portion=weight*(1-fade*fade*(3-2*fade)),m=pixel*4
      const sr=portion*red,sg=portion*green,sb=portion*blue
      sums[m]-=sr*skyR;sums[m+1]-=sg*skyG;sums[m+2]-=sb*skyB
      shade(lastHit,pixel,near,px,py,pz,rx,ry,rz,sr,sg,sb)
    }
    // Pick either the base or the coat but evaluate both with their joint
    // visible-normal density. A second coat never doubles the ray budget.
    // The ratio G2/G1 accounts for reflected directions hidden by the
    // microfacets. A path's throughput stays coloured at each reflection.
    function glossy(pixel,pass,id,dx,dy,dz,weight){
      let sr=weight,sg=weight,sb=weight,vertex=firstHit
      for(let depth=2;depth<=3;depth++){
        const {px,py,pz,gx,gy,gz,hx,hy,hz,red,green,blue,ndv,coat,base}=vertex
        if(!(base+coat>0))return
        const mat=palette[surface[id]],p=coat/(base+coat)
        const phase=((Math.imul(pixel+1,0x6c8e9cf5)>>>0)/4294967296+pass*.61803398875+depth*.391)%1
        const slope=phase<p?mat.coatSlope:mat.slope
        if(!reflection(dx,dy,dz,hx,hy,hz,ndv,slope,pixel,pass,depth===2?0x5c4b51ab:0xc2b2ae35))return
        if(rx*gx+ry*gy+rz*gz<.0001)return
        const edge=fifth(1-vdh)
        let density=0,substrate=0,clear=0
        if(base){
          const d=ggx(mat.alpha,ndh2),view=smith(mat.alpha,ndv)
          density+=(1-p)*d/(ndv+view)
          substrate=d*ndl/(ndv*smith(mat.alpha,ndl)+ndl*view)
          if(mat.clearcoat)substrate*=(1-cover(mat.clearcoat,ndv))*(1-cover(mat.clearcoat,ndl))
        }
        if(coat){
          const d=ggx(mat.coatAlpha,ndh2),view=smith(mat.coatAlpha,ndv)
          density+=p*d/(ndv+view)
          clear=mat.clearcoat*(.04+.96*edge)*d*ndl/(ndv*smith(mat.coatAlpha,ndl)+ndl*view)
        }
        const white=(clear+substrate*(edge+mat.f0*(1-edge)*(1-mat.metal)))/density
        const colour=substrate*mat.metal*(1-edge)/density
        sr*=white+colour*red;sg*=white+colour*green;sb*=white+colour*blue
        const strength=Math.max(sr,sg,sb)
        if(!(strength>.004))return
        if(depth===2)secondaryRays++
        else tertiaryRays++
        const road=roadDistance(px,py,pz,rx,ry,rz)
        const next=intersect(px,py,pz,rx,ry,rz,Math.min(road,depth===2?9:6),false,id)
        const building=surroundings&&facade(px,py,pz,rx,ry,rz,Math.min(road,next<0?72:hitDistance))
        if(next<0||building){
          const b=pixel*8,corrected=building||roadReturn(px,py,pz,rx,ry,rz,road)
          bounce[b]+=(corrected?wall.a:rx)*strength;bounce[b+1]+=(corrected?wall.b:ry)*strength
          bounce[b+2]+=(corrected?wall.c:rz)*strength;bounce[b+3]+=strength
          bounce[b+4]+=sr;bounce[b+5]+=sg;bounce[b+6]+=sb
          // Jittered directions already carry the lobe's width. Keep a
          // footprint for the single, unperturbed preview until refined.
          if(!pass)bounce[b+7]+=strength*(p*mat.coatSlope+(1-p)*mat.slope)
          return
        }
        if(depth===2)secondaryHits++
        else tertiaryHits++
        vertex=depth===2?secondHit:lastHit
        id=next;dx=rx;dy=ry;dz=rz
        shade(vertex,pixel,id,px,py,pz,dx,dy,dz,sr,sg,sb)
      }
    }
    function sample(pixel,pass){
      const k=3*pixel,nx=normals[k],ny=normals[k+1],nz=normals[k+2]
      const x=points[k],y=points[k+1],z=points[k+2]
      let dx=directions[k],dy=directions[k+1],dz=directions[k+2]
      if(pass){
        const cosine=Math.max(.0001,Math.min(1,dx*nx+dy*ny+dz*nz))
        const r=palette[receivers[pixel]].roughness
        const ax=dx-2*cosine*nx,ay=dy-2*cosine*ny,az=dz-2*cosine*nz
        if(reflection(ax,ay,az,nx,ny,nz,cosine,r*r,pixel,pass,0x9e3779b1)){
          dx=rx;dy=ry;dz=rz
        }
      }
      primaryRays++
      const road=roadDistance(x,y,z,dx,dy,dz)
      const id=intersect(x,y,z,dx,dy,dz,Math.min(10,road),false,sourceIds[pixel])
      const building=surroundings&&facade(x,y,z,dx,dy,dz,Math.min(road,id<0?72:hitDistance))
      const slot=id<0||building?0:surface[id]+1
      if(!pass)hitSlots[pixel]=slot
      else if(hitSlots[pixel]!==slot)hitSlots[pixel]=-1
      if(id<0||building){
        if(building){
          // Preserve the existing cubemap on partial coverage. One and the
          // same throughput is removed from the original direction and
          // transferred to the corrected direction evaluated by the shader.
          const weight=(wall.tree?.56:.72)*Math.min(1,(72-wall.t)/16),b=8*pixel
          sums[4*pixel+3]+=weight
          bounce[b]+=wall.a*weight;bounce[b+1]+=wall.b*weight;bounce[b+2]+=wall.c*weight
          bounce[b+3]+=weight;bounce[b+4]+=weight;bounce[b+5]+=weight;bounce[b+6]+=weight
        }
        return
      }
      primaryHits++
      if(pass&&sunActive){
        const disc=(Math.imul(pixel+1,0x85ebca77)>>>26)*3
        lx=sunDisc[disc];ly=sunDisc[disc+1];lz=sunDisc[disc+2]
      }
      const t=hitDistance,mat=palette[slot-1]
      const weight=mat.strength*Math.min(1,t/.0008,(10-t)/2)
      sums[pixel*4+3]+=weight
      shade(firstHit,pixel,id,x,y,z,dx,dy,dz,weight,weight,weight)
      if(mat.unlit||weight<.02)return
      const {red,green,blue,kd}=firstHit
      const diffuse=weight*kd
      if(pass&&diffuse*Math.max(red,green,blue)>.008)indirect(pixel,pass,id,diffuse)
      glossy(pixel,pass,id,dx,dy,dz,weight)
    }

    // Sum of the three RGB second central moments (Welford). The old mean
    // already lives in sums / pass. This also detects chromatic lamp noise
    // when two lamps have similar luminance but opposite colours.
    function accumulate(pixel,pass){
      if(!pass)return sample(pixel,pass)
      const p=pixel*4,scale=(pass+1)/pass
      const r=sums[p]*scale,g=sums[p+1]*scale,b=sums[p+2]*scale,a=sums[p+3]*scale
      sample(pixel,pass)
      if(sums[p+3]===0)return
      const dr=sums[p]-r,dg=sums[p+1]-g,db=sums[p+2]-b
      m2[pixel]+=(dr*dr+dg*dg+db*db)/scale
      // Black wheel wells can have almost zero radiance variance while
      // replacing a bright sky. Track the hidden probe fraction separately.
      const da=sums[p+3]-a
      coverageM2[pixel]+=da*da/scale
    }
    // Freeze only the coherent interiors of settled areas. A miss at a
    // silhouette, a partially covered facade, multiple light candidates
    // and the direction-dependent probe paths all retain their full budget.
    // Move settled pixels behind the active prefix instead of scanning a
    // full-screen mask on every pass. Keep actual, unscaled sums intact.
    let active=used
    const settled=data.adaptive&&passes>3?new Uint8Array(pixels):null
    function stableInterior(p,pass){
      const slot=hitSlots[p],q=4*p,k=3*p,col=p%width
      if(slot<0||col===0||col===width-1||p<width||p>=pixels-width)return false
      if(bounce[8*p+3]!==0||palette[receivers[p]].roughness>.175)return false
      if(slot){
        if(pass<6||emitters.length>1||coverageM2[p]>.00001)return false
        const signal=sums[q]**2+sums[q+1]**2+sums[q+2]**2
        if(m2[p]>(pass-1)*(.0000015*pass+.00008*signal/pass))return false
      }else if(sums[q+3]!==0)return false
      for(let y=-width;y<=width;y+=width)for(let x=-1;x<=1;x++){
        if(!x&&!y)continue
        const n=p+y+x,b=3*n
        if(hitSlots[n]!==slot||receivers[n]!==receivers[p]||Math.abs(depth[n]-depth[p])>.045||
          Math.abs(sums[n*4+3]/(settled[n]||pass)-sums[q+3]/pass)>.004||
          directions[k]*directions[b]+directions[k+1]*directions[b+1]+directions[k+2]*directions[b+2]<.998)return false
      }
      return true
    }
    function compact(pass){
      if(!settled||pass>=passes||pass!==3&&pass!==6)return
      let j=0
      while(j<active){
        const p=visible[j]
        if(!stableInterior(p,pass)){j++;continue}
        settled[p]=pass
        visible[j]=visible[--active];visible[active]=p
      }
      convergedPixels=used-active
    }
    function counters(){
      return {rays:rayCount,primaryRays,primaryHits,secondaryRays,secondaryHits,tertiaryRays,tertiaryHits,diffuseRays,diffuseHits,
        reused,crop,roadReturns,occludedPixels,convergedPixels,samples:primaryRays/used,
        sunRays,sunBlocked,lampRays,lampBlocked,secondaryLampRays,secondaryLampBlocked,
        triangles:total+structureTriangles+woodlandTriangles,structureHits,structureBlocked,structureTriangles,
        woodlandHits,woodlandBlocked,woodlandTriangles,sourceTriangles,clusteredParts,receivers:used}
    }
    // Encode each nonnegative HDR channel in a bounded interval. The inverse
    // on the GPU preserves bright, coloured solar returns above four units.
    function hdr(value){return encode(Math.sqrt(value/(1+value)))}
    function resolve(pass,spacing=1,stats=counters()){
      const filterStart=performance.now()
      const output=new Uint8Array(pixels*16)
      const reduced=spacing>1,completed=spacing===4?preview:spacing===2?coarse:used
      const measured=pass>1,varianceScale=measured?pass/(pass-1):0
      const floor=.00025*pass*pass,range=.52/Math.sqrt(pass)
      let error=0,coverageError=0,denoisedPixels=0
      for(let row=0;row<height;row++){
        const start=row*width*4
        output.set(meta.subarray(start,start+width*4),pixels*8+2*start)
      }
      // Bilateral filtering operates on linear premultiplied radiance and
      // coverage. Keep the original sample sum untouched between passes.
      for(let j=0;j<used;j++){
        const p=visible[j],q=4*p,k=3*p,col=p%width
        const count=settled?.[p]||pass,gain=j<completed?pass/count:0
        let weight=j<completed?1:0,r=sums[q]*gain,g=sums[q+1]*gain,b=sums[q+2]*gain,coverage=sums[q+3]*gain
        const initial=8*p
        let bx=bounce[initial]*weight,by=bounce[initial+1]*weight,bz=bounce[initial+2]*weight,bw=bounce[initial+3]*weight
        let br=bounce[initial+4]*weight,bg=bounce[initial+5]*weight,bb=bounce[initial+6]*weight,spread=bounce[initial+7]*weight
        // Work in units of the *sum*, so the inner loop never divides RGB
        // by the pass count. Uncertain pixels can borrow more neighbours.
        const variance=count===pass?varianceScale:pass*pass/(count*(count-1))
        const noise=(m2[p]+.12*coverageM2[p])*variance,signal=r*r+g*g+b*b
        error+=m2[p]*variance;coverageError+=coverageM2[p]*variance
        const tolerance=floor+.0025*signal
        const stable=measured&&(count<pass||noise<1e-6*tolerance&&hitSlots[p]>=0&&bw===0)
        const radius=measured?range*(.35+3.4*noise/(noise+tolerance)):range
        const x0=reduced?-(col%spacing):-1,y0=reduced?-(Math.floor(p/width)%spacing):-1
        const endX=reduced?x0+spacing:1,endY=reduced?y0+spacing:1
        if(!stable)for(let y=y0;y<=endY;y+=spacing)for(let x=x0;x<=endX;x+=spacing){
          if((!x&&!y)||col+x<0||col+x>=width)continue
          const other=p+x+y*width
          if(other<0||other>=pixels||receivers[other]!==receivers[p])continue
          if(!reduced&&hitSlots[p]>=0&&hitSlots[other]>=0&&hitSlots[other]!==hitSlots[p])continue
          const gap=Math.abs(depth[other]-depth[p])
          if(gap>.065)continue
          const n=other*3,f=other*4
          const axis=directions[k]*directions[n]+directions[k+1]*directions[n+1]+directions[k+2]*directions[n+2]
          if(axis<.993)continue
          const nSamples=settled?.[other]||pass,scale=pass/nSamples
          let spatial=reduced?(1-Math.abs(x)/spacing)*(1-Math.abs(y)/spacing):
            radius/(x*x+y*y)/(1+2*Math.abs(sums[f+3]*scale-sums[q+3])/pass)
          if(measured){
            const dr=sums[f]*scale-sums[q],dg=sums[f+1]*scale-sums[q+1],db=sums[f+2]*scale-sums[q+2]
            const scaleOther=nSamples===pass?varianceScale:pass*pass/(nSamples*(nSamples-1))
            const limit=tolerance+5*(noise+(m2[other]+.12*coverageM2[other])*scaleOther)
            const da=sums[f+3]*scale-sums[q+3]
            spatial*=limit/(limit+dr*dr+dg*dg+db*db+.12*da*da)
          }
          const w=spatial*(1-gap/.065)*(axis-.993)/.007
          const blend=w*scale
          weight+=w;r+=blend*sums[f];g+=blend*sums[f+1];b+=blend*sums[f+2];coverage+=blend*sums[f+3]
          const n2=8*other
          bx+=w*bounce[n2];by+=w*bounce[n2+1];bz+=w*bounce[n2+2];bw+=w*bounce[n2+3]
          br+=w*bounce[n2+4];bg+=w*bounce[n2+5];bb+=w*bounce[n2+6];spread+=w*bounce[n2+7]
        }
        if(weight<=0)continue
        if(measured&&weight>1&&noise>0)denoisedPixels++
        const factor=1/(pass*weight)
        const target=q+Math.floor(p/width)*width*4
        output[target]=hdr(r*factor);output[target+1]=hdr(g*factor)
        output[target+2]=hdr(b*factor);output[target+3]=encode(coverage*factor)
        if(bw<=0)continue
        const len=Math.sqrt(bx*bx+by*by+bz*bz)
        const direction=target+4*width,colour=direction+8*pixels
        const coherent=Math.min(1,len/bw)
        // Disagreement broadens the probe footprint. Multiplying colour
        // by coherence would also destroy energy on rough or curved paint.
        const reliable=coherent>.05
        output[direction]=encode(.5+.5*(reliable?bx/len:directions[k]))
        output[direction+1]=encode(.5+.5*(reliable?by/len:directions[k+1]))
        output[direction+2]=encode(.5+.5*(reliable?bz/len:directions[k+2]))
        output[direction+3]=encode(spread/bw+1-coherent)
        output[colour]=encode(br*factor);output[colour+1]=encode(bg*factor)
        output[colour+2]=encode(bb*factor);output[colour+3]=encode(bw*factor)
      }
      const tracingMs=filterStart-traceStart-filterMs
      filterMs+=performance.now()-filterStart
      self.postMessage({...stats,output,pass,spacing,denoisedPixels,
        meanVariance:error/(3*used*pass*pass),meanCoverageVariance:coverageError/(used*pass*pass),
        preparationMs:traceStart-started,tracingMs,filterMs},[output.buffer])
    }
    const traceStart=performance.now()
    let previous=0,published=0,lattice=null,filterMs=0
    for(let pass=0;pass<passes;pass++){
      sunSample(pass)
      lampPhase=strata?strata[pass]/passes:pass*.61803398875
      const start=performance.now()
      if(start+previous>=end){
        if(pass>published)resolve(pass)
        break
      }
      for(let j=0;j<active;j++){
        if(!pass&&j&&(j===preview||j===coarse)){
          // A timeout inside the next lattice must not inflate counters
          // for a preview that will discard those partial samples.
          lattice=counters()
          const sparse=j===preview&&preview<coarse
          if(j>64){
            const estimate=(performance.now()-start)*(sparse?coarse:used)/j
            if(start+estimate+45>end){resolve(1,sparse?4:2,lattice);return done()}
          }
        }
        if(!(j&511)&&performance.now()>=end){
          if(!pass){
            if(coarse&&j>=coarse)resolve(1,2,lattice)
            else if(preview&&j>=preview)resolve(1,4,lattice)
          }
          return done()
        }
        accumulate(visible[j],pass)
      }
      const processed=active
      compact(pass+1)
      previous=(performance.now()-start)*active/processed
      const finished=!active||performance.now()+previous*1.1>=end||pass+1===passes
      if(!pass||pass===2||pass===5||finished){
        published=pass+1
        resolve(published)
      }
      if(finished)break
    }
    done()
  }
}
