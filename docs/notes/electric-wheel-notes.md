# 电动车近远景轮圈

`rims.js` 中近景轮辐和远景轮辐从同一份截面表生成。远景简化倒角，使用顶点颜色表现切削面。下列截面位置、宽度及表面色泽均根据照片估计。

- [小米 SU7 Ultra 赛道套装](https://www.xiaomiev.com/ultra)参照[轮圈展示图](https://s1.xiaomiev.com/activity-outer-assets/0328/images/su7_ultra_20250227/pc/23-1.jpg)，采用五组 U 形辐，远景保留黄色轮缘。
- [Taycan Turbo GT](https://newsroom.porsche.com/en_AU/2024/products/porsche-taycan-turbo-gt-product-highlights-37958.html)采用五组 Y 形细辐，双辐沿半径向外分开，保留切削面与深色侧壁。
- IONIQ 5 N 参照 [Car and Driver 试车图集](https://www.caranddriver.com/photos/g60608141/2025-hyundai-ioniq-5-n-test-gallery/)，五组双辐在轮缘附近再次分叉。远景保留十组外侧开口和带红色斜线的轮心标识。

- [Model S Plaid Arachnid 轮圈](https://tsportline.com/blogs/tesla-aftermarket-support/the-tesla-model-s-long-range-plaid-wheel-guide-jun-2021)按五组向外加宽的双辐建模。远景保留内收轮缘与轮心字标，轮辐边缘在近景采用弧形过渡。
- [蔚来 EP9](https://www.nio.com/en_US/ep9-experience)选用 19 英寸赛道轮组。近远景都采用五块碳纤维镶件。镶件外形及安装位置为估算，远景将切削面和镶件的明暗差异写入顶点颜色。

`node wheel-check.cjs --spokes 47 48 49 50 51` 检查近景轮辐与制动器的间隙，`node wheel-check.cjs --distant` 核对两轴两侧的轮辐、开口、黄色轮缘、碳纤维镶件及轮心标识。
