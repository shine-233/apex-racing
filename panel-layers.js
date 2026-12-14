import {gt3Carbon,clamp,mix} from './gt3-profile.js'

export const nismoDoor=[-.726,-.802,-.789,.014]
export const nismoSill=.244

function nismoCarbon(lateral,height,depth){
  if(depth<-1.05||depth>2.09)return 1
  if(depth>1.8&&height<.69)return 1
  if(depth>1.74&&height>.77&&lateral<.47)return 1
  if(lateral>.75&&height<nismoSill&&depth<1.01)return 1
  if(lateral<.72||height>.92)return 0
  const ratio=clamp((height-nismoSill)/(.805-nismoSill))
  const seam=mix(nismoDoor[0],nismoDoor[1],ratio)+nismoDoor[3]*Math.sin(ratio*Math.PI)
  return clamp(.5+(seam-depth)/.18)
}

export function carbonWeight(id,lateral,height,depth){
  if(id===36)return nismoCarbon(lateral,height,depth)
  if(id===33||id===60||id===61)return gt3Carbon(lateral,height,depth,id===33)
  return 0
}
