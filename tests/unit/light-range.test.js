/* 届かない点光源を飛ばす差し込み(src/render/light-range.js)。three.js を上げて元の文が変わったら、ここで気づく */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { skipFarPointLights } from '../../src/render/light-range.js';

const src = THREE.ShaderChunk.lights_fragment_begin;
const out = skipFarPointLights(src);

test('点光源の計算だけが、届く距離の条件に入る', () => {
  assert.notEqual(out, src);
  assert.equal((out.match(/reachV = /g) || []).length, 1);
  const at = out.indexOf('reachV = '), spot = out.indexOf('SpotLight spotLight');
  assert.ok(at > 0 && at < spot, '点光源の繰り返しの中');
  assert.equal(out.slice(out.indexOf('SpotLight spotLight')), src.slice(src.indexOf('SpotLight spotLight')), '他の光は元のまま');
  assert.equal(out.split('{').length - src.split('{').length, out.split('}').length - src.split('}').length);
});
test('2 回当てても変わらない', () => assert.equal(skipFarPointLights(out), out));
test('three.js の繰り返しの展開(unroll)が今までどおり効く形', () => {
  const re = /#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/;
  const m = re.exec(out.replace('NUM_POINT_LIGHTS; i', '3; i'));
  assert.ok(m && m[3].includes('reachV') && m[3].includes('RE_Direct'));
});
