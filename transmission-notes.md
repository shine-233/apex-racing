# 自动挡传动比与增压响应

换挡点由车速、负荷和各挡红线车速计算。红线车速（km/h）等于发动机转速（rpm）乘以轮胎滚动周长（m）及 0.06，再除以挡位齿比和主减速比。有效滚动半径按轮胎标称半径减小约 2–2.5% 估算，未通过实车标定。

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

飞度和卡罗拉的无级变速箱使用修正后的半径计算输入转速、目标速比和倒挡转速。驱动轮失压时，若速比仍在调节范围内，变速箱会减小速比，发动机逐渐回到目标转速。倒挡速比固定，失压后同车速下的转速升高。混动和纯电车沿用原来的动力分配与速比模型。专项测试使用轮胎接地模型逐轮模拟失压和修复，覆盖玩家和对手。

MP4/4 以涡轮转速与进气开度估算上游供压，歧管压力追随该值。升压、泄压的时间常数沿用 72 ms 和 45 ms 的模拟设定。单步内若压力追上供压并转向，分段计算两种响应。专项检查还将解析解与独立数值积分对照。

混动车辆把内燃机请求与总轮上驱动力分开记录：`energy.engineShare` 表示当前轮上动力中由发动机请求承担的比例，电机补扭越多则越低；收油时保留燃油车的发动机制动声学。音频的排气负载和发动机驱动层使用该比例，回收功率仍由 `regenKW` 单独驱动电机回收声，避免电机助力时发动机声浪保持满负荷。

玩家和 AI 的混动变速箱啮合声还随回收负载变化。根据各轮回收制动力与轮速分配电池实际回收功率，仅计入通过后桥变速箱的份额。独立前电机和拉力车独立减速器不增加该声源。音量按回收功率占标称功率的比例开平方估算，未用录音标定。
