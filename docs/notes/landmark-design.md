# 上海主直道跨线观景厅

资产 `shanghai-wing.glb` 供 `CN` 赛道按需加载。它补充起跑线前方的跨线观景厅，沿用 `scenery.js` 既有的桥体、玻璃、两侧观众和中文标牌。未加载时仍可使用原场景。起跑线后方的另一座桥保持原样。

## 造型依据

- [设计方 Tilke 的项目页](https://tilke.de/projects/shanghai-international-circuit/)记载赛道长 5.451 公里、宽 13–15 米，2004 年建成。[RacingCircuits 的场地介绍](https://www.racingcircuits.info/asia/china/shanghai-international-circuit.html)描述主看台与维修区两端跨越赛道的翼状观景平台。
- [桥端实景](https://commons.wikimedia.org/wiki/File:Shanghai_International_Circuit_2.jpg)可见银色弧壳向两端收尖、中央浅绿色窗带、侧面深色开口及主看台侧的红色支柱。模型以曲面截面、内退窗框、分缝和金属翻边表达这些形状。照片仅用于观察轮廓，未嵌入模型。
- 公开资料未给出建筑施工图。翼端全长 87.6 米、顶部距桥中心路面约 26.8 米、管桁架、灯具及其布置均按游戏场景估算。主体桥墩距中线 32.92 米，来自场景的 7 米基准半宽、5.52 米护栏间距和 20.4 米外移量。底部中央沿用原有 29.7 × 2.8 米标牌，迎车面外壳在此向内收。

## 导出和定位

在 `work` 目录执行以下任一命令。脚本会清空当前 Blender 场景，适合从独立进程运行。

```powershell
blender --background --factory-startup --python landmark-blender.py -- shanghai-wing.glb
python landmark-blender.py shanghai-wing.glb
```

第二条命令要求当前 Python 已安装 `bpy` 并可使用 glTF 导出器。六类材质各合并成一个静态网格，使用标准 glTF 金属度和粗糙度，不引用外部模型、贴图或字体，可在传输层压缩。

Blender 局部坐标以米计，横向右为正，纵向前为正。导出后 Three.js 的右、上、前分别为 `+X`、`+Y`、`-Z`。原点位于桥中心下方的道路基准面。`landmarkAnchor(trackId, path)` 沿用 `pitStation` 公式，取起点方向前进 10.5 个开间，以前后各一开间的路面平均高程为基准。当前 3 米采样下对应 126 米。纵坡按 `monza.js` 中上海赛道首段的三次插值计算，已写入顶点。加载后只需对场景根节点应用返回的位置与绕 Y 轴旋转，无需额外缩放或俯仰。
