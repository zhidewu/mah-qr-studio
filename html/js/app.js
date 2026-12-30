/* 码绘 QR Studio - 主控制器 */
(function (global) {
  'use strict';
  const U = global.QRUtils, G = global.QRGenerator, M = global.QRMedia, S = global.QRScanner;
  const $ = id => document.getElementById(id);

  const state = {
    mode: 'text',
    style: Object.assign({}, U.DEFAULT_STYLE),
    qr: null,
    payload: '',
    chunks: [],
    chunkIndex: 0,
    mediaSummary: null,
    mediaFile: null,
    logoDataUrl: null,
    logoSourceUrl: null,
    logoName: '',
    logoShape: 'rounded',
    bgImageDataUrl: null,
    scanRecords: [],
    scanTextSet: new Set(),
    scanVisibleLimit: 30,
    scanImageUrls: [],
    chunkPool: new Map(),
    cameraStream: null,
    cameraTimer: null,
    decodePool: null,
    renderSeq: 0
  };

  /* ---------------- 通用辅助 ---------------- */
  function debounce(fn, ms) {
    let t; return function () { clearTimeout(t); t = setTimeout(fn.apply.bind(fn, this, arguments), ms); };
  }
  function sniffImageMime(bytes) {
    if (bytes.length < 12) return null;
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47) return 'image/png';
    if (bytes[0] === 0xFF && bytes[1] === 0xD8) return 'image/jpeg';
    if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return 'image/gif';
    if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[6] === 0x57 && bytes[7] === 0x45 && bytes[8] === 0x42 && bytes[9] === 0x50) return 'image/webp';
    return null;
  }

  function readAsDataUrl(file) {
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = async () => {
        let url = r.result;
        // 无扩展名 / 空 MIME 的缓存图片按文件头识别，避免生成 data:application/octet-stream
        if (!/^data:image\//i.test(url)) {
          try {
            const mime = sniffImageMime(new Uint8Array(await file.arrayBuffer()));
            if (mime) url = 'data:' + mime + ';base64,' + url.split(',')[1];
          } catch (_) { /* 保留原结果 */ }
        }
        res(url);
      };
      r.onerror = () => rej(new Error('读取图片失败'));
      r.readAsDataURL(file);
    });
  }

  async function normalizeImageUpload(file, maxDim) {
    const rawUrl = await readAsDataUrl(file);
    const img = await new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = () => rej(new Error('图片无法解码，请更换为标准的 PNG / JPG / WebP 图片'));
      im.src = rawUrl;
    });
    const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    if (!w || !h) throw new Error('图片尺寸无效');
    const scale = Math.min(1, (maxDim || 512) / Math.max(w, h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    // 统一转存为标准 8-bit PNG，剥离异常元数据并限制体积
    return { url: canvas.toDataURL('image/png'), optimized: scale < 1, width: w, height: h };
  }

  function loadImageUrl(url) {
    return new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = () => rej(new Error('图片无法解码，请更换为标准的 PNG / JPG / WebP 图片'));
      im.src = url;
    });
  }

  function computeFit(img, cw, ch) {
    const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    const scale = Math.min(cw / w, ch / h);
    const dw = w * scale, dh = h * scale;
    return { x: (cw - dw) / 2, y: (ch - dh) / 2, w: dw, h: dh, scale };
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }

  function cropToDataUrl(img, box, fit, shape) {
    const sx = (box.x - fit.x) / fit.scale;
    const sy = (box.y - fit.y) / fit.scale;
    const sSide = Math.min(box.size / fit.scale, (img.naturalWidth || img.width) - sx,
      (img.naturalHeight || img.height) - sy);
    const out = document.createElement('canvas');
    out.width = 256; out.height = 256;
    const ctx = out.getContext('2d');
    ctx.drawImage(img, Math.max(0, sx), Math.max(0, sy), Math.max(1, sSide), Math.max(1, sSide), 0, 0, 256, 256);
    if (shape && shape !== 'square') {
      ctx.globalCompositeOperation = 'destination-in';
      ctx.beginPath();
      if (shape === 'circle') ctx.arc(128, 128, 128, 0, Math.PI * 2);
      else roundRectPath(ctx, 2, 2, 252, 252, 44);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
    return out.toDataURL('image/png');
  }

  const cropState = { img: null, zoom: 1, ox: 0, oy: 0, shape: 'rounded', box: null, fit: null, resultUrl: null,
    dragging: false, startX: 0, startY: 0, startOx: 0, startOy: 0 };

  function renderCrop() {
    const canvas = $('cropCanvas'), boxEl = $('cropBox'), img = cropState.img;
    if (!img) return;
    const cw = canvas.width, ch = canvas.height;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#eef0f8'; ctx.fillRect(0, 0, cw, ch);
    const fit = computeFit(img, cw, ch);
    ctx.drawImage(img, fit.x, fit.y, fit.w, fit.h);
    cropState.fit = fit;
    const size = Math.max(40, Math.min(fit.w, fit.h) / cropState.zoom);
    let bx = (cw - size) / 2 + cropState.ox;
    let by = (ch - size) / 2 + cropState.oy;
    bx = Math.max(0, Math.min(cw - size, bx));
    by = Math.max(0, Math.min(ch - size, by));
    cropState.ox = bx - (cw - size) / 2;
    cropState.oy = by - (ch - size) / 2;
    cropState.box = { x: bx, y: by, size };
    boxEl.style.left = bx + 'px'; boxEl.style.top = by + 'px';
    boxEl.style.width = size + 'px'; boxEl.style.height = size + 'px';
    boxEl.style.borderRadius = cropState.shape === 'circle' ? '50%' : cropState.shape === 'square' ? '2px' : '10px';
    $('cropZoomVal').textContent = Math.round(cropState.zoom * 100) + '%';
    cropState.resultUrl = cropToDataUrl(img, cropState.box, fit, cropState.shape);
    $('cropPreview').innerHTML = '';
    const p = el('img'); p.src = cropState.resultUrl; p.alt = '裁剪预览';
    $('cropPreview').appendChild(p);
  }

  async function openCropModal() {
    if (!state.logoSourceUrl) return;
    try {
      cropState.img = await loadImageUrl(state.logoSourceUrl);
      cropState.zoom = 1; cropState.ox = 0; cropState.oy = 0;
      cropState.shape = state.logoShape || 'rounded';
      $('cropShape').value = cropState.shape;
      $('cropZoom').value = 100;
      $('cropModal').classList.remove('hidden');
      renderCrop();
    } catch (err) { U.toast(err.message, true); }
  }

  function closeCropModal() { $('cropModal').classList.add('hidden'); }

  function updateLogoThumb() {
    $('logoThumb').innerHTML = '';
    const img = el('img'); img.src = state.logoDataUrl; img.alt = '插图缩略图';
    $('logoThumb').appendChild(img);
    $('logoThumb').classList.remove('hidden');
    $('logoCropBtn').classList.remove('hidden');
  }

  async function applyLogoFile(file) {
    try {
      const rawUrl = await readAsDataUrl(file);
      const img = await loadImageUrl(rawUrl);
      state.logoSourceUrl = rawUrl;
      state.logoName = file.name || '剪贴板图片';
      const fit = computeFit(img, 300, 300);
      const side = Math.min(fit.w, fit.h);
      const box = { x: (300 - side) / 2, y: (300 - side) / 2, size: side };
      state.logoDataUrl = cropToDataUrl(img, box, fit, state.logoShape || 'rounded');
      $('logoName').textContent = state.logoName + '（已裁剪）';
      updateLogoThumb();
      $('logoHideDots').checked = true;
      syncStyleFromUI(); scheduleRender();
    } catch (err) {
      state.logoDataUrl = null; state.logoSourceUrl = null; state.logoName = '';
      $('logoThumb').innerHTML = ''; $('logoThumb').classList.add('hidden');
      $('logoCropBtn').classList.add('hidden');
      $('logoName').textContent = '未选择';
      syncStyleFromUI(); scheduleRender();
      U.toast(err.message, true);
    }
  }
  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function getDecodePool() {
    if (state.decodePool === null) {
      const n = Math.max(2, Math.min(4, (navigator.hardwareConcurrency || 4) - 1));
      state.decodePool = S.createDecodePool(n);
    }
    return state.decodePool;
  }
  function showProgress(prefix, text, done, total) {
    const box = $(prefix + 'Progress');
    if (!box) return;
    const pct = total > 0 ? Math.round(done / total * 100) : 0;
    box.classList.remove('hidden');
    $(prefix + 'ProgressText').textContent = text;
    $(prefix + 'ProgressPct').textContent = pct + '%';
    $(prefix + 'ProgressFill').style.width = pct + '%';
  }
  function hideProgress(prefix) {
    const box = $(prefix + 'Progress');
    if (box) box.classList.add('hidden');
  }
  function yieldFrame() {
    return new Promise(r => setTimeout(r, 0));
  }
  function setStatus(text, kind) {
    const node = $('previewStatus');
    node.textContent = text;
    node.className = 'status-pill' + (kind ? ' is-' + kind : '');
  }
  function showPreviewEmpty(title, sub) {
    $('qrMount').innerHTML = '';
    $('galleryMount').innerHTML = '';
    $('galleryMount').classList.add('hidden');
    $('galleryControls').classList.add('hidden');
    $('downloadBtn').disabled = true;
    $('copyImageBtn').disabled = true;
    $('downloadZipBtn').classList.add('hidden');
    $('downloadZipBtn').disabled = true;
    let empty = $('previewEmpty');
    if (!empty) {
      empty = el('div', 'preview-empty');
      empty.id = 'previewEmpty';
      empty.innerHTML = '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="8" y="8" width="18" height="18" rx="3"/><rect x="38" y="8" width="18" height="18" rx="3"/><rect x="8" y="38" width="18" height="18" rx="3"/><path d="M38 38h6v6h-6zm12 0h6v6h-6zm-12 12h6v6h-6zm12 0h6v6h-6z"/></svg>';
      $('previewStage').appendChild(empty);
    }
    empty.querySelector('strong').textContent = title;
    empty.querySelector('span').textContent = sub || '';
    empty.classList.remove('hidden');
    $('previewMetrics').innerHTML = '';
    $('safetyBox').classList.add('hidden');
    updateMiniPreview();
  }
  function hidePreviewEmpty() { $('previewEmpty').classList.add('hidden'); }

  function refreshMiniBarVisibility() {
    const bar = $('miniPreviewBar');
    if (!bar) return;
    const narrow = window.innerWidth <= 860 && $('view-create').classList.contains('is-active');
    const card = document.querySelector('.preview-card');
    const outOfView = card ? card.getBoundingClientRect().bottom < 130 : false;
    bar.classList.toggle('hidden', !(narrow && outOfView && !!$('qrMount').querySelector('svg')));
  }

  let miniSeq = 0;
  async function updateMiniPreview() {
    const bar = $('miniPreviewBar');
    if (!bar) return;
    const svg = $('qrMount').querySelector('svg');
    const seq = ++miniSeq;
    if (!svg) { $('miniQr').innerHTML = ''; bar.classList.add('hidden'); return; }
    $('miniStatus').textContent = $('previewStatus').textContent;
    $('miniMeta').textContent = state.chunks.length > 1
      ? '分片 ' + (state.chunkIndex + 1) + ' / ' + state.chunks.length + ' · ' + state.style.ecLevel + ' 级'
      : U.formatBytes(new TextEncoder().encode(state.payload || '').length) + ' · ' + state.style.ecLevel + ' 级纠错';
    $('miniDownloadBtn').disabled = $('downloadBtn').disabled;
    try {
      // 转成独立位图缩略图，避免克隆 SVG 导致 clipPath ID 冲突破坏主二维码
      const blob = await U.svgToPngBlob(svg, 92, 92, 'png');
      if (seq !== miniSeq) return;
      const url = await new Promise(res => {
        const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob);
      });
      if (seq !== miniSeq) return;
      const img = el('img'); img.src = url; img.alt = '二维码缩略图';
      $('miniQr').innerHTML = '';
      $('miniQr').appendChild(img);
      refreshMiniBarVisibility();
    } catch (_) { /* 缩略图失败不影响主预览 */ }
  }

  /* ---------------- 内容构建 ---------------- */
  function buildMoreFields() {
    const type = $('moreType').value;
    const defs = {
      email: [['to', '收件人', 'name@example.com'], ['subject', '主题', '邮件主题'], ['body', '正文', '邮件内容']],
      sms: [['phone', '电话号码', '13800000000'], ['message', '短信内容', '你好']],
      geo: [['lat', '纬度', '39.9042'], ['lon', '经度', '116.4074'], ['query', '地点标签（可选）', '北京']],
      event: [['summary', '事件标题', '项目评审会'], ['dtstart', '开始时间', '20261225T100000'], ['dtend', '结束时间', '20261225T110000'], ['location', '地点', '会议室 A'], ['description', '说明', '']],
      bookmark: [['title', '书签标题', '示例站点'], ['url', '网址', 'https://example.com']]
    }[type] || [];
    const host = $('moreFields');
    host.innerHTML = '';
    const grid = el('div', 'form-grid');
    defs.forEach(([key, label, ph]) => {
      const wrap = el('div');
      const lab = el('label', 'field-label', label); lab.htmlFor = 'more_' + key;
      const inp = el('input', 'input'); inp.id = 'more_' + key; inp.placeholder = ph;
      wrap.append(lab, inp); grid.appendChild(wrap);
    });
    host.appendChild(grid);
    grid.addEventListener('input', debounce(scheduleRender, 120));
  }

  function getMorePayload() {
    const v = k => ($('more_' + k) ? $('more_' + k).value.trim() : '');
    switch ($('moreType').value) {
      case 'email': {
        if (!v('to')) return '';
        const p = new URLSearchParams();
        if (v('subject')) p.set('subject', v('subject'));
        if (v('body')) p.set('body', v('body'));
        return 'mailto:' + v('to') + (p.toString() ? '?' + p.toString() : '');
      }
      case 'sms': return v('phone') ? 'SMSTO:' + v('phone') + ':' + v('message') : '';
      case 'geo': return v('lat') && v('lon') ? 'geo:' + v('lat') + ',' + v('lon') + (v('query') ? '?q=' + encodeURIComponent(v('query')) : '') : '';
      case 'event': {
        if (!v('summary')) return '';
        const lines = ['BEGIN:VEVENT', 'SUMMARY:' + v('summary')];
        if (v('dtstart')) lines.push('DTSTART:' + v('dtstart'));
        if (v('dtend')) lines.push('DTEND:' + v('dtend'));
        if (v('location')) lines.push('LOCATION:' + v('location'));
        if (v('description')) lines.push('DESCRIPTION:' + v('description'));
        lines.push('END:VEVENT');
        return lines.join('\r\n');
      }
      case 'bookmark': return v('url') ? 'MEBKM:TITLE:' + v('title') + ';URL:' + v('url') + ';;' : '';
    }
    return '';
  }

  function getContent() {
    switch (state.mode) {
      case 'text': return $('textInput').value;
      case 'url': {
        const raw = $('urlInput').value.trim();
        if (!raw) return '';
        return /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : 'https://' + raw;
      }
      case 'media': return state.chunks.length ? state.chunks[state.chunkIndex] : '';
      case 'wifi': {
        const ssid = $('wifiSsid').value.trim();
        if (!ssid) return '';
        const esc = s => s.replace(/([\\;,:"])/g, '\\$1');
        const auth = $('wifiAuth').value;
        return 'WIFI:T:' + auth + ';S:' + esc(ssid) + ';P:' + (auth === 'nopass' ? '' : esc($('wifiPass').value)) + ';H:' + $('wifiHidden').value + ';;';
      }
      case 'vcard': {
        const name = $('vcName').value.trim();
        if (!name) return '';
        const lines = ['BEGIN:VCARD', 'VERSION:3.0', 'FN:' + name];
        const add = (k, val) => { if (val) lines.push(k + ':' + val.replace(/\r?\n/g, ' ')); };
        add('ORG', $('vcOrg').value.trim());
        add('TITLE', $('vcTitle').value.trim());
        add('TEL;TYPE=CELL', $('vcPhone').value.trim());
        add('EMAIL', $('vcEmail').value.trim());
        add('URL', $('vcUrl').value.trim());
        lines.push('END:VCARD');
        return lines.join('\r\n');
      }
      case 'more': return getMorePayload();
    }
    return '';
  }

  /* ---------------- 样式同步 ---------------- */
  function syncStyleFromUI() {
    const s = state.style;
    s.fg = $('fgColor').value; s.bg = $('bgColor').value;
    s.fg2 = $('fgColor2').value; s.bg2 = $('bgColor2').value;
    s.fgGrad = $('fgGradient').checked; s.bgGradient = $('bgGradient').checked;
    s.bgGradientAngle = Number($('gradientAngle').value);
    s.dot = $('dotType').value; s.cs = $('cornerSquareType').value;
    s.cd = $('cornerDotType').value; s.shape = $('qrShape').value;
    s.logoSize = Number($('logoSize').value); s.logoMargin = Number($('logoMargin').value);
    s.logoHideDots = $('logoHideDots').checked;
    s.bgMode = $('bgMode').value;
    s.bgBlur = Number($('bgBlur').value); s.bgOverlay = Number($('bgOverlay').value);
    s.bgQuietPlate = $('bgQuietPlate').checked;
    s.frame = $('frameStyle').value; s.frameColor = $('frameColor').value;
    s.frameWidth = Number($('frameWidth').value); s.frameRadius = Number($('frameRadius').value);
    s.title = $('titleText').value.trim(); s.subtitle = $('subtitleText').value.trim();
    s.textColor = $('textColor').value;
    s.textFont = $('textFont').value; s.textArt = $('textArt').value;
    s.textSize = Number($('textSize').value); s.textWeight = Number($('textWeight').value);
    s.textSpacing = Number($('textSpacing').value); s.textPosition = $('textPosition').value;
    s.textOffset = Number($('textOffset').value);
    s.ecLevel = $('ecLevel').value; s.size = Number($('qrSize').value);
    s.margin = Number($('qrMargin').value); s.exportFormat = $('exportFormat').value;
    s.showSafetyZone = $('showSafetyZone').checked;
    s.logoDataUrl = state.logoDataUrl; s.logoShape = state.logoShape;
    s.bgImageDataUrl = state.bgImageDataUrl;
    updateStyleLabels();
  }

  function updateStyleLabels() {
    const s = state.style;
    $('gradientAngleVal').textContent = s.bgGradientAngle + '°';
    $('logoSizeVal').textContent = s.logoSize + '%';
    $('logoMarginVal').textContent = s.logoMargin + 'px';
    $('bgBlurVal').textContent = s.bgBlur;
    $('bgOverlayVal').textContent = s.bgOverlay + '%';
    $('frameWidthVal').textContent = s.frameWidth + 'px';
    $('frameRadiusVal').textContent = s.frameRadius + 'px';
    $('qrSizeVal').textContent = s.size + 'px';
    $('qrMarginVal').textContent = s.margin + 'px';
    $('textSizeVal').textContent = s.textSize + 'px';
    $('textSpacingVal').textContent = s.textSpacing + 'px';
    $('textOffsetVal').textContent = s.textOffset + 'px';
    $('gradientAngleRow').classList.toggle('hidden', !(s.fgGrad || s.bgGradient));
    $('logoOptions').classList.toggle('hidden', !s.logoDataUrl);
    $('bgImageRow').classList.toggle('hidden', s.bgMode !== 'blur-image');
    $('bgSliders').classList.toggle('hidden', s.bgMode !== 'blur-image');
    $('textBytes').textContent = new TextEncoder().encode($('textInput').value).length + ' 字节';

    // 折叠块摘要
    const activePreset = document.querySelector('.preset-item.is-active');
    $('sumPreset').textContent = activePreset ? activePreset.querySelector('span:last-child').textContent : '自定义';
    const dotLabel = (U.DOT_TYPES.find(x => x[0] === s.dot) || ['','方形'])[1];
    $('sumDots').textContent = dotLabel + ' · ' + (s.shape === 'circle' ? '圆形' : '方形');
    $('sumColor').textContent = (s.fgGrad || s.bgGradient) ? '渐变' : '纯色';
    $('sumLogo').textContent = s.logoDataUrl ? ($('logoName').textContent.slice(0, 12) + ' · ' + s.logoSize + '%') : '未选择';
    const bgLabel = $('bgMode').selectedOptions[0] ? $('bgMode').selectedOptions[0].textContent : '纯色';
    $('sumBg').textContent = bgLabel;
    const frameLabel = $('frameStyle').selectedOptions[0] ? $('frameStyle').selectedOptions[0].textContent : '无边框';
    $('sumFrame').textContent = frameLabel;
    const artLabel = (U.TEXT_ARTS.find(x => x[0] === s.textArt) || ['','简约纯字'])[1];
    $('sumText').textContent = (s.title || s.subtitle) ? artLabel + ' · ' + s.textSize + 'px' : '未添加';
    $('sumEncode').textContent = s.ecLevel + ' · ' + s.size + 'px';
  }

  function applyStyleToUI(style) {
    // 用户上传的图片资产始终跟随，不被预设或"恢复默认"冲掉
    state.style = Object.assign({}, U.DEFAULT_STYLE, style, {
      logoDataUrl: state.logoDataUrl,
      logoShape: state.logoShape,
      bgImageDataUrl: state.bgImageDataUrl
    });
    const s = state.style;
    $('fgColor').value = s.fg; $('bgColor').value = s.bg;
    $('fgColor2').value = s.fg2; $('bgColor2').value = s.bg2;
    $('fgGradient').checked = !!s.fgGrad; $('bgGradient').checked = !!s.bgGradient;
    $('gradientAngle').value = s.bgGradientAngle;
    $('dotType').value = s.dot; $('cornerSquareType').value = s.cs;
    $('cornerDotType').value = s.cd; $('qrShape').value = s.shape;
    $('logoSize').value = s.logoSize; $('logoMargin').value = s.logoMargin;
    $('logoHideDots').checked = s.logoHideDots !== false;
    $('bgMode').value = s.bgMode;
    $('bgBlur').value = s.bgBlur; $('bgOverlay').value = s.bgOverlay;
    $('bgQuietPlate').checked = !!s.bgQuietPlate;
    $('frameStyle').value = s.frame; $('frameColor').value = s.frameColor;
    $('frameWidth').value = s.frameWidth; $('frameRadius').value = s.frameRadius;
    $('titleText').value = s.title || ''; $('subtitleText').value = s.subtitle || '';
    $('textColor').value = s.textColor;
    $('textFont').value = s.textFont || 'sans'; $('textArt').value = s.textArt || 'plain';
    $('textSize').value = s.textSize || 20; $('textWeight').value = String(s.textWeight || 600);
    $('textSpacing').value = s.textSpacing || 0; $('textPosition').value = s.textPosition || 'both';
    $('textOffset').value = s.textOffset || 0;
    $('ecLevel').value = s.ecLevel; $('qrSize').value = s.size;
    $('qrMargin').value = s.margin; $('exportFormat').value = s.exportFormat;
    $('showSafetyZone').checked = s.showSafetyZone !== false;
    updateStyleLabels();
  }

  function highlightPreset(id) {
    document.querySelectorAll('.preset-item').forEach(b => b.classList.toggle('is-active', b.dataset.preset === id));
  }

  /* ---------------- 渲染预览 ---------------- */
  function scheduleRender() {
    const seq = ++state.renderSeq;
    setTimeout(() => { if (seq === state.renderSeq) renderPreview(); }, 90);
  }

  async function renderPreview() {
    const data = getContent();
    state.payload = data;
    if (!data) {
      showPreviewEmpty(state.mode === 'media' ? '请先选择文件' : '输入内容即可生成', '支持实时预览与一键导出');
      setStatus('等待输入');
      return;
    }
    const byteLen = new TextEncoder().encode(data).length;
    const limit = U.BYTE_CAPACITY[state.style.ecLevel];
    if (byteLen > limit) {
      showPreviewEmpty('内容超出二维码容量上限', '当前 ' + U.formatBytes(byteLen) + ' > ' + U.formatBytes(limit) + '；请缩短内容，或保存为文件后用「媒体 / 文件」分片编码');
      setStatus('超出容量', 'error');
      return;
    }
    try {
      const svg = await G.renderData(state.qr, $('qrMount'), data, state.style, true);
      hidePreviewEmpty();
      setStatus(state.chunks.length > 1 ? '已生成 ' + state.chunks.length + ' 张分片' : '已就绪', 'ready');
      $('downloadBtn').disabled = false;
      $('copyImageBtn').disabled = false;
      const isMulti = state.chunks.length > 1;
      $('downloadZipBtn').classList.toggle('hidden', !isMulti);
      $('downloadZipBtn').disabled = !isMulti;
      $('galleryControls').classList.toggle('hidden', !isMulti);
      $('galleryMount').classList.add('hidden');
      $('qrMount').classList.remove('hidden');
      $('galleryCounter').textContent = (state.chunkIndex + 1) + ' / ' + state.chunks.length;
      const activeQr = $('qrMount').__qrInstance;
      const modules = activeQr && activeQr._qr ? activeQr._qr.getModuleCount() : 0;
      const version = modules ? (modules - 17) / 4 : '—';
      const metrics = [
        ['内容长度', U.formatBytes(byteLen)],
        ['纠错等级', state.style.ecLevel],
        ['矩阵版本', 'V' + version],
        ['画布', state.style.size + '×' + state.style.size],
        ['分片', state.chunks.length > 1 ? state.chunks.length + ' 张' : '单码']
      ];
      if (state.mediaSummary) {
        metrics.push(['原始文件', U.formatBytes(state.mediaSummary.originalBytes)]);
        if (state.mediaSummary.compressed) metrics.push(['已压缩至', U.formatBytes(state.mediaSummary.processedBytes)]);
      }
      $('previewMetrics').innerHTML = '';
      metrics.forEach(([k, v]) => {
        const m = el('span', 'metric');
        m.appendChild(el('strong', null, k + '：'));
        m.appendChild(document.createTextNode(v));
        $('previewMetrics').appendChild(m);
      });
      if ($('qrMount').__logoFailed) {
        U.toast('插图加载异常，已生成无插图二维码，请更换图片重试', true);
      }
      updateSafetyBox(svg);
      updateMiniPreview();
    } catch (err) {
      showPreviewEmpty('生成失败', err.message || '请调整内容或样式');
      setStatus('生成失败', 'error');
    }
  }

  function updateSafetyBox() {
    const box = $('safetyBox');
    if (!state.style.showSafetyZone) { box.classList.add('hidden'); return; }
    const s = state.style;
    const ratio = U.contrastRatio(s.fg, s.bg);
    const warnings = [];
    if (ratio < 4.5) warnings.push('前景与背景对比度偏低（' + ratio.toFixed(1) + ':1），建议提高反差');
    if (s.logoDataUrl && s.logoSize > 30) warnings.push('中心插图偏大，建议 ≤ 30% 并使用 H 纠错');
    if (s.logoDataUrl && s.logoSize > 20 && s.ecLevel === 'Q') warnings.push('插图超过 20% 时 Q 级可能不易识别，建议调至 H 级或缩小插图');
    if (s.logoDataUrl && (s.ecLevel === 'L' || s.ecLevel === 'M')) warnings.push('使用插图时建议将纠错等级提升至 Q 或 H');
    if (s.bgMode === 'blur-image' && !s.bgQuietPlate && s.bgOverlay < 20) warnings.push('复杂背景可能影响识别，建议开启衬底或提高遮罩浓度');
    if (s.fgGrad && s.fg2 && U.contrastRatio(s.fg2, s.bg) < 3) warnings.push('渐变辅色与背景对比不足');
    if (s.shape === 'circle') warnings.push('圆形码可能不被部分老旧扫码器识别，请实测');
    box.className = 'safety-box ' + (warnings.length ? 'warn' : 'ok');
    box.textContent = warnings.length
      ? '可扫性提示：' + warnings.join('；') + '。'
      : '可扫性良好：对比度 ' + ratio.toFixed(1) + ':1，装饰参数处于安全区间。建议生成后用手机相机实测。';
    box.classList.remove('hidden');
  }

  /* ---------------- 媒体文件处理 ---------------- */
  async function handleMediaFile(file) {
    if (!file) return;
    state.mediaFile = file;
    $('fileInfo').classList.remove('hidden');
    $('fileName').textContent = file.name;
    $('fileMeta').textContent = U.formatBytes(file.size) + ' · ' + (file.type || '未知类型');
    $('fileIcon').textContent = /^image\//.test(file.type) ? '🖼️' : /^video\//.test(file.type) ? '🎬' : /^audio\//.test(file.type) ? '🎵' : '📄';
    showProgress('task', '正在压缩并切分文件…', 0, 1);
    try {
      await yieldFrame();
      const result = await M.prepareFile(file, state.style.ecLevel, $('fileCompress').checked,
        document.querySelector('#mediaStrategy .seg-btn.is-active').dataset.strategy);
      state.chunks = result.chunks;
      state.chunkIndex = 0;
      state.mediaSummary = result.summary;
      const note = result.mode === 'datauri'
        ? '单码直嵌：已把整个文件编码为 Data URI，扫码即可打开/下载。'
        : '已压缩为 ' + result.chunks.length + ' 张二维码（' + U.formatBytes(result.summary.processedBytes) + '）。请使用「打包下载 ZIP」保存全部分片，并在「扫码解析」中一次导入还原。';
      $('mediaNote').textContent = note;
      renderPreview();
    } catch (err) {
      state.chunks = [];
      $('mediaNote').textContent = err.message;
      U.toast(err.message, true);
      renderPreview();
    } finally {
      hideProgress('task');
    }
  }

  async function downloadZip() {
    if (!state.chunks.length) return;
    const btn = $('downloadZipBtn');
    const old = btn.textContent;
    btn.disabled = true; btn.textContent = '打包中…';
    try {
      const zip = new global.JSZip();
      const hidden = document.createElement('div');
      hidden.style.cssText = 'position:fixed;left:-9999px;top:0;';
      document.body.appendChild(hidden);
      const fmt = state.style.exportFormat === 'svg' ? 'svg' : 'png';
      const names = [];
      for (let i = 0; i < state.chunks.length; i++) {
        showProgress('task', '正在渲染并打包第 ' + (i + 1) + ' / ' + state.chunks.length + ' 张', i, state.chunks.length);
        await G.renderData(state.qr, hidden, state.chunks[i], state.style, false);
        const svg = hidden.querySelector('svg');
        const blob = await G.exportBlob(svg, state.style.size, fmt);
        const name = 'qr-' + String(i + 1).padStart(3, '0') + '.' + fmt;
        zip.file(name, blob);
        names.push(name);
        await yieldFrame();
      }
      showProgress('task', '正在压缩 ZIP…', state.chunks.length, state.chunks.length);
      hidden.remove();
      zip.file('manifest.json', JSON.stringify({
        generator: '码绘 QR Studio', version: 1, count: state.chunks.length,
        order: names, ecLevel: state.style.ecLevel, file: state.mediaSummary
      }, null, 2));
      zip.file('还原说明.txt', '码绘 QR Studio · 文件分片二维码\r\n\r\n' +
        '1. 本压缩包包含按顺序编号的 ' + names.length + ' 张二维码图片。\r\n' +
        '2. 打开「码绘 QR Studio」→「扫码解析」，一次选中全部二维码图片。\r\n' +
        '3. 系统会自动按序号重组、解压并还原原始文件。\r\n' +
        '4. 请妥善保管全部分片，缺失任一片将无法还原。\r\n');
      const blob = await zip.generateAsync({ type: 'blob' });
      U.downloadBlob(blob, 'qrcode-parts-' + (state.mediaSummary && state.mediaSummary.fid || 'bundle') + '.zip');
      U.toast('已打包 ' + names.length + ' 张二维码');
    } catch (err) {
      U.toast('打包失败：' + err.message, true);
    } finally {
      hideProgress('task');
      btn.disabled = false; btn.textContent = old;
      renderPreview();
    }
  }

  /* ---------------- 扫码解析 ---------------- */
  function addScanRecord(text, source, preview) {
    if (state.scanTextSet.has(text)) return false;
    state.scanTextSet.add(text);
    const info = S.classify(text);
    state.scanRecords.push({ text, info, source: source || '', preview: preview || null });
    if (info.type === 'chunk') {
      const c = info.chunk;
      if (!state.chunkPool.has(c.fid)) state.chunkPool.set(c.fid, { meta: c, parts: new Map() });
      state.chunkPool.get(c.fid).parts.set(c.idx, c);
    }
    return true;
  }

  async function handleScanFiles(fileList) {
    const files = Array.from(fileList || []).filter(f => /^image\//.test(f.type) || /\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(f.name));
    if (!files.length) { U.toast('请选择图片文件', true); return; }
    const pool = getDecodePool();
    let done = 0, total = 0, failed = 0;
    showProgress('scan', '多线程解码中 0 / ' + files.length + ' 张', 0, files.length);
    const tasks = files.map(async f => {
      await yieldFrame();
      try {
        const res = await S.decodeFile(f, pool);
        if (!res.codes.length) { failed++; URL.revokeObjectURL(res.imageUrl); }
        else {
          let used = false;
          res.codes.forEach(c => {
            if (addScanRecord(c.data, f.name, {
              imageUrl: res.imageUrl, width: res.width, height: res.height, location: c.location
            })) { total++; used = true; }
          });
          if (used) state.scanImageUrls.push(res.imageUrl);
          else URL.revokeObjectURL(res.imageUrl);
        }
      } catch (err) { failed++; }
      done++;
      showProgress('scan', '解码中 ' + done + ' / ' + files.length + ' 张', done, files.length);
      $('scanSummary').textContent = '已处理 ' + done + ' / ' + files.length + ' 张，识别 ' + total + ' 个二维码…';
    });
    await Promise.all(tasks);
    hideProgress('scan');
    $('scanSummary').textContent = '已导入 ' + files.length + ' 张图片，识别 ' + total + ' 个新二维码' + (failed ? '，' + failed + ' 张未识别出内容' : '');
    await renderScanResults();
  }

  function imagesFromClipboardData(clipboardData) {
    const items = clipboardData && clipboardData.items ? Array.from(clipboardData.items) : [];
    const files = [];
    for (const item of items) {
      if (!item.type || !item.type.startsWith('image/')) continue;
      const blob = item.getAsFile && item.getAsFile();
      if (!blob) continue;
      files.push(new File([blob], '剪贴板图片-' + Date.now() + '-' + (files.length + 1) + '.png',
        { type: blob.type || 'image/png' }));
    }
    return files;
  }

  async function pasteImagesFromClipboard() {
    // 主动读取剪贴板（需安全上下文与用户授权）；不支持时引导 Ctrl+V
    if (navigator.clipboard && navigator.clipboard.read) {
      try {
        const items = await navigator.clipboard.read();
        const files = [];
        for (const item of items) {
          const type = item.types.find(t => t.startsWith('image/'));
          if (!type) continue;
          const blob = await item.getType(type);
          files.push(new File([blob], '剪贴板图片-' + Date.now() + '-' + (files.length + 1) + '.png', { type }));
        }
        if (files.length) { await handleScanFiles(files); U.toast('已粘贴 ' + files.length + ' 张剪贴板图片'); return; }
        U.toast('剪贴板中没有图片，请先复制二维码截图', true);
        return;
      } catch (_) {
        U.toast('请按 Ctrl+V（Mac：⌘+V）粘贴剪贴板图片');
        return;
      }
    }
    U.toast('请按 Ctrl+V（Mac：⌘+V）粘贴剪贴板图片');
  }

  function handlePasteEvent(e) {
    const files = imagesFromClipboardData(e.clipboardData);
    if (!files.length) return; // 剪贴板为文本时不拦截，保持输入框正常粘贴
    const active = document.querySelector('.view.is-active');
    if (!active) return;
    if (active.id === 'view-scan') {
      e.preventDefault();
      handleScanFiles(files);
      U.toast('已粘贴 ' + files.length + ' 张剪贴板图片');
    } else if (active.id === 'view-create' && state.mode === 'media') {
      e.preventDefault();
      handleMediaFile(files[0]);
      U.toast('已粘贴剪贴板图片，正在生成二维码');
    } else if (active.id === 'view-create') {
      e.preventDefault();
      applyLogoFile(files[0]);
      U.toast('已粘贴图片作为中心插图');
    }
  }

  function makeActionBtn(label, cls, onClick) {
    const b = el('button', cls, label);
    b.addEventListener('click', onClick);
    return b;
  }
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => U.toast('已复制到剪贴板')).catch(() => U.toast('复制失败，请手动选择', true));
    } else U.toast('当前浏览器不支持剪贴板 API', true);
  }

  function openQrPreviewModal(rec) {
    const url = rec.preview && rec.preview.imageUrl;
    if (!url) return;
    $('qrPreviewImg').src = url;
    const info = rec.info || {};
    $('qrPreviewCaption').textContent = (rec.source ? '来源：' + rec.source + ' · ' : '') +
      (info.type === 'url' ? '链接：' + info.value : (rec.text || '').slice(0, 180));
    $('qrPreviewModal').classList.remove('hidden');
  }

  function closeQrPreviewModal() {
    $('qrPreviewModal').classList.add('hidden');
    $('qrPreviewImg').removeAttribute('src');
  }

  function createScanPreview(rec) {
    const box = el('div', 'result-preview');
    const frame = el('div', 'result-preview-frame');
    if (rec.preview && rec.preview.imageUrl) {
      const img = el('img'); img.src = rec.preview.imageUrl; img.alt = '解析的二维码原图';
      frame.appendChild(img);
      const loc = rec.preview.location;
      if (loc && loc.topLeftCorner && rec.preview.width && rec.preview.height) {
        const xs = [loc.topLeftCorner.x, loc.topRightCorner.x, loc.bottomRightCorner.x, loc.bottomLeftCorner.x];
        const ys = [loc.topLeftCorner.y, loc.topRightCorner.y, loc.bottomRightCorner.y, loc.bottomLeftCorner.y];
        const x0 = Math.min.apply(null, xs), y0 = Math.min.apply(null, ys);
        const x1 = Math.max.apply(null, xs), y1 = Math.max.apply(null, ys);
        const mark = el('span', 'result-loc-box');
        mark.style.left = (x0 / rec.preview.width * 100) + '%';
        mark.style.top = (y0 / rec.preview.height * 100) + '%';
        mark.style.width = ((x1 - x0) / rec.preview.width * 100) + '%';
        mark.style.height = ((y1 - y0) / rec.preview.height * 100) + '%';
        frame.appendChild(mark);
      }
      frame.addEventListener('click', () => openQrPreviewModal(rec));
      box.appendChild(frame);
      box.appendChild(makeActionBtn('放大预览', 'link-btn', () => openQrPreviewModal(rec)));
    } else if (state.scanRecords.length > 20) {
      // 批量模拟结果不做逐条缩略图渲染，避免大量异步任务拖慢页面
      box.appendChild(el('span', 'hint', '模拟结果'));
    } else {
      // 由生成器送入的模拟结果：即时生成缩略二维码预览
      const holder = el('div', 'result-preview-gen');
      frame.appendChild(holder); frame.style.cursor = 'default';
      box.appendChild(frame);
      box.appendChild(el('span', 'hint', '生成器模拟结果'));
      QRGenerator.renderData(QRGenerator.createInstance(), holder, rec.text || ' ', QRUtils.DEFAULT_STYLE, false)
        .then(() => U.svgToPngBlob(holder.querySelector('svg'), 200, 200, 'png'))
        .then(blob => {
          const url = URL.createObjectURL(blob);
          state.scanImageUrls.push(url);
          const img = el('img'); img.src = url; img.alt = '二维码预览';
          holder.innerHTML = ''; holder.appendChild(img);
          frame.style.cursor = 'zoom-in';
          frame.addEventListener('click', () => openQrPreviewModal({ text: rec.text, info: rec.info, source: rec.source, preview: { imageUrl: url } }));
        }).catch(() => {});
    }
    return box;
  }

  async function renderScanResults() {
    const host = $('scanResults');
    host.innerHTML = '';
    if (!state.scanRecords.length) {
      host.innerHTML = '<div class="preview-empty"><svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="8" y="8" width="18" height="18" rx="3"/><rect x="38" y="8" width="18" height="18" rx="3"/><rect x="8" y="38" width="18" height="18" rx="3"/><path d="M38 38h6v6h-6zm12 0h6v6h-6zm-12 12h6v6h-6zm12 0h6v6h-6z"/></svg><strong>解析结果将显示在这里</strong><span>不会自动打开任何链接</span></div>';
      return;
    }
    // 先显示完整还原的文件
    const completeGroups = [];
    for (const [, group] of state.chunkPool) {
      if (group.parts.size >= group.meta.total) completeGroups.push(Array.from(group.parts.values()));
    }
    if (completeGroups.length) {
      const restored = await M.reassemble(completeGroups);
      restored.forEach(r => {
        const card = el('div', 'result-card assembled-card');
        const head = el('div', 'result-head');
        head.appendChild(el('span', 'result-type is-chunk', r.error ? '还原失败' : '文件已完整还原'));
        head.appendChild(el('span', 'hint', (r.name || '') + ' · ' + r.chunks + ' 片'));
        card.appendChild(head);
        if (r.error) {
          card.appendChild(el('div', 'result-content', r.error));
        } else {
          const dl = el('dl', 'kv-list');
          [['文件名', r.name], ['类型', r.mime], ['大小', U.formatBytes(r.size)], ['分片数', r.chunks + ' 张']].forEach(([k, v]) => {
            dl.appendChild(el('dt', null, k)); dl.appendChild(el('dd', null, v));
          });
          card.appendChild(dl);
          const actions = el('div', 'result-actions');
          actions.appendChild(makeActionBtn('下载还原文件', 'btn btn-primary btn-sm', () => U.downloadBlob(r.blob, r.name)));
          card.appendChild(actions);
          if (r.isImage) {
            const wrap = el('div', 'assembled-preview');
            const img = el('img'); img.src = URL.createObjectURL(r.blob); img.alt = r.name;
            wrap.appendChild(img); card.appendChild(wrap);
          } else if (r.isText && r.size < 20000) {
            r.blob.text().then(t => {
              const pre = el('div', 'result-content', t);
              pre.style.marginTop = '10px'; card.appendChild(pre);
            });
          }
        }
        host.appendChild(card);
      });
    }

    // 分片进度
    state.chunkPool.forEach((group, fid) => {
      if (group.parts.size >= group.meta.total) return;
      const card = el('div', 'result-card');
      const head = el('div', 'result-head');
      head.appendChild(el('span', 'result-type is-chunk', '媒体分片待收集'));
      head.appendChild(el('span', 'hint', group.meta.name + ' · ' + group.parts.size + '/' + group.meta.total));
      card.appendChild(head);
      const track = el('div', 'progress-track');
      const fill = el('div', 'progress-fill');
      fill.style.width = Math.round(group.parts.size / group.meta.total * 100) + '%';
      track.appendChild(fill); card.appendChild(track);
      card.appendChild(el('div', 'hint', '还缺 ' + (group.meta.total - group.parts.size) + ' 张分片，请继续导入其余二维码图片（批次不限）。'));
      host.appendChild(card);
    });

    // 逐条展示解析内容（分页渲染，避免大批量分片一次性生成上千卡片）
    const visible = state.scanRecords.slice(0, state.scanVisibleLimit);
    visible.forEach((rec, idx) => {
      const info = rec.info;
      const card = el('div', 'result-card');
      const head = el('div', 'result-head');
      let label = '文本', badgeCls = 'result-type';
      if (info.type === 'url') label = '网址链接';
      else if (info.type === 'wifi') label = 'Wi-Fi 配置';
      else if (info.type === 'vcard') label = '电子名片';
      else if (info.type === 'event') label = '日历事件';
      else if (info.type === 'chunk') { label = '文件分片 ' + info.chunk.idx + '/' + info.chunk.total; badgeCls = 'result-type is-chunk'; }
      else if (info.type === 'datauri') { label = '内嵌数据 · ' + info.mime; badgeCls = 'result-type is-chunk'; }
      else if (info.type === 'special') label = info.label;
      head.appendChild(el('span', badgeCls, label));
      head.appendChild(el('span', 'hint', '#' + (idx + 1) + (rec.source ? ' · ' + rec.source : '')));
      card.appendChild(head);

      const main = el('div', 'result-main');
      const actions = el('div', 'result-actions');
      if (info.type === 'url') {
        const box = el('div', 'result-content', info.value);
        main.appendChild(box);
        main.appendChild(el('div', 'hint', '识别域名：' + (info.host || '—') + '（请确认域名可信后再打开）'));
        const safe = /^https?:\/\//i.test(info.value);
        if (safe) {
          const a = el('a', 'btn btn-primary btn-sm', '安全打开链接');
          a.href = info.value; a.target = '_blank'; a.rel = 'noopener noreferrer nofollow';
          actions.appendChild(a);
        } else actions.appendChild(el('span', 'hint', '非 http(s) 协议，已阻止自动打开'));
      } else if (info.type === 'wifi') {
        const dl = el('dl', 'kv-list');
        [['网络名称', info.ssid], ['加密方式', info.encryption], ['隐藏网络', info.hidden ? '是' : '否']].forEach(([k, v]) => {
          dl.appendChild(el('dt', null, k)); dl.appendChild(el('dd', null, v));
        });
        dl.appendChild(el('dt', null, '密码'));
        const dd = el('dd');
        const pass = el('span', null, info.password ? '••••••••' : '（无密码）');
        dd.appendChild(pass);
        if (info.password) dd.appendChild(makeActionBtn('显示', 'link-btn', () => { pass.textContent = pass.textContent === '••••••••' ? info.password : '••••••••'; }));
        dl.appendChild(dd); main.appendChild(dl);
      } else if (info.type === 'vcard') {
        const dl = el('dl', 'kv-list');
        [['姓名', info.name], ['公司', info.org], ['职位', info.title], ['电话', info.phone], ['邮箱', info.email], ['主页', info.url]].forEach(([k, v]) => {
          if (v) { dl.appendChild(el('dt', null, k)); dl.appendChild(el('dd', null, v)); }
        });
        main.appendChild(dl);
        actions.appendChild(makeActionBtn('导出 vCard', 'btn btn-soft btn-sm',
          () => U.downloadBlob(new Blob([rec.text], { type: 'text/vcard;charset=utf-8' }), (info.name || 'contact') + '.vcf')));
      } else if (info.type === 'event') {
        const dl = el('dl', 'kv-list');
        [['标题', info.summary], ['开始', info.dtstart], ['结束', info.dtend], ['地点', info.location], ['说明', info.description]].forEach(([k, v]) => {
          if (v) { dl.appendChild(el('dt', null, k)); dl.appendChild(el('dd', null, v)); }
        });
        main.appendChild(dl);
        actions.appendChild(makeActionBtn('导出日历 (.ics)', 'btn btn-soft btn-sm',
          () => U.downloadBlob(new Blob([rec.text], { type: 'text/calendar;charset=utf-8' }), 'event.ics')));
      } else if (info.type === 'datauri') {
        main.appendChild(el('div', 'hint', 'MIME：' + info.mime + ' · 大小：' + U.formatBytes(info.size)));
        actions.appendChild(makeActionBtn('下载内嵌文件', 'btn btn-primary btn-sm', () => {
          const bytes = U.base64ToBytes(info.data);
          const ext = (info.mime.split('/')[1] || 'bin').replace(/[^a-z0-9]/gi, '').slice(0, 8);
          U.downloadBlob(new Blob([bytes], { type: info.mime }), 'embedded.' + ext);
        }));
      } else if (info.type === 'chunk') {
        main.appendChild(el('div', 'hint', '文件：' + info.chunk.name + ' · 第 ' + info.chunk.idx + ' / ' + info.chunk.total + ' 片 · 编码：' + (info.chunk.enc === 'g' ? 'Gzip' : '原始')));
      } else {
        const box = el('div', 'result-content', rec.text.slice(0, 4000) + (rec.text.length > 4000 ? '\n…（已截断显示）' : ''));
        main.appendChild(box);
      }
      actions.appendChild(makeActionBtn('复制内容', 'btn btn-soft btn-sm', () => copyText(rec.text)));
      main.appendChild(actions);
      const body = el('div', 'result-body');
      body.append(main, createScanPreview(rec));
      card.appendChild(body);
      host.appendChild(card);
    });
    const hiddenCount = state.scanRecords.length - visible.length;
    if (hiddenCount > 0) {
      const more = el('div', 'result-more');
      more.appendChild(el('span', 'hint', '还有 ' + hiddenCount + ' 条解析结果未展开（完整还原文件已在上方显示，可下载）'));
      more.appendChild(makeActionBtn('再显示 100 条', 'btn btn-soft btn-sm', () => {
        state.scanVisibleLimit += 100;
        renderScanResults();
      }));
      more.appendChild(makeActionBtn('显示全部', 'link-btn', () => {
        state.scanVisibleLimit = state.scanRecords.length;
        renderScanResults();
      }));
      host.appendChild(more);
    }
  }

  async function startCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      U.toast('当前环境不支持摄像头，请使用 HTTPS 或 localhost 打开', true); return;
    }
    try {
      state.cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      const video = $('cameraVideo');
      video.srcObject = state.cameraStream;
      await video.play();
      $('cameraWrap').classList.remove('hidden');
      $('cameraStartBtn').classList.add('hidden');
      $('cameraStopBtn').classList.remove('hidden');
      const canvas = $('cameraCanvas');
      const seenAt = new Map();
      const tick = () => {
        if (!state.cameraStream) return;
        if (video.readyState >= 2) {
          const scale = Math.min(1, 640 / video.videoWidth);
          canvas.width = Math.round(video.videoWidth * scale);
          canvas.height = Math.round(video.videoHeight * scale);
          canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
          const codes = S.decodeCanvas(canvas);
          codes.forEach(code => {
            const now = Date.now();
            if (now - (seenAt.get(code.data) || 0) > 2500) {
              seenAt.set(code.data, now);
              if (addScanRecord(code.data, '摄像头')) {
                $('scanSummary').textContent = '摄像头已识别 ' + state.scanRecords.length + ' 个二维码';
                renderScanResults();
                U.toast('识别到新二维码');
              }
            }
          });
        }
        state.cameraTimer = requestAnimationFrame(tick);
      };
      tick();
    } catch (err) {
      U.toast('无法开启摄像头：' + err.message, true);
    }
  }

  function stopCamera() {
    if (state.cameraTimer) cancelAnimationFrame(state.cameraTimer);
    state.cameraTimer = null;
    if (state.cameraStream) state.cameraStream.getTracks().forEach(t => t.stop());
    state.cameraStream = null;
    $('cameraVideo').srcObject = null;
    $('cameraWrap').classList.add('hidden');
    $('cameraStartBtn').classList.remove('hidden');
    $('cameraStopBtn').classList.add('hidden');
  }

  /* ---------------- 事件绑定 ---------------- */
  function bindDropzone(zone, input, handler) {
    zone.addEventListener('click', () => input.click());
    zone.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
    input.addEventListener('change', () => { handler(input.files); input.value = ''; });
    ['dragenter', 'dragover'].forEach(ev => zone.addEventListener(ev, e => { e.preventDefault(); zone.classList.add('is-over'); }));
    ['dragleave', 'drop'].forEach(ev => zone.addEventListener(ev, e => { e.preventDefault(); zone.classList.remove('is-over'); }));
    zone.addEventListener('drop', e => handler(e.dataTransfer.files));
  }

  function switchView(name) {
    document.querySelectorAll('.view').forEach(v => v.classList.toggle('is-active', v.id === 'view-' + name));
    document.querySelectorAll('.nav-btn, .tab-btn').forEach(b => b.classList.toggle('is-active', b.dataset.nav === name));
    if (name !== 'scan') stopCamera();
    window.scrollTo(0, 0);
    refreshMiniBarVisibility();
  }

  function init() {
    // 原生 App 标记：用于切换移动端专属「关于」页与文案
    if (window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function'
        && window.Capacitor.isNativePlatform()) {
      document.body.classList.add('is-native');
    }
    const licenseToggle = $('aboutLicenseToggle');
    if (licenseToggle) {
      const toggleLicense = () => {
        const box = $('aboutLicenseDetails');
        box.classList.toggle('hidden');
        const chev = licenseToggle.querySelector('.settings-chevron');
        if (chev) chev.textContent = box.classList.contains('hidden') ? '›' : '⌄';
      };
      licenseToggle.addEventListener('click', toggleLicense);
      licenseToggle.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleLicense(); }
      });
    }
    [['aboutDisclaimerToggle', 'aboutDisclaimerDetails'], ['aboutRepoToggle', 'aboutRepoDetails']].forEach(([btnId, boxId]) => {
      const btn = $(btnId), box = $(boxId);
      if (!btn || !box) return;
      const toggle = () => {
        box.classList.toggle('hidden');
        const chev = btn.querySelector('.settings-chevron');
        if (chev) chev.textContent = box.classList.contains('hidden') ? '›' : '⌄';
      };
      btn.addEventListener('click', toggle);
      btn.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
    });
    const copyRepo = $('copyRepoBtn');
    if (copyRepo) copyRepo.addEventListener('click', () => copyText('https://github.com/zhidewu/mah-qr-studio'));

    // 下拉选项
    U.DOT_TYPES.forEach(([v, t]) => $('dotType').appendChild(new Option(t, v)));
    U.CORNER_TYPES.forEach(([v, t]) => { $('cornerSquareType').appendChild(new Option(t, v)); $('cornerDotType').appendChild(new Option(t, v)); });
    U.TEXT_ARTS.forEach(([v, t]) => $('textArt').appendChild(new Option(t, v)));
    U.PRESETS.forEach(p => {
      const b = el('button', 'preset-item');
      b.dataset.preset = p.id; b.type = 'button';
      const sw = el('span', 'preset-swatch');
      sw.style.background = p.bgGrad ? 'linear-gradient(135deg,' + p.bg + ',' + p.bg2 + ')' : p.bg;
      const inner = el('i'); inner.style.background = p.fgGrad ? 'linear-gradient(135deg,' + p.fg + ',' + p.fg2 + ')' : p.fg;
      sw.appendChild(inner);
      b.append(sw, el('span', null, p.name));
      b.addEventListener('click', () => {
        const keep = {};
        ['title', 'subtitle', 'textFont', 'textArt', 'textSize', 'textWeight', 'textSpacing', 'textPosition', 'textOffset', 'textColor',
          'logoSize', 'logoMargin', 'logoHideDots']
          .forEach(k => { keep[k] = state.style[k]; });
        applyStyleToUI(Object.assign({}, p, { bgGradient: p.bgGrad }, keep));
        highlightPreset(p.id);
        updateStyleLabels();
        scheduleRender();
      });
      $('presetGrid').appendChild(b);
    });
    highlightPreset('classic');
    applyStyleToUI(state.style);
    buildMoreFields();

    // 导航与主题
    document.querySelectorAll('[data-nav]').forEach(b => b.addEventListener('click', () => switchView(b.dataset.nav)));
    $('themeToggle').addEventListener('click', () => {
      const html = document.documentElement;
      html.dataset.theme = html.dataset.theme === 'dark' ? 'light' : 'dark';
    });

    // 内容模式
    document.querySelectorAll('.mode-tab').forEach(b => b.addEventListener('click', () => {
      state.mode = b.dataset.mode;
      document.querySelectorAll('.mode-tab').forEach(x => x.classList.toggle('is-active', x === b));
      document.querySelectorAll('.mode-pane').forEach(p => p.classList.toggle('is-active', p.dataset.pane === state.mode));
      $('capacityHint').textContent = state.mode === 'media' ? '任意大小 · 自动分片' : '单码文本上限约 ' + U.BYTE_CAPACITY[state.style.ecLevel] + ' 字节';
      scheduleRender();
    }));

    ['textInput', 'urlInput', 'wifiSsid', 'wifiPass', 'wifiAuth', 'wifiHidden', 'vcName', 'vcOrg', 'vcTitle', 'vcPhone', 'vcEmail', 'vcUrl', 'moreType'].forEach(id => {
      $(id).addEventListener('input', debounce(scheduleRender, 120));
      $(id).addEventListener('change', () => { if (id === 'moreType') buildMoreFields(); scheduleRender(); });
    });
    $('textClear').addEventListener('click', () => { $('textInput').value = ''; updateStyleLabels(); scheduleRender(); });
    document.querySelectorAll('[data-url-prefix]').forEach(b => b.addEventListener('click', () => {
      const inp = $('urlInput');
      if (!inp.value.trim()) inp.value = b.dataset.urlPrefix;
      else if (!/^[a-z][a-z0-9+.-]*:/i.test(inp.value.trim())) inp.value = b.dataset.urlPrefix + inp.value.trim();
      scheduleRender();
    }));

    // 文件输入
    bindDropzone($('fileDropzone'), $('fileInput'), files => handleMediaFile(files[0]));
    $('fileRemove').addEventListener('click', () => {
      state.mediaFile = null; state.chunks = []; state.mediaSummary = null;
      $('fileInfo').classList.add('hidden');
      $('mediaNote').textContent = '单个二维码容量有限，大文件会自动切分为一组二维码并打包下载；在「扫码解析」中批量导入即可完整还原。';
      scheduleRender();
    });
    $('fileCompress').addEventListener('change', () => { if (state.mediaFile) handleMediaFile(state.mediaFile); });
    document.querySelectorAll('#mediaStrategy .seg-btn').forEach(b => b.addEventListener('click', () => {
      document.querySelectorAll('#mediaStrategy .seg-btn').forEach(x => x.classList.toggle('is-active', x === b));
      if (state.mediaFile) handleMediaFile(state.mediaFile);
    }));

    // 样式控件
    const styleIds = ['fgColor', 'bgColor', 'fgColor2', 'bgColor2', 'fgGradient', 'bgGradient', 'gradientAngle',
      'dotType', 'cornerSquareType', 'cornerDotType', 'qrShape', 'logoSize', 'logoMargin', 'logoHideDots',
      'bgMode', 'bgBlur', 'bgOverlay', 'bgQuietPlate', 'frameStyle', 'frameColor', 'frameWidth', 'frameRadius',
      'titleText', 'subtitleText', 'textColor', 'textFont', 'textArt', 'textSize', 'textWeight',
      'textSpacing', 'textPosition', 'textOffset', 'ecLevel', 'qrSize', 'qrMargin', 'exportFormat', 'showSafetyZone'];
    styleIds.forEach(id => $(id).addEventListener('input', () => {
      syncStyleFromUI();
      if (id === 'ecLevel' && state.mediaFile) { handleMediaFile(state.mediaFile); return; }
      if (id === 'ecLevel') $('capacityHint').textContent = '单码文本上限约 ' + U.BYTE_CAPACITY[state.style.ecLevel] + ' 字节';
      if (!['titleText', 'subtitleText', 'textColor', 'textFont', 'textArt', 'textSize', 'textWeight', 'textSpacing', 'textPosition', 'textOffset'].includes(id)) {
        highlightPreset(null);
      }
      scheduleRender();
    }));
    $('toggleAllStyle').addEventListener('click', () => {
      const blocks = Array.from(document.querySelectorAll('.style-block'));
      const expand = blocks.some(b => !b.open);
      blocks.forEach(b => { b.open = expand; });
      $('toggleAllStyle').textContent = expand ? '全部收起' : '全部展开';
    });
    document.querySelectorAll('.style-block').forEach(b => b.addEventListener('toggle', () => {
      const blocks = Array.from(document.querySelectorAll('.style-block'));
      $('toggleAllStyle').textContent = blocks.every(x => x.open) ? '全部收起' : '全部展开';
    }));
    $('resetStyle').addEventListener('click', () => {
      applyStyleToUI(U.DEFAULT_STYLE); highlightPreset('classic'); updateStyleLabels(); scheduleRender();
    });

    $('logoInput').addEventListener('change', async e => {
      const f = e.target.files[0]; if (!f) return;
      await applyLogoFile(f);
      e.target.value = '';
    });
    $('logoRemove').addEventListener('click', () => {
      state.logoDataUrl = null; state.logoSourceUrl = null; state.logoName = '';
      $('logoName').textContent = '未选择';
      $('logoThumb').innerHTML = ''; $('logoThumb').classList.add('hidden');
      $('logoCropBtn').classList.add('hidden');
      closeCropModal();
      syncStyleFromUI(); scheduleRender();
    });
    $('logoCropBtn').addEventListener('click', openCropModal);
    $('cropClose').addEventListener('click', closeCropModal);
    $('cropCancel').addEventListener('click', closeCropModal);
    $('cropModal').addEventListener('click', e => { if (e.target === $('cropModal')) closeCropModal(); });
    $('cropShape').addEventListener('change', () => { cropState.shape = $('cropShape').value; renderCrop(); });
    $('cropZoom').addEventListener('input', () => { cropState.zoom = Number($('cropZoom').value) / 100; renderCrop(); });
    $('cropApply').addEventListener('click', () => {
      if (!cropState.resultUrl) return;
      state.logoDataUrl = cropState.resultUrl;
      state.logoShape = cropState.shape;
      $('logoName').textContent = state.logoName + '（已裁剪）';
      updateLogoThumb();
      syncStyleFromUI(); scheduleRender();
      closeCropModal();
      U.toast('插图已裁剪并应用到二维码');
    });
    const cropBox = $('cropBox');
    cropBox.addEventListener('pointerdown', e => {
      cropState.dragging = true;
      cropState.startX = e.clientX; cropState.startY = e.clientY;
      cropState.startOx = cropState.ox; cropState.startOy = cropState.oy;
      cropBox.setPointerCapture(e.pointerId);
    });
    cropBox.addEventListener('pointermove', e => {
      if (!cropState.dragging) return;
      cropState.ox = cropState.startOx + (e.clientX - cropState.startX);
      cropState.oy = cropState.startOy + (e.clientY - cropState.startY);
      renderCrop();
    });
    cropBox.addEventListener('pointerup', () => { cropState.dragging = false; });
    cropBox.addEventListener('pointercancel', () => { cropState.dragging = false; });
    $('bgImageInput').addEventListener('change', async e => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const norm = await normalizeImageUpload(f, 1024);
        state.bgImageDataUrl = norm.url;
        $('bgImageName').textContent = f.name + (norm.optimized ? '（已优化）' : '');
        $('bgMode').value = 'blur-image';
        syncStyleFromUI(); scheduleRender();
      } catch (err) { U.toast(err.message, true); }
      e.target.value = '';
    });
    $('bgImageRemove').addEventListener('click', () => {
      state.bgImageDataUrl = null; $('bgImageName').textContent = '未选择'; syncStyleFromUI(); scheduleRender();
    });

    // 导出与画廊
    $('downloadBtn').addEventListener('click', async () => {
      const svg = $('qrMount').querySelector('svg'); if (!svg) return;
      try {
        const blob = await G.exportBlob(svg, state.style.size, state.style.exportFormat);
        const name = state.chunks.length > 1
          ? 'qr-' + String(state.chunkIndex + 1).padStart(3, '0') + '.' + state.style.exportFormat
          : G.safeName(state.payload, state.style.exportFormat);
        U.downloadBlob(blob, name);
      } catch (err) { U.toast('导出失败：' + err.message, true); }
    });
    $('copyImageBtn').addEventListener('click', async () => {
      const svg = $('qrMount').querySelector('svg'); if (!svg) return;
      try {
        const blob = await G.exportBlob(svg, state.style.size, 'png');
        await U.copyImageToClipboard(blob);
        U.toast('二维码图片已复制');
      } catch (err) { U.toast(err.message, true); }
    });
    $('downloadZipBtn').addEventListener('click', downloadZip);
    $('miniDownloadBtn').addEventListener('click', () => $('downloadBtn').click());
    $('miniBackBtn').addEventListener('click', () => {
      const card = document.querySelector('.preview-card');
      if (card) window.scrollTo({ top: card.getBoundingClientRect().top + window.scrollY - 80, behavior: 'smooth' });
    });
    let scrollTick = false;
    window.addEventListener('scroll', () => {
      if (scrollTick) return;
      scrollTick = true;
      requestAnimationFrame(() => { refreshMiniBarVisibility(); scrollTick = false; });
    }, { passive: true });
    window.addEventListener('resize', refreshMiniBarVisibility);
    const stepChunk = d => {
      if (!state.chunks.length) return;
      state.chunkIndex = (state.chunkIndex + d + state.chunks.length) % state.chunks.length;
      renderPreview();
    };
    $('galleryPrev').addEventListener('click', () => stepChunk(-1));
    $('galleryNext').addEventListener('click', () => stepChunk(1));
    $('verifyBtn').addEventListener('click', async () => {
      const btn = $('verifyBtn');
      btn.disabled = true;
      switchView('scan');
      try {
        if (state.chunks.length > 1) {
          const total = state.chunks.length;
          showProgress('scan', '正在送入分片 0 / ' + total, 0, total);
          for (let i = 0; i < total; i++) {
            addScanRecord(state.chunks[i], '生成器分片 ' + (i + 1));
            if (i % 100 === 0 || i === total - 1) {
              showProgress('scan', '正在送入分片 ' + (i + 1) + ' / ' + total, i + 1, total);
              await yieldFrame();
            }
          }
          $('scanSummary').textContent = '已从生成器送入 ' + total + ' 张分片用于模拟还原';
          showProgress('scan', '正在重组文件…', total, total);
          await renderScanResults();
          U.toast('已送入 ' + total + ' 张分片，完整还原文件已显示在结果顶部');
        } else if (state.payload) {
          addScanRecord(state.payload, '生成器内容');
          $('scanSummary').textContent = '已送入 1 条生成器内容';
          await renderScanResults();
          U.toast('已将当前生成结果送入解析器验证');
        }
      } finally {
        hideProgress('scan');
        btn.disabled = false;
      }
    });

    // 扫码
    bindDropzone($('scanDropzone'), $('scanInput'), handleScanFiles);
    $('scanPasteBtn').addEventListener('click', pasteImagesFromClipboard);
    document.addEventListener('paste', handlePasteEvent);
    $('cameraStartBtn').addEventListener('click', startCamera);
    $('cameraStopBtn').addEventListener('click', stopCamera);
    $('scanClearBtn').addEventListener('click', () => {
      state.scanRecords = []; state.scanTextSet.clear(); state.scanVisibleLimit = 30; state.chunkPool.clear();
      state.scanImageUrls.forEach(u => URL.revokeObjectURL(u)); state.scanImageUrls = [];
      $('scanSummary').textContent = '尚未导入图片';
      closeQrPreviewModal();
      renderScanResults();
    });
    $('qrPreviewClose').addEventListener('click', closeQrPreviewModal);
    $('qrPreviewModal').addEventListener('click', e => {
      if (e.target === $('qrPreviewModal')) closeQrPreviewModal();
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        if (!$('qrPreviewModal').classList.contains('hidden')) closeQrPreviewModal();
        if (!$('cropModal').classList.contains('hidden')) closeCropModal();
      }
    });

    // 示例内容，打开即可看到效果
    $('textInput').value = '码绘 QR Studio · 开源创意二维码工坊';
    updateStyleLabels();
    renderPreview();
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
