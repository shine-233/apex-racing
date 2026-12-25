# RB19、SF-24 与 W11 的翼面与支架

从跟车视角可先看排气管上方。RB19 和 SF-24 的尾翼由中央支柱跨过排气管，SF-24 的拱架两侧多出一对短翼。W11 用双支柱，端板下方有三片错开的导流片，顶端有四个锯齿切口。正面看，W11 五层前翼的外段先升高再向翼尖收低，端板后缘内收。RB19 的四层前翼外段较低，端板后下角另加一片小翼。SF-24 保留已有四层翼面、端板及其高清附件的安装坐标。

## 公开资料与取舍

- [Motorsport.com 的 RB19 赛季技术回顾](https://www.motorsport.com/f1/news/f1-tech-review-red-bull-design-secrets/10563204/)记载了前翼端板后下方的小翼、中央支柱座、较浅的勺形尾翼以及新加坡站的开放式翼尖。游戏用前缘凹口简化翼尖，保留活动襟翼所需的连续支撑面。
- [SF-24 首发技术解析](https://www.motorsport.com/f1/news/f1-ferrari-new-f1-design-details/10575432/)描述中央单支柱和勺形主翼。[墨尔本站技术解析](https://www.motorsport.com/f1/news/ferraris-simple-f1-design-tweak-red-bull/10591862/)说明小翼安装在弧形排气管护罩两侧。游戏中的前翼末端沿用现有连接方式，以兼容 `sf24-blender.py` 和现有高清件。
- [Racecar Engineering 的 W11 解析](https://www.racecar-engineering.com/cars/mercedes-w11/)描述前翼外段降低与端板弯曲后缘。[Motorsport.com 的 W11 尾翼解析](https://www.motorsport.com/f1/news/mercedes-rear-wing-details-analysis/4787689/)说明常用双支柱、端板锯齿、上洗导流条与三片悬垂导流片的布局。

以上资料用于确定造型特征。不同分站的外观细节合并在同一车模中。按游戏坐标估计，主翼前缘从中心到翼尖的高差分别为 RB19 51 毫米、SF-24 76 毫米、W11 12 毫米。两款中央支柱的厚度分别为 22、28 毫米，拱脚中心距 226 毫米，由现有横翼支座决定。W11 的锯齿数量、切口深度和导流片尺寸同样是模型参数。未使用车队图纸、实车扫描或风洞数据。翼面只参与渲染，保留原有气动参数、减阻行程、雨灯及发动机罩。

## 性能和复验

翼面、端板和支架在建车时生成，沿用现有车漆、碳纤维和黑色材质，随车身合批。主翼高差、支柱数量和端板轮廓近远景一致。远景降低曲面采样，省略 RB19 前端板小翼、W11 上洗导流条和前端板外侧细节。活动襟翼继续用独立铰轴，每帧只更新原有的减阻机构。

统一验收时在工作目录运行以下命令。

```sh
node formula-wing-packages-check.mjs
node bodyfit-check.cjs 1 2 4
node bodyfit-check.cjs --low 1 2 4
node formula-wing-joints-check.mjs
node formula-engine-cover-check.mjs
node formula-rival-rig-check.cjs
```

新增用例从实际网格读出近远景前翼高度和尾翼高差，以射线检查端板缺口和中央支柱接合，覆盖排气净距、车身范围、材质复用及车型切换后的铰轴独立性。用例给有车型专名的翼面附件设置近景 1700、远景 300 个三角面的预算，包含替换的旧零件，未计入共用翼面、端板和饰边。预算用于约束几何复杂度，帧率需在目标设备上另测。现有装配用例继续覆盖主翼及活动端盖与端板的间隙和前翼支架接触。
