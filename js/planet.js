// The tiny planet: faceted land raised out of a faceted sea, coloured by climate, with little trees
// and a few drifting clouds. Built at radius 1; the caller scales it.
import * as THREE from 'three';
import { mat, rng } from './ps1.js';
import { landAt, elevation, noise, biome } from './geo.js';

const D2R = Math.PI / 180;
export const dirFromLatLon = (lat, lon) => new THREE.Vector3(
  Math.cos(lat * D2R) * Math.sin(lon * D2R), Math.sin(lat * D2R), Math.cos(lat * D2R) * Math.cos(lon * D2R));
export const latLonFromDir = (d) => [Math.asin(THREE.MathUtils.clamp(d.y, -1, 1)) / D2R, Math.atan2(d.x, d.z) / D2R];

const SEA_FLOOR = 0.975;
const GROUND = 1.006;

// height of the ground (1 = sea level) at a spot, and which landmass it belongs to
function ground(lat, lon) {
  const land = landAt(lat, lon);
  if (!land) return { land, h: lat > 80 ? 1.003 : SEA_FLOOR };          // the Arctic: flat sea ice
  return { land, h: GROUND + elevation(lat, lon) + noise(lat, lon) * 0.004 };
}

const COLORS = {
  snow: '#f2f5f7', tundra: '#a9b38a', boreal: '#3f7d48', grass: '#6cb24e', jungle: '#3c9440',
  savanna: '#a8b850', desert: '#e3c47e', beach: '#ecd9a2', seabed: '#2c5f96', ice: '#e8f1f6',
};

export function buildPlanet(avoid = []) {
  const group = new THREE.Group();
  const rand = rng('feline-planet');
  const tint = (hex, j) => new THREE.Color(hex).multiplyScalar(1 + (j - 0.5) * 0.12);

  // ---- land: a finely split icosahedron, each corner lifted to the ground height there ----
  const geo = new THREE.IcosahedronGeometry(1, 30);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  const info = [];
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    const [lat, lon] = latLonFromDir(v);
    const g = ground(lat, lon);
    info.push(g);
    pos.setXYZ(i, v.x * g.h, v.y * g.h, v.z * g.h);
  }
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 3) {
    c.set(0, 0, 0);
    for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(pos, i + k));
    const [lat, lon] = latLonFromDir(c.normalize());
    const g = [info[i], info[i + 1], info[i + 2]];
    const landCorners = g.filter((x) => x.land).length;
    const h = (g[0].h + g[1].h + g[2].h) / 3;
    let key;
    if (landCorners === 0) key = g.every((x) => x.h > 1) ? 'ice' : 'seabed';
    else if (landCorners < 3) key = Math.abs(lat) > 62 ? 'snow' : 'beach';
    else key = biome(lat, lon, g[0].land, h - GROUND);
    const col = tint(COLORS[key], noise(lat * 3.1, lon * 2.7));
    for (let k = 0; k < 3; k++) col.toArray(colors, (i + k) * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const land = new THREE.Mesh(geo, mat({ vertexColors: true }));
  group.add(land);

  // ---- sea: a coarser faceted ball, lighter in the shallows near the coasts ----
  const sea = new THREE.IcosahedronGeometry(1, 24);
  const sp = sea.attributes.position;
  const seaCol = new Float32Array(sp.count * 3);
  for (let i = 0; i < sp.count; i += 3) {
    c.set(0, 0, 0);
    for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(sp, i + k));
    const [lat, lon] = latLonFromDir(c.normalize());
    const near = [[1.8, 0], [-1.8, 0], [0, 1.8], [0, -1.8]].some(([a, b]) => landAt(lat + a, lon + b));
    const col = tint(near ? '#58a9dc' : '#3478bb', noise(lat * 5.3, lon * 4.1));
    for (let k = 0; k < 3; k++) col.toArray(seaCol, (i + k) * 3);
  }
  sea.setAttribute('color', new THREE.BufferAttribute(seaCol, 3));
  group.add(new THREE.Mesh(sea, mat({ vertexColors: true })));

  // exact ground height under a direction (cats and trees stand on the real facets)
  const ray = new THREE.Raycaster();
  const groundAt = (dir) => {
    ray.set(dir.clone().multiplyScalar(2), dir.clone().negate());
    const hit = ray.intersectObject(land, false)[0];
    return hit ? Math.max(1, 2 - hit.distance) : 1;
  };

  // ---- trees: pines in the north, round trees elsewhere, none in deserts, snow or near a cat ----
  const pineGeo = new THREE.ConeGeometry(0.009, 0.034, 5).translate(0, 0.024, 0);
  const roundGeo = new THREE.IcosahedronGeometry(0.011, 0).translate(0, 0.022, 0);
  const trunkGeo = new THREE.CylinderGeometry(0.0022, 0.0028, 0.012, 4).translate(0, 0.006, 0);
  const spots = { pine: [], round: [] };
  const up = new THREE.Vector3(0, 1, 0);
  for (let tries = 0; tries < 9000 && spots.pine.length + spots.round.length < 700; tries++) {
    const lat = Math.asin(rand() * 2 - 1) / D2R, lon = rand() * 360 - 180;
    const g = ground(lat, lon);
    if (!g.land) continue;
    if ([[1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]].some(([a, b]) => !landAt(lat + a, lon + b))) continue;
    const kind = biome(lat, lon, g.land, g.h - GROUND);
    if (kind === 'snow' || kind === 'desert' || (kind === 'tundra' && rand() < 0.7) || (kind === 'savanna' && rand() < 0.75)) continue;
    const dir = dirFromLatLon(lat, lon);
    if (avoid.some((a) => a.angleTo(dir) < 2.8 * D2R)) continue;
    const m = new THREE.Matrix4().compose(
      dir.clone().multiplyScalar(groundAt(dir) - 0.001),
      new THREE.Quaternion().setFromUnitVectors(up, dir).multiply(new THREE.Quaternion().setFromAxisAngle(up, rand() * 6.3)),
      new THREE.Vector3().setScalar(0.8 + rand() * 0.5));
    (kind === 'boreal' || kind === 'tundra' ? spots.pine : spots.round).push({ m, kind });
  }
  const instanced = (geometry, color, list, colorOf) => {
    const mesh = new THREE.InstancedMesh(geometry, mat({ color: '#ffffff' }), list.length);
    list.forEach((s, i) => {
      mesh.setMatrixAt(i, s.m);
      mesh.setColorAt(i, tint(colorOf ? colorOf(s) : color, rand()));
    });
    group.add(mesh);
  };
  instanced(pineGeo, '#2d6a3e', spots.pine);
  instanced(roundGeo, '', spots.round, (s) => (s.kind === 'jungle' ? '#2f8a3a' : s.kind === 'savanna' ? '#8fa83f' : '#4f9e44'));
  instanced(trunkGeo, '#7a5232', [...spots.pine, ...spots.round]);

  // ---- clouds: puffy faceted blobs drifting round the planet ----
  const clouds = new THREE.Group();
  const cloudM = mat({ color: '#ffffff', emissive: '#9aa0b8' });
  for (let i = 0; i < 14; i++) {
    const cloud = new THREE.Group();
    const n = 3 + Math.floor(rand() * 3);
    for (let k = 0; k < n; k++) {
      const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(0.03 + rand() * 0.025, 1), cloudM);
      blob.position.set((k - n / 2) * 0.035, rand() * 0.012, (rand() - 0.5) * 0.03);
      blob.scale.y = 0.7;
      cloud.add(blob);
    }
    const lat = (rand() - 0.5) * 140, lon = rand() * 360 - 180;
    const dir = dirFromLatLon(lat, lon);
    cloud.position.copy(dir).multiplyScalar(1.14);
    cloud.quaternion.setFromUnitVectors(up, dir);
    clouds.add(cloud);
  }
  group.add(clouds);

  return {
    group,
    clouds,
    groundAt,
    update(dt) { clouds.rotation.y += dt * 0.008; },
  };
}
