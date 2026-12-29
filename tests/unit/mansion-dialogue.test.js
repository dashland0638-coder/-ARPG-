/* 森の洋館の台詞(GXR-006-2)。承認された対照表(.ai/design/GXR-006-mansion-dialogue.md)の「案」が、
   一行も欠けずにゲームの中にあること。演出の場所の条件 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { plateMayReturn, chairMayTurn } from '../../src/core/manor-oddities.js';
import { SEAL_DEVICES } from '../../src/core/seal-progress.js';

const read = p => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const src = ['03-dungeons-mansion-temple', '06-player-enemy', '12-progression-ui'].map(f => read(`src/legacy/parts/${f}.js`)).join('\n');
const table = read('.ai/design/GXR-006-mansion-dialogue.md');
const rows = { 今: [], 案: [] };
let side = null;
for (const l of table.split('\n')) {
  const h = /^\*\*(?:.*・)?(今|案)\*\*/.exec(l);
  if (h) side = h[1];
  else if (l.startsWith('>') && side) rows[side].push(l.slice(2).trim());
  else if (l.startsWith('#')) side = null;
}
// 表の「話者「台詞」」から台詞だけを取り出す。地の文はそのまま
const body = l => { const m = /^(主人|剣士|鍛冶士|主)「(.*)」$/.exec(l); return m ? m[2] : l; };

test('洋館の台詞: 対照表の案が全部ゲームの中にある', () => {
  assert.ok(rows.案.length >= 55, String(rows.案.length));
  for (const l of rows.案) assert.ok(src.includes(body(l)), l);
});

test('洋館の台詞: 案に残っていない前の台詞は、もう出ない', () => {
  const kept = new Set(rows.案.map(body));
  for (const l of rows.今.map(body)) if (!kept.has(l)) assert.ok(!src.includes(`'${l}'`) && !src.includes(`「${l}」'`), l);
});

test('封印の仕掛けの一言は、装置ごとに一つだけ', () => {
  assert.match(SEAL_DEVICES.manorHall.note, /扉の上に、火の消えた皿が四つある$/);
  assert.match(SEAL_DEVICES.manorDeep.note, /赤い筋が、あの執事から伸びている$/);
  assert.equal(SEAL_DEVICES.manorDeep.noteNeedsMaster, true);
});

test('皿は割れた後に食堂を離れたら、椅子は通り過ぎたら。どちらも一度だけ', () => {
  assert.equal(plateMayReturn('whole', 0, -57), false);
  assert.equal(plateMayReturn('broken', -23, -57), false);
  assert.equal(plateMayReturn('broken', -16, -57), false, '出口のすぐ外ではまだ');
  assert.equal(plateMayReturn('broken', -8, -57), true);
  assert.equal(plateMayReturn('returned', -8, -57), false);
  assert.equal(chairMayTurn(false, 77, -80), false);
  assert.equal(chairMayTurn(false, 77, -61), false);
  assert.equal(chairMayTurn(false, 77, -45), true);
  assert.equal(chairMayTurn(true, 77, -45), false);
  assert.equal(chairMayTurn(false, 77, 60), false, '一階の奥では動かない');
});
