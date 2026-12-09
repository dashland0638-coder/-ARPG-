/* CHARACTER-PIPELINE-001: 共通骨格 SF-Humanoid-L1 の仕様を、Blender の制作スクリプトが読む JSON へ書き出す。
   骨の位置はゲームの BUILD と同じ式(src/core/character-rig.js)から出すので、ゲームの体格を変えたら
   これを実行し直して GLB を作り直す。
   使い方: node tools/character-pipeline/export-rig-spec.mjs [warrior|mage|archer|rogue ...] (既定: 4 職すべて) */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rigSpecFor } from '../../src/core/character-rig.js';
import { BODY_CLASS_KEYS } from '../../src/core/body-proportion.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const outDir = path.join(root, 'tools/blender/specs');
const keys = process.argv.slice(2).length ? process.argv.slice(2) : BODY_CLASS_KEYS;
fs.mkdirSync(outDir, { recursive: true });
for (const k of keys) {
  const spec = rigSpecFor(k);
  const file = path.join(outDir, `rig_${k}.json`);
  fs.writeFileSync(file, JSON.stringify(spec, null, 2) + '\n');
  console.log('wrote', path.relative(root, file));
}
