# GT-R Nismo、GR Supra 与 NSX-R 轮圈

`rims.js` 的 `roadForgings` 按毫米记录每段轮辐的径向位置、切向偏移、半宽、正面凹入量与后轮附加凹入量。近景采用完整路径，远景保留根部、中段和轮缘三个截面。两侧在车外观察时采用相同的旋向。图片只用于比对形状，游戏中的徽章和轮圈由程序绘制。

- GT-R Nismo 参考 [2020 年实车轮圈特写](https://hips.hearstapps.com/hmg-prod/images/2020-nissan-gt-r-nismo-124-1563221496.jpg)的黑色九辐、收窄的辐腰、银色圆环与横条、轮缘白红字标。[2024 年规格](https://www.caranddriver.com/nissan/gt-r/specs/2024/nissan_gt-r_nissan-gt-r-nismo_2024/440976)对应前 20 × 10、后 20 × 10.5 英寸。轮心采用照片中的旧版银色标志。
- GR Supra 参考 [2021 年款 3.0 前轮](https://hips.hearstapps.com/hmg-prod/images/2021-toyota-supra-3p0-119-1597436045.jpg)，每组有一根带亮面切削的宽辐及一根深色细辐。轮缘与黑底三椭圆徽章分别建模。前后沿用 19 × 9、19 × 10 英寸。
- NSX-R 参考本田存档的[车型外观](https://www.honda.co.jp/auto-archive/nsx/2005/type/r-ext/index.html)与[三视图](https://www.honda.co.jp/auto-archive/nsx/2005/dimensions/index.html)。白色七辐有较宽的外端与圆角过渡。前后沿用 17 × 7、17 × 9 英寸。轮心红色 H 的形状复用本田轮心图案。

轮辐截面、凹入量、轮心尺寸、字标位置及涂层明度均由照片估算。轮圈外观修改不改变物理轮径、轮胎接地或制动参数。

NSX-R 盘径沿用前 298、后 303 毫米。厚度参考[同代美规 2005 Acura NSX](https://www.caranddriver.com/acura/nsx/specs/2005/acura_nsx_acura-nsx_2005) 的 1.1 和 0.9 英寸，按前 28、后 23 毫米建模。[TAROX 1996–2005 NSX 3.2 后盘](https://www.tarox.co.uk/product/rear-tarox-brake-discs-honda-nsx-bespoke/)为 302 × 23 毫米，可交叉核对后盘厚度。与模型盘径相差 1 毫米。日规 Type R 专用厚度仍待确认。

`node wheel-check.cjs --spokes 36 37 38` 逐轮测量轮辐、徽章与卡钳间隙。`node wheel-check.cjs --distant` 检查简化轮圈的开口与内存占用。`node wheel-check.cjs --alloy-gl` 检查材质响应。`node wheel-check.cjs --japan-wheels` 输出三车型独立照明对照图。
