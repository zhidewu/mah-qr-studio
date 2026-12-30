/* 通用二维码解码：图片 / 摄像头 / 内容分类 */
(function (global) {
  'use strict';
  const U = global.QRUtils;
  const M = global.QRMedia;

  function decodeImageData(imageData, width, height) {
    const fn = global.jsQR;
    if (!fn) return null;
    let result = fn(imageData, width, height, { inversionAttempts: 'dontInvert' });
    if (!result) result = fn(imageData, width, height, { inversionAttempts: 'attemptBoth' });
    return result;
  }

  function decodeCanvas(canvas) {
    const w = canvas.width, h = canvas.height;
    if (!w || !h) return [];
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
        c = document.createElement('canvas'); c.width = iw; c.height = ih;
        c.getContext('2d').drawImage(canvas, 0, 0, iw, ih);
      }
      try {
        const data = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, iw, ih);
        let code = decodeImageData(data.data, iw, ih);
        let guard = 0;
        while (code && guard < 12) {
          if (!seen.has(code.data)) { seen.add(code.data); found.push({ data: code.data, location: code.location }); }
          // 尝试遮蔽已识别区域以继续寻找同一图中的其他二维码
          const loc = code.location;
          if (!loc) break;
          const xs = [loc.topLeftCorner.x, loc.topRightCorner.x, loc.bottomRightCorner.x, loc.bottomLeftCorner.x];
          const ys = [loc.topLeftCorner.y, loc.topRightCorner.y, loc.bottomRightCorner.y, loc.bottomLeftCorner.y];
          const x0 = Math.max(0, Math.floor(Math.min.apply(null, xs)) - 6);
          const y0 = Math.max(0, Math.floor(Math.min.apply(null, ys)) - 6);
          const x1 = Math.min(iw, Math.ceil(Math.max.apply(null, xs)) + 6);
          const y1 = Math.min(ih, Math.ceil(Math.max.apply(null, ys)) + 6);
          const cctx = c.getContext('2d');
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

  function loadImageElement(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { resolve({ img, url }); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('无法读取图片：' + file.name)); };
      img.src = url;
    });
  }

  /* 解码线程池：将 jsQR 计算移出主线程，避免批量扫码时页面卡死 */
  function createDecodePool(size) {
    let workers = [];
    try {
      const n = Math.max(1, Math.min(size || 2, 4));
      for (let i = 0; i < n; i++) workers.push({ worker: new Worker('js/decode-worker.js'), busy: false, current: null });
    } catch (_) {
      workers.forEach(s => s.worker.terminate());
      return null;
    }
    let seq = 0;
    const queue = [];
    function dispatch(slot) {
      if (!slot) return;
      const job = queue.shift();
      if (!job) { slot.busy = false; return; }
      slot.busy = true;
      slot.current = job;
      slot.worker.postMessage({ id: job.id, blob: job.blob, maxDim: 1800 });
    }
    workers.forEach(slot => {
      slot.worker.onmessage = (e) => {
        const job = slot.current; slot.current = null;
        if (job) job.resolve(e.data);
        dispatch(slot);
      };
      slot.worker.onerror = () => {
        const job = slot.current; slot.current = null;
        if (job) job.resolve({ error: 'worker error' });
        dispatch(slot);
      };
    });
    return {
      decode(blob) {
        return new Promise(resolve => {
          const job = { id: ++seq, blob, resolve };
          queue.push(job);
          dispatch(workers.find(s => !s.busy));
        });
      },
      terminate() { workers.forEach(s => s.worker.terminate()); workers = []; }
    };
  }

  async function decodeFile(file, pool) {
    const previewUrl = URL.createObjectURL(file);
    if (pool) {
      try {
        const res = await pool.decode(file);
        if (res && !res.error && Array.isArray(res.codes)) {
          return { codes: res.codes, imageUrl: previewUrl, width: res.width, height: res.height };
        }
      } catch (_) { /* 降级主线程 */ }
    }
    // 主线程降级：兼容 file:// 无法创建 Worker 或 createImageBitmap 不支持的格式（如 SVG）
    try {
      const { img, url } = await loadImageElement(file);
      URL.revokeObjectURL(previewUrl);
      try {
        const naturalW = img.naturalWidth || img.width, naturalH = img.naturalHeight || img.height;
        const scale = Math.min(1, 1800 / Math.max(naturalW, naturalH));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(naturalW * scale));
        canvas.height = Math.max(1, Math.round(naturalH * scale));
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        return { codes: decodeCanvas(canvas), imageUrl: url, width: canvas.width, height: canvas.height };
      } catch (err) { URL.revokeObjectURL(url); throw err; }
    } catch (err) { URL.revokeObjectURL(previewUrl); throw err; }
  }

  function parseWifi(text) {
    const m = /^WIFI:T:([^;]*);S:([^;]*);P:([^;]*);H:([^;]*);;$/i.exec(text.trim());
    if (!m) return null;
    return { type: 'wifi', encryption: m[1] || 'nopass', ssid: unescapeWifi(m[2]), password: unescapeWifi(m[3]), hidden: m[4] === 'true' };
  }
  function unescapeWifi(s) { return s.replace(/\\([\\;,:"])/g, '$1'); }

  function parseVcard(text) {
    if (!/^BEGIN:VCARD/im.test(text)) return null;
    const get = (key) => {
      const re = new RegExp('^' + key + '(?:;[^:]*)?:(.*)$', 'im');
      const m = re.exec(text);
      return m ? m[1].trim().replace(/\\n/gi, ' ') : '';
    };
    const name = get('FN') || get('N').replace(/;/g, ' ');
    return {
      type: 'vcard', name, org: get('ORG'), title: get('TITLE'),
      phone: get('TEL'), email: get('EMAIL'), url: get('URL')
    };
  }

  function parseVevent(text) {
    if (!/^BEGIN:VEVENT/im.test(text)) return null;
    const get = (key) => {
      const m = new RegExp('^' + key + '(?:;[^:]*)?:(.*)$', 'im').exec(text);
      return m ? m[1].trim() : '';
    };
    return { type: 'event', summary: get('SUMMARY'), dtstart: get('DTSTART'), dtend: get('DTEND'), location: get('LOCATION'), description: get('DESCRIPTION') };
  }

  function classify(text) {
    const chunk = M.parseChunk(text);
    if (chunk) return { type: 'chunk', chunk };
    const wifi = parseWifi(text);
    if (wifi) return wifi;
    const vcard = parseVcard(text);
    if (vcard) return vcard;
    const vevent = parseVevent(text);
    if (vevent) return vevent;
    if (/^https?:\/\//i.test(text)) {
      let host = '';
      try { host = new URL(text).hostname; } catch (_) {}
      return { type: 'url', value: text, host };
    }
    if (/^data:([^;]+);base64,/i.test(text)) {
      const m = /^data:([^;]+);base64,(.*)$/is.exec(text);
      return { type: 'datauri', mime: m[1], data: m[2], size: U.base64ToBytes(m[2]).length };
    }
    const special = [
      [/^mailto:/i, '邮件'], [/^tel:/i, '电话'], [/^SMSTO:/i, '短信'], [/^geo:/i, '地理坐标'], [/^MEBKM:/i, '书签']
    ];
    for (const [re, label] of special) if (re.test(text)) return { type: 'special', label, value: text };
    return { type: 'text', value: text };
  }

  global.QRScanner = { decodeFile, decodeCanvas, createDecodePool, classify, parseWifi, parseVcard };
})(window);
