// 崩しの一撃と押し勝ち(GXR-002-3・002-4、DEC-079)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../../src/core/break-attack.js';
import { BASE_STAGGER_GAIN, MOB_POSTURE_BASE, MOB_POSTURE_STRONG, PUNISH_WINDUP_MUL } from '../../src/core/stagger-math.js';
import { bigFlinchInterrupt } from '../../src/core/enemy-tier.js';
import { CLIP_IMPACT_FRAC } from '../../src/core/swing-timing.js';

test('押し続け・連打では崩しにならず、一拍置いた時だけ受け付ける', () => {
  const cd = 0.52, at = s => B.breakOpen(B.breakTimer(cd) - s);   // s = 通常攻撃を出してからの秒数
  assert.equal(at(cd), false, '長押しの次の一撃');
  assert.equal(at(cd + 0.15), false, '1 秒に 6 回の連打');
  assert.equal(at(cd + 0.2), true);
  assert.equal(at(cd + 0.9), true);
  assert.equal(at(cd + 0.96), false, '間が空きすぎた');
  assert.equal(B.breakOpen(0), false);
  assert.equal(B.breakLeft(B.breakTimer(cd) - cd), 0);
  assert.ok(B.breakLeft(B.breakTimer(cd) - cd - 0.2) > 0.9);
});
test('遅くて重い: 通常の一撃より遅く届き、体幹は決めの倍を超える', () => {
  assert.ok(Math.abs(CLIP_IMPACT_FRAC.warrior.basic4 * B.BREAK_DUR - B.BREAK_HIT) < 0.01, '刃が届く瞬間に当たる');
  assert.ok(B.BREAK_HIT > CLIP_IMPACT_FRAC.warrior.basic4 * 0.5);
  assert.ok(B.BREAK_STAGGER > 1.6 * 2 && B.BREAK_HIT < B.BREAK_DUR);
});
test('剣士の崩しは、予兆中の通常の敵を一撃でダウンさせ、強敵は 2 回で崩す', () => {
  const g = BASE_STAGGER_GAIN * 1.3 * B.BREAK_STAGGER * PUNISH_WINDUP_MUL;
  assert.ok(g >= MOB_POSTURE_BASE);
  assert.ok(g < MOB_POSTURE_STRONG && g * 2 >= MOB_POSTURE_STRONG);
});
test('押し勝ち: 剣士が、予兆中に、崩しを当てた時だけ。名のある敵とボスの攻撃は潰れない', () => {
  const on = { breaker: true, warrior: true, midWindup: true };
  for (const k of Object.keys(on)) assert.equal(B.pushOutcome({}, { ...on, [k]: false }), null, k);
  assert.equal(B.pushOutcome({}, on).cancel, true);
  assert.equal(B.pushOutcome({ strongMob: true }, on).cancel, true);
  for (const en of [{ strongMob: true, midbossName: '名' }, { isBoss: true }]) {
    const p = B.pushOutcome(en, on);
    assert.equal(p.cancel, false); assert.ok(p.staggerMul > 1);
  }
});
test('強敵の攻撃は、押し勝ちの時だけ潰れる(普通の大怯みでは潰れないまま)', () => {
  const en = { strongMob: true, chargeState: 'telegraph' };
  assert.equal(bigFlinchInterrupt(en).interrupt, false);
  assert.deepEqual([bigFlinchInterrupt(en, true).interrupt, bigFlinchInterrupt(en, true).cancelWindup], [true, true]);
});
