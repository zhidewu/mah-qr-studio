const qr = require('../../utils/qrcanvas.js');

Page({
  data: { result: null },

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
        .then(text => this.applyResult(text, '来自「生成」页的真实解码验证'))
        .catch(() => wx.showToast({ title: '验证解码失败', icon: 'none' }));
    };
    run();
  },

  applyResult(text, source) {
    if (!text) { wx.showToast({ title: '未识别到二维码', icon: 'none' }); return; }
    this.setData({ result: Object.assign(qr.classify(text), { source: source || '' }) });
  },

  scanCode() {
    wx.scanCode({
      onlyFromCamera: false,
      scanType: ['qrCode'],
      success: res => this.applyResult(res.result),
      fail: err => {
        if (!err.errMsg || !err.errMsg.includes('cancel')) wx.showToast({ title: '扫码失败', icon: 'none' });
      }
    });
  },

  chooseImage() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      success: res => {
        if (!this._canvas || !this._ctx) { wx.showToast({ title: '画布未就绪', icon: 'none' }); return; }
        qr.decodeFromCanvas(this._canvas, this._ctx, res.tempFiles[0].tempFilePath)
          .then(text => this.applyResult(text))
          .catch(() => wx.showToast({ title: '图片解码失败', icon: 'none' }));
      }
    });
  },

  copyResult() {
    if (!this.data.result) return;
    wx.setClipboardData({ data: this.data.result.value });
  }
});
