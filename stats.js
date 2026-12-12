// stats.js — draw-proof pixel sampler (identical copy carried in each proof project).
// Samples a rendered canvas and reports hard numbers: what fraction of the
// frame is NOT the background colour, how many distinct colours were drawn,
// and how much luminance variance exists overall and per region (3x3 grid).
// A scene that "loads" but draws nothing scores: distinctColors 1,
// nonBackgroundFraction 0, every variance 0.

export function sampleCanvas(source) {
  const w = source.width, h = source.height;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(source, 0, 0);
  const data = ctx.getImageData(0, 0, w, h).data;
  const total = w * h;

  const counts = new Map();
  for (let i = 0; i < data.length; i += 4) {
    const key = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  let bgKey = 0, bgCount = 0;
  for (const [k, v] of counts) if (v > bgCount) { bgKey = k; bgCount = v; }
  const bg = { r: (bgKey >> 16) & 255, g: (bgKey >> 8) & 255, b: bgKey & 255 };

  // Tolerance variant: a pixel counts as "drawn" if any channel differs from
  // background by more than 8 (kills anti-aliasing dust at the clear edge).
  let drawn = 0;
  let sum = 0, sumSq = 0;
  const regions = Array.from({ length: 9 }, () => ({ n: 0, sum: 0, sumSq: 0 }));
  const rw = Math.floor(w / 3), rh = Math.floor(h / 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      if (Math.abs(r - bg.r) > 8 || Math.abs(g - bg.g) > 8 || Math.abs(b - bg.b) > 8) drawn++;
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      sum += lum; sumSq += lum * lum;
      const reg = regions[Math.min(2, Math.floor(y / rh)) * 3 + Math.min(2, Math.floor(x / rw))];
      reg.n++; reg.sum += lum; reg.sumSq += lum * lum;
    }
  }
  const std = (n, s, sq) => (n === 0 ? 0 : Math.sqrt(Math.max(0, sq / n - (s / n) * (s / n))));

  return {
    width: w, height: h, totalPixels: total,
    background: { ...bg, pixels: bgCount },
    distinctColors: counts.size,
    nonBackgroundPixels: total - bgCount,
    nonBackgroundFraction: (total - bgCount) / total,
    drawnPixelsTol8: drawn,
    drawnFractionTol8: drawn / total,
    luminanceStdDev: std(total, sum, sumSq),
    regionStdDev3x3: regions.map(rg => +std(rg.n, rg.sum, rg.sumSq).toFixed(3)),
    _imageData: null // filled by caller when a frame-delta is needed
  };
}

// Fraction of pixels whose RGB differs at all between two ImageData buffers.
export function frameDeltaFraction(a, b) {
  if (!a || !b || a.data.length !== b.data.length) return null;
  let diff = 0;
  const total = a.data.length / 4;
  for (let i = 0; i < a.data.length; i += 4) {
    if (a.data[i] !== b.data[i] || a.data[i + 1] !== b.data[i + 1] || a.data[i + 2] !== b.data[i + 2]) diff++;
  }
  return diff / total;
}

export function grabImageData(source) {
  const c = document.createElement('canvas');
  c.width = source.width; c.height = source.height;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(source, 0, 0);
  return ctx.getImageData(0, 0, c.width, c.height);
}
