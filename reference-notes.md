# 公开影像如何用于建模

## 沃特金斯格伦

`watkins-data.js` 列出 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 的 19 段赛道及坐标原点，地图衍生数据按 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供。起点纬度参考 Tomislav Bacinger 的 f1-circuits 数据（见 `circuits.LICENSE`）。沿线高程取自 [USGS 3DEP n43w077](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n43w077/USGS_13_n43w077.tif)，地形、桥梁和看台的建模依据见 `terrain-notes.md` 与 `scenery-notes.md`。

## 拉古纳塞卡

[公开场地资料](https://en.wikipedia.org/wiki/Laguna_Seca)给出 2.238 英里（约 3,602 米）和 11 个弯号。8 和 8A 分别提示螺旋弯的左转和右转。按 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 的赛道路段 10464852、1315957508、1315957507、1315957502、1315957506、1315957503、1315957504、1315957505 顺序拼接，以[计时线节点](https://www.openstreetmap.org/node/8866453726)作为闭环起点。`laguna.js` 中的地图衍生中心线数据按 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 开放。

`laguna-heights.js` 由美国地质调查局 [USGS 3DEP 1/3 arc-second n37w122](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n37w122/USGS_13_n37w122.tif) 的地面高程按地图路线双线性插值得到。道路宽度、横坡、弯心半径和位置为估算。周边地形和设施资料见 `terrain-notes.md`、`scenery-notes.md`。

## 马丁斯维尔短椭圆

[赛道资料](https://en.wikipedia.org/wiki/Martinsville_Speedway)给出的标称长度为 0.526 英里，弯道横坡 12°，直道平坦。按直道与弯道外线上层用沥青、弯道内线用混凝土的说明绘制材料分区。游戏直道长 800 英尺、路宽 55 英尺、混凝土覆盖宽度及接缝间距均为设计估算。中心线按两段直道和两段半圆闭合，内侧路缘保持同高，横坡平滑过渡。没有实测弯道抓地力差值，沿用通用胎路模型。

## 代托纳国际赛道

依据[代托纳国际赛道公开资料](https://en.wikipedia.org/wiki/Daytona_International_Speedway)中的三椭圆规格，按 2.5 英里圈长拟合四个左弯、带弧线的起终点区和背直道。道路内缘保持同一高度，外缘随横坡起伏。维修区、看台、湖岸与露营区按视觉比例布置。弯道半径、横坡过渡位置、建筑和湖面均为程序近似，未采用现场扫描数据。此布局不含耐力赛使用的内场公路段。

## 保时捷 911 GT3 RS

[保时捷国际车型页](https://www.porsche.com/international/models/911/911-gt3-rs/911-gt3-rs/)的侧面、后部、前盖和尾翼特写展示了红色轮圈配黄卡钳的选装外观、双导风槽和分层翼面。页面尾翼视频中可见活塞杆伸出，上翼面趋于水平。车模绕上翼前缘转动，减阻相对静态姿态转动约 20°，重刹向反方向转动约 28°。角度为视觉估计，未由摄影测量反算。游戏按照这组照片选用轮圈配色，其他车漆搭配也沿用这套轮圈。

[首发资料](https://newsroom.porsche.com/en/2022/products/porsche-911-gt3-rs-world-premiere-29177.html)给出 200 km/h 和 285 km/h 两个下压力参考点。HUD 将模拟牛顿值折算为 kgf。另参照[保时捷纽北车载视频页面](https://newsroom.porsche.com/en/2022/products/porsche-911-gt3-rs-dream-lap-nuerburgring-nordschleife-30028.html)封面核对驾驶视野。座舱采用手工投影与合成仪表。

## 蒙扎

[赛道官网](https://www.monzanet.it/en/circuit/)提供布局、弯道说明、比赛照片。实拍弯心内侧有多道交错的橡胶痕迹，林间路段有白边线、近侧护栏和高网。游戏采用圈长归一化的手工几何，路肩颜色、维修区边界和积胶密度由程序估算。车载影像部分采用赛事网页预览帧，未从整圈视频恢复相机轨迹。具体来源见 track-notes.md 和 scenery-notes.md。

## 竞速模拟的技术参照

- [iRacing 赛道技术](https://www.iracing.com/track-technology/)介绍激光扫描、横坡、路面起伏、积胶和温度对抓地的影响。[车辆技术](https://www.iracing.com/car-technology/)介绍 CAD、扫描和零件测量。游戏按约 3 米一个纵向截面，每截面 64 格记录积胶。初始胶迹来自曲率估算，干地通车继续累积。相同分布同时改变沥青明暗、粗糙度和玩家各车轮抓地。满量程干地增加 2.9%，湿地减少 6.8%，均为体验调校值。未模拟完整路面热传导。
- [Forza Motorsport 官网](https://forza.net/motorsport)介绍激光扫描、摄影测量、物理照明和赛道实时光追。这里使用 WebGL 2 物理材质、局部环境反射、动态阴影与湿地屏幕空间射线步进。画面外反射、全局光照与几何测量能力存在差距。

参考资料仅用于阅读和观察。发布文件不含实拍照片、视频帧、扫描网格、第三方赛车游戏素材或音效。车型名和场地名用于说明参考对象。无厂商背书，无 1∶1 精度认证。
