import {Color} from 'three'
import {generator} from './materials.js'

// Shape and colour at the grass scale. A tuft is scaled independently in
// height and spread by the verge planter. Widths are half the full blade.
const forms={
  awn:   {width:.008,reach:.18,leaf:0xc6b969,grain:0xd1aa62,bristle:.15},
  sedge: {width:.015,reach:.14,leaf:0x90b257,grain:0x947348,bristle:.046},
  heath: {width:.009,reach:.12,leaf:0x9daa63,grain:0xbda180,bristle:.082},
  clover:{width:.012,reach:.15,leaf:0xa6ba60,grain:0xb5b366,bristle:.09}
}

// All vertices use the blade swatch, so stalk, grain and awns share the
// same wind field in both renderers. Only the closest index set uses them.
export function meadowDetail(point,indices,form,variant,flowers){
  const random=generator(1511+variant*2939+(flowers?3581:0))
  const {width,reach,leaf,grain,bristle}=forms[form]
  const foot=new Color(0x54622c),blade=new Color(leaf),head=new Color(grain)
  const phase=variant*1.36+random()*Math.PI
  // Three folded leaves and four bent blades. The lighter ridge follows
  // the fold and the outer edges taper to a single, slightly twisted tip.
  for(let i=0;i<7;i++){
    const angle=phase+i*2.4+.67*random(),x=Math.cos(angle),z=Math.sin(angle)
    const radius=.05+.19*random(),h=.39+.55*random(),lean=reach*(.6+.55*random())
    const w=width*(.8+.49*random()),twist=(random()-.5)*.07
    const at=(distance,y,side)=>[x*(radius+distance)-z*side,y,z*(radius+distance)+x*side]
    const light=blade.clone().multiplyScalar(.72+.37*random())
    const start=point(at(0,-.06,-w),foot)
    point(at(0,-.06,w),foot)
    point(at(lean*.29,h*.68,-w*.77),light.clone().multiplyScalar(.69))
    point(at(lean*.29,h*.68,w*.77),light)
    point(at(lean,h,twist),light.clone().multiplyScalar(1.18))
    if(i<3){
      point(at(lean*.29-w*.51,h*.68+.017,0),light.multiplyScalar(1.25))
      indices.push(start,start+1,start+5,start,start+5,start+2,start+5,start+1,start+3,
        start+2,start+5,start+4,start+5,start+3,start+4)
    }else indices.push(start,start+1,start+2,start+2,start+1,start+3,start+2,start+3,start+4)
  }

  for(let stem=0;stem<2;stem++){
    const low=stem===1&&(form==='clover'||flowers)
    const angle=phase+stem*2.17,x=Math.cos(angle),z=Math.sin(angle)
    const radius=.067+random()*.12,lean=low?.077:.026+random()*.06
    const h=low?.31:1.01+random()*.18-stem*.16
    const at=(t,side)=>[x*(radius+lean*t)-z*side,h*t,z*(radius+lean*t)+x*side]
    const start=point(at(-.05,-.0056),foot)
    point(at(-.05,.0056),foot)
    point(at(.81,-.0038),blade)
    point(at(.81,.0038),blade)
    indices.push(start,start+1,start+2,start+2,start+1,start+3)
    // A low triplet of spreading leaflets beneath the taller stems.
    if(low){
      const [u,y,v]=at(.81,0)
      for(let i=0;i<3;i++){
        const a=angle+i*Math.PI*2/3,dx=Math.cos(a),dz=Math.sin(a)
        const base=point([u,y,v],foot)
        point([u+dx*.026-dz*.022,y+.043,v+dz*.026+dx*.022],blade)
        point([u+dx*.026+dz*.022,y+.047,v+dz*.026-dx*.022],blade.clone().multiplyScalar(.78))
        point([u+dx*.045,y+.026,v+dz*.045],blade)
        indices.push(base,base+1,base+3,base,base+3,base+2)
      }
      continue
    }
    const bright=head.clone().multiplyScalar(1.34),span=form==='sedge'?.015:.01
    const axis=point(at(.81,0),blade)
    point(at(.91,-span),head)
    point(at(.91,span),bright)
    point(at(1,0),bright)
    indices.push(axis,axis+1,axis+2,axis+2,axis+1,axis+3)
    for(let i=0;i<4;i++){
      const side=i%2?1:-1,t=.815+.038*i
      const base=point(at(t,0),head)
      point(at(t+.055,side*.012),head)
      point(at(t+.05+bristle,side*(.012+bristle*.12)),bright)
      indices.push(base,base+1,base+2)
    }
  }
}

// Pine duff shares the opaque swatch with the broad litter. Paired needles
// radiate from the sheath, following the same verge triangle as the leaves.
export function needleLitter(point,indices,random,center,angle){
  const baseColor=new Color(0x715238),tipColor=new Color(0xb79652)
  for(let pair=0;pair<2;pair++){
    const a=angle+1.73*pair,length=.052+random()*.047
    const x=center.x+.04*pair,z=center.z-.03*pair
    for(const side of [-1,1]){
      const dx=Math.cos(a+side*.15),dz=Math.sin(a+side*.15)
      const base=point([x,.002,z],baseColor)
      point([x-dz*.004,.003,z+dx*.004],baseColor)
      point([x+dx*length,.006+pair*.003,z+dz*length],tipColor)
      indices.push(base,base+1,base+2)
    }
  }
}
