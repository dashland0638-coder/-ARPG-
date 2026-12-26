import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FOE_SIZE, PLAYER_HEIGHT, foeBarHeight, foeSizeKind, foeSizeScale } from '../../src/core/foe-size.js';
import { FOLK_SCALE, TAVERN_FOLK } from '../../src/core/tavern-folk.js';

const PEOPLE = ['servant', 'maid', 'warden', 'butler', 'phantomSailor', 'phantomEcho', 'gearSoldier', 'gearSprinter', 'gearGunner', 'timeEcho', 'echoTwin', 'mirror', 'copy', 'fisher', 'keeper'];
test('人の形の通常敵は主人公の背丈に揃い、強敵・中ボスは大きく、ほかの大きさはそれを超えない', () => {
  for(const k of PEOPLE) assert.ok(Math.abs(FOE_SIZE[k].n - PLAYER_HEIGHT) <= 0.16, k);
  for(const [k, s] of Object.entries(FOE_SIZE)){
    if(s.strong) assert.ok(s.strong >= s.n && s.strong <= 3.5, k);
    if(s.mid) assert.ok(s.mid > s.n && s.mid >= (s.strong || 0) && s.mid <= 3.5, k);
  }
});
test('種類の見分け: 洋館は theme、幽霊船・時計塔は foeKind、村は villageKind(門番は洋館の番人と別)、ほかは獣の型', () => {
  assert.equal(foeSizeKind({ theme: 'servant' }), 'servant');
  assert.equal(foeSizeKind({ theme: 'foe', foeKind: 'gearGunner' }), 'gearGunner');
  assert.equal(foeSizeKind({ theme: 'village', villageKind: 'warden' }), 'keeper');
  assert.equal(foeSizeKind({ theme: 'warden' }), 'warden');
  for(const v of [{ theme: 'stone' }, { theme: 'beast' }, {}, null, { theme: 'constructor' }]) assert.equal(foeSizeKind(v), 'creature');
  assert.equal(foeSizeKind({ dummy: true, theme: 'beast' }), 'dummy');
});
test('倍率: 中ボス > 強敵 > 通常。頭の上の体力の線は背丈より上', () => {
  const v = { theme: 'stone' };
  assert.ok(foeSizeScale(v) < foeSizeScale({ ...v, strongMob: true }));
  assert.ok(foeSizeScale({ ...v, strongMob: true }) < foeSizeScale({ ...v, strongMob: true, midbossName: 'x' }));
  for(const k of Object.keys(FOE_SIZE)) for(const strongMob of [false, true]){
    const s = FOE_SIZE[k], w = { theme: k, strongMob };
    if(foeSizeKind(w) !== k) continue;
    assert.ok(foeBarHeight(s.h, foeSizeScale(w), strongMob) > (strongMob ? s.strong || s.n : s.n) + 0.2, k);
  }
});
test('酒場の人物: 焼いてある縮尺を主人公の寸法へ戻す倍率が、全部の姿勢にある', () => {
  const py = fs.readFileSync(new URL('../../tools/blender/nextgen/build_tavern.py', import.meta.url), 'utf8');
  const m = py.match(/SCALE = \{'sit': ([.\d]+), 'stand': ([.\d]+)\}/);
  assert.ok(Math.abs(FOLK_SCALE.folk.sit * +m[1] - 1) < 1e-9 && Math.abs(FOLK_SCALE.folk.stand * +m[2] - 1) < 1e-9);
  for(const [set, d] of Object.entries(TAVERN_FOLK)) for(const ps of Object.values(d.people)) for(const p of ps) assert.ok(FOLK_SCALE[set][p] > 0);
});
