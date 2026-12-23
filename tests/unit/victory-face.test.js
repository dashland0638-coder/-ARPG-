/* CHAPTER-1-FINALIZATION-002: 勝利の顔(ボス撃破の後、結果画面の前に 1.2 秒、顔と上半身・喜び)。
   テストモードの D(?dev=1&face=texture)だけ。通常プレイの結果画面の流れ・報酬・時間は変えない。
   動きは tests/review-model-compare.spec.js の E2E で確かめる。ここは置き場所と「D 以外はすぐ呼ぶ」の作り */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = f => fs.readFileSync(path.join(root, 'src/legacy/parts', f), 'utf8');
function fn(src, head){
  const i = src.indexOf(head);
  assert.ok(i >= 0, head);
  let d = 0;
  for(let k = src.indexOf('{', i + head.length - 1); k < src.length; k++){
    if(src[k] === '{') d++;
    else if(src[k] === '}' && --d === 0) return src.slice(i, k + 1);
  }
  throw new Error('unclosed ' + head);
}
const ui = read('12-progression-ui.js'), face = read('21-review-face.js');

test('結果画面: 中身(報酬・ボタン)を決めた後、画面を出す所だけ withVictoryFace を通す', () => {
  const body = fn(ui, 'function showBossResultScreen(boss, levelBefore){');
  const w = body.indexOf('withVictoryFace(');
  assert.ok(w > 0);
  assert.match(body.slice(w), /^withVictoryFace\(\(\)=> document\.getElementById\('clear-overlay'\)\.classList\.add\('active'\), boss !== UI_PREVIEW_BOSS\);\s*\}$/);
  // 報酬・ボタンはその前に決まる
  for(const s of ['grantGold(goldGain)', "getElementById('clear-continue-btn')", 'state.pendingAfterDefeat']) assert.ok(body.indexOf(s) < w, s);
  assert.equal((body.match(/clear-overlay'\)\.classList\.add/g) || []).length, 1);
});

test('reviewVictoryFace: 顔の寄りのあるモデル(D / E)でなければ then をすぐ(同じ呼び出しの中で)呼ぶ。D / E は喜び 1.2 秒の後', () => {
  const body = fn(face, 'function reviewVictoryFace(then){');
  assert.match(body, /if\(!state\.dialogueActive \|\| !requestFaceShot\('victory', REVIEW_VICTORY_SEC\)\) return then\(\);/);
  // 待つ間に流れを抜けたら、古い結果画面を出し直さない
  assert.match(body, /if\(tok !== _reviewVictoryTok \|\| !state\.started \|\| !state\.dialogueActive\) return;/);
  assert.match(body, /setCostumeExpression\(player, 'joy'/);
  assert.match(face, /const REVIEW_VICTORY_SEC = 1\.2;/);
  // 通常プレイの withVictoryFace(22-warrior-face.js)は、比較の D / E の時だけこちらへ渡す。比較中は通常プレイの顔を付けない
  const play = read('22-warrior-face.js');
  assert.match(fn(play, 'function withVictoryFace(then, real){'), /if\(reviewFaceShots\(\)\) return reviewVictoryFace\(then\);/);
  assert.match(fn(play, 'function warriorFaceEnabled(){'), /if\(reviewModel\(\)\) return false;/);
  const req = fn(face, 'function requestFaceShot(kind, seconds){');
  assert.match(req, /if\(!reviewFaceShots\(\)\) return false;/);
  // 寄りがあるのは比較の D と E だけ(CHARACTER-REBUILD-010)。A / B / C と通常プレイは寄らない
  assert.match(face, /function reviewFaceShots\(\)\{ const rm = reviewModel\(\); return rm === 'D' \|\| rm === 'E'; \}/);
});

test('寄りのカメラは壁の手前: 左右へ振る候補と、狭ければ寄らない', () => {
  const fit = fn(face, 'function faceShotFit(x, z, yaw0, D, y){');
  assert.match(fit, /camRay\(x, z, yaw, D, y\)/);
  assert.match(fit, /return best\.dist >= 0\.9 \? best : null;/);
  assert.match(fn(face, 'function reviewFaceFrame(){'), /if\(!fit\) return;/);
});
