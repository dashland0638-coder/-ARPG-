import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { TAVERN_FOLK, TAVERN_FOLK_BUDGET, folkDef, folkStride } from '../../src/core/tavern-folk.js';

const NEXT = '?dev=1&body=sheet&costume=next';
const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');

test('酒場の人物の新しい姿: 通常プレイの姿(DEC-067 N-56)。以前の姿は ?dev=1&costume=old の時だけ', () => {
  for(const [set, d] of Object.entries(TAVERN_FOLK)){
    for(const q of ['', '?dev=1', '?costume=old', NEXT]) assert.equal(folkDef(q, set), d, q);
    for(const q of ['?dev=1&costume=old', '?dev=1&costume=legacy']) assert.equal(folkDef(q, set), null, q);
    assert.ok(d.status === 'ready' && d.source === 'public/' + d.url && !read('vite.config.js').includes('tavern_'));   // 公開版に含める
  }
  assert.equal(folkDef(NEXT, 'nobody'), null);
});

test('酒場の人物の GLB: 登録した容量・版と同じで、人物・姿勢・影の形が揃い、予算に収まる', () => {
  for(const d of Object.values(TAVERN_FOLK)){
    const b = fs.readFileSync(new URL('../../' + d.source, import.meta.url));
    assert.equal(b.length, d.bytes);
    assert.equal(crypto.createHash('sha256').update(b).digest('hex').slice(0, 12), d.version);
    assert.ok(b.length <= TAVERN_FOLK_BUDGET.bytes);
    const js = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'));
    assert.equal(js.materials.length, 1);
    assert.equal(js.skins, undefined);
    const want = Object.entries(d.people).flatMap(([w, ps]) => ps.flatMap(p => [`${w}_${p}`, `${w}_${p}_S`])).sort();
    assert.deepEqual(js.nodes.filter(n => n.mesh !== undefined).map(n => n.name).sort(), want);
    for(const n of js.nodes.filter(o => o.mesh !== undefined)){
      const tris = js.meshes[n.mesh].primitives.reduce((s, p) => s + js.accessors[p.indices].count / 3, 0);
      assert.ok(tris <= (n.name.endsWith('_S') ? TAVERN_FOLK_BUDGET.shadowTris : TAVERN_FOLK_BUDGET.tris), `${n.name} ${tris}`);
      assert.ok(Array.isArray(n.extras.neck) && n.extras.hip > 0);
    }
  }
});

test('歩く脚: 止まれば振らず、足の進む速さが体の速さと合う', () => {
  assert.deepEqual(folkStride(0), { amp: 0, rate: 0 });
  for(const v of [0.8, 1.1, 1.4, 2.4]){
    const { amp, rate } = folkStride(v, 0.9);
    assert.ok(amp > 0.15 && amp <= 0.46);
    const perCycle = 4 * 1.2 * 0.9 * Math.sin(amp);
    assert.ok(Math.abs(perCycle * rate / (2 * Math.PI) - v) < 1e-9);
  }
});

test('加入前の影の旅人: 酒場では客の一人(紫の灯りを足さず、影だまりを薄く)。名前は出さない', () => {
  const s = read('src/legacy/parts/03-dungeons-mansion-temple.js');
  assert.match(s, /whenDressed = \(\)=>\{ shadowGuide\.remove\(shadowGlow\); shadowGuide\.userData\.pool\.material\.opacity = 0\.2; \}/);
  const r = read('src/legacy/parts/14-dungeon-road.js');
  assert.match(r, /dressFolk\(g, 'folk', 'traveler', seated \? 'sit' : 'stand'/);
});
