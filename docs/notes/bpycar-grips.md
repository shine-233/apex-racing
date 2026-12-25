# 13 款赛车的高清方向盘

采样器从 cockpit.js 的实际网格读取两条握柄的 37 个断面、按键和选择旋钮中心，以及各车控制件的配色。Blender 在方向盘局部坐标生成贴合的握套、拇指支撑、缝线、手指防滑筋、碳纤维护圈和 15 瓣旋钮裙边。轮辐、中屏、拨片、按钮文字、DRS 指示环和动态灯仍由游戏提供。每车的六个材质网格位于独立的 Race编号WheelTrim 节点下。切换驾驶舱时，hd-pack.ts 将这个节点挂在 steering-wheel 下，方向、位置和缩放随原车转向轴变化。

| 编号 | 车型 |
| --- | --- |
| 1、4 | RB19、W11 |
| 8、9、10 | GR010 Hybrid、9X8、R18 e-tron |
| 15、16、17、18 | 911 GT3 R、GT3 Evo、M4 GT3、296 GT3 |
| 19、20、21、22 | Huracán GT3、GT-R GT3、Corvette Z06 GT3、Mustang GT3 |

握套一般厚约 1 mm，拇指和掌根局部加厚。防滑筋、护圈尺寸和表面纹理根据游戏内的装配空间估算，未经实车扫描。几何上保留按键指示环和旋钮指针。仅生成方向盘增强件，无座舱外壳和车身。

## 重建

使用已安装的项目依赖、带 bpy 4.5 的 Python、Edge 和 .hd-encoders 安装目录。默认优先使用 .py311/python.exe。APEX_BPY_PYTHON 和 APEX_BROWSER 可分别指定 Python 和 Chromium 可执行文件路径。下列 PowerShell 命令将新文件写入独立目录。

```powershell
node bpycar_grips.mjs hd-preview
node bpycar-grips-check.mjs hd-preview
node interior-check.cjs --resources --race-grips=hd-preview
$env:APEX_HD_SOURCE = (Resolve-Path -LiteralPath hd-preview).Path
node hd-encode.cjs
node hd-meshopt-check.mjs hd-preview
Remove-Item Env:APEX_HD_SOURCE
```

采样命令末尾可指定部分车辆编号。检查脚本要求全部 13 款，逐车检测锚点唯一性、车型错配、浮点数、正面法线、握套高度、护圈和按钮、旋钮的可视空间。若 cockpit.js 中的安装点发生变化，采样器会停止并指出变更位置。应在重新核实装配后更新锚点。扩展新车时需同步登记 hd-contract.cjs 的 wheelFamilies。

发布保留三层文件。cockpit-编号.glb 是基础 GLB，variants 内为含三种 KTX2 粗糙度图的 Meshopt 版本，variants/geometry 内为仅 Meshopt 的兼容版本。将通过检查的文件按相对路径并入 hd，采用现有发布命令更新清单。node hd-check.cjs --browser 可对已整合的全套高清资源执行切换与释放回归。

## 其他车型的发布件

499P、963、LaFerrari、458 Italia 使用完整的车身和座舱增强脚本。执行下方命令可在同一进程生成指定发布件。每车只采样一次，验收或发布时无需创建独立的 Blender 编辑场景。输出目录里的同名 GLB 在所有模型成功导出后逐一替换。需要可编辑文件时，沿用对应车型的 bpycar_f499p.py、bpycar_p963.py、bpycar_f150.py 和 bpycar_f142.py 的 all 模式。

```powershell
./.py311/python.exe -B bpycar_publish.py hd-preview body:6 cockpit:6 body:7 cockpit:7 body:28 cockpit:28 body:34 cockpit:34
```

上面的参数可以只留一个或多个。若要压缩这些模型，先完成导出，再按上一步指定 APEX_HD_SOURCE 和运行编码、解码校验命令。hd-meshopt-check.mjs 按每个压缩版对应的原始 GLB 核对来源、转向节点、法线、顶点、面索引和三角形绕序。检查目录中必须同时具备原始件和相应变体。
