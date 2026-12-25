'use strict';
module.exports=({core,node})=>{
  for(const [prefix,layout,use] of [
    ['Int8','8 位有符号整数','以较少字节保存正负方向标记，按需启用归一化'],
    ['Uint8','8 位无符号整数','以归一化的 0 到 255 保存车漆顶点颜色'],
    ['Uint8Clamped','自动将越界写入限制到 0 至 255 的无符号字节','从画布像素转换标牌颜色，避免溢出回绕'],
    ['Int16','16 位有符号整数','压缩路面法线和带正负号的高程差'],
    ['Uint16','16 位无符号整数','索引值不超过 65535 的赛道分块可节约索引内存，留意保留的重启索引'],
    ['Int32','32 位有符号整数','传递包含负数哨兵值的分区属性，按需指定整数 GPU 类型'],
    ['Uint32','32 位无符号整数','用于大型赛道网格中超过 16 位范围的顶点索引'],
    ['Float16','半精度浮点编码并以 Uint16Array 存放','节省 UV 等属性内存，批量构造时传入已编码的半精度位值'],
    ['Float32','32 位浮点数','直接提供道路位置、法线、切线和纹理坐标']
  ]) core('几何与缓冲',prefix+'BufferAttribute','以'+layout+'表示各个几何属性分量',use);
  for(const [n,comparison,depth,stencil,shadow] of [
    ['Never','永不通过','阻止片元通过以调试深度失败操作','强制执行模板测试失败分支','在比较采样调试中固定返回失败'],
    ['Always','总是通过','允许仪表层覆盖前景，另行决定是否写入深度','无条件写入赛车剪影或镜面遮罩','测试忽略遮挡时的阴影采样结果'],
    ['Less','严格小于','只让更靠近相机的片元覆盖已有画面','在模板层数高于参考值时叠画','以严格前后关系判断可见性，留意同面误差'],
    ['LessEqual','小于或等于','常规场景深度测试，可通过同一深度的片元','绘制模板值达到阈值的区域','常规阴影中允许参考点落在记录的表面上'],
    ['Equal','等于','在深度预处理后只着色同一表面','只在指定编号的仪表区域内绘制','检测匹配深度层，浮点精度可能导致漏选'],
    ['GreaterEqual','大于或等于','选择同深度或更远的片元，可配合反向深度约定','限制绘制到模板值不超过参考值的区域','适合使用相反深度顺序的比较方案'],
    ['Greater','严格大于','选择被近处物体挡住的车身部分做透视轮廓','只在模板值低于阈值的区域绘制','找出参考点落在记录表面之后的区域'],
    ['NotEqual','不等于','跳过已有深度完全相同的片元','排除指定编号的驾驶舱遮挡区','突出深度不一致的区域，注意深度量化误差']
  ]) {
    const constant=['Never','Always'].includes(n);
    core('深度测试',n+'Depth',constant?'启用深度测试时，片元'+comparison:'当片元深度'+comparison+'缓冲深度时通过',depth);
    core('模板测试',n+'StencilFunc',constant?'模板测试'+comparison:'当经掩码处理的参考值'+comparison+'模板缓冲值时通过',stencil);
    core('深度纹理比较',n+'Compare',constant?'让深度纹理的比较采样'+comparison:'深度纹理采样时，参考深度'+comparison+'纹理深度即通过',shadow);
  }
  for(const [key,meaning,use] of [
    ['SrcColor','当前源颜色','使车灯颜色影响每个通道的叠加强度'],['DstColor','已有目标颜色','按路面原色调制阴影或贴花'],
    ['SrcAlpha','源透明通道值','用烟尘透明度控制覆盖权重'],['DstAlpha','目标透明通道值','按预先写入的赛道遮罩限制颜色'],
    ['ConstantColor','预设常量颜色','让统一的颜色参数调节车灯混合'],['ConstantAlpha','预设常量透明通道值','对整张转场图设置统一淡入权重']
  ]) {
    core('颜色混合',key+'Factor','以'+meaning+'作为颜色混合因子',use);
    core('颜色混合','OneMinus'+key+'Factor','以 1 减去'+meaning+'作为颜色混合因子',use+'，补值用于相反权重');
  }
  for(const [texel,a] of [['Nearest','每层取最近纹素'],['Linear','每层做双线性插值']]) {
    for(const [level,b] of [['Nearest','选择最接近的单个 mip 层级'],['Linear','在相邻的两个 mip 层级间插值']]) {
      const name=texel+'Mipmap'+level+'Filter';
      const use={NearestNearest:'低成本缩小像素风赛道标记，但层级切换明显',NearestLinear:'保持块状风格并柔化远近切换',LinearNearest:'纹理层内平滑，远处地面仍可能出现分层边界',LinearLinear:'三线性过滤减轻远处路面闪烁，斜视角还可启用各向异性过滤'}[texel+level];
      core('纹理坐标与滤波',name,b+'，'+a,use);
      core('纹理坐标与滤波',texel+'MipMap'+level+'Filter',name+' 的兼容拼写，'+b+'且'+a,use);
    }
  }
  for(const channels of ['RGB','RGBA']) for(const bpp of [2,4]) {
    core('块压缩格式',channels+'_PVRTC_'+bpp+'BPPV1_Format','以 PVRTC v1 的每像素 '+bpp+' 位模式压缩'+(channels==='RGB'?'无透明度图像':'带透明度图像'),(bpp===2?'适合低细节远景':'可保留更多贴图细节')+'，仅限支持 PVRTC 的设备');
  }
  for(const block of ['4x4','5x4','5x5','6x5','6x6','8x5','8x6','8x8','10x5','10x6','10x8','10x10','12x10','12x12']) {
    const [w,h]=block.split('x').map(Number), bpp=128/w/h;
    core('块压缩格式','RGBA_ASTC_'+block+'_Format','每个 128 位 ASTC 块保存 '+w+'×'+h+' 个 RGBA 纹素，约 '+Number(bpp.toFixed(2))+' 位/像素',(bpp>=5?'较适合近景车标和细密贴花':bpp>=3?'可平衡路面细节与容量':bpp>=1.6?'适合远处看台和较柔和的地形纹理':'适合低频远景，细小字符容易模糊')+'，设备需支持 ASTC');
  }
  for(const [time,mode] of [['Static','少量写入、反复使用'],['Dynamic','频繁写入、反复使用'],['Stream','一次写入、短期使用']]) for(const [kind,direction,use] of [['Draw','应用提供数据供 GPU 绘制','路面网格、顶点色或飞尘顶点'],['Read','GPU 生成数据供应用读取','离屏拾取或调试采样数据'],['Copy','由 GPU 生成并在 GPU 侧继续使用','中间几何或反馈缓冲']]) {
    core('缓冲使用提示',time+kind+'Usage','向驱动提示'+direction+'，预期'+mode,'适用于符合该更新频率的'+use+'，应在首次上传前设定');
  }
  for(const [pool,kind,use] of [
    ['vec','浮点',['UV、屏幕坐标或二维速度','车身法线、方向或三维位置','齐次位置、颜色与透明度']],
    ['ivec','有符号整数',['纹素坐标和邻像素偏移','含负位置的体素格坐标','矩形像素边界或四组有符号编码']],
    ['uvec','无符号整数',['目标尺寸或二维工作索引','三轴计算工作组编号','四个独立路段编号']],
    ['bvec','布尔',['检查横纵坐标是否越界','判断三轴是否分别越过边界','组合四车轮的独立状态判断']]
  ]) for(const length of [2,3,4]) node('数值类型',pool+length,'构造或转换为 '+length+' 分量的'+kind+'向量节点','可用于'+use[length-2]);
  for(const [n,use] of [[2,'旋转路面平面纹理坐标'],[3,'建立表面切线空间或执行法线变换'],[4,'投影车体位置或变换齐次坐标']]) node('数值类型','mat'+n,'构造或转换为 '+n+'×'+n+' 的浮点矩阵节点',use);
  for(const [suffix,d,u] of [
    ['Color','基础颜色与相应贴图贡献','为车漆混入号码贴纸'],['Opacity','不透明度及透明贴图贡献','控制前窗贴膜透光效果'],['AlphaTest','透明度裁剪阈值','去除铁丝网空隙和树叶透明背景'],
    ['Shininess','Phong 光泽指数','调整硬塑料仪表框的高光锐度'],['Emissive','自发光颜色、强度和贴图贡献','控制尾灯发光颜色，自发光不会自动照亮路面'],
    ['Specular','Phong 镜面颜色','改变简化金属表面的高光色'],['SpecularIntensity','物理材质镜面强度','调节非金属涂装的反光程度'],['SpecularColor','物理材质镜面颜色','着色轮毂装饰的反射亮斑'],['SpecularStrength','镜面强度贴图给出的权重','让磨损区域比光洁车漆更暗'],
    ['Reflectivity','环境反射率','让不同材质对周围赛场反射的贡献不同'],['RefractionRatio','环境折射比','模拟简化车窗的环境折射方向'],['Roughness','粗糙度及粗糙度贴图贡献','混合干燥和积水路面的反射清晰度'],['Metalness','金属度及金属度贴图贡献','在同一零件上区分裸露金属和喷漆'],
    ['Normal','由法线或凹凸贴图修饰的表面法线','表现胎纹与沥青颗粒'],['Clearcoat','清漆层强度','为车壳增加透明保护层高光'],['ClearcoatRoughness','清漆层粗糙度','对比抛光车漆和被砂石磨损的表面'],['ClearcoatNormal','清漆层单独使用的法线','模拟清漆的细微橘皮纹理'],
    ['Rotation','材质的旋转角','旋转精灵形式的弯道箭头'],['Sheen','柔光层颜色和强度','模拟纤维座椅边缘的柔和光泽'],['SheenRoughness','柔光层粗糙度','调整车手服装反光的宽度'],['Anisotropy','各向异性反射参数','制作拉丝金属的方向性高光'],['AnisotropyVector','由各向异性强度和旋转角形成的二维向量','控制轮毂拉丝高光方向'],
    ['Iridescence','薄膜虹彩强度','表现变色车漆'],['IridescenceIOR','虹彩薄膜折射率','调节薄膜不同角度下的干涉色'],['IridescenceThickness','虹彩薄膜厚度','根据贴图变化油膜色彩'],['Transmission','物理透射率','模拟透明灯罩和车窗'],['Thickness','透射体的厚度','区分薄车窗与厚灯罩的光程'],['IOR','介质折射率','调整挡风玻璃的折射特性'],
    ['AttenuationDistance','介质吸收的特征距离','控制有色玻璃随光程变暗的速度'],['AttenuationColor','介质吸收后的透射颜色','设置深色挡风玻璃的透射色调'],['Dispersion','折射色散强度','在近景透明零件边缘模拟细微色差'],
    ['LineScale','虚线距离缩放','让不同比例的路线维持适当虚线密度'],['LineDashSize','虚线实段长度','设置赛车引导线的可见短划'],['LineGapSize','虚线间隔','控制可见引导线之间的空隙'],['LineWidth','线条宽度','控制宽线材质的轨迹粗细'],['LineDashOffset','虚线相位偏移','使路线短划向行驶方向移动'],['PointWidth','点面片宽度','根据车速调整喷溅粒子的宽度'],
    ['LightMap','烘焙光照贴图贡献','复用维修站的静态间接照明'],['AOMap','环境遮蔽贴图贡献','加深轮拱和缝隙的间接光阴影']
  ]) {
    node('材质参数','material'+suffix,'读取当前材质的'+d,u);
    const property=({IOR:'ior',LineDashSize:'dashSize',LineGapSize:'gapSize'})[suffix]||suffix[0].toLowerCase()+suffix.slice(1);
    if(['shininess','emissive','specularColor','roughness','metalness','clearcoat','clearcoatRoughness','sheen','sheenRoughness','anisotropy','iridescence','iridescenceIOR','iridescenceThickness','transmission','thickness','ior','attenuationDistance','attenuationColor','dispersion','dashSize','gapSize','pointWidth'].includes(property)) {
      node('着色中间量',property,'节点着色流程中保存'+d.split('及')[0].split('、')[0]+'的变量','在着色阶段'+u+'，可在后续节点中继续调整');
    }
  }
  for(const [key,desc,usage] of [['normal','法线','计算轮胎与车漆的朝光程度'],['tangent','切线','确定胎面纹理的延伸方向'],['bitangent','副切线','确定胎面纹理的横向方向']]) {
    for(const [suffix,scope] of [['Geometry','原始几何体属性对应的'],['Local','模型局部空间的'],['View','观察空间的'],['World','世界空间的']]) {
      node('顶点与表面方向',key+suffix,'取得'+scope+desc+(key==='tangent'&&suffix==='Geometry'?'与切线系手性分量':''),usage+'，与其他方向运算前统一坐标系');
      if(['View','World'].includes(suffix))node('顶点与表面方向','transformed'+key[0].toUpperCase()+key.slice(1)+suffix,'取得着色阶段使用的'+scope+desc,'在材质光照中'+usage+'，保持与该空间的视线或光向量一致');
    }
  }
  for(const [prefix,who] of [['object','指定对象'],['model','当前被绘制模型']]) for(const [suffix,quantity,use] of [
    ['WorldMatrix','世界变换矩阵','把车轮局部位置换到赛道坐标'],['Position','世界坐标原点位置','将车灯光环固定在物体中心'],['Scale','世界缩放量','保持不同车模上贴花尺度一致'],['Direction','世界空间朝向','让排气尾迹沿车身指定方向伸展'],['ViewPosition','观察空间中的原点位置','使远处路牌按镜头距离渐隐']
  ]) node('相机与对象变换',prefix+suffix,'取得'+who+'的'+quantity,use);

  const classPairs = {
    AssignNode:'assign',AttributeNode:'attribute',BypassNode:'bypass',CacheNode:'cache',ContextNode:'context',ParameterNode:'parameter',PropertyNode:'property',StackNode:'stack',UniformGroupNode:'uniformGroup',UniformNode:'uniform',VaryingNode:'varying',OutputStructNode:'outputStruct',MRTNode:'mrt',
    ArrayElementNode:'element',ConvertNode:'convert',EquirectUVNode:'equirectUV',FunctionOverloadingNode:'overloadingFn',LoopNode:'Loop',MatcapUVNode:'matcapUV',MaxMipLevelNode:'maxMipLevel',RemapNode:'remapClamp',RotateNode:'rotate',SplitNode:'split',SpriteSheetUVNode:'spritesheetUV',TriplanarTexturesNode:'triplanarTextures',ReflectorNode:'reflector',RTTNode:'rtt',
    UniformArrayNode:'uniformArray',BufferAttributeNode:'bufferAttribute',BufferNode:'buffer',VertexColorNode:'vertexColor',CubeTextureNode:'cubeTexture',InstanceNode:'instance',BatchNode:'batch',MaterialReferenceNode:'materialReference',RendererReferenceNode:'rendererReference',MorphNode:'morphReference',ModelViewProjectionNode:'modelViewProjection',PointUVNode:'pointUV',ReferenceNode:'reference',SkinningNode:'skinning',StorageBufferNode:'storage',TextureNode:'texture',TextureSizeNode:'textureSize',StorageTextureNode:'storageTexture',Texture3DNode:'texture3D',UserDataNode:'userData',
    BumpMapNode:'bumpMap',ColorSpaceNode:'convertColorSpace',FrontFacingNode:'frontFacing',NormalMapNode:'normalMap',PosterizeNode:'posterize',ToneMappingNode:'toneMapping',ViewportTextureNode:'viewportTexture',ViewportSharedTextureNode:'viewportSharedTexture',ViewportDepthTextureNode:'viewportDepthTexture',RenderOutputNode:'renderOutput',PassNode:'pass',ToonOutlinePassNode:'toonOutlinePass',
    ExpressionNode:'expression',CodeNode:'code',FunctionCallNode:'call',ScriptableNode:'scriptable',ScriptableValueNode:'scriptableValue',FogNode:'fog',FogRangeNode:'rangeFog',FogExp2Node:'densityFog',RangeNode:'range',ComputeNode:'compute',LightsNode:'lights',LightingContextNode:'lightingContext',ShadowNode:'shadow',PMREMNode:'pmremTexture'
  };
  node('顶点与表面方向','bumpMap','由标量高度图及其局部导数扰动表面法线','用单通道凹凸图表现赛道沥青的小颗粒');
  node('顶点与表面方向','normalMap','将法线贴图采样值解码并转换到着色使用的法线空间','为胎纹和车漆表面添加细节，需匹配法线空间');
  return classPairs;
};
