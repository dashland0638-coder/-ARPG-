// 音の鳴る場所 → 左右と大きさ(GXR-008-1、DEC-077)
//
// 敵・仲間・物が出す音を、画面の左右と距離に合わせて聞かせる。自分の攻撃・回避・被弾、UI、知らせの音は
// 場所を渡さない(いつも中央・元の大きさ)。純粋関数(tests/unit/sound-space.test.js)。

export const SOUND_NEAR = 6;        // この距離までは元の大きさ
export const SOUND_FALL = 14;       // ここから 14m 遠ざかるごとに、おおむね半分へ
export const SOUND_FLOOR = 0.2;     // 遠くてもこれより小さくしない(画面の外の敵に気づけるように)
export const PAN_RANGE = 12;        // 真横 12m で、いちばん端
export const PAN_MAX = 0.7;         // 片耳だけにはしない(イヤホンで片側が無音になると不快なため)
export const OTHER_FLOOR_DY = 3.5;  // これより高さが違えば別の階
export const OTHER_FLOOR_GAIN = 0.4;

/* pos {x,y,z}、ear {x,y,z,rx,rz}(聞き手 = 自キャラの位置と、画面の右の向き)。
   戻り値 {pan: -PAN_MAX〜PAN_MAX, gain: 0〜1}。位置が分からない時は null(中央・元の大きさで鳴らす) */
export function placeSound(pos, ear){
  if(!pos || !ear) return null;
  const dx = pos.x - ear.x, dz = pos.z - ear.z;
  if(!Number.isFinite(dx) || !Number.isFinite(dz)) return null;
  const n = Math.hypot(ear.rx, ear.rz);
  const side = n > 1e-6 ? (dx * ear.rx + dz * ear.rz) / n : 0;
  const pan = Math.max(-1, Math.min(1, side / PAN_RANGE)) * PAN_MAX;
  const far = Math.max(0, Math.hypot(dx, dz) - SOUND_NEAR);
  let gain = Math.max(SOUND_FLOOR, 1 / (1 + far / SOUND_FALL));
  if(Number.isFinite(pos.y) && Number.isFinite(ear.y) && Math.abs(pos.y - ear.y) > OTHER_FLOOR_DY) gain *= OTHER_FLOOR_GAIN;
  return { pan, gain };
}
