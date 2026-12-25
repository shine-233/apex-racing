# 赛道几何与精度

游戏以米为单位。赛道脚本根据直线、圆弧、地图或手绘控制点生成中心线，按标称圈长缩放，再以约 3 米间隔采样。里程按平面中心线计算，起伏会略微增加三维路程。车手走线不同，实际行驶距离也会变化。

沃特金斯格伦与拉古纳塞卡的地图折线先按约 3 米的弧长间隔重采样，再沿闭合路线做两种尺度的高斯加权。根据附近转向幅度缩短急弯处的平滑距离，主核最大标准差为 17 米。较宽的核用于补偿弯道向内收缩。曲率和默认横坡由处理后的中心线派生，个别弯道按车手资料另行调整。水平线形仍属地图拟合，未用实测弯道半径校准。

## 沃特金斯格伦 US5

[PCA Potomac 车手指南第 51 页](https://pcapotomac.org/attachments/article/490/Watkins_Glen_Long_Version.pdf#page=51)提到七号弯过弯心后仍然上坡，但横坡趋平。[NNJR 指南第 13 页](https://nnjr-pca.com/wp-content/uploads/2017/07/Watkins-Glen-Turn-by-Turn.pdf#page=13)说明九号弯与短赛道共用路面，横向平坦。模型将 3,354 至 3,432 米及 4,257 至 4,383 米两段横坡设为零，前后用余弦过渡，保留原始纵坡。区间与过渡范围为估算。

以西经 76.928828°、北纬 42.341046° 为计时线参考点，起步方向为真北顺时针约 3.64°。`watkins-data.js` 的中心线来自 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，按 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供。5,471.27 米地图折线经加密、平滑后缩放至 5,430 米。路面高程由 USGS 3DEP 的 544 个样点生成，两处下穿通道按桥面插值。弯心、路宽和横坡为估算。

包含 Boot 长环线及 Inner Loop。保留 1 至 11 弯号，游戏内用 4A 至 4D 区分 Inner Loop 的四次转向，便于逐段练习。改线后的成绩单独保存，旧版圈速不参与比较。

## 拉古纳塞卡 US9

起点为西经 121.7566371°、北纬 36.5864582°，起步方位为真北顺时针 216.326°。`laguna.js` 的 `centerline` 储存局部坐标，单位为分米，来自 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，按 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供。原始闭合折线约 3,600.3 米。起点前方的突变经过修圆，中心线加密平滑后按 3,602 米缩放。

沿原始折线每 10 米采集一次 USGS 3DEP 高程，共 361 个样点，最后一点接近计时线。采用前 360 个点循环做五点加权平滑，用三次 Hermite 曲线连接各点。路面相对计时线的高差约 55 米。真实路面坡度、路宽和横坡仍需实地测量校准。8A 单独占一个弯心，后续弯号保持 9、10、11。

山顶至 9 号弯改用[赛道方公布的螺旋弯数据](https://www.weathertechraceway.com/pages/track-information)约束纵断面。以 2,441 米处为入口，137.16 米内下降 17.9832 米，至 9 号弯累计下降 33.2232 米。左右弯心分别使用 12% 和 18% 下坡。各节点里程由地图估算，车辆运行时按约 3 米间隔的路面采样计算坡度。

| 赛道 | 标称圈长 | 设计峰谷差 | 建模依据 |
| --- | ---: | ---: | --- |
| 马丁斯维尔 | 846.515 m | 1.78 m（估算） | [赛道资料](https://en.wikipedia.org/wiki/Martinsville_Speedway)列出 0.526 英里、弯道横坡 12°、直道无横坡。估计直道长 243.84 m，路宽 16.764 m，以左右对称半圆闭合。混凝土弯道内线与沥青外线根据公开描述分区。 |
| 代托纳三椭圆 | 4,023.36 m | 3.34 m（估算） | [赛道资料](https://en.wikipedia.org/wiki/Daytona_International_Speedway)列出的前段 3,800 英尺、背直 3,000 英尺，起终点区、四个弯心和背直横坡分别为 18°、31°、3°。前段中部以 500 m 圆弧连接两侧切线，按闭合条件求出弧角与两端弯道半径。假定路宽 40 英尺，横坡绕内侧边线变化，过渡位置和高程为估算。 |
| 印第安纳波利斯椭圆 | 4,023.36 m | 0 m（中心线假设） | [IndyCar](https://www.indycar.com/Schedule/2025/Indianapolis-500) 给出四弯倾角 9°12′。按[赛道几何资料](https://en.wikipedia.org/wiki/Indianapolis_Motor_Speedway)将两段 0.625 英里长直道、两段 0.125 英里短直道与四段 0.25 英里圆弧首尾相连。假定起终点在主直道中点，宽度按直道 50 英尺、弯道 60 英尺估算，宽度与横坡过渡为余弦插值。终点砖带宽一码，砖纹为程序绘制。 |
| 蒙扎 | 5,793 m | 12.8 m | 主直道 1,194.4 m，Biassono 约 R300，Lesmo 两弯 R75、R35，末弯以三段渐增半径连接 |
| 上海 | 5,451 m | 7.4 m | T1–4 和 T11–13 螺旋弯组、1,170 米后直道与 T14 右发夹 |
| 斯帕 | 7,004 m | 102.2 m | 19 个弯按直线和圆弧连接，Eau Rouge 谷底后上坡，Malmedy 附近最高，随后朝 Paul Frère 下坡 |
| 铃鹿 | 5,807 m | 40.4 m | 按 18 弯设计圆弧和直道，130R 由两段圆弧连接，八字交叉按上下层路面处理 |
| 纽博格林北环 | 20,832 m | 约 300 m | 240 个手绘控制点，34 个地段提示。纵坡在 Breidscheid 和 Hohe Acht 分别达到最低与最高点 |
| 勒芒 | 13,626 m | 25.4 m（估算） | 24 个地段提示，包含长直道的两组减速弯、Mulsanne、Indianapolis、Arnage、Porsche 和终点前组合弯 |
| 摩纳哥 | 3,337 m | 42 m | 19 个转向提示，含酒店发夹、Portier、隧道和游泳池弯。隧道按道路切线分段 |
| 银石 | 5,891 m | 11.3 m | 18 个弯道提示，包括 Maggotts、Becketts、Chapel 和 Club 组合弯 |
| 红牛环 | 4,318 m | 63.5 m | 10 个弯道提示，先向山顶发夹爬升，随后下坡进入中速弯组 |
| 美洲赛道 | 5,514 m | 30.9 m | 20 个弯道提示，包括起步上坡发夹、连续变向、后直道和塔旁三连右弯 |
| 英特拉格斯 | 4,309 m | 43 m | 15 个弯道提示，包括塞纳弯、湖岸下坡和终点前爬坡 |
| 巴林 | 5,412 m | 16.9 m | 15 个弯道提示，第四弯附近达到最高点，随后进入山坡组合弯 |
| 巴库 | 6,003 m | 26.8 m | 20 个弯道提示，城堡窄道最窄处 7.6 米，13 号弯达到最高点，16 号弯出口至起跑线约 2.2 公里 |
| 维伦纽夫 | 4,361 m | 5.2 m | 14 个弯道提示，含塞纳 S 弯、协和桥下穿、10 号弯发夹与冠军墙前减速弯 |
| 匈牙利环 | 4,381 m | 34.7 m | 14 个弯道提示，沿下坡至三号弯谷底，经过山脊盲弯和中段连续变向回到主直道 |
| 巴塞罗那 | 4,655 m | 29.6 m | 2007–2020 年 16 弯布局，保留终点前减速弯，最低点位于一号弯，最高点位于十二号弯出口 |
| 雪邦 | 5,543 m | 22 m | 15 个弯道提示，含首段连续回转、两条平行直道和最后发夹，赛道宽度 16–22 米 |
| 亚斯码头 | 5,281 m | 10.7 m | 2021 年改造后 16 弯布局，含发夹、减速弯、码头高速弯和酒店弯组，峰谷差借用改造前数据 |
| 阿尔伯特公园 | 5,278 m | 2.6 m | 14 个弯道提示，湖边长弧、九号和十号组合弯与终点前慢速左弯 |
| 新加坡滨海湾 | 4,928 m | 5.3 m | 19 个弯道提示，覆盖安德逊桥附近窄道、发夹和海滨回程 |
| 墨西哥城 | 4,304 m | 2.8 m | 17 个弯道提示，含长直道、连续 S 弯和体育场回转 |
| 霍根海姆 | 4,574 m | 4.3 m | 17 个弯道提示，路宽 12–18 米，含 Parabolika 长弧、Spitzkehre 发夹和体育场段 |
| 索契 | 5,848 m | 1.9 m | 18 个弯道提示，含奥林匹克广场旁持续左转的三号弯和末段减速弯 |
| 伊莫拉 | 4,909 m | 30.3 m（估算） | 19 个弯道提示，含 Tamburello、Tosa、Acque Minerali 和 Rivazza |
| 纽博格林 GP | 5,148 m | 49 m（估算） | 16 个弯道提示，Arena 低速区、Dunlop 发夹和 Schumacher S 上坡 |
| 赞德沃特 | 4,259 m | 15 m（估算） | 14 个弯道提示，Hugenholtz 和 Arie Luyendyk 末弯采用 18° 横坡 |
| 波尔蒂芒 | 4,653 m | 31.8 m（估算） | 15 个弯道提示，含连续翻坡和 Galp 高速末弯 |
| 穆杰罗 | 5,245 m | 36.4 m（估算） | 15 个弯道提示，Poggio Secco 最高，Arrabbiata I 最低，从 Correntaio 下坡进入 Biondetti |
| 保罗·里卡尔 | 5,842 m | 21.3 m（估算） | 15 个弯道提示，含 Mistral 中段减速弯和 Signes 高速右弯 |
| 伊斯坦布尔公园 | 5,338 m | 40.1 m（估算） | 14 个弯道提示，路宽 14–21.5 米，八号弯沿下坡长弧叠加四段起伏曲率 |
| 马尼库尔 | 4,411 m | 19.7 m（估算） | 17 个弯道提示，含 Adélaïde 发夹和终点减速弯，路面宽度 10–18 米 |
| 埃斯托里尔 | 4,182.72 m | 18.625 m（估算） | 按[场方技术数据](https://www.circuito-estoril.pt/en/technical-data/)使用中心线里程，主直道 985.686 m，9 右弯、4 左弯。主直道及 T1–3、T11–13 宽 14 m，T4–8 宽 10 m，T9–10 宽 18 m。最大上坡 6.75%，最大下坡 5.56%。弯位和半径按[布局示意图](https://commons.wikimedia.org/wiki/File:Estoril_track_map.svg)目测拟合，纵坡位置为估算。新布局使用独立圈速记录。 |
| 吉达滨海 | 6,175 m | 3 m（估算） | 27 个弯道提示，含滨海连续变向和第 13、27 号弯回转 |
| 迈阿密 | 5,412 m | 5.8 m（估算） | 19 个弯道提示，含连续变向、立交附近窄道和后直道发夹 |
| 卢赛尔 | 5,380 m | 3.5 m（估算） | 16 个弯道提示，含连续三个高速右弯和主直道 |
| 拉斯维加斯大道 | 6,201 m | 12.9 m（估算） | 17 个弯道提示，含球馆周边弯道与大道高速段 |
| 印第安纳波利斯 GP | 4,192 m | 2.9 m（估算） | 13 个弯道提示，场内低速组合弯接入椭圆外圈 |
| 沃特金斯格伦 | 5,430 m | 约 44 m（地面高程拟合） | 15 个弯道提示，含 Inner Loop、Outer Loop 和 Boot，组合弯逐弯提示 |
| 卡拉米 | 4,529 m | 40 m（估算） | 16 个弯道提示，含山顶和 Mineshaft 下坡 |
| 雅卡雷帕瓜 | 5,031 m | 2.29 m（估算） | 11 个弯道提示，参考 1978–1995 年原始大奖赛版本 |
| 布宜诺斯艾利斯 | 4,322 m | 4.9 m（估算） | 16 个弯道提示，含场内连续回转和发夹 |
| 马德里 | 5,414 m | 21.4 m（估算） | 22 个弯道提示，第 7–9 弯下坡。La Monumental 按 [MADRING](https://www.madring.com/en/circuit) 的 24% 横坡换算为约 13.5°，过渡区里程为估算 |

表中路线设置了独立的路宽和纵坡曲线。弯道提示以游戏内生成路线的里程为准。发车线位置、分段点、转角、部分半径、控制点，以及局部路宽、坡度和倾角均由程序拟合。北环和勒芒的提示仅标注选定的地段，里程和弯心为估算值。当前没有逐点测绘、激光扫描或实车遥测数据，无法给出各位置的横向和高程误差，精度不支持宣称逐点 1∶1 复刻。

部分场地参考 2016 年报道中的峰谷差，此后调整过布局，实际标高和坡度会有差异。地段名称包括真实弯名和描述性称呼，提示编号不保证对应官方编号。

程序为赞德沃特两处大倾角弯、上海 T13、印第安纳波利斯椭圆外圈、马德里长弧、吉达 T13、亚斯码头 Marsa 和北环两处碗形弯单独设定横坡。横坡围绕中心线倾斜，沿纵向平滑过渡，在同一截面内按固定坡度计算。赞德沃特 Hugenholtzbocht 与 Arie Luyendykbocht 均采用 [场地方弯道说明](https://www.circuitzandvoort.nl/en/corners/)记录的最大 18° 倾角；其他数值为模拟设计值。真实弯道不同线路之间的倾角和路拱变化仍有待测绘。

赛道地标由程序现场搭建，例如蒙扎旧高架、斯帕山屋、铃鹿摩天轮、北环人行桥、摩纳哥隧道、新加坡安德逊桥、亚斯码头酒店网壳、迈阿密跨线桥和拉斯维加斯球幕。地标形状与位置根据驾驶视觉效果设计，未按建筑图纸复原。

四条自定义路线均有独立的纵坡和路宽曲线。潮汐湾、云脊山口、赤砂测试场的设计高差分别为 8.71 米、74.1 米和 6.18 米。青岚环道（A04）全长 2,110 米，纵坡控制点从起点以下 3.6 米到起点以上 7.2 米。四条路线的起点都位于首段直道约 41% 处。系统以三点曲率估计局部半径，自动选取显著转向点，按半径给出急弯、中速弯和高速弯提示。提示用于提前辨识弯型。实际过弯速度还取决于车辆、轮胎和天气。

## 蒙扎参考与估算

从[蒙扎官网的赛道说明](https://www.monzanet.it/en/circuit/)取用主直道 1,194.40 米、Biassono 约 300 米半径、第二组减速弯出口至 Lesmo I 约 200 米，以及 Lesmo 两弯 75 米和 35 米半径。官网称 Serraglio 是半径超过 600 米的缓左弯，之后下穿旧椭圆北弯。模型选取 780 米半径，在游戏里程约 3,027 米处搭建斜交桥。Alboreto 采用 81、121、183 米三段渐扩半径，具体取值由闭环几何约束确定。

查看[官网平面示意图](https://www.monzanet.it/wp-content/uploads/2021/07/autodromo-monza-home-static-map-alboreto.png)可见，第二组减速弯改变了前后直道的方向，旧椭圆跨越 Serraglio 至 Ascari 的直道，Ascari 出口直道与发车直道近乎平行。模型将最后两条直道的轴线夹角设为约 0.5°。示意图的绘制比例、图中建筑和道路边缘均未用作测量基准。

[F1 赛道高差专题](https://www.formula1.com/en/latest/features/2016/10/highs-and-lows---which-f1-track-has-the-most-elevation-changes-.html)记载 T7 和 T8 之间明显下凹，驶向末弯的直道下坡，发车直道略微上坡。模型在 3,027 米处到达最低点，峰谷差 12.8 米。Ascari 和 Alboreto 的弯道过渡采用加权平滑，过渡后的局部半径与原始圆弧有少量差异。

另查看 F1 公开的[意大利站起步车载页面](https://www.formula1.com/en/video/2026-italian-grand-prix-best-race-start-onboards.1875674926891288757)和[意大利站车载片段页面](https://www.formula1.com/en/video/top-10-onboard-moments-2026-italian-grand-prix.1875770896531328684)的预览帧。画面可见围栏后的树木、看台、独立视频屏、红白绿路肩、路边蓝色细线和浅色砂石。模型在主要制动区和弯道加入蓝色窄线、路肩收边和接缝。预览帧只用来观察外观，未逐帧分析视频，也未据此测算地标位置、转角、纵坡或车速。

## 铃鹿参考与估算

[官方赛道指南](https://www.suzukacircuit.jp/eng/course_s/)列出四轮赛道长 5,807 米、宽 10–16 米、共 18 弯。[官方看台示意图](https://www.suzukacircuit.jp/eng/course_s/img/seat-map.jpg)显示 T9 至 T10 与 T14 至 T15 两段直道斜交，发夹弯后经 T12 连到两段 Spoon。模型按上述顺序手工拟合直线和圆弧，在游戏里程约 2,610 米与 4,691 米处斜交，锐角约 55°。130R 采用 85 米和 340 米两段半径。交叉里程、角度、桥墩尺寸、路宽变化位置和弯心均按模拟需要设定，示意图不能用于测量。

[铃鹿官方赛道指南 PDF](https://www.suzukacircuit.jp/eng/course_s/pdf/suzuka_courseguide.pdf)第 1 页给出全圈高程图和四段分区，第二页说明逆倾弯（T6）路面实际上接近平坦。模型里该弯中段的横坡回到零，前后逐渐过渡到常规横坡。分区元数据按官方列出的前 3 段长度 1,658、936、2,130 米累加，末段以标称圈长 5,807 米为准，较 PDF 单独标出的 1,084 米短 1 米。分区不是 F1 的三段计时线。高程参考第 1 页图中的峰谷顺序，按游戏内地标重新定位，以 [F1 高差专题](https://www.formula1.com/en/latest/features/2016/10/highs-and-lows---which-f1-track-has-the-most-elevation-changes-.html)记录的 40.4 米高差为约束。最低点在 T1 与 T2 之间，最高点在 Spoon 出口后；两层立交的中心线高差设为约 9.8 米。局部坡率和倾角、采样里程和立交净空没有实测。

## 摩纳哥和美洲赛道纵坡

根据上述 F1 高差专题，摩纳哥从 Sainte Dévote 爬升至 Casino 广场，在 La Rascasse 前降至最低点，全圈高差 42 米。美洲赛道最低点位于 T19 和 T20 之间，越过起终点线后继续向 T1 最高点爬升，总高差 30.9 米。两条路线采用分段三次曲线，跨线坡度分别设为 +0.8% 和 +2.1%。中间坡率、峰谷的精确里程和高程相对发车线的偏移量为模拟估算。

## 英特拉格斯、匈牙利环和巴塞罗那纵坡

三条路线依据 [F1 高差专题](https://www.formula1.com/en/latest/features/2016/10/highs-and-lows---which-f1-track-has-the-most-elevation-changes-.html)记载的高差和高低点顺序拟合。英特拉格斯从起终点线继续上行至 T1 前的坡顶，经塞纳 S 弯持续下降至 T5，峰谷差 43 米。匈牙利环从起终点直道下行，T3 到达谷底，随后以不同坡率缓升，全圈高差 34.7 米。巴塞罗那沿用 2016 年布局，T12 出口后到达高点，经过末段减速弯和发车直道持续下行至 T1，落差 29.6 米。各段坡率、控制点具体里程和局部高程均为估算。

## 巴库、雪邦和巴林纵坡

[F1 高差专题](https://www.formula1.com/en/latest/features/2016/10/highs-and-lows---which-f1-track-has-the-most-elevation-changes-.html)记载巴库从老城 T8 一带爬升，在 T13 达到最高点，向海滨回落 26.8 米。模型将最陡的上坡安排在城门后的连续变向区，最后一段海滨直道保持平缓。雪邦 T3 到 T11 的高差按 22 米拟合，中段保留两次起伏。巴林在 T4 到达全圈最高点，距起终点线约 15 米高差，全圈高差设为 16.9 米。局部坡度、各坡段长度和所在里程为近似值，模型高程均以发车线为基准。

## 上海参考与估算

[上海赛道概述](https://en.wikipedia.org/wiki/Shanghai_International_Circuit)将 T1–4 和 T11–13 描述为两组螺旋弯，并给出 T13 与 T14 之间的直线长度 1.170 公里。模型将这段直道固定为 1,170 米，弯道采用分段圆弧近似。第一组右弯半径从 188 米缩至 85 米、44 米，T13 从 78 米放宽到 141 米，叠加渐变横坡。这些局部半径、横坡和过渡点为模拟设计值。

根据 [F1 赛道高差专题](https://www.formula1.com/en/latest/features/2016/10/highs-and-lows---which-f1-track-has-the-most-elevation-changes-.html)，高点位于 T2，低点位于后直道。模型将 T2 弯心设为 +3.5 米，在后直道的 3,990 米处降至 −3.9 米。两组螺旋弯做曲率平滑。1,170 米指平滑前的直线段，平滑和统一圈长缩放后，实际直线区间略有变化。

## 亚斯码头和霍根海姆

同一篇 2016 年 F1 专题将亚斯码头 T3 描述为高出最低点 10.7 米的峰顶，并提到霍根海姆 T6 发夹前的轻微上坡。亚斯码头按 2021 年布局模拟，T2 至 T4 做平滑过渡，沿用旧版的高差。霍根海姆沿 Parabolika 逐渐爬升，体育场末段 T14 至 T17 平滑连接。两条路线的爬坡长度、坡度和高程控制点位置均为估算。

## 穆杰罗和马尼库尔

[穆杰罗官网逐弯介绍](https://mugellocircuit.com/en/the-track/tracks-description)将最高点标在 Poggio Secco，最低点标在 Arrabbiata I，并提到从 Correntaio 下坡进入 Biondetti。模型在这三处用弯心里程控制坡顶、谷底和下坡。全圈 36.4 米起伏、路宽和局部坡度沿用模拟估算。

[马尼库尔官网技术资料](https://www.circuitmagnycours.com/en/piste-grand-prix/)给出 4,411 米圈长、17 个弯和 10–18 米路宽。游戏在 Adélaïde 发夹设 18 米宽，在终点前减速弯收至 10 米。官网没有逐弯宽度表，最宽和最窄处的里程、各弯宽度及 19.7 米高差均为估算。

[霍根海姆官网技术资料](https://www.hockenheimring.de/en/info/hockenheimring/data-facts/)给出现行大奖赛路线 4,574 米和 12–18 米路宽。模型将尖锐的 Spitzkehre 和 Sachs 弯收至 12–13 米，主直道及起终点处设为 18 米，其余弯间按连续曲线过渡。逐段宽度仍是模拟估算。

上述两条路线沿圈长按弯心设置横断面。每处记录高程、纵坡和路面全宽。高程采用三次 Hermite 插值，宽度采用余弦过渡。组合弯做曲率平滑，弯心里程沿用平滑前的几何值。路面宽度不含路肩和缓冲区。

## 波尔蒂芒

[F1 葡萄牙站介绍](https://www.formula1.com/en/racing/2021/portugal/circuit)给出 2021 年布局圈长 4,653 米，并提到驶入 Galp 末弯前的急下坡。游戏保留这个 15 弯版本。[赛道官网](https://autodromodoalgarve.com/the-park/racing-track/)列出的技术参数对应 4,684 米、16 弯版本。模型借用该版的 14 米路宽、18 米主直道宽，设置 6.2% 的上坡和 12% 的下坡，并限制横坡在 8% 以内。局部坡率位置、宽度过渡、适用布局和全圈 31.8 米高差均需要进一步测绘核对。

## 伊斯坦布尔公园

[赛道概述](https://en.wikipedia.org/wiki/Istanbul_Park)给出 5,338 米圈长、14 个弯、14–21.5 米路宽，并描述 T1 是主直道后的下坡左弯。[F1 土耳其站介绍](https://www.formula1.com/en/racing/2021/turkey/circuit)描述 T8 为多个弯心相连的下坡左弯。模型把 21.5 米宽度放在 T1，其余弯道路宽在 14–15.7 米之间。T8 沿下坡加入四段曲率变化。峰谷差 40.1 米、各弯具体宽度与纵坡为模拟估算。

## 赞德沃特弯道横坡

[场地方弯道说明](https://www.circuitzandvoort.nl/en/corners/)确认 Hugenholtzbocht 改建为外侧更高的渐进横坡，最高 18°；Arie Luyendykbocht 为 15–18° 倾斜，网页还提到局部最大坡率 32%。模型将两个横坡区间放在对应弯道，并沿起弯与出口方向渐入、渐出。路面横断面仅模拟单一平面坡角，尚未表现 Hugenholtz 内外侧横坡差异和 Arie Luyendyk 沿弯变化。

## 蒙特利尔、墨尔本和墨西哥城

[加拿大站介绍](https://www.formula1.com/en/racing/2025/canada/circuit)提到重刹减速弯、发夹和冠军墙。模型在 T3–4、T8–9 和 T13–14 引入曲率过渡。蒙特利尔的峰谷差按 2016 年 F1 高差专题设为 5.2 米。墨尔本沿用旧布局的 2.6 米高差，最低点在发车直道。模型按[澳大利亚站介绍](https://www.formula1.com/en/racing/2025/australia/circuit)中的弯道编号，在 T1–2 和湖边的 T9–10 平滑连接。墨西哥城的高海拔与赛道自身的起伏分开处理，模型在 T1–3 和 T7–11 平滑连续转向，峰谷差 2.8 米。三条路线均以发车线为零点，局部高程、坡度和过渡位置为估算。

## 斯帕纵坡和弯道过渡

[斯帕官网赛道史](https://www.spa-francorchamps.be/en/the-circuit)在 1939 年的条目中记载拉迪永坡度为 17%，也说明了山脚下的红水溪从赛道下方穿过。[F1 赛道高差专题](https://www.formula1.com/en/latest/features/2016/10/highs-and-lows---which-f1-track-has-the-most-elevation-changes-.html)给出全圈高差 102.2 米，最高点在 T7 Malmedy，随后一直下行至 T15 Paul Frère。

模型把谷底放在 T2 弯心，高程相对发车线为 −31.6 米。离开谷底 62 米后坡度升至 17%，保持 120 米，再用 68 米逐渐放缓至 2%，进入凯默尔直道。T7 高程为 +70.6 米。从 T7 到 T15 用连续负坡度连接中间弯组，避免每经过一个高程节点就出现短暂平路。T2 至 T4 的平面中心线按 3 米间隔重采样，每个采样点取前后各 24 米的三角加权平均，以缓和直线与圆弧、相反转向圆弧之间的曲率突变。提示位置沿用原始圆弧里程。

17% 取自历史资料。现代赛道的局部坡度、最陡区段长度、谷底位置和圆弧过渡距离均为模拟估算，未经实测校准。

## 银石、纽博格林、伊莫拉和勒芒

- [F1 银石高差说明](https://www.formula1.com/en/latest/features/2016/10/highs-and-lows---which-f1-track-has-the-most-elevation-changes-.html)记载高差 11.3 米及从 Stowe 出口向 Vale、Club 下坡。模型以 +6.7 至 −4.6 米拟合这一下坡，并对 Maggotts、Becketts 至 Chapel 的连续转向做局部平滑。
- [纽博格林北环官网](https://nuerburgring.de/info/nuerburgring/race-tracks/nordschleife?locale=en)给出约 300 米高差、73 个弯，以及通往 Hohe Acht 的最大 18% 上坡和 Fuchsröhre 的最大 11% 下坡。游戏只标出 34 个代表地段。模型在 Hohe Acht 前 190 米至 100 米之间保持 18% 上坡，随后逐渐放缓到坡顶。Aremberg 至 Fuchsröhre 之间先逐渐加陡，再维持 11% 下坡，最后放缓到谷底。Karussell 和 Kleines Karussell 的横坡跟随地标位置，峰值分别设为 17° 和 10°。峰值段起止位置及每个地标高程为模拟估算，未用路线测量数据校准。
- [纽博格林 GP 官网](https://nuerburgring.de/info/nuerburgring/race-tracks/grand-prix-track?locale=en)给出 5.148 公里圈长。模拟在 Dunlop 一带设低点，上坡进入 Schumacher S，沿组合弯做曲率过渡。49 米高差和坡段均沿用场景设计值。
- [F1 伊莫拉赛道介绍](https://www.formula1.com/en/racing/2025/emiliaromagna/circuit)给出 4.909 公里圈长和 Acque Minerali 至 Variante Alta 的上坡说明。模型在 Acque Minerali 三弯做连续过渡，谷底后沿山坡爬升。全圈 30.3 米高差为估计值。
- 勒芒赛事方的[测试台报道](https://www.24h-lemans.com/en/news/ford-racing-recreates-a-lap-of-the-24-hours-of-le-mans-circuit-60925)和[赛道路面施工说明](https://www.24h-lemans.com/en/news/mulsanne-straight-resurfaced-from-daytona-chicane-to-mulsanne-corner-59875)确认了 13.626 公里圈长、Mulsanne 直道和末端制动区。模型在 Dunlop 至 Esses、Porsche 至 Maison Blanche 平滑连续转向。全圈 25.4 米高差、施工路段起止里程、弯道半径和局部起伏均没有测绘数据。

上述线路的局部坡率、弯道平滑区间和地标里程均为模拟值，平滑过渡会让弯道提示与实际曲率峰值略有偏移。

## 红牛环纵坡参考与估算

[红牛环官网赛道介绍](https://www.redbullring.com/en/track/red-bull-ring-f1-motogp-track/)给出最大上坡 12%、最大下坡 9.3%。[F1 2016 年赛道高差专题](https://www.formula1.com/en/latest/features/2016/10/highs-and-lows---which-f1-track-has-the-most-elevation-changes-.html)记载总高差 63.5 米，最低点在起终点直道，到文中第 2 弯已爬升 63.3 米。模型按旧编号的山顶发夹对应本游戏第 3 弯处理。

模型以发车线高程为零，将低点设在第 4,140 米处（−3.56 米），山顶发夹弯心设在第 1,469 米处（+59.74 米），最高点设在第 1,500 米处（+59.94 米）。最大上坡位于山顶发夹前，最大下坡位于末弯前。用各节点的高程和坡度作三次 Hermite 插值，跨过起终点线时保持 4% 上坡。除总高差、至发夹的爬升量和极限纵坡外，节点的里程、高度、坡度和极限坡段长度均为估算。游戏使用约 3 米采样间隔，车辆所处的局部坡度会随切线平滑和弯道曲率略有变化。

## 数据参考

- [蒙扎赛道官网](https://www.monzanet.it/en/circuit/)列出圈长、路宽、直道及部分弯道半径。
- [铃鹿赛道官网](https://www.suzukacircuit.jp/eng/course_s/)列出四轮布局的圈长、路宽与弯数。
- [Formula 1 赛道高差专题](https://www.formula1.com/en/latest/features/2016/10/highs-and-lows---which-f1-track-has-the-most-elevation-changes-.html)列出各场地最高与最低点的落差。
- [巴库街道赛道概述](https://en.wikipedia.org/wiki/Baku_City_Circuit)提供老城窄道宽度、海滨路段长度与主要地标位置描述。
- [马德里](https://en.wikipedia.org/wiki/Madring)与[雅卡雷帕瓜](https://en.wikipedia.org/wiki/Aut%C3%B3dromo_Internacional_Nelson_Piquet)的赛道概述用于确认圈长、版本和弯数。
- [维伦纽夫赛道概述](https://en.wikipedia.org/wiki/Circuit_Gilles_Villeneuve)提供协和桥、10 号弯发夹、冠军墙等位置描述。
- [巴塞罗那](https://en.wikipedia.org/wiki/Circuit_de_Barcelona-Catalunya)、[雪邦](https://en.wikipedia.org/wiki/Sepang_International_Circuit)、[亚斯码头](https://en.wikipedia.org/wiki/Yas_Marina_Circuit)的概述用于确认赛道版本、圈长和弯数。
- [上海赛道概述](https://en.wikipedia.org/wiki/Shanghai_International_Circuit)和[斯帕赛道概述](https://en.wikipedia.org/wiki/Circuit_de_Spa-Francorchamps)提供弯道顺序与地形描述。
- [纽博格林概述](https://en.wikipedia.org/wiki/N%C3%BCrburgring)介绍北环高差约 300 米及主要路段。[萨尔特赛道概述](https://en.wikipedia.org/wiki/Circuit_de_la_Sarthe)提供勒芒现行圈长和长直道描述。

以上链接供查阅文字与数值。运行时由本地代码生成路线，无需下载地图或赛道模型。
