# GT3 赛车轮圈

各车沿用既有轮胎、轮距、18 英寸轮径和中央锁止件。近景和远景从同一组轮辐截面生成。厂商未确认的轮辐形状和数量按项目原有造型估算。

- [保时捷 911 GT3 R 992 首发技术资料](https://newsroom.porsche.com/en/2022/motorsports/porsche-911-gt3-r-generation-992-customer-racing-car-premiere-29201.html)在前轴和后轴栏目分别列出 12.5J × 18 轮圈配 30/68-18、13.5J × 18 轮圈配 31/71-18。模型前后名义断面宽为 300 和 310 毫米，外径为 680 和 710 毫米。十辐造型和两侧略高的截面均按项目估算。
- [BMW M4 GT3 EVO 厂商规格](https://www.bmw-m.com/en/fastlane/motorsport/race-cars/bmw-m4-gt3.html)列出前 12.5 × 18、后 13 × 18 英寸轮圈，胎圈座宽分别为 317.5 和 330.2 毫米。原厂页面未提供配套轮胎断面，项目暂按前 315/680、后 325/705 建模。五组不对称双辐在近景与远景沿相同方向展开。
- [NISMO 2018 年 GT-R GT3 技术资料第 12 页](https://www.nismo.co.jp/en/products/customerracing/pdf/nissan_gtr_nismo_gt3_2018-spec_en.pdf#page=12)列出前后 330/710-18 配胎以及前后 13.0J × 18 轮圈。轮胎名义断面宽为 330 毫米，标称外径 710 毫米，胎圈座宽 330.2 毫米。模型沿用六根宽辐，距轴心 154 毫米处的辐宽约 32 毫米。

[Pirelli GT 光头胎尺寸说明](https://www.pirelli.com/tyres/en-ww/motorsport/car/gt/slick)与[雨胎尺寸说明](https://www.pirelli.com/tyres/en-ww/motorsport/car/gt/rain)均将 `C/D-d` 中的 `C` 定义为以毫米计的名义断面宽，`D` 表示外径毫米数，`d` 表示轮圈直径英寸数。`wheelFitment.js` 采用前两项构建轮胎外形。轮圈胎圈座宽由 `rims.js` 单独指定。

- [雪佛兰 Corvette Z06 GT3.R](https://www.chevrolet.com/motorsports/corvette-racing) 确认耐力赛车轮圈使用中央单螺母。模型保留该结构，五对轮辐从根部向轮缘逐渐展开。
- [福特 Mustang GT3 车型页](https://www.ford.com/performance/mustang-gt3/)用于核对车型。十二根窄辐和前后碟形凹深依照项目造型估算，厂商页未给出轮辐尺寸。

`node wheel-check.cjs --spokes 15 17 20 21 22` 检测左右轮辐数、分叉方向、开口和制动间隙。`node wheel-check.cjs --distant` 用独立射线检测简化网格。

## 轮辐简化

AMG GT3 Evo、296 GT3、Huracán GT3 和 R18 的远景轮圈采用已有近景截面简化。开口和辐面宽度沿用程序估算，缺少对应年份的原厂截面图。此项没有改动车轮直径。

公路版 [911 GT3 与 GT3 Touring](https://newsroom.porsche.com/en_AU/2021/products/porsche-911-gt3-product-highlights-25719.html)采用前 20、后 21 英寸轮圈。每圈十组双辐，近远景沿用同一分叉位置、后轮凹入量和黑色中锁，银色与深灰色漆面按车型区分。`node wheel-check.cjs --spokes 60 61` 逐轮核对二十个辐端和两侧开口。
