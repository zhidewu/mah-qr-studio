/* 端到端自检：node tests/e2e.js（需本地已安装 playwright-core 与 Chrome） */
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { chromium } = require('playwright-core');

const ROOT = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.png': 'image/png' };

function startServer() {
  return new Promise(resolve => {
    const server = http.createServer((req, res) => {
      const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
      const file = path.join(ROOT, rel);
      if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404); res.end('Not found'); return;
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

(async () => {
  const server = await startServer();
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  const browser = await chromium.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true, args: ['--no-sandbox', '--disable-gpu']
  });
  const context = await browser.newContext({ acceptDownloads: true });
  const page = await context.newPage();
  const errors = [], external = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('request', r => {
    const u = r.url();
    if (!u.startsWith(base) && !u.startsWith('blob:') && !u.startsWith('data:')) external.push(u);
  });

  let pass = 0, fail = 0;
  const check = (name, ok, detail) => {
    console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' | ' + detail : ''));
    ok ? pass++ : fail++;
  };

  try {
    await page.goto(base, { waitUntil: 'networkidle' });
    await page.waitForSelector('#qrMount svg');
    check('初始渲染', await page.locator('#previewStatus').innerText() === '已就绪');

    // UTF-8 中文往返
    const rt = await page.evaluate(async () => {
      const text = 'Hello QR Studio 中文测试 12345 🎉';
      const qr = QRGenerator.createInstance(), mount = document.createElement('div');
      await QRGenerator.renderData(qr, mount, text, QRUtils.DEFAULT_STYLE, false);
      const blob = await QRGenerator.exportBlob(mount.querySelector('svg'), 560, 'png');
      const bmp = await createImageBitmap(blob);
      const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
      c.getContext('2d').drawImage(bmp, 0, 0);
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height);
      const r = jsQR(d.data, c.width, c.height);
      return r && r.data;
    });
    check('中文与 Emoji 编码解码往返', rt === 'Hello QR Studio 中文测试 12345 🎉', JSON.stringify(rt));

    // 多分片二进制往返
    const multi = await page.evaluate(async () => {
      const bytes = new Uint8Array(4000);
      for (let i = 0; i < bytes.length; i++) bytes[i] = (i * 73 + 19) & 255;
      const file = new File([bytes], 'binary-sample.bin', { type: 'application/octet-stream' });
      const p = await QRMedia.prepareFile(file, 'H', false, 'chunks');
      const qr = QRGenerator.createInstance(), mount = document.createElement('div'), decoded = [];
      for (const chunk of p.chunks) {
        await QRGenerator.renderData(qr, mount, chunk, QRUtils.DEFAULT_STYLE, false);
        const blob = await QRGenerator.exportBlob(mount.querySelector('svg'), 560, 'png');
        const bmp = await createImageBitmap(blob);
        const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
        c.getContext('2d').drawImage(bmp, 0, 0);
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height);
        const r = jsQR(d.data, c.width, c.height);
        decoded.push(r && r.data);
      }
      const parsed = decoded.map(x => x ? QRMedia.parseChunk(x) : null).filter(Boolean);
      const g = { meta: parsed[0], parts: new Map() };
      parsed.forEach(x => g.parts.set(x.idx, x));
      const restored = await QRMedia.reassemble([Array.from(g.parts.values())]);
      const out = restored[0] ? new Uint8Array(await restored[0].blob.arrayBuffer()) : null;
      return { chunks: p.chunks.length, ok: out && out.length === bytes.length && out.every((v, i) => v === bytes[i]) };
    });
    check('多分片二进制往返', multi.ok, multi.chunks + ' 片');

    // 图片上传扫描 → 分片重组
    const pngs = await page.evaluate(async () => {
      const bytes = new Uint8Array(2600);
      for (let i = 0; i < bytes.length; i++) bytes[i] = (i * 31 + 7) & 255;
      const file = new File([bytes], 'demo.png', { type: 'image/png' });
      const p = await QRMedia.prepareFile(file, 'H', false, 'chunks');
      const qr = QRGenerator.createInstance(), mount = document.createElement('div'), out = [];
      for (const chunk of p.chunks) {
        await QRGenerator.renderData(qr, mount, chunk, QRUtils.DEFAULT_STYLE, false);
        const blob = await QRGenerator.exportBlob(mount.querySelector('svg'), 560, 'png');
        const buf = new Uint8Array(await blob.arrayBuffer());
        let bin = ''; for (let j = 0; j < buf.length; j += 8192) bin += String.fromCharCode.apply(null, buf.subarray(j, j + 8192));
        out.push(btoa(bin));
      }
      return out;
    });
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'qr-studio-'));
    const files = pngs.map((b64, i) => {
      const p = path.join(tmp, `qr-${String(i + 1).padStart(3, '0')}.png`);
      fs.writeFileSync(p, Buffer.from(b64, 'base64')); return p;
    });
    await page.click('[data-nav="scan"]');
    await page.setInputFiles('#scanInput', files);
    await page.waitForTimeout(900);
    const scanOk = await page.evaluate(() => document.getElementById('scanResults').innerText.includes('文件已完整还原'));
    check('扫码上传分片还原', scanOk);

    // 剪贴板粘贴图片解码
    const pasted = await page.evaluate(async (pngB64) => {
      document.getElementById('scanClearBtn').click();
      const bin = atob(pngB64), arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      const dt = new DataTransfer();
      dt.items.add(new File([arr], 'clip.png', { type: 'image/png' }));
      document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
      await new Promise(r => setTimeout(r, 500));
      return document.getElementById('scanSummary').textContent.includes('识别 1 个新二维码')
        && document.getElementById('scanResults').innerText.includes('媒体分片待收集');
    }, pngs[0]);
    check('剪贴板粘贴图片解码', pasted);

    // 解码 Worker 线程池与进度条
    const workerOk = await page.evaluate(async () => {
      const pool = QRScanner.createDecodePool(2);
      if (!pool) return false;
      const c = document.createElement('canvas'); c.width = 80; c.height = 80;
      c.getContext('2d').fillRect(0, 0, 80, 80);
      const blob = await new Promise(r => c.toBlob(r, 'image/png'));
      const res = await pool.decode(blob);
      pool.terminate();
      return !res.error && Array.isArray(res.codes) && res.width === 80;
    });
    check('Worker 解码线程池', workerOk);

    // 识别成功后的二维码原图预览与放大弹窗
    const previewOk = await page.evaluate(async () => {
      const okThumb = !!document.querySelector('.result-preview-frame img');
      const okLoc = !!document.querySelector('.result-loc-box');
      document.querySelector('.result-preview-frame').click();
      await new Promise(r => setTimeout(r, 120));
      const modalOpen = !document.getElementById('qrPreviewModal').classList.contains('hidden');
      const modalImg = !!document.getElementById('qrPreviewImg').getAttribute('src');
      document.getElementById('qrPreviewClose').click();
      return okThumb && okLoc && modalOpen && modalImg && document.getElementById('qrPreviewModal').classList.contains('hidden');
    });
    check('二维码原图预览与放大弹窗', previewOk);

    // 内容分类
    const types = await page.evaluate(() => [
      QRScanner.classify('https://example.com').type,
      QRScanner.classify('WIFI:T:WPA;S:Office;P:123;H:false;;').type,
      QRScanner.classify('BEGIN:VCARD\r\nVERSION:3.0\r\nFN:张三\r\nEND:VCARD').type
    ]);
    check('链接/Wi-Fi/名片分类', types.join(',') === 'url,wifi,vcard', types.join(','));

    // 复杂装饰 + ZIP
    await page.click('[data-nav="create"]');
    const decor = await page.evaluate(async () => {
      const style = Object.assign({}, QRUtils.DEFAULT_STYLE, QRUtils.PRESETS.find(p => p.id === 'sunset'));
      style.title = '扫码领取'; style.frame = 'ticket'; style.bgMode = 'blur-image';
      style.bgImageDataUrl = 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="#fda4af"/></svg>');
      const qr = QRGenerator.createInstance(), mount = document.createElement('div');
      await QRGenerator.renderData(qr, mount, 'https://example.com/art', style, true);
      const svg = mount.querySelector('svg');
      return !!svg.querySelector('filter') && !!svg.querySelector('image') && svg.textContent.includes('扫码领取');
    });
    check('艺术装饰（模糊背景/边框/标题）', decor);

    // 折叠模块默认收起 + 文字装饰排版与艺术样式
    const textUi = await page.evaluate(async () => {
      const collapsed = Array.from(document.querySelectorAll('.style-block')).every(d => !d.open);
      document.getElementById('toggleAllStyle').click();
      const expanded = Array.from(document.querySelectorAll('.style-block')).every(d => d.open);
      const set = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); };
      set('frameStyle', 'double'); set('frameWidth', 10);
      document.getElementById('titleText').value = '搜索';
      document.getElementById('titleText').dispatchEvent(new Event('input', { bubbles: true }));
      document.getElementById('subtitleText').value = '试试看';
      document.getElementById('subtitleText').dispatchEvent(new Event('input', { bubbles: true }));
      set('textArt', 'capsule'); set('textSize', 22); set('textFont', 'kai');
      await new Promise(r => setTimeout(r, 350));
      const svg = document.querySelector('#qrMount svg');
      const texts = Array.from(svg.querySelectorAll('g[data-qrs-decor="fg"] text'));
      const topY = texts.length ? parseInt(texts[0].getAttribute('y'), 10) : 0;
      const botY = texts.length > 1 ? parseInt(texts[1].getAttribute('y'), 10) : 0;
      const pad = QRGenerator.computePadding(Object.assign({}, QRUtils.DEFAULT_STYLE,
        { frame: 'double', frameWidth: 10, textSize: 22, title: '搜索', subtitle: '试试看', size: 560, margin: 24 }));
      const png = await QRGenerator.exportBlob(svg, 560, 'png');
      const bmp = await createImageBitmap(png);
      const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
      c.getContext('2d').drawImage(bmp, 0, 0);
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height);
      return collapsed && expanded && topY < pad && botY > 560 - pad && !!jsQR(d.data, c.width, c.height);
    });
    check('折叠模块与文字装饰排版', textUi);

    // 无扩展名 / 空 MIME 哈希命名图片作为中心插图：缩略图可见且二维码可解码
    const logoOk = await page.evaluate(async () => {
      document.getElementById('resetStyle').click();
      await new Promise(r => setTimeout(r, 250));
      const c = document.createElement('canvas'); c.width = 80; c.height = 80;
      const x = c.getContext('2d'); x.fillStyle = '#2563eb'; x.fillRect(0, 0, 80, 80);
      const blob = await new Promise(r => c.toBlob(r, 'image/png'));
      const file = new File([blob], '70417b3023d21886b3a767875...', { type: '' });
      const dt = new DataTransfer(); dt.items.add(file);
      const input = document.getElementById('logoInput');
      input.files = dt.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise(r => setTimeout(r, 450));
      document.getElementById('logoSize').value = 16;
      document.getElementById('logoSize').dispatchEvent(new Event('input', { bubbles: true }));
      document.getElementById('logoMargin').value = 16;
      document.getElementById('logoMargin').dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise(r => setTimeout(r, 400));
      const img = document.querySelector('#qrMount svg image');
      const size = img ? parseInt(img.getAttribute('width'), 10) : 0;
      const thumb = !!document.querySelector('#logoThumb img');
      const href = img ? img.getAttribute('href') : '';
      const png = await QRGenerator.exportBlob(document.querySelector('#qrMount svg'), 560, 'png');
      const bmp = await createImageBitmap(png);
      const cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height;
      cv.getContext('2d').drawImage(bmp, 0, 0);
      const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height);
      const decoded = jsQR(d.data, cv.width, cv.height);
      return href.startsWith('data:image/png;') && thumb && size >= 60 && !!decoded;
    });
    check('无扩展名插图可见且可解码', logoOk);

    // 异常插图不挂起渲染，大图自动规范化后仍可显示并解码
    const robustLogo = await page.evaluate(async () => {
      const bad = Object.assign({}, QRUtils.DEFAULT_STYLE, { logoDataUrl: 'data:image/png;base64,AAAA', logoSize: 19 });
      const mount = document.createElement('div'); document.body.appendChild(mount);
      await QRGenerator.renderData(null, mount, '异常插图测试', bad, true);
      const fallbackOk = !!mount.querySelector('svg') && !!mount.querySelector('svg image');
      mount.remove();
      const c = document.createElement('canvas'); c.width = 1600; c.height = 1600;
      const g = c.getContext('2d').createLinearGradient(0, 0, 1600, 1600);
      g.addColorStop(0, '#f59e0b'); g.addColorStop(1, '#1d4ed8');
      c.getContext('2d').fillStyle = g; c.getContext('2d').fillRect(0, 0, 1600, 1600);
      const blob = await new Promise(r => c.toBlob(r, 'image/png'));
      const dt = new DataTransfer();
      dt.items.add(new File([blob], 'ComfyUI_temp_czmuf_00007_.png', { type: 'image/png' }));
      const input = document.getElementById('logoInput');
      input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise(r => setTimeout(r, 800));
      const svg = document.querySelector('#qrMount svg');
      const img = svg.querySelector('image');
      const png = await QRGenerator.exportBlob(svg, 560, 'png');
      const bmp = await createImageBitmap(png);
      const cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height;
      cv.getContext('2d').drawImage(bmp, 0, 0);
      const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height);
      return fallbackOk && !!img && parseInt(img.getAttribute('width'), 10) >= 60 && !!jsQR(d.data, cv.width, cv.height);
    });
    check('异常插图降级与大图规范化', robustLogo);

    // 内置裁剪处理器：形状/缩放/拖动裁剪后 100% 插入且可解码
    const cropOk = await page.evaluate(async () => {
      document.getElementById('logoCropBtn').click();
      await new Promise(r => setTimeout(r, 150));
      const opened = !document.getElementById('cropModal').classList.contains('hidden');
      document.getElementById('cropShape').value = 'circle';
      document.getElementById('cropShape').dispatchEvent(new Event('change', { bubbles: true }));
      document.getElementById('cropZoom').value = 150;
      document.getElementById('cropZoom').dispatchEvent(new Event('input', { bubbles: true }));
      document.getElementById('cropApply').click();
      await new Promise(r => setTimeout(r, 400));
      const svg = document.querySelector('#qrMount svg');
      const img = svg.querySelector('image');
      const closed = document.getElementById('cropModal').classList.contains('hidden');
      const png = await QRGenerator.exportBlob(svg, 560, 'png');
      const bmp = await createImageBitmap(png);
      const cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height;
      cv.getContext('2d').drawImage(bmp, 0, 0);
      const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height);
      return opened && closed && !!img && img.getAttribute('href').startsWith('data:image/png;')
        && !!jsQR(d.data, cv.width, cv.height);
    });
    check('内置插图裁剪处理器', cropOk);

    const rand = require('crypto').randomBytes(2600);
    const mediaFile = path.join(tmp, 'bundle.bin');
    fs.writeFileSync(mediaFile, rand);
    await page.click('[data-mode="media"]');
    await page.setInputFiles('#fileInput', mediaFile);
    await page.waitForTimeout(700);
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.click('#downloadZipBtn')]);
    const zipPath = path.join(tmp, dl.suggestedFilename());
    await dl.saveAs(zipPath);
    const zip = await require(path.join(ROOT, 'vendor/jszip.min.js')).loadAsync(fs.readFileSync(zipPath));
    check('分片 ZIP 打包下载', Object.keys(zip.files).length >= 4, Object.keys(zip.files).length + ' 个文件');

    // 大批量分片「去扫码验证」分页渲染，不卡死
    const bigBytes = Array.from(require('crypto').randomBytes(120000));
    const bigOk = await page.evaluate(async (bytes) => {
      const file = new File([new Uint8Array(bytes)], 'big.png', { type: 'image/png' });
      const dt = new DataTransfer(); dt.items.add(file);
      const input = document.getElementById('fileInput');
      input.files = dt.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise(r => setTimeout(r, 600));
      const count = parseInt(document.getElementById('galleryCounter').textContent.split('/')[1], 10);
      document.getElementById('verifyBtn').click();
      await new Promise(r => setTimeout(r, 900));
      return {
        count,
        cards: document.querySelectorAll('.result-card').length,
        more: !!document.querySelector('.result-more'),
        restored: document.getElementById('scanResults').innerText.includes('文件已完整还原')
      };
    }, bigBytes);
    check('大批量分片验证分页不卡死', bigOk.count > 100 && bigOk.cards <= 33 && bigOk.more && bigOk.restored,
      bigOk.count + ' 片 / ' + bigOk.cards + ' 卡片');

    check('无运行时错误', errors.length === 0, errors.join('; '));
    check('无外部网络请求', external.length === 0, external.join('; '));
  } finally {
    await browser.close();
    server.close();
  }
  console.log(`\n结果：${pass} 通过，${fail} 失败`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
