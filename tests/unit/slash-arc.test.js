// 近接攻撃の斬撃の光(GXR-004-1)。武器の通り道に沿い、届く距離は当たる範囲と同じ
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { slashPath, slashLook, slashPower, slashAt, slashShape, slashEnd, SLASH_LOOKS } from '../../src/core/slash-arc.js';
import { createSlashMaterial, createSlashGeometry } from '../../src/render/slash-arc.js';
import { impactFrac } from '../../src/core/swing-timing.js';

const SRC = f => readFileSync(new URL('../../src/legacy/parts/' + f, import.meta.url), 'utf8');
const points = s => s.layer.map((lay, i) => {
  const [x, y, z] = s.pos.slice(i * 3, i * 3 + 3);
  return { x, y, z, lay, u: s.uv[i * 2], v: s.uv[i * 2 + 1], r: Math.hypot(x, z), a: Math.atan2(x, z) };
});
const JOBS = [['warrior', 3.6, Math.PI / 1.7], ['battleKnight', 3.6, Math.PI / 1.7], ['rogue', 2.8, Math.PI / 4.6], ['berserker', 2.8, Math.PI / 4.6]];

test('届く距離 = 当たる距離。外へは出ず、床の下にも潜らない', () => {
  for (const [k, R, A] of JOBS) for (const clip of ['basic', 'basic2', 'basic3', 'basic4', 'dash', 'spin']) for (const twin of [false, true]) {
    const P = points(slashShape(slashPath(k, clip), R, A, 0.5, twin)), far = Math.max(...P.map(p => p.r));
    assert.ok(far <= R + 1e-6 && far > R * 0.97, `${k} ${clip} ${far}`);
    assert.ok(P.every(p => p.y > 0.12), '洋館の敷物(0.12)より上');
  }
});
test('左右の開き = 当たる角度。横振りは武器の来る側にだけ、髪の毛ほどの細い尾が外へ伸びる', () => {
  for (const [k, R, A] of JOBS) {
    const path = slashPath(k, 'basic2'), P = points(slashShape(path, R, A, 0.4));
    const on = P.map(p => p.a * path.dir);
    assert.ok(Math.abs(Math.max(...on) - A) < 0.02, '振り終わりは当たる角度ちょうど');
    assert.ok(Math.min(...on) <= -A + 0.02);
    for (const p of P) if (p.a * path.dir < -A - 0.02) assert.ok(p.r > R * 0.94, `${k}: 外へ出る尾は細い`);
    const D = points(slashShape(slashPath(k, 'basic4'), R, A, 0.4)).filter(p => p.lay === 1).map(p => p.a);
    assert.ok(Math.abs(Math.min(...D) + A) < 0.02 && Math.abs(Math.max(...D) - A) < 0.02, '振り下ろしは床の衝撃が左右の範囲を見せる');
  }
  assert.ok(!slashShape(slashPath('warrior', 'altBasic', true), 4.6, Math.PI / 8, 0.3).layer.includes(1), '槍の突きは床の衝撃を持たない');
});
test('武器の通り道: 1 段目と 2 段目は逆、決めは頭の上から床へ、槍は前へ', () => {
  for (const k of ['warrior', 'rogue', 'berserker']) assert.equal(slashPath(k, 'basic').dir, -slashPath(k, 'basic2').dir);
  for (const k of ['warrior', 'battleKnight', 'rogue', 'berserker']) {
    const P = points(slashShape(slashPath(k, 'basic4'), 3, 1.2, 0.4)).filter(p => p.lay === 0 && p.v === 1);
    assert.ok(Math.max(...P.map(p => p.y)) > 2.2 && P[P.length - 1].y < 0.3 && P[P.length - 1].z > 2.7, k);
  }
  assert.equal(slashPath('warrior', 'altBasic', true).kind, 'thrust');
  assert.equal(slashPath('知らない職', 'basic').kind, 'thrust');
  assert.ok(impactFrac('warrior', 'basic') > 0);
});
test('先頭が走り、尾が追って消える。戻らない。振り 1 回は 0.4 秒より短い', () => {
  for (const from of [0, 0.5]) {
    let p = slashAt(0, 0.34, from);
    assert.deepEqual([p.head, p.tail, p.done], [from, 0, false]);
    for (let t = 0.01; t < 0.34; t += 0.01) { const k = slashAt(t, 0.34, from); assert.ok(k.head >= p.head && k.tail >= p.tail); p = k; }
    assert.equal(slashAt(0.08, 0.34, from).head, 1);
    assert.ok(slashAt(0.34, 0.34, from).done);
  }
  for (const l of Object.values(SLASH_LOOKS)) assert.ok(l.life < 0.4);
});
test('職ごとに色が違う。特大剣が一番厚い。決めの段が一番厚い', () => {
  const all = Object.values(SLASH_LOOKS);
  assert.equal(all.length, 9);
  assert.equal(new Set(all.map(l => l.color)).size, 9);
  assert.equal(slashLook('battleKnight').band, Math.max(...all.map(l => l.band)));
  assert.equal(slashLook('知らない職'), SLASH_LOOKS.warrior);
  assert.ok(slashPower(1) < slashPower(2) && slashPower(2) < slashPower(3) && slashPower(3) < slashPower('finish'));
});
test('振り終わりの火花は、光の先頭の所から出る', () => {
  const path = slashPath('warrior', 'basic'), e = slashEnd(path, 3.6, 1.8);
  assert.ok(Math.hypot(e.x, e.z) < 3.6 && e.x * path.dir > 0 && e.dz < 0, '振り終わりの側から、進む向きへ');
});
test('描く値と判定の値が同じ。振った瞬間の向きと原点に置き、体の子にしない', () => {
  const s = SRC('10-input.js'), a = SRC('11-combat-actions.js');
  const block = s.slice(s.indexOf('function spawnMeleeSwingVFX'), s.indexOf('function clearSwing'));
  assert.doesNotMatch(block, /\.scale/);
  assert.match(block, /swingGeometryFor\(path, range, angleMax,/);
  assert.match(block, /entry\.facing = state\.facing;/);
  assert.match(block, /mesh\.position\.set\(state\.pos\.x,/);
  assert.ok(a.match(/spawnMeleeSwingVFX\(range, angle,/g).length >= 3);
  assert.match(a, /findMeleeTargetsInArc\(range, angle\)/);
  assert.match(a, /spawnMeleeSwingVFX\(def\.range, def\.arc, null, 'finish', \{yaw,/);
  assert.match(a, /yaw, def\.range, def\.arc\)/);
  assert.match(SRC('13-update-loop.js'), /spawnMeleeSwingVFX\(state\.classDef\.meleeRange\|\|2\.6, state\.classDef\.meleeAngle\|\|Math\.PI\/2\.1,/);
});
test('1 振り = メッシュ 1 つ・材質 1 つ。使い回しは 8 つまで。戦闘の前に用意する', () => {
  const m = createSlashMaterial(), g = createSlashGeometry(slashShape(slashPath('warrior', 'basic'), 3.6, 1.8, 0.4));
  assert.ok(m.isShaderMaterial && m.transparent && !m.depthWrite);
  assert.equal(g.attributes.position.count, g.attributes.layer.count);
  assert.match(SRC('10-input.js'), /swingPool\.length < 8/);
  assert.match(SRC('05b-render-warmup.js'), /warmSlash\(\)/);
});
