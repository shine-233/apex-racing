# 高清模型解码组件

高清版按模型需要使用 Three.js 的 GLTFLoader、KTX2Loader、DRACOLoader 及 MeshoptDecoder。Draco 与 Basis Universal 的解码器随高清版分发，许可见高清包中的 hd/CODECS.txt。

## 座舱表面

高清座舱中的粗糙度图由本项目生成。拉丝金属沿一个方向变化，以 56 毫米为一个周期。碳纤维采用两上两下斜纹，每米约 330 束纤维。绒面叠加细小绒毛和尺度较大的倒伏变化。以上尺度和材质响应均为游戏中的视觉估算。

SF-24 座舱沿用 Blender 导出的 Grain 坐标，按每个面的主平面展开，每米重复 9 次。其他座舱若没有现成坐标则采用上面的投影尺度。

每种表面共用一张带完整缩小级别的线性 KTX2 贴图。绿色通道控制粗糙度，蓝色通道保留原有金属度。只压缩几何的版本不需要转码器，沿用原始模型的材质参数。

## Meshoptimizer 许可

Meshoptimizer – https://github.com/zeux/meshoptimizer

Copyright (c) 2016-2022 Arseny Kapoulkine

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
