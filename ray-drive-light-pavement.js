// Serialized into the existing drive worker. Samples live at fixed lap
// stations rather than on a quad attached to the vehicle. This lets moving
// cameras reuse converged stations and never drag a dark patch down the road.
export function pavementIntegrator(){
  let history,current,previous,iteration=0,transport,priorTransport
  const corners=new Float64Array(12),normal=new Float64Array(6),ray=new Float64Array(9),sums=new Float64Array(15)
  const tau=Math.PI*2
  function store(index,x,y,z,m){
    if(m){
      x-=m[12];y-=m[13];z-=m[14]
      corners[index]=x*m[0]+y*m[1]+z*m[2]
      corners[index+1]=x*m[4]+y*m[5]+z*m[6]
      corners[index+2]=x*m[8]+y*m[9]+z*m[10]
    }else{
      corners[index]=x;corners[index+1]=y;corners[index+2]=z
    }
  }
  function triangle(n,a,b,c){
    const ex=corners[b]-corners[a],ey=corners[b+1]-corners[a+1],ez=corners[b+2]-corners[a+2]
    const fx=corners[c]-corners[a],fy=corners[c+1]-corners[a+1],fz=corners[c+2]-corners[a+2]
    const x=ey*fz-ez*fy,y=ez*fx-ex*fz,z=ex*fy-ey*fx,scale=(y<0?-1:1)/(Math.sqrt(x*x+y*y+z*z)||1)
    normal[n]=x*scale;normal[n+1]=y*scale;normal[n+2]=z*scale
  }
  return function integrate(window,vertices,basis,reset,random,evaluate,lighting){
    const {columns,rows,samples,period,phase,step,pitch,start}=window
    const cells=columns*rows,output=new Uint8Array(4*cells)
    if(!current||current.length!==cells*6){
      current=new Float32Array(cells*6);history=new Float32Array(cells*6)
      transport=new Float32Array(cells*15);priorTransport=new Float32Array(cells*15)
      previous=null
    }
    if(reset){previous=null;iteration=0}
    const delta=phase-(previous?.phase??phase)
    const scroll=previous?.period===period?delta-period*Math.round(delta/period):rows
    let reused=0,casts=0,hits=0
    for(let row=0;row<rows;row++){
      const station=phase+row-(rows-1)*.5,offset=(row-(rows-1)*.5)*pitch+start
      const quad=Math.floor(offset/step),v=offset/step-quad,base=quad*18
      if(base<0||base+17>=vertices.length){current.fill(0,row*columns*6,(row+1)*columns*6);continue}
      // Use the very same six vertices, diagonal and banking as driveRoadPatch.
      for(let i=0;i<4;i++){
        const j=base+(i===3?12:i*3)
        store(i*3,vertices[j],vertices[j+1],vertices[j+2],basis)
      }
      triangle(0,0,3,6);triangle(3,9,6,3)
      for(let column=0;column<columns;column++){
        const cell=row*columns+column,k=cell*6,last=k+scroll*columns*6
        const dest=cell*15,prev=dest+scroll*columns*15
        const age=last>=0&&last<history.length?history[last+5]:0
        const key=Math.imul((station%period+period)%period,0x27d4eb2d)^Math.imul(column+1,0x85ebca77)
        // Once a station converges, rotate a checkerboard of refreshes.
        // Freshly exposed rows always receive the full number of samples.
        if(age>=4&&((station+column+iteration)&(age>=7?3:1))){
          for(let j=3;j<6;j++)current[k+j]=history[last+j]
          for(let j=0;j<15;j++)transport[dest+j]=priorTransport[prev+j]
          reused++;continue
        }
        const u=column/(columns-1),flipped=u+v>1
        const i=flipped?9:0,j=flipped?6:3,l=flipped?3:6,n=flipped?3:0
        const a=flipped?1-u:u,b=flipped?1-v:v,c=1-a-b
        const nx=normal[n],ny=normal[n+1],nz=normal[n+2]
        const x=c*corners[i]+a*corners[j]+b*corners[l]+.036*nx
        const y=c*corners[i+1]+a*corners[j+1]+b*corners[l+1]+.036*ny
        const z=c*corners[i+2]+a*corners[j+2]+b*corners[l+2]+.036*nz
        // Orthonormal basis about the interpolated strip's geometric normal.
        const sign=ny<0?-1:1,inv=-1/(sign+ny),cross=nx*nz*inv
        const turn=tau*((random(key)+iteration*.5698402909980532)%1)
        const radial=(random(key^0x6d2b79f5)+iteration*.7548776662466927)%1
        sums.fill(0)
        let coverage=0,near=0
        for(let s=0;s<samples;s++){
          const f=(s+radial)/samples,r=Math.sqrt(f),w=Math.sqrt(1-f)
          const angle=turn+2.39996322973*s,h=r*Math.cos(angle),p=r*Math.sin(angle)
          const dx=h*(1+sign*nx*nx*inv)+p*cross+w*nx
          const dy=-sign*nx*h-nz*p+w*ny
          const dz=h*sign*cross+p*(sign+nz*nz*inv)+w*nz
          casts++
          const amount=evaluate(x,y,z,dx,dy,dz,ray)
          if(!amount)continue
          hits++;coverage+=amount;near+=amount/(1+ray[3])
          // Store throughput for each independent light component. A cloud
          // changes the sun and sky now, without retracing static geometry
          // or waiting for a bright history to decay under a dark sky.
          for(let c=0,j=4;c<15;c+=3,j++){
            const scale=amount*ray[j]
            sums[c]+=scale*ray[0];sums[c+1]+=scale*ray[1];sums[c+2]+=scale*ray[2]
          }
        }
        const keep=age/(age+1),weight=(1-keep)/samples
        for(let j=0;j<15;j++)transport[dest+j]=weight*sums[j]+(age?keep*priorTransport[prev+j]:0)
        current[k+3]=coverage*weight+(age?keep*history[last+3]:0)
        current[k+4]=near*weight+(age?keep*history[last+4]:0)
        current[k+5]=Math.min(7,age+1)
        if(age)reused++
      }
    }
    for(let cell=0;cell<cells;cell++){
      if(!current[cell*6+5])continue
      for(let c=0;c<3;c++){
        const k=15*cell+c
        current[6*cell+c]=transport[k]*lighting[c]+transport[k+3]*lighting[c+3]+transport[k+6]*lighting[c+6]+
          transport[k+9]*lighting[c+9]+transport[k+12]*lighting[c+12]
      }
    }
    // Blur only the display copy. Repeated filtering of history would let
    // colour leak through a barrier and slowly erase a short bridge shadow.
    for(let i=0;i<cells;i++){
      const k=6*i,row=Math.floor(i/columns),col=i%columns
      const center=.85+.19*current[k+5]
      let red=current[k]*center,green=current[k+1]*center,blue=current[k+2]*center,alpha=current[k+3]*center,total=center
      for(let v=Math.max(-1,-row);v<=Math.min(1,rows-1-row);v++)for(let u=Math.max(-1,-col);u<=Math.min(1,columns-1-col);u++){
        if(!(u||v))continue
        const j=k+6*(v*columns+u)
        if(!current[j+5])continue
        const area=current[k+3]-current[j+3],depth=current[k+4]-current[j+4]
        const weight=(u&&v?.28:.58)/(1+5*area*area+24*depth*depth)
        total+=weight;red+=weight*current[j];green+=weight*current[j+1];blue+=weight*current[j+2];alpha+=weight*current[j+3]
      }
      const scale=255/total
      output[i*4]=Math.min(255,Math.round(red*scale))
      output[i*4+1]=Math.min(255,Math.round(green*scale))
      output[i*4+2]=Math.min(255,Math.round(blue*scale))
      output[i*4+3]=Math.min(255,Math.round(alpha*scale))
    }
    const scratch=history;history=current;current=scratch
    const prior=priorTransport;priorTransport=transport;transport=prior
    previous=window;iteration++
    return {output,casts,hits,reused}
  }
}
