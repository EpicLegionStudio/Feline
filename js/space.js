// Outer space round the planet: stars, the sun and the moon.
import * as THREE from 'three';
import { mat, rng, canvasTex } from './ps1.js';

// Seen from the planet, its year is the sun going once round the sky, and the moon orbits the planet
// with one face always turned to it. Times are squeezed (a day ~70 s, a month 90 s, a year 10 min) and
// count the same way the planet spins: anticlockwise seen from the north.
export const SUN_DIR = new THREE.Vector3(0.42, 0.22, -0.88).normalize();   // where the sun starts
const YEAR = 600, MONTH = 90;
const MOON_R = 26;                                                          // further out than the camera ever goes
const MOON_AXIS = new THREE.Vector3(0.3, 1, 0.5).normalize();               // tipped so it passes over the planet
// the light comes from the sun's side but leans towards you, so the side you look at stays sunny
const FRONT = new THREE.Vector3(0.3, 0.32, 1.23);
const Y = new THREE.Vector3(0, 1, 0);

function glowTexture(color) {
  return canvasTex(64, 64, (g) => {
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, color);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
  });
}
const glow = (color, scale, opacity) => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(color), transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  s.scale.setScalar(scale);
  return s;
};

export function buildSpace(scene) {
  const rand = rng('feline-space');

  // stars: a big ball of points, a few of them tinted
  const n = 1600;
  const p = new Float32Array(n * 3), col = new Float32Array(n * 3);
  const v = new THREE.Vector3(), tint = new THREE.Color();
  for (let i = 0; i < n; i++) {
    v.set(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1).normalize().multiplyScalar(420);
    v.toArray(p, i * 3);
    tint.set(['#ffffff', '#ffffff', '#ffffff', '#ffeccc'][Math.floor(rand() * 5)]).multiplyScalar(0.45 + rand() * 0.55);
    tint.toArray(col, i * 3);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(p, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true })));

  // the sun: a bright faceted ball with a warm glow, in the direction the sunlight comes from
  const sun = new THREE.Group();
  sun.position.copy(SUN_DIR).multiplyScalar(260);
  sun.add(new THREE.Mesh(new THREE.IcosahedronGeometry(13, 1), new THREE.MeshBasicMaterial({ color: '#ffe08a' })));
  sun.add(glow('rgba(255,200,90,0.9)', 120, 0.8));
  scene.add(sun);

  // the moon: a small grey faceted ball with darker crater facets
  const moonGeo = new THREE.IcosahedronGeometry(1.7, 1);
  const mc = new Float32Array(moonGeo.attributes.position.count * 3);
  for (let i = 0; i < mc.length / 3; i += 3) {
    tint.set(rand() < 0.22 ? '#8f8b84' : '#d9d5cb').multiplyScalar(0.92 + rand() * 0.12);
    for (let k = 0; k < 3; k++) tint.toArray(mc, (i + k) * 3);
  }
  moonGeo.setAttribute('color', new THREE.BufferAttribute(mc, 3));
  const moon = new THREE.Mesh(moonGeo, mat({ vertexColors: true, emissive: '#2a2a33' }));
  scene.add(moon);
  const mu = new THREE.Vector3(1, 0, 0).cross(MOON_AXIS).normalize();   // the moon's orbit plane
  const mw = new THREE.Vector3().crossVectors(MOON_AXIS, mu);
  const MOON_START = 2.35;   // starts rising at the right, then crosses behind the planet to the upper left

  const sunDir = new THREE.Vector3(), light = new THREE.Vector3(), origin = new THREE.Vector3();
  return {
    // moves the sun and moon to time t (seconds) and returns where the light should come from
    update(t) {
      sunDir.copy(SUN_DIR).applyAxisAngle(Y, (t / YEAR) * Math.PI * 2);
      sun.position.copy(sunDir).multiplyScalar(260);
      const a = MOON_START + (t / MONTH) * Math.PI * 2;
      moon.position.copy(mu).multiplyScalar(Math.cos(a) * MOON_R).addScaledVector(mw, Math.sin(a) * MOON_R);
      moon.lookAt(origin);                       // tidally locked, like ours
      return light.copy(sunDir).multiplyScalar(0.6).add(FRONT).normalize();
    },
  };
}
