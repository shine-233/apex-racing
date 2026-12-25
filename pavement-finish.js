// Both backends shade the same mip-filtered samples. Use the long-scale
// polish and the local porosity to vary reflection width without a new
// texture fetch. The water layer replaces this response under deep pools.
export function pavementWearShader(wet,native){
  const letVar=native?'let':'float',v2=native?'vec2f':'vec2'
  const signature=native?
    'fn pavementWear(line:vec2f,tone:f32,age:f32,rubber:f32,margin:f32)->vec2f':
    'vec2 pavementWear(vec2 line,float tone,float age,float rubber,float margin)'
  return `${signature}{
    ${letVar} mineral=clamp(4.6*tone,-.28,.27);
    ${letVar} weather=clamp(age,-.17,.16);
    ${letVar} outside=smoothstep(.96,3.17,abs(line.x));
    ${letVar} swept=(1.-outside)*(.17+.58*line.y);
    ${letVar} compact=max(swept,rubber);
    ${letVar} exposed=1.-.72*compact;
    // As a pixel spans more of a tyre width, let the low-frequency
    // mineral and load gradients take over from isolated rubber crumbs.
    ${letVar} distanceFade=smoothstep(.028,.21,fwidth(line.x));
    ${letVar} loose=outside*line.y*(1.-distanceFade)*(1.-smoothstep(-.28,-.172,mineral));
    ${letVar} shade=exposed*((.59+.16*distanceFade)*weather+.16*mineral-.31*loose)
      -(.076+.026*distanceFade)*compact;
    ${letVar} rough=${wet?'clamp(.095*weather-.028*mineral-.021*compact,-.022,.023)':
      'clamp(.19*weather-.029*mineral-.043*compact+.024*loose,-.062,.042)'};
    return (1.-margin)*${v2}(shade,rough);
  }`
}

export function pavementWearGLSL(wet){
  return {
    header:pavementWearShader(wet,false),
    color:`vec2 trackWear=pavementWear(wheelPath,grainTone,age,deposit,edgeDust);
      diffuseColor.rgb*=1.+trackWear.x;`,
    roughness:`roughnessFactor+=trackWear.y${wet?'*(1.-standingWater)':''};`
  }
}
