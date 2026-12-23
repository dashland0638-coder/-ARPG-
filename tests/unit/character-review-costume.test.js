// CHARACTER-REBUILD-004-G: 実機確認用の作業用 GLB(REVIEW_COSTUMES)。
// 版はファイルの sha256 の先頭 12 桁・サイズはファイルの実寸(古い GLB を黙って使わない)。
// テスト専用の URL(?dev=1&body=sheet&costume=review)の時だけ。public/ と出荷用 GLB には入れない。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { REVIEW_COSTUMES, reviewCostumeRequested, MAIN_COSTUMES } from '../../src/core/character-costume.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const R = REVIEW_COSTUMES.warrior;

test('作業用 GLB: 版 = sha256 の先頭 12 桁、サイズ・ファイル名が一致', () => {
  const buf = fs.readFileSync(path.join(root, R.source));
  assert.equal(crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12), R.version);
  assert.equal(buf.length, R.bytes);
  assert.equal(path.basename(R.source), R.file);
  assert.ok(R.url.startsWith('dev-review/'), 'dev-review/ からだけ配信');
});

test('作業用 GLB の衣装 id が GLB の extras.sf_costume と一致', () => {
  const buf = fs.readFileSync(path.join(root, R.source));
  const len = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + len).toString('utf8'));
  const ids = (json.nodes || []).map(n => n.extras && n.extras.sf_costume).filter(Boolean);
  assert.ok(ids.includes(R.id), ids.join(','));
});

test('本番の資産と分かれている: public/ に置かない・出荷用の行は別の id', () => {
  assert.equal(fs.existsSync(path.join(root, 'public', R.url)), false);
  assert.notEqual(MAIN_COSTUMES.warrior.id, R.id);
  assert.notEqual(MAIN_COSTUMES.warrior.url, R.url);
});

test('reviewCostumeRequested: dev=1・body=sheet・costume=review が揃った時だけ', () => {
  assert.equal(reviewCostumeRequested('?dev=1&body=sheet&costume=review'), true);
  assert.equal(reviewCostumeRequested('?body=sheet&costume=review'), false);
  assert.equal(reviewCostumeRequested('?dev=1&costume=review'), false);
  assert.equal(reviewCostumeRequested('?dev=1&body=sheet'), false);
  assert.equal(reviewCostumeRequested(''), false);
  assert.equal(reviewCostumeRequested(undefined), false);
});
