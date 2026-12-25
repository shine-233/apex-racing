# Ferrari 458 Italia 车身建模说明

车库 34 号位使用双门硬顶 458 Italia。[法拉利原厂车型页](https://www.ferrari.com/en-EN/auto/458-italia)给出的长、宽、高分别为 4527、1937、1213 毫米，轴距 2650 毫米。车库将前轮距设为 1672 毫米，后轮距设为 1606 毫米。前后轮外半径分别按 336 和 357 毫米建模。

## 参考与取舍

| 原厂参考 | 建模依据 |
| --- | --- |
| [车身设计一](https://cdn.ferrari.com/cms/network/media/img/resize/5db98e9b8c92940b3a3de720-ferrari-458-italia-design-focus-1?width=1440)、[二](https://cdn.ferrari.com/cms/network/media/img/resize/5db98ebab6fd1830814db970-ferrari-458-italia-design-focus-2?width=1440)、[三](https://cdn.ferrari.com/cms/network/media/img/resize/5db98edf8c92940b3a3de72e-ferrari-458-italia-design-focus-3?width=1440) | 长前盖、顺着前轮拱延伸的灯组、后肩、车门向后下落的折线，以及双圆尾灯和中央三排气的相对位置。 |
| [空气动力学一](https://cdn.ferrari.com/cms/network/media/img/resize/5db97cbb48ab400ab4448716-ferrari-458-italia-aerodynamics-focus-1?width=1440)、[二](https://cdn.ferrari.com/cms/network/media/img/resize/5db97cdd48ab400ab444871f-ferrari-458-italia-aerodynamics-focus-2?width=1440) | 车鼻中央开口、左右导流翼片、后翼子板顶部冷却口和后轮前方的底板风道。翼片采用静止状态的弧度。 |
| [发动机](https://cdn.ferrari.com/cms/network/media/img/resize/5db978a98c92940b3a3de285-ferrari-458-italia-engine-focus-1?width=1440)和[内饰](https://cdn.ferrari.com/cms/network/media/img/resize/5db99219900e4a3e9eba6ec9-ferrari-458-italia-interior-focus?width=1440) | 透明后盖下的红色进气歧管、两侧管路和隔热板，以及车外视角可见的棕色座椅、黄色转速表和方向盘。 |

曲面控制点、翼片厚度、灯组内部间距、徽章和反光材质根据原厂照片估算。车灯使用独立罩片与分层反射面，近景每侧布置 20 个日行灯发光点。翼片与风道只表现外观，未计算受力变形或冷却流量。发动机仅建出透过后盖能看到的部分。

## 编辑和导出

Three.js 局部坐标以米为单位，轴距中点为纵向原点，向右为 +X，向上为 +Y，向后为 +Z。装配阶段按车库车长修正前后悬，源码内的前后端位置是修正前的参数。Blender 导出应在运行时合批前提取可编辑网格，使用装配完成后的顶点和法线，避免重复缩放前后悬。

风挡、侧窗和发动机玻璃共用车库的夹层玻璃材质与雨水着色器。各自的顶点颜色负责边缘渐变。近景外饰和座椅壳共用斜纹碳纤维材质，纤维密度约每米 330 束。车轮由车库单独装配，前后制动盘直径为 398 和 360 毫米，厚度为 36 和 32 毫米。导出时应从轮组提取制动盘、盘帽和卡钳，车身只保留轮拱和内衬。

| 文件 | 调整位置 | 关联部件 |
| --- | --- | --- |
| `ferrari458-profile.js` | `bodySections`、`glassSections`、`lampUV` 和 `windowUV` | 车身和驾驶视角共用前盖、风挡和后视镜安装点。前灯凹面与灯座共用截面。 |
| `ferrari458.js` | `coach-deck`、`wheel-fender`、`ferrari458-bumper-return` | 相邻车身分段在同一横截面衔接。轮拱与肩线在装配阶段对齐，前后围与侧板共用接缝位置和法线。 |
| `ferrari458.js` | `covered-head-bed`、`covered-head-cover`、`ferrari458-led-reflector`、`ferrari458-brake-ring` | 保留前灯半透明罩、日行灯、制动灯的独立材质及运行时灯光控制。 |
| `ferrari458.js` | `ferrari458-engine-cover`、`ferrari458-v8-plenum`、`ferrari458-diffuser` | 发动机高度以同一后盖曲面为基准。排气口、反射器和扩散器跟随后围曲面。 |
| `ferrari458-detail.js` | `italiaDoor`、`italiaFoot`、`italiaButtress`、`italiaHeatShield` | 门缝、门把手、翼子板徽章、侧标、底部冷却口、后肩开口与隔热板分别建模。 |
