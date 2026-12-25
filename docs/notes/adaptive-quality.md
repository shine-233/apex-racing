# 驾驶画面的动态画质

画质设置限定渲染上限。动态控制器独立调整主画面像素、远景和阴影、反射和后处理。切换档位不改变 120 Hz 驾驶模拟。关闭动态画质后，下一次正常驾驶提交恢复手动设置。拍照临时使用完整画质，退出时恢复此前档位。

## 判定和恢复

每个窗口使用实际提交的画面间隔。扣除最大的单次间隔后至少累积 350 毫秒，才判断一次负载。主线程计时从调整画布后开始，包含绘制指令提交和可能的驱动等待。WebGPU 还使用队列跳过记录和设备支持时约每秒一次的通道计时。通道计时只覆盖采到的渲染通道。窗口只接受最近 1.5 秒内的值，调整画布后忽略在途数据。

仅主线程提交缓慢且降低像素收益有限时，优先继续降低反射、特效和场景成本。画布较大且提交很快时，远景与阴影可比主画面晚一档降低。小画布按当前像素数估算可读下限，通常保留约 640 × 360 的像素量或原始边长的 80%，取较低者。严重积压时还允许缩小。高档驾驶舱进入最后两档时，多个可见镜面共用广角后视画面，仍按高档的近车和转向条件刷新。前挡保留水膜、雨刷和水珠，暂停折射复制。回到第 2 级或更清晰的档位后恢复独立镜面与折射，最高画质记为第 0 级。

恢复需要连续约 4 秒的稳定窗口。若已采到 GPU 时间，按下一档的像素面积估算后必须仍能落在 17.5 毫秒以内。恢复后短时间内再次降档会延后下一次尝试，等待时间依次增至 8、16、32 秒。持续高刷新且额外开销足够小时，一次可恢复两级。

在干地等待发车、没有控制输入且场景允许静止时，1.5 秒后绘制间隔延长到至少 125 毫秒。动画循环继续轮询输入。进入倒计时、操作车辆、切换镜头或画面失效均可唤醒。暂停、静止节流和切出页面的长间隔不参与正常驾驶样本。

## 观察实际比赛

载入比赛后可在浏览器控制台调用 `document.getElementById('render').qualityStats?.()`。返回值仅在调用时计算分位数。

| 字段 | 含义 |
| --- | --- |
| intervals、samples | 已记录的提交间隔总数和最近 512 个以内的样本数 |
| p50Ms、p95Ms、p99Ms、maxMs | 上述最近样本的帧间隔，单位为毫秒 |
| skipped、idleSkips | GPU 排队时错过的提交次数，等待发车时有意省略的重绘次数 |
| drawMs、passMs | 近期提交耗时和可用的 WebGPU 通道耗时，暂无有效值时为 null |
| queuePressure、renderPressure | 持续队列积压与持续渲染压力，分别供可选回读和遮挡计算调度使用 |
| level、reason、switches | 当前特效档位、最近一次变化原因和自适应档位变化次数 |
| bufferChanges、shadowChanges | 主画布尺寸和阴影贴图尺寸申请的变化次数，包含拍照切换 |
| width、height、pixelScale、effectsScale | 当前绘制画布宽高，以及主画面和后处理各自的比例 |
| detailScale、reflectionScale、shadowSize、reducedCabin | 场景细节、反射比例、阴影边长与是否启用节省开销的驾驶舱路径 |

## 在 Edge 中对比实机负载

先安装工程依赖并构建。使用一个新的 PowerShell 窗口运行以下命令，脚本默认选择已安装的 Edge。下列第一组让游戏自行选择渲染后端、画质和驾驶预设。第二组固定自然模式，启用自动画质，并要求硬件 WebGPU。第三组用 WebGL 2 检查着色器链接，关闭动态画质以对照相同渲染尺寸。

```powershell
$env:APEX_DEFAULTS='1'
node tools/race-benchmark.cjs dist-offline/APEX.html work/edge-default
Remove-Item Env:APEX_DEFAULTS
$env:APEX_RENDERER='webgpu'
$env:APEX_ADAPTIVE='1'
node tools/race-benchmark.cjs dist-offline/APEX.html work/edge-webgpu
$env:APEX_RACE_WET='1'
node tools/race-benchmark.cjs dist-offline/APEX.html work/edge-webgpu-wet
Remove-Item Env:APEX_RACE_WET
Remove-Item Env:APEX_ADAPTIVE
$env:APEX_RENDERER='webgl2'
$env:APEX_RACE_PROFILE='1'
node tools/race-benchmark.cjs dist-offline/APEX.html work/edge-angle
Remove-Item Env:APEX_RACE_PROFILE, Env:APEX_RENDERER
```

双版本对照时，在新版路径前增加旧版 HTML 路径。每组分别启动浏览器，操作系统与驱动缓存仍可能跨进程保留。可将 `APEX_RACE_MS` 设为驾驶采样毫秒数，默认从 10 km/h 开始记录 6 秒。`APEX_RACE_INIT_MS` 默认允许各进场步骤等待 300 秒。

读取输出目录的 `race-benchmark.json`。每次运行的 `garage.renderer` 和 `timing.start.dataset.optics` 给出实际后端与生效预设。只比较相同后端、相同预设、相同画布尺寸与相同自适应设置的结果。自动画质下还应查看 `timing.sizes` 和 `timing.qualityTrace`，核对分辨率与特效的变化。

- `timing.rafFps` 和兼容字段 `timing.fps` 统计浏览器动画回调。对应的 `p50Ms`、`p95Ms` 和 `maxMs` 使用同一组回调间隔。
- `timing.throughput.submittedFps` 统计驾驶窗口内提交的画面。WebGPU 读取游戏提交计数，WebGL 2 读取实际进入绘制路径的间隔计数。分母是读取计数器时的单调时钟差，可能略有别于回调时间戳差。
- `timing.throughput.completedFps` 统计 WebGPU 队列完成回调，起止边界的在途帧可能导致提交数与完成数不同。WebGL 2 无此计数，记录为 null。这些指标都无法测量显示器实际呈现的帧数。
- `timing.observedSubmissionGaps.p95Ms` 在 WebGPU 下使用连续观测到提交计数变化的动画回调时间戳。若某次回调跨过了多次提交，会累计到 `combined`，跳过该段，避免伪造中间帧时间。
- `entry.lightingMs` 记录第 3 阶段到第 4 阶段之间的时间，包含碰撞预热和等待管线编译。WebGL 诊断开启时，`linkProfile.tail` 指向最后观察到就绪的五个程序编号。查找 `linkProfile.rows` 中的对应编号可见顶点和片元着色器标签。间歇查询可能滞后，观测等待时长包含排队和轮询。正式测速时保持诊断关闭。

## 可复现回放

在工程根目录运行以下命令。

```sh
node adaptive-quality-check.cjs
node adaptive-runtime-check.cjs
node adaptive-pressure-check.cjs
node tests/adaptive-budget-check.cjs --profile
node tests/race-benchmark-check.cjs
node tests/native-damage-warmup-check.mjs --all
node hd-progress-ui-check.cjs
node --expose-gc interior-check.cjs --resources --car=44
```

回放使用 1920 × 1080 的模拟画布。每个变化记录按阶段名、该阶段已过毫秒、目标档位、主画面边长比例、原因排列。60 Hz 和轻载锁定 30 Hz 各运行 60 秒均无切换。一次 350 毫秒卡顿未触发降档。持续模拟每 50 毫秒提交且 GPU 排队时，主画面在 400、900、1400 毫秒依次降到 80%、60%、40%。随后恢复 60 Hz 和 8 毫秒 GPU 通道耗时，4.65 秒后首次回升，26.75 秒后恢复满档。相同提交间隔下若主线程耗时 40 毫秒、无排队和 GPU 计时，主画面保持至少 80%，特效可继续下降。

以上时间来自合成帧序列。另一个计时段使用本机 Node.js 的单调时钟，每次循环 20 万帧，预热一次再统计九次中位数。该段只衡量稳定驾驶期间的控制器开销，使用模拟画布和模拟游戏时钟，不包含浏览器布局、真实图形资源分配或 GPU 工作。驾驶舱资源命令也使用模拟渲染器，只覆盖几何与资源状态。实际硬件的帧间隔应从运行中的比赛采集。
