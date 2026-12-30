const qr = require('../../utils/qrcanvas.js');

const FRAMES   = [['none', '无边框'], ['thin', '圆角细框'], ['double', '双线画框'], ['ticket', '邮票齿孔'], ['bracket', '四角装饰'], ['glow', '柔光外框']];
const BG_MODES = [['solid', '纯色 / 线性渐变'], ['radial', '径向光晕'], ['grid', '细网格纹理'], ['dots', '波点纹理'], ['blur-image', '模糊插图背景']];
const EXPORT_TYPES = ['png', 'jpg', 'webp'];
const SHAPES   = [['square', '方形'], ['circle', '圆形']];
const WEIGHTS  = [400, 600, 700, 900];
const TEXT_POS = ['顶部 + 底部', '仅顶部', '仅底部'];
const TEXT_FONTS = [['sans', '现代无衬线'], ['serif', '优雅衬线'], ['kai', '手写楷体'], ['rounded', '圆润亲和'], ['mono', '等宽极客']];
const NUM_KEYS = ['authIndex', 'dotIndex', 'cornerIndex', 'cornerDotIndex', 'shapeIndex', 'bgModeIndex', 'frameIndex',
  'textFontIndex', 'textArtIndex', 'weightIndex', 'textPosIndex', 'ecIndex', 'gradientAngle',
  'logoSize', 'logoMargin', 'frameWidth', 'frameRadius', 'textSize', 'textSpacing', 'textOffset', 'qrMargin', 'bgOverlay', 'exportIndex'];
const CAPACITY = { L: 2953, M: 2331, Q: 1663, H: 1273 };

function utf8Len(s) {
  let n = 0;
  for (const ch of String(s)) { const c = ch.codePointAt(0); n += c < 128 ? 1 : c < 2048 ? 2 : c < 65536 ? 3 : 4; }
  return n;
}
function luminance(hex) {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

function presetToData(p) {
  const idx = (list, val) => Math.max(0, list.findIndex(x => x[0] === val));
  return {
    presetId: p.id,
    fg: p.fg, bg: p.bg, fg2: p.fg2, bg2: p.bg2,
    fgGrad: !!p.fgGrad, bgGrad: !!p.bgGrad,
    dotIndex: idx(qr.DOT_TYPES, p.dot),
    cornerIndex: idx(qr.DOT_TYPES, p.cs),
    cornerDotIndex: idx(qr.DOT_TYPES, p.cd),
    shapeIndex: idx(SHAPES, p.shape),
    frameIndex: idx(FRAMES, p.frame),
    frameColor: p.frameColor, frameWidth: p.frameWidth, frameRadius: p.frameRadius,
    bgModeIndex: idx(BG_MODES, p.bgMode),
    textColor: p.textColor
  };
}

Page({
  data: Object.assign({
    modes: qr.MODES,
    mode: 'text',
    text: '码绘 QR Studio · 本地创意二维码工坊',
    url: '', ssid: '', pass: '', auths: ['WPA / WPA2', 'WEP', '无密码'], authIndex: 0,
    vcName: '', vcPhone: '', vcEmail: '', vcOrg: '',
    emailTo: '', emailSubject: '', emailBody: '',
    smsPhone: '', smsBody: '',
    geoLat: '', geoLng: '', geoLabel: '',
    evTitle: '', evStart: '', evLocation: '',
    bmTitle: '', bmUrl: '',
    presets: qr.PRESETS,
    dotNames: qr.DOT_TYPES.map(x => x[1]),
    cornerNames: qr.DOT_TYPES.map(x => x[1]),
    shapeNames: SHAPES.map(x => x[1]),
    frameNames: FRAMES.map(x => x[1]),
    bgModeNames: BG_MODES.map(x => x[1]), bgImagePath: '', bgOverlay: 25,
    exportNames: ['PNG 图片', 'JPEG 图片', 'WebP 图片'], exportIndex: 0,
    textArtNames: qr.TEXT_ARTS.map(x => x[1]), textArtIndex: 0,
    textFontNames: TEXT_FONTS.map(x => x[1]), textFontIndex: 0,
    weightNames: ['常规 400', '半粗 600', '加粗 700', '特粗 900'], weightIndex: 1,
    textPosNames: TEXT_POS, textPosIndex: 0,
    ecLevels: ['L · 约 7%', 'M · 约 15%', 'Q · 约 25%', 'H · 约 30%'], ecIndex: 2,
    gradientAngle: 45, bgQuietPlate: false,
    title: '', subtitle: '', textSize: 20, textSpacing: 1, textOffset: 0,
    logoPath: '', logoSize: 18, logoMargin: 8, logoHideDots: true,
    cropOpen: false, cropSrc: '', cropShape: 'rounded', cropZoom: 100, cropScale: 1,
    cropX: 0, cropY: 0, cropLeft: 0, cropTop: 0, cropBaseW: 260, cropBaseH: 260, cropPreview: '',
    qrMargin: 24,
    blocks: { preset: false, dots: false, color: false, logo: false, bg: false, frame: false, text: false, encode: false },
    allOpen: false,
    summaries: { preset: '经典墨黑', dots: '方形 · 方形', color: '纯色', logo: '未选择', bg: '纯色 / 线性渐变', frame: '圆角细框', text: '未添加', encode: 'Q · 560px' },
    generated: false,
    status: '',
    miniVisible: false,
    miniImg: '',
    miniMeta: '点击「回到预览」查看完整尺寸',
    safetyText: '',
    capacityHint: '单码文本上限约 1663 字节'
  }, presetToData(qr.PRESETS[0])),

  onReady() {
    wx.createSelectorQuery().select('#qrCanvas').fields({ node: true, size: true }).exec(res => {
      if (!res || !res[0] || !res[0].node) { this.setData({ status: '画布初始化失败，请升级微信版本' }); return; }
      this._canvas = res[0].node;
      this._ctx = res[0].node.getContext('2d');
      const cssSize = Math.min(res[0].width, res[0].height);
      const dpr = (wx.getWindowInfo ? wx.getWindowInfo().pixelRatio : wx.getSystemInfoSync().pixelRatio) || 2;
      const scale = Math.min(3, dpr) * 2;
      this._logicalSize = cssSize;
      this._canvas.width = Math.round(cssSize * scale);
      this._canvas.height = Math.round(cssSize * scale);
      this._ctx.scale(scale, scale);
      this.refreshSummaries();
      this.generate();
    });
    wx.createSelectorQuery().select('#cropCanvas').fields({ node: true }).exec(res => {
      if (res && res[0] && res[0].node) {
        this._cropCanvas = res[0].node;
        this._cropCtx = res[0].node.getContext('2d');
      }
    });
    // 预览卡滚出视口时显示吸顶缩略条，与安卓端一致
    this._observer = wx.createIntersectionObserver(this).relativeToViewport({ top: 0 });
    this._observer.observe('#previewCard', res => {
      this.setData({ miniVisible: res.intersectionRatio <= 0 });
    });
  },

  onUnload() { if (this._observer) this._observer.disconnect(); },

  backToPreview() { wx.pageScrollTo({ selector: '#previewCard', duration: 280 }); },

  toggleBlock(e) {
    const key = e.currentTarget.dataset.block;
    const next = Object.assign({}, this.data.blocks, { [key]: !this.data.blocks[key] });
    const vals = Object.keys(next).map(k => next[k]);
    this.setData({ blocks: next, allOpen: vals.every(Boolean) });
  },

  toggleAllBlocks() {
    const open = !this.data.allOpen;
    const blocks = {};
    Object.keys(this.data.blocks).forEach(k => { blocks[k] = open; });
    this.setData({ blocks, allOpen: open });
  },

  pickPreset(e) {
    const p = qr.PRESETS.find(x => x.id === e.currentTarget.dataset.id) || qr.PRESETS[0];
    this.setData(presetToData(p), () => { this.refreshSummaries(); this.scheduleGenerate(); });
  },

  switchMode(e) { this.setData({ mode: e.currentTarget.dataset.id, generated: false }); this.generate(); },

  onField(e) {
    const key = e.currentTarget.dataset.key;
    const val = NUM_KEYS.includes(key) ? Number(e.detail.value) : e.detail.value;
    this.setData({ [key]: val }, () => { this.refreshSummaries(); this.scheduleGenerate(); });
  },

  chooseLogo() {
    wx.chooseMedia({
      count: 1, mediaType: ['image'],
      success: res => {
        const path = res.tempFiles[0].tempFilePath;
        this._rawLogoPath = path;
        this.setData({ logoPath: path, logoHideDots: true }, () => { this.refreshSummaries(); this.generate(); });
        this.openCrop(path);
      }
    });
  },

  removeLogo() {
    this._rawLogoPath = '';
    this.setData({ logoPath: '' }, () => { this.refreshSummaries(); this.generate(); });
  },

  chooseBgImage() {
    wx.chooseMedia({
      count: 1, mediaType: ['image'],
      success: res => {
        this.setData({ bgImagePath: res.tempFiles[0].tempFilePath, bgModeIndex: 4 }, () => { this.refreshSummaries(); this.generate(); });
      }
    });
  },

  removeBgImage() {
    this.setData({ bgImagePath: '' }, () => { this.refreshSummaries(); this.generate(); });
  },

  noop() {},
  cropClose() { this.setData({ cropOpen: false }); },

  openCrop(src) {
    const path = typeof src === 'string' ? src : this._rawLogoPath;
    if (!path) return;
    wx.getImageInfo({
      src: path,
      success: info => {
        const V = 260, iw = info.width, ih = info.height;
        const baseW = iw >= ih ? V * iw / ih : V;
        const baseH = iw >= ih ? V : V * ih / iw;
        this._cropInfo = { iw, ih, V, baseW, baseH };
        this.setData({
          cropSrc: path, cropBaseW: baseW, cropBaseH: baseH,
          cropLeft: (V - baseW) / 2, cropTop: (V - baseH) / 2,
          cropZoom: 100, cropScale: 1, cropX: 0, cropY: 0, cropPreview: '', cropOpen: true
        }, () => this.renderCropPreview());
      },
      fail: () => wx.showToast({ title: '图片读取失败', icon: 'none' })
    });
  },

  clampCrop(scale, x, y) {
    const info = this._cropInfo;
    if (!info) return { cropScale: scale, cropX: x, cropY: y };
    const maxX = Math.max(0, (info.baseW * scale - info.V) / 2);
    const maxY = Math.max(0, (info.baseH * scale - info.V) / 2);
    return { cropScale: scale, cropX: Math.max(-maxX, Math.min(maxX, x)), cropY: Math.max(-maxY, Math.min(maxY, y)) };
  },

  setCropShape(e) {
    this.setData({ cropShape: e.currentTarget.dataset.shape }, () => this.renderCropPreview());
  },

  onCropZoom(e) {
    const zoom = Number(e.detail.value);
    const c = this.clampCrop(zoom / 100, this.data.cropX, this.data.cropY);
    this.setData(Object.assign({ cropZoom: zoom }, c), () => this.renderCropPreview());
  },

  cropTouchStart(e) {
    const t = e.touches[0];
    this._tx = t.clientX; this._ty = t.clientY;
    this._cx = this.data.cropX; this._cy = this.data.cropY;
  },

  cropTouchMove(e) {
    const t = e.touches[0];
    const c = this.clampCrop(this.data.cropScale, this._cx + (t.clientX - this._tx), this._cy + (t.clientY - this._ty));
    this.setData(c);
    clearTimeout(this._cropTimer);
    this._cropTimer = setTimeout(() => this.renderCropPreview(), 80);
  },

  cropTouchEnd() { this.renderCropPreview(); },

  renderCropPreview() {
    return new Promise(resolve => {
      const info = this._cropInfo, d = this.data;
      if (!info || !this._cropCanvas || !d.cropSrc) return resolve('');
      const W = info.baseW * d.cropScale, H = info.baseH * d.cropScale, V = info.V;
      const sxRatio = Math.max(0, ((W - V) / 2 - d.cropX) / W);
      const syRatio = Math.max(0, ((H - V) / 2 - d.cropY) / H);
      const swRatio = Math.min(1 - sxRatio, V / W), shRatio = Math.min(1 - syRatio, V / H);
      const img = this._cropCanvas.createImage();
      img.onload = () => {
        const ctx = this._cropCtx, S = 256;
        this._cropCanvas.width = S; this._cropCanvas.height = S;
        ctx.clearRect(0, 0, S, S);
        ctx.save();
        const r = d.cropShape === 'circle' ? S / 2 : d.cropShape === 'rounded' ? S * 0.14 : 0;
        ctx.beginPath();
        if (r >= S / 2) ctx.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2);
        else {
          ctx.moveTo(r, 0); ctx.lineTo(S - r, 0); ctx.quadraticCurveTo(S, 0, S, r);
          ctx.lineTo(S, S - r); ctx.quadraticCurveTo(S, S, S - r, S);
          ctx.lineTo(r, S); ctx.quadraticCurveTo(0, S, 0, S - r);
          ctx.lineTo(0, r); ctx.quadraticCurveTo(0, 0, r, 0);
        }
        ctx.closePath(); ctx.clip();
        ctx.drawImage(img, info.iw * sxRatio, info.ih * syRatio, info.iw * swRatio, info.ih * shRatio, 0, 0, S, S);
        ctx.restore();
        wx.canvasToTempFilePath({
          canvas: this._cropCanvas,
          success: res => { this.setData({ cropPreview: res.tempFilePath }); resolve(res.tempFilePath); },
          fail: () => resolve('')
        });
      };
      img.onerror = () => resolve('');
      img.src = d.cropSrc;
    });
  },

  cropApply() {
    this.renderCropPreview().then(path => {
      if (path) this.setData({ logoPath: path, cropOpen: false }, () => { this.refreshSummaries(); this.generate(); });
      else wx.showToast({ title: '裁剪失败', icon: 'none' });
    });
  },

  scheduleGenerate() {
    clearTimeout(this._inputTimer);
    this._inputTimer = setTimeout(() => this.generate(), 220);
  },

  refreshSummaries() {
    const d = this.data;
    this.setData({
      capacityHint: '单码文本上限约 ' + CAPACITY[['L', 'M', 'Q', 'H'][d.ecIndex]] + ' 字节',
      summaries: {
      preset: (qr.PRESETS.find(p => p.id === d.presetId) || qr.PRESETS[0]).name,
      dots: d.dotNames[d.dotIndex] + ' · ' + d.cornerNames[d.cornerIndex],
      color: (d.fgGrad || d.bgGrad) ? '渐变' : '纯色',
      logo: d.logoPath ? '已选择' : '未选择',
      bg: d.bgModeNames[d.bgModeIndex] + (d.bgModeIndex === 4 ? (d.bgImagePath ? ' · 已选' : ' · 未选') : ''),
      frame: d.frameNames[d.frameIndex],
      text: (d.title || d.subtitle) ? d.textArtNames[d.textArtIndex] + ' · ' + d.textSize + 'px' : '未添加',
      encode: ['L', 'M', 'Q', 'H'][d.ecIndex] + ' · 560px'
    }});
  },

  currentPayload() {
    const d = this.data;
    return qr.buildPayload(d.mode, {
      text: d.text, url: d.url,
      ssid: d.ssid, pass: d.pass, auth: ['WPA', 'WEP', 'nopass'][d.authIndex],
      name: d.vcName, phone: d.vcPhone, email: d.vcEmail, org: d.vcOrg,
      emailTo: d.emailTo, emailSubject: d.emailSubject, emailBody: d.emailBody,
      smsPhone: d.smsPhone, smsBody: d.smsBody,
      geoLat: d.geoLat, geoLng: d.geoLng, geoLabel: d.geoLabel,
      evTitle: d.evTitle, evStart: d.evStart, evLocation: d.evLocation,
      bmTitle: d.bmTitle, bmUrl: d.bmUrl
    });
  },

  currentOpts() {
    const d = this.data;
    const title = (d.textPosIndex === 0 || d.textPosIndex === 1) ? d.title : '';
    const subtitle = (d.textPosIndex === 0 || d.textPosIndex === 2) ? d.subtitle : '';
    return {
      width: this._logicalSize || 560,
      ecLevel: ['L', 'M', 'Q', 'H'][d.ecIndex],
      fg: d.fg, bg: d.bg, fg2: d.fg2, bg2: d.bg2,
      fgGrad: d.fgGrad, bgGrad: d.bgGrad, gradientAngle: d.gradientAngle,
      bgMode: BG_MODES[d.bgModeIndex][0], bgQuietPlate: d.bgQuietPlate,
      bgImagePath: d.bgModeIndex === 4 ? d.bgImagePath : '', bgOverlay: Number(d.bgOverlay),
      dot: qr.DOT_TYPES[d.dotIndex][0],
      cs: qr.DOT_TYPES[d.cornerIndex][0],
      cd: qr.DOT_TYPES[d.cornerDotIndex][0],
      shape: SHAPES[d.shapeIndex][0],
      frame: FRAMES[d.frameIndex][0], frameColor: d.frameColor,
      frameWidth: Number(d.frameWidth), frameRadius: Number(d.frameRadius),
      title, subtitle,
      textFont: TEXT_FONTS[d.textFontIndex][0],
      textArt: qr.TEXT_ARTS[d.textArtIndex][0],
      textSize: Number(d.textSize), textWeight: WEIGHTS[d.weightIndex],
      textSpacing: Number(d.textSpacing), textOffset: Number(d.textOffset),
      textColor: d.textColor,
      logoPath: d.logoPath, logoSize: Number(d.logoSize), logoMargin: Number(d.logoMargin), logoHideDots: d.logoHideDots,
      margin: Number(d.qrMargin)
    };
  },

  updateSafety(payload) {
    const d = this.data, warns = [];
    if (/^#[0-9a-f]{6}$/i.test(d.fg) && /^#[0-9a-f]{6}$/i.test(d.bg)) {
      const a = luminance(d.fg), b = luminance(d.bg);
      if ((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) < 3) warns.push('对比度偏低，建议浅底深码');
    }
    const ec = ['L', 'M', 'Q', 'H'][d.ecIndex];
    if (utf8Len(payload) > CAPACITY[ec] * 0.8) warns.push('内容接近容量上限，建议缩短或提高纠错等级');
    if (d.logoPath && d.logoSize > 25) warns.push('插图偏大，建议 ≤ 25%');
    if (d.logoPath && d.ecIndex < 2) warns.push('使用插图建议设为 Q 或 H 纠错');
    this.setData({ safetyText: warns.length ? '提示：' + warns.join('；') : '可扫性良好 · 对比度与容量均在安全范围' });
  },

  updateMiniBar(payload) {
    const d = this.data;
    this.setData({ miniMeta: utf8Len(payload) + ' 字节 · ' + ['L', 'M', 'Q', 'H'][d.ecIndex] + ' 级纠错' });
    wx.canvasToTempFilePath({
      canvas: this._canvas,
      success: res => {
        this.setData({ miniImg: res.tempFilePath });
        getApp().globalData.verifyQrPath = res.tempFilePath;
      }
    });
  },

  verifyQr() {
    const app = getApp();
    if (!app.globalData.verifyQrPath) { wx.showToast({ title: '请先生成二维码', icon: 'none' }); return; }
    app.globalData.verifyFrom = true;
    wx.switchTab({ url: '/pages/scan/scan' });
  },

  generate() {
    if (!this._canvas || !this._ctx) return;
    const seq = (this._genSeq || 0) + 1;
    this._genSeq = seq;
    const payload = this.currentPayload();
    if (!payload) { this.setData({ generated: false, status: '请先输入内容', safetyText: '' }); return; }
    qr.drawQR(this._canvas, this._ctx, payload, this.currentOpts()).then(info => {
      if (seq !== this._genSeq) return;
      this.setData({ generated: true, status: '已生成 · 版本 V' + info.version + ' · ' + info.length + ' 字符' });
      this.updateSafety(payload);
      this.updateMiniBar(payload);
    }).catch(err => {
      if (seq !== this._genSeq) return;
      this.setData({ generated: false, status: '生成失败：' + err.message });
    });
  },

  saveImage() {
    if (!this._canvas) return;
    wx.canvasToTempFilePath({
      canvas: this._canvas,
      fileType: EXPORT_TYPES[this.data.exportIndex] || 'png',
      success: res => {
        wx.saveImageToPhotosAlbum({
          filePath: res.tempFilePath,
          success: () => wx.showToast({ title: '已保存', icon: 'success' }),
          fail: err => {
            if (err.errMsg && err.errMsg.includes('auth')) {
              wx.showModal({ title: '需要相册权限', content: '请在设置中允许保存到相册', success: r => { if (r.confirm) wx.openSetting(); } });
            } else wx.showToast({ title: '保存失败', icon: 'none' });
          }
        });
      }
    });
  }
});
