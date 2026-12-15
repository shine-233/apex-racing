# 赛道建筑、看台与场景动态的依据和精度

这一版把公开赛事资料中的长度、数量和建筑特征用作程序建模约束。赛道网页只提供文字依据。车库、树木、观众、标志和其他画面均在本地由代码生成，游戏无需联网取用这些资料。

## 官方资料

- [蒙扎赛道与看台介绍](https://www.monzanet.it/tracciato-pista-monza/) 列出单圈长 5,793 米、赛道宽 10 至 12 米、顺时针方向、起终点直道长 1,194.40 米。直道从 Alboreto 出口通往第一减速弯。官方列出的看台包括 Centrale 1、Traguardo 2 和 3、Laterale Sinistra 4、Laterale Destra 26、Alta Velocità 6、Prima Variante 8、Roggia 10、Ascari 12 至 20、Parabolica 21 至 23 和 Vedano 24。场景取其中一部分名称和编号绘制分区牌。
- [蒙扎赛道历史](https://www.monzanet.it/autodromo-di-monza-storia/) 的 1989 年段落记载，当时的维修楼长 196.30 米、宽约 12.90 米，有 48 个可组合单元，临赛道立面采用倾斜玻璃。中央看台曾设置 36 间固定解说室。后续工程将维修楼加长 50 米，单元增至 60 个，新闻中心以 Tazio Nuvolari 命名。模型采用这些历史记录作为尺度依据。
- [蒙扎活动场地说明](https://www.monzanet.it/eventi-corporate/) 给出一间可出租车库的面积 84 平方米，也列出一、二层接待空间。出租面积与历史建筑模块的划分口径不同，无法据此反推车库开间或层高。
- [场地导览说明](https://www.monzanet.it/autodromo-monza-circuit-experience/tour-experience/) 列出领奖台、新闻中心和简报室。游戏的领奖台采用伸出维修楼的圆头平台，距起终点约 81 米、楼面标高约 8.1 米，安装位置、轮廓和支撑件均为建模估算。

- 领奖台圆头用 18 片透明面板围合，下方增加工字梁、横向灯带和吊索锚座。两台转播机分别面向颁奖席和赛道。机位、玻璃和结构设计未按现场施工图核实。
- 圆弧玻璃按半径 2.81 米的弦线逐片装配，两端接直栏杆。每片两侧各留 3 毫米余量，高画质下 17 道内接缝使用 34 个双螺栓夹具。雨天玻璃增加粗糙度与不透明度。脚本检查接缝宽度、夹具与玻璃边缘的连接、两台转播机六个脚垫的安装高度。

## 模型与估算范围

- 蒙扎高画质看台前的 76 面三色布旗共用一张本地绘制的旗面和一组 28 × 6 网格。主直道 8 面较窄的旗按一组绘制，距包围球 128 米以外隐藏。旗幅以两端固定夹为轴，阵风沿场景风向传播。风从看台吹向赛道时摆幅较大，反方向受栏杆阻挡时摆幅较小，雨天进一步减小。低画质仅保留主直道以外的静态条带。`heel-check.mjs --lesmo` 抽样检查 32 个风动时刻的褶皱、上沿固定位置和两种朝向的摆幅差。布料运动由函数近似，未求解空气动力学。
- 蒙扎弯道看台的 95 段前栏承托分区牌和旗夹。每段用六根立柱，低画质减至三根。后排平台承托 24 根旗杆、固定板和套筒。过道处截短座椅靠背，在 293 处踏步侧面留出空隙。`heel-check.mjs --lesmo` 检查旗杆安装、过道扶手与立柱、前后排栏杆的相接位置，以及踏步至邻近靠背的侧向间距。尺寸按游戏看台设计。
- 弯道看台的侧面增加 20 块顺着台阶倾斜的挡板。高画质下增加下沿包边、两端立柱和 150 个连接夹。脚本检查每个夹件与挡板及立柱对齐，并沿赛道确认夹件能随观察距离显示和隐藏。
- 蒙扎前排观众手里的小旗和高处旗杆共用游戏风向。观众位置的偏转、挥手和旗布飘动在顶点着色器中合成。测试检查高旗的安装方向、小旗与旗杆的两处连接和传给着色器的风向，未在 Node 中执行 GPU 着色器。
- 蒙扎雨天前排观众的 312 把伞以握把为轴，伞杆和伞面随阵风一起倾斜。近景和中景使用同一个转轴，中景保留简化伞杆。脚本取 24 个风动时刻，伞杆顶端相对静止位置的最大偏移约 8 厘米。风力响应由函数估算，未计算相邻观众与伞面的碰撞。
- 蒙扎中后排观众在高画质下使用横向 40 段、纵向 2 段的近景网格，按座位近似胸肩起伏、前倾和挥动时的高度变化。上衣颜色按排号与座位组合变化，着色区域避开脸部和浅色印字。与车辆相隔 42 至 60 米时逐渐减小起伏。距批次包围球约 72 米以外切换至四个三角形的远景网格。`heel-check.mjs --lesmo` 沿赛道每隔 72 米检查高画质 1,691 排、低画质 1,721 排的远近切换。该效果保留行列贴图，无法表现每位后排观众的完整立体外形。
- 高画质下把维修楼两层阳台的 30 排贴图替换为 324 名站立观众。五组人物采用不同身高、站距、服饰和手势，共用前排观众的车辆追踪和远近切换。鞋底跟随楼面坡度，`heel-check.mjs --monza` 检查 3,888 个鞋底顶点是否落在相应楼板的顶面范围内。人数与动作按场景需要设置，低画质保留贴图。
- 高画质下蒙扎中后排和前排共用最多五辆对手车的位置与速度。部分观众按排选择关注的车辆，再根据经过的速度与距离调整欢呼幅度。`heel-check.mjs --lesmo` 模拟七辆有效对手车、缺少道路坐标和空车列，检查上传数据的上限、赛道方向转换和清空逻辑。该测试未在显卡上执行顶点动画。
- 蒙扎高画质维修人员与裁判按位置关注不同车辆。对手车在视野前方且比玩家更近时，人物逐渐转头，保留查看平板的姿态。程序以速度和约 60 至 130 毫秒延迟估计反应。头部包围球以颈部关节为中心，脚本按五个偏航角和三个俯仰角抽样 23,355 次近景顶点位置，同时验证维修人员和观众共用同一组车辆数据。动作参数由程序设定。
- 蒙扎远景人员的头部用 80 个三角形保留脸、帽沿、眼镜和耳机，只有帽子随制服变色。两档模型共用颈部动画，分别计算两辆车引起的转角再按关注程度混合，避免相反方向的车位抵消后人物误判为近距离。以每批人员的包围球边缘为基准，靠近到 76 米用近景，离开到 88 米换远景。全圈抽样覆盖 34 组人员和 1,740 次远景顶点位置。
- 蒙扎前排观众从近景切换到中景时保留相同的顶点、动作、服装和雨伞，改用较少的三角形。按批次包围球边界计算，高画质切换距离为 82 米和 156 米，低画质为 65 米和 123 米。驶离时适当延迟切换。远景使用原座位和衣着生成带纵深的人物轮廓，保留空座与雨伞位置。测试检查模型的属性复用、三角形数量、侧视投影宽度、往返切换和资源释放。
- 蒙扎第 6、8、18、21、23、24 号看台面向来车一端加入阶梯端墙、金属包边与双柱高架分区牌，沿用原有看台纹理。Lesmo 两弯分别在入口后约 18 米设置弯名牌，面向入弯前约 49 米的中心线位置。Ascari 和 Alboreto 出弯看台配有摄影台与三色遮棚。高画质下，这四座平台与 Roggia 摄影台均设侧梯、入口扶手与斜撑。每座遮棚下的两人观察席配有工作台、无线电与设备箱。设备和人员按水平台面定位。看台端墙、牌面、支架与平台位置均为游戏设计。
- Biassono、Serraglio 和 Ascari 使用与 Lesmo 两弯类似的悬臂路牌。Serraglio 牌从 Lesmo 内弯移至直道约 2,751 米处。这三块牌均朝向来车前方约 60 米处，支架位置及尺寸按游戏几何设计。`heel-check.mjs --lesmo` 从三条驾驶线向十一块牌中心投射共 99 条射线，检查是否与制动牌架相交，另向牌下角投射 198 条射线检查围网。六块端牌与五座平台的主要组件按看台统一切换显示距离，脚本另测 154 次驶近和远离时的组件可见性、近景树冠与牌面两端视线的水平距离、平台支腿埋深和侧梯踏档间距。未包含驾驶舱遮挡和屏幕分辨率。
- 五座悬臂路牌的底座分别采集九点路堤和地面标高，顶面保留约 17 厘米外露量，底面埋入约 53 厘米。底座、钢柱和紧固件与牌架共用一个实例化批次，安装尺寸为场景估算。
- Les Combes 与 Pouhon 的八个基座按各自四角的路堤及地形取高，顶面比最高角高 19 厘米，底面比最低角低 31 厘米。`heel-check.mjs --forest --spa` 同时检查支腿、底板和基座是否相接，并从上坡四个位置、各三条驾驶线向坡顶十二段屋檐投影，检查近景树冠的水平包围范围是否阻挡这些方向。该检查不包含其他物体或实际驾驶舱成像。
- 斯帕 Raidillon 坡顶看台的 12 段屋檐使用统一标高，山坡侧墙随座席逐级抬高。高画质下从谷底前至坡顶沿道路曲线连接围网横索。Les Combes、Pouhon 与 Blanchimont 入口分别加入观察台、摄影台和三根旗杆，供驾驶者辨认入弯位置。这些建筑和具体点位均为游戏设计。`heel-check.mjs --spa-pits` 同时检查坡顶屋檐接缝、上坡围网横索端点和三个地标是否生成。
- 斯帕主直道顶棚与檐沟按各段端点的纵坡连接。主看台采用两道斜拉杆与桁架，维修楼的 42 间车库和 7 个通道共用两排外挑遮阳板，屋顶设置水平栏杆。绿色座席和白色墙面参考 2021 年比利时站赛事文件中的练习起步区照片，主直道的布置与屋架尺寸为游戏估算。`node --max-old-space-size=128 heel-check.mjs --spa-pits` 可附加 `--wet`、`--low`，测量檐沟、遮阳板接缝和围网横索端点。
- 斯帕 Eau Rouge 谷底与 Raidillon 上坡的林带分三层，林缘留出木屋、看台和旗杆视线。护栏外坡脚随地形收束。九座旗杆石墩以各自位置的坡面为基准。木屋阳台侧边和谷底护墙增加转角支撑。[斯帕赛道史](https://www.spa-francorchamps.be/en/the-circuit)记载了山谷和红水溪位置，树高、护墙形式、基座与旗杆位置为场景设计。`node --max-old-space-size=128 heel-check.mjs --forest --spa` 可加 `--high`、`--wet`，检查基座、坡脚、树根和林群净空。
- Lesmo 两个右弯沿用入口前 150、100、50 米的连续标牌，数字用曲线和直线绘制，支脚顺应路肩坡度。Roggia 看台后方增设摄影台，Serraglio 旧椭圆桥增加梁底接缝、排水管和紧固件。这些模型的支架尺寸、标牌样式及平台位置为游戏设计。`node --max-old-space-size=128 heel-check.mjs --lesmo` 可附加 `--low`、`--wet`，检查六块牌的平面位置、支脚至路肩的距离、各牌架间的驾驶视线和远近桥梁切换。
- 蒙扎林带按[官方线路说明](https://www.monzanet.it/en/circuit/)中的弯道顺序与游戏的里程布置。Biassono、Lesmo 至 Serraglio 采用较连续的高林，Ascari 及终点弯看台周边保留视线，旧椭圆桥两端和维修区留出空地。近景树根取路堤和地形网格中较高的交点，远景沿林群下沿分段贴地。树种、树高、密度及林隙均为程序估计，并非航拍或逐树测绘。`node --max-old-space-size=128 heel-check.mjs --forest --park` 可附加 `--high`、`--wet`，按几何边界检查树根、树冠和远景林群。
- 蒙扎主直道高画质围网在三排夹板处沿相邻立柱架设横索，每隔四跨设置张紧套筒和上端斜撑，观众侧另设后支腿。发车桥两侧检修梯各设 24 根梯档，顶部衔接钢踏板与格栅支架。主看台加设 18 段屋面排水槽、挑梁、拉索锚座和 32 组中央檐下灯罩。上述外形、数量和连接位置为程序化设计，未按现场安装图测量。
- 蒙扎主看台的 90 块屋面板沿纵坡拼接。横向用五段弦线近似弧形屋面，每个锚座的坡度取自所在面板。`heel-check.mjs --monza` 检查 36 根拉索的两端是否分别落在支柱顶帽与连接耳板内，另检查 36 块底板的四角和排水槽之间的 15 处接缝。模型内排水槽的接缝偏移小于 0.01 毫米。
- 蒙扎主看台四处通道包含 104 级台阶，两侧新增 72 排座席支撑和八处平台。原先挡在台阶上的摄影机移至一侧独立高台，脚下设七级侧梯。高台与通道边缘相距约 94 厘米。高画质测试检查三处机位的九个脚垫和 27 条取景线，均避开围网，视线经过近侧横杆时最少高出约 30 厘米。栏杆检查采用横杆中心平面的高度近似，未计入支柱、人员和其他建筑。
- 蒙扎两侧的 1,932 根围网斜杆按网片两端的实际高差装配，杆轴向赛道外侧偏移 46 毫米，使杆面贴住斜网。高画质近景额外显示 3,864 件接头和顶帽。`heel-check.mjs --lesmo` 读取网片顶点逐个核对装配位置，模型内最大偏差约 0.16 毫米。每 72 米采样一次时，同时显示的接头和顶帽最多 626 件。低画质省略这两种附件。
- 在 `work` 运行 `node --max-old-space-size=96 heel-check.mjs --monza`，可附加 `--wet`、`--low`。游戏中 414 段横索的 828 个端点至最近夹板中心的最大距离约 22 毫米，位于夹板范围内；高画质从起点移到半圈位置时，横索所在可见实例数由 414 降至 0。低画质省略横索与檐下灯罩，保留梯档和排水槽。该项只检查几何与可见性逻辑，不代表实际帧率和实景还原精度。
- 蒙扎起点桥计时钟在高画质下设金属表圈、密封环、12 颗固定螺栓和悬挂件。脚本读取六个圈时的分针和秒针角度，并从五处纵向位置、三条行驶线向十盏发车灯的中心附近投射 150 条射线。射线均到达灯面且与灯罩无交点。该项只检查遮光罩，不含驾驶舱、其他车辆和屏幕像素的遮挡。
- 十盏灯的灯面、金属圈、灯座和遮光罩以同一安装平面定位。背面加设十个连接件，把散热器固定在五根背架上。脚本检测灯罩与灯座、金属圈的轴线对齐和背部支撑的穿接，未取得现场设备图纸。
- 蒙扎维修区举牌在比赛中以米显示与相邻名次的差距。领先时绿色正数表示领先第二名的距离，追车时负数表示落后前一名的距离。读数使用总行驶进度，距离牌面约 220 米内每秒最多采样四次，冲线后改为 `FIN`。计时赛保留上一圈时间、无效圈和出场提示。脚本在模拟画布上检查八组显示内容和重复帧的纹理更新。
- 举牌背面补了两道加强筋和两个吊臂接头。脚本从三条驾驶线各取六个位置，朝牌面左、中、右三列和三行文字投射 162 条视线，均未碰到发车桥下部主要立柱，视线相对面板法线的夹角最多约 22 度。该项没有测量屏幕上的字高。

- 蒙扎约 1,611 和 4,389 米的人行桥在两端设双段直梯与中间平台，每个落地平台取地形与路堤的九点样本确定标高和厚度。高画质下两座桥合计使用 8 处排水管和 10 个桥底灯罩。进入 138 米内显示单独踏步与防滑条，超过 153 米恢复坡板，低画质仅显示坡板。梯道、横梁及配色按游戏场景设计，未取得现场测绘数据。`heel-check.mjs --lesmo` 对四座基础的上下表面和两座桥下五条车道的净高作抽样检查，并检查防滑条的安装位置与远近切换。
- 两座人行桥各有两道檐沟。高画质下合计增加 68 个檐沟夹具、8 个接管套筒和 70 片灯罩格栅。脚本核对每根排水管的上下段与套筒相交，并确认每个灯罩装有七片格栅。五条车道采样的最小桥下净高约 5.92 米。
- 每座桥的 152 件檐沟和灯具小零件与台阶共用 138 米和 153 米的切换距离。脚本从两个方向经过 144 米处，检查当时的显示状态沿用上一次进入或离开范围时的选择，避免在边界附近频繁切换。
- Serraglio 旧椭圆桥将中央跨和两翼的路面、底板与两侧挡墙沿同一条曲线连续放样。每端沿弧线延伸约 34.8 米，横坡从约 2.6 度逐渐增至 14.7 度。中央九根主梁的高度按横坡确定，24 根斜撑和支座分别按九点地形标高定位。高画质用一张程序生成的 512 × 128 纹理绘制雨痕、孔洞及桥翼上每隔 5.8 米的接缝，同时作为凹凸贴图，雨天降低粗糙度。脚本检查中央跨与桥翼接缝、主梁和底板的 54 处接触、桥面法线、纹理坐标与资源释放、近景树冠与桥翼投影的间距。该曲线只描绘旧桥附近的一小段，弧度、坡度与支撑位置均为视觉估计。
- 两侧挡墙上的压顶与三道栏杆沿弧形桥翼延伸，高画质共 72 跨，低画质 48 跨。高画质近处额外显示 72 块底板和 24 根斜撑。脚本在每段压顶底部取三个样本，检查与桥翼的相接位置，并检查每根横杆的两端是否落在立柱范围内。
- 旧桥两根雨水管在高画质下用 18 边圆管与扩口截面建模，共用一组顶点颜色和金属材质，湿地降低粗糙度。脚本检查两处集水斗包住管口，并向 12 处管夹的两侧投射 24 条射线检查管身位置。
- 旧桥桥牌使用钢背板和四边包框，牌面与背板间留出 7.5 毫米以减轻深度冲突。两侧导水槽比集水斗高约 21 厘米，高画质设 12 组槽托。脚本检查桥牌四角的间隙、导水槽末端与集水斗的连接。
- 旧桥混凝土的水痕沿表面轻微偏转，高画质雨天额外生成一张 512 × 128 的双通道粗糙度贴图。深色水痕和伸缩缝附近的反光较集中。脚本检查湿痕明度分布和纹理释放，未模拟水流路径与蒸发。
- 旧椭圆桥和两座人行桥的路面环境遮蔽分别按桥面方向铺设，靠近桥墩时加深。每座桥单独使用一个贴合路面横坡的网格，两座较窄的人行桥按桥顶宽度将路面纵向细分至约一米。低画质在关闭动态阴影时加深。这是环境光的近似效果。测试用向上的射线核对桥下明暗边界和路面间距。
- 蒙扎上游计时塔新增检修平台、侧向护栏、百叶通风口和双天线。塔顶的三色旗和看台共用风向与布料模型。`heel-check.mjs --lesmo` 在 128 个时刻检查旗面顶点与旗杆和天线的间距。天线按半径 14 厘米的包络估算，最小间距干地约 94 厘米、湿地约 70 厘米。附属设备的高度、位置和数量为原创设计，屏幕保持现有计时数据源。
- 计时塔高画质的 170 件小零件在距离 122 米内显示，驶离超过 140 米时隐藏。脚本从两个方向经过 130 米处，另检查 80 片通风百叶与 32 根边框的连接。
- 高画质下，计时塔、三座桥和五块悬臂路牌共享一个搪瓷材质及一张程序绘制的图集。按牌宽绘制面板接缝、铆钉和雨痕，雨天降低材质粗糙度。保留部分牌面亮度以方便逆光阅读，未模拟真实反光膜的光学特性。低画质沿用简单材质。脚本检查九块牌的图集边界、法线和图集释放。
- 蒙扎沿线按场景空地布置 33 座侧面开放的裁判亭，每座含四根立柱、顶棚和两名裁判。高画质补上斜撑、设备箱、天线及十级爬梯。位置与结构均为原创设计。脚本检查 132 根立柱和顶棚的连接、裁判头部标高、330 根梯档与两端侧梯的接合、梯脚深度和树冠净空。当前最近的树冠水平投影距亭顶约 59 厘米，梯脚埋入地形约 21 至 30 厘米。
- 高画质的裁判亭沿行车方向编号 01 至 33。每位数字由七段式几何构成。测试反向读取牌面并检查重号和缺号。编号按游戏布置排序，与实地岗位无对应关系。
- 赛道沿线 104 盏路灯按灯杆底部标高组装悬臂与倾斜灯罩，高画质增加配线、接线盒、斜撑及 728 条灯罩格栅。脚本检查悬臂两端、灯罩与格栅的相对位置，以及 198 条通往路牌下角的驾驶视线与灯杆和灯罩包围盒的交点。数量和结构按场景设计，灯具不产生额外的动态光源。
- 按赛道每 72 米抽样，记录高画质下 1,307 件看台夹具、灯罩格栅、裁判亭爬梯和编号牌底板的显示状态。每件均能在近处显示，在远处隐藏。干湿两组抽样中同时显示的峰值均为 239 件。统计在视锥剔除前进行，未测量实际帧率。
- 蒙扎弯道路肩上的 4,416 条深色横纹投影到游戏路肩三角面，在路肩上方预留约 3 毫米。脚本每隔 29 条取一条，在靠近四角的位置向下投射射线。高画质干湿两组的采样点至预留高度最大偏差约 0.024 毫米。弯心附近增加 565 段磨痕，每隔 11 段测一次，四角的抽样偏差低于 0.01 毫米。该精度描述游戏内几何贴合情况，未与现场测量数据对比。低画质省略横纹和磨痕。
- 沿蒙扎弯道曲率估算历史磨痕分布。弯心一侧的边线和路肩颜色更深，绿色路肩外段分布 594 段宽约 2.6 至 6.7 厘米的静态磨痕。高画质使用固定种子绘制，低画质仅保留弯道色差。这些图案不参与抓地力计算。
- 路肩横纹和磨痕分成 15 组，共用顶点、颜色、法线和索引。距离各组包围盒 128 米内显示，驶离超过 146 米时隐藏。每隔 72 米采样，近景细节共 11,150 个三角形，同时显示的峰值为 3,674 个，另保留完整的双色边线。计数在视锥剔除前进行。
- 蒙扎第 1、2、5 弯绿色缓冲区与外侧色带的交界按各自起止距离裁切，避免两层面片覆盖同一段。缓冲区上的磨痕沿路面三角形投影。干湿两组高画质分别采样 224 个顶点，距模拟面约 3.995 至 4.006 毫米，预留间隙用于减轻深度冲突。
- 赛事控制塔的三层玻璃窗增加横向窗框、环形封边和挑梁，顶部布置金属栏杆与通风设备。高画质车队维修间设置实时遥测工作台、灯架、备用轮胎和器材架。设备配置、轮胎数量和具体摆放由游戏设计。
- 赛事控制塔使用水平楼板，塔顶空调、旗杆、镜头和天线设 15 处独立底座。`heel-check.mjs --monza` 检查每处底座的四角能否落在屋面以内，检查六根拉索两端与套环和锚座的连接。高画质另检查 36 根中间窗框与各自两道横框的连接。
- 蒙扎维修楼以直道起点为基准，每段按两端路面标高对齐楼板、窗框和前场地面。高画质在排水沟两侧和分段处布置 40 根金属边条与 320 条横缝。`heel-check.mjs --monza` 在干湿两组、两种画质下检查 20 段地面的连接和三层檐口，接缝位置偏差均低于 0.01 毫米。该值只描述游戏模型拼接，排水沟根据程序绘制的纹理定位。
- 维修楼屋顶的 5 组空调机组各有双脚座，全部落在屋面范围内并避开挑檐。3 个媒体包厢保留玻璃墙、顶部封边和悬挑摄影平台，高画质下每台摄影机有三只脚垫。`heel-check.mjs --monza` 检查 6 个旗杆底座与倾斜挑檐的连接，以及包厢和摄影平台边缘的支撑。设备数量与位置属于场景设计，未取得现场施工数据。
- 二十段维修楼的外墙按屋面标高延伸。扩建段设连续封边，建筑两端设玻璃入口、遮雨棚、通风格栅和两层窗带。这些外观以游戏建筑的开间和檐口为准，未取得现场立面图。
- 维修区六扇关闭的卷帘门各有五块观察窗、两只拉手和两侧轨道，高画质下与排水沟共 480 件部件，分为进站端和出站端两组。脚本从起点前 298 米开始，每隔 18 米查看一次两组的显示状态，确认同一组的窗玻璃和金属件同时出现或隐藏。门槛与密封条间留约 0.5 毫米渲染间隙。

- `monza.js` 的直道前后两段名义长度分别为 620 米和 574.4 米。`scenery.js` 在右侧沿中心线按里程内插，使用 16 个三门开间表示原有 48 个单元，再用 4 个三门开间表示扩建的 12 个单元。两段合计 246.30 米，外壳进深约 12.90 米。门洞位置采用等分近似。各模块之间留有少量几何搭接，方便隐藏接缝。
- 以游戏起终点线为零，维修楼布置在约 −98.15 至 +148.15 米。建筑起点、扩建方向、维修通道宽度、玻璃倾角、内部开间、屋顶高度、赛事控制塔和解说室位置均为估算。看台标签对应公开名称，分区界线和座位布局未实测。
- `paddock.js` 在中央看台的六段玻璃层中各设六个解说位。维修楼外观综合了不同年代的特征。建筑外观、广告、车队名、色彩、树种、观众密度与工作人员布置均经过艺术设计，未按某一届比赛逐项校准。
- 蒙扎的 60 个建筑单元按赛道方向递增编号。依据 [FIA 2025 意大利站维修区图第 3 页](https://www.fia.com/system/files/decision-document/2025_italian_grand_prix_-_event_notes_-_circuit_map_pit_lane_emergency_exit_map_quarantine_zone_and_red_zones.pdf)，03 至 06 号为 FIA，07 号为轮胎区，28 号设贯穿维修楼的步行通道，58 至 60 号为 VIP。图中未标的 01、02 号用作服务间，共享门归入相邻车组，队名采用原创设计。车库内设分隔墙、卷帘门、顶灯和工作台。可见开间纵深按 6 米估算，内墙使用本地绘制的设备图案，车库整体进深仍按历史记录建模。起点前约 231 米的计时塔和下游计时塔共用实时计时屏。
- 蒙扎中央看台的解说席配置耳机、话筒、监视器和坐席人物。监视器复用玩家的油门、制动和车速画面。维修区内灯光在地面的亮斑由一张共享贴图模拟，亮度按车库卷帘的开度设置。各赛道的看台和维修区玻璃用程序生成的粗糙度纹理区分窗格、封边和表面风化程度，反光来自环境贴图。
- 中央看台的 36 个解说位均设座椅、靠背和双柱桌架。高画质另加观察窗框、脚踏和桌面控制器。`heel-check.mjs --monza` 检查座椅脚座与楼板、桌面与监视器支架的连接，并测试高画质 504 件、低画质 144 件近景零件的成组显示和隐藏。
- 高画质维修架上的 176 条备用胎分四组，按观察距离切换 784 和 168 个三角形的两种胎体。胎侧和胎面与胎体同步显隐。脚本检查轮胎和箱底接触架板，沿主直道每隔 18 米采样，胎体三角形总数峰值为 93,632。全部使用近景胎体为 137,984。数值未计入胎侧、胎面和视锥剔除，未测实际帧率。
- 五台冷却风扇在高画质下共用六叶扭曲扇面，各保留独立初始转角。每台的外罩用 36 个截面连接壳体和前格栅。脚本核对叶尖半径、护圈中心与内径、前侧格栅与扇面的轴向间隙，检查五辆轮胎推车各自四条轮胎与车底板的接触。十条风扇支脚和十五只移动灯架脚垫的底面中心贴合维修区地面，灯杆顶部伸入横梁。转速为动画参数，未计算风量。
- 五条风扇电缆各用 16 段圆柱连接机壳和墙柱上的插头。中段沿维修区坡度铺设，经过高画质排水沟格栅处抬高 7.5 毫米。`heel-check.mjs --monza` 检查各段端点和接头位置，电缆走向与插座位置均为设计值。
- 蒙扎开放车库的 44 张诊断工作台按台面顶标高安装工具背板。高画质增加 44 个灯臂支柱和 44 条挂轨，脚本检查键盘、显示器底座和立柱的底面中心，逐条核对横轨与背板的连接和 220 个工具挂点。
- 维修区的 11 辆工具车按 169 毫米轮径架高柜体，44 只脚轮按地面坡度倾斜。高画质增加 55 个抽屉面板、把手凹槽和 88 片轮叉。室外 77 条备用胎和轮胎房 3 只托盘上的 11 条备用胎沿坡面法线分层，脚本检查各层胎底中心相对地面或托盘顶面的高度，层距为 334 毫米。
- 维修位上方 11 支吊臂配楼板锚板、立杆和横梁。22 根软管沿悬链线按弧长取样，朝车库内侧略弯。脚本逐一核对 44 个接头和 264 段管节的连接。悬链线为静态形状估算。
- 59 个车库入口各有一根灯带和顶轨，每个车库有三条顶灯。脚本核对 177 条室内灯带与面板接合。高画质下关闭的车库降低灯带亮度，低画质直接以灯带顶部贴合天花板。
- 高画质玻璃后的屏幕复用维修区实时遥测纹理，屏幕前的坐席和桌面按不同深度投影。维修楼两层共设 120 个虚拟开间，每块玻璃从三个视点按 72×32 网格取样。投影分别在 92 个开间命中后墙屏幕区域，在 102 个开间命中坐席头部轮廓。这是未考虑窗框、百叶、外部建筑遮挡的几何采样，实际画面还取决于视角和玻璃反射。
- 两层外窗的 322 根竖框、322 根压条和 40 根横框按各自玻璃倾角装配，每件采样三处。40 段阳台的 240 根正面立柱和 8 根端部立柱按楼板顶面定位，每根均与两道水平栏杆连接，高画质增加 248 块底板。楼体两端的 8 根侧栏杆按窗框倾角分别计算长度，脚本检测两端与正面栏杆、竖框的连接。
- 蒙扎直道的 5 座指挥台各安装三个监视器。高画质两侧的屏幕共用两张 320×132 纹理，分别显示当前赛道上的车辆位置、圈次与排名，以及四个轮位的胎温、胎压和磨损，每秒更新四次，驶离直道后暂停。中央屏保留原有遥测曲线。低画质三屏均使用原有遥测。模拟画布测试六车位置、温压和磨损读数、刷新间隔和纹理释放。脚本核对 5 根背架、20 个夹座和 15 个机壳的连接，从每块屏幕中心和四角沿法线取样，75 条射线在前方半米内均不与遮光罩相交。
- 三座指挥台顶部的转播机位以标高 4.2185 米的架空平台抬高光轴。脚本检查 12 块底板、12 根立柱和高画质 9 个三脚架脚垫的连接。每台取正面和前后约 22 米处三条车道上的目标，27 条视线均越过围网，最大下倾角约 28.3 度。平台高度取自程序场景中的围网和取景需要。
- 指挥台的标牌直接取自车库立面图集，沿用游戏中的 11、20、38、47、56 号车库名与色带。脚本以 72 厘米视点，从三条车道和三段纵向距离射向各标牌下沿三点。135 条视线在护栏顶面以上穿过网片，最小高度差约 3.6 厘米。此结果未计算网孔与立杆对文字的遮挡。
- 五辆轮胎推车在高画质近处显示 160 件附加零件，轮圈、胎芯、气门嘴和五孔固定件按当地纵坡组装。脚本检查 10 个外侧轮圈与 50 颗螺栓的同轴位置，并检查车轮与脚轮附件的同步切换。
- 当前无施工图、激光点云、摄影测量或经纬度控制点校验，无法提供精确到厘米的建筑坐标或完整实景复刻保证。历史记录的尺寸不代表当前场地实测值。

## 比赛动态

- 前排三维观众的头部和拍摄手机按赛车的位置及速度转向，个人反应时间约 36–180 毫秒。竞赛模式中约六成观众也会跟随附近的对手车辆，挥手强度在玩家驶近时增加。反应时间与人数比例为动画参数。

- 终点台布置在终点线后约 2.4 米的左侧，三圈比赛的领跑车进入最后 100 米时，裁判开始挥动方格旗。位置和挥旗时机为游戏设计。

- 计时模式下，设有计时塔的赛道在过线后 14 秒内显示上一圈各段用时。紫色表示本局有效圈中的最快分段，黄色表示其余有效成绩，红色表示无效或缺失。取相邻画面之间的里程与用时作线性插值，显示到百分之一秒。蒙扎和铃鹿采用游戏已有的三段和四段分区，铃鹿分区与 F1 三段计时不同。其余赛道按游戏圈长等分三段。分段显示不改变单圈计时或排名。

- 发车灯桥加入检修格栅、踢脚板、半圆形护笼、灯箱散热片和灯罩螺栓。灯光由现有起步状态控制，外形尺寸与检修设施位置均为估算。部分主看台下层每隔三个开间留出一条约 1.48 米宽的楼梯，配有扶手和踏步标线。
- 以真实赛场为参考的发车门架根据场地名和当地配色单独绘制牌面。上海使用中英文地名和水波线条，海湾四站加入几何纹样。蒙扎、铃鹿、银石和印第安纳波利斯另配不同的塔柱、斜撑或吊索。构造和配色为原创设计，未复原特定场次的广告。
- 发车灯桥的计时屏和计分塔使用程序化 LED 矩阵，灯珠间距按显示面比例估计。远处灯珠尺寸小于像素时逐步合并亮度，减少在运动视角下的闪烁。屏幕后方设有模块背板、散热槽和螺栓。
- 高画质发车灯具采用透明弧面、金属压圈、线束和夹具。弧面反光来自现有环境贴图，随湿度调整粗糙度。两侧的小型镜头为装饰件。
- 蒙扎、斯帕、银石、伊莫拉、马尼库尔、纽博格林 GP 和霍根海姆的灯桥外侧另设指针式计时钟。指针显示本圈用时，沿用游戏过线清零的逻辑。表盘造型、安装地点和适用站点为游戏设计。

- 维修区备胎使用旋转截面表现中空胎圈、弧形胎肩和光面胎面，顶层侧壁绘制胎种色带。该模型为维修区陈设，采用统一的估计尺寸，未与所选车型的车胎配置绑定。

- 通用双门车库采用约 6 米的立体空间，车队门楣和后墙仍由本地程序绘制。卷帘门、隔间、吊灯、工具柜和换气管采用三维几何。灯下亮斑通过叠加纹理模拟，开门程度与工作人员位置按开间序号分配。设施仅供赛道观赏。
- 按赛事图逐门分区的维修楼采用同一套门号和楼深参数来定位装卸卷门、后门标识和步行通道。雨棚、装卸位、办公区接待台及内部设施为估算。高画质下卷门表面的肋条、铆钉和雨痕由程序绘制，车库入口的雨地亮斑随卷门开度变化。
- 蒙扎 28 号、铃鹿 27 号、卢赛尔 43 号、蒙特利尔 21 号和迈阿密 19 号人行通道两端均悬挂双面方向牌，分别指向围场和维修区。门侧灯条、地脚照明、反光条和牌面由程序生成，配色和尺寸为设计估计。
- 玻璃后的房间依据视线与虚拟墙面交点模拟室内纵深。不同宽度的窗墙分为一至六个开间，设置冷暖灯带、显示屏和墙面凹槽。光源采用局部发光材质，房间的尺寸、用途和布置均属美术设计。

- 起终点附近的双面计时塔按直道空间布置，蒙扎的塔位约为起点后 218 米。塔体、屏面和配色由程序设计，未实测。正赛每秒最多刷新五次，未冲线车手按累计里程排序，差距按米显示，冲线后按完赛时间排序。计时模式显示车速、当前圈和上一圈成绩，无效圈用红色标示。维修区工作台同步显示玩家的油门、制动和车速曲线。
- 部分看台前排按每组 17 个座位构建三维人物，衣着、围巾、耳罩、坐姿和手势由固定种子生成。近处人物转头跟随玩家，晴天部分观众挥动手持小旗。旗杆跟随手腕，旗面用正弦波模拟飘动。距离拉远后按批次切换为平面观众。人数和动作均属场景设计，未复原具体观众。
- 后排的人数按有效座宽估算，调整不同宽度看台上的人物比例。观众以座位分组，根据玩家的车速与位置错峰起身，每组反应时间约 95–565 毫秒。部分站点采用当地常见的看台配色。
- 高画质下，维修区工作人员手中的平板显示实时赛事数据，工作人员在低头查看和抬头观察赛道之间切换。头部转向随来车方向、距离和个人节奏调整。
- 高画质下，维修区和观众席旁的三脚架转播摄像机配备遮光罩、镜片、监视器、支撑杆、云台和线缆。蒙扎机身沿光轴下方 18.3 厘米的转轴俯仰，并按光轴偏移修正跟车角度。Roggia、Ascari 和 Alboreto 的三座摄影台各抬高 78 厘米，和两座观察台共用的侧梯合计 193 根梯档。脚本检查 17 个俯仰角度下机身与栏杆的高度差，最小约 16 厘米。三座摄影台对三条车道各取三个目标，27 条取景线均未与网片相交。角度和位置按游戏场景估算，尚未核查其他车辆或人员遮挡。
- 高画质的金属顶棚共用程序生成的折边、拼缝、固定件和雨水痕迹贴图。潮湿时降低粗糙度，增加环境反射。海湾地区的布质帐顶使用独立的织物曲面。

- 前排座椅采用弧形靠背与可折叠坐垫，空座采用收起状态。拍摄动作让手腕和手机随视线转动，肩和肘保持原位。荷兰站、巴西站和英国站分别调整前排服饰的主色比例，配色与座位样式按场景设计。

- 湿地模式下，部分露天看台的前排观众加穿雨披、撑起八片伞面雨伞。远景使用按需生成的雨具贴图，带棚座席继续显示常服。弯道看台的过道设置双侧扶手、半级踏步和黄色踏缘。雨具比例、服装和设施尺寸均未经现场测量。

- 维修区部分工位配置装有四条直立轮胎的运输车与移动风机。湿地模式用蓝色胎侧线标示雨胎，叶片在玩家接近起终点直道时随比赛时钟旋转。设备尺寸、数量及停放位置按场景估算。

## 纽北卡鲁塞尔弯与纽堡遗址

- [纽博格林官方圈速规则](https://nuerburgring.de/info/nuerburgring/records?locale=en)将 20.832 公里的北环完整圈计时线设在 T13。[德语北环分段说明](https://de.wikipedia.org/wiki/Nordschleife)介绍 T13 看台配有小型维修区、赛会控制室、计时和赛道安全设施。游戏在起点左侧布置 180 米长维修通道、合建看台和三间带实时圈速屏的办公室。方位、长度、配色、开间与人数参考游戏场地估算。

- Karussell 和 Kleines Karussell 的混凝土层与赛道共用弯心定位和道路三角形边界，内侧板缝随横坡升降。着色在本地绘制，表现修补裂纹、轮迹、板边和颗粒磨损。两段覆盖长度按约 114 米和 76 米估算，几何、横坡与抓地力继续沿用原赛道数据。

- [埃菲尔旅游局的纽堡介绍](https://www.eifel.info/en/pois/nuerburg-castle)提到十二世纪遗址和可登高的主塔。[纽堡历史资料](https://de.wikipedia.org/wiki/N%C3%BCrburg_(Burg))记载遗址位于北环内的玄武岩山丘上。游戏沿长直道设置带石质塔楼、内外环墙和残垣的独立山体，位置、尺寸、主塔样式和遗址保存状态均为场景估算。
- [纽博格林关于北环分段牌的官方介绍](https://www.nuerburgring.de/news/falken-neuer-partner-fuer-legendaere-nordschleifen-schilder-und-highspeed-passage)和页面头图用于设计 31 块黑底白字、带红色分隔线的分段牌，底部使用原创 Eifel 字样。广播喇叭、尺寸、安装位置和地段归属按模型估算。
- [Brünnchen 弯缓冲区资料](https://www.bridgetogantry.com/nurburgrings-most-famous-corner-goes-almost-gravel-free/)用于设计 Brünnchen 和 Adenauer Forst 的联锁植草砖与 Aremberg 的碎石缓冲区。铺装里程、尺寸和朝向按游戏现有场地估算。
- [纽博格林关于北环电子设备的官方介绍](https://nuerburgring.de/news/ein-meilenstein-fuer-digitale-streckensicherung-der-nordschleife?locale=en)用于规划 100 台摄像机和 46 块 100 × 80 厘米的 LED 警示屏。模型依弯道曲率和可用空间布置，实际数量可能少于规划值。摄像机为静态外观，警示屏根据游戏内分段旗语显示。

## 红牛环参考

- [FIA 2025 年奥地利站维修区图第 3 页](https://www.fia.com/system/files/decision-document/2025_austrian_grand_prix_-_event_notes_-_circuit_map_pit_lane_emergency_exit_map_quarantine_zone_red_zones.pdf)标注 32 间维修车库，12 号之后是 12A，再到 14。第 4、18 间之后各留一条通道。图中部分车库由两支车队共用，游戏用原创队名并简化了分组。[场馆租赁资料](https://www.redbullring.com/en/location/pit-building/)列出 1 至 30 号车库，面积 97 或 115 平方米，另列出四间可打通的 187 平方米贵宾厅。模型采用赛事图的门数，按 6.4 米宽计算进深，前四间取较小面积。各面积的具体分配和包厢位置为估算。

- [红牛环雕塑公开资料](https://de.wikipedia.org/wiki/Red_Bull_Ring)记载钢制公牛高 14.6 米、带镀金牛角，含外拱高 17.2 米。游戏以底座为基准按上述高度构建圆拱和分片牛身，牛角、四肢、朝向与底座外观为程序估算。

- [红牛环赛事页面](https://www.redbullring.com/en/events-tickets/formula-1/formula-1-circuit/) 将弯道按赛事名称区分，包括 Niki Lauda 弯、Münzer 弯、Interwetten 弯、Rauch 弯、Graz 弯和 Jochen Rindt 弯，并列出最大 12% 上坡和 9.3% 下坡。[主办方票务页](https://tickets.redbullring.com/en/f1/f1-grand-prix-oesterreich-2027/tickets.html)列出 Start-Ziel、T3 和 T10 看台。游戏沿第三弯进弯段和第十弯出弯段各布置最多 11 个模块，分别采用 16 排和 14 排座位。蓝色座席、红白红横幅和看台分段为场景设计。
- 当前道路及地形以赛道程序数据构建。官方地图未用于逐像素配准，也没有带测绘坐标的看台轮廓，因此现有山坡观众区、桥和周边建筑不代表实测足迹；具体位置及尺寸仍需地理配准底图、施工图或现场扫描验证。

## 斯帕、铃鹿与蒙扎赛道设施

- 依据 [FIA 2025 日本站维修区图第 3 页](https://www.fia.com/system/files/decision-document/2025_japanese_grand_prix_-_event_notes_-_circuit_map_pit_lane_quarantine_and_red_zone.pdf)将铃鹿 55 个编号按行驶方向递减排列。27 号标为步行通道，另 54 个位置分别用作车队、FIA、FIA VIP 和 FOM 用房。4、12、20、28、36、44 号后的额外间隔按通道处理。图上未标明门宽，游戏按 4.72 米等距估算。楼上增设连续挑檐、玻璃护板和遮阳翼片。
- 斯帕红水弯沿用游戏中约 864 米位置的山屋，增加分层板瓦、木斜撑、檐沟、排水管、窗框和花箱。山屋是场景设计，官方赛道历史仅用于确认溪流、山坡与看台等地理背景。

- [斯帕赛道历史](https://www.spa-francorchamps.be/en/the-circuit)记载，Raidillon 坡顶设有 4,600 个座位，La Source 下坡段新增 7,300 个座位，Eau Rouge 溪流经过坡脚。游戏在三个区域分别生成分段顶棚看台、露天看台和溪流涵洞。每组看台的排数和观众密度由场景设计决定，未按公布的容纳人数逐座还原。
- [铃鹿 A1](https://www.suzukacircuit.jp/eng/f1/ticket/seat_a1.html)、[B1](https://www.suzukacircuit.jp/eng/f1/ticket/seat_b1.html) 和 [Q1](https://www.suzukacircuit.jp/eng/f1/ticket/seat_q1.html) 分别以第一弯、第二弯和 Astemo 减速弯为观赛重点。模型以上述弯道的入口或出口里程作为看台锚点。
- [铃鹿 V1](https://www.suzukacircuit.jp/eng/f1/ticket/seat_v1.html) 和 [V2](https://www.suzukacircuit.jp/eng/f1/ticket/seat_v2.html) 分别对应主直道下层和上层。游戏用两层看台、日英双语分区牌、弧形金属板顶棚、外部桅杆及吊索区分场地。排数、颜色、层高和屋架比例未经实测。
- [铃鹿 VIP Suite](https://www.suzukacircuit.jp/eng/f1/ticket/vip-suite.html)位于主直道起点附近的主看台侧，官方介绍四、五层和超过 25 米的视野高度。[Paddock Club](https://www.suzukacircuit.jp/eng/f1/ticket/paddock-club.html)位于对面维修楼的二层。模型将上两层观景室集中在主看台中央，维修楼另设观景栏杆和挑檐，未取得完整平面图。
- [铃鹿 Circuit Wheel](https://www.suzukacircuit.jp/eng/park/attraction/circuit-wheel/) 的最高点离地约 50 米，乘坐时间约 12 分钟。游戏以此估算轮圈半径 22.5 米、轮心离地 27.5 米，按比赛时钟每 720 秒旋转一周，吊舱在轮圈下方保持竖直。32 个吊舱、颜色、基座、转向和离赛道的距离均为建模估算。远离摩天轮超过 1.3 公里时停止更新吊舱，接近后按比赛时钟恢复角度。
- 铃鹿官网注明每舱最多六人。高画质舱内设两排长凳和零至六名乘客，舱侧采用弧形半透明玻璃，轮缘有 512 颗红白灯。立柱、灯光和玻璃材质为原创估算。吊舱部件的顶点与投影共用轮转角度，单独更新 32 块环形舱窗的位置。
- 官方页面列出每个吊舱的容量为 6 人。高画质下在窗内绘制 0 至 6 名乘客的剪影，增加轮圈交叉撑杆、窗框和吊舱侧边饰条。登乘站的顶棚、台阶和护栏按游戏模型估算。
- [蒙扎英文赛道介绍](https://www.monzanet.it/en/circuit/)列出第二减速弯的 9 号看台。Lesmo 和 Ascari 的裁判岗以进弯里程选址，配有分区牌和工作人员。高架摄影平台带攀梯、交叉撑杆、摄影师和长焦相机。各站的裁判岗、摄影平台及救援车通过同一套场地占用规则避让道路和看台，候选位置均不可用时跳过该设施。

## 银石、勒芒、伊莫拉与奥斯汀

- [Miró Rivera 的露天剧场介绍](https://www.mirorivera.com/austin360-amphitheater)说明奥斯汀塔红色钢管在塔脚展开成舞台上盖。场景按此关系连接塔体与舞台，在道路净空足够时生成扇形顶棚、音箱阵列、灯具和上下台踏步。约 34 米台宽、13 米顶高、侧桁架和设备布局为估算。未建完整剧院观众区。

- 勒芒维修楼末端的四面计时塔与屋顶数字钟为游戏设计。计时塔在比赛模式显示本局车手名次和米制差距，计时模式显示当前圈和上一圈的时间。塔基中心在游戏起点后 186.7 米、维修墙外 8.6 米，塔顶设双层护栏、斜撑与天线。高度、外观和位置未做实地测量。

- [勒芒 2027 年看台分区图](https://assets.lemans.org/explorer/pdf/courses/2027/24-heures-du-mans/billetterie/2027-24ha-plan-tribunes.png)用于主直道 T10 至 T22 看台顺序及维修楼 T52 标记。[ACO 票务说明](https://www.24h-lemans.com/en/practical-info/ticketing/grandstands)列出 T17、T18 会员区。模型采用 2026 年的参赛规模和 2027 年的分区，屋顶高度、房间和分区长度为估算。另据[主办方道路照片](https://api.lemans.org/media/cache/component_photo_1200/assets/fileuploads/68/45/6845d8ea77ab1.jpg)补入公路并道箭头及消防指示牌。

- [2026 年 ACO 补充规则第 13 页与第 31 页](https://assets.lemans.org/explorer/pdf/courses/2026/24-heures-du-mans/regulations/2026-24-hours-of-le-mans-supplementary-regulations.pdf)列出 62 个正选名额，并允许车队共享车库。游戏采用一车一门，按 31 个双门开间分配，主直道右侧维修楼两翼上方设 12 排有顶看台，中央为全景包厢。每门 5.7 米的名义宽度、组别与看台分布按游戏空间估算。

- [勒芒 24 小时赛官方公路介绍](https://www.24h-lemans.com/en/news/why-is-the-24-hours-of-le-mans-run-on-public-roads-58347)、[ACO 道路照片](https://api.lemans.org/media/cache/api_news_large/assets/fileuploads/62/9c/629c9b01a06a0.jpg)和[直道航拍图](https://www.historyracingpedia.com/assets/images/helicopter-start-mulsanne.jpg)用于 Hunaudières 的普通道路标志与白线。方向依照赛道弯向，沿线位置为估测。

- [2026 年 ACO 勒芒 24 小时赛补充规则，第 14.9 条及附录 11](https://assets.lemans.org/explorer/pdf/courses/2026/24-heures-du-mans/regulations/2026-24-hours-of-le-mans-supplementary-regulations.pdf)用于 35 个岗亭、9 个慢区的顺序和旗板信号。位置由弯道与平面图估算，信号保持 7 秒为游戏简化。

- [美洲赛道主看台公开资料](https://en.wikipedia.org/wiki/Circuit_of_the_Americas#Main_Grandstand)记录 65 英尺高度和约 5,400、2,900、750 人的三层容量。[赛道场馆介绍](https://circuitoftheamericas.com/venue/main-grandstand-suites/)列出顶层包厢的室内和阳台布局。游戏按 13 排、7 排和阳台观众分别绘制三层，顶篷名义高度 19.812 米。座位、门窗、梁柱与斜撑尺寸为估算。

- [FIA 2025 年美国站维修区图第 3 页](https://www.fia.com/system/files/decision-document/2025_united_states_grand_prix_-_event_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_quarantine_zone_map_red_zones_map.pdf)用于定位奥斯汀主直道左侧的 34 间车库。前两间为 FIA，第 3 和第 34 间为 FOM，其余每三间一个游戏车队。主看台位于对侧。五处间隔、6.72 米开间、18.6 米进深和起终线相对位置为场景估算。

- [美洲赛道观景塔公开资料](https://en.wikipedia.org/wiki/Circuit_of_the_Americas#Observation_tower)列出塔高 251 英尺、观景平台高度 230 英尺、双螺旋楼梯 419 级，以及 18 根红色钢管。[建筑师 Miró Rivera 项目介绍正文](https://www.mirorivera.com/cota-grandstand)说明红色钢管直径为 8 英寸，平台有局部玻璃地板，模型据此设置钢管半径 0.1016 米、半透明玻璃和支架。高画质为两条螺旋路径各绘制 419 级踏板，低画质合并楼梯段。方位、曲线、旋转圈数和平台人群均为估算。

- [勒芒主办方与固特异公告](https://www.24h-lemans.com/en/news/aco-and-goodyear-announce-strategic-enhancements-to-the-24-hours-of-le-mans-experience-60185)说明将沿用原邓禄普人行桥结构。游戏按现有道路模型的 759 米位置构建带胎肩和纵向沟槽的连续拱面，增加检修灯槽、桥墩和上下楼梯。桥体尺寸、色带和沿拱面排列的 LE MANS 字样均为游戏设计，未采用特定赛季的广告画面。
- 根据 © OpenStreetMap contributors 的[桥面轮廓](https://www.openstreetmap.org/way/975419383)、[赛道中心线](https://www.openstreetmap.org/way/773623627)、[西北侧阶梯](https://www.openstreetmap.org/way/167562784)和[东南侧阶梯](https://www.openstreetmap.org/way/256129643)推算，桥面平面长约 35.83 米、宽约 6.63 米，两侧楼梯的水平长度约为 19.88 和 22.95 米。游戏保留原拱面居中布置，在两端增设不等长平台、各四跑钢梯和扶手。高度、踏步数、楼梯宽度和支撑设计为估计，未复原实际桥面与中心线之间的小角度斜交。
- 以桥中心线为原点，采用 © OpenStreetMap contributors 的 [T9 Goodyear](https://www.openstreetmap.org/way/225920246)、[T8 Panorama](https://www.openstreetmap.org/way/1024899981)、[T7 Rondeau](https://www.openstreetmap.org/way/1513475703)、[T6 Bell](https://www.openstreetmap.org/way/1513475704)、[5 号救援站](https://www.openstreetmap.org/way/225920251)和[相邻棚屋](https://www.openstreetmap.org/way/975424045)的轮廓安排四座看台和两座开放式救援棚。朝向与长度按地图投影估算，行数、顶盖和内部设备为近似建模，实际席位数量未复核。

- [Populous 的银石项目介绍](https://populous.com/project/silverstone-circuit)给出维修区建筑全长 360 米，描述了向末弯聚拢的连续折线屋顶。模型用 30 个 12 米开间拼接玻璃层和三角形金属屋面，沿直道采样高程。屋面折线、悬挑、钢梁、开间和离起终点的距离为估算。
- [F1 银石赛道指南](https://www.formula1.com/en/racing/2025/great-britain/circuit)推荐 Becketts 和 Stowe 看台。[F1 伊莫拉赛道指南](https://www.formula1.com/en/racing/2025/emiliaromagna/circuit)介绍 Acque Minerali 外侧观众区。游戏沿近弯直道分段生成看台，银石使用蓝灰座椅与挑檐，伊莫拉采用蓝白座椅和意大利三色横幅。伊莫拉的控制塔、桥和银石 Wing 屋面根据赛道建筑风格设计，尺度和外形未经建筑图纸校准。
- [勒芒 24 小时赛票务资料](https://www.24h-lemans.com/en/tickets/race/grandstands-10229952894827)说明大看台观赛安排。[奥斯汀场馆指南](https://circuitoftheamericas.com/venue/)列出主看台、12 号弯和 15 号弯无障碍座席及场内急救设施。游戏在 Dunlop、Tertre Rouge、Mulsanne、Porsche 和奥斯汀部分弯道安排观众区，具体位置、看台覆盖比例、设施种类和人数为估算。

- 在奥斯汀第 12 和第 15 弯各取一段可布置看台的区域，把末三排改成无障碍观景平台，增设电梯外门、低栏杆、轮椅观众和蓝色预留位。上述位置和构造为示意设计，未依据实际建筑平面定位。

- [勒芒 Panoramic 24](https://www.24h-lemans.com/en/hospitalities/panoramic-24) 位于维修区上方，提供维修区和主直道全景视野。本地程序在维修楼面向维修区的一侧生成玻璃全景包厢和遮阳露台。高度、跨度和柱位按相邻车库长度估算。
- 勒芒的弯道路肩采用蓝黄相间的场景配色，分段长度沿用游戏的 2.52 米名义间距，实际分界点随路面网格取整。颜色、分段和铺设范围未经逐弯测绘，只影响视觉表现。
- 起终点维修楼上方的双面报时屏显示本局从起跑开始累计的时间，按秒刷新。屏幕造型为游戏设计，正赛沿用当前圈数规则。

## 上海国际赛车场

- [FIA 2025 中国站维修区图第 3 页](https://www.fia.com/system/files/decision-document/2025_chinese_grand_prix_-_event_notes_-_circuit_map_pit_lane_and_quarantine_zone.pdf)标有 A、B、C 和 1 至 33 共 36 个门位，C、6、12、18、24、30 之后各有一处间隔。按门位次序保留 FIA、FOM、FIA VIP 与仓储标识。共享门按车队分区合并，车队名称和涂装使用原创设计。门距和通道宽暂取 7.2 米。
- 两座观景厅顶部沿横向使用 96 段曲面，分别构造外壳、红色收边和底部檐板。主看台上层留出桥墩位置，对侧桥座落在维修楼顶层。
- [F1 中国站指南](https://www.formula1.com/en/racing/2025/china/circuit)推荐 K 看台观看第 14、15 弯的超车。[上海赛车场看台指南](https://f1destinations.com/tickets-chinese-f1-grand-prix/)介绍 A 主看台、有部分露天座位的 B 看台、发夹弯入口的 H 看台和出口的 K 看台。场景以发夹弯的进出弯里程定位 H、K 区，各安排 6 个双开间膜结构罩棚。靠近第一弯布置露天 B 区。
- [上海赛车场资料](https://en.wikipedia.org/wiki/Shanghai_International_Circuit)描述跨越主直道的翼状观景平台。游戏两座跨线观景厅在桥墩内侧设玻璃带和遮阳板，外侧有观景挑台。看台尺寸、挑台跨度、材料及安装位置为建模估算，缺少施工图及实地坐标校验。

## 高速弯及坡道观众区

- [F1 荷兰站](https://www.formula1.com/en/racing/2025/netherlands/circuit)推荐 Tarzan、Hugenholtz 和 Arie Luyendijk 附近的观赛区域。[巴西站](https://www.formula1.com/en/racing/2025/brazil/circuit)介绍起终点直道入口的 A 看台和 Senna S 附近的 M 看台。[西班牙站](https://www.formula1.com/en/racing/2025/spain/circuit)介绍第一弯外侧的 A 看台。[匈牙利站](https://www.formula1.com/en/racing/2025/hungary/circuit)介绍主直道周边看台与盆地地形。
- 观众区以各自弯道的进出弯里程布置。约每 12 米设置一个建筑单元，纵坡较大时各段保持水平并设置独立侧栏。曲率过大、与邻近道路或预留建筑间距不足时跳过单元，所以每条赛道最终生成的座位段数可能与设计值不同。看台色彩、顶棚、横幅和摄影平台位置仍是程序设计结果。
- 发生较强碰撞后，玩家周围 430 米内最近的场边救援车会按比赛时钟交替亮起车顶警示灯，持续约 5 至 11 秒。此效果只表现现场响应，不模拟救援车调度、黄旗规则或医疗响应流程。

## 摩纳哥街道与隧道

- [摩纳哥市政府的 Stade Nautique Rainier III 介绍](https://www.mairie.mc/le-stade-nautique-rainier-iii)公布泳池为 50×20 米，跳台高 1、3、5 米，滑道长 45 米，池岸可租用躺椅和遮阳伞。模型在第 14 和第 15 弯之间朝陆地一侧布置，采用上述主要尺寸。滑道简化为直坡，跳台分布与岸线按游戏路线估算。水面用程序波纹和反光表现，未模拟水体动力学。

- [FIA 2025 年摩纳哥站维修区平面图，第 3 页](https://www.fia.com/system/files/decision-document/2025_monaco_grand_prix_-_race_directors_event_notes_-_circuit_map_pit_lane_map_ers_battery_containment_area_red_zones.pdf)给出 13 组车库与分隔通道，模型按每组三门、前两组和末组为赛事机构的方式分配。十支车队的名称和涂装为原创。参照[赛道改造历史](https://en.wikipedia.org/wiki/Circuit_de_Monaco)，双层维修楼隔开主直道和维修通道，车库面向港口一侧，临赛道面布置计时席、摄像机、观众阳台和遮阳伞。楼段总长 209.5 米、进深 11.7 米、高度与两处过道净宽均为场景估算。车库门状态为装饰性模拟。
- [赛事票务资料](https://www.monaco-grand-prix.com/)和[F1 赛道导览](https://www.formula1.com/en/racing/2025/monaco/circuit)用于主直道 X1 与 X2、赌场广场 B、港区 K 和泳池 N 看台分区。模型在可用直线段沿护栏分段布置，排数和坐标由游戏街道净空估算。

- [FIA 2021 摩纳哥站赛会说明第 23.3 节](https://www.fia.com/sites/default/files/decision-document/2021%20Monaco%20Grand%20Prix%20-%20Race%20Directors%27%20Event%20Notes%20Version%202.pdf)用于第 10、11 弯右侧重返赛道信号。真实比赛由裁判控制，游戏每秒八次预测主赛道来车，预测窗口 2.4 秒。位置、距离和时间阈值为游戏估算，不自动判罚。

- [圣德沃特教堂介绍](https://en.wikipedia.org/wiki/Sainte-D%C3%A9vote_Chapel)和[赛道导览](https://en.wikipedia.org/wiki/Circuit_de_Monaco)说明首弯以教堂命名，教堂位于护栏外侧。模型按游戏路线布置双坡瓦顶、钟楼和放射状窗格。沿街布置 Boulevard Albert Ier、Avenue d’Ostende、Place du Casino 和 Avenue des Beaux-Arts 四块路牌。建筑尺度、朝向、路牌位置和装饰细节为估算。

- [蒙特卡洛赌场官方资料](https://www.montecarlosbm.com/en/casino-monaco/casino-monte-carlo)介绍了美好年代建筑风格，[F1 摩纳哥站指南](https://www.formula1.com/en/racing/2025/monaco/circuit)介绍了赌场广场。第 4 弯内侧按游戏路线布置双塔、旋转曲面屋顶、三座拱门、静态罗马数字钟面和门廊。建筑尺寸、位置、颜色与钟面时间均为设计估算。

- 在游戏路线的坡段、街角和港口区间布置间断的旧车道线、人行横道残漆、带防滑格纹的井盖、沥青修补边和排水格栅。四种图案共享一张程序生成的 512 像素方形纹理，沿路宽与横坡投影。位置、尺寸和磨损程度均为场景估算，未按特定赛季实测，装饰层不改变路面附着力和车辆碰撞。

- 第 6 弯内岛保留三株棕榈。树干采用旋转截面生成叶柄脱落形成的环痕，叶轴沿抛物线弯折，各片小叶按轴向位置调整宽度、垂度和色调。数量与树形采用艺术化估计，低画质按比例降低分段数。

- 摩纳哥沿街建筑的首层设条纹遮阳篷与玻璃橱窗，住宅阳台按固定随机种子分布花箱、卷篷和观众。观众复用赛道看台的转头、挥手和远景替代模型。

- [蒙特卡洛费尔蒙酒店](https://www.fairmont.com/en/hotels/monte-carlo/fairmont-monte-carlo.html)介绍朝向海面和发夹弯的独立露台，以及屋顶泳池。模型沿隧道中段布置约 120 米的退台式立面，加入临海阳台、遮阳棚和楼顶泳池。第 6 弯外侧设九段观景翼楼，带金属立柱、入门门廊、落地窗和带桌椅或观众的独立阳台。翼楼平面与层数、入口题字、楼层和开间为场景估算，屋顶泳池为装饰几何。

- 隧道沿用游戏遮雨与混响设定的 240 米覆盖区，中心点在本地路线的 1,695 米处。两排共 80 盏顶灯采用自发光外观，路面明暗由顺应道路横坡和宽度的透明顶点色带绘制，包含洞口过渡、开窗侧采光与灯下亮区。灯位和参数为程序设计，未做现场照度测量。

## 发车区和维修楼

- [2020 托斯卡纳站 FIA 文件第 11 页](https://www.fia.com/sites/default/files/decision-document/2020%20Tuscan%20Grand%20Prix%20-%20Race%20Directors%27%20Event%20Notes%20Version%202.pdf)给出穆杰罗维修区在行车左侧，主看台在右侧。20 个编号开间中，首间用于赛事管理，19 和 20 间属 FIA。首层按 10.8 米开间、18.6 米进深估算。光伏板随主看台移至对面。
- [2021 俄罗斯站 FIA 文件第 12 页](https://www.fia.com/sites/default/files/decision-document/2021%20Russian%20Grand%20Prix%20-%20Race%20Directors%27%20Event%20Notes%20Version%202.pdf)给出索契维修区 33 间车库，前四间属 FIA，第 5 间为赛事管理。第 5、11、17、23、29 间后留出通道。6.4 米开间、18.6 米进深和位置按游戏场地估算。索契和穆杰罗的共享车库简化为一门一队。

- [2020 艾费尔站 FIA 文件第 13、14 页](https://www.fia.com/sites/default/files/decision-document/2020%20Eifel%20Grand%20Prix%20-%20Race%20Directors%27%20Event%20Notes%20Version%202.pdf)列出纽博格林 GP 的 33 间车库。游戏采用 6.7 米开间，前三间进深 18.6 米，其余 18.5 米。第 3、9、15、21、27 门后留出通道。通道宽度按图上相邻门号间距估算，图中两处 9.8 米和 8.7 米分段的内墙省略。沿直道的绝对位置按模型空间推算。
- [2019 德国站 FIA 文件第 7、9 页](https://www.fia.com/sites/default/files/decision-document/2019%20German%20Grand%20Prix%20-%20Race%20Directors%27%20Event%20Notes%20Version%202.pdf)给出霍根海姆 0 至 47 的车库编号，跳过 13。游戏按图使用 3.5 至 4 米开间及 17.4 米进深，第 25、26 门之间设独立设备间。第 47 门按 3.8 米估计，设备间总宽 6.1 米为估算，部分共享车库按单一车队标注。两座德国赛道均以虚构车队代替当年参赛者，局部房间、立面与楼层布局为程序设计。

- 车库布局参考下文信号灯板条目列出的 FIA 2025 年赛事文件。澳大利亚站第 3 页的 41 个编号车库按反向排列，37 至 41 号供 FIA 使用。1 号门外另设两间未编号的 FOM 办公室，按图上相邻门号间距估算开间宽 9.3 米，办公室和车库之间留 6.4 米通道。墨西哥城站第 3 页给出 33 间，开头两间供 FIA 使用，第三间为 FOM。
- 阿塞拜疆站第 2 页给出 44 间，前四间属 FIA，第 5、6 间为 FOM，42 至 44 间为轮胎室。圣保罗站第 3 页门号从 00 到 23，00 为 FIA，01 至 20 每两间分给一支游戏车队，末三间为轮胎室。两站维修楼在行车方向左侧。阿布扎比站第 3 页列出 40 间，前四间为 FIA，第 5、6 间为 FOM，末三间为仓储与 F1 VIP 用房。该图快速通道在车库上方，维修楼在行车方向右侧。
- 以上五站维修楼按进深 18.6 米制作。圣保罗采用 8.2 米开间，其他四站采用 6.4 米开间。开间、进深、楼层、纵坡、通道宽度及位置为估算。多个车队合用车库的情况简化为一个门号对应一支原创车队。维修楼的通道以梁柱、灯具、边线及路障表现，未改变可驾驶区域。
- 依据 FIA 2025 年三站文件第 3 页，伊莫拉设置 A、B、C 三间 FIA 车库，1 至 2 号为 FOM，3 至 32 号每三门一组。斯帕共 42 间，1 和 42 号为 FOM，第 2 间为 FIA 与 FOM 共用，第 3 至 5 间为 FIA。吉达共 45 间，前四间为 FIA，第 5 间为 FOM，余下每四间一组，维修楼在行车左侧。模型按 18.6 米进深和 6.4 米开间估算，伊莫拉开间为 6.1 米。门号间隔用于估算通道位置。
- 高画质车库门外排水沟与胎印按每个开间内的单、双或三门车库分布。湿地使用程序生成的粗糙度贴图区分局部反光，水迹不参与车辆动力学计算。
- 雨滴涟漪在车库门前按世界坐标生成，并在距离相机 9 至 35 米之间淡出。积水区域和排水沟旁的水线影响表面明暗及反射的清晰度。
- 主直道维修侧路肩铺装、草丛分布和赛道指示牌共用 `surface.js` 给出的范围。采用单门布局表的各站依据车库总长、通道和相对起终线的偏移确定路肩起止里程。蒙扎采用独立的历史建筑范围。此处为场景边界，维修通道仍在护栏外。
- 高画质维修人员佩戴耳机、话筒和护目镜，部分手持工作平板。近处头部按赛车相对方向偏转并保留独立微动作，远处切换简化几何。人物装备和行为为程序化设计。
- 部分辅助用房按门牌用途配置设备。轮胎间摆放推车，仓库用金属货架和设备箱，贵宾区布置沙发、圆桌和实时遥测屏。维修区双头工作灯的亮斑按相机距离逐渐淡出。设备和摆放位置来自程序设计。
- 高画质下部分开放车库在工作台上增加诊断屏、键盘、悬臂灯和手工具，诊断屏共用维修区的车辆数据。远处优先隐藏螺栓等细小部件，之后隐藏较长的细杆件。
- 在主直道曲率允许时，维修墙架设三行插片式提示板。正赛读取实际排名和圈序，计时模式显示上圈成绩或无效圈。插片、夹具和边框为程序绘制，位置选在游戏起终线前方约 57 米，仅在玩家接近并且内容变化时重绘。
- 游戏在起终线安排玩家，前方 9、17、25、33 和 41 米处安排五辆对手车，后方保留 18 个空车位。地面标线和车辆出生点共用里程和横向偏移量。各条标线在相邻路面截面之间插值，24 个发车格合并绘制。位置遵循游戏的起步顺序，未经实地测绘。
- 银石 Wing 下方维修楼按 [FIA 2025 英国站维修区图第 3 页](https://www.fia.com/system/files/decision-document/2025_british_grand_prix_-_event_notes_-_circuit_map_pit_lane_emergency_exits_quarantine_zone_and_red_zones_.pdf)设置 01 至 41 号门，15、25、33 号后为间隔，32、33 号用作轮胎区。将 360 米总长按 44 个等宽单元估算。上层翼形屋面保留 30 个 12 米开间，高画质增加随折面转折的板缝，外缘采用斜撑连接双层檐梁。
- 宽幅玻璃窗使用室内映射，按相机视线与虚拟室内墙面、地板和天花板的交点计算透视。室内包含屏幕、遮板和照明灯带，斜视与远处逐渐淡出。此效果只作用于窗面着色，不参与车辆碰撞及场景间接光计算。
- 近处窗内的工作台、显示器和桌腿使用额外的中景平面计算遮挡和视差。部分窗扇有不同高度的百叶帘，并在窗框边缘模拟阴影。这层细节随距离在 45 至 88 米间渐隐。
- 雨天玻璃的静态挂水痕迹与粗糙度共用一张程序纹理。高画质通过高度通道扰动反射方向，降低画质后仅保留粗糙度变化。
- 每个发车位的旧轮印按轮距、起步距离和轻微侧滑绘制，属于视觉效果。车辆在本局留下的橡胶仍由动态路面模块单独计算。

## 赞德福特观赛露台和赛道哨站

- [FIA 荷兰大奖赛 2025 年维修区平面图](https://www.fia.com/system/files/decision-document/2025_dutch_grand_prix_-_event_notes_-_circuit_map_pit_lane_map_emergency_exit_map_quarantine_zone_and_red_zones_.pdf)第 3 页列出 00、0、01 至 32 共 34 个门位。模型保留起始三个 FIA 门位、14 号 FOM 和 26、27 号之间的间隔，按图示分组安排虚构车队。把独立的 27 至 32 号划给六间露台车库、间隔按 8.5 米设计，属于场景推断。
- [Pitlane Lounge](https://www.circuitzandvoort.nl/en/locations/pitlane-lounge/)在比赛期间提供六间维修车库，活动厅共 750 平方米，模型取每间 6.25 米宽和 20 米深。[Bernie’s Lounge](https://www.circuitzandvoort.nl/en/locations/bernies-lounge/)在维修区出口，面积 252 平方米，可朝三个方向观赛，游戏取 21×12 米玻璃厅。[主看台](https://www.circuitzandvoort.nl/en/locations/main-grand-stand/)于 2020 年翻新，提供有顶观众席。官网列出的 2,750 人为活动容量，游戏没有逐席还原，悬索顶篷和各建筑的位置、配色、尺寸比例按游戏主直道估算。

- [赞德福特官方弯道介绍](https://www.circuitzandvoort.nl/en/corners/)记载 Hunserug 第 4 弯右侧的 Dutch Grand Prix Lounge、围网、赛道哨站，并说明第 5 弯右侧有哨站。模型按赛道弯道里程布置，未测量实际坐标。
- [场馆资料](https://www.circuitzandvoort.nl/en/locations/dutch-grand-prix-lounge/)给出 437 平方米室内面积、300 人容量和全景露台。游戏采用 32 米宽、约 13.66 米深的玻璃厅来匹配面积，露台、木饰面、橙色遮阳檐和观众分布按场景设计估算。

## 匈牙利维修区

- [匈牙利赛道场史](https://hungaroring.hu/site/en/aboutus2/history-of-the-track-eng)记载 2022 年启动的改造计划在第二阶段翻新主楼和主看台。游戏为主楼配置了两层玻璃栏板、上层斜撑和遮阳檐，各通道以相邻门号和匈牙利语标识区分。立面造型和构件尺寸均属估算。
- [FIA 匈牙利站 2025 赛事文件第 3 页](https://www.fia.com/system/files/decision-document/2025_hungarian_grand_prix_-_event_notes_-_circuit_map_pit_lane_emergency_exits_map_quarantine_zone_and_red_zones.pdf)列出 01 至 36 号车库。前 6 间按图标注 FIA VIP、FIA 和 FOM，其余每三间一组，使用游戏内车队。平面图每六间留出一段空隙，模型将其表现为通道。6.4 米开间、18.6 米进深、楼层高度、配色、起终线相对位置和通道用途为设计估算。

## 赛道哨站与信号灯板

- 根据 FIA 赛事文件中 Fire extinguishers around the circuit 和 Places to remove cars from the track 两节，九站补充岗亭附近的消防牌。2020 年意大利站采用白底红 F，2021 年俄罗斯站采用橙底白 F，摩纳哥站采用橙色标牌，比利时站采用白底红灭火器配橙色标牌。葡萄牙、西班牙、英国、[奥地利](https://www.fia.com/sites/default/files/decision-document/2021%20Austrian%20Grand%20Prix%20-%20Race%20Directors%27%20Event%20Notes%20Version%202.pdf)和土耳其采用白底红灭火器图案。除意大利外各站另配橙色救援标记。位置按游戏内岗亭拟合。

- 蒙扎 17 个灯板的顺序和赛道内外侧，以及部分 M 哨站编号取自 [FIA 2025 意大利大奖赛赛道图](https://www.fia.com/system/files/decision-document/2025_italian_grand_prix_-_event_notes_-_circuit_map_pit_lane_emergency_exit_map_quarantine_zone_and_red_zones.pdf)第 2 页。各站精确里程与站房外形根据游戏布局估算。

- FIA 2025 年各站赛事文件第 2 页的赛道图列出[上海 20 块](https://www.fia.com/system/files/decision-document/2025_chinese_grand_prix_-_event_notes_-_circuit_map_pit_lane_and_quarantine_zone.pdf)、[铃鹿 22 块](https://www.fia.com/system/files/decision-document/2025_japanese_grand_prix_-_event_notes_-_circuit_map_pit_lane_quarantine_and_red_zone.pdf)、[斯帕 21 块](https://www.fia.com/system/files/decision-document/2025_belgian_grand_prix_-_event_notes_-_circuit_map_pit_lane_emergency_exits_quarantine_zone_and_red_zones.pdf)、[赞德福特 18 块](https://www.fia.com/system/files/decision-document/2025_dutch_grand_prix_-_event_notes_-_circuit_map_pit_lane_map_emergency_exit_map_quarantine_zone_and_red_zones_.pdf)信号灯板。游戏按图内弯道和对应的游戏弯号拟合灯板里程，站点坐标仍为估算。

- 另据 FIA 2025 年[英国站赛道图第 2 页](https://www.fia.com/system/files/decision-document/2025_british_grand_prix_-_event_notes_-_circuit_map_v2.pdf)、[奥地利站赛道图第 2 页](https://www.fia.com/system/files/decision-document/2025_austrian_grand_prix_-_event_notes_-_circuit_map_pit_lane_emergency_exit_map_quarantine_zone_red_zones.pdf)和[加拿大站赛道图第 3 页](https://www.fia.com/system/files/decision-document/2025_canadian_grand_prix_-_event_notes_-_circuit_map_pit_lane_emergency_exits_map_ers_battery_containment_area_red_zones.pdf)，银石、红牛环和蒙特利尔分别布置 17、16、15 块信号灯板。上述八站共计 146 块，灯板位置与哨站编号按图估算。红牛环在游戏中一圈长 4,318 米，赛事图标注 4,326 米，存在 8 米差异。

- FIA 2025 年赛事文件第 2 页还列出[摩纳哥站 19 块](https://www.fia.com/system/files/decision-document/2025_monaco_grand_prix_-_race_directors_event_notes_-_circuit_map_pit_lane_map_ers_battery_containment_area_red_zones.pdf)、[匈牙利站 19 块](https://www.fia.com/system/files/decision-document/2025_hungarian_grand_prix_-_event_notes_-_circuit_map_pit_lane_emergency_exits_map_quarantine_zone_and_red_zones.pdf)、[巴林站 18 块](https://www.fia.com/system/files/decision-document/2025_bahrain_grand_prix_-_event_notes_-_circuit_map_v4.pdf)和[美国奥斯汀站 20 块](https://www.fia.com/system/files/decision-document/2025_united_states_grand_prix_-_event_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_quarantine_zone_map_red_zones_map.pdf)信号灯板。上述十二站合计 222 块，灯板位置及哨站匹配仍为估算。

- [FIA 西班牙站 2022 年赛事文件第 2 页](https://www.fia.com/sites/default/files/decision-document/2022%20Spanish%20Grand%20Prix%20-%20Event%20Notes%20-%20Circuit%20Map%20v2.pdf)记录了保留末段减速弯的旧版布局，游戏按该图配置 17 块信号灯板。计入西班牙站后，十三站合计 239 块。

- 另据 FIA 2025 年赛事文件，按[墨尔本第 2 页](https://www.fia.com/system/files/decision-document/2025_australian_grand_prix_-_event_notes_-_circuit_map_pit_lane_and_quarantine_zone.pdf)布置 20 块、[亚斯第 2 页](https://www.fia.com/system/files/decision-document/2025_abu_dhabi_grand_prix_-_event_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_quarantine_zone_and_red_zones.pdf)布置 30 块、[巴库第 3 页](https://www.fia.com/system/files/decision-document/2025_azerbaijan_grand_prix_-_event_notes_-_circuit_map_pit_lane_quarantine_zone_and_red_zone.pdf)布置 21 块、[滨海湾第 4 页](https://www.fia.com/system/files/decision-document/2025_singapore_grand_prix_-_event_notes_-_circuit_map_pit_lane_emergency_exits_map_and_quarantine_zone.pdf)布置 16 块、[墨西哥城第 2 页](https://www.fia.com/system/files/decision-document/2025_mexico_city_grand_prix_-_event_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_and_quarantine_zone_area.pdf)和[英特拉格斯第 2 页](https://www.fia.com/system/files/decision-document/2025_sao_paulo_grand_prix_-_event_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_quarantine_zone_and_red_zones_map.pdf)各布置 16 块。共十九站 358 块主赛道信号灯板，里程和位置按现有赛道几何拟合。

- 根据 FIA 2025 年赛事文件第 2 页另布置[迈阿密 20 个](https://www.fia.com/system/files/decision-document/2025_miami_grand_prix_-_event_notes_-_circuit_map_pit_lane_quarantine_zone_emergency_exits_and_red_zones_.pdf)、[卢赛尔 21 个](https://www.fia.com/system/files/decision-document/2025_qatar_grand_prix_-_event_notes_-_circuit_map._pit_lane_drawing_emergency_exits_map_ers_battery_containment_area_red_zones_map.pdf)、[拉斯维加斯 21 个](https://www.fia.com/system/files/decision-document/2025_las_vegas_grand_prix_-_event_notes_-_circuit_map_v2_pit_lane_drawing_emergency_map_exits_quarantine_zone_and_red_zones.pdf)、[吉达 22 个](https://www.fia.com/system/files/decision-document/2025_saudi_arabian_grand_prix_-_event_notes_-_circuit_map_pit_lane_and_quarantine_zone.pdf)和[伊莫拉 19 个](https://www.fia.com/system/files/decision-document/2025_emilia_romagna_grand_prix_-_race_director_event_notes_-_circuit_map_pit_lane_emergency_exits_quarantine_zone_and_red_zones.pdf)灯位，二十四站合计 461 个主赛道灯位。卢赛尔赛道图的两处 `08` 均保留原标号，按两个不同位置计数。

- 二十四站的 DRS 标记参考此节所列 FIA 赛道图，按游戏中的弯心、入口和出口拟合。墨尔本第一激活区始于 TSP11 后 130 米，TSP11 位置由赛道图估算。DRS 白线与一级方程式赛车的减阻区起点共用 `aero.js` 的 `drsLines`，是否允许激活还取决于比赛模式和车辆工况。

- 根据 FIA 2021 年[法国站赛事文件](https://www.fia.com/sites/default/files/decision-document/2021%20French%20Grand%20Prix%20-%20Race%20Directors%27%20Event%20Notes%20Version%202.pdf)与[葡萄牙站赛事文件](https://www.fia.com/sites/default/files/decision-document/2021%20Portuguese%20Grand%20Prix%20-%20Race%20Directors%27%20Event%20Notes%20Version%202.pdf)，保罗·里卡尔和波尔蒂芒各增加 19 块主赛道灯板、候选裁判站和 DRS 标记，合计二十六站 499 块主赛道灯板。灯位按游戏现有路线估算。

- [土耳其 2021](https://www.fia.com/sites/default/files/decision-document/2021%20Turkish%20Grand%20Prix%20-%20Race%20Directors%27%20Event%20Notes%20Version%202.pdf)、[俄罗斯 2021](https://www.fia.com/sites/default/files/decision-document/2021%20Russian%20Grand%20Prix%20-%20Race%20Directors%27%20Event%20Notes%20Version%202.pdf)及[托斯卡纳 2020](https://www.fia.com/sites/default/files/decision-document/2020%20Tuscan%20Grand%20Prix%20-%20Race%20Directors%27%20Event%20Notes%20Version%202.pdf)的 FIA 赛事文件作为三站 59 处灯位的参考，累计二十九站 558 块主赛道灯板。位置按游戏线路近似还原。

- [艾费尔 2020](https://www.fia.com/sites/default/files/decision-document/2020%20Eifel%20Grand%20Prix%20-%20Race%20Directors%27%20Event%20Notes%20Version%202.pdf)和[德国 2019](https://www.fia.com/sites/default/files/decision-document/2019%20German%20Grand%20Prix%20-%20Race%20Directors%27%20Event%20Notes%20Version%202.pdf)的 FIA 文件补入纽博格林 GP 与霍根海姆共 33 块灯板，共计三十一站 591 块。纽博格林 GP 的最后一弯在该场次资料中为 T15，游戏内对应第 16 弯。

- 参考 2021 年俄罗斯站文件 IMAGE 1 至 3 和土耳其站文件 IMAGE 1 至 2，索契第 2 弯使用橙色路肩和橙黑色引导块，伊斯坦布尔第 1、9 弯使用绿色路肩、黄色减速条、黑黄减速带和红白色弹性短柱。距离按照片和现有缓冲区宽度估算。

- [2020 年意大利站第 20.1、20.2 节](https://www.fia.com/sites/default/files/decision-document/2020%20Italian%20Grand%20Prix%20-%20Race%20Directors%27%20Event%20Notes%20Version%202.pdf)用于蒙扎第 1、2 弯的四列交错泡沫引导块与第 5 弯的黄黑减速带和黄线短柱。[2021 年西班牙站第 21.1 节](https://www.fia.com/sites/default/files/decision-document/2021%20Spanish%20Grand%20Prix%20-%20Race%20Directors%27%20Event%20Notes%20Version%202.pdf)用于第 1、2 弯的减速带、黄色凸起及第 3 弯前的两根短柱。位置和长度适配游戏现有缓冲区，蒙扎的回归通道模型使用现有边带。
- [2021 年英国站第 21 节](https://www.fia.com/sites/default/files/decision-document/2021%20British%20Grand%20Prix%20-%20Race%20Directors%27%20Event%20Notes%20Version%202.pdf)记载第 9、15 弯黑白路肩，[同年比利时站第 21 节](https://www.fia.com/sites/default/files/decision-document/2021%20Belgian%20Grand%20Prix%20-%20Race%20Directors%27%20Event%20Notes%20Version%202.pdf)记载第 4、9、19 弯红黄路肩。游戏将两组配色分别推广到两站的全程。[2021 年摩纳哥站第 14.2 节](https://www.fia.com/sites/default/files/decision-document/2021%20Monaco%20Grand%20Prix%20-%20Race%20Directors%27%20Event%20Notes%20Version%202.pdf)用于第 4 弯内侧的低平涂装路肩。

## 蒙特利尔发夹弯与冠军墙

- [FIA 2025 加拿大站维修区图第 2 页](https://www.fia.com/system/files/decision-document/2025_canadian_grand_prix_-_event_notes_-_circuit_map_pit_lane_emergency_exits_map_ers_battery_containment_area_red_zones.pdf)另用 01 至 43 表示赛时分区，其中 21 为步行通道。游戏按该分区安排一层门面和法语标牌，保留原有上层 13 跨接待区及两端控制室。每个编号分配的宽度按 208 米等分估计，现场固定门扇与赛事分区的准确对应关系未取得。
- 依据 [FIA 2025 加拿大站赛事说明第 2 版第 17、20、21、25 节](https://www.fia.com/system/files/decision-document/2025_canadian_grand_prix_-_race_directors_event_notes_v2.pdf)设置橙色回场线、黑色末端、14 弯蓝线、灭火器和荧光橙色救援墙标。4、8、14 弯出口按白线外沿到墙体 1.8 米布置，玩家和对手共用墙体坐标。1、9、14 弯的铺装缓冲区分别比通用路肩向外扩展至多 8.4、4.8、4.8 米。2、8、10、13 弯内侧路肩各留三道排水切口，标称宽度 72 毫米。缓冲区扩展量、切口尺寸、数量和位置、护墙过渡长度及道具尺寸均为估算。
- [公园管理方的维修楼工程说明](https://www.parcjeandrapeau.com/en/development-projects-work/espace-paddock-circuit-gilles-villeneuve-montreal/)记录三层楼、最多 13 支车队各两扇正门、水平布置的两层控制室、Y 形钢结构和四块赛时大屏。二层开放露台 3,217 平方米，三层带顶座席露台 5,075 平方米，另有 485 平方米露天绿化露台。[场馆资料](https://www.parcjeandrapeau.com/en/venues/espace-paddock-corporate-events-hall-rental-montreal/)列出 15,000 平方英尺的活动厅。模型根据这些面积和估算的 240 米总长推算平面比例，车库进深、立面、楼层高度和建筑位置未经实测。屏幕共用游戏赛车遥测数据。

- [F1 加拿大站赛道指南](https://www.formula1.com/en/racing/2025/canada/circuit)介绍环绕发夹弯的 15、21、24 号看台，以及最后一组减速弯出口的冠军墙。模型按第 10 弯入口、出口和弯心设置三组红灰色观众区，按第 14 弯出口定位右侧墙面。法语标牌沿混凝土墙面贴合，标牌尺寸、配色和文字为程序设计。

## 法国保罗·里卡尔赛道

- [赛道官网设施资料](https://www.circuitpaulricard.com/fr/circuit/pistes-et-infrastructures)列出主维修区 12 个各 170 平方米、可一分为二的车库和 250 平方米的临赛道媒体中心。游戏按每间 12.5 × 13.6 米安排 24 扇编号卷门、遥测工位及后场装卸门，并在维修楼中央设置 25 × 10 米媒体中心、蓝白红檐带和玻璃遮阳片。长宽比、层高、装饰及相对位置为推算。
- 官网还列出第二围场的五间附属车库，可分为十个独立开间。游戏在主楼后方预留装卸通道，并按主楼车库的尺寸估算附属车库。第二围场的位置、面积与装卸设施均为推算，靠近其他赛道段时会省略这组建筑。

## 葡萄牙埃斯托里尔赛道

- [场方技术资料](https://www.circuito-estoril.pt/en/technical-data/)给出 30 间 6.70 × 17 米的赛车车库、另 3 间技术车库以及屋顶露台的 3 处楼梯。模型以 15 个双车库开间、3 间独立技术间和 3 座楼梯出入口体现，技术间尺寸、露台高度及人物分布为估算。官网当前中心线长 4182.72 米，场馆资料不能用来证明游戏内其他年代赛道布局的精度。

- 30 间赛车车库和 3 间技术间设独立后门。三个技术间以葡萄牙语标注验车、称重和器材，增加举升架、四轮秤、斜坡与赛事监视器。室内设备和用途分配均为原创布置，仅供观赏。

## 卡塔尔卢赛尔赛道

- [场方设施介绍](https://www.lcsc.qa/circuit-and-venue-hire)给出 50 间 15 × 6 米赛车车库、两处独立贵宾区及 15 座车队别墅。按 [FIA 2025 卡塔尔站维修区图第 3 页](https://www.fia.com/system/files/decision-document/2025_qatar_grand_prix_-_event_notes_-_circuit_map._pit_lane_drawing_emergency_exits_map_ers_battery_containment_area_red_zones_map.pdf)将 43 号打开作为步行通道，42 号与 44 至 46 号设为贵宾门位，04、22、40 号之后各保留间隔。图中未指定用途的 47 至 50 号作为服务间。别墅及贵宾区的具体位置、建筑尺寸、百叶密度及颜色为推算。

## 南美历史看台

- [布宜诺斯艾利斯赛道历史](https://es.wikipedia.org/wiki/Aut%C3%B3dromo_Oscar_y_Juan_G%C3%A1lvez)记载 4、7、15 和 16 号看台与各车迷群体的联系。游戏保留历史编号，并以发夹弯等路段分配看台位置和色彩。外形与相对位置按游戏弯道估算，未套用 2026 年改建方案。
- 同一历史记录提及 1995 至 1998 年阿根廷大奖赛时期的车库、新闻厅与控制塔。游戏在 24 个双门开间上安排有顶露台、新闻厅和三层控制室。雅卡雷帕瓜采用 28 个双门开间、分段顶棚及两层控制室。开间数量、层高、图案和尺寸按场地设计，未取得当年的建筑图和逐门记录。岗亭、维修设备及虚构车队沿用游戏设定。
- 阿根廷赛道的建设史还记载了三层看台，游戏在方吉奥直道外侧布置 12、9、9 排的阶梯式三层观众席。雅卡雷帕瓜在维修区对面另设 20 排露天看台。排数、分区、颜色、支撑柱及具体位置为推算。
- [雅卡雷帕瓜历史记录](https://en.wikipedia.org/wiki/Aut%C3%B3dromo_Internacional_Nelson_Piquet)描述了长后直道旁的露天大看台。游戏沿第六弯和第七弯之间现有直线布置 26 排座席，在北弯出口和首弯另设观赛区。游戏后直道目前短于历史记录中的 900 米，因此看台长度、分区名称和座椅颜色是适配设计。

## 巴林萨基尔赛道

- 萨基尔塔玻璃、阳台围护栏、支架与灯条随楼层半径分段建模。高画质每层 32 段，低画质 16 段。层数、玻璃色泽、雨天反射与照明布局为估算。

- [2021 巴林站 FIA 文件第 8 页和第 10 页](https://www.fia.com/sites/default/files/decision-document/2021%20Bahrain%20Grand%20Prix%20-%20Race%20Directors%27%20Event%20Notes%20Version%202.pdf)给出 A、B、C 三间赛事用房及 0 至 35 号车库。游戏保留 35 号仓储间，按 6 间一组布置 6 组车库及上方的玻璃厅，参考场地方介绍的 6 间相连的 Paddock Club 演播室。6.4 米开间、18.6 米进深、走廊宽度和演播室相对位置为估算。共用车库按单一车队分配。

- [BIC 场地介绍](https://www.bahraingp.com/corporate-sales/our-venues/)将萨基尔塔定位于一号弯内侧，设有 360° 观景阳台。游戏把塔和旗杆同步移至入弯前约 63 米、右侧约 54 米，环形围栏和挑板随楼层外扩。主看台上层以 17 开间各两室布置 34 间包厢，Oasis 观赛区中段预留 6 开间共 12 间带独立阳台的包厢。数量取自场方资料，塔身尺寸、包厢布局与屋篷伸出量为估算，临近其他路段时会按净空跳过看台开间。
- [F1 巴林站赛道指南](https://www.formula1.com/en/racing/2025/bahrain/circuit)推荐第 1、2 弯外侧看台和能够看到第 8 至 11 弯的观赛区。游戏按第 1、2 弯的入口和第 10 弯后的直道布置观众席，按座位排数调整张拉膜顶的高度与钢索锚点。形状、开间、站点和现场视野均为估算。

## 新加坡滨海湾赛道灯架

- [FIA 2025 年新加坡站第 2 页](https://www.fia.com/system/files/decision-document/2025_singapore_grand_prix_-_event_notes_-_circuit_map_pit_lane_emergency_exits_map_and_quarantine_zone.pdf)列出 41 号为末间车库，第 5、14、23、32 号之后有间隔。游戏沿主直道左侧布置车库，右侧为主看台，车库前五间分配给 FOM 和 FIA，游戏车队简化了共用门的安排。玻璃露台、檐下照明和 6.4 米开间的进深与位置为估算。

- [滨海湾赛道路线说明](https://en.wikipedia.org/wiki/Marina_Bay_Street_Circuit)记载起终点直道在首弯前从本杰明·薛尔思桥下穿过。[桥梁资料](https://en.wikipedia.org/wiki/Benjamin_Sheares_Bridge)记载全长 1.8 公里，在加冷盆地最高约 29 米。模型选取跨赛道的约 252 米，含双幅箱梁、桥墩、支座、伸缩缝与路灯。桥面高度约 20 米、交叉角、车道宽度与墩位均为估算。

- [新加坡大奖赛可持续发展资料](https://singaporegp.sg/sustainability)记载赛道照明已全部换用 LED。游戏在发车门架和保留建筑区之外按道路曲率分段生成悬臂支架、桁架、斜撑与灯箱，使用亮色表面近似 LED 外观。灯具尺寸、间距和数量均为场景估计，未计算实际夜赛照度。

- 参考[新加坡国家公园局的滨海公园介绍](https://www.nparks.gov.sg/visit/parks/park-detail/esplanade-park)和[滨海湾花园东滨水步道](https://www.gardensbythebay.com.sg/en/things-to-do/attractions/bay-east-garden.html)设计沿海散步区。游戏在里程约 3,500–4,493 米的道路两侧铺设碎石纹地砖、排水缝、分段栏杆和木格栅凉棚，配有棕榈花池、行人与长椅。上述两处公园仅供环境风格参考，步道、树种、街道家具和人群位置为程序估算。

- [安德逊桥历史资料汇编](https://en.wikipedia.org/wiki/Anderson_Bridge_(Singapore))列出全长约 70 米，桥宽约 23 米，主梁长约 62 米，两侧人行道共四座花岗岩拱门。游戏采用上述纵向尺寸，用桁架、铆接板、悬挑步道、栏杆、石拱门与灯架表现桥身。为保留现有赛道宽度与车辆通行空间，模型仅采用两侧主梁，横向间距随赛道护墙定位，整体宽度大于资料值。

- [新加坡摩天轮公开资料](https://en.wikipedia.org/wiki/Singapore_Flyer)记载总高 165 米、直径 150 米、三层登乘楼与 28 个外置座舱。游戏按上述数字设计，旋转一周约 32 分钟，各座舱保持水平。轮轴、支架、座舱轮廓与广场位置为目测估计，采用游戏中心线约 4,475 米处右侧 92 米作为底座中心。
- 公开资料列出每舱 26 平方米地板、最多 28 名乘客。模型按 2.72 米估算宽度，长度以面积折算。舱壁以半透明曲面和不透明封边分区，高画质内设双环形加强框、中央长凳、扶手和站立乘客。舱内布局、占用率和玻璃参数为原创估算。

## 雪邦双直道和维修楼

- [赛道方屋顶资料](https://www.sepangcircuit.com/facilities-roof-top/)给出 343 × 30 米的屋顶，面积 10,290 平方米。游戏按此尺寸分成 24 个开间，采用双门布局。车库数量、进深、楼层标高和相对起终线的位置按场景估算。
- [官方接待厅资料](https://www.sepangcircuit.com/facilities-paddock-club/)记载四间观赛厅进深 21 米、高 4 米，长依次为 50、32、50、16 米。第四间标注的 422 平方米与长宽乘积 336 平方米不符，模型依长宽布置。接待厅内部仅以玻璃映射和间隔墙表现。
- [场地资料](https://en.wikipedia.org/wiki/Sepang_International_Circuit)中双向看台和大型伞形遮阳顶用作外观参考。游戏依末弯半径定位两条直道的中线，沿线两侧各布置 29 段、每段 18 排座席。顶部采用曲面网格和逐片肋梁，靠近末弯处设置 16 瓣圆形顶棚。顶棚尺寸、观众数量和建筑标高按游戏赛道推算。

## 吉达滨海观赛区

- [Tilke 设计方的项目说明](https://tilke.de/projects/jeddah-f1-street-circuit/)给出了北端、起终点和南端三处临时看台群及能看见主直道和中段弯道的 Royal Overlook 观景厅。模型在主看台中央安排双面玻璃观景厅和开放平台，在第 13、27 弯前后布置临时看台。开间、层高、装饰、尺寸、看台方位和弯道附近模块数量是游戏估算。照明设施与新加坡站共享参数化模型。

## 亚斯码头酒店

- [F1 阿布扎比站指南](https://www.formula1.com/en/racing/2025/united-arab-emirates/circuit)推荐第六弯前的西看台和主直道看台。游戏按路线在发夹弯、六号弯和码头弯布置五组带织物顶篷的观众席，局部避让码头和酒店。前后位置、青绿色座席、索杆、灯条及排数为程序设计。
- [亚斯岛 W 酒店公开资料](https://en.wikipedia.org/wiki/W_Abu_Dhabi_-_Yas_Island)记载两座十二层塔楼、钢和玻璃连桥、长 217 米的曲面外壳和 5,389 块玻璃件。游戏以里程约 4,340 米处的道路法线为长轴，按该尺度建模。高画质在 147 列、74 行交错的菱形网格中留出 50 个下缘空位，共 5,389 片，低画质简化网格。每片玻璃的金属包边与彩色照明由着色器绘制。曲面控制点、灯光图案、楼层退台和连桥跨度均为程序估算。

## 墨尔本和新加坡观众区

- [F1 澳大利亚站指南](https://www.formula1.com/en/racing/2025/australia/circuit)介绍第 2 弯外侧 Brabham 看台和面向第 10 弯的 Waite 看台。[F1 新加坡站指南](https://www.formula1.com/en/racing/2025/singapore/circuit)推荐从第一弯观众席观看前三个弯的争夺。游戏在对应弯道相邻直道段布置看台，分段布局、排数、座椅配色均未按实地资料校准。

## 巴库旧城墙

- 约 2,370 至 2,750 米之间，两侧护墙后布置随坡度起伏的石板步道和铸铁排水槽。铺装宽度跟随防护墙变化，石板分缝、坡度与排水设施为估算。

- 巴库第 8 至 12 弯的两侧护墙向白线渐收，前后各用 60 米过渡。按原有最小半宽 3.8 米，两侧各留 0.32 米路肩，模型墙面净宽最小约 8.24 米。围网、护墙擦痕与车辆碰撞采用同一套边界，窄段取消凸起路肩。这些宽度和过渡长度是工程估算。
- [FIA 2025 年阿塞拜疆站赛事说明](https://www.fia.com/system/files/decision-document/2025_azerbaijan_grand_prix_-_race_directors_event_notes_v2.pdf)第 23、24、28 节列出消防设备与开口标识和路面翻修点。第 2 至 3 弯、4 弯前、7 至 8 弯、14 弯、14 至 15 弯及 18 弯左侧和第 12 弯右侧采用新沥青与接缝材质。补丁轮廓、长宽和磨损程度均为估算，保留原有胶印及雨天路面着色。

- 依据 F1 阿塞拜疆站指南中提到的 Absheron 和 Icheri Sheher，在第一弯前和老城出口附近布置短排座席。沿用游戏城墙的避让范围，具体视线与座椅位置尚未现场测量。
- [F1 阿塞拜疆站指南](https://www.formula1.com/en/racing/2025/azerbaijan/circuit)介绍赛道穿越巴库老城 Icheri Sheher、经过中世纪城墙。游戏在约 2,370 至 2,750 米处沿道路坡度覆盖连续石材表面，配五座塔楼、城垛和窗洞。使用程序生成的灰缝与裂隙，近似每层砌块 40 厘米，高画质用同一纹理控制凹凸。塔楼间距、墙面轮廓和石块尺寸均为估算。

- [少女塔公开资料](https://en.wikipedia.org/wiki/Maiden_Tower_(Baku))记载塔高 29.5 米、底径 16.5 米，共八层，塔身旁有弧形石砌扶壁。场景按上述高度与直径绘制，位置取第 18 弯左侧，开窗、扶壁、顶部收分和石料样式为估算。

## 拉斯维加斯 Grand Prix Plaza 和 Sphere

- Koval、Sphere、Strip 及 Harmon 一带的座席、分区牌与排数按游戏路线设计。建模时在球幕周围留出 99 米避让半径，避免与看台结构相交。
- [FIA 2025 年拉斯维加斯站维修区图第 3 页](https://www.fia.com/system/files/decision-document/2025_las_vegas_grand_prix_-_event_notes_-_circuit_map_v2_pit_lane_drawing_emergency_map_exits_quarantine_zone_and_red_zones.pdf)显示 43 扇门，在第 22、23 间之间留有空隙。第 1 间供 FOM 使用，2 至 4 和 39 至 43 号留给赛事方，5 至 7 号为 FIA，38 号为轮胎室。其余车库每三间划为一组。
- [设计方项目页](https://klaijubawald.com/projects/f1-grand-prix-plaza)和[承建方项目页](https://pentabldggroup.com/projects/formula-1-heineken-silver-pit-building/)未列出建筑尺寸。游戏按 6.9 米开间、18.6 米进深排列在主直道左侧。屋顶分段灯带、观赛厅与六块显示游戏车辆实时数据的大屏均为程序设计。

- [Sphere 场馆资料](https://en.wikipedia.org/wiki/Sphere_(venue))记载建筑高 366 英尺、最宽处直径 516 英尺，最大截面离地 108 英尺。游戏用这三个尺寸确定球面，按公开的约 123 万个 LED 灯组估计像素密度。屏幕动画为自行设计的双色波纹，灯点按画面像素大小逐渐合并。外屏下边缘、入口开间与安装位置未经实测。

## 卢赛尔观众区

- [F1 卡塔尔站指南](https://www.formula1.com/en/racing/2025/qatar/circuit)介绍起终点直道的主看台和可观看起始弯组的 T2 看台。游戏在第二弯前的直道布置酒红及米色露天座席，排数与具体位置根据道路几何和间距估算。

## 迈阿密跨线桥

- 按 [FIA 2025 迈阿密站维修区图第 3 页](https://www.fia.com/system/files/decision-document/2025_miami_grand_prix_-_event_notes_-_circuit_map_pit_lane_quarantine_zone_emergency_exits_and_red_zones_.pdf)绘制 01 至 37 号门位，其中 19 号为人行通道，前六号分别设 FIA、体验圈及贵宾标识。05、09、15、22、28、34 号后另设间隔，建筑总长按原模型估计值 244.2 米等分为 43 跨。
- [F1 迈阿密站指南](https://www.formula1.com/en/racing/2026/miami/circuit)介绍桥下起伏路段以及第 14 和第 15 弯组成的减速弯。模型按第 12 弯弯心定位双幅高架，加入工字梁、横向斜撑、支座、灯杆和桥面标线，桥墩避开附近赛道。桥面高度、位置和支撑间距未经测量。
- [HOK 体育场设计说明](https://www.hok.com/projects/view/miami-dolphins-hard-rock-stadium/)与 [Hard Rock Stadium 改造历史](https://en.wikipedia.org/wiki/Hard_Rock_Stadium)介绍了开口遮阳屋面、角部平台与四角视频板。主直道西侧模型以四座角塔牵引桁架、三层看台和折返式坡道表现体育场。朝向、塔高、索网、建筑尺寸和题字按游戏场地推算，未取得结构图纸，场内草坪按常规球场简化。
- [HOK 迈阿密站围场设计说明](https://www.hok.com/projects/view/formula-1-crypto-com-miami-grand-prix/)列出 37 间车库、2023 年启用的三层永久围场楼、屋顶俱乐部和各层连通体育场的廊桥。模型以 19 万平方英尺的建筑面积估算三层楼面深度，屋顶设露台、第四层装饰构件和两座多层连廊。车库开间、桥位、饰条样式均为估算，不包含 2027 年计划扩建的区域。

## 吉达海滨水上清真寺

- [Al-Rahmah Mosque 建筑资料](https://en.wikipedia.org/wiki/Al-Rahmah_Mosque)记载室内面积约 2,400 平方米、1 座主穹顶和 52 座小穹顶、56 扇窗、23 把室外遮阳伞。模型采用 40 × 60 米主楼、白色拱廊、青色穹顶、双层阳台宣礼塔和桩基步道。宽长比、塔高、穹顶曲线、遮阳伞分布和相对岸线的坐标为估算值。建筑和海面倒影共用定位点。

## 印第安纳波利斯双向布局

- [IMS 官方 F1 历史](https://www.indianapolismotorspeedway.com/history/formula-one)介绍为美国大奖赛增建的内场路段、维修区车库与套房、媒体中心和 Pagoda 控制塔。[赛车场历史](https://en.wikipedia.org/wiki/Indianapolis_Motor_Speedway)记载起终点处保留的砖带宽三英尺，2014 年改用数字视频计分塔。
- 游戏中的椭圆赛道沿逆时针方向，Pagoda、维修区和四面计分塔在左侧，双层主看台在右侧。GP 布局反向。计分塔四个屏面显示本局名次、距离或圈速。模型按视觉比例估算红砖基座、八层玻璃退台、套房层高、计分塔高度和场地间距。椭圆四个弯附近的看台区及南北短直道观众席位置按赛道里程估算，未核对座位分区图。
- 旗语和赛道灯参考 [IMS 官方旗语说明](https://www.indianapolismotorspeedway.com/events/indy500/event-info/flag-colors)与 [印第 500 旗语历史](https://doctorindy.com/2025/03/12/history-of-indy-500-flags/)。US6 配置双面圆灯和 2025 年增设的 LED 灯箱，数量与间距根据赛道长度估算。正常比赛绿灯常亮，警示时全圈黄灯闪烁。最后一圈出示白旗，套圈时使用带黄色斜条的蓝旗。
- US4 以 [Firestone 2022 年发布的电子灯板资料](https://www.firestonetire.com/firestone-racing/news/2022/05/05-10-empanels/)所列 20 × 20 英寸发光面为参考，沿游戏内旧版 13 弯 GP 布局估算灯位，设施和道路对应不同年份。

## 霍根海姆体育场弯

- 南看台中央包厢的室外座椅使用单独的坐姿人物、扶手和第二排台阶，假定座位中心距 0.96 米。屋顶露台、商务席和普通席采用不同的站坐比例。观众人数与座位间距没有现场测量数据。

- [霍根海姆官方南看台介绍](https://www.hockenheimring.de/en/business/vip-hospitality/south-grandstand-premium-tickets/)记录第三层商务席、第四层面积 501 平方米的中央包厢及其 92 个室外座位、第五层面积 462 平方米的露台。模型按官方给出的约 20 米设置第四层楼面，用假定的 46.2 米面宽换算楼层进深，包厢前布置两排各 46 个有顶座位。其他楼层标高、挑檐尺寸、转弯弧线与边界未实测。
- [霍根海姆官方 Race Salon 说明](https://www.hockenheimring.de/en/business/vip-hospitality/vip-race-salon/)列出的 Monza、Imola、Hockenheim 和 Silverstone 四个厅面积依次为 71、35、35 和 30 平方米，Drivers Lounge 在主看台顶棚下，设落地窗。[酒店介绍](https://www.hockenheimring.de/en/info/hockenheimring/hotel-restaurant/)给出 45 间客房，其中 2 间为公寓。程序按四厅面积换算进深，休息室靠中央，在三个楼层布置对应 45 间客房的窗组。建筑朝向、楼层、房间顺序及立面配色为估算，未建造客房内部。

## 巴塞罗那后直道 Rooftop

- [2021 西班牙站 FIA 文件第 8 页](https://www.fia.com/sites/default/files/decision-document/2021%20Spanish%20Grand%20Prix%20-%20Race%20Directors%27%20Event%20Notes%20Version%202.pdf)列出 0 至 48 号，其中 23 号标为通道。游戏安排 48 间单门车库，0 和 48 号为赛事机构，1 至 4 号为 FIA。5.2 米开间、18.6 米进深及位置按场地估算，共用车库按单一车队分配。

- [赛道 2024 年官方启用公告](https://www.circuitcat.com/es/noticias/formula-1/el-rooftop-ya-se-alza-como-nuevo-emblema-del-circuit/)介绍跨后直道的建筑、30 米高的南塔和约 900 平方米的新增空间。游戏用 60 × 15 米的架空层表示这部分面积，保留赛道原有的 16 弯布局，组合不同时期的道路和建筑。南塔朝向、桥面净高、配色、桁架与位置均按场景估算，未核查工程图。

## 纽博格林 GP 主直道

- [Ring°racer 资料](https://en.wikipedia.org/wiki/Ring_Racer)记载设施高 37.5 米、轨道全长 1,212 米，发射段与大奖赛赛道平行。场景以 37.5 米作为回转段的相对高度参照，展示站房和室外双轨，省略室内轨道。回转曲线、轨道间距、支柱样式和终点附近的相对位置为估算，设施按停运状态处理。
- [纽博格林官方 Panorama-Lounges 介绍](https://nuerburgring.de/business/eventlocations/panorama-lounges)提到两间观赛车室，合计可容纳 100 人。游戏将其置于第一弯外侧，面向直道来车。建筑位置、阳台深度、开间和遮阳板为程序化设计。

## 马德里 La Monumental

- 按 [MADRING 售票分区](https://www.madring.com/en/tickets)及[场方公布的 2027 年顶棚改造](https://www.madring.com/en/press-releases/madring-changes-new-tickets)布置主直道 1A 至 1C 和弯道 3、4A、10、12A 至 12C、13A、14A、14B。第十二弯的 12A 和 12C 配有扇形悬挑顶棚，12B 保留露天观赛，雨天仅在无遮挡区域设置雨衣观众。各区长度、首排露天范围、立柱结构、座席颜色和维修区长度按游戏路线估算。
- [MADRING 官方分弯资料](https://www.madring.com/en/circuit)列出第十二弯长 547.82 米、赛道宽 12 米、横坡 24%，预计约 45,000 名观众观看此弯。游戏在现有第十二弯外侧规划 52 个区段、每段 40 排座席，按半径展开后排，局部设过道、出入口和旗杆。实际布置会避让附近路面，观众总数、楼层尺寸及开口分布未实测。

## 穆杰罗弯道看台

- [穆杰罗官网](https://www.mugellocircuit.com/en/)列出 Poggiosecco、Materassi 和 Biondetti 看台。游戏在相应弯道附近布置分区，座位排数、牌面、颜色和里程均按场景估算。
- 主看台顶部的光伏组件、接线盒和安装支架为程序化设计，阵列规模按游戏屋面可用尺寸推算，未取得现场光伏板型号及数量。

## 代托纳国际赛车场

- 沿内外墙下方布置连续挡墙，跨越倾斜路面与地形之间的落差。三层看台共用沿中心线插值的远景结构，近景的基础、座席、玻璃、顶层按五个入口分区同步显示。这里的远景轮廓、端墙、媒体层和支护尺寸均由游戏模型推算。

- [关于 Daytona Rising 工程的公开资料](https://en.wikipedia.org/wiki/Daytona_International_Speedway)介绍五处扩建的主入口。游戏让三层看台沿前直道弧线分成 85 个区段，每 17 段安排一座入口塔。红、蓝、青、黄色座席及中央玻璃媒体层为程序设计。约 1,190 米的展开长度、层高、排数、座位密度和照明间距是估算，未逐席对应现实容量。
- 在内场安排 40 组编号工位，设维修车顶棚、无线电人员、轮胎设备和共享车辆遥测的显示屏。工位位置、数量、外观和朝向按场景设计。外侧看台和内场工位分别沿所在一侧的护墙高度取样，旗杆和基础以局部路面标高定位。未提供可驶入的维修车道。

## 沃特金斯格伦

- [NNJR 指南第 13 页](https://nnjr-pca.com/wp-content/uploads/2017/07/Watkins-Glen-Turn-by-Turn.pdf#page=13)提到九号弯转向点右侧的大牌。[PCA Potomac 指南第 66 页](https://pcapotomac.org/attachments/article/490/Watkins_Glen_Long_Version.pdf#page=66)提供外形和配色参考。游戏在 4257 米处设置宽 8.4 米、离钢梁中心线 6.5 米的参照牌，牌面中点比当地路缘高约 6 米。两端色条、钢架、锚脚及 `FINGER LAKES` 字样由程序绘制。尺寸和位置为场景估算。`surface-check.cjs` 在干湿两档各取六个上游距离和三个横向位置，向主标题发射 108 条射线，检查周围 32 米内的旗站、灯架等路旁设施是否遮挡。该用例不含植被和地形。

- 高画质下，沃特金斯格伦和拉古纳塞卡的露天看台分别有 1788 和 381 段程序化金属长凳。近景截面含两道纵槽、折边和内侧暗面，晴雨天材质粗糙度分别为 0.54 和 0.29。按批次包围半径外约 128 米切换为同尺寸方形截面。首弯观景室另加挑檐、窗台、桥底纵横梁和节点压板，主直道桁架底部使用分层翼缘和灯座，结构和材质参数均为游戏设计。

- 沃特金斯格伦和拉古纳塞卡在载入时按树根位置对路堤三角面和地形网格取较高者，不把路堤向外无限延伸。`work` 目录下运行 `node --max-old-space-size=128 heel-check.mjs --forest`，可加 `--high` 切换高画质、`--laguna` 切换到拉古纳塞卡。此前四组干地场景分别核对 `woodland.js` 的树木与灌木实例，树根中心与场景网格射线交点的最大垂直误差约 0.027 毫米。此项不测植被覆盖范围、树冠尺寸或实地坐标。
- 七号弯 The Toe 参考 [NNJR 第 11 页](https://nnjr-pca.com/wp-content/uploads/2017/07/Watkins-Glen-Turn-by-Turn.pdf#page=11)和 [PCA Potomac 第 53 页](https://pcapotomac.org/attachments/article/490/Watkins_Glen_Long_Version.pdf#page=53)。3140 至 3480 米两侧改用短草，内侧留出开阔草坪。按[纽约州航拍](https://gis.ny.gov/orthoimagery)和 [1390749672](https://www.openstreetmap.org/way/1390749672) 的 19 个墙线坐标，在里程 3255 至 3306 米重建外侧缓冲区。采用游戏中心线比例换算后，护栏到路缘最宽约 39.3 米，前后过渡区、林线和草坪尺寸为目测估算。
- 内侧护栏根据同一航拍图中路缘漆线到浅蓝钢梁的像素间隔估算。以约 24 米为一组，从 3150 米至 3462 米的横断面取 14 组均值，将路缘到护栏的间距设为约 2.8 到 4 米。局部颜色差异、拍摄视角和中心线误差会影响估算。`surface-check.cjs` 独立生成两档草丛，在 3297 米附近分别检查 1214 和 2678 丛的根部高度，各丛中心相对预设埋深 5 毫米的偏差小于 0.01 毫米。内侧草叶顶点与墙线的模型横向间隔至少为 24 厘米。该检查不含路旁设施的遮挡剔除。
- 高画质的七号弯内场草坡与地形按同一个场景坐标系生成弧形割草纹，中心附近和林线前逐渐减淡。纹路以约 4.8 米为一个明暗周期，远处按画面像素覆盖范围减弱对比。颜色、间距及草根高度均为程序设定。

- 首弯出口观景桥将两侧护栏投影到桥的局部横轴上。按各侧最大外扩量分别放置桥墩，观景室、桁架和窗格随之调整。平台与观景室门槛等高，左右楼梯分别按坡面高差计算踏步数。主直道人行桥的两跑楼梯也以各自的落地点为准。两桥共四个基座以四角最高坡面为准预留 4.5 厘米，支腿按所在坡面延长。入口和楼梯为设计估算，非实地测量。
- 在 `work` 运行 `node --max-old-space-size=96 heel-check.mjs --bridge` 可检查游戏中的桥梯和坡面。首弯桥四个墩座和 102 级踏步距护栏的最小横向距离约 3.55 米，三根底梁距护栏处路面的最小高差约 5.89 米。两桥最高单级约 18.95 厘米，12 根梯台支腿和 4 个基座的底面四角均低于坡面至少 33 厘米。此检查重建路侧坡面三角形并读取场景实例，不包括其他建筑遮挡或屏幕成像。

- 按 [PCA Potomac 实车照片第 56 页](https://pcapotomac.org/attachments/article/490/Watkins_Glen_Long_Version.pdf#page=56)将顶部护网向赛道内侧弯曲，维持 4.52 米顶高和 41 厘米内伸量。上缘用两段或四段圆弧近似，双索、立柱、网面和两处检修门共享弧线。两档各有 1,278 根普通柱和 16 根端柱，`surface-check.cjs` 核对网面与柱上设计安装点的最大偏差约 0.121 毫米。`pit-visual.cjs` 的 `US5:1830:inner` 模式另检查各端点是否恰有一根立柱，以及大屏正面是否朝向约定的车手观察点。各尺寸为场景估算。

- 高画质下，维修区外的 1,642 处护栏近景连接件沿相邻两段钢梁的平均方向布置。蓝色涂层的接缝、污渍、雨水流痕与擦痕由代码生成，干湿粗糙度分别为 0.51 和 0.26。`surface-check.cjs` 比较高低画质立柱位置并逐点核对连接件的朝向与位置。尺寸、颜色和磨损皆为视觉估计。

- 内环右侧大屏整体朝向 1764 米处的中心线，立柱和检修平台随之旋转。塔顶两层护杆按相邻支柱的弦长和方向布置，爬梯位留开口。`heel-check.mjs` 从 1680、1710、1764、1797、1821 米处的中央及左右各偏 4 米向屏幕两边各取一条水平视线，共 30 条。估算的最大水平偏角约 23.66°，距塔基投影的最小间隔约 0.38 米。该项只测量几何位置和树冠避让区，不等于渲染可见性检查。低护栏路段保留按赛道定位的旗站与警示灯，避免重复生成通用路灯、红顶旗站。

- 八号弯外侧参考[纽约州正射影像](https://gis.ny.gov/orthoimagery)中割草方向、草地分区线及双轮车辙，以里程 3995 米附近为局部参考点，将分区近似投影到原有地形纹理的道路下层。图像每像素约 0.44 米，来自弯道半径与路宽的粗估；草色、线宽、磨损和道路相对位置不作实测依据。近处 3750 至 4130 米路肩按实际坡面法线布置短草，单簇根部中心埋入 3 毫米。
- 在 `work` 运行 `node --max-old-space-size=32 heel-check.mjs` 可独立重建这一段的路肩三角面，并从草簇中心及每个根部顶点向下投射射线。高、低画质分别覆盖 2054、844 簇，根部顶点 90376、15192 个，均未高出地面。此项检查只覆盖游戏几何，不包含真实场地测量、贴图或 WebGL 输出。

- 凸路肩首末各一个中心线采样段（约 3 米）用线性过渡把凸起及波纹衔接到平面。形状是为减小端头冲击设置的估算，路面高度、轮胎接触和手柄参考的振动量共用同一个系数。第一弯内侧仍按低路肩处理。

- 事故灯与旗站分别按环形赛道上相邻两站划分责任区，末弯到首弯区间跨过起终点线。末站距下一圈首站约 752 米，因此这里不应用通用灯站的 750 米搜索半径。这是模拟规则，并非赛会公布的警示规程。

- 场景验收可在 `work` 目录串行运行 `node pit-visual.cjs US5:1830:inner US5:57 US9:-124:lane` 与 `node pit-visual.cjs --mobile US5:1830:inner US5:57 US9:-124:lane`。两种视口分别保存 `pit-*.jpg` 并比较双机位缩略图，要求绿色通道极差超过 60、变化超过 12 的像素占比大于 15%。`inner` 模式另检查两座塔及大屏背板相对护栏至少 4 米的横向间隔、两处检修门锁扣对设计安装点的横向偏差小于 1 毫米。维修区指示牌使用板体和上下横框各自的下表面四角，减去当地横坡、纵坡拟合路面和车库最大车高，要求最小余量大于 15 厘米。上述偏差只反映游戏内部几何一致性，不代表实地测绘精度。

- 参考 [PCA Potomac 车手指南第 66、68、69 页](https://pcapotomac.org/attachments/article/490/Watkins_Glen_Long_Version.pdf#page=68)与纽约州航拍图，将九号弯外侧五处阔叶树候选点按变化的护墙位置向外让出 11 至 18 米，树冠仍须通过几何净空限制。保留单独定位的旗站和警示灯，八号弯至九号弯出口不再额外生成通用路灯和旗站。里程、树高及树种为近似。

- [PCA Potomac 车手指南第 33、35 页](https://pcapotomac.org/attachments/article/490/Watkins_Glen_Long_Version.pdf#page=33)显示内环右侧护网的矩形支架和路面轮痕。两道双扇检修门中心位于约 1959、2025 米处，每扇宽约 3 米，门框与横杆随路面高程和护栏横向位置变化。高画质下 12 处合页和 2 处锁扣相对模型安装点的最大偏差约为 0.035 毫米。具体用途、门扇布置及合页细节为估算，网门固定关闭，不改变碰撞边界。四组黑色旧轮痕仅作视觉效果。

- 一号弯 The 90 的外墙按[纽约州航拍](https://gis.ny.gov/orthoimagery)中西北角的折线及出弯方向的缓弧估算。距起点约 363 米处，外墙至路缘的间距达到约 47.1 米。斜向铺装接缝和四组弧形双轮胎印由程序生成，改变颜色和粗糙度。`heel-check.mjs --stands` 对一号弯 315 段和十号弯 215 段折板座椅的两侧边缘取样，至对应外墙平面投影的最小距离约为 11.26 和 16.93 米。数据仅描述游戏内的几何关系。

- 九号弯 Off Camber 的外侧硬化区域和护栏位置根据纽约州航拍图中南侧斜墙及东侧直墙估算。游戏在约 4,284 米开始铺设硬质缓冲区，护栏与路面边缘之间的最大距离约 46.8 米，轮胎墙在约 4,359 米结束，出口的蓝色钢梁收窄至离路缘约 2.4 米。航拍中指向出口的白色支线在模型中长约 56.4 米，宽度估为 15.6 厘米。这处三角区没有采用实测墙线和高程。

- [PCA Potomac 车手指南第 39 页](https://pcapotomac.org/attachments/article/490/Watkins_Glen_Long_Version.pdf#page=39)可见五号弯左侧的格构塔和轮胎墙后的白色房车。按纽约州航拍图中南侧营地的方向设置两排候选营位，房车、帐篷与遮阳篷仅在地面平整且距中心线至少 65 米时生成。格构塔约在 2220 米处护栏外。营位数量、塔的结构、高度及位置是视觉估计。

- [PCA Potomac 车手指南第 31 页](https://pcapotomac.org/attachments/article/490/Watkins_Glen_Long_Version.pdf#page=31)可见 Inner Loop 入口右侧的白塔和深色大屏。对照[纽约州航拍图](https://orthos.its.ny.gov/arcgis/rest/services/wms/Latest/MapServer/export?bbox=-76.92195,42.33145,-76.91973,42.33441&bboxSR=4326&imageSR=3857&format=jpg&size=700,1250&f=image)，在约 1863 米处、中心线右侧约 26 米设置圆塔和并排大屏。塔型、配色、净高、检修设施和位置是依据两张不同时间的图像推定。屏幕复用本作的维修区实时遥测，并非现场播出内容。

- [PCA Potomac 车手指南](https://pcapotomac.org/attachments/article/490/Watkins_Glen_Long_Version.pdf#page=56)第 10、11、32、33、56、62、68、72、73、77 页可见一号弯、内环、七号弯出口、八九号弯弯心、十号弯转向前及弯心、十一号弯入口附近的橙色锥桶。非比赛模式按照片估算十一个位置，统一放在路缘外约 1.31 米。碰撞后可弯折并回弹，正式比赛不放练习锥桶。两种模式都保留英尺牌和事故灯，不放通用路侧转向箭头及弯道名称牌。

- 参考纽约州八号弯航拍及 [PCA Potomac 车手指南](https://pcapotomac.org/attachments/article/490/Watkins_Glen_Long_Version.pdf#page=60)第 60、62 页，在游戏里程 3750 至 4130 米之间保留两侧短草坡和远处林线，移除沿线自动生成的重复路灯和旗站，保留单独定位的旗站及标志。树冠避让半径随弯道变化，约为中心线两侧各 36 至 50 米，取自画面估算，不是测绘边界。

- [NNJR 指南](https://nnjr-pca.com/wp-content/uploads/2017/07/Watkins-Glen-Turn-by-Turn.pdf)第 3、4、7、10 页描述一号弯、上坡组合弯、Outer Loop 和 Chute 的旗站；第 7、11、14、15 页提到五号弯出口、七号弯出口、十号与十一号弯的灯。[Potomac 指南](https://pcapotomac.org/attachments/article/490/Watkins_Glen_Long_Version.pdf#page=72)第 56、72、77 页提供竖排圆灯、百英尺标记与支杆的外观参考。游戏沿赛道布置 15 组黄灯，事故上游交替亮灯，车道堵塞时两灯同亮。其余站位、编号、安装尺寸和闪烁规则是为仿真补齐的估计，不代表现场完整配置。

- 参考 [PCA Potomac 车手指南](https://pcapotomac.org/attachments/article/490/Watkins_Glen_Long_Version.pdf)第 10、27、31、32、53、56、60、66、68、77 页的实车视角，在一号弯内侧、四号弯出口至内环入口、七号弯弯心、八到九号弯及末弯内侧保留低蓝钢梁，七号弯出口、九号弯内侧恢复高网。低护栏附带独立接缝、安装柱和压盖。第 11、39、46、53、62、68、73、78 页用作一号及五至十一号弯外侧黑色轮胎墙的参考，接触边界和擦痕随护栏横向退距调整。照片未提供日期和起止位置，游戏中的过渡里程为估算，可能与当季布置不同。

- [NNJR 车手指南第 3 页](https://nnjr-pca.com/wp-content/uploads/2017/07/Watkins-Glen-Turn-by-Turn.pdf#page=3)明确提到一号弯右侧可以压过低矮的路肩。游戏将该段名义峰高估为 39 毫米，波纹振幅估为 4 毫米。接触面与方向盘、手柄参考的车轮振动量一同降低。

- [PCA Potomac 车手指南第 31 页](https://pcapotomac.org/attachments/article/490/Watkins_Glen_Long_Version.pdf#page=31)显示 Inner Loop 入口两侧的黑底白字刹车牌。[NNJR 指南第 7 页](https://nnjr-pca.com/wp-content/uploads/2017/07/Watkins-Glen-Turn-by-Turn.pdf#page=7)提到 500 与 400 标记，第 14 页提到 10 号弯的 100 标记。游戏按每 100 英尺即 30.48 米间隔倒数至 100，按各弯入口可用距离设牌，内环采用双侧安装。牌位、高度、支架结构和不同弯道的牌数为估算，固定牌不参与地面倒牌动画。

- 45 块制动牌按钢梁安装点反推牌心和朝向，独立双黄灯沿护栏插值摆放，八号弯和十号弯的共架灯沿用制动牌的固定座。高网段用悬臂将独立灯具架设在朝向赛道的一侧。`surface-check.cjs` 计算安装点到钢梁的偏差、10 处灯面相对高网的净距，并模拟 15 站的事故、停车阻塞、跨起终点警示和重启。测量仅反映模型内部的对齐情况，实地灯位、间隔和控制逻辑仍属估计。

- 15 站黄灯包含 9 组悬臂、4 组独立地脚及 2 组共架安装。高画质近景使用七圈棱纹透镜、遮光罩、箱盖铰链和顶板支架。低画质近景简化透镜和紧固件。远处保留灯箱、杆架和警示动画。全部灯架合计约 42,192 个近景三角面，低画质减为 6,504 个，远景共用 3,096 个。此数值不含动态发光面，具体安装构造为游戏设计。

- 各处灯头朝向上游约 38 米的中心线，附近 32 米内的旗站采用对应警示灯的事故分区边界。相邻两处事故共用同一旗站时，按黄旗和绿旗各自的有效时间切换。高画质下点亮的透镜在遮光罩内沿产生暖色亮边，雨天增大光晕半径。光晕采用叠加混合，未模拟空气散射。
- 为避免制动牌挡住灯面，内环入口的独立灯杆加高约 42 厘米，七号弯和九号弯入口各加高约 29 厘米。`surface-check.cjs` 从灯站上游约 25、40、65 米，横向偏移 −3、0、3 米，视点高 0.72、1.05、1.29 米的位置向上下两盏灯的中心投射射线。晴天低画质与雨天高画质各 810 条射线通过检测。仅检查灯站周边 75 米内由场边模块批量绘制的物件，未覆盖其他车辆和全部场景。

- 练习锥以底圈边缘为转轴弯折，底座四角按横坡和纵坡嵌入肩部。1,504 摞防护轮胎的摆放高度和倾角来自各自脚下的网格平面。`surface-check.cjs` 模拟 11 个锥桶双向撞击及复位，测量 44 个底座角点和 12,032 个轮胎底圈点的埋深。碰撞判定仍按连续护墙计算。

- 钢梁上的磨痕和围网沿各自墙线的三维长度分布，接缝按固定接头的位置独立绘制。`heel-check.mjs --forest --high` 测量 12,670 条折面缝的纹理里程，最大偏差约 0.37 毫米。这个数字反映模型内部的纹理接续精度。
- 高画质蓝色护栏的磨损区、接缝与凸缘分别调节表面粗糙度。沿行驶方向为 54,678 对同位置顶点接续光照法线，保留折边及 166 对急折处的独立光照。车损开启时，撞击能压入钢梁三道折边，支柱位置保持固定。以接触高度和法向速度分配变形，局部凹陷上限为 91 毫米。形变仅改变可见几何、光照和擦痕，驾驶碰撞边界沿用原始位置。
- `heel-check.mjs --forest --high --wet` 在左右两侧和跨圈位置共模拟 12 次撞击。最大凹陷约 90 毫米，1,620 个擦痕顶点到变形面最大间距约 0.055 毫米。方程式车轮先接触时，擦痕中心跟随车轮高度，车身接触则考虑俯仰与侧倾。沿墙滑动速度从 0 变为每秒 35 米时，模型擦痕长度从 0.48 米变为 2.335 米。加 `--no-damage` 可检查禁用车损后撞击不会改变钢梁或留下擦痕。长度和压缩量属于游戏表现参数，未以实物标定。

- 遇到连续撞击时，轮胎墙保留上一击的压缩量和回弹速度，擦痕随墙面形变。`surface-check.cjs` 在七号、八号弯各六处位置分别模拟向前及向后斜撞，再用第二辆车追撞。初撞后 65 毫秒时，88 摞受影响轮胎的中心位移最大约 103 毫米。另将两车撞墙、车身碰撞合并在一帧内处理，与逐次处理得到相同的擦痕形变矩阵。形变参数用于视觉表现，未按实物撞击标定。

- 碰撞音效、粒子、擦痕和手柄震动按撞击记录的里程与左右侧选择墙面材质。软墙起止处以护墙相对钢梁或水泥墙向内凸出 33 厘米为分界，按相邻路径点插值。测试覆盖沃特金斯格伦的 16 处和拉古纳塞卡的 20 处软硬过渡，包含前一圈和后一圈共 540 个样点。
- 两条赛道的高画质防护轮胎用 512 × 128 的双通道纹理模拟四道主沟、斜向排水沟和胎侧环纹。程序分别控制表面起伏和粗糙度，每摞五条轮胎沿圆周错开。中近景模型保留纹路，远景切换到简化材质。旧磨痕以轮胎受压时的固定端为定位点，碰撞留下的新擦痕按各距离档的实际墙体模型分别投影。`surface-check.cjs` 在斜撞和追撞后模拟视点横向移开 145 米、350 米再返回，检查近景擦痕恢复、投影网格释放及纹理接续。上述测试使用场景对象和变换矩阵，尚不覆盖显卡实际渲染效果。

- 凸路肩沿自身三维弧长每约 4.56 米换色。纽约州航拍中六号弯 Chute 到九号弯 Off Camber 的弯心路肩可见黄红相间的色块，九号弯外侧出弯处又出现蓝色。游戏按这些参考设置双色与三色涂装，具体切换里程为估计。色块长度按航拍图中直道侧的像素间距估计，结合程序生成的露底、胎痕和掉漆细节，路肩的凸起及轮胎振动周期沿用原有几何采样步长。

- 沃特金斯格伦和拉古纳塞卡的凸肩在各画质档按每个路径采样间隔四段生成波纹，靠近弯心的漆面按局部曲率加深轮胎磨痕。轮胎印和飞溅物的落点按护栏实际退距采样，并区分缓冲区、碎石、维修区及平齐色带。`surface-check.cjs` 包含这些分区的几何高度用例。低蓝钢梁顶盖按约 14 厘米宽的折边绘制，表面光泽和磨痕为推测。

- [Inner Loop 航拍参考](https://orthos.its.ny.gov/arcgis/rest/services/wms/Latest/MapServer/export?bbox=-76.92195,42.33145,-76.91973,42.33441&bboxSR=4326&imageSR=3857&format=jpg&size=700,1250&f=image)可见西侧沥青区的分幅接缝、深色斜块及蓝、红、黄斜杠。模型中西侧护栏距路缘最远约 39.2 米。五条斜杠从路缘外 6.8 米延伸至 25.9 米，沥青接缝间隔约 4.31 米。彩杠前的深色区域视作约 21 米长的铺装修补，色阶与材质粗糙度为估算，不改变抓地力。远处的斜杠和九号弯支线白漆按像素投影宽度混色，漆面粗糙度在晴天和雨天分别取 0.76 和 0.31，与场内白线一致。

- 在一至十一号弯和内环设定的护墙区段，先将相邻护墙段投影到车身所在横断面的局部坐标，再求它们与车身矩形的最小间距。撞击点在车身上的纵向距离与墙面上的里程分开记录，供板件损伤和墙面擦痕使用。`surface-check.cjs` 将 62 款车分别放在 53 个里程位置，按 15 度间隔旋转，验证 78,864 个接触点是否同时落在车身矩形和碰撞墙上。`drive-contact-check.cjs` 另验证 1,302 组墙距和斜撞。

- 二至四号弯的钢梁轮廓按纽约州航拍图和 [PCA Potomac 指南第 27 页](https://pcapotomac.org/attachments/article/490/Watkins_Glen_Long_Version.pdf#page=27)估算。三号弯左侧草坡最宽约 14.5 米，局部近景高画质 2,010 簇、低画质 914 簇短草。遇到影像中的护墙投影与游戏道路重合时，参考两墙总宽分配两侧空间，每侧至少留 1.9 米。二号和三号弯的 115 段和 60 段看台座椅离外墙最小平距分别为 6.06 米和 20.27 米。

- 轮胎模型沿胎宽计算进入内环五条斜杠、九号弯右侧分支白线及两处平齐色带的比例。斜杠与白线使用和场景相同的里程、斜率与宽度，分支线宽约 15.6 厘米。完全压在漆面上时按游戏已有设定降低 11% 基础抓地力，部分压线按覆盖比例折算，间隔处按沥青计算。普通路肩外的草地从路缘外 1.56 米开始。尺寸和摩擦系数为模拟假设，不是现场测量值。

- 对斜杠和白线，沿行驶方向取轮胎接地长度与每个物理步长行驶距离的较大值，累计该范围内的覆盖量。内环五条斜杠按渲染网格逐面裁切，跟随前轮转向，计算接地矩形与每块漆面的重合比例。`surface-check.cjs` 验证 62 款车共 11,904 次跨圈转向压线及 3,968 次干湿路面抓地力。九号弯分流线按航拍估计两端在场景中的平面坐标，车轮跟随转向，将胎面矩形与白线相交。按 30 厘米胎宽并沿白线正中行驶时，平均覆盖率为 52%。另验证 1,488 次干湿路面压线。

- 按[纽约州航拍](https://gis.ny.gov/orthoimagery)约每像素 0.42 米的比例估算五号弯外墙与三角草地。外墙在约 2,268 米处距路缘最宽 45.6 米。2,220 至 2,364 米范围内的 25 个横断面控制草地和铺装分界。靠墙的浅灰色窄条按维护通道处理，主段宽约 3.4 米，铺装材质及用途为推测。高画质生成 1,321 簇、低画质 480 簇短草。`surface-check.cjs` 在三个位置验证 744 次对手车半胎压草及 2,232 次玩家跨圈压草，另验证维护通道两边共 3,968 次干湿轮胎接触，检查草地上不会产生碎石飞溅。

- 六号弯外侧参照同批航拍图和 [PCA Potomac 指南第 46 页](https://pcapotomac.org/attachments/article/490/Watkins_Glen_Long_Version.pdf#page=46)估算，沿 2,652 至 2,910 米路段设置变化的钢梁退距，弯心附近最宽约 7.1 米。出口处影像中的护墙投影与游戏道路重合，为容纳路肩和防护轮胎，外侧最窄处留 2.9 米。两档沿坡面生成 1,160 簇和 524 簇短草。

- 按同批航拍图的外墙和砾石轮廓重建八号弯、十号弯缓冲区，急折处作了圆滑处理。八号弯外墙在约 3,996 米处距路缘最宽 62.3 米，砾石带设 15 个宽度控制点。轮胎摞中心沿相邻两段碰撞面的法线向外偏移，避免急角处过多嵌入钢梁。十号弯的外墙在约 4,770 米处距路缘最宽 52.9 米。24 个横断面分别控制砾石带的内外边界，墙前另留约 6 米草带，沿坡面布置高画质 1,382 簇、低画质 499 簇短草。轮廓与宽度为图像估算。

- 玩家与对手车进入八号、十号弯的砾石缓冲区时，按车模轴距、轮距、转向和胎宽计算四个接地矩形。沿轮胎滚动方向取接地长度与单步行程的较大值，将场景中的砾石和草带多边形投到轮胎局部平面，按相交面积分配抓地、滚阻和碎石飞溅。`surface-check.cjs` 覆盖 62 款车的 496 对干湿路面轮位、1,736 组对手车半胎压界及 2,232 组玩家跨圈轮位，后者分别压入四分之一、二分之一与四分之三胎宽，其中 744 组跨过草带边界。模拟近似采用俯视平面，忽略胎肩变形和侧滑时的横向扫掠。

- 十一号弯外墙参照同批航拍图及 [PCA Potomac 指南第 77、78 页](https://pcapotomac.org/attachments/article/490/Watkins_Glen_Long_Version.pdf#page=77)估算。弯心附近路缘到墙面最宽约 14.8 米。出口航拍线位与游戏道路边缘有偏差，为保留路肩，最窄处留 2.6 米。沥青上另用四对弧形轮痕和一道斜接缝表现旧胎印和铺装色差，影响表面亮度与粗糙度。`heel-check.mjs --stands --wet` 取末弯附近 183 段座椅，离外墙最近约 17.11 米。

- 五号弯、八号弯和十号弯的铺装、砾石与草带使用相邻三角面。`heel-check.mjs --forest --high --wet` 在这三处和一号弯、内环、九号弯、十一号弯的硬质缓冲区取 4,935 个垂向射线样本，每条射线只命中一层。八处宽缓冲区另取 185 个路堤横断面，坡脚至少埋入地形约 38 厘米。扣除轮印和飞溅物的 9 毫米抬高量，取样高度和游戏网格的最大偏差约为 0.027 毫米。该数值衡量游戏内部几何一致性。

- 参照[纽约州正射影像计划](https://gis.ny.gov/orthoimagery)的 [Latest 航拍图层](https://orthos.its.ny.gov/arcgis/rest/services/wms/Latest/MapServer)，在 14 个视窗中按色带两端投影到中心线，估出左右 22 段路肩。该图层由 [NYS ITS Geospatial Services](https://orthos.its.ny.gov/arcgis/rest/services/wms/Latest/MapServer?f=pjson) 汇合 2022–2025 影像，天然色分辨率约 12 英寸。使用红、黄、蓝交替的程序色块，Inner Loop 入口保留浅色修补区。路肩分布和铺装范围供轮胎及场景共用。第 1、8、10 弯扩大缓冲区，第 8、10 弯沥青外侧另设碎石带。路肩截面、20 处凸起与 2 处齐平的分配、10 处铺装边界和碎石带渐变宽度均为估算。图片仅作设计参考，不加载到游戏中。

- Inner Loop、Outer Loop、Chute、Toe 和最后两弯的护栏采用 [1239022995](https://www.openstreetmap.org/way/1239022995)、[1390749666](https://www.openstreetmap.org/way/1390749666)、[1390749669](https://www.openstreetmap.org/way/1390749669)、[1390749672](https://www.openstreetmap.org/way/1390749672)、[1239013277](https://www.openstreetmap.org/way/1239013277) 和 [1239013274](https://www.openstreetmap.org/way/1239013274) 的墙线。数据来自 © OpenStreetMap 贡献者，按 [ODbL](https://www.openstreetmap.org/copyright) 提供。将墙线投影到游戏中心线后，按估算路宽换算护栏与路缘的横向距离。除参照航拍调整的区域外，距离限制在 1.9–13.5 米，采样之间用平滑曲线连接。蓝色钢梁、紧固件、护网、阴影和撞击擦痕跟随这些曲线。墙体材质、细部尺寸和过渡区均为估算。

- [OpenStreetMap 主直道人行桥](https://www.openstreetmap.org/way/293208080)和[赛道中心线](https://www.openstreetmap.org/way/293208075)（© OpenStreetMap 贡献者，[ODbL](https://www.openstreetmap.org/copyright)）提供桥位与方向依据。桥端沿新起点和主直道方向投影后，按路线总长折算约在起点前 269.7 米。桥体、雨天遮挡与反射通过 `track.glenBridge` 共用 5160.3 米的里程，横向从左 26.2 米至右 29.9 米。桥面、18 格蓝白钢桁架、两端折返梯、护网和标牌按程序设计，净空与结构尺寸均为估算。

- 沃特金斯格伦与印第安纳波利斯椭圆赛道露天看台的金属长凳、分区牌、转播机位与栏杆采用程序化设计，未取得现场尺寸及材质规格。
- [历史记录](https://en.wikipedia.org/wiki/Watkins_Glen_International)介绍了可供 43 辆赛车使用的维修区扩建计划以及媒体中心。游戏按此规模沿起终点右侧设置 43 个露天维修工位、轮胎架和电子计时工作台。媒体楼参考[维修区后方无名建筑](https://www.openstreetmap.org/way/823138460)约 37 米长、32 米宽的范围，建筑功能、10.7 米工位间距、楼体和设备均为推测，未核对当季赛事分配。
- [末弯后看台](https://www.openstreetmap.org/way/1239026241)、[主看台侧建筑](https://www.openstreetmap.org/way/823141000)、[维修区看台](https://www.openstreetmap.org/way/823138751)与[首弯前看台](https://www.openstreetmap.org/way/1239015762)沿前沿线投影后，分别按约 69、140、172 和 63 米长设置。主看台侧建筑的用途未标注，游戏作开放式看台处理。各区按深度估算 16、40、13、6 排，中央楼和后侧退台为原创设计。数据均来自 © OpenStreetMap 贡献者，按 [ODbL](https://www.openstreetmap.org/copyright) 使用。

- 第一弯[西侧](https://www.openstreetmap.org/way/1239026239)和[东侧](https://www.openstreetmap.org/way/1239026238)、[连续弯入口](https://www.openstreetmap.org/way/1239015759)及[连续弯中段](https://www.openstreetmap.org/way/823137694)看台分别按前缘约 63、63、63、62 米布局。根据游戏弯道曲率重算朝向和距离，入口两区各 30 多排，连续弯两区约 24 和 13 排，数量及高度为估算。© OpenStreetMap 贡献者，[ODbL](https://www.openstreetmap.org/copyright)。
- [十弯入口](https://www.openstreetmap.org/way/1239023003)、[十弯出口](https://www.openstreetmap.org/way/1239033560)、[末弯入口](https://www.openstreetmap.org/way/1239033555)与[末弯出口](https://www.openstreetmap.org/way/1239033554)四座露天看台按前沿线约 61、40、21、62 米构建。弯外看台通常长于中心线上的对应弧段，沿看台立柱插值相邻赛道高程来拟合地基坡度。排数、支柱和栏杆为估算。© OpenStreetMap 贡献者，[ODbL](https://www.openstreetmap.org/copyright)。
- [Watkins Glen International 赛道历史](https://en.wikipedia.org/wiki/Watkins_Glen_International)记述旧 Dunlop 桥迁至 The 90 出口，重新用作贵宾区。游戏在第一弯出口后约 49 米放置跨线观景室，加入双侧踏步和窗格，波纹护栏采用分段蓝色涂层。桥梁位置、支撑形式、看台规模和蓝色深浅为估算。

## 马丁斯维尔短椭圆

- 马丁斯维尔将观众批次按 144 米分区。各站后排观众在约 70 至 94 米间淡出逐人动作与局部衣色变化，远距离用 2 段面片绘制一整排，保留原有观众数量和雨衣图案。实际几何切换根据组包围球留出滞后距离。
- 外侧起点附近布置一座旗台，沿外墙约每 106 米布置一组双面信号灯，共八组。旗台和信号灯的数量、位置和尺寸均为估算。
- [Martinsville Speedway 赛场历史](https://en.wikipedia.org/wiki/Martinsville_Speedway)记载第三弯 Bill France Tower、第四弯新闻席、主直道新增看台与八间套房，1999 年维修区合并，2022 年移除第一、二弯部分座席并铺草。游戏按这几处特征布置主直道与后直道看台、第三至第四弯弧形座席、玻璃媒体层、草坡和旗杆，取消通用跨线桥。
- 维修区位于左侧，按直道中点前后各 286 米的赛道里程拟定，直线 20 组、两端弯道各 10 组，按照内侧半径调整白线和工位间距。区段起止、坡度过渡、看台排数和维修工位数量为游戏估算。尚未提供可驾驶的进出站路径。
- 参照 2017 年增设的常设夜赛照明，主副直道和两端弯道布置 22 座灯塔，内场安排 10 座灯塔、低层双面车库及机电设备。灯组通过亮面材质显示，未逐盏计算照度。灯位、车库、草坡及步道尺寸均为推算。

## 波尔蒂芒维修区和贵宾塔

- [阿尔加维赛道官方数据](https://autodromodoalgarve.com/the-park/racing-track/)列出 42 间各 135 平方米的车库。游戏规划 21 个双门开间，按开间宽度推算进深，车库内部仍只展示前 6 米。
- [阿尔加维赛道接待设施介绍](https://autodromodoalgarve.com/corporate-experiences/facilities/)记载四层贵宾塔设 48 间包厢，顶层餐厅面积 245 平方米，两处露台面积各 149 平方米。游戏将下三层每层划为 16 间包厢，塔址、开间、遮阳伞和看台布置为场景估算。

## 弯道观众席的分站依据

- [F1 墨西哥站观赛指南](https://www.formula1.com/en/racing/2025/mexico/circuit)介绍前棒球场的看台区域。游戏将体育场座位划为六段，使用与其他赛道一致的前排人物、雨天观众和护栏，在第一、四、七弯附近补充看台。分区位置和规模为估算。
- F1 [索契站](https://www.formula1.com/en/racing/2021/russia/circuit)列出 T2 彼得罗夫看台，[法国站](https://www.formula1.com/en/racing/2022/france/circuit)列出 Chicane 与 Virage du Pont 看台，[迈阿密站](https://www.formula1.com/en/racing/2025/miami/circuit)推荐第一、十一、十七弯附近的席位。游戏按这些弯道安排露天观赛区。其余分区、赛道侧别、观众席尺寸、编号与颜色按场地估计，部分区段会避让建筑和临近的其他路面。
- 印第安纳波利斯 GP 的第一弯、第五弯、连续弯及倾斜弯出口另设金属长凳。埃斯托里尔在第一弯、第六弯及塞纳弯出口设看台。位置、排数与转播机位为程序设计。

## 伊斯坦布尔公园

- [Istanbul Park 赛道资料](https://en.wikipedia.org/wiki/Istanbul_Park)介绍维修区两端的七层贵宾塔。游戏沿起终点直道布置两座塔和延长的维修楼，塔身、层高、玻璃窗格、红色屋顶及分区看台均按视觉比例估算。

## 卡拉米维修楼

- [卡拉米官方车库资料](https://www.kyalamigrandprixcircuit.com/convention-centre-venues/pit-garages/)给出 40 间车库，北区 19 间长 95 米、南区 21 间长 105 米，进深均为 19 米。游戏沿直道逐门排列，每门名义开间为 5 米，并设独立的后场装卸门。车库内部细节仅制作临赛道一侧的 6 米。游戏采用北区 01–19、南区 20–40 的连续编号，编号方向和分区标识是推测。
- [官方顶层露台资料](https://www.kyalamigrandprixcircuit.com/convention-centre-venues/sarel-van-der-merwe-roof-terrace/)标注 98 × 19 米、净高至少 4.1 米，另报面积 2,130 平方米，与长宽乘积不一致。模型采用公布的长宽及最低净高。建筑标高、覆盖范围、支撑柱距、颜色和观众席位置为估算。
- 顶层露台的两处玻璃出入口、顶灯、吊装计时屏与高桌采用原创布置。维修楼与露台的长轴沿直道坡度拟合。

## 马尼库尔维修楼

- [赛道官方车库租用说明](https://www.circuitmagnycours.com/en/piste-grand-prix/)列出 48 间车库，每间长 11.50 米、宽 3.60 米、高 3.49 米。模型用 24 个 7.2 米开间布置双门车库。开间为名义尺寸，框架占用部分宽度。内部仅展示前 6 米，看台位置和楼层配色为估算。
- 每间车库在后场也有独立的装卸门。根据官网列出的气源与电源服务，高画质下在门内增加配电盒、插座和软管卷盘，安装位置及外形采用原创布置。
- [官方接待场地说明](https://www.circuitmagnycours.com/en/espaces-de-restauration/)列出三楼 285 平方米简报厅、250–390 平方米接待区和四楼 180 平方米全景厅。模型在维修楼上布置 285、300 和 250 平方米的三段玻璃会场以及 18 × 10 米的顶层全景厅，面积按外轮廓计算。房间数量、长宽比、位置、屋顶通风设备与法语标牌均为估算。

## 拉古纳塞卡主直道

- 高画质下，混凝土护墙顶部宽约 34 厘米，内外边缘各削去约 2 厘米的锐角。程序生成墙面孔隙、拼缝、剥落与积灰，湿地时降低墙面和顶盖的粗糙度。`surface-check.cjs` 对照两侧 2,402 个截面的四道棱线，最高偏差约 0.034 毫米。尺寸来自游戏设定，偏差仅衡量模型内部几何一致性。

- 32 块落地制动牌各配两根支脚、两根斜撑与两处前端连接杆。碰撞后支脚沿地面滑动，横移受附近护墙限制，连接杆随牌面转动并调整长度，牌框保留原有厚度。杆件运动为简化动画，未求解真实材料塑性变形。`surface-check.cjs` 包含雨天 256 次偏心碰撞、玩家与对手各 64 次横滑撞击和 64 次近失。两条赛道的 77 块制动牌另在约 30、45、60 米前各选三个横向位置取样，共 693 条视线，用于排查牌面相互遮挡牌心的情况，未覆盖所有场景物体。

- 沃特金斯格伦与拉古纳塞卡的路肩抬升和振动按照四段波纹网格计算，胎面宽度和纵向接触距离都参与积分。纵向取轮胎接地长度和单步行驶距离中的较大值，普通路肩与碎石边缘的纵向采样上限为一个路径间隔。`surface-check.cjs` 在两条赛道的 92 个坡脚各用三种长度对照 100 点数值采样。拉古纳塞卡的黄色凸块另测 120 次正反向端头接触。上述数值描述程序计算方式，实际手柄振动还取决于控制器和转接协议。

- 拉古纳塞卡的轮胎、碎石网格和近景石子使用同一套碎石带判定，维修区的铺装单独计入。高画质时在拉古纳塞卡与沃特金斯格伦分别散布 6,253 和 4,502 颗近景石子，按约 60 米的区段控制显示。每颗石子按地面三角形采样高度，直径约 1 至 4 厘米，不独立计算碰撞。梳理纹路与车辙由程序绘制，密度和方向为视觉估计。

- 沃特金斯格伦与拉古纳塞卡的路肩色段共享交界处的光照法线，保留漆色分界。高画质下，凸肩凹槽、破损漆层和拉古纳塞卡黄色凸块各自按高度及粗糙度两个通道受光。两通道由代码生成并在干湿场景间复用，参数为视觉估算。`surface-check.cjs` 读取场景网格，比较 5,214 对交界法线，并在 28,920 个路肩上表面三角形中心及 1,220 个黄色凸块顶点检查轮胎印与飞溅物落点。扣除用于避免画面重叠闪烁的 9 毫米抬高量，最大几何误差约 0.026 毫米。测量仅反映模拟场景内部一致性。
- 拉古纳塞卡的普通铺装肩部延伸至路缘外 1.63 米。凸肩路段的外缘白线占路缘外 1.49 到 1.57 米。齐平色带、裸铺装、白线、黄色凸块斜面和砾石按轮胎覆盖比例分别计算。`surface-check.cjs` 核对拉古纳塞卡的 224 个齐平色带面、1618 个外缘白线面和 201 处间隙，以及沃特金斯格伦的 100 个齐平色带面。前述宽度均是游戏内部设定，未取得现场测绘数据。沃特金斯格伦仍使用 1.56 米的独立肩宽。
- 拉古纳塞卡的两侧护网、墙面、斜顶和盖板按三维墙线距离确定纹理位置。左侧长约 3535 米，设 552 块墙板，右侧长约 3731 米，设 584 块墙板。模型将每根立柱放在墙板中间，斜臂随路线横坡和护网倾角调节。`heel-check.mjs --forest --laguna --high` 核对全部 1136 根立柱的脚点和斜臂末端，模型内偏差最大约 0.06 毫米。螺旋弯向三棵橡树的 36 条射线均未穿过立柱。墙板和网格尺寸为设计估算。
- 拉古纳塞卡的 362 摞轮胎和 646 块缓冲垫按各自落点的地面法线倾斜。`surface-check.cjs` 对每摞轮胎采样八个底圈点，对每块缓冲垫采样底座四角，所有采样点埋入地面约 14 至 34 毫米。另在湿地模拟 18 次斜撞和 18 次追撞，检查 24 摞轮胎和 28 块缓冲垫上擦痕的运动及复位。缓冲垫的实际数量、分布和形变量尚未取得现场数据。
- 起点后约 28 米的计时桥保留水平引桥及既有平面折线，底面增设两根纵梁和八处横梁下翼缘。两侧斜梯以地形及路堤定位，左右分别 54、48 级；连同外围两座人行桥，`heel-check.mjs --stands --laguna` 共检查六处梯脚、302 级踏步的四角。高低画质与干湿四组测量中，最浅基座埋深约 0.485 米。踏步数和支座尺寸为程序设计，测量仅指模型内部贴合程度。

- 落地牌按当地纵坡和横坡定向。每块牌的两根钢脚各采样四个底角，调节高度使最高的脚点进入地面约一毫米。运行 `node --max-old-space-size=96 surface-check.cjs` 可检查 32 块牌的 256 个底角、模拟撞击后牌面与支架位置同步，以及复位还原。沃特金斯格伦的 45 块挂墙牌使用相同的碰撞用例，预期保持固定。这里的尺寸与偏差仅指游戏内部几何。
- 每块牌设两根斜撑、两根短连杆和两条开槽滑轨，杆件随销轴位置及滑轨朝向调整。碰撞由程序控制变形、滑动和回弹，金属件的干湿粗糙度分别设为 0.52 和 0.27。三档画质分别在 44、67 和 94 米内显示销轴和套筒，驶离时保留 12 米余量。256 组雨天斜撞后，按近景框架全部顶点核对最低点与地面间距，偏差最多约 0.25 毫米。另对 1,024 根次的支撑杆件核对最低点，均在路面以上。具体结构及参数为程序设计。
- 四座外围桥的梁底增加翼缘、隔梁、落水管、压板和固定件，桥墩顶端保留分层钢板和深色支承块。高画质在距离桥中心 146 米以内显示近景小件，超过 162 米每座收起 95 件并保留全部支座。两座人行桥以路堤与周边地形的较高表面定位梯脚，四处楼梯共 200 级。支座结构、踏步数、表面光泽和细节显示距离均为估算。
- 在 `work` 目录运行 `node --max-old-space-size=128 heel-check.mjs --stands`，可附加 `--wet` 选择湿地、`--laguna` 选择拉古纳塞卡、`--low` 选择低画质。检查高画质长凳截面包围盒、法线和远近切换；拉古纳塞卡另测四座桥保留的支座层间搭接、两座人行桥的踏步及落地基座四角高度。两座车行桥在引坡末端横向九点取最低地面高度，另设钢制端柱和高画质反光片，检查这些采样点是否均低于地形。此项不含图像渲染验证。

- [NASA 车手指南](https://nasaspeed.news/columns/driver-instruction/one-lap-around-weathertech-raceway-laguna-seca/)描述了二号弯两个弯心以及三、四、五、六、九、十和十一号弯的黄色路肩。八号弯原文注明有时设置，当前选择带凸块的版本。共十处，顶面宽约 14 厘米、总宽 37 厘米，名义峰高 98 毫米，沿赛道首尾各通过一个采样间隔渐升渐降。宽高和里程均为程序化估计，轮胎抬升按胎面与梯形截面的重叠面积计算。
- 黄色凸块首尾的两侧斜面按网格三角形的对角线分段积分。`surface-check.cjs` 在十处凸块的两端各取内外斜边、三处纵向位置和三种行驶距离，共 360 次，与每次 64 × 64 点的重心坐标插值对照。峰值差约 0.0012 毫米，仅描述局部网格坐标下的数值积分偏差。
- 黄色凸块与红白路肩共享一张程序绘制的贴图。沿凸块两道棱线布置掉漆痕迹，深色胎痕跨越三个路面采样间隔后循环，接近弯心时内缘颜色加深。高画质下同时计算细小凹凸的光照变化，磨损程度属于视觉估计。
- 车轮同时压过波纹路肩与黄色凸块时，波纹振动取实际压到的路肩区段中点，凸块振动上限由胎面覆盖比例决定。按 305 与 405 毫米胎宽、四种横向位置核对 304 组正反向与半速振动。手柄实际输出还取决于负载、控制器和驱动。
- [NASA Speed News 车手指南](https://nasaspeed.news/columns/driver-instruction/one-lap-around-weathertech-raceway-laguna-seca/)在二号弯前提到白色路肩与 3 号牌，在五、六、十、十一号弯将 1 号牌作为转向参照，在九号弯说明红白路肩前有约两个车长的白段。游戏据此将二号弯前右侧凸肩改为白色，九号弯前左侧保留约 9 米白段。在二至六、八、十、十一号弯的外侧各设四个候选牌位，连续弯道不额外安放。之前把一号牌固定放在弯道入口前 100 英尺，现按上述四个转向点对齐入口。牌数、相位和范围为近似，不能作为实地制动依据。
- 26 段凸路肩的起止端各按一个中心线采样段（约 3 米）做线性过渡，网格、车轮和手柄振幅使用同一比例，另外三段齐平漆面不参与此过渡。未取得端头实测纵坡。

- [赛道官方说明](https://www.weathertechraceway.com/pages/track-information)记载，螺旋弯由第 8 弯左转和 8A 弯右转组合而成，赛道曾扩建碎石缓冲区。第 8、8A、11 弯外碎石区依照地图横断面分段变宽，护墙与碰撞边界同步外移。参考 OSM way 640436944–947、640674917–919、640436938、640173925–926。受急弯内侧半径和地形覆盖限制，模型将远处墙体拉近，三处赛道边缘到墙面最宽约 15.5、13.7、19.1 米。
- 参照 © [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright) 的地图轮廓（ODbL），将各路肩外框顶点投影至模拟赛道中心线，取首末里程。在左侧布置 12 段凸起、3 段齐平路肩，右侧布置 14 段凸起路肩。使用 way [773082843](https://www.openstreetmap.org/way/773082843)、773088667–674、773088676–678、773092866–872、773104438–446、[773111514](https://www.openstreetmap.org/way/773111514)，剔除远离主道的 773088675。几何与轮胎按相同约 3 米采样区间判定，平齐路肩仅保留漆面抓地差异。
- 螺旋弯上方的预告板同时标明 8 和 8A，刹车参照牌自 4 至 1 倒数，间隔按 100 英尺（30.48 米）设计。牌面、位置、路肩宽高、碎石槽宽度与颜色为本作估算，未经实地测绘。
- [NASA 车手指南](https://nasaspeed.news/columns/driver-instruction/one-lap-around-weathertech-raceway-laguna-seca/)提到部分车手用三棵橡树中最右侧的一棵帮助判断螺旋弯方向。游戏在 8A 外侧按视线布置三棵程序树，为前方预留无树区。位置、树高、树种形态均为估算。`heel-check.mjs --forest --laguna --high` 在 2465 至 2474 米处取 12 个驾驶视点，各向三棵树高度 87% 的中心发射射线。干地高画质下，三棵树方位角最小间隔为 13.67°，路堤和地形未挡住这 36 条视线，视线高于左侧混凝土墙顶至少 2.37 米。左树有 7 条视线穿过半透明护网，中央和右侧两棵树的视线均高于网面。没有视线与两条钢索相交。该检查不含车内遮挡。

- [起点地图](https://www.openstreetmap.org/node/8866453726)与场地建筑轮廓来自 © [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)，按 ODbL 提供。以起点节点 8866453726 和前行方位 216.326221° 建立局部米制坐标。地图标绘精度与赛道曲线拟合均会产生偏差。
- 主直道左侧车库对应 [way 639859961](https://www.openstreetmap.org/way/639859961)，按 117.7 × 10.7 米布置。右侧四组看台、六边形塔和相邻建筑分别参考 way 639859957–639859960、639859962、639859963。主桥与两侧引桥沿 [way 60116334](https://www.openstreetmap.org/way/60116334) 折线布置，主跨中心在起点后约 28 米。[赛道历史](https://www.weathertechraceway.com/pages/track-information)提及新建的 Mission Foods Bridge，地图折线可能与改造后的桥址存在差异。
- [官方场地介绍](https://www.weathertechraceway.com/pages/hospitality)给出维修区车库上层包厢每间 650 平方英尺，约合 60.4 平方米，并提供室内外座席。[IMSA 赛事介绍](https://www.weathertechraceway.com/pages/imsa-monterey-sportscar-championship)将 Champions Club 设在 12 号包厢。程序按两间车库对应一间包厢估算 26 间车库、13 间包厢、27 个临赛维修位。包厢顺序、看台排数、建筑用途、楼层高度、屋面和桥梯结构均为设计估算。
- 其余四座桥采用 way 60116327、773078647、109793072 和 459576002，主跨约 41、41、36 和 46 米，中心线里程约 933、1412、1842 和 2609 米。两座人行桥的梯段和两座车行桥的引坡按游戏地形插值确定落点。四号弯后的两座看台采用 way 639859968 和 639859969，各自沿前排方向倾斜布置。桥面文字为原创文字标识。
- 维修区后场附属建筑按 way 220990700、220990685、220990703、220990690 和 220990698 的平面轮廓定位。服务通道、窗墙、空调外机、雨篷和照明位置按该尺度原创设计。
- 维修楼后场设置四辆原创的静态六轴车队运输车，长度约 17 米。车辆位置、外形和车队涂装为比赛日场景设计，不参与驾驶或碰撞模拟。
- [赛道官方接待设施说明](https://www.weathertechraceway.com/pages/hospitality)给出三号弯活动区 6500 平方英尺、有顶露台 3200 平方英尺、后勤区 2500 平方英尺，含 6 台电视。程序按 32.4 米面宽换算进深，露台用 6 台共享遥测屏和部分 60 英寸圆桌表示。位置约在 856 米处内侧，房间形状、朝向和桌椅布置按场景估算。
