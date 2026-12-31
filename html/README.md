# 码绘 QR Studio · 项目说明

> 归属：个人工作台 / 子项目 MaH
> 部署根目录：`D:\ProgramData\MyWork\projects\MaH`
> 本目录（`MaH\html`）为**隔离可独立运行的 HTML 网站版**，零后端、零外部请求、离线可用。

## 1. 项目定位

纯本地运行的创意二维码工坊：把文本、链接、Wi-Fi、名片、媒体与任意文件编码为二维码，并支持艺术美化；同时提供二维码通用解析、文件分片重组还原能力。

- **隐私承诺**：所有计算在浏览器完成；无服务器、无 CDN、无 Cookie、无统计、无文件上传。
- **许可**：自研代码采用「非商用免费 · 商用需授权」，商用需事先联系作者取得书面授权（见 `LICENSE`）；第三方库仍按各自 MIT / Apache-2.0 许可独立授权，见 `vendor/LICENSE-*.txt`，修补记录见 `vendor/PATCHES.txt`。
- **免责声明**：本工具按「原样」提供，不附带任何担保；仅做本地编解码，不审核或背书二维码内容，扫码前请自行确认来源可信。完整 5 条见各端「关于 / 许可协议与隐私说明」页。
- **源码仓库**：`https://github.com/zhidewu/mah-qr-studio`（公开，仅存放网站 `html/` 源码）；在线访问：`https://zhidewu.github.io/mah-qr-studio/`。
- **商标提示**：「QR Code」为 DENSO WAVE INCORPORATED 注册商标。

## 2. 功能总览

### 2.1 生成与美化
- 内容类型：文本、链接、Wi-Fi、vCard 名片、邮件 / 短信 / 地理坐标 / 日历 / 书签。
- 媒体 / 任意文件：
  - **智能分片**：Gzip 压缩（仅在更小时启用）+ Base64 切分，打包为多张二维码与 ZIP；
  - **单码直嵌**：小文件直接编码为 `data:` URI。
- 创意美化（8 个可折叠模块，默认收起，显示当前摘要）：
  - 12 套艺术预设；码点 / 定位角形状、方形 / 圆形；
  - 前景 / 背景双色与渐变；中心插图（内置裁剪处理器）；
  - 背景优化（纯色、径向光晕、网格、波点、模糊插图）；
  - 边框优化（细框、双线、邮票、四角、柔光）；
  - 文字装饰（5 种本地字体、7 种艺术样式、字号、字重、字距、位置、垂直微调、颜色）；
  - 编码参数（纠错等级、画布尺寸、静区留白、导出 PNG / SVG / JPEG / WebP）、可扫性实时提示。
- 中心插图裁剪处理器：上传 / 粘贴后自动 1:1 居中裁剪并输出 256×256 标准 PNG；可打开「裁剪插图」弹窗调整形状（圆角 / 圆形 / 方形）、缩放 100%–300%、拖拽取景并实时预览。

### 2.2 扫码解析
- 导入方式：图片批量上传 / 拖拽、`Ctrl+V`（Mac `⌘+V`）粘贴剪贴板图片、摄像头实时识别；
- 解码引擎：Web Worker 线程池（2–4 个）+ 进度条，不支持 Worker 时自动降级主线程；
- 结果分类：链接（只展示、不自动跳转）、Wi-Fi、vCard、日历、Data URI、文本、文件分片；
- 分片重组：同批或跨批导入全部分片后自动按序号重组、解压并还原原文件（图片可预览）；
- 每条结果卡片右侧展示原图缩略与识别位置高亮框，可点击放大预览；结果列表分页渲染（默认 30 条，可加载更多）。

## 3. 目录结构

```
MaH/
├── html/                  ← 本目录：网站版（隔离运行副本）
│   ├── index.html         页面入口
│   ├── css/styles.css     样式（明暗主题、响应式、折叠模块、弹窗）
│   ├── js/
│   │   ├── constants.js   预设、容量表、UTF-8/Base64 工具
│   │   ├── media.js       文件压缩分片与重组（QRS1 协议）
│   │   ├── generator.js   qr-code-styling 封装 + 自定义 SVG 装饰扩展
│   │   ├── scanner.js     jsQR 解码封装 + Worker 线程池 + 内容分类
│   │   ├── decode-worker.js  独立线程解码脚本
│   │   └── app.js         主控制器（状态、事件、渲染、导出）
│   ├── vendor/            本地化开源库与许可证全文、PATCHES.txt
│   ├── tests/e2e.js       端到端自动化测试（17 项）
│   ├── package.json       脚本与开发依赖声明
│   └── LICENSE            本项目许可协议（非商用免费 / 商用需授权）
├── exe/                   ← Windows 桌面版（Electron，已完成）
│   ├── main.js / preload.js / sync-app.js
│   ├── app/               ← 由 ../html 同步的站点副本（构建唯一来源）
│   ├── build/icon.ico     应用图标
│   ├── release/           打包产物：便携版 exe + NSIS 安装版 exe + win-unpacked/
│   └── package.json       Electron 与 electron-builder 配置
└── android/               ← Android 版（Capacitor，已完成）
    ├── www/               ← 由 ../html 同步的站点副本
    ├── android/           ← Capacitor 生成的原生 Gradle 工程
    ├── build/             图标生成脚本、自签名 keystore
    ├── release/           打包产物：debug.apk + 自签名 release.apk
    └── toolchain/         隔离的便携 JDK 17 + Android SDK + Gradle 缓存
└── miniprogram/           ← 微信小程序原生源码（待所有者上传与上架）
    ├── app.json / app.js / app.wxss / project.config.json
    ├── pages/             生成页与扫码页
    ├── utils/             纯 JS 编码/解码内核（UTF-8 已启用）
    └── 上架清单.md        导入、备案、审核与发布步骤
```

迁移说明：本目录从 `D:\Workbuddy\2026-12-25-11-46-19` 逐字节复制，已排除 `node_modules`（仅测试用开发依赖）与 `.workbuddy` 会话数据，不依赖源工作区任何路径。

## 4. 运行与测试

| 方式 | 操作 |
|---|---|
| 直接离线使用 | 双击 `index.html`（`file://` 下 Worker 自动降级主线程，功能完整） |
| 本地服务 | 在本目录执行 `npm start`，访问 `http://127.0.0.1:8765` |
| 自动化测试 | 先 `npm install`（安装 `playwright-core`），再 `npm test`（需本机 Chrome） |

推荐在现代 Chrome / Edge 中使用；摄像头与剪贴板主动读取需要 `http://127.0.0.1` 或 HTTPS 安全上下文，`Ctrl+V` 粘贴图片在 `file://` 下同样可用。

## 5. 开源组件清单

| 组件 | 版本 | 许可证 | 用途 |
|---|---|---|---|
| qr-code-styling | 1.9.2 | MIT | 创意二维码渲染 |
| qrcode-generator | 1.5.2 | MIT | QR 矩阵编码内核（内置依赖） |
| jsQR | 1.4.0 | Apache-2.0 | 图像与 Worker 解码 |
| JSZip | 3.10.2 | MIT（双许可选用 MIT） | 分片 ZIP 打包 |

详见 `vendor/LICENSE-*.txt` 与 `vendor/PATCHES.txt`。

## 6. 分片协议与容量

分片载荷格式（分号分隔，Base64 中不含分号）：

```
QRS1;1;<序号>;<总片数>;<文件ID>;<编码g|r>;<文件名Base64>;<MIME Base64>;<分片数据Base64>
```

| 纠错等级 | 字节模式上限 | 建议单码负载 | 分片算法单码字符上限 |
|---|---|---|---|
| L (~7%) | 2953 B | ≤ 1200 B | 1200 |
| M (~15%) | 2331 B | ≤ 1000 B | 1000 |
| Q (~25%) | 1663 B | ≤ 800 B | 800（默认） |
| H (~30%) | 1273 B | ≤ 650 B | 650 |

## 7. 测试覆盖（17 项）

`tests/e2e.js` 覆盖：初始渲染、中文与 Emoji 往返、10 片二进制无损往返、批量分片上传还原、剪贴板粘贴解码、Worker 线程池、原图预览与放大弹窗、内容分类、艺术装饰、折叠模块与文字排版、无扩展名插图、异常插图降级与大图规范化、内置插图裁剪、ZIP 打包、213 片验证分页不卡死、无运行时错误、无外部网络请求。

## 8. Windows 桌面版

- **产物**（当前 1.4.1，与网站/安卓/小程序版本统一；旧版在 `release/archive/` 隔离留档）：`MaH\exe\release\码绘QRStudio-1.4.1-20261230-便携版.exe`（免安装，77 MB）与 `码绘QRStudio-1.4.1-20261230-安装版.exe`（NSIS 安装向导，84 MB）；图标与网站标志同源。
- **技术**：Electron 33.4.11 + electron-builder 26.18.0；主进程启动仅监听 `127.0.0.1` 的随机端口静态服务加载 `app/`，使 Web Worker、剪贴板、摄像头在安全上下文中可用，且零外部网络请求。
- **重新构建**：在 `MaH\exe` 下执行 `npm run dist`（自动先运行 `sync-app.js` 从 `MaH\html` 同步站点，再打包）；开发预览用 `npm start`。
- **验证**：打包版已通过中文/Emoji 往返、Worker 线程池解码、内置插图裁剪、零外部请求等端到端冒烟测试。

## 9. Android 版

- **产物**（当前 1.4.1 / versionCode 5，只增不覆盖，旧版在 `release/archive/` 隔离留档）：`MaH\android\release\码绘QRStudio-1.4.1-20261230-release.apk`（3.0 MB，自签名发布版，v1+v2 签名校验通过）与 `码绘QRStudio-1.4.1-20261230-debug.apk`（3.8 MB，调试版）。
- **技术**：Capacitor 6.2.4 + Android SDK 34（JDK 17）；`capacitor.config.json` 配置 `appId=com.mah.qrstudio`、`androidScheme=https`，`AndroidManifest.xml` 声明可选 CAMERA 权限；启动器图标按 `index.html` 品牌 SVG 逐像素生成（自适应图标前景/圆形/方形三套）。
- **移动端专属排版**（≤680px / 原生 App）：顶部栏只保留品牌与主题切换，主导航改为底部固定 3 Tab（生成 / 扫码 / 说明）并适配 `safe-area-inset-bottom`；二维码预览限高 220px 让操作按钮一屏可见；输入框固定 16px 防安卓聚焦缩放；扫码页导入区排在结果区之前、去掉无法使用的剪贴板粘贴入口，只保留「从相册选择图片」与「开启摄像头扫描」；切换视图自动回到顶部。
- **原生「关于」页**：移动端与原生 App 用 `.about-native` 与 `.footer-native` 替换网站式长页脚，呈现应用图标/版本号、隐私与权限分组设置列表、可展开的许可协议与第三方组件清单、极简版权行；桌面网站仍显示完整许可与隐私说明、开源组件表与作者签名。宽屏桌面横版保持左右两栏不变。
- **构建**：在 `MaH\android` 下执行 `npm run build:release`（需设置 `JAVA_HOME` 与 `ANDROID_HOME` 指向 `toolchain/` 内的便携工具链，详见 `注意事项.md`）。
- **状态**：已生成可安装 APK；尚未上架应用商店（需商店账号、隐私政策、备案/资质等由所有者办理）。

## 10. 微信小程序（源码就绪，待上架）

- **目录**：`MaH\miniprogram`，原生小程序（非 WebView 套壳），纯本地运行。
- **功能**：文本 / 链接 / Wi-Fi / 名片编码、6 套预设、码点形状、纠错等级、中心插图、Canvas 2D 保存相册、`wx.scanCode` 与相册图解码、结果分类复制；中文与 Emoji UTF-8 往返校验通过。
- **限制**：小程序不支持 Web Worker 与任意文件分片，故未移植媒体文件分片与复杂艺术样式，详见 `MaH\miniprogram\上架清单.md`。
- **状态**：`project.config.json` 中 AppID 为占位 `touristappid`，需所有者替换为真实 AppID，用微信开发者工具导入、上传并提交审核；上架步骤见 `上架清单.md`。
