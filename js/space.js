// Outer space round the planet: stars, the sun and the moon.
import * as THREE from 'three';
import { mat, rng, canvasTex } from './ps1.js';

// The sun hangs in the sky top right, behind the planet. The light itself comes from a bit in front of
// it, so the side of the planet you look at is always sunny.
export const SUN_DIR = new THREE.Vector3(0.42, 0.22, -0.88).normalize();
export const LIGHT_DIR = new THREE.Vector3(0.55, 0.45, 0.7).normalize();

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
  moon.position.set(15, -7, -20);
  scene.add(moon);

  return {
    update(t) {
      moon.rotation.y = t * 0.05;
      moon.position.y = -7 + Math.sin(t * 0.2) * 0.6;
    },
  };
}
