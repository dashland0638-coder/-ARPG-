/* 酒場の人物(店主・鍛冶士・客)、加入前の影の旅人、立っている仲間の新しい姿の登録(CHARACTER-REBUILD-NEXT)。
   骨の無い、姿勢を焼いた GLB。tools/blender/nextgen/build_tavern.py が作り、render/tavern-folk.js が出す。
   Human が採用(2026-12-25、DEC-067 N-56)。?dev=1&costume=old で以前の姿。読めない時も以前の姿で出る */
import { nextLookOn, reviewNextRequested } from './character-costume.js';

const S = (o) => Object.freeze(Object.assign(o, { people: Object.freeze(o.people) }));
export const TAVERN_FOLK = Object.freeze({
  // 加入前の影の旅人は、客の一人として同じ組に入れる(ここだけ別の作り・別の質感にしない)
  folk: S({
    status: 'ready', url: 'models/characters/tavern/tavern_folk.glb', source: 'public/models/characters/tavern/tavern_folk.glb', bytes: 2105428, version: 'b142006ebf2f',
    people: { traveler: ['sit', 'stand'], barkeep: ['stand'], smith: ['stand'], scholar: ['sit'], hunter: ['sit'], carter: ['sit'] },
  }),
  cast: S({
    status: 'ready', url: 'models/characters/tavern/tavern_cast.glb', source: 'public/models/characters/tavern/tavern_cast.glb', bytes: 1776496, version: '0325c70f004e',
    people: { warrior: ['stand'], mage: ['stand'], archer: ['stand'], rogue: ['stand'] },
  }),
});
/* 出す時の倍率。GLB は以前の椅子に合わせて座り 0.82・立ち 0.90 に縮めて焼いてあるので、主人公と同じ寸法(1.0)へ戻す
   (2026-12-27 のご指示「人物はサイズ感を自キャラに合わせる」)。仲間の立ち姿は初めから 1.0。椅子・卓も同じだけ高くする */
export const FOLK_SCALE = Object.freeze({ folk: Object.freeze({ sit: 1 / 0.82, stand: 1 / 0.90 }), cast: Object.freeze({ stand: 1 }) });
/* 1 体の三角形・影の三角形と、1 組の容量の上限 */
export const TAVERN_FOLK_BUDGET = Object.freeze({ tris: 14100, shadowTris: 1500, bytes: 2_800_000, textureMax: 2048 });

export function folkDef(search, set){
  const d = TAVERN_FOLK[set];
  return d && (d.status === 'ready' ? nextLookOn(search) : reviewNextRequested(search)) ? d : null;
}

/* 歩く速さ(m/s)から脚の振り幅(rad)と、1 秒に進む位相。縮尺 k の体が 1 歩に進む距離に合わせる */
export function folkStride(speed, k = 1){
  const v = Math.max(0, speed);
  if(v < 0.05) return { amp: 0, rate: 0 };
  const amp = Math.min(0.46, 0.16 + 0.15 * v / k);
  return { amp, rate: Math.PI * v / (2 * 1.2 * k * Math.sin(amp)) };   // 1 周期(2π)= 2 歩 = 4 × 脚の長さ × sin(振り幅)
}
