# APEX 数据来源与使用说明

赛道中心线、高程和植被资料各有自己的许可。下面列出了数据的作者、来源、在游戏中的处理方式，以及同版本源码中的存放位置。程序代码、第三方软件、地图数据和品牌标识分别适用各自的权利条款。

## 赛道与地图

地图数据 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)。由 OpenStreetMap 派生的地图数据按 [Open Database License 1.0（ODbL）](https://opendatacommons.org/licenses/odbl/1-0/) 提供。发行版对应的源码包含可读取的坐标数组、来源记录及转换方法。

| 数据 | 源码中的位置和处理方式 |
| --- | --- |
| 沃特金斯格伦 US5 | [watkins-data.js](watkins-data.js) 的 `centerline` 保存局部平面坐标。`sources` 列出 19 段道路编号、起点经纬度、朝向及单位。 |
| 拉古纳塞卡 US9 | [laguna.js](laguna.js) 的 `centerline` 以[计时线](https://www.openstreetmap.org/node/8866453726)为原点。[参考资料](docs/notes/reference-notes.md)列出 8 段道路编号和拼接顺序。 |
| 场地与建筑方位 | 部分起跑方向、桥梁、看台、林地及岸线取自地图的相对位置或尺寸。对应的图元链接和简化方法见[地形](docs/notes/terrain-notes.md)、[场景](docs/notes/scenery-notes.md)和[地标](docs/notes/circuit-landmark-notes.md)记录。 |

两组中心线数组的相邻数值依次表示朝起步方向看时向右、向后的距离，单位为分米。[mapped-course.js](mapped-course.js) 等模块对折线重采样、平滑，并按游戏圈长缩放。起点、方位和高度拟合方法见[赛道几何说明](docs/notes/track-notes.md)。分发衍生地图数据时，请保留署名、许可链接和获取对应数据的方式。

[Tomislav Bacinger 的 f1-circuits](https://github.com/bacinger/f1-circuits) 提供部分赛道的起点、首段方向和位置参考。项目中的 [circuits.json](circuits.json) 保留该数据集，远景配准脚本使用[固定版本的 GeoJSON](https://github.com/bacinger/f1-circuits/blob/d867d33bac040cb10f22f23d64f022e297bead8e/f1-circuits.geojson)。Copyright (c) 2019-2025 Tomislav Bacinger。[MIT 许可全文](circuits.LICENSE)随源码和游戏页面提供。

## 高程与植被

- [美国地质调查局 USGS 3DEP](https://www.usgs.gov/3d-elevation-program) 的 1/3 角秒地面高程图幅 [n43w077](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n43w077/USGS_13_n43w077.tif) 和 [n37w122](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n37w122/USGS_13_n37w122.tif) 分别用于沃特金斯格伦和拉古纳塞卡。沿线插值样本位于 [watkins-data.js](watkins-data.js) 和 [laguna-heights.js](laguna-heights.js)。游戏还对桥面、局部坡段和高程过渡做了调整。
- [Open-Meteo 高程服务](https://open-meteo.com/en/docs/elevation-api) 提供基于 [Copernicus DEM GLO-90](https://doi.org/10.5270/ESA-c5d3d65) 的地表高度，按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 使用。项目通过多点取样、中位数、取整和平滑估算场地海拔和部分场景坡面。处理细节见[车辆物理](docs/notes/physics-notes.md)和[地形](docs/notes/terrain-notes.md)记录。
- [ESA WorldCover 2021 v200](https://doi.org/10.5281/zenodo.7254221) 提供十米土地覆盖分类。项目将树木、灌木和耕地占比按地块统计、量化并插值，用于布置林地和农田。© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。

[Copernicus DEM GLO-90 和 GLO-30](https://registry.opendata.aws/copernicus-dem/) 的地表模型用于近景起伏、晴雨山脊和高清远景。项目对图幅做了投影、采样、分区取峰、平滑和比例调整。详见 [GLO-90 许可](https://copernicus-dem-90m.s3.amazonaws.com/readme.html#license)、[GLO-30 许可](https://docs.sentinel-hub.com/api/latest/static/files/data/dem/resources/license/License-COPDEM-30.pdf)和[各场地的生成记录](docs/notes/landscape-notes.md)。

> produced using Copernicus WorldDEM-90 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.
>
> produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.

## 天气和三维模型

运行时的云、风、雨、雾和轮胎喷雾由游戏计算，无需连接实时天气服务。雨天山脊使用上述高程数据。`landscape-data.py` 处理地形图幅，`landscape-routes.js`、`landscape-preview.js` 和 `landscape-rain.js` 保存已经处理的远景，`landscape-blender.py` 生成带来源说明的高清地形。地表可能包含树冠、楼顶等物体，游戏模型仅用于视觉和驾驶模拟。

车辆模型由项目中的几何与材质代码生成。Blender 导出脚本使用本地生成的网格和画布纹理。场馆建筑由脚本根据路线、尺寸和位置参考搭建。详见[车型资料](docs/notes/vehicle-sources.md)和[场馆建模记录](docs/notes/venue-architecture.md)。参考照片、厂商手册、原始地图图幅、Blender 安装程序与制作缓存不随游戏分发。

车辆、车队、赛道和场馆的名称、商标及标识归各自权利人所有。游戏中的车型与建筑是模拟表现。列出来源不表示相关厂商、赛事组织、场地或数据提供者参与制作或为本项目背书。
