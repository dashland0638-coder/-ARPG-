// CHARACTER-FACE-PIPELINE-001 の単体テスト: 顔の内製パイプライン(tools/blender/face/face_work.py)の原本保護を、
// Blender なしで Node だけで確かめる。
//   ・原本(ハンドオフの .blend)が originals.json に記録したチェックサムのまま
//   ・作業版(art/characters/warrior/head/work/vNNN-*)が manifest を持ち、親が原本か既存の作業版
//   ・作業版の .blend は public/(ゲーム)に置かれていない
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const headDir = path.join(root, 'art/characters/warrior/head');
const workDir = path.join(headDir, 'work');
const sha256 = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const originals = JSON.parse(fs.readFileSync(path.join(headDir, 'originals.json'), 'utf8'));

test('顔の原本(ハンドオフの .blend)は記録したチェックサムのまま', () => {
  assert.ok(originals.files.length >= 1);
  for (const f of originals.files) {
    const p = path.join(root, f.path);
    assert.ok(fs.existsSync(p), `${f.path} がある`);
    assert.equal(sha256(p), f.sha256, `${f.path} が変わっていない(face_work.py は原本に書かない)`);
  }
  for (const h of originals.history ?? []) {
    assert.ok(h.replacedBecause, '原本の記録し直しには理由がある(register-original --force --reason)');
  }
});

test('作業版は manifest を持ち、親は原本か既存の作業版', () => {
  const names = fs.readdirSync(workDir).filter((n) => /^v\d{3}-/.test(n)).sort();
  assert.ok(names.length >= 1, '基準の作業版(v001)がある');
  const originalPaths = new Set(originals.files.map((f) => f.path));
  const seen = new Set();
  for (const n of names) {
    const m = JSON.parse(fs.readFileSync(path.join(workDir, n, 'manifest.json'), 'utf8'));
    assert.equal(m.version, n);
    assert.ok(fs.existsSync(path.join(workDir, n, 'head.blend')), `${n}/head.blend がある`);
    assert.match(m.parentSha256, /^[0-9a-f]{64}$/);
    assert.ok(originalPaths.has(m.parent) || seen.has(m.parent), `${n} の親 ${m.parent} は原本か前の作業版`);
    if (originalPaths.has(m.parent)) {
      assert.equal(m.parentSha256, originals.files.find((f) => f.path === m.parent).sha256, `${n} は記録した原本から複製した`);
    }
    seen.add(n);
  }
});

test('作業版の .blend はゲーム(public/)に入っていない', () => {
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
  const blends = walk(path.join(root, 'public')).filter((p) => p.endsWith('.blend'));
  assert.deepEqual(blends, []);
});
