// Sade SVG kesit önizlemesi (100x100 alan).
import { STD } from './data.js';

const poly = pts => pts.map(p => p.join(',')).join(' ');

/** pts: mm cinsinden köşe noktaları -> ölçeklenip ortalanmış polygon */
function shape(pts, W, H, extra = '') {
  const s = 74 / Math.max(W, H);
  const ox = (100 - W * s) / 2, oy = (100 - H * s) / 2;
  return `<polygon class="shp" points="${poly(pts.map(([x, y]) => [(ox + x * s).toFixed(1), (oy + y * s).toFixed(1)]))}"/>${extra}`;
}

export function preview(id, d, std) {
  const n = k => (d[k] > 0 ? d[k] : 0);
  let body = '';
  const wrap = b => `<svg viewBox="0 0 100 100" role="img" aria-label="${id}">${b}</svg>`;
  switch (id) {
    case 'box': {
      const a = n('a') || 40, b = n('b') || 40, t = Math.min(n('t') || 3, Math.min(a, b) / 2 - 0.01);
      const s = 74 / Math.max(a, b), ox = (100 - a * s) / 2, oy = (100 - b * s) / 2;
      body = `<path class="shp" fill-rule="evenodd" d="M${ox} ${oy}h${a * s}v${b * s}h${-a * s}z M${ox + t * s} ${oy + t * s}h${(a - 2 * t) * s}v${(b - 2 * t) * s}h${-(a - 2 * t) * s}z"/>`;
      return wrap(body);
    }
    case 'rtube': {
      const D = n('d') || 50, t = Math.min(n('t') || 2, D / 2 - 0.01), s = 74 / D, r = D * s / 2, ri = r - t * s;
      return wrap(`<path class="shp" fill-rule="evenodd" d="M50 ${50 - r}a${r} ${r} 0 1 0 .01 0z M50 ${50 - ri}a${ri} ${ri} 0 1 0 .01 0z"/>`);
    }
    case 'round': return wrap(`<circle class="shp" cx="50" cy="50" r="37"/>`);
    case 'square': return wrap(`<rect class="shp" x="13" y="13" width="74" height="74"/>`);
    case 'rect': case 'flat': {
      const a = n('a') || 40, b = n(id === 'rect' ? 'b' : 't') || 10;
      return wrap(shape([[0, 0], [a, 0], [a, b], [0, b]], a, b));
    }
    case 'hex': {
      const pts = [0, 1, 2, 3, 4, 5].map(i => [50 + 38 * Math.cos(Math.PI / 3 * i), 50 + 38 * Math.sin(Math.PI / 3 * i)]);
      return wrap(`<polygon class="shp" points="${poly(pts.map(p => p.map(v => v.toFixed(1))))}"/>`);
    }
    case 'angle': {
      const a = n('a') || 40, b = n('b') || 40, t = Math.min(n('t') || 4, a - 0.1, b - 0.1);
      return wrap(shape([[0, 0], [t, 0], [t, b - t], [a, b - t], [a, b], [0, b]], a, b));
    }
    case 'channel': {
      const h = n('h') || 100, b = n('b') || 50, t = Math.min(n('t') || 5, b / 2, h / 2 - 0.1);
      return wrap(shape([[0, 0], [b, 0], [b, t], [t, t], [t, h - t], [b, h - t], [b, h], [0, h]], b, h));
    }
    case 'tee': {
      const b = n('b') || 40, h = n('h') || 40, t = Math.min(n('t') || 5, b - 0.1, h - 0.1), m = (b - t) / 2;
      return wrap(shape([[0, 0], [b, 0], [b, t], [m + t, t], [m + t, h], [m, h], [m, t], [0, t]], b, h));
    }
    case 'ipe': case 'hea': case 'heb': case 'npu': {
      const key = id, H = d.size || 200, B = H * STD[key].ratio;
      const tf = H * 0.07, tw = H * 0.045;
      if (key === 'npu') {
        return wrap(shape([[0, 0], [B, 0], [B, tf], [tw, tf], [tw, H - tf], [B, H - tf], [B, H], [0, H]], B, H));
      }
      return wrap(shape([[0, 0], [B, 0], [B, tf], [B / 2 + tw / 2, tf], [B / 2 + tw / 2, H - tf], [B, H - tf], [B, H], [0, H], [0, H - tf], [B / 2 - tw / 2, H - tf], [B / 2 - tw / 2, tf], [0, tf]], B, H));
    }
    case 'sheet': case 'perf': case 'mesh': {
      const w = n('w') || 100, l = n('l') || 100;
      let extra = '';
      const s = 74 / Math.max(w, l), ox = (100 - w * s) / 2, oy = (100 - l * s) / 2;
      if (id !== 'sheet') {
        for (let i = 1; i < 6; i++) {
          extra += id === 'mesh'
            ? `<line class="grid" x1="${ox + w * s * i / 6}" y1="${oy}" x2="${ox + w * s * i / 6}" y2="${oy + l * s}"/><line class="grid" y1="${oy + l * s * i / 6}" x1="${ox}" y2="${oy + l * s * i / 6}" x2="${ox + w * s}"/>`
            : `<circle class="hole" cx="${ox + w * s * i / 6}" cy="${50}" r="2.6"/><circle class="hole" cx="${ox + w * s * i / 6}" cy="${oy + l * s * 0.3}" r="2.6"/><circle class="hole" cx="${ox + w * s * i / 6}" cy="${oy + l * s * 0.7}" r="2.6"/>`;
        }
      }
      return wrap(`<rect class="shp" x="${ox}" y="${oy}" width="${w * s}" height="${l * s}" rx="1"/>${extra}`);
    }
    default: return wrap('');
  }
}
