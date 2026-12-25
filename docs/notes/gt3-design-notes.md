# 992 GT3 RS 车身建模记录

本次只调整车库 33 号公路版的外观。保时捷 [2022 年 8 月首发资料](https://newsroom.porsche.com/en/2022/products/porsche-911-gt3-rs-world-premiere-29177.html)和下表照片用于判断造型及部件关系。游戏中的曲面、字形、网格与材料由程序生成，没有嵌入原厂影像或使用其他游戏的模型。

| 原厂照片 | 在模型中的用途 |
| --- | --- |
| [正侧](https://newsroom.porsche.com/.imaging/mte/porsche-templating-theme/teaser_720x406x2/dam/pnr/2022/Products/911-GT3-RS-Premiere/Studio/direct_side_highres.jpeg/jcr:content/direct_side_highres.jpeg)和[后侧](https://newsroom.porsche.com/.imaging/mte/porsche-templating-theme/teaser_720x406x2/dam/pnr/2022/Products/911-GT3-RS-Premiere/Exterieur/_AKOS5087_edit_V02_highres.jpeg/jcr:content/_AKOS5087_edit_V02_highres.jpeg) | 车门折线、后肩起伏、后轮前方导风口、红色拉花和深色翼端板 |
| [正前](https://newsroom.porsche.com/.imaging/mte/porsche-templating-theme/teaser_720x406x2/dam/pnr/2022/Products/911-GT3-RS-Premiere/Studio/direkte_front_V1_1507_LR_highres.jpeg/jcr:content/direkte_front_V1_1507_LR_highres.jpeg)和[俯视](https://newsroom.porsche.com/.imaging/mte/porsche-templating-theme/teaser_720x406x2/dam/pnr/2022/Products/911-GT3-RS-Premiere/Studio/4_front_high_V3_1507_highres.jpeg/jcr:content/4_front_high_V3_1507_highres.jpeg) | 单中央散热器、两侧连续导流面、前盖双出口与四点灯组 |
| [侧向转向灯](https://newsroom.porsche.com/.imaging/mte/porsche-templating-theme/teaser_720x406x2/dam/pnr/2022/Products/911-GT3-RS-Premiere/Exterieur/Blinker_highres.jpeg/jcr:content/Blinker_highres.jpeg)和[前翼子板](https://newsroom.porsche.com/.imaging/mte/porsche-templating-theme/teaser_720x406x2/dam/pnr/2022/Products/911-GT3-RS-Premiere/Exterieur/_AKOS5082_edit_V02_highres.jpeg/jcr:content/_AKOS5082_edit_V02_highres.jpeg) | 侧灯装在前轮之后的导风片支架上，使用静态琥珀色表面 |
| [尾部字标](https://newsroom.porsche.com/.imaging/mte/porsche-templating-theme/teaser_720x406x2/dam/pnr/2022/Products/911-GT3-RS-Premiere/Exterieur/_AKOS5287_edit_V01_highres.jpeg/jcr:content/_AKOS5287_edit_V01_highres.jpeg)和[牌照框](https://newsroom.porsche.com/.imaging/mte/porsche-templating-theme/teaser_720x406x2/dam/pnr/2022/Products/911-GT3-RS-Premiere/Exterieur/Abgasanlage_highres.jpeg/jcr:content/Abgasanlage_highres.jpeg) | 灯带下方的立体字母、贴合后围的红色型号字样与虚构牌号 S RS 992 |
| [尾翼近照](https://newsroom.porsche.com/.imaging/mte/porsche-templating-theme/teaser_720x406x2/dam/pnr/2022/Products/911-GT3-RS-Premiere/Exterieur/_AKOS5487_edit_RUNTER_V01_highres.jpeg/jcr:content/_AKOS5487_edit_RUNTER_V01_highres.jpeg)和[风洞照片](https://newsroom.porsche.com/.imaging/mte/porsche-templating-theme/teaser_720x406x2/dam/pnr/2022/Products/911-GT3-RS-Premiere/Aerodynamics/_F1A4572_highres.jpeg/jcr:content/_F1A4572_highres.jpeg) | 固定主翼、活动上翼、侧板和车尾的明暗层次 |
| [正后方](https://newsroom.porsche.com/.imaging/mte/porsche-templating-theme/teaser_720x406x2/dam/pnr/2022/Products/911-GT3-RS-Premiere/Studio/direct_back_highres.jpeg/jcr:content/direct_back_highres.jpeg) | 尾灯上方的小鸭尾只覆盖约一半车宽，两个外角收进车身后肩，边缘与车漆同色 |

## 尺寸与简化

沿用车库设定的轴距 2.457 米、车长 4.572 米和车宽 1.900 米。原厂说明确认前胎 275/35 R20、后胎 335/30 R21，后侧开口只用于导流。导风口深度、翼片宽度、灯腔分区、颜料反光和字形都根据照片估算。扇形反射面靠折面产生高光，未模拟光学折射。导风片和进气口只体现造型，不参与车辆受力计算。项目原来的制动灯控制、活动尾翼连杆和悬挂模型保持不变。

## 编辑说明

`gt3-profile.js` 定义后肩、车门下凹曲面和导风口坐标。`gt3.js` 负责车身装配、轮拱接缝法线和 C 柱下缘的切线过渡。`gt3-detail.js` 包含 RS 专属格栅周围的导流面、轮拱导流片、前灯光学面、徽章与牌照。红色车门贴膜继续由 `gt3-stripe.js` 切出字形，车漆能透过字形空白处显露。外部车身和驾驶舱引擎盖共用 `gt3Outlets()`。车身处在 Three.js 的局部米制坐标系，向右为 +X，向上为 +Y，向后为 +Z。程序使用标准材质、独立网格和规则控制点，整车 Blender 导出流程可在运行时合批前取得这些部件。

下表列出细调位置所用的源网格名。Blender 导出时可能按材料和用途重新分组。模型在装配末尾会按车长修正前后悬，下列数值均为修正前的建模参数，按原厂照片估算。

| 部件 | 调整方式 | 同步关系 |
| --- | --- | --- |
| `rs-ducktail` | `gt3.js` 中的 `sectionRows` 依次给出曲线比例、纵向位置和相对机盖高度。弧顶约宽 1.04 米，最高点高出机盖约 55 毫米。 | 小鸭尾随车身固定，升降机构只驱动上方活动翼。 |
| `rs-quarter-duct` 和 `rs-quarter-bezel` | 在 `gt3-profile.js` 一起调整 `ventBottom`、`ventRise`、`ventCenter` 和 `ventBreadth`，当前开口从 0.533 米升至 0.762 米。 | 开口底板、饰圈和车漆凹面使用同一轮廓。调整边缘时要给上方肩线和下方轮拱留出间隔。 |
| `rs-front-sideblade`、`rs-rear-sideblade` 和 `rs-sideblade-foot` | 在 `gt3-detail.js` 的 `rsSideBlade()` 中调整曲率和向外伸出的距离。 | 脚座外沿与翼片底边共用控制点，内沿向门槛或后围收拢。两根支架连接内壁，前侧灯跟随上支架。 |
| `rs-vinyl` | 在 `gt3-detail.js` 中调整 `rsStripe()` 的投影，字形由 `rsMark` 和 `rsCuts` 定义。 | 远景用连续色带代替字形。改变贴膜高度时要保留与门缝和翼片的间隙。 |
