# 高精度轮组的依据和范围

## 有厂商公开尺寸的轮组

按下列厂商规格，Valkyrie 和 Jesko Absolut 前轮都采用 9.5 英寸安装宽度的 20 英寸轮圈。后轮均为 325/30 R21 轮胎，轮圈安装宽度分别为 11.5 和 12.5 英寸。两款车均标注 Michelin Pilot Sport Cup 2，Nevera 标注 Pilot Sport 4S。胎纹和胎壁轮廓由程序生成，未对照厂商胎模测量。

- [Porsche 911 GT3 RS 首发资料](https://newsroom.porsche.com/en/2022/products/porsche-911-gt3-rs-world-premiere-29177.html)列出前 275/35 R20 和后 335/30 R21，采用中央锁止。参考[车型页](https://www.porsche.com/international/models/911/911-gt3-rs/911-gt3-rs/)中红色轮圈、黄色卡钳的展示车，选用 PCCB 的前 410 毫米、后 390 毫米盘径。近景和远景胎冠按轮胎标称尺寸计算，无载半径分别为 350.25 和 367.2 毫米。PDK 齿比计算沿用 353 毫米等效滚动半径。
- [Koenigsegg Jesko Absolut 技术参数](https://www.koenigsegg.com/technical-specifications-jesko-absolut)给出前 265/35 R20 和后 325/30 R21，中央锁止、前六后四活塞。程序采用厂商公布的前 410 × 38 毫米、后 395 × 32 毫米通风盘。
- [Aston Martin Valkyrie](https://www.astonmartin.com/en/models/valkyrie)采用前 265/35 ZR20、后 325/30 ZR21，CCM-R 通风盘直径分别为 420 和 385 毫米，前后均为六活塞卡钳。轮圈参考官网所列七辐哑黑镁合金选装样式，配黑色卡钳。
- [保时捷 Taycan Turbo GT](https://newsroom.porsche.com/en_AU/2024/products/porsche-taycan-turbo-gt-product-highlights-37958.html)配 21 英寸轮圈，前 9.5J 配 265/35 ZR21 XL、后 11.5J 配 305/30 ZR21 XL，PCCB 碳陶盘前 420 × 40、后 410 × 32 毫米，前十后四活塞。五组细 Y 辐、黑色五螺栓、银色轮心盖和盾徽比例参考[原厂车轮近景](https://newsroom.porsche.com/.imaging/mte/porsche-templating-theme/image_1080x624/dam/AU_local/2024/Products/Taycan-Turbo-GT---Product-Highlights---NOV-2024/DSC05649-Edit-169.jpg/jcr:content/DSC05649-Edit%20169.jpg)。轮辐截面、银色切削面宽度与盾徽尺寸为估算。图中为黑色卡钳，程序选用产品资料注明的胜利金色，外桥配黑色字样。
- [Rimac Nevera](https://www.rimac-automobili.com/nevera/)前 275/35 R20、后 315/35 R20，前后均为 390 毫米制动盘和六活塞卡钳。按[厂家侧面照](https://cloudfront.rimac-automobili.com/wp-content/uploads/2021/05/31101409/intro_slider_08_optimised-1600x900.jpg)设计五组弯曲主辐，各有两根细支撑在外缘形成不对称开口。轮辐角度、截面、盾形轮心、古铜色和卡钳漆色为目测估计。`node wheel-check.cjs --spokes 32` 核对每轮十根主辐、外侧二十处支撑和盾形轮心上的字母。
- [Pagani Huayra BC](https://www.pagani.com/huayra-bc/)公路版前 20 英寸、后 21 英寸锻造轮圈。前后制动盘均为 380 × 34 毫米，卡钳前六后四活塞。[米其林 Huayra BC 适配表](https://www.michelin.co.uk/auto/manufacturers/pagani/huayra/huayra-bc)列出前 255/30 R20 92(Y)、后 355/25 R21 107(Y)，对应名义半径 330.5 毫米和 355.45 毫米。外观采用 Pagani 列出的 P Zero Corsa，速度和负载标记依据适配表，未核实原厂倍耐力轮胎的认证标记。
- Huayra BC 的[原厂侧照](https://www.pagani.com/app/uploads/2016/11/PAC0943_Go_Aperta-1-1980x1442.jpg)显示七组平行双辐、银色外缘、深色轮心与红色卡钳。程序按照片比例估算每组辐条中心间隔约 24 毫米，采用内凹银色肩座和深色六角锁。厂商没有在此页给出辐条截面和锁止部件尺寸。`node wheel-check.cjs --spokes 30` 在三处半径检测镜面切削带及双辐间的开口。

## 公开汇总资料

[倍耐力 Taycan 原厂配胎说明](https://press.pirelli.com/pirelli-expands-elect-range-with-two-new-p-zero-tyres-for-the-porsche-taycan/)给出 265/35ZR21 和 305/30ZR21 两个尺寸，并说明 Trofeo RS 的外侧胎肩开槽较少。程序为 Taycan Turbo GT 绘制了每圈 48 条内侧斜沟与 24 条较短的外侧切槽，三条纵向主沟向车身内侧偏移。沟数、位置、4.5 毫米初始深度和外肩宽度均为程序估算。

[保时捷纽北计时测试](https://newsroom.porsche.com/en_AU/2022/products/porsche-911-gt3-rs-dream-lap-nuerburgring-nordschleife-30030.html)为 GT3 RS 选用 Michelin Pilot Sport Cup 2 R。[媒体试车](https://www.caranddriver.com/porsche/911-gt3-gt3-rs-2023)给出 102Y 和 109Y 规格。程序按三条主沟、4.5 毫米深度、较宽外肩和较短的外侧切槽绘制，纹路尺寸为估算。另据[GT3 RS 发布说明](https://newsroom.porsche.com/en_AU/2022/products/porsche-911-gt3-rs-world-premiere-29440.html)对比普通 GT3 的数据，普通 GT3 前铁盘厚度为 34 毫米。

[2024 Nissan GT-R NISMO 公路版](https://www.caranddriver.com/nissan/gt-r/specs/2024/nissan_gt-r_nissan-gt-r-nismo_2024/440976)配黑色九辐 RAYS 锻造轮圈，前 20 × 10、后 20 × 10.5 英寸。轮辐凹度和两侧凸棱的截面为估算。前后制动盘直径取 410、390 毫米。

[住友橡胶 2020 款 GT-R 配胎说明](https://www.srigroup.co.jp/english/newsrelease/2019/sri/2019_065.html)确认 NISMO 使用邓禄普 SP SPORT MAXX GT600 DSST CTT 防爆胎，前 255/40 ZRF20 101Y、后 285/35 ZRF20 104Y，并注明 NISMO 采用专用前胎纹路。前轮按 NISMO 图片估算三条纵沟、宽外肩和每圈 32 条外肩切槽，后轮参照同页普通 GT-R 胎纹估算四条纵沟和 52 条外肩切槽。实际后轮胎纹及后续年款差异尚未核实。

标识为 ZRF 的轮胎在胎侧使用较小的形变系数，失压时的附加鼓包取普通胎的 58%，附加折痕约为普通胎的 34%。向胎冠平滑恢复普通系数，胎面的横向偏移、滚动半径和离地高度仍由物理状态控制。系数用于模拟增强胎壁的外观，未按真实轮胎压力试验校准。

[Lamborghini Revuelto 原厂规格](https://www.lamborghini.com/en-en/models/revuelto-models/revuelto)列出前后轮距分别为 1720 和 1701 毫米，CCB Plus 碳陶盘前 410 × 38、后 390 × 32 毫米，铝制固定卡钳采用前十后四活塞。按标准配置采用普利司通 Potenza Sport RFT，前 265/35 ZRF20 (99Y) XL、后 345/30 ZRF21 (111Y) XL。轮圈安装宽度前 9.5、后 12 英寸。胎纹参考[普利司通系列展示图](https://www.bridgestonetire.com/content/dam/bridgestone/consumer/bst/tires/models/potenza-sport/PotenzaSport_60_Hr.jpg)，四道主沟由内向外的沟底宽度约为 8、9、9、7.5 毫米。每圈 60 条外肩长槽之间穿插 60 条折角短槽，中央三条胎肋上带有短细槽。照片未注明配套车型，沟宽与槽数均为估算。Huayra BC 根据厂商列举的两种配胎选用倍耐力 P Zero Corsa。

Revuelto 的轮辐参考厂商[侧面图](https://www.lamborghini.com/sites/it-en/files/DAM/lamborghini/face_react/history/masterpieces/2025/04_11/masterpiece_2023_revuelto.png)和[车头三分之四视图](https://www.lamborghini.com/sites/it-en/files/DAM/lamborghini/0_facelift_2025/model_details_new/revuelto_2/27_03_2026/Revuelto_02-Exterior-H_Chapter-Main_Still-B_Config-Alt-A-last-optim.jpg)。深色五根主辐约在半径 148 毫米处分叉，轮缘形成十处支承，两侧设凸棱。分叉半径、棱高和浅色卡钳均为视觉估计。

这款外观的黑色轮心使用金色盾框和简化的牛形剪影，紧固件用深色表面。前轮卡钳外侧的浅色弧面带有手写体深色铭文，后轮沿用相同风格。盾标大小、铸件弧度和字形根据照片估算。字面距离铸件 0.22 毫米，以免在渲染时闪烁。

[2024 Porsche 911 GT3 Touring 配置](https://www.caranddriver.com/porsche/911-gt3-gt3-rs/specs/2024/porsche_911-gt3-gt3-rs_porsche-gt3-touring_2024)列出 20 × 9.5 英寸与 21 × 12 英寸锻造铝合金轮圈。[保时捷澳洲 992.1 GT3 技术说明](https://newsroom.porsche.com/en_AU/2021/products/porsche-911-gt3-product-highlights-25719.html)确认前 255/35 ZR20、后 315/30 ZR21，红色卡钳前六后四活塞，前 408、后 380 毫米制动盘，前盘使用锥形凹孔。程序对后盘也沿用锥形凹孔。轮辐分叉位置、锁帽尺寸、制动盘凹孔的位置与 2.8 毫米深度均为程序估算。米其林 Cup 2 配胎选型未核实到特定车架号。

Touring 的车宽取 1852 毫米，前后轮距分别为 1601、1553 毫米。轮缘单侧宽度估计为 10 毫米。按零外倾计算，单侧轮缘超过车身标称宽度的量为前 5.15、后 12.9 毫米。轮胎宽度按名义断面计算，后轮单侧超出 8 毫米。这些差值反映模型的简化，实际车辆的翼子板间隙仍待实测。

[Mercedes-AMG ONE](https://en.wikipedia.org/wiki/Mercedes-AMG_ONE)前 285/35 ZR19、后 335/30 ZR20，中央锁止，前 398 × 38 毫米和后 380 × 34 毫米制动盘。每只轮圈用十片渐宽曲面模拟深色导流片，每片厚度暂取 2.4 毫米。片根藏在轮辐后面，表面带编织纹理并随轮缘受损而形变。曲率与材质均为视觉估算，未计算导流片的空气阻力。ONE 和 Nevera 的轮距均按车宽减去胎宽及两侧各 25 毫米的余量估算。

[法拉利技术规格](https://www.ferrari.com/en-EN/auto/laferrari)列出的 LaFerrari 前胎 265/30 R19、后胎 345/30 R20，制动盘直径及厚度为前 398 × 36、后 380 × 34 毫米。采用[车型资料](https://en.wikipedia.org/wiki/LaFerrari)中标注的 Pirelli P Zero Corsa。具体胎模和盘帽形状仍为程序估算。[McLaren F1](https://en.wikipedia.org/wiki/McLaren_F1)采用前 235/45 ZR17、后 315/45 ZR17，制动盘直径前 332、后 305 毫米。两车轮距沿用车宽、胎宽和两侧余量估算。

[米其林的 Chiron 尺寸表](https://www.michelin.co.uk/auto/manufacturers/bugatti/chiron/chiron-super-sport)给出 285/30 R20 99(Y) 和 355/25 R21 107(Y)。[《Car and Driver》试车规格](https://www.caranddriver.com/bugatti/chiron)标注 Michelin Pilot Sport Cup 2，前后均有 BG2 标志。按标称扁平比和轮圈直径计算未受载半径，前轮取 339.5 毫米，后轮取 355.45 毫米。专项脚本核对轮组输入和胎冠网格半径。胎纹仍采用程序绘制的 Cup 2 通用曲线，外肩切槽为每圈 44 条。

[布加迪 2021 年 6 月发布稿](https://newsroom.bugatti.com/press-releases/the-bugatti-chiron-super-sport-the-quintessence-of-luxury-and-speed)列出 Chiron Super Sport 专用的五组 Y 形铝合金轮辐和可选切削工艺。模型采用发布稿风洞侧照的黑底银边样式，宽主辐旁有一根在中段弯向轮心的细支辐。五组共十条切削面，以及轮心的银色字样均用网格绘制。支辐折点、辐条宽度和切削面厚度为照片估算。

LaFerrari 的轮圈参考 [Gooding 2015 款拍卖图录](https://www.goodingco.com/lot/2015-ferrari-laferrari/)黄色车的侧面和轮心近照。五根石墨色整辐沿半径逐渐收窄，端部接入轮圈，中央锁环、中心盖与卡钳选深色。辐条断面与前后内凹量、锁环齿数、周边十颗紧固件的直径和间距均为目测估计。远景网格保留五辐轮廓。

[Porsche 918 Spyder](https://www.stuttcars.com/porsche-918-spyder/)前 265/35 R20、后 325/30 R21，轮圈安装宽度为前 9.5、后 12.5 英寸，与 Weissach 套件相同。`node wheel-check.cjs --road-channels` 量取胎圈座之间的距离，前轮为 241.3 毫米，后轮为 317.5 毫米。采用银色分叉轮辐及亮绿色卡钳。[保时捷 918 Spyder 原厂新闻册](https://web.archive.org/web/20190721105445id_/https://presse.porsche.de/presskits_until_2015/products/2013/spyder/text/presskit/918_Spyder_Fahrvorstellung_EN6_hp.pdf)第 37–38 页列明前后轮距分别为 1664 和 1612 毫米，碳陶瓷制动盘前 410 × 36、后 390 × 32 毫米。Huayra BC 的轮距仍为估算。

米其林英国站适配表为[Valkyrie](https://www.michelin.co.uk/auto/manufacturers/aston-martin/valkyrie/valkyrie)和[Jesko](https://www.michelin.co.uk/auto/manufacturers/koenigsegg/jesko/jesko)列出前 99(Y)、后 108(Y)，同尺寸的[918 Spyder](https://www.michelin.co.uk/auto/manufacturers/porsche/918-spyder/918-spyder)则为前 95(Y)、后 104(Y)。[LaFerrari](https://www.michelin.co.uk/auto/manufacturers/ferrari/laferrari/laferrari)采用表中前 265/30 R19 93(Y) 和后 345/30 R20 106(Y) 的组合。游戏将高速标记排为 ZR 和带括号的使用说明，例如 `ZR20 (99Y)`。Jesko 的适配页面没有单列 Absolut，LaFerrari 采用的倍耐力轮胎未核实原厂认证印记。

## 专属轮辐与拉力轮圈

Valkyrie 的七辐带双侧加强筋，458 Italia 的五角星轮辐带一条浅脊。两车后轮中心的凹入量均较前轮大。NSX-R 使用白色七辐和轮心减重凹点，GR Supra 使用不等角双臂和银色切面。凹入量、表面切削形状、开孔及轮辐宽度均为程序估算。

GR Supra 3.0 自动挡采用前 348 × 36、后 345 × 24 mm 通风盘。该车、Model S Plaid 和 IONIQ 5 N 的制动盘尺寸及跨市场适用范围见[制动盘规格](brake-hardware-notes.md)。

根据[法拉利官网](https://www.ferrari.com/en-EN/auto/458-italia)和 [Car and Driver 的 458 配置表](https://www.caranddriver.com/ferrari/458/specs)，458 Italia 轮圈安装宽度前 8.5 英寸、后 10.5 英寸，轮胎分别为 235/35 ZR20、295/35 ZR20。

[McLaren F1 技术规格](https://www.supercars.net/blog/mclaren-f1/)给出前 9、后 11.5 英寸宽的 17 英寸轮圈，前胎 P235/45 ZR17、后胎 P315/45 ZR17。按 Gooding 的[底盘 029 图录](https://www.goodingco.com/lot/1995-mclaren-f1-1/)前轮近照绘制 Goodyear 和 Eagle F1 胎侧字样及肩部交替横槽，后轮照片可见五道纵沟和中央肋条短切槽。前轮内侧花纹参照后胎比例推算。沟底宽 7、6、6、5.5、4.5 毫米，沟深 7 毫米，每周 52 组切槽和卡钳、中锁颜色均为目测估算。

McLaren F1 的轮圈曲面参照 Gooding 图录中 1995 年[底盘 031](https://www.goodingco.com/lot/1995-mclaren-f1-2/)和[底盘 062](https://www.goodingco.com/lot/1995-mclaren-f1/)的两侧照片。五个辐条的中槽从轮心向外加深，在距轴心约 158–190 毫米处开孔，轮毂采用金属六角中锁和内嵌黑盖。开孔尺寸、辐条横截面和后轮凹面深度依照片估计。图录确认使用四轮钻孔通风制动盘。照片仅用于比对，游戏不读取这些图片。

底盘 029 的前轮照片显示外侧卡钳是一块浅金色弧面，带红色 Brembo 字样。近景轮组以倒角弧段和程序生成的字形重建，字形与卡钳共用材质和网格。后轮沿用前轮比例。字号、颜色、铸件剖面和字形偏移量是视觉估算。`node wheel-check.cjs --vanes-all` 逐顶点核对铭字正面朝向和铸件表面之间的距离。

458 Italia 按[米其林 2014 年款配套表](https://www.michelin.co.uk/auto/manufacturers/ferrari/458/458-italia/2014/4.5-v8-570)中一组载荷与速度等级选用倍耐力 P ZERO，[前胎](https://www.pirelli.com/tyres/en-gb/car/catalogue/product/p-zero/235_35-r20)为 (88Y)，[后胎](https://www.pirelli.com/tyres/en-gb/car/catalogue/product/p-zero/295_35-r20)为 (105Y) XL F。三条纵沟及 54 条外肩切槽沿用程序生成的 P ZERO 花纹，未核实具体车辆的出厂胎模。

[本田 2002 年 NSX-R 发布资料](https://global.honda/jp/news/2002/4020523-nsx.html)指定 Bridgestone Potenza RE070。[本田日本规格表](https://www.honda.co.jp/auto-archive/nsx/2005/grade-data/index.html)列出前 215/40 R17 83Y、后 255/40 R17 94Y，前后轮距 1510 和 1540 毫米。轮圈安装宽度暂用[同代 2005 Acura NSX](https://www.caranddriver.com/acura/nsx/specs/2005/acura_nsx_acura-nsx_2005)的前 7 英寸、后 9 英寸。

[本田 NSX-R 技术手册第 7 页](https://www.honda.co.jp/factbook/auto/nsx-r/200205/NSX-R-200205.pdf#page=7)展示 BBS 锻造铝合金轮圈和非对称 RE070 胎面。程序根据照片布置三条宽主沟，内侧胎块密集，外侧每圈有 24 组交错切槽。主沟宽 9 毫米、深 7 毫米和切槽数量均为估算。手册说明制动盘正反面共有 12 条斜槽，两面的相位差为 30°。模型每面六条，槽深 1.6 毫米、倒角深 0.6 毫米和斜角为估算。专项脚本对正反面分别取样，核对开槽与未开槽的角度、深度及倒角。

NSX-R 的前 298 × 35 毫米、后 303 × 29 毫米制动盘和前六后四活塞卡钳为当前模型的估算配置。上述本田手册未载明这些数值。

拉力车按不同外形分开建模。GR Yaris Rally1 的细密轮辐参考 [OZ Superturismo TGR-WRT](https://www.ozracing.com/alloy-wheels/oz-racing/sport/Superturismo-TGR-WRT) 的多辐形式。Delta Integrale 的白色平盘和两组红色短条参考 [OZ Rally Racing](https://www.ozracing.com/alloy-wheels/oz-racing/sport/rally-racing) 的历史设计。Impreza WRC 采用带纵筋的金色轮辐，Quattro S1 使用成对倾斜的轮辐和外圈紧固件。这些设计没有核对具体赛事和底盘编号。OZ 页面列出的是现代产品，未用于推断拉力赛车的安装尺寸。

[丰田 2024 款 GR Yaris Rally1 资料](https://toyotagazooracing.com/wrc/cars/2024/)介绍铺装路面使用 18 英寸轮胎和 370 毫米制动盘。游戏选用[倍耐力 P Zero RA](https://www.pirelli.com/tyres/en-ww/motorsport/car/rally/products/p-zero-ra)铺装胎，未核实特定分站的配方。该系列标称 235/40 R18，厂商给出的实际断面宽度为 225 毫米，外径 650 毫米，胎面宽度 210 毫米。模型将胎面边缘设在胎冠下降 1 毫米的位置，保留此前估算的 1,590 毫米轮距。[产品展示图](https://tyre24.pirelli.com/motorsport/assets/motorsport/products/pirelli-motorsport-car-rally-catalogo-PZeroRA.png)显示两道主沟和四排长短不等的横槽。沟深 5.3 毫米、沟底宽 5.5 毫米、每排 56 组切槽均为视觉估计，主沟位置按图片透视推算。

## 轮毂紧固件

以下孔距（PCD，单位毫米）参考 Wheel Fitment 与 BONOSS 的车系数据。性能版、特殊年份和地区差异尚未逐项核实。螺栓头和螺母有不同的端面与倒角，未注明的六角对边、露出长度及垫圈均为估算。未列出的非中锁轮组保持 102 毫米估算孔距。`node wheel-check.cjs --heat` 同时检查各轮紧固件的中心、六角形、平面法线、座圈及着色器阴影位置。

六角螺栓的顶面压出一圈斜肩，中心相对外缘下凹 0.8 毫米。开口螺母增加了内倒角，螺柱顶面内缩 1.35 毫米。以上尺寸用于区分两种紧固件的近景高光，并非紧固件测绘数据。

|车系|孔数与孔距|紧固件|
|---|---|---|
|[Chiron](https://www.wheelfitment.eu/car/bugatti/chiron/chiron%20%282015%20-%20%29/)|5 × 130|M14 螺栓|
|[458 Italia](https://www.wheelfitment.eu/car/ferrari/458%20italia/458%20italia%20%282010%20-%20%29/)|5 × 114.3|M14 螺栓|
|GT-R [前轴](https://www.wheelfitment.eu/car/nissan/gt-r%20vooras/gt-r%20vooras%20%282008%20-%20%29/)及[后轴](https://www.wheelfitment.eu/car/nissan/gt-r%20achteras/gt-r%20achteras%20%282008%20-%20%29/)|5 × 114.3|M12 螺母|
|[GR Supra](https://www.wheelfitment.eu/car/toyota/supra/supra%20mk5%20%282019%20-%20%29/)|5 × 112|M14 螺栓|
|[NSX](https://www.wheelfitment.eu/car/honda/nsx/nsx%20%281990%20-%202005%29/)|5 × 114.3|M12 螺母|
|[MX-5](https://www.wheelfitment.eu/car/mazda/mx-5/mx-5%20%282015%20-%20%29/)|4 × 100|M12 螺母|
|[M3 G80](https://www.bonoss.com/best-g80-m3-wheel-spacers-guide-chz601.html)|5 × 112|M14 × 1.25 螺栓|
|[RS 6 C8](https://www.wheelfitment.eu/car/audi/rs6/rs6%20c8%20%282019%20-%20%29/)|5 × 112|M14 螺栓|
|[CT5-V](https://www.wheelfitment.eu/car/cadillac/ct5-v/ct5-v%20%282020%20-%20%29/)|5 × 120|M14 螺母|
|[SU7 Ultra](https://www.bonoss.com/bonoss-xiaomi-su7-ultra-wheel-spacers-chz512.html)|5 × 114.3|M14 × 1.5 螺母|
|[Taycan](https://www.wheelfitment.eu/car/porsche/taycan/taycan%20%282020%20-%20%29/)|5 × 130|M14 螺栓|
|[Model S](https://www.wheelfitment.eu/car/tesla/model%20s/model%20s%20%282012%20-%20%29/)|5 × 120|M14 螺母|
|[IONIQ 5](https://www.wheelfitment.eu/car/hyundai/ioniq%205/ioniq%205%20%282021%20-%20%29/)|5 × 114.3|M12 螺母|
|Urus [前轴](https://www.wheelfitment.eu/car/lamborghini/urus%20vooras/urus%20vooras%20%282018%20-%20%29/)及[后轴](https://www.wheelfitment.eu/car/lamborghini/urus%20achteras/urus%20achteras%20%282018%20-%20%29/)|5 × 130|M14 螺栓|
|[Cayenne](https://www.wheelfitment.eu/car/porsche/cayenne/cayenne%20%282010%20-%20%29/)|5 × 130|M14 螺栓|
|[Range Rover Sport L461](https://www.bonoss.com/2025-range-rover-sport-spacer-size-chz407.html)，用于推算 SV|5 × 120|M14 × 1.5 螺栓|
|[Civic Type R FL5](https://www.bonoss.com/honda-civic-type-r-lug-nut-size-chart-chz407.html)|5 × 120|M14 × 1.5 螺母，对边 22 毫米|
|[Golf 8 GTI](https://www.wheelfitment.eu/car/volkswagen/golf%208%20gti/golf%208%20gti%20%282020%20-%20%29/)|5 × 112|M14 螺栓|
|[MINI Cooper S](https://www.wheelfitment.eu/car/mini/cooper%20s/cooper%20s%20%282014%20-%20%29/)|5 × 112|M14 螺栓|
|[Jazz](https://www.wheelfitment.eu/car/honda/jazz/jazz%20%282015%20-%20%29/)，用于推算 Fit 的孔距和 56.1 毫米轮毂定位孔|4 × 100|M12 螺母|
|[Corolla 北美版](https://www.wheelfitment.eu/car/toyota/corolla%20us/corolla%20us%20%282019%20-%20%29/)|5 × 100|M12 × 1.5 螺母|

## 现代方程式轮组

在 `work` 目录运行 `node wheel-check.cjs --formula`，无需浏览器。离线装配十二个轮位，检测现代轮盖紧固件的端面和凹槽、干湿胎反复切换、正反转的模糊参数、字形覆盖表及卸载回收。胎冠检查将原始旋转体与紧凑网格的每个顶点和索引分别比较，另计法线长度和纹理坐标最大误差。十二条干胎合计节约 261,000 字节，换上雨胎后合计节约 1,096,200 字节。两组数据对应不同的换胎状态。此模式不验证 WebGL 着色器和画面。

三辆方程式赛车十二个轮位的干湿配方凸字保留 29112 个三角面，合并同一字形中法线一致的重复顶点，并省去未使用的纹理坐标。专项脚本测得位置、法线和索引缓冲合计 793584 字节，原先展开的位置、法线和纹理坐标合计 2794752 字节。

W11、RB19 和 SF-24 轮内使用随悬架转向的固定导风罩，轮心和轴承环随轮轴转动。罩体距轮辋内壁的标称径向余量为 5 毫米，周向设置十二个深 13 毫米的开口，均为拟合已有轮组的视觉设计，未核实车队零件图，也未参与气流或刹车温度计算。专项脚本沿轴向交替探测各开口及支撑片。

[Brembo 的 F1 技术介绍](https://www.brembo.com/en/motorsport/formula1)说明各车队会分别定制卡钳散热和刚度。三款方程式车在程序中采用两侧各三个活塞凸台、四条跨盘窄桥、弧形碳摩擦片、金属背板和两侧各四条弧形散热片。该方案按现有盘径设计，未核实各车队的实际卡钳外形和尺寸。专项脚本从盘的内外两侧测量六个凸台，并沿径向测量四条窄桥和中央的开口。

W11 的开放式分叉轮辐采用带倒角的变截面，RB19 和 SF-24 使用带编织压纹的轮盖。三车的中锁螺母采用连续十二齿曲面和倒角内孔，细节依据常见赛车轮组结构估算。

RB19 和 SF-24 的碳纤维轮盖每侧使用十二颗带内六角凹槽和倒角的紧固件，孔底比端面低 1.2 毫米，尺寸和数量按外观估算。紧固件合并至原有轮圈和底座网格。轮盖的碳纤维颜色与法线细节根据半径和曝光期间的轮轴转角同时衰减。

同车四个轮盖共用一张程序生成的 128 × 128 RGBA 颜色和压纹贴图，基础层像素由 256 KiB 降至 64 KiB。各轮位仍保留独立材质和车损、雨水、积灰参数。

前后胎面宽均按[倍耐力的 18 英寸轮胎技术说明](https://press.pirelli.com/a-look-into-the-future-of-formula-1-with-new-18-inch-tyres-for-2022-cars/)中的 305 和 405 毫米设置。该说明确认换代时胎面宽度保持不变。胎面宽定位在胎冠下降 2 毫米的位置，向外过渡到胎肩和胎壁。轮胎全宽另行输入，物理轮距以车宽减去对应轮胎全宽估算。

|车型|轮圈标称直径|前后胎唇安装宽（毫米）|轮圈外唇直径（毫米）|前后轮胎全宽估算（毫米）|干胎外径（毫米）|
|---|---|---|---|---|---|
|W11|13 英寸|348.0、429.3|358|378、462|670|
|RB19、SF-24|18 英寸|335.3、429.3|490.6|360、455|720|

制动盘参照 Brembo 的[方程式通风孔演变](https://www.brembo.com/en/motorsport/formula1/ventilation-holes)、[不同年代盘径](https://www.brembo.com/en/news-archive/20-years-f1-brake-discs)和[前后制动盘配置](https://www.brembo.com/en/motorsport/formula1)。W11 选择 278 × 32 毫米前盘和 266 × 28 毫米后盘，前盘采用高散热方案的七排 1470 孔，每孔直径 2.5 毫米。RB19 和 SF-24 采用 328 × 32 和 280 × 32 毫米碳盘，前盘 1050 孔，后盘 900 孔，直径 3 毫米。W11 后盘暂按 900 孔估算。以上是相应年代的代表性规格，未按车队或分站确认。轮盖内的孔口用着色器按轮轴方向和周向位置绘制，远处淡出，无实体孔壁。

[FIA 2020 技术规则第 12.4 条](https://www.fia.com/sites/default/files/2020_formula_1_technical_regulations_-_iss_5_-_2020-06-19_1.pdf)限定前轮总宽 370 至 385 毫米、后轮 455 至 470 毫米。W11 取该范围内的估算值，外径取干胎规定上限 670 毫米。倍耐力上述资料回顾旧款轮胎时写的是 660 毫米，未指明 W11 实车。W11 的轮缘厚度取规则标称 9 毫米。

[FIA 2023 技术规则](https://www.fia.com/sites/default/files/fia_2023_formula_1_technical_regulations_-_issue_7_-_2023-08-31.pdf)和 [FIA 2024 技术规则](https://www.fia.com/sites/default/files/fia_2024_formula_1_technical_regulations_-_issue_8_-_2024-10-17.pdf)第 10.7.2 条给出表内 RB19、SF-24 的轮圈安装宽和外唇直径。轮缘厚度取估算值 8.5 毫米。外径 720 毫米取自倍耐力。外侧胎壁的模压环线、标记、轮盖及 W11 的气门嘴位置均按外观效果布置，未通过厂商实测核准。

## 经典赛车与 GT3

Porsche 917 K、Ford GT40 Mk II 和 Ferrari 330 P4 的可视制动盘与制动热模型都读取 `brakes.js` 中的 `classicDiscs`。盘径和厚度是程序估计值，`node wheel-check.cjs --vanes-all` 核对各车前后轴的模型尺寸。

McLaren MP4/4、Lotus Type 79 和 Mazda 787B 的轮组与热模型共用 `brakes.js` 中的 `historicDiscs`。盘径和厚度均为估计值，前后轴分别采用 275 × 25 与 265 × 24、265 × 24 与 255 × 23、355 × 36 与 345 × 32 毫米。

[992 代 911 GT3 R 技术资料](https://newsroom.porsche.com/en/2022/motorsports/porsche-911-gt3-r-generation-992-customer-racing-car-premiere-29201.html)给出 18 英寸单片合金轮圈，前 12.5J 配 30/68-18、后 13.5J 配 31/71-18，制动盘前 390 × 35.7、后 370 × 32.1 毫米。卡钳前六后四活塞。轮距按估算值固定为前 1679 和后 1669 毫米。按官方前后轴处车宽 2039 和 2050 毫米、零外倾、单边轮缘 10 毫米计算，前后轮缘各留 11.25 和 9.05 毫米余量。

GT3 和部分耐力赛车共用程序生成的十二齿中锁螺母。螺母内孔有倒角、空心轮轴和横向销钉。齿形与销钉位置为估算，左右颜色用于区分安装侧。

方程式、GT3 和耐力赛车的彩色中锁复用原有网格，依据轴向深度估算环槽遮光和积灰。端面叠加近距离可见的圆周加工纹和一颗直径约 2.36 毫米的黄色装配漆点。漆点在高速转动时淡出。漆点大小与涂色均为程序设计。

经典车的轮圈宽度与轮胎总宽度分别建模，胎唇位置由轮圈宽度决定。三款车的轮胎总宽、外径、轮距、盘径和轮柄细节仍属估算。气门嘴由橡胶座、六角螺母、阀杆和阀帽组成，配重块的数量与位置仅为视觉示例。

`forgedWheel` 的阀帽采用五排错位菱形滚花，每排十六个凸点，高约 0.4 毫米。每个凸点有四个独立反光面。`node wheel-check.cjs --heat` 逐轮核对凸点数量和朝向。滚花规格属于视觉估算。气门嘴、配重块和胶条使用轮圈材质与每顶点一字节的零件编号，随轮圈一起发生侧向跳动、积尘和甩水。配重块暂设为前轮两片、后轮三片，尺寸与位置为估算。

W11、RB19 和 SF-24 的轮缘亮边及 W11 的气门嘴与轮圈共用损伤、泥土和积水参数。制动挡板固定在转向节上，使用独立于轮圈损伤的材质。

- [1967 年 Ferrari 330 P4](https://supercarnostalgia.com/blog/ferrari-330-p4-and-330-p3/4) 采用 15 英寸 Campagnolo 铸镁轮圈。资料原文写前 10.15 英寸、后 12.15 英寸，使用 Firestone 轮胎和四轮外置通风盘。程序按该文数值设置胎唇，使用带加强筋的金色铸造轮辐和三翼锁帽。五辐造型尚未核实到特定车架号。
- [1966 年 Ford GT40 Mk II](https://supercarnostalgia.com/blog/ford-gt40-mk2-66) 配备前 8 × 15、后 12 × 15 英寸的 Halibrand 中锁轮圈和 Goodyear 轮胎。八辐的具体曲面为近似值。
- [早期 Porsche 917](https://supercarnostalgia.com/blog/porsche-917) 配备 15 英寸五辐中锁镁合金轮圈，首批前宽 9 英寸、后宽 12 英寸。资料记载随后加宽轮组。917 K 当前使用的前宽 9.5 英寸和后宽 14 英寸为估算。

GT3 编号 15 至 22 采用统一的 18 英寸中心锁止赛车轮圈。轮组和制动热模型共同读取 `brakes.js` 的 `gtDiscs`，前后盘径为 332 至 390 毫米。`node wheel-check.cjs --vanes-all` 逐轴核对可见制动盘半径、厚度与热模型尺寸。BMW M4 GT3 的官方车型页确认前 12.5 × 18 英寸、后 13 × 18 英寸轮圈，参见 [BMW M Motorsport](https://www.bmw-m.com/en/fastlane/motorsport/race-cars/bmw-m4-gt3.html)。其余车型如果没有单独说明，胎宽、直径、轮宽、盘径、盘厚、卡钳配色和轮辐数量均为近似值。

[NISMO GT-R GT3 2018 年款技术资料第 12 页](https://www.nismo.co.jp/en/products/customerracing/pdf/nissan_gtr_nismo_gt3_2018-spec_en.pdf#page=12)给出前后 330/710-18 轮胎、13J × 18 轮圈，轮距前 1690、后 1700 毫米，轴距 2817 毫米，卡钳前六后四活塞。此车在 `wheelFitment.js` 里用第四项指定轮距。车宽 2036 毫米，轮缘每侧按 10 毫米估算。按零外倾计算，轮缘单侧超出车宽前 2.1 毫米，后 7.1 毫米。轮胎名义外缘均在车宽以内。

GT3 胎面使用无沟光头胎纹理，保留细小颗粒、擦痕和肩部暗带。每轮从物理状态读取磨耗、积水、制动温度与效率。制动盘读取 `brakeSystem` 的六种材质分类，统一控制颜色、金属度、车削痕迹及颗粒强度。铸铁盘升温出现蓝紫氧化色，碳盘及碳陶盘省略该变化。高温发光集中在摩擦带中外圈。此处颜色、纹理和亮度为估算，未计算盘内热扩散。制动衰退由 `brakeCapacity` 的系统参数计算。

GT3 轮胎的标称截面宽度及外径由 `wheelFitment.js` 设置。原型赛车中，[Toyota Gazoo Racing 的 GR010 规格页](https://toyotagazooracing.com/wec/cars/2024/)公布前轮 12.5 × 18 英寸轮圈、29/71-18 胎，后轮 14 × 18 英寸轮圈、34/71-18 胎。程序据此使用 290 和 340 毫米截面以及 710 毫米标称直径。R18 与 787B 的胎宽和制动尺寸为近似估算。

参考 [FIA LMDh 技术规则](https://www.fia.com/system/files/documents/lmdh_technical_regulations_2026.10.19_-_blackline.pdf)和 [FIA 2027 LMH 技术规则](https://www.fia.com/system/files/documents/2027_lmh_technical_regs_2026.10.19_published_2026.10.19_clean_version.pdf)第 11、12 条，963 与 499P 暂按与 GR010 相同的轮胎规格和轮圈宽度上限建模。无尾翼版 9X8 按 2023 年前认证四驱车型允许的前后等宽配置选择 31/71-18 胎和 13 英寸宽轮圈。轮圈宽度是依据规则上限估算，尚未取得这三款车的实车测量值。程序以 381 毫米盘径、单卡钳六活塞、整轮外径 28 英寸为上限。963 的八对分叉轮辐、中部内凹和减重凹点为设计推测。

GR010 与 M4 GT3 的轮圈安装宽度独立控制两侧胎唇，胎壁向胎肩逐渐收窄。胎壁中部取标称宽度，过渡形状为近似值。此处仅调整视觉剖面，物理轮距和胎宽保持不变。

## 媒体测试车

按《Car and Driver》配置表中匹配的胎宽和轮圈直径，另给八款车设置轮圈安装宽度。资料引用不同年款，具体差异仍需实测。GT3 RS 的媒体资料写前胎扁平比为 30，程序采用保时捷资料中的 35。

|车型|前、后轮圈宽度（英寸）|
|---|---|
|[2026 GR Supra](https://www.caranddriver.com/toyota/supra/specs)|9、10|
|[2026 CT5-V Blackwing](https://www.caranddriver.com/cadillac/ct5-v-blackwing/specs)|10、11|
|[2026 IONIQ 5 N](https://www.caranddriver.com/hyundai/ioniq-5-n/specs)|9.5、9.5|
|[2027 Civic Type R](https://www.caranddriver.com/honda/civic-type-r/specs)|9.5、9.5|
|[2026 MX-5 Miata Club](https://www.caranddriver.com/mazda/mx-5-miata/specs/2026/mazda_mx-5-miata_mazda-mx-5-miata_2026/482792)|7、7|
|[2020 Fit Sport](https://www.caranddriver.com/honda/fit/specs/2020/honda_fit_honda-fit_2020/412066)|6、6|
|[2024 911 GT3 RS](https://www.caranddriver.com/porsche/911-gt3-gt3-rs/specs/2024/porsche_911-gt3-gt3-rs_porsche-gt3-rs_2024)|10、13|
|[2027 M3 Competition](https://www.caranddriver.com/bmw/m3/specs/2027/bmw_m3_bmw-m3_2027/485110)|9.5、10.5|

MX-5 Club 配 205/45 R17 轮胎。[标准制动器](compact-wheel-notes.md)采用前 280 × 22 毫米通风盘和后 280 × 9.5 毫米实心盘，前后均为单活塞卡钳。Fit Sport 配 185/55 R16 轮胎和黑色铝合金轮圈，前通风盘与后制动鼓分别取 10.3 和 7.9 英寸，换算为 262 和 201 毫米。后鼓把 201 毫米作为摩擦面内径，鼓壁厚约 8 毫米，后缘加厚至 12 毫米。外壳、加强环和固定防尘罩为估算。专项脚本从轮轴中心径向测量鼓腔半径。

下列轮组采用《Car and Driver》所列测试车选装方案。盘径由英寸换算至毫米并四舍五入，后盘厚度和轮距为估算。

|车型|前胎|后胎|前盘和后盘直径（毫米）|
|---|---|---|---|
|[BMW M3 Competition](https://www.caranddriver.com/bmw/m3-2022)|275/35 R19|285/30 R20|[400、380](https://www.bmw-m.com/en/topics/magazine-article-pool/bmw-m3-m4-brakes.html)|
|[Cadillac CT5-V Blackwing](https://www.caranddriver.com/cadillac/ct5-v-blackwing-2022)|275/35 ZR19|305/30 ZR19|[400、370](https://www.brembo.com/en/news-archive/all-new-cadillac-ct4-v-ct5-v-blackwing-will-brake-with-brembo)|
|[Hyundai IONIQ 5 N](https://www.hyundai-n.com/en/models/n/ioniq-5-n)|275/35 ZR21|275/35 ZR21|400、360|
|[Lamborghini Urus](https://www.lamborghini.com/en-en/models/urus/urus)|285/45 ZR21|315/40 ZR21|440、370|
|[Honda Civic Type R FL5](https://www.caranddriver.com/honda/civic-type-r-2023)|265/30 ZR19|265/30 ZR19|[350、305](compact-wheel-notes.md)|
|[Volkswagen Golf GTI 自动挡](https://www.caranddriver.com/volkswagen/golf-gti-2022)|235/35 R19|235/35 R19|340、310|
|[MINI Cooper S F66 JCW Trim](https://www.caranddriver.com/mini/cooper-hardtop)|215/40 R18|215/40 R18|[335、280](compact-wheel-notes.md)|
|[Toyota Corolla 混动轿车](https://www.caranddriver.com/toyota/corolla-2024)|225/40 R18|225/40 R18|[275、259](compact-wheel-notes.md)|

M3 和 CT5-V 按媒体试车的打孔碳陶瓷制动盘绘制。IONIQ 5 N 使用前后通风盘，按 Hyundai N 原厂资料配前四活塞、后单活塞卡钳。2024 澳大利亚及同代规格书给出的盘厚为前 34、后 20 mm，热模型已采用。[大众美国 2022 年规格表](https://media.vw.com/assets/documents/original/14657-2022GolfGTITechnicalSpecsFinalv2.pdf)确认 GTI 前后均为通风盘，按英寸换算并取整后为 340 × 30、310 × 23 mm。Civic、MINI 和 Corolla 采用前通风盘，后盘按资料中未标注通风的盘式结构绘制为实心盘。表中数据对应特定年份、配置和市场的测试样车，可能与车库设定存在差别。

下表胎壁标记采用上述各车的试车记录，另有资料的车型附上链接。前后胎不同的车型在等级栏分别列出。Taycan 按厂商资料另加 XL。规格字样按程序绘制，字形、位置和字间距是近似值。专项脚本读取生成胎壁纹理时使用的规格文字，核对扁平比、轮圈直径、速度与负荷等级及配套标记。

|车型|轮胎|等级和配套标记|
|---|---|---|
|[GR Supra 3.0](https://www.caranddriver.com/toyota/supra-2021)|Michelin Pilot Super Sport|(96Y) ★、(100Y) ★|
|[MX-5](https://www.caranddriver.com/mazda/mx-5-miata)|Bridgestone Potenza S001|84W|
|M3 Competition|Michelin Pilot Sport 4S|(100Y) ★、(99Y) ★|
|RS 6 Avant performance|Continental SportContact 7|(101Y) XL AO|
|CT5-V Blackwing|Michelin Pilot Sport 4S|(100Y) TPC、(102Y) TPC|
|[Taycan Turbo GT](https://www.caranddriver.com/porsche/taycan)|Pirelli P Zero Trofeo RS Elect|(101Y) XL NF0、(104Y) XL NF0|
|[Model S Plaid](https://www.caranddriver.com/reviews/a38413754/2021-tesla-model-s-plaid-by-the-numbers/)|Michelin Pilot Sport 4S|(101Y) T1、(102Y) T1|
|IONIQ 5 N|Pirelli P Zero PZ4 Elect|103Y XL HN PNCS|
|Civic Type R|Michelin Pilot Sport 4S|(93Y) DT1|
|Golf GTI|Bridgestone Potenza S005|91Y +|
|Cooper S|Pirelli Cinturato P7|89Y ★|
|Corolla|Dunlop SP Sport 5000|88V M+S|
|Fit Sport|Firestone FR740|83H|

RS 6 Avant 对应[奥迪公布的 630 马力 performance 版](https://www.audi.com/en/the-audi-rs-6-avant-and-the-new-audi-rs-6-avant-performance-12345/dynamic-power-meets-expressive-design-the-audi-rs-6-avant-performance-12346)。按 305 公里时速对应的 RS Dynamic Plus 套件选择前 440 和后 370 毫米碳陶盘及红色卡钳。依据[悬架和轮组资料](https://www.audi.com/en/the-audi-rs-6-avant-and-the-new-audi-rs-6-avant-performance-12345/suspension-12352)，采用前十活塞和哑黑 22 英寸五组 Y 形轻量化轮圈，配 Continental SportContact 7 285/30 ZR22。[媒体试车](https://www.caranddriver.com/audi/rs6-avant)标注 101Y。前后盘厚、后卡钳活塞数和轮辐的切削截面为估算。

根据[马牌对 SportContact 7 的介绍](https://www.continental-tires.com/products/b2c/car/tires/sportcontact-7/)，胎面采用较低空隙率的花纹。程序为此设计了较宽的外肩、分段收窄的横沟和两条细切槽带，左右轮分别向车身外侧保留宽肩。每圈 60 组花纹、四条主沟的宽度和位置均为估算，尚未按真实胎模测量。胎壁负荷和速度等级旁的 XL AO 标记取自上述媒体试车。专项脚本按轮位核对四条主沟的中心位置。

Urus 根据厂商公布的 650 马力车型配置选用 21 英寸 Pirelli P Zero，轮圈前 9.5、后 10.5 英寸，碳陶制动盘前 440 × 40、后 370 × 30 毫米，前十活塞、后单活塞。单活塞后卡钳在内侧加入圆形凸台与两个导向销，尺寸为程序估算。轮圈造型参考[2021 Urus 配置表](https://www.caranddriver.com/lamborghini/urus/specs/2021/lamborghini_urus_lamborghini-urus_2021)的银色五辐 Alcione，前轮距取 66.7 英寸，后轮距取 67.3 英寸。

Alcione 银色轮圈采用前浅后深的五辐轮面。辐条两边的肩线比中央高 1.6 毫米。轮心复用 Revuelto 的黑底金色盾徽，黄色前卡钳配黑色字样。[原厂照片](https://www.lamborghini.com/sites/it-en/files/DAM/lamborghini/facelift_2019/model_detail/urus/2022/07_11_restyle/over/urus_over_01.jpg)中轮组为深色选装件，无法据此确认银色轮圈的截面及涂装细节。辐面宽度、肩线、螺栓颜色、盾徽比例及卡钳字标均为造型估算。

[P Zero 产品说明](https://www.pirelli.com/tyres/en-gb/car/catalogue/product/p-zero)提到三条宽纵沟和 S 形花纹。Urus 据此设计了每圈 54 组 S 形切槽及沟底宽 9 毫米、沟口宽 15 毫米的三条主沟。专项脚本测量主沟底部两侧的间距。Huayra BC 和 Cayenne Turbo GT 则参考[P Zero Corsa](https://www.pirelli.com/tyres/en-gb/car/catalogue/product/p-zero-corsa)的大胎肩及连续中心肋，使用 40 组肩部切槽及三条深 5.3 毫米的纵沟。

Nevera、M3 Competition、CT5-V Blackwing、Model S Plaid 和 Civic Type R 参考[Michelin Pilot Sport 4 S](https://www.michelin.co.uk/auto/tyres/michelin-pilot-sport-4-s)的双配方说明和 255/35 ZR19 96Y XL A 展示图。内外两区分别着色，内肩采用弧形收尖切槽，外肩切槽带有台阶，每圈各 64 条。四条主沟的沟底宽度由内向外取 7.5、8、5.5 和 2.5 毫米。沟宽、间距、深度、重复次数及色差均为程序估算，未取得各车的原厂胎模数据。

GR Supra 3.0 参考[米其林 Pilot Super Sport 产品页](https://www.michelin.co.uk/auto/tyres/michelin-pilot-super-sport)展示的 255/35 ZR19 96(Y) XL A 正视图和胎肩特写。三条宽沟从内向外的沟底宽度按 9、10 和 8 毫米估算，外侧另设 2.5 毫米窄沟。每圈 56 条外肩切槽，窄沟处另有错位短槽。轮胎的星标版本、后轮 275 毫米版本与展示图可能有差异。

[倍耐力 P ZERO PZ4 275/35 R21 产品目录](https://www.pirelli.com/tyres/en-gb/car/catalogue/product/new-p-zero/275_35-r21)列有现代 HN 认证的 103Y XL ELECT PNCS 版本，产品编号 4181200。IONIQ 5 N 的胎面参照该页系列示意图，用四条深沟和一条细纹分隔胎肩。四条沟底宽从内到外分别估算为 9.6、10、9 和 4 毫米，外肩长短槽各 32 条。图中胎纹未必对应 HN 专用胎模。

## 其余程序估算

[保时捷澳洲 659 马力版 Cayenne Turbo GT 的技术说明](https://newsroom.porsche.com/en_AU/2023/products/porsche-cayenne-product-highlights-34078.html)列明 22 英寸轮圈，前 10.5J、后 11.5J，碳陶盘前 441 × 40、后 410 × 32 毫米，黄色卡钳前十后四活塞，前胎 285/40 ZR22 XL、后胎 315/35 ZR22 XL。配胎品牌与轮圈配色参考[首发款](https://newsroom.porsche.com/en/2021/products/porsche-cayenne-turbo-gt-24947.html)的倍耐力 P Zero Corsa 和 Neodyme 色。

轮辐参考保时捷[首发款前轮正面照 P21 0403](https://newsroom.porsche.com/.imaging/mte/porsche-templating-theme/teaser_720x406x2/dam/pnr/2021/Products/Cayenne-Turbo-GT/Details/P21_0403_a3_rgb.jpeg/jcr:content/P21_0403_a3_rgb.jpeg)的五组双辐、弯折收口、分段轮缘、彩色盾徽与黑色螺栓。辐条转折、轮心高度和槽深按透视图估计。照片展示黑色卡钳，游戏按澳洲规格使用黄色卡钳、黑色 PORSCHE 字样。`node wheel-check.cjs --suv-wheels` 生成 Urus、Cayenne Turbo GT 和 Sport SV 的右前轮对比图。

[Range Rover Sport SV](https://www.caranddriver.com/land-rover/range-rover-sport-sv-2024) 采用选装碳陶制动盘，前后直径按媒体的 17.3、15.3 英寸取近似值 440、390 毫米，与热模型共用，盘厚按 35、29 毫米估算。[2024 年款规格](https://www.caranddriver.com/land-rover/range-rover-sport-sv/specs/2024/land-rover_range-rover-sport-supercharged-svr_land-rover-range-rover-sport-sv_2024)列出前后轮距 67.5 和 67.8 英寸。游戏选取[米其林 Pilot Sport All Season 4 规格页](https://www.michelinman.com/auto/tires/michelin-pilot-sport-a-s-4)的两款 Acoustic ROV 轮胎，前 285/40 R23 111Y XL，后 305/35 R23 114Y XL。网页展示图对应 245/40 ZR18，按图估算四条主沟间距、内侧三排横槽、中央斜槽和外侧带圆弧的刀槽。沟深 7 毫米、槽底宽度 10、9.5、8.5、7.5 毫米及每周 72 组均为造型估计。未核实 23 英寸版本胎模的具体差异。

[小米 SU7 Ultra](https://www.xiaomiev.com/ultra) 采用赛道套装的 21 英寸 U 形锻造轮圈、倍耐力 P ZERO TROFEO RS 半热熔胎与前六后四活塞制动卡钳。官网说明半热熔胎需另行安装。五组轮辐、深灰色轮圈、黄线和黄色卡钳参考[原厂制动系统展示图](https://s1.xiaomiev.com/activity-outer-assets/0328/images/su7_ultra_20250227/pc/23-1.jpg)。轮辐截面、饰线宽度、前后轮尺寸及制动盘直径沿用程序估算。主沟和切槽与 Taycan 的 Trofeo RS 共享程序轮廓，未取得小米专用版本胎模。

SU7 Ultra 卡钳按展示图增加黄色外桥、六条加强筋和黑色双行 Xiaomi / Akebono 字样；轮心盖配银灰 Xiaomi 字标，螺母为黑色。桥板深度、筋位和字形比例按图估算。

四辆拉力车模型和制动热模型共用 `brakes.js` 的盘径。Impreza WRC 的外观以 2005 年塞浦路斯站 5 号车为参照，轮组为现代铺装复赛配置。[2001 Impreza WRC 铺装版](https://rallycars.com/cars/subaru-impreza-wrx-turbo-competition-version-2001-tarmac-spec-wrc-car/myspecs/)列出 8 × 18 英寸轮圈、前 368 后 310 毫米通风盘，卡钳前六后四活塞。轮胎选用与 GR Yaris 共用的倍耐力 P Zero RA，实际断面宽 225、胎面宽 210、外径 650 毫米。尚未核实 2005 年分站原车的轮组规格。

[1985 Quattro S1 资料](https://www.supercars.net/blog/1985-audi-sport-quattro-s1/)列出 9 × 16 英寸轮圈及前后四活塞卡钳，游戏选用适配 8.5 到 9.5 英寸安装宽度的 [P7 Corsa Classic D5 255/50 R16 89W](https://www.longstonetyres.co.uk/255-50wr16-pirelli-p7-corsa-classic-d5.html)。按产品表设置断面宽 256、胎面宽 225、外径 661 毫米，按两侧余量各 25 毫米估算轮距 1554 毫米。此为现代铺装复赛配置，1985 年资料列出的 18/68-16 和 1465、1502 毫米前后轮距未用于这套轮组。通风盘直径按前 310 后 290 毫米估算，盘厚按前 35 后 29 毫米估算。四款拉力车的胎面宽度统一存放于 `wheelFitment.js` 的 `rallyTreads`。

[1992 Delta HF Integrale Evoluzione Group A](https://www.ultimatecarpage.com/spec/7317/Lancia-Delta-HF-Integrale-Evoluzione-Group-A.html)采用前 355 后 313 毫米通风盘，卡钳前四后两活塞。轮圈参考[1990 Delta Integrale 16V 铺装版](https://rallycars.com/cars/lancia-delta-integrale-car/lancia-delta-integrale-16v-competition-version-tarmac-spec-1990/myspecs/)的 9 × 17 英寸规格。游戏选配适用于经典拉力赛的 [P7 Corsa Classic D5](https://www.longstonetyres.co.uk/235-40r17-pirelli-p7-corsa-classic-d5.html)，未核实 1992 年分站实车胎模。该胎标称 235/40 R17 80W，规格表列出实际断面宽 250、胎面宽 230、外径 620 毫米。1992 年的前后轮距 1575、1565 毫米配上这款轮胎会超出 1770 毫米车宽，游戏按两侧余量各 25 毫米估算轮距为 1470 毫米。根据同系列 15 英寸产品图近似绘制三道主沟、内侧折线斜槽及外侧三排短槽，沟深 5.3 毫米、沟底宽 8.5、4.5、3.5 毫米和每周 48 组切槽均为估算。

CT5-V 和 Civic 的列值来自对应链接年份的媒体规格。[现代 N 车型资料](https://www.hyundai-n.com/en/models/n/ioniq-5-n.do)列明 IONIQ 5 N 使用 Pirelli P-Zero 275/35R21，[2025 年规格表](https://www.caranddriver.com/hyundai/ioniq-5-n/specs/2025/hyundai_ioniq-5-n_hyundai-ioniq-5-n_2025)给出的前后轮距为 65.6 和 65.8 英寸。

[蔚来 EP9 技术资料](https://www.nio.com/en_US/ep9-experience)列明 320/705 R19 赛道光头胎、13 × 19 英寸碳纤维镶件轮圈和 295/35 R21 展示胎。游戏采用赛道轮组，按开局天气安装干胎或雨胎。前后制动器按 Alcon 六活塞卡钳和 408 × 40、408 × 36 毫米碳陶瓷盘建模。轮距取前 1,860、后 1,825 毫米。轮辐分叉、五件碳纤维嵌片、轮距、雨胎尺寸及排水纹均为估算。

轮圈参照蔚来[美洲赛道实车照](https://cdn-udp-public.eu.nio.com/www-nio/cdn-static/mynio/nextjs/images/ep9/gallery-cota/ep9-cota-gallery-04.jpg)调整了十条金属切削面、银色外圈、深色中锁和中空套筒。套筒外端比轮缘高 10 毫米，属于根据照片估算的尺寸。干胎和雨胎共用圆肩，尺寸字样用深色模压效果。黑色卡钳外桥的 NEXTEV 白字参照[展示车特写](https://cdn-udp-public.eu.nio.com/www-nio/cdn-static/mynio/nextjs/images/ep9/gallery-detail/ep9-detail-gallery-13.jpg)重绘，尚未确认赛道实车是否采用相同字样。

`wheelFitment.js` 中没有指定轮距的车型按车宽减去胎宽估算，封闭轮拱车型另扣除每侧 25 毫米余量。配置的前两项分别表示胎宽和外径，单位为毫米。若第三项为非零值，则第二项表示扁平比百分数，第三项表示以英寸为单位的轮圈直径。第四项可以指定毫米轮距。

## 远景轮组

远景模型将轮胎、镂空轮圈和制动盘分别挂在轮轴下，卡钳留在转向节上。轮毂盖遮住制动盘的现代方程式和使用鼓刹的轮位省去卡钳。左右轮共享几何，顶点坐标采用归一化有符号 16 位整数，每轴取整误差不超过 0.016 毫米，法线存成归一化有符号字节。轮辐按车型保留收腰、分叉或后掠的简化轮廓，盘帽连接制动盘和轮毂。轮辐背面、轮辋内侧和盘帽的遮蔽由顶点色近似。卡钳沿盘缘分六段弯曲，制动盘与近景共用基础材质参数和热盘发光曲线，省略孔道和车削纹路。四轮分别读取外倾角和制动温度。

轮胎的可见表面和投影深度共用一套接地变形。轮载、失压程度和滚动半径控制胎冠压平和胎壁外鼓，离地时关闭附加接地阴影和形变。远景胎采用近似的湿润、磨耗、泥渍和雨胎排水沟。现代方程式另有外侧双环，和近景共用干胎配色，换雨胎时转为蓝色。轮位独立更新并向湿路倒影提供配方、湿度、泥渍和下沉量。

远景胎与近景胎根据相同的接地长度和滚动前轮胎半径计算接地弦高。公路胎按近景胎纹配置显示两至五条主沟，赛车雨胎按同款近景轮胎显示四条或六条主沟。远景排水沟仅在片元着色器中计算遮蔽，槽宽小于单个像素时按覆盖比例减弱，随磨耗逐渐降低对比度。

`node wheel-check.cjs --distant` 在 Node 中逐车检查共享几何、法线、轮位、轮胎着色器参数、离地、干湿换胎、热盘发光及冷却复位。按各轮位 24 条轴向射线抽样检查盘帽外圈的覆盖。四轮去重几何缓冲上限取 48 KiB，不包括材质、对象和渲染器开销。

`node wheel-check.cjs --road-channels` 在 Node 中生成所有公路轮胎的近景几何，与远景着色器的逐槽位置、深度和宽度核对，并检查每条主沟的八个磨耗指示块、贴图坐标次序及左右轮几何和贴图复用。此项不绘制像素，胎肩切槽和胎壁字样由浏览器专项另行采样。

近景轮胎采用 32 位浮点顶点位置。公路胎、比赛胎及现代方程式干湿胎胎冠的法线和纹理坐标分别采用归一化的 16 位有符号和无符号整数。现代方程式独立胎壁保留浮点属性。按每台车单独去重后合计，156 条公路胎与铺装拉力胎的几何属性与索引由 19,222,272 字节降至 14,817,312 字节，周向坐标最大偏差低于 0.016 纹素。统计不含纹理、对象、临时数组和驱动开销。

程序橡胶底纹按每行 16 档颜色查表，保留原来的随机数序列。专项检查将一张 2048 × 512 基础图的 4,194,304 字节与原逐像素计算结果进行比对。

轮胎剖面和圆周采样直接写入最终的几何属性及索引缓冲。`--road-channels` 同时将复古轮胎、GT 和原型车轮胎与相同剖面的旋转曲面对照，核对位置、索引和法线分量。换胎时分别记录雨胎和干胎的更换次数及旧网格释放次数。

`node wheel-check.cjs --distant-gl` 用 Edge 执行六款车的 WebGL 专项，比较换胎、沟槽、泥水和深度通道内失压前后发生变化的像素数，并逐条读取 McLaren F1 五条纵沟中央与周围胎面的亮度差。两档轮胎共用内外胎肩温度和磨耗的插值公式。远景主沟深度、磨损颜色和粗糙度按局部磨耗计算，脚本交换内外肩磨耗后检查亮度变化的方向。此项只测远景轮组，可独立运行。

近景公路胎按主沟剩余深度估算沟壁坡度，八处磨耗指示块单独扣除 1.6 毫米高度。比赛雨胎的沟壁坡度随磨耗向胎冠曲面的切线方向过渡。`node wheel-check.cjs --groove-gl` 对八款车分别取新胎、半磨耗、重磨耗和换回新胎四个状态，渲染沟壁法线的横向分量。脚本检查其绝对值之和是否逐次下降及换回新胎后能否复原。此项关注几何反光方向，未模拟真实胎料的磨耗速度。

## 经典方程式轮组

[本田 MP4/4 原厂档案](https://global.honda/en/F1/machine/1988_McLarenHondaMP44/)给出 2,875 毫米轴距和 1,824、1,670 毫米前后轮距。前后轮胎标称 11.75 和 16.3 英寸，轮圈直径 13 英寸。档案未说明轮胎测量位置，程序将标称值用于胎冠下降 2 毫米处的胎面宽度，分别为 298.45 和 414.02 毫米。深色轮圈和相对布置的 GOODYEAR 与 EAGLE 字样参考[本田展车照片](https://global.honda/en/F1/machine/1988_McLarenHondaMP44/img/main.jpg)。

[1988 年 FIA 技术规则第 11 条](https://historicdb.fia.com/sites/default/files/regulations/1728483259/formula_one_techical_regulations_1988.pdf#page=23)将整轮宽度和直径分别限制在 18、26 英寸。前胎断面宽度按车宽减轮距估算为 310 毫米，后胎断面宽度取 457 毫米。外径选用 620 和 660 毫米，轮圈宽度取 11 和 16 英寸。

[Type 79 法文车型资料](https://fr.wikipedia.org/wiki/Lotus_79)给出 2,743 毫米轴距和 1,730、1,630 毫米轮距。日文资料的轴距和轮距均不同，程序采用与当前车身轴距一致的数据。[1978 年 FIA 附录 J 第 274 条](https://historicdb.fia.com/sites/default/files/regulations/1439540446/appendix_j_1978.pdf#page=59)列出前后轮最大宽度 21 英寸、后轮圈直径 13 英寸和车宽上限 215 厘米。前胎宽度估为 255 毫米，后胎按车宽减轮距估为 516 毫米。外径取 610 和 670 毫米，轮圈宽度取 9 和 18 英寸。

两车采用 13 英寸轮圈和 Goodyear 胎壁字样，胎唇、胎侧最宽处、胎肩和胎冠分别定位。轮胎断面、字样比例、轮辐和制动器按年代风格估算，未取得原车胎模或测绘数据。

两段胎字各占半圈，按线性亮度计算覆盖率积分，每辆车的四个轮位共用一张 513 × 96 半精度单通道表。按 1/360 秒曝光估算角度，近景高速时根据曝光区间两端的积分差计算胎字覆盖率。表中只记录字形，不模拟胎壁在曝光期间的形变。远处改用胎壁贴图的多级过滤。

[《Car and Driver》的 McLaren Senna 测试数据](https://www.caranddriver.com/reviews/a25293693/2019-mclaren-senna-supercar-drive/)标注前 245/35 ZR20、后 315/30 ZR20。前后通风盘均列为 15.4 英寸，换算约 391 毫米。盘厚暂估前 35、后 29 毫米。该组数值仅对应文章列出的规格。轮距依据车身宽度、胎宽和每侧 25 毫米内缩量估算。

Valkyrie、AMG ONE、Senna、Jesko Absolut、Chiron Super Sport、LaFerrari、918 Spyder、Huayra BC 和 Revuelto 的轮组与制动热模型共用 `brakes.js` 内的 `hyperDiscs`。`node wheel-check.cjs --vanes-all` 按前后轴核对模型盘径和厚度。Valkyrie 前、后盘厚暂估为 35、29 毫米。AMG ONE 和 LaFerrari 的前、后盘均为 398、380 毫米；前盘厚度分别为 38 和 36 毫米，后盘厚度都是 34 毫米。

轮圈参考 [Gooding 的 2019 款 Senna 图录](https://www.goodingco.com/lot/2019-mclaren-senna/)正侧面与中央锁止件特写。九根细辐在轮心处分叉，配石墨色轮圈、黑色中锁与银色嵌饰。图录确认使用 Brembo CCM-R 钻孔碳陶盘。模型保留原先的橙色卡钳，图中拍卖车使用紫色卡钳。开孔宽度、中锁轮廓和轮圈深度为目测估计。

[2015 Porsche 918 Spyder 图录](https://www.goodingco.com/lot/2015-porsche-918-spyder-1/)中的深蓝色展车采用黑色轮圈、银色切削面和酸绿色卡钳。程序按照片绘制十组双辐，接近轮缘处分开，在外端以银色圆弧过渡。中央锁止件沿用现有保时捷车型的结构估算，银色环内加入金底、红黑条纹与深色轮廓的简化盾形标记。每组双辐的收放角度、切削面宽度和金属色泽都由照片估算。

918 Spyder 车宽为 1940 毫米。原厂轮距加上标称胎宽，前后轮胎每侧分别留出 5.5 和 1.5 毫米。在零外倾、安装宽度两侧各加 10 毫米轮缘的简化模型中，前轮缘内缩 7.35 毫米，后轮缘外伸 4.75 毫米。这是名义车宽包络，不是轮拱间隙。照片无法确定轮圈断面尺寸，程序沿用估算轮缘；前后外倾取 `tyres.js` 中 H 类静态值 −1.5°、−1.7°，未取得保时捷原厂四轮定位数据。

`node wheel-check.cjs --hubs` 在四个轮心的纵向位置（前后各距车身原点 1365 毫米）从车漆网格取轮拱顶部开口，再将每个胎面、胎侧和轮缘顶点旋至最高点，施加相应静态外倾后计算横向内缩及胎冠上方净空。仅代表此模型直行、静态、不变形时的顶部截面，不是实际车辆的全轮拱动态间隙。中锁、气门和轮辐中心没有计入轮缘截面。

当前 918 网格的外轮缘比胎圈座向外突出 7.20 毫米，左右两边测量相同。前轮眉肩部增加 8 毫米抬升，正上方按曲面衰减至 61%，顶点增高 4.88 毫米。以下数值以游戏网格为准，单位均为毫米。

|车轴|轮心到轮拱顶部外缘的横向距离|轮缘内缩|轮胎内缩|胎冠上方净空|
|---|---:|---:|---:|---:|
|前|138.96|17.73|14.37|40.21|
|后|165.88|7.83|12.20|34.11|

[保时捷 GT3 RS 原厂轮圈 56P 展示图](https://images.cloud.porsche.digital/option/2025/992850/M/56P/0?crop=16%3A9%2Csmart&format=jpg&w=960)是银色轮圈配红色卡钳。模型参考其七组 Y 形分叉、十四条外辐、根部的七个三角形减重孔和中锁盖的 RS 字样，配色仍用车型页的红色轮圈和黄色 PCCB 卡钳。辐条分叉曲线、锁止件高度和开口轮廓为按照片比例估算的程序几何，不代表所有选装轮圈。

GT3 Touring 与 GT3 PDK 红色卡钳使用浅色 PORSCHE 字样，918 Spyder 酸绿色卡钳及 GT3 RS 黄色卡钳用深色字样。字形由多边形近似，按卡钳尺寸等比缩放，参考半径 205 毫米时约宽 106 毫米。字面相对桥面抬高 0.22 毫米是为避免重叠闪烁，不对应印刷工艺的厚度。

上述 Senna 试车用的是 Pirelli P Zero Trofeo R，前后分别是 (93Y) 和 (104Y)。依据本页列出的车型资料，Mercedes-AMG ONE 和 918 Spyder 分别使用 Michelin Pilot Sport Cup 2 R 和 Cup 2。三款车采用宽外肩和三条主沟的程序胎纹，Trofeo R 和 Cup 2 R 沟深暂取 4.5 毫米，Cup 2 取 5.3 毫米，花纹及其尺寸均为视觉估算。

AMG ONE 和 GT3 RS 的 Cup 2 R 另参考[米其林 325/30 ZR21 108Y XL N0 展示图](https://www.michelin.co.uk/auto/tyres/michelin-pilot-sport-cup-2-r)。两条内侧主沟的沟底宽取 7 毫米，靠近外胎肩的窄沟取 2.5 毫米。每圈 72 条内肩切槽、36 条逐渐收尖的外肩切槽。两车的实际配套规格和原图不同，沟宽、节距和位置均为估计值。

米其林 Pilot 系列胎壁参考上述 Cup 2 和 Pilot Sport 4 S 正侧视图的分区布局。品牌字置于深色橡胶底纹上。Cup 2 和 Cup 2 R 的尺寸与型号分置两侧，品牌字两端设棋盘方格。Pilot Super Sport 和 Pilot Sport 4 S 的型号紧接品牌字。图案和文字均由 Canvas 绘制，未导入厂商图片。标记大小、字形、反差和方位为视觉近似。

[《Car and Driver》测试的 2021 Model S Plaid](https://www.caranddriver.com/reviews/a38413754/2021-tesla-model-s-plaid-by-the-numbers/)选装 21 英寸轮圈，前 265/35 R21、后 295/30 R21。原厂维修手册列出标准通风盘前 380 × 32、后 365 × 28 mm；模型已采用原厂直径和新盘厚，媒体测试中的 15 和 14.4 英寸仅作为约值。制动盘保留完整摩擦面。卡钳外形和活塞凸台为近似表现。两款电动轿车均用车身宽度减去胎宽和两侧各 25 毫米余量估计轮距。

[T Sportline 的 2021 年 6 月后 Model S 轮圈指南](https://tsportline.com/blogs/tesla-aftermarket-support/the-tesla-model-s-long-range-plaid-wheel-guide-jun-2021)记载 Arachnid 前 21 × 9.5、后 21 × 10.5 英寸，采用 5 × 120 毫米孔距和对边 21 毫米的 M14 螺母。程序参照[轮圈正视图](https://cdn.shopify.com/s/files/1/1724/5219/files/model-s-21-arachnid.jpg)建立五组分叉、内收轮缘、中心盖及轮心字标。该图配倍耐力轮胎，胎肩转折和红点另参考[试车前轮近景](https://hips.hearstapps.com/hmg-prod/images/2021-tesla-model-s-plaid-124-1638811403.jpg)的米其林轮胎。辐面坡度、轮心盖深度、T1 前后胎冠宽度、外肩台阶与护圈厚度为程序估算，不是原厂断面数据。

MX-5 的 205/45 R17 84W 胎纹参照[普利司通 Potenza S001](https://tires.bridgestone.com/en-us/tires/automotive/potenza/s001)的[正视图](https://s7d1.scene7.com/is/image/bridgestone/bridgestone-potenza-s001-90-full-web-global-consumer?wid=750&fmt=jpg)与[斜视图](https://s7d1.scene7.com/is/image/bridgestone/bridgestone-potenza-s001-60-full-web-global-consumer?wid=750&fmt=jpg)。四道主沟由内向外的沟底宽度取 3、8、8 和 7 毫米。每圈两侧胎肩各 60 条切槽，两条胎肋各有 30 条弧形槽，内侧胎肋另有短细槽。照片未标明轮胎规格，沟宽、沟深、槽数和位置按比例估计。

Golf GTI 的 19 英寸黑银轮圈参考 [Car and Driver 2022 年款试车图集](https://www.caranddriver.com/photos/g36407022/2022-volkswagen-golf-gti-by-the-numbers-gallery/)的[前轮近照](https://hips.hearstapps.com/hmg-prod/images/2022-volkswagen-golf-gti-115-1620849066.jpg)。五组偏置辐条、轮缘折角短边与中央银色字样采用几何截面绘制，左右轮按镜像处理。辐条偏角、内槽宽度及背面厚度均为估计。专项脚本从四只车轮的外侧检查银边材质和开口位置。

Golf GTI 的 235/35 R19 91Y + 胎纹参考[普利司通 Potenza S005](https://tires.bridgestone.com/en-us/tires/automotive/potenza/s005)的[正视图](https://s7d1.scene7.com/is/image/bridgestone/bridgestone-potenza-s005-90-full-web-global-consumer?wid=750&fmt=jpg)。四道主沟沟底宽度依次取 9、9、8、9 毫米。每圈两侧胎肩各排 60 条切槽，三条胎肋各有 60 条错开的细斜槽。

MINI Cooper S 的 18 英寸轮圈参考 [2025 年款试车图集](https://www.caranddriver.com/photos/g62347965/2025-mini-cooper-s-test-exterior-gallery/)的[整轮](https://hips.hearstapps.com/hmg-prod/images/2025-mini-cooper-s-hardtop-2-door-119-66f2bf676fb12.jpg)和[前卡钳近照](https://hips.hearstapps.com/hmg-prod/images/2025-mini-cooper-s-hardtop-2-door-120-66f2bf6484577.jpg)。试车配备带 John Cooper Works 标识的轮心和前卡钳。程序绘制五组折角双辐、银色切削边、红圈轮心及双色方格旗字样，保留 Cooper S 的动力设定。折角位置、背面厚度和字形均按照片估计。

MINI Cooper S 的 215/40 R18 89Y ★ 胎纹参考[倍耐力 Cinturato P7](https://www.pirelli.com/tyres/en-gb/car/catalogue/product/cinturato-p7)的[正面](https://tyre24.pirelli.com/dynamic_engine/assets/global/cinturato-P7-front-1505470083073.jpg)和[局部特写](https://tyre24.pirelli.com/staticfolder/Tyre/resources/gfx/v2/product-details/cinturato_P7_base.png)。主沟沟底宽度取 5、8、9、4 毫米。两侧胎肩各有 68 组宽槽与折角细槽，外肩宽槽和外侧主沟之间留有连续胎肋。两款轮胎的沟底宽度、槽数和槽位均为外观估计。图片没有注明车辆配套规格。

Corolla 的 225/40 R18 88V 参考 [SimpleTire 的 Dunlop SP Sport 5000 规格及产品照片](https://simpletire.com/brands/dunlop-tires/sp-sport-5000)。两侧胎肩各 64 组宽窄交错切槽，中央胎肋布置 128 条斜槽。主沟沟底宽度取 5、5.5、5.5、5 毫米，中间两道轻微弯折的主沟简化成直沟。这些尺寸与切槽数量按图片估计，产品照片未注明配套车型。

Fit Sport 轮圈造型参考 [Car and Driver 2018 试车图集](https://www.caranddriver.com/photos/g15198030/2018-honda-fit-first-drive-review-gallery/)的 [HFP 展示车前轮近照](https://hips.hearstapps.com/hmg-prod/amv-prod-cad-assets/wp-content/uploads/2017/08/2018-Honda-Fit-FD-210.jpg)。程序重画十条黑色轮辐、两条红色饰带和银色轮心字样。该车轮胎有 Firestone 品牌字样，轮辐截面与饰带宽度为估算。未确认 HFP 饰带为 2020 年款标配。

2020 Fit Sport 的 185/55 R16 83H 四季胎按车型规格选择 [Firestone FR740](https://simpletire.com/brands/firestone-tires/fr740)，尚未确认该批次的原配品牌。页面给出新胎沟深 9，按美制 9/32 英寸换算为 7.144 毫米。根据胎面图估算四道直沟沟底宽 5.5、4.5、4.5、5.5 毫米，每周 72 组宽窄间隔的横槽，两肩花纹相差半组，另有细长纵槽和交错刀槽。弯折的主沟简化为直沟。

## 模型与物理的衔接

每只轮圈独立读取 `rimDamage`。物理模块将同侧车损的 82% 和同轴车损的 18% 相加作为基础值。有各轮位损伤数据时，取基础值的 36% 加局部损伤的 64%。着色器根据该值扩大外轮缘的磨痕范围，露出粗糙金属底色。超过 0.24 时，外轮缘沿磨痕方向凹陷，径向和轴向位移上限分别为 3 和 2 毫米，顶点法线按变形梯度修正。变形仅用于显示。碰撞角度尚未传到轮组，凹痕和磨痕方向由前后、左右轮位指定，随轮轴转动。专项脚本对四款车的右前轮测量磨痕的像素重心，在轮轴转动半圈后复测，并逐通道比对受损前和修复后的渲染结果。

外侧胎唇沿轮缘受损方向一起内凹，位移在轮缘之外的 32 毫米范围内逐渐减为零，胎冠接地计算保持原样。专项脚本将受损位置转至正上方并放大至 24 毫米视野，按 0.25 毫米每像素的比例采样轮廓，比较完好、轻擦、重损与修复时的径向变化。

通用轮组上的配重块采用贴合轮圈内壁的圆弧断面及粘接条。轮组专项脚本对配重块背面与卡钳最外端的轴向距离也采用 2 毫米的检查阈值。

GT3、R18 和 787B 的外盘面分布 12 条圆端凹槽。槽深取 1.6 毫米，槽口约 4 毫米宽，边缘做 0.6 毫米倒角。具体设计为近似值。专项检查以射线抽查每轮四条槽的槽底、斜面和相邻盘面。

[Brembo WEC 制动系统介绍](https://www.brembo.com/en/motorsport/wec)给出 Hypercar 碳盘直径 380 毫米、厚度 38 毫米和 432 个通风孔。[2025 年勒芒资料](https://www.brembo.com/en/motorsport/wec/le-mans-2025)也提到 38 毫米厚度上限。499P、963、GR010 和无尾翼 9X8 的前后盘均按这套代表性规格建模，未分别确认每车前后轴和年份差异。外圆设置三排各 144 个径向孔，孔径取 5.6 毫米，显示入口向内 15 毫米孔壁，其余深度以暗面近似。孔位和孔径是设计值。专项脚本沿径向抽查每排的孔口与邻近盘面。

Brembo 同一页面的 Ferrari 499P 段落列明六活塞铝合金卡钳、直径 380 毫米的碳盘和 432 个通风孔。页面没有按前后轴分别给出卡钳活塞数或盘径，程序将六活塞规格用于前后两轴。卡钳铸件、活塞直径和间距沿用盘径比例估算。

499P、963、GR010 与无尾翼 9X8 的碳盘通风孔内壁共用盘面热源。沿孔深 15 毫米逐渐减弱红光，限制在盘厚中段的三排孔道内。专项脚本从斜上方对准中排孔口，单独渲染孔道材质，取样无光照场景下冷盘、热盘和冷却后的红色通道。红光沿孔深衰减的曲线为视觉估算。

相邻孔口在碳盘外圈共用边界顶点，每车四轮的几何缓冲减少 179,712 字节。`--vanes-all` 对四款车 16 片碳盘共 6,912 个通风孔逐孔核对深度与朝向。

`node wheel-check.cjs --vents` 输出 `wheel-vents.png`。四行分别为 499P、963、GR010 与无尾翼 9X8 的右前制动盘，三列温度及功率与 `--brakes` 相同。该机位隐藏轮圈和卡钳壳体，用于观察盘边、孔壁和孔底。

公路轮组采用旋转曲面生成胎肩、轮圈和胎面主沟。程序绘制侧向排水纹、橡胶颗粒、胎壁规格及加强筋。规格相同的左右轮共享一张 2048 × 512 的程序纹理。Valkyrie、Jesko Absolut、Chiron、918 Spyder 及两款 GT3 参考[米其林 Pilot Sport Cup 2 介绍](https://www.michelin.co.uk/auto/tyres/michelin-pilot-sport-cup-2)中的 295/30 ZR19 100Y XL A 正视图和局部特写。由内向外的三条沟底分别宽 5.5、6、5 毫米，内肩每圈 72 条收尖切槽，外肩每圈 44 条。沟宽、深度、节距与颜色差均为估算，未核实各车的原厂胎模。

轮辐截面带倒角，轮圈边缘的细密加工纹随距离淡出。通风盘有双层摩擦面和按盘型选取的叶片。打孔盘的 112 个八边形通孔贯穿内外两侧摩擦面，孔径约 7 毫米，两侧倒角深度 0.7 毫米。两段式叶片按与相邻钻孔轴线的最短距离限制厚度，保留至少 0.1 毫米的设计间隙。孔数、孔径和排列角度均为设计估值。专项检查通过沿轮轴投射射线，抽查四圈通孔的孔心、倒角与盘面。卡钳固定在转向节上。轮辐、胎面、气门嘴和制动盘随轮轴旋转。

双活塞配置的短卡钳使用双桥和弯曲的金属夹簧。原型车和 GT 竞赛车型的多活塞卡钳包含内外壳体、四条弧形窄桥、两片弧形摩擦片及其背板、排气嘴和橡胶帽。弧形件按制动盘半径等比缩放。八活塞和十活塞公路卡钳使用加长壳体。两类多活塞壳体均带弧形加强筋。外形、桥宽与夹簧走向为设计估值，不反映液压结构。

对向活塞卡钳的每个外侧凸台使用旋转截面，壳体表面带环形凹槽、内外倒角和密封圈外观。凸台间距与直径按盘径和活塞数做视觉估算，未取得制动器的实测铸件尺寸。

卡钳各零件按材质合并并保留网格索引。专项脚本计算所有车型的卡钳位置、法线和索引缓冲区总字节数，并用索引数量乘以每顶点 24 字节估算展开后的数据量。这个指标仅包含上述几何属性，完整车辆的显存占用还取决于其他网格、材质、纹理和渲染分辨率。

方程式光头胎使用按左右和前后位置分别生成的橡胶纹理，带有周向擦痕、肩部明暗变化和微小胶粒。轮组材质更新函数读取每轮积水和磨耗，公路车制动盘还读取制动温度。盘面加热颜色在 510 至 1160 摄氏度之间平滑过渡，仅用于显示，不参与制动力计算。

方程式干胎、雨胎各以 2048 × 384 的 8 位单通道纹理存储，基础层每轮每套 786432 字节。着色器把亮度还原为略偏冷的橡胶颜色，高速采样也使用同一还原规则。字节数仅包括基础层的像素，未统计多级纹理和渲染器内部资源。专项脚本核对三款方程式赛车干胎及雨胎在静止和高速模糊时的胎冠色彩。

方程式雨胎像素在首次换雨胎时生成，之后切换干湿胎复用同一轮位的两组数据。卸载车辆时清除胎面材质、纹理和轮组更新函数对像素的引用，避免外部保留旧模型时继续持有像素数组。

高速时，方程式胎壁凸字根据曝光角在圆周方向积分。以三组原始字形轮廓生成 256 × 78 的单通道半浮点累计覆盖表，同车四轮共享 39 KiB 基础数据。每个需要模糊的片元最多读取两次累计值，相减后除以曝光角对应的字宽；换雨胎时读取雨胎组。保留配方色环，条码和轮位小字逐渐与橡胶底色融合。这是以固定快门估算的颜色混合，凸字的几何和阴影仍随轮轴即时转动。

轮辐曲面、轮圈边缘、胎纹、卡钳外形和通风叶片数量是程序设计。其他车型的盘径、盘厚、轮辐、轮圈配色及安装形式含目测估计。轮组模型未使用厂家 CAD、激光扫描或照片贴图，未通过一比一测量验证。

## 轮载与几何回归

每个轮位按物理模块的 `wheel.camber` 旋转轮轴、卡钳和轮胎。正值表示轮顶外倾，负值表示轮顶内倾。着色器将倾角造成的胎肩高度差投影到接地平面，在低轮载时减弱修正。接地印迹的法线在车身横坡、纵坡和车轮外倾叠加下采样，采用胎冠中部横向多个采样点的中位值，减小胎沟斜面的干扰。前述轮缘相对车身宽度的估算均以零外倾为基准。

`node wheel-check.cjs --spokes` 无需启动浏览器，逐轮检查专属轮圈与卡钳的间隙。可用 `node wheel-check.cjs --spokes 25 31` 单独核对 Senna 和 F1。沿半径 154 毫米的圆每度采样一次，以射线命中状态的变化计数轮辐。另对 Delta Integrale 白色平盘半径 102 毫米处每五度采样，以确认连续覆盖。McLaren F1 逐辐核对盲槽、贯通孔、槽边和轮缘位置，逐轮核对中锁的六个独立平面及中心盖 F1 刻线的朝向。Senna 逐辐核对根部开孔和分叉。918 Spyder 核对双辐外扩和切削面。浏览器版本还对已设置孔距的车辆在紧固件端面取样，按孔距及螺栓数量匹配六角外缘。

多螺栓轮圈按螺栓中心位置增加 24 段环形座口，孔壁沿轴向逐渐减弱环境反射。六角头的侧面、端面和倒角按各自的平面取法向。专项脚本核对座口与螺栓中心是否同轴，并核对六个侧面的法向与角点的径向夹角是否为 30 度。座口高度和倒角采用通用估值。

公路胎外侧使用程序生成的规格压字、斜面高光和辅助 `OUTSIDE`、`RADIAL` 标记。辅助标记的位置和字体为通用设计。湿轮圈外侧的水珠在近距离影响法线和反射，随转速沿径向拉长并淡出。水滴尺寸和甩水速度为视觉估算，未求解液体流动。

992.1 GT3 PDK 固定翼版与 Touring 共用轮组的尺寸、铁盘、红色卡钳和 Cup 2 轮胎。固定翼版轮圈设为深灰色，Touring 为银色。两款的轮缘外伸量采用相同几何假设。

GT3 RS、GT3 PDK 和 GT3 Touring 的黑色中央锁止件有十二个齿、两级倒角和一道深 0.44 毫米的环槽。截面由 96 个周向采样点组成，在倒角处断开法线。多螺栓轮圈的中心盖采用分段弧面和独立金属饰圈。齿形、槽深和端盖轮廓是程序估算。`node wheel-check.cjs --hubs` 对上述三款车逐轮核对齿数、槽底法向和套环半径，并输出 `wheel-hubs.png`，显示九款车的轮心近景。

AMG ONE 的轮组参考[2022 古德伍德速度节实车](https://commons.wikimedia.org/wiki/File:Mercedes-AMG_One_at_the_2022_Goodwood_Festival_of_Speed.jpg)。银色中锁套内有黑底三叉星，十根石墨灰轮辐内侧带青色饰边。十片碳纤维导流片沿外圈两条支承环排列，在轮缘旁留出狭长开口。中锁齿面及内套用缎面金属材质，粗糙度基值 0.44，保留亮银色星形和外圈。`node wheel-check.cjs --spokes 24 26` 在 ONE 每个车轮上沿十二个方向和四个半径检测缎面覆盖。Jesko Absolut 采用黑色锁环。两车的十二齿锁环、斜肩座、内套和弧形端盖为外观估算，没有原厂 CAD 数据。专项脚本核对齿数、槽底法向和内套半径。

Jesko Absolut 参考[厂商车型页](https://www.koenigsegg.com/model/jesko-absolut)的[侧面照](https://koenigsegg-cdn-g7eehhd6f0ewcaff.z02.azurefd.net/drupal/styles/autox720/azure/2022-04/Koenigsegg%20Jesko%20Absolut%20-%20Side%202_0.JPG)，采用深色五辐轮圈和橙色轮心。前轮露出制动盘，后轮加入五片带编织纹的弧形气动盖。辐宽、盖片曲率、厚度和气门嘴开口均属估算。远景将五片盖面合并为旋转曲面。`node wheel-check.cjs --spokes 26` 核对轮心、五辐、气门嘴缺口、前后轮开口和盖面朝向。

`node wheel-check.cjs --preview` 额外输出 `wheel-preview.png`，包含方程式、经典和现代赛车轮组。`node wheel-check.cjs --details` 额外输出 `wheel-details.png`，便于对比四款拉力车与五款公路车的右前轮。

`node wheel-check.cjs --conditions` 输出 `wheel-conditions.png`。在相同机位和照明下比较三种轮组的干地、雨地和高温磨耗状态。每行分别为现代方程式、GT-R Nismo 和 911 GT3 PDK。最后一列为人为设置的极端状态，包含 940 摄氏度的制动盘、轮缘擦伤和不均匀胎肩磨耗，未模拟某个实际比赛圈次。

方程式、原型、GT3 和复古光头胎的两侧肩部各有十二个程序生成的磨耗孔。新胎孔径约 6.3 毫米，使用像素着色模拟凹陷与倒角。内外肩各自随磨耗收窄并消失，抱死磨斑会加速遮盖。雨胎不显示光头胎磨耗孔。数量、孔径及位置是视觉估算。

`node wheel-check.cjs --shoulders` 输出 `wheel-shoulders.png`。特写展示 RB19、911 GT3 R 和 GT3 RS 在新胎、湿地与高温磨损下的右前轮。前两车的湿地画面使用雨胎。GT3 RS 保留原胎纹。近景中磨耗孔、热态胶粒与低速水珠通过高度变化调整法线，水珠直径约 0.54 至 2.5 毫米。胶粒分布、水滴尺寸与随速度衰减的范围为视觉估算。专项测试读取六款赛车的双侧胎肩磨耗孔和九款车的湿胎局部反光。

`node wheel-check.cjs --race-tyres` 输出 `wheel-race-tyres.png`，并列展示 AMG ONE 的 Cup 2 R、Senna 的 Trofeo R 和 918 Spyder 的 Cup 2 轮组。脚本核对胎壁标签、主沟数、主沟位置和配方标识，并对右前轮胎面纹理采样。程序绘制的三种外胎肩切槽分别为每圈 36、24 和 44 条，数量和尺寸均为估算。

公路、历史及耐力车轮胎在车辆存续期间按规格共用程序画布。切换雨胎时保留干胎画布供换回时复用。每辆车最后一个轮胎材质释放时，清空这辆车缓存的全部轮胎画布。专项脚本逐车释放渲染列表，并在卸载车型后核对干胎和雨胎画布尺寸是否归零。

耐力和 GT3 轮组外缘的黄色安装对位漆线以气门嘴所在方向为中心，轮圈和胎壁各绘制一段。线宽约 4.5 毫米，颜色、位置及宽度为程序估算。漆线受污泥和轮缘擦伤影响，高速时按转角淡出。该记号用于表现装配细节，尚未模拟轮胎相对轮圈滑移。专项脚本核对轮圈、胎壁和气门嘴的角度，并在换胎时逐轮记录旧几何的释放次数。

同车静态轮胎按胎型、胎冠半径、轮圈半径、胎唇宽、胎宽及配胎型号复用几何。四只轮胎各自保留独立材质与变形参数。可切换雨胎的车保留独立几何，方便单轮换胎。专项脚本统计静态轮胎的顶点属性和索引缓冲区，将按车去重后的字节数与逐轮重复生成所需的字节数并列输出，未计入贴图或渲染开销。

制动盘的发光强度基于每轮温度和衰退程度。按制动功率的 75% 除以两面摩擦带面积估计平均热流密度，增强卡钳附近和沿周向分布的局部热斑。轮轴高速旋转时，每圈十一处的细热斑先于每圈七处的宽热斑衰减，径向热带和固定的卡钳附近热点仍然可见。此处的热斑分布由着色器估算，没有逐点求解热传导。

制动盘的颗粒由两层连续噪声生成，随像素覆盖范围和轮轴转角淡出。曝光时间采用与轮辐一致的 1/360 秒。与旋转方向平行的环形车削纹按像素覆盖范围淡出。公路和耐力车卡钳外侧采用弧形桥架，两侧有沿轴向延伸的加强筋，尺寸和高度按轮圈内径估算。

双层通风盘的两片摩擦面之间设有索引网格叶片。无孔盘按外径取 36 或 44 片直叶，划槽盘 48 片、沉孔盘 50 片、钻孔盘 56 片弯叶。钻孔盘的叶片随四圈钻孔的偏角变化。叶片数量、曲率和宽度为外观估算。原型车的三排碳盘风孔、方程式轮组、实心后盘和鼓刹沿用各自结构。转动时，盘面槽口和方程式风孔按曝光期间的切向位移衰减对比度，几何开口本身不会模糊。

轮辋内侧的圆周加工纹以轴向位置改变粗糙度和法线，高速旋转时保留同心纹路，减弱积灰颗粒的闪烁。金属颗粒、盘面开孔和外部轮辐高光共用车轮曝光时间，未模拟真实相机的滚动快门。

共用 `wheelBrake` 的盘式轮组在盘帽内侧生成轮毂背座与银色轴承环，外缘不超过盘帽半径，制动盘和轮辋之间留空。轴承环和背座的尺寸是造型估算。Fit 鼓刹后轮保留与卡钳座相连的固定背板。

`node wheel-check.cjs --vanes` 直接用 Node 创建 16 片左右对称的测试盘，无需浏览器。逐一测量每个进风口的径向可见深度与叶尖位置，在每个钻孔中心的两侧各偏移 0.2 毫米检查轴向视线，并核对 NSX-R 双面盘的六组错相槽深。缓冲区计数仅比较叶片自身的位置、法线和索引，不含完整刹车盘或整车。

`node wheel-check.cjs --vanes-all` 改用车库每款车的前后盘配置，在相同测试夹具上测量全部普通通风盘。该模式不创建轮圈、轮胎或车身。除鼓刹与现代方程式外，各款车再测量卡钳两端的内六角孔深与端面，含三排风孔的原型车碳盘和实心盘。方程式卡钳由 `--formula` 从两面分别探测。

公路与耐力车卡钳的内六角孔底比端面低 1.6 毫米，方程式卡钳两侧低 1.2 毫米。小型卡钳的弹簧端头偏离螺栓座，方程式卡钳螺栓避开最外侧的活塞凸台。孔深和安装位置均为游戏外观估算。

Civic Type R 参考[本田拆轮特写](https://automobiles.honda.com/-/media/Honda-Automobiles/Vehicles/2027/civic-type-r/VLP/Feature-Blades/Performance/Handling/2027-honda-civic-type-r-boost-blue-pearl-brake-calipers-m.jpg)，前轮红色卡钳采用白色 Brembo 字样，前盘帽安放十组紧固件，接触阴影随紧固件数量调整。后盘沿用十二组的视觉估值。字体轮廓、颜料、厚度、螺距和帽座截面均按视觉估算。

FL5 的轮圈样式参考[本田选装件展示照](https://automobiles.honda.com/-/media/Honda-Automobiles/Vehicles/2027/civic-type-r/VLP/Feature-Blades/Exterior-and-Interior/Accessories/2027-honda-civic-type-r-championship-white-profile-studio-m.jpg)。四轮采用十根直辐、双侧窄棱、黑色封顶螺母和红色 H 轮心。孔距与螺柱规格另见 [BONOSS FL5 适配表](https://www.bonoss.com/civic-type-r-fl5-wheel-spacers-guide-chz407.html)。螺纹未单独刻画，辐条宽度、弧度、轮心尺寸和表面色泽靠照片估算。

G80 M3 轮圈参考[宝马北美官方图片](https://bmw.scene7.com/is/image/BMW/BMW-MY27-M3-DI24_000224697-retouched?cropN=0.543,0.49,0.128,0.14&qlt=90&wid=620&fmt=jpg)的十根轮辐、五组镂空桥及蓝白轮心。分叉、倒角与桥宽根据透视图估计。保留原有金色碳陶瓷制动器配置，照片中的卡钳配色与此不同。

MX-5 选用马自达美国站的 [Club 原装轮圈](https://www.mazdausa.com/content/dam/musa/vehicle-assets/siteassets/vehicles/2027/mx-5-st/04-btv/001-trims/wheels/my26-MX5_Club-wheel.png)。八组深色双辐从轮毂附近分开，轮缘共十六个辐端，轮心为银色翼形标志。轮圈半径、四孔位置取规格表，辐条根部宽度、分叉角度、标记和气门嘴位置由图片估算。

在 `work` 目录运行 `node wheel-check.cjs --road-wheels` 可生成 `wheel-road-wheels.png`。画面是公路车九款前轮在独立灯光下的 WebGL 实时模型，便于比较轮辐形状、轮心、制动器和胎壁，未包含整车遮挡或赛道照明。

`node wheel-check.cjs --brakes` 输出 `wheel-brakes.png`。每一行以相同照明呈现右前轮在 80、780 和 940 摄氏度下的制动盘、盘帽和卡钳。功率分别指定为 0、76 和 152 千瓦，方便对比各档热斑。

Chiron 的卡钳外面采用深灰色弧形铸件和浅色 BUGATTI 字样，参考原厂风洞照片。字面与卡钳共享一次绘制，几何间距取 0.22 毫米。[2022 Super Sport 试车规格](https://www.caranddriver.com/reviews/a39979902/2022-bugatti-chiron-super-sport-by-the-numbers/)给出前后 16.5 和 15.7 英寸通风钻孔碳陶盘。按[普通 Chiron 数据](https://www.supercars.net/blog/2016-bugatti-chiron/)取前 420 × 44、后 400 × 33 毫米制动盘。普通款与 [300+](https://www.supercars.net/blog/bugatti-chiron-super-sport/)均列出前八后六活塞。盘厚与活塞数沿用同系资料估计，尚未找到该参数对应普通 Super Sport 的原厂数据。

Sport SV 按路虎提供的[车身侧视图](https://hips.hearstapps.com/hmg-prod/images/2024-land-rover-range-rover-sport-sv-115-65ce301017b4b.jpg)、[轮心近照](https://hips.hearstapps.com/hmg-prod/images/2024-land-rover-range-rover-sport-sv-128-65ce303aba8fb.jpg)和[前轮照片](https://hips.hearstapps.com/hmg-prod/images/2024-land-rover-range-rover-sport-sv-126-65ce303a72f32.jpg)选择 23 英寸碳纤维选装轮。五组双辐与轮缘、轮心使用同一套程序编织纹，前后使用黄色卡钳和简化 SV 标识。后卡钳字样、胎圈宽度、双辐转折及织物密度为估算。前后外胎肩分别内收 27 和 25 毫米，72 处横槽沿胎肩延伸，最大切深暂取 5.3 毫米。

`node wheel-check.cjs --suv-wheels` 在同一组灯光下分别渲染右前轮、轮心近照和拆轮后的卡钳。Urus 采用五道加强筋，Cayenne 采用两端带斜角的桥架，Sport SV 带侧肩加强块。加强筋的尺寸和布置、轮心背面的五瓣底座均为造型估算。

CT5-V Blackwing 按 [2022 年款实车前轮](https://hips.hearstapps.com/hmg-prod/images/2022-cadillac-ct5-v-blackwing-22-1628524499.jpg)设计五组双辐，每条主辐向外延伸一条细支撑。中心盖带四色盾徽，卡钳取红色。Corolla 选用 [2024 年 Nightshade 轮圈](https://hips.hearstapps.com/hmg-prod/images/2024-toyota-corolla-nightshade-wheel-101-64591f78357eb.jpg)的古铜色双辐与三椭圆轮心，沿用车库混动轿车的 18 英寸轮胎。上述轮圈的实际颜色受拍摄光线影响，辐面坡度、轮心高度、徽章比例由实拍估算。`node wheel-check.cjs --sedan-wheels` 生成 CT5-V Blackwing、RS 6 Avant 和 Corolla 的右前轮、轮心与卡钳对比图。

RS 6 Avant performance 参考 [2026 同代前轮实拍](https://hips.hearstapps.com/hmg-prod/images/2026-audi-rs6-avant-performance-137-692f1dca8e0b3.jpg)、[中心盖与螺栓特写](https://hips.hearstapps.com/hmg-prod/images/2026-audi-rs6-avant-performance-140-692f1dcba48d0.jpg)与[前卡钳特写](https://hips.hearstapps.com/hmg-prod/images/2026-audi-rs6-avant-performance-141-692f1dcbd73a3.jpg)。五组主辐在约 180 毫米半径处分叉，近景和远景沿用相同的 Y 形轮廓。黑色螺栓盖、四环轮心、带圆弧凸肩的红色前卡钳和白色字样均由程序绘制，尺寸和轮廓按实拍估算。轮辐计数在 220 毫米半径上取样，后卡钳没有套用前卡钳的字样。

`node wheel-check.cjs --alloy-gl` 用 WebGL 渲染 AMG ONE、Jesko Absolut、Chiron Super Sport、918 Spyder、Huayra BC、911 GT3 RS、Revuelto、MX-5、M3 Competition、RS 6 Avant performance、CT5-V Blackwing、SU7 Ultra、Taycan Turbo GT、Model S Plaid、EP9、IONIQ 5 N、Urus、Cayenne Turbo GT、Sport SV、Civic Type R、Golf GTI、MINI Cooper S、Fit Sport 和 Corolla 前后轮圈，检查湿润、污泥和碰撞共同引起的像素变化。另测量 Jesko 橙色轮心和前后轮可见面积差异。

`node wheel-check.cjs --electric-wheels` 输出 `wheel-electric-wheels.png`，对比 Taycan Turbo GT 等六款电动车和三款小型燃油车的右前轮。采用游戏轮组，使用独立摄影棚灯光。

`node wheel-check.cjs --electric-tyres` 输出 `wheel-electric-tyres.png`，对比 Taycan Turbo GT、Model S Plaid 和 IONIQ 5 N 的右前轮、胎冠与外胎肩。

Model S Plaid 的 T1 近景外胎肩围绕一圈生成 64 条台阶横槽，每条槽的截面与绘制纹路共用相位，按 4.8 毫米最大深度估算。内肩和中央横纹沿用程序凹凸贴图。`node wheel-check.cjs --road-channels` 测量横槽数量、深度、前后胎肩轮廓及胎圈座宽度。

IONIQ 5 N 轮组参考 [Car and Driver 试车图集](https://www.caranddriver.com/photos/g60608141/2025-hyundai-ioniq-5-n-test-gallery/)的[前轮](https://hips.hearstapps.com/hmg-prod/images/2025-hyundai-ioniq-5-n-116-663249f54f5d6.jpg)和[后轮](https://hips.hearstapps.com/hmg-prod/images/2025-hyundai-ioniq-5-n-121-663249f72b9fb.jpg)。五组双辐向轮缘再次分叉，窄银边和分段轮缘饰面为几何切面。辐条截面、分叉长度、轮心字形和饰边宽度按照片估算。

红色前卡钳采用白色 N 字外桥，轮心和卡钳共用手绘矢量轮廓。P ZERO PZ4 ELECT 的外胎肩沿每圈 32 处长槽、32 处短槽实际切入表面，最大切深按 5.1 和 3.5 毫米估算。长槽和短槽对齐同一套程序胎纹，后者宽度取前者的 53%。内侧和中部横纹保留凹凸贴图。`node wheel-check.cjs --road-channels` 在长槽、短槽及出口三个位置测量数量、深度和周向接缝。

`node wheel-check.cjs --performance-wheels` 以统一的独立摄影棚灯光渲染 911 GT3 RS、911 GT3 Touring、911 GT3 PDK、AMG ONE、Jesko Absolut、LaFerrari、Huayra BC、GT-R Nismo 与 SU7 Ultra 的右前轮，输出 `wheel-performance-wheels.png`。该预览复用游戏轮组，不代表赛道内环境光。

`node wheel-check.cjs --disc-gl` 用 WebGL 检查 911 GT3 R、LaFerrari、NSX-R、911 GT3 Touring 左右前盘的冷态与红热状态。射线沿轴向检查划槽、贯通孔、沉孔和倒角。每个贯通孔在内外摩擦面使用对称倒角，同一车辆相同尺寸的轮盘在组装时复用一次三角剖分结果。

`node wheel-check.cjs --heat` 在 Node 中为每辆车组装近景和远景轮组，检查每个转向节只有一个名为 `wheel-brake` 的材质实例。逐轮将制动温度从 510 摄氏度升至 950 摄氏度再降温，核对其余三轮的发光量保持为零。车轮罩下的制动盘照常更新，Fit 后鼓近景和远景均关闭发光。这些温度只用于核对显示效果。

盘面划线槽和沉孔的底面与侧壁使用同一个金属材质。由切深衰减盘面反射和发光，底部比边缘粗糙。钻透孔的侧壁通向双层盘之间的空腔，按到最近摩擦面的距离估计遮挡。专项脚本对冷盘和热盘的凹槽区域分别取样，比对正反面的可见切深，核实凹槽中心比相邻摩擦带暗。轮辐背面和轮辋内壁的环境光按与卡钳的相对方位衰减，使用近似遮挡。

`node wheel-check.cjs --dust` 输出 `wheel-dust.png`。每一列显示清洁、积尘和经过冲洗的右前轮，指定覆盖率分别为 0、0.93 和 0.23。游戏中 `brakes.js` 按每轮摩擦制动功累积 `brakeDust`，湿路行驶时随水量及车速衰减。盘式制动轮位的轮辋内壁与轮辐凹处更易积尘，外缘和擦伤处减少附着。积尘覆盖率与颜色为视觉估计。专项脚本在十款车上比较清洁、积尘和清洁复位后的像素。

轮辐高速旋转时，按 1/360 秒内的转角扩展高光分布，估计 24 毫米宽的轮辐扫过像素所占的时间。该效果只处理轮辐倾斜表面的镜面高光，保留轮廓和真实几何位置。专项脚本用八款车的右前轮，分别在静止和 86 米每秒的轮缘线速度参数下按相同角度序列取九帧，比较相邻帧轮辐相交区域的红通道差值平方和。测试照明及相机固定，结果仅适用于该取样条件。

盘式制动轮位使用带倒角的盘帽、十二组带垫圈的内六角固定件和轴孔。盘帽总成使用一个带索引和顶点色的网格，轮轴旋转时随盘面转动。固定件数量和 50 毫米轴孔直径是共用的视觉估算，未逐车测绘。鼓式制动轮位保留原结构。

盘帽外缘有环形切削纹和固定件周围的近似遮挡。盘帽与制动盘共用热源颜色，红色反光按距盘帽外缘的距离衰减，在 24 毫米以外消失。衰减范围为视觉估算。专项脚本在无环境光场景中单独渲染盘帽，验证冷盘时无残光、热盘时外缘出现反光、轴孔内侧保持暗部。

`mergeWheel` 按材质合并轮轴直属几何并保留索引。盘面和沉孔底部共享同平面的顶点，槽口倒角逐面保留独立法线。专项脚本累加各轮轴直属网格顶点属性和索引的字节数，再与相同三角形展开后的字节数比较。该统计范围不包括单独分组的胎体、盘帽、卡钳或车身。

多活塞固定式卡钳在盘面两侧建模壳体、活塞凸台和密封圈，单活塞浮动式卡钳保留内侧单个活塞和导向销。按卡钳长度调整弧形摩擦片及背板的圆弧角。专项检查在盘面两侧分别统计壳体顶点，确认两侧均有铸件。外形和尺寸按轮辋余量估算。

卡钳铸件合批保留原网格索引。挤出壳体和弧形背板按位置和法线合并重复顶点，容差为 `1e-7`。专项检查验证索引范围，统计位置、法线和索引的字节数，并与展开所有三角形所需的字节数比较。这一统计仅针对卡钳网格。

专项检查还为六种制动盘材质分别选取一个样本，关闭环境光并施加指定发光强度，用 WebGL 读取盘心、摩擦带内侧和中外圈的红色通道。比较松开制动、低速制动和高速制动时摩擦带绿色通道的均值和标准差，验证热斑的变化。

制动盘用径向和切向距离估计卡钳附近的环境光遮挡。遮挡宽度按卡钳类型选取，方向随轮轴转角反向补偿，使暗部保持在卡钳所在位置。该近似不依赖实时光追。专项脚本在环境光下单独绘制盘面，比较轮轴转动九十度前后卡钳下方和对侧盘面的亮度。

卡钳表面按铸件法向和距制动盘的距离估算遮挡与反光，同时加入近距离可见的铸造颗粒。盘面高温发红时，靠近盘面的壳体和桥架内侧会接收到红光。该着色近似共用每个制动盘的发光颜色，没有求解辐射热传导。专项脚本在无光照的独立场景中比较冷盘与热盘下卡钳的亮度。

`node wheel-check.cjs --calipers` 输出 `wheel-calipers.png`，展示 W11、Senna 与 Taycan Turbo GT 三款车的右前卡钳。每轮卡钳与轮圈读取相同的制动粉尘量。公路和耐力车卡钳按模型中的螺栓座和活塞盖位置增加沟槽遮挡及局部沉积，方程式卡钳按表面朝向与距盘面的距离估计沉积。湿润状态会随盘面红热程度衰减。图中三列粉尘输入分别为 0、0.93 和 0.23，末列的路面积水输入为 0.57。专项脚本按制动材料选取一只卡钳，读取 WebGL 像素核对积灰与清零后的色彩变化。

轮辋内壁沿制动盘周向显示近似反光，亮度随盘温、盘面距离和泥土覆盖量变化。卡钳一侧的红光受遮挡，轮轴旋转时遮挡方向保持固定。鼓式制动轮位不使用该反光。专项脚本在轮圈内侧比较冷盘、热盘及轮轴旋转 90 度时的亮度。

公路胎每条主沟沿周向布置八个高约 1.6 毫米的磨耗指示块。块顶沿胎冠方向长 7.4 毫米，底部长 12 毫米，宽度等于沟底宽。贴图按轮胎周长和各条沟的实际模型宽度换算。胎肩三角标记对准指示块，外侧胎唇上方有一圈保护条。磨耗过程中，着色器在保持外径不变的前提下抬高沟底和指示块。指示块数量、周向位置和轮辋保护条的断面为程序估算。

每轮的水膜、磨耗和胎温分别影响胎面的亮度与粗糙度。胎冠有抛光效果，胎肩在高温磨耗下出现偏蓝的橡胶颗粒，排水槽在有水时加深颜色并降低粗糙度。高温着色在 85 至 139 摄氏度之间渐变。视觉阈值为估算，物理抓地力仍按各类型的温度曲线计算。

胎肩局部温度和磨耗共同驱动颗粒状脱胶痕迹。近距离可见深色凹点和浅色边缘，转速较高、积水或视距增大时对比度降低。该着色效果跟随实时状态，未独立记录脱落橡胶的历史。专项脚本取八款车四个轮位分别测量磨耗胎肩在升温和降温后的明暗变化。

公路胎和雨胎的浅横沟随局部磨耗逐渐失去明暗对比及凹凸感。抱死磨平区域的浅横沟消退更快。剩余纵沟仍按网格实际深度显示。专项脚本比较新胎、磨耗胎和换新后的胎肩明暗变化。

胎面横向颜色与粗糙度由 `innerTemp`、`outerTemp` 和两侧磨耗量控制，公路胎主沟也按对应位置的磨耗深度抬升。沟槽边缘增设横向支撑环，避免把沟壁斜面法线插值到平坦的胎面。旧状态缺少分区数据时沿用平均胎温和平均磨耗。

三款现代方程式轮组按 `wetTyre` 切换光头胎与蓝色标记雨胎。雨胎使用每圈 48 组带偏移的定向排水纹，胎肩另有 48 条较短的横向支沟。前后分别设置四条及六条纵沟。纵沟在曲面胎冠下方切入约 6.5 毫米，沟底宽度取全胎宽的 1.9%，横向纹路由颜色与凹凸贴图生成。沟距、深度与截面均为视觉近似，未改变物理轮径。专项脚本测量纵沟两侧和沟深，核对切换前后的胎壁字样、配色、横沟数量、排水纹面积及光头胎顶点数。

现代方程式、GT3 和原型车雨胎纵沟在沟口下 0.55 毫米及沟底上 0.58 毫米增加折面，分别模拟沟口和沟底圆角。沟壁顶点按自身切入胎冠深度的比例随磨耗抬升。专项脚本核对每条排水纵沟两侧过渡点的位置和切入深度。过渡尺寸均为视觉估算。

GT3 和原型赛车同样按 `wetTyre` 切换胎面与胎壁字样。程序按左右安装侧镜像沟纹，每圈分别排布 52 或 48 组排水纹。断面宽度小于 320 毫米的轮胎使用四条纵沟，达到 320 毫米则增至六条。纵沟沿胎冠曲面切入约 6 毫米，横向切槽使用凹凸贴图。沟数和尺寸是设计估计，未改变物理轮径。专项脚本取 GR010、911 GT3 R、M4 GT3 和 GT-R GT3 对照雨胎方向、纵沟截面与切换还原。

GT3 和原型赛车在外侧胎壁显示 FL、FR、RL 或 RR 粉笔标记和对应的装饰条码，换雨胎后保留轮位标记。四个轮位使用同一个着色器，避免按轮位复制整张胎纹贴图。条码由程序生成，不含实际车辆或车队的标识数据。依据轮胎在快门曝光期间转过的角度，细条纹先合成灰色，粉笔字再衰减；标签底色仅沿周向展宽。

相同尺寸和型号的轮胎可以共用胎面贴图。切换干湿胎或卸载车辆时，最后一个使用该贴图的轮位负责释放 GPU 资源。专项脚本逐个切换四个轮位，检查仍在使用的贴图不会提前释放，并在卸载车辆时统计每张贴图的释放次数。

雨胎纵沟按胎冠曲率和胎宽计算沟底位置，随内外胎肩磨耗分别变浅。满磨耗时剩余沟深按 1.6 毫米估算。切回光头胎时重置沟深和曲率参数。该变化仅影响绘制，物理模块仍按每轮磨耗量与积水决定水滑程度。

驶过草地后，胎面按每轮 `dirt` 附着量显示棕色土粒。排水槽里的残留更明显，积水会让泥土变深。颗粒以胎面坐标定位并随轮胎滚动，距离较远时退化为平均色。泥土颜色和覆盖比例为视觉估算。专项脚本在十四款车的右前轮读取干净、干土、湿土、清除后的胎冠颜色。

轮缘和轮辐使用同一轮位的 `dirt` 和水膜数据。泥点沿径向拉长，在凹处和外缘更密集，覆盖处降低金属反射并增加粗糙度。轮毂中心保持干净。分布及色泽是视觉近似，未计算真实泥滴的抛射轨迹。专项脚本抽取四款轮圈，对比干净、沾泥和清洁后的像素，并检测轮心是否被污染。

各车型的胎壁与轮缘共用泥点的轮轴坐标，越靠近胎肩，泥点的覆盖率越高。胎肩逐渐过渡到随胎纹排列的细小土粒。方程式的条码、凸字和色环使用同一泥点分布，湿度也影响印刷层的反光。专项脚本在八款车的右前轮上分别取样，比较胎壁在干净、干土、湿土和清除后的颜色。

抱死后，胎冠按 `flatSpot` 和 `flatAngle` 在锁止位置形成局部平面，最大径向磨损 3.6 毫米，周边橡胶颜色变浅。平面随轮轴旋转，着色器会保留尚未磨穿的沟槽。车辆经过维修后由物理模块清除状态。

轮胎颜色贴图随转速沿圆周方向最多取五个样本，模拟 1/360 秒的曝光。若转角对应的位移不超过一个屏幕像素或一个纹理像素，则只采中心点。位移由一个像素增至两个时逐渐混入另外四个样本，胎色、水膜和刻槽高度共用过滤结果。采样范围上限为周长的 2.6%，低于 8 弧度每秒时关闭，超过 42 弧度每秒时凹凸强度衰减到原先的四分之一。采样只用于胎面材质，车轮其他零件保持几何旋转。速度阈值和曝光时间是视觉参数。

接地附近的胎面法线由两条变形后的切线重新计算，两条切线各取 0.3 毫米的差分步长。专项检查从胎底取样，比较轮胎卸载与两倍静载时胎面法线的纵向分量，并复测横坡与纵坡叠加的情况。接地平面跟随车架根节点的赛道路面姿态，四轮共用这一姿态，未引入路面逐点高程。

接地斑前后边缘采用二次曲线平滑衔接。加速及制动时，将纵向力投影到转向后的滚动方向，使胎底沿路面切线位移至多 6 毫米，轮胎离地后回到原位。位移上限来自程序估算，未标定胎体刚度。

物理模块提供 `contactLength` 时，程序用接地长度作为圆弦长度，取弦高估算胎底的压平深度。胎肩外扩和方程式胎壁鼓包按照 `hotPressureKPa / pressureKPa` 修正，倍率限于 0.75 至 1.35。接地面积或接地长度为零时卸载。车库等无实时胎压的场景按轮载估算。专项脚本对比 44 和 188 毫米接地长度下的胎底法向、低压时的胎壁轮廓和四轮独立的接地状态。

碰撞导致持续漏气时，胎壁下部会随 `pressureLoss` 逐步向外鼓起。基础鼓包在失压 10% 至 84% 之间平滑递增，幅度按胎壁高度估算，最高 21 毫米。随着失压加重，接地前后两段胎壁又会局部折弯，叠加幅度不超过 4 毫米，离地或维修后消退。这些形变是视觉估算，未模拟轮胎脱圈或骨架损伤。专项脚本测量八款车在失压 0%、45%、84% 及维修后的胎壁外缘。另用极低胎压、2.1 倍静载和正负 0.104 弧度外倾渲染胎底，检测接地面法线退化。

`node wheel-check.cjs --pressure` 输出 `wheel-pressure.png`，以相同视角观察 W11、911 GT3 R 和 Taycan Turbo GT 在不同失压程度下的右前轮。对照图使用 220 千帕初始表压，选取 90、136 和 192 毫米接地长度以展示轮廓的差别。

失压后轮轴高度和胎纹转速由 `rollingRadius` 决定。胎底着色器补偿滚动半径的变化，并沿路面法向约束最低高度。专项脚本对九款车的四个轮位各抽样三种胎压，用每像素 0.5 毫米的正投影测量最低点，覆盖正负 0.104 弧度外倾和轮轴旋转。测试路面为平面，未测量每个路肩凸起。

轮底的柔和接触阴影随接地长度、横纵向剪切位移、外倾和转向角更新，轮载减小时逐渐变淡，离地时隐藏。各轮位独立控制透明度并共用纹理。阴影使用平面近似，只影响高精度车辆。

胎冠和方程式独立胎壁使用变形后的离地距离估算 60 毫米范围内的环境光遮挡。轮载归零后移除附加遮挡。方程式胎肩与胎壁的连接环共用法线，左右胎肩各有 144 段。专项脚本核对各接缝法线和方向，比较轮轴旋转前后胎冠上、下两侧从卸载到受载时的亮度。

方向光阴影的深度通道复用可见轮胎、方程式胎壁和轮圈的顶点变形，保持轮载、失压及轮缘变形同步。专项脚本在失压状态下读取方向光实际投影贴图，与表面通道的可见轮廓比对，并检查卸载车辆时深度材质是否回收。

胎壁外侧沿轮缘受损方位显示擦痕，使用轮胎局部坐标生成磨白的橡胶、磨损的印字与细划线。擦痕宽度随 `rimDamage` 增大，湿润与泥土覆盖在擦痕上。当前物理输入只有每轮受损程度，凹痕方位由轮位决定。专项脚本在八款车的四个轮位分别测量受损区域、相反方位和维修后的像素变化。

轮圈损伤超过 0.48 后，外圈、轮胎、现代方程式轮盖和紧固座出现最大单侧 1.35 毫米的侧向跳动。距轴心 87 毫米以内不偏移。上述阈值与幅度为外观估算，游戏物理中的转向角和外倾角仍由悬架模型决定。专项脚本测量八车各轮位在受损、轮轴转过半圈及维修后的侧向轮廓。

现代方程式的胎壁沿接地方向外鼓，凸字、配方色环及条码随胎壁移动。每倍静载的最大鼓包量取轮缘至胎肩高度的 5%，上限 6 毫米，横向偏移取胎面侧移量的 62%。两个数值都是视觉估算。胎壁沿周向使用 144 段，与胎冠接缝对齐。专项脚本以每像素 0.5 毫米的比例从轮胎前方测量卸载、两倍静载、左右偏移、轮轴转动 90 度及复位后的轮廓。

`wheelSurface.js` 将轮载相对静态载荷的比例限制在 0 至 2.1 之间，用它计算接地侧的轮廓和胎肩外扩。胎面的横向偏移由车身纵向力和横向力按转向角反算，左右轮的轮轴局部方向相反。偏移至多 9 毫米。普通公路胎四条主沟初始深度约 7 毫米，Cup 2 三条主沟初始深度约 5.3 毫米，磨耗后均降至 1.6 毫米。这些形变只影响顶点着色器，不会改变物理模拟中的摩擦系数、轮径或离地高度。

在 `work` 下运行 `node wheel-check.cjs`，需要本机 Edge 和项目依赖。脚本遍历车辆和各轮位，测量装配、转向、轮轴旋转、制动盘及卡钳的外径和轮辐间隙。`seatSpecs` 记录装配回归车型的胎唇宽度和轮圈直径。脚本另对三款现代方程式车测量胎唇、轮缘与胎冠尺寸。轮辐或轮盖相对卡钳的轴向余量按几何包络估计，沿三角形边采样，步长至多 4 毫米。2 毫米是项目选取的检查阈值。另取十四款车的胎面单独通过 WebGL 绘制，比较零载与两倍静载时的像素覆盖量。该方法没有模拟机械公差、轮辋弹性或三角形之间完整的连续碰撞。
