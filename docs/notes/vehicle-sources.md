# 车辆校准资料

这里按 `catalog.js` 的车型编号记录可替代通用参数的资料。页面标注的前、后顺序均按车轴。下列建议供游戏建模使用，当前实现以 `tyres.js`、`catalog.js`、`dimensions.js` 及 `physics-notes.md` 为准。

## 46 · Cadillac CT5-V Blackwing · 美国 2022 年款

通用汽车的 [2022 CT5 车主手册，第 226–227 页](https://my.gm.com/content/dam/gmownercenter/gmna/dynamic/manuals/2022/cadillac/ct5/2022-cadillac-ct5-owners-manual.pdf#page=227)单列了 Blackwing 的场地赛定位参数，轮胎组合为前 275/35ZR19 (100Y)、后 305/30ZR19 (102Y)，与游戏尺寸一致。

| 适用条件 | 前轮 | 后轮 | 建模建议 |
| --- | ---: | ---: | --- |
| 赛道静置冷胎 | 28 psi | 28 psi | 设定每轮初始气量，约 193.05 kPa 表压 |
| 赛道热胎 | 35–38 psi | 35–38 psi | 将 241.32–262.00 kPa 作为连续跑圈时的观测窗口，保留过热和漏气 |
| 赛道静态外倾角 | −2.5° | −1.5° | 在 `alignment` 单独定义 ID 46，保留尚未核实的主销后倾和悬架几何参数 |
| 赛道总前束 | 0.1° | 0.1° | 左右对称模型每轮分配 0.05°，先核对前束符号及现有损伤角的叠加方式 |

手册同页的普通 V-Series 外倾角为前 −2.0°、后 −1.7°，两轴总前束各 0.2°，应与 Blackwing 区分。[第 375–376 页](https://my.gm.com/content/dam/gmownercenter/gmna/dynamic/manuals/2022/cadillac/ct5/2022-cadillac-ct5-owners-manual.pdf#page=376)所列前 280、后 290 kPa 仅适用于 160 km/h 及以上的高速行驶冷胎设定。即使赛道车速瞬间越过该值，也应保留开赛时的气量。

以海平面 101.325 kPa、冷态 20 °C 和恒容气体模型计算，28 psi 的冷胎达到 35–38 psi 需要胎腔温度约 68.1–88.7 °C。此范围是计算结果。厂家未在上述表中指定胎腔温度。模型的胎面温度与胎腔温度应分开比较。

## 56 · Volkswagen Golf GTI · 美国 2022 年款 DSG

[大众美国技术表第 1 页](https://media.vw.com/assets/documents/original/14657-2022GolfGTITechnicalSpecsFinalv2.pdf#page=1)给出方向盘左右极限之间 2.1 圈、可变转向比 9.5∶1 至 14.1∶1、路缘间回转直径 10.9 m。按现有模拟的外前轮中心定义，配 235 mm 轮胎时可取 `(10.9 − 0.235) / 2 = 5.3325 m` 作为 `turnRadius`。方向盘限位对应中心左右各 378°，原厂没有在此公布转角与传动比的完整映射曲线。

[第 2 页](https://media.vw.com/assets/documents/original/14657-2022GolfGTITechnicalSpecsFinalv2.pdf#page=2)列出前后轮距 1535、1513 mm，长宽高 4287 × 1789 × 1464 mm，轴距 2631 mm，最小离地间隙 119 mm，自动挡整备质量 1447 kg。以美规车为基准时，可将当前同宽轮距 1504 mm 调为前轮每侧外移 15.5 mm、后轮每侧外移 4.5 mm。同步调整轮拱、转向几何和载荷转移的轮距输入。车身高度、轴距和质量应与所选市场统一。

技术表给出 19 × 8J 配 235/35 R19 91Y 夏胎，另有 18 × 7.5J 配 225/40 R18 92H 四季胎。两套轮圈共用一组表列轮距，表内没有逐轮圈列偏距或冷胎压。阻力系数 0.31 需配合正面投影面积换算成 `CdA`，不能直接替换游戏的阻力面积。
