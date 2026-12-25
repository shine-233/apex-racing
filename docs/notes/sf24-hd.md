# SF-24 专属精件（车辆 2）

这些原创程序化网格以项目内 formula.js、cockpit.js 的尺寸为准，配合基础车模使用。设计细节为视觉演绎，未使用车队 CAD 或其他游戏的资产。

| 运行时文件 | 可编辑源文件 | 对象组 |
| --- | --- | --- |
| hd/cockpit-2.glb | blender-sources/cockpit-2.blend | SF24WheelTrim、SF24Coaming |
| hd/body-2.glb | blender-sources/body-2.blend | SF24FrontWing、SF24CoolingDucts |

## 安装与运动

在 wheelFamilies 中加入车辆编号 2 对应的 SF24。将 SF24WheelTrim 空节点的子树整体挂到 steering-wheel，局部变换为单位矩阵。转向、缩放由原方向盘继承。SF24Coaming 保留在座舱根节点。屏幕、按钮文字、DRS 开关、拨片与转速灯继续使用原程序的动态对象。新增滚轮、螺丝、拉环都是静态装饰，没有绑定新的输入。

方向盘细节包括八组按键护圈、四组选择器细刻度、双侧滚轮、握把防滑筋、仪表与灯带包边。座舱根节点包括围边嵌条、缝线、螺栓座、侧垫收边与红色拉环。车身精件沿四层前翼截面生成前缘防护带、接缝、连接片销轴、调节锁母及端板五金，两侧进气口附有内圈密封条、横向散热片和竖向支撑。外饰材质带 panelFollower，车身根节点采用整车原点。

## 再生成

在工作目录用安装 bpy 的 Python 运行 
    ./.py311/python.exe sf24-blender.py

生成器 sf24-blender.py 复用同目录 cockpit-blender.py 的网格与材质工具。两个源文件均嵌入这两份脚本文本，参数化重建请从磁盘运行。脚本中的数值以毫米为单位，输出网格以米为单位。GLB 采用 Y 向上、Z 指向车尾。Blender 座舱源为方便预览，将方向盘放到驾驶位并缩放至 0.963，生成器会先按局部原点导出运行时文件。手工导出时应恢复方向盘空节点的单位变换。重建会覆盖两个原始 GLB 和两个 .blend，发布前须重新执行项目的高清资产编码及清单更新。
