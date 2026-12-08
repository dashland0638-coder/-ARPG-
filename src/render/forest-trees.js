/* 森の木の描画(ENVIRONMENT-FIX-001)。core/mansion-forest.js の木の配置を、区画ごとの InstancedMesh で描く。

   以前は木 1 本ごとに Group + 幹・葉の 2 メッシュを作り、形(CylinderGeometry / ConeGeometry)も 1 本ごとに新しく作っていた
   (森の洋館の外の森だけで 500 を超えるメッシュ・1000 を超える形)。ここでは:
   ・形は幹 1・葉(円錐)1 の 2 つだけを共有し(岩は makeForestRocks の 1 つ)、大きさは各木の行列(拡大)で変える。
     枯れ木も同じ円錐の形を細く・灰褐色にして描く(専用の形は持たない)
   ・葉の色(3 段 × 木の種類)はインスタンスの色で持つ(材質は幹 1・葉 1 の 2 つ)
   ・区画(TILE m 四方)ごとに 1 組の InstancedMesh にまとめ、視錐台カリングを区画単位で効かせる
   ・影は落とさない(以前と同じ)。点光源は使わない

   返す: { objects: [InstancedMesh...], count: 木の数, dispose() } */
import * as THREE from 'three';

const TILE = 22;
// 葉の色: pine(穏やかな森)/ dark(森の奥)/ dead(枯れた木 = 灰褐色の細い円錐)
const LEAF_TONES = {
  pine: [0x2a5a34, 0x31653b, 0x386e42],
  dark: [0x1a3a26, 0x1f4229, 0x173322],
  dead: [0x3a342c, 0x332e27, 0x2c2822],
};
const TRUNK_TONES = { pine: 0x45301e, dark: 0x3a2a1a, dead: 0x4a4238 };

let shared = null;
function sharedAssets(){
  if(shared) return shared;
  /* 幹は上下の蓋を持たない 6 角(上は葉、下は地面に隠れる)。1 本 12 三角形(以前は 7 角 + 蓋で 28) */
  const trunk = new THREE.CylinderGeometry(0.16, 0.26, 1, 6, 1, true);
  trunk.translate(0, 0.5, 0);                     // 根元が原点(高さは y の拡大)
  const leaf = new THREE.ConeGeometry(1, 1, 8);   // 中心が原点(半径・高さは拡大)
  const rock = new THREE.DodecahedronGeometry(1, 0);
  shared = {
    trunk, leaf, rock,
    rockMat: new THREE.MeshStandardMaterial({ color: 0x54504a, roughness: 1 }),
    trunkMat: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }),
    leafMat: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }),
  };
  return shared;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const _up = new THREE.Vector3(0, 1, 0);

/* trees: core/mansion-forest.js の木の配列。opts.name = 区画の名前の頭 */
export function makeForestTrees(trees, opts){
  opts = opts || {};
  const A = sharedAssets();
  const tiles = new Map();
  for(const t of trees){
    const key = Math.floor(t.x / TILE) + ',' + Math.floor(t.z / TILE);
    if(!tiles.has(key)) tiles.set(key, []);
    tiles.get(key).push(t);
  }
  const objects = [];
  for(const [key, list] of tiles){
    const trunks = new THREE.InstancedMesh(A.trunk, A.trunkMat, list.length);
    const leaves = new THREE.InstancedMesh(A.leaf, A.leafMat, list.length);
    list.forEach((t, i) => {
      _q.setFromAxisAngle(_up, t.rot || 0);
      _m.compose(_p.set(t.x, 0, t.z), _q, _s.set(1, t.h, 1));
      trunks.setMatrixAt(i, _m);
      trunks.setColorAt(i, _c.setHex(TRUNK_TONES[t.kind] || TRUNK_TONES.pine));
      _m.compose(_p.set(t.x, t.h + t.ch * 0.46, t.z), _q, _s.set(t.r, t.ch, t.r));
      leaves.setMatrixAt(i, _m);
      const tones = LEAF_TONES[t.kind] || LEAF_TONES.pine;
      leaves.setColorAt(i, _c.setHex(tones[(t.tone | 0) % tones.length]));
    });
    for(const im of [trunks, leaves]){
      im.instanceMatrix.needsUpdate = true;
      if(im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();        // 区画の範囲(カリングを区画単位で効かせる)
      im.castShadow = false; im.receiveShadow = false;
      im.name = (opts.name || 'forest') + ':' + key;
      im.userData.forestTrees = true;
      im.userData.noOutline = true;
      objects.push(im);
    }
  }
  return {
    objects,
    count: trees.length,
    // 区画ごとのインスタンスの容れ物だけを捨てる(共有の形・材質は残す。次に森を建てる時にそのまま使う)
    dispose(){ objects.forEach(o => o.dispose && o.dispose()); },
  };
}

/* 道端の岩。rocks = [{x, z, s(大きさ), rx, ry, rz}]。区画ごとに 1 つの InstancedMesh(以前は岩 1 つごとに形を作っていた) */
const _e = new THREE.Euler();
export function makeForestRocks(rocks, opts){
  opts = opts || {};
  const A = sharedAssets();
  const tiles = new Map();
  for(const r of rocks){
    const key = Math.floor(r.x / TILE) + ',' + Math.floor(r.z / TILE);
    if(!tiles.has(key)) tiles.set(key, []);
    tiles.get(key).push(r);
  }
  const objects = [];
  for(const [key, list] of tiles){
    const im = new THREE.InstancedMesh(A.rock, A.rockMat, list.length);
    list.forEach((r, i) => {
      _q.setFromEuler(_e.set(r.rx || 0, r.ry || 0, r.rz || 0));
      _m.compose(_p.set(r.x, (r.y !== undefined ? r.y : r.s * 0.4), r.z), _q, _s.set(r.s, r.s, r.s));
      im.setMatrixAt(i, _m);
    });
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    im.castShadow = false; im.receiveShadow = true;
    im.name = (opts.name || 'forestRocks') + ':' + key;
    objects.push(im);
  }
  return { objects, count: rocks.length, dispose(){ objects.forEach(o => o.dispose && o.dispose()); } };
}

/* 共有の形・材質(事前準備・破棄しない一覧に載せる時用) */
export function forestTreeSharedAssets(){ return sharedAssets(); }
