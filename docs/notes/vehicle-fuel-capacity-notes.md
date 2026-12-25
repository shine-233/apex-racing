# 玩家车型油箱容量

玩家燃油模拟优先采用自定义油箱尺寸，其次读车型表，最后按车重估算。初始油量比例按最终容量计算。对手保持原容量算法，纯电车型不创建油箱。耗油曲线、车辆质量和比赛规则保持不变。

| 车型 | 标称容量 | 规格入口 |
| --- | ---: | --- |
| Koenigsegg Jesko Absolut | 72 L | [车型规格](https://www.koenigsegg.com/model/jesko-absolut) |
| Ferrari 458 Italia | 86 L | [车型规格](https://www.ferrari.com/en-EN/auto/458-italia) |
| Mazda MX-5 ND 2.0 | 45 L | [车主手册](https://www.mazdausa.com/static/manuals/2024/mx-5/contents/10020100.html) |
| Volkswagen Golf GTI 2022 | 50 L | [美国技术表](https://media.vw.com/assets/documents/original/14657-2022GolfGTITechnicalSpecsFinalv2.pdf)，13.2 美制加仑约 50 L |

规格入口本轮受网络限制未能重核。不同市场和年款的标称容量可能有差异。完成实现阶段后可运行 node vehicle-fuel-capacity-check.mjs。
