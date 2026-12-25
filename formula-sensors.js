import * as T from 'three'

// Keep the original centreline mounting stations and nose profile. Small
// fittings and the probe bore use estimated dimensions in metres.
export function formulaSensors(body,{black,carbon,titanium},monocoque){
  function place(name,geometry,material,point){
    const mesh=new T.Mesh(geometry,material)
    mesh.name=name;mesh.position.copy(point);body.add(mesh)
    return mesh
  }
  function axial(name,material,from,to,section,segments=16){
    const axis=to.clone().sub(from),length=axis.length()
    const profile=section.map(([s,r])=>new T.Vector2(r,s*length))
    const geometry=new T.LatheGeometry(profile,segments)
    const mesh=place(name,geometry,material,from)
    mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize())
  }
  function mount(z,name){
    let lo=0,hi=1
    for(let i=0;i<18;i++){
      const mid=(lo+hi)*.5
      if(monocoque(.25,mid)[2]<z)lo=mid
      else hi=mid
    }
    const up=monocoque(.25,(hi+lo)*.5)[1]
    const base=new T.Vector3(0,up-.006,z),tip=new T.Vector3(0,up+.008,z)
    axial(name+'-mount',carbon,base,tip,[[0,.012],[.5,.012],[.66,.010],[.88,.007],[1,.005],[1,0]])
    axial(name+'-collar',titanium,base,tip,[[.7,.0097],[.8,.0084],[.8,.006]])
    return new T.Vector3(0,up+.005,z)
  }
  const support=mount(-1.066,'pitot'),rear=new T.Vector3(0,.724,-1.043)
  const inlet=new T.Vector3(0,.714,-1.088)
  axial('pitot-mast',black,support,rear,[[0,.0042],[.08,.0042],[.16,.003],[.86,.003],[.99,.0038],[1,0]])
  // Starting on the intake lip, return along the inner wall. The dark
  // recessed face sits four millimetres downstream of the metal rim.
  axial('pitot-tube',titanium,inlet,rear,[[.09,.0021],[0,.0021],[0,.0031],[.035,.0036],
    [.4,.0036],[.43,.0041],[.79,.0041],[.82,.0048],[.95,.0048],[1,.0037],[1.04,0]],24)
  axial('pitot-cavity',black,inlet,rear,[[.09,0],[.09,.0022],[.10,.0022]])
  const antenna=mount(-1.346,'antenna'),cap=new T.Vector3(0,.627,-1.333)
  axial('antenna-whip',black,antenna,cap,[[0,.004],[.1,.004],[.18,.0028],[.94,.00145],[.98,.00145],[1,0]],12)
}
