/* 码绘 QR Studio · 小程序二维码绘制与解码（Canvas 2D，纯本地）
 * 与 Web 版 MaH/html 的 12 套预设、9 种内容类型、装饰体系保持同源
 */
const qrcode = require('./qrcode.js');
const jsQR = require('./jsQR.js');

const PRESETS = [
  { id: 'classic',  name: '经典墨黑', fg: '#111827', fg2: '#111827', bg: '#ffffff', bg2: '#ffffff', fgGrad: false, bgGrad: false, dot: 'square', cs: 'square', cd: 'square', shape: 'square', frame: 'thin',   frameColor: '#d1d5db', frameWidth: 2, frameRadius: 20, bgMode: 'solid',  textColor: '#4b5563' },
  { id: 'ocean',    name: '深海蓝调', fg: '#1d4ed8', fg2: '#06b6d4', bg: '#f0f9ff', bg2: '#e0f2fe', fgGrad: true,  bgGrad: true,  dot: 'rounded', cs: 'extra-rounded', cd: 'extra-rounded', shape: 'square', frame: 'double',  frameColor: '#38bdf8', frameWidth: 2, frameRadius: 28, bgMode: 'solid',  textColor: '#0369a1' },
  { id: 'sunset',   name: '日落暖霞', fg: '#ea580c', fg2: '#db2777', bg: '#fff7ed', bg2: '#fdf2f8', fgGrad: true,  bgGrad: true,  dot: 'extra-rounded', cs: 'extra-rounded', cd: 'dot', shape: 'square', frame: 'thin',   frameColor: '#fb923c', frameWidth: 3, frameRadius: 32, bgMode: 'radial', textColor: '#c2410c' },
  { id: 'aurora',   name: '极光森林', fg: '#0f766e', fg2: '#7c3aed', bg: '#f0fdfa', bg2: '#f5f3ff', fgGrad: true,  bgGrad: true,  dot: 'classy-rounded', cs: 'classy-rounded', cd: 'classy-rounded', shape: 'square', frame: 'bracket', frameColor: '#14b8a6', frameWidth: 3, frameRadius: 18, bgMode: 'solid', textColor: '#0f766e' },
  { id: 'sakura',   name: '樱花粉',   fg: '#be185d', fg2: '#f472b6', bg: '#fff1f2', bg2: '#ffe4e6', fgGrad: true,  bgGrad: false, dot: 'classy', cs: 'classy', cd: 'classy', shape: 'square', frame: 'double',  frameColor: '#f9a8d4', frameWidth: 2, frameRadius: 26, bgMode: 'dots',   textColor: '#be185d' },
  { id: 'neon',     name: '赛博霓虹', fg: '#a3e635', fg2: '#22d3ee', bg: '#0f172a', bg2: '#1e1b4b', fgGrad: true,  bgGrad: true,  dot: 'rounded', cs: 'extra-rounded', cd: 'dot', shape: 'square', frame: 'glow',    frameColor: '#22d3ee', frameWidth: 3, frameRadius: 24, bgMode: 'solid',  textColor: '#a5f3fc' },
  { id: 'business', name: '商务靛蓝', fg: '#312e81', fg2: '#4338ca', bg: '#ffffff', bg2: '#eef2ff', fgGrad: false, bgGrad: false, dot: 'classy', cs: 'classy', cd: 'square', shape: 'square', frame: 'thin',    frameColor: '#6366f1', frameWidth: 3, frameRadius: 12, bgMode: 'solid',  textColor: '#312e81' },
  { id: 'vintage',  name: '复古纸张', fg: '#4b3621', fg2: '#4b3621', bg: '#f5ecd9', bg2: '#efe3c8', fgGrad: false, bgGrad: true,  dot: 'dots', cs: 'rounded', cd: 'dot', shape: 'square', frame: 'double',  frameColor: '#a16207', frameWidth: 2, frameRadius: 10, bgMode: 'grid',   textColor: '#78350f' },
  { id: 'morandi',  name: '莫兰迪',   fg: '#4d5d53', fg2: '#6b7b6e', bg: '#f2f0e9', bg2: '#e9e6dc', fgGrad: true,  bgGrad: false, dot: 'rounded', cs: 'rounded', cd: 'rounded', shape: 'circle', frame: 'thin',   frameColor: '#9ca89c', frameWidth: 2, frameRadius: 32, bgMode: 'solid',  textColor: '#4d5d53' },
  { id: 'candy',    name: '糖果波普', fg: '#7c3aed', fg2: '#ec4899', bg: '#fdf4ff', bg2: '#fef3c7', fgGrad: true,  bgGrad: true,  dot: 'extra-rounded', cs: 'dot', cd: 'dot', shape: 'square', frame: 'ticket',  frameColor: '#c084fc', frameWidth: 3, frameRadius: 24, bgMode: 'dots',   textColor: '#9333ea' },
  { id: 'galaxy',   name: '夜幕星河', fg: '#e0e7ff', fg2: '#c4b5fd', bg: '#111827', bg2: '#312e81', fgGrad: true,  bgGrad: true,  dot: 'classy-rounded', cs: 'extra-rounded', cd: 'classy-rounded', shape: 'square', frame: 'glow', frameColor: '#818cf8', frameWidth: 3, frameRadius: 28, bgMode: 'radial', textColor: '#c7d2fe' },
  { id: 'minimal',  name: '极简线条', fg: '#18181b', fg2: '#18181b', bg: '#ffffff', bg2: '#ffffff', fgGrad: false, bgGrad: false, dot: 'square', cs: 'square', cd: 'square', shape: 'square', frame: 'bracket', frameColor: '#18181b', frameWidth: 2, frameRadius: 8, bgMode: 'solid',  textColor: '#52525b' }
];

const MODES = [
  { id: 'text', name: '文本' }, { id: 'url', name: '链接' }, { id: 'wifi', name: 'Wi-Fi' },
  { id: 'vcard', name: '名片' }, { id: 'email', name: '邮件' }, { id: 'sms', name: '短信' },
  { id: 'geo', name: '坐标' }, { id: 'event', name: '日历' }, { id: 'bookmark', name: '书签' }
];

const DOT_TYPES = [
  ['square', '方形'], ['dots', '圆点'], ['rounded', '圆角'],
  ['classy', '优雅'], ['classy-rounded', '优雅圆角'], ['extra-rounded', '超圆角']
];

const TEXT_ARTS = [
  ['plain', '简约'], ['pill', '胶囊'], ['outline', '描边'],
  ['shadow', '投影'], ['gradient', '渐变'], ['wide', '宽字距'], ['stamp', '印章']
];

function buildPayload(mode, f) {
  const s = v => String(v == null ? '' : v).trim();
  if (mode === 'url') {
    const raw = s(f.url);
    return raw ? (/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : 'https://' + raw) : '';
  }
  if (mode === 'wifi') {
    const ssid = s(f.ssid);
    if (!ssid) return '';
    const esc = x => x.replace(/([\\;,:"])/g, '\\$1');
    const auth = f.auth || 'WPA';
    return 'WIFI:T:' + auth + ';S:' + esc(ssid) + ';P:' + (auth === 'nopass' ? '' : esc(s(f.pass))) + ';H:false;;';
  }
  if (mode === 'vcard') {
    const name = s(f.name);
    if (!name) return '';
    const lines = ['BEGIN:VCARD', 'VERSION:3.0', 'FN:' + name];
    if (f.phone) lines.push('TEL;TYPE=CELL:' + s(f.phone));
    if (f.email) lines.push('EMAIL:' + s(f.email));
    if (f.org) lines.push('ORG:' + s(f.org));
    lines.push('END:VCARD');
    return lines.join('\r\n');
  }
  if (mode === 'email') {
    const to = s(f.emailTo);
    if (!to) return '';
    const q = [];
    if (f.emailSubject) q.push('subject=' + encodeURIComponent(s(f.emailSubject)));
    if (f.emailBody) q.push('body=' + encodeURIComponent(s(f.emailBody)));
    return 'mailto:' + to + (q.length ? '?' + q.join('&') : '');
  }
  if (mode === 'sms') {
    const p = s(f.smsPhone);
    if (!p) return '';
    return 'SMSTO:' + p + ':' + s(f.smsBody);
  }
  if (mode === 'geo') {
    const lat = s(f.geoLat), lng = s(f.geoLng);
    if (!lat || !lng) return '';
    const q = s(f.geoLabel) ? '?q=' + lat + ',' + lng + '(' + encodeURIComponent(s(f.geoLabel)) + ')' : '';
    return 'geo:' + lat + ',' + lng + q;
  }
  if (mode === 'event') {
    const title = s(f.evTitle);
    if (!title) return '';
    const lines = ['BEGIN:VEVENT', 'SUMMARY:' + title];
    if (f.evStart) lines.push('DTSTART:' + s(f.evStart).replace(/[-:]/g, ''));
    if (f.evLocation) lines.push('LOCATION:' + s(f.evLocation));
    lines.push('END:VEVENT');
    return lines.join('\r\n');
  }
  if (mode === 'bookmark') {
    const u = s(f.bmUrl);
    if (!u) return '';
    return 'MEBKM:TITLE:' + s(f.bmTitle || u) + ';URL:' + (/^https?:\/\//i.test(u) ? u : 'https://' + u) + ';;';
  }
  return s(f.text);
}

function roundRectPath(ctx, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function makeGradient(ctx, c1, c2, size, angleDeg) {
  const rad = ((angleDeg == null ? 45 : angleDeg) * Math.PI) / 180;
  const dx = Math.cos(rad) * size * 0.5, dy = Math.sin(rad) * size * 0.5;
  const g = ctx.createLinearGradient(size / 2 - dx, size / 2 - dy, size / 2 + dx, size / 2 + dy);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  return g;
}

function fillModule(ctx, style, x, y, cell, inset) {
  const w = cell - inset * 2;
  if (w <= 0) return;
  if (style === 'dots') {
    ctx.beginPath();
    ctx.arc(x + cell / 2, y + cell / 2, w * 0.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (style === 'rounded' || style === 'extra-rounded' || style === 'classy' || style === 'classy-rounded') {
    const ratio = style === 'extra-rounded' ? 0.5 : style === 'classy' ? 0.18 : style === 'classy-rounded' ? 0.35 : 0.32;
    roundRectPath(ctx, x + inset, y + inset, w, w, w * ratio);
    ctx.fill();
  } else {
    ctx.fillRect(x + inset, y + inset, w + 0.25, w + 0.25);
  }
}

function drawFrame(ctx, opts, size) {
  const style = opts.frame || 'none';
  if (style === 'none') return;
  const k = size / 560;
  const w = Math.max(1, (opts.frameWidth || 2) * k);
  const r = (opts.frameRadius == null ? 20 : opts.frameRadius) * k;
  const m = Math.max(4, w * 2 + 2);
  ctx.save();
  ctx.strokeStyle = opts.frameColor || opts.fg;
  ctx.lineWidth = w;
  if (style === 'glow') {
    ctx.shadowColor = opts.frameColor || opts.fg;
    ctx.shadowBlur = w * 6;
    roundRectPath(ctx, m, m, size - m * 2, size - m * 2, r);
    ctx.stroke();
  } else if (style === 'thin') {
    roundRectPath(ctx, m, m, size - m * 2, size - m * 2, r);
    ctx.stroke();
  } else if (style === 'double') {
    roundRectPath(ctx, m, m, size - m * 2, size - m * 2, r);
    ctx.stroke();
    const m2 = m + w * 2.5;
    roundRectPath(ctx, m2, m2, size - m2 * 2, size - m2 * 2, Math.max(0, r - w * 2));
    ctx.stroke();
  } else if (style === 'ticket') {
    ctx.setLineDash([w * 2.2, w * 2.2]);
    roundRectPath(ctx, m, m, size - m * 2, size - m * 2, r);
    ctx.stroke();
  } else if (style === 'bracket') {
    const len = Math.min(size * 0.14, 40), x0 = m, y0 = m, x1 = size - m, y1 = size - m;
    ctx.beginPath();
    ctx.moveTo(x0, y0 + len); ctx.lineTo(x0, y0); ctx.lineTo(x0 + len, y0);
    ctx.moveTo(x1 - len, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1, y0 + len);
    ctx.moveTo(x0, y1 - len); ctx.lineTo(x0, y1); ctx.lineTo(x0 + len, y1);
    ctx.moveTo(x1 - len, y1); ctx.lineTo(x1, y1); ctx.lineTo(x1, y1 - len);
    ctx.stroke();
  }
  ctx.restore();
}

function hexToRgba(hex, alpha) {
  const h = /^#[0-9a-f]{6}$/i.test(hex || '') ? hex : '#ffffff';
  const r = parseInt(h.slice(1, 3), 16), g = parseInt(h.slice(3, 5), 16), b = parseInt(h.slice(5, 7), 16);
  return 'rgba(' + r + ',' + g + ',' + b + ',' + Math.max(0, Math.min(1, alpha)) + ')';
}

function drawBackground(ctx, opts, size, bgImg) {
  const bg = opts.bg || '#ffffff';
  const bg2 = opts.bg2 || bg;
  ctx.fillStyle = opts.bgGrad ? makeGradient(ctx, bg, bg2, size, opts.gradientAngle) : bg;
  ctx.fillRect(0, 0, size, size);
  if (bgImg) {
    // 1:1 居中铺满 + 多重微偏移低透明叠加模拟柔化，再叠加遮罩保证码区对比度
    const iw = bgImg.width || size, ih = bgImg.height || size, side = Math.min(iw, ih);
    ctx.save();
    ctx.globalAlpha = 0.3;
    for (let i = -2; i <= 2; i++) {
      const off = i * size * 0.006;
      ctx.drawImage(bgImg, (iw - side) / 2, (ih - side) / 2, side, side, off, off, size, size);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = hexToRgba(bg, (opts.bgOverlay == null ? 25 : opts.bgOverlay) / 100);
    ctx.fillRect(0, 0, size, size);
    ctx.restore();
  }
  const mode = opts.bgMode || 'solid';
  if (mode === 'radial') {
    const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.05, size / 2, size / 2, size * 0.62);
    g.addColorStop(0, 'rgba(255,255,255,0.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  } else if (mode === 'grid') {
    ctx.save();
    ctx.strokeStyle = 'rgba(120,120,140,0.08)';
    ctx.lineWidth = 0.6;
    const step = size / 28;
    for (let i = step; i < size; i += step) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, size); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(size, i); ctx.stroke();
    }
    ctx.restore();
  } else if (mode === 'dots') {
    ctx.save();
    ctx.fillStyle = 'rgba(120,120,140,0.14)';
    const step = size / 24;
    for (let y = step / 2; y < size; y += step) {
      for (let x = step / 2; x < size; x += step) {
        ctx.beginPath(); ctx.arc(x, y, 0.9, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }
}

function drawDecorText(ctx, text, x, y, size, opts) {
  if (!text) return;
  let art = opts.textArt || 'plain';
  if (art === 'capsule') art = 'pill';
  if (art === 'letterspaced') art = 'wide';
  const color = opts.textColor || opts.fg || '#111827';
  const weight = opts.textWeight || 700;
  const spacing = (opts.textSpacing || 0) * (size / 20);
  const fontFamily = {
    sans: '-apple-system, "PingFang SC", "Microsoft YaHei", sans-serif',
    serif: 'Georgia, "Songti SC", "SimSun", serif',
    kai: '"Kaiti SC", "KaiTi", "STKaiti", serif',
    rounded: '"Hiragino Maru Gothic ProN", "PingFang SC", sans-serif',
    mono: 'Menlo, Consolas, monospace'
  }[opts.textFont || 'sans'] || '-apple-system, sans-serif';
  ctx.save();
  ctx.font = weight + ' ' + size + 'px ' + fontFamily;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (art === 'pill') {
    const w = ctx.measureText(text).width + size * 1.4, h = size * 1.7;
    roundRectPath(ctx, x - w / 2, y - h / 2, w, h, h / 2);
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.12;
    ctx.fill();
    ctx.globalAlpha = 1;
  } else if (art === 'stamp') {
    const w = ctx.measureText(text).width + size * 0.9, h = size * 1.65;
    roundRectPath(ctx, x - w / 2, y - h / 2, w, h, 4);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  if (art === 'shadow') {
    ctx.shadowColor = 'rgba(0,0,0,0.28)';
    ctx.shadowBlur = size * 0.35;
    ctx.shadowOffsetY = size * 0.12;
  }
  ctx.fillStyle = art === 'gradient' ? makeGradient(ctx, color, opts.fg2 || color, size * 2) : color;
  if (art === 'outline') {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.2;
    ctx.strokeText(text, x, y);
  } else if (spacing > 0 && art !== 'wide') {
    ctx.fillText(text, x, y);
  } else {
    const chars = Array.from(text);
    const gap = art === 'wide' ? Math.max(spacing, size * 0.18) : spacing;
    const widths = chars.map(c => ctx.measureText(c).width);
    const total = widths.reduce((a, b) => a + b, 0) + gap * (chars.length - 1);
    let cx = x - total / 2;
    ctx.textAlign = 'left';
    for (let i = 0; i < chars.length; i++) {
      ctx.fillText(chars[i], cx, y);
      cx += widths[i] + gap;
    }
  }
  ctx.restore();
}

function drawQR(canvas, ctx, text, opts) {
  return new Promise((resolve, reject) => {
    const render = bgImg => {
    try {
      if (!text) return reject(new Error('请输入内容'));
      const size = opts.width || 560;
      const ec = opts.ecLevel || 'Q';
      const fg = opts.fg || '#111827';
      const fg2 = opts.fg2 || fg;
      const dot = opts.dot || 'square';
      const cs = opts.cs || dot;
      const cd = opts.cd || 'square';
      const hasFrame = opts.frame && opts.frame !== 'none';
      const hasText = !!(opts.title || opts.subtitle);
      const k = size / 560;
      let pad = Math.max(Math.round(size * 0.08), Math.round((opts.margin || 24) * k));
      if (hasFrame) pad += Math.round((opts.frameWidth || 2) * 2 * k + 3);
      if (hasText) pad += Math.round((opts.textSize || 20) * 1.5 * k);
      pad = Math.min(pad, Math.round(size * 0.24));

      const qr = qrcode(0, ec);
      qr.addData(text, 'Byte');
      qr.make();
      const count = qr.getModuleCount();
      const qrSize = size - pad * 2;
      const cell = qrSize / count;
      const offset = pad;

      ctx.clearRect(0, 0, size, size);
      drawBackground(ctx, opts, size, bgImg);
      drawFrame(ctx, opts, size);
      if (opts.bgQuietPlate) {
        ctx.save();
        ctx.fillStyle = 'rgba(255,255,255,0.72)';
        roundRectPath(ctx, offset * 0.65, offset * 0.65, size - offset * 1.3, size - offset * 1.3, size * 0.04);
        ctx.fill();
        ctx.restore();
      }

      const fgPaint = opts.fgGrad ? makeGradient(ctx, fg, fg2, size, opts.gradientAngle) : fg;
      ctx.fillStyle = fgPaint;
      const isFinder = (r, c) => (r < 8 && c < 8) || (r < 8 && c >= count - 8) || (r >= count - 8 && c < 8);
      for (let r = 0; r < count; r++) {
        for (let c = 0; c < count; c++) {
          if (!qr.isDark(r, c) || isFinder(r, c)) continue;
          fillModule(ctx, dot, offset + c * cell, offset + r * cell, cell, 0);
        }
      }
      // 定位角整体绘制（7×7 外框 / 5×5 镂空 / 3×3 内点），保证任何装饰下都可识别
      const finder = (r, c) => {
        const x = offset + c * cell, y = offset + r * cell;
        const outerR = cs === 'extra-rounded' ? cell * 1.8 : cs === 'rounded' || cs === 'classy-rounded' || cs === 'dot' ? cell * 1.2 : cs === 'classy' ? cell * 0.6 : 0;
        const innerR = cd === 'extra-rounded' ? cell * 0.9 : cd === 'rounded' || cd === 'classy-rounded' || cd === 'dot' ? cell * 0.6 : cd === 'classy' ? cell * 0.3 : 0;
        ctx.fillStyle = fgPaint;
        roundRectPath(ctx, x, y, 7 * cell, 7 * cell, outerR);
        ctx.fill();
        ctx.fillStyle = opts.bg || '#ffffff';
        roundRectPath(ctx, x + cell, y + cell, 5 * cell, 5 * cell, Math.max(0, outerR - cell * 0.5));
        ctx.fill();
        ctx.fillStyle = fgPaint;
        roundRectPath(ctx, x + 2 * cell, y + 2 * cell, 3 * cell, 3 * cell, innerR);
        ctx.fill();
      };
      finder(0, 0); finder(0, count - 7); finder(count - 7, 0);

      if (opts.shape === 'circle') {
        ctx.save();
        ctx.globalCompositeOperation = 'destination-in';
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      const textColor = opts.textColor || fg;
      const titleSize = Math.max(9, (opts.textSize || 20) * k);
      const offsetY = (opts.textOffset || 0) * k;
      if (opts.title) {
        drawDecorText(ctx, opts.title, size / 2, Math.max(titleSize * 0.8, pad * 0.55) + offsetY, titleSize, Object.assign({}, opts, { textColor }));
      }
      if (opts.subtitle) {
        drawDecorText(ctx, opts.subtitle, size / 2, size - Math.max(titleSize * 0.7, pad * 0.5) + offsetY, titleSize * 0.8, Object.assign({}, opts, { textColor }));
      }

      const finish = () => resolve({ count, version: (count - 17) / 4, length: text.length });
      const logoPath = opts.logoPath;
      if (logoPath) {
        const img = canvas.createImage();
        img.onload = () => {
          try {
            const logoSize = qrSize * Math.min(0.28, (opts.logoSize || 18) / 100);
            const lx = (size - logoSize) / 2, ly = (size - logoSize) / 2;
            const margin = Math.min(logoSize * 0.2, (opts.logoMargin || 8) * (size / 560));
            ctx.save();
            if (opts.logoHideDots !== false) {
              roundRectPath(ctx, lx - margin, ly - margin, logoSize + margin * 2, logoSize + margin * 2, logoSize * 0.18);
              ctx.fillStyle = opts.bg || '#ffffff';
              ctx.fill();
            }
            roundRectPath(ctx, lx, ly, logoSize, logoSize, logoSize * (opts.logoShape === 'circle' ? 0.5 : 0.14));
            ctx.clip();
            // 1:1 居中裁剪，确保任意比例图片都能完整居中嵌入
            const iw = img.width || logoSize, ih = img.height || logoSize;
            const side = Math.min(iw, ih);
            ctx.drawImage(img, (iw - side) / 2, (ih - side) / 2, side, side, lx, ly, logoSize, logoSize);
            ctx.restore();
          } catch (e) { /* 插图失败不影响二维码 */ }
          finish();
        };
        img.onerror = () => finish();
        img.src = logoPath;
      } else finish();
    } catch (err) { reject(err); }
    };
    if (opts.bgImagePath) {
      const bi = canvas.createImage();
      bi.onload = () => render(bi);
      bi.onerror = () => render(null);
      bi.src = opts.bgImagePath;
    } else render(null);
  });
}

function decodeFromCanvas(canvas, ctx, imagePath) {
  return new Promise((resolve, reject) => {
    const img = canvas.createImage();
    img.onload = () => {
      try {
        const maxSide = 1200;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        canvas.width = w; canvas.height = h;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const data = ctx.getImageData(0, 0, w, h);
        const code = jsQR(data.data, w, h, { inversionAttempts: 'attemptBoth' });
        resolve(code ? { data: code.data, location: code.location, width: w, height: h } : null);
      } catch (err) { reject(err); }
    };
    img.onerror = () => reject(new Error('图片读取失败'));
    img.src = imagePath;
  });
}

function classify(text) {
  if (/^https?:\/\//i.test(text)) return { type: 'url', label: '网址链接', value: text };
  if (/^WIFI:/i.test(text)) {
    const m = /T:([^;]*);S:([^;]*);P:([^;]*)/i.exec(text);
    return { type: 'wifi', label: 'Wi-Fi 配置', value: m ? '网络：' + m[2] + '\n加密：' + m[1] + '\n密码：' + (m[3] || '无') : text };
  }
  if (/^BEGIN:VCARD/i.test(text)) return { type: 'vcard', label: '电子名片', value: text };
  if (/^BEGIN:VEVENT/i.test(text)) return { type: 'event', label: '日历事件', value: text };
  if (/^mailto:|^tel:|^SMSTO:/i.test(text)) return { type: 'special', label: '快捷指令', value: text };
  if (/^geo:/i.test(text)) return { type: 'geo', label: '地理坐标', value: text };
  if (/^MEBKM:/i.test(text)) return { type: 'bookmark', label: '网页书签', value: text };
  return { type: 'text', label: '文本内容', value: text };
}

module.exports = { PRESETS, MODES, DOT_TYPES, TEXT_ARTS, buildPayload, drawQR, decodeFromCanvas, classify };
