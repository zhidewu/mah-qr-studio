const qr = require('../../utils/qrcanvas.js');

function locStyle(loc, w, h) {
  const b = loc && (loc.boundingBox || (loc.topLeftCorner && {
    x: Math.min(loc.topLeftCorner.x, loc.bottomLeftCorner.x),
    y: Math.min(loc.topLeftCorner.y, loc.topRightCorner.y),
    width: Math.abs(loc.topRightCorner.x - loc.topLeftCorner.x),
    height: Math.abs(loc.bottomLeftCorner.y - loc.topLeftCorner.y)
  }));
  if (!b || !w || !h) return '';
  const pct = v => (Math.max(0, Math.min(100, v * 100 / (v === b.width ? w : h)))).toFixed(2);
  return 'left:' + (b.x * 100 / w).toFixed(2) + '%;top:' + (b.y * 100 / h).toFixed(2) +
    '%;width:' + (b.width * 100 / w).toFixed(2) + '%;height:' + (b.height * 100 / h).toFixed(2) + '%;';
}

Page({
  data: { result: null, results: [], previewImg: '' },

  onReady() {
    wx.createSelectorQuery().select('#decodeCanvas').fields({ node: true, size: true }).exec(res => {
      if (res && res[0] && res[0].node) {
        this._canvas = res[0].node;
        this._ctx = res[0].node.getContext('2d');
      }
    });
  },

  onShow() {
    const app = getApp();
    if (!app.globalData.verifyFrom || !app.globalData.verifyQrPath) return;
    app.globalData.verifyFrom = false;
    const path = app.globalData.verifyQrPath;
    const run = () => {
      if (!this._canvas || !this._ctx) { setTimeout(run, 100); return; }
      qr.decodeFromCanvas(this._canvas, this._ctx, path)
        .then(r => this.applyResult(r ? r.data : null, '来自「生成」页的真实解码验证', path, r))
        .catch(() => wx.showToast({ title: '验证解码失败', icon: 'none' }));
    };
    run();
  },

  applyResult(text, source, imagePath, decoded) {
    if (!text) return false;
    const item = Object.assign(qr.classify(text), {
      source: source || '',
      imagePath: imagePath || '',
      locStyle: decoded ? locStyle(decoded.location, decoded.width, decoded.height) : ''
    });
    this.setData({ result: item });
    return true;
  },

  scanCode() {
    wx.scanCode({
      onlyFromCamera: false,
      scanType: ['qrCode'],
      success: res => {
        if (!this.applyResult(res.result)) wx.showToast({ title: '未识别到二维码', icon: 'none' });
      },
      fail: err => {
        if (!err.errMsg || !err.errMsg.includes('cancel')) wx.showToast({ title: '扫码失败', icon: 'none' });
      }
    });
  },

  chooseImage() {
    wx.chooseMedia({
      count: 9, mediaType: ['image'],
      success: async res => {
        if (!this._canvas || !this._ctx) { wx.showToast({ title: '画布未就绪', icon: 'none' }); return; }
        const files = res.tempFiles || [];
        const results = [];
        let first = null;
        for (const f of files) {
          try {
            const decoded = await qr.decodeFromCanvas(this._canvas, this._ctx, f.tempFilePath);
            if (decoded && decoded.data) {
              const item = Object.assign(qr.classify(decoded.data), {
                imagePath: f.tempFilePath,
                locStyle: locStyle(decoded.location, decoded.width, decoded.height)
              });
              results.push(item);
              if (!first) first = item;
            }
          } catch (e) { /* 单张失败继续 */ }
        }
        if (first) this.setData({ result: first, results });
        else wx.showToast({ title: '未识别到二维码', icon: 'none' });
      }
    });
  },

  copyResult() {
    if (!this.data.result) return;
    wx.setClipboardData({ data: this.data.result.value });
  },

  openPreview() {
    if (this.data.result && this.data.result.imagePath) this.setData({ previewImg: this.data.result.imagePath });
  },
  closePreview() { this.setData({ previewImg: '' }); },
  noop() {}
});
