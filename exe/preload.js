/* 预加载脚本：仅暴露最小只读环境信息，不开放 Node API */
const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('desktopInfo', Object.freeze({
  isDesktop: true,
  platform: process.platform,
  appName: '码绘 QR Studio'
}));
