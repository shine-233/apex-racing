# 911 GT3 RS 驾驶位饰件

适用于 APEX 的 992 代 911 GT3 RS，车辆编号 33。模型服务于驾驶位相机。车库里的 `gt3Cabin` 使用单独的仪表台、方向盘和座椅坐标，不能直接套用这份驾驶位模型。

## 生成

在 `work` 目录运行以下命令。脚本将 `--` 后的第一个参数作为输出路径，省略时在当前目录生成 `gt3rs-cockpit.glb`。

```powershell
blender --background --factory-startup --python cockpit-blender.py -- gt3rs-cockpit.glb
```

安装了官方 `bpy` 模块的 Python 环境也可运行 `python cockpit-blender.py -- gt3rs-cockpit.glb`。每次从新场景生成可确保节点名称一致。脚本通过截面放样、旋转曲面和曲线扫掠绘制几何体，导出选中的饰件和六种 PBR 材质。GLB 不含外部图像、字体、相机、灯具或动画。

## Three.js 挂载

将 GLB 场景按原始变换挂在 `cabin.root` 下。将 `RS992WheelTrim` 移至现有 `steering-wheel` 下，再把这个子组的局部位置、旋转归零，缩放恢复为 1。这样转向机构只驱动一套方向盘。独立打开 GLB 时，轮上饰件已按直行位置显示。

脚本里的截面坐标按毫米输入，向右、向上、朝驾驶员分别为正。导出时将顶点转换为米，以 glTF 的 Y 轴朝上。驾驶位以默认驾驶员眼点为原点。座椅微调和车身动态由游戏负责。

| 游戏中的基准 | 位置，单位为米 | 原有旋转或缩放 | 新模型负责的部分 |
|---|---|---|---|
| 圈速计 | (0.399, −0.043, −0.647) | 绕 Y 轴 −0.19 弧度 | 弧形罩檐、侧托、抛光镶圈和轴心边缘 |
| 中控 | (0.386, −0.159, −0.545) | 绕 Y 轴 −0.196 弧度 | 顶部双格栅、五键饰面、两枚旋钮包边、风口拨片 |
| 仪表 | (0, −0.150, −0.591) | 无 | 副屏侧壁、下缘饰条和表针轴帽边缘 |
| 左门拉带 | (−0.440, −0.219, −0.455) | 绕 Y 轴 0.57 弧度 | 锁键、双排缝线、下方打孔织物饰片 |
| 挡杆 | (0.332, −0.329, −0.404) | 绕 X 轴 0.35 弧度 | 顶盖、底座缝线和空调拨键 |
| 方向盘 | (0, −0.207, −0.447) | 缩放 0.918 | 中心盖压边、辐条按键框、滚轮和四枚旋钮的滚花 |

游戏继续绘制圈速计表盘、秒针、转速表、换挡灯、PCM 显示内容、拨片、方向盘轮缘、DRS 按钮及其状态灯。新增锁键、空调拨键与小图标仅供展示。低机位或座椅后移时更容易看到挡杆和空调区域。

## 设计依据

[保时捷 2022 年 911 GT3 RS 首发资料](https://newsroom.porsche.com/en/2022/products/porsche-911-gt3-rs-world-premiere-29177.html)说明了方向盘上的四个旋钮、DRS 按键、两块七英寸副屏和中央机械转速表，以及黑色皮革、Race-Tex 与碳纤维的材质搭配。文中原厂照片用于观察实车布局。

- [驾驶舱正视照片](https://newsroom.porsche.com/.imaging/mte/porsche-templating-theme/teaser_720x406x2/dam/pnr/2022/Products/911-GT3-RS-Premiere/Interieur/_AKOS7823_edit_V02_highres.jpeg/jcr:content/_AKOS7823_edit_V02_highres.jpeg)展示计时器罩、两侧格栅、中控拨键及方向盘辐条的轮廓。
- [仪表特写](https://newsroom.porsche.com/.imaging/mte/porsche-templating-theme/teaser_720x406x2/dam/pnr/2022/Products/911-GT3-RS-Premiere/Interieur/FIS_highres.jpeg/jcr:content/FIS_highres.jpeg)展示中央指针轴帽、仪表罩内凹侧壁与表框过渡。
- [换挡杆与空调区](https://newsroom.porsche.com/.imaging/mte/porsche-templating-theme/teaser_720x406x2/dam/pnr/2022/Products/911-GT3-RS-Premiere/Interieur/Gearshift_highres.jpeg/jcr:content/Gearshift_highres.jpeg)展示挡杆顶盖、双排缝线、空调拨键和出风口金属饰边。
- [左门拉带特写](https://newsroom.porsche.com/.imaging/mte/porsche-templating-theme/teaser_720x406x2/dam/pnr/2022/Products/911-GT3-RS-Premiere/Interieur/Tu__ro__ffner_highres.jpeg/jcr:content/Tu__ro__ffner_highres.jpeg)展示红色拉带旁的锁键和包覆边缘的缝线。

结构依据照片目测，并按游戏已有安装点适配。尺寸、孔距、刻纹、键面图案和材质参数均为绘制估值，未经实车扫描标定。原厂照片仅作构造参考，没有写入模型。

## 992 离线与高清交接

车辆 33、60 和 61 可在已有座舱内切换高清饰件。网页用的 Blender 导出会合并同材质的部件，单个网格可能同时包含中控和点火开关。安装时，游戏在各自的局部坐标系内取样顶点，分别确认五键面板、左右旋钮、中央风口、挡杆顶盖、底座缝线、空调、点火开关、两个滚轮和 RS 的 DRS 护框。只有所有指定区域都找到对应顶点，才隐藏这组离线饰件。取样位置按现有 Blender 脚本估算，重做模型或改变安装点后需要同步调整。该方法不能保证任意残缺网格都有完整表面。

画质降低或卸载模型时，原先可见的离线件恢复显示。中控屏、双闪标识、风口中间三片叶片、挡杆颈与防尘套、DRS 按钮和指示灯始终由游戏维护。加载后的切换只更新可见性，不重复遍历顶点。

统一检查时可运行 node --test pdk-trim-check.mjs。实际模型用例读取 dist/hd 下的未压缩 GLB，缺少对应输出时跳过。合成模型用例无需发布高清包。
取样会跳过隐藏节点、隐藏材质组和绘制范围以外的三角形。已合并的网格只读取一次有效顶点，再按局部边界筛选。

### 方向盘旋钮

33 号车保留 PASM、PTV+、MODE 和 ESC TC，60 和 61 号车保留单个 MODE。离线版增加 34 齿滚花、内外压圈、11 个刻度和加减标记。高清版只在外框、握环和按钮边缘均有相应顶点时替换各自的离线外圈。原有文字贴片和中心按钮随方向盘运动，刻度仅供展示。尺寸以驾驶位模型为准，未实测。独立几何用例位于 pdk-console-check.mjs。

轮上静态饰件按原材质合批，滚轮、护框与旋钮的机械支撑和文字保持分离。首次加载缺件的高清包时，游戏把仍需显示的离线三角形放到索引前段。后续画质切换只调整可见性或绘制范围。若所有相关饰件均有高清替代，整批隐藏。WebGL 2 和 WebGPU 使用相同的 Three.js 几何与材质。
