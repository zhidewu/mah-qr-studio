/* 媒体 / 任意文件 → 多张二维码分片，以及扫码端重组还原 */
(function (global) {
  'use strict';
  const U = global.QRUtils;

  async function gzip(bytes) {
    if (typeof CompressionStream === 'undefined') return null;
    try {
      const cs = new CompressionStream('gzip');
      const stream = new Blob([bytes]).stream().pipeThrough(cs);
      const buf = await new Response(stream).arrayBuffer();
      return new Uint8Array(buf);
    } catch (_) { return null; }
  }

  async function gunzip(bytes) {
    if (typeof DecompressionStream === 'undefined') throw new Error('当前浏览器不支持 Gzip 解压，请使用较新版本的 Chrome / Edge / Firefox / Safari');
    const ds = new DecompressionStream('gzip');
    const stream = new Blob([bytes]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  function randomId() {
    const arr = new Uint8Array(4);
    crypto.getRandomValues(arr);
    return Array.from(arr, b => b.toString(36).padStart(2, '0')).join('').slice(0, 6);
  }

  function buildChunk(fid, idx, total, enc, nameB64, mimeB64, dataB64) {
    return [U.CHUNK_MAGIC, '1', idx, total, fid, enc, nameB64, mimeB64, dataB64].join(';');
  }

  async function prepareFile(file, ecLevel, compress, strategy) {
    const raw = new Uint8Array(await file.arrayBuffer());
    let bytes = raw;
    let enc = 'r';
    if (compress) {
      const gz = await gzip(raw);
      if (gz && gz.length < raw.length) { bytes = gz; enc = 'g'; }
    }
    const nameB64 = U.utf8ToBase64(file.name || 'file');
    const mimeB64 = U.utf8ToBase64(file.type || 'application/octet-stream');
    const mime = file.type || 'application/octet-stream';
    const byteLimit = U.BYTE_CAPACITY[ecLevel] || 1663;

    if (strategy === 'datauri') {
      const b64 = U.bytesToBase64(raw);
      const payload = 'data:' + mime + ';base64,' + b64;
      const safeLimit = Math.floor(byteLimit * 0.85);
      if (payload.length > safeLimit) {
        throw new Error('单码直嵌需要约 ' + U.formatBytes(payload.length) + '，超出 ' + ecLevel + ' 级二维码安全容量（约 ' + safeLimit + ' 字符）。请改用「智能分片」模式。');
      }
      return { mode: 'datauri', payload, chunks: [payload], summary: {
        originalBytes: raw.length, processedBytes: raw.length, compressed: false,
        chunks: 1, ecLevel, strategy
      } };
    }

    const b64 = U.bytesToBase64(bytes);
    const fid = randomId();
    const baseHeaderLen = buildChunk(fid, 1, 1, enc, nameB64, mimeB64, '').length;
    const capacity = U.CHUNK_CHAR_LIMIT[ecLevel] || 800;
    let maxData = Math.max(120, capacity - baseHeaderLen);
    let total = Math.ceil(b64.length / maxData);
    // 修正总片数位数增长带来的头部长度变化
    for (let guard = 0; guard < 3; guard++) {
      const head = buildChunk(fid, 1, total, enc, nameB64, mimeB64, '').length;
      const next = Math.max(120, capacity - head);
      const nextTotal = Math.ceil(b64.length / next);
      if (nextTotal === total) { maxData = next; break; }
      total = nextTotal;
      maxData = next;
    }
    const chunks = [];
    for (let i = 0; i < total; i++) {
      chunks.push(buildChunk(fid, i + 1, total, enc, nameB64, mimeB64, b64.slice(i * maxData, (i + 1) * maxData)));
    }
    return { mode: 'chunks', payload: chunks[0], chunks, summary: {
      originalBytes: raw.length, processedBytes: bytes.length, compressed: enc === 'g',
      chunks: total, ecLevel, strategy, fid, name: file.name, mime
    } };
  }

  function parseChunk(text) {
    if (typeof text !== 'string' || !text.startsWith(U.CHUNK_MAGIC + ';')) return null;
    const parts = text.split(';');
    if (parts.length !== 9 || parts[1] !== '1') return null;
    const idx = parseInt(parts[2], 10), total = parseInt(parts[3], 10);
    if (!Number.isInteger(idx) || !Number.isInteger(total) || total < 1 || idx < 1 || idx > total) return null;
    const enc = parts[5];
    if (enc !== 'g' && enc !== 'r') return null;
    try {
      return {
        fid: parts[4], idx, total, enc,
        name: U.base64ToUtf8(parts[6]),
        mime: U.base64ToUtf8(parts[7]) || 'application/octet-stream',
        data: parts[8], raw: text
      };
    } catch (_) { return null; }
  }

  async function reassemble(groups) {
    // groups: 数组，每项为同一文件的分片数组
    const results = [];
    for (const group of groups) {
      const first = group[0];
      const byIndex = new Map();
      for (const c of group) if (!byIndex.has(c.idx)) byIndex.set(c.idx, c);
      if (byIndex.size < first.total) continue;
      const fullB64 = [];
      for (let i = 1; i <= first.total; i++) {
        const part = byIndex.get(i);
        if (!part) break;
        fullB64.push(part.data);
      }
      if (fullB64.length !== first.total) continue;
      try {
        let bytes = U.base64ToBytes(fullB64.join(''));
        if (first.enc === 'g') bytes = await gunzip(bytes);
        const blob = new Blob([bytes], { type: first.mime });
        results.push({
          name: first.name || 'restored-file',
          mime: first.mime,
          size: blob.size,
          blob,
          chunks: first.total,
          isImage: /^image\//.test(first.mime),
          isText: /^text\//.test(first.mime) || /json|javascript|xml/i.test(first.mime)
        });
      } catch (err) {
        results.push({ error: err.message, name: first.name, chunks: first.total });
      }
    }
    return results;
  }

  global.QRMedia = { prepareFile, parseChunk, reassemble, gzip, gunzip };
})(window);
