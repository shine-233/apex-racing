# APEX 极点赛车

APEX 是为自制手柄开发的 WebGL 2 赛车游戏。62 种车辆配置、49 条路线，支持计时、弯道练习与六车竞速。车身、座舱、道路和音效由代码生成。

## 直接游玩

在 [Releases](../../releases) 下载 `APEX.html`，用开启硬件加速的 Edge 或 Chrome 打开。游戏可离线运行。按手柄任意键唤醒，进入手柄设置确认轴、按钮与振动。键盘使用 W、S 和 A、D 驾驶，C 切换视角。

建议先试计时挑战。在「路况与驾驶辅助」中选择「弯道练习」，到沃特金斯格伦练习 Inner Loop 或到拉古纳塞卡练习 T8 螺旋弯。首个残圈不记录为最佳成绩。

## 构建与测试

使用 Node.js 24 和 npm。在仓库根目录运行以下命令。

```sh
npm ci
npm run build
```

打开 `dist/APEX.html`。修改源码后重新构建。运行 `npm test` 检查模型、车辆和路面，`node route_check.mjs all` 检查路线。安装 Microsoft Edge 后可以运行 `npm run browser` 和 `node practice-check.cjs dist/APEX.html`。手柄自动化测试模拟浏览器输入，实体设备的校准、振动和延迟需另行测量。

## 小体积离线版

在 `npm run build` 后运行 `node compact-build.cjs`，生成 `dist/APEX-compact.html`。也可以下载 Release 中的 `compact-build.cjs`，用 `node compact-build.cjs APEX.html` 直接压缩已发布的标准版，无需安装 npm 依赖。

压缩版保留全部车型、赛道和许可说明，打开时用浏览器的 `DecompressionStream` 解压内嵌脚本。它节省下载和磁盘空间，启动时会额外使用临时内存，游戏中的模型精度及内存需求与标准版相同。如果浏览器无法解压，请使用标准版。两个文件路径可能使用不同的本地存档，切换前可导出手柄配置。

运行 `node offline-drive.cjs dist/APEX-compact.html` 和 `node practice-check.cjs dist/APEX-compact.html` 验证离线驾驶与弯道练习。

## 协作

建议每项改动单独提交拉取请求，附车型、赛道、干湿路况、复现步骤及测试结果。画面改动可附同位置前后截图。生成的单文件游戏作为 Release 附件发布。

| 模块 | 入口 |
| --- | --- |
| 车库与比赛 | `main.js`、`design.css` |
| 手柄 | `controls.js`、[校准说明](controller-notes.md) |
| 车辆与物理 | `models.js`、`drive.js`、[动力学说明](physics-notes.md) |
| 路线与场景 | `layouts.js`、`mapped-course.js`、`terrain.js`、[路线说明](track-notes.md) |
| 光照与车损 | `reflections.js`、`crumple.js`、[反射说明](reflection-notes.md)、[车损说明](damage-notes.md) |

车辆尺寸和场地细节含估算值。反射使用屏幕空间光线追踪及局部几何求交。详见[数据与许可](CREDITS.md)、[参考资料](reference-notes.md)和[地图许可](circuits.LICENSE)。
