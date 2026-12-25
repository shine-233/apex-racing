// Rear displays, mirror drops and body probes read RGB only. Use the
// same linear HDR format so one scene pipeline serves every capture.
// Keep Three's HalfFloatType as the fallback, including on device loss.
export function radianceFormat(renderer){
  return renderer?.backend?.device?.features?.has('rg11b10ufloat-renderable')?'rg11b10ufloat':null
}
export function rgbRadiance(renderer,target){
  target.texture.internalFormat=radianceFormat(renderer)
  return target
}
