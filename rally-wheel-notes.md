# 铺装拉力轮组

四车保留项目原先的辐数、轮径、轮胎和制动配置。`rims.js` 用毫米记录轮辐截面，近景按全部截面建模，远景只取根部、中段和外端。轮心盖与轮辐细节均属外观估算，具体赛事车辆的轮圈、中心盖及螺栓规格仍待车队资料确认。

GR Yaris Rally1 的前后胎圈座宽均取 8 英寸，即 203.2 毫米。[Pirelli P Zero RA 配套表](https://www.pirelli.com/tyres/en-ww/motorsport/car/rally/products/p-zero-ra)将 8 英寸列入 235/40 R18 的适配范围，给出断面宽 225、胎面宽 210、外径 650 毫米。三项分别对应 `wheelFitment.js` 的轮胎总宽、`rallyTreads` 和轮胎外径。[FIA 2027 附录 J 第 262 条第 74 页](https://www.fia.com/system/files/documents/fia_app-j_262_2027_wmsc_2026.12.10_jt-mr_2.pdf#page=74)规定铺装赛用轮圈为 8 × 18 英寸。2024 年丰田资料确认了 18 英寸直径，具体分站轮宽仍按上述配套资料估算。

- GR Yaris Rally1 使用[丰田 2024 年资料](https://toyotagazooracing.com/wrc/cars/2024/)中的 18 英寸铺装轮组。银灰色十五辐和带红黑底色的 GR 字样参考 [OZ Superturismo TGR-WRT](https://www.ozracing.com/alloy-wheels/oz-racing/sport/Superturismo-TGR-WRT) 的多辐造型和碳纤维中心盖。OZ 页面对应市售轮圈，尚未核实比赛用车是否装有此盖。
- Impreza WRC 使用 [2001 年铺装规格](https://rallycars.com/cars/subaru-impreza-wrx-turbo-competition-version-2001-tarmac-spec-wrc-car/myspecs/)中的 8 × 18 英寸轮圈。沿用项目金色十辐和纵向加强筋，中央采用深色凹座、缎面环和六角件。2005 年车型外观与 2001 年轮组尺寸有年份差异。
- Quattro S1 沿用项目根据 [1985 年车型资料](https://www.supercars.net/blog/1985-audi-sport-quattro-s1/)选取的 9 × 16 英寸轮圈。十二根轮辐的交替偏移、外圈紧固件和银色中心凸台按项目造型估算。远景保留交替方向。
- Delta Integrale 采用 [1990 年铺装规格](https://rallycars.com/cars/lancia-delta-integrale-car/lancia-delta-integrale-16v-competition-version-tarmac-spec-1990/myspecs/)中的 9 × 17 英寸轮圈。白色平盘、两组红条、十六个外端开口和 OZ 中心字样以项目引用的 [OZ Rally Racing](https://www.ozracing.com/alloy-wheels/oz-racing/sport/rally-racing) 为造型参考。中心盖图案及比例为简化设计。

远景将 GR 盖上的右半块红色底板和 Delta 白盘上的十二条红色短纹合入原有轮圈网格，省去字形和单独的标记材质。两款车左右轮共用几何，车外观察时的色块方向保持一致。

Quattro 的外圈紧固件按十二等分排列。模型使用半径 5.8 毫米的垫圈，气门嘴底座半径 8 毫米。气门嘴从第一颗螺栓旁沿轮缘移开 5.4°，两者中心距约 17.15 毫米，边缘间隙约 3.35 毫米。这个角度按模型所需间隙选取，实车位置未核实。

`node wheel-check.cjs --spokes 40 41 42 43` 检测两侧前后轮的轮辐、中心盖和制动间隙。`--distant` 检查远景轮心、红色标记和各辐两侧的开口。`--alloy-gl` 覆盖上述四车前后轮的材质响应。
