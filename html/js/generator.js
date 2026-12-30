/* 创意二维码渲染：基于 qr-code-styling + 自定义 SVG 装饰扩展 */
(function (global) {
  'use strict';
  const U = global.QRUtils;
  const NS = U.SVG_NS;

  function el(tag, attrs) {
    const node = document.createElementNS(NS, tag);
    for (const k in attrs) node.setAttribute(k, String(attrs[k]));
    return node;
  }

  function gradient(color1, color2, angle) {
    return {
      type: 'linear', rotation: Number(angle) || 0,
      colorStops: [{ offset: 0, color: color1 }, { offset: 1, color: color2 }]
    };
  }

  function computePadding(style) {
    const pos = style.textPosition || 'both';
    const hasText = !!(style.title || style.subtitle) && pos !== 'none';
    const lineH = Math.round((style.textSize || 20) * 1.7) + 16;
    const frameExtra = style.frame !== 'none' ? Math.max(12, (style.frameWidth || 3) + 8) : 0;
    return Math.min(Math.round(style.size * 0.32), style.margin + (hasText ? lineH : 0) + frameExtra);
  }

  function buildOptions(data, style) {
    const pad = computePadding(style);
    const fgGrad = style.fgGrad && style.fg !== style.fg2;
    const bgGrad = style.bgGrad && style.bg !== style.bg2;
    const opts = {
      width: style.size,
      height: style.size,
      type: 'svg',
      shape: style.shape || 'square',
      data: data || ' ',
      margin: pad,
      qrOptions: { typeNumber: 0, errorCorrectionLevel: style.ecLevel },
      dotsOptions: Object.assign({ color: style.fg, type: style.dot },
        fgGrad ? { gradient: gradient(style.fg, style.fg2, style.bgGradientAngle) } : {}),
      cornersSquareOptions: Object.assign({ color: style.fg, type: style.cs },
        fgGrad ? { gradient: gradient(style.fg, style.fg2, style.bgGradientAngle) } : {}),
      cornersDotOptions: Object.assign({ color: style.fg, type: style.cd },
        fgGrad ? { gradient: gradient(style.fg, style.fg2, style.bgGradientAngle) } : {}),
      backgroundOptions: Object.assign({ color: style.bg },
        bgGrad && style.bgMode === 'solid' ? { gradient: gradient(style.bg, style.bg2, style.bgGradientAngle) } : {})
    };
    // 中心插图由自定义 SVG 扩展绘制（见 createDecorExtension），
    // 不交给 qr-code-styling 的 loadImage()，规避其无 onerror 导致的永久挂起。
    return opts;
  }

  function createDecorExtension(style) {
    return function (svg, options) {
      const W = options.width, H = options.height, pad = options.margin;
      const defs = svg.querySelector('defs');
      if (!defs) return;

      // 清除上一轮装饰节点
      svg.querySelectorAll('g[data-qrs-decor]').forEach(n => n.remove());
      const uid = 'qrs' + Math.random().toString(36).slice(2, 9);
      const bgGroup = el('g', { 'data-qrs-decor': 'bg' });
      const fgGroup = el('g', { 'data-qrs-decor': 'fg' });
      defs.after && defs.after(bgGroup);
      if (!bgGroup.parentNode) svg.insertBefore(bgGroup, defs.nextSibling);
      svg.appendChild(fgGroup);

      const qrSize = Math.min(W, H) - 2 * pad;
      const qrLeft = (W - qrSize) / 2, qrTop = (H - qrSize) / 2;

      // ---- 中心插图（内置裁剪处理器输出的标准 PNG，直接绘制，不依赖库内 loadImage） ----
      if (style.logoDataUrl) {
        const ratio = (style.logoSize || 18) / 100 * 1.35;
        const box = ratio * qrSize;
        const margin = Math.max(0, Math.min(style.logoMargin || 0, Math.floor(box * 0.2)));
        const size = Math.max(24, box - margin * 2);
        const x = (W - size) / 2, y = (H - size) / 2;
        const shape = style.logoShape || 'rounded';
        if (style.logoHideDots !== false) {
          const platePad = Math.max(4, Math.round(size * .06));
          fgGroup.appendChild(el('rect', {
            x: x - platePad, y: y - platePad, width: size + platePad * 2, height: size + platePad * 2,
            rx: shape === 'circle' ? (size + platePad * 2) / 2 : shape === 'square' ? 4 : Math.round(size * .18),
            fill: style.bg, 'fill-opacity': .96
          }));
        }
        fgGroup.appendChild(el('image', {
          href: style.logoDataUrl, x, y, width: size, height: size,
          preserveAspectRatio: 'xMidYMid meet'
        }));
      }

      // ---- 背景优化 ----
      if (style.bgMode === 'radial') {
        const rg = el('radialGradient', { id: uid + '-radial', cx: '50%', cy: '45%', r: '70%' });
        rg.appendChild(el('stop', { offset: '0%', 'stop-color': style.bg2 || style.bg }));
        rg.appendChild(el('stop', { offset: '100%', 'stop-color': style.bg }));
        defs.appendChild(rg);
        bgGroup.appendChild(el('rect', { x: 0, y: 0, width: W, height: H, fill: 'url(#' + uid + '-radial)' }));
      } else if (style.bgMode === 'grid') {
        const pat = el('pattern', { id: uid + '-grid', width: 26, height: 26, patternUnits: 'userSpaceOnUse' });
        pat.appendChild(el('path', { d: 'M 26 0 L 0 0 0 26', fill: 'none', stroke: style.fg,
          'stroke-width': 1, 'stroke-opacity': .10 }));
        defs.appendChild(pat);
        bgGroup.appendChild(el('rect', { x: 0, y: 0, width: W, height: H, fill: 'url(#' + uid + '-grid)' }));
      } else if (style.bgMode === 'dots') {
        const pat = el('pattern', { id: uid + '-dots', width: 24, height: 24, patternUnits: 'userSpaceOnUse' });
        pat.appendChild(el('circle', { cx: 12, cy: 12, r: 2, fill: style.fg, 'fill-opacity': .13 }));
        defs.appendChild(pat);
        bgGroup.appendChild(el('rect', { x: 0, y: 0, width: W, height: H, fill: 'url(#' + uid + '-dots)' }));
      } else if (style.bgMode === 'blur-image' && style.bgImageDataUrl) {
        const flt = el('filter', { id: uid + '-blur', x: '-20%', y: '-20%', width: '140%', height: '140%' });
        flt.appendChild(el('feGaussianBlur', { stdDeviation: style.bgBlur }));
        defs.appendChild(flt);
        const over = 24;
        bgGroup.appendChild(el('image', {
          href: style.bgImageDataUrl, x: -over, y: -over, width: W + over * 2, height: H + over * 2,
          preserveAspectRatio: 'xMidYMid slice', filter: 'url(#' + uid + '-blur)'
        }));
        bgGroup.appendChild(el('rect', {
          x: 0, y: 0, width: W, height: H, fill: style.bg,
          'fill-opacity': (style.bgOverlay || 0) / 100
        }));
      }

      if (style.bgQuietPlate) {
        bgGroup.appendChild(el('rect', {
          x: qrLeft - 8, y: qrTop - 8, width: qrSize + 16, height: qrSize + 16,
          rx: Math.min(20, pad / 2), fill: '#ffffff', 'fill-opacity': .84
        }));
      }

      // ---- 边框优化 ----
      const inset = Math.max((style.frameWidth || 3) + 6, 10);
      const fw = style.frameWidth || 3, fr = style.frameRadius || 24, fc = style.frameColor || style.fg;
      const iw = W - inset * 2, ih = H - inset * 2;
      if (style.frame === 'thin') {
        fgGroup.appendChild(el('rect', { x: inset, y: inset, width: iw, height: ih,
          rx: fr, fill: 'none', stroke: fc, 'stroke-width': fw }));
      } else if (style.frame === 'double') {
        fgGroup.appendChild(el('rect', { x: inset, y: inset, width: iw, height: ih,
          rx: fr, fill: 'none', stroke: fc, 'stroke-width': fw }));
        const d = inset + fw + 6;
        fgGroup.appendChild(el('rect', { x: d, y: d, width: W - d * 2, height: H - d * 2,
          rx: Math.max(0, fr - 6), fill: 'none', stroke: fc, 'stroke-width': Math.max(1, fw - 1),
          'stroke-opacity': .6 }));
      } else if (style.frame === 'ticket') {
        fgGroup.appendChild(el('rect', { x: inset, y: inset, width: iw, height: ih,
          rx: fr, fill: 'none', stroke: fc, 'stroke-width': fw, 'stroke-dasharray': '9 6' }));
        [[inset, H / 2], [W - inset, H / 2], [W / 2, inset], [W / 2, H - inset]].forEach(([cx, cy]) => {
          fgGroup.appendChild(el('circle', { cx, cy, r: fw + 2, fill: style.bg, stroke: fc, 'stroke-width': 1.5 }));
        });
      } else if (style.frame === 'bracket') {
        const len = Math.min(34, W * .08), off = inset + 4;
        const paths = [
          `M ${off} ${off + len} L ${off} ${off} L ${off + len} ${off}`,
          `M ${W - off - len} ${off} L ${W - off} ${off} L ${W - off} ${off + len}`,
          `M ${off} ${H - off - len} L ${off} ${H - off} L ${off + len} ${H - off}`,
          `M ${W - off - len} ${H - off} L ${W - off} ${H - off} L ${W - off} ${H - off - len}`
        ];
        paths.forEach(d => fgGroup.appendChild(el('path', {
          d, fill: 'none', stroke: fc, 'stroke-width': fw + 1, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'
        })));
      } else if (style.frame === 'glow') {
        const flt = el('filter', { id: uid + '-glow', x: '-20%', y: '-20%', width: '140%', height: '140%' });
        flt.appendChild(el('feGaussianBlur', { stdDeviation: fw * 2 }));
        defs.appendChild(flt);
        fgGroup.appendChild(el('rect', { x: inset, y: inset, width: iw, height: ih,
          rx: fr, fill: 'none', stroke: fc, 'stroke-width': fw * 2, 'stroke-opacity': .55,
          filter: 'url(#' + uid + '-glow)' }));
        fgGroup.appendChild(el('rect', { x: inset, y: inset, width: iw, height: ih,
          rx: fr, fill: 'none', stroke: fc, 'stroke-width': fw }));
      }

      // ---- 装饰文字（字体 / 艺术预设 / 字号 / 字重 / 字距 / 位置） ----
      const pos = style.textPosition || 'both';
      const showTop = !!style.title && pos !== 'bottom';
      const showBottom = !!style.subtitle && pos !== 'top';
      if (showTop || showBottom) {
        const font = U.TEXT_FONTS[style.textFont] || U.TEXT_FONTS.sans;
        const art = style.textArt || 'plain';
        const baseSize = style.textSize || 20;
        const weight = style.textWeight || 600;
        const tc = style.textColor || style.fg;
        const offset = style.textOffset || 0;
        const spacing = art === 'letterspaced' ? Math.max(5, Math.round(baseSize * .3)) : (style.textSpacing || 0);
        const frameInset = style.frame !== 'none' ? Math.max((style.frameWidth || 3) + 6, 10) : 6;
        const bandCenter = (frameInset + pad) / 2;

        function approxWidth(text, fontSize, extraSpacing) {
          let w = 0;
          for (const ch of text) w += /[\u2e80-\uffff]/.test(ch) ? fontSize : fontSize * .56;
          return w + extraSpacing * Math.max(0, Array.from(text).length - 1);
        }

        function drawDecorText(text, isSub) {
          const fontSize = isSub ? Math.max(11, Math.round(baseSize * .72)) : baseSize;
          const center = isSub ? H - bandCenter : bandCenter;
          const y = center + fontSize * .35 + offset;
          const attrs = {
            x: W / 2, y, 'text-anchor': 'middle',
            'font-family': font, 'font-size': fontSize,
            'font-weight': weight, 'letter-spacing': spacing
          };
          let fill = tc;
          if (art === 'capsule') {
            const padX = Math.round(fontSize * .9);
            const bw = approxWidth(text, fontSize, spacing) + padX * 2;
            const bh = Math.round(fontSize * 1.55);
            fgGroup.appendChild(el('rect', {
              x: W / 2 - bw / 2, y: y - fontSize * .98, width: bw, height: bh,
              rx: bh / 2, fill: style.fg, 'fill-opacity': .95
            }));
            fill = style.bg;
            attrs['font-weight'] = Math.max(600, Number(weight));
          } else if (art === 'outline') {
            attrs['paint-order'] = 'stroke';
            attrs.stroke = tc;
            attrs['stroke-width'] = Math.max(1.5, fontSize * .1);
            attrs['stroke-linejoin'] = 'round';
            fill = style.bg;
          } else if (art === 'shadow') {
            const flt = el('filter', { id: uid + '-shadow', x: '-20%', y: '-30%', width: '140%', height: '170%' });
            flt.appendChild(el('feDropShadow', { dx: 0, dy: 2, stdDeviation: 2, 'flood-color': '#000000', 'flood-opacity': .28 }));
            defs.appendChild(flt);
            attrs.filter = 'url(#' + uid + '-shadow)';
          } else if (art === 'gradient') {
            const tg = el('linearGradient', { id: uid + '-textgrad', gradientUnits: 'userSpaceOnUse',
              x1: W / 2 - 120, y1: y - fontSize, x2: W / 2 + 120, y2: y });
            tg.appendChild(el('stop', { offset: '0%', 'stop-color': style.fg }));
            tg.appendChild(el('stop', { offset: '100%', 'stop-color': style.fg2 || style.fg }));
            defs.appendChild(tg);
            fill = 'url(#' + uid + '-textgrad)';
          } else if (art === 'stamp') {
            const bw = approxWidth(text, fontSize, spacing) + Math.round(fontSize * 1.1);
            const bh = Math.round(fontSize * 1.5);
            fgGroup.appendChild(el('rect', {
              x: W / 2 - bw / 2, y: y - fontSize * .98, width: bw, height: bh, rx: 4,
              fill: style.bg, 'fill-opacity': .9, stroke: tc, 'stroke-width': 1.5
            }));
            attrs['font-family'] = U.TEXT_FONTS.serif;
            attrs['font-weight'] = 700;
          }
          attrs.fill = fill;
          if (isSub && art === 'plain') attrs['fill-opacity'] = .88;
          const t = el('text', attrs);
          t.textContent = text;
          fgGroup.appendChild(t);
        }
        if (showTop) drawDecorText(style.title, false);
        if (showBottom) drawDecorText(style.subtitle, true);
      }
    };
  }

  function createInstance() {
    return new global.QRCodeStyling(buildOptions(' ', U.DEFAULT_STYLE));
  }

  async function renderData(qr, mountEl, data, style, applyDecor) {
    // 使用独立实例渲染：qr-code-styling 的 update() 会深度合并旧配置，
    // 复用实例时从渐变切换到纯色会残留旧 gradient，导致样式串扰。
    const opts = buildOptions(data, style);
    const instance = new global.QRCodeStyling(opts);
    if (applyDecor) instance.applyExtension(createDecorExtension(style));
    if (instance._svgDrawingPromise) await instance._svgDrawingPromise;
    mountEl.__logoFailed = false;
    mountEl.innerHTML = '';
    if (instance._svg) mountEl.appendChild(instance._svg);
    mountEl.__qrInstance = instance;
    return instance._svg;
  }

  async function exportBlob(svgEl, size, format) {
    if (format === 'svg') {
      const xml = '<?xml version="1.0" encoding="UTF-8"?>\r\n' + new XMLSerializer().serializeToString(svgEl);
      return new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
    }
    const mime = format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';
    return U.svgToPngBlob(svgEl, size, size, mime, .94);
  }

  function safeName(data, ext) {
    let stem = 'qrcode';
    if (data) {
      const s = String(data).replace(/^data:.*?;base64,/, '');
      if (/^https?:\/\//i.test(s)) {
        try { stem = new URL(s).hostname.replace(/^www\./, ''); } catch (_) {}
      } else if (s.length <= 32) {
        stem = s.replace(/[\\/:*?"<>|\r\n]+/g, '').trim().slice(0, 24) || 'qrcode';
      }
    }
    return stem + '.' + ext;
  }

  global.QRGenerator = { buildOptions, createDecorExtension, createInstance, renderData, exportBlob, safeName, computePadding };
})(window);
