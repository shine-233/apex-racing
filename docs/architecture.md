# APEX 构建与模块边界

## 运行时入口

main.ts 是唯一的游戏入口。它负责页面事件、车辆与赛道生命周期、固定步长物理循环，以及将渲染后端连接到场景模块。

渲染与运行时策略集中在以下模块。

- runtime.ts 管理高清资源状态和 RaceQuality。它把自适应画质的结果写入场景细节、反射比例和太阳阴影尺寸。
- native-frames.ts 管理每场比赛的 WebGPU 帧队列。最多保留两帧待完成的绘制，积压时继续处理输入、音频和 120 Hz 物理。重开或更换设备后，上一场的回调只更新旧计数。
- adaptive-quality.ts 只负责根据已提交帧的时间窗口选择画质档位。它不创建渲染器，也不直接访问场景。
- webgpu-device.js 负责可选的 WebGPU 计算设备。WebGPU 失败时由 main.ts 回退到 WebGL 2。
- graphics-recovery.js 负责图形上下文丢失和恢复。
- effects.js、reflections.js、race-optics.js 只消费 settings 和当前渲染器，不拥有画质策略。

车辆、赛道、物理、输入和界面模块通过 main.ts 的生命周期调用接入。模块不应自行启动动画循环或改写全局渲染器配置。

## 构建入口

所有分发构建都通过 build.cjs 执行。构建器会把 main.ts、样式和资源许可证内嵌到单文件 HTML，并对应用模块做依赖校验。

命令 npm run build:offline 生成 dist-offline/APEX.html，离线可直接打开。
命令 npm run build:hd 生成 dist/APEX.html，并发布 hd/ 中的高清资源。
命令 npm run build:raw 生成 dist-raw/APEX.html，不做紧凑压缩，适合排查构建问题。

npm run build 默认生成离线版。index.html 只是模板，必须先构建才能运行。compact-build.cjs 仅负责离线单文件的压缩封装，不应被运行时代码导入。

## 画质策略

手动的 settings.quality 仍然是用户上限。勾选动态画质后，RaceQuality 依据提交帧的时间窗口下调或恢复像素密度、阴影、反射和远景细节。拍照模式临时恢复完整画质，离开拍照模式后继续使用此前的自适应档位。

新增渲染功能应优先接入 settings 或 RaceQuality，不要在各个效果模块里重复实现 FPS 采样。这样 WebGPU 和 WebGL 2 会共享同一套质量行为。
