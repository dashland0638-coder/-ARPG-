import test from 'node:test';
import assert from 'node:assert/strict';
import { MAP_OBJECTIVES } from '../../src/core/map-objective.js';
import { ORB_SEC, SEAL_DEVICES, SEAL_OPEN_DELAY, archAlpha, chipState, orbPos, pickBowl } from '../../src/core/seal-progress.js';
import { createSealDevice } from '../../src/render/seal-device.js';

test('受け皿の数は、倒す数と同じ。封の主の皿は、主がいる部屋に 1 つだけ', () => {
  for(const [id, d] of Object.entries(SEAL_DEVICES)){
    assert.equal(d.bowls.length, MAP_OBJECTIVES[id].need, id);
    assert.equal(d.bowls.filter(b => b.master).length, MAP_OBJECTIVES[id].master ? 1 : 0, id);
  }
});

test('倒す順番に関わらず、封の主は主の皿へ、全部で皿がちょうど埋まる', () => {
  const b = SEAL_DEVICES.manorDeep.bowls, m = b.findIndex(x => x.master);
  for(let when = 0; when < 4; when++){
    const taken = new Set();
    for(let i = 0; i < 4; i++){ const k = pickBowl(b, i === when, taken); assert.equal(k === m, i === when); assert.ok(!taken.has(k)); taken.add(k); }
    assert.equal(taken.size, 4); assert.equal(pickBowl(b, false, taken), -1);
  }
});

test('光は敵から皿へちょうど届き、扉はその後に開く', () => {
  assert.deepEqual(orbPos([1, 1, 1], [5, 3, 9], 0), [1, 1, 1]);
  orbPos([1, 1, 1], [5, 3, 9], 1).forEach((v, i) => assert.ok(Math.abs(v - [5, 3, 9][i]) < 1e-9));
  assert.ok(SEAL_OPEN_DELAY >= ORB_SEC && SEAL_OPEN_DELAY < 1.2);
});

test('アーチは入った直後に強く、戦闘中はほぼ消え、部屋の外では出ない', () => {
  const a = o => archAlpha({ inRoom: true, sinceEnter: 5, fighting: false, ...o });
  assert.ok(a({ sinceEnter: 0.5 }) > a({}) && a({}) > a({ fighting: true })); assert.ok(a({ fighting: true }) <= 0.1); assert.equal(a({ inRoom: false }), 0);
});

test('進行数は、終わっていない部屋の中と、増えた直後だけ出る', () => {
  assert.equal(chipState({ inRoom: true, need: 4, lit: 1, sinceGain: 9 }).show, true);
  assert.equal(chipState({ inRoom: true, need: 4, lit: 4, sinceGain: 9 }).show, false);
  assert.deepEqual(chipState({ inRoom: false, need: 4, lit: 2, sinceGain: 0.1 }), { show: true, strong: true, text: '2 / 4' });
});

test('装置: 光が届いてから火が灯り、やり直しで全部消える。点光源は無い', () => {
  const dev = createSealDevice(SEAL_DEVICES.manorDeep), env = { inRoom: true, sinceEnter: 1, fighting: false, master: [140, 2, 113], cam: { x: 140, y: 9, z: 95 } };
  dev.send([140, 1, 107], false); dev.update(0.3, env); assert.equal(dev.lit(), 0); assert.equal(dev.flying(), 1);
  assert.equal(dev.update(0.5, env), 1); assert.equal(dev.lit(), 1);
  [true, false, false].forEach(m => dev.send([140, 1, 110], m)); dev.update(1, env); assert.equal(dev.lit(), 4);
  dev.reset(); assert.equal(dev.lit(), 0);
  let light = 0; dev.group.traverse(o => { if(o.isLight) light++; }); assert.equal(light, 0);
  dev.dispose();
});
