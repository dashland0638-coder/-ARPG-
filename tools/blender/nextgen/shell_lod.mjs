/* 武器の輪郭線・壁越しの影の殻だけに使う、粗い面の並びを GLB に足す(install_review.py の前に、pack.py の出力へ)。
     node shell_lod.mjs packed.glb 武器のノード名 目標の三角形
   頂点・見える武器はそのまま。面の番号(Uint16、base64)だけをノードの extras.sf_shell へ書く
   (20-character-costume.js dressCostumeWeapon が読む)。1 キャラクター 35,000 三角形の上限(DEC-048 E-2)を守るため */
import fs from 'node:fs';
import { MeshoptDecoder as D, MeshoptSimplifier as M } from 'meshoptimizer';

const [file, name, target] = process.argv.slice(2), buf = fs.readFileSync(file);
const n = buf.readUInt32LE(12), js = JSON.parse(buf.subarray(20, 20 + n).toString('utf8')), rest = buf.subarray(20 + n), bin = rest.subarray(8);
await D.ready; await M.ready;
const read = i => {
  const a = js.accessors[i], x = js.bufferViews[a.bufferView].extensions.EXT_meshopt_compression, out = new Uint8Array(x.count * x.byteStride);
  D.decodeGltfBuffer(out, x.count, x.byteStride, bin.subarray(x.byteOffset || 0, (x.byteOffset || 0) + x.byteLength), x.mode, x.filter);
  return [a, out.buffer];
};
const node = js.nodes.find(o => o.name === name), p = js.meshes[node.mesh].primitives[0];
const [P, pos] = read(p.attributes.POSITION), [I, raw] = read(p.indices);
if (P.componentType !== 5126 || I.componentType !== 5123) throw new Error('unexpected component type');
const [idx, err] = M.simplify(Uint32Array.from(new Uint16Array(raw)), new Float32Array(pos), 3, target * 3, 0.05, []);
node.extras = { ...(node.extras || {}), sf_shell: Buffer.from(Uint16Array.from(idx).buffer).toString('base64') };
let j = Buffer.from(JSON.stringify(js)); j = Buffer.concat([j, Buffer.alloc(-j.length & 3, 0x20)]);
const head = Buffer.from(buf.subarray(0, 20)); head.writeUInt32LE(20 + j.length + rest.length, 8); head.writeUInt32LE(j.length, 12);
fs.writeFileSync(file, Buffer.concat([head, j, rest]));
console.log(name, I.count / 3, '->', idx.length / 3, 'triangles, error', err.toFixed(4));
