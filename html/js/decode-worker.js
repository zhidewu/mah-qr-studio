/* 二维码解码 Worker：在独立线程完成位图转换与 jsQR 识别，避免阻塞主线程 */
importScripts('../vendor/jsQR.js');

function decodeImageData(imageData, width, height) {
  if (!self.jsQR) return null;
  let result = self.jsQR(imageData, width, height, { inversionAttempts: 'dontInvert' });
  if (!result) result = self.jsQR(imageData, width, height, { inversionAttempts: 'attemptBoth' });
  return result;
}

function scanCanvas(canvas, w, h) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const found = [];
  const seen = new Set();
  const scales = [1];
  const maxDim = Math.max(w, h);
  if (maxDim > 1400) scales.push(1400 / maxDim);
  if (maxDim < 500) scales.push(Math.min(3, 900 / maxDim));

  for (const s of scales) {
    let c = canvas, iw = w, ih = h;
    if (s !== 1) {
      iw = Math.max(1, Math.round(w * s)); ih = Math.max(1, Math.round(h * s));
      c = new OffscreenCanvas(iw, ih);
      c.getContext('2d').drawImage(canvas, 0, 0, iw, ih);
    }
    try {
      const cctx = c.getContext('2d', { willReadFrequently: true });
      let code = decodeImageData(cctx.getImageData(0, 0, iw, ih).data, iw, ih);
      let guard = 0;
      while (code && guard < 12) {
        if (!seen.has(code.data)) { seen.add(code.data); found.push({ data: code.data, location: code.location }); }
        const loc = code.location;
        if (!loc) break;
        const xs = [loc.topLeftCorner.x, loc.topRightCorner.x, loc.bottomRightCorner.x, loc.bottomLeftCorner.x];
        const ys = [loc.topLeftCorner.y, loc.topRightCorner.y, loc.bottomRightCorner.y, loc.bottomLeftCorner.y];
        const x0 = Math.max(0, Math.floor(Math.min.apply(null, xs)) - 6);
        const y0 = Math.max(0, Math.floor(Math.min.apply(null, ys)) - 6);
        const x1 = Math.min(iw, Math.ceil(Math.max.apply(null, xs)) + 6);
        const y1 = Math.min(ih, Math.ceil(Math.max.apply(null, ys)) + 6);
        cctx.fillStyle = '#ffffff';
        cctx.fillRect(x0, y0, x1 - x0, y1 - y0);
        code = decodeImageData(cctx.getImageData(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0)).data, x1 - x0, y1 - y0);
        guard++;
      }
    } catch (_) { /* 单尺度失败不影响其他尺度 */ }
    if (found.length && s === 1) break;
  }
  return found;
}

self.onmessage = async (e) => {
  const { id, blob, maxDim } = e.data || {};
  try {
    if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') {
      throw new Error('Worker 能力不足');
    }
    const bmp = await createImageBitmap(blob);
    const scale = Math.min(1, (maxDim || 1800) / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close();
    self.postMessage({ id, codes: scanCanvas(canvas, w, h), width: w, height: h });
  } catch (err) {
    self.postMessage({ id, error: err && err.message ? err.message : String(err) });
  }
};
