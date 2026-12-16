# 自动挡传动比与增压响应

换挡点由车速、负荷和各挡红线车速计算。红线车速（km/h）等于发动机转速（rpm）乘以轮胎滚动周长（m）及 0.06，再除以挡位齿比和主减速比。有效滚动半径按轮胎标称半径减小约 2–2.5% 估算，未通过实车标定。

## 拉力赛车六挡配置

| 车库车型 | 一至六挡齿数比 | 分动箱减速 | 前后轴终传 | 有效半径 |
|---|---|---:|---:|---:|
| Subaru Impreza WRC | 38/13、34/16、30/18、28/21、25/23、25/28 | 28/22 | 31/8 | 318 mm |
| Audi Quattro S1 | 28/8、25/11、29/17、29/22、26/25、24/27 | 1 | 34/7 | 323 mm |

斯巴鲁取富士重工在 [FIA A-5652 认证表第 28–29 页](https://historicdb.fia.com/sites/default/files/car_attachment/1601041801/homologation_form_number_5652_group_a.pdf#page=28)申报的 Impreza WRX (E) GDA 01/01 VO 选装件，2003 年 1 月生效。采用第 1 组六挡齿轮、第 3 组分动箱齿轮和第 2 组前后桥齿轮，按分动箱位于两轴之前估算共同减速比 `(28/22) × (31/8) ≈ 4.932`。游戏发动机仍以 2005 年 WRC 版本为参考，未核实该赛季车队的实际配齿。

奥迪使用 [FIA B-264 认证表第 79 页](https://historicdb.fia.com/sites/default/files/car_attachment/1601077801/homologation_form_number_264_group_b.pdf#page=79) Sport quattro S1 12/01 ES 扩展第 603 项最右列的六挡选装变速箱，搭配[第 40 页](https://historicdb.fia.com/sites/default/files/car_attachment/1601077801/homologation_form_number_264_group_b.pdf#page=40) 03/01 ET 扩展第 605 项列出的 34/7 终传。模型未加额外分动减速。第 6 页基础型五挡、第 40 页另一组六挡及第 79 页中列的自动挡均未采用。

两车都按齿数分数计算，避免认证表小数截断。不同扩展和配齿的组合是游戏选定的高速设置，未核实具体分站的装车记录。保留原有发动机限转、整车速度上限、换挡时长及换挡期间的扭矩比例。`node transmission-check.cjs` 用表中圆整的小数独立反算每挡转速，并在 60、120、240 Hz 下检查玩家和对手自动升挡、手动降挡保护及玩家的静止起步。

斯巴鲁主动中央差速器在小滑差时降低了调节灵敏度，轮速差响应尺度从 1.85 m/s 提至 3.2 m/s。其余车速补偿、前轴基础份额 50% 和最大调节范围 ±21 个百分点保持不变。此处为抑制 60 Hz 湿碎石起步时前后轴轮速交替波动的模拟设定，未获得厂方控制曲线。

## 公路车

### 2021 Porsche 911 GT3 与 GT3 Touring 七挡 PDK

[保时捷 2021 年 3 月版 GT3 PDK 技术表第 1、2 页](https://newsroom.porsche.com/dam/jcr:15fa49de-7fc3-4770-a09d-1b8bf451ddbd/PAG-992-911GT3-PDK-EN.pdf#page=2)标注欧规车型限转 9000 rpm，七个前进挡为 3.75、2.38、1.72、1.34、1.11、0.96、0.84，倒挡 3.42，后桥终传 4.19。保时捷美国新闻室的 [GT3](https://newsroom.porsche.com/en_US/model-range/911/911-GT3.html) 和 [Touring](https://newsroom.porsche.com/en_US/model-range/911/911-GT3-touring.html) 页面共用该技术表。游戏中两款 992.1 PDK 按相同齿比和 0.350 米估算有效半径换算，倒挡理论红线车速约 23.020 m/s，实际倒车仍保留 12 m/s 牵引力截止。2025 年新款的变更不套用到这两台车。GT3 RS 单独使用 4.54 的游戏终传和 0.353 米的有效半径。

25 款已配置机械前进挡速比的车直接读取车库的限转和限速。改变限速只会改变单挡红线车速相对整车限速的比例，改变限转会同步改变各机械挡位的红线车速。相同变速器、限转和限速的两款 PDK 共用挡位表。传动专项覆盖修改规格后重新计算的情况，并逐挡反算 GT3 的发动机转速。

### 其他车型

| 车型与资料 | 主减速比 | 有效半径 | 全油门达到车库限速时的模拟挡位 |
|---|---:|---:|---:|
| [Cayenne Turbo GT，保时捷技术表](https://newsroom.porsche.com/dam/jcr:55db0d6f-6767-435b-9781-728df022bdd4/PAG_Cayenne_Turbo_GT_Coupe_TD_EN-neu.pdf) | 2.95 | 380 mm | 6 / 8 |
| [Range Rover Sport SV，2025 Edition Two P635](https://www.caranddriver.com/land-rover/range-rover-sport-sv/specs/2025/land-rover_range-rover-sport-supercharged-svr_land-rover-range-rover-sport-sv_2025) | 3.73 | 389 mm | 7 / 8 |
| [Golf GTI Performance，日规 245 PS 七挡 DSG，第 16 页](https://www.volkswagen.co.jp/idhub/content/dam/onehub_pkw/importers/jp/pc/catalog/pdf/GolfGTI_catalog.pdf#page=16) | 4.166 或 3.125 | 316 mm | 5 / 7 |
| [MINI Cooper S，2025 双门前驱](https://www.caranddriver.com/mini/cooper/specs/2025/mini_cooper-hardtop-s_mini-cooper-hardtop_2025) | 1.00 | 308 mm | 5 / 7 |

保时捷技术表对应 640 PS 版，暂借用其 Tiptronic S 齿比给游戏的 659 PS 版。Sport SV 的发动机资料对应 2024 Edition One，变速箱借用下一年款。MINI 的资料直接列出总传动比，计算时主减速系数取 1，避免重复换算。

Golf GTI 借用大众日本 2020 年目录中 GTI Performance 的七挡 DSG 速比，依次为 3.400、2.750、1.766、0.924、0.704、0.754 和 0.634。一、四、五挡使用 4.166 终传，二、三、六、七挡使用 3.125。五升六时总传动比从约 2.93 降到 2.36。日规目录配 225/35 R19，游戏采用[美规 2022 年款原厂技术表](https://media.vw.com/assets/documents/original/14657-2022GolfGTITechnicalSpecsFinalv2.pdf)中的 235/35 R19 夏季轮胎，标称半径 323.55 mm。尚未核实美规测试车与日规上一代的内部齿比是否完全相同。沿用游戏的 6700 rpm 限转、换挡时间和换挡策略。

`node transmission-check.cjs` 比较玩家和 AI 的巡航、100 km/h 全油门降挡、降挡超转保护及轻油门超速挡。起步测试按 60、120、240 Hz 三种频率运行。MINI 和 Golf GTI 的英里制加速时间扣除起步第一英尺，另两款车的公里制时间从静止开始。`node drive-contact-check.cjs --road-engines` 另外核对 55 秒直道加速时实际越过的升挡点和固定车速达到标称上限时的挡位。

所有纯燃油车以每个驱动轮相对自身健康半径的变化计算转速。健康轮的缩放系数为 1，保留上表中已计入的受载修正。差速器两侧的转速等权平均，四驱再按名义前后轴驱动份额加权。前驱车单侧前轮缩径 6% 时，同车速下的平均轮速提高约 3.19%，同转速下的车速降至原来的 96.91%。同一油门下会在更低车速升挡。非驱动轮失压不改变换挡点。单挡红线车速缩放限制在 86% 至 108%，整车限速仍按实际车速判断。

纯燃油车的差速器按各轮的实际滚动半径换算空转量。同样的轮缘线速度差，失压侧空转比正常侧空转产生更大的转速增量。轮胎离地或手刹锁死时继续跳过该轮。主动四驱的空转增量采用当前扭矩分配，基础转速仍采用名义前后轴份额。

Impreza WRC、Quattro S1 和 Delta 的后桥随手刹行程逐步脱开。基础转速中，后轮缩径的权重随接合度降低，前后轴权重归一化后再换算有效半径。完全脱开时只计前轮，松手刹后恢复名义份额。这里沿用游戏的手刹接合曲线。主动中央差速器的 `frontDrive` 表示当前估计扭矩份额，不是齿轮转速比，不能单独作为基础发动机转速权重。尚无足够实车数据依据瞬时扭矩分配推算中央差速器的机械速比，因此正常行驶时的基础速比保持原值。专项测试确认 12 组前后轴滑差偏置不改变几何速比，216 组后桥接合与轮胎失压组合均通过。

[奥迪 RS 6 Avant performance 原厂说明](https://www.audi.com/en/the-audi-rs-6-avant-and-the-new-audi-rs-6-avant-performance-12345/transmission-12349)给出机械自锁中央差速器的常态前后扭矩分配为 40% 和 60%，前轴最高 70%，后轴最高 85%。RS 6 和 Urus 沿用各自原有上下限。两车在逐轮轮荷更新后、轮胎滑移率刷新前计算扭矩分配，因此对轮荷为零或手刹锁死的轮胎，跳过旧滑移率的贡献。这个处理属于游戏数值模型。整轴悬空时能传递的绝对扭矩仍缺少实测数据。

[日产 2024 年美规 GT-R 手册第 5 页](https://www.nissanusa.com/content/dam/Nissan/us/vehicle-brochures/2024/2024-nissan-gt-r-brochure-en.pdf#page=5)说明 ATTESA E-TS 可将最多 50% 扭矩送至前轴，后轴可获得接近全部的扭矩。游戏保留前轴上限。后轮驱动滑差按前进、倒车方向区分，避免把倒车制动当成后轮加速空转。倒车时的具体扭矩响应沿用游戏估算，未取得原厂控制器标定数据。

[日产日规 GT-R NISMO 规格表第 1 页](https://www-asia.nissan-cdn.net/content/dam/Nissan/jp/vehicles/gt-r/2503/pdf/gt-r_2503_nismo_specsheet_01.pdf#page=1)给出 GR6 一挡 4.056、倒挡 3.383、终传 3.700。沿用前进挡的有效滚动半径估计值 0.351 m 和模拟限转 7100 rpm，倒挡红线对应车速为 `7100 × 2π × 0.351 / (60 × 3.383 × 3.700) ≈ 20.849 m/s`。健康轮胎下，倒车 10 m/s 时传动轴折算发动机转速约 3405 rpm。低速起步时仍受模拟离合器滑差影响。游戏从 10 m/s 起逐渐削减倒车牵引力，12 m/s 时停止输出。车库中的 GT-R GT3 沿用独立的赛车设置。

[马自达美规 2024 MX-5 规格表第 10 页](https://news.mazdausa.com/download/2024+MX-5+Spec+Deck.pdf#page=10)的 6MT 列列出倒挡 4.696、终传 2.866。沿用游戏有效滚动半径 0.300 m 和 7500 rpm 红线，对应倒挡红线车速约 17.507 m/s。[本田日规 Civic Type R FL5 规格表第 1 页](https://www.honda.co.jp/CIVICTYPE-R/common/pdf/civictype-r_spec_list.pdf#page=1)列出倒挡 3.757、终传 3.842。游戏按 0.313 m 和 7000 rpm 换算为 15.895 m/s。两车的前进挡和倒车牵引力保护曲线保持原值。专项测试在 60、120、240 Hz 下逐车检查 6、10、11、12 m/s 倒车和滑行转速。

[本田日规 NSX Type R 存档规格](https://www.honda.co.jp/auto-archive/nsx/2005/grade-data/r-spec.html)给出倒挡 3.186、终传 4.235，按 8450 rpm 和 0.318 m 换算为 20.855 m/s。[保时捷 Cayenne Turbo GT 技术表第 2 页](https://newsroom.porsche.com/dam/jcr:55db0d6f-6767-435b-9781-728df022bdd4/PAG_Cayenne_Turbo_GT_Coupe_TD_EN-neu.pdf#page=2)给出倒挡 3.32、终传 2.95，按 6800 rpm 和 0.380 m 换算为 27.629 m/s。Cayenne 沿用前进挡的 640 PS 版配齿，尚未核实 659 PS 版的差异。专项测试对五款车另查 2 m/s 时的起步转速下限与收油回怠速。

飞度和卡罗拉的无级变速箱使用修正后的半径计算输入转速、目标速比和倒挡转速。驱动轮失压时，若速比仍在调节范围内，变速箱会减小速比，发动机逐渐回到目标转速。倒挡速比固定，失压后同车速下的转速升高。混动和纯电车沿用原来的动力分配与速比模型。专项测试使用轮胎接地模型逐轮模拟失压和修复，覆盖玩家和对手。

两款无级变速车型松开倒车踏板后，在 `reverseCoast` 后滑或制动阶段沿用倒挡速比，直到车速回到零。这个阶段不再请求倒车牵引力，发动机转速仍随驱动轮轮速下降至怠速。前进挡起步速比保留在飞度 2.53、卡罗拉 2.48。普通坡道后溜没有先挂入倒挡，仍按前进挡处理。

MP4/4 以涡轮转速与进气开度估算上游供压，歧管压力追随该值。升压、泄压的时间常数沿用 72 ms 和 45 ms 的模拟设定。单步内若压力追上供压并转向，分段计算两种响应。专项检查还将解析解与独立数值积分对照。

混动车辆把内燃机请求与总轮上驱动力分开记录：`energy.engineShare` 表示当前轮上动力中由发动机请求承担的比例，电机补扭越多则越低；收油时保留燃油车的发动机制动声学。音频的排气负载和发动机驱动层使用该比例，回收功率仍由 `regenKW` 单独驱动电机回收声，避免电机助力时发动机声浪保持满负荷。

玩家和 AI 的混动变速箱啮合声还随回收负载变化。根据各轮回收制动力与轮速分配电池实际回收功率，仅计入通过后桥变速箱的份额。独立前电机和拉力车独立减速器不增加该声源。音量按回收功率占标称功率的比例开平方估算，未用录音标定。
