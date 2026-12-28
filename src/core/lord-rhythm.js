/* 館の主の戦いのリズム(GXR-002-7、DEC-083)。state・three.js に依存しない。
   攻撃の表と段階の閾値は core/mansion-enemies.js。ここは「段階を飛ばさない」「隙を斬ると深く入る」「影を見分ける」の 3 つを決める */
import { LORD_PHASE2_HP_RATIO, LORD_PHASE3_HP_RATIO } from './mansion-enemies.js';

/* 段階を飛ばさない: 次の段階へ移るまで、HP は区切りより下がらない。戻り値は実際に減らす量 */
export function lordHoldDamage(en, amount){
  const ratio = { 1: LORD_PHASE2_HP_RATIO, 2: LORD_PHASE3_HP_RATIO }[en.phase || 1];
  if(!ratio) return amount;
  const floor = Math.ceil(en.hpMax * ratio) - 1;   // 区切りを 1 だけ下回って止まる(段階の判定 lordPhaseFor は「以下」)
  return Math.max(0, Math.min(amount, en.hp - floor));
}

/* 影の衣: 立っている間は浅く、攻撃の後の隙・崩れている間は深く入る。離れる・戻る間は通らない */
export const LORD_CLOAK = Object.freeze({ guarded: 0.35, open: 1.3, shifting: 0 });
export function lordCloakMul(en){
  if(en.lordState === 'split' || en.lordState === 'merge') return LORD_CLOAK.shifting;
  if(en.knockedDown || en.lordState === 'recover' || en.stunT > 0) return LORD_CLOAK.open;
  return LORD_CLOAK.guarded;
}

/* 体勢の崩れ: 影をまとう相手をただ斬っても崩れにくい。隙・崩しの一撃・見切り直後の反撃はそのまま通る。
   館の主は「崩す → 処刑(最大体力の 18%)」で決まるので、戦いの長さは体力でなくここで決める */
export const LORD_POSTURE_GUARDED = 0.4;
export function lordPostureMul(en, { breaker = false, counter = false } = {}){
  return breaker || counter || lordCloakMul(en) === LORD_CLOAK.open ? 1 : LORD_POSTURE_GUARDED;
}

/* 影を見分ける(段階 2)。影が消え、プレイヤーの前に 3 つ立つ。本物は 1 つ。
   見分ける手がかり: 本物の足元だけに攻撃の印と影の円があり、主の手が本物を指す */
export const LORD_VEIL = Object.freeze({
  first: 1.2,        // 段階 2 に入ってから最初の一回まで(秒)
  every: 6.5,         // 次の一回まで
  sink: 0.55,        // 消える
  tell: 1.45,        // 3 つ立ってから振るまで
  radius: 4.3,       // プレイヤーからの距離(薙ぎの届く 5.0 より内側。立ち止まると当たる)
  fakes: 2,
  bodyDist: 5.6,     // 主はこの距離まで寄る(指す手が画に入る)
  camMax: 1.7,       // 3 つ立っている間、カメラを引いてよい上限(主と影の全部を入れる)
  fakeHitR: 1.5,     // 偽物を斬れる体の大きさ
  counterPosture: 70,// 振る前に本物を斬った時の体勢の崩れ(最大 180)
  counterStun: 1.6,
});

export function lordVeilReady(en){
  return (en.phase || 1) === 2 && en.lordState === 'idle' && !(en.lordVeilCD > 0);
}

/* 3 つの立ち位置。主のいる向き(toBody)を正面に、扇に並べる(プレイヤーの背中 = カメラの側には立たせない。
   正面は空けて、主の指す手を見せる)。角度は度、left が真なら左右を入れ替える */
export const LORD_VEIL_FAN = Object.freeze([-88, -34, 88]);
const DEG = Math.PI / 180;
/* 戻り値 { real: {x,z}, turns: [偽物が本物から何ラジアン回った所に立つか] }。pick は本物の番号(0..2)。
   その場所が部屋(home から limit)の外なら、中に入る番号へ替える */
export function lordVeilSpots(center, toBody, home, limit, pick, left){
  const fan = LORD_VEIL_FAN.map(d => (left ? -d : d) * DEG), r = LORD_VEIL.radius;
  const at = i => ({ x: center.x + Math.sin(toBody + fan[i]) * r, z: center.z + Math.cos(toBody + fan[i]) * r });
  const out = i => { const p = at(i); return Math.max(0, Math.hypot(p.x - home.x, p.z - home.z) - limit); };
  let n = pick;
  for(let k = 1; k < 3 && out(n) > 0; k++) if(out((pick + k) % 3) < out(n)) n = (pick + k) % 3;
  return { real: at(n), turns: fan.map((a, i) => i === n ? null : a - fan[n]).filter(a => a !== null) };
}
/* 影が消えている間に、主も見える所まで寄る(遠い時だけ) */
export function lordBodySpot(center, body){
  const dx = body.x - center.x, dz = body.z - center.z, d = Math.hypot(dx, dz) || 1, k = Math.min(1, LORD_VEIL.bodyDist / d);
  return { x: center.x + dx * k, z: center.z + dz * k };
}

/* 偽物の世界での位置: 本物を中心(center)のまわりに回した所 */
export function lordFakeAt(center, real, turn){
  const dx = real.x - center.x, dz = real.z - center.z, c = Math.cos(turn), s = Math.sin(turn);
  return { x: center.x + dx * c + dz * s, z: center.z - dx * s + dz * c };
}

/* 振っている武器が偽物に届いたか */
export function lordFakeStruck(fake, from, facing, reach){
  const dx = fake.x - from.x, dz = fake.z - from.z, d = Math.hypot(dx, dz);
  if(d > reach + LORD_VEIL.fakeHitR) return false;
  const off = Math.atan2(Math.sin(Math.atan2(dx, dz) - facing), Math.cos(Math.atan2(dx, dz) - facing));
  return Math.abs(off) < 1.0 || d < LORD_VEIL.fakeHitR;
}

/* 段階 3(見せ場): 杖を 2 回続けて振り、影が遅れてなぞる。撃ち終えると杖に寄りかかり、一番長い隙を見せる。
   opening: 融合の直後に他の手を控える秒数。必ず杖の間合いへ詰めて、この連撃から始まる */
export const LORD_CHAIN = Object.freeze({ key: 'cane', telegraph: 0.55, recovery: 2.0, opening: Object.freeze({ sweep: 5, lash: 6, bolt: 7 }) });
export function lordChains(en){ return (en.phase || 1) === 3 && en.lordAttack === LORD_CHAIN.key && !en.lordChained; }
