// A persistent local-space BLAS for each moving shell. Rigid motion only
// transforms rays. Changing strips and scenery have independent workspaces.
// A refit invalidates the previous tree. Never share a workspace between
// independent trees or use it with the persistent vehicle meshes.
// This function is serialized into the offline HTML worker, with no imports.
export function driveHierarchy(parts,workspace){
  const countFaces=parts.reduce((sum,part)=>{
    const vertices=part?.vertices,indices=part?.indices
    if(!vertices||!Number.isFinite(vertices.length)||indices&&!Number.isFinite(indices.length))return sum
    return sum+Math.floor((indices?.length??vertices.length/3)/3)
  },0)
  // Leave room for a few extra roadside panels. Drop an oversized arena
  // when leaving a dense installation instead of pinning it for the race.
  const dynamic=workspace?.road===true||workspace?.scenery===true
  // The leading part of a streamed road is an unindexed strip. Its source
  // face yields track UVs at the actual ray hit with no nearest-road search.
  const strip=dynamic&&workspace.pavementUV&&parts[0]?.vertices&&!parts[0]?.indices?
    new Uint32Array(Math.floor(parts[0].vertices.length/9)):null
  const reuse=dynamic&&workspace.capacity>=countFaces&&workspace.capacity<=Math.max(512,countFaces*3)
  const capacity=reuse?workspace.capacity:dynamic?Math.ceil(countFaces*1.125):countFaces
  const data=reuse?workspace.data:new Float32Array(capacity*12)
  const ids=reuse?workspace.ids:new Uint32Array(capacity)
  const materials=reuse?workspace.materials:new Uint32Array(capacity)
  const normals=parts.some(part=>part?.vertexNormals)?new Float32Array(countFaces*9):null
  // Preserve the source face of painted tiles even if malformed triangles
  // get discarded. Opaque car, road and photographic trees pay no storage.
  const painted=parts.some(p=>p?.vertexColors)?new Uint32Array(countFaces):null
  const palettes=painted&&parts.map(p=>p?.vertexColors?.length===p?.vertices?.length&&p?.vertexColors?
    {colors:p.vertexColors,indices:p.indices}:null)
  // Reuse the buffers across transformed instances. Indexed shells often
  // reference a single vertex six times. Pretransform it once, rounding to
  // exactly the same Float32 endpoint used by the triangle intersection.
  let projected=null,rotated=null
  function transform(target,source,m,stride){
    if(!target||target.length<source.length)target=new Float32Array(source.length)
    const tx=stride===4?m[12]:0,ty=stride===4?m[13]:0,tz=stride===4?m[14]:0
    for(let j=0;j+2<source.length;j+=3){
      const x=source[j],y=source[j+1],z=source[j+2]
      target[j]=m[0]*x+m[stride]*y+m[2*stride]*z+tx
      target[j+1]=m[1]*x+m[stride+1]*y+m[2*stride+1]*z+ty
      target[j+2]=m[2]*x+m[stride+2]*y+m[2*stride+2]*z+tz
    }
    return target
  }
  let count=0
  for(let part=0;part<parts.length;part++){
    const source=parts[part],indices=source?.indices
    let p=source?.vertices,m=source?.transform,n=source?.vertexNormals,nm=source?.normalTransform
    if(!p||!Number.isFinite(p.length)||indices&&!Number.isFinite(indices.length))continue
    if(m&&(!Number.isFinite(m.length)||m.length<16||![0,1,2,4,5,6,8,9,10,12,13,14].every(index=>Number.isFinite(m[index]))))continue
    // A short draw range can address a small subset of a very large mesh.
    // In that case only transform the referenced vertices in the loop below.
    const length=p.length,total=indices?.length??length/3
    if(n?.length!==length)n=null
    if(indices&&2*total>=length){
      if(m){p=projected=transform(projected,p,m,4);m=null}
      if(n&&nm){n=rotated=transform(rotated,n,nm,3);nm=null}
    }
    for(let i=0;i+2<total;i+=3){
      const v0=indices?indices[i]:i,v1=indices?indices[i+1]:i+1,v2=indices?indices[i+2]:i+2
      if(!Number.isInteger(v0)||!Number.isInteger(v1)||!Number.isInteger(v2)||
         v0<0||v1<0||v2<0||3*v0+2>=length||3*v1+2>=length||3*v2+2>=length)continue
      const t=12*count
      if(!m){
        const a=3*v0,b=3*v1,c=3*v2
        data[t]=p[a];data[t+1]=p[a+1];data[t+2]=p[a+2]
        data[t+3]=p[b];data[t+4]=p[b+1];data[t+5]=p[b+2]
        data[t+6]=p[c];data[t+7]=p[c+1];data[t+8]=p[c+2]
      }else for(let j=0;j<3;j++){
        const k=3*(j===0?v0:j===1?v1:v2),x=p[k],y=p[k+1],z=p[k+2],q=t+3*j
        data[q]=m[0]*x+m[4]*y+m[8]*z+m[12]
        data[q+1]=m[1]*x+m[5]*y+m[9]*z+m[13]
        data[q+2]=m[2]*x+m[6]*y+m[10]*z+m[14]
      }
      if(!Number.isFinite(data[t])||!Number.isFinite(data[t+1])||!Number.isFinite(data[t+2])||
         !Number.isFinite(data[t+3])||!Number.isFinite(data[t+4])||!Number.isFinite(data[t+5])||
         !Number.isFinite(data[t+6])||!Number.isFinite(data[t+7])||!Number.isFinite(data[t+8]))continue
      for(let j=t;j<t+3;j++)data[j+9]=(data[j]+data[j+3]+data[j+6])/3
      if(!Number.isFinite(data[t+9])||!Number.isFinite(data[t+10])||!Number.isFinite(data[t+11]))continue
      const ex=data[t+3]-data[t],ey=data[t+4]-data[t+1],ez=data[t+5]-data[t+2]
      const fx=data[t+6]-data[t],fy=data[t+7]-data[t+1],fz=data[t+8]-data[t+2]
      const nx=ey*fz-ez*fy,ny=ez*fx-ex*fz,nz=ex*fy-ey*fx
      const area=nx*nx+ny*ny+nz*nz
      if(!(area>1e-16)||!Number.isFinite(area))continue
      if(n){
        for(let j=0;j<3;j++){
          const k=3*(j===0?v0:j===1?v1:v2),x=n[k],y=n[k+1],z=n[k+2],q=9*count+3*j
          normals[q]=nm?nm[0]*x+nm[3]*y+nm[6]*z:x
          normals[q+1]=nm?nm[1]*x+nm[4]*y+nm[7]*z:y
          normals[q+2]=nm?nm[2]*x+nm[5]*y+nm[8]*z:z
        }
      }else if(normals)normals.fill(0,9*count,9*(count+1))
      if(painted)painted[count]=i
      if(strip&&part===0)strip[count]=i/3
      materials[count]=part;count++
    }
  }
  projected=rotated=null
  // Each split leaves at least three triangles on either side. Reserve
  // space for the worst case, including the single leaf of a tiny mesh.
  const bounds=reuse?workspace.bounds:new Float32Array(Math.max(8,Math.floor((dynamic?capacity:count)/3)*16))
  const stack=reuse?workspace.stack:new Int32Array(40)
  // Keep long track strips out of leaves full of small kerb/wheel faces.
  // Eight bins on the widest centroid axis let us minimize area * count
  // without sorting or allocating scratch storage at every branch.
  let bins,suffix,children
  // Exact child bounds already exist as unions of the winning bins. Each
  // recursion level owns one pair so the left subtree cannot overwrite the
  // pending right child. A refit job needs none of these arrays.
  function splitByArea(first,end,axis,low,high,depth){
    const scale=8/(high-low)
    for(let i=0;i<56;i+=7){
      bins[i]=bins[i+1]=bins[i+2]=Infinity
      bins[i+3]=bins[i+4]=bins[i+5]=-Infinity
      bins[i+6]=0
    }
    for(let i=first;i<end;i++){
      const a=12*ids[i],k=7*Math.min(7,((data[a+9+axis]-low)*scale)|0)
      bins[k]=Math.min(bins[k],data[a],data[a+3],data[a+6])
      bins[k+1]=Math.min(bins[k+1],data[a+1],data[a+4],data[a+7])
      bins[k+2]=Math.min(bins[k+2],data[a+2],data[a+5],data[a+8])
      bins[k+3]=Math.max(bins[k+3],data[a],data[a+3],data[a+6])
      bins[k+4]=Math.max(bins[k+4],data[a+1],data[a+4],data[a+7])
      bins[k+5]=Math.max(bins[k+5],data[a+2],data[a+5],data[a+8])
      bins[k+6]++
    }
    const least=Math.max(3,(end-first)>>>4)
    let best=Infinity,cut=0
    for(let pass=0;pass<2;pass++){
      let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity,size=0
      for(let j=0;j<7;j++){
        const k=7*(pass?j:7-j)
        x0=Math.min(x0,bins[k]);x1=Math.max(x1,bins[k+3])
        y0=Math.min(y0,bins[k+1]);y1=Math.max(y1,bins[k+4])
        z0=Math.min(z0,bins[k+2]);z1=Math.max(z1,bins[k+5])
        size+=bins[k+6]
        const w=x1-x0,h=y1-y0,l=z1-z0,cost=size<least?Infinity:size*(w*h+h*l+l*w)
        if(!pass)suffix[6-j]=cost
        else if(cost+suffix[j]<best){best=cost+suffix[j];cut=j+1}
      }
    }
    if(!cut)return first
    for(let side=0;side<2;side++){
      const from=side?cut*7:0,to=side?56:cut*7,index=depth*12+side*6
      let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity
      for(let k=from;k<to;k+=7){
        x0=Math.min(x0,bins[k]);x1=Math.max(x1,bins[k+3])
        y0=Math.min(y0,bins[k+1]);y1=Math.max(y1,bins[k+4])
        z0=Math.min(z0,bins[k+2]);z1=Math.max(z1,bins[k+5])
      }
      children[index]=x0;children[index+1]=y0;children[index+2]=z0
      children[index+3]=x1;children[index+4]=y1;children[index+5]=z1
    }
    let middle=first
    for(let i=first;i<end;i++){
      if((data[12*ids[i]+9+axis]-low)*scale>=cut)continue
      const id=ids[i];ids[i]=ids[middle];ids[middle++]=id
    }
    return middle
  }
  // The right child follows its left sibling's entire subtree.
  let used=0
  function partition(first,end,depth,box=-1){
    const node=used;used+=8
    let cx0=Infinity,cy0=Infinity,cz0=Infinity,cx1=-Infinity,cy1=-Infinity,cz1=-Infinity
    if(box>=0){
      bounds[node]=children[box]-.00001;bounds[node+1]=children[box+1]-.00001;bounds[node+2]=children[box+2]-.00001
      bounds[node+3]=children[box+3]+.00001;bounds[node+4]=children[box+4]+.00001;bounds[node+5]=children[box+5]+.00001
      for(let i=first;i<end;i++){
        const a=12*ids[i]
        cx0=Math.min(cx0,data[a+9]);cx1=Math.max(cx1,data[a+9])
        cy0=Math.min(cy0,data[a+10]);cy1=Math.max(cy1,data[a+10])
        cz0=Math.min(cz0,data[a+11]);cz1=Math.max(cz1,data[a+11])
      }
    }else{
      let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity
      for(let i=first;i<end;i++){
        const a=12*ids[i],x=data[a],y=data[a+1],z=data[a+2]
        x0=Math.min(x0,x,data[a+3],data[a+6]);x1=Math.max(x1,x,data[a+3],data[a+6])
        y0=Math.min(y0,y,data[a+4],data[a+7]);y1=Math.max(y1,y,data[a+4],data[a+7])
        z0=Math.min(z0,z,data[a+5],data[a+8]);z1=Math.max(z1,z,data[a+5],data[a+8])
        cx0=Math.min(cx0,data[a+9]);cx1=Math.max(cx1,data[a+9])
        cy0=Math.min(cy0,data[a+10]);cy1=Math.max(cy1,data[a+10])
        cz0=Math.min(cz0,data[a+11]);cz1=Math.max(cz1,data[a+11])
      }
      bounds[node]=x0-.00001;bounds[node+1]=y0-.00001;bounds[node+2]=z0-.00001
      bounds[node+3]=x1+.00001;bounds[node+4]=y1+.00001;bounds[node+5]=z1+.00001
    }
    if(end-first<=6||depth>=32){bounds[node+6]=first;bounds[node+7]=end;return}
    const axis=cx1-cx0>cy1-cy0?(cx1-cx0>cz1-cz0?0:2):(cy1-cy0>cz1-cz0?1:2)
    const low=axis===0?cx0:axis===1?cy0:cz0,high=axis===0?cx1:axis===1?cy1:cz1
    let middle=end-first>=48&&depth<16&&high>low?splitByArea(first,end,axis,low,high,depth):first
    const cached=middle!==first
    // Small nodes, very deep branches and coincident centroids use a true
    // median rank. This also bounds the depth of highly skewed trees.
    if(middle===first){
      middle=(first+end)>>>1
      let lo=first,hi=end-1
      while(lo<hi&&high>low){
        const pivot=data[12*ids[(lo+hi)>>>1]+9+axis]
        let less=lo,scan=lo,greater=hi
        while(scan<=greater){
          const value=data[12*ids[scan]+9+axis]
          if(value<pivot){const tmp=ids[less];ids[less++]=ids[scan];ids[scan++]=tmp}
          else if(value>pivot){const tmp=ids[greater];ids[greater--]=ids[scan];ids[scan]=tmp}
          else scan++
        }
        if(middle<less)hi=less-1
        else if(middle>greater)lo=greater+1
        else break
      }
    }
    partition(first,middle,depth+1,cached?depth*12:-1)
    bounds[node+6]=used;bounds[node+7]=-axis-1
    partition(middle,end,depth+1,cached?depth*12+6:-1)
  }
  // The streaming patch changes every pose. Geometry, material indices
  // and normals above are always fresh. Only reuse the permutation and
  // tree shape. A reverse preorder walk updates children before parents.
  function refit(){
    let cost=0,root=0
    for(let node=used-8;node>=0;node-=8){
      const first=bounds[node+6],end=bounds[node+7]
      if(end<0){
        for(let c=0;c<3;c++){
          bounds[node+c]=Math.min(bounds[node+8+c],bounds[first+c])
          bounds[node+3+c]=Math.max(bounds[node+11+c],bounds[first+3+c])
        }
      }else{
        let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity
        for(let i=first;i<end;i++){
          const a=12*ids[i],x=data[a],y=data[a+1],z=data[a+2]
          x0=Math.min(x0,x,data[a+3],data[a+6]);x1=Math.max(x1,x,data[a+3],data[a+6])
          y0=Math.min(y0,y,data[a+4],data[a+7]);y1=Math.max(y1,y,data[a+4],data[a+7])
          z0=Math.min(z0,z,data[a+5],data[a+8]);z1=Math.max(z1,z,data[a+5],data[a+8])
        }
        bounds[node]=x0-.00001;bounds[node+1]=y0-.00001;bounds[node+2]=z0-.00001
        bounds[node+3]=x1+.00001;bounds[node+4]=y1+.00001;bounds[node+5]=z1+.00001
      }
      // The updated bounds are still hot. Accumulate their SAH here and
      // avoid a second complete pass over the streamed road hierarchy.
      const w=bounds[node+3]-bounds[node],h=bounds[node+4]-bounds[node+1],l=bounds[node+5]-bounds[node+2]
      const area=w*h+h*l+l*w
      cost+=area*(end<0?1:end-first)
      if(!node)root=area
    }
    return cost/Math.max(1e-16,root)
  }
  // Normalize the SAH estimate to the root. A reordered batch, hairpin or
  // rotating chassis can turn a valid partition into an expensive one.
  // Compare against the last full build, never against a drifting refit.
  function cost(){
    let total=0,root=0
    for(let i=0;i<used;i+=8){
      const w=bounds[i+3]-bounds[i],h=bounds[i+4]-bounds[i+1],l=bounds[i+5]-bounds[i+2]
      const area=w*h+h*l+l*w,end=bounds[i+7]
      if(!i)root=area
      total+=area*(end<0?1:end-bounds[i+6])
    }
    return total/Math.max(1e-16,root)
  }
  let refitted=false
  if(reuse&&count&&workspace.count===count){
    used=workspace.used
    refitted=refit()<=workspace.baseline*1.25
  }
  if(!refitted){
    used=0
    for(let i=0;i<count;i++)ids[i]=i
    if(count>=48){
      bins=new Float64Array(8*7);suffix=new Float64Array(8);children=new Float32Array(16*12)
    }
    if(count)partition(0,count,0)
    if(dynamic)Object.assign(workspace,{capacity,data,ids,materials,bounds,stack,count,used,baseline:cost()})
  }
  function trace(x,y,z,dx,dy,dz,limit,out,ignore=-1,minimum=.002){
    if(!count||!(limit>minimum))return false
    // Both signed zeros denote an exactly parallel direction. Never change
    // a nonzero slope, even for a grazing solar ray with an infinite limit.
    const ix=dx===0?Infinity:1/dx,iy=dy===0?Infinity:1/dy,iz=dz===0?Infinity:1/dz
    const ordinary=Number.isFinite(ix)&&Number.isFinite(iy)&&Number.isFinite(iz)
    const ax=dx<0?3:0,ay=dy<0?4:1,az=dz<0?5:2
    // Project along the dominant ray direction once. Two faces sharing
    // vertices then evaluate their common edge with opposite signs.
    const adx=Math.abs(dx),ady=Math.abs(dy),adz=Math.abs(dz)
    const w=adx>ady?(adx>adz?0:2):(ady>adz?1:2),u=(w+1)%3,v=(w+2)%3
    const dw=w===0?dx:w===1?dy:dz
    if(!dw||!Number.isFinite(dw))return false
    const rw=w===0?ix:w===1?iy:iz,su=(u===0?dx:u===1?dy:dz)*rw,sv=(v===0?dx:v===1?dy:dz)*rw
    const ou=u===0?x:u===1?y:z,ov=v===0?x:v===1?y:z,ow=w===0?x:w===1?y:z
    let top=1,hit=-1,along=0,across=0
    stack[0]=0
    while(top){
      const b=stack[--top]
      const x0=(bounds[b+ax]-x)*ix,x1=(bounds[b+3-ax]-x)*ix
      const y0=(bounds[b+ay]-y)*iy,y1=(bounds[b+5-ay]-y)*iy
      const z0=(bounds[b+az]-z)*iz,z1=(bounds[b+7-az]-z)*iz
      if(ordinary){
        if(Math.max(minimum,x0,y0,z0)>Math.min(limit,x1,y1,z1))continue
      }else{
        // At a parallel slab boundary 0 * Infinity is NaN. Ordered
        // comparisons let that boundary leave the interval unchanged.
        // Outside the slab the two signed infinities still reject the ray.
        let enter=minimum,leave=limit
        if(x0>enter)enter=x0
        if(x1<leave)leave=x1
        if(y0>enter)enter=y0
        if(y1<leave)leave=y1
        if(z0>enter)enter=z0
        if(z1<leave)leave=z1
        if(enter>leave)continue
      }
      const first=bounds[b+6],end=bounds[b+7]
      if(end<0){
        const reverse=(end===-1?dx:end===-2?dy:dz)<0
        stack[top++]=reverse?b+8:first;stack[top++]=reverse?first:b+8
        continue
      }
      for(let i=first;i<end;i++){
        const id=ids[i],a=id*12
        if(id===ignore)continue
        const aw=data[a+w]-ow,bw=data[a+3+w]-ow,cw=data[a+6+w]-ow
        const au=data[a+u]-ou-su*aw,av=data[a+v]-ov-sv*aw
        const bu=data[a+3+u]-ou-su*bw,bv=data[a+3+v]-ov-sv*bw
        const cu=data[a+6+u]-ou-su*cw,cv=data[a+6+v]-ov-sv*cw
        const weightA=bu*cv-bv*cu,weightB=cu*av-cv*au
        if(weightA<0&&weightB>0||weightA>0&&weightB<0)continue
        const weightC=au*bv-av*bu
        if(weightC<0&&(weightA>0||weightB>0)||weightC>0&&(weightA<0||weightB<0))continue
        const area=weightA+weightB+weightC
        if(!area)continue
        const t=(weightA*aw+weightB*bw+weightC*cw)/area*rw
        // Equal-depth decals retain a deterministic source order across
        // refits and rebuilds. The original segment endpoint stays open.
        if(!(t>=minimum&&(t<limit||t===limit&&hit>=0&&id<hit)))continue
        if(!out)return true
        limit=t;hit=id;along=weightB/area;across=weightC/area
      }
    }
    if(hit<0)return false
    const a=12*hit
    const ex=data[a+3]-data[a],ey=data[a+4]-data[a+1],ez=data[a+5]-data[a+2]
    const fx=data[a+6]-data[a],fy=data[a+7]-data[a+1],fz=data[a+8]-data[a+2]
    const nx=ey*fz-ez*fy,ny=ez*fx-ex*fz,nz=ex*fy-ey*fx
    const inv=(nx*dx+ny*dy+nz*dz>0?-1:1)/Math.sqrt(nx*nx+ny*ny+nz*nz)
    out.x=nx*inv;out.y=ny*inv;out.z=nz*inv
    out.sx=out.x;out.sy=out.y;out.sz=out.z
    if(normals){
      const n=9*hit,left=1-along-across
      const x=normals[n]*left+normals[n+3]*along+normals[n+6]*across
      const y=normals[n+1]*left+normals[n+4]*along+normals[n+7]*across
      const z=normals[n+2]*left+normals[n+5]*along+normals[n+8]*across
      const length=Math.hypot(x,y,z),facing=x*out.x+y*out.y+z*out.z
      if(length>1e-8&&Number.isFinite(length)&&Math.abs(facing)>.05*length){
        const scale=(facing<0?-1:1)/length
        out.sx=x*scale;out.sy=y*scale;out.sz=z*scale
      }
    }
    out.t=limit;out.material=materials[hit];out.triangle=hit
    if(strip&&out.material===0){
      const face=strip[hit]
      out.stripU=face&1?1-across:along
      out.stripV=(face>>>1)+(face&1?along+across:across)
    }
    if(palettes){
      const palette=palettes[out.material]
      out.painted=!!palette
      if(palette){
        const {indices,colors}=palette,i=painted[hit]
        const a=3*(indices?indices[i]:i),b=3*(indices?indices[i+1]:i+1),c=3*(indices?indices[i+2]:i+2)
        const left=1-along-across
        out.red=left*colors[a]+along*colors[b]+across*colors[c]
        out.green=left*colors[a+1]+along*colors[b+1]+across*colors[c+1]
        out.blue=left*colors[a+2]+along*colors[b+2]+across*colors[c+2]
      }
    }
    return true
  }
  return {count,trace,refitted,box:count?bounds.slice(0,6):null}
}
