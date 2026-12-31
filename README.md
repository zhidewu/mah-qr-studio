# 码绘 QR Studio（网站版）

纯本地运行的创意二维码生成与解析网站：把文本、链接、Wi-Fi、名片、媒体与任意文件编码为二维码并支持艺术美化，同时提供二维码解析与分片还原。零后端、零外部请求、离线可用。

## 在线访问

**https://zhidewu.github.io/mah-qr-studio/**

由 GitHub Pages 自动托管（`main` 分支 `html/` 目录，通过 `.github/workflows/pages.yml` 部署）。也可以把 `html/` 目录下载到本地，直接双击 `html/index.html` 离线使用。

## 功能概览

- **内容编码**：文本、链接、Wi-Fi、vCard 名片、邮件、短信、地理坐标、日历、书签；媒体与任意文件支持 Gzip 压缩 + 多码分片 + ZIP 打包。
- **创意美化**：12 套艺术预设、6 种码点、定位角形状、渐变、边框、背景纹理、中心插图（1:1 居中裁剪）、艺术文字、纠错等级等编码参数。
- **扫码解析**：相册图片、摄像头、剪贴板粘贴识别；Worker 池多线程解码与进度条；结果去重分页；分片重组还原；「去扫码验证」真实解码当前生成结果。
- **隐私**：所有计算在浏览器本地完成，无服务器、无 CDN、无 Cookie、无统计、无外部网络请求。

## 目录结构

| 路径 | 说明 |
|---|---|
| `html/` | 网站源码（唯一功能与视觉基线，也是 GitHub Pages 的发布目录） |
| `html/index.html`、`html/css/`、`html/js/` | 页面、样式与业务脚本（生成、美化、扫码、分片等） |
| `html/vendor/` | 本地化第三方依赖：qr-code-styling、qrcode-generator、jsQR、JSZip 及其许可 |
| `html/tests/e2e.js` | 端到端自测脚本（`cd html && npm test`） |
| `html/README.md`、`html/注意事项.md` | 详细项目说明与二次开发避坑 |
| `.github/workflows/pages.yml` | GitHub Pages 自动部署工作流 |

> 本仓库只存放网站（`html/`）源码。Windows 桌面版、Android 版、微信小程序等端的构建产物发布在 [Releases](https://github.com/zhidewu/mah-qr-studio/releases)。

## 本地开发

```bash
cd html
npm start          # http://127.0.0.1:8765 本地预览
npm test           # 端到端自测（需先安装依赖）
```

## 许可

自研代码采用 **非商用免费 · 商用需授权**（见 `html/LICENSE`）：个人、教育、研究及非商业用途可免费使用、修改与分发，须保留版权声明与协议全文；任何商业使用须事先联系作者取得书面授权（联系方式请通过项目发布渠道获取）。

本项目**不是 MIT / OSI 开源协议**。第三方依赖（qr-code-styling、qrcode-generator、jsQR、JSZip）仍按各自 MIT / Apache-2.0 独立授权，许可全文见 `html/vendor/LICENSE-*.txt`，修补记录见 `html/vendor/PATCHES.txt`。

「QR Code」为 DENSO WAVE INCORPORATED 注册商标。

## 免责声明

本工具按「原样」提供，不附带任何明示或默示担保；仅做本地编解码，不审核或背书二维码内容，请勿用于违法违规用途，扫码前请自行确认来源可信。完整条款见网站内「许可协议与隐私说明」。
