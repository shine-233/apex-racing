import {Vector3} from 'three'

const right=new Vector3(),up=new Vector3()

export function positionSun(scene,x,y,z,photo=false){
  const {sun,sunOffset}=scene.userData
  if(!sun||!sunOffset)return
  const {shadow,target}=sun
  const {camera,mapSize}=shadow
  const zoom=photo?3:1
  if(camera.zoom!==zoom){
    camera.zoom=zoom
    camera.updateProjectionMatrix()
    shadow.normalBias=.026/zoom
    shadow.bias=-.00025/zoom
  }
  right.crossVectors(camera.up,sunOffset).normalize()
  up.crossVectors(sunOffset,right).normalize()
  const width=(camera.right-camera.left)/(mapSize.x*zoom)
  const height=(camera.top-camera.bottom)/(mapSize.y*zoom)
  const focus=target.position.set(x,y,z)
  const across=focus.dot(right),vertical=focus.dot(up)
  focus.addScaledVector(right,Math.round(across/width)*width-across)
  focus.addScaledVector(up,Math.round(vertical/height)*height-vertical)
  sun.position.copy(focus).add(sunOffset)
  target.updateMatrixWorld()
}
