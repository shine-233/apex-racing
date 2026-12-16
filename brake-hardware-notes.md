# 公路车制动盘规格

尺寸为直径 × 新盘厚度，单位 mm。前后轴均采用通风盘。`brakes.js` 的 `roadDiscs` 提供制动盘热容、散热和轮组几何共用的尺寸。

| 车库车型与参考年款 | 前盘旧值 → 新值 | 后盘旧值 → 新值 | 资料与适用范围 |
|---|---|---|---|
| 37 · Toyota GR Supra 3.0 自动挡，2022 | 348 × 35 → 348 × 36 | 345 × 29 → 345 × 24 | [英国丰田 2022 年 6 月新闻资料](https://media.toyota.co.uk/wp-content/uploads/sites/5/pdf/220607M-GR-Supra-Press-Kit.pdf) 的制动章节和规格表均给出这组数据。按相同盘径采用英国版盘厚。美规试车样本的零件号尚未核对。 |
| 49 · Tesla Model S Plaid，2021 | 381 × 35 → 380 × 32 | 365.76 × 29 → 365 × 28 | [2021 年起 Model S 原厂维修手册](https://service.tesla.com/docs/ModelS/ServiceManual/Palladium/en-us/GUID-04BAE2AD-4E18-4F13-8E69-F9A760203F28.html) 列出前后通风盘公制直径和新盘厚度。前 30 和后 26 mm 为维修极限。表中采用标准通风盘，排除另购的碳陶赛道套件。手册未区分 Plaid 的批次。 |
| 51 · Hyundai IONIQ 5 N，美规 2025 | 400 × 35 → 400 × 34 | 360 × 29 → 360 × 20 | [现代澳大利亚 2024 规格书第 2 页](https://www.hyundai.com/content/dam/hyundai/au/en/models/ioniq5n/images/Hyundai_2024_IONIQ_5N_Specifications.pdf#page=2) 标出通风盘、四活塞前卡钳、单活塞后卡钳和前后导流。英国[产品规格第 2 页](https://dmassets.hyundai.com/is/content/hyundaiautoever/IONIQ_5_N_Tech_and_Specpdf#page=2) 给出相同盘径和厚度。美规采用该组规格作为同代替代值，未核实每个市场的导流件差异。 |

## 模型限制与验证

车轮的热容量仍按同类盘的直径平方乘厚度缩放。实际盘重还受内部通道、摩擦环内径和盘帽结构影响。制动片配方、风道流量、回收制动分配及制动衰退曲线仍为游戏近似。更换盘厚不会直接改变低温干盘的制动力系数。

`node work/handling-check.cjs --road-brakes` 用固定 45 m/s 来流、零轮缘转速的热试验逐轴对比，以每盘 240 kW 热源输入 18 秒后再冷却 18 秒。各轮分配相同功率，实际赛道的轴荷转移和电机回收另行计算。120 Hz 下的结果如下，单位 °C。

| 车型 | 前盘峰温 | 后盘峰温 | 前盘冷却后 | 后盘冷却后 |
|---|---:|---:|---:|---:|
| GR Supra | 645.4 | 785.0 | 520.0 | 594.1 |
| Model S Plaid | 610.6 | 687.6 | 474.8 | 511.9 |
| IONIQ 5 N | 542.5 | 812.0 | 424.0 | 582.2 |

`node work/handling-check.cjs --brake-thermal` 独立覆盖轮速和来流不同的情形，包括前进、反转、抱死和空转。另从 `rims.js` 的 `brakePackage()` 读取六组前后盘参数，核对了通风结构、直径和厚度。上述温度属于游戏内模拟结果，尚未对照实车测温。
