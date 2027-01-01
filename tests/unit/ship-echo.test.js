/* GXR-009-1: 幽霊船のループの幻影。台本の規則と、進行に触れないこと */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { shipEchoScene, echoMirror, echoTrack, echoScenery, echoNooks, trailingSteps, ECHO_LAG, ECHO_PLACE, ECHO_LAMPS_MAX, OMEN_ROOMS } from '../../src/core/ship-echo.js';
import { GS_ROOMS, GS_ARRIVALS, GS_PASSAGES, gsRoomById } from '../../src/core/ghostship-map.js';

const part = fs.readFileSync(new URL('../../src/legacy/parts/30-ship-echo.js', import.meta.url), 'utf8');
const code = part.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');

test('幻影は帰れなくなった後の 3 部屋だけ。往路・深部・撃破後と、その部屋の会話の前には出ない', () => {
  for(const phase of ['pre', 'post', 'released']) for(const loopDone of [false, true]) for(const r of GS_ROOMS){
    const s = shipEchoScene({ phase, loopDone, roomId: r.id, ready: true });
    assert.equal(!!s, phase === 'post' && ['xQuarters', 'xMess', 'xBilge'].includes(r.id), `${phase} ${r.id}`);
    assert.equal(shipEchoScene({ phase, loopDone, roomId: r.id, ready: false }), null);
  }
});

test('順番: 向こうに立つ → 半拍遅れて動く → ループの後だけ自分の姿', () => {
  const at = (roomId, loopDone) => shipEchoScene({ phase: 'post', loopDone, roomId, ready: true });
  assert.deepEqual(at('xQuarters', false), { who: 'ally', move: 'stand' });
  assert.deepEqual(at('xMess', false), { who: 'ally', move: 'lag' });
  assert.deepEqual(at('xBilge', false), { who: 'ally', move: 'lag' });
  assert.deepEqual(at('xBilge', true), { who: 'self', move: 'lag' });
});

test('反対側は、横でも縦でも、いつも部屋の中。ループで着く所からは現れる距離があり、画面から出るほど離れない', () => {
  for(const [name, p] of Object.entries(ECHO_PLACE)){
    for(const id of ['xQuarters', 'xMess', 'xBilge']){
      const r = gsRoomById(id);
      for(let x = r.x0; x <= r.x1; x += 1) for(let z = r.z0; z <= r.z1; z += 2){
        const m = echoMirror(id, x, z, p);
        assert.ok(m.x > r.x0 + 1 && m.x < r.x1 - 1 && m.z > r.z0 + 1 && m.z < r.z1 - 1);
      }
    }
    const a = GS_ARRIVALS.xBilgeFar, m = echoMirror('xBilge', a.x, a.z, p);
    assert.ok(Math.hypot(m.x - a.x, m.z - a.z) > p.show, name);
    assert.ok(Math.abs(m.x - a.x) <= (name === 'tall' ? 3.5 : 6.5), name);
    assert.ok(p.near < p.show, '現れてすぐ消えない');
  }
});

test('ずれは半拍。足音は、長く歩いた後ほど一歩多く残る(最大 2 歩)', () => {
  const tr = []; let p;
  for(let t = 0; t <= 2; t += 0.1) p = echoTrack(tr, t, { x: t * 4, z: 0, yaw: 0 });
  assert.ok(Math.abs(p.x - (2 - ECHO_LAG) * 4) < 0.5, String(p.x));
  assert.ok(tr.length < 10, '古い位置を溜めない');
  assert.deepEqual([0.3, 1.5, 9].map(trailingSteps), [0, 1, 2]);
  for(const id of OMEN_ROOMS) assert.ok(gsRoomById(id), id);
});

test('景色: 戻るたびに灯が一つ増え、椅子の向きが変わる。通路・到着点をふさがない', () => {
  for(const id of echoNooks()){
    const r = gsRoomById(id), a = echoScenery(id, 1), b = echoScenery(id, 2);
    assert.equal(b.lamps.length, a.lamps.length + 1);
    assert.notEqual(a.stool.yaw, b.stool.yaw);
    assert.equal(echoScenery(id, 99).lamps.length, ECHO_LAMPS_MAX);
    const near = (o, d) => [...a.lamps, a.stool].every(l => Math.hypot(l.x - o.x, l.z - o.z) > d);
    for(const p of GS_PASSAGES.filter(p => p.room === id)) assert.ok(near(p, 1.5), `${id} ${p.id}`);
    for(const v of Object.values(GS_ARRIVALS).filter(v => v.room === id)) assert.ok(near(v, 1.5));
    for(const l of echoScenery(id, 9).lamps) assert.ok(l.x > r.x0 && l.x < r.x1 && l.z > r.z0 && l.z < r.z1);
  }
  assert.equal(echoScenery('gsMess', 1), null);
});

test('幻影は進行・戦闘・保存に書かない', () => {
  assert.ok(!/(?<![.\w])(gsFlags|gsEvents|gsSpawned|gsRoomEntered|state|guestCompanion)(\.\w+|\[[^\]]+\])*\s*(=(?!=)|\+\+|--|\+=|-=)/.test(code), '読むだけ');
  assert.ok(!/enemies\.(push|splice)|walls\.push|persist|saveGame|registerProximityEvent|localStorage|damagePlayer|hitEnemy/.test(code));
  const ship = fs.readFileSync(new URL('../../src/legacy/parts/14-dungeon-ghostship.js', import.meta.url), 'utf8');
  assert.equal((ship.match(/shipEcho|ShipEcho/g) || []).length, 3, '船の側は、宣言・更新・片付けの 3 か所だけ。進行は幻影を見ない');
});
