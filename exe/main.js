/* 码绘 QR Studio · Windows 桌面版主进程
 * 通过 127.0.0.1 本地回环静态服务加载 app/ 目录，
 * 使 Web Worker、剪贴板、摄像头等能力在安全上下文中完整可用，且零外部网络请求。
 */
const { app, BrowserWindow, Menu, shell, session, dialog } = require('electron');
const http = require('http');
const fs = require('fs');
const path = require('path');

const APP_DIR = path.join(__dirname, 'app');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8'
};

let mainWindow = null;
let server = null;
let localOrigin = '';

function startLocalServer() {
  return new Promise((resolve, reject) => {
    const srv = http.createServer((req, res) => {
      try {
        const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
        const rel = urlPath.replace(/^\/+/, '') || 'index.html';
        const file = path.resolve(APP_DIR, rel);
        if (!file.startsWith(APP_DIR) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('404 Not Found');
          return;
        }
        res.writeHead(200, {
          'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
          'Cache-Control': 'no-cache',
          'X-Content-Type-Options': 'nosniff'
        });
        fs.createReadStream(file).pipe(res);
      } catch (_) {
        res.writeHead(500); res.end('Internal Error');
      }
    });
    // 仅监听本机回环，不对外暴露
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const port = srv.address().port;
      localOrigin = 'http://127.0.0.1:' + port;
      resolve(srv);
    });
  });
}

function buildMenu() {
  const template = [
    {
      label: '文件',
      submenu: [
        { label: '重新加载', accelerator: 'CmdOrCtrl+R', role: 'reload' },
        { type: 'separator' },
        { label: '退出', accelerator: 'Alt+F4', role: 'quit' }
      ]
    },
    {
      label: '编辑',
      submenu: [
        { label: '撤销', role: 'undo' }, { label: '重做', role: 'redo' },
        { type: 'separator' },
        { label: '剪切', role: 'cut' }, { label: '复制', role: 'copy' },
        { label: '粘贴', role: 'paste' }, { label: '全选', role: 'selectAll' }
      ]
    },
    {
      label: '视图',
      submenu: [
        { label: '放大', role: 'zoomIn' }, { label: '缩小', role: 'zoomOut' },
        { label: '重置缩放', role: 'resetZoom' },
        { type: 'separator' },
        { label: '切换全屏', role: 'togglefullscreen' },
        { label: '开发者工具', accelerator: 'F12', role: 'toggleDevTools' }
      ]
    },
    {
      label: '帮助',
      submenu: [
        {
          label: '关于 码绘 QR Studio',
          click: () => dialog.showMessageBox(mainWindow, {
            type: 'info',
            title: '关于 码绘 QR Studio',
            message: '码绘 QR Studio · Windows 桌面版 v' + app.getVersion(),
            detail: '非商用免费 · 商用需授权 · 纯本地运行 · 无服务器 · 无追踪\n自研代码免费用于非商业用途；商用需联系作者获取书面授权，第三方许可见 vendor/ 目录。'
          })
        }
      ]
    }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function setupSecurity() {
  const ses = session.defaultSession;
  // 仅允许加载本地回环页面；外部链接由用户手动点击后在系统浏览器打开
  ses.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const allowed = ['camera', 'clipboard-read', 'clipboard-write'];
    if (allowed.includes(permission) && details.requestingUrl && details.requestingUrl.startsWith(localOrigin)) {
      callback(true);
    } else {
      callback(false);
    }
  });
  ses.setPermissionCheckHandler((webContents, permission, requestingOrigin) => {
    return (permission === 'camera' || permission === 'clipboard-read') && requestingOrigin === localOrigin;
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 880,
    minWidth: 920,
    minHeight: 640,
    title: '码绘 QR Studio',
    backgroundColor: '#f5f6fb',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(localOrigin)) event.preventDefault();
  });

  mainWindow.loadURL(localOrigin + '/index.html');
  mainWindow.on('closed', () => { mainWindow = null; });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    try {
      server = await startLocalServer();
      setupSecurity();
      buildMenu();
      createWindow();
    } catch (err) {
      dialog.showErrorBox('启动失败', '无法启动本地服务：' + err.message);
      app.quit();
    }
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  });

  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
  app.on('before-quit', () => { if (server) server.close(); });
}
