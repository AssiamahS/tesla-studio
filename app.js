import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const $ = (id) => document.getElementById(id);

const PAINTS = {
  pearl: { name: 'Pearl White Multi-Coat', hex: '#f1f1ef', metal: 0.1, rough: 0.45 },
  black: { name: 'Diamond Black', hex: '#0a0a0c', metal: 0.5, rough: 0.4 },
  stealth: { name: 'Stealth Grey', hex: '#45484c', metal: 0.55, rough: 0.42 },
  quick: { name: 'Quicksilver', hex: '#a9adb1', metal: 0.72, rough: 0.36 },
  lunar: { name: 'Lunar Silver', hex: '#c3c6c9', metal: 0.7, rough: 0.36 },
  blue: { name: 'Deep Blue Metallic', hex: '#16346c', metal: 0.55, rough: 0.4 },
  frost: { name: 'Frost Blue', hex: '#6f8fb0', metal: 0.55, rough: 0.4 },
  glacier: { name: 'Glacier Blue', hex: '#a9c1d4', metal: 0.5, rough: 0.4 },
  red: { name: 'Ultra Red', hex: '#a50e15', metal: 0.45, rough: 0.4 },
  gold: { name: 'Champagne Gold', hex: '#b79b68', metal: 0.85, rough: 0.3 },
  steel: { name: 'Stainless Steel', hex: '#8f9296', metal: 1, rough: 0.32, coat: 0 },
  satinblack: { name: 'Satin Stealth Black', hex: '#18191b', metal: 0.3, rough: 0.55, coat: 0 },
  satinwhite: { name: 'Satin Ceramic White', hex: '#e9e9e6', metal: 0.1, rough: 0.5, coat: 0 },
};
const FINISHES = [['factory', 'Factory'], ['satin', 'Satin'], ['matte', 'Matte']];
const SPOILERS = [
  ['none', 'No spoiler', 'Stock'],
  ['lip', 'Carbon lip', 'Performance style'],
  ['duck', 'Ducktail', 'Painted to match'],
  ['wing', 'GT wing', 'Raised carbon wing'],
];
const TINTS = [['stock', 'Stock'], ['dark', 'Dark'], ['limo', 'Limo']];
const DEFAULT_BUILD = { paint: null, custom: '#2f6f4f', finish: 'factory', spoiler: 'none', tint: 'stock', rack: false };

let cars = [];
let car = null;
let build = null;
let store = { car: 'model-y', builds: {} };
try { store = Object.assign(store, JSON.parse(localStorage.getItem('tesla-studio') || '{}')); } catch { /* private mode */ }
const save = () => { try { localStorage.setItem('tesla-studio', JSON.stringify(store)); } catch { /* ignore */ } };

/* ---------- scene ---------- */
const canvas = $('view');
const stage = $('stage');
const studio = { ready: false };
window.studio = studio;
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch { /* handled below */ }
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
const carGroup = new THREE.Group();
const partsGroup = new THREE.Group();
scene.add(carGroup, partsGroup);
let controls;
let pivot = null;
let size = new THREE.Vector3(4.7, 1.6, 2);
let glass = [];
let field = null;
let dirty = true;
let loadToken = 0;

const paintMat = new THREE.MeshPhysicalMaterial({ color: '#f1f1ef', metalness: 0.1, roughness: 0.45, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.1 });
const partPaint = paintMat.clone();
partPaint.side = THREE.DoubleSide;
const carbonMat = new THREE.MeshPhysicalMaterial({ map: carbonTexture(), roughness: 0.4, metalness: 0.2, clearcoat: 0.6, clearcoatRoughness: 0.12, envMapIntensity: 0.7, side: THREE.DoubleSide });
const blackMat = new THREE.MeshStandardMaterial({ color: 0x0b0c0d, roughness: 0.55, metalness: 0.3 });
const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }));
shadow.rotation.x = -Math.PI / 2;
shadow.position.y = 0.003;
scene.add(shadow);

function carbonTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const x = c.getContext('2d');
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { x.fillStyle = (i + j) % 4 < 2 ? '#26292d' : '#101113'; x.fillRect(i * 4, j * 4, 4, 4); }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(45, 45);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function shadowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(128, 128, 8, 128, 128, 128);
  g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(0.6, 'rgba(0,0,0,.28)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

function initScene() {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.setClearColor(0x000000, 0);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  const sun = new THREE.DirectionalLight(0xffffff, 0.6);
  sun.position.set(3, 7, 4);
  scene.add(sun);
  controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.rotateSpeed = 0.9;
  controls.minPolarAngle = 0.12;
  controls.maxPolarAngle = 1.53;
  controls.autoRotate = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  controls.autoRotateSpeed = 0.6;
  controls.addEventListener('start', () => { controls.autoRotate = false; $('hint').classList.add('gone'); });
  controls.addEventListener('change', () => { dirty = true; });
  new ResizeObserver(resize).observe(stage);
  resize();
  renderer.setAnimationLoop(() => {
    controls.update();
    if (!dirty) return;
    renderer.render(scene, camera);
    dirty = false;
    if (studio.pending === 0) studio.ready = true;
  });
}
function fitDistance() {
  const tv = Math.tan((camera.fov * Math.PI) / 360);
  const th = tv * camera.aspect;
  return Math.max((size.x * 0.56) / th, (size.y * 0.8) / tv) * 1.05;
}
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  const d = fitDistance();
  controls.minDistance = d * 0.45;
  controls.maxDistance = d * 1.7;
  dirty = true;
}
const VIEWS = { quarter: [0.68, 1.3], side: [0, 1.45], rear: [-1.05, 1.18], front: [1.25, 1.36], top: [0.5, 0.3] };
function view(name) {
  const v = VIEWS[name] || VIEWS.quarter;
  const d = fitDistance() * (name === 'rear' ? 0.9 : 1);
  const ty = size.y * 0.45;
  controls.autoRotate = false;
  controls.target.set(0, ty, 0);
  camera.position.set(d * Math.sin(v[1]) * Math.sin(v[0]), ty + d * Math.cos(v[1]), d * Math.sin(v[1]) * Math.cos(v[0]));
  controls.update();
  dirty = true;
}

/* ---------- loading and fitting a model ---------- */
function status(title, text) {
  $('status').hidden = !title;
  $('status-title').textContent = title || '';
  $('status-text').textContent = text || '';
}
function disposeTree(root) {
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    ms.forEach((m) => { if (m !== paintMat && m !== partPaint && m !== carbonMat && m !== blackMat) { for (const k in m) if (m[k] && m[k].isTexture) m[k].dispose(); m.dispose(); } });
  });
}
function clearParts() {
  while (partsGroup.children.length) { const p = partsGroup.children[0]; partsGroup.remove(p); p.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
}
function eachMaterial(root, fn) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (Array.isArray(o.material)) o.material = o.material.map((m) => fn(m, o) || m);
    else o.material = fn(o.material, o) || o.material;
  });
}
function meshArea(mesh) {
  const pos = mesh.geometry.attributes.position, idx = mesh.geometry.index;
  if (!pos) return 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const n = idx ? idx.count : pos.count;
  const step = Math.max(3, Math.floor(n / 6000) * 3);
  let sum = 0;
  for (let i = 0; i + 2 < n; i += step) {
    a.fromBufferAttribute(pos, idx ? idx.getX(i) : i); b.fromBufferAttribute(pos, idx ? idx.getX(i + 1) : i + 1); c.fromBufferAttribute(pos, idx ? idx.getX(i + 2) : i + 2);
    sum += b.sub(a).cross(c.sub(a)).length();
  }
  const s = mesh.getWorldScale(new THREE.Vector3());
  return sum * (step / 3) * s.x * s.y;
}
/* which materials are body paint: named in cars.json, else by name, else the biggest plain coloured surface */
function findPaint(root) {
  const names = new Set(car.paint || []);
  if (!names.size) {
    const byName = new Set(), area = new Map();
    root.traverse((o) => {
      if (!o.isMesh) return;
      (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
        if (/paint|carpaint|car_body|bodycolor|body_color|coat|exterior_?color|carroceria/i.test(m.name) && !/glass|black|trim|interior/i.test(m.name)) byName.add(m.name);
        const hsl = m.color ? m.color.getHSL({}) : { l: 0 };
        if (!m.map && !m.transparent && hsl.l > 0.12 && !/glass|light|lamp|chrome|rim|wheel|tire|tyre|interior|seat|plate|brake|mirror/i.test(m.name)) area.set(m.name, (area.get(m.name) || 0) + meshArea(o));
      });
    });
    if (byName.size) byName.forEach((n) => names.add(n));
    else { const best = [...area.entries()].sort((p, q) => q[1] - p[1])[0]; if (best) names.add(best[0]); }
  }
  return names;
}
async function loadCar(id) {
  car = cars.find((c) => c.id === id) || cars[0];
  store.car = car.id;
  build = store.builds[car.id] = Object.assign({}, DEFAULT_BUILD, { paint: car.paints[0] }, store.builds[car.id], studio.query);
  studio.query = {};
  save();
  if (location.hash.slice(1) !== car.id) history.replaceState(null, '', '#' + car.id);
  renderUI();
  studio.ready = false;
  studio.pending = 1;
  const token = ++loadToken;
  if (pivot) { carGroup.remove(pivot); disposeTree(pivot); pivot = null; }
  clearParts();
  field = null; glass = [];
  shadow.visible = false;
  if (!renderer) return status('3D could not start', 'Try another browser or turn on hardware acceleration.');
  if (!car.file) {
    dirty = true; studio.pending = 0;
    return status(car.name + ' is not installed yet', 'Its 3D file can only be downloaded with a free Sketchfab account. See the README.');
  }
  status('Loading ' + car.name, '');
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  let gltf;
  try { gltf = await loader.loadAsync(car.file); } catch (err) {
    if (token === loadToken) { studio.pending = 0; studio.error = String(err); status('Could not load ' + car.name, 'Check your connection and try again.'); }
    return;
  }
  if (token !== loadToken) return disposeTree(gltf.scene);
  const root = gltf.scene;
  (car.hide || []).forEach((pat) => root.traverse((o) => { if (new RegExp(pat, 'i').test(o.name)) o.visible = false; }));
  pivot = new THREE.Group();
  pivot.add(root);
  let box = new THREE.Box3().setFromObject(pivot, true);
  let s = box.getSize(new THREE.Vector3());
  pivot.rotation.y = (s.z > s.x ? Math.PI / 2 : 0) + (car.flip ? Math.PI : 0) + ((car.yaw || 0) * Math.PI) / 180;
  box = new THREE.Box3().setFromObject(pivot, true);
  s = box.getSize(new THREE.Vector3());
  pivot.scale.setScalar(car.length / s.x);
  box = new THREE.Box3().setFromObject(pivot, true);
  const c = box.getCenter(new THREE.Vector3());
  pivot.position.set(-c.x, -box.min.y, -c.z);
  size = box.getSize(new THREE.Vector3());
  carGroup.add(pivot);
  carGroup.updateMatrixWorld(true);
  const paintNames = findPaint(root);
  studio.paintNames = [...paintNames];
  studio.materials = [];
  eachMaterial(root, (m) => {
    if (!studio.materials.includes(m.name)) studio.materials.push(m.name);
    if (paintNames.has(m.name)) return paintMat;
    if (/licen[cs]e_?plate_?face/i.test(m.name)) m.color.set('#eceded');
    if (/glass|window|windshield|windscreen|vidro/i.test(m.name) && !/light|lamp|amber|clear|red|headl|lantern|farol/i.test(m.name) && !glass.some((g) => g.m === m)) {
      glass.push({ m, color: m.color.clone(), opacity: m.opacity, transparent: m.transparent, transmission: m.transmission || 0, rough: m.roughness });
    }
    return null;
  });
  shadow.scale.set(size.x * 1.42, size.z * 1.75, 1);
  shadow.visible = true;
  status('', '');
  resize();
  if (!studio.viewed) { view(studio.startView || 'quarter'); controls.autoRotate = !studio.startView && !matchMedia('(prefers-reduced-motion: reduce)').matches; studio.viewed = true; }
  else view('quarter');
  applyBuild();
  studio.pending = 0;
  dirty = true;
}

/* ---------- top-down height map of the car, used to seat add-on parts on the real body ---------- */
const CELL = 0.02;
function heightField() {
  if (field) return field;
  const x0 = -size.x / 2 - 0.1, z0 = -size.z / 2 - 0.1;
  const nx = Math.ceil((size.x + 0.2) / CELL), nz = Math.ceil((size.z + 0.2) / CELL);
  const H = new Float32Array(nx * nz);
  const v = new THREE.Vector3();
  const put = (ix, iz, y) => { if (ix >= 0 && iz >= 0 && ix < nx && iz < nz && y > H[iz * nx + ix]) H[iz * nx + ix] = y; };
  pivot.traverse((o) => {
    if (!o.isMesh || !o.visible || !o.geometry.attributes.position) return;
    const pos = o.geometry.attributes.position, idx = o.geometry.index, n = pos.count;
    const P = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); P[i * 3] = (v.x - x0) / CELL; P[i * 3 + 1] = v.y; P[i * 3 + 2] = (v.z - z0) / CELL; }
    const tris = idx ? idx.count : n;
    for (let t = 0; t + 2 < tris; t += 3) {
      const a = (idx ? idx.getX(t) : t) * 3, b = (idx ? idx.getX(t + 1) : t + 1) * 3, c = (idx ? idx.getX(t + 2) : t + 2) * 3;
      const ax = P[a], ay = P[a + 1], az = P[a + 2], bx = P[b], by = P[b + 1], bz = P[b + 2], cx = P[c], cy = P[c + 1], cz = P[c + 2];
      if (Math.max(ay, by, cy) < 0.3) continue;
      put(ax | 0, az | 0, ay); put(bx | 0, bz | 0, by); put(cx | 0, cz | 0, cy);
      const den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (Math.abs(den) < 1e-9) continue;
      const i0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)), i1 = Math.min(nx - 1, Math.floor(Math.max(ax, bx, cx) - 0.5));
      const k0 = Math.max(0, Math.ceil(Math.min(az, bz, cz) - 0.5)), k1 = Math.min(nz - 1, Math.floor(Math.max(az, bz, cz) - 0.5));
      for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
        const px = i + 0.5, pz = k + 0.5;
        const w1 = ((bz - cz) * (px - cx) + (cx - bx) * (pz - cz)) / den, w2 = ((cz - az) * (px - cx) + (ax - cx) * (pz - cz)) / den, w3 = 1 - w1 - w2;
        if (w1 < 0 || w2 < 0 || w3 < 0) continue;
        const y = w1 * ay + w2 * by + w3 * cy;
        if (y > H[k * nx + i]) H[k * nx + i] = y;
      }
    }
  });
  field = { H, nx, nz, x0, z0 };
  return field;
}
function topY(x, z) {
  const f = heightField();
  const fx = (x - f.x0) / CELL - 0.5, fz = (z - f.z0) / CELL - 0.5;
  const i = Math.max(0, Math.min(f.nx - 2, Math.floor(fx))), k = Math.max(0, Math.min(f.nz - 2, Math.floor(fz)));
  const tx = Math.max(0, Math.min(1, fx - i)), tz = Math.max(0, Math.min(1, fz - k));
  const h = (ii, kk) => f.H[kk * f.nx + ii];
  return (h(i, k) * (1 - tx) + h(i + 1, k) * tx) * (1 - tz) + (h(i, k + 1) * (1 - tx) + h(i + 1, k + 1) * tx) * tz;
}
const midY = (x) => (topY(x, 0) + topY(x, 0.12) + topY(x, -0.12)) / 3;
/* trunk edge: walking forward from the tail, the first point where the body stops climbing steeply */
function trunkEdge() {
  if (car.spoilerX !== undefined) return -size.x / 2 + car.spoilerX;
  const xr = -size.x / 2;
  for (let x = xr + 0.02; x < xr + 1.3; x += 0.015) {
    const y = midY(x);
    if (y > size.y * 0.45 && (midY(x + 0.06) - y) / 0.06 < 0.7) return x;
  }
  return xr + 0.25;
}
function halfWidthAt(x, drop) {
  const y0 = topY(x, 0);
  let z = 0.1;
  while (z < size.z / 2 && topY(x, z) > y0 - drop && topY(x, -z) > y0 - drop) z += CELL;
  return z;
}
function sweepLip(profile, x0, zmax, mat) {
  const NZ = 40, np = profile.length, pos = [], uv = [], idx = [];
  const yMid = topY(x0, 0), slopeMid = topY(x0 + 0.08, 0) - yMid;
  for (let i = 0; i <= NZ; i++) {
    const t = i / NZ, z = -zmax + 2 * zmax * t, edge = Math.min(1, (zmax - Math.abs(z)) / 0.12), sc = 0.3 + 0.7 * Math.sin((edge * Math.PI) / 2);
    /* keep the ends level with the middle where the body falls away at the corners */
    const yb = Math.max(topY(x0, z), yMid - 0.05), yf = Math.max(topY(x0 + 0.08, z), yMid - 0.05 + slopeMid), ang = Math.atan2(yf - yb, 0.08), ca = Math.cos(ang), sa = Math.sin(ang);
    for (let k = 0; k < np; k++) {
      const lx = profile[k][0], ly = profile[k][1] * sc;
      pos.push(x0 + lx * ca - ly * sa, yb - 0.004 + lx * sa + ly * ca, z);
      uv.push(z, (k / np) * 0.2);
    }
  }
  for (let i = 0; i < NZ; i++) for (let k = 0; k < np; k++) {
    const a = i * np + k, b = i * np + ((k + 1) % np), c = (i + 1) * np + k, d = (i + 1) * np + ((k + 1) % np);
    idx.push(a, b, c, b, d, c);
  }
  [0, NZ].forEach((ii) => {
    const base = pos.length / 3;
    let cx = 0, cy = 0;
    for (let k = 0; k < np; k++) { cx += pos[(ii * np + k) * 3]; cy += pos[(ii * np + k) * 3 + 1]; }
    pos.push(cx / np, cy / np, pos[ii * np * 3 + 2]); uv.push(0, 0);
    for (let k = 0; k < np; k++) idx.push(base, ii * np + k, ii * np + ((k + 1) % np));
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}
function extrudeXY(points, depth) {
  const sh = new THREE.Shape();
  points.forEach((p, i) => (i ? sh.lineTo(p[0], p[1]) : sh.moveTo(p[0], p[1])));
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false });
  g.translate(0, 0, -depth / 2);
  return g;
}
function buildParts() {
  clearParts();
  if (!pivot || car.mods === false) return;
  studio.fit = {};
  if (build.spoiler !== 'none') {
    const x0 = trunkEdge() + 0.07;
    const zmax = Math.max(0.45, Math.min(halfWidthAt(x0, 0.13) - 0.05, size.z / 2 - 0.12));
    studio.fit.spoiler = { x0: +x0.toFixed(3), zmax: +zmax.toFixed(3), y: +topY(x0, 0).toFixed(3) };
    if (build.spoiler === 'lip') partsGroup.add(sweepLip([[0.09, 0], [0.02, 0.012], [-0.035, 0.04], [-0.05, 0.046], [-0.053, 0.034], [-0.03, 0]], x0, zmax, carbonMat));
    if (build.spoiler === 'duck') partsGroup.add(sweepLip([[0.17, 0], [0.05, 0.022], [-0.05, 0.09], [-0.078, 0.105], [-0.083, 0.088], [-0.045, 0]], x0 + 0.02, zmax, partPaint));
    if (build.spoiler === 'wing') {
      const wx = x0 + 0.09, wy = topY(wx, 0) + 0.22, span = 2 * (zmax + 0.07);
      const foil = new THREE.Mesh(extrudeXY([[0.135, 0], [0.09, 0.018], [0, 0.024], [-0.1, 0.02], [-0.135, 0.032], [-0.135, 0.012], [-0.08, 0], [0, -0.008], [0.09, -0.006]], span), carbonMat);
      foil.position.set(wx, wy, 0); foil.rotation.z = -0.14;
      partsGroup.add(foil);
      [-1, 1].forEach((sg) => {
        const z = zmax * 0.55 * sg;
        const up = new THREE.Mesh(extrudeXY([[wx + 0.1, topY(wx + 0.1, z) - 0.02], [wx - 0.07, topY(wx - 0.07, z) - 0.02], [wx - 0.05, wy + 0.005], [wx + 0.05, wy - 0.005]], 0.014), carbonMat);
        up.position.z = z;
        const plate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.13, 0.008), carbonMat);
        plate.position.set(wx, wy + 0.02, (span / 2 + 0.004) * sg); plate.rotation.z = -0.14;
        partsGroup.add(up, plate);
      });
    }
  }
  if (build.rack) {
    let xp = 0, best = 0;
    for (let x = -size.x * 0.3; x < size.x * 0.3; x += 0.05) { const y = midY(x); if (y > best) { best = y; xp = x; } }
    [xp + 0.3, xp - 0.5].forEach((bx) => {
      const edge = halfWidthAt(bx, 0.09), by = topY(bx, 0) + 0.075;
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, (edge + 0.03) * 2, 20), blackMat);
      bar.rotation.x = Math.PI / 2; bar.scale.set(0.042, 1, 0.014); bar.position.set(bx, by, 0);
      partsGroup.add(bar);
      [-1, 1].forEach((sg) => {
        const fz = (edge - 0.04) * sg, fy = topY(bx, fz);
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.07, by - fy + 0.02, 0.045), blackMat);
        foot.position.set(bx, (by + fy) / 2 - 0.01, fz);
        partsGroup.add(foot);
      });
    });
    studio.fit.rack = { x: +xp.toFixed(2), top: +best.toFixed(3) };
  }
}

/* ---------- applying a build ---------- */
function currentPaint() {
  const p = build.paint === 'custom' ? { name: 'Custom colour', hex: build.custom, metal: 0.35, rough: 0.42 } : PAINTS[build.paint] || PAINTS[car.paints[0]];
  let coat = p.coat === undefined ? 1 : p.coat, rough = p.rough, metal = p.metal, coatRough = 0.05;
  if (build.finish === 'satin') { coat = 0.45; coatRough = 0.4; rough = Math.max(rough, 0.5); }
  if (build.finish === 'matte') { coat = 0; rough = 0.75; metal *= 0.5; }
  return { name: p.name, hex: p.hex, coat, rough, metal, coatRough };
}
function applyBuild() {
  const p = currentPaint();
  [paintMat, partPaint].forEach((m) => { m.color.set(p.hex); m.metalness = p.metal; m.roughness = p.rough; m.clearcoat = p.coat; m.clearcoatRoughness = p.coatRough; });
  glass.forEach((g) => {
    const m = g.m;
    if (build.tint === 'stock') { m.color.copy(g.color); m.opacity = g.opacity; m.transparent = g.transparent; if ('transmission' in m) m.transmission = g.transmission; }
    else { m.color.set('#05070a'); m.transparent = true; m.opacity = Math.max(g.opacity, build.tint === 'limo' ? 0.97 : 0.82); if ('transmission' in m) m.transmission = 0; m.roughness = Math.min(g.rough, 0.15); }
    m.needsUpdate = true;
  });
  if (pivot) buildParts();
  save();
  syncUI();
  dirty = true;
}

/* ---------- panel ---------- */
function button(cls, id, html) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = cls; b.dataset.id = id; b.innerHTML = html;
  return b;
}
function renderUI() {
  $('car-name').textContent = car.name;
  document.title = car.name + ' · Tesla studio';
  [...$('lineup').children].forEach((b) => b.setAttribute('aria-current', b.dataset.id === car.id ? 'true' : 'false'));
  const sw = $('swatches');
  sw.textContent = '';
  car.paints.forEach((id) => {
    const b = button('swatch', id, '');
    b.style.setProperty('--c', PAINTS[id].hex); b.setAttribute('aria-label', PAINTS[id].name); b.title = PAINTS[id].name;
    b.addEventListener('click', () => { build.paint = id; applyBuild(); });
    sw.appendChild(b);
  });
  const wheel = document.createElement('label');
  wheel.className = 'wheel'; wheel.title = 'Any colour';
  wheel.innerHTML = '<input type="color" id="custom-colour" aria-label="Pick any colour">';
  wheel.firstChild.value = build.custom;
  wheel.firstChild.addEventListener('input', (e) => { build.custom = e.target.value; build.paint = 'custom'; applyBuild(); });
  sw.appendChild(wheel);
  const mods = car.mods !== false;
  $('sec-spoiler').hidden = !mods;
  $('sec-extras').hidden = !mods;
  const cr = car.credit;
  $('credit').innerHTML = '3D model: <a href="' + cr.url + '">' + cr.title + '</a> by ' + cr.author + ', <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, modified. <a href="https://github.com/AssiamahS/tesla-studio/blob/main/CREDITS.md">All credits</a>. Not affiliated with Tesla.';
  syncUI();
}
function syncUI() {
  const press = (sel, fn) => document.querySelectorAll(sel).forEach((b) => b.setAttribute('aria-pressed', fn(b.dataset.id) ? 'true' : 'false'));
  press('#swatches .swatch', (id) => build.paint === id);
  press('#finish .opt', (id) => build.finish === id);
  press('#spoiler .opt', (id) => build.spoiler === id);
  press('#tint .opt', (id) => build.tint === id);
  press('#extras .opt', () => build.rack);
  const w = document.querySelector('.wheel');
  if (w) w.dataset.on = build.paint === 'custom' ? 'true' : 'false';
  const p = currentPaint();
  $('paint-name').textContent = p.name;
  const bits = [p.name];
  if (build.finish !== 'factory') bits.push(build.finish + ' finish');
  if (car.mods !== false && build.spoiler !== 'none') bits.push(SPOILERS.find((s) => s[0] === build.spoiler)[1]);
  if (build.tint !== 'stock') bits.push(build.tint + ' tint');
  if (car.mods !== false && build.rack) bits.push('Roof rack');
  $('build').textContent = bits.join(' · ');
}
function initUI() {
  cars.forEach((c) => {
    const b = button(c.file ? '' : 'missing', c.id, c.name);
    b.addEventListener('click', () => loadCar(c.id));
    $('lineup').appendChild(b);
  });
  FINISHES.forEach(([id, name]) => { const b = button('opt', id, '<b>' + name + '</b>'); b.addEventListener('click', () => { build.finish = id; applyBuild(); }); $('finish').appendChild(b); });
  SPOILERS.forEach(([id, name, note]) => { const b = button('opt', id, '<b>' + name + '</b><span>' + note + '</span>'); b.addEventListener('click', () => { build.spoiler = id; applyBuild(); if (id !== 'none') view('rear'); }); $('spoiler').appendChild(b); });
  TINTS.forEach(([id, name]) => { const b = button('opt', id, '<b>' + name + '</b>'); b.addEventListener('click', () => { build.tint = id; applyBuild(); }); $('tint').appendChild(b); });
  const rack = button('opt', 'rack', '<b>Roof rack</b><span>Two aero crossbars</span>');
  rack.addEventListener('click', () => { build.rack = !build.rack; applyBuild(); });
  $('extras').appendChild(rack);
  document.querySelectorAll('.views button').forEach((b) => b.addEventListener('click', () => view(b.dataset.view)));
  window.addEventListener('hashchange', () => { const id = location.hash.slice(1); if (id !== car.id && cars.some((c) => c.id === id)) loadCar(id); });
}

/* small hooks for scripted screenshots */
studio.pending = 1;
studio.view = view;
studio.set = (patch) => { studio.ready = false; Object.assign(build, patch); applyBuild(); };
studio.info = () => ({ size: size.toArray().map((n) => +n.toFixed(3)), paint: studio.paintNames, materials: studio.materials, glass: glass.map((g) => g.m.name), fit: studio.fit, error: studio.error });

/* a build can be linked: ?paint=red&spoiler=wing&tint=dark&rack=1&view=rear#model-y */
function readQuery() {
  const q = new URLSearchParams(location.search);
  studio.query = {};
  ['paint', 'finish', 'spoiler', 'tint'].forEach((k) => { if (q.has(k)) studio.query[k] = q.get(k); });
  if (q.has('rack')) studio.query.rack = q.get('rack') === '1';
  if (VIEWS[q.get('view')]) studio.startView = q.get('view');
}

async function start() {
  readQuery();
  cars = await (await fetch('cars.json')).json();
  initUI();
  if (renderer) initScene();
  const wanted = location.hash.slice(1);
  const first = cars.find((c) => c.id === wanted) || cars.find((c) => c.id === store.car && c.file) || cars.find((c) => c.file) || cars[0];
  loadCar(first.id);
}
start();
