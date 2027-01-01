import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { wallFaces, wallOrnaments, onFloor, clockAngles, flagSway, ORN_W, DEPTH_MAX, PILLARS, RUG, cutRug } from '../../src/core/tower-decor.js';

const SRC = fs.readFileSync(new URL('../../src/legacy/parts/03-dungeons-mansion-temple.js', import.meta.url), 'utf8');
const table = name => { const a = SRC.indexOf(`const ${name} = [`); return new Function(`return ${SRC.slice(SRC.indexOf('[', a), SRC.indexOf('\n  ];', a) + 4)}`)(); };
const SLABS = table('TOWER_SLABS'), WALLS = table('TOWER_WALLS'), FACES = wallFaces(WALLS, SLABS);

test('時計塔の飾り: 壁の飾りは、床に面した側だけに付き、扉・門・橋の口を塞がない', () => {
  assert.ok(FACES.length > 60);
  for (const f of FACES) {
    const m = (f.a + f.b) / 2 + 0.01, d = f.line + (f.nx + f.nz) * 0.5;
    assert.ok(f.vertical ? onFloor(SLABS, f.y, d, m) : onFloor(SLABS, f.y, m, d), JSON.stringify(f));
    for (const [x0, z0, x1, z1, y, , gaps] of WALLS) {
      if (y !== f.y || !gaps) continue;
      const v = Math.abs(z1 - z0) > Math.abs(x1 - x0), line = v ? x0 : z0;
      if (v !== f.vertical || Math.abs(line - f.line) > 0.31) continue;
      for (const [g0, g1] of gaps) assert.ok(f.b <= g0 + 0.5 || f.a >= g1 - 0.5, `${JSON.stringify(f)} ${g0}`);
    }
  }
});

test('時計塔の飾り: 1〜4層と大時計の裏は、階ごとに違う飾りを持つ。家具・手記の前には置かない', () => {
  const orn = wallOrnaments(FACES, []), kinds = t => new Set(orn.filter(o => o.tier === t).map(o => o.kind));
  assert.ok(kinds(0).has('plaque')); assert.ok(kinds(1).has('tools')); assert.ok(kinds(2).has('pipe')); assert.ok(kinds(3).has('window')); assert.ok(kinds(5).has('biggear'));
  assert.equal(kinds(4).size, 0, '鐘楼は屋外。胸壁越しに街を見せる');
  assert.ok(!kinds(3).has('clock'), '住まいに時計は無い');
  for (const o of orn) { assert.ok(ORN_W[o.kind]); assert.ok(o.at - ORN_W[o.kind] / 2 >= o.a && o.at + ORN_W[o.kind] / 2 <= o.b); }
  const b = [{ tier: 1, x: orn.find(o => o.tier === 1).x, z: orn.find(o => o.tier === 1).z, r: 1 }];
  assert.ok(wallOrnaments(FACES, b).every(o => o.tier !== 1 || Math.hypot(o.x - b[0].x, o.z - b[0].z) >= 1));
  assert.ok(DEPTH_MAX < 0.7, '当たりの線(壁から 0.7)より内へ出ない');
});

test('工房の時計は七時十三分で止まり、長針の橋が架かると、いくつかだけが動き出す', () => {
  const TAU = Math.PI * 2, at = (i, t) => clockAngles(i, t).minute;
  for (let i = 0; i < 6; i++) assert.ok(Math.abs(at(i, 0) - 13 / 60 * TAU) < 1e-9);
  assert.ok(Math.abs(at(0, 2) - 15 / 60 * TAU) < 1e-9); assert.ok(at(1, 9) > at(1, 0)); assert.equal(at(2, 9), at(2, 0));
  assert.match(SRC, /poseTowerHands\(towerDecor\.hands, M\.clockT\)/);
});

test('鐘楼の布は、柱の内側で小さく揺れるだけ(人や床の印を隠さない)', () => {
  assert.equal(PILLARS.length, 8);
  for (let t = 0; t < 40; t += 0.5) for (let i = 0; i < 8; i++) { const a = flagSway(t, i); assert.ok(a > 0 && a < 0.45); }
});

test('食卓の敷物の下には床の肌を描かない(重ねると人影の足元が隠れる)。ほかの床は欠けない', () => {
  const s = SLABS.find(q => q.fl === 'f4' && q.x0 === -276 && q.z0 === 46), area = q => (q.x1 - q.x0) * (q.z1 - q.z0), cut = cutRug(s, 3);
  assert.ok(cut.every(q => !(q.x0 < RUG.x1 && q.x1 > RUG.x0 && q.z0 < RUG.z1 && q.z1 > RUG.z0)));
  assert.ok(Math.abs(cut.reduce((n, q) => n + area(q), 0) + area(RUG) - area(s)) < 1e-6);
  assert.deepEqual(cutRug(s, 1), [s]);
});
