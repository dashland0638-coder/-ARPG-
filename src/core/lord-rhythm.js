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
export const LORD_CLOAK = Object.freeze({ guarded: 0.55, open: 1.25, shifting: 0 });
export function lordCloakMul(en){
  if(en.lordState === 'split' || en.lordState === 'merge') return LORD_CLOAK.shifting;
  if(en.knockedDown || en.lordState === 'recover' || en.stunT > 0) return LORD_CLOAK.open;
  return LORD_CLOAK.guarded;
}

/* 影を見分ける(段階 2)。影が消え、プレイヤーを囲んで 3 つ立つ。本物は 1 つ。
   見分ける手がかり: 本物の足元だけに攻撃の印と影の円があり、主の手が本物を指す */
export const LORD_VEIL = Object.freeze({
  first: 1.2,        // 段階 2 に入ってから最初の一回まで(秒)
  every: 11,         // 次の一回まで
  sink: 0.55,        // 消える
  tell: 1.45,        // 3 つ立ってから振るまで
  radius: 4.3,       // プレイヤーからの距離(薙ぎの届く 5.0 より内側。立ち止まると当たる)
  fakes: 2,
  fakeHitR: 1.5,     // 偽物を斬れる体の大きさ
  counterPosture: 70,// 振る前に本物を斬った時の体勢の崩れ(最大 180)
  counterStun: 1.6,
});

export function lordVeilReady(en){
  return (en.phase || 1) === 2 && en.lordState === 'idle' && !(en.lordVeilCD > 0);
}

/* 3 つの立ち位置。anchor から radius の円の外へ出る組は、回して収める。
   戻り値 { real: {x,z}, turns: [偽物が本物から何ラジアン回った所に立つか] }。seed は 0..1 */
export function lordVeilSpots(center, anchor, limit, seed){
  const turn = Math.PI * 2 / (LORD_VEIL.fakes + 1), r = LORD_VEIL.radius;
  const turns = [];
  for(let i = 1; i <= LORD_VEIL.fakes; i++) turns.push(turn * i);
  let best = null, bestOut = Infinity;
  for(let i = 0; i < 12; i++){
    const a = (seed + i / 12) * Math.PI * 2, x = center.x + Math.sin(a) * r, z = center.z + Math.cos(a) * r;
    const out = Math.max(0, Math.hypot(x - anchor.x, z - anchor.z) - limit);
    if(out < bestOut){ bestOut = out; best = { x, z }; }
    if(out === 0) break;
  }
  return { real: best, turns };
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

/* 段階 3: 杖を 2 回続けて振る。2 回目は短い予兆、その後の隙は長い */
export const LORD_CHAIN = Object.freeze({ key: 'cane', telegraph: 0.5, recovery: 1.3 });
export function lordChains(en){ return (en.phase || 1) === 3 && en.lordAttack === LORD_CHAIN.key && !en.lordChained; }
