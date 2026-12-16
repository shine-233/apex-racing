# GT3 赛车轮圈

各车沿用既有轮胎、轮距、18 英寸轮径和中央锁止件。近景和远景从同一组轮辐截面生成。厂商未确认的轮辐形状和数量按项目原有造型估算。

- [Porsche 911 GT3 R](https://racing.porsche.com/cars/911-gt3-r-992) 沿用项目前 12.5、后 13.5 英寸安装宽度与十辐造型，轮辐两侧略高于中央。轮宽及形状未在本次读取的车型页中核实。
- [BMW M4 GT3 厂商规格](https://www.bmw-m.com/en/fastlane/motorsport/race-cars/bmw-m4-gt3.html)列出前 12.5 × 18、后 13 × 18 英寸轮圈。五组不对称双辐在近景与远景沿相同方向展开。
- [NISMO 2018 年 GT-R GT3 技术资料第 12 页](https://www.nismo.co.jp/en/products/customerracing/pdf/nissan_gtr_nismo_gt3_2018-spec_en.pdf#page=12)列出前后 330/710-18 配胎。沿用 13J × 18 轮圈和六根宽辐，距轴心 154 毫米处的辐宽约 32 毫米。

- [雪佛兰 Corvette Z06 GT3.R](https://www.chevrolet.com/motorsports/corvette-racing) 确认耐力赛车轮圈使用中央单螺母。模型保留该结构，五对轮辐从根部向轮缘逐渐展开。
- [福特 Mustang GT3 车型页](https://www.ford.com/performance/mustang-gt3/)用于核对车型。十二根窄辐和前后碟形凹深依照项目造型估算，厂商页未给出轮辐尺寸。

`node wheel-check.cjs --spokes 15 17 20 21 22` 检测左右轮辐数、分叉方向、开口和制动间隙。`node wheel-check.cjs --distant` 用独立射线检测简化网格。
