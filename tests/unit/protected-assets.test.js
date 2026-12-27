/* 完成済みのキャラクターの保護(GXR-001 計画 §6)。モデルと、体型・大きさ・配色の定義の指紋(SHA-256)を控え、
   気づかないうちに変わったら落とす。

   変える時は、理由・影響範囲・代替案を示して Human の承認を得てから、
     UPDATE_PROTECTED=1 node --test tests/unit/protected-assets.test.js
   で控えを更新し、承認の記録(DEC-…)を PR に書く。 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const LIST = path.join(ROOT, 'tests/unit/protected-assets.json');
const FILES = ['src/core/body-proportion.js', 'src/core/foe-size.js', 'src/render/player-palette.js'];

function current() {
  const models = fs.readdirSync(path.join(ROOT, 'public/models'), { recursive: true, withFileTypes: true })
    .filter(e => e.isFile()).map(e => path.relative(ROOT, path.join(e.parentPath, e.name)).split(path.sep).join('/'));
  return Object.fromEntries([...models, ...FILES].sort()
    .map(f => [f, createHash('sha256').update(fs.readFileSync(path.join(ROOT, f))).digest('hex')]));
}

test('完成済みのキャラクターのモデル・体型・大きさ・配色は、承認なしに変わっていない', () => {
  const now = current();
  if (process.env.UPDATE_PROTECTED) fs.writeFileSync(LIST, JSON.stringify(now, null, 1) + '\n');
  const saved = JSON.parse(fs.readFileSync(LIST, 'utf8'));
  const changed = [...new Set([...Object.keys(saved), ...Object.keys(now)])].filter(f => saved[f] !== now[f]);
  assert.deepEqual(changed, [], '保護されたファイルが変わった(変える手順はこのファイルの冒頭)');
});
