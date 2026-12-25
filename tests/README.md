# APEX 检查入口

在源码根目录安装锁定依赖后使用 Node.js 24。个别检查直接导入 TypeScript，完整集合需要支持去除类型语法的 Node.js。项目的最低运行时版本只适用于游戏构建等兼容命令。

## 日常命令

| 命令 | 用途 |
| --- | --- |
| `npm test` | 全部常规 Node 检查，含全车加减速、赛道模拟和车辆性能 |
| `node tools/check-suite.cjs --groups` | 列出分组与文件数量 |
| `node tools/check-suite.cjs --list pad race` | 列出手柄和比赛文件，便于复跑单个脚本 |
| `npm test -- pad race` | 合并两组并去重 |
| `node tools/check-suite.cjs baseline` | 按原始 254 个文件复跑 |
| `node tools/check-suite.cjs added` | 只运行原始清单以外的 Node 文件 |
| `node tools/check-suite.cjs --concurrency=2 > node.tap` | 减少同时运行的进程，保存纯 TAP 输出 |
| `node tools/check-suite.cjs --list external` | 列出需单独执行的浏览器或平台检查 |

分组为 `pad` 手柄和踏板、`physics` 动力学和轮胎、`race` 比赛和练习、`tracks` 赛道与场景、`cars` 车身和座舱、`graphics` 渲染与天气、`ray` 光线计算、`assets` 资源与 API 资料。未归类的新增文件进入 `other`，仍参与 `all`。多个名称取并集。

默认并发 4。程序固定用源码根目录作为工作目录，直接把文件列表传给 Node 测试运行器。任一项失败时保留运行器的非零退出码。参数、文件清单或进程启动错误返回 2。可用环境变量 `APEX_FILE` 覆盖默认的 `dist-offline/APEX.html`，相对路径按源码根目录解析。

## 结果与依赖

原始 TAP 报告中 254 个文件共生成 474 个用例。基准清单固定文件名，文件内容继续随开发更新。新增或删除子用例都会影响 TAP 计数。文件数由 `--groups` 给出，用例数、失败和跳过数量以报告结尾为准。

- 保留原始 `hd/` 与 `hd/variants/` 中的模型和地形。需要验证合并后的驾驶舱时先运行 `npm run build`。缺少 `dist/hd/` 的对应 GLB 会让 PDK 检查跳过有关子用例。
- `simulate.cjs` 会使用 esbuild 写入 `qa/`。请避免同时运行两份全套模拟。
- 单独执行列表中的文件即可定位故障。例如 `node --test tests/race-intervals-check.mjs`。仅对脚本自行提供的选项，使用 `node 脚本名 参数`。

## 扩展检查

完整 Node 集合运行每个常规脚本的默认模式。以下命令可额外覆盖耗时的参数组合或混合脚本的纯 Node 模式。

| 命令 | 覆盖范围 |
| --- | --- |
| `node pad-diagnostics.cjs --simulation` | 输入轮询、手柄反馈和干湿赛道模拟 |
| `node route_check.mjs all` | 全赛道长距离驾驶和道路间距 |
| `node damage-check.cjs --panels --tyres` | 车身形变与轮胎接触 |
| `node terrain-check.cjs --geometry` | 无画布的地形几何 |
| `node interior-check.cjs --resources` | 座舱资源生命周期 |
| `node --expose-gc ray-drive-venues.mjs IT GB` | 蒙扎和银石场景的光线计算 |

浏览器与设备验收独立进行。原来的网格检查可运行 `node mesh-check.cjs`，需要 Playwright 和 Edge。`bpycar-grips-check.mjs` 会通过采样脚本间接启动 Chromium。`hd-check.cjs` 会启动临时本地服务，还会在 Windows 上调用高清版启动器。带 `--browser` 或 `--webgpu` 可加测浏览器。

`gpu-lab-check.cjs`、`native-warmup-check.mjs` 和 `paint-runoff-check.mjs` 默认仅检查 Node 逻辑。要测试真实 WebGPU 设备，可运行 `node gpu-lab-check.cjs --browser` 及 `node gpu-track-regression.cjs`，核实适配器型号和软件回退状态。显式 `--software`、固定使用 SwiftShader 的脚本和仅生成着色器的 Node 测试都不能证明物理 GPU 的实际性能。

## 添加检查

新纯 Node 检查优先放入 `tests/`，使用 `名称-check.mjs` 或 `名称-check.cjs`，引用根目录源码时使用 `../`。入口还扫描根目录和 `tools/api-reference/` 的同名模式，兼容旧式 `_check` 后缀。相同文件名只允许一份。共享辅助模块请避免使用检查后缀。需要间接启动浏览器的新脚本须在 `tools/check-suite.cjs` 中标为外部检查。基准文件名保存在 `tools/check-baseline.txt`，常规新增项可自动发现。
