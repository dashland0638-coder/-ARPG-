import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { DUTY, FOE_FIGURES, roadFoeKind, FOE_FIGURE_BUDGET, foeFigureSet, footAt, foeStride, solveLeg } from '../../src/core/foe-figures.js';

test('敵の新しい姿: 採用した組は通常プレイで出て、?dev=1&foe=old で以前の姿。採用前の組は ?dev=1&foe=new だけ', () => {
  for(const d of Object.values(FOE_FIGURES)) for(const k of Object.keys(d.foes)){
    const live = d.status === 'ready';
    assert.equal(foeFigureSet('?dev=1&foe=new', k), d);
    assert.equal(foeFigureSet('?dev=1&foe=old', k), null);
    for(const q of ['', '?dev=1', '?foe=new', '?foe=old']) assert.equal(foeFigureSet(q, k), live ? d : null, q);
    assert.equal(d.source.startsWith('public/'), live);
  }
  assert.equal(foeFigureSet('?dev=1&foe=new', 'nobody'), null);
});

const SHIP_BONES = {
  phantom: ['torso', 'neck', 'skull', 'armR', 'elbow1', 'elbow2', 'blade', 'armL', 'ribbon0', 'ribbon1', 'cloak', 'tail0', 'tail1', 'tail2'],
  drowned: ['upper', 'torso', 'neck', 'armL', 'elbowL', 'armR', 'elbowR', 'legL', 'legR', 'rag0', 'rag1', 'rag2'],
  abyss: ['neck', 'lure', 'bulb', 'plate0', 'plate1', 'plate2', 'jaw0', 'jaw3', 'tent0', 'tip2', ...[0, 1, 2, 3, 4, 5].flatMap(i => ['hip' + i, 'knee' + i])],
  crew: ['neck', 'armL', 'armR'],
};
const GEAR_BONES = ['gear', 'gear2', 'pend', 'neck', 'handM', 'armR', 'elbowR', 'blade', 'armL', 'elbowL', 'handL', 'hip0', 'knee0', 'foot0', 'hip1', 'knee1', 'foot1'];
const ECHO_BONES = ['neck', 'crown', 'cut0', 'cut1', 'cut2', 'cut3', 'armR', 'elbowR', 'handR', 'armL', 'elbowL', 'handL'];
const CLOCK_BONES = { gearSoldier: GEAR_BONES, gearSprinter: [...GEAR_BONES, 'rotor', 'rotor0', 'rotor1'], gearGunner: [...GEAR_BONES, 'nock'], timeEcho: ECHO_BONES, echoTwin: ECHO_BONES,
  clockGuardian: ['handM', 'neck', 'armR', 'elbowR', 'handR', 'blade', 'armL', 'elbowL', 'handL', 'pend', 'bob', 'hip0', 'knee0', 'foot0', 'hip1', 'knee1', 'foot1'],
  clockWarden: ['gear', 'pend', 'handL', 'handR', 'dialH', 'dialM', 'halo', 'haloS', 'shade'] };
const LEGS = ['shoulder', 'elbow', 'hand', 'hip', 'knee', 'ankle'].flatMap(n => [n + 'L', n + 'R']), TRUNK = ['root', 'waist', 'head', 'jaw', 'tail', 'tail2'];
const ROAD_BONES = { beast: [...TRUNK, ...LEGS], crawl: [...TRUNK, 'tail3', 'tail4', 'throat', ...LEGS], stone: [...TRUNK, 'rump', 'chest', 'shield', ...LEGS], eel: [...TRUNK, 'neck', 'tail3', 'tail4', 'finL', 'finR'] };
function shipBones(js, by, under, k, s){
  const names = under(by.get('rig_' + (s.node || k))), ex = by.get('rig_' + (s.node || k)).extras;
  if(CLOCK_BONES[k]){ for(const m of CLOCK_BONES[k]) assert.ok(names.some(n => n.replace(/_\d+$/, '') === m) && ex['piv_' + m].length === 16, k + ' ' + m); return; }
  if(k === 'captain'){ for(const m of ['waist', 'chest', 'head', 'armL', 'elbowL', 'handL', 'armR', 'elbowR', 'handR', 'trail', 'skFL', 'skBR', 'sail0', 'tip2', 'mist']) assert.ok(names.includes(m), k + ' ' + m); return; }
  const family = k.startsWith('phantom') ? 'phantom' : /[dD]rowned/.test(k) ? 'drowned' : k.startsWith('abyss') ? 'abyss' : 'crew';
  for(const m of [...SHIP_BONES[family], ...(k === 'anchorDrowned' ? ['anchor'] : [])]){
    assert.ok(names.some(n => n.replace(/_\d+$/, '') === m), k + ' ' + m);
    assert.equal(ex['piv_' + m].length, 16, k + ' ' + m);
  }
}

test('敵の GLB: 登録した容量・版と同じで、体・影の形・持ち物・骨が揃い、予算に収まる', () => {
  for(const d of Object.values(FOE_FIGURES)){
    const b = fs.readFileSync(new URL('../../' + d.source, import.meta.url));
    assert.equal(b.length, d.bytes);
    assert.equal(crypto.createHash('sha256').update(b).digest('hex').slice(0, 12), d.version);
    assert.ok(b.length <= FOE_FIGURE_BUDGET.bytes);
    const js = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'));
    assert.equal(js.materials.length, 1);
    const by = new Map(js.nodes.map(n => [n.name, n]));
    const under = (n, out = []) => { (n.children || []).forEach(c => { out.push(js.nodes[c].name); under(js.nodes[c], out); }); return out; };
    for(const [k, s] of Object.entries(d.foes)){
      if([FOE_FIGURES.ship, FOE_FIGURES.captain, FOE_FIGURES.clock, FOE_FIGURES.clockWarden].includes(d)){ shipBones(js, by, under, k, s); continue; }   // 骨 = 今までの組み立ての軸(ship-figure.js の AXES)
      const names = under(by.get('rig_' + k));
      if(s.road){ for(const m of [k, k + '_S', ...ROAD_BONES[s.road]]) assert.ok(names.includes(m), k + ' ' + m); continue; }
      if(k === 'foam'){ for(const m of [k, k + '_S', 'root', 'b1', 'b2', 'b3', 'neck', 'head']) assert.ok(names.includes(m), m); continue; }   // 泡の塊は人の骨を持たない
      for(const m of [k, k + '_S', 'waist', 'head', 'shoulderL', 'elbowL', 'handL', 'shoulderR', 'elbowR', 'handR', 'hipL', 'kneeL', 'ankleL', 'hipR', 'kneeR', 'ankleR', ...(s.beast ? ['jaw', 'tail', 'tail2'] : [])]) assert.ok(names.includes(m), k + ' ' + m);
    }
    for(const s of Object.values(d.foes)) for(const p of s.pieces || []) assert.ok(/_(glow|sail|shade|seam|lamp|shield)$/.test(p) ? by.get(p).skin !== undefined : by.get(p).extras.at.length === 3, p);   // 光る面・帆は体と同じ骨で曲がる
    if(d === FOE_FIGURES.manor) assert.ok(by.get('warden_keyring') && by.get('butler_candle').extras.flames.length === 9);
    for(const n of js.nodes.filter(o => o.mesh !== undefined)){
      const tris = js.meshes[n.mesh].primitives.reduce((a, p) => a + js.accessors[p.indices].count / 3, 0);
      const top = n.name.endsWith('_S') ? FOE_FIGURE_BUDGET.shadowTris : /^(captain_sail|clockWarden_(shade|seam)|\w+_(lamp|shield))$/.test(n.name) ? FOE_FIGURE_BUDGET.sailTris : n.extras.at ? FOE_FIGURE_BUDGET.pieceTris : n.name === 'clockWarden' ? FOE_FIGURE_BUDGET.wardenTris : n.name === 'bigHorn' ? FOE_FIGURE_BUDGET.hornTris : ['clockGuardian', 'oldGuardian'].includes(n.name) ? FOE_FIGURE_BUDGET.guardianTris : n.name === 'captain' ? FOE_FIGURE_BUDGET.captainTris : d === FOE_FIGURES.lord ? FOE_FIGURE_BUDGET.bossTris : d === FOE_FIGURES.echo ? FOE_FIGURE_BUDGET.echoTris : FOE_FIGURE_BUDGET.tris;
      assert.ok(tris <= top, `${n.name} ${tris}`);
    }
  }
});

test('脚を解く: 足首は目標に着き、膝は決めた側へ曲がる。届かない目標は脚が伸びきる', () => {
  const a = [-0.50, 0.01], b = [-0.70, -0.02];
  const rot = (v, t) => [v[0] * Math.cos(t) - v[1] * Math.sin(t), v[0] * Math.sin(t) + v[1] * Math.cos(t)];
  for(const bend of [1, -1]) for(const t of [[-1.10, 0], [-1.0, 0.4], [-1.05, -0.35], [-0.7, 0.2]]){
    const [p, q] = solveLeg(a, b, t, bend), A = rot(a, p), B = rot(b, q);
    assert.ok(Math.hypot(A[0] + B[0] - t[0], A[1] + B[1] - t[1]) < 1e-6);
    assert.ok(bend * (A[1] - t[1] * A[0] / t[0]) > 0);   // +z = 前
  }
  const [p, q] = solveLeg(a, b, [-3, 0], 1), A = rot(a, p), B = rot(b, q);
  assert.ok(Math.abs(Math.hypot(A[0] + B[0], A[1] + B[1]) - 1.2) < 0.01);
});

test('歩き: 床に着いた足は体と同じ速さで後ろへ動く(滑らない)。速いほど歩幅が大きい', () => {
  const v = 2.2, S = foeStride(v, 0.9), h = 1e-4;
  for(let p = 0.02; p < DUTY - 0.02; p += 0.05){
    assert.equal(footAt(p).up, 0);
    assert.ok(Math.abs((footAt(p + h).f - footAt(p).f) / h * S * (v / S) + v) < 1e-6);
  }
  assert.ok(footAt((1 + DUTY) / 2).up > 0.99);
  assert.ok(Math.abs(footAt(0.9999).f - footAt(0).f) < 1e-3 && Math.abs(footAt(DUTY - 1e-6).f - footAt(DUTY).f) < 1e-3);
  assert.ok(foeStride(4, 0.9) > S && S > foeStride(0.5, 0.9));
});

test('道の敵: 今までの造形の型から種類を引く。攻撃の型と盾が合わない獣や、ほかのシナリオの型は変えない', () => {
  assert.equal(roadFoeKind('beast', 'charge', false), 'roadBeast');
  assert.equal(roadFoeKind('beast', 'fire', false), null);
  assert.equal(roadFoeKind('spitter', 'fire', false), 'spitter');
  assert.equal(roadFoeKind('spitter', 'charge', false), null);
  assert.equal(roadFoeKind('warden', 'charge', true), 'roadWarden');
  assert.equal(roadFoeKind('warden', 'charge', false), null);
  assert.equal(roadFoeKind('greatEel', 'charge', false), 'greatEel');
  assert.equal(roadFoeKind('greatEel', 'charge', true), null);
  for(const k of [null, undefined, 'nobody', 'constructor']) assert.equal(roadFoeKind(k, 'charge', false), null);
});
