# 小型车轮圈和制动盘

下表尺寸为盘外径 × 新盘厚度，单位为毫米。表中车型均采用前通风盘和后实心盘。轮组及制动热模型使用 `brakes.js` 的 `compactBrakes` 数据。

|车型|前盘|后盘|参考资料|
|---|---|---|---|
|39 MX-5 ND 标准制动器|280 × 22|280 × 9.5|[Mazda 2024 规格表第 10 页](https://news.mazdausa.com/download/2024+MX-5+Spec+Deck.pdf#page=10)、[前盘](https://www.mx5manual.com/page.html?docid=SH13150)和[后盘](https://www.mx5manual.com/page.html?docid=SH13151)维修资料。前后均采用单活塞卡钳。|
|55 Civic Type R FL5|350 × 32|305 × 11|Paragon 列出了适配 FL5 的[前盘](https://paragonbrakes.com/2-piece-rotors-front-honda-civic-type-r-fk8/)和[后盘](https://paragonbrakes.com/2-piece-rotors-rear-honda-civic-type-r-fk8/)，使用产品规格栏所列公制尺寸。仅参考尺寸，未套用改装盘的开槽和分体结构。|
|57 MINI Cooper S F66 JCW Trim|335 × 30|280 × 10|[DIXCEL](https://www.dixcel.co.jp/sx/idr.php?maker=MINI&querystr=F66) 的 Disc Rotor 分类下选择 22GD20 COOPER S 和 JCW TRIM，前盘 1218449 的规格页标注 V、335、30，后盘 1258560 标注 S、280、10。|
|59 Corolla|275 × 22|259 × 9|[丰田美国 2022 车型手册第 18 页](https://www.toyota.com/content/dam/toyota/brochures/pdf/2022/corolla_ebrochure.pdf#page=18)标注 10.8 和 10.2 英寸。[PartsAvatar](https://partsavatar.ca/2022-toyota-corolla-brake-rotors) 列出了[后盘 08.A534.31](https://www.bremboparts.com/europe/en/catalogue/disc/08-a534-31)。前盘采用[同尺寸 09.A535.11](https://www.bremboparts.com/europe/en/catalogue/disc/09-a535-11)的 275 × 22 毫米估值，具体年款适配尚未确认。|

FL5 参考[本田侧视图](https://automobiles.honda.com/-/media/Honda-Automobiles/Vehicles/2027/civic-type-r/VLP/Feature-Blades/Exterior-and-Interior/Accessories/2027-honda-civic-type-r-championship-white-profile-studio-m.jpg)。十根直辐在轮心处加宽，近景有双侧窄棱，远景保留黑底红 H。MINI 参考 [Car and Driver 试车图集](https://www.caranddriver.com/photos/g62347965/2025-mini-cooper-s-test-exterior-gallery/)。五组双辐从轮心折向两侧，近景保留切削面和轮缘银弧，远景保留折角、深色侧面和红色轮心圆环。两车的近景和远景共用截面数据，远景各取四个截面。轮辐宽度、弧度、厚度和轮心图案均为照片估算。

MX-5 参考 [Mazda Club 轮圈图](https://www.mazdausa.com/content/dam/musa/vehicle-assets/siteassets/vehicles/2027/mx-5-st/04-btv/001-trims/wheels/my26-MX5_Club-wheel.png)，八个辐根从轮心分成十六个辐端，远景保留翼形标志。Golf GTI 参考 [2022 年试车近照](https://hips.hearstapps.com/hmg-prod/images/2022-volkswagen-golf-gti-115-1620849066.jpg)，轮圈由五组弯辐和偏置短边构成。近远景使用相同的辐条偏角与轮心字样，左轮与右轮镜像。弯曲角度和切削宽度根据照片估算。

Corolla 轮圈参考 [2024 年 Nightshade 图片](https://hips.hearstapps.com/hmg-prod/images/2024-toyota-corolla-nightshade-wheel-101-64591f78357eb.jpg)，采用古铜色双辐和三椭圆轮心。Fit Sport 参考 [2018 年 HFP 展示车图片](https://hips.hearstapps.com/hmg-prod/amv-prod-cad-assets/wp-content/uploads/2017/08/2018-Honda-Fit-FD-210.jpg)，十条轮辐中有相邻两条带红色饰带。饰带为展示车外观选择。两车远景使用与近景相同的轮辐路径，并简化轮心标志。
