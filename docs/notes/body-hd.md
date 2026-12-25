# 911 GT3 RS 车尾高清部件

在本目录用带 glTF 导出器的 Blender 运行下列命令。也可以在已安装 `bpy` 的 Python 环境中运行第二条，二选一。目标文件名可改。

```powershell
blender --background --factory-startup --python body-blender.py -- gt3-rs-rear.glb
python body-blender.py gt3-rs-rear.glb
```

资产只适配 `catalog.js` 中的 33 号 992 GT3 RS。导出脚本把原车坐标 `(east, height, depth)` 映射到 Blender 的 `(east, -depth, height)`，导出 glTF 时再转回 Y 轴向上。单位为米，车尾沿 +Z。GT3 Touring 和 GT3 PDK 的车宽、车高和翼座不同，不能直接共用。

把各个 Mesh 直接挂在 `vehicle(...).body` 下，保留单位变换。八种不透明材质各自合批，几何顶点已经在车身局部坐标中。材质带 `extras.panelFollower`。若加载器忽略 glTF 扩展属性，接入时设置 `material.userData.panelFollower = true`。`crumple.js` 在首次受损时缓存车身直系子网格。加载时如果已受损，应让接入层更新车损缓存或等到车辆复位再挂接。导出模型没有绑定活动尾翼、车门、车轮或灯光控制器，原有灯带继续处理刹车和破损。

安装面来自 `gt3.js` 的后保险杠、尾灯、底板、后窗和后盖曲面，以及 `gt3-profile.js` 的车身断面。后舱网按 `coachkit.js` 中每米 93 个周期的蜂窝纹路定位，只在左右导风片之间留下可见的六边形孔壁。双排气管保留原车管口和热变色内壁，新增底部内环、外隔热套和上遮板。车牌框、倒车摄像头、右侧牵引孔盖、反光片上缘、扩散器窄槽与加强筋、贯穿灯反射件和高位刹车灯座均为附加几何。

造型参考保时捷在 2022 年 8 月 17 日发布的 [911 GT3 RS 新闻图册](https://newsroom.porsche.com/en/2022/products/porsche-911-gt3-rs-world-premiere-29177.html)，主要对照 [正后方](https://newsroom.porsche.com/.imaging/mte/porsche-templating-theme/teaser_720x406x2/dam/pnr/2022/Products/911-GT3-RS-Premiere/Studio/direct_back_highres.jpeg/jcr:content/direct_back_highres.jpeg)、[后侧方](https://newsroom.porsche.com/.imaging/mte/porsche-templating-theme/teaser_720x406x2/dam/pnr/2022/Products/911-GT3-RS-Premiere/Studio/3-4tel_Heck_V3_1707-2_highres.jpeg/jcr:content/3-4tel_Heck_V3_1707-2_highres.jpeg)与[排气特写](https://newsroom.porsche.com/.imaging/mte/porsche-templating-theme/teaser_720x406x2/dam/pnr/2022/Products/911-GT3-RS-Premiere/Exterieur/Abgasanlage_highres.jpeg/jcr:content/Abgasanlage_highres.jpeg)。细节尺寸、灯腔分片、网孔数量和紧固件位置按游戏现有外形拟合。导出文件仅包含程序生成的几何与材质，无外部图片、字体、网格或纹理依赖。

## 资产交付约束补充

### 细节等级

- L0 比赛运行模型保留轮胎轮廓、车身主要曲率、灯组轮廓、玻璃边界和可动部件接口。此级别必须满足驾驶视角、碰撞代理和车辆姿态更新的实时预算。
- L1 近景模型增加面板分缝、格栅内壁、灯腔、紧固件、座舱开关与可见材质层。细节不应改变物理碰撞体或车辆配置尺寸。
- L2 远景模型合并小部件并简化透明结构，保留可识别轮廓和主要反射区域。各级使用同一原点、轴距基准和轮心位置，避免切换时跳动。

### 坐标与尺寸基准

建模前冻结车辆长度、轮距、轴距、轮胎半径、座椅眼点、方向盘中心及可动翼面的铰点。单位使用米，车辆纵向沿项目约定的车头方向，轮心落在悬架硬点坐标。Blender 导出 glTF 后核对包围盒、轮心和地面接触高度，并记录转换后的坐标约定。外形尺寸依据公开资料或照片推算时标注估算项，不把程序自检结果写成实车测量精度。

### 材质与运行时状态

车漆底色、金属颗粒、清漆、玻璃、橡胶和碳纤维作为可独立调整的材质参数。雨水、水膜、灰尘、橡胶残留与碰撞磨损由运行时状态驱动，静态 GLB 不预烘焙当前比赛状态。灯具发光、车门和翼面动画继续交由游戏控制器驱动，高清模型不得覆盖现有物理或损伤接口。

### 资源一致性

离线版与在线高清资源使用同一套车型配置和生成脚本。生成过程应固定随机种子、显式记录 Blender 版本和导出参数，并验证文件只引用随包提供的资源。参考图片用于估算轮廓和部件位置，网格、纹理与标识只在来源许可允许时纳入分发。
