// The 3D world: a tiny planet in space with every cat standing where its breed comes from.
// Drag spins the planet; clicking a cat flies the camera down to it. Everything is drawn into a
// small render target, then colour-quantised with ordered dithering and scaled up with hard pixels.
import * as THREE from 'three';
import { snap } from './ps1.js';
import { buildCat } from './cat.js';
import { buildPlanet, dirFromLatLon } from './planet.js';
import { buildSpace } from './space.js';
import { spreadOut } from './geo.js';

const POST_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const POST_FRAG = /* glsl */ `
uniform sampler2D tDiffuse;
varying vec2 vUv;
float bayer(vec2 p) {
  int i = int(mod(p.x, 4.0)) + int(mod(p.y, 4.0)) * 4;
  float m[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
  return m[i] / 16.0;
}
void main() {
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  c = pow(max(c, vec3(0.0)), vec3(1.0 / 2.2));      // linear -> roughly sRGB
  const float levels = 40.0;                          // fewer = crunchier colours
  c += (bayer(gl_FragCoord.xy) - 0.5) / levels;
  c = floor(c * levels + 0.5) / levels;
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

const R = 5;                 // planet radius
const CAT_SCALE = 0.115;     // small enough that Britain's nine breeds all fit on Britain
const SPACING = 1.7;         // degrees kept between neighbouring cats
const FOCUS_ELEV = 78 * Math.PI / 180;   // where a focused cat ends up: near the top, leaning towards you
const TILT_LIMIT = 1.1;      // how far the poles can be tipped towards you while spinning
const D2R = Math.PI / 180;

const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Builds in steps, pausing between them so the loading screen can show how far it has got.
const breathe = () => new Promise((done) => { requestAnimationFrame(() => setTimeout(done)); setTimeout(done, 100); });

export async function createWorld(canvas, cats, { onPick, onBack, labels, onProgress = () => {}, onReady = () => {} }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
  renderer.setPixelRatio(1);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#050505');
  const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 1000);
  scene.add(camera);

  const space = buildSpace(scene);
  const sunLight = new THREE.DirectionalLight('#fff1d8', 2.4);
  sunLight.position.copy(space.update(0));
  scene.add(sunLight);
  scene.add(new THREE.AmbientLight('#8a96d0', 0.7));
  const fill = new THREE.DirectionalLight('#ffe8cc', 0.7);   // moves with the camera so faces stay readable
  fill.position.set(0.3, 0.4, 1);
  camera.add(fill);

  // ---- the planet, spun by `spin` (round its own axis) and `tilt` (poles towards / away from you) ----
  const planet = new THREE.Group();
  scene.add(planet);
  // where each cat stands: its breed's home, nudged apart from neighbours (but never off its landmass)
  const spots = spreadOut(cats.map((c) => c.place), SPACING);
  const homes = spots.map(([lat, lon]) => dirFromLatLon(lat, lon));
  onProgress(48, 72);
  await breathe();
  const ground = buildPlanet(homes);
  ground.group.scale.setScalar(R);
  planet.add(ground.group);

  // ---- the cats, standing on their home spots, facing south ----
  const up = new THREE.Vector3(0, 1, 0);
  onProgress(72, 76);
  await breathe();
  const placeCat = (c, i) => {
    const n = homes[i];
    const r = ground.groundAt(n) * R;
    const north = up.clone().addScaledVector(n, -n.dot(up)).normalize();
    const front = north.clone().negate();
    const right = new THREE.Vector3().crossVectors(n, front);
    const holder = new THREE.Group();
    holder.position.copy(n).multiplyScalar(r);
    holder.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, n, front));
    const model = buildCat(c.look, c.id);
    model.group.scale.setScalar(CAT_SCALE * model.size);
    holder.add(model.group);
    planet.add(holder);
    const label = document.createElement('button');
    label.className = 'cat-label';
    label.textContent = c.name;
    label.addEventListener('click', () => onPick(c.id));
    labels.append(label);
    return { id: c.id, lat: spots[i][0], lon: spots[i][1], r, holder, model, label, offset: i * 1.37 };
  };
  const placed = [];
  for (const [i, c] of cats.entries()) {
    placed.push(placeCat(c, i));
    if (i % 6 === 5 || i === cats.length - 1) {
      onProgress(72 + (22 * (i + 1)) / cats.length, 76 + (22 * (i + 1)) / cats.length);
      await breathe();
    }
  }

  // ---- camera state ----
  const DIST = [5.8, 21];                                  // planet view zoom range
  let spin = -15 * D2R, tilt = 0.55, dist = 16;         // planet view: the whole planet, with a little room round it
  const NEAR = CAT_SCALE * 5;                            // default close-up distance
  let fYaw = 0, fPitch = 0.28, fDist = NEAR;            // close-up view round a cat
  let focused = null;
  let blend = 0;            // 0 = planet view, 1 = close-up
  let tween = null;         // { from: {spin, tilt, blend}, to: {...}, t, dur, glide? }
  let idle = 99;            // seconds since you last dragged or zoomed (starts "long ago": spin right away)
  const SPIN_SPEED = 0.09;  // radians a second: one turn a little over a minute
  let autoSpeed = SPIN_SPEED;

  // planet view: from far away it looks at the planet's centre; zoomed in close, it tips towards the
  // horizon (looking north, so the cats, who face south, face you) and you see them standing
  function planetPose() {
    const alt = dist - R;
    const far = THREE.MathUtils.clamp((alt - 0.8) / 6.5, 0, 1);
    const p = 1.15 * Math.pow(1 - far, 1.3);
    return {
      pos: new THREE.Vector3(0, -Math.sin(p) * alt, R + Math.cos(p) * alt),
      look: new THREE.Vector3(0, 0, R * (1 - far)),
    };
  }
  // close-up camera round a cat standing at radius r (a glide between two cats blends both cats' values)
  function focusPose() {
    const g = tween && tween.glide ? ease(tween.t) : 1;
    const r = tween && tween.glide ? THREE.MathUtils.lerp(tween.fromCat.r, focused.r, g) : focused.r;
    const size = tween && tween.glide ? THREE.MathUtils.lerp(tween.fromCat.model.size, focused.model.size, g) : focused.model.size;
    const n = new THREE.Vector3(0, Math.sin(FOCUS_ELEV), Math.cos(FOCUS_ELEV));
    const p = n.clone().multiplyScalar(r);
    const front = new THREE.Vector3(0, -Math.cos(FOCUS_ELEV), Math.sin(FOCUS_ELEV)).applyAxisAngle(n, fYaw);
    const look = p.clone().addScaledVector(n, CAT_SCALE * 0.87 * size);
    const pos = look.clone().addScaledVector(n, Math.sin(fPitch) * fDist).addScaledVector(front, Math.cos(fPitch) * fDist);
    return { pos, look };
  }
  // between the two views the camera swings round the planet, a little above the ground: a straight line
  // from up close would go through it
  const axis = new THREE.Vector3();
  function arc(from, to, k) {
    const height = THREE.MathUtils.lerp(from.length(), to.length(), k) + Math.sin(Math.PI * k) * 0.6;
    axis.crossVectors(from, to).normalize();
    camera.position.copy(from).normalize().applyAxisAngle(axis, from.angleTo(to) * k).multiplyScalar(height);
  }
  const focusSpinTilt = (c) => ({ spin: wrap(-c.lon * D2R), tilt: c.lat * D2R - FOCUS_ELEV });

  function focus(id) {
    const c = placed.find((x) => x.id === id);
    if (!c) return;
    if (c === focused && !(tween && tween.release)) return;
    if (focused && blend > 0.5 && !(tween && tween.release)) {
      // already looking at a cat: glide straight over the planet to the next one, rising a little on long trips
      const far = homes[placed.indexOf(focused)].angleTo(homes[placed.indexOf(c)]) / Math.PI;   // 0..1
      tween = {
        glide: true, fromCat: focused, far, t: 0, dur: 1.3 + far * 2.2,
        from: { spin, tilt, blend: 1, fYaw, fPitch, fDist }, to: { ...focusSpinTilt(c), blend: 1 },
      };
    } else {
      tween = { from: { spin, tilt, blend }, to: { ...focusSpinTilt(c), blend: 1 }, t: 0, dur: 1.5 };
      fYaw = 0; fPitch = 0.28; fDist = NEAR;
    }
    focused = c;
  }
  function unfocus() {
    if (!focused) return;
    // back to the planet with the cat in the middle: where the view, at this zoom, meets the height it stands at
    const { pos, look } = planetPose();
    const at = new THREE.Ray(pos, look.sub(pos).normalize()).intersectSphere(new THREE.Sphere(new THREE.Vector3(), focused.r + CAT_SCALE), new THREE.Vector3());
    const below = at ? Math.atan2(at.y, at.z) : 0;
    const home = { spin: wrap(-focused.lon * D2R), tilt: THREE.MathUtils.clamp(focused.lat * D2R - below, -TILT_LIMIT, TILT_LIMIT) };
    tween = { from: { spin, tilt, blend }, to: { ...home, blend: 0 }, t: 0, dur: 1.5, release: true };
  }

  // ---- input: drag to spin (or to look round the focused cat), wheel / pinch to zoom, click to pick ----
  const pointers = new Map();
  let downAt = null, moved = 0, pinch = 0;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.size === 1) { downAt = [e.clientX, e.clientY]; moved = 0; }
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); }
  });
  canvas.addEventListener('pointermove', (e) => {
    const last = pointers.get(e.pointerId);
    if (!last) return;
    const dx = e.clientX - last[0], dy = e.clientY - last[1];
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) zoom((pinch - d) * 3);
      pinch = d;
      moved = 99;
      return;
    }
    moved += Math.abs(dx) + Math.abs(dy);
    idle = 0;
    if (tween) return;
    const k = 4 / canvas.clientHeight;
    if (focused) {
      fYaw -= dx * k;
      fPitch = THREE.MathUtils.clamp(fPitch + dy * k * 0.6, 0.05, 1.2);
    } else {
      const slow = (dist - R * 0.9) / 8;          // drag the ground about as fast as the pointer moves
      spin += dx * k * slow;
      tilt = THREE.MathUtils.clamp(tilt + dy * k * slow, -TILT_LIMIT, TILT_LIMIT);
    }
  });
  const release = (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = 0;
    if (pointers.size === 0 && downAt && moved < 6 && e.button === 0) pick(e);   // not on a right click
    if (pointers.size === 0) downAt = null;
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', (e) => { pointers.delete(e.pointerId); downAt = null; });
  function zoom(delta) {
    idle = 0;
    if (focused) fDist = THREE.MathUtils.clamp(fDist * Math.exp(delta * 0.0012), NEAR * 0.5, NEAR * 2);
    else dist = R + THREE.MathUtils.clamp((dist - R) * Math.exp(delta * 0.0015), DIST[0] - R, DIST[1] - R);
  }
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom(e.deltaY); }, { passive: false });

  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function pick(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(placed.map((c) => c.holder), true)[0];
    const c = hit && placed.find((x) => { let o = hit.object; while (o && o !== x.holder) o = o.parent; return o === x.holder; });
    if (!c) {
      if (focused && !tween) onBack();          // clicking anywhere but a cat goes back to the planet
      return;
    }
    if (c === focused && blend > 0.99) c.model.hop();
    else onPick(c.id);
  }

  // ---- render target + post effect ----
  const target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
  });
  const postScene = new THREE.Scene();
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: target.texture } }, vertexShader: POST_VERT, fragmentShader: POST_FRAG,
    depthTest: false, depthWrite: false,
  }));
  quad.frustumCulled = false;
  postScene.add(quad);

  function resize() {
    const w = canvas.clientWidth || innerWidth;
    const h = canvas.clientHeight || innerHeight;
    const px = Math.max(2, Math.round(w / 720));   // ~720 render pixels across
    const lw = Math.max(1, Math.floor(w / px));
    const lh = Math.max(1, Math.floor(h / px));
    renderer.setSize(lw, lh, false);
    target.setSize(lw, lh);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    snap.value.set(lw / 2, lh / 2);
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  // ---- frame loop ----
  let ready = onReady;
  const clock = new THREE.Clock();
  const tmp = new THREE.Vector3(), toCam = new THREE.Vector3(), n = new THREE.Vector3(), look = new THREE.Vector3();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    idle += dt;

    if (tween) {
      tween.t = Math.min(1, tween.t + dt / tween.dur);
      const e = ease(tween.t);
      spin = tween.from.spin + wrap(tween.to.spin - tween.from.spin) * e;
      tilt = THREE.MathUtils.lerp(tween.from.tilt, tween.to.tilt, e);
      blend = THREE.MathUtils.lerp(tween.from.blend, tween.to.blend, e);
      if (tween.glide) {
        // swing the camera back round to the front of the new cat and lift a little mid-trip
        fYaw = tween.from.fYaw * (1 - e);
        fPitch = THREE.MathUtils.lerp(tween.from.fPitch, 0.28, e);
        fDist = THREE.MathUtils.lerp(tween.from.fDist, NEAR, e) * (1 + Math.sin(Math.PI * e) * Math.sqrt(tween.far) * 5);
      }
      if (tween.t >= 1) {
        if (tween.release) focused = null;
        tween = null;
      }
    }
    // the planet turns by itself; it stops while you drag and eases back in two seconds after you let go
    const wantSpin = !focused && !tween && pointers.size === 0 && idle > 2 ? SPIN_SPEED : 0;
    autoSpeed += (wantSpin - autoSpeed) * Math.min(1, dt * 2);
    if (!tween) spin += autoSpeed * dt;
    planet.rotation.set(tilt, spin, 0);

    const a = planetPose();
    if (focused && blend > 0) {
      const f = focusPose();
      arc(a.pos, f.pos, blend);
      tmp.lerpVectors(a.look, f.look, blend);
    } else {
      camera.position.copy(a.pos);
      tmp.copy(a.look);
    }
    camera.lookAt(tmp);
    camera.updateMatrixWorld();

    ground.update(dt);
    sunLight.position.copy(space.update(t));
    // in a close-up, neighbours stay in the background but any that would block the view are hidden
    const focusD = focused ? focused.holder.getWorldPosition(tmp).distanceTo(camera.position) : 0;
    // from the planet view, cats round the far side are skipped (not drawn, not animated)
    for (const c of placed) {
      c.holder.getWorldPosition(tmp);
      if (blend < 0.5) {
        n.copy(tmp).normalize();
        c.holder.visible = toCam.subVectors(camera.position, tmp).normalize().dot(n) > -0.2;
      } else c.holder.visible = c === focused || tmp.distanceTo(camera.position) > focusD + CAT_SCALE;
      if (!c.holder.visible) continue;
      c.model.update(t + c.offset, dt);
      // every cat turns to face you and lifts its head when you look down on it (the cat you're
      // visiting in a close-up stays put, so you can walk round it)
      const v = c.holder.worldToLocal(look.copy(camera.position));
      const still = c === focused && blend > 0.5;
      const yaw = still ? 0 : Math.atan2(v.x, v.z);
      const up = still ? 0 : THREE.MathUtils.clamp(Math.atan2(v.y - CAT_SCALE, Math.hypot(v.x, v.z)) * 0.5, 0, 0.4);
      c.yaw = (c.yaw || 0) + wrap(yaw - (c.yaw || 0)) * Math.min(1, dt * 4);
      c.up = (c.up || 0) + (up - (c.up || 0)) * Math.min(1, dt * 4);
      c.model.group.rotation.y = c.yaw;
      c.model.setLook(c.up);
    }
    for (const cloud of ground.clouds.children) {
      cloud.visible = blend < 0.5 || cloud.getWorldPosition(tmp).distanceTo(camera.position) > NEAR * 2.4;
    }

    // name tags over the cats you can see from the planet view. The cats facing you most squarely get
    // theirs first; a tag that would overlap one already placed is left out (zoom in to see it).
    const showTags = blend < 0.15;
    const rect = canvas.getBoundingClientRect();
    const tags = [];
    for (const c of placed) {
      c.holder.getWorldPosition(tmp);
      n.copy(tmp).normalize();
      toCam.subVectors(camera.position, tmp).normalize();
      const facing = n.dot(toCam);
      if (!showTags || facing < 0.35) { c.label.hidden = true; continue; }
      tmp.addScaledVector(n, 2.0 * CAT_SCALE * c.model.size).project(camera);
      tags.push({ c, facing, x: (tmp.x * 0.5 + 0.5) * rect.width, y: (-tmp.y * 0.5 + 0.5) * rect.height });
    }
    tags.sort((a, b) => b.facing - a.facing);
    const taken = [];
    for (const tag of tags) {
      const { label } = tag.c;
      label.hidden = false;
      if (!tag.c.w) { tag.c.w = label.offsetWidth; tag.c.h = label.offsetHeight; }   // measured once
      const w = tag.c.w, h = tag.c.h;
      const x0 = tag.x - w / 2, y0 = tag.y - h;
      if (taken.some((r) => x0 < r.x1 + 3 && x0 + w > r.x0 - 3 && y0 < r.y1 + 2 && y0 + h > r.y0 - 2)) { label.hidden = true; continue; }
      taken.push({ x0, x1: x0 + w, y0, y1: y0 + h });
      label.style.opacity = Math.min(1, (tag.facing - 0.35) * 5).toFixed(2);
      label.style.transform = `translate(${x0}px, ${y0}px)`;
    }

    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(postScene, postCam);
    if (ready) { ready(); ready = null; }      // the first frame is on screen
  });

  // ?debug in the URL lets screenshot scripts set the view directly
  if (new URLSearchParams(location.search).has('debug')) {
    window.__feline = {
      camera,
      view(s, ti, d) { spin = s; tilt = ti; dist = d; idle = -1e9; },
      orbit(yaw, pitch, d) { fYaw = yaw; fPitch = pitch; if (d) fDist = d; },
      get busy() { return !!tween; },
    };
  }

  // swap a cat's coat (a new colour picked on its card)
  function setLook(id, look) {
    const c = placed.find((x) => x.id === id);
    if (!c) return;
    c.holder.remove(c.model.group);
    c.model.dispose();
    c.model = buildCat(look, c.id);
    c.model.group.scale.setScalar(CAT_SCALE * c.model.size);
    c.model.group.rotation.y = c.yaw || 0;
    c.holder.add(c.model.group);
  }

  return {
    focus,
    unfocus,
    setLook,
    hop: () => focused && focused.model.hop(),
  };
}
