# 场地和远景的参考边界

## 沃特金斯格伦

`watkins-data.js` 记录 19 段道路对应的 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 编号，地图数据遵循 ODbL。以 `circuits.json` 中 `us-1956` 的起点纬度在 [主直道](https://www.openstreetmap.org/way/293208075) 上插值得到起点，起步方向约为真北顺时针 3.64°。地图折线投影总长约 5471 米，里程按 5430 米标称长度归一化。坐标以分米记录，精度受地图原始位置和折线间距影响。

海拔来自 [USGS 3DEP 1/3 角秒高程栅格 n43w077](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n43w077/USGS_13_n43w077.tif)，沿线每 10 米用双线性插值取样。里程 1070 至 1090 米和 4500 至 4530 米分别经过[第一处下穿通道](https://www.openstreetmap.org/way/50289308)与[第二处下穿通道](https://www.openstreetmap.org/way/50263474)，桥面高度按前后坡度估算。周边地形取 23×33 个间隔 100 米的地形点，减去起点海拔 480.57 米后按米取整。坡脚、路肩和植被之间通过程序插值过渡。

Boot 弯组的 600×900 米区域取 25×37 个高程点，间隔 25 米。连续弯蓄水池附近的 260×280 米区域取 14×15 个点，间隔 20 米。两处沿用 USGS 3DEP 1/3 角秒数据，边缘与周围坡面平滑过渡。

连续弯外侧[上池](https://www.openstreetmap.org/way/1239023938)与[下池](https://www.openstreetmap.org/way/1239023942)采用两组岸线横断面，按地形估算两处水面相差 3.9 米。岸石湿痕跟随各自水位，水中倒影按周围高度场估算。雨天水面抬升 0.62 米，旱天池岸退缩 3 米。两者均为天气表现参数，尚无实测水文数据。

蓄水池局部渲染网格沿两个方向各细分为四份，高画质间距 2 米，其他画质间距 3 米。岸边以 17% 的假定坡度向池底过渡，并在 17 米内接回外围地形。芦苇和岸石沿用细分网格的地面与水位插值。本站和拉古纳塞卡在高画质且开启反射时，按局部水深估算湖底颜色和透光衰减。这些局部细节由代码生成，未做池底测量。

高画质的 Boot 弯组与两池附近，距赛道中心 55 至 133 米的范围内，依据林地覆盖比例、坡度及便道位置生成低灌丛。枝叶沿地势变化并跟随风向摆动，单株位置和品种仅作模拟。

按下文 ESA WorldCover 2021 v200 的 N42W078 图幅，另外对 28×44 个地块各采样 36 次。第 30 类草地和第 40 类耕地合计记录 2464 个面积比例，按十档取整。农田主要位于北部和东缘，具体作物、田垄和树篱形态仅为模拟。

晴天的中景用同一份 USGS 高程栅格，由场区局部坐标 (375, 505) 向外按五度间距采样。半径从 900 米至 2300 米，每隔 200 米一圈，合计 576 个点。地面及树冠共用随距离变化的薄雾。本站与拉古纳塞卡的中景在相机纵深超过 1850 米时沿视线压缩渲染深度，以适应 2600 米远裁剪面。山脊的投影角度保持不变。

晴天高画质下，本站和拉古纳塞卡在距赛道 375 至 632 米处加入顺坡林带，优先使用林地覆盖率，超出覆盖区域的树丛用平滑噪声估算。中景林带与近景共用材质及分区绘制。

场内道路根据 [Grand Prix Road](https://www.openstreetmap.org/way/20166278)、[Wedgewood Road](https://www.openstreetmap.org/way/293208076)、[Bronson Hill Road](https://www.openstreetmap.org/way/50263472) 以及沿线便道布置，地图来源和许可同上。十条主要路线和五条便道绘制到场地表面，林带按距路中心的横向距离缩窄。主要道路沿中心线每隔约 5 米取样，按前后约 20 米的高程估算纵坡，向两侧 15 米内的地形平滑过渡。避开蓄水池和距赛道中心 48 米以内的路肩。三处下穿段的入口渐暗与挡墙轮廓仅用于场景表现。

内场三处沥青停车区按 [西侧](https://www.openstreetmap.org/way/1239002846)、[中部](https://www.openstreetmap.org/way/1239002847)、[东侧](https://www.openstreetmap.org/way/1239005055) 地图边界估算位置、长宽和朝向，来源与许可同上。车位、入口、标线和停放车辆由程序布置，未逐个核对现场。

内场支路另参考 OpenStreetMap 的 [停车通道](https://www.openstreetmap.org/way/1211156935)、[车场连接路](https://www.openstreetmap.org/way/1211156936)、[中间通道](https://www.openstreetmap.org/way/1211156937)、[北侧支路](https://www.openstreetmap.org/way/1239002843)、[北侧环道](https://www.openstreetmap.org/way/1211156931) 和 [长楼旁的通道](https://www.openstreetmap.org/way/1239033559)。按相邻路段合并为 31 条折线，使用估算的统一路宽。

北侧另有 14 处小型停车带，参考 OpenStreetMap 的 1239005057、1239005061、1239006657、1239006670 至 1239006674，以及 1239011085 至 1239011090。按场地深度布置一至两排车位，材质和占用率为估计。

Outer Loop 外侧的模拟营地和停放房车共用一处 108 × 44 米的缓坡平台，纵横坡各不超过约 3.2%。平台外侧 23 米内逐渐过渡到自然坡面，并避开赛道路肩。晴雨三档各生成两排共 8 辆房车。营位和平台尺寸用于场景布置，不是现场测量值。

周边建筑轮廓参考 OpenStreetMap 的 [长条建筑](https://www.openstreetmap.org/way/823140403)、[东侧建筑](https://www.openstreetmap.org/way/823136016)，以及编号为 823137188、823136094、823136237、823136520、823136765、823136924 和 823140088 的建筑。排除与赛道距离过近和坡度较大的位置，门窗、外墙颜色、屋面设备及高度均未逐栋实测。

## 拉古纳塞卡

晴天用环状坡面从距赛道约 606 米处衔接至离场区中心 1.95 公里的丘陵。按起点参考海拔 233.87 米，从 [USGS 3DEP 1/3 角秒高程栅格 n37w122](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n37w122/USGS_13_n37w122.tif) 采样距场区中心 900 至 1950 米的八圈地形，每圈按五度间距统计 72 个点。高度通过近景网格、环形采样和远山岭线插值得到，局部加入细小的程序化冲沟。天空底部使用渐变薄雾，山势来自地形网格。高画质在螺旋弯外坡按植被和道路净空分布干草，草梢随风偏转。

以[计时线](https://www.openstreetmap.org/node/8866453726)为原点，采用真北顺时针约 216.33° 的起步方向。近景参考下文注明的 Copernicus WorldDEM-30 数据，计时线的参考海拔为 234.5 米。27×26 个地形点间距约 100 米，每点取周围 60 米见方范围内九个地表高度的第 30 百分位，按米取整。以场区中部为中心按 1.95、4.6、12.4 公里分三层采样周边山脊，每层取 72 个方向上的高点，扣除近似的地球曲率影响。林冠与矮灌丛按下文 ESA WorldCover 2021 v200 第 10、20 类估算，在 30×28 个约 70 米见方的地块中分别统计 49 个观测值，量化为十档。坡面纹理、植被高度和草地颜色按夏季干草坡设计。

内场四处湖盆参考 [Laguna Seca](https://www.openstreetmap.org/way/60116195)、[北侧水塘](https://www.openstreetmap.org/way/60116196)、[南侧湖湾](https://www.openstreetmap.org/way/60116199)和[小塘](https://www.openstreetmap.org/way/640438828)的地图轮廓。沿坡营地参考 [A](https://www.openstreetmap.org/way/220990670)、[B](https://www.openstreetmap.org/way/220990671)、[C](https://www.openstreetmap.org/way/220990672)、[Corkscrew](https://www.openstreetmap.org/way/220990673)、[Fox Hill](https://www.openstreetmap.org/way/220990674)、[General](https://www.openstreetmap.org/way/220990676) 和 [Terrace](https://www.openstreetmap.org/way/220990679)。地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。旱天模拟湖面退缩约 11 米、水位下降约 0.8 米。水位随天气切换，未使用实测水文数据。营地根据地形可见范围和道路净空布置，平台横坡、纵坡各限于约 3.2%，具体营位和车辆数量采用程序估计。

周边道路参考 [South Perimeter Road](https://www.openstreetmap.org/way/10459465)、[North Perimeter Road](https://www.openstreetmap.org/way/10475905)、[Pope Road](https://www.openstreetmap.org/way/10468500)、[Directors Road](https://www.openstreetmap.org/way/10462983) 等道路的地图折线。六条主要道路沿用沃特金斯格伦的路基坡度处理。[Wolf Hill Parking](https://www.openstreetmap.org/way/60116214) 按场界内两个相邻区域设计露天停车位，两区共用一块缓坡平台，横坡和纵坡限制均约为 3.2%。路面、车位和标线使用程序绘制，车辆朝向根据地形坡度调整，停车数量随画质和可用坡度变化。

四处湖盆采用与沃特金斯格伦相同的局部网格细分。旱季岸滩以 11 米水平距离对应 0.8 米高差，退水后显示湿泥、干涸表土与前一季的水线。浅滩、雨季高水位和湖底最大深度 3.85 米均为场景估计。

螺旋弯与 Rahal 直道周边进一步采用美国地质调查局 [USGS 3DEP 1/3 arc-second n37w122](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n37w122/USGS_13_n37w122.tif) 的地面高程，以该数据中的起点高度 233.9 米为基准。用双线性插值估算 30×30 个相距 20 米的高度点，边缘 81 米平滑衔接外围地形。螺旋弯对应的[地图路段](https://www.openstreetmap.org/way/1315957503)首尾地面高差估计约 14.4 米。约十米分辨率的公开地形只用于约束坡面形状，路肩邻近区域单独衔接游戏路面。

高画质下，距赛道中心线约 174 米内的低坡乔木采用程序化海岸橡树，包含分叉树干、七组主枝和三向叶簇。树冠摆动随风向与天气改变。树种、树高、枝形和具体树位均按场景估计。

## 摩纳哥港湾

内陆山坡参考 [Open-Meteo](https://open-meteo.com/en/docs/elevation-api) 提供的 [Copernicus DEM GLO-90](https://doi.org/10.5270/ESA-c5d3d65)，按约 150 米间距采样 13×12 个位置，向最近的约 5 米取整，估计扣除部分楼顶高度。转化和调整后的数据按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 标明来源。方位参考 [Boulevard Albert 1er](https://www.openstreetmap.org/way/166399479)，地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。港湾与老城岩岬仍使用局部形状，未以粗网格替代码头边界。

通过 [Port Hercules 图集](https://en.wikipedia.org/wiki/Port_Hercules) 查看两张现场公开照片。照片只用于目视比较，程序没有引用照片、像素、第三方模型或外部纹理。

- [Port Hercules, Monaco](https://commons.wikimedia.org/wiki/File:Port_Hercules,_Monaco.jpg) 可见斜坡向内陆抬升，前排住宅以浅黄、赭色外墙和瓦屋顶为主，高层住宅集中在较远的山侧。
- [Hafen und Felsen von Monaco-La Turbie](https://commons.wikimedia.org/wiki/File:Hafen_und_Felsen_von_Monaco-La_Turbie.jpg) 可见港内平行的指状栈桥、停泊的白色游艇、留空的中央水道、港口防波堤和岩岬上的密集低层住宅。

游戏采用上述空间关系，在已有赛道的局部米制坐标中布置五条泊位栈桥、两段防波堤和入口标灯。泊位间距约 14 米，船体长约 17 至 33 米。岩岸高差、楼层数量、码头尺寸、泊位数和船只排列由程序估计。岸线没有经过水深图、地籍或激光扫描校准。

[摩纳哥游艇俱乐部的建筑说明](https://yacht-club-monaco.mc/clubhouse/architecture-du-batiment/)介绍了阶梯式露台、玻璃立面和屋顶桅杆，列出屋顶太阳能集热板面积为 160 平方米。游戏在约 1958 米海侧布置俱乐部，沿直线和半圆弧生成四层退台、弧形幕墙及屋顶旗杆，两组集热板各宽 4 米、长 20 米。中高画质为玻璃单独设置表面粗糙度和反射强度。游戏采用的层数、单层高度 4.1 米、基础长度 123 米、具体位置和集热板分组均为估算。

在游戏里程 1870 米、路面上方 1 米处向楼体发射射线，约 65.90 米处命中。离线检查包含地形与地标模块的遮挡，未加入完整护栏、车身和摄像机视野。地基外沿采样点距路肩外沿至少约 8.68 米，墙脚伸入地面约 1.3 米。高画质下立面及露台主体从近处的 6868 个三角面减至远处的 5544 个，单独绘制的栏杆立柱、桅杆、旗帜及集热板未计入。中高画质分别沿墙脚临水侧取 61 和 73 个点生成接触水纹。步道在与俱乐部平台重叠的区段降低路缘，入口不设系缆桩和登岸梯。两处入口设雨棚、门厅立柱与双扇玻璃门，离线核对四扇门朝步道方向的可见性。

俱乐部屋顶和近海四艘帆船的红白旗帜共用港湾水纹时钟和雨丝风向。中高画质在绘制前按模拟时间每秒最多更新 24 次，沿每一行布料逐段计算下垂和横摆，维持展开长度与固定边。帆船上的旗帜按船位错开阵风相位，旗影只估算风向与投影范围。低画质保留屋顶的静态旗面。离线检查覆盖色带接缝、布长、桅杆位置及时间回退，实际 GPU 绘制需另行核对。

五条栈桥原有泊位区与岸边步道之间隔着水面。现在按步道朝海一侧的边线，沿桥的中心线和两侧边线分别求交，从北到南向岸边延长约 60、53、114、82 和 81 米，保留原泊位和朝向航道的端点。高画质补齐两侧栏杆。倒影使用延长后的结构尺寸，离线测试核对五块桥面与步道网格的交叠范围。该调整仅用于连接游戏中的结构，不代表实际港湾的栈桥长度。

摩纳哥与滨海线路的水陆分界依据程序计算的港湾权重，将网格三角形按水位阈值切分，并对交线位置线性插值。此前整三角覆盖让水面跨过粗网格岸线并形成阶梯状绿地。本版移除跨岸覆盖的网格片段，降低重复波纹纹理的凹凸强度，使近平视港湾的水面更平整。阈值及浪高仍为观感调校值，并非实测的潮位、水深、波浪频谱或岸线坐标。

在水面裁切边缘，若对应的地形三角面低于水位，程序按两个交点各自的水位和地面高度补上湿润的岸壁，封住从低角度观察时可能看到的水面下方空隙。相邻水面三角形共用交点。岸壁按入水、出水方向排列，沿用地形的分区剔除，分区两侧共享平滑后的顶点法线。晴天高画质摩纳哥的 268 段岸壁由 536 对顶点减至 271 对，未改变水域边界。

坡地住宅根据每栋楼的朝向和长宽，在地基周界采样 16 个点。程序沿与地形相同的三角面插值，取最低点再下探约 1.3 米，作为石砌基座的底面。地块之间留出树木避让区。窗格按每层约 3.06 米排布，老城区使用四坡瓦顶。这些尺寸、位置和屋顶形状由程序估计。楼体仍采用水平基础，建筑中心附近的陡坡可能掩住一部分低层窗户。

摩纳哥隧道出口右侧约 1848 至 1960 米和海港末段约 2868 至 2905 米设置六栋滨港住宅。石基沿地势下埋，街面为连续拱廊，楼上设带侧面护板与压顶的挑台和退缩的顶层。三档画质下 35 个拱口各使用 6、10、14 段曲线，中高画质增加石材窗套、放射窗框、分色橱窗和条纹遮阳棚，高画质增加花箱、门把手与屋顶百叶。镜头远离后，高画质下立面面片由 11044 个三角面减至 2380 个，中画质由 5382 个减至 1820 个，低画质固定为 1260 个。统计不含单独合批的楼体与支柱。楼位和式样为程序设计，未对指定楼宇做实地测绘。离线检查从约 1806 米、2832 米处的赛道上方 1 米向新立面发射射线，计入地形与地标模块中的不透明建筑，未加载完整赛道护栏、车身或界面，也未做屏幕裁剪检查。

岩壁在水平裂隙和纵向节理外叠加较宽的弯曲岩层。斜坡层间着色模拟零星灌木，靠海的岩脚随水面高度变暗。该效果只影响材质，未改变山体几何或引入地质勘查数据。

摩纳哥港湾的岩坡降低岩层露出门槛。高画质下，山地线路与摩纳哥的岩面顺重力方向加入垂直色带，晴天偏赭色，雨天偏深灰，模拟矿物与水渍。细纹从约 94 米外逐渐淡出。

岩岬老城住宅按地块调整屋顶坡度、屋脊长短和烟囱位置。高画质的近景瓦片用局部坐标模拟弧形瓦面和搭缝，远处逐渐省略细纹。

住宅沿立面宽度按约 2.45 米一格取整分窗，以免窗洞被建筑转角截断。同一张外墙贴图通过地块位置错开起始列，加入两侧百叶、窗框阴影和花箱。

港边步道沿赛道里程约 1880 至 2950 米铺设，按局部道路宽度、横坡和估计水位生成石板铺面、潮痕、灯杆、系缆桩与登岸梯。高画质下增加座椅、排水格栅与系泊绳。船影使用按视角投影的半透明几何体，按船体颜色和甲板高度着色，随模拟时钟加入波纹扰动。船影只近似表现游艇轮廓，未使用光线追踪。岸边浅水色由港湾权重插值，雨天增大表面粗糙度及凹凸幅度。

按游戏路径每约 3 米取样时，港边步道临水一侧的单段长度约为 0.10 至 5.79 米。墙面石纹横向按实际沿岸长度累加，竖向按模型高度铺设，避免在紧弯处按赛道中心线长度挤压。水平石板按场景平面坐标铺设，斜坡横向按坡面长度铺设。

中高画质另外按 3.6 米步道内沿的实际长度排布六行错缝石板，每块约 1.2 × 0.6 米。石缝随像素覆盖率减少而淡出。墙脚潮痕与接触水纹共用时钟，近水面石材的颜色和粗糙度随水线变化。山侧和隧道外的石墙分别沿自身上沿的平面长度铺设石纹，近水面加入潮斑和沉积色带。晴雨天气采用不同的石材粗糙度。步道灯的十面灯罩使用分色玻璃和金属骨架，雨天灯罩发光更强。相机远离全部灯具 86 米后省略骨架。灯罩仅改变自身材质的发光强度。

挡墙、步道和游艇俱乐部主体的法线按分量量化到有符号 16 位，顶点颜色用无符号 8 位。挡墙及步道用 1.25 倍材质增益还原高亮，坐标和纹理坐标保留 32 位浮点。高画质下三处主体网格的属性及索引合计由 1386980 字节降至 1050824 字节。离线逐点检查法线长度，未统计驱动分配、材质、贴图和其他独立网格。

系缆桩与登岸梯沿岸线每 12 米选一个位置，其中每六个位置有一个用于登岸梯。设施根据相邻墙段的朝向旋转，五处栈桥入口前后各预留约 4 米。设施间距与预留范围是游戏设计值，不代表实际港口测量。

在约 1540 至 1880 米的临海路肩，原有外沿下方与地面最高相差约 10.63 米。现按同一路肩边缘和横坡补上石砌挡墙，墙脚逐点伸入地面至少约 1.04 米，潮位附近石材渐暗。墙体与原有挡墙共用网格和材质。约 347 至 917 米的陆侧挡墙沿原折线轮廓封闭两端，保留中段对相邻低处路面的退让。形状用于衔接游戏地形，未实测该段基础和防护结构。

[F1 的赛道高差专题](https://www.formula1.com/en/latest/features/2016/10/highs-and-lows---which-f1-track-has-the-most-elevation-changes-.html)列出摩纳哥全圈高差 42 米，最高点在赌场广场、最低点在 La Rascasse 之前。该资料不包含隧道出口逐米坡度、港边挡墙尺寸或海侧防护网的连续范围，本次未据此修改路线或防护网。游戏里约 1879 米处，原步道斜面在临海挡墙所在位置低了约 2.38 米。现使步道上沿在接点与挡墙对齐，经过约 24 米渐变至原有宽度。357 段步道的两端增设封口，358 个断面的墙脚取海床采样值向下延伸约 0.9 米。离线回归逐点比较程序地面和模型，不代表实地测绘精度。

游戏里程约 240 至 1540 米的临海侧、隧道陆侧约 1590 至 2074 米、步道结束后的临海侧约 2950 至 3260 米，三段路肩外沿距程序地面最大高差分别约 19.21 米、1.83 米、1.95 米。陆侧另向前延伸至约 917 米，并覆盖约 240 至 347 米的上坡入口。两处接近原挡墙的位置沿路肩斜面向内收回 3.18 米，墙脚沿行进方向或反方向进入原墙体 0.18 米，避免将原墙体整体推向邻近道路。

沿路肩加设压边与石墙，向外伸出 0.18 米，墙脚按地面采样下埋至少约 0.9 米。步道末端也按 24 米过渡与石墙对齐。石材纹理按墙体平面长度铺设，避免发夹弯内侧按赛道中心线长度计算时纹理挤压。离线检查覆盖墙顶与路肩坐标、纹理跨度、两端入土或接入步道和旧墙封口、墙脚埋深，以及与沿赛道相隔至少 60 米的其他路面采样点的水平净距。高差来自三档画质下的地形网格，不代表实地结构尺寸或画面可见范围。

第六弯酒店发夹的内侧花坛按游戏弯心定位。花坛石边沿进出弯的高度差倾斜，墙脚按地面逐点下埋 0.65 米，顶面分层布置叶簇和花瓣。中央棕榈树复用程序化树形，高画质启用叶缘纹理和风摆。花坛、树木及植物种类均为场景设计，没有现场测量。离线检查计算花坛和树冠与内侧护栏折线的平面净距，不代表实际视角下的遮挡测试。

花坛法线量化为每分量 16 位，颜色按每分量 8 位存储，使用材质倍率还原亮度。近景绘制高画质 320 组、低画质 136 组花叶。在相机距花坛约 48 至 165 米之间，随距离增加逐组减少绘制数量。远景保留树冠、石边与土层。实际可见性还取决于视锥和遮挡。

约 1575 至 1815 米的隧道沿用原有 40 段顶板、80 盏灯和海侧开窗。顶板、灯带和纵向装饰构件按区段两端的路面高度倾斜，立柱保持竖直。此前按区段中心分别水平放置，中心相邻高差最大约 13.5 厘米。离线测试核对了各灯带局部坐标轴的正交性及按 6 米跨距延伸后的接点高度。路面明暗蒙层从墙根铺到墙根，高度在路面上方 18 毫米，覆盖白线但低于驾驶辅助线。中高画质每约 1 米、低画质每约 1.5 米计算一次灯光、窗孔和入口及出口的明暗变化。晴天和雨天分别调整侧窗采光；该蒙层并非实测照度或实时光线追踪。

隧道海侧开窗保留防护网，中高画质补上横杆连接板和紧固件，窗台压边和斜撑沿坡调整。近海另布置 4 艘收帆停泊的模拟帆船，放置前在船体前、中、后三个截面的两侧检查水域权重及至少 2.6 米的程序水深。船位、桅杆高度和收帆状态均为场景设计，未经特定赛季实景核对。由里程 1625 米最近采样点上方 1 米对四根桅杆顶部发射射线，前 50 米范围内有两条未碰到隧道结构。该测试不含车身、界面、防护网透明度或屏幕视场裁剪，不能代替实际驾驶视角截图。

高画质水面使用两次方向、速度和尺度不同的波纹采样，共用同一张程序纹理。船影随观察距离淡出，晴天最远约 329 米，雨天约 218 米。水面法线起伏只影响光照，水位保持固定。

高画质雨天水面以约 0.61 米见方的网格分配落点。每轮雨滴的中心、相位与扩散周期由网格位置和模拟时钟推算。涟漪通过法线扰动影响水面高光与近似倒影，在像素覆盖过大时逐渐淡出。落点与空中雨丝未逐滴配对。

摩纳哥开启高画质与反射后，五条栈桥和两段防波堤的接触阴影按实际模型的矩形底面计算。水面反射线与各堤墙的四侧相交，最近的可见侧壁显示潮痕、护舷和顶板色带。两座标灯的倒影根据扰动后的视线与塔轴的最近点估计高度、半径、玻璃和色带，近处的堤墙可遮住后方标灯。该计算仅用于港内这组结构，未计算船体遮挡或多次反射。

堤墙先按射线方向和可见高度排除无法命中的矩形，接触阴影在取得最近距离后只开一次平方根。离线用游戏坐标东向 48 至 580 米、南向 −453 至 268 米，按 3.1 × 3.2 米网格及六种不同仰角生成 233232 条射线。对照原始求交，1632624 次候选测试中可跳过 1559764 次，保留全部 23206 次最近命中更新。此为双精度几何对照，不是实际相机的像素分布、GPU 执行次数或帧率测量。

船底阴影和机动艇倒影使用同一张场地水域遮罩，沿地形网格实际采用的三角形对角线做插值，靠近海陆交界时逐渐消失。遮罩以单通道八位整数存储，水域权重存在量化误差。摩纳哥船底阴影按旋转后包围矩形预判：覆盖范围内的网格权重全部不小于 157/255 时跳过逐像素岸线采样。只碰到一个低权重点或接近遮罩边界时，仍然逐像素裁切。

水面安排在不透明地形与建筑之后绘制，利用深度测试避免重复着色。低画质取一次波纹纹理，通过相邻像素的高度差估计法线，距相机约 115 至 365 米时衰减。船体与桅杆倒影改用平面四角和透视插值，超出展示距离时提前结束顶点投影。摩纳哥的 90 处船体投影与 4 处桅杆投影从合计 996 个三角面减至 188 个。这是几何与着色器的工作量变化，尚未实测设备帧率。

摩纳哥中高画质下，在五条栈桥、两段防波堤、岸墙与船体旁绘制局部水纹。船身按船底三角面与显示水线的交点逐段描边，每艘船 64 个交点。显示层位于模型水面上方约 7 厘米，避免与船体倒影或接触阴影重叠闪烁。栈桥和防波堤按各自的基础矩形描边；岸墙上每约 33 段分区，沿抵岸方向渐暗，向水面逐渐透明。水纹与倒影共用水域遮罩和模拟时钟，泡沫强度按波动、像素覆盖与观察距离衰减。晴天和雨天最远分别约 205 米与 137 米，船边提前淡出。低画质保留船底阴影，省略该层水纹。没有模拟船体运动或流体力学。

机动艇按泊位生成舱长、上层退距、风挡倾角和舱顶外挑。双层、三层游艇的斜撑和桅架与船体合批，高画质增加两侧曲面天线罩。倒影保留船身配色，按约 2.04 米的基础层高和各船的缩放比例绘制舱窗明暗，波纹扰动随观察角度与像素覆盖范围减弱。倒影和船底阴影采用与船体一致的宽度系数。倒影另用每艘艇的舱长、舱宽、纵向偏移和船尾形状，根据视角估算水线与上层船舱在水面上的投影范围。离线测试核对了模拟港湾 90 艘船的阴影及中高画质倒影的坐标、方向和尺寸。船型由程序设计，未核对港内具体船只的图纸。

船身与倒影共用两组船体轮廓，每侧取 17 个截面。倒影沿观察画面的横轴分别计算水线、甲板和第一层舱窗底边的极值，再随高度插值。每艘船的倒影仍用两个三角面绘制。离线测试将摩纳哥 90 艘船的三层轮廓按每 10 度一个方向与船体网格比较，每组共 9720 次。晴天高画质时最大偏差约 0.039 毫米。该值只反映程序中的截面投影与网格的一致性，未包含屏幕采样、水波扰动、近距离透视误差或真实船只的尺寸误差。

游艇主网格的位置保持 32 位浮点，颜色、法线分别采用无符号和有符号的 16 位归一化属性。天线罩顶部各共用一个顶点，减少顶点重复并平滑尖顶受光。摩纳哥 17 艘运动艇使用独立的尖艏和平尾截面，驾驶舱有后倾风挡、天窗、座椅和下沉式登艇平台。中高画质下 86 艘靠岸艇的缆绳接入 172 个艇尾缆桩，高画质近景沿舷边悬挂 344 个防撞浮筒。各泊位共用浮筒的旋转曲面网格，浮筒与吊绳随镜头距离同步隐藏。离线检查核对缆绳起点与桩头、吊绳末端与浮筒上端的接合位置。

计入另 4 艘近海帆船后，90 艘船体的主网格在中高画质下共 89398 个三角面。中画质使用 2688780 字节，高画质用每顶点一个字节区分玻璃、船壳和木甲板，按区域调整反光及粗糙度，共使用 2778463 字节。低画质共 48246 个三角面、1528284 字节。索具按与缆绳相同的方式合批。主网格统计不包括独立的桅杆、索具、浮筒、设备和投影。中高画质开启反射时，四根近海帆船桅杆按各自位置与杆底、杆顶高度生成水面投影，共用船体倒影的水域遮罩和波纹时钟。三层横杆、旗面和桅杆的投影宽度随观察方向变化，在小于一个像素时减弱。倒影不含细缆绳，波纹变形为观感估计。

码头步道以人行道内沿实际长度每 32 米选一个灯位，避让栈桥后共放置 30 盏灯。灯柱、灯罩和顶帽沿分段剖面旋转生成。中高画质在平直路段设置长椅、垃圾桶和排水篦子，登岸梯旁布置橙白救生圈及支架。12 处登岸梯与 62 处系缆桩错开布置。两段防波堤外侧每约 8 米划分一道墙缝，高画质下沿水线铺设三排错落的护坡石。护坡石由同一个十二面体网格实例化，靠水侧降低亮度以模拟湿石。设施样式和间距由程序设定，未从照片量取。

两座入口标灯沿防波堤中线放置，塔身由十二边截面变径生成，高画质下增加灯室框架与外圈护栏。指状栈桥两侧与末端布置深色护舷，桥面放置岸电箱。游艇共用纵向上翘的船体、甲板与船舱曲面。高画质下船体每圈使用 32 段，并沿舷边生成栏杆。低画质下使用 20 段并省略栏杆。塔高、色带位置和船型均为程序设计，未从实物量取。

高画质下，木甲板与玻璃、船壳共用单字节的材质标记，其中 3 至 255 表示甲板木条的铺设角度。木条沿船身纵向布置，宽约 0.132 米，每 2.46 米交错设置一道接缝。木条间的填缝与色差随像素覆盖范围衰减。离线检查对照船身长轴与铺设方向，并检查三角面的三个顶点是否共用材质标记。木条规格为场景设计值。

## 新加坡滨海湾

参考 [Marina Bay Sands 的公开建筑资料](https://en.wikipedia.org/wiki/Marina_Bay_Sands)，三座塔楼各按 55 层窗格划分，约 200 米高的空中花园长 340 米。[Safdie Architects 的酒店设计说明](https://www.safdiearchitects.com/projects/marina-bay-sands-hotel-and-skypark)将空中花园定位在第 57 层，观景台悬挑 66.5 米。项目页中泳池长度同时出现 142 米与 151 米，程序采用设计段落中的 151 米。双片塔身的弯曲幅度、花园横截面、楼距、树木布局和建筑位置由程序估计，未对照建筑图纸或实地测量。

依照 [Safdie Architects 的商廊与公共空间说明](https://www.safdiearchitects.com/projects/marina-bay-sands-public-realm-and-retail-galleria)，酒店前布置低层玻璃商廊、顶层绿化、自然采光顶与两条视线通廊。视线通廊根据游戏里塔楼的间隙定位，开口各宽约 20 米，沿水面建模的商廊总跨度约 532 米。模型只覆盖赛道可见的部分滨水空间。

根据 [Safdie Architects 水晶展馆项目页](https://www.safdiearchitects.com/projects/marina-bay-sands-crystal-pavilions)所述的两座水上展馆和连接步桥，沿商廊前方布置一座棱面玻璃馆和一座球形馆。球形馆参考 [2020 年开业资料](https://www.apple.com/newsroom/2020/09/apple-marina-bay-sands-opens-thursday-in-singapore/)给出的 114 块玻璃、10 根细竖梃、内侧遮阳环和顶部采光口。程序以十列、十一排和顶部四块分区凑齐总数，未核实每块玻璃的实际尺寸和分缝。球面半径约 15 米，两座展馆的轮廓和位置均按场景估算，使用不透明的反光材质。

游戏里程约 3500 至 4493 米的两侧驳岸从距中心线约 27 米处接续近景人行道，内湾水面延伸至金沙酒店前的沿海步道。清除酒店岸边随机楼群和泊位，开放赛道向酒店的视线。参考[艺术科学博物馆](https://en.wikipedia.org/wiki/ArtScience_Museum)公开资料，用十片独立曲面和端部天窗构成花瓣轮廓。博物馆与酒店间距、驳岸高度、步道宽度、树列位置按游戏视角估计。

依据 [Safdie Architects 的博物馆项目说明](https://www.safdiearchitects.com/projects/marina-bay-sands-artscience-museum)，上层十个展厅围绕中央天井，底部由钢结构斜交网格和十根钢柱支撑，碟形屋面汇水到中庭。模型在平台上方布置十根外倾柱与交叉支杆，用旋转截面构成中庭和顶部开口。高画质下每个端窗沿边布置压条并加设窗框。节点、截面、外壳厚度和天井直径为估算，未模拟中庭落水。

高画质开启反射时，滨海湾水面将观察方向按波纹法线反射，并与酒店立面所在的近似平面求交。按交点估计塔楼、空中花园和底层步道的颜色。博物馆和棱面展馆倒影以反射方向经过中心附近的高度、径向距离和简化轮廓计算，球形馆用反射线与近似球面求交。这个方法无法表现其他物体遮挡或多次反射。

参考[螺旋桥的公开资料](https://en.wikipedia.org/wiki/Helix_Bridge)，以约 280 米长的桥面、双螺旋管桁架、分段遮棚和四座观景平台连接摩天轮一侧驳岸与滨水商廊。桥梁按赛道里程约 4440 米处的驳岸定位，桥位、螺距、墩距、栏杆和平台尺寸均由程序估算，未采用工程图纸。

高画质水面倒影沿螺旋桥同一条曲线每 28 米取一个节点，通过反射线与十段竖向平面求交，按局部高度近似桥面、钢管、支柱和雨棚。近乎沿桥向的反射线可能与简化平面平行而略去倒影。

## 迈阿密游艇区

[2026 年迈阿密大奖赛官方介绍](https://f1miamigp.com/news/press-release/miami-reveals-msc-yacht-club/)公布的游艇形观赛建筑位于第 5 至第 9 弯内侧，长 264 英尺、宽 96 英尺、最高 50 英尺。程序换算为 80.4672 米、29.2608 米和 15.24 米，按五层平台布局，使用曲面舷边、深色玻璃、泳池、双侧小屋和步桥。除尺寸上限、楼层数和区域外，朝向、造型、设施位置及数量按游戏场地估计。下方蓝色铺面表示临时活动区，未模拟船舶航行或真实海港。

依据同一官方资料，双侧私人小屋总数调整为九间，第一层设露天泳池与休闲座椅。高画质模式使用两组波纹扰动水面法线，甲板接缝按约 19 厘米宽、3.1 米长的木板错开。泳池和铺板尺寸为场景估计。

## 上海国际赛车场

主看台外的服务路参考[场内弧形支路](https://www.openstreetmap.org/way/157875789)、[看台外直路](https://www.openstreetmap.org/way/1270619349)、[另一侧直路](https://www.openstreetmap.org/way/157875809)和[出入口](https://www.openstreetmap.org/way/157875784)的相对位置。地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。过街线和路灯位置按程序近似布置，路面为静态景观。

主看台外的四座水池分别参考[西侧池](https://www.openstreetmap.org/way/132638865)、[第二处水池](https://www.openstreetmap.org/way/132638887)、[第三处水池](https://www.openstreetmap.org/way/132638882)和[东侧池](https://www.openstreetmap.org/way/132638862)。地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。各池以独立截面表示弯曲外岸与较直的内侧岸线。水面标高与车队楼水域共用估计值，岸边芦苇和湿石的数量由程序决定。

依据[上海国际赛车场介绍](https://en.wikipedia.org/wiki/Shanghai_International_Circuit)中对豫园式水上车队楼的描述，在主直道维修楼后安排湖区、两排独立亭阁、跨湖步道和入岸连桥。按游戏场地估计为十座双层建筑，曲面屋檐、窗格、桩基和楼距为程序设计。未按车队名单分配楼栋，湖岸线和湖面高程未按实地测量校准。

高画质开启反射后，湖面倒影由反射方向与最近三组共六座建筑包围盒的最近有效交点估计。玻璃、窗框、楼板和屋檐用简化色带表示，忽略桥墩和栏杆遮挡，超过约 91 米不显示。湖面标高约为主直道起点以下 1.92 米。

## 巴库火焰塔

里海岸边的水面在高画质下根据视线和波纹法线，估计护岸、栏杆、路灯与跳伞塔的倒影。塔身沿高度逐渐收窄，显示屏使用深色轮廓近似。步道边缘的接触阴影随波纹移动。水面着色没有对整座城市进行二次渲染。

参考 [Flame Towers 的公开建筑资料](https://en.wikipedia.org/wiki/Flame_Towers)，三座塔的屋顶相对各自基座高 182 米、165 米和 161 米。塔楼各自沿场景坡面采样，地基高差与塔高分别计算。三座塔的间距、朝向、幕墙间距和曲率根据游戏场景估计。

[建筑设计方 HOK](https://www.hok.com/projects/view/baku-flame-towers/)提到夜间动态照明，当前场景按白天设置。高画质下火焰塔与上海的程序塔楼分别使用 96 和 48 段横截面，塔顶平台单独计算法线，侧壁首尾共享光照法线。幕墙以每层约 72 格绘制，玻璃粗糙度和色差按面板位置估算。细小窗框随距离渐隐，减少远处闪烁。

[新月酒店项目资料](https://en.wikipedia.org/wiki/The_Crescent_Development_Project)描述了海上人工岛、连接陆地的桥梁与两座支撑塔。程序按屋顶相对平台高约 166 米设置拱形主体。参考[酒店位置](https://www.openstreetmap.org/way/901738189)和[起跑直道方向](https://github.com/bacinger/f1-circuits/blob/master/circuits/az-2016.geojson)，估计中心在游戏起跑线前方约 365 米、右侧约 264 米。地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。拱体曲率、支撑塔、人工岛及桥面均为场景估计，未按竣工资料校准。

新月酒店倒影使用内外两条椭圆曲线推算透空拱体，两侧支撑塔与裙房按矩形轮廓叠加。人工岛和连桥近岸阴影沿各自的外轮廓衰减。

## 蒙特利尔维伦纽夫赛道

[蒙特利尔赌场](https://en.wikipedia.org/wiki/Montreal_Casino)公开位置约为北纬 45.505472°、西经 73.525972°，建筑群保留了 1967 年世博会法国馆和魁北克馆。根据公开坐标相对[赛道线路](https://github.com/bacinger/f1-circuits/blob/master/circuits/ca-1978.geojson)末段直道的投影，选取游戏 13 号弯入口前约 205 米为定位点，朝赛车右侧平移约 161 米。公开线路和游戏线路的起点不同，因此以末段直道方向和弯口对齐。辅助坐标只用于估算，没有把第三方线路数据打包到游戏。

主馆立面按六层向上外挑，副馆按四层玻璃楼体生成，另有连接廊桥和附楼。楼体横截面、窗间距、建筑高度和地基形状由程序估计。随机树丛和楼群避开建筑占地及其周围一部分区域。建议从 12 号弯出口沿直道观察右前方。

[圣母岛的公开介绍](https://en.wikipedia.org/wiki/Notre_Dame_Island)记载，1975 年拆除部分世博会展馆，为 1976 年奥运会建设赛艇和皮划艇水道。程序在赛道末段直道外侧单独生成赛艇水道，预留岸堤，将普通帆船限制在另一侧水域。水道按约 2200 米长、122 米宽估计，设置约 2000 米的六条分道和两端的浮台。长宽、朝向、浮标和浮台未按现场测绘核实。

水道终点一侧增加六段九层看台和一座玻璃计时亭，使用坡面高度推算地基。数量、朝向、位置和结构均为场景设计。

高画质水面着色沿赛艇水道中心线推算岸堤、发艇浮台和分段标记平台的位置，在近水处加入随波纹变化的接触阴影。终点区的倒影使用座席、顶棚和计时亭的简化轮廓，随反射距离渐隐。

## 索契奥林匹克公园

高画质反射开启时，黑海水面根据波浪法线与视线估算菲什特体育场和冰宫的倒影。两座建筑分别采用椭圆轮廓与屋顶高度近似，不包含屋顶开口。晴天用 512 个方位的山峰仰角近似山脊倒影，雨天隐藏山影。

按[大奖赛旧布局起跑方向](https://github.com/bacinger/f1-circuits/blob/master/circuits/ru-2014.geojson)、[赛场中心](https://en.wikipedia.org/wiki/Sochi_Autodrom)和估计 6 米场地高程推算[阿洪山](https://en.wikipedia.org/wiki/Mount_Akhun)、[菲什特山](https://en.wikipedia.org/wiki/Mount_Fisht)、[丘古什山](https://en.wikipedia.org/wiki/Mount_Chugush)和[阿格普斯塔山](https://en.wikipedia.org/wiki/Mount_Agepsta)的视角。在黑海一侧降低山脊，陆地一侧叠加三层远景。山形、约 44 公里的基础视差距离和约 3000 米的雪线为场景估计。

根据[索契赛道](https://en.wikipedia.org/wiki/Sochi_Autodrom)、[奥林匹克公园](https://en.wikipedia.org/wiki/Sochi_Olympic_Park)和[圣火台](https://en.wikipedia.org/wiki/2014_Winter_Olympics_cauldron)的公开介绍，3 号弯逆时针绕过颁奖广场。程序由弯道中点沿赛车左侧平移现有弧线半径约 175 米求出广场中心，生成圆环铺装、水池、双翼轮廓、弯曲的白色塔体及灯列。灯列半径约 104 米，塔顶高约 48 米。上述尺度和塔身方向由程序估计。建议从 2 号弯出口观察前方，随后留意车身左侧。

参考[索契奥林匹克公园喷泉介绍](https://олимпийский-парк.рф/16-poyuschie-fontany.html)，水池直径 75 米，高画质使用 6 个高位喷口和 246 个低位喷口，低画质减少采样。水滴按抛物线、风向与循环节拍运动，采用较低喷流高度，未复现现场演出的实际时间、灯光和编舞。

高画质池面按各圈喷口的平均落点生成涟漪与泡沫，受风影响较大的高位喷流水圈偏移较远。未计算逐滴水面碰撞。

根据[大冰宫](https://en.wikipedia.org/wiki/Bolshoy_Ice_Dome)资料对银色铝板屋顶与水滴状外形的描述，游戏用偏移的椭球曲面表现冰宫，外沿设置玻璃幕墙和竖框。场馆中心放在第 6 弯中点右侧约 164 米，建筑轮廓约宽 142 米、长 172 米、高 39 米。上述距离与尺寸为场景估算。周边普通楼群降低层数，留出场馆轮廓。

根据[菲什特体育场](https://en.wikipedia.org/wiki/Fisht_Olympic_Stadium)改造后的敞顶布局生成两片起伏的白色顶棚、椭圆看台、幕墙及立柱。场地位置参考[体育场外轮廓](https://www.openstreetmap.org/relation/3405854)、[广场喷泉](https://www.openstreetmap.org/way/260879188)与[黑海岸线](https://www.openstreetmap.org/way/868689884)的相对关系，地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。外缘约 247 米宽、285 米长，屋顶最高处约 60 米，海岸按场景空间估计，均未与现场控制点配准。

## 墨尔本阿尔伯特公园

[阿尔伯特公园湖区资料](https://en.wikipedia.org/wiki/Albert_Park_and_Lake)列出约 1.8 千米的湖长、49 公顷的面积、Y 形水域以及北部的 Gunn 和 Mud 两岛。游戏用三段相交的变宽水道描述湖形，另设两座有树丛的小岛。北侧设有船库、下水坡道和三条栈桥。湖岸、岛屿大小和船库位置按现有赛道推估，湖面面积未经过测绘校准。公园内限制楼群生成，赛道外围保留城市天际线。

浅水区沿岸生成疏密不同的芦苇丛，使用水域权重的局部变化确定岸线方向，避开船库及其下水通道。芦苇高度、密度与分布为场景估计值。

高画质反射根据两座椭圆形岛屿的边缘和树冠高度估计绿色倒影，按三座栈桥位置增加接触阴影，船库卷帘和上层玻璃用简化立面求交着色。

## 吉达滨海赛道

根据[吉达滨海赛道](https://en.wikipedia.org/wiki/Jeddah_Corniche_Circuit)与红海相邻的位置关系，在第 13 至 27 弯的海岸侧设置连续滨水地带，降低沿岸地形起伏。海陆交界由 16 个控制点和局部噪声估算，未沿实际海岸线测绘。沿海泊位离岸约 28 至 103 米，船头按周围 40 米内岸线的平均朝向旋转。中段外海保留空白水域。

护岸石按水面三角网格的实际岸线放置。沿岸按约 390 米分组绘制，高画质下靠海一侧增加一排颜色较深的湿石。浅滩宽度和色差由离岸距离及波形函数控制，未使用实测水深。

吉达与摩纳哥的近水石块按片元高度调整湿痕和粗糙度。高画质时沿水线加入随时钟起落的泡沫亮边，近水处的高光更集中，石块位置与水位保持固定。

吉达高画质近岸白沫使用水域裁切时保留的岸线权重。浪纹位置随水面纹理漂移，波形小于像素尺度时逐渐淡出。该效果只影响材质，不模拟浪花撞击或水位涨落。

吉达水上清真寺和红海倒影共享场地中心。高画质开启反射后，利用水面法线计算反射方向，与柱廊外接矩形和主穹顶近似球面求交，按高度估计宣礼塔的宽度。平台四周增加近水阴影和少量亮纹。倒影省略支柱之间的透视、细小饰件和二次反射。

步桥岸侧接入 20 米长、16 米宽的平台，铺面与步桥顶面标高均为 0.24 米。桥头预留花坛、护岸石间隙和照明灯位。平台尺寸与位置为场景设定。

## 亚斯码头

在酒店西侧水域用一条纵向走道串联三排指状栈桥。各排相距约 74 米，泊位间距约 14 米。每个泊位沿估算船身外廓采样 6 个位置，水面未覆盖或估计水深不足的船位留空。60 艘靠岸艇的缆绳系于水面上方约 2.064 米，落在本地栈桥的桩帽下方。高画质在各艇两舷共挂 240 个防撞浮筒。栈桥尺寸、泊位数及其与酒店的相对位置按场景估计。

赛道里程约 3690 至 4240 米的右侧设置分段坡道和驳岸，从安全护栏延伸至距赛道中心约 38 米处。驳岸铺面高于水面至少约 1.46 米，随赛道起伏调整，布置步道照明、护舷、系缆桩和岸电箱。驳岸没有对应的实测横断面数据。

高画质水面反射采用赛道 4340 米处的坐标和法向推算酒店外壳高度，灯色以与酒店相同的角速度变化。水面只计算朝向酒店立面方向的近似交点，三排指状栈桥和岸侧走道沿边缘增加接触阴影。

## 英特拉格斯

圣保罗外围住宅按约 200 米见方的区域统计[街区](https://www.openstreetmap.org/#map=16/-23.7037/-46.6999)的主街方向与建筑分布。[第一栋住宅](https://www.openstreetmap.org/way/619083686)和[第二栋住宅](https://www.openstreetmap.org/way/619083865)按地图标注的 18 层及相对位置建模。地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。其他住宅的层数、间距和外观采用程序估计，部分地块补入了屋顶水箱和陶瓦颜色。远景建筑与游戏赛道之间可能存在位置误差。

以 [Descida do Lago 弯组](https://en.wikipedia.org/wiki/Interlagos_Circuit) 的入口直道为局部坐标轴，参考[湖区地图](https://www.openstreetmap.org/way/138417940)估计水域方位和大致尺寸。地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。程序沿湖面长轴用 15 个截面拟合左右两岸，湖长约 300 米，宽约 100 米。岸线随地形噪声变化，临近赛道时向后退让。沿浅滩生成成簇芦苇，湖内不生成船只。水位按场内最低处下方约 2.9 米估计，赛道、湖岸和标高均未做工程测量校准。

## 赞德沃特与埃斯托里尔

参考赞德沃特[起跑直道](https://www.openstreetmap.org/way/1311522211)与[北海海岸线](https://www.openstreetmap.org/way/1323654259)的相对方位，海面设在主直道左侧约 450 米。地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。程序以缓弯函数表示海岸，滩涂向海倾斜，约 74 米后逐渐衔接沙丘。离岸沙脊、潮湿带宽度与浪花均为视觉估计值。

[埃斯托里尔赛道](https://en.wikipedia.org/wiki/Circuito_do_Estoril)位于葡萄牙里维埃拉内陆，移除先前沿赛道各弯内侧生成的海面，保留山丘与林地。原创潮汐湾仍使用近岸水域布局。

## 保罗·里卡尔赛道外场

勒卡斯泰莱机场参考[机场边界](https://www.openstreetmap.org/way/242947592)、[跑道 12/30](https://www.openstreetmap.org/way/676299971)、[停机坪](https://www.openstreetmap.org/way/38168613)、[航站楼](https://www.openstreetmap.org/way/158906253)、[塔台](https://www.openstreetmap.org/way/358628491)与[机库](https://www.openstreetmap.org/way/158906270)相对位置。地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。按地图的长宽标签绘制 1485 米长、30 米宽的跑道，滑行道、停机位、三处直升机坪和五座主要机库均有简化。地形高度衔接、建筑高度与立面样式由程序估计，仅供场景展示。

停机坪摆放六架小型双发飞机和三组地勤牵引车与行李拖车，按现有原创机身截面等比缩放，未对应真实机型和实际停机安排。场外服务车道和部分围栏使用简化布局，两只风向袋按场景风向与天气摆动。

## 银石内场

银石与勒卡斯泰莱各停放一架程序设计的静态直升机。机身采用 13 道截面，四叶主旋翼、三叶尾桨、尾翼、舱窗和滑橇通过顶点网格生成。起落架按前后和左右地表采样贴合坡度，机坪纹理加入接触阴影。机型、涂装和机位均为场景设计，未依据航班记录布置。

地面图案依据[草地直升机起降区 06H/24H](https://www.openstreetmap.org/way/298420866)、[起降区铺装](https://www.openstreetmap.org/way/298420867)、[圆形停机坪](https://www.openstreetmap.org/way/1218624122)和[场内旧跑道通道](https://www.openstreetmap.org/way/353812515)的相对方向和尺寸生成，地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。起降区长约 235 米，宽约 35 米。两处风向袋与天气共用风向，场地标线、灯位、地标和通道宽度均为估计。

## 马丁斯维尔短椭圆

参考[主直道一侧](https://www.openstreetmap.org/way/448515177)、[第三弯看台](https://www.openstreetmap.org/way/437703229)及[第一弯看台](https://www.openstreetmap.org/way/437703239)。地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。主直道行驶方向估计为南偏西 21°。赛道内场和看台下方保留净空，距赛道约 108 米以外布置混交林。

高程和植被使用下文标注的 Copernicus WorldDEM-30 与 ESA WorldCover 2021 v200。起点附近以约 220 米海拔为基准，近景采用 12×13 个间距 145 米的网格点，每点从 60 米见方区域的九个高程样本中取第 30 百分位。远山按约 2.05、4.7 和 10.8 公里三层分布。植被按 18×21 个约 60 米见方的地块统计。看台造型、地形过渡与林地高度仍为场景估计。

参考[主入口停车场](https://www.openstreetmap.org/way/437699775)、[媒体区](https://www.openstreetmap.org/way/437701831)、[南停车场](https://www.openstreetmap.org/way/437701844)、[Clay Earles Drive](https://www.openstreetmap.org/way/20308428) 和 [Speedway Boulevard](https://www.openstreetmap.org/way/402168725) 的相对位置，地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。七个简化场外停车区和五条主通道以程序图案绘制到地形表面，另设计七条出入支路和相应的横道线、入口指示牌与灯杆。车辆外壳由五道截面构成，按局部坡面朝向放置，并避开通道、陡坡和赛道近处。车辆仅作远景，实际活动当天停放位置、车位数量和路面材质会有差异。

后直道外按[诺福克南方铁路 Winston-Salem 区段](https://www.openstreetmap.org/way/481796562)的轨距 1.435 米和走向绘制钢轨、枕木及道床。依据[后直道](https://www.openstreetmap.org/way/437695438)、[第三弯](https://www.openstreetmap.org/way/437695433)、[Crossings Corner](https://www.openstreetmap.org/way/437695435) 与[北侧](https://www.openstreetmap.org/way/437527684)四片营地的相对位置布置房车、天幕和帐篷。地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。营地内部布局和铁路标高为近似值，场外道路和铁路均为静态景观。

铁路纵坡沿线用 15 组 Copernicus 地表样本平滑拟合，各停车区取周边九样本的第 30 百分位估算高程。营地平台与铁路路基共用连续纵坡，并单独绘制四条营地便道。高程数据含树冠和建筑物影响，平整后的坡度、排水坡向和便道均为场景设计。

## 美洲赛道

参考 [Jenkins and White Pond](https://www.openstreetmap.org/way/121636698)、[南侧池塘](https://www.openstreetmap.org/way/741114678)和[较小水塘](https://www.openstreetmap.org/way/847606834)的轮廓及相对方位，地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。程序用分段宽度和椭圆近似池岸，临近道路时让出空间。水面暂定为起跑线下方约 10.1 米。岸边芦苇与水面反射沿用内陆湖泊的近似表现，未取得实际水文测量值。

## 代托纳国际赛道

[代托纳海滩国际机场](https://en.wikipedia.org/wiki/Daytona_Beach_International_Airport)的国内航站楼有两层、六个登机口。根据[航站楼](https://www.openstreetmap.org/way/350610362)、[机坪](https://www.openstreetmap.org/way/51326448)与赛道相对方位，在背直外约 250 至 420 米设置两层玻璃幕墙、连廊和六座登机桥。地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。屋顶、候机区、周边机库及机坪尺寸均为估计。两架静态客机按窄体民航机的一般轮廓设计，机位与涂装为虚构。更远的塔台未建模。

根据[代托纳国际赛道](https://en.wikipedia.org/wiki/Daytona_International_Speedway)的赛道布局介绍，参考[背直](https://www.openstreetmap.org/way/352070311)、[劳埃德湖](https://www.openstreetmap.org/way/119970289)和[湖岸房车区](https://www.openstreetmap.org/way/407713739)的相对方位。地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。

从背直中心向内场约 90 至 250 米处设置一片约 932 米长、162 米宽的圆角湖面，水位取背直中心线下约 2.52 米。内陆一侧布置分段临水步道、护栏、灯柱和五个营区。高画质开启反射时采样周边地表高度，约 12 KiB 的 1024×3 RGBA 图记录三排房车占用位置、车顶高度及条纹色，步道和护栏用解析轮廓近似，未加入帐篷和遮阳棚。外场为平缓台地及低层楼群。岸线与地面高程、营位数和楼群分布为估计值。

高画质下，机坪与营地按阳光方向和物体尺寸生成半透明接地影。营地按网格采样地面高程，使阴影贴合缓坡。勒芒营地共用此效果，雨天减弱深度与方向偏移。阴影为静态估计，未计算物体间的遮挡。

## 印第安纳波利斯

[赛车场介绍](https://en.wikipedia.org/wiki/Indianapolis_Motor_Speedway)提及 Brickyard Crossing 有四个球洞位于赛道内场。参考[球场地图](https://www.openstreetmap.org/#map=16/39.7952/-86.2329)估算第七至第十洞的相对位置和水塘尺度，地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。两种布局分别以后直道中点定位球场，按行驶方向调整朝向。程序使用草坪材质表现修剪纹、果岭与沙坑，沿地形插入旗杆。球洞间距、水面与球道轮廓均为视觉估计，未沿用实测坐标。

## 伊莫拉

参考[桑泰尔诺河](https://www.openstreetmap.org/way/771601726)与[坦布雷罗弯道](https://www.openstreetmap.org/way/1025616638)的相对方向，通过局部曲线生成河床和砾石岸。地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。河道随弯组转向，临近赛道的水面逐渐收窄。河宽、水位及两岸坡度为视觉估计，未模拟水文流量。

水纹按河道中心线偏移，向下游移动。高画质保留另一组速度略有不同的交叉波。各赛道的波纹贴图都在边界处延续笔画，减少平铺接缝。河岸按水位与地形高差散布芦苇和砾石，高画质下芦苇从根到梢逐渐加强风摆，露出水线的石面有深色湿痕。代托纳、墨尔本、英特拉格斯、雅卡雷帕瓜、布宜诺斯艾利斯、铃鹿和美洲赛道的湖岸采用同一套程序，植被位置未现场调查。

## 勒芒

参考[保时捷弯营地](https://www.openstreetmap.org/way/696117436)及[卡丁弯附近的池塘](https://www.openstreetmap.org/way/225920499)在赛道左侧的相对位置，分别从 Pont 和 Karting 两弯中点定位营地和池塘。地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。营地的帐篷、露营车与遮阳棚由程序按坡度和道路净距筛选布置，不反映现场车位或当届赛事的实际营位数。

帐篷入口按拱顶曲面布置。露营车各轮分别取样脚下高程，高画质增加轮毂、车灯、后视镜和遮阳棚垂边。

## 布宜诺斯艾利斯与雅卡雷帕瓜

参照[布宜诺斯艾利斯赛艇湖](https://www.openstreetmap.org/way/19224333)与[湖边直道](https://www.openstreetmap.org/way/581248735)的大致相对方向生成狭长湖湾。[雅卡雷帕瓜潟湖](https://www.openstreetmap.org/relation/5492124)以 Lagoa 两个弯和后直道外侧为基准生成岸线、浅滩及小岛。地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。雅卡雷帕瓜的现代岸线仅用于判断潟湖相对方位，未按旧赛道仍在使用时的岸线复原。两处湖岸均按赛道净距退让并设置成簇芦苇，地势、水位及植物分布为程序化估计。

## 雪邦

高画质油棕冠层使用程序图案表现中脉和两排错开的细叶，树梢和叶尖按位置与天气变化沿风向摆动。湿天提高风摆幅度，林地反射颜色随树冠明暗变化。

参考[北侧弯道](https://www.openstreetmap.org/way/1561055759)外的[油棕园](https://www.openstreetmap.org/way/1315275060)与[东侧种植区](https://www.openstreetmap.org/way/1315275058)的方位，在六号弯出弯的左侧布置三片错列油棕。地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。树体由锥台和弧形叶片构成，高画质增加中央叶脊与下垂幅度的变化。树距、树高、地块范围按现场环境估计，未取得实际种植记录。

另参考场外[第一处水塘](https://www.openstreetmap.org/way/144286351)、[第二处](https://www.openstreetmap.org/way/144286367)、[第三处](https://www.openstreetmap.org/way/144286372)及[第四处](https://www.openstreetmap.org/way/144533524)。地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。三处较大水塘按双岸截面拟合，较小一处用椭圆近似。水位统一按起跑线下方约 12.9 米估计，植物、湿石、倒影和近岸颜色由程序生成，未测量各处水位。

## 红牛环远山

参考[赛道所在地](https://en.wikipedia.org/wiki/Red_Bull_Ring)、[主直道](https://www.openstreetmap.org/way/822592410)与 [Open-Meteo 高程服务](https://open-meteo.com/en/docs/elevation-api)公开资料，采用西偏南约 15.4° 的车头朝向，赛道中部海拔估计约 705 米。地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。高程资料参考 Open-Meteo 与 Copernicus DEM。

赛道周围参照约 300 米间隔的 11×11 高程样点设计坡面，样点以估计起跑线为原点，按约 680 米基准高程换算相对高差，局部平滑后插值。高处保留北面的山林，南面过渡到较平缓的牧场。地形从距中心线约 44 米处衔接现有道路断面，高差越大，过渡带越宽。未更改实际驾驶路面。高程参考 [Open-Meteo](https://open-meteo.com/en/docs/elevation-api) 提供的 [Copernicus DEM GLO-90](https://doi.org/10.5270/ESA-c5d3d65)，依据 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 进行近似和形状调整。

按 [Zirbitzkogel](https://de.wikipedia.org/wiki/Zirbitzkogel)、[Geierhaupt](https://de.wikipedia.org/wiki/Geierhaupt)、[Hochreichart](https://de.wikipedia.org/wiki/Hochreichart)、[Seckauer Zinken](https://de.wikipedia.org/wiki/Seckauer_Zinken)、[Speikkogel](https://de.wikipedia.org/wiki/Speikkogel_(Gleinalpe)) 与 [Steinplan](https://de.wikipedia.org/wiki/Steinplan) 的坐标和海拔估算远山仰角。晴天采用绿色林坡与裸岩峰顶，基础视差距离 16.6 公里。山峰间的鞍部和前方较低山丘用噪声与函数近似。

## 铃鹿山脉

根据[赛车场](https://en.wikipedia.org/wiki/Suzuka_International_Racing_Course)与[主直道](https://www.openstreetmap.org/way/183391665)朝向，按约 45 米的场地海拔，使用[藤原岳](https://ja.wikipedia.org/wiki/藤原岳)、[龙岳](https://ja.wikipedia.org/wiki/竜ヶ岳_(三重県・滋賀県))、[御在所岳](https://en.wikipedia.org/wiki/Mount_Gozaisho)、[镰岳](https://ja.wikipedia.org/wiki/鎌ヶ岳)、[入道岳](https://ja.wikipedia.org/wiki/入道ヶ岳)及[经峰](https://ja.wikipedia.org/wiki/経ヶ峰)的公开坐标和高程估算西侧天际线。地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。基础视差距离约 20 公里，峰形及山脚过渡为近似值。

## 蒙扎

参考 [Lesmo 第二弯](https://www.openstreetmap.org/way/179968230)以及[兰布罗河上段](https://www.openstreetmap.org/way/193514977)和[下段](https://www.openstreetmap.org/way/193514980)相对位置，在东侧约 200 米处绘制约一公里的河谷。地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。河宽约 12 米，向南下降约 4.5 米，两侧布置湿砾石和草岸。河宽、坡度、岸线和植被按场景估计。

公园林带依据 [Bosco Bello](https://www.openstreetmap.org/way/34405183)、[东侧林地](https://www.openstreetmap.org/way/38168667)、[南侧林地](https://www.openstreetmap.org/way/34405186)及[旧椭圆赛道直道](https://www.openstreetmap.org/way/231256008)相对方位分区，地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。林区以约 14 至 28 米高的阔叶林为主，林缘向草地过渡，维修区和旧直道附近降低树冠覆盖率。树高、林缘与道路净空为程序化估计。

参考[赛道](https://en.wikipedia.org/wiki/Autodromo_Nazionale_Monza)和[主直道](https://www.openstreetmap.org/way/19842206)的方位，按主直道北偏东约 5.5° 和赛道海拔约 175 米估算山脊的方位与仰角。地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。远山以 [Monte Rosa](https://en.wikipedia.org/wiki/Monte_Rosa)、[Monte San Primo](https://en.wikipedia.org/wiki/Monte_San_Primo)、[Grigna](https://en.wikipedia.org/wiki/Grigna)、[Monte Barro](https://en.wikipedia.org/wiki/Monte_Barro) 和 [Resegone](https://en.wikipedia.org/wiki/Resegone) 的公开坐标和海拔为基准，扣除近似地球曲率影响。基础视差距离约 34 公里。雪线暂设为海拔 3000 米。局部峰形、积雪与可见距离均为视觉估计。

## 墨西哥城

远景山峰根据[赛道](https://en.wikipedia.org/wiki/Aut%C3%B3dromo_Hermanos_Rodr%C3%ADguez)、[波波卡特佩特火山](https://en.wikipedia.org/wiki/Popocat%C3%A9petl)及[伊斯塔西瓦特尔火山](https://en.wikipedia.org/wiki/Iztaccihuatl)的公开坐标与海拔估算，分别采用 2238、5393、5230 米。起跑方向参考[赛道主直道](https://www.openstreetmap.org/way/772755821)的走向，地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。按约 65 公里与 54 公里的水平距离分别估算山峰仰角与视差，近似扣除地球曲率。峰顶轮廓、约 4900 米的雪线和能见度为视觉估计。雨天远山隐藏。

## 铃鹿

以[主直道](https://www.openstreetmap.org/way/183391665)为轴线，参考[直道和 S 弯之间的池塘](https://www.openstreetmap.org/way/184005565)、[二号弯后的蓄水池](https://www.openstreetmap.org/way/184415331)与[西之宫池](https://www.openstreetmap.org/way/132793888)的相对位置。地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。三处水域共用估算水位，每处分别设置湖岸曲线，芦苇沿坡面与水面相接的区域分布。

## 纽博格林北环

沿 Nordkehre、Flugplatz、Fuchsröhre、Breidscheid、Bergwerk、Karussell、Hohe Acht 等 18 个地段，按左右各 160 米、360 米、640 米与中心位置采集 126 个高程参考值。依据 [OpenStreetMap](https://www.openstreetmap.org/#map=13/50.3604/6.9648) 估测各地段的采样方向。地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。高程参考 [Open-Meteo](https://open-meteo.com/en/docs/elevation-api) 的 [Copernicus DEM GLO-90](https://doi.org/10.5270/ESA-c5d3d65)，依据 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 标明来源。

现有路线保留手绘弯道及独立的道路纵坡。地形生成时使用每个地段的相对高差，先按里程衔接相邻断面，再根据地面点与各段的距离加权混合。折返弯内侧受到多段道路共同影响，陡坡和山谷的位置仍可能偏离实地。

红牛环、斯帕、纽北和摩纳哥在高画质下沿八个方位取样近处和较远的地形高度，估算山谷中天空被遮挡的程度。晴天沿阳光方向再取六个样点，降低背山一侧的地表亮度。结果写入地形顶点颜色，仅计算一次，雨天只保留较弱的环境遮蔽。此效果不覆盖赛道路面、车辆和建筑。

## 波尔蒂芒

参考[阿尔加维赛道主直道](https://www.openstreetmap.org/way/363133199)的朝向，起跑方向取北偏西约 16°。地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。以估计起跑线海拔约 100 米为基准，按照 [Open-Meteo](https://open-meteo.com/en/docs/elevation-api) 的 [Copernicus DEM GLO-90](https://doi.org/10.5270/ESA-c5d3d65) 高程信息，用 10×11 个间隔约 250 米的样点估算周围地势，按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 标明来源。干草与灌木色块采用程序分布。

## 穆杰罗

参考[穆杰罗赛道主直道](https://www.openstreetmap.org/way/881284130)，起跑方向取北偏东约 24.5°。地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。以估计起跑线海拔约 265 米为基准，按照 [Open-Meteo](https://open-meteo.com/en/docs/elevation-api) 的 [Copernicus DEM GLO-90](https://doi.org/10.5270/ESA-c5d3d65) 高程信息，用 11×12 个间隔约 250 米的样点估算两侧山坡，按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 标明来源。较缓坡面的田块按约 95×139 米为一组生成，未使用地籍数据。

## 斯帕

依据[主直道](https://www.openstreetmap.org/way/613486590)的走向，车头方向估计为北偏西约 25°。地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。以赛道起跑线附近约 422 米海拔为基准，参考 [Open-Meteo](https://open-meteo.com/en/docs/elevation-api) 提供的 [Copernicus DEM GLO-90](https://doi.org/10.5270/ESA-c5d3d65) 高程信息，调整 10×12 个约 350 米间距的样点，按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 标明来源。林区高差、山脚收口和溪谷沿用局部平滑与程序扰动，赛道路面仍由单独的高度曲线生成。

参考[红水溪上游](https://www.openstreetmap.org/way/175691638)、[暗渠](https://www.openstreetmap.org/way/77352254)、[下游](https://www.openstreetmap.org/way/175054897)和[Eau Rouge 弯](https://www.openstreetmap.org/way/126835639)的相对方位，从赛道低点向两侧延伸局部溪谷。地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。溪流宽度、坡度、位置和速度采用视觉估计。流水与砾石岸沿单独的窄网格生成，靠近道路的区段隐入地表，未建模地下管道。

高画质下的溪流两侧添加成簇岩块。临水处颜色较深，石块按距溪流中心的横向偏移与局部河宽布置。

红水溪两侧按地面高程和赛道净距选取涵洞位置。模型包含分块拱圈、约 4 米深的可见洞壁、两侧斜翼墙和压顶。水面与砾石岸在拱下加密并衰减亮度，高画质为下游出水口增加白沫。开口形状与尺寸按场景估算，未使用工程图，洞口之间没有水力连接。

## 其他场地

高画质下，斯帕与蒙扎两条小河在砾石聚集处增加不规则白沫，同时叠加两组沿河道移动的波纹。雨天加入局部雨滴水环。砾石仅用于估计白沫位置，未计算逐石水流碰撞。

土地类型参考[银石农田](https://www.openstreetmap.org/way/1304549858)、[施皮尔贝格草甸](https://www.openstreetmap.org/way/180751627)及[马尼库尔农田](https://www.openstreetmap.org/way/482336189)。地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。模型从距赛道约 107 米处逐步加入缓坡耕地与草甸，按田块切换耕作方向和植被色调，靠近陡坡、护栏时降低覆盖率。地块范围和农机轮迹为程序绘制，未使用地籍数据。

霍根海姆参考[周边混交林](https://www.openstreetmap.org/way/103597482)与[施韦青根森林](https://de.wikipedia.org/wiki/Schwetzinger_Hardt)的公开介绍，沃特金斯格伦参考[赛道附近林地](https://www.openstreetmap.org/way/1540317949)与[五指湖国家森林](https://en.wikipedia.org/wiki/Finger_Lakes_National_Forest)的区域植被介绍。地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。远景树群按不同比例混合针叶和阔叶树冠，物种比例并未实地清点。

## 纽堡山脚村落

参考[纽堡遗址](https://www.openstreetmap.org/way/31010481)、[Burgstraße](https://www.openstreetmap.org/way/1585838284) 与 [Hauptstraße](https://www.openstreetmap.org/way/159029001) 的相对位置，地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。山脚地形按游戏中的塔楼位置与山体角度收拢。程序生成一条山脚村道，沿线散布一两层石基民居，使用灰蓝与红褐色双坡屋顶。高画质下补充烟囱、门窗和门前草地。房屋的朝向、间距和建筑式样由程序估计。村道直接绘在地形表面，不属于行车路线。

## 丘陵赛道的远山

数据来自 [Copernicus DEM GLO-30](https://copernicus-dem-30m.s3.amazonaws.com/readme.html)，按[使用许可](https://docs.sentinel-hub.com/api/latest/static/files/data/dem/resources/license/License-COPDEM-30.pdf)标注改编来源。

produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.

纽博格林 GP 的近景高程也参考上述 Copernicus WorldDEM-30。按 11×15 个网格点统计，间距约 240 米，每个点取周围 120 米方形区域内 25 个样本的第 30 百分位，减少高大建筑物和树梢对地面高度的影响。起点海拔按约 619 米估计。道路两侧的高差平滑衔接到赛道外的地形，实际路面高度由游戏路线定义。

匈牙利环、伊斯坦布尔公园、卡拉米、美洲赛道和加泰罗尼亚赛道采用相同的 240 米抽样方式。五条赛道分别参考 11×11、11×14、11×13、14×12、10×13 个网格点，按起点附近 237、129、1466、155、120 米的海拔估计相对高差。局部坐标原点和主直道朝向参考 [f1-circuits](https://github.com/bacinger/f1-circuits)，使用许可见 `circuits.LICENSE`。采样原点与游戏的起跑线可能略有偏差。

每条赛道用三层山脊表现周边丘陵。斯帕取约 3.1、4.6、6.9 公里，纽博格林 GP 取约 2.6、4.1、6.6 公里，北环取约 6.6、9、12 公里。每层按五度间隔统计 72 个方向的高点，径向前后各延伸约 16%，步长 45 米，方位向两侧各偏约 1.3°。各层校正近似地球曲率，保留到整数米。游戏在相邻方位之间插值，按相应的距离换算水平和垂直视差。三层山脊从远到近绘制，不写入近景深度。

沃特金斯格伦采用约 3.1、6.2 和 11.8 公里的三层丘陵，霍根海姆采用约 4.9、10.2 和 17.9 公里，后者起点海拔按约 100 米计算。两处 GLO-30 栅格的经度方向为每度 3600 个样本，斯帕和纽博格林为每度 2400 个样本。高画质只对临近山脊加密，外围山脊保留常规细分。

阿尔加维取约 2.8、5.9、13.1 公里，穆杰罗取约 3.4、6.1、13.3 公里。两处起点海拔分别采用近景地形使用的 100 米和 265 米基准。地表模型包含树冠与建筑，实际山体与分区高点会有落差。

匈牙利环取约 2.7、5.7 和 12.1 公里，伊斯坦布尔取约 2.8、5.9 和 11.1 公里，卡拉米取约 2.9、5.4 和 12.7 公里，美洲赛道取约 2.9、6.9 和 13.8 公里，加泰罗尼亚取约 3.1、6.5 和 15.2 公里。五条赛道使用与近景相同的高度基准。朝海方向按近似曲率修正后的高度可能低于零。

斯帕与纽博格林 GP 的参考原点沿用赛道资料，北环方位参考[北弯](https://www.openstreetmap.org/way/1009142894)与[T13 前直道附近](https://www.openstreetmap.org/way/199642469)，地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。三条赛道的起点附近海拔分别近似取 422、619、623 米。北环线路按局部弯组拟合，远山朝向和视距会有误差。存入代码的是分区峰值，不含原始高程栅格。

高画质下，晴天的三层山脊按相邻方位高差估算坡向。顶点着色器根据环面缩比还原观察距离，为较低处和迎着太阳的方位增加薄雾。雾密度按驾驶画面调校，未采集实测能见度。

坡度较大的山体混入裸岩颜色。远景林地、开阔草地和细碎植被色斑用程序生成，按每个屏幕像素所覆盖的地面范围淡出。葡萄牙的低山以偏黄草坡为主，穆杰罗采用橄榄绿丘陵色调。色调与裸岩位置未经地质测绘。

银石和马尼库尔以起跑线附近 Copernicus 地表高度约 152 米和 219 米为基准。分别采用 15×12 和 10×11 个间距约 240 米的地形点。三层远景在银石取约 3、6.3、13.4 公里，在马尼库尔取约 2.5、5.2、11.8 公里。地表估计值和赛道名录中的海拔不同，同一场景内近景和远景使用相同的高度参考。

英特拉格斯和雪邦按起跑线附近 780 米、38 米的 Copernicus 地表高度估计相对高差。近景分别用 10×11 和 11×11 个间距 240 米的地形点，远景用约 3.1、6.1 和 11.9 公里三层分区高点。圣保罗远处的建筑群会影响高程数据，山脊包含部分楼顶高度。

水面主波与次波的平移速度由场景风向、天气和海湾开阔程度估算。高画质雨天在可分辨的水面生成两组雨滴波纹，波心随风偏移。河道的水流仍按本地轴线推进。雨中降低远端水面倒影对比度，丘陵和林地的低洼处按地形与视距增加薄雾。波速、风切、雾浓度与波纹强度为视觉估计，未模拟流体动力学。

高画质内陆水面的反射采样包含岸土高度、树冠高度、场景亮度和冷暖倾向四个通道。反射射线经过岸边时，沿途采样附近的树冠颜色或地形顶点色。树叶和地表材质的明暗按经验系数估计，未计算多次反弹、逐叶遮挡与建筑立面光照。

伊莫拉和铃鹿分别以起跑线附近的 39 米和 33 米地表高程为基准，采用 12×15 和 11×15 个 240 米网格点。伊莫拉另取约 3.1、5.5 和 12 公里的三层远景分区峰值。铃鹿沿用独立的远山参考点。河床与池塘附近以程序岸线为准，近岸地形会因水面衔接发生调整。

保罗·里卡尔与埃斯托里尔以起跑线附近约 426 米与 132 米的地表高程为基准，分别采用 10×17 和 9×12 个 240 米网格点。保罗·里卡尔三层远景取约 3.4、6.3 与 14.1 公里，埃斯托里尔取约 2.4、5.1 与 10.8 公里。埃斯托里尔的地形朝向参考 `f1-circuits` 的 4349 米布局，游戏赛道采用 4182.72 米布局，局部方位可能有偏差。

## 温带赛道林地分布

树木覆盖率根据 [ESA WorldCover 2021 v200](https://doi.org/10.5281/zenodo.7254221) 的十米土地覆盖分类统计。© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium，按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 使用。起跑线附近的坐标参考 [Tomislav Bacinger 的 f1-circuits](https://github.com/bacinger/f1-circuits)，使用许可见 `circuits.LICENSE`。

红牛环、斯帕与霍根海姆分别采用 22×24、23×25 与 23×22 个地块。蒙扎与纽博格林 GP 采用 22×32 和 23×30 个地块。伊莫拉和铃鹿采用 21×30 与 21×31 个地块。除斯帕的边长约 125 米外，其余地块边长约 100 米。每块按 10×10 个点统计第 10 类树木覆盖比例，量化成十档。沃特金斯格伦按新路线划分 28×44 个边长 60 米的地块，每块统计 6×6 个点。游戏按局部坐标插值，叠加林缘扰动，在红牛环避免耕地覆盖密林，在蒙扎保留维修区和旧直道空地。仅将数值统计结果写入代码。主直道朝向和场地原点为近似配准，赛道局部几何、道路施工以及 2021 年之后的植被变化都可能影响林缘位置。

阿尔加维和穆杰罗分别采用 20×21 与 22×24 个边长约 100 米的地块。保罗·里卡尔和埃斯托里尔采用 18×35 和 16×23 个百米地块。阿尔加维和保罗·里卡尔参考 WorldCover 的 10 类树木与 20 类灌木占比调整树冠高度。穆杰罗按 10 类树木与 40 类耕地占比调整田块数量，田垄方向和具体位置由程序估计。

匈牙利环、伊斯坦布尔公园、卡拉米、美洲赛道和加泰罗尼亚赛道分别采用 21×21、21×27、18×24、26×22 和 17×25 个百米地块的树木覆盖统计。采样坐标与近景地形参考同一条起跑直道。统计覆盖率用于地表与林冠密度，未改变赛道路肩近处由场地模块布置的树木。

银石和马尼库尔分别采用 28×21 和 19×20 个百米地块，统计 WorldCover 10 类树木与 40 类耕地的面积比例。田块边缘及垄沟形状按程序估计。高画质下，银石、马尼库尔和穆杰罗在部分耕地边界加入紧贴坡面的树篱，留出断口，树篱的位置与高度没有经过现场测量。混交林沿树木覆盖率较低的林缘减小冠幅和高度，内部适度压暗。各区域树种和树高按程序近似。

英特拉格斯与雪邦分别采用 17×20 和 19×21 个百米地块统计树木覆盖率。雪邦的油棕园仍按独立地块生成。树木覆盖类别包含经济林，不能用于判定具体树种。

纽博格林北环采用 33 个地段的独立参考位置。参考 [Nordkehre](https://www.openstreetmap.org/way/1009142894)、[Bergwerk](https://www.openstreetmap.org/way/799394509)、[Brünnchen](https://www.openstreetmap.org/way/799394517)、[Döttinger Höhe](https://www.openstreetmap.org/way/683303211) 等路段的相对朝向，地图资料由 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 提供，遵循 ODbL。每个地段在道路左右各 100、200、300 和 400 米处，按横向十列、纵向二十行统计 WorldCover 的树木覆盖率，沿游戏赛道里程与横向距离插值。最外层逐渐过渡回程序地形。由于部分弯组名称和长度与参考资料有差异，无法精确确定林缘位置。

高画质且开启反射时，布宜诺斯艾利斯、雅卡雷帕瓜、圣保罗、勒芒、伊莫拉、墨尔本、蒙特利尔、上海、铃鹿、美洲赛道、代托纳、雪邦和印第安纳波利斯的两种布局按地表与树冠高度、亮度和冷暖变化生成四通道纹理。水面沿反射方向最多前进十二步。当一段射线从地表上方进入林冠或河岸时，按两端高差插值回退，再次采样以细化轮廓。近岸水色由水深和视角估算。树林使用简化的树冠高度和颜色，未包含逐叶轮廓或车辆。墨尔本、蒙特利尔和上海的建筑倒影在树影之后单独计算。该局部高度场求交不依赖硬件光追。

巴库里海岸边增加一段约 2 公里的步道，沿程序岸线设置石砌护岸、栏杆、路灯、座椅和两排树池。跳伞塔总高按[巴库滨海公园管理部门的介绍](https://bulvar.gov.az/en/park/symbols/parasyutnaya-viska)取 75 米，参考其现有天气显示功能设置四面温度屏，显示晴雨两套示例温度。塔位暂按 18 号弯右侧布置，塔身横截面、桁架、平台、岸线和步道尺寸均为场景估计值，未核对竣工图或测绘坐标。

巴库的弧形塔群、上海的玻璃楼群、新加坡的连体屋顶以及多站海湾均为程序化场景设计。楼高、轮廓和相对位置服务于驾驶视角辨识，不能据此推断现实地标与赛道的距离。各站地形由道路中心线局部高程、坡度与种子噪声生成，内侧地表随横坡压低。地形属于视觉近似，未用实景测绘核准。

摩纳哥以外的船位按实际生成的船长、船宽和朝向，在船首、船中和船尾两侧共采样六个点，要求各点在程序水面以内、估计水深大于约 0.6 米，并避开地标保留区域。新加坡、亚斯码头和吉达各自采用一组近似停泊方向，其余水域的帆船使用种子随机方向。船位分布仅作游戏场景设计。

帆船基础船型长约 11 米，沿船长使用 9 个截面。主帆和前帆的弯度、扭转沿高度变化。帆船与赛道旗、降雨共用风向，按风向在船体横向的分量估计帆面鼓起幅度和方向。高画质下沿桅杆布置前后和两侧支索，用船位与模拟时钟驱动阵风形变，靠近桅杆和上下帆边时逐渐归零。船底接触阴影按船型缩放，使用程序生成的半透明平面。该效果只用于场景，未模拟船体浮力或接入实况气象。

晴天远景按赛道设置山脊的主方向、起伏和色调。摩纳哥的山脊集中在内陆侧，斯帕和纽博格林以林地覆盖的丘陵为主，赞德沃特、巴林和卢赛尔采用较平缓的沙丘轮廓。蒙扎、墨西哥城和原创云脊山口保留远山积雪。雨天省略远山层，由雾效衔接远景。

三层山脊的移动视差按赛道整体范围和山脊半径限制。近层相对于车身移动较快，远层较慢。坡道上的垂直偏移最多约 29 米。山脚色调从场景雾色渐变至山脊色。

蒙扎、铃鹿、红牛环、墨西哥城和索契在基础视差上叠加逐峰修正。每个方向上的山体距离按各峰在此处的视高度加权，山脚向基础距离渐变。显著的山峰按相同距离比例修正车辆前进、横移和爬坡时的相对位移。山脊仍为连续的缩比环面，无法呈现两座独立山峰相互遮挡的精确变化。

高画质下，山地和林区使用场景初始太阳方向估算山脊各坡面的明暗，背光处加入冷色调。高山雪线按山脊相对高度与坡度推算，陡坡露出更多岩色。没有实时推算当地季节、气温或积雪量。

近处的沙丘使用非对称波形与低频噪声叠加。巴林、卢赛尔、亚斯码头、原创赤砂测试场和赞德沃特分别设置风向与丘间距，波长约 101 到 195 米。林区的洼地、草色和树木密度由同一组噪声控制，让林间空地随谷地延伸。波长、风向和地势均为场景估计值。程序布局按中心距离预留位置，摩纳哥山坡住宅之间至少约 27 米，其他普通城市高楼和非摩纳哥随机船位之间约 39 米。

巴林、卢赛尔和原创赤砂测试场在距道路约 103 到 423 米的缓坡上加入砾石区。高画质下按地形实际高度放置散落石块。颜色和粒径为美术估计。

远处树林沿坡度缩小树冠，在树丛两端对地形采样。摩纳哥、赞德沃特、偏干燥的地中海赛道和湿热赛道分别设定树高区间与色调。山脊方向、植被高度、积雪及天气参数均为美术调校值，尚未对照数字高程模型、气象数据或植被普查资料。

林带下方的静态阴影在组装场景时写入地面顶点颜色。晴天按树高与初始太阳方向偏移，湿地改用较浅的接触阴影。该效果不额外绘制阴影几何，也不随游戏时间改变。

晴雨两档保持相同的地形栅格间距与相位，雨天从晴天范围内按整行整列缩小。林带候选点与树形使用各自坐标确定的种子，降低天气、建筑和停船数量变化对植被分布的影响。画质档位改变时仍会按预算对林带抽稀。

普通城市的建筑高度、体量、屋顶和轮廓按地块坐标固定。超过 640 栋时优先保留离赛道较近的楼群。摩纳哥的坡地住宅单独生成，窗帘和楼层变化也按各自地块生成。雨天可视范围外的远景楼宇仍会省略。

程序化泊位的朝向和尺寸按位置确定，帆船的涂装和游艇的驾驶舱风格也由各自泊位确定。画质与天气改变导致可见分区重新划分时，保留泊位上的船只外观保持一致。

林区缓坡按林带密度、坡向和太阳相对位置混入枯叶与蕨类植被色，向开阔地过渡时逐步回到草甸色。地表植被颜色在组装时生成。

非街道、非椭圆场地在原有护栏外缓坡和远处地形间加入约 9 米宽的过渡带，沿路宽和横坡调整上沿，按地形高程收口。急弯、相邻赛段、近水区域以及高差过大的位置保留原有地面。浅沟为视觉效果，未改变车辆接地与积水计算。

高画质下，草坡与田地使用按坐标生成的短草纹理和较大尺度的枯草斑块。不同地块沿各自的生长方向倾斜。雨天草色加深，草坡接收场景投影。细纹从距镜头约 56 米开始减弱，约 148 米外省略。微小草叶只影响颜色，未加入几何或轮胎碰撞。

高画质下，林带树冠沿赛道旗风向偏摆，阵风逐段掠过树林，雨天增加摆幅。地面使用两组不同尺度的低频位移打散重复纹理，草地与岩面的噪声按贴图边长循环衔接。

远景针叶林与阔叶林各绘制疏密两套树冠。较疏的树丛露出部分树干，各棵树的倾斜程度和冠底高度独立变化。每片林带按坐标和朝向选择图块与水平翻转方向。远景林带用固定种子分层抽取，每组交叉的两片树丛各自计算长宽、夹角和沿坡落差。

斯帕、红牛环、纽北、霍根海姆与沃特金斯格伦使用四套混交林冠，疏密和林梢缺口各有变化。不同林区按相对高度、局部坡向和低频变化调整针阔叶比例。温带林带在栅格间随机偏移后重新采样高程，并避开路面、水域和预留区。植被分布只做地貌近似。

针叶树按树高生成多层下垂枝条与细针簇，阔叶树沿弯曲分叉分别绘制叶团。混交林和针叶林的下层增加灌丛，从暗部的根茎向顶部叶片过渡。这些结构绘制到树冠图集里，与原有林带共用材质和绘制批次。

高画质下的交叉林带水平方向分两段，温带林区增加至四段，垂直方向分两段。林梢起伏和冠顶的曲率随树丛位置变化。顶点按相机与太阳相对位置估算受光方向，向阳一侧偏暖，逆光透过枝叶时加入浅黄绿色。雨天弱化直射光。远景仍使用成片的树冠贴图，未逐棵构建枝叶。

临水林带沿两个交叉方向分别采样近岸水深权重，并在树丛横跨水面时缩窄其宽度。偏斜岸线两侧的收缩程度可以不同。

地形模块生成的普通城市楼群也沿楼体周界和中心采样，圆塔使用外接矩形，地基下探时保留原楼顶高程。高层窗格以约 3.2 米层高、2.6 米窗宽换算。上海、新加坡、巴库、拉斯维加斯、迈阿密、吉达、亚斯码头、墨尔本、蒙特利尔、圣保罗、墨西哥城和雅卡雷帕瓜各自设定楼层变化、圆塔比例及外墙色系，未使用真实建筑登记资料。

US5 与 US9 停车车辆按四个车轮落点分别读取程序地面高程，以四轮平均值设定车身基准并调整各轮垂向位置；该处理用于减少粗略坡面采样造成的悬空或穿地，不代表现场车辆、道路高程或悬架行程的实测复刻。沃特金斯格伦附属建筑的基础裙墙沿建筑周界分段取样并随地面改变高度，建筑平面及坡度仍为场景估计。

### 赛道环境开销

在源码目录运行 `node terrain-check.cjs`。该脚本用 Edge 单独生成三条赛道的地形、水体、远景林带、停车场和附属建筑。每条赛道测试晴雨两种天气、2、1.35 和 0.8 三档画质，沿赛道均匀采样 24 个位置。另可运行 `node --max-old-space-size=32 terrain-check.cjs --geometry`，直接在 Node 中加载原始模块，跳过打包、浏览器、画布绘制和 WebGL。32 MiB 仅为 Node 老生代上限，不限制原生内存和数组缓冲。离线模式另外测试摩纳哥水面与护岸位置、分区法线、三层环状远山闭合、反射开关和着色器文本生成，也检查亚斯码头、新加坡和吉达的艇身及倒影参数。离线共 46 组几何检查，未验证 GPU 编译。三条美洲赛道的高画质测量如下。

| 场景 | 网格 / 独立几何 / 材质 | 含实例的三角面 | 林带 / 林下植被实例 | 几何 / 实例缓冲字节数 | 可见网格数 |
| --- | --- | --- | --- | --- | --- |
| US5 晴 | 114 / 68 / 19 | 666962 | 11004 / 4533 | 8767044 / 1610372 | 62–89 |
| US5 雨 | 139 / 89 / 15 | 515420 | 9346 / 4599 | 5332000 / 1490520 | 46–65 |
| US8 晴 | 57 / 33 / 13 | 458504 | 1202 / 0 | 2058764 / 851092 | 53–56 |
| US8 雨 | 65 / 34 / 10 | 407342 | 1202 / 0 | 950116 / 851092 | 56–64 |
| US9 晴 | 115 / 64 / 19 | 854052 | 3746 / 3434 | 7559236 / 2342876 | 95–103 |
| US9 雨 | 136 / 75 / 16 | 750936 | 2930 / 3434 | 4972348 / 2272576 | 63–104 |

实例数量包含交叉植被面片。缓冲按底层数组去重，未计贴图、渲染器和其他模块。可见网格仅考虑场景分区与距离开关，未进行相机视锥裁剪。数据用于资源回归，无法直接推算显存或帧率。脚本也记录地形分区是否共用顶点属性、各车轮和轮毂的实例数，以及销毁场景时几何、材质和实例网格是否都收到了释放事件。

地形生成时复用原始位置和 UV 数组，颜色数组保留未受树荫影响的参考值。树荫绘制完成后，渲染网格移除未使用的顶点并按分区压缩索引，地面高度采样仍保留原网格。晴天高画质下 US5、US9 分别移除 21591、18644 个未参与绘制的顶点，几何缓冲分别减少 1394376、1059468 字节。建筑和车饰共用盒体，树篱和湖岸石块共用十二面体，拉古纳塞卡的部分远景林带、草丛和栎树共用同一细分平面。共享范围限定在本次生成的场景内。

地形生成时根据全路线视距和加密湖区预先计数，分别为全局、可见性分区及裁剪后水面分配定长索引。道路采样点不超过 32768 个时，最近点编号使用带符号 16 位整数，并保留 `-1` 空值。加密湖区高度查询仅保留纵坐标，不通过子数组继续引用整张旧位置缓冲。林带、林下植被、栎树和停车区按分区暂存每页 64 个实例的矩阵与颜色，转换为最终缓冲时释放暂存页。车辆距离的分区显示阈值不变，没有在驾驶中按帧重建地形。

此前分配调整在 Node 小堆环境下与旧算法逐项核对：20 组合成视距网格共 2417280 个索引，25 个分区的索引与包围体，5000 个湖区插值样本，16268 个实例的矩阵和颜色，以及 20 组水岸几何均相同。此后水岸改为共享交点，远山直接写入定长位置、颜色和索引数组，首尾引用同一列顶点。上表为独立地形模块测量，不能据此推算整场比赛的内存峰值。

另按游戏中的晴天路线网格复算 US5、US9、MC 和 US8，索引分别为 528750、506928、361002 和 90192 项，均与旧版生成顺序一致。US5 和 US9 移除原先全局及分区暂存用的 1057500 和 1013856 个普通数组元素，最终定长索引仍按需保留。最近道路采样点编号缓冲分别减少 213792 和 161856 字节。这些计数不包含驾驶物理、车辆和赛道建筑。

US5 和 US9 的晴天中景环形坡面使用同一列顶点闭合，统一计算法线。中高画质沿环向和径向各取两档距离的相邻高度，将谷地遮蔽写入顶点颜色，计算结束后删除不再参与渲染的法线。离线对照两条赛道的高程数据，环形坡面各保留 32256 个三角面，几何属性及索引合计各减少 201492 字节。低画质每处保留 8640 个三角面，减少 55872 字节。该效果并非实测光照，未增加每帧绘制批次。

两条赛道的背景林带沿底边按不超过 4 米的间隔采样地形，遇到悬空时向下延伸底边并保持面片顶部高度。离线合成面片在两张高程网格上总计核对 557352 个采样点，不代表现场植被分布。地形测试脚本另检查实际生成的林带实例与地表接触、远山顶点及环面闭合情况。

每个停车场场景共用一张 2048 × 2048 路面图，随着地表材质释放。十八组回归分别验证每张停车场路面图和水域反射高度图都只触发一次释放事件。高画质 US5、US9 的反射高度图分别使用 258804、475076 字节。高画质下另逐轮核对停放车辆轮胎底部中心在场景中的位置与程序地面采样值，回归容差 0.1 毫米，仅用于验证矩阵和插值计算的一致性。马丁斯维尔的停车区按场边道路轴向布置，原表第五列仅用于地形高程。

停车场和上海、银石、保罗·里卡德的道路及机场画布在地表材质首次使用时生成，材质释放后将对应画布尺寸归零。后三张图的基础像素共 20 MiB，不再跨赛道缓存。水面波纹保持 512 × 512、5500 条曲线和原来的过滤设置，按 64 行一段绘制灰度，再将唯一用到的亮度写入单通道贴图。基础级像素从 1048576 字节减为 262144 字节，不含多级纹理和驱动开销。土壤、岩壁和干泥纹理直接写入贴图数据，省去完整中间画布。

Node 对照验证了四张程序地表图的 3407872 字节以及八段波纹共 6508 次含边界重复的画线参数；模拟材质编译和销毁逐一核对了 24 张画布的生命周期。这些结果不等于浏览器光栅化对照或实际内存峰值。地形测试脚本另检查波纹尺寸、像素明暗和停车画布释放。

加上 `--gpu` 参数后，脚本还会使用同一个 WebGL 渲染器，在三档画质的晴雨天气下分别绘制起点及其后三个等分点的视角。视点位于路面上方 12 米，测试分辨率固定为 360 × 202。高画质晴天时 US5 每帧 27–42 次绘制，US9 每帧 34–54 次。雨天时分别为 21–34 次和 24–58 次。每次销毁场景后监测渲染器注册的几何体数量是否归零，跨场景复用的通用贴图仍保留在缓存中。测试允许使用软件渲染。

Wolf Hill 的两处停车区之间增加一条横向通道，路宽按场景估计。停车车辆避开横道中心两侧各 6.1 米，车底和四轮分别计算接触阴影的透明度。沃特金斯格伦的附属建筑按四面墙分段，在每段两端和中点取样，屋面排水管根据各自位置读取地面高程。

Wolf Hill 停车区路面标线由着色器按约 3.05 米车列间距和 5.04 米标线长度绘制，避免一像素级离散纹理在远处变成色块；赛道专项同时核对横向通道纹理连续，以及标线依旧可区分。

停车车辆的轮胎和轮毂共用一个带顶点色的几何体，每个车轮保留原来的 64 个三角面。每条赛道增加一个顶点色材质，几何缓冲增加 2272 字节。高画质下，US5、US8、US9 的实例缓冲分别减少 108064、223168、183744 字节。

停车区的背景车辆使用七道车身截面和六道玻璃截面。车壳材质绘制前后灯、牌照和格栅，车窗材质绘制边框和立柱。细节随车辆尺寸变化，未对每辆背景车单独建模。相对于旧的五道车壳截面和梯形车窗，每辆多用 76 个三角面，实测绘制次数相同。

`--gpu` 模式会在首次遍历后更换加载顺序，再次生成三条赛道，逐次确认场景销毁后的几何体数量归零，贴图数量维持在首次遍历结束时的水平。本轮复测保留了 11 张共用贴图。该结果仅覆盖地形模块在测试视角下上传给渲染器的资源。

### 路外边坡

路外边坡使用与道路相同的 `roadHeight`，包含变宽路段和退让护栏的高度修正。晴天高画质下，US5 与 US9 原有固定宽度算法在已生成的坡脚采样点上分别偏离道路函数最多约 18.2、21.6 厘米；新算法的图形顶点与道路函数差异均小于 0.1 毫米。这是游戏内几何的一致性检查，不代表真实道路测绘精度。测试单独调用地形模块，未包含完整场景在 US9 螺旋弯处对部分边坡的额外拟合。

`node terrain-check.cjs --banks` 另用 `world.js` 的 `racetrack` 构建 US9 赛道，覆盖三档画质及晴雨天气。脚本将额外拟合的坡脚与道路前后两段的边缘顶点比较，并逐点检查其余路外边坡能否与道路衔接。六组中每组包含 1415 至 1457 个拟合位置和 810 至 871 道接续横截面。未发现重复铺坡，顶点间的三维坐标差最大低于 0.034 毫米。此项仅检查场景网格，不模拟行驶或车辆碰撞。

同一分区的连续坡面复用五点横截面，跨分区和起终点则共用两侧的平均法线并对齐纹理相位。晴天高画质下，US5 的 3336 段边坡仅需 3383 个横截面，US9 的 1793 段仅需 1824 个，分别节省 723580、387640 字节几何缓冲。三角面与基础绘制次数不变。

中高画质下，草叶、枯草、岩层和裂隙的程序纹理也用于计算受光法线。程序在生成纹理时从相邻高度求取两个方向的梯度，跨边界循环采样，红蓝通道编码梯度，绿色通道保存线性亮度。近景山壁还会混合一层更细的矿物风化纹理，远处淡出，复用原纹理，不新增网格或绘制批次。该效果不改变车轮接触面或地表轮廓。

拉古纳塞卡内场旱季的干湖床会遮罩枯草材质。黏土干裂纹理的两种尺度共用同一张程序贴图，接近当前水位时裂纹逐渐变浅，并沿模拟的旧水位线留下浅色沉积。水线依据场景估计值，不是现场采样。

运行 `node terrain-check.cjs --relief` 可单独观察 MC 岩壁、US5 草地、US9 干草坡与退水湖床的近景。脚本在 960 × 540 和 390 × 844 两种视口下分别比较启用与关闭局部法线、相机横移 30 厘米前后的像素，并输出横移后的 JPEG。截图仅含地形材质、斜向阳光与半球光，不是完整的赛道实景图或比赛截图。
