/* 码绘 QR Studio - 公共常量与工具函数（纯本地，无网络请求） */
(function (global) {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';

  const DOT_TYPES = [
    ['square', '方形'], ['dots', '圆点'], ['rounded', '圆角'],
    ['classy', '优雅'], ['classy-rounded', '优雅圆角'], ['extra-rounded', '超圆角']
  ];
  const CORNER_TYPES = [
    ['square', '方形'], ['dot', '圆点'], ['rounded', '圆角'],
    ['classy', '优雅'], ['classy-rounded', '优雅圆角'], ['extra-rounded', '超圆角']
  ];

  // 保守的安全单码负载（base64 字符数），兼顾美化后的可扫性
  const CHUNK_CHAR_LIMIT = { L: 1200, M: 1000, Q: 800, H: 650 };
  const BYTE_CAPACITY = { L: 2953, M: 2331, Q: 1663, H: 1273 };
  const CHUNK_MAGIC = 'QRS1';

  const PRESETS = [
    { id: 'classic', name: '经典墨黑', fg: '#111827', fg2: '#111827', bg: '#ffffff', bg2: '#ffffff',
      fgGrad: false, bgGrad: false, dot: 'square', cs: 'square', cd: 'square', shape: 'square',
      frame: 'thin', frameColor: '#d1d5db', frameWidth: 2, frameRadius: 20, bgMode: 'solid', textColor: '#4b5563' },
    { id: 'ocean', name: '深海蓝调', fg: '#1d4ed8', fg2: '#06b6d4', bg: '#f0f9ff', bg2: '#e0f2fe',
      fgGrad: true, bgGrad: true, dot: 'rounded', cs: 'extra-rounded', cd: 'extra-rounded', shape: 'square',
      frame: 'double', frameColor: '#38bdf8', frameWidth: 2, frameRadius: 28, bgMode: 'solid', textColor: '#0369a1' },
    { id: 'sunset', name: '日落暖霞', fg: '#ea580c', fg2: '#db2777', bg: '#fff7ed', bg2: '#fdf2f8',
      fgGrad: true, bgGrad: true, dot: 'extra-rounded', cs: 'extra-rounded', cd: 'dot', shape: 'square',
      frame: 'thin', frameColor: '#fb923c', frameWidth: 3, frameRadius: 32, bgMode: 'radial', textColor: '#c2410c' },
    { id: 'aurora', name: '极光森林', fg: '#0f766e', fg2: '#7c3aed', bg: '#f0fdfa', bg2: '#f5f3ff',
      fgGrad: true, bgGrad: true, dot: 'classy-rounded', cs: 'classy-rounded', cd: 'classy-rounded', shape: 'square',
      frame: 'bracket', frameColor: '#14b8a6', frameWidth: 3, frameRadius: 18, bgMode: 'solid', textColor: '#0f766e' },
    { id: 'sakura', name: '樱花粉', fg: '#be185d', fg2: '#f472b6', bg: '#fff1f2', bg2: '#ffe4e6',
      fgGrad: true, bgGrad: false, dot: 'classy', cs: 'classy', cd: 'classy', shape: 'square',
      frame: 'double', frameColor: '#f9a8d4', frameWidth: 2, frameRadius: 26, bgMode: 'dots', textColor: '#be185d' },
    { id: 'neon', name: '赛博霓虹', fg: '#a3e635', fg2: '#22d3ee', bg: '#0f172a', bg2: '#1e1b4b',
      fgGrad: true, bgGrad: true, dot: 'rounded', cs: 'extra-rounded', cd: 'dot', shape: 'square',
      frame: 'glow', frameColor: '#22d3ee', frameWidth: 3, frameRadius: 24, bgMode: 'solid', textColor: '#a5f3fc' },
    { id: 'business', name: '商务靛蓝', fg: '#312e81', fg2: '#4338ca', bg: '#ffffff', bg2: '#eef2ff',
      fgGrad: false, bgGrad: false, dot: 'classy', cs: 'classy', cd: 'square', shape: 'square',
      frame: 'thin', frameColor: '#6366f1', frameWidth: 3, frameRadius: 12, bgMode: 'solid', textColor: '#312e81' },
    { id: 'vintage', name: '复古纸张', fg: '#4b3621', fg2: '#4b3621', bg: '#f5ecd9', bg2: '#efe3c8',
      fgGrad: false, bgGrad: true, dot: 'dots', cs: 'rounded', cd: 'dot', shape: 'square',
      frame: 'double', frameColor: '#a16207', frameWidth: 2, frameRadius: 10, bgMode: 'grid', textColor: '#78350f' },
    { id: 'morandi', name: '莫兰迪', fg: '#4d5d53', fg2: '#6b7b6e', bg: '#f2f0e9', bg2: '#e9e6dc',
      fgGrad: true, bgGrad: false, dot: 'rounded', cs: 'rounded', cd: 'rounded', shape: 'circle',
      frame: 'thin', frameColor: '#9ca89c', frameWidth: 2, frameRadius: 32, bgMode: 'solid', textColor: '#4d5d53' },
    { id: 'candy', name: '糖果波普', fg: '#7c3aed', fg2: '#ec4899', bg: '#fdf4ff', bg2: '#fef3c7',
      fgGrad: true, bgGrad: true, dot: 'extra-rounded', cs: 'dot', cd: 'dot', shape: 'square',
      frame: 'ticket', frameColor: '#c084fc', frameWidth: 3, frameRadius: 24, bgMode: 'dots', textColor: '#9333ea' },
    { id: 'galaxy', name: '夜幕星河', fg: '#e0e7ff', fg2: '#c4b5fd', bg: '#111827', bg2: '#312e81',
      fgGrad: true, bgGrad: true, dot: 'classy-rounded', cs: 'extra-rounded', cd: 'classy-rounded', shape: 'square',
      frame: 'glow', frameColor: '#818cf8', frameWidth: 3, frameRadius: 28, bgMode: 'radial', textColor: '#c7d2fe' },
    { id: 'minimal', name: '极简线条', fg: '#18181b', fg2: '#18181b', bg: '#ffffff', bg2: '#ffffff',
      fgGrad: false, bgGrad: false, dot: 'square', cs: 'square', cd: 'square', shape: 'square',
      frame: 'bracket', frameColor: '#18181b', frameWidth: 2, frameRadius: 8, bgMode: 'solid', textColor: '#52525b' }
  ];

  const TEXT_FONTS = {
    sans: '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif',
    serif: 'Georgia, "Songti SC", "SimSun", "Noto Serif SC", serif',
    kai: '"KaiTi", "STKaiti", "Kaiti SC", "楷体", cursive, serif',
    rounded: '"Trebuchet MS", "Hiragino Sans GB", "Microsoft YaHei", "PingFang SC", sans-serif',
    mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'
  };

  const TEXT_ARTS = [
    ['plain', '简约纯字'], ['capsule', '胶囊标签'], ['outline', '镂空描边'],
    ['shadow', '柔和投影'], ['gradient', '渐变填充'], ['letterspaced', '宽字距'], ['stamp', '复古印章']
  ];

  const DEFAULT_STYLE = Object.assign({}, PRESETS[0], {
    bgGradientAngle: 45, logoSize: 18, logoMargin: 8, logoHideDots: true,
    bgBlur: 18, bgOverlay: 25, bgQuietPlate: false,
    ecLevel: 'Q', size: 560, margin: 24, exportFormat: 'png',
    title: '', subtitle: '', showSafetyZone: true,
    textFont: 'sans', textArt: 'plain', textSize: 20, textWeight: 600,
    textSpacing: 1, textPosition: 'both', textOffset: 0
  });

  function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    const step = 0x8000;
    for (let i = 0; i < bytes.length; i += step) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
    }
    return btoa(bin);
  }

  function base64ToUtf8(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function bytesToBase64(bytes) {
    let bin = '';
    const step = 0x8000;
    for (let i = 0; i < bytes.length; i += step) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
    }
    return btoa(bin);
  }

  function base64ToBytes(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  function formatBytes(n) {
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    if (n < 1024 * 1024 * 1024) return (n / 1024 / 1024).toFixed(2) + ' MB';
    return (n / 1024 / 1024 / 1024).toFixed(2) + ' GB';
  }

  function escapeXml(str) {
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  }

  function hexToRgb(hex) {
    const h = hex.replace('#', '');
    const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
    return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
  }

  function relativeLuminance(hex) {
    const [r, g, b] = hexToRgb(hex).map(v => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function contrastRatio(a, b) {
    const l1 = relativeLuminance(a), l2 = relativeLuminance(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function toast(message, isError) {
    const host = document.getElementById('toastHost');
    if (!host) return;
    const el = document.createElement('div');
    el.className = 'toast' + (isError ? ' is-error' : '');
    el.textContent = message;
    host.appendChild(el);
    setTimeout(() => el.remove(), 3200);
  }

  function svgToPngBlob(svgEl, width, height, mime, quality) {
    const xml = new XMLSerializer().serializeToString(svgEl);
    // UTF-8 安全的 base64（避免中文标题触发 btoa 的 Latin1 限制）
    const bytes = new TextEncoder().encode(xml);
    let bin = '';
    const step = 0x8000;
    for (let i = 0; i < bytes.length; i += step) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
    }
    const src = 'data:image/svg+xml;base64,' + btoa(bin);
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = width; canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(b => b ? resolve(b) : reject(new Error('图片导出失败')), mime || 'image/png', quality);
      };
      img.onerror = () => reject(new Error('SVG 渲染失败，请检查背景图或插图设置'));
      img.src = src;
    });
  }

  function copyImageToClipboard(blob) {
    if (!navigator.clipboard || !window.ClipboardItem) {
      return Promise.reject(new Error('当前浏览器不支持复制图片，请直接下载'));
    }
    return navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
  }

  global.QRUtils = {
    SVG_NS, DOT_TYPES, CORNER_TYPES, CHUNK_CHAR_LIMIT, BYTE_CAPACITY, CHUNK_MAGIC,
    PRESETS, DEFAULT_STYLE, TEXT_FONTS, TEXT_ARTS,
    utf8ToBase64, base64ToUtf8, bytesToBase64, base64ToBytes, formatBytes,
    escapeXml, hexToRgb, contrastRatio, downloadBlob, toast, svgToPngBlob, copyImageToClipboard
  };
})(window);
