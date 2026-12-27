/* 書き出した GLB の頂点・面を EXT_meshopt_compression で詰める(pack.py が呼ぶ)。
     node pack_mesh.mjs 入力.glb 出力.glb
   頂点の並べ替えと可逆の圧縮。位置だけは 15 bit(2.8 m の体で 0.1 mm 未満)へ丸める。読む側は three の MeshoptDecoder */
import fs from 'node:fs';
import { MeshoptEncoder as E } from 'meshoptimizer';

const [IN, OUT] = process.argv.slice(2), buf = fs.readFileSync(IN);
const n = buf.readUInt32LE(12), js = JSON.parse(buf.subarray(20, 20 + n).toString('utf8')), bin = buf.subarray(20 + n + 8);
await E.ready;
const SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const acc = js.accessors, chunks = [], views = [];
let at = 0, plain = 0;
const add = (b) => { const o = at; chunks.push(b, Buffer.alloc(-b.length & 3)); at += b.length + (-b.length & 3); return o; };
const keep = (b, extra = {}) => views.push({ buffer: 0, byteOffset: add(b), byteLength: b.length, ...extra }) - 1;
const pack = (raw, count, stride, mode, filter, target) => {
  let src = raw;
  if (filter === 'EXPONENTIAL') src = E.encodeFilterExp(new Float32Array(raw.buffer, raw.byteOffset, count * stride / 4), count, stride, 15, 'SharedComponent');
  const c = Buffer.from(E.encodeGltfBuffer(src, count, stride, mode)), byteOffset = add(c);
  const v = { buffer: 1, byteOffset: plain, byteLength: count * stride, target, extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset, byteLength: c.length, byteStride: stride, count, mode, ...(filter ? { filter } : {}) } } };
  if (mode === 'ATTRIBUTES') v.byteStride = stride;
  plain += count * stride + (-(count * stride) & 3);
  return views.push(v) - 1;
};
const tight = (i, stride) => {   // stride へ詰めた生のデータ
  const a = acc[i], v = js.bufferViews[a.bufferView], el = SIZE[a.componentType] * NC[a.type], st = v.byteStride || el, o = (v.byteOffset || 0) + (a.byteOffset || 0);
  const out = new Uint8Array(a.count * stride);
  for (let k = 0; k < a.count; k++) out.set(bin.subarray(o + k * st, o + k * st + el), k * stride);
  return out;
};
// 同じ形の部品どうしは書き出しで配列を共有する: 並べ替えが要るので、使う数だけ控えを分ける
const used = new Set(), own = (i) => { if (!used.has(i)) { used.add(i); return i; } used.add(acc.push({ ...acc[i] }) - 1); return acc.length - 1; };
for (const m of js.meshes) for (const p of m.primitives) { p.indices = own(p.indices); for (const k of Object.keys(p.attributes)) p.attributes[k] = own(p.attributes[k]); for (const t of p.targets || []) for (const k of Object.keys(t)) t[k] = own(t[k]); }
const done = new Set();
for (const m of js.meshes) for (const p of m.primitives) {
  if (done.has(p.indices)) throw new Error('unsupported primitive: ' + m.name);
  const I = acc[p.indices], raw = tight(p.indices, SIZE[I.componentType]);
  const idx = I.componentType === 5125 ? new Uint32Array(raw.buffer) : Uint32Array.from(new Uint16Array(raw.buffer));
  const [remap, unique] = E.reorderMesh(idx, true, true);
  if (unique !== acc[p.attributes.POSITION].count) throw new Error('unused vertices: ' + m.name);
  for (const [k, i] of Object.entries(p.attributes)) {
    if (done.has(i)) throw new Error('shared accessor: ' + m.name + ' ' + k);
    done.add(i);
    const a = acc[i], stride = (SIZE[a.componentType] * NC[a.type] + 3) & ~3, src = tight(i, stride), dst = new Uint8Array(src.length);
    for (let v = 0; v < a.count; v++) dst.set(src.subarray(v * stride, (v + 1) * stride), remap[v] * stride);
    a.newView = pack(dst, a.count, stride, 'ATTRIBUTES', k === 'POSITION' ? 'EXPONENTIAL' : null, 34962);
  }
  for (const t of p.targets || []) for (const [k, i] of Object.entries(t)) {   // 表情の形: 差分も同じ並びへ
    if (done.has(i)) throw new Error('shared accessor: ' + m.name + ' target ' + k);
    const a = acc[i], stride = (SIZE[a.componentType] * NC[a.type] + 3) & ~3, src = tight(i, stride), dst = new Uint8Array(src.length);
    done.add(i);
    for (let v = 0; v < a.count; v++) dst.set(src.subarray(v * stride, (v + 1) * stride), remap[v] * stride);
    a.newView = pack(dst, a.count, stride, 'ATTRIBUTES', k === 'POSITION' ? 'EXPONENTIAL' : null, 34962);
  }
  const wide = unique > 65535, out = wide ? idx : Uint16Array.from(idx);
  I.componentType = wide ? 5125 : 5123; done.add(p.indices);
  I.newView = pack(new Uint8Array(out.buffer), idx.length, wide ? 4 : 2, 'TRIANGLES', null, 34963);
}
acc.forEach((a, i) => { if (!done.has(i)) a.newView = keep(Buffer.from(tight(i, SIZE[a.componentType] * NC[a.type]))); });
for (const im of js.images || []) { const v = js.bufferViews[im.bufferView]; im.bufferView = keep(Buffer.from(bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength))); }
for (const a of acc) { a.bufferView = a.newView; delete a.newView; delete a.byteOffset; }
js.bufferViews = views;
js.buffers = [{ byteLength: at }, { byteLength: plain, extensions: { EXT_meshopt_compression: { fallback: true } } }];
for (const k of ['extensionsUsed', 'extensionsRequired']) js[k] = [...new Set([...(js[k] || []), 'EXT_meshopt_compression'])].sort();
let j = Buffer.from(JSON.stringify(js)); j = Buffer.concat([j, Buffer.alloc(-j.length & 3, 0x20)]);
const head = Buffer.alloc(20), bh = Buffer.alloc(8);
head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + j.length + 8 + at, 8); head.writeUInt32LE(j.length, 12); head.write('JSON', 16);
bh.writeUInt32LE(at, 0); bh.write('BIN\0', 4);
fs.writeFileSync(OUT, Buffer.concat([head, j, bh, ...chunks]));
