import test from 'node:test';
import assert from 'node:assert/strict';
import { hitReaction, reactionAt, replacesReaction, BUSY } from '../../src/core/hit-reaction.js';
import { MATERIAL_HIT, materialHit, weaponTouch } from '../../src/core/hit-material.js';
import { slashPath } from '../../src/core/slash-arc.js';
import { resolveImpact } from '../../src/core/vfx-profiles.js';
import { LIGHT, MEDIUM, HEAVY } from '../../src/core/hit-weight.js';

/* 敵は原点で +z を向き、攻撃者は +z 側から敵(-z)を向いて振る */
const front = { toward: { x: 0, z: 1 }, facing: Math.PI, yaw: 0 };
const clip = c => slashPath('warrior', c, false);

test('正面からの一撃は後ろへ、背中からは前へ流れる', () => {
  assert.ok(hitReaction({ ...front, level: MEDIUM }).pz < -0.9);
  assert.ok(hitReaction({ ...front, yaw: Math.PI, level: MEDIUM }).pz > 0.9);
});

test('横なぎは刃の進む向きへねじれる。1 段目と 2 段目で反対になる', () => {
  const a = hitReaction({ ...front, path: clip('basic') }), b = hitReaction({ ...front, path: clip('basic2') });
  assert.ok(a.px * b.px < 0 && a.twist * b.twist < 0);
  assert.equal(Math.sign(a.twist), Math.sign(a.px), '正面を押された側へ回る');
  // 攻撃者の右(facing π では -x)へ進む刃なら、敵も世界の -x へ流れる
  const right = clip('basic').dir > 0 ? a : b;
  assert.ok(right.px < 0);
});

test('振り下ろしは沈んで前へ折れ、突きは後ろへ押されて折れる', () => {
  const d = hitReaction({ ...front, path: clip('basic4') }), t = hitReaction({ ...front, path: slashPath('warrior', 'altBasic', true) });
  const s = hitReaction({ ...front, path: clip('basic') });
  assert.ok(d.drop > s.drop && d.fold > t.fold && t.fold > s.fold);
  assert.ok(t.pz < d.pz);
  assert.equal(t.twist, 0);
});

test('重いほど深く長い。強い敵と、攻撃の最中の敵は浅い。ボスは動かない', () => {
  const at = o => hitReaction({ ...front, ...o }), [l, m, h] = [LIGHT, MEDIUM, HEAVY].map(level => at({ level }));
  assert.ok(l.depth < m.depth && m.depth < h.depth && l.dur < m.dur && m.dur < h.dur);
  const st = at({ level: HEAVY, stagger: true });
  assert.ok(st.depth > h.depth && st.dur > h.dur && st.drop > h.drop);
  assert.ok(at({ level: HEAVY, tier: 'elite' }).depth < m.depth);
  assert.equal(at({ level: HEAVY, tier: 'boss' }).depth, 0);
  assert.ok(Math.abs(at({ level: HEAVY, busy: true }).depth - h.depth * BUSY) < 1e-9);
});

test('0.05 秒で一番深くなり、滑らかに戻って終わる', () => {
  const r = hitReaction({ ...front, level: HEAVY });
  let last = 0, max = 0;
  for (let i = 0; i <= 120; i++) { r.t = r.dur * i / 120; const v = reactionAt(r); assert.ok(v >= 0 && v <= 1); if (r.t > 0.2) assert.ok(v <= last + 1e-9); last = v; max = Math.max(max, v); }
  assert.equal(max, 1); assert.equal(last, 0); assert.equal(reactionAt(null), 0);
});

test('崩れている途中に軽い一撃を当てても、立ち直って見えない', () => {
  const st = hitReaction({ ...front, level: HEAVY, stagger: true }); st.t = 0.1;
  assert.equal(replacesReaction(st, hitReaction({ ...front, level: LIGHT })), false);
  st.t = st.dur * 0.97;
  assert.equal(replacesReaction(st, hitReaction({ ...front, level: LIGHT })), true);
  assert.equal(replacesReaction(null, hitReaction({ ...front, tier: 'boss' })), false);
});

test('相手の材質で散る物が変わる。盾で弾いた時と仲間の一撃には足さない', () => {
  const at = (material, o) => resolveImpact({ classKey: 'warrior', weight: 1, qualityIdx: 2, material, ...o });
  assert.ok(at('stone').chips > at('flesh').chips && at('flesh').chips > 0);
  assert.equal(at('ghost').fromElement, 'shadow'); assert.equal(at('ghost').chips, 0);
  assert.ok(at('metal').streaks > at('stone').streaks);
  for (const p of [at('stone', { guard: true }), at('stone', { isAlly: true }), at(undefined)]) assert.ok(!p.chips && !p.fromMotes);
  assert.equal(at(undefined).streaks, at('知らない材質').streaks);
  // 負荷: 一撃で足す数の上限(決め・会心・処刑の重なり)
  for (const k of Object.keys(MATERIAL_HIT)) { const p = at(k, { weight: 2.2, isFinish: true, isCrit: true }); assert.ok((p.chips || 0) + (p.fromMotes || 0) <= 12, k); }
  assert.equal(materialHit(undefined), null);
});

test('武器の当たり方: 大剣は斬る、槍は突く、特大剣は叩き割る', () => {
  assert.equal(weaponTouch('warrior', false), 'cleave');
  assert.equal(weaponTouch('warrior', true), 'pierce');
  assert.equal(weaponTouch('battleKnight', true), 'crush');
  assert.equal(weaponTouch('mage', false), 'magic');
});
