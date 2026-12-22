// The loading screen: a little pixel Earth with a few cats on it, turning above a progress bar.
// The Earth is drawn once into a strip of frames and turned by a CSS animation, so it keeps turning
// even while the 3D planet is being built and the page is too busy to draw anything else.
// app.js reports progress with window.felineProgress(percent) and calls window.felineLoaded() at the end.
import { landAt, elevation, biome } from './geo.js';

const el = document.getElementById('loader');
const D2R = Math.PI / 180;
const S = 44;               // the Earth's size in pixels
const PAD = 4;              // room round it for the outline and the cats' ears
const FW = S + PAD * 2;     // one frame
const FRAMES = 40;          // frames in one turn
const TILT = 0.4;           // north pole tipped towards you, like the big planet

const COLORS = {
  snow: '#f2f5f7', tundra: '#a9b38a', boreal: '#3f7d48', grass: '#6cb24e', jungle: '#3c9440',
  savanna: '#a8b850', desert: '#e3c47e', sea: '#3f86c8',
};
// a few breeds at home: [lat, lon, fur]
const CATS = [
  [32, 53, '#fbf8f2'], [15, 101, '#efe2c8'], [45, -69, '#c98a4b'], [61, 9, '#d9d2c4'], [27, 30, '#cfc6b4'],
  [36, 138, '#ffffff'], [56, 38, '#8e9aa8'], [9, 39, '#c47a3a'], [53, -1, '#8f99a6'], [38, -98, '#e89a4c'],
  [-15, -50, '#3a3438'], [-25, 134, '#d8a060'],
];
const OUTLINE = '#5a3320';
// a cat's head, 5 by 4 pixels: x fur, e eye
const HEAD = ['x...x', 'xxxxx', 'xexex', 'xxxxx'];

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

function drawStrip(canvas) {
  // what's where, every 2 degrees (far quicker than asking geo.js for every pixel of every frame)
  const grid = [];
  for (let la = 0; la < 90; la++) {
    const row = [];
    for (let lo = 0; lo < 180; lo++) {
      const lat = -89 + la * 2, lon = -179 + lo * 2;
      const land = landAt(lat, lon);
      row.push(rgb(COLORS[land ? biome(lat, lon, land, elevation(lat, lon)) : 'sea']));
    }
    grid.push(row);
  }
  canvas.width = FW * FRAMES;
  canvas.height = FW;
  const g = canvas.getContext('2d');
  const img = g.createImageData(canvas.width, canvas.height);
  const put = (x, y, [r, gg, b]) => {
    const i = (y * canvas.width + x) * 4;
    img.data[i] = r; img.data[i + 1] = gg; img.data[i + 2] = b; img.data[i + 3] = 255;
  };
  const light = [-0.45, 0.5, 0.74];
  const half = S / 2, ct = Math.cos(TILT), st = Math.sin(TILT);
  const out = rgb(OUTLINE);
  for (let f = 0; f < FRAMES; f++) {
    const spin = (f / FRAMES) * Math.PI * 2, cs = Math.cos(spin), ss = Math.sin(spin);
    const ox = f * FW + PAD;
    for (let y = -1; y <= S; y++) {
      for (let x = -1; x <= S; x++) {
        const vx = (x + 0.5 - half) / half, vy = (half - y - 0.5) / half;
        const d2 = vx * vx + vy * vy;
        if (d2 > 1) {
          if (d2 < (1 + 1.6 / half) ** 2) put(ox + x, PAD + y, out);   // a one-pixel outline
          continue;
        }
        const vz = Math.sqrt(1 - d2);
        // from the view back to the planet: undo the tilt (about x), then the spin (about y)
        const py = vy * ct + vz * st, pz0 = -vy * st + vz * ct;
        const px = vx * cs - pz0 * ss, pz = vx * ss + pz0 * cs;
        const lat = Math.asin(Math.max(-1, Math.min(1, py))) / D2R, lon = Math.atan2(px, pz) / D2R;
        const c = grid[Math.min(89, Math.max(0, Math.round((lat + 89) / 2)))][((Math.round((lon + 179) / 2) % 180) + 180) % 180];
        // three bands of light, dithered where they meet
        const l = vx * light[0] + vy * light[1] + vz * light[2] + (BAYER[(x & 3) + (y & 3) * 4] / 16 - 0.5) * 0.18;
        const k = l > 0.55 ? 1.06 : l > 0.12 ? 0.9 : 0.68;
        put(ox + x, PAD + y, c.map((v) => Math.min(255, v * k)));
      }
    }
    // cats on the side facing you, standing up out of the ground
    for (const [lat, lon, fur] of CATS) {
      const a = lat * D2R, b = lon * D2R;
      const p = [Math.cos(a) * Math.sin(b), Math.sin(a), Math.cos(a) * Math.cos(b)];
      const qx = p[0] * cs + p[2] * ss, qz0 = -p[0] * ss + p[2] * cs;       // spin, then tilt
      const qy = p[1] * ct - qz0 * st, qz = p[1] * st + qz0 * ct;
      if (qz < 0.35) continue;
      const cx = Math.round(half + qx * half) - 2, cy = Math.round(half - qy * half) - 3;
      const furC = rgb(fur), eye = rgb('#2a1a12');
      HEAD.forEach((row, j) => [...row].forEach((ch, i) => {
        if (ch === '.') return;
        // dark edge first, so a white cat on snow still shows
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          const nx = i + dx, ny = j + dy;
          if (HEAD[ny]?.[nx] === undefined || HEAD[ny][nx] === '.') put(ox + cx + nx, PAD + cy + ny, out);
        }
      }));
      HEAD.forEach((row, j) => [...row].forEach((ch, i) => {
        if (ch !== '.') put(ox + cx + i, PAD + cy + j, ch === 'e' ? eye : furC);
      }));
    }
  }
  g.putImageData(img, 0, 0);
}

if (el) {
  const canvas = el.querySelector('canvas');
  const fill = el.querySelector('.load-bar span');
  const num = el.querySelector('.load-num');
  el.style.setProperty('--fw', FW);
  el.style.setProperty('--frames', FRAMES);
  drawStrip(canvas);
  el.classList.add('ready');

  // the number eases towards the real progress, and creeps on slowly while a big file is downloading
  let target = 0, ceil = 30, shown = 0, finished = false, last = performance.now();
  const start = last;
  window.felineProgress = (p, next = p + 5) => { target = Math.max(target, p); ceil = Math.max(ceil, next); };
  window.felineLoaded = () => { target = 100; ceil = 100; finished = true; };
  const tick = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const creep = target + (ceil - target) * (1 - Math.exp(-(now - start) / 4000));
    const goal = finished ? 100 : Math.max(target, Math.min(creep, ceil - 1));
    shown += (goal - shown) * Math.min(1, dt * (finished ? 10 : 5));
    if (finished && shown > 99.5) shown = 100;
    const n = Math.floor(shown);
    num.textContent = `${n}%`;
    fill.style.width = `${n}%`;
    el.setAttribute('aria-valuenow', n);
    if (n >= 100) {
      el.classList.add('done');
      setTimeout(() => el.remove(), 700);
      return;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
