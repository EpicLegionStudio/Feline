// Builds a cute, cozy low-poly cat from a "look" (see data/cats.json and the README for every option).
// Big round faceted head with a simple drawn face, a small bell-shaped body, mitten arms against its
// sides, stubby legs and a tail. Everything is flat-shaded so the polygons show. Each breed's
// distinguishing features (markings, ear shape, eyes, fluff, tail) come from its look.
import * as THREE from 'three';
import { mat, canvasTex, rng, ell, hexA } from './ps1.js';

const INK = '#2b1810';
const T = 256;          // head texture size (enough pixels for clean, readable eyes)
const SPAN = 0.8;       // head textures cover -SPAN..SPAN head units on x and y
const FACE_SCALE = 1.12; // how big the painted face sits on the head
const FACE_RAISE = 0.08; // and how far up it sits

// head units -> head-texture pixels (canvas y grows downwards)
const px = (x, y) => [(0.5 + x / (2 * SPAN)) * T, (0.5 - y / (2 * SPAN)) * T];
const pd = (d) => (d / (2 * SPAN)) * T;
const oval = (g, x, y, rx, ry) => ell(g, ...px(x, y), pd(rx), pd(ry));

function mix(a, b, t) {
  return '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
}

// polyline in head units
function stroke(g, pts, width, color, alpha = 1) {
  g.save();
  g.globalAlpha = alpha;
  g.strokeStyle = color;
  g.lineWidth = pd(width);
  g.lineCap = g.lineJoin = 'round';
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(...px(x, y)) : g.moveTo(...px(x, y))));
  g.stroke();
  g.restore();
}

// A tapered stripe: thick in the middle, pointed at both ends (tiger / tabby bars). Pixel coordinates.
function bar(g, x0, y0, x1, y1, w) {
  const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * w * 0.5, ny = (dx / len) * w * 0.5;
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  g.beginPath();
  g.moveTo(x0, y0);
  g.quadraticCurveTo(mx + nx, my + ny, x1, y1);
  g.quadraticCurveTo(mx - nx, my - ny, x0, y0);
  g.fill();
}

// Spots, in pixel coordinates. sx stretches horizontally (body textures wrap around a lathe).
// style: 'solid' (cheetah, lynx), 'filled' rosettes (Bengal: lighter brown centre with a broken dark
// outline), 'open' rosettes (snow leopard: a ring of dark blotches around a slightly darker centre).
function spot(g, L, x, y, r, style, rand, sx = 1) {
  if (style === 'filled') {
    // two-tone Bengal spot: a dark blotch, mostly covered by a mid-brown blotch, so the dark only
    // shows as an edge on one side (no hole in the middle, so it never reads as a ring)
    const a = rand() * Math.PI * 2;
    const blob = (ox, oy, k) => {
      for (let i = 0; i < 3; i++) {
        const b = a + i * 2.1, d = r * 0.22;
        ell(g, x + ox + Math.cos(b) * d * sx, y + oy + Math.sin(b) * d, r * k * (0.8 + 0.2 * i / 2) * sx, r * k * 0.7);
      }
    };
    g.fillStyle = L.mark;
    blob(Math.cos(a) * r * 0.22 * sx, Math.sin(a) * r * 0.22, 1);
    g.fillStyle = mix(L.fur, L.mark, 0.55);
    blob(-Math.cos(a) * r * 0.08 * sx, -Math.sin(a) * r * 0.08, 0.78);
  } else if (style === 'open') {
    g.fillStyle = mix(L.fur, L.mark, 0.22);
    ell(g, x, y, r * 0.9 * sx, r * 0.8);
    g.fillStyle = L.mark;
    const n = 4 + Math.floor(rand() * 2);
    const a0 = rand() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * Math.PI * 2;
      ell(g, x + Math.cos(a) * r * 1.15 * sx, y + Math.sin(a) * r * 1.0, r * 0.42 * sx, r * 0.38);
    }
  } else {
    g.fillStyle = L.mark;
    ell(g, x, y, r * sx, r * (0.85 + rand() * 0.25));
  }
}

// Calico / tortie / bicolour patches: soft-edged blobs of each patch colour. Pixel coordinates; sx
// stretches horizontally like spot(). keep(x, y) can veto a blob (to keep the face's middle clear).
function patchBlobs(g, L, rand, n, area, r, sx = 1, keep = () => true) {
  const cols = L.patches || [];
  n = Math.round(n * (L.patchy || 1));          // tortoiseshells are mottled all over
  for (let i = 0; i < n * 4 && n > 0; i++) {
    const x = area[0] + rand() * (area[2] - area[0]), y = area[1] + rand() * (area[3] - area[1]);
    if (!keep(x, y)) continue;
    g.fillStyle = cols[i % cols.length];
    const rr = r * (0.7 + rand() * 0.6) * (L.patchy ? 1.2 : 1);
    for (let k = 0; k < 4; k++) ell(g, x + (rand() - 0.5) * rr * sx, y + (rand() - 0.5) * rr, rr * 0.75 * sx, rr * 0.7);
    n--;
  }
}

// Ticked (agouti) coat: every hair banded, so the fur looks finely sprinkled with darker grains.
function speckle(g, w, h, color, density, alpha, rand, size = 1) {
  g.fillStyle = color;
  g.globalAlpha = alpha;
  for (let i = 0; i < w * h * density; i++) g.fillRect(Math.floor(rand() * w), Math.floor(rand() * h), size, size);
  g.globalAlpha = 1;
}

// Rex coats: little curls all over, drawn as short arcs a shade darker and lighter than the fur.
function curls(g, L, w, h, n, r, rand) {
  const dark = 'rgba(0, 0, 0, 0.2)', light = 'rgba(255, 255, 255, 0.28)';
  g.lineWidth = Math.max(1, r * 0.45);
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = rand() * w, y = rand() * h, a = rand() * Math.PI * 2;
    g.strokeStyle = i % 3 ? dark : light;
    g.beginPath();
    if (L.curly === 'wire') {
      // wirehair: a crimped zigzag
      g.moveTo(x - r, y);
      g.lineTo(x - r * 0.3, y - r * 0.6);
      g.lineTo(x + r * 0.3, y);
      g.lineTo(x + r, y - r * 0.6);
    } else g.arc(x, y, r, a, a + Math.PI * 1.3);
    g.stroke();
  }
}

const spotStyle = (L) => (L.rosettes === 'filled' ? 'filled' : L.rosettes === 'open' ? 'open' : 'solid');
const striped = (L) => L.pattern === 'tabby' || L.pattern === 'stripes';

// ---------- head textures ----------

// Fades the edges of a head texture back to plain fur. The texture is projected straight on from the
// front (and back), so anything painted near the edges would be smeared into long bars along the sides.
function fadeEdges(g, fur, from = 0.42, to = 0.5) {
  for (const s of [-1, 1]) {
    const [x0] = px(s * from, 0), [x1] = px(s * to, 0);
    const gr = g.createLinearGradient(x0, 0, x1, 0);
    gr.addColorStop(0, hexA(fur, 0));
    gr.addColorStop(1, hexA(fur, 1));
    g.fillStyle = gr;
    if (s > 0) g.fillRect(x0, 0, T - x0, T);
    else g.fillRect(0, 0, x0, T);
  }
}

function paintFaceMarkings(g, L, rand, EY) {
  const m = L.mark;
  const a = L.markAlpha ?? 1;

  if (L.pattern === 'points') {
    // colourpoint mask over the muzzle and round the eyes
    const [cx, cy] = px(0, -0.08);
    const gr = g.createRadialGradient(cx, cy, pd(0.05), cx, cy, pd(0.36));
    gr.addColorStop(0, hexA(m, 0.92));
    gr.addColorStop(0.55, hexA(m, 0.6));
    gr.addColorStop(1, hexA(m, 0));
    g.fillStyle = gr;
    g.fillRect(0, 0, T, T);
    if (L.blaze) {
      // Ragdoll bicolour: white inverted V up the middle of the mask
      g.fillStyle = L.blaze;
      g.beginPath();
      g.moveTo(...px(0, EY + 0.12));
      g.quadraticCurveTo(...px(-0.05, EY - 0.06), ...px(-0.17, -0.27));
      g.lineTo(...px(0.17, -0.27));
      g.quadraticCurveTo(...px(0.05, EY - 0.06), ...px(0, EY + 0.12));
      g.fill();
    }
  }

  if (L.pattern === 'ticked') {
    // agouti: no stripes on the body, but a faint "M" on the forehead and a line from each eye
    stroke(g, [[-0.12, 0.27], [-0.075, 0.35], [0, 0.285], [0.075, 0.35], [0.12, 0.27]], 0.02, m, 0.5 * a);
    for (const x of [-0.04, 0.04]) stroke(g, [[x, 0.45], [x, 0.38]], 0.018, m, 0.45 * a);
  }

  if (L.pattern === 'van') {
    // Turkish Van: white, colour only on top of the head (split by a white blaze) and the tail
    g.fillStyle = m;
    for (const s of [-1, 1]) {
      g.beginPath();
      g.ellipse(...px(s * 0.24, 0.4), pd(0.2), pd(0.15), s * 0.3, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = L.fur;
    oval(g, 0, 0.36, 0.055, 0.2);
  }

  if (L.patches) {
    // patches on the forehead and round the ears, never over the eyes or muzzle
    patchBlobs(g, L, rand, 3, [...px(-0.55, 0.55), ...px(0.55, 0.12)], pd(0.13), 1,
      (x, y) => { const [hx, hy] = [(x / T - 0.5) * 2 * SPAN, (0.5 - y / T) * 2 * SPAN]; return hy > 0.22 || Math.abs(hx) > 0.4; });
  }

  if (L.pattern === 'tabby') {
    const w = 0.024;
    // the tabby "M"
    stroke(g, [[-0.13, 0.27], [-0.08, 0.37], [0, 0.29], [0.08, 0.37], [0.13, 0.27]], w, m, 0.8 * a);
    for (const x of [-0.05, 0.05]) stroke(g, [[x, 0.46], [x, 0.39]], w, m, 0.8 * a);
    for (const s of [-1, 1]) {
      stroke(g, [[s * 0.45, 0.02], [s * 0.37, 0.0]], w, m, 0.8 * a);                   // cheek stripes
      stroke(g, [[s * 0.45, -0.06], [s * 0.38, -0.08]], w, m, 0.8 * a);
    }
  }

  if (L.pattern === 'stripes') {
    g.fillStyle = m;
    // forehead: stacked bars, plus diagonal bars over the brows
    for (const [y, half] of [[0.43, 0.08], [0.36, 0.11], [0.29, 0.07]]) {
      bar(g, ...px(-half, y), ...px(half, y + 0.015), pd(0.032));
    }
    for (const s of [-1, 1]) {
      bar(g, ...px(s * 0.18, 0.38), ...px(s * 0.34, 0.29), pd(0.04));
      bar(g, ...px(s * 0.24, 0.44), ...px(s * 0.4, 0.37), pd(0.035));
      // bold cheek stripes from the edge inwards
      for (const [y, len] of [[0.02, 0.2], [-0.08, 0.22], [-0.18, 0.16]]) {
        bar(g, ...px(s * 0.66, y + 0.03), ...px(s * (0.66 - len), y), pd(0.045));
      }
    }
  }

  if (L.pattern === 'spots') {
    const solid = !L.rosettes || L.rosettes === 'filled' || L.rosettes === 'open';
    const fine = !!L.rosettes;                                   // rosette cats have small, neat face spots
    for (let i = 0; i < (L.faceSpots ?? (fine ? 46 : 34)); i++) {
      const x = (rand() - 0.5) * 1.3, y = -0.2 + rand() * 0.68;
      if (Math.abs(x) < 0.34 && y < 0.14) continue;            // keep eyes + muzzle clear
      if (solid) spot(g, L, ...px(x, y), pd(fine ? 0.009 + rand() * 0.008 : 0.012 + rand() * 0.014), 'solid', rand);
    }
    if (L.faceStripes) {
      // Bengal / snow leopard: two lines up the forehead and eyeliner lines
      for (const x of [-0.06, 0.06]) {
        stroke(g, [[x, 0.44], [x * 1.1, 0.39]], 0.02, m, a);
        stroke(g, [[x * 1.15, 0.35], [x * 1.25, 0.3]], 0.02, m, a);
      }
    }
  }
}

// mode: 'open' | 'blink' | 'happy'
function drawEye(g, L, x, y, s, mode, color = L.eyes) {
  const shape = L.eyeShape || 'oval';
  const rx = shape === 'round' ? 0.082 : shape === 'almond' ? 0.078 : 0.07;
  const ry = shape === 'round' ? 0.088 : shape === 'almond' ? 0.06 : 0.09;
  const tilt = shape === 'almond' ? s * -0.25 : 0;   // outer corner up
  g.save();
  g.translate(...px(x, y));
  g.rotate(tilt);
  const RX = pd(rx), RY = pd(ry);
  if (mode === 'open') {
    // big dark eye, the breed's eye colour glowing softly in the lower part, two bright highlights
    g.fillStyle = '#1e130e';
    ell(g, 0, 0, RX, RY);
    g.save();
    g.beginPath();
    g.ellipse(0, 0, RX, RY, 0, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = hexA(color, 0.85);
    ell(g, 0, RY * 0.75, RX * 0.95, RY * 0.5);
    if (L.slitPupils) {
      g.fillStyle = '#1e130e';
      ell(g, 0, RY * 0.1, RX * 0.28, RY * 0.62);
    }
    g.restore();
    if (L.eyeliner) {
      // dark rims, with a "mascara" flick from the outer corner (Burmilla, Egyptian Mau, Abyssinian)
      g.strokeStyle = L.eyeliner;
      g.lineWidth = pd(0.016);
      g.beginPath();
      g.ellipse(0, 0, RX * 1.05, RY * 1.05, 0, 0, Math.PI * 2);
      g.stroke();
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(s * RX * 0.95, RY * 0.15);
      g.quadraticCurveTo(s * RX * 1.3, RY * 0.32, s * RX * 1.55, RY * 0.12);
      g.stroke();
    }
    g.fillStyle = '#ffffff';
    ell(g, RX * 0.3, -RY * 0.38, RX * 0.36, RX * 0.36);
    ell(g, -RX * 0.38, RY * 0.36, RX * 0.15, RX * 0.15);
  } else {
    g.strokeStyle = INK;
    g.lineWidth = pd(0.02);
    g.lineCap = 'round';
    g.beginPath();
    if (mode === 'blink') {
      g.moveTo(-RX * 0.8, RY * 0.05);
      g.quadraticCurveTo(0, RY * 0.4, RX * 0.8, RY * 0.05);
    } else {
      g.moveTo(-RX * 0.8, RY * 0.3);
      g.quadraticCurveTo(0, -RY * 0.6, RX * 0.8, RY * 0.3);
    }
    g.stroke();
  }
  g.restore();
}

function faceTexture(L, seed, mode) {
  return canvasTex(T, T, (g) => {
    const rand = rng(seed);
    g.fillStyle = L.fur;
    g.fillRect(0, 0, T, T);

    const EY = L.flatFace ? -0.01 : 0.01;
    const EX = L.eyeShape === 'round' ? 0.23 : 0.22;

    // white / light areas first, so markings can sit on top where they should
    if (L.muzzle) {
      g.fillStyle = L.muzzle;
      oval(g, -0.055, -0.15, 0.09, 0.065);
      oval(g, 0.055, -0.15, 0.09, 0.065);
      oval(g, 0, -0.2, 0.07, 0.05);
      if (L.whiteCheeks) {
        oval(g, -0.3, -0.12, 0.14, 0.1);
        oval(g, 0.3, -0.12, 0.14, 0.1);
      }
    }
    if (L.browSpots) {
      g.fillStyle = L.browSpots;
      oval(g, -0.2, EY + 0.13, 0.06, 0.032);
      oval(g, 0.2, EY + 0.13, 0.06, 0.032);
    }

    paintFaceMarkings(g, L, rand, EY);
    if (L.pattern === 'roan') speckle(g, T, T, mix(L.fur, L.roan || '#e8e4e0', 0.7), 0.1, 0.6 * (L.roanAlpha ?? 1), rand);
    if (L.shade) {
      const gr = g.createLinearGradient(0, px(0, 0.62)[1], 0, px(0, 0.2)[1]);
      gr.addColorStop(0, hexA(L.shade, 0.6));
      gr.addColorStop(1, hexA(L.shade, 0));
      g.fillStyle = gr;
      g.fillRect(0, 0, T, T);
    }
    fadeEdges(g, L.fur);
    if (L.mask) {
      // Lykoi: the hairless "werewolf" mask round the eyes, nose and muzzle
      g.fillStyle = L.mask;
      for (const s of [-1, 1]) oval(g, s * EX, EY, 0.135, 0.13);
      oval(g, 0, -0.12, 0.17, 0.13);
      oval(g, 0, -0.03, 0.1, 0.1);
    }
    if (L.spectacles) {
      // pale rims round the eyes
      g.fillStyle = L.spectacles;
      for (const s of [-1, 1]) oval(g, s * EX, EY, 0.105, 0.115);
    }

    if (L.tearMarks) {
      for (const s of [-1, 1]) stroke(g, [[s * 0.16, EY - 0.06], [s * 0.13, -0.13], [s * 0.1, -0.2]], 0.024, L.mark);
    }
    if (L.cheekStreak) {
      for (const s of [-1, 1]) stroke(g, [[s * 0.27, EY - 0.03], [s * 0.36, -0.06], [s * 0.44, -0.08]], 0.022, L.cheekStreak, 0.85);
    }
    if (L.wrinkles) {
      const c = mix(L.fur, '#6a3a30', 0.4);
      for (const [y, w] of [[0.24, 0.1], [0.3, 0.13], [0.36, 0.11]]) {
        stroke(g, [[-w, y - 0.012], [0, y + 0.01], [w, y - 0.012]], 0.009, c, 0.8);
      }
      stroke(g, [[-0.04, 0.17], [-0.03, 0.22]], 0.008, c, 0.7);
      stroke(g, [[0.04, 0.17], [0.03, 0.22]], 0.008, c, 0.7);
    }

    // blush
    g.fillStyle = 'rgba(255, 118, 140, 0.38)';
    oval(g, -0.34, -0.11, 0.06, 0.035);
    oval(g, 0.34, -0.11, 0.06, 0.035);

    for (const s of [-1, 1]) drawEye(g, L, s * EX, EY, s, mode, s > 0 && L.eyes2 ? L.eyes2 : L.eyes);

    // nose: small rounded triangle (sits higher on flat faces)
    g.fillStyle = L.nose || '#e58a96';
    const [nx, ny] = px(0, L.flatFace ? -0.075 : -0.105);
    const nw = pd(L.flatFace ? 0.03 : 0.036), nh = pd(L.flatFace ? 0.024 : 0.03);
    g.beginPath();
    g.moveTo(nx - nw, ny - nh * 0.5);
    g.quadraticCurveTo(nx, ny - nh * 0.9, nx + nw, ny - nh * 0.5);
    g.quadraticCurveTo(nx + nw * 0.3, ny + nh * 0.9, nx, ny + nh);
    g.quadraticCurveTo(nx - nw * 0.3, ny + nh * 0.9, nx - nw, ny - nh * 0.5);
    g.fill();

    // mouth: a little "w"
    g.strokeStyle = INK;
    g.lineWidth = pd(0.011);
    g.lineCap = 'round';
    const [mx, my] = px(0, L.flatFace ? -0.12 : -0.15);
    const r = pd(0.028);
    g.beginPath();
    g.moveTo(mx, my - pd(0.02));
    g.lineTo(mx, my);
    g.arc(mx - r, my, r, 0, Math.PI * 0.85);
    g.moveTo(mx, my);
    g.arc(mx + r, my, r, Math.PI, Math.PI * 0.15, true);
    g.stroke();

    if (L.whiskers !== false) {
      g.strokeStyle = 'rgba(60, 35, 25, 0.45)';
      g.lineWidth = pd(0.007);
      for (const s of [-1, 1]) {
        for (const dy of [0.015, -0.02]) {
          g.beginPath();
          g.moveTo(...px(s * 0.2, -0.14 + dy * 0.5));
          if (L.curly) g.quadraticCurveTo(...px(s * 0.27, -0.14 + dy + 0.04), ...px(s * 0.31, -0.14 + dy - 0.01));   // crinkly rex whiskers
          else g.lineTo(...px(s * 0.3, -0.14 + dy));
          g.stroke();
        }
      }
    }
  });
}

// The back of the head: the coat pattern carries on round the back.
function headBackTexture(L, seed) {
  return canvasTex(T, T, (g) => {
    const rand = rng(seed);
    g.fillStyle = L.fur;
    g.fillRect(0, 0, T, T);
    const m = L.mark;
    const a = L.markAlpha ?? 1;
    if (L.pattern === 'tabby') {
      for (const x of [-0.22, -0.11, 0, 0.11, 0.22]) {
        stroke(g, [[x, 0.48], [x * 1.05 + 0.02, 0.25], [x * 1.12, 0.02], [x * 1.15, -0.2]], 0.03, m, 0.75 * a);
      }
    }
    if (L.pattern === 'stripes') {
      g.fillStyle = m;
      for (const y of [0.4, 0.26, 0.12, -0.02, -0.16, -0.3]) {
        for (const s of [-1, 1]) bar(g, ...px(s * 0.04, y + 0.03), ...px(s * 0.66, y - 0.04 - rand() * 0.04), pd(0.045));
      }
    }
    if (L.pattern === 'spots') {
      const style = spotStyle(L);
      for (let i = 0; i < 26; i++) {
        const x = (rand() - 0.5) * 1.3, y = -0.38 + rand() * 0.86;
        spot(g, L, ...px(x, y), pd(style === 'solid' ? 0.018 + rand() * 0.012 : 0.04 + rand() * 0.02), style, rand);
      }
    }
    if (L.pattern === 'van') {
      g.fillStyle = m;
      ell(g, ...px(0, 0.44), pd(0.42), pd(0.24));
    }
    if (L.patches) patchBlobs(g, L, rand, 4, [...px(-0.5, 0.5), ...px(0.5, -0.3)], pd(0.16));
    if (L.pattern === 'ticked') speckle(g, T, T, mix(L.fur, m, 0.6), 0.06, 0.3 * a, rand);
    if (L.pattern === 'roan') speckle(g, T, T, mix(L.fur, L.roan || '#e8e4e0', 0.7), 0.14, 0.6 * (L.roanAlpha ?? 1), rand);
    if (L.shade) {
      const gr = g.createLinearGradient(0, px(0, 0.6)[1], 0, px(0, -0.1)[1]);
      gr.addColorStop(0, hexA(L.shade, 0.75));
      gr.addColorStop(1, hexA(L.shade, 0));
      g.fillStyle = gr;
      g.fillRect(0, 0, T, T);
    }
    if (L.curly) curls(g, L, T, T, 70, pd(0.035), rand);
    fadeEdges(g, L.fur, 0.3, 0.4);   // the back of the head wraps round the sides even sooner
  });
}

// ---------- body + limb textures ----------

function bodyTexture(L, seed) {
  const W = 96, H = 32;
  return canvasTex(W, H, (g) => {
    const rand = rng(seed);
    g.fillStyle = L.fur;
    g.fillRect(0, 0, W, H);
    const m = L.mark;
    const a = L.markAlpha ?? 1;
    // u = 0.5 is the front (the lathe starts at the back). A body texel is ~1.5x wider than tall.
    const SX = 0.66;
    const belly = L.muzzle || (L.pattern === 'points' ? mix(L.fur, '#ffffff', 0.35) : null);
    const drawBelly = () => {
      g.fillStyle = belly;
      ell(g, W * 0.5, H * 0.52, W * 0.1, H * 0.4);
    };
    if (L.shade) {
      // shaded / tipped coats (Burmilla): the colour lies along the back and fades out down the sides
      for (const u of [0, 1]) {
        const gr = g.createRadialGradient(u * W, H * 0.3, 1, u * W, H * 0.3, W * 0.46);
        gr.addColorStop(0, hexA(L.shade, 0.95));
        gr.addColorStop(1, hexA(L.shade, 0));
        g.fillStyle = gr;
        g.fillRect(0, 0, W, H);
      }
    }
    if (L.pattern === 'ticked') {
      speckle(g, W, H, mix(L.fur, m, 0.5), 0.2, 0.35 * a, rand);
      speckle(g, W, H, mix(L.fur, '#ffffff', 0.35), 0.1, 0.35, rand);
      // a darker line along the spine
      g.fillStyle = hexA(m, 0.45 * a);
      g.fillRect(0, 0, 3, H);
      g.fillRect(W - 3, 0, 3, H);
    }
    if (L.pattern === 'roan') speckle(g, W, H, mix(L.fur, L.roan || '#e8e4e0', 0.7), 0.22, 0.6 * (L.roanAlpha ?? 1), rand);
    if (L.patches) patchBlobs(g, L, rand, 7, [0, 0, W, H], 6, SX * 1.4, (x) => !belly || Math.abs(x / W - 0.5) > 0.12);
    if (belly && !L.bellySpots) drawBelly();

    if (striped(L) && L.tabbyStyle === 'classic') {
      // classic (blotched) tabby: a bullseye swirl on each side and three lines down the spine
      g.strokeStyle = m;
      g.fillStyle = m;
      g.globalAlpha = 0.85 * a;
      g.lineWidth = 3;
      for (const u of [0.25, 0.75]) {
        g.beginPath();
        g.ellipse(u * W, H * 0.5, W * 0.085, H * 0.3, 0, 0, Math.PI * 2);
        g.stroke();
        ell(g, u * W, H * 0.5, W * 0.035, H * 0.12);
      }
      for (const x of [1, W - 1, 5, W - 5]) g.fillRect(x - 1, 0, 2, H);
      g.globalAlpha = 1;
    } else if (striped(L)) {
      g.fillStyle = m;
      g.globalAlpha = (L.pattern === 'stripes' ? 1 : 0.75) * a;
      const step = L.pattern === 'stripes' ? 0.14 : 0.17;
      const w = L.pattern === 'stripes' ? 4 : 3;
      for (let v = 0.12; v < 0.95; v += step) {
        // from the spine (u = 0 / 1) round each side towards the belly
        const y = (1 - v) * H;
        const reach = 0.3 + rand() * 0.1;
        bar(g, -2, y + 1, reach * W, y - 1.5 - rand() * 1.5, w);
        bar(g, W + 2, y + 1, (1 - reach) * W, y - 1.5 - rand() * 1.5, w);
      }
      g.globalAlpha = 1;
    }
    if (L.pattern === 'spots') {
      const style = spotStyle(L);
      const n = style === 'solid' ? 70 : 34;
      for (let i = 0; i < n; i++) {
        const u = rand(), v = 0.06 + rand() * 0.88;
        if (belly && !L.bellySpots && Math.abs(u - 0.5) < 0.11) continue;
        const r = style === 'solid' ? 1 + rand() * 0.7 : 1.8 + rand() * 0.8;
        spot(g, L, u * W, (1 - v) * H, r, style, rand, SX);
      }
    }
    if (belly && L.bellySpots) {
      // Bengal: light belly with smaller spots on it
      g.globalAlpha = 0.9;
      drawBelly();
      g.globalAlpha = 1;
      for (let i = 0; i < 8; i++) spot(g, L, W * (0.44 + rand() * 0.12), H * (0.2 + rand() * 0.65), 0.9, 'solid', rand, SX);
    }
    if (L.curly) curls(g, L, W, H, 60, 1.6, rand);
  });
}

// Arms, legs and tail: rings for striped cats, spots for spotted ones.
function limbTexture(L, seed) {
  return canvasTex(32, 32, (g, w, h) => {
    const rand = rng(seed);
    g.fillStyle = L.fur;
    g.fillRect(0, 0, w, h);
    const a = L.markAlpha ?? 1;
    if (striped(L) || L.legRings) {
      g.fillStyle = L.mark;
      g.globalAlpha = (L.pattern === 'stripes' ? 1 : 0.75) * a;
      for (const v of [0.3, 0.5, 0.7]) g.fillRect(0, (1 - v) * h - 2, w, L.pattern === 'stripes' ? 4 : 3);
      g.globalAlpha = 1;
    } else if (L.pattern === 'spots') {
      const style = spotStyle(L) === 'solid' ? 'solid' : 'filled';
      for (let i = 0; i < 9; i++) spot(g, L, rand() * w, rand() * h, style === 'solid' ? 1.3 : 1.8, L.rosettes === 'open' ? 'open' : style, rand);
    }
    if (L.pattern === 'ticked') speckle(g, w, h, mix(L.fur, L.mark, 0.5), 0.2, 0.35 * a, rand);
    if (L.pattern === 'roan') speckle(g, w, h, mix(L.fur, L.roan || '#e8e4e0', 0.7), 0.22, 0.6 * (L.roanAlpha ?? 1), rand);
    if (L.patches) patchBlobs(g, L, rand, 2, [0, 0, w, h], 7);
    if (L.curly) curls(g, L, w, h, 14, 1.6, rand);
  });
}

// ---------- geometry ----------

// Joins rings of points into a closed, faceted shape. Each ring: [y, radiusX, radiusZ, angleOffset,
// jag, jagDrop], with radius 0 for a single point (top / bottom). jag > 0 pushes every other point out
// (and jagDrop pulls it down) on the sides only, never on the face: tufts of fur built into the outline.
// Triangles face away from `centre`.
function ringMesh(rings, sides, centre) {
  const pts = rings.map(([y, rx, rz, off, jag = 0, drop = 0]) => Array.from({ length: sides }, (_, k) => {
    const a = ((k + off) / sides) * Math.PI * 2;
    const side = THREE.MathUtils.smoothstep(Math.abs(Math.sin(a)), 0.45, 0.85);
    const tuft = k % 2 === 1 ? side : 0;
    const r = 1 + jag * tuft;
    return new THREE.Vector3(Math.sin(a) * rx * r, y - drop * tuft, Math.cos(a) * rz * r);
  }));
  const tris = [];
  const tri = (a, b, c) => {
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
    const mid = a.clone().add(b).add(c).divideScalar(3);
    if (n.lengthSq() < 1e-12) return;                       // skip slivers at the poles
    tris.push(n.dot(mid.sub(centre)) < 0 ? [a, c, b] : [a, b, c]);
  };
  for (let i = 0; i < rings.length - 1; i++) {
    for (let k = 0; k < sides; k++) {
      const k2 = (k + 1) % sides;
      tri(pts[i][k], pts[i][k2], pts[i + 1][k]);
      tri(pts[i][k2], pts[i + 1][k2], pts[i + 1][k]);
    }
  }
  return tris;
}

// The head: a big faceted gem. Domed top, widest at the cheeks, then flat facets tapering to a
// narrow flat chin that sits straight on the body. 8 sides, ~100 triangles.
// Returns geometry with group 0 = front (face texture) and group 1 = back (coat pattern).
// a point on the head's surface at height y and angle a (0 = straight ahead, PI/2 = the side), pulled in by inset
function headPoint(L, y, a, inset) {
  const rings = headRings(L).filter((r) => !r[4]);
  let i = 0;
  while (i < rings.length - 2 && rings[i + 1][0] > y) i++;
  const [y0, rx0, rz0] = rings[i], [y1, rx1, rz1] = rings[i + 1];
  const t = THREE.MathUtils.clamp((y0 - y) / (y0 - y1), 0, 1);
  const rx = THREE.MathUtils.lerp(rx0, rx1, t) * inset, rz = THREE.MathUtils.lerp(rz0, rz1, t) * inset;
  const z = Math.cos(a) * rz;
  return new THREE.Vector3(Math.sin(a) * rx, y, z > 0 ? z * (L.flatFace ? 0.85 : 0.93) : z);
}

function headRings(L) {
  const wide = (L.round ? 1.08 : 1) * (L.longHair ? 1.05 : 1);
  const wedge = L.wedge || 0;
  const jaw = (y) => (y < 0 ? 1 - wedge * 0.3 : 1);
  // fluffy cheeks: [how far the tufts stick out, how far they hang down]
  const fluff = L.cheekFluff === 'big' ? [0.32, 0.15] : L.cheekFluff ? [0.14, 0.06] : null;
  const rings = [
    [0.6, 0, 0, 0],
    [0.58, 0.14, 0.13, 0],
    [0.5, 0.39, 0.37, 0],
    [0.37, 0.51, 0.48, 0],
    [0.02, 0.58, 0.56, 0],
    ...(fluff ? [[-0.1, 0.55, 0.53, 0, fluff[0], fluff[1]]] : []),
    [-0.23, 0.42, 0.41, 0],
    [-0.33, 0.16, 0.16, 0],
    [-0.34, 0, 0, 0],
  ].map(([y, rx, rz, off, jag, drop]) => {
    // puffy (Persian): full, chubby cheeks and a soft round chin instead of a tapering jaw
    const puff = L.puffy && y < 0.1 ? 1 + (0.1 - y) * 0.9 : 1;
    return [y, rx * wide * jaw(y) * puff, rz * puff, off, jag, drop];
  });
  return rings;
}

function headGeometry(L) {
  const tris = ringMesh(headRings(L), 12, new THREE.Vector3(0, 0.1, 0));
  const flat = L.flatFace ? 0.85 : 0.93;
  for (const t of tris) for (const v of t) if (v.z > 0) v.z *= flat;     // flatter face

  // front triangles first, back second; planar UVs (seen from the front) for both
  const front = tris.filter((t) => (t[0].z + t[1].z + t[2].z) / 3 > -0.03);
  const back = tris.filter((t) => (t[0].z + t[1].z + t[2].z) / 3 <= -0.03);
  const pos = [], uv = [];
  for (const t of [...front, ...back]) {
    for (const v of t) {
      pos.push(v.x, v.y, v.z);
      // FACE_SCALE > 1 draws the face bigger; FACE_RAISE moves it up the head
      uv.push(0.5 + v.x / (2 * SPAN * FACE_SCALE), 0.5 + (v.y - FACE_RAISE) / (2 * SPAN * FACE_SCALE));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  // smooth shading: each corner's normal is the average of every face that touches that point,
  // so the low-poly head lights up as one rounded shape
  const acc = new Map();
  const keyOf = (v) => v.x.toFixed(4) + ',' + v.y.toFixed(4) + ',' + v.z.toFixed(4);
  for (const t of [...front, ...back]) {
    const n = new THREE.Vector3().subVectors(t[1], t[0]).cross(new THREE.Vector3().subVectors(t[2], t[0]));
    for (const v of t) { const k = keyOf(v); acc.set(k, (acc.get(k) || new THREE.Vector3()).add(n)); }
  }
  const nrm = [];
  for (const t of [...front, ...back]) for (const v of t) { const n = acc.get(keyOf(v)).clone().normalize(); nrm.push(n.x, n.y, n.z); }
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.addGroup(0, front.length * 3, 0);
  g.addGroup(front.length * 3, back.length * 3, 1);
  return g;
}

// A pointed ear whose base corners lie on (just under) the head's surface, so it grows out of the head
// and can never float beside it. Returns the ear's base centre, its tip direction and the pieces.
function pointedEar(L, s, scale, tilt, dy) {
  const P = (y, a, inset) => { const v = headPoint(L, y, a, inset); v.x *= s; return v; };
  const I = P(0.565 + dy * 0.3, 1.25, 0.9);     // inner corner, up on top of the head
  const O = P(0.36 + dy, 1.5, 0.94);            // outer corner, down the side of the head
  const F = P(0.47 + dy * 0.6, 1.08, 0.9);      // front of the base
  const B = P(0.47 + dy * 0.6, 1.98, 0.9);      // back of the base
  const C = I.clone().add(O).multiplyScalar(0.5);
  const dir = new THREE.Vector3(Math.sin(tilt) * s, Math.cos(tilt), -0.08).normalize();
  const T = C.clone().addScaledVector(dir, 0.4 * scale);
  const E = new THREE.Vector3().add(I).add(O).add(F).add(B).add(T).multiplyScalar(0.2);
  const tri = (a, b, c) => {
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
    const out = a.clone().add(b).add(c).multiplyScalar(1 / 3).sub(E);
    return n.dot(out) < 0 ? [a, c, b] : [a, b, c];
  };
  const build = (tris) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flatMap((t) => t.flatMap((v) => [v.x - C.x, v.y - C.y, v.z - C.z])), 3));
    g.computeVertexNormals();
    return g;
  };
  let shell;
  const bend = L.earFold ? 1 : L.earCurl ? -1 : 0;
  let tipC = T;
  if (bend) {
    // Scottish Fold: the top of the ear folds forward and down. American Curl: it curls back in an arc.
    // The ear rises straight for a bit, then bends a little more at each of its rings.
    const N = 5;
    const total = (L.earFold ? 2.7 : -2.2) * s;
    const straight = L.earFold ? 0.12 : 0.25;
    const axis = new THREE.Vector3().subVectors(O, I).normalize();
    const baseC = I.clone().add(F).add(O).add(B).multiplyScalar(0.25);
    const offs = [I, F, O, B].map((v) => v.clone().sub(baseC));
    const len = 0.4 * scale * (L.earFold ? 1 : 1.2);
    const rings = [[I, F, O, B]];
    let c = baseC.clone();
    for (let i = 1; i <= N; i++) {
      const t = i / N;
      const ang = total * Math.max(0, (t - straight) / (1 - straight));
      c = c.clone().addScaledVector(dir.clone().applyAxisAngle(axis, ang), len / N);
      if (i < N) rings.push(offs.map((o) => c.clone().add(o.clone().applyAxisAngle(axis, ang).multiplyScalar(1 - t * 0.92))));
      if (i === 2) tipC = c.clone();
    }
    const front = [], back = [];
    for (let r = 0; r < rings.length; r++) {
      const a = rings[r], b = rings[r + 1];
      for (let k = 0; k < 4; k++) {
        const list = k < 2 ? front : back;           // sides I-F and F-O face forwards
        const k2 = (k + 1) % 4;
        if (b) list.push(tri(a[k], a[k2], b[k2]), tri(a[k], b[k2], b[k]));
        else list.push(tri(a[k], a[k2], c));
      }
    }
    shell = build([...front, ...back]);
    shell.addGroup(0, front.length * 3, 0);
    shell.addGroup(front.length * 3, back.length * 3, 1);
  } else if (L.tufts) {
    // tufted ears: the ear narrows near the top and carries on into a thin point of fur, all one piece
    const k = 0.78;
    const [Ir, Fr, Or, Br] = [I, F, O, B].map((v) => v.clone().lerp(T, k));
    const T2 = T.clone().addScaledVector(dir, L.tuftLen || 0.14);
    const quad = (a, b, br, ar) => [tri(a, b, br), tri(a, br, ar)];
    shell = build([
      ...quad(I, F, Fr, Ir), ...quad(F, O, Or, Fr),                              // front
      ...quad(O, B, Br, Or), ...quad(B, I, Ir, Br),                              // back
      tri(Ir, Fr, T2), tri(Fr, Or, T2), tri(Or, Br, T2), tri(Br, Ir, T2),         // the tuft
    ]);
    shell.addGroup(0, 12, 0);
    shell.addGroup(12, 12, 1);
    shell.addGroup(24, 12, 2);
  } else {
    shell = build([tri(I, F, T), tri(F, O, T), tri(O, B, T), tri(B, I, T)]);
    shell.addGroup(0, 6, 0);    // front
    shell.addGroup(6, 6, 1);    // back
  }
  // the pink inside: a diamond on the two front faces, lifted just off them
  const L2 = (a, b, t) => a.clone().lerp(b, t);
  const q = L2(L2(I, tipC, 0.22), F, 0.25), q2 = L2(L2(O, tipC, 0.22), F, 0.25);
  const r1 = L2(F, tipC, 0.14), r2 = L2(F, tipC, bend ? 0.9 : 0.72);
  const nF = new THREE.Vector3().subVectors(F, E).normalize().multiplyScalar(0.012);
  const pink = bend ? [] : [tri(q, r1, r2), tri(r1, q2, r2)].map((t) => t.map((v) => v.clone().add(nF)));
  return { C, T, dir, shell, inner: build(pink) };
}

function earGeometry(round) {
  if (!round) {
    // broad, flat pyramid: wide base along the top of the head, tall tip, thin front to back
    const I = [-0.2, 0.06, 0], F = [0, 0, 0.085], O = [0.2, -0.04, 0], B = [0, 0, -0.1], Tp = [0.03, 0.47, -0.02];
    const pos = [...I, ...F, ...Tp, ...F, ...O, ...Tp, ...O, ...B, ...Tp, ...B, ...I, ...Tp, ...I, ...O, ...F, ...I, ...B, ...O];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return g;
  }
  // broad base, rounded tip
  const sh = new THREE.Shape();
  sh.moveTo(-0.19, 0);
  sh.lineTo(-0.07, 0.23);
  sh.quadraticCurveTo(0, 0.33, 0.07, 0.23);
  sh.lineTo(0.19, 0);
  sh.lineTo(-0.19, 0);
  const g = new THREE.ExtrudeGeometry(sh, {
    depth: 0.1, curveSegments: 3, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.025, bevelSegments: 1,
  });
  g.translate(0, 0, -0.05);
  return g;
}

// ---------- the cat ----------

export function buildCat(look, seed = 'cat') {
  const L = {
    fur: '#d9a066', accent: '#f0a8b0', eyes: '#6b4a2a', nose: '#e58a96',
    pattern: 'solid', earScale: 1, size: 1, ...look,
  };
  L.pattern = L.pattern || 'solid';          // a colour can switch a pattern off with null
  L.mark = L.mark || mix(L.fur, '#000000', 0.4);
  const rand = rng(seed);
  const trash = [];
  const keep = (x) => (trash.push(x), x);
  // every cat material glows with a bit of its own colour, so facets show but never go muddy
  const M = (o) => {
    const m = keep(mat({ flatShading: false, ...o }));    // smooth shading, like DS-era models
    m.emissive.copy(m.color).multiplyScalar(0.28);
    if (m.map) { m.emissive.setScalar(0.28); m.emissiveMap = m.map; }
    return m;
  };

  const points = L.pattern === 'points';
  const furM = M({ color: L.fur });
  const pointM = M({ color: L.mark });                       // colourpoints: ears, legs, tail
  const markM = M({ color: L.mark });
  const innerM = M({ color: L.accent });
  const limbM = M({ map: keep(limbTexture(L, seed + 'l')) });
  const bodyM = M({ map: keep(bodyTexture(L, seed + 'b')) });
  const limbMat = points ? pointM : limbM;
  const pawM = L.mittens ? M({ color: L.mittens }) : points ? pointM : furM;

  const root = new THREE.Group();   // scaled by the scene (pop-in, size)
  const cat = new THREE.Group();    // moved for hops
  root.add(cat);

  // ---- torso: a small tapered "dress", narrow at the shoulders, raised up on its legs ----
  const build = (L.slim ? 0.86 : L.stocky ? 1.14 : 1) * (L.longHair ? 1.08 : 1);
  const prof = [[0, 0.27], [0.24, 0.27], [0.22, 0.33], [0.17, 0.47], [0.12, 0.6], [0.09, 0.65], [0, 0.66]]
    .map(([r, y]) => new THREE.Vector2(r * build, y));
  const body = new THREE.Mesh(keep(new THREE.LatheGeometry(prof, 8, Math.PI)), bodyM);
  body.scale.z = 0.88;
  cat.add(body);

  if (L.longHair) {
    // a fluffy bib round the neck, its hem cut into points
    const bibTris = ringMesh([[0.68, 0.09, 0.08, 0], [0.6, 0.19, 0.17, 0], [0.47, 0.21 * build, 0.2, 0, 0.07, 0.05]], 12,
      new THREE.Vector3(0, 0.6, 0));
    const bib = new THREE.BufferGeometry();
    bib.setAttribute('position', new THREE.Float32BufferAttribute(bibTris.flatMap((t) => t.flatMap((v) => [v.x, v.y, v.z])), 3));
    bib.computeVertexNormals();
    const bibM = L.ruff ? M({ color: L.ruff }) : M({ color: L.fur });
    bibM.side = THREE.DoubleSide;
    bibM.flatShading = true;
    cat.add(new THREE.Mesh(keep(bib), bibM));
  }

  // ---- legs: two short straight columns under the hem, with a paw at the bottom ----
  const legGeo = keep(new THREE.CapsuleGeometry(0.052, 0.2, 3, 8));
  const footGeo = keep(new THREE.SphereGeometry(0.058, 8, 6));
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(legGeo, limbMat);
    leg.position.set(0.075 * s * build, 0.15, 0);
    cat.add(leg);
    const foot = new THREE.Mesh(footGeo, pawM);
    foot.position.set(0.075 * s * build, 0.035, 0.02);
    foot.scale.set(1, 0.7, 1.2);
    cat.add(foot);
  }

  // ---- arms: short, thick, rounded stubs sticking out of the shoulders, drooping slightly ----
  const armGeo = keep(new THREE.CapsuleGeometry(0.042, 0.15, 3, 8));
  armGeo.translate(0, -0.11, 0);
  const pawGeo = keep(new THREE.SphereGeometry(0.047, 8, 6));   // round hand at the end
  const ARM_OUT = 1.42;
  const arms = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(0.07 * s * build, 0.585, 0);
    pivot.rotation.set(-0.1, 0, ARM_OUT * s);
    pivot.add(new THREE.Mesh(armGeo, limbMat));
    const paw = new THREE.Mesh(pawGeo, pawM);
    paw.position.y = -0.2;
    pivot.add(paw);
    cat.add(pivot);
    arms.push(pivot);
  }

  // ---- tail: a short, nearly straight faceted stick out the back at hip height ----
  const n = L.noTail || L.bobTail ? 0 : L.shortTail ? 2 : L.longTail ? 6 : 4;
  const tr = 0.045 * (L.tailThick || (L.longHair ? 1.35 : 1));
  const segGeo = keep(new THREE.CylinderGeometry(tr * 0.92, tr, 0.12, 6));
  segGeo.translate(0, 0.06, 0);
  const jointGeo = keep(new THREE.SphereGeometry(tr * 0.95, 6, 3));
  const ringM = markM;
  const tailBaseM = L.tailColor ? M({ color: L.tailColor }) : points ? pointM : L.pattern === 'spots' ? limbM : furM;
  const tail = [];
  let parent = new THREE.Group();
  parent.position.set(0, 0.38, -0.14);
  parent.rotation.x = -1.42;
  cat.add(parent);
  for (let i = 0; i < n; i++) {
    const seg = new THREE.Group();
    if (i) { seg.position.y = 0.115; seg.rotation.x = L.shortTail ? 0.2 : 0.04; }
    // rings: striped cats all the way along; ringTail (cheetah) only near the end
    const ringed = !points && (striped(L) || L.ringTail || L.legRings)
      && i % 2 === 1 && (!L.ringTail || i >= n - 4);
    const segM = ringed ? ringM : tailBaseM;
    const puff = L.plume ? 1 + i * 0.16 : 1;          // plumed tails get bushier towards the tip
    const segMesh = new THREE.Mesh(segGeo, segM);
    segMesh.scale.set(puff, 1, puff);
    seg.add(segMesh);
    if (i) seg.add(new THREE.Mesh(jointGeo, segM)).children.at(-1).scale.setScalar(puff);
    parent.add(seg);
    parent = seg;
    tail.push(seg);
  }
  const tipColor = L.tailTuft ? (L.mane || L.mark) : L.tailTip;
  const tipBall = new THREE.Mesh(
    keep(new THREE.ConeGeometry(L.tailTuft ? 0.08 : tr * 0.95, L.tailTuft ? 0.16 : 0.1, 6)),
    tipColor ? M({ color: tipColor }) : tailBaseM,
  );
  tipBall.position.y = 0.16;
  if (L.plume) tipBall.scale.set(1 + n * 0.16, 1.3, 1 + n * 0.16);
  if (n) parent.add(tipBall);
  if (L.bobTail) {
    // a short pom-pom of a tail (Japanese / American Bobtail, Toybob)
    const pom = new THREE.Mesh(keep(new THREE.IcosahedronGeometry(0.085, 1)), L.tailColor ? tailBaseM : points ? pointM : furM);
    pom.position.set(0, 0.37, -(0.19 * build + 0.07));
    pom.scale.set(1, 0.9, 0.85);
    cat.add(pom);
  }

  // ---- head ----
  const HEAD_Y = 0.98;                 // the chin sits right on top of the torso
  const head = new THREE.Group();
  head.position.set(0, HEAD_Y, 0);
  cat.add(head);
  const faceOpen = keep(faceTexture(L, seed + 'h', 'open'));
  const faceBlink = keep(faceTexture(L, seed + 'h', 'blink'));
  const faceHappy = keep(faceTexture(L, seed + 'h', 'happy'));
  const faceM = M({ map: faceOpen });
  const backM = M({ map: keep(headBackTexture(L, seed + 'k')) });
  head.add(new THREE.Mesh(keep(headGeometry(L)), [faceM, backM]));

  // lion: a shaggy mane of faceted spikes in two layers, with a disc behind to close it up
  if (L.mane) {
    const maneM = M({ color: L.mane });
    const maneDark = M({ color: mix(L.mane, '#000000', 0.22) });
    const spikeGeo = keep(new THREE.ConeGeometry(0.15, 0.36, 4));
    const layers = [[14, 0.5, -0.1, 1, maneM, 0], [14, 0.6, -0.18, 1.15, maneDark, Math.PI / 14]];
    for (const [count, radius, z, sc, m, off] of layers) {
      for (let i = 0; i < count; i++) {
        const a = off + (i / count) * Math.PI * 2;
        const sp = new THREE.Mesh(spikeGeo, m);
        sp.position.set(Math.cos(a) * radius * 1.05, -0.04 + Math.sin(a) * radius * 0.92, z);
        sp.rotation.z = a - Math.PI / 2;
        sp.scale.setScalar(sc * (0.85 + rand() * 0.3));
        head.add(sp);
      }
    }
    const disc = new THREE.Mesh(keep(new THREE.CircleGeometry(0.62, 10)), maneDark);
    disc.position.set(0, -0.04, -0.2);
    disc.rotation.y = Math.PI;
    head.add(disc);
  }

  // ---- ears ----
  const roundEars = L.earShape === 'round';
  const earGeo = keep(earGeometry(roundEars));
  const [EAR_X, EAR_Y, EAR_TILT] = L.earSet || (roundEars ? [0.3, 0.5, 0.42] : [0.31, 0.45, 0.25]);
  const earOuterM = L.earBack ? M({ color: L.earBack }) : points ? pointM : furM;
  const tuftGeo = keep(new THREE.ConeGeometry(0.05, L.tuftLen || 0.14, 4));
  tuftGeo.translate(0, (L.tuftLen || 0.14) / 2, 0);
  const tuftM = M({ color: L.tuftColor || '#16100c' });
  const ears = [];
  if (!roundEars) {
    // a curled ear shows its pink inside from the front
    const earFrontM = M({ color: L.earCurl ? mix(L.fur, L.accent, 0.5) : points ? L.mark : L.earColor || L.fur, flatShading: true });
    const earBackM = L.earBack || L.earCurl ? M({ color: L.earBack || L.fur, flatShading: true }) : earFrontM;
    if (L.earFold || L.earCurl) earFrontM.side = earBackM.side = THREE.DoubleSide;   // the bent flap shows both sides
    const pinkM = M({ color: L.accent, flatShading: true });
    for (const s of [-1, 1]) {
      const e = pointedEar(L, s, L.earScale, EAR_TILT, EAR_Y - 0.45);
      const ear = new THREE.Group();
      ear.position.copy(e.C);
      ear.add(new THREE.Mesh(keep(e.shell), [earFrontM, earBackM, M({ color: L.tuftColor || '#16100c', flatShading: true })]));
      ear.add(new THREE.Mesh(keep(e.inner), pinkM));
      head.add(ear);
      ears.push(ear);
    }
  }
  for (const s of roundEars ? [-1, 1] : []) {
    const ear = new THREE.Group();
    ear.position.set(EAR_X * s, EAR_Y, roundEars ? -0.04 : -0.06);
    ear.rotation.set(-0.08, 0, -EAR_TILT * s);
    ear.scale.set(L.earScale, L.earScale, roundEars ? L.earScale * 0.5 : 1);
    ear.add(new THREE.Mesh(earGeo, earOuterM));
    if (!roundEars) earOuterM.flatShading = innerM.flatShading = true;
    const inner = new THREE.Mesh(earGeo, innerM);
    if (roundEars) {
      inner.scale.set(0.55, 0.62, 0.5);
      inner.position.set(0, 0.04, 0.06);
    } else {
      inner.scale.set(0.52, 0.66, 0.6);
      inner.position.set(0.005, 0.07, 0.035);
    }
    ear.add(inner);
    if (L.earSpot) {
      // tiger: a white spot on the back of each ear
      const spotMesh = new THREE.Mesh(keep(new THREE.CircleGeometry(0.06, 6)), M({ color: L.earSpot }));
      spotMesh.position.set(0, 0.11, roundEars ? -0.085 : -0.06);
      spotMesh.rotation.y = Math.PI;
      ear.add(spotMesh);
    }
    if (L.tufts) {
      const tuft = new THREE.Mesh(tuftGeo, tuftM);
      tuft.position.y = roundEars ? 0.3 : 0.31;
      tuft.scale.set(1 / L.earScale, 1 / L.earScale, 2 / L.earScale);
      ear.add(tuft);
    }
    head.add(ear);
    ears.push(ear);
  }

  // ---- animation ----
  let blinkIn = 2 + rand() * 3, blinkHold = 0, hopT = -1, twitchIn = 3, twitch = 0, lookUp = 0;

  function update(t, dt) {
    body.scale.y = 1 + Math.sin(t * 2.2) * 0.02;
    head.rotation.z = Math.sin(t * 0.9) * 0.08;
    head.rotation.x = Math.sin(t * 0.7) * 0.04 - lookUp;     // negative tips the face up
    head.position.y = HEAD_Y + Math.abs(Math.sin(t * 1.6)) * 0.02;
    tail.forEach((s, i) => { s.rotation.z = Math.sin(t * 1.7 - i * 0.55) * 0.12; });
    arms.forEach((a, i) => { a.rotation.x = -0.1 + Math.sin(t * 1.6 + i * Math.PI) * 0.06; });

    twitchIn -= dt;
    if (twitchIn < 0) { twitchIn = 2 + rand() * 4; twitch = 0.25; }
    twitch = Math.max(0, twitch - dt);
    ears[0].rotation.z = (roundEars ? EAR_TILT : 0) + Math.sin(twitch * 40) * twitch * 0.6;

    blinkIn -= dt;
    if (blinkIn < 0) { blinkHold = 0.14; blinkIn = 2 + rand() * 4; }
    blinkHold -= dt;
    faceM.map = faceM.emissiveMap = hopT >= 0 ? faceHappy : blinkHold > 0 ? faceBlink : faceOpen;

    if (hopT >= 0) {
      hopT += dt / 0.7;
      const p = Math.min(hopT, 1);
      cat.position.y = Math.sin(p * Math.PI) * 0.45;
      const sq = 1 + Math.sin(p * Math.PI * 2) * 0.08;
      cat.scale.set(1 / sq, sq, 1 / sq);
      arms.forEach((a) => { a.rotation.z = Math.sign(a.position.x) * (ARM_OUT + Math.sin(p * Math.PI) * 0.9); });
      if (hopT >= 1) {
        hopT = -1;
        cat.position.y = 0;
        cat.scale.set(1, 1, 1);
        arms.forEach((a) => { a.rotation.z = Math.sign(a.position.x) * ARM_OUT; });
      }
    }
  }

  return {
    group: root,
    size: L.size,
    update,
    hop() { if (hopT < 0) hopT = 0; },
    setLook(v) { lookUp = v; },
    dispose() { trash.forEach((x) => x.dispose()); },
  };
}
