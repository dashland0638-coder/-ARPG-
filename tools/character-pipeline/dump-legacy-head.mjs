/* CHARACTER-REBUILD-006: dump the code-built (legacy) swordsman head of a running build, for the hybrid face
   (tools/blender/rebuild/hybrid_face.py). Head-local frame (three: x side, y up, z forward; origin = the head mesh).
   Usage: node tools/character-pipeline/dump-legacy-head.mjs <base URL of a dev server, e.g. http://localhost:5174> <out.json>
   The face preview (?dev=1) builds the figure with the game's own buildPlayer. */
import { chromium } from 'playwright';
import fs from 'fs';
const [,, base, out] = process.argv;
if (!base || !out) { console.error('usage: dump-legacy-head.mjs <base URL> <out.json>'); process.exit(2); }
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 600, height: 700 } });
await p.route('**://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
await p.goto(base.replace(/\/$/, '') + '/?dev=1');
await p.waitForFunction(() => document.getElementById('title-screen').style.display === 'flex', null, { timeout: 60000 });
await p.click('#open-face-preview-btn');
await p.waitForFunction(() => window.__facePreview && window.__facePreview.fig, null, { timeout: 60000 });
const d = await p.evaluate(() => {
  const fp = window.__facePreview, P = fp.fig.parts, g = fp.fig.group;
  g.updateMatrixWorld(true);
  const head = P.head, hw = head.matrixWorld.elements;
  const origin = [hw[12], hw[13], hw[14]];
  const box = (m) => {
    const pa = m.geometry.attributes.position, e = m.matrixWorld.elements;
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < pa.count; i++) {
      const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i);
      const w = [e[0]*x + e[4]*y + e[8]*z + e[12] - origin[0], e[1]*x + e[5]*y + e[9]*z + e[13] - origin[1], e[2]*x + e[6]*y + e[10]*z + e[14] - origin[2]];
      for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], w[k]); hi[k] = Math.max(hi[k], w[k]); }
    }
    return { centre: lo.map((v, k) => (v + hi[k]) / 2), size: lo.map((v, k) => hi[k] - v), front: hi[2] };
  };
  const pa = head.geometry.attributes.position, pos = [];
  for (let i = 0; i < pa.count; i++) pos.push(pa.getX(i), pa.getY(i), pa.getZ(i));
  // the plate eyes: the white (sclera) plates are the largest basic-material meshes beside the head
  const basic = [];
  g.traverse(n => { if (n.isMesh && n.material && n.material.type === 'MeshBasicMaterial' && n.parent !== head) basic.push(n); });
  const most = Math.max(...basic.map(m => m.geometry.attributes.position.count));
  const eyes = basic.filter(n => n.geometry.attributes.position.count === most).map(box).sort((a, c) => a.centre[0] - c.centre[0]);
  const mouth = (P.faceParts || [])[0];
  return {
    head: { pos, index: Array.from(head.geometry.index.array), origin,
      mat: { color: head.material.color.getHex(), roughness: head.material.roughness, metalness: head.material.metalness } },
    eyes, mouth: mouth ? box(mouth) : null, headR: P.build ? P.build.headR : null,
  };
});
fs.writeFileSync(out, JSON.stringify(d));
console.log(`head ${d.head.pos.length / 3} verts, eyes ${d.eyes.length}, mouth ${!!d.mouth}`);
await b.close();
