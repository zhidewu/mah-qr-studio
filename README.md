# 码绘 QR Studio（MaH）

纯本地运行的创意二维码生成与解析工具，提供网站、Windows 桌面、Android 与微信小程序四种形态。

## 许可

**非商用免费 · 商用需授权**（见 `html/LICENSE` 与 `miniprogram/LICENSE`）。个人、教育、研究及非商业用途可免费使用、修改与分发，须保留版权声明与协议全文；任何商业使用须事先联系作者取得书面授权（联系方式请通过项目发布渠道获取）。

本项目**不是 MIT / OSI 开源协议**。第三方依赖（qr-code-styling、qrcode-generator、jsQR、JSZip）仍按各自 MIT / Apache-2.0 独立授权，许可全文见 `html/vendor/LICENSE-*.txt`，二次开发修补记录见 `html/vendor/PATCHES.txt`。

「QR Code」为 DENSO WAVE INCORPORATED 注册商标。

## 目录结构

| 目录 | 说明 | 内容源 |
|---|---|---|
| `html/` | 网站版，唯一功能与视觉基线；可直接双击 `index.html` 离线运行 | 源 |
| `exe/` | Windows 桌面版（Electron + 127.0.0.1 本地服务） | 由 `html/` 同步 |
| `android/` | Android 版（Capacitor WebView） | 由 `html/` 同步 |
| `miniprogram/` | 微信小程序原生实现（个人主体不支持 web-view，故为原生 1:1 复刻） | 独立 |

## 功能概览

- **内容编码**：文本、链接、Wi-Fi、vCard 名片、邮件、短信、地理坐标、日历、书签；网站/桌面/安卓另支持媒体与任意文件 Gzip 压缩 + 多码分片 + ZIP 打包。
- **创意美化**：12 套艺术预设、6 种码点、定位角形状、渐变、边框、背景纹理、中心插图（1:1 居中裁剪）、艺术文字、编码参数。
- **扫码解析**：相册图片与摄像头解码、结果分类、分片重组还原；「去扫码验证」真实解码当前生成结果。
- **隐私**：纯本地计算，无后端、无 CDN、无统计、无 Cookie、无外部网络请求。

## 仓库与发布（GitHub）

- 仓库地址：<https://github.com/zhidewu/mah-qr-studio>（私有）。
- **仓库只放源代码**：`*.exe`、`*.apk`、`*.zip`、签名、工具链、`release/` 暂存目录及同步副本均在 `.gitignore` 中排除，不入库。
- **各版本产物放 GitHub Releases**：每次发布打标签 `vX.Y.Z`（如 `v1.4.1`），在该标签的 Release 中附上 Windows 便携版/安装版、Android 发布包/调试包、Web 离线包、小程序源码包。附件名用 ASCII（GitHub 会过滤非 ASCII 文件名），例如 `MaH-QRStudio-1.4.1-20261230-Windows-Portable.exe`。
- **分支**：`main` 为唯一开发主线；每个发布版本另有 `release/X.Y.Z` 维护分支（如 `release/1.4.1`），与同名标签指向同一提交，用于旧版本修补。

```bash
# 发布新版本示例
git tag -a vX.Y.Z -m "码绘 QR Studio X.Y.Z"
git branch release/X.Y.Z
git push origin main release/X.Y.Z vX.Y.Z
gh release create vX.Y.Z --title "码绘 QR Studio X.Y.Z" --notes-file release/vX.Y.Z/RELEASE_NOTES.md <产物文件...>
```

## 构建

```bash
# 网站：直接打开 html/index.html，或在 html/ 下 npm start
# Windows 桌面：cd exe && npm install && npm run dist
# Android：cd android && npm install && npx cap sync android && cd android && ./gradlew.bat assembleRelease
# 小程序：用微信开发者工具导入 miniprogram/ 目录
```

详细注意事项与二次开发避坑见 `html/README.md` 与 `html/注意事项.md`。
