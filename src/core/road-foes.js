/* 道の敵の「近くで出す手」(GXR-002-6)。state・three.js に依存しない。

   以前の道の敵は、突進か射撃のどちらか 1 手だけだった。ここで全員に、近づいた時の手を足す。
   突進・射撃の AI と数値はそのまま残し、間合いに入った時だけ近接の器(core/enemy-profiles.js の
   予兆 → 振り抜き → 硬直)へ移る。だから床の印・順番待ち・潰し・体幹・処刑は、他の敵と同じ約束のまま効く。

   ■ 読み方の約束
     前へ細い印   … 噛みつき・頭突き。横へ避ける
     前へ広い印   … 薙ぎ。下がるか、振る前に崩す
     まわり全部   … 踏み鳴らし・尾の一回し。離れるしかない。予兆が長く、隙も長い
   どの手も予兆は 0.45 秒以上。同じ手は続けて 2 回まで(3 回目は必ず別の手) */
import { defineMeleeProfile, meleeAttackPlan, meleeProfile } from './enemy-profiles.js';

export const ROAD_TELL_MIN = 0.45;
export const NEAR_REPEAT_MAX = 2;      // 同じ手を続けてよい回数
const ALL = Math.PI;

const move = (key, telegraph, reach, halfAngle, damageMul, recovery, extra) => Object.assign(
  { key, telegraph, active: 0.14, recovery, reach, halfAngle, damageMul, hold: 0, sfx: 'swing', shake: 0.08, tellSfx: 'snarl' }, extra);
const stomp = (telegraph, reach, damageMul, recovery, extra) => move('stomp', telegraph, reach, ALL, damageMul, recovery,
  Object.assign({ hold: 0.25, sfx: 'groundBurst', shake: 0.16 }, extra));

/* 敵ごとの手。light = 基本の手、heavy = 大きい手(持たない敵は同じ手) */
const TABLE = {
  // 獣
  roadEater: { light: 'bite', heavy: 'bite', cd: 0.7, attacks: { bite: move('bite', 0.50, 2.1, 0.60, 0.75, 0.70, { lunge: 0.7 }) } },
  moorBeast: { light: 'bite', heavy: 'rip', cd: 0.6, attacks: {
    bite: move('bite', 0.45, 2.0, 0.55, 0.60, 0.50, { lunge: 0.8, followUp: 'rip' }),       // 噛んで、すぐ角で払う
    rip:  move('rip',  0.45, 2.1, 1.05, 0.60, 0.80) } },
  beast:     { light: 'rake', heavy: 'rake', cd: 0.7, attacks: { rake: move('rake', 0.55, 2.2, 1.05, 0.80, 0.75) } },
  bigBeast:  { light: 'rake', heavy: 'stomp', cd: 0.8, attacks: {
    rake: move('rake', 0.60, 2.5, 1.10, 0.85, 0.80), stomp: stomp(0.95, 3.2, 1.0, 1.10) } },
  rockFang:  { light: 'gore', heavy: 'stomp', cd: 0.8, attacks: {
    gore: move('gore', 0.65, 2.6, 0.85, 0.90, 0.90, { lunge: 0.8, sfx: 'bossSwing' }), stomp: stomp(1.00, 3.6, 1.1, 1.30) } },
  // 吐く獣: 近づかれたら尾で払う
  spitBeast: { light: 'tail', heavy: 'tail', cd: 1.6, attacks: { tail: move('tail', 0.55, 2.2, 1.30, 0.70, 0.90) } },
  spitter:   { light: 'tail', heavy: 'tail', cd: 1.5, attacks: { tail: move('tail', 0.52, 2.3, 1.30, 0.70, 0.85) } },
  // 水辺
  waterMob:  { light: 'bite', heavy: 'coil', cd: 0.7, attacks: {
    bite: move('bite', 0.50, 2.2, 0.60, 0.75, 0.65, { lunge: 0.6, tellSfx: 'slosh' }), coil: move('coil', 0.80, 2.7, ALL, 0.85, 1.00, { hold: 0.2, tellSfx: 'slosh' }) } },
  creeper:   { light: 'sweep', heavy: 'coil', cd: 0.8, attacks: {
    sweep: move('sweep', 0.65, 2.8, 1.25, 0.85, 0.85, { tellSfx: 'slosh' }), coil: move('coil', 0.95, 3.5, ALL, 1.0, 1.25, { hold: 0.25, tellSfx: 'slosh', shake: 0.14 }) } },
  greatEel:  { light: 'bite', heavy: 'coil', cd: 0.8, attacks: {
    bite: move('bite', 0.60, 3.0, 0.60, 0.90, 0.70, { lunge: 1.0, tellSfx: 'slosh', followUp: 'sweep' }),
    sweep: move('sweep', 0.60, 3.3, 1.25, 0.85, 1.00, { tellSfx: 'slosh' }),
    coil: move('coil', 1.05, 4.4, ALL, 1.05, 1.50, { hold: 0.25, tellSfx: 'slosh', shake: 0.16 }) } },
  // 石: 盾で突き、踏み鳴らす
  warden:    { light: 'bash', heavy: 'stomp', cd: 0.9, attacks: {
    bash: move('bash', 0.62, 2.3, 0.75, 0.80, 0.90, { lunge: 0.5, tellSfx: 'grind' }), stomp: stomp(1.00, 3.1, 1.0, 1.25, { tellSfx: 'grind' }) } },
  mossStone: { light: 'bash', heavy: 'stomp', cd: 0.9, attacks: {
    bash: move('bash', 0.68, 2.5, 0.75, 0.85, 0.95, { lunge: 0.5, tellSfx: 'grind' }), stomp: stomp(1.05, 3.6, 1.05, 1.40, { tellSfx: 'grind' }) } },
  oldGuardian: { light: 'bash', heavy: 'stomp', cd: 0.9, attacks: {
    bash: move('bash', 0.70, 3.0, 0.80, 0.85, 0.80, { lunge: 0.6, tellSfx: 'grind', followUp: 'sweep' }),
    sweep: move('sweep', 0.60, 3.2, 1.30, 0.80, 1.00, { tellSfx: 'grind' }),   // 盾で突いた後、枝角で薙ぐ
    stomp: stomp(1.10, 4.4, 1.05, 1.60, { tellSfx: 'grind' }) } },
  // 高原の大角: 段階 1 は角の突き上げだけ(bigHornCalm)、段階 2 から踏み鳴らしが加わる
  bigHornCalm: { light: 'gore', heavy: 'gore', cd: 0.9, attacks: { gore: move('gore', 0.70, 3.2, 0.85, 0.80, 1.00, { lunge: 0.8, sfx: 'bossSwing' }) } },
  bigHorn: { light: 'gore', heavy: 'stomp', cd: 0.8, attacks: {
    gore: move('gore', 0.65, 3.2, 0.85, 0.80, 0.90, { lunge: 0.8, sfx: 'bossSwing' }), stomp: stomp(1.00, 4.4, 1.0, 1.40) } },
};

export const ROAD_NEAR_KINDS = Object.freeze(Object.keys(TABLE));
export const roadNearKind = (kind) => (TABLE[kind] ? 'road_' + kind : null);
for (const k of ROAD_NEAR_KINDS) {
  const t = TABLE[k];
  defineMeleeProfile('road_' + k, { attacks: t.attacks, light: t.light, heavy: t.heavy, heavyCooldown: 3.5, attackCooldown: t.cd, detectRange: 6, approachFactor: 0.8 });
}

/* 近くの手を始める距離。塗りの外から届かない手を振らないよう、届く所より少し内側 */
export const nearStart = (plan) => plan.reach * 0.86 + (plan.lunge || 0) * 0.8;

/* 今、近くの手を出すか。出すならその名前、出さない(突進・射撃に任せる)なら null。
   hist = 直前までの手の並び(新しい物が後ろ。突進・射撃は 'far')。状態は書かない */
export function roadNearChoice(meleeKind, dist, hist) {
  const prof = meleeProfile(meleeKind);
  const light = meleeAttackPlan(meleeKind, prof.light), heavy = meleeAttackPlan(meleeKind, prof.heavy);
  const h = hist || [], run = (k) => { let n = 0; for (let i = h.length - 1; i >= 0 && h[i] === k; i--) n++; return n; };
  const nearRun = (() => { let n = 0; for (let i = h.length - 1; i >= 0 && h[i] !== 'far'; i--) n++; return n; })();
  if (!(dist <= Math.max(nearStart(light), nearStart(heavy)))) return null;
  if (nearRun >= (heavy === light ? NEAR_REPEAT_MAX : NEAR_REPEAT_MAX + 1)) return null;   // 近い手ばかりにしない。一度突進・射撃を挟む
  // 大きい手は、基本の手を見せた後に一度だけ
  if (heavy !== light && h[h.length - 1] === light.key && dist <= nearStart(heavy)) return heavy.key;
  if (dist <= nearStart(light) && run(light.key) < NEAR_REPEAT_MAX) return light.key;
  return null;
}
export function pushMove(hist, key) {
  const h = hist || [];
  h.push(key);
  if (h.length > 6) h.shift();
  return h;
}
