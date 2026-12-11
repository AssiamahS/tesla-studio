// Fetches each car's source model and writes an optimised models/<id>.glb.
// Runs in CI so nothing has to be downloaded or built on a laptop.
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const token = process.env.SKETCHFAB_TOKEN || '';
const cars = JSON.parse(await fs.readFile('cars.json', 'utf8'));
const exists = (p) => fs.access(p).then(() => true, () => false);

async function download(url, dest, headers = {}) {
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url.split('?')[0]}`);
  await fs.mkdir(path.dirname(dest), { recursive: true });
  await fs.writeFile(dest, Buffer.from(await res.arrayBuffer()));
}

async function fetchGltfFolder(base, dir) {
  const main = path.join(dir, 'scene.gltf');
  await download(base + 'scene.gltf', main);
  const doc = JSON.parse(await fs.readFile(main, 'utf8'));
  const uris = [...(doc.buffers || []), ...(doc.images || [])].map((x) => x.uri).filter((u) => u && !u.startsWith('data:'));
  for (const uri of new Set(uris)) {
    await download(base + uri.split('/').map((s) => encodeURIComponent(decodeURIComponent(s))).join('/'), path.join(dir, decodeURIComponent(uri)));
  }
  return main;
}

async function fetchSketchfab(uid, dir) {
  const res = await fetch(`https://api.sketchfab.com/v3/models/${uid}/download`, { headers: { Authorization: `Token ${token}` } });
  if (!res.ok) throw new Error(`Sketchfab said ${res.status} for ${uid}`);
  const info = await res.json();
  if (!info.glb?.url) throw new Error(`Sketchfab offers no GLB for ${uid}`);
  const dest = path.join(dir, 'in.glb');
  await download(info.glb.url, dest);
  return dest;
}

await fs.mkdir('models', { recursive: true });
const index = {};
for (const car of cars) {
  const out = `models/${car.id}.glb`;
  try {
    if (!(await exists(out))) {
      const src = car.source;
      const work = `.work/${car.id}`;
      await fs.mkdir(work, { recursive: true });
      let input;
      if (src.glb) { input = path.join(work, 'in.glb'); await download(src.glb, input); }
      else if (src.gltf) input = await fetchGltfFolder(src.gltf, work);
      else if (src.sketchfab) {
        if (!token) { console.log(`skip ${car.id}: needs the SKETCHFAB_TOKEN secret`); continue; }
        input = await fetchSketchfab(src.sketchfab, work);
      }
      if (src.optimize === false) await fs.copyFile(input, out);
      else {
        execFileSync('npx', ['gltf-transform', 'optimize', input, out, '--compress', 'meshopt', '--texture-compress', 'webp',
          '--texture-size', '1024', '--palette', 'false', '--simplify', 'false'], { stdio: 'inherit' });
      }
    }
    index[car.id] = { bytes: (await fs.stat(out)).size };
    console.log(`ok ${car.id} ${(index[car.id].bytes / 1e6).toFixed(1)} MB`);
  } catch (err) {
    console.log(`failed ${car.id}: ${err.message}`);
  }
}
await fs.writeFile('models/index.json', JSON.stringify(index, null, 2));
