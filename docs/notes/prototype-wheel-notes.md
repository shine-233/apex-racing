# 耐力原型车轮圈

`wheelFitment.js` 中的 `raceFitments` 为四款耐力原型车分别记录轮圈直径、胎圈座宽和配套轮胎的名义尺寸，供 `fitWheels` 和 `rims.js` 共用。

[FIA LMDh 技术规则第 45 页](https://www.fia.com/system/files/documents/lmdh_technical_regulations_2026.10.19_-_blackline.pdf#page=45)与 [FIA 2027 LMH 技术规则第 47 页](https://www.fia.com/system/files/documents/2027_lmh_technical_regs_2026.10.19_published_2026.10.19_clean_version.pdf#page=47)分别在第 12.3 和第 12.5 条列出整轮和轮圈的宽度上限。模型选择下表中的轮圈上限。丰田另有原厂配套规格，其他三车的轮圈宽度仍按规则估算。

|适用模型|前后轮胎规格|轮圈最大宽度（英寸）|含胎整轮最大宽度（英寸）|
|---|---|---|---|
|499P、963、GR010|29/71-18、34/71-18|12.5、14|13.5、15|
|早期无尾翼 9X8|均为 31/71-18|均为 13|均为 14|

## Toyota GR010 Hybrid

[丰田 2024 年 WEC 规格](https://toyotagazooracing.com/wec/cars/2024/)列出 RAYS 镁合金轮圈，前 12.5 × 18 英寸、后 14 × 18 英寸，前胎 29/71-18、后胎 34/71-18。模型保留项目的十根轮辐，分别定义根部、辐腰和轮缘。后轮根部额外内凹约 4 毫米，轮辐两侧高出中间约 1.7 毫米。轮辐数量、偏移、倒角及表面处理未从厂商技术图核实。

## Porsche 963

[保时捷车型页](https://racing.porsche.com/cars/porsche-963)和项目 `wheel-notes.md` 中引用的 LMDh 技术规则提供车型背景。项目用前 12.5 × 18、后 14 × 18 英寸估算安装规格。近景和远景均保留项目的八组分叉辐条，每根在距轴心约 104 毫米处拆分为两支。分叉、辐宽和轮心减重凹点为视觉估算，实际赛事规格尚待核实。

## Ferrari 499P 和 Peugeot 9X8

[Ferrari 499P 车型资料](https://en.wikipedia.org/wiki/Ferrari_499P)列出 OZ 一体锻造轮圈与前 29/71-18、后 34/71-18 的配胎。模型沿用十辐，根部比外段宽，中间脊线高于两侧。后轮根部比前轮内凹约 4 毫米。

[Peugeot 9X8 车型资料](https://en.wikipedia.org/wiki/Peugeot_9X8)列出早期前后等宽的 31/71-18 配胎，后期改为前 29/71-18、后 34/71-18。项目的无尾翼版本保留等宽配置和五对轮辐。每对轮辐的中心间距由根部约 16 毫米扩展至外圈约 116 毫米。两车的辐数、粗细和表面轮廓为模型估算。

`node wheel-check.cjs --spokes 6 7 8 9` 检查近景辐数、分叉、轮辐截面与旋转间隙。`node wheel-check.cjs --distant` 检查每个远景轮辐的几何开口、两侧镜像关系和内存上限。
