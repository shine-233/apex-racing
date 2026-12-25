# 第一次打开或构建 APEX

| 手上的文件 | 第一步 | 需要安装什么 |
| --- | --- | --- |
| 离线版 `APEX.html` | 直接用浏览器打开 | 支持 WebGL 2 或 WebGPU 的现代浏览器 |
| 高清版，含 `APEX.html`、`hd/manifest.json` 和启动器 | 完整解压，在解压目录启动本机服务 | Windows 可使用系统自带的 PowerShell，其他平台使用 Node.js 18 或更新版 |
| Git 检出的源码，含 `package.json`、`package-lock.json` 和 `index.html` | 在项目根目录运行下方的离线构建命令 | Node.js 和 npm，建议使用 Node.js 22 |

## 玩高清版

Windows 可双击 **启动高清版.cmd**。启动器优先使用 Node.js，未安装时会尝试 Windows PowerShell。如果 Windows 阻止运行从网络下载的脚本，可安装 Node.js 18 或更新版本，或直接打开离线版。其他平台或已安装 Node.js 的 Windows 用户也可以在解压目录打开终端运行以下命令。

~~~sh
node hd-serve.cjs
~~~

打开终端显示的本机网址。游戏期间保留启动窗口，结束后按 Ctrl+C。成品已包含网页和随附模型，玩家无需运行 npm 或安装 Blender。直接打开高清版的 `APEX.html` 也能驾驶，此时只使用内置模型。

浏览器按来源分别保存设置和圈速。从文件切换到本机网址，或启动器因端口占用换了端口，都可能看不到之前的存档。要继续之前的记录，请用相同浏览器、用户配置和端口。更多细节见[高清版说明](../hd-guide.md)。

## 用源码构建离线版

在包含 `package.json` 的目录执行。首次安装依赖通常需要联网，请保留开发依赖，构建器 `esbuild` 在其中。

~~~sh
npm ci
npm run build
~~~

打开 **`dist-offline/APEX.html`**。分享离线版时只需要这一个文件。`npm run build:offline` 生成相同类型的成品。排查浏览器解压问题时可用 `npm run build:raw` 生成 `dist-raw/APEX.html`。源码里的 `index.html` 是构建模板，直接打开它不会启动游戏。

离线版使用仓库内已有的车辆、赛道和远景数据表，例如 `landscape-routes.js` 和 `landscape-preview.js`。构建和游玩都无需下载原始高程图、重烘地形或准备 GLB。两种构建都会把署名和许可写入 HTML，请保留 `CREDITS.md`、`circuits.LICENSE`、DATA-NOTICES.md、RENDER-LICENSES.txt、HD-LICENSES.txt、hd-apache.LICENSE 和 docs/notes/。若报错提示缺少其中的文件，请恢复同一版本的完整源码。

## 从源码生成第一个高清包

Git 检出包含建模脚本。`hd/`、`*.glb`、`*.blend`、`blender-sources/`、`bpycar-cache/` 和 `landscape-data/` 由制作过程生成或下载，Git 默认忽略这些文件。`npm ci` 只安装项目依赖。高清构建至少需要一个可识别的原始 GLB。

如果手边没有原始模型，可以先试蒙扎的斜跨桥。先完成 `npm ci`，准备带 glTF 导出器的 Blender 4.5，在项目根目录运行下列命令。系统需要能找到 `blender` 命令。

~~~sh
blender -b --factory-startup -P monza-blender.py -- hd/monza-wing.glb
npm run build:hd
node dist/hd-serve.cjs
~~~

脚本会创建 `hd/` 并写入桥的模型。打开终端显示的网址，在自由练习里选择蒙扎，选择 Serraglio 弯前起步，沿赛道向前驶至约 3027 米处。高清细节会在靠近桥时加载。只导出这一座桥时，车库和其他赛道继续使用内置模型。可在 `dist/高清版说明.md` 查看这次构建实际包含的车型和赛道，在 `dist/hd/manifest.json` 查找 `landmark:IT`。

### 扩展模型覆盖范围

- **已有原始模型**　把项目导出的未压缩 GLB 置于源码根目录的 `hd/` 顶层，保留原名，例如 `body-34.glb`、`cockpit-34.glb`、`venue-A04.glb` 和 `landscape-AT.glb`。其他特殊文件名见 [hd-publish.cjs](../hd-publish.cjs) 的 `keyFor`。目录为空或只有无法识别的文件会导致高清构建失败。
- **地标**　按[地标工程说明](notes/venue-architecture.md#修改和重导)分组导出。部分脚本会调用 Node.js 读取赛道参数。重建蒙扎桥或其他地标无需下载高程图。
- **车辆**　部分车型的导出脚本会调用 Node.js 和 `playwright-core` 采样，默认使用本机安装的 Microsoft Edge。`npm ci` 不会安装浏览器。例如，运行 `blender -b --factory-startup -P bpycar_publish.py -- hd body:34 cockpit:34` 可导出 34 号车的车身和驾驶位细节。
- **高清远景**　以奥地利和比利时为例，在装有 NumPy、SciPy、Pillow 的 Python 3.11 环境中运行 `python landscape-data.py AT BE`，再运行 `blender -b --factory-startup -P landscape-blender.py -- AT BE`。首次采样需要联网下载高程数据，后续可复用 `landscape-data/` 中的缓存。其他赛道和数据署名见[高程与远景说明](notes/landscape-notes.md#可复现的生成流程)。

导出更多模型后重新运行 `npm run build:hd`。构建器从现有原始模型生成清单，不需要手工创建 `hd/manifest.json`。成品 `dist/hd/` 中的模型带有内容指纹，直接复制回源码 `hd/` 会失去文件名与车型、赛道的对应关系。

### 可选的压缩版本和解码器

原始 GLB 可直接打包。需要减小下载量时，可以单独安装制作端编码器并执行下列命令。编码器安装在 `.hd-encoders/`，不随游戏分发。

~~~sh
npm install --prefix .hd-encoders meshoptimizer@0.20.0 draco3dgltf@1.5.7 pngjs@7.0.0 basisu@1.16.3
node hd-encode.cjs
npm run build:hd
~~~

压缩版本写入 `hd/variants/`，部分座舱另有 `hd/variants/geometry/` 下的纯几何版本。两者都要保留对应原始 GLB。构建器会跳过过期或不可用的压缩版本。Meshopt 解码逻辑随网页打包，Draco 和 Basis 的 JavaScript 与 WebAssembly 文件按需从 Three.js 依赖复制到成品 `hd/` 中。请保留生成的 `CODECS.txt` 和解码文件，玩家无需另行下载。详见[高清解码组件](notes/hd-codec-notes.md)。

## 交付高清版

发布时建议指定一个新的独立输出目录，避免把以前构建遗留的指纹文件也打进压缩包。输出目录应位于源码 `hd/` 之外。

~~~sh
node build.cjs release-hd --hd
~~~

将 `release-hd/` 的全部内容一起压缩并保留目录结构，包括 `APEX.html`、完整的 `hd/` 子目录、`启动高清版.cmd`、`hd-launch.ps1`、`hd-serve.cjs` 和 `高清版说明.md`。无需附带 `node_modules/`、原始地形缓存或 Blender 工程。
