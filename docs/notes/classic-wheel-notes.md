# 经典赛车轮圈

- [本田 MP4/4 原厂档案](https://global.honda/en/F1/machine/1988_McLarenHondaMP44/)给出 13 英寸轮圈和前 11.75、后 16.3 英寸的轮胎标称宽度。档案未注明轮胎测量位置。模型取 298.45 和 414.02 毫米作为胎面宽度，轮胎完整断面宽度暂估为 310 和 457 毫米。项目采用六辐深色轮圈，距轴心 126 毫米处辐宽约 28 毫米。
- [1978 年 FIA 附录 J](https://historicdb.fia.com/sites/default/files/regulations/1439540446/appendix_j_1978.pdf#page=59)列出 13 英寸后轮圈。[Lotus 79 资料](https://fr.wikipedia.org/wiki/Lotus_79)作为车型背景。项目保留四辐轮圈和前 9、后 18 英寸估算宽度。

- [Porsche 917](https://supercarnostalgia.com/blog/porsche-917) 的早期记录为 15 英寸五辐镁合金轮圈，采用中央锁止。项目保留 917 K 前 9.5、后 14 英寸的估算安装宽度和轮辐中央加强筋。
- [Ford GT40 Mk II](https://supercarnostalgia.com/blog/ford-gt40-mk2-66) 使用 15 英寸 Halibrand 中锁轮圈，前 8、后 12 英寸宽。八根细辐和辐腰形状沿用项目视觉估算。
- [Ferrari 330 P4](https://supercarnostalgia.com/blog/ferrari-330-p4-and-330-p3/4) 使用 15 英寸 Campagnolo 铸镁轮圈，资料给出的宽度为前 10.15、后 12.15 英寸。模型保留五根宽辐、两侧加强筋和三翼锁帽。

五个车型按独立的毫米截面生成近景和远景轮辐。远景轮缘加深到轮辐外端，前后轮安装面深度、辐腰宽度与方程式赛车辐数沿用项目估计。`node wheel-check.cjs --spokes 3 5 12 13 14` 测量辐数和辐腰宽度。`node wheel-check.cjs --distant` 检测远景开口、内圈接合位置与前后轮凹度。
